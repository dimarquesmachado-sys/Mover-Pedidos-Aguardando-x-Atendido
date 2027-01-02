'use strict';
/* 🏷️ A REGRA DO ATACADO (28/12/2026), com o código de produção. O dono: "deixar o atacado só onde compensa e acima de X margem … exclui a opção de atacado em 5 pecas p exemplo se ela der prejuízo. Pois nao
   temos obrigatoriamente ativar 5 opções, uma ou duas ja basta". A: a mínima · B: a escolha · C: `passa`, na conta de verdade, contra a força bruta · D: o anúncio com variações */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const G = require('../lib/ml-atacado-regra'), M = require('../lib/ml-anuncios-margem'), L = require('../lib/ml-anuncios-leitura'), A = require('../lib/ml-margem-atacado');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'atac-regra-')), cent = (v) => Math.round(v * 100) / 100;

/* ═══ A ═══ */
assert.strictEqual(G.minima(d), 10, 'sem o arquivo: 10%'); assert.strictEqual(G.gravarMinima(d, { pct: 0 }), 0); assert.strictEqual(G.minima(d), 0, '0% é uma mínima: só não pode dar prejuízo'); G.gravarMinima(d, { pct: 12.5, quem: 'diego' }); assert.strictEqual(G.minima(d), 12.5);
for (const pct of [-1, 91, NaN, '10', null]) assert.throws(() => G.gravarMinima(d, { pct }), /de 0 a 90/); assert.strictEqual(G.minima(d), 12.5);
for (const t of ['x', '{}', '{"pct":"10"}', '{"pct":200}', '{"pct":-1}']) { fs.writeFileSync(path.join(d, G.ARQ), t); assert.strictEqual(G.minima(d), null, t); }
assert.deepStrictEqual(['minimo|2:5,5:8.25', 'fica|6:30', 'tira|', '2:5', 'tira|2:5', 'minimo|', 'fica|2', 'x|2:5', '', null, 'minimo|2:5,3:6,4:7,5:8,6:9,7:10'].map(G.lerCodigo), [{ modo: 'minimo', faixas: [{ min: 2, pct: 5 }, { min: 5, pct: 8.25 }] }, { modo: 'fica', faixas: [{ min: 6, pct: 30 }] }, { modo: 'tira', faixas: [] }, null, null, null, null, null, null, null, null]);

/* ═══ B ═══ `diz(faixas)` = o veredito de cada uma, por SKU */
const f = (min, preco, pct) => (pct == null ? { min, preco } : { min, preco, pct }), por = (m) => (l) => [l.map((x) => ({ passa: m[x.min] || 'sim' }))], esc = (o) => { const p = G.escolher(Object.assign({ hoje: 100, atacado: [], recomendado: [] }, o)); return p && [G.codigo(p), p.fora]; };
const RE = [f(2, 95, 5), f(5, 92, 8), f(10, 90, 10)], AT = [f(2, 60), f(5, 58)];
assert.deepStrictEqual([esc({ recomendado: RE, conta: por({}) }), esc({ recomendado: RE, conta: por({ 5: 'nao' }) }), esc({ recomendado: RE, conta: por({ 2: 'nao', 5: 'nao_sei' }) }), esc({ recomendado: RE, conta: por({ 2: 'nao', 5: 'nao', 10: 'nao' }) }), esc({ conta: por({}) })], [['minimo|2:5,5:8,10:10', []], ['minimo|2:5,10:10', [5]], ['minimo|10:10', [2, 5]], null, null], 'sem atacado: só entra o que paga, com a conta inteira');
assert.deepStrictEqual([esc({ atacado: AT, recomendado: RE, conta: por({}) }), esc({ atacado: AT, recomendado: RE, conta: por({ 5: 'nao_sei' }) }), esc({ atacado: undefined, recomendado: RE, conta: por({}) }), esc({ atacado: AT, hoje: null, conta: por({ 2: 'nao' }) })], [null, null, null, null], 'o que paga fica; não saber não é não pagar');
{ const c = (l) => [l.map((x) => ({ passa: x.preco < 90 ? 'nao' : 'sim' }))]; assert.deepStrictEqual([esc({ atacado: AT, recomendado: RE, conta: c }), esc({ atacado: AT, conta: c }), G.escolher({ hoje: 100, atacado: AT, conta: c }), esc({ atacado: [f(2, 95), f(5, 58)], conta: c }), esc({ atacado: [f(1, 95), f(2, 60)], conta: c })], [['minimo|2:5,5:8,10:10', []], ['tira|', [2, 5]], { modo: 'nao_sei', falta: 'recomendado' }, ['fica|2:5', [5]], ['tira|', [1, 2]]], 'o de 1 unidade não se cadastra em porcentagem'); assert.strictEqual(G.codigo({ modo: 'nao_sei' }), null); }
/* tirou uma, a de baixo vale pra mais quantidades: refaz a conta */
{ const vistas = [], c = (l) => { vistas.push(l.map((x) => x.min).join()); return [l.map((x, i) => ({ passa: x.min === 5 ? 'nao' : x.min === 2 && !(l[i + 1] && l[i + 1].min === 5) ? 'nao' : 'sim' }))]; }; assert.deepStrictEqual(esc({ recomendado: RE, conta: c }), ['minimo|10:10', [2, 5]]); assert.deepStrictEqual(vistas, ['2,5,10', '2,10', '10']); }
/* dois SKUs: tem que pagar nos dois; um que não paga já é "não" */
{ const c = (a, b) => (l) => [l.map(() => ({ passa: a })), l.map(() => ({ passa: b }))]; assert.deepStrictEqual([esc({ recomendado: RE, conta: c('sim', 'nao') }), esc({ recomendado: RE, conta: c('sim', 'nao_sei') }), esc({ atacado: AT, conta: c('nao_sei', 'nao') })], [null, null, ['tira|', [2, 5]]]); }
/* a porcentagem do que fica devolve o mesmo preço, no centavo, até R$ 100; daí pra cima nunca um preço menor. E tem que crescer com a quantidade */
for (let hoje = 14.5; hoje < 420; hoje = cent(hoje * 1.07)) for (const q of [0.31, 0.1734, 0.05]) { const preco = cent(hoje * (1 - q)), p = G.escolher({ hoje, atacado: [f(2, preco), f(9, 1)], recomendado: [], conta: por({ 9: 'nao' }) }), v = cent(hoje * (1 - p.faixas[0].pct / 100)); assert.ok(hoje < 100 ? v === preco : v >= preco && v - preco < 0.06, hoje + ' ' + preco + ' ' + v); }
assert.deepStrictEqual([esc({ atacado: [f(2, 60), f(3, 60), f(9, 1)], conta: por({ 9: 'nao' }) }), esc({ atacado: [f(2, 60), f(3, 59), f(4, 58), f(5, 57), f(6, 56), f(7, 55), f(9, 1)], conta: por({ 9: 'nao' }) })], [['tira|', [2, 3, 9]], ['tira|', [2, 3, 4, 5, 6, 7, 9]]], 'o que o ML não aceitaria não vai');

/* o preço que vai é o da porcentagem: a conta é refeita nele, e onde não dá pra saber não mexe */
{ const at = [f(2, 99.99), f(5, 1)], c = (m) => (l) => [l.map((x) => ({ passa: x.preco === 1 ? 'nao' : x.preco === 100 ? m : 'sim' }))]; assert.deepStrictEqual([esc({ hoje: 250, atacado: at, conta: c('sim') }), esc({ hoje: 250, atacado: at, conta: c('nao') }), G.escolher({ hoje: 250, atacado: at, recomendado: [], conta: c('nao_sei') })], [['fica|2:60', [5]], ['tira|', [2, 5]], { modo: 'nao_sei', falta: 'preco' }]); assert.strictEqual(G.escolher({ hoje: 250, atacado: at, recomendado: [], conta: c('sim') }).faixas[0].preco, 100, 'o preço mostrado é o que vai'); }

/* ═══ B2 ═══ o que paga, mas está barato demais (01/01/2027, a luminária: 134,90 levando 2, recomendado 164,17). `rende(min, preco)` = o que o pedido rende em cada entrega */
{ const real = (rende, passa) => (l) => [l.map((x) => Object.assign({ min: x.min, passa: (passa && passa(x)) || 'sim' }, rende(x)))], so = (x) => ({ envio: { sobra: x.min * (x.preco - 50) } }), RL = [f(2, 97, 3), f(5, 94, 6)], plano = (o) => G.escolher(Object.assign({ hoje: 100, atacado: [f(2, 80), f(3, 78)], recomendado: RL, conta: real(so) }, o));
  assert.deepStrictEqual(plano(), { modo: 'minimo', porque: 'barato', faixas: RL, fora: [] }); assert.strictEqual(G.codigo(plano()), 'minimo|2:3,5:6');
  assert.deepStrictEqual([plano({ atacado: [f(2, 92), f(5, 89)] }) && 1, plano({ atacado: [f(2, 92.01), f(5, 89.01)] }), plano({ atacado: [f(2, 97), f(5, 89)] }) && 1], [1, null, 1], 'pelo menos 5% do preço, em alguma quantidade');
  /* fica como está: uma recomendada não paga, ou fica mais barata que a de hoje; o ML não recomenda, ou não foi lido; o de hoje sem preço */
  assert.deepStrictEqual([plano({ conta: real(so, (x) => (x.preco === 94 ? 'nao' : 'sim')) }), plano({ conta: real(so, (x) => (x.preco === 94 ? 'nao_sei' : 'sim')) }), plano({ atacado: [f(2, 80), f(5, 95)] }), plano({ recomendado: [] }), plano({ recomendado: undefined }), plano({ atacado: [f(2, 80), f(3, null)] }), plano({ atacado: [f(9, 60)] })], Array(7).fill(null));
  /* só se o pedido rende mais, em toda entrega: o degrau do frete pode comer a diferença; e o que não se sabe não propõe */
  const flex = (m) => (x) => ({ envio: { sobra: x.preco }, flex: m(x) }); assert.deepStrictEqual([plano({ conta: real(flex((x) => ({ sobra: x.preco }))) }) && 1, plano({ conta: real(flex((x) => ({ sobra: -x.preco }))) }), plano({ conta: real(flex(() => ({ sobra: 7 }))) }), plano({ conta: real(flex(() => ({ falta: ['x'] }))) }), plano({ conta: real(flex((x) => ({ falta: ['x'], pior: { sobra: x.preco } }))) }) && 1, plano({ conta: real(() => ({})) })], [1, null, null, null, 1, null]);
  assert.strictEqual(plano({ conta: real(flex((x) => (x.preco === 80 ? { falta: ['x'] } : { sobra: x.preco }))) }), null, 'não se sabe quanto rende hoje');
  assert.strictEqual(plano({ atacado: [f(2, 80), f(5, 95)], conta: real((x) => ({ envio: { sobra: { 80: 5, 97: 10, 95: 8, 94: 9 }[x.preco] } })) }), null, 'não baixa o preço de nenhuma quantidade, nem rendendo mais');
  /* dois SKUs: em todos */
  const c = (b) => (l) => [real(so)(l)[0], real(b)(l)[0]]; assert.deepStrictEqual([plano({ conta: c(so) }) && 1, plano({ conta: c((x) => ({ envio: { sobra: -x.preco } })) })], [1, null]);
  /* a quantidade recomendada que hoje não tem desconto não é comparada */
  assert.strictEqual(plano({ atacado: [f(5, 80)] }).porque, 'barato'); }

/* ═══ C ═══ */
const tar = (p, flex) => { const fixo = flex && p < 79 ? 6.65 : 0; return { listing_type_id: 'gold_special', sale_fee_amount: cent(p * 0.12 + fixo), sale_fee_details: { percentage_fee: 12, fixed_fee: fixo } }; };
const an = (o) => Object.assign({ id: 'MLB10001', titulo: 'x', categoria: 'MLB1', tipo: 'gold_special', logistica: 'cross_docking', frete_gratis: false, flex: true, foto: null, skus: ['A'], sem_sku: 0, estoque: 60, preco: 45, preco_cheio: null }, o);
function linhas(a, at, rec, o) { const x = Object.assign({ custo: { A: 14, B: 14 }, peso: { A: { peso_g: 300, vendas: 3, de_acordo: 3, tabela: 'comum' } }, min: 10 }, o), tarifas = {}; for (const p of [a.preco].concat(at, rec || []).map((q) => (q.preco ? q.preco : q))) for (const g of [undefined, 'self_service']) if (!(x.semFlex && g)) tarifas[L.chaveTarifa(Object.assign({}, a, { preco: p }), g)] = tar(p, g);
  return M.linhas({ foto: { site: 'MLB', nivel: '5_green', anuncios: [a], tarifas, pesos: x.peso, nao_lidos: [], atacado: { [a.id]: at }, ...(rec ? { recomendado: { [a.id]: rec } } : {}) }, custo: (s) => x.custo[s] || null, aliquota: { valor: 10, fonte: 'painel' }, motoboy: 12, atacado_min: x.min }); }
let vistos = { sim: 0, nao: 0, depois: 0 };
for (const flex of [true, false]) for (const custo of flex ? [8, 12, 16, 20, 24] : [20, 21, 22, 23, 24, 25, 26]) for (const preco of [24.7, 33, 38, 41.4]) for (const min of [0, 10, 20]) {
  const x = linhas(an({ flex }), [f(2, preco), f(7, cent(preco - 0.5))], null, { custo: { A: custo }, min })[0]; for (const [i, q] of x.atacado.entries()) {
    const p = q.preco, ate = q.ate == null ? 60 : q.ate, base = { preco: p, custo, aliquota: { valor: 10, fonte: 'painel' }, tipo: 'gold_special', pesoG: [101, 300].map(() => null) }, peso = [1, 300]; let em = null;
    for (let n = q.min; n <= ate && em == null; n++) { const e = Object.assign({}, base, { quantidade: n, pesoG: peso }), a = A.margemNoAtacado(Object.assign({ logistica: 'cross_docking', nivel: '5_green', especial: false, resposta: tar(p) }, e)), b = A.margemNoAtacadoFlex(Object.assign({ motoboy: 12, frete_gratis: false, resposta: tar(p, true) }, e)); assert.ok(a.ok && b.ok, JSON.stringify([a, b])); for (const y of flex ? [a, b] : [a]) if (y.mc < 0 || y.mc < min / 100 * n * p - 1e-9) em = n; }
    assert.deepStrictEqual([q.passa, q.passa_em], [em == null ? 'sim' : 'nao', em], JSON.stringify({ custo, preco, min, i })); vistos[q.passa]++; if (em > q.min) vistos.depois++; } }
assert.ok(vistos.sim > 20 && vistos.nao > 20 && vistos.depois > 0, JSON.stringify(vistos));
{ const x = linhas(an(), [f(2, 38)], null)[0].atacado[0]; assert.strictEqual(x.margem, Math.min(x.envio.sobra_pct, x.flex.sobra_pct), 'a margem é a da pior entrega'); assert.strictEqual(linhas(an(), [f(2, 38)], null, { semFlex: true })[0].atacado[0].passa, 'nao_sei', 'sem a tarifa do Flex não se sabe'); assert.strictEqual(linhas(an(), [f(2, 38)], null, { semFlex: true, custo: { A: 40 } })[0].atacado[0].passa, 'nao', 'uma entrega que perde já basta'); assert.ok(!('passa' in linhas(an(), [f(2, 38)], null, { min: null })[0].atacado[0])); }
/* só falta saber a tabela do frete: vale a mais cara, e ela é dita */
{ const sem = linhas(an({ flex: false }), [f(6, 38)], null, { peso: { A: { peso_g: 300, vendas: 3, de_acordo: 3, tabela: null } } })[0].atacado[0], duas = ['comum', 'especial'].map((tabela) => linhas(an({ flex: false }), [f(6, 38)], null, { peso: { A: { peso_g: 300, vendas: 3, de_acordo: 3, tabela } } })[0].atacado[0].envio.sobra); assert.notStrictEqual(duas[0], duas[1]); assert.deepStrictEqual([!!sem.envio.falta, sem.envio.pior.sobra, sem.passa], [true, Math.min(...duas), 'sim']); }

/* ═══ D ═══ a tabela é do anúncio: com variações, a faixa tem que pagar em todas; com uma sem SKU, não se sabe */
{ const R2 = [f(2, 42.75, 5), f(5, 41.4, 8)], v = (o, a) => linhas(an(Object.assign({ skus: ['A', 'B'] }, a)), [f(2, 24)], R2, Object.assign({ peso: { A: { peso_g: 300, vendas: 3, de_acordo: 3, tabela: 'comum' }, B: { peso_g: 300, vendas: 3, de_acordo: 3, tabela: 'comum' } } }, o)).filter((x) => x.sku).map((x) => x.plano_atacado && G.codigo(x.plano_atacado));
  assert.deepStrictEqual([v(), v({ custo: { A: 14, B: 40 } }), v({}, { sem_sku: 1 }), v({ custo: { A: 14 } })], [['minimo|2:5,5:8', 'minimo|2:5,5:8'], ['tira|', 'tira|'], [undefined, undefined], ['tira|', 'tira|']]);
  const p = linhas(an(), [f(2, 24)], R2)[0].plano_atacado; assert.deepStrictEqual([p.faixas.map((q) => [q.min, q.pct, q.passa, q.envio.sobra > 0]), p.fora], [[[2, 5, 'sim', true], [5, 8, 'sim', true]], []]); assert.strictEqual(linhas(an(), [f(2, 24)], null)[0].plano_atacado.modo, 'nao_sei'); }

fs.rmSync(d, { recursive: true, force: true });
console.log('ok — a regra do atacado: a quantidade só fica se paga a mínima em toda entrega e até a próxima faixa; o resto sai, e se nenhuma paga o anúncio fica sem atacado');
