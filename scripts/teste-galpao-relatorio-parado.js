'use strict';
/* 13/12 — 📊 RELATÓRIOS DO WMS · 10d: O PARADO E O ESPAÇO — as peças PURAS da tela (lib/checkout/painel/relatorio-parado-galpao.js, as
   mesmas que o navegador roda). O dono: "pense td q da pra bolar e entregar de relatorio e dados e apresentar nessa tela de relatórios."

   Com a planta DE VERDADE (lib/galpao-planta), o estoque contado no formato do GET <prefixo>/localizacao-tudo (indexado por
   inventario-galpao › indexar) e as saídas no formato do GET <prefixo>/galpao-relatorios-saidas (desde o começo e a janela de 30 dias):
     A  os dias: de quando é o registro das saídas (o começo — ou de onde a leitura alcança), o prazo que vale (o pedido, se o registro
        alcança; nenhum, se ele ainda não tem 7 dias);
     B  montar: 🧊 o parado (com e sem saída registrada; o custo, e o que não tem custo contado ao lado), 🧩 o espalhado, ⏳ a cobertura
        (o ritmo da janela), 🟩 as posições livres — a área de defeito de fora, o mesmo SKU nas duas empresas, o prédio fora da planta;
        o filtro de uma rua e de um prédio; o registro curto (não se sabe o que está parado); o que falta → não se sabe (null);
     C  a tela em texto: as teclas (o prazo — a que o registro não alcança, apagada —, o que o mapa pinta), o mapa na planta e em
        fileiras (o tom, o número, o título, o filtrado marcado), os números, as notas, o pé, as abas, as tabelas, a ordem e a planilha. */
const assert = require('assert');
const R = require('../lib/checkout/painel/relatorio-parado-galpao');
const INV = require('../lib/checkout/painel/inventario-galpao');
const EST = require('../lib/checkout/painel/relatorio-estoque-galpao');
const P = require('../lib/galpao-planta');

const ruas = P.ruas();
const CASA = { id: 'girassol', nome: 'Girassol' };
const GOOD = { empresa: 'good', empresa_nome: 'GOOD' };
const temPredio = (c) => EST.prediosDaPlanta(ruas).filter((p) => p.codigo === c)[0];
assert.deepStrictEqual([temPredio('D-01').niveis, INV.posicoesDe(temPredio('D-01')).length, INV.posicoesDe(temPredio('A-01')).length, INV.posicoesDe(temPredio('A-02')).length, temPredio('J-13').defeito, INV.posicoesDe(temPredio('J-13')).length, Boolean(temPredio('ZZ-99'))],
  [5, 5, 10, 12, true, 6, false], 'a planta mudou: reveja as contas deste teste');

const prod = (sku, custo, locais, extra) => Object.assign({ sku, nome: 'Nome ' + sku, locais: locais.map(([endereco, qtd, contado_em]) => ({ endereco, qtd, contado_em: contado_em || '2026-12-06T12:00:00.000Z' })) }, custo === undefined ? {} : { custo }, extra);
const PRODUTOS = [
  prod('KJ-1', 10, [['D-01-01-01', 50], ['D-03-01-01', 20, '2026-12-10T15:00:00.000Z'], ['A-01-01-01', 5]]),   /* espalhado em 3; saiu ontem */
  prod('GD-9', 0, [['A-01-02-01', 100]]),                                                   /* sem custo; nunca saiu */
  prod('LX-2', 3, [['B-03-01-01', 8]]),                                                     /* saiu há 12 dias */
  prod('GO-1', 7, [['C-01-01-01', 40]], GOOD),                                              /* da GOOD; nunca saiu */
  prod('KJ-1', 2, [['C-01-02-01', 9]], GOOD),                                               /* o mesmo SKU na OUTRA empresa: outro produto; saiu há 3 dias */
  prod('DF-1', 9, [['J-13-01-01', 6]]),                                                     /* na área de defeito: fora do relatório */
  prod('FP-7', 5, [['ZZ-99-01-01', 4]]),                                                    /* num prédio que não está na planta; nunca saiu */
  prod('AC-3', 1, [['D-01-02-01', 6], ['D-01-03-01', 3], ['D-05-01-01', 1]]),               /* espalhado em 3 (2 prédios, 1 rua); acabando */
];
const S = (sku, endereco, vezes, unidades, ultima, extra) => Object.assign({ sku, nome: 'Nome ' + sku, endereco, vezes, unidades, ultima }, extra);
const AGORA = Date.parse('2026-12-20T15:00:00.000Z');   /* 20/12, meio-dia em Brasília: o registro (desde 05/12) tem 15 dias */
const TUDO = { ok: true, dias: null, desde: null, ate: '2026-12-20T15:00:00.000Z', completo: true, lido_desde: null, ignoradas: 0, saidas: [
  S('KJ-1', 'D-01-01-01', 4, 30, '2026-12-19T12:00:00.000Z'), S('KJ-1', 'D-03-01-01', 1, 5, '2026-12-11T12:00:00.000Z'),
  S('LX-2', 'B-03-01-01', 1, 2, '2026-12-08T12:00:00.000Z'), S('KJ-1', 'C-01-02-01', 2, 6, '2026-12-17T12:00:00.000Z', GOOD),
  S('AC-3', 'D-01-02-01', 9, 45, '2026-12-20T02:00:00.000Z'),                               /* 19/12 às 23h de Brasília: ontem */
  S('SM-0', 'A-03-01-01', 3, 9, '2026-12-18T12:00:00.000Z'),                                /* saiu e não tem mais estoque: não é linha de nada */
  { sku: '', endereco: 'A-01-01-01', vezes: 1, unidades: 1, ultima: '2026-12-19T12:00:00.000Z' }, null, S('GD-9', 'A-01-02-01', 1, 0, 'ontem'),   /* o que não dá pra ler não vale */
] };
const JANELA = Object.assign({}, TUDO, { dias: 30, desde: '2026-11-21T03:00:00.000Z' });
const indice = INV.indexar(PRODUTOS);
/* (25/12, Codex A027: o "hoje" é o `ate` das respostas — o `agora` do teste é a hora em que elas foram lidas) */
const lidoEm = (r, o) => (o && o.agora ? Object.assign({}, r, { ate: new Date(o.agora).toISOString() }) : r);
const M = (o, tudo, janela, idx) => R.montar(ruas, idx || indice, lidoEm(tudo || TUDO, o), lidoEm(janela || JANELA, o), Object.assign({ casa: CASA, agora: AGORA, dias: 7 }, o));
const resumo = (r) => [r.sku, r.empresa, r.unidades, r.posicoes, r.valor, r.parado, r.nunca].join(' ');

/* ═══ A — os dias ═══ */
{
  assert.deepStrictEqual([R.diasEntre('2026-12-05', '2026-12-20'), R.diasEntre('2026-12-20', '2026-12-20'), R.diasEntre('2026-12-20', '2026-12-19'), R.diasEntre('2026-12-31', '2027-01-02'), R.diasEntre('', '2026-12-20'), R.diasEntre('2026-12-20', 'x'), R.diasEntre()],
    [15, 0, -1, 2, null, null, null]);
  /* de quando é o registro: 05/12 — ou, com o histórico lido só em parte, de onde a leitura alcança (nunca antes do começo) */
  assert.deepStrictEqual([R.INICIO, R.inicioDe(TUDO), R.inicioDe(null), R.inicioDe({ completo: false, lido_desde: '2026-12-12T15:00:00.000Z' }), R.inicioDe({ completo: false, lido_desde: '2026-12-13T01:00:00.000Z' }),
    R.inicioDe({ completo: false, lido_desde: '2026-11-01T15:00:00.000Z' }), R.inicioDe({ completo: false, lido_desde: null }), R.inicioDe({ completo: true, lido_desde: '2026-12-12T15:00:00.000Z' }), R.inicioDe({ completo: false, lido_desde: 'x' })],
    ['2026-12-05', '2026-12-05', '2026-12-05', '2026-12-12', '2026-12-12', '2026-12-05', '2026-12-05', '2026-12-05', '2026-12-05'], 'o dia é o de Brasília (01h UTC do dia 13 ainda é dia 12)');
  /* o prazo que vale: o pedido, se o registro alcança; senão o maior até 30 que ele alcança; o registro com menos de 7 dias: nenhum */
  assert.deepStrictEqual([R.LIMIARES, R.LIMIAR_PADRAO], [[7, 15, 30, 60, 90], 30]);
  assert.deepStrictEqual([[7, 15], [15, 15], [30, 15], [90, 15], [null, 15], ['15', 15], ['7', 15], [8, 15], [30, 6], [7, 7], [30, 29], [30, 30], [null, 400], [90, 400], [60, 89], [90, 89], [7, 0]].map(([p, a]) => R.limiarDe(p, a)),
    [7, 15, 15, 15, 15, 15, 7, 15, null, 7, 15, 30, 30, 90, 60, 30, null], 'o prazo que veio escrito ("7") vale');
}

/* ═══ B — montar ═══ */
{
  const rel = M({});
  assert.deepStrictEqual([rel.hoje, rel.inicio, rel.alcance, rel.limiar, rel.limiares, rel.filtro, rel.janela],
    ['2026-12-20', '2026-12-05', 15, 7, [{ dias: 7, pode: true }, { dias: 15, pode: true }, { dias: 30, pode: false }, { dias: 60, pode: false }, { dias: 90, pode: false }], null, { dias: 16, de: '2026-12-05' }],
    'a janela da cobertura vai do começo do registro até hoje (16 dias), não os 30 pedidos');
  /* 🧊 PARADO (7 dias ou mais): os 3 que nunca saíram (15 dias de registro) e o que saiu há 12 — do parado há mais tempo pro há menos; no
     empate, o de maior custo. Quem saiu ontem (o KJ-1 e o AC-3, às 23h de Brasília) e há 3 dias (o KJ-1 da GOOD) não entra */
  assert.deepStrictEqual(rel.parados.map(resumo), ['GO-1 good 40 1 280 15 true', 'FP-7 girassol 4 1 20 15 true', 'GD-9 girassol 100 1  15 true', 'LX-2 girassol 8 1 24 12 false']);
  assert.deepStrictEqual(rel.parados.map((r) => [r.ultima, r.empresa_nome, r.contado, r.onde]), [[null, 'GOOD', '2026-12-06T12:00:00.000Z', [{ endereco: 'C-01-01-01', qtd: 40 }]], [null, 'Girassol', '2026-12-06T12:00:00.000Z', [{ endereco: 'ZZ-99-01-01', qtd: 4 }]],
    [null, 'Girassol', '2026-12-06T12:00:00.000Z', [{ endereco: 'A-01-02-01', qtd: 100 }]], ['2026-12-08T12:00:00.000Z', 'Girassol', '2026-12-06T12:00:00.000Z', [{ endereco: 'B-03-01-01', qtd: 8 }]]]);
  assert.strictEqual(rel.parados[2].valor, null, 'o produto sem custo fica SEM valor (não zero)');
  /* o total: os 7 produtos com estoque (o da área de defeito não conta); o custo parado é a soma dos que têm custo — o que não tem é contado */
  assert.deepStrictEqual(rel.total, { produtos: 7, parados: 4, unParadas: 152, valorParado: 324, semCusto: 1, posParadas: 4, nunca: 3, espalhados: 2, cobertura: 4, acabando: 1,
    posicoes: 869, ocupadas: 10, livres: 859, defeitoLivres: 5, defeito: { unidades: 6, posicoes: 1 }, semProva: 0, semRitmo: 0 });
  /* 🧩 ESPALHADO (3 posições ou mais): o mais espalhado primeiro; no empate, o de menos peças (o mais fácil de juntar). As posições, da
     maior pra menor — a menor é a que dá pra juntar */
  assert.deepStrictEqual(rel.espalhados.map((r) => [r.sku, r.empresa, r.posTodo, r.predios, r.ruas, r.aoTodo, r.menor, r.onde.map((d) => d.endereco + '=' + d.qtd).join(' ')]),
    [['AC-3', 'girassol', 3, 2, 1, 10, { endereco: 'D-05-01-01', qtd: 1 }, 'D-01-02-01=6 D-01-03-01=3 D-05-01-01=1'], ['KJ-1', 'girassol', 3, 3, 2, 75, { endereco: 'A-01-01-01', qtd: 5 }, 'D-01-01-01=50 D-03-01-01=20 A-01-01-01=5']]);
  assert.strictEqual(rel.espalhados[1].contado, '2026-12-10T15:00:00.000Z', 'a contagem mais nova das posições dele');
  /* ⏳ COBERTURA: do que saiu na janela (16 dias), pra quantos dias o estoque dá — o que acaba antes primeiro. O KJ-1 das duas empresas são
     dois produtos (35 un. de um, 6 do outro); o SM-0 saiu e não tem estoque: não é linha */
  assert.deepStrictEqual(rel.cobertura.map((r) => [r.sku, r.empresa, r.aoTodo, r.saiu, r.porDia, Math.round(r.cobre * 100) / 100]),
    [['AC-3', 'girassol', 10, 45, 45 / 16, 3.56], ['KJ-1', 'good', 9, 6, 6 / 16, 24], ['KJ-1', 'girassol', 75, 35, 35 / 16, 34.29], ['LX-2', 'girassol', 8, 2, 2 / 16, 64]]);
  assert.deepStrictEqual([rel.parados.every((r) => r.saiu === 0 || r.sku === 'LX-2'), rel.parados[0].porDia, rel.parados[0].cobre], [true, null, null], 'o que não saiu na janela não tem ritmo nem cobertura (não é "infinito")');
  /* 🟩 LIVRE: as posições da planta sem estoque — as da área de defeito não contam (nem como posição, nem como livre) */
  assert.deepStrictEqual([rel.livres.length, rel.livresPredio.length, rel.livresRua.length, rel.livres[0], rel.livres.some((l) => l.predio === 'J-13' || l.endereco === 'D-01-01-01'), rel.livresPredio.some((l) => l.codigo === 'J-13')],
    [859, 136, 14, { endereco: 'A-01-01-02', predio: 'A-01', rua: 'A', nivel: 1, tipo: 'porta-palete' }, false, false]);
  assert.deepStrictEqual([rel.porPredio['D-01'], rel.porPredio['A-01'], rel.porPredio['J-13'], rel.porRua.D, rel.porRua.A, rel.max],
    [{ codigo: 'D-01', rua: 'D', posicoes: 5, ocupadas: 3, livres: 2, parado: 0 }, { codigo: 'A-01', rua: 'A', posicoes: 10, ocupadas: 2, livres: 8, parado: 100 },
      { codigo: 'J-13', rua: 'J', posicoes: 0, ocupadas: 0, livres: 0, parado: 0, soDefeito: true }, { rua: 'D', predios: 22, posicoes: 139, ocupadas: 5, livres: 134, parado: 0 },
      { rua: 'A', predios: 19, posicoes: 168, ocupadas: 2, livres: 166, parado: 100 }, { parado: 100, livres: 12 }]);
  assert.deepStrictEqual([rel.livres.filter((l) => l.tipo === 'estante').length > 0, rel.livres.filter((l) => l.predio === 'D-01').map((l) => l.endereco + ':' + l.nivel)], [true, ['D-01-04-01:4', 'D-01-05-01:5']]);
  assert.strictEqual(rel.livresRua.reduce((a, l) => a + l.livres, 0), 859, 'a soma por rua é o total');

  /* O FILTRO de uma RUA: as peças, as posições e o custo são os de DENTRO dela (o KJ-1 tem 70 das 75 na D); o espalhado e a cobertura
     continuam do produto inteiro; o espaço é o da rua */
  const d = M({ filtro: { rua: 'D' } });
  assert.deepStrictEqual([d.filtro, d.parados, d.total.produtos, d.total.parados, d.espalhados.map((r) => [r.sku, r.unidades, r.posicoes, r.valor, r.aoTodo, r.posTodo]), d.cobertura.map((r) => r.sku + ':' + r.aoTodo),
    d.livresPredio.length, d.livresRua.map((l) => l.rua), d.livres.length, [d.total.posicoes, d.total.ocupadas, d.total.livres, d.total.defeitoLivres]],
  [{ rua: 'D' }, [], 2, 0, [['AC-3', 10, 3, 10, 10, 3], ['KJ-1', 70, 2, 700, 75, 3]], ['AC-3:10', 'KJ-1:75'], 22, ['D'], 134, [139, 5, 134, 0]]);
  /* o espalhado diz TODAS as posições do produto e a menor de todas (é o que se junta) — mesmo com o filtro; o parado, as de dentro */
  assert.deepStrictEqual([d.espalhados[1].menor, d.espalhados[1].todas.map((x) => x.endereco), d.espalhados[1].onde.map((x) => x.endereco)], [{ endereco: 'A-01-01-01', qtd: 5 }, ['D-01-01-01', 'D-03-01-01', 'A-01-01-01'], ['D-01-01-01', 'D-03-01-01']]);
  assert.ok(R.tabelaHtml(d, 'espalhados', null, 50).html.includes('data-p="📍 " data-u="">D-01-01-01 (50), D-03-01-01 (20), A-01-01-01 (5)</td>') && R.csv('espalhados', R.tabelaHtml(d, 'espalhados', null, 50).linhas).includes(';A-01-01-01;5;D-01-01-01 (50) | D-03-01-01 (20) | A-01-01-01 (5)\r\n') &&
    R.tabelaHtml(d, 'espalhados', { coluna: 'endereco', sentido: 'asc' }, 50).linhas.map((x) => x.sku).join() === 'KJ-1,AC-3', 'o "onde" ordena pela maior de todas as posições (D-01-01-01 antes de D-01-02-01)');
  { const e = M({ filtro: { rua: 'D' } }, null, null, INV.indexar([prod('EX-1', 1, [['A-01-01-01', 50], ['D-03-01-01', 1], ['D-05-01-01', 1]]), prod('EX-2', 1, [['B-03-01-01', 60], ['D-01-01-01', 1], ['D-01-02-01', 1]])]));
    assert.deepStrictEqual(R.tabelaHtml(e, 'espalhados', { coluna: 'endereco', sentido: 'asc' }, 50).linhas.map((x) => x.sku + ':' + x.endereco), ['EX-1:A-01-01-01', 'EX-2:B-03-01-01'], 'com filtro, o espalhado ordena pela maior posição DO PRODUTO (a de fora do filtro também)'); }
  { const p = M({ filtro: { rua: 'D' } }, null, null, INV.indexar([prod('PX-2', 2, [['A-01-01-01', 50], ['D-03-01-01', 7]])]));
    assert.ok(R.tabelaHtml(p, 'parados', null, 50).html.includes('data-p="📍 " data-u="">D-03-01-01 (7)</td>') && R.csv('parados', p.parados).endsWith(';D-03-01-01 (7)\r\n') && R.tabelaHtml(p, 'parados', null, 50).linhas[0].endereco === 'D-03-01-01', 'o parado com filtro: as posições de dentro'); }
  /* …e de um PRÉDIO, com o prazo de 15 dias (o registro tem 15: vale): só o que nunca saiu */
  const a = M({ dias: 15, filtro: { predio: 'A-01' } });
  assert.deepStrictEqual([a.filtro, a.limiar, a.parados.map(resumo), [a.total.produtos, a.total.valorParado, a.total.semCusto, a.total.posicoes, a.total.ocupadas, a.total.livres], a.livresPredio.map((l) => l.codigo), a.livresRua.map((l) => l.rua), a.livres.length],
    [{ predio: 'A-01' }, 15, ['GD-9 girassol 100 1  15 true'], [2, 0, 1, 10, 2, 8], ['A-01'], ['A'], 8]);
  assert.deepStrictEqual([M({ dias: 15 }).parados.map((r) => r.sku), M({ dias: 30 }).limiar, M({ dias: 90 }).parados.length], [['GO-1', 'FP-7', 'GD-9'], 15, 3], 'com 15 dias o LX-2 (12) sai; o prazo que o registro não alcança vira o maior que ele alcança');
  /* o filtro do que não existe na planta não vale (o galpão todo) */
  assert.deepStrictEqual([M({ filtro: { rua: 'ZZ' } }).filtro, M({ filtro: { predio: 'ZZ-99' } }).filtro, M({ filtro: {} }).filtro, M({ filtro: { rua: 'D', predio: 'A-01' } }).filtro], [null, null, null, { predio: 'A-01' }]);

  /* O REGISTRO CURTO (hoje é 09/12: 4 dias): NÃO SE SABE o que está parado — nem lista, nem número; o resto continua */
  const curto = M({ agora: Date.parse('2026-12-09T15:00:00.000Z') });
  assert.deepStrictEqual([curto.alcance, curto.limiar, curto.parados, curto.total.parados, curto.total.unParadas, curto.limiares.some((l) => l.pode), curto.espalhados.length, curto.livres.length, curto.janela],
    [4, null, null, null, 0, false, 2, 859, { dias: 5, de: '2026-12-05' }]);
  /* …e as peças paradas de cada prédio e de cada rua também não se sabem: null (não zero — a tabela mostra "—" e a planilha, vazio) */
  assert.deepStrictEqual([curto.porPredio['A-01'], curto.porRua.A.parado, curto.livresRua.every((l) => l.parado === null), curto.max, M({}).porRua.D.parado],
    [{ codigo: 'A-01', rua: 'A', posicoes: 10, ocupadas: 2, livres: 8, parado: null }, null, true, { parado: 0, livres: 12 }, 0]);
  /* o histórico lido só em parte (de 12/12 pra cá): o registro vale de lá — 8 dias, e quem "nunca saiu" está parado há 8+ */
  const parte = M({}, Object.assign({}, TUDO, { completo: false, lido_desde: '2026-12-12T15:00:00.000Z' }));
  assert.ok(R.notasHtml(parte, TUDO, JANELA).startsWith('<div class="rl-nota"><b>📅 O registro das saídas</b> — começa em 12/12 (8 dias até hoje). O produto que nunca saiu aparece como &quot;8+ dias&quot;'), 'a nota diz de onde a leitura alcança');
  assert.deepStrictEqual([parte.inicio, parte.alcance, parte.limiar, parte.limiares.map((l) => l.pode), parte.parados.map((r) => r.sku + ':' + r.parado), parte.janela], ['2026-12-12', 8, 7, [true, false, false, false, false], ['LX-2:12', 'GO-1:8', 'FP-7:8', 'GD-9:8'], { dias: 16, de: '2026-12-05' }],
    'a janela veio INTEIRA: os dias dela não encurtam pelo corte da outra resposta (25/12, Codex A025)');
  /* (Codex #1291) o histórico lido só em parte NA JANELA (uma empresa lida de mais longe que a outra): as quantidades não são do mesmo
     período — a cobertura NÃO SE SABE (null), e o "acabando" também; o resto continua */
  const meia = M({}, Object.assign({}, TUDO, { completo: false, lido_desde: '2026-12-12T15:00:00.000Z' }), Object.assign({}, JANELA, { completo: false, lido_desde: '2026-12-12T15:00:00.000Z' }));
  assert.deepStrictEqual([meia.cobertura, meia.total.cobertura, meia.total.acabando, meia.parados.every((r) => r.porDia === null && r.cobre === null), meia.espalhados.length, meia.total.livres, R.quebrasDe(meia)],
    [null, null, null, true, 2, 859, ['parados', 'espalhados', 'livresRua', 'livresPredio', 'livres']]);
  assert.ok(R.numerosHtml(meia).includes('<div class="rl-n nao-sei"><small>⏳ Acabando</small><b>—</b><i>o histórico das saídas não foi lido inteiro</i></div>') &&
    R.notasHtml(meia, TUDO, JANELA).includes('<div class="rl-nota fora"><b>⚠️ O histórico das saídas não foi lido inteiro</b> — a cobertura não se sabe (o que saiu de cada empresa não é do mesmo período).</div>') &&
    !/não foi lido inteiro/.test(R.notasHtml(M({}), TUDO, JANELA)) && R.tabelaHtml(meia, 'cobertura', null, 50).html === '');
  assert.deepStrictEqual(M({}, Object.assign({}, TUDO, { completo: false, lido_desde: '2026-12-12T15:00:00.000Z' })).cobertura.length, 4, 'só o histórico de sempre em parte (a janela inteira): a cobertura vale');
  /* (Codex #1291) as posições paradas são as DISTINTAS: dois parados na mesma posição são uma posição */
  { const r = M({}, null, null, INV.indexar([prod('P1', 1, [['A-01-01-01', 3], ['A-01-01-02', 1]]), prod('P2', 1, [['A-01-01-01', 2]])]));
    assert.deepStrictEqual([r.parados.map((x) => x.sku + ':' + x.posicoes), r.total.posParadas, r.total.unParadas], [['P1:2', 'P2:1'], 2, 6]);
    assert.ok(R.numerosHtml(r).includes('<small>Peças paradas</small><b>6</b><i>em 2 posições</i>')); }
  /* (Codex #1291) SEM O ESTOQUE CONTADO DA OUTRA EMPRESA o que está livre não se sabe (a posição dela pareceria vazia): sem as listas
     do livre, sem o ocupado/livre de prédio e de rua, "—" no número com o porquê, a tecla do livre apagada (o mapa pinta o parado),
     a nota; o parado, o espalhado e a cobertura continuam */
  const sv = M({ faltaEstoque: 'GOOD' });
  assert.deepStrictEqual([sv.livres, sv.livresPredio, sv.livresRua, sv.faltaEstoque, [sv.total.livres, sv.total.ocupadas, sv.total.defeitoLivres, sv.total.posicoes], sv.porPredio['A-01'], sv.porRua.A, sv.max.livres,
    sv.parados.length, sv.espalhados.length, sv.cobertura.length, R.quebrasDe(sv), M({}).faltaEstoque],
  [null, null, null, 'GOOD', [null, null, null, 869], { codigo: 'A-01', rua: 'A', posicoes: 10, ocupadas: null, livres: null, parado: 100 }, { rua: 'A', predios: 19, posicoes: 168, ocupadas: null, livres: null, parado: 100 }, 0,
    4, 2, 4, ['parados', 'espalhados', 'cobertura'], '']);
  assert.ok(R.numerosHtml(sv).endsWith('<div class="rl-n nao-sei"><small>🟩 Posições livres</small><b>—</b><i>falta o estoque contado da GOOD</i></div>') &&
    R.notasHtml(sv, TUDO, JANELA).includes('<div class="rl-nota fora"><b>⚠️ Faltou o estoque contado da GOOD</b> — os produtos dela não estão aqui, e o que está livre não se sabe (a posição dela pareceria vazia).</div>') &&
    !/5 posições dela sem nada/.test(R.notasHtml(sv, TUDO, JANELA)), R.notasHtml(sv, TUDO, JANELA));
  assert.deepStrictEqual([R.resumoCurtoHtml(sv), R.pintaNaTela(sv, 'livres'), R.pintaNaTela(sv, 'parado'), R.tabelaHtml(sv, 'livres', null, 50).html, R.tabelaHtml(sv, 'livresRua', null, 50).total],
    ['<span>o galpão todo</span><span>4 parados</span><span>livres: —</span>', 'parado', 'parado', '', 0]);
  assert.strictEqual(R.pintasHtml('livres', sv), '<span class="rl-por" aria-hidden="true">pintar</span><button type="button" data-parado-pinta="parado" aria-pressed="true" title="As peças paradas de cada prédio">🧊 parado</button>' +
    '<button type="button" data-parado-pinta="livres" aria-pressed="false" disabled title="Falta o estoque contado da GOOD: não se sabe o que está livre">🟩 livre</button>');
  const psv = R.pintaPlanta(ruas, sv, 'livres');
  assert.deepStrictEqual([psv.predio('A-01'), psv.predio('D-01').titulo, psv.rua('A').titulo], [{ tom: 5, valor: '100', titulo: 'A-01: 100 un. paradas', marcado: false }, 'D-01: nada parado', 'Rua A: 100 un. paradas'], 'o mapa não diz o livre que não se sabe');
  /* as duas coisas sem saber (o registro curto e o estoque da outra empresa): nenhuma tecla de pintar acesa, o mapa sem tom, o título só com as posições */
  const nada = M({ faltaEstoque: 'GOOD', agora: Date.parse('2026-12-09T15:00:00.000Z') });
  assert.deepStrictEqual([R.quebrasDe(nada), (R.pintasHtml('parado', nada).match(/ disabled /g) || []).length, /aria-pressed="true"/.test(R.pintasHtml('parado', nada)), R.pintaPlanta(ruas, nada, 'parado').predio('A-01'), R.pintaPlanta(ruas, nada, 'livres').predio('A-01').tom],
    [['espalhados', 'cobertura'], 2, false, { tom: 0, valor: '', titulo: 'A-01: 10 posições', marcado: false }, 0]);
  assert.deepStrictEqual([R.pintaNaTela(nada, 'parado'), R.pintaNaTela(nada, 'livres')], ['parado', 'livres'], 'sem saber nenhum dos dois, fica a escolha (não troca por outro que também não se sabe)');
  /* (13/12) UMA EMPRESA ("deixa eu escolher girassol, good uma d cada vez"): o parado, o espalhado e a cobertura só dos produtos dela
     (o KJ-1 da outra é outro produto), a área de defeito só o dela; o LIVRE continua o do galpão (a posição com o estoque da outra não
     está livre); o mapa do parado também só dela */
  { const g = M({ empresa: 'good' }), z = M({ empresa: 'girassol' });
    assert.deepStrictEqual([g.parados.map((r) => r.sku + ':' + r.empresa), g.espalhados, g.cobertura.map((r) => r.sku + ':' + r.empresa), g.total.produtos, g.total.livres, g.total.defeito, g.porPredio['A-01'].parado, g.porPredio['C-01'].parado, g.livres.length],
      [['GO-1:good'], [], ['KJ-1:good'], 2, 859, { unidades: 0, posicoes: 0 }, 0, 40, 859]);
    assert.deepStrictEqual([z.parados.map((r) => r.sku), z.espalhados.map((r) => r.sku), z.total.produtos, z.total.livres, z.total.defeito, z.total.valorParado],
      [['FP-7', 'GD-9', 'LX-2'], ['AC-3', 'KJ-1'], 5, 859, { unidades: 6, posicoes: 1 }, 44]);
    assert.deepStrictEqual(M({ empresa: '' }).total, M({}).total, "'' é as duas"); }
  /* a janela mais curta que o registro (a rota mandou os últimos 5 dias): o ritmo é o dela */
  assert.deepStrictEqual(M({}, null, Object.assign({}, JANELA, { desde: '2026-12-16T03:00:00.000Z' })).janela, { dias: 5, de: '2026-12-16' });
  /* a saída com a data de amanhã (o relógio adiantado) conta como de hoje: parado há 0 dia, não "−1" */
  { const amanha = [S('LX-2', 'B-03-01-01', 1, 2, '2026-12-21T20:00:00.000Z')], r = M({}, Object.assign({}, TUDO, { saidas: amanha }), Object.assign({}, JANELA, { saidas: amanha }));
    assert.deepStrictEqual([r.cobertura.map((x) => x.sku + ':' + x.parado), r.parados.some((x) => x.sku === 'LX-2')], [['LX-2:0'], false]); }
  /* a saída escrita em minúsculas é do mesmo produto (o SKU não muda por isso) */
  assert.deepStrictEqual(M({}, Object.assign({}, TUDO, { saidas: [S('lx-2', 'B-03-01-01', 1, 2, '2026-12-19T12:00:00.000Z')] }), Object.assign({}, JANELA, { saidas: [] })).parados.map((r) => r.sku + ' ' + r.empresa), ['KJ-1 girassol', 'GO-1 good', 'FP-7 girassol', 'KJ-1 good', 'AC-3 girassol', 'GD-9 girassol'], 'o lx-2 saiu ontem: não está parado (os outros, sem saída nesse registro, estão)');
  /* (a resposta sem a hora dela: vale o relógio dado) */
  { const sem = (r) => Object.assign({}, r, { ate: undefined }); assert.deepStrictEqual([R.montar(ruas, indice, sem(TUDO), sem(JANELA), { casa: CASA, agora: Date.parse('2026-12-23T15:00:00.000Z') }).hoje], ['2026-12-23']); }
  /* (25/12) a última saída sai da resposta longa também quando a janela não a tem: a mais NOVA, e a data que não se lê não vale */
  { const r = M({}, null, Object.assign({}, JANELA, { saidas: [] })), de = (sku) => r.espalhados.concat(r.parados).filter((x) => x.sku === sku && x.empresa === 'girassol')[0].ultima;
    assert.deepStrictEqual([de('KJ-1'), de('GD-9')], ['2026-12-19T12:00:00.000Z', null]); }
  /* hoje antes do começo do registro (o relógio atrasado): 0 dia, não negativo — nenhum prazo */
  assert.deepStrictEqual([M({ agora: Date.parse('2026-12-03T15:00:00.000Z') }).alcance, M({ agora: Date.parse('2026-12-03T15:00:00.000Z') }).limiar], [0, null]);
  /* "acabando" é dar pra 7 dias OU MENOS: 7 un. com 16 saídas em 16 dias (1 por dia) dá pra 7 dias em ponto — está acabando */
  { const ja = Object.assign({}, JANELA, { saidas: [S('AC-7', 'A-01-01-01', 4, 16, '2026-12-19T12:00:00.000Z')] }), r = M({}, Object.assign({}, TUDO, { saidas: ja.saidas }), ja, INV.indexar([prod('AC-7', 1, [['A-01-01-01', 7]])]));
    assert.deepStrictEqual([r.cobertura.map((x) => x.cobre), r.total.acabando, (R.tabelaHtml(r, 'cobertura', null, 50).html.match(/data-acabando="1"/g) || []).length], [[7], 1, 1]); }
  /* o produto parado em duas ruas, com o filtro de uma: as peças, as posições e o custo parados são só os dali */
  { const r = M({ filtro: { rua: 'D' } }, null, null, INV.indexar([prod('PX-1', 2, [['A-01-01-01', 5], ['D-03-01-01', 7]])]));
    assert.deepStrictEqual([r.parados.map(resumo), r.total.unParadas, r.total.posParadas, r.total.valorParado, r.porRua.D.parado, r.porRua.A.parado, r.porPredio['A-01'].parado, r.max.parado], [['PX-1 girassol 7 1 14 15 true'], 7, 1, 14, 7, 5, 5, 7],
      'o MAPA continua o galpão todo (as 5 paradas na A aparecem com o filtro na D)');
    const so = M({ filtro: { rua: 'D' } }, null, null, INV.indexar([prod('PA-1', 2, [['A-01-01-01', 5]])]));
    assert.deepStrictEqual([so.parados, so.porPredio['A-01'].parado, R.pintaPlanta(ruas, so, 'parado').predio('A-01').titulo], [[], 5, 'A-01: 5 un. paradas · 9 de 10 posições livres'], 'o parado que está todo FORA do filtro também está no mapa'); }
  /* sem a empresa da tela, o produto sem carimbo fica sem dona (não inventa) */
  assert.deepStrictEqual(R.montar(ruas, indice, TUDO, JANELA, { agora: AGORA, dias: 7 }).parados.map((r) => r.empresa + '|' + r.empresa_nome), ['good|GOOD', '|', '|', '|']);
  /* O QUE FALTA → NÃO SE SABE (null): a planta, o estoque contado, as saídas de sempre, as da janela — e a resposta sem a lista */
  assert.deepStrictEqual([R.montar(null, indice, TUDO, JANELA, {}), R.montar(ruas, null, TUDO, JANELA, {}), R.montar(ruas, {}, TUDO, JANELA, {}), R.montar(ruas, indice, null, JANELA, {}), R.montar(ruas, indice, TUDO, null, {}),
    R.montar(ruas, indice, { ok: true }, JANELA, {}), R.montar(ruas, indice, TUDO, { ok: true, saidas: 'x' }, {})], [null, null, null, null, null, null, null]);
  /* galpão vazio (nada contado, nada saiu): tudo livre, nada parado — e a planta sem prédio nenhum: zero posição */
  const vazio = R.montar(ruas, INV.indexar([]), Object.assign({}, TUDO, { saidas: [] }), Object.assign({}, JANELA, { saidas: [] }), { casa: CASA, agora: AGORA, dias: 7 });
  assert.deepStrictEqual([vazio.parados, vazio.espalhados, vazio.cobertura, vazio.total.livres, vazio.total.posicoes, vazio.total.defeitoLivres, vazio.max], [[], [], [], 869, 869, 6, { parado: 0, livres: 12 }]);
  assert.deepStrictEqual(R.montar([], indice, TUDO, JANELA, { casa: CASA, agora: AGORA }).total.posicoes, 0);
}

/* ═══ C — a tela em texto ═══ */
{
  const rel = M({}), curto = M({ agora: Date.parse('2026-12-09T15:00:00.000Z') }), limpo = (h) => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
  /* as teclas do prazo: a de agora apertada; a que o registro não alcança, APAGADA, dizendo por quê */
  assert.strictEqual(R.limiaresHtml(rel), '<button type="button" data-parado-dias="7" aria-pressed="true" aria-label="Sem saída há 7 dias ou mais">7</button><button type="button" data-parado-dias="15" aria-pressed="false" aria-label="Sem saída há 15 dias ou mais">15</button>' +
    [30, 60, 90].map((n) => '<button type="button" data-parado-dias="' + n + '" aria-pressed="false" aria-label="Sem saída há ' + n + ' dias ou mais" disabled title="O registro das saídas começa em 05/12: ainda não tem ' + n + ' dias">' + n + '</button>').join('') +
    '<span class="rl-dias">dias sem sair</span>');
  assert.deepStrictEqual([(R.limiaresHtml(curto).match(/ disabled /g) || []).length, /aria-pressed="true"/.test(R.limiaresHtml(curto)), R.limiaresHtml(null)], [5, false, '']);
  /* o que o mapa pinta */
  assert.strictEqual(R.pintasHtml('livres'), '<span class="rl-por" aria-hidden="true">pintar</span><button type="button" data-parado-pinta="parado" aria-pressed="false" title="As peças paradas de cada prédio">🧊 parado</button>' +
    '<button type="button" data-parado-pinta="livres" aria-pressed="true" title="As posições livres de cada prédio">🟩 livre</button>');
  assert.deepStrictEqual(['livres', 'parado', '', null, 'x', undefined].map(R.pintaDe), ['livres', 'parado', 'parado', 'parado', 'parado', 'parado']);
  assert.ok(R.pintasHtml().includes('data-parado-pinta="parado" aria-pressed="true"') && R.pintasHtml('parado', rel) === R.pintasHtml('parado'));
  /* o registro curto: o parado não se sabe — a tecla dele apagada (dizendo por quê) e o mapa pinta o livre, seja qual for a escolha */
  assert.strictEqual(R.pintasHtml('parado', curto), '<span class="rl-por" aria-hidden="true">pintar</span><button type="button" data-parado-pinta="parado" aria-pressed="false" disabled title="O registro das saídas só tem 4 dias: ainda não se sabe o que está parado">🧊 parado</button>' +
    '<button type="button" data-parado-pinta="livres" aria-pressed="true" title="As posições livres de cada prédio">🟩 livre</button>');
  assert.deepStrictEqual([R.pintaNaTela(curto, 'parado'), R.pintaNaTela(rel, 'parado'), R.pintaNaTela(rel, 'livres'), R.pintaNaTela(null, 'livres'), R.pintaNaTela(null, 'x')], ['livres', 'parado', 'livres', 'livres', 'parado']);
  const pc = R.pintaPlanta(ruas, curto, 'parado');
  assert.deepStrictEqual([pc.predio('A-01'), pc.predio('J-13').titulo, pc.rua('A').titulo], [{ tom: 5, valor: '8', titulo: 'A-01: 8 de 10 posições livres', marcado: false }, 'J-13: área de defeito — fora deste relatório', 'Rua A: 166 de 168 posições livres'],
    'o mapa não diz "nada parado" do que não se sabe');
  assert.ok(/data-parado-predio="A-01" aria-pressed="false" title="A-01: 8 de 10 posições livres"><b>01<\/b><small>8<\/small>/.test(R.calorHtml(ruas, curto, 'parado')));
  /* O MAPA NA PLANTA: as peças paradas (o tom pela que mais tem: A-01, com 100) ou as posições livres (o A-02, com 12, é o mais forte); o
     título diz as duas coisas; o filtrado marcado; o que não está na planta: null; o prédio que é todo área de defeito diz isso */
  const pp = R.pintaPlanta(ruas, rel, 'parado'), pl = R.pintaPlanta(ruas, rel, 'livres');
  assert.deepStrictEqual([pp.atributoPredio, pp.atributoRua, pp.classe, pp.numeroSozinho], ['data-parado-predio', 'data-parado-rua', undefined, undefined]);
  assert.deepStrictEqual([pp.predio('A-01'), pp.predio('C-01'), pp.predio('D-01'), pp.predio('ZZ-99'), pp.predio('J-13'), pp.rua('A'), pp.rua('D'), pp.rua('Z')],
    [{ tom: 5, valor: '100', titulo: 'A-01: 100 un. paradas · 8 de 10 posições livres', marcado: false }, { tom: 4, valor: '40', titulo: 'C-01: 40 un. paradas · 6 de 8 posições livres', marcado: false },
      { tom: 0, valor: '', titulo: 'D-01: nada parado · 2 de 5 posições livres', marcado: false }, null, { tom: 0, valor: '', titulo: 'J-13: área de defeito — fora deste relatório', marcado: false },
      { titulo: 'Rua A: 100 un. paradas · 166 de 168 posições livres', marcado: false }, { titulo: 'Rua D: nada parado · 134 de 139 posições livres', marcado: false }, null]);
  assert.deepStrictEqual([pl.predio('A-01'), pl.predio('A-02'), pl.predio('D-01').valor + '/' + pl.predio('D-01').tom, pl.predio('J-13').tom],
    [{ tom: 5, valor: '8', titulo: 'A-01: 100 un. paradas · 8 de 10 posições livres', marcado: false }, { tom: 5, valor: '12', titulo: 'A-02: nada parado · 12 de 12 posições livres', marcado: false }, '2/3', 0]);
  const pf = R.pintaPlanta(ruas, M({ filtro: { predio: 'A-01' } }), 'parado'), pr = R.pintaPlanta(ruas, M({ filtro: { rua: 'D' } }), 'parado');
  assert.deepStrictEqual([pf.predio('A-01').marcado, pf.predio('A-03').marcado, pf.rua('A').marcado, pr.rua('D').marcado, pr.rua('A').marcado, pr.predio('D-01').marcado], [true, false, false, true, false, false]);
  assert.deepStrictEqual([R.pintaPlanta(ruas, null, 'parado'), R.pintaPlanta(null, rel, 'parado').predio('A-01'), R.pintaPlanta(ruas, rel).predio('A-01').valor], [null, null, '100']);
  assert.strictEqual(R.pintaPlanta(ruas, M({}, null, null, INV.indexar([prod('UM-1', 1, [['A-01-01-01', 1]])])), 'parado').predio('A-01').titulo, 'A-01: 1 un. parada · 9 de 10 posições livres');
  assert.strictEqual(R.pintaPlanta(ruas, M({}, null, null, INV.indexar([prod('UM-9', 1, ['01-01', '01-02', '02-01', '02-02', '03-01', '03-02', '04-01', '04-02', '05-01'].map((x) => ['A-01-' + x, 1]))])), 'livres').predio('A-01').titulo, 'A-01: 9 un. paradas · 1 de 10 posições livre');
  /* o mesmo mapa em FILEIRAS: a letra da rua e os prédios dos dois lados, com o mesmo tom, número, título e toque */
  const fil = R.calorHtml(ruas, M({ filtro: { predio: 'A-01' } }), 'parado');
  assert.ok(fil.startsWith('<div class="cl-rua"><button type="button" class="cl-letra" data-parado-rua="A" aria-pressed="false" title="Rua A: 100 un. paradas · 166 de 168 posições livres">A</button><div class="cl-lados"><div class="cl-lado">' +
    '<button type="button" class="cl-p q5" data-parado-predio="A-01" aria-pressed="true" title="A-01: 100 un. paradas · 8 de 10 posições livres"><b>01</b><small>100</small></button>' +
    '<button type="button" class="cl-p q0" data-parado-predio="A-03" aria-pressed="false" title="A-03: nada parado · 10 de 10 posições livres"><b>03</b><small></small></button>'));
  assert.deepStrictEqual([(fil.match(/class="cl-rua"/g) || []).length, (fil.match(/class="cl-p q\d" data-parado-predio="/g) || []).length, (fil.match(/class="cl-lado"/g) || []).length, R.calorHtml(ruas, null, 'parado'),
    /data-parado-rua="D" aria-pressed="true"/.test(R.calorHtml(ruas, M({ filtro: { rua: 'D' } }), 'livres')), /data-parado-predio="A-02" aria-pressed="false" title="[^"]*"><b>02<\/b><small>12<\/small>/.test(R.calorHtml(ruas, rel, 'livres'))],
  [14, 137, 28, '', true, true]);
  /* os números do alto */
  assert.strictEqual(limpo(R.numerosHtml(rel)), '|🧊 Parados|4 produtos|de 7 com estoque · 3 sem saída registrada|Peças paradas|152|em 4 posições|💰 Custo parado|R$ 324|+ 1 produto sem custo|🧩 Espalhados|2|em 3 posições ou mais|' +
    '⏳ Acabando|1|dão pra 7 dias ou menos|🟩 Posições livres|859 de 869|99% livre|');
  assert.ok(R.numerosHtml(rel).startsWith('<div class="rl-n"><small>🧊 Parados</small><b>4 produtos</b><i>de 7 com estoque · 3 sem saída registrada</i></div>'));
  /* o registro curto: o parado fica "—" e diz por quê (nunca zero); as peças e o custo parado nem aparecem */
  assert.strictEqual(limpo(R.numerosHtml(curto)), '|🧊 Parados|—|o registro das saídas só tem 4 dias|🧩 Espalhados|2|em 3 posições ou mais|⏳ Acabando|1|dão pra 7 dias ou menos|🟩 Posições livres|859 de 869|99% livre|');
  assert.ok(R.numerosHtml(curto).startsWith('<div class="rl-n nao-sei"><small>🧊 Parados</small><b>—</b>'));
  /* nenhum dos parados com custo: "—" (não "R$ 0"); um parado só: "1 produto"; nada parado: o custo "—" sem recado */
  assert.ok(limpo(R.numerosHtml(M({ dias: 15, filtro: { predio: 'A-01' } }))).startsWith('|🧊 Parados|1 produto|de 2 com estoque · 1 sem saída registrada|Peças paradas|100|em 1 posição|💰 Custo parado|—|nenhum dos parados tem custo|'));
  assert.ok(limpo(R.numerosHtml(M({ filtro: { rua: 'D' } }))).startsWith('|🧊 Parados|0 produtos|de 2 com estoque|Peças paradas|0|em 0 posições|💰 Custo parado|—|🧩 Espalhados|'));
  assert.ok(limpo(R.numerosHtml(M({ filtro: { rua: 'D' } }))).endsWith('|🟩 Posições livres|134 de 139|96% livre|') && R.numerosHtml(null) === '');
  /* a posição livre que é menos de 1%: "1% livre" (não 0%); a planta sem posição: sem a porcentagem */
  const cheio = EST.prediosDaPlanta(ruas).filter((p) => p.defeito !== true).reduce((l, p) => l.concat(INV.posicoesDe(p)), []).slice(1);
  assert.ok(limpo(R.numerosHtml(M({}, null, null, INV.indexar([prod('CH-1', 1, cheio.map((c) => [c, 1]))])))).endsWith('|🟩 Posições livres|1 de 869|1% livre|'));
  assert.ok(limpo(R.numerosHtml(R.montar([], indice, TUDO, JANELA, { casa: CASA, agora: AGORA }))).endsWith('|🟩 Posições livres|0 de 0|'));
  /* as notas: de quando é o registro; a área de defeito de fora; e o que FALTOU é dito — a outra empresa que não carregou, as saídas ilegíveis */
  assert.strictEqual(R.notasHtml(rel, TUDO, JANELA), '<div class="rl-nota"><b>📅 O registro das saídas</b> — começa em 05/12 (15 dias até hoje). O produto que nunca saiu aparece como &quot;15+ dias&quot;: de antes disso não se sabe.</div>' +
    '<div class="rl-nota def"><b>🛠️ Área de defeito</b> — fica fora deste relatório: 6 un. em 1 posição · 5 posições dela sem nada (não conta como espaço livre).</div>');
  /* (14/12, R20) faltaram as saídas da GOOD: o que isso tira do relatório é dito; sem produto dela aqui, só a falta */
  const TF = Object.assign({}, TUDO, { vizinha: { id: 'good', nome: 'GOOD', erro: 'fora do ar' }, ignoradas: 2 }), JF = Object.assign({}, JANELA, { vizinha: { id: 'good', nome: 'GOOD', erro: 'fora do ar' }, ignoradas: 1 });
  const faltou = R.notasHtml(M({}, TF, JF), TF, JF);
  assert.ok(faltou.includes('<div class="rl-nota fora"><b>⚠️ Faltaram as saídas da GOOD</b> — os produtos dela ficam fora do 🧊 parado e da ⏳ cobertura — sem as saídas, não dá pra dizer se estão parados nem pra quantos dias dão. Os números que eles mudariam ficam &quot;—&quot;.</div>') &&
    faltou.split('Falt').length === 2 && faltou.includes('<div class="rl-nota fora"><b>⚠️ 2 saídas ilegíveis</b> — ficaram fora da conta: o histórico não diz nem o produto. Por isso o &quot;nunca saiu&quot; não é garantido.</div>'), faltou);
  assert.ok(R.notasHtml(M({}, TF, JANELA), TF, JANELA).includes('<b>⚠️ Faltaram as saídas da GOOD</b> — os produtos dela ficam fora do 🧊 parado — sem as saídas, não dá pra dizer se estão parados. Os'), 'só o histórico longo faltou: só o parado');
  assert.ok(R.notasHtml(rel, TF, JF).includes('<b>⚠️ Faltou a GOOD</b> — as saídas dela não carregaram (nenhum produto dela aqui).</div>') && R.notasHtml(rel, TF, JF).split('Faltou a').length === 2, 'sem produto dela no relatório: só a falta (uma vez)');
  assert.ok(R.notasHtml(rel, TUDO, Object.assign({}, JANELA, { vizinha: { id: 'x', erro: 'e' }, ignoradas: 1 })).includes('<b>⚠️ Faltou a outra empresa do galpão</b>') && R.notasHtml(M({}, Object.assign({}, TUDO, { ignoradas: 1 })), TUDO, JANELA).includes('<b>⚠️ 1 saída ilegível</b> — ficou fora') &&
    !/Faltou|ilegíve/.test(R.notasHtml(rel, Object.assign({}, TUDO, { vizinha: { id: 'good', nome: 'GOOD' } }), JANELA)));
  const semDefeito = M({}, null, null, INV.indexar(PRODUTOS.filter((p) => p.sku !== 'DF-1')));
  assert.ok(R.notasHtml(semDefeito, TUDO, JANELA).includes('fica fora deste relatório: 0 un. em 0 posições · 6 posições dela sem nada') && R.notasHtml(null, TUDO, JANELA) === '');
  assert.ok(!/Área de defeito/.test(R.notasHtml(R.montar([{ rua: 'U', impar: [{ codigo: 'U-01', niveis: 1, posicoes: 2 }], par: [] }], INV.indexar([]), TUDO, JANELA, { agora: AGORA }), TUDO, JANELA)), 'sem área de defeito, sem a nota dela');
  /* o pé da tela estreita, o prazo em palavras, a frase da cobertura */
  assert.deepStrictEqual([R.resumoCurtoHtml(rel), R.resumoCurtoHtml(M({ dias: 15, filtro: { predio: 'A-01' } })), R.resumoCurtoHtml(curto), R.resumoCurtoHtml(null)],
    ['<span>o galpão todo</span><span>4 parados</span><span>859 posições livres</span>', '<span>prédio A-01</span><span>1 parado</span><span>8 posições livres</span>', '<span>o galpão todo</span><span>parados: —</span><span>859 posições livres</span>', '']);
  assert.deepStrictEqual([R.limiarTexto(rel), R.limiarTexto(curto), R.limiarTexto(null), R.comoTexto(rel), R.comoTexto(null)],
    ['sem saída há 7 dias ou mais', '', '', '⏳ A cobertura é o estoque dividido pelo que saiu por dia de 05/12 até hoje (16 dias). 🧩 Espalhado é o produto em 3 posições ou mais.', '']);
  /* as abas: o parado só quando o registro alcança um prazo; livre por rua só sem filtro; livre por prédio, sem um prédio filtrado */
  assert.deepStrictEqual([R.quebrasDe(rel), R.quebrasDe(curto), R.quebrasDe(M({ filtro: { rua: 'D' } })), R.quebrasDe(M({ filtro: { predio: 'A-01' } })), R.quebrasDe(null), R.quebraPadrao(rel), R.quebraPadrao(curto), R.quebraPadrao(null)],
    [['parados', 'espalhados', 'cobertura', 'livresRua', 'livresPredio', 'livres'], ['espalhados', 'cobertura', 'livresRua', 'livresPredio', 'livres'], ['parados', 'espalhados', 'cobertura', 'livresPredio', 'livres'], ['parados', 'espalhados', 'cobertura', 'livres'], [], 'parados', 'espalhados', 'espalhados']);
  assert.strictEqual(R.quebrasHtml(rel, 'cobertura'), '<button type="button" role="tab" data-quebra="parados" aria-selected="false" aria-label="Parado">🧊 Parado <small>4</small></button>' +
    '<button type="button" role="tab" data-quebra="espalhados" aria-selected="false" aria-label="Espalhado">🧩 Espalhado <small>2</small></button><button type="button" role="tab" data-quebra="cobertura" aria-selected="true" aria-label="Cobertura">⏳ Cobertura <small>4</small></button>' +
    '<button type="button" role="tab" data-quebra="livresRua" aria-selected="false" aria-label="Livre por rua">🟩 Por rua <small>14</small></button><button type="button" role="tab" data-quebra="livresPredio" aria-selected="false" aria-label="Livre por prédio">🟩 Por prédio <small>136</small></button>' +
    '<button type="button" role="tab" data-quebra="livres" aria-selected="false" aria-label="Posições livres">🟩 Posições <small>859</small></button>');
  assert.strictEqual(R.quebrasHtml(null, 'parados'), '');
  /* AS TABELAS (a peça é a do relatório de estoque): cada quebra com as colunas e o que a tela estreita põe na frente/atrás do número */
  const linha = (q, i, o) => { const t = R.tabelaHtml(o || rel, q, null, 50), m = t.html.split('<tr').slice(2)[i]; return [...m.matchAll(/<td class="([^"]*)" data-l="([^"]*)"(?: data-p="([^"]*)" data-u="([^"]*)")?>([^<]*)<\/td>/g)].map((c) => (c[3] || '') + c[5] + (c[4] || '')).join(' ; '); };
  assert.strictEqual(linha('parados', 0), 'Nome GO-1 ; SKU GO-1 ; GOOD ; 40 un. ; 1 posição ; 💰 R$ 280 ; sem sair há 15+ dias ; última nenhuma registrada ; 📍 C-01-01-01 (40)');
  assert.strictEqual(linha('parados', 2), 'Nome GD-9 ; SKU GD-9 ; Girassol ; 100 un. ; 1 posição ; 💰 — ; sem sair há 15+ dias ; última nenhuma registrada ; 📍 A-01-02-01 (100)');
  assert.strictEqual(linha('parados', 3), 'Nome LX-2 ; SKU LX-2 ; Girassol ; 8 un. ; 1 posição ; 💰 R$ 24,00 ; sem sair há 12 dias ; última 08/12 09:00 ; 📍 B-03-01-01 (8)');
  assert.strictEqual(linha('espalhados', 0), 'Nome AC-3 ; SKU AC-3 ; Girassol ; 3 posições ; 2 prédios ; 1 rua ; 10 un. ; a menor: D-05-01-01 · 1 un. ; 📍 D-01-02-01 (6), D-01-03-01 (3), D-05-01-01 (1)');
  assert.strictEqual(linha('cobertura', 0), 'Nome AC-3 ; SKU AC-3 ; Girassol ; 10 un. em estoque ; saíram 45 un. ; 2,8 por dia ; dá pra 3 dias');
  assert.strictEqual(linha('cobertura', 1), 'Nome KJ-1 ; SKU KJ-1 ; GOOD ; 9 un. em estoque ; saíram 6 un. ; 0,4 por dia ; dá pra 24 dias');
  assert.strictEqual(linha('livresRua', 0), 'Rua A ; 19 prédios ; 168 posições ; 2 com estoque ; 166 livres ; 🧊 100 un. paradas');
  assert.strictEqual(linha('livresPredio', 1), 'A-03 ; Rua A ; 10 posições ; 0 com estoque ; 10 livres ; 🧊 — un. paradas');
  assert.strictEqual(linha('livres', 0), 'A-01-01-02 ; A-01 ; Rua A ; nível 01 ; porta-palete');
  assert.strictEqual(linha('livresRua', 0, curto), 'Rua A ; 19 prédios ; 168 posições ; 2 com estoque ; 166 livres ; 🧊 — un. paradas');
  /* o "onde" comprido: as 4 maiores e quantas mais; a cobertura de menos de 1 dia; o parado há 1 dia; a linha marcada (nunca saiu, acabando) */
  const muitos = M({}, Object.assign({}, TUDO, { saidas: [S('MT-1', 'A-01-01-01', 1, 400, '2026-12-19T12:00:00.000Z')] }), Object.assign({}, JANELA, { saidas: [S('MT-1', 'A-01-01-01', 1, 400, '2026-12-19T12:00:00.000Z')] }),
    INV.indexar([prod('MT-1', 1, [['A-01-01-01', 1], ['A-01-01-02', 2], ['A-01-02-01', 3], ['A-01-02-02', 4], ['A-03-01-01', 5], ['A-03-01-02', 6]])]));
  assert.ok(linha('espalhados', 0, muitos).endsWith('a menor: A-01-01-01 · 1 un. ; 📍 A-03-01-02 (6), A-03-01-01 (5), A-01-02-02 (4), A-01-02-01 (3) e mais 2') && linha('cobertura', 0, muitos).endsWith('saíram 400 un. ; 25 por dia ; dá pra menos de 1 dia'));
  assert.ok(R.tabelaHtml(M({ dias: 7, agora: Date.parse('2026-12-27T15:00:00.000Z') }), 'parados', { coluna: 'parado', sentido: 'asc' }, 50).html.includes('data-p="sem sair há " data-u="">8 dias</td>'));
  const tp = R.tabelaHtml(rel, 'parados', null, 2), tc = R.tabelaHtml(rel, 'cobertura', null, 50);
  assert.deepStrictEqual([tp.total, tp.mostradas, tp.linhas.length, (tp.html.match(/<tr data-nunca="1">/g) || []).length, (R.tabelaHtml(rel, 'parados', null, 50).html.match(/<tr data-nunca="1">/g) || []).length, (tc.html.match(/<tr data-acabando="1">/g) || []).length, (tc.html.match(/<tr>/g) || []).length],
    [4, 2, 4, 2, 3, 1, 4]);
  assert.ok(tp.html.startsWith('<table class="rl-tab" data-quebra="parados"><thead><tr><th class="nome"><button type="button" data-ordem="nome">Produto</button></th>') && tp.html.includes('<th class="num qd"><button type="button" data-ordem="ultima">Última saída</button></th>'));
  /* a quebra que o relatório não tem (o parado com o registro curto, a que não existe) sai vazia — não a de outra */
  assert.deepStrictEqual([R.tabelaHtml(curto, 'parados', null, 50), R.tabelaHtml(rel, 'outra', null, 50), R.tabelaHtml(null, 'livres', null, 50), R.tabelaHtml(M({ filtro: { predio: 'A-01' } }), 'livresPredio', null, 50).total],
    [{ html: '', total: 0, mostradas: 0, linhas: [] }, { html: '', total: 0, mostradas: 0, linhas: [] }, { html: '', total: 0, mostradas: 0, linhas: [] }, 0]);
  /* a ordem: pelo título da coluna (o número pelo maior, o texto pelo A, a data pela mais nova) — o que não se sabe por último */
  const ordem = (q, coluna, sentido) => R.tabelaHtml(rel, q, { coluna, sentido }, 50).linhas.map((l) => l.sku || l.codigo || l.endereco);
  assert.deepStrictEqual([ordem('parados', 'valor', 'desc'), ordem('parados', 'valor', 'asc'), ordem('parados', 'unidades', 'desc'), ordem('parados', 'ultima', 'desc')[0], ordem('espalhados', 'menorQtd', 'desc'), ordem('cobertura', 'cobre', 'desc')[0],
    ordem('livres', 'nivel', 'desc')[0].split('-')[2], ordem('livres', 'tipo', 'asc')[0].split('-')[0] /* a estante D-22 */, ordem('livres', 'predio', 'desc')[0].split('-')[0]],
  [['GO-1', 'LX-2', 'FP-7', 'GD-9'], ['FP-7', 'LX-2', 'GO-1', 'GD-9'], ['GD-9', 'GO-1', 'LX-2', 'FP-7'], 'LX-2', ['KJ-1', 'AC-3'], 'LX-2', '06', 'D', 'N']);
  assert.deepStrictEqual([R.proximaOrdem('parados', null, 'valor'), R.proximaOrdem('parados', { coluna: 'valor', sentido: 'desc' }, 'valor'), R.proximaOrdem('parados', null, 'nome'), R.proximaOrdem('parados', null, 'ultima'), R.proximaOrdem('parados', { coluna: 'nome', sentido: 'asc' }, 'nada')],
    [{ coluna: 'valor', sentido: 'desc' }, { coluna: 'valor', sentido: 'asc' }, { coluna: 'nome', sentido: 'asc' }, { coluna: 'ultima', sentido: 'desc' }, { coluna: 'nome', sentido: 'asc' }]);
  assert.ok(R.ordensHtml('parados', null).startsWith('<option value="">o parado há mais tempo primeiro</option><option value="nome:desc">Produto — Z → A</option>') && R.ordensHtml('parados', { coluna: 'ultima', sentido: 'desc' }).includes('<option value="ultima:desc" selected>Última saída — a mais nova primeiro</option>') &&
    R.ordensHtml('espalhados', null).startsWith('<option value="">o mais espalhado primeiro</option>') && R.ordensHtml('cobertura', null).startsWith('<option value="">o que acaba antes primeiro</option>') && R.ordensHtml('livres', null).startsWith('<option value="">a ordem da planta</option>') &&
    R.ordensHtml('outra', null) === '<option value="">a ordem de sempre</option>');
  /* "onde" ordena pelo endereço da posição que aparece primeiro (a de mais peças), na ordem do galpão — é texto: começa pelo A —, e NENHUMA
     lista de ordenar repete um campo (duas colunas com o mesmo campo: a lista do celular marcaria as duas) */
  assert.deepStrictEqual([ordem('parados', 'endereco', 'asc'), ordem('parados', 'endereco', 'desc')[0], ordem('espalhados', 'endereco', 'asc'), R.proximaOrdem('parados', null, 'endereco'), R.proximaOrdem('espalhados', { coluna: 'endereco', sentido: 'asc' }, 'endereco')],
    [['GD-9', 'LX-2', 'GO-1', 'FP-7'], 'FP-7', ['KJ-1', 'AC-3'], { coluna: 'endereco', sentido: 'asc' }, { coluna: 'endereco', sentido: 'desc' }]);
  assert.ok(R.ordensHtml('parados', null).endsWith('<option value="endereco:desc">Onde — Z → A</option><option value="endereco:asc">Onde — A → Z</option>') && R.ordensHtml('espalhados', null).includes('<option value="menorQtd:desc">A menor — maior primeiro</option>'));
  for (const q of Object.keys(R.NOMES_QUEBRA)) { const v = [...R.ordensHtml(q, null).matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]); assert.ok(v.length >= 10 && new Set(v).size === v.length, q + ': a lista de ordenar não repete campo'); }
  /* o que dizer quando a quebra não tem linha */
  assert.deepStrictEqual(['parados', 'espalhados', 'cobertura', 'livres', 'livresPredio'].map((q) => R.vazioTexto(M({ filtro: { rua: 'D' } }), q)).concat([R.vazioTexto(rel, 'parados'), R.vazioTexto(null, 'parados')]),
    ['Nenhum produto com estoque está sem saída há 7 dias ou mais aqui.', 'Nenhum produto em 3 posições ou mais.', 'Nada do que está aqui saiu pela separação de 05/12 pra cá.', 'Nenhuma posição livre.', 'Nenhuma posição livre.', 'Nenhum produto com estoque está sem saída há 7 dias ou mais.', '']);
  /* A PLANILHA de cada quebra (o que não se sabe fica vazio; a data com o ano) e o nome do arquivo */
  const csv = (q, n) => R.csv(q, R.tabelaHtml(rel, q, null, 50).linhas.slice(0, n || 2));
  assert.strictEqual(csv('parados', 4), 'SKU;Produto;Empresa;Unidades;Posições;Custo parado (R$);Dias sem sair;Nunca saiu (no registro);Última saída;Contado em;Onde\r\nGO-1;Nome GO-1;GOOD;40;1;280;15;sim;;06/12/26 09:00;C-01-01-01 (40)\r\n' +
    'FP-7;Nome FP-7;Girassol;4;1;20;15;sim;;06/12/26 09:00;ZZ-99-01-01 (4)\r\nGD-9;Nome GD-9;Girassol;100;1;;15;sim;;06/12/26 09:00;A-01-02-01 (100)\r\nLX-2;Nome LX-2;Girassol;8;1;24;12;;08/12/26 09:00;06/12/26 09:00;B-03-01-01 (8)\r\n');
  assert.strictEqual(csv('espalhados'), 'SKU;Produto;Empresa;Posições;Prédios;Ruas;Unidades;A menor posição;Unidades da menor;Onde\r\nAC-3;Nome AC-3;Girassol;3;2;1;10;D-05-01-01;1;D-01-02-01 (6) | D-01-03-01 (3) | D-05-01-01 (1)\r\n' +
    'KJ-1;Nome KJ-1;Girassol;3;3;2;75;A-01-01-01;5;D-01-01-01 (50) | D-03-01-01 (20) | A-01-01-01 (5)\r\n');
  assert.strictEqual(csv('cobertura'), 'SKU;Produto;Empresa;Em estoque;Saiu na janela;Por dia;Dá pra (dias)\r\nAC-3;Nome AC-3;Girassol;10;45;2,8125;3,5\r\nKJ-1;Nome KJ-1;GOOD;9;6;0,375;24\r\n');
  assert.strictEqual(csv('livresRua'), 'Rua;Prédios;Posições;Com estoque;Livres;Peças paradas\r\nA;19;168;2;166;100\r\nB;18;149;1;148;8\r\n');
  assert.strictEqual(csv('livresPredio'), 'Prédio;Rua;Posições;Com estoque;Livres;Peças paradas\r\nA-01;A;10;2;8;100\r\nA-03;A;10;0;10;0\r\n');
  assert.strictEqual(R.csv('livresPredio', R.tabelaHtml(curto, 'livresPredio', null, 50).linhas.slice(0, 1)), 'Prédio;Rua;Posições;Com estoque;Livres;Peças paradas\r\nA-01;A;10;2;8;\r\n', 'o parado que não se sabe: vazio (não 0)');
  assert.strictEqual(csv('livres'), 'Posição;Prédio;Rua;Nível;Tipo\r\nA-01-01-02;A-01;A;1;porta-palete\r\nA-01-02-02;A-01;A;2;porta-palete\r\n');
  assert.deepStrictEqual([R.csv('outra', [{}]), R.csv('livres', null), R.csv('livres')], ['', 'Posição;Prédio;Rua;Nível;Tipo\r\n', 'Posição;Prédio;Rua;Nível;Tipo\r\n']);
  assert.deepStrictEqual([R.nomeDaPlanilha(rel, 'parados', '2026-12-20'), R.nomeDaPlanilha(M({ dias: 15, filtro: { rua: 'D' } }), 'parados', '2026-12-20T10:00'), R.nomeDaPlanilha(M({ filtro: { predio: 'A-01' } }), 'livres', '2026-12-20'), R.nomeDaPlanilha(rel, 'cobertura', ''), R.nomeDaPlanilha(null, 'outra', '2026-12-20'), R.nomeDaPlanilha(curto, 'parados', '')],
    ['parado-7-dias-2026-12-20.csv', 'parado-rua-d-15-dias-2026-12-20.csv', 'posicoes-livres-predio-a-01-2026-12-20.csv', 'cobertura.csv', 'outra-2026-12-20.csv', 'parado.csv']);
  assert.deepStrictEqual([R.NOMES_QUEBRA, R.MIN_ESPALHADO, R.JANELA, R.ACABANDO], [{ parados: 'Parado', espalhados: 'Espalhado', cobertura: 'Cobertura', livresPredio: 'Livre por prédio', livresRua: 'Livre por rua', livres: 'Posições livres' }, 3, 30, 7]);
}
/* ═══ D — (14/12, revisão do Codex — R20) a empresa cujas saídas não vieram: o produto dela fica SEM PROVA ═══
   O caso dele: "as duas"; a GOOD tem 3 un. de X a R$ 10 com 10 saídas ontem; só o histórico LONGO da GOOD falha → a tela dizia
   "parado há 9 dias, R$ 30" e o CSV "nunca saiu". Invertida a falha (só a janela), o "Acabando" zerava. */
{
  const limpo = (h) => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
  const X = prod('X', 10, [['C-03-01-01', 3]], GOOD);
  const idx = INV.indexar(PRODUTOS.concat([X]));
  const ontem = '2026-12-19T12:00:00.000Z';
  const daGood = (l) => l && l.empresa === 'good';
  const vizErro = { vizinha: { id: 'good', nome: 'GOOD', erro: 'fora do ar' } };
  const tudoSemGood = Object.assign({}, TUDO, vizErro, { saidas: TUDO.saidas.filter((l) => !daGood(l)) });
  const janelaComX = Object.assign({}, JANELA, { saidas: JANELA.saidas.concat([S('X', 'C-03-01-01', 5, 10, ontem, GOOD)]) });
  const janelaSemGood = Object.assign({}, JANELA, vizErro, { saidas: JANELA.saidas.filter((l) => !daGood(l)) });
  const tudoComX = Object.assign({}, TUDO, { saidas: TUDO.saidas.concat([S('X', 'C-03-01-01', 5, 10, ontem, GOOD)]) });

  /* 1. só o histórico LONGO da GOOD faltou */
  const a = M({}, tudoSemGood, janelaComX, idx);
  const x = a.parados.filter((r) => r.sku === 'X' || r.empresa === 'good');
  assert.deepStrictEqual(x, [], 'o produto da GOOD sem o histórico dela foi classificado como parado — é o achado do Codex (X: 10 saídas ontem)');
  assert.deepStrictEqual(a.parados.map((r) => r.sku), ['FP-7', 'GD-9', 'LX-2'], 'os da Girassol, com prova, continuam no parado');
  assert.deepStrictEqual([a.total.parados, a.total.unParadas, a.total.valorParado, a.total.semCusto, a.total.posParadas, a.total.nunca, a.total.semProva, a.total.semRitmo],
    [null, null, null, null, null, null, 3, 0], 'as somas do parado não se sabem (3 produtos da GOOD sem prova) — "indisponível", não o que deu sem eles');
  const xa = idx && a.cobertura.filter((r) => r.sku === 'X')[0];
  assert.deepStrictEqual(xa && [xa.saiu, Math.round(xa.cobre * 10) / 10, xa.semProva, xa.parado, xa.nunca, xa.ultima], [10, 4.8, true, null, null, ontem], 'a janela da GOOD veio: a cobertura do X continua, com a saída que ela mostra (e o parado dele é null, não "nunca saiu")');
  assert.strictEqual(a.total.acabando, 2, 'a janela de todo mundo veio: o "Acabando" se sabe');
  assert.deepStrictEqual([a.porPredio['C-01'].parado, a.porPredio['C-03'].parado, a.porRua.C.parado, a.porPredio['A-01'].parado, a.porRua.A.parado], [null, null, null, 100, 100],
    'o prédio (e a rua) com peça sem prova: as peças paradas dele não se sabem; os outros continuam');
  assert.deepStrictEqual([a.semSaidas, a.semJanela], [{ id: 'good', nome: 'GOOD' }, null]);
  const nA = limpo(R.numerosHtml(a));
  assert.ok(nA.startsWith('|🧊 Parados|—|faltou o histórico das saídas da GOOD (3 produtos dela sem prova)|🧩 Espalhados|') && !/Peças paradas|Custo parado/.test(nA) && /⏳ Acabando\|2\|/.test(nA), nA);
  assert.ok(!/(^|\n)[^\n]*;X;/.test(R.csv('parados', R.tabelaHtml(a, 'parados', null, 50).linhas)) && !/GOOD/.test(R.csv('parados', R.tabelaHtml(a, 'parados', null, 50).linhas)), 'a planilha do parado não leva o produto sem prova (nem "nunca saiu")');
  assert.strictEqual(R.resumoCurtoHtml(a), '<span>o galpão todo</span><span>parados: —</span><span>859 posições livres</span>'.replace('859', '858'));
  /* só a rua C (só GOOD): o parado vazio diz por quê */
  const c = M({ filtro: { rua: 'C' } }, tudoSemGood, janelaComX, idx);
  assert.deepStrictEqual([c.parados.length, R.vazioTexto(c, 'parados')], [0, 'Nenhum produto com estoque está sem saída há 7 dias ou mais aqui — fora os da GOOD, cujas saídas não vieram.']);

  /* 2. invertida: só a JANELA da GOOD faltou — o parado se sabe, a cobertura dela não (e o "Acabando" não zera: fica "—") */
  const b = M({}, tudoComX, janelaSemGood, idx);
  assert.deepStrictEqual([b.parados.map((r) => r.sku), b.total.parados, b.total.semProva, b.total.semRitmo, b.total.acabando, b.semJanela, b.semSaidas],
    [['GO-1', 'FP-7', 'GD-9', 'LX-2'], 4, 0, 3, null, { id: 'good', nome: 'GOOD' }, null], 'sem a janela da GOOD: o parado vale, o "Acabando" não se sabe');
  assert.deepStrictEqual(b.cobertura.filter((r) => r.empresa === 'good').length, 0, 'a cobertura não leva produto da GOOD sem a janela dela');
  assert.deepStrictEqual(b.cobertura.map((r) => r.sku), ['AC-3', 'KJ-1', 'LX-2'], 'a da Girassol continua');
  assert.ok(/⏳ Acabando\|—\|faltaram as saídas recentes da GOOD\|/.test(limpo(R.numerosHtml(b))), limpo(R.numerosHtml(b)));
  assert.ok(/fora os da GOOD, cujas saídas não vieram\.$/.test(R.vazioTexto(M({ filtro: { rua: 'C' } }, tudoComX, janelaSemGood, idx), 'cobertura')));

  /* 3. só a Girassol escolhida: o produto da GOOD não está no relatório — nada fica sem prova */
  const g = M({ empresa: 'girassol' }, tudoSemGood, janelaSemGood, idx);
  assert.deepStrictEqual([g.total.parados, g.total.acabando, g.total.semProva, g.total.semRitmo, g.semSaidas, g.semJanela, g.porPredio['A-01'].parado], [3, 1, 0, 0, null, null, 100]);
  /* 4. a falta sem `erro` (a vizinha leu) não tira nada */
  const ok = M({}, Object.assign({}, tudoComX, { vizinha: { id: 'good', nome: 'GOOD' } }), Object.assign({}, janelaComX, { vizinha: { id: 'good', nome: 'GOOD' } }), idx);
  assert.deepStrictEqual([ok.total.semProva, ok.total.semRitmo, ok.total.parados !== null, ok.total.acabando !== null], [0, 0, true, true]);
}
/* (nada invisível no fonte) */
assert.ok(!/[̀-ͯ﻿]/.test(require('fs').readFileSync(require.resolve('../lib/checkout/painel/relatorio-parado-galpao'), 'utf8')), 'nenhum sinal invisível no fonte da peça');

console.log('ok — 📊 o parado e o espaço (a tela em peças): de quando é o registro das saídas e o prazo que ele alcança; 🧊 o parado (com e sem saída registrada, o custo — e o sem custo contado ao lado), 🧩 o espalhado, ⏳ a cobertura no ritmo da janela, 🟩 as posições livres; a área de defeito de fora; o mesmo SKU nas duas empresas; o filtro de uma rua e de um prédio; o registro curto e o que falta → não se sabe; as teclas, o mapa (na planta e em fileiras), os números, as notas, as abas, as tabelas, a ordem e a planilha');
