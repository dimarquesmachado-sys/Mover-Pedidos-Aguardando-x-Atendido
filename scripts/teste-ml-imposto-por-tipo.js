'use strict';
/* QUAL IMPOSTO O ML COBROU (25/12/2026; auditoria do Codex, item 06), com o código de produção. O DRE dá baixa só no DIFAL identificado.
   A: o tipo pelo texto (o real, o cortado, o estorno) · B: a soma do período e quando NÃO se sabe · C: a rota /ml-billing-resumo das três */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { _mlbCategoria: cat, _mlbTipoDoImposto: tipo, _mlbImpostoPorTipo: porTipo } = require('../lib/checkout/ml-tarifa-categoria');
/* o texto das três empresas no ano inteiro de 2026 (conferido em 25/12: 38 cobranças, um texto só) */
const REAL = 'Cobrança do diferencial de alíquota interestadual (ICMS-DIFAL)';

/* ═══ A ═══ */
const casos = [[REAL, 'difal'], [REAL.slice(0, 60), 'difal'], ['Impostos - ICMS-DIFA', 'difal'], ['ICMS DIFAL', 'difal'], ['Cancelamento da ' + REAL, 'difal'], ['Anulación del cargo ICMS-DIFAL', 'difal'],
  ['ISS sobre a tarifa', 'iss'], ['Cancelamento do ISS', 'iss'], ['Impostos', 'outro'], ['ICMS', 'outro'], ['ICMS-DIFAL e ISS', 'outro'], ['Imposto de emissão', 'outro']];
for (const [t, q] of casos) assert.deepStrictEqual([tipo(t), cat(t)], [q, 'imposto'], t);

/* ═══ B ═══ */
const T = (d, v, t, o) => Object.assign({ d, v, t, c: cat(t) }, o);
const l = { 1: T('2026-10-05', 48.32, REAL), 2: T('2026-10-16', 26.86, REAL.slice(0, 60)), 3: T('2026-10-21', 7.55, REAL), 4: T('2026-10-31', 0.1, 'ISS'), 5: T('2026-10-31', 0.2, 'Impostos'), 6: T('2026-11-01', 99, REAL), 7: T('2026-09-30', 99, REAL), 8: T('2026-10-05', 500, 'Tarifa de venda') };
const out = (x, total, de, ate) => porTipo(x, de === undefined ? '2026-10-01' : de, ate === undefined ? '2026-10-31' : ate, total);
assert.deepStrictEqual(out(l, 83.03), { difal: 82.73, iss: 0.1, outro: 0.2 }, 'em centavos: 0,1 + 0,2 não vira 0,30000000000000004');
assert.deepStrictEqual(out(l, 281.03, '', ''), { difal: 280.73, iss: 0.1, outro: 0.2 }, 'sem o período, tudo');
/* o estorno do DIFAL abate o DIFAL, no dia da cobrança que ele devolve (como nas categorias) */
const e = Object.assign({}, l, { 9: T('2026-11-20', -7.55, 'Cancelamento da ' + REAL, { e: '3' }) });
assert.deepStrictEqual([out(e, 75.48), out(e, 99, '2026-11-01', '2026-11-30')], [{ difal: 75.18, iss: 0.1, outro: 0.2 }, { difal: 99, iss: 0, outro: 0 }]);
assert.deepStrictEqual(out({ 8: l[8] }, undefined), { difal: 0, iss: 0, outro: 0 }, 'as cobranças foram lidas e não há imposto: é zero mesmo');
/* NÃO SEI */
for (const [x, total, porque] of [[Object.assign({}, l, { 3: { d: '2026-10-21', v: 7.55, c: 'imposto' } }), 83.03, 'uma cobrança sem o texto'], [Object.assign({}, l, { 3: T('2026-10-21', 7.55, REAL, { t: '  ', c: 'imposto' }) }), 83.03, 'texto vazio'],
  [Object.assign({}, l, { 3: T('2026-10-21', '7.55', REAL) }), 83.03, 'valor ilegível'], [l, 90, 'a soma não bate com o total'], [l, undefined, 'há imposto e o total não o tem'], [null, 0, 'sem as cobranças'], [[], 0, 'formato errado']]) assert.strictEqual(out(x, total), null, porque);
assert.ok(out(Object.assign({}, l, { 6: { d: '2026-11-01', v: 99, c: 'imposto' } }), 83.03), 'a falta de texto em outro mês não esconde este');

/* ═══ C ═══ a rota, montada com o que cada empresa usa */
(async () => {
  const fonte = fs.readFileSync(path.join(__dirname, '../lib/checkout/rotas-comuns.js'), 'utf8'), i = fonte.indexOf("    if (method === 'GET' && p === PREFIXO + '/ml-billing-resumo') {"), f = fonte.indexOf('\n    }\n', i);
  assert.ok(i > 0 && f > i);
  const req2 = (n) => (/^\.\.?\//.test(n) ? require(path.join(__dirname, '../lib/checkout', n)) : require(n));
  const rota = new Function('require', 'readJson', 'MLB_FILE', 'json', 'validarSessao', 'lerChaveAdmin', 'ehAdmin', 'PREFIXO', 'return function(req, res, p, method, urlObj){' + fonte.slice(i, f + 6) + '\nreturn false; }');
  const pede = (b, q, quem) => { const res = {}; rota(req2, (a, pad) => (b === null ? pad : b), () => 'x', (r, s, o) => { r.s = s; r.o = o; }, () => quem || 'diego', () => '', (n) => n === 'diego', '/x')({ headers: {} }, res, '/x/ml-billing-resumo', 'GET', new URL('http://h/x?' + (q || 'de=2026-10-01&ate=2026-10-31'))); return res; };
  const b = { tarifas: l, porDia: { '2026-10-05': { imposto: 48.32, comissao: 500 }, '2026-10-16': { imposto: 26.86 }, '2026-10-21': { imposto: 7.55 }, '2026-10-31': { imposto: 0.3 }, '2026-11-01': { imposto: 99 } } };
  let r = pede(b); assert.deepStrictEqual([r.s, r.o.categorias.imposto, r.o.imposto_por_tipo], [200, 83.03, { difal: 82.73, iss: 0.1, outro: 0.2 }]);
  r = pede(Object.assign({}, b, { tarifas: Object.assign({}, l, { 3: { d: '2026-10-21', v: 7.55, c: 'imposto' } }) })); assert.deepStrictEqual([r.o.categorias.imposto, 'imposto_por_tipo' in r.o], [83.03, false], 'não deu pra saber: sem o campo, e a categoria segue lá');
  for (const x of [null, { porDia: b.porDia }, { tarifas: {}, porDia: {} }]) assert.ok(!('imposto_por_tipo' in pede(x).o), 'fatura não lida nunca vira difal: 0');
  r = pede(b, null, 'lucas'); assert.deepStrictEqual([r.s, r.o.imposto_por_tipo], [404, undefined], 'só o admin');
  console.log('ok — o imposto do ML por tipo: o DIFAL é reconhecido pelo texto (até cortado), o estorno abate o imposto dele, a soma fecha com a categoria, e o que não se sabe sai sem o campo');
})().catch((x) => { console.error('FALHOU:', x); process.exit(1); });
