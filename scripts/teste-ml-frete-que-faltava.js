'use strict';
/* A VENDA DO MERCADO LIVRE QUE FICOU SEM FRETE (27/12/2026 — lib/checkout/ml-frete-que-faltava), com o código de produção e um banco e um Mercado Livre de mentira.
   A: o que cada venda responde · B: o carrinho divide um envio · C: guardar antes, falhar, parar, rodar de novo · D: o motor lê o livro ao refazer o dia, nas três ·
   E: a rodada sozinha depois do deploy e a madrugada das três */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'); process.env.GIRABKP_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gir-')); process.env.TIKTOK_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-'));
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '{}' }) };
const A = require('../lib/checkout/ml-frete-que-faltava');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mlfrete-')); dirs.push(d); return d; };
const V = (n) => '20000200000' + String(n).padStart(5, '0'), P = (n) => '20000900000' + String(n).padStart(5, '0');
let id = 0; const linha = (n, o) => Object.assign({ id: ++id, empresa: 'good', canal: 'ml', numero_pedido: '8' + n, numero_loja: V(n), data_venda: '2026-01-12', sku: 'S', quantidade: 1, valor_produto: 60, valor_nota: 60, custo: 10, comissao: 14, frete_vendedor: null, imposto: 6, margem: null, comissao_fonte: 'real', frete_fonte: 'ausente' }, o);
/* o banco: entende os filtros que a peça usa */
function banco(linhas) {
  const b = { linhas, idas: [], quebra: null };
  b.supaReq = async (emp, met, q, corpo) => {
    b.idas.push(met + ' ' + q); const p = new URL('http://h/' + q).searchParams; if (b.quebra) { const e = b.quebra(met, q); if (e) return e; } assert.strictEqual(p.get('empresa'), 'eq.' + emp); assert.strictEqual(p.get('canal'), 'eq.ml');
    let l = b.linhas.filter((x) => x.empresa === emp && x.canal === 'ml'); for (const d of p.getAll('data_venda')) l = l.filter((x) => (d.startsWith('gte.') ? x.data_venda >= d.slice(4) : x.data_venda <= d.slice(4)));
    if (p.get('or')) { assert.strictEqual(p.get('or'), '(frete_fonte.is.null,frete_fonte.eq.ausente)'); l = l.filter((x) => x.frete_fonte == null || x.frete_fonte === 'ausente'); }
    if (p.get('numero_loja')) { const s = p.get('numero_loja').slice(4, -1).split(','); l = l.filter((x) => s.includes(x.numero_loja)); } if (p.get('id')) l = l.filter((x) => 'eq.' + x.id === p.get('id'));
    if (met === 'PATCH') { assert.ok(p.get('id')); l.forEach((x) => Object.assign(x, corpo)); return { ok: true, status: 200, body: JSON.stringify(l) }; }
    const of = Number(p.get('offset')); return { ok: true, status: 200, body: JSON.stringify(l.sort((a, c) => a.id - c.id).slice(of, of + Number(p.get('limite') || p.get('limit'))).map((x) => Object.assign({}, x))) }; };
  return b;
}
/* o Mercado Livre: rota → corpo (ou número = o status) */
function ml(rotas) {
  const m = { rotas, idas: [] };
  m.fetch = async (url, op) => { assert.strictEqual(op.method, 'GET'); assert.strictEqual(op.headers.Authorization, 'Bearer tk'); const r = url.replace('https://api.mercadolibre.com', ''); m.idas.push(r); const c = typeof m.rotas === 'function' ? m.rotas(r) : m.rotas[r];
    if (c === 'cai') throw new Error('rede'); if (c && typeof c === 'object' && 'parcial' in c) return { status: 206, headers: { get: (n) => (n === 'x-content-missing' && c.diz) || null }, json: async () => JSON.parse(c.parcial === null ? '' : JSON.stringify(c.parcial)) }; if (typeof c === 'number') return { status: c, json: async () => ({ message: 'x' }) }; return c === undefined ? { status: 404, json: async () => ({ message: 'nada' }) } : { status: 200, json: async () => JSON.parse(JSON.stringify(c)) }; };
  return m;
}
const ordem = (n, envio, o) => ({ ['/orders/' + V(n)]: Object.assign({ id: Number(V(n)), status: 'paid', pack_id: null, seller: { id: 77 }, shipping: envio == null ? { id: null } : { id: envio } }, o) });
const envio = (e, tipo, custo, o) => Object.assign({ ['/shipments/' + e]: { id: e, logistic: { mode: 'me2', type: tipo } } }, custo === undefined ? {} : { ['/shipments/' + e + '/costs']: { gross_amount: 40, receiver: { cost: 19.9 }, senders: [Object.assign({ user_id: 77, cost: custo }, o)] } });
function monta(linhas, rotas, o) {
  const x = Object.assign({ dir: pasta(), cfg: {}, hoje: '2026-12-27T10:00', empresa: 'good', fatura: null }, o), b = banco(linhas), m = ml(rotas);
  if (x.fatura) fs.writeFileSync(path.join(x.dir, '_ml_billing.json'), JSON.stringify({ tarifas: Object.fromEntries(x.fatura.map(([v, valor, rc, pk], i) => ['t' + i, { d: '2026-01-12', v: valor, c: 'frete', t: 'Tarifa de envio', o: v, p: pk || null, rc: rc == null ? undefined : rc, s: 'e' + i }])) }, null, 2));
  const relogio = { t: Date.parse(x.hoje + ':00-03:00') };
  const p = A.criar(Object.assign({ empresa: x.empresa, CACHE_DIR: x.dir, supaReq: b.supaReq, readJson: () => x.cfg, garantirTokenML: async () => 'tk', fetch: m.fetch, pausaMs: 0, agora: () => relogio.t }, x.extra));
  return { p, b, m, dir: x.dir, relogio, de: (n) => b.linhas.filter((l) => l.numero_loja === V(n)), livro: () => A.doLivro(x.dir, '2026-01-01', '2026-12-31') };
}
const ANO = { de: '2026-01-01', ate: '2026-12-27' }, patches = (b) => b.idas.filter((q) => /^PATCH/.test(q)).length, f3 = (l) => [l.frete_vendedor, l.frete_fonte, l.margem];

(async () => {
  /* ═══ A — uma venda de cada ═══ */
  { const rotas = Object.assign({},
      ordem(4, 904), envio(904, 'fulfillment', 20.75), ordem(5, 905), envio(905, 'cross_docking', 0), ordem(6, 906), envio(906, 'cross_docking', 0), ordem(7, 907), envio(907, 'xd_drop_off', 0), ordem(8, 908), envio(908, 'self_service'),
      ordem(9, 909, { status: 'cancelled' }), ordem(10, null), ordem(11, 911), { '/shipments/911': { mode: 'me1', logistic_type: 'default' } }, ordem(12, 912), envio(912, 'drop_off', null), ordem(13, 913), envio(913, 'drop_off'),
      { ['/packs/' + V(15)]: { orders: [{ id: Number(V(151)) }, { id: Number(V(152)) }] } }, ordem(151, 915, { pack_id: Number(V(15)) }), ordem(152, 915, { pack_id: Number(V(15)), status: 'cancelled' }), envio(915, 'cross_docking', 18.9),
      ordem(16, 916), { '/shipments/916': { mode: 'me2', logistic_type: 'cross_docking' }, '/shipments/916/costs': { senders: [{ user_id: 5, cost: 99 }, { user_id: 77, cost: 8.45 }] } }, ordem(17, 917), { '/shipments/917': { id: 917 } });
    const t = monta([
      linha(1), linha(2), linha(3), linha(3, { numero_pedido: '99', frete_vendedor: 21, frete_fonte: 'real', margem: 9 }), linha(4), linha(5), linha(6, { data_venda: '2026-12-20' }), linha(7, { data_venda: '2026-08-20' }),
      linha(8, { valor_produto: 90 }), linha(8, { valor_produto: 30, custo: null }), linha(9), linha(10), linha(11), linha(12), linha(13), linha(14), linha(15), linha(16), linha(17),
      linha(20, { frete_fonte: null, frete_vendedor: 7, margem: 23 }), linha(21, { frete_fonte: 'real', frete_vendedor: 0, margem: 30 }), linha(22, { canal: 'shopee' }), linha(23, { empresa: 'amb' }), linha(24, { data_venda: '2025-12-31' }), linha(25, { numero_loja: null })],
    rotas, { fatura: [[V(1), 22.4], [V(2), 19.9, 19.9]] });
    const r = await t.p.acertar(ANO);
    assert.deepStrictEqual(f3(t.de(1)[0]), [22.4, 'real', 7.6], 'a fatura do ML manda'); assert.deepStrictEqual(f3(t.de(2)[0]), [0, 'real', 30], 'a fatura cobrou e o comprador pagou inteiro: zero de verdade');
    assert.deepStrictEqual(t.de(3).map(f3), [[0, 'real', 30], [21, 'real', 9]], 'o envio é um só: a outra linha da venda já leva');
    assert.deepStrictEqual(f3(t.de(4)[0]), [20.75, 'real', 9.25], 'o "por sua conta" da tela do ML'); assert.deepStrictEqual(f3(t.de(5)[0]), [0, 'real', 30], 'janeiro, abaixo de R$ 79: quem pagou foi o comprador');
    assert.deepStrictEqual(f3(t.de(6)[0]), [null, 'ausente', null], 'zero em venda recente: a fatura ainda não chegou'); assert.deepStrictEqual(f3(t.de(7)[0]), [0, 'real', 30], 'antiga, sem linha na fatura e zero no ML: as duas concordam');
    assert.deepStrictEqual(t.de(8).map(f3), [[9, 'estimado', 51], [3, 'estimado', null]], 'o Flex leva o motoboy, repartido; sem custo não há margem');
    for (const n of [9, 10, 11, 12, 13, 14, 17]) assert.deepStrictEqual(f3(t.de(n)[0]), [null, 'ausente', null], 'não se adivinha: ' + n);
    assert.deepStrictEqual(f3(t.de(15)[0]), [18.9, 'real', 11.1], 'o número é o do carrinho; a cancelada dele não conta'); assert.deepStrictEqual(f3(t.de(16)[0]), [8.45, 'real', 21.55], 'o custo é o desta loja, não o do outro remetente');
    assert.deepStrictEqual([20, 21].map((n) => f3(t.de(n)[0])), [[7, null, 23], [0, 'real', 30]]); assert.deepStrictEqual([22, 23, 24].map((n) => t.de(n)[0].frete_fonte), ['ausente', 'ausente', 'ausente']);
    assert.deepStrictEqual(r.motivos, { cancelada: 1, sem_envio: 1, transportadora: 1, sem_valor: 3, nao_achou: 1, esperando_a_fatura: 1 });
    assert.deepStrictEqual([r.vendas, r.da_fatura, r.com_frete, r.sem_cobranca, r.flex, r.voltaram_pra_conta, r.mudadas, r.sumiram, r.falhas, r.restam], [17, 2, 4, 4, 1, 9, 10, 0, 0, 0]); assert.strictEqual(r.lucro, 220.5);
    assert.ok(!t.m.idas.some((x) => x.includes(V(1)) || x.includes(V(2)) || x.includes(V(3))), 'quem já se sabe não é perguntado'); assert.ok(!t.m.idas.includes('/shipments/908/costs'), 'no Flex não se pergunta o custo');
    const antes = fs.readFileSync(path.join(t.dir, '_ml-frete-antes.jsonl'), 'utf8').trim().split('\n').map(JSON.parse); assert.strictEqual(antes.length, 10); assert.ok(antes.every((x) => x.empresa === 'good' && x.antes.frete_fonte === 'ausente' && x.depois.frete_fonte !== 'ausente'));
    const lv = t.livro(); assert.deepStrictEqual([lv.get(V(4)).frete, lv.get(V(8)).flex, lv.get(V(9)).motivo, lv.has(V(1))], [20.75, true, 'cancelada', false]); assert.ok(!/comprador|buyer|nome/i.test(JSON.stringify([...lv])), 'sem dado de comprador');

    /* de novo no mesmo dia: nada é regravado nem perguntado; os motivos seguem contados */
    const n = t.m.idas.length, pt = patches(t.b), r2 = await t.p.acertar(ANO); assert.deepStrictEqual([t.m.idas.length, patches(t.b), r2.perguntadas, r2.esperam], [n, pt, 0, 8]); assert.strictEqual(r2.motivos.cancelada, 1);
    /* o dia foi refeito pelo motor de antes: a linha volta sem frete e o livro responde, sem o ML */
    Object.assign(t.de(4)[0], { frete_vendedor: null, frete_fonte: 'ausente', margem: null }); const r3 = await t.p.acertar(ANO); assert.deepStrictEqual([f3(t.de(4)[0]), r3.do_livro, t.m.idas.length], [[20.75, 'real', 9.25], 1, n]);
    /* 8 dias depois: a recente é perguntada outra vez; a antiga, só depois de 30 */
    t.relogio.t += 8 * 86400000; await t.p.acertar({ de: ANO.de, ate: '2027-01-05' }); assert.deepStrictEqual(t.m.idas.slice(n).filter((x) => /^\/orders/.test(x)), ['/orders/' + V(6)]);
    t.relogio.t += 24 * 86400000; const m2 = t.m.idas.length; await t.p.acertar({ de: ANO.de, ate: '2027-01-28' }); assert.ok(t.m.idas.slice(m2).includes('/orders/' + V(9)) && t.m.idas.slice(m2).includes('/orders/' + V(14))); }
  /* a data de corte do zero: 01/03 é zero de verdade mesmo recente; 02/03 espera a fatura */
  { const t = monta([linha(1, { data_venda: '2026-03-01' }), linha(2, { data_venda: '2026-03-02' })], Object.assign({}, ordem(1, 1), envio(1, 'cross_docking', 0), ordem(2, 2), envio(2, 'cross_docking', 0)), { hoje: '2026-03-20T10:00' });
    await t.p.acertar({ de: '2026-01-01', ate: '2026-03-20' }); assert.deepStrictEqual([f3(t.de(1)[0]), f3(t.de(2)[0])], [[0, 'real', 30], [null, 'ausente', null]]); }
  /* o motoboy da ⚙️; negativo não vira crédito */
  { const R = Object.assign({}, ordem(1, 1), envio(1, 'self_service')); let t = monta([linha(1)], R, { cfg: { flex: { ml: 15 } } }); await t.p.acertar(ANO); assert.deepStrictEqual(f3(t.de(1)[0]), [15, 'estimado', 15]);
    t = monta([linha(1)], R, { cfg: { flex: { ml: -3 } } }); await t.p.acertar(ANO); assert.deepStrictEqual(f3(t.de(1)[0]), [null, 'ausente', null]); }

  /* ═══ B — o carrinho ═══ */
  { const R = (custo) => Object.assign({ ['/packs/' + P(1)]: { orders: [{ id: Number(V(1)) }, { id: Number(V(2)) }, { id: Number(V(3)) }] } }, ordem(1, 50, { pack_id: Number(P(1)) }), ordem(2, 50, { pack_id: Number(P(1)) }), envio(50, 'cross_docking', custo), ordem(3, 51, { pack_id: Number(P(1)) }), envio(51, 'cross_docking', 20));
    let t = monta([linha(1, { valor_produto: 100 }), linha(2, { valor_produto: 30 }), linha(2, { valor_produto: 20 })], R(30.01)); let r = await t.p.acertar(ANO);
    assert.deepStrictEqual([t.de(1)[0].frete_vendedor, ...t.de(2).map((l) => l.frete_vendedor)], [20.01, 6, 4], 'um envio, repartido entre as vendas do carrinho pelo valor'); assert.strictEqual(t.m.idas.filter((x) => x === '/shipments/50/costs').length, 1, 'perguntado uma vez'); assert.strictEqual(r.perguntadas, 1);
    t = monta([linha(1), linha(2, { frete_vendedor: 30, frete_fonte: 'real', margem: 0 })], R(30)); await t.p.acertar(ANO); assert.deepStrictEqual(f3(t.de(1)[0]), [0, 'real', 30], 'a irmã já leva o envio');
    t = monta([linha(1), linha(2)], R(30), { fatura: [[V(2), 30, null, P(1)]] }); await t.p.acertar(ANO); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor], [0, 30], 'a fatura pôs o envio na irmã');
    t = monta([linha(1), linha(2, { frete_vendedor: 0, frete_fonte: 'real', margem: 30 })], R(30)); await t.p.acertar(ANO); assert.deepStrictEqual(t.de(1)[0].frete_vendedor, 30, 'a irmã em zero de verdade não divide');
    t = monta([linha(1)], R(30)); await t.p.acertar(ANO); assert.strictEqual(t.de(1)[0].frete_vendedor, 30, 'sozinha no histórico, leva o envio inteiro');
    /* o carrinho que sai em DOIS envios: cada venda paga o dela (Codex #2168); e o frete da de outro envio não quita este */
    t = monta([linha(1), linha(2), linha(3)], R(30)); await t.p.acertar(ANO); assert.deepStrictEqual([1, 2, 3].map((n) => t.de(n)[0].frete_vendedor), [15, 15, 20]);
    t = monta([linha(1), linha(3, { frete_vendedor: 20, frete_fonte: 'real', margem: 10 })], R(30)); await t.p.acertar(ANO); assert.strictEqual(t.de(1)[0].frete_vendedor, 30);
    { const X = R(30); X['/orders/' + V(2)].status = 'cancelled'; t = monta([linha(1), linha(2)], X); await t.p.acertar(ANO); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor], [30, null], 'a irmã cancelada não divide'); }
    { const X = R(30); delete X['/orders/' + V(2)]; t = monta([linha(1)], X); r = await t.p.acertar(ANO); assert.deepStrictEqual([r.motivos, t.de(1)[0].frete_vendedor], [{ nao_achou: 1 }, null], 'sem saber da irmã, não se reparte'); }
    /* a venda que veio direto do ML: o número dela está em `ML-<venda>`; na loja vai o do carrinho */
    const D = (n, o) => linha(n, Object.assign({ numero_pedido: 'ML-' + V(n), numero_loja: P(1) }, o)), doMl = (n) => t.b.linhas.find((l) => l.numero_pedido === 'ML-' + V(n)).frete_vendedor;
    t = monta([D(1), D(2), D(3)], R(30)); await t.p.acertar(ANO); assert.deepStrictEqual([doMl(1), doMl(2), doMl(3), t.livro().get(V(1)).frete, t.livro().has(P(1))], [15, 15, 20, 15, false]);
    t = monta([D(1), linha(2, { frete_vendedor: 30, frete_fonte: 'real', margem: 0 })], R(30)); await t.p.acertar(ANO); assert.strictEqual(doMl(1), 0, 'a irmã que o Bling já tem leva o envio');
    t = monta([linha(1), D(2, { frete_vendedor: 30, frete_fonte: 'real', margem: 0 })], R(30)); await t.p.acertar(ANO); assert.strictEqual(t.de(1)[0].frete_vendedor, 0, 'e a que veio direto, também');
    t = monta([linha(1), linha(77, { numero_loja: P(1), frete_vendedor: 50, frete_fonte: 'real', margem: 0 })], R(30)); await t.p.acertar(ANO); assert.strictEqual(t.de(1)[0].frete_vendedor, 0, 'o pedido do Bling com o carrinho inteiro já leva');
    t = monta([linha(77, { numero_loja: P(1) }), linha(2, { frete_vendedor: 30, frete_fonte: 'real', margem: 0 })], R(30)); await t.p.acertar(ANO); assert.strictEqual(t.b.linhas[0].frete_vendedor, 20, 'e o contrário: só o envio que ninguém leva');
    t = monta([linha(77, { numero_loja: P(1) })], R(30)); await t.p.acertar(ANO); assert.strictEqual(t.b.linhas[0].frete_vendedor, 50, 'o carrinho inteiro num pedido só: os dois envios');
    /* no Flex é UMA entrega: um motoboy, dividido — e o acerto do Flex, que roda em seguida, não põe um inteiro em cada venda (Codex #2168) */
    const FA = require('../lib/checkout/flex-historico-acerto'), acertoFlex = (x) => FA.criar({ empresa: 'good', CACHE_DIR: x.dir, readJson: () => ({}), pausa: 0, agora: () => x.relogio.t, supaReq: (e, m, q, c) => (/or=\(frete_fonte.is.null,frete_fonte.in/.test(q)
      ? Promise.resolve({ ok: true, status: 200, body: JSON.stringify(x.b.linhas.filter((l) => l.frete_fonte !== 'real')) }) : x.b.supaReq(e, m, q, c)) }).acertar({ de: '2026-01-01', ate: '2026-12-27', gravar: true });
    const FL = Object.assign(R(0), envio(50, 'self_service'));
    t = monta([linha(1, { valor_produto: 100 }), linha(2, { valor_produto: 40 }), linha(2, { valor_produto: 10 })], FL); r = await t.p.acertar(ANO); const fr = () => [t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor, t.de(2)[1].frete_vendedor]; assert.deepStrictEqual([fr(), r.flex, r.perguntadas], [[6, 4.8, 1.2], 2, 1]);
    await acertoFlex(t); assert.deepStrictEqual([fr(), t.de(1)[0].frete_fonte], [[6, 4.8, 1.2], 'estimado']); assert.deepStrictEqual([t.livro().get(V(1)).motoboy, t.livro().get(V(2)).flex], [6, true]);
    t = monta([linha(1), linha(2, { frete_vendedor: 12, frete_fonte: 'estimado', margem: 18 })], FL); await t.p.acertar(ANO); assert.deepStrictEqual(f3(t.de(1)[0]), [0, 'estimado', 30], 'a irmã já leva o motoboy'); await acertoFlex(t); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor], [0, 12]);
    { const LF = require('../lib/checkout/flex-repasse-livro'); t = monta([linha(1), linha(2, { frete_vendedor: 0, frete_fonte: 'real', margem: 30 })], FL); LF.anotar(t.dir, [{ venda: V(2), dia: '2026-01-12', motoboy: 12, repasse: 12, estorno: 0, frete: 0, estado: 'final' }]); await t.p.acertar(ANO); assert.deepStrictEqual(f3(t.de(1)[0]), [0, 'estimado', 30], 'o repasse cobriu o motoboy da irmã: a entrega já está paga lá (Codex #2168)');
      t = monta([linha(1), linha(2, { frete_vendedor: 0, frete_fonte: 'real', margem: 30 })], FL); await t.p.acertar(ANO); assert.strictEqual(t.de(1)[0].frete_vendedor, 12, 'zero sem motoboy no livro não é entrega paga'); }
    t = monta([linha(1), linha(2)], FL); A.anotar(t.dir, new Map([[V(2), { dia: '2026-01-12', flex: true, de: 'envio', em: '2026-12-01', n: 1 }]])); await t.p.acertar(ANO); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor], [0, 12], 'a que já respondeu pelo Flex segue com o motoboy');
    /* a direta do ML: as vendas do carrinho têm o mesmo número da loja, e cada uma a parte dela — 6 + 6 e a do outro envio 12 */
    t = monta([linha(1), linha(2), linha(3)].map((l, i) => Object.assign(l, { numero_pedido: 'ML-' + V(i + 1), numero_loja: P(1) })), Object.assign({}, FL, envio(51, 'self_service'))); const dir = () => t.b.linhas.map((l) => [l.frete_vendedor, l.frete_fonte]); await t.p.acertar(ANO); await acertoFlex(t); assert.deepStrictEqual(dir(), [[6, 'estimado'], [6, 'estimado'], [12, 'estimado']]);
    /* o repasse confirmado é o de cada venda, não o do carrinho em cada uma (Codex #2168): 12 − 8 = 4 no carrinho */
    { const EX = require('../lib/checkout/chat-extrato-mp'), lanc = EX.lancamentos, L1 = (venda, credito) => ({ venda, pacote: P(1), descricao: 'shipping', credito, debito: 0, envio: 0, dia: '2026-01-20' });
      EX.lancamentos = async (o, p) => ({ linhas: [L1(V(1), 500), L1(V(2), 300)].filter((x) => x.dia >= p.de && x.dia <= p.ate), falharam: [], semTempo: 0, naoLidos: 0, semDia: 0, sem: [], parciais: [], usados: [{ ate: '2026-12-26' }] }); process.env.MP_ACCESS_TOKEN_GOOD = 't';
      try { t = monta([linha(1), linha(2)].map((l, i) => Object.assign(l, { numero_pedido: 'ML-' + V(i + 1), numero_loja: P(1) })), FL); await t.p.acertar(ANO); await acertoFlex(t); assert.deepStrictEqual(t.b.linhas.map((l) => [l.frete_vendedor, l.frete_fonte]), [[1, 'real'], [3, 'real']]);
        /* o dia é refeito (a rodada do Bling não conhece a direta) e o extrato não abre: o repasse confirmado de cada uma segue valendo */
        const LF = require('../lib/checkout/flex-repasse-livro'); LF.guardar(t.dir, '2026-01-10', '2026-01-14', [], { completo: true }); for (const l of t.b.linhas) Object.assign(l, { frete_vendedor: 6, frete_fonte: 'estimado', margem: 24 });
        EX.lancamentos = async () => ({ erro: 'fora do ar' }); await acertoFlex(t); assert.deepStrictEqual(t.b.linhas.map((l) => [l.frete_vendedor, l.frete_fonte]), [[1, 'real'], [3, 'real']]);
        assert.deepStrictEqual(Object.entries(LF.lerMes(t.dir, '2026-01').vendas).map(([k, x]) => [k, x.loja, x.repasse]), [[V(1), P(1), 5], [V(2), P(1), 3]]);
        /* a que ainda não é definitiva é relida pelo número do carrinho, mesmo já "real" */
        EX.lancamentos = async (o, p) => ({ linhas: [L1(V(1), 700), L1(V(2), 300)].filter((x) => x.dia >= p.de && x.dia <= p.ate), falharam: [], semTempo: 0, naoLidos: 0, semDia: 0, sem: [], parciais: [], usados: [{ ate: '2026-12-26' }] });
        { const f = path.join(t.dir, '_flex_repasse', '2026-01.json'), j = JSON.parse(fs.readFileSync(f, 'utf8')); for (const x of Object.values(j.vendas)) x.a_gravar = true; fs.writeFileSync(f, JSON.stringify(j)); } await acertoFlex(t); assert.deepStrictEqual(t.b.linhas.map((l) => l.frete_vendedor), [-1, 3]); } finally { EX.lancamentos = lanc; delete process.env.MP_ACCESS_TOKEN_GOOD; } }
    /* o pedido do Bling com o carrinho inteiro em DUAS entregas: dois motoboys */
    t = monta([linha(77, { numero_loja: P(1) })], Object.assign({}, FL, envio(51, 'self_service'))); await t.p.acertar(ANO); await acertoFlex(t); assert.deepStrictEqual(dir(), [[24, 'estimado']]); assert.strictEqual(t.livro().get(P(1)).motoboy, 24);
    /* o repasse já confirmado no livro do Flex não se perde */
    t = monta([linha(1), linha(2)], FL); const LF = require('../lib/checkout/flex-repasse-livro'), conf = { dia: '2026-01-12', motoboy: 6, repasse: 4, estorno: 1, frete: 3, estado: 'final' }; LF.anotar(t.dir, [Object.assign({ venda: V(1) }, conf)]); await t.p.acertar(ANO); assert.deepStrictEqual(LF.lerMes(t.dir, '2026-01').vendas[V(1)], conf);
    t = monta([linha(1), linha(2)], FL, { cfg: { flex: { ml: -3 } } }); await t.p.acertar(ANO); assert.deepStrictEqual([t.de(1)[0].frete_fonte, t.livro().size], ['ausente', 0]);
    /* o pedido com o carrinho inteiro, em dois envios (30 e 20), e uma das vendas já leva o dela: só o outro é dele (Codex #2168) — e nas duas ordens de quem pergunta primeiro */
    t = monta([linha(77, { numero_loja: P(1) }), linha(1, { frete_vendedor: 30, frete_fonte: 'real', margem: 0 })], R(30)); await t.p.acertar(ANO); assert.strictEqual(t.b.linhas[0].frete_vendedor, 20);
    for (const datas of [['2026-01-13', '2026-01-12'], ['2026-01-12', '2026-01-13']]) { t = monta([linha(77, { numero_loja: P(1), data_venda: datas[0] }), linha(1, { data_venda: datas[1] })], R(30)); await t.p.acertar(ANO); assert.deepStrictEqual(t.b.linhas.map((l) => l.frete_vendedor), datas[0] > datas[1] ? [35, 15] : [20, 30]); }
    /* a irmã já respondeu pelo envio inteiro (quando a outra ainda não estava no histórico) e o dia foi refeito: segue sendo ela */
    t = monta([linha(1), linha(2)], R(30)); A.anotar(t.dir, new Map([[V(2), { dia: '2026-01-12', frete: 30, de: 'envio', em: '2026-12-01', n: 1 }]])); await t.p.acertar(ANO); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor], [0, 30]);
    /* a irmã está longe na fila (outro lote): a parte dela já está no livro */
    t = monta([linha(1)].concat(Array.from({ length: 30 }, (_, i) => linha(i + 200)), [linha(2)]), R(30), { fatura: Array.from({ length: 30 }, (_, i) => [V(i + 200), 5]) }); r = await t.p.acertar(ANO); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor, r.perguntadas], [15, 15, 1]);
    /* a fatura chega depois e põe o envio inteiro numa delas; o dia é refeito: a outra não leva a parte antiga (Codex #2168) */
    t = monta([linha(1), linha(2)], R(30)); await t.p.acertar(ANO); assert.deepStrictEqual([t.livro().get(V(1)).irmas, t.livro().get(V(2)).irmas], [[V(2)], [V(1)]]);
    fs.writeFileSync(path.join(t.dir, '_ml_billing.json'), JSON.stringify({ tarifas: { t0: { d: '2026-01-12', v: 30, c: 'frete', t: 'Tarifa de envio', o: V(1), p: P(1) } } }, null, 2)); for (const l of t.b.linhas) Object.assign(l, { frete_vendedor: null, frete_fonte: 'ausente', margem: null });
    await t.p.acertar(ANO); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor], [30, 0]);
    /* caiu depois de anotar e antes de gravar a irmã: a parte dela está no livro */
    t = monta([linha(1), linha(2)], R(30)); t.b.quebra = (m, q) => (m === 'PATCH' && q.endsWith('eq.' + t.de(2)[0].id) ? { ok: false, status: 500, body: '' } : null); r = await t.p.acertar(ANO); assert.deepStrictEqual([r.falhas, t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor], [1, 15, null]);
    t.b.quebra = null; await t.p.acertar(ANO); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor], [15, 15], 'a que sobrou leva a parte dela, não o envio inteiro nem zero'); }

  /* ═══ C — falhas ═══ */
  { /* sem guardar o antes, nada muda */
    const R = Object.assign({}, ordem(1, 1), envio(1, 'drop_off', 5)); let t = monta([linha(1)], R, { extra: { guardarAntes: () => { throw new Error('disco'); } } }); await assert.rejects(t.p.acertar(ANO), /disco/); assert.strictEqual(patches(t.b), 0); assert.strictEqual(t.de(1)[0].frete_vendedor, null);
    /* a venda de dois itens gravada pela metade: a próxima rodada fecha o envio, não dá por pago (Codex #2168) — pelo livro, pela fatura e no Flex */
    for (const [rotas, fatura, cada, fonte] of [[envio(1, 'drop_off', 20), null, 10, 'real'], [{}, [[V(1), 20]], 10, 'real'], [envio(1, 'self_service'), null, 6, 'estimado']]) {
      t = monta([linha(1), linha(1)], Object.assign({}, ordem(1, 1), rotas), fatura ? { fatura } : {}); const ultima = t.de(1)[1].id; t.b.quebra = (m, q) => (m === 'PATCH' && q.endsWith('eq.' + ultima) ? { ok: false, status: 500, body: '' } : null);
      assert.strictEqual((await t.p.acertar(ANO)).falhas, 1); t.b.quebra = null; await t.p.acertar(ANO); assert.deepStrictEqual(t.de(1).map((l) => [l.frete_vendedor, l.frete_fonte]), [[cada, fonte], [cada, fonte]]); }
    /* a que leva zero por causa da outra linha fica no livro (o motor lê); a outra perdeu o frete: pergunta */
    t = monta([linha(1), linha(1, { numero_pedido: '99', frete_vendedor: 20, frete_fonte: 'real', margem: 10 })], R); await t.p.acertar(ANO); assert.deepStrictEqual([t.livro().get(V(1)).frete, t.livro().get(V(1)).de, t.m.idas.length], [0, 'outra_linha', 0]);
    for (const l of t.de(1)) Object.assign(l, { frete_vendedor: null, frete_fonte: 'ausente', margem: null }); await t.p.acertar(ANO); assert.deepStrictEqual([t.de(1).map((l) => l.frete_vendedor), t.livro().get(V(1)).frete], [[2.5, 2.5], 5]);
    /* outro pedido do Bling com a mesma venda e o envio inteiro: não se paga de novo, nem quando a fatura diz o valor */
    t = monta([linha(1), linha(1, { numero_pedido: '99', frete_vendedor: 20, frete_fonte: 'real', margem: 10 })], {}, { fatura: [[V(1), 20]] }); await t.p.acertar(ANO); assert.deepStrictEqual(t.de(1).map((l) => l.frete_vendedor), [0, 20]);
    t = monta([linha(1), linha(1, { numero_pedido: '99', frete_vendedor: 25, frete_fonte: 'real', margem: 5 })], {}, { fatura: [[V(1), 20]] }); await t.p.acertar(ANO); assert.strictEqual(t.de(1)[0].frete_vendedor, 0, 'nunca negativo');
    /* o banco não respondeu: não é "nada a fazer" */
    t = monta([linha(1)], R); t.b.quebra = () => ({ ok: false, status: 503, body: '' }); await assert.rejects(t.p.rodar(), /não li o histórico \(503\)/); assert.ok(!t.p.jaRodou());
    /* linha não gravada: a etapa acusa, e a rodada não vale como feita */
    t = monta([linha(1)], R); t.b.quebra = (m) => (m === 'PATCH' ? { ok: false, status: 500, body: '' } : null); await assert.rejects(t.p.rodar(), /1 linha\(s\) não gravada/); assert.ok(!t.p.jaRodou());
    t = monta([linha(1)], R); t.b.quebra = (m) => (m === 'PATCH' ? { ok: true, status: 200, body: '[]' } : null); assert.strictEqual((await t.p.acertar(ANO)).sumiram, 1);
    /* 500 numa venda: fica sem resposta, sem parar as outras, e na próxima vai pro fim da fila */
    let cai = true; const RR = Object.assign({}, R, ordem(2, 2), envio(2, 'drop_off', 6)); t = monta([linha(1, { data_venda: '2026-01-20' }), linha(2)], (r) => (cai && r === '/orders/' + V(1) ? 500 : RR[r])); let r = await t.p.acertar(ANO);
    assert.deepStrictEqual([r.sem_resposta, t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor], [1, null, 6]); assert.ok(/^PARCIAL: .* · 1 sem resposta/.test(await t.p.rodar()), 'a madrugada mostra que faltou'); t.b.linhas.push(linha(3)); Object.assign(RR, ordem(3, 3), envio(3, 'drop_off', 7)); cai = false; const n = t.m.idas.length; await t.p.acertar(ANO);
    assert.strictEqual(t.m.idas[n], '/orders/' + V(3), 'a que falhou não segura a fila'); assert.strictEqual(t.de(1)[0].frete_vendedor, 5);
    /* 29/12: o ML que NEGA a venda respondeu — não é ressalva toda noite: o motivo vai no texto e ela só é perguntada de novo dali a 30 dias (7, se recente) */
    { const nega = Object.assign({}, R, ordem(2, 2), envio(2, 'drop_off', 6)); t = monta([linha(1, { data_venda: '2026-01-20' }), linha(2), linha(3), linha(4, { data_venda: '2026-12-20' })], (x) => (x === '/orders/' + V(1) || x === '/orders/' + V(4) ? 403 : x === '/orders/' + V(3) ? 503 : nega[x]));
      const tx = await t.p.rodar(); assert.ok(/^PARCIAL: 4 venda\(s\)/.test(tx) && tx.includes(' · 2 que o Mercado Livre não mostra · 1 sem resposta [') && tx.includes('HTTP 403 (o ML disse: x): 2') && tx.includes('HTTP 503: 1'), tx); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor, t.livro().get(V(1)).motivo, t.livro().get(V(3)).motivo], [null, 6, 'negou', undefined], 'não inventa o frete');
      const rota = t.m.rotas; t.m.rotas = (x) => (x === '/orders/' + V(3) ? undefined : rota(x)); t.m.idas.length = 0; const t2 = await t.p.rodar(); assert.ok(!/PARCIAL|HTTP/.test(t2) && / · 2 que o Mercado Livre não mostra/.test(t2), t2); assert.ok(!t.m.idas.some((x) => x === '/orders/' + V(1) || x === '/orders/' + V(4)), 'na noite seguinte não pergunta');
      const perguntou = async (dias) => { t.relogio.t += dias * 86400000; t.m.idas.length = 0; await t.p.acertar({ de: '2026-01-01', ate: '2027-02-27' }); return [1, 4].map((q) => t.m.idas.includes('/orders/' + V(q))); }; assert.deepStrictEqual([await perguntou(8), await perguntou(23)], [[false, true], [true, true]]);
      t.m.rotas = Object.assign({}, R, ordem(4, 4), envio(4, 'drop_off', 9)); await perguntou(31); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(4)[0].frete_vendedor], [5, 9], 'liberou: entra na conta');
      for (const st of [408, 500]) { t = monta([linha(1)], () => st); await t.p.acertar(ANO); assert.strictEqual(t.livro().get(V(1)).motivo, undefined, st + ' é queda, não resposta'); }
      t = monta(Array.from({ length: 14 }, (_, i) => linha(i + 1)), () => 403); await assert.rejects(t.p.rodar(), /não respondeu 10 vendas seguidas \(HTTP 403/, 'negou todas: é o acesso da conta, e a madrugada acusa'); }
    /* 31/12: a resposta parcial do ML (HTTP 206) vale quando traz o que a conta lê; senão a venda fica sem resposta, e o texto diz o que faltou */
    { const tudo = Object.assign({}, ordem(1, 1, { pack_id: Number(P(1)) }), ordem(2, 1, { pack_id: Number(P(1)) }), envio(1, 'drop_off', 9), { ['/packs/' + P(1)]: { orders: [{ id: Number(V(1)) }, { id: Number(V(2)) }] } }, ordem(3, 3), envio(3, 'drop_off', 7));
      const parcial = (rota, corpo, diz) => (r) => (r === rota ? { parcial: corpo, diz } : tudo[r]), so = (o, ...campos) => Object.fromEntries(Object.entries(o).filter(([k]) => campos.includes(k)));
      const rodada = async (rotas, ...vendas) => { const x = monta(vendas.map((v) => linha(v)), rotas), tx = await x.p.rodar(); return [vendas.map((v) => x.de(v)[0].frete_vendedor), (/ \[(.*)\]/.exec(tx) || [])[1] || '', /^PARCIAL/.test(tx), x]; };
      const o3 = tudo['/orders/' + V(3)], e3 = tudo['/shipments/3'], c1 = '/packs/' + P(1);
      const venda3 = so(o3, 'id', 'status', 'shipping', 'pack_id'); let q = await rodada(parcial('/orders/' + V(3), venda3, 'feedback'), 3); assert.deepStrictEqual(q.slice(0, 3), [[7], '', false], 'faltou o que a conta não usa: vale');
      q = await rodada(parcial('/orders/' + V(1), so(tudo['/orders/' + V(1)], 'id', 'status', 'shipping', 'pack_id')), 1); assert.deepStrictEqual([q[0], q[1], q[3].livro().get(V(1)).de], [[9], '', 'envio'], 'trouxe o carrinho: vale mesmo sem o ML dizer o que falta');
      /* sem o carrinho, e sem saber se é isso que falta: o envio pode ser dividido */
      for (const diz of [undefined, 'feedback,pack_id']) { q = await rodada(parcial('/orders/' + V(3), venda3, diz), 3); assert.deepStrictEqual(q.slice(0, 3), [[null], 'HTTP 206 sem o carrinho' + (diz ? ' (o ML diz que falta: feedback,pack_id)' : '') + ': 1', true]); }
      q = await rodada(parcial('/shipments/3', {}, 'x<b>"' + 'y'.repeat(90)), 3); assert.strictEqual(q[1], 'HTTP 206 sem a modalidade do envio (o ML diz que falta: xb' + 'y'.repeat(58) + '): 1', 'o texto do ML vai limpo e curto');
      /* (Codex #2617) o corte é só do texto: o carrinho que falta conta mesmo no fim da lista */
      q = await rodada(parcial('/orders/' + V(3), venda3, 'feedback,'.repeat(8) + 'pack_id'), 3); assert.deepStrictEqual([q[0], q[2], /^HTTP 206 sem o carrinho \(o ML diz que falta: (feedback,)+feed.*\): 1$/.test(q[1])], [[null], true, true], q[1]);
      /* (Codex #2617) mais de um remetente, e a venda veio sem a loja: não se sabe qual é o nosso, e pergunta de novo (não vira "sem o valor" por 30 dias) */
      const dois = { senders: [{ user_id: 5, cost: 99 }, { user_id: 77, cost: 7 }] }, comDois = (venda) => (r) => (r === '/orders/' + V(3) ? { parcial: venda, diz: 'seller' } : r === '/shipments/3/costs' ? dois : tudo[r]);
      q = await rodada(comDois(venda3), 3); assert.deepStrictEqual([q[0], q[1], q[2], q[3].livro().get(V(3)).motivo], [[null], 'a venda veio sem a loja, e o envio tem mais de um remetente: 1', true, undefined]);
      q = await rodada(comDois(Object.assign({}, venda3, { seller: { id: 77 } })), 3); assert.deepStrictEqual(q[0], [7]);
      q = await rodada(parcial('/shipments/3', e3), 3); assert.deepStrictEqual(q.slice(0, 3), [[7], '', false]);
      q = await rodada(parcial('/shipments/3', { mode: 'me2', logistic_type: 'drop_off' }), 3); assert.deepStrictEqual(q[0], [7], 'o envio no outro formato');
      q = await rodada(parcial('/orders/' + V(3), { id: 1, status: 'cancelled' }), 3); assert.deepStrictEqual([q[0], q[1], q[3].livro().get(V(3)).motivo], [[null], '', 'cancelada'], 'cancelada não precisa do resto');
      for (const [rota, corpo, falta, vendas] of [['/orders/' + V(3), so(o3, 'status', 'shipping', 'pack_id'), 'sem o número da venda', [3]], ['/orders/' + V(3), so(o3, 'id', 'shipping', 'pack_id'), 'sem a situação da venda', [3]], ['/orders/' + V(3), so(o3, 'id', 'status', 'pack_id'), 'sem o envio', [3]], ['/orders/' + V(3), { id: 1, status: 'paid', pack_id: null, shipping: { id: null } }, 'sem o envio', [3]],
        ['/orders/' + V(3), so(o3, 'id', 'status', 'shipping'), 'sem o carrinho', [3]], ['/orders/' + V(3), null, 'vazio', [3]], ['/orders/' + V(3), [], 'vazio', [3]], ['/shipments/3', { logistic: { type: 'drop_off' } }, 'sem a modalidade do envio', [3]], ['/shipments/3', { logistic: { mode: 'me2' } }, 'sem o tipo do envio', [3]],
        ['/shipments/3/costs', { senders: [{ user_id: 77, cost: 0 }] }, 'sem o custo inteiro', [3]], [c1, { orders: [{ id: Number(V(1)) }] }, 'sem a lista do carrinho', [1]], ['/orders/' + V(2), so(tudo['/orders/' + V(2)], 'id', 'status'), 'sem o envio', [1]]]) {
        q = await rodada(parcial(rota, corpo), ...vendas); assert.deepStrictEqual(q.slice(0, 3), [[null], 'HTTP 206 ' + falta + ': 1', true], rota + ' ' + falta); assert.strictEqual(q[3].livro().get(V(vendas[0])).motivo, undefined, 'e pergunta de novo na próxima noite'); }
      /* o número do carrinho no lugar do da venda */
      const doCarrinho = Object.assign({}, tudo, { ['/packs/' + V(5)]: { parcial: { orders: [{ id: Number(V(3)) }] } } }); q = await rodada((r) => doCarrinho[r], 5); assert.deepStrictEqual(q.slice(0, 2), [[null], 'HTTP 206 sem a lista do carrinho: 1']);
      Object.assign(doCarrinho, { ['/packs/' + V(5)]: { orders: [{ id: Number(V(3)) }] }, ['/orders/' + V(3)]: { parcial: so(o3, 'id', 'status', 'pack_id') } }); q = await rodada((r) => doCarrinho[r], 5); assert.deepStrictEqual(q.slice(0, 2), [[null], 'HTTP 206 sem o envio: 1']);
      /* e a que ficou de fora entra quando ele responde inteiro */
      q[3].m.rotas = Object.assign({}, doCarrinho, { ['/orders/' + V(3)]: o3 }); await q[3].p.rodar(); assert.strictEqual(q[3].de(5)[0].frete_vendedor, 7); }
    /* 429 e 401: para na hora, grava o que já sabia e diz */
    for (const [st, txt] of [[429, /pediu pausa/], [401, /recusou o login/]]) { t = monta([linha(1, { data_venda: '2026-01-20' }), linha(2), linha(3)], (x) => (x === '/orders/' + V(2) || x === '/orders/' + V(3) ? st : R[x])); r = await t.p.acertar(ANO); assert.ok(txt.test(r.parou)); assert.deepStrictEqual([r.restam, t.de(1)[0].frete_vendedor, t.m.idas.filter((x) => /orders/.test(x)).length], [2, 5, 2]); await assert.rejects(t.p.rodar(), txt); assert.ok(!t.p.jaRodou()); }
    /* fora do ar: 10 seguidas e para */
    t = monta(Array.from({ length: 14 }, (_, i) => linha(i + 1)), () => 'cai'); await assert.rejects(t.p.rodar(), /10 vendas seguidas/); assert.ok(t.m.idas.length <= 10, String(t.m.idas.length));
    /* o tempo acabou: fecha direito, diz quantas faltam, e a próxima continua */
    t = monta([linha(1, { data_venda: '2026-01-20' }), linha(2)], RR); const f = t.m.rotas; t.m.rotas = (x) => { if (x === '/shipments/1/costs') t.relogio.t += 21 * 60000; return f[x]; }; assert.ok(/^PARCIAL: .*faltam 1$/.test(await t.p.rodar())); assert.ok(!t.p.jaRodou() && t.de(1)[0].frete_vendedor === 5); await t.p.rodar(); assert.ok(t.p.jaRodou() && t.de(2)[0].frete_vendedor === 6);
    /* duas ao mesmo tempo na mesma empresa */
    t = monta([linha(1)], R); const [a, b] = await Promise.all([t.p.rodar(), t.p.rodar()]); assert.strictEqual(b, 'PULADO: já está rodando nesta empresa'); assert.strictEqual(a, '1 venda(s) do ML sem frete · 1 com frete · 0 sem frete a pagar · 0 do Flex · 1 linha(s) de volta à conta (lucro R$ 25,00)');
    await assert.rejects(t.p.acertar({ de: 'x', ate: '2026-01-01' }), /período inválido/); assert.throws(() => A.criar({ empresa: 'good' }), /falta CACHE_DIR/);
    /* livro ilegível: pergunta de novo */
    fs.writeFileSync(path.join(t.dir, '_ml_frete', '2026-01.json'), '{'); assert.strictEqual(t.livro().size, 0); }
  { /* mais de um lote e mais de uma página de vendas */
    const R = {}; for (let i = 1; i <= 60; i++) Object.assign(R, ordem(i, i), envio(i, 'drop_off', 5)); const t = monta(Array.from({ length: 60 }, (_, i) => linha(i + 1)), R); const r = await t.p.acertar(ANO); assert.deepStrictEqual([r.mudadas, r.com_frete, t.livro().size], [60, 60, 60]); }

  /* ═══ D — o motor de produção lê o livro, nas três ═══ */
  { const LJ = 206017293, X = (n, servico, taxas) => ({ id: n, numero: 9000 + n, nl: V(n), servico, taxas }), COLETA = 'Mercado Envios Coleta';
    const pedidos = [X(1, COLETA, 0), X(2, COLETA, 0), X(3, COLETA, 0), X(4, COLETA, 0), X(5, COLETA, 9), X(6, 'Mercado Envios Flex', 0), X(7, COLETA, 0), Object.assign(X(8, COLETA, 0), { nl: V(1) }), X(9, COLETA, 0), X(10, COLETA, 0), Object.assign(X(11, COLETA, 9), { nl: V(10) }), Object.assign(X(12, COLETA, 0), { nl: V(10) }), X(13, COLETA, 0), X(14, 'Mercado Envios Flex', 0), X(15, COLETA, 0)];
    const blingGet = async (p) => {
      if (/^\/situacoes\/modulos$/.test(p)) return { ok: true, status: 200, data: { data: [{ id: 98310, nome: 'Vendas' }] } }; if (/^\/situacoes\/modulos\/98310$/.test(p)) return { ok: true, status: 200, data: { data: [{ id: 12, nome: 'Cancelado' }, { id: 9, nome: 'Atendido' }] } };
      if (/^\/pedidos\/vendas\?/.test(p)) return { ok: true, status: 200, data: { data: /pagina=1(&|$)/.test(p) ? pedidos.map((x) => ({ id: x.id, numero: x.numero, numeroLoja: x.nl, data: '2026-10-05', situacao: { id: 9 }, loja: { id: LJ } })) : [] } };
      const m = /^\/pedidos\/vendas\/(\d+)$/.exec(p); if (!m) return { ok: true, status: 200, data: { data: [] } }; const x = pedidos.find((y) => String(y.id) === m[1]);
      return { ok: true, status: 200, data: { data: { id: x.id, numero: x.numero, numeroPedidoLoja: x.nl, numeroLoja: x.nl, data: '2026-10-05', situacao: { id: 9 }, loja: { id: LJ }, itens: [{ codigo: 'A1', quantidade: 1, valor: 100, descricao: 'p' }], total: 100, taxas: { taxaComissao: 14, custoFrete: x.taxas }, contato: { endereco: { uf: 'SP' } }, transporte: { volumes: [{ servico: x.servico }] } } } }; };
    /* (10, 11 e 12 são a mesma venda: o zero "da outra linha" só vale depois que ela apareceu com o frete — Codex #2168; a 10, que vem antes, a madrugada fecha) */
    const rodarMotor = require('../lib/checkout/backfill-rodar'), log = console.log;
    for (const [empresa, comum] of [['girassol', 'girassol-backup-offline'], ['good', 'good-checkout-offline'], ['amb', 'amb-checkout-offline']]) {
      const dir = pasta(), gravadas = []; fs.writeFileSync(path.join(dir, '_custos.json'), JSON.stringify({ A1: { custo: 20 } })); fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-10': 10 } }));
      const f = (x) => Object.assign({ dia: '2026-10-05', em: '2026-10-09', n: 1, de: 'envio' }, x);
      A.anotar(dir, new Map([[V(1), f({ frete: 18.5 })], [V(2), f({ frete: 0 })], [V(3), f({ flex: true })], [V(4), f({ motivo: 'cancelada' })], [V(5), f({ frete: 18.5 })], [V(6), f({ frete: 7 })], [V(7), f({ frete: 18.5 })], [V(10), f({ frete: 0, de: 'outra_linha' })], [V(13), f({ flex: true, motoboy: 6 })], [V(14), f({ flex: true, motoboy: 0 })], [V(15), f({ frete: 15, de: 'carrinho', irmas: [V(7)] })]]));
      const ctx = { estadoBackfill: { rodando: false, erros: 0 }, blingGet, readJson: (a, pad) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return pad; } }, CACHE_DIR: dir, supaCount: async () => 3, DEFAULT_ALIQ_BK: { '2026-10': 10 }, aliqReserva: 10, custoVigenteEm: () => null,
        supaReq: async (e, met, q, body) => { if (met === 'POST' && Array.isArray(body)) gravadas.push(...body); return { ok: true, status: 200, body: '[]' }; }, mapasBilling: async () => ({ com: {}, fre: { [V(7)]: 21.5, [V(9)]: 0 } }), garantirTokenML: async () => null, escrowEmLote: async () => ({}), escrowDoPedido: async () => null, LOJA_MKT: { [LJ]: 'ml' }, magaluFreteSkuLer: () => ({}),
        creditosFlex: async () => ({}), magaluLinhas: async () => ({ linhas: [], pedidos: 0, na_magalu: 0, parcial: false, erro: null }), cacaMagaluRodando: () => false, canarioRodando: () => false, reparoAtivo: () => false, ehFlex: require('../' + comum + '/comum').ehFlex, garantirSitCancel: async () => ({ ids: [12] }) };
      console.log = () => {}; let r; try { r = await rodarMotor.backfillVendas('2026-10-05', '2026-10-05', empresa, ctx); } finally { console.log = log; } assert.ok(r && r.ok !== false && r.desfecho !== 'abortado', empresa + ': ' + JSON.stringify(r && { d: r.desfecho, m: r.msg }));
      const g = (n) => { const l = gravadas.find((x) => x.numero_pedido === String(9000 + n)); return [l.frete_vendedor, l.frete_fonte, l.margem != null]; };
      assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(g), [[18.5, 'real', true], [0, 'real', true], [12, 'estimado', true], [null, 'ausente', false], [9, 'real', true], [7, 'real', true], [21.5, 'real', true], [0, 'real', true], [0, 'real', true], [null, 'ausente', false], [9, 'real', true], [0, 'real', true], [6, 'estimado', true], [0, 'estimado', true], [0, 'real', true]], empresa); } }

  /* a venda direta do ML no motor (scripts/teste-backfill-venda-direta-ml prova a ligação) */
  { const L = new Map([['1', { frete: 20 }], ['2', { flex: true }], ['6', { flex: true, motoboy: 6 }], ['3', { motivo: 'cancelada' }], ['4', { frete: 0 }]]), d = (oid, de, frete = 0) => ({ oid, fr: { frete, freFonte: de } }), roda = (p, mb = 12) => { A.naVendaDireta(p, L, mb); return p.map((x) => [x.fr.frete, x.fr.freFonte]); };
    assert.deepStrictEqual(roda([d('1', 'fatura_sem_frete'), d('1', 'nao_sei', null), d('1', 'fatura', 33), d('1', 'envio', 21), d('1', 'envio_no_bling'), d('4', 'nao_sei', null), d('3', 'nao_sei', null), d(5, 'nao_sei', null)]), [[20, 'envio'], [20, 'envio'], [33, 'fatura'], [21, 'envio'], [0, 'envio_no_bling'], [0, 'envio'], [null, 'nao_sei'], [null, 'nao_sei']]);
    assert.deepStrictEqual(roda([d('2', 'fatura_sem_frete'), d('2', 'envio_sem_custo'), d('2', 'fatura', 33), d('1', 'envio_sem_custo'), d('6', 'nao_sei', null)]), [[12, 'flex_motoboy'], [12, 'flex_motoboy'], [33, 'fatura'], [0, 'envio_sem_custo'], [6, 'flex_motoboy']]); assert.deepStrictEqual(roda([d('2', 'nao_sei', null)], -1), [[null, 'nao_sei']]);
    /* o envio dividido com a irmã que veio pelo Bling: ela leva a parte dela, e a direta a sua (15 + 15, não 15 + 0) */
    { const M = new Map([['7', { frete: 15, de: 'carrinho' }], ['8', { frete: 30, de: 'envio' }], ['9', { flex: true, motoboy: 6, de: 'carrinho' }]]), p = ['7', '8', '9'].map((k) => d(k, 'envio_no_bling')); A.naVendaDireta(p, M, 12); assert.deepStrictEqual(p.map((x) => [x.fr.frete, x.fr.freFonte]), [[15, 'envio'], [0, 'envio_no_bling'], [6, 'flex_motoboy']]); }
    { const p = [d('7', 'nao_sei', null)]; A.naVendaDireta(p, new Map([['7', { frete: 0, de: 'outra_linha' }]]), 12); assert.strictEqual(p[0].fr.freFonte, 'nao_sei'); }
    { const p = [d('7', 'fatura_sem_frete')]; A.naVendaDireta(p, new Map([['7', { frete: 15, irmas: ['8'] }]]), 12, { 8: 30 }); assert.strictEqual(p[0].fr.frete, 0); } }

  /* ═══ E — depois do deploy e a madrugada ═══ */
  { const R = Object.assign({}, ordem(1, 1), envio(1, 'self_service'), ordem(2, 2), envio(2, 'drop_off', 5)), ordemFeita = [], log = console.log; A._limpar();
    const t1 = monta([linha(1, { empresa: 'girassol' })], R, { empresa: 'girassol', extra: { depois: async () => { ordemFeita.push('flex girassol'); throw new Error('x'); } } }), t2 = monta([linha(2)], R, { extra: { depois: async () => { ordemFeita.push('flex good'); } } }), t3 = monta([linha(1, { empresa: 'amb' })], () => 401, { empresa: 'amb' });
    const err = console.error; console.log = console.error = () => {}; let r1, r2; try { for (const t of [t3, t1, t2]) A.registrar(t.p); r1 = await A.depoisDoDeploy(); r2 = await A.depoisDoDeploy(); } finally { console.log = log; console.error = err; }
    assert.ok(/^erro: .*401/.test(r1.amb) && /1 do Flex/.test(r1.girassol) && /1 com frete/.test(r1.good), JSON.stringify(r1)); assert.deepStrictEqual(ordemFeita, ['flex girassol', 'flex good']); assert.deepStrictEqual(Object.keys(r2), ['amb'], 'só a que não fechou roda de novo'); A._limpar();
    const NT = fs.readFileSync(path.join(raiz, 'lib/checkout/noturna-empresa.js'), 'utf8'), a = NT.indexOf("etapa('frete que faltava do Mercado Livre'"), b = NT.indexOf("etapa('repasse do Flex do Mercado Livre'"); assert.ok(a > NT.indexOf("etapa('backfill dos últimos 3 dias'") && a < b, 'depois dos 3 dias e antes do Flex'); }
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  console.log('✓ a venda do Mercado Livre sem frete: perguntada ao ML e corrigida na linha; o carrinho divide um envio; o que não se sabe segue fora da conta; o motor lê o livro nas três');
  process.exit(0);
})().catch((e) => { console.error((e && e.stack) || e); process.exit(1); });
