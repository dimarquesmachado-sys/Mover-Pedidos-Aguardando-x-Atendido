'use strict';
/* 27/12/2026 — o preço de ATACADO do Mercado Livre: quanto sobra do pedido de N unidades (lib/ml-margem-atacado.js; docs/ML-COBRANCAS.md, "Mais de uma unidade na
   mesma venda"). Um kit da AMBTotal saiu com prejuízo por ali, e a conta de uma unidade não via.
   O que se prova: UM frete, no valor TOTAL e no peso das N (e não N × o de uma); tarifa e custo N vezes; no Flex um motoboy, um repasse e o custo fixo por
   unidade; o peso que só se sabe pela faixa vira "de … a …" com o pior caso na frente; e o que falta não vira número. Os casos são vendas reais. */
const assert = require('assert');
const A = require('../lib/ml-margem-atacado');
const P = require('../lib/ml-margem-no-preco');

const resp = (tipo, valor, pct, fixo) => ({ listing_type_id: tipo, sale_fee_amount: valor, sale_fee_details: { percentage_fee: pct, fixed_fee: fixo } });
const AL = { valor: 10, fonte: 'painel' };
const coleta = (m) => A.margemNoAtacado(Object.assign({ aliquota: AL, tipo: 'gold_special', logistica: 'cross_docking', nivel: '5_green', especial: false }, m));
const flex = (m) => A.margemNoAtacadoFlex(Object.assign({ aliquota: AL, tipo: 'gold_special', motoboy: 12, pesoG: 240, frete_gratis: false }, m));

/* 1) as vendas reais: 4 × 10xE14 a R$ 58,30 (26/11) — frete 24,45, e não 4 × o de uma; 2 × CM5 a R$ 304,31 (08/12) — frete 91,95 */
{
  const r = coleta({ quantidade: 4, preco: 58.3, custo: 40, pesoG: 200, resposta: resp('gold_special', 6.7, 11.5, 0) });
  assert.deepStrictEqual([r.ok, r.nome, r.quantidade, r.preco, r.total], [true, 'Clássico', 4, 58.3, 233.2]);
  assert.deepStrictEqual(r.componentes, { custo: 160, tarifa: 26.8, frete: 24.45, imposto: 23.32 });
  assert.deepStrictEqual([r.mc, r.mc_pct, r.por_unidade, r.prejuizo, r.mc_ate, r.mc_ate_pct], [-1.37, -0.59, -0.34, true, null, null]);
  assert.deepStrictEqual(r.frete, [24.45, 24.45]); assert.deepStrictEqual(r.avisos, []);
  /* a venda comum paga por unidade: a conta de uma, quatro vezes, é outra */
  assert.notStrictEqual(P.freteDaTabela({ pesoG: 200, preco: 58.3, nivel: '5_green', especial: false, logistica: 'cross_docking' }).valor * 4, 24.45);
  const c = coleta({ quantidade: 2, preco: 304.31, custo: 157.04, pesoG: 10000, resposta: resp('gold_special', 33.47, 11, 0) });
  assert.deepStrictEqual(c.componentes, { custo: 314.08, tarifa: 66.94, frete: 91.95, imposto: 60.86 });
  assert.deepStrictEqual([c.mc, c.mc_pct, c.prejuizo], [74.79, 12.29, false]);   /* a margem que o dashboard mostra dessa venda */
  const k = (n, preco, pesoG) => coleta({ quantidade: n, preco, custo: 1, pesoG, resposta: resp('gold_special', 1, 11.5, 0) }).componentes.frete;
  assert.deepStrictEqual([k(20, 10.5, 240), k(3, 10.6, 240), k(2, 10.7, 240), k(6, 19.25, 450), k(2, 265.52, 9000), k(2, 298.2, 8000)], [32.45, 7.15, 6.95, 19.15, 91.95, 79.35]);
}
/* 2) o peso pela faixa: "de … a …", com o MAIOR na frente; o prejuízo é o do pior caso */
{
  const r = coleta({ quantidade: 4, preco: 58.3, custo: 38, pesoG: [100, 300], resposta: resp('gold_special', 6.7, 11.5, 0) });
  assert.ok(r.frete[0] < 24.45 && r.frete[1] > 24.45 && r.componentes.frete === r.frete[1]);
  assert.ok(r.mc_ate > r.mc && Math.round((r.mc_ate - r.mc) * 100) === Math.round((r.frete[1] - r.frete[0]) * 100) && r.mc_ate_pct > r.mc_pct);
  const m = coleta({ quantidade: 4, preco: 58.3, custo: 39.5, pesoG: [100, 300], resposta: resp('gold_special', 6.7, 11.5, 0) });
  assert.ok(m.mc < 0 && m.mc_ate > 0 && m.prejuizo === true);
  /* fração de centavo no custo: conta no total */
  assert.strictEqual(coleta({ quantidade: 30, preco: 12.9, custo: 4.333, pesoG: 240, resposta: resp('gold_special', 1.48, 11.5, 0) }).componentes.custo, 129.99);
}
/* 3) a logística e a reputação mandam no frete; o que a tabela avisa chega */
{
  const e = { quantidade: 4, preco: 58.3, custo: 40, pesoG: 200, resposta: resp('gold_special', 6.7, 11.5, 0) };
  assert.ok(coleta(Object.assign({}, e, { nivel: '1_red' })).componentes.frete > 24.45);
  assert.strictEqual(coleta(Object.assign({}, e, { logistica: 'fulfillment' })).componentes.frete, 24.45);
  assert.ok(coleta(Object.assign({}, e, { especial: undefined })).avisos.some((a) => /categoria é especial/.test(a)));
  assert.ok(coleta(Object.assign({}, e, { resposta: resp('gold_special', 9, 11.5, 0) })).avisos.some((a) => /vale o total do ML/.test(a)));
  assert.ok(coleta(Object.assign({}, e, { especial: true })).componentes.frete !== 24.45);
}
/* 4) falta = sem número, e diz o quê */
{
  const e = { quantidade: 4, preco: 58.3, custo: 40, pesoG: 200, resposta: resp('gold_special', 6.7, 11.5, 0) }, falta = (m) => { const r = coleta(Object.assign({}, e, m)); assert.ok(r.ok === false && r.mc === undefined && r.total === undefined, JSON.stringify(m)); return r.falta; };
  for (const q of [1, 0, 2.5, null, '4', A.MAX_UNIDADES + 1]) assert.deepStrictEqual(falta({ quantidade: q }), ['quantidade']);
  for (const c of [0, null, undefined, NaN]) assert.deepStrictEqual(falta({ custo: c }), ['custo']);
  for (const a of [null, { valor: 10 }, { valor: 0, fonte: 'painel' }, { valor: 10, fonte: 'chute' }]) assert.deepStrictEqual(falta({ aliquota: a }), ['aliquota_do_mes']);
  assert.deepStrictEqual(falta({ resposta: null }), ['tarifa (o_ml_nao_respondeu_a_tarifa)']);
  assert.deepStrictEqual(falta({ resposta: resp('gold_pro', 9, 16.5, 0) }), ['tarifa (a_resposta_e_de_outro_tipo_de_anuncio)']);
  for (const g of [null, 0, [300, 100], [100], [null, 300]]) assert.deepStrictEqual(falta({ pesoG: g }), ['frete (sem_o_peso_da_embalagem)']);
  assert.deepStrictEqual(falta({ volumoso: true }), ['frete (produto_volumoso_nao_tem_o_frete_unico)']);
  assert.deepStrictEqual(falta({ nivel: null }), ['frete (reputacao_nao_informada)']);
  assert.deepStrictEqual(falta({ logistica: 'self_service' }), ['frete (flex_fica_pra_depois)']);
  assert.deepStrictEqual(falta({ preco: null }), ['preco', 'tarifa (preco_invalido)']);
  assert.deepStrictEqual(coleta({ quantidade: 4 }).falta, ['preco', 'custo', 'tarifa (preco_invalido)', 'frete (sem_o_peso_da_embalagem)']);
  assert.ok(A.margemNoAtacado().ok === false && A.margemNoAtacadoFlex(null).ok === false);
}
/* 5) o FLEX: 5 lâmpadas a R$ 12,90 (21/12) — a comissão da venda foi 41,90 = 5 × 8,38 (o fixo é por unidade); um motoboy e um repasse */
{
  const r = flex({ quantidade: 5, preco: 12.9, custo: 4, resposta: resp('gold_special', 8.38, 16.5, 6.25) });
  assert.strictEqual(r.ok, true); assert.deepStrictEqual(r.repasse, [8.99, 10.99]);   /* 5 × 240 g = pacote de 1,2 kg: a faixa do peso é a do pacote */
  assert.deepStrictEqual(r.componentes, { custo: 20, tarifa: 41.9, motoboy: 12, imposto: 7.35 });   /* 10% de 64,50 + 10% do frete que o comprador pagou (8,99) */
  /* 64,50 − 20 − 41,90 − 12 + 8,99 − 7,35 = −7,76; na entrega distante, + 10,99 − 7,55 = −5,96 */
  assert.deepStrictEqual([r.mc, r.mc_ate, r.por_unidade, r.prejuizo, r.mc_pct, r.mc_ate_pct], [-7.76, -5.96, -1.55, true, -12.03, -9.24]);
  assert.ok(!r.nao_inclui.includes('motoboy do Flex') && r.nao_inclui.includes('Ads'));
  /* com o frete grátis o comprador não paga: o imposto não pega no repasse */
  assert.strictEqual(flex({ quantidade: 5, preco: 12.9, custo: 4, frete_gratis: true, resposta: resp('gold_special', 8.38, 16.5, 6.25) }).componentes.imposto, 6.45);
  /* a faixa é a do preço de UMA: 6 × R$ 19,90 = R$ 119,40 recebeu a tarifa inteira (10,89, 06/12) */
  assert.deepStrictEqual(flex({ quantidade: 6, preco: 19.9, custo: 4, pesoG: 120, resposta: resp('gold_special', 9.93, 16.5, 6.65) }).repasse, [8.99, 10.99]);
  /* peso na faixa: do pacote mais leve e perto ao mais pesado e distante */
  assert.deepStrictEqual(flex({ quantidade: 2, preco: 19.9, custo: 4, pesoG: [100, 300], resposta: resp('gold_special', 9.93, 16.5, 6.65) }).repasse, [7.99, 10.99]);
}
/* 6) no Flex, de R$ 79 a unidade pra cima: 10%, só o menor valor, e o peso é o das duas (2 luminárias de 3,5 kg = pacote acima de 5 kg) */
{
  const r = flex({ quantidade: 2, preco: 137.9, custo: 60, pesoG: 3500, resposta: resp('gold_special', 15.86, 11.5, 0) });
  assert.deepStrictEqual(r.repasse, [1.2, 1.2]);
  assert.deepStrictEqual([r.mc, r.mc_ate, r.componentes.imposto], [85.7, null, 27.58]);   /* 275,80 − 120 − 31,72 − 12 + 1,20 − 27,58 */
  /* sem o peso ainda dá (são centavos): vale o do pacote leve; abaixo de R$ 79 o peso faz falta */
  assert.deepStrictEqual(flex({ quantidade: 2, preco: 137.9, custo: 60, pesoG: null, resposta: resp('gold_special', 15.86, 11.5, 0) }).repasse, [0.8, 0.8]);
  assert.deepStrictEqual(flex({ quantidade: 2, preco: 78.99, custo: 30, pesoG: null, resposta: resp('gold_special', 9, 11.5, 0) }).falta, ['peso_do_flex']);
  assert.deepStrictEqual(flex({ quantidade: 2, preco: P.PISO_FLEX, custo: 30, resposta: resp('gold_special', 9.09, 11.5, 0) }).repasse, [0.8, 0.8]);
  for (const m of [null, undefined, -1, NaN]) assert.deepStrictEqual(flex({ quantidade: 2, preco: 137.9, custo: 60, motoboy: m, resposta: resp('gold_special', 15.86, 11.5, 0) }).falta, ['motoboy']);
  assert.strictEqual(flex({ quantidade: 2, preco: 137.9, custo: 60, motoboy: 0, resposta: resp('gold_special', 15.86, 11.5, 0) }).componentes.motoboy, 0);
}
/* 7) quem recebe pode mexer na lista sem estragar a da casa */
{ const r = flex({ quantidade: 2, preco: 137.9, custo: 60, resposta: resp('gold_special', 15.86, 11.5, 0) }); r.nao_inclui.push('x'); const c = coleta({ quantidade: 4, preco: 58.3, custo: 40, pesoG: 200, resposta: resp('gold_special', 6.7, 11.5, 0) }); c.nao_inclui.push('x'); assert.ok(!P.NAO_INCLUI.includes('x')); }
console.log('✅ ml-margem-atacado: um frete no total, tarifa por unidade, Flex com um motoboy, e o que falta não vira número');
