'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O DRE DA EMPRESA — as rotas (23/12/2026, docs/NORTE-DRE.md). SÓ ADMIN: a sessão de um admin da empresa (o dono, 23/12: "Todo admin
   da empresa") ou a ADMIN_KEY. Quem não é não fica sabendo que existe: a tela leva pro painel e os dados respondem 404 "not found".
   A empresa sem DRE (a GOOD — `dre: false` na ficha, lib/checkout/config-empresa) responde o mesmo 404 pra todo mundo.
   As páginas estão nas públicas do portão só pra a sessão que caiu voltar pro painel (como o /dashboard): quem barra é esta peça.

     GET  <prefixo>/dre-configuracao   a tela da 1ª configuração (lib/checkout/painel/dre-configuracao)
     GET  <prefixo>/dre-config-ler     { ok, configurado, revisao, config, mudou_em, mudou_por, pendencias } | 500 (o arquivo que não lê)
     POST <prefixo>/dre-config-salvar  { revisao, config } → o mesmo do ler | 400 | 409 (outro salvou no meio) | 500
     GET  <prefixo>/dre-lancamentos    a tela das despesas, receitas e saques (D2 — lib/checkout/painel/dre-lancamentos)
     GET  <prefixo>/dre-lancamentos-ler?mes=AAAA-MM   (sem mês: o de agora) { ok, mes, lancamentos, apagados, totais, categorias, socios } | 400 | 500
     POST <prefixo>/dre-lancamentos-gravar            { acao, … } (lib/dre-lancamentos › agir) → { ok, lancamento } | 400 | 404 | 409 | 500
   ───────────────────────────────────────────────────────────────────────────── */
const DC = require('../dre-config');
const DL = require('../dre-lancamentos');
const { recusaCsrf } = require('../http/acao-segura');

/* o mês de agora em São Paulo ('AAAA-MM') */
const mesDe = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms)).slice(0, 7);

function criar(o) {
  for (const n of ['prefixo', 'json', 'readBody', 'validarSessao', 'lerChaveAdmin', 'marca', 'souAdmin', 'CACHE_DIR']) if (!o || !o[n]) throw new Error('rotas-dre: falta ' + n);
  if (typeof o.ligado !== 'boolean') throw new Error('rotas-dre: falta ligado');
  const { prefixo, json, readBody, validarSessao, lerChaveAdmin, marca, souAdmin, CACHE_DIR, ligado } = o;
  const agora = o.agora || (() => Date.now());
  const [LER, SALVAR, L_LER, L_GRAVAR] = ['/dre-config-ler', '/dre-config-salvar', '/dre-lancamentos-ler', '/dre-lancamentos-gravar'].map((r) => prefixo + r);
  const TELAS = new Map(['/dre-configuracao', '/dre-lancamentos'].map((r) => [prefixo + r, './painel' + r]));
  function quemE(req, urlObj) {
    const sess = validarSessao(req.headers && req.headers.cookie);
    const nome = String((sess && sess.nome) || sess || '');
    if (nome && souAdmin(nome) === true) return nome;
    const k = lerChaveAdmin(req, urlObj);
    return process.env.ADMIN_KEY && k === process.env.ADMIN_KEY ? 'admin-key' : null;
  }
  const comPendencias = (r) => Object.assign({}, r, { pendencias: DC.pendencias(r.config, mesDe(agora())) });
  return async function rotasDre(req, res, urlObj, method) {
    const p = urlObj && urlObj.pathname;
    const tela = TELAS.get(p) || null;
    if (!tela && ![LER, SALVAR, L_LER, L_GRAVAR].includes(p)) return false;
    const quem = ligado ? quemE(req, urlObj) : null;
    if (!quem) {
      if (tela && method === 'GET') { res.writeHead(302, { Location: prefixo + '/painel', 'Cache-Control': 'no-store' }); res.end(); return true; }
      json(res, 404, { error: 'not found' });
      return true;
    }
    if (tela && method === 'GET') {
      let pagina;
      try { pagina = require(tela).renderizar(marca); }
      catch (e) { json(res, 500, { ok: false, erro: 'tela do DRE: ' + e.message }); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(pagina);
      return true;
    }
    if (p === LER && method === 'GET') {
      const r = DC.ler(DC.arquivo(CACHE_DIR));
      json(res, r.ok ? 200 : 500, r.ok ? comPendencias(r) : r);
      return true;
    }
    if (p === SALVAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const r = DC.salvar(DC.arquivo(CACHE_DIR), body, quem, agora());
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      console.log('[DRE] ' + prefixo + ': ' + quem + ' salvou a configuração (revisão ' + r.revisao + ')');
      json(res, 200, comPendencias(r));
      return true;
    }
    if (p === L_LER && method === 'GET') {
      const c = DC.ler(DC.arquivo(CACHE_DIR));
      if (!c.ok) { json(res, 500, c); return true; }
      const pedido = urlObj.searchParams && urlObj.searchParams.get('mes');
      const r = DL.doMes(DL.arquivo(CACHE_DIR), c.config, pedido == null ? mesDe(agora()) : pedido);
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      json(res, 200, Object.assign(r, { categorias: c.config.categorias, socios: c.config.socios }));
      return true;
    }
    if (p === L_GRAVAR && method === 'POST') {
      const csrf = recusaCsrf(req, method);
      if (csrf) { json(res, 403, { ok: false, erro: csrf }); return true; }
      let body;
      try { body = await readBody(req); } catch (e) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      const c = DC.ler(DC.arquivo(CACHE_DIR));
      if (!c.ok) { json(res, 500, c); return true; }
      const r = DL.agir(DL.arquivo(CACHE_DIR), c.config, body, quem, agora());
      if (!r.ok) { json(res, r.status, { ok: false, erro: r.erro }); return true; }
      if (!r.igual) console.log('[DRE] ' + prefixo + ': ' + quem + ' — ' + body.acao + ' o lançamento ' + r.lancamento.id);   /* (sem valor nem texto) */
      json(res, 200, r);
      return true;
    }
    json(res, 405, { ok: false, erro: 'método não aceito' });
    return true;
  };
}

module.exports = { criar };
