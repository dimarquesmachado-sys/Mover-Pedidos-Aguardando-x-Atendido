'use strict';
/* 30/12/2026 — o mês fechado sem extrato é pedido sozinho ao Mercado Pago (lib/financas-mp-pedir). O dono: "faça, sempre pedir, fechou um mês, já importar o extrato. e pegue todos então de 2026".
   A: que mês se pede · B: o pedido (anota antes, não repete, para ou segue) · C: do pedido ao extrato guardado, sem ninguém clicar · D: olha de novo até chegar. Tudo inventado. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
process.env.ROTINAS_DEPLOY_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mpp-')), 'deploy.json');
const P = require('../lib/financas-mp-pedir'), A = require('../lib/financas-mp-api'), F = require('../lib/financas-arquivo'), E = require('../lib/checkout/chat-extrato-mp');
let acabou = false; process.on('exit', (c) => { if (!c) assert.ok(acabou, 'o teste parou no meio: uma espera que não termina'); });
const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mpq-')), H = 36e5, T0 = Date.parse('2026-04-10T15:00:00Z');
/* a conta do Mercado Pago: a configuração, a lista e o POST. `resp(mes, vez)` muda a resposta do POST */
function conta(o) {
  const c = Object.assign({ config: { scheduled: true }, lista: [], arq: {}, posts: [], resp: null }, o);
  c.fetch = async (u, op) => {
    const cam = u.replace('https://api.mercadopago.com/v1/account/release_report', ''), sai = (st, x) => { const t = Buffer.isBuffer(x) ? x : Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)); return { status: st, headers: { get: () => null }, body: (async function* () { yield t; })() }; };
    if (op.method === 'POST') { const b = JSON.parse(op.body), mes = b.begin_date.slice(0, 7); c.posts.push([cam, b.begin_date, b.end_date]); if (c.antes) c.antes(); const r = c.resp && c.resp(mes, c.posts.length); if (r === 'cai') throw new Error('caiu'); if (r) return sai(r[0], r[1]); if (!c.demora) c.lista.push({ id: c.posts.length, begin_date: b.begin_date, end_date: b.end_date, status: 'pending' }); return sai(202, { id: 1 }); }
    if (cam === '/config') return c.config ? sai(200, c.config) : sai(404, {}); if (cam === '/list') return c.semLista ? sai(500, {}) : sai(200, c.lista); const a = c.arq[cam.slice(1)]; return a ? sai(200, a) : sai(404, {});
  };
  return c;
}
const vai = (c, dir, meses, agora) => P.pedir({ dir, loja: 'x', token: 'tk-segredo', fetch: c.fetch, agora: () => agora || T0, meses, pausa: 0 }), lido = (dir) => JSON.parse(fs.readFileSync(path.join(dir, P.ARQUIVO), 'utf8'));

(async () => {
  /* ═══ A ═══ de 2026 em diante, fechado há 3 dias; e coberto é cada dia estar em algum relatório */
  assert.deepStrictEqual([['2025-12', '2026-04-10'], ['2026-01', '2026-04-10'], ['2026-03', '2026-04-02'], ['2026-03', '2026-04-03'], ['2026-04', '2026-04-30'], ['2026-02', '2026-03-03']].map((x) => P.podePedir(...x)), [false, true, false, true, false, true]);
  { const l = (...x) => x.map(([de, ate]) => ({ ini: Date.parse(de), fim: Date.parse(ate) })), I = '2026-02-01T03:00:00Z', Z = '2026-03-01T02:59:59Z';
    assert.deepStrictEqual([l([I, Z]), l(['2026-01-15T03:00:00Z', '2026-03-10T02:59:59Z']), l([I, '2026-03-01T00:00:00Z']), l(['2026-02-01T04:00:00Z', Z]), l([I, '2026-02-11T02:59:59Z'], ['2026-02-11T03:00:00Z', Z]), []].map((x) => P.inteiro(x, '2026-02')), [true, true, false, false, false, false], 'a última hora de Brasília também conta (Codex #2549)'); }

  /* ═══ B ═══ um POST por mês, do dia 1 ao último, no fuso daqui; anotado antes de ir; e não repete */
  { const c = conta(), dir = pasta(); c.antes = () => { if (c.posts.length === 1) assert.deepStrictEqual(lido(dir), { '2026-01': { em: T0, vezes: 1 } }, 'anotado antes de o pedido chegar lá'); };
    assert.deepStrictEqual(await vai(c, dir, ['2026-01', '2026-02']), { pedidos: ['2026-01', '2026-02'], aguardam: [], recusados: [], parou: null }); assert.deepStrictEqual(c.posts, [['', '2026-01-01T03:00:00Z', '2026-02-01T02:59:59Z'], ['', '2026-02-01T03:00:00Z', '2026-03-01T02:59:59Z']]);
    assert.deepStrictEqual(await vai(c, dir, ['2026-01', '2026-02'], T0 + 23 * H), { pedidos: [], aguardam: ['2026-01', '2026-02'], recusados: [], parou: null }); assert.strictEqual(c.posts.length, 2);
    /* a conta já tem um deste mês, mesmo sem a gente ter pedido: não sai outro */
    assert.deepStrictEqual((await vai(c, pasta(), ['2026-01'])).aguardam, ['2026-01']); assert.strictEqual(c.posts.length, 2); }
  /* o que não veio em um dia é pedido de novo, até 3 vezes; e aí é dito */
  { const c = conta({ demora: true }), dir = pasta(), r = []; for (let d = 0; d < 5; d++) { const x = await vai(c, dir, ['2026-01'], T0 + d * 25 * H); r.push(x.pedidos.length || x.recusados[0].porque); } assert.deepStrictEqual([r, c.posts.length], [[1, 1, 1, 'pedi 3 vezes e o relatório não veio', 'pedi 3 vezes e o relatório não veio'], 3]); }
  /* recusou um mês: segue nos outros, diz o motivo, e só tenta de novo no dia seguinte */
  { const c = conta({ resp: (m) => (m === '2026-01' ? [400, { message: 'date range not allowed' }] : null) }), dir = pasta(), nao = [{ mes: '2026-01', porque: 'o Mercado Pago recusou: date range not allowed' }]; assert.deepStrictEqual(await vai(c, dir, ['2026-01', '2026-02']), { pedidos: ['2026-02'], aguardam: [], recusados: nao, parou: null });
    assert.deepStrictEqual(await vai(c, dir, ['2026-01', '2026-02'], T0 + H), { pedidos: [], aguardam: ['2026-02'], recusados: nao, parou: null }); assert.strictEqual(c.posts.length, 2); c.resp = null; assert.deepStrictEqual((await vai(c, dir, ['2026-01'], T0 + 25 * H)).pedidos, ['2026-01']); assert.strictEqual(lido(dir)['2026-01'].erro, undefined, 'o erro de ontem não fica'); }
  /* limite, erro deles, sem permissão ou sem resposta: para, e os outros nem saem. Sem resposta, pode ter valido: espera */
  for (const [st, porque] of [[500, 'devagar'], [401, 'devagar'], [403, 'devagar']]) { const c = conta({ resp: () => [st, { message: porque }] }); assert.deepStrictEqual(await vai(c, pasta(), ['2026-01', '2026-02']), { pedidos: [], aguardam: [], recusados: [{ mes: '2026-01', porque: 'o Mercado Pago não aceitou: devagar' }], parou: 'devagar' }, String(st)); assert.strictEqual(c.posts.length, 1); }
  /* no limite, o pedido não valeu: a próxima olhada pede o mesmo mês */
  { const c = conta({ resp: (m, n) => (n === 2 ? [429, { message: 'too many' }] : null) }), dir = pasta(); assert.deepStrictEqual(await vai(c, dir, ['2026-01', '2026-02', '2026-03']), { pedidos: ['2026-01'], aguardam: [], recusados: [], parou: 'too many' }); assert.deepStrictEqual(Object.keys(lido(dir)), ['2026-01']);
    assert.deepStrictEqual(await vai(c, dir, ['2026-01', '2026-02', '2026-03'], T0 + 10 * 60000), { pedidos: ['2026-02', '2026-03'], aguardam: ['2026-01'], recusados: [], parou: null }); }
  { const c = conta({ resp: () => 'cai' }), dir = pasta(), r = await vai(c, dir, ['2026-01', '2026-02']); assert.deepStrictEqual([r.pedidos, r.aguardam, r.recusados, c.posts.length], [[], ['2026-01'], [], 1]); assert.ok(/não respondeu/.test(r.parou) && !/segredo/.test(r.parou)); assert.deepStrictEqual((await vai(c, dir, ['2026-01'], T0 + H)).aguardam, ['2026-01']); assert.strictEqual(c.posts.length, 1, 'não repete'); }
  /* não leu a conta, ou ela não tem a configuração: nada sai, e não conta como pedido */
  for (const [o, porque] of [[{ config: null }, /ainda não tem a configuração/], [{ semLista: true }, /não deu pra ler a lista/]]) { const c = conta(o), dir = pasta(), r = await vai(c, dir, ['2026-01', '2026-02']); assert.deepStrictEqual([r.pedidos, r.aguardam, r.recusados, c.posts, lido(dir)], [[], [], [], [], {}]); assert.ok(porque.test(r.parou), r.parou); }
  { const dir = pasta(), a = { '2026-01': { em: T0, vezes: 2 } }; fs.writeFileSync(path.join(dir, P.ARQUIVO), JSON.stringify(a)); await vai(conta({ config: null }), dir, ['2026-01'], T0 + 30 * H); assert.deepStrictEqual(lido(dir), a); }
  /* a lista estragada não é "nunca pedi" */
  { const c = conta(), dir = pasta(); fs.writeFileSync(path.join(dir, P.ARQUIVO), '[1]'); await assert.rejects(vai(c, dir, ['2026-01']), /estragada/); assert.strictEqual(c.posts.length, 0); }

  /* ═══ C ═══ janeiro a março, sem nada: pede, espera, e quando o Mercado Pago gera, viram extrato. Fevereiro veio por PDF: não pede */
  const CAB = 'DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,GROSS_AMOUNT,ORDER_ID', csv = (mes, ini, v) => [CAB, mes + '-01T00:00:00.000-03:00,,,initial_available_balance,,' + ini + ',0.00,' + ini + ',', mes + '-05T10:00:00.000-03:00,77,,release,payment,' + v + ',0.00,' + v + ',2000001', mes + '-28T10:00:00.000-03:00,,,total,,' + v + ',0.00,' + v + ','].join('\n');
  { const c = conta(), dir = pasta(); let agora = T0, vigias = []; A._casas.clear(); A.ligar({ loja: 'x', dir, inteiro: async (m) => (m === '2026-02' ? { inicial: 1, final: 2 } : null), guardou() {} }); const roda = async () => { E._listas.clear(); const r = await A.coletar('x', { tokenMP: 'tk', fetch: c.fetch, agora: () => agora, pausa: 0, vigiar: (l, z) => vigias.push(l === 'x' && z) }); return A.texto(r); };
    assert.strictEqual(await roda(), 'pedi ao Mercado Pago 01/2026, 03/2026'); assert.deepStrictEqual(vigias, [true]); assert.deepStrictEqual(c.posts.map((x) => x[1].slice(0, 7)), ['2026-01', '2026-03'], 'só de 2026, e o que não tem PDF');
    agora += 10 * 60000; assert.strictEqual(await roda(), 'esperando o Mercado Pago gerar 01/2026, 03/2026 (na conta dele: 2 pending)'); assert.deepStrictEqual(vigias, [true, false]);
    /* 30/12: o estado de cada um, como a conta diz; e o que nem está lá */
    { const antes = c.lista; c.lista = [Object.assign({}, antes[0], { status: 'x'.repeat(99) }), Object.assign({}, antes[1], { status: 'deleted' }), null, { id: 9, status: 'pending', begin_date: '2026-03-02T03:00:00Z', end_date: '2026-04-01T02:59:59Z' }]; assert.strictEqual(await roda(), 'esperando o Mercado Pago gerar 01/2026, 03/2026 (na conta dele: 1 ' + 'x'.repeat(30) + ', 1 não está na lista)'); c.lista = antes; vigias.pop(); }
    c.lista = c.lista.map((x, i) => Object.assign(x, { status: 'enabled', file_name: 'r' + i + '.csv', generation_date: '2026-04-10T16:00:00Z' })); c.arq = { 'r0.csv': csv('2026-01', '10.00', '5.00'), 'r1.csv': csv('2026-03', '15.00', '1.00') }; agora += 10 * 60000;
    assert.strictEqual(await roda(), 'guardei 01/2026, 03/2026'); assert.deepStrictEqual(F.lista(dir).docs.map((d) => [d.de, d.ate, d.marca]), [['2026-01', '2026-01', 'mp-api:2026-01'], ['2026-03', '2026-03', 'mp-api:2026-03']]); assert.strictEqual(vigias.length, 2, 'chegou tudo: não olha mais');
    assert.strictEqual(await roda(), 'nada novo: os meses fechados já estão guardados'); assert.strictEqual(c.posts.length, 2);
    /* abril fecha: em 02/05 ainda espera o relatório do dia 30; em 03/05, pede */
    agora = Date.parse('2026-05-02T15:00:00Z'); assert.strictEqual(await roda(), 'nada novo: os meses fechados já estão guardados'); agora = Date.parse('2026-05-03T15:00:00Z'); assert.strictEqual(await roda(), 'pedi ao Mercado Pago 04/2026');
    /* o que se recusou, e o que parou, são ditos */
    assert.strictEqual(A.texto({ recusados: [{ mes: '2026-01', porque: 'o Mercado Pago recusou: x' }], parou: 'devagar' }), 'PARCIAL: 01/2026: o Mercado Pago recusou: x · parei de pedir: devagar'); assert.strictEqual(A.texto({ recusados: [{ mes: '2026-01', porque: 'x' }] }), 'PARCIAL: 01/2026: x');
    /* parou sem nada pedido: olha de novo daqui a pouco. A lista estragada não derruba a coleta */
    { const g = agora; agora += H; vigias = []; const l = c.lista; c.semLista = true; assert.ok(/^erro: não li os relatórios/.test(await roda())); assert.deepStrictEqual(vigias, [false], 'a lista que não respondeu não acaba com a espera (Codex #2549)');
      /* o pedido chegou, mas não baixou: olha de novo, sem pedir outro. Baixou: entra, e não olha mais */
      c.semLista = false; c.lista = l.map((x) => Object.assign({}, x, x.status === 'pending' ? { status: 'enabled', file_name: 'abril.csv', generation_date: '2026-05-03T16:00:00Z' } : {})); vigias = []; const n = c.posts.length; assert.strictEqual(await roda(), '04/2026 não entrou: falta o relatório de 01/04/2026 (1 não baixaram)'); assert.deepStrictEqual([vigias, c.posts.length], [[false], n]);
      /* o do mês inteiro está na conta e não fecha: pedir outro não muda nada, e não adianta olhar de novo */
      vigias = []; c.arq['abril.csv'] = csv('2026-04', '16.00', '3.00').replace(',3.00,0.00,3.00,2000001', ',2.00,0.00,2.00,2000001'); assert.ok(/^04\/2026 não entrou: não provei o saldo/.test(await roda())); assert.deepStrictEqual([vigias, c.posts.length], [[], n]); agora = g; c.lista = l; }
    /* o relatório que acaba às 21h do último dia não prova o mês: pede o inteiro (Codex #2549). O PDF que ainda está sendo lido: espera, sem pedir */
    { const c2 = conta({ lista: [{ id: 9, begin_date: '2026-01-01T03:00:00Z', end_date: '2026-02-01T00:00:00Z', status: 'enabled', file_name: 'quase.csv', generation_date: '2026-02-02T10:00:00Z' }], arq: { 'quase.csv': csv('2026-01', '10.00', '5.00') } }), d2 = pasta(); A.ligar({ loja: 'x', dir: d2, inteiro: async (m) => (m === '2026-01' ? null : m === '2026-02' ? 'lendo' : { inicial: 0, final: 0 }), guardou() {} }); E._listas.clear(); vigias = [];
      { const arq = c2.arq; c2.arq = {}; assert.strictEqual(A.texto(await A.coletar('x', { tokenMP: 'tk', fetch: c2.fetch, agora: () => T0, pausa: 0, vigiar: (l, z) => vigias.push(z) })), '01/2026 não entrou: falta o relatório de 01/01/2026 (1 não baixaram) · 02/2026 não entrou: ainda estou lendo o extrato que você subiu'); assert.deepStrictEqual([c2.posts, vigias], [[], [false]], 'não baixou: tenta de novo antes de pedir outro'); c2.arq = arq; vigias = []; }
      assert.strictEqual(A.texto(await A.coletar('x', { tokenMP: 'tk', fetch: c2.fetch, agora: () => T0, pausa: 0, vigiar: (l, z) => vigias.push(z) })), '02/2026 não entrou: ainda estou lendo o extrato que você subiu · pedi ao Mercado Pago 01/2026'); assert.deepStrictEqual([c2.posts, vigias], [[['', '2026-01-01T03:00:00Z', '2026-02-01T02:59:59Z']], [true]]); c2.lista = c2.lista.slice(0, 1);
      A.ligar({ loja: 'x', dir: pasta(), inteiro: async (m) => (m === '2026-02' ? 'lendo' : { inicial: 0, final: 0 }), guardou() {} }); vigias = []; E._listas.clear(); await A.coletar('x', { tokenMP: 'tk', fetch: c2.fetch, agora: () => T0, pausa: 0, vigiar: (l, z) => vigias.push(z) }); assert.deepStrictEqual(vigias, [false]); A.ligar({ loja: 'x', dir, inteiro: async (m) => (m === '2026-02' ? { inicial: 1, final: 2 } : null), guardou() {} }); }
    c.config = null; agora += 25 * H; vigias = []; assert.ok(/^PARCIAL: parei de pedir: a conta ainda não tem/.test(await roda())); assert.deepStrictEqual(vigias, [false]); fs.writeFileSync(path.join(dir, P.ARQUIVO), '[1]'); assert.strictEqual(await roda(), 'PARCIAL: parei de pedir: a lista dos pedidos ao Mercado Pago está estragada'); }

  /* ═══ D ═══ olha de novo a cada 10 minutos, só a empresa que espera, e desiste depois de 36 olhadas (6 horas); um pedido novo recomeça a conta */
  { const st = global.setTimeout, fila = [], dep = A.depoisDoDeploy, voltas = []; global.setTimeout = (f, ms) => { fila.push([f, ms]); return { unref() {} }; }; A.depoisDoDeploy = async (o) => { voltas.push(o.lojas.join()); }; try {
      A.vigiar('x', true); A.vigiar('x', false); assert.deepStrictEqual(fila.map((x) => x[1]), [600000], 'um relógio só por empresa'); A.vigiar('y', true); assert.strictEqual(fila.length, 2); fila.pop()[0](); assert.deepStrictEqual(voltas, ['y']);
      const gira = () => { const de = voltas.length; for (let n = 0; fila.length && n < 60; n++) { fila.shift()[0](); A.vigiar('x', false); } return voltas.length - de; }; assert.strictEqual(gira(), 36); A.vigiar('x', false); assert.strictEqual(fila.length, 0); A.vigiar('x', true); assert.strictEqual(gira(), 36, 'o pedido novo recomeça a conta');
      const iso = Date.prototype.toISOString; Date.prototype.toISOString = () => '2031-01-01T00:00:00.000Z'; try { A.vigiar('x', false); } finally { Date.prototype.toISOString = iso; } assert.strictEqual(fila.length, 1, 'e o dia seguinte também');
    } finally { global.setTimeout = st; A.depoisDoDeploy = dep; A._casas.clear(); } }
  { for (const l of ['x', 'y']) A.ligar({ loja: l, dir: pasta(), inteiro: async () => null, guardou() {} }); const c = conta({ semLista: true }); E._listas.clear(); const f = await A.depoisDoDeploy({ lojas: ['y'], tokenMP: 'tk', fetch: c.fetch, agora: () => T0 }); assert.deepStrictEqual(Object.keys(f), ['y']); A._casas.clear(); }
  acabou = true; console.log('✓ teste-financas-mp-pedir: o mês fechado sem extrato é pedido uma vez, espera chegar e vira extrato sozinho');
})().catch((e) => { console.error(e); process.exit(1); });
