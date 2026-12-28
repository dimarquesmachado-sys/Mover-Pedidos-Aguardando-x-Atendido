'use strict';
/* 28/12/2026 — auditoria do Codex, A163: "A entrega de um pacote pode virar contestação pelo estorno de outro". O pedido de R$ 300 em dois pacotes: o A devolvido
   no dia 1º com a nota cancelada, o B entregue no dia 3 com a nota valendo. Dava "entregue depois do estorno, vale contestar", e R$ 300 pra tratar. Cada pacote
   com a entrega, o estorno, a nota e o valor dele (lib/magalu-cancelados), o cruzamento e o aviso do dashboard. Pedidos inventados: o repositório é público. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const MC = require('../lib/magalu-cancelados'), { cruzar } = require('../lib/magalu-cruzar');
const reais = (v) => ({ total: Math.round(v * 100), normalizer: 100, commission: { total: Math.round(v * 14.8) }, freight: { total: Math.round(v * 5) } });
const nf = (chave, status) => [{ key: chave, issued_at: '2026-11-28', status: { id: status || 'approved' } }];
const pac = (valor, o) => Object.assign({ status: 'delivered', amounts: reais(valor), seller: { name: 'x' }, shipping: { shipped_at: '2026-11-29' } }, o);
const ped = (deliveries, o) => Object.assign({ code: '1500000000000001', status: 'delivered', approved_at: '2026-11-28', updated_at: '2026-12-04', amounts: reais(300), deliveries }, o);
const devolvido = (dia) => [{ external_id: 'r', date: dia }], entregue = (dia) => ({ shipped_at: '2026-11-29', delivered_at: dia });
const R = (d, o) => MC.resumirPedido(ped(d, o)), T = (...l) => MC.totalNoPeriodo(l, '2026-12-01', '2026-12-31');
const B = pac(200, { shipping: entregue('2026-12-03'), invoices: nf('B') });   /* o que chegou direitinho */

/* 1) o caso da ficha: nada a tratar, nada a contestar */
{ const r = R([pac(100, { returns: devolvido('2026-12-01'), invoices: nf('A', 'cancelled') }), B]), t = T(r);
  assert.deepStrictEqual([r.classe, r.parcial, r.a_conferir, r.nota_dividida, r.valor_pedido, r.valor_do_pedido, r.comissao, r.frete, r.notas.map((n) => n.chave), r.entregue_em, r.entregas_parciais], ['estornado_apos_envio', true, false, false, 100, 300, 14.8, 5, ['A'], null, true]);
  assert.deepStrictEqual([t.a_descontar, t.valor_a_descontar, t.nfs_ja_canceladas, t.valor_nfs_ja_canceladas, t.a_conferir, t.por_classe], [0, 0, 1, 100, 0, {}]); }
/* a nota do A ainda vale: R$ 100, e não R$ 300 */
{ const t = T(R([pac(100, { returns: devolvido('2026-12-01'), invoices: nf('A') }), B])); assert.deepStrictEqual([t.a_descontar, t.valor_a_descontar, t.comissao_a_descontar, t.por_classe], [1, 100, 14.8, { estornado_apos_envio: 1 }]); }
/* o caso grave de verdade, no MESMO pacote, segue aparecendo — sozinho ou com outro ao lado, em qualquer ordem */
{ const A = pac(100, { returns: devolvido('2026-12-01'), shipping: entregue('2026-12-02'), invoices: nf('A') });
  for (const l of [[A], [A, B], [B, A]]) assert.strictEqual(R(l).classe, 'entregue_apos_estorno');
  assert.deepStrictEqual([R([A, B]).valor_pedido, R([A]).valor_pedido, R([A]).parcial], [100, 300, false], 'num pacote só, o valor é o do pedido');
  assert.strictEqual(R([pac(100, { returns: devolvido('2026-12-02').concat(devolvido('2026-12-09')), shipping: entregue('2026-12-05'), invoices: nf('A') }), B]).classe, 'entregue_apos_estorno', 'vale o 1º estorno do pacote'); }

/* 2) o pacote cancelado que nunca saiu, com o outro já entregue: é a nota DELE que se cancela */
{ const A = { status: 'cancelled', shipping: { cancelled_at: '2026-12-01' }, invoices: nf('A') }, r = R([pac(100, A), B]);
  assert.deepStrictEqual([r.classe, r.valor_pedido, r.enviado_em, r.cancelado_em, /cancelar a NF/.test(r.acao_sugerida)], ['nf_sem_saida', 100, null, '2026-12-01', true]);
  /* a MESMA nota nos dois pacotes: não se cancela */
  const m = R([pac(100, Object.assign({}, A, { invoices: nf('AB') })), pac(200, { shipping: entregue('2026-12-03'), invoices: nf('AB') })]);
  assert.ok(m.nota_dividida && !m.a_conferir && /nao cancelar/.test(m.acao_sugerida) && m.valor_pedido === 100); const x = cruzar([m], {}, {}).linhas[0]; assert.ok(/nao cancelar/.test(x.acao) && x.valor_pedido === 100 && x.valor_do_pedido === 300 && x.a_conferir === false);
  assert.ok(/cancelar a NF/.test(cruzar([r], {}, {}).linhas[0].acao)); }

/* 3) sem rateio que se prove: à parte, nunca no total */
{ const A = { returns: devolvido('2026-12-01'), invoices: nf('A') };
  for (const [q, l] of [['sem o valor do pacote', [pac(100, Object.assign({ }, A, { amounts: undefined })), B]], ['valor zero', [pac(0, A), B]], ['maior que o pedido', [pac(301, A), B]], ['a nota é só do outro pacote', [pac(100, { returns: A.returns }), B]]]) {
    const r = R(l), t = T(r); assert.deepStrictEqual([r.a_conferir, r.valor_pedido, r.comissao, r.frete, r.valor_do_pedido, r.tem_nf], [true, null, null, null, 300, true], q);
    assert.deepStrictEqual([t.a_descontar, t.valor_a_descontar, t.comissao_a_descontar, t.a_conferir, t.valor_a_conferir, t.por_classe], [0, 0, 0, 1, 300, {}], q);
    assert.strictEqual(cruzar([r], {}, {}).linhas[0].a_conferir, true, q); }
  /* sem a nota do pacote que caiu, nada se afirma da nota do outro (Codex #2373): nem que é a mesma, nem que já foi cancelada, nem que se cancela */
  const nunca = { status: 'cancelled', shipping: { cancelled_at: '2026-12-01' } };
  for (const [q, l] of [['nunca saiu', [pac(100, nunca), B]], ['devolvido', [pac(100, { returns: A.returns }), B]], ['a nota do outro cancelada', [pac(100, nunca), Object.assign({}, B, { invoices: nf('B', 'cancelled') })]],
    ['a nota dele sem a chave', [pac(100, Object.assign({ invoices: [{ issued_at: '2026-11-28' }] }, nunca)), B]], ['dois caíram, um sem nota', [pac(50, A), pac(50, nunca), B]]]) {
    const r = R(l), t = T(r), x = cruzar([r], {}, {}).linhas[0]; assert.deepStrictEqual([r.nota_incerta, r.nota_dividida, r.a_conferir, t.a_conferir, t.nfs_ja_canceladas, t.a_descontar], [true, false, true, 1, 0, 0], q);
    for (const a of [r.acao_sugerida, x.acao]) assert.ok(/conferir no portal antes de cancelar/.test(a) && !/MESMA/.test(a), q + ': ' + a); assert.notStrictEqual(x.situacao, 'nf_ja_cancelada', q); }
  /* falta só o valor: a nota é a dele, e a sugestão vale */
  { const r = R([pac(0, Object.assign({ invoices: nf('A') }, nunca)), B]); assert.ok(r.a_conferir && !r.nota_incerta && /cancelar a NF \(se no prazo\)/.test(r.acao_sugerida)); }
  /* ninguém tem nota: não há o que conferir; e o não pago e o de teste seguem dizendo o que são */
  { const semNota = [pac(100, nunca), pac(200, { shipping: entregue('2026-12-03') })], r = R(semNota); assert.deepStrictEqual([r.nota_incerta, r.a_conferir, r.classe], [false, false, 'pago_cancelado_sem_nf']);
    assert.ok(/homologacao/.test(R([pac(100, nunca), B], { customer: { name: 'Pedido teste' } }).acao_sugerida)); }
  const t = T(R([pac(100, A), B]), R([pac(0, A), B])); assert.deepStrictEqual([t.pedidos_no_periodo, t.a_descontar, t.valor_a_descontar, t.a_conferir, t.valor_a_conferir], [2, 1, 100, 1, 300], 'os dois juntos'); }

/* 4) o pedido cancelado por inteiro: todos os pacotes, o valor do pedido */
{ const c = { status: 'cancelled' }, A = pac(100, { status: 'cancelled', returns: devolvido('2026-12-01'), invoices: nf('A') });
  let r = R([A, pac(200, { status: 'cancelled', invoices: nf('B') })], c); assert.deepStrictEqual([r.classe, r.parcial, r.valor_pedido, r.notas.length], ['estornado_apos_envio', false, 300, 2]);
  r = R([A, B], c); assert.deepStrictEqual([r.classe, r.valor_pedido, r.a_conferir], ['entregue_e_cancelado', 300, false], 'um devolvido e o outro com o cliente, sem devolução: conferir, não contestar nem dar entrada');
  r = R([pac(100, { status: 'cancelled', invoices: nf('A') }), pac(200, { status: 'cancelled', shipping: entregue('2026-12-03'), invoices: nf('B') })]); assert.deepStrictEqual([r.parcial, r.classe, r.valor_pedido], [false, 'entregue_e_cancelado', 300], 'todos os pacotes caíram, mesmo com o pedido em outra situação'); }
/* dois pacotes que caíram de três: somam os dois */
{ const r = R([pac(50, { returns: devolvido('2026-12-01'), invoices: nf('A') }), pac(70, { returns: devolvido('2026-12-02'), invoices: nf('C') }), pac(180, { shipping: entregue('2026-12-03'), invoices: nf('B') })]); assert.deepStrictEqual([r.valor_pedido, r.notas.map((n) => n.chave), r.data_evento], [120, ['A', 'C'], '2026-12-02']); }
/* o registro guardado antes de hoje (sem os campos novos) soma como sempre */
{ const t = MC.totalNoPeriodo([{ classe: 'nf_sem_saida', conta_no_faturamento: true, cancelado: true, notas: [], valor_pedido: 40, comissao: 5, data_evento: '2026-12-02' }]); assert.deepStrictEqual([t.a_descontar, t.valor_a_descontar, t.a_conferir, t.valor_a_conferir], [1, 40, 0, 0]); }
assert.deepStrictEqual([R([B]), MC.resumirPedido({ status: 'cancelled', code: '1' }).classe, MC.resumirPedido(null)], [null, 'nao_pago', null]);

/* 5) o dashboard: o aviso, com o valor fora do total */
{ const h = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/dashboard.html'), 'utf8'), i = h.indexOf('function desenharDespesasMagalu(d){'), f = h.indexOf('async function carregarDespesasTikTok(){', i); assert.ok(i > 0 && f > i);
  const desenha = (d) => { const el = {}; new Function('document', 'BRL', 'd', h.slice(i, f) + 'desenharDespesasMagalu(d);')({ getElementById: () => el }, (v) => 'R$ ' + v.toFixed(2).replace('.', ','), d); return el.innerHTML; };
  const com = desenha(T(R([pac(0, { returns: devolvido('2026-12-01'), invoices: nf('A') }), B]))), sem = desenha(T(R([pac(100, { returns: devolvido('2026-12-01'), invoices: nf('A') }), B])));
  assert.ok(/<b>1<\/b> pedido\(s\) em vários pacotes[^•]*Fora do total; os pedidos inteiros somam R\$ 300,00/.test(com) && /<b>R\$ 0,00<\/b>/.test(com), com); assert.ok(!/vários pacotes/.test(sem) && /<b>R\$ 100,00<\/b>/.test(sem)); }
console.log('ok — Codex A163: cada pacote do Magalu com a entrega, o estorno, a nota e o valor dele; o que não dá pra ratear fica à parte, e o pedido de um pacote só não muda');
