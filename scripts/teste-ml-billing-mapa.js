'use strict';
/* 23/12/2026 — o mapa da fatura do ML por pedido (lib/ml-billing-mapa): a taxa de parcelamento que o COMPRADOR paga
   ("equivalente ao acréscimo no preço pago pelo comprador") não entra na comissão do pedido. Caso real: venda 2000020238595692 da
   AMBTotal — tarifa de venda R$ 15,86, e o dashboard mostrava R$ 38,34 (15,86 + 22,48 do parcelamento que o comprador pagou). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const M = require('../lib/ml-billing-mapa');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlb-mapa2-'));
  const T = (v, c, o, t, p) => ({ d: '2026-12-15', v, c, o, p: p || null, t, cartao: false });
  const tarifas = {
    a1: T(15.86, 'comissao', '2000020238595692', 'Custo por vender no Mercado Livre'),
    a2: T(22.48, 'parcelamento', '2000020238595692', 'Taxa de parcelamento (equivalente ao acréscimo no preço pago pelo comprador)'),
    a3: T(23.35, 'frete', '2000020238595692', 'Tarifa de envio extra ou intermunicipal'),
    /* a outra taxa de parcelamento (sem o parêntese) continua custo da venda; o pack também recebe */
    b1: T(10, 'comissao', '2000000000000001', 'Custo por vender no Mercado Livre', '2000000000000009'),
    b2: T(3.5, 'parcelamento', '2000000000000001', 'Taxa de parcelamento', '2000000000000009'),
    b3: T(1.2, 'mp', '2000000000000001', 'Custo por cobrar no Mercado Pago', '2000000000000009'),
    /* o estorno é crédito: fora da soma, como sempre */
    c1: T(-22.48, 'credito', '2000020238595692', 'Cancelamento da Taxa de parcelamento (equivalente ao acréscimo no preço pago pelo comprado'),
  };
  fs.writeFileSync(path.join(dir, '_ml_billing.json'), JSON.stringify({ tarifas }, null, 2));
  const m = await M.mapas(dir);
  assert.deepStrictEqual([m.com['2000020238595692'], m.fre['2000020238595692']], [15.86, 23.35]);
  assert.deepStrictEqual([m.com['2000000000000001'], m.com['2000000000000009']], [14.7, 14.7]);
  assert.strictEqual(m.doIndice, false);
  assert.strictEqual((await M.mapas(dir)).doIndice, true, 'o índice novo não foi reaproveitado');
  /* o índice gravado pela regra ANTIGA (sem versão) é refeito, mesmo sendo mais novo que a fatura */
  fs.writeFileSync(path.join(dir, '_ml_billing_mapa.json'), JSON.stringify({ com: { '2000020238595692': 38.34 }, fre: {}, tarifas: 3 }));
  const m2 = await M.mapas(dir);
  assert.deepStrictEqual([m2.doIndice, m2.com['2000020238595692']], [false, 15.86]);
  /* a regra, direto (é a que o backfill-motor usa nas vendas diretas) */
  assert.deepStrictEqual([M.entraNaComissao('parcelamento', 'Taxa de parcelamento'), M.entraNaComissao('parcelamento', 'Taxa de parcelamento (equivalente ao acréscimo no preço pago pelo comprador)'),
    M.entraNaComissao('comissao', 'x'), M.entraNaComissao('frete', 'x'), M.entraNaComissao('parcelamento', null)], [true, false, true, false, true]);
  assert.ok(/require\('\.\.\/ml-billing-mapa'\)\.novoSomador\(\{ comPack: false \}\)/.test(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'backfill-motor.js'), 'utf8')), 'o backfill das vendas diretas não usa a regra única');

  /* 23/12 — O FRETE DO COMPRADOR sai do frete da loja. Os dois casos reais da AMBTotal (`/ml-flex-debug`): a fatura cobra o envio
     inteiro e diz quanto o comprador pagou (`rc`). Uma vez por envio; linha sem `rc` (gravada antes) fica como estava. */
  {
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'mlb-mapa3-'));
    const F = (v, o, rc, s, p) => ({ d: '2026-12-11', v, c: 'frete', o, p: p || null, rc, s, t: 'Tarifa de envio extra ou intermunicipal', cartao: false });
    fs.writeFileSync(path.join(dir2, '_ml_billing.json'), JSON.stringify({ tarifas: {
      f1: F(72.74, '2000020151911760', 51.99, '48804880597', '2000016596733759'),
      f2: F(79.74, '2000020250873430', 28.99, '48849709267'),
      /* duas linhas do MESMO envio: o do comprador desconta uma vez só */
      f3: F(30, '2000000000000003', 10, '111'), f4: F(5, '2000000000000003', 10, '111'),
      /* dois envios do mesmo pedido: cada um desconta o seu */
      f5: F(30, '2000000000000004', 10, '221'), f6: F(20, '2000000000000004', 4, '222'),
      /* sem rc (linha antiga): como estava; rc maior que a linha: zero, nunca negativo */
      f7: F(23.35, '2000000000000005'), f8: F(8, '2000000000000006', 12, '333'),
      c9: { d: '2026-12-11', v: 13.36, c: 'comissao', o: '2000020151911760', p: '2000016596733759', rc: 51.99, s: '48804880597', t: 'Custo por vender no Mercado Livre' },
    } }, null, 2));
    const mf = await M.mapas(dir2);
    assert.deepStrictEqual([mf.fre['2000020151911760'], mf.fre['2000016596733759'], mf.fre['2000020250873430']], [20.75, 20.75, 50.75]);
    assert.deepStrictEqual([mf.fre['2000000000000003'], mf.fre['2000000000000004'], mf.fre['2000000000000005'], mf.fre['2000000000000006']], [25, 36, 23.35, 0]);
    assert.strictEqual(mf.com['2000020151911760'], 13.36, 'o rc numa linha que não é de envio mexeu na comissão');
    /* o somador das vendas diretas (sem o pack) dá o mesmo */
    const sd = M.novoSomador({ comPack: false });
    for (const t of Object.values(JSON.parse(fs.readFileSync(path.join(dir2, '_ml_billing.json'), 'utf8')).tarifas)) sd.soma(t);
    const rd = sd.fecha();
    assert.deepStrictEqual([rd.fre['2000020151911760'], rd.fre['2000016596733759'], rd.com['2000020151911760']], [20.75, undefined, 13.36]);
  }
  console.log('ok — mapa da fatura do ML: o parcelamento e o frete pagos pelo comprador fora do custo do pedido, índice antigo refeito');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
