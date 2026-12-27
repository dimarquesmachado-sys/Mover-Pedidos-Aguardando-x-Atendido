'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   🤖 OS AGENTES VENDEDORES — as rotas do painel (25/12/2026; a conta: lib/agentes-painel). As três empresas e as que vierem: a peça nasce em
   lib/checkout/rotas-operacao. Os GET só leem: nenhum grava, liga agente ou chama marketplace.
   As duas ações da aba Propostas (POST) estão em lib/checkout/rotas-vendedor-simulacao.
   SÓ ADMIN (a sessão do admin da empresa ou a ADMIN_KEY no header); quem não é: a tela leva pro painel, os dados respondem 404.
     GET <prefixo>/agentes                     a tela
     GET <prefixo>/agentes-ler?dias=7|30|90|180 | ?per=hoje|ontem|3dias|ano | ?de=…&ate=…    { ok, hoje, agentes, atencoes, ads, shopee, promocoes, anuncios, decisoes } | 400 | 500
     GET <prefixo>/agentes-margem              { ok, autorizada, rodando, lido_em, aliquota, resumo, linhas } — a margem de cada anúncio no preço de hoje
     GET <prefixo>/agentes-promo?id=…           { ok, promocao, dia, itens } | 404 — os anúncios de uma promoção com o que sobra no preço da oferta
     GET <prefixo>/agentes-promo-conta?anuncio=…&preco=…   { ok, conta } | 400 — o que sobra num preço digitado (só os arquivos guardados)
     GET <prefixo>/agentes-vendas[?dias=7|14|30]        as visitas, as vendas e o lucro de cada anúncio, e o mesmo tanto de dias antes (lib/ml-diario)
     GET <prefixo>/agentes-vendas-anuncio?id=MLB…       um anúncio: cada preço que ele teve, e dia por dia | 404
     GET <prefixo>/agentes-relatorio[?dia=AAAA-MM-DD]  o relatório do dia (o último, sem `dia`) e os dias guardados (lib/ml-relatorio-dia)
     GET <prefixo>/agentes-fatura?(o mesmo período)       { ok, disponivel, linhas: [{ nome, valor, campanhas }] } — separada: a fatura é um arquivo grande
   ───────────────────────────────────────────────────────────────────────────── */
const P = require('../agentes-painel');

function criar(o) {
  for (const n of ['prefixo', 'json', 'validarSessao', 'lerChaveAdmin', 'souAdmin', 'marca', 'CACHE_DIR', 'readJson', 'empresa']) if (!o || !o[n]) throw new Error('rotas-agentes: falta ' + n);
  const { prefixo, json, validarSessao, lerChaveAdmin, souAdmin, marca, CACHE_DIR, readJson, empresa } = o;
  const TELA = prefixo + '/agentes', LER = prefixo + '/agentes-ler', FATURA = prefixo + '/agentes-fatura', MARGEM = prefixo + '/agentes-margem', PROMO = prefixo + '/agentes-promo', CONTA = prefixo + '/agentes-promo-conta', VENDAS = prefixo + '/agentes-vendas', ANUNCIO = prefixo + '/agentes-vendas-anuncio', RELATORIO = prefixo + '/agentes-relatorio';
  const simulacao = require('./rotas-vendedor-simulacao').criar({ prefixo, json, empresa, CACHE_DIR, readJson, agora: o.agora });   /* 27/12: as duas ações da aba Propostas (só disco) */
  const nomeDe = (req) => { const s = validarSessao(req.headers && req.headers.cookie); return String((s && s.nome) || s || ''); };
  const ehAdmin = (req, urlObj) => {
    const nome = nomeDe(req);
    if (nome && souAdmin(nome) === true) return true;
    const k = lerChaveAdmin(req, urlObj);
    return !!process.env.ADMIN_KEY && k === process.env.ADMIN_KEY;
  };
  return async function rota(req, res, urlObj, method) {
    const p = urlObj.pathname;
    if (method === 'POST' && p.startsWith(prefixo + '/agentes-')) return simulacao(req, res, urlObj, method, { adm: ehAdmin(req, urlObj), nome: nomeDe(req) || 'chave de admin' });
    if (method !== 'GET' || ![TELA, LER, FATURA, MARGEM, PROMO, CONTA, VENDAS, ANUNCIO, RELATORIO].includes(p)) return false;
    const pode = ehAdmin(req, urlObj);
    if (p === TELA) {
      if (!pode) { res.writeHead(302, { Location: prefixo + '/painel', 'Cache-Control': 'no-store' }); res.end(); return true; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin' }); res.end(require('./barra-dos-sistemas').comBarra(require('./painel/agentes').renderizar(marca))); return true;
    }
    if (!pode) { json(res, 404, { ok: false, erro: 'não encontrado' }); return true; }
    if (p === RELATORIO) {
      const d = urlObj.searchParams.get('dia'); if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) { json(res, 400, { ok: false, erro: 'o dia é AAAA-MM-DD' }); return true; }
      json(res, 200, Object.assign({ ok: true, autorizada: require('../ml-anuncios-leitura').autorizada(empresa), rodando: require('../ml-diario').rodando(CACHE_DIR) }, require('../ml-relatorio-dia').ler({ CACHE_DIR, dia: d || undefined }))); return true;
    }
    if (p === VENDAS || p === ANUNCIO) {
      const DI = require('../ml-diario'), base = { CACHE_DIR, agora: o.agora ? o.agora() : undefined }, v = (k) => String(urlObj.searchParams.get(k) || '');
      try {
        if (p === VENDAS) { const dias = v('dias') || '30', ok = ['7', '14', '30'].includes(dias); json(res, ok ? 200 : 400, ok ? Object.assign({ ok: true, autorizada: require('../ml-anuncios-leitura').autorizada(empresa) }, DI.montar(Object.assign({ dias: Number(dias) }, base))) : { ok: false, erro: 'escolha 7, 14 ou 30 dias' }); return true; }
        const d = DI.detalhe(Object.assign({ anuncio: v('id') }, base)); json(res, d ? 200 : 400, d ? Object.assign({ ok: true }, d) : { ok: false, erro: 'ainda não há dias lidos deste anúncio' });
      } catch (e) { console.error('[agentes ' + empresa + ' vendas]', e && e.message); json(res, 500, { ok: false, erro: 'não consegui montar as vendas' }); }
      return true;
    }
    if (p === PROMO || p === CONTA) {
      const PM = require('../ml-promocoes-margem'), base = { empresa, CACHE_DIR, readJson, agora: o.agora ? o.agora() : undefined }, v = (k) => String(urlObj.searchParams.get(k) || '');
      try {
        if (p === PROMO) { const r = /^[A-Z0-9-]{3,40}$/.test(v('id')) ? require('../ml-promocoes-envio').paraTela(Object.assign({ promo: v('id') }, base)) : null; json(res, r ? 200 : 400, r ? Object.assign({ ok: true }, r) : { ok: false, erro: 'esta promoção não está na última leitura' }); return true; }
        const q1 = PM.lerPedido(v('anuncio') + ':' + v('preco')); json(res, q1 ? 200 : 400, q1 ? { ok: true, conta: PM.contaNoPreco(Object.assign({}, q1[0], base)) } : { ok: false, erro: 'digite um preço, por exemplo 129,90' });
      } catch (e) { console.error('[agentes ' + empresa + ' promoções]', e && e.message); json(res, 500, { ok: false, erro: 'não consegui fazer a conta' }); }
      return true;
    }
    const g = (k) => urlObj.searchParams.get(k), q = g('dias'), per = g('per') != null || g('de') != null || g('ate') != null ? { per: g('per') == null ? undefined : g('per'), de: g('de') == null ? undefined : g('de'), ate: g('ate') == null ? undefined : g('ate') } : { dias: q == null ? 30 : /^\d{1,3}$/.test(q) ? +q : 0 };
    if (!P.janela(per, new Date(o.agora ? o.agora() : Date.now()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }))) { json(res, 400, { ok: false, erro: 'escolha um período que exista, até hoje e de no máximo 400 dias' }); return true; }
    const ctx = { empresa, CACHE_DIR, readJson, agora: o.agora ? o.agora() : undefined };
    try { json(res, 200, p === MARGEM ? Object.assign({ ok: true }, P.margemDosAnuncios(ctx)) : p === LER ? Object.assign({ ok: true }, P.montar(Object.assign({}, per, ctx))) : P.publicidadeDaFatura(ctx, per)); }
    catch (e) { console.error('[agentes ' + empresa + ']', e && e.message); json(res, 500, { ok: false, erro: 'não consegui montar o painel' }); }
    return true;
  };
}
module.exports = { criar };
