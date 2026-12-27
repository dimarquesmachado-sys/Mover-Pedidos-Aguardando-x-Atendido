'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   💲 O PREÇO DO ANÚNCIO NO MERCADO LIVRE — o botão Mudar no Mercado Livre da aba Propostas (27/12/2026; as travas: lib/ml-preco-envio).
   Entra em lib/checkout/rotas-promocoes-envio, que é onde mora o acesso ao ML de cada empresa. SÓ ADMIN e só da própria tela (recusaCsrf).
     POST <prefixo>/agentes-preco-mudar?chave=…&de=…&preco=…   ESCREVE no ML o preço que o dono aceitou NA PROPOSTA guardada (o da tela só confere) → 202 { ok, envio } | 400 | 403 | 409
     GET  <prefixo>/agentes-preco-envio?envio=…                o andamento → { ok, rodando, resultado, motivo[, simulacao, quando acabou] } | 404
   ───────────────────────────────────────────────────────────────────────────── */
const E = require('../ml-preco-envio');

/** o: { prefixo, empresa, json, ctx (cacheDir, garantirTokenML, fetch?, agora?) } → (req, res, urlObj, { adm, quem }) → true (tratou) | false */
function criar(o) {
  const { prefixo, empresa, json, ctx } = o, MUDAR = prefixo + '/agentes-preco-mudar', ANDAMENTO = prefixo + '/agentes-preco-envio';
  const readJson = (f, pad) => { try { return JSON.parse(require('fs').readFileSync(f, 'utf8')); } catch (e) { return pad; } };
  return function rota(req, res, urlObj, quem) {
    const p = urlObj.pathname, m = req.method, v = (k) => String(urlObj.searchParams.get(k) || ''), nao = (s, erro) => { json(res, s, { ok: false, erro }); return true; };
    if (!(m === 'POST' && p === MUDAR) && !(m === 'GET' && p === ANDAMENTO)) return false;
    if (!quem.adm) return nao(404, 'não encontrado');
    const dir = (ctx && ctx.cacheDir) || null, base = { empresa, CACHE_DIR: dir, readJson, agora: ctx && ctx.agora };
    if (m === 'GET') { const a = E.andamento(v('envio')); if (!a) return nao(404, 'não encontrado'); json(res, 200, Object.assign({ ok: true }, a, a.rodando ? {} : { simulacao: require('../vendedor-simulacao').paraTela(base) })); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, m); if (csrf) return nao(403, csrf);
    if (!dir || typeof ctx.garantirTokenML !== 'function') return nao(503, 'esta empresa está sem o acesso ao Mercado Livre');
    const preco = (k) => (/^\d{1,6}(\.\d{1,2})?$/.test(v(k)) ? Number(v(k)) : null); if (!v('chave') || !preco('de') || !preco('preco')) return nao(400, 'esta proposta mudou: atualize a página');
    const r = E.comecar(Object.assign({ chave: v('chave'), de: preco('de'), preco: preco('preco'), quem: quem.quem, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') }, base));
    if (!r.ok) return nao(r.status, r.erro); json(res, 202, { ok: true, envio: r.envio }); return true;
  };
}
module.exports = { criar };
