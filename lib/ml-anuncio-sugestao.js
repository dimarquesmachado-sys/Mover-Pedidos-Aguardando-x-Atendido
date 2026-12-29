'use strict';
/* lib/ml-anuncio-sugestao.js — A CATEGORIA SUGERIDA PRO ANÚNCIO NOVO, PELO QUE A CASA JÁ USOU EM PRODUTO PARECIDO (29/12/2026, todas as empresas). Só lê.
   O dono: "a gente vai cadastrar aqui, por exemplo, kit 10 ganchos. Depois a gente vai cadastrar um kit 15 ganchos, 15, 20 ganchos. Será que tem como aprender? Deixar um pouco mais
   inteligente, já vim sugerida a categoria que a gente seleciona … se amanhã a gente for fazer um carrinho de mecânico que tem 10 modelos diferentes, mas que servem todos na mesma
   categoria. Então acho que pelo nome, pelo modelo, sabendo ler o título, acho que já fica mais fácil de sugerir e pra gente já escolher também a categoria."
   De onde se aprende (arquivos da própria empresa; nada vai ao Bling nem ao Mercado Livre): o que já foi anunciado por aqui e a categoria que a pessoa escolheu e salvou na tela, mesmo
   antes de criar o rascunho (lib/ml-anuncio-memoria: os pedidos e os preenchidos) e, onde existe, a foto diária dos anúncios ativos (lib/ml-anuncios-leitura). Parecido é: a mesma família de SKU (K10G e K15G: só o número muda) com alguma palavra do nome em comum, ou o nome com as mesmas palavras
   (os números não contam: "Kit 10 Ganchos" e "Kit 15 Ganchos" são o mesmo produto em outra quantidade).
   É SUGESTÃO, com o porquê ("igual ao K10G"): quem escolhe é a pessoa. `forte` = dá pra já vir escolhida (o mesmo produto, a mesma família, ou o nome quase todo igual); a fraca só
   aparece na lista. Duas palavras soltas em comum ("carrinho", "mecânico") não bastam pra escolher sozinha a categoria dos ganchos num carrinho.
     parecidos({ nome, sku }, conhecidos: [{ sku, nome, categoria }]) → [{ categoria, forte, de: { sku, nome } }]   até 3, a melhor primeiro
     conhecidosDe(pasta) → { lista, avisos }   o que a casa já anunciou; a fonte que não se lê vira aviso, nunca "não tem" */
const CAT = /^MLB\d{1,12}$/, MAX = 3;
const txt = (v) => String(v == null ? '' : v).trim();
/* as palavras que todo anúncio tem e não dizem o que o produto é */
const VAZIAS = new Set('com sem para por pra pro dos das uns uma und unid unidade unidades pcs pecas peca kit jogo conj conjunto novo nova original'.split(' '));
/* as palavras do nome que dizem o que o produto é: sem acento, sem as que têm número (a quantidade, a medida, o próprio SKU) e sem as vazias */
function palavras(nome) { return new Set(txt(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((p) => p.length >= 3 && !/\d/.test(p) && !VAZIAS.has(p))); }
/* K10G → K#G; 10-AE-8f-225mm-PAI → #-AE-#F-#MM-PAI. Só serve de família o SKU que tem letra e número: "12345" e "LIXA" não dizem família nenhuma */
function familia(sku) { const s = txt(sku).toUpperCase(); return /\d/.test(s) && /[A-Z]/.test(s) ? s.replace(/\d+/g, '#') : ''; }

function parecidos(alvo, conhecidos) {
  const A = palavras(alvo && alvo.nome), fam = familia(alvo && alvo.sku), sku = txt(alvo && alvo.sku).toUpperCase(), por = new Map();
  for (const k of Array.isArray(conhecidos) ? conhecidos : []) {
    const cat = txt(k && k.categoria); if (!CAT.test(cat)) continue;
    const K = palavras(k.nome), comuns = [...A].filter((p) => K.has(p)).length, menor = Math.min(A.size, K.size), uniao = A.size + K.size - comuns, ks = txt(k.sku).toUpperCase();
    const mesmo = !!sku && ks === sku, daFamilia = !!fam && familia(k.sku) === fam && comuns >= 1, peloNome = comuns >= 2 && comuns / menor >= 0.6;
    if (!mesmo && !daFamilia && !peloNome) continue;
    const pontos = (mesmo ? 5 : 0) + (daFamilia ? 2 : 0) + (uniao ? comuns / uniao : 0), forte = mesmo || (daFamilia && comuns / menor >= 0.5) || (comuns >= 3 && comuns / uniao >= 0.7);
    const ja = por.get(cat); if (!ja || pontos > ja.pontos) por.set(cat, { categoria: cat, pontos, forte, de: { sku: txt(k.sku).slice(0, 60), nome: txt(k.nome).slice(0, 120) } });
  }
  return [...por.values()].sort((a, b) => b.pontos - a.pontos).slice(0, MAX).map((x) => ({ categoria: x.categoria, forte: x.forte, de: x.de }));
}

/* o que a casa já usou: o que saiu por aqui (a memória dos pedidos), o que ficou salvo na tela de anunciar e os anúncios ativos da foto do dia, onde ela existe */
function conhecidosDe(pasta) {
  const lista = [], avisos = [];
  try { for (const r of require('./ml-anuncio-memoria').criar(pasta).todos()) if (r && CAT.test(txt(r.categoria))) lista.push({ sku: txt(r.sku), nome: txt(r.nome) || txt(r.titulo), categoria: txt(r.categoria) }); }
  catch (e) { avisos.push('não li o que já foi anunciado por aqui'); }
  try { const M = require('./ml-anuncio-memoria'); for (const r of M.criar(pasta, M.PREENCHIDOS).todos()) if (r && r.dados && CAT.test(txt(r.dados.cat)) && txt(r.nome)) lista.push({ sku: txt(r.sku), nome: txt(r.nome), categoria: txt(r.dados.cat) }); }
  catch (e) { avisos.push('não li o que estava salvo na tela de anunciar'); }
  try { const f = require('./ml-anuncios-leitura').estado(pasta).foto; for (const a of (f && Array.isArray(f.anuncios) ? f.anuncios : [])) if (a && CAT.test(txt(a.categoria)) && txt(a.titulo)) lista.push({ sku: txt((Array.isArray(a.skus) ? a.skus : [])[0]), nome: txt(a.titulo), categoria: txt(a.categoria) }); }
  catch (e) { avisos.push('não li os anúncios ativos'); }
  return { lista, avisos };
}
module.exports = { parecidos, conhecidosDe, palavras, familia };
