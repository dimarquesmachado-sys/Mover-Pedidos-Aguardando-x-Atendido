'use strict';
/* 01/01/2027 — GPT GD08 (docs/AUDITORIA-GPT-2027-01.md, D08): no Excel da Análise, a tarifa do TikTok calculada pela regra (R$ 18) saía com o rótulo "Bling" (que dizia R$ 12). O rótulo e o valor têm que
   sair da mesma decisão. Roda calcPL, a tela e o Excel de PRODUÇÃO nas três empresas: em cada caso, o valor da coluna Tarifa (e do Frete) é o da fonte que a coluna ao lado diz. */
const assert = require('assert'), { tela, DIA } = require('./_analise-na-tela');
const TAR = 16, FON = 17, FRE = 18, FFR = 19, r2 = (v) => Math.round(v * 100) / 100;
const venda = (numero, canal, o) => Object.assign({ id: numero, numero, marketplace: canal, valor: 100, conferido_em: DIA, venda_dia: DIA, itens: [{ sku: 'S', qtd: 1, valor_total: 100, custo: 20 }] }, o);
(async () => {
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    const casos = [
      /* [a venda, a tarifa, a fonte, o frete, a fonte do frete] */
      [venda('TK-REGRA', 'tiktok', { taxa_mkt: 12, frete_mkt: 1 }), 18, 'estimada pela regra do TikTok', 1, 'Bling'],
      [venda('TK-SEM-BLING', 'tiktok', {}), 18, 'estimada pela regra do TikTok', null, ''],
      [venda('TK-EXTRATO', 'tiktok', { taxa_mkt: 12, tarifa_ml: 16.4 }), 16.4, 'REAL (tiktok)', null, ''],
      [venda('ML', 'ml', { tarifa_ml: 11.5, taxa_mkt: 12, frete_ml: 7.75 }), 11.5, 'REAL (ml)', 7.75, 'real ML'],
      [venda('ML-BLING', 'ml', { taxa_mkt: 12, flex: 1 }), 12, 'Bling', 12, 'FLEX (config)'],
      [venda('ML-PCT', 'ml', {}), 10, '% configurada', null, ''],
      [venda('SH-FECHADA', 'shopee', { tarifa_ml: 20.3, escrow_final: 1, frete_vendedor_shopee: 2.5, renda_canal: 77 }), 20.3, 'REAL (shopee)', 2.5, 'repasse da Shopee'],
      [venda('SH-ZERO', 'shopee', { tarifa_ml: 20.3, escrow_final: 1, renda_canal: 79.7 }), 20.3, 'REAL (shopee)', 0, 'repasse da Shopee'],
      [venda('MG-REAL', 'magalu', { tarifa_ml: 16, mag_frete_copart: 8, mag_frete_fonte: 'real' }), 16, 'REAL (magalu)', 8, 'Magalu real'],
      [venda('MG-PREV', 'magalu', { taxa_mkt: 16, mag_frete_copart: 8, mag_frete_fonte: 'prov' }), 16, 'Bling', 8, 'Magalu previsto'],
      [venda('GARANTIA', 'shopee', { tarifa_ml: 0, peca_garantia: 1 }), 0, 'REAL (shopee)', 0, 'peça em garantia'],
      [venda('SEM-NADA', 'amazon', {}), null, '', null, ''],
    ];
    const t = tela(emp, casos.map((c) => c[0])); t.pintar(); await t.baixar(); assert.deepStrictEqual([t.sai.cab[TAR], t.sai.cab[FON], t.sai.cab[FRE], t.sai.cab[FFR]], ['Tarifa', 'Fonte da tarifa', 'Frete vendedor', 'Fonte do frete']);
    for (const [v, tarifa, fonte, frete, ffr] of casos) {
      const l = t.sai.linhas.find((x) => x[3] === v.numero), P = t.conta(v), z = (x) => (x == null ? '' : x); assert.ok(l, v.numero);
      assert.deepStrictEqual([l[TAR], l[FON], l[FRE], l[FFR]], [z(tarifa), fonte, z(frete), ffr], emp + ' ' + v.numero); assert.strictEqual(P.tarifa == null ? null : r2(P.tarifa), tarifa, emp + ' ' + v.numero + ': o valor é o do calcPL');
    }
    /* antes da tabela de 15/07/2026 a regra não vale: manda o Bling, e o rótulo também */
    const velha = t.conta(venda('TK-VELHA', 'tiktok', { taxa_mkt: 12 })); assert.ok(velha.feeEstTk === 18); t.amb.diaVenda = () => '2026-07-01'; const antes = t.conta(venda('TK-VELHA', 'tiktok', { taxa_mkt: 12 })); t.amb._p = antes; assert.deepStrictEqual([antes.tarifa, require('vm').runInContext('fonteDaTarifa(_p)', t.amb)], [12, 'Bling'], emp);
  }
  console.log('ok — no Excel da Análise, a tarifa e o frete dizem a fonte de onde o número saiu mesmo');
})().catch((e) => { console.error('FALHOU:', e); process.exitCode = 1; });
