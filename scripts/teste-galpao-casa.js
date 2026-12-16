'use strict';
/* 16/12 — 🏠 O TAMANHO DA CASA DE CADA PRODUTO (passo 6f1 do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pela peça de produção (lib/galpao-casa):
   a fatia de cada produto pela raiz quadrada do fluxo (só A e B; o critério do Codex: 4× o fluxo = 2× o espaço), o alvo em caixas
   inteiras com a capacidade de trava, o mínimo (2 dias, nunca menos que o maior pedido comum, nunca acima da casa menos uma caixa —
   cortado e dito), a casa pequena demais (o caso do Codex: 1 caixa de 100 com 10 soltas) e o que fica sem número. */
const assert = require('assert');
const C = require('../lib/galpao-casa');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* ═══ a fatia de cada produto: a raiz quadrada do fluxo ═══ */
{ const r = C.partes({
    A1: { classe: 'A', fluxo_cm3_dia: 400 }, B1: { classe: 'B', fluxo_cm3_dia: 100 },
    C1: { classe: 'C', fluxo_cm3_dia: 900 },       /* (o C não tem casa) */
    A2: { classe: 'A', fluxo_cm3_dia: null },      /* (sem o volume da peça: sem fluxo) */
    A3: { classe: 'A', fluxo_cm3_dia: 0 },
    N1: { classe: null, fluxo_cm3_dia: 400 },      /* (pouco dado: sem classe) */
    X: null,
  });
  assert.deepStrictEqual(Object.keys(r.partes).sort(), ['A1', 'B1']);
  assert.ok(Math.abs(r.partes.A1 - 2 / 3) < 1e-12 && Math.abs(r.partes.B1 - 1 / 3) < 1e-12, '4× o fluxo = 2× a fatia (a raiz quadrada, nunca N dias iguais)');
  assert.deepStrictEqual([r.soma_raiz, r.sem_fluxo], [30, ['A2', 'A3']]);
  assert.deepStrictEqual(C.partes(null), { partes: {}, soma_raiz: 0, sem_fluxo: [] });
  assert.deepStrictEqual([C.DIAS_MINIMO, C.COM_CASA], [2, ['A', 'B']]); }

/* ═══ o tamanho da casa ═══ */
const base = { volumeArea: 1000000, parte: 0.1, volume_peca_cm3: 500, pecas_dia: 10, pecas_visita_p95: 6, por_caixa: 24, capacidade_pecas: 480 };
const t = (extra) => C.tamanho(Object.assign({}, base, extra || {}));
/* 1.000.000 × 0,1 ÷ 500 = 200 peças = 8,3 caixas de 24 → 8 caixas (192); mínimo = 2 dias (20) > o maior pedido comum (6) */
assert.deepStrictEqual(t(), { caixa: 24, alvo: 192, alvo_caixas: 8, minimo: 20, maximo: 480, cobre_dias: 19.2, pequena_demais: false, minimo_cortado: null, avisos: [] });
/* o critério do Codex: o produto com 4× o fluxo ganha 2× o alvo (a mesma peça) — e menos dias de cobertura */
{ const p = C.partes({ M: { classe: 'A', fluxo_cm3_dia: 4000 }, m: { classe: 'B', fluxo_cm3_dia: 1000 } }).partes;
  const g = C.tamanho({ volumeArea: 300000, parte: p.M, volume_peca_cm3: 100, pecas_dia: 40, pecas_visita_p95: 2, capacidade_pecas: 5000 });
  const s = C.tamanho({ volumeArea: 300000, parte: p.m, volume_peca_cm3: 100, pecas_dia: 10, pecas_visita_p95: 2, capacidade_pecas: 5000 });
  assert.deepStrictEqual([g.alvo, s.alvo, g.cobre_dias, s.cobre_dias], [2000, 1000, 50, 100]); }
/* o maior pedido comum manda no mínimo quando passa dos 2 dias (fração arredonda pra cima) */
assert.strictEqual(t({ pecas_visita_p95: 30.2 }).minimo, 31);
assert.strictEqual(t({ pecas_dia: 2.4 }).minimo, 6, '2 dias = 4,8 → 5, mas o maior pedido comum é 6');
assert.strictEqual(t({ pecas_dia: 2.4, pecas_visita_p95: null }).minimo, 5, 'sem o maior pedido comum: os 2 dias');
/* em caixas inteiras: pelo menos uma; pelo menos o mínimo + uma caixa */
assert.deepStrictEqual([t({ volumeArea: 10000 }).alvo, t({ volumeArea: 10000 }).alvo_caixas], [48, 2], '0,8 caixa → 1, mas o mínimo (20) + 1 caixa pede 2 caixas');
assert.strictEqual(t({ volumeArea: 10000, pecas_dia: 0, pecas_visita_p95: 0 }).alvo, 24, 'sem saída: 1 caixa');
assert.strictEqual(t({ volumeArea: 10000, pecas_dia: null, pecas_visita_p95: null }).alvo, 24, 'sem o giro (sem mínimo): ainda 1 caixa, nunca 0');
assert.strictEqual(t({ volumeArea: 28800, pecas_dia: 0, pecas_visita_p95: 24 }).alvo, 48, 'o alvo de 1 caixa com o mínimo de 1 caixa: 2 caixas (encher não deixa abaixo do mínimo)');
/* a capacidade é a trava: o alvo nunca passa (em caixas inteiras) */
assert.deepStrictEqual([t({ capacidade_pecas: 100 }).alvo, t({ capacidade_pecas: 100 }).maximo], [96, 100]);
/* o mínimo acima da casa menos uma caixa: fica no teto e é dito */
{ const r = t({ pecas_dia: 50, capacidade_pecas: 100 });
  assert.deepStrictEqual([r.minimo, r.minimo_cortado, r.pequena_demais, r.alvo], [76, 100, false, 96]);
  assert.deepStrictEqual(r.avisos, ['o mínimo de 100 peças passa da casa menos uma caixa: fica em 76']); }
/* o caso do Codex: casa de 1 caixa (100 peças) com 10 soltas — pequena demais, dito; o mínimo fica em 0 (repõe quando a caixa cabe) */
{ const r = C.tamanho({ volumeArea: 100000, parte: 0.1, volume_peca_cm3: 100, pecas_dia: 5, pecas_visita_p95: 10, por_caixa: 100, capacidade_pecas: 100 });
  assert.deepStrictEqual([r.pequena_demais, r.minimo, r.minimo_cortado, r.alvo], [true, 0, 10, 100]);
  assert.deepStrictEqual(r.avisos, ['casa pequena demais: o maior pedido comum (10) + 1 caixa (100) não cabem em 100 peças', 'o mínimo de 10 peças passa da casa menos uma caixa: fica em 0']); }
/* a caixa que nem cabe na casa, sem o giro: pequena demais; alvo 0 (a trava) */
{ const r = C.tamanho({ volumeArea: 100000, parte: 0.5, volume_peca_cm3: 10, por_caixa: 100, capacidade_pecas: 50 });
  assert.deepStrictEqual([r.pequena_demais, r.alvo, r.minimo, r.minimo_cortado], [true, 0, null, null]);
  assert.deepStrictEqual(r.avisos, ['sem o giro do produto: sem mínimo', 'casa pequena demais: 1 caixa (100) não cabe em 50 peças']); }
assert.deepStrictEqual([t({ capacidade_pecas: 0 }).pequena_demais, t({ capacidade_pecas: 0 }).alvo, t({ capacidade_pecas: 0 }).minimo], [true, 0, 0]);
assert.strictEqual(t({ capacidade_pecas: 30, pecas_visita_p95: 6 }).pequena_demais, false, '6 + 24 = 30 cabe');
assert.strictEqual(t({ capacidade_pecas: 29, pecas_visita_p95: 6 }).pequena_demais, true, '6 + 24 = 30 não cabe em 29');
/* sem a medida da posição: casa sem máximo (—), dito; o alvo não tem trava */
{ const r = t({ capacidade_pecas: null });
  assert.deepStrictEqual([r.maximo, r.alvo, r.pequena_demais], [null, 192, false]);
  assert.deepStrictEqual(r.avisos, ['sem a medida da posição: sem máximo (—)']); }
assert.strictEqual(t({ capacidade_pecas: '480' }).maximo, null, 'a capacidade que não é número');
/* sem o número, sem a conta */
assert.deepStrictEqual([t({ volume_peca_cm3: null }).alvo, t({ volume_peca_cm3: null }).avisos], [null, ['sem o volume da peça: sem alvo']]);
assert.deepStrictEqual([t({ volumeArea: 0 }).alvo, t({ volumeArea: 0 }).avisos], [null, ['sem o volume da área de picking: sem alvo']]);
assert.deepStrictEqual([t({ parte: null }).alvo, t({ parte: null }).avisos], [null, ['sem o fluxo do produto: sem alvo']]);
{ const r = t({ pecas_dia: null });
  assert.deepStrictEqual([r.minimo, r.cobre_dias, r.alvo, r.avisos], [null, null, 192, ['sem o giro do produto: sem mínimo']]); }
assert.strictEqual(t({ pecas_dia: 0 }).cobre_dias, null, 'sem saída não tem dias de cobertura');
/* a caixa: sem caixa master (ou o número que não é caixa), a peça */
assert.deepStrictEqual([0, 2.5, '24', null].map((c) => t({ por_caixa: c }).caixa), [1, 1, 1, 1]);
assert.deepStrictEqual([t({ por_caixa: null }).alvo, t({ por_caixa: null }).alvo_caixas], [200, 200]);
assert.deepStrictEqual(C.tamanho().avisos, ['sem a medida da posição: sem máximo (—)', 'sem o giro do produto: sem mínimo', 'sem o volume da área de picking: sem alvo']);

_fim = true;
console.log('ok — 🏠 o tamanho da casa: a fatia pela raiz quadrada do fluxo (só A e B; 4× o fluxo = 2× o espaço), o alvo em caixas inteiras (pelo menos o mínimo + 1 caixa; a capacidade de trava), o mínimo (2 dias, o maior pedido comum, a casa menos uma caixa — cortado e dito), a casa pequena demais e o que fica sem número');
