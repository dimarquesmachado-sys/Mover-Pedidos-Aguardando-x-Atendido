/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   13/12/2026 — 📊 RELATÓRIOS DO WMS · 10b: O QUE MAIS SAI (roda no NAVEGADOR — a tela injeta este arquivo — e no Node, nos
   testes). O dono: "mapa de onde as caixas q mais saem … pense td q da pra bolar e entregar de relatorio e dados e apresentar
   nessa tela de relatórios."

   De onde vem: GET <prefixo>/galpao-relatorios-saidas?dias=N (lib/checkout/rotas-galpao-relatorios › lib/galpao-saidas) — o que
   SAIU pela separação do WMS no período, das duas empresas do galpão, somado por produto e posição: { saidas: [{ sku, nome,
   endereco, vezes, unidades, ultima, empresa? }], por_dia, listas, sem_lista, ignoradas, completo, lido_desde, vizinha? }.
   "Vezes" = quantas vezes alguém foi buscar aquele produto naquela posição; "unidades" = quantas peças saíram. As saídas
   existem desde 05/12/2026 (a separação pelo WMS): de antes não há registro.

   Aqui só as peças PURAS:
     · montar: o total, por RUA, por PRÉDIO, por POSIÇÃO e por PRODUTO — com a CLASSE de cada produto (a curva ABC: os que fazem
       os primeiros 80% das saídas são A; até 95%, B; o resto, C) e de onde ele sai; o filtro (uma rua, um prédio) vale pros
       números e pras tabelas — o MAPA é sempre o galpão todo;
     · o que mais sai e está guardado LONGE (a entrada do passo 6 do WMS — onde guardar: "os mais vendidos perto da separação"):
       o produto sai do FUNDO DA RUA quando o PRÉDIO de onde ele mais sai (a soma das posições dele ali) fica da metade da rua pra
       trás, contando da entrada (o 1º prédio de cada lado é o da entrada — lib/checkout/painel/mapa-galpao; o comprimento da rua
       é o do lado mais comprido; rua de menos de 4 prédios de comprimento não tem "fundo");
     · o MAPA DE CALOR: cada prédio da planta com a cor do quanto sai dele (5 tons; o mais forte é o que mais sai);
     · os números do alto, as barrinhas por dia (o período comprido junta vários dias por barra; o dia que o relatório não leu
       inteiro não vira "nenhuma saída"), as notas (o que faltou é DITO), as tabelas (a peça da tabela é a do relatório de
       estoque — relatorio-estoque-galpao › tabelaDe) e a planilha.
   A métrica (`vezes` ou `unidades`) manda na ordem, na classe e na cor.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var INV = NODE ? require('./inventario-galpao') : raiz.InventarioGalpao;
  var EST = NODE ? require('./relatorio-estoque-galpao') : raiz.RelatorioEstoque;
  var esc = EST.esc, milhar = EST.milhar;

  var PERIODOS = [[1, 'hoje'], [7, '7 dias'], [15, '15 dias'], [30, '30 dias'], [0, 'tudo']];
  var PERIODO_PADRAO = 30;
  var NOMES_METRICA = { vezes: 'vezes', unidades: 'unidades' };
  function metricaDe(m) { return m === 'unidades' ? 'unidades' : 'vezes'; }

  /* a CLASSE de cada produto no galpão todo, pela métrica (a curva ABC): em ordem do que mais sai, A enquanto o acumulado de
     ANTES dele não chegou a 80% do total; B até 95%; C o resto — o 1º é sempre A → { 'dona|SKU': 'A' | 'B' | 'C' } */
  function classesABC(linhas, metrica) {
    var por = {}, total = 0, m = metricaDe(metrica);
    (linhas || []).forEach(function (l) { var k = chaveDe(l); por[k] = (por[k] || 0) + l[m]; total += l[m]; });
    var ks = Object.keys(por).sort(function (a, b) { return por[b] - por[a] || (a < b ? -1 : a > b ? 1 : 0); }), antes = 0, c = {};
    ks.forEach(function (k) { c[k] = antes * 100 < total * 80 ? 'A' : antes * 100 < total * 95 ? 'B' : 'C'; antes += por[k]; });
    return c;
  }
  function chaveDe(l) { return String(l.empresa || '') + '|' + String(l.sku || '').toUpperCase(); }
  /* a ordem de toda lista: o que mais sai primeiro (pela métrica; no empate, pela outra; depois pelo nome — sempre a mesma) */
  function ordemDe(metrica, nome) {
    var m = metricaDe(metrica), o = m === 'vezes' ? 'unidades' : 'vezes';
    return function (a, b) { return b[m] - a[m] || b[o] - a[o] || String(a[nome]).localeCompare(String(b[nome]), 'pt', { numeric: true }); };
  }

  /* O RELATÓRIO. `ruas`: a planta; `resp`: a resposta da rota (null/sem a lista = não chegou: NÃO SE SABE → null);
     `opc.casa`: { id, nome } da empresa da tela (o produto sem carimbo é dela); `opc.metrica`: 'vezes' | 'unidades';
     `opc.filtro`: { rua } | { predio } | null — só o que saiu dali
     → { metrica, filtro, geral: { vezes, unidades }, total: { vezes, unidades, produtos, posicoes, predios, ruas }, ruas, predios,
         posicoes, produtos, porPredio: { 'D-03': { vezes, unidades } }, porRua, max (o prédio que mais sai, na métrica),
         fora: { vezes, unidades, posicoes } | null (o que saiu de posição que não está mais na planta: conta, mas não tem lugar no mapa) } */
  function montar(ruas, resp, opc) {
    if (!resp || !Array.isArray(resp.saidas)) return null;
    var o = opc || {}, casa = o.casa || null, metrica = metricaDe(o.metrica), naPlanta = {}, lugar = {};
    EST.prediosDaPlanta(ruas).forEach(function (p) { naPlanta[p.codigo] = 1; });
    /* o lugar de cada prédio na rua, contando da ENTRADA (o 1º de cada lado é o da entrada). O comprimento da rua é o do lado mais
       comprido: dois prédios frente a frente estão na mesma altura dela, tenha o lado de cada um quantos prédios tiver */
    (ruas || []).forEach(function (r) {
      var comp = Math.max(r.impar.length, r.par.length);
      [r.impar, r.par].forEach(function (lado) { lado.forEach(function (p, i) { lugar[p.codigo] = { n: i + 1, de: comp }; }); });
    });
    var linhas = [];
    resp.saidas.forEach(function (s) {
      if (!s || !s.endereco || !(Number(s.vezes) > 0)) return;
      var pr = INV.predioDe(s.endereco) || '', dona = EST.donaDe(s, casa);
      linhas.push({ sku: String(s.sku || ''), nome: s.nome || '', endereco: String(s.endereco), predio: pr, rua: pr ? pr.split('-')[0] : '', vezes: Number(s.vezes), unidades: Number(s.unidades) || 0,
        ultima: s.ultima || '', empresa: dona.id, empresa_nome: dona.nome, fora: !pr || !naPlanta[pr] });
    });
    /* o galpão todo: o total, o mapa (por prédio e por rua da planta) e a classe de cada produto */
    var geral = { vezes: 0, unidades: 0 }, porPredio = {}, porRua = {}, fora = { vezes: 0, unidades: 0, posicoes: 0 }, posFora = {};
    linhas.forEach(function (l) {
      geral.vezes += l.vezes; geral.unidades += l.unidades;
      if (l.fora) { fora.vezes += l.vezes; fora.unidades += l.unidades; if (!posFora[l.endereco]) { posFora[l.endereco] = 1; fora.posicoes++; } return; }
      var p = porPredio[l.predio] || (porPredio[l.predio] = { vezes: 0, unidades: 0 }), r = porRua[l.rua] || (porRua[l.rua] = { vezes: 0, unidades: 0 });
      p.vezes += l.vezes; p.unidades += l.unidades; r.vezes += l.vezes; r.unidades += l.unidades;
    });
    var max = 0;
    Object.keys(porPredio).forEach(function (k) { if (porPredio[k][metrica] > max) max = porPredio[k][metrica]; });
    var classe = classesABC(linhas, metrica);
    /* o filtro: só o que saiu daquela rua ou daquele prédio */
    var f = o.filtro && o.filtro.predio ? { predio: String(o.filtro.predio) } : o.filtro && o.filtro.rua ? { rua: String(o.filtro.rua) } : null;
    var dentro = !f ? linhas : linhas.filter(function (l) { return f.predio ? l.predio === f.predio : l.rua === f.rua; });
    var base = 0;
    dentro.forEach(function (l) { base += l[metrica]; });
    var parte = function (r) { r.parte = base ? r[metrica] / base : 0; return r; };
    var comAno = maisDeUmAno(Array.isArray(resp.por_dia) ? resp.por_dia : []);   /* (o período pega mais de um ano: a "última" de cada linha leva o ano) */
    var grupo = function (chave, novo, cada) {
      var por = {}, lista = [];
      dentro.forEach(function (l) {
        var k = chave(l), r = por[k];
        if (!r) { r = por[k] = novo(l); r.vezes = 0; r.unidades = 0; r.ultima = ''; r._a = {}; r._b = {}; r._c = {}; lista.push(r); }
        r.vezes += l.vezes; r.unidades += l.unidades;
        if (l.ultima > r.ultima) r.ultima = l.ultima;
        cada(r, l);
      });
      lista.forEach(function (r) { delete r._a; delete r._b; delete r._c; parte(r); if (comAno) r.comAno = true; });
      return lista;
    };
    var conta = function (r, campo, mapa, k) { if (!r[mapa][k]) { r[mapa][k] = 1; r[campo]++; } };
    var produtos = grupo(chaveDe, function (l) { return { sku: l.sku, nome: l.nome, empresa: l.empresa, empresa_nome: l.empresa_nome, posicoes: 0, de: [], classe: classe[chaveDe(l)] || 'C' }; },
      function (r, l) { r.posicoes++; r.de.push({ endereco: l.endereco, vezes: l.vezes, unidades: l.unidades }); if (!r.nome && l.nome) r.nome = l.nome; });
    /* de onde o produto MAIS sai é o PRÉDIO — a soma, na métrica, das posições dele ali (Codex #1287: quatro saídas de cada uma de
       duas posições do D-21 são mais que cinco de uma do D-01; a posição mais forte sozinha apontava o prédio errado). As posições
       ficam nessa ordem: as do prédio de onde mais sai primeiro e, dentro do prédio, a que mais sai. `principal`: esse prédio (''
       quando a posição não tem prédio que se leia); `fundo`: ele fica da metade da rua pra trás (rua de menos de 4 prédios de
       comprimento não conta). Com o filtro, a conta é só do que saiu dali */
    var doPredio = ordemDe(metrica, 'predio'), daPosicao = ordemDe(metrica, 'endereco');
    produtos.forEach(function (r) {
      var por = {};
      r.de.forEach(function (d) {
        var pr = INV.predioDe(d.endereco) || '', x = por[pr] || (por[pr] = { predio: pr, vezes: 0, unidades: 0 });
        x.vezes += d.vezes; x.unidades += d.unidades; d._p = x;
      });
      r.de.sort(function (a, b) { return a._p === b._p ? daPosicao(a, b) : doPredio(a._p, b._p); });
      r.principal = r.de[0]._p.predio;
      r.de.forEach(function (d) { delete d._p; });
      var lg = lugar[r.principal] || null;
      r.fundo = !!(lg && lg.de >= MIN_RUA && lg.n * 2 > lg.de);
    });
    var posicoes = grupo(function (l) { return l.endereco; }, function (l) { return { endereco: l.endereco, predio: l.predio, rua: l.rua, produtos: 0, fora: l.fora }; },
      function (r, l) { conta(r, 'produtos', '_a', chaveDe(l)); });
    var predios = grupo(function (l) { return l.predio || '?'; }, function (l) { return { codigo: l.predio || '?', rua: l.rua, posicoes: 0, produtos: 0, fora: l.fora }; },
      function (r, l) { conta(r, 'posicoes', '_a', l.endereco); conta(r, 'produtos', '_b', chaveDe(l)); });
    var porRuaLista = grupo(function (l) { return l.rua || '?'; }, function (l) { return { rua: l.rua || '?', predios: 0, posicoes: 0, produtos: 0 }; },
      function (r, l) { conta(r, 'predios', '_a', l.predio || '?'); conta(r, 'posicoes', '_b', l.endereco); conta(r, 'produtos', '_c', chaveDe(l)); });
    produtos.sort(ordemDe(metrica, 'sku')); posicoes.sort(ordemDe(metrica, 'endereco')); predios.sort(ordemDe(metrica, 'codigo')); porRuaLista.sort(ordemDe(metrica, 'rua'));
    var total = { vezes: 0, unidades: 0, produtos: produtos.length, posicoes: posicoes.length, predios: predios.length, ruas: porRuaLista.length };
    dentro.forEach(function (l) { total.vezes += l.vezes; total.unidades += l.unidades; });
    return { metrica: metrica, filtro: f, geral: geral, total: total, ruas: porRuaLista, predios: predios, posicoes: posicoes, produtos: produtos,
      porPredio: porPredio, porRua: porRua, max: max, fora: fora.vezes ? fora : null };
  }

  /* ── os textos ── */
  var diaCurto = function (dia) { return String(dia).slice(8, 10) + '/' + String(dia).slice(5, 7); };
  /* o dia com o ano ("05/12/26") quando o período pega mais de um ano — "05/12" de que ano? */
  var diaRotulo = function (dia, comAno) { return diaCurto(dia) + (comAno ? '/' + String(dia).slice(2, 4) : ''); };
  var maisDeUmAno = function (serie) { return serie.length > 1 && String(serie[0].dia).slice(0, 4) !== String(serie[serie.length - 1].dia).slice(0, 4); };
  /* o dia de Brasília de um instante → 'AAAA-MM-DD' | '' */
  function diaBrasilia(iso) {
    var t = Date.parse(String(iso || '')), d = new Date(t - 3 * 3600000);
    return !isFinite(t) || isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }
  /* '2026-12-13T14:05:00.000Z' → "13/12 11:05" (a hora de Brasília; `comAno`: "13/12/26 11:05") | '' */
  function quandoCurto(iso, comAno) {
    var dia = diaBrasilia(iso);
    if (!dia) return '';
    return diaRotulo(dia, comAno) + ' ' + new Date(Date.parse(String(iso)) - 3 * 3600000).toISOString().slice(11, 16);
  }
  var saidasTexto = function (n) { return milhar(n) + (n === 1 ? ' saída' : ' saídas'); };
  var unTexto = function (n) { return milhar(n) + ' un.'; };
  var pctTexto = function (p) { return !(p > 0) ? '0%' : p >= 0.0995 ? Math.round(p * 100) + '%' : (Math.round(p * 1000) / 10).toLocaleString('pt-BR') + '%'; };
  /* o período em palavras: "hoje (13/12)", "os últimos 7 dias (07/12 a 13/12)", "desde o começo (05/12 a 13/12)" */
  function periodoTexto(resp) {
    if (!resp) return '';
    var serie = Array.isArray(resp.por_dia) ? resp.por_dia : [], ini = serie.length ? serie[0].dia : '', fim = serie.length ? serie[serie.length - 1].dia : '';
    var ano = maisDeUmAno(serie);
    var faixa = ini && fim ? ' (' + (ini === fim ? diaCurto(ini) : diaRotulo(ini, ano) + ' a ' + diaRotulo(fim, ano)) + ')' : '';
    return (resp.dias === 1 ? 'hoje' : resp.dias ? 'os últimos ' + resp.dias + ' dias' : 'desde o começo') + faixa;
  }
  /* o que o filtro diz: "Rua D" | "prédio D-03" | '' */
  function filtroTexto(f) { return f && f.predio ? 'prédio ' + f.predio : f && f.rua ? 'Rua ' + f.rua : ''; }

  /* ══════════════════════════════════════ A TELA (as peças em texto: a página só põe no lugar) ══════════════════════════════════════ */
  /* as teclas do período e da métrica (a de agora apertada) */
  function periodosHtml(dias) {
    var d = Number(dias) || 0;
    return PERIODOS.map(function (p) { return '<button type="button" data-dias="' + p[0] + '" aria-pressed="' + (p[0] === d) + '">' + esc(p[1]) + '</button>'; }).join('');
  }
  function metricasHtml(metrica) {
    var m = metricaDe(metrica);
    return '<span class="rl-por" aria-hidden="true">contar</span>' + ['vezes', 'unidades'].map(function (k) {
      return '<button type="button" data-metrica="' + k + '" aria-pressed="' + (k === m) + '" title="' + (k === 'vezes' ? 'Quantas vezes alguém foi buscar ali' : 'Quantas peças saíram dali') + '">' + NOMES_METRICA[k] + '</button>';
    }).join('');
  }
  /* o tom de um prédio no mapa: 0 (não saiu nada) a 5 (o que mais sai) — pela raiz, pro pouco não sumir ao lado do muito */
  function tomDe(v, max) { return !(v > 0) || !(max > 0) ? 0 : Math.max(1, Math.min(5, Math.ceil(5 * Math.sqrt(v / max)))); }
  /* o número pequeno dentro do quadrinho (cabem 3 letras e pouco): inteiro até 999; "1,2k" até 9.999; daí "12k" (o inteiro está
     no título do quadrinho e nas tabelas) */
  function curto(n) {
    if (n < 1000) return String(n);
    return n < 9950 ? (Math.round(n / 100) / 10).toLocaleString('pt-BR') + 'k' : milhar(Math.round(n / 1000)) + 'k';
  }
  /* o que o quadrinho do prédio e a letra da rua dizem no título (o número inteiro — dentro do quadrinho ele vai curto) */
  var NADA_SAIU = { vezes: 0, unidades: 0 };
  function quantoSaiu(s) { return s.vezes ? saidasTexto(s.vezes) + ' · ' + unTexto(s.unidades) : 'nenhuma saída no período'; }
  function tituloPredio(codigo, s) { return codigo + ': ' + quantoSaiu(s); }
  function tituloRua(rua, s) { return 'Rua ' + rua + ': ' + quantoSaiu(s); }
  /* O MAPA DE CALOR: uma faixa por rua — a letra (o toque filtra a rua) e os prédios dos dois lados (o ímpar em cima, o par
     embaixo, na ordem da planta: da entrada pro fundo), cada um com o número dele, quanto saiu (na métrica) e o tom. O toque num
     prédio filtra por ele; o que está filtrado fica marcado (aria-pressed) */
  function calorHtml(ruas, rel) {
    if (!rel) return '';
    var m = rel.metrica, f = rel.filtro || {};
    return (ruas || []).map(function (r) {
      var daRua = rel.porRua[r.rua] || NADA_SAIU;
      var lado = function (lista) {
        if (!lista.length) return '';
        return '<div class="cl-lado">' + lista.map(function (p) {
          var s = rel.porPredio[p.codigo] || NADA_SAIU, v = s[m], num = String(p.codigo).split('-')[1] || p.codigo;
          return '<button type="button" class="cl-p q' + tomDe(v, rel.max) + '" data-filtro-predio="' + esc(p.codigo) + '" aria-pressed="' + (f.predio === p.codigo) + '" title="' +
            esc(tituloPredio(p.codigo, s)) + '"><b>' + esc(num) + '</b><small>' + (v ? esc(curto(v)) : '') + '</small></button>';
        }).join('') + '</div>';
      };
      return '<div class="cl-rua"><button type="button" class="cl-letra" data-filtro-rua="' + esc(r.rua) + '" aria-pressed="' + (f.rua === r.rua) + '" title="' +
        esc(tituloRua(r.rua, daRua)) + '">' + esc(r.rua) + '</button><div class="cl-lados">' + lado(r.impar) + lado(r.par) + '</div></div>';
    }).join('');
  }
  /* (13/12) O MAPA DE CALOR NA PLANTA do galpão — o que relatorio-planta-galpao › botoesHtml pinta: o mesmo tom, o mesmo número e o
     mesmo toque do mapa em fileiras. O prédio (a rua) do desenho que não está na planta de agora: null (o desenho risca) */
  function pintaPlanta(ruas, rel) {
    if (!rel) return null;
    var m = rel.metrica, f = rel.filtro || {}, tem = {}, temRua = {};
    (ruas || []).forEach(function (r) { temRua[r.rua] = 1; r.impar.concat(r.par).forEach(function (p) { tem[p.codigo] = 1; }); });
    return { atributoPredio: 'data-filtro-predio', atributoRua: 'data-filtro-rua',
      predio: function (codigo) {
        if (!tem[codigo]) return null;
        var s = rel.porPredio[codigo] || NADA_SAIU, v = s[m];
        return { tom: tomDe(v, rel.max), valor: v ? curto(v) : '', titulo: tituloPredio(codigo, s), marcado: f.predio === codigo };
      },
      rua: function (rua) { return temRua[rua] ? { titulo: tituloRua(rua, rel.porRua[rua] || NADA_SAIU), marcado: f.rua === rua } : null; } };
  }
  /* os números do alto. Sem filtro: saídas, unidades, produtos, posições, listas e a média por dia; com o filtro (uma rua, um
     prédio) as listas e os dias não se sabem dali (a rota soma do galpão todo) — saem, e entra quanto aquilo é do galpão */
  function numerosHtml(rel, resp) {
    if (!rel) return '';
    var t = rel.total, n = EST.numero, h = '';
    var doGalpao = rel.filtro && rel.geral[rel.metrica] ? pctTexto(t[rel.metrica] / rel.geral[rel.metrica]) + ' do galpão' : '';
    h += n('Saídas', milhar(t.vezes), rel.metrica === 'vezes' ? doGalpao : '') + n('Unidades', milhar(t.unidades), rel.metrica === 'unidades' ? doGalpao : '') +
      n('Produtos', milhar(t.produtos), '') + n('Posições', milhar(t.posicoes), t.predios ? milhar(t.predios) + (t.predios === 1 ? ' prédio' : ' prédios') : '');
    if (rel.filtro || !resp) return h;
    var sem = Number(resp.sem_lista) || 0;
    /* (25/12, Codex A031) as listas são de cada empresa (cada uma separa a dela): com as duas, quantas de cada */
    var deCada = (Array.isArray(resp.leituras) ? resp.leituras : []).filter(function (l) { return l && l.listas > 0; });
    h += n('Listas', milhar(Number(resp.listas) || 0), [deCada.length > 1 ? deCada.map(function (l) { return l.nome + ' ' + milhar(l.listas); }).join(' · ') : '', sem ? '+ ' + saidasTexto(sem) + ' sem lista' : ''].filter(Boolean).join(' '));
    var serie = Array.isArray(resp.por_dia) ? resp.por_dia : [], com = serie.filter(function (d) { return d.vezes > 0; });
    if (com.length) {
      var pico = com.reduce(function (a, d) { return d[rel.metrica] > a[rel.metrica] ? d : a; }, com[0]);
      h += n('Por dia', milhar(Math.round(t[rel.metrica] / com.length)), (com.length === 1 ? '1 dia com saída' : 'média de ' + com.length + ' dias com saída') + ' · pico ' + diaRotulo(pico.dia, maisDeUmAno(serie)) + ': ' + milhar(pico[rel.metrica]));
    }
    return h;
  }
  /* as barrinhas por dia (só com mais de um dia no período): a altura pela métrica, o dia sem saída no chão.
     PERÍODO COMPRIDO (mais de MAX_BARRAS dias — o "tudo" de meses): cada barra junta vários dias seguidos (a tela de 320 não tem
     lugar pra mais barra que isso, e barra de menos de 2 px não se vê) — o pé diz de quantos.
     O DIA QUE O RELATÓRIO NÃO LEU INTEIRO (o histórico é lido pelo fim: `completo` false e `lido_desde`) não vira "nenhuma saída":
     a barra dele sai apagada, com o que se sabe — ou riscada, quando não se sabe de nenhuma */
  var MAX_BARRAS = 62;
  function diasHtml(resp, metrica) {
    var m = metricaDe(metrica), serie = resp && Array.isArray(resp.por_dia) ? resp.por_dia : [];
    if (serie.length < 2) return '';
    var cada = Math.ceil(serie.length / MAX_BARRAS), ano = maisDeUmAno(serie), cortou = resp.completo === false, corte = cortou ? diaBrasilia(resp.lido_desde) : '', barras = [];
    for (var i = 0; i < serie.length; i += cada) {
      var b = { de: serie[i].dia, ate: serie[Math.min(i + cada, serie.length) - 1].dia, vezes: 0, unidades: 0 };
      for (var j = i; j < i + cada && j < serie.length; j++) { b.vezes += Number(serie[j].vezes) || 0; b.unidades += Number(serie[j].unidades) || 0; }
      b.falta = cortou && (!corte || b.de <= corte);   /* (a barra pega o dia em que a leitura começou, ou dia de antes dele; sem saber onde cortou, todas — Codex A034) */
      barras.push(b);
    }
    var max = barras.reduce(function (a, b) { return Math.max(a, b[m]); }, 0);
    if (!max) return '';
    var rotulo = function (b) { return diaRotulo(b.de, ano) + (b.ate === b.de ? '' : ' a ' + diaRotulo(b.ate, ano)); };
    var faixa = 'de ' + diaRotulo(serie[0].dia, ano) + ' a ' + diaRotulo(serie[serie.length - 1].dia, ano), deQuantos = cada > 1 ? 'cada barra: ' + cada + ' dias' : '';
    return '<div class="cl-dias" role="img" aria-label="' + esc('Saídas por dia, ' + faixa + (deQuantos ? ' (' + deQuantos + ')' : '')) + '">' + barras.map(function (b) {
      var alto = b[m] ? Math.max(4, Math.round((b[m] / max) * 100)) : 0;
      var oQue = b.vezes ? saidasTexto(b.vezes) + ' · ' + unTexto(b.unidades) + (b.falta ? ' (incompleto: o relatório não leu o histórico até aqui)' : '')
        : b.falta ? 'não se sabe (o relatório não leu o histórico até aqui)' : 'nenhuma saída';
      return '<i' + (alto ? ' style="height:' + alto + '%"' : '') + (b.falta ? ' class="' + (alto ? 'p' : 'n') + '"' : alto ? '' : ' class="z"') + ' title="' + esc(rotulo(b) + ': ' + oQue) + '"></i>';
    }).join('') + '</div><div class="cl-dias-pe"><span>' + esc(diaRotulo(serie[0].dia, ano)) + '</span>' + (deQuantos ? '<span>' + esc(deQuantos) + '</span>' : '') + '<span>' + esc(diaRotulo(serie[serie.length - 1].dia, ano)) + '</span></div>';
  }
  /* 25/12 (auditoria do Codex, A025/A032 a A034) — A LEITURA DE UMA EMPRESA numa resposta das rotas dos relatórios (`leituras`, uma por
     empresa consultada; `id` '' = a daqui) → { lida (sem erro), ok (lida, e se sabe até onde), completo, lido_desde, ignoradas, nome }. A que não está na
     lista NÃO FOI LIDA. (A resposta sem `leituras`, de um servidor de antes: o que a resposta inteira diz.) */
  function leituraDe(resp, id) {
    var r = resp || {}, v = r.vizinha, quem = String(id == null ? '' : id);
    if (!Array.isArray(r.leituras)) {
      var erro = Boolean(v && v.erro && v.id != null && String(v.id) === quem);
      return { lida: !erro, ok: !erro, completo: !erro && r.completo !== false, lido_desde: r.lido_desde || null, ignoradas: Number(r.ignoradas) || 0, nome: erro ? String(v.nome || v.id) : '' };
    }
    var l = r.leituras.filter(function (x) { return x && (quem ? String(x.id) === quem : x.propria === true); })[0];
    if (!l) return { lida: false, ok: false, completo: false, lido_desde: null, ignoradas: 0, nome: '' };
    var completo = !l.erro && l.completo !== false;
    return { lida: !l.erro, ok: !l.erro && (completo || Boolean(diaBrasilia(l.lido_desde))), completo: completo, lido_desde: l.lido_desde || null, ignoradas: Number(l.ignoradas) || 0, nome: String(l.nome || l.id || '') };
  }
  /* a resposta vista de UMA empresa: o período incompleto e as linhas fora da conta são os dela, não os da outra */
  function respDaEmpresa(resp, id) {
    if (!resp || !Array.isArray(resp.leituras)) return resp;
    var l = leituraDe(resp, id);
    return Object.assign({}, resp, { completo: l.completo, lido_desde: l.lido_desde, ignoradas: l.ignoradas, vizinha: null });
  }
  /* a outra empresa do galpão, que a tela conhece por outra leitura, e que ESTA resposta nem consultou: falta, dita como a que não carregou */
  function comEsperada(resp, esperada) {
    if (!resp || !Array.isArray(resp.leituras) || !esperada || !esperada.id || resp.leituras.some(function (x) { return x && String(x.id) === String(esperada.id); })) return resp;
    return Object.assign({}, resp, { vizinha: { id: String(esperada.id), nome: String(esperada.nome || esperada.id), erro: 'não foi consultada' } });
  }
  /* as notas: o que FALTOU é dito (a outra empresa que não carregou, o histórico que não foi lido até o começo do período, a
     linha que não deu pra ler) e o que saiu de posição que não está mais na planta */
  function notasHtml(rel, resp) {
    if (!rel || !resp) return '';
    var h = '', nota = function (cls, forte, texto) { h += '<div class="rl-nota' + (cls ? ' ' + cls : '') + '"><b>' + esc(forte) + '</b> — ' + esc(texto) + '</div>'; };
    if (resp.vizinha && resp.vizinha.erro) nota('fora', '⚠️ Sem as saídas da ' + (resp.vizinha.nome || 'outra empresa do galpão'), 'o histórico dela não carregou: os números são só os daqui.');
    if (resp.completo === false) nota('fora', '⚠️ Período incompleto', 'o histórico é maior do que o relatório lê de uma vez' + (resp.lido_desde ? ': as saídas de antes de ' + quandoCurto(resp.lido_desde, maisDeUmAno(Array.isArray(resp.por_dia) ? resp.por_dia : [])) + ' podem estar faltando.' : '.'));
    if (Number(resp.ignoradas) > 0) nota('fora', '⚠️ Fora da conta', milhar(resp.ignoradas) + (Number(resp.ignoradas) === 1 ? ' linha do histórico sem posição ou sem quantidade.' : ' linhas do histórico sem posição ou sem quantidade.'));
    if (rel.fora) nota('', '📍 Fora do mapa', saidasTexto(rel.fora.vezes) + ' (' + unTexto(rel.fora.unidades) + ') de ' + milhar(rel.fora.posicoes) + (rel.fora.posicoes === 1 ? ' posição que não está' : ' posições que não estão') + ' mais na planta: ' +
      (rel.fora.vezes === 1 ? 'conta' : 'contam') + ' no total.');
    return h;
  }
  /* a curva ABC numa linha: "Classe A: 12 produtos fazem 80% das saídas · B: 20 · C: 55" (do galpão todo — com o filtro, dos produtos dali) */
  function abcTexto(rel) {
    if (!rel || !rel.produtos.length) return '';
    var n = { A: 0, B: 0, C: 0 }, doA = 0;
    rel.produtos.forEach(function (p) { n[p.classe]++; if (p.classe === 'A') doA += p[rel.metrica]; });
    var tot = rel.total[rel.metrica];
    return 'Classe A: ' + milhar(n.A) + (n.A === 1 ? ' produto faz ' : ' produtos fazem ') + pctTexto(tot ? doA / tot : 0) + (rel.metrica === 'vezes' ? ' das saídas' : ' das unidades') + ' · B: ' + milhar(n.B) + ' · C: ' + milhar(n.C);
  }

  /* o total em pedaços curtos, pro pé da tela estreita (o resultado fica embaixo do mapa): de onde ("o galpão todo", "Rua D",
     "prédio D-03"), as saídas e as unidades — um <span> por pedaço (a linha quebra entre eles) */
  function resumoCurtoHtml(rel) {
    if (!rel) return '';
    return [filtroTexto(rel.filtro) || 'o galpão todo', saidasTexto(rel.total.vezes), unTexto(rel.total.unidades)].map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('');
  }
  /* as abas dos RELATÓRIOS da tela (um aberto por vez) */
  var RELATORIOS = [['estoque', '📦 Estoque'], ['saidas', '🔥 O que mais sai'], ['caminho', '🚶 O caminho'], ['parado', '🧊 Parado e espaço'], ['espaco', '📏 Espaço'], ['casas', '🏠 Casas'], ['resultado', '📈 Resultado'], ['peso', '⚖️ Peso']];   /* (21/12, 6h: o peso contra os limites) */   /* (13/12, 10d: o 4º; 17/12, 6f2c1: as casas) */
  function relatoriosHtml(aberto) {
    return RELATORIOS.map(function (r) { return '<button type="button" role="tab" data-rel="' + r[0] + '" aria-selected="' + (r[0] === aberto) + '">' + esc(r[1]) + '</button>'; }).join('');
  }
  /* os produtos da classe A que saem do FUNDO da rua — quem mais anda pra buscar o que mais sai (a entrada do passo 6: onde guardar):
     "Da classe A, 3 produtos saem do fundo da rua (da metade pra trás): KJ-1 (D-21), … e mais 2" | '' (nenhum) — o prédio dito é o
     de onde o produto mais sai */
  var MIN_RUA = 4, MAX_FUNDO = 4;   /* (MIN_RUA: de quantos prédios de comprimento a rua precisa pra ter "fundo") */
  function fundoTexto(rel) {
    if (!rel) return '';
    var l = rel.produtos.filter(function (p) { return p.classe === 'A' && p.fundo; });
    if (!l.length) return '';
    return 'Da classe A, ' + milhar(l.length) + (l.length === 1 ? ' produto sai' : ' produtos saem') + ' do fundo da rua (da metade pra trás): ' +
      l.slice(0, MAX_FUNDO).map(function (p) { return p.sku + ' (' + p.principal + ')'; }).join(', ') + (l.length > MAX_FUNDO ? ' e mais ' + (l.length - MAX_FUNDO) : '');
  }
  /* ── as tabelas. As colunas: [título, o campo da ordem, como escrever a célula, a classe, o que vai na frente/atrás na tela estreita] ── */
  var MAX_DE = 2;   /* de quantas posições o produto mostra o nome (o resto: "e mais N") */
  function deOnde(l) {
    var p = l.de.slice(0, MAX_DE).map(function (d) { return d.endereco + ' (' + milhar(d.vezes) + '×)'; }).join(', ');
    return p + (l.de.length > MAX_DE ? ' e mais ' + (l.de.length - MAX_DE) : '');
  }
  var COL_V = ['Saídas', 'vezes', function (l) { return milhar(l.vezes); }, 'num', function (l) { return ['', l.vezes === 1 ? ' saída' : ' saídas']; }];
  var COL_U = ['Unidades', 'unidades', function (l) { return milhar(l.unidades); }, 'num', ['', ' un.']];
  var COL_P = ['%', 'parte', function (l) { return pctTexto(l.parte); }, 'num', ['', ' do total']];   /* (na tela estreita o número vai sem o título da coluna: "2,2% do total") */
  var COL_ULT = ['Última', 'ultima', function (l) { return quandoCurto(l.ultima, l.comAno); }, 'num qd', ['última ', '']];   /* (`qd`: coluna de data — a lista de ordenar diz "a mais nova primeiro") */
  var n1 = function (campo, um, varios) { return function (l) { return ['', l[campo] === 1 ? um : varios]; }; };
  var TABELAS = {
    produtos: [['Produto', 'nome', function (l) { return l.nome || l.sku; }, 'nome'], ['SKU', 'sku', function (l) { return l.sku; }, 'sku', ['SKU ', '']], ['Empresa', 'empresa_nome', function (l) { return l.empresa_nome || ''; }, 'emp'],
      ['Classe', 'classe', function (l) { return l.classe; }, 'cls', ['classe ', '']], COL_V, COL_U, COL_P, ['De onde', 'posicoes', deOnde, 'onde', ['📍 ', '']], COL_ULT],
    posicoes: [['Posição', 'endereco', function (l) { return l.endereco + (l.fora ? ' (fora da planta)' : ''); }, 'nome'], COL_V, COL_U, COL_P,
      ['Produtos', 'produtos', function (l) { return milhar(l.produtos); }, 'num', n1('produtos', ' produto', ' produtos')], COL_ULT],
    predios: [['Prédio', 'codigo', function (l) { return l.codigo + (l.fora ? ' (fora da planta)' : ''); }, 'nome'], COL_V, COL_U, COL_P,
      ['Posições', 'posicoes', function (l) { return milhar(l.posicoes); }, 'num', n1('posicoes', ' posição', ' posições')], ['Produtos', 'produtos', function (l) { return milhar(l.produtos); }, 'num', n1('produtos', ' produto', ' produtos')], COL_ULT],
    ruas: [['Rua', 'rua', function (l) { return 'Rua ' + l.rua; }, 'nome'], COL_V, COL_U, COL_P, ['Prédios', 'predios', function (l) { return milhar(l.predios); }, 'num', n1('predios', ' prédio', ' prédios')],
      ['Posições', 'posicoes', function (l) { return milhar(l.posicoes); }, 'num', n1('posicoes', ' posição', ' posições')], ['Produtos', 'produtos', function (l) { return milhar(l.produtos); }, 'num', n1('produtos', ' produto', ' produtos')]],
  };
  var NOMES_QUEBRA = { produtos: 'Por produto', posicoes: 'Por posição', predios: 'Por prédio', ruas: 'Por rua' };
  var NOMES_ABA = { produtos: 'Produto', posicoes: 'Posição', predios: 'Prédio', ruas: 'Rua' };
  /* as quebras que o relatório tem: com um prédio filtrado, por prédio e por rua não dizem nada (uma linha só); com uma rua, por rua */
  function quebrasDe(rel) {
    if (!rel || !rel.total.vezes) return [];
    return ['produtos', 'posicoes'].concat(rel.filtro && rel.filtro.predio ? [] : ['predios'], rel.filtro ? [] : ['ruas']);
  }
  function quebrasHtml(rel, atual) {
    var l = quebrasDe(rel);
    return (l.length ? '<span class="rl-por" aria-hidden="true">por</span>' : '') + l.map(function (q) {
      return '<button type="button" role="tab" data-quebra="' + q + '" aria-selected="' + (q === atual) + '" aria-label="' + esc(NOMES_QUEBRA[q]) + '">' + esc(NOMES_ABA[q]) + ' <small>' + esc(milhar((rel[q] || []).length)) + '</small></button>';
    }).join('');
  }
  /* `ordem` null = como veio do montar: o que mais sai primeiro */
  function tabelaHtml(rel, quebra, ordem, limite) {
    var cols = TABELAS[quebra];
    if (!cols) return { html: '', total: 0, mostradas: 0, linhas: [] };
    return EST.tabelaDe(cols, rel ? (rel[quebra] || []) : [], ordem, limite, { quebra: quebra,
      atributos: quebra === 'produtos' ? function (l) { return ' data-classe="' + esc(l.classe) + '"' + (l.fundo ? ' data-fundo="1"' : ''); } : null });
  }
  function ordensHtml(quebra, ordem) { return EST.ordensDe(TABELAS[quebra] || [], ordem, 'o que mais sai primeiro'); }
  function proximaOrdem(quebra, ordem, coluna) { return EST.proximaOrdemDe(TABELAS[quebra] || [], ordem, coluna); }

  /* ── a planilha (.csv) da quebra aberta (a célula é a do relatório de estoque: `;`, a vírgula no decimal, sem virar fórmula) ── */
  var pctNum = function (l) { return Math.round(l.parte * 10000) / 100; };
  var COLUNAS = {
    produtos: [['SKU', 'sku'], ['Produto', 'nome'], ['Empresa', 'empresa_nome'], ['Classe ABC', 'classe'], ['Saídas (vezes)', 'vezes'], ['Unidades', 'unidades'], ['% do total', pctNum], ['Posições de onde saiu', 'posicoes'],
      ['De onde', function (l) { return l.de.map(function (d) { return d.endereco + ' (' + d.vezes + 'x, ' + d.unidades + ' un.)'; }).join(' | '); }], ['Prédio de onde mais sai', 'principal'], ['Sai do fundo da rua', function (l) { return l.fundo ? 'sim' : ''; }],
      ['Última saída', function (l) { return quandoCurto(l.ultima, l.comAno); }]],
    posicoes: [['Posição', 'endereco'], ['Prédio', 'predio'], ['Rua', 'rua'], ['Saídas (vezes)', 'vezes'], ['Unidades', 'unidades'], ['% do total', pctNum], ['Produtos', 'produtos'], ['Última saída', function (l) { return quandoCurto(l.ultima, l.comAno); }]],
    predios: [['Prédio', 'codigo'], ['Rua', 'rua'], ['Saídas (vezes)', 'vezes'], ['Unidades', 'unidades'], ['% do total', pctNum], ['Posições', 'posicoes'], ['Produtos', 'produtos'], ['Última saída', function (l) { return quandoCurto(l.ultima, l.comAno); }]],
    ruas: [['Rua', 'rua'], ['Saídas (vezes)', 'vezes'], ['Unidades', 'unidades'], ['% do total', pctNum], ['Prédios', 'predios'], ['Posições', 'posicoes'], ['Produtos', 'produtos']],
  };
  function csv(quebra, linhas) {
    var cols = COLUNAS[quebra];
    if (!cols) return '';
    var ler = function (l, c) { return typeof c === 'function' ? c(l) : l[c]; };
    return [cols.map(function (c) { return EST.celula(c[0]); }).join(';')].concat((linhas || []).map(function (l) {
      return cols.map(function (c) { return EST.celula(ler(l, c[1])); }).join(';');
    })).join('\r\n') + '\r\n';
  }
  /* "saidas-os-ultimos-7-dias-rua-d-por-produto-2026-12-13.csv" */
  function nomeDaPlanilha(resp, rel, quebra, dia) {
    return EST.nomeDeArquivo(['saidas', resp && resp.dias === 1 ? 'hoje' : resp && resp.dias ? resp.dias + ' dias' : 'tudo', rel ? filtroTexto(rel.filtro) : '', NOMES_QUEBRA[quebra] || quebra, String(dia || '').slice(0, 10)]);
  }

  var api = { montar: montar, classesABC: classesABC, tomDe: tomDe, periodoTexto: periodoTexto, filtroTexto: filtroTexto, quandoCurto: quandoCurto, leituraDe: leituraDe, respDaEmpresa: respDaEmpresa, comEsperada: comEsperada, diaBrasilia: diaBrasilia, diaRotulo: diaRotulo, pctTexto: pctTexto,
    periodosHtml: periodosHtml, metricasHtml: metricasHtml, calorHtml: calorHtml, pintaPlanta: pintaPlanta, curto: curto, resumoCurtoHtml: resumoCurtoHtml, relatoriosHtml: relatoriosHtml, RELATORIOS: RELATORIOS, numerosHtml: numerosHtml, diasHtml: diasHtml, notasHtml: notasHtml, abcTexto: abcTexto, fundoTexto: fundoTexto,
    quebrasDe: quebrasDe, quebrasHtml: quebrasHtml, tabelaHtml: tabelaHtml, ordensHtml: ordensHtml, proximaOrdem: proximaOrdem, csv: csv, nomeDaPlanilha: nomeDaPlanilha,
    PERIODOS: PERIODOS, PERIODO_PADRAO: PERIODO_PADRAO, NOMES_QUEBRA: NOMES_QUEBRA };
  if (NODE) module.exports = api;
  else raiz.RelatorioSaidas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
