'use strict';
/* 30/12/2026 — a coleta do financeiro do TikTok (lib/tiktok-financeiro › coletarFinanceiro) guarda cada estorno/ajuste PELO NÚMERO DELE (formato 3), e as
   somas do pedido são refeitas a partir deles. O dono, sobre as devoluções no financeiro: "Tem.q ser no centavo, real, com prova e conferência".
   Com um TikTok de mentira, pela função de produção. Prova:
   A) o 1º estorno de uma venda mais velha que o extrato guarda o reembolso ao comprador (antes ficava de fora — Codex #2569);
   B) o extrato relido (a página que falhou, ou &refazer=1) NÃO soma o mesmo lançamento de novo;
   C) a venda que chega depois do estorno não apaga o reembolso nem a tarifa devolvida dele; dois lançamentos diferentes somam; sem número, pela posição;
   D) o arquivo do formato de antes é RECONSTRUÍDO do extrato mais velho: os valores dobrados somem; o pedido que a releitura não traz continua, marcado;
      a reconstrução que não fecha (erro) não troca nada; e o pedido do formato de antes que recebe um lançamento novo não perde o que tinha. */
const assert = require('assert'), path = require('path');
const F = require('../lib/tiktok-financeiro');
const AGORA = Math.floor(Date.now() / 1000), DIA = 86400;
const ST = (id, diasAtras) => ({ id, statement_time: AGORA - diasAtras * DIA, payment_time: AGORA - diasAtras * DIA, payment_status: 'PAID', revenue_amount: '0', fee_amount: '0', shipping_cost_amount: '0', adjustment_amount: '0', settlement_amount: '0' });
const VENDA = (id, pedido, receita, tarifa, extra) => Object.assign({ id, type: 'ORDER', order_id: pedido, revenue_amount: String(receita), fee_amount: String(-tarifa), shipping_cost_amount: '0', adjustment_amount: '0', settlement_amount: String(receita - tarifa), order_create_time: AGORA - 40 * DIA }, extra);
const ESTORNO = (id, pedido, valor, tarifaDevolvida, extra) => Object.assign({ id, type: 'REFUND', order_id: pedido, revenue_amount: String(-valor), fee_amount: String(tarifaDevolvida), shipping_cost_amount: '0', adjustment_amount: '0', settlement_amount: String(-valor + tarifaDevolvida), customer_refund_amount: String(-valor), order_create_time: AGORA - 40 * DIA }, extra);

function mundo(extratos, guardado) {
  const m = { extratos, arq: guardado ? JSON.parse(JSON.stringify(guardado)) : null, gravou: 0, falha: {}, idas: [] };
  m.ctx = { CACHE_DIR: '/x', path, readJson: (a, p) => (m.arq ? JSON.parse(JSON.stringify(m.arq)) : p), writeJson: (a, d) => { m.arq = JSON.parse(JSON.stringify(d)); m.gravou++; },
    chamar: async (c) => { m.idas.push(c);
      if (c === '/finance/202309/statements') return { ok: true, corpo: { code: 0, data: { statements: m.extratos.map((e) => e.st).sort((a, b) => b.statement_time - a.statement_time) } } };
      const id = /statements\/([^/]+)\/statement_transactions/.exec(c)[1];
      if (m.falha[id]) return { ok: false, corpo: { code: 5, message: 'caiu' } };
      return { ok: true, corpo: { code: 0, data: { statement_transactions: m.extratos.find((e) => String(e.st.id) === id).trs } } }; } };
  m.coleta = (dias, o) => F.coletarFinanceiro(m.ctx, 'girassol', dias || 60, o || {});
  m.p = (sn) => m.arq.pedidos[sn];
  return m;
}
const so = (p, campos) => campos.map((k) => p[k]);
const SOMAS = ['ajustes_depois', 'tarifa_devolvida', 'reembolso_cliente', 'frete_devolucao', 'taxa_adm_reembolso'];

(async () => {
  /* ── A: o 1º estorno da venda mais velha que o extrato ── */
  { const m = mundo([{ st: ST('E1', 2), trs: [ESTORNO('T1', 'P1', 50, 6.39)] }]); const r = await m.coleta();
    assert.ok(r.ok && m.arq.formato === 3); assert.strictEqual(m.p('P1').so_ajuste, true);
    assert.deepStrictEqual(so(m.p('P1'), SOMAS), [-43.61, 6.39, 50, 0, 0], 'o reembolso ao comprador do 1º lançamento fica guardado'); assert.deepStrictEqual(m.p('P1').tipos_vistos, ['REFUND']);
    assert.deepStrictEqual([m.p('P1').receita, m.p('P1').tarifa, m.p('P1').repasse], [0, 0, 0], 'o estorno não vira a venda'); }

  /* ── B: o extrato relido não soma de novo ── */
  { const m = mundo([{ st: ST('E1', 5), trs: [VENDA('T0', 'P1', 100, 12)] }, { st: ST('E2', 2), trs: [ESTORNO('T1', 'P1', 100, 12, { return_shipping_fee_amount: '-8', refund_administration_fee_amount: '-1.5' })] }]);
    await m.coleta(); const certo = so(m.p('P1'), SOMAS); assert.deepStrictEqual(certo, [-88, 12, 100, 8, 1.5]);
    await m.coleta(60, { refazer: true }); assert.deepStrictEqual(so(m.p('P1'), SOMAS), certo, 'reler tudo (&refazer=1) dá o mesmo número'); await m.coleta(60, { refazer: true }); assert.deepStrictEqual(so(m.p('P1'), SOMAS), certo);
    assert.deepStrictEqual(m.p('P1').tipos_vistos, ['ORDER', 'REFUND']); assert.deepStrictEqual([m.p('P1').receita, m.p('P1').tarifa, m.p('P1').repasse], [100, 12, 88]);
    /* a página que falha: o extrato não fica pronto, é relido na próxima, e o que já tinha entrado dele não dobra */
    const f = mundo([{ st: ST('E1', 5), trs: [VENDA('T0', 'P1', 100, 12)] }, { st: ST('E2', 2), trs: [ESTORNO('T1', 'P1', 30, 3), ESTORNO('T2', 'P1', 20, 2)] }]);
    const chamar = f.ctx.chamar; let vez = 0; f.ctx.chamar = async (c, par) => { if (/E2\/statement_transactions/.test(c)) { vez++; if (vez === 1) return { ok: true, corpo: { code: 0, data: { statement_transactions: [ESTORNO('T1', 'P1', 30, 3)], next_page_token: 'pg2' } } }; if (vez === 2) return { ok: false, corpo: { code: 5, message: 'caiu' } }; } return chamar(c, par); };
    let r = await f.coleta(); assert.ok(!r.ok && !f.arq.extratos.E2, 'o extrato que falhou não conta como pronto'); assert.deepStrictEqual(so(f.p('P1'), SOMAS), [-27, 3, 30, 0, 0]);
    r = await f.coleta(); assert.ok(r.ok && f.arq.extratos.E2); assert.deepStrictEqual(so(f.p('P1'), SOMAS), [-45, 5, 50, 0, 0], 'relido inteiro: 30 + 20, e não 30 + 30 + 20'); }

  /* ── C: a venda que chega depois do estorno; sem número ── */
  { const m = mundo([{ st: ST('E2', 2), trs: [ESTORNO('T1', 'P1', 40, 5)] }]); await m.coleta(); assert.strictEqual(m.p('P1').so_ajuste, true);
    m.extratos.push({ st: ST('E1', 1), trs: [VENDA('T0', 'P1', 100, 12, { customer_refund_amount: '-2' })] }); await m.coleta();
    assert.ok(!m.p('P1').so_ajuste); assert.deepStrictEqual(so(m.p('P1'), SOMAS), [-35, 5, 42, 0, 0], 'o reembolso e a tarifa devolvida do estorno continuam, com o que a venda traz'); assert.deepStrictEqual(m.p('P1').tipos_vistos, ['ORDER', 'REFUND']);
    const s = mundo([{ st: ST('E1', 2), trs: [ESTORNO('', 'P2', 10, 1), ESTORNO('', 'P2', 10, 1)] }]); await s.coleta(); assert.deepStrictEqual(so(s.p('P2'), SOMAS), [-18, 2, 20, 0, 0], 'dois lançamentos iguais sem número são dois');
    await s.coleta(60, { refazer: true }); assert.deepStrictEqual(so(s.p('P2'), SOMAS), [-18, 2, 20, 0, 0]); }

  /* ── D: o arquivo do formato de antes ── */
  { const ANTIGO = { formato: 2, ok_em: 'x', extratos: { E1: { id: 'E1', quando: AGORA - 200 * DIA }, E2: { id: 'E2', quando: AGORA - 150 * DIA }, E0: { id: 'E0', quando: AGORA - 190 * DIA } }, pedidos: {
      P1: { order_id: 'P1', tipo: 'ORDER', receita: 100, tarifa: 12, repasse: 88, reembolso_cliente: 200, ajustes_depois: -176, tarifa_devolvida: 24, tipos_vistos: ['ORDER', 'REFUND'], criado_em: 1 },   /* dobrado por releitura */
      P2: { order_id: 'P2', tipo: 'REFUND', so_ajuste: true, receita: 0, tarifa: 0, repasse: 0, ajustes_depois: -43.61, tarifa_devolvida: 6.39, tipos_vistos: ['REFUND'], criado_em: 1 },                /* o 1º estorno, sem o reembolso */
      P9: { order_id: 'P9', tipo: 'ORDER', receita: 70, tarifa: 7, repasse: 63, reembolso_cliente: 5, ajustes_depois: -4, tarifa_devolvida: 1, frete_devolucao: 2, taxa_adm_reembolso: 0.5, tipos_vistos: ['ORDER', 'REFUND'], criado_em: 1 } } };   /* o TikTok não lista mais o extrato dele */
    const EXT = () => [{ st: ST('E1', 200), trs: [VENDA('T0', 'P1', 100, 12)] }, { st: ST('E2', 150), trs: [ESTORNO('T1', 'P1', 100, 12), ESTORNO('T2', 'P2', 50, 6.39)] }];
    const m = mundo(EXT(), ANTIGO), r = await m.coleta(60);   /* a rodada pede 60 dias; a reconstrução volta até o extrato mais velho (200 dias) */
    assert.ok(r.ok && r.migrados_do_formato_antigo === 3 && r.extratos_nao_relidos === 1 && m.arq.formato === 3, JSON.stringify(r));
    assert.deepStrictEqual(so(m.p('P1'), SOMAS), [-88, 12, 100, 0, 0], 'o dobrado some'); assert.deepStrictEqual(so(m.p('P2'), SOMAS), [-43.61, 6.39, 50, 0, 0], 'o reembolso do 1º estorno aparece'); assert.ok(!m.p('P1').formato_antigo && !m.p('P2').formato_antigo);
    assert.strictEqual(m.p('P9').formato_antigo, true, 'o que a releitura não trouxe continua, marcado'); assert.deepStrictEqual(so(m.p('P9'), SOMAS), [-4, 1, 5, 2, 0.5]); assert.ok(m.arq.extratos.E0 && m.arq.extratos.E1 && m.arq.extratos.E2);
    /* o pedido do formato de antes que recebe um lançamento novo não perde o que tinha */
    m.extratos.push({ st: ST('E3', 1), trs: [ESTORNO('T9', 'P9', 10, 1, { return_shipping_fee_amount: '-3' })] }); await m.coleta(60);
    assert.deepStrictEqual(so(m.p('P9'), SOMAS), [-13, 2, 15, 5, 0.5]); assert.deepStrictEqual(m.p('P9').tipos_vistos, ['ORDER', 'REFUND']); await m.coleta(60, { refazer: true }); assert.deepStrictEqual(so(m.p('P9'), SOMAS), [-13, 2, 15, 5, 0.5]);
    /* a reconstrução que não fecha não troca nada */
    const f = mundo(EXT(), ANTIGO); f.falha.E2 = true; const rf = await f.coleta(60);
    assert.ok(!rf.ok && /a reconstrução do formato não fechou \(transactions E2: caiu\): o guardado continua como estava/.test(rf.erro), JSON.stringify(rf)); assert.strictEqual(f.gravou, 0); assert.deepStrictEqual(f.arq, ANTIGO);
    f.falha = {}; assert.ok((await f.coleta(60)).ok); assert.deepStrictEqual(so(f.p('P1'), SOMAS), [-88, 12, 100, 0, 0]);
    /* arquivo novo (nada guardado): nasce no formato 3, sem reconstrução */
    const n = mundo([{ st: ST('E1', 2), trs: [VENDA('T0', 'P1', 100, 12)] }]), rn = await n.coleta(); assert.ok(rn.ok && rn.migrados_do_formato_antigo === 0 && n.arq.formato === 3); assert.deepStrictEqual(so(n.p('P1'), SOMAS), [0, 0, 0, 0, 0]); }

  console.log('ok — o financeiro do TikTok: cada ajuste pelo número dele, sem somar duas vezes, com o reembolso do 1º estorno e a reconstrução do formato de antes');
})().catch((e) => { console.error(e); process.exit(1); });
