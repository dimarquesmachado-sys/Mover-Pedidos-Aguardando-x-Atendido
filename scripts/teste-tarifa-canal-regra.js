'use strict';
/* 24/12/2026 — a tarifa do canal pela regra oficial (lib/tarifa-canal-regra.js), a 1ª peça da calculadora de margem da
   Esteira. O dono: "Acessa as páginas oficiais de comissão ué. E se baseia no dashboard pra ver se batem."
   OS PARES ABAIXO SÃO VENDAS REAIS da AMBTotal (01 a 20/12/2026, lidas pelo conector de leitura): preço do item, unidades
   do pedido e a comissão que o canal cobrou. A regra tem que dar o MESMO centavo — é o que separa tabela conferida de
   tabela copiada. Mudou a tabela de um canal: vigência nova na peça e pares novos aqui. */
const assert = require('assert');
const T = require('../lib/tarifa-canal-regra');
const DIA = '2026-12-15';
/* a AMBTotal (de onde vêm os pares) TEM o seguro de envio do vendedor da Shopee: os pares reais são com ele */
const t = (canal, preco, unidades, dia) => T.tarifaPelaRegra({ canal, preco, unidades, dia: dia || DIA, seguro_envio: true });
const semSeguro = (canal, preco, unidades) => T.tarifaPelaRegra({ canal, preco, unidades, dia: DIA });

/* [preço do item, unidades, comissão real do pedido] */
const SHOPEE = [
  [12.9, 1, 7.57], [12.9, 2, 14.65], [12.9, 3, 21.73], [12.9, 4, 28.81], [12.9, 5, 35.89], [12.9, 6, 42.97],
  [19.9, 1, 8.97], [24.9, 1, 9.97], [29.9, 1, 10.97], [29.9, 2, 21.45], [49.9, 1, 14.97], [59.9, 1, 16.97], [79.9, 1, 20.97],
  [99.9, 1, 30.48], [99.9, 2, 60.46], [149.9, 1, 41.48], [177.9, 1, 45.4], [187.9, 1, 46.8],
  [297.9, 1, 68.2], [337.9, 1, 73.8], [337.9, 2, 147.1], [377.9, 1, 79.4]
];
for (const [p, u, real] of SHOPEE) {
  const r = t('shopee', p, u);
  assert.ok(r.ok && r.valor === real, 'Shopee R$ ' + p + ' × ' + u + ': a venda pagou ' + real + ', a regra deu ' + r.valor);
  assert.strictEqual(Math.round(r.partes.reduce((a, x) => a + x.valor, 0) * 100), Math.round(r.valor * 100), 'as partes somam o valor');
}
const TIKTOK = [[12.9, 1, 6.06], [12.9, 3, 18.19], [17.9, 1, 6.86], [17.9, 2, 13.73], [297.9, 1, 41.74], [377.9, 1, 51.34]];
for (const [p, u, real] of TIKTOK) {
  const r = t('tiktok', p, u);
  assert.ok(r.ok && r.valor === real, 'TikTok R$ ' + p + ' × ' + u + ': a venda pagou ' + real + ', a regra deu ' + r.valor);
}

/* as viradas de faixa (o centavo que muda a regra) */
assert.strictEqual(t('shopee', 79.99, 1).valor, 20.99);          /* 20% + 4,50 + 0,49 */
assert.strictEqual(t('shopee', 80, 1).valor, 27.69);             /* 14% + 16 + 0,49 */
assert.strictEqual(t('shopee', 99.99, 1).valor, 30.49);
assert.strictEqual(t('shopee', 100, 1).valor, 34.49);            /* 14% + 20 + 0,49 */
assert.strictEqual(t('shopee', 199.99, 1).valor, 48.49);
assert.strictEqual(t('shopee', 200, 1).valor, 54.49);            /* 14% + 26 + 0,49 */
assert.strictEqual(t('tiktok', 49.99, 1).valor, 12);             /* 10% + 4 + 6% */
assert.strictEqual(t('tiktok', 50, 1).valor, 12);                /* 6% + 6 + 6% — a virada não muda o total em R$ 50 */
assert.strictEqual(t('tiktok', 50, 1).partes[1].valor, 6);
assert.strictEqual(t('tiktok', 49.99, 1).partes[1].valor, 4);

/* o seguro de envio do vendedor da Shopee é UMA vez por pedido (não por item); o fixo por item multiplica */
{
  const um = t('shopee', 12.9, 1), dois = t('shopee', 12.9, 2);
  const SEG = 'seguro de envio do vendedor (por pedido)';
  assert.strictEqual(um.partes.find((x) => x.nome === SEG).valor, 0.49);
  assert.strictEqual(dois.partes.find((x) => x.nome === SEG).valor, 0.49);
  /* É DA LOJA, não do canal (lib/shopee-escrow.js: "Na Girassol esse campo vem SEMPRE zero"): sem a loja dizer que tem,
     fica FORA da conta — e a resposta diz que ficou */
  const g1 = semSeguro('shopee', 12.9, 1), g2 = semSeguro('shopee', 337.9, 2);
  assert.strictEqual(g1.valor, 7.08);                             /* 20% + 4,50 */
  assert.strictEqual(g2.valor, 146.61);                           /* 14% de 675,80 + 2 × 26 */
  assert.ok(!g1.partes.some((x) => /seguro/.test(x.nome)) && g1.nao_inclui.some((x) => /seguro de envio do vendedor \(R\$ 0,49 por pedido/.test(x)));
  assert.ok(!um.nao_inclui.some((x) => /seguro/.test(x)), 'com o seguro na conta, ele não aparece como fora');
  for (const v of [false, 'true', 1, null, undefined]) assert.strictEqual(T.tarifaPelaRegra({ canal: 'shopee', preco: 12.9, dia: DIA, seguro_envio: v }).valor, 7.08, 'seguro_envio ' + v + ' não liga o seguro');
  assert.strictEqual(semSeguro('tiktok', 12.9, 1).valor, t('tiktok', 12.9, 1).valor, 'o seguro é só da Shopee');
  assert.ok(!semSeguro('tiktok', 12.9, 1).nao_inclui.some((x) => /seguro/.test(x)));
  assert.strictEqual(dois.partes.find((x) => x.nome === 'fixo por item').valor, 9);
  assert.strictEqual(dois.por_unidade, 7.33);
  assert.strictEqual(dois.pct_do_valor, 56.8);                   /* 14,65 de 25,80 */
  assert.strictEqual(um.pct_do_valor, 58.7);
  assert.strictEqual(um.preco_ref, 12.9);
  { const f = (canal, preco) => T.tarifaPelaRegra({ canal, preco, dia: '2026-12-25' }).faixa; assert.deepStrictEqual([79.99, 80, 99.99, 100, 199.99, 200].map((p) => f('shopee', p)), ['até R$ 79,99', 'R$ 80,00 a R$ 99,99', 'R$ 80,00 a R$ 99,99', 'R$ 100,00 a R$ 199,99', 'R$ 100,00 a R$ 199,99', 'de R$ 200,00 pra cima']); assert.deepStrictEqual([f('tiktok', 49.99), f('tiktok', 50)], ['até R$ 49,99', 'de R$ 50,00 pra cima']); }
  assert.ok(!t('tiktok', 12.9, 1).partes.some((x) => /seguro/.test(x.nome)), 'o TikTok não tem seguro por pedido');
}

/* abaixo de R$ 9 na Shopee: o fixo é metade do preço — e a resposta AVISA que nenhuma venda conferiu */
{
  const r = t('shopee', 5, 2);
  assert.strictEqual(r.valor, 7.49);                              /* 20% de 10 + 2 × 2,50 + 0,49 */
  assert.ok(r.avisos.length === 1 && /metade do preço/.test(r.avisos[0]));
  assert.strictEqual(t('shopee', 9, 1).valor, 6.79);              /* de R$ 9 em diante: 20% + 4,50 + 0,49, sem aviso */
  assert.deepStrictEqual(t('shopee', 9, 1).avisos, []);
}

/* o teto da taxa de envio do TikTok só decide acima de R$ 833: aí a resposta avisa que o teto não foi conferido */
{
  const r = t('tiktok', 1000, 1);
  assert.strictEqual(r.valor, 116);                               /* 6% + 6 + teto de 50 */
  assert.ok(r.avisos.length === 1 && /teto/.test(r.avisos[0]));
  assert.strictEqual(t('tiktok', 1000, 2).valor, 232);            /* o teto é por item */
  assert.deepStrictEqual(t('tiktok', 800, 1).avisos, []);
  assert.strictEqual(t('tiktok', 800, 1).valor, 102);             /* 48 + 6 + 48 */
}

/* a resposta diz de onde veio, como foi conferida e o que NÃO inclui */
{
  const r = t('shopee', 100, 1);
  assert.ok(/seller\.shopee\.com\.br/.test(r.fonte) && /ao centavo/.test(r.conferida) && r.desde === '2026-10-01');
  assert.ok(r.nao_inclui.some((x) => /afiliado/.test(x)) && r.nao_inclui.some((x) => /Ads/.test(x)));
  r.nao_inclui.push('x'); assert.ok(!T.REGRAS.shopee[0].nao_inclui.includes('x'), 'a resposta não entrega a lista da regra pra ser mexida');
}

/* SEM NÚMERO — nunca zero: canal sem regra (ML e Magalu de propósito), dia sem vigência, entrada inválida */
assert.deepStrictEqual(t('ml', 100, 1), { ok: false, motivo: 'canal_sem_regra' });
assert.deepStrictEqual(t('magalu', 100, 1), { ok: false, motivo: 'canal_sem_regra' });
assert.deepStrictEqual(t('shopee', 100, 1, '2026-09-30'), { ok: false, motivo: 'sem_regra_nesse_dia' });   /* a tabela de antes de 01/10 não foi conferida */
assert.strictEqual(t('shopee', 100, 1, '2026-10-01').ok, true);
assert.deepStrictEqual(t('tiktok', 100, 1, '2026-07-14'), { ok: false, motivo: 'sem_regra_nesse_dia' });
assert.strictEqual(t('tiktok', 100, 1, '2026-07-15').ok, true);
assert.deepStrictEqual(T.tarifaPelaRegra({ canal: 'shopee', preco: 100, unidades: 1 }), { ok: false, motivo: 'sem_regra_nesse_dia' });
assert.deepStrictEqual(t('shopee', 100, 1, '15/12/2026'), { ok: false, motivo: 'sem_regra_nesse_dia' });
for (const d of ['2027', '20261215', '2026-12', 'amanhã', 20261215]) assert.deepStrictEqual(t('shopee', 100, 1, d), { ok: false, motivo: 'sem_regra_nesse_dia' }, 'dia ' + d);
for (const p of [0, -5, NaN, Infinity, '100', null, undefined]) assert.deepStrictEqual(t('shopee', p, 1), { ok: false, motivo: 'preco_invalido' }, 'preço ' + p);
for (const u of [0, -1, 1.5, '2', NaN]) assert.deepStrictEqual(t('shopee', 100, u), { ok: false, motivo: 'unidades_invalidas' }, 'unidades ' + u);
assert.strictEqual(T.tarifaPelaRegra({ canal: 'SHOPEE', preco: 12.9, dia: DIA }).valor, 7.08, 'sem unidades = 1; o canal em maiúscula vale');
assert.deepStrictEqual(T.tarifaPelaRegra(null), { ok: false, motivo: 'canal_sem_regra' });
assert.deepStrictEqual(T.canais().sort(), ['shopee', 'tiktok']);

/* a vigência do dia: a mais recente que já começou (a de amanhã não vale hoje) */
{
  const orig = T.REGRAS.shopee.slice();
  T.REGRAS.shopee.unshift(Object.assign({}, orig[0], { desde: '2027-03-01', seguro_envio_por_pedido: 1 }));
  try {
    assert.strictEqual(t('shopee', 12.9, 1, '2027-02-28').valor, 7.57);
    assert.strictEqual(t('shopee', 12.9, 1, '2027-03-01').valor, 8.08);
    assert.strictEqual(T.regraDoDia('shopee', '2027-03-01').desde, '2027-03-01');
    assert.strictEqual(T.regraDoDia('shopee', '2026-12-01').desde, '2026-10-01');
  } finally { T.REGRAS.shopee.length = 0; orig.forEach((r) => T.REGRAS.shopee.push(r)); }
}
console.log('ok — tarifa do canal pela regra: ' + SHOPEE.length + ' vendas reais da Shopee e ' + TIKTOK.length + ' do TikTok batem ao centavo; viradas de faixa, o seguro de envio só na loja que tem, avisos do que não foi conferido e "sem número" nunca vira zero');
