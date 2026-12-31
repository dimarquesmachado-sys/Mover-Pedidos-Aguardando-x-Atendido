'use strict';
/* lib/checkout/rotas-ml-anuncios-preco.js — COMO ESTÁ CADA ANÚNCIO NO MERCADO LIVRE, AGORA (28/12/2026), pra Esteira mudar o preço com segurança.
   O dono: "se a gente colocar clássico ou premium aqui dentro da grade … deveria refletir lá dentro do nova experiência de anúncio". Quem grava é a Esteira, pelo Bling (o mesmo
   comando do lápis de preço da tela dele, que muda o Bling e o Mercado Livre). Aqui só se LÊ, porque o Bling não sabe tudo: em 28/12 o anúncio de 180 mm estava ligado também no
   produto de 125 mm, e com o preço velho (R$ 22,90 no Bling, R$ 19,90 no Mercado Livre). Então, antes de mudar: o SKU que o anúncio tem lá, o preço de verdade e o que impede.
     GET <prefixo>/ml-anuncios-preco?ids=MLB1,MLB2 (até 20; só o admin) → { ok, empresa, anuncios: [{ id, ok: true, sku, preco, situacao, tipo, impede: [texto] } | { id, ok: false, erro }] }
     GET <prefixo>/ml-anuncios-fotos?ids=…&produto=<id no Bling> (28/12, a Esteira manda as fotos do produto pros anúncios) → { …, produto?: { ok, sku, fotos } | { ok: false, erro },
       anuncios: [{ id, ok: true, sku, situacao, fotos: [id de cada foto, na ordem], limite, impede }] }. `limite` = quantas fotos a categoria aceita (null = o ML não disse). Sem `produto`, só os anúncios.
     GET <prefixo>/ml-anuncio-novo?produto=<id no Bling> → { ok, produto } · ?categoria=MLB… → { ok, categoria } · ?buscar=texto → { ok, categorias } (28/12, a Esteira cadastra anúncio novo;
       as leituras são de lib/ml-anuncio-novo).
       29/12 — com o produto vem `guardado`: o que a pessoa já tinha preenchido e salvou ({ quando, dados } | null; `guardado_erro` se o arquivo não se lê: não é "nada salvo").
       ?sugerir=<nome do produto>&sku=<SKU> → { ok, sugestoes: [{ id, caminho, origem: 'casa' | 'ml', forte, de? }], avisos }: a categoria que a casa já usou em produto parecido
       (lib/ml-anuncio-sugestao) e, depois, as que o Mercado Livre sugere pelo nome. É sugestão: quem escolhe é a pessoa.
       29/12 (3) — ?salvas=<ids de produto no Bling, até 100> → { ok, salvas: { [id]: { id: 'MLB…', nome, caminho } }, avisos }: a categoria do Mercado Livre que a casa escolheu pra
       cada produto na tela de anunciar. O dono, olhando a grade: "ele não está salvando a categoria, ele mostra a categoria automática. Seria legal se ele mostrasse qual que é
       a categoria que a gente selecionou, né, e ficar com isso salvo". Salvo já ficava (no servidor); o que faltava era a grade perguntar. Produto sem escolha não vem.
       30/12 — ?frete=<peso da embalagem em gramas>&precos=<até 30, separados por vírgula: 42.9,44.9> → { ok, frete: { peso_g, reputacao, linhas: [{ preco, sem, com,
       sem_especial?, com_especial? }], avisos } }: quanto a loja paga de envio por venda com e sem o frete grátis (lib/ml-anuncio-novo › custoDoEnvio). O dono: "da pra escolher
       qdo abaixo de 79 reais … deixa a gente escolher" — a tela mostra os dois números ao lado da opção. Só lê (a reputação da conta, no Mercado Livre).
   Não ler é dito por anúncio: nunca vira "pode mudar". Nenhum dado de comprador. */
const MAX_IDS = 20, JUNTOS = 4, ITEM = /^MLB\d{5,15}$/, MAX_SALVAS = 100, CAT = /^MLB\d{1,12}$/;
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
async function fotosDoAnuncio(pedir, id, categorias) {
  try {
    const x = await pedir('/items/' + id + '?attributes=id,status,category_id,catalog_listing,variations,attributes,seller_custom_field,pictures');
    if (x.id !== id || !Array.isArray(x.pictures)) throw new Error('o Mercado Livre não disse as fotos');
    const cat = String(x.category_id || ''), impede = [];
    /* o limite é da categoria; não ler o limite não impede: a Esteira só deixa de avisar dele */
    if (/^MLB\d+$/.test(cat) && !categorias.has(cat)) categorias.set(cat, Promise.resolve(pedir('/categories/' + cat)).then((c) => num(c && c.settings && c.settings.max_pictures_per_item), () => null));
    if (Array.isArray(x.variations) && x.variations.length) impede.push('tem variações');
    if (x.catalog_listing === true) impede.push('é anúncio de catálogo: as fotos são do catálogo do Mercado Livre');
    if (!['active', 'paused'].includes(x.status)) impede.push('não está ativo nem pausado no Mercado Livre');
    return { id, ok: true, sku: skuDe(x), situacao: x.status, fotos: x.pictures.map((f) => String((f && f.id) || '')), limite: (await categorias.get(cat)) || null, impede };
  } catch (e) { return { id, ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
}
/* quantas fotos o produto tem no Bling agora (as por link e as enviadas direto) */
async function fotosDoProduto(bling, id) {
  try {
    const B = bling(); if (!B) throw new Error('esta empresa não tem o acesso do Bling às imagens');
    const p = await B.buscarProdutoPorId(id), i = p && p.midia && p.midia.imagens; if (!i) throw new Error('o Bling não disse as fotos do produto');
    if (p.formato === 'V' || (Array.isArray(p.variacoes) && p.variacoes.length)) throw new Error('é um produto com variações: mande as fotos pela tela do Bling');
    if (!String(p.codigo || '').trim()) throw new Error('o produto está sem SKU no Bling');
    return { ok: true, sku: String(p.codigo).trim(), fotos: (i.externas || []).length + (i.internas || []).length };
  } catch (e) { return { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
}
async function varios(pedir, ids, um) { const l = []; for (let i = 0; i < ids.length; i += JUNTOS) l.push(...await Promise.all(ids.slice(i, i + JUNTOS).map((id) => um(pedir, id)))); return l; }

/* o que a pessoa já preencheu e salvou pra este produto → { guardado } | { guardado: null, guardado_erro } */
function guardadoDe(pasta, produto) {
  if (!pasta) return { guardado: null };
  try { const M = require('../ml-anuncio-memoria'), r = M.criar(pasta, M.PREENCHIDOS).ler(produto); return { guardado: r && r.dados && typeof r.dados === 'object' ? { quando: String(r.quando || ''), dados: r.dados } : null }; }
  catch (e) { return { guardado: null, guardado_erro: 'não consegui ler o que estava salvo' }; }
}
/* a categoria sugerida: a que a casa já usou em produto parecido (com o caminho lido no Mercado Livre) e, depois, as que o Mercado Livre sugere pelo nome */
async function sugestoes(pedir, pasta, nome, sku) {
  const S = require('../ml-anuncio-sugestao'), N = require('../ml-anuncio-novo'), avisos = [], saida = [];
  let casa = []; if (pasta) { const c = S.conhecidosDe(pasta); avisos.push(...c.avisos); casa = S.parecidos({ nome, sku }, c.lista); }
  for (const x of casa) {
    let c = null; try { c = await pedir('/categories/' + x.categoria); } catch (e) { c = null; }
    const caminho = ((c && c.path_from_root) || []).map((y) => String((y && y.name) || '').trim()).filter(Boolean); if (!c || c.id !== x.categoria || !caminho.length) { avisos.push('não consegui ler a categoria ' + x.categoria + ' no Mercado Livre'); continue; }
    saida.push({ id: x.categoria, caminho, origem: 'casa', forte: !!x.forte, de: x.de });
  }
  try { for (const x of await N.acharCategorias(pedir, nome)) if (!saida.some((y) => y.id === x.id)) saida.push({ id: x.id, caminho: x.caminho, origem: 'ml', forte: false }); }
  catch (e) { avisos.push('o Mercado Livre não sugeriu pelo nome (' + String((e && e.message) || e).slice(0, 100) + ')'); }
  return { sugestoes: saida.slice(0, 8), avisos };
}
/* a categoria que a casa escolheu pra cada produto: a que ficou salva na tela de anunciar; sem ela, a do anúncio mais novo criado por aqui (quem "começou do zero" apagou o
   que estava salvo, mas o anúncio que saiu segue naquela categoria). Lê só os arquivos da empresa; o nome vem do Mercado Livre (`pedir` pode faltar: aí vai só o código, e a
   grade mostra o código). O arquivo que não se lê vira aviso — não é "ninguém escolheu" */
async function categoriasSalvas(pedir, pasta, ids) {
  const salvas = {}, avisos = [], quero = new Set(ids), escolha = new Map(); if (!pasta) return { salvas, avisos };
  const M = require('../ml-anuncio-memoria'), t = (v) => String(v == null ? '' : v).trim();
  try { for (const r of M.criar(pasta).todos()) { const k = t(r && r.produto), c = t(r && r.categoria), q = t(r && r.quando); if (quero.has(k) && CAT.test(c) && (!escolha.has(k) || q > escolha.get(k).quando)) escolha.set(k, { cat: c, quando: q }); } }
  catch (e) { avisos.push('não li o que já foi anunciado por aqui'); }
  try { for (const r of M.criar(pasta, M.PREENCHIDOS).todos()) { const k = t(r && r.id), c = t(r && r.dados && r.dados.cat); if (quero.has(k) && CAT.test(c)) escolha.set(k, { cat: c, salva: true }); } }
  catch (e) { avisos.push('não li o que estava salvo na tela de anunciar'); }
  const nomes = new Map(), semNome = new Set();
  for (const [k, x] of escolha) {
    if (!nomes.has(x.cat)) { let c = null; if (pedir) try { c = await pedir('/categories/' + x.cat); } catch (e) { c = null; }
      const caminho = ((c && c.id === x.cat && c.path_from_root) || []).map((y) => t(y && y.name)).filter(Boolean); if (!caminho.length) semNome.add(x.cat); nomes.set(x.cat, caminho); }
    const caminho = nomes.get(x.cat); salvas[k] = { id: x.cat, nome: (caminho[caminho.length - 1] || '').slice(0, 80), caminho: caminho.join(' > ').slice(0, 300) };
  }
  if (semNome.size) avisos.push('não consegui ler no Mercado Livre o nome de ' + semNome.size + ' categoria(s)');
  return { salvas, avisos };
}
function criar(o) {
  for (const n of ['EMPRESA', 'PREFIXO', 'json', 'lerChaveAdmin', 'validarSessao', 'deps']) if (!o || !o[n]) throw new Error('rotas-ml-anuncios-preco: falta ' + n);
  const { EMPRESA, PREFIXO, json, lerChaveAdmin, validarSessao } = o, ROTA = PREFIXO + '/ml-anuncios-preco', FOTOS = PREFIXO + '/ml-anuncios-fotos', NOVO = PREFIXO + '/ml-anuncio-novo';
  return async function rota(req, res, p, method, urlObj) {
    if (p !== ROTA && p !== FOTOS && p !== NOVO) return false;
    const D = o.deps() || {}, k = lerChaveAdmin(req, urlObj), s = validarSessao(req.headers && req.headers.cookie), nao = (st, erro) => { json(res, st, { ok: false, empresa: EMPRESA, erro }); return true; };
    if (!((process.env.ADMIN_KEY && k === process.env.ADMIN_KEY) || (s && typeof D.ehAdmin === 'function' && D.ehAdmin(s)))) { json(res, 404, { error: 'not found' }); return true; }
    if (method !== 'GET') return nao(405, 'só GET');
    const doBling = o.bling || (() => require('../drive-imagens-da-empresa').blingDe(require('./config-empresa').configCheckout(EMPRESA).id));
    const doML = () => require('../ml-promocoes-margem').perguntador({ garantirTokenML: D.garantirTokenML, fetch: D.fetch || require('node-fetch'), dorme: D.dorme, pausaMs: D.pausaMs }).pedir;
    if (p === NOVO) {
      const q = (n) => String(urlObj.searchParams.get(n) || '').trim(), N = require('../ml-anuncio-novo'); if (['produto', 'categoria', 'buscar', 'sugerir', 'salvas', 'frete'].filter(q).length !== 1) return nao(400, 'mande o produto, a categoria, o texto da busca, o nome pra sugerir, os produtos das categorias salvas ou o peso pro custo do envio');
      if (q('produto') && !/^\d{1,20}$/.test(q('produto'))) return nao(400, 'o id do produto está errado');
      try {
        if (q('salvas')) {
          const ids = [...new Set(q('salvas').split(',').map((x) => x.trim()).filter(Boolean))]; if (!ids.length || ids.length > MAX_SALVAS || !ids.every((x) => /^\d{1,20}$/.test(x))) return nao(400, 'mande de 1 a ' + MAX_SALVAS + ' ids de produto');
          json(res, 200, Object.assign({ ok: true, empresa: EMPRESA }, await categoriasSalvas(typeof D.garantirTokenML === 'function' ? doML() : null, D.CACHE_DIR, ids))); return true;
        }
        if (q('produto')) {
          const B = doBling(); if (!B) return nao(200, 'esta empresa está sem o acesso do Bling aos produtos'); const produto = await N.fichaDoProduto(B, q('produto')), mais = guardadoDe(D.CACHE_DIR, q('produto'));
          json(res, 200, Object.assign({ ok: true, empresa: EMPRESA, produto }, mais)); return true;
        }
        if (typeof D.garantirTokenML !== 'function') return nao(200, 'esta empresa está sem o acesso ao Mercado Livre');
        if (q('sugerir')) { json(res, 200, Object.assign({ ok: true, empresa: EMPRESA }, await sugestoes(doML(), D.CACHE_DIR, q('sugerir').slice(0, 200), q('sku').slice(0, 80)))); return true; }
        if (q('frete')) {
          const precos = q('precos').split(',').map((v) => v.trim()).filter(Boolean); if (!/^\d{1,6}$/.test(q('frete')) || !precos.length || precos.length > N.MAX_PRECOS || !precos.every((v) => /^\d{1,6}(\.\d{1,2})?$/.test(v))) return nao(400, 'mande o peso em gramas e de 1 a ' + N.MAX_PRECOS + ' preços (42.9,44.9)');
          json(res, 200, { ok: true, empresa: EMPRESA, frete: await N.custoDoEnvio(doML(), { pesoG: Number(q('frete')), precos: precos.map(Number) }) }); return true;
        }
        json(res, 200, Object.assign({ ok: true, empresa: EMPRESA }, q('categoria') ? { categoria: await N.fichaDaCategoria(doML(), q('categoria')) } : { categorias: await N.acharCategorias(doML(), q('buscar')) }));
      } catch (e) { return nao(200, String((e && e.message) || e).slice(0, 160)); }
      return true;
    }
    const ids = [...new Set(String(urlObj.searchParams.get('ids') || '').split(',').map((x) => x.trim()).filter(Boolean))];
    if (!ids.length || ids.length > MAX_IDS || !ids.every((x) => ITEM.test(x))) return nao(400, 'mande de 1 a ' + MAX_IDS + ' anúncios (MLB…)');
    const produto = p === FOTOS ? String(urlObj.searchParams.get('produto') || '') : ''; if (produto && !/^\d{1,20}$/.test(produto)) return nao(400, 'o id do produto está errado');
    if (typeof D.garantirTokenML !== 'function') return nao(200, 'esta empresa está sem o acesso ao Mercado Livre');
    let l; try { const pedir = doML(); const cats = new Map(); l = await varios(pedir, ids, p === FOTOS ? (q, id) => fotosDoAnuncio(q, id, cats) : umAnuncio); }
    catch (e) { return nao(200, 'não consegui perguntar ao Mercado Livre'); }
    json(res, 200, Object.assign({ ok: true, empresa: EMPRESA, anuncios: l }, produto ? { produto: await fotosDoProduto(doBling, produto) } : null)); return true;
  };
}
module.exports = { criar, umAnuncio, fotosDoAnuncio, fotosDoProduto, skuDe, guardadoDe, sugestoes, categoriasSalvas, MAX_IDS, MAX_SALVAS };
