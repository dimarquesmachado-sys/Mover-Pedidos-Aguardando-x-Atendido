'use strict';
/* scripts/teste-servidor-sempre-responde.js — TODO PEDIDO TEM RESPOSTA, E O CORPO CHEGA INTEIRO (26/12/2026, a revisão geral do WMS).
   A. a peça (lib/http/resposta-sempre): endereço inválido → 400 sem chamar as rotas; erro que escapa → 500 sem o motivo; a resposta
      que já tinha começado → a conexão fecha; o log sem o que vem depois do "?";
   B. o corpo (lib/http › readBody), por uma conexão de verdade: a letra acentuada partida em dois pedaços, o "null", o número, a lista;
   C. o servidor de PRODUÇÃO no ar: o endereço inválido tem resposta, e ele segue atendendo. */
const assert = require('assert');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

const { sempreResponde } = require('../lib/http/resposta-sempre');
const { readBody } = require('../lib/http');
/* um pedido cru (o cliente http do Node não deixa mandar endereço inválido) → tudo o que voltou, ou 'PENDURADO' */
const cru = (porta, partes, ms) => new Promise((ok) => {
  let volta = ''; const s = net.connect(porta, '127.0.0.1');
  const t = setTimeout(() => { s.destroy(); ok(volta || 'PENDURADO'); }, ms || 3000);
  s.on('data', (d) => { volta += d; }); s.on('close', () => { clearTimeout(t); ok(volta || 'FECHOU'); }); s.on('error', () => {});
  s.on('connect', async () => { s.setNoDelay(true); for (const p of partes) { s.write(p); await new Promise((r) => setTimeout(r, 60)); } });
});
const GET = (url) => ['GET ' + url + ' HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'];

(async () => {
  /* ═══ A e B ═══ */
  const logs = []; let chamou = 0;
  const srv = http.createServer(sempreResponde(async (req, res) => {
    chamou++;
    if (req.url.startsWith('/estoura')) throw new Error('motivo interno');
    if (req.url === '/metade') { res.writeHead(200, { 'Content-Length': 50 }); res.write('comecou'); throw new Error('no meio'); }
    if (req.url === '/depois') { res.end('pronto'); throw new Error('depois de responder'); }
    res.end(JSON.stringify(await readBody(req)));
  }, (t) => logs.push(t)));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const porta = srv.address().port;
  let r = await cru(porta, GET('//'));
  assert.ok(/^HTTP\/1\.1 400 /.test(r) && r.includes('endereço inválido') && chamou === 0, 'endereço inválido: 400, sem chamar as rotas — ' + r.slice(0, 80));
  r = await cru(porta, GET('/estoura?k=nao-vai-pro-log'));
  assert.ok(/^HTTP\/1\.1 500 /.test(r) && !r.includes('motivo interno'), 'o erro que escapa: 500 sem o motivo — ' + r.slice(0, 80));
  assert.ok(logs.length === 1 && logs[0].includes('motivo interno') && logs[0].includes('/estoura') && !logs[0].includes('nao-vai-pro-log'), 'o motivo no log, sem a consulta do endereço');
  r = await cru(porta, ['GET /metade HTTP/1.1\r\nHost: x\r\n\r\n'], 1500);
  assert.ok(r.includes('comecou') && logs.length === 2, r);
  { const t0 = Date.now(); await cru(porta, ['GET /metade HTTP/1.1\r\nHost: x\r\n\r\n'], 4000); assert.ok(Date.now() - t0 < 3000, 'a resposta pela metade: a conexão fecha, não fica aberta'); }
  r = await cru(porta, GET('/depois')); assert.ok(r.includes('pronto') && /^HTTP\/1\.1 200 /.test(r), 'o erro depois da resposta não a estraga');

  const post = async (corpo, corte) => {
    const b = Buffer.from(corpo, 'utf8'), cab = 'POST /c HTTP/1.1\r\nHost: x\r\nConnection: close\r\nContent-Length: ' + b.length + '\r\n\r\n';
    const v = await cru(porta, corte ? [cab, b.subarray(0, corte), b.subarray(corte)] : [cab, b]);
    return JSON.parse(v.slice(v.indexOf('\r\n\r\n') + 4).replace(/^[0-9a-f]+\r\n|\r\n0\r\n\r\n$/g, ''));
  };
  const nome = { nome: 'Luminária de mão' }, txt = JSON.stringify(nome), noAcento = Buffer.from(txt.slice(0, txt.indexOf('á')), 'utf8').length + 1;
  assert.deepStrictEqual(await post(txt, noAcento), nome, 'a letra acentuada partida em dois pedaços chega inteira');
  for (const c of ['null', '5', '"texto"', 'true', 'não é json', '']) assert.deepStrictEqual(await post(c), {}, 'o corpo ' + JSON.stringify(c) + ' vale como vazio');
  assert.deepStrictEqual(await post('[1,2]'), [1, 2], 'a lista continua chegando');
  { const q = new EventEmitter(), p = readBody(q); q.emit('data', '{"a":'); q.emit('data', Buffer.from('1}')); q.emit('end'); assert.deepStrictEqual(await p, { a: 1 }, 'o pedaço que já é texto também'); }
  srv.close();

  /* ═══ C — o servidor de produção ═══ */
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sempre-responde-')), p2 = await require('./_porta-de-teste').portaDeTeste();
  const env = { PATH: process.env.PATH, HOME: TMP, TZ: 'UTC', PORT: String(p2), ADMIN_KEY: 'chave-de-teste', DATA_DIR: TMP, CACHE_DIR: path.join(TMP, 'c'), BLING_RITMO_DIR: path.join(TMP, 'r'), TIKTOK_CACHE_DIR: path.join(TMP, 't'), SESSOES_CELULAR_ARQUIVO: path.join(TMP, 's.json') };
  for (const x of ['GIRABKP', 'AMBBKP', 'GOODBKP']) env[x + '_CACHE_DIR'] = path.join(TMP, x);
  const filho = spawn(process.execPath, ['index.js'], { cwd: raiz, env, stdio: 'ignore' });
  try {
    let no = false;
    for (let i = 0; i < 120 && !no; i++) { await new Promise((z) => setTimeout(z, 250)); no = /^HTTP/.test(await cru(p2, GET('/nao-existe'), 2000)); }
    assert.ok(no, 'o servidor não subiu');
    r = await cru(p2, GET('//'), 4000);
    assert.ok(/^HTTP\/1\.1 400 /.test(r), 'produção: o endereço inválido tem resposta — ' + r.slice(0, 80));
    assert.ok(/^HTTP\/1\.1 404 /.test(await cru(p2, GET('/nao-existe'), 4000)), 'e o servidor segue atendendo');
  } finally { filho.kill('SIGKILL'); }
  _fim = true;
  console.log('ok — todo pedido tem resposta (endereço inválido 400, erro solto 500 sem o motivo) e o corpo chega inteiro');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
