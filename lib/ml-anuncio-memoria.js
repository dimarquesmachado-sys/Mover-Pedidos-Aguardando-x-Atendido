'use strict';
/* lib/ml-anuncio-memoria.js — O QUE FOI PEDIDO EM CADA RASCUNHO DE ANÚNCIO DO MERCADO LIVRE (29/12/2026, todas as empresas).
   O caso: o 1º anúncio de verdade criado sem planilha (o K10G, na AMBTotal). O Bling criou o rascunho, mas a leitura dele (GET /anuncios/{id}) NÃO devolve o tipo (Clássico ou
   Premium), o frete grátis nem a categoria — a documentação dele confirma: a resposta não tem esses campos. A tela dizia "confira lá antes de publicar", e o dono: "complica se eu
   tenho que ficar conferindo esse rascunho, que eu não sei nem aonde tem que conferir".
   Quem confere é o sistema, no Mercado Livre, logo depois de publicar (lib/ml-anuncio-bling › noML). Pra isso ele precisa LEMBRAR o que pediu: na hora de publicar a Toolbox só
   manda o id do rascunho. Um arquivo por empresa, na pasta de dados dela: o id do anúncio no Bling → o que foi pedido (tipo, frete grátis, categoria, preço).
   "Não sei" não é "não tem": arquivo que não existe é memória vazia; arquivo que existe e não se lê (disco, conteúdo quebrado) faz a leitura e a gravação FALHAREM — nunca é
   trocado por um vazio. Quem chama trata a falha como "não lembro" e diz isso, em vez de dar o anúncio por conferido.
     criar(pasta) → { salvar(registro com id), ler(id) → registro | null, tirar(id) } */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const ARQUIVO = 'ml-anuncio-pedidos.json', MAX = 3000, ID = /^\d{1,20}$/;

function criar(pasta) {
  if (!pasta || typeof pasta !== 'string') throw new Error('ml-anuncio-memoria: falta a pasta de dados da empresa');
  const arq = path.join(pasta, ARQUIVO);
  function tudo() {
    let t; try { t = fs.readFileSync(arq, 'utf8'); } catch (e) { if (e && e.code === 'ENOENT') return {}; throw e; }
    let d; try { d = JSON.parse(t); } catch (e) { throw new Error('ml-anuncio-memoria: o arquivo ' + ARQUIVO + ' não se lê'); }
    if (!d || typeof d !== 'object' || !d.itens || typeof d.itens !== 'object' || Array.isArray(d.itens)) throw new Error('ml-anuncio-memoria: o arquivo ' + ARQUIVO + ' está fora do formato');
    return d.itens;
  }
  const grava = (itens) => gravarAtomico(arq, JSON.stringify({ v: 1, itens }));
  const chave = (id) => { const k = String(id == null ? '' : id).trim(); if (!ID.test(k)) throw new Error('ml-anuncio-memoria: id de anúncio inválido'); return k; };
  return {
    salvar(reg) {
      const k = chave(reg && reg.id), itens = tudo(); itens[k] = Object.assign({}, reg, { id: k });
      /* o teto: saem os mais antigos (o rascunho de meses atrás já foi publicado ou apagado) */
      const ids = Object.keys(itens); if (ids.length > MAX) ids.sort((a, b) => String(itens[a].quando || '').localeCompare(String(itens[b].quando || ''))).slice(0, ids.length - MAX).forEach((x) => { if (x !== k) delete itens[x]; });
      grava(itens); return itens[k];
    },
    ler(id) { const k = chave(id), itens = tudo(); return Object.prototype.hasOwnProperty.call(itens, k) ? itens[k] : null; },
    tirar(id) { const k = chave(id), itens = tudo(); if (!Object.prototype.hasOwnProperty.call(itens, k)) return false; delete itens[k]; grava(itens); return true; },
  };
}
module.exports = { criar, ARQUIVO, MAX };
