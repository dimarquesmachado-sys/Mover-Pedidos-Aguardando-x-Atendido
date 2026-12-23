/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   11/12 — A OCUPAÇÃO DE CADA PRÉDIO NO 🗺️ MAPA DO 📍 MAPEAMENTO (roda no NAVEGADOR — a tela injeta este arquivo — e no Node, nos
   testes). O dono: "Hj o nosso wms mostra verde onde tem local com carga… pra depois o funcionário saber onde tem espaço"; "É mais
   difícil ter posições livres… usar cores pra dar a entender se está mais vazio o prédio, se na metade, ou se cheio… como se fosse
   um copo de água pela metade"; "funcionário não marca se tá cheio ou não. Isso quem fará é o WMS"; e, vendo as duas: "dá para usar
   as duas versões e deixar lá para escolher… aquela parte de defeito a gente muda, faz uma outra cor, de repente branco".
   · a OCUPAÇÃO = as posições do prédio (as da planta) com estoque contado ÷ as posições dele — SÓ enquanto a conta por medida não
     chega.
   · 22/12 — POR MEDIDA (o dono, com o D-09 "6 de 6 posições com estoque (100% · cheio)" e 18 unidades no nível 01: "como vc sabe q
     tá cheio? vc analisou posição por posição e comparou tamanho das caixas com o tamanho do vão …?"): com a ocupação de cada
     posição pela conta das medidas (`porMedida`: { 'D-09-03-02': 71 } — a do "🧱 71% cheia" da posição aberta), o prédio é a MÉDIA
     das posições dele: a vazia vale 0; a que tem a conta vale ela (até 100); a que tem estoque e NÃO tem a conta (falta a medida do
     vão ou da caixa) vale 100 — está ocupada e não se sabe quanto: o mapa não promete espaço que ninguém mediu — e o título diz
     quantas são.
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
  function ocupacao(p, indice, posicoesDe, porMedida) {
    if (!indice || !indice.porEnd) return null;
    var l = p ? posicoesDe(p) : [], porEnd = indice.porEnd, com = 0;
    var soma = 0, semMedida = 0;
    var med = porMedida && typeof porMedida === 'object' ? porMedida : null;
    l.forEach(function (c) {
      if (!porEnd[c]) return;   /* (o índice só tem a posição com quantidade — inventario-galpao › indexar) */
      com++;
      var m = med ? med[c] : null;
      if (typeof m === 'number' && isFinite(m) && m >= 0) soma += Math.min(100, m);
      else { soma += 100; semMedida++; }
    });
    var pct = l.length ? Math.round(med ? soma / l.length : (com / l.length) * 100) : 0;
    if (com && !pct) pct = 1;   /* (uma posição num prédio enorme não some: aparece um fio) */
    var o = { com: com, total: l.length, pct: pct, faixa: faixa(pct) };
    if (med) { o.medida = true; o.sem_medida = semMedida; }
    return o;
  }
  /* pinta UM botão de prédio (da planta, do ☰ Mapa ou dos acrescentados): a altura da água e a faixa; o título diz quantas — e
     (12/12, `peso`: inventario-galpao › pesoDoPredio) o ⚖️ peso do prédio, quando se sabe */
  function pintar(b, p, indice, posicoesDe, peso, porMedida) {
    if (!b) return null;
    var o = ocupacao(p || null, indice, posicoesDe, porMedida), base = String(b.title || '').replace(/(^| — )📦 .*$/, '');   /* (o ⚖️ vem depois do 📦: sai junto) */
    if (o && !p) o = { com: 0, total: 0, pct: 0, faixa: 0 };
    if (b.style && typeof b.style.setProperty === 'function') b.style.setProperty('--ocup', o ? o.pct + '%' : '');   /* (não se sabe: sem a água) */
    for (var f = 0; f <= 4; f++) b.classList.toggle('oc' + f, !!o && f === o.faixa);
    /* (22/12) pela medida: o % é quanto as posições estão cheias — e as sem medida, ditas */
    var quantas = o ? o.com + ' de ' + o.total + (o.total === 1 ? ' posição' : ' posições') + ' com estoque' : '';
    var dito = !o ? '' : o.medida
      ? '📦 ' + o.pct + '% cheio pelas medidas (' + NOMES[o.faixa] + ') · ' + quantas + (o.sem_medida ? ' · ' + o.sem_medida + ' sem medida (' + (o.sem_medida === 1 ? 'conta' : 'contam') + ' como cheia' + (o.sem_medida === 1 ? '' : 's') + ')' : '')
      : '📦 ' + quantas + ' (' + o.pct + '% · ' + NOMES[o.faixa] + ')';   /* (a conta por medida não chegou: como era) */
    b.title = o && p && o.total ? (base ? base + ' — ' : '') + dito : base;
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
