'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   🔓 LOGINS ABERTOS NO CELULAR — as rotas (06/12/2026). O dono: "nao pode sao 2 logins d mm usuario em celular. Pois cada um
   tem o seu" e, escolhendo, o login no 2º celular é RECUSADO enquanto o 1º estiver aberto (lib/checkout/sessao-operador ›
   abrirCelular). O que ficou preso (o celular quebrou, acabou a bateria, ficou em casa) o ADMIN libera aqui — sem esperar a
   meia-noite. O registro é um só pras empresas todas (o mesmo processo): a tela mostra os celulares de todas.
   Rotas (com a sessão do checkout, SÓ ADMIN — a regra da aprovação: admin explícito na lista da empresa):
     GET  <prefixo>/logins-abertos          a tela (lib/checkout/painel/logins-abertos)
     GET  <prefixo>/logins-abertos-lista    { ok, celulares:[{ chave, empresa, nome, desde, ua }] }
     POST <prefixo>/logins-liberar          { chave } → { ok } | 404 (esse celular já não estava aberto)
   ───────────────────────────────────────────────────────────────────────────── */
const SO = require('./sessao-operador');

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca', 'souAdmin']) if (!o || !o[n]) throw new Error('rotas-logins-abertos: falta ' + n);
  const { prefixo, json, readBody, validarSessao, marca, souAdmin } = o;
  const ROTAS = [prefixo + '/logins-abertos', prefixo + '/logins-abertos-lista', prefixo + '/logins-liberar'];
  return async function rotasLoginsAbertos(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (ROTAS.indexOf(p) < 0) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    if (souAdmin(String(sess)) !== true) { json(res, 403, { ok: false, erro: 'só admin' }); return true; }
    if (method === 'GET' && p === ROTAS[0]) {
      let tela;
      try { tela = require('./painel/logins-abertos').renderizar(marca); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela dos logins: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    if (method === 'GET' && p === ROTAS[1]) { json(res, 200, { ok: true, celulares: SO.celularesAbertos() }); return true; }
    if (method === 'POST' && p === ROTAS[2]) {
      let body;
      try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const chave = String(body.chave || '');
      if (!SO.celularesAbertos().some((c) => c.chave === chave)) { json(res, 404, { ok: false, erro: 'esse celular já não estava aberto' }); return true; }
      if (!SO.liberarCelular(chave)) { json(res, 500, { ok: false, erro: 'não consegui liberar — tente de novo' }); return true; }
      console.log('[LOGIN] ' + String(sess) + ' liberou o celular de ' + chave);
      json(res, 200, { ok: true });
      return true;
    }
    json(res, 405, { ok: false, erro: 'método não aceito' });
    return true;
  };
}

module.exports = { criar };
