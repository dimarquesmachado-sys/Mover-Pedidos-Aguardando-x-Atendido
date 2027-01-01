'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-galpao-medida-peca.js — A EQUIPE MEDE A PEÇA SOLTA COMO ELA ESTÁ GUARDADA (01/01/2027)

   O dono: "Se precisar, manda medir novamente. Coloca na rotina de tarefas dos funcionários." As regras e o arquivo: lib/galpao-medida-peca (vale
   só no WMS; nada vai pro Bling).

     POST <prefixo>/galpao-medida-peca  { sku, id?, n, medida: { l, a, p }, contra?, confirmo?, empresa? }
       → { ok, sku, n, medida, igual? } | 409 { ok: false, erro, confirmar: [frases] } (a tela pergunta, e manda de novo com `confirmo: true`)
         | 400/401/403/405/500 { ok: false, erro }
       Qualquer pessoa logada. `empresa` = o produto é da empresa que divide o galpão: grava no registro DELA.
   ═══════════════════════════════════════════════════════════════════════════════ */
const GMP = require('../galpao-medida-peca');

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('rotas-galpao-medida-peca: falta ' + n);
  const { prefixo, json, readBody, validarSessao, CACHE_DIR } = o;
  const agora = o.agora || (() => Date.now()), ROTA = prefixo + '/galpao-medida-peca', EU = o.empresa || null;
  return async function rotasGalpaoMedidaPeca(req, res, urlObj, method) {
    if (!urlObj || urlObj.pathname !== ROTA) return false;
    const nao = (st, erro) => { json(res, st, { ok: false, erro }); return true; };
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) return nao(401, 'precisa estar logado pra informar a medida da peça');
    if (method !== 'POST') return nao(405, 'a medida da peça: só POST');
    const csrf = require('../http/acao-segura').recusaCsrf(req, method);
    if (csrf) return nao(403, csrf);
    let body;
    try { body = (await readBody(req)) || {}; } catch (e) { return nao(400, 'corpo inválido (a medida da peça)'); }
    if (typeof body !== 'object' || Array.isArray(body)) body = {};
    const quem = String((sess && sess.nome) || sess || ''), dados = { id: body.id, n: body.n, medida: body.medida, contra: body.contra, confirmo: body.confirmo === true };
    const dona = body.empresa == null || body.empresa === '' ? null : String(body.empresa);
    let r;
    if (dona && dona !== EU) {
      let viz = null;
      try { viz = EU ? require('./galpao-vizinha').de(EU) : null; } catch (e) { viz = null; }
      if (!viz || viz.id !== dona || !viz.catalogo || typeof viz.catalogo.definirMedidaPeca !== 'function') return nao(409, 'esse produto é de outra empresa, e ela não divide o galpão com esta — nada foi gravado');
      r = viz.catalogo.definirMedidaPeca(body.sku, dados, quem, agora());
    } else r = GMP.definir(CACHE_DIR, body.sku, dados, quem, agora());
    if (!r.ok) { json(res, r.st || 400, Object.assign({ ok: false, erro: r.erro }, r.confirmar ? { confirmar: r.confirmar } : {})); return true; }
    console.log('[WMS] ' + quem + ' mediu a peça solta ' + r.sku + ': ' + GMP.texto(r));
    json(res, 200, r);
    return true;
  };
}

module.exports = { criar };
