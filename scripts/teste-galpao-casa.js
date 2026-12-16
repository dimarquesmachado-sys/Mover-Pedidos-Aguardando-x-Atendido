'use strict';
/* 16/12 — 🏠 O TAMANHO DA CASA DE CADA PRODUTO (passo 6f1 do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pela peça de produção (lib/galpao-casa):
   a fatia de cada produto pela raiz quadrada do fluxo (só A e B; o critério do Codex: 4× o fluxo = 2× o espaço), o alvo em caixas
   inteiras com a capacidade de trava, o mínimo (2 dias, nunca menos que o maior pedido comum, nunca acima da casa menos uma caixa —
   cortado e dito), a casa pequena demais (o caso do Codex: 1 caixa de 100 com 10 soltas), o que fica sem número e a casa sugerida (6f2a:
   o COI, só 🟢/🟡, a casa de um não é de outro, a posição já dele primeiro, o par perto, sem congestionar a rua, o que não cabe pulado). */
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

/* ═══ 6f2a — a casa sugerida ═══ */
{ const pos = {
    'R-01-01-01': { zona: 'ouro', rua: 'R', andar: 1 }, 'R-03-01-01': { zona: 'ouro', rua: 'R', andar: 2 }, 'R-05-01-01': { zona: 'mao', rua: 'R', andar: 3, fundo: true },
    'R-01-02-01': { zona: 'empilhadeira', rua: 'R', andar: 1 },
    'S-01-01-01': { zona: 'ouro', rua: 'S', andar: 1 }, 'S-03-01-01': { zona: 'ouro', rua: 'S', andar: 2 }, 'S-05-01-01': { zona: 'ouro', rua: 'S', andar: 3 },
    'S-07-01-01': { zona: 'escada', rua: 'S', andar: 4 }, 'T-01-01-01': { zona: null, rua: 'T', andar: 1 }, 'J-13-01-01': { zona: null, defeito: true, rua: 'J', andar: null },
    'U-01-01-01': { zona: 'ouro', rua: 'U', andar: 1 },   /* (com outro produto contado: não é sugerida) */
  };
  const pr = {
    P1: { classe: 'A', visitas_dia: 10, fluxo_cm3_dia: 100 },                       /* COI 1, o mais visitado: escolhe primeiro */
    P3: { classe: 'A', visitas_dia: 4, fluxo_cm3_dia: 16, afins: [{ sku: 'P1' }] },  /* COI 1: a rua do P1 já passaria dos 40% */
    P7: { classe: 'B', visitas_dia: 2, fluxo_cm3_dia: 4 },                          /* COI 1: já está numa 🟡 — não mexe */
    P4: { classe: 'B', visitas_dia: 1, fluxo_cm3_dia: 1, afins: [{ sku: 'Z' }, { sku: 'P3' }] },   /* COI 1: perto do P3 */
    P2: { classe: 'A', visitas_dia: 5, fluxo_cm3_dia: 400 },                        /* COI 4 */
    P5: { classe: 'A', visitas_dia: 3, fluxo_cm3_dia: null },                       /* sem COI: depois, pelas visitas */
    P8: { classe: 'A', visitas_dia: 1 },                                            /* sem posição sobrando */
    P6: { classe: 'C', visitas_dia: 50, fluxo_cm3_dia: 1 }, PN: { classe: null, visitas_dia: 50, fluxo_cm3_dia: 1 }, PX: null,
  };
  const ocupacao = { 'R-05-01-01': ['P7'], 'U-01-01-01': ['OUTRO'] };
  const r = C.sugerir({ produtos: pr, posicoes: pos, ocupacao });
  assert.deepStrictEqual(r.casas, {
    P1: { codigo: 'R-01-01-01', zona: 'ouro', rua: 'R', andar: 1, ja_esta: false },
    P3: { codigo: 'S-01-01-01', zona: 'ouro', rua: 'S', andar: 1, ja_esta: false },
    P7: { codigo: 'R-05-01-01', zona: 'mao', rua: 'R', andar: 3, ja_esta: true },
    P4: { codigo: 'S-03-01-01', zona: 'ouro', rua: 'S', andar: 2, ja_esta: false, perto_de: 'P3' },
    P2: { codigo: 'S-05-01-01', zona: 'ouro', rua: 'S', andar: 3, ja_esta: false },
    P5: { codigo: 'R-03-01-01', zona: 'ouro', rua: 'R', andar: 2, ja_esta: false, congestiona: true },
  });
  assert.deepStrictEqual(Object.keys(r.casas), ['P1', 'P3', 'P7', 'P4', 'P2', 'P5'], 'a ordem do COI (o menor primeiro; empate, o mais visitado; sem COI, por último)');
  assert.deepStrictEqual(r.sem_casa, { P8: 'nenhuma posição 🟢/🟡 livre onde ele caiba' });
  assert.deepStrictEqual(r.uso_rua, { R: 0.565, S: 0.391 }, 'das 23 visitas A: R 10 + 3, S 4 + 5 (o B não pesa)');
  /* o caso do Codex (16/12): quem já está na rua pesa ANTES de o primeiro da fila escolher — o de COI menor não vai pra rua dele */
  { const pc = { 'R-01-01-01': { zona: 'ouro', rua: 'R', andar: 1 }, 'R-02-01-01': { zona: 'ouro', rua: 'R', andar: 1 }, 'S-03-01-01': { zona: 'ouro', rua: 'S', andar: 2 } };
    const rc = C.sugerir({ produtos: { F: { classe: 'A', visitas_dia: 4, fluxo_cm3_dia: 1 }, Q: { classe: 'A', visitas_dia: 6, fluxo_cm3_dia: 100 } }, posicoes: pc, ocupacao: { 'R-01-01-01': ['Q'] } });
    assert.deepStrictEqual(rc.casas, { F: { codigo: 'S-03-01-01', zona: 'ouro', rua: 'S', andar: 2, ja_esta: false }, Q: { codigo: 'R-01-01-01', zona: 'ouro', rua: 'R', andar: 1, ja_esta: true } });
    assert.deepStrictEqual(rc.uso_rua, { R: 0.6, S: 0.4 });
    /* os dois já na mesma rua, que passa do limite: ficam (não mexe), mas ditos; sozinho na rua, não */
    const rd = C.sugerir({ produtos: { F: { classe: 'A', visitas_dia: 4, fluxo_cm3_dia: 1 }, Q: { classe: 'A', visitas_dia: 6, fluxo_cm3_dia: 100 }, B1: { classe: 'B', visitas_dia: 1 } }, posicoes: pc, ocupacao: { 'R-01-01-01': ['Q'], 'R-02-01-01': ['F'], 'S-03-01-01': ['B1'] } });
    assert.deepStrictEqual([rd.casas.F, rd.casas.Q, rd.casas.B1], [{ codigo: 'R-02-01-01', zona: 'ouro', rua: 'R', andar: 1, ja_esta: true, congestiona: true }, { codigo: 'R-01-01-01', zona: 'ouro', rua: 'R', andar: 1, ja_esta: true, congestiona: true }, { codigo: 'S-03-01-01', zona: 'ouro', rua: 'S', andar: 2, ja_esta: true }]);
    assert.strictEqual(C.sugerir({ produtos: { Q: { classe: 'A', visitas_dia: 6 } }, posicoes: pc, ocupacao: { 'R-01-01-01': ['Q'] } }).casas.Q.congestiona, undefined, 'sozinho na rua: não congestiona'); }
  /* toda rua passaria do limite: vai pra menos carregada (mesmo com outra antes na ordem do esforço) */
  { const pm = { 'R-01-01-01': { zona: 'ouro', rua: 'R', andar: 1 }, 'R-03-01-01': { zona: 'ouro', rua: 'R', andar: 2 }, 'S-01-01-01': { zona: 'ouro', rua: 'S', andar: 1 }, 'S-03-01-01': { zona: 'ouro', rua: 'S', andar: 2 } };
    const rm = C.sugerir({ produtos: { K1: { classe: 'A', visitas_dia: 10 }, K2: { classe: 'A', visitas_dia: 6 }, N: { classe: 'A', visitas_dia: 4, fluxo_cm3_dia: 1 } }, posicoes: pm, ocupacao: { 'R-03-01-01': ['K1'], 'S-03-01-01': ['K2'] } });
    assert.deepStrictEqual([rm.casas.N, rm.casas.K1.congestiona, rm.casas.K2.congestiona], [{ codigo: 'S-01-01-01', zona: 'ouro', rua: 'S', andar: 1, ja_esta: false, congestiona: true }, undefined, true]); }
  /* o 1º da rua sempre entra (sozinho com tudo, não congestiona); sem afinidade, a mais perto da entrada */
  assert.deepStrictEqual(C.sugerir({ produtos: { X: { classe: 'A', visitas_dia: 10, fluxo_cm3_dia: 1 } }, posicoes: pos }).casas.X, { codigo: 'R-01-01-01', zona: 'ouro', rua: 'R', andar: 1, ja_esta: false });
  /* o ouro antes da mão, mesmo mais longe; a posição já dele: a de menos esforço das que ele tem */
  assert.strictEqual(C.sugerir({ produtos: { X: { classe: 'B', visitas_dia: 1 } }, posicoes: { 'R-05-01-01': pos['R-05-01-01'], 'S-05-01-01': pos['S-05-01-01'] } }).casas.X.codigo, 'S-05-01-01');
  assert.deepStrictEqual(C.sugerir({ produtos: { X: { classe: 'B', visitas_dia: 1 } }, posicoes: pos, ocupacao: { 'R-05-01-01': ['X'], 'R-01-01-01': ['X'], 'S-03-01-01': ['X', 'Y'] } }).casas.X, { codigo: 'R-01-01-01', zona: 'ouro', rua: 'R', andar: 1, ja_esta: true });
  /* o par perto só entre casas igualmente boas: a mão na rua do par perde pro ouro de outra rua */
  { const pz = { 'R-01-01-01': pos['R-01-01-01'], 'R-05-01-01': pos['R-05-01-01'], 'S-05-01-01': pos['S-05-01-01'] };
    const rz = C.sugerir({ produtos: { P: { classe: 'B', visitas_dia: 9, fluxo_cm3_dia: 1 }, X: { classe: 'B', visitas_dia: 1, fluxo_cm3_dia: 1, afins: [{ sku: 'P' }] } }, posicoes: pz });
    assert.deepStrictEqual([rz.casas.P.codigo, rz.casas.X.codigo, rz.casas.X.perto_de], ['R-01-01-01', 'S-05-01-01', undefined]); }
  /* nunca o alto, a escada, o sem zona ou o defeito */
  const ruins = { 'R-01-02-01': pos['R-01-02-01'], 'S-07-01-01': pos['S-07-01-01'], 'T-01-01-01': pos['T-01-01-01'], 'J-13-01-01': pos['J-13-01-01'] };
  assert.deepStrictEqual(C.sugerir({ produtos: { X: { classe: 'A', visitas_dia: 1 } }, posicoes: ruins, ocupacao: { 'R-01-02-01': ['X'] } }).sem_casa, { X: 'nenhuma posição 🟢/🟡 livre onde ele caiba' });
  assert.deepStrictEqual(C.sugerir({ produtos: { X: { classe: 'A', visitas_dia: 1 } }, posicoes: { 'D-01-01-01': { zona: 'ouro', rua: 'D', andar: 1, defeito: true } } }).sem_casa, { X: 'nenhuma posição 🟢/🟡 livre onde ele caiba' }, 'a área de defeito nunca, mesmo com zona');
  /* onde se sabe que não cabe: pula; o que não se sabe (ou estoura), vale */
  const cabe = (sku, c) => { if (c === 'S-01-01-01') throw new Error('x'); return sku === 'X' && c === 'R-01-01-01' ? false : null; };
  assert.strictEqual(C.sugerir({ produtos: { X: { classe: 'A', visitas_dia: 1 } }, posicoes: pos, cabe }).casas.X.codigo, 'S-01-01-01');
  /* o limite da rua por parâmetro */
  assert.strictEqual(C.sugerir({ produtos: pr, posicoes: pos, ocupacao, limiteRua: 0.7 }).casas.P3.codigo, 'R-03-01-01', 'com 70%, o P3 fica na rua do P1 (perto dele)');
  assert.deepStrictEqual(C.sugerir(), { casas: {}, sem_casa: {}, uso_rua: {} });
  assert.deepStrictEqual([C.LIMITE_RUA, C.ZONAS_CASA], [0.4, ['ouro', 'mao']]); }

_fim = true;
console.log('ok — 🏠 a casa sugerida (o COI, só 🟢/🟡, sem dividir, a já dele primeiro, o par perto, os 40% da rua, o que não cabe) e o tamanho da casa: a fatia pela raiz quadrada do fluxo (só A e B; 4× o fluxo = 2× o espaço), o alvo em caixas inteiras (pelo menos o mínimo + 1 caixa; a capacidade de trava), o mínimo (2 dias, o maior pedido comum, a casa menos uma caixa — cortado e dito), a casa pequena demais e o que fica sem número');
