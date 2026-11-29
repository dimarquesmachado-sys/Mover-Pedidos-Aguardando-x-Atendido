'use strict';
/* 29/11 — "OK" nas observações da venda no Mercado Livre (lib/checkout/ml-nota-venda), o código de produção.
   Pedido do dono: tratou a nota da venda cancelada pelo checkout → o ML mostra "OK" nas observações da venda.
   A. a venda simples: lê as notas, grava UMA; B. não repete; C. o pack (carrinho): uma nota por venda;
   D. tudo que dá errado vira { ok:false, etapa } — nunca rejeita, nunca escreve às cegas, o token não vaza;
   E. as formas da resposta do GET que a API usa. */
const assert = require('assert');
const N = require('../lib/checkout/ml-nota-venda');
let _chegouAoFim = false;
process.on('exit', (c) => { if (!_chegouAoFim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

function mundo(op) {
  op = op || {};
  const cx = { idas: [], gravadas: [], ordens: op.ordens || {}, packs: op.packs || {}, notas: op.notas || {}, post: op.post };
  cx.fetch = async (u, opt) => {
    const c = u.replace('https://api.mercadolibre.com', ''); const met = (opt && opt.method) || 'GET';
    cx.idas.push(met + ' ' + c); assert.strictEqual(opt.headers.Authorization, 'Bearer tok-secreto');
    const R = (st, d) => ({ ok: st >= 200 && st < 300, status: st, json: async () => { if (d === 'TORTO') throw new Error('html'); return d; } });
    const mn = /^\/orders\/(\d+)\/notes$/.exec(c), mo = /^\/orders\/(\d+)$/.exec(c), mp = /^\/packs\/(\d+)$/.exec(c);
    if (mn && met === 'POST') { assert.strictEqual(opt.headers['Content-Type'], 'application/json'); if (cx.post === 'ESTOURA') throw new Error('rede tok-secreto'); if (typeof cx.post === 'number') return R(cx.post, {}); cx.gravadas.push([mn[1], JSON.parse(opt.body)]); return R(201, { note: { id: 'n1' } }); }
    if (mn) { const d = cx.notas[mn[1]]; if (d === 'ESTOURA') throw new Error('rede'); if (typeof d === 'number') return R(d, {}); return R(200, d === undefined ? [{ results: [], order_id: mn[1] }] : d); }
    const d = mo ? cx.ordens[mo[1]] : (mp ? cx.packs[mp[1]] : null);
    if (d === 'ESTOURA') throw new Error('rede'); if (typeof d === 'number') return R(d, {});
    return d ? R(200, d) : R(404, {});
  };
  cx.anotar = (extra) => N.anotar(Object.assign({ garantirTokenML: async () => 'tok-secreto', fetch: cx.fetch, numeroLoja: '2000019000000001', texto: 'OK - NF 131189 cancelada' }, extra || {}));
  return cx;
}
const V1 = '2000019000000001';

(async () => {
  /* ═══ A. venda simples ═══ */
  let m = mundo({ ordens: { [V1]: { id: V1, status: 'cancelled' } } }); let r = await m.anotar();
  assert.deepStrictEqual(r, { ok: true, vendas: [V1], anotadas: 1, ja_tinha: 0 });
  assert.deepStrictEqual(m.idas, ['GET /orders/' + V1, 'GET /orders/' + V1 + '/notes', 'POST /orders/' + V1 + '/notes']);
  assert.deepStrictEqual(m.gravadas, [[V1, { note: 'OK - NF 131189 cancelada' }]]);
  /* o texto é aparado e cortado em 300 */
  m = mundo({ ordens: { [V1]: { id: V1 } } }); r = await m.anotar({ texto: '  OK \n  ' + 'x'.repeat(400) }); assert.strictEqual(r.ok, true);
  assert.deepStrictEqual([m.gravadas[0][1].note.length, m.gravadas[0][1].note.slice(0, 5)], [300, 'OK xx']);

  /* ═══ B. não repete (em qualquer forma da resposta) ═══ */
  for (const forma of [[{ results: [{ id: 1, note: 'outra' }, { id: 2, note: ' OK - NF 131189  cancelada ' }], order_id: V1 }], { results: [{ note: 'OK - NF 131189 cancelada' }] }, [{ note: 'OK - NF 131189 cancelada' }]]) {
    m = mundo({ ordens: { [V1]: { id: V1 } }, notas: { [V1]: forma } }); r = await m.anotar();
    assert.deepStrictEqual([r, m.gravadas.length], [{ ok: true, vendas: [V1], anotadas: 0, ja_tinha: 1 }, 0], JSON.stringify(forma).slice(0, 60)); }
  /* nota parecida não é a mesma: grava */
  for (const forma of [[{ results: [{ note: 'OK' }] }], [{ results: [{ note: 'OK - NF 131189 cancelada!' }] }], [{ results: [{ note: null }, {}, 'x', 7] }], {}, [], null, 'TORTO']) {
    m = mundo({ ordens: { [V1]: { id: V1 } }, notas: { [V1]: forma } }); r = await m.anotar(); assert.deepStrictEqual([r.ok, r.anotadas, m.gravadas.length], [true, 1, 1], String(JSON.stringify(forma))); }

  /* ═══ C. pack ═══ */
  const A = '2000019000000011', B = '2000019000000012';
  m = mundo({ packs: { [V1]: { orders: [{ id: Number(A) }, { id: B }, { id: 'lixo' }, null] } }, notas: { [B]: [{ results: [{ note: 'OK - NF 131189 cancelada' }] }] } }); r = await m.anotar();
  assert.deepStrictEqual(r, { ok: true, vendas: [A, B], anotadas: 1, ja_tinha: 1 });
  assert.deepStrictEqual(m.idas, ['GET /orders/' + V1, 'GET /packs/' + V1, 'GET /orders/' + A + '/notes', 'POST /orders/' + A + '/notes', 'GET /orders/' + B + '/notes']);
  /* pack vazio, que não existe, torto ou gigante */
  for (const pk of [undefined, { orders: [] }, { orders: 'x' }, 500, 'ESTOURA', { orders: Array.from({ length: 11 }, (_, i) => ({ id: String(2000019000000100 + i) })) }]) {
    m = mundo({ packs: pk === undefined ? {} : { [V1]: pk } }); r = await m.anotar(); assert.deepStrictEqual([r.ok, r.etapa, m.gravadas.length], [false, 'pack', 0], String(JSON.stringify(pk)).slice(0, 50)); }

  /* ═══ D. o que dá errado ═══ */
  assert.deepStrictEqual((await N.anotar()).etapa, 'sem_peca'); assert.deepStrictEqual((await N.anotar({ garantirTokenML: 'x' })).etapa, 'sem_peca');
  for (const n of [null, '', 'ML601', '12345', '2000019000000001 ; x', '2000019000000001/notes', 'x'.repeat(30)]) { m = mundo(); r = await m.anotar({ numeroLoja: n }); assert.deepStrictEqual([r.etapa, m.idas.length], ['sem_numero', 0], String(n)); }
  for (const t of [null, '', '   \n ']) { m = mundo(); r = await m.anotar({ texto: t }); assert.deepStrictEqual([r.etapa, m.idas.length], ['sem_texto', 0]); }
  for (const tk of [async () => null, async () => '', async () => { throw new Error('x'); }]) { m = mundo(); r = await m.anotar({ garantirTokenML: tk }); assert.deepStrictEqual([r.etapa, m.idas.length], ['sem_token', 0]); }
  /* a venda não responde (que não seja 404): não tenta pack, não grava */
  for (const st of [500, 429, 401, 'ESTOURA']) { m = mundo({ ordens: { [V1]: st } }); r = await m.anotar(); assert.deepStrictEqual([r.ok, r.etapa, m.idas.length], [false, 'venda', 1], String(st)); }
  /* não conseguiu LER as notas: não escreve às cegas */
  for (const st of [500, 403, 'ESTOURA']) { m = mundo({ ordens: { [V1]: { id: V1 } }, notas: { [V1]: st } }); r = await m.anotar(); assert.deepStrictEqual([r.ok, r.etapa, m.gravadas.length, m.idas.length], [false, 'nota_' + (st === 'ESTOURA' ? 0 : st), 0, 2], String(st)); }
  /* o POST falha: diz, com o que já tinha feito */
  for (const st of [400, 403, 500, 'ESTOURA']) { m = mundo({ ordens: { [V1]: { id: V1 } }, post: st }); r = await m.anotar(); assert.deepStrictEqual([r.ok, r.etapa, r.anotadas], [false, 'nota_' + (st === 'ESTOURA' ? 0 : st), 0], String(st)); assert.ok(!/tok-secreto/.test(JSON.stringify(r))); }
  /* fetch que estoura de um jeito inesperado: ainda assim não rejeita */
  r = await N.anotar({ garantirTokenML: async () => 't', numeroLoja: V1, texto: 'OK', fetch: () => { throw new Error('síncrono'); } }); assert.deepStrictEqual([r.ok, r.etapa], [false, 'venda']);

  /* ═══ E. notasDe ═══ */
  assert.deepStrictEqual(N.notasDe([{ results: [{ note: 'a' }, { note: 'b' }] }, { note: 'c' }]), ['a', 'b', 'c']);
  assert.deepStrictEqual([N.notasDe(null), N.notasDe('x'), N.notasDe({ results: { note: 'z' } }), N.notasDe([[[[[{ note: 'fundo demais' }]]]]])], [[], [], ['z'], []]);

  _chegouAoFim = true;
  console.log('ok — "OK" nas observações da venda no Mercado Livre: grava uma nota por venda (pack = todas as vendas), não repete, não escreve sem conseguir ler, nunca rejeita, o token não vaza');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
