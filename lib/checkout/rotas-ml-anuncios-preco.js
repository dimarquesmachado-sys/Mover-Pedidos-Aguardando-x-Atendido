'use strict';
/* lib/checkout/rotas-ml-anuncios-preco.js — COMO ESTÁ CADA ANÚNCIO NO MERCADO LIVRE, AGORA (28/12/2026), pra Esteira mudar o preço com segurança.
   O dono: "se a gente colocar clássico ou premium aqui dentro da grade … deveria refletir lá dentro do nova experiência de anúncio". Quem grava é a Esteira, pelo Bling (o mesmo
   comando do lápis de preço da tela dele, que muda o Bling e o Mercado Livre). Aqui só se LÊ, porque o Bling não sabe tudo: em 28/12 o anúncio de 180 mm estava ligado também no
   produto de 125 mm, e com o preço velho (R$ 22,90 no Bling, R$ 19,90 no Mercado Livre). Então, antes de mudar: o SKU que o anúncio tem lá, o preço de verdade e o que impede.
     GET <prefixo>/ml-anuncios-preco?ids=MLB1,MLB2 (até 20; só o admin) → { ok, empresa, anuncios: [{ id, ok: true, sku, preco, situacao, tipo, impede: [texto] } | { id, ok: false, erro }] }
   Não ler é dito por anúncio: nunca vira "pode mudar". Nenhum dado de comprador. */
const MAX_IDS = 20, JUNTOS = 4, ITEM = /^MLB\d{5,15}$/;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const skuDe = (x) => { const a = (Array.isArray(x.attributes) ? x.attributes : []).find((y) => y && y.id === 'SELLER_SKU'); return String((a && a.value_name) || x.seller_custom_field || '').trim() || null; };

async function umAnuncio(pedir, id) {
  try {
    const x = await pedir('/items/' + id + '?attributes=id,status,price,original_price,listing_type_id,variations,tags,attributes,seller_custom_field');
    if (x.id !== id || !num(x.price)) throw new Error('o Mercado Livre não disse o preço');
    let promos; try { promos = await pedir('/seller-promotions/items/' + id + '?app_version=v2'); } catch (e) { if (!/respondeu 404$/.test(e.message)) throw e; promos = []; }
    if (!Array.isArray(promos)) throw new Error('o Mercado Livre não disse se ele está em promoção');
    const dentro = promos.filter((p) => p && ['started', 'pending'].includes(p.status)), impede = [];
    if (dentro.length || num(x.original_price) > x.price) impede.push('está em promoção' + (dentro[0] && dentro[0].name ? ' (' + String(dentro[0].name).slice(0, 60) + ')' : ''));
    if (Array.isArray(x.variations) && x.variations.length) impede.push('tem variações');
    if (Array.isArray(x.tags) && x.tags.includes('dynamic_standard_price')) impede.push('está com o preço automático do Mercado Livre ligado');
    if (!['active', 'paused'].includes(x.status)) impede.push('não está ativo nem pausado no Mercado Livre');
    return { id, ok: true, sku: skuDe(x), preco: x.price, situacao: x.status, tipo: x.listing_type_id || null, impede };
  } catch (e) { return { id, ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
}
async function varios(pedir, ids) { const l = []; for (let i = 0; i < ids.length; i += JUNTOS) l.push(...await Promise.all(ids.slice(i, i + JUNTOS).map((id) => umAnuncio(pedir, id)))); return l; }

function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-ml-anuncios-preco: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o, ROTA = PREFIXO + '/ml-anuncios-preco';
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie), nao = (st, erro) => { json(res, st, { ok: false, empresa: EMPRESA, erro }); return true; };
    if (!((process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)))) { json(res, 404, { error: 'not found' }); return true; }
    if (method !== 'GET') return nao(405, 'só GET');
    const ids = [...new Set(String(urlObj.searchParams.get('ids') || '').split(',').map((x) => x.trim()).filter(Boolean))];
    if (!ids.length || ids.length > MAX_IDS || !ids.every((x) => ITEM.test(x))) return nao(400, 'mande de 1 a ' + MAX_IDS + ' anúncios (MLB…)');
    if (typeof D.garantirTokenML !== 'function') return nao(200, 'esta empresa está sem o acesso ao Mercado Livre');
    let l; try { const { pedir } = require('../ml-promocoes-margem').perguntador({ garantirTokenML: D.garantirTokenML, fetch: D.fetch || require('node-fetch'), dorme: D.dorme, pausaMs: D.pausaMs }); l = await varios(pedir, ids); }
    catch (e) { return nao(200, 'não consegui perguntar ao Mercado Livre'); }
    json(res, 200, { ok: true, empresa: EMPRESA, anuncios: l }); return true;
  };
}
module.exports = { criar, umAnuncio, skuDe, MAX_IDS };
