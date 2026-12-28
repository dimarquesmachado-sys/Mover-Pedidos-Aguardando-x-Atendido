'use strict';
/* lib/checkout/rotas-expedicao-saida.js — GET <prefixo>/expedicao-saida (26/12/2026; só o admin: o estoquista recebe 404). A conta é de
   lib/checkout/expedicao-saida-dia; a linha na tela, de lib/checkout/painel/painel-saida-expedicao.js (o checkout e o dashboard).
     → { ok, empresa, usa: false }                                     a empresa não tem o app de Expedição: a tela não mostra nada
     → { ok, empresa, usa: true, ligada: false, nivel: 'nao_sei', texto } a ficha diz que tem, mas falta a variável no Render (só o NOME dela)
     → { ok, empresa, usa: true, ligada: true, em, hoje, nivel, texto, dias: [{ dia, fechado, conferidos, sairam, lote_aberto, faltam, retidos,
          incertos, vistos, por_canal: { <canal>: sem saída }, pendentes: [{ numero, canal, lote_aberto }] (vazia quando são muitos) }],
          a_ver: [ids dos pedidos que o OK tira do aviso] }
   POST <prefixo>/expedicao-saida { ids: [...] } — o OK (26/12, o dono: "se eu der ok em um ja cai o do outro neh?"): a tela manda exatamente os pedidos
     que mostrou; eles saem do aviso DE QUEM deu o OK, no checkout e no dashboard (o OK de um admin não esconde do outro). → a mesma resposta do GET.
     Fica em <pasta da empresa>/expedicao-saida-ok.json: { <pessoa>: { <id>: quando } }, 35 dias. Arquivo estragado: começa outro (o aviso só volta).
   GET <prefixo>/expedicao-saida?pedido=<nº no Bling> (26/12, pro conector: lib/conector-leitura-expedicao) → { …, pedido: { numero, achado, canal, conferido_em,
     dia_da_coleta, full, estado, respondeu } } — um pedido só, dos conferidos do checkout (30 dias); `estado` é o do contrato (lib/checkout/expedicao-consulta).
   Nenhum dado de cliente, nenhuma credencial. O que a Expedição disse vale 5 min (1 min quando ela não respondeu de algum pedido), pra todos; pedidos ao
   mesmo tempo dividem a mesma conta; o OK de cada um entra na hora. */
const fs = require('fs'), path = require('path');
const S = require('./expedicao-saida-dia');
const VALE_MS = 5 * 60 * 1000, FALHA_MS = 60 * 1000, OK_DIAS = 35, ARQ = 'expedicao-saida-ok.json';

/* (28/12: o OK do aviso da Shopee — rotas-shopee-envio — usa estas três, com o arquivo dele) */
function lerOks(dir, arq = ARQ) {
  let cru; try { cru = fs.readFileSync(path.join(dir, arq), 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return {}; throw e; }
  try { const d = JSON.parse(cru); if (d && typeof d === 'object' && !Array.isArray(d)) return d; } catch (e) { /* estragado: cai no aviso abaixo */ }
  console.error('[expedicao-saida] ' + arq + ' ilegível: começo outro (os avisos que já tinham OK voltam)');
  return {};
}
const doAdmin = (oks, quem) => (Object.prototype.hasOwnProperty.call(oks, quem) && oks[quem] && typeof oks[quem] === 'object' ? oks[quem] : {});
function gravarOk(dir, quem, ids, agora, arq = ARQ) {
  const oks = lerOks(dir, arq), novo = {};
  for (const p of Object.keys(oks)) { const v = Object.entries(doAdmin(oks, p)).filter(([, t]) => Number(t) > agora - OK_DIAS * 86400000); if (v.length) novo[p] = Object.fromEntries(v); }
  novo[quem] = Object.assign({}, novo[quem], Object.fromEntries(ids.map((id) => [id, agora])));
  require('../escrita-atomica').gravarAtomico(path.join(dir, arq), JSON.stringify(novo));
}

function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-expedicao-saida: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao, expedicao } = o, ROTA = PREFIXO + '/expedicao-saida', agora = o.agora || (() => Date.now());
  const env = o.env || process.env, sufixo = String(EMPRESA).toUpperCase();
  let guardado = null, emVoo = null;
  async function calcular(D) {   /* → o que a Expedição disse (de todo mundo); o OK de cada um entra na `resposta` */
    const t = agora(), c = await S.colher({ conferidos: D.lerConferidos(), tratados: D.lerTratados(), consultar: (ids, semResposta) => expedicao.consultar(ids, { loteFechado: true, semResposta }), agora: t });
    return { em: new Date(t).toISOString(), c, incerto: S.montar(c).dias.some((d) => d.incertos) };
  }
  function colhido(D) {
    if (guardado && agora() - guardado.ts < (guardado.val.incerto ? FALHA_MS : VALE_MS)) return Promise.resolve(guardado.val);
    if (!emVoo) emVoo = calcular(D).then((val) => { guardado = { ts: agora(), val }; emVoo = null; return val; }, (e) => { emVoo = null; throw e; });
    return emVoo;
  }
  async function resposta(D, quem) {
    const v = await colhido(D); let vistos = new Set();
    try { vistos = new Set(Object.keys(doAdmin(lerOks(D.CACHE_DIR), quem))); } catch (e) { console.error('[expedicao-saida] ' + EMPRESA + ': não li os OK (o aviso aparece inteiro): ' + String((e && e.message) || e).slice(0, 120)); }
    return Object.assign({ ok: true, empresa: EMPRESA, usa: true, ligada: true, em: v.em }, S.montar(v.c, vistos));
  }
  async function umPedido(D, numero) {
    const conf = D.lerConferidos() || {}, id = Object.keys(conf).find((k) => conf[k] && String(conf[k].numero) === numero), c = id && conf[id];
    const r = { ok: true, empresa: EMPRESA, usa: true, ligada: true };
    if (!c) return Object.assign(r, { pedido: { numero, achado: false } });
    const p = { numero, achado: true, canal: c.marketplace || null, conferido_em: c.conferido_em || null, dia_da_coleta: S.coletaDo(c), full: !!c.full_ml, estado: null, respondeu: null };
    if (!p.full) { p.respondeu = true; const e = await expedicao.consultar([id], { loteFechado: true, semResposta: () => { p.respondeu = false; } }); p.estado = e[id] || 'nao_sei'; }
    return Object.assign(r, { pedido: p });
  }
  /* o OK: só os pedidos que o checkout conferiu — nada de número solto no arquivo */
  async function darOk(req, res, D, quem) {
    const csrf = require('../http/acao-segura').recusaCsrf(req, 'POST'); if (csrf) { json(res, 403, { ok: false, empresa: EMPRESA, erro: csrf }); return; }
    let b = null; try { b = await D.readBody(req); if (typeof b === 'string') b = JSON.parse(b || '{}'); } catch (e) { b = null; }
    const conf = D.lerConferidos() || {}, ids = [...new Set((b && Array.isArray(b.ids) ? b.ids : []).map(String))].filter((id) => /^\d{1,20}$/.test(id) && Object.prototype.hasOwnProperty.call(conf, id));
    if (!ids.length) { json(res, 400, { ok: false, empresa: EMPRESA, erro: 'nenhum pedido pra dar OK' }); return; }
    gravarOk(D.CACHE_DIR, quem, ids, agora());
    json(res, 200, await resposta(D, quem));
  }
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie);
    const admin = !!(s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)), quem = admin ? String(s) : '(chave)';
    if (!((process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || admin)) { json(res, 404, { error: 'not found' }); return true; }
    if (method !== 'GET' && method !== 'POST') { json(res, 405, { ok: false, erro: 'só GET e POST' }); return true; }
    if (!expedicao) {
      if (!o.temExpedicao || o.temExpedicao() !== true) { json(res, 200, { ok: true, empresa: EMPRESA, usa: false }); return true; }
      const nomes = ['EXPEDICAO_URL_' + sufixo, 'EXPEDICAO_KEY_' + sufixo], faltam = nomes.filter((n) => !String(env[n] || '').trim());
      json(res, 200, { ok: true, empresa: EMPRESA, usa: true, ligada: false, nivel: 'nao_sei', dias: [], texto: 'Não dá pra saber se a saída foi registrada na Expedição: no Render, serviço Mover-Pedidos-Aguardando-x-Atendido, aba Environment, '
        + (faltam.length ? (faltam.length === 1 ? 'falta a variável ' : 'faltam as variáveis ') + faltam.join(' e ') + '.' : 'o endereço em ' + nomes[0] + ' não é válido.') });
      return true;
    }
    const um = method === 'GET' && urlObj && urlObj.searchParams ? urlObj.searchParams.get('pedido') : null;
    if (um != null && !/^\d{1,20}$/.test(um)) { json(res, 400, { ok: false, empresa: EMPRESA, erro: 'pedido é o número no Bling, só números' }); return true; }
    try { if (method === 'POST') await darOk(req, res, D, quem); else if (um != null) json(res, 200, await umPedido(D, um)); else json(res, 200, await resposta(D, quem)); }
    catch (e) { console.error('[expedicao-saida] ' + EMPRESA + ': ' + String((e && e.message) || e).slice(0, 160)); json(res, 500, { ok: false, empresa: EMPRESA, erro: method === 'POST' ? 'não consegui gravar o OK' : 'não consegui conferir a saída na Expedição' }); }
    return true;
  };
}
module.exports = { criar, lerOks, gravarOk, doAdmin };
