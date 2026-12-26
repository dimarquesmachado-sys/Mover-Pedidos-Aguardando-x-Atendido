'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 29/11 — TOOLBOX 2.1.24: OCORRÊNCIA NO HISTÓRICO DO PEDIDO DE VENDA DO BLING ("OK - … - via Checkout Offline").
   A chamada é a que a janela "Ocorrências" do Bling faz (capturada pelo dono em 29/11): adicionarOcorrenciaVenda.
   Aqui o bg-devolucoes.js e o ct-devolucoes.js REAIS rodam num `chrome` simulado. Prova:
   A. o corpo é o da captura (xajax, xjxobj com idOrigem/data/hora/ocorrencia/situacao 12-2-Cancelado/enviarEmail…, "true"),
      com data e hora de São Paulo e o texto escapado;
   B. "anotou" só quando a resposta traz a ocorrência com o mesmo texto e a situação 12; erro, login, lista sem ela,
      HTTP ≠ 200, nada → "não anotou", com o motivo;
   C. só na situação Cancelado PADRÃO (12); personalizada não sai daqui; sem aba do www.bling acordada, idem;
   D. a aba NÃO é ativada; a chamada roda nela (relativa, POST, com a sessão);
   E. a ponte da página do checkout (GOOD_BRIDGE_OCORRENCIA) leva e traz; a versão é a 2.1.24. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'bg-devolucoes.js'), 'utf8');
const AGORA = Date.parse('2026-11-29T10:39:20Z');   /* 07:39 em São Paulo */
let _chegouAoFim = false;
process.on('exit', (c) => { if (!_chegouAoFim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

function montar(op) {
  op = op || {};
  const o = { exec: [], ativou: 0 };
  const listeners = [];
  const DataFalsa = class extends Date { constructor(...a) { if (a.length) super(...a); else super(AGORA); } static now() { return AGORA; } };
  const chrome = {
    runtime: { onMessage: { addListener: (fn) => listeners.push(fn) }, onInstalled: { addListener() {} }, sendMessage: async () => ({}), id: 'ext', getManifest: () => ({ version: 'teste' }) },
    webRequest: { onSendHeaders: { addListener() {} }, onBeforeSendHeaders: { addListener() {} } },
    storage: { session: { get: async () => ({}), set: async () => {} }, local: { get: async () => ({}), set: async () => {} } },
    tabs: { query: async (q) => { o.query = q; return op.abas === undefined ? [{ id: 7, url: 'https://www.bling.com.br/vendas.php', status: 'complete', windowId: 1 }] : op.abas; }, update: async () => { o.ativou++; }, get: async () => ({ id: 7 }) },
    windows: { update: async () => { o.ativou++; } },
    scripting: { executeScript: async (opts) => { o.exec.push(opts); if (op.exec === 'ESTOURA') throw new Error('Cannot access contents'); if (op.exec === 'MUDO') return new Promise(() => {}); return [{ result: typeof op.pagina === 'function' ? op.pagina(opts.args[0]) : op.pagina }]; } },
  };
  const ctx = { chrome, console: { log() {}, warn() {}, error() {} }, Date: DataFalsa, Intl, String, Number, JSON, Promise, Map, Set, Math, Array, Object, Error, URL, encodeURIComponent, decodeURIComponent,
    setTimeout: (fn, ms) => setTimeout(fn, ms > 1000 ? 30 : ms), clearTimeout, fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }) };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'tb-empresas.js'), 'utf8'), ctx); vm.runInContext(SRC, ctx);
  o.ctx = ctx;
  o.pedir = (payload) => new Promise((resolve) => { for (const l of listeners) { if (l({ tipo: 'BLING_OCORRENCIA_ADICIONAR', payload }, { tab: { id: 1 } }, resolve) === true) return; } resolve('NINGUÉM'); });
  return o;
}
const TXT = 'OK - NF 131255 cancelada - pedido 125646 - via Checkout Offline';
const RESP = (lista) => ({ status: 200, texto: JSON.stringify({ ocorrencias: lista }) });
const ITEM = (texto, sid) => ({ data: '29/11/2026', hora: '07:39', ocorrencia: texto, usuario: 'magisol', situacao: { id: String(sid || 12), nome: 'Cancelado' }, id: '19282182765' });
const desfaz = (corpo) => { const r = {}; corpo.split('&').forEach((par) => { const i = par.indexOf('='); const k = par.slice(0, i), v = decodeURIComponent(par.slice(i + 1)); (r[k] = r[k] || []).push(v); }); return r; };

(async () => {
  /* ═══ A + D: o corpo e a chamada ═══ */
  let t = montar({ pagina: RESP([ITEM(TXT), ITEM('teste 456')]) });
  let r = await t.pedir({ idPedido: '27536712940', texto: '  ' + TXT + '\n', situacaoId: 12 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r)), { ok: true });
  assert.strictEqual(t.exec.length, 1); const ex = t.exec[0];
  assert.deepStrictEqual(JSON.parse(JSON.stringify([ex.target, ex.args[0].url, t.ativou])), [{ tabId: 7 }, '/services/vendas.server.php?f=adicionarOcorrenciaVenda', 0], 'roda na aba do Bling, relativo, SEM ativar a aba');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.query)), { url: 'https://www.bling.com.br/*' });
  const c = desfaz(ex.args[0].corpo);
  assert.deepStrictEqual(c.xajax, ['#services\\vendas\\#adicionarOcorrenciaVenda']); assert.deepStrictEqual(c.xajaxr, [String(AGORA)]);
  assert.deepStrictEqual(c['xajaxargs[]'], ['<xjxobj><e><k>idOrigem</k><v>27536712940</v></e><e><k>data</k><v>29/11/2026</v></e><e><k>hora</k><v>07:39</v></e><e><k>ocorrencia</k><v>' + TXT + '</v></e><e><k>situacao</k><v><xjxobj><e><k>id</k><v>12</v></e><e><k>valor</k><v>2</v></e><e><k>nome</k><v>Cancelado</v></e></xjxobj></v></e><e><k>enviarEmail</k><v>undefined</v></e><e><k>assunto</k><v>undefined</v></e><e><k>mensagem</k><v>undefined</v></e><e><k>enviarEmailVendedor</k><v>undefined</v></e></xjxobj>', 'true'], 'o corpo da captura do dono');
  /* texto com < & > é escapado (não quebra o xjxobj) */
  t = montar({ pagina: RESP([ITEM('a <b> & c')]) }); r = await t.pedir({ idPedido: '27536712940', texto: 'a <b> & c', situacaoId: 12 });
  assert.ok(r.ok && /<v>a &lt;b&gt; &amp; c<\/v>/.test(desfaz(t.exec[0].args[0].corpo)['xajaxargs[]'][0]));
  /* data e hora de São Paulo na virada do dia (UTC já é 30/11) */
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.ctx.ocorrDataHora(Date.parse('2026-11-30T02:05:00Z')))), { data: '29/11/2026', hora: '23:05' });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.ctx.ocorrDataHora(Date.parse('2026-12-01T03:00:00Z')))), { data: '01/12/2026', hora: '00:00' });

  /* ═══ B: a leitura da resposta ═══ */
  for (const [pag, codigo] of [[RESP([ITEM('teste 456')]), 'FALHA'], [RESP([ITEM(TXT, 7259)]), 'FALHA'], [{ status: 200, texto: '{"errors":[{"message":"Sem permissão"}]}' }, 'FALHA'], [{ status: 200, texto: '{"errors":[]}' }, 'FALHA'],
    [{ status: 200, texto: '<html><title>Bling - Login</title><form>Entrar</form></html>' }, 'NAO_LOGADO'], [{ status: 500, texto: '' }, 'FALHA'], [{ status: 500, texto: JSON.stringify({ ocorrencias: [ITEM(TXT)] }) }, 'FALHA'], [{ status: 302, texto: JSON.stringify({ ocorrencias: [ITEM(TXT)] }) }, 'FALHA'], [{ status: 200, texto: 'xx' }, 'FALHA'], [{ status: 0, texto: '', erro: 'Failed to fetch' }, 'FALHA'], [null, 'FALHA'], [RESP('x'), 'FALHA']]) {
    t = montar({ pagina: pag }); r = await t.pedir({ idPedido: '27536712940', texto: TXT, situacaoId: 12 });
    assert.deepStrictEqual([r.ok, r.codigo, typeof r.erro], [false, codigo, 'string'], JSON.stringify(pag).slice(0, 90)); }
  t = montar({ pagina: { status: 200, texto: '{"errors":[{"message":"Sem permissão"}]}' } }); r = await t.pedir({ idPedido: '27536712940', texto: TXT, situacaoId: 12 }); assert.ok(/Sem permissão/.test(r.erro));

  /* ═══ C: só na Cancelado padrão; sem aba; entradas tortas ═══ */
  for (const sid of [15, 7259, '', null, 'x', 9]) { t = montar({ pagina: RESP([ITEM(TXT)]) }); r = await t.pedir({ idPedido: '27536712940', texto: TXT, situacaoId: sid }); assert.deepStrictEqual([r.ok, r.codigo, t.exec.length], [false, 'SITUACAO', 0], String(sid)); }
  for (const abas of [[], [{ id: 7, url: 'https://www.bling.com.br/x', discarded: true }], null]) { t = montar({ abas, pagina: RESP([ITEM(TXT)]) }); r = await t.pedir({ idPedido: '27536712940', texto: TXT, situacaoId: 12 }); assert.deepStrictEqual([r.ok, r.codigo, t.exec.length], [false, 'SEM_ABA', 0], JSON.stringify(abas)); }
  t = montar({ abas: [{ id: 3, url: 'https://www.bling.com.br/a', discarded: true }, { id: 9, url: 'https://www.bling.com.br/b', status: 'loading' }], pagina: RESP([ITEM(TXT)]) }); r = await t.pedir({ idPedido: '27536712940', texto: TXT, situacaoId: 12 }); assert.deepStrictEqual([r.ok, t.exec[0].target.tabId], [true, 9], 'a aba acordada');
  for (const p of [{ idPedido: '123', texto: TXT, situacaoId: 12 }, { idPedido: '27536712940;x', texto: TXT, situacaoId: 12 }, { idPedido: '27536712940', texto: '  ', situacaoId: 12 }, { idPedido: '27536712940', texto: 'z'.repeat(201), situacaoId: 12 }, null]) {
    t = montar({ pagina: RESP([ITEM(TXT)]) }); r = await t.pedir(p); assert.deepStrictEqual([r.ok, t.exec.length], [false, 0], JSON.stringify(p)); }
  t = montar({ exec: 'ESTOURA' }); r = await t.pedir({ idPedido: '27536712940', texto: TXT, situacaoId: 12 }); assert.deepStrictEqual([r.ok, r.codigo], [false, 'FALHA']);
  t = montar({ exec: 'MUDO' }); r = await t.pedir({ idPedido: '27536712940', texto: TXT, situacaoId: 12 }); assert.deepStrictEqual([r.ok, r.codigo], [false, 'TIMEOUT']);

  /* ═══ D: o que roda NA aba (a função de produção, num fetch de mentira) ═══ */
  { const idas = []; const pag = { fetch: async (u, opt) => { idas.push([u, opt]); return { status: 200, text: async () => '{"ocorrencias":[]}' }; }, AbortController, setTimeout, clearTimeout, String };
    vm.createContext(pag); vm.runInContext(t.ctx.ocorrenciaNaPagina.toString(), pag);
    const rr = await pag.ocorrenciaNaPagina({ url: '/services/vendas.server.php?f=adicionarOcorrenciaVenda', corpo: 'C', prazoMs: 1000 });
    assert.deepStrictEqual([rr.status, rr.texto, idas[0][0], idas[0][1].method, idas[0][1].credentials, idas[0][1].body, idas[0][1].headers['X-Requested-With']], [200, '{"ocorrencias":[]}', '/services/vendas.server.php?f=adicionarOcorrenciaVenda', 'POST', 'include', 'C', 'XMLHttpRequest']);
    pag.fetch = async () => { throw new Error('rede'); }; const r2 = await pag.ocorrenciaNaPagina({ url: '/x', corpo: '', prazoMs: 1000 }); assert.deepStrictEqual([r2.status, /rede/.test(r2.erro)], [0, true]); }

  /* ═══ E: a ponte da página do checkout e a versão ═══ */
  { const posts = [], ouvintes = [];
    const win = { addEventListener: (k, f) => ouvintes.push(f), postMessage: (m) => posts.push(m) };
    const env = { window: win, console: { log() {} }, setTimeout, Promise, String,
      chrome: { runtime: { id: 'ext', sendMessage: async (m) => { posts.push({ paraFundo: m }); return { ok: true }; } } } };
    win.tbSinalDeVida = null; env.tbSinalDeVida = null; vm.createContext(env); vm.runInContext(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'ct-devolucoes.js'), 'utf8'), env);
    const ev = { source: win, data: { tipo: 'GOOD_BRIDGE_OCORRENCIA', requisicaoId: 'r1', payload: { idPedido: '1', texto: 'x', situacaoId: 12 } } };
    for (const f of ouvintes) await f(ev);
    await new Promise((ok) => setTimeout(ok, 20));
    assert.ok(posts.some((p) => p.paraFundo && p.paraFundo.tipo === 'BLING_OCORRENCIA_ADICIONAR' && p.paraFundo.payload.idPedido === '1'), 'leva pro fundo');
    assert.ok(posts.some((p) => p.tipo === 'GOOD_BRIDGE_RESPOSTA' && p.requisicaoId === 'r1' && p.ok === true), 'traz a resposta: ' + JSON.stringify(posts).slice(0, 300)); }
  /* o fundo diz que não deu: a ponte traz o "não", com o código e o motivo (nunca inventa sucesso) */
  for (const resp of [{ ok: false, codigo: 'SITUACAO', erro: 'personalizada' }, null, { ok: 'sim' }]) {
    const posts = [], ouvintes = [];
    const win = { addEventListener: (k, f) => ouvintes.push(f), postMessage: (m) => posts.push(m) };
    const env = { window: win, console: { log() {} }, setTimeout: (f2, ms) => setTimeout(f2, ms > 1000 ? 5 : ms), Promise, String, chrome: { runtime: { id: 'ext', sendMessage: async () => resp } } };
    vm.createContext(env); vm.runInContext(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'ct-devolucoes.js'), 'utf8'), env);
    for (const f of ouvintes) await f({ source: win, data: { tipo: 'GOOD_BRIDGE_OCORRENCIA', requisicaoId: 'r2', payload: {} } });
    await new Promise((ok) => setTimeout(ok, 30));
    const volta = posts.find((p) => p.tipo === 'GOOD_BRIDGE_RESPOSTA' && p.requisicaoId === 'r2');
    assert.ok(volta && volta.ok === false && (resp && resp.codigo ? volta.codigo === 'SITUACAO' && volta.erro === 'personalizada' : true), JSON.stringify(resp) + ' → ' + JSON.stringify(volta)); }
  /* 30/11: a 2.1.25 trouxe a pesquisa nas listas do Bling — a ocorrência vale da 2.1.24 em diante */
  { const v = JSON.parse(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'manifest.json'), 'utf8')).version.split('.').map(Number);
    assert.ok(v[0] > 2 || (v[0] === 2 && (v[1] > 1 || (v[1] === 1 && v[2] >= 24))), 'a Toolbox voltou pra antes da 2.1.24: ' + v.join('.')); }
  /* o PONG diz a versão da Toolbox e que ela sabe anotar a ocorrência (o checkout pergunta antes de pedir) */
  { const posts = [], ouvintes = [];
    const win = { addEventListener: (k, f) => ouvintes.push(f), postMessage: (m) => posts.push(m) };
    const env = { window: win, console: { log() {} }, setTimeout, Promise, String, chrome: { runtime: { id: 'ext', getManifest: () => ({ version: '2.1.24' }), sendMessage: async () => ({}) } } };
    vm.createContext(env); vm.runInContext(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'ct-devolucoes.js'), 'utf8'), env);
    for (const f of ouvintes) await f({ source: win, data: { tipo: 'GOOD_BRIDGE_PING' } });
    const pong = posts.find((p) => p.tipo === 'GOOD_BRIDGE_PONG');
    assert.ok(pong && pong.toolbox === '2.1.24' && pong.ocorrencia === true, JSON.stringify(pong)); }

  _chegouAoFim = true;
  console.log('ok — Toolbox 2.1.24: ocorrência no histórico do pedido do Bling com o corpo da captura (data/hora de São Paulo), só na Cancelado padrão, sem ativar a aba; "anotou" só com a ocorrência na resposta; a ponte do checkout leva e traz');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
