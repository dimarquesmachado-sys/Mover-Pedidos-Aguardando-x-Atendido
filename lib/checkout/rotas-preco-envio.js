'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   💲 O PREÇO DO ANÚNCIO NO MERCADO LIVRE — o botão Mudar no Mercado Livre da aba Propostas (27/12/2026; as travas: lib/ml-preco-envio).
   Entra em lib/checkout/rotas-promocoes-envio, que é onde mora o acesso ao ML de cada empresa. SÓ ADMIN e só da própria tela (recusaCsrf).
     POST <prefixo>/agentes-preco-mudar?chave=…&de=…&preco=…   ESCREVE no ML o preço que o dono aceitou NA PROPOSTA guardada (o da tela só confere) → 202 { ok, envio } | 400 | 403 | 409
     POST <prefixo>/agentes-condicoes-mudar?anuncio=…&de=…&preco=…&sobra=…   ESCREVE no ML o preço que ele escolheu no quadro Condições de venda (01/01/2027; `sobra`: o lucro que ele viu) → igual
     POST <prefixo>/agentes-preco-voltar?envio=…               ESCREVE no ML o preço que o anúncio tinha antes daquela mudança, se ela é a última → igual
     POST <prefixo>/agentes-promo-proposta?chave=…&de=…&acao=entrar|sair[&preco=…]   ESCREVE no ML: entra na promoção da proposta, ou sai dela (28/12; lib/ml-promocoes-proposta) → igual
     POST <prefixo>/agentes-atacado-proposta?chave=…&de=…      ESCREVE no ML: o atacado mínimo da proposta (28/12; lib/ml-atacado-envio) → igual
     POST <prefixo>/agentes-atacado-voltar?envio=…             ESCREVE no ML: o atacado como era antes daquela mudança, se ela é a última (02/01/2027) → igual
     GET  <prefixo>/agentes-preco-envio?envio=…                o andamento → { ok, rodando, resultado, motivo[, simulacao, quando acabou] } | 404
   ───────────────────────────────────────────────────────────────────────────── */
const E = require('../ml-preco-envio'), PP = require('../ml-promocoes-proposta'), AT = require('../ml-atacado-envio');

/** o: { prefixo, empresa, json, ctx (cacheDir, garantirTokenML, fetch?, agora?, dorme?, pausaMs?) } → (req, res, urlObj, { adm, quem }) → true (tratou) | false */
function criar(o) {
  const { prefixo, empresa, json, ctx } = o, MUDAR = prefixo + '/agentes-preco-mudar', VOLTAR = prefixo + '/agentes-preco-voltar', QUADRO = prefixo + '/agentes-condicoes-mudar', PROMO = prefixo + '/agentes-promo-proposta', ATACADO = prefixo + '/agentes-atacado-proposta', ATACADO_VOLTAR = prefixo + '/agentes-atacado-voltar', ANDAMENTO = prefixo + '/agentes-preco-envio';
  const readJson = (f, pad) => { try { return JSON.parse(require('fs').readFileSync(f, 'utf8')); } catch (e) { return pad; } };
  return function rota(req, res, urlObj, quem) {
    const p = urlObj.pathname, m = req.method, v = (k) => String(urlObj.searchParams.get(k) || ''), nao = (s, erro) => { json(res, s, { ok: false, erro }); return true; };
    if (!(m === 'POST' && [MUDAR, VOLTAR, QUADRO, PROMO, ATACADO, ATACADO_VOLTAR].includes(p)) && !(m === 'GET' && p === ANDAMENTO)) return false;
    if (!quem.adm) return nao(404, 'não encontrado');
    const dir = (ctx && ctx.cacheDir) || null, base = { empresa, CACHE_DIR: dir, readJson, agora: ctx && ctx.agora };
    if (m === 'GET') { const a = E.andamento(v('envio')) || PP.andamento(v('envio')) || AT.andamento(v('envio')); if (!a) return nao(404, 'não encontrado'); json(res, 200, Object.assign({ ok: true }, a, a.rodando ? {} : { simulacao: require('../vendedor-simulacao').paraTela(base) })); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, m); if (csrf) return nao(403, csrf);
    if (!dir || typeof ctx.garantirTokenML !== 'function') return nao(503, 'esta empresa está sem o acesso ao Mercado Livre');
    const com = (x) => Object.assign(x, { quem: quem.quem, garantirTokenML: ctx.garantirTokenML, fetch: ctx.fetch || require('node-fetch'), dorme: ctx.dorme, pausaMs: ctx.pausaMs }, base), responde = (r) => { if (!r.ok) return nao(r.status, r.erro); json(res, 202, { ok: true, envio: r.envio }); return true; };
    if (p === VOLTAR) return responde(E.comecarVolta(com({ envio: v('envio') })));
    if (p === ATACADO_VOLTAR) return responde(AT.comecarVolta(com({ envio: v('envio') })));
    const preco = (k) => (/^\d{1,6}(\.\d{1,2})?$/.test(v(k)) ? Number(v(k)) : null);
    if (p === QUADRO) return responde(E.comecarDoQuadro(com({ anuncio: v('anuncio'), de: preco('de'), preco: preco('preco'), sobra: /^-?\d{1,6}(\.\d{1,2})?$/.test(v('sobra')) ? Number(v('sobra')) : null })));
    if (p === PROMO) { const acao = v('acao'); return !v('chave') || !preco('de') || !['entrar', 'sair'].includes(acao) || (acao === 'entrar' && !preco('preco')) ? nao(400, 'esta proposta mudou: atualize a página') : responde(PP.comecar(com({ chave: v('chave'), de: preco('de'), acao, preco: preco('preco') }))); }
    if (p === ATACADO) return !v('chave') || !preco('de') ? nao(400, 'esta proposta mudou: atualize a página') : responde(AT.comecarDaProposta(com({ chave: v('chave'), de: preco('de') })));
    if (!v('chave') || !preco('de') || !preco('preco')) return nao(400, 'esta proposta mudou: atualize a página');
    return responde(E.comecar(com({ chave: v('chave'), de: preco('de'), preco: preco('preco') })));
  };
}
module.exports = { criar };
