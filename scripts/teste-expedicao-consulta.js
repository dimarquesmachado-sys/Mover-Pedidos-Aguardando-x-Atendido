'use strict';
/* 28/11 — "ESSE PEDIDO SAIU DO GALPÃO?" perguntado ao app de Expedição (lib/checkout/expedicao-consulta), o código de produção.
   A. sem url/chave válidas a peça não existe (null) — e a fábrica segue sem ela;
   B. a leitura do contrato: expedido / nao_expedido / desconhecido / nao_sei — só os dois primeiros decidem;
   C. falha de rede, resposta torta, redirecionamento, prazo: "nao_sei", nunca rejeita, a chave nunca vaza;
   D. lotes de 20, ids tortos fora, e a guarda de 2 min só do que DECIDE;
   E. a fábrica liga a peça pelas envs EXPEDICAO_URL_<EMPRESA> + EXPEDICAO_KEY_<EMPRESA>. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const E = require('../lib/checkout/expedicao-consulta');
let _chegouAoFim = false;
process.on('exit', (c) => { if (!_chegouAoFim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A ═══ */
  for (const o of [undefined, {}, { url: 'https://exp.test' }, { chave: 'k' }, { url: 'http://exp.test', chave: 'k' }, { url: 'nada', chave: 'k' }, { url: 'https://u:s@exp.test', chave: 'k' }, { url: 'https://exp.test', chave: '   ' }])
    assert.strictEqual(E.criar(o), null, JSON.stringify(o || null));
  assert.strictEqual(E.urlValida('https://exp.test/base//'), 'https://exp.test/base');

  /* ═══ B ═══ */
  const P = (extra) => Object.assign({ conhecido: true, status: 'pendente', coletado: false, coletado_em: null, bipado: false }, extra);
  for (const [p, quer] of [[P(), 'nao_expedido'], [P({ bipado: true }), 'expedido'], [P({ status: 'coletado', coletado: true }), 'expedido'], [P({ status: 'coletado' }), 'expedido'],
    [P({ conhecido: false, status: null }), 'desconhecido'], [P({ status: 'problema' }), 'nao_sei'], [P({ status: null }), 'nao_sei'], [P({ bipado: undefined }), 'nao_sei'], [P({ coletado: undefined }), 'nao_sei'],
    [P({ conhecido: 'sim' }), 'nao_sei'], [null, 'nao_sei'], ['x', 'nao_sei'], [{}, 'nao_sei']]) assert.strictEqual(E.estadoDe(p), quer, JSON.stringify(p));

  /* ═══ C / D ═══ */
  const mundo = (resp) => { const idas = []; let t = 1e6;
    const c = E.criar({ url: 'https://exp.test/', chave: 'seg redo&1', agora: () => t, fetch: async (u, op) => { idas.push([u, op]); const r = typeof resp === 'function' ? resp(u) : resp; if (r === 'ESTOURA') throw new Error('rede fora seg redo&1'); return r; } });
    return { c, idas, passa: (ms) => { t += ms; } }; };
  const ok = (pedidos) => ({ status: 200, json: async () => ({ ok: true, pedidos }) });
  let m = mundo(ok({ 11: P(), 12: P({ bipado: true }), 13: P({ conhecido: false, status: null }) }));
  let r = await m.c.consultar(['11', 12, '13', '14', 'abc', '', null, '11']);
  assert.deepStrictEqual(r, { 11: 'nao_expedido', 12: 'expedido', 13: 'desconhecido', 14: 'nao_sei' }, 'o que não veio na resposta é "não sei"; id torto nem é perguntado');
  assert.strictEqual(m.idas.length, 1); assert.strictEqual(m.idas[0][0], 'https://exp.test/info/expedido?ids=11,12,13,14&k=seg%20redo%261'); assert.strictEqual(m.idas[0][1].redirect, 'manual');
  /* a guarda: o que DECIDIU não é perguntado de novo por 2 min; "não sei"/"desconhecido" são */
  r = await m.c.consultar(['11', '12', '13', '14']); assert.deepStrictEqual([m.idas.length, m.idas[1][0].includes('ids=13,14&')], [2, true]);
  m.passa(2 * 60 * 1000); await m.c.consultar(['11']); assert.strictEqual(m.idas.length, 3, 'passou a guarda: pergunta de novo');
  /* fresco: ignora a guarda — bipou depois de a lista carregar, a ação fiscal tem que ver */
  { let estado = P(); m = mundo(() => ok({ 11: estado })); await m.c.consultar(['11']); estado = P({ bipado: true });
    assert.deepStrictEqual(await m.c.consultar(['11']), { 11: 'nao_expedido' }, 'a lista usa a guarda');
    assert.deepStrictEqual(await m.c.consultar(['11'], { fresco: true }), { 11: 'expedido' }, 'fresco pergunta de novo'); assert.strictEqual(m.idas.length, 2); }
  /* lotes de 20 */
  m = mundo((u) => { const ids = /ids=([\d,]+)/.exec(u)[1].split(','); const o = {}; ids.forEach((i) => { o[i] = P(); }); return ok(o); });
  r = await m.c.consultar(Array.from({ length: 45 }, (_, i) => 100 + i)); assert.deepStrictEqual([m.idas.length, Object.keys(r).length, new Set(Object.values(r)).size], [3, 45, 1]);
  assert.deepStrictEqual(m.idas.map((x) => /ids=([\d,]+)/.exec(x[0])[1].split(',').length), [20, 20, 5]);
  /* nada pra perguntar: nenhuma ida */
  m = mundo(ok({})); assert.deepStrictEqual([await m.c.consultar([]), await m.c.consultar(['x']), m.idas.length], [{}, {}, 0]);
  /* tudo que dá errado vira "não sei" */
  for (const resp of ['ESTOURA', null, { status: 500, json: async () => ({ ok: true, pedidos: { 11: P() } }) }, { status: 302, json: async () => ({ ok: true, pedidos: { 11: P({ bipado: true }) } }) },
    { status: 200, json: async () => { throw new Error('html'); } }, { status: 200, json: async () => ({ ok: false, pedidos: { 11: P() } }) }, { status: 200, json: async () => ({ ok: true, pedidos: [P()] }) }, { status: 200, json: async () => ({ ok: true }) }, { status: 200, json: async () => null }]) {
    m = mundo(resp); r = await m.c.consultar(['11']); assert.deepStrictEqual(r, { 11: 'nao_sei' }); assert.ok(!/seg redo/.test(JSON.stringify(r)));
    /* e não fica guardado: a próxima pergunta de novo */
    await m.c.consultar(['11']); assert.strictEqual(m.idas.length, 2);
  }
  /* prazo: a ida pendurada é abortada */
  { let abortou = false; const c = E.criar({ url: 'https://exp.test', chave: 'k', prazoMs: 30, fetch: (u, op) => new Promise((_, no) => { op.signal.addEventListener('abort', () => { abortou = true; no(new Error('abort')); }); }) });
    r = await c.consultar(['11']); assert.deepStrictEqual([r, abortou], [{ 11: 'nao_sei' }, true]); }

  /* ═══ E. a fábrica ═══ */
  const fab = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/fabrica-rotas-painel.js'), 'utf8');
  assert.ok(fab.includes("const _expedicaoCanc = require('./expedicao-consulta').criar({ url: process.env['EXPEDICAO_URL_' + String(EMPRESA).toUpperCase()], chave: process.env['EXPEDICAO_KEY_' + String(EMPRESA).toUpperCase()] });"), 'a fábrica liga a peça pelas envs da empresa');
  /* 29/11: a MESMA peça vai pra rota e pra vigia dos cancelados */
  assert.ok(fab.includes('        expedicao: _expedicaoCanc,\n') && fab.includes("lerConferidos: () => readJson(CONFERIDOS_FILE, {}), expedicao: _expedicaoCanc || undefined,"), 'a rota e a vigia recebem a peça');

  _chegouAoFim = true;
  console.log('ok — consulta ao Expedição: só "bipado/entregue" e "estava lá, pendente, sem bipe" decidem; falha, resposta torta, redirecionamento e prazo viram "não sei" (nunca rejeita, a chave não vaza); lotes de 20; guarda de 2 min só do que decide');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
