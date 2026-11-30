'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/rotas-enderecos.js — ENDEREÇOS DO GALPÃO E ETIQUETAS (30/11/2026)

   1º passo da contagem que começa em 01/12 (pedido do dono): o estoquista gera as etiquetas de endereço em lote (rua,
   prédios, níveis, apartamentos), vê a prévia, imprime na Zebra e cola nas vigas e prateleiras. O endereço impresso fica
   CADASTRADO (lib/galpao-enderecos): é o que a contagem por localização vai reconhecer quando ele bipar.

   O cadastro é um só pro galpão; a tela é servida no checkout de cada empresa (com a marca dela) — quem está logado no
   checkout da empresa pode gerar e imprimir (é o estoquista quem etiqueta o galpão).

   Rotas (todas exigem a sessão do checkout):
     GET  <prefixo>/enderecos                  → a tela
     POST <prefixo>/enderecos-gerar            { faixa, registrar } → { ok, enderecos, novos?, ja? }
                                               registrar:false = só a prévia; true = cadastra (o que já existe fica)
     GET  <prefixo>/enderecos-lista[?rua=A]    → { ok, enderecos }
     GET  <prefixo>/enderecos-ver?codigo=…     → { ok, endereco | null, codigo? }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const G = require('../galpao-enderecos');

function criar(ctx) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca']) {
    if (!ctx || ctx[n] === undefined) throw new Error('rotas-enderecos: falta ' + n + ' no contexto');
  }
  const { prefixo, json, readBody, validarSessao, marca } = ctx;
  const agora = ctx.agora || (() => Date.now());

  function sessao(req) { return validarSessao(req.headers && req.headers['cookie']); }

  return async function rotasEnderecos(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (typeof p !== 'string' || (p !== prefixo + '/enderecos' && p.indexOf(prefixo + '/enderecos-') !== 0)) return false;

    const sess = sessao(req);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }

    if (method === 'GET' && p === prefixo + '/enderecos') {
      let tela;
      /* os atalhos levam o ✅ Aprovar só pra admin (ctx.souAdmin — a regra da aprovação); sem a peça, ninguém */
      try { tela = require('./painel/enderecos').renderizar(marca, { admin: typeof ctx.souAdmin === 'function' && ctx.souAdmin(String(sess.nome || sess || '')) === true }); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela de endereços: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }

    if (method === 'POST' && p === prefixo + '/enderecos-gerar') {
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const f = G.gerarFaixa(body && body.faixa);
      if (!f.ok) { json(res, 400, f); return true; }
      /* faixa que contradiz o que já está colado (prédio de outro tipo, nível com/sem apartamento) é recusada JÁ NA PRÉVIA,
         e o registrar confere de novo antes de imprimir (409 = conflito com o cadastro; 500 = disco) */
      if (!(body && body.registrar === true)) {
        const c = G.conferir(f.enderecos);
        if (!c.ok) { json(res, c.conflitos ? 409 : 500, c); return true; }
        json(res, 200, { ok: true, enderecos: f.enderecos });
        return true;
      }
      const r = G.registrar(f.enderecos, String(sess.nome || sess || ''), agora());
      if (!r.ok) { json(res, r.conflitos ? 409 : 500, r); return true; }
      json(res, 200, { ok: true, enderecos: f.enderecos, novos: r.novos, ja: r.ja });
      return true;
    }

    if (method === 'GET' && p === prefixo + '/enderecos-lista') {
      const r = G.listar(urlObj.searchParams.get('rua') || '');
      json(res, r.ok ? 200 : 500, r);
      return true;
    }

    if (method === 'GET' && p === prefixo + '/enderecos-ver') {
      const r = G.buscar(urlObj.searchParams.get('codigo') || '');
      json(res, r.ok ? 200 : (r.erro && /inválido/.test(r.erro) ? 400 : 500), r);
      return true;
    }

    json(res, 404, { ok: false, erro: 'rota de endereços desconhecida' });
    return true;
  };
}

module.exports = { criar };
