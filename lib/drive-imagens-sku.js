'use strict';
/* lib/drive-imagens-sku.js — qual produto do Bling é o DA PASTA (amb-drive-imagens e good-drive-imagens).

   27/12/2026. A busca do Bling por código podia devolver produto que não é o da pasta; os dois módulos, sem achar o código
   igual, ficavam com o PRIMEIRO da lista — e as fotos da pasta iam por cima das fotos de outro produto. Agora só serve o
   produto com o MESMO código (maiúscula/minúscula e espaço nas pontas não contam, como antes). Sem ele, a resposta é
   "não encontrado", dizendo o código parecido que o Bling devolveu, pra quem nomeou a pasta ver o erro.
   O item que o Bling lista SEM código (acontece com variação) não é descartado nem aceito às cegas: o detalhe dele é lido
   e confere pelo código de lá. Falha ao ler o detalhe SOBE (não saber não é "não existe"). */

const limpo = (v) => String(v == null ? '' : v).trim().toUpperCase();

/**
 * @param {string} codigo                         o SKU (nome da pasta)
 * @param {object[]} produtos                     o que o Bling devolveu na busca por código
 * @param {(id: any) => Promise<object|null>} buscarPorId  o detalhe do produto no Bling DA EMPRESA
 * @returns {Promise<{encontrado: true, id: any, codigo: string, nome: string} | {encontrado: false, parecido?: string}>}
 */
async function escolherExato(codigo, produtos, buscarPorId) {
  const alvo = limpo(codigo);
  const lista = Array.isArray(produtos) ? produtos.filter(Boolean) : [];
  if (!alvo) return { encontrado: false };
  const achou = (p, cod) => ({ encontrado: true, id: p.id, codigo: cod, nome: p.nome });

  const exato = lista.find((p) => limpo(p.codigo) === alvo);
  if (exato) return achou(exato, exato.codigo);

  for (const p of lista.filter((x) => !limpo(x.codigo) && x.id)) {
    const det = await buscarPorId(p.id);
    if (det && limpo(det.codigo) === alvo) return achou({ id: p.id, nome: det.nome || p.nome }, det.codigo);
  }

  const parecido = lista.map((p) => String(p.codigo || '').trim()).find(Boolean);
  return parecido ? { encontrado: false, parecido } : { encontrado: false };
}

/** A frase pra tela quando não achou (curta: a coluna do envio corta em 60 letras). */
function fraseNaoAchou(r) {
  return 'SKU não existe igual no Bling' + (r && r.parecido ? ' (tem "' + r.parecido + '")' : '');
}

module.exports = { escolherExato, fraseNaoAchou };
