'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   🏷️ PROMOÇÕES DO MERCADO LIVRE — a revisão e o envio (26/12/2026; as contas e as travas: lib/ml-promocoes-margem e lib/ml-promocoes-envio).
   A peça entra em lib/checkout/noturna-empresa › rotas(), que é onde mora o acesso ao ML de cada empresa. SÓ ADMIN e só da própria tela (recusaCsrf).
     POST <prefixo>/agentes-promo-revisar?promo=…&itens=MLB1:99.9,MLB2:50      confere ao vivo. SÓ LÊ. → { ok, promocao, itens, envio: { revisao, pode, motivo, quantos } }
     POST <prefixo>/agentes-promo-revisar?promo=…&sair=MLB1,MLB2                o mesmo, pra tirar da promoção
     POST <prefixo>/agentes-promo-agora?id=…                                    como a promoção está AGORA no ML (ao abrir). SÓ LÊ. → o mesmo de GET /agentes-promo, com ao_vivo: true
     POST <prefixo>/agentes-promo-enviar?revisao=…                              ESCREVE no ML o que foi revisado (só o número da revisão: preço e anúncio não vêm da tela) → 202
     (o "Ler agora" da aba, POST <prefixo>/agentes-promo-ler, mora em lib/checkout/noturna-empresa, com as outras leituras)
     GET  <prefixo>/agentes-promo-envio?revisao=…                               o andamento → { ok, rodando, itens } | 404
   ───────────────────────────────────────────────────────────────────────────── */
const PM = require('../ml-promocoes-margem'), PE = require('../ml-promocoes-envio');

/** o: { prefixo, empresa, json, ctx (cacheDir, garantirTokenML, fetch?) } → (req, res, urlObj, { adm, quem }) → true (tratou) | false */
function criar(o) {
  const atacado = require('./rotas-atacado-envio').criar(o);   /* 27/12: o botão que preenche o atacado mínimo, da aba Margem */
  const preco = require('./rotas-preco-envio').criar(o);   /* 27/12: o botão Mudar no Mercado Livre, da aba Propostas */
  const { prefixo, empresa, json, ctx } = o, REVISAR = prefixo + '/agentes-promo-revisar', ENVIAR = prefixo + '/agentes-promo-enviar', ANDAMENTO = prefixo + '/agentes-promo-envio', AGORA = prefixo + '/agentes-promo-agora'; let revisando = false;
  const readJson = (f, pad) => { try { return JSON.parse(require('fs').readFileSync(f, 'utf8')); } catch (e) { return pad; } }, texto = (e) => String((e && e.message) || e).slice(0, 160);
  return function rota(req, res, urlObj, quem) {
    const p = urlObj.pathname, m = req.method, v = (k) => String(urlObj.searchParams.get(k) || ''), nao = (s, erro) => { json(res, s, { ok: false, erro }); return true; };
    if (preco(req, res, urlObj, quem) || atacado(req, res, urlObj, quem)) return true;
    if (!(m === 'POST' && (p === REVISAR || p === ENVIAR || p === AGORA)) && !(m === 'GET' && p === ANDAMENTO)) return false;
    if (!quem.adm) return nao(404, 'não encontrado');
    if (m === 'GET') { const a = PE.andamento(v('revisao')); if (!a) return nao(404, 'não encontrado'); json(res, 200, Object.assign({ ok: true }, a)); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, m); if (csrf) return nao(403, csrf);
    const dir = (ctx && ctx.cacheDir) || null; if (!dir || typeof ctx.garantirTokenML !== 'function') return nao(503, 'esta empresa está sem o acesso ao Mercado Livre');
    const base = { empresa, CACHE_DIR: dir, readJson, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch') };
    if (p === AGORA) {
      if (!/^[A-Z0-9-]{3,40}$/.test(v('id'))) return nao(400, 'esta promoção não está na última leitura');
      const q = Object.assign({ promo: v('id') }, base); PM.aoVivo(q).then((viva) => json(res, 200, Object.assign({ ok: true }, PE.paraTela(Object.assign({ viva }, q))))).catch((e) => json(res, 502, { ok: false, erro: texto(e) })); return true;
    }
    if (p === ENVIAR) {
      if (!/^[0-9a-f]{24}$/.test(v('revisao'))) return nao(400, 'revise de novo antes de enviar');
      const r = PE.comecar(Object.assign({ revisao: v('revisao'), quem: quem.quem }, base)); if (!r.ok) return nao(r.status, r.erro);
      json(res, 202, { ok: true, envio: r.envio }); return true;
    }
    const sair = urlObj.searchParams.has('sair'), ids = v('sair').split(','), itens = sair ? (ids.length <= PM.MAX_REVISAR && ids.every((x) => /^MLB\d{5,15}$/.test(x)) && new Set(ids).size === ids.length ? ids : null) : PM.lerPedido(v('itens'));
    if (!/^[A-Z0-9-]{3,40}$/.test(v('promo')) || !itens) return nao(400, 'marque de 1 a ' + PM.MAX_REVISAR + ' anúncios' + (sair ? '' : ', cada um com o preço'));
    if (revisando) return nao(409, 'já tem uma revisão em andamento: espere ela acabar');
    revisando = true;
    (sair ? PM.revisarSaida : PM.revisar)(Object.assign({ promo: v('promo'), itens }, base))
      .then((r) => json(res, 200, Object.assign({ ok: true, sair }, r, { envio: PE.guardar({ empresa, CACHE_DIR: dir, acao: sair ? 'sair' : 'entrar', r }) })))
      .catch((e) => json(res, 502, { ok: false, erro: 'não deu pra conferir no Mercado Livre agora (' + texto(e) + ')' })).finally(() => { revisando = false; });
    return true;
  };
}
module.exports = { criar };
