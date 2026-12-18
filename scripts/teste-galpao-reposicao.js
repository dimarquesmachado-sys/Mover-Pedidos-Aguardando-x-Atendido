'use strict';
/* 17/12 — ⬇️ A REPOSIÇÃO DA CASA (passo 8b1a do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pela peça de produção (lib/galpao-reposicao),
   cenário a cenário, como o aceite do Codex pede: QUANDO nasce (abaixo do mínimo; a demanda de agora maior que a casa — a urgente; a
   casa que cobre não pede nada), QUANTO (caixas inteiras, pelas peças de CADA caixa; até o alvo; na urgente até a demanda + o mínimo —
   o caso 80/100/20/300/150 → 170; nunca passando da capacidade, pulando a caixa que não cabe), DE ONDE (a posição com menos caixas,
   depois a mais antiga), a FALTA DA ONDA dita (os casos 80/150/90 e 250/300/280 com caixas de 100, que vão em etapas pela
   separação) e o que fica de fora, dito (sem a medida, sem o mínimo, a casa de caixa fechada, sem reserva). */
const assert = require('assert');
const R = require('../lib/galpao-reposicao');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

const caixas = (n, pecas, lpn) => Array.from({ length: n }, (x, i) => ({ lpn: lpn ? lpn + (i + 1) : null, pecas }));
const casa = (extra) => Object.assign({ codigo: 'A-01-01-01', tem: 80, minimo: 20, alvo: 100, maximo: 300 }, extra || {});
const RES = [{ posicao: 'B-05-03-01', desde: '2026-12-01T10:00:00.000Z', caixas: caixas(3, 100, 'CXM-B') }];
const rep = (o) => R.repor(Object.assign({ casa: casa(), demanda: 0, reserva: RES }, o));
const so = (r) => ({ motivo: r.motivo, urgente: r.urgente, abaixo: r.abaixo, nivel: r.nivel, descer: r.descer.map((x) => x.posicao + ':' + (x.lpn || '—') + ':' + x.pecas), fica: r.fica, falta_onda: r.falta_onda });

/* ═══ 1. QUANDO: a casa que cobre (acima do mínimo, a demanda dentro) não pede nada ═══ */
{ let r = rep({});
  assert.deepStrictEqual([so(r), r.avisos], [{ motivo: 'ok', urgente: false, abaixo: false, nivel: null, descer: [], fica: 80, falta_onda: 0 }, []], 'cobre: nada');
  r = rep({ demanda: 80 });
  assert.strictEqual(r.motivo, 'ok', 'a demanda igual ao que tem: cobre (não é urgente)');
  /* abaixo do mínimo: repõe até o ALVO, em caixas inteiras (a última pode passar do alvo — a caixa não se divide) */
  r = rep({ casa: casa({ tem: 15 }) });
  assert.deepStrictEqual(so(r), { motivo: 'repor', urgente: false, abaixo: true, nivel: 100, descer: ['B-05-03-01:CXM-B1:100'], fica: 115, falta_onda: 0 });
  r = rep({ casa: casa({ tem: 15, alvo: 300, maximo: 400 }) });
  assert.deepStrictEqual(so(r).descer, ['B-05-03-01:CXM-B1:100', 'B-05-03-01:CXM-B2:100', 'B-05-03-01:CXM-B3:100'], 'até o alvo de 300: 115, 215, 315');
  r = rep({ casa: casa({ tem: 15, alvo: 300, maximo: 300 }) });
  assert.deepStrictEqual([so(r).descer.length, r.fica], [2, 215], 'a 3ª passaria da capacidade (315 > 300): fica em 2');
  /* sem a fila (demanda null): só o mínimo vale, e é dito */
  r = R.repor({ casa: casa({ tem: 15 }), reserva: RES });
  assert.deepStrictEqual([r.motivo, r.urgente, r.avisos], ['repor', false, ['sem a fila do checkout: a urgência não se sabe (só o mínimo vale)']]);
  r = R.repor({ casa: casa(), reserva: RES });
  assert.deepStrictEqual([r.motivo, r.avisos.length], ['ok', 1], 'sem a fila e acima do mínimo: nada (dito)');
  r = R.repor({ casa: casa(), demanda: -3, reserva: RES });
  assert.deepStrictEqual([r.motivo, r.avisos], ['ok', ['a demanda da fila veio estranha: a urgência não se sabe']]); }

/* ═══ 2. A URGENTE: a demanda de agora passa do que a casa tem — até a demanda + o mínimo (o exemplo do Codex) ═══ */
{ let r = rep({ demanda: 150 });
  assert.deepStrictEqual([so(r), r.avisos], [{ motivo: 'repor', urgente: true, abaixo: false, nivel: 170, descer: ['B-05-03-01:CXM-B1:100'], fica: 180, falta_onda: 0 }, []], '80 na casa, alvo 100, mínimo 20, capacidade 300, demanda 150 → até 170 (não até 100)');
  /* a demanda passa da capacidade: as caixas que cabem descem, e o resto da onda sai da reserva — dito */
  r = rep({ casa: casa({ tem: 50 }), demanda: 500, reserva: [{ posicao: 'B-05-03-01', caixas: caixas(5, 100, 'CXM-B') }] });
  assert.deepStrictEqual([so(r), r.avisos], [{ motivo: 'repor', urgente: true, abaixo: false, nivel: 520, descer: ['B-05-03-01:CXM-B1:100', 'B-05-03-01:CXM-B2:100'], fica: 250, falta_onda: 250 },
    ['a casa não comporta a onda: 250 peças saem direto da reserva']], 'cabem 2 (250 ≤ 300); 250 peças saem da reserva');
  /* a falta MENOR que uma caixa vai em etapas pela separação: aqui, nada desce e a falta é dita (os casos do Codex) */
  r = rep({ casa: casa({ tem: 80, maximo: 150 }), demanda: 90, reserva: [{ posicao: 'B-05-03-01', caixas: caixas(3, 100) }] });
  assert.deepStrictEqual([so(r), r.avisos], [{ motivo: 'nao_cabe', urgente: true, abaixo: false, nivel: 110, descer: [], fica: 80, falta_onda: 10 },
    ['a casa não comporta a onda: 10 peças saem direto da reserva', 'nenhuma caixa inteira cabe na casa agora']], '80/150/90: a caixa de 100 não cabe (180 > 150) — a onda abre uma na separação');
  r = rep({ casa: casa({ tem: 250, minimo: 100, alvo: 200, maximo: 300 }), demanda: 280, reserva: [{ posicao: 'B-05-03-01', caixas: caixas(3, 100) }] });
  assert.deepStrictEqual(so(r), { motivo: 'nao_cabe', urgente: true, abaixo: false, nivel: 380, descer: [], fica: 250, falta_onda: 30 }, '250/300/280: 30 da reserva, em etapas');
  /* a urgente sem caixa na reserva */
  r = rep({ demanda: 150, reserva: [] });
  assert.deepStrictEqual([so(r).motivo, r.falta_onda, r.avisos], ['sem_reserva', 70, ['a casa não comporta a onda: 70 peças saem direto da reserva', 'nenhuma caixa do produto na reserva']]);
  r = rep({ demanda: 1 + 80 });
  assert.deepStrictEqual([r.urgente, r.nivel, r.falta_onda], [true, 101, 0], 'uma peça a mais que a casa: urgente'); }

/* ═══ 3. QUANTO: as peças de CADA caixa (o registro dela), a que não cabe é pulada; sem o alvo, uma caixa só ═══ */
{ const mist = [{ posicao: 'B-05-03-01', caixas: [{ lpn: 'CXM-9', pecas: 250 }, { lpn: 'CXM-8', pecas: 60 }, { lpn: 'CXM-7', pecas: 0 }, { lpn: 'CXM-6', pecas: null }, { lpn: 'CXM-5', pecas: 60 }] }];
  let r = rep({ casa: casa({ tem: 10, maximo: 200 }), reserva: mist });
  assert.deepStrictEqual(so(r).descer, ['B-05-03-01:CXM-8:60', 'B-05-03-01:CXM-5:60'], 'a de 250 não cabe (260 > 200): as de 60 (10 → 70 → 130 ≥ 100); a de peças desconhecidas não desce');
  r = rep({ casa: casa({ tem: 15, alvo: null }) });
  assert.deepStrictEqual([so(r).descer, r.nivel, r.avisos], [['B-05-03-01:CXM-B1:100'], null, ['sem o alvo da casa (sem o volume da peça): desce uma caixa só']]);
  r = rep({ casa: casa({ tem: 15, alvo: null, maximo: 110 }), reserva: mist });
  assert.deepStrictEqual(so(r).descer, ['B-05-03-01:CXM-8:60'], 'sem o alvo: UMA, a que couber');
  r = rep({ casa: casa({ tem: 15, alvo: 10 }) });
  assert.deepStrictEqual([so(r).descer.length, r.avisos], [1, ['o alvo da casa não passa do que ela tem: desce uma caixa só']], 'o alvo abaixo do que tem (a 6f não deixa): uma caixa');
  /* a caixa sem código (contada antes da etiqueta): desce pelas peças por caixa, sem o lpn */
  r = rep({ casa: casa({ tem: 15 }), reserva: [{ posicao: 'C-02-04-01', caixas: caixas(2, 100) }] });
  assert.deepStrictEqual(r.descer, [{ posicao: 'C-02-04-01', lpn: null, pecas: 100 }]); }

/* ═══ 4. DE ONDE: a posição com MENOS caixas primeiro; empatando, a mais antiga (a sem data por último); a casa nunca é reserva ═══ */
{ const res = [
    { posicao: 'B-05-03-01', desde: '2026-12-01T10:00:00.000Z', caixas: caixas(3, 100, 'CXM-B') },
    { posicao: 'C-02-04-01', desde: '2026-12-10T10:00:00.000Z', caixas: caixas(1, 100, 'CXM-C') },
    { posicao: 'D-01-03-01', caixas: caixas(1, 100, 'CXM-D') },
    { posicao: 'E-01-03-01', desde: '2026-11-20T10:00:00.000Z', caixas: caixas(1, 100, 'CXM-E') },
    { posicao: 'A-01-01-01', caixas: caixas(9, 100, 'CXM-A') },
    { posicao: 'F-01-03-01', caixas: [] }, null, { caixas: caixas(1, 100) }];
  assert.deepStrictEqual(R.ordenarReserva(res, 'A-01-01-01').map((p) => p.posicao), ['E-01-03-01', 'C-02-04-01', 'D-01-03-01', 'B-05-03-01'], 'menos caixas; a mais antiga; a sem data por último; a casa e as vazias fora');
  const r = rep({ casa: casa({ tem: 15, alvo: 400, maximo: 500 }), reserva: res });
  assert.deepStrictEqual(so(r).descer, ['E-01-03-01:CXM-E1:100', 'C-02-04-01:CXM-C1:100', 'D-01-03-01:CXM-D1:100', 'B-05-03-01:CXM-B1:100'], 'esvazia as posições de uma caixa primeiro');
  assert.deepStrictEqual(R.ordenarReserva(null, 'X'), []); }

/* ═══ 5. O que fica de fora, dito: sem a contagem, sem o mínimo, sem a medida da casa, a casa de caixa fechada (D11), sem a casa ═══ */
{ let r = rep({ casa: casa({ tem: null }) });
  assert.deepStrictEqual([r.motivo, r.avisos], ['sem_conta', ['sem a contagem da casa']]);
  r = rep({ casa: casa({ minimo: null }) });
  assert.deepStrictEqual([r.motivo, r.avisos], ['sem_conta', ['sem o mínimo da casa (sem o giro): não se sabe se precisa repor']]);
  r = rep({ casa: casa({ minimo: null }), demanda: 150 });
  assert.deepStrictEqual([r.motivo, r.urgente, r.nivel, so(r).descer.length], ['repor', true, 150, 1], 'sem o mínimo, a urgente ainda repõe (até a demanda)');
  r = rep({ casa: casa({ tem: 15, maximo: null }), demanda: 40 });
  assert.deepStrictEqual([r.motivo, r.urgente, r.descer, r.falta_onda, r.avisos], ['sem_conta', true, [], 25, ['sem a medida da casa: não se sabe quantas caixas cabem — confira']], 'sem a medida: nenhuma caixa proposta (poderia não caber)');
  r = rep({ casa: casa({ tem: 15, master: true }), demanda: 40 });
  assert.deepStrictEqual([r.motivo, r.descer, r.falta_onda], ['casa_com_caixa', [], 25]);
  r = rep({ casa: casa({ tem: 15, master: true }) });
  assert.deepStrictEqual(r.avisos, ['a casa tem caixa fechada do produto: a reposição abre a caixa na casa — fica pra casa de caixas fechadas (D11)']);
  r = rep({ casa: casa({ tem: 15, pequena_demais: true }) });
  assert.deepStrictEqual([r.motivo, r.avisos], ['repor', ['a casa é pequena demais pro produto (6f): pode não caber caixa inteira']]);
  r = rep({ casa: casa({ codigo: '' }) });
  assert.deepStrictEqual([r.motivo, r.casa, r.avisos], ['sem_conta', null, ['sem a casa']]);
  r = R.repor(null);
  assert.deepStrictEqual([r.motivo, r.descer], ['sem_conta', []]);
  /* abaixo do mínimo, sem caixa que caiba: dito */
  r = rep({ casa: casa({ tem: 15, maximo: 100 }) });
  assert.deepStrictEqual([r.motivo, r.avisos], ['nao_cabe', ['nenhuma caixa inteira cabe na casa agora']]);
  /* a resposta não muda o que entrou (é pura) */
  const entrada = { casa: casa({ tem: 15 }), demanda: 0, reserva: [{ posicao: 'B-05-03-01', caixas: caixas(2, 100, 'CXM-B') }] };
  const antes = JSON.stringify(entrada);
  R.repor(entrada);
  assert.strictEqual(JSON.stringify(entrada), antes); }

/* ═══ 6. (8b1b) AS REPOSIÇÕES DE UMA EMPRESA: as casas dela (a da outra empresa fica fora), o que tem em cada uma pela contagem, a
   demanda da fila (fora do mapa: 0; o mapa null: não se sabe), a reserva pelo LIVRE (a caixa com código pelas peças dela; a master sem
   código pelas caixas inteiras do livre; a peça solta noutra posição não é reserva); a cor (D20): 🔴 a urgente com caixa, 🟡 a normal,
   sem cor a que não tem caixa pra descer; a ordem ═══ */
{ /* caixasDoLivre */
  assert.deepStrictEqual(R.caixasDoLivre({ endereco: 'B', livre: 160, master: true, pc: null, cx: [{ codigo: 'CXM-1', pecas: 100 }, { codigo: 'CXM-2', pecas: 60 }, { codigo: '', pecas: 9 }] }),
    [{ lpn: 'CXM-1', pecas: 100 }, { lpn: 'CXM-2', pecas: 60 }], 'as com código, pelas peças de cada uma');
  assert.deepStrictEqual(R.caixasDoLivre({ endereco: 'B', livre: 25, master: true, pc: 10 }), [{ lpn: null, pecas: 10 }, { lpn: null, pecas: 10 }], 'a sem código: as caixas inteiras do livre (25 → 2 de 10)');
  assert.deepStrictEqual([R.caixasDoLivre({ endereco: 'B', livre: 40, master: false, pc: null }), R.caixasDoLivre({ endereco: 'B', livre: 40, master: false, pc: 10 }), R.caixasDoLivre({ livre: 40, master: true, pc: 0 }), R.caixasDoLivre(null)],
    [[], [], [], []], 'a peça solta (e o que não é caixa) não é reserva');
  const casaDe = (sku, codigo, extra) => Object.assign({ empresa: 'gira', sku, nome: 'Produto ' + sku, img: null, classe: 'A', codigo, minimo: 20, alvo: 100, maximo: 300, caixa: 100 }, extra || {});
  const casas = [casaDe('LUM', 'A-01-01-01'), casaDe('CUP', 'A-01-01-02'), casaDe('DISCO', 'A-01-01-03'), casaDe('TAMPA', 'A-01-01-04'), casaDe('FITA', 'A-01-01-05', { maximo: null }), casaDe('LUM', 'G-09-01-01', { empresa: 'good' }),
    casaDe('MASTER', 'A-01-01-06'), null, { empresa: 'gira', sku: '', codigo: 'X' }];
  const itens = { 'A-01-01-01': [{ sku: 'LUM', qtd: 15, master: false }, { sku: 'OUTRO', qtd: 500 }], 'A-01-01-02': [{ sku: 'CUP', qtd: 80, master: false }], 'A-01-01-03': [{ sku: 'DISCO', qtd: 10 }],
    'A-01-01-04': [{ sku: 'TAMPA', qtd: 10, master: false }], 'A-01-01-05': [{ sku: 'FITA', qtd: 5 }], 'A-01-01-06': [{ sku: 'MASTER', qtd: 5, lpn: true }] };
  const livres = { LUM: [{ endereco: 'B-05-03-01', livre: 200, master: true, pc: null, cx: [{ codigo: 'CXM-1', pecas: 100 }, { codigo: 'CXM-2', pecas: 100 }], contado_em: '2026-12-01T10:00:00.000Z' },
      { endereco: 'A-01-01-01', livre: 15, master: false, pc: null, contado_em: null }],
    CUP: [{ endereco: 'B-05-04-01', livre: 300, master: true, pc: 100, contado_em: '2026-12-02T10:00:00.000Z' }],
    DISCO: [{ endereco: 'C-02-01-01', livre: 50, master: false, pc: null }], TAMPA: [], FITA: [{ endereco: 'B-05-05-01', livre: 100, master: true, pc: 100 }],
    MASTER: [{ endereco: 'B-05-06-01', livre: 100, master: true, pc: 100 }] };
  const demanda = { CUP: 150, TAMPA: 20, FITA: 40, MASTER: 10 };
  const r = R.daEmpresa({ empresa: 'gira', casas, itens, demanda, livres });
  const v = r.reposicoes.map((x) => [x.sku, x.prioridade, x.motivo, x.tem, x.descer.map((d) => d.posicao + ':' + (d.lpn || '—') + ':' + d.pecas), x.falta_onda]);
  /* a ordem: 🔴, 🟡, depois as sem cor — a maior falta da onda primeiro (FITA 35, TAMPA 10, MASTER 5, DISCO 0) */
  assert.deepStrictEqual(v, [
    ['CUP', 'vermelha', 'repor', 80, ['B-05-04-01:—:100'], 0],
    ['LUM', 'amarela', 'repor', 15, ['B-05-03-01:CXM-1:100'], 0],
    ['FITA', null, 'sem_conta', 5, [], 35],
    ['TAMPA', null, 'sem_reserva', 10, [], 10],
    ['MASTER', null, 'casa_com_caixa', 5, [], 5],
    ['DISCO', null, 'sem_reserva', 10, [], 0]], JSON.stringify(v));
  /* empatando na falta, a menor casa primeiro */
  const emp = R.daEmpresa({ empresa: 'gira', casas: [casaDe('A1', 'A-02-01-01'), casaDe('A2', 'A-02-01-02')], itens: { 'A-02-01-01': [{ sku: 'A1', qtd: 12 }], 'A-02-01-02': [{ sku: 'A2', qtd: 3 }] }, demanda: {}, livres: {} });
  assert.deepStrictEqual(emp.reposicoes.map((x) => x.sku), ['A2', 'A1'], 'a que esvazia antes');
  assert.deepStrictEqual(v.find((x) => x[0] === 'CUP'), ['CUP', 'vermelha', 'repor', 80, ['B-05-04-01:—:100'], 0], 'a urgente: 80 na casa, 150 na fila → até 170 (uma caixa de 100 sem código)');
  assert.deepStrictEqual(v.find((x) => x[0] === 'LUM'), ['LUM', 'amarela', 'repor', 15, ['B-05-03-01:CXM-1:100'], 0], 'a normal: abaixo do mínimo, fora da fila (0); a casa (e o outro produto nela) não conta');
  assert.deepStrictEqual(r.reposicoes.find((x) => x.sku === 'LUM').avisos, [], 'fora do mapa da fila lida: 0 (não "não se sabe")');
  assert.deepStrictEqual([v.find((x) => x[0] === 'DISCO').slice(0, 3), v.find((x) => x[0] === 'TAMPA').slice(1, 3), v.find((x) => x[0] === 'MASTER').slice(1, 3)],
    [['DISCO', null, 'sem_reserva'], [null, 'sem_reserva'], [null, 'casa_com_caixa']], 'a peça solta noutra posição não é reserva; a caixa com código na casa é casa de caixa fechada');
  assert.strictEqual(r.cobertas, 0);
  const comCobertas = R.daEmpresa({ empresa: 'gira', casas, itens: Object.assign({}, itens, { 'A-01-01-03': [{ sku: 'DISCO', qtd: 90 }] }), demanda, livres });
  assert.deepStrictEqual([comCobertas.cobertas, comCobertas.reposicoes.some((x) => x.sku === 'DISCO')], [1, false], 'a casa que cobre só conta');
  assert.ok(r.reposicoes.every((x) => x.casa !== 'G-09-01-01'), 'a casa da outra empresa fica fora');
  assert.deepStrictEqual([r.reposicoes[0].nome, r.reposicoes[0].classe, r.reposicoes[0].nivel], ['Produto CUP', 'A', 170]);
  /* a fila que não leu (null): ninguém é urgente, e é dito em cada uma */
  const sem = R.daEmpresa({ empresa: 'gira', casas, itens, demanda: null, livres });
  assert.deepStrictEqual([sem.reposicoes.filter((x) => x.prioridade === 'vermelha').length, sem.reposicoes.find((x) => x.sku === 'LUM').avisos], [0, ['sem a fila do checkout: a urgência não se sabe (só o mínimo vale)']]);
  assert.strictEqual(sem.cobertas, 1, 'a CUP (80, acima do mínimo) sem a fila: coberta');
  /* a casa que cobre conta, não aparece; nada passado: nada */
  const cob = R.daEmpresa({ empresa: 'gira', casas: [casaDe('CUP', 'A-01-01-02')], itens, demanda: {}, livres });
  assert.deepStrictEqual([cob.reposicoes, cob.cobertas], [[], 1]);
  assert.deepStrictEqual(R.daEmpresa(null), { reposicoes: [], cobertas: 0 });
  /* a demanda estranha (não inteira) vai pra conta, que a diz */
  const est = R.daEmpresa({ empresa: 'gira', casas: [casaDe('CUP', 'A-01-01-02')], itens, demanda: { CUP: 'x' }, livres });
  assert.deepStrictEqual([est.reposicoes, est.cobertas], [[], 1], 'a CUP acima do mínimo, a demanda estranha não vira urgência'); }

_fim = true;
console.log('ok — ⬇️ reposição da casa: quando (o mínimo, a demanda de agora — a urgente — e a casa que cobre), quanto (caixas inteiras pelas peças de cada uma, até o alvo, na urgente até a demanda + o mínimo, nunca passando da capacidade; sem o alvo, uma), de onde (menos caixas, a mais antiga), a falta da onda dita e o que fica de fora (sem medida, sem mínimo, caixa fechada na casa, sem reserva)');
