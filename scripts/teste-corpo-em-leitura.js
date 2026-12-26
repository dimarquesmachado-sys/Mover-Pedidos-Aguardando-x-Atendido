'use strict';
/* 26/12/2026 — ENVIO GIGANTE SEM LOGIN NÃO ENCHE A MEMÓRIA DO MOVER (check de segurança pedido pelo dono). O limite era por envio (12 MB) e o
   login lê o corpo antes de saber quem é: 40 envios de 11 MB ao mesmo tempo passavam todos. Aqui, com um servidor HTTP de verdade lendo pelo
   `readBody` de produção (lib/http.js):
     1. 40 × 11 MB ao mesmo tempo: o que está em leitura nunca passa do teto somado, os que estouram são cortados, e o envio normal das telas
        (poucos KB) entra no meio do ataque;
     2. um envio grande sozinho (a selfie do ponto, um anexo) entra inteiro; acima de 12 MB é recusado, como antes;
     3. quem desiste no meio, ou segura o envio e cai, devolve o espaço: a conta volta a zero. */
const assert = require('assert'), http = require('http');
const { json, readBody, emLeitura } = require('../lib/http');
const MB = 1024 * 1024, TETO = 64 * MB;

(async () => {
  let pico = 0; const recusas = [];
  const srv = http.createServer((req, res) => { readBody(req).then((b) => json(res, 200, { ok: true, letras: String(b.a || '').length }), (e) => { recusas.push(e.message); try { json(res, 400, { ok: false }); } catch (x) { /* cortado */ } }); });
  srv.on('connection', (s) => s.on('data', () => { pico = Math.max(pico, emLeitura()); }));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const porta = srv.address().port;
  const corpo = (n) => Buffer.concat([Buffer.from('{"a":"'), Buffer.alloc(n, 120), Buffer.from('"}')]);
  const mandar = (b, meio) => new Promise((ok) => { const q = http.request({ host: '127.0.0.1', port: porta, method: 'POST', agent: false, headers: { 'content-type': 'application/json', 'content-length': b.length } }, (r) => { let t = ''; r.on('data', (d) => { t += d; }); r.on('end', () => { let j = {}; try { j = JSON.parse(t); } catch (e) { /* vazio */ } ok({ st: r.statusCode, j }); }); });
    q.on('error', () => ok({ st: 0, j: {} })); if (meio) { q.write(b.subarray(0, meio)); setTimeout(() => q.destroy(), 150); } else q.end(b); });
  try {
    /* 1 — cada envio começa e segura o resto: todos em leitura ao mesmo tempo */
    const grande = corpo(11 * MB), abertos = [];
    const ataque = Promise.all(Array.from({ length: 40 }, () => new Promise((ok) => { const q = http.request({ host: '127.0.0.1', port: porta, method: 'POST', agent: false, headers: { 'content-type': 'application/json', 'content-length': grande.length } }, (r) => { r.resume(); r.on('end', () => ok(r.statusCode)); }); q.on('error', () => ok(0)); abertos.push(q); q.write(grande.subarray(0, 10 * MB)); })));
    await new Promise((r) => setTimeout(r, 1200));
    const cortados = recusas.length, normais = await Promise.all(Array.from({ length: 30 }, () => mandar(corpo(20 * 1024))));
    assert.ok(normais.every((x) => x.st === 200 && x.j.letras === 20 * 1024), 'o envio normal foi barrado no meio do ataque: ' + JSON.stringify(normais.map((x) => x.st)));
    assert.ok(pico <= TETO + MB && emLeitura() <= TETO, 'em leitura ao mesmo tempo: pico de ' + Math.round(pico / MB) + ' MB');
    assert.ok(cortados >= 30 && recusas.every((m) => m === 'servidor ocupado com envios grandes'), cortados + ' cortados: ' + [...new Set(recusas)]);
    for (const q of abertos) { if (!q.destroyed) q.end(grande.subarray(10 * MB)); }
    const fim = await ataque; assert.ok(fim.filter((s) => s === 200).length >= 1 && emLeitura() === 0, 'os que couberam terminam e a conta zera: ' + JSON.stringify(fim) + ' ' + emLeitura());
    console.log('ok  40 × 11 MB juntos: no máximo ' + Math.round(pico / MB) + ' MB em leitura, ' + cortados + ' cortados, e os 30 envios normais no meio entraram');

    /* 2 */
    const um = await mandar(corpo(10 * MB)); assert.ok(um.st === 200 && um.j.letras === 10 * MB, 'um envio de 10 MB sozinho: ' + um.st);
    recusas.length = 0; const demais = await mandar(corpo(13 * MB)); assert.ok(demais.st !== 200 && recusas[0] === 'payload muito grande', '13 MB: ' + demais.st + ' ' + recusas[0]);
    const seguidos = []; for (let i = 0; i < 9; i++) seguidos.push((await mandar(corpo(9 * MB))).st); assert.ok(seguidos.every((s) => s === 200), 'nove de 9 MB, um depois do outro: ' + seguidos);
    console.log('ok  um envio grande de cada vez entra inteiro (a conta não acumula), e acima de 12 MB é recusado como antes');

    /* 3 */
    await Promise.all(Array.from({ length: 5 }, () => mandar(grande, 6 * MB))); await new Promise((r) => setTimeout(r, 200));
    assert.strictEqual(emLeitura(), 0, 'quem desistiu no meio deixou ' + Math.round(emLeitura() / MB) + ' MB presos na conta');
    console.log('ok  quem desiste no meio devolve o espaço');
    srv.closeAllConnections(); srv.close(); process.exit(0);
  } catch (e) { console.error('FALHOU: ' + (e.stack || e)); process.exit(1); }
})();
