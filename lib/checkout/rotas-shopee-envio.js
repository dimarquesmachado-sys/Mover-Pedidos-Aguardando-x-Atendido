'use strict';
/* lib/checkout/rotas-shopee-envio.js — GET <prefixo>/shopee-envio (28/12/2026; só o admin: o estoquista recebe 404): o que travou no envio da Shopee desta
   empresa (lib/checkout/shopee-envio). A faixa na tela é lib/checkout/painel/painel-shopee-envio.js, no checkout e no dashboard.
     → { ok, empresa, usa: false }                          a empresa não está no serviço da Shopee: nada na tela
     → { ok, empresa, usa: true, em, nivel: 'grave' | 'alerta' | 'nao_sei' | 'ok', avisos: [{ tipo, texto, pedidos, ids }], ultimo_completo, pendentes }
   POST <prefixo>/shopee-envio { ids: [...] } — o OK: os avisos que ESTA tela mostrou saem do aviso DE QUEM deu, nas duas telas. O pedido novo, o motivo
     novo e, nos avisos da loja inteira, o dia seguinte trazem de volta. Fica em <pasta da empresa>/shopee-envio-ok.json (as mesmas funções do OK da
     Expedição). → a mesma resposta do GET. Nenhum dado de comprador, nenhuma chave. */
const E = require('./shopee-envio');
const { lerOks, gravarOk, doAdmin } = require('./rotas-expedicao-saida');
const ARQ = 'shopee-envio-ok.json';

function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-shopee-envio: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o, ROTA = PREFIXO + '/shopee-envio', agora = o.agora || (() => Date.now()), ler = o.ler || (() => E.daEmpresa(EMPRESA, { agora: agora() }));
  async function resposta(D, quem) {
    const v = await ler(); let vistos = new Set();
    if (!v.usa) return { ok: true, empresa: EMPRESA, usa: false };
    try { vistos = new Set(Object.keys(doAdmin(lerOks(D.CACHE_DIR, ARQ), quem))); } catch (e) { console.error('[shopee-envio] ' + EMPRESA + ': não li os OK (o aviso aparece inteiro): ' + String((e && e.message) || e).slice(0, 120)); }
    return Object.assign({ ok: true, empresa: EMPRESA }, E.semVistos(v, vistos));
  }
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie);
    const admin = !!(s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)), quem = admin ? String(s) : '(chave)';
    if (!((process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || admin)) { json(res, 404, { error: 'not found' }); return true; }
    if (method !== 'GET' && method !== 'POST') { json(res, 405, { ok: false, erro: 'só GET e POST' }); return true; }
    try {
      if (method === 'POST') {
        const csrf = require('../http/acao-segura').recusaCsrf(req, 'POST'); if (csrf) { json(res, 403, { ok: false, empresa: EMPRESA, erro: csrf }); return true; }
        let b = null; try { b = await D.readBody(req); if (typeof b === 'string') b = JSON.parse(b || '{}'); } catch (e) { b = null; }
        const v = await ler(), existem = new Set((v.avisos || []).flatMap((a) => a.ids));   // só o que está no aviso de agora: nada de texto solto no arquivo
        const ids = [...new Set((b && Array.isArray(b.ids) ? b.ids : []).map(String))].filter((id) => existem.has(id));
        if (!ids.length) { json(res, 400, { ok: false, empresa: EMPRESA, erro: 'nenhum aviso pra dar OK' }); return true; }
        gravarOk(D.CACHE_DIR, quem, ids, agora(), ARQ);
      }
      json(res, 200, await resposta(D, quem));
    } catch (e) { console.error('[shopee-envio] ' + EMPRESA + ': ' + String((e && e.message) || e).slice(0, 160)); json(res, 500, { ok: false, empresa: EMPRESA, erro: method === 'POST' ? 'não consegui gravar o OK' : 'não consegui ver o envio da Shopee' }); }
    return true;
  };
}
module.exports = { criar, ARQ };
