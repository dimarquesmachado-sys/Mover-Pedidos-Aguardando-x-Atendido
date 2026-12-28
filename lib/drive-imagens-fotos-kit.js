'use strict';
/* lib/drive-imagens-fotos-kit.js — o que os títulos no Bling dizem, pro botão "Copiar de outro SKU" da tela Criar fotos (as três empresas): quantos itens vêm no produto de
   onde as fotos são copiadas e no kit novo ("Kit 5 Ganchos …" → 5, ganchos). O resto é na tela: ela traz as fotos, marca as que mudam, escreve o pedido de cada uma e
   manda pras janelas do GPT e do Gemini.
   28/12/2026, o dono: "eu seleciono de qual origem quero q venha as fotos … ele puxa (do K5G), mas me deixando depois exportar como K15G". A 1ª versão lia as fotos com o
   Claude e refazia com o Gemini, pagos por uso: "quero gastar nao, isso do gemini, não rola não". Aqui não se chama IA nenhuma. */
const { itensDoPai, palavraContada } = require('./drive-imagens-kit');
const skuServe = (s) => !!s && s.length <= 80;

/** @param {{ bling: any, rotulo: string }} o */
function criar({ bling, rotulo }) {
  /* sem o título (o Bling não respondeu, o kit ainda não está lá) a tela pergunta: não é "vem com 1" */
  async function doTitulo(sku) {
    let p = null; try { p = await bling.buscarProdutoPorCodigo(sku); } catch (e) { console.error('[' + rotulo + ' FOTOS-KIT] ' + e.message); }
    if (!p || !p.nome) return { itens: null, item: null };
    const itens = itensDoPai(p.nome), item = palavraContada(p.nome, itens); return { itens, item: item ? item.toLowerCase() : null };
  }
  async function rota({ metodo, sub, query, json, res }) {
    if (metodo !== 'GET' || sub !== 'fotoskit') return false;
    const [de, para] = ['de', 'para'].map((k) => String(query.get(k) || '').trim());
    if (!skuServe(de) || !skuServe(para)) { json(res, 400, { erro: 'escreva os dois SKUs' }); return true; }
    const a = await doTitulo(de), b = await doTitulo(para);
    json(res, 200, { itens: a.itens, item: a.item || b.item, total: b.itens }); return true;
  }
  return { rota };
}
module.exports = { criar };
