'use strict';
/* 26/12/2026 — nenhuma sonda do Magalu devolve quem comprou (nome, documento, endereço, contato): as rotas de verdade, com um pedido inventado do formato da API. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { EventEmitter } = require('events');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-sc-')); process.env.MAGALU_DATA_DIR = dir; process.env.ADMIN_KEY = 'chave-do-teste-magalu';
const { semComprador, OMITIDO } = require('../lib/magalu-sem-comprador');

const PESSOA = ['Fulana de Tal', 'Beltrano Vizinho', '12345678909', '123.456.789-09', '11987654321', 'fulana@exemplo.com', 'Rua das Flores', 'Jardim Inventado', '06754000', 'perto do mercado', '1980-01-31', 'Fulaninha', '-23.55'];
const pessoa = () => ({ name: 'Fulana de Tal', document_number: '12345678909', birth_date: '1980-01-31', email: 'fulana@exemplo.com', phones: [{ number: '11987654321' }], nickname: 'Fulaninha' });
const PEDIDO = () => ({ id: '0b9f7c1e-0000-4000-8000-000000000001', code: '1570000000000001', status: { name: 'cancelled' }, purchased_at: new Date().toISOString(), approved_at: new Date().toISOString(), updated_at: new Date().toISOString(), customer: pessoa(), amounts: { total: 3490, freight: { total: 0 } },
  payments: [{ method: 'pix', amount: 3490 }],
  deliveries: [{ id: '0b9f7c1e-0000-4000-8000-000000000002', status: 'cancelled', amounts: { total: 3490 }, items: [{ quantity: 1, unit_price: { value: 3490, normalizer: 100 }, info: { sku: 'SKU-X', name: 'Disco de lixa' } }],
    shipping: { provider: { name: 'Magalu Entregas' }, cancelled_at: null, recipient: Object.assign(pessoa(), { address: { street: 'Rua das Flores', number: '12', district: 'Jardim Inventado', zipcode: '06754000', reference: 'perto do mercado', latitude: -23.55 } }) },
    invoices: [{ key: '35261200000000000000550010000012341000012345' }], returns: [{ external_id: 'R1', customer_name: 'Fulana de Tal' }],
    events: [{ type: 'delivered', received_by: 'Beltrano Vizinho', at: '2026-12-01T10:00:00Z', description: 'avisar fulana@exemplo.com, CPF 123.456.789-09' }] }] });
const semPessoa = (texto, onde) => { for (const p of PESSOA) assert.ok(!texto.includes(p), onde + ': vazou "' + p + '"'); };

/* 1) a peça */
{
  const antes = PEDIDO(), copia = JSON.stringify(antes), r = semComprador(antes), t = JSON.stringify(r); semPessoa(t, 'a peça'); assert.strictEqual(JSON.stringify(antes), copia, 'não mexe no original');
  assert.deepStrictEqual([r.code, r.customer, r.amounts, r.deliveries[0].items[0].info, r.deliveries[0].shipping.provider, r.deliveries[0].shipping.recipient, r.deliveries[0].invoices[0].key, r.status], ['1570000000000001', OMITIDO, { total: 3490, freight: { total: 0 } }, { sku: 'SKU-X', name: 'Disco de lixa' }, { name: 'Magalu Entregas' }, OMITIDO, '35261200000000000000550010000012341000012345', { name: 'cancelled' }], 'o que não é de pessoa continua');
  assert.deepStrictEqual(r.deliveries[0].events[0], { type: 'delivered', received_by: OMITIDO, at: '2026-12-01T10:00:00Z', description: 'avisar ' + OMITIDO + ', CPF ' + OMITIDO });
  assert.deepStrictEqual([semComprador(null), semComprador(undefined), semComprador(0), semComprador(false), semComprador([1, 'a']), semComprador({ customer: null, buyer: '', has_customer: true }), semComprador('CNPJ 12.345.678/0001-90')], [null, undefined, 0, false, [1, 'a'], { customer: null, buyer: '', has_customer: true }, 'CNPJ ' + OMITIDO]);
  let fundo = { name: 'Fulana de Tal' }; for (let i = 0; i < 60; i++) fundo = { a: fundo }; semPessoa(JSON.stringify(semComprador(fundo)), 'fundo demais');
}
/* 2) as rotas de verdade */
const magalu = require('../magalu-oauth');
const chamar = (caminho) => new Promise((ok, erro) => { const req = new EventEmitter(); req.method = 'GET'; req.headers = {}; req.url = caminho;
  const res = { setHeader() {}, writeHead(s) { this.st = s; }, end(b) { ok({ st: this.st, texto: String(b || ''), j: JSON.parse(String(b || 'null')) }); } }; magalu.tratar(req, res, new URL('http://x' + caminho)).then((t) => { if (!t) erro(new Error('ninguém tratou ' + caminho)); }, erro); });
(async () => {
  const _f = global.fetch, _t = global.setTimeout, K = '&k=chave-do-teste-magalu'; let modo = 'acha';
  fs.writeFileSync(path.join(dir, 'amb.json'), JSON.stringify({ refresh_token: 'r', access_token: 'TOKEN-SECRETO-DO-TESTE', access_exp: Date.now() + 3600000 }));
  global.setTimeout = (f, ms, ...a) => _t(f, Math.min(ms, 1), ...a);
  const resposta = (u) => { const x = new URL(u);
    if (modo === 'vazia') return [200, { results: [], meta: { customer: pessoa() } }];
    if (modo === 'erro') return [500, { message: 'falhou', customer: pessoa() }];
    if (/financial-analysis/.test(u)) return [200, { results: x.searchParams.get('_offset') === '0' ? [{ external_id: 'E', extras: { order_code: '999', customer_name: 'Fulana de Tal', recipient: pessoa() }, transactions: [] }] : [] }];
    if (/\/seller\/v1\/orders$/.test(x.pathname)) return [200, { results: [PEDIDO()] }];
    return [200, PEDIDO()]; };
  global.fetch = async (u) => { const [st, corpo] = resposta(String(u)), t = JSON.stringify(corpo); return { ok: st < 300, status: st, headers: { get: () => null, forEach() {} }, json: async () => JSON.parse(t), text: async () => t }; };
  try {
    const C = '&code=1570000000000001', ROTAS = [['/magalu/sonda-listagem?empresa=amb', (j) => j.pedido_cru.code && j.pedido_cru.customer === OMITIDO && j.pedido_cru.deliveries[0].items[0].info.name === 'Disco de lixa'], ['/magalu/valores?empresa=amb&fundo=1' + C, (j) => j.EXTRA.shipping.recipient === OMITIDO && j.EXTRA.eventos[0].received_by === OMITIDO && Object.values(j.EXTRA.endpoints).some((e) => e.corpo && e.corpo.customer === OMITIDO)],
      ['/magalu/valores?empresa=amb' + C, (j) => j.amounts_pedido.total === 3490], ['/magalu/pedido-sonda?empresa=amb&id=1&cru=1', (j) => j.tentativas[0].cru.deliveries[0].shipping.recipient === OMITIDO && j.tentativas[0].cru.deliveries[0].items[0].info.sku === 'SKU-X'], ['/magalu/sonda-eventos?empresa=amb' + C, (j) => j.eventos_da_entrega[0].type === 'delivered' && j.tentativas[0].http === 200],
      ['/magalu/sonda?empresa=amb' + C, (j) => j.pedido_code === '1570000000000001'], ['/magalu/financeiro?empresa=amb' + C, (j) => j.amostra_extras.order_code === '999' && j.amostra_extras.recipient === OMITIDO], ['/magalu/pedidos-do-dia?empresa=amb&raw=1&desde=2026-01-01', (j) => j.amostra_crua.customer === OMITIDO]];
    for (const [rota, viu] of ROTAS) { const r = await chamar(rota + K); assert.strictEqual(r.st, 200, rota + ' ' + r.texto.slice(0, 200)); assert.ok(viu(r.j), rota + ' continua mostrando o que a sonda quer saber: ' + r.texto.slice(0, 600));
      if (r.j.pedidos && r.j.amostra_crua) for (const p of r.j.pedidos) delete p.cliente;   /* a lista do dia leva o nome pro dashboard, de propósito; a amostra crua, não */
      semPessoa(JSON.stringify(r.j), rota); assert.ok(!/TOKEN-SECRETO|chave-do-teste/.test(r.texto), rota); }
    modo = 'vazia'; for (const rota of ['/magalu/sonda?empresa=amb', '/magalu/valores?empresa=amb']) semPessoa((await chamar(rota + K)).texto, rota + ' (lista vazia)');
    modo = 'erro'; for (const rota of ['/magalu/financeiro?empresa=amb' + C, '/magalu/pedido-sonda?empresa=amb&id=1&cru=1', '/magalu/sonda-listagem?empresa=amb']) semPessoa((await chamar(rota + K)).texto, rota + ' (erro)');
  } finally { global.fetch = _f; global.setTimeout = _t; fs.rmSync(dir, { recursive: true, force: true }); }
  console.log('ok — nenhuma sonda do Magalu devolve nome, documento, endereço ou contato de quem comprou, e o que a sonda quer saber continua lá');
  process.exit(0);   /* o módulo da Magalu agenda o cron das NFs ao carregar */
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e.message)); process.exit(1); });
