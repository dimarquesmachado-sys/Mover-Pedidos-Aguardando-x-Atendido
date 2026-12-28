'use strict';
/* lib/drive-imagens-lotes.js — os laços das rotas de imagens Drive → Bling, numa peça só (as três empresas, por
   lib/drive-imagens-empresa).

   18/12/2026 (auditoria do Codex, A338). Os dois módulos repetiam, linha por linha, a consulta ao Bling em lotes de cinco
   com o erro anotado por SKU e o processamento item a item: mudar o tamanho do lote ou o tratamento de falha era manutenção
   dupla (e o risco de uma empresa ficar pra trás). Aqui fica o laço; o CLIENTE da empresa (o Bling dela, o serviço de
   imagens dela) entra por parâmetro. O que cada rota devolve é exatamente o de antes:
     · consultarEmLotes — lotes de `tamanho` (5) em paralelo, um após o outro; falha de um SKU vira { erro } dele e não
       derruba o lote;
     · porItem — um por vez, na ordem; a chave e o "segura o erro do item ou deixa subir" são os de cada rota. */

/**
 * @param {string[]} skus
 * @param {(sku: string) => Promise<any>} buscar   a busca do Bling DA EMPRESA
 * @param {number} [tamanho]
 * @returns {Promise<Object<string, any>>}
 */
async function consultarEmLotes(skus, buscar, tamanho) {
  const n = tamanho > 0 ? tamanho : 5;
  const resultados = {};
  for (let i = 0; i < skus.length; i += n) {
    const lote = skus.slice(i, i + n);
    await Promise.all(lote.map(async (sku) => {
      try { resultados[sku] = await buscar(sku); }
      catch (e) { resultados[sku] = { erro: e.message }; }
    }));
  }
  return resultados;
}

/**
 * @param {object[]} items
 * @param {(item: object) => Promise<any>} fazer   o serviço de imagens DA EMPRESA
 * @param {{ chave?: (item: object) => string, segurarErro?: boolean }} [o]
 * @returns {Promise<Object<string, any>>}
 */
async function porItem(items, fazer, o) {
  const chave = (o && o.chave) || ((it) => it.sku);
  const resultados = {};
  for (const item of items) {
    if (o && o.segurarErro) {
      try { resultados[chave(item)] = await fazer(item); }
      catch (e) { resultados[chave(item)] = { erro: e.message }; }
    } else {
      resultados[chave(item)] = await fazer(item);
    }
  }
  return resultados;
}

module.exports = { consultarEmLotes, porItem };
