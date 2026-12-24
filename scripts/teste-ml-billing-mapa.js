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
  assert.ok(/require\('\.\.\/ml-billing-mapa'\)\.entraNaComissao\(t\.c, t\.t\)/.test(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'backfill-motor.js'), 'utf8')), 'o backfill das vendas diretas não usa a regra única');
  console.log('ok — mapa da fatura do ML: o parcelamento pago pelo comprador fora da comissão, o outro dentro, índice antigo refeito');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
