'use strict';
require('./_relogio-que-adianta');
/* 26/12/2026 — A TARIFA DO CARRINHO DO MERCADO LIVRE É A DE TODAS AS VENDAS DELE, OU NENHUMA (achado revendo a pesca de tarifas no #1954).
   O Bling grava o número do CARRINHO (pack); a pesca abre o carrinho, lê venda por venda e soma. Se uma não respondia (429, 5xx, sem conexão,
   ilegível), a soma saía só com as outras: tarifa pela METADE, gravada como REAL — e a margem, maior que a verdade. "Número errado é pior que
   número ausente": agora é "não sei", e o pedido volta pra fila. São quatro lugares que fazem essa conta:
   1. ml-sync-fees (o conferido); 2. ml-pesca (a venda do dia: o frete, a hora e o envio continuam valendo); 3. ml-fee-leve (o backfill);
   4. pescaria-empresa (o histórico: gravada a metade, o pedido nunca mais seria pescado). Tudo com o ML de mentira e o código de produção. */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const API = 'https://api.mercadolibre.com';
let ml = {}, log = [];
const resp = (st, j) => ({ ok: st >= 200 && st < 300, status: st, json: async () => { if (j === undefined) throw new Error('ilegível'); return j; }, text: async () => JSON.stringify(j) });
const doML = async (u) => { const p = String(u).replace(API, ''); log.push(p); const f = ml[p]; if (f === 'cai') throw new Error('caiu'); return f ? resp(f[0], f[1]) : resp(404, { message: 'not_found' }); };
const rf = require.resolve('node-fetch'); require.cache[rf] = { id: rf, filename: rf, loaded: true, exports: doML };
global.fetch = doML;
const _t = setTimeout; global.setTimeout = (f, ms, ...a) => _t(f, ms > 100 && ms < 60000 ? 0 : ms, ...a);

const PACK = '2000099', venda = (id, fee) => [200, { id, date_created: '2026-12-20T10:00:00Z', pack_id: PACK, shipping: { id: 5 }, order_items: [{ quantity: 2, sale_fee: fee }] }];
const cenario = (segunda) => ({ ['/packs/' + PACK]: [200, { orders: [{ id: 71 }, { id: 72 }] }], '/orders/71': venda(71, 10), '/orders/72': segunda,
  '/shipments/5': [200, { logistic: { type: 'cross_docking' } }], '/shipments/5/costs': [200, { senders: [{ cost: 12.5 }] }] });
const INTEIRO = 34;   /* 2 × 10 + 2 × 7 */
const FALHAS = { 'no limite': [429, {}], fora: [500], 'sem conexão': 'cai', 'ilegível': [200], 'sem permissão': [403, {}], 'não encontrada': [404, {}] };

(async () => {
  const { pescarDadosML } = require('../lib/ml-pesca'), { feeMLLeve } = require('../lib/checkout/ml-fee-leve'), dorme = async () => {};
  /* 1. o conferido */
  const S = require('../lib/checkout/ml-sync-fees');
  const conferido = async () => { let disco = { 1: { conferido_em: new Date().toISOString(), marketplace: 'ml', numero_loja: PACK } };
    const G = { empresa: 'girassol', versaoCustos: 2, CONFERIDOS_FILE: 'c', readJson: () => JSON.parse(JSON.stringify(disco)), writeJson: (a, v) => { disco = v; }, garantirTokenML: async () => 'tk', _mls: { rodando: false } };
    const r = await S.criar(G)(14); return { r, c: disco[1] }; };
  /* 4. o histórico, em massa: o que ele grava */
  const { criarPescaria } = require('../lib/checkout/pescaria-empresa'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'car-'));
  process.env.ADMIN_KEY = 'adm-car';
  const historico = async (q) => {
    const gravou = [], linha = { id: 11, numero_pedido: '777', numero_loja: PACK, canal: 'ml', data_venda: '2026-12-20', valor_produto: 200, custo: 40, imposto: 8, frete_vendedor: 12, comissao: 0 };
    const m = criarPescaria({ base: { json: (res, c, b) => { res.c = c; res.b = b; }, ehAdmin: () => false, readJson: (a, d) => d, CACHE_DIR: dir }, prefixo: '/g', empresa: 'girassol', mlTokenManager: () => ({ garantirTokenML: async () => 'tk' }),
      fetch: async (u, o) => (/vendas_historico/.test(u) ? resp(200, /offset=0\b|numero_pedido=eq/.test(u) || !/offset=/.test(u) ? [linha] : []) : doML(u, o)) });
    const rotas = m.rotasPescaria({ validarSessao: () => null, supaCfg: () => ({ url: 'https://supa.teste', key: 'k' }), supaReq: async (e, met, pq, b) => { gravou.push(b.comissao); return { ok: true, status: 204, data: [] }; }, pescarDadosML });
    const ir = async (x) => { const res = {}; await rotas({ method: 'GET', headers: {} }, res, new URL('http://h/g' + x)); return res.b; };
    const b = await ir(q); let st = null; for (let i = 0; i < 400; i++) { st = await ir('/pescar-tarifas-status?k=adm-car'); if (!st.rodando) break; await new Promise((ok) => _t(ok, 5)); }
    return { b, st, gravou };
  };
  const MASSA = '/pescar-tarifas?k=adm-car&de=2026-12-01&ate=2026-12-31&massa=1&gravar=1', UM = '/pescar-tarifas?k=adm-car&pedido=777&gravar=1', AMOSTRA = '/pescar-tarifas?k=adm-car&de=2026-12-01&ate=2026-12-31';

  /* o carrinho inteiro: a soma das duas, nos quatro */
  ml = cenario(venda(72, 7));
  let x = await conferido(); assert.deepStrictEqual([x.r.ok, x.r.falhas, x.c.tarifa_ml, x.c.frete_ml], [1, 0, INTEIRO, 12.5]);
  x = await pescarDadosML(PACK, 'tk', dorme); assert.deepStrictEqual([x.fee, x.frete, x.parcial, x._orders], [INTEIRO, 12.5, undefined, 2]);
  assert.strictEqual(await feeMLLeve(PACK, 'tk'), INTEIRO);
  for (const q of [MASSA, UM]) assert.deepStrictEqual((await historico(q)).gravou, [INTEIRO], q);

  /* uma das vendas não veio — seja a segunda ou a primeira: ninguém fica com a metade */
  for (const [nome, falha] of Object.entries(FALHAS)) for (const ordem of [[71, 72], [72, 71]]) {
    ml = cenario(falha); ml['/packs/' + PACK] = [200, { orders: ordem.map((id) => ({ id })) }]; const q = nome + ' ' + ordem;
    x = await conferido(); assert.deepStrictEqual([x.r.ok, x.r.falhas, x.c.tarifa_ml], [0, 1, undefined], 'conferido, ' + q);
    x = await pescarDadosML(PACK, 'tk', dorme); assert.deepStrictEqual([x.fee, x.parcial, x.frete, x.venda, x.costs_ok, x.ship_ok, x.pack], [null, true, 12.5, '2026-12-20T10:00:00Z', true, true, PACK], 'pesca, ' + q);
    assert.strictEqual(await feeMLLeve(PACK, 'tk'), 0, 'leve, ' + q);
    x = await historico(MASSA); assert.deepStrictEqual([x.gravou, x.st.gravados, x.st.sem_fee, x.st.exemplos_sem_fee[0].via], [[], 0, 1, 'pack-incompleto'], 'histórico, ' + q);
    x = await historico(UM); assert.ok(!x.gravou.length && x.b.gravou === false && x.b.comissao_real_ml === null && /pela metade/.test(x.b.erro), 'um pedido, ' + q + ': ' + JSON.stringify(x.b));
    x = await historico(AMOSTRA); assert.ok(x.b.exemplos[0].comissao_real_ml === null && x.b.exemplos[0].pct === null, 'amostra: sem a tarifa não é 0, ' + q);
  }
  /* nenhuma veio; e a venda que não é carrinho segue igual */
  ml = cenario([500]); ml['/orders/71'] = [500]; assert.strictEqual(await pescarDadosML(PACK, 'tk', dorme), null); assert.strictEqual(await feeMLLeve(PACK, 'tk'), 0);
  ml = { ['/orders/' + PACK]: venda(Number(PACK), 9) }; assert.strictEqual(await feeMLLeve(PACK, 'tk'), 18); x = await pescarDadosML(PACK, 'tk', dorme); assert.deepStrictEqual([x.fee, x.parcial], [18, undefined]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — carrinho do ML: a tarifa é a de todas as vendas dele ou nenhuma, no conferido, na venda do dia, no backfill e no histórico; o frete segue valendo');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e.stack); process.exit(1); });
