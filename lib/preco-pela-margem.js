'use strict';
/* lib/preco-pela-margem.js — DO LUCRO QUE SE QUER PRO PREÇO DE VENDA (25/12/2026; o card "3 · Preço pelo lucro" da grade da Esteira).

   O dono: "cria um card lá dentro pra lançar margem de lucro … eu coloco lucro mínimo 30% e ele já calcula e preenche os dois valores pros
   marketplaces dos produtos selecionados. O preço De: faz sempre uns 30% pra mais, porém sempre terminando com 90 centavos (49,90, 54,90) e
   sempre terminando 4 ou 9, tipo 74,90 ou 79,90. na dúvida pra chegar no valor, joga pra cima. e o preço por, vc arredonda sempre deixando
   também final ,90. mas o preço promo se for 51,90 ou 52,90, 53,90 pode deixar como tá".

   O lucro é a margem de contribuição sobre o PREÇO DE VENDA (o mesmo % que a grade mostra). O preço Por é o MENOR final ,90 que dá pelo menos o
   lucro pedido: a taxa muda por faixa de preço (R$ 79 no Mercado Livre e no Magalu; R$ 80, 100 e 200 na Shopee), então não basta uma fórmula —
   testa-se o preço na conta de verdade. Sem alguma parcela, não há preço. */
const ACRESCIMO_DO_DE = 0.30, ALVO_MIN = 1, ALVO_MAX = 90, PASSOS = 8;
const cent = (v) => Math.round(v * 100);

/* o menor preço final ,90 que não fica abaixo de v */
function finalNoventa(v) { const c = cent(v); return (Math.ceil((c - 90) / 100) * 100 + 90) / 100; }
/* o preço De: 30% acima do Por, pra cima até terminar em 4,90 ou 9,90 */
function precoDe(por) { let n = finalNoventa(cent(por) * (1 + ACRESCIMO_DO_DE) / 100); while (Math.floor(n) % 5 !== 4) n = (cent(n) + 100) / 100; return n; }
function alvoOk(v) { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) && n >= ALVO_MIN && n <= ALVO_MAX ? n : null; }

const pronto = (preco, c) => ({ ok: true, preco_por: preco, preco_de: precoDe(preco), mc: c.mc, mc_pct: c.mc_pct, aproximado: c.aproximado || null });
const naoDa = (alvo) => ({ ok: false, falta: ['não achei preço que dê ' + String(alvo).replace('.', ',') + '%: a comissão e o imposto levam a maior parte'] });

/* conta barata (Shopee, TikTok, Magalu — sem rede): testa cada preço ,90, do custo pra cima. conta(preco) → { ok, mc, mc_pct, falta } */
function varrer(o) {
  const teto = Math.min(99999, o.custo * 20 + 500);
  for (let n = finalNoventa(o.custo); n <= teto; n = (cent(n) + 100) / 100) {
    const c = o.conta(n);
    if (!c.ok) return { ok: false, falta: c.falta };
    if (c.mc_pct >= o.alvo) return pronto(n, c);
  }
  return naoDa(o.alvo);
}

/* conta que pergunta ao marketplace (Mercado Livre): vai do custo pra cima, e cada resposta (a tarifa e o frete NAQUELE preço) diz o próximo a
   testar. Só devolve preço que foi conferido. conta(preco) → Promise */
async function perguntar(o) {
  let n = finalNoventa(o.custo), antes = 0;
  for (let i = 0; i < PASSOS; i++) {
    const c = await o.conta(n);
    if (!c.ok) return { ok: false, falta: c.falta };
    if (c.mc_pct >= o.alvo) return pronto(n, c);
    antes = n;
    /* sobra que cresce com o preço: 1 − comissão% − imposto% − alvo%; o que não cresce: custo, frete e a tarifa fixa */
    const k = c.componentes, fixa = c.tarifa_fixa > 0 ? c.tarifa_fixa : 0, porReal = 1 - (k.tarifa - fixa) / n - k.imposto / n - o.alvo / 100;
    if (!(porReal > 0.005)) return naoDa(o.alvo);
    n = Math.max(finalNoventa((k.custo + k.frete + fixa) / porReal), (cent(antes) + 100) / 100);
    if (n > 99999) return naoDa(o.alvo);
  }
  return { ok: false, falta: ['não fechei o preço no Mercado Livre em ' + PASSOS + ' tentativas'] };
}

module.exports = { finalNoventa, precoDe, alvoOk, varrer, perguntar, ACRESCIMO_DO_DE, ALVO_MIN, ALVO_MAX };
