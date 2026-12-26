'use strict';

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function html(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(body);
}

// Lê o corpo da requisição COM limite de tamanho.
// Sem limite, um POST gigante (mesmo acidental) acumula tudo na RAM e derruba o
// serviço por falta de memória (OOM). 12 MB cobre folgado os maiores payloads
// legítimos (ex: selfie do ponto em base64) e bloqueia abusos.
const MAX_BODY = 12 * 1024 * 1024; // 12 MB
function readBody(req) {
  return new Promise((resolve, reject) => {
    const pedacos = [];
    let tam = 0;
    req.on('data', c => {
      tam += c.length;
      if (tam > MAX_BODY) {
        req.destroy(); // corta a conexão antes de estourar a memória
        reject(new Error('payload muito grande'));
        return;
      }
      pedacos.push(Buffer.isBuffer(c) ? c : Buffer.from(String(c)));
    });
    req.on('end', () => {
      /* 26/12: os pedaços juntos ANTES de virar texto (a letra acentuada que chega partida em dois pedaços saía estragada), e o
         corpo que não é objeto ("null", um número, um texto) vale como vazio — as rotas leem campos dele e estouravam com 500 */
      let v = null;
      try { v = JSON.parse(Buffer.concat(pedacos).toString('utf8')); } catch { v = null; }
      resolve(v && typeof v === 'object' ? v : {});
    });
    req.on('error', reject);
  });
}

module.exports = { json, html, readBody };
