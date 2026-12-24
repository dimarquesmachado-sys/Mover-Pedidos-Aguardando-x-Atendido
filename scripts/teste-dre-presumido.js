'use strict';
/* 23/12/2026 — A CONTA DO IRPJ E DA CSLL NO LUCRO PRESUMIDO (lib/dre-presumido, P1 de docs/NORTE-DRE-PRESUMIDO.md). Os valores das tabelas são os
   que o dono mandou no pedido; os outros saíram da norma, à mão.
     A  a tabela do trimestre; o adicional olha a base (com outra receita ele chega antes);
     B  as bordas: no limite, um centavo abaixo e acima; a sobra anda dentro do ano e não passa pro outro;
     C  o acerto do 4º trimestre: menor, igual, maior e dois trimestres majorados; ano com trimestre faltando não acerta;
     D  a CSLL do 1º trimestre de 2027: só fica em revisão quando há excedente; 2026 com o acréscimo de 10%;
     E  a provisão do mês fecha no trimestre, devolve o que passou, e não divide a quota por três; F  o que não é centavo inteiro é recusado. */
const assert = require('assert');
const P = require('../lib/dre-presumido');
const R = (v) => Math.round(v * 100);
const ano = (v, a, mais) => P.ano(Object.assign({ ano: a || 2027, trimestres: v.map((x) => (x === null ? null : typeof x === 'object' ? x : { receita: R(x) })) }, mais));
const LIM = 1250000;

/* ═══ A ═══ (o 1º trimestre na quota exata: sem sobra) */
for (const [rec, adic, ir, cs] of [[540000, 0, 6480, 5832], [750000, 0, 9000, 8100], [900000, 1200, 12000, 9720], [1250000, 4000, 19000, 13500], [1500000, 6400, 25000, 16740]]) {
  const q = ano([LIM, rec]).trimestres[1]; assert.deepStrictEqual([q.irpj.adicional, q.irpj.total, q.csll.total, q.irpj.normal + q.irpj.adicional], [R(adic), R(ir), R(cs), R(ir)], String(rec));
  assert.ok(q.csll.adicional === 0 && q.irpj.em_revisao === 0 && q.csll.em_revisao === 0); }
{ const q = ano([LIM, 1500000]).trimestres[1]; assert.deepStrictEqual([q.irpj.presuncao_excedente, q.csll.presuncao_excedente, q.irpj.base, q.csll.base, q.excedente], [96000, 144000, R(124000), R(186000), R(250000)]); }
{ const q = ano([LIM, { receita: R(540000), adicoes: { irpj: R(30000), csll: R(30000) } }]).trimestres[1]; assert.deepStrictEqual([q.irpj.base, q.irpj.adicional, q.irpj.total, q.csll.total], [R(73200), R(1320), R(12300), R(8532)], 'com outra receita o adicional chega com menos faturamento'); }
assert.strictEqual(ano([LIM, { receita: R(500000), meses: 2 }]).trimestres[1].irpj.adicional, 0); assert.strictEqual(ano([LIM, { receita: R(600000), meses: 2 }]).trimestres[1].irpj.adicional, R(800), 'dois meses: o limite é 40 mil');

/* ═══ B ═══ */
for (const [d, exc] of [[-0.01, 0], [0, 0], [0.01, 1]]) { const q = ano([LIM, LIM + d]).trimestres[1]; assert.deepStrictEqual([q.excedente, q.sobra_seguinte], [exc, d < 0 ? 1 : 0]); }
for (const [d, ad] of [[-1, 0], [0, 0], [1, 1]]) assert.strictEqual(ano([LIM, { receita: R(750000), adicoes: { irpj: d * 10 } }]).trimestres[1].irpj.adicional, ad, 'a base no limite do adicional');
{ const a = ano([1000000, 1500000, 1500000]); assert.deepStrictEqual(a.trimestres.map((q) => [q.sobra_anterior, q.limite, q.excedente, q.sobra_seguinte].map((x) => x / 100)), [[0, LIM, 0, 250000], [250000, 1500000, 0, 0], [0, LIM, 250000, 0]]);
  assert.deepStrictEqual([a.trimestres[1].irpj.total, a.trimestres[1].csll.total], [R(24000), R(16200)]); assert.strictEqual(a.excedente_do_ano, null); }
assert.strictEqual(ano([500000, 500000, 2750000]).trimestres[2].excedente, 0, 'a sobra dos dois primeiros soma');
assert.strictEqual(ano([1500000], 2028).trimestres[0].sobra_anterior, 0, 'ano novo começa sem sobra');

/* ═══ C ═══ */
{ const a = ano([1250000, 1500000, 1000000, 1000000]); assert.deepStrictEqual([a.excedente_do_ano, a.trimestres[3].excedente, a.ajustes], [0, 0, [{ trimestre: 2, excedente_antes: R(250000), excedente_novo: 0, irpj: -R(1000), csll: -R(540) }]]);
  assert.strictEqual(a.trimestres[1].irpj.total, R(25000), 'o trimestre fechado não muda: a diferença sai à parte'); assert.strictEqual(a.trimestres[3].irpj.adicional, R(2000), 'o adicional comum do 4º continua'); }
{ const a = ano([1250000, 1500000, 1250000, 1250000]); assert.deepStrictEqual([a.excedente_do_ano, a.trimestres[3].excedente, a.ajustes], [R(250000), 0, []], 'igual ao já majorado: nada novo'); }
{ const a = ano([1250000, 1500000, 1250000, 1400000]); assert.deepStrictEqual([a.excedente_do_ano, a.trimestres[3].excedente, a.trimestres[3].normal, a.ajustes.length], [R(400000), R(150000), R(1250000), 0]); }
/* dois majorados (250 e 750 mil) e o ano só passou 400: 1/4 e 3/4 */
{ const a = ano([1250000, 1500000, 2000000, 650000]); assert.deepStrictEqual(a.ajustes.map((x) => [x.trimestre, x.excedente_novo, x.irpj, x.csll]), [[2, R(100000), -R(600), -R(324)], [3, R(300000), -R(1800), -R(972)]]); assert.strictEqual(a.trimestres[3].excedente, 0); }
{ const a = ano([{ receita: R(1250000) }, { receita: 125000001 }, { receita: 125000002 }, { receita: R(1249999.99) }]); assert.deepStrictEqual([a.excedente_do_ano, a.ajustes.reduce((s, x) => s + x.excedente_novo, 0)], [2, 2], 'a divisão não perde centavo'); }
/* o 4º pela sobra = o 4º pela norma (excedente do ano − o já majorado, ou zero), e os ajustes levam o ano ao excedente certo */
{ let x = 7; const sorte = (n) => { x = (x * 48271) % 2147483647; return x % n; };
  for (let i = 0; i < 4000; i++) { const v = [0, 0, 0, 0].map(() => sorte(260000000)), a = P.ano({ ano: 2027, trimestres: v.map((receita) => ({ receita })) }), ja = a.trimestres.slice(0, 3).reduce((s, q) => s + q.excedente, 0), doAno = Math.max(0, v.reduce((s, y) => s + y, 0) - 500000000);
    assert.strictEqual(a.trimestres[3].excedente, Math.max(0, doAno - ja), String(v)); assert.strictEqual(ja + a.trimestres[3].excedente + a.ajustes.reduce((s, y) => s + y.excedente_novo - y.excedente_antes, 0), doAno, String(v)); assert.ok(a.ajustes.every((y) => y.irpj <= 0 && y.csll <= 0 && y.excedente_novo >= 0)); } }
/* a sobra dos primeiros cobre o 4º */
assert.deepStrictEqual([ano([500000, 500000, 500000, 3500000]).trimestres[3].excedente, ano([500000, 500000, 500000, 3600000]).trimestres[3].excedente], [0, R(100000)]);
{ const a = ano([1000000, null, 1500000, 3000000]); assert.ok(a.trimestres[1] === null && a.trimestres[2].sobra_anterior === 0 && a.trimestres[2].limite_confirmado === false && a.excedente_do_ano === null && !a.trimestres[3].acerto && !a.ajustes.length, 'falta um trimestre: não inventa sobra nem acerta o ano'); assert.strictEqual(a.trimestres[0].limite_confirmado, true); }

/* ═══ D ═══ */
{ const q = ano([1500000]).trimestres[0]; assert.deepStrictEqual([q.csll.presuncao_excedente, q.csll.total, q.csll.em_revisao, q.irpj.presuncao_excedente, q.irpj.em_revisao], [132000, R(16470), R(270), 96000, 0], 'a parte certa é a menor; a dúvida é dita');
  assert.strictEqual(ano([1250000]).trimestres[0].csll.em_revisao, 0, 'sem excedente não há pendência'); }
{ const a = ano([LIM, 1500000], 2026).trimestres; assert.deepStrictEqual([a[1].irpj.presuncao_excedente, a[1].csll.presuncao_excedente], [88000, 132000]); assert.deepStrictEqual([ano([1500000], 2026).trimestres[0].irpj.presuncao_excedente, ano([1500000], 2026).trimestres[0].csll.presuncao_excedente], [88000, 120000], 'a CSLL de 2026 só a partir de abril'); }
{ const regras = JSON.parse(JSON.stringify(P.REGRAS)); regras.irpj.aliquota = 160000; assert.strictEqual(ano([540000], 2027, { regras }).trimestres[0].irpj.total, R(6912), 'a regra de quem chama vale'); assert.throws(() => { 'use strict'; P.REGRAS.irpj.aliquota = 1; }); }

/* ═══ E ═══ */
const prov = (m, o) => P.provisao(Object.assign({ ano: 2027, trimestre: 2, meses: m.map(R) }, o));
assert.deepStrictEqual(prov([180000, 180000, 180000]).meses.map((m) => m.irpj + m.csll), [R(4104), R(4104), R(4104)]);
assert.deepStrictEqual(prov([540000, 0, 0]).meses.map((m) => m.irpj), [R(8800), -R(2000), -R(320)]);
assert.strictEqual(prov([60000]).meses[0].acumulado.irpj.adicional, 0, '60 mil em dez dias não dispara nada');
for (const m of [[540000, 0, 0], [900000, 700000, 100000], [333333.33, 1000000.01, 0.02]]) { const p = prov(m).meses, q = ano([LIM, 0]) && P.ano({ ano: 2027, trimestres: [{ receita: R(LIM) }, { receita: m.map(R).reduce((a, b) => a + b, 0) }] }).trimestres[1]; for (const k of ['irpj', 'csll']) assert.strictEqual(p.reduce((s, x) => s + x[k], 0), q[k].total, 'os três meses fecham no trimestre'); }
{ const p = prov([900000, 300000]); assert.strictEqual(p.excedente, 0, 'a quota é a do trimestre inteiro, não um terço por mês'); assert.strictEqual(prov([900000, 500000]).excedente, R(150000)); assert.strictEqual(prov([900000, 500000], { sobra: R(150000) }).excedente, 0); }
assert.deepStrictEqual(prov([100000, -150000]).meses.map((m) => [m.irpj, m.csll]), [[R(1200), R(1080)], [-R(1200), -R(1080)]], 'devolução maior que a venda devolve a provisão, e não vira imposto negativo');

/* a outra receita de um mês fica na base do trimestre (Codex #1632), e os meses fecham com ela */
{ const ad = [{ irpj: 1000000, csll: 1000000 }], p = prov([0, 0, 0], { adicoes: ad }).meses; assert.deepStrictEqual(p.map((m) => [m.irpj, m.csll]), [[150000, 90000], [0, 0], [0, 0]]);
  const ads = [{ irpj: R(30000) }, { csll: R(8000) }, { irpj: R(25000), csll: -R(1000) }], q = P.ano({ ano: 2027, trimestres: [{ receita: R(LIM) }, { receita: R(600000), adicoes: { irpj: R(55000), csll: R(7000) } }] }).trimestres[1], m = prov([100000, 300000, 200000], { adicoes: ads }).meses;
  for (const k of ['irpj', 'csll']) assert.strictEqual(m.reduce((s, x) => s + x[k], 0), q[k].total, k + ': a provisão com adições fecha no trimestre'); assert.ok(q.irpj.adicional > 0); }

/* ═══ F ═══ */
for (const x of [1.5, '100', NaN, -1, Infinity]) assert.throws(() => P.ano({ ano: 2027, trimestres: [{ receita: x }] }), /centavos inteiros/, String(x));
assert.throws(() => P.ano({ ano: 2027, trimestres: [] })); assert.throws(() => P.provisao({ ano: 2027, trimestre: 5, meses: [1] })); assert.throws(() => P.provisao({ ano: 2027, trimestre: 1, meses: [1, 1, 1, 1] }));
assert.strictEqual(P.ano({ ano: 2027, trimestres: [{ receita: 90000000000000 }] }).trimestres[0].csll.base > 0, true, 'valor enorme não perde precisão');
console.log('ok — IRPJ e CSLL do presumido: a tabela do dono ao centavo, o adicional pela base, a sobra dentro do ano, o acerto do 4º trimestre e a provisão que fecha');
