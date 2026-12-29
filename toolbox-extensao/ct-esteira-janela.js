/* ESTEIRA — O QUADRO NA TELA: ARRASTAR, REDIMENSIONAR E LEMBRAR (Toolbox 2.1.66, 29/12/2026), tirado do ct-esteira.js, que tinha passado de 4.000 linhas (o teto da casa é ~3.000; Codex A343).
   O quadro da Esteira e o botão flutuante andam, mudam de tamanho por qualquer borda e voltam onde a pessoa deixou. `d` entrega o quadro e o botão, que
   só existem depois que a Esteira os desenha. */
(function (raiz) {
  'use strict';

  function criarEsteiraJanela(d) {
  /* ---- arrastar (pill e painel) ---- */

  function aplicarPosicao(el, left, top) {
    var maxLeft = Math.max(0, window.innerWidth - el.offsetWidth - 4);
    var maxTop = Math.max(0, window.innerHeight - el.offsetHeight - 4);
    left = Math.min(Math.max(0, left), maxLeft);
    top = Math.min(Math.max(0, top), maxTop);
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  }

  function restaurarPosicoes() {
    chrome.storage.local.get(['esteira_pos', 'esteira_pos_pill', 'esteira_tam'], function (r) {
      if (!r) return;
      if (r.esteira_tam && typeof r.esteira_tam.w === 'number') {
        /* 2.1.36: o tamanho guardado num monitor grande nao pode abrir maior que a janela de hoje */
        var _tam = (typeof window.esteiraCaberNaJanela === 'function') ? window.esteiraCaberNaJanela(r.esteira_tam.w, r.esteira_tam.h, window.innerWidth, window.innerHeight) : r.esteira_tam;
        d.painel().style.width = _tam.w + 'px';
        d.painel().style.height = _tam.h + 'px';
      }
      if (r.esteira_pos && typeof r.esteira_pos.left === 'number') {
        aplicarPosicao(d.painel(), r.esteira_pos.left, r.esteira_pos.top);
      }
      if (r.esteira_pos_pill && typeof r.esteira_pos_pill.left === 'number') {
        aplicarPosicao(d.pill(), r.esteira_pos_pill.left, r.esteira_pos_pill.top);
      }
    });
  }

  var timerTam = null;
  function observarTamanho() {
    if (typeof ResizeObserver === 'undefined') return;
    var ro = new ResizeObserver(function () {
      if (d.painel().style.display === 'none') return;
      if (timerTam) clearTimeout(timerTam);
      timerTam = setTimeout(function () {
        var rect = d.painel().getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          chrome.storage.local.set({ esteira_tam: { w: Math.round(rect.width), h: Math.round(rect.height) } });
        }
      }, 500);
    });
    ro.observe(d.painel());
  }

  /* ---- redimensionar por qualquer borda/canto ---- */

  /* 2.1.36: o minimo vem do ct-esteira-tela.js (220x110 — antes 320x340: nao encolhia o bastante e tapava a lista do Bling) */
  var MIN_W = (window.ESTEIRA_PAINEL_MIN && window.ESTEIRA_PAINEL_MIN.w) || 220, MIN_H = (window.ESTEIRA_PAINEL_MIN && window.ESTEIRA_PAINEL_MIN.h) || 110;

  function criarAlcasResize() {
    var alcas = {
      n:  { css: 'top:0;left:12px;right:12px;height:7px;cursor:ns-resize;' },
      s:  { css: 'bottom:0;left:12px;right:12px;height:7px;cursor:ns-resize;' },
      e:  { css: 'right:0;top:12px;bottom:12px;width:7px;cursor:ew-resize;' },
      w:  { css: 'left:0;top:12px;bottom:12px;width:7px;cursor:ew-resize;' },
      ne: { css: 'top:0;right:0;width:14px;height:14px;cursor:nesw-resize;' },
      nw: { css: 'top:0;left:0;width:14px;height:14px;cursor:nwse-resize;' },
      se: { css: 'bottom:0;right:0;width:14px;height:14px;cursor:nwse-resize;' },
      sw: { css: 'bottom:0;left:0;width:14px;height:14px;cursor:nesw-resize;' }
    };
    Object.keys(alcas).forEach(function (dir) {
      var a = document.createElement('div');
      a.style.cssText = 'position:absolute;z-index:5;' + alcas[dir].css;
      a.addEventListener('mousedown', function (e) { iniciarResize(e, dir); });
      d.painel().appendChild(a);
    });
  }

  var rz = null; // estado do resize em andamento

  function iniciarResize(e, dir) {
    var rect = d.painel().getBoundingClientRect();
    // fixa a posicao em left/top antes de mexer
    d.painel().style.left = rect.left + 'px';
    d.painel().style.top = rect.top + 'px';
    d.painel().style.right = 'auto';
    d.painel().style.bottom = 'auto';
    rz = { dir: dir, x: e.clientX, y: e.clientY, left: rect.left, top: rect.top, w: rect.width, h: rect.height };
    e.preventDefault();
    e.stopPropagation();
  }

  document.addEventListener('mousemove', function (e) {
    if (!rz) return;
    var dx = e.clientX - rz.x;
    var dy = e.clientY - rz.y;
    var maxW = Math.round(window.innerWidth * 0.98);
    var maxH = Math.round(window.innerHeight * 0.98);
    var w = rz.w, h = rz.h, l = rz.left, t = rz.top;

    if (rz.dir.indexOf('e') !== -1) w = rz.w + dx;
    if (rz.dir.indexOf('s') !== -1) h = rz.h + dy;
    if (rz.dir.indexOf('w') !== -1) { w = rz.w - dx; }
    if (rz.dir.indexOf('n') !== -1) { h = rz.h - dy; }

    w = Math.min(Math.max(MIN_W, w), maxW);
    h = Math.min(Math.max(MIN_H, h), maxH);

    // bordas oeste/norte movem a janela junto (ancoradas no lado oposto)
    if (rz.dir.indexOf('w') !== -1) l = rz.left + rz.w - w;
    if (rz.dir.indexOf('n') !== -1) t = rz.top + rz.h - h;
    l = Math.max(0, l);
    t = Math.max(0, t);

    d.painel().style.width = w + 'px';
    d.painel().style.height = h + 'px';
    d.painel().style.left = l + 'px';
    d.painel().style.top = t + 'px';
  }, true);

  document.addEventListener('mouseup', function () {
    if (!rz) return;
    rz = null;
    var rect = d.painel().getBoundingClientRect();
    chrome.storage.local.set({
      esteira_tam: { w: Math.round(rect.width), h: Math.round(rect.height) },
      esteira_pos: { left: Math.round(rect.left), top: Math.round(rect.top) }
    });
  }, true);

  // alca: onde clica pra arrastar; alvo: o que se move (null = painel); aoClicarSemArrastar: acao de clique
  function tornarArrastavel(alca, alvo, chavePos, aoClicarSemArrastar) {
    var arrastando = false, moveu = false, offX = 0, offY = 0;
    function elemento() { return alvo || d.painel(); }
    alca.addEventListener('mousedown', function (e) {
      arrastando = true;
      moveu = false;
      var rect = elemento().getBoundingClientRect();
      offX = e.clientX - rect.left;
      offY = e.clientY - rect.top;
      e.preventDefault();
    });
    document.addEventListener('mousemove', function (e) {
      if (!arrastando) return;
      moveu = true;
      aplicarPosicao(elemento(), e.clientX - offX, e.clientY - offY);
    }, true);
    document.addEventListener('mouseup', function () {
      if (!arrastando) return;
      arrastando = false;
      if (moveu) {
        var rect = elemento().getBoundingClientRect();
        var obj = {};
        obj[chavePos] = { left: rect.left, top: rect.top };
        chrome.storage.local.set(obj);
      } else if (aoClicarSemArrastar) {
        aoClicarSemArrastar();
      }
    }, true);
  }

  return { restaurarPosicoes: restaurarPosicoes, observarTamanho: observarTamanho, criarAlcasResize: criarAlcasResize, tornarArrastavel: tornarArrastavel };
  }

  raiz.criarEsteiraJanela = criarEsteiraJanela;
  if (typeof module !== 'undefined' && module.exports) module.exports = { criarEsteiraJanela: criarEsteiraJanela };
})(typeof window !== 'undefined' ? window : globalThis);
