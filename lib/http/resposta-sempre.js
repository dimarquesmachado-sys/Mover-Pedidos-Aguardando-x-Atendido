'use strict';
/* 26/12 — TODO PEDIDO TEM RESPOSTA (revisão geral do WMS). O tratador do servidor é assíncrono: o que estourava FORA do try dele (o
   endereço que não é um endereço — "GET //", robô varrendo a internet — ou uma peça das rotas gerais) virava só uma linha no log, e
   quem pediu ficava esperando com a conexão aberta. Agora:
   · endereço inválido → 400, antes de qualquer rota;
   · erro que escapou → 500 curto (o motivo vai pro log, nunca pra resposta); se a resposta já tinha começado, a conexão fecha. */
function enderecoValido(url) { try { new URL(url, 'http://localhost'); return true; } catch (e) { return false; } }

function responder(res, st, erro) {
  if (res.writableEnded || res.destroyed) return;
  if (res.headersSent) { res.destroy(); return; }   /* (pela metade: fechar é mais honesto que fingir que terminou) */
  res.writeHead(st, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ ok: false, erro }));
}

function sempreResponde(tratador, log) {
  const avisar = typeof log === 'function' ? log : (t) => console.error(t);
  return async function (req, res) {
    if (!enderecoValido(req.url)) return responder(res, 400, 'endereço inválido');
    try { return await tratador(req, res); }
    catch (e) {
      avisar('[server] erro fora das rotas (' + req.method + ' ' + String(req.url).split('?')[0].slice(0, 120) + '): ' + ((e && e.message) || e));
      return responder(res, 500, 'erro no servidor — tente de novo');
    }
  };
}

module.exports = { sempreResponde, enderecoValido };
