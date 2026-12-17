'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   ⚙️ CONFIGURAÇÕES DO WMS — as rotas (09/12/2026). O dono: "Deixa uma opção área de configurações. Pra ativar ou desativar o
   carrinho e caixas de picking". As de cada empresa, no arquivo dela (lib/galpao-configuracoes, na pasta de cache dela); quem
   lê e muda é o ADMIN (a regra da aprovação: admin explícito na lista da empresa). Quem USA a chave é a peça de cada coisa:
   a separação (lib/checkout/rotas-galpao-separacao) lê o mesmo arquivo.
   Rotas (com a sessão do checkout, SÓ ADMIN):
     GET  <prefixo>/galpao-configuracoes          a tela (lib/checkout/painel/configuracoes-galpao)
     GET  <prefixo>/galpao-configuracoes-ler      { ok, config:{ carrinho, inventario_terminado }, mudou_em, mudou_por } | 500 (o arquivo que não lê)
     POST <prefixo>/galpao-configuracoes-salvar   { carrinho?: true|false, inventario_terminado?: true|false } → { ok, config, mudou_em, mudou_por } | 400 | 500
   ───────────────────────────────────────────────────────────────────────────── */
const GC = require('../galpao-configuracoes');

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'marca', 'souAdmin', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('rotas-galpao-configuracoes: falta ' + n);
  const { prefixo, json, readBody, validarSessao, marca, souAdmin, CACHE_DIR } = o;
  const agora = o.agora || (() => Date.now());
  const arq = () => GC.arquivo(CACHE_DIR);   /* (o mesmo que a separação lê; o caminho sai na 1ª requisição — montar a rota não mexe em disco) */
  const ROTAS = [prefixo + '/galpao-configuracoes', prefixo + '/galpao-configuracoes-ler', prefixo + '/galpao-configuracoes-salvar'];
  return async function rotasGalpaoConfiguracoes(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (ROTAS.indexOf(p) < 0) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String((sess && sess.nome) || sess || '');
    if (souAdmin(quem) !== true) { json(res, 403, { ok: false, erro: 'só admin' }); return true; }
    if (method === 'GET' && p === ROTAS[0]) {
      let tela;
      try { tela = require('./painel/configuracoes-galpao').renderizar(marca); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela das configurações: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(tela);
      return true;
    }
    if (method === 'GET' && p === ROTAS[1]) {
      const r = GC.ler(arq());
      json(res, r.ok ? 200 : 500, r);
      return true;
    }
    if (method === 'POST' && p === ROTAS[2]) {
      let body;
      try { body = (await readBody(req)) || {}; } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = GC.salvar(arq(), body, quem, agora());
      if (!r.ok) { json(res, r.status || 500, { ok: false, erro: r.erro }); return true; }
      console.log('[WMS] ' + quem + ' mudou as ⚙️ Configurações: ' + JSON.stringify(r.config));
      json(res, 200, r);
      return true;
    }
    json(res, 405, { ok: false, erro: 'método não aceito' });
    return true;
  };
}

module.exports = { criar };
