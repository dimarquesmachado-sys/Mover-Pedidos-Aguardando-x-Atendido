'use strict';
/* 13/12 — 📊 RELATÓRIOS DO WMS · 10a: O ESTOQUE DO QUE FOR MARCADO (lib/checkout/painel/relatorio-estoque-galpao.js).
   O dono: "ver qtas unidades alguns prédios, todos de uma rua, todo galpao … volume de um ou mais prédios, da rua roda, do galpao ou
   2 ruas etc, mm coisa pra dizer unidades , volumes, custo etc".

   As peças PURAS do relatório (as mesmas que o navegador roda), com a planta DE VERDADE (lib/galpao-planta) e o estoque contado no
   formato do GET <prefixo>/localizacao-tudo:
     A  montar: o TOTAL do que foi marcado (prédios, com estoque, posições da planta e ocupadas, SKUs DIFERENTES, unidades, peso,
        volume, custo), a quebra por PRÉDIO e por RUA (a rua soma os SKUs diferentes dela), a posição que saiu da planta (conta
        no prédio, à parte das da planta), o prédio marcado que não existe (sai), o que está contado em prédio fora da planta
        (`semPredio`: fora de toda seleção, e dito), sem o índice (não se sabe: null);
     B  por EMPRESA (a dona de cada produto; a da tela primeiro; o mesmo SKU nas duas são dois produtos) e a ÁREA DE DEFEITO (o
        prédio inteiro, ou as posições marcadas), à parte;
     C  o que NÃO SE SABE não vira número: os pesos que não leram, o custo de quem não recebe (a tela é do admin, mas a conta
        não depende disso), o produto sem medida — contados, nunca zero;
     D  por PRODUTO (as unidades e as posições no que foi marcado; o volume do que ESTÁ na posição quando o servidor mandou);
     E  os textos (as posições "8 de 10 (80%)", o título da seleção em palavras) e a ordem da tabela (o que não se sabe por último,
        nos dois sentidos; o prédio na ordem dos números);
     F  a planilha: `;`, a vírgula no decimal, as aspas, o texto que viraria fórmula, o que não se sabe vazio;
     G  a tela em texto (a página só põe no lugar): as teclas de marcar (a rua toda, parte dela, nada), os números do alto (o que
        não se sabe é "—" com o porquê; o número comprido com a letra menor), as notas (cada empresa, o defeito, o que ficou de
        fora), o total em pedaços curtos (o pé da tela estreita), as quebras que a seleção tem e a de quando abre, a tabela (a ordem no
        título da coluna, o limite da tela, o que não se sabe marcado pra tela estreita esconder, tudo escapado), a lista de ordenar, o toque no título da
        coluna e o nome do arquivo da planilha;
     H  (13/12) O QUE TEM NUM PRÉDIO — o dono: "Relaciona o nome e o q tem d produtos nesses lugares, qtdade, volume, etc pra nao
        precisar sair da tela": o detalhe do prédio (os produtos dele, com a foto, as posições, as medidas — a posição de área de
        defeito marcada, a que saiu da planta junto), o detalhe em texto (o que não se sabe não aparece) e a tabela por prédio com o
        prédio-botão e a linha do detalhe embaixo do aberto. */
const assert = require('assert');
const R = require('../lib/checkout/painel/relatorio-estoque-galpao');
const INV = require('../lib/checkout/painel/inventario-galpao');
const P = require('../lib/galpao-planta');

const ruas = P.ruas();
const predio = (c) => R.prediosDaPlanta(ruas).find((p) => p.codigo === c);
const daRua = (l) => { const r = ruas.find((x) => x.rua === l); return r.impar.concat(r.par).map((p) => p.codigo); };
const loc = (endereco, qtd, extra) => Object.assign({ endereco, qtd }, extra);
const CASA = { id: 'girassol', nome: 'Girassol' };
/* a planta de verdade que o teste usa (se ela mudar, o teste diz — não passa calado com outra conta) */
assert.deepStrictEqual([predio('D-01').niveis, predio('D-01').aptos, predio('D-03').posicoes, predio('D-05').posicoes, predio('A-01').posicoes, daRua('D').length, daRua('F').length],
  [5, 1, 8, 6, 10, 22, 1], 'a planta mudou: reveja as contas deste teste');

/* ═══ A — o total, por prédio e por rua ═══ */
const produtos = [
  { sku: 'A', nome: 'Disco 115', total: 18, locais: [loc('D-01-01-01', 10), loc('D-03-01-01', 5), loc('A-01-01-01', 3)], kg: 1, m3: 0.02, custo: 10 },   /* em dois prédios da D e num da A */
  { sku: 'B', nome: 'Lixa 80', total: 3, locais: [loc('D-01-02-01', 3)], kg: 0, m3: null, custo: null },                                                   /* sem peso, sem medida, sem custo */
  { sku: 'C', nome: 'Cola', total: 4, locais: [loc('D-01-09-01', 4)], kg: 2, m3: 0.5, custo: 100 },                                                         /* o nível 09 SAIU da planta (o D-01 tem 5) */
  { sku: 'Z', nome: 'Órfão', total: 7, locais: [loc('Z-99-01-01', 7)], kg: 1, m3: 0.1, custo: 1 },                                                          /* um prédio que não está na planta */
];
let ix = INV.indexar(produtos);
let r = R.montar(ruas, ix, ['D-01', 'D-03', 'D-05', 'QQ-77'], { casa: CASA });
assert.deepStrictEqual([r.marcados, r.comEstoque, r.predios.map((l) => l.codigo)], [3, 2, ['D-01', 'D-03', 'D-05']], 'o prédio marcado que não existe na planta sai');
const de = (l) => [l.skus, l.unidades, l.posicoes, l.ocupadas, l.foraDaPlanta, l.kg, l.semPeso, Math.round(l.m3 * 1000) / 1000, l.semMedida, l.valor, l.semCusto];
assert.deepStrictEqual(r.predios.map(de), [
  [3, 17, 5, 3, 1, 18, 1, 2.2, 1, 500, 1],     /* D-01: A 10 + B 3 + C 4 (a posição que saiu da planta conta, à parte: 2 das 5 da planta + 1 fora) */
  [1, 5, 8, 1, 0, 5, 0, 0.1, 0, 50, 0],        /* D-03: A 5 */
  [0, 0, 6, 0, 0, 0, 0, 0, 0, 0, 0],           /* D-05: vazio */
], 'por prédio');
assert.deepStrictEqual([r.predios[0].rua, r.predios[0].tipo, r.predios[0].defeito], ['D', 'porta-palete', '']);
assert.deepStrictEqual(de(r.total), [3, 22, 19, 4, 1, 23, 1, 2.3, 1, 550, 1], 'o total: o A está em dois prédios e conta UMA vez (3 SKUs, não 3 + 1)');
assert.deepStrictEqual([r.total.predios, r.total.comEstoque], [3, 2]);
assert.deepStrictEqual(r.ruas.map((l) => [l.rua, l.predios, l.daRua, l.comEstoque].concat(de(l))), [['D', 3, 22, 2, 3, 22, 19, 4, 1, 23, 1, 2.3, 1, 550, 1]], 'por rua: os marcados dela');
assert.deepStrictEqual([r.semPredio.unidades, r.semPredio.posicoes, r.semPredio.skus], [7, 1, 1], 'o contado em prédio que não está na planta: fora de toda seleção, e dito');
/* duas ruas: cada rua com os SKUs dela; o total com os diferentes */
r = R.montar(ruas, ix, daRua('D').concat(['A-01']), { casa: CASA });
assert.deepStrictEqual(r.ruas.map((l) => [l.rua, l.predios, l.daRua, l.skus, l.unidades]), [['A', 1, 19, 1, 3], ['D', 22, 22, 3, 22]], 'na ordem da planta; a rua A só com o prédio marcado');
assert.deepStrictEqual([r.total.skus, r.total.unidades, r.total.predios, r.total.comEstoque, r.total.posicoes], [3, 25, 23, 3, 139 + 10]);
/* o galpão todo: todos os prédios da planta — e o órfão continua de fora, dito */
r = R.montar(ruas, ix, R.prediosDaPlanta(ruas).map((p) => p.codigo), { casa: CASA });
assert.deepStrictEqual([r.total.unidades, r.total.skus, r.marcados, r.ruas.length, r.semPredio.unidades], [25, 3, R.prediosDaPlanta(ruas).length, ruas.length, 7]);
/* nada marcado: tudo zero (não é erro); sem o índice: NÃO SE SABE (null) */
r = R.montar(ruas, ix, [], { casa: CASA });
assert.deepStrictEqual([r.marcados, r.total.unidades, r.predios, r.ruas, r.empresas, r.produtos, r.defeito], [0, 0, [], [], [], [], null]);
assert.deepStrictEqual([R.montar(ruas, null, ['D-01']), R.montar(ruas, {}, ['D-01'])], [null, null], 'sem o estoque contado: não se sabe');
assert.strictEqual(R.montar(ruas, INV.indexar([produtos[0]]), ['D-01'], {}).semPredio, null, 'sem nada fora da planta: null');
/* o contado num código que nem é de posição (um "BALCAO") também fica de fora — e é dito */
{ const fora = R.montar(ruas, INV.indexar([{ sku: 'W', nome: 'w', locais: [loc('BALCAO', 4), loc('D-01-01-01', 1)], kg: 1 }]), ['D-01'], {});
  assert.deepStrictEqual([fora.semPredio.unidades, fora.semPredio.posicoes, fora.total.unidades], [4, 1, 1]); }

/* ═══ B — por empresa, e a área de defeito ═══ */
const dasDuas = produtos.slice(0, 3).concat([
  { sku: 'A', nome: 'Disco da GOOD', empresa: 'good', empresa_nome: 'GOOD', total: 6, locais: [loc('D-01-01-01', 6)], kg: 3, m3: 0.01, custo: 7 },   /* o MESMO SKU na outra empresa: outro produto */
  { sku: 'G', nome: 'Só da GOOD', empresa: 'good', empresa_nome: 'GOOD', total: 2, locais: [loc('D-03-02-01', 2)], kg: 1, m3: 0.2, custo: 30 },
]);
ix = INV.indexar(dasDuas);
r = R.montar(ruas, ix, ['D-01', 'D-03'], { casa: CASA });
assert.deepStrictEqual([r.total.skus, r.total.unidades, r.total.valor], [5, 30, 550 + 42 + 60], 'o mesmo SKU nas duas empresas são DOIS produtos');
assert.deepStrictEqual(r.empresas.map((l) => [l.empresa, l.nome, l.skus, l.unidades, l.kg, l.valor, l.semCusto]), [['girassol', 'Girassol', 3, 22, 23, 550, 1], ['good', 'GOOD', 2, 8, 20, 102, 0]], 'a da tela primeiro; cada uma com os produtos dela');
assert.strictEqual(r.empresas.reduce((a, l) => a + l.unidades, 0), r.total.unidades, 'as empresas somam o total');
assert.deepStrictEqual(r.produtos.filter((p) => p.sku === 'A').map((p) => [p.empresa, p.nome, p.unidades, p.valor]), [['girassol', 'Disco 115', 15, 150], ['good', 'Disco da GOOD', 6, 42]], 'por produto também: o A de cada empresa na linha dele');
/* na tela da GOOD é o contrário: o produto sem carimbo é DELA, e o da vizinha (a Girassol) é que vem carimbado — a GOOD primeiro */
{ const naGood = INV.indexar([{ sku: 'A', nome: 'Disco da GOOD', total: 6, locais: [loc('D-01-01-01', 6)], kg: 3, m3: 0.01, custo: 7 },
    { sku: 'A', nome: 'Disco 115', empresa: 'girassol', empresa_nome: 'Girassol', total: 10, locais: [loc('D-01-01-01', 10)], kg: 1, m3: 0.02, custo: 10 }]);
  assert.deepStrictEqual(R.montar(ruas, naGood, ['D-01'], { casa: { id: 'good', nome: 'GOOD' } }).empresas.map((l) => [l.empresa, l.nome, l.skus, l.unidades, l.valor]), [['good', 'GOOD', 1, 6, 42], ['girassol', 'Girassol', 1, 10, 100]]); }
assert.deepStrictEqual(R.montar(ruas, INV.indexar(produtos.slice(0, 2)), ['D-01'], {}).empresas.map((l) => [l.empresa, l.nome, l.unidades]), [['', '', 13]], 'sem a empresa da tela (galpão de uma empresa só): uma linha, sem nome');
/* a área de defeito: o prédio inteiro, ou posições marcadas */
{ const comDefeito = JSON.parse(JSON.stringify(ruas));
  const p1 = R.prediosDaPlanta(comDefeito).find((p) => p.codigo === 'D-01'), p3 = R.prediosDaPlanta(comDefeito).find((p) => p.codigo === 'D-03');
  p3.defeito = true; p1.defeitoPos = ['D-01-02-01', 'D-01-04-01'];   /* o D-03 inteiro; no D-01, a posição do B (e uma vazia) */
  r = R.montar(comDefeito, INV.indexar(produtos), ['D-01', 'D-03', 'D-05'], { casa: CASA });
  assert.deepStrictEqual(r.predios.map((l) => l.defeito), ['parte', 'todo', '']);
  assert.deepStrictEqual([r.defeito.skus, r.defeito.unidades, r.defeito.valor, r.defeito.semCusto, r.total.unidades], [2, 8, 50, 1, 22], 'o defeito à parte (o B do D-01 + o A do D-03); o total continua dizendo tudo');
  assert.deepStrictEqual(R.defeitoDoPredio(p3, ['D-03-01-01', 'D-03-02-01']), ['D-03-01-01', 'D-03-02-01']);
  assert.deepStrictEqual([R.defeitoDoPredio(p1, ['D-01-01-01', 'D-01-02-01']), R.defeitoDoPredio(predio('D-05'), ['D-05-01-01']), R.defeitoDoPredio(null, ['x'])], [['D-01-02-01'], [], []]);
  /* a área de defeito marcada e VAZIA não vira linha */
  p3.defeito = false; p1.defeitoPos = ['D-01-04-01'];
  assert.strictEqual(R.montar(comDefeito, INV.indexar(produtos), ['D-01', 'D-03'], { casa: CASA }).defeito, null); }

/* ═══ C — o que não se sabe não vira número ═══ */
ix = INV.indexar(produtos.slice(0, 3).map((p) => ({ sku: p.sku, nome: p.nome, total: p.total, locais: p.locais })));   /* sem peso, sem tabela, sem custo: os campos nem vieram */
r = R.montar(ruas, ix, ['D-01', 'D-03'], { casa: CASA });
assert.deepStrictEqual([r.total.unidades, r.total.semDado > 0, r.total.semDadoM > 0, r.total.semDadoV > 0, R.pesoDe(r.total, true), R.volumeDe(r.total, true), R.custoDe(r.total, true)], [22, true, true, true, '', '', ''], 'os dados que não vieram: nenhum número');
assert.deepStrictEqual(['kg', 'm3', 'valor'].map((c) => R.valorDaColuna(r.total, c)), [null, null, null]);
assert.deepStrictEqual(r.produtos.map((x) => [x.sku, x.unidades, x.kg, x.m3, x.valor]), [['A', 15, null, null, null], ['C', 4, null, null, null], ['B', 3, null, null, null]]);
/* o funcionário (o custo não vem): o peso e o volume sim, o custo não */
ix = INV.indexar(produtos.map((p) => { const q = Object.assign({}, p); delete q.custo; return q; }));
r = R.montar(ruas, ix, ['D-01', 'D-03'], { casa: CASA });
assert.deepStrictEqual([R.pesoDe(r.total, true), R.volumeDe(r.total, true), R.custoDe(r.total, true), R.custoDe(r.total)], ['23 kg + 1 produto sem peso', '2,3 m³ + 1 produto sem medida', '', '']);
/* com os dados: o curto e o por extenso */
ix = INV.indexar(produtos);
r = R.montar(ruas, ix, ['D-01', 'D-03'], { casa: CASA });
assert.deepStrictEqual([R.pesoDe(r.total), R.volumeDe(r.total), R.custoDe(r.total), R.custoDe(r.total, true)], ['23 kg + ?', '2,3 m³ + ?', 'R$ 550 + ?', 'R$ 550 + 1 produto sem custo']);
assert.deepStrictEqual([R.pesoDe(r.predios[1], true), R.volumeDe(r.predios[1], true), R.custoDe(r.predios[1], true)], ['5 kg', '0,1 m³', 'R$ 50,00']);

/* ═══ D — por produto ═══ */
assert.deepStrictEqual(r.produtos.map((x) => [x.sku, x.nome, x.empresa, x.empresa_nome, x.unidades, x.posicoes, x.kg, x.m3 == null ? null : Math.round(x.m3 * 1000) / 1000, x.valor]), [
  ['A', 'Disco 115', 'girassol', 'Girassol', 15, 2, 15, 0.3, 150],     /* só o que está no D-01 e no D-03 (as 3 do A-01 não) */
  ['C', 'Cola', 'girassol', 'Girassol', 4, 1, 8, 2, 400],
  ['B', 'Lixa 80', 'girassol', 'Girassol', 3, 1, null, null, null],     /* sem peso, sem medida, sem custo: não se sabe */
], 'por produto: a de mais unidades primeiro');
/* o volume do que ESTÁ na posição (a 📦 caixa master pela 📏 dela), quando o servidor mandou — e a que falta medir fica sem número */
{ const cx = INV.indexar([{ sku: 'M', nome: 'Em caixa', total: 30, locais: [loc('D-01-01-01', 20, { volume: { m3: 0.4, falta: false } }), loc('D-03-01-01', 10, { volume: { m3: 0.1, falta: false } })], kg: 1, m3: 0.001, custo: 2 },
    { sku: 'N', nome: 'Falta medir', total: 5, locais: [loc('D-01-01-01', 5, { volume: { m3: 0.2, falta: true } })], kg: 1, m3: 0.001, custo: 2 }]);
  const rc = R.montar(ruas, cx, ['D-01', 'D-03'], { casa: CASA });
  assert.deepStrictEqual(rc.produtos.map((x) => [x.sku, x.m3]), [['M', 0.5], ['N', null]], 'o volume é o do lugar (não quantas × a peça)');
  assert.deepStrictEqual([Math.round(rc.total.m3 * 100) / 100, rc.total.semMedida], [0.7, 1]); }
assert.deepStrictEqual(R.produtosDe(ix, [], CASA), []);

/* ═══ E — os textos e a ordem ═══ */
assert.deepStrictEqual([R.posicoesTexto(r.predios[0]), R.posicoesTexto(r.predios[1]), R.posicoesTexto(r.total), R.livresDe(r.predios[0]), R.livresDe(r.total)],
  ['2 de 5 (40%) + 1 fora da planta', '1 de 8 (13%)', '3 de 13 (23%) + 1 fora da planta', 3, 10], 'as posições DA PLANTA com estoque; a que saiu da planta, à parte');
assert.deepStrictEqual([R.posicoesTexto({ ocupadas: 1, foraDaPlanta: 0, posicoes: 1500 }), R.posicoesTexto({ ocupadas: 0, foraDaPlanta: 0, posicoes: 0 }), R.posicoesTexto({ ocupadas: 1200, foraDaPlanta: 0, posicoes: 1500 }).replace(/ /g, ' ')],
  ['1 de 1.500 (1%)', '0 de 0', '1.200 de 1.500 (80%)'], 'uma posição num conjunto enorme não some (1%); sem posição nenhuma, sem a conta');
const tit = (s) => R.tituloDaSelecao(ruas, s);
assert.deepStrictEqual([tit([]), tit(['D-01']), tit(['D-01', 'D-03', 'D-05']), tit(daRua('D')), tit(daRua('A').concat(daRua('D'))), tit(daRua('D').concat(['A-01', 'A-03'])),
  tit(daRua('D').concat(daRua('A').slice(0, 7))), tit(daRua('A').slice(0, 7)), tit(R.prediosDaPlanta(ruas).map((p) => p.codigo)), tit(daRua('F')), tit(['XX-9'])],
  ['nada marcado', 'prédio D-01', '3 prédios: D-01, D-03 e D-05', 'Rua D', 'Ruas A e D', 'Rua D + A-01 e A-03', 'Rua D + 7 prédios', '7 prédios', 'o galpão todo', 'Rua F', 'nada marcado'], 'o que foi marcado, em palavras');
const linhas = [{ codigo: 'D-10', unidades: 5, kg: 3, semDado: 0, valor: 0, semDadoV: 0, posicoes: 10, ocupadas: 5, foraDaPlanta: 0 }, { codigo: 'D-02', unidades: 9, kg: 0, semDado: 0, valor: 20, semDadoV: 0, posicoes: 4, ocupadas: 4, foraDaPlanta: 0 },
  { codigo: 'A-01', unidades: 1, kg: 7, semDado: 1, valor: 90, semDadoV: 0, posicoes: 0, ocupadas: 0, foraDaPlanta: 0 }];
const ord = (col, s) => R.ordenar(linhas, col, s).map((l) => l.codigo);
assert.deepStrictEqual([ord('codigo', 'asc'), ord('codigo', 'desc'), ord('unidades', 'desc'), ord('unidades', 'asc')], [['A-01', 'D-02', 'D-10'], ['D-10', 'D-02', 'A-01'], ['D-02', 'D-10', 'A-01'], ['A-01', 'D-10', 'D-02']]);
assert.deepStrictEqual([ord('kg', 'desc'), ord('kg', 'asc')], [['D-10', 'D-02', 'A-01'], ['D-10', 'D-02', 'A-01']], 'o peso que não se sabe (sem peso nenhum; os pesos que não leram) fica por último nos DOIS sentidos');
assert.deepStrictEqual([ord('valor', 'desc'), ord('valor', 'asc'), ord('ocupacao', 'desc')], [['A-01', 'D-02', 'D-10'], ['D-02', 'A-01', 'D-10'], ['D-02', 'D-10', 'A-01']]);
assert.strictEqual(R.ordenar(linhas, 'unidades', 'desc') !== linhas && linhas[0].codigo === 'D-10', true, 'a ordem não mexe na lista de quem chamou');
assert.deepStrictEqual([R.ordenar(null, 'x'), R.valorDaColuna({ unidades: 'x' }, 'unidades'), R.valorDaColuna({ kg: null }, 'kg')], [[], null, null]);

/* ═══ F — a planilha ═══ */
assert.deepStrictEqual([R.celula(null), R.celula(''), R.celula(1234.5), R.celula(0.123456), R.celula(0), R.celula(NaN), R.celula('a;b'), R.celula('diz "oi"'), R.celula('duas\nlinhas'), R.celula('=SOMA(A1)'), R.celula('+55'), R.celula('-x'), R.celula('@a'), R.celula('normal')],
  ['', '', '1234,5', '0,1235', '0', '', '"a;b"', '"diz ""oi"""', '"duas\nlinhas"', "'=SOMA(A1)", "'+55", "'-x", "'@a", 'normal']);
assert.strictEqual(R.csv('predios', r.predios),
  'Prédio;Rua;Tipo;Área de defeito;Posições da planta;Posições com estoque;Com estoque fora da planta;SKUs;Unidades;Peso (kg);Produtos sem peso;Volume (m³);Produtos sem medida;Custo (R$);Produtos sem custo\r\n' +
  'D-01;D;porta-palete;;5;2;1;3;17;18;1;2,2;1;500;1\r\n' +
  'D-03;D;porta-palete;;8;1;0;1;5;5;0;0,1;0;50;0\r\n');
assert.strictEqual(R.csv('ruas', r.ruas).split('\r\n')[1], 'D;2;22;2;13;3;1;3;22;23;1;2,3;1;550;1');
assert.strictEqual(R.csv('empresas', r.empresas), 'Empresa;SKUs;Unidades;Peso (kg);Produtos sem peso;Volume (m³);Produtos sem medida;Custo (R$);Produtos sem custo\r\nGirassol;3;22;23;1;2,3;1;550;1\r\n');
assert.strictEqual(R.csv('produtos', r.produtos), 'SKU;Produto;Empresa;Unidades;Posições;Peso (kg);Volume (m³);Custo (R$)\r\nA;Disco 115;Girassol;15;2;15;0,3;150\r\nC;Cola;Girassol;4;1;8;2;400\r\nB;Lixa 80;Girassol;3;1;;;\r\n',
  'o que não se sabe fica VAZIO na planilha (nunca zero)');
/* o que não se sabe na soma: a coluna vazia, e a de "produtos sem" também */
{ const semNada = R.montar(ruas, INV.indexar(produtos.slice(0, 1).map((p) => ({ sku: p.sku, nome: p.nome, total: p.total, locais: p.locais }))), ['D-01'], { casa: CASA });
  assert.strictEqual(R.csv('predios', semNada.predios).split('\r\n')[1], 'D-01;D;porta-palete;;5;1;0;1;10;;;;;;'); }
assert.deepStrictEqual([R.csv('nao-existe', r.predios), R.csv('predios', []).split('\r\n').length, R.csv('predios', null).split('\r\n').length], ['', 2, 2]);
assert.deepStrictEqual([R.milhar(1234567).replace(/ /g, ' '), R.milhar(12)], ['1.234.567', '12']);

/* ═══ G — a tela em texto ═══ */
{ /* as teclas de marcar */
  const duas = ruas.filter((x) => x.rua === 'D' || x.rua === 'F');
  assert.strictEqual(R.atalhosHtml(duas, ['D-01', 'F-01']),
    '<button type="button" class="rl-tudo" data-acao="tudo" aria-pressed="false">🏭 Galpão todo</button><button type="button" class="rl-limpar" data-acao="limpar">Limpar</button>' +
    '<span class="rl-ruas" role="group" aria-label="Ruas"><button type="button" class="rl-rua" data-grupo="D:todos" aria-pressed="mixed" title="Rua D: 1 de 22 prédios marcados">D</button>' +
    '<button type="button" class="rl-rua" data-grupo="F:todos" aria-pressed="true" title="Rua F: 1 de 1 prédio marcado">F</button></span>', 'a rua com parte marcada (mixed), a inteira (true)');
  const tudo = R.atalhosHtml(duas, daRua('D').concat(daRua('F'))), nada = R.atalhosHtml(duas, []);
  assert.ok(tudo.includes('data-acao="tudo" aria-pressed="true"') && !/aria-pressed="(false|mixed)"/.test(tudo) && !/disabled/.test(tudo), 'tudo marcado: o 🏭 apertado');
  assert.ok(nada.includes('data-acao="tudo" aria-pressed="false"') && nada.includes('data-acao="limpar" disabled>') && !/aria-pressed="(true|mixed)"/.test(nada), 'nada marcado: o Limpar parado');
  assert.ok(R.atalhosHtml([], []).includes('data-acao="tudo" aria-pressed="false"') && R.atalhosHtml(null, null).includes('<span class="rl-ruas" role="group" aria-label="Ruas"></span>'), 'sem a planta: nada apertado');
  assert.ok(R.atalhosHtml([{ rua: 'X"<', impar: [], par: [] }], []).includes('data-grupo="X&quot;&lt;:todos" aria-pressed="false" title="Rua X&quot;&lt;: 0 de 0 prédios marcados">X&quot;&lt;</button>'), 'escapado; a rua sem prédio nunca fica apertada');
  /* os números do alto */
  ix = INV.indexar(produtos);
  r = R.montar(ruas, ix, ['D-01', 'D-03', 'D-05'], { casa: CASA });
  assert.strictEqual(R.numerosHtml(r),
    '<div class="rl-n"><small>Prédios</small><b>3</b><i>2 com estoque</i></div>' +
    '<div class="rl-n"><small>Posições</small><b>3 de 19</b><i>16% com estoque · 16 livres · + 1 fora da planta</i></div>' +
    '<div class="rl-n"><small>SKUs</small><b>3</b></div><div class="rl-n"><small>Unidades</small><b>22</b></div>' +
    '<div class="rl-n"><small>⚖️ Peso</small><b>23 kg</b><i>+ 1 produto sem peso</i></div>' +
    '<div class="rl-n"><small>📦 Volume</small><b>2,3 m³</b><i>+ 1 produto sem medida</i></div>' +
    '<div class="rl-n"><small>💰 Custo</small><b>R$ 550</b><i>+ 1 produto sem custo</i></div>');
  const n1 = R.numerosHtml(R.montar(ruas, ix, ['D-03'], { casa: CASA }));
  assert.ok(n1.includes('<small>Prédios</small><b>1</b></div>') && n1.includes('<b>1 de 8</b><i>13% com estoque · 7 livres</i>') && n1.includes('<small>⚖️ Peso</small><b>5 kg</b></div>'), 'todos com estoque: sem o "N com estoque"; sem nada faltando: sem a linha de baixo — ' + n1);
  assert.ok(R.numerosHtml(R.montar(ruas, INV.indexar([{ sku: 'U', nome: 'u', locais: daRua('F').map((c) => loc(c + '-01-01', 1)).concat(['02', '03', '04', '05'].map((n) => loc('F-01-' + n + '-01', 1)), ['01', '02', '03', '04'].map((n) => loc('F-01-' + n + '-02', 1))), kg: 1 }]), ['F-01'], {})).includes('<b>9 de 10</b><i>90% com estoque · 1 livre</i>'), '1 livre (singular)');
  /* o que não se sabe: "—" e o porquê (o dado que não veio); o que ninguém tem: "sem peso" (é um fato, não um "não sei") */
  const semDados = R.numerosHtml(R.montar(ruas, INV.indexar(produtos.slice(0, 2).map((p) => ({ sku: p.sku, nome: p.nome, total: p.total, locais: p.locais }))), ['D-01'], { casa: CASA }));
  assert.ok(semDados.includes('<div class="rl-n nao-sei"><small>⚖️ Peso</small><b>—</b><i>os pesos não foram lidos</i></div>') && semDados.includes('<div class="rl-n nao-sei"><small>📦 Volume</small><b>—</b><i>falta a tabela do Bling</i></div>') &&
    semDados.includes('<div class="rl-n nao-sei"><small>💰 Custo</small><b>—</b><i>falta a tabela do Bling</i></div>'), semDados);
  const semNenhum = R.numerosHtml(R.montar(ruas, INV.indexar([produtos[1]]), ['D-01'], { casa: CASA }));
  assert.ok(semNenhum.includes('<small>⚖️ Peso</small><b>sem peso</b></div>') && semNenhum.includes('<small>💰 Custo</small><b>sem custo</b></div>') && !semNenhum.includes('nao-sei'), semNenhum);
  const vazio = R.numerosHtml(R.montar(ruas, ix, ['D-05'], { casa: CASA }));
  assert.ok(vazio.includes('<small>Unidades</small><b>0</b></div>') && vazio.includes('<div class="rl-n nao-sei"><small>⚖️ Peso</small><b>—</b></div>') && vazio.includes('<b>0 de 6</b><i>0% com estoque · 6 livres</i>'), 'o prédio vazio: sem peso a dizer (nem "os pesos não foram lidos")');
  /* o número comprido com a letra menor */
  const grande = R.numerosHtml(R.montar(ruas, INV.indexar([{ sku: 'M', nome: 'm', locais: [loc('D-01-01-01', 12345678)], kg: 0.1, m3: 0.5, custo: 100 }]), ['D-01'], {}));
  assert.ok(grande.includes('<div class="rl-n"><small>Unidades</small><b>12.345.678</b>') && grande.includes('<div class="rl-n g"><small>⚖️ Peso</small><b>1.234.568 kg</b>') && grande.includes('<div class="rl-n gg"><small>💰 Custo</small><b>R$ 1.234.567.800</b>'),
    'até 10 letras, a letra de sempre; de 11 a 13, menor (g); de 14 pra cima, menor ainda (gg) — ' + grande);
  assert.deepStrictEqual([R.numerosHtml(null), R.notasHtml(null), R.quebrasDe(null), R.quebrasHtml(null, 'predios')], ['', '', [], '']);
  /* as notas */
  ix = INV.indexar(dasDuas.concat([produtos[3]]));
  const comDef = JSON.parse(JSON.stringify(ruas)); R.prediosDaPlanta(comDef).find((p) => p.codigo === 'D-03').defeito = true;
  r = R.montar(comDef, ix, ['D-01', 'D-03'], { casa: CASA });
  assert.strictEqual(R.notasHtml(r),
    '<div class="rl-nota"><b>Girassol</b> — 3 SKUs · 22 un. · ⚖️ 23 kg + 1 produto sem peso · 📦 2,3 m³ + 1 produto sem medida · 💰 R$ 550 + 1 produto sem custo</div>' +
    '<div class="rl-nota"><b>GOOD</b> — 2 SKUs · 8 un. · ⚖️ 20 kg · 📦 0,46 m³ · 💰 R$ 102</div>' +
    '<div class="rl-nota def"><b>🛠️ Área de defeito</b> (está no total) — 2 SKUs · 7 un. · ⚖️ 7 kg · 📦 0,5 m³ · 💰 R$ 110</div>' +
    '<div class="rl-nota fora"><b>⚠️ Fora deste relatório</b> — o contado em 1 posição de prédio que não está na planta: 1 SKU · 7 un. · ⚖️ 7 kg · 📦 0,7 m³ · 💰 R$ 7,00</div>');
  assert.strictEqual(R.notasHtml(R.montar(ruas, INV.indexar(produtos.slice(0, 3)), ['D-01'], { casa: CASA })), '', 'uma empresa só, sem defeito e sem nada de fora: nenhuma nota');
  assert.ok(R.notasHtml(R.montar(ruas, INV.indexar(produtos.concat([{ sku: 'Y', nome: 'y', locais: [loc('ZZ-01-01-01', 1)], kg: 1 }])), ['D-01'], {})).includes('o contado em 2 posições de prédio que não está na planta: 2 SKUs · 8 un.'), 'no plural');
  assert.strictEqual(R.somaTexto({ skus: 1, unidades: 1500, kg: 0, semPeso: 0, semDado: 1, m3: 0, semMedida: 0, semDadoM: 1, valor: 0, semCusto: 0, semDadoV: 1 }).replace(/\u00a0/g, ' '), '1 SKU · 1.500 un.', 'o que não se sabe não aparece');
  /* o TOTAL em pedaços curtos — o pé da tela estreita com o mapa aberto (o resultado fica embaixo do mapa, longe do dedo) */
  assert.deepStrictEqual(R.resumoCurto(r), ['2 prédios', '30 un.', '📦 2,76 m³ + ?', '💰 R$ 652 + ?'], 'os prédios marcados, as unidades, o volume e o custo — o curto ("+ ?")');
  assert.strictEqual(R.resumoCurtoHtml(r), '<span>2 prédios</span><span>30 un.</span><span>📦 2,76 m³ + ?</span><span>💰 R$ 652 + ?</span>', 'um <span> por pedaço (a linha quebra entre eles)');
  assert.deepStrictEqual([R.resumoCurto(null), R.resumoCurtoHtml(null), R.resumoCurto(R.montar(ruas, ix, [], { casa: CASA })), R.resumoCurto(R.montar(ruas, ix, ['D-05'], { casa: CASA })), R.resumoCurto(R.montar(ruas, ix, ['D-05', 'D-07'], { casa: CASA }))],
    [[], '', ['nada marcado'], ['1 prédio', 'nada contado'], ['2 prédios', 'nada contado']], 'sem o relatório, nada; nada marcado; marcado e vazio (no singular e no plural)');
  assert.deepStrictEqual(R.resumoCurto(R.montar(ruas, INV.indexar(produtos.slice(0, 2).map((p) => ({ sku: p.sku, nome: p.nome, total: p.total, locais: p.locais }))), ['D-01'], { casa: CASA })), ['1 prédio', '13 un.'], 'o que não se sabe (o dado não veio) não aparece');
  assert.deepStrictEqual(R.resumoCurto(R.montar(ruas, INV.indexar([produtos[1]]), ['D-01'], { casa: CASA })), ['1 prédio', '3 un.', '📦 sem medida', '💰 sem custo'], 'o que nenhum produto tem é dito');
  /* as quebras que a seleção tem, e a de quando abre */
  const q = (sel, i, casa) => { const x = R.montar(ruas, i, sel, { casa: casa === undefined ? CASA : casa }); return [R.quebrasDe(x), R.quebraPadrao(x)]; };
  assert.deepStrictEqual([q(['D-01'], INV.indexar(produtos)), q(['D-01', 'A-01'], INV.indexar(produtos)), q(['D-01'], INV.indexar(dasDuas)), q(['D-01', 'A-01'], INV.indexar(dasDuas)), q([], INV.indexar(produtos))],
    [[['predios', 'produtos'], 'predios'], [['ruas', 'predios', 'produtos'], 'ruas'], [['predios', 'produtos', 'empresas'], 'predios'], [['ruas', 'predios', 'produtos', 'empresas'], 'ruas'], [[], 'predios']],
    'por rua só com mais de uma rua (e é a de quando abre); por empresa só com mais de uma; nada marcado: nenhuma');
  r = R.montar(ruas, INV.indexar(dasDuas), ['D-01', 'A-01'], { casa: CASA });
  assert.strictEqual(R.quebrasHtml(r, 'predios'), '<span class="rl-por" aria-hidden="true">por</span>' +
    '<button type="button" role="tab" data-quebra="ruas" aria-selected="false" aria-label="Por rua">Rua <small>2</small></button>' +
    '<button type="button" role="tab" data-quebra="predios" aria-selected="true" aria-label="Por prédio">Prédio <small>2</small></button>' +
    '<button type="button" role="tab" data-quebra="produtos" aria-selected="false" aria-label="Por produto">Produto <small>4</small></button>' +
    '<button type="button" role="tab" data-quebra="empresas" aria-selected="false" aria-label="Por empresa">Empresa <small>2</small></button>');
  /* a tabela */
  ix = INV.indexar(produtos);
  const comDef2 = JSON.parse(JSON.stringify(ruas)); R.prediosDaPlanta(comDef2).find((p) => p.codigo === 'D-03').defeito = true; R.prediosDaPlanta(comDef2).find((p) => p.codigo === 'D-01').defeitoPos = ['D-01-02-01'];
  r = R.montar(comDef2, ix, ['D-01', 'D-03', 'D-05'], { casa: CASA });
  let tb = R.tabelaHtml(r, 'predios', null, 0);
  assert.deepStrictEqual([tb.total, tb.mostradas, tb.linhas.map((l) => l.codigo)], [3, 3, ['D-01', 'D-03', 'D-05']], 'sem ordem pedida: a da planta; sem limite: todas');
  assert.ok(tb.html.startsWith('<table class="rl-tab" data-quebra="predios"><thead><tr><th class="nome"><button type="button" data-ordem="codigo">Prédio</button></th><th class="num"><button type="button" data-ordem="ocupacao">Posições</button></th>') && !/aria-sort/.test(tb.html), tb.html.slice(0, 300));
  assert.ok(tb.html.includes('<tr data-predio="D-01"><td class="nome" data-l="Prédio"><button type="button" class="rl-ver" data-ver-predio="D-01" aria-expanded="false" title="Ver o que tem no D-01">D-01 🛠️ parte <i aria-hidden="true">▾</i></button></td>' +
    '<td class="num" data-l="Posições" data-p="pos. " data-u="">2 de 5 (40%) + 1 fora da planta</td><td class="num" data-l="SKUs" data-p="" data-u=" SKUs">3</td><td class="num" data-l="Unidades" data-p="" data-u=" un.">17</td>' +
    '<td class="num" data-l="⚖️ Peso" data-p="⚖️ " data-u="">18 kg + ?</td><td class="num" data-l="📦 Volume" data-p="📦 " data-u="">2,2 m³ + ?</td><td class="num" data-l="💰 Custo" data-p="💰 " data-u="">R$ 500 + ?</td></tr>'), 'a linha do prédio: o código com a marca do defeito; o curto ("+ ?")');
  assert.ok(tb.html.includes('<tr data-predio="D-03"><td class="nome" data-l="Prédio"><button type="button" class="rl-ver" data-ver-predio="D-03" aria-expanded="false" title="Ver o que tem no D-03">D-03 🛠️ <i aria-hidden="true">▾</i></button></td>') && tb.html.includes('data-u=" SKU">1</td>'), 'o prédio todo de defeito; 1 SKU no singular');
  assert.ok(tb.html.includes('<tr data-predio="D-05" class="vazio">') && tb.html.includes('<td class="num sem" data-l="⚖️ Peso" data-p="⚖️ " data-u="">—</td><td class="num sem" data-l="📦 Volume" data-p="📦 " data-u="">—</td><td class="num sem" data-l="💰 Custo" data-p="💰 " data-u="">—</td></tr>'), 'o vazio: apagado, e o que não tem marcado `sem` (a tela estreita nem mostra)');
  /* (o código do prédio é só texto: o ?pos= do 📍 Mapeamento abre POSIÇÃO, não prédio — um link aqui daria "não está cadastrado") */
  assert.ok(!/<a\b/.test(tb.html) && !/<a\b/.test(R.tabelaHtml(r, 'predios', null, 0, { linkPredio: (c) => '/g/localizacao?pos=' + c }).html), 'a tabela não tem link');
  tb = R.tabelaHtml(r, 'predios', { coluna: 'unidades', sentido: 'desc' }, 2);
  assert.deepStrictEqual([tb.total, tb.mostradas, tb.linhas.map((l) => l.codigo), (tb.html.match(/<tr data-predio/g) || []).length], [3, 2, ['D-01', 'D-03', 'D-05'], 2], 'o limite é da TELA: as linhas (da planilha) continuam todas, na ordem pedida');
  assert.ok(tb.html.includes('<th class="num" aria-sort="descending"><button type="button" data-ordem="unidades">Unidades<i aria-hidden="true">▼</i></button></th>'));
  assert.deepStrictEqual(R.tabelaHtml(r, 'predios', { coluna: 'unidades', sentido: 'asc' }, 0).linhas.map((l) => l.codigo), ['D-05', 'D-03', 'D-01'], 'a ordem pedida vale (o de menos unidades primeiro)');
  assert.ok(R.tabelaHtml(r, 'predios', { coluna: 'codigo', sentido: 'asc' }, 0).html.includes('<th class="nome" aria-sort="ascending"><button type="button" data-ordem="codigo">Prédio<i aria-hidden="true">▲</i></button></th>'));
  tb = R.tabelaHtml(R.montar(ruas, ix, ['D-01', 'A-01'], { casa: CASA }), 'ruas', null, 0);
  assert.ok(tb.html.includes('<tr><td class="nome" data-l="Rua">Rua A</td><td class="num" data-l="Prédios" data-p="" data-u=" prédios">1 de 19</td><td class="num" data-l="Posições" data-p="pos. " data-u="">1 de 10 (10%)</td>') && !tb.html.includes('data-predio'), tb.html.slice(0, 900));
  assert.ok(R.tabelaHtml(R.montar(ruas, ix, daRua('F').concat(daRua('D')), { casa: CASA }), 'ruas', null, 0).html.includes('<td class="nome" data-l="Rua">Rua F</td><td class="num" data-l="Prédios" data-p="" data-u=" prédio">1</td>') , 'a rua inteira: só o número; a de um prédio só, no singular');
  /* por produto: o nome escapado; o que não se sabe marcado */
  tb = R.tabelaHtml(R.montar(ruas, INV.indexar([{ sku: 'X<1>', nome: 'Disco "115" & <b>', empresa: 'good', empresa_nome: 'GOOD', locais: [loc('D-01-01-01', 1500)], kg: 2, m3: 0.001, custo: 3 }, { sku: 'SEM', locais: [loc('D-01-01-01', 2)] }]), ['D-01'], { casa: CASA }), 'produtos', R.ORDEM_PADRAO.produtos, 0);
  assert.ok(tb.html.includes('<tr><td class="nome" data-l="Produto">Disco &quot;115&quot; &amp; &lt;b&gt;</td><td class="sku" data-l="SKU" data-p="SKU " data-u="">X&lt;1&gt;</td><td class="emp" data-l="Empresa">GOOD</td>' +
    '<td class="num" data-l="Unidades" data-p="" data-u=" un.">1.500</td><td class="num" data-l="Posições" data-p="" data-u=" pos.">1</td><td class="num" data-l="⚖️ Peso" data-p="⚖️ " data-u="">3.000 kg</td>' +
    '<td class="num" data-l="📦 Volume" data-p="📦 " data-u="">1,5 m³</td><td class="num" data-l="💰 Custo" data-p="💰 " data-u="">R$ 4.500</td></tr>'), tb.html);
  assert.ok(tb.html.includes('<tr><td class="nome" data-l="Produto">SEM</td><td class="sku" data-l="SKU" data-p="SKU " data-u="">SEM</td><td class="emp" data-l="Empresa">Girassol</td>') && tb.html.includes('<td class="num sem" data-l="💰 Custo" data-p="💰 " data-u="">—</td></tr></tbody>'), 'o produto sem nome leva o SKU; o que não se sabe: "—"');
  assert.ok(/aria-sort="descending"><button type="button" data-ordem="unidades">/.test(tb.html), 'por produto abre pelo de mais unidades');
  tb = R.tabelaHtml(R.montar(ruas, INV.indexar(dasDuas), ['D-01'], { casa: CASA }), 'empresas', null, 0);
  assert.ok(tb.html.includes('<tr><td class="nome" data-l="Empresa">Girassol</td><td class="num" data-l="SKUs" data-p="" data-u=" SKUs">3</td>') && tb.html.includes('<td class="nome" data-l="Empresa">GOOD</td>'));
  assert.deepStrictEqual([R.tabelaHtml(r, 'nao-existe', null, 0), R.tabelaHtml(null, 'predios', null, 0), R.tabelaHtml(R.montar(ruas, ix, [], {}), 'predios', null, 0)],
    [{ html: '', total: 0, mostradas: 0, linhas: [] }, { html: '<div class="msg">Nada aqui.</div>', total: 0, mostradas: 0, linhas: [] }, { html: '<div class="msg">Nada aqui.</div>', total: 0, mostradas: 0, linhas: [] }]);
  /* a lista de ordenar (a tela estreita) e o toque no título da coluna */
  const ops = R.ordensHtml('predios', { coluna: 'unidades', sentido: 'asc' });
  assert.ok(ops.startsWith('<option value="">a ordem da planta</option><option value="codigo:desc">Prédio — Z → A</option><option value="codigo:asc">Prédio — A → Z</option><option value="ocupacao:desc">Posições — maior primeiro</option>') &&
    ops.includes('<option value="unidades:desc">Unidades — maior primeiro</option><option value="unidades:asc" selected>Unidades — menor primeiro</option>') && (ops.match(/ selected/g) || []).length === 1, ops);
  assert.ok(R.ordensHtml('produtos', null).startsWith('<option value="">a ordem de sempre</option><option value="nome:desc">Produto — Z → A</option>') && !/ selected/.test(R.ordensHtml('produtos', null)) && R.ordensHtml('produtos', null).includes('<option value="empresa_nome:asc">Empresa — A → Z</option>'));
  assert.strictEqual(R.ordensHtml('nao-existe', null), '<option value="">a ordem da planta</option>');
  assert.deepStrictEqual([R.proximaOrdem('predios', null, 'unidades'), R.proximaOrdem('predios', { coluna: 'unidades', sentido: 'desc' }, 'unidades'), R.proximaOrdem('predios', { coluna: 'unidades', sentido: 'asc' }, 'unidades'),
    R.proximaOrdem('predios', { coluna: 'unidades', sentido: 'asc' }, 'codigo'), R.proximaOrdem('produtos', null, 'sku'), R.proximaOrdem('produtos', null, 'empresa_nome'), R.proximaOrdem('predios', { coluna: 'kg', sentido: 'desc' }, 'nao-existe'), R.proximaOrdem('predios', null, 'nao-existe')],
    [{ coluna: 'unidades', sentido: 'desc' }, { coluna: 'unidades', sentido: 'asc' }, { coluna: 'unidades', sentido: 'desc' }, { coluna: 'codigo', sentido: 'asc' }, { coluna: 'sku', sentido: 'asc' }, { coluna: 'empresa_nome', sentido: 'asc' }, { coluna: 'kg', sentido: 'desc' }, null],
    'a mesma coluna inverte; outra começa pelo MAIOR (o número) ou pelo A (o texto); a coluna que não existe não muda nada');
  /* (a faixa dos acentos que o nome do arquivo tira vai ESCAPADA no fonte: sinal solto escrito à mão é invisível e some num editor) */
  assert.ok(!/[\u0300-\u036f\ufeff]/.test(require('fs').readFileSync(require.resolve('../lib/checkout/painel/relatorio-estoque-galpao'), 'utf8')), 'nenhum sinal invisível no fonte da peça');
  assert.deepStrictEqual([R.nomeDaPlanilha('Rua D + A-01 e A-03', 'predios', '2026-12-13T10:00:00'), R.nomeDaPlanilha('o galpão todo', 'ruas', '2026-12-13'), R.nomeDaPlanilha('', 'produtos', ''), R.nomeDaPlanilha('Ruas ' + 'A, '.repeat(40), 'empresas', '2026-01-02'), R.nomeDaPlanilha('../../etc "x"', 'outra', '2026-12-13')],
    ['estoque-rua-d-a-01-e-a-03-por-predio-2026-12-13.csv', 'estoque-o-galpao-todo-por-rua-2026-12-13.csv', 'estoque-por-produto.csv', 'estoque-ruas-a-a-a-a-a-a-a-a-a-a-a-a-a-a-a-a-a-a-por-empresa-2026-01-02.csv', 'estoque-etc-x-outra-2026-12-13.csv'],
    'o nome do arquivo: só letras, números e traço (sem acento, sem barra), o título até 40 letras');
  assert.deepStrictEqual([R.NOMES_QUEBRA, R.ORDEM_PADRAO], [{ ruas: 'Por rua', predios: 'Por prédio', produtos: 'Por produto', empresas: 'Por empresa' }, { ruas: null, predios: null, empresas: null, produtos: { coluna: 'unidades', sentido: 'desc' } }]);
}

/* ═══ H — o que tem num prédio ═══ */
{
  const prods = [
    { sku: 'A', nome: 'Disco 115', img: 'https://cdn.x/a.jpg', locais: [loc('D-01-01-01', 10), loc('D-03-01-01', 5), loc('D-01-03-01', 2)], kg: 1, m3: 0.02, custo: 10 },
    { sku: 'B', nome: 'Lixa 80', img: 'javascript:alert(1)', locais: [loc('D-01-02-01', 3)], kg: 0, m3: null, custo: null },        /* sem peso, sem medida, sem custo; a "foto" que não é http */
    { sku: 'C', nome: 'Cola <forte>', locais: [loc('D-01-09-01', 4)], kg: 2, m3: 0.5, custo: 100 },                                   /* o nível 09 saiu da planta: está no prédio, à parte */
    { sku: 'A', nome: 'Disco da GOOD', empresa: 'good', empresa_nome: 'GOOD', locais: [loc('D-01-04-01', 6)], kg: 1, m3: 0.01, custo: 7 },   /* o mesmo SKU da outra empresa: outro produto */
  ];
  const comDef = JSON.parse(JSON.stringify(ruas)); R.prediosDaPlanta(comDef).find((p) => p.codigo === 'D-01').defeitoPos = ['D-01-02-01'];
  const ixd = INV.indexar(prods), det = R.predioDetalhe(comDef, ixd, 'D-01', { casa: CASA });
  assert.deepStrictEqual(det.fora, { 'D-01-09-01': 1 }, 'a posição que saiu da planta');
  assert.deepStrictEqual([det.codigo, det.rua, det.defeito, det.soma.skus, det.soma.unidades, det.soma.ocupadas, det.soma.kg, det.soma.valor],
    ['D-01', 'D', { 'D-01-02-01': 1 }, 4, 25, 5, 26, 562], 'a soma do prédio (a do 🗺️ Mapa): com a posição que saiu da planta, sem o D-03');
  /* os produtos: o de mais unidades primeiro; cada um com AS POSIÇÕES DELE NO PRÉDIO (na ordem do endereço) e a foto */
  assert.deepStrictEqual(det.produtos.map((x) => [x.sku, x.empresa, x.unidades, x.posicoes, x.kg, x.valor, x.img, x.onde.map((o) => o.endereco + '=' + o.qtd).join(' ')]), [
    ['A', 'girassol', 12, 2, 12, 120, 'https://cdn.x/a.jpg', 'D-01-01-01=10 D-01-03-01=2'],
    ['A', 'good', 6, 1, 6, 42, null, 'D-01-04-01=6'],
    ['C', 'girassol', 4, 1, 8, 400, null, 'D-01-09-01=4'],
    ['B', 'girassol', 3, 1, null, null, 'javascript:alert(1)', 'D-01-02-01=3']]);
  /* o que não está na planta, ou sem o estoque contado: não se sabe (null) */
  assert.deepStrictEqual([R.predioDetalhe(comDef, ixd, 'ZZ-99', {}), R.predioDetalhe(comDef, null, 'D-01', {}), R.predioDetalhe(comDef, {}, 'D-01', {}), R.predioDetalhe(null, ixd, 'D-01', {}), R.predioDetalhe(comDef, ixd, 'D-05', {}).produtos],
    [null, null, null, null, []]);
  assert.strictEqual(R.predioDetalhe(comDef, ixd, 'D-01').produtos[0].empresa, '', 'sem a empresa da tela: o produto sem carimbo fica sem dona');
  /* em texto: o prédio e a soma (com o ✕); um produto por linha — a foto (só endereço http vira imagem), o nome escapado, o SKU e a
     empresa, as unidades com as medidas que se sabem, as posições (🛠️ a de área de defeito) */
  const h = R.detalheHtml(det);
  assert.ok(h.startsWith('<div class="rl-det"><div class="rl-det-tit"><b>📦 D-01</b><span>4 SKUs · 25 un. · ⚖️ 26 kg + 1 produto sem peso · 📦 2,3 m³ + 1 produto sem medida · 💰 R$ 562 + 1 produto sem custo</span>' +
    '<button type="button" class="rl-det-x" data-acao="ver-fechar" aria-label="Fechar o D-01" title="Fechar">✕</button></div><ul class="rl-det-lista">'), h.slice(0, 400));
  assert.ok(h.includes('<li><div class="foto rl-det-foto" style="background-image:url(&quot;https://cdn.x/a.jpg&quot;)"></div><div><b>Disco 115</b><small>A · Girassol</small><span class="rl-det-n">12 un. · ⚖️ 12 kg · 📦 0,24 m³ · 💰 R$ 120</span><span class="rl-det-onde">📍 D-01-01-01 (10) · D-01-03-01 (2)</span></div></li>'), h);
  assert.ok(h.includes('<b>Disco da GOOD</b><small>A · GOOD</small><span class="rl-det-n">6 un. · ⚖️ 6 kg · 📦 0,06 m³ · 💰 R$ 42,00</span>') && h.includes('<b>Cola &lt;forte&gt;</b><small>C · Girassol</small><span class="rl-det-n">4 un. · ⚖️ 8 kg · 📦 2 m³ · 💰 R$ 400</span><span class="rl-det-onde">📍 D-01-09-01 (4, fora da planta)</span>'));
  assert.ok(h.includes('<li><div class="foto vazia rl-det-foto"></div><div><b>Lixa 80</b><small>B · Girassol</small><span class="rl-det-n">3 un.</span><span class="rl-det-onde">📍 D-01-02-01 (3) 🛠️</span></div></li></ul></div>'), 'sem as medidas que não se sabem; a posição de defeito marcada; a "foto" que não é http fica vazia');
  assert.ok(R.detalheHtml(R.predioDetalhe(comDef, INV.indexar([{ sku: 'SN-1', locais: [loc('D-01-01-01', 2)], kg: 1, m3: 0.01, custo: 1 }]), 'D-01', { casa: CASA })).includes('<b>SN-1</b><small>SN-1 · Girassol</small>'), 'o produto sem nome: o SKU no lugar');
  assert.deepStrictEqual([(h.match(/<li>/g) || []).length, R.detalheHtml(null), R.detalheHtml(R.predioDetalhe(comDef, ixd, 'D-05', { casa: CASA }))],
    [4, '', '<div class="rl-det"><div class="rl-det-tit"><b>📦 D-05</b><span>nada contado neste prédio</span><button type="button" class="rl-det-x" data-acao="ver-fechar" aria-label="Fechar o D-05" title="Fechar">✕</button></div></div>']);
  assert.ok(R.detalheHtml(R.predioDetalhe(comDef, INV.indexar([{ sku: 'M', nome: 'Milhar', locais: [loc('D-01-01-01', 1234)], kg: 0.001, m3: 0.0001, custo: 1 }]), 'D-01', { casa: CASA })).includes('<span class="rl-det-n">1.234 un. · ⚖️ 1,2 kg · 📦 0,12 m³ · 💰 R$ 1.234</span><span class="rl-det-onde">📍 D-01-01-01 (1.234)</span>'));
  /* A TABELA por prédio: o prédio COM estoque é um botão (o aberto com a seta pra cima, aceso e com o detalhe na linha de baixo, que
     ocupa a largura toda); o sem estoque, texto; as outras quebras não mudam */
  const rel = R.montar(comDef, ixd, ['D-01', 'D-03', 'D-05'], { casa: CASA });
  const tf = R.tabelaHtml(rel, 'predios', null, 0), ta = R.tabelaHtml(rel, 'predios', null, 0, { aberto: 'D-01', detalhe: '<i>DET</i>' });
  assert.ok(tf.html.includes('<tr data-predio="D-01"><td class="nome" data-l="Prédio"><button type="button" class="rl-ver" data-ver-predio="D-01" aria-expanded="false" title="Ver o que tem no D-01">D-01 🛠️ parte <i aria-hidden="true">▾</i></button></td>') &&
    tf.html.includes('<tr data-predio="D-05" class="vazio"><td class="nome" data-l="Prédio">D-05</td>') && !tf.html.includes('rl-det-linha'), tf.html);
  assert.ok(ta.html.includes('<tr data-predio="D-01" data-aberto="1"><td class="nome" data-l="Prédio"><button type="button" class="rl-ver" data-ver-predio="D-01" aria-expanded="true" title="Fechar o D-01">D-01 🛠️ parte <i aria-hidden="true">▴</i></button></td>') &&
    /<\/tr><tr class="rl-det-linha"><td colspan="7"><i>DET<\/i><\/td><\/tr><tr data-predio="D-03">/.test(ta.html) && (ta.html.match(/rl-det-linha/g) || []).length === 1 && ta.total === 3, ta.html);
  assert.ok(!R.tabelaHtml(rel, 'predios', null, 0, { aberto: 'D-01' }).html.includes('rl-det-linha') && !R.tabelaHtml(rel, 'predios', null, 0, { aberto: 'D-09', detalhe: 'x' }).html.includes('rl-det-linha'), 'sem o detalhe, ou o aberto fora da tabela: nenhuma linha a mais');
  assert.ok(!/rl-ver|rl-det/.test(R.tabelaHtml(rel, 'produtos', null, 0, { aberto: 'D-01', detalhe: 'x' }).html + R.tabelaHtml(rel, 'ruas', null, 0, { aberto: 'D-01', detalhe: 'x' }).html), 'só a quebra por prédio abre');
  assert.deepStrictEqual(R.tabelaHtml(rel, 'predios', { coluna: 'codigo', sentido: 'desc' }, 0, { aberto: 'D-01', detalhe: 'x' }).linhas.map((l) => l.codigo), ['D-05', 'D-03', 'D-01'], 'a ordem continua a do título');
  /* a coluna em HTML pronto da tabela geral: o null dela é o texto de sempre (escapado) */
  assert.strictEqual(R.tabelaDe([['T', 't', (l) => l.t, 'nome', null, (l) => (l.b ? '<b>' + l.t + '</b>' : null)]], [{ t: 'a<b' }, { t: 'x', b: 1 }], null, 0, {}).html,
    '<table class="rl-tab" data-quebra=""><thead><tr><th class="nome"><button type="button" data-ordem="t">T</button></th></tr></thead><tbody><tr><td class="nome" data-l="T">a&lt;b</td></tr><tr><td class="nome" data-l="T"><b>x</b></td></tr></tbody></table>');
}

/* ═══ I — a empresa dos relatórios (13/12 — o dono: "deixa eu escolher girassol, good uma d cada vez ou ver ambas") ═══ */
{
  const GD = { id: 'good', nome: 'GOOD' };
  assert.deepStrictEqual([R.empresasDoGalpao(CASA, GD), R.empresasDoGalpao(CASA, null), R.empresasDoGalpao(null, GD), R.empresasDoGalpao(CASA, { id: 'girassol' }), R.empresasDoGalpao({ id: 'g' }, { id: 'x' })],
    [[{ id: 'girassol', nome: 'Girassol' }, { id: 'good', nome: 'GOOD' }], [], [], [], [{ id: 'g', nome: 'g' }, { id: 'x', nome: 'x' }]], 'só no galpão dividido (a da tela primeiro); a "vizinha" que é ela mesma não conta');
  const emps = R.empresasDoGalpao(CASA, GD);
  assert.deepStrictEqual([R.empresaDe('good', emps), R.empresaDe('girassol', emps), R.empresaDe('', emps), R.empresaDe('xx', emps), R.empresaDe('good', []), R.empresaDe(undefined, emps)], ['good', 'girassol', '', '', '', '']);
  assert.strictEqual(R.empresasHtml(emps, 'good'), '<button type="button" data-rel-empresa="-" aria-pressed="false">as duas</button><button type="button" data-rel-empresa="girassol" aria-pressed="false">Girassol</button><button type="button" data-rel-empresa="good" aria-pressed="true">GOOD</button>');
  assert.deepStrictEqual([R.empresasHtml(emps, '').includes('data-rel-empresa="-" aria-pressed="true"'), R.empresasHtml([], ''), R.empresasHtml(null, 'good'), R.empresasHtml([{ id: 'a"b', nome: '<x>' }], '').includes('data-rel-empresa="a&quot;b" aria-pressed="false">&lt;x&gt;')], [true, '', '', true]);
  assert.deepStrictEqual([R.nomeDaEmpresa('good', emps), R.nomeDaEmpresa('', emps), R.nomeDaEmpresa('xx', emps)], ['GOOD', '', '']);
  /* só o que é de uma: o carimbado, ou — sem carimbo — o da tela */
  const l = [{ sku: 'A' }, { sku: 'B', empresa: 'good' }, null, { sku: 'C', empresa: 'girassol' }];
  assert.deepStrictEqual([R.daEmpresa(l, 'good', CASA).map((x) => x.sku), R.daEmpresa(l, 'girassol', CASA).map((x) => x.sku), R.daEmpresa(l, '', CASA), R.daEmpresa(null, 'good', CASA), R.daEmpresa(l, 'girassol', null).map((x) => x.sku)],
    [['B'], ['A', 'C'], l, [], ['C']]);
  /* o estoque de uma só: a posição sem o estoque DELA pode ter o da outra — o número das posições não diz "livre" */
  const so = R.montar(ruas, INV.indexar(produtos.slice(0, 1)), ['D-01', 'D-03'], { casa: CASA, soEmpresa: 'Girassol' });
  assert.deepStrictEqual([so.soEmpresa, R.montar(ruas, INV.indexar(produtos.slice(0, 1)), ['D-01'], { casa: CASA }).soEmpresa], ['Girassol', '']);
  assert.ok(R.numerosHtml(so).includes('<small>Posições</small><b>2 de 13</b><i>15% com estoque da Girassol</i>') && !/livre/.test(R.numerosHtml(so)), R.numerosHtml(so));
  assert.ok(/<i>\d+% com estoque · \d+ livres<\/i>/.test(R.numerosHtml(R.montar(ruas, INV.indexar(produtos.slice(0, 1)), ['D-01', 'D-03'], { casa: CASA }))), 'as duas: o livre de sempre');
}

console.log('ok — 📊 relatório de estoque do WMS: o total do que foi marcado (os SKUs diferentes), por prédio, por rua, por empresa e por produto; a posição que saiu da planta e o que está em prédio fora dela; a área de defeito à parte; o que não se sabe sem número (contado, nunca zero); os textos, a ordem e a planilha; a tela em texto (as teclas, os números, as notas, as quebras, a tabela, a lista de ordenar, o nome do arquivo); o que tem num prédio (os produtos, as posições, as medidas — e o prédio-botão da tabela)');
