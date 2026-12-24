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

  /* 03/12 — O NÍVEL EM CHAPA (lib/galpao-planta: o admin marca um nível do porta-palete como chapa — um lugar só, o
     apartamento 01). Quantos lugares o nível `n` tem, e o texto curto pra dica do prédio (" · nível 02 em chapa") */
  function aptosNoNivel(p, n) { return p && p.chapas && p.chapas.indexOf(n) >= 0 ? 1 : (p ? p.aptos : 0); }
  function textoChapas(p) {
    var l = (p && p.chapas) || [];
    if (!l.length) return '';
    var ns = l.map(function (n) { return String(n).padStart(2, '0'); });
    return ' · ' + (ns.length === 1 ? 'nível ' + ns[0] : 'níveis ' + ns.slice(0, -1).join(', ') + ' e ' + ns[ns.length - 1]) + ' em chapa';
  }

  function celula(p, sel) {
    var marcado = (sel || []).indexOf(p.codigo) >= 0;
    var extra = p.tipo === 'palete' && p.aptos === 1 ? ' · 1 pal' : '';
    var dica = p.codigo + ': ' + p.niveis + ' níveis × ' + p.aptos + textoChapas(p) + ' = ' + p.posicoes + (p.posicoes === 1 ? ' posição' : ' posições');
    return '<button type="button" class="cel" data-predio="' + esc(p.codigo) + '" aria-pressed="' + marcado + '" title="' + esc(dica) + '">' +
      '<b>' + esc(p.codigo) + '</b><small>' + esc(p.niveis + ' nív' + extra) + '</small></button>';
  }
  /* `inv` (15/12): a rua corre da direita pra esquerda, como na planta — a fileira ganha a classe `inv` (a tela que pede o sentido
     põe `.cels.inv{flex-direction:row-reverse}`: o 01 fica à direita, do lado da entrada) */
  function lado(r, qual, sel, inv) {
    var l = r[qual];
    var nome = qual === 'impar' ? 'esquerda · ímpares' : 'direita · pares';
    if (!l.length) return '<div class="lado"><span class="vazio">' + esc(nome) + ': sem estrutura deste lado</span></div>';
    return '<div class="lado"><button type="button" class="lado-bt" data-grupo="' + esc(r.rua + ':' + qual) + '">' + esc(nome) + '</button>' +
      '<div class="cels' + (inv ? ' inv' : '') + '">' + l.map(function (p) { return celula(p, sel); }).join('') + '</div></div>';
  }

  /* o mapa inteiro em HTML (a tela põe no lugar e escuta os cliques pelos data-*).
     `sentidos` (15/12, opcional — relatorio-planta-galpao › sentidos): cada rua no MESMO sentido da planta (o dono: "na nossa planta
     a rua é da direita para a esquerda … você tinha que fazer esse mesmo fluxo") — `inverte`: a entrada à direita e o 01 do lado
     dela; `parEmCima`: o lado par em cima, como no desenho. Sem ele (os 🏷️ Endereços, os 📊 Relatórios), como sempre */
  function html(ruas, sel, sentidos) {
    return (ruas || []).map(function (r) {
      var s = (sentidos && sentidos[r.rua]) || {}, ordem = s.parEmCima ? ['par', 'impar'] : ['impar', 'par'];
      return '<section class="rua" data-rua="' + esc(r.rua) + '">' +
        '<div class="rua-cab"><b>RUA ' + esc(r.rua) + '</b><span>' + esc((r.sala ? 'mezanino' : r.tipo === 'estante' ? 'estante' : 'porta-palete') + ' · ' + r.posicoes + ' posições') + '</span>' +
        '<button type="button" class="rua-bt" data-grupo="' + esc(r.rua + ':todos') + '">rua inteira</button></div>' +
        lado(r, ordem[0], sel, s.inverte) +
        (s.inverte ? '<div class="corredor"><span>◀ RUA ' + esc(r.rua) + '</span><i aria-hidden="true"></i><span>◀ ENTRADA</span></div>'
          : '<div class="corredor"><span>ENTRADA ▶</span><i aria-hidden="true"></i><span>RUA ' + esc(r.rua) + ' ▶</span></div>') +
        lado(r, ordem[1], sel, s.inverte) +
        '</section>';
    }).join('');
  }

  /* ── o ZOOM da planta (01/12 — o dono, do celular: "faz um jeito de eu conseguir dar um zoom out na planta e ver o mapa
     todo; hoje só deixa dar zoom in"). `caber` = a escala que mostra o galpão inteiro na largura da tela. Sem escolha
     (zoom null) vale a automática de sempre: nunca abaixo de 55% (as letras somem) — rola de lado. Com escolha:
     'inteira' (acompanha a largura) ou um número entre `caber` e ZOOM_MAX. ── */
  var ZOOM_MAX = 1.6, ZOOM_PASSO = 1.25;
  /* 01/12 (6) — o dono, no notebook: "tenta fazer a planta caber na tela. sem precisar rolar pra baixo. tem como? e deixar
     ela mais larga também". A planta é um ESQUEMA (não está em escala), então dá pra mexer nas proporções sem mentir:
       · `ey` — ACHATA: as posições e as alturas encolhem (até ACHATA_MIN) pra ela caber na altura que a tela tem, com as
         letras no tamanho de sempre; só o que faltar depois disso é que encolhe tudo junto (`k`, letras incluídas);
       · `ex` — ESTICA: as posições e as larguras crescem (até ESTICA_MAX) pra ocupar a largura que sobra;
       · `caber` — a escala em que o galpão inteiro aparece: na largura E na altura (`alturaLivre`, de alturaLivre() aqui
         embaixo); pode passar do tamanho natural quando sobra tela (até ZOOM_MAX). Sem altura (0 = celular, ou janela
         baixa demais): só a largura, sem passar do natural e sem achatar — como era.
     Quem aplica `ex`/`ey` é o desenho passado pelo esticavel() (embaixo); as letras nunca deformam. */
  /* ACHATA_MIN = 0.87: medido no navegador — até aqui a linha de texto de cada caixa passa no máximo meio ponto da
     caixa (é entrelinha, não se vê); abaixo disso as estantes pequenas, de 2 linhas em 30 px, começam a vazar */
  var ESTICA_MAX = 1.6, ACHATA_MIN = 0.87, K_MIN = 0.55, FOLGA_FIM = 64, LARGURA_TELA_LARGA = 900;
  function escalaPlanta(largura, larguraDesenho, zoom, alturaLivre, alturaDesenho) {
    var naLargura = largura / larguraDesenho, v = alturaLivre > 0 && alturaDesenho > 0 ? alturaLivre / alturaDesenho : 0;
    var ey = v ? Math.max(ACHATA_MIN, Math.min(1, v)) : 1;
    var caber = v ? Math.min(ZOOM_MAX, naLargura, v / ey) : Math.min(1, naLargura);
    var k = zoom === 'inteira' ? caber : typeof zoom === 'number' && isFinite(zoom) ? Math.max(caber, Math.min(ZOOM_MAX, zoom)) : Math.max(K_MIN, caber);
    /* (largura 0 — a planta fora da tela — dá 0 ÷ 0 no esticar: fica 1, pra não ir um "NaN" pro desenho) */
    return { k: k, caber: caber, ex: Math.max(1, Math.min(ESTICA_MAX, naLargura / k)) || 1, ey: ey };
  }
  /* quanta ALTURA a planta pode ter pra aparecer inteira numa tela — só na TELA LARGA (o notebook; no celular e no
     tablet em pé a planta continua como era: 0). `topoNaPagina` = onde ela começa, contado do alto da PÁGINA (não da
     janela: rolar não muda a conta). Se ela cabe, legível, no que sobra da 1ª tela (embaixo do título, da busca e do
     submenu), é isso; senão, uma tela inteira só pra ela (a pessoa rola até a planta e vê o galpão todo); nem isso
     (janela baixinha): 0. "Legível" = achatada até o limite e na menor escala automática. FOLGA_FIM = o que fica
     embaixo dela (a legenda e a beirada do card) */
  function alturaLivre(alturaJanela, topoNaPagina, alturaDesenho, larguraJanela) {
    if (!(larguraJanela >= LARGURA_TELA_LARGA)) return 0;
    var minimo = K_MIN * ACHATA_MIN * alturaDesenho, resto = alturaJanela - topoNaPagina - FOLGA_FIM, inteira = alturaJanela - FOLGA_FIM;
    if (resto >= minimo) return resto;
    return inteira >= minimo ? inteira : 0;
  }
  /* o desenho da planta (planta-galpao.html: tudo posicionado em px) → o mesmo desenho com as POSIÇÕES e os TAMANHOS
     multiplicados por --ex (na horizontal: left, width) e --ey (na vertical: top, height) — 1 se ninguém disser. Quem
     monta a página passa o desenho por aqui, e a tela só muda as duas variáveis. Letra, borda, raio e traço ficam como
     estão: esticar e achatar não deformam o texto */
  var EIXO = { left: '--ex', width: '--ex', top: '--ey', height: '--ey' };
  function esticavel(html) {
    return String(html).replace(/(^|[\s;"])(left|width|top|height): (-?\d+(?:\.\d+)?)px/g, function (tudo, antes, prop, n) {
      return antes + prop + ': calc(var(' + EIXO[prop] + ', 1) * ' + n + 'px)';
    });
  }
  /* − / + a partir da escala que está na tela → o zoom novo (chegando na largura da tela vira 'inteira') */
  function passoZoom(k, caber, sentido) {
    var n = sentido === 'mais' ? k * ZOOM_PASSO : k / ZOOM_PASSO;
    if (n <= caber * 1.02) return 'inteira';
    return Math.min(ZOOM_MAX, Math.round(n * 100) / 100);
  }
  /* o que estava guardado no navegador → null (automático), 'inteira' ou o número */
  /* ── 02/12 — ZOOM DE PINÇA no celular. O dono: "não só dar zoom in e out clicando em + e −, teria como dar zoom fazendo
     pinça no mapa no celular, com os dedos aumentando e diminuindo o zoom?". Dois dedos em cima do mapa: abrir aumenta,
     fechar diminui — entre o "ver inteira" (o menor) e o ZOOM_MAX, os mesmos limites do − e do +. O ponto entre os dedos
     fica debaixo deles (a rolagem de lado acompanha o meio dos dedos, mesmo com um parado). Um dedo só continua rolando a página e tocando nos prédios. ── */
  /* a escala nova: a do começo do gesto × o quanto os dedos abriram (razao). null = gesto sem medida (não mexe) */
  function zoomPinca(k0, caber, razao) {
    var n = k0 * razao;
    if (!(k0 > 0) || !(razao > 0) || !isFinite(n)) return null;
    var z = Math.round(n * 100) / 100;
    return n <= caber * 1.02 ? 'inteira' : (z > ZOOM_MAX ? ZOOM_MAX : z);
  }
  /* a rolagem de lado que deixa debaixo dos dedos o mesmo ponto do desenho: ele estava a `noDesenho` px do começo do
     desenho (na escala k0) e a `naJanela` px da borda esquerda da área que rola */
  function rolagemPinca(noDesenho, naJanela, k0, k1) {
    if (!(k0 > 0) || !(k1 > 0)) return 0;
    return Math.max(0, Math.round(noDesenho * (k1 / k0) - naJanela));
  }
  var PINCA_FOLGA = 0.04;   /* dois dedos rolando a página quase parados não viram zoom: só depois de abrir/fechar 4% */
  /* liga a pinça na área que rola a planta. `o.escala()` → { k, caber, ex } de agora (ou null, a planta fora da tela);
     `o.por(zoom)` aplica e devolve a escala que ficou; `o.guardar()` roda uma vez, quando os dedos saem, se mudou */
  function ligarPinca(el, o) {
    var ini = null;
    function dist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy); }
    /* o meio dos dois dedos, contado da borda esquerda da área que rola */
    function meio(t) { return (t[0].clientX + t[1].clientX) / 2 - el.getBoundingClientRect().left; }
    /* quanto um px do desenho ocupa NA LARGURA da tela: a escala × o esticar pros lados (Codex #1065: na tela larga o
       desenho estica — `ex` — e o esticar muda junto com o zoom; só o `k` deixava o mapa escapar dos dedos lá) */
    function largura(e) { return e.k * (e.ex > 0 ? e.ex : 1); }
    /* ENCERRA o gesto — por qualquer caminho (os dedos saíram, o toque foi cancelado, entrou um terceiro dedo, começou
       outro gesto): o zoom que ele mudou é guardado antes de o estado sumir (Codex #1065: um terceiro dedo zerava o gesto
       e o zoom que estava na tela nunca era guardado) */
    function encerrar() {
      var mudou = ini && ini.mudou;
      ini = null;
      if (mudou) o.guardar();
    }
    el.addEventListener('touchstart', function (ev) {
      encerrar();
      if (!ev.touches || ev.touches.length !== 2) return;
      var e = o.escala(), d = dist(ev.touches);
      if (!e || !(d > 0)) return;
      ini = { d: d, k: e.k, caber: e.caber, larg: largura(e), noDesenho: el.scrollLeft + meio(ev.touches), mudou: false };
    }, { passive: true });
    el.addEventListener('touchmove', function (ev) {
      if (!ini || !ev.touches || ev.touches.length !== 2) return;
      var razao = dist(ev.touches) / ini.d;
      if (!ini.mudou && Math.abs(razao - 1) < PINCA_FOLGA) return;
      ev.preventDefault();   /* é zoom do mapa: o navegador não amplia a página junto */
      var z = zoomPinca(ini.k, ini.caber, razao);
      if (z == null) return;
      var e = o.por(z);
      if (!e) return;
      /* o ponto do desenho que estava entre os dedos no começo fica debaixo do meio deles DE AGORA (Codex #1065: com um
         dedo parado e o outro andando o meio anda junto; ancorar no meio do começo deixava o mapa fugir dos dedos) */
      el.scrollLeft = rolagemPinca(ini.noDesenho, meio(ev.touches), ini.larg, largura(e));
      ini.mudou = true;
    }, { passive: false });
    function fim(ev) { if (ini && !(ev.touches && ev.touches.length >= 2)) encerrar(); }
    el.addEventListener('touchend', fim); el.addEventListener('touchcancel', fim);
  }
  function lerZoom(guardado) {
    if (guardado === 'inteira') return 'inteira';
    var n = guardado == null || guardado === '' ? NaN : Number(guardado);
    return isFinite(n) && n > 0 ? n : null;
  }

  /* ── 01/12 (7) — GERAR POR FAIXA COM LISTAS. O dono: "Prédio de: até prédio. Faz também selecionando dropdown. Mesma
     coisa níveis. Enfim, esse gerar por faixa, faz sendo tudo lista selecionável". Cada lista mostra primeiro o que a
     PLANTA tem (da rua escolhida: os prédios dela; dos prédios escolhidos: os níveis e quantos por nível) e depois o
     resto que o servidor aceita (até FAIXA_MAX — lib/galpao-enderecos.gerarFaixa), como "fora da planta": o galpão pode
     ganhar um prédio antes de a planta ser redesenhada. Rua que não está na planta: a opção RUA_OUTRA, a única coisa
     que ainda se digita. Aqui só as contas e o texto das listas; quem põe na tela é o faixaMudou() dos Endereços. ── */
  var FAIXA_MAX = 99, RUA_OUTRA = '+';
  /* sem planta pra dizer (rua de fora, prédio de fora): o padrão da estrutura, o de sempre do formulário */
  var PADRAO_FAIXA = { palete: { nivelAte: 4, aptos: 2 }, estante: { nivelAte: 6, aptos: 1 } };
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  function ateN(de, ate) { var l = []; for (var i = de; i <= ate; i++) l.push(i); return l; }
  /* (22/12) `min`: o menor que vale — 1 (o nível, quantos por nível); o PRÉDIO passa 0: o prédio 00 existe (o C-00, o palete no chão
     antes do C-01 — lib/galpao-planta) */
  function numFaixa(v, padrao, min) { var n = v === '' || v == null ? NaN : Number(v); return n >= (min === 0 ? 0 : 1) && n <= FAIXA_MAX && Math.floor(n) === n ? n : padrao; }
  /* o par "de / até" depois de mexer num dos dois: quem foi mexido fica; o outro acompanha se ficou do lado errado */
  function parFaixa(de, ate, mexeu, min) {
    de = numFaixa(de, 1, min); ate = numFaixa(ate, de, min);
    if (ate < de) { if (mexeu === 'ate') de = ate; else ate = de; }
    return [de, ate];
  }
  /* escolha = { rua, tipo (só vale em rua fora da planta), predioDe, predioAte, lado } → o que cada lista mostra, o
     padrão dos níveis e a frase que diz de onde ele veio. predioDe/predioAte vazios = o 1º prédio da rua */
  function listasFaixa(ruas, escolha) {
    var e = escolha || {};
    var rua = String(e.rua == null ? '' : e.rua).trim().toUpperCase();
    var r = (ruas || []).filter(function (x) { return x.rua === rua; })[0] || null;
    var tipo = r ? r.tipo : e.tipo === 'estante' ? 'estante' : 'palete';
    var todos = r ? r.impar.concat(r.par).sort(function (a, b) { return a.predio - b.predio; }) : [];
    var nums = todos.map(function (p) { return p.predio; });
    var min = nums.length && nums[0] === 0 ? 0 : 1;   /* (22/12) o prédio 00 só vale na rua que TEM um na planta (a C: o C-00); nas outras, 0 continua sendo "vazio" */
    var par = parFaixa(numFaixa(e.predioDe, nums.length ? nums[0] : 1, min), e.predioAte, 'de', min), pDe = par[0], pAte = par[1];
    var lado = e.lado === 'impar' || e.lado === 'par' ? e.lado : 'todos';
    var daPlanta = [], fora = [], n = 0;
    for (var p = pDe; p <= pAte; p++) {
      var q = todos[nums.indexOf(p)];
      /* (22/12, Codex #1463) o lado do prédio é o da PLANTA quando ela conhece o prédio (o C-00 é do esquerdo, e 0 é par na conta) */
      if (lado !== 'todos' && (q ? q.lado : p % 2 === 0 ? 'par' : 'impar') !== lado) continue;
      n++;
      if (q) daPlanta.push(q); else fora.push(rua + '-' + dois(p));
    }
    /* 02/12 — prédio de outra estrutura que a da rua (o D-22, estante na rua D de porta-palete): a faixa só com ele (ou só
       com prédios da mesma estrutura) é da estrutura DELES; misturada, fica a da rua e a dica avisa quais saem no formato errado */
    var outros = r ? daPlanta.filter(function (x) { return x.tipo !== r.tipo; }) : [];
    if (outros.length && outros.length === daPlanta.length && daPlanta.every(function (x) { return x.tipo === daPlanta[0].tipo; })) { tipo = daPlanta[0].tipo; outros = []; }
    var nv = daPlanta.map(function (x) { return x.niveis; }), ap = daPlanta.map(function (x) { return x.aptos; });
    var nMin = nv.length ? Math.min.apply(null, nv) : 0, nMax = nv.length ? Math.max.apply(null, nv) : 0;
    var aMin = ap.length ? Math.min.apply(null, ap) : 0, aMax = ap.length ? Math.max.apply(null, ap) : 0;
    var u = tipo === 'estante' ? [' bandeja', ' bandejas', ' lugar por bandeja', ' lugares por bandeja'] : [' nível', ' níveis', ' palete por nível', ' paletes por nível'];
    var conta = function (k, um, varios) { return k + (k === 1 ? um : varios); };
    var codsFora = fora.slice(0, 4).join(', ') + (fora.length > 4 ? ' e mais ' + (fora.length - 4) : '');
    var dica = '';
    if (!rua) dica = '';
    else if (!r) dica = 'A rua ' + rua + ' não está na planta do galpão: confira os níveis e quantos por nível antes de imprimir.';
    else if (!n) dica = 'Nenhum prédio nessa faixa: confira o lado (pares / ímpares).';
    else if (!daPlanta.length) dica = 'Fora da planta: ' + codsFora + '. Confira os níveis e quantos por nível antes de imprimir.';
    else {
      var quem = daPlanta.length === 1 ? 'o ' + daPlanta[0].codigo + ' tem ' : daPlanta[0].codigo + ' a ' + daPlanta[daPlanta.length - 1].codigo + ' (' + daPlanta.length + ' prédios) têm ';
      dica = nMin === nMax && aMin === aMax
        ? 'Pela planta, ' + quem + conta(nMax, u[0], u[1]) + ' e ' + conta(aMax, u[2], u[3]) + '.'
        : 'Pela planta, os ' + daPlanta.length + ' prédios escolhidos não são iguais (' + (nMin === nMax ? conta(nMax, u[0], u[1]) : 'de ' + nMin + ' a ' + nMax + u[1]) + '; ' +
          (aMin === aMax ? conta(aMax, u[2], u[3]) : 'de ' + aMin + ' a ' + aMax + u[3]) + '): as listas vêm com o que TODOS têm. Pra cada um sair do tamanho dele, use o 🗺️ mapa aqui em cima.';
      if (fora.length) dica += ' Fora da planta: ' + codsFora + '.';
      if (outros.length) dica += ' Atenção: ' + outros.map(function (x) { return x.codigo; }).join(', ') + (outros.length === 1 ? ' é ' : ' são ') + (outros[0].tipo === 'estante' ? 'estante' : 'porta-palete') + ' — pra sair no formato dele, use o 🗺️ mapa aqui em cima.';
    }
    return {
      rua: rua, naPlanta: !!r, tipo: tipo, predioDe: pDe, predioAte: pAte,
      predios: { planta: nums, fora: ateN(1, FAIXA_MAX).filter(function (k) { return nums.indexOf(k) < 0; }) },
      niveis: { planta: ateN(1, nMax), fora: ateN(nMax + 1, FAIXA_MAX) },
      aptos: { planta: ateN(1, aMax), fora: ateN(aMax + 1, FAIXA_MAX) },
      padrao: { nivelAte: nMin || PADRAO_FAIXA[tipo].nivelAte, aptos: aMin || PADRAO_FAIXA[tipo].aptos },
      dica: dica,
    };
  }
  /* as <option> de uma lista de números: o que a planta tem em cima, o resto embaixo (sem planta: uma lista só).
     `semZero` = a contagem ("2 por nível"); sem ele, o número como sai no endereço ("02") */
  function opcoesFaixa(lista, semZero) {
    var op = function (k) { return '<option value="' + k + '">' + (semZero ? k : dois(k)) + '</option>'; };
    if (!lista.planta.length) return lista.fora.map(op).join('');
    return '<optgroup label="Na planta">' + lista.planta.map(op).join('') + '</optgroup>' +
      (lista.fora.length ? '<optgroup label="Fora da planta">' + lista.fora.map(op).join('') + '</optgroup>' : '');
  }
  /* a lista das ruas: nenhuma escolhida, as da planta (com a estrutura e quantos prédios) e a "outra" */
  function opcoesRuas(ruas) {
    return '<option value="">— escolha a rua —</option>' + (ruas || []).map(function (r) {
      var k = r.impar.length + r.par.length;
      return '<option value="' + esc(r.rua) + '">' + esc(r.rua) + ' · ' + (r.sala ? 'mezanino' : r.tipo === 'estante' ? 'estante' : 'porta-palete') + ' (' + k + (k === 1 ? ' prédio' : ' prédios') + ')</option>';
    }).join('') + '<option value="' + RUA_OUTRA + '">✏️ Outra rua (digitar)…</option>';
  }

  /* ── 02/12 — A PLANTA MUDADA PELO PAINEL NO DESENHO. O desenho (planta-galpao.html) foi feito com os níveis medidos; o
     dono passou a mudar a planta pela tela (lib/galpao-planta-ajustes). Cada rótulo de prédio tem data-rotulo="<prédio>"
     (scripts/gerar-planta-tela.js) e aqui o "N níveis" (ou "N<br>níveis", "N nív") e os paletes viram os da planta de
     agora — o desenho nunca mostra um número que já não vale. Paletes só aparecem fora do padrão (porta-palete ≠ 2,
     estante ≠ 1), como o "1 palete" do B-01. Mesmo rótulo duas vezes dá o mesmo texto. ── */
  var RX_NIVEIS = /(\d+)((?:\s|<br>)+)(níveis|nível|nív)/;
  var RX_PALETES = /<br>\d+(?:\s|<br>)(?:paletes|palete|lugares|lugar)/;
  function rotuloHtml(html, p) {
    var h = String(html == null ? '' : html), m = RX_NIVEIS.exec(h);
    if (!m || !p || !(p.niveis >= 1)) return h;
    var palavra = m[3] === 'nív' ? 'nív' : (p.niveis === 1 ? 'nível' : 'níveis'), niv = p.niveis + m[2] + palavra;
    h = h.slice(0, m.index) + niv + h.slice(m.index + m[0].length);
    var fim = m.index + niv.length, resto = h.slice(fim), mp = RX_PALETES.exec(resto);
    if (mp && mp.index === 0) resto = resto.slice(mp[0].length);   /* o "1 palete" que estava (logo depois dos níveis) sai… */
    var padrao = p.tipo === 'estante' ? 1 : 2;
    if (p.aptos !== padrao && p.sala !== true) {   /* (a parede do mezanino não tem palete) */   /* …e volta o de agora, se foge do padrão */
      var nome = p.tipo === 'estante' ? (p.aptos === 1 ? 'lugar' : 'lugares') : (p.aptos === 1 ? 'palete' : 'paletes');
      resto = '<br>' + p.aptos + (/<br>/.test(m[2]) ? '<br>' : ' ') + nome + resto;
    }
    return h.slice(0, fim) + resto;
  }
  /* reescreve os rótulos do desenho que está na tela (raiz = o elemento com a planta) → quantos mudaram */
  function rotular(raiz, ruas) {
    if (!raiz || typeof raiz.querySelectorAll !== 'function') return 0;
    var por = {}, n = 0;
    (ruas || []).forEach(function (r) { r.impar.concat(r.par).forEach(function (p) { por[p.codigo] = p; }); });
    Array.prototype.forEach.call(raiz.querySelectorAll('[data-rotulo]'), function (el) {
      var p = por[el.getAttribute('data-rotulo')];
      if (!p) return;
      var novo = rotuloHtml(el.innerHTML, p);
      if (novo !== el.innerHTML) { el.innerHTML = novo; n++; }
    });
    return n;
  }
  /* 02/12 — A ÁREA DE DEFEITO no desenho e na lista (lib/galpao-planta › ehDefeito; o J-13, e o que o admin ligar): o
     botão do prédio ganha a classe pl-defeito (cada tela pinta) e o título diz; o que deixou de ser perde. → quantos são
     05/12: o prédio com só ALGUMAS posições de defeito (p.defeitoPos) ganha a pl-defeito-parte e o título diz quantas (não
     conta no número: o prédio não é todo de defeito) */
  function marcarDefeito(raiz, ruas) {
    if (!raiz || typeof raiz.querySelectorAll !== 'function') return 0;
    var por = {}, n = 0;
    (ruas || []).forEach(function (r) { r.impar.concat(r.par).forEach(function (p) { por[p.codigo] = p; }); });
    Array.prototype.forEach.call(raiz.querySelectorAll('[data-predio]'), function (el) {
      var p = por[el.getAttribute('data-predio')], d = !!(p && p.defeito), t = el.getAttribute('title') || '';
      var k = !d && p && p.defeitoPos ? p.defeitoPos.length : 0;
      el.classList.toggle('pl-defeito', d);
      el.classList.toggle('pl-defeito-parte', k > 0);
      t = t.replace(/ · 🛠️ área de defeito( em \d+ posiç(ão|ões))?$/, '');
      if (d) { t += ' · 🛠️ área de defeito'; n++; }
      else if (k) t += ' · 🛠️ área de defeito em ' + k + (k === 1 ? ' posição' : ' posições');
      if (t) el.setAttribute('title', t);
    });
    return n;
  }
  /* os prédios que o PAINEL acrescentou não estão no desenho: uma fila de botões embaixo dele, com o mesmo data-predio
     (quem escuta o clique do desenho escuta este também). '' = nenhum */
  function novosHtml(ruas, sel) {
    var l = [];
    (ruas || []).forEach(function (r) { r.impar.concat(r.par).forEach(function (p) { if (p.novo) l.push(p); }); });
    if (!l.length) return '';
    return '<div class="pl-novos"><span>Prédios acrescentados pelo painel (ainda fora do desenho):</span>' + l.map(function (p) {
      var padrao = p.tipo === 'estante' ? 1 : 2;
      return '<button type="button" class="pl-novo" data-predio="' + esc(p.codigo) + '" aria-pressed="' + ((sel || []).indexOf(p.codigo) >= 0) + '">' +
        '<b>' + esc(p.codigo) + '</b> ' + p.niveis + ' nív' + (p.aptos !== padrao ? ' · ' + p.aptos + (p.tipo === 'estante' ? ' lug' : ' pal') : '') + '</button>';
    }).join('') + '</div>';
  }

  /* 20/12 (passo 6e2a do docs/NORTE-ESTOQUE-INTELIGENTE.md, D1 — o dono: "Você marca uma vez no desenho da planta onde ficam a
     bancada de embalagem e a doca") — 🧰 A BANCADA e 🚚 A DOCA no desenho da planta.
     O toque na tela → o ponto no DESENHO (px do planta-galpao.html, antes do esticar e do zoom): `caixa` é o retângulo do
     .pl-desenho na janela (getBoundingClientRect: já com o zoom e o esticar) e `larg`/`alt`, o tamanho do desenho em px sem
     esticar (1587 × 1123). Fora do desenho, ou sem medida → null */
  function pontoDoToque(cx, cy, caixa, larg, alt) {
    if (!caixa || !(caixa.width > 0) || !(caixa.height > 0) || !(larg > 0) || !(alt > 0)) return null;
    var x = Math.round((cx - caixa.left) * larg / caixa.width), y = Math.round((cy - caixa.top) * alt / caixa.height);
    if (!isFinite(x) || !isFinite(y) || x < 0 || y < 0 || x > larg || y > alt) return null;
    return { x: x, y: y };
  }
  var MARCOS = { bancada: { ic: '🧰', nome: 'bancada' }, doca: { ic: '🚚', nome: 'doca' } };
  /* as marcas no desenho que está na tela (raiz = o elemento com a planta): uma etiqueta por marca no ponto dela, que estica
     junto com o desenho (--ex, --ey); a que não veio sai. Não pega o toque (o prédio embaixo continua tocável). → quantas */
  function marcarMarcos(raiz, marcos) {
    var d = raiz && typeof raiz.querySelector === 'function' ? raiz.querySelector('.pl-desenho') : null;
    if (!d) return 0;
    var n = 0;
    Object.keys(MARCOS).forEach(function (k) {
      var el = d.querySelector('[data-marco="' + k + '"]'), p = marcos && marcos[k];
      if (!p || !isFinite(p.x) || !isFinite(p.y)) { if (el) el.parentNode.removeChild(el); return; }
      if (!el) { el = d.ownerDocument.createElement('span'); el.setAttribute('data-marco', k); el.className = 'pl-marco'; d.appendChild(el); }
      el.textContent = MARCOS[k].ic + ' ' + MARCOS[k].nome;
      el.setAttribute('role', 'img'); el.setAttribute('aria-label', MARCOS[k].nome === 'bancada' ? 'bancada de embalagem' : 'doca de entrada');
      el.style.left = 'calc(var(--ex, 1) * ' + Number(p.x) + 'px)'; el.style.top = 'calc(var(--ey, 1) * ' + Number(p.y) + 'px)';
      n++;
    });
    return n;
  }

  /* 03/12 — o − + ⤢ do canto do mapa e o ▲ ⌂ ▼ do canto da tela (o dono, com o print do mapa com zoom no celular: "cuidado
     pra nao conflitar os botões ali da direita embaixo no canto da tela … Veja q acabaram se sobrepondo"). Os retângulos
     são os da janela ({ left, right, top, bottom }). Com os dois na mesma faixa (um em cima do outro, de lado) e o zoom
     chegando na altura do ▲ ⌂ ▼ — ou mais embaixo, fora da tela —, quanto o zoom SOBE pra ficar DESVIO_FOLGA px acima
     dele; no máximo até o alto do mapa (`casa`), pra nunca sair de cima do mapa. Fora disso: 0 */
  var DESVIO_FOLGA = 6;
  function subidaZoom(zoom, nav, casa) {
    if (!zoom || !nav || !casa) return 0;
    if (!(zoom.left < nav.right && nav.left < zoom.right)) return 0;   /* lado a lado: não se encostam em altura nenhuma */
    var falta = zoom.bottom - (nav.top - DESVIO_FOLGA);
    if (!(falta > 0)) return 0;
    var ate = zoom.top - (casa.top + 4);
    return Math.max(0, Math.min(falta, ate));
  }
  var api = { grupo: grupo, alternar: alternar, marcarGrupo: marcarGrupo, resumo: resumo, texto: texto, html: html, tamanhoPadrao: tamanhoPadrao,
    escalaPlanta: escalaPlanta, alturaLivre: alturaLivre, esticavel: esticavel, passoZoom: passoZoom, lerZoom: lerZoom, subidaZoom: subidaZoom, DESVIO_FOLGA: DESVIO_FOLGA, zoomPinca: zoomPinca, rolagemPinca: rolagemPinca, ligarPinca: ligarPinca, PINCA_FOLGA: PINCA_FOLGA, ZOOM_MAX: ZOOM_MAX, ESTICA_MAX: ESTICA_MAX, ACHATA_MIN: ACHATA_MIN,
    listasFaixa: listasFaixa, parFaixa: parFaixa, opcoesFaixa: opcoesFaixa, opcoesRuas: opcoesRuas, FAIXA_MAX: FAIXA_MAX, RUA_OUTRA: RUA_OUTRA,
    rotuloHtml: rotuloHtml, rotular: rotular, novosHtml: novosHtml, marcarDefeito: marcarDefeito, aptosNoNivel: aptosNoNivel, textoChapas: textoChapas,
    pontoDoToque: pontoDoToque, marcarMarcos: marcarMarcos };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.MapaGalpao = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
