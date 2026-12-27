'use strict';
/* 25/12/2026 — o lucro quando quem entrega é o nosso motoboy (lib/margem-no-flex). O dono: "deixar claro ali qto seria nosso lucro se o envio não
   fosse pelo mktp, mas sim FLEX". As contas foram feitas à mão. */
const assert = require('assert');
const F = require('../lib/margem-no-flex'), MARGEM = require('../lib/margem-do-produto'), R = require('../lib/tarifa-canal-regra'), MAG = require('../lib/magalu-cobrancas');
const AL = { valor: 10, fonte: 'painel' }, E = (o) => Object.assign({ preco: 100, custo: 30, aliquota: AL, motoboy: 9 }, o);

/* o motoboy da ⚙️: o salvo (zero vale: a loja não paga entrega); vazio ou torto, o padrão do dono */
const mb = (f) => ['ml', 'shopee', 'magalu'].map((c) => F.motoboyDe(f, c));
assert.deepStrictEqual([mb(null), mb({}), mb({ ml: 10, shopee: 8.5, magalu: 0, outros: 7 }), mb({ geral: 11 }), mb({ shopee: '', geral: 11 }), mb({ ml: null, shopee: 'x', magalu: -1 }), mb({ ml: '13' }), F.motoboyDe({}, 'tiktok')],
  [[12, 9, 12], [12, 9, 12], [10, 8.5, 0], [12, 9, 12], [12, 9, 12], [12, 9, 12], [13, 9, 12], null]);
/* o mesmo padrão do dashboard: dois lugares com valores diferentes seriam duas margens pra mesma venda */
{ const h = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib/checkout/painel/dashboard.html'), 'utf8'), d = /const DEFAULT_FLEX = (\{[^}]*\});/.exec(h), { outros, ...canais } = Function('return ' + d[1])(); assert.deepStrictEqual(canais, F.PADRAO); assert.strictEqual(outros, 9);
  const f = /const flexDe = ck => \{[\s\S]*?\n\};/.exec(h)[0], de = (flex) => Function('CFG', 'DEFAULT_FLEX', f + ' return ["ml","shopee","magalu","amazon"].map(flexDe);')({ flex }, Function('return ' + d[1])()); assert.deepStrictEqual([de({}), de({ outros: 5, magalu: 15 }), de({ geral: 7 })], [[12, 9, 12, 9], [12, 9, 15, 5], [12, 9, 12, 7]]);
  for (const flex of [{}, { geral: 4 }, { geral: 4, shopee: 10 }, { ml: 0, outros: 5 }]) assert.deepStrictEqual(mb(flex), de(flex).slice(0, 3), 'a calculadora usa o motoboy que a ⚙️ mostra (Codex #1940): ' + JSON.stringify(flex)); }

/* Shopee: 100 − 30 − 34,49 − (9 − 8) − 10 */
assert.deepStrictEqual(F.naShopee(E(), 34.49), { ok: true, preco: 100, custo: 30, mc: [24.51], mc_pct: [24.51], tarifa: 34.49, frete: [1], imposto: [10], motoboy: 9, repasse: [8], explica: 'motoboy R$ 9,00 − R$ 8,00 que a Shopee devolve' });
assert.deepStrictEqual([F.naShopee(E({ motoboy: 5 }), 34.49).frete, F.naShopee(E({ motoboy: 5 }), 34.49).mc], [[-3], [28.51]], 'motoboy mais barato que o repasse: sobra');
/* Magalu (Vapt), a política que o dono trouxe em 26/12/2026: até R$ 79 ele devolve de 9,90 a 16,90, pela distância; acima, 4,90. "o flex da magalu dá prejuízo?": o disco dele,
   34,90 − 8,16 − 10,17 − 5,12 (14,68%) − 12 = −0,55, mais o reembolso = 9,35 a 16,35 */
{ const disco = F.noMagalu({ preco: 34.9, custo: 8.16, aliquota: { valor: 14.68, fonte: 'painel' }, motoboy: 12 }, 10.17);
  assert.deepStrictEqual([disco.ok, disco.mc, disco.frete, disco.repasse, disco.imposto, disco.explica, disco.aproximado], [true, [9.35, 16.35], [2.1, -4.9], [9.9, 16.9], [5.12], 'motoboy R$ 12,00 − R$ 9,90 a R$ 16,90 que o Magalu devolve, conforme a distância, na entrega no prazo', undefined]);
  assert.ok(disco.mc_pct[0] === 26.79 && disco.mc_pct[1] === 46.85, JSON.stringify(disco.mc_pct));
  const m = F.noMagalu(E({ motoboy: 12 }), 19.8); assert.deepStrictEqual([m.mc, m.mc_pct, m.frete, m.repasse, m.explica], [[33.1], [33.1], [7.1], [4.9], 'motoboy R$ 12,00 − R$ 4,90 que o Magalu devolve na entrega no prazo'], '100 − 30 − 19,80 − 10 − 7,10');
  assert.deepStrictEqual([78.99, 79, 79.01, 300].map((preco) => F.noMagalu(E({ motoboy: 12, preco }), 16.69).repasse), [[9.9, 16.9], [9.9, 16.9], [4.9], [4.9]], 'até R$ 79 inclusive, o cheio');
  /* motoboy zerado: quem entrega é o Magalu, "sem custo e sem reembolso" */
  for (const preco of [50, 100]) { const z = F.noMagalu(E({ motoboy: 0, preco }), 19.8); assert.deepStrictEqual([z.frete, z.repasse, z.explica], [[0], [], 'no Vapt o Magalu paga o motoboy (R$ 0,00 na ⚙️)']); }
  /* a tabela, como está na página */
  assert.deepStrictEqual([MAG.VAPT_REEMBOLSO, [0.01, 79, 79.01].map(MAG.reembolsoVapt), [0, -1, NaN, null, '50'].map(MAG.reembolsoVapt)], [{ ate: 79, por_distancia: [{ ate_km: 5, valor: 9.9 }, { ate_km: 10, valor: 14.9 }, { ate_km: null, valor: 16.9 }], acima: 4.9, dias: 10 }, [[9.9, 16.9], [9.9, 16.9], [4.9]], [null, null, null, null, null]]);
  /* (Codex #1940) a tarifa por item incerta é incerta no envio próprio também */
  assert.deepStrictEqual([F.noMagalu(E({ motoboy: 12, preco: 50, custo: 10 }), 12.4, 'tarifa de R$ 5').aproximado, F.noMagalu(E({ motoboy: 12 }), 19.8, 'tarifa de R$ 5').aproximado], ['tarifa de R$ 5', 'tarifa de R$ 5']); }
/* ML abaixo de R$ 79: 34,90 − 9,90 − 10,76 − 12 + 7,99 (ou 9,99: até 0,5 kg) − 3,49 − o imposto sobre o frete que o comprador paga (0,80 ou 1,00) */
{ const x = (o) => F.noML(E(Object.assign({ preco: 34.9, custo: 9.9, motoboy: 12, pesoG: 360, tipo: 'gold_special', resposta: { sale_fee_amount: 10.76 } }, o)));
  assert.deepStrictEqual(x(), { ok: true, preco: 34.9, custo: 9.9, mc: [5.94, 7.74], mc_pct: [17.02, 22.18], tarifa: 10.76, frete: [4.01, 2.01], imposto: [4.29, 4.49], motoboy: 12, repasse: [7.99, 9.99], explica: 'motoboy R$ 12,00 − R$ 7,99 a R$ 9,99 que o ML paga, conforme a distância' }); assert.deepStrictEqual([x({ pesoG: 900 }).repasse, x({ pesoG: null })], [[8.99, 10.99], { ok: false, falta: ['o peso no Bling'] }]);
  for (const [i, m] of x().mc.entries()) assert.strictEqual(Math.round((34.9 - 9.9 - 10.76 - x().frete[i] - x().imposto[i]) * 100) / 100, m, 'as parcelas mostradas somam o lucro mostrado');
  assert.deepStrictEqual([x({ preco: 100, custo: 30, resposta: { sale_fee_amount: 11.5 } }).mc, x({ preco: 100, custo: 30, resposta: { sale_fee_amount: 11.5 } }).explica], [[37.3], 'motoboy R$ 12,00 − R$ 0,80 que o ML paga']); }
/* sem alguma parcela não há número */
for (const [f, o] of [[F.naShopee, { motoboy: null }], [F.noMagalu, { motoboy: undefined }], [F.noML, { motoboy: NaN }], [F.naShopee, { custo: null }], [F.noMagalu, { aliquota: {} }], [F.noML, { resposta: null, tipo: 'gold_pro' }]]) { const x = f(E(o), 10); assert.ok(x.ok === false && x.falta.length === 1 && x.mc === undefined, JSON.stringify(x)); }

/* na calculadora: a tarifa do Flex é perguntada ao ML à parte, só quando a conta é de um preço; e quem falhou diz por quê */
(async () => {
  const ped = []; let semFlex = false;
  const pedirML = async (c) => { ped.push(c); if (c === '/users/me') return { corpo: { id: 1, site_id: 'MLB', seller_reputation: { level_id: '5_green' } } }; if (/search/.test(c)) return { corpo: { results: [], paging: { total: 0 } } };
    const fx = /self_service/.test(c); if (fx && semFlex) return { erro: 'HTTP 500' }; const p = Number(/price=([\d.]+)/.exec(c)[1]), pct = /gold_pro/.test(c) ? 16.5 : 11.5, fixo = fx && p < 79 ? 6.75 : 0; return { corpo: { sale_fee_amount: Math.round((p * pct / 100 + fixo) * 100) / 100, sale_fee_details: { percentage_fee: pct, fixed_fee: fixo } } }; };
  const c = MARGEM.criar({ pedirML }), base = { sku: 'A', categoriaML: 'MLB1', custo: 9.9, pesoG: 360, aliquota: AL, dia: '2026-12-25', lojaMagalu: { contrato: 14.8 } }, motoboy = { ml: 12, shopee: 9, magalu: 12 }, precos = { ml: 34.9, shopee: 100, tiktok: 31.9, magalu: 77.4 };
  let r = (await c.doProduto(Object.assign({ precos, motoboy }, base))).canais;
  assert.deepStrictEqual([r.ml.classico.flex.mc, r.ml.premium.flex.mc, r.shopee.mc, r.shopee.flex.mc, r.magalu.mc, r.magalu.flex.mc, 'flex' in r.tiktok], [[5.94, 7.74], [4.19, 5.99], 46.1, [45.1], 40.2, [41.2, 48.2], false], 'Magalu a 77,40: 77,40 − 9,90 − 11,46 − 5 − 7,74 = 43,30, menos 3,10 (os 4%) ou menos os 12 do motoboy mais o que o Magalu devolve');
  assert.strictEqual(ped.filter((x) => /self_service/.test(x)).length, 2);
  assert.deepStrictEqual([r.magalu.flex.aproximado, r.magalu.aproximado], ['tarifa de R$ 5,00 por item (é R$ 5,00 ou R$ 5,50, pela categoria no Magalu)', 'tarifa de R$ 5,00 por item (é R$ 5,00 ou R$ 5,50, pela categoria no Magalu)'], 'a mesma dúvida nas duas contas');
  /* (Codex #1940) sem o peso o Magalu não fecha de R$ 79 pra cima, mas o envio próprio não depende dele; sem o contrato, nenhum dos dois */
  { const s = async (o) => (await c.doProduto(Object.assign({ precos: { magalu: 100 }, motoboy }, base, { pesoG: null }, o))).canais.magalu, a = await s(); assert.deepStrictEqual([a.ok, /o peso/.test(a.falta[0]), a.mc, a.flex.mc, a.flex.preco, a.flex.custo], [false, true, undefined, [53.2], 100, 9.9], '100 − 9,90 − 14,80 − 5 − 12 + 4,90 − 10');
    assert.deepStrictEqual([(await s({ lojaMagalu: {} })).flex, (await s({ motoboy: undefined })).flex], [undefined, undefined]); }
  /* o frete que já está na taxa aparece escrito */
  assert.deepStrictEqual([r.shopee.frete_texto, r.tiktok.frete_texto], ['cobre até R$ 30,00 do frete do comprador', 'R$ 1,91 do programa de envio']);
  assert.deepStrictEqual([79.99, 80, 199.99, 200].map((preco) => R.tarifaPelaRegra({ canal: 'shopee', preco, dia: '2026-12-25' }).frete_texto.match(/\d+,\d+/)[0]), ['20,00', '30,00', '30,00', '40,00']);
  semFlex = true; r = (await c.doProduto(Object.assign({ precos, motoboy }, base))).canais; assert.deepStrictEqual([r.ml.classico.ok, r.ml.classico.flex], [true, { ok: false, falta: ['a tarifa do Flex (HTTP 500)'] }], 'o Flex que falhou não derruba a conta do marketplace');
  ped.length = 0; r = (await c.doProduto(Object.assign({ precos }, base))).canais; assert.deepStrictEqual([ped.some((x) => /self_service/.test(x)), r.shopee.flex, r.magalu.flex, r.ml.classico.flex], [false, undefined, undefined, undefined], 'quem não manda o motoboy não recebe o Flex');
  ped.length = 0; await c.precoPelaMargem(Object.assign({ alvo: 30, canais: ['ml', 'shopee', 'magalu'], motoboy }, base)); assert.ok(ped.length && !ped.some((x) => /self_service/.test(x)), 'a busca do preço é pelo envio do marketplace: não gasta pergunta com o Flex');
  console.log('ok — o lucro no Flex: motoboy da ⚙️ (Magalu com o dele), o que cada marketplace devolve, "de … a …" no ML abaixo de R$ 79, e sem parcela não há número');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
