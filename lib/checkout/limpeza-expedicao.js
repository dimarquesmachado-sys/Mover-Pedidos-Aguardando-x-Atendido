'use strict';

/* 14/09 (auditoria, P2): a chave passa a ser lida do HEADER primeiro; a query
   continua aceita porque há dezenas de URLs salvas com &k= — cortar de uma vez
   quebraria o trabalho de quem opera pelo navegador. */
const { lerChaveAdmin } = require('../http/chave-admin');
// ════════════════════════════════════════════════════════════════════════
//  PODA DO BUCKET DE EXPEDIÇÃO (Supabase Storage) — 05/08/2026
// ════════════════════════════════════════════════════════════════════════
//  POR QUE: o bucket `expedicao` acumulou 1,09 GB e estourou o Free Plan da
//  org (limite 1 GB, grace period até 03/09/2026). Medido em 05/08:
//    abr 2.220 arquivos / 223 MB · mai 1.276 / 96 MB · jun 3.332 / 316 MB
//    jul 4.144 / 433 MB · ago (5 dias) 477 / 48 MB
//  E está ACELERANDO. Sem poda, volta a estourar em ~1 mês.
//  Decisão do Diego: guardar os últimos 45 dias.
//
//  ⚠️ POR QUE NÃO APAGAR PELO SQL: dar DELETE na tabela `storage.objects`
//  remove o REGISTRO mas deixa o arquivo órfão no armazenamento — o espaço
//  continua contando. A remoção de verdade é pela API de Storage, que é o
//  que este módulo faz.
//
//  SEGURANÇA: o padrão é SIMULAR. Sem `&gravar=1` ele só conta e mostra
//  exemplos, sem apagar nada.
// ════════════════════════════════════════════════════════════════════════
/* 25/10: PEÇA ÚNICA (era limpeza.js na Girassol e amb-limpeza.js na AMB — 204 linhas idênticas, a menos do prefixo da
   rota). O bucket `expedicao` é UM SÓ (o projeto compartilhado): a poda é a mesma; a rota é de cada empresa. */
const fetch = require('node-fetch');


const BUCKET = process.env.EXPEDICAO_BUCKET || 'expedicao';

// A chave PRECISA poder apagar. A anon/publishable costuma listar e não apagar.
// Se o DELETE voltar 401/403, criar EXPEDICAO_STORAGE_KEY no Render com a
// service_role do projeto Expedição-Imagens (Settings → API → service_role).
function cfgStorage() {
  const url = (process.env.EXPEDICAO_SUPABASE_URL || process.env.AUTO_MSG_GIRASSOL_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.EXPEDICAO_STORAGE_KEY || process.env.AUTO_MSG_GIRASSOL_SUPABASE_KEY || '';
  return { url, key };
}

const PRAZO_MS = 60000;   // o Supabase que não responde não segura a madrugada (as etapas seguintes esperam por esta)
const PARA = [0, 401, 403];   // sem resposta ou sem permissão: os outros lotes dariam o mesmo. Qualquer outra recusa segue pro próximo
const VAZIO = 'o depósito respondeu sem nenhuma foto: ou ele está vazio, ou a chave em uso não tem permissão de ver as fotos';

/* 26/12 (Codex A160) — apaga um lote e devolve o que o Supabase CONFIRMOU: ele responde com a lista do que apagou, e o que a chave não pode
   apagar some dela com HTTP 200 (conferido no código do Storage, deleteObjects). Por isso só o nome que voltou conta como apagado. */
async function apagarLoteDe(url, key, nomes) {
  try {
    const r = await fetch(url + '/storage/v1/object/' + BUCKET, {
      method: 'DELETE', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: nomes }), signal: AbortSignal.timeout(PRAZO_MS)
    });
    const txt = await r.text(); let lista = null;
    try { lista = JSON.parse(txt); } catch (e) { /* ilegível: nada confirmado */ }
    const voltou = new Set(r.ok && Array.isArray(lista) ? lista.map((o) => o && o.name) : []), apagados = nomes.filter((n) => voltou.has(n));
    const erro = apagados.length === nomes.length ? null : !r.ok ? 'DELETE HTTP ' + r.status : !Array.isArray(lista) ? 'a resposta do DELETE veio ilegível'
      : 'o Supabase não confirmou ' + (nomes.length - apagados.length) + ' de ' + nomes.length + ' (chave sem permissão de apagar?)';
    return { status: r.status, apagados, erro, cru: txt.slice(0, 300) };
  } catch (e) { return { status: 0, apagados: [], erro: 'DELETE sem resposta: ' + String((e && e.message) || e).slice(0, 120), cru: '' }; }
}

// 05/08: a MESMA poda usada pela rota, agora tambem chamavel pela rotina noturna.
// Sem isso a limpeza continuaria dependendo de alguem lembrar de abrir a URL.
// 26/12 (Codex A160): → { apagados, mb: os CONFIRMADOS, candidatos, teto: chegou no máximo da noite (sobrou pra próxima), erro }.
// `erro` com a lista recusada, ilegível ou vazia (não é "nada a apagar") e com qualquer foto que o Supabase não confirmou.
async function podarExpedicao(dias, max) {
  const d = Math.max(7, Number(dias) || 45);
  const m = Math.min(5000, Math.max(1, Number(max) || 2000));
  const { url, key } = cfgStorage();
  const nada = (erro) => ({ apagados: 0, mb: 0, candidatos: 0, teto: false, erro });
  if (!url || !key) return nada('sem credencial de storage');
  const dorme = ms => new Promise(r => setTimeout(r, ms));
  const H = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  const corte = new Date(Date.now() - d * 864e5).toISOString();
  const velhos = [], tamanho = {};
  let off = 0, erro = null;
  for (let pag = 0; pag < 60; pag++) {
    let lote;
    try {
      const r = await fetch(url + '/storage/v1/object/list/' + BUCKET, { method: 'POST', headers: H, signal: AbortSignal.timeout(PRAZO_MS),
        body: JSON.stringify({ prefix: '', limit: 100, offset: off, sortBy: { column: 'created_at', order: 'asc' } }) });
      if (!r.ok) { erro = 'listagem HTTP ' + r.status; break; }
      lote = await r.json().catch(() => null);
    } catch (e) { erro = 'listagem sem resposta: ' + String((e && e.message) || e).slice(0, 120); break; }
    if (!Array.isArray(lote)) { erro = 'a lista das fotos veio ilegível (página ' + (pag + 1) + ')'; break; }
    if (!lote.length) { if (pag === 0) erro = VAZIO; break; }
    let passou = false;
    for (const o of lote) {
      const c = o.created_at || (o.metadata && o.metadata.lastModified) || '';
      if (c && c < corte) { if (velhos.length < m) { velhos.push(o.name); tamanho[o.name] = Number((o.metadata && o.metadata.size) || 0); } }
      else if (c) passou = true;
    }
    off += lote.length;
    if (passou || velhos.length >= m) break;
    await dorme(120);
  }
  // a lista parou no meio: o que ela já mostrou é velho de verdade (vem da mais antiga pra mais nova) — apaga isso e diz o erro
  let apagados = 0, bytes = 0;
  for (let i = 0; i < velhos.length; i += 100) {
    const r = await apagarLoteDe(url, key, velhos.slice(i, i + 100));
    apagados += r.apagados.length; for (const n of r.apagados) bytes += tamanho[n];
    if (r.erro) { erro = r.erro; if (PARA.includes(r.status)) break; }
    await dorme(200);
  }
  return { apagados, mb: Math.round(bytes / 1048576 * 10) / 10, candidatos: velhos.length, teto: velhos.length >= m, erro };
}

function rotasLimpezaDe(json, ehAdmin, prefixo, ctx) {
  const { validarSessao } = ctx;
  const dorme = ms => new Promise(r => setTimeout(r, ms));

  function admOk(req, urlObj) {
    const k = lerChaveAdmin(req, urlObj);
    const s = validarSessao(req.headers['cookie']);
    return (process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || (s && ehAdmin(s));
  }

  // Lista uma página do bucket. Devolve também a resposta CRUA na 1ª página —
  // instrumentação de propósito: se a API mudar de formato, a gente vê na hora
  // em vez de receber "0 arquivos" e achar que o bucket está limpo.
  async function listarPagina(url, key, offset, limite) {
    const r = await fetch(url + '/storage/v1/object/list/' + BUCKET, {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: '', limit: limite, offset, sortBy: { column: 'created_at', order: 'asc' } })
    });
    const txt = await r.text();
    let dados = null;
    try { dados = JSON.parse(txt); } catch (e) {}
    return { status: r.status, ok: r.ok, dados, cru: txt.slice(0, 400) };
  }

  return async function handleLimpeza(req, res, urlObj) {
    const { method } = req;
    const p = urlObj.pathname;

    if (method === 'GET' && p === prefixo + '/limpar-expedicao') {
      if (!admOk(req, urlObj)) { json(res, 404, { error: 'not found' }); return true; }
      const q = urlObj.searchParams;
      const dias = Math.max(7, parseInt((q && q.get('dias')) || '45', 10) || 45);   // nunca menos de 7, por segurança
      const gravar = (q && q.get('gravar')) === '1';
      const max = Math.min(5000, Math.max(1, parseInt((q && q.get('max')) || '2000', 10) || 2000));

      const { url, key } = cfgStorage();
      if (!url || !key) { json(res, 500, { ok: false, erro: 'sem EXPEDICAO_SUPABASE_URL / EXPEDICAO_STORAGE_KEY (nem os AUTO_MSG_GIRASSOL_* de reserva)' }); return true; }

      const corte = new Date(Date.now() - dias * 864e5).toISOString();
      const velhos = [];
      let bytesVelhos = 0, totalVistos = 0, cruPrimeira = null, statusLista = null;

      // varre o bucket em ordem de criação: os mais antigos vêm primeiro,
      // então dá pra parar assim que chegar num arquivo dentro do prazo
      let off = 0;
      for (let pag = 0; pag < 60; pag++) {
        const r = await listarPagina(url, key, off, 100);
        if (pag === 0) { cruPrimeira = r.cru; statusLista = r.status; }
        if (!r.ok || !Array.isArray(r.dados)) {
          json(res, 502, { ok: false, erro: 'a listagem do bucket não voltou como lista', status: r.status, resposta_crua: r.cru });
          return true;
        }
        if (!r.dados.length) break;
        let passouDoCorte = false;
        for (const o of r.dados) {
          totalVistos++;
          const criado = o.created_at || (o.metadata && o.metadata.lastModified) || '';
          if (criado && criado < corte) {
            if (velhos.length < max) { velhos.push(o.name); bytesVelhos += Number((o.metadata && o.metadata.size) || 0); }
          } else if (criado) { passouDoCorte = true; }
        }
        off += r.dados.length;
        if (passouDoCorte || velhos.length >= max) break;
        await dorme(120);
      }

      const mb = b => Math.round(b / 1048576 * 10) / 10;
      const resposta = {
        ok: true, bucket: BUCKET, dias_guardados: dias, corte,
        arquivos_vistos: totalVistos,
        para_apagar: velhos.length, espaco_a_liberar_mb: mb(bytesVelhos),
        exemplos: velhos.slice(0, 5),
        gravou: false
      };

      if (!totalVistos) { resposta.ok = false; resposta.erro = VAZIO; resposta.diagnostico_listagem = { status: statusLista, trecho_da_resposta: cruPrimeira }; json(res, 200, resposta); return true; }

      if (!gravar) {
        resposta.simulacao = true;
        resposta.aviso = 'NADA foi apagado. Confira os exemplos e repita com &gravar=1.';
        resposta.diagnostico_listagem = { status: statusLista, trecho_da_resposta: cruPrimeira };
        json(res, 200, resposta);
        return true;
      }

      if (!velhos.length) { resposta.msg = 'nada mais antigo que o corte — bucket já está no prazo'; json(res, 200, resposta); return true; }

      let apagados = 0, falhas = 0, ultimoErro = null;
      for (let i = 0; i < velhos.length; i += 100) {
        const lote = velhos.slice(i, i + 100);
        const r = await apagarLoteDe(url, key, lote);   // (Codex A160) só conta o que o Supabase confirmou
        apagados += r.apagados.length; falhas += lote.length - r.apagados.length;
        if (r.erro) { ultimoErro = { status: r.status, motivo: r.erro, resposta: r.cru }; if (PARA.includes(r.status)) break; }
        await dorme(200);
      }
      resposta.gravou = true;
      if (ultimoErro) resposta.ok = false;
      resposta.apagados = apagados;
      resposta.falhas = falhas;
      if (ultimoErro) {
        resposta.erro = ultimoErro;
        if (ultimoErro.status === 401 || ultimoErro.status === 403 || (ultimoErro.status === 200 && !apagados)) {
          resposta.o_que_fazer = 'a chave em uso não tem permissão de apagar. Criar EXPEDICAO_STORAGE_KEY no Render com a service_role do projeto Expedição-Imagens (Supabase → Settings → API → service_role) e rodar de novo';
        }
      }
      json(res, 200, resposta);
      return true;
    }

    return false;   // não é rota de limpeza
  };
}

/* criarLimpeza({ base, prefixo }) — base: o módulo base da empresa (json, ehAdmin); prefixo: '/girassol-backup-offline' etc */
function criarLimpeza(o) {
  const b = (o && o.base) || {};
  if (typeof b.json !== 'function' || typeof b.ehAdmin !== 'function' || !o.prefixo) throw new Error('lib/checkout/limpeza-expedicao: falta o base (json, ehAdmin) ou o prefixo da empresa');
  return { rotasLimpeza: (ctx) => rotasLimpezaDe(b.json, b.ehAdmin, o.prefixo, ctx), podarExpedicao };
}

module.exports = { criarLimpeza, podarExpedicao };
