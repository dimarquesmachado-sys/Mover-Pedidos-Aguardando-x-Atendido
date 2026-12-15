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
     · extrasHtml(…)     o prédio (e a rua) que o painel acrescentou e ainda não está no desenho: uma fila embaixo dele;
     · setasHtml(…)      (13/12, o 🚶 caminho) as SETAS de uma rua pra outra em cima do desenho — a grossura e o tom dizem o quanto,
                         e o número no meio da seta é o botão dela.
   O que cabe: no quadrinho baixo, só o valor (o número do prédio está no título do botão e no resultado, no toque); com 2 linhas,
   o número do prédio em cima e o valor embaixo. O valor que não cabe nem na letra menor fica SEM número (a cor diz) — nunca
   cortado: um "12" de um "125" seria número errado.
   O prédio do desenho que não está mais na planta de agora (tirado pelo painel) sai riscado e não responde ao toque.
   Quem pinta é cada relatório (`pintaPlanta` de relatorio-saidas-galpao, de relatorio-estoque-galpao e de relatorio-caminho-galpao):
   aqui não há conta nenhuma.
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
  /* o que o botão de um prédio leva no atributo do toque: o que o relatório disser (`valorPredio` — no 🚶, a RUA dele) ou o código.
     O MESMO no desenho e na fila do que ainda não foi desenhado (Codex #1290: a fila mandava o código, e o 🚶 filtrava a "rua A-23") */
  function valorDoPredio(o, cod) { return typeof o.valorPredio === 'function' ? o.valorPredio(cod) : cod; }

  /* o retângulo do NOME DA RUA no desenho, já com lugar pra letra → [x, y, largura, altura] (px do desenho). O botão dela cresce
     (do meio) até a letra caber — no mapinha a faixa "RUA G" do desenho tem 4 px de altura (e cresce só o que precisa: os
     quadrinhos das estantes ao lado têm 8). As setas saem e chegam na beira deste mesmo retângulo */
  function caixaDaRua(r, k) {
    var fs = letra(k), w = Math.max(r[3], (fs * 0.8 + 4) / k), a = Math.max(r[4], (fs + 2) / k);
    return [r[1] - (w - r[3]) / 2, r[2] - (a - r[4]) / 2, w, a];
  }
  /* OS BOTÕES em cima do desenho (px do desenho — a tela encolhe tudo junto; a letra vai dividida pela escala, pra sair no
     tamanho da tela). `k` = a escala em que vão aparecer (decide o que CABE escrito). `pinta` = o que cada relatório diz:
       { classe?: 'marca' (o mapa de MARCAR prédios: o marcado fica cheio), numeroSozinho?: bool, atributoPredio: 'data-…',
         atributoRua: 'data-…', valorRua?(rua) → o valor do atributo da rua (sem ela: a letra), valorPredio?(código) → o do
         prédio (sem ela: o código — no 🚶 o toque no prédio é o toque na rua dele),
         predio(código) → null (não está na planta de agora) | { tom: 0 a 5, valor: '12' | '', titulo, marcado: bool },
         rua(rua) → null (não está na planta de agora) | { titulo, marcado: true | false | 'mixed' },
         setas?: [...] e atributoSeta?: 'data-…' → as setas de uma rua pra outra (setasHtml), por cima dos prédios }
     O nome da rua precisa de lugar pra letra: o botão dela é o do caixaDaRua */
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
      h += '<button type="button" class="pl q' + tomDe(d) + '" ' + aP + '="' + esc(valorDoPredio(o, cod)) + '" aria-pressed="' + (d.marcado === true) + '" aria-label="' + esc(t) + '" title="' + esc(t) + '" style="' + caixa(p[1], p[2], p[3], p[4]) +
        (e.fs !== fs ? ';' + naTela(e.fs) : '') + '">' + (e.num ? '<b>' + esc(e.num) + '</b>' : '') + (e.valor ? '<small>' + esc(e.valor) + '</small>' : '') + '</button>';
    });
    geo.ruas.forEach(function (r) {
      var rua = r[0], d = typeof o.rua === 'function' ? o.rua(rua) : null;
      if (!d) return;   /* (a rua que saiu da planta: sem botão — os prédios dela já saem riscados) */
      var c = caixaDaRua(r, k), t = d.titulo || ('Rua ' + rua);
      h += '<button type="button" class="pl-rua" ' + aR + '="' + esc(typeof o.valorRua === 'function' ? o.valorRua(rua) : rua) + '" aria-pressed="' + (d.marcado === 'mixed' ? 'mixed' : d.marcado === true) + '" aria-label="' + esc(t) + '" title="' + esc(t) +
        '" style="' + caixa(c[0], c[1], c[2], c[3]) + '">' + esc(rua) + '</button>';
    });
    return h + (Array.isArray(o.setas) ? setasHtml(geo, k, o.setas, o.atributoSeta) : '') + '</div>';
  }

  /* ── (13/12) AS SETAS de uma rua pra outra (o 🚶 caminho do estoquista) ──
     `setas`: [{ de, para, chave, tom: 1 a 5, peso?: 0 a 1 (o quanto ela é da mais feita — a grossura; sem ele, pelo tom), valor: '8',
     titulo, marcado }]. Cada uma sai da beira do nome da rua de onde vem e chega, com a ponta, na beira do nome da rua pra onde
     vai, entortando pro lado ESQUERDO de quem vai — assim a ida (A → B) e a volta (B → A) não ficam uma em cima da outra, e a que
     pula uma rua (A → C) não some atrás das duas curtas. A grossura (em px da TELA) e o tom dizem o quanto; a mais forte é
     desenhada por último (fica por cima). Em cada seta, o número dela — um BOTÃO (`atributo` = a chave: o toque mostra só as
     viagens que fizeram aquela passagem), no lugar que o lugarDoNumero achar (a mais forte escolhe primeiro); sem lugar, a seta fica
     sem o número. A seta de ou pra uma rua que não está no desenho não é desenhada (quem chama sabe e diz).
     → um <svg> (px do desenho, sem toque: quem responde é o botão e o que está embaixo) + os botões; '' = nenhuma seta */
  var SETA_CURVA = 0.18, SETA_FOLGA = 3, SETA_FINA = 1.2, SETA_GROSSA = 4.5, SETA_ONDE = [0.5, 0.38, 0.62, 0.27, 0.73], SETA_VOLTA = 6;
  function n2(n) { return Math.round(n * 100) / 100; }
  /* do meio de um retângulo [cx, cy, meia largura, meia altura] até a beira dele, andando na direção (ux, uy) */
  function beira(c, ux, uy) { return Math.min(ux ? c[2] / Math.abs(ux) : Infinity, uy ? c[3] / Math.abs(uy) : Infinity); }
  function emCima(a, b) { return a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]; }
  /* quanto um retângulo cobre do outro (a área em comum; 0 = não encostam) */
  function sobra(a, b) {
    var w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
    return w > 0 && h > 0 ? w * h : 0;
  }
  /* O LUGAR DO NÚMERO de uma seta → [x, y, largura, altura] (px do desenho) | null (não tem lugar: a seta fica SEM o número — ele
     está no quadro e na tabela). `p`: a curva [x1, y1, cx, cy, x2, y2]; `ruas`: os retângulos dos nomes das ruas; `numeros`: os
     números já postos; `m`: a moldura do galpão.
     NUNCA em cima do nome de uma rua — o número fica por cima dele: o nome sumiria e o toque ali escolheria a passagem em vez da rua
     (Codex #1290: no celular, o "12" da L → N cobria o M inteiro) — nem fora da moldura (sairia cortado: número cortado é número
     errado). Procura primeiro NA CURVA (SETA_ONDE: o meio e, depois, mais pra um lado e pro outro) e, não achando, EM VOLTA do meio
     dela, do mais perto pro mais longe (de meia caixa em meia caixa, até SETA_VOLTA meias caixas; no empate, o lado de fora da curva
     primeiro). Dos lugares que passam, o que MENOS encosta em outro número (o 1º deles: livre, quando há) */
  function naCurva(p, t) { var u = 1 - t; return [u * u * p[0] + 2 * u * t * p[2] + t * t * p[4], u * u * p[1] + 2 * u * t * p[3] + t * t * p[5]]; }
  function lugarDoNumero(p, bw, bh, ruas, numeros, m) {
    var meio = naCurva(p, 0.5), fx = p[2] - meio[0], fy = p[3] - meio[1];   /* (o lado de FORA da curva: do meio dela pro ponto que a entorta) */
    var centros = SETA_ONDE.map(function (t) { return naCurva(p, t); }), volta = [];
    for (var j = -SETA_VOLTA; j <= SETA_VOLTA; j++) {
      for (var i = -SETA_VOLTA; i <= SETA_VOLTA; i++) {
        var dx = i * bw / 2, dy = j * bh / 2;
        if (i || j) volta.push([meio[0] + dx, meio[1] + dy, dx * dx + dy * dy, dx * fx + dy * fy]);
      }
    }
    /* (do mais perto pro mais longe; na mesma distância, o que está mais pro lado de fora da curva; o resto, de cima pra baixo e da
       esquerda pra direita — a ordem em que foram feitos, que o sort não mexe) */
    volta.sort(function (a, b) { return a[2] - b[2] || b[3] - a[3]; });
    centros = centros.concat(volta);
    var melhor = null, menos = Infinity;
    for (var n = 0; n < centros.length; n++) {
      var c = [centros[n][0] - bw / 2, centros[n][1] - bh / 2, bw, bh];
      if (c[0] < m[0] || c[1] < m[1] || c[0] + bw > m[0] + m[2] || c[1] + bh > m[1] + m[3]) continue;
      if (ruas.some(function (o) { return emCima(c, o); })) continue;
      var s = 0;
      for (var q = 0; q < numeros.length; q++) s += sobra(c, numeros[q]);
      if (s < menos) { menos = s; melhor = c; }   /* (o 1º dos que encostam menos: livre, se houver — a procura vai do melhor lugar pro pior) */
    }
    return melhor;
  }
  function setasHtml(geo, k, setas, atributo) {
    if (!geo || !(k > 0) || !Array.isArray(setas)) return '';
    var fs = letra(k), meio = {}, at = atributo || 'data-seta', nomes = [], numeros = [];
    geo.ruas.forEach(function (r) { var c = caixaDaRua(r, k); meio[r[0]] = [c[0] + c[2] / 2, c[1] + c[3] / 2, c[2] / 2, c[3] / 2]; nomes.push(c); });
    var l = setas.filter(function (s) { return s && meio[s.de] && meio[s.para]; }).map(function (s, i) {
      var a = meio[s.de], b = meio[s.para], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.sqrt(dx * dx + dy * dy);
      if (!(d > 0)) return null;   /* (a rua pra ela mesma, ou duas ruas no mesmo lugar: não é seta) */
      var ux = dx / d, uy = dy / d, tom = tomDe(s) || 1, peso = s.peso > 0 && s.peso <= 1 ? Number(s.peso) : tom / 5, w = (SETA_FINA + (SETA_GROSSA - SETA_FINA) * peso) / k;
      /* de beira a beira (as duas ruas coladas, sem lugar entre elas: de meio a meio) */
      var sai = beira(a, ux, uy) + SETA_FOLGA / k, chega = beira(b, ux, uy) + SETA_FOLGA / k;
      if (sai + chega >= d) { sai = 0; chega = 0; }
      var x1 = a[0] + ux * sai, y1 = a[1] + uy * sai, x2 = b[0] - ux * chega, y2 = b[1] - uy * chega, comp = d - sai - chega;
      /* o ponto que entorta a seta: do meio dela, pro lado esquerdo de quem vai */
      var cx = (x1 + x2) / 2 + uy * SETA_CURVA * comp, cy = (y1 + y2) / 2 - ux * SETA_CURVA * comp;
      /* a ponta: um triângulo na direção em que a seta CHEGA; o traço para na base dele */
      var tx = x2 - cx, ty = y2 - cy, tl = Math.sqrt(tx * tx + ty * ty) || 1, L = Math.min(comp / 2, Math.max(2.6 * w, 6 / k));
      tx /= tl; ty /= tl;
      var bx = x2 - tx * L, by = y2 - ty * L, hw = L * 0.5;
      return { s: s, i: i, tom: tom, peso: peso, p: [x1, y1, cx, cy, x2, y2],
        svg: '<g class="q' + tom + (s.marcado === true ? ' marcada' : '') + '"><path d="M' + n2(x1) + ' ' + n2(y1) + ' Q' + n2(cx) + ' ' + n2(cy) + ' ' + n2(bx) + ' ' + n2(by) + '" fill="none" stroke="currentColor" stroke-width="' + n2(w) + '" stroke-linecap="round"/>' +
          '<polygon points="' + n2(x2) + ',' + n2(y2) + ' ' + n2(bx - ty * hw) + ',' + n2(by + tx * hw) + ' ' + n2(bx + ty * hw) + ',' + n2(by - tx * hw) + '" fill="currentColor"/></g>' };
    }).filter(Boolean);
    if (!l.length) return '';
    var porForca = function (a, b) { return a.peso - b.peso || a.tom - b.tom || b.i - a.i; };
    /* os números: a mais forte escolhe o lugar primeiro */
    l.slice().sort(function (a, b) { return porForca(b, a); }).forEach(function (x) {
      var v = String(x.s.valor == null ? '' : x.s.valor), bw = (largura(v) * fs + 6) / k, bh = (fs + 4) / k;
      var lugar = lugarDoNumero(x.p, bw, bh, nomes, numeros, geo.moldura);
      x.botao = '';
      if (!lugar) return;   /* (sem lugar: a seta fica sem o número — nunca em cima do nome de uma rua, nem cortado na beira do desenho) */
      numeros.push(lugar);
      var t = x.s.titulo || ('Rua ' + x.s.de + ' → Rua ' + x.s.para);
      x.botao = '<button type="button" class="pl-seta q' + x.tom + '" ' + at + '="' + esc(x.s.chave == null ? x.s.de + '>' + x.s.para : x.s.chave) + '" aria-pressed="' + (x.s.marcado === true) + '" aria-label="' + esc(t) + '" title="' + esc(t) + '" style="' +
        caixa(lugar[0], lugar[1], lugar[2], lugar[3]) + '">' + esc(v) + '</button>';
    });
    l.sort(porForca);
    var m = geo.moldura, W = m[0] + m[2], H = m[1] + m[3];
    return '<svg class="pl-setas" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + l.map(function (x) { return x.svg; }).join('') + '</svg>' + l.map(function (x) { return x.botao; }).join('');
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
  /* a fila embaixo do desenho com o que o painel acrescentou e ainda não foi desenhado — os mesmos botões (o mesmo toque: o mesmo
     atributo com o mesmo valor dos do desenho — valorRua, valorDoPredio), com o código inteiro escrito. '' = o desenho tem tudo */
  function extrasHtml(geo, ruas, pinta) {
    var f = foraDoDesenho(geo, ruas), o = pinta || {}, aP = o.atributoPredio || 'data-predio', aR = o.atributoRua || 'data-rua';
    var bs = f.ruas.map(function (rua) {
      var d = typeof o.rua === 'function' ? o.rua(rua) : null;
      if (!d) return '';
      return '<button type="button" class="pl-novo" ' + aR + '="' + esc(typeof o.valorRua === 'function' ? o.valorRua(rua) : rua) + '" aria-pressed="' + (d.marcado === 'mixed' ? 'mixed' : d.marcado === true) + '" title="' + esc(d.titulo || ('Rua ' + rua)) + '"><b>' + esc('Rua ' + rua) + '</b></button>';
    }).concat(f.predios.map(function (cod) {
      var d = typeof o.predio === 'function' ? o.predio(cod) : null;
      if (!d) return '';
      return '<button type="button" class="pl-novo q' + tomDe(d) + '" ' + aP + '="' + esc(valorDoPredio(o, cod)) + '" aria-pressed="' + (d.marcado === true) + '" title="' + esc(d.titulo || cod) + '"><b>' + esc(cod) + '</b>' + (d.valor ? '<small>' + esc(d.valor) + '</small>' : '') + '</button>';
    })).join('');
    return bs ? '<div class="pl-novos' + (o.classe ? ' ' + esc(o.classe) : '') + '"><span>Ainda fora do desenho:</span>' + bs + '</div>' : '';
  }

  /* ── como ver o mapa: desenhado como a planta, ou as ruas em fileiras (o de antes) — a escolha fica lembrada no aparelho ── */
  var MODOS = [['planta', '🗺️', 'planta', 'O galpão desenhado como na planta'], ['ruas', '☰', 'ruas', 'As ruas em fileiras, uma embaixo da outra']];
  /* (13/12) no 🚶 o outro mapa não são fileiras: é o QUADRO das passagens (a escolha lembrada é a mesma: "ruas" = "não é a planta") */
  var QUADRO = ['▦', 'quadro', 'O quadro das passagens: a linha é de onde saiu, a coluna pra onde foi'];
  function modoDe(v) { return v === 'ruas' ? 'ruas' : 'planta'; }
  /* `outro`: [ícone, nome, título] do mapa que não é a planta (sem ele: as fileiras) */
  function modosHtml(modo, outro) {
    var m = modoDe(modo), l = Array.isArray(outro) && outro.length === 3 ? [MODOS[0], ['ruas'].concat(outro)] : MODOS;
    return l.map(function (x) {
      return '<button type="button" data-mapa="' + x[0] + '" aria-pressed="' + (x[0] === m) + '" title="' + esc(x[3]) + '">' + x[1] + ' ' + x[2] + '</button>';
    }).join('');
  }

  /* 15/12 — O SENTIDO DE CADA RUA NO DESENHO (o dono, nas 📏 Medidas: "você está colocando, por exemplo, a rua A da esquerda para a
     direita, mas na nossa planta a rua é da direita para a esquerda. Para facilitar, você tinha que fazer esse mesmo fluxo"). Lido dos
     retângulos dos prédios: na rua que corre DEITADA no desenho (o lado com mais prédios anda mais de lado que de cima pra baixo),
     `inverte` = o 01 está à DIREITA (os números crescem pra esquerda) e `parEmCima` = o lado par está em cima do ímpar. A rua em pé
     no desenho (a J, a E, a K) e a de um prédio só ficam fora: nas fileiras, como sempre.
     → { 'A': { inverte: true, parEmCima: true }, 'G': { inverte: false, parEmCima: false }, … } */
  function sentidos(geo) {
    var por = {}, r = {};
    ((geo && geo.predios) || []).forEach(function (p) {
      var m = /^([A-Z]{1,2})-(\d{2})$/.exec(p[0]);
      if (m) (por[m[1]] = por[m[1]] || []).push({ n: Number(m[2]), x: p[1] + p[3] / 2, y: p[2] + p[4] / 2 });
    });
    var media = function (l, k) { return l.reduce(function (s, a) { return s + a[k]; }, 0) / l.length; };
    Object.keys(por).forEach(function (rua) {
      var l = por[rua], im = l.filter(function (a) { return a.n % 2 === 1; }), pa = l.filter(function (a) { return a.n % 2 === 0; });
      var lado = (im.length >= pa.length ? im : pa).slice().sort(function (a, b) { return a.n - b.n; });
      if (lado.length < 2) return;
      var dx = lado[lado.length - 1].x - lado[0].x, dy = lado[lado.length - 1].y - lado[0].y;
      if (Math.abs(dx) <= Math.abs(dy)) return;   /* (em pé no desenho) */
      r[rua] = { inverte: dx < 0, parEmCima: im.length > 0 && pa.length > 0 && media(pa, 'y') < media(im, 'y') };
    });
    return r;
  }

  /* as ruas que o desenho tem (a seta de uma rua que não está nele não é desenhada) */
  function ruasDoDesenho(geo) { return ((geo && geo.ruas) || []).map(function (r) { return r[0]; }); }

  var api = { sentidos: sentidos, geometria: geometria, fundo: fundo, escala: escala, transformacao: transformacao, letra: letra, cabe: cabe, escrito: escrito, botoesHtml: botoesHtml,
    caixaDaRua: caixaDaRua, setasHtml: setasHtml, ruasDoDesenho: ruasDoDesenho, QUADRO: QUADRO, largura: largura, foraDoDesenho: foraDoDesenho, extrasHtml: extrasHtml, modoDe: modoDe, modosHtml: modosHtml, ZOOM_MAX: ZOOM_MAX, LETRA_MIN: LETRA_MIN, CAMADA: CAMADA };
  if (NODE) module.exports = api;
  else raiz.RelatorioPlanta = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
