'use strict';
/* 30/12/2026 — O MERCADO LIVRE CAIU POR UM INSTANTE (lib/ml-insiste). Na madrugada, um 502 parou a leitura do atacado recomendado, e as propostas de atacado da AMBTotal sumiram o dia inteiro.
   A · quando insiste e quando não · B · a leitura do dia inteira passa por um 502 em cada passo e sai completa */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
process.env.ML_USER_ID_AMB = '1';
const I = require('../lib/ml-insiste'), L = require('../lib/ml-anuncios-leitura');
(async () => {
  /* ═══ A ═══ */
  const roda = async (fila, o) => { const pausas = [], vistos = []; let n = 0; const f = I.insistir(Object.assign({ dorme: async (ms) => { pausas.push(ms); if (o && o.dormindo) o.dormindo(); }, fetch: async (u, op) => { vistos.push([u, op]); const x = fila[Math.min(n++, fila.length - 1)]; if (x === 'cai') throw new Error('ECONNRESET'); return { status: x }; } }, o)); let r; try { r = (await f('u', (o && o.op) || { a: 1 })).status; } catch (e) { r = e.message; } return { r, pausas, n: vistos.length, vistos, f }; };
  const so = async (fila, o) => { const x = await roda(fila, o); return [x.r, x.n, x.pausas]; };
  for (const st of [200, 204, 400, 401, 403, 404, 429]) assert.deepStrictEqual(await so([st]), [st, 1, []], 'resposta é resposta: ' + st);
  for (const st of [500, 502, 503, 504]) assert.deepStrictEqual(await so([st, 200]), [200, 2, [1500]], String(st));
  assert.deepStrictEqual(await so(['cai', 502, 200]), [200, 3, [1500, 4000]]); assert.deepStrictEqual(await so([502]), [502, 3, [1500, 4000]], 'depois devolve o que veio'); assert.deepStrictEqual(await so(['cai']), ['ECONNRESET', 3, [1500, 4000]]);
  { const x = await roda([502, 200]); assert.deepStrictEqual(x.vistos, [['u', { a: 1 }], ['u', { a: 1 }]], 'a mesma pergunta'); }
  /* o teto é da leitura inteira, não de cada chamada */
  { let n = 0; const pausas = [], f = I.insistir({ teto: 3, dorme: async (ms) => { pausas.push(ms); }, fetch: async () => { n++; return { status: 502 }; } }); for (let i = 0; i < 4; i++) await f('u'); assert.deepStrictEqual([n, pausas], [7, [1500, 4000, 1500]]); }
  /* o prazo da chamada acabou: não há outra, nem depois de esperar */
  { const a = new AbortController(); a.abort(); assert.deepStrictEqual(await so(['cai'], { op: { signal: a.signal } }), ['ECONNRESET', 1, []]); const b = new AbortController(); assert.deepStrictEqual(await so([502, 200], { op: { signal: b.signal }, dormindo: () => b.abort() }), [502, 1, [1500]]); }

  /* ═══ B ═══ cada endereço tropeça uma vez */
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'insiste-')), cala = console.error; console.error = () => {};
  try {
    const corpo = { id: 'MLB10001', title: 'Kit', category_id: 'MLB1', listing_type_id: 'gold_special', shipping: { logistic_type: 'cross_docking', free_shipping: false, tags: [] }, attributes: [{ id: 'SELLER_SKU', value_name: 'S1' }], available_quantity: 3 }, caiu = new Set(), pausas = [];
    await L.fotoDoDia({ empresa: 'ambtotal', CACHE_DIR: d, agora: Date.parse('2026-12-30T05:00:00-03:00'), garantirTokenML: async () => 'tok', dorme: async (ms) => { pausas.push(ms); }, vendas: async () => ({ ok: true, linhas: [] }), historico: async () => ({ ok: true, linhas: [] }), fetch: async (url, op) => {
      const u = new URL(url), p = u.pathname, k = op.method + p; if (/users\/me|sale_price|\/prices|recommendations|listing_prices/.test(p) && !caiu.has(k)) { caiu.add(k); return { status: 502, json: async () => { throw new Error('html'); } }; }
      const r = op.method === 'POST' ? [200, { recommendations: [{ quantity: 2, amount: 60.7, discount: { percentage: 5.01 } }] }] : p === '/users/me' ? [200, { id: 7, site_id: 'MLB', seller_reputation: { level_id: '5_green' } }] : /items\/search$/.test(p) ? [200, { results: ['MLB10001'], paging: { total: 1 } }] : p === '/items/bulk' ? [200, [{ body: corpo }]] : u.search === '?context=channel_marketplace' ? [200, { amount: 63.9, currency_id: 'BRL' }] : /\/prices$/.test(p) ? [200, {}] : /listing_prices/.test(p) ? [200, { listing_type_id: 'gold_special', sale_fee_amount: 5, sale_fee_details: {} }] : [404, {}];
      return { status: r[0], json: async () => r[1] }; } });
    const e = L.estado(d), f = e.foto; assert.deepStrictEqual([e.tentativa.erro, f.anuncios.length, f.anuncios[0].preco, f.atacado_erro || null, f.recomendado, f.recomendado_erro || null, f.recomendado_nao_lidos], [null, 1, 63.9, null, { MLB10001: [{ min: 2, preco: 60.7, pct: 5.01 }] }, null, 0]);
    assert.ok(caiu.size >= 5 && pausas.filter((x) => x === 1500).length >= caiu.size, [...caiu].join(' '));
  } finally { console.error = cala; fs.rmSync(d, { recursive: true, force: true }); }
  console.log('ok — o ML caiu por um instante: a leitura espera e pergunta de novo, com teto; o que é resposta não se repete, e a foto do dia sai inteira');
})().catch((e) => { console.error('FALHOU: ' + (e && e.stack || e)); process.exit(1); });
