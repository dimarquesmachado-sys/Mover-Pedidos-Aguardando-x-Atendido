'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-produto-peso-medida.js — O ESTOQUISTA INFORMA O PESO E A MEDIDA DO PRODUTO SEM ELES NO BLING (24/12/2026)

   O dono: "obrigatório, se tiver sem peso e sem medidas, pede pro estoquista fazer isso". As regras e o arquivo: lib/produto-peso-medida.

     POST <prefixo>/produto-peso-medida  { sku, id?, kg?, medida?: { l, a, p }, bling?: { kg?, medida? }, confirmo?, empresa? }
       → { ok, sku, kg?, medida?, igual? } | 409 { ok: false, erro, confirmar: [frases] } (o valor é estranho: a tela pergunta, e
         manda de novo com `confirmo: true`) | 400/401/403/405/500 { ok: false, erro }
       Qualquer pessoa logada. `bling` = o que o Bling já tem (a busca mandou, `pm_bling`): só entra na conferência, não é gravado. `empresa` = o produto é da empresa que divide o galpão: grava no registro DELA.
   ═══════════════════════════════════════════════════════════════════════════════ */
const PPM = require('../produto-peso-medida');

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('rotas-produto-peso-medida: falta ' + n);
  const { prefixo, json, readBody, validarSessao, CACHE_DIR } = o;
  const agora = o.agora || (() => Date.now()), ROTA = prefixo + '/produto-peso-medida', EU = o.empresa || null;
  return async function rotasProdutoPesoMedida(req, res, urlObj, method) {
    if (!urlObj || urlObj.pathname !== ROTA) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado pra informar o peso e a medida do produto' }); return true; }
    if (method !== 'POST') { json(res, 405, { ok: false, erro: 'o peso e a medida do produto: só POST' }); return true; }
    const csrf = require('../http/acao-segura').recusaCsrf(req, method);
    if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
    let body;
    try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido (o peso e a medida do produto)' }); return true; }
    if (typeof body !== 'object' || Array.isArray(body)) body = {};
    const quem = String((sess && sess.nome) || sess || ''), dados = { id: body.id, kg: body.kg, medida: body.medida, bling: body.bling, confirmo: body.confirmo === true };
    const dona = body.empresa == null || body.empresa === '' ? null : String(body.empresa);
    let r;
    if (dona && dona !== EU) {
      let viz = null;
      try { viz = EU ? require('./galpao-vizinha').de(EU) : null; } catch (e) { viz = null; }
      if (!viz || viz.id !== dona || !viz.catalogo || typeof viz.catalogo.definirPesoMedida !== 'function') { json(res, 409, { ok: false, erro: 'esse produto é de outra empresa, e ela não divide o galpão com esta — nada foi gravado' }); return true; }
      r = viz.catalogo.definirPesoMedida(body.sku, dados, quem, agora());
    } else r = PPM.definir(CACHE_DIR, body.sku, dados, quem, agora());
    if (!r.ok) { json(res, r.st || 400, Object.assign({ ok: false, erro: r.erro }, r.confirmar ? { confirmar: r.confirmar } : {})); return true; }
    json(res, 200, r);
    return true;
  };
}

module.exports = { criar };
