'use strict';
/* 28/12/2026 — AUDITORIA DO CODEX DE DEZ/2026, FICHA A250, o lado do Magalu Full: a nota só sai da fila quando o Bling confirma que ela está lá.
   Pela ROTA de produção (magalu-oauth › tratar), com o disco de verdade, o ml-full de produção e o Bling respondido aqui:
     A. o importador devolveu qualquer texto e nenhuma nota entrou: nada é marcado, a resposta diz quais faltam, e o lote continua oferecido;
     B. entrou uma parte: só ela sai da fila;
     C. a que acabou de entrar demora a aparecer: a 2ª pergunta a acha;
     D. o Bling não responde: nada é marcado nem oferecido de novo enquanto tenta; voltou, marca sozinho; não voltou, a nota volta pra fila;
     E. o lote grande responde a tempo e termina depois; o recibo repetido não pergunta duas vezes; a saída e a entrada não se atropelam;
     F. a cancelada no Bling está lá; a de outra chave (filtro ignorado) não serve de prova.
   Rodar: node scripts/teste-magalu-nf-conciliar.js */
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { Readable } = require('stream');
const AdmZip = require('adm-zip');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-nf-conciliar-'));
Object.assign(process.env, { MAGALU_NF_DIR: dir, MAGALU_DATA_DIR: path.join(dir, 'dados'), ADMIN_KEY: 'chave-de-teste-da-conferencia-01', BLING_EMPRESA_GOOD: '4956030980' });
const M = require('../magalu-oauth');
const mlFull = require('../ml-full');
const { TEMPOS, emConferencia } = require('../lib/magalu-nf-conciliar');
const falar = console.log; console.log = () => {};

const chave = (i) => '3526091234567800019055001' + String(100000000 + i) + '1' + String(100000000 + i);
const xml = (i, tp) => '<nfeProc><NFe><infNFe Id="NFe' + chave(i) + '"><ide><tpNF>' + tp + '</tpNF></ide></infNFe></NFe></nfeProc>';
function lote(nome, saidas, entradas) { const z = new AdmZip(); for (const i of saidas) z.addFile('s' + i + '.xml', Buffer.from(xml(i, 1))); for (const i of entradas || []) z.addFile('e' + i + '.xml', Buffer.from(xml(i, 0))); fs.writeFileSync(path.join(dir, nome), z.toBuffer()); return nome; }
async function chamar(method, caminho, corpo) {
  const url = new URL('http://localhost' + caminho + (caminho.includes('?') ? '&' : '?') + 'k=' + process.env.ADMIN_KEY);
  const req = Readable.from(corpo ? [Buffer.from(JSON.stringify(corpo))] : []);
  req.method = method; req.url = url.pathname + url.search; req.headers = { 'content-type': 'application/json' };
  return new Promise((ok, falha) => {
    const res = { statusCode: 200, setHeader() {}, writeHead(s) { this.statusCode = s; return this; }, end(c) { let j = null; try { j = JSON.parse(String(c || 'null')); } catch (e) { j = { _cru: c }; } ok({ status: this.statusCode, j }); } };
    Promise.resolve(M.tratar(req, res, url)).then((t) => { if (!t) falha(new Error('a rota não tratou ' + caminho)); }, falha);
  });
}
const registrar = (arquivo, tipo) => chamar('POST', '/magalu/nf-full/ext/registrar', { empresa: 'good', arquivo, tipo: tipo || 'S', resumo: { corpo: 'Serviço indisponível, tente novamente' } });
const estado = async () => (await chamar('GET', '/magalu/nf-full/ext/estado?idEmpresa=4956030980')).j;
const guardadas = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, '_importado-good.json'), 'utf8')); } catch (e) { return { saida: [], entrada: [] }; } };
const nums = (cs) => cs.map((c) => Number(c.slice(25, 34)) - 100000000).sort((a, b) => a - b);
const ate = async (f, oq) => { for (let i = 0; i < 400; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 10)); } throw new Error('não aconteceu: ' + oq); };

/* a pergunta ao Bling, respondida aqui (a de produção é exercitada na parte F) */
const deVerdade = mlFull.notaNoBling;
let perguntas = [], tiposPerguntados = {}, responde = () => 'nao';
const falsa = async (emp, c, tipo) => { const i = nums([c])[0]; perguntas.push(i); tiposPerguntados[i] = tipo; await new Promise((r) => setTimeout(r, 1)); const e = responde(i, tipo, perguntas.filter((x) => x === i).length); return typeof e === 'string' ? { e, erro: e === 'nao_sei' ? 'HTTP 503 na lista' : undefined } : e; };
let nLote = 0;
const novo = (saidas, entradas) => { perguntas = []; nLote++; return lote('good-2026-12-' + String(10 + nLote) + '-0900.zip', saidas, entradas); };

(async () => {
  mlFull.notaNoBling = falsa;
  TEMPOS.esperaMs = 400; TEMPOS.voltasMs = [0, 5, 10, 15, 20];

  /* A — o texto desconhecido do importador */
  let L = novo([1, 2, 3]);
  assert.strictEqual((await estado()).novas_saida, 3);
  let r = await registrar(L);
  assert.deepStrictEqual([r.status, r.j.ok, r.j.recibo, r.j.chaves_novas, r.j.nao_estao.length], [409, false, false, 0, 3], 'A250: nenhuma entrou, nenhuma sai da fila: ' + JSON.stringify(r));
  assert.ok(/3 de 3 nota\(s\) NÃO estão no Bling \(NF 100000001\/1/.test(r.j.erro) && /continuam pendentes/.test(r.j.erro), r.j.erro);
  assert.deepStrictEqual([guardadas().saida, perguntas.length], [[], 6], 'cada uma perguntada duas vezes');
  let e = await estado();
  assert.deepStrictEqual([e.precisa, e.novas_saida, e.conferindo], [true, 3, 0], 'o lote continua oferecido');

  /* B — uma parte entrou */
  responde = (i) => (i === 3 ? 'nao' : 'sim'); perguntas = [];
  r = await registrar(L);
  assert.deepStrictEqual([r.status, r.j.chaves_novas, r.j.nao_estao, nums(guardadas().saida)], [409, 2, ['NF 100000003/1'], [1, 2]], JSON.stringify(r.j));
  assert.strictEqual((await estado()).novas_saida, 1, 'só a que faltou é oferecida');
  responde = () => 'sim'; perguntas = [];
  r = await registrar(L);
  assert.deepStrictEqual([r.status, r.j.ok, r.j.chaves_novas, perguntas, nums(guardadas().saida)], [200, true, 1, [3], [1, 2, 3]], 'as já confirmadas não são perguntadas de novo');
  assert.deepStrictEqual([(await estado()).precisa, guardadas().arquivo, guardadas().via], [false, L, 'extensao']);

  /* C — demora a aparecer */
  L = novo([4, 5]); responde = (i, t, vez) => (i === 5 && vez === 1 ? 'nao' : 'sim');
  r = await registrar(L);
  assert.deepStrictEqual([r.status, r.j.chaves_novas, perguntas], [200, 2, [4, 5, 5]]);

  /* D — o Bling não responde */
  L = novo([6, 7, 8, 9, 10]); TEMPOS.esperaMs = 5; TEMPOS.voltasMs = [0, 80, 80, 80]; let voltou = false;
  responde = () => (voltou ? 'sim' : 'nao_sei');
  r = await registrar(L);
  assert.deepStrictEqual([r.status, r.j.ok, r.j.chaves_novas, r.j.conferindo], [200, true, 0, 5], 'ainda não se sabe: responde que está conferindo');
  e = await estado();
  assert.deepStrictEqual([e.precisa, e.novas_saida, e.conferindo], [false, 0, 5], 'não oferece de novo enquanto confere');
  assert.strictEqual((await chamar('GET', '/magalu/nf-full/arquivo?nome=' + L + '&tipo=saida&novas=good')).status, 404, 'nem no ZIP das novas');
  await ate(() => perguntas.length >= 3, 'a 1ª volta'); await new Promise((x) => setTimeout(x, 20));
  assert.strictEqual(perguntas.length, 3, 'três sem resposta seguidas: para de insistir nesta volta');
  voltou = true;
  await ate(() => guardadas().saida.length === 10, 'o Bling voltou: marca sozinho');
  await ate(() => emConferencia('good', 'saida').size === 0, 'acaba');
  TEMPOS.voltasMs = [0, 1, 1]; TEMPOS.esperaMs = 400;
  L = novo([11, 12]); responde = () => 'nao_sei';
  r = await registrar(L);
  assert.deepStrictEqual([r.status, r.j.sem_resposta, /não consegui conferir 2 no Bling \(HTTP 503/.test(r.j.erro), (await estado()).novas_saida], [409, 2, true, 2], 'não respondeu nunca: as notas voltam pra fila: ' + JSON.stringify(r.j));

  /* a que não entrou volta pra fila na hora, sem esperar a que está sem resposta */
  L = novo([13, 14]); TEMPOS.voltasMs = [0, 5, 150]; TEMPOS.esperaMs = 60; responde = (i, t, vez) => (i === 13 ? 'nao' : vez < 3 ? 'nao_sei' : 'sim');
  r = await registrar(L); e = await estado();
  assert.deepStrictEqual([r.status, r.j.nao_estao, r.j.conferindo, e.novas_saida, e.conferindo], [409, ['NF 100000013/1'], 1, 1, 1], JSON.stringify([r.j, e.novas_saida, e.conferindo]));
  await ate(() => emConferencia('good', 'saida').size === 0, 'a outra termina'); assert.ok(nums(guardadas().saida).includes(14) && !nums(guardadas().saida).includes(13));
  TEMPOS.voltasMs = [0, 1, 1];

  /* E — o lote grande, o recibo repetido, a saída e a entrada */
  L = novo(Array.from({ length: 60 }, (_, i) => 100 + i), [200, 201]); TEMPOS.esperaMs = 15; responde = () => 'sim';
  const [a, b, c] = await Promise.all([registrar(L), registrar(L), registrar(L, 'E')]);
  assert.deepStrictEqual([a.status, b.status, c.status], [200, 200, 200]);
  assert.ok(a.j.chaves_novas < 60 && a.j.conferindo > 0 && a.j.chaves_novas + a.j.conferindo === 60, 'responde a tempo, com o que já sabe: ' + JSON.stringify(a.j));
  await ate(() => emConferencia('good', 'saida').size + emConferencia('good', 'entrada').size === 0, 'termina depois');
  assert.deepStrictEqual([guardadas().saida.length, nums(guardadas().entrada), perguntas.length, new Set(perguntas).size], [71, [200, 201], 62, 62], 'cada nota perguntada uma vez; nenhuma lista apagou a outra');
  assert.deepStrictEqual([tiposPerguntados[100], tiposPerguntados[200]], ['saida', 'entrada'], 'a de entrada é perguntada como entrada');

  /* a gravação que falha no fim da conferência não vira recibo */
  TEMPOS.esperaMs = 400; L = novo([300]);
  const w = fs.writeFileSync, o = fs.openSync; const cheio = () => { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); };
  fs.writeFileSync = cheio; fs.openSync = (p, f, ...x) => (/w|a/.test(String(f)) ? cheio() : o(p, f, ...x));
  try { r = await registrar(L); } finally { fs.writeFileSync = w; fs.openSync = o; }
  assert.deepStrictEqual([r.status, r.j.recibo, /gravada/.test(r.j.erro), (await estado()).novas_saida], [500, false, true, 1], JSON.stringify(r.j));

  /* F — a pergunta de verdade (ml-full), com a API do Bling respondida aqui */
  mlFull.notaNoBling = deVerdade;
  const I = mlFull._interno; const J = (x) => ({ status: 200, headers: { get: () => null }, text: async () => JSON.stringify(x) });
  const base = {}; let urls = [];
  const antesTk = I._blingTokensAtuais ? I._blingTokensAtuais() : null;
  I._trocarBlingTokensParaTeste({ good: () => ({ garantirToken: async () => 'tk' }) });
  I._trocarFetchParaTeste(async (u) => { urls.push(String(u)); const m = /chaveAcesso=(\d+)(.*)$/.exec(u); if (m) return base.lista(m[1], m[2]); return base.detalhe(/nfe\/(\d+)$/.exec(u)[1]); });
  base.lista = (c, q) => (/situacao=/.test(q) ? J({ data: [] }) : J({ data: [{ id: 9 }] })); base.detalhe = () => J({ data: { id: 9, chaveAcesso: chave(1) } });
  assert.deepStrictEqual(await mlFull.notaNoBling('good', chave(1), 'saida'), { e: 'sim' });
  assert.strictEqual((await mlFull.notaNoBling('good', chave(2), 'saida')).e, 'nao_sei', 'o Bling devolveu outra nota: não prova');
  base.lista = () => J({ data: [] });
  assert.deepStrictEqual(await mlFull.notaNoBling('good', chave(2), 'saida'), { e: 'nao' });
  urls = []; await mlFull.notaNoBling('good', chave(2), 'entrada');
  assert.ok(urls.length && urls.every((u) => /&tipo=0/.test(u)), 'a de entrada é perguntada como entrada');
  base.lista = (c, q) => (/situacao=/.test(q) ? J({ data: [{ id: 9 }] }) : J({ data: [] }));
  assert.deepStrictEqual(await mlFull.notaNoBling('good', chave(1), 'saida'), { e: 'sim' }, 'a cancelada está lá');
  I._trocarBlingTokensParaTeste({ good: () => ({ garantirToken: async () => { throw new Error('login vencido'); } }) });
  r = await mlFull.notaNoBling('good', chave(1), 'saida');
  assert.ok(r.e === 'nao_sei' && /login vencido/.test(r.erro), 'sem o login do Bling: não sabe (e não lança)');

  fs.rmSync(dir, { recursive: true, force: true });
  falar('✅ teste-magalu-nf-conciliar: a nota do Magalu Full só sai da fila com o Bling confirmando');
  process.exit(0);
})().catch((e) => { console.error('✗', (e && e.stack) || e); process.exit(1); });
