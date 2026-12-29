'use strict';
/* 28/12/2026 — A SHOPEE NO RESUMO DO PERÍODO, auditoria do Codex: a devolução cancelada não absorve o custo das outras (A106), o dia que voltou sem o gasto
   não vira Ads zero (A107) e o Ads pago no repasse vale pro mês, não pros 6 dias da venda do dia (A108).
   Roda com: node scripts/teste-shopee-custo-certo.js */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { custoDasDevolucoes } = require('../lib/shopee-devolucoes'), ADS = require('../lib/shopee-ads'), REP = require('../lib/shopee-ads-repasse');
const { criarShopeeDaEmpresa } = require('../lib/checkout/shopee-empresa'), { desenharDespesasShopee } = require('../lib/checkout/render-despesas-shopee');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shp-custo-')); process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } });
const readJson = (a, d) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return d; } }, writeJson = (a, v) => fs.writeFileSync(a, JSON.stringify(v)), arq = (n) => path.join(dir, n);
const seg = (dia) => Date.parse(dia + 'T12:00:00-03:00') / 1000, SOMA = (r) => Math.round((Array.from(r.porDevolucao.values()).reduce((s, v) => s + v, 0) + r.semDevolucao.reduce((s, x) => s + x.valor, 0)) * 100) / 100;
const D = (return_sn, order_sn, o) => ({ [return_sn]: Object.assign({ return_sn, order_sn, status: 'ACCEPTED', criado_em: seg('2026-12-10'), refund_amount: 50, itens: [{ sku: 'K-' + return_sn, qtd: 1, devolvido: 50 }] }, o) });
const T = (id, valor, o) => ({ [id]: Object.assign({ tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -valor, order_sn: 'P1', refund_sn: null, quando: seg('2026-12-12') }, o) });
const J = (...l) => Object.assign({}, ...l), obj = (r) => Object.fromEntries(r.porDevolucao), C = { status: 'CANCELLED' };
const mod = criarShopeeDaEmpresa({ base: { json: () => {}, ehAdmin: () => false, CONFERIDOS_FILE: arq('c.json'), CACHE_DIR: dir, readJson, writeJson }, prefixo: '/x', shopee: () => ({ url: 'http://s', key: 'k', loja: 'amb' }), adsMaxDias: 30, fetch: async () => { throw new Error('sem rede'); } });

(async () => {
  /* ═══ A106 ═══ quem leva cada débito */
  let r = custoDasDevolucoes(J(D('R1', 'P1'), D('R2', 'P1', C)), T('t', 10)); assert.deepStrictEqual([obj(r), r.semDevolucao], [{ R1: 10 }, []], 'uma aceita e uma cancelada: a aceita leva tudo');
  r = custoDasDevolucoes(J(D('R1', 'P1'), D('R2', 'P1'), D('R3', 'P1')), T('t', 10)); assert.deepStrictEqual([obj(r), SOMA(r)], [{ R1: 3.33, R2: 3.33, R3: 3.34 }, 10], 'R$ 10 em três fecha');
  r = custoDasDevolucoes(J(D('R1', 'P1'), D('R2', 'P1'), D('R3', 'P1', { status: 'cancelled' })), J(T('a', 7, { refund_sn: 'R1' }), T('b', 5))); assert.deepStrictEqual(obj(r), { R1: 7, R2: 5 }, 'o débito sem dono vai pra que não tem o dela');
  r = custoDasDevolucoes(J(D('R1', 'P1'), D('R2', 'P1')), J(T('a', 7, { refund_sn: 'R1' }), T('b', 5, { refund_sn: 'R2' }), T('c', 0.03))); assert.deepStrictEqual(obj(r), { R1: 7.01, R2: 5.02 }, 'todas com o dela: divide entre todas');
  r = custoDasDevolucoes(J(D('R1', 'P1', C), D('R2', 'P2', C)), J(T('a', 4), T('b', 6, { refund_sn: 'R2', order_sn: 'P2' }), T('c', 1, { order_sn: 'P9' }), T('d', 2, { refund_sn: 'R9' }), T('e', 3, { order_sn: '' })));
  assert.deepStrictEqual([obj(r), r.semDevolucao.map((x) => [x.order_sn, x.refund_sn, x.valor, x.porque]), SOMA(r)], [{}, [['P1', null, 4, 'cancelada'], ['P2', 'R2', 6, 'cancelada'], ['P9', null, 1, 'nao_achei'], ['P1', 'R9', 2, 'nao_achei'], [null, null, 3, 'sem_pedido']], 16], 'o que não é de nenhuma é dito, e a soma fecha com o que foi debitado');
  r = custoDasDevolucoes(D('R1', 'P1'), J(T('a', 4, { tipo: 'ESCROW_VERIFIED_MINUS' }), T('b', -4), T('c', 0))); assert.deepStrictEqual([obj(r), r.semDevolucao], [{}, []], 'correção de repasse, crédito e zero não são débito de devolução');

  /* no resumo do período: o total, o SKU e o que ficou de fora */
  writeJson(arq('_shopee_devolucoes.json'), { devolucoes: J(D('R1', 'P1', { itens: [{ sku: 'A', qtd: 1, devolvido: 0 }, { sku: 'B', qtd: 1, devolvido: 0 }, { sku: 'C', qtd: 1 }] }), D('R2', 'P1', C), D('R3', 'P3', { itens: [] }), D('R4', 'P4', { itens: [] })) });
  writeJson(arq('_shopee_carteira.json'), { transacoes: J(T('a', 10), T('b', 2.5, { order_sn: 'P3' }), T('c', 6, { order_sn: 'P9' }), T('d', 9, { order_sn: 'P9', quando: seg('2026-11-02') })) });
  let s = mod.resumoShopee('2026-12-01', '2026-12-31').devolucoes;
  assert.deepStrictEqual([s.custo_real_na_carteira, s.por_sku.map((x) => [x.sku, x.custo_real, x.qtd]).sort(), s.debito_sem_devolucao], [12.5, [['A', 3.33, 1], ['B', 3.33, 1], ['C', 3.34, 1], ['sem sku', 2.5, 0]], { valor: 6, lancamentos: 1, casos: [{ order_sn: 'P9', valor: 6, porque: 'nao_achei' }] }], 'a soma dos SKUs é o custo; o débito solto é o do período');
  assert.deepStrictEqual([mod.resumoShopee('2026-11-01', '2026-11-30').devolucoes.debito_sem_devolucao.valor, mod.resumoShopee('2026-10-01', '2026-10-31').devolucoes.debito_sem_devolucao], [9, { valor: 0, lancamentos: 0, casos: [] }], 'cada um no dia do débito');

  /* ═══ A107 ═══ */
  const hoje = new Date(), dia = (n) => new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() - n)).toISOString().slice(0, 10), dela = (d) => d.split('-').reverse().join('-');
  const L = (n, o) => Object.assign({ date: dela(dia(n)), expense: 30, impression: 1000, clicks: 50, direct_order: 1, direct_gmv: 80, direct_roas: 2.67, broad_order: 2, broad_gmv: 300, broad_roas: 10, direct_item_sold: 1, broad_item_sold: 2 }, o);
  const coleta = async (linhas) => { const st = global.setTimeout; global.setTimeout = (f) => st(f, 0); try { return await ADS.coletarAds({ CACHE_DIR: dir, readJson, writeJson, path, pedirAoSync: async () => ({ dados: { resposta: { response: linhas } } }) }, 10); } finally { global.setTimeout = st; } };
  const res = (a, b) => ADS.resumoAds({ CACHE_DIR: dir, readJson, path }, dia(a), dia(b)), guardado = (n) => readJson(arq('_shopee_ads.json'), {}).dias[dia(n)];
  r = await coleta([L(2), L(1, { expense: 0, broad_gmv: 0, broad_order: 0 })]); assert.deepStrictEqual([r.ok, r.erro, r.dias_vistos, r.dias_novos, r.dias_sem_gasto], [true, null, 2, 2, 0]);
  assert.deepStrictEqual([res(2, 2).gasto, res(2, 2).roas, res(2, 2).acos, res(2, 2).cac, res(2, 2).ctr, res(1, 1).gasto, res(1, 1).dias, res(1, 1).roas], [30, 10, 10, 15, 5, 0, 1, null], 'o zero que a Shopee disse é zero');
  for (const sem of [null, undefined, '', 'x', true]) {
    r = await coleta([L(2, { expense: sem, broad_gmv: 120 }), L(1, { expense: 0 }), L(3, { expense: sem })]);
    assert.deepStrictEqual([r.ok, /2 dia\(s\) sem o gasto/.test(r.erro), r.dias_sem_gasto, guardado(2).gasto, guardado(2).gmv_amplo, guardado(3)], [true, true, 2, 30, 300, undefined], 'fica o último número lido, inteiro; o nunca lido segue sem leitura: ' + sem);
    const x = res(3, 2); assert.deepStrictEqual([x.gasto, x.acos, x.dias, x.dias_com_numero_antigo], [30, 10, 1, 1], 'e diz que é antigo');
  }
  r = await coleta([L(2)]); assert.deepStrictEqual([res(2, 2).dias_com_numero_antigo, r.erro], [0, null], 'lido de novo: deixa de ser antigo');
  assert.deepStrictEqual([(await coleta([L(5, { expense: null })])).ok, (await coleta([L(0, { expense: null })])).erro], [false, null], 'só veio dia sem gasto: a coleta não foi boa; o de hoje ainda está andando');
  await coleta([L(4, { broad_gmv: null, clicks: '' }), L(2, { broad_gmv: null })]); assert.deepStrictEqual([guardado(4).gasto, guardado(4).gmv_amplo, guardado(4).cliques, guardado(2).gmv_amplo], [30, null, null, 300], 'o campo que faltou: o que havia, ou null');
  { const x = res(4, 2); assert.deepStrictEqual([x.gasto, x.vendas, x.roas, x.acos, x.cac, x.ctr, x.dias, x.dias_sem_as_vendas], [60, 300, 10, 10, 15, 5, 2, 1], 'o dia sem as vendas fica fora do retorno'); const y = res(4, 4); assert.deepStrictEqual([y.gasto, y.vendas, y.roas, y.acos], [30, null, null, null]); }

  /* ═══ A108 ═══ o desconto de oito dias atrás, com o arquivo da venda do dia já podado */
  const ctx = { CACHE_DIR: dir, readJson, writeJson }, V = (sn, d, a, o) => ({ ['b' + sn]: Object.assign({ marketplace: 'shopee', numero_loja: sn, data: d, ads_escrow: a }, o) }), H = '2026-12-28', arqR = () => readJson(arq(REP.ARQ), null);
  const dizR = (de, ate, h) => { const x = REP.resumo(ctx, de, ate, h || H); return [x.valor, x.pedidos, x.sem_leitura, x.desde, x.parcial]; };
  writeJson(arq('_vendas_dia.json'), {}); assert.deepStrictEqual(dizR('2026-12-01', '2026-12-31'), [null, 0, 0, null, true], 'nada guardado: sem número, não zero');
  let vd = J(V('S1', '2026-12-14', 20), V('S2', '2026-12-15', 0), V('S3', '2026-12-16', null), V('M1', '2026-12-14', 9, { marketplace: 'ml' }), V('S4', '2026-12-16', 7, { cancelado_mkt: 1 }));
  assert.strictEqual(REP.anotar(ctx, vd, '2026-12-17', true), true); assert.deepStrictEqual(arqR(), { desde: '2026-12-14', lido_em: '2026-12-17', pedidos: { S1: ['2026-12-14', 20], S3: ['2026-12-16', null] } }); assert.strictEqual(REP.anotar(ctx, vd, '2026-12-17', true), false, 'igual: não regrava');
  for (const d of ['18', '19', '20', '21']) { vd = J(V('S3', '2026-12-16', 1.5), V('S5', '2026-12-' + d, 3)); if (d === '21') delete vd.bS3; REP.anotar(ctx, Object.assign(vd, V('Z' + d, '2026-12-' + String(+d - 3), 0, { marketplace: 'ml' })), '2026-12-' + d, true); }
  assert.deepStrictEqual(arqR().pedidos, { S1: ['2026-12-14', 20], S3: ['2026-12-16', 1.5], S5: ['2026-12-21', 3] }, 'o que saiu da janela fica; o que mudou nela é o de agora');
  REP.anotar(ctx, V('S6', '2026-12-22', 2), '2026-12-22', true); writeJson(arq('_vendas_dia.json'), V('S6', '2026-12-22', 4));
  assert.deepStrictEqual([dizR('2026-12-14', '2026-12-31', '2026-12-22'), dizR('2026-12-01', '2026-12-31', '2026-12-22'), dizR('2026-12-14', '2026-12-15', '2026-12-22'), dizR('2026-11-01', '2026-11-30', '2026-12-22')], [[28.5, 4, 0, '2026-12-14', false], [28.5, 4, 0, '2026-12-14', true], [20, 1, 0, '2026-12-14', false], [null, 0, 0, '2026-12-14', true]], 'o de oito dias atrás entra; e diz desde quando');
  assert.strictEqual(REP.anotar(ctx, {}, '2026-12-23'), false, 'a venda do dia vazia não apaga nada'); assert.strictEqual(Object.keys(arqR().pedidos).length, 4);
  { const g = REP.juntar(arqR(), V('S7', '2026-12-29', 1), '2026-12-30', true); assert.deepStrictEqual([g.desde, Object.keys(g.pedidos).length], ['2026-12-27', 5], 'ficou dias sem ler: a conta inteira recomeça, e o que já se sabia fica'); }
  { const g = REP.juntar(arqR(), J(V('S7', '2026-12-23', 1), V('S8', '2026-10-01', 5)), '2026-12-23', true); assert.ok(g.pedidos.S1 && g.pedidos.S8 && g.desde === '2026-12-14', 'um pedido de data velha não apaga o guardado'); }
  { const g = REP.juntar({ desde: '2026-12-20', lido_em: '2026-12-22', pedidos: { S1: ['2026-12-21', 5], S2: ['2026-12-21', 6], S0: ['2026-12-19', 7] } }, J(V('S1', '2026-12-21', 0), V('S2', '2026-12-20', 6, { cancelado_mkt: 1 })), '2026-12-22', true); assert.deepStrictEqual(Object.keys(g.pedidos), ['S0'], 'na janela, quem manda é a venda do dia: o que virou zero e o cancelado saem'); }
  { const g = REP.juntar({ desde: '2025-01-01', lido_em: '2026-12-22', pedidos: { V: ['2025-10-01', 1], N: ['2026-01-01', 1] } }, V('S7', '2026-12-23', 1), '2026-12-23', true); assert.deepStrictEqual(Object.keys(g.pedidos).sort(), ['N', 'S7'], 'guarda 400 dias'); }
  { const g = REP.juntar({ desde: 'x', pedidos: null }, V('S7', '2026-12-23', 1), '2026-12-23', true); assert.strictEqual(g.desde, '2026-12-20', 'o arquivo ilegível recomeça'); }
  /* Codex, no PR #2420: a loja sem venda por dias, lida todo dia, não perde o que já sabia; a que ninguém leu, sim. E o que saiu da guarda não é zero */
  { fs.unlinkSync(arq(REP.ARQ)); REP.anotar(ctx, V('D1', '2026-12-01', 20), '2026-12-01', true); for (let d = 2; d < 14; d++) REP.anotar(ctx, d < 8 ? V('D1', '2026-12-01', 20) : {}, '2026-12-' + String(d).padStart(2, '0'), true); writeJson(arq('_vendas_dia.json'), {}); assert.deepStrictEqual([arqR().lido_em, dizR('2026-12-01', '2026-12-13', '2026-12-13')], ['2026-12-13', [20, 1, 0, '2026-11-28', false]], 'doze dias sem venda nova, lidos');
    REP.anotar(ctx, V('D2', '2026-12-14', 3), '2026-12-14', true); assert.deepStrictEqual(dizR('2026-12-01', '2026-12-31', '2026-12-14'), [23, 2, 0, '2026-11-28', false], 'a venda nova não apaga o começo');
    for (const d of ['15', '16', '17', '18']) REP.anotar(ctx, V('D2', '2026-12-14', 3), '2026-12-' + d, false); assert.strictEqual(arqR().lido_em, '2026-12-14', 'a leitura que falhou não afirma nada'); REP.anotar(ctx, V('D3', '2026-12-19', 1), '2026-12-19', true); assert.deepStrictEqual([arqR().desde, dizR('2026-12-01', '2026-12-10', '2026-12-19')[0]], ['2026-12-16', null], 'cinco dias sem ler: há um buraco');
    { const h = REP.juntar({ desde: '2026-11-01', lido_em: '2026-12-10', pedidos: {} }, J(V('A', '2026-12-10', 5), V('B', '2026-12-15', 6)), '2026-12-15', true); assert.strictEqual(h.desde, '2026-12-12', 'a venda velha que sobrou no arquivo não prova o dia 11'); }
    let g = REP.juntar(null, {}, '2026-12-10', true); assert.deepStrictEqual(g, { desde: '2026-12-07', lido_em: '2026-12-10', pedidos: {} }, 'a loja nova sem venda: sabe que não teve, nos dias que leu'); assert.strictEqual(REP.juntar(null, {}, '2026-12-10', false), null); g = REP.juntar(null, V('N', '2026-12-10', 2), '2026-12-10', false); assert.deepStrictEqual([g.desde, g.lido_em, REP.juntar(g, V('N2', '2026-12-11', 2), '2026-12-11', true).desde], ['2026-12-07', null, '2026-12-08']);
    g = REP.juntar({ desde: '2025-01-01', lido_em: '2026-12-22', pedidos: { V: ['2025-01-10', 9] } }, V('S7', '2026-12-23', 1), '2026-12-23', true); assert.deepStrictEqual([g.desde, Object.keys(g.pedidos)], ['2025-11-18', ['S7']]); writeJson(arq(REP.ARQ), g); assert.deepStrictEqual(dizR('2025-01-01', '2025-01-31', '2026-12-23'), [null, 0, 0, '2025-11-18', true], 'o que já saiu da guarda é sem dado'); }
  /* o resumo da empresa leva isso, e a venda do dia anota ANTES de podar */
  { const agora = new Date().toISOString().slice(0, 10); fs.unlinkSync(arq(REP.ARQ)); writeJson(arq('_vendas_dia.json'), V('S9', agora, 12)); const c = mod.resumoShopee('2026-12-01', '2099-12-31').carteira; assert.deepStrictEqual([c.ads_pago_no_repasse, c.ads_pago_no_repasse_pedidos, c.ads_pago_no_repasse_desde, c.ads_pago_no_repasse_parcial, c.ads_pago_no_repasse_sem_leitura], [12, 1, new Date(Date.parse(agora) - 3 * 864e5).toISOString().slice(0, 10), true, 0]); assert.strictEqual(mod.resumoShopee('2026-01-01', '2026-01-31').carteira.ads_pago_no_repasse, null); }
  { const f = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'vendas-dia.js'), 'utf8'), a = f.indexOf("require('../shopee-ads-repasse').anotar({ CACHE_DIR, readJson, writeJson }, atual, isoD(hoje), leuTudo)"), p = f.indexOf('v.data < corteS) delete atual[k]'); assert.ok(a > 0 && p > a, 'anota antes da poda'); }

  /* ═══ a tela ═══ */
  const tela = (d) => { const el = {}; desenharDespesasShopee(d, { el, MOD: '/x', BRL: (v) => 'R$' + v, dBR: (x) => x, N: String, MOTIVO_SHP: {}, NOME_TIPO_SHP: {} }); return el.innerHTML; }, base = { carteira: {}, devolucoes: { maiores: [] } };
  assert.ok(/Ads \(consumo\)<\/div><div[^>]*><span class="dim">sem dado</.test(tela(Object.assign({ ads: { gasto: 0, dias: 0 } }, base)))); assert.ok(/Ads \(consumo\)<\/div><div[^>]*>R\$0</.test(tela(Object.assign({ ads: { gasto: 0, dias: 3 } }, base))));
  assert.ok(/ROAS<\/div><div[^>]*><span class="dim">sem as vendas</.test(tela(Object.assign({ ads: { gasto: 5, dias: 1, roas: null, vendas: null } }, base)))); assert.ok(/ROAS<\/div><div[^>]*>4× · R\$20</.test(tela(Object.assign({ ads: { gasto: 5, dias: 1, roas: 4, vendas: 20 } }, base))));
  assert.ok(/Mais <b>R\$6<\/b> que a Shopee debitou/.test(tela({ ads: {}, carteira: {}, devolucoes: { maiores: [], debito_sem_devolucao: { valor: 6 } } })) && !/Mais <b>/.test(tela(Object.assign({ ads: {} }, base))));
  console.log('ok — a Shopee no resumo: o custo da devolução fecha com o que ela debitou, o Ads sem leitura não é zero, e o Ads do repasse vale pro mês inteiro');
})().catch((e) => { console.error('✗', (e && e.stack) || e); process.exit(1); });
