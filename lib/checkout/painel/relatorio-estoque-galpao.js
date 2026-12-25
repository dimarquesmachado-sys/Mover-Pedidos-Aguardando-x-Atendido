/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   13/12/2026 — 📊 RELATÓRIOS DO WMS · 10a: O ESTOQUE DO QUE FOR MARCADO (roda no NAVEGADOR — a tela injeta este arquivo — e no
   Node, nos testes). O dono: "Tem parte de relatório? Pra usar pra isso, ver qtas unidades alguns prédios, todos de uma rua, todo
   galpao … volume de um ou mais prédios, da rua roda, do galpao ou 2 ruas etc, mm coisa pra dizer unidades , volumes, custo etc
   enfim, pense td q da pra bolar e entregar de relatorio e dados e apresentar nessa tela de relatórios."

   Aqui só as peças PURAS do relatório de estoque: dos prédios marcados (`sel`), com a planta (GET <prefixo>/enderecos-planta) e
   o estoque contado (GET <prefixo>/localizacao-tudo, já indexado por inventario-galpao › indexar), saem
     · o TOTAL do que está marcado — prédios (e quantos com estoque), posições da planta (e quantas ocupadas), SKUs DIFERENTES
       (o mesmo produto em dois prédios conta uma vez), unidades, peso, volume e custo;
     · a quebra POR RUA, POR PRÉDIO, POR EMPRESA (o galpão é dividido: cada produto tem a dona) e POR PRODUTO;
     · o que dali está em ÁREA DE DEFEITO (o prédio inteiro ou as posições marcadas — lib/galpao-planta), à parte: o total diz
       tudo o que está nos prédios marcados, e o defeito é dito junto, nunca escondido;
     · a planilha (.csv) da quebra que estiver na tela.
   As contas são as do 🗺️ Mapa (inventario-galpao › somar, somarTabela): o que não se sabe (os pesos que não leram, a tabela do
   Bling que falta, o produto sem medida ou sem custo) fica SEM número e é contado — nunca um zero no lugar.
   O custo só existe no estoque contado que o servidor manda pra sessão de admin — e a tela inteira é só do admin
   (lib/checkout/rotas-galpao-relatorios).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  var INV = typeof module !== 'undefined' && module.exports ? require('./inventario-galpao') : raiz.InventarioGalpao;

  /* os prédios da planta, na ordem dela (a rua, o lado ímpar e depois o par) → [{ …prédio }] */
  function prediosDaPlanta(ruas) {
    var l = [];
    (ruas || []).forEach(function (r) { r.impar.concat(r.par).forEach(function (p) { l.push(p); }); });
    return l;
  }
  /* as posições de ÁREA DE DEFEITO de um prédio: todas as dele (o prédio inteiro é de defeito) ou as marcadas uma a uma */
  function defeitoDoPredio(p, enderecos) {
    if (!p) return [];
    if (p.defeito === true) return enderecos.slice();
    var marcadas = Array.isArray(p.defeitoPos) ? p.defeitoPos : [];
    return enderecos.filter(function (c) { return marcadas.indexOf(c) >= 0; });
  }
  /* a soma de um conjunto de posições → uma LINHA do relatório (as contas são as do 🗺️ Mapa) */
  function linha(indice, enderecos, extra) {
    var s = INV.somar(indice, enderecos), t = INV.somarTabela(indice, enderecos);
    return Object.assign({ skus: s.skus, unidades: s.unidades, ocupadas: s.posicoes,
      kg: s.kg, semPeso: s.semPeso, semDado: s.semDado,
      m3: t.m3, semMedida: t.semMedida, semDadoM: t.semDadoM, valor: t.valor, semCusto: t.semCusto, semDadoV: t.semDadoV }, extra || {});
  }
  /* a dona de um item do estoque contado: a que veio carimbada (o produto da vizinha) ou a da tela */
  function donaDe(x, casa) {
    return x && x.empresa ? { id: String(x.empresa), nome: String(x.empresa_nome || x.empresa) } : { id: casa && casa.id ? String(casa.id) : '', nome: casa && casa.nome ? String(casa.nome) : '' };
  }
  /* (13/12) A EMPRESA DOS RELATÓRIOS — o dono: "Parte relatorio, pro admin, deixa eu escolher girassol, good uma d cada vez ou ver
     ambas." As empresas do galpão dividido → [{ id, nome }] (a da tela primeiro) | [] (galpão de uma empresa só: sem escolha).
     `vizinha`: { id, nome } a outra do galpão (a que as rotas dizem) */
  function empresasDoGalpao(casa, vizinha) {
    if (!casa || !casa.id || !vizinha || !vizinha.id || String(vizinha.id) === String(casa.id)) return [];
    return [{ id: String(casa.id), nome: String(casa.nome || casa.id) }, { id: String(vizinha.id), nome: String(vizinha.nome || vizinha.id) }];
  }
  /* a escolhida que vale: uma das do galpão | '' (as duas) */
  function empresaDe(pedida, empresas) { return (empresas || []).some(function (e) { return e.id === pedida; }) ? String(pedida) : ''; }
  /* só o que é de uma empresa (o produto, a saída, a viagem — a dona carimbada, ou a da tela); `id` '' = tudo */
  function daEmpresa(lista, id, casa) { return !id ? (lista || []) : (lista || []).filter(function (x) { return x && donaDe(x, casa).id === id; }); }
  /* as teclas: as duas | uma | outra (a de agora apertada); sem escolha, nada */
  function empresasHtml(empresas, sel) {
    if (!empresas || !empresas.length) return '';
    return [{ id: '', nome: 'as duas' }].concat(empresas).map(function (e) {
      return '<button type="button" data-rel-empresa="' + (e.id ? esc(e.id) : '-') + '" aria-pressed="' + (e.id === (sel || '')) + '">' + esc(e.nome) + '</button>';
    }).join('');
  }
  /* "da Girassol" — pro título do relatório e pro nome da planilha; '' = as duas */
  function nomeDaEmpresa(id, empresas) { var e = (empresas || []).filter(function (x) { return x.id === id; })[0]; return e ? e.nome : ''; }

  /* só os itens de UMA empresa, nas mesmas posições (um índice pequeno, com o `porEnd` filtrado) */
  function soDaEmpresa(indice, id, casa) {
    var porEnd = {};
    Object.keys(indice.porEnd).forEach(function (c) {
      var l = indice.porEnd[c].filter(function (x) { return donaDe(x, casa).id === id; });
      if (l.length) porEnd[c] = l;
    });
    return { porEnd: porEnd };
  }

  /* O RELATÓRIO. `ruas`: a planta; `indice`: inventario-galpao › indexar (null = o estoque contado não chegou — NÃO SE SABE);
     `sel`: os códigos dos prédios marcados (os que não existem na planta saem); `opc.casa`: { id, nome } da empresa da tela
     → null (sem o índice) | { predios:[linha…], ruas:[linha…], total: linha, empresas:[linha…], defeito: linha|null,
       produtos:[…], marcados, comEstoque, semPredio: linha|null, soEmpresa }
     `opc.soEmpresa` (13/12): o nome da empresa quando o índice é só dela — a posição sem o estoque DELA pode ter o da outra: o
     número das posições não diz "livre" (diz "com estoque da Girassol")
     `semPredio`: o que está contado em posição de prédio que NÃO está na planta (o prédio tirado, o código que não é de posição):
     não dá pra marcar — fica fora de toda seleção, e a tela diz (o "galpão todo" não pode calar o que ficou de fora).
     Uma linha: { codigo|rua|nome, skus, unidades, posicoes (as da planta), ocupadas (as com estoque — com as que saíram da planta),
       foraDaPlanta, kg, semPeso, semDado, m3, semMedida, semDadoM, valor, semCusto, semDadoV, … } */
  function montar(ruas, indice, sel, opc) {
    if (!indice || !indice.porEnd) return null;
    var casa = (opc && opc.casa) || null, marcado = {}, naPlanta = {};
    (sel || []).forEach(function (c) { marcado[c] = 1; });
    prediosDaPlanta(ruas).forEach(function (p) { naPlanta[p.codigo] = 1; });
    var orfas = Object.keys(indice.porEnd).filter(function (c) { var pr = INV.predioDe(c); return !pr || !naPlanta[pr]; });
    var semPredio = orfas.length ? linha(indice, orfas, { posicoes: orfas.length }) : null;
    var todas = [], doDefeito = [], linhasPredio = [], linhasRua = [], posicoesTotal = 0, foraTotal = 0, comEstoque = 0, marcados = 0;
    (ruas || []).forEach(function (r) {
      var daRua = [], nRua = 0, comRua = 0, posRua = 0, foraRua = 0;
      r.impar.concat(r.par).forEach(function (p) {
        if (!marcado[p.codigo]) return;
        var planta = INV.posicoesDe(p), ends = INV.enderecosDoPredio(p, indice), fora = ends.length - planta.length;
        var def = defeitoDoPredio(p, ends);
        var l = linha(indice, ends, { codigo: p.codigo, rua: r.rua, tipo: p.tipo === 'estante' ? 'estante' : 'porta-palete', posicoes: planta.length, foraDaPlanta: fora,
          defeito: p.defeito === true ? 'todo' : def.length ? 'parte' : '' });
        linhasPredio.push(l);
        ends.forEach(function (c) { daRua.push(c); todas.push(c); });
        def.forEach(function (c) { doDefeito.push(c); });
        nRua++; marcados++; posRua += planta.length; foraRua += fora;
        if (l.unidades > 0) { comRua++; comEstoque++; }
      });
      if (!nRua) return;
      posicoesTotal += posRua; foraTotal += foraRua;
      linhasRua.push(linha(indice, daRua, { rua: r.rua, predios: nRua, comEstoque: comRua, daRua: r.impar.length + r.par.length, posicoes: posRua, foraDaPlanta: foraRua }));
    });
    var total = linha(indice, todas, { predios: marcados, comEstoque: comEstoque, posicoes: posicoesTotal, foraDaPlanta: foraTotal });
    /* por empresa: a dona de cada produto (o galpão dividido) — só as que têm peça no que foi marcado, a da tela primeiro */
    var donas = {}, ordem = [];
    todas.forEach(function (c) { (indice.porEnd[c] || []).forEach(function (x) { var d = donaDe(x, casa); if (!donas[d.id]) { donas[d.id] = d; ordem.push(d.id); } }); });
    var aqui = casa && casa.id ? String(casa.id) : '';
    ordem.sort(function (a, b) { return (a === aqui ? 0 : 1) - (b === aqui ? 0 : 1) || String(donas[a].nome).localeCompare(String(donas[b].nome), 'pt'); });
    var empresas = ordem.map(function (id) { return linha(soDaEmpresa(indice, id, casa), todas, { empresa: id, nome: donas[id].nome }); });
    var defeito = doDefeito.length ? linha(indice, doDefeito, { posicoes: doDefeito.length }) : null;
    return { predios: linhasPredio, ruas: linhasRua, total: total, empresas: empresas, defeito: defeito && defeito.unidades > 0 ? defeito : null,
      produtos: produtosDe(indice, todas, casa), marcados: marcados, comEstoque: comEstoque, semPredio: semPredio && semPredio.unidades > 0 ? semPredio : null,
      soEmpresa: opc && opc.soEmpresa ? String(opc.soEmpresa) : '' };
  }

  /* POR PRODUTO: o que cada produto tem nas posições marcadas → [{ sku, nome, empresa, empresa_nome, unidades, posicoes, kg|null,
     m3|null, valor|null, img|null, onde: [{ endereco, qtd }] (na ordem de `enderecos` — a da planta) }] — null = não se sabe (sem o peso, a medida
     ou o custo, ou o dado não veio); a de mais unidades primeiro.
     O volume é o do que ESTÁ na posição quando o servidor mandou (a 📦 caixa master pela 📏 dela), como no mapa. */
  function produtosDe(indice, enderecos, casa) {
    var por = {}, lista = [];
    enderecos.forEach(function (c) {
      (indice.porEnd[c] || []).forEach(function (x) {
        var d = donaDe(x, casa), k = d.id + '|' + String(x.sku).toUpperCase(), r = por[k];
        if (!r) { r = por[k] = { sku: x.sku, nome: x.nome || '', empresa: d.id, empresa_nome: d.nome, unidades: 0, posicoes: 0, kg: 0, m3: 0, valor: 0, img: null, onde: [], _kg: true, _m3: true, _v: true }; lista.push(r); }
        r.unidades += x.qtd; r.posicoes++; r.onde.push({ endereco: c, qtd: x.qtd });
        if (x.img) r.img = x.img;
        if (x.kg > 0) r.kg += x.qtd * x.kg; else r._kg = false;
        if (x.volume) { r.m3 += x.volume.m3; if (x.volume.falta) r._m3 = false; }
        else if (x.m3 > 0) r.m3 += x.qtd * x.m3; else r._m3 = false;
        if (x.custo > 0) r.valor += x.qtd * x.custo; else r._v = false;
      });
    });
    lista.forEach(function (r) {
      if (!r._kg) r.kg = null; if (!r._m3) r.m3 = null; if (!r._v) r.valor = null;
      delete r._kg; delete r._m3; delete r._v;
    });
    return lista.sort(function (a, b) { return b.unidades - a.unidades || String(a.sku).localeCompare(String(b.sku), 'pt'); });
  }

  /* (13/12) O QUE TEM NUM PRÉDIO — o dono, com o print da quebra por prédio: "Relaciona o nome e o q tem d produtos nesses lugares,
     qtdade, volume, etc pra nao precisar sair da tela e ter q.consultar em outro lugar." `codigo`: um prédio da planta; `opc.casa`:
     a empresa da tela → null (o prédio não está na planta, ou o estoque contado não veio — não se sabe) | { codigo, rua, soma (a
     linha do prédio: as contas do 🗺️ Mapa), produtos (produtosDe: cada um com as posições dele no prédio e a foto), defeito: {
     endereço: 1 } (as posições de área de defeito), fora: { endereço: 1 } (as que saíram da planta e ainda têm estoque) } */
  function predioDetalhe(ruas, indice, codigo, opc) {
    if (!indice || !indice.porEnd) return null;
    var p = null, rua = '';
    (ruas || []).some(function (r) { return r.impar.concat(r.par).some(function (x) { if (x.codigo !== codigo) return false; p = x; rua = r.rua; return true; }); });
    if (!p) return null;
    var ends = INV.enderecosDoPredio(p, indice), defeito = {}, fora = {}, planta = {};
    defeitoDoPredio(p, ends).forEach(function (c) { defeito[c] = 1; });
    INV.posicoesDe(p).forEach(function (c) { planta[c] = 1; });
    ends.forEach(function (c) { if (!planta[c]) fora[c] = 1; });
    return { codigo: p.codigo, rua: rua, soma: linha(indice, ends, {}), produtos: produtosDe(indice, ends, (opc && opc.casa) || null), defeito: defeito, fora: fora };
  }
  /* …em texto: o prédio e a soma dele em cima (com o ✕ de fechar); embaixo, um produto por linha — a foto pequena, o nome, o SKU e
     a empresa, as unidades com o peso, o volume e o custo (o que não se sabe não aparece) e as posições dele no prédio (🛠️ a de
     área de defeito; a que saiu da planta, dita). O prédio sem nada contado diz isso */
  function detalheHtml(det) {
    if (!det) return '';
    var cab = '<div class="rl-det-tit"><b>📦 ' + esc(det.codigo) + '</b><span>' + esc(det.produtos.length ? somaTexto(det.soma) : 'nada contado neste prédio') + '</span>' +
      '<button type="button" class="rl-det-x" data-acao="ver-fechar" aria-label="' + esc('Fechar o ' + det.codigo) + '" title="Fechar">✕</button></div>';
    return '<div class="rl-det">' + cab + (det.produtos.length ? '<ul class="rl-det-lista">' + det.produtos.map(function (x) {
      var medidas = [milhar(x.unidades) + ' un.', x.kg != null ? '⚖️ ' + INV.kgTexto(x.kg) : '', x.m3 != null ? '📦 ' + INV.m3Texto(x.m3) : '', x.valor != null ? '💰 ' + INV.reais(x.valor) : ''];
      var onde = x.onde.map(function (o) { return o.endereco + ' (' + milhar(o.qtd) + (det.fora[o.endereco] ? ', fora da planta' : '') + ')' + (det.defeito[o.endereco] ? ' 🛠️' : ''); }).join(' · ');
      return '<li>' + INV.foto(x.img, 'rl-det-foto') + '<div><b>' + esc(x.nome || x.sku) + '</b><small>' + esc(x.sku + (x.empresa_nome ? ' · ' + x.empresa_nome : '')) + '</small>' +
        '<span class="rl-det-n">' + esc(medidas.filter(Boolean).join(' · ')) + '</span><span class="rl-det-onde">📍 ' + esc(onde) + '</span></div></li>';
    }).join('') + '</ul>' : '') + '</div>';
  }

  /* ── os textos de uma linha (os do 🗺️ Mapa: nada quando não se sabe; "+ ?" curto, "+ N produtos sem…" por extenso) ── */
  var milhar = function (n) { return Number(n).toLocaleString('pt-BR'); };
  function pesoDe(l, longo) { return INV.pesoTexto({ unidades: l.unidades, kg: l.kg, semPeso: l.semPeso, semDado: l.semDado }, longo); }
  function volumeDe(l, longo) { return INV.volTexto(l, longo); }
  function custoDe(l, longo) { return INV.valorTexto(l, longo); }
  /* "8 de 10 (80%)" — as posições DA PLANTA com estoque; as que saíram da planta e ainda têm estoque vão à parte ("+ 1 fora da planta") */
  function posicoesTexto(l) {
    var naPlanta = l.ocupadas - l.foraDaPlanta, pct = l.posicoes ? Math.round((naPlanta / l.posicoes) * 100) : 0;
    if (naPlanta > 0 && !pct) pct = 1;
    return milhar(naPlanta) + ' de ' + milhar(l.posicoes) + (l.posicoes ? ' (' + pct + '%)' : '') + (l.foraDaPlanta ? ' + ' + milhar(l.foraDaPlanta) + ' fora da planta' : '');
  }
  function livresDe(l) { return Math.max(0, l.posicoes - (l.ocupadas - l.foraDaPlanta)); }

  /* o que foi marcado, em palavras: "o galpão todo", "Rua D", "Ruas A e D", "3 prédios: D-01, D-03 e D-05", "Rua D + 2 prédios" */
  function tituloDaSelecao(ruas, sel) {
    var marcado = {}, n = 0, inteiras = [], soltos = [], todos = 0;
    (sel || []).forEach(function (c) { marcado[c] = 1; });
    (ruas || []).forEach(function (r) {
      var l = r.impar.concat(r.par), m = l.filter(function (p) { return marcado[p.codigo]; });
      todos += l.length; n += m.length;
      if (l.length && m.length === l.length) inteiras.push(r.rua); else m.forEach(function (p) { soltos.push(p.codigo); });
    });
    if (!n) return 'nada marcado';
    if (n === todos) return 'o galpão todo';
    var e = function (l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]; };
    var partes = [];
    if (inteiras.length) partes.push((inteiras.length === 1 ? 'Rua ' : 'Ruas ') + e(inteiras));
    if (soltos.length) partes.push(soltos.length <= 6 ? (inteiras.length ? '' : soltos.length === 1 ? 'prédio ' : soltos.length + ' prédios: ') + e(soltos) : soltos.length + ' prédios');
    return partes.join(' + ');
  }

  /* ── a ordem da tabela: `coluna` = o campo da linha; o texto (o prédio, a rua, o SKU, o nome) na ordem da língua; o número com o
     que NÃO SE SABE por último, nos dois sentidos (não é o menor nem o maior: não se sabe) ── */
  var TEXTO = { codigo: 1, rua: 1, sku: 1, nome: 1, empresa_nome: 1, endereco: 1, classe: 1, ultima: 1, chave: 1, caminho: 1, inicio: 1, predio: 1, tipo: 1 };   /* (13/12, 10c: a passagem, o caminho e a hora da viagem; 10d: o prédio e o tipo da posição livre) */
  function ordenar(linhas, coluna, sentido) {
    var s = sentido === 'desc' ? -1 : 1, sabe = function (l) { return valorDaColuna(l, coluna) != null; };
    return (linhas || []).slice().sort(function (a, b) {
      if (TEXTO[coluna]) return s * String(a[coluna] || '').localeCompare(String(b[coluna] || ''), 'pt', { numeric: true });
      var sa = sabe(a), sb = sabe(b);
      if (sa !== sb) return sa ? -1 : 1;
      return sa ? s * (valorDaColuna(a, coluna) - valorDaColuna(b, coluna)) : 0;
    });
  }
  /* o número de uma coluna, ou null quando não se sabe (os pesos/a tabela que não leram; nenhum produto com o dado) */
  function valorDaColuna(l, coluna) {
    if (coluna === 'kg') return l.kg === null || l.semDado || !(l.kg > 0) ? null : l.kg;
    if (coluna === 'm3') return l.m3 === null || l.semDadoM || !(l.m3 > 0) ? null : l.m3;
    if (coluna === 'valor') return l.valor === null || l.semDadoV || !(l.valor > 0) ? null : l.valor;
    if (coluna === 'ocupacao') return l.posicoes ? (l.ocupadas - l.foraDaPlanta) / l.posicoes : null;
    var v = l[coluna];
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  /* ── a planilha (.csv): `;` entre as colunas e a vírgula no decimal (o Excel em português abre direto), as aspas quando o texto
     tem `;`, aspas ou quebra de linha; o texto que começa com = + - @ ganha um apóstrofo (não vira fórmula na planilha); o que
     não se sabe fica VAZIO ── */
  /* `casas`: até quantas casas decimais (4, se a coluna não diz). 25/12 (Codex A030): o VOLUME é em m³ — a peça de 3 × 3 × 3 cm tem 0,000027,
     virava 0 na linha dela e a soma da coluna não batia com a do prédio: vai com 9 casas (o mm³), sem os zeros do fim */
  function celula(v, casas) {
    if (v == null || v === '') return '';
    if (typeof v === 'number') return isFinite(v) ? casas > 4 ? v.toFixed(casas).replace(/\.?0+$/, '').replace('.', ',') : String(Math.round(v * 10000) / 10000).replace('.', ',') : '';
    var t = String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return /[";\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  var CASAS_M3 = 9;
  var COLUNAS = {
    predios: [['Prédio', 'codigo'], ['Rua', 'rua'], ['Tipo', 'tipo'], ['Área de defeito', function (l) { return l.defeito === 'todo' ? 'o prédio todo' : l.defeito === 'parte' ? 'parte' : ''; }],
      ['Posições da planta', 'posicoes'], ['Posições com estoque', function (l) { return l.ocupadas - l.foraDaPlanta; }], ['Com estoque fora da planta', 'foraDaPlanta'],
      ['SKUs', 'skus'], ['Unidades', 'unidades']],
    ruas: [['Rua', 'rua'], ['Prédios marcados', 'predios'], ['Prédios da rua', 'daRua'], ['Prédios com estoque', 'comEstoque'],
      ['Posições da planta', 'posicoes'], ['Posições com estoque', function (l) { return l.ocupadas - l.foraDaPlanta; }], ['Com estoque fora da planta', 'foraDaPlanta'],
      ['SKUs', 'skus'], ['Unidades', 'unidades']],
    empresas: [['Empresa', 'nome'], ['SKUs', 'skus'], ['Unidades', 'unidades']],
    produtos: [['SKU', 'sku'], ['Produto', 'nome'], ['Empresa', 'empresa_nome'], ['Unidades', 'unidades'], ['Posições', 'posicoes'],
      ['Peso (kg)', 'kg'], ['Volume (m³)', 'm3', CASAS_M3], ['Custo (R$)', 'valor']],
  };
  /* as três medidas de uma soma (prédio, rua, empresa): o número do que se sabe e, ao lado, quantos produtos ficaram de fora */
  var MEDIDAS = [['Peso (kg)', function (l) { return valorDaColuna(l, 'kg'); }], ['Produtos sem peso', function (l) { return l.semDado ? null : l.semPeso; }],
    ['Volume (m³)', function (l) { return valorDaColuna(l, 'm3'); }, CASAS_M3], ['Produtos sem medida', function (l) { return l.semDadoM ? null : l.semMedida; }],
    ['Custo (R$)', function (l) { return valorDaColuna(l, 'valor'); }], ['Produtos sem custo', function (l) { return l.semDadoV ? null : l.semCusto; }]];
  function csv(quebra, linhas) {
    if (!COLUNAS[quebra]) return '';
    var cols = COLUNAS[quebra].concat(quebra === 'produtos' ? [] : MEDIDAS);
    var ler = function (l, c) { return typeof c === 'function' ? c(l) : l[c]; };
    return [cols.map(function (c) { return celula(c[0]); }).join(';')].concat((linhas || []).map(function (l) {
      return cols.map(function (c) { return celula(ler(l, c[1]), c[2]); }).join(';');
    })).join('\r\n') + '\r\n';
  }

  /* ══════════════════════════════════════ A TELA (as peças em texto: a página só põe no lugar) ══════════════════════════════════════ */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  /* os atalhos de marcar: o galpão todo, limpar e uma tecla por RUA — apertada (a rua inteira marcada), meio apertada (parte dela)
     ou solta. O toque na rua marca a rua inteira (ou desmarca, se já estava toda) — a mesma regra do "rua inteira" do mapa */
  function atalhosHtml(ruas, sel) {
    var marcado = {}, total = 0, n = 0;
    (sel || []).forEach(function (c) { marcado[c] = 1; });
    var teclas = (ruas || []).map(function (r) {
      var l = r.impar.concat(r.par), m = l.filter(function (p) { return marcado[p.codigo]; }).length;
      total += l.length; n += m;
      var estado = !l.length || !m ? 'false' : m === l.length ? 'true' : 'mixed';
      return '<button type="button" class="rl-rua" data-grupo="' + esc(r.rua + ':todos') + '" aria-pressed="' + estado + '" title="Rua ' + esc(r.rua) + ': ' + m + ' de ' + l.length +
        (l.length === 1 ? ' prédio marcado' : ' prédios marcados') + '">' + esc(r.rua) + '</button>';
    }).join('');
    return '<button type="button" class="rl-tudo" data-acao="tudo" aria-pressed="' + (total > 0 && n === total) + '">🏭 Galpão todo</button>' +
      '<button type="button" class="rl-limpar" data-acao="limpar"' + (n ? '' : ' disabled') + '>Limpar</button>' +
      '<span class="rl-ruas" role="group" aria-label="Ruas">' + teclas + '</span>';
  }
  /* (13/12) O MAPA DE MARCAR PRÉDIOS NA PLANTA do galpão — o que relatorio-planta-galpao › botoesHtml pinta: o toque no prédio
     marca/desmarca e, no nome da rua, a rua inteira (os mesmos data-predio e data-grupo do mapa em fileiras e das teclas). O prédio
     (a rua) do desenho que não está na planta de agora: null (o desenho risca) */
  function pintaPlanta(ruas, sel) {
    var marcado = {}, por = {}, daRua = {};
    (sel || []).forEach(function (c) { marcado[c] = 1; });
    (ruas || []).forEach(function (r) { daRua[r.rua] = r.impar.concat(r.par); daRua[r.rua].forEach(function (p) { por[p.codigo] = p; }); });
    return { classe: 'marca', numeroSozinho: true, atributoPredio: 'data-predio', atributoRua: 'data-grupo', valorRua: function (rua) { return rua + ':todos'; },
      predio: function (codigo) {
        var p = por[codigo];
        return p ? { tom: 0, valor: '', titulo: codigo + ': ' + milhar(p.posicoes) + (p.posicoes === 1 ? ' posição' : ' posições') + (marcado[codigo] ? ' · marcado' : ''), marcado: marcado[codigo] === 1 } : null;
      },
      rua: function (rua) {
        var l = daRua[rua];
        if (!l) return null;
        var m = l.filter(function (p) { return marcado[p.codigo]; }).length;
        return { titulo: 'Rua ' + rua + ': ' + m + ' de ' + l.length + (l.length === 1 ? ' prédio marcado' : ' prédios marcados'), marcado: !m ? false : m === l.length ? true : 'mixed' };
      } };
  }
  /* os números do alto: um quadrinho por número. O que não se sabe fica "—" e diz por quê embaixo (nunca um zero no lugar) */
  /* (o número comprido — "R$ 12.345.678" — vai com a letra menor: `g` de 11 letras pra cima, `gg` de 14: não vaza do quadrinho) */
  function numero(rotulo, valor, sub, cls) {
    var n = String(valor).length, tam = n >= 14 ? ' gg' : n >= 11 ? ' g' : '';
    return '<div class="rl-n' + (cls ? ' ' + cls : '') + tam + '"><small>' + esc(rotulo) + '</small><b>' + esc(valor) + '</b>' + (sub ? '<i>' + esc(sub) + '</i>' : '') + '</div>';
  }
  function medida(rotulo, texto, semDado, porque) {
    if (!texto) return numero(rotulo, '—', semDado ? porque : '', 'nao-sei');
    var i = texto.indexOf(' + ');
    return i > 0 ? numero(rotulo, texto.slice(0, i), texto.slice(i + 1)) : numero(rotulo, texto, '');
  }
  function numerosHtml(rel) {
    if (!rel) return '';
    var t = rel.total, naPlanta = t.ocupadas - t.foraDaPlanta, pct = t.posicoes ? Math.round((naPlanta / t.posicoes) * 100) : 0;
    if (naPlanta > 0 && !pct) pct = 1;
    return numero('Prédios', milhar(t.predios), t.comEstoque < t.predios ? milhar(t.comEstoque) + ' com estoque' : '') +
      numero('Posições', milhar(naPlanta) + ' de ' + milhar(t.posicoes), t.posicoes ? pct + '% com estoque' + (rel.soEmpresa ? ' da ' + rel.soEmpresa : ' · ' + milhar(livresDe(t)) + (livresDe(t) === 1 ? ' livre' : ' livres')) + (t.foraDaPlanta ? ' · + ' + milhar(t.foraDaPlanta) + ' fora da planta' : '') : '') +
      numero('SKUs', milhar(t.skus), '') +
      numero('Unidades', milhar(t.unidades), '') +
      medida('⚖️ Peso', t.unidades ? pesoDe(t, true) : '', t.semDado > 0, 'os pesos não foram lidos') +
      medida('📦 Volume', t.unidades ? volumeDe(t, true) : '', t.semDadoM > 0, 'falta a tabela do Bling') +
      medida('💰 Custo', t.unidades ? custoDe(t, true) : '', t.semDadoV > 0, 'falta a tabela do Bling');
  }
  /* uma soma numa linha de texto: "3 SKUs · 22 un. · ⚖️ 23 kg + 1 produto sem peso · 📦 … · 💰 …" (o que não se sabe não aparece) */
  function somaTexto(l) {
    var p = pesoDe(l, true), v = volumeDe(l, true), c = custoDe(l, true);
    return milhar(l.skus) + (l.skus === 1 ? ' SKU' : ' SKUs') + ' · ' + milhar(l.unidades) + ' un.' + (p ? ' · ⚖️ ' + p : '') + (v ? ' · 📦 ' + v : '') + (c ? ' · 💰 ' + c : '');
  }
  /* o TOTAL em pedaços curtos, pro pé da tela estreita enquanto o mapa está aberto (lá o resultado fica embaixo do mapa, que é
     comprido — longe do dedo de quem está marcando): "23 prédios", "12.483 un.", "📦 39,6 m³ + ?", "💰 R$ 337.127 + ?" (o curto; o
     que não se sabe não aparece). Cada pedaço é um <span> que não quebra no meio — a linha quebra ENTRE eles, sem ponto solto */
  function resumoCurto(rel) {
    if (!rel) return [];
    var t = rel.total;
    if (!t.predios) return ['nada marcado'];
    var v = t.unidades ? volumeDe(t) : '', c = t.unidades ? custoDe(t) : '';
    return [milhar(t.predios) + (t.predios === 1 ? ' prédio' : ' prédios')].concat(t.unidades ? [milhar(t.unidades) + ' un.'].concat(v ? ['📦 ' + v] : [], c ? ['💰 ' + c] : []) : ['nada contado']);
  }
  function resumoCurtoHtml(rel) { return resumoCurto(rel).map(function (p) { return '<span>' + esc(p) + '</span>'; }).join(''); }
  /* as notas embaixo dos números: cada empresa (o galpão dividido), o que dali é área de defeito, e o que ficou FORA (o contado em
     prédio que não está na planta) */
  function notasHtml(rel) {
    if (!rel) return '';
    var h = '';
    if (rel.empresas.length > 1) h += rel.empresas.map(function (l) { return '<div class="rl-nota"><b>' + esc(l.nome || 'sem empresa') + '</b> — ' + esc(somaTexto(l)) + '</div>'; }).join('');
    if (rel.defeito) h += '<div class="rl-nota def"><b>🛠️ Área de defeito</b> (está no total) — ' + esc(somaTexto(rel.defeito)) + '</div>';
    if (rel.semPredio) h += '<div class="rl-nota fora"><b>⚠️ Fora deste relatório</b> — o contado em ' + esc(milhar(rel.semPredio.posicoes) + (rel.semPredio.posicoes === 1 ? ' posição' : ' posições')) +
      ' de prédio que não está na planta: ' + esc(somaTexto(rel.semPredio)) + '</div>';
    return h;
  }
  /* ── a tabela de uma quebra. As colunas: [título, o campo da ordem, como escrever a célula, a classe] ── */
  var txtOuTraco = function (t) { return t || '—'; };
  /* (o 5º: o que vai NA FRENTE e ATRÁS do número na tela estreita — lá a tabela não tem cabeçalho, e o número diz o que é:
     "17 un.", "⚖️ 18 kg", "pos. 2 de 5 (40%)"; no notebook o título da coluna diz) */
  var COL_SOMA = [
    ['SKUs', 'skus', function (l) { return milhar(l.skus); }, 'num', function (l) { return ['', l.skus === 1 ? ' SKU' : ' SKUs']; }],
    ['Unidades', 'unidades', function (l) { return milhar(l.unidades); }, 'num', ['', ' un.']],
    ['⚖️ Peso', 'kg', function (l) { return txtOuTraco(l.unidades ? pesoDe(l) : ''); }, 'num', ['⚖️ ', '']],
    ['📦 Volume', 'm3', function (l) { return txtOuTraco(l.unidades ? volumeDe(l) : ''); }, 'num', ['📦 ', '']],
    ['💰 Custo', 'valor', function (l) { return txtOuTraco(l.unidades ? custoDe(l) : ''); }, 'num', ['💰 ', '']],
  ];
  var COL_POS = ['Posições', 'ocupacao', function (l) { return posicoesTexto(l); }, 'num', ['pos. ', '']];
  var TABELAS = {
    ruas: [['Rua', 'rua', function (l) { return 'Rua ' + l.rua; }, 'nome'],
      ['Prédios', 'predios', function (l) { return milhar(l.predios) + (l.predios < l.daRua ? ' de ' + milhar(l.daRua) : ''); }, 'num', function (l) { return ['', l.predios === 1 && l.daRua === 1 ? ' prédio' : ' prédios']; }], COL_POS].concat(COL_SOMA),
    predios: [['Prédio', 'codigo', function (l) { return l.codigo + (l.defeito === 'todo' ? ' 🛠️' : l.defeito === 'parte' ? ' 🛠️ parte' : ''); }, 'nome'], COL_POS].concat(COL_SOMA),
    empresas: [['Empresa', 'nome', function (l) { return l.nome || 'sem empresa'; }, 'nome']].concat(COL_SOMA),
    produtos: [['Produto', 'nome', function (l) { return l.nome || l.sku; }, 'nome'], ['SKU', 'sku', function (l) { return l.sku; }, 'sku', ['SKU ', '']], ['Empresa', 'empresa_nome', function (l) { return l.empresa_nome || ''; }, 'emp'],
      ['Unidades', 'unidades', function (l) { return milhar(l.unidades); }, 'num', ['', ' un.']], ['Posições', 'posicoes', function (l) { return milhar(l.posicoes); }, 'num', ['', ' pos.']],
      ['⚖️ Peso', 'kg', function (l) { return l.kg == null ? '—' : INV.kgTexto(l.kg) || '—'; }, 'num', ['⚖️ ', '']],
      ['📦 Volume', 'm3', function (l) { return l.m3 == null ? '—' : INV.m3Texto(l.m3) || '—'; }, 'num', ['📦 ', '']],
      ['💰 Custo', 'valor', function (l) { return l.valor == null ? '—' : INV.reais(l.valor) || '—'; }, 'num', ['💰 ', '']]],
  };
  var NOMES_QUEBRA = { ruas: 'Por rua', predios: 'Por prédio', produtos: 'Por produto', empresas: 'Por empresa' };
  var NOMES_ABA = { ruas: 'Rua', predios: 'Prédio', produtos: 'Produto', empresas: 'Empresa' };   /* (na aba, sem o "Por" repetido: ele vai uma vez, na frente) */
  /* a ordem de quando a quebra abre: a rua e o prédio na ordem da planta (como vieram); o produto, o de mais unidades */
  var ORDEM_PADRAO = { ruas: null, predios: null, empresas: null, produtos: { coluna: 'unidades', sentido: 'desc' } };
  /* quais quebras a seleção tem: por rua só com mais de uma rua; por empresa só com mais de uma empresa */
  function quebrasDe(rel) {
    if (!rel || !rel.marcados) return [];
    return [].concat(rel.ruas.length > 1 ? ['ruas'] : [], ['predios', 'produtos'], rel.empresas.length > 1 ? ['empresas'] : []);
  }
  /* A TABELA de qualquer relatório da tela (13/12: o 2º relatório — o que mais sai — usa a mesma). `cols`: as colunas — [título, o
     campo da ordem, como escrever a célula, a classe, o que vai na frente/atrás na tela estreita]; `todas`: as linhas; `ordem`:
     { coluna, sentido } | null (como vieram); `limite`: quantas linhas na tela (a planilha leva todas); `opc.quebra`: o nome da
     tabela (data-quebra); `opc.atributos(l)`: o que mais a linha leva (já escapado); `opc.vazio(l)`: a linha apagada; `opc.depois(l)`: o
     que vem logo depois da linha (já em HTML — a linha do detalhe). A coluna com o 6º item (uma função) escreve a célula em HTML pronto
     (o botão de abrir o prédio); `null` dela: o texto de sempre
     → { html, total, mostradas, linhas (na ordem pedida — a planilha usa) } */
  function tabelaDe(cols, todas, ordem, limite, opc) {
    var o = opc || {}, ord = ordem && ordem.coluna ? ordem : null;
    var linhas = ord ? ordenar(todas, ord.coluna, ord.sentido) : (todas || []).slice();
    var max = limite > 0 ? limite : linhas.length, visiveis = linhas.slice(0, max);
    var th = cols.map(function (c) {
      var aqui = ord && ord.coluna === c[1];
      return '<th class="' + c[3] + '"' + (aqui ? ' aria-sort="' + (ord.sentido === 'desc' ? 'descending' : 'ascending') + '"' : '') + '><button type="button" data-ordem="' + esc(c[1]) + '">' + esc(c[0]) +
        (aqui ? '<i aria-hidden="true">' + (ord.sentido === 'desc' ? '▼' : '▲') + '</i>' : '') + '</button></th>';
    }).join('');
    var corpo = visiveis.map(function (l) {
      return '<tr' + (typeof o.atributos === 'function' ? o.atributos(l) : '') + (typeof o.vazio === 'function' && o.vazio(l) ? ' class="vazio"' : '') + '>' + cols.map(function (c) {
        var texto = c[2](l);
        var pu = typeof c[4] === 'function' ? c[4](l) : c[4] || null;
        /* (`sem`: o que não se sabe ou não tem — a tela estreita nem mostra, como o quadrinho da rua no 🗺️ Mapa) */
        var cru = typeof c[5] === 'function' ? c[5](l) : null;
        return '<td class="' + c[3] + (texto === '—' || texto === '' ? ' sem' : '') + '" data-l="' + esc(c[0]) + '"' + (pu ? ' data-p="' + esc(pu[0]) + '" data-u="' + esc(pu[1]) + '"' : '') + '>' + (cru != null ? cru : esc(texto)) + '</td>';
      }).join('') + '</tr>' + (typeof o.depois === 'function' ? o.depois(l) : '');
    }).join('');
    return { html: visiveis.length ? '<table class="rl-tab" data-quebra="' + esc(o.quebra || '') + '"><thead><tr>' + th + '</tr></thead><tbody>' + corpo + '</tbody></table>' : '<div class="msg">Nada aqui.</div>',
      total: linhas.length, mostradas: visiveis.length, linhas: linhas };
  }
  /* a deste relatório. `rel`: o do montar; `quebra`: ruas | predios | produtos | empresas; `ordem`: { coluna, sentido } | null (a da
     planta); `limite`: quantas linhas na tela; `opc` (13/12): { aberto: o prédio aberto, detalhe: o detalheHtml dele } — na quebra por
     prédio, o prédio com estoque é um BOTÃO (abre o que tem nele) e o aberto leva o detalhe na linha de baixo (a do celular; no
     notebook o detalhe vai ao lado, no quadro do mapa) */
  function tabelaHtml(rel, quebra, ordem, limite, opc) {
    var cols = TABELAS[quebra], o = opc || {};
    if (!cols) return { html: '', total: 0, mostradas: 0, linhas: [] };
    var predios = quebra === 'predios';
    if (predios) {
      var c0 = cols[0].slice();
      c0[5] = function (l) {
        var aberto = o.aberto === l.codigo;
        return l.unidades ? '<button type="button" class="rl-ver" data-ver-predio="' + esc(l.codigo) + '" aria-expanded="' + aberto + '" title="' + esc((aberto ? 'Fechar o ' : 'Ver o que tem no ') + l.codigo) + '">' +
          esc(c0[2](l)) + ' <i aria-hidden="true">' + (aberto ? '▴' : '▾') + '</i></button>' : null;
      };
      cols = [c0].concat(cols.slice(1));
    }
    return tabelaDe(cols, rel ? (rel[quebra] || []) : [], ordem, limite, { quebra: quebra, vazio: function (l) { return !l.unidades; },
      atributos: predios ? function (l) { return ' data-predio="' + esc(l.codigo) + '"' + (o.aberto === l.codigo ? ' data-aberto="1"' : ''); } : null,
      depois: predios && o.detalhe ? function (l) { return l.codigo === o.aberto ? '<tr class="rl-det-linha"><td colspan="' + cols.length + '">' + o.detalhe + '</td></tr>' : ''; } : null });
  }
  /* as abas das quebras (a de agora apertada) e, no celular (a tabela sem cabeçalho), a lista de "ordenar por" */
  function quebrasHtml(rel, atual) {
    var l = quebrasDe(rel);
    return (l.length ? '<span class="rl-por" aria-hidden="true">por</span>' : '') + l.map(function (q) {
      return '<button type="button" role="tab" data-quebra="' + q + '" aria-selected="' + (q === atual) + '" aria-label="' + esc(NOMES_QUEBRA[q]) + '">' + esc(NOMES_ABA[q]) + ' <small>' + esc(milhar((rel[q] || []).length)) + '</small></button>';
    }).join('');
  }
  /* a quebra de quando a tela abre (ninguém escolheu ainda): com mais de uma rua marcada, por rua (a visão mais geral); senão, por prédio */
  function quebraPadrao(rel) { return quebrasDe(rel).indexOf('ruas') >= 0 ? 'ruas' : 'predios'; }
  var COL_TEXTO = { nome: 1, sku: 1, emp: 1, cls: 1, txt: 1 };   /* as colunas de texto (a ordem começa pelo A; as de número, pelo maior) — `txt` (13/12, 10d): a de texto sem estilo próprio (o "onde" do parado) */
  var COL_DATA = { qd: 1 };   /* (13/12, 10c) as de DATA — a classe `qd` junto da outra ("num qd"): a ordem começa pela mais nova e diz "a mais nova primeiro" */
  var temClasse = function (c, mapa) { return String(c[3] || '').split(' ').some(function (k) { return mapa[k] === 1; }); };
  var ehData = function (c) { return temClasse(c, COL_DATA); }, ehTexto = function (c) { return !ehData(c) && temClasse(c, COL_TEXTO); };
  function ordensHtml(quebra, ordem) { return ordensDe(TABELAS[quebra] || [], ordem, quebra === 'produtos' ? 'a ordem de sempre' : 'a ordem da planta'); }
  /* (a de qualquer tabela: `cols` as colunas dela, `padrao` o nome da ordem de quando ninguém escolheu) */
  function ordensDe(cols, ordem, padrao) {
    var ord = ordem && ordem.coluna ? ordem : null;
    return '<option value="">' + esc(padrao) + '</option>' + cols.map(function (c) {
      return ['desc', 'asc'].map(function (s) {
        var texto = ehData(c) ? (s === 'desc' ? 'a mais nova primeiro' : 'a mais antiga primeiro') : ehTexto(c) ? (s === 'asc' ? 'A → Z' : 'Z → A') : (s === 'desc' ? 'maior primeiro' : 'menor primeiro');
        return '<option value="' + esc(c[1] + ':' + s) + '"' + (ord && ord.coluna === c[1] && (ord.sentido === 'desc' ? 'desc' : 'asc') === s ? ' selected' : '') + '>' + esc(c[0] + ' — ' + texto) + '</option>';
      }).join('');
    }).join('');
  }
  /* o toque no título da coluna: a mesma coluna inverte; outra coluna começa pelo MAIOR (o número), pela mais NOVA (a data) ou pelo A (o texto) */
  function proximaOrdem(quebra, ordem, coluna) { return proximaOrdemDe(TABELAS[quebra] || [], ordem, coluna); }
  function proximaOrdemDe(cols, ordem, coluna) {
    var c = cols.filter(function (x) { return x[1] === coluna; })[0];
    if (!c) return ordem || null;
    if (ordem && ordem.coluna === coluna) return { coluna: coluna, sentido: ordem.sentido === 'desc' ? 'asc' : 'desc' };
    return { coluna: coluna, sentido: ehTexto(c) ? 'asc' : 'desc' };
  }
  /* o nome do arquivo da planilha: "estoque-rua-d-por-predio-2026-12-13.csv" (só letras, números e traço) */
  function nomeDaPlanilha(titulo, quebra, dia) { return nomeDeArquivo(['estoque', titulo, NOMES_QUEBRA[quebra] || quebra, String(dia || '').slice(0, 10)]); }
  /* (o de qualquer planilha da tela: os pedaços limpos, juntos por traço) */
  function nomeDeArquivo(pedacos) {
    var limpo = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); };
    return (pedacos || []).map(limpo).filter(Boolean).join('-') + '.csv';
  }

  var api = { atalhosHtml: atalhosHtml, pintaPlanta: pintaPlanta, numerosHtml: numerosHtml, notasHtml: notasHtml, somaTexto: somaTexto, resumoCurto: resumoCurto, resumoCurtoHtml: resumoCurtoHtml, quebrasDe: quebrasDe, quebrasHtml: quebrasHtml, tabelaHtml: tabelaHtml,
    ordensHtml: ordensHtml, proximaOrdem: proximaOrdem, nomeDaPlanilha: nomeDaPlanilha, quebraPadrao: quebraPadrao, ORDEM_PADRAO: ORDEM_PADRAO, NOMES_QUEBRA: NOMES_QUEBRA,
    montar: montar, produtosDe: produtosDe, predioDetalhe: predioDetalhe, detalheHtml: detalheHtml, prediosDaPlanta: prediosDaPlanta, defeitoDoPredio: defeitoDoPredio, tituloDaSelecao: tituloDaSelecao,
    pesoDe: pesoDe, volumeDe: volumeDe, custoDe: custoDe, posicoesTexto: posicoesTexto, livresDe: livresDe, ordenar: ordenar, valorDaColuna: valorDaColuna,
    empresasDoGalpao: empresasDoGalpao, empresaDe: empresaDe, daEmpresa: daEmpresa, empresasHtml: empresasHtml, nomeDaEmpresa: nomeDaEmpresa,
    csv: csv, celula: celula, milhar: milhar, esc: esc, tabelaDe: tabelaDe, ordensDe: ordensDe, proximaOrdemDe: proximaOrdemDe, nomeDeArquivo: nomeDeArquivo, numero: numero, donaDe: donaDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.RelatorioEstoque = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
