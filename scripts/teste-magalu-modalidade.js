'use strict';
/* 25/12/2026 — a sonda da MODALIDADE da entrega do Magalu (lib/magalu-modalidade e a rota /magalu/sonda-modalidade): conta os valores dos campos de
   transporte e não deixa sair NADA do comprador. Pedidos inventados. Exerce o handler de produção (magalu-oauth.tratar). */
const assert = require('assert'), os = require('os'), path = require('path'), fs = require('fs');
const { EventEmitter } = require('events');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-mod-'));
Object.assign(process.env, { ADMIN_KEY: 'chave-do-teste-magalu', MAGALU_CLIENT_ID: 'cid', MAGALU_CLIENT_SECRET: 'segredoDoApp123', MAGALU_DATA_DIR: dir, MAGALU_NF_DIR: path.join(dir, 'nf') });
const { resumir } = require('../lib/magalu-modalidade');

const PESSOA = { name: 'Fulana de Tal', document_number: '12345678909', phone: '11987654321', email: 'fulana@exemplo.com' };
const entrega = (prov, mais) => Object.assign({ id: '0b9f7c1e-1111-4222-8333-444455556666', code: 'LU-1-1', status: 'delivered', items: [{ info: { sku: 'SKU-X', name: 'Produto' } }], invoices: [{ key: '3526' }],
  shipping: { provider: Object.assign({ id: 55, name: prov, description: 'fale com 11987654321', extras: { service_type: ' expresso ' } }), tracking_code: 'BR123', tracking_url: 'https://x.y/1', is_fulfillment: prov === 'Full', carrier_document: '27548456000147',
    recipient: Object.assign({ address: { street: 'Rua das Flores', service_type: 'casa da Fulana' } }, PESSOA), agency: { id: '0b9f7c1e-1111-4222-8333-444455556666', type: 'loja' }, service_note: 'deixar com a Fulana' } }, mais);
const pedido = (code, prov, mais) => ({ id: 'x', code, purchased_at: '2026-12-10T10:00:00Z', customer: PESSOA, deliveries: [entrega(prov, mais)] });

/* 1) a conta */
{
  const r = resumir([pedido('1570000000000001', 'Agência'), pedido('1570000000000002', 'Agência'), pedido('1570000000000003', 'Full'), null, 'x', { code: '9', deliveries: null }, { code: 'abc', purchased_at: 'ontem', deliveries: [null, { shipping: { provider: { name: 'Vapt' } } }] }]);
  assert.deepStrictEqual([r.pedidos, r.entregas], [5, 4]);
  assert.deepStrictEqual(r.valores['shipping.provider.name'], { 'Agência': 2, Full: 1, Vapt: 1 });
  assert.deepStrictEqual([r.valores['shipping.is_fulfillment'], r.valores['shipping.provider.extras.service_type'], r.valores['shipping.agency.type'], r.valores['shipping.provider.id']], [{ false: 2, true: 1 }, { expresso: 3 }, { loja: 3 }, { 55: 3 }], 'aparado, e só o que tem cara de transporte');
  assert.deepStrictEqual(r.exemplos.map((x) => [x.pedido, x.dia]), [['1570000000000001', '2026-12-10'], ['1570000000000002', '2026-12-10'], ['1570000000000003', '2026-12-10'], [null, null]]);
  assert.ok(r.campos.includes('shipping.provider.name') && r.campos.includes('status') && r.campos.includes('shipping.recipient (não mostrado)'), 'o nome dos campos aparece, o valor não: ' + r.campos.join(', '));
  assert.ok(!('status' in r.valores) && !('id' in r.valores), 'campo sem cara de transporte só aparece no nome');
  const tudo = JSON.stringify(r); for (const p of ['Fulana', '12345678909', '11987654321', 'exemplo.com', 'Flores', 'BR123', 'x.y', '27548456000147', '0b9f7c1e', '3526', 'SKU-X']) assert.ok(!tudo.includes(p), 'vazou "' + p + '"');
  /* (Codex #1947) campo dentro de lista: todos os valores contam, cada um uma vez por entrega */
  { const l = resumir([{ deliveries: [{ shipping: { services: ['Agência', 'Vapt', 'Vapt'], providers: [{ name: 'A' }, { name: 'B' }] } }, { shipping: { services: ['Vapt'] } }] }]); assert.deepStrictEqual([l.valores['shipping.services.[]'], l.valores['shipping.providers.[].name'], l.exemplos[0].valores['shipping.services.[]'], l.exemplos[1].valores['shipping.services.[]']], [{ 'Agência': 1, Vapt: 2 }, { A: 1, B: 1 }, ['Agência', 'Vapt'], 'Vapt'], JSON.stringify(l)); }
  assert.deepStrictEqual(resumir(null), { pedidos: 0, entregas: 0, campos: [], valores: {}, exemplos: [] });
  for (const v of ['a'.repeat(61), '', null, 'cpf 123.456.789-09', 'fulana@x', NaN, 'ligue (11) 98765-4321', 'CNPJ 12.345.678/0001-90', 'tel 9 8765 4321', '+55 11 3333-4444', 'CEP 06754-000', 6754000, 11987654321]) assert.deepStrictEqual(resumir([{ deliveries: [{ shipping: { service: v } }] }]).valores, {}, JSON.stringify(v));
}

/* 2) a rota: só com a chave, só leitura, página a página */
const magalu = require('../magalu-oauth');
const chamar = (caminho, cab) => new Promise((ok, erro) => { const req = new EventEmitter(); req.method = 'GET'; req.headers = cab || {}; req.url = caminho;
  const res = { setHeader() {}, writeHead(s) { this.st = s; }, end(b) { ok({ st: this.st, texto: String(b || ''), j: JSON.parse(String(b || 'null')) }); } }; magalu.tratar(req, res, new URL('http://x' + caminho)).then((t) => { if (!t) erro(new Error('ninguém tratou ' + caminho)); }, erro); });
(async () => {
  const _f = global.fetch, K = '&k=chave-do-teste-magalu', pedidos = []; let paginas = [];
  fs.writeFileSync(path.join(dir, 'amb.json'), JSON.stringify({ refresh_token: 'r', access_token: 'TOKEN-SECRETO-DO-TESTE', access_exp: Date.now() + 3600000 }));
  global.fetch = async (u, o) => { pedidos.push([String(u), o]); const x = paginas[pedidos.length - 1]; if (x instanceof Error) throw x; return { ok: !x || !x.http, status: (x && x.http) || 200, json: async () => (x && 'corpo' in x ? x.corpo : { results: (x && x.lista) || [] }) }; };
  try {
    for (const q of ['?empresa=amb', '?empresa=amb&k=errada']) assert.strictEqual((await chamar('/magalu/sonda-modalidade' + q)).st, 404); assert.strictEqual((await chamar('/magalu/sonda-modalidade?empresa=xyz' + K)).st, 400); assert.strictEqual(pedidos.length, 0, 'sem a chave nada é pedido ao Magalu');
    const cheia = Array.from({ length: 50 }, (_, i) => pedido(String(1570000000000000 + i), 'Agência')); paginas = [{ lista: cheia }, { lista: [pedido('1570000000000099', 'Full')] }];
    let r = await chamar('/magalu/sonda-modalidade?empresa=amb&dias=40' + K);
    assert.deepStrictEqual([r.st, r.j.ok, r.j.empresa, r.j.dias, r.j.aviso, r.j.pedidos, r.j.valores['shipping.provider.name'], r.j.exemplos.length], [200, true, 'amb', 40, null, 51, { 'Agência': 50, Full: 1 }, 25]);
    assert.ok(/_offset=0&purchased_at__gte=/.test(pedidos[0][0]) && /_offset=50&/.test(pedidos[1][0]) && pedidos.length === 2 && pedidos.every((p) => !p[1].method), 'duas páginas, só leitura'); assert.ok(!/TOKEN-SECRETO|Fulana|chave-do-teste/.test(r.texto));
    pedidos.length = 0; paginas = [{ http: 500 }]; r = await chamar('/magalu/sonda-modalidade?empresa=amb' + K); assert.deepStrictEqual([r.j.ok, r.j.aviso, r.j.pedidos], [false, 'o Magalu respondeu HTTP 500 na página 1', 0], 'o que falhou não vira "nenhum pedido"');
    /* (Codex #1947) 200 sem a lista não é "nenhum pedido"; e a chave vale pelos mesmos caminhos da trava de fora, o cabeçalho antes do endereço */
    for (const corpo of [{ message: 'unexpected response' }, { data: { x: 1 } }, null, 'x']) { pedidos.length = 0; paginas = [{ corpo }]; r = await chamar('/magalu/sonda-modalidade?empresa=amb' + K); assert.deepStrictEqual([r.st, r.j.ok, r.j.aviso], [200, false, 'o Magalu respondeu sem a lista de pedidos na página 1'], JSON.stringify(corpo)); }
    pedidos.length = 0; paginas = [{ corpo: { message: 'x', data: [pedido('1570000000000001', 'Full')] } }]; assert.strictEqual((await chamar('/magalu/sonda-modalidade?empresa=amb' + K)).j.pedidos, 1);
    for (const [cab, k, st] of [[{ authorization: 'Bearer chave-do-teste-magalu' }, '', 200], [{ 'x-admin-key': 'chave-do-teste-magalu' }, '&k=velha', 200], [{ 'x-admin-key': 'errada' }, K, 404]]) { pedidos.length = 0; paginas = [{ lista: [] }]; assert.strictEqual((await chamar('/magalu/sonda-modalidade?empresa=amb' + k, cab)).st, st, JSON.stringify([cab, k])); }
    pedidos.length = 0; paginas = [{ lista: cheia }, new Error('caiu')]; r = await chamar('/magalu/sonda-modalidade?empresa=amb' + K); assert.deepStrictEqual([r.j.ok, r.j.aviso, r.j.pedidos], [true, 'o Magalu não respondeu na página 2', 50]);
    pedidos.length = 0; paginas = Array.from({ length: 9 }, () => ({ lista: cheia })); r = await chamar('/magalu/sonda-modalidade?empresa=amb&dias=999' + K); assert.deepStrictEqual([pedidos.length, r.j.dias, /parei em 300 pedidos/.test(r.j.aviso)], [6, 120, true], 'tem teto');
    fs.unlinkSync(path.join(dir, 'amb.json')); assert.strictEqual((await chamar('/magalu/sonda-modalidade?empresa=amb' + K)).st, 502);
  } finally { global.fetch = _f; fs.rmSync(dir, { recursive: true, force: true }); }
  console.log('ok — a modalidade da entrega do Magalu: conta os campos de transporte dos pedidos, sem nada do comprador, só com a chave e com teto de páginas');
  process.exit(0);   /* o módulo da Magalu agenda o cron das NFs ao carregar */
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
