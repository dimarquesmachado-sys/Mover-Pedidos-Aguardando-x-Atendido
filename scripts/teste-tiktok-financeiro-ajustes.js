'use strict';
/* 30/12/2026 — a coleta do financeiro do TikTok (lib/tiktok-financeiro › coletarFinanceiro) guarda CADA LINHA do extrato no pedido (formato 3), e os campos
   do pedido são refeitos a partir delas. O dono, sobre as devoluções no financeiro: "Tem.q ser no centavo, real, com prova e conferência".
   Com um TikTok de mentira, pela função de produção. Prova:
   A) o reembolso que vem noutro extrato COM O TIPO DA VENDA (`ORDER`, receita negativa — medido no dado real por outra conversa) não toma o lugar da venda,
      nem a venda o dele: seja qual for a ordem da leitura (do mais novo pro mais velho, ou o contrário), o pedido fica com a venda E o reembolso;
   B) o 1º estorno de uma venda mais velha que o extrato guarda o reembolso ao comprador (Codex #2569), e não vira a venda;
   C) o extrato relido (a página que falhou, ou &refazer=1) NÃO soma a mesma linha de novo; duas linhas sem número são duas; duas linhas de venda somam;
   D) o arquivo do formato de antes é RECONSTRUÍDO num rascunho, do extrato mais velho, e só é trocado se fechar inteiro (sem erro, sem extrato grande
      demais, com todo extrato já lido relido — Codex #2580); não fechou, a coleta de sempre segue no guardado, e a tentativa para na 3ª; a venda guardada
      de que só o estorno foi relido fica COM o estorno relido; o pedido do formato de antes que recebe linha nova não perde o que tinha. */
const assert = require('assert'), path = require('path');
const F = require('../lib/tiktok-financeiro');
const AGORA = Math.floor(Date.now() / 1000), DIA = 86400;
const ST = (id, diasAtras) => ({ id, statement_time: AGORA - diasAtras * DIA, payment_time: AGORA - diasAtras * DIA, payment_status: 'PAID', revenue_amount: '0', fee_amount: '0', shipping_cost_amount: '0', adjustment_amount: '0', settlement_amount: '0' });
const VENDA = (id, pedido, receita, tarifa, extra) => Object.assign({ id, type: 'ORDER', order_id: pedido, revenue_amount: String(receita), fee_amount: String(-tarifa), shipping_cost_amount: '0', adjustment_amount: '0', settlement_amount: String(receita - tarifa), order_create_time: AGORA - 40 * DIA }, extra);
/* a volta: a receita negativa e a tarifa devolvida (positiva); `tipo` ORDER (o que o TikTok manda) ou REFUND */
const VOLTA = (tipo) => (id, pedido, valor, tarifaDevolvida, extra) => Object.assign({ id, type: tipo, order_id: pedido, revenue_amount: String(-valor), fee_amount: String(tarifaDevolvida), shipping_cost_amount: '0', adjustment_amount: '0', settlement_amount: String(Math.round((-valor + tarifaDevolvida) * 100) / 100), customer_refund_amount: String(-valor), order_create_time: AGORA - 40 * DIA }, extra);
const ESTORNO = VOLTA('REFUND'), REEMBOLSO = VOLTA('ORDER');

function mundo(extratos, guardado, ordem) {
  const m = { extratos, arq: guardado ? JSON.parse(JSON.stringify(guardado)) : null, gravou: 0, falha: {}, idas: [] };
  m.ctx = { CACHE_DIR: '/x', path, readJson: (a, p) => (m.arq ? JSON.parse(JSON.stringify(m.arq)) : p), writeJson: (a, d) => { m.arq = JSON.parse(JSON.stringify(d)); m.gravou++; },
    chamar: async (c) => { m.idas.push(c);
      if (c === '/finance/202309/statements') return { ok: true, corpo: { code: 0, data: { statements: m.extratos.map((e) => e.st).sort((a, b) => (ordem === 'velho' ? a.statement_time - b.statement_time : b.statement_time - a.statement_time)) } } };
      const id = /statements\/([^/]+)\/statement_transactions/.exec(c)[1];
      if (m.falha[id]) return { ok: false, corpo: { code: 5, message: 'caiu' } };
      return { ok: true, corpo: { code: 0, data: { statement_transactions: m.extratos.find((e) => String(e.st.id) === id).trs } } }; } };
  m.coleta = (dias, o) => F.coletarFinanceiro(m.ctx, 'girassol', dias || 60, o || {});
  m.p = (sn) => m.arq.pedidos[sn];
  return m;
}
const so = (p, campos) => campos.map((k) => p[k]);
const VENDIDO = ['receita', 'tarifa', 'repasse'], SOMAS = ['ajustes_depois', 'tarifa_devolvida', 'reembolso_cliente', 'frete_devolucao', 'taxa_adm_reembolso'];

(async () => {
  /* ── A: o reembolso com o tipo da venda, nas duas ordens de leitura ── */
  for (const ordem of ['novo', 'velho']) {
    const m = mundo([{ st: ST('E1', 30), trs: [VENDA('T0', 'P1', 997.9, 65.87)] }, { st: ST('E2', 2), trs: [REEMBOLSO('T1', 'P1', 997.9, 65.87)] }], null, ordem); const r = await m.coleta();
    assert.ok(r.ok && m.arq.formato === 3 && r.pedidos_novos === 1, ordem);
    assert.deepStrictEqual(so(m.p('P1'), VENDIDO), [997.9, 65.87, 932.03], ordem + ': a venda continua sendo a venda'); assert.ok(!m.p('P1').so_ajuste && !m.p('P1').tarifa_credito && m.p('P1').tipo === 'ORDER');
    assert.deepStrictEqual(so(m.p('P1'), SOMAS), [-932.03, 65.87, 997.9, 0, 0], ordem + ': e o reembolso é o depois dela'); assert.strictEqual(m.p('P1').receita_estornada, 997.9);
    assert.strictEqual(Math.round((m.p('P1').repasse + m.p('P1').ajustes_depois) * 100), 0, 'no fim a venda deixou zero'); assert.strictEqual(m.p('P1').extrato_id, 'E1'); assert.strictEqual(m.p('P1').liquidado_em, AGORA - 30 * DIA);
    assert.deepStrictEqual(m.p('P1').tipos_vistos, ['ORDER']); }
  /* o reembolso sem o valor escrito na linha: a receita tirada fica guardada (quem lê sabe que a venda foi desfeita, sem inventar o reembolso) */
  { const m = mundo([{ st: ST('E1', 30), trs: [VENDA('T0', 'P1', 100, 12)] }, { st: ST('E2', 2), trs: [REEMBOLSO('T1', 'P1', 40, 4.8, { customer_refund_amount: undefined })] }]); await m.coleta();
    assert.deepStrictEqual([m.p('P1').reembolso_cliente, m.p('P1').receita_estornada, m.p('P1').ajustes_depois, m.p('P1').reembolso_incompleto], [0, 40, -35.2, true]);
    /* uma linha diz o reembolso e a outra não (Codex #2580): a soma fica marcada como incompleta; com todas dizendo, não */
    const d = mundo([{ st: ST('E2', 2), trs: [ESTORNO('T1', 'P2', 30, 3), ESTORNO('T2', 'P2', 20, 2, { customer_refund_amount: '0' }), ESTORNO('T3', 'P3', 30, 3), { id: 'T4', type: 'ADJUSTMENT', order_id: 'P3', revenue_amount: '0', fee_amount: '0', settlement_amount: '-4', adjustment_amount: '-4' }] }]); await d.coleta();
    assert.deepStrictEqual([d.p('P2').reembolso_cliente, d.p('P2').receita_estornada, d.p('P2').reembolso_incompleto], [30, 50, true]); assert.deepStrictEqual([d.p('P3').reembolso_cliente, d.p('P3').reembolso_incompleto, d.p('P3').ajustes_depois], [30, false, -31], 'o ajuste que não tira receita não deixa o reembolso incompleto'); }

  /* ── B: o 1º estorno da venda mais velha que o extrato ── */
  for (const volta of [ESTORNO, REEMBOLSO]) { const m = mundo([{ st: ST('E1', 2), trs: [volta('T1', 'P1', 50, 6.39)] }]); const r = await m.coleta();
    assert.ok(r.ok); assert.strictEqual(m.p('P1').so_ajuste, true); assert.deepStrictEqual(so(m.p('P1'), VENDIDO), [0, 0, 0], 'o estorno não vira a venda');
    assert.deepStrictEqual(so(m.p('P1'), SOMAS), [-43.61, 6.39, 50, 0, 0], 'o reembolso ao comprador do 1º lançamento fica guardado'); assert.strictEqual(m.p('P1').liquidado_em, AGORA - 2 * DIA);
    /* a venda chega depois (extrato mais velho que aparece): o que o estorno trouxe continua */
    m.extratos.push({ st: ST('E0', 1), trs: [VENDA('T0', 'P1', 100, 12, { customer_refund_amount: '-2' })] }); await m.coleta();
    assert.ok(!m.p('P1').so_ajuste); assert.deepStrictEqual(so(m.p('P1'), VENDIDO), [100, 12, 88]); assert.deepStrictEqual(so(m.p('P1'), SOMAS), [-43.61, 6.39, 52, 0, 0]); }

  /* ── C: reler não soma de novo ── */
  { const m = mundo([{ st: ST('E1', 5), trs: [VENDA('T0', 'P1', 100, 12)] }, { st: ST('E2', 2), trs: [ESTORNO('T1', 'P1', 100, 12, { return_shipping_fee_amount: '-8', refund_administration_fee_amount: '-1.5' })] }]);
    await m.coleta(); const certo = so(m.p('P1'), SOMAS); assert.deepStrictEqual(certo, [-88, 12, 100, 8, 1.5]);
    await m.coleta(60, { refazer: true }); assert.deepStrictEqual(so(m.p('P1'), SOMAS), certo, 'reler tudo (&refazer=1) dá o mesmo número'); await m.coleta(60, { refazer: true }); assert.deepStrictEqual(so(m.p('P1'), SOMAS), certo);
    assert.deepStrictEqual(m.p('P1').tipos_vistos, ['ORDER', 'REFUND']); assert.deepStrictEqual(so(m.p('P1'), VENDIDO), [100, 12, 88]);
    /* a página que falha: o extrato entra inteiro ou não entra — não fica pronto, o pedido fica como estava antes dele, e a próxima rodada o relê */
    const f = mundo([{ st: ST('E1', 5), trs: [VENDA('T0', 'P1', 100, 12)] }, { st: ST('E2', 2), trs: [ESTORNO('T1', 'P1', 30, 3), ESTORNO('T2', 'P1', 20, 2)] }]);
    const chamar = f.ctx.chamar; let vez = 0; f.ctx.chamar = async (c, par) => { if (/E2\/statement_transactions/.test(c)) { vez++; if (vez === 1) return { ok: true, corpo: { code: 0, data: { statement_transactions: [ESTORNO('T1', 'P1', 30, 3)], next_page_token: 'pg2' } } }; if (vez === 2) return { ok: false, corpo: { code: 5, message: 'caiu' } }; } return chamar(c, par); };
    let r = await f.coleta(); assert.ok(!r.ok && !f.arq.extratos.E2, 'o extrato que falhou não conta como pronto'); assert.deepStrictEqual(so(f.p('P1'), VENDIDO).concat(so(f.p('P1'), SOMAS)), [100, 12, 88, 0, 0, 0, 0, 0], 'e não deixa metade dele no pedido');
const so2 = mundo([{ st: ST('E9', 2), trs: [] }]), c2 = so2.ctx.chamar; let n2 = 0; so2.ctx.chamar = async (c, par) => { if (/E9\/statement_transactions/.test(c)) return ++n2 === 1 ? { ok: true, corpo: { code: 0, data: { statement_transactions: [ESTORNO('T1', 'P5', 30, 3)], next_page_token: 'pg2' } } } : { ok: false, corpo: { code: 5, message: 'caiu' } }; return c2(c, par); };
    r = await so2.coleta(); assert.ok(!r.ok && r.pedidos_novos === 0 && r.guardados === 0 && !so2.arq.pedidos.P5, 'o pedido que só o extrato que falhou trazia não fica guardado pela metade: ' + JSON.stringify(r));
    r = await f.coleta(); assert.ok(r.ok && f.arq.extratos.E2); assert.deepStrictEqual(so(f.p('P1'), SOMAS), [-45, 5, 50, 0, 0], 'relido inteiro: 30 + 20, e não 30 + 30 + 20');
    /* e a releitura que falha no meio não tira do pedido o que ela ainda não releu */
    vez = 0; r = await f.coleta(60, { refazer: true }); assert.ok(!r.ok); assert.deepStrictEqual(so(f.p('P1'), SOMAS), [-45, 5, 50, 0, 0], 'o extrato que falhou no meio não perde linha');
    const s = mundo([{ st: ST('E1', 2), trs: [ESTORNO('', 'P2', 10, 1), ESTORNO('', 'P2', 10, 1)] }]); await s.coleta(); assert.deepStrictEqual(so(s.p('P2'), SOMAS), [-18, 2, 20, 0, 0], 'duas linhas iguais sem número são duas');
    await s.coleta(60, { refazer: true }); assert.deepStrictEqual(so(s.p('P2'), SOMAS), [-18, 2, 20, 0, 0]);
    /* as linhas sem número mudam de posição entre uma leitura e outra (Codex #2580): relido o extrato inteiro, cada uma continua uma vez só */
    const t = mundo([{ st: ST('E1', 2), trs: [VENDA('', 'PA', 100, 12), VENDA('', 'PB', 100, 12), ESTORNO('T5', 'PA', 10, 1)] }]); await t.coleta(); t.extratos[0].trs.reverse(); await t.coleta(60, { refazer: true });
    assert.deepStrictEqual(so(t.p('PA'), VENDIDO).concat(so(t.p('PA'), SOMAS)), [100, 12, 88, -9, 1, 10, 0, 0]); assert.deepStrictEqual(so(t.p('PB'), VENDIDO), [100, 12, 88]); assert.deepStrictEqual([Object.keys(t.p('PA').lanc).length, Object.keys(t.p('PB').lanc).length], [2, 1]);
    /* o mesmo número de lançamento em dois extratos são duas linhas; duas linhas de venda (pagamento em partes) somam */
    const d = mundo([{ st: ST('E1', 5), trs: [VENDA('T0', 'P3', 60, 7)] }, { st: ST('E2', 2), trs: [VENDA('T0', 'P3', 40, 5)] }]); await d.coleta(); assert.deepStrictEqual(so(d.p('P3'), VENDIDO), [100, 12, 88]); assert.deepStrictEqual(so(d.p('P3'), SOMAS), [0, 0, 0, 0, 0]); assert.strictEqual(d.p('P3').extrato_id, 'E1'); }

  /* ── D: o arquivo do formato de antes ── */
  { const ANTIGO = () => ({ formato: 2, ok_em: 'x', extratos: { E1: { id: 'E1', quando: AGORA - 200 * DIA }, E2: { id: 'E2', quando: AGORA - 150 * DIA } }, pedidos: {
      P1: { order_id: 'P1', tipo: 'ORDER', extrato_id: 'E2', receita: -100, tarifa: 12, tarifa_credito: true, repasse: -88, reembolso_cliente: 100, ajustes_depois: 0, tipos_vistos: ['ORDER'], criado_em: 1 },   /* o reembolso por cima da venda */
      P2: { order_id: 'P2', tipo: 'REFUND', so_ajuste: true, receita: 0, tarifa: 0, repasse: 0, ajustes_depois: -43.61, tarifa_devolvida: 6.39, tipos_vistos: ['REFUND'], criado_em: 1 },                    /* o 1º estorno, sem o reembolso */
      P6: { order_id: 'P6', tipo: 'ORDER', receita: -50, tarifa: 6, tarifa_credito: true, repasse: -44, reembolso_cliente: 50, ajustes_depois: 0, tipos_vistos: ['ORDER'], criado_em: 1 },      /* só o reembolso guardado (a venda é mais velha que tudo): não é venda */
      P10: { order_id: 'P10', tipo: 'ORDER', extrato_id: 'E1', receita: 100, tarifa: 12, repasse: 88, tipos_vistos: ['ORDER'], criado_em: 1 },   /* a venda comum, de extrato que é relido */
      P11: { order_id: 'P11', tipo: 'ORDER', extrato_id: 'E00', receita: -50, tarifa: 6, tarifa_credito: true, repasse: -44, reembolso_cliente: 50, ajustes_depois: 0, tipos_vistos: ['ORDER'], criado_em: 1 },   /* só o reembolso guardado, de um extrato que a releitura não traz */
      P12: { order_id: 'P12', tipo: 'ORDER', extrato_id: 'E01', receita: 100, tarifa: 12, repasse: 88, reembolso_cliente: 50, ajustes_depois: -44, tarifa_devolvida: 6, tipos_vistos: ['ORDER', 'REFUND'], criado_em: 1 },   /* a venda e o estorno dela, de extratos que a releitura não traz */
      P7: { order_id: 'P7', tipo: 'ORDER', extrato_id: 'E0', liquidado_em: 5, receita: 100, tarifa: 12, repasse: 88, reembolso_cliente: 60, ajustes_depois: -54, tarifa_devolvida: 6, tipos_vistos: ['ORDER', 'REFUND'], criado_em: 1 },   /* a venda é de um extrato mais velho que os guardados; o estorno (dobrado) é do E2 */
      P8: { order_id: 'P8', tipo: 'ORDER', extrato_id: 'E0', liquidado_em: 5, receita: 60, tarifa: 7, repasse: 53, tipos_vistos: ['ORDER'], criado_em: 1 },   /* a 1ª parte do pagamento, de extrato mais velho que os guardados; a 2ª parte é do E2 */
      P9: { order_id: 'P9', tipo: 'ORDER', extrato_id: 'E00', receita: 70, tarifa: 7, repasse: 63, reembolso_cliente: 5, ajustes_depois: -4, tarifa_devolvida: 1, frete_devolucao: 2, taxa_adm_reembolso: 0.5, tipos_vistos: ['ORDER', 'REFUND'], criado_em: 1 } } });   /* nada dele nos extratos guardados */
    const EXT = () => [{ st: ST('E1', 200), trs: [VENDA('T0', 'P1', 100, 12), VENDA('T10', 'P10', 100, 12)] }, { st: ST('E2', 150), trs: [REEMBOLSO('T1', 'P1', 100, 12), ESTORNO('T2', 'P2', 50, 6.39), ESTORNO('T3', 'P7', 30, 3), REEMBOLSO('T4', 'P6', 50, 6), VENDA('T5', 'P8', 40, 5)] }];
    const m = mundo(EXT(), ANTIGO()), r = await m.coleta(60);   /* a rodada pede 60 dias; a reconstrução volta até o extrato mais velho (200 dias) */
    assert.ok(r.ok && r.migrados_do_formato_antigo === 2 && r.pedidos_do_formato_antigo === 5 && m.arq.formato === 3 && m.gravou === 1, JSON.stringify(r));
    assert.deepStrictEqual(so(m.p('P1'), VENDIDO).concat(so(m.p('P1'), SOMAS)), [100, 12, 88, -88, 12, 100, 0, 0], 'a venda volta pro lugar dela, com o reembolso depois'); assert.ok(!m.p('P1').formato_antigo && !m.p('P1').tarifa_credito);
    assert.deepStrictEqual(so(m.p('P2'), SOMAS), [-43.61, 6.39, 50, 0, 0], 'o reembolso do 1º estorno aparece'); assert.ok(!m.p('P2').formato_antigo && m.p('P2').so_ajuste);
    assert.deepStrictEqual(so(m.p('P7'), VENDIDO).concat([m.p('P7').formato_antigo, m.p('P7').so_ajuste, m.p('P7').extrato_id]), [100, 12, 88, true, undefined, 'E0'], 'o estorno relido não apaga a venda guardada (Codex #2580)');
    assert.deepStrictEqual(so(m.p('P7'), SOMAS), [-27, 3, 30, 0, 0], 'e a venda guardada fica com o estorno relido, uma vez só (Codex #2580)'); assert.deepStrictEqual(m.p('P7').tipos_vistos, ['ORDER', 'REFUND']);
    assert.deepStrictEqual(so(m.p('P6'), VENDIDO).concat(so(m.p('P6'), SOMAS), [m.p('P6').so_ajuste, m.p('P6').formato_antigo]), [0, 0, 0, -44, 6, 50, 0, 0, true, undefined], 'o reembolso que estava guardado no lugar da venda não é venda: vale a releitura, uma vez só');
    assert.deepStrictEqual(so(m.p('P8'), VENDIDO).concat([m.p('P8').formato_antigo, m.p('P8').extrato_id]), [100, 12, 88, true, 'E0'], 'a parte da venda que não foi relida continua, com a parte relida');
    assert.deepStrictEqual(so(m.p('P10'), VENDIDO).concat([m.p('P10').formato_antigo]), [100, 12, 88, undefined], 'a venda relida vale a releitura, uma vez só');
    assert.strictEqual(m.p('P9').formato_antigo, true, 'o que a releitura não trouxe continua, marcado'); assert.deepStrictEqual(so(m.p('P9'), VENDIDO).concat(so(m.p('P9'), SOMAS)), [70, 7, 63, -4, 1, 5, 2, 0.5]);
    /* o pedido do formato de antes que recebe uma linha nova não perde o que tinha */
    m.extratos.push({ st: ST('E3', 1), trs: [ESTORNO('T9', 'P9', 10, 1, { return_shipping_fee_amount: '-3' })] }); await m.coleta(60);
    assert.deepStrictEqual(so(m.p('P9'), VENDIDO).concat(so(m.p('P9'), SOMAS)), [70, 7, 63, -13, 2, 15, 5, 0.5]); assert.deepStrictEqual(m.p('P9').tipos_vistos, ['ORDER', 'REFUND']); await m.coleta(60, { refazer: true }); assert.deepStrictEqual(so(m.p('P9'), SOMAS), [-13, 2, 15, 5, 0.5]);

    /* o extrato da venda guardada REAPARECE numa coleta de depois (Codex #2580): a linha de verdade toma o lugar da guardada — a venda uma vez só, e o pedido passa a ser a conta inteira */
    m.extratos.push({ st: ST('E0', 250), trs: [VENDA('T70', 'P7', 100, 12), VENDA('T80', 'P8', 60, 7)] }, { st: ST('E00', 260), trs: [VENDA('T90', 'P9', 70, 7), REEMBOLSO('T91', 'P11', 50, 6)] }, { st: ST('E02', 240), trs: [ESTORNO('T92', 'P12', 50, 6)] }, { st: ST('E01', 245), trs: [VENDA('T93', 'P12', 100, 12)] }); await m.coleta(300);
    assert.deepStrictEqual(so(m.p('P12'), VENDIDO).concat(so(m.p('P12'), SOMAS), [m.p('P12').formato_antigo]), [100, 12, 88, -44, 6, 50, 0, 0, undefined], 'os extratos da época do guardado reaparecem: o estorno relido sai da soma guardada, e a venda de verdade toma o lugar da guardada — tudo uma vez só');
    await m.coleta(300, { refazer: true }); assert.deepStrictEqual(so(m.p('P12'), VENDIDO).concat(so(m.p('P12'), SOMAS)), [100, 12, 88, -44, 6, 50, 0, 0], 'e reler não tira de novo');
    assert.deepStrictEqual(so(m.p('P11'), VENDIDO).concat(so(m.p('P11'), SOMAS), [m.p('P11').formato_antigo, m.p('P11').so_ajuste]), [0, 0, 0, -44, 6, 50, 0, 0, undefined, true], 'o reembolso guardado sozinho, com o extrato dele relido: uma vez só (Codex #2580)');
    assert.deepStrictEqual(so(m.p('P7'), VENDIDO).concat(so(m.p('P7'), SOMAS), [m.p('P7').formato_antigo]), [100, 12, 88, -27, 3, 30, 0, 0, undefined]); assert.deepStrictEqual(so(m.p('P8'), VENDIDO).concat([m.p('P8').formato_antigo]), [100, 12, 88, undefined]);
    assert.deepStrictEqual(so(m.p('P9'), VENDIDO).concat(so(m.p('P9'), SOMAS), [m.p('P9').formato_antigo]), [70, 7, 63, -13, 2, 15, 5, 0.5, true], 'a venda relida uma vez só; o que ainda tem soma do formato de antes continua marcado');

    /* só UM dos extratos da época reaparece (o estorno; o da venda ainda não), e um extrato NOVO traz outro estorno: a soma guardada desconta só o que foi relido */
    { const u = mundo(EXT(), ANTIGO()); await u.coleta(60); u.extratos.push({ st: ST('E02', 240), trs: [ESTORNO('T92', 'P12', 20, 2)] }, { st: ST('E03', 230), trs: [VENDA('T95', 'P12', 30, 3)] }, { st: ST('E3', 1), trs: [ESTORNO('T94', 'P12', 10, 1)] }); await u.coleta(300);
      assert.deepStrictEqual(so(u.p('P12'), VENDIDO).concat(so(u.p('P12'), SOMAS), [u.p('P12').formato_antigo]), [130, 15, 115, -53, 7, 60, 0, 0, true], '−44 guardados (dos quais −18 relidos) + −9 novos; reembolso 50 guardado (20 relidos) + 10 novo; e outra parte da venda, da época, não mexe na soma do depois'); assert.deepStrictEqual([u.p('P12').lanc.antigo_depois.repasse, u.p('P12').lanc.antigo_depois.rc], [-26, 30]);
      await u.coleta(300, { refazer: true }); assert.deepStrictEqual(so(u.p('P12'), VENDIDO).concat(so(u.p('P12'), SOMAS)), [130, 15, 115, -53, 7, 60, 0, 0], 'reler não tira de novo da soma guardada'); }

    /* o extrato da venda guardada reaparece e FALHA no meio (Codex #2580): a venda guardada continua; relido inteiro, a de verdade toma o lugar dela */
    { const w = mundo(EXT(), ANTIGO()); await w.coleta(60); assert.deepStrictEqual(so(w.p('P7'), VENDIDO).concat([w.p('P7').formato_antigo]), [100, 12, 88, true]);
      w.extratos.push({ st: ST('E0', 250), trs: [ESTORNO('T71', 'P7', 5, 0.5), VENDA('T70', 'P7', 100, 12)] }); const cw = w.ctx.chamar; let n = 0;
      w.ctx.chamar = async (c, par) => { if (/E0\/statement_transactions/.test(c)) { n++; if (n === 1) return { ok: true, corpo: { code: 0, data: { statement_transactions: [ESTORNO('T71', 'P7', 5, 0.5)], next_page_token: 'pg2' } } }; if (n === 2) return { ok: false, corpo: { code: 5, message: 'caiu' } }; } return cw(c, par); };
      let rw = await w.coleta(300); assert.ok(!rw.ok); assert.deepStrictEqual(so(w.p('P7'), VENDIDO).concat(so(w.p('P7'), SOMAS), [w.p('P7').formato_antigo]), [100, 12, 88, -27, 3, 30, 0, 0, true], 'a leitura que não terminou não apaga a venda guardada');
      rw = await w.coleta(300); assert.ok(rw.ok); assert.deepStrictEqual(so(w.p('P7'), VENDIDO).concat(so(w.p('P7'), SOMAS), [w.p('P7').formato_antigo]), [100, 12, 88, -31.5, 3.5, 35, 0, 0, undefined]); }

    /* a reconstrução que NÃO FECHA não troca o guardado: a coleta de sempre segue nele, e ela é tentada de novo, até 3 vezes */
    const igual = (f, porque) => { assert.strictEqual(f.arq.formato, 2, porque); for (const k of ['P1', 'P2', 'P6', 'P7', 'P8', 'P9', 'P10', 'P11', 'P12']) assert.deepStrictEqual(f.arq.pedidos[k], ANTIGO().pedidos[k], porque + ' ' + k); };
    let f = mundo(EXT(), ANTIGO()); f.falha.E2 = true; let rf = await f.coleta(60);
    assert.ok(/transactions E2: caiu/.test(rf.reconstrucao_nao_fechou), JSON.stringify(rf)); igual(f, 'o extrato que falhou'); assert.strictEqual(f.arq.reconstrucao.tentativas, 1);
    f.falha = {}; rf = await f.coleta(60); assert.ok(rf.ok && f.arq.formato === 3 && !f.arq.reconstrucao); assert.deepStrictEqual(so(f.p('P1'), VENDIDO), [100, 12, 88], 'na rodada seguinte fecha');
    /* um extrato já lido que o TikTok não lista de novo (Codex #2580): não dá pra saber de qual pedido ele era */
    f = mundo(EXT().slice(1), ANTIGO()); rf = await f.coleta(60); assert.ok(rf.ok && /1 extrato\(s\) já lido\(s\) que o TikTok não listou de novo/.test(rf.reconstrucao_nao_fechou), JSON.stringify(rf)); igual(f, 'o extrato que não voltou');
    /* e nesse arquivo que ficou no formato de antes, a linha nova entra sem apagar o que o pedido tinha */
    f.extratos.push({ st: ST('E3', 1), trs: [ESTORNO('T8', 'P7', 5, 0.5), VENDA('T7', 'P5', 80, 9), VENDA('T6', 'P8', 15, 2)] }); rf = await f.coleta(60); assert.ok(rf.ok && f.arq.formato === 2 && f.arq.reconstrucao.tentativas === 2);
    assert.deepStrictEqual(so(f.p('P7'), VENDIDO).concat(so(f.p('P7'), SOMAS)), [100, 12, 88, -58.5, 6.5, 65, 0, 0]); assert.deepStrictEqual(so(f.p('P5'), VENDIDO), [80, 9, 71]); assert.deepStrictEqual(f.arq.pedidos.P1, ANTIGO().pedidos.P1); assert.deepStrictEqual(so(f.p('P8'), VENDIDO), [75, 9, 66], 'a parte nova da venda soma na guardada');
    /* e quando a reconstrução fecha DEPOIS disso (o TikTok volta a listar o extrato): os ajustes somados de antes, que viraram linha na coleta de sempre, saem — ficam só os relidos (Codex #2580) */
    f.extratos.unshift(EXT()[0]); rf = await f.coleta(60); assert.ok(rf.ok && f.arq.formato === 3 && rf.pedidos_do_formato_antigo === 5, JSON.stringify(rf));
    assert.deepStrictEqual(so(f.p('P7'), VENDIDO).concat(so(f.p('P7'), SOMAS), [f.p('P7').formato_antigo]), [100, 12, 88, -31.5, 3.5, 35, 0, 0, true], '30 (E2) + 5 (E3), e não 60 + 5 + 30 + 5'); assert.deepStrictEqual(so(f.p('P5'), VENDIDO), [80, 9, 71]); assert.ok(!f.p('P5').formato_antigo);
    assert.deepStrictEqual(so(f.p('P8'), VENDIDO).concat([f.p('P8').formato_antigo]), [115, 14, 101, true], 'a parte guardada (60) + as relidas (40 do E2 e 15 do E3), cada uma uma vez só (Codex #2580): e não 60 + 15 + 40 + 15');
    /* o extrato com mais páginas de lançamentos do que se lê (Codex #2580): não é extrato lido, nem na reconstrução nem na coleta de sempre */
    const grande = (m2) => { const ch = m2.ctx.chamar; m2.ctx.chamar = async (c, par) => (/E2\/statement_transactions/.test(c) ? { ok: true, corpo: { code: 0, data: { statement_transactions: [ESTORNO('T' + Math.random(), 'P1', 1, 0)], next_page_token: 'mais' } } } : ch(c, par)); return m2; };
    f = grande(mundo(EXT(), ANTIGO())); rf = await f.coleta(60); assert.ok(/passou de 20 páginas/.test(rf.reconstrucao_nao_fechou), JSON.stringify(rf)); igual(f, 'o extrato grande demais');
    const g = grande(mundo([{ st: ST('E5', 1), trs: [] }, { st: ST('E2', 2), trs: [] }])), rg = await g.coleta(60); assert.ok(!rg.ok && /transactions E2: passou de 20 páginas e o TikTok diz que há mais/.test(rg.erro) && !g.arq.extratos.E2 && g.arq.extratos.E5, JSON.stringify(rg));
    /* depois de 3 tentativas não relê mais tudo toda noite */
    f = mundo(EXT().slice(1), ANTIGO()); for (let i = 0; i < 3; i++) await f.coleta(60); assert.strictEqual(f.arq.reconstrucao.tentativas, 3); f.idas.length = 0; rf = await f.coleta(60);
    assert.ok(rf.ok && rf.reconstrucao_nao_fechou === null && f.idas.length === 1, 'a 4ª rodada é só a coleta de sempre: ' + f.idas.join(' ')); igual(f, 'parou de tentar');
    /* &refazer=1 num guardado do formato de antes É a reconstrução: tentada mesmo depois das 3 vezes; não fechou, nada é mexido (Codex #2580: reler por cima dobraria o que ele já tem somado) */
    f.idas.length = 0; const gravadas = f.gravou; rf = await f.coleta(60, { refazer: true }); assert.ok(!rf.ok && /o guardado ainda está no formato de antes e a reconstrução não fechou \(1 extrato\(s\) já lido\(s\) que o TikTok não listou de novo\): nada foi relido/.test(rf.erro), JSON.stringify(rf)); assert.strictEqual(f.gravou, gravadas); igual(f, 'o refazer que não fechou');
    f.extratos.unshift(EXT()[0]); rf = await f.coleta(60, { refazer: true }); assert.ok(rf.ok && f.arq.formato === 3, 'e fechando, troca: ' + JSON.stringify(rf)); assert.deepStrictEqual(so(f.p('P1'), VENDIDO).concat(so(f.p('P1'), SOMAS)), [100, 12, 88, -88, 12, 100, 0, 0]);
    /* a rodada que pede MAIS dias do que o guardado tem (Codex #2580): a reconstrução lê a janela pedida, não só até o extrato mais velho guardado */
    const jan = mundo([{ st: ST('E1', 90), trs: [VENDA('T0', 'P4', 50, 6)] }, { st: ST('E2', 30), trs: [VENDA('T1', 'P1', 100, 12)] }], { formato: 2, extratos: { E2: { id: 'E2', quando: AGORA - 30 * DIA } }, pedidos: { P1: { order_id: 'P1', tipo: 'ORDER', extrato_id: 'E2', receita: 100, tarifa: 12, repasse: 88, criado_em: 1 } } });
    const rj = await jan.coleta(120); assert.ok(rj.ok && rj.dias_pedidos === 120 && jan.arq.formato === 3 && jan.arq.extratos.E1, JSON.stringify(rj)); assert.deepStrictEqual(so(jan.p('P4'), VENDIDO), [50, 6, 44]);
    /* arquivo novo (nada guardado): nasce no formato 3, sem reconstrução */
    const n = mundo([{ st: ST('E1', 2), trs: [VENDA('T0', 'P1', 100, 12)] }]), rn = await n.coleta(); assert.ok(rn.ok && rn.migrados_do_formato_antigo === 0 && n.arq.formato === 3 && n.idas.length === 2); assert.deepStrictEqual(so(n.p('P1'), SOMAS), [0, 0, 0, 0, 0]); }

  console.log('ok — o financeiro do TikTok: cada linha do extrato guardada no pedido, a venda e o reembolso cada um no seu lugar, sem somar duas vezes, e a reconstrução do formato de antes');
})().catch((e) => { console.error(e); process.exit(1); });
