'use strict';
/* lib/preco-pela-margem.js — DO LUCRO QUE SE QUER PRO PREÇO DE VENDA (25/12/2026; o card "3 · Preço pelo lucro" da grade da Esteira).

   O dono: "cria um card lá dentro pra lançar margem de lucro … eu coloco lucro mínimo 30% e ele já calcula e preenche os dois valores pros
   marketplaces dos produtos selecionados. O preço De: faz sempre uns 30% pra mais, porém sempre terminando com 90 centavos (49,90, 54,90) e
   sempre terminando 4 ou 9, tipo 74,90 ou 79,90. na dúvida pra chegar no valor, joga pra cima. e o preço por, vc arredonda sempre deixando
   também final ,90. mas o preço promo se for 51,90 ou 52,90, 53,90 pode deixar como tá".

   O lucro é a margem de contribuição sobre o PREÇO DE VENDA (o mesmo % que a grade mostra). O preço Por é o MENOR final ,90 que dá pelo menos o
   lucro pedido: a taxa muda por faixa de preço (R$ 79 no Mercado Livre e no Magalu; R$ 80, 100 e 200 na Shopee), então não basta uma fórmula —
   testa-se o preço na conta de verdade. Sem alguma parcela, não há preço. */
const ACRESCIMO_DO_DE = 0.30, ALVO_MIN = 1, ALVO_MAX = 90, PASSOS = 12;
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

/* conta que pergunta ao marketplace (Mercado Livre). O frete é a nossa cópia da tabela oficial; da tarifa, o % é o mesmo em qualquer preço e a parte
   fixa é a de cada lado dos R$ 79. Então uma resposta já deixa PREVER a margem de cada preço ,90: varre a previsão, pergunta só o menor que
   serve, e se a resposta desmentir (a parte fixa era outra), aprende e varre de novo. Só devolve preço que o ML confirmou.
   (Codex #1853: o frete sobe por faixa — R$ 149,90 pode dar o lucro e R$ 150,90 não —, então não se conclui um preço pelo outro.)
   o: { alvo, custo, conta(preco) → Promise, prever(preco, { pct, fixa }) → { ok, mc_pct } } */
const PISO = 79;
async function perguntar(o) {
  const naoServe = new Set(), fixas = [0, 0]; let n = finalNoventa(o.custo);
  for (let i = 0; i < PASSOS; i++) {
    const c = await o.conta(n);
    if (!c.ok) return { ok: false, falta: c.falta };
    if (c.mc_pct >= o.alvo) return pronto(n, c);
    naoServe.add(n);
    const fixa = c.tarifa_fixa > 0 ? c.tarifa_fixa : 0; fixas[n < PISO ? 0 : 1] = fixa;
    const pct = c.tarifa_pct > 0 ? c.tarifa_pct : (c.componentes.tarifa - fixa) / n * 100;
    const r = varrer({ alvo: o.alvo, custo: o.custo, conta: (p) => (naoServe.has(p) ? { ok: true, mc_pct: -Infinity } : o.prever(p, { pct, fixa: fixas[p < PISO ? 0 : 1] })) });
    if (!r.ok) return r;
    n = r.preco_por;
  }
  return { ok: false, falta: ['não fechei o preço no Mercado Livre em ' + PASSOS + ' tentativas'] };
}

module.exports = { finalNoventa, precoDe, alvoOk, varrer, perguntar, ACRESCIMO_DO_DE, ALVO_MIN, ALVO_MAX };
