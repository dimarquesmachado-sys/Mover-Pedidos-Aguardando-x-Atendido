'use strict';
/* 25/12/2026 — auditoria do Codex A054, A058 e A059, com o código de produção.
   A054: mudar a situação do pedido não se repete às cegas (relê antes; já mudou = feito; saiu de onde estava = para; recusa não repete).
   A058: a nota só é pedida com os itens do pedido conhecidos. A059: pedida uma vez, mesmo com o servidor reiniciando no meio. */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.BLING_RITMO_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'esr-'));
process.env.X_ME_LOJA_IDS = '1'; process.env.X_PAUSA = '1'; process.env.X_GPAUSA = '1';
const _st = global.setTimeout; global.setTimeout = (f, ms, ...a) => _st(f, Math.min(Number(ms) || 0, 5), ...a);   /* as esperas não contam aqui */
const diz = console.log; console.log = console.warn = console.error = () => {};

const AT = 9, AG = 7, CANC = 12;
let cen;
const http = (status, corpo) => ({ status, ok: status < 300, headers: { get: () => null }, text: async () => JSON.stringify(corpo || {}), json: async () => corpo });
require.cache[require.resolve('node-fetch')] = { id: 'nf', filename: 'nf', loaded: true, exports: async (u, o) => {
  if (o && o.method === 'PATCH') { cen.patches++; cen.prazo = o.timeout; return cen.patch(cen.patches); }
  cen.leituras++; return cen.ler ? cen.ler() : http(200, { data: { id: 5, situacao: { id: cen.sit } } });
} };
/* o porteiro tem teste próprio (test/fiscal-pede-vez): aqui ele deixa passar, senão o 429 segura o teste em tempo real */
require('../lib/fiscal/porteiro-fiscal').criarPorteiroFiscal = () => ({ vez: async () => ({}), ok() {}, aviso429() { cen.avisou429 = true; } });
const api = require('../lib/fiscal/bling-api').criarBlingApi({ rotulo: 'GOOD', envPausaMs: 'X_PAUSA', envGetPausaMs: 'X_GPAUSA', envMaxPaginas: 'X_MP', envMaxPaginasNfe: 'X_MN',
  envJanelaUltimosDias: 'X_J', envMeLojaIds: 'X_ME_LOJA_IDS', envSituacaoAguardando: 'X_SA', envSituacaoAtendido: 'X_ST' });
const mover = async (c) => { cen = Object.assign({ patches: 0, leituras: 0, sit: AG }, c); let erro = null; try { await api.alterarSituacao('tk', 5, AT, AG); } catch (e) { erro = e; } return erro; };
const cai = () => { throw new Error('ECONNRESET'); };

(async () => {
  // ── A054 ──
  let e = await mover({ patch: () => http(200) });
  assert.ok(!e && cen.patches === 1 && cen.leituras === 0, 'o caminho feliz não relê');
  assert.ok(cen.prazo > 0, 'a escrita tem prazo');
  e = await mover({ patch: () => { cen.sit = AT; cai(); } });
  assert.ok(!e && cen.patches === 1, 'pegou e a resposta se perdeu: feito, com um PATCH só');
  e = await mover({ patch: () => { cen.sit = CANC; cai(); } });
  assert.ok(e && cen.patches === 1 && /situação 12 — não repito/.test(e.message), 'cancelaram no meio: um PATCH só, e para');
  e = await mover({ patch: () => { cen.sit = CANC; return http(429); } });
  assert.ok(e && cen.patches === 1 && cen.avisou429, 'no 429 também relê antes de repetir, e o porteiro fica sabendo');
  e = await mover({ patch: () => { cen.sit = AT; return http(502); } });
  assert.ok(!e && cen.patches === 1, '5xx é dúvida: a leitura disse que pegou');
  e = await mover({ patch: (n) => (n < 3 ? http(429) : http(200)) });
  assert.ok(!e && cen.patches === 3 && cen.leituras === 2, 'continua onde estava: aí repete');
  e = await mover({ patch: () => http(400) });
  assert.ok(e && /HTTP 400/.test(e.message) && cen.patches === 1 && cen.leituras === 0, 'recusa do Bling não se repete');
  e = await mover({ patch: cai, ler: () => http(200, { data: { id: 5 } }) });
  assert.ok(e && cen.patches === 1 && /desconhecida/.test(e.message), 'pedido sem situação: não repete');
  e = await mover({ patch: cai, ler: cai });
  assert.ok(e && cen.patches === 1 && /não consegui reler/.test(e.message), 'sem conseguir reler: não repete');
  e = await mover({ patch: cai, ler: () => http(401) });
  assert.ok(e && e.code === 401 && cen.patches === 1, 'token vencido na releitura sobe (quem chama renova)');
  e = await mover({ patch: () => http(401) });
  assert.ok(e && e.code === 401 && cen.patches === 1, 'token vencido sobe');
  e = await mover({ patch: cai });
  assert.ok(e && cen.patches === 6 && /após 6 tentativas/.test(e.message), 'continua onde estava e nunca responde: tem fim');
  /* e quem chama diz de onde o pedido sai (sem isso, nunca repetiria) */
  for (const f of ['lib/fiscal/fluxos-pedidos.js', 'girassol/fluxos.js']) {
    const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(s.includes('alterarSituacao(token, p.id, SITUACAO_AGUARDANDO, SITUACAO_ATENDIDO)') && s.includes('alterarSituacao(token, p.id, SITUACAO_ATENDIDO, SITUACAO_AGUARDANDO)'), f + ': não diz a situação de origem');
  }

  // ── A058 / A059 ──
  const { criarNFQuandoMLPede } = require('../lib/fiscal/nf-quando-ml-pede');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'esr-c-')); process.env.CACHE_DIR = dir; process.env.EMITIR_NF_ESPERA_MIN = '0';
  const arq = path.join(dir, 'nf-pedida-good.json'), zera = () => { try { fs.unlinkSync(arq); } catch (x) {} };
  let pedidas = [], responde = () => ({ ok: true, nfId: 1 });
  const sobe = (rot) => criarNFQuandoMLPede({ rotulo: rot || 'GOOD', envLigada: 'X_LIGADA', gerarNFeDoPedido: async (tk, id) => { pedidas.push(id); return responde(id); } });   /* = o servidor subindo */
  const det = (id, itens) => ({ id, notaFiscal: null, itens: itens === undefined ? [{ codigo: 'KP28' }] : itens });
  const duas = async (fn, id, d) => { await fn('tk', { id }, d); return fn('tk', { id }, d); };

  for (const itens of [null, [], [{}], [{ codigo: 'KP28' }, { descricao: 'sem código' }], { codigo: 'KP28' }]) {
    const r = await duas(sobe(), 1, det(1, itens));
    assert.ok(!pedidas.length && r.motivo === 'itens desconhecidos', 'itens ' + JSON.stringify(itens) + ' → não pede a nota');
  }
  assert.strictEqual((await duas(sobe(), 1, null)).motivo, 'itens desconhecidos');
  assert.strictEqual((await duas(sobe(), 2, det(2, [{ produto: { codigo: 'KP28' } }]))).motivo, 'gerada', 'SKU conhecido (também dentro de produto) mantém a geração');
  assert.deepStrictEqual(pedidas, [2]);

  zera(); pedidas = []; responde = () => ({ ok: false, ambiguo: true, erro: 'sem resposta' });
  assert.strictEqual((await duas(sobe(), 3, det(3))).motivo, 'ambígua');
  assert.strictEqual((await duas(sobe(), 3, det(3))).motivo, 'já pedida', 'o servidor reiniciou: não pede outra vez');
  assert.deepStrictEqual(pedidas, [3]);
  /* morreu ANTES da resposta: o que ficou no disco já diz que pediu */
  zera(); pedidas = []; let noDisco = null;
  responde = () => { noDisco = JSON.parse(fs.readFileSync(arq, 'utf8')); return new Promise(() => {}); };
  { const f = sobe(); await f('tk', { id: 4 }, det(4)); f('tk', { id: 4 }, det(4)); await new Promise((r) => setImmediate(r)); }
  assert.ok(noDisco && noDisco[4], 'anota ANTES de pedir');
  responde = () => ({ ok: true });
  assert.strictEqual((await duas(sobe(), 4, det(4))).motivo, 'já pedida'); assert.deepStrictEqual(pedidas, [4]);
  /* a outra empresa não é travada por esta */
  assert.strictEqual((await duas(sobe('AMB'), 4, det(4))).motivo, 'gerada');
  /* passou das 6 h: quem diz é o pedido */
  { const m = JSON.parse(fs.readFileSync(arq, 'utf8')); m[4].em = Date.now() - 6 * 3600000 - 1000; m[99] = { em: 1 }; fs.writeFileSync(arq, JSON.stringify(m)); }
  assert.strictEqual((await sobe()('tk', { id: 4 }, Object.assign(det(4), { notaFiscal: { id: 8 } }))).motivo, 'já tem nota');
  pedidas = []; assert.strictEqual((await duas(sobe(), 4, det(4))).motivo, 'gerada', 'sem nota 6 h depois: pede de novo'); assert.deepStrictEqual(pedidas, [4]);
  assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(arq, 'utf8'))), ['4'], 'os vencidos saem do arquivo');
  /* recusa de verdade solta; erro inesperado depois de anotar é dúvida; 401 solta e sobe */
  zera(); responde = () => ({ ok: false, status: 400, erro: 'HTTP 400' });
  assert.strictEqual((await duas(sobe(), 5, det(5))).motivo, 'recusada'); assert.deepStrictEqual(JSON.parse(fs.readFileSync(arq, 'utf8')), {});
  responde = () => { throw new Error('caiu'); };
  assert.strictEqual((await duas(sobe(), 6, det(6))).motivo, 'ambígua'); assert.ok(JSON.parse(fs.readFileSync(arq, 'utf8'))[6]);
  responde = () => { throw Object.assign(new Error('TOKEN_EXPIRADO'), { code: 401 }); };
  await assert.rejects(duas(sobe(), 7, det(7)), /TOKEN_EXPIRADO/); assert.ok(!JSON.parse(fs.readFileSync(arq, 'utf8'))[7]);
  /* registro que não se lê, ou que não grava: não pede */
  pedidas = []; responde = () => ({ ok: true });
  fs.writeFileSync(arq, '{quebrado'); assert.strictEqual((await duas(sobe(), 8, det(8))).motivo, 'registro ilegível');
  assert.strictEqual(fs.readFileSync(arq, 'utf8'), '{quebrado', 'e não apaga o que estava lá');
  { zera();
    const f = sobe(); await f('tk', { id: 9 }, det(9)); const rn = fs.renameSync; fs.renameSync = () => { throw new Error('ENOSPC'); };
    try { assert.strictEqual((await f('tk', { id: 9 }, det(9))).motivo, 'não gravou'); } finally { fs.renameSync = rn; } }
  assert.deepStrictEqual(pedidas, [], 'sem poder anotar, não pede');

  diz('ok — escrita no Bling: a situação só se repete depois de reler (já mudou = feito; saiu de onde estava = para) e a nota só é pedida com os itens conhecidos, uma vez, mesmo com reinício');
  process.exit(0);
})().catch((e) => { process.stderr.write('FALHOU: ' + (e && e.stack) + '\n'); process.exit(1); });
