'use strict';
/* A MARGEM DE CADA ANÚNCIO DO ML NO PREÇO DE HOJE (25/12/2026), com o código de produção.
   A: a leitura (só GET, o preço com promoção, a tarifa uma vez por caso, o erro da conta para, o do anúncio é dito) · B: o peso pelas vendas ·
   C: a conta e o que falta · D: a foto (a de antes fica quando falha) · E: a tela dos agentes e as rotas · F: a madrugada */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const L = require('../lib/ml-anuncios-leitura'), M = require('../lib/ml-anuncios-margem'), P = require('../lib/agentes-painel'), T = require('../lib/ml-custo-envios-tabela.json');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'anm-')); dirs.push(d); return d; };
const readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } };
const agora = Date.parse('2026-12-25T10:00:00-03:00');
const sku = (v) => [{ id: 'BRAND', value_name: 'x' }, { id: 'SELLER_SKU', value_name: v }];
const item = (id, o) => Object.assign({ id, title: 'Anúncio ' + id, status: 'active', category_id: 'MLB1', listing_type_id: 'gold_special', shipping: { logistic_type: 'cross_docking', free_shipping: true, tags: ['self_service_in'] }, thumbnail: 'http://http2.mlstatic.com/D_1-I.jpg', seller_custom_field: null, attributes: sku('A'), variations: [] }, o);
const ITENS = { MLB10001: item('MLB10001'), MLB10002: item('MLB10002', { listing_type_id: 'gold_pro', attributes: sku('b') }), MLB10003: item('MLB10003', { attributes: [], variations: [{ attributes: sku('A') }, { seller_custom_field: 'C' }, { attributes: [] }] }),
  MLB10004: item('MLB10004', { shipping: { logistic_type: 'self_service', free_shipping: false } }), MLB10005: item('MLB10005', { attributes: [] }) };
const PRECOS = { MLB10001: { amount: 100, regular_amount: 130, currency_id: 'BRL' }, MLB10002: { amount: 50, regular_amount: null, currency_id: 'BRL' }, MLB10003: { amount: 100, currency_id: 'BRL' }, MLB10004: { amount: 80, currency_id: 'BRL' }, MLB10005: { amount: 90, currency_id: 'BRL' } };
/* troca(caminho) → [status, corpo] | undefined */
let FRETES = null;
const ml = (troca) => { const vistos = []; return { vistos, fetch: async (url, op) => { assert.strictEqual(op.method, 'GET'); const c = url.replace('https://api.mercadolibre.com', ''); vistos.push(c); let r = troca && troca(c);
  if (!r) { const m = /^\/items\/(MLB\d+)\/sale_price\?context=channel_marketplace$/.exec(c), q = new URL(url).searchParams;
    if (c === '/users/me') r = [200, { id: 7, site_id: 'MLB', nickname: 'LOJA', email: 'x@y', seller_reputation: { level_id: '5_green' } }];
    else if (c.startsWith('/users/7/items/search?')) { const t = Object.keys(ITENS), o = +q.get('offset'); assert.strictEqual(q.get('status'), 'active'); r = [200, { results: t.slice(o), paging: { total: t.length } }]; }
    else if (c.startsWith('/items/bulk?')) r = [200, q.get('ids').split(',').map((i) => ({ body: ITENS[i] }))];
    else if (m) r = [200, PRECOS[m[1]]];
    else if (c.startsWith('/users/7/shipping_options/free?')) r = FRETES && FRETES(q);
    else if (c.startsWith('/sites/MLB/listing_prices?')) { const p = +q.get('price'), pc = q.get('listing_type_id') === 'gold_pro' ? 17 : 12; r = [200, { listing_type_id: q.get('listing_type_id'), sale_fee_amount: p * pc / 100, sale_fee_details: { percentage_fee: pc, fixed_fee: 0 }, currency_id: 'BRL' }]; } }
  return { status: r ? r[0] : 404, json: async () => (r ? r[1] : {}) }; } }; };
const v = (n, s, valor, frete, o) => Object.assign({ numero_pedido: n, sku: s, quantidade: 1, valor_produto: valor, frete_vendedor: frete, frete_fonte: 'real', canal: 'ml', data_venda: '2026-12-0' + (n % 9 + 1) }, o);
const frete = (kg, col) => T.comum.verde.find((x) => x[0] === kg)[col + 1];
const VENDAS = [v(1, 'A', 100, frete(4, 4)), v(2, 'A', 130, frete(4, 5)), v(3, 'B', 50, frete(1, 2)), v(5, 'B', 85, frete(1, 3)), v(4, 'C', 90, frete(1, 3))];
const ler = (m, o) => L.ler(Object.assign({ empresa: 'ambtotal', garantirTokenML: async () => 'tok', fetch: m.fetch, dorme: async () => {}, agora, vendas: async () => ({ ok: true, linhas: VENDAS }) }, o));
const lista = (ids) => (c) => (c.startsWith('/users/7/items/search?') ? [200, { results: ids, paging: { total: ids.length } }] : undefined);
const TODOS = lista(Object.keys(ITENS));

/* 26/12 — O FRETE QUE O ML DIZ ANTES DE VENDER (o dono: "no MLivre sabe-se de antemão … tanto clássico, qto premium, frete R$69,35") */
async function fretes() {
  const R = (list_cost, billable_weight, o) => ({ coverage: { all_country: Object.assign({ list_cost, currency_id: 'BRL', billable_weight }, o) } }), a = { preco: 417.9, frete_gratis: true }, F = (r, x, n) => L.freteDoML(r, Object.assign({}, a, x), n || '5_green'), nada = (valor) => ({ valor, peso_g: null, tabela: null });
  /* o CM6 da tela do ML: R$ 69,35 */
  assert.deepStrictEqual([F(R(69.35, 10500)), F(R(69.35))], [{ valor: 69.35, peso_g: 10500, tabela: 'comum', exato: true }, { valor: 69.35, peso_g: 11000, tabela: 'comum' }], 'com e sem o peso na resposta');
  /* a resposta da sonda de 23/12 (R$ 7,75 pra quem paga R$ 26,35) não vira número */
  assert.deepStrictEqual([F(R(7.75, 3040), { preco: 177.9 }), F(R(26.35, 3040), { preco: 177.9 }).peso_g, F(R(69.35, 3000)), F(R(69.35, 10500), {}, 'inventado')], [nada(7.75), 3040, nada(69.35), nada(69.35)]);
  for (const r of [null, {}, R(0, 1), R('69.35', 1), R(69.35, 10500, { currency_id: 'USD' })]) assert.strictEqual(F(r), null);
  const f1 = T.comum.verde.find((x) => x[0] === 1); assert.deepStrictEqual([F(R(f1[3], 1000), { preco: 50, frete_gratis: false }), F(R(f1[4], 1000), { preco: 50 }).peso_g, F(R(f1[4], 1000), { preco: 50, frete_gratis: false }), F(R(5, 300), { preco: 10, frete_gratis: false }), F(R(f1[4], 1000), { preco: 10 }).peso_g, F(R(f1[3], 1000), { preco: 50 })], [{ valor: f1[3], peso_g: 1000, tabela: null, exato: true }, 1000, nada(f1[4]), nada(5), 1000, nada(f1[3])], 'abaixo de R$ 79: a coluna do frete grátis só vale pra quem oferece; metade do preço não diz o peso');
  /* na leitura: um por anúncio com preço, com o preço de hoje e o free_shipping, e nunca o que só entrega pelo Flex */
  const pediu = []; FRETES = (q) => { pediu.push([q.get('item_id'), q.get('item_price'), q.get('free_shipping')]); return [200, R(frete(4, 4), 4000)]; };
  let m = ml(TODOS), f = await ler(m); assert.deepStrictEqual([pediu.slice().sort(), f.fretes.MLB10001, f.fretes.MLB10002, f.frete_erro], [[['MLB10001', '100', 'true'], ['MLB10002', '50', 'true'], ['MLB10003', '100', 'true'], ['MLB10005', '90', 'true']], { valor: frete(4, 4), peso_g: 4000, tabela: 'comum', exato: true }, nada(frete(4, 4)), null]);
  pediu.length = 0; await ler(ml(TODOS), { vendas: async () => ({ ok: true, linhas: VENDAS.filter((x) => x.sku !== 'B') }) }); assert.strictEqual(pediu[0][0], 'MLB10002', 'primeiro o que nenhuma venda explica');
  /* o frete parou: a foto continua, e diz */
  FRETES = () => [429, {}]; f = await ler(ml(TODOS)); assert.ok(f.anuncios.length === 5 && f.pesos.A && /429/.test(f.frete_erro) && !Object.keys(f.fretes).length);
  /* a conta: sem venda, o frete do ML; com venda que concorda, o das vendas; em dúvida, o do ML; anúncio de vários produtos, só vendas */
  FRETES = () => [200, R(frete(5, 4), 5000)]; f = await ler(ml(TODOS)); const custo = () => 30, al = { valor: 10, fonte: 'painel' }, uma = (o, id) => M.linhas({ foto: Object.assign({}, f, o), custo, aliquota: al }).find((x) => x.anuncio === (id || 'MLB10001') && x.sku === 'A');
  assert.deepStrictEqual([uma({ pesos: {} }).partes.frete, uma({}).partes.frete, uma({ pesos: { A: { peso_g: 4000, vendas: 3, de_acordo: 2, tabela: 'comum' } } }).partes.frete, uma({ pesos: { A: { peso_g: 4000, vendas: 1, de_acordo: 1, tabela: null } } }).partes.frete], [frete(5, 4), frete(4, 4), frete(5, 4), frete(5, 4)]);
  assert.deepStrictEqual([uma({ pesos: {} }).peso_duvida, uma({ pesos: {} }, 'MLB10003').falta, uma({ pesos: {}, fretes: undefined }).falta, uma({ pesos: {}, fretes: { MLB10001: nada(7.75) } }).falta], [false, ['o frete desta variação (não há venda dela pra saber)'], ['o frete (entra na próxima leitura)'], ['o frete (o Mercado Livre respondeu R$ 7,75, que não bate com a tabela dele)']]);
  /* 27/12: o kit sem venda, pelos kits vizinhos do mesmo produto — só com um de cada lado, os mais próximos que não têm dúvida, no mesmo peso e na mesma tabela */
  { const W = (peso_g, tabela, o2) => Object.assign({ peso_g, vendas: 2, de_acordo: 2, tabela }, o2), kit = (pesos, s, o2) => M.linhas({ foto: Object.assign({}, f, { pesos, fretes: { MLB10001: nada(7.75) }, anuncios: [Object.assign({}, f.anuncios.find((x) => x.id === 'MLB10001'), { skus: [s || '7xL'] }, o2)] }), custo, aliquota: al })[0], ks = (x) => [x.ok, x.partes && x.partes.frete, x.frete_kits];
    const bons = { '6XL': W(300, null), '8XL': W(500, 'comum', { de_acordo: 1 }), '10XL': W(300, 'comum'), '2XL': W(1000, 'comum'), '20XL': W(4000, 'comum') };
    assert.deepStrictEqual([ks(kit(bons)), ks(kit(bons, '9xl'))], [[true, frete(0.3, 4), [6, 10]], [true, frete(0.3, 4), [6, 10]]]);
    for (const [q, pesos, s] of [['só abaixo', { '6XL': W(300, 'comum') }], ['só acima', { '10XL': W(300, 'comum') }], ['pesos diferentes', { '6XL': W(300, 'comum'), '10XL': W(500, 'comum') }], ['tabelas diferentes', { '6XL': W(300, 'especial'), '10XL': W(300, 'comum') }], ['outro produto', { '6XM': W(300, 'comum'), '10XM': W(300, 'comum') }], ['não é kit', bons, 'L']]) { const x = kit(pesos, s); assert.ok(!x.ok && /R\$ 7,75/.test(x.falta[0]) && !x.frete_kits, q); }
    assert.deepStrictEqual(ks(kit(Object.assign({ '7XL': W(4000, 'comum') }, bons))), [true, frete(4, 4), null], 'a venda dele vale mais'); }
  FRETES = null;
  /* a leitura cortada por um deploy: não conta como feita, e a tela diz (26/12) */
  { const c = pasta(), arq = (n) => path.join(c, L.PASTA, n), poe = (n, x) => { fs.mkdirSync(path.dirname(arq(n)), { recursive: true }); fs.writeFileSync(arq(n), JSON.stringify(x)); }, ini = new Date().toISOString(), velha = Object.assign({}, f, { lido_em: '2026-12-20T00:00:00Z' });
    assert.strictEqual(L.cortada(c), false); poe('_tentativa.json', { inicio: ini, erro: null }); assert.strictEqual(L.cortada(c), true); poe('2026-12-20.json', velha); assert.strictEqual(L.cortada(c), true); assert.strictEqual(M.montar({ empresa: 'ambtotal', CACHE_DIR: c, readJson }).cortada, true);
    const m2 = ml(() => [500, {}]), nn = require('../lib/checkout/noturna-empresa').criarNoturna({ empresa: 'amb', prefixo: '/x', cacheDir: c, fetch: m2.fetch, garantirTokenML: async () => 'tok', VERSAO: 'v', validarSessao: (k) => (k ? { nome: k } : null), ehAdmin: () => true, json: (r, s, o) => { r.s = s; r.o = o; } }), le = async () => { const r = {}; await nn.rotas({ method: 'POST', headers: { host: 'h', 'sec-fetch-site': 'same-origin', origin: 'http://h', cookie: 'diego' } }, r, new URL('http://h/x/agentes-margem-ler')); return r.s; };
    poe('_tentativa.json', { inicio: ini, erro: '429' }); assert.deepStrictEqual([L.cortada(c), await le()], [false, 409], 'a que falhou espera os 10 minutos'); poe('_tentativa.json', { inicio: ini, erro: null }); assert.strictEqual(await le(), 202, 'a cortada lê já'); for (let i = 0; i < 400 && L.rodando(c); i++) await new Promise((y) => setTimeout(y, 25));
    poe('2026-12-26.json', Object.assign({}, f, { lido_em: ini, frete_erro: 'respondeu 429' })); poe('_tentativa.json', { inicio: ini, erro: null }); assert.deepStrictEqual([L.cortada(c), M.montar({ empresa: 'ambtotal', CACHE_DIR: c, readJson }).frete_erro], [false, 'respondeu 429']); }
}

(async () => {
  /* ═══ A ═══ */
  let m = ml(TODOS), f = await ler(m);
  assert.deepStrictEqual(f.anuncios.map((a) => [a.id, a.preco, a.preco_cheio, a.skus, a.sem_sku]), [['MLB10001', 100, 130, ['A'], 0], ['MLB10002', 50, null, ['b'], 0], ['MLB10003', 100, null, ['A', 'C'], 1], ['MLB10004', 80, null, ['A'], 0], ['MLB10005', 90, null, [], 1]]);
  assert.strictEqual(m.vistos.filter((c) => /listing_prices/.test(c)).length, 7, 'o mesmo preço, tipo, categoria e logística é perguntado uma vez só (e a do Flex, à parte)');
  assert.strictEqual(m.vistos.filter((c) => /listing_prices.*price=100&.*logistic_type=self_service/.test(c)).length, 1); assert.strictEqual(m.vistos.filter((c) => /listing_prices.*price=80&/.test(c)).length, 1, 'o que só entrega pelo Flex não pergunta duas vezes');
  { const x = ml((c) => (c.startsWith('/items/bulk?') ? [200, [{ body: item('MLB10001', { shipping: { logistic_type: 'cross_docking', tags: [] } }) }]] : lista(['MLB10001'])(c))); await ler(x); assert.strictEqual(x.vistos.filter((c) => /listing_prices/.test(c)).length, 1, 'sem o Flex no anúncio, a tarifa dele não é pedida'); }
  assert.ok(m.vistos.find((c) => /listing_prices/.test(c) && /price=100&/.test(c)), 'a tarifa é a do preço COM a promoção'); assert.ok(m.vistos.find((c) => c.startsWith('/items/bulk?')).includes('attributes=body.id,body.title'));
  assert.deepStrictEqual((await ler(ml((c) => (c.startsWith('/items/bulk?') ? [200, [{ body: item('MLB10001', { available_quantity: 68 }) }, { body: item('MLB10002', { available_quantity: 0 }) }, { body: item('MLB10003', { available_quantity: '9' }) }]] : lista(['MLB10001', 'MLB10002', 'MLB10003'])(c))))).anuncios.map((a) => a.estoque), [68, 0, null], 'zero é zero, e o que não veio é sem dado');
  assert.ok(!JSON.stringify(f).includes('x@y') && !JSON.stringify(f).includes('LOJA') && !JSON.stringify(f).includes('tok'), 'nada da conta vai pra foto');
  /* a lista em páginas; a que para no meio não vira foto */
  { const muitos = Array.from({ length: 150 }, (_, i) => 'MLB2' + String(10000 + i)), pag = (c) => { const q = new URL('http://x' + c).searchParams; if (c.startsWith('/users/7/items/search?')) { const o = +q.get('offset'); return [200, { results: muitos.slice(o, o + 100), paging: { total: 150 } }]; } if (c.startsWith('/items/bulk?')) return [200, q.get('ids').split(',').map((i) => ({ body: item(i) }))]; if (/sale_price/.test(c)) return [200, { amount: 100, currency_id: 'BRL' }]; };
    const x = ml(pag); f = await ler(x); assert.deepStrictEqual([f.anuncios.length, x.vistos.filter((c) => c.startsWith('/items/bulk?')).length], [150, 8]);
    await assert.rejects(ler(ml((c) => (c.startsWith('/users/7/items/search?') ? [200, { results: /offset=0/.test(c) ? muitos.slice(0, 100) : [], paging: { total: 150 } }] : pag(c)))), /parou em 100 de 150/);
    await assert.rejects(ler(ml((c) => (c.startsWith('/users/7/items/search?') ? [200, { results: ['MLB10001'], paging: { total: 1001 } }] : undefined))), /1001 anúncios/); }
  /* o erro da conta para tudo; o do anúncio fica dito */
  for (const [st, onde] of [[429, 'sale_price'], [401, 'listing_prices'], [403, 'bulk'], [500, 'sale_price']]) await assert.rejects(ler(ml((c) => (c.includes(onde) ? [st, {}] : TODOS(c)))), new RegExp(String(st)));
  f = await ler(ml((c) => (c.includes('MLB10001/sale_price') ? [404, {}] : c.startsWith('/items/bulk?') ? [200, Object.keys(ITENS).map((i) => ({ body: i === 'MLB10002' ? { message: 'not found' } : ITENS[i] }))] : TODOS(c))));
  assert.deepStrictEqual([f.nao_lidos, f.anuncios.find((a) => a.id === 'MLB10001').preco, f.anuncios.find((a) => a.id === 'MLB10001').sem_preco], [['MLB10002'], null, 'o ML respondeu 404']);
  assert.strictEqual((await ler(ml((c) => (c.includes('MLB10001/sale_price') ? [200, { amount: 100, currency_id: 'USD' }] : TODOS(c))))).anuncios[0].preco, null, 'outra moeda não é preço em real');
  for (const linha of [{ status_code: 429, id: 'MLB10002', body: { message: 'x' } }, { status_code: 503, body: null }, { body: { message: 'too many requests', status: 429 } }]) await assert.rejects(ler(ml((c) => (c.startsWith('/items/bulk?') ? [200, Object.keys(ITENS).map((i) => (i === 'MLB10002' ? linha : { body: ITENS[i] }))] : TODOS(c)))), /bulk respondeu (429|503)/, 'o erro da conta dentro do multiget também para');
  f = await ler(ml((c) => (c.startsWith('/items/bulk?') ? [200, Object.keys(ITENS).map((i) => (i === 'MLB10002' ? { status_code: 404, body: { message: 'x', status: 404 } } : { status_code: 200, body: ITENS[i] }))] : TODOS(c)))); assert.deepStrictEqual([f.nao_lidos, f.anuncios.length], [['MLB10002'], 4]);
  await assert.rejects(ler(ml(TODOS), { vendas: async () => ({ ok: false, erro: 'fora' }) }), /vendas não puderam ser lidas \(fora\)/);

  /* ═══ B ═══ */
  const peso = (l, nivel) => L.pesosPelasVendas(l, nivel || '5_green');
  assert.deepStrictEqual(peso(VENDAS), { A: { peso_g: 4000, vendas: 2, de_acordo: 2, tabela: 'comum' }, B: { peso_g: 1000, vendas: 2, de_acordo: 2, tabela: 'comum' }, C: { peso_g: 1000, vendas: 1, de_acordo: 1, tabela: 'comum' } });
  const A1 = v(1, 'A', 100, frete(4, 4));
  for (const [x, porque] of [[[Object.assign({}, A1, { quantidade: 2 })], '2 unidades'], [[A1, Object.assign({}, A1, { sku: 'Z' })], 'pedido com 2 produtos'], [[Object.assign({}, A1, { frete_fonte: 'estimado' })], 'frete estimado'], [[Object.assign({}, A1, { canal: 'shopee' })], 'outro canal'], [[Object.assign({}, A1, { frete_vendedor: 20.01 })], 'fora da tabela']]) assert.deepStrictEqual(peso(x), {}, porque);
  assert.deepStrictEqual([peso([Object.assign({}, A1, { numero_pedido: 'ML-200' })]), peso([Object.assign({}, A1, { numero_loja: 'P9' }), v(2, 'B', 100, frete(4, 4), { numero_loja: 'P9' })])], [{}, {}], 'envio dividido entre pedidos: o frete é uma parte, não o do produto');
  assert.ok(peso([Object.assign({}, A1, { numero_loja: 'P1' }), v(2, 'A', 100, frete(4, 4), { numero_loja: 'P2' })]).A.vendas === 2);
  /* as duas tabelas: iguais abaixo de R$ 79; a venda de R$ 79 ou mais prova qual é */
  const fe = (kg, col) => T.especial.verde.find((x) => x[0] === kg)[col + 1]; assert.ok(fe(1, 2) === frete(1, 2) && fe(1, 4) !== frete(1, 4));
  assert.deepStrictEqual([peso([v(1, 'A', 50, frete(1, 2))]).A.tabela, peso([v(1, 'A', 100, fe(1, 4))]).A, peso([v(1, 'A', 100, fe(1, 4)), v(2, 'A', 100, frete(1, 4))]).A.tabela], [null, { peso_g: 1000, vendas: 1, de_acordo: 1, tabela: 'especial' }, null]);
  /* abaixo de R$ 79 com o frete grátis rápido: paga a coluna de R$ 79 */
  assert.deepStrictEqual(peso([v(1, 'A', 60, 13.85)]), {}, '13,85 é 0,5 kg no rápido ou 100 kg no comum: não diz o peso'); assert.ok(frete(0.5, 3) === 13.85 && frete(100, 2) === 13.85);
  assert.deepStrictEqual(peso([v(1, 'A', 60, frete(4, 3))]).A, { peso_g: 4000, vendas: 1, de_acordo: 1, tabela: 'comum' }, 'só serve no rápido: é ele');
  assert.deepStrictEqual([peso([v(1, 'A', 11.3, 5.65)]), peso([v(1, 'A', 17.9, 5.65)]).A.peso_g], [{}, 300], 'o frete limitado à metade do preço não diz o peso');
  assert.deepStrictEqual(peso([A1], 'inventado'), {}, 'sem a reputação não se sabe a tabela');
  assert.deepStrictEqual(peso([v(1, 'A', 100, frete(4, 4)), v(2, 'A', 100, frete(4, 4)), v(3, 'A', 100, frete(5, 4))]).A, { peso_g: 4000, vendas: 3, de_acordo: 2, tabela: 'comum' }, 'a que mais aparece');
  assert.strictEqual(peso([v(1, 'A', 100, frete(4, 4)), v(2, 'A', 100, frete(5, 4))]).A.peso_g, 5000, 'empatou: a mais pesada');

  /* ═══ C ═══ */
  f = await ler(ml(TODOS)); const custo = (s) => ({ A: 30, b: 45, C: null })[s], al = { valor: 10, fonte: 'painel' };
  const q = (l, id, s) => l.find((x) => x.anuncio === id && x.sku === s); let l = M.linhas({ foto: f, custo, aliquota: al });
  /* a última venda de cada produto (25/12: "Adiciona uma só informação … a data, dia/mes/ano") */
  assert.deepStrictEqual(L.ultimasVendas([v(1, ' a ', 1, 1, { data_venda: '2026-12-02' }), v(2, 'A', 1, 1, { data_venda: '2026-12-20T10:00:00' }), v(3, 'A', 1, 1, { data_venda: '2026-12-05' }), v(4, 'A', 1, 1, { canal: 'shopee', data_venda: '2026-12-24' }), v(5, 'B', 1, 1, { data_venda: null }), v(6, '', 1, 1)]), { A: '2026-12-20' }, 'a mais nova, só do ML');
  assert.deepStrictEqual([f.ultimas, q(l, 'MLB10002', 'b').ultima_venda, q(l, 'MLB10005', null).ultima_venda], [{ A: '2026-12-03', B: '2026-12-06', C: '2026-12-05' }, '2026-12-06', undefined]);
  assert.deepStrictEqual([q(M.linhas({ foto: Object.assign({}, f, { ultimas: {} }), custo, aliquota: al }), 'MLB10001', 'A').ultima_venda, 'ultima_venda' in q(M.linhas({ foto: Object.assign({}, f, { ultimas: undefined }), custo, aliquota: al }), 'MLB10001', 'A')], [null, false], 'sem venda é dito; a foto antiga não diz nada');
  const f4 = frete(4, 4); assert.deepStrictEqual([q(l, 'MLB10001', 'A').partes, q(l, 'MLB10001', 'A').sobra], [{ custo: 30, tarifa: 12, frete: f4, imposto: 10 }, Math.round((48 - f4) * 100) / 100]);
  { const b = q(l, 'MLB10002', 'b'); assert.deepStrictEqual([b.tipo, b.partes.tarifa, b.partes.frete, b.situacao], ['Premium', 8.5, frete(1, 3), 'prejuizo'], 'abaixo de R$ 79 com frete grátis paga a coluna de R$ 79'); }
  assert.deepStrictEqual([q(l, 'MLB10003', 'C').falta, q(l, 'MLB10003', null).falta, q(l, 'MLB10004', 'A').falta, q(l, 'MLB10004', 'A').logistica, q(l, 'MLB10005', null).falta], [['o custo do produto'], ['o SKU de 1 variação(ões)'], ['outra entrega além do Flex'], 'Flex', ['o SKU no anúncio']]);
  assert.deepStrictEqual(l.map((x) => x.ok), [true, true, true, false, false, false, false]); assert.strictEqual(l[0].anuncio, 'MLB10002', 'a pior primeiro');
  assert.ok(l.filter((x) => !x.ok).every((x) => x.sobra === undefined), 'sem conta não tem número');
  { const com = (o) => M.linhas({ foto: Object.assign({}, f, { anuncios: f.anuncios.map((a) => Object.assign({}, a, { estoque: 7 }, o)) }), custo, aliquota: al }).filter((x) => x.anuncio === 'MLB10001')[0].estoque; assert.deepStrictEqual([com({ skus: ['A'], sem_sku: 0 }), com({ skus: ['A'], sem_sku: 0, estoque: 0 }), com({ skus: ['A'], sem_sku: 0, estoque: undefined }), com({ skus: ['A', 'B'], sem_sku: 0 }), com({ skus: ['A'], sem_sku: 1 })], [7, 0, null, null, null], 'com variações o número do ML é a soma delas: não é o do SKU'); }
  assert.deepStrictEqual([q(M.linhas({ foto: f, custo, aliquota: al, piso_pct: 60 }), 'MLB10001', 'A').situacao, q(l, 'MLB10001', 'A').situacao], ['abaixo', 'ok']);
  { const com = (tabela, preco) => M.linhas({ foto: Object.assign({}, f, { anuncios: [Object.assign({}, f.anuncios[0], { preco: preco || 100, frete_gratis: false })], tarifas: Object.assign({}, f.tarifas, { '50|gold_special|MLB1|cross_docking': { sale_fee_amount: 6 } }), pesos: { A: { peso_g: 1000, vendas: 1, de_acordo: 1, tabela } } }), custo, aliquota: al })[0];
    assert.deepStrictEqual([com('comum').partes.frete, com('especial').partes.frete, com(null).falta, com(null).sobra, com(null, 50).partes.frete], [frete(1, 4), fe(1, 4), ['saber qual tabela de frete vale (o que se sabe dele é abaixo de R$ 79)'], undefined, frete(1, 2)], 'sem prova da tabela, só há número onde as duas são iguais'); }
  assert.deepStrictEqual(q(M.linhas({ foto: f, custo, aliquota: { valor: null, fonte: 'padrao' } }), 'MLB10001', 'A').falta, ['a alíquota do imposto']);
  assert.deepStrictEqual(q(M.linhas({ foto: Object.assign({}, f, { pesos: {} }), custo, aliquota: al }), 'MLB10001', 'A').falta, ['o frete (o Mercado Livre não respondeu, e não há venda dele pra saber)']);
  await fretes();

  /* o Flex: "de … a …", da entrega perto à distante, no peso do produto — o motoboy da empresa, a tarifa do self_service e o imposto sobre o frete que o comprador paga */
  { const X = require('../lib/ml-margem-no-preco'), FX = (preco, cus, taxa, gratis, o) => X.margemNoFlex(Object.assign({ preco, custo: cus, aliquota: al, tipo: 'gold_special', resposta: { sale_fee_amount: taxa }, pesoG: 300, motoboy: 12, frete_gratis: gratis }, o));
    /* a tabela do ML, com os valores do extrato do Mercado Pago (12/2026): lâmpadas 7,99 a 9,99; várias juntas até 10,99; luminária 0,90; carrinho 1,20 */
    assert.deepStrictEqual([[23.9, 300], [23.9, 500], [23.9, 501], [78.99, 5000], [78.99, 5001], [79, 300], [177.9, 4000], [427.9, 11000], [23.9, null], [23.9, 0], [177.9, null]].map(([p, g]) => X.repasseFlex(p, g)), [[7.99, 9.99], [7.99, 9.99], [8.99, 10.99], [8.99, 10.99], [11.99, 14.99], [0.8], [0.9], [1.2], null, null, [0.8]]);
    assert.deepStrictEqual([FX(23.9, 8, 9.4, false), FX(19.9, 4, 9.93, false).de], [{ ok: true, de: -0.7, de_pct: -2.93, ate: 1.1, ate_pct: 4.6, tarifa: 9.4, motoboy: 12, repasse: [7.99, 9.99], imposto: [3.19, 3.39] }, -0.83], 'duas vendas reais, com o ML pagando 7,99');
    assert.deepStrictEqual([FX(23.9, 8, 9.4, true).imposto, FX(137.9, 39.46, 15.86, false).imposto, FX(137.9, 39.46, 15.86, false).repasse], [[2.39, 2.39], [13.79], [0.8]], 'com o frete grátis, e de R$ 79 pra cima, o imposto é só o do produto');
    assert.deepStrictEqual([FX(12.9, 1.64, 8.38, true).de, FX(12.9, 1.64, 8.38, null).de], [-2.42, -3.22], 'frete grátis: a nota não leva o frete; sem saber, a conta é a pior');
    assert.deepStrictEqual([FX(137.9, 39.46, 15.86, true).ate, FX(78.99, 39.46, 15.86, true).ate !== null, FX(79, 39.46, 15.86, true).ate], [null, true, null], 'a partir de R$ 79 o ML paga centavos');
    assert.deepStrictEqual([FX(23.9, 8, 9.4, false, { motoboy: 0 }).de, FX(23.9, 8, 9.4, false, { motoboy: null }).ok, FX(23.9, null, 9.4, false).falta, FX(23.9, 8, 9.4, false, { resposta: null }).falta, FX(23.9, 8, 9.4, false, { pesoG: null })], [11.3, false, ['custo'], ['tarifa'], { ok: false, falta: ['peso_do_flex'] }]);
    { const b = M.linhas({ foto: Object.assign({}, f, { pesos: {}, anuncios: [Object.assign({}, f.anuncios[0], { preco: 50 })], tarifas: { [L.chaveTarifa(Object.assign({}, f.anuncios[0], { preco: 50 }), 'self_service')]: { sale_fee_amount: 6 } } }), custo, aliquota: al })[0]; assert.deepStrictEqual(b.flex, { ok: false, falta: ['o peso dele (não há venda pra saber)'] }); }
    const a1 = q(l, 'MLB10001', 'A'), a4 = q(l, 'MLB10004', 'A'); assert.deepStrictEqual([a1.flex.de, a1.ok, a4.ok, a4.flex.ok], [Math.round((100 - 30 - 12 - 12 + 0.9 - 10) * 100) / 100, true, false, true], 'o que só entrega pelo Flex tem a conta do Flex');
    assert.strictEqual(M.linhas({ foto: f, custo, aliquota: al, motoboy: 5 }).find((x) => x.anuncio === 'MLB10001').flex.de, a1.flex.de + 7);
    const velha = Object.assign({}, f, { tarifas: Object.fromEntries(Object.entries(f.tarifas).filter(([k]) => !/self_service/.test(k))) }); assert.deepStrictEqual(q(M.linhas({ foto: velha, custo, aliquota: al }), 'MLB10001', 'A').flex, { ok: false, falta: ['a tarifa do Flex (entra na próxima leitura)'] }, 'a foto de antes não vira prejuízo nem zero');
    assert.strictEqual(M.linhas({ foto: Object.assign({}, f, { anuncios: [Object.assign({}, f.anuncios[0], { flex: false })] }), custo, aliquota: al })[0].flex, undefined);
    assert.deepStrictEqual([q(M.linhas({ foto: f, custo, aliquota: al, piso_rs: 40 }), 'MLB10001', 'A').situacao, q(M.linhas({ foto: f, custo, aliquota: al, piso_pct: 1, piso_rs: 1 }), 'MLB10001', 'A').situacao], ['abaixo', 'ok'], 'a mínima em reais vale sozinha');
    const c = pasta(), mb = (x) => { fs.writeFileSync(path.join(c, '_config-fiscal.json'), JSON.stringify(x)); return M.motoboyDe(c, readJson); }; assert.deepStrictEqual([M.motoboyDe(pasta(), readJson), mb({ flex: { ml: 9.5 } }), mb({ flex: { ml: 0 } }), mb({ flex: { ml: 'x' } }), mb({ flex: { ml: -1 } })], [12, 9.5, 0, 12, 12]); }

  /* ═══ D ═══ */
  const d = pasta(), base = (o) => Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, garantirTokenML: async () => 'tok', dorme: async () => {}, agora, vendas: async () => ({ ok: true, linhas: VENDAS }) }, o);
  assert.ok(/^2026-12-25: 5 anúncio\(s\) ativo\(s\), 3 SKU/.test(await L.fotoDoDia(base({ fetch: ml(TODOS).fetch })))); assert.deepStrictEqual([L.estado(d).foto.dia, L.estado(d).tentativa.erro, L.rodando(d)], ['2026-12-25', null, false]);
  await assert.rejects(L.fotoDoDia(base({ agora: agora + 864e5, fetch: ml((c) => (c === '/users/me' ? [429, {}] : undefined)).fetch })), /429/);
  assert.deepStrictEqual([L.estado(d).foto.dia, /429/.test(L.estado(d).tentativa.erro), L.rodando(d)], ['2026-12-25', true, false], 'falhou: a de antes fica, e o erro é dito');
  await assert.rejects(L.fotoDoDia(base({ empresa: 'good', fetch: ml(TODOS).fetch })), /não está liberada/); process.env.ML_ANUNCIOS_LEITURA = 'desligada'; assert.strictEqual(L.autorizada('ambtotal'), false); delete process.env.ML_ANUNCIOS_LEITURA;
  { let solta; const p = L.fotoDoDia(base({ garantirTokenML: () => (solta ? 'tok' : new Promise((r) => { solta = r; })), fetch: ml(TODOS).fetch })); await assert.rejects(L.fotoDoDia(base({ fetch: ml(TODOS).fetch })), /já está rodando/); solta('tok'); await p; }

  /* ═══ E ═══ o custo do dashboard, a alíquota do último mês lançado, a mínima configurada */
  fs.writeFileSync(path.join(d, '_custos.json'), JSON.stringify({ a: { custo: 30 }, B: { custo: 45 }, C: { custo: 0 } })); fs.writeFileSync(path.join(d, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-11': 10, '2026-10': 7 } }));
  let g = P.margemDosAnuncios({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora });
  assert.deepStrictEqual([g.resumo, g.aliquota, g.piso_pct], [{ anuncios: 5, linhas: 7, com_conta: 3, prejuizo: 1, abaixo: 0, sem_conta: 4, anuncios_prejuizo: 1, anuncios_abaixo: 0, flex_prejuizo: 1, anuncios_flex_prejuizo: 1, anuncios_atacado: 0, anuncios_atacado_prejuizo: 0 }, { valor: 10, mes: '2026-11', de_outro_mes: true }, null]);
  fs.writeFileSync(path.join(d, '_custos-vigencia.json'), JSON.stringify({ A: [{ de: '2026-01-01', ate: null, custo: 95 }] })); assert.strictEqual(P.margemDosAnuncios({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora }).resumo.prejuizo, 3, 'vale o custo da linha do tempo');
  { const e = pasta(), F = Object.assign({}, f, { anuncios: [Object.assign({}, f.anuncios[0], { skus: ['A', 'B2', 'B3'] })], pesos: { A: { peso_g: 4000, vendas: 1, de_acordo: 1, tabela: 'comum' }, B2: { peso_g: 4000, vendas: 1, de_acordo: 1, tabela: 'comum' }, B3: { peso_g: 4000, vendas: 1, de_acordo: 1, tabela: 'comum' } } });
    fs.mkdirSync(path.join(e, L.PASTA), { recursive: true }); fs.writeFileSync(path.join(e, L.PASTA, '2026-12-25.json'), JSON.stringify(F)); fs.writeFileSync(path.join(e, '_custos.json'), JSON.stringify({ A: { custo: 99 }, B2: { custo: 99 }, B3: { custo: 99 } })); fs.writeFileSync(path.join(e, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 10 } }));
    const y = P.montar({ empresa: 'ambtotal', CACHE_DIR: e, readJson, agora, env: {} }); assert.deepStrictEqual([y.margem.resumo.prejuizo, y.atencoes[0].texto], [3, '1 anúncio dá prejuízo no preço de hoje, antes do Ads'], '3 SKUs do mesmo anúncio são 1 anúncio'); }
  { let n = 0; const c = M.custoDe(d, (a, p) => { if (/vigencia/.test(a)) n++; return readJson(a, p); }, '2026-12-25'); for (let i = 0; i < 50; i++) c('A'); assert.deepStrictEqual([n, c('a'), c(' B'), c('nada')], [1, 95, 45, null], 'a linha do tempo dos custos é lida uma vez só'); }
  let x = P.montar({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora, env: {} }); const ag = (y, id) => y.agentes.find((a) => a.id === id);
  assert.ok(x.margem.resumo && !('linhas' in x.margem)); assert.deepStrictEqual([x.atencoes[0], ag(x, 'margem').estado, ag(x, 'piloto').falta[0]], [{ nivel: 'ruim', onde: 'margem', texto: '3 anúncios dão prejuízo no preço de hoje, antes do Ads', vai: { aba: 'margem', so: 'f0' } }, 'trabalhando', 'você definir a margem mínima']);
  x = P.montar({ empresa: 'good', CACHE_DIR: pasta(), readJson, agora, env: {} }); assert.deepStrictEqual([ag(x, 'margem').estado, ag(x, 'piloto').falta[0]], ['desligado', 'a margem de cada anúncio']);
  const rota = require('../lib/checkout/rotas-agentes').criar({ prefixo: '/p', marca: {}, CACHE_DIR: d, readJson, empresa: 'ambtotal', agora: () => agora, json: (r, s, o) => { r.s = s; r.o = o; }, validarSessao: (c) => c && { nome: c }, souAdmin: (n) => n === 'diego', lerChaveAdmin: () => '' });
  const pede = async (c) => { const r = {}; await rota({ headers: { cookie: c } }, r, new URL('http://h/p/agentes-margem'), 'GET'); return r; };
  assert.deepStrictEqual([(await pede('lucas')).s, (await pede('diego')).o.linhas.length], [404, 7]);

  /* a margem mínima digitada na tela: grava só os dois números, não liga agente, e não passa por cima de arquivo com erro */
  { const CF = require('../lib/agente-preco-config'), c = pasta(), arq = path.join(c, CF.ARQUIVO), le = () => JSON.parse(fs.readFileSync(arq, 'utf8')), car = () => CF.carregar(c, { empresa: 'ambtotal', env: {} });
    CF.gravarMinima(c, { empresa: 'amb', pct: 10, rs: 5 }); assert.deepStrictEqual([le(), car().modo_efetivo, car().cfg], [{ modo: 'desligado', empresa: 'ambtotal', piso_margem_pct: 10, piso_margem_rs: 5 }, 'desligado', { modo: 'desligado', piso_margem_pct: 10, piso_margem_rs: 5 }]);
    assert.strictEqual(CF.carregar(c, { empresa: 'girassol', env: {} }).cfg.piso_margem_pct, undefined, 'a mínima de uma empresa não vale na pasta de outra');
    for (const x of [{ pct: 91, rs: 1 }, { pct: null, rs: 1 }, { pct: 1, rs: -1 }]) assert.throws(() => CF.gravarMinima(c, Object.assign({ empresa: 'amb' }, x))); assert.throws(() => CF.gravarMinima(c, { empresa: 'girassol', pct: 1, rs: 1 }), /não é desta empresa/); assert.strictEqual(le().piso_margem_pct, 10);
    const cheia = { modo: 'sombra', empresa: 'amb', regime: 'simples', piso_margem_pct: 12, piso_margem_rs: 5, skus: ['A'], prazo_dias_padrao: 30 }; fs.writeFileSync(arq, JSON.stringify(cheia)); CF.gravarMinima(c, { empresa: 'amb', pct: 8, rs: 2 }); assert.deepStrictEqual(le(), Object.assign({}, cheia, { piso_margem_pct: 8, piso_margem_rs: 2 }), 'o resto da configuração fica');
    for (const t of ['{', JSON.stringify(Object.assign({}, cheia, { skus: [] }))]) { fs.writeFileSync(arq, t); assert.throws(() => CF.gravarMinima(c, { empresa: 'amb', pct: 8, rs: 2 }), /não gravei por cima/); assert.strictEqual(fs.readFileSync(arq, 'utf8'), t); }
    CF.gravarMinima(d, { empresa: 'ambtotal', pct: 60, rs: 3 }); const y = P.montar({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora, env: {} }); fs.unlinkSync(path.join(d, CF.ARQUIVO));
    assert.deepStrictEqual([y.margem.piso_pct, y.margem.piso_rs, ag(y, 'piloto').falta, ag(y, 'preco').falta], [60, 3, null, ['você escolher os produtos e o prazo de cada um']]); assert.ok(y.atencoes.some((z) => /podem? dar prejuízo quando a venda sai pelo Flex/.test(z.texto))); }

  /* ═══ F ═══ a madrugada (só na liberada) e o "Ler agora" */
  process.env.ADMIN_KEY = 'adm-an'; const st = global.setTimeout, log = console.log, err = console.error; global.setTimeout = (fn, ms) => st(fn, ms > 15000 ? ms : 0); console.log = console.error = () => {};
  const GV = require('../lib/galpao-vendas'), lv = GV.lerVendas, pediu = []; GV.lerVendas = async (o) => { pediu.push(o); return { ok: true, linhas: VENDAS }; };
  try { for (const [emp, tem] of [['amb', true], ['girassol', false], ['good', false]]) { const c = pasta(), rede = ml(TODOS);
    const n = require('../lib/checkout/noturna-empresa').criarNoturna({ empresa: emp, prefixo: '/x', cacheDir: c, garantirTokenML: async () => 'tok', fetch: rede.fetch, mlBillingSync: async () => ({ ok: true }), backfillVendas: async () => ({ ok: true }), backfillEstado: () => ({ rodando: false }), mlSyncFees: async () => ({}), varrerCancelados: async () => ({}),
      VERSAO: 'v', validarSessao: (k) => (k ? { nome: k } : null), ehAdmin: (s) => s.nome === 'diego', json: (r, s, o) => { r.s = s; r.o = o; } });
    await n.rotinaNoturna('teste'); assert.deepStrictEqual([!!L.estado(c).foto, rede.vistos.some((y) => /sale_price/.test(y))], [tem, tem], emp);
    { const pc = pasta(), nn = require('../lib/checkout/noturna-empresa').criarNoturna({ empresa: emp, prefixo: '/x', cacheDir: pc, VERSAO: 'v', validarSessao: (k) => (k ? { nome: k } : null), ehAdmin: (s) => s.nome === 'diego', json: (r, s, o) => { r.s = s; r.o = o; } });
      const min = async (qs, h) => { const r = {}; await nn.rotas({ method: 'POST', headers: Object.assign({ host: 'h', 'sec-fetch-site': 'same-origin', origin: 'http://h', cookie: 'diego' }, h) }, r, new URL('http://h/x/agentes-margem-minima?' + qs)); return r.s; }, tem1 = () => fs.existsSync(path.join(pc, '_agentes-preco.json'));
      assert.deepStrictEqual([await min('pct=10&rs=5', { cookie: 'lucas' }), await min('pct=10&rs=5', { 'sec-fetch-site': 'cross-site' }), await min('pct=10&rs=x'), await min('pct=&rs=5'), await min('pct=95&rs=5'), await min('pct=1e1&rs=5'), tem1()], [404, 403, 400, 400, 400, 400, false], emp);
      { const mg = () => { const q = P.margemDosAnuncios({ empresa: emp, CACHE_DIR: pc, readJson, agora }); return [q.piso_pct, q.piso_rs]; }; assert.deepStrictEqual([await min('pct=20&rs=5'), mg(), await min('pct=20'), mg(), await min('pct=15&rs='), mg()], [200, [20, 5], 200, [20, 0], 200, [15, 0]], emp + ': só a porcentagem basta, e tira o mínimo em reais'); }
      assert.deepStrictEqual([await min('pct=7.5&rs=0'), tem1(), P.margemDosAnuncios({ empresa: emp, CACHE_DIR: pc, readJson, agora }).piso_pct], [200, true, 7.5], emp + ': a mínima é de todas as empresas'); }
    const posta = async (h) => { const r = {}; await n.rotas({ method: 'POST', headers: Object.assign({ host: 'h', 'sec-fetch-site': 'same-origin', origin: 'http://h' }, h) }, r, new URL('http://h/x/agentes-margem-ler')); return r; };
    assert.strictEqual((await posta({ cookie: 'lucas' })).s, 404); assert.strictEqual((await posta({ cookie: 'diego', 'sec-fetch-site': 'cross-site', origin: 'http://mau' })).s, 403);
    const r = await posta({ cookie: 'diego' }); assert.strictEqual(r.s, tem ? 409 : 403, emp + ': acabou de ler, ou não liberada ' + JSON.stringify(r.o));
    if (tem) { fs.unlinkSync(path.join(c, L.PASTA, '_tentativa.json')); assert.strictEqual((await posta({ cookie: 'diego' })).s, 202); while (L.rodando(c)) await new Promise((y) => st(y, 5)); assert.strictEqual(L.estado(c).tentativa.erro, null); assert.deepStrictEqual([pediu[0].empresa, pediu[0].ate > pediu[0].de, pediu[0].campos.includes('numero_loja')], ['amb', true, true]); } } }
  finally { global.setTimeout = st; console.log = log; console.error = err; GV.lerVendas = lv; }

  /* ═══ G ═══ a tela: a conexão que cai no meio da leitura não apaga o que estava e tenta de novo sozinha (o dono, 25/12: "Deu failed to fetch") */
  { const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'), js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(html)[1];
    const abre = (resp) => { const el = {}, espera = [], pos = [], doc = { getElementById: (i) => el[i] || (el[i] = { innerHTML: '', textContent: '', className: '', hidden: true, addEventListener() {} }), querySelectorAll: () => [], addEventListener: () => {} }, t = { resp };
      const api = new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js + '\nreturn { buscarMargem, salvarMinima, geral: () => r, ir: (a) => { aba = a; } };')(doc, { search: '', pathname: '/' }, { replaceState() {} },
        async (u) => { const r = t.resp(u); if (r instanceof Error) throw r; return { status: r.s || 200, json: async () => { if (r.vazio) throw new Error('x'); return r.j; } }; }, (fn, ms) => { espera.push([fn, ms]); return espera.length; }, () => { espera.length = 0; });
      return Object.assign(t, { api, el, espera, folga: async () => { for (let i = 0; i < 8; i++) await null; await new Promise((y) => setImmediate(y)); } }); };
    const boa = { ok: true, autorizada: true, rodando: true, dia: '2026-12-25', lido_em: '2026-12-25T18:00:00Z', aliquota: { valor: 10, mes: '2026-12' }, piso_pct: null, resumo: { linhas: 0, prejuizo: 0, sem_conta: 0 }, linhas: [] };
    const geral = { ok: true, ads: {}, promocoes: {} }, cai = () => new TypeError('Failed to fetch');
    const u = abre((q) => ({ j: /margem/.test(q) ? boa : geral })); u.api.ir('margem'); await u.folga(); await u.api.buscarMargem(); assert.deepStrictEqual([u.espera.length, /lendo os anúncios/.test(u.el.vista.innerHTML)], [1, true]);
    assert.ok(/Pelo Flex a conta é outra/.test(u.el.vista.innerHTML) && /id="minPct"/.test(u.el.vista.innerHTML));
    u.resp = cai; await u.espera[0][0](); await u.folga(); assert.ok(/Sem conexão agora: tentando de novo/.test(u.el.vista.innerHTML) && /lendo os anúncios/.test(u.el.vista.innerHTML) && !/Failed/.test(u.el.vista.innerHTML), 'caiu: ' + u.el.vista.innerHTML.slice(0, 200)); assert.strictEqual(u.espera.length, 1);
    u.resp = () => ({ s: 502, vazio: true }); await u.espera[0][0](); await u.folga(); assert.strictEqual(u.espera.length, 1, 'o 502 do deploy também passa');
    u.resp = () => ({ j: Object.assign({}, boa, { rodando: false }) }); await u.espera[0][0](); await u.folga(); assert.deepStrictEqual([u.espera.length, /Sem conexão/.test(u.el.vista.innerHTML), /lido em/.test(u.el.vista.innerHTML)], [0, false, true], 'voltou: para de tentar');
    u.resp = () => ({ s: 404, j: { ok: false } }); await u.api.buscarMargem(); assert.deepStrictEqual([u.espera.length, /entre de novo como admin/.test(u.el.vista.innerHTML)], [0, true], 'sem login não se repete');
    /* a mínima (Codex #1876): o campo aparece em toda empresa, e salvar relê a aba Geral (os avisos dependem dela) */
    { const pedidos = [], z = abre((q) => { pedidos.push(q.replace(/^.*(?=\/agentes)/, '')); return { j: /margem-minima/.test(q) ? { ok: true } : /margem/.test(q) ? { ok: true, autorizada: false, rodando: false, dia: null, tentativa: null, piso_pct: 7.5, piso_rs: 0, resumo: null, linhas: [] } : Object.assign({ n: pedidos.length }, geral) }; }); z.api.ir('margem'); await z.folga(); await z.api.buscarMargem();
      assert.ok(/id="minPct"[^>]*value="7,5"/.test(z.el.vista.innerHTML) && /id="salvarMinima"/.test(z.el.vista.innerHTML) && !/id="lerMargem"|minRs|e R\$/.test(z.el.vista.innerHTML), 'Girassol e GOOD: o campo aparece, a leitura não');
      z.el.minPct = { value: ' 12,5 ' }; z.el.minAtac = { value: '' }; pedidos.length = 0; const antes = z.api.geral().n; await z.api.salvarMinima(); await z.folga();
      assert.deepStrictEqual([pedidos.slice().sort(), z.api.geral().n !== antes, /Margem mínima salva/.test(z.el.vista.innerHTML)], [['/agentes-ler?dias=30', '/agentes-margem', '/agentes-margem-minima?pct=12.5'], true, true]); }
    { const mostra = async (x) => { u.resp = () => ({ j: Object.assign({}, boa, { rodando: false, tentativa: { inicio: '2026-12-25T18:00:00Z', erro: null } }, x) }); await u.api.buscarMargem(); return u.el.vista.innerHTML; }; assert.ok(/foi interrompida: o sistema reiniciou/.test(await mostra({ cortada: true })) && /parou de informar o frete no meio da leitura \(o Mercado Livre pediu pra esperar um pouco\)/.test(await mostra({ frete_erro: 'GET /users/1/x respondeu 429' })) && /não aceitou o acesso/.test(await mostra({ tentativa: { inicio: '2026-12-25T18:00:00Z', erro: 'GET /users/me respondeu 401' } })) && /falhou: a lista parou em 3 de 5\./.test(await mostra({ tentativa: { inicio: '2026-12-25T18:00:00Z', erro: 'a lista parou em 3 de 5' } })) && !/interrompida|parou de informar/.test(await mostra({}))); }
    u.resp = cai; await u.api.buscarMargem(); let n = 1; while (u.espera.length && n < 99) { await u.espera[0][0](); await u.folga(); n++; } assert.strictEqual(n, 31, 'tem fim'); assert.ok(!/Tentando/.test(u.el.vista.innerHTML)); }
  { const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'), js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(html)[1], el = {}, espera = []; let cair = true;
    const doc = { getElementById: (i) => el[i] || (el[i] = { addEventListener() {} }), querySelectorAll: () => [], addEventListener: () => {} }, folga = () => new Promise((y) => setImmediate(y));
    new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)(doc, { search: '', pathname: '/' }, {}, async () => { if (cair) throw new TypeError('Failed to fetch'); return { status: 404, json: async () => ({ ok: false }) }; }, (fn) => { espera.push(fn); }, () => {});
    await folga(); assert.deepStrictEqual([espera.length, el.msg.textContent], [1, 'Não carregou: sem conexão com o servidor. Tentando de novo…'], 'a 1ª carga da página também tenta de novo');
    cair = false; espera.shift()(); await folga(); assert.deepStrictEqual([espera.length, el.msg.textContent], [0, 'Não carregou: entre de novo como admin']); }
  console.log('ok — a margem de cada anúncio do ML: preço com promoção, tarifa do próprio ML, frete pelo peso das vendas reais, custo e imposto da casa; o que falta é dito, e a leitura só lê');
  /* 27/12: a tarifa fixa que o ML responde abaixo de R$ 12,50 não se soma ao frete da tabela (Coleta, Full, Agências); no Flex ela é cobrada e fica. Os números são os de vendas reais */
  { const TARIFA = (fixo, log) => ({ listing_type_id: 'gold_pro', sale_fee_amount: Math.round((10.7 * 0.165 + fixo) * 100) / 100, sale_fee_details: { percentage_fee: 16.5, fixed_fee: fixo } }), um = (fixo, logistica) => { const a = { id: 'MLB1', titulo: 't', categoria: 'C', tipo: 'gold_pro', logistica, frete_gratis: false, flex: logistica !== 'self_service', foto: null, skus: ['E27'], sem_sku: 0, estoque: 50, preco: 10.7 }, tarifas = {};
      tarifas[L.chaveTarifa(a)] = TARIFA(fixo); tarifas[L.chaveTarifa(a, 'self_service')] = TARIFA(5.35);
      return M.linhas({ foto: { site: 'MLB', nivel: '5_green', anuncios: [a], tarifas, pesos: { E27: { peso_g: 300, vendas: 5, de_acordo: 5, tabela: 'comum' } }, nao_lidos: [], atacado: { MLB1: [{ min: 2, preco: 10.7, conferido: true }] } }, custo: () => 1.64, aliquota: { valor: 10, fonte: 'painel' }, motoboy: 12 })[0]; };
    for (const log of ['cross_docking', 'fulfillment']) { const com = um(5.35, log), sem = um(0, log); assert.deepStrictEqual([com.sobra, com.partes.tarifa, com.atacado[0].envio], [sem.sobra, 1.77, sem.atacado[0].envio], log); assert.ok(com.atacado[0].envio.sobra > 5 && com.atacado[0].envio.sobra < 6.5, 'a venda de 28/11 sobrou 5,67: ' + com.atacado[0].envio.sobra); assert.ok(com.atacado[0].flex.sobra < 0 && com.flex.tarifa === 7.12, 'no Flex a fixa fica: ' + JSON.stringify(com.flex)); } }
  for (const y of dirs) fs.rmSync(y, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { process.stderr.write('FALHOU: ' + ((e && e.stack) || e) + '\n'); process.exit(1); });
