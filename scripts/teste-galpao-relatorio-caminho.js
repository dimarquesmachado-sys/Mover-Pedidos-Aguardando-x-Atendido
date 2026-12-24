'use strict';
/* 13/12 — 📊 RELATÓRIOS DO WMS · 10c: O CAMINHO DO ESTOQUISTA — as peças PURAS da tela (lib/checkout/painel/relatorio-caminho-galpao.js,
   as mesmas que o navegador roda). O dono: "caminho q o estoquista mais percorre".

   Com a planta DE VERDADE (lib/galpao-planta) e a resposta no formato do GET <prefixo>/galpao-relatorios-caminho:
     A  o percurso de uma viagem: as visitas (bipes seguidos na mesma rua), as trocas, as VOLTAS (a rua em que ela já tinha passado), os
        prédios e as ruas diferentes, o caminho em texto;
     B  montar: o total, as passagens (de → pra, com a parte de cada uma), os caminhos mais feitos, as ruas (as visitas, onde as viagens
        começam e terminam; a rua fora da planta), por pessoa (a sem nome é uma pessoa) e viagem por viagem; a ordem de cada lista
        (sempre a mesma no empate); o que não dá pra ler na resposta não entra; sem a resposta: não se sabe (null);
     C  o filtro: a pessoa (vale pra tudo, o mapa também; a que não existe no período = todas) e o lugar — uma rua ou uma passagem (vale
        pros números e pras tabelas; o mapa continua inteiro);
     D  os textos: o tempo, a hora da viagem (de Brasília), o período, o filtro, a frase do que mais se repete;
     E  a tela em texto: as teclas de quem, o MAPA DAS PASSAGENS (a matriz: a linha de onde, a coluna pra onde; o tom; o filtrado
        marcado), os números, as notas (o que faltou é dito), o total curto do pé, as quebras, a tabela e a lista de ordenar;
     F  a planilha e o nome do arquivo. */
const assert = require('assert');
const R = require('../lib/checkout/painel/relatorio-caminho-galpao');
const SAI = require('../lib/checkout/painel/relatorio-saidas-galpao');
const P = require('../lib/galpao-planta');

const ruas = P.ruas();
assert.deepStrictEqual(ruas.map((r) => r.rua).join(''), 'ABCDEFGHJKLMNMZ', 'a planta mudou: reveja as contas deste teste');
const CASA = { id: 'girassol', nome: 'Girassol' };
const GOOD = { empresa: 'good', empresa_nome: 'GOOD' };
const V = (quem, lista, inicio, fim, paradas, extra) => Object.assign({ quem, lista, inicio, fim, bipes: paradas.reduce((s, p) => s + p[1], 0), unidades: paradas.reduce((s, p) => s + p[2], 0), paradas }, extra);
const RESP = { ok: true, dias: 7, desde: '2026-12-07T03:00:00.000Z', ate: '2026-12-13T19:30:00.000Z', completo: true, lido_desde: null, pausa_min: 30, ignoradas: 0,
  viagens: [
    V('Ana', 'L1', '2026-12-13T12:00:00.000Z', '2026-12-13T12:32:00.000Z', [['A-01', 2, 3], ['A-03', 1, 1], ['B-03', 1, 4], ['A-05', 1, 1]]),   /* A → B → A: voltou pra A */
    V('Ana', 'L2', '2026-12-13T14:00:00.000Z', '2026-12-13T14:10:00.000Z', [['A-01', 1, 1], ['B-01', 1, 1]]),
    V('Beto', '', '2026-12-12T12:00:00.000Z', '2026-12-12T12:00:00.000Z', [['D-21', 1, 3]], GOOD),                                              /* sem lista, um bipe só */
    V('Beto', 'G1', '2026-12-13T15:00:00.000Z', '2026-12-13T15:20:00.000Z', [['A-01', 1, 2], ['B-01', 2, 5], ['D-03', 1, 1], ['ZZ-99', 1, 1]], GOOD),   /* a rua ZZ não está na planta */
    V('', 'L9', '2026-12-13T16:00:00.000Z', '2026-12-13T16:05:00.000Z', [['A-01', 1, 1], ['B-01', 1, 1]]),                                    /* a pessoa sem nome, no mesmo caminho da L2 */
    { quem: 'X', lista: 'L', paradas: [] }, { quem: 'Y' }, null,   /* o que não dá pra ler não entra */
  ] };

/* ═══ A — o percurso de uma viagem ═══ */
assert.deepStrictEqual(R.percurso(RESP.viagens[0].paradas), { visitas: [{ rua: 'A', bipes: 3, unidades: 4, volta: false }, { rua: 'B', bipes: 1, unidades: 4, volta: false }, { rua: 'A', bipes: 1, unidades: 1, volta: true }],
  ruas: 2, predios: 4, quais: ['A-01', 'A-03', 'B-03', 'A-05'], trocas: 2, voltas: 1, caminho: 'A → B → A' }, 'os bipes seguidos na mesma rua (A-01, A-03) são uma visita; a A de novo, depois da B, é uma VOLTA');
assert.deepStrictEqual([R.percurso([['D-21', 1, 3]]), R.percurso([]), R.percurso(null), R.percurso([null, ['', 1, 1], 'x', ['A-01', 'x', null]])],
  [{ visitas: [{ rua: 'D', bipes: 1, unidades: 3, volta: false }], ruas: 1, predios: 1, quais: ['D-21'], trocas: 0, voltas: 0, caminho: 'D' }, { visitas: [], ruas: 0, predios: 0, quais: [], trocas: 0, voltas: 0, caminho: '' },
    { visitas: [], ruas: 0, predios: 0, quais: [], trocas: 0, voltas: 0, caminho: '' }, { visitas: [{ rua: 'A', bipes: 0, unidades: 0, volta: false }], ruas: 1, predios: 1, quais: ['A-01'], trocas: 0, voltas: 0, caminho: 'A' }]);
/* A → B → A → B → C → A: três voltas (a A duas vezes, a B uma); o mesmo prédio visitado de novo conta uma vez só nos prédios */
assert.deepStrictEqual((({ ruas: r, predios, trocas, voltas, caminho }) => [r, predios, trocas, voltas, caminho])(R.percurso([['A-01', 1, 1], ['B-01', 1, 1], ['A-01', 1, 1], ['B-03', 1, 1], ['C-01', 1, 1], ['A-05', 1, 1]])), [3, 5, 5, 3, 'A → B → A → B → C → A']);

/* ═══ B — montar ═══ */
const r = R.montar(ruas, RESP, { casa: CASA });
assert.deepStrictEqual(r.total, { viagens: 5, bipes: 15, unidades: 25, trocas: 7, voltas: 1, comVolta: 1, ruas: 11, minutos: 67, semLista: 1, pessoas: 3 }, 'o total das 5 viagens (o que não dá pra ler ficou de fora)');
assert.deepStrictEqual([r.filtro, r.pessoasDoPeriodo, r.ordemRuas.join(''), r.foraDaPlanta, r.max, r.nPassagens],
  [{ quem: null, onde: null }, [{ quem: 'Ana', nome: 'Ana', viagens: 2 }, { quem: 'Beto', nome: 'Beto', viagens: 2 }, { quem: '', nome: '(sem nome)', viagens: 1 }], 'ABCDEFGHJKLMNMZZZ', ['ZZ'], 4, 7]);
assert.deepStrictEqual(r.matriz, { 'A>B': 4, 'B>A': 1, 'B>D': 1, 'D>ZZ': 1 }, 'as passagens: quem saiu de que rua pra qual');
/* (13/12) os prédios onde as viagens PARARAM — em quantas viagens cada um (o mesmo prédio duas vezes na mesma viagem conta uma) —
   o desenho acende por onde a pessoa andou, mesmo na viagem que fica numa rua só (o dono: "Pq no lucas nao tem mostrando o caminho?") */
assert.deepStrictEqual([r.noPredio, r.maxPredio], [{ 'A-01': 4, 'A-03': 1, 'B-03': 1, 'A-05': 1, 'B-01': 3, 'D-21': 1, 'D-03': 1, 'ZZ-99': 1 }, 4]);
{ const so = R.montar(ruas, { ok: true, viagens: [V('Lucas', 'L', '2026-12-13T12:00:00.000Z', '2026-12-13T12:10:00.000Z', [['A-01', 1, 1], ['A-03', 1, 1], ['A-01', 1, 1]])] }, {});
  assert.deepStrictEqual([so.matriz, so.max, so.noPredio, so.maxPredio, so.total.trocas], [{}, 0, { 'A-01': 1, 'A-03': 1 }, 1, 0], 'numa rua só: nenhuma passagem — e os prédios onde parou');
  assert.deepStrictEqual(R.montar(ruas, RESP, { quem: 'Ana', onde: { rua: 'D' } }).noPredio, { 'A-01': 2, 'A-03': 1, 'B-03': 1, 'A-05': 1, 'B-01': 1 }, 'os da pessoa escolhida (o lugar não mexe no desenho)'); }
assert.deepStrictEqual(r.passagens.map((p) => [p.chave, p.de, p.para, p.vezes, p.viagens, p.volta, Math.round(p.parte * 1000)]),
  [['A>B', 'A', 'B', 4, 4, 0, 571], ['B>A', 'B', 'A', 1, 1, 1, 143], ['B>D', 'B', 'D', 1, 1, 0, 143], ['D>ZZ', 'D', 'ZZ', 1, 1, 0, 143]], 'a mais feita primeiro; no empate, a ordem da planta (de onde, depois pra onde)');
assert.deepStrictEqual(r.caminhos.map((c) => [c.caminho, c.viagens, c.bipes, c.unidades, c.ruas, c.trocas, c.voltas, c.parte]),
  [['A → B', 2, 4, 4, 2, 1, 0, 0.4], ['A → B → A', 1, 5, 9, 2, 2, 1, 0.2], ['A → B → D → ZZ', 1, 5, 9, 4, 3, 0, 0.2], ['D', 1, 1, 3, 1, 0, 0, 0.2]], 'o caminho mais feito primeiro (no empate, o de mais bipes; depois o nome)');
assert.deepStrictEqual(r.ruas.map((x) => [x.rua, x.visitas, x.viagens, x.bipes, x.unidades, x.comeca, x.termina, x.fora]),
  [['A', 5, 4, 7, 9, 4, 1, false], ['B', 4, 4, 5, 11, 0, 2, false], ['D', 2, 2, 2, 4, 1, 1, false], ['ZZ', 1, 1, 1, 1, 0, 1, true]], 'por rua: as visitas (a A duas vezes na viagem que voltou), as viagens, onde começam e onde terminam');
assert.deepStrictEqual(r.pessoas.map((g) => [g.nome, g.quem, g.viagens, g.bipes, g.unidades, g.trocas, g.voltas, g.comVolta, g.minutos, g.ruas, g.ultima]),
  [['Ana', 'Ana', 2, 7, 11, 3, 1, 1, 42, 2, '2026-12-13T14:10:00.000Z'], ['Beto', 'Beto', 2, 6, 12, 3, 0, 0, 20, 4, '2026-12-13T15:20:00.000Z'], ['(sem nome)', '', 1, 2, 2, 1, 0, 0, 5, 2, '2026-12-13T16:05:00.000Z']], 'por pessoa (a sem nome é uma pessoa)');
assert.deepStrictEqual(r.viagens.map((v) => [v.nome, v.lista, v.caminho, v.bipes, v.unidades, v.ruas, v.predios, v.trocas, v.voltas, v.minutos, v.empresa_nome]),
  [['(sem nome)', 'L9', 'A → B', 2, 2, 2, 2, 1, 0, 5, 'Girassol'], ['Beto', 'G1', 'A → B → D → ZZ', 5, 9, 4, 4, 3, 0, 20, 'GOOD'], ['Ana', 'L2', 'A → B', 2, 2, 2, 2, 1, 0, 10, 'Girassol'], ['Ana', 'L1', 'A → B → A', 5, 9, 2, 4, 2, 1, 32, 'Girassol'],
    ['Beto', '', 'D', 1, 3, 1, 1, 0, 0, 0, 'GOOD']], 'viagem por viagem: a mais nova primeiro; a da vizinha com o nome dela, a daqui com o da casa');
assert.ok(!('_r' in r.pessoas[0]) && r.pessoas.every((g) => Object.keys(g).every((k) => k[0] !== '_')), 'nada de rascunho nas linhas');
/* sem a casa (o galpão de uma empresa só): a viagem daqui sem empresa */
assert.deepStrictEqual(R.montar(ruas, RESP, {}).viagens.map((v) => v.empresa_nome), ['', 'GOOD', '', '', 'GOOD']);
/* sem a resposta, ou sem as viagens nela: NÃO SE SABE (null) — nunca "nenhuma viagem" */
assert.deepStrictEqual([R.montar(ruas, null, {}), R.montar(ruas, {}, {}), R.montar(ruas, { viagens: 'x' }, {}), R.montar(ruas, undefined)], [null, null, null, null]);
/* nenhuma viagem de verdade: zero de verdade */
const vazio = R.montar(ruas, { viagens: [] }, {});
assert.deepStrictEqual([vazio.total, vazio.passagens, vazio.caminhos, vazio.ruas, vazio.pessoas, vazio.viagens, vazio.matriz, vazio.max, vazio.pessoasDoPeriodo, vazio.ordemRuas.length],
  [{ viagens: 0, bipes: 0, unidades: 0, trocas: 0, voltas: 0, comVolta: 0, ruas: 0, minutos: 0, semLista: 0, pessoas: 0 }, [], [], [], [], [], {}, 0, [], 14]);
/* sem a planta: as ruas das viagens, na ordem do nome */
assert.deepStrictEqual([R.montar(null, RESP, {}).ordemRuas, R.montar([], RESP, {}).foraDaPlanta, R.montar(null, RESP, {}).ruas.every((x) => x.fora)], [['A', 'B', 'D', 'ZZ'], ['A', 'B', 'D', 'ZZ'], true]);
/* a hora que não se lê: a viagem entra, sem tempo (não vira número negativo nem NaN) */
assert.deepStrictEqual(R.montar(ruas, { viagens: [V('Ana', 'L', 'x', 'y', [['A-01', 1, 1]]), V('Ana', 'L', '2026-12-13T12:10:00.000Z', '2026-12-13T12:00:00.000Z', [['A-01', 1, 1]])] }, {}).viagens.map((v) => v.minutos), [0, 0]);
/* a mesma passagem duas vezes na mesma viagem: 2 vezes, 1 viagem */
const duas = R.montar(ruas, { viagens: [V('Ana', 'L', '2026-12-13T12:00:00.000Z', '2026-12-13T12:09:00.000Z', [['A-01', 1, 1], ['B-01', 1, 1], ['A-03', 1, 1], ['B-03', 1, 1]])] }, {});
assert.deepStrictEqual(duas.passagens.map((p) => [p.chave, p.vezes, p.viagens, p.volta]), [['A>B', 2, 1, 1], ['B>A', 1, 1, 1]], 'A → B → A → B: a A → B duas vezes numa viagem só (a 2ª já de volta à B)');

/* A ORDEM de cada lista não é a da chegada: as viagens vêm aqui "de trás pra frente" (a passagem menos feita primeiro, a rua do fim da
   planta primeiro, a pessoa que menos viajou primeiro) — e cada lista sai na ordem dela */
{ const o = R.montar(ruas, { viagens: [
    V('Zeca', 'L1', '2026-12-10T12:00:00.000Z', '2026-12-10T12:05:00.000Z', [['N-01', 1, 1], ['C-01', 1, 1]]),                    /* N → C (1 vez) */
    V('Bia', 'L2', '2026-12-11T12:00:00.000Z', '2026-12-11T12:05:00.000Z', [['D-01', 1, 1], ['B-01', 1, 1]]),                     /* D → B (1 vez: empata com a N → C; a D vem antes da N na planta) */
    V('Bia', 'L3', '2026-12-12T12:00:00.000Z', '2026-12-12T12:05:00.000Z', [['A-01', 1, 1], ['B-01', 1, 1]]),                     /* A → B (2 vezes) */
    V('Ana', 'L4', '2026-12-13T12:00:00.000Z', '2026-12-13T12:05:00.000Z', [['A-01', 1, 1], ['B-01', 5, 5]]),
    V('Ana', 'L5', '2026-12-13T13:00:00.000Z', '2026-12-13T13:05:00.000Z', [['B-01', 1, 1]]),
    V('Ana', 'L6', '2026-12-13T14:00:00.000Z', '2026-12-13T14:05:00.000Z', [['B-03', 1, 1]])] }, {});
  assert.deepStrictEqual([o.passagens.map((p) => p.chave), o.ruas.map((x) => x.rua + ' ' + x.visitas + ' ' + x.bipes), o.pessoas.map((g) => g.nome + ' ' + g.viagens), o.pessoasDoPeriodo.map((g) => g.nome + ' ' + g.viagens),
    o.caminhos.map((c) => c.caminho + ' ' + c.viagens), o.viagens.map((v) => v.lista)],
  [['A>B', 'D>B', 'N>C'], ['B 5 9', 'A 2 2', 'C 1 1', 'D 1 1', 'N 1 1'], ['Ana 3', 'Bia 2', 'Zeca 1'], ['Ana 3', 'Bia 2', 'Zeca 1'], ['A → B 2', 'B 2', 'D → B 1', 'N → C 1'], ['L6', 'L5', 'L4', 'L3', 'L2', 'L1']],
  'a passagem mais feita, a rua mais visitada (no empate, a de mais bipes; depois a ordem da planta), a pessoa que mais viajou, o caminho mais feito (no empate, o de mais bipes; depois o nome), a viagem mais nova');
  /* o empate de pessoas: o nome, na ordem do alfabeto — nas teclas e na tabela */
  const e = R.montar(ruas, { viagens: [V('Zeca', 'L1', '', '', [['A-01', 1, 1]]), V('Ana', 'L2', '', '', [['A-01', 1, 1]]), V('bia', 'L3', '', '', [['A-01', 1, 1]])] }, {});
  assert.deepStrictEqual([e.pessoas.map((g) => g.nome), e.pessoasDoPeriodo.map((g) => g.nome)], [['Ana', 'bia', 'Zeca'], ['Ana', 'bia', 'Zeca']]); }

/* ═══ C — o filtro ═══ */
{ const ana = R.montar(ruas, RESP, { casa: CASA, quem: 'Ana' });
  assert.deepStrictEqual([ana.filtro, ana.total.viagens, ana.total.bipes, ana.total.pessoas, ana.matriz, ana.max, ana.viagens.map((v) => v.lista), ana.pessoasDoPeriodo.length, R.quebrasDe(ana)],
    [{ quem: 'Ana', onde: null }, 2, 7, 1, { 'A>B': 2, 'B>A': 1 }, 2, ['L2', 'L1'], 3, ['passagens', 'caminhos', 'ruas', 'viagens']], 'a pessoa: vale pra tudo — o mapa também; com ela escolhida, "por pessoa" sai');
  /* a pessoa sem nome é '' — e não é "todas" */
  const sem = R.montar(ruas, RESP, { quem: '' });
  assert.deepStrictEqual([sem.filtro.quem, sem.total.viagens, sem.viagens[0].lista, R.filtroTexto(sem.filtro)], ['', 1, 'L9', '(sem nome)']);
  /* quem não existe no período (a pessoa lembrada de outro dia), ou o que não é nome: todas */
  for (const q of ['Zé', null, undefined, 7, {}]) assert.deepStrictEqual([R.montar(ruas, RESP, { quem: q }).filtro.quem, R.montar(ruas, RESP, { quem: q }).total.viagens], [null, 5], String(q));
  /* o lugar — uma rua: as viagens que passaram nela (os números e as tabelas); o MAPA continua inteiro */
  const d = R.montar(ruas, RESP, { casa: CASA, onde: { rua: 'D' } });
  assert.deepStrictEqual([d.filtro, d.total.viagens, d.total.bipes, d.viagens.map((v) => v.lista), d.matriz, d.max, d.passagens.map((p) => p.chave), R.quebrasDe(d)],
    [{ quem: null, onde: { rua: 'D' } }, 2, 6, ['G1', ''], { 'A>B': 4, 'B>A': 1, 'B>D': 1, 'D>ZZ': 1 }, 4, ['A>B', 'B>D', 'D>ZZ'], ['passagens', 'caminhos', 'ruas', 'pessoas', 'viagens']]);
  /* o lugar — uma passagem: as viagens que a fizeram */
  const ba = R.montar(ruas, RESP, { onde: { passagem: 'B>A' } });
  assert.deepStrictEqual([ba.filtro.onde, ba.total.viagens, ba.viagens[0].lista, ba.total.voltas], [{ passagem: 'B>A' }, 1, 'L1', 1]);
  assert.deepStrictEqual([R.montar(ruas, RESP, { onde: { passagem: 'A>B' } }).total.viagens, R.montar(ruas, RESP, { onde: { passagem: 'B>C' } }).total.viagens, R.montar(ruas, RESP, { onde: { rua: 'N' } }).total.viagens], [4, 0, 0]);
  /* a pessoa E o lugar juntos; a passagem manda sobre a rua; o que não é lugar: nenhum */
  const anaB = R.montar(ruas, RESP, { quem: 'Beto', onde: { rua: 'B' } });
  assert.deepStrictEqual([anaB.total.viagens, anaB.viagens[0].lista, anaB.matriz], [1, 'G1', { 'A>B': 1, 'B>D': 1, 'D>ZZ': 1 }]);
  assert.deepStrictEqual([R.montar(ruas, RESP, { onde: { passagem: 'B>A', rua: 'D' } }).filtro.onde, R.montar(ruas, RESP, { onde: { passagem: 'B' } }).filtro.onde, R.montar(ruas, RESP, { onde: { passagem: 'A>B>C' } }).filtro.onde,
    R.montar(ruas, RESP, { onde: {} }).filtro.onde, R.montar(ruas, RESP, { onde: { passagem: 7, rua: 'D' } }).filtro.onde], [{ passagem: 'B>A' }, null, null, null, { rua: 'D' }]);
  /* dali não passou ninguém: zero (e o mapa continua) */
  const n = R.montar(ruas, RESP, { onde: { rua: 'N' } });
  assert.deepStrictEqual([n.total.viagens, n.viagens, R.quebrasDe(n), n.max], [0, [], [], 4]); }

/* ═══ D — os textos ═══ */
assert.deepStrictEqual([0, 0.4, 1, 32, 59, 60, 95, 600, -5, 'x', null].map(R.tempoTexto), ['menos de 1 min', 'menos de 1 min', '1 min', '32 min', '59 min', '1 h 00', '1 h 35', '10 h 00', 'menos de 1 min', 'menos de 1 min', 'menos de 1 min']);
assert.deepStrictEqual([R.quandoTexto(r.viagens[3]), R.quandoTexto(r.viagens[4]), R.quandoTexto({ inicio: '2026-12-14T02:50:00.000Z', fim: '2026-12-14T03:10:00.000Z' }), R.quandoTexto({ inicio: 'x', fim: 'y' }),
  R.quandoTexto({ inicio: '2026-12-13T12:00:00.000Z', fim: '' }), R.quandoTexto({ inicio: '2026-12-13T12:00:00.000Z', fim: '2026-12-13T12:32:00.000Z' }, true)],
['13/12 09:00 – 09:32', '12/12 09:00', '13/12 23:50 – 14/12 00:10', '', '13/12 09:00', '13/12/26 09:00 – 09:32'], 'a hora de Brasília; começo e fim iguais: uma hora só; o fim noutro dia: o dia dele');
assert.deepStrictEqual([R.periodoTexto(RESP), R.periodoTexto({ dias: 1, desde: '2026-12-13T03:00:00.000Z', ate: '2026-12-13T19:30:00.000Z' }), R.periodoTexto({ dias: null, desde: null, ate: '2026-12-13T19:30:00.000Z' }), R.periodoTexto({ dias: 30 }),
  R.periodoTexto({ dias: 30, desde: '2026-12-05T03:00:00.000Z', ate: '2027-01-03T12:00:00.000Z' }), R.periodoTexto(null)],
['os últimos 7 dias (07/12 a 13/12)', 'hoje (13/12)', 'desde o começo', 'os últimos 30 dias', 'os últimos 30 dias (05/12/26 a 03/01/27)', '']);
assert.deepStrictEqual([R.filtroTexto({ quem: null, onde: null }), R.filtroTexto({ quem: 'Ana', onde: null }), R.filtroTexto({ quem: null, onde: { rua: 'D' } }), R.filtroTexto({ quem: 'Ana', onde: { passagem: 'A>B' } }), R.filtroTexto({ quem: '', onde: { rua: 'D' } }), R.filtroTexto(null)],
  ['', 'Ana', 'Rua D', 'Ana · Rua A → Rua B', '(sem nome) · Rua D', '']);
assert.strictEqual(R.fraseTexto(r), 'O caminho mais feito: A → B (2 viagens)\nA passagem mais feita: Rua A → Rua B (4 vezes)\nVoltaram a uma rua em que já tinham passado: 1 de 5 viagens (20%)');
/* o caminho que não se repetiu não é "o mais feito"; sem passagem e sem volta, as linhas delas não saem; sem viagem, nada */
assert.deepStrictEqual([R.fraseTexto(R.montar(ruas, RESP, { quem: 'Ana' })), R.fraseTexto(R.montar(ruas, RESP, { onde: { rua: 'N' } })), R.fraseTexto(null), R.fraseTexto(R.montar(ruas, { viagens: [RESP.viagens[2]] }, {}))],
  ['A passagem mais feita: Rua A → Rua B (2 vezes)\nVoltaram a uma rua em que já tinham passado: 1 de 2 viagens (50%)', '', '', '']);
assert.strictEqual(R.fraseTexto(R.montar(ruas, { viagens: [RESP.viagens[1], RESP.viagens[4]] }, {})), 'O caminho mais feito: A → B (2 viagens)\nA passagem mais feita: Rua A → Rua B (2 vezes)');

/* ═══ E — a tela em texto ═══ */
assert.strictEqual(R.pessoasHtml(r), '<span class="rl-por" aria-hidden="true">quem</span><button type="button" data-pessoa="todos" aria-pressed="true">todos</button>' +
  '<button type="button" data-pessoa="p:Ana" aria-pressed="false" title="Ana: 2 viagens">Ana <small>2</small></button><button type="button" data-pessoa="p:Beto" aria-pressed="false" title="Beto: 2 viagens">Beto <small>2</small></button>' +
  '<button type="button" data-pessoa="p:" aria-pressed="false" title="(sem nome): 1 viagem">(sem nome) <small>1</small></button>');
{ const h = R.pessoasHtml(R.montar(ruas, RESP, { quem: '' }));
  assert.ok(h.includes('data-pessoa="todos" aria-pressed="false"') && h.includes('data-pessoa="p:" aria-pressed="true"') && h.includes('data-pessoa="p:Ana" aria-pressed="false"'), 'a pessoa sem nome escolhida: só ela apertada');
  assert.ok(R.pessoasHtml(R.montar(ruas, RESP, { quem: 'Beto' })).includes('data-pessoa="p:Beto" aria-pressed="true"'));
  /* uma pessoa só no período (ou nenhuma): não há o que escolher */
  assert.deepStrictEqual([R.pessoasHtml(R.montar(ruas, { viagens: [RESP.viagens[0], RESP.viagens[1]] }, {})), R.pessoasHtml(vazio), R.pessoasHtml(null)], ['', '', '']);
  /* o nome que viria como marcação vai escapado */
  assert.ok(R.pessoasHtml(R.montar(ruas, { viagens: [V('<b>"x"', 'L', '', '', [['A-01', 1, 1]]), RESP.viagens[0]] }, {})).includes('data-pessoa="p:&lt;b&gt;&quot;x&quot;" aria-pressed="false" title="&lt;b&gt;&quot;x&quot;: 1 viagem">&lt;b&gt;&quot;x&quot; <small>1</small>')); }
{ const m = R.matrizHtml(r), linhas = m.split('<div class="mz-l" role="row">');
  assert.ok(m.startsWith('<div class="mz" role="table" aria-label="Passagens de uma rua pra outra: a linha é de onde saiu, a coluna pra onde foi" style="--n:15"><div class="mz-l" role="row"><i class="mz-c" aria-hidden="true">↘</i><b role="columnheader">A</b><b role="columnheader">B</b>') && m.endsWith('</div></div>'), m.slice(0, 300));
  assert.deepStrictEqual([linhas.length, (m.match(/role="columnheader"/g) || []).length, (m.match(/class="mz-x"/g) || []).length, (m.match(/class="mz-0"/g) || []).length, (m.match(/data-onde-passagem=/g) || []).length, (m.match(/data-onde-rua=/g) || []).length],
    [17, 15, 15, 15 * 14 - 4, 4, 15], 'uma linha de títulos e uma por rua (as 14 da planta e a ZZ); a rua com ela mesma não existe; só as 4 passagens que houve são botão');
  /* a linha da A: a letra, a A com ela mesma (não existe), a A → B (4 vezes: o tom mais forte) e o resto vazio */
  assert.ok(linhas[2].startsWith('<button type="button" class="cl-letra" role="rowheader" data-onde-rua="A" aria-pressed="false" title="Rua A: as viagens que passaram nela">A</button><i class="mz-x" role="cell"></i>' +
    '<button type="button" role="cell" class="cl-p q5" data-onde-passagem="A&gt;B" aria-pressed="false" title="Rua A → Rua B: 4 vezes">4</button><i class="mz-0" role="cell"></i>'), linhas[2].slice(0, 400));
  /* a linha da B: B → A e B → D, uma vez cada (1 de 4: raiz de 0,25 = metade → o tom 3) */
  assert.ok(linhas[3].includes('<button type="button" role="cell" class="cl-p q3" data-onde-passagem="B&gt;A" aria-pressed="false" title="Rua B → Rua A: 1 vez">1</button><i class="mz-x" role="cell"></i><i class="mz-0" role="cell"></i>' +
    '<button type="button" role="cell" class="cl-p q3" data-onde-passagem="B&gt;D" aria-pressed="false" title="Rua B → Rua D: 1 vez">1</button>'), linhas[3].slice(0, 500));
  assert.strictEqual(SAI.tomDe(1, 4), 3);
  /* o filtrado fica marcado: a passagem, ou a rua */
  assert.ok(R.matrizHtml(R.montar(ruas, RESP, { onde: { passagem: 'B>D' } })).includes('data-onde-passagem="B&gt;D" aria-pressed="true"') && R.matrizHtml(R.montar(ruas, RESP, { onde: { rua: 'D' } })).includes('data-onde-rua="D" aria-pressed="true"') &&
    !R.matrizHtml(r).includes('aria-pressed="true"'));
  /* sem rua nenhuma (sem planta e sem viagem) e sem relatório: nada */
  assert.deepStrictEqual([R.matrizHtml(R.montar([], { viagens: [] }, {})), R.matrizHtml(null)], ['', '']);
  /* a planta sem ninguém: a matriz vazia das 14 ruas (o mapa existe, ninguém passou) */
  assert.deepStrictEqual([(R.matrizHtml(vazio).match(/class="mz-0"/g) || []).length, (R.matrizHtml(vazio).match(/data-onde-passagem=/g) || []).length], [14 * 13, 0]); }
assert.strictEqual(R.numerosHtml(r), '<div class="rl-n"><small>Viagens</small><b>5</b><i>3 pessoas · 1 sem lista</i></div><div class="rl-n"><small>Bipes</small><b>15</b><i>média de 3 por viagem</i></div><div class="rl-n"><small>Unidades</small><b>25</b></div>' +
  '<div class="rl-n"><small>Ruas por viagem</small><b>2,2</b></div><div class="rl-n"><small>Trocas de rua</small><b>7</b><i>média de 1,4 por viagem</i></div><div class="rl-n"><small>Voltas</small><b>1</b><i>em 1 viagem (20%)</i></div>');
assert.strictEqual(R.numerosHtml(vazio), '<div class="rl-n"><small>Viagens</small><b>0</b></div><div class="rl-n"><small>Bipes</small><b>0</b></div><div class="rl-n"><small>Unidades</small><b>0</b></div><div class="rl-n"><small>Ruas por viagem</small><b>0</b></div>' +
  '<div class="rl-n"><small>Trocas de rua</small><b>0</b></div><div class="rl-n"><small>Voltas</small><b>0</b></div>', 'nenhuma viagem: zero de verdade, sem média nenhuma');
assert.ok(R.numerosHtml(R.montar(ruas, RESP, { quem: 'Ana' })).startsWith('<div class="rl-n"><small>Viagens</small><b>2</b></div><div class="rl-n"><small>Bipes</small><b>7</b><i>média de 3,5 por viagem</i></div>') && R.numerosHtml(null) === '', 'uma pessoa só: sem o "N pessoas"');
/* as notas */
assert.strictEqual(R.notasHtml(r, RESP), '<div class="rl-nota"><b>📍 Fora da planta</b> — a rua ZZ não está mais na planta: entra no caminho mesmo assim.</div>');
{ const ruim = Object.assign({}, RESP, { vizinha: { id: 'good', nome: 'GOOD', erro: 'x' }, completo: false, lido_desde: '2026-12-10T15:00:00.000Z', ignoradas: 3 });
  assert.strictEqual(R.notasHtml(R.montar(ruas, ruim, {}), ruim), '<div class="rl-nota fora"><b>⚠️ Sem as viagens da GOOD</b> — o histórico dela não carregou: os números são só os daqui.</div>' +
    '<div class="rl-nota fora"><b>⚠️ Período incompleto</b> — o histórico é maior do que o relatório lê de uma vez: os bipes de antes de 10/12 12:00 podem estar faltando.</div>' +
    '<div class="rl-nota fora"><b>⚠️ Fora do caminho</b> — 3 linhas do histórico sem posição que se leia, sem data ou sem quantidade.</div>' +
    '<div class="rl-nota"><b>📍 Fora da planta</b> — a rua ZZ não está mais na planta: entra no caminho mesmo assim.</div>');
  const outro = { viagens: [V('Ana', 'L', '', '', [['ZZ-01', 1, 1], ['YY-01', 1, 1]])], vizinha: { id: 'good', erro: 'x' }, completo: false, lido_desde: null, ignoradas: 1 };
  assert.strictEqual(R.notasHtml(R.montar(ruas, outro, {}), outro), '<div class="rl-nota fora"><b>⚠️ Sem as viagens da outra empresa do galpão</b> — o histórico dela não carregou: os números são só os daqui.</div>' +
    '<div class="rl-nota fora"><b>⚠️ Período incompleto</b> — o histórico é maior do que o relatório lê de uma vez.</div><div class="rl-nota fora"><b>⚠️ Fora do caminho</b> — 1 linha do histórico sem posição que se leia, sem data ou sem quantidade.</div>' +
    '<div class="rl-nota"><b>📍 Fora da planta</b> — as ruas YY, ZZ não estão mais na planta: entram no caminho mesmo assim.</div>');
  assert.deepStrictEqual([R.notasHtml(vazio, { viagens: [], completo: true, ignoradas: 0, vizinha: { id: 'good', nome: 'GOOD' } }), R.notasHtml(null, RESP), R.notasHtml(r, null)], ['', '', '']); }
assert.deepStrictEqual([R.comoTexto(RESP), R.comoTexto({ pausa_min: 45 }).slice(0, 113), R.comoTexto(null).slice(0, 76), R.comoTexto({ pausa_min: 'x' }).slice(0, 76)],
  ['Uma viagem são os bipes seguidos da mesma pessoa na mesma lista (mais de 30 minutos parada, começa outra). O caminho é a ordem das ruas em que ela bipou — sem distância: o WMS não sabe de onde ela veio antes nem pra onde foi depois, e a planta não tem metro. As separações pelo WMS existem desde 05/12/2026.',
    'Uma viagem são os bipes seguidos da mesma pessoa na mesma lista (mais de 45 minutos parada, começa outra). O cami', 'Uma viagem são os bipes seguidos da mesma pessoa na mesma lista. O caminho é', 'Uma viagem são os bipes seguidos da mesma pessoa na mesma lista. O caminho é'],
  'o que é uma viagem (com a pausa que a resposta diz) e o que o relatório não sabe');
assert.deepStrictEqual([R.resumoCurtoHtml(r), R.resumoCurtoHtml(R.montar(ruas, RESP, { quem: 'Beto', onde: { rua: 'D' } })), R.resumoCurtoHtml(R.montar(ruas, RESP, { onde: { passagem: 'B>A' } })), R.resumoCurtoHtml(null)],
  ['<span>todos</span><span>5 viagens</span><span>7 trocas de rua</span>', '<span>Beto · Rua D</span><span>2 viagens</span><span>3 trocas de rua</span>', '<span>Rua B → Rua A</span><span>1 viagem</span><span>2 trocas de rua</span>', '']);
assert.ok(R.resumoCurtoHtml(R.montar(ruas, { viagens: [RESP.viagens[1]] }, {})).endsWith('<span>1 viagem</span><span>1 troca de rua</span>'));
/* as quebras */
assert.deepStrictEqual([R.quebrasDe(r), R.quebrasDe(vazio), R.quebrasDe(null), R.quebrasDe(R.montar(ruas, { viagens: [RESP.viagens[2]] }, {}))], [['passagens', 'caminhos', 'ruas', 'pessoas', 'viagens'], [], [], ['caminhos', 'ruas', 'pessoas', 'viagens']], 'sem passagem nenhuma (todo mundo numa rua só), "por passagem" sai');
assert.strictEqual(R.quebrasHtml(r, 'ruas'), '<span class="rl-por" aria-hidden="true">por</span><button type="button" role="tab" data-quebra="passagens" aria-selected="false" aria-label="Por passagem">Passagem <small>4</small></button>' +
  '<button type="button" role="tab" data-quebra="caminhos" aria-selected="false" aria-label="Por caminho">Caminho <small>4</small></button><button type="button" role="tab" data-quebra="ruas" aria-selected="true" aria-label="Por rua">Rua <small>4</small></button>' +
  '<button type="button" role="tab" data-quebra="pessoas" aria-selected="false" aria-label="Por pessoa">Pessoa <small>3</small></button><button type="button" role="tab" data-quebra="viagens" aria-selected="false" aria-label="Viagem por viagem">Viagem <small>5</small></button>');
assert.deepStrictEqual([R.quebrasHtml(vazio, 'ruas'), R.quebrasHtml(null, 'ruas')], ['', '']);
/* as tabelas */
{ let tb = R.tabelaHtml(r, 'passagens', null, 2);
  assert.deepStrictEqual([tb.total, tb.mostradas, tb.linhas.length], [4, 2, 4]);
  assert.strictEqual(tb.html, '<table class="rl-tab" data-quebra="passagens"><thead><tr><th class="nome"><button type="button" data-ordem="chave">De → pra</button></th><th class="num"><button type="button" data-ordem="vezes">Vezes</button></th>' +
    '<th class="num"><button type="button" data-ordem="parte">%</button></th><th class="num"><button type="button" data-ordem="viagens">Viagens</button></th><th class="num"><button type="button" data-ordem="volta">De volta</button></th></tr></thead><tbody>' +
    '<tr><td class="nome" data-l="De → pra">Rua A → Rua B</td><td class="num" data-l="Vezes" data-p="" data-u=" vezes">4</td><td class="num" data-l="%" data-p="" data-u=" do total">57%</td><td class="num" data-l="Viagens" data-p="" data-u=" viagens">4</td>' +
    '<td class="num sem" data-l="De volta" data-p="" data-u=" vezes de volta a uma rua já passada"></td></tr>' +
    '<tr><td class="nome" data-l="De → pra">Rua B → Rua A</td><td class="num" data-l="Vezes" data-p="" data-u=" vez">1</td><td class="num" data-l="%" data-p="" data-u=" do total">14%</td><td class="num" data-l="Viagens" data-p="" data-u=" viagem">1</td>' +
    '<td class="num" data-l="De volta" data-p="" data-u=" vez de volta a uma rua já passada">1</td></tr></tbody></table>');
  tb = R.tabelaHtml(r, 'caminhos', null, 0);
  assert.ok(tb.html.includes('<tr><td class="nome" data-l="Caminho">A → B</td><td class="num" data-l="Viagens" data-p="" data-u=" viagens">2</td><td class="num" data-l="%" data-p="" data-u=" do total">40%</td><td class="num" data-l="Ruas" data-p="" data-u=" ruas">2</td>' +
    '<td class="num" data-l="Trocas" data-p="" data-u=" troca">1</td><td class="num sem" data-l="Voltas" data-p="" data-u=" voltas"></td><td class="num" data-l="Bipes" data-p="" data-u=" bipes">4</td></tr>') &&
    tb.html.includes('<tr data-volta="1"><td class="nome" data-l="Caminho">A → B → A</td>') && tb.html.includes('data-l="Voltas" data-p="" data-u=" volta">1</td>') && (tb.html.match(/data-volta="1"/g) || []).length === 1, tb.html.slice(0, 900));
  tb = R.tabelaHtml(r, 'ruas', null, 0);
  assert.ok(tb.html.includes('<tr><td class="nome" data-l="Rua">Rua A</td><td class="num" data-l="Visitas" data-p="" data-u=" visitas">5</td><td class="num" data-l="Viagens" data-p="" data-u=" viagens">4</td><td class="num" data-l="Bipes" data-p="" data-u=" bipes">7</td>' +
    '<td class="num" data-l="Unidades" data-p="" data-u=" un.">9</td><td class="num" data-l="Começam" data-p="" data-u=" viagens começam aqui">4</td><td class="num" data-l="Terminam" data-p="" data-u=" termina aqui">1</td></tr>') &&
    tb.html.includes('<td class="nome" data-l="Rua">Rua ZZ (fora da planta)</td>') && tb.html.includes('<td class="num sem" data-l="Começam" data-p="" data-u=" viagens começam aqui"></td><td class="num" data-l="Terminam" data-p="" data-u=" terminam aqui">2</td>'), tb.html.slice(0, 900));
  tb = R.tabelaHtml(r, 'pessoas', null, 0);
  assert.ok(tb.html.includes('<tr><td class="nome" data-l="Quem">Ana</td><td class="num" data-l="Viagens" data-p="" data-u=" viagens">2</td><td class="num" data-l="Bipes" data-p="" data-u=" bipes">7</td><td class="num" data-l="Unidades" data-p="" data-u=" un.">11</td>' +
    '<td class="num" data-l="Ruas" data-p="" data-u=" ruas">2</td><td class="num" data-l="Trocas" data-p="" data-u=" trocas de rua">3</td><td class="num" data-l="Voltas" data-p="" data-u=" volta">1</td><td class="num" data-l="Em viagem" data-p="" data-u=" em viagem">42 min</td>' +
    '<td class="num qd" data-l="Última" data-p="última " data-u="">13/12 11:10</td></tr>') && tb.html.includes('<td class="nome" data-l="Quem">(sem nome)</td>'), tb.html.slice(0, 900));
  tb = R.tabelaHtml(r, 'viagens', null, 0);
  assert.ok(tb.html.includes('<tr><td class="nome qd" data-l="Quando">13/12 13:00 – 13:05</td><td class="emp" data-l="Quem">(sem nome)</td><td class="emp" data-l="Empresa">Girassol</td><td class="onde" data-l="Caminho" data-p="🚶 " data-u="">A → B</td>' +
    '<td class="num" data-l="Bipes" data-p="" data-u=" bipes">2</td><td class="num" data-l="Unidades" data-p="" data-u=" un.">2</td><td class="num" data-l="Trocas" data-p="" data-u=" troca">1</td><td class="num sem" data-l="Voltas" data-p="" data-u=" voltas"></td>' +
    '<td class="num" data-l="Tempo" data-p="" data-u="">5 min</td></tr>') && tb.html.includes('<tr data-volta="1"><td class="nome qd" data-l="Quando">13/12 09:00 – 09:32</td><td class="emp" data-l="Quem">Ana</td>') &&
    tb.html.includes('<td class="nome qd" data-l="Quando">12/12 09:00</td><td class="emp" data-l="Quem">Beto</td><td class="emp" data-l="Empresa">GOOD</td>') && tb.html.includes('data-u="">menos de 1 min</td>'), tb.html.slice(0, 1200));
  /* a ordem pedida: pelas vezes ao contrário; pelo nome da pessoa; a viagem mais antiga primeiro */
  assert.deepStrictEqual([R.tabelaHtml(r, 'passagens', { coluna: 'vezes', sentido: 'asc' }, 0).linhas.map((p) => p.vezes), R.tabelaHtml(r, 'pessoas', { coluna: 'nome', sentido: 'desc' }, 0).linhas.map((g) => g.nome),
    R.tabelaHtml(r, 'viagens', { coluna: 'inicio', sentido: 'asc' }, 0).linhas.map((v) => v.lista), R.tabelaHtml(r, 'caminhos', { coluna: 'caminho', sentido: 'asc' }, 0).linhas.map((c) => c.caminho),
    R.tabelaHtml(r, 'passagens', { coluna: 'chave', sentido: 'desc' }, 0).linhas.map((p) => p.chave)],
  [[1, 1, 1, 4], ['Beto', 'Ana', '(sem nome)'], ['', 'L1', 'L2', 'G1', 'L9'], ['A → B', 'A → B → A', 'A → B → D → ZZ', 'D'], ['D>ZZ', 'B>D', 'B>A', 'A>B']]);
  assert.ok(R.tabelaHtml(r, 'viagens', { coluna: 'bipes', sentido: 'desc' }, 0).html.includes('<th class="num" aria-sort="descending"><button type="button" data-ordem="bipes">Bipes<i aria-hidden="true">▼</i></button></th>'));
  assert.deepStrictEqual([R.tabelaHtml(r, 'nao-existe', null, 0), R.tabelaHtml(null, 'ruas', null, 0).html, R.tabelaHtml(vazio, 'viagens', null, 0).html],
    [{ html: '', total: 0, mostradas: 0, linhas: [] }, '<div class="msg">Nada aqui.</div>', '<div class="msg">Nada aqui.</div>']);
  /* a lista de ordenar (a tela estreita) e o toque no título da coluna */
  assert.ok(R.ordensHtml('viagens', null).startsWith('<option value="">a mais nova primeiro</option><option value="inicio:desc">Quando — a mais nova primeiro</option><option value="inicio:asc">Quando — a mais antiga primeiro</option><option value="nome:desc">Quem — Z → A</option>') &&
    R.ordensHtml('pessoas', null).endsWith('<option value="ultima:desc">Última — a mais nova primeiro</option><option value="ultima:asc">Última — a mais antiga primeiro</option>') && R.ordensHtml('passagens', { coluna: 'vezes', sentido: 'asc' }).includes('<option value="">o que mais se repete primeiro</option>') &&
    R.ordensHtml('passagens', { coluna: 'vezes', sentido: 'asc' }).includes('<option value="vezes:asc" selected>Vezes — menor primeiro</option>') && R.ordensHtml('nao-existe', null) === '<option value="">o que mais se repete primeiro</option>');
  assert.deepStrictEqual([R.proximaOrdem('viagens', null, 'bipes'), R.proximaOrdem('viagens', { coluna: 'bipes', sentido: 'desc' }, 'bipes'), R.proximaOrdem('pessoas', null, 'nome'), R.proximaOrdem('viagens', null, 'nao-existe'), R.proximaOrdem('nao-existe', null, 'bipes')],
    [{ coluna: 'bipes', sentido: 'desc' }, { coluna: 'bipes', sentido: 'asc' }, { coluna: 'nome', sentido: 'asc' }, null, null]);
  /* a coluna de DATA começa pela mais nova (mesmo sendo a 1ª coluna, que nas outras tabelas é texto e começa pelo A) */
  assert.deepStrictEqual([R.proximaOrdem('viagens', null, 'inicio'), R.proximaOrdem('viagens', { coluna: 'inicio', sentido: 'desc' }, 'inicio'), R.proximaOrdem('pessoas', null, 'ultima'), R.proximaOrdem('passagens', null, 'chave')],
    [{ coluna: 'inicio', sentido: 'desc' }, { coluna: 'inicio', sentido: 'asc' }, { coluna: 'ultima', sentido: 'desc' }, { coluna: 'chave', sentido: 'asc' }]); }

/* ═══ F — a planilha ═══ */
assert.strictEqual(R.csv('passagens', r.passagens.slice(0, 2)), 'Da rua;Pra rua;Vezes;% das passagens;Viagens;De volta a uma rua já passada\r\nA;B;4;57,14;4;0\r\nB;A;1;14,29;1;1\r\n');
assert.strictEqual(R.csv('caminhos', r.caminhos.slice(0, 2)), 'Caminho;Viagens;% das viagens;Ruas;Trocas de rua;Voltas;Bipes;Unidades\r\nA → B;2;40;2;1;0;4;4\r\nA → B → A;1;20;2;2;1;5;9\r\n');
assert.strictEqual(R.csv('ruas', r.ruas.slice(0, 1)), 'Rua;Visitas;Viagens;Bipes;Unidades;Viagens que começam aqui;Viagens que terminam aqui\r\nA;5;4;7;9;4;1\r\n');
assert.strictEqual(R.csv('pessoas', r.pessoas.slice(2)), 'Quem;Viagens;Bipes;Unidades;Ruas;Trocas de rua;Voltas;Viagens com volta;Minutos em viagem;Última\r\n(sem nome);1;2;2;2;1;0;0;5;13/12 13:05\r\n');
assert.strictEqual(R.csv('viagens', r.viagens.slice(1, 2).concat(r.viagens.slice(4))), 'Começo;Fim;Quem;Empresa;Lista;Caminho;Ruas;Prédios;Bipes;Unidades;Trocas de rua;Voltas;Minutos\r\n' +
  '13/12 12:00;13/12 12:20;Beto;GOOD;G1;A → B → D → ZZ;4;4;5;9;3;0;20\r\n12/12 09:00;12/12 09:00;Beto;GOOD;;D;1;1;1;3;0;0;0\r\n');
assert.deepStrictEqual([R.csv('nao-existe', r.ruas), R.csv('ruas', null)], ['', 'Rua;Visitas;Viagens;Bipes;Unidades;Viagens que começam aqui;Viagens que terminam aqui\r\n']);
/* o nome que viraria fórmula e o que tem `;` */
assert.ok(R.csv('pessoas', R.montar(ruas, { viagens: [V('=CMD()', 'L', '', '', [['A-01', 1, 1]]), V('a;b', 'L', '', '', [['A-01', 1, 1]])] }, {}).pessoas).includes('\r\n\'=CMD();1;1;1;1;0;0;0;0;\r\n"a;b";1;1;1;1;0;0;0;0;\r\n'));
assert.deepStrictEqual([R.nomeDaPlanilha(RESP, R.montar(ruas, RESP, { quem: 'Ana', onde: { rua: 'D' } }), 'passagens', '2026-12-13'), R.nomeDaPlanilha({ dias: 1 }, r, 'viagens', '2026-12-13T10:00'), R.nomeDaPlanilha({ dias: null }, R.montar(ruas, RESP, { onde: { passagem: 'A>B' } }), 'pessoas', ''),
  R.nomeDaPlanilha(null, null, 'outra', '2026-12-13')], ['caminho-7-dias-ana-rua-d-por-passagem-2026-12-13.csv', 'caminho-hoje-viagem-por-viagem-2026-12-13.csv', 'caminho-tudo-rua-a-rua-b-por-pessoa.csv', 'caminho-tudo-outra-2026-12-13.csv']);
/* (nada invisível no fonte) */
assert.ok(!/[̀-ͯ﻿]/.test(require('fs').readFileSync(require.resolve('../lib/checkout/painel/relatorio-caminho-galpao'), 'utf8')), 'nenhum sinal invisível no fonte da peça');

console.log('ok — 📊 o caminho do estoquista (a tela em peças): o percurso de cada viagem (as visitas, as trocas, as voltas), o total, as passagens, os caminhos mais feitos, por rua, por pessoa e viagem por viagem; o filtro da pessoa e do lugar; sem a resposta, não se sabe; o mapa das passagens, os números, a frase do que mais se repete, as notas do que faltou, a tabela, a ordem e a planilha');
