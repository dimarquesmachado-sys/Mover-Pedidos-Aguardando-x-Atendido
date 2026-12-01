/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   O MAPA DO GALPÃO NA TELA DE ENDEREÇOS (01/12/2026) — roda no NAVEGADOR (a tela injeta este arquivo) e no Node (os
   testes). O dono: "ter esse mapinha na tela, eu clico em cima do local e ele imprime… ou só selecionar o A-02 e o
   A-03 e bater pra imprimir que já vem todas as posições desses 2 prédios".

   Cada rua aparece como na vista de cima que a equipe recebeu: a ENTRADA à esquerda, o lado ímpar (esquerda de quem
   entra) em cima, o corredor com a seta e o lado par embaixo — um botão por prédio, com quantos níveis ele tem. Tocar
   marca/desmarca; "esquerda", "direita" e "rua inteira" marcam o grupo (ou desmarcam, se já estava todo marcado).
   A planta vem do servidor (GET <prefixo>/enderecos-planta, lib/galpao-planta) — aqui só as peças puras: o desenho em
   texto, a seleção e o resumo.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  /* os códigos dos prédios de um grupo: lado 'impar' | 'par' | 'todos' */
  function grupo(ruas, rua, lado) {
    var r = (ruas || []).filter(function (x) { return x.rua === rua; })[0];
    if (!r) return [];
    var l = lado === 'impar' ? r.impar : lado === 'par' ? r.par : r.impar.concat(r.par);
    return l.map(function (p) { return p.codigo; });
  }

  function alternar(sel, codigo) {
    var s = (sel || []).slice(), i = s.indexOf(codigo);
    if (i >= 0) s.splice(i, 1); else s.push(codigo);
    return s;
  }

  /* o grupo inteiro já marcado → desmarca; senão marca o que falta */
  function marcarGrupo(sel, codigos) {
    var s = (sel || []).slice();
    if (!codigos.length) return s;
    var todos = codigos.every(function (c) { return s.indexOf(c) >= 0; });
    if (todos) return s.filter(function (c) { return codigos.indexOf(c) < 0; });
    codigos.forEach(function (c) { if (s.indexOf(c) < 0) s.push(c); });
    return s;
  }

  /* quantos prédios e quantas posições (etiquetas uma por posição) a seleção dá */
  function resumo(ruas, sel) {
    var r = { predios: 0, posicoes: 0 }, ok = {};
    (ruas || []).forEach(function (x) { x.impar.concat(x.par).forEach(function (p) { ok[p.codigo] = p; }); });
    (sel || []).forEach(function (c) { var p = ok[c]; if (p) { r.predios++; r.posicoes += p.posicoes; } });
    return r;
  }
  /* o formato que a escolha pede: estante = a etiqueta pequena 4×2,5 em cada bandeja (o dono, 01/12: "um formato tipo de
     etiqueta de produto"); porta-palete = uma etiqueta 10×15 por posição, na viga. Misturou os dois (ou nada): 10×15 */
  function tamanhoPadrao(ruas, sel) {
    var tipo = {};
    (ruas || []).forEach(function (x) { x.impar.concat(x.par).forEach(function (p) { tipo[p.codigo] = p.tipo; }); });
    var s = sel || [];
    return s.length && s.every(function (c) { return tipo[c] === 'estante'; }) ? '4x2.5' : '10x15';
  }
  function texto(r) {
    if (!r || !r.predios) return 'nenhum prédio escolhido';
    return r.predios + (r.predios === 1 ? ' prédio' : ' prédios') + ' · ' + r.posicoes + (r.posicoes === 1 ? ' posição' : ' posições');
  }

  function celula(p, sel) {
    var marcado = (sel || []).indexOf(p.codigo) >= 0;
    var extra = p.tipo === 'palete' && p.aptos === 1 ? ' · 1 pal' : '';
    var dica = p.codigo + ': ' + p.niveis + ' níveis × ' + p.aptos + ' = ' + p.posicoes + (p.posicoes === 1 ? ' posição' : ' posições');
    return '<button type="button" class="cel" data-predio="' + esc(p.codigo) + '" aria-pressed="' + marcado + '" title="' + esc(dica) + '">' +
      '<b>' + esc(p.codigo) + '</b><small>' + esc(p.niveis + ' nív' + extra) + '</small></button>';
  }
  function lado(r, qual, sel) {
    var l = r[qual];
    var nome = qual === 'impar' ? 'esquerda · ímpares' : 'direita · pares';
    if (!l.length) return '<div class="lado"><span class="vazio">' + esc(nome) + ': sem estrutura deste lado</span></div>';
    return '<div class="lado"><button type="button" class="lado-bt" data-grupo="' + esc(r.rua + ':' + qual) + '">' + esc(nome) + '</button>' +
      '<div class="cels">' + l.map(function (p) { return celula(p, sel); }).join('') + '</div></div>';
  }

  /* o mapa inteiro em HTML (a tela põe no lugar e escuta os cliques pelos data-*) */
  function html(ruas, sel) {
    return (ruas || []).map(function (r) {
      return '<section class="rua" data-rua="' + esc(r.rua) + '">' +
        '<div class="rua-cab"><b>RUA ' + esc(r.rua) + '</b><span>' + esc((r.tipo === 'estante' ? 'estante' : 'porta-palete') + ' · ' + r.posicoes + ' posições') + '</span>' +
        '<button type="button" class="rua-bt" data-grupo="' + esc(r.rua + ':todos') + '">rua inteira</button></div>' +
        lado(r, 'impar', sel) +
        '<div class="corredor"><span>ENTRADA ▶</span><i aria-hidden="true"></i><span>RUA ' + esc(r.rua) + ' ▶</span></div>' +
        lado(r, 'par', sel) +
        '</section>';
    }).join('');
  }

  /* ── o ZOOM da planta (01/12 — o dono, do celular: "faz um jeito de eu conseguir dar um zoom out na planta e ver o mapa
     todo; hoje só deixa dar zoom in"). `caber` = a escala que mostra o galpão inteiro na largura da tela. Sem escolha
     (zoom null) vale a automática de sempre: nunca abaixo de 55% (as letras somem) — rola de lado. Com escolha:
     'inteira' (acompanha a largura) ou um número entre `caber` e ZOOM_MAX. ── */
  var ZOOM_MAX = 1.6, ZOOM_PASSO = 1.25;
  function escalaPlanta(largura, larguraDesenho, zoom) {
    var caber = Math.min(1, largura / larguraDesenho);
    if (zoom === 'inteira') return { k: caber, caber: caber };
    if (typeof zoom === 'number' && isFinite(zoom)) return { k: Math.max(caber, Math.min(ZOOM_MAX, zoom)), caber: caber };
    return { k: Math.max(0.55, caber), caber: caber };
  }
  /* − / + a partir da escala que está na tela → o zoom novo (chegando na largura da tela vira 'inteira') */
  function passoZoom(k, caber, sentido) {
    var n = sentido === 'mais' ? k * ZOOM_PASSO : k / ZOOM_PASSO;
    if (n <= caber * 1.02) return 'inteira';
    return Math.min(ZOOM_MAX, Math.round(n * 100) / 100);
  }
  /* o que estava guardado no navegador → null (automático), 'inteira' ou o número */
  function lerZoom(guardado) {
    if (guardado === 'inteira') return 'inteira';
    var n = guardado == null || guardado === '' ? NaN : Number(guardado);
    return isFinite(n) && n > 0 ? n : null;
  }

  var api = { grupo: grupo, alternar: alternar, marcarGrupo: marcarGrupo, resumo: resumo, texto: texto, html: html, tamanhoPadrao: tamanhoPadrao,
    escalaPlanta: escalaPlanta, passoZoom: passoZoom, lerZoom: lerZoom, ZOOM_MAX: ZOOM_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.MapaGalpao = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
