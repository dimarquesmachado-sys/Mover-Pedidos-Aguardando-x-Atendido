'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   🏷️ O ATACADO MÍNIMO NO MERCADO LIVRE — o botão da aba Margem que preenche o recomendado (27/12/2026; as travas: lib/ml-atacado-envio).
   Entra em lib/checkout/rotas-promocoes-envio, que é onde mora o acesso ao ML de cada empresa. SÓ ADMIN e só da própria tela (recusaCsrf).
     POST <prefixo>/agentes-atacado-preencher?anuncio=MLB…&faixas=2:4.35,5:8.07   ESCREVE no ML; as faixas da tela só conferem com as da leitura → 202 { ok, envio } | 400 | 403 | 409
     GET  <prefixo>/agentes-atacado-envio?envio=…                                 o andamento → { ok, rodando, anuncio, resultado, motivo } | 404
   ───────────────────────────────────────────────────────────────────────────── */
const E = require('../ml-atacado-envio');

/** o: { prefixo, empresa, json, ctx (cacheDir, garantirTokenML, fetch?, agora?) } → (req, res, urlObj, { adm, quem }) → true (tratou) | false */
function criar(o) {
  const { prefixo, empresa, json, ctx } = o, PREENCHER = prefixo + '/agentes-atacado-preencher', ANDAMENTO = prefixo + '/agentes-atacado-envio';
  return function rota(req, res, urlObj, quem) {
    const p = urlObj.pathname, m = req.method, v = (k) => String(urlObj.searchParams.get(k) || ''), nao = (s, erro) => { json(res, s, { ok: false, erro }); return true; };
    if (!(m === 'POST' && p === PREENCHER) && !(m === 'GET' && p === ANDAMENTO)) return false;
    if (!quem.adm) return nao(404, 'não encontrado');
    if (m === 'GET') { const a = E.andamento(v('envio')); if (!a) return nao(404, 'não encontrado'); json(res, 200, Object.assign({ ok: true }, a)); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, m); if (csrf) return nao(403, csrf);
    if (!ctx || !ctx.cacheDir || typeof ctx.garantirTokenML !== 'function') return nao(503, 'esta empresa está sem o acesso ao Mercado Livre');
    if (!/^MLB\d{5,15}$/.test(v('anuncio')) || !/^\d{1,5}:\d{1,2}(\.\d{1,2})?(,\d{1,5}:\d{1,2}(\.\d{1,2})?){0,4}$/.test(v('faixas'))) return nao(400, 'o recomendado deste anúncio mudou: atualize a página');
    const r = E.comecar({ empresa, CACHE_DIR: ctx.cacheDir, agora: ctx.agora, anuncio: v('anuncio'), faixas: v('faixas'), quem: quem.quem, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') });
    if (!r.ok) return nao(r.status, r.erro); json(res, 202, { ok: true, envio: r.envio }); return true;
  };
}
module.exports = { criar };
