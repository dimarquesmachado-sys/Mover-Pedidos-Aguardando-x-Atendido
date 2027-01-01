'use strict';
/* 💲 POST <prefixo>/agentes-condicoes?anuncio=MLB…[&valor=164.00] — as condições de venda de um anúncio do Mercado Livre, com o lucro em cada preço (01/01/2027; a leitura: lib/ml-condicoes-venda).
   SÓ LÊ no Mercado Livre; só admin e só da própria tela (gasta chamadas). Entra em lib/checkout/noturna-empresa › rotas(), onde mora o acesso ao ML de cada empresa. */
const fs = require('fs'), CV = require('../ml-condicoes-venda');

/** o: { prefixo, empresa, json, ctx (cacheDir, garantirTokenML, fetch?, agora?, dorme?, pausaMs?) } → (req, res, urlObj, adm) → true (tratou) | false */
function criar(o) {
  const { prefixo, empresa, json, ctx } = o, readJson = (a, pad) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return pad; } };
  return function rota(req, res, urlObj, adm) {
    if (req.method !== 'POST' || urlObj.pathname !== prefixo + '/agentes-condicoes') return false;
    const nao = (s, erro) => { json(res, s, { ok: false, erro }); return true; }, v = urlObj.searchParams.get('valor');
    if (!adm) return nao(404, 'não encontrado');
    const csrf = require('../http/acao-segura').recusaCsrf(req, 'POST'); if (csrf) return nao(403, csrf);
    if (v != null && !/^\d{1,6}(\.\d{1,2})?$/.test(v)) return nao(400, 'escreva um preço, por exemplo 279,90');
    const dir = (ctx && ctx.cacheDir) || null; if (!dir || typeof ctx.garantirTokenML !== 'function') return nao(503, 'esta empresa está sem o acesso ao Mercado Livre');
    CV.ler({ empresa, CACHE_DIR: dir, readJson, anuncio: String(urlObj.searchParams.get('anuncio') || ''), valor: v == null ? null : Number(v), garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch'), agora: ctx.agora, dorme: ctx.dorme, pausaMs: ctx.pausaMs })
      .then((r) => json(res, 200, Object.assign({ ok: true }, r)), (e) => { if (!e.status) console.error('[' + empresa + ' condições de venda]', e && e.message); json(res, e.status || 502, { ok: false, erro: e.status ? e.message : 'não consegui montar agora' }); });
    return true;
  };
}
module.exports = { criar };
