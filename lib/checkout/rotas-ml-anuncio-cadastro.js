'use strict';
/* lib/checkout/rotas-ml-anuncio-cadastro.js — a Esteira cadastra o anúncio do Mercado Livre sem planilha (29/12/2026; a regra é de lib/ml-anuncio-bling). Só admin.
     POST <prefixo>/ml-anuncio-cadastro { acao: 'criar' | 'publicar' | 'conferir' | 'apagar', … } → a resposta da peça, com `empresa`
   Os anúncios só abrem pelo acesso dos pedidos: o das imagens não tem essa permissão no Bling (lido em 28/12 com a consulta anuncios_no_bling).
   29/12 — o que foi pedido em cada rascunho fica guardado na pasta de dados da empresa (lib/ml-anuncio-memoria): é contra isso que o anúncio é conferido no Mercado Livre depois
   de publicar (o Bling não mostra o tipo, o frete nem a categoria do rascunho). Sem a pasta, nada é dado por conferido. */
const API = 'https://api.mercadolibre.com/items/';
const acessoPadrao = (id) => { const a = require('../conector-leitura-anuncios-bling').acessosDe(id).find((x) => x.acesso === 'pedidos'), b = a && a.pedir(); if (!b) return null; return { blingReq: b, buscarProdutoPorId: async (i) => { const d = await b('GET', '/produtos/' + i); return (d && d.data) || null; } }; };
const lojasPadrao = (id) => { try { return require('../../' + id + '/blingApi').ME_LOJA_IDS || []; } catch (e) { return []; } };
function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-ml-anuncio-cadastro: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o, ROTA = PREFIXO + '/ml-anuncio-cadastro';
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie), daChave = !!process.env.ADMIN_KEY && k === process.env.ADMIN_KEY;
    if (!(daChave || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)))) { json(res, 404, { error: 'not found' }); return true; }
    const sai = (st, x) => { json(res, st, Object.assign({ empresa: EMPRESA }, x)); return true; };
    if (method !== 'POST') return sai(405, { ok: false, erro: 'só POST' });
    const csrf = daChave ? null : require('../http/acao-segura').recusaCsrf(req, method); if (csrf) return sai(403, { ok: false, erro: csrf });
    let b = null; try { b = await D.readBody(req); if (typeof b === 'string') b = JSON.parse(b || '{}'); } catch (e) { b = null; }
    const faz = { criar: 'criar', publicar: 'publicar', conferir: 'publicar', apagar: 'apagar' }[b && Object.prototype.hasOwnProperty.call({ criar: 1, publicar: 1, conferir: 1, apagar: 1 }, b.acao) ? b.acao : '']; if (!faz) return sai(400, { ok: false, erro: 'mande a acao: criar, publicar, conferir ou apagar' });
    try {
      const id = require('./config-empresa').configCheckout(EMPRESA).id, bling = (o.bling || acessoPadrao)(id), lojas = (o.lojas || lojasPadrao)(id), busca = D.fetch || require('node-fetch');
      if (!bling) return sai(200, { ok: false, erro: 'esta empresa está sem o acesso do Bling aos anúncios' }); if (typeof D.garantirTokenML !== 'function') return sai(200, { ok: false, erro: 'esta empresa está sem o acesso ao Mercado Livre' });
      const pedir = require('../ml-promocoes-margem').perguntador({ garantirTokenML: D.garantirTokenML, fetch: busca, dorme: D.dorme, pausaMs: D.pausaMs }).pedir;
      /* escreve no anúncio que acabou de nascer: uma vez, com prazo; quem diz se ficou é a leitura de depois */
      const muda = async (mlb, corpo) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 20000); try { await busca(API + mlb, { method: 'PUT', signal: c.signal, headers: { Authorization: 'Bearer ' + await D.garantirTokenML(), 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); } catch (e) { /* a leitura diz */ } finally { clearTimeout(t); } };
      const guarda = o.guarda ? o.guarda(id) : (D.CACHE_DIR ? require('../ml-anuncio-memoria').criar(D.CACHE_DIR) : null);
      const r = await require('../ml-anuncio-bling')[faz]({ bling, pedir, muda, lojas, guarda, pedido: Object.assign({}, b, { so_ver: b.acao === 'conferir' }), dorme: D.dorme });
      if (b.acao !== 'conferir') console.log(`[ml-anuncio ${EMPRESA}] ${b.acao} produto ${String(b.produto).slice(0, 20)}: ${r.ok ? 'ok ' + (r.mlb || r.id || (r.aguardando ? 'aguardando' : '')) : r.erro}`);
      return sai(200, r);
    } catch (e) { console.error(`[ml-anuncio ${EMPRESA}] ${e && e.message}`); return sai(200, { ok: false, erro: String((e && e.message) || e).slice(0, 200) }); }
  };
}
module.exports = { criar };
