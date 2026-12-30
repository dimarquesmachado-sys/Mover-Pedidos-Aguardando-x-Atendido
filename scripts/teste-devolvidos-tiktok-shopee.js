'use strict';
/* 30/12/2026 — as vendas do TikTok e da Shopee com dinheiro devolvido ao comprador (lib/checkout/devolvidos-tiktok-shopee) e a entrada delas na conferência
   das notas, nas três empresas. Com os arquivos que as coletas guardam, de mentira, e um Bling de mentira. Prova:
   A) TikTok: entra quem tem reembolso ao comprador no extrato, com o dia da compra de Brasília e o valor no centavo; o registro só de ajuste entra sem número;
   B) Shopee: entra a devolução paga (REFUND_PAID) ou debitada na carteira; cancelada e em andamento não; soma por pedido; sem valor = sem número; o dia vem
      do número do pedido, e o que não é data vai sem dia;
   C) arquivo que não existe = nada, sem aviso; estragado = aviso (nunca "nenhuma"), e um canal não derruba o outro;
   D) ligado nas três empresas, junto do Magalu e do Mercado Livre, e a tela diz o canal. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = require('../lib/checkout/devolvidos-tiktok-shopee');
const NC = require('../lib/checkout/notas-cancelados-mkt');
const pastas = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dts-')); pastas.push(d); return d; };
let fim = false; process.on('beforeExit', () => { if (!fim) { console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });

const TK = (n) => '5770000000000000' + String(n).padStart(2, '0'), SEG = (iso) => Math.floor(Date.parse(iso) / 1000);
const FIN = () => ({ formato: 3, extratos: {}, pedidos: {
  [TK(1)]: { order_id: TK(1), tipo: 'ORDER', receita: 120, repasse: 100, reembolso_cliente: 120, ajustes_depois: -100, criado_em: SEG('2026-11-21T02:30:00Z') },   /* 20/11 às 23h30 em Brasília */
  [TK(2)]: { order_id: TK(2), tipo: 'ORDER', receita: 90, repasse: 75, reembolso_cliente: 30.1, ajustes_depois: -25, criado_em: SEG('2026-11-22T15:00:00Z') },
  [TK(3)]: { order_id: TK(3), tipo: 'ORDER', receita: 50, repasse: 41, reembolso_cliente: 0, ajustes_depois: 0, criado_em: SEG('2026-11-23T15:00:00Z') },
  [TK(4)]: { order_id: TK(4), tipo: 'REFUND', so_ajuste: true, formato_antigo: true, receita: 0, repasse: 0, reembolso_cliente: 12, ajustes_depois: -60, criado_em: SEG('2026-08-01T15:00:00Z') },
  [TK(5)]: { order_id: TK(5), tipo: 'ORDER', receita: 70, repasse: 60, reembolso_cliente: 70, ajustes_depois: -60, criado_em: null },
  [TK(6)]: { order_id: TK(6), tipo: 'ORDER', receita: 70, repasse: 60, ajustes_depois: -5 },   /* débito sem reembolso ao comprador: não é devolução de dinheiro */
  [TK(7)]: { order_id: TK(7), tipo: 'REFUND', so_ajuste: true, formato_antigo: true, receita: 0, repasse: 0, ajustes_depois: -60, criado_em: SEG('2026-08-02T15:00:00Z') },   /* guardado pela regra de antes: só o 1º ajuste, sem dizer se foi reembolso (Codex #2569) */
  [TK(8)]: { order_id: TK(8), tipo: 'ADJUSTMENT', so_ajuste: true, receita: 0, repasse: 0, ajustes_depois: 5, reembolso_cliente: 0, criado_em: SEG('2026-08-03T15:00:00Z') },   /* compensação a favor da loja */
} });
const DEV = () => ({ devolucoes: {
  R1: { return_sn: 'R1', order_sn: '261120AAAA0001', status: 'REFUND_PAID', refund_amount: 80.5 },
  R2: { return_sn: 'R2', order_sn: '261121AAAA0002', status: 'ACCEPTED', refund_amount: 40 },            /* a carteira tem o débito dela */
  R3: { return_sn: 'R3', order_sn: '261122AAAA0003', status: 'CANCELLED', refund_amount: 47.87 },
  R4: { return_sn: 'R4', order_sn: '261123AAAA0004', status: 'PROCESSING', refund_amount: 33 },          /* em andamento, sem débito */
  R5: { return_sn: 'R5', order_sn: '261124AAAA0005', status: 'REFUND_PAID', refund_amount: 10.1 }, R6: { return_sn: 'R6', order_sn: '261124AAAA0005', status: 'REFUND_PAID', refund_amount: 20.2 },
  R7: { return_sn: 'R7', order_sn: '261125AAAA0007', status: 'REFUND_PAID', refund_amount: 0 },
  R8: { return_sn: 'R8', order_sn: '269940AAAA0008', status: 'REFUND_PAID', refund_amount: 5 },          /* o começo não é uma data */
  R9: { return_sn: 'R9', order_sn: null, status: 'REFUND_PAID', refund_amount: 5 },
  /* Codex #2569: o débito do PEDIDO (sem o número da devolução) não diz de qual das devoluções é */
  S1: { return_sn: 'S1', order_sn: '261126AAAA0011', status: 'REFUND_PAID', refund_amount: 40 }, S2: { return_sn: 'S2', order_sn: '261126AAAA0011', status: 'PROCESSING', refund_amount: 60 },   /* uma paga, uma em andamento, débito do pedido */
  S3: { return_sn: 'S3', order_sn: '261127AAAA0012', status: 'ACCEPTED', refund_amount: 25.5 },                                                                                           /* a única do pedido, débito do pedido */
  S4: { return_sn: 'S4', order_sn: '261128AAAA0013', status: 'REFUND_PAID', refund_amount: 10 }, S5: { return_sn: 'S5', order_sn: '261128AAAA0013', status: 'REFUND_PAID', refund_amount: 15 }, /* as duas pagas, débito do pedido */
  S6: { return_sn: 'S6', order_sn: '261129AAAA0014', status: 'REFUND_PAID', refund_amount: 12 }, S7: { return_sn: 'S7', order_sn: '261129AAAA0014', status: 'PROCESSING', refund_amount: 30 },   /* uma paga, uma em andamento, SEM débito do pedido */
  S8: { return_sn: 'S8', order_sn: '261130AAAA0015', status: 'PROCESSING', refund_amount: 30 },                                                                                           /* crédito de devolução na carteira não prova nada */
} });
const CAR = () => ({ transacoes: { 1: { id: '1', tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -35.2, order_sn: '261121AAAA0002', refund_sn: 'R2', quando: 1 }, 2: { id: '2', tipo: 'ESCROW_VERIFIED_ADD', valor: 500, order_sn: '261123AAAA0004', quando: 1 }, 3: { id: '3', tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -9, order_sn: '261122AAAA0003', refund_sn: 'R3', quando: 1 },
  4: { id: '4', tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -40, order_sn: '261126AAAA0011', quando: 1 }, 5: { id: '5', tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -20, order_sn: '261127AAAA0012', quando: 1 },
  6: { id: '6', tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -25, order_sn: '261128AAAA0013', quando: 1 }, 7: { id: '7', tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: 30, order_sn: '261130AAAA0015', refund_sn: 'S8', quando: 1 } } });
function monta(o) {
  const d = pasta(), tk = pasta(), x = Object.assign({ fin: FIN(), dev: DEV(), car: CAR() }, o);
  if (x.fin !== null) fs.writeFileSync(path.join(tk, '_tiktok_financeiro_conta.json'), typeof x.fin === 'string' ? x.fin : JSON.stringify(x.fin));
  if (x.dev !== null) fs.writeFileSync(path.join(d, '_shopee_devolucoes.json'), typeof x.dev === 'string' ? x.dev : JSON.stringify(x.dev));
  if (x.car !== null) fs.writeFileSync(path.join(d, '_shopee_carteira.json'), typeof x.car === 'string' ? x.car : JSON.stringify(x.car));
  return { d, tk, ler: () => T.ler({ empresa: 'girassol', cacheDir: d, tiktokConta: 'conta', tiktokDir: tk }) };
}
const por = (r) => Object.fromEntries(r.pedidos.map((p) => [p.codigo, p]));

(async () => {
  /* ── A, B ── */
  { const r = monta().ler(), p = por(r); assert.deepStrictEqual(r.avisos, ['TikTok: 1 venda(s) antiga(s) com débito no extrato e sem a venda lida: não dá pra saber se o dinheiro voltou pro comprador, ficaram fora da conferência']);
    assert.ok(!p[TK(7)] && !p[TK(8)], 'o que não se sabe não entra como devolvida');
    assert.strictEqual(p['261126AAAA0011'].devolvido, null, 'uma paga e uma em andamento com débito do pedido: entra, sem número (não soma a em andamento)');
    assert.strictEqual(p['261127AAAA0012'].devolvido, 25.5, 'a única devolução do pedido: o débito do pedido é dela'); assert.strictEqual(p['261128AAAA0013'].devolvido, 25, 'as duas pagas: a soma');
    assert.strictEqual(p['261129AAAA0014'].devolvido, 12, 'sem débito do pedido, só a paga conta'); assert.ok(!p['261130AAAA0015'], 'crédito não é prova de devolução paga');
    assert.deepStrictEqual(p[TK(1)], { marketplace: 'tiktok', codigo: TK(1), numeros: [TK(1)], dia: '2026-11-20', devolvido: 120 }, 'o dia da compra é o de Brasília');
    assert.strictEqual(p[TK(2)].devolvido, 30.1, 'devolução de parte da venda, no centavo'); assert.ok(!p[TK(3)] && !p[TK(6)], 'sem reembolso ao comprador não entra');
    assert.deepStrictEqual([p[TK(4)].devolvido, p[TK(4)].dia], [null, '2026-08-01'], 'só o ajuste (a venda é mais velha que o extrato): entra sem o número'); assert.deepStrictEqual([p[TK(5)].dia, p[TK(5)].devolvido], [null, 70]);
    assert.deepStrictEqual(p['261120AAAA0001'], { marketplace: 'shopee', codigo: '261120AAAA0001', numeros: ['261120AAAA0001'], dia: '2026-11-20', devolvido: 80.5 });
    assert.deepStrictEqual([p['261121AAAA0002'].devolvido, p['261121AAAA0002'].dia], [40, '2026-11-21'], 'com o débito na carteira entra, e o devolvido é o que o comprador recebeu (não o débito)');
    assert.ok(!p['261122AAAA0003'], 'a cancelada não entra, nem com débito apontando pra ela'); assert.ok(!p['261123AAAA0004'], 'em andamento, sem débito, não entra');
    assert.strictEqual(p['261124AAAA0005'].devolvido, 30.3, 'duas devoluções do mesmo pedido: a soma'); assert.strictEqual(p['261125AAAA0007'].devolvido, null, 'sem valor é sem número, nunca zero');
    assert.deepStrictEqual([p['269940AAAA0008'].dia, p['269940AAAA0008'].devolvido], [null, 5], 'o que não é data vai sem dia'); assert.strictEqual(r.pedidos.length, 13);
    assert.deepStrictEqual(['261231ABCD12', '260230ABCD12', '2612311234567', 'X61231ABCD12', ''].map(T.diaDoPedidoShopee), ['2026-12-31', null, null, null, null]); }

  /* ── C ── */
  { assert.deepStrictEqual(monta({ fin: null, dev: null, car: null }).ler(), { pedidos: [], avisos: [] }, 'a empresa sem o canal: nada, sem aviso');
    let r = monta({ fin: '{' }).ler(); assert.ok(r.avisos.length === 1 && /^TikTok: não consegui ler o financeiro guardado/.test(r.avisos[0])); assert.strictEqual(r.pedidos.filter((p) => p.marketplace === 'shopee').length, 9, 'o TikTok estragado não tira a Shopee');
    r = monta({ fin: '{"pedidos":[]}' }).ler(); assert.ok(/^TikTok: /.test(r.avisos[0]) && r.pedidos.every((p) => p.marketplace === 'shopee'));
    r = monta({ dev: '[]' }).ler(); assert.ok(r.avisos.length === 2 && /^Shopee: não consegui ler as devoluções guardadas/.test(r.avisos[1])); assert.strictEqual(r.pedidos.filter((p) => p.marketplace === 'tiktok').length, 4);
    r = monta({ car: '{' }).ler(); assert.ok(r.avisos.length === 2 && /^Shopee: não consegui ler a carteira guardada, só entraram as devoluções que a Shopee já marca como pagas/.test(r.avisos[1])); assert.ok(!por(r)['261121AAAA0002'] && por(r)['261120AAAA0001']);
    for (const ruim of ['{"transacoes":[]}', '{}']) { r = monta({ car: ruim }).ler(); assert.ok(r.avisos.length === 2 && /^Shopee: não consegui ler a carteira guardada.*sem a lista de lançamentos/.test(r.avisos[1]), 'a carteira sem a lista é aviso (Codex #2569): ' + r.avisos.join(' | ')); assert.ok(!por(r)['261121AAAA0002'] && por(r)['261120AAAA0001']); }
    r = monta({ car: null }).ler(); assert.ok(r.avisos.length === 2 && /ainda não foi guardada/.test(r.avisos[1])); assert.ok(!por(r)['261121AAAA0002'] && !por(r)['261127AAAA0012'] && por(r)['261126AAAA0011'].devolvido === 40, 'sem a carteira, só o que a Shopee marca como pago');
    /* o formato 3 da coleta: o registro só de ajuste vale o número; sem reembolso e sem receita tirada não é devolução; a venda de que o extrato tirou receita
       sem dizer o reembolso entra sem número; e o arquivo que ainda não foi reconstruído (sem `formato`) não dá número nenhum */
    const f3 = FIN(); f3.pedidos[TK(9)] = { order_id: TK(9), tipo: 'REFUND', so_ajuste: true, reembolso_cliente: 9, ajustes_depois: -9, criado_em: SEG('2026-08-04T15:00:00Z') }; f3.pedidos[TK(10)] = { order_id: TK(10), tipo: 'ADJUSTMENT', so_ajuste: true, reembolso_cliente: 0, receita_estornada: 0, ajustes_depois: -9, criado_em: SEG('2026-08-04T15:00:00Z') };
    f3.pedidos[TK(12)] = { order_id: TK(12), tipo: 'REFUND', so_ajuste: true, reembolso_cliente: 30, receita_estornada: 50, reembolso_incompleto: true, ajustes_depois: -44, criado_em: SEG('2026-08-05T15:00:00Z') };
    f3.pedidos[TK(13)] = { order_id: TK(13), tipo: 'ORDER', formato_antigo: true, receita: 100, repasse: 88, reembolso_cliente: 0, receita_estornada: 50, reembolso_incompleto: true, ajustes_depois: -44, criado_em: SEG('2026-08-06T15:00:00Z') };
    f3.pedidos[TK(11)] = { order_id: TK(11), tipo: 'ORDER', receita: 100, repasse: 88, reembolso_cliente: 0, receita_estornada: 40, ajustes_depois: -35.2, criado_em: SEG('2026-11-22T15:00:00Z') };
    r = monta({ fin: f3, dev: null, car: null }).ler(); assert.deepStrictEqual([por(r)[TK(9)].devolvido, por(r)[TK(4)].devolvido, por(r)[TK(1)].devolvido], [9, null, 120]); assert.ok(!por(r)[TK(7)] && !por(r)[TK(10)], 'no formato 3, sem reembolso não é devolução');
    assert.deepStrictEqual([por(r)[TK(11)].devolvido, por(r)[TK(11)].dia], [null, '2026-11-22'], 'a receita tirada sem o reembolso escrito: entra, sem número');
    assert.strictEqual(por(r)[TK(13)].devolvido, null, 'a venda que ainda tem parte da regra de antes, com a receita tirada numa linha lida: entra, sem número (Codex #2580)');
    assert.strictEqual(por(r)[TK(12)].devolvido, null, 'uma linha diz o reembolso e outra não: um pedaço não é o número (Codex #2580)');
    assert.deepStrictEqual(r.avisos, ['TikTok: 1 venda(s) antiga(s) com débito no extrato e sem a venda lida: não dá pra saber se o dinheiro voltou pro comprador, ficaram fora da conferência'], 'só a que ficou da regra de antes');
    const f2 = FIN(); delete f2.formato; f2.pedidos[TK(11)] = f3.pedidos[TK(11)]; r = monta({ fin: f2, dev: null, car: null }).ler();
    assert.deepStrictEqual([por(r)[TK(1)].devolvido, por(r)[TK(2)].devolvido, por(r)[TK(4)].devolvido], [null, null, null], 'o arquivo da regra de antes: entra quem tem reembolso, sem número'); assert.ok(por(r)[TK(11)].devolvido === null && !por(r)[TK(7)]); assert.ok(r.avisos.length === 1 && /^TikTok: 1 venda\(s\) antiga\(s\)/.test(r.avisos[0]), 'a venda comum com débito não é "não sei": ' + r.avisos.join(' | '));
    assert.throws(() => T.ler({ empresa: 'x' }), /falta empresa\/cacheDir/); }

  /* ── D: as três empresas, pela conferência de verdade, e a tela ── */
  const CH = (n) => String(n).padStart(44, '4');
  function bling() {
    const B = { ped: {}, nf: {} };
    B.venda = (i, loja, dia, valor) => { B.ped[1000 + i] = { id: 1000 + i, numero: 80000 + i, numeroLoja: loja, data: dia, notaFiscal: { id: 2000 + i } }; B.nf[2000 + i] = { id: 2000 + i, numero: String(600 + i), tipo: 1, situacao: 5, dataEmissao: dia + ' 10:00:00', valorNota: valor, chaveAcesso: CH(i), contato: { id: 7000 + i, numeroDocumento: '11144477735' } }; };
    B.get = async (u) => { const q = new URL('http://x' + u), g = (k) => q.searchParams.get(k), mm = /^\/(nfe|pedidos\/vendas)\/(\d+)$/.exec(q.pathname);
      if (mm) { const d = (mm[1] === 'nfe' ? B.nf : B.ped)[mm[2]]; return d ? { ok: true, status: 200, data: { data: JSON.parse(JSON.stringify(d)) } } : { ok: false, status: 404 }; }
      const l = q.pathname === '/nfe' ? [] : Object.values(B.ped).filter((p) => p.data >= g('dataInicial') && p.data <= g('dataFinal')).map((p) => ({ id: p.id, numero: p.numero, numeroLoja: p.numeroLoja }));
      return { ok: true, status: 200, data: { data: +g('pagina') === 1 ? l : [] } }; };
    return B;
  }
  { const CE = require('../lib/checkout/cancelados-empresa'), CF = require('../lib/checkout/contexto-fundo'), CFG = require('../lib/checkout/config-empresa'), jan = CF.janelaRotinaPesada, log = console.log, bus = globalThis.fetch, mg = pasta(), tk = pasta();
    process.env.MAGALU_DATA_DIR = mg; process.env.TIKTOK_CACHE_DIR = tk; console.log = () => {}; CF.janelaRotinaPesada = () => ({ ok: true }); globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => '' });
    try { for (const emp of ['girassol', 'good', 'amb']) {
      const B = bling(), dd = pasta(), conta = CFG.configCheckout(emp).tiktokConta; B.venda(1, TK(2), '2026-11-22', 90); B.venda(2, '261120AAAA0001', '2026-11-20', 80.5);
      fs.writeFileSync(path.join(tk, '_tiktok_financeiro_' + conta + '.json'), JSON.stringify(FIN())); fs.writeFileSync(path.join(dd, '_shopee_devolucoes.json'), JSON.stringify(DEV())); fs.writeFileSync(path.join(dd, '_shopee_carteira.json'), JSON.stringify(CAR()));
      const deps = () => ({ CACHE_DIR: dd, CONFERIDOS_FILE: path.join(dd, 'conf.json'), path, readJson: (a, p) => { try { return JSON.parse(fs.readFileSync(a)); } catch (e) { return p; } }, writeJson: () => {}, fetch: async () => { throw new Error('sem rede'); }, blingGet: B.get, garantirToken: async () => 't', garantirSitCancel: async () => ({ ids: [], nomes: [] }), supaCfg: () => ({}), histCache: {} });
      const c = CE.criarCanceladosDaEmpresa(emp, { deps }); await c.conferirNotas();
      const l = NC.lista(dd), linhas = Object.fromEntries(l.linhas.map((x) => [x.codigo, [x.marketplace, x.valor, x.devolvido, x.estado]]));
      assert.deepStrictEqual(linhas, { [TK(2)]: ['tiktok', 90, 30.1, 'valendo'], '261120AAAA0001': ['shopee', 80.5, 80.5, 'valendo'] }, emp + ': ' + JSON.stringify(linhas));
      assert.deepStrictEqual([l.com_devolvido, l.devolvido_valendo], [2, 110.6], emp);
      fs.writeFileSync(path.join(tk, '_tiktok_financeiro_' + conta + '.json'), '{'); const r = await c.conferirNotas().catch(() => ({ ok: false, avisos: [] }));
      assert.ok(r.ok && r.avisos.some((a) => /^TikTok: não consegui ler o financeiro guardado/.test(a)), emp + ': o arquivo estragado é aviso, e a conferência segue'); assert.strictEqual(NC.lista(dd).linhas.length, 2, 'o que já estava conferido continua');
      if (emp === 'girassol') { const html = require('../lib/checkout/painel/dre-notas').renderizar({ LOGO: '/l', PREFIXO: '/g', NOME: 'G' }), js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')), els = {}, el = (i) => els[i] || (els[i] = { innerHTML: '', textContent: '', addEventListener() {} });
        const { canceladas } = new Function('document', 'location', 'history', 'addEventListener', 'fetch', js + '\nreturn { canceladas };')({ getElementById: el, body: { classList: { add() {}, remove() {} } } }, { search: '', pathname: '/' }, { replaceState() {} }, () => {}, () => new Promise(() => {}));
        const h = canceladas(l); for (const x of ['TikTok ' + TK(2), 'Shopee 261120AAAA0001', '<i>Devolvido</i>30,10', 'o dinheiro que o marketplace devolveu ao comprador naquela venda']) assert.ok(h.includes(x), x); } } }
    finally { console.log = log; CF.janelaRotinaPesada = jan; globalThis.fetch = bus; delete process.env.MAGALU_DATA_DIR; delete process.env.TIKTOK_CACHE_DIR; } }

  pastas.forEach((x) => fs.rmSync(x, { recursive: true, force: true })); fim = true;
  console.log('ok — as vendas do TikTok e da Shopee com dinheiro devolvido: do que as coletas guardam, pra conferência das notas');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
