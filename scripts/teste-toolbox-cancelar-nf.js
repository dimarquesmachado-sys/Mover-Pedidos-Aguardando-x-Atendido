'use strict';
/* 11/12 — TOOLBOX 2.1.27: CANCELAR A NF-e NO BLING (o 🚫 Cancelar NF dos avisos de venda cancelada do checkout).
   A tela do Bling cancela por duas chamadas xajax (capturadas pelo dono em 11/12, NF 006780 da AMB): getEnvelopeCancelamento
   (devolve o evento JÁ ASSINADO dentro de callbackJaAssinadoCancelamento(id, '<evento…>', '', false)) e cancelarNFe (o evento
   em base64; responde { sucesso, erros, xml: <retEvento> com o cStat }). Aqui o bg-devolucoes.js e o ct-devolucoes.js REAIS
   rodam num `chrome` simulado; a função que roda NA aba roda sozinha (auto-contida) num fetch de mentira. Prova:
   A. o que roda na aba: os dois corpos são os da captura; o base64 é o evento do envelope; o envelope só segue se for o de
      CANCELAMENTO (110111) DESTA nota com ESTA justificativa (e sem barra invertida); login, HTTP ≠ 200, rede, resposta sem
      envelope → para ANTES de pedir o cancelamento; o resultado nunca leva o envelope nem o certificado;
   B. a leitura: 135 e 155 cancelaram; sucesso false ou outro cStat → RECUSADA com o motivo; a resposta do cancelamento que não
      veio (rede, HTTP, ilegível) → TALVEZ (o checkout confere no Bling); antes do pedido → nada_enviado;
   C. o fundo: entradas tortas e sem aba do Bling não rodam nada; a justificativa vai sem acento (15 a 255); a aba não é
      ativada; a aba que estoura ou não responde;
   D. a ponte da página do checkout (GOOD_BRIDGE_CANCELAR_NF) leva e traz; o PONG diz cancelar_nf; a versão é a 2.1.27. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'bg-devolucoes.js'), 'utf8');
let _chegouAoFim = false;
process.on('exit', (c) => { if (!_chegouAoFim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

function montar(op) {
  op = op || {};
  const o = { exec: [], ativou: 0 };
  const listeners = [];
  const chrome = {
    runtime: { onMessage: { addListener: (fn) => listeners.push(fn) }, onInstalled: { addListener() {} }, sendMessage: async () => ({}), id: 'ext', getManifest: () => ({ version: 'teste' }) },
    webRequest: { onSendHeaders: { addListener() {} }, onBeforeSendHeaders: { addListener() {} } },
    storage: { session: { get: async () => ({}), set: async () => {} }, local: { get: async () => ({}), set: async () => {} } },
    tabs: { query: async (q) => { o.query = q; return op.abas === undefined ? [{ id: 7, url: 'https://www.bling.com.br/notas.fiscais.php', status: 'complete', windowId: 1 }] : op.abas; }, update: async () => { o.ativou++; }, get: async () => ({ id: 7 }) },
    windows: { update: async () => { o.ativou++; } },
    scripting: { executeScript: async (opts) => { o.exec.push(opts); if (op.exec === 'ESTOURA') throw new Error('Cannot access contents'); if (op.exec === 'MUDO') return new Promise(() => {}); return [{ result: op.pagina }]; } },
  };
  const ctx = { chrome, console: { log() {}, warn() {}, error() {} }, Date, Intl, String, Number, JSON, Promise, Map, Set, Math, Array, Object, Error, URL, encodeURIComponent, decodeURIComponent,
    setTimeout: (fn, ms) => setTimeout(fn, ms > 1000 ? 30 : ms), clearTimeout, fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }) };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'tb-empresas.js'), 'utf8'), ctx); vm.runInContext(SRC, ctx);
  o.ctx = ctx;
  o.pedir = (payload) => new Promise((resolve) => { for (const l of listeners) { if (l({ tipo: 'BLING_NF_CANCELAR', payload }, { tab: { id: 1 } }, resolve) === true) return; } resolve('NINGUÉM'); });
  return o;
}
const ID = '27677004704', JUST = 'VENDA CANCELADA PELO COMPRADOR ANTES DO ENVIO';
const CHAVE = '35261299888777000166550010000067801770047046';
const EV = (o) => { o = o || {}; return '<evento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><infEvento Id="ID110111' + CHAVE + '01"><cOrgao>35</cOrgao><tpAmb>1</tpAmb><CNPJ>99888777000166</CNPJ><chNFe>' + (o.ch || CHAVE) +
  '</chNFe><dhEvento>2026-12-11T01:03:05-03:00</dhEvento><tpEvento>' + (o.tp || '110111') + '</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Cancelamento</descEvento><nProt>135265451317421</nProt><xJust>' +
  (o.just == null ? JUST : o.just) + '</xJust></detEvento></infEvento><Signature xmlns="http://www.w3.org/2000/09/xmldsig#"><SignedInfo><DigestValue>RElHRVNU</DigestValue></SignedInfo><SignatureValue>QVNTSU5BVFVSQQ==</SignatureValue><KeyInfo><X509Data><X509Certificate>Q0VSVElGSUNBRE8=</X509Certificate></X509Data></KeyInfo></Signature>' + (o.extra || '') + '</evento>'; };
const ENV = (id, ev) => '<?xml version="1.0" encoding="utf-8" ?><xjx><cmd n="js"><![CDATA[callbackJaAssinadoCancelamento(' + id + ", '" + ev + "', '', false)]]></cmd></xjx>";
const RET = (cstat, motivo, ok) => JSON.stringify({ sucesso: ok !== false, erros: [], xml: '<retEvento versao="1.00"><infEvento><tpAmb>1</tpAmb><cOrgao>35</cOrgao><cStat>' + cstat + '</cStat><xMotivo>' + motivo + '</xMotivo><chNFe>' + CHAVE + '</chNFe><tpEvento>110111</tpEvento><nProt>135265464354723</nProt></infEvento></retEvento>', data: '2026-12-11 01:04:07' });
const desfaz = (corpo) => { const r = {}; corpo.split('&').forEach((par) => { const i = par.indexOf('='); const k = par.slice(0, i), v = decodeURIComponent(par.slice(i + 1)); (r[k] = r[k] || []).push(v); }); return r; };

(async () => {
  assert.strictEqual(CHAVE.length, 44);
  const t0 = montar();
  /* ═══ A: o que roda NA aba (a função de produção, sozinha, num fetch de mentira) ═══ */
  const naAba = (respostas) => {
    const idas = [];
    const pag = { fetch: async (u, opt) => { idas.push([u, opt]); const r = respostas[idas.length - 1]; if (r === 'ESTOURA') throw new Error('rede caiu'); return { status: r.status, text: async () => r.texto }; },
      AbortController, setTimeout, clearTimeout, String, Date, encodeURIComponent, unescape, btoa: (s) => Buffer.from(s, 'binary').toString('base64') };
    vm.createContext(pag); vm.runInContext(t0.ctx.cancelarNaPagina.toString(), pag);
    return { idas, rodar: () => pag.cancelarNaPagina({ urlEnvelope: '/services/notas.fiscais.server.php?f=getEnvelopeCancelamento', urlCancelar: '/services/notas.fiscais.server.php?f=cancelarNFe', idNota: ID, justificativa: JUST, prazoMs: 1000 }) };
  };
  { const a = naAba([{ status: 200, texto: ENV(ID, EV()) }, { status: 200, texto: RET(135, 'Evento registrado e vinculado a NF-e') }]);
    const r = await a.rodar();
    assert.deepStrictEqual([r.etapa, r.status, r.chave, a.idas.length], ['cancelar', 200, CHAVE, 2]);
    assert.deepStrictEqual(a.idas.map(([u, op]) => [u, op.method, op.credentials, op.headers['X-Requested-With'], op.headers['Content-Type']]),
      [['/services/notas.fiscais.server.php?f=getEnvelopeCancelamento', 'POST', 'include', 'XMLHttpRequest', 'application/x-www-form-urlencoded; charset=UTF-8'], ['/services/notas.fiscais.server.php?f=cancelarNFe', 'POST', 'include', 'XMLHttpRequest', 'application/x-www-form-urlencoded; charset=UTF-8']]);
    const c1 = desfaz(a.idas[0][1].body), c2 = desfaz(a.idas[1][1].body);
    assert.deepStrictEqual([c1.xajax, c1['xajaxargs[]'], /^\d+$/.test(c1.xajaxr[0])], [['getEnvelopeCancelamento'], [ID, JUST], true], 'o envelope: a nota e a justificativa');
    assert.deepStrictEqual([c2.xajax, c2['xajaxargs[]'].length, c2['xajaxargs[]'][0], c2['xajaxargs[]'][2]], [['cancelarNFe'], 3, ID, 'false'], 'o cancelamento: a nota, o evento e "false"');
    assert.strictEqual(Buffer.from(c2['xajaxargs[]'][1], 'base64').toString('utf8'), EV(), 'o base64 é o evento assinado do envelope, inteiro');
    assert.ok(!/X509Certificate|SignatureValue|Q0VSVElGSUNBRE8/.test(JSON.stringify(r)) && r.texto.includes('<cStat>135</cStat>'), 'o resultado não leva o envelope nem o certificado'); }
  /* o envelope que não serve: para ANTES de pedir o cancelamento */
  for (const [nome, resp, espera] of [
    ['de outra nota', { status: 200, texto: ENV('27677004705', EV()) }, { estranho: true }],
    ['outro evento', { status: 200, texto: ENV(ID, EV({ tp: '110110' })) }, { estranho: true }],
    ['outra justificativa', { status: 200, texto: ENV(ID, EV({ just: 'OUTRA JUSTIFICATIVA QUALQUER' })) }, { estranho: true }],
    ['sem a chave', { status: 200, texto: ENV(ID, EV({ ch: '123' })) }, { estranho: true }],
    ['com barra invertida', { status: 200, texto: ENV(ID, EV({ extra: '<x>a\\\'b</x>' })) }, { estranho: true }],
    ['a tela de login', { status: 200, texto: '<html><title>Bling - Login</title><form>Entrar com senha</form></html>' }, { login: true }],
    ['um aviso do Bling', { status: 200, texto: '<?xml version="1.0"?><xjx><cmd n="al"><![CDATA[A nota já está cancelada]]></cmd></xjx>' }, { amostra: 'A nota já está cancelada' }],
    ['HTTP 500', { status: 500, texto: '' }, { status: 500 }],
    ['a rede', 'ESTOURA', { status: 0 }],
  ]) {
    const a = naAba([resp, { status: 200, texto: RET(135, 'x') }]);
    const r = await a.rodar();
    assert.strictEqual(r.etapa, 'envelope', nome);
    for (const k of Object.keys(espera)) assert.deepStrictEqual(r[k], espera[k], nome + ': ' + k + ' = ' + JSON.stringify(r[k]));
    assert.strictEqual(a.idas.length, 1, nome + ': não pediu o cancelamento');
  }
  { const a = naAba([{ status: 200, texto: '<xjx><cmd n="al"><![CDATA[erro <X509Certificate>Q0VSVA==</X509Certificate> fim]]></cmd></xjx>' }]); const r = await a.rodar();
    assert.ok(!/X509|Q0VSVA/.test(r.amostra), 'a amostra não leva certificado: ' + r.amostra); }
  { const a = naAba([{ status: 200, texto: ENV(ID, EV()) }, 'ESTOURA']); const r = await a.rodar(); assert.deepStrictEqual([r.etapa, r.status, /rede/.test(r.erro)], ['cancelar', 0, true], 'a rede caiu no cancelamento: diz'); }

  /* ═══ B: a leitura do que a aba contou ═══ */
  const L = (r) => JSON.parse(JSON.stringify(t0.ctx.cancLerResultado(r)));
  const CANC = (status, texto, erro) => ({ etapa: 'cancelar', status, texto: texto == null ? '' : texto, erro: erro || null, chave: CHAVE });
  assert.deepStrictEqual(L(CANC(200, RET(135, 'Evento registrado e vinculado a NF-e'))), { ok: true, cstat: '135', protocolo: '135265464354723' });
  assert.deepStrictEqual(L(CANC(200, RET(155, 'Cancelamento homologado fora de prazo'))), { ok: true, cstat: '155', protocolo: '135265464354723' }, '155: homologado fora do prazo também cancelou');
  { const r = L(CANC(200, RET(501, 'Rejeicao: Prazo de Cancelamento Superior ao Previsto na Legislacao')));
    assert.deepStrictEqual([r.ok, r.codigo, r.cstat, /501 — Rejeicao: Prazo/.test(r.erro), 'nada_enviado' in r], [false, 'RECUSADA', '501', true, false]); }
  { const r = L(CANC(200, JSON.stringify({ sucesso: false, erros: [{ mensagem: 'Nota já cancelada' }, 'outro'], xml: '' })));
    assert.deepStrictEqual([r.ok, r.codigo, /Nota já cancelada; outro/.test(r.erro)], [false, 'RECUSADA', true]); }
  assert.strictEqual(L(CANC(200, RET(135, 'x', false))).codigo, 'RECUSADA', 'sucesso false, mesmo com 135 no xml');
  assert.strictEqual(L(CANC(200, JSON.stringify({ sucesso: true, erros: [], xml: '' }))).codigo, 'RECUSADA', 'sucesso sem cStat não é cancelada');
  for (const [r, nome] of [[CANC(0, '', 'rede caiu'), 'rede'], [CANC(500, ''), 'HTTP 500'], [CANC(200, '<html>'), 'ilegível'], [CANC(200, 'null'), 'nulo'], [null, 'sem o resultado da aba (Codex #1229)'], [undefined, 'sem o resultado da aba']]) {
    const x = L(r); assert.deepStrictEqual([x.ok, x.codigo, 'nada_enviado' in x], [false, 'TALVEZ', false], nome + ': o pedido saiu e não sei → o Bling confere'); }
  for (const [r, codigo, re] of [[{ etapa: 'envelope', status: 0, erro: 'rede' }, 'FALHA', /nao respondeu \(rede\)/], [{ etapa: 'envelope', status: 403 }, 'FALHA', /403/], [{ etapa: 'envelope', status: 200, estranho: true }, 'FALHA', /diferente/],
    [{ etapa: 'envelope', status: 200, login: true }, 'NAO_LOGADO', /logado/], [{ etapa: 'envelope', status: 200, amostra: 'A nota já está cancelada' }, 'FALHA', /A nota já está cancelada/]]) {
    const x = L(r); assert.deepStrictEqual([x.ok, x.codigo, x.nada_enviado, re.test(x.erro)], [false, codigo, true, true], JSON.stringify(r) + ' → ' + x.erro); }

  /* ═══ C: o fundo (a mensagem BLING_NF_CANCELAR) ═══ */
  let t = montar({ pagina: CANC(200, RET(135, 'x')) });
  let r = await t.pedir({ idNota: ID, justificativa: '  Venda cancelada pelo comprador, antes do envio — sem saída  ' });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r)), { ok: true, cstat: '135', protocolo: '135265464354723' });
  assert.strictEqual(t.exec.length, 1); const ex = t.exec[0];
  assert.deepStrictEqual(JSON.parse(JSON.stringify([ex.target, ex.func.name, ex.args[0], t.ativou, t.query])),
    [{ tabId: 7 }, 'cancelarNaPagina', { urlEnvelope: '/services/notas.fiscais.server.php?f=getEnvelopeCancelamento', urlCancelar: '/services/notas.fiscais.server.php?f=cancelarNFe', idNota: ID, justificativa: 'Venda cancelada pelo comprador, antes do envio sem saida', prazoMs: 40000 }, 0, { url: 'https://www.bling.com.br/*' }],
    'roda na aba do Bling, sem ativar; a justificativa sem acento e sem o travessão');
  for (const p of [{ idNota: '123', justificativa: JUST }, { idNota: ID + ';x', justificativa: JUST }, { idNota: null, justificativa: JUST }, { idNota: ID, justificativa: 'curta' }, { idNota: ID, justificativa: '€'.repeat(20) }, { idNota: ID, justificativa: 'a  b  c  d  e  f  g' }, { idNota: ID, justificativa: 'A'.repeat(256) }, null]) {
    t = montar({ pagina: CANC(200, RET(135, 'x')) }); r = await t.pedir(p); assert.deepStrictEqual([r.ok, r.codigo, r.nada_enviado, t.exec.length], [false, 'FALHA', true, 0], JSON.stringify(p)); }
  for (const abas of [[], [{ id: 7, url: 'https://www.bling.com.br/x', discarded: true }], null]) {
    t = montar({ abas, pagina: CANC(200, RET(135, 'x')) }); r = await t.pedir({ idNota: ID, justificativa: JUST }); assert.deepStrictEqual([r.ok, r.codigo, r.nada_enviado, t.exec.length], [false, 'SEM_ABA', true, 0], JSON.stringify(abas)); }
  t = montar({ exec: 'ESTOURA' }); r = await t.pedir({ idNota: ID, justificativa: JUST }); assert.deepStrictEqual([r.ok, r.codigo, 'nada_enviado' in r, /Cannot access contents/.test(r.erro)], [false, 'TALVEZ', false, true], '(Codex #1229) a aba não devolveu o resultado (fechou ou recarregou — talvez DEPOIS do pedido): pode ter cancelado — o checkout confere');
  t = montar({ pagina: null }); r = await t.pedir({ idNota: ID, justificativa: JUST }); assert.deepStrictEqual([r.ok, r.codigo, 'nada_enviado' in r], [false, 'TALVEZ', false], 'a aba rodou e não devolveu nada: também não sei');
  t = montar({ exec: 'MUDO' }); r = await t.pedir({ idNota: ID, justificativa: JUST }); assert.deepStrictEqual([r.ok, r.codigo, 'nada_enviado' in r], [false, 'TALVEZ', false], 'a aba não respondeu: pode ter cancelado — o checkout confere');
  t = montar({ pagina: { etapa: 'envelope', status: 200, login: true } }); r = await t.pedir({ idNota: ID, justificativa: JUST }); assert.deepStrictEqual([r.codigo, r.nada_enviado], ['NAO_LOGADO', true]);

  /* ═══ D: a ponte da página do checkout, o PONG e a versão ═══ */
  const ponte = (resp) => {
    const posts = [], ouvintes = [];
    const win = { addEventListener: (k, f) => ouvintes.push(f), postMessage: (m) => posts.push(m) };
    const env = { window: win, console: { log() {} }, setTimeout: (f2, ms) => setTimeout(f2, ms > 1000 ? 5 : ms), Promise, String,
      chrome: { runtime: { id: 'ext', getManifest: () => ({ version: '2.1.27' }), sendMessage: async (m) => { posts.push({ paraFundo: m }); if (resp === 'ESTOURA') throw new Error('sem fundo'); return resp; } } } };
    vm.createContext(env); vm.runInContext(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'ct-devolucoes.js'), 'utf8'), env);
    return { posts, ouvintes, win, env };
  };
  { const p = ponte({ ok: true, cstat: '135', protocolo: '135265464354723' });
    for (const f of p.ouvintes) await f({ source: p.win, data: { tipo: 'GOOD_BRIDGE_CANCELAR_NF', requisicaoId: 'c1', payload: { idNota: ID, justificativa: JUST, empresa: 'amb' } } });
    await new Promise((ok) => setTimeout(ok, 20));
    assert.ok(p.posts.some((m) => m.paraFundo && m.paraFundo.tipo === 'BLING_NF_CANCELAR' && m.paraFundo.payload.idNota === ID), 'leva pro fundo');
    const volta = p.posts.find((m) => m.tipo === 'GOOD_BRIDGE_RESPOSTA' && m.requisicaoId === 'c1');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(volta)), { tipo: 'GOOD_BRIDGE_RESPOSTA', requisicaoId: 'c1', ok: true, codigo: null, erro: null, nada_enviado: false, cstat: '135', protocolo: '135265464354723' }, 'traz a resposta inteira'); }
  for (const [resp, ok, codigo, nada] of [[{ ok: false, codigo: 'RECUSADA', erro: '501' }, false, 'RECUSADA', false], [{ ok: false, codigo: 'SEM_ABA', nada_enviado: true, erro: 'x' }, false, 'SEM_ABA', true], [null, false, 'TALVEZ', false], [{ ok: 'sim' }, false, null, false], ['ESTOURA', false, 'TALVEZ', false]]) {
    const p = ponte(resp);
    for (const f of p.ouvintes) await f({ source: p.win, data: { tipo: 'GOOD_BRIDGE_CANCELAR_NF', requisicaoId: 'c2', payload: {} } });
    await new Promise((okk) => setTimeout(okk, 30));
    const volta = p.posts.find((m) => m.tipo === 'GOOD_BRIDGE_RESPOSTA' && m.requisicaoId === 'c2');
    assert.deepStrictEqual([volta.ok, volta.codigo, volta.nada_enviado], [ok, codigo, nada], JSON.stringify(resp) + ' → ' + JSON.stringify(volta)); }
  { const p = ponte({}); p.env.chrome.runtime.id = undefined;
    for (const f of p.ouvintes) await f({ source: p.win, data: { tipo: 'GOOD_BRIDGE_CANCELAR_NF', requisicaoId: 'c3', payload: {} } });
    const volta = p.posts.find((m) => m.tipo === 'GOOD_BRIDGE_RESPOSTA' && m.requisicaoId === 'c3');
    assert.deepStrictEqual([volta.ok, volta.nada_enviado, p.posts.some((m) => m.paraFundo && m.paraFundo.tipo === 'BLING_NF_CANCELAR')], [false, true, false], 'a Toolbox recarregada: nada foi pedido'); }
  { const p = ponte({});
    for (const f of p.ouvintes) await f({ source: { outra: true }, data: { tipo: 'GOOD_BRIDGE_CANCELAR_NF', requisicaoId: 'c4', payload: {} } });
    assert.ok(!p.posts.some((m) => m.paraFundo && m.paraFundo.tipo === 'BLING_NF_CANCELAR'), 'mensagem de outra janela não cancela nada'); }
  { const p = ponte({});
    for (const f of p.ouvintes) await f({ source: p.win, data: { tipo: 'GOOD_BRIDGE_PING' } });
    const pong = p.posts.find((m) => m.tipo === 'GOOD_BRIDGE_PONG');
    assert.ok(pong && pong.toolbox === '2.1.27' && pong.cancelar_nf === true && pong.ocorrencia === true, JSON.stringify(pong)); }
  { const v = JSON.parse(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'manifest.json'), 'utf8')).version.split('.').map(Number);
    assert.ok(v[0] > 2 || (v[0] === 2 && (v[1] > 1 || (v[1] === 1 && v[2] >= 27))), 'a Toolbox precisa ir pra 2.1.27 (o cancelar NF): ' + v.join('.')); }

  _chegouAoFim = true;
  console.log('ok — Toolbox 2.1.27: cancelar a NF-e no Bling pelas duas chamadas da tela (o envelope assinado desta nota e o cancelarNFe); 135/155 cancelou, recusa com o motivo, "não sei" vai pro checkout conferir; nada de envelope nem certificado na resposta; a ponte leva e traz');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
