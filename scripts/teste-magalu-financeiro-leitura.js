'use strict';
/* 24/12/2026 — A LEITURA DO FINANCEIRO DO MAGALU (lib/magalu-financeiro-leitura).
   O dashboard lia `SHIPPING_COST` ("Custo total do frete" — o frete do COMPRADOR) como o frete da loja e nem olhava pra
   `SHIPPING_SHARE` (a coparticipação). Os pedidos daqui são INVENTADOS, no formato que a API manda (visto na rota
   /magalu/financeiro em 24/12 e conferido contra o portal): o repositório é público, venda de verdade não entra (Codex 25/12, item 19).
   Exerce o código de produção em todas as pontas (a caça — lib/checkout/magalu-caca — é provada em
   scripts/teste-fonte-financeira.js, com o mesmo formato):
     A. a peça (o que cada transação é; o que não se sabe fica dito);
     B. a rota /magalu/financeiro-lote e a sonda /magalu/financeiro (magalu-oauth.tratar), nas três empresas;
     C. o dashboard do dia (lib/checkout/vendas-dia): o frete da venda é a coparticipação, o 'real' lido pelo campo errado é
        relido, zero liquidado é real, a prévia segue provisória;
     D. o banco de frete por SKU aprendido do campo errado é posto de lado uma vez (lib/checkout/magalu-frete);
     E. o painel (lib/checkout/painel/dashboard.html, a tela das três): o zero liquidado é o frete do pedido. */
const assert = require('assert');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { EventEmitter } = require('events');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-fin-'));
for (const n of Object.keys(process.env)) if (/_MAGALU_CLIENT_(ID|SECRET|UUID)$/.test(n)) delete process.env[n];
Object.assign(process.env, { ADMIN_KEY: 'chave-do-teste', MAGALU_CLIENT_ID: 'cid', MAGALU_CLIENT_SECRET: 'segredo-do-teste-123',
  MAGALU_DATA_DIR: dir, MAGALU_NF_DIR: path.join(dir, 'nf'), EMPRESAS: 'girassol,good,amb' });

const { resumirTransacoes } = require('../lib/magalu-financeiro-leitura');
const magalu = require('../magalu-oauth');
const { criarVendasSyncDaEmpresa } = require('../lib/checkout/vendas-dia');

/* a transação como a API manda: o valor em centavos, com o divisor */
const tx = (category, subcategory, type, reais, description) => ({ category, subcategory, type, value: Math.round(reais * 100), normalizer: 100, description });
/* as 2 pernas de R$ 500,00 (R$ 1.000,00): coparticipação R$ 145,90; o comprador pagou R$ 199,90 de frete; líquido do portal R$ 695,10 */
const GRANDE = [tx('SALE', 'PRODUCT', 'CREDIT', 1000.00), tx('SHIPPING_COST', 'FREIGHT', 'DEBIT', 199.90, 'Custo total do frete'),
  tx('FEES', 'PLATFORM', 'DEBIT', 11.00, 'Tarifa fixa do item'), tx('FEES', 'PAYMENT_PROCESSING', 'DEBIT', 20.00), tx('COMMISSION', 'SERVICE', 'DEBIT', 32.00),
  tx('COMMISSION', 'TECHNOLOGY', 'DEBIT', 96.00), tx('SHIPPING_SHARE', 'FREIGHT', 'DEBIT', 145.90, 'Coparticipação de frete compartilhado por item')];
/* o kit de R$ 50,00 (abaixo de R$ 79, Agência): 4% = R$ 2,00; o comprador pagou R$ 12,50; líquido do portal R$ 35,60 */
const PEQUENO = [tx('SALE', 'PRODUCT', 'CREDIT', 50.00), tx('FEES', 'PLATFORM', 'DEBIT', 5.00), tx('SHIPPING_COST', 'FREIGHT', 'DEBIT', 12.50),
  tx('COMMISSION', 'TECHNOLOGY', 'DEBIT', 4.80), tx('COMMISSION', 'SERVICE', 'DEBIT', 1.60), tx('FEES', 'PAYMENT_PROCESSING', 'DEBIT', 1.00), tx('SHIPPING_SHARE', 'FREIGHT', 'DEBIT', 2.00)];
const PREVIA = [tx('SALE', 'PRODUCT', 'CREDIT', 100), tx('COMMISSION', 'SERVICE', 'DEBIT', 14.80)];                                   /* o frete ainda não foi liquidado */
const SEM_SHARE = [tx('SALE', 'PRODUCT', 'CREDIT', 50), tx('COMMISSION', 'SERVICE', 'DEBIT', 7.40), tx('FEES', 'PLATFORM', 'DEBIT', 5), tx('SHIPPING_COST', 'FREIGHT', 'DEBIT', 12.90)];   /* só o frete do comprador: a coparticipação ainda não veio */
const CREDITADO = SEM_SHARE.concat([tx('SHIPPING_SHARE', 'FREIGHT', 'DEBIT', 10), tx('SHIPPING_SHARE', 'FREIGHT', 'CREDIT', 10)]);

/* ═══ A — a peça ═══ */
{
  const g = resumirTransacoes(GRANDE);
  assert.deepStrictEqual([g.coparticipacao, g.coparticipacao_na_api, g.frete_liquidado, g.frete_comprador], [145.90, true, true, 199.90], 'a coparticipação é a linha SHIPPING_SHARE; o SHIPPING_COST é o frete do comprador');
  assert.deepStrictEqual([g.sale, g.comissao, g.mdr, g.tarifa_fixa], [1000.00, 128.00, 20.00, 11.00], 'venda, comissão (serviço + tecnologia), MDR e a tarifa fixa');
  assert.strictEqual(Math.round((g.comissao + g.mdr) / g.sale * 10000) / 100, 14.8, 'os serviços são os 14,80% do contrato');
  assert.deepStrictEqual([g.repasse, g.saldo_liquido], [695.10, 695.10], 'o repasse é o líquido do portal: NÃO desconta o frete do comprador (era R$ 495,20)');
  const p = resumirTransacoes(PEQUENO);
  assert.deepStrictEqual([p.coparticipacao, p.frete_comprador, p.tarifa_fixa, p.repasse], [2.00, 12.50, 5.00, 35.60], 'o kit abaixo de R$ 79: 4% de coparticipação, líquido R$ 35,60');
  assert.deepStrictEqual([p.desconhecidas, g.desconhecidas, p.tem_devolucao], [[], [], false], 'nada desconhecido nos dois');

  const pv = resumirTransacoes(PREVIA);
  assert.deepStrictEqual([pv.coparticipacao, pv.frete_liquidado, pv.coparticipacao_na_api, pv.comissao], [null, false, false, 14.80], 'a prévia: sem linha de frete, a coparticipação NÃO se sabe (null, nunca zero)');
  const cr = resumirTransacoes(CREDITADO); assert.deepStrictEqual([cr.coparticipacao, cr.frete_liquidado, cr.coparticipacao_na_api], [0, true, true], 'a coparticipação cobrada e devolvida: o Magalu disse, e é zero de verdade');
  const ss = resumirTransacoes(SEM_SHARE);
  assert.deepStrictEqual([ss.coparticipacao, ss.frete_liquidado, ss.coparticipacao_na_api, ss.repasse], [null, false, false, 37.60], 'o frete do comprador sem a linha da coparticipação: NÃO se sabe (era zero; 10 de 11 vendas da AMBTotal tinham)');

  /* 25/12/2026 — o pedido entregue SEM coparticipação e com campanha (VAPT; valores inventados), no formato da API:
     nenhuma linha de frete, e o desconto da campanha saindo (DISCOUNT) e voltando (PROMOTION) */
  const CAMPANHA = [tx('PROMOTION', 'PERCENTAGE_DISCOUNT', 'CREDIT', 20.00, 'Reembolso ref.: Acelera Novembro Magalu - com 8% off'), tx('SALE', 'PRODUCT', 'CREDIT', 250.00), tx('FEES', 'PLATFORM', 'DEBIT', 5.00),
    tx('DISCOUNT', 'PRODUCT', 'DEBIT', 20.00, 'Desconto do Item'), tx('FEES', 'PAYMENT_PROCESSING', 'DEBIT', 5.00), tx('COMMISSION', 'SERVICE', 'DEBIT', 8.00), tx('COMMISSION', 'TECHNOLOGY', 'DEBIT', 24.00)];
  const cp = resumirTransacoes(CAMPANHA);
  assert.deepStrictEqual([cp.desconto_item, cp.promocao_reembolso, cp.desconhecidas, cp.repasse], [20.00, 20.00, [], 208.00], 'a campanha tem nome próprio (não é "desconhecida"): o desconto do item e o reembolso do Magalu se anulam no repasse');
  assert.deepStrictEqual([Math.round((cp.comissao + cp.mdr) * 100) / 100, cp.tarifa_fixa, Math.round((cp.comissao + cp.mdr) / cp.sale * 10000) / 100], [37, 5, 14.8], 'os serviços são 14,80% do preço CHEIO (R$ 250,00), não do preço com o desconto');
  assert.deepStrictEqual([cp.coparticipacao, cp.frete_liquidado, cp.frete_comprador], [null, false, 0], 'e o pedido sem coparticipação NÃO traz linha de frete nenhuma: pelas transações não dá pra dizer que liquidou');
  assert.deepStrictEqual([resumirTransacoes([tx('DISCOUNT', 'PRODUCT', 'DEBIT', 10)]).repasse, resumirTransacoes([tx('DISCOUNT', 'PRODUCT', 'CREDIT', 4), tx('DISCOUNT', 'PRODUCT', 'DEBIT', 10)]).desconto_item, resumirTransacoes([tx('PROMOTION', 'X', 'DEBIT', 3), tx('PROMOTION', 'X', 'CREDIT', 10)]).promocao_reembolso, GRANDE && resumirTransacoes(GRANDE).desconto_item], [-10, 6, 7, 0], 'o desconto sem reembolso SAI do repasse; cada um pelo sinal dele');
  const soShare = resumirTransacoes([tx('SALE', 'PRODUCT', 'CREDIT', 100), tx('SHIPPING_SHARE', 'FREIGHT', 'DEBIT', 35.90)]);
  assert.deepStrictEqual([soShare.coparticipacao, soShare.frete_liquidado, soShare.repasse], [35.90, true, 64.10], 'a linha de coparticipação sozinha já é frete liquidado');
  const estorno = resumirTransacoes(GRANDE.concat([tx('SHIPPING_SHARE', 'FREIGHT', 'CREDIT', 45.90)]));
  assert.deepStrictEqual([estorno.coparticipacao, estorno.repasse], [100.00, 741], 'o crédito de coparticipação abate (e volta pro repasse)');
  const credFrete = resumirTransacoes(PEQUENO.concat([tx('SHIPPING_COST', 'FREIGHT', 'CREDIT', 12.50)]));
  assert.deepStrictEqual([credFrete.frete_comprador_credito, credFrete.repasse, credFrete.coparticipacao], [12.50, 35.60, 2.00], 'crédito de SHIPPING_COST também fica fora do repasse e da coparticipação');
  const dev = resumirTransacoes(PEQUENO.concat([tx('REFUND', 'PRODUCT', 'DEBIT', 50.00)]));
  assert.deepStrictEqual([dev.refund, dev.tem_devolucao, dev.repasse], [50.00, true, -14.40], 'a devolução (REFUND) sai do repasse e é marcada');
  const novo = resumirTransacoes(PEQUENO.concat([tx('ANTECIPATION', 'FEE', 'DEBIT', 1.00), { category: 'OUTRA', type: 'CREDIT', value: 250, normalizer: 100 }]));
  assert.deepStrictEqual(novo.desconhecidas, [{ categoria: 'ANTECIPATION', sub: 'FEE', tipo: 'DEBIT', valor: 1.00 }, { categoria: 'OUTRA', sub: null, tipo: 'CREDIT', valor: 2.50 }], 'categoria que a peça não conhece é LISTADA');
  assert.deepStrictEqual([novo.repasse, novo.comissao, novo.coparticipacao], [37.10, 6.40, 2.00], '…entra no repasse pelo sinal dela e não se mistura à comissão nem ao frete');

  assert.strictEqual(resumirTransacoes([{ category: 'SALE', type: 'CREDIT', value: 12345, normalizer: 1000 }]).sale, 12.35, 'o divisor é o da transação');
  assert.strictEqual(resumirTransacoes([{ category: 'SALE', type: 'CREDIT', value: 12345 }]).sale, 123.45, 'sem divisor, centavos');
  assert.strictEqual(resumirTransacoes([{ category: 'SALE', type: 'CREDIT', value: 'x' }, null]).sale, 0, 'valor ilegível não vira NaN');
  for (const vazio of [undefined, null, [], 'x']) assert.deepStrictEqual([resumirTransacoes(vazio).coparticipacao, resumirTransacoes(vazio).repasse, resumirTransacoes(vazio).frete_liquidado], [null, 0, false], 'sem transações: nada liquidado');
}

function chamar(caminho) {
  return new Promise((ok, erro) => {
    const req = new EventEmitter(); req.method = 'GET'; req.headers = {}; req.url = caminho;
    const res = { _s: 0, _h: {}, _b: '', setHeader(k, v) { this._h[k] = v; }, writeHead(s, h) { this._s = s; Object.assign(this._h, h || {}); }, end(b) { this._b = String(b == null ? '' : b); ok(JSON.parse(this._b)); } };
    magalu.tratar(req, res, new URL('http://x' + caminho)).then((tratou) => { if (!tratou) erro(new Error('ninguém tratou ' + caminho)); }, erro);
    setImmediate(() => req.emit('end'));
  });
}

(async () => {
  /* ═══ B — as rotas, nas três empresas (o Magalu de mentira devolve as transações cruas) ═══ */
  const PEDIDOS_DA_API = [{ extras: { order_code: '1500000000000001' }, external_id: '1500000000000001', transactions: GRANDE },
    { extras: { order_code: '1500000000000002' }, transactions: PEQUENO }, { order_code: '111', transactions: PREVIA }, { order_code: '222', transactions: SEM_SHARE }];
  const _fetch = global.fetch;
  global.fetch = async (url) => {
    const u = String(url);
    assert.ok(/\/seller\/v1\/financial-analysis\/orders\?/.test(u), 'só a API financeira é chamada: ' + u);
    const pagina1 = /_offset=0(&|$)/.test(u);
    return { ok: true, status: 200, text: async () => JSON.stringify({ results: pagina1 ? PEDIDOS_DA_API : [] }) };
  };
  try {
    for (const emp of ['girassol', 'good', 'amb']) {
      fs.writeFileSync(path.join(dir, emp + '.json'), JSON.stringify({ refresh_token: 'r', access_token: 'acesso-do-teste', access_exp: Date.now() + 3600000 }));
      const lote = await chamar('/magalu/financeiro-lote?empresa=' + emp + '&codes=1500000000000001,1500000000000002,111,222,999&dias=15');
      assert.strictEqual(lote.ok, true, emp + ': o lote respondeu: ' + JSON.stringify(lote).slice(0, 200));
      const g = lote.pedidos['1500000000000001'], p = lote.pedidos['1500000000000002'];
      assert.deepStrictEqual([g.coparticipacao, g.frete_liquidado, g.frete_comprador, g.tarifa_fixa, g.repasse, g.saldo_liquido], [145.90, true, 199.90, 11.00, 695.10, 695.10], emp + ': o lote devolve a coparticipação e o repasse do portal');
      assert.strictEqual(g.frete_debito, undefined, emp + ': o campo antigo (o frete do comprador com nome de frete da loja) não existe mais');
      assert.deepStrictEqual([p.coparticipacao, p.repasse], [2.00, 35.60], emp + ': o kit');
      assert.deepStrictEqual([lote.pedidos['111'].coparticipacao, lote.pedidos['111'].frete_liquidado, lote.pedidos['222'].coparticipacao, lote.pedidos['222'].frete_liquidado], [null, false, null, false], emp + ': a prévia, e o frete do comprador sem a coparticipação: não se sabe');
      assert.deepStrictEqual(lote.pedidos_faltando, ['999'], emp + ': o que a API não conhece é dito');

      const sonda = await chamar('/magalu/financeiro?empresa=' + emp + '&code=1500000000000001&desde=2026-11-20&ate=2026-11-30');
      assert.strictEqual(sonda.ok, true, emp + ': a sonda respondeu: ' + JSON.stringify(sonda).slice(0, 200));
      assert.deepStrictEqual([sonda.COPARTICIPACAO.length, sonda.COPARTICIPACAO[0].valor, sonda.FRETE_DO_COMPRADOR[0].valor, sonda.repasse], [1, 145.90, 199.90, 695.10], emp + ': a sonda separa a coparticipação do frete do comprador e mostra o repasse do portal');
      assert.deepStrictEqual([sonda.CAMPOS_DO_PEDIDO, JSON.stringify(sonda.CAMPOS_DO_PEDIDO).includes('transactions')], [{ 'extras.order_code': '1500000000000001', external_id: '1500000000000001' }, false], emp + ': a sonda mostra os campos do pedido (sem as transações)');
      assert.deepStrictEqual([sonda.como_o_dashboard_le.coparticipacao, sonda.saldo_liquido, sonda.FRETE], [145.90, undefined, undefined], emp + ': e mostra como o dashboard lê (sem o saldo antigo, que descontava o frete do comprador)');
      assert.ok(!/acesso-do-teste|segredo-do-teste/.test(JSON.stringify([lote, sonda])), emp + ': nenhuma credencial na resposta');
    }
  } finally { global.fetch = _fetch; }

  /* a sonda mostra os campos do pedido FORA das transações — só nome e valor simples; nada de pessoa */
  {
    const c = magalu.camposDoPedido({ id: 'abc-123', status: 'DELIVERED', settled: true, total: 25000, liquidated_at: null, transactions: GRANDE, customer_name: 'Fulano de Tal', buyer: { document: '987' }, shipping_address: 'Rua X',
      extras: { order_code: '1500000000000003', customer_email: 'a@b.c', delivery: { type: 'VAPT' }, tags: ['a', 'b'] }, notes: 'x'.repeat(41), items: [{ sku: 'A' }] });
    assert.deepStrictEqual(c, { id: 'abc-123', status: 'DELIVERED', settled: true, total: 25000, liquidated_at: null, customer_name: '(não mostrado)', buyer: '(não mostrado)', shipping_address: '(não mostrado)',
      'extras.order_code': '1500000000000003', 'extras.customer_email': '(não mostrado)', 'extras.delivery': '(objeto: type)', 'extras.tags': '(lista de 2)', notes: '(texto de 41 caracteres)', items: '(lista de 1)' },
      'os campos do pedido: situação e datas aparecem; cliente, documento, contato e endereço NÃO; listas e objetos só dizem o que têm');
    assert.ok(!/Fulano|a@b\.c|Rua X|987/.test(JSON.stringify(c)));
    assert.deepStrictEqual([magalu.camposDoPedido(null), magalu.camposDoPedido('x')], [{}, {}]);
  }

  /* ═══ C — o dashboard do dia ═══ */
  const hoje = new Date().toISOString().slice(0, 10);
  const venda = (id, cod, extra) => Object.assign({ id, numero: 9000 + id, numero_loja: cod, marketplace: 'magalu', canal_fonte: 'loja', data: hoje, total: 100, det: 1, it: [{ sku: 'SKU' + id, qtd: 1 }] }, extra || {});
  const disco = { '/c/conferidos.json': {}, '/c/_vendas_dia.json': {
    1: venda(1, 'M-GRANDE', { mag_fin: 'real', mag_frete_copart: 199.90, mag_frete_fonte: 'real', renda_canal: 495.20, tarifa_ml: 148.00 }),   /* o 'real' de ANTES: o frete do comprador */
    2: venda(2, 'M-KIT'), 3: venda(3, 'M-PREVIA'), 4: venda(4, 'M-ZERO', { mag_fin: 'real', mag_fin_leitura: 'share', mag_frete_copart: 0, mag_frete_fonte: 'real', renda_canal: 37.60 }),   /* o zero sem prova, já guardado: é lido de novo */
    5: venda(5, 'M-JA', { mag_fin: 'real', mag_fin_leitura: 'share', mag_frete_copart: 9.99, mag_frete_fonte: 'real' }) } };   /* já lido pela leitura nova: sai da fila */
  Object.assign(disco['/c/_vendas_dia.json'], { 8: venda(8, 'M-CREDITADO'), 9: venda(9, 'M-ZERO-DITO', { mag_fin: 'real', mag_fin_leitura: 'share', mag_frete_dito: true, mag_frete_copart: 0, mag_frete_fonte: 'real' }), 6: venda(6, 'M-NOVA', { mag_frete_copart: 17.95, mag_frete_fonte: 'prov' }), 7: venda(7, 'M-REAL-SEM-API', { mag_frete_copart: 40.90, mag_frete_fonte: 'real' }) });   /* a API ainda não conhece */
  const LISTA = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => ({ id, numero: 9000 + id, numeroLoja: disco['/c/_vendas_dia.json'][id].numero_loja, data: hoje, total: 100, loja: { id: 3 }, situacao: { id: 6 }, contato: { nome: 'X' } }));
  const aprendido = [], pedidosAoLote = []; let saneou = 0, saneamento = 'feito';
  const d = { CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conferidos.json', LOJA_MKT: { 3: 'magalu' }, path, _vsy: {}, _inferCanal: () => 'magalu',
    readJson: (p, def) => (p in disco ? JSON.parse(JSON.stringify(disco[p])) : def), writeJson: (p, v) => { disco[p] = JSON.parse(JSON.stringify(v)); return true; },
    blingGet: async (u) => (/^\/pedidos\/vendas\?/.test(u) ? (/pagina=1&/.test(u) ? { ok: true, data: { data: LISTA } } : { ok: true, data: { data: [] } }) : { ok: false, status: 503, data: null }),
    json: () => {}, _faseDireta: async () => {}, pescarDadosML: async () => null, buscarDevolucoesML: async () => [], nfDoPedido: async () => null,
    magaluFreteProvisorio: async () => 33.33, magaluFreteSkuGravar: (sku, v) => { aprendido.push([sku, v]); }, magaluFreteSkuSanear: () => { saneou++; return saneamento; } };
  /* o financeiro-lote de mentira responde com a LEITURA DE PRODUÇÃO das transações cruas */
  const fetchFalso = async (url) => {
    const u = String(url);
    if (/\/magalu\/financeiro-lote\?/.test(u)) {
      const codes = decodeURIComponent(/codes=([^&]*)/.exec(u)[1]).split(','); pedidosAoLote.push(codes.slice().sort());
      const cru = { 'M-GRANDE': GRANDE, 'M-KIT': PEQUENO, 'M-PREVIA': PREVIA, 'M-ZERO': SEM_SHARE, 'M-CREDITADO': CREDITADO, 'M-JA': GRANDE };
      const pedidos = {}; for (const c of codes) if (cru[c]) pedidos[c] = resumirTransacoes(cru[c]);
      return { ok: true, status: 200, json: async () => ({ ok: true, pedidos }), text: async () => '' };
    }
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  };
  const logReal = console.log; console.log = () => {};
  try {
    for (const empresa of ['girassol', 'good', 'amb']) {
      const guardado = JSON.parse(JSON.stringify(disco)); aprendido.length = 0; pedidosAoLote.length = 0; saneou = 0; d._vsy = {};
      const vs = criarVendasSyncDaEmpresa(empresa, { mlTokenManager: () => ({ garantirTokenML: async () => 'tk' }), deps: () => d, fetch: fetchFalso });
      await vs();
      const v = disco['/c/_vendas_dia.json'];
      assert.deepStrictEqual(pedidosAoLote, [['M-CREDITADO', 'M-GRANDE', 'M-KIT', 'M-NOVA', 'M-PREVIA', 'M-REAL-SEM-API', 'M-ZERO']], empresa + ': o \'real\' lido pelo campo errado VOLTA pra fila; o já lido pela leitura nova, não');
      assert.deepStrictEqual([v[1].mag_frete_copart, v[1].mag_frete_fonte, v[1].mag_fin, v[1].mag_fin_leitura, v[1].renda_canal, v[1].tarifa_ml], [145.90, 'real', 'real', 'share', 695.10, 159.00],
        empresa + ': a venda grande — o frete da loja é a coparticipação (R$ 145,90, não os R$ 199,90 do comprador), a renda é o líquido do portal e a tarifa leva a tarifa fixa');
      assert.deepStrictEqual([v[2].mag_frete_copart, v[2].mag_frete_fonte, v[2].renda_canal, v[2].tarifa_ml, v[2].mag_fin_leitura], [2.00, 'real', 35.60, 12.40, 'share'], empresa + ': o kit — R$ 2,00 de coparticipação');
      assert.deepStrictEqual([v[3].mag_frete_copart, v[3].mag_frete_fonte, v[3].mag_fin, v[3].mag_fin_leitura, v[3].renda_canal], [33.33, 'prov', 'prov', undefined, undefined], empresa + ': a prévia segue provisória (frete previsto, sem a renda)');
      assert.deepStrictEqual([v[4].mag_frete_copart, v[4].mag_frete_fonte, v[4].mag_fin, v[4].mag_fin_leitura, v[4].renda_canal], [33.33, 'prov', 'prov', undefined, undefined], empresa + ': sem a linha da coparticipação o zero não vale: volta a ser previsto');
      assert.deepStrictEqual([v[8].mag_frete_copart, v[8].mag_frete_fonte, v[8].mag_fin, v[8].mag_frete_dito, v[4].mag_frete_dito], [0, 'real', 'real', true, undefined], empresa + ': o zero que o Magalu disse é o REAL (não o previsto), e na próxima não volta pra fila (como o M-ZERO-DITO)');
      assert.deepStrictEqual([v[6].mag_frete_copart, v[6].mag_frete_fonte, v[7].mag_frete_copart, v[7].mag_frete_fonte], [33.33, 'prov', 40.90, 'real'], empresa + ': o previsto guardado pela regra velha é refeito; o real, não (25/12)');
      assert.deepStrictEqual([v[5].mag_frete_copart, v[5].mag_fin], [9.99, 'real'], empresa + ': o já lido não foi tocado');
      assert.deepStrictEqual(aprendido.slice().sort(), [['SKU1', 145.90], ['SKU2', 2.00]].sort(), empresa + ': o banco por SKU aprende da coparticipação COBRADA (o zero liquidado não é amostra)');
      assert.strictEqual(saneou, 1, empresa + ': o banco velho é saneado antes de aprender');
      /* o saneamento falhou (disco): a venda é lida do mesmo jeito, mas nada é aprendido no banco velho; 'ja' aprende */
      for (const [estado, esperado] of [['falhou', []], ['ja', [['SKU1', 145.90], ['SKU2', 2.00]]]]) {
        Object.assign(disco, JSON.parse(JSON.stringify(guardado))); aprendido.length = 0; saneamento = estado; d._vsy = {};
        await criarVendasSyncDaEmpresa(empresa, { mlTokenManager: () => ({ garantirTokenML: async () => 'tk' }), deps: () => d, fetch: fetchFalso })();
        assert.deepStrictEqual([aprendido.slice().sort(), disco['/c/_vendas_dia.json'][1].mag_frete_copart], [esperado.slice().sort(), 145.90], empresa + ': saneamento "' + estado + '" — ' + (esperado.length ? 'aprende' : 'NÃO aprende no banco velho') + ', e a venda segue com o frete certo');
      }
      saneamento = 'feito';
      Object.assign(disco, guardado);
    }
  } finally { console.log = logReal; }

  /* ═══ D — o banco por SKU aprendido do campo errado é posto de lado UMA vez ═══ */
  {
    const arq = { '/b/_magalu_frete_sku.json': { PM1: { soma: 399.8, n: 2, media: 199.9 } } };
    const pecas = require('../lib/checkout/magalu-frete').criar({ CACHE_DIR: '/b', blingGet: async () => null, resolverProdutoPorSku: async () => null,
      readJson: (p, def) => (p in arq ? JSON.parse(JSON.stringify(arq[p])) : def), writeJson: (p, v) => { arq[p] = JSON.parse(JSON.stringify(v)); return true; } });
    assert.strictEqual(pecas.magaluFreteSkuSanear(), 'feito', 'a 1ª vez saneia');
    assert.deepStrictEqual([arq['/b/_magalu_frete_sku.json'], arq['/b/_magalu_frete_sku.antes-do-share.json'], arq['/b/_magalu_frete_sku.origem.json'].origem],
      [{}, { PM1: { soma: 399.8, n: 2, media: 199.9 } }, 'SHIPPING_SHARE'], 'o banco recomeça vazio, o velho fica GUARDADO (não apagado) e a marca diz de onde o novo aprende');
    pecas.magaluFreteSkuGravar('PM1', 145.90);
    pecas.magaluFreteSkuGravar('PM1', 0);   /* zero não é amostra */
    assert.strictEqual(pecas.magaluFreteSkuSanear(), 'ja', 'a 2ª vez não mexe');
    assert.deepStrictEqual([pecas.magaluFreteSkuLer().PM1.media, pecas.magaluFreteSkuLer().PM1.n, arq['/b/_magalu_frete_sku.antes-do-share.json'].PM1.media], [145.90, 1, 199.9], 'o que foi aprendido depois fica (a coparticipação zero não entra na média); a cópia do velho também');
    const vazio = {};
    const p2 = require('../lib/checkout/magalu-frete').criar({ CACHE_DIR: '/v', blingGet: async () => null, resolverProdutoPorSku: async () => null,
      readJson: (p, def) => (p in vazio ? vazio[p] : def), writeJson: (p, v) => { vazio[p] = v; return true; } });
    assert.strictEqual(p2.magaluFreteSkuSanear(), 'feito', 'sem banco nenhum: só marca');
    assert.deepStrictEqual(Object.keys(vazio).sort(), ['/v/_magalu_frete_sku.json', '/v/_magalu_frete_sku.origem.json'], '…e não inventa cópia do que não existia');

    /* (Codex, #1741) o writeJson de produção devolve false em vez de lançar: cada gravação que falha PARA a sequência */
    const VELHO = { PM1: { soma: 399.8, n: 2, media: 199.9 } };
    for (const [falha, fica] of [['antes-do-share', { banco: VELHO, copia: undefined, marca: undefined }], ['_magalu_frete_sku.json', { banco: VELHO, copia: VELHO, marca: undefined }], ['origem', { banco: {}, copia: VELHO, marca: undefined }]]) {
      const a3 = { '/f/_magalu_frete_sku.json': JSON.parse(JSON.stringify(VELHO)) }; let quebrado = true;
      const p3 = require('../lib/checkout/magalu-frete').criar({ CACHE_DIR: '/f', blingGet: async () => null, resolverProdutoPorSku: async () => null,
        readJson: (p, def) => (p in a3 ? JSON.parse(JSON.stringify(a3[p])) : def), writeJson: (p, v) => { if (quebrado && p.endsWith(falha.startsWith('_') ? '/' + falha : falha + '.json')) return false; a3[p] = JSON.parse(JSON.stringify(v)); return true; } });
      assert.strictEqual(p3.magaluFreteSkuSanear(), 'falhou', falha + ': a gravação falhou → falhou');
      assert.deepStrictEqual({ banco: a3['/f/_magalu_frete_sku.json'], copia: a3['/f/_magalu_frete_sku.antes-do-share.json'], marca: a3['/f/_magalu_frete_sku.origem.json'] }, fica,
        falha + ': parou ali — sem a cópia o banco não é esvaziado, e sem terminar a marca NÃO é gravada');
      quebrado = false;
      assert.strictEqual(p3.magaluFreteSkuSanear(), 'feito', falha + ': na rodada seguinte, com o disco bom, termina');
      assert.deepStrictEqual([a3['/f/_magalu_frete_sku.json'], a3['/f/_magalu_frete_sku.origem.json'].origem, !!a3['/f/_magalu_frete_sku.antes-do-share.json']], [{}, 'SHIPPING_SHARE', true], falha + ': banco vazio e marcado');
    }
    /* (Codex, #1741 r2) o readJson de produção devolve o padrão pro arquivo AUSENTE e pro ILEGÍVEL: o ilegível é 'falhou'
       antes de mexer em qualquer coisa (o banco ilegível não é esvaziado sem cópia; a marca ilegível não faz sanear de novo) */
    const NOVO = { PM1: { soma: 145.9, n: 1, media: 145.9 } };
    const montar = (a5, ilegiveis) => require('../lib/checkout/magalu-frete').criar({ CACHE_DIR: '/i', blingGet: async () => null, resolverProdutoPorSku: async () => null,
      existeArquivo: (p) => (p in a5) || ilegiveis.has(p),
      readJson: (p, def) => (ilegiveis.has(p) ? def : (p in a5 ? JSON.parse(JSON.stringify(a5[p])) : def)), writeJson: (p, v) => { a5[p] = JSON.parse(JSON.stringify(v)); return true; } });
    for (const qual of ['/i/_magalu_frete_sku.json', '/i/_magalu_frete_sku.origem.json', '/i/_magalu_frete_sku.antes-do-share.json']) {
      const a5 = { '/i/_magalu_frete_sku.json': JSON.parse(JSON.stringify(VELHO)) }; const antes = JSON.stringify(a5);
      const ileg = new Set([qual]);
      assert.strictEqual(montar(a5, ileg).magaluFreteSkuSanear(), 'falhou', qual + ' ilegível → falhou');
      assert.strictEqual(JSON.stringify(a5), antes, qual + ' ilegível: NADA foi gravado nem apagado');
      ileg.clear();
      assert.strictEqual(montar(a5, ileg).magaluFreteSkuSanear(), 'feito', qual + ': legível de novo, termina');
    }
    /* a cópia guardada é a do banco de ANTES: nunca é regravada */
    { const a6 = { '/i/_magalu_frete_sku.json': JSON.parse(JSON.stringify(VELHO)), '/i/_magalu_frete_sku.antes-do-share.json': JSON.parse(JSON.stringify(VELHO)) };   /* a 1ª passada guardou a cópia e parou antes de esvaziar */
      assert.strictEqual(montar(a6, new Set()).magaluFreteSkuSanear(), 'feito', 'cópia já guardada e banco ainda velho: termina o que faltava');
      assert.deepStrictEqual([a6['/i/_magalu_frete_sku.json'], a6['/i/_magalu_frete_sku.antes-do-share.json']], [{}, VELHO], '…esvazia o banco e a cópia segue a mesma'); }
    { const a7 = { '/i/_magalu_frete_sku.json': JSON.parse(JSON.stringify(NOVO)), '/i/_magalu_frete_sku.antes-do-share.json': JSON.parse(JSON.stringify(VELHO)) };   /* já saneado; só a marca se perdeu */
      assert.strictEqual(montar(a7, new Set()).magaluFreteSkuSanear(), 'feito', 'a marca sumiu depois de saneado: só a marca volta');
      assert.deepStrictEqual([a7['/i/_magalu_frete_sku.json'], a7['/i/_magalu_frete_sku.antes-do-share.json'], a7['/i/_magalu_frete_sku.origem.json'].origem], [NOVO, VELHO, 'SHIPPING_SHARE'],
        '…o banco NOVO não é apagado e a cópia do velho não é trocada por ele'); }
    /* sem a peça `existeArquivo`, vale o disco de verdade */
    { const dirB = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-banco-'));
      const lerDisco = (p, def) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return def; } };
      const gravarDisco = (p, v) => { fs.writeFileSync(p, JSON.stringify(v)); return true; };
      const pd = require('../lib/checkout/magalu-frete').criar({ CACHE_DIR: dirB, blingGet: async () => null, resolverProdutoPorSku: async () => null, readJson: lerDisco, writeJson: gravarDisco });
      fs.writeFileSync(path.join(dirB, '_magalu_frete_sku.json'), '{ quebrado');
      assert.strictEqual(pd.magaluFreteSkuSanear(), 'falhou', 'no disco: o banco com JSON quebrado é ilegível → falhou');
      assert.deepStrictEqual(fs.readdirSync(dirB), ['_magalu_frete_sku.json'], '…e nada mais foi criado');
      fs.writeFileSync(path.join(dirB, '_magalu_frete_sku.json'), JSON.stringify(VELHO));
      assert.strictEqual(pd.magaluFreteSkuSanear(), 'feito', 'no disco: com o banco legível, saneia');
      assert.deepStrictEqual([lerDisco(path.join(dirB, '_magalu_frete_sku.json')), lerDisco(path.join(dirB, '_magalu_frete_sku.antes-do-share.json'))], [{}, VELHO], '…banco vazio, cópia guardada'); }
    /* leitura/gravação que LANÇA também é falha, nunca "já feito" */
    const p4 = require('../lib/checkout/magalu-frete').criar({ CACHE_DIR: '/x', blingGet: async () => null, resolverProdutoPorSku: async () => null, readJson: () => { throw new Error('disco'); }, writeJson: () => true });
    assert.strictEqual(p4.magaluFreteSkuSanear(), 'falhou', 'exceção → falhou');
  }

  /* ═══ E — o painel (a tela de produção das três): o zero LIQUIDADO da Magalu é o frete do pedido (Codex, #1741) ═══ */
  {
    const T = require('./_tela-empresa');
    const scriptDe = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
    const recorte = (js, ini, fim, oQue) => { const a = js.indexOf(ini), b = js.indexOf(fim, a + 1); assert.ok(a >= 0 && b > a, 'não achei ' + oQue + ' na tela'); return js.slice(a, b); };
    const linha = (js, re, oQue) => { const m = re.exec(js); assert.ok(m, 'não achei ' + oQue + ' na tela'); return m[0]; };
    for (const emp of ['girassol', 'good', 'ambtotal']) {
      const js = scriptDe(T.telaDaEmpresa(emp));
      const frete = new Function('CFG', [linha(js, /^const DEFAULT_FLEX = [^\n]+$/m, 'o DEFAULT_FLEX'), linha(js, /^const flexDe = [^\n]+(?:\n[^\n]+)*?\n};$/m, 'o flexDe'),
        linha(js, /^const CANAIS_CFG = [^\n]+$/m, 'os canais'), linha(js, /^const canalKey = [^\n]+$/m, 'o canalKey'),
        recorte(js, 'function freteDoPedido(h){', '/* 14/12 (o Diego:', 'a decisão do frete (freteDoPedido)')].join('\n') + '\nreturn freteDoPedido;')({ taxas: {}, aliquotas: {}, flex: {} });
      const so = (r) => [r.frV, r.frFonte, r.paraMC, r.embutido];
      assert.deepStrictEqual(so(frete({ marketplace: 'magalu', mag_frete_copart: 0, mag_frete_fonte: 'real', frete_mkt: 12.90, renda_canal: 37.60 })), [0, 'magalu', 0, 0],
        emp + ': liquidado sem coparticipação — o frete é ZERO da Magalu; os R$ 12,90 do Bling (o frete do comprador) NÃO saem da margem');
      assert.deepStrictEqual(so(frete({ marketplace: 'magalu', mag_frete_copart: 0, mag_frete_fonte: 'real' })), [0, 'magalu', 0, 0], emp + ': …e sem frete do Bling não fica "aguardando" (frV 0, não null)');
      assert.deepStrictEqual(so(frete({ marketplace: 'magalu', mag_frete_copart: 0, mag_frete_fonte: 'sem', frete_mkt: 12.90 })), [12.90, 'bling', 12.90, 0], emp + ': zero que NÃO é do financeiro (sem estimativa) segue como antes');
      assert.deepStrictEqual(so(frete({ marketplace: 'magalu', mag_frete_copart: null, mag_frete_fonte: 'real' })), [null, null, 0, 0], emp + ': sem valor nenhum não vira zero');
      assert.deepStrictEqual(so(frete({ marketplace: 'magalu', frete_mkt: 12.90 })), [12.90, 'bling', 12.90, 0], emp + ': venda sem o financeiro segue como antes');
      assert.deepStrictEqual(so(frete({ marketplace: 'magalu', mag_frete_copart: 145.90, mag_frete_fonte: 'real', frete_mkt: 199.90, renda_canal: 695.10 })), [145.90, 'magalu', 0, 145.90],
        emp + ': com coparticipação, segue como antes (exibe R$ 145,90; a renda do portal já vem líquida dela)');
      assert.deepStrictEqual(so(frete({ marketplace: 'shopee', mag_frete_copart: 0, mag_frete_fonte: 'real', frete_mkt: 7 })), [7, 'bling', 7, 0], emp + ': só a Magalu');
    }
  }

  console.log('ok — a leitura do financeiro do Magalu: a coparticipação é SHIPPING_SHARE (R$ 145,90 e R$ 2,00, dois pedidos inventados), o frete do comprador fica fora do repasse (R$ 695,10 e R$ 35,60, o líquido do portal), nas rotas e no dashboard do dia das três empresas; a prévia não vira zero, o zero liquidado é real, o \'real\' antigo é relido e o banco por SKU recomeça');
  process.exit(0);   /* o módulo do Magalu agenda o cron das notas: sem isto o teste não termina */
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
