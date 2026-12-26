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
/* 26/12/2026 (check de segurança pedido pelo dono) — o limite acima é POR envio, e o login lê o corpo antes de saber quem é: 40 envios de
   11 MB ao mesmo tempo, sem login, passavam todos e enchiam a memória do serviço das três empresas. Agora os envios GRANDES (a partir de
   512 KB) em leitura têm um teto SOMADO; passou, o que estourou é cortado. O envio normal das telas (poucos KB) nunca entra nessa conta:
   sob ataque o galpão segue trabalhando. */
const GRANDE = 512 * 1024, TETO_EM_LEITURA = 64 * 1024 * 1024;
let emLeitura = 0;
function readBody(req) {
  return new Promise((resolve, reject) => {
    const pedacos = [];
    let tam = 0, contado = 0;
    const soltar = () => { emLeitura -= contado; contado = 0; };
    req.on('close', soltar);   // quem mandava foi embora no meio
    req.on('data', c => {
      tam += c.length;
      if (tam > GRANDE) { emLeitura += tam - contado; contado = tam; }
      if (tam > MAX_BODY || (contado && emLeitura > TETO_EM_LEITURA)) {
        const cheio = tam <= MAX_BODY;
        soltar(); pedacos.length = 0; req.removeAllListeners('data');
        req.destroy(); // corta a conexão antes de estourar a memória
        reject(new Error(cheio ? 'servidor ocupado com envios grandes' : 'payload muito grande'));
        return;
      }
      pedacos.push(Buffer.isBuffer(c) ? c : Buffer.from(String(c)));
    });
    req.on('end', () => {
      soltar();
      /* 26/12: os pedaços juntos ANTES de virar texto (a letra acentuada que chega partida em dois pedaços saía estragada), e o
         corpo que não é objeto ("null", um número, um texto) vale como vazio — as rotas leem campos dele e estouravam com 500 */
      let v = null;
      try { v = JSON.parse(Buffer.concat(pedacos).toString('utf8')); } catch { v = null; }
      resolve(v && typeof v === 'object' ? v : {});
    });
    req.on('error', reject);
  });
}

module.exports = { json, html, readBody, emLeitura: () => emLeitura };
