'use strict';
/* 28/11 — "ESSE PEDIDO SAIU DO GALPÃO?" perguntado ao app de Expedição (lib/checkout/expedicao-consulta), o código de produção.
   A. sem url/chave válidas a peça não existe (null) — e a fábrica segue sem ela;
   B. a leitura do contrato: expedido / nao_expedido / desconhecido / nao_sei — só os dois primeiros decidem;
      (13/12 — Codex, revisão de 13/12, item 2.3: bipado não é entregue) o bipe num lote que o Expedição DIZ estar aberto
      (`lote_fechado: false`) é `lote_aberto` — e só o `false` dito por ele: o Expedição de antes do campo continua lido como sempre;
   C. falha de rede, resposta torta, redirecionamento, prazo: "nao_sei", nunca rejeita, a chave nunca vaza;
   D. lotes de 20, ids tortos fora, e a guarda de 2 min só do que DECIDE — e (Codex #1282) a resposta nova que não decide tira da
      guarda a de antes (a pergunta sem resposta, não);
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
    [P({ conhecido: false, status: null }), 'desconhecido'], [P({ status: 'problema' }), 'retido'], [P({ status: null }), 'nao_sei'], [P({ bipado: undefined }), 'nao_sei'], [P({ coletado: undefined }), 'nao_sei'],
    [P({ conhecido: 'sim' }), 'nao_sei'], [null, 'nao_sei'], ['x', 'nao_sei'], [{}, 'nao_sei']]) assert.strictEqual(E.estadoDe(p), quer, JSON.stringify(p));
  /* (13/12 — item 2.3) BIPADO NÃO É ENTREGUE: o lote do bipe ainda aberto é `lote_aberto`; fechado, coletado, ou sem o Expedição dizer do
     lote (o de antes do campo — e o que não é `false` de verdade), expedido como sempre; sem bipe, o campo não muda nada */
  for (const [p, quer] of [[P({ bipado: true, lote_fechado: false }), 'lote_aberto'], [P({ bipado: true, lote_fechado: false, status: 'problema' }), 'retido'],
    [P({ bipado: true, lote_fechado: true }), 'expedido'], [P({ bipado: true, lote_fechado: null }), 'expedido'], [P({ bipado: true, lote_fechado: undefined }), 'expedido'],
    [P({ bipado: true, lote_fechado: 'false' }), 'expedido'], [P({ bipado: true, lote_fechado: 0 }), 'expedido'],
    [P({ bipado: true, lote_fechado: false, status: 'coletado', coletado: true }), 'lote_aberto'], [P({ bipado: true, lote_fechado: false, status: 'coletado' }), 'lote_aberto'],   /* (15/12, A195: o lote aberto passa na frente do coletado) */
    [P({ bipado: false, lote_fechado: false }), 'nao_expedido'], [P({ bipado: false, lote_fechado: true }), 'nao_expedido'],
    [P({ conhecido: false, status: null, bipado: true, lote_fechado: false }), 'lote_aberto']]) assert.strictEqual(E.estadoDe(p), quer, JSON.stringify(p));
  /* (15/12 — item E2 da conferência do Codex: A195, A200, A201) o contrato novo do Expedição: `ciclo`, `retido`, `vinculo_incerto` */
  const N = (extra) => P(Object.assign({ ciclo: '2026-12-15', retido: false, bipes_de_antes: 0 }, extra));
  for (const [p, quer, por] of [
    [N({ status: 'problema', bipado: true, lote_fechado: true }), 'retido', 'A200: o pacote com problema no lote fechado não é entregue'],
    [N({ retido: true, bipado: true, lote_fechado: true }), 'retido', 'retido dito pelo Expedição'],
    [N({ bipado: true, lote_fechado: false, bipes_de_antes: 1 }), 'lote_aberto', 'A201: o lote fechado de ontem não decide — o bipe de hoje está aberto'],
    [N({ bipado: false, lote_fechado: null, bipes_de_antes: 1 }), 'nao_expedido', 'A201: retirado o de hoje, pendente sem bipe'],
    [N({ status: 'coletado', coletado: true, bipado: true, lote_fechado: true }), 'expedido', 'coletado com o lote do ciclo fechado'],
    [N({ status: 'coletado', coletado: true, bipado: false, lote_fechado: null }), 'nao_sei', 'coletado sem o lote do ciclo: incerteza'],
    [N({ status: 'coletado', coletado: true, bipado: true, lote_fechado: false }), 'lote_aberto', 'A195: coletado com o lote aberto'],
    [P({ vinculo_incerto: true, bipado: true, lote_fechado: true }), 'nao_sei', 'sem o vínculo do ciclo: incerteza'],
    [N({ bipado: true, lote_fechado: true }), 'expedido', 'bipado no lote fechado do ciclo']]) assert.strictEqual(E.estadoDe(p), quer, por);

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
  /* (13/12) `lote_aberto` é passageiro (o lote fecha, ou o pacote sai dele): não entra na guarda — a pergunta seguinte vai de novo */
  { let estado = P({ bipado: true, lote_fechado: false }); m = mundo(() => ok({ 11: estado }));
    assert.deepStrictEqual(await m.c.consultar(['11']), { 11: 'lote_aberto' });
    estado = P({ bipado: false, lote_fechado: null });   /* (tiraram do lote) */
    assert.deepStrictEqual([await m.c.consultar(['11']), m.idas.length], [{ 11: 'nao_expedido' }, 2], 'perguntou de novo, sem esperar a guarda'); }
  /* (13/12, Codex) a guarda velha (`nao_expedido`) não sobrevive a uma resposta fresca `lote_aberto`: a consulta comum seguinte pergunta de novo */
  { let estado = P(); m = mundo(() => ok({ 11: estado }));
    assert.deepStrictEqual(await m.c.consultar(['11']), { 11: 'nao_expedido' });
    estado = P({ bipado: true, lote_fechado: false });
    assert.deepStrictEqual(await m.c.consultar(['11'], { fresco: true }), { 11: 'lote_aberto' });
    assert.deepStrictEqual([await m.c.consultar(['11']), m.idas.length], [{ 11: 'lote_aberto' }, 3], 'não devolveu o nao_expedido velho'); }
  /* (13/12, Codex #1282) A RESPOSTA NOVA TIRA DA GUARDA A DE ANTES: a lista guardou "não saiu"; o pacote foi bipado num lote aberto e o
     tratar (fresco) viu `lote_aberto` — a lista seguinte tem que PERGUNTAR de novo (antes: devolvia o "não saiu" guardado por até 2
     min, sem o aviso de tirar do lote). O mesmo pra qualquer resposta do Expedição que não decide: "nunca vi" e o estado que não sei
     ler também tiram a de antes; só a pergunta que NÃO teve resposta (falha) deixa a guarda como está */
  for (const [depois, quer, porque] of [[P({ bipado: true, lote_fechado: false }), 'lote_aberto', 'bipado num lote aberto'], [P({ conhecido: false, status: null }), 'desconhecido', 'o Expedição não conhece mais'],
    [P({ status: 'problema' }), 'retido', 'respondeu retido (15/12: o problema)'], [P({ status: 'esquisito' }), 'nao_sei', 'respondeu um estado que não sei ler']]) {
    for (const antes of [P(), P({ bipado: true })]) {   /* (guardado "não saiu", e guardado "saiu") */
      let estado = antes; m = mundo(() => ok({ 11: estado }));
      const guardado = (await m.c.consultar(['11']))[11];
      estado = depois;
      assert.deepStrictEqual([await m.c.consultar(['11']), await m.c.consultar(['11'], { fresco: true }), m.idas.length], [{ 11: guardado }, { 11: quer }, 2], porque + ': a lista usava a guarda; o fresco viu o de agora');
      assert.deepStrictEqual([await m.c.consultar(['11']), m.idas.length], [{ 11: quer }, 3], porque + ': a pergunta seguinte vai de novo (a guarda de antes saiu) — era ' + guardado);
    }
  }
  /* 01/01/2027 (auditoria do GPT, GW04) — O RETIDO QUE APARECIA COMO EXPEDIDO: o lote chegou na Expedição e o pacote ainda não (pendente, lote
     fechado): "expedido" — e ficava guardado 2 min, com o pacote já lá como problema. O expedido do pacote não coletado não entra na guarda;
     o do coletado entra; o "não saiu" guardado antes sai */
  { let estado = N({ bipado: true, lote_fechado: true }); m = mundo(() => ok({ 11: estado }));
    assert.deepStrictEqual(await m.c.consultar(['11']), { 11: 'expedido' });
    estado = N({ status: 'problema', bipado: true, lote_fechado: true });
    assert.deepStrictEqual([await m.c.consultar(['11']), m.idas.length], [{ 11: 'retido' }, 2], '⚠️ GW04 — a lista seguinte já vê o retido, sem esperar 2 min');
    estado = N({ status: 'coletado', coletado: true, bipado: true, lote_fechado: true }); await m.c.consultar(['11']);
    assert.deepStrictEqual([await m.c.consultar(['11']), m.idas.length], [{ 11: 'expedido' }, 3], 'o coletado decide: fica na guarda');
    estado = N({}); m = mundo(() => ok({ 11: estado })); await m.c.consultar(['11']); estado = N({ bipado: true, lote_fechado: true });
    assert.deepStrictEqual([await m.c.consultar(['11'], { fresco: true }), await m.c.consultar(['11']), m.idas.length], [{ 11: 'expedido' }, { 11: 'expedido' }, 3], 'o "não saiu" de antes não volta a responder'); }
  /* a pergunta SEM resposta (rede fora, resposta torta, o id que não veio): não é notícia nova — a guarda de antes continua valendo */
  { let resp = ok({ 11: P() }); m = mundo(() => resp); await m.c.consultar(['11']);
    for (const semResposta of ['ESTOURA', { status: 500, json: async () => ({}) }, ok({ 12: P({ bipado: true }) })]) {
      resp = semResposta;
      assert.deepStrictEqual(await m.c.consultar(['11'], { fresco: true }), { 11: 'nao_sei' });
      const n = m.idas.length; assert.deepStrictEqual([await m.c.consultar(['11']), m.idas.length - n], [{ 11: 'nao_expedido' }, 0], 'sem resposta: a lista segue com a guarda'); }
    /* e a resposta que DECIDE troca a guarda pela nova */
    resp = ok({ 11: P({ bipado: true }) });
    assert.deepStrictEqual(await m.c.consultar(['11'], { fresco: true }), { 11: 'expedido' });
    const n = m.idas.length; assert.deepStrictEqual([await m.c.consultar(['11']), m.idas.length - n], [{ 11: 'expedido' }, 0], 'a que decide: guardada no lugar da de antes'); }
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
  console.log('ok — consulta ao Expedição: só "bipado/entregue", "bipado num lote ainda aberto" (quando o Expedição diz do lote) e "estava lá, pendente, sem bipe" decidem; falha, resposta torta, redirecionamento e prazo viram "não sei" (nunca rejeita, a chave não vaza); lotes de 20; guarda de 2 min só do que decide, e a resposta nova que não decide tira a de antes');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
