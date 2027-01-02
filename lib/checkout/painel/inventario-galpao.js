/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   O INVENTÁRIO DO GALPÃO NA 📍 LOCALIZAÇÃO (01/12/2026) — roda no NAVEGADOR (a tela injeta este arquivo) e no Node (os
   testes). O dono: "o funcionário vai abrir a planta de endereço, vai clicar no A-02, e consegue ver os níveis, os
   apartamentos ou tudo… tudo que tem num prédio, ou tudo que tem de SKU e quantidade num nível, ou tudo que tem num
   apartamento específico num nível… não deixando as outras opções também: a bipagem da localização, selecionando numa
   listagem, ou do mapa".

   Aqui só as peças puras: o índice do que está contado (por posição e por prédio, a partir do GET
   <prefixo>/localizacao-tudo), o PRÉDIO DESENHADO DE FRENTE (nível de cima em cima, apartamento 01 à esquerda — como o
   estoquista vê a estrutura), a lista do que tem num prédio/nível/rua, o "todo o estoque", as listas de escolher e a
   leitura do que foi bipado ou digitado. Lançar, mover e tirar continuam na posição aberta da Localização.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  /* a FOTO do produto (quadradinho com a imagem de fundo): só endereço http/https vira imagem; o resto, o quadro vazio */
  function foto(url, cls) {
    var ok = /^https?:\/\//i.test(String(url || ''));
    return '<div class="foto' + (ok ? '' : ' vazia') + (cls ? ' ' + cls : '') + '"' + (ok ? ' style="background-image:url(&quot;' + esc(String(url).replace(/["\\()]/g, encodeURIComponent)) + '&quot;)"' : '') + '></div>';
  }
  /* Cada botão leva os dados do próprio produto, mesmo depois de filtrar ou trocar de posição. (10/12, v139: o PRODUTO PAI não
     tem etiqueta — a etiqueta é dos filhos da grade) */
  function botaoEtiqueta(p) {
    if (!p || p.pai || p.kit || (!p.sku && !p.ean)) return '';   /* (10/12, v141: nem a do KIT — no WMS, a etiqueta é dos produtos dele) */
    return '<button type="button" class="etq-produto" data-acao="etiqueta" data-sku="' + esc(p.sku || '') +
      '" data-ean="' + esc(p.ean || '') + '" data-nome="' + esc(p.nome || '') + (p.empresa ? '" data-empresa="' + esc(p.empresa) : '') + '" aria-label="Imprimir etiqueta de ' +
      esc(p.sku || p.ean) + '">🏷️ Imprimir etiqueta</button>';
  }
  /* 10/12 (WMS v139) — O PRODUTO PAI (grade) não se lança nem tem etiqueta (o dono: "Já avisa antes ESTE É PRODUTO PAI, NÃO PODE
     TER LANÇAMENTO … dar as opções da grade pro funcionário escolher, mostrar quais são os produtos filho"; o servidor manda o
     pai com `pai` e a `grade` — lib/checkout/rotas-catalogo). → null (não é pai) | { aviso, grade (os filhos, com a dona do pai e
     `grade_de` — o SKU do pai: o filho tocado não se confere com o código lido, que era o do pai — Codex #1213), skus } */
  /* (10/12, v141) e o KIT, do mesmo jeito: o servidor manda `kit` e, na `grade`, os produtos dele com `qtd_no_kit` — o aviso diz
     quantos de cada vão no kit. `ondeEsta`: o aviso do 🔎 Onde está */
  function gradeDoPai(p) {
    if (!p || !(p.pai || p.kit)) return null;
    var g = (Array.isArray(p.grade) ? p.grade : []).filter(function (x) { return x && x.sku && !x.pai && !x.kit; }).map(function (x) {
      return Object.assign({}, x, p.empresa ? { empresa: p.empresa, empresa_nome: p.empresa_nome } : {}, { grade_de: String(p.sku || ''), grade_tipo: p.pai ? 'pai' : 'kit' });
    });
    var mais = Number(p.grade_total) > g.length ? ' (' + g.length + ' de ' + p.grade_total + ')' : '';
    var skus = g.map(function (x) { return x.sku; }).join(', ');
    if (p.pai) return { aviso: '⛔ ' + (p.sku || '') + ' É PRODUTO PAI — NÃO PODE TER LANÇAMENTO nem etiqueta. ' + (g.length ? 'Toque na variação' + mais + ':' : 'Digite o SKU da variação.'),
      grade: g, skus: skus, ondeEsta: '⛔ ' + (p.sku || '') + ' É PRODUTO PAI (grade) — o estoque e a etiqueta são das variações' + (skus ? ': ' + skus : '') };
    var noKit = g.map(function (x) { return (Number(x.qtd_no_kit) || 1) + '× ' + x.sku; }).join(', ');
    return { aviso: '⛔ ' + (p.sku || '') + ' É KIT — NÃO PODE TER LANÇAMENTO nem etiqueta. ' + (g.length ? 'No kit: ' + noKit + '. Toque no produto' + mais + ':' : 'Digite o SKU de um produto do kit.'),
      grade: g, skus: skus, ondeEsta: '⛔ ' + (p.sku || '') + ' É KIT — o estoque e a etiqueta são dos produtos dele' + (noKit ? ': ' + noKit : '') };
  }
  /* 28/12 — O KIT BIPADO CONTA (o dono, com o print do 10-PA-80x28 barrado: "libera de poder bipar kit"; "ter atenção se o sistema vai
     entender que ao bipar um EAN de kit, ele consiga saber que é uma estrutura e tem um produto que o forma"). O estoque segue sendo do
     produto (o kit não tem saldo no Bling): a pessoa conta os PACOTES e o que se grava são as PEÇAS. Só o kit de UM produto, com o Bling
     dizendo quantos vão nele; o de produtos diferentes, ou sem essa quantidade, continua no toque (gradeDoPai).
     → null | o produto do kit, com `pacote`: { sku, nome, ean, ean_bling (os do kit: é o que se bipa), pecas } */
  function kitDeUm(p) {
    var g = p && p.kit ? gradeDoPai(p).grade : [], x = g[0];
    if (g.length !== 1 || Number(p.grade_total) !== 1 || x.qtd_no_kit_nao_dita || !(Number.isInteger(x.qtd_no_kit) && x.qtd_no_kit > 0)) return null;
    return Object.assign({}, x, { pacote: { sku: p.sku, nome: p.nome, ean: p.ean, ean_bling: p.ean_bling, img: p.img, pecas: x.qtd_no_kit } });
  }
  function pecas(n) { return n + (n === 1 ? ' peça' : ' peças'); }
  function kits(n) { return n + (n === 1 ? ' kit' : ' kits'); }
  /* 31/12 — O KIT BIPADO NA CARA. O dono, com o EAN do pacote de 100 lixas (kit de 20 × o pacote de 5) que abria o produto de 5 sem deixar claro que o bipado era o KIT:
     "vc vai confundir o estoquista … mostra como 5 peças, o estoquista vai contar tudo errado. Tem q ser mais similar ao checkout offline qdo tem kit. pra ficar fácil do
     estoquista bater o olho, e saber que aquele determinado EAN é do kit. Logo, se é um EAN de 100 unidades, e no estoque tem 500 unidades, ele vai lançar o valor 5."
     A conta já saía certa (5 × 20 = 100 do produto); o que faltava era a tela dizer. A faixa do kit, como no checkout (a etiqueta KIT, a foto, o nome, o SKU e o EAN DELE), e
     de que ele é feito: 1 kit = N × o produto. `p`: o produto do kit, com `pacote` (kitDeUm) → HTML | '' */
  function faixaDoKit(p) {
    var k = p && p.pacote; if (!k) return '';
    var ean = k.ean_bling || k.ean || '';
    return '<div class="kit-bipado"><div class="kb-kit">' + foto(k.img) + '<div class="kb-txt"><span class="ktag">KIT</span>' + esc(k.nome || k.sku) +
      '<div class="ids">SKU ' + esc(k.sku) + (ean ? ' · <span class="ean-cod">EAN ' + esc(ean) + '</span>' : '') + '</div></div></div>' +
      '<div class="kb-de">1 kit = <b>' + k.pecas + ' × ' + esc(p.sku) + '</b>: o estoque fica nele (abaixo), em peças.</div></div>';
  }
  /* a conta do que o estoquista digitou, à vista ANTES de lançar ("5 kits × 20 = 100 peças do 5x…") → texto | '' (sem um número que sirva) */
  function contaDoKit(p, v) {
    var k = p && p.pacote, t = String(v == null ? '' : v).trim(); if (!k || !/^\d{1,6}$/.test(t)) return '';
    return kits(Number(t)) + ' × ' + k.pecas + ' = ' + pecas(Number(t) * k.pecas) + ' do ' + p.sku;
  }
  /* 10/12 (WMS v141) — o produto tocado no KIT, na hora de lançar: o OK num aviso (o dono: "qdo for confirmar, mostrar um bannerzinho
     do sistema dizendo q o item a ser cadastrado é o X, SKU tal, EAN tal. e nao o KIT. Pra ele confirmar no OK") → null (não veio
     de um kit) | { tipo, titulo, html (o texto; a tela põe o produto em cima), sim } */
  function confirmaDoKit(p, pacotes) {
    if (!p || p.grade_tipo !== 'kit' || !p.grade_de) return null;
    var ean = p.ean_bling || p.ean || '';
    return { tipo: 'atencao', titulo: '📦 Confere o produto', sim: '✅ OK, é este',
      html: (p.pacote ? '<p><b>' + kits(pacotes) + ' × ' + p.pacote.pecas + ' = ' + pecas(pacotes * p.pacote.pecas) + '</b></p>' : '') + '<p>O item a ser cadastrado é <b>' + esc(p.nome || p.sku) + '</b> — SKU <b>' + esc(p.sku) + '</b>' + (ean ? ', EAN <b>' + esc(ean) + '</b>' : '') +
        '. <b>Não o kit ' + esc(p.grade_de) + '.</b></p>' };
  }
  function dois(n) { return String(n).padStart(2, '0'); }
  function un(n) { return n + ' un.'; }
  /* 02/12 — o SELO da empresa: o produto que é da VIZINHA no galpão (lib/checkout/galpao-vizinha) leva o nome dela na
     frente do SKU, em todo lugar que ele aparece.
     04/12 — e o DAQUI também (o dono: "e o tagzinho da GIRASSOL … dizendo que aparecia um tag nos produtos GOOD. pq no da
     girassol não aparece?"): com o galpão dividido com a vizinha, TODO produto leva o selo da dona — na tela da Girassol e
     na da GOOD, o mesmo selo no mesmo produto. A tela diz de quem ela é (casa(), com o que a rota mandou); sem vizinha, a
     tela não diz e o produto daqui segue sem selo. `data-emp` é a dona (a cor do selo é da empresa, não de quem está logado) */
  var CASA = null;
  function casa(c) { CASA = c && c.id && c.nome ? { id: String(c.id), nome: String(c.nome) } : null; return CASA; }
  function selo(x) {
    if (!x) return '';
    var dona = x.empresa ? { id: x.empresa, nome: x.empresa_nome || x.empresa } : CASA;
    if (!dona) return '';
    return '<span class="selo-emp" data-emp="' + esc(String(dona.id).toLowerCase()) + '" title="produto da ' + esc(dona.nome) + '">' + esc(dona.nome) + '</span> ';
  }
  /* o mesmo SKU nas duas empresas são DOIS produtos (EAN, nome e dona diferentes): tudo que procura ou conta por SKU usa
     esta chave — a dona + o SKU sem diferença de caixa (Codex #1073) */
  function chaveDona(x) { return String((x && x.empresa) || '') + '|' + String((x && x.sku) || '').toUpperCase(); }
  function skus(n) { return n + (n === 1 ? ' SKU' : ' SKUs'); }

  /* 'A-02-03-01' → 'A-02' (o prédio da posição) */
  function predioDe(codigo) {
    var m = /^([A-Z]{1,2}-\d{2})-\d{2}-\d{2}$/.exec(String(codigo || ''));
    return m ? m[1] : null;
  }

  /* os produtos contados (GET <prefixo>/localizacao-tudo) → { produtos, porEnd: { 'A-02-03-01': [item…] },
     porPredio: { 'A-02': { skus, unidades, posicoes } } } — item = { sku, nome, ean, img, qtd, contado_em, contado_por } */
  function indexar(produtos) {
    var porEnd = {}, porPredio = {}, lista = [];
    (Array.isArray(produtos) ? produtos : []).forEach(function (p) {
      if (!p || !p.sku || !Array.isArray(p.locais)) return;
      lista.push(p);
      p.locais.forEach(function (l) {
        if (!l || !(l.qtd > 0)) return;
        var it = { sku: p.sku, nome: p.nome || null, ean: p.ean || null, img: p.img || null, qtd: l.qtd, contado_em: l.contado_em || null, contado_por: l.contado_por || null };
        if ('kg' in p) it.kg = p.kg > 0 ? p.kg : null;   /* (12/12: o peso de uma peça — sem o campo, os pesos não leram: não se sabe) */
        if ('m3' in p) it.m3 = p.m3 > 0 ? p.m3 : null;   /* (12/12: o volume de uma peça — sem o campo, a tabela do Bling não leu) */
        if (l.volume && typeof l.volume === 'object') it.volume = { m3: l.volume.m3 > 0 ? l.volume.m3 : 0, falta: l.volume.falta === true };   /* (12/12: o volume do que está ali — a caixa master pela 📏 dela) */
        if ('custo' in p) it.custo = p.custo > 0 ? p.custo : null;   /* (12/12: o custo de uma peça — só vem pro admin) */
        if (p.empresa) { it.empresa = p.empresa; it.empresa_nome = p.empresa_nome || p.empresa; }
        if (p.do_volume) it.do_volume = p.do_volume;   /* (22/12: a caixa 2+ de um produto em mais de um volume — não é custo a mais) */
        (porEnd[l.endereco] || (porEnd[l.endereco] = [])).push(it);
      });
    });
    Object.keys(porEnd).forEach(function (end) {
      porEnd[end].sort(function (a, b) { return String(a.nome || a.sku).localeCompare(String(b.nome || b.sku), 'pt'); });
      var pr = predioDe(end); if (!pr) return;
      var r = porPredio[pr] || (porPredio[pr] = { skus: 0, unidades: 0, posicoes: 0, _sku: {} });
      r.posicoes++;
      porEnd[end].forEach(function (it) { r.unidades += it.qtd; var k = chaveDona(it); if (!r._sku[k]) { r._sku[k] = 1; r.skus++; } });
    });
    Object.keys(porPredio).forEach(function (k) { delete porPredio[k]._sku; });
    lista.sort(function (a, b) { return String(a.nome || a.sku).localeCompare(String(b.nome || b.sku), 'pt'); });
    return { produtos: lista, porEnd: porEnd, porPredio: porPredio };
  }

  /* 03/12 — OS OUTROS LUGARES DO PRODUTO, pro card da posição (o dono: "tem como tb mostrar pequeno ali depois de Bling
     Defeitos, os outros locais e qtdades de um item no galpão, caso ele tb esteja em outra posição? E o Total armazenado").
     Do estoque contado (o índice da tela — indexar(), com a dona do produto), menos a posição `aqui`, cuja quantidade é a do
     card (`x.qtd`, a de agora). `aquiDefeito`: a posição do card é área de defeito.
     → null (sem o índice) | { outros: [{ endereco, qtd, defeito }], total, emDefeito } */
  function outrosLocais(indice, x, aqui, aquiDefeito) {
    if (!indice || !x) return null;
    var k = chaveDona(x), p = null;
    (indice.produtos || []).some(function (y) { if (chaveDona(y) === k) { p = y; return true; } return false; });
    var outros = ((p && p.locais) || []).filter(function (l) { return l && l.endereco && l.endereco !== aqui && l.qtd > 0; })
      .map(function (l) { return { endereco: l.endereco, qtd: l.qtd, defeito: l.defeito === true }; })
      .sort(function (a, b) { return a.endereco < b.endereco ? -1 : a.endereco > b.endereco ? 1 : 0; });
    var q = Number(x.qtd) > 0 ? Number(x.qtd) : 0, total = q, emDefeito = aquiDefeito ? q : 0;
    outros.forEach(function (l) { total += l.qtd; if (l.defeito) emDefeito += l.qtd; });
    return { outros: outros, total: total, emDefeito: emDefeito };
  }
  /* o texto pequeno do card: "· Também em: A (5), B (46) · Total no galpão: 97 (3 em defeito)" — cada lugar abre num toque; mais de
     MAX_OUTROS, "e mais N" (o total conta todos). Sem outro lugar, nada (o total seria o próprio número do card) */
  var MAX_OUTROS = 4;
  function outrosLocaisHtml(r) {
    if (!r || !r.outros.length) return '';
    var l = r.outros.slice(0, MAX_OUTROS).map(function (o) {
      return '<span class="outro-lugar"><button type="button" class="lugar" data-acao="abrir" data-end="' + esc(o.endereco) + '" title="abrir ' + esc(o.endereco) + '">' +
        (o.defeito ? '🛠️ ' : '') + esc(o.endereco) + '</button> (' + esc(o.qtd) + ')</span>';
    }).join(', ');
    var mais = r.outros.length - MAX_OUTROS;
    /* (o "(N em defeito)" fica fora do pedaço que não quebra: no celular estreito ele desce, em vez de vazar do card) */
    return '&nbsp;· Também em: ' + l + (mais > 0 ? ' e mais ' + mais : '') + ' · <span class="outro-lugar">Total no galpão: <b>' + esc(r.total) + '</b></span>' +
      (r.emDefeito ? ' (' + esc(r.emDefeito) + ' em defeito)' : '');
  }

  /* 03/12 — o NÍVEL EM CHAPA (lib/galpao-planta: um lugar só no nível, o apartamento 01): quantos lugares o nível `n` tem */
  function aptosNoNivel(p, n) { return p && p.chapas && p.chapas.indexOf(Number(n)) >= 0 ? 1 : (p ? p.aptos : 0); }
  /* as posições de um prédio da planta, por nível (de baixo pra cima) e apartamento */
  function posicoesDe(p) {
    var l = [];
    for (var n = 1; n <= p.niveis; n++) for (var a = 1; a <= aptosNoNivel(p, n); a++) l.push(p.codigo + '-' + dois(n) + '-' + dois(a));
    return l;
  }
  /* 12/12 — e o PESO (o dono: "E sobre os pesos nos prédios?"): `kg` = a soma de quantidade × o peso de uma peça dos que têm
     peso; `semPeso` = quantos produtos (diferentes) não têm; `semDado` = itens sem o dado (os pesos não leram — o peso dali não se
     sabe: pesoTexto não diz nada) */
  function somar(indice, codigos) {
    var r = { skus: 0, unidades: 0, posicoes: 0, kg: 0, semPeso: 0, semDado: 0 }, visto = {}, semP = {};
    codigos.forEach(function (c) {
      var it = (indice && indice.porEnd[c]) || [];
      if (it.length) r.posicoes++;
      it.forEach(function (x) {
        r.unidades += x.qtd; var k = chaveDona(x); if (!visto[k]) { visto[k] = 1; r.skus++; }
        if (!('kg' in x)) r.semDado++;
        else if (x.kg > 0) r.kg += x.qtd * x.kg;
        else if (!semP[k]) { semP[k] = 1; r.semPeso++; }
      });
    });
    return r;
  }
  /* 12/12 — o peso em kg pra ler: o leve com casas (0,45 kg — nunca "0 kg"), o pesado inteiro (1.234 kg) */
  function kgTexto(kg) {
    if (!(kg > 0)) return '';
    if (kg < 0.01) return '< 0,01 kg';
    return Number(kg).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: kg < 1 ? 2 : kg < 10 ? 1 : 0 }) + ' kg';
  }
  /* o peso de uma soma (somar): '' quando não há o que pesar ou NÃO SE SABE (os pesos não leram — número errado é pior que
     ausente); "sem peso" quando nenhum produto ali tem; "340 kg" quando todos têm; e, com algum sem peso, "340 kg + ?" (curto —
     o vão da posição) ou "340 kg + 2 produtos sem peso" (longo) */
  function pesoTexto(s, longo) {
    if (!s || !s.unidades || s.semDado) return '';
    if (!(s.kg > 0)) return 'sem peso';
    return kgTexto(s.kg) + (!s.semPeso ? '' : longo ? ' + ' + s.semPeso + (s.semPeso === 1 ? ' produto' : ' produtos') + ' sem peso' : ' + ?');
  }
  /* o peso do prédio inteiro (o título do prédio no 🗺️ Mapa) */
  /* (Codex #1263) TODAS as posições do prédio com o que está contado: as da planta e as que SAÍRAM dela com estoque (o nível tirado,
     o apartamento que virou chapa — o produto continua lá até alguém mover, e pesa na estrutura) */
  function enderecosDoPredio(p, indice) {
    var l = posicoesDe(p);
    if (!indice || !indice.porEnd) return l;
    Object.keys(indice.porEnd).sort().forEach(function (k) { if (predioDe(k) === p.codigo && l.indexOf(k) < 0) l.push(k); });
    return l;
  }
  function pesoDoPredio(p, indice) { return p && indice ? pesoTexto(somar(indice, enderecosDoPredio(p, indice)), true) : ''; }

  /* 12/12 — O VOLUME E O VALOR (o dono: "Faz tudo" — o volume ocupado, pelas medidas do Bling; quanto vale o que está parado, pelo
     preço de custo — só o admin recebe o custo): como o peso. `m3`/`valor` = a soma de quantidade × o de uma peça dos que têm;
     `semMedida`/`semCusto` = quantos produtos (diferentes) não têm; `semDadoM`/`semDadoV` = itens sem o dado (a tabela não leu; o
     custo de quem não é admin) — aí o texto não diz nada (nunca um número a menos calado) */
  function somarTabela(indice, codigos) {
    var r = { unidades: 0, m3: 0, semMedida: 0, semDadoM: 0, valor: 0, semCusto: 0, semDadoV: 0 }, semM = {}, semC = {};
    codigos.forEach(function (c) {
      ((indice && indice.porEnd[c]) || []).forEach(function (x) {
        r.unidades += x.qtd; var k = chaveDona(x);
        /* (12/12, o dono: "Mapa de volume é o q tiver na posicao, seja caixa master ou produto unitario") o volume do que está ali,
           quando o servidor mandou (a caixa master pela 📏 dela); o que falta medir conta como "sem medida" */
        if (x.volume) { r.m3 += x.volume.m3; if (x.volume.falta && !semM[k]) { semM[k] = 1; r.semMedida++; } }
        else if (!('m3' in x)) r.semDadoM++;
        else if (x.m3 > 0) r.m3 += x.qtd * x.m3;
        else if (!semM[k]) { semM[k] = 1; r.semMedida++; }
        /* (22/12, Codex #1452) a caixa 2+ do produto em mais de um volume (`do_volume`) leva o ID do produto, mas o custo é o da caixa 1:
           somar de novo dobrava o valor parado — e ela não é "produto sem custo" */
        if (x.do_volume) { /* nada: o valor é o da caixa 1 */ }
        else if (!('custo' in x)) r.semDadoV++;
        else if (x.custo > 0) r.valor += x.qtd * x.custo;
        else if (!semC[k]) { semC[k] = 1; r.semCusto++; }
      });
    });
    return r;
  }
  function m3Texto(m3) {
    if (!(m3 > 0)) return '';
    if (m3 < 0.01) return '< 0,01 m³';
    return Number(m3).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: m3 < 10 ? 2 : m3 < 100 ? 1 : 0 }) + ' m³';
  }
  function reais(v) {
    if (!(v > 0)) return '';
    var casas = v < 100 ? 2 : 0;
    return 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  }
  var faltam = function (n, o) { return ' + ' + n + (n === 1 ? ' produto ' : ' produtos ') + o; };
  function volTexto(s, longo) {
    if (!s || !s.unidades || s.semDadoM) return '';
    if (!(s.m3 > 0)) return 'sem medida';
    return m3Texto(s.m3) + (!s.semMedida ? '' : longo ? faltam(s.semMedida, 'sem medida') : ' + ?');
  }
  function valorTexto(s, longo) {
    if (!s || !s.unidades || s.semDadoV) return '';
    if (!(s.valor > 0)) return 'sem custo';
    return reais(s.valor) + (!s.semCusto ? '' : longo ? faltam(s.semCusto, 'sem custo') : ' + ?');
  }
  /* o volume e o valor juntos, pra ir depois do peso: " · 📦 1,2 m³ · 💰 R$ 12.340" (o que não se sabe não aparece) */
  function tabelaTexto(s, longo) {
    var v = volTexto(s, longo), c = valorTexto(s, longo);
    return (v ? ' · 📦 ' + v : '') + (c ? ' · 💰 ' + c : '');
  }

  /* sem o índice (o estoque contado ainda não chegou, ou não carregou) os números são DESCONHECIDOS, não zero: no lugar
     de "vazio" / "nada contado" vai "…" e uma linha dizendo por quê — Codex #1034 */
  function semIndice(o) {
    return '<div class="msg">' + esc(o.aviso || 'carregando o estoque contado…') + '</div>';
  }

  /* 01/12 — o apartamento por extenso, com o LADO quando dá pra afirmar. O dono: "onde mostra apto 01, escreve inteiro
     apartamento 01 (esquerda), e apartamento 02 (direita)". Só o porta-palete de 2 paletes tem esquerda e direita (a mesma
     regra da placa de coluna); nos outros — e sem o prédio (a planta ainda não chegou) — vai só "apartamento 01" */
  /* 03/12 — `curto`: "Apto 02 (direita)" (o card da posição; o dono: "ao invés de escrever Apartamento, dá pra escrever
     Apto, ocupa menos espaço"). O desenho do prédio continua com o nome inteiro em cima de cada vão */
  /* 03/12 — `nivel` (opcional): no nível em CHAPA o lugar é um só, a chapa inteira — "Apto 01 (chapa)"; o 02 de lá (a
     etiqueta velha, que saiu da planta) fica sem lado nenhum */
  function nomeApto(p, apto, curto, nivel) {
    var a = Number(apto), lado = '';
    if (p && p.tipo !== 'estante' && Number(p.aptos) === 2) lado = a === 1 ? ' (esquerda)' : (a === 2 ? ' (direita)' : '');
    if (p && nivel != null && aptosNoNivel(p, nivel) === 1 && Number(p.aptos) > 1) lado = a === 1 ? ' (chapa)' : '';
    return (curto ? 'Apto ' : 'apartamento ') + dois(a) + lado;
  }

  /* 01/12 — as setinhas ▲ ▼ do canto (o dono: "uma setinha pra cima pra subir 1 card, e setinha pra baixo pra descer 1
     card, igual no dashboard"): dados os topos dos cards à vista, onde a tela está (y) e o sentido (+1 desce, −1 sobe) →
     pra onde rolar. Descendo depois do último card vai pro fim da página; subindo antes do primeiro, pro topo */
  function alvoCard(topos, y, sentido, fim) {
    var t = (topos || []).slice().sort(function (a, b) { return a - b; });
    var alvo = null, i;
    if (sentido > 0) { for (i = 0; i < t.length; i++) if (t[i] > y + 4) { alvo = t[i]; break; } if (alvo == null) alvo = fim; }
    else { for (i = t.length - 1; i >= 0; i--) if (t[i] < y - 4) { alvo = t[i]; break; } if (alvo == null) alvo = 0; }
    return Math.max(0, Number(alvo) || 0);
  }

  /* as caixas desenhadas numa posição com coisa contada — é DESENHO, não conta: mais unidades, mais caixas (1 · 2 a 4 ·
     5 a 11 · 12 ou mais). No porta-palete, empilhadas em cima do palete; na estante, enfileiradas na bandeja a partir da
     coluna da esquerda, em 4 lugares que vão de coluna a coluna (o dono, 01/12: "dá pra deixar as caixas mais ajustadas
     próximas das colunas, porque tão muito distantes das colunas") */
  function caixas(qtd, estante) {
    var n = qtd >= 12 ? 4 : qtd >= 5 ? 3 : qtd >= 2 ? 2 : 1;
    if (estante) return '<span class="cx">' + [1, 2, 3, 4].map(function (k) { return k <= n ? '<i></i>' : '<i class="v"></i>'; }).join('') + '</span>';
    var linhas = [[1], [2], [1, 2], [2, 2]][n - 1];
    return '<span class="cx">' + linhas.map(function (q) { return '<span class="cx-l">' + (q === 2 ? '<i></i><i></i>' : '<i></i>') + '</span>'; }).join('') + '</span><span class="plt"></span>';
  }

  /* o PRÉDIO DE FRENTE, DESENHADO COMO A ESTRUTURA (01/12 — o dono: "tá meio feinha o layout […] será que dava pra fazer
     tipo a imagem gráfica, desenho de um porta-palete mesmo, igual você tava mandando nas imagens de instruções pro
     estoquista?"; e, aprovado o modelo: "ao invés de viga cinza, faz viga laranja. e achei legal, clicar, ficar a moldura
     amareladinha quando seleciona um apartamento […] se for prédio de 1 apartamento só, aí só ajustar").
       · dois postes, de cima a baixo; uma linha por nível (o de cima em cima), um VÃO por apartamento (01 à esquerda);
       · embaixo de cada nível a VIGA, com a etiqueta de cada posição — como no galpão: no porta-palete a 1ª viga leva a
         ▼ do chão (nível 01) e a ▲ do nível 02; na estante cada bandeja tem a dela;
       · onde tem coisa contada, caixas e o resumo ("2 SKUs · 5 un."); onde não tem, o vão tracejado "vazio"; sem o
         índice (o estoque contado não chegou), "…" — desconhecido não é vazio (Codex #1034).
     Tocar no NÍVEL → foco nele; no vão ou na etiqueta → abre a posição (contar, adicionar, mover).
     A LISTA do que tem no prédio fica RECOLHIDA atrás de um botão (o dono: "ao invés de já listar tudo que tem no prédio,
     faz um botão pra expandir […] assim fica menos coisa aparecendo").
     opc = { foco: nº do nível | null, aberta: código da posição aberta, lista: a lista está expandida?, aviso: o que
     dizer sem o índice, vizinhos: { anterior, proximo, frente } pros botões de andar (sem ele, sem os botões) } */
  /* 01/12 (9) — ANDAR ENTRE OS PRÉDIOS. O dono, no card do prédio: "cria um botão nesse card dos prédios de andar,
     movimentar, como se quisesse avançar nos próximos prédios ou voltar. Acho que ajuda também a movimentação pelos
     estoquistas" e "à medida que avança ou vai pra trás nos prédios, no botão, muda também ali no mapa".
     Os vizinhos de um prédio, pela planta: o ANTERIOR e o PRÓXIMO do MESMO lado da rua (quem está na frente do D-01 dá
     um passo e está na frente do D-03; o D-02 fica do outro lado do corredor) e o que fica EM FRENTE (01↔02, 03↔04…:
     o 01 e o 02 abrem a rua, um de cada lado). null = não tem (ponta da rua; lado de uma rua que só tem o outro) */
  function vizinhos(ruas, codigo) {
    var v = { anterior: null, proximo: null, frente: null };
    (ruas || []).forEach(function (r) {
      ['impar', 'par'].forEach(function (lado) {
        var l = r[lado].slice().sort(function (x, y) { return x.predio - y.predio; });
        for (var i = 0; i < l.length; i++) {
          if (l[i].codigo !== codigo) continue;
          v.anterior = i > 0 ? l[i - 1].codigo : null;
          v.proximo = i < l.length - 1 ? l[i + 1].codigo : null;
          var par = lado === 'impar' ? l[i].predio + 1 : l[i].predio - 1;
          var f = r[lado === 'impar' ? 'par' : 'impar'].filter(function (x) { return x.predio === par; })[0];
          v.frente = f ? f.codigo : null;
        }
      });
    });
    return v;
  }
  /* 03/12 — AS SETAS NA DIREÇÃO DO MAPA. O dono: "qdo o mapa estiver de frente pra quem vê no notebook, pro lado esquerdo,
     vc anda pra casinha do lado esquerdo … estou no prédio D-20, olhando o mapa, indo pra esquerda, eu vou pro D-22. já se
     eu for pra direita eu chego no prédio D-18 … e pra quando for na vertical, se eu estiver no J-03 … quero que a setinha
     da esquerda me leve pro J-05. já a setinha da direita me leve pro J-01". Pelo DESENHO da planta (pos: código → { x, y },
     o canto do botão de cada prédio): na rua deitada, ◀ é o vizinho que está à esquerda na tela e ▶ o da direita; na rua em
     pé, ◀ é o de cima e ▶ o de baixo. Sem o desenho (o prédio acrescentado pelo painel ainda não está nele, ou a tela não
     tem a planta), a ordem dos números: ◀ o anterior, ▶ o próximo. → { esquerda, direita, frente } */
  function ladosNaTela(v, codigo, pos) {
    var a = (v && v.anterior) || null, p = (v && v.proximo) || null, P = pos || {};
    var r = { esquerda: a, direita: p, frente: (v && v.frente) || null };
    var pc = P[codigo], de = (a && P[a]) || pc, ate = (p && P[p]) || pc;
    if (!pc || !de || !ate || de === ate) return r;
    var dx = ate.x - de.x, dy = ate.y - de.y;
    if (Math.abs(dx) >= Math.abs(dy) ? dx < 0 : dy < 0) { r.esquerda = p; r.direita = a; }   /* o próximo está à esquerda (deitada) ou em cima (em pé) */
    return r;
  }
  /* os três botões de andar, no alto do card do prédio: sempre os três, no mesmo lugar (o que não existe fica apagado —
     dá pra seguir tocando no ▶ sem o botão mudar de lugar); cada um diz pra ONDE vai. ◀ e ▶ na direção do MAPA
     (ladosNaTela; quem desenha sem ela manda os vizinhos e vale a ordem dos números) */
  function andarHtml(v0) {
    var v = v0 && ('esquerda' in v0 || 'direita' in v0) ? v0 : ladosNaTela(v0);
    var bt = function (sentido, cod, rotulo, falta) {
      return '<button type="button" data-acao="andar" data-andar="' + sentido + '"' + (cod ? ' data-predio="' + esc(cod) + '" aria-label="' + esc(rotulo + ': ' + cod) + '"' : ' disabled aria-label="' + esc(falta) + '"') + '>' +
        (sentido === 'esquerda' ? '<b aria-hidden="true">◀</b>' : sentido === 'frente' ? '<b aria-hidden="true">⇄</b>' : '') +
        '<span>' + (cod ? esc(cod) : '—') + (sentido === 'frente' ? ' <small>em frente</small>' : '') + '</span>' +
        (sentido === 'direita' ? '<b aria-hidden="true">▶</b>' : '') + '</button>';
    };
    return '<div class="pp-andar" role="group" aria-label="Andar entre os prédios">' +
      bt('esquerda', v.esquerda, 'Vizinho do mesmo lado, à esquerda no mapa (na rua em pé, o de cima)', 'Não tem prédio deste lado, à esquerda no mapa') +
      bt('frente', v.frente, 'Prédio em frente, do outro lado do corredor', 'Não tem prédio em frente a este') +
      bt('direita', v.direita, 'Vizinho do mesmo lado, à direita no mapa (na rua em pé, o de baixo)', 'Não tem prédio deste lado, à direita no mapa') + '</div>';
  }
  /* 12/12 — O RESUMO NUMA LINHA SÓ (o dono, com o print do A-08: "Faz caber lado a lado, nao deixa embaixo"): no vão estreito o
     chip "16 SKUs · 3524 un." quebrava em duas linhas; agora, depois de desenhado, a letra do chip que não cabe diminui de meio
     em meio ponto até os dois pedaços ficarem lado a lado — só o dele, os outros ficam como estão. Só abaixo de RESUMO_MIN (a
     letra que ainda se lê) é que ele quebra, como antes. A tela chama depois de pôr o prédio na página (e de novo quando a
     janela muda de tamanho ou a fonte termina de carregar) */
  var RESUMO_MIN = 8, resumoRaiz = null, G = raiz;   /* (G: a janela, no navegador) */
  function numaLinha(ch) {
    var f = ch.children, a = f[0], b = f[f.length - 1];
    return !a || a === b || a.offsetTop === b.offsetTop;
  }
  function caberResumo(raiz) {
    if (!raiz || typeof raiz.querySelectorAll !== 'function') return;
    if (!resumoRaiz && G && typeof G.addEventListener === 'function') {   /* (no navegador: a janela que muda e a fonte que chega refazem) */
      var de = null, refaz = function () { if (de) return; de = setTimeout(function () { de = null; caberResumo(resumoRaiz); }, 120); };
      G.addEventListener('resize', refaz);
      if (G.document && G.document.fonts && G.document.fonts.ready) G.document.fonts.ready.then(refaz, function () {});
    }
    resumoRaiz = raiz;
    Array.prototype.forEach.call(raiz.querySelectorAll('.pp-pos .chip'), function (ch) {
      ch.style.fontSize = '';
      var f = (G && typeof G.getComputedStyle === 'function' ? parseFloat(G.getComputedStyle(ch).fontSize) : 0) || 12;
      while (!numaLinha(ch) && f - 0.5 >= RESUMO_MIN) { f -= 0.5; ch.style.fontSize = f + 'px'; }
      if (!numaLinha(ch)) ch.style.fontSize = '';   /* (nem com a menor: volta ao tamanho dela, em duas linhas) */
    });
  }

  function vistaPredio(p, indice, opc) {
    var o = opc || {}, foco = o.foco == null ? null : Number(o.foco), estante = p.tipo === 'estante';
    var tudo = somar(indice, posicoesDe(p)), todos = enderecosDoPredio(p, indice), pesoTodo = somar(indice, todos);   /* (o peso: o prédio inteiro, com as posições que saíram da planta — Codex #1263) */
    var cod = function (n, a) { return p.codigo + '-' + dois(n) + '-' + dois(a); };
    var aptos = [], a;
    for (a = 1; a <= p.aptos; a++) aptos.push(a);
    /* 23/12 — O % CHEIO DE CADA POSIÇÃO, no prédio visto de frente (o dono: "dizer na tela se a posição ta 55% cheia 100% cheia, 80%
       … Na planta no mapa, mostra isso, mas quando abre um predio nao … Pra dar uma noção só pro estoquista no visual"). `o.ocupacao`:
       { 'C-15-03-01': 80 } — a conta das caixas contra o vão medido (a do "🧱 80% cheia" da posição aberta; GET /localizacao-ocupacao).
       A posição com estoque ganha o selo "🧱 80%" e o fundo sobe até essa altura, na cor da faixa (`o.faixa`: a mesma régua do mapa).
       Com estoque e SEM a conta (falta a medida do vão ou da caixa): "📏 sem medida" — nunca um número. Sem `o.ocupacao` (não chegou):
       nada, como era */
    var ocm = o.ocupacao && typeof o.ocupacao === 'object' ? o.ocupacao : null;
    var etiqueta = function (seta, c) {
      return '<button type="button" class="etq' + (o.aberta === c ? ' aberta' : '') + '" data-acao="abrir" data-end="' + esc(c) + '">' + seta + ' ' + esc(c) + '</button>';
    };
    /* 02/12 — TUDO NUMA LINHA. O dono, do notebook: "deixa tudo na mesma linha, centralizado na altura, todos os escritos, e
       coloca a setinha ali também. E o botão de mostrar tudo do prédio também, 1 linha com tudo. Você gasta espaço demais" e
       "faz um botão, não faz essa barra gigante de esconder ou mostrar o que tem no prédio". O código, a descrição, as
       setas (pequenas) e o botão de ver/esconder a lista ficam no .pp-topo; no celular a linha quebra sozinha */
    var alvo = posicoesDe(p).filter(function (k) { return foco == null || Number(k.slice(-5, -3)) === foco; }), tem = indice ? somar(indice, alvo) : null;
    /* 02/12 (2) — o dono, vendo a prévia: "olha o espaço morto… arruma o botão pra Ver TODOS Produtos do Prédio. E se precisar
       faz mais 1 linha então pra caber esse botão. E o texto porta-palete · 5 níveis × 1 apartamento · 2 SKUs · 5 un., você
       deixa lá embaixo do porta-palete todo, que aí livra espaço em cima, e nesse buraco você coloca os botõezinhos de avançar
       entre os prédios". 1ª linha: o título, o código e as setas (◀ ⇄ ▶). 2ª linha: "Prédio inteiro" e o botão de ver TODOS
       os produtos. A descrição do prédio (.pp-resumo) desce pra baixo do desenho. A dica "toque num nível…" foi pras 📖 Instruções */
    var h = '<div class="pp-topo"><span class="carta-tit">🏢 Prédio — visto de frente</span><span class="cod">' + esc(p.codigo) + '</span>';
    /* andar pro prédio vizinho sem voltar na planta (quem desenha diz os vizinhos: opc.vizinhos, do vizinhos() de cima) */
    if (o.vizinhos) h += andarHtml(o.vizinhos);
    /* 02/12 (3) — o dono, com o print do celular: "esses 2 botões no celular não têm que ficar 1 em cada linha, coloca lado a
       lado que salva espaço" e "esse botão Prédio Inteiro em amarelo, nem botão é. Ele é meio insignificante pra estar ali".
       Com o prédio inteiro à vista ele não fazia nada (era só o "aceso"): agora só aparece com um NÍVEL escolhido — aí é o
       botão de voltar pro prédio inteiro, do lado do de ver os produtos */
    var botoes = (foco == null ? '' : '<button type="button" class="pp-inteiro" data-acao="predio">◂ Prédio inteiro</button>') +
      (!indice ? '' : '<button type="button" class="pp-ver" data-acao="lista" aria-expanded="' + !!o.lista + '">' +
      (o.lista ? '▾ Esconder os produtos' : foco == null ? '▸ Ver TODOS os produtos' : '▸ Ver os produtos') + (foco == null ? ' do prédio' : ' do nível ' + dois(foco)) +
      '<small>' + (tem.unidades ? skus(tem.skus) + ' · ' + un(tem.unidades) + (pesoTexto(tem) ? ' · ⚖️ ' + pesoTexto(tem) : '') : 'nada contado') + '</small></button>');
    h += '</div>' + (botoes ? '<div class="pp-botoes">' + botoes + '</div>' : '');   /* (sem botão nenhum, nem a linha) */
    /* 02/12 — POSIÇÃO QUE SAIU DA PLANTA. O dono, no galpão: "mudamos o estoque aqui. B-04 tem q tirar o nível 7". O desenho
       só tem os níveis da planta: produto contado num nível que deixou de existir sumiria do card (e o número do prédio no
       mapa, que soma tudo, não bateria com ele). Aqui ele aparece, com o botão de abrir a posição pra mover pro lugar certo */
    var daPlanta = posicoesDe(p), fora = !indice ? [] : Object.keys(indice.porEnd).filter(function (k) {
      return predioDe(k) === p.codigo && daPlanta.indexOf(k) < 0 && somar(indice, [k]).unidades > 0;
    }).sort();
    if (fora.length) {
      h += '<div class="pp-fora" role="alert">⚠️ Tem produto contado em posição que não existe mais neste prédio — abra e mova pro lugar certo:<div>' +
        fora.map(function (k) { return '<button type="button" class="etq" data-acao="abrir" data-end="' + esc(k) + '">' + esc(k) + ' · ' + un(somar(indice, [k]).unidades) + '</button>'; }).join('') + '</div></div>';
    }
    h += '<div class="pp-duas ' + (estante ? 'estante' : 'palete') + '" style="--aptos:' + p.aptos + '"><div class="pp-lado">';
    h += '<div class="pp">';
    /* com mais de um apartamento, o nome de cada um em cima do vão dele (com o lado, quando dá pra afirmar) */
    if (p.aptos > 1) h += '<div class="pp-linha"><span class="pp-n-vazio"></span><div class="pp-aptos">' + aptos.map(function (x) { return '<span>' + esc(nomeApto(p, x)) + '</span>'; }).join('') + '</div></div>';
    h += '<div class="pp-estrutura">';
    for (var n = p.niveis; n >= 1; n--) {
      var pn = pesoTexto(somar(indice, todos.filter(function (k) { return Number(k.slice(-5, -3)) === n; })));   /* (12/12: o peso do nível — com o apartamento que saiu da planta) */
      h += '<div class="pp-linha"><button type="button" class="rk-nivel" data-acao="nivel" data-nivel="' + n + '" aria-pressed="' + (foco === n) + '"' + (pn ? ' title="' + esc('nível ' + dois(n) + ': ⚖️ ' + pn) + '"' : '') + '>NÍVEL ' + dois(n) + (pn ? '<small class="pp-nkg">' + esc(pn) + '</small>' : '') + '</button><div class="pp-vao">';
      /* 03/12 — o nível em CHAPA é um lugar só: um vão da largura toda */
      var chapa = aptosNoNivel(p, n) === 1 && p.aptos > 1;
      for (a = 1; a <= aptosNoNivel(p, n); a++) {
        var c = cod(n, a), s = somar(indice, [c]), resumo = !indice ? '…' : s.unidades ? skus(s.skus) + ' · ' + un(s.unidades) : 'vazio', pk = pesoTexto(s);   /* (12/12: e o peso dela) */
        /* 05/12 — a posição de ÁREA DE DEFEITO (o prédio inteiro, ou só ela — p.defeitoPos): riscada em vermelho, e o rótulo diz */
        var def = p.defeito === true || (p.defeitoPos || []).indexOf(c) >= 0;
        var tt = indice ? tabelaTexto(somarTabela(indice, [c]), true) : '';   /* (12/12: e o volume e o valor dela) */
        var ov = ocm && s.unidades ? ocm[c] : null, temOc = typeof ov === 'number' && isFinite(ov) && ov >= 0, pc = temOc ? Math.round(ov) : null;   /* (23/12: o % cheio dela) */
        var fx = temOc && typeof o.faixa === 'function' ? o.faixa(pc) : null;
        var ocTxt = !ocm || !s.unidades ? '' : temOc ? '🧱 ' + pc + '% cheia' : '📏 sem medida do vão ou da caixa';
        var ocSelo = !ocTxt ? '' : temOc ? '<span class="pp-oc' + (fx == null ? '' : ' f' + fx) + '">🧱 ' + pc + '%</span>' : '<span class="pp-oc sm">📏 medir</span>';   /* (curto: cabe no vão do celular de 320; o porquê vai no toque demorado e no leitor de tela) */
        if (ocTxt) tt = ' · ' + ocTxt + tt;   /* (o rótulo e o toque demorado dizem por extenso) */
        /* 12/12 — o resumo CABE (o dono: "faz caber a informação de SKUs e unidades. Tem uns nao cabendo"): os SKUs e as unidades em
           dois pedaços — no vão estreito, as unidades descem pra 2ª linha (o "·" some na quebra) e o ⚖️ vem embaixo dos dois */
        h += '<button type="button" class="pp-pos' + (s.unidades ? ' tem' : '') + (chapa ? ' chapa' : '') + (def ? ' defeito' : '') + (o.aberta === c ? ' aberta' : '') + (temOc ? ' med' + (fx == null ? '' : ' f' + fx) : '') + '"' + (temOc ? ' style="--ocp:' + Math.min(100, pc) + '%"' : '') + ' data-acao="abrir" data-end="' + esc(c) + '" title="' + esc(c + (def ? ' · 🛠️ área de defeito' : '') + tt) + '" aria-label="' +
          esc(c + ' · ' + nomeApto(p, a, false, n) + (def ? ' · área de defeito' : '') + ' · ' + resumo + (pk ? ' · ' + pesoTexto(s, true) : '') + tt) + '">' + ocSelo +
          (s.unidades ? '<span class="pp-sel"><span class="chip"><span>' + esc(skus(s.skus)) + '</span><span>' + esc(un(s.unidades)) + '</span></span>' + (pk ? '<span class="pp-kg">⚖️ ' + esc(pk) + '</span>' : '') + '</span>' + caixas(s.unidades, estante) : '<span class="vz">' + esc(resumo) + '</span>') + (chapa ? '<span class="pp-tag">🪵 chapa</span>' : '') + '</button>';
      }
      h += '</div></div>';
      /* a viga embaixo deste nível: a estante tem em todos (a bandeja); o porta-palete, do 02 pra cima (o 01 é o chão) */
      if (n >= 2 || estante) {
        /* (03/12) o nível em chapa tem UMA etiqueta, a do 01 — na coluna da esquerda, onde ela fica na viga */
        h += '<div class="pp-linha"><span class="pp-n-vazio"></span><div class="pp-viga">' + aptos.map(function (x) {
          return '<span class="pp-etqs">' + (n === 2 && !estante && x <= aptosNoNivel(p, 1) ? etiqueta('▼', cod(1, x)) : '') + (x <= aptosNoNivel(p, n) ? etiqueta('▲', cod(n, x)) : '') + '</span>';
        }).join('') + '</div></div>';
      }
    }
    h += '</div><div class="pp-linha"><span class="pp-n-vazio"></span><div class="pp-chao">chão</div></div></div>';
    var chapas = (p.chapas || []).map(dois);
    h += '<div class="pp-resumo">' + (estante ? 'estante' : 'porta-palete') + ' · ' + p.niveis + (p.niveis === 1 ? ' nível' : ' níveis') + ' × ' + p.aptos + (p.aptos === 1 ? ' apartamento' : ' apartamentos') +
      (chapas.length ? ' · ' + (chapas.length === 1 ? 'nível ' + chapas[0] : 'níveis ' + chapas.join(', ')) + ' em chapa' : '') +
      ' · ' + (!indice ? '…' : tudo.unidades ? skus(tudo.skus) + ' · ' + un(tudo.unidades) + (pesoTexto(pesoTodo) ? ' · ⚖️ ' + pesoTexto(pesoTodo, true) + (fora.length ? ' (com as posições que saíram da planta)' : '') : '') + tabelaTexto(somarTabela(indice, todos), true) : 'nada contado ainda') + '</div>';
    if (ocm) h += '<div class="legenda">🧱 quanto a posição está cheia (pela medida) · 📏 medir: falta a medida do vão ou da caixa</div>';   /* (23/12) */
    h += '<div class="legenda"><i class="l-tem"></i>tem coisa contada<i class="l-vz"></i>vazio<i class="l-ab"></i>posição aberta</div></div>';
    /* a lista do que tem (no prédio, ou no nível em foco): recolhida até pedirem; sem o índice não há o que expandir */
    var lista = !indice ? semIndice(o)
      : o.lista ? '<div class="rk-titulo">' + (foco == null ? 'Tudo no prédio ' + esc(p.codigo) : 'Nível ' + dois(foco) + ' do ' + esc(p.codigo)) + '</div>' + listaItens(indice, alvo.slice().reverse()) : '';
    /* 02/12 (5) — `opc.separado`: a lista sai FORA do card do prédio — a tela põe num quadro dela, que na tela larga fica na
       LATERAL (o dono: "todos produtos do prédio abrem lateral, não mais embaixo. Pra desktop… pra celular vai rolar pra
       baixo então tanto faz") → { predio: o card sem a lista, lista: o miolo dela ('' = recolhida) }. Sem a opção, o texto
       único de sempre (o card com a lista dentro) */
    if (o.separado === true) return { predio: h + '</div>', lista: lista };
    return h + '<div class="pp-lista">' + lista + '</div></div>';
  }

  /* o que tem nas posições dadas (só as que têm algo): cada posição no SEU quadro, com o endereço, o resumo e o botão de
     abrir em destaque — o dono, 01/12: "o botão Abrir (contar / mover) tá meio imperceptível, eu mesmo quase não vi" e
     "tenta diferenciar melhor […] pra ficar mais fácil de entender o que tem em cada posição, talvez uma linha contornando" */
  function listaItens(indice, codigos) {
    var com = codigos.filter(function (c) { return indice && indice.porEnd[c] && indice.porEnd[c].length; });
    if (!com.length) return '<div class="msg">Nada contado aqui ainda.</div>';
    return com.map(function (c) {
      var it = indice.porEnd[c], tot = it.reduce(function (s, x) { return s + x.qtd; }, 0);
      return '<div class="rk-pos-lista"><div class="rk-pos-cab"><b>' + esc(c) + '</b><span class="quem">' + esc(skus(it.length) + ' · ' + un(tot)) + '</span>' +
        '<button type="button" class="principal" data-acao="abrir" data-end="' + esc(c) + '">Abrir (contar / mover)</button></div>' +
        it.map(function (x) {
          /* 02/12 — "coloca as imagens nesses produtos, foto pequenininha" e a etiqueta junto da quantidade (não gasta linha).
             03/12 — "Coloca a etiqueta debaixo do número e o numero um pouco maior. Assim sobra mais espaco pro texto … veja q 1
             numero do Ean cai pra linha debaixo": a quantidade em cima e a 🏷️ embaixo, numa coluna só */
          return '<div class="rk-item">' + foto(x.img, 'mini') + '<span class="rk-nome">' + esc(x.nome || x.sku) + '<span class="ids">' + selo(x) + 'SKU ' + esc(x.sku) + (x.ean ? ' · <span class="ean-cod">EAN ' + esc(x.ean) + '</span>' : '') + '</span></span>' +
            '<span class="rk-lado"><span class="rk-qtd">' + esc(x.qtd) + '</span>' + botaoEtiqueta(x) + '</span></div>';
        }).join('') + '</div>';
    }).join('');
  }

  /* ── 01/12 (10) — O HISTÓRICO E O ↩️ DESFAZER. O dono: "é legal também criar um histórico, por quem lançou, quando,
     hora, qual item, quantidade, o que tinha antes, onde, e quanto ficou daquela alteração" e "cria um botão de Desfazer,
     caso eles quiserem desfazer último lançamento". Um lançamento (o que o servidor devolve e o que o histórico guarda):
     { id, tipo: 'contagem' | 'mover' | 'desfazer', quando, quem, sku, nome, celulas: [{ endereco, antes, depois }],
       qtd (no mover), desfez (no desfazer: { tipo, quando }), antigo (de antes do histórico: o mover não tem os números) }
     A contagem que deixa 0 é o 🗑️ "Não está aqui (deletar)". Aqui só o texto; quem busca e mostra é a tela. ── */
  var TIPO_LANC = { contagem: '✏️ Contagem Total', apagar: '🗑️ Não está aqui (deletar)', mover: '➡️ Mover', desfazer: '↩️ Desfez', entrada: '📥 Entrada', etiquetar: '🏷️ Etiquetou', acertar: '📦 Acertou o nº de caixas', sku: '🔤 Código trocado no Bling', virou: '🏷️ Virou outro produto' };   /* (11/12, v153: as caixas master ganharam código, sem contar) */   /* (07/12, v119: o 📥 Guardar da nota de entrada) */
  function tipoDoLancamento(l) {
    return l.tipo === 'contagem' && l.celulas && l.celulas[0] && Number(l.celulas[0].depois) === 0 ? 'apagar' : l.tipo;
  }
  /* o lançamento numa frase — a barra do ↩️ Desfazer e a caixa que pergunta */
  /* (24/12, 6g4e — D22) o mover da posição com caixas fechadas e soltas: o que foi */
  function formaTxt(l) { return l && l.forma === 'caixas' ? ' (📦 em caixa fechada)' : l && l.forma === 'soltas' ? ' (🧩 soltas)' : ''; }
  function fraseLancamento(l) {
    var t = tipoDoLancamento(l), c = l.celulas || [];
    if (t === 'mover') return '➡️ Mover ' + l.qtd + formaTxt(l) + ' de ' + l.sku + ': ' + c[0].endereco + ' → ' + c[1].endereco;
    if (t === 'apagar') return '🗑️ ' + l.sku + ' apagado de ' + c[0].endereco + ' (tinha ' + c[0].antes + ')';
    if (t === 'etiquetar') return '🏷️ Etiquetou ' + l.qtd + ' caixa(s) master de ' + l.sku + ' em ' + c[0].endereco;   /* (v153) */
    if (t === 'acertar') return '📦 Nº de caixas de ' + l.sku + ' em ' + c[0].endereco + ': ' + l.eram + ' → ' + l.qtd;   /* (01/01/2027) */
    return '✏️ Contagem Total de ' + l.sku + ' em ' + c[0].endereco + ': ' + c[0].antes + ' → ' + c[0].depois;
  }
  /* 02/12 — o botão do ↩️ Desfazer, em DUAS LINHAS, diz o que desfaz (o dono: "o nome faz algo Desfazer Exclusão de Estoque.
     faz em 2 linhas o botão") */
  function rotuloDesfazer(l) {
    var t = tipoDoLancamento(l);
    return '↩️ Desfazer\n' + (t === 'apagar' ? 'Exclusão de Estoque' : t === 'mover' ? 'Movimentação' : t === 'etiquetar' ? 'Etiquetagem' : t === 'acertar' ? 'Nº de Caixas' : 'Contagem Total');
  }
  /* o que desfazer devolve: cada posição que o lançamento mexeu volta a ter o que tinha */
  function voltaLancamento(l) {
    return (l.celulas || []).map(function (c) { return c.endereco + ' volta a ter ' + c.antes; }).join(' · ');
  }
  /* as linhas do 🕘 Histórico, a mais nova em cima: quando, quem, o que fez, o produto e — em cada posição — o que tinha,
     quanto ficou e a diferença. opc.quando(iso) → a data e a hora como a tela escreve */
  /* 04/12 — opc.semProduto: o 🕘 Histórico de UM produto (aberto embaixo dele): a 2ª linha (a foto, o nome, os códigos e a
     etiqueta) sai — é o produto que está logo em cima */
  function historicoHtml(linhas, opc) {
    var fmt = (opc && opc.quando) || function (x) { return x || ''; };
    var semProduto = !!(opc && opc.semProduto);
    var dif = function (c) {
      var d = c.depois - c.antes;
      return '<span class="hi-dif' + (d > 0 ? ' mais' : d < 0 ? ' menos' : '') + '">' + (d > 0 ? '+' + d : d < 0 ? '−' + (-d) : '=') + '</span>';
    };
    /* 02/12 — DUAS LINHAS. O dono: "✏️ Contagem Total. 01/12, 19:37 por Diego. D-01-05-01 tinha 1 → ficou 2 +1 — a 1ª linha toda
       podia estar assim. Olha como fica mais enxuto, a informação reunida, tudo batendo o olho" e "embaixo [o nome] SKU PM1,
       aqui adiciona também o EAN, 🏷️ Imprimir etiqueta (isso numa segunda linha)"; e "é possível trazer a imagem também?".
       1ª linha: o que foi feito · quando e quem · cada posição com o que tinha e quanto ficou. 2ª: a foto, o produto, SKU,
       EAN e a etiqueta. A foto e o EAN não ficam no histórico: vêm de `opc.produto(sku)` (o estoque contado de hoje) */
    var cel = function (c, rotulo) {
      return '<span class="hi-cel">' + (rotulo ? '<span class="quem">' + rotulo + '</span> ' : '') + '<b class="cod">' + esc(c.endereco) + '</b>' +
        (c.antes == null || c.depois == null ? '' : ' tinha <b>' + esc(c.antes) + '</b> → ficou <b>' + esc(c.depois) + '</b> ' + dif(c)) + '</span>';
    };
    var doProduto = (opc && typeof opc.produto === 'function') ? opc.produto : function () { return null; };
    return (linhas || []).map(function (l) {
      var t = tipoDoLancamento(l), c = l.celulas || [];
      var titulo = TIPO_LANC[t] || esc(l.tipo);
      if (t === 'mover') titulo += ' ' + esc(l.qtd) + ' un.' + formaTxt(l) + (l.motivo === 'chapa' ? ' · o nível virou chapa' : '');   /* 03/12: o que o admin juntou ao marcar a chapa */
      if (t === 'entrada') titulo += ' ' + esc(l.qtd) + ' un.' + (l.nota ? ' · ' + (/^\d/.test(l.nota) ? 'NF ' : '') + esc(l.nota) : '') + (l.motivo ? ' · ' + esc(l.motivo) : '');   /* (17/12, 6g2b2) o porquê de guardar fora da sugestão */
      if (t === 'etiquetar') titulo += ' ' + esc(l.qtd) + (Number(l.qtd) === 1 ? ' caixa master' : ' caixas master');   /* (v153: sem contar — a quantidade não mudou) */   /* (v119) quantas entraram, de que nota */
      if (t === 'acertar') titulo += ': ' + esc(l.eram) + ' → ' + esc(l.qtd);   /* (01/01/2027: as peças não mudaram) */
      if (t === 'sku' && l.de_sku) titulo += ': ' + esc(l.de_sku) + ' → ' + esc(l.sku);   /* (30/12) a contagem acompanhou */
      if (t === 'virou') titulo += ': ' + esc(l.de_sku || l.sku) + ' → ' + esc(l.para_sku || l.sku);   /* (30/12) o cadastro excluído no Bling: o admin disse de que produto são as peças */
      if (l.cxm) titulo += ' · 📦 ' + esc(l.cxm);   /* (v144) a caixa com código que foi guardada, mudou de lugar ou saiu */
      /* o que foi desfeito: a contagem que tinha deixado 0 (a posição estava com 0 antes de desfazer) era um deletar */
      if (t === 'desfazer' && l.desfez) titulo += ' ' + (l.desfez.tipo === 'mover' ? 'um mover' : l.desfez.tipo === 'etiquetar' ? 'um etiquetar' : l.desfez.tipo === 'acertar' ? 'um acerto de caixas' : c[0] && Number(c[0].antes) === 0 ? 'um deletar' : 'uma contagem') + (fmt(l.desfez.quando) ? ' de ' + esc(fmt(l.desfez.quando)) : '');
      var corpo = t === 'mover' && c.length === 2 ? cel(c[0], 'saiu de') + cel(c[1], 'entrou em') : c.map(function (x) { return cel(x, ''); }).join('');
      var p = doProduto(l.sku, l) || {}, ean = l.ean || p.ean || '';
      var cab = '<div class="hi-linha t-' + esc(t) + (l.antigo ? ' antigo' : '') + '"><div class="hi-cab"><span class="hi-tipo">' + titulo + '</span><span class="hi-quando">' + esc(fmt(l.quando)) +
        '</span><span class="hi-quem">por ' + esc(l.quem || '—') + '</span>' + corpo + '</div>';
      if (semProduto) return cab + '</div>';
      return cab +
        '<div class="hi-prod">' + foto(p.img, 'mini') + '<span class="hi-nome">' + esc(l.nome || l.sku) + ' <span class="ids">' + selo(l) + '<span class="id">SKU ' + esc(l.sku) + '</span>' + (ean ? ' <span class="id">· EAN ' + esc(ean) + '</span>' : '') + '</span></span>' +
        botaoEtiqueta({ sku: l.sku, nome: l.nome, ean: ean, empresa: l.empresa }) + '</div></div>';
    }).join('');
  }

  var milhar = function (x) { return Number(x).toLocaleString('pt-BR'); };
  /* uma rua (ou um lado): o resumo de cada prédio, com o botão de abrir */
  /* 13/12 — O VOLUME E O CUSTO EM CADA QUADRINHO, E O TOTAL DA RUA EMBAIXO. O dono, com o print dos prédios da Rua D ("14 SKUs ·
     1959 un. · ⚖️ 465 kg"): "Tenta adicionar tb em cada predio o volume total e o custo das mercadorias nele de tro de cada
     quadrinho. Lembrando, custo só o admin consegue ver!"; e: "embaixo, qdo eu seleciona tipo rua q sao mais de 1 predio, coloca
     embaixo um somatório total de tudo q está selecionado de prédios, volume, unidades skus, custo etc... Pra dar uma visao mais
     geral e facil de quem vê".
     · o quadrinho: "N SKUs · N un.", o ⚖️ peso, o 📦 volume e o 💰 custo — cada um num pedaço (<span>), um embaixo do outro quando não
       cabem na mesma linha, sem ponto pendurado no fim da linha. Dentro do pedaço o número não se separa da unidade dele (`junto`:
       espaço que não quebra — antes o "kg" caía sozinho na linha de baixo): o pedaço que não cabe na largura do quadrinho quebra
       depois do "·" ou antes do "+ ?". Os três CURTOS ("1,2 m³ + ?": há produto ali sem a medida) — o por extenso ("+ 2 produtos
       sem medida") vai no título do quadrinho, no prédio aberto e no total de baixo;
     · o custo: só aparece quando o servidor mandou — e ele só manda pra sessão de ADMIN (rotas-galpao-local): pro funcionário o
       quadrinho e o total ficam sem o 💰 (valorTexto não diz nada quando falta o dado — nunca um valor a menos calado);
     · o total (com mais de um prédio): quantos prédios (e quantos com estoque), os SKUs DIFERENTES (o mesmo produto em dois
       prédios conta uma vez), as unidades, o peso, o volume e o custo de todas as posições deles — por extenso. */
  var junto = function (t) { return esc(t).replace(/ /g, '\u00a0').replace('\u00a0·\u00a0', '\u00a0· ').replace('\u00a0+\u00a0?', ' +\u00a0?'); };
  function vistaGrupo(titulo, predios, indice, opc) {
    var h = '<div class="carta-tit">🛣️ Prédios da rua</div><div class="cab"><span class="cod">' + esc(titulo) + '</span></div>' + (indice ? '' : semIndice(opc || {})) + '<div class="rk-grupo">';
    var todas = [], comEstoque = 0;
    predios.forEach(function (p) {
      var s = (indice && indice.porPredio[p.codigo]) || null, ends = indice ? enderecosDoPredio(p, indice) : [];
      var sm = s ? somar(indice, ends) : null, tb = s ? somarTabela(indice, ends) : null;   /* (12/12: o peso do prédio; 13/12: o volume e o custo) */
      var pk = pesoTexto(sm), vol = volTexto(tb), val = valorTexto(tb), pkLongo = pesoTexto(sm, true);
      if (s) comEstoque++;
      ends.forEach(function (c) { todas.push(c); });
      var pedacos = !s ? [] : [skus(s.skus) + ' · ' + un(s.unidades)].concat(pk ? ['⚖️ ' + pk] : [], vol ? ['📦 ' + vol] : [], val ? ['💰 ' + val] : []);
      var extenso = s ? (pkLongo ? ' · ⚖️ ' + pkLongo : '') + tabelaTexto(tb, true) : '';
      h += '<button type="button" class="rk-pos' + (s ? ' tem' : '') + '" data-acao="abrir-predio" data-predio="' + esc(p.codigo) + '"' + (extenso ? ' title="' + esc(p.codigo + extenso) + '"' : '') + '><b>' + esc(p.codigo) + '</b><small>' +
        (!indice ? '…' : s ? pedacos.map(function (t) { return '<span>' + junto(t) + '</span>'; }).join('') : 'vazio') + '</small></button>';
    });
    h += '</div>';
    if (indice && predios.length > 1) {
      var t = somar(indice, todas), pt = pesoTexto(t, true);
      h += '<div class="pp-resumo" id="ruaTotal"><b>Total</b> — ' + esc(milhar(predios.length) + ' prédios' + (comEstoque < predios.length ? ' (' + milhar(comEstoque) + ' com estoque)' : '') + ' · ' +
        (t.unidades ? milhar(t.skus) + (t.skus === 1 ? ' SKU' : ' SKUs') + ' · ' + milhar(t.unidades) + ' un.' + (pt ? ' · ⚖️ ' + pt : '') + tabelaTexto(somarTabela(indice, todas), true) : 'nada contado ainda')) + '</div>';
    }
    return h;
  }

  /* 📦 todo o estoque contado, com filtro por nome/SKU/EAN (cada palavra digitada tem que aparecer: "disco 115" acha
     "Disco de corte 115mm") → { html, total, mostrados } */
  /* 20/12 — ORDENAR E RECORTAR o 📦 Todo o estoque (o dono: "um filtro, menu, pra mostrar produto com mais qtdade, produto com
     maior valor em R$, do menor pro maior, do maior pro menor, A a Z e vice versa, A a Z por prédios, R$ por prédio pra eu ver o
     q tem de maior e menor valor em 1 específico prédio"). `opc`: { ordem, onde } —
       ordem: 'az' (o de sempre) | 'za' | 'qtd-' (mais unidades primeiro) | 'qtd+' | 'rs-' (maior valor em R$ primeiro) | 'rs+' | 'cu-' (maior custo de uma peça) | 'cu+';
       onde: '' (o galpão todo) | 'A' (uma rua) | 'A-02' (um prédio) — aí a quantidade, os lugares e o valor são só os de lá.
     O valor de um produto = as unidades × o custo de uma peça (o custo só chega pro admin). Quem não tem custo NUNCA vira R$ 0:
     na ordem por valor vai pro fim, dito "sem custo" (número errado é pior que número ausente). */
  var ORDENS_TUDO = { 'az': 1, 'za': 1, 'qtd-': 1, 'qtd+': 1, 'rs-': 1, 'rs+': 1, 'cu-': 1, 'cu+': 1 };
  /* 27/12 — AS COLUNAS CLICÁVEIS (o dono: "faz uma barrinha tipo menu pra mostrar ali o custo unitário, outra coluna custo total, outra coluna,
     estoque … vira o clicar no estoque, setinha pra cima ou pra baixo mostrando o q mais tem ou menos tem … abaixo de Onde"): o cabeçalho no
     lugar dos botões de ordem. O 1º toque mostra do maior pro menor (▼); o 2º, do menor pro maior (▲); no produto, A → Z e Z → A. O custo só
     chega pro admin: sem ele, as colunas são Produto e Estoque. */
  var COLUNAS_TUDO = [['Produto', 'Produto', 'az', 'za', 'de A a Z', 'de Z a A'], ['Custo unitário', 'Custo un.', 'cu-', 'cu+', 'do maior pro menor', 'do menor pro maior'],
    ['Custo total', 'Total', 'rs-', 'rs+', 'do maior pro menor', 'do menor pro maior'], ['Estoque', 'Estoque', 'qtd-', 'qtd+', 'do maior pro menor', 'do menor pro maior']];
  function cabecaTudo(indice, ordem) {
    var comRs = temCusto(indice);
    return '<div class="rt-cab' + (comRs ? ' rs' : '') + '">' + COLUNAS_TUDO.filter(function (c) { return comRs || !/^(cu|rs)/.test(c[2]); }).map(function (c) {
      var ativa = ordem === c[2] || ordem === c[3], vai = ordem === c[2] ? c[3] : c[2], produto = c[2] === 'az';
      /* a setinha: o que está em cima da lista agora — ▼ do maior pro menor, ▲ do menor pro maior (no nome, ▲ é A → Z) */
      var seta = !ativa ? '↕' : (ordem === c[2]) === produto ? '▲' : '▼';
      return '<button type="button" data-ordem="' + vai + '" aria-pressed="' + (ativa ? 'true' : 'false') + '" title="Mostrar ' + (vai === c[2] ? c[4] : c[5]) + '"><span class="so-largo">' + c[0] + '</span><span class="so-cel">' + c[1] + '</span> <i aria-hidden="true">' + seta + '</i></button>';
    }).join('') + '</div>';
  }
  /* o custo de UMA peça, com os centavos (o de menos de 10 centavos, com as casas que ele tem: R$ 0,035 não é R$ 0,04) */
  function custoUn(v) { return 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: v < 0.1 ? 4 : 2 }); }
  function lugarNoRecorte(endereco, onde) {
    if (!onde) return true;
    var pr = predioDe(endereco);
    if (!pr) return false;
    return onde.indexOf('-') >= 0 ? pr === onde : pr.split('-')[0] === onde;
  }
  /* as opções do recorte: as ruas e os prédios que TÊM algo contado (o índice), na ordem do galpão */
  function opcoesRecorte(indice, atual) {
    var prs = Object.keys((indice && indice.porPredio) || {}).filter(function (k) { return indice.porPredio[k].unidades > 0; }).sort(function (a, b) {
      var ra = a.split('-'), rb = b.split('-');
      return ra[0] === rb[0] ? Number(ra[1]) - Number(rb[1]) : (ra[0].length - rb[0].length || (ra[0] < rb[0] ? -1 : 1));
    });
    var ruas = [];
    prs.forEach(function (p) { var r = p.split('-')[0]; if (ruas.indexOf(r) < 0) ruas.push(r); });
    var op = function (v, t) { return '<option value="' + esc(v) + '"' + (v === (atual || '') ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    return op('', 'Galpão todo') + ruas.map(function (r) {
      return '<optgroup label="Rua ' + esc(r) + '">' + op(r, 'Rua ' + r + ' inteira') + prs.filter(function (p) { return p.split('-')[0] === r; }).map(function (p) { return op(p, 'Prédio ' + p); }).join('') + '</optgroup>';
    }).join('');
  }
  /* o custo chegou nesta tela? (só o admin recebe) — sem ele, a ordem por R$ não é oferecida */
  function temCusto(indice) { return ((indice && indice.produtos) || []).some(function (p) { return 'custo' in p; }); }
  function tudoHtml(indice, filtro, limite, opc) {
    var f = String(filtro || '').trim().toUpperCase(), max = limite || 300;
    var ordem = opc && ORDENS_TUDO[opc.ordem] ? opc.ordem : 'az', onde = opc && opc.onde ? String(opc.onde).toUpperCase() : '';
    var palavras = f ? f.split(/\s+/) : [];
    var lista = ((indice && indice.produtos) || []).filter(function (p) {
      var alvo = [p.nome, p.sku, p.ean].map(function (v) { return String(v || '').toUpperCase(); }).join(' ');
      return palavras.every(function (w) { return alvo.indexOf(w) >= 0; });
    }).map(function (p) {
      var locais = p.locais.filter(function (l) { return l.qtd > 0 && lugarNoRecorte(l.endereco, onde); });
      var tot = locais.reduce(function (s, l) { return s + l.qtd; }, 0);
      return { p: p, locais: locais, tot: tot, custo: ('custo' in p) && p.custo > 0 ? p.custo : null, valor: ('custo' in p) && p.custo > 0 ? tot * p.custo : null };
    }).filter(function (x) { return !onde || x.tot > 0; });
    var nome = function (x) { return String(x.p.nome || x.p.sku); };
    var az = function (a, b) { return nome(a).localeCompare(nome(b), 'pt'); };
    var cmp = {
      'az': az,
      'za': function (a, b) { return az(b, a); },
      'qtd-': function (a, b) { return b.tot - a.tot || az(a, b); },
      'qtd+': function (a, b) { return a.tot - b.tot || az(a, b); },
      /* sem custo vai pro fim nos dois sentidos: não é o "menor valor", é o valor que não se sabe */
      'rs-': function (a, b) { return (a.valor == null) - (b.valor == null) || (b.valor || 0) - (a.valor || 0) || az(a, b); },
      'rs+': function (a, b) { return (a.valor == null) - (b.valor == null) || (a.valor || 0) - (b.valor || 0) || az(a, b); },
      'cu-': function (a, b) { return (a.custo == null) - (b.custo == null) || (b.custo || 0) - (a.custo || 0) || az(a, b); },
      'cu+': function (a, b) { return (a.custo == null) - (b.custo == null) || (a.custo || 0) - (b.custo || 0) || az(a, b); }
    }[ordem];
    lista.sort(cmp);
    var verValor = temCusto(indice);
    var h = lista.slice(0, max).map(function (x) {
      var p = x.p;
      var rs = !verValor ? '' : '<span class="rk-cu">' + (x.custo != null ? custoUn(x.custo) : 'sem custo') + '</span><span class="rk-rs">' + (x.valor != null ? reais(x.valor) : '—') + '</span>';
      return '<div class="rk-item"><span class="rk-nome">' + esc(p.nome || p.sku) + '<span class="ids">' + selo(p) + 'SKU ' + esc(p.sku) + (p.ean ? ' · <span class="ean-cod">EAN ' + esc(p.ean) + '</span>' : '') + '</span>' +
        '<span class="locais">' + x.locais.map(function (l) {
          return '<button type="button" data-acao="abrir" data-end="' + esc(l.endereco) + '">' + esc(l.endereco) + ' · ' + esc(l.qtd) + '</button>';
        }).join('') + '</span>' + botaoEtiqueta(p) + '</span>' + rs + '<span class="rk-qtd">' + esc(milhar(x.tot)) + '</span></div>';
    }).join('');
    if (h) h = '<div class="rt' + (verValor ? ' rs' : '') + '">' + h + '</div>';
    var vazio = f ? 'Nada contado com "' + esc(filtro) + '"' + (onde ? ' em ' + esc(onde) : '') + '.' : (onde ? 'Nada contado em ' + esc(onde) + '.' : 'Nada contado ainda.');
    var semCusto = verValor ? lista.filter(function (x) { return x.valor == null; }).length : 0;
    /* o total do recorte (a rua ou o prédio — o dono: "R$ por prédio"): as unidades e o valor de TODOS os da lista (não só os mostrados);
       o valor só com o custo na tela, e o que não tem custo é dito ("+ ?"), nunca somado como zero */
    var un = lista.reduce(function (t, x) { return t + x.tot; }, 0), valor = lista.reduce(function (t, x) { return t + (x.valor || 0); }, 0);
    var totalTxt = !onde || !lista.length ? '' : milhar(un) + ' un.' + (verValor ? ' · 💰 ' + (valor > 0 ? reais(valor) : 'sem custo') + (valor > 0 && semCusto ? ' + ?' : '') : '');
    return { html: h || '<div class="msg">' + vazio + '</div>', total: lista.length, mostrados: Math.min(lista.length, max), semCusto: semCusto, porValor: /^(rs|cu)/.test(ordem), totalRecorte: totalTxt };
  }

  /* 11/12 — O QUE JÁ FOI CONTADO, POR EMPRESA (o dono: "Dá pra saber qtos sku foram contados, unidades até agora, só da
     GOOD. E da outra empresa tb só Girassol?"; "Deixa esse número de sku, quantos itens já contados, pra admin só ver"): os SKUs com
     peça e as peças de cada empresa do galpão, fora a área de defeito. `casa`: a desta tela (com o galpão dividido); `vizinha`: a outra,
     como veio no estoque contado ({ id, nome, erro? } — a que não carregou é dita, nunca um número a menos calado); `sep`: entre as
     empresas (' — ', ou a quebra de linha da tela) → '' (sem o índice) | "GOOD: 412 SKUs · 9.830 un. — Girassol: 380 SKUs · 7.210 un." */
  function resumoEmpresas(indice, casa, vizinha, sep) {
    if (!indice) return '';
    var por = {}, ordem = [], aqui = casa && casa.id ? casa.id : '';
    var de = function (id, nome) { if (!por[id]) { por[id] = { nome: nome, skus: 0, un: 0, t: { unidades: 0, m3: 0, semMedida: 0, semDadoM: 0, valor: 0, semCusto: 0, semDadoV: 0 } }; ordem.push(id); } return por[id]; };
    de(aqui, casa && casa.nome ? casa.nome : '');
    var viz = vizinha && vizinha.id ? vizinha : null;
    if (viz && !viz.erro) de(viz.id, viz.nome || viz.id);
    (indice.produtos || []).forEach(function (p) {
      var un = (p.locais || []).reduce(function (s, l) { return s + (l && l.qtd > 0 && !l.defeito ? l.qtd : 0); }, 0);
      if (!(un > 0)) return;
      var r = p.empresa ? de(p.empresa, p.empresa_nome || p.empresa) : por[aqui];
      r.skus++; r.un += un;
      /* (12/12) e o volume e o valor de cada empresa — o galpão todo (o custo só chega pro admin; o que não se sabe não aparece) */
      var t = r.t; t.unidades += un;
      /* (12/12, Codex #1272) o volume: o de cada lugar (fora a área de defeito), quando o servidor mandou — a caixa master pela 📏
         dela, como na posição e no prédio; sem ele, quantas × a peça */
      var vols = (p.locais || []).filter(function (l) { return l && l.qtd > 0 && !l.defeito; }), falta = false;
      if (vols.length && vols.every(function (l) { return l.volume && typeof l.volume === 'object'; })) {
        vols.forEach(function (l) { if (l.volume.m3 > 0) t.m3 += l.volume.m3; if (l.volume.falta === true) falta = true; });
        if (falta) t.semMedida++;
      } else if (!('m3' in p)) t.semDadoM++; else if (p.m3 > 0) t.m3 += un * p.m3; else t.semMedida++;
      if (!('custo' in p)) t.semDadoV++; else if (p.custo > 0) t.valor += un * p.custo; else t.semCusto++;
    });
    var n = milhar;   /* (13/12: o mesmo ponto do milhar do Total da rua — vistaGrupo) */
    return ordem.map(function (id) { var r = por[id]; return (r.nome ? r.nome + ': ' : '') + n(r.skus) + (r.skus === 1 ? ' SKU' : ' SKUs') + ' · ' + n(r.un) + ' un.' + tabelaTexto(r.t); }).join(sep || ' — ') +
      (viz && viz.erro ? (sep || ' — ') + (viz.nome || 'a outra empresa') + ': não carregou' : '');
  }

  /* as listas do 📋 Escolher: os prédios por rua; e, de um prédio, "inteiro", cada nível e cada posição */
  function opcoesPredios(ruas) {
    return '<option value="">— escolha o prédio —</option>' + (ruas || []).map(function (r) {
      return '<optgroup label="Rua ' + esc(r.rua) + '">' + r.impar.concat(r.par).sort(function (a, b) { return a.predio - b.predio; }).map(function (p) {
        return '<option value="' + esc(p.codigo) + '">' + esc(p.codigo) + ' · ' + (p.tipo === 'estante' ? 'estante' : 'porta-palete') + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  function opcoesPosicoes(p) {
    if (!p) return '<option value="">— escolha o prédio primeiro —</option>';
    var h = '<option value="P">' + esc(p.codigo) + ' · prédio inteiro</option>';
    /* do nível 01 pra cima (o dono, 01/12: "faz começar do nível 1, e não do 5") — a lista é pra achar pelo número; o
       desenho do prédio de frente é que fica com o de cima em cima, como a estrutura */
    for (var n = 1; n <= p.niveis; n++) {
      h += '<optgroup label="Nível ' + dois(n) + '"><option value="N:' + n + '">nível ' + dois(n) + ' inteiro</option>';
      for (var a = 1; a <= aptosNoNivel(p, n); a++) { var c = p.codigo + '-' + dois(n) + '-' + dois(a); h += '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }
      h += '</optgroup>';
    }
    return h;
  }

  /* 22/12 — 📦 A CAIXA 2 EM DIANTE DO PRODUTO EM MAIS DE UM VOLUME (o GH1T; docs/PRODUTO-VOLUMES.md). O dono: "Cada caixa na sua
     posição" — bipa o EAN = caixa 1; bipa GH1T-parte2 = caixa 2, e cada uma fica com a quantidade dela na posição dela. A busca do
     produto devolve o código da caixa como o PRODUTO com `parte` e `volumes`; no WMS a caixa é uma LINHA própria, com o código dela
     no lugar do SKU (lib/galpao-volume): aqui o produto da busca vira essa linha — o SKU `GH1T-parte2`, o nome com "📦 CAIXA 2/2",
     sem o EAN (o EAN é o da caixa 1; o que se bipa na caixa 2 é o código dela) e `vol` = { n, de, base }. O resto passa igual.
     (Codex #1452: a marca é `vol` — o produto da busca JÁ tem `caixa`, a lista dos códigos de barras da embalagem dele.) */
  function ehLinhaDeCaixa(p) { return !!(p && p.vol && typeof p.vol === 'object' && p.vol.base); }
  function caixaDaBusca(p) {
    if (!p || typeof p !== 'object' || ehLinhaDeCaixa(p)) return p;
    var n = Number(p.parte), de = Number(p.volumes);
    if (!(n >= 2) || !p.sku) return p;
    var o = {};
    /* (Codex #1452) sem o `id` do produto: a linha da caixa não é o produto do ID (o custo, o peso e o kit acham produto por ele) */
    for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k) && k !== 'parte' && k !== 'volumes' && k !== 'volumes_bling' && k !== 'codigo_lido' && k !== 'id') o[k] = p[k];
    o.sku = p.sku + '-parte' + n;
    o.nome = '📦 CAIXA ' + n + (de >= n ? '/' + de : '') + ' · ' + (p.nome || p.sku);
    o.ean = ''; if ('ean_bling' in o) o.ean_bling = '';
    o.vol = { n: n, de: de >= n ? de : null, base: p.sku, nome: p.nome || p.sku };
    return o;
  }
  /* (Codex #1452) a ETIQUETA da caixa: a peça que desenha (etiqueta-produto › montarZplEtiqueta) quer o PRODUTO com `parte` e `volumes`
     — é ela que põe o "VOLUME 2/2", o código `SKU-parteN` nas barras e as barras finas pra caber. A linha da caixa volta a essa forma
     (senão as barras saíam largas e cortadas, e mandar a linha com `parte` dobraria o sufixo). O que não é caixa passa igual. */
  function paraEtiqueta(p) {
    if (!ehLinhaDeCaixa(p)) return p;
    var o = {}; for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k) && k !== 'vol') o[k] = p[k];
    o.sku = p.vol.base; o.nome = p.vol.nome || p.vol.base; o.parte = p.vol.n; o.volumes = p.vol.de || p.vol.n;
    return o;
  }
  /* (Codex #1452) a etiqueta pelo CELULAR (a folha do serviço de impressão do aparelho): o que vai nas barras e no texto. O volume
     2+ leva o código `SKU-parteN` (nunca o EAN — é o mesmo da caixa 1: bipar a etiqueta escolheria a caixa errada) e o "VOLUME n/N"
     no título, como a ZPL (etiqueta-produto › montarZplEtiqueta). O resto: o EAN, ou o SKU sem EAN — como sempre. */
  function etiquetaCelular(p) {
    var n = p ? Number(p.parte) : 0, de = p ? Number(p.volumes) : 0;
    if (n >= 2 && p.sku) { var cod = p.sku + '-parte' + n; return { dados: cod, titulo: 'VOLUME ' + n + (de >= n ? '/' + de : '') + ' · ' + (p.nome || p.sku), sku: cod }; }
    return { dados: String((p && p.ean) || '').replace(/\D/g, '') || (p && p.sku), titulo: p && p.nome, sku: p && p.sku };
  }
  /* ── 22/12 — ⚖️📏 O PESO E A MEDIDA DE CADA CAIXA do produto em mais de um volume (lib/produto-volumes-caixas). O dono, perguntado
     se quem informa é o estoquista aqui ou o admin na busca do produto: "Os dois … Entao os 2 podem." O cadastro do Bling tem o peso
     e a medida do produto INTEIRO; os de cada caixa ficam no nosso registro, e a busca manda em `vol_caixas` ({ 1: { kg?, medida? },
     2: … } só das informadas; null = o registro não leu).
     caixaPM(p) → a caixa do que está escolhido (o SKU de um produto de 2+ volumes = a caixa 1; a linha da caixa = a dela):
       { base, n, de, sabe, kg, medida } | null (não é produto de 2+ volumes — nada a informar; o kit e o pai, também não) */
  function caixaPM(p) {
    if (!p || !p.sku || p.pai || p.kit) return null;
    var cx = ehLinhaDeCaixa(p), de = cx ? Number(p.vol.de) : Number(p.volumes);
    if (!cx && !(de >= 2)) return null;
    var n = cx ? Number(p.vol.n) : 1, reg = p.vol_caixas;
    var d = reg && typeof reg === 'object' ? (reg[n] || {}) : null;
    return { base: cx ? p.vol.base : p.sku, n: n, de: de >= n ? de : null, sabe: !!d, kg: d && d.kg != null ? d.kg : null, medida: d && d.medida ? d.medida : null };
  }
  function numBr(v) { return String(v).replace('.', ','); }
  /* uma linha só, pequena: o que se sabe da caixa e o ✏️ (os campos só abrem quando a pessoa pede — o padrão do dono, 02/12) */
  function caixaPMHtml(p) {
    var c = caixaPM(p); if (!c) return '';
    var rot = 'caixa ' + c.n + (c.de ? '/' + c.de : '');
    if (!c.sabe) return '<div class="cx-pm" id="cxPM">⚖️ ' + rot + ': o peso e a medida não deram pra ler agora</div>';
    var m = c.medida, tem = (c.kg != null ? numBr(c.kg) + ' kg' : 'sem peso') + ' · ' + (m ? numBr(m.l) + ' × ' + numBr(m.a) + ' × ' + numBr(m.p) + ' cm' : 'sem medida');
    var campo = function (k, rotulo, v, larg) { return '<input class="pm-' + k + '" inputmode="decimal" autocomplete="off" maxlength="' + larg + '" placeholder="' + rotulo + '" aria-label="' + rotulo + ' da caixa" value="' + esc(v == null ? '' : numBr(v)) + '">'; };
    return '<div class="cx-pm" id="cxPM"><span>⚖️ ' + rot + ': <b>' + esc(tem) + '</b></span><button type="button" data-acao="cxpm" title="o peso e a medida DESTA caixa (o Bling só tem os do produto inteiro)">✏️ ' + (c.kg != null || m ? 'Corrigir' : 'Informar') + '</button>' +
      '<span class="cx-pm-campos" hidden><span class="pm-g">' + campo('kg', 'kg', c.kg, 8) + ' kg</span><span class="pm-g">' + campo('l', 'larg', m && m.l, 5) + ' × ' + campo('a', 'alt', m && m.a, 5) + ' × ' + campo('p', 'prof', m && m.p, 5) + ' cm</span><button type="button" data-acao="cxpm-salvar">Salvar</button></span></div>';
  }
  /* o que a pessoa digitou ({ kg, l, a, p } em texto) → { corpo: { kg, medida } } (vazio = null: apaga) | { erro, campo } */
  function caixaPMLer(v) {
    var t = function (k) { return String((v && v[k]) == null ? '' : v[k]).trim(); };
    var kg = t('kg'), l = t('l'), a = t('a'), p = t('p'), corpo = {};
    if (!kg) corpo.kg = null;
    else if (!/^\d{1,4}([.,]\d{1,3})?$/.test(kg) || !(Number(kg.replace(',', '.')) >= 0.01) || Number(kg.replace(',', '.')) > 2000) return { erro: 'Peso da caixa: em kg, de 0,01 a 2000 (ex.: 22,5).', campo: 'kg' };
    else corpo.kg = kg.replace(',', '.');
    if (!l && !a && !p) corpo.medida = null;
    else {
      var tres = [['l', l, 'largura'], ['a', a, 'altura'], ['p', p, 'profundidade']];
      for (var i = 0; i < 3; i++) if (!/^\d{1,3}([.,]\d)?$/.test(tres[i][1]) || !(Number(tres[i][1].replace(',', '.')) > 0) || Number(tres[i][1].replace(',', '.')) > 500) return { erro: 'Medida da caixa: a ' + tres[i][2] + ' em cm, de 0,1 a 500 (as três; uma casa depois da vírgula no máximo).', campo: tres[i][0] };
      corpo.medida = { l: l.replace(',', '.'), a: a.replace(',', '.'), p: p.replace(',', '.') };
    }
    return { corpo: corpo };
  }
  /* depois de gravar: o produto escolhido com a caixa nova no `vol_caixas` (outro objeto — o que veio da busca não é mexido) */
  function caixaPMGravada(p, n, caixa) {
    var o = {}, reg = {}, k;
    for (k in p) if (Object.prototype.hasOwnProperty.call(p, k)) o[k] = p[k];
    for (k in (p.vol_caixas || {})) if (Object.prototype.hasOwnProperty.call(p.vol_caixas, k)) reg[k] = p.vol_caixas[k];
    if (caixa && (caixa.kg != null || caixa.medida)) reg[n] = caixa; else delete reg[n];
    o.vol_caixas = reg;
    return o;
  }
  /* a resposta inteira da busca (`produto` e, com o código nas duas empresas, `ambas`) */
  function caixasNaBusca(j) {
    if (!j || typeof j !== 'object') return j;
    var o = {}; for (var k in j) if (Object.prototype.hasOwnProperty.call(j, k)) o[k] = j[k];
    if (o.produto) o.produto = caixaDaBusca(o.produto);
    if (Array.isArray(o.ambas)) o.ambas = o.ambas.map(caixaDaBusca);
    return o;
  }
  /* o aviso de quem escolheu a CAIXA 1 (o SKU) de um produto de 2+ volumes: o que contar aqui, e o código das outras → texto | '' */
  function avisoCaixaUm(p) {
    var n = p && !ehLinhaDeCaixa(p) ? Number(p.volumes) : 0;
    if (!(n >= 2) || !p.sku) return '';
    var outras = []; for (var k = 2; k <= n; k++) outras.push(p.sku + '-parte' + k);
    return '📦 ' + p.sku + ' vem em ' + n + ' caixas: aqui conte só a CAIXA 1. A' + (n > 2 ? 's outras se contam' : ' caixa 2 se conta') + ' na posição dela, pelo código ' + outras.join(', ') + '.';
  }

  /* o que foi bipado/digitado no campo de cima: posição (inclusive a etiqueta e o código curto), prédio ("A-2"), rua ("A")
     — prédio e rua só se existem na planta; o resto é produto */
  function interpretar(texto, ruas) {
    var s = String(texto == null ? '' : texto).trim().toUpperCase();
    if (!s) return null;
    var m = /^([A-Z]{1,2})-(\d{1,2})$/.exec(s), existe = {}, temRua = {};
    (ruas || []).forEach(function (r) { temRua[r.rua] = 1; r.impar.concat(r.par).forEach(function (p) { existe[p.codigo] = p; }); });
    if (m && existe[m[1] + '-' + dois(Number(m[2]))]) return { tipo: 'predio', codigo: m[1] + '-' + dois(Number(m[2])) };
    if (/^[A-Z]{1,2}$/.test(s) && temRua[s]) return { tipo: 'rua', rua: s };
    return null;   /* posição e produto: a tela decide como sempre (ehPosicao / onde está) */
  }

  var api = { esc: esc, caberResumo: caberResumo, foto: foto, selo: selo, casa: casa, chaveDona: chaveDona, botaoEtiqueta: botaoEtiqueta, gradeDoPai: gradeDoPai, kitDeUm: kitDeUm, faixaDoKit: faixaDoKit, contaDoKit: contaDoKit, confirmaDoKit: confirmaDoKit, predioDe: predioDe, indexar: indexar, outrosLocais: outrosLocais, outrosLocaisHtml: outrosLocaisHtml, MAX_OUTROS: MAX_OUTROS, aptosNoNivel: aptosNoNivel, posicoesDe: posicoesDe, somar: somar, kgTexto: kgTexto, pesoTexto: pesoTexto, pesoDoPredio: pesoDoPredio, somarTabela: somarTabela, m3Texto: m3Texto, reais: reais, volTexto: volTexto, valorTexto: valorTexto, tabelaTexto: tabelaTexto, enderecosDoPredio: enderecosDoPredio, nomeApto: nomeApto, alvoCard: alvoCard, vistaPredio: vistaPredio, ladosNaTela: ladosNaTela, listaItens: listaItens, vizinhos: vizinhos, fraseLancamento: fraseLancamento, rotuloDesfazer: rotuloDesfazer, voltaLancamento: voltaLancamento, historicoHtml: historicoHtml,
    vistaGrupo: vistaGrupo, tudoHtml: tudoHtml, cabecaTudo: cabecaTudo, opcoesRecorte: opcoesRecorte, temCusto: temCusto, resumoEmpresas: resumoEmpresas, opcoesPredios: opcoesPredios, opcoesPosicoes: opcoesPosicoes, interpretar: interpretar,
    caixaDaBusca: caixaDaBusca, caixasNaBusca: caixasNaBusca, avisoCaixaUm: avisoCaixaUm, paraEtiqueta: paraEtiqueta, etiquetaCelular: etiquetaCelular, caixaPM: caixaPM, caixaPMHtml: caixaPMHtml, caixaPMLer: caixaPMLer, caixaPMGravada: caixaPMGravada };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.InventarioGalpao = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
