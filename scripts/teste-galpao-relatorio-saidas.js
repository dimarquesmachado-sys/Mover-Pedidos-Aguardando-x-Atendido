'use strict';
/* 13/12 — 📊 RELATÓRIOS DO WMS · 10b: O QUE MAIS SAI — as peças PURAS da tela (lib/checkout/painel/relatorio-saidas-galpao.js, as
   mesmas que o navegador roda). O dono: "mapa de onde as caixas q mais saem".

   Com a planta DE VERDADE (lib/galpao-planta) e a resposta no formato do GET <prefixo>/galpao-relatorios-saidas:
     A  montar: o total, por produto (o mesmo SKU nas duas empresas são dois produtos; de onde ele sai), por posição, por prédio e
        por rua; a parte de cada um; a ordem (o que mais sai primeiro, sempre a mesma no empate); o que saiu de posição fora da
        planta (conta, mas não tem lugar no mapa); o que não dá pra ler na resposta não entra; sem a resposta: não se sabe (null);
     B  a classe ABC (80% / 95%, por conta inteira; o 1º é sempre A), pela métrica — e do GALPÃO TODO mesmo com o filtro;
     C  o filtro (uma rua, um prédio): vale pros números e pras tabelas; o mapa continua do galpão todo;
     D  os textos: o período, a data na hora de Brasília, a porcentagem, o número curto do quadrinho, o tom do mapa;
     E  a tela em texto: as teclas (o período, a métrica), o MAPA DE CALOR (o tom, o número, o título, o filtrado marcado, o lado
        sem prédio), os números do alto (com e sem filtro), as barrinhas por dia, as notas (o que faltou é dito), a linha da curva
        ABC, o total curto do pé, as abas dos relatórios, as quebras, a tabela (a peça da tabela é a do relatório de estoque) e a
        lista de ordenar;
     F  a planilha e o nome do arquivo. */
const assert = require('assert');
const R = require('../lib/checkout/painel/relatorio-saidas-galpao');
const EST = require('../lib/checkout/painel/relatorio-estoque-galpao');
const P = require('../lib/galpao-planta');

const ruas = P.ruas();
const CASA = { id: 'girassol', nome: 'Girassol' };
const GOOD = { empresa: 'good', empresa_nome: 'GOOD' };
const S = (sku, endereco, vezes, unidades, ultima, extra) => Object.assign({ sku, nome: 'Nome ' + sku, endereco, vezes, unidades, ultima }, extra);
const predio = (c) => EST.prediosDaPlanta(ruas).some((p) => p.codigo === c);
assert.deepStrictEqual([predio('D-01'), predio('D-03'), predio('A-01'), predio('B-02'), predio('ZZ-99')], [true, true, true, true, false], 'a planta mudou: reveja as contas deste teste');
const RESP = { ok: true, dias: 7, desde: '2026-12-07T03:00:00.000Z', ate: '2026-12-13T14:30:00.000Z', completo: true, lido_desde: null, listas: 5, sem_lista: 2, ignoradas: 0,
  saidas: [
    S('KJ-1', 'D-01-01-01', 10, 120, '2026-12-13T12:00:00.000Z'),
    S('KJ-1', 'D-03-01-01', 2, 10, '2026-12-10T12:00:00.000Z'),                /* o mesmo produto, de outro prédio */
    S('GD-9', 'A-01-01-01', 5, 500, '2026-12-12T12:00:00.000Z', GOOD),
    S('KJ-1', 'A-01-02-01', 1, 2, '2026-12-09T12:00:00.000Z', GOOD),           /* o mesmo SKU na OUTRA empresa: outro produto */
    S('KJ-7', 'ZZ-99-01-01', 1, 1, '2026-12-08T12:00:00.000Z'),                /* de um prédio que não está na planta */
    S('KJ-8', 'D-01-02-01', 1, 40, '2026-12-11T12:00:00.000Z'),
    { sku: 'X', endereco: '', vezes: 3 }, { sku: 'Y', endereco: 'A-01-01-01', vezes: 0 }, null,   /* o que não dá pra ler não entra */
  ],
  por_dia: [['07', 0, 0], ['08', 1, 1], ['09', 1, 2], ['10', 2, 10], ['11', 1, 40], ['12', 5, 500], ['13', 10, 120]].map((d) => ({ dia: '2026-12-' + d[0], vezes: d[1], unidades: d[2] })) };

/* ═══ A — montar ═══ */
let r = R.montar(ruas, RESP, { casa: CASA });
assert.deepStrictEqual([r.metrica, r.filtro, r.total, r.geral, r.max, r.fora], ['vezes', null, { vezes: 20, unidades: 673, produtos: 5, posicoes: 6, predios: 4, ruas: 3 }, { vezes: 20, unidades: 673 }, 11, { vezes: 1, unidades: 1, posicoes: 1 }],
  'o total; o prédio que mais sai (D-01: 11); o que saiu de fora da planta conta no total, à parte');
const p3 = (x) => Math.round(x * 1000) / 1000;
assert.deepStrictEqual(r.produtos.map((p) => [p.sku, p.empresa, p.empresa_nome, p.vezes, p.unidades, p.classe, p.posicoes, p3(p.parte), p.de.map((d) => d.endereco + ':' + d.vezes + ':' + d.unidades).join(','), p.ultima]), [
  ['KJ-1', 'girassol', 'Girassol', 12, 130, 'A', 2, 0.6, 'D-01-01-01:10:120,D-03-01-01:2:10', '2026-12-13T12:00:00.000Z'],
  ['GD-9', 'good', 'GOOD', 5, 500, 'A', 1, 0.25, 'A-01-01-01:5:500', '2026-12-12T12:00:00.000Z'],
  ['KJ-8', 'girassol', 'Girassol', 1, 40, 'B', 1, 0.05, 'D-01-02-01:1:40', '2026-12-11T12:00:00.000Z'],
  ['KJ-1', 'good', 'GOOD', 1, 2, 'C', 1, 0.05, 'A-01-02-01:1:2', '2026-12-09T12:00:00.000Z'],
  ['KJ-7', 'girassol', 'Girassol', 1, 1, 'B', 1, 0.05, 'ZZ-99-01-01:1:1', '2026-12-08T12:00:00.000Z'],
], 'por produto: o mesmo SKU nas duas empresas são dois; de onde ele sai (a de mais vezes primeiro); no empate das vezes, o de mais unidades');
assert.strictEqual(r.produtos[0].nome, 'Nome KJ-1');
assert.deepStrictEqual(r.posicoes.map((p) => [p.endereco, p.predio, p.rua, p.vezes, p.unidades, p.produtos, p.fora, p3(p.parte)]), [
  ['D-01-01-01', 'D-01', 'D', 10, 120, 1, false, 0.5], ['A-01-01-01', 'A-01', 'A', 5, 500, 1, false, 0.25], ['D-03-01-01', 'D-03', 'D', 2, 10, 1, false, 0.1],
  ['D-01-02-01', 'D-01', 'D', 1, 40, 1, false, 0.05], ['A-01-02-01', 'A-01', 'A', 1, 2, 1, false, 0.05], ['ZZ-99-01-01', 'ZZ-99', 'ZZ', 1, 1, 1, true, 0.05]], 'por posição');
assert.deepStrictEqual(r.predios.map((p) => [p.codigo, p.rua, p.vezes, p.unidades, p.posicoes, p.produtos, p.fora, p.ultima.slice(0, 10)]), [
  ['D-01', 'D', 11, 160, 2, 2, false, '2026-12-13'], ['A-01', 'A', 6, 502, 2, 2, false, '2026-12-12'], ['D-03', 'D', 2, 10, 1, 1, false, '2026-12-10'], ['ZZ-99', 'ZZ', 1, 1, 1, 1, true, '2026-12-08']], 'por prédio: as posições e os produtos DIFERENTES dele; a última saída');
assert.deepStrictEqual(r.ruas.map((p) => [p.rua, p.vezes, p.unidades, p.predios, p.posicoes, p.produtos, p3(p.parte)]), [['D', 13, 170, 2, 3, 2, 0.65], ['A', 6, 502, 1, 2, 2, 0.3], ['ZZ', 1, 1, 1, 1, 1, 0.05]], 'por rua: o KJ-1 saiu de dois prédios da D e conta UMA vez nela');
assert.deepStrictEqual([r.porPredio, r.porRua], [{ 'D-01': { vezes: 11, unidades: 160 }, 'D-03': { vezes: 2, unidades: 10 }, 'A-01': { vezes: 6, unidades: 502 } }, { D: { vezes: 13, unidades: 170 }, A: { vezes: 6, unidades: 502 } }],
  'o mapa: só o que é da planta');
assert.deepStrictEqual([R.montar(ruas, null, {}), R.montar(ruas, { ok: true }, {}), R.montar(ruas, { saidas: 'x' }, {}), R.montar(ruas, undefined)], [null, null, null, null], 'sem a resposta (ou sem a lista): NÃO SE SABE — null, nunca um relatório zerado');
r = R.montar(ruas, { saidas: [] }, { casa: CASA });
assert.deepStrictEqual([r.total, r.produtos, r.max, r.fora, R.quebrasDe(r)], [{ vezes: 0, unidades: 0, produtos: 0, posicoes: 0, predios: 0, ruas: 0 }, [], 0, null, []], 'a lista vazia É zero (a rota leu e não saiu nada)');
/* sem a empresa da tela (o galpão de uma só): o produto sem carimbo fica sem dona — e o SKU igual sem carimbo é um produto só */
r = R.montar(ruas, { saidas: [S('KJ-1', 'D-01-01-01', 1, 1, ''), S('kj-1', 'D-03-01-01', 2, 2, '')] }, {});
assert.deepStrictEqual(r.produtos.map((p) => [p.sku, p.empresa, p.empresa_nome, p.vezes, p.posicoes]), [['KJ-1', '', '', 3, 2]]);
/* a posição que não é posição ("?": sem prédio) — conta, fora do mapa */
r = R.montar(ruas, { saidas: [S('KJ-1', 'BALCAO', 2, 5, '')] }, { casa: CASA });
assert.deepStrictEqual([r.predios.map((p) => [p.codigo, p.rua, p.fora]), r.ruas.map((p) => p.rua), r.fora, r.porPredio], [[['?', '', true]], ['?'], { vezes: 2, unidades: 5, posicoes: 1 }, {}]);

/* ═══ B — a classe ABC ═══ */
{ const L = (lista) => lista.map((x) => ({ empresa: 'g', sku: x[0], vezes: x[1], unidades: x[2] || 0 }));
  /* 100 saídas: o A é quem começa ANTES dos 80; o B, antes dos 95 */
  assert.deepStrictEqual(R.classesABC(L([['a', 50], ['b', 30], ['c', 15], ['d', 4], ['e', 1]]), 'vezes'), { 'g|A': 'A', 'g|B': 'A', 'g|C': 'B', 'g|D': 'C', 'g|E': 'C' },
    'a (antes dele: 0) e b (50) são A; c (80: chegou nos 80%) é B; d (95: chegou nos 95%) e e são C');
  assert.deepStrictEqual(R.classesABC(L([['a', 79], ['b', 1], ['c', 15], ['d', 5]]), 'vezes'), { 'g|A': 'A', 'g|C': 'A', 'g|D': 'B', 'g|B': 'C' }, 'em ordem do que mais sai (a, c, d, b): o c começa nos 79% (antes dos 80) — ainda é A; o d, nos 94% — B; o b, nos 99% — C');
  assert.deepStrictEqual(R.classesABC(L([['a', 99], ['b', 1]]), 'vezes'), { 'g|A': 'A', 'g|B': 'C' }, 'o 1º é sempre A, mesmo sozinho com quase tudo');
  assert.deepStrictEqual(R.classesABC(L([['a', 1], ['b', 1], ['c', 1]]), 'vezes'), { 'g|A': 'A', 'g|B': 'A', 'g|C': 'A' }, 'três iguais (0%, 33%, 67% antes de cada um): todos A — e a conta é inteira (sem erro de arredondar)');
  assert.deepStrictEqual(R.classesABC(L([['x', 1, 96], ['y', 9, 4]]), 'unidades'), { 'g|X': 'A', 'g|Y': 'C' }, 'pela métrica pedida: nas unidades o x faz 96%');
  assert.deepStrictEqual(R.classesABC(L([['x', 1, 96], ['y', 9, 4]]), 'vezes'), { 'g|Y': 'A', 'g|X': 'B' }, '… e nas vezes o y faz 90% (o x começa nos 90%: B)');
  assert.deepStrictEqual([R.classesABC([], 'vezes'), R.classesABC(null, 'vezes')], [{}, {}]);
  /* o mesmo produto em várias posições soma antes de classificar; o mesmo SKU de outra dona é outro */
  assert.deepStrictEqual(R.classesABC([{ empresa: 'g', sku: 'a', vezes: 40 }, { empresa: 'g', sku: 'A', vezes: 40 }, { empresa: 'o', sku: 'a', vezes: 20 }], 'vezes'), { 'g|A': 'A', 'o|A': 'B' }); }
r = R.montar(ruas, RESP, { casa: CASA, metrica: 'unidades' });
assert.deepStrictEqual([r.metrica, r.max, r.produtos.map((p) => [p.sku, p.empresa, p.classe, p3(p.parte)]), r.predios.map((p) => p.codigo), r.ruas.map((p) => p.rua)],
  ['unidades', 502, [['GD-9', 'good', 'A', 0.743], ['KJ-1', 'girassol', 'A', 0.193], ['KJ-8', 'girassol', 'B', 0.059], ['KJ-1', 'good', 'C', 0.003], ['KJ-7', 'girassol', 'C', 0.001]], ['A-01', 'D-01', 'D-03', 'ZZ-99'], ['A', 'D', 'ZZ']],
  'por unidades: a ordem, a classe, a parte e o prédio que mais sai mudam');
assert.strictEqual(R.montar(ruas, RESP, { casa: CASA, metrica: 'qualquer' }).metrica, 'vezes', 'a métrica que não existe é "vezes"');

/* ═══ C — o filtro ═══ */
{ const fd = R.montar(ruas, RESP, { casa: CASA, filtro: { rua: 'D' } });
  assert.deepStrictEqual([fd.filtro, fd.total, fd.geral, fd.max, fd.produtos.map((p) => [p.sku, p.vezes, p.classe, p3(p.parte)]), fd.posicoes.map((p) => p.endereco), fd.predios.map((p) => p.codigo), fd.ruas.map((p) => p.rua), Object.keys(fd.porPredio)],
    [{ rua: 'D' }, { vezes: 13, unidades: 170, produtos: 2, posicoes: 3, predios: 2, ruas: 1 }, { vezes: 20, unidades: 673 }, 11, [['KJ-1', 12, 'A', 0.923], ['KJ-8', 1, 'B', 0.077]], ['D-01-01-01', 'D-03-01-01', 'D-01-02-01'], ['D-01', 'D-03'], ['D'], ['D-01', 'D-03', 'A-01']],
    'a rua D: os números e as tabelas dali (a parte é do que saiu DALI); a classe é a do galpão todo; o mapa continua inteiro');
  const fp = R.montar(ruas, RESP, { casa: CASA, filtro: { predio: 'D-01', rua: 'A' } });
  assert.deepStrictEqual([fp.filtro, fp.total, fp.produtos.map((p) => p.sku), R.quebrasDe(fp), R.quebrasDe(fd), R.quebrasDe(R.montar(ruas, RESP, { casa: CASA }))],
    [{ predio: 'D-01' }, { vezes: 11, unidades: 160, produtos: 2, posicoes: 2, predios: 1, ruas: 1 }, ['KJ-1', 'KJ-8'], ['produtos', 'posicoes'], ['produtos', 'posicoes', 'predios'], ['produtos', 'posicoes', 'predios', 'ruas']],
    'o prédio manda no filtro; com um prédio, "por prédio" e "por rua" não dizem nada (saem); com uma rua, "por rua"');
  const fz = R.montar(ruas, RESP, { casa: CASA, filtro: { predio: 'B-02' } });
  assert.deepStrictEqual([fz.total.vezes, fz.produtos, R.quebrasDe(fz), fz.max, fz.geral.vezes], [0, [], [], 11, 20], 'dali não saiu nada: zero (e o mapa continua)');
  assert.deepStrictEqual([R.montar(ruas, RESP, { filtro: {} }).filtro, R.montar(ruas, RESP, { filtro: null }).filtro, R.montar(ruas, RESP, { filtro: { outra: 1 } }).filtro], [null, null, null]); }

/* ═══ C2 — o que mais sai e está guardado LONGE: o produto que sai do FUNDO da rua (a entrada do passo 6 — onde guardar) ═══ */
{ const lado = (rua, qual) => ruas.find((x) => x.rua === rua)[qual].map((p) => p.codigo);
  assert.deepStrictEqual([lado('D', 'impar').length, lado('D', 'impar')[5], lado('D', 'impar')[10], lado('D', 'par')[10], lado('E', 'impar'), lado('G', 'impar')], [11, 'D-11', 'D-21', 'D-22', ['E-01', 'E-03'], ['G-01', 'G-03', 'G-05', 'G-07']], 'a planta mudou: reveja as contas deste teste');
  const V = (sku, endereco, vezes) => ({ sku, nome: 'N ' + sku, endereco, vezes, unidades: vezes, ultima: '' });
  const resp = { saidas: [V('P1', 'D-21-01-01', 9), V('P2', 'D-11-01-01', 8), V('P3', 'D-09-01-01', 7), V('P4', 'E-03-01-01', 6), V('P5', 'G-07-01-01', 5), V('P6', 'G-05-01-01', 5),
    V('P7', 'D-22-01-01', 4), V('P7', 'D-01-01-01', 3), V('P8', 'D-01-01-01', 2), V('P8', 'D-21-02-01', 1), V('P9', 'ZZ-99-01-01', 1), V('PA', 'G-03-01-01', 1)] };
  const f = R.montar(ruas, resp, {});
  assert.deepStrictEqual(f.produtos.map((p) => [p.sku, p.classe, p.principal, p.fundo]), [
    ['P1', 'A', 'D-21-01-01', true],    /* o 11º de 11: o fundo */
    ['P2', 'A', 'D-11-01-01', true],    /* o 6º de 11: passou da metade */
    ['P3', 'A', 'D-09-01-01', false],   /* o 5º de 11: a metade da frente */
    ['P7', 'A', 'D-22-01-01', true],    /* sai de dois prédios: vale o de onde MAIS sai (o D-22, do lado par) */
    ['P4', 'A', 'E-03-01-01', false],   /* o último de um lado de 2 prédios: rua curta não tem "fundo" */
    ['P5', 'A', 'G-07-01-01', true],    /* o 4º de 4 */
    ['P6', 'B', 'G-05-01-01', true],    /* o 3º de 4 (é do fundo, mas não é classe A: não entra na frase) */
    ['P8', 'B', 'D-01-01-01', false],   /* sai mais do D-01 (a entrada); do D-21 só uma vez */
    ['P9', 'C', 'ZZ-99-01-01', false],  /* fora da planta: não se sabe o lugar dele na rua */
    ['PA', 'C', 'G-03-01-01', false],   /* o 2º de 4: a metade exata ainda é a da frente */
  ], 'o fundo da rua: da metade pra trás, contando da entrada, pelo prédio de onde o produto MAIS sai');
  assert.strictEqual(R.fundoTexto(f), 'Da classe A, 4 produtos saem do fundo da rua (da metade pra trás): P1 (D-21), P2 (D-11), P7 (D-22), P5 (G-07)');
  assert.strictEqual(R.fundoTexto(R.montar(ruas, { saidas: resp.saidas.concat([V('Q1', 'D-19-01-01', 20), V('Q2', 'D-17-01-01', 19)]) }, {})), 'Da classe A, 5 produtos saem do fundo da rua (da metade pra trás): Q1 (D-19), Q2 (D-17), P1 (D-21), P2 (D-11) e mais 1', 'os 4 que mais saem e "e mais N" (com os dois campeões novos o total cresce: o P5 deixa de ser A)');
  assert.deepStrictEqual([R.fundoTexto(R.montar(ruas, { saidas: [V('S', 'D-21-01-01', 3), V('T', 'D-01-01-01', 1)] }, {})), R.fundoTexto(R.montar(ruas, RESP, { casa: CASA })), R.fundoTexto(R.montar(ruas, { saidas: [] }, {})), R.fundoTexto(null)],
    ['Da classe A, 1 produto sai do fundo da rua (da metade pra trás): S (D-21)', '', '', ''], 'no singular; nenhum da classe A no fundo: nada');
  /* com o filtro: os dali (a classe continua a do galpão todo) */
  assert.strictEqual(R.fundoTexto(R.montar(ruas, resp, { filtro: { rua: 'G' } })), 'Da classe A, 1 produto sai do fundo da rua (da metade pra trás): P5 (G-07)');
  /* pela métrica: o prédio de onde MAIS sai muda com ela */
  const m = { saidas: [{ sku: 'X', endereco: 'D-21-01-01', vezes: 1, unidades: 90, ultima: '' }, { sku: 'X', endereco: 'D-01-01-01', vezes: 5, unidades: 5, ultima: '' }] };
  assert.deepStrictEqual([R.montar(ruas, m, {}).produtos[0].principal, R.montar(ruas, m, {}).produtos[0].fundo, R.montar(ruas, m, { metrica: 'unidades' }).produtos[0].principal, R.montar(ruas, m, { metrica: 'unidades' }).produtos[0].fundo], ['D-01-01-01', false, 'D-21-01-01', true]);
  /* o prédio de onde mais sai é a SOMA das posições dele (Codex, 13/12/2026): 4+4 em D-21 vencem 5 em D-01 */
  const so = R.montar(ruas, { saidas: [V('Y', 'D-21-01-01', 4), V('Y', 'D-21-02-01', 4), V('Y', 'D-01-01-01', 5)] }, {}).produtos[0];
  assert.deepStrictEqual([so.principal, so.fundo], ['D-21-01-01', true], 'soma por prédio, não a posição isolada');
  /* na tabela a linha leva a marca (a tela diz "· fundo da rua" na célula de onde ele sai) e na planilha a coluna */
  const tb = R.tabelaHtml(f, 'produtos', null, 3).html;
  assert.ok(tb.includes('<tr data-classe="A" data-fundo="1"><td class="nome" data-l="Produto">N P1</td>') && tb.includes('<tr data-classe="A"><td class="nome" data-l="Produto">N P3</td>') && (tb.match(/data-fundo="1"/g) || []).length === 2);
  assert.strictEqual(R.csv('produtos', f.produtos.slice(0, 3)), 'SKU;Produto;Empresa;Classe ABC;Saídas (vezes);Unidades;% do total;Posições de onde saiu;De onde;Sai do fundo da rua;Última saída\r\n' +
    'P1;N P1;;A;9;9;17,31;1;D-21-01-01 (9x, 9 un.);sim;\r\nP2;N P2;;A;8;8;15,38;1;D-11-01-01 (8x, 8 un.);sim;\r\nP3;N P3;;A;7;7;13,46;1;D-09-01-01 (7x, 7 un.);;\r\n'); }

/* ═══ D — os textos ═══ */
assert.deepStrictEqual([R.periodoTexto(RESP), R.periodoTexto({ dias: 1, por_dia: [{ dia: '2026-12-13' }] }), R.periodoTexto({ dias: null, por_dia: RESP.por_dia }), R.periodoTexto({ dias: null, por_dia: [] }), R.periodoTexto({ dias: 30 }), R.periodoTexto(null)],
  ['os últimos 7 dias (07/12 a 13/12)', 'hoje (13/12)', 'desde o começo (07/12 a 13/12)', 'desde o começo', 'os últimos 30 dias', '']);
assert.deepStrictEqual([R.filtroTexto({ rua: 'D' }), R.filtroTexto({ predio: 'D-03' }), R.filtroTexto({ predio: 'D-03', rua: 'D' }), R.filtroTexto(null), R.filtroTexto({})], ['Rua D', 'prédio D-03', 'prédio D-03', '', '']);
assert.deepStrictEqual([R.quandoCurto('2026-12-13T14:05:00.000Z'), R.quandoCurto('2026-12-13T02:59:00.000Z'), R.quandoCurto('2027-01-01T01:00:00.000Z'), R.quandoCurto(''), R.quandoCurto('ontem'), R.quandoCurto(null)],
  ['13/12 11:05', '12/12 23:59', '31/12 22:00', '', '', ''], 'a hora de Brasília');
assert.deepStrictEqual([0, -1, 0.0004, 0.004, 0.056, 0.0994, 0.0995, 0.1, 0.666, 1].map(R.pctTexto), ['0%', '0%', '0%', '0,4%', '5,6%', '9,9%', '10%', '10%', '67%', '100%'], 'a parte: abaixo de 10% com uma casa; daí inteira');
assert.deepStrictEqual([0, 7, 999, 1000, 1049, 1050, 1234, 9949, 9950, 10400, 123456].map(R.curto), ['0', '7', '999', '1k', '1k', '1,1k', '1,2k', '9,9k', '10k', '10k', '123k'], 'o número do quadrinho cabe em 4 letras');
assert.deepStrictEqual([[0, 10], [1, 100], [4, 100], [5, 100], [16, 100], [17, 100], [36, 100], [37, 100], [64, 100], [65, 100], [100, 100], [200, 100], [5, 0], [-3, 10]].map((x) => R.tomDe(x[0], x[1])),
  [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 0, 0], 'o tom: pela raiz (4% do máximo já é o tom 1 cheio; o pouco não some ao lado do muito); nada = 0');

/* ═══ E — a tela em texto ═══ */
assert.strictEqual(R.periodosHtml(7), '<button type="button" data-dias="1" aria-pressed="false">hoje</button><button type="button" data-dias="7" aria-pressed="true">7 dias</button><button type="button" data-dias="15" aria-pressed="false">15 dias</button>' +
  '<button type="button" data-dias="30" aria-pressed="false">30 dias</button><button type="button" data-dias="0" aria-pressed="false">tudo</button>');
assert.ok(R.periodosHtml(0).includes('data-dias="0" aria-pressed="true"') && R.periodosHtml(null).includes('data-dias="0" aria-pressed="true"') && (R.periodosHtml(5).match(/aria-pressed="true"/g) || []).length === 0, '"tudo" é o zero; o período que não é tecla não aperta nenhuma');
assert.deepStrictEqual([R.PERIODO_PADRAO, R.PERIODOS.map((x) => x[0])], [30, [1, 7, 15, 30, 0]]);
assert.strictEqual(R.metricasHtml('unidades'), '<span class="rl-por" aria-hidden="true">contar</span><button type="button" data-metrica="vezes" aria-pressed="false" title="Quantas vezes alguém foi buscar ali">vezes</button>' +
  '<button type="button" data-metrica="unidades" aria-pressed="true" title="Quantas peças saíram dali">unidades</button>');
assert.ok(R.metricasHtml('x').includes('data-metrica="vezes" aria-pressed="true"'));
{ /* o mapa de calor (uma planta pequena, pra ler inteiro): o tom pelo máximo do galpão, o número na métrica, o título com as duas
     contas, o filtrado marcado; o lado sem prédio não desenha linha vazia */
  const mini = [{ rua: 'D', impar: [{ codigo: 'D-01' }, { codigo: 'D-03' }, { codigo: 'D-05' }], par: [] }, { rua: 'A', impar: [{ codigo: 'A-01' }], par: [{ codigo: 'A-02' }] }];
  const bt = (cod, q, apertado, titulo, valor) => '<button type="button" class="cl-p q' + q + '" data-filtro-predio="' + cod + '" aria-pressed="' + apertado + '" title="' + cod + ': ' + titulo + '"><b>' + cod.slice(-2) + '</b><small>' + valor + '</small></button>';
  const rua = (l, apertada, titulo, lados) => '<div class="cl-rua"><button type="button" class="cl-letra" data-filtro-rua="' + l + '" aria-pressed="' + apertada + '" title="Rua ' + l + ': ' + titulo + '">' + l + '</button><div class="cl-lados">' + lados.map((x) => '<div class="cl-lado">' + x + '</div>').join('') + '</div></div>';
  assert.strictEqual(R.calorHtml(mini, R.montar(mini, RESP, { casa: CASA, filtro: { predio: 'D-03' } })),
    rua('D', false, '13 saídas · 170 un.', [bt('D-01', 5, false, '11 saídas · 160 un.', '11') + bt('D-03', 3, true, '2 saídas · 10 un.', '2') + bt('D-05', 0, false, 'nenhuma saída no período', '')]) +
    rua('A', false, '6 saídas · 502 un.', [bt('A-01', 4, false, '6 saídas · 502 un.', '6'), bt('A-02', 0, false, 'nenhuma saída no período', '')]));
  const u = R.calorHtml(mini, R.montar(mini, RESP, { casa: CASA, metrica: 'unidades', filtro: { rua: 'A' } }));
  assert.ok(u.includes(bt('A-01', 5, false, '6 saídas · 502 un.', '502')) && u.includes(bt('D-01', 3, false, '11 saídas · 160 un.', '160')) && u.includes('data-filtro-rua="A" aria-pressed="true"') && u.includes('data-filtro-rua="D" aria-pressed="false"'),
    'por unidades: o número e o tom são das unidades; a rua filtrada marcada');
  assert.ok(R.calorHtml(mini, R.montar(mini, { saidas: [S('P', 'D-01-01-01', 1, 1, '')] }, {})).includes('title="D-01: 1 saída · 1 un."'), 'no singular');
  assert.strictEqual(R.calorHtml(mini, null), '');
  /* a planta de verdade: um quadrinho por prédio */
  assert.strictEqual((R.calorHtml(ruas, R.montar(ruas, RESP, { casa: CASA })).match(/class="cl-p q/g) || []).length, EST.prediosDaPlanta(ruas).length);
  assert.ok(R.calorHtml([{ rua: '<b>', impar: [{ codigo: 'X-"1' }], par: [] }], R.montar([], RESP, {})).includes('data-filtro-rua="&lt;b&gt;"') && !R.calorHtml([{ rua: '<b>', impar: [{ codigo: 'X-"1' }], par: [] }], R.montar([], RESP, {})).includes('X-"1'), 'escapado'); }
r = R.montar(ruas, RESP, { casa: CASA });
assert.strictEqual(R.numerosHtml(r, RESP), '<div class="rl-n"><small>Saídas</small><b>20</b></div><div class="rl-n"><small>Unidades</small><b>673</b></div><div class="rl-n"><small>Produtos</small><b>5</b></div>' +
  '<div class="rl-n"><small>Posições</small><b>6</b><i>4 prédios</i></div><div class="rl-n"><small>Listas</small><b>5</b><i>+ 2 saídas sem lista</i></div><div class="rl-n"><small>Por dia</small><b>3</b><i>média de 6 dias com saída · pico 13/12: 10</i></div>');
{ const fd = R.montar(ruas, RESP, { casa: CASA, filtro: { rua: 'D' } }), fu = R.montar(ruas, RESP, { casa: CASA, filtro: { rua: 'D' }, metrica: 'unidades' });
  assert.strictEqual(R.numerosHtml(fd, RESP), '<div class="rl-n"><small>Saídas</small><b>13</b><i>65% do galpão</i></div><div class="rl-n"><small>Unidades</small><b>170</b></div><div class="rl-n"><small>Produtos</small><b>2</b></div><div class="rl-n"><small>Posições</small><b>3</b><i>2 prédios</i></div>',
    'com o filtro: quanto aquilo é do galpão — e as listas e os dias SAEM (a rota soma do galpão todo: dali não se sabe)');
  assert.ok(R.numerosHtml(fu, RESP).includes('<small>Unidades</small><b>170</b><i>25% do galpão</i>') && R.numerosHtml(fu, RESP).includes('<small>Saídas</small><b>13</b></div>'), 'por unidades, a parte vai nas unidades');
  const um = R.montar(ruas, { saidas: [S('P', 'D-01-01-01', 1, 5, '')], por_dia: [{ dia: '2026-12-13', vezes: 1, unidades: 5 }], listas: 1, sem_lista: 0 }, {});
  assert.ok(R.numerosHtml(um, { listas: 1, sem_lista: 0, por_dia: [{ dia: '2026-12-13', vezes: 1, unidades: 5 }] }).endsWith('<div class="rl-n"><small>Posições</small><b>1</b><i>1 prédio</i></div><div class="rl-n"><small>Listas</small><b>1</b></div><div class="rl-n"><small>Por dia</small><b>1</b><i>1 dia com saída · pico 13/12: 1</i></div>'), 'no singular; sem saída sem lista, sem a linha de baixo');
  assert.ok(R.numerosHtml(R.montar(ruas, RESP, { casa: CASA, metrica: 'unidades' }), RESP).endsWith('<small>Por dia</small><b>112</b><i>média de 6 dias com saída · pico 12/12: 500</i></div>'), 'por unidades: a média e o pico das unidades');
  assert.ok(!/Por dia/.test(R.numerosHtml(R.montar(ruas, { saidas: [] }, {}), { por_dia: [{ dia: '2026-12-13', vezes: 0, unidades: 0 }] })), 'sem dia com saída, sem a média');
  assert.deepStrictEqual([R.numerosHtml(null, RESP), /Listas/.test(R.numerosHtml(r, null))], ['', false]); }
assert.strictEqual(R.diasHtml(RESP, 'vezes'), '<div class="cl-dias" role="img" aria-label="Saídas por dia, de 07/12 a 13/12"><i class="z" title="07/12: nenhuma saída"></i><i style="height:10%" title="08/12: 1 saída · 1 un."></i><i style="height:10%" title="09/12: 1 saída · 2 un."></i>' +
  '<i style="height:20%" title="10/12: 2 saídas · 10 un."></i><i style="height:10%" title="11/12: 1 saída · 40 un."></i><i style="height:50%" title="12/12: 5 saídas · 500 un."></i><i style="height:100%" title="13/12: 10 saídas · 120 un."></i></div>' +
  '<div class="cl-dias-pe"><span>07/12</span><span>13/12</span></div>', 'as barrinhas: a altura pela métrica, o dia parado no chão');
assert.ok(R.diasHtml(RESP, 'unidades').includes('<i style="height:4%" title="08/12: 1 saída · 1 un."></i>') && R.diasHtml(RESP, 'unidades').includes('<i style="height:24%" title="13/12: 10 saídas · 120 un."></i>'), 'por unidades; a barra de quem saiu pouco não some (4% no mínimo)');
assert.deepStrictEqual([R.diasHtml({ por_dia: [RESP.por_dia[6]] }, 'vezes'), R.diasHtml({ por_dia: [RESP.por_dia[0], RESP.por_dia[0]] }, 'vezes'), R.diasHtml(null, 'vezes'), R.diasHtml({}, 'vezes')], ['', '', '', ''], 'um dia só, ou nenhum com saída: sem gráfico');
/* as notas: o que faltou é DITO */
assert.strictEqual(R.notasHtml(r, RESP), '<div class="rl-nota"><b>📍 Fora do mapa</b> — 1 saída (1 un.) de 1 posição que não está mais na planta: conta no total.</div>');
assert.strictEqual(R.notasHtml(R.montar(ruas, { saidas: [S('A', 'ZZ-01-01-01', 2, 9, ''), S('B', 'ZZ-02-01-01', 1, 1, '')] }, {}), {}), '<div class="rl-nota"><b>📍 Fora do mapa</b> — 3 saídas (10 un.) de 2 posições que não estão mais na planta: contam no total.</div>');
{ const limpo = R.montar(ruas, { saidas: [S('A', 'D-01-01-01', 1, 1, '')] }, {});
  assert.strictEqual(R.notasHtml(limpo, { completo: true, ignoradas: 0, vizinha: { id: 'good', nome: 'GOOD' } }), '', 'nada faltou: nenhuma nota');
  assert.strictEqual(R.notasHtml(limpo, { vizinha: { id: 'good', nome: 'GOOD', erro: 'fora' }, completo: false, lido_desde: '2026-12-10T15:30:00.000Z', ignoradas: 3 }),
    '<div class="rl-nota fora"><b>⚠️ Sem as saídas da GOOD</b> — o histórico dela não carregou: os números são só os daqui.</div>' +
    '<div class="rl-nota fora"><b>⚠️ Período incompleto</b> — o histórico é maior do que o relatório lê de uma vez: as saídas de antes de 10/12 12:30 podem estar faltando.</div>' +
    '<div class="rl-nota fora"><b>⚠️ Fora da conta</b> — 3 linhas do histórico sem posição ou sem quantidade.</div>');
  assert.ok(R.notasHtml(limpo, { vizinha: { id: 'x', erro: 'e' } }).includes('<b>⚠️ Sem as saídas da outra empresa do galpão</b>') && R.notasHtml(limpo, { completo: false, lido_desde: null }).includes('lê de uma vez.</div>') &&
    R.notasHtml(limpo, { ignoradas: 1 }).includes('— 1 linha do histórico sem posição ou sem quantidade.'));
  assert.deepStrictEqual([R.notasHtml(null, RESP), R.notasHtml(limpo, null)], ['', '']);
  assert.ok(R.notasHtml(limpo, { vizinha: { nome: '<i>', erro: 'e' } }).includes('Sem as saídas da &lt;i&gt;'), 'escapado'); }
assert.deepStrictEqual([R.abcTexto(r), R.abcTexto(R.montar(ruas, RESP, { casa: CASA, metrica: 'unidades' })), R.abcTexto(R.montar(ruas, RESP, { casa: CASA, filtro: { rua: 'D' } })), R.abcTexto(R.montar(ruas, { saidas: [] }, {})), R.abcTexto(null)],
  ['Classe A: 2 produtos fazem 85% das saídas · B: 2 · C: 1', 'Classe A: 2 produtos fazem 94% das unidades · B: 1 · C: 2', 'Classe A: 1 produto faz 92% das saídas · B: 1 · C: 0', '', '']);
assert.deepStrictEqual([R.resumoCurtoHtml(r), R.resumoCurtoHtml(R.montar(ruas, RESP, { casa: CASA, filtro: { predio: 'D-01' } })), R.resumoCurtoHtml(R.montar(ruas, { saidas: [S('P', 'D-01-01-01', 1, 5, '')] }, {})), R.resumoCurtoHtml(null)],
  ['<span>o galpão todo</span><span>20 saídas</span><span>673 un.</span>', '<span>prédio D-01</span><span>11 saídas</span><span>160 un.</span>', '<span>o galpão todo</span><span>1 saída</span><span>5 un.</span>', ''], 'o pé da tela estreita: de onde, as saídas e as unidades');
assert.strictEqual(R.relatoriosHtml('saidas'), '<button type="button" role="tab" data-rel="estoque" aria-selected="false">📦 Estoque</button><button type="button" role="tab" data-rel="saidas" aria-selected="true">🔥 O que mais sai</button>');
assert.deepStrictEqual([R.RELATORIOS.map((x) => x[0]), (R.relatoriosHtml('outro').match(/aria-selected="true"/g) || []).length], [['estoque', 'saidas'], 0]);
/* as quebras e a tabela */
assert.strictEqual(R.quebrasHtml(r, 'posicoes'), '<span class="rl-por" aria-hidden="true">por</span><button type="button" role="tab" data-quebra="produtos" aria-selected="false" aria-label="Por produto">Produto <small>5</small></button>' +
  '<button type="button" role="tab" data-quebra="posicoes" aria-selected="true" aria-label="Por posição">Posição <small>6</small></button><button type="button" role="tab" data-quebra="predios" aria-selected="false" aria-label="Por prédio">Prédio <small>4</small></button>' +
  '<button type="button" role="tab" data-quebra="ruas" aria-selected="false" aria-label="Por rua">Rua <small>3</small></button>');
assert.deepStrictEqual([R.quebrasHtml(null, 'produtos'), R.quebrasDe(null)], ['', []]);
{ let tb = R.tabelaHtml(r, 'produtos', null, 2);
  assert.deepStrictEqual([tb.total, tb.mostradas, tb.linhas.map((l) => l.sku + '/' + l.empresa)], [5, 2, ['KJ-1/girassol', 'GD-9/good', 'KJ-8/girassol', 'KJ-1/good', 'KJ-7/girassol']], 'sem ordem pedida: o que mais sai primeiro; o limite é só da tela (a planilha leva todas)');
  assert.strictEqual(tb.html, '<table class="rl-tab" data-quebra="produtos"><thead><tr><th class="nome"><button type="button" data-ordem="nome">Produto</button></th><th class="sku"><button type="button" data-ordem="sku">SKU</button></th>' +
    '<th class="emp"><button type="button" data-ordem="empresa_nome">Empresa</button></th><th class="cls"><button type="button" data-ordem="classe">Classe</button></th><th class="num"><button type="button" data-ordem="vezes">Saídas</button></th>' +
    '<th class="num"><button type="button" data-ordem="unidades">Unidades</button></th><th class="num"><button type="button" data-ordem="parte">%</button></th><th class="onde"><button type="button" data-ordem="posicoes">De onde</button></th>' +
    '<th class="num"><button type="button" data-ordem="ultima">Última</button></th></tr></thead><tbody>' +
    '<tr data-classe="A"><td class="nome" data-l="Produto">Nome KJ-1</td><td class="sku" data-l="SKU" data-p="SKU " data-u="">KJ-1</td><td class="emp" data-l="Empresa">Girassol</td><td class="cls" data-l="Classe" data-p="classe " data-u="">A</td>' +
    '<td class="num" data-l="Saídas" data-p="" data-u=" saídas">12</td><td class="num" data-l="Unidades" data-p="" data-u=" un.">130</td><td class="num" data-l="%" data-p="" data-u="">60%</td>' +
    '<td class="onde" data-l="De onde" data-p="📍 " data-u="">D-01-01-01 (10×), D-03-01-01 (2×)</td><td class="num" data-l="Última" data-p="última " data-u="">13/12 09:00</td></tr>' +
    '<tr data-classe="A"><td class="nome" data-l="Produto">Nome GD-9</td><td class="sku" data-l="SKU" data-p="SKU " data-u="">GD-9</td><td class="emp" data-l="Empresa">GOOD</td><td class="cls" data-l="Classe" data-p="classe " data-u="">A</td>' +
    '<td class="num" data-l="Saídas" data-p="" data-u=" saídas">5</td><td class="num" data-l="Unidades" data-p="" data-u=" un.">500</td><td class="num" data-l="%" data-p="" data-u="">25%</td>' +
    '<td class="onde" data-l="De onde" data-p="📍 " data-u="">A-01-01-01 (5×)</td><td class="num" data-l="Última" data-p="última " data-u="">12/12 09:00</td></tr></tbody></table>');
  /* o produto de muitas posições: as duas de mais saída e "e mais N"; o nome que falta vira o SKU; a saída no singular */
  const muitas = R.montar(ruas, { saidas: [S('M', 'D-01-01-01', 5, 5, ''), S('M', 'D-03-01-01', 9, 9, ''), S('M', 'A-01-01-01', 1, 1, ''), S('M', 'B-02-01-01', 2, 2, ''), { sku: 'SEM', endereco: 'B-02-01-01', vezes: 1, unidades: 3 }] }, {});
  tb = R.tabelaHtml(muitas, 'produtos', null, 0);
  assert.ok(tb.html.includes('data-u="">D-03-01-01 (9×), D-01-01-01 (5×) e mais 2</td>') && tb.html.includes('<td class="nome" data-l="Produto">SEM</td>') && tb.html.includes('data-u=" saída">1</td>') && tb.html.includes('<td class="num sem" data-l="Última" data-p="última " data-u=""></td>') &&
    tb.html.includes('<td class="emp sem" data-l="Empresa"></td>'), 'e mais N; o nome que falta; o singular; o que não tem (a data, a empresa) marcado pra tela estreita esconder');
  /* as outras quebras */
  tb = R.tabelaHtml(r, 'predios', null, 0);
  assert.ok(tb.html.startsWith('<table class="rl-tab" data-quebra="predios"><thead><tr><th class="nome"><button type="button" data-ordem="codigo">Prédio</button></th><th class="num"><button type="button" data-ordem="vezes">Saídas</button></th>') &&
    tb.html.includes('<tr><td class="nome" data-l="Prédio">D-01</td><td class="num" data-l="Saídas" data-p="" data-u=" saídas">11</td><td class="num" data-l="Unidades" data-p="" data-u=" un.">160</td><td class="num" data-l="%" data-p="" data-u="">55%</td>' +
      '<td class="num" data-l="Posições" data-p="" data-u=" posições">2</td><td class="num" data-l="Produtos" data-p="" data-u=" produtos">2</td><td class="num" data-l="Última" data-p="última " data-u="">13/12 09:00</td></tr>') &&
    tb.html.includes('<td class="nome" data-l="Prédio">ZZ-99 (fora da planta)</td>') && tb.html.includes('data-u=" posição">1</td><td class="num" data-l="Produtos" data-p="" data-u=" produto">1</td>'), tb.html.slice(0, 400));
  tb = R.tabelaHtml(r, 'posicoes', null, 0);
  assert.ok(tb.html.includes('<tr><td class="nome" data-l="Posição">D-01-01-01</td><td class="num" data-l="Saídas" data-p="" data-u=" saídas">10</td>') && tb.html.includes('<td class="nome" data-l="Posição">ZZ-99-01-01 (fora da planta)</td>') && tb.linhas.length === 6);
  tb = R.tabelaHtml(r, 'ruas', null, 0);
  assert.ok(tb.html.includes('<tr><td class="nome" data-l="Rua">Rua D</td><td class="num" data-l="Saídas" data-p="" data-u=" saídas">13</td><td class="num" data-l="Unidades" data-p="" data-u=" un.">170</td><td class="num" data-l="%" data-p="" data-u="">65%</td>' +
    '<td class="num" data-l="Prédios" data-p="" data-u=" prédios">2</td><td class="num" data-l="Posições" data-p="" data-u=" posições">3</td><td class="num" data-l="Produtos" data-p="" data-u=" produtos">2</td></tr>'));
  assert.deepStrictEqual([R.tabelaHtml(r, 'nao-existe', null, 0), R.tabelaHtml(null, 'produtos', null, 0).html], [{ html: '', total: 0, mostradas: 0, linhas: [] }, '<div class="msg">Nada aqui.</div>']);
  /* a ordem pelo título da coluna: o número pelo maior; o texto (o nome, a classe) pelo A; a data pela mais nova */
  const ord = (q, o) => R.tabelaHtml(r, q, o, 0).linhas.map((l) => l.sku || l.endereco || l.codigo || l.rua);
  assert.deepStrictEqual([ord('produtos', { coluna: 'unidades', sentido: 'desc' }), ord('produtos', { coluna: 'classe', sentido: 'asc' }), ord('produtos', { coluna: 'ultima', sentido: 'asc' }), ord('posicoes', { coluna: 'endereco', sentido: 'asc' }), ord('predios', { coluna: 'posicoes', sentido: 'asc' })],
    [['GD-9', 'KJ-1', 'KJ-8', 'KJ-1', 'KJ-7'], ['KJ-1', 'GD-9', 'KJ-8', 'KJ-7', 'KJ-1'], ['KJ-7', 'KJ-1', 'KJ-8', 'GD-9', 'KJ-1'], ['A-01-01-01', 'A-01-02-01', 'D-01-01-01', 'D-01-02-01', 'D-03-01-01', 'ZZ-99-01-01'], ['D-03', 'ZZ-99', 'D-01', 'A-01']]);
  assert.ok(/<th class="cls" aria-sort="ascending"><button type="button" data-ordem="classe">Classe<i aria-hidden="true">▲<\/i>/.test(R.tabelaHtml(r, 'produtos', { coluna: 'classe', sentido: 'asc' }, 0).html));
  assert.deepStrictEqual([R.proximaOrdem('produtos', null, 'unidades'), R.proximaOrdem('produtos', { coluna: 'unidades', sentido: 'desc' }, 'unidades'), R.proximaOrdem('produtos', null, 'classe'), R.proximaOrdem('produtos', null, 'nome'), R.proximaOrdem('produtos', null, 'ultima'),
    R.proximaOrdem('posicoes', null, 'endereco'), R.proximaOrdem('produtos', { coluna: 'vezes', sentido: 'desc' }, 'nao-existe'), R.proximaOrdem('nao-existe', null, 'vezes')],
  [{ coluna: 'unidades', sentido: 'desc' }, { coluna: 'unidades', sentido: 'asc' }, { coluna: 'classe', sentido: 'asc' }, { coluna: 'nome', sentido: 'asc' }, { coluna: 'ultima', sentido: 'desc' },
    { coluna: 'endereco', sentido: 'asc' }, { coluna: 'vezes', sentido: 'desc' }, null], 'outra coluna: o número e a data começam pelo maior; o texto (o nome, a posição, a classe) pelo A');
  const o = R.ordensHtml('produtos', { coluna: 'classe', sentido: 'asc' });
  assert.ok(o.startsWith('<option value="">o que mais sai primeiro</option><option value="nome:desc">Produto — Z → A</option><option value="nome:asc">Produto — A → Z</option>') && o.includes('<option value="classe:asc" selected>Classe — A → Z</option>') &&
    o.includes('<option value="vezes:desc">Saídas — maior primeiro</option>') && (o.match(/ selected/g) || []).length === 1 && R.ordensHtml('nao-existe', null) === '<option value="">o que mais sai primeiro</option>'); }
/* (a peça da tabela é a do relatório de estoque: as peças gerais dela) */
assert.deepStrictEqual([typeof EST.tabelaDe, typeof EST.ordensDe, typeof EST.proximaOrdemDe, typeof EST.nomeDeArquivo, EST.nomeDeArquivo(['saídas', 'Rua D', '', null, '2026-12-13']), EST.nomeDeArquivo([]), EST.nomeDeArquivo(null)],
  ['function', 'function', 'function', 'function', 'saidas-rua-d-2026-12-13.csv', '.csv', '.csv']);
assert.ok(EST.tabelaDe([['T', 'x', (l) => l.x, 'nome']], [{ x: '<a>' }], null, 0, {}).html === '<table class="rl-tab" data-quebra=""><thead><tr><th class="nome"><button type="button" data-ordem="x">T</button></th></tr></thead><tbody><tr><td class="nome" data-l="T">&lt;a&gt;</td></tr></tbody></table>' &&
  EST.tabelaDe([['T', 'x', (l) => l.x, 'nome']], null, null, 0).html === '<div class="msg">Nada aqui.</div>' &&
  EST.tabelaDe([['T', 'x', (l) => l.x, 'nome']], [{ x: 'a' }, { x: 'b' }], null, 1).html === '<table class="rl-tab" data-quebra=""><thead><tr><th class="nome"><button type="button" data-ordem="x">T</button></th></tr></thead><tbody><tr><td class="nome" data-l="T">a</td></tr></tbody></table>',
  'a tabela geral: sem lista; com linhas e sem opções (nem atributos, nem linha apagada)');

/* ═══ F — a planilha ═══ */
assert.strictEqual(R.csv('produtos', r.produtos.slice(0, 2)), 'SKU;Produto;Empresa;Classe ABC;Saídas (vezes);Unidades;% do total;Posições de onde saiu;De onde;Sai do fundo da rua;Última saída\r\n' +
  'KJ-1;Nome KJ-1;Girassol;A;12;130;60;2;D-01-01-01 (10x, 120 un.) | D-03-01-01 (2x, 10 un.);;13/12 09:00\r\nGD-9;Nome GD-9;GOOD;A;5;500;25;1;A-01-01-01 (5x, 500 un.);;12/12 09:00\r\n', 'por produto: TODAS as posições de onde saiu (a tela mostra duas)');
assert.strictEqual(R.csv('posicoes', r.posicoes.slice(0, 1)), 'Posição;Prédio;Rua;Saídas (vezes);Unidades;% do total;Produtos;Última saída\r\nD-01-01-01;D-01;D;10;120;50;1;13/12 09:00\r\n');
assert.strictEqual(R.csv('predios', r.predios.slice(1, 2)), 'Prédio;Rua;Saídas (vezes);Unidades;% do total;Posições;Produtos;Última saída\r\nA-01;A;6;502;30;2;2;12/12 09:00\r\n');
assert.strictEqual(R.csv('ruas', r.ruas), 'Rua;Saídas (vezes);Unidades;% do total;Prédios;Posições;Produtos\r\nD;13;170;65;2;3;2\r\nA;6;502;30;1;2;2\r\nZZ;1;1;5;1;1;1\r\n');
assert.deepStrictEqual([R.csv('nao-existe', r.ruas), R.csv('ruas', null), R.csv('ruas', [])], ['', 'Rua;Saídas (vezes);Unidades;% do total;Prédios;Posições;Produtos\r\n', 'Rua;Saídas (vezes);Unidades;% do total;Prédios;Posições;Produtos\r\n']);
assert.ok(R.csv('produtos', R.montar(ruas, { saidas: [{ sku: '=CMD()', nome: 'a;b "c"', endereco: 'D-01-01-01', vezes: 3, unidades: 7, ultima: '' }, S('Q', 'A-01-01-01', 1, 1, '')] }, {}).produtos).includes('\'=CMD();"a;b ""c""";;A;3;7;75;1;D-01-01-01 (3x, 7 un.);;\r\n'), 'o texto que viraria fórmula e o que tem `;` e aspas; a parte com decimal (87,5) usa vírgula');
assert.ok(R.csv('ruas', R.montar(ruas, { saidas: [S('A', 'D-01-01-01', 1, 1, ''), S('B', 'A-01-01-01', 2, 1, '')] }, {}).ruas).includes('D;1;1;33,33;1;1;1'), 'a vírgula no decimal');
assert.deepStrictEqual([R.nomeDaPlanilha(RESP, R.montar(ruas, RESP, { filtro: { rua: 'D' } }), 'produtos', '2026-12-13T10:00'), R.nomeDaPlanilha({ dias: 1 }, r, 'posicoes', '2026-12-13'), R.nomeDaPlanilha({ dias: null }, R.montar(ruas, RESP, { filtro: { predio: 'D-03' } }), 'predios', ''), R.nomeDaPlanilha(null, null, 'outra', '2026-12-13')],
  ['saidas-7-dias-rua-d-por-produto-2026-12-13.csv', 'saidas-hoje-por-posicao-2026-12-13.csv', 'saidas-tudo-predio-d-03-por-predio.csv', 'saidas-tudo-outra-2026-12-13.csv']);
/* (nada invisível no fonte) */
assert.ok(!/[̀-ͯ﻿]/.test(require('fs').readFileSync(require.resolve('../lib/checkout/painel/relatorio-saidas-galpao'), 'utf8')), 'nenhum sinal invisível no fonte da peça');

console.log('ok — 📊 o que mais sai (a tela em peças): o total, por produto (com a classe ABC e de onde sai), por posição, por prédio e por rua; o filtro de uma rua ou de um prédio; o que saiu de fora da planta conta e é dito; sem a resposta, não se sabe; o mapa de calor (o tom, o número, o filtrado), os números, as barrinhas por dia, as notas do que faltou, a tabela, a ordem e a planilha');
