'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   🏷️ O ATACADO MÍNIMO NO MERCADO LIVRE — o botão da aba Margem que deixa o atacado só onde compensa (27/12/2026; as travas: lib/ml-atacado-envio).
   Entra em lib/checkout/rotas-promocoes-envio, que é onde mora o acesso ao ML de cada empresa. SÓ ADMIN e só da própria tela (recusaCsrf).
     POST <prefixo>/agentes-atacado-preencher?anuncio=MLB…&faixas=minimo|2:4.35,5:8.07   ESCREVE no ML; o plano da tela só confere com o da regra (lib/ml-atacado-regra) → 202 { ok, envio } | 400 | 403 | 409
     POST <prefixo>/agentes-atacado-minima?pct=10                                 guarda a margem mínima do atacado e refaz as propostas; não vai ao ML → 200 { ok, pct, refeitas } | 400
     GET  <prefixo>/agentes-atacado-envio?envio=…                                 o andamento → { ok, rodando, anuncio, resultado, motivo } | 404
   ───────────────────────────────────────────────────────────────────────────── */
const E = require('../ml-atacado-envio'), REGRA = require('../ml-atacado-regra');

/** o: { prefixo, empresa, json, ctx (cacheDir, garantirTokenML, fetch?, agora?) } → (req, res, urlObj, { adm, quem }) → true (tratou) | false */
function criar(o) {
  const { prefixo, empresa, json, ctx } = o, PREENCHER = prefixo + '/agentes-atacado-preencher', ANDAMENTO = prefixo + '/agentes-atacado-envio', MINIMA = prefixo + '/agentes-atacado-minima';
  return function rota(req, res, urlObj, quem) {
    const p = urlObj.pathname, m = req.method, v = (k) => String(urlObj.searchParams.get(k) || ''), nao = (s, erro) => { json(res, s, { ok: false, erro }); return true; };
    if (!(m === 'POST' && [PREENCHER, MINIMA].includes(p)) && !(m === 'GET' && p === ANDAMENTO)) return false;
    if (!quem.adm) return nao(404, 'não encontrado');
    if (m === 'GET') { const a = E.andamento(v('envio')); if (!a) return nao(404, 'não encontrado'); json(res, 200, Object.assign({ ok: true }, a)); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, m); if (csrf) return nao(403, csrf);
    if (p === MINIMA) {
      if (!ctx || !ctx.cacheDir) return nao(503, 'esta empresa está sem a pasta dela'); const pct = /^\d{1,2}(\.\d{1,2})?$/.test(v('pct')) ? Number(v('pct')) : null; if (pct == null || pct > 90) return nao(400, 'escreva a porcentagem do atacado, de 0 a 90');
      try { REGRA.gravarMinima(ctx.cacheDir, { pct, quem: quem.quem, agora: ctx.agora }); } catch (e) { return nao(500, 'não gravei: ' + String((e && e.message) || e).slice(0, 160)); }
      /* as propostas são da mínima velha: pensa de novo. Se não der, ficam as de antes, sem botão (o plano delas já não é o de agora) */
      const V = require('../vendedor-simulacao'), readJson = (f, pad) => { try { return JSON.parse(require('fs').readFileSync(f, 'utf8')); } catch (e) { return pad; } }; let refeitas = false;
      if (V.autorizada(empresa)) try { V.rodar({ empresa, CACHE_DIR: ctx.cacheDir, readJson, agora: ctx.agora }); refeitas = true; } catch (e) { console.error('[atacado, mínima] as propostas não foram refeitas:', e && e.message); }
      json(res, 200, { ok: true, pct, refeitas }); return true;
    }
    if (!ctx || !ctx.cacheDir || typeof ctx.garantirTokenML !== 'function') return nao(503, 'esta empresa está sem o acesso ao Mercado Livre');
    if (!/^MLB\d{5,15}$/.test(v('anuncio')) || !REGRA.CODIGO.test(v('faixas'))) return nao(400, 'o atacado deste anúncio mudou: atualize a página');
    const r = E.comecar({ empresa, CACHE_DIR: ctx.cacheDir, agora: ctx.agora, anuncio: v('anuncio'), faixas: v('faixas'), quem: quem.quem, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') });
    if (!r.ok) return nao(r.status, r.erro); json(res, 202, { ok: true, envio: r.envio }); return true;
  };
}
module.exports = { criar };
