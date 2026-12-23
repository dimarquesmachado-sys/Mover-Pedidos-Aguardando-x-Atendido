/* ESTEIRA — peças pequenas da TELA (Toolbox 2.1.36, 23/12/2026), fora do ct-esteira.js (que já passa do teto de linhas).
   Pedidos da Angélica, trazidos pelo dono em 23/12:
     · "na lista da esteira grade, aparecer a imagem dos produtos também, nao somente o código ou titulo" → `esteiraFotoDaLinha`;
     · "precisa deixar encolher mais … fica em cima de onde a gente seleciona o SKU na tela do bling" → `ESTEIRA_PAINEL_MIN`
       e `esteiraCaberNaJanela` (o tamanho guardado num monitor grande não pode abrir maior que a janela do notebook).
   Funções PURAS (recebem o `document`/os números): o `scripts/teste-toolbox-esteira-ajustes.js` as roda de verdade. */
(function (raiz) {
  'use strict';

  /* o menor tamanho do quadro da Esteira: cabe o título e uma linha — o resto ROLA (antes 320×340, e o que não cabia sumia) */
  var ESTEIRA_PAINEL_MIN = { w: 220, h: 110 };

  /* a foto que o BLING já mostra na linha do produto, na lista (a Esteira não busca imagem em lugar nenhum: reaproveita a
     miniatura que está na tela). Sem a linha, sem foto na linha, ou endereço que não é http(s)/data de imagem → '' (a grade
     mostra só o texto, como antes — nunca inventa imagem). */
  function esteiraFotoDaLinha(doc, idProduto) {
    var id = String(idProduto == null ? '' : idProduto);
    if (!doc || !/^\d+$/.test(id)) return '';
    var caixa = null;
    try { caixa = doc.getElementById('marcadodatatable' + id); } catch (e) { caixa = null; }
    if (!caixa) return '';
    var linha = null;
    try { linha = caixa.closest ? caixa.closest('tr') : null; } catch (e2) { linha = null; }
    if (!linha) return '';
    var imgs = [];
    try { imgs = Array.prototype.slice.call(linha.querySelectorAll('img') || []); } catch (e3) { imgs = []; }
    for (var i = 0; i < imgs.length; i++) {
      var src = '';
      try { src = String(imgs[i].currentSrc || imgs[i].src || (imgs[i].getAttribute && imgs[i].getAttribute('src')) || '').trim(); } catch (e4) { src = ''; }
      if (/^https:\/\//i.test(src) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src)) return src;
    }
    return '';
  }

  /* o tamanho do quadro dentro da janela: nunca menor que o mínimo, nunca maior que 98% da janela.
     → { w, h } inteiros; número ilegível cai no mínimo. */
  function esteiraCaberNaJanela(w, h, janelaW, janelaH) {
    var n = function (v, pad) { v = Number(v); return isFinite(v) && v > 0 ? v : pad; };
    var maxW = Math.max(ESTEIRA_PAINEL_MIN.w, Math.round(n(janelaW, 1280) * 0.98));
    var maxH = Math.max(ESTEIRA_PAINEL_MIN.h, Math.round(n(janelaH, 720) * 0.98));
    return { w: Math.round(Math.min(Math.max(ESTEIRA_PAINEL_MIN.w, n(w, ESTEIRA_PAINEL_MIN.w)), maxW)),
             h: Math.round(Math.min(Math.max(ESTEIRA_PAINEL_MIN.h, n(h, ESTEIRA_PAINEL_MIN.h)), maxH)) };
  }

  raiz.esteiraFotoDaLinha = esteiraFotoDaLinha;
  raiz.esteiraCaberNaJanela = esteiraCaberNaJanela;
  raiz.ESTEIRA_PAINEL_MIN = ESTEIRA_PAINEL_MIN;
  if (typeof module !== 'undefined' && module.exports) module.exports = { esteiraFotoDaLinha: esteiraFotoDaLinha, esteiraCaberNaJanela: esteiraCaberNaJanela, ESTEIRA_PAINEL_MIN: ESTEIRA_PAINEL_MIN };
})(typeof window !== 'undefined' ? window : globalThis);
