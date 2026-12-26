'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   🤖 OS AGENTES VENDEDORES — as rotas do painel (25/12/2026; a conta: lib/agentes-painel). As três empresas e as que vierem: a peça nasce em
   lib/checkout/rotas-operacao. SÓ LEITURA: nenhuma rota daqui grava, liga agente ou chama marketplace.
   SÓ ADMIN (a sessão do admin da empresa ou a ADMIN_KEY no header); quem não é: a tela leva pro painel, os dados respondem 404.
     GET <prefixo>/agentes                     a tela
     GET <prefixo>/agentes-ler?dias=7|30|90|180 | ?per=hoje|ontem|3dias|ano | ?de=…&ate=…    { ok, hoje, agentes, atencoes, ads, shopee, promocoes, anuncios, decisoes } | 400 | 500
     GET <prefixo>/agentes-margem              { ok, autorizada, rodando, lido_em, aliquota, resumo, linhas } — a margem de cada anúncio no preço de hoje
     GET <prefixo>/agentes-fatura?(o mesmo período)       { ok, disponivel, linhas: [{ nome, valor, campanhas }] } — separada: a fatura é um arquivo grande
   ───────────────────────────────────────────────────────────────────────────── */
const P = require('../agentes-painel');

function criar(o) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'lerChaveAdmin', 'souAdmin', 'marca', 'CACHE_DIR', 'readJson', 'empresa']) if (!o || !o[n]) throw new Error('rotas-agentes: falta ' + n);
  const { prefixo, json, validarSessao, lerChaveAdmin, souAdmin, marca, CACHE_DIR, readJson, empresa } = o;
  const TELA = prefixo + '/agentes', LER = prefixo + '/agentes-ler', FATURA = prefixo + '/agentes-fatura', MARGEM = prefixo + '/agentes-margem';
  const ehAdmin = (req, urlObj) => {
    const s = validarSessao(req.headers && req.headers.cookie), nome = String((s && s.nome) || s || '');
    if (nome && souAdmin(nome) === true) return true;
    const k = lerChaveAdmin(req, urlObj);
    return !!process.env.ADMIN_KEY && k === process.env.ADMIN_KEY;
  };
  return async function rota(req, res, urlObj, method) {
    const p = urlObj.pathname;
    if (method !== 'GET' || ![TELA, LER, FATURA, MARGEM].includes(p)) return false;
    const pode = ehAdmin(req, urlObj);
    if (p === TELA) {
      if (!pode) { res.writeHead(302, { Location: prefixo + '/painel', 'Cache-Control': 'no-store' }); res.end(); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(require('./barra-dos-sistemas').comBarra(require('./painel/agentes').renderizar(marca))); return true;
    }
    if (!pode) { json(res, 404, { ok: false, erro: 'não encontrado' }); return true; }
    const g = (k) => urlObj.searchParams.get(k), q = g('dias'), per = g('per') != null || g('de') != null || g('ate') != null ? { per: g('per') == null ? undefined : g('per'), de: g('de') == null ? undefined : g('de'), ate: g('ate') == null ? undefined : g('ate') } : { dias: q == null ? 30 : /^\d{1,3}$/.test(q) ? +q : 0 };
    if (!P.janela(per, new Date(o.agora ? o.agora() : Date.now()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }))) { json(res, 400, { ok: false, erro: 'escolha um período que exista, até hoje e de no máximo 400 dias' }); return true; }
    const ctx = { empresa, CACHE_DIR, readJson, agora: o.agora ? o.agora() : undefined };
    try { json(res, 200, p === MARGEM ? Object.assign({ ok: true }, P.margemDosAnuncios(ctx)) : p === LER ? Object.assign({ ok: true }, P.montar(Object.assign({}, per, ctx))) : P.publicidadeDaFatura(ctx, per)); }
    catch (e) { console.error('[agentes ' + empresa + ']', e && e.message); json(res, 500, { ok: false, erro: 'não consegui montar o painel' }); }
    return true;
  };
}
module.exports = { criar };
