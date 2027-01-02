'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/ml-atacado-regra.js — O ATACADO SÓ ONDE COMPENSA (28/12/2026; comando C6 de docs/NORTE-INDICADORES-ML.md).

   O dono: "se eu tomar prejuízo nao quero nao. Ai cria uma forma de filtrar todos anúncios no prejuízo e tirar esse atacado em massa,,, ou melhor, deixar o atacado só onde compensa e acima de X margem. Pq o
   mlivre bota atacado pra 2 peças, ate mais seibla 5, 10. Ativar só no qual compensa, e exclui a opção de atacado em 5 pecas p exemplo se ela der prejuízo. Pois nao temos obrigatoriamente ativar 5 opções,
   uma ou duas ja basta."

   A REGRA: cada quantidade (faixa) fica se a margem do pedido é igual ou maior que a mínima do atacado em TODAS as entregas do anúncio (Coleta/Full e o pior caso do Flex), da quantidade dela até a da próxima.
   Tirou uma faixa, a de baixo passa a valer pra quantidades maiores: por isso a conta é refeita até nada mais cair.
   DE ONDE SAEM AS FAIXAS, nesta ordem:
     minimo  as que o Mercado Livre recomenda, no menor desconto que ele aceita (o ML recusa desconto menor que o recomendado; deixar uma quantidade de fora, ele aceita)
     fica    o ML não recomenda nada (ou nada do recomendado paga): as que já estão no anúncio e pagam a mínima
     tira    nenhuma paga: o anúncio fica sem atacado
   SÓ MEXE EM QUEM PRECISA: o atacado de hoje em que toda faixa paga fica como está. Quem está sem atacado ganha as recomendadas que pagam.
   MAS O QUE PAGA E ESTÁ BARATO DEMAIS VIRA TROCA (01/01/2027, `porque: 'barato'`): a luminária preta de R$ 167,90 saía a R$ 134,90 levando 2, e o recomendado era R$ 164,17: R$ 46 a menos em cada pedido, sem prejuízo
   e por isso sem proposta. Só quando alguma quantidade está pelo menos BARATO % do preço abaixo do recomendado, todas as recomendadas pagam a mínima, nenhuma fica mais barata que hoje, e o pedido rende mais em toda
   entrega. Pode ser de propósito: quem decide é ele, no clique.
   NÃO SEI ≠ NÃO PAGA: sem ninguém provado abaixo da mínima, não mexe; sem ter lido o que o ML recomenda, também não. Faixa nova só entra com a conta inteira.
   A mínima do atacado é um número separado da margem mínima do anúncio (a de 1 unidade), porque o pedido maior dilui o frete e vende mais: <CACHE>/agentes-preco/_atacado-minima.json = { pct, em, quem }.
   Sem o arquivo, 10%: é o ponto de partida mostrado a ele, muda na aba Margem. Arquivo ilegível = não se sabe, e nada é proposto.
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const ARQ = path.join('agentes-preco', '_atacado-minima.json'), PADRAO = 10, MAX_FAIXAS = 5, BARATO = 5, cent = (v) => Math.round(v * 100) / 100;

/** A mínima da empresa em % | null (o arquivo existe e não deu pra ler) */
function minima(CACHE_DIR) {
  const a = path.join(CACHE_DIR, ARQ); if (!fs.existsSync(a)) return PADRAO;
  try { const v = JSON.parse(fs.readFileSync(a, 'utf8')).pct; return typeof v === 'number' && v >= 0 && v <= 90 ? v : null; } catch (e) { return null; }
}
/** Grava a mínima (de 0 a 90) → ela. Lança se não serve. */
function gravarMinima(CACHE_DIR, o) {
  if (!(typeof o.pct === 'number' && o.pct >= 0 && o.pct <= 90)) throw new Error('escreva a porcentagem, de 0 a 90');
  const a = path.join(CACHE_DIR, ARQ); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a + '.tmp', JSON.stringify({ pct: o.pct, em: new Date(o.agora == null ? Date.now() : o.agora).toISOString(), quem: o.quem || null })); fs.renameSync(a + '.tmp', a); return o.pct;
}

/* o atacado de hoje está bem mais barato que o recomendado, e trocar rende mais em todo pedido? */
function baratoDemais({ atacado, recomendado, hoje, conta }) {
  if (!recomendado || !recomendado.length) return false;
  /* o que se paga hoje levando a quantidade de cada recomendada; abaixo da primeira faixa de hoje não há desconto pra comparar */
  const pares = recomendado.map((r) => ({ r, h: atacado.filter((f) => f.min <= r.min).pop() })).filter((p) => p.h); if (!pares.length || pares.some((p) => !(p.h.preco > 0) || p.r.preco < p.h.preco) || !pares.some((p) => p.r.preco - p.h.preco >= hoje * BARATO / 100)) return false;
  const de = (l, f) => l.map((k) => k.find((x) => x.min === f.min)), novas = conta(recomendado), velhas = conta(pares.map((p) => ({ min: p.r.min, preco: p.h.preco }))), v = (e) => (!e ? null : typeof e.sobra === 'number' ? e.sobra : e.pior ? e.pior.sobra : null);
  return novas.length > 0 && pares.every(({ r, h: era }) => { const n = de(novas, r), h = de(velhas, r); return n.every((x, i) => x && h[i] && (x.envio || x.flex) && ['envio', 'flex'].every((k) => (!x[k] && !h[i][k]) || (v(x[k]) != null && v(h[i][k]) != null && (v(x[k]) > v(h[i][k]) || (r.preco === era.preco && v(x[k]) === v(h[i][k])))))); });
}
/**
 * O que fazer com o atacado de UM anúncio.
 * o: { atacado: [{ min, preco }] | undefined (não lido), recomendado: [{ min, preco, pct }] | undefined (não lido; [] = o ML não recomenda nada), hoje: o preço de 1 unidade,
 *      conta(faixas) → uma lista por SKU do anúncio, cada uma com as faixas na mesma ordem e `passa`: 'sim' | 'nao' | 'nao_sei' (lib/ml-anuncios-margem › faixasDeAtacado) }
 * → null (não há o que mudar) | { modo: 'nao_sei', falta: 'recomendado' | 'preco' (a tarifa do preço que a porcentagem dá) } | { modo: 'minimo' | 'fica' | 'tira', faixas: [{ min, preco, pct }], fora: [as quantidades que ficam de fora], porque?: 'barato' (o de hoje paga, mas dá desconto muito maior que o recomendado) }
 */
function escolher(o) {
  const { atacado, recomendado, hoje } = o; if (!atacado || !(hoje > 0)) return null;
  const passa = (l) => { const c = o.conta(l); return l.map((f, i) => (c.length && c.every((k) => k[i].passa === 'sim') ? 'sim' : c.some((k) => k[i].passa === 'nao') ? 'nao' : 'nao_sei')); };
  if (atacado.length && !passa(atacado).includes('nao')) return baratoDemais(o) && passa(recomendado).every((p) => p === 'sim') ? { modo: 'minimo', porque: 'barato', faixas: recomendado, fora: [] } : null;
  if (!recomendado) return atacado.length ? { modo: 'nao_sei', falta: 'recomendado' } : null;
  const podar = (l) => { while (l.length) { const p = passa(l), n = l.filter((f, i) => p[i] === 'sim'); if (n.length === l.length) return l; l = n; } return l; }, fora = (de, fica) => de.filter((f) => !fica.some((g) => g.min === f.min)).map((f) => f.min);
  const novas = podar(recomendado); if (novas.length) return { modo: 'minimo', faixas: novas, fora: fora(recomendado, novas) };
  if (!atacado.length) return null;
  /* no cadastro de hoje o ML só aceita porcentagem, a partir de 2 unidades, e crescendo com a quantidade. Até R$ 100 a 2ª casa acerta o centavo; daí pra cima arredonda pro preço maior */
  const emPct = (f) => (hoje < 100 ? Math.round : Math.floor)((1 - f.preco / hoje) * 10000 + 1e-7) / 100, vira = (f) => { const pct = emPct(f); return { min: f.min, preco: cent(hoje * (1 - pct / 100)), pct }; };
  /* o preço que vai é o da porcentagem: acima de R$ 100 ele pode dar uns centavos a mais, e um centavo basta pra trocar de degrau no frete. A conta é refeita nele (Codex #2303) */
  let fica = podar(atacado.filter((f) => f.min >= 2 && f.preco > 0 && f.preco < hoje)).map(vira); if (fica.length && passa(fica).includes('nao_sei')) return { modo: 'nao_sei', falta: 'preco' }; fica = podar(fica);
  const serve = fica.length && fica.length <= MAX_FAIXAS && fica.every((f, i) => f.pct > 0 && (!i || f.pct > fica[i - 1].pct)); return serve ? { modo: 'fica', faixas: fica, fora: fora(atacado, fica) } : { modo: 'tira', faixas: [], fora: atacado.map((f) => f.min) };
}
/** O plano em texto, como a tela manda de volta: "minimo|2:2.54,5:8.75", "tira|" */
const codigo = (p) => (p && p.modo !== 'nao_sei' ? p.modo + '|' + p.faixas.map((f) => f.min + ':' + f.pct).join(',') : null);
const CODIGO = /^(?:tira\||(?:minimo|fica)\|\d{1,5}:\d{1,2}(?:\.\d{1,2})?(?:,\d{1,5}:\d{1,2}(?:\.\d{1,2})?){0,4})$/;
/** O contrário: → { modo, faixas: [{ min, pct }] } | null */
function lerCodigo(t) { if (!CODIGO.test(String(t || ''))) return null; const [modo, l] = t.split('|'); return { modo, faixas: l ? l.split(',').map((f) => ({ min: +f.split(':')[0], pct: +f.split(':')[1] })) : [] }; }

module.exports = { minima, gravarMinima, escolher, codigo, lerCodigo, CODIGO, PADRAO, BARATO, ARQ };
