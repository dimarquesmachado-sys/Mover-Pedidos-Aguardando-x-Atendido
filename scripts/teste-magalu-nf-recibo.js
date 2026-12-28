'use strict';
/* 23/12/2026 (Codex A089) — O RECIBO DA IMPORTAÇÃO DAS NOTAS DA MAGALU SÓ É DADO DEPOIS DE GRAVADO.
   A Toolbox importa o lote no Bling e avisa o servidor (/magalu/nf-full/ext/registrar), que guarda as chaves pra não
   oferecer o mesmo lote de novo. Antes, a lista ilegível era lida como vazia, o arquivo do lote ausente era ignorado e a
   falha de gravação era engolida — as três respondiam "ok", a Toolbox mostrava "Pronto" e o lote reaparecia (e a lista
   ilegível, regravada só com o lote novo, perdia o histórico). Aqui, pela ROTA de produção (magalu-oauth › tratar), com o
   disco de verdade e a falha de gravação injetada no `fs`:
     A. o caminho bom grava e responde ok; depois de "reiniciar", o lote não é mais oferecido;
     B. disco cheio ao gravar: 500, `recibo: false`, e o histórico que existia continua inteiro;
     C. lista cortada: a confirmação, o estado e o download das novas recusam (nunca "nada importado");
     D. arquivo do lote ausente: sem recibo. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
const AdmZip = require('adm-zip');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-nf-recibo-'));
process.env.MAGALU_NF_DIR = dir;
process.env.MAGALU_DATA_DIR = path.join(dir, 'dados');
process.env.ADMIN_KEY = 'chave-de-teste-do-recibo-0123456789';
process.env.BLING_EMPRESA_GOOD = '4956030980';
const M = require('../magalu-oauth');
require('../ml-full').notaNoBling = async () => ({ e: 'sim' });   /* 28/12: o Bling confirma todas (a conferência tem o teste dela: teste-magalu-nf-conciliar) */

const chave = (i) => '3526091234567800019055001' + String(100000000 + i) + '1' + String(100000000 + i);
const xml = (i, tp) => '<nfeProc><NFe><infNFe Id="NFe' + chave(i) + '"><ide><tpNF>' + tp + '</tpNF></ide></infNFe></NFe></nfeProc>';
function lote(nome, saidas, entradas) {
  const z = new AdmZip();
  for (const i of saidas) z.addFile('s' + i + '.xml', Buffer.from(xml(i, 1)));
  for (const i of entradas) z.addFile('e' + i + '.xml', Buffer.from(xml(i, 0)));
  fs.writeFileSync(path.join(dir, nome), z.toBuffer());
}
async function chamar(method, caminho, corpo) {
  const url = new URL('http://localhost' + caminho + (caminho.includes('?') ? '&' : '?') + 'k=' + process.env.ADMIN_KEY);
  const req = Readable.from(corpo ? [Buffer.from(JSON.stringify(corpo))] : []);
  req.method = method; req.url = url.pathname + url.search; req.headers = { 'content-type': 'application/json' };
  return new Promise((ok, falha) => {
    const res = { statusCode: 200, setHeader() {}, writeHead(s) { this.statusCode = s; return this; },
      end(c) { let j = null; try { j = JSON.parse(String(c || 'null')); } catch (e) { j = { _cru: String(c || '').length }; } ok({ status: this.statusCode, j }); } };
    Promise.resolve(M.tratar(req, res, url)).then((t) => { if (!t) falha(new Error('a rota não tratou ' + caminho)); }, falha);
  });
}
/* disco cheio: toda gravação falha enquanto `fn` roda */
async function semDisco(fn) {
  const w = fs.writeFileSync, o = fs.openSync;
  const cheio = () => { const e = new Error('ENOSPC: no space left on device'); e.code = 'ENOSPC'; return e; };
  fs.writeFileSync = (p) => { try { w(p, ''); } catch (x) {} throw cheio(); };   /* como no disco de verdade: a gravação direta TRUNCA o arquivo antes de falhar */
  fs.openSync = (p, flag, ...r) => { if (/w|a/.test(String(flag))) throw cheio(); return o(p, flag, ...r); };
  try { return await fn(); } finally { fs.writeFileSync = w; fs.openSync = o; }
}
const ARQ = path.join(dir, '_importado-good.json');
const LOTE1 = 'good-2026-12-22-0900.zip', LOTE2 = 'good-2026-12-23-0900.zip';

(async () => {
  lote(LOTE1, [1, 2], [3]);
  /* A — o caminho bom */
  let e = await chamar('GET', '/magalu/nf-full/ext/estado?idEmpresa=4956030980');
  assert.ok(e.status === 200 && e.j.ok && e.j.precisa === true && e.j.novas_saida === 2 && e.j.novas_entrada === 1, 'A: o lote novo é oferecido: ' + JSON.stringify(e.j).slice(0, 300));
  let r = await chamar('POST', '/magalu/nf-full/ext/registrar', { empresa: 'good', arquivo: LOTE1, tipo: 'S', resumo: { importados: 2 } });
  assert.ok(r.status === 200 && r.j.ok === true && r.j.chaves_novas === 2 && r.j.guardadas_saida === 2, 'A: registrar as saídas: ' + JSON.stringify(r));
  r = await chamar('POST', '/magalu/nf-full/ext/registrar', { empresa: 'good', arquivo: LOTE1, tipo: 'E', resumo: { importados: 1 } });
  assert.ok(r.status === 200 && r.j.ok === true && r.j.chaves_novas === 1 && r.j.guardadas_entrada === 1 && r.j.guardadas_saida === 2, 'A: registrar a entrada sem perder as saídas: ' + JSON.stringify(r));
  const guardado = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
  assert.deepStrictEqual([guardado.saida.sort(), guardado.entrada], [[chave(1), chave(2)], [chave(3)]], 'A: as chaves estão no disco');
  assert.deepStrictEqual(fs.readdirSync(dir).filter((n) => /\.tmp-/.test(n)), [], 'A: nenhum temporário largado');
  e = await chamar('GET', '/magalu/nf-full/ext/estado?idEmpresa=4956030980');
  assert.ok(e.j.ok && e.j.precisa === false, 'A: depois de registrado (e lido do disco), o lote não é oferecido de novo: ' + JSON.stringify(e.j).slice(0, 200));

  /* B — chega um lote novo e o disco está cheio na hora do recibo */
  lote(LOTE2, [1, 2, 10, 11], [3]);
  const antes = fs.readFileSync(ARQ, 'utf8');
  r = await semDisco(() => chamar('POST', '/magalu/nf-full/ext/registrar', { empresa: 'good', arquivo: LOTE2, tipo: 'S', resumo: { importados: 2 } }));
  assert.ok(r.status === 500 && r.j.ok === false && r.j.recibo === false && /gravada/.test(r.j.erro), 'B: disco cheio — sem recibo (veio ' + JSON.stringify(r) + ')');
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antes, 'B: o histórico que existia ficou INTEIRO');
  e = await chamar('GET', '/magalu/nf-full/ext/estado?idEmpresa=4956030980');
  assert.ok(e.j.precisa === true && e.j.novas_saida === 2, 'B: sem recibo, as 2 novas continuam pendentes (e só elas): ' + JSON.stringify(e.j).slice(0, 200));

  /* C — a lista cortada no meio (o que a gravação direta deixava): ninguém a lê como "nada importado" */
  fs.writeFileSync(ARQ, antes.slice(0, 40));
  r = await chamar('POST', '/magalu/nf-full/ext/registrar', { empresa: 'good', arquivo: LOTE2, tipo: 'S', resumo: {} });
  assert.ok(r.status === 500 && r.j.ok === false && r.j.recibo === false && /lida/.test(r.j.erro), 'C: lista ilegível — sem recibo: ' + JSON.stringify(r));
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antes.slice(0, 40), 'C: a lista ilegível NÃO foi regravada só com o lote novo');
  e = await chamar('GET', '/magalu/nf-full/ext/estado?idEmpresa=4956030980');
  assert.ok(e.status === 500 && e.j.ok === false && !('precisa' in e.j) && /já importadas/.test(e.j.erro) && !/zip/.test(e.j.erro), 'C: o estado não diz "falta tudo" — diz que não leu a lista (não que o zip está ruim): ' + JSON.stringify(e));
  const z = await chamar('GET', '/magalu/nf-full/arquivo?nome=' + LOTE2 + '&tipo=saida&novas=good');
  assert.ok(z.status === 500 && z.j && z.j.ok === false, 'C: o ZIP "só as novas" não sai com a lista ilegível (viria com as 4): ' + JSON.stringify(z));
  for (const ruim of ['[]', 'null', '']) { fs.writeFileSync(ARQ, ruim); r = await chamar('POST', '/magalu/nf-full/ext/registrar', { empresa: 'good', arquivo: LOTE2, tipo: 'S' }); assert.strictEqual(r.status, 500, 'C: conteúdo que não é a lista (' + (ruim || 'vazio') + ')'); }
  fs.writeFileSync(ARQ, antes);

  /* D — o arquivo do lote não existe mais: sem recibo (antes: "ok, 0 chaves novas") */
  r = await chamar('POST', '/magalu/nf-full/ext/registrar', { empresa: 'good', arquivo: 'good-2020-01-01-0000.zip', tipo: 'S' });
  assert.ok(r.status === 500 && r.j.recibo === false && /lote/.test(r.j.erro), 'D: lote ausente — sem recibo: ' + JSON.stringify(r));
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antes, 'D: e nada foi regravado');

  /* e o caminho bom volta a funcionar: o recibo sai, com o histórico preservado */
  r = await chamar('POST', '/magalu/nf-full/ext/registrar', { empresa: 'good', arquivo: LOTE2, tipo: 'S', resumo: { importados: 2 } });
  assert.ok(r.status === 200 && r.j.ok && r.j.chaves_novas === 2 && r.j.guardadas_saida === 4 && r.j.guardadas_entrada === 1, 'o recibo sai e soma ao histórico: ' + JSON.stringify(r));

  /* a Toolbox: resposta que não é 2xx no registro vira o aviso de "REGISTRO falhou" (não "Pronto") */
  const EXT = fs.readFileSync(path.join(__dirname, '..', 'toolbox-extensao', 'ct-nf.js'), 'utf8');
  assert.ok(/if \(!rReg\.ok\) _regFalhou = 'HTTP ' \+ rReg\.status;/.test(EXT) && /if \(_regFalhou\) msg\('⚠ Importadas no Bling, mas o REGISTRO no servidor falhou/.test(EXT), 'a Toolbox distingue a falha do recibo da falha da importação');

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — notas da Magalu: o recibo da importação só sai depois de gravado (disco cheio, lista ilegível e lote ausente recusam; o histórico fica inteiro)');
  process.exit(0);   /* o módulo agenda um cron ao carregar */
})().catch((e) => { console.error('✗', e && e.stack || e); process.exit(1); });
