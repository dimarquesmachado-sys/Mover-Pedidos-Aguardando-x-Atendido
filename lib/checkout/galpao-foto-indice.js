'use strict';
/* ───────────────────────────────────────────────────────────────────────────────
   A FOTO DO PRODUTO, DO ÍNDICE DO CATÁLOGO (02/12/2026) — pro Mapeamento de Estoque.

   O dono, vendo os produtos contados sem foto: "cadê a foto do produto?… coloca as imagens nesses produtos" e, quando eu
   disse que buscar no Bling na hora gastaria a cota da conta: "a foto pode buscar uma vez e guarda, muitas têm link URL,
   dá pra salvar o link também".

   Já está buscada e guardada: o índice do catálogo de cada empresa (o arquivo que o checkout usa pra achar produto por
   EAN e por nome — lib/checkout/ciclo-empresa › indexarCatalogoCompleto, e cada busca que dá certo) guarda o LINK da
   foto de cada produto. Esta peça só LÊ esse arquivo: NENHUMA chamada ao Bling. Produto contado sem foto (lançado antes
   de a foto ir junto, ou por um caminho que não a trouxe) ganha a do índice.

   criar({ lerIndice, agora?, validadeMs? }) → { fotoDe(sku) → 'https://…' | null, eanDe(sku) → '789…' | null }
     · eanDe (31/12): o código de barras do produto, a chave do índice (o que voltou trocado numa devolução não está na nota: o EAN dele
       sai daqui). O produto com mais de um código (a caixa e a peça): não se sabe qual é → null
     · lerIndice() → o índice: { '<ean>': { sku, img, … }, 'sku:<SKU>': { sku, img, … } } (base-funcoes › lerIndiceEan)
     · o mapa SKU → foto é montado na 1ª pergunta e vale `validadeMs` (5 min): o índice muda pouco e é grande (a
       Girassol tem ~9 mil produtos) — não é relido a cada tela aberta
     · só link http(s) de até 500 letras (o mesmo limite do campo `img` da contagem — lib/galpao-estoque)
     · índice ilegível, vazio ou sem o produto → null (a tela mostra o quadro vazio, como hoje); nunca lança
   ─────────────────────────────────────────────────────────────────────────────── */
const { chaveSku } = require('../galpao-estoque');

const VALIDADE_MS = 5 * 60 * 1000, MAX_LINK = 500;

function linkBom(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  return s.length <= MAX_LINK && /^https?:\/\/\S+$/i.test(s) ? s : '';
}

function criar(opc) {
  const o = opc || {};
  if (typeof o.lerIndice !== 'function') throw new Error('galpao-foto-indice: falta lerIndice');
  const agora = o.agora || (() => Date.now());
  const validade = o.validadeMs > 0 ? o.validadeMs : VALIDADE_MS;
  let mapa = null, eans = null, lidoEm = 0;

  function montar() {
    const m = new Map(), e13 = new Map();
    let idx = null;
    try { idx = o.lerIndice(); } catch (e) { idx = null; }
    if (idx && typeof idx === 'object') {
      for (const k of Object.keys(idx)) {
        const it = idx[k];
        if (!it || typeof it !== 'object') continue;
        const sku = chaveSku(it.sku), img = linkBom(it.img);
        if (sku && img && !m.has(sku)) m.set(sku, img);
        if (sku && /^\d{8,14}$/.test(k)) e13.set(sku, e13.has(sku) && e13.get(sku) !== k ? null : k);
      }
    }
    eans = e13;
    return m;
  }

  function emDia() {
    const t = agora();
    if (!mapa || t - lidoEm >= validade || t < lidoEm) { mapa = montar(); lidoEm = t; }
  }
  function fotoDe(sku) {
    const k = chaveSku(sku);
    if (!k) return null;
    emDia();
    return mapa.get(k) || null;
  }
  function eanDe(sku) {
    const k = chaveSku(sku);
    if (!k) return null;
    emDia();
    return eans.get(k) || null;
  }

  return { fotoDe, eanDe };
}

module.exports = { criar, linkBom };
