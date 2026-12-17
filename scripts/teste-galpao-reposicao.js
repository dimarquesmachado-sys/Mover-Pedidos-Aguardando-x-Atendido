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

_fim = true;
console.log('ok — ⬇️ reposição da casa: quando (o mínimo, a demanda de agora — a urgente — e a casa que cobre), quanto (caixas inteiras pelas peças de cada uma, até o alvo, na urgente até a demanda + o mínimo, nunca passando da capacidade; sem o alvo, uma), de onde (menos caixas, a mais antiga), a falta da onda dita e o que fica de fora (sem medida, sem mínimo, caixa fechada na casa, sem reserva)');
