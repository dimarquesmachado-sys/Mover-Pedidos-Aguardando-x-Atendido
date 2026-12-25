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

/* conta barata (Shopee, TikTok, Magalu — sem rede). conta(preco) → { ok, mc, mc_pct, falta }
   Até SEM_FAIXA testa cada preço ,90, do custo pra cima: é onde a taxa muda por faixa (79, 80, 100, 199, 200) e um preço maior pode dar menos
   lucro. Dali pra cima a taxa é a mesma e o lucro % só cresce com o preço: acha dividindo ao meio. (Codex #1853: parava em 20× o custo e dizia que
   não havia preço quando havia; e testar um a um até R$ 99.999 travaria o servidor.) */
const SEM_FAIXA = 600, TETO = 99999;
function varrer(o) {
  const da = (n) => { const c = o.conta(n); return Object.assign({ serve: !!c.ok && c.mc_pct >= o.alvo }, c); };
  let n = finalNoventa(o.custo);
  for (; n <= SEM_FAIXA; n = (cent(n) + 100) / 100) { const c = da(n); if (!c.ok) return { ok: false, falta: c.falta }; if (c.serve) return pronto(n, c); }
  let lo = Math.floor(n), hi = TETO - 1; const em = (i) => (i * 100 + 90) / 100;   /* em reais inteiros: o preço é sempre i,90 */
  if (lo > hi) return naoDa(o.alvo);
  const fim = da(em(hi)); if (!fim.ok) return { ok: false, falta: fim.falta }; if (!fim.serve) return naoDa(o.alvo);
  while (lo < hi) { const m = Math.floor((lo + hi) / 2), c = da(em(m)); if (!c.ok) return { ok: false, falta: c.falta }; if (c.serve) hi = m; else lo = m + 1; }
  return pronto(em(lo), da(em(lo)));
}

/* conta que pergunta ao marketplace (Mercado Livre): cada resposta (a tarifa e o frete NAQUELE preço) diz qual seria o preço com aquelas taxas, e é
   esse o próximo a testar. Não deu o lucro: sobe. Deu, mas as taxas dali dizem que um menor também daria (passou de uma faixa): confere o menor.
   Só devolve preço que foi conferido. (Codex #1853: o lucro perto do limite era recusado sem procurar; agora só recusa o que passa do teto.)
   conta(preco) → Promise */
async function perguntar(o) {
  const chao = finalNoventa(o.custo); let n = chao, baixo = 0, melhor = null;   /* baixo: o maior preço que já se viu que não dá */
  for (let i = 0; i < PASSOS; i++) {
    const c = await o.conta(n);
    if (!c.ok) return melhor || { ok: false, falta: c.falta };
    if (c.mc_pct >= o.alvo) melhor = pronto(n, c); else baixo = n;
    /* sobra que cresce com o preço: 1 − comissão% − imposto% − alvo%; o que não cresce: custo, frete e a tarifa fixa. A tarifa e o imposto vêm
       arredondados em centavos e o lucro em centésimos de %: a folga é pra não recusar (nem pular) um preço só pelo arredondamento */
    const k = c.componentes, fixa = c.tarifa_fixa > 0 ? c.tarifa_fixa : 0, folga = 0.01 / n + 0.00005;
    const sobra = 1 - (k.tarifa - fixa) / n - k.imposto / n - o.alvo / 100, porReal = !melhor && sobra > 0 ? sobra : sobra + folga;
    if (!(porReal > 0)) return melhor || naoDa(o.alvo);
    n = Math.max(finalNoventa((k.custo + k.frete + fixa) / porReal), chao);
    if (melhor && baixo < melhor.preco_por - 1.5 && (n <= baixo || (c.mc_pct < o.alvo && n >= melhor.preco_por))) n = finalNoventa((baixo + melhor.preco_por) / 2 - 0.5);   /* a taxa muda entre os dois: divide ao meio */
    n = Math.max(n, (cent(baixo) + 100) / 100);
    if (melhor && n >= melhor.preco_por) return melhor;
    if (n > TETO) return naoDa(o.alvo);
  }
  return melhor || { ok: false, falta: ['não fechei o preço no Mercado Livre em ' + PASSOS + ' tentativas'] };
}

module.exports = { finalNoventa, precoDe, alvoOk, varrer, perguntar, ACRESCIMO_DO_DE, ALVO_MIN, ALVO_MAX };
