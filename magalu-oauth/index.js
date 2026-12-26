'use strict';
// ════════════════════════════════════════════════════════════════════════
//  MAGALU OAUTH — conecta cada empresa à API oficial do Magalu Marketplace
//  e mantém um refresh_token vivo por empresa. (Mover-Pedidos)
//
//  POR QUÊ: o ↗ do Magalu precisa do UUID interno do pacote, que só a API
//  oficial dá. Diferente da Shopee (cookie), o Magalu usa OAuth 2.0 com
//  refresh_token — que NÃO expira sozinho como o cookie. Uma vez conectado,
//  o servidor renova o access_token (2h) pra sempre, sem intervenção.
//
//  FLUXO (uma vez por empresa):
//   1. admin abre  /magalu/conectar?empresa=girassol&k=ADMIN_KEY  (logado na
//      conta Magalu daquela empresa no navegador)
//   2. redireciona pro consentimento do id.magalu.com; o seller aprova
//   3. Magalu volta em /magalu/callback?code=...&state=girassol
//   4. trocamos o code por tokens e gravamos o refresh_token em
//      /data/magalu/<empresa>.json
//
//  DEPOIS: getAccessToken('girassol') devolve um access_token válido, usando
//  o refresh_token do disco e cacheando o access por ~110 min.
//
//  Este módulo NÃO mexe nos outros. É um handler global pendurado na raiz.
// ════════════════════════════════════════════════════════════════════════

const fs   = require('fs');
const path = require('path');
const { json, html, readBody } = require('../lib/http');
const { lerChaveAdmin } = require('../lib/http/chave-admin');
const _chaveNav = require('../lib/http/chave-no-navegador');   /* 17/12: a chave de admin fica no navegador — o servidor não a escreve nos links das telas */

const VERSAO = 'magalu-oauth versão ' + require('../lib/versao-automatica').criar({ raiz: path.join(__dirname, '..'), pastas: [['magalu-oauth', /\.js$/]] }).texto;   /* 11/12/2026: automática — a hora do deploy (lib/versao-automatica); ninguém sobe número */

const DATA_DIR = process.env.MAGALU_DATA_DIR || '/data/magalu';

// ── ARQUIVADOR DAS NF-e DE FULFILLMENT ────────────────────────────────
// O cron baixa sozinho 2x por dia e guarda no disco do Render (/data é o
// volume persistente — sobrevive a deploy). O painel só lista o que já está
// pronto: o download vira instantâneo, sem esperar a Magalu gerar.
const NF_DIR         = process.env.MAGALU_NF_DIR || (DATA_DIR + '/nf-fulfillment');
const NF_EMPRESAS    = (process.env.MAGALU_NF_EMPRESAS || 'good,amb').split(',').map(x => x.trim()).filter(Boolean);
const NF_DIAS        = 31;   // janela puxada sempre: o Bling ignora as repetidas, entao vale pegar tudo
const NF_MANTER      = 20;   // quantos arquivos guardar por empresa (com 4 rodadas/dia da ~2,5 dias)
const NF_CRON        = process.env.MAGALU_NF_CRON || '0 6,12,18,23 * * *';   // 6h, 12h, 18h e 23h, TZ do servico (America/Sao_Paulo)

// Endpoints do ID Magalu (OAuth) e da API pública.
// A tela de consentimento é /login (NÃO /oauth/authorize — esse devolve JSON
// de pre-authorization em vez de renderizar a tela). choose_tenants=true faz o
// Magalu perguntar QUAL loja autorizar — essencial pra conta que vê várias.
const OAUTH_AUTHORIZE = 'https://id.magalu.com/login';
const OAUTH_TOKEN     = 'https://id.magalu.com/oauth/token';

// Precisa BATER com o --redirect-uris usado na criação do client no idm.
const REDIRECT_URI = process.env.MAGALU_REDIRECT_URI
  || 'https://mover-pedidos-aguardando-x-atendido.onrender.com/magalu/callback';

// Escopos que o client foi criado com (leitura de pedidos e afins).
const SCOPES = (process.env.MAGALU_SCOPES
  || 'open:order-order-seller:read open:order-delivery-seller:read open:order-delivery-seller:write open:order-invoice-seller:read open:order-logistics-seller:read open:order-logistics-seller:write open:order-financial-report-seller:read open:portfolio-prices-seller:read open:portfolio-prices-seller:write open:portfolio-skus-seller:read open:portfolio-skus-seller:write open:portfolio-stocks-seller:read open:portfolio-stocks-seller:write open:logistic-carrier-shippings:read'
).trim();

/* 30/08: a lista vem de lib/empresas.js (env EMPRESAS) — antes era fixa aqui e empresa
   nova exigiria mexer no código. Getter porque a env pode mudar sem reiniciar o módulo. */
const _empresas = require('../lib/empresas');
const { semComprador } = require('../lib/magalu-sem-comprador');   /* 26/12/2026: sonda nenhuma devolve nome, documento, endereço ou contato de quem comprou */
const _leituraFin = require('../lib/magalu-financeiro-leitura');   /* 24/12/2026: o que cada transação do financeiro é */
const EMPRESAS_VALIDAS = new Proxy([], { get(_, p) { const l = _empresas.lista(); return typeof l[p] === 'function' ? l[p].bind(l) : l[p]; } });

// ── util de disco ────────────────────────────────────────────────────
function ensureDir(d) { try { fs.mkdirSync(d, { recursive: true }); } catch (e) {} }
function lerJson(p, def) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return def; } }
function gravarJson(p, o) { ensureDir(path.dirname(p)); require('../lib/escrita-atomica').gravarAtomico(p, JSON.stringify(o, null, 2), { sincronizar: true, modo: 0o600 }); }
function arqEmpresa(emp) { return path.join(DATA_DIR, emp + '.json'); }

function creds() {
  return {
    id:     String(process.env.MAGALU_CLIENT_ID || '').trim(),
    secret: String(process.env.MAGALU_CLIENT_SECRET || '').trim(),
    uuid:   String(process.env.MAGALU_CLIENT_UUID || '').trim()   // só p/ gerenciar o client na CLI (add-scope/update)
  };
}

/* 18/12/2026 — O APP DO MAGALU POR EMPRESA (NORTE-2026-11, item C; a regra do dono de 30/09: "cada CNPJ com app próprio nos
   marketplaces, sem dependência entre empresas" e de 06/11: "e se amanhã a GOOD fechar?"). Até aqui o Mover tinha UM app só
   (MAGALU_CLIENT_ID, criado na conta da GOOD) pras três: se a conta da GOOD sair do ar na incorporação, a Magalu da Girassol e
   da AMB cai junto. Agora cada empresa pode ter o DELA: `<EMPRESA>_MAGALU_CLIENT_ID` / `_SECRET` / `_UUID` (o nome de guarda
   em maiúsculas — GIRASSOL_, AMB_, GOOD_ —, a mesma convenção do `<EMPRESA>_MAGALU_SELLER`). Sem eles, o compartilhado, como era.
   ⚠️ O refresh só vale no app que o emitiu: renovar um token do app compartilhado com o app próprio (ou o contrário) seria
   recusado e a empresa cairia. Por isso a conexão guarda QUAL app a emitiu (`app`: 'proprio' | 'compartilhado' e o client_id,
   que não é segredo) e a renovação usa sempre aquele. Conexão antiga, sem a marca, veio do compartilhado. Passar pro app próprio
   = pôr as envs e reconectar em /magalu/conectar?empresa=<empresa> — o status diz quando isso falta. */
function _envDaEmpresa(emp, suf) { return String(emp || '').trim().toUpperCase() + '_MAGALU_' + suf; }
function credsProprias(emp) {
  const id = String(process.env[_envDaEmpresa(emp, 'CLIENT_ID')] || '').trim();
  const secret = String(process.env[_envDaEmpresa(emp, 'CLIENT_SECRET')] || '').trim();
  if (!id || !secret) return null;
  return { id, secret, uuid: String(process.env[_envDaEmpresa(emp, 'CLIENT_UUID')] || '').trim(), app: 'proprio' };
}
/* o app pra CONECTAR a empresa agora: o dela, se configurado; senão o compartilhado */
function credsDaEmpresa(emp) {
  return credsProprias(emp) || Object.assign(creds(), { app: 'compartilhado' });
}
/* o app que EMITIU a conexão gravada (é com ele que o refresh vale) */
function credsDaConexao(emp, st) {
  if (st && st.app === 'proprio') {
    const p = credsProprias(emp);
    if (!p) throw new Error('a conexão Magalu de ' + emp + ' foi feita com o app PRÓPRIO dela, mas ' + _envDaEmpresa(emp, 'CLIENT_ID') +
      ' / ' + _envDaEmpresa(emp, 'CLIENT_SECRET') + ' sumiram do Render — sem eles o refresh não renova');
    if (st.app_client_id && p.id !== st.app_client_id) throw new Error('a conexão Magalu de ' + emp + ' foi feita com OUTRO app próprio (o ' +
      _envDaEmpresa(emp, 'CLIENT_ID') + ' mudou) — reconecte em /magalu/conectar?empresa=' + emp);
    return p;
  }
  return Object.assign(creds(), { app: 'compartilhado' });
}

// ── troca de code/refresh por tokens ─────────────────────────────────
// authorization_code: a doc do Magalu usa Content-Type application/json.
// refresh_token: a doc usa application/x-www-form-urlencoded.
// Mandamos cada um no formato que a doc especifica.
async function trocarToken(params, app) {
  const { id, secret } = app || creds();
  const ehCode = params.grant_type === 'authorization_code';
  let headers, body;
  if (ehCode) {
    headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
    body = JSON.stringify(Object.assign({ client_id: id, client_secret: secret }, params));
  } else {
    headers = { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' };
    body = new URLSearchParams(Object.assign({ client_id: id, client_secret: secret }, params)).toString();
  }
  const r = await fetch(OAUTH_TOKEN, { method: 'POST', headers, body });
  const txt = await r.text();
  let j = null; try { j = JSON.parse(txt); } catch (e) {}
  return { ok: r.ok, status: r.status, json: j, corpo: txt.slice(0, 500) };
}

// Devolve um access_token válido pra empresa, renovando via refresh_token se preciso.
// Guarda o access em cache no próprio arquivo da empresa (com validade).
async function getAccessToken(emp) {
  const arq = arqEmpresa(emp);
  const st = lerJson(arq, null);
  if (!st || !st.refresh_token) throw new Error('empresa ' + emp + ' não conectada (sem refresh_token)');

  const agora = Date.now();
  if (st.access_token && st.access_exp && agora < st.access_exp - 60000) {
    return st.access_token; // cache ainda válido (margem de 1 min)
  }

  const res = await trocarToken({ grant_type: 'refresh_token', refresh_token: st.refresh_token }, credsDaConexao(emp, st));
  if (!res.ok || !res.json || !res.json.access_token) {
    throw new Error('falha ao renovar token de ' + emp + ': HTTP ' + res.status + ' ' + res.corpo);
  }
  const j = res.json;
  st.access_token = j.access_token;
  st.access_exp   = agora + (Number(j.expires_in || 7200) * 1000);
  if (j.refresh_token) st.refresh_token = j.refresh_token; // refresh rotativo, se vier
  st.atualizado = new Date().toISOString();
  gravarJson(arq, st);
  return st.access_token;
}

// ── rotas ────────────────────────────────────────────────────────────
// São chamadas pelo handler global só quando o path começa com /magalu/.
async function tratar(req, res, urlObj) {
  const { method } = req;
  const p = urlObj.pathname;
  const q = urlObj.searchParams;

  // /magalu/conectar?empresa=girassol  → manda o admin pro consentimento
  if (method === 'GET' && p === '/magalu/conectar') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) {
      json(res, 400, { ok: false, erro: 'empresa inválida', validas: EMPRESAS_VALIDAS });
      return true;
    }
    const { id, secret } = credsDaEmpresa(emp);
    if (!id || !secret) {
      json(res, 500, { ok: false, erro: 'faltam env ' + _envDaEmpresa(emp, 'CLIENT_ID') + ' / ' + _envDaEmpresa(emp, 'CLIENT_SECRET') +
        ' (o app desta empresa) ou MAGALU_CLIENT_ID / MAGALU_CLIENT_SECRET (o compartilhado) no Render' });
      return true;
    }
    const auth = OAUTH_AUTHORIZE
      + '?response_type=code'
      + '&client_id=' + encodeURIComponent(id)
      + '&redirect_uri=' + encodeURIComponent(REDIRECT_URI)
      + '&scope=' + encodeURIComponent(SCOPES)
      + '&choose_tenants=true'   // deixa o seller escolher QUAL loja está autorizando
      + '&prompt=consent'   // FORÇA a tela de permissões mesmo se já consentiu antes — necessário pra puxar ESCOPOS NOVOS no refresh token (senão a Magalu pula a tela e o token sai com os escopos antigos)
      + '&state=' + encodeURIComponent(emp);
    res.writeHead(302, { Location: auth, 'Cache-Control': 'no-store' });
    res.end();
    return true;
  }

  // /magalu/callback?code=...&state=girassol  → troca o code por tokens
  if (method === 'GET' && p === '/magalu/callback') {
    const code = String(q.get('code') || '').trim();
    const emp  = String(q.get('state') || '').toLowerCase().trim();
    const erroOAuth = q.get('error');

    if (erroOAuth) {
      html(res, 400, paginaSimples('Consentimento negado', 'O Magalu retornou: ' + esc(erroOAuth) + '. Tente de novo em /magalu/conectar?empresa=' + esc(emp)));
      return true;
    }
    if (!code || !EMPRESAS_VALIDAS.includes(emp)) {
      html(res, 400, paginaSimples('Callback inválido', 'Faltou code ou state válido. Recomece por /magalu/conectar?empresa=girassol'));
      return true;
    }

    /* o code foi emitido pro app com que a empresa foi mandada ao consentimento (o dela, se configurado) — a troca e a marca
       da conexão usam o MESMO app */
    const appCb = credsDaEmpresa(emp);
    const res2 = await trocarToken({
      grant_type: 'authorization_code',
      code: code,
      redirect_uri: REDIRECT_URI
    }, appCb);
    if (!res2.ok || !res2.json || !res2.json.refresh_token) {
      /* 17/12: o corpo cru do Magalu pode trazer access_token (resposta sem refresh_token cai aqui) — e esta rota é
         PÚBLICA (o Magalu redireciona pra ela). Passa pelo semSegredos antes de ir pra tela. */
      html(res, 502, paginaSimples('Falha ao obter token',
        'HTTP ' + res2.status + '<br><pre style="white-space:pre-wrap">' + esc(require('../lib/http/sem-segredos').semSegredos(res2.corpo)) + '</pre>'));
      return true;
    }
    const j = res2.json;
    gravarJson(arqEmpresa(emp), {
      empresa: emp,
      refresh_token: j.refresh_token,
      access_token: j.access_token || null,
      access_exp: j.access_token ? (Date.now() + Number(j.expires_in || 7200) * 1000) : 0,
      escopo: j.scope || SCOPES,
      app: appCb.app, app_client_id: appCb.id,   /* QUAL app emitiu (o client_id não é segredo): o refresh usa sempre ele */
      conectado_em: new Date().toISOString(),
      atualizado: new Date().toISOString()
    });
    html(res, 200, paginaSimples('✅ ' + emp.toUpperCase() + ' conectada',
      'Refresh token guardado. Essa empresa não precisa mais consentir.<br><br>'
      + 'Confira em /magalu/status '
      + '(precisa da ADMIN_KEY).'));
    return true;
  }

  // /magalu/status  → o que já está conectado (admin)
  if (method === 'GET' && p === '/magalu/status') {
    const out = {};
    for (const emp of EMPRESAS_VALIDAS) {
      const st = lerJson(arqEmpresa(emp), null);
      const propria = !!credsProprias(emp);
      const appConexao = st ? (st.app === 'proprio' ? 'proprio' : 'compartilhado') : null;
      out[emp] = st
        ? { conectado: true, conectado_em: st.conectado_em || null, atualizado: st.atualizado || null,
            tem_refresh: !!st.refresh_token, escopo: st.escopo || null,
            app: appConexao, app_proprio_configurado: propria,
            aviso: (propria && appConexao !== 'proprio')
              ? 'o app próprio está configurado, mas a conexão ainda é do compartilhado — reconecte em /magalu/conectar?empresa=' + emp
              : (appConexao === 'compartilhado' ? 'usando o app COMPARTILHADO (o da conta da GOOD): ponha ' + _envDaEmpresa(emp, 'CLIENT_ID') +
                ' / ' + _envDaEmpresa(emp, 'CLIENT_SECRET') + ' e reconecte pra não depender dela' : null) }
        : { conectado: false, app_proprio_configurado: propria };
    }
    const c = creds();
    const mask = s => !s ? null : (s.length <= 8 ? '…' : s.slice(0, 4) + '…' + s.slice(-4));
    json(res, 200, { ok: true, versao: VERSAO, client_configurado: !!(c.id && c.secret),
      client_uuid: mask(c.uuid), redirect_uri: REDIRECT_URI, escopos: SCOPES, empresas: out });
    return true;
  }

  // /magalu/teste?empresa=girassol  → tira um access token a limpo (admin), sem chamar a API de pedidos ainda
  if (method === 'GET' && p === '/magalu/teste') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    try {
      const tok = await getAccessToken(emp);
      /* 17/12: devolvia os 12 primeiros caracteres do token ("preview") — pedaço de credencial não sai em resposta. Fica o
         que o teste quer saber: o token veio, e o tamanho dele */
      json(res, 200, { ok: true, empresa: emp, access_token_len: tok.length, versao: VERSAO });
    } catch (e) {
      json(res, 502, { ok: false, empresa: emp, erro: String(e.message || e) });
    }
    return true;
  }

  // ── NF-e FULFILLMENT: painel + download do ZIP ───────────────────────
  //  /magalu/nf-full?k=ADMIN_KEY                          → painel
  //  /magalu/nf-full/baixar?empresa=amb&de=X&ate=Y&k=...  → devolve o .zip
  //
  //  CONTRATO DA API (confirmado na sonda de 26-27/07, AMB e GOOD):
  //    GET /seller/v1/invoices/fulfillment?start_date=AAAA-MM-DD&end_date=AAAA-MM-DD
  //    → 200 {"expires_on":"...","signed_url":"https://storage.googleapis.com/...zip"}
  //    O link e assinado e vale ~30 min. O ZIP tem os XMLs do periodo.
  //  Outros status que a API devolve e o que significam:
  //    408 REQUEST_TIMEOUT  → "esta sendo processado, tente de novo" (geracao assincrona)
  //    429 TOO_MANY_REQUESTS→ chamou rapido demais; espacar alguns segundos resolve
  //    503                  → instabilidade momentanea do lado deles
  //  Por isso o nfPedirLink (no arquivador, mais abaixo) REPETE em vez de desistir.
  //
  //  ⚠ TRAVA DE ADMIN: o index.js da RAIZ so exige ADMIN_KEY nos paths que
  //  estao na lista precisaAdmin dele, e /magalu/nf-full NAO esta nessa lista
  //  (de proposito — nao quis mexer no orquestrador). Entao a trava e feita
  //  AQUI DENTRO. Sem ela a rota ficaria publica e qualquer um baixaria as NFs.
  // ── ROTAS QUE A EXTENSAO DO CHROME USA ────────────────────────────
  //  A extensao roda DENTRO da aba do bling.com.br, entao o upload sai da
  //  sessao real do Diego — nada de cookie guardado, IP forjado ou User-Agent
  //  inventado. Ela so precisa de duas coisas daqui: saber o que esta
  //  pendente e baixar o ZIP ja separado por tipo.
  //  Por isso essas rotas (e a de baixar arquivo) liberam CORS pro bling.
  if (p.indexOf('/magalu/nf-full') === 0) {
    const origem = (req.headers && req.headers.origin) || '';
    if (/^https:\/\/(www\.)?bling\.com\.br$/.test(origem)) {
      res.setHeader('Access-Control-Allow-Origin', origem);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    if (method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
  }

  if (p === '/magalu/nf-full' || p === '/magalu/nf-full/baixar' || p === '/magalu/nf-full/arquivo' || p === '/magalu/nf-full/rodar' || p === '/magalu/nf-full/importar' || p === '/magalu/nf-full/cookie' || p === '/magalu/nf-full/cookie-testar' || p === '/magalu/nf-full/ext/estado' || p === '/magalu/nf-full/ext/registrar' || p === '/magalu/nf-full/diag') {
    const CHAVE_ADMIN = process.env.ADMIN_KEY || '';
    if (!CHAVE_ADMIN || lerChaveAdmin(req, urlObj) !== CHAVE_ADMIN) { json(res, 404, { error: 'not found', path: p }); return true; }

    const eData = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
    const fmtD  = d => d.toISOString().slice(0, 10);

    // ── ENTREGA UM ARQUIVO JA ARQUIVADO (instantaneo) ──
    if (p === '/magalu/nf-full/arquivo') {
      const nome = String(q.get('nome') || '');
      // so aceita o padrao exato do arquivador — barra qualquer ../ ou nome torto
      if (!/^[a-z]+-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/.test(nome)) { json(res, 400, { ok: false, erro: 'nome inválido' }); return true; }
      const cheio = path.join(NF_DIR, nome);
      let buf; try { buf = fs.readFileSync(cheio); } catch (e) { json(res, 404, { ok: false, erro: 'arquivo não está mais no disco' }); return true; }

      // tipo=saida  → vendas + remessas (tpNF=1)
      // tipo=entrada→ retornos simbólicos (tpNF=0)
      // sem tipo    → o ZIP original, do jeito que a Magalu mandou
      const tipo = String(q.get('tipo') || '').toLowerCase();
      const soNovas = String(q.get('novas') || '').toLowerCase().trim();   // valor = a empresa
      let saida_nome = nome;
      if (tipo === 'saida' || tipo === 'entrada') {
        let sep; try { sep = nfSeparar(buf); } catch (e) { json(res, 500, { ok: false, erro: 'não consegui abrir o zip: ' + String(e.message || e) }); return true; }
        let itens = (tipo === 'saida' ? sep.saida : sep.entrada);
        if (soNovas && BLING_IMP[soNovas]) {
          /* A089: sem conseguir ler o que já foi importado, não dá pra dizer quais são as novas — recusa em vez de mandar tudo */
          let impx; try { impx = nfLerImportadas(soNovas); } catch (e) { json(res, 500, { ok: false, erro: String(e.message || e).slice(0, 200) }); return true; }
          const ja = new Set(tipo === 'entrada' ? impx.entrada : impx.saida);
          itens = itens.filter(it => it.chave && !ja.has(it.chave));
        }
        if (!itens.length) { json(res, 404, { ok: false, erro: soNovas ? 'nenhuma nota nova nesse arquivo' : 'não há notas de ' + tipo + ' nesse arquivo' }); return true; }
        try { buf = nfMontarZip(itens); } catch (e) { json(res, 500, { ok: false, erro: 'falha ao montar o zip: ' + String(e.message || e) }); return true; }
        saida_nome = nome.replace(/\.zip$/, '') + '-' + (tipo === 'saida' ? 'SAIDA' : 'ENTRADA') + '.zip';
      }

      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="' + saida_nome + '"',
        'Content-Length': buf.length
      });
      res.end(buf);
      return true;
    }

    // ── MEDIDOR: ate que momento a exportacao da Magalu esta em dia ──
    //  Serve pra responder uma pergunta so: "a nota que falta no Bling nao
    //  veio porque o robo nao rodou, ou porque a Magalu ainda nao a colocou
    //  no pacote?". Le as datas de emissao (dhEmi) de dentro dos XMLs.
    if (p === '/magalu/nf-full/diag') {
      const empD = String(q.get('empresa') || '').toLowerCase().trim();
      if (!BLING_IMP[empD]) { json(res, 400, { ok: false, erro: 'empresa inválida (use good ou amb)' }); return true; }
      // ── MODO AO VIVO: /diag?empresa=amb&de=...&ate=... ──────────────
      //  Pede o pacote a Magalu NA HORA, com o intervalo que voce mandar, e
      //  diz ate que nota ele vai. Serve pra separar duas causas:
      //    - se um intervalo DIFERENTE traz notas mais recentes que o nosso
      //      arquivo do dia, entao a Magalu esta devolvendo CACHE por
      //      intervalo (o caminho do zip no storage inclui as datas)
      //    - se nem assim vem, a exportacao deles e que esta atrasada
      //  Nao grava nada, nao mexe no controle de chaves.
      const dvDe = String(q.get('de') || '').trim();
      const dvAte = String(q.get('ate') || '').trim();
      if (dvDe && dvAte) {
        let buf6;
        try { buf6 = await nfBaixarZip(empD, dvDe, dvAte); }
        catch (e) { json(res, 502, { ok: false, empresa: empD, periodo: { de: dvDe, ate: dvAte }, erro: String(e.message || e) }); return true; }
        let sep6; try { sep6 = nfSeparar(buf6); } catch (e) { json(res, 500, { ok: false, erro: String(e.message || e) }); return true; }
        const notas6 = sep6.saida.map(it => {
          const t = it.dados.toString('utf8', 0, Math.min(it.dados.length, 6000));
          return {
            numero: (/<nNF>(\d+)<\/nNF>/.exec(t) || [])[1] || null,
            emitida: (/<dhEmi>([^<]+)<\/dhEmi>/.exec(t) || [])[1] || null,
            destinatario: (/<dest>[\s\S]*?<xNome>([^<]+)<\/xNome>/.exec(t) || [])[1] || null
          };
        }).filter(x => x.emitida).sort((a7, b7) => a7.emitida.localeCompare(b7.emitida));
        json(res, 200, {
          ok: true, ao_vivo: true, empresa: empD, versao: VERSAO,
          agora_sp: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
          periodo: { de: dvDe, ate: dvAte },
          bytes: buf6.length, saida: sep6.saida.length, entrada: sep6.entrada.length,
          nota_mais_recente: notas6.length ? notas6[notas6.length - 1].emitida : null,
          ultimas_8: notas6.slice(-8)
        });
        return true;
      }

      const arqs = nfListar(empD);
      if (!arqs.length) { json(res, 200, { ok: true, empresa: empD, erro: 'nenhum arquivo baixado' }); return true; }

      const quantos = Math.min(parseInt(q.get('arquivos') || '4', 10) || 4, 10);
      const olhar = arqs.slice(0, quantos);
      const relatorio = olhar.map(a => {
        let sep; try { sep = nfSeparar(fs.readFileSync(path.join(NF_DIR, a.nome))); }
        catch (e) { return { arquivo: a.nome, erro: String(e.message || e) }; }
        const notas = sep.saida.map(it => {
          const t = it.dados.toString('utf8', 0, Math.min(it.dados.length, 6000));
          const dh = (/<dhEmi>([^<]+)<\/dhEmi>/.exec(t) || [])[1] || null;
          const nn = (/<nNF>(\d+)<\/nNF>/.exec(t) || [])[1] || null;
          const dest = (/<dest>[\s\S]*?<xNome>([^<]+)<\/xNome>/.exec(t) || [])[1] || null;
          return { numero: nn, emitida: dh, destinatario: dest, chave: it.chave };
        }).filter(x => x.emitida).sort((a2, b2) => a2.emitida.localeCompare(b2.emitida));

        return {
          arquivo: a.nome,
          baixado_em: a.em,
          saida: sep.saida.length, entrada: sep.entrada.length,
          nota_mais_antiga: notas.length ? notas[0].emitida : null,
          nota_mais_recente: notas.length ? notas[notas.length - 1].emitida : null,
          ultimas_5: notas.slice(-5)
        };
      });

      json(res, 200, {
        ok: true, empresa: empD, versao: VERSAO,
        agora_sp: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
        leia: 'Compare o "nota_mais_recente" de cada arquivo. Se os arquivos das 12h e 18h pararem na mesma nota do arquivo da manhã, a exportação da Magalu é que está atrasada — não o robô.',
        arquivos: relatorio
      });
      return true;
    }

    // ── EXTENSAO: o que esta pendente pra empresa logada ──
    //  A extensao manda o idEmpresa que leu da propria pagina do Bling, e a
    //  gente responde de quem e e o que falta. Assim ela nunca importa na
    //  conta errada — a fonte da verdade e a pagina, nao um chute.
    if (p === '/magalu/nf-full/ext/estado') {
      const idEmp = String(q.get('idEmpresa') || '').trim();
      const emp3 = Object.keys(BLING_IMP).find(e => String(BLING_IMP[e].idEmpresa) === idEmp);
      if (!emp3) { json(res, 404, { ok: false, erro: 'idEmpresa não reconhecido: ' + idEmp, conhecidos: Object.keys(BLING_IMP).map(e => ({ empresa: e, idEmpresa: BLING_IMP[e].idEmpresa })) }); return true; }

      const arqs = nfListar(emp3);
      if (!arqs.length) { json(res, 200, { ok: true, empresa: emp3, precisa: false, motivo: 'nenhum arquivo baixado ainda' }); return true; }
      const novoArq = arqs[0];
      // ANTES era "ja importou hoje?" — o que travava tudo depois da
      // primeira importacao do dia. Agora a pergunta e outra: "o arquivo
      // mais novo ja foi importado?". Assim, quantas vezes o cron rodar,
      // tantas levas a extensao importa — sem repetir a mesma.
      // A pergunta certa nao e "esse arquivo ja foi importado?" e sim
      // "tem NOTA nova aqui dentro?". Sem isso, as 4 rodadas diarias
      // mandariam o mesmo lote pro Bling rejeitar inteiro, todo dia.
      /* A089: a lista do que já foi importado ilegível = "não sei o que falta" (nunca "falta tudo") */
      let ultimo; try { ultimo = nfLerImportadas(emp3); } catch (e) { json(res, 500, { ok: false, empresa: emp3, erro: String(e.message || e).slice(0, 200) }); return true; }
      let nS = [], tS = 0, nE = [], tE = 0;
      try {
        const rS = nfNovasDoArquivo(emp3, novoArq.nome, 'S'); nS = rS.novas; tS = rS.todas.length;
        const rE = nfNovasDoArquivo(emp3, novoArq.nome, 'E'); nE = rE.novas; tE = rE.todas.length;
      } catch (e) { json(res, 500, { ok: false, erro: 'não consegui abrir o zip: ' + String(e.message || e) }); return true; }

      /* 17/12/2026 (o dono, depois de colar este JSON numa conversa e a chave ir junto: "Tem q ajustar essas configuracoes pra
         NUNCA LIBERAR A SENHA ADMIN KEY em nenhum acesso, teste, sonda, etc"): o link do ZIP NÃO leva mais a chave — a resposta
         devolvia a ADMIN_KEY de quem perguntou dentro de url_zip_saida/url_zip_entrada. Quem baixa (a Toolbox) põe a chave
         que ela já tem. */
      const url = (t) => '/magalu/nf-full/arquivo?nome=' + encodeURIComponent(novoArq.nome) + '&tipo=' + t + '&novas=' + emp3;

      // Hora da ULTIMA RODADA que deu certo pra esta empresa — inclusive quando
      // o resultado foi "sem notas". A extensao usa isto pra saber se o robo
      // esta saudavel: sem este campo, uma empresa que fica dias sem vender no
      // Full (a GOOD faz 1-2 notas por rodada) acenderia alarme de "travou"
      // so porque nao ha pacote novo pra baixar.
      let verificadoEm = null, verificadoVazio = false;
      try {
        /* 13/11: a última verificação BOA desta empresa fica guardada à parte (lib/magalu-nf-saude) — antes vinha só da
           última rodada, e uma rodada de outra empresa ("só GOOD") ou interrompida por um reinício apagava a desta: a
           extensão acendia "o servidor não verifica a Magalu" sem a empresa ter falhado. */
        const vEmp = require('../lib/magalu-nf-saude').verificadoDe(nfLerVerificados(), nfLerEstado(), emp3);
        if (vEmp) { verificadoEm = vEmp.em; verificadoVazio = Boolean(vEmp.vazio); }
      } catch (e) {}

      json(res, 200, {
        ok: true, empresa: emp3, versao: VERSAO,
        arquivo: novoArq.nome, baixado_em: novoArq.em, notas: novoArq.notas,
        verificado_em: verificadoEm, sem_notas_no_periodo: verificadoVazio,
        saida_no_arquivo: tS, entrada_no_arquivo: tE,
        novas: nS.length,              // compatibilidade com a extensao 1.0.5
        novas_saida: nS.length,
        novas_entrada: nE.length,
        precisa: (nS.length + nE.length) > 0,
        ja_importado_hoje: (nS.length + nE.length) ? null : { quando: ultimo.quando, arquivo: ultimo.arquivo, resumo: ultimo.resumo },
        ultima_importacao: ultimo.quando ? { quando: ultimo.quando, arquivo: ultimo.arquivo, guardadas_saida: ultimo.saida.length, guardadas_entrada: ultimo.entrada.length } : null,
        url_zip_saida: url('saida'),
        url_zip_entrada: url('entrada')
      });
      return true;
    }

    // ── EXTENSAO: registra o que o Bling respondeu ──
    if (p === '/magalu/nf-full/ext/registrar' && method === 'POST') {
      let corpo3 = {};
      try { corpo3 = await readBody(req); } catch (e) {}
      const emp4 = String(corpo3.empresa || '').toLowerCase();
      if (!BLING_IMP[emp4]) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
      // Marca como importadas as chaves que estavam no lote enviado.
      // So chega aqui se a extensao concluiu — ela nao registra em caso de erro.
      const tipoReg = (String(corpo3.tipo || 'S').toUpperCase() === 'E') ? 'entrada' : 'saida';
      /* 23/12 (Codex A089): o RECIBO só é dado depois de gravado. Antes, três falhas viravam "ok": a lista ilegível (lida
         como vazia), o arquivo do lote ausente/ilegível (ignorado: registrava zero chave) e a gravação que falhava (engolida)
         — a Toolbox mostrava "Pronto" e o lote reaparecia. Agora cada uma responde 500 com `recibo: false` e o motivo; a
         Toolbox já trata resposta que não é 2xx como "importadas no Bling, mas o REGISTRO no servidor falhou". */
      const semRecibo = (motivo, e) => { console.error('[magalu-nf] registro da ' + emp4 + ' NÃO gravado: ' + motivo + ' — ' + String((e && e.message) || e).slice(0, 160)); json(res, 500, { ok: false, recibo: false, empresa: emp4, tipo: tipoReg, erro: motivo + ': ' + String((e && e.message) || e).slice(0, 160) }); return true; };
      let antes; try { antes = nfLerImportadas(emp4); } catch (e) { return semRecibo('a lista das já importadas não pôde ser lida', e); }
      const jaTinha = new Set(antes[tipoReg]);
      let acrescentadas = 0;
      try {
        const r6 = nfNovasDoArquivo(emp4, String(corpo3.arquivo || ''), tipoReg === 'entrada' ? 'E' : 'S');
        r6.novas.forEach(it => { if (!jaTinha.has(it.chave)) { jaTinha.add(it.chave); acrescentadas++; } });
      } catch (e) { return semRecibo('o arquivo do lote não pôde ser aberto', e); }
      const reg = {
        quando: new Date().toISOString(), arquivo: corpo3.arquivo || null, resumo: corpo3.resumo || null, via: 'extensao',
        saida:   tipoReg === 'saida'   ? Array.from(jaTinha) : antes.saida,
        entrada: tipoReg === 'entrada' ? Array.from(jaTinha) : antes.entrada
      };
      try { nfGravarImportadas(emp4, reg); } catch (e) { return semRecibo('a lista das importadas não pôde ser gravada', e); }
      console.log('[magalu-nf] extensão importou ' + emp4 + ' (' + tipoReg + '): +' + acrescentadas + ' chaves novas');
      json(res, 200, { ok: true, empresa: emp4, tipo: tipoReg, chaves_novas: acrescentadas, guardadas_saida: reg.saida.length, guardadas_entrada: reg.entrada.length });
      return true;
    }

    // ── TESTA SE A SESSAO DO BLING ESTA VIVA (so leitura) ──
    if (p === '/magalu/nf-full/cookie-testar') {
      const emp2 = String(q.get('empresa') || '').toLowerCase().trim();
      if (!BLING_IMP[emp2]) { json(res, 400, { ok: false, erro: 'empresa inválida (use good ou amb)' }); return true; }
      const r2 = await blingTestarSessao(emp2);
      json(res, r2.viva ? 200 : 502, { empresa: emp2, versao: VERSAO, ...r2 });
      return true;
    }

    // ── PAGINA DE COLAR O COOKIE DO BLING ──
    // /magalu/nf-full/cookie?empresa=amb&k=ADMIN_KEY
    // Mesma ideia do /cookie-setup da Girassol: cola e salva em disco, sem
    // redeploy. Aceita o "Copiar como cURL" inteiro — ele extrai o cookie.
    if (p === '/magalu/nf-full/cookie') {
      const emp = String(q.get('empresa') || '').toLowerCase().trim();
      if (!BLING_IMP[emp]) { json(res, 400, { ok: false, erro: 'empresa inválida (use good ou amb)' }); return true; }
      const NOMES = { good: 'GOOD Import', amb: 'AMBTotal' };

      if (method === 'POST') {
        let corpo = {};
        try { corpo = await readBody(req); } catch (e) {}
        const bruto = String(corpo.texto || '');
        const cookie = blingExtrairCookie(bruto);
        if (!cookie || cookie.length < 20 || cookie.indexOf('=') < 0) {
          json(res, 400, { ok: false, erro: 'não achei um cookie válido no que você colou' }); return true;
        }
        const conf = blingConferirCookie(cookie);
        /* 17/12: a resposta dizia o "trecho ao redor" — 60 caracteres do PRÓPRIO cookie do Bling. Agora diz só em QUAL cookie
           (o nome) está o caractere ruim: resposta não leva pedaço de credencial. */
        if (!conf.ok) { json(res, 400, { ok: false, erro: conf.erro, posicao: conf.posicao, cookie_com_problema: cookie.slice(cookie.lastIndexOf(';', conf.posicao - 1) + 1).split('=')[0].trim().slice(0, 60) }); return true; }
        try { blingSalvarCookie(emp, cookie, blingExtrairUA(bruto)); } catch (e) { json(res, 500, { ok: false, erro: String(e.message || e) }); return true; }
        /* b44: sem PHPSESSID, dizer QUAIS cookies chegaram (só os nomes, nunca os valores) — a tela deixa de mandar "entrar de novo" às cegas */
        const nomes = cookie.split(';').map((x) => x.split('=')[0].trim()).filter(Boolean).slice(0, 15);
        json(res, 200, { ok: true, empresa: emp, caracteres: cookie.length, tem_phpsessid: /PHPSESSID=/i.test(cookie), nomes, user_agent: blingExtrairUA(bruto) || '(não veio no que você colou — vou usar um padrão)' });
        return true;
      }

      const atual = blingLerCookie(emp);
      const confAtual = atual ? blingConferirCookie(atual) : { ok: true };
      const st = (atual && !confAtual.ok) ? '<p class="nao">⚠ O cookie salvo está inválido: ' + confAtual.erro + '</p>' : atual
        ? '<p class="ok">✓ Já tem cookie salvo para ' + (NOMES[emp] || emp) + ' (' + atual.length + ' caracteres' + (/PHPSESSID=/i.test(atual) ? ', com PHPSESSID' : ', <b>sem PHPSESSID — suspeito</b>') + '). Cole de novo pra atualizar.</p>'
        : '<p class="nao">Nenhum cookie salvo para ' + (NOMES[emp] || emp) + ' ainda.</p>';

      html(res, 200, `<!doctype html><html lang="pt-br"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Cookie Bling — ${NOMES[emp] || emp}</title><style>
body{font:15px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0f1115;color:#e8eaed;margin:0;padding:24px}
.wrap{max-width:720px;margin:0 auto}h1{font-size:20px;margin:0 0 16px}
.card{background:#181b21;border:1px solid #2a2f3a;border-radius:10px;padding:18px;margin-bottom:16px}
textarea{width:100%;height:150px;background:#0f1115;color:#e8eaed;border:1px solid #2a2f3a;border-radius:6px;padding:10px;font-family:ui-monospace,Menlo,monospace;font-size:12px}
button{background:#1a73e8;color:#fff;border:0;padding:12px 20px;border-radius:8px;font:inherit;font-weight:600;cursor:pointer;margin-top:12px}
.ok{color:#81c995}.nao{color:#f28b82}ol{padding-left:20px}li{margin-bottom:6px}
.msg{margin-top:12px;font-weight:600;display:none}a{color:#8ab4f8}
</style></head><body><div class="wrap">
<h1>Cookie do Bling — ${NOMES[emp] || emp}</h1>
<div class="card">
  ${st}
  <ol>
    <li>Abra o Bling <b>logado na conta da ${NOMES[emp] || emp}</b></li>
    <li>F12 → aba <b>Rede</b> → clique em qualquer requisição para bling.com.br</li>
    <li>Botão direito → <b>Copiar</b> → <b>Copiar como cURL</b></li>
    <li>Cole tudo aqui embaixo e salve — eu extraio só o cookie</li>
  </ol>
  <textarea id="t" placeholder="cole aqui o cURL inteiro, ou só a linha do Cookie"></textarea>
  <button id="b">Salvar cookie</button>
  <a data-chave href="/magalu/nf-full/cookie-testar?empresa=${emp}" style="display:inline-block;margin-left:10px;margin-top:12px;background:#2a2f3a;color:#e8eaed;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">Testar sessão</a>
  <div class="msg" id="m"></div>
</div>
<div class="card" style="font-size:13px;color:#9aa0a6">
  Fica salvo em disco, não em variável de ambiente — por isso não derruba o serviço.<br>
  Vai vencer de tempos em tempos: quando vencer, o envio falha avisando, e você volta aqui e cola de novo.<br><br>
  <a data-chave href="/magalu/nf-full">← voltar para o painel</a>
</div>
</div>${_chaveNav.scriptDosLinks()}<script>
document.getElementById('b').addEventListener('click', async function(){
  var m = document.getElementById('m'); m.style.display='block'; m.style.color='#9aa0a6'; m.textContent='Salvando...';
  try{
    var r = await fetch(location.pathname + location.search, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({texto: document.getElementById('t').value})});
    var j = await r.json();
    if(j.ok){ m.style.color='#81c995'; m.textContent='✓ Salvo (' + j.caracteres + ' caracteres' + (j.tem_phpsessid?', com PHPSESSID':', SEM PHPSESSID — confira') + ')'; document.getElementById('t').value=''; }
    else { m.style.color='#f28b82'; m.textContent='✗ ' + (j.erro || 'falhou'); }
  }catch(e){ m.style.color='#f28b82'; m.textContent='✗ ' + e.message; }
});
</script></body></html>`);
      return true;
    }

    // ── MANDA UM ARQUIVO JA BAIXADO PRO BLING ──
    // /magalu/nf-full/importar?empresa=amb&nome=amb-2026-07-27-0900.zip&tipo=saida&k=
    if (p === '/magalu/nf-full/importar') {
      const emp = String(q.get('empresa') || '').toLowerCase().trim();
      const nome = String(q.get('nome') || '');
      const tipo = String(q.get('tipo') || 'saida').toLowerCase() === 'entrada' ? 'E' : 'S';
      if (!BLING_IMP[emp]) { json(res, 400, { ok: false, erro: 'empresa sem configuração de Bling: ' + emp }); return true; }
      if (!/^[a-z]+-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/.test(nome)) { json(res, 400, { ok: false, erro: 'nome inválido' }); return true; }
      let buf; try { buf = fs.readFileSync(path.join(NF_DIR, nome)); } catch (e) { json(res, 404, { ok: false, erro: 'arquivo não está mais no disco' }); return true; }
      try {
        const r = await blingImportar(emp, buf, tipo);
        json(res, 200, { ok: true, versao: VERSAO, arquivo: nome, ...r });
      } catch (e) {
        const msg = String(e.message || e);
        json(res, 502, {
          ok: false, arquivo: nome, empresa: emp, erro: msg,
          dica: msg.indexOf('COOKIE_EXPIRADO') === 0
            ? 'O cookie do Bling venceu. Recole em /magalu/nf-full/cookie?empresa=' + emp + ' (botão direito na requisição > Copiar como cURL).'
            : undefined
        });
      }
      return true;
    }

    // ── RODA A ROTINA NA MAO (mesma coisa que o cron faz) ──
    if (p === '/magalu/nf-full/rodar') {
      const so = String(q.get('empresa') || '').toLowerCase().trim();
      if (so && NF_EMPRESAS.indexOf(so) < 0) { json(res, 400, { ok: false, erro: 'empresa inválida: ' + so }); return true; }
      const d = nfDisparar('manual', so ? [so] : null);
      // Responde JA, com uma pagina que se atualiza sozinha — em vez de
      // segurar a conexao por minutos deixando a tela em branco.
      html(res, 200, `<!doctype html><html lang="pt-br"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Buscando na Magalu…</title><style>
body{font:15px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0f1115;color:#e8eaed;margin:0;padding:44px 24px;text-align:center}
.sp{width:38px;height:38px;margin:0 auto 22px;border:4px solid #2a2f3a;border-top-color:#1a73e8;border-radius:50%;animation:g 1s linear infinite}
@keyframes g{to{transform:rotate(360deg)}}
h1{font-size:19px;margin:0 0 10px}p{color:#9aa0a6;max-width:540px;margin:10px auto}
a{color:#8ab4f8}.box{background:#181b21;border:1px solid #2a2f3a;border-radius:10px;padding:18px;max-width:560px;margin:24px auto;text-align:left;font-size:13px;color:#9aa0a6}
</style></head><body>
<div class="sp"></div>
<h1>${d.disparou ? 'Buscando na Magalu…' : 'Já tem uma busca rodando'}</h1>
<p>Em 15 segundos eu te levo pro painel. <b>Pode fechar a aba</b> — o trabalho continua no servidor.</p>
<div class="box">
Pode levar vários minutos. A Magalu limita quantas vezes seguidas dá pra pedir o arquivo, e
quando ela responde "espera um pouco" o robô espera de verdade — 30s, 1min, 2min, 4min — em
vez de desistir. As duas empresas são pedidas com 2 minutos de intervalo, pelo mesmo motivo.
No painel aparece o andamento.
</div>
<p><a data-chave href="/magalu/nf-full">← ir agora pro painel</a></p>
${_chaveNav.scriptDosLinks()}${_chaveNav.scriptDeIrPara('/magalu/nf-full', 15000)}
</body></html>`);
      return true;
    }

    // ── PAINEL ──
    if (p === '/magalu/nf-full') {
      const hoje = new Date();
      // fmtD era UTC: depois das 21h de Brasilia o campo "Ate" vinha com amanha
      // (datas do período específico removidas junto com o painel manual)
      const NOMES = { good: 'GOOD Import', amb: 'AMBTotal', girassol: 'Girassol' };
      const prontos = nfListar(null);
      // bloco de andamento: enquanto roda, a pagina se recarrega sozinha
      const est = nfLerEstado();
      let andamento = '';
      if (nfRodando) {
        andamento = '<div class="card" style="border-color:#1a73e8"><div class="tit" style="color:#8ab4f8">Buscando na Magalu agora…</div>'
                  + '<div style="font-size:13px;color:#9aa0a6">Começou às ' + (est && est.inicio ? new Date(est.inicio).toLocaleTimeString('pt-BR') : '?')
                  + ' — empresas: ' + ((est && est.empresas) || []).join(', ')
                  + '. Pode levar vários minutos; esta página se atualiza sozinha.</div></div>';
      } else if (est && est.fim) {
        const houveErro = (est.resultado || []).some(x => !x.ok) || est.erro;
        andamento = '<div class="card" style="border-color:' + (houveErro ? '#f28b82' : '#2a2f3a') + '">'
                  + '<div class="tit">Última busca — ' + new Date(est.fim).toLocaleString('pt-BR') + '</div>'
                  + '<div style="font-size:13px;color:#9aa0a6">'
                  + (est.erro ? 'Erro: ' + est.erro : (est.resultado || []).map(x =>
                      (x.empresa === 'good' ? 'GOOD' : 'AMB') + ': ' + (x.ok
                        ? (x.vazio ? '— sem notas no período' : '✓ ' + (x.notas ? (x.notas.saida + ' saída / ' + x.notas.entrada + ' entrada') : 'ok'))
                        : '✗ ' + x.erro)
                    ).join('<br>'))
                  + '</div></div>';
      }
      const linhas = prontos.length
        ? prontos.map(f => {
            const d = f.em ? new Date(f.em) : null;
            const quando = d ? (String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0') + ' às ' + String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0')) : '?';
            const n = f.notas || {};
            const qtd = (typeof n.saida === 'number' || typeof n.entrada === 'number')
              ? ((n.saida || 0) + ' saída · ' + (n.entrada || 0) + ' entrada')
              : '';
            return '<div class="arq">'
                 + '<div class="cab"><span class="emp">' + (NOMES[f.empresa] || f.empresa) + '</span>'
                 + '<span class="qd">' + quando + '</span>'
                 + '<span class="tam">' + (f.bytes / 1024 < 1024 ? Math.round(f.bytes/1024) + ' KB' : (f.bytes/1048576).toFixed(1) + ' MB') + '</span></div>'
                 + (qtd ? '<div class="qtd">' + qtd + '</div>' : '')
                 + '</div>';
          }).join('')
        : '<p class="vazio">Nada arquivado ainda. O robô roda às 6h, 12h, 18h e 23h. Se quiser adiantar, clique em <b>Rodar agora</b>.</p>';
      html(res, 200, `<!doctype html><html lang="pt-br"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${nfRodando ? '<meta http-equiv="refresh" content="15">' : ''}
<title>NF-e Fulfillment Magalu</title><style>
*{box-sizing:border-box}body{font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0f1115;color:#e8eaed;margin:0;padding:24px}
.wrap{max-width:620px;margin:0 auto}h1{font-size:20px;margin:0 0 4px}
p.sub{color:#9aa0a6;margin:0 0 24px;font-size:13px}
.card{background:#181b21;border:1px solid #2a2f3a;border-radius:10px;padding:18px;margin-bottom:16px}
label{display:block;font-size:12px;color:#9aa0a6;margin-bottom:5px}
input[type=date]{background:#0f1115;color:#e8eaed;border:1px solid #2a2f3a;border-radius:6px;padding:9px;font:inherit;width:100%}
.linha{display:flex;gap:12px;margin-bottom:16px}.linha>div{flex:1}
.btns{display:flex;gap:12px;flex-wrap:wrap}
a.btn{flex:1;min-width:120px;text-align:center;text-decoration:none;background:#1a73e8;color:#fff;padding:13px 16px;border-radius:8px;font-weight:600}
a.btn.good{background:#0f9d58}a.btn:hover{opacity:.9}
.aviso{font-size:12px;color:#9aa0a6;margin-top:14px;padding-top:14px;border-top:1px solid #2a2f3a}
.erro{color:#f28b82;font-size:13px;margin-top:10px;display:none}
.tit{font-size:12px;text-transform:uppercase;letter-spacing:.5px;color:#9aa0a6;margin-bottom:12px}
.arq{padding:12px 12px 10px;border-radius:7px;border:1px solid #2a2f3a;margin-bottom:10px;background:#0f1115}
.cab{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.emp{font-weight:600;flex:1}.qd{color:#9aa0a6;font-size:13px}.tam{color:#9aa0a6;font-size:12px}
.qtd{color:#9aa0a6;font-size:12.5px;margin-top:2px}
.acoes{display:flex;gap:8px;flex-wrap:wrap}
a.mini{text-decoration:none;font-size:12.5px;font-weight:600;padding:7px 11px;border-radius:6px;background:#2a2f3a;color:#e8eaed}
a.mini.azul{background:#1a73e8;color:#fff}a.mini.roxo{background:#6f42c1;color:#fff}a.mini.verde{background:#0f9d58;color:#fff}a.mini:hover{opacity:.88}
a.btn.cinza{background:#2a2f3a;color:#e8eaed}
p.vazio{color:#9aa0a6;font-size:13px;margin:0}
</style></head><body><div class="wrap">
<h1>NF-e Fulfillment — Magalu</h1>
<p class="sub">O robô baixa sozinho às 6h, 12h, 18h e 23h. A extensão importa no Bling quando você abre o sistema.</p>
${andamento}
<div class="card">
  <div class="tit">Últimos pacotes que o robô baixou</div>
  ${linhas}
  <div class="btns" style="margin-top:14px">
    <a data-chave class="btn cinza" href="/magalu/nf-full/rodar">Rodar agora (as duas)</a>
    <a data-chave class="btn cinza" href="/magalu/nf-full/rodar?empresa=amb">só AMB</a>
    <a data-chave class="btn cinza" href="/magalu/nf-full/rodar?empresa=good">só GOOD</a>
    <a data-chave class="btn cinza" href="/magalu/nf-full">Atualizar lista</a>
  </div>
  <div class="aviso">Cookie do Bling:
    ${['good','amb'].map(e => (BLING_IMP[e].cookie()
        ? '<a data-chave href="/magalu/nf-full/cookie?empresa=' + e + '" style="color:#81c995">' + (e === 'good' ? 'GOOD' : 'AMB') + ' ✓</a>'
        : '<a data-chave href="/magalu/nf-full/cookie?empresa=' + e + '" style="color:#f28b82">' + (e === 'good' ? 'GOOD' : 'AMB') + ' — colar</a>')
        + (BLING_IMP[e].cookie() ? ' <a data-chave href="/magalu/nf-full/cookie-testar?empresa=' + e + '" style="color:#9aa0a6;font-size:12px">(testar)</a>' : '')).join(' &nbsp;|&nbsp; ')}
  </div>
  <div class="aviso">Se der erro de limite, use <b>só AMB</b> ou <b>só GOOD</b> e espere uns minutos entre uma e outra — a Magalu conta o limite por IP, e as duas empresas dividem o mesmo.</div>
  <div class="aviso"><b>SAÍDA</b> = vendas e remessas (importar no Bling como notas de <b>saída</b>).<br>
  <b>ENTRADA</b> = retornos simbólicos do depósito (importar como notas de <b>entrada</b>, num lote separado).<br>
  A Magalu manda os dois tipos no mesmo arquivo — por isso a separação.<br><br>
  "Rodar agora" leva de 20 a 60 segundos e devolve um texto técnico — depois volta aqui e clica em Atualizar lista.</div>
</div>
<div class="card" style="font-size:13px;color:#9aa0a6">
  <b style="color:#e8eaed">Como funciona:</b><br>
  A extensão do Bling importa sozinha quando você abre o sistema — não precisa baixar nem clicar em nada aqui.<br>
  Esta página é só pra acompanhar o robô e forçar uma busca se precisar.
</div>
</div>${_chaveNav.scriptDosLinks()}</body></html>`);
      return true;
    }

    // ── DOWNLOAD ──
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    const de  = String(q.get('de') || '').trim();
    const ate = String(q.get('ate') || '').trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida: ' + emp }); return true; }
    if (!eData(de) || !eData(ate))       { json(res, 400, { ok: false, erro: 'datas devem ser AAAA-MM-DD' }); return true; }
    if (de > ate)                        { json(res, 400, { ok: false, erro: 'data inicial depois da final' }); return true; }
    const dias = (new Date(ate) - new Date(de)) / 864e5;
    if (dias > 31)                       { json(res, 400, { ok: false, erro: 'período de ' + Math.round(dias) + ' dias; a Magalu aceita no máximo 31' }); return true; }

    let buf;
    try { buf = await nfBaixarZip(emp, de, ate); }
    catch (e) { json(res, 502, { ok: false, empresa: emp, periodo: { de, ate }, erro: String(e.message || e) }); return true; }

    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="NFs-' + emp + '-' + de + '_a_' + ate + '.zip"',
      'Content-Length': buf.length
    });
    res.end(buf);
    return true;
  }

  // ── SONDA NF-e FULFILLMENT (26/07) ──────────────────────────────────
  // /magalu/sonda?empresa=amb&nf=1[&de=2026-07-19&ate=2026-07-26][&delivery=UUID]
  //
  // POR QUE PENDURADA NO /magalu/sonda: esse path JÁ está na lista de rotas
  // admin do index.js da RAIZ. Criar /magalu/nf-full exigiria editar o
  // orquestrador da raiz — o arquivo que derrubou o serviço em 23/07. Não vale
  // o risco por uma sondagem.
  //
  // O QUE FAZ: chama GET /seller/v1/invoices/fulfillment PELADO (o 422 do
  // Magalu costuma listar os parâmetros obrigatórios pelo nome) e depois testa
  // uma matriz de nomes de parâmetro de período, porque a doc não renderiza os
  // parâmetros no HTML. Mostra status, content-type, tamanho e um pedaço do
  // corpo de cada tentativa. NÃO grava nada, NÃO importa nada.
  if (method === 'GET' && p === '/magalu/sonda' && q.get('nf')) {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }

    const fmt = d => d.toISOString().slice(0, 10);
    const hoje = new Date();
    const ate = String(q.get('ate') || fmt(hoje)).trim();
    const de  = String(q.get('de')  || fmt(new Date(hoje.getTime() - 7 * 864e5))).trim();

    let tok = '';
    try { tok = await getAccessToken(emp); }
    catch (e) { json(res, 502, { ok: false, erro: 'token: ' + String(e.message || e) }); return true; }
    const H = { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json' };

    // Lê a resposta SEM assumir que é JSON: se vier ZIP (o portal devolve um
    // .zip de 526 KB) ou XML puro, mede e identifica em vez de despejar lixo.
    async function inspecionar(url) {
      const t0 = Date.now();
      let r;
      try { r = await fetch(url, { headers: H, redirect: 'manual' }); }
      catch (e) { return { url: url.replace('https://api.magalu.com', ''), erro: String(e.message || e).slice(0, 160) }; }

      const ct  = r.headers.get('content-type') || '';
      const loc = r.headers.get('location') || null;
      let buf;
      try { buf = Buffer.from(await r.arrayBuffer()); } catch (e) { buf = Buffer.alloc(0); }

      const out = {
        url: url.replace('https://api.magalu.com', ''),
        status: r.status, content_type: ct.slice(0, 60), bytes: buf.length, ms: Date.now() - t0
      };
      if (loc) out.REDIRECT_PARA = loc.slice(0, 300);
      try {
        const hs = {};
        r.headers.forEach((v, k) => { if (!/^(date|server|connection|content-length)$/i.test(k)) hs[k] = String(v).slice(0, 120); });
        out.headers = hs;
      } catch (e) {}

      // assinatura de ZIP = PK\x03\x04
      if (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4B) { out.VEIO_ZIP = true; return out; }

      const txt = buf.toString('utf8');
      if (/^\s*<\?xml|<nfeProc|<NFe/i.test(txt)) { out.VEIO_XML = true; out.trecho = txt.slice(0, 300); return out; }

      let j = null; try { j = JSON.parse(txt); } catch (e) {}
      if (!j) { out.corpo = txt.slice(0, 500); return out; }

      out.json_chaves = Object.keys(j).slice(0, 20);
      // caça qualquer campo que pareça link de download (o portal devolve URL
      // assinada do storage.googleapis.com)
      const links = [];
      (function caca(o, base) {
        if (!o || typeof o !== 'object' || links.length > 8) return;
        for (const k of Object.keys(o)) {
          const v = o[k];
          const cam = base ? base + '.' + k : k;
          if (typeof v === 'string' && /^https?:\/\//i.test(v)) links.push(cam + ' = ' + v.slice(0, 200));
          else if (v && typeof v === 'object') caca(v, cam);
        }
      })(j, '');
      if (links.length) out.LINKS_ENCONTRADOS = links;
      out.corpo = JSON.stringify(j).slice(0, 700);
      return out;
    }

    const BASE = 'https://api.magalu.com/seller/v1/invoices/fulfillment';
    const tentativas = [];

    // 1) pelado — é aqui que o 422 entrega o nome dos parâmetros
    tentativas.push(await inspecionar(BASE));

    // 2) FASE 2 (26/07): o 422 confirmou que os parametros sao start_date e
    //    end_date. Com eles a API passou da validacao e devolveu 503 — entao o
    //    que falta descobrir e o FORMATO da data (e se o 503 e transitorio).
    const dorme = ms => new Promise(r => setTimeout(r, ms));
    const qs = (a, b, extra) => BASE + '?start_date=' + encodeURIComponent(a) + '&end_date=' + encodeURIComponent(b) + (extra || '');

    // 2a) o formato que deu 503, repetido 3x — separa 503 transitorio de 503 sempre
    for (let i = 0; i < 3; i++) {
      const t = await inspecionar(qs(de, ate));
      t.nota = 'data simples, tentativa ' + (i + 1) + '/3';
      tentativas.push(t);
      if (i < 2) await dorme(1500);
    }

    // 2b) variacoes de formato de data/hora
    const formatos = [
      [de + 'T00:00:00Z',       ate + 'T23:59:59Z',       'ISO com Z'],
      [de + 'T00:00:00',        ate + 'T23:59:59',        'ISO sem timezone'],
      [de + 'T00:00:00-03:00',  ate + 'T23:59:59-03:00',  'ISO com offset BR'],
      [de + ' 00:00:00',        ate + ' 23:59:59',        'data e hora com espaco'],
      [de + 'T00:00:00.000Z',   ate + 'T23:59:59.999Z',   'ISO com milissegundos']
    ];
    for (const f of formatos) {
      const t = await inspecionar(qs(f[0], f[1]));
      t.nota = f[2];
      tentativas.push(t);
    }

    // 2c) janelas menores — talvez o 503 seja volume de dados
    const t1 = await inspecionar(qs(ate, ate));            t1.nota = 'janela de 1 dia (so a data final)';   tentativas.push(t1);
    // 2d) paginacao no padrao Magalu (_limit / _offset)
    const t2 = await inspecionar(qs(de, ate, '&_limit=5&_offset=0')); t2.nota = 'com _limit=5 e _offset=0';  tentativas.push(t2);

    // 3) se passar &delivery=UUID, testa também a NF por entrega
    const dlv = String(q.get('delivery') || '').trim();
    if (dlv) {
      const t3 = await inspecionar(BASE + '?delivery_id=' + encodeURIComponent(dlv));
      t3.nota = 'delivery_id na rota de fulfillment (a alternativa que o 422 ofereceu)';
      tentativas.push(t3);
      const t4 = await inspecionar('https://api.magalu.com/seller/v1/deliveries/' + encodeURIComponent(dlv) + '/invoices');
      t4.nota = 'rota de NF por entrega';
      tentativas.push(t4);
    }

    json(res, 200, {
      ok: true, empresa: emp, versao: VERSAO,
      periodo_testado: { de, ate },
      leia: 'FASE 2: start_date e end_date ja estao confirmados. Agora procure qualquer linha com status DIFERENTE de 503 e de 422 — e veja o campo nota de cada tentativa pra saber qual formato de data foi usado.',
      tentativas
    });
    return true;
  }

  // /magalu/sonda?empresa=girassol[&code=NUMERO_LU]  → exploração (admin).
  // Achamos o endpoint: GET api.magalu.com/seller/v1/orders (200). O pedido traz
  // id (uuid do pedido), code (número LU visível) e deliveries[] (onde deve estar
  // o uuid do pacote que falta na URL /pedidos/<code>/<uuid>). Esta sonda pega 1
  // pedido (ou busca por code) e mostra TODOS os uuids candidatos, expandidos.
  // 10/08: PEDIDOS DO DIA — "marketplace primeiro, Bling é conferência". Lista as
  // vendas recentes direto da API da Magalu (purchased_at_from, filtro descoberto na
  // sonda da linha ~1012) pro vendasSync mostrar a venda NA HORA, antes do XML do
  // Full descer pro Bling. Campos do total são DEFENSIVOS (a estrutura exata do
  // pedido não foi 100% mapeada): &raw=1 devolve a 1ª order crua pra calibrarmos.
  // Uso: GET /magalu/pedidos-do-dia?empresa=amb&k=ADMIN_KEY[&desde=AAAA-MM-DD][&raw=1]
  // ── SONDA DO DETALHE DO PEDIDO (13/08) ────────────────────────────────────────────
  // Motivo: a LISTAGEM /seller/v1/orders devolve os itens SEM sku (medido: skus [null] em
  // todos os pedidos de 31/07 da AMB), e por isso as vendas Magalu entraram no histórico do
  // dashboard sem SKU — 116 unidades e R$ 16.390 em julho fora do ranking de produtos.
  // Regra do Diego neste projeto: não chutar endpoint — sondar e ver o retorno real primeiro.
  // Esta rota chama GET /seller/v1/orders/{id} e devolve o DETALHE com os dados pessoais do
  // comprador REMOVIDOS (fica só o que interessa: itens, sku, quantidade, valores).
  // Uso: GET /magalu/pedido-sonda?empresa=amb&id={uuid ou code}&k=ADMIN_KEY[&cru=1]
  if (method === 'GET' && p === '/magalu/pedido-sonda') {
    const empS = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(empS)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    const kS = lerChaveAdmin(req, urlObj);
    if (!process.env.ADMIN_KEY || kS !== process.env.ADMIN_KEY) { json(res, 404, { error: 'not found' }); return true; }
    const idS = String(q.get('id') || '').trim();
    if (!idS) { json(res, 400, { ok: false, erro: 'use ?id={uuid ou code do pedido}' }); return true; }
    let tokS = '';
    try { tokS = await getAccessToken(empS); }
    catch (e) { json(res, 502, { ok: false, erro: 'token: ' + String(e.message || e) }); return true; }
    const outS = { ok: true, empresa: empS, id: idS, tentativas: [] };
    // 2 caminhos possíveis pro detalhe — a sonda tenta os dois e mostra qual respondeu
    const alvos = [
      'https://api.magalu.com/seller/v1/orders/' + encodeURIComponent(idS),
      'https://api.magalu.com/seller/v1/orders/' + encodeURIComponent(idS) + '/items'
    ];
    for (const u of alvos) {
      try {
        const r = await fetch(u, { headers: { Authorization: 'Bearer ' + tokS, Accept: 'application/json' } });
        const tx = await r.text();
        let j = null; try { j = JSON.parse(tx); } catch (e) {}
        const linha = { url: u.replace('https://api.magalu.com', ''), status: r.status, tem_json: Boolean(j) };
        if (j) {
          // limpa dados pessoais antes de devolver (nunca expor comprador numa sonda): em qualquer profundidade, porque o endereço mora em deliveries[].shipping
          const limpo = semComprador(j);
          for (const campo of ['customer', 'delivery', 'shipping', 'billing', 'buyer', 'addresses', 'address']) { if (limpo[campo]) limpo[campo] = '(omitido)'; }
          const arr = limpo.items || limpo.products || limpo.order_items || (Array.isArray(limpo) ? limpo : null);
          linha.chaves_do_topo = Object.keys(limpo).slice(0, 25);
          linha.itens_qtd = Array.isArray(arr) ? arr.length : 0;
          linha.itens = Array.isArray(arr) ? arr.slice(0, 3) : null;   // item CRU: mostra onde o SKU realmente está
          if (q.get('cru') === '1') linha.cru = limpo;
        } else { linha.corpo = tx.slice(0, 300); }
        outS.tentativas.push(linha);
        if (r.ok && j) break;
        await new Promise(r2 => setTimeout(r2, 400));
      } catch (e) { outS.tentativas.push({ url: u.replace('https://api.magalu.com', ''), erro: String(e.message || e).slice(0, 160) }); }
    }
    json(res, 200, outS);
    return true;
  }

  if (method === 'GET' && p === '/magalu/pedidos-do-dia') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    const kD = lerChaveAdmin(req, urlObj);
    if (!process.env.ADMIN_KEY || kD !== process.env.ADMIN_KEY) { json(res, 404, { error: 'not found' }); return true; }
    let tok = '';
    try { tok = await getAccessToken(emp); }
    catch (e) { json(res, 502, { ok: false, erro: 'token: ' + String(e.message || e) }); return true; }
    const H = { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json' };
    const BASE = 'https://api.magalu.com/seller/v1/orders';
    const hj = new Date(); hj.setDate(hj.getDate() - 1);
    const desde = String(q.get('desde') || hj.toISOString().slice(0, 10)).slice(0, 10);
    const ate = /^\d{4}-\d{2}-\d{2}$/.test(String(q.get('ate') || '')) ? String(q.get('ate')) : '';   // 11/08: janela fechada (mês inteiro)
    const paginas = Math.min(60, Math.max(6, parseInt(q.get('paginas') || '6', 10) || 6));              // 50 por página
    const querRaw = q.get('raw') === '1';
    const out = { ok: true, empresa: emp, desde, ate: ate || null, pedidos: [] };
    let foraJanela = 0, semData = 0, lidos = 0;
    try {
      let cru1 = null;
      for (let off = 0; off < paginas * 50; off += 50) {
        const r = await fetch(BASE + '?_limit=50&_offset=' + off + '&purchased_at_from=' + encodeURIComponent(desde + 'T00:00:00Z'), { headers: H });
        const tx = await r.text();
        let j = null; try { j = JSON.parse(tx); } catch (e) {}
        const arr = (j && (j.results || j.orders || (Array.isArray(j) ? j : []))) || [];
        // (Codex PR#25) falha da Magalu NÃO pode virar "período vazio" com ok:true — quem
        // consome trataria como completo e o mês ficaria faltando pedidos pra sempre, calado.
        if (!r.ok) {
          out.http = { status: r.status, corpo: tx.slice(0, 200) };
          if (off === 0) { out.ok = false; out.erro = 'Magalu recusou a listagem: HTTP ' + r.status + ' ' + tx.slice(0, 100); }
          else { out.parcial = true; out.erro_lista = 'HTTP ' + r.status + ' na página ' + (off / 50 + 1); }
          break;
        }
        if (!arr.length) break;
        for (const o of arr) {
          if (!o) continue;
          if (!cru1) cru1 = o;
          const code = String(o.code || o.order_code || '').trim();
          if (!code) continue;
          // 11/08: a Magalu IGNORA o purchased_at_from (provado: 300 pedidos vieram com
          // datas velhas). Então filtramos AQUI, pela data que o pedido traz. Sem isto o
          // consumidor recebe o histórico inteiro achando que é "o dia".
          const dtP = String(o.purchased_at || o.created_at || '').slice(0, 10);
          if (dtP) { if (dtP < desde || (ate && dtP > ate)) { foraJanela++; continue; } } else { semData++; }
          // total DEFENSIVO — candidatos em ordem de plausibilidade; 0 = não achamos (calibrar com &raw=1)
          // 11/08 ⚠️ A MAGALU MANDA VALOR EM CENTAVOS nos campos `amounts.*`. Sem dividir,
          // o pedido de R$ 145,70 entrava como R$ 14.570 — julho foi pra R$ 1,87 MILHÃO no
          // dashboard. Regra: o que vem de `amounts` é centavo (÷100); `total_amount`/`total`
          // vêm em reais. `cru` fica na resposta pra conferência.
          let tot = 0, totFonte = null;
          if (o.amounts && o.amounts.total != null) { tot = Number(o.amounts.total) / 100; totFonte = 'amounts.total (centavos)'; }
          else if (o.amount && o.amount.total != null) { tot = Number(o.amount.total) / 100; totFonte = 'amount.total (centavos)'; }
          else if (o.total_amount != null) { tot = Number(o.total_amount); totFonte = 'total_amount'; }
          else if (o.total != null) { tot = Number(o.total); totFonte = 'total'; }
          tot = Number(tot) || 0;
          // 11/08: ITENS (SKU/qtd/valor) — sem eles a caça grava faturamento sem custo,
          // e a margem do pedido sai inflada. Leitura DEFENSIVA: a Magalu põe os itens ora
          // em `items`, ora dentro de cada `deliveries[]`, com nomes variados de campo.
          let itens = [];
          try {
            // (Codex PR#25) UMA representação só: a Magalu às vezes repete os mesmos itens em
            // `items` E dentro de cada `deliveries[]`. Concatenar duplicava quantidade, custo e
            // margem do pedido. Prioridade: items do pedido; só se vazio, os das entregas.
            let fontes = Array.isArray(o.items) && o.items.length ? o.items : [];
            if (!fontes.length) fontes = [].concat(...((o.deliveries || []).map(dl => dl.items || [])));
            itens = fontes.map(i3 => {
              const qtd = Number(i3.quantity != null ? i3.quantity : (i3.qty != null ? i3.qty : 1)) || 1;
              // (Codex PR#25) `amounts.total` é o total DA LINHA, não o unitário — quem consome
              // multiplica por qtd de novo. Convertido aqui, senão o faturamento sai qtd× maior.
              // mesmo cuidado com centavos nos ITENS (e `amounts.total` continua sendo o
              // total DA LINHA — vira unitário dividindo pela quantidade)
              let valor = null;
              if (i3.amounts && i3.amounts.unit != null) valor = Number(i3.amounts.unit) / 100;
              else if (i3.amounts && i3.amounts.total != null) valor = Number(i3.amounts.total) / 100 / (qtd || 1);
              // 13/08 (sonda do pedido real): unit_price é OBJETO { value, normalizer } em
              // centavos — Number(objeto) dava NaN e o valor caía nos campos seguintes.
              else if (i3.unit_price && i3.unit_price.value != null) valor = Number(i3.unit_price.value) / (Number(i3.unit_price.normalizer) || 100);
              else if (i3.unit_price != null) valor = Number(i3.unit_price);
              else if (i3.price != null) valor = Number(i3.price);
              else if (i3.total != null) valor = Number(i3.total) / (qtd || 1);
              return {
                // 13/08 — MEDIDO na sonda do pedido real: o item da Magalu traz SKU e nome dentro
                // de `info` (deliveries[].items[].info.sku = "FL-1011-PRETO"). Sem ler `info`, TODA
                // venda Magalu entrava no histórico com sku null — 116 unidades e R$ 16.390 fora
                // do ranking de produtos em julho/2026.
                sku: String((i3.sku || i3.seller_sku || i3.code || (i3.info && (i3.info.sku || i3.info.code)) || (i3.product && (i3.product.sku || i3.product.code)) || '')).trim() || null,
                desc: String((i3.name || i3.title || (i3.info && (i3.info.name || i3.info.description)) || (i3.product && i3.product.name) || '')).slice(0, 120) || null,
                qtd,
                valor: Number(valor) || 0
              };
            }).filter(x => x.sku || x.valor);
          } catch (e) {}
          out.pedidos.push({
            code,
            id: o.id || null,
            purchased_at: o.purchased_at || o.created_at || null,
            status: (o.status && (o.status.name || o.status)) || null,
            total: tot,
            total_fonte: totFonte,
            cliente: (o.customer && (o.customer.name || o.customer.nickname)) || '',
            itens
          });
        }
        lidos += arr.length;
        if (arr.length < 50) break;
        if (off + 50 >= paginas * 50) { out.truncado = true; break; }   // não fingir janela completa
        await new Promise(r2 => setTimeout(r2, 350));
      }
      if (querRaw && cru1) out.amostra_crua = semComprador(cru1);
      out.total_listado = out.pedidos.length;
      out.lidos_da_api = lidos; out.fora_da_janela = foraJanela; out.sem_data = semData;
      // se a API devolveu MUITO e quase tudo era velho, o filtro dela não funciona
      out.filtro_do_servidor_funciona = !(lidos >= 50 && foraJanela > out.pedidos.length);
    } catch (e) { out.ok = false; out.erro = String(e.message || e).slice(0, 180); }
    json(res, 200, out);
    return true;
  }

  if (method === 'GET' && p === '/magalu/sonda') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    const code = String(q.get('code') || '').trim();

    let tok = '';
    try { tok = await getAccessToken(emp); }
    catch (e) { json(res, 502, { ok: false, erro: 'token: ' + String(e.message || e) }); return true; }
    const H = { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json' };
    const BASE = 'https://api.magalu.com/seller/v1/orders';

    async function pega(url) {
      const r = await fetch(url, { headers: H });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      return { status: r.status, j, t };
    }

    // extrai todos os pares (caminho → uuid) de um objeto, pra achar qual uuid é o do pacote
    function uuids(o, base, acc) {
      acc = acc || {};
      base = base || '';
      const RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (o && typeof o === 'object') {
        for (const k of Object.keys(o)) {
          const v = o[k];
          const cam = base ? base + '.' + k : k;
          if (typeof v === 'string' && RE.test(v)) acc[cam] = v;
          else if (v && typeof v === 'object') uuids(v, cam, acc);
        }
      }
      return acc;
    }

    try {
      let url = BASE + '?_limit=' + (code ? '10' : '1') + (code ? ('&code=' + encodeURIComponent(code)) : '');
      let out = await pega(url);
      // se busca por code não achou nada, tenta sem filtro e casa pelo campo code no cliente
      let lista = out.j && (out.j.results || out.j.data || (Array.isArray(out.j) ? out.j : []));
      if (code && (!lista || !lista.length)) {
        const alt = await pega(BASE + '?_limit=50');
        const arr = alt.j && (alt.j.results || alt.j.data || []);
        lista = (arr || []).filter(x => String(x.code || '') === code);
        out = { status: alt.status, via: 'filtro-cliente' };
      }

      const pedido = (lista && lista[0]) || null;
      if (!pedido) {
        json(res, 200, { ok: true, empresa: emp, versao: VERSAO, status: out.status,
          nota: code ? 'não achei pedido com esse code' : 'lista vazia',
          amostra_bruta: out.j ? JSON.stringify(semComprador(out.j)).slice(0, 400) : (out.t || '').slice(0, 400) });
        return true;
      }

      json(res, 200, {
        ok: true, empresa: emp, versao: VERSAO,
        pedido_code: pedido.code || null,
        pedido_id: pedido.id || null,
        status_pedido: pedido.status || null,
        deliveries_qtd: Array.isArray(pedido.deliveries) ? pedido.deliveries.length : 0,
        TODOS_OS_UUIDS: uuids(pedido),
        estrutura_deliveries: Array.isArray(pedido.deliveries)
          ? pedido.deliveries.map(d => ({ chaves: Object.keys(d), id: d.id || null,
              code: d.code || null, packages: d.packages ? 'sim' : 'não' }))
          : null
      });
    } catch (e) {
      json(res, 500, { ok: false, erro: String(e.message || e) });
    }
    return true;
  }

  // /magalu/valores?empresa=girassol[&code=NUMERO][&status=canceled]  → (admin)
  // Raio-X de VALORES pra montar a margem real: despeja amounts INTEIRO (comissão,
  // frete, taxa, desconto), a lista de invoices, e caça QUALQUER campo com "return"
  // /"devol"/"refund"/"reverse" no pedido (frete de retorno é o que o Diego mais quer).
  // Sem &code pega o pedido mais recente; &status filtra (ex.: canceled/returned)
  // pra tentar achar um pedido COM devolução e ver como ela aparece.
  if (method === 'GET' && p === '/magalu/valores') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    const code = String(q.get('code') || '').trim();
    const status = String(q.get('status') || '').trim();

    let tok = '';
    try { tok = await getAccessToken(emp); }
    catch (e) { json(res, 502, { ok: false, erro: 'token: ' + String(e.message || e) }); return true; }
    const H = { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json' };
    const BASE = 'https://api.magalu.com/seller/v1/orders';

    async function pega(url) {
      const r = await fetch(url, { headers: H });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      return { status: r.status, j, t };
    }

    // acha TODOS os caminhos cujo nome sugere devolução/estorno/frete-de-volta
    function achaDevolucao(o, base, acc) {
      acc = acc || {}; base = base || '';
      const RE = /return|devol|refund|reverse|estorn|logistic.*reverse|reverse.*logistic/i;
      if (o && typeof o === 'object') {
        for (const k of Object.keys(o)) {
          const cam = base ? base + '.' + k : k;
          if (RE.test(k)) acc[cam] = (o[k] && typeof o[k] === 'object') ? '(objeto: ' + Object.keys(o[k]).join(',') + ')' : o[k];
          if (o[k] && typeof o[k] === 'object') achaDevolucao(o[k], cam, acc);
        }
      }
      return acc;
    }

    try {
      // 1) achar o pedido certo. Se for por code, a API às vezes ignora o &code=
      //    (pedido antigo fora da janela default), então paginamos fundo procurando.
      let pedido = null;
      let paginasVarridas = 0;
      // &status= opcional pra mirar a categoria certa (ex.: cancelled — a API pagina
      // "normais" por padrão e um cancelado pode não vir; então filtramos por status).
      const desde = String(q.get('desde') || '').trim();
      const statusFiltro = String(q.get('status') || '').trim();
      const filtroData = desde ? ('&purchased_at_from=' + encodeURIComponent(desde + 'T00:00:00Z')) : '';
      const filtroStatus = statusFiltro ? ('&status=' + encodeURIComponent(statusFiltro)) : '';
      if (code) {
        // varre em VÁRIOS status conhecidos, porque a listagem default pode omitir cancelados
        const statusParaVarrer = statusFiltro ? [statusFiltro] : ['', 'cancelled', 'canceled', 'delivered', 'finished'];
        for (const st of statusParaVarrer) {
          if (pedido) break;
          const fs = st ? ('&status=' + encodeURIComponent(st)) : '';
          let offset = 0;
          while (offset < 600 && !pedido) {  // 600 por status (12 páginas)
            const r = await pega(BASE + '?_limit=50&_offset=' + offset + filtroData + fs);
            const arr = r.j && (r.j.results || r.j.data || (Array.isArray(r.j) ? r.j : [])) || [];
            if (!arr.length) break;
            pedido = arr.find(x => String(x.code || '') === code) || null;
            paginasVarridas++;
            offset += 50;
          }
        }
        if (!pedido) {
          json(res, 200, { ok: false, empresa: emp, versao: VERSAO,
            nota: 'não achei o code=' + code + ' varrendo ' + paginasVarridas + ' páginas em vários status. A API pode paginar diferente do portal. Tente &status=cancelled explícito, ou me diga a POSIÇÃO do pedido na lista do portal.' });
          return true;
        }
      } else {
        // sem code: usa status (se veio) ou o mais recente
        let url = BASE + '?_limit=' + (status ? '20' : '1');
        if (status) url += '&status=' + encodeURIComponent(status);
        const out = await pega(url);
        const lista = out.j && (out.j.results || out.j.data || (Array.isArray(out.j) ? out.j : [])) || [];
        pedido = lista[0] || null;
        if (!pedido) {
          json(res, 200, { ok: true, empresa: emp, versao: VERSAO, status_http: out.status,
            nota: 'nenhum pedido' + (status ? ' com status=' + status : ''),
            bruto: out.j ? JSON.stringify(semComprador(out.j)).slice(0, 500) : (out.t || '').slice(0, 500) });
          return true;
        }
      }

      const d0 = Array.isArray(pedido.deliveries) && pedido.deliveries[0] ? pedido.deliveries[0] : {};

      // se pediram para cavar mais fundo (&fundo=1), busca eventos/shipping/logística/RETURNS
      let extra = null;
      if (q.get('fundo') === '1') {
        extra = { pedido_id: pedido.id, delivery_id: d0.id };
        // eventos da delivery (histórico de status — cancelamento/devolução costuma vir aqui)
        extra.eventos = d0.events || null;
        // shipping da delivery (frete, transportadora, custo)
        extra.shipping = d0.shipping || null;
        // os external_id das devoluções deste pedido (o custo do frete reverso mora atrás deles)
        const rets = (d0.returns || pedido.returns || []);
        extra.returns_ids = rets.map(r => r.external_id || r.id).filter(Boolean);
        const oid = pedido.id, did = d0.id;
        const retId = extra.returns_ids[0] || null;
        // candidatos de endpoint — inclui os de RETURNS pelo external_id (onde deve estar o frete reverso)
        const tentativas = [
          'https://api.magalu.com/seller/v1/orders/' + oid,
          'https://api.magalu.com/seller/v1/orders/' + oid + '/deliveries/' + did,
          'https://api.magalu.com/seller/v1/orders/' + oid + '/returns',
          'https://api.magalu.com/seller/v1/orders/' + oid + '/deliveries/' + did + '/returns'
        ];
        if (retId) {
          tentativas.push('https://api.magalu.com/seller/v1/returns/' + retId);
          tentativas.push('https://api.magalu.com/seller/v1/orders/' + oid + '/returns/' + retId);
          tentativas.push('https://api.magalu.com/seller/v1/reverse-logistics/' + retId);
          tentativas.push('https://api.magalu.com/seller/v1/returns?_limit=5&order_id=' + oid);
        }
        extra.endpoints = {};
        for (const u of tentativas) {
          try {
            const rr = await pega(u);
            extra.endpoints[u.replace('https://api.magalu.com', '')] = {
              status: rr.status,
              // se respondeu 200, mostra a estrutura INTEIRA (é aqui que pode estar o frete reverso)
              corpo: rr.status === 200 ? rr.j : (rr.j ? JSON.stringify(semComprador(rr.j)).slice(0, 150) : undefined)
            };
          } catch (e) { extra.endpoints[u.replace('https://api.magalu.com', '')] = { erro: String(e.message).slice(0, 100) }; }
        }
      }

      json(res, 200, semComprador({
        ok: true, empresa: emp, versao: VERSAO,
        pedido_code: pedido.code || null,
        status_pedido: pedido.status || null,
        // AMOUNTS inteiro do pedido (comissão, frete, taxa, desconto) — sem podar
        amounts_pedido: pedido.amounts || null,
        // a delivery também tem amounts próprios (por pacote)
        amounts_delivery0: d0.amounts || null,
        delivery0_chaves: Object.keys(d0),
        delivery0_status: d0.status || null,
        // invoices (nota) — pode ter valor/imposto oficial
        invoices: (d0.invoices || pedido.invoices || null),
        // returns/devolução se existir no corpo
        returns_delivery0: d0.returns || null,
        // varredura por qualquer campo de devolução/estorno/retorno no pedido inteiro
        CAMPOS_DEVOLUCAO: achaDevolucao(pedido),
        // chaves de topo do pedido, pra ver o que mais existe
        chaves_topo: Object.keys(pedido),
        // cavação profunda (só com &fundo=1)
        EXTRA: extra
      }));
    } catch (e) {
      json(res, 500, { ok: false, erro: String(e.message || e) });
    }
    return true;
  }

  // /magalu/financeiro?empresa=good[&code=NUMERO][&external_id=UUID]  → (admin)
  // Consulta a API de ANÁLISE FINANCEIRA (DRE) — a fonte oficial dos valores reais:
  // comissão, tarifa, MDR, frete real, e principalmente DEVOLUÇÃO (REFUND) + frete de
  // retorno. Só retorna pedidos Entregue/Cancelado a partir de 05/05/2026. Precisa do
  // escopo open:order-financial-report-seller:read (já autorizado nas 3 empresas).
  // Descobre o endpoint certo testando candidatos e mostra as transações cruas.
  /* 30/08 — CANCELAMENTOS E DEVOLUÇÕES DO MAGALU (o dono achou o buraco: venda cancelada
     continua contando como lucro no dashboard). Descoberto por sonda no pedido real
     1535770109894199: a API FINANCEIRA não mostra o estorno (agrupa pela janela da COMPRA,
     15 dias), mas a API de PEDIDOS traz status 'cancelled' e deliveries[].returns[] com a
     data. Então a fonte aqui é o pedido, não o extrato — diferente do TikTok. */
  /* 30/08 — SONDA DA LISTAGEM: a classificação saiu errada (todos os 33 como
     'pago_cancelado_com_nf', nenhum 'nao_pago') e a suspeita é que a LISTAGEM de pedidos
     não traz invoices/payments — eles apareceram só no DETALHE, na sonda anterior. Em vez
     de chutar, esta rota mostra o pedido CRU como a listagem devolve. */
  /* 30/08 — CRUZAMENTO: separa "NF de produto que nunca saiu" de "produto perdido".
     Os pedidos pago_cancelado_com_nf são ambíguos: NF emitida e sem devolução registrada
     pode ser cancelamento ANTES do despacho (cancela a nota, recupera o imposto) ou produto
     que foi e o cliente ficou com ele (prejuízo de verdade). Duas pontas respondem:
       • a conversa do Devoluções diz se VOLTOU (remessa reversa do ticket Magalu);
       • daqui se diz se SAIU (etiqueta anexada no checkout).
     Esta rota chama a primeira e devolve o cruzamento; a etiqueta entra quando o módulo do
     checkout responder — por ora vem como indefinido, que é honesto e não inventa conclusão. */
  if (method === 'GET' && p === '/magalu/cruzar-cancelados') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    const cancLib = require('../lib/magalu-cancelados');
    const cruzLib = require('../lib/magalu-cruzar');
    const arqC = path.join(DATA_DIR, 'cancelados-' + emp + '.json');
    let g = null;
    try { g = JSON.parse(fs.readFileSync(arqC, 'utf8')); } catch (e) { g = null; }
    if (!g || !g.pedidos) { json(res, 400, { ok: false, erro: 'sem cache — rode /magalu/cancelados-coletar?empresa=' + emp }); return true; }

    /* só os que têm NF: sem nota não há imposto a recuperar nem decisão a tomar */
    /* Codex #300: se a coleta rodou sem &seller=, o cache pode ter pedido de OUTRO seller
       (o token do Magalu alcança). Filtra pelo seller da empresa quando ele é conhecido. */
    const sellerEsperado = { girassol: 'magazinegirassol', amb: 'ambtotal', good: 'goodimport-magazine' }[emp];
    /* Codex #300 r2: registro SEM seller (cache antigo, gravado antes de guardarmos o campo)
       não pode passar por padrão — pode ser de outro seller que o token alcança. Fica de
       fora e é contado, pra ficar claro que existe e precisa de recoleta. */
    const todosNF = Object.values(g.pedidos).filter(x => x && x.tem_nf && x.classe !== 'pedido_teste');
    const semSeller = todosNF.filter(x => !x.seller).length;
    /* Codex #300 r3: o seller pode vir como NOME ('ambtotal') ou como ID ('GENPUB.<uuid>'),
       dependendo de como o registro foi gravado. Comparação estrita pelo nome descartaria
       tudo e o dono veria resultado VAZIO sem entender por quê. Aceita os dois: bate se o
       nome confere OU se o valor contém o nome esperado. */
    const doSeller = (v) => {
      const s = String(v || '').toLowerCase();
      if (!s) return false;
      if (!sellerEsperado) return true;
      return s === sellerEsperado || s.includes(sellerEsperado) || sellerEsperado.includes(s);
    };
    const comNF = todosNF.filter(x => doSeller(x.seller));
    /* Codex #300 r3: se sobrou nada MAS havia registros sem seller, dizer isso em vez de
       devolver lista vazia sem explicação. */
    if (!comNF.length && semSeller) {
      json(res, 200, { ok: true, empresa: emp, total: 0, ignorados_sem_seller: semSeller,
        nota: semSeller + ' registro(s) no cache não têm o campo seller (gravados antes) — rode /magalu/cancelados-coletar?empresa=' + emp + ' pra incluí-los' });
      return true;
    }
    const codes = comNF.map(x => String(x.code)).filter(Boolean);
    if (!codes.length) { json(res, 200, { ok: true, empresa: emp, total: 0, nota: 'nenhum cancelado com NF no cache' }); return true; }

    /* ponta 1: remessas reversas (serviço de Devoluções) */
    /* Codex #300: usar as envs que o resto do sistema já usa pra falar com o serviço de
       Devoluções (lib/avisar-devolucoes.js), em vez de inventar host e reaproveitar a
       ADMIN_KEY daqui — as duas aplicações podem ter chaves diferentes. */
    const HOST_DEV = (process.env.DEVOLUCOES_URL || 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com').replace(/\/+$/, '');
    const chave = process.env.DEVOLUCOES_KEY || '';
    if (!chave) { json(res, 200, { ok: false, erro: 'DEVOLUCOES_KEY não configurada — sem ela não dá pra consultar as remessas reversas' }); return true; }
    let reversas = {}, erroRev = null;
    try {
      /* Codex #300: em LOTES — uma querystring com dezenas de códigos estoura o limite de
         URL e o servidor pode truncar em silêncio. 25 por vez, com pausa. */
      for (let i = 0; i < codes.length; i += 25) {
        const lote = codes.slice(i, i + 25);
        /* b43 (V-03 do Devoluções): a chave vai no HEADER x-admin-key, nunca na URL — chave na querystring vaza em
           log, histórico e referer, e o Devoluções vai parar de aceitar `?k=` (ele aceita o header desde o b256 de lá). */
        const url = HOST_DEV + '/api/magalu/reversas-por-pedido?codes=' + encodeURIComponent(lote.join(','));
        const ctrl = new AbortController();
        const prazo = setTimeout(() => ctrl.abort(), 20000);
        let dd = null;
        try {
          const rr = await fetch(url, { signal: ctrl.signal, headers: { 'x-admin-key': chave } });
          if (!rr.ok) { erroRev = 'HTTP ' + rr.status; break; }
          /* Codex #300: o prazo tem que cobrir a LEITURA do corpo também */
          dd = await rr.json();
        } catch (e) {
          erroRev = (e && e.name === 'AbortError') ? 'serviço de Devoluções não respondeu em 20s' : String(e.message || e).slice(0, 140);
          break;
        } finally { clearTimeout(prazo); }
        const lista = Array.isArray(dd) ? dd : (dd && (dd.resultado || dd.linhas || dd.pedidos));
        /* Codex #300: 200 com corpo inesperado é FALHA, não "nenhuma reversa" — senão
           tudo apareceria como sem pacote voltando, que é a conclusão perigosa. */
        if (!Array.isArray(lista)) { erroRev = 'resposta em formato inesperado do serviço de Devoluções'; break; }
        for (const it of lista) {
          const c = String(it && (it.code || it.order_code) || '');
          if (c) reversas[c] = { tem_reversa: !!(it.tem_reversa || it.reverse_code), reverse_code: it.reverse_code || null,
                                 ticket_id: it.ticket_id || null, motivo: it.motivo || null,
                                 tem_ticket: it.tem_ticket == null ? null : !!it.tem_ticket };
        }
        await new Promise(s => setTimeout(s, 250));
      }
      /* se a consulta falhou, NÃO seguir com reversas vazias: classificaria tudo como sem
         pacote voltando e alguém cancelaria NF de produto que está voltando. */
      if (erroRev) reversas = null;
    } catch (e) { erroRev = String(e.message || e).slice(0, 140); }

    /* Codex #303: o "saiu" agora vem das DATAS que a coleta já gravou, não de uma consulta
       ao checkout que ficou desnecessária. Sem isso, as linhas saíam com saiu_conhecido
       false mesmo tendo a informação. */
    const saiu = {};
    for (const x of comNF) {
      if (x.entregue_em || x.enviado_em) saiu[String(x.code)] = true;
      else if (x.classe === 'nf_sem_saida') saiu[String(x.code)] = false;
    }

    if (!reversas) { json(res, 200, { ok: false, empresa: emp, erro_reversas: erroRev,
      erro: 'não deu pra consultar as remessas reversas — sem isso a classificação seria enganosa' }); return true; }
    const r = cruzLib.cruzar(comNF, reversas, saiu);
    json(res, 200, Object.assign({ ok: true, empresa: emp, consultados: codes.length,
      ignorados_sem_seller: semSeller,   /* recolete pra incluí-los: /magalu/cancelados-coletar */
      reversas_respondidas: Object.keys(reversas).length, erro_reversas: erroRev,
      /* Codex #303: o texto ainda mandava "esperar a etiqueta do checkout", que não existe
         mais como dependência — indefinido agora significa cache velho, sem as datas. */
      leia: 'nf_sem_saida = cancelar a NF ou devolução SEM entrada de estoque (recupera o imposto) · saiu_e_nao_entregou = o produto deve ter voltado, conferir no recebimento · entregue_e_cancelado = conferir se voltou antes de dar baixa · entregue_apos_estorno = prejuízo integral, vale contestar · estorno_sem_remessa = pode haver pacote a caminho · indefinido = registro sem as datas do shipping, rode /magalu/cancelados-coletar pra atualizar' }, r));
    return true;
  }

  /* 30/08 — SONDA DOS EVENTOS DO PACOTE. Conferindo 4 dos 14 cancelados-com-NF da GOOD à
     mão, apareceram QUATRO tratamentos diferentes, e o que os separa está no HISTÓRICO DO
     PACOTE, não nos campos que já leio:
       · "Pedido Recebido em Loja" e para          → nunca saiu do CD (NF sem estoque)
       · "retornou a Filial por Insucesso"          → voltou (NF com estoque)
       · "produto foi entregue" ANTES do estorno    → devolução do cliente (NF com estoque)
       · "produto foi entregue" DEPOIS do estorno   → prejuízo total (contestar)
     O pedido cru traz deliveries[].events[], mas na amostra veio só {event_external_id,
     event_date} — sem descrição. Esta rota mostra os eventos crus de um pedido específico
     pra saber se dá pra classificar por eles ou se o id precisa de um de-para. */
  if (method === 'GET' && p === '/magalu/sonda-eventos') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    const code = String(q.get('code') || '').trim();
    if (!code) { json(res, 400, { ok: false, erro: 'informe ?code=<numero do pedido>' }); return true; }
    let tok = '';
    try { tok = await getAccessToken(emp); }
    catch (e) { json(res, 502, { ok: false, erro: 'token: ' + String(e.message || e).slice(0, 140) }); return true; }
    const H = { Authorization: 'Bearer ' + tok, Accept: 'application/json' };

    /* acha o pedido varrendo a listagem de cancelados (o mesmo caminho que funciona hoje) */
    let pedido = null, falhaBusca = null, truncouTudo = false;
    const desdeISO = new Date(Date.now() - 365 * 86400000).toISOString();
    for (const st of ['cancelled', 'canceled']) {
      let truncouBusca = false;
      for (let off = 0; off < 2000 && !pedido; off += 50) {
        /* Codex #301 r2: bater no teto de 2000 sem achar não é "pedido inexistente" — a
           varredura é que acabou antes. Dizer 404 aí mandaria alguém procurar em outro
           lugar um pedido que existe. */
        if (off + 50 >= 2000) truncouBusca = true;
        let rr = null;
        /* Codex #301: falha de rede/HTTP não pode virar "pedido não existe" — quem lê
           concluiria que o pedido sumiu quando a listagem é que falhou. */
        try { rr = await fetch('https://api.magalu.com/seller/v1/orders?_limit=50&_offset=' + off + '&status=' + st + '&updated_at__gte=' + encodeURIComponent(desdeISO), { headers: H }); }
        catch (e) { falhaBusca = String(e.message || e).slice(0, 120); break; }
        if (!rr.ok) { falhaBusca = 'HTTP ' + rr.status + ' na listagem'; break; }
        const dd = await rr.json().catch(() => null);
        const lista = Array.isArray(dd) ? dd : (dd && (dd.results || dd.data || dd.orders)) || [];
        if (!lista.length) break;
        pedido = lista.find(x => String(x && x.code || '') === code) || null;
        if (lista.length < 50) break;
        await new Promise(s => setTimeout(s, 200));
      }
      if (truncouBusca) truncouTudo = true;
      if (pedido) break;
    }
    if (!pedido) {
      const parcial = falhaBusca || truncouTudo;
      json(res, parcial ? 502 : 404, { ok: false,
        erro: falhaBusca ? ('não deu pra varrer a listagem: ' + falhaBusca + ' — o pedido pode existir')
            : truncouTudo ? ('varredura parou no limite de páginas sem achar ' + code + ' — o pedido pode existir mais atrás')
            : ('pedido ' + code + ' não encontrado entre os cancelados'),
        falha_na_busca: !!falhaBusca, busca_truncada: !!truncouTudo });
      return true;
    }

    /* Codex #301: pedido pode ter VÁRIAS entregas (split) — olhar só a primeira esconderia
       justamente a que teve o insucesso ou a entrega tardia. */
    const entregas = Array.isArray(pedido.deliveries) ? pedido.deliveries : [];
    const ent = entregas[0] || {};
    const eventos = [];
    entregas.forEach((d, i) => (Array.isArray(d && d.events) ? d.events : []).forEach(e => eventos.push(Object.assign({ _entrega: i, _entrega_status: d.status }, e))));
    /* tentativas de trazer o histórico com TEXTO, que é o que classificaria sozinho */
    const tentativas = [];
    for (const cam of [
      '/seller/v1/orders/' + encodeURIComponent(pedido.id || '') + '/events',
      '/seller/v1/orders/' + encodeURIComponent(pedido.id || '') + '/deliveries/' + encodeURIComponent(ent.id || '') + '/events',
      '/seller/v1/orders/' + encodeURIComponent(pedido.id || '') + '/tracking',
    ]) {
      if (/\/\/|undefined/.test(cam)) continue;
      let r2 = null;
      try { r2 = await fetch('https://api.magalu.com' + cam, { headers: H }); }
      catch (e) { tentativas.push({ caminho: cam, erro: String(e.message || e).slice(0, 100) }); continue; }
      const corpo = await r2.json().catch(() => null);
      tentativas.push({ caminho: cam, http: r2.status,
        campos: corpo && typeof corpo === 'object' ? Object.keys(Array.isArray(corpo) ? (corpo[0] || {}) : corpo) : null,
        amostra: corpo ? JSON.parse(JSON.stringify(corpo)).slice ? corpo.slice(0, 3) : corpo : null });
      await new Promise(s => setTimeout(s, 250));
    }
    json(res, 200, semComprador({ ok: true, empresa: emp, code,
      status_pedido: pedido.status, status_entrega: ent.status,
      /* o que já temos hoje */
      eventos_da_entrega: eventos,
      campos_do_evento: eventos.length ? Object.keys(eventos[0]) : null,
      shipping_cancelled_at: (ent.shipping && ent.shipping.cancelled_at) || null,
      /* Codex #301: sem a data do ESTORNO não dá pra saber se a entrega veio antes ou
         depois dele — e é exatamente essa ordem que separa 'devolução do cliente' de
         'prejuízo integral' (no 1545570114294804 o estorno foi 13/07 21:02 e a entrega
         14/07 09:10, no dia seguinte). */
      returns_da_entrega: entregas.map((d, i) => ({ entrega: i, returns: Array.isArray(d.returns) ? d.returns : [] })),
      atualizado_em: pedido.updated_at || null, comprado_em: pedido.purchased_at || null,
      campos_do_shipping: ent.shipping ? Object.keys(ent.shipping) : null,
      /* onde o texto pode estar */
      tentativas,
      leia: 'procuro um evento com TEXTO (entregue / retornou a filial / recebido em loja). Se só vier event_external_id, precisamos do de-para desses ids.' }));
    return true;
  }

  if (method === 'GET' && p === '/magalu/sonda-listagem') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    let tok = '';
    try { tok = await getAccessToken(emp); }
    catch (e) { json(res, 502, { ok: false, erro: 'token: ' + String(e.message || e).slice(0, 140) }); return true; }
    const H = { Authorization: 'Bearer ' + tok, Accept: 'application/json' };
    const status = String(q.get('status') || 'cancelled');
    const desdeISO = new Date(Date.now() - (Number(q.get('dias')) || 90) * 86400000).toISOString();
    let r = null;
    try { r = await fetch('https://api.magalu.com/seller/v1/orders?_limit=3&status=' + encodeURIComponent(status) + '&purchased_at__gte=' + encodeURIComponent(desdeISO), { headers: H }); }
    catch (e) { json(res, 502, { ok: false, erro: String(e.message || e).slice(0, 140) }); return true; }
    let d = {};
    try { d = await r.json(); } catch (e) { d = {}; }
    const lista = Array.isArray(d) ? d : (d.results || d.data || d.orders || []);
    const um = lista[0] || null;
    const entrega0 = um && Array.isArray(um.deliveries) ? um.deliveries[0] : null;
    json(res, 200, {
      ok: true, empresa: emp, http: r.status, status_pedido_filtrado: status, itens_na_pagina: lista.length,
      /* é isto que decide o conserto: quais campos a LISTAGEM traz */
      chaves_do_pedido: um ? Object.keys(um) : null,
      tem_payments: !!(um && um.payments), tem_approved_at: !!(um && um.approved_at),
      chaves_da_entrega: entrega0 ? Object.keys(entrega0) : null,
      tem_invoices_na_entrega: !!(entrega0 && entrega0.invoices),
      amostra_status: lista.map(x => ({ code: x && x.code, status: x && x.status, approved_at: x && x.approved_at || null })),
      pedido_cru: semComprador(um),
    });
    return true;
  }

  /* 25/12/2026 — A MODALIDADE DA ENTREGA (Agência, Full, Vapt) nos pedidos de verdade: conta os valores dos campos de transporte. Só leitura, sem dado
     de comprador (lib/magalu-modalidade). GET /magalu/sonda-modalidade?empresa=amb&dias=40&k=SUA_ADMIN_KEY */
  if (method === 'GET' && p === '/magalu/sonda-modalidade') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    if (!process.env.ADMIN_KEY || lerChaveAdmin(req, urlObj) !== process.env.ADMIN_KEY) { json(res, 404, { error: 'not found' }); return true; }
    const dias = Math.min(120, Math.max(1, Math.round(Number(q.get('dias'))) || 40)), PAGINAS = 6, POR_PAGINA = 50;
    let tok = '';
    try { tok = await getAccessToken(emp); }
    catch (e) { json(res, 502, { ok: false, erro: 'o acesso ao Magalu desta empresa não está disponível' }); return true; }
    const desde = new Date(Date.now() - dias * 86400000).toISOString(), lista = []; let parou = null;
    for (let i = 0; i < PAGINAS; i++) {
      let r = null, d = null;
      try { r = await fetch('https://api.magalu.com/seller/v1/orders?_limit=' + POR_PAGINA + '&_offset=' + (i * POR_PAGINA) + '&purchased_at__gte=' + encodeURIComponent(desde), { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); d = r.ok ? await r.json() : null; }
      catch (e) { parou = 'o Magalu não respondeu na página ' + (i + 1); break; }
      if (!r.ok) { parou = 'o Magalu respondeu HTTP ' + r.status + ' na página ' + (i + 1); break; }
      /* (Codex #1947) HTTP 200 sem a lista não é "nenhum pedido" */
      const pg = Array.isArray(d) ? d : [d && d.results, d && d.data, d && d.orders].find(Array.isArray);
      if (!pg) { parou = 'o Magalu respondeu sem a lista de pedidos na página ' + (i + 1); break; }
      lista.push(...pg); if (pg.length < POR_PAGINA) break;
      if (i === PAGINAS - 1) parou = 'parei em ' + lista.length + ' pedidos (pode haver mais no período)';
    }
    const s = require('../lib/magalu-modalidade').resumir(lista);
    json(res, 200, Object.assign({ ok: s.pedidos > 0 || !parou, empresa: emp, dias, aviso: parou }, s, { exemplos: s.exemplos.slice(0, 25),
      leia: '`valores` conta o que apareceu em cada campo de transporte. Nenhum dado de comprador: `campos` mostra só o NOME dos campos.' }));
    return true;
  }

  if (method === 'GET' && (p === '/magalu/cancelados-coletar' || p === '/magalu/cancelados')) {
    /* o guard de ADMIN_KEY destas rotas vive no index.js da RAIZ, como nas demais /magalu/* */
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida (' + EMPRESAS_VALIDAS.join(', ') + ')' }); return true; }
    const cancLib = require('../lib/magalu-cancelados');
    const arqC = path.join(DATA_DIR, 'cancelados-' + emp + '.json');
    const lerC = () => { try { return JSON.parse(fs.readFileSync(arqC, 'utf8')); } catch (e) { return { pedidos: {}, atualizado: null, ok_em: null }; } };

    if (p === '/magalu/cancelados') {
      const g = lerC();
      const lista = Object.values(g.pedidos || {});
      const de = q.get('de') || null, ate = q.get('ate') || null;
      const r = cancLib.totalNoPeriodo(lista, de, ate);
      json(res, 200, Object.assign({ ok: true, empresa: emp, atualizado: g.atualizado || null,
        coleta_ok_em: g.ok_em || null, guardados: lista.length }, r));
      return true;
    }

    /* Codex #305: a rota manual usa a MESMA função da noturna — antes havia duas
       implementações escrevendo o mesmo cache, e só uma gravava truncou_paginas. */
    try {
      /* Codex #305 r2: ao unificar as rotas perdi o &seller= que a manual aceitava —
         regressão minha. Volta como parâmetro da função. */
      const r = await coletarCancelados(emp, q.get('dias') || 90, { seller: q.get('seller') || '' });
      json(res, r.ok ? 200 : 502, Object.assign({}, r, {
        leia: 'a data que vale é a do ESTORNO (deliveries[].returns[].date), não a da compra — foi por isso que a API financeira não achava' }));
    } catch (e) {
      json(res, 502, { ok: false, erro: String(e.message || e).slice(0, 160) });
    }
    return true;
  }

  if (method === 'GET' && p === '/magalu/financeiro') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    const code = String(q.get('code') || '').trim();
    const extId = String(q.get('external_id') || '').trim();
    const desde = String(q.get('desde') || '2026-05-05').trim();

    let tok = '';
    try { tok = await getAccessToken(emp); }
    catch (e) { json(res, 502, { ok: false, erro: 'token: ' + String(e.message || e) }); return true; }
    const H = { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json' };

    async function pega(url) {
      const r = await fetch(url, { headers: H });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      return { status: r.status, j, t };
    }

    // candidatos de base da API financeira (o path exato não está 100% claro na doc)
    const BASE_FIN = 'https://api.magalu.com/seller/v1/financial-analysis/orders';
    // A API exige order_id OU par de datas purchased_at__gte/__lte, e a janela
    // não pode passar de 15 DIAS. Então varremos em janelas de 15 dias, do 'ate'
    // pra trás até o 'desde', procurando o pedido pelo order_code.
    const ateFull = String(q.get('ate') || '').trim() || new Date().toISOString().slice(0, 10);
    const desdeFull = desde;  // default 2026-05-05
    const MS_DIA = 86400000;
    const d0 = new Date(desdeFull + 'T00:00:00Z').getTime();
    const dN = new Date(ateFull + 'T23:59:59Z').getTime();

    let alvo = null, comoAchou = '', amostra = null;
    let janelasVarridas = 0, paginasTotal = 0;
    // do fim pro começo, blocos de 15 dias
    let fimBloco = dN;
    while (fimBloco > d0 && !alvo && janelasVarridas < 12) {  // até 12 janelas (180 dias)
      const iniBloco = Math.max(d0, fimBloco - 15 * MS_DIA);
      const gte = new Date(iniBloco).toISOString();
      const lte = new Date(fimBloco).toISOString();
      const JANELA = 'purchased_at__gte=' + encodeURIComponent(gte) + '&purchased_at__lte=' + encodeURIComponent(lte);
      janelasVarridas++;

      let offset = 0;
      while (offset < 500 && !alvo) {
        const r = await pega(BASE_FIN + '?' + JANELA + '&_limit=50&_offset=' + offset);
        if (r.status !== 200) {
          json(res, 200, { ok: false, empresa: emp, versao: VERSAO,
            nota: 'a janela de datas retornou ' + r.status + ' — veja o corpo',
            janela: JANELA, corpo: semComprador(r.j) || (r.t || '').slice(0, 400) });
          return true;
        }
        const arr = r.j && (r.j.results || r.j.data || (Array.isArray(r.j) ? r.j : [])) || [];
        if (!amostra && arr.length) amostra = arr[0];
        paginasTotal++;
        if (!arr.length) break;
        if (code) {
          alvo = arr.find(o => {
            const oc = (o.extras && o.extras.order_code) || o.order_code || o.external_id || '';
            return String(oc) === code;
          }) || null;
          if (alvo) comoAchou = 'janela ' + gte.slice(0, 10) + '→' + lte.slice(0, 10);
        } else {
          alvo = arr[0]; comoAchou = 'primeiro da janela mais recente';
        }
        offset += 50;
      }
      fimBloco = iniBloco - 1000;  // próximo bloco, 15 dias antes
    }

    if (!alvo) {
      json(res, 200, { ok: true, empresa: emp, versao: VERSAO, endpoint: '/seller/v1/financial-analysis/orders',
        nota: 'API financeira OK (200), mas não achei o pedido' + (code ? ' code=' + code : '') + ' em ' + janelasVarridas + ' janelas de 15 dias (' + desdeFull + ' a ' + ateFull + ')',
        paginas: paginasTotal,
        estrutura_de_um_pedido: amostra ? Object.keys(amostra) : 'janelas vazias',
        amostra_extras: amostra && amostra.extras ? semComprador(amostra.extras) : null });
      return true;
    }

    // resume as transações destacando REFUND (devolução) e SHIPPING_COST (frete)
    const txs = alvo.transactions || [];
    const resumo = txs.map(t => ({
      categoria: t.category, sub: t.subcategory, tipo: t.type,
      valor: (t.value != null && t.normalizer) ? (t.value / t.normalizer) : t.value,
      desc: t.description
    }));
    const devolucao = resumo.filter(r => r.categoria === 'REFUND' || /refund|penalt/i.test(String(r.sub || '')));
    const frete = resumo.filter(r => r.categoria === 'SHIPPING_COST');
    const coparticipacao = resumo.filter(r => r.categoria === 'SHIPPING_SHARE');
    const lido = _leituraFin.resumirTransacoes(txs);   /* 24/12/2026: a mesma leitura do dashboard */

    json(res, 200, {
      ok: true, empresa: emp, versao: VERSAO,
      base: BASE_FIN.replace('https://api.magalu.com', ''), como_achou: comoAchou,
      order_code: (alvo.extras && alvo.extras.order_code) || alvo.order_code || null,
      external_id: alvo.external_id || null,
      DEVOLUCAO: devolucao.length ? devolucao : 'nenhuma transação REFUND neste pedido',
      COPARTICIPACAO: coparticipacao.length ? coparticipacao : 'nenhuma transação SHIPPING_SHARE',
      FRETE_DO_COMPRADOR: frete.length ? frete : 'nenhuma transação SHIPPING_COST',
      repasse: lido.repasse,                 /* sem o frete do comprador — é o líquido do portal */
      como_o_dashboard_le: lido,
      CAMPOS_DO_PEDIDO: _camposDoPedido(alvo),   /* 25/12/2026: o que o pedido traz FORA das transações (pra achar o que diz que liquidou) */
      TODAS_TRANSACOES: resumo
    });
    return true;
  }

  // SONDA de reputação REMOVIDA por segurança após cumprir o diagnóstico: testou 10
  // endpoints candidatos e TODOS deram 404 — não há endpoint público de nível/coparticipação
  // na API Magalu. O nível fica manual no ⚙️ do dashboard.

  // /magalu/financeiro-lote?empresa=good&codes=A,B,C[&dias=30]  → (admin)
  // Versão em LOTE do financeiro, pro coletor (vendasSync). Recebe vários order_codes
  // e devolve o financeiro de todos de uma vez. Aproveita que uma janela de 15 dias já
  // traz muitos pedidos: varre de trás pra frente (até &dias, default 45) montando um
  // índice code→transações, e casa os codes pedidos. Devolve por code: comissão real
  // (serviço+tech), MDR, tarifa fixa, frete, devolução (REFUND), saldo líquido.
  /* 25/12/2026: o cofre do financeiro (o que está guardado, e a coleta) — as rotas estão em cofreRotas, lá embaixo */
  if (method === 'GET' && (p === '/magalu/financeiro-cofre' || p === '/magalu/financeiro-coletar')) return cofreRotas(res, p, q);

  if (method === 'GET' && p === '/magalu/financeiro-lote') {
    const emp = String(q.get('empresa') || '').toLowerCase().trim();
    if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
    const codesRaw = String(q.get('codes') || '').trim();
    if (!codesRaw) { json(res, 400, { ok: false, erro: 'passe &codes=A,B,C' }); return true; }
    // sanitização: só codes numéricos (order_code da Magalu é numérico), no máximo 50 por chamada (anti-DoS)
    const codesLimpos = codesRaw.split(',').map(s => s.trim()).filter(s => /^\d{1,25}$/.test(s));
    if (!codesLimpos.length) { json(res, 400, { ok: false, erro: 'nenhum code válido (devem ser numéricos)' }); return true; }
    if (codesLimpos.length > 50) { json(res, 400, { ok: false, erro: 'máximo 50 codes por chamada' }); return true; }
    const codesPedidos = new Set(codesLimpos);
    const dias = Math.min(180, Math.max(15, parseInt(q.get('dias') || '45', 10) || 45));

    let tok = '';
    try { tok = await getAccessToken(emp); }
    catch (e) { json(res, 502, { ok: false, erro: 'token: ' + String(e.message || e) }); return true; }
    const H = { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json' };
    const BASE_FIN = 'https://api.magalu.com/seller/v1/financial-analysis/orders';

    async function pega(url) {
      const r = await fetch(url, { headers: H });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      return { status: r.status, j, t };
    }

    /* 24/12/2026: quem lê as transações é a peça única (lib/magalu-financeiro-leitura) — a coparticipação é
       SHIPPING_SHARE; SHIPPING_COST é o frete do comprador e não sai do repasse. */
    const resumir = (alvo) => _leituraFin.resumirTransacoes(alvo && alvo.transactions);

    const MS_DIA = 86400000;
    const agora = Date.now();
    const limite = agora - dias * MS_DIA;
    const achados = {};   // code → resumo
    let fimBloco = agora, janelas = 0;
    // varre em janelas de 15 dias até cobrir 'dias' OU achar todos os codes pedidos
    while (fimBloco > limite && janelas < 13 && Object.keys(achados).length < codesPedidos.size) {
      const iniBloco = Math.max(limite, fimBloco - 15 * MS_DIA);
      const gte = new Date(iniBloco).toISOString();
      const lte = new Date(fimBloco).toISOString();
      const JAN = 'purchased_at__gte=' + encodeURIComponent(gte) + '&purchased_at__lte=' + encodeURIComponent(lte);
      janelas++;
      let offset = 0;
      while (offset < 1000) {
        const r = await pega(BASE_FIN + '?' + JAN + '&_limit=50&_offset=' + offset);
        if (r.status !== 200) {
          json(res, 200, { ok: false, empresa: emp, versao: VERSAO,
            nota: 'janela retornou ' + r.status, corpo: r.j || (r.t || '').slice(0, 300) });
          return true;
        }
        const arr = r.j && (r.j.results || r.j.data || (Array.isArray(r.j) ? r.j : [])) || [];
        if (!arr.length) break;
        for (const o of arr) {
          const oc = String((o.extras && o.extras.order_code) || o.order_code || o.external_id || '');
          if (codesPedidos.has(oc) && !achados[oc]) {
            // &cru=1: devolve TODAS as transações sem agrupar (pra ver o frete/tudo cru)
            if (q.get('cru') === '1') {
              achados[oc] = (o.transactions || []).map(t => ({
                categoria: t.category, sub: t.subcategory, tipo: t.type,
                valor: (t.value || 0) / (t.normalizer || 100), desc: t.description
              }));
            } else {
              achados[oc] = resumir(o);
            }
          }
        }
        offset += 50;
        if (Object.keys(achados).length >= codesPedidos.size) break;
      }
      fimBloco = iniBloco - 1000;
    }

    json(res, 200, {
      ok: true, empresa: emp, versao: VERSAO,
      pedidos: achados,   // { code: {comissao, mdr, tarifa_fixa, coparticipacao, frete_liquidado, frete_comprador, refund, repasse, …} } — lib/magalu-financeiro-leitura
      achados: Object.keys(achados).length,
      pedidos_faltando: [...codesPedidos].filter(c => !achados[c]),
      janelas_varridas: janelas
    });
    return true;
  }

  // ── IR PRO PEDIDO NO PORTAL DO MAGALU ────────────────────────────────
  // O ↗ do Magalu apontava pra /pedidos/<numero>, que dá 404 — a URL que abre
  // exige o UUID do PACOTE: /pedidos/<numero>/<uuid>. Esse uuid é deliveries[0].id
  // (confirmado: deliveries[0].code = "LU-<numero>-1", o "Pacote #...-1" do portal).
  // Buscamos o pedido pela API oficial (seller/v1/orders?code=<numero>), pegamos o
  // uuid do pacote, guardamos em disco (nunca muda) e redirecionamos. O token
  // renova sozinho, então não tem manutenção. &diag=1 mostra o passo a passo.
  // empresa vem no path: /magalu/ir/<empresa>?n=<numero>
  if (method === 'GET' && p.startsWith('/magalu/ir/')) {
    const emp = p.slice('/magalu/ir/'.length).toLowerCase().trim();
    const numero = String(q.get('n') || '').replace(/\D/g, '').trim();  // só dígitos (tira o "LU-")
    const diag = q.get('diag') === '1';
    const portalBusca = 'https://seller.magalu.com/pedidos';  // fallback: lista de pedidos
    const vai = dest => { res.writeHead(302, { Location: dest, 'Cache-Control': 'no-store' }); res.end(); };

    if (!EMPRESAS_VALIDAS.includes(emp)) {
      if (diag) json(res, 400, { ok: false, erro: 'empresa inválida', validas: EMPRESAS_VALIDAS });
      else vai(portalBusca);
      return true;
    }
    if (!numero) { if (diag) json(res, 400, { ok: false, erro: 'faltou ?n=' }); else vai(portalBusca); return true; }

    // cache: numero → uuid do pacote (nunca muda)
    const ARQ = path.join(DATA_DIR, emp + '-pacotes.json');
    const mapa = lerJson(ARQ, {}) || {};
    const urlPedido = uuid => 'https://seller.magalu.com/pedidos/' + numero + '/' + uuid;
    if (mapa[numero] && !diag) { vai(urlPedido(mapa[numero])); return true; }

    const passos = [];
    let uuid = mapa[numero] || null;
    if (uuid) passos.push({ passo: 'cache', uuid });

    try {
      const tok = await getAccessToken(emp);
      const r = await fetch('https://api.magalu.com/seller/v1/orders?_limit=5&code=' + encodeURIComponent(numero),
        { headers: { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json' } });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch (e) {}
      let lista = j && (j.results || j.data || (Array.isArray(j) ? j : []));
      // fallback: se o filtro por code não bateu, casa no cliente
      let ped = (lista || []).find(x => String(x.code || '') === numero) || (lista || [])[0] || null;
      passos.push({ passo: 'consulta', status: r.status, achou_pedido: !!ped,
        corpo: ped ? undefined : (t || '').slice(0, 300) });

      if (ped && Array.isArray(ped.deliveries) && ped.deliveries[0] && ped.deliveries[0].id) {
        uuid = ped.deliveries[0].id;
        mapa[numero] = uuid;
        try { gravarJson(ARQ, mapa); } catch (e) {}
        passos.push({ passo: 'achou', uuid, delivery_code: ped.deliveries[0].code || null });
      } else if (ped) {
        passos.push({ passo: 'sem_delivery', chaves_pedido: Object.keys(ped) });
      }
    } catch (e) {
      passos.push({ passo: 'excecao', erro: String(e.message || e).slice(0, 250) });
    }

    if (diag) {
      json(res, 200, { ok: !!uuid, empresa: emp, numero, uuid,
        destino: uuid ? urlPedido(uuid) : portalBusca,
        pacotes_em_cache: Object.keys(mapa).length, versao: VERSAO, passos });
      return true;
    }
    vai(uuid ? urlPedido(uuid) : portalBusca);
    return true;
  }

  return false; // não é rota nossa
}

// ── páginas simples ──────────────────────────────────────────────────
function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])); }
function paginaSimples(titulo, corpoHtml) {
  return '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + esc(titulo) + '</title>'
    + '<div style="max-width:640px;margin:40px auto;font:16px/1.5 system-ui,sans-serif;padding:0 16px">'
    + '<h2>' + esc(titulo) + '</h2><p>' + corpoHtml + '</p></div>';
}

// ══════════════════════════════════════════════════════════════════════
//  ARQUIVADOR — baixa as NF-e de fulfillment sozinho, 2x por dia
// ══════════════════════════════════════════════════════════════════════
//  POR QUE ARQUIVAR EM VEZ DE BAIXAR NA HORA: a Magalu leva de 3 a 40s pra
//  gerar o ZIP, e as vezes responde 408/429/503 pedindo pra esperar. Com o
//  cron, quando o Diego abre o painel o arquivo do dia JA ESTA PRONTO — o
//  download é instantâneo e não depende da Magalu estar de bom humor.

// ══════════════════════════════════════════════════════════════════════
//  ENVIO PRO BLING — replica a tela importador.notas.fiscais.lote.php
// ══════════════════════════════════════════════════════════════════════
//  TUDO AQUI FOI LIDO DO CODIGO DO PROPRIO BLING (27/07), nada chutado:
//
//  PASSO 1 (libs/fileuploader.js, qq.UploadHandlerXhr._upload):
//    POST {base}/upload.restore.php?idEmpresa={idEmpresa}
//    multipart/form-data com UM campo chamado "qqfile" (data.append("qqfile", file))
//    cabecalhos: X-Requested-With: XMLHttpRequest
//                X-File-Name: encodeURIComponent(nome)
//                Accept: application/json, text/javascript
//    resposta: {"success":true,"tmp":"<nome do arquivo temporario>"}
//
//  PASSO 2 (libs/xajax-*.js, Xajax.call, caso xajaxDefinedPost):
//    POST {base}/services/importador.notas.fiscais.lote.server.php?f=validarArquivoNotasFiscais
//    application/x-www-form-urlencoded, corpo:
//      xajax={funcao}&xajaxr={Date.now()}&xajaxargs[]={arg}...
//    a ordem dos argumentos vem de validarArquivo() do form.importador:
//      (nomeArquivo, tipo, loja, unidadeNegocio, lancarContas, lancarEstoque)
//
//  O COOKIE nunca fica no codigo: vem de BLING_COOKIE_GOOD / BLING_COOKIE_AMB.
//  Quando ele expira, o Bling devolve a tela de login em vez do JSON — e a
//  gente AVISA em vez de fingir que importou. Isso e nota fiscal.

const BLING_BASE = process.env.BLING_BASE || 'https://www.bling.com.br';

// idEmpresa / loja / unidade sao por conta. Tudo trocavel por env var, pra
// nao precisar mexer no codigo se ele criar outra unidade de negocio.
const BLING_IMP = {
  good: {
    idEmpresa: process.env.BLING_EMPRESA_GOOD || '4956030980',
    loja:      process.env.BLING_LOJA_GOOD    || '203381869',
    unidade:   process.env.BLING_UNIDADE_GOOD || '1726045',
    cookie:    () => blingLerCookie('good'),
    ua:        () => blingLerUA('good')
  },
  amb: {
    idEmpresa: process.env.BLING_EMPRESA_AMB || '14901993834',
    loja:      process.env.BLING_LOJA_AMB    || '206018666',
    unidade:   process.env.BLING_UNIDADE_AMB || '2920232',
    cookie:    () => blingLerCookie('amb'),
    ua:        () => blingLerUA('amb')
  }
};

const BLING_LIMITE = 3000000;   // tamMax do form.importador (3 MB)

// ── COOKIE DO BLING: arquivo em disco, env como fallback ──────────────
//  MESMO PADRAO do girassol/stagingImport.js (que ja faz isso ha tempo
//  pro importador de staging). Guardar em ARQUIVO e nao em env var e de
//  proposito: mexer em variavel de ambiente no Render REDEPLOYA o servico
//  inteiro, e esse cookie vence toda hora. Colar numa pagina nao derruba nada.
function blingCookieArquivo(emp) { return path.join(DATA_DIR, 'bling-cookie-' + emp + '.json'); }
function blingCookieArquivoAntigo(emp) { return path.join(DATA_DIR, 'bling-cookie-' + emp + '.txt'); }

// Extrai o User-Agent do cURL colado. IMPORTANTE: o Bling (PHP) amarra a
// sessao ao User-Agent — mandar um UA diferente do navegador que gerou o
// cookie faz ele responder com redirect pro /login (visto em 27/07).
// Por isso guardamos o UA junto e repetimos exatamente o mesmo.
function blingExtrairUA(texto) {
  const t = String(texto || '');
  const m = t.match(/-H\s+'user-agent:\s*([^']+)'/i) || t.match(/-H\s+"user-agent:\s*([^"]+)"/i)
         || t.match(/(?:^|\n)\s*user-agent:\s*([^\n'"]+)/i);
  return m ? m[1].trim() : '';
}

// Aceita o "Copiar como cURL" inteiro, um -H 'cookie: ...', ou a linha crua.
// Regras copiadas do extrairCookie() do stagingImport, que ja e testado em campo.
function blingExtrairCookie(texto) {
  if (!texto) return '';
  const t = String(texto).trim();
  const tenta = s => {
    let m = s.match(/-b\s+'([^']+)'/) || s.match(/-b\s+"([^"]+)"/) ||
            s.match(/--cookie\s+'([^']+)'/) || s.match(/--cookie\s+"([^"]+)"/);
    if (m) return m[1];
    m = s.match(/-H\s+'cookie:\s*([^']+)'/i) || s.match(/-H\s+"cookie:\s*([^"]+)"/i);
    if (m) return m[1];
    /* b44 (19/11 — caso real do dono, AMB no Firefox: a Toolbox achou o PHPSESSID e mandou, e o servidor respondeu
       "sem a sessão"): a linha crua `cookie: ...` parava na primeira aspa (' ou ") — e um VALOR de cookie com aspa
       cortava o header antes do PHPSESSID. Linha crua vai até o fim da linha; as aspas só delimitam nas formas cURL acima. */
    m = s.match(/(?:^|\n)\s*cookie:\s*([^\n]+)/i);
    if (m) return m[1];
    return null;
  };
  const achado = tenta(t) || tenta(t.replace(/\^/g, ''));
  if (achado) return achado.trim();
  if (t.indexOf('=') >= 0 && t.indexOf(';') >= 0) return t.replace(/^cookie:\s*/i, '').trim();
  return t;
}

// Cabecalho HTTP so aceita ASCII imprimivel. Se veio "…" (caractere 8230),
// e porque o texto foi copiado do PAINEL DE CABECALHOS do DevTools, que corta
// valores longos na exibicao. Melhor recusar na hora do que quebrar depois.
function blingConferirCookie(cookie) {
  for (let i = 0; i < cookie.length; i++) {
    const c = cookie.charCodeAt(i);
    if (c < 32 || c > 126) {
      const ch = cookie[i];
      return {
        ok: false, posicao: i, codigo: c, caractere: ch,
        erro: (ch === '…' || c === 8230)
          ? 'o cookie está CORTADO: tem "…" na posição ' + i + '. Isso acontece quando se copia do painel de cabeçalhos do DevTools, que encurta valores longos. Use botão direito na requisição → Copiar → Copiar como cURL, e cole o cURL inteiro aqui.'
          : 'o cookie tem um caractere inválido para cabeçalho HTTP na posição ' + i + ' (código ' + c + '). Recopie usando Copiar como cURL.'
      };
    }
  }
  return { ok: true };
}

function blingSalvarCookie(emp, cookie, ua) {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}
  require('../lib/escrita-atomica').gravarAtomico(blingCookieArquivo(emp), JSON.stringify({ cookie, ua: ua || '', salvo_em: new Date().toISOString() }));
}

// Ordem: arquivo em disco > env no padrao dele (GOOD_BLING_COOKIE) > env antiga
function blingLerSessao(emp) {
  try {
    const f = blingCookieArquivo(emp);
    if (fs.existsSync(f)) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j && j.cookie) return j; }
  } catch (e) {}
  try {
    const fv = blingCookieArquivoAntigo(emp);   // formato antigo (so o cookie)
    if (fs.existsSync(fv)) { const c = fs.readFileSync(fv, 'utf8').trim(); if (c) return { cookie: c, ua: '' }; }
  } catch (e) {}
  const env = process.env[emp.toUpperCase() + '_BLING_COOKIE'] || process.env['BLING_COOKIE_' + emp.toUpperCase()] || '';
  return env ? { cookie: env, ua: '' } : null;
}
function blingLerCookie(emp) { const ss = blingLerSessao(emp); return ss ? ss.cookie : ''; }
function blingLerUA(emp) {
  const ss = blingLerSessao(emp);
  return (ss && ss.ua) ? ss.ua : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:154.0) Gecko/20100101 Firefox/154.0';
}

function blingMultipart(nomeArquivo, buf) {
  const b = '----MoverPedidos' + Date.now().toString(16);
  const cab = Buffer.from(
    '--' + b + '\r\n' +
    'Content-Disposition: form-data; name="qqfile"; filename="' + nomeArquivo + '"\r\n' +
    'Content-Type: application/zip\r\n\r\n', 'utf8');
  const fim = Buffer.from('\r\n--' + b + '--\r\n', 'utf8');
  return { corpo: Buffer.concat([cab, buf, fim]), tipo: 'multipart/form-data; boundary=' + b };
}

// Se o cookie morreu, o Bling manda HTML de login em vez de JSON.
function blingParecePaginaDeLogin(txt) {
  const t = String(txt || '');
  // O Bling nao devolve HTML de login: devolve um <script> que redireciona.
  // Foi exatamente isso que voltou em 27/07 quando a sessao foi recusada.
  if (/location\.href\s*=\s*["'][^"']*\/login/i.test(t)) return true;
  if (/\/login\?r=/i.test(t)) return true;
  return /<html/i.test(t) && /login|senha|acesso/i.test(t);
}

async function blingUpload(cfg, nomeArquivo, buf, sinal) {
  const mp = blingMultipart(nomeArquivo, buf);
  const url = BLING_BASE + '/upload.restore.php?idEmpresa=' + encodeURIComponent(cfg.idEmpresa);
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      'Cookie': cfg.cookie(),
      'Accept': 'application/json, text/javascript',
      'X-Requested-With': 'XMLHttpRequest',
      'X-File-Name': encodeURIComponent(nomeArquivo),
      'Content-Type': mp.tipo,
      'Origin': BLING_BASE,
      'Referer': BLING_BASE + '/importador.notas.fiscais.lote.php',
      'User-Agent': cfg.ua()
    },
    body: mp.corpo,
    signal: sinal
  });
  const txt = await r.text();
  if (blingParecePaginaDeLogin(txt)) throw new Error('COOKIE_EXPIRADO: o Bling devolveu a tela de login no upload');
  let j = null; try { j = JSON.parse(txt); } catch (e) {}
  if (!j || !j.success || !j.tmp) {
    throw new Error('upload não retornou o tmp (HTTP ' + r.status + '): ' + txt.slice(0, 250));
  }
  return j.tmp;
}

async function blingProcessar(cfg, tmp, tipo, sinal) {
  const args = [tmp, tipo, String(cfg.loja), String(cfg.unidade), 'true', 'false'];
  //                                                              ^lancarContas ^lancarEstoque
  // lancarEstoque SEMPRE false: o estoque do Full esta no CD da Magalu, nao no galpao.
  let corpo = 'xajax=' + encodeURIComponent('validarArquivoNotasFiscais') + '&xajaxr=' + Date.now();
  args.forEach(a => { corpo += '&xajaxargs[]=' + encodeURIComponent(a); });

  const url = BLING_BASE + '/services/importador.notas.fiscais.lote.server.php?f=validarArquivoNotasFiscais';
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      'Cookie': cfg.cookie(),
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': '*/*',
      'X-Requested-With': 'XMLHttpRequest',
      'Origin': BLING_BASE,
      'Referer': BLING_BASE + '/importador.notas.fiscais.lote.php',
      'User-Agent': cfg.ua()
    },
    body: corpo,
    signal: sinal
  });
  const txt = await r.text();
  if (blingParecePaginaDeLogin(txt)) throw new Error('COOKIE_EXPIRADO: o Bling devolveu a tela de login ao processar');
  return { status: r.status, texto: txt };
}

// Bate na propria tela do importador so pra ver se a sessao esta viva.
// E leitura pura: nao envia nada, nao importa nada.
async function blingTestarSessao(empresa) {
  const cfg = BLING_IMP[empresa];
  if (!cfg) return { ok: false, erro: 'empresa inválida' };
  if (!cfg.cookie()) return { ok: false, viva: false, erro: 'nenhum cookie salvo' };
  const conf = blingConferirCookie(cfg.cookie());
  if (!conf.ok) return { ok: false, viva: false, erro: conf.erro };
  let r, txt;
  try {
    r = await fetch(BLING_BASE + '/importador.notas.fiscais.lote.php', {
      headers: {
        'Cookie': cfg.cookie(),
        'User-Agent': cfg.ua(),
        'Accept': 'text/html,application/xhtml+xml',
        'Referer': BLING_BASE + '/'
      }
    });
    txt = await r.text();
  } catch (e) { return { ok: false, viva: false, erro: String(e.message || e) }; }

  if (blingParecePaginaDeLogin(txt)) {
    return { ok: true, viva: false, http: r.status, motivo: 'o Bling mandou pra tela de login — sessão recusada', amostra: txt.slice(0, 200) };
  }
  // a pagina do importador tem o select loja_xml e a chamada initForm(idEmpresa)
  const achouForm = /loja_xml/.test(txt);
  const mId = /initForm\s*\(\s*(\d+)/.exec(txt);
  return {
    ok: true, viva: !!achouForm, http: r.status,
    achou_tela_do_importador: achouForm,
    idEmpresa_da_pagina: mId ? mId[1] : null,
    idEmpresa_configurado: cfg.idEmpresa,
    confere: mId ? (mId[1] === String(cfg.idEmpresa)) : null,
    amostra: achouForm ? undefined : txt.slice(0, 200)
  };
}

// Le o retorno do Bling e traduz pra numeros. As frases sao as que aparecem
// na tela de resultado (vistas em 27/07 num lote real da AMB).
function blingResumir(txt) {
  // tira os marcadores de CDATA antes das tags, senao sobra "]]>" no texto
  const limpo = String(txt || '')
    .replace(/<!\[CDATA\[/g, ' ').replace(/\]\]>/g, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const conta = re => (limpo.match(re) || []).length;
  return {
    ja_registradas: conta(/já está registrada|ja esta registrada/gi),
    eram_de_entrada: conta(/Para importar notas de entrada/gi),
    nao_importados: conta(/XML não importado|XML nao importado/gi),
    trecho: limpo.trim().slice(0, 400)
  };
}

// Quebra os XMLs em ZIPs de no maximo 3 MB (limite do Bling).
function blingFatiar(itens, limite) {
  const fatias = [];
  let atual = [];
  for (const it of itens) {
    atual.push(it);
    const tam = nfMontarZip(atual).length;
    if (tam > limite) {
      if (atual.length === 1) { fatias.push(atual); atual = []; continue; }  // um XML sozinho ja estoura: manda assim mesmo
      atual.pop();
      fatias.push(atual);
      atual = [it];
    }
  }
  if (atual.length) fatias.push(atual);
  return fatias;
}

// Importa um ZIP inteiro no Bling. tipo: 'S' (saida) ou 'E' (entrada).
// Manda SO as notas do tipo pedido — o Bling recusa as do outro tipo, mas
// mandar so o certo deixa o retorno legivel e o arquivo menor.
async function blingImportar(empresa, bufZip, tipo, sinal) {
  const cfg = BLING_IMP[empresa];
  if (!cfg) throw new Error('empresa sem configuração de Bling: ' + empresa);
  if (!cfg.cookie()) throw new Error('SEM_COOKIE: nenhum cookie do Bling salvo para ' + empresa + ' — cole em /magalu/nf-full/cookie?empresa=' + empresa);
  const confC = blingConferirCookie(cfg.cookie());
  if (!confC.ok) throw new Error('COOKIE_INVALIDO: ' + confC.erro);

  const sep = nfSeparar(bufZip);
  const itens = (tipo === 'E' ? sep.entrada : sep.saida);
  if (!itens.length) return { empresa, tipo, enviados: 0, aviso: 'nenhuma nota desse tipo no arquivo', lotes: [] };

  const fatias = blingFatiar(itens, BLING_LIMITE);
  const lotes = [];
  const vencido = () => { if (sinal && sinal.aborted) throw new Error('importação no Bling interrompida (o prazo acabou)'); };
  for (let i = 0; i < fatias.length; i++) {
    /* prazo estourou: não começa lote novo — trabalho vencido não pode importar depois do lock solto */
    vencido();
    const buf = nfMontarZip(fatias[i]);
    const nome = 'magalu-' + empresa + '-' + (tipo === 'E' ? 'entrada' : 'saida') + '-' + (i + 1) + '.zip';
    const tmp = await blingUpload(cfg, nome, buf, sinal);
    vencido();   /* o upload pode voltar depois do prazo: não submete a importação fiscal */
    const resp = await blingProcessar(cfg, tmp, tipo, sinal);
    lotes.push({ lote: i + 1, arquivo: nome, notas: fatias[i].length, bytes: buf.length, http: resp.status, resumo: blingResumir(resp.texto) });
    if (i < fatias.length - 1) await new Promise(r => setTimeout(r, 3000));
  }
  return { empresa, tipo, enviados: itens.length, lotes };
}

// ── SEPARAR O ZIP POR TIPO DE NOTA ────────────────────────────────────
//  DESCOBERTO EM 27/07 abrindo um ZIP real da AMB (183 XMLs): a Magalu
//  devolve TRES tipos de nota juntos, em pastas diferentes:
//    NfeVenda            (89) venda ao consumidor      tpNF=1  SAIDA
//    NfeRemessa           (3) remessa pro operador log. tpNF=1  SAIDA
//    NfeRetornoSimbolico (91) retorno simbolico         tpNF=0  ENTRADA
//  A importacao em lote do Bling pergunta se o lote e de saida OU de
//  entrada — entao mandar os 183 de uma vez classifica metade errado.
//  Por isso separamos AQUI, e o painel oferece um download de cada.
//
//  Classificamos pelo <tpNF> de dentro do XML, nao pelo nome da pasta:
//  se a Magalu renomear as pastas um dia, isso aqui continua certo.
// Chave de acesso (44 digitos). Tenta o Id="NFe..." do XML, que e o lugar
// canonico; se nao achar, cai pro nome do arquivo, que a Magalu monta como
// {pedido}-{chave}.xml. Sem chave, a nota nao entra na conta de "ja foi".
function nfChave(dados, nome) {
  const txt = dados.toString('utf8', 0, Math.min(dados.length, 4000));
  let m = /Id="NFe(\d{44})"/.exec(txt) || /<chNFe>(\d{44})<\/chNFe>/.exec(txt);
  if (m) return m[1];
  m = /(\d{44})/.exec(String(nome || ''));
  return m ? m[1] : null;
}

function nfSeparar(buf) {
  const AdmZip = require('adm-zip');
  const zip = new AdmZip(buf);
  const saida = [], entrada = [], indefinido = [];
  zip.getEntries().forEach(e => {
    if (e.isDirectory) return;
    const nome = e.entryName.split('/').pop();
    if (!/\.xml$/i.test(nome)) return;
    let dados; try { dados = e.getData(); } catch (err) { return; }
    const m = /<tpNF>\s*([01])\s*<\/tpNF>/.exec(dados.toString('utf8'));
    const alvo = !m ? indefinido : (m[1] === '1' ? saida : entrada);
    alvo.push({ nome, dados, chave: nfChave(dados, nome) });
  });
  return { saida, entrada, indefinido };
}

// Monta um ZIP novo, com os arquivos soltos na raiz (sem subpasta).
function nfMontarZip(itens) {
  const AdmZip = require('adm-zip');
  const out = new AdmZip();
  itens.forEach(it => out.addFile(it.nome, it.dados));
  return out.toBuffer();
}

// Conta quantas notas de cada tipo tem no ZIP, pro painel mostrar.
function nfContar(buf) {
  try {
    const s = nfSeparar(buf);
    return { saida: s.saida.length, entrada: s.entrada.length, indefinido: s.indefinido.length };
  } catch (e) { return null; }
}

// Data no fuso de Sao Paulo, formato AAAA-MM-DD. O servico roda com
// TZ=America/Sao_Paulo, mas passamos o timeZone explicito pra nao depender
// disso — se alguem mexer na variavel, as datas continuam certas.
function nfHojeSP(d) {
  try { return (d || new Date()).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); }
  catch (e) { return (d || new Date()).toISOString().slice(0, 10); }
}

function nfGarantirDir() {
  try { fs.mkdirSync(NF_DIR, { recursive: true }); } catch (e) {}
}

// Pede o link assinado, insistindo nos status que significam "espera um pouco".
/* 23/12/2026 (Codex A090) — PRAZO EM TUDO QUE ESPERA A MAGALU. O "teto de ~17,5 min" abaixo somava só as esperas ENTRE as
   tentativas: uma resposta (ou o corpo do ZIP) que nunca terminava não tinha prazo nenhum — a rodada ficava presa na 1ª
   empresa pra sempre, a 2ª nunca era atendida, e como a trava (`nfRodando`) é uma só, nem a recuperação entrava. Agora:
   cada tentativa do link tem prazo (cabeçalho + corpo), o download do ZIP tem prazo (cabeçalho + corpo), e a empresa
   inteira tem um teto (`NF_PRAZOS.empresaMs`) — estourou, a chamada é ABORTADA, a empresa sai como falha e a rodada segue
   pra próxima. A recuperação (lib/magalu-nf-saude) depois refaz só quem ficou sem verificação boa. */
const NF_PRAZOS = { tentativaMs: 90000, downloadMs: 5 * 60000, empresaMs: 30 * 60000, entreEmpresasMs: 120000 };
/* o que a rodada usa de fora — trocável só no teste */
const _nfDeps = { fetch: (...a) => fetch(...a), token: (e) => getAccessToken(e), dormir: (ms) => new Promise((r) => setTimeout(r, ms)) };
/* roda `fn(sinal)` com prazo: estourou (ou o sinal de fora abortou), aborta a chamada e lança — mesmo que `fn` ignore o
   sinal e nunca termine */
function nfComPrazo(fn, ms, oQue, sinalDeFora) {
  if (sinalDeFora && sinalDeFora.aborted) { const e = new Error(oQue + ' interrompido (o prazo da empresa acabou)'); e.prazo = true; return Promise.reject(e); }   /* nem começa */
  const ac = new AbortController();
  let tm = null, aoAbortar = null;
  const corte = new Promise((_, rej) => {
    const estourar = (motivo) => { const e = new Error(motivo); e.prazo = true; try { ac.abort(); } catch (x) {} rej(e); };
    tm = setTimeout(() => estourar(oQue + ' não terminou em ' + Math.round(ms / 1000) + ' s'), ms);
    if (sinalDeFora) {
      aoAbortar = () => estourar(oQue + ' interrompido (o prazo da empresa acabou)'); sinalDeFora.addEventListener('abort', aoAbortar, { once: true });
    }
  });
  const trabalho = Promise.resolve().then(() => fn(ac.signal));
  trabalho.catch(() => {});   /* a que perdeu a corrida não vira rejeição solta */
  return Promise.race([trabalho, corte]).finally(() => { clearTimeout(tm); if (sinalDeFora && aoAbortar) sinalDeFora.removeEventListener('abort', aoAbortar); });
}
async function nfPedirLink(empresa, dIni, dFim, sinal) {
  const tok = await nfComPrazo(() => _nfDeps.token(empresa), NF_PRAZOS.tentativaMs, 'o token da Magalu', sinal);
  const alvo = 'https://api.magalu.com/seller/v1/invoices/fulfillment'
             + '?start_date=' + encodeURIComponent(dIni) + '&end_date=' + encodeURIComponent(dFim);
  // O 429 da Magalu vem da BORDA (a resposta traz cabecalhos x-goog-* e um
  // last-modified de 2025: e uma pagina estatica de limite). Limite de borda
  // e por IP — e o IP aqui e o do Render, compartilhado por tudo que roda nele.
  // Uso real sao 4 chamadas por dia, entao o certo e ser MUITO paciente:
  // esperar minutos nao custa nada agora que a rotina roda em segundo plano.
  // Teto de ~17,5 min. A geracao levou 36s de manha, mas a noite (27/07,
  // 21h) um pacote novo devolveu 408 + 503s por mais de 7 min — a Magalu
  // gera mais devagar no horario de pico. Como roda em segundo plano,
  // esperar mais nao custa nada; desistir cedo custa a rodada inteira.
  const esperas = [0, 30000, 60000, 120000, 240000, 300000, 300000];
  const historico = [];
  for (let i = 0; i < esperas.length; i++) {
    await nfComPrazo(() => _nfDeps.dormir(esperas[i]), esperas[i] + 60000, 'a espera entre tentativas', sinal);   /* (com o teto da empresa estourado, lança aqui) */
    /* A090: a tentativa inteira (cabeçalho E corpo) tem prazo; estourou = mais uma tentativa transitória, como o 408 */
    let r, txt;
    try {
      const rt = await nfComPrazo(async (s) => { const x = await _nfDeps.fetch(alvo, { headers: { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json' }, signal: s }); return { x, t: await x.text() }; }, NF_PRAZOS.tentativaMs, 'a resposta da Magalu', sinal);
      r = rt.x; txt = rt.t;
    } catch (e) {
      if (!(e && e.prazo)) throw e;               /* (o teto da EMPRESA estourando cai na espera da volta seguinte, que lança) */
      historico.push('sem resposta');
      continue;
    }
    historico.push(r.status);
    if (r.status === 200) {
      let j = null; try { j = JSON.parse(txt); } catch (e) {}
      if (j && j.signed_url) return { link: j.signed_url, expira: j.expires_on || null, historico };
      throw new Error('a Magalu respondeu 200 mas sem signed_url: ' + txt.slice(0, 200));
    }
    // 408 = esta gerando | 429 = chamou rapido demais | 502/503/504 = timeout
    // ou instabilidade da borda da Magalu → insiste (todos transitorios).
    // O 504 (Gateway Timeout) aparece quando a Magalu demora a gerar o pacote
    // no horario de pico — mesma natureza do 408/503, entao tambem insistimos
    // em vez de abortar a rodada (era o que travava a GOOD em 17/08).
    // 404 = a Magalu nao tem pacote pro periodo (o seller nao vendeu nada no
    // Full naquela janela). NAO e erro: e resultado vazio. Marco com uma flag
    // pra quem chamou registrar como "sem notas" em vez de disparar alarme.
    if (r.status === 404) {
      const vazio = new Error('sem notas no periodo (a Magalu respondeu 404)');
      vazio.semNotas = true;
      throw vazio;
    }
    if (r.status !== 408 && r.status !== 429 && r.status !== 502 && r.status !== 503 && r.status !== 504) {
      throw new Error('a Magalu respondeu ' + r.status + ': ' + txt.slice(0, 200));
    }
  }
  const minutos = Math.round(esperas.reduce((a, b) => a + b, 0) / 60000);
  const soGerando = historico.every(h => h === 408 || h === 502 || h === 503 || h === 504 || h === 429 || h === 'sem resposta');
  throw new Error('a Magalu nao devolveu o link em ' + esperas.length + ' tentativas ao longo de ~' + minutos + ' min (status: ' + historico.join(', ') + ')' +
    (soGerando ? '. Ela ainda esta GERANDO o pacote — a geracao continua la mesmo depois de eu desistir; espere alguns minutos e rode de novo, ou deixe a proxima rodada automatica pegar' : ''));
}

// Pede o link e baixa o ZIP. Devolve o Buffer.
async function nfBaixarZip(empresa, dIni, dFim, sinal) {
  const info = await nfPedirLink(empresa, dIni, dFim, sinal);
  /* A090: o download tem prazo, e o prazo cobre o CORPO (era aqui que um pacote que nunca terminava prendia a rodada) */
  const buf = await nfComPrazo(async (s) => {
    const rz = await _nfDeps.fetch(info.link, { signal: s });
    if (!rz.ok) throw new Error('o link assinado devolveu HTTP ' + rz.status);
    return Buffer.from(await rz.arrayBuffer());
  }, NF_PRAZOS.downloadMs, 'o download do pacote da Magalu', sinal);
  // ZIP comeca com PK — se nao comecar, veio outra coisa
  if (!(buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4B)) {
    throw new Error('o que voltou nao e um ZIP (' + buf.length + ' bytes): ' + buf.toString('utf8').slice(0, 150));
  }
  return buf;
}

// Guarda as chaves ja importadas por empresa. E isso que evita mandar de
// novo, 4x por dia, o mesmo lote pro Bling rejeitar tudo como repetido.
function nfArquivoImportadas(emp) { return path.join(NF_DIR, '_importado-' + emp + '.json'); }

// Duas listas separadas: saida e entrada. Sao importadas em lotes
// diferentes (muda o campo Tipo na tela do Bling), entao o controle
// tambem tem que ser separado.
/* 23/12/2026 (Codex A089) — LEITURA ESTRITA e GRAVAÇÃO ATÔMICA. Antes, qualquer falha ao ler (arquivo cortado, disco que
   não leu) virava "nada importado ainda": a confirmação seguinte regravava a lista SÓ com o lote novo (o histórico sumia e
   tudo voltava a ser oferecido), e a gravação engolia o erro — a rota respondia sucesso com os totais da memória, a
   Toolbox mostrava "Pronto" e o lote reaparecia. Agora só o arquivo que NÃO EXISTE é lista vazia; o que existe e não dá
   pra ler LANÇA (`ilegivel`); e a gravação (temporário + troca: interrompida, o arquivo anterior fica inteiro) LANÇA se
   não gravou — quem chama só diz "registrado" depois dela. */
function nfLerImportadas(emp) {
  let txt;
  try { txt = fs.readFileSync(nfArquivoImportadas(emp), 'utf8'); }
  catch (e) { if (e && e.code === 'ENOENT') return { quando: null, arquivo: null, resumo: null, saida: [], entrada: [] }; throw nfImportadasIlegivel(emp, e); }
  let j;
  try { j = JSON.parse(txt); } catch (e) { throw nfImportadasIlegivel(emp, e); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw nfImportadasIlegivel(emp, new Error('o conteúdo não é a lista'));
  // compatibilidade: o formato antigo tinha um "chaves" solto, que eram
  // as de saida (era o unico tipo que a gente importava ate 27/07)
  const antigas = Array.isArray(j.chaves) ? j.chaves : [];
  return {
    quando: j.quando || null, arquivo: j.arquivo || null, resumo: j.resumo || null,
    saida:   Array.isArray(j.saida)   ? j.saida   : antigas,
    entrada: Array.isArray(j.entrada) ? j.entrada : []
  };
}
function nfImportadasIlegivel(emp, e) {
  const err = new Error('não consegui ler a lista das notas já importadas da ' + emp + ' (' + String((e && (e.code || e.message)) || e).slice(0, 80) + ')');
  err.ilegivel = true;
  return err;
}

function nfGravarImportadas(emp, reg) {
  // guarda no maximo as 4000 ultimas de cada tipo
  if (reg.saida.length > 4000)   reg.saida   = reg.saida.slice(-4000);
  if (reg.entrada.length > 4000) reg.entrada = reg.entrada.slice(-4000);
  require('../lib/escrita-atomica').gravarAtomico(nfArquivoImportadas(emp), JSON.stringify(reg));
}

// Quais notas desse ZIP, do tipo pedido, ainda NAO foram importadas.
function nfNovasDoArquivo(emp, nomeArquivo, tipo) {
  const buf = fs.readFileSync(path.join(NF_DIR, nomeArquivo));
  const sep = nfSeparar(buf);
  const imp = nfLerImportadas(emp);
  const ehEntrada = (tipo === 'E' || tipo === 'entrada');
  const todas = ehEntrada ? sep.entrada : sep.saida;
  const ja = new Set(ehEntrada ? imp.entrada : imp.saida);
  return { todas, novas: todas.filter(it => it.chave && !ja.has(it.chave)) };
}

function nfListar(empresa) {
  nfGarantirDir();
  let nomes = [];
  try { nomes = fs.readdirSync(NF_DIR); } catch (e) { return []; }
  return nomes
    .filter(n => /^[a-z]+-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/.test(n))
    .filter(n => !empresa || n.startsWith(empresa + '-'))
    .map(n => {
      let st = null; try { st = fs.statSync(path.join(NF_DIR, n)); } catch (e) {}
      let notas = null;
      try { notas = JSON.parse(fs.readFileSync(path.join(NF_DIR, n + '.json'), 'utf8')); } catch (e) {}
      return { nome: n, empresa: n.split('-')[0], bytes: st ? st.size : 0, em: st ? st.mtime.toISOString() : null, notas };
    })
    .sort((a, b) => (b.em || '').localeCompare(a.em || ''));
}

// Apaga os mais antigos, mantendo os NF_MANTER mais novos de cada empresa.
function nfLimpar(empresa) {
  const lista = nfListar(empresa);
  lista.slice(NF_MANTER).forEach(f => {
    try { fs.unlinkSync(path.join(NF_DIR, f.nome)); } catch (e) {}
    try { fs.unlinkSync(path.join(NF_DIR, f.nome + '.json')); } catch (e) {}
  });
}

// A rotina em si: para cada empresa, puxa os ultimos NF_DIAS e grava.
async function nfRotina(origem, quais) {
  nfGarantirDir();
  const agora = new Date();
  // ⚠ NAO usar toISOString(): ele devolve UTC. Depois das 21h de Brasilia o
  // "hoje" em UTC ja e amanha, entao a rodada das 23h pedia a Magalu um
  // periodo terminando numa data FUTURA e carimbava o arquivo errado.
  const ate = nfHojeSP(agora);
  // ── ANTI-CACHE ──────────────────────────────────────────────────────
  //  O caminho do ZIP no storage da Magalu inclui o periodo:
  //    invoices_fulfillment/{seller}/{de}-{ate}/invoices-{de}-{ate}.zip
  //  Pedir SEMPRE o mesmo intervalo = sempre a mesma chave, e ha indicios
  //  (27/07) de que eles devolvem o arquivo cacheado da primeira geracao
  //  do dia em vez de regerar. Variar o "de" por rodada muda a chave e
  //  forca um pacote novo: 6h pede 31 dias, 12h 30, 18h 29, 23h 28.
  //  Encolher a janela nao perde nada — o Bling deduplica por chave e a
  //  rodada seguinte volta a cobrir mais.
  const horaSP = parseInt(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hour12: false }), 10) || 0;
  const ORDEM_RODADA = { 6: 0, 12: 1, 18: 2, 23: 3 };
  const varia = (ORDEM_RODADA[horaSP] !== undefined) ? ORDEM_RODADA[horaSP] : (horaSP % 4);
  const dias = Math.max(7, NF_DIAS - varia);
  const de  = nfHojeSP(new Date(agora.getTime() - (dias - 1) * 864e5));
  const carimbo = ate + '-' + String(agora.getHours()).padStart(2, '0') + String(agora.getMinutes()).padStart(2, '0');
  const resultado = [];

  const lista = nfEmpresasDaRodada(quais);
  for (const emp of lista) {
    /* A090: o teto da EMPRESA — estourou, tudo o que ela esperava é abortado, ela sai como falha e a rodada segue */
    const acEmp = new AbortController();
    const tmEmp = setTimeout(() => { try { acEmp.abort(); } catch (x) {} }, NF_PRAZOS.empresaMs);
    try {
      const buf = await nfBaixarZip(emp, de, ate, acEmp.signal);
      const nome = emp + '-' + carimbo + '.zip';
      require('../lib/escrita-atomica').gravarAtomico(path.join(NF_DIR, nome), buf);
      const cont = nfContar(buf);
      if (cont) { try { require('../lib/escrita-atomica').gravarAtomico(path.join(NF_DIR, nome + '.json'), JSON.stringify(cont)); } catch (e) {} }
      nfLimpar(emp);
      const linha = { empresa: emp, ok: true, arquivo: nome, bytes: buf.length, notas: cont };
      // So manda pro Bling sozinho se BLING_IMPORT_AUTO=1. Desligado por padrao
      // de proposito: primeiro ele testa na mao pelo painel e confere o retorno.
      if (process.env.BLING_IMPORT_AUTO === '1' && BLING_IMP[emp] && BLING_IMP[emp].cookie()) {
        try { linha.bling = await nfComPrazo((s) => blingImportar(emp, buf, 'S', s), NF_PRAZOS.downloadMs, 'a importação automática no Bling', acEmp.signal); }
        catch (e) { linha.bling = { erro: String(e.message || e) }; console.error('[magalu-nf] bling ' + emp + ':', e.message); }
      }
      resultado.push(linha);
      console.log('[magalu-nf] (' + origem + ') ' + emp + ': ' + nome + ' (' + buf.length + ' bytes, periodo ' + de + ' a ' + ate + ')');
    } catch (e) {
      // "sem notas no periodo" nao e falha: o seller so nao vendeu no Full
      // naquela janela. Registro como ok com vazio=true pra a extensao nao
      // acender alerta vermelho por uma rotina normal.
      if (e && e.semNotas) {
        resultado.push({ empresa: emp, ok: true, vazio: true, notas: { saida: 0, entrada: 0 } });
        console.log('[magalu-nf] (' + origem + ') ' + emp + ': sem notas no periodo ' + de + ' a ' + ate);
      } else {
        resultado.push({ empresa: emp, ok: false, erro: String(e.message || e), prazo: (e && e.prazo) ? true : undefined });
        console.error('[magalu-nf] (' + origem + ') ' + emp + ' FALHOU:', e.message);
      }
    } finally { clearTimeout(tmEmp); }
    // espaco entre empresas: o endpoint devolve 429 se chamar em sequencia
    if (emp !== lista[lista.length - 1]) await _nfDeps.dormir(NF_PRAZOS.entreEmpresasMs);   // 2 min: as duas empresas disputam o mesmo orcamento de IP
  }
  return { periodo: { de, ate }, resultado };
}

// ── EXECUCAO EM SEGUNDO PLANO ─────────────────────────────────────────
//  A rotina agora leva minutos (as esperas do 429 sao longas de proposito).
//  Segurar a resposta do navegador esse tempo todo da tela branca e ainda
//  arrisca o proxy do Render cortar. Entao: dispara e responde na hora, e o
//  painel mostra o andamento.
let nfRodando = false;
let nfUltima = null;
const NF_ESTADO = () => path.join(NF_DIR, '_ultima-execucao.json');

function nfSalvarEstado() {
  try { fs.mkdirSync(NF_DIR, { recursive: true }); require('../lib/escrita-atomica').gravarAtomico(NF_ESTADO(), JSON.stringify(nfUltima)); } catch (e) {}
}
function nfLerEstado() {
  if (nfUltima) return nfUltima;
  try { return JSON.parse(fs.readFileSync(NF_ESTADO(), 'utf8')); } catch (e) { return null; }
}
/* 13/11 — a última verificação boa de CADA empresa (não some com a rodada seguinte) e a hora da última recuperação */
const NF_VERIFICADOS = () => path.join(NF_DIR, '_verificado-por-empresa.json');
function nfLerVerificados() { try { const j = JSON.parse(fs.readFileSync(NF_VERIFICADOS(), 'utf8')); return (j && typeof j === 'object') ? j : {}; } catch (e) { return {}; } }
function nfRegistrarVerificados(estado) {
  try { fs.mkdirSync(NF_DIR, { recursive: true }); require('../lib/escrita-atomica').gravarAtomico(NF_VERIFICADOS(), JSON.stringify(require('../lib/magalu-nf-saude').registrarRodada(nfLerVerificados(), estado))); } catch (e) {}
}
let nfUltimaRecuperacaoMs = 0;
/* confere se alguma empresa ficou sem verificação boa além do prazo (rodada perdida num reinício, ou que falhou) e refaz SÓ
   as atrasadas. Chamada pouco depois do boot e de tempos em tempos; a decisão é da peça pura. */
function nfRecuperarSeDevido() {
  let d;
  try {
    d = require('../lib/magalu-nf-saude').precisaRecuperar({ agoraMs: Date.now(), rodando: nfRodando, empresas: nfEmpresasDaRodada(),
      verificados: nfLerVerificados(), estado: nfLerEstado(),
      /* a hora da última recuperação fica também no arquivo: um reinício não zera a espera (dia de vários deploys) */
      ultimaRecuperacaoMs: Math.max(nfUltimaRecuperacaoMs, Number(nfLerVerificados()._recuperacao_ms) || 0) });
  } catch (e) { return { recuperar: false, motivo: 'erro: ' + e.message }; }
  if (!d.recuperar) return d;
  nfUltimaRecuperacaoMs = Date.now();
  try { fs.mkdirSync(NF_DIR, { recursive: true }); require('../lib/escrita-atomica').gravarAtomico(NF_VERIFICADOS(), JSON.stringify(Object.assign({}, nfLerVerificados(), { _recuperacao_ms: nfUltimaRecuperacaoMs }))); } catch (e) {}
  console.log('[magalu-nf] recuperando rodada: ' + d.quais.join(', ') + ' (' + d.motivo + ')');
  const r = nfDisparar('recuperacao', d.quais);
  return Object.assign({}, d, { disparou: !!(r && r.disparou) });
}

/* 01/11 (auditoria do Codex, achado F03): as empresas de uma rodada da agenda das NFs — só empresa ATIVA (EMPRESAS/
   SKIP_EMPRESAS, a mesma regra do registro: lib/empresas.valida, que aceita alias e id canônico). A lista própria desta
   agenda (MAGALU_NF_EMPRESAS, padrão good,amb) ignorava o desligamento da empresa. */
function nfEmpresasDaRodada(quais) {
  const _ativa = (e) => { try { return require('../lib/empresas').valida(e); } catch (er) { return false; } };
  return ((quais && quais.length) ? quais : NF_EMPRESAS).filter(_ativa);
}

function nfDisparar(origem, quais) {
  if (nfRodando) return { disparou: false, motivo: 'já tem uma execução em andamento' };
  nfRodando = true;
  nfUltima = { origem, empresas: (quais && quais.length) ? quais : NF_EMPRESAS, inicio: new Date().toISOString(), fim: null, resultado: null };
  nfSalvarEstado();
  nfRotina(origem, quais)
    .then(r => { nfUltima.periodo = r.periodo; nfUltima.resultado = r.resultado; })
    .catch(e => { nfUltima.erro = String(e.message || e); })
    .finally(() => { nfUltima.fim = new Date().toISOString(); nfRodando = false; nfSalvarEstado(); nfRegistrarVerificados(nfUltima); });
  return { disparou: true };
}

// Agenda no carregamento do modulo. Nao precisa mexer no index.js da RAIZ.
try {
  const cron = require('node-cron');
  cron.schedule(NF_CRON, () => {
    nfDisparar('cron');
  });
  console.log('[magalu-nf] cron agendado: ' + NF_CRON + ' | empresas: ' + NF_EMPRESAS.join(', ') + ' | pasta: ' + NF_DIR);
  /* 13/11: rodada perdida não espera o próximo horário — 3 min depois de subir e a cada 30 min o servidor confere se alguma
     empresa passou do prazo sem verificação boa e refaz só ela (um reinício no meio da rodada, que leva minutos, a matava) */
  const _t1 = setTimeout(() => { try { nfRecuperarSeDevido(); } catch (e) {} }, 3 * 60000); if (_t1 && _t1.unref) _t1.unref();
  const _t2 = setInterval(() => { try { nfRecuperarSeDevido(); } catch (e) {} }, 30 * 60000); if (_t2 && _t2.unref) _t2.unref();
} catch (e) {
  console.error('[magalu-nf] nao consegui agendar o cron:', e.message);
}

/* 30/08 — a coleta de cancelados vira função pra rodar TAMBÉM na noturna. Antes só existia
   dentro da rota, então o card do dashboard envelhecia até alguém lembrar de chamar na mão —
   e "dado que só existe se alguém rodar" foi o problema que passamos o dia consertando. */
/* 25/12/2026 — a diária olha 120 dias; o que foi cancelado antes de ela existir só entra com UMA volta do ano. Falta quando
   nenhuma volta do ano terminou bem (sem o arquivo, também falta). Quem pergunta: lib/coletas-diarias */
function faltaOAnoDeCancelados(empresa) {
  const emp = String(empresa || '').toLowerCase().trim();
  try { return !JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'cancelados-' + emp + '.json'), 'utf8')).ano_em; } catch (e) { return true; }
}

async function coletarCancelados(empresa, dias, opcoes) {
  const o = opcoes || {};
  const emp = String(empresa || '').toLowerCase().trim();
  if (!EMPRESAS_VALIDAS.includes(emp)) throw new Error('empresa inválida: ' + emp);
  const cancLib = require('../lib/magalu-cancelados');
  const arqC = path.join(DATA_DIR, 'cancelados-' + emp + '.json');
  let g;
  try { g = JSON.parse(fs.readFileSync(arqC, 'utf8')); } catch (e) { g = { pedidos: {}, atualizado: null, ok_em: null }; }
  g.pedidos = g.pedidos || {};
  const total = Math.min(365, Math.max(1, Number(dias) || 90));
  const filtroSeller = String(o.seller || '').trim();
  const tok = await getAccessToken(emp);
  const H = { Authorization: 'Bearer ' + tok, Accept: 'application/json' };
  const desdeISO = new Date(Date.now() - total * 86400000).toISOString();
  let vistos = 0, novos = 0, paginas = 0, erro = null, truncou = false, recusas = 0, respondeu = false;
  for (const status of ['cancelled', 'canceled']) {
    let offset = 0;
    for (let volta = 0; volta < 40; volta++) {
      let r = null;
      try {
        r = await fetch('https://api.magalu.com/seller/v1/orders?_limit=50&_offset=' + offset +
          '&status=' + encodeURIComponent(status) + '&updated_at__gte=' + encodeURIComponent(desdeISO), { headers: H });
      } catch (e) { erro = String(e.message || e).slice(0, 140); break; }
      if (!r.ok) { if (r.status === 400 || r.status === 422) { recusas++; break; } erro = 'HTTP ' + r.status; break; }
      /* 25/12/2026 (Codex #1862): resposta 200 que não abre, ou sem a lista, é ERRO — virava "página vazia" e a volta do ano
         ficava dada como feita sem ter visto nada */
      let d = null;
      try { d = await r.json(); } catch (e) { d = null; }
      const lista = Array.isArray(d) ? d : (d && [d.results, d.data, d.orders].find(Array.isArray));
      if (!lista) { erro = 'a API respondeu sem a lista de pedidos'; break; }
      if (!lista.length) break;
      paginas++;
      respondeu = true;
      for (const ped of lista) {
        vistos++;
        const resumo = cancLib.resumirPedido(ped);
        if (!resumo || !resumo.code) continue;
        if (filtroSeller && String(resumo.seller || '').toLowerCase() !== filtroSeller.toLowerCase()) continue;
        if (!g.pedidos[resumo.code]) novos++;
        g.pedidos[resumo.code] = resumo;
      }
      if (lista.length < 50) break;
      /* estourar as 40 voltas com página pendente é varredura TRUNCADA — quem lê precisa
         saber, senão o período aparece como coberto sem ter sido. */
      if (volta === 39) truncou = true;
      offset += 50;
      await new Promise(s => setTimeout(s, 250));
    }
    if (erro) break;
  }
  /* Codex #305: os DOIS status recusados com 400/422 (ex.: a API mudou o filtro de data) não
     é "não há cancelados" — é a consulta que foi rejeitada. Marcar ok_em aí faria o dashboard
     mostrar zero com cara de número bom, que é o silêncio que este trabalho todo veio matar. */
  if (!erro && !respondeu && recusas >= 2) erro = 'a API recusou a consulta nos dois status (400/422) — filtro pode ter mudado';
  g.atualizado = new Date().toISOString();
  if (!erro) { g.ok_em = g.atualizado; g.varreu_dias = total; g.truncou_paginas = truncou; if (total >= 365 && !truncou) g.ano_em = g.atualizado; }
  /* Codex #305 r2: falha ao GRAVAR era engolida e a coleta se dizia bem-sucedida — o cache
     ficava velho e o dashboard mostrava número antigo achando que era o de hoje. */
  let erroGravacao = null;
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); require('../lib/escrita-atomica').gravarAtomico(arqC, JSON.stringify(g, null, 2)); }
  catch (e) { erroGravacao = 'não deu pra gravar o cache: ' + String(e.message || e).slice(0, 120); }
  const falhou = erro || erroGravacao;
  return { ok: !falhou, empresa: emp, dias: total, paginas, vistos, novos, truncou, guardados: Object.keys(g.pedidos).length, erro: falhou || null };
}


/* 25/12/2026 — OS CAMPOS DO PEDIDO DA API FINANCEIRA, fora das transações (a sonda /magalu/financeiro). O pedido entregue sem
   coparticipação não traz NENHUMA linha de frete (visto cru em 25/12), então "o frete apareceu" não serve pra dizer
   que liquidou — o que diz tem que estar no próprio pedido (situação, datas). Aqui sai o NOME de cada campo e, só dos
   campos simples e curtos, o valor. Nada que possa ser de pessoa: campo com nome de cliente/documento/contato/endereço sai
   só com o nome, e de objeto e lista saem só as chaves. */
const _CAMPO_PESSOAL = /name|nome|document|cpf|cnpj|mail|phone|fone|address|endere|customer|buyer|client|recipient|receiver|zip|cep/i;
function _camposDoPedido(pedido) {
  const out = {};
  if (!pedido || typeof pedido !== 'object') return out;
  const umNivel = (obj, prefixo) => {
    for (const k of Object.keys(obj).slice(0, 60)) {
      if (k === 'transactions') continue;
      const v = obj[k], nome = prefixo + k;
      if (_CAMPO_PESSOAL.test(k)) { out[nome] = '(não mostrado)'; continue; }
      if (v == null || typeof v === 'boolean' || typeof v === 'number') out[nome] = v;
      else if (typeof v === 'string') out[nome] = v.length <= 40 ? v : '(texto de ' + v.length + ' caracteres)';
      else if (Array.isArray(v)) out[nome] = '(lista de ' + v.length + ')';
      else if (!prefixo) umNivel(v, k + '.');
      else out[nome] = '(objeto: ' + Object.keys(v).slice(0, 20).join(', ') + ')';
    }
  };
  umNivel(pedido, '');
  return out;
}

/* ═══ 25/12/2026 — O COFRE DO FINANCEIRO (lib/magalu-financeiro-cofre) ═══════════════════════════════════════════════
   O dono: "nao tem como baixar esses dados e salvar tb em algum lugar? senao fica fazendo backfill baixando infinito.
   basta baixar 1 x e pronto … e criar tb uma rotina de sempre baixar e armazenar, pra ficar fácil de consultar".
   Aqui mora quem ENCHE o cofre: a coleta da API financeira (por empresa, em janelas de 15 dias pela data da compra), a
   carga dos relatórios do portal que estão no DISCO (`<MAGALU_DATA_DIR>/carga/`) e a rotina diária. Quem LÊ (o
   histórico) usa o cofre direto, sem passar por aqui. A API só conhece pedidos de 05/05/2026 em diante. */
const _cofreLib = require('../lib/magalu-financeiro-cofre');
const _cofre = _cofreLib.criarCofre({ pasta: DATA_DIR });
const COFRE_DESDE_API = '2026-05-05';
const COFRE_HISTORICO = 'api_historico_2';   /* o nome muda quando a leitura muda: o ano é baixado de novo, uma vez. 2 (25/12/2026): o frete zero sem a linha da coparticipação */
const COFRE_DIAS_DA_DIARIA = 60;         /* a entrega (e a devolução) chegam depois da compra: a diária relê os últimos 60 dias */
const COFRE_CRON = process.env.MAGALU_COFRE_CRON || '40 3 * * *';
const COFRE_MAX_POR_JANELA = 5000;
const _cofreEstado = {};                 /* empresa → a coleta em andamento ou a última */
const _DIA_RE = /^\d{4}-\d{2}-\d{2}$/;

/* o dia de Brasília de um instante ISO (o `purchased_at` vem em UTC: a venda das 21h–23h59 é do dia anterior em UTC+0) */
function cofreDiaBrasilia(iso) {
  const ms = Date.parse(String(iso || ''));
  if (!isFinite(ms)) return null;
  return new Date(ms - 3 * 3600000).toISOString().slice(0, 10);
}
function cofreHoje() { return cofreDiaBrasilia(new Date().toISOString()); }
function cofreDiaMenos(dia, n) { return new Date(Date.parse(dia + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10); }

/* Baixa da API financeira os pedidos COMPRADOS entre `de` e `ate` (dias de Brasília) e guarda no cofre, janela a janela
   (o que já foi guardado fica mesmo que uma janela seguinte falhe). Lança em qualquer resposta que não seja 200 ou em
   janela que estoura o teto — coleta pela metade nunca é registrada como feita. */
async function cofreColetar(emp, de, ate, nome) {
  if (!EMPRESAS_VALIDAS.includes(emp)) throw new Error('empresa inválida');
  if (!_DIA_RE.test(String(de)) || !_DIA_RE.test(String(ate)) || de > ate) throw new Error('período inválido (de/ate em AAAA-MM-DD)');
  const tok = await getAccessToken(emp);
  const H = { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/json' };
  const BASE_FIN = 'https://api.magalu.com/seller/v1/financial-analysis/orders';
  const MS_DIA = 86400000;
  const ini = Date.parse(de + 'T03:00:00Z');                    /* 00:00 de Brasília */
  /* (Codex, #1761) as janelas ENCOSTAM uma na outra: o fim de uma é o começo da seguinte, e o fim do período é a
     meia-noite de Brasília do dia seguinte, inclusive. Com um segundo de folga entre elas, a compra das 02:59:59,500Z
     não caía em janela nenhuma e a coleta ficava "completa" sem ela. O instante da divisa aparece nas duas janelas —
     não faz mal: o cofre guarda por código de pedido. */
  const fim = Date.parse(ate + 'T03:00:00Z') + MS_DIA;          /* 00:00 de Brasília do dia seguinte */
  const total = { janelas: 0, vistos: 0, novo: 0, atualizado: 0, igual: 0, mantido: 0, recusado: 0 };
  let fimBloco = fim;
  for (;;) {
    const iniBloco = Math.max(ini, fimBloco - 15 * MS_DIA);
    const JAN = 'purchased_at__gte=' + encodeURIComponent(new Date(iniBloco).toISOString()) + '&purchased_at__lte=' + encodeURIComponent(new Date(fimBloco).toISOString());
    const lista = [];
    let offset = 0, acabou = false;
    while (offset < COFRE_MAX_POR_JANELA) {
      const r = await fetch(BASE_FIN + '?' + JAN + '&_limit=50&_offset=' + offset, { headers: H });
      const txt = await r.text();
      if (r.status !== 200) throw new Error('a API financeira respondeu ' + r.status + ' na janela ' + new Date(iniBloco).toISOString().slice(0, 10) + '→' + new Date(fimBloco).toISOString().slice(0, 10));
      let j = null; try { j = JSON.parse(txt); } catch (e) { throw new Error('a API financeira respondeu algo que não é JSON'); }
      const arr = j && (j.results || j.data || (Array.isArray(j) ? j : null));
      if (!Array.isArray(arr)) throw new Error('a API financeira respondeu sem a lista de pedidos');
      if (!arr.length) { acabou = true; break; }
      for (const o of arr) {
        if (!o) continue;
        const codigo = (o.extras && o.extras.order_code) || o.order_code || o.external_id || '';
        const dia = cofreDiaBrasilia(o.purchased_at || (o.extras && o.extras.purchased_at) || o.created_at);
        lista.push(Object.assign({ codigo }, _cofreLib.daApi(_leituraFin.resumirTransacoes(o.transactions), dia)));
      }
      if (arr.length < 50) { acabou = true; break; }
      offset += 50;
    }
    if (!acabou) throw new Error('a janela ' + new Date(iniBloco).toISOString().slice(0, 10) + ' passou de ' + COFRE_MAX_POR_JANELA + ' pedidos — coleta incompleta');
    const c = _cofre.guardarVarios(emp, lista);
    total.janelas++; total.vistos += lista.length;
    for (const k of ['novo', 'atualizado', 'igual', 'mantido', 'recusado']) total[k] += c[k];
    if (iniBloco <= ini) break;
    fimBloco = iniBloco;
  }
  _cofre.guardarVarios(emp, [], { nome, de, ate, janelas: total.janelas, vistos: total.vistos, ok: true,
    resultado: { novo: total.novo, atualizado: total.atualizado, igual: total.igual, mantido: total.mantido, recusado: total.recusado } });
  return total;
}

/* A carga dos relatórios do portal (`<MAGALU_DATA_DIR>/carga/relatorio-<empresa>-*.json`): cada arquivo entra UMA vez (fica
   registrado no cofre). É o que a API não tem — antes de 05/05/2026. No DISCO, nunca no repositório, que é público (Codex
   25/12, item 19): o da Girassol já entrou no cofre em 25/12 e fica lá sem o arquivo. Sem a pasta, não há o que carregar. */
function cofreCarga(emp) {
  const dir = path.join(DATA_DIR, 'carga');
  let arquivos = [];
  try { arquivos = fs.readdirSync(dir).filter((n) => n.startsWith('relatorio-' + emp + '-') && n.endsWith('.json')).sort(); } catch (e) { arquivos = []; }
  const feitas = [];
  for (const nome of arquivos) {
    if (_cofre.coletaDe(emp, 'relatorio:' + nome)) continue;
    const doc = JSON.parse(fs.readFileSync(path.join(dir, nome), 'utf8'));
    if (!doc || doc.empresa !== emp || !Array.isArray(doc.pedidos)) throw new Error('carga ' + nome + ': não é da empresa ' + emp + ' ou não tem a lista de pedidos');
    const c = _cofre.guardarVarios(emp, doc.pedidos.map((p) => Object.assign({}, p, { fonte: 'relatorio' })), { nome: 'relatorio:' + nome, de: doc.de || null, ate: doc.ate || null, vistos: doc.pedidos.length, ok: true });
    feitas.push({ arquivo: nome, resultado: c });
  }
  return feitas;
}

/* uma coleta por empresa de cada vez, em segundo plano; o estado fica pra rota mostrar */
function cofreDisparar(emp, de, ate, nome) {
  const st = _cofreEstado[emp];
  if (st && st.rodando) return { disparou: false, motivo: 'já tem uma coleta desta empresa em andamento' };
  const novo = _cofreEstado[emp] = { rodando: true, nome, de, ate, inicio: new Date().toISOString(), fim: null, erro: null, resultado: null };
  novo.promessa = cofreColetar(emp, de, ate, nome)
    .then((r) => { novo.resultado = r; })
    .catch((e) => { novo.erro = String((e && e.message) || e).slice(0, 200); console.error('[magalu-cofre] ' + emp + ': ' + novo.erro); })
    .finally(() => { novo.fim = new Date().toISOString(); novo.rodando = false; });
  return { disparou: true };
}

/* a rotina: pra cada empresa CONECTADA ao Magalu — a carga do relatório, depois a API (a 1ª vez desde 05/05/2026; daí em
   diante só os últimos 60 dias). Uma empresa de cada vez. */
async function cofreRotina(origem) {
  const out = {};
  for (const emp of Array.from(EMPRESAS_VALIDAS)) {
    const st = lerJson(arqEmpresa(emp), null);
    if (!st || !st.refresh_token) { out[emp] = { pulou: 'não conectada ao Magalu' }; continue; }
    try {
      const carga = cofreCarga(emp);
      const hoje = cofreHoje();
      const jaTemHistorico = !!_cofre.coletaDe(emp, COFRE_HISTORICO);
      const d = cofreDisparar(emp, jaTemHistorico ? cofreDiaMenos(hoje, COFRE_DIAS_DA_DIARIA) : COFRE_DESDE_API, hoje, jaTemHistorico ? 'api_diaria' : COFRE_HISTORICO);
      if (d.disparou) await _cofreEstado[emp].promessa;
      out[emp] = { carga, coleta: d.disparou ? { nome: _cofreEstado[emp].nome, erro: _cofreEstado[emp].erro, resultado: _cofreEstado[emp].resultado } : d };
    } catch (e) { out[emp] = { erro: String((e && e.message) || e).slice(0, 200) }; console.error('[magalu-cofre] ' + emp + ' (' + origem + '): ' + out[emp].erro); }
  }
  return out;
}

try {
  const cronCofre = require('node-cron');
  cronCofre.schedule(COFRE_CRON, () => { cofreRotina('cron').catch(() => {}); }, { timezone: 'America/Sao_Paulo' });
  /* a 1ª carga não espera a madrugada: 4 min depois de subir, a rotina roda uma vez (a diária, se o histórico já foi feito) */
  const _tCofre = setTimeout(() => { cofreRotina('boot').catch(() => {}); }, 4 * 60000); if (_tCofre && _tCofre.unref) _tCofre.unref();
} catch (e) {
  console.error('[magalu-cofre] nao consegui agendar a rotina:', e.message);
}

/* as rotas do cofre (admin — a trava é a do index.js da raiz):
   /magalu/financeiro-cofre?empresa=girassol            → o que tem guardado (total, por fonte, por mês) e a coleta em curso
   /magalu/financeiro-cofre?empresa=girassol&code=…     → o registro de um pedido
   /magalu/financeiro-coletar?empresa=girassol[&de=AAAA-MM-DD&ate=AAAA-MM-DD] → dispara a coleta (sem datas: a rotina da empresa) */
async function cofreRotas(res, p, q) {
  const emp = String(q.get('empresa') || '').toLowerCase().trim();
  if (!EMPRESAS_VALIDAS.includes(emp)) { json(res, 400, { ok: false, erro: 'empresa inválida' }); return true; }
  const estado = () => { const s = _cofreEstado[emp]; return s ? { rodando: s.rodando, nome: s.nome, de: s.de, ate: s.ate, inicio: s.inicio, fim: s.fim, erro: s.erro, resultado: s.resultado } : null; };
  try {
    if (p === '/magalu/financeiro-cofre') {
      const code = String(q.get('code') || '').trim();
      if (code) {
        if (!_cofreLib.codigoLimpo(code)) { json(res, 400, { ok: false, erro: 'code inválido' }); return true; }
        json(res, 200, { ok: true, empresa: emp, versao: VERSAO, code: _cofreLib.codigoLimpo(code), registro: _cofre.ler(emp, code) });
        return true;
      }
      json(res, 200, { ok: true, empresa: emp, versao: VERSAO, api_desde: COFRE_DESDE_API, guardado: _cofre.resumo(emp), coleta_agora: estado() });
      return true;
    }
    const de = String(q.get('de') || '').trim(), ate = String(q.get('ate') || '').trim();
    if (!de && !ate) {
      const carga = cofreCarga(emp);
      const hoje = cofreHoje();
      const tem = !!_cofre.coletaDe(emp, COFRE_HISTORICO);
      const d = cofreDisparar(emp, tem ? cofreDiaMenos(hoje, COFRE_DIAS_DA_DIARIA) : COFRE_DESDE_API, hoje, tem ? 'api_diaria' : COFRE_HISTORICO);
      json(res, 200, Object.assign({ ok: true, empresa: emp, versao: VERSAO, carga, acompanhe: '/magalu/financeiro-cofre?empresa=' + emp }, d));
      return true;
    }
    if (!_DIA_RE.test(de) || !_DIA_RE.test(ate) || de > ate) { json(res, 400, { ok: false, erro: 'passe &de=AAAA-MM-DD&ate=AAAA-MM-DD (ou nenhum dos dois)' }); return true; }
    const d = cofreDisparar(emp, de, ate, 'api_pedida');
    json(res, 200, Object.assign({ ok: true, empresa: emp, versao: VERSAO, acompanhe: '/magalu/financeiro-cofre?empresa=' + emp }, d));
    return true;
  } catch (e) {
    json(res, 200, { ok: false, empresa: emp, versao: VERSAO, erro: String((e && e.message) || e).slice(0, 200) });
    return true;
  }
}

module.exports = { tratar, getAccessToken, coletarCancelados, faltaOAnoDeCancelados, VERSAO, EMPRESAS_VALIDAS, nfEmpresasDaRodada, blingExtrairCookie,
  camposDoPedido: _camposDoPedido,
  cofre: { coletar: cofreColetar, carga: cofreCarga, rotina: cofreRotina, disparar: cofreDisparar, estado: (e) => _cofreEstado[e] || null, diaBrasilia: cofreDiaBrasilia, lib: _cofre },
  _interno: { blingImportar, nfRotina, nfDisparar, nfRecuperarSeDevido, nfComPrazo, nfLerEstado, NF_PRAZOS, _nfDeps, nfRodando: () => nfRodando } };
