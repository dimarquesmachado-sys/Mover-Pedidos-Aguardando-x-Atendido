'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   📏 MEDIDAS DO GALPÃO — as rotas (15/12/2026). O dono: "criar uma tela no sistema, q copie exatamente os porta paletes e
   estantes hoje q ja tem cadastrados, e o funcionario clica em algum no mapa, e abre o porta paletes selecionado embaixo onde
   ele preenche as medidas q precisa … em centímetros … Tudo podendo ser editado alterado, bastando clicar em cima informar
   alguma medida e ok pra salvar". As medidas são do GALPÃO (um arquivo só, lib/galpao-medidas — as empresas do galpão leem o
   mesmo); quem preenche é a equipe: QUALQUER pessoa logada no WMS (fica quem e quando).
   Rotas (com a sessão do checkout):
     GET  <prefixo>/galpao-medidas          a tela (lib/checkout/painel/medidas-galpao)
     GET  <prefixo>/galpao-medidas-ler      { ok, ruas (a planta), medidas: { 'A-02': … }, aviso? }
     POST <prefixo>/galpao-medidas-salvar   { codigo, mudancas: [{ campo, nivel?, valor }] } → { ok, codigo, mudou, medida } |
                                            400 (medida inválida) | 409 (o arquivo salvo ilegível) | 500 (disco)
   ───────────────────────────────────────────────────────────────────────────── */
const GM = require('../galpao-medidas');

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca', 'souAdmin']) if (!o || !o[n]) throw new Error('rotas-galpao-medidas: falta ' + n);
  const { prefixo, json, readBody, validarSessao, marca, souAdmin } = o;
  const agora = o.agora || (() => Date.now());
  const ROTAS = [prefixo + '/galpao-medidas', prefixo + '/galpao-medidas-ler', prefixo + '/galpao-medidas-salvar'];
  return async function rotasGalpaoMedidas(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (ROTAS.indexOf(p) < 0) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String((sess && sess.nome) || sess || '');
    if (method === 'GET' && p === ROTAS[0]) {
      let tela;
      try { tela = require('./painel/medidas-galpao').renderizar(marca, { admin: souAdmin(quem) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela das medidas: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    if (method === 'GET' && p === ROTAS[1]) {
      let r;
      try { r = Object.assign({ ruas: require('../galpao-planta').ruas() }, GM.todas()); }
      catch (e) { json(res, 500, { ok: false, erro: 'as medidas do galpão: ' + e.message }); return true; }
      json(res, 200, r);
      return true;
    }
    if (method === 'POST' && p === ROTAS[2]) {
      let body;
      try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = GM.salvar(body, quem, agora());
      if (!r.ok) { json(res, r.status || 500, { ok: false, erro: r.erro }); return true; }
      if (r.mudou) console.log('[WMS] ' + quem + ' salvou ' + r.mudou + (r.mudou === 1 ? ' medida' : ' medidas') + ' do ' + r.codigo);
      json(res, 200, r);
      return true;
    }
    json(res, 405, { ok: false, erro: 'método não aceito' });
    return true;
  };
}

module.exports = { criar };
