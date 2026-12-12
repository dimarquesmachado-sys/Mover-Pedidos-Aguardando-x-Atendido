/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   11/12 — A OCUPAÇÃO DE CADA PRÉDIO NO 🗺️ MAPA DO 📍 MAPEAMENTO (roda no NAVEGADOR — a tela injeta este arquivo — e no Node, nos
   testes). O dono: "Hj o nosso wms mostra verde onde tem local com carga… pra depois o funcionário saber onde tem espaço"; "É mais
   difícil ter posições livres… usar cores pra dar a entender se está mais vazio o prédio, se na metade, ou se cheio… como se fosse
   um copo de água pela metade"; "funcionário não marca se tá cheio ou não. Isso quem fará é o WMS"; e, vendo as duas: "dá para usar
   as duas versões e deixar lá para escolher… aquela parte de defeito a gente muda, faz uma outra cor, de repente branco".
   · a OCUPAÇÃO = as posições do prédio (as da planta) com estoque contado ÷ as posições dele. Depois, com as medidas das posições,
     passa a ser por volume.
   · 🥛 COPO D'ÁGUA (o padrão): o verde sobe do pé do prédio até a ocupação (--ocup); vazio, sem verde.
   · 🎨 CORES: verde = bastante espaço (até 30%), amarelo = metade (até 60%), laranja = quase cheio, vermelho = cheio (90% ou mais).
     Nas cores a área de defeito fica BRANCA (o vermelho é "cheio") e o prédio tocado / onde está o produto fica com o contorno AZUL
     (o amarelo é "metade"). A escolha fica lembrada no aparelho. (12/12, o dono: "Tanto copo d agua qto cores, deixa o defeito em
     branco") no copo também: a área de defeito branca, sem a água — e a legenda dos dois diz.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';

  var MODOS = ['copo', 'cores'];
  var GUARDA = 'galpao_mapa_ocupacao';
  var NOMES = ['vazio', 'bastante espaço', 'metade', 'quase cheio', 'cheio'];

  /* a faixa da cor: 0 vazio · 1 até 30% · 2 até 60% · 3 abaixo de 90% · 4 de 90% pra cima */
  function faixa(pct) { return !(pct > 0) ? 0 : pct <= 30 ? 1 : pct <= 60 ? 2 : pct < 90 ? 3 : 4; }
  /* prédio + o índice do estoque contado ({ porEnd }) + as posições dele (inventario-galpao › posicoesDe: a do nível em chapa é uma
     só) → { com, total, pct (0–100, inteiro), faixa } | null — sem o índice (o estoque contado ainda não chegou, ou não carregou),
     NÃO SE SABE (Codex #1254: "0 posições com estoque" seria espaço que ninguém conferiu) */
  function ocupacao(p, indice, posicoesDe) {
    if (!indice || !indice.porEnd) return null;
    var l = p ? posicoesDe(p) : [], porEnd = indice.porEnd, com = 0;
    l.forEach(function (c) { if (porEnd[c]) com++; });   /* (o índice só tem a posição com quantidade — inventario-galpao › indexar) */
    var pct = l.length ? Math.round((com / l.length) * 100) : 0;
    if (com && !pct) pct = 1;   /* (uma posição num prédio enorme não some: aparece um fio) */
    return { com: com, total: l.length, pct: pct, faixa: faixa(pct) };
  }
  /* pinta UM botão de prédio (da planta, do ☰ Mapa ou dos acrescentados): a altura da água e a faixa; o título diz quantas — e
     (12/12, `peso`: inventario-galpao › pesoDoPredio) o ⚖️ peso do prédio, quando se sabe */
  function pintar(b, p, indice, posicoesDe, peso) {
    if (!b) return null;
    var o = ocupacao(p || null, indice, posicoesDe), base = String(b.title || '').replace(/(^| — )📦 .*$/, '');   /* (o ⚖️ vem depois do 📦: sai junto) */
    if (o && !p) o = { com: 0, total: 0, pct: 0, faixa: 0 };
    if (b.style && typeof b.style.setProperty === 'function') b.style.setProperty('--ocup', o ? o.pct + '%' : '');   /* (não se sabe: sem a água) */
    for (var f = 0; f <= 4; f++) b.classList.toggle('oc' + f, !!o && f === o.faixa);
    b.title = o && p && o.total ? (base ? base + ' — ' : '') + '📦 ' + o.com + ' de ' + o.total + (o.total === 1 ? ' posição' : ' posições') + ' com estoque (' + o.pct + '% · ' + NOMES[o.faixa] + ')' : base;
    var pk = typeof peso === 'function' ? peso(p, indice) : '';   /* (sem o índice ou sem o prédio, pesoDoPredio não diz nada) */
    if (pk) b.title += (b.title ? ' — ' : '') + '⚖️ ' + pk;
    return o;
  }
  function lerModo(v) { return MODOS.indexOf(v) >= 0 ? v : 'copo'; }
  function legenda(modo) {
    var q = function (cls, txt) { return '<span><i class="oc-am ' + cls + '" aria-hidden="true"></i>' + txt + '</span>'; };
    return lerModo(modo) === 'cores'
      ? q('oc1', 'bastante espaço') + q('oc2', 'metade') + q('oc3', 'quase cheio') + q('oc4', 'cheio') + q('oc0', 'vazio') + q('oc-def', 'defeito')
      : q('oc-c25', '¼') + q('oc-c50', 'metade') + q('oc-c80', 'quase cheio') + q('oc-c100', 'cheio') + q('oc0', 'vazio') + q('oc-def', 'defeito');
  }
  /* o armazenamento do navegador (sem ele — aba anônima, bloqueado —, a escolha vale só enquanto a tela está aberta) */
  function armazem() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
  /* o modo na tela: a classe no quadro da planta (e no ☰ Mapa e nos acrescentados), os botões apertados, a legenda; `guardar`: o
     toque do botão — fica lembrado no aparelho */
  function aplicar(doc, modo, guardar) {
    var m = lerModo(modo);
    ['planta', 'mapa', 'plantaNovos'].forEach(function (id) { var e = doc.getElementById(id); if (e) e.classList.toggle('ocup-cores', m === 'cores'); });
    MODOS.forEach(function (x) { var b = doc.getElementById('ocup-' + x); if (b) b.setAttribute('aria-pressed', String(x === m)); });
    var lg = doc.getElementById('ocupLegenda');
    if (lg) lg.innerHTML = legenda(m);
    if (guardar) { try { var a = armazem(); if (a) a.setItem(GUARDA, m); } catch (e) { /* sem armazenamento: vale só agora */ } }
    return m;
  }
  function lembrado() { try { var a = armazem(); return lerModo(a && a.getItem(GUARDA)); } catch (e) { return 'copo'; } }

  var api = { faixa: faixa, ocupacao: ocupacao, pintar: pintar, lerModo: lerModo, legenda: legenda, aplicar: aplicar, lembrado: lembrado, MODOS: MODOS, GUARDA: GUARDA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.OcupacaoMapa = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
