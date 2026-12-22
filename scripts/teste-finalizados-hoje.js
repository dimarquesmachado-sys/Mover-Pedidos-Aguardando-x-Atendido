'use strict';
/* scripts/teste-finalizados-hoje.js — O "FINALIZADOS HOJE" É O DIA DO GALPÃO (22/12/2026 — auditoria do Codex de 12/2026, A018:
   "A contagem de finalizados do dia muda às 21h de Brasília"). O contador comparava o dia em UTC e o 🕘 Histórico, o de São
   Paulo. O código de produção: lib/dia-operacional e a rota /lista (lib/checkout/rotas-comuns), com o relógio fixado.
   O caso da ficha: às 01h UTC de 15/12 (22h do dia 14 no galpão), com uma finalização às 14h e outra às 21h30 do dia 14 em
   Brasília, o contador mostrava uma — tem que mostrar as duas, como o período local do Histórico. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { diaSP, finalizadosNoDia } = require('../lib/dia-operacional');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* ═══ A — o dia de São Paulo ═══ */
assert.deepStrictEqual(['2026-12-15T00:30:00Z', '2026-12-15T02:59:59Z', '2026-12-15T03:00:00Z', '2026-12-14T17:00:00Z', Date.parse('2026-12-15T02:00:00Z'), '2026-07-01T02:59:59Z', '2026-07-01T03:00:00Z'].map(diaSP),
  ['2026-12-14', '2026-12-14', '2026-12-15', '2026-12-14', '2026-12-14', '2026-06-30', '2026-07-01'], 'o dia vira à meia-noite de Brasília (03h UTC), não às 21h');
assert.deepStrictEqual([null, undefined, '', 'x', NaN, {}].map(diaSP), [null, null, null, null, null, null], 'o que não é data: null');

const CONF = {
  1: { user: 'ana', conferido_em: '2026-12-14T17:00:00.000Z' },    /* 14h de Brasília do dia 14 */
  2: { user: 'ana', conferido_em: '2026-12-15T00:30:00.000Z' },    /* 21h30 de Brasília do dia 14 (já dia 15 em UTC) */
  3: { user: 'ana', conferido_em: '2026-12-14T02:30:00.000Z' },    /* 23h30 de Brasília do dia 13 (dia 14 em UTC) */
  4: { user: 'ana', conferido_em: '2026-12-15T03:00:00.000Z' },    /* 00h00 de Brasília do dia 15 */
  5: { user: 'ana' }, 6: { user: 'ana', conferido_em: 'ilegível' }, 7: null, 8: { user: 'ana', conferido_em: '' } };
const T = (iso) => Date.parse(iso);
assert.strictEqual(finalizadosNoDia(CONF, T('2026-12-15T01:00:00Z')), 2, 'o caso da ficha: 22h do dia 14 no galpão — as duas do dia 14 (a das 14h e a das 21h30)');
assert.strictEqual(finalizadosNoDia(CONF, T('2026-12-14T23:59:00Z')), 2, '20h59 do dia 14: o dia 14 inteiro (a conta é do dia, não "até agora")');
assert.strictEqual(finalizadosNoDia(CONF, T('2026-12-15T02:59:59Z')), 2, '23h59m59 do dia 14: ainda o dia 14');
assert.strictEqual(finalizadosNoDia(CONF, T('2026-12-15T03:00:00Z')), 1, 'meia-noite de Brasília: virou o dia 15 — só a do dia 15');
assert.strictEqual(finalizadosNoDia(CONF, T('2026-12-15T12:00:00Z')), 1, 'a manhã do dia 15 NÃO conta a finalização da noite do dia 14');
assert.strictEqual(finalizadosNoDia(CONF, T('2026-12-14T02:40:00Z')), 1, '23h40 do dia 13: a do dia 13');
assert.deepStrictEqual([finalizadosNoDia(null, T('2026-12-15T01:00:00Z')), finalizadosNoDia({}, T('2026-12-15T01:00:00Z')), finalizadosNoDia(CONF, NaN), finalizadosNoDia('x', 1)], [0, 0, 0, 0], 'sem registro, ou sem a hora de agora: zero');

/* (Codex #1450) a conta não segura o servidor: 30 mil finalizados guardados (a /lista é pedida a cada 20 s) contam em bem menos de
   um segundo e meio — com um formatador de data montado a cada registro levava segundos — e dão o MESMO resultado da conta registro a registro */
{ const muitos = {}, base = T('2026-12-15T01:00:00Z');
  /* (de 3 em 3 s: 25 h pra trás — o dia cheio, todo dentro da janela, e um pedaço do dia anterior) */
  for (let k = 0; k < 30000; k++) muitos['p' + k] = { conferido_em: new Date(base - k * 3 * 1000).toISOString() };
  const esperado = Object.values(muitos).filter((c) => diaSP(c.conferido_em) === diaSP(base)).length;
  const t0 = process.hrtime.bigint();
  const veio = finalizadosNoDia(muitos, base);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(esperado > 100 && esperado < 30000, 'o caso tem registros de hoje e de outros dias: ' + esperado);
  assert.strictEqual(veio, esperado, 'a conta rápida dá o mesmo que a registro a registro');
  assert.ok(ms < 1500, 'contar 30 mil finalizados levou ' + ms.toFixed(0) + ' ms'); }
/* a fronteira do dia, de minuto em minuto por dois dias: a conta rápida (com a janela) nunca perde nem inventa registro */
{ const dois = {}, ini = T('2026-12-13T12:00:00Z');
  for (let m = 0; m < 2 * 24 * 60; m += 7) dois['m' + m] = { conferido_em: new Date(ini + m * 60000).toISOString() };
  for (const ag of ['2026-12-14T02:59:00Z', '2026-12-14T03:00:00Z', '2026-12-14T15:00:00Z', '2026-12-15T02:59:59Z', '2026-12-15T03:00:00Z'])
    assert.strictEqual(finalizadosNoDia(dois, T(ag)), Object.values(dois).filter((c) => diaSP(c.conferido_em) === diaSP(ag)).length, 'a fronteira em ' + ag); }
assert.strictEqual(finalizadosNoDia({ a: { conferido_em: T('2026-12-14T17:00:00Z') } }, '2026-12-15T01:00:00Z'), 1, 'a hora em número e o agora em texto também');

/* ═══ B — a rota /lista de produção, com o relógio fixado ═══ */
(async () => {
  const { criarRotasComuns, PECAS } = require('../lib/checkout/rotas-comuns');
  const o = { prefixo: '/x', tag: 'T', empresa: 'good' };
  for (const k of PECAS) o[k] = () => undefined;
  let resp = null;
  Object.assign(o, { CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conf.json', manifest: () => ({}), salvarManifest: () => {}, lerReservas: () => ({}),
    readJson: (f, d) => (f === '/c/conf.json' ? CONF : d), json: (res, code, body) => { resp = body; } });
  const R = criarRotasComuns(o);
  const lista = async (iso) => { const real = Date.now; Date.now = () => T(iso); try { resp = null; await R.handle({ method: 'GET', headers: {} }, {}, '/x/lista', 'GET', new URL('http://h/x/lista')); } finally { Date.now = real; } return resp && resp.finalizados_hoje; };
  assert.strictEqual(await lista('2026-12-15T01:00:00Z'), 2, 'a /lista às 22h do dia 14 (01h UTC do dia 15): as duas do dia 14 — em UTC dava 1 (a das 21h30) ou contava a do dia 15');
  assert.strictEqual(await lista('2026-12-15T12:00:00Z'), 1, 'a /lista na manhã do dia 15: só a do dia 15 (em UTC contava também a da noite do dia 14)');
  assert.strictEqual(await lista('2026-12-14T02:40:00Z'), 1, 'a /lista às 23h40 do dia 13: só a do dia 13 (em UTC já contava a das 14h do dia 14)');

  /* ═══ C — o Histórico do painel usa a MESMA conta (o dia de São Paulo): o hDiaSP de verdade, no navegador de mentira ═══ */
  const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
  const i = html.indexOf('const hDiaSP = iso =>');
  assert.ok(i > 0, 'não achei o hDiaSP do painel');
  const hDiaSP = vm.runInNewContext(html.slice(i, html.indexOf('\n', i)) + '\nhDiaSP', { Date, String });
  for (const c of Object.values(CONF)) if (c && c.conferido_em && diaSP(c.conferido_em)) assert.strictEqual(hDiaSP(c.conferido_em), diaSP(c.conferido_em), 'o Histórico e o contador dão o mesmo dia pra ' + c.conferido_em);

  _fim = true;
  console.log('ok — "finalizados hoje" pelo dia do galpão (São Paulo): vira à meia-noite de Brasília, não às 21h; a /lista de produção com o relógio fixado; o mesmo dia do 🕘 Histórico');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
