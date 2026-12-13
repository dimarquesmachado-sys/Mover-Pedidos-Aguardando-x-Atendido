'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   📊 RELATÓRIOS DO WMS — as rotas (13/12/2026). O dono: "Tem parte de relatório? … pense td q da pra bolar e entregar de relatorio
   e dados e apresentar nessa tela de relatórios. Se é q talvez ja tenha, aí me diz só onde está. Senao, bora criar." (O plano, um
   PR por parte, está em docs/NORTE-WMS.md, passo 10.)

   SÓ ADMIN (a regra da aprovação: admin explícito na lista da empresa) — o relatório soma o galpão inteiro e o custo do que está
   parado; o dono: "custo só o admin consegue ver" e, em 11/12, "Deixa esse número de sku, quantos itens já contados, pra admin só
   ver". O estoquista não recebe o link (lib/checkout/painel/atalhos-galpao) e, se abrir o endereço, leva 403.

   Rotas (com a sessão do checkout, SÓ ADMIN):
     GET <prefixo>/galpao-relatorios    a tela (lib/checkout/painel/relatorios-galpao)
   10a — o ESTOQUE do que for marcado: a tela lê as rotas que já existem — GET <prefixo>/enderecos-planta (a planta) e GET
   <prefixo>/localizacao-tudo (o estoque contado; o custo só vai pra sessão de admin) — e faz as contas nela
   (lib/checkout/painel/relatorio-estoque-galpao). As rotas de dados dos próximos relatórios (as saídas da separação, o caminho)
   entram aqui.
   ───────────────────────────────────────────────────────────────────────────── */
function criar(o) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'marca', 'souAdmin']) if (!o || !o[n]) throw new Error('rotas-galpao-relatorios: falta ' + n);
  const { prefixo, json, validarSessao, marca, souAdmin } = o;
  const TELA = prefixo + '/galpao-relatorios';
  return async function rotasGalpaoRelatorios(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    if (p !== TELA) return false;
    const sess = validarSessao(req.headers && req.headers.cookie);
    if (!sess) { json(res, 401, { ok: false, erro: 'precisa estar logado' }); return true; }
    const quem = String((sess && sess.nome) || sess || '');
    if (souAdmin(quem) !== true) { json(res, 403, { ok: false, erro: 'só admin' }); return true; }
    if (method !== 'GET') { json(res, 405, { ok: false, erro: 'método não aceito' }); return true; }
    /* de quem é a tela, com o galpão dividido (o produto sem carimbo é dela) — como no 📍 Mapeamento */
    const v = typeof o.vizinha === 'function' ? o.vizinha() : null;
    const casa = v && o.empresaId ? { id: String(o.empresaId), nome: String(o.empresaNome || o.empresaId) } : null;
    let tela;
    try { tela = require('./painel/relatorios-galpao').renderizar(marca, { casa }); }
    catch (e) { json(res, 500, { ok: false, erro: 'tela dos relatórios: ' + e.message }); return true; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(tela);
    return true;
  };
}

module.exports = { criar };
