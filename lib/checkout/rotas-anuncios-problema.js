'use strict';
/* ⚠️ POST <prefixo>/agentes-anuncios?qual=barrados|perdendo — quais anúncios do ML estão com problema, com o motivo (26/12/2026; a leitura: lib/ml-anuncios-problema).
   SÓ LÊ no Mercado Livre; só admin e só da própria tela (gasta chamadas). Entra em lib/checkout/noturna-empresa › rotas(), onde mora o acesso ao ML de cada empresa. */
const AP = require('../ml-anuncios-problema');

/** o: { prefixo, json, ctx (cacheDir, garantirTokenML, fetch?) } → (req, res, urlObj, adm) → true (tratou) | false */
function criar(o) {
  const { prefixo, json, ctx } = o;
  return function rota(req, res, urlObj, adm) {
    if (req.method !== 'POST' || urlObj.pathname !== prefixo + '/agentes-anuncios') return false;
    const nao = (s, erro) => { json(res, s, { ok: false, erro }); return true; }, qual = String(urlObj.searchParams.get('qual') || '');
    if (!adm) return nao(404, 'não encontrado');
    const csrf = require('../http/acao-segura').recusaCsrf(req, 'POST'); if (csrf) return nao(403, csrf);
    if (!Object.prototype.hasOwnProperty.call(AP.FILTRO, qual)) return nao(400, 'lista desconhecida');
    const dir = (ctx && ctx.cacheDir) || null; if (!dir || typeof ctx.garantirTokenML !== 'function') return nao(503, 'esta empresa está sem o acesso ao Mercado Livre');
    AP.recentes({ qual, CACHE_DIR: dir, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') }).then((r) => json(res, 200, Object.assign({ ok: true }, r)))
      .catch((e) => json(res, 502, { ok: false, erro: String((e && e.message) || e).slice(0, 160) }));
    return true;
  };
}
module.exports = { criar };
