/* ═══════════════════════════════════════════════════════════════════════════════════════════════════
   13/12/2026 — 📊 RELATÓRIOS DO WMS · O MAPA NA PLANTA DO GALPÃO (roda no NAVEGADOR — a tela injeta este arquivo — e no Node: os
   testes e quem monta a página). O dono, com o print do mapa de calor do 🔥 (as ruas em fileiras, uma embaixo da outra): "Aqui me
   da um mapinha igual da planta pra ficar.facil tb d entender."

   A planta é o desenho que a equipe recebeu (lib/checkout/painel/planta-galpao.html, gerado por scripts/gerar-planta-tela.js): o
   galpão visto de cima, com cada rua no lugar dela. Nos 🏷️ Endereços e no 🗺️ Mapa do 📍 Mapeamento ela aparece grande (no celular
   rola de lado). Aqui é o MAPINHA: o galpão INTEIRO na largura do quadro, cada prédio pintado com o que o relatório diz dele (o
   tom do quanto sai, o que está marcado) — e o − + ⤢ e a pinça dos dedos aumentam.

   No tamanho do mapinha as letras do desenho não se leem (15 px × 0,3). Por isso o desenho entra só como FUNDO (as paredes, os
   corredores, as setas) e os BOTÕES são feitos aqui, com a letra no tamanho da TELA (ela não encolhe junto com o desenho):
     · geometria(html)   o retângulo de cada prédio e de cada nome de rua, lidos dos botões que o gerador pôs no desenho;
     · fundo(html)       o desenho sem os botões dele, com a camada onde os daqui entram;
     · escala(…)         quanto o desenho encolhe pra caber na largura (e na altura) que a tela tem — e o zoom escolhido;
     · botoesHtml(…)     um botão por prédio (o tom, o número — só quando CABE no quadrinho — e o que o toque faz) e um por rua;
     · extrasHtml(…)     o prédio (e a rua) que o painel acrescentou e ainda não está no desenho: uma fila embaixo dele.
   O que cabe: no quadrinho baixo, só o valor (o número do prédio está no título do botão e no resultado, no toque); com 2 linhas,
   o número do prédio em cima e o valor embaixo. O valor que não cabe nem na letra menor fica SEM número (a cor diz) — nunca
   cortado: um "12" de um "125" seria número errado.
   O prédio do desenho que não está mais na planta de agora (tirado pelo painel) sai riscado e não responde ao toque.
   Quem pinta é cada relatório (`pintaPlanta` de relatorio-saidas-galpao e de relatorio-estoque-galpao): aqui não há conta nenhuma.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  /* ── o desenho: de onde saem os retângulos ── */
  var RX_MOLDURA = /class="pl-desenho"[^>]*data-moldura="(\d+) (\d+) (\d+) (\d+)"/;
  var RX_BOTAO = /<button type="button" class="(pl|pl-rua)" data-(predio|grupo)="([A-Z]{1,2}(?:-\d{2})?)(:todos)?"[^>]*style="left: (-?\d+)px; top: (-?\d+)px; width: (\d+)px; height: (\d+)px"><\/button>\n?/g;
  var CAMADA = '<div class="pl-botoes" id="plantaBotoes"></div>';
  /* o desenho da planta → { moldura: [x, y, largura, altura] (o retângulo do galpão dentro do desenho), predios: [[código, x, y,
     largura, altura], …], ruas: [[rua, x, y, largura, altura], …] } — tudo em px do desenho. O desenho que não dá pra ler
     (sem a moldura, sem prédio, com botão de outro formato, com prédio repetido) ESTOURA: mapa pela metade não vai pra tela */
  function geometria(html) {
    var h = String(html == null ? '' : html), m = RX_MOLDURA.exec(h);
    if (!m) throw new Error('relatorio-planta: o desenho da planta veio sem a moldura do galpão');
    var g = { moldura: [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])], predios: [], ruas: [] }, visto = {};
    h.replace(RX_BOTAO, function (tudo, classe, attr, cod, todos, x, y, w, a) {
      var predio = classe === 'pl';
      if (predio !== (attr === 'predio') || predio !== /-/.test(cod) || predio === Boolean(todos)) throw new Error('relatorio-planta: botão do desenho fora do formato (' + cod + ')');
      if (visto[cod]) throw new Error('relatorio-planta: ' + cod + ' está duas vezes no desenho');
      visto[cod] = 1;
      (predio ? g.predios : g.ruas).push([cod, Number(x), Number(y), Number(w), Number(a)]);
      return tudo;
    });
    if (!g.predios.length) throw new Error('relatorio-planta: o desenho da planta veio sem nenhum prédio');
    if ((h.match(/<button\b/g) || []).length !== g.predios.length + g.ruas.length) throw new Error('relatorio-planta: o desenho tem botão que não deu pra ler (o gerador mudou o formato?)');
    if (!(g.moldura[2] > 0) || !(g.moldura[3] > 0)) throw new Error('relatorio-planta: a moldura do galpão veio sem tamanho');
    return g;
  }
  /* o desenho como FUNDO: sem os botões dele (os daqui entram na camada, por último — ficam por cima) e com nome pra tela achar */
  function fundo(html) {
    var h = String(html == null ? '' : html);
    geometria(h);   /* (o desenho que não dá pra ler estoura aqui também) */
    var sem = h.replace(RX_BOTAO, '').replace('<div class="pl-desenho"', '<div class="pl-desenho" id="plantaDesenho"');
    var fim = sem.lastIndexOf('</div>');
    if (fim < 0 || sem.indexOf('id="plantaDesenho"') < 0) throw new Error('relatorio-planta: não achei onde o desenho abre e fecha');
    return sem.slice(0, fim) + CAMADA + sem.slice(fim);
  }

  /* ── o tamanho ── */
  var ZOOM_MAX = 1.6;
  /* quanto o desenho encolhe: `caber` = a escala em que o galpão inteiro aparece na `largura` do quadro (e, se disserem, sem
     passar de `alturaMax` — na tela larga de uma coluna só ele tomaria a tela inteira); `zoom` = o que a pessoa escolheu (um
     número, entre o caber e o ZOOM_MAX) — sem escolha (null, 'inteira'): inteiro. → { k, caber, largura, altura } (as duas em px da
     tela) | null (sem largura: o quadro está fora da tela — fechado, ou de um relatório que não é o aberto) */
  function escala(largura, geo, zoom, alturaMax) {
    var mw = geo && geo.moldura ? geo.moldura[2] : 0, mh = geo && geo.moldura ? geo.moldura[3] : 0;
    if (!(largura > 0) || !(mw > 0) || !(mh > 0)) return null;
    var caber = Math.min(ZOOM_MAX, largura / mw, alturaMax > 0 ? alturaMax / mh : ZOOM_MAX);
    var k = typeof zoom === 'number' && isFinite(zoom) ? Math.max(caber, Math.min(ZOOM_MAX, zoom)) : caber;
    return { k: k, caber: caber, largura: Math.round(mw * k), altura: Math.round(mh * k) };
  }
  /* o desenho recortado na moldura do galpão (o resto dele é margem), na escala k */
  function transformacao(geo, k) { return 'scale(' + k + ') translate(' + (-geo.moldura[0]) + 'px,' + (-geo.moldura[1]) + 'px)'; }

  /* ── a letra: no tamanho da TELA ── */
  var LETRA_MIN = 7, LETRA_BASE = 8, LETRA_MAX = 12, ALTURA_LINHA = 1.1, LARGURA_LETRA = 0.62, LARGURA_PONTO = 0.32, FOLGA = 2;
  /* a letra do mapa na escala k, em px da tela: 8 no mapinha; cresce com o zoom até 12 */
  function letra(k) { return Math.max(LETRA_BASE, Math.min(LETRA_MAX, Math.round(14 * k))); }
  /* a largura de um texto, em "letras" (× o tamanho da letra = px): o algarismo e o "k" em negrito, 0,62; a vírgula e o ponto, metade */
  function largura(s) {
    var t = 0, x = String(s == null ? '' : s);
    for (var i = 0; i < x.length; i++) t += x[i] === ',' || x[i] === '.' ? LARGURA_PONTO : LARGURA_LETRA;
    return t;
  }
  /* quantas linhas cabem num quadrinho de w × h (px do desenho) na escala k, com a letra de `fs` px da tela — e a largura que as
     letras têm pra usar (na mesma conta do largura(): × fs = px) */
  function cabe(w, h, k, fs) {
    return { linhas: Math.max(0, Math.floor((h * k - FOLGA) / (fs * ALTURA_LINHA))), largura: Math.max(0, (w * k - FOLGA) / fs) };
  }
  /* o que vai ESCRITO no quadrinho do prédio → { num, valor, fs }: com 2 linhas, o número do prédio e o valor; com 1, só o valor
     (ou só o número, quando o mapa não tem valor pra dizer — `numeroSozinho`: o de marcar prédios); o valor que não cabe na
     letra do mapa tenta a menor (LETRA_MIN); nem nela: nada escrito — nunca o valor cortado */
  function escrito(w, h, k, num, valor, numeroSozinho) {
    var fs = letra(k), n = String(num == null ? '' : num), v = String(valor == null ? '' : valor), c = cabe(w, h, k, fs);
    var so = v || (numeroSozinho ? n : '');
    if (v && c.linhas >= 2 && c.largura >= Math.max(largura(n), largura(v))) return { num: n, valor: v, fs: fs };
    if (!so) return { num: '', valor: '', fs: fs };
    if (c.linhas < 1 || c.largura < largura(so)) { fs = LETRA_MIN; c = cabe(w, h, k, fs); }
    if (c.linhas < 1 || c.largura < largura(so)) return { num: '', valor: '', fs: letra(k) };
    return v ? { num: '', valor: v, fs: fs } : { num: n, valor: '', fs: fs };
  }
  function px(n) { return (Math.round(n * 100) / 100) + 'px'; }
  /* a letra de `fs` px DA TELA dentro do desenho encolhido: dividida pela escala (--k — a tela põe no desenho e muda no zoom) */
  function naTela(fs) { return 'font-size:calc(' + fs + 'px / var(--k))'; }
  function caixa(x, y, w, h) { return 'left:' + px(x) + ';top:' + px(y) + ';width:' + px(w) + ';height:' + px(h); }
  function tomDe(d) { var t = d ? Math.floor(Number(d.tom)) : 0; return t >= 1 && t <= 5 ? t : 0; }

  /* OS BOTÕES em cima do desenho (px do desenho — a tela encolhe tudo junto; a letra vai dividida pela escala, pra sair no
     tamanho da tela). `k` = a escala em que vão aparecer (decide o que CABE escrito). `pinta` = o que cada relatório diz:
       { classe?: 'marca' (o mapa de MARCAR prédios: o marcado fica cheio), numeroSozinho?: bool, atributoPredio: 'data-…',
         atributoRua: 'data-…', valorRua?(rua) → o valor do atributo da rua (sem ela: a letra),
         predio(código) → null (não está na planta de agora) | { tom: 0 a 5, valor: '12' | '', titulo, marcado: bool },
         rua(rua) → null (não está na planta de agora) | { titulo, marcado: true | false | 'mixed' } }
     O nome da rua precisa de lugar pra letra: o botão dela cresce (do meio) até ela caber — no mapinha a faixa "RUA G" do
     desenho tem 4 px de altura (e cresce só o que precisa: os quadrinhos das estantes ao lado têm 8) */
  function botoesHtml(geo, k, pinta) {
    if (!geo || !(k > 0)) return '';
    var o = pinta || {}, fs = letra(k), aP = o.atributoPredio || 'data-predio', aR = o.atributoRua || 'data-rua';
    var h = '<div class="pl-camada' + (o.classe ? ' ' + esc(o.classe) : '') + '" style="' + naTela(fs) + '">';
    geo.predios.forEach(function (p) {
      var cod = p[0], d = typeof o.predio === 'function' ? o.predio(cod) : null;
      if (!d) {
        h += '<button type="button" class="pl fora" disabled aria-label="' + esc(cod + ': não está mais na planta do galpão') + '" title="' + esc(cod + ': não está mais na planta do galpão') + '" style="' + caixa(p[1], p[2], p[3], p[4]) + '"></button>';
        return;
      }
      var e = escrito(p[3], p[4], k, cod.split('-')[1] || cod, d.valor, o.numeroSozinho === true), t = d.titulo || cod;
      h += '<button type="button" class="pl q' + tomDe(d) + '" ' + aP + '="' + esc(cod) + '" aria-pressed="' + (d.marcado === true) + '" aria-label="' + esc(t) + '" title="' + esc(t) + '" style="' + caixa(p[1], p[2], p[3], p[4]) +
        (e.fs !== fs ? ';' + naTela(e.fs) : '') + '">' + (e.num ? '<b>' + esc(e.num) + '</b>' : '') + (e.valor ? '<small>' + esc(e.valor) + '</small>' : '') + '</button>';
    });
    var wMin = (fs * 0.8 + 4) / k, hMin = (fs + 2) / k;
    geo.ruas.forEach(function (r) {
      var rua = r[0], d = typeof o.rua === 'function' ? o.rua(rua) : null;
      if (!d) return;   /* (a rua que saiu da planta: sem botão — os prédios dela já saem riscados) */
      var w = Math.max(r[3], wMin), a = Math.max(r[4], hMin), t = d.titulo || ('Rua ' + rua);
      h += '<button type="button" class="pl-rua" ' + aR + '="' + esc(typeof o.valorRua === 'function' ? o.valorRua(rua) : rua) + '" aria-pressed="' + (d.marcado === 'mixed' ? 'mixed' : d.marcado === true) + '" aria-label="' + esc(t) + '" title="' + esc(t) +
        '" style="' + caixa(r[1] - (w - r[3]) / 2, r[2] - (a - r[4]) / 2, w, a) + '">' + esc(rua) + '</button>';
    });
    return h + '</div>';
  }
  /* o que a planta de agora tem e o desenho não: { predios: [códigos], ruas: [letras] } (o painel acrescentou depois do desenho) */
  function foraDoDesenho(geo, ruas) {
    var tem = {}, temRua = {}, f = { predios: [], ruas: [] };
    ((geo && geo.predios) || []).forEach(function (p) { tem[p[0]] = 1; });
    ((geo && geo.ruas) || []).forEach(function (r) { temRua[r[0]] = 1; });
    (ruas || []).forEach(function (r) {
      if (!temRua[r.rua]) f.ruas.push(r.rua);
      r.impar.concat(r.par).forEach(function (p) { if (!tem[p.codigo]) f.predios.push(p.codigo); });
    });
    return f;
  }
  /* a fila embaixo do desenho com o que o painel acrescentou e ainda não foi desenhado — os mesmos botões (o mesmo toque), com o
     código inteiro escrito. '' = o desenho tem tudo */
  function extrasHtml(geo, ruas, pinta) {
    var f = foraDoDesenho(geo, ruas), o = pinta || {}, aP = o.atributoPredio || 'data-predio', aR = o.atributoRua || 'data-rua';
    var bs = f.ruas.map(function (rua) {
      var d = typeof o.rua === 'function' ? o.rua(rua) : null;
      if (!d) return '';
      return '<button type="button" class="pl-novo" ' + aR + '="' + esc(typeof o.valorRua === 'function' ? o.valorRua(rua) : rua) + '" aria-pressed="' + (d.marcado === 'mixed' ? 'mixed' : d.marcado === true) + '" title="' + esc(d.titulo || ('Rua ' + rua)) + '"><b>' + esc('Rua ' + rua) + '</b></button>';
    }).concat(f.predios.map(function (cod) {
      var d = typeof o.predio === 'function' ? o.predio(cod) : null;
      if (!d) return '';
      return '<button type="button" class="pl-novo q' + tomDe(d) + '" ' + aP + '="' + esc(cod) + '" aria-pressed="' + (d.marcado === true) + '" title="' + esc(d.titulo || cod) + '"><b>' + esc(cod) + '</b>' + (d.valor ? '<small>' + esc(d.valor) + '</small>' : '') + '</button>';
    })).join('');
    return bs ? '<div class="pl-novos' + (o.classe ? ' ' + esc(o.classe) : '') + '"><span>Ainda fora do desenho:</span>' + bs + '</div>' : '';
  }

  /* ── como ver o mapa: desenhado como a planta, ou as ruas em fileiras (o de antes) — a escolha fica lembrada no aparelho ── */
  var MODOS = [['planta', '🗺️', 'planta', 'O galpão desenhado como na planta'], ['ruas', '☰', 'ruas', 'As ruas em fileiras, uma embaixo da outra']];
  function modoDe(v) { return v === 'ruas' ? 'ruas' : 'planta'; }
  function modosHtml(modo) {
    var m = modoDe(modo);
    return MODOS.map(function (x) {
      return '<button type="button" data-mapa="' + x[0] + '" aria-pressed="' + (x[0] === m) + '" title="' + esc(x[3]) + '">' + x[1] + ' ' + x[2] + '</button>';
    }).join('');
  }

  var api = { geometria: geometria, fundo: fundo, escala: escala, transformacao: transformacao, letra: letra, cabe: cabe, escrito: escrito, botoesHtml: botoesHtml,
    largura: largura, foraDoDesenho: foraDoDesenho, extrasHtml: extrasHtml, modoDe: modoDe, modosHtml: modosHtml, ZOOM_MAX: ZOOM_MAX, LETRA_MIN: LETRA_MIN, CAMADA: CAMADA };
  if (NODE) module.exports = api;
  else raiz.RelatorioPlanta = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
