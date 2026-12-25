'use strict';
/* scripts/teste-situacao-uma-vez.js — UMA MUDANÇA DE SITUAÇÃO POR FINALIZAÇÃO (25/12/2026 — auditoria do Codex A021, A022, A023).
   Código DE PRODUÇÃO: a escrita no Bling (lib/checkout/base-funcoes › moverSituacao), a finalização (rotas-conferido), a sincronização
   do ciclo (ciclo-empresa › sincronizarConferidos, tirada da peça) e conferidos-atualizar. Só a rede e o disco são de mentira.
     A  (A021) o Bling responde 429 e, na espera, o pedido é REABERTO: a repetição não sai; reaberto e finalizado de novo: idem, e a
        finalização nova segue pendente
     B  (A022) duas sincronizações juntas, e a finalização com o ciclo junto: UM envio só
     C  (A022) queda de rede no envio: não repete sozinho; o ciclo seguinte CONSULTA — o Bling tinha aplicado: conclui sem reenviar;
        ainda em ATENDIDO: envia; consulta sem resposta: não envia e fica pendente
     D  (A023) o Bling confirmou e o disco recusou: não conta como sincronizado; no ciclo seguinte conclui sem reenviar
     E  o disco recusa a marca de antes do envio: nada sai pro Bling
     F  o caminho de sempre: finaliza → um envio, sincronizado na hora, sem consulta */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const _st = global.setTimeout;
global.setTimeout = (f, ms, ...a) => _st(f, Math.min(ms || 0, 20), ...a);

const CF = '/s/conferidos.json', V = 24, A = 9;
let disco = {}, recusar = null, rede = null, chamadas = [], situacao = {};
const readJson = (f, d) => (f in disco ? JSON.parse(JSON.stringify(disco[f])) : d);
const writeJson = (f, o) => { if (recusar && recusar(f, o)) return false; disco[f] = JSON.parse(JSON.stringify(o)); return true; };
const resp = (status, corpo) => ({ ok: status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(corpo || {}), json: async () => corpo || {} });
global.fetch = async (u, o) => {
  const m = (o && o.method) || 'GET', id = /vendas\/(\d+)/.exec(u)[1];
  chamadas.push(m + ' ' + id);
  if (rede) { const r = await rede(m, id); if (r) return r; }
  if (m === 'PATCH') { situacao[id] = Number(/situacoes\/(\d+)/.exec(u)[1]); return resp(204); }
  return resp(200, { data: { id: Number(id), situacao: { id: situacao[id] || A } } });
};
const base = require('../lib/checkout/base-funcoes').criar(CFG_BASE());
function CFG_BASE() {
  const alvo = { tag: 'T', garantirToken: async () => 'tok', BLING_BASE: 'http://bling', sleep: (ms) => new Promise((r) => setTimeout(r, ms)), prefixoEnv: 'X' };
  return new Proxy(alvo, { get: (o, k) => (k in o ? o[k] : (k === 'contaPorteiro' ? null : '/s/' + String(k))), has: () => true });
}
const src = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'ciclo-empresa.js'), 'utf8');
const i = src.indexOf('  async function sincronizarConferidos(pular) {');
assert.ok(i > 0, 'não achei a sincronização');
const reqLib = (m) => require(m.startsWith('.') ? path.join(raiz, 'lib', 'checkout', m) : m);
const sinc = new Function('readJson', 'writeJson', 'CONFERIDOS_FILE', 'MANIFEST_FILE', 'FULL_DESPACHADOS_FILE', '_fullDespachadosNoProcesso', 'moverSituacao', 'blingGet',
  'SIT_VERIFICADO', 'SIT_ATENDIDO', 'SIT_DESPACHADOS', 'LOG', 'sleep', 'PAUSA_MS', 'require', 'console', 'let ultimoSync = null;\n' + src.slice(i, src.indexOf('\n  }\n', i) + 4) + '\nreturn sincronizarConferidos;')(
  readJson, writeJson, CF, '/s/m.json', '/s/fd.json', new Set(), base.moverSituacao, base.blingGet, V, A, 0, 'T', async () => {}, 0, reqLib, { log: () => {}, warn: () => {} });
const respostas = [];
const h = require('../lib/checkout/rotas-conferido').criar({ prefixo: '/x', tag: 'T', json: (r, code, o) => respostas.push(o), readBody: async (q) => q._body, readJson, writeJson,
  lerReservas: () => ({}), moverSituacao: base.moverSituacao, arquivarFinalizado: () => {}, sincronizarConferidos: sinc, rodarCiclo: () => {},
  CONFERIDOS_FILE: CF, RESERVAS_FILE: '/s/r.json', CACHE_DIR: '/s', SIT_VERIFICADO: V, SYNC_ON: true, VERSAO: 'x' });
const finalizar = async (id) => { const n = respostas.length; await h({ method: 'POST', headers: {}, _body: { id, user: 'op' } }, {}, new URL('http://x/x/conferido'), 'POST', () => 'op'); return respostas[n]; };
const zera = (conf) => { disco = { [CF]: conf || {}, '/s/7/pedido.json': { numero: '7', itens: [] } }; recusar = null; rede = null; chamadas = []; situacao = {}; };
const patches = () => chamadas.filter((c) => c.startsWith('PATCH')).length;
const e7 = () => disco[CF]['7'];
const _log = console.log; const calado = () => { console.log = console.warn = () => {}; };

(async () => {
  calado();
  /* ═══ A ═══ */
  for (const quem of ['ciclo', 'finalização']) {
    zera(quem === 'ciclo' ? { 7: { geracao: 'g1' } } : {});
    rede = (m) => { if (m === 'PATCH' && patches() === 1) { delete disco[CF]['7']; return resp(429); } };
    const r = quem === 'ciclo' ? await sinc() : await finalizar('7');
    assert.deepStrictEqual([patches(), e7()], [1, undefined], '⚠️ ' + quem + ': reaberto na espera do 429, a repetição NÃO sai: ' + chamadas);
    if (quem === 'ciclo') assert.deepStrictEqual([r.ok, r.falhas, r.reabertosNoMeio], [0, 0, 1]); else assert.deepStrictEqual([r.sincronizado, r.bling_offline], [false, false]);
  }
  zera({ 7: { geracao: 'g1' } });
  rede = (m) => { if (m === 'PATCH' && patches() === 1) { disco[CF]['7'] = { geracao: 'g2' }; return resp(429); } };
  await sinc();
  assert.deepStrictEqual([patches(), e7()], [1, { geracao: 'g2' }], 'reaberto e finalizado de novo: a ida velha para, a nova segue pendente');
  zera({ 7: { geracao: 'g1' } });
  rede = (m) => (m === 'PATCH' && patches() === 1 ? resp(429) : null);
  let r = await sinc();
  assert.deepStrictEqual([patches(), r.ok, e7().sincronizado], [2, 1, true], 'controle: ninguém reabriu, o 429 repete e sincroniza');

  /* ═══ B ═══ */
  const devagar = async (m) => { if (m === 'PATCH') await new Promise((ok) => setTimeout(ok, 15)); };
  zera({ 7: { geracao: 'g1' } }); rede = devagar;
  await Promise.all([sinc(), sinc()]);
  assert.deepStrictEqual([patches(), e7().sincronizado], [1, true], '⚠️ duas sincronizações juntas: um envio só: ' + chamadas);
  zera({}); rede = devagar;
  { const f = finalizar('7'); while (!patches()) await new Promise((ok) => _st(ok, 1));
    await sinc(); const x = await f;
    assert.deepStrictEqual([patches(), x.sincronizado, e7().sincronizado], [1, true, true], '⚠️ a finalização e o ciclo juntos: um envio só: ' + chamadas); }

  /* ═══ C ═══ */
  for (const [nome, aplicou, consulta, esperado] of [
    ['o Bling tinha aplicado', true, null, [0, true, 'ja-avancado:24']], ['ainda em ATENDIDO', false, null, [1, true, undefined]],
    ['consulta sem resposta', false, () => resp(500), [0, false, undefined]]]) {
    zera({});
    rede = (m, id) => { if (m === 'PATCH') { if (aplicou) situacao[id] = V; throw new Error('ECONNRESET'); } };
    const f = await finalizar('7');
    assert.deepStrictEqual([patches(), f.sincronizado, e7().sincronizado], [1, false, false], nome + ': a queda de rede não repete sozinha');
    chamadas = []; rede = consulta ? ((m) => (m === 'GET' ? consulta() : null)) : null;
    await sinc();
    assert.deepStrictEqual([patches(), e7().sincronizado, e7().sync_resolvido], esperado, '⚠️ ' + nome + ': ' + chamadas);
    if (consulta) assert.ok(/nao reenviado · consulta do pedido: 500/.test(e7().sync_erro), 'a causa fica dita: ' + e7().sync_erro);
  }

  /* ═══ D ═══ */
  zera({ 7: { geracao: 'g1' } });
  recusar = (f, o) => f === CF && o['7'] && o['7'].sincronizado;
  r = await sinc();
  assert.deepStrictEqual([patches(), r.ok, r.naoGravados, !!e7().sincronizado], [1, 0, 1, false], '⚠️ o disco recusou: não é sincronizado');
  recusar = null; r = await sinc();
  assert.deepStrictEqual([patches(), r.jaAvancados, e7().sincronizado], [1, 1, true], '⚠️ o disco voltou: conclui sem reenviar: ' + chamadas);

  /* ═══ E ═══ */
  zera({ 7: { geracao: 'g1' } }); recusar = (f) => f === CF;
  r = await sinc();
  assert.deepStrictEqual([chamadas.length, r.ok, r.falhas], [0, 0, 1], '⚠️ sem gravar a marca, nada sai pro Bling');

  /* ═══ F ═══ */
  zera({}); r = await finalizar('7');
  assert.deepStrictEqual([chamadas, r.sincronizado, e7().sincronizado, e7().sync_tentado], [['PATCH 7'], true, true, true], 'finaliza: um envio, na hora');

  console.log = _log; _fim = true;
  console.log('ok — uma mudança de situação por finalização: reaberto na espera, a repetição não sai; finalizar + ciclo + sincronizar dividem o envio; resultado perdido é consultado antes de reenviar; e só conta como sincronizado o que o disco gravou');
})().catch((e) => { console.log = _log; console.error('FALHOU:', e); process.exit(1); });
