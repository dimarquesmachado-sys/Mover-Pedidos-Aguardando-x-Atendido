'use strict';
/* 26/12/2026 — os lançamentos do financeiro do Magalu (lib/magalu-lancamentos), direto e pela consulta `vendas_magalu` do conector. O dono: "Apenas confere se realmente ta
   certo … pra nao ser um tiro no pé". Lançamentos inventados. */
const assert = require('assert'), M = require('../lib/magalu-lancamentos'), V = require('../lib/conector-leitura-magalu');
const COD = '1500000000000001', T = (o) => Object.assign({ category: 'SALE', subcategory: 'PRODUCT', type: 'CREDIT', value: 10000, normalizer: 100, transaction_at: '2026-11-10T15:00:00Z', created_at: '2026-11-12T15:00:00Z', extras: { order_code: COD } }, o);
const resp = (corpo, status) => ({ status: status || 200, json: async () => { if (corpo instanceof Error) throw corpo; return corpo; } });
function api(paginas) { const idas = []; return { idas, token: async (e) => { idas.push(['token', e]); return 'segredo-de-teste'; }, fetch: async (u, op) => { idas.push([u, op]); const p = paginas[idas.filter((x) => x[0] !== 'token').length - 1]; if (p instanceof Function) return p(); return p; } }; }
const ler = (a, o) => M.ler(Object.assign({ empresa: 'amb', de: '2026-11-01', ate: '2026-11-15', token: a.token, fetch: a.fetch }, o));
(async () => {
  /* 1) o pedido à API: só GET, a janela no fuso de Brasília, a empresa certa */
  let a = api([resp({ results: [
    T({ id: 'a' }), T({ id: 'b', category: 'PROMOTION', subcategory: 'PERCENTAGE_DISCOUNT', value: 700, transaction_at: '2026-11-11T01:30:00Z', description: 'Reembolso ref.: Campanha com 8% off' }),
    T({ id: 'c', category: 'SHIPPING_COST', subcategory: null, value: 490, extras: {}, transaction_at: '2026-11-01T12:00:00Z', created_at: '2026-11-13T02:00:00Z', description: 'Reembolso de Fulano 123.456.789-00 fulano@x.com' }),
    T({ id: 'd', value: null, transaction_at: null, created_at: '2026-11-14T12:00:00Z', buyer: { name: 'NOME DO COMPRADOR' }, extras: { order_code: 'LU-' + COD } })] })]);
  let r = await ler(a); assert.ok(r.ok, r.erro);
  const [, [url, op]] = a.idas, u = new URL(url); assert.deepStrictEqual([a.idas.length, a.idas[0], u.origin + u.pathname, op.method, op.headers.Authorization], [2, ['token', 'amb'], 'https://api.magalu.com/seller/v1/financial-analysis/transactions', undefined, 'Bearer segredo-de-teste']);
  assert.deepStrictEqual([...u.searchParams], [['created_at__gte', '2026-11-01T03:00:00.000Z'], ['created_at__lte', '2026-11-16T02:59:59.999Z'], ['_limit', '50'], ['_offset', '0']], '15 dias inteiros de Brasília, sem passar da janela do Magalu');
  /* 2) o que sai: dia de Brasília, valor em reais, falta não é zero, nada do comprador */
  assert.deepStrictEqual(r.lancamentos.map((x) => [x.criado_em, x.ocorreu_em, x.categoria, x.valor, x.pedido]), [['2026-11-12', '2026-11-10', 'SALE', 100, COD], ['2026-11-12', '2026-11-10', 'PROMOTION', 7, COD], ['2026-11-12', '2026-11-01', 'SHIPPING_COST', 4.9, null], ['2026-11-14', null, 'SALE', null, COD]]);
  assert.strictEqual(r.lancamentos[1].descricao, 'Reembolso ref.: Campanha com 8% off'); assert.ok(!/123\.456|fulano@|COMPRADOR|segredo/.test(JSON.stringify(r)), JSON.stringify(r)); assert.ok(r.campos.includes('buyer') && r.campos.includes('extras.order_code'), 'o nome do campo que não se conhece aparece');
  assert.deepStrictEqual(r.resumo, [{ categoria: 'SALE', sub: 'PRODUCT', tipo: 'CREDIT', lancamentos: 2, valor: 100, sem_pedido: 0, sem_valor: 1 }, { categoria: 'PROMOTION', sub: 'PERCENTAGE_DISCOUNT', tipo: 'CREDIT', lancamentos: 1, valor: 7, sem_pedido: 0 }, { categoria: 'SHIPPING_COST', sub: null, tipo: 'CREDIT', lancamentos: 1, valor: 4.9, sem_pedido: 1 }]);
  /* 3) várias páginas, o repetido entre elas conta uma vez, e a lista por pedido é aberta */
  a = api([resp({ data: Array.from({ length: 50 }, (_, i) => T({ id: i })) }), resp([T({ id: 49 }), T({ id: 50 }), { external_id: COD, transactions: [T({ id: 51, extras: null }), T({ id: 52, type: 'DEBIT', extras: null })] }])]);
  r = await ler(a); assert.deepStrictEqual([r.lancamentos.length, a.idas.length, new URL(a.idas[2][0]).searchParams.get('_offset'), r.lancamentos.every((x) => x.pedido === COD)], [53, 3, '50', true]);
  r = await ler(api([resp({ results: [T({}), T({})] })])); assert.strictEqual(r.lancamentos.length, 2, 'sem id, dois iguais são dois'); r = await ler(api([resp({ results: [] })])); assert.deepStrictEqual([r.ok, r.lancamentos, r.resumo], [true, [], []]);
  /* 4) resposta pela metade não vira total */
  const cheia = () => resp({ results: Array.from({ length: 50 }, (_, i) => T({ id: 'x' + i })) });
  for (const [p, re] of [[() => { throw new Error('caiu segredo'); }, /não respondeu \(página 2\)$/], [resp({}, 500), /HTTP 500 \(página 2\)$/], [resp({}, 429), /HTTP 429/], [resp({}, 403), /não tem permissão/], [resp({}, 401), /não tem permissão/], [resp(new Error('x')), /não dá pra ler/], [resp({ erro: 1 }), /sem a lista/], [resp(null), /sem a lista/], [resp({ results: [null] }), /lançamento que não dá pra ler/], [resp({ results: [{ transactions: [T({}), null] }] }), /lançamento que não dá pra ler/], [resp({ results: [{ transactions: 'x' }] }), /lançamento que não dá pra ler/]]) { r = await ler(api([cheia(), p])); assert.ok(r.ok === false && re.test(r.erro) && !('lancamentos' in r), r.erro); }
  let n = 0; r = await M.ler({ empresa: 'amb', de: '2026-11-01', ate: '2026-11-02', token: async () => 't', fetch: async () => { n++; return resp({ results: Array.from({ length: 50 }, () => T({})) }); } }); assert.ok(/passou de 2000/.test(r.erro) && n === 40);
  a = api([]); a.token = async () => { throw new Error('falha ao renovar: refresh segredo'); }; r = await ler(a); assert.deepStrictEqual([r, a.idas.length], [{ ok: false, erro: 'o acesso ao Magalu desta empresa não está disponível' }, 0]);
  for (const [de, ate, re] of [['2026-11-01', '2026-11-16', /até 15 dias/], ['2026-11-02', '2026-11-01', /vem antes/]]) { a = api([]); r = await ler(a, { de, ate }); assert.ok(re.test(r.erro) && a.idas.length === 0, r.erro); }
  /* 5) pelo conector: a empresa dele, as páginas, e sem `lancamentos` nada vai ao Magalu */
  const cofre = { pedidos: () => [], coletaDe: () => null, registros: () => [] }, pede = (args, x) => V.consultar({ id: 'ambtotal', cofreId: 'amb', args, cofre, api: x });
  const muitos = () => api(Array.from({ length: 5 }, (_, p) => resp({ results: Array.from({ length: p < 4 ? 50 : 3 }, (_, i) => T({ id: p + '-' + i })) })));
  a = muitos(); r = await pede({ de: '2026-11-01', ate: '2026-11-15', lancamentos: true, pagina: 2 }, a); assert.deepStrictEqual([r.ok, r.empresa, r.total_de_lancamentos, r.lancamentos.length, r.pagina, r.total_paginas, a.idas[0][1], r.periodo.dias], [true, 'ambtotal', 203, 3, 2, 2, 'amb', 15]); assert.ok(/não o que caiu no banco/.test(r.leia));
  r = await pede({ de: '2026-11-01', ate: '2026-11-15', lancamentos: true, pagina: 3 }, muitos()); assert.ok(/não existe a página 3/.test(r.erro)); r = await pede({ de: '2026-11-01', ate: '2026-11-15', lancamentos: true }, api([resp({}, 500)])); assert.deepStrictEqual([r.ok, r.empresa], [false, 'ambtotal']);
  a = api([]); r = await pede({ lancamentos: true }, a); assert.ok(/diga `de` e `ate`/.test(r.erro)); r = await pede({ de: '2026-11-01', ate: '2026-11-02', lancamentos: 'sim' }, a); assert.ok(/true ou false/.test(r.erro)); for (const x of [1, 'True', 'verdade']) assert.ok(/true ou false/.test((await pede({ de: '2026-11-01', ate: '2026-11-02', lancamentos: x }, a)).erro), String(x));
  { const q = { de: '2026-11-01', ate: '2026-11-15' }, x = await pede(Object.assign({ lancamentos: 'true' }, q), muitos()); assert.deepStrictEqual(x, await pede(Object.assign({ lancamentos: true }, q), muitos()), 'o "true" escrito vale igual'); assert.strictEqual(x.total_de_lancamentos, 203); }
  a = api([]); for (const x of [{}, { de: '2026-11-01', ate: '2026-11-15', lancamentos: false }, { de: '2026-11-01', ate: '2026-11-15', lancamentos: 'false' }]) assert.ok((await pede(x, a)).ok); assert.strictEqual(a.idas.length, 0);
  /* sem `api`: o login é o do módulo do Magalu */
  { const O = require('../magalu-oauth'), antes = O.getAccessToken, pediu = []; O.getAccessToken = async (e) => { pediu.push(e); throw new Error('não conectada'); }; try { r = await pede({ de: '2026-11-01', ate: '2026-11-15', lancamentos: true }); } finally { O.getAccessToken = antes; } assert.deepStrictEqual([pediu, r.ok], [['amb'], false]); }
  console.log('ok — os lançamentos do Magalu: a janela de Brasília até 15 dias, todas as páginas ou nenhuma, falta não é zero, nada do comprador; e o conector só vai ao Magalu quando pedem');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
