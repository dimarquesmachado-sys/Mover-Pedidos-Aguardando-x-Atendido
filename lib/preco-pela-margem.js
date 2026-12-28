'use strict';
/* lib/preco-pela-margem.js — DO LUCRO QUE SE QUER PRO PREÇO DE VENDA (25/12/2026; o card "3 · Preço pelo lucro" da grade da Esteira).

   O dono: "cria um card lá dentro pra lançar margem de lucro … eu coloco lucro mínimo 30% e ele já calcula e preenche os dois valores pros
   marketplaces dos produtos selecionados. O preço De: faz sempre uns 30% pra mais, porém sempre terminando com 90 centavos (49,90, 54,90) e
   sempre terminando 4 ou 9, tipo 74,90 ou 79,90. na dúvida pra chegar no valor, joga pra cima. e o preço por, vc arredonda sempre deixando
   também final ,90. mas o preço promo se for 51,90 ou 52,90, 53,90 pode deixar como tá".

   O lucro é a margem de contribuição sobre o PREÇO DE VENDA (o mesmo % que a grade mostra). O preço Por é o MENOR final ,90 que dá pelo menos o
   lucro pedido: a taxa muda por faixa de preço (R$ 79 no Mercado Livre e no Magalu; R$ 80, 100 e 200 na Shopee), então não basta uma fórmula —
   testa-se o preço na conta de verdade. Sem alguma parcela, não há preço. */
const ACRESCIMO_DO_DE = 0.30, ALVO_MIN = 1, ALVO_MAX = 99, PASSOS = 12;
const cent = (v) => Math.round(v * 100);

/* o menor preço final ,90 que não fica abaixo de v */
function finalNoventa(v) { const c = cent(v); return (Math.ceil((c - 90) / 100) * 100 + 90) / 100; }
/* o preço De: 30% acima do Por, pra cima até terminar em 4,90 ou 9,90 */
function precoDe(por) { let n = finalNoventa(cent(por) * (1 + ACRESCIMO_DO_DE) / 100); while (Math.floor(n) % 5 !== 4) n = (cent(n) + 100) / 100; return n; }
/* o lucro pedido: em % do preço de venda (`em` 'pct', o padrão) ou em R$ por unidade ('rs') — o dono, 25/12: "coloca tb opção de marcar quantos R$ de lucro, ao invés de só %" */
const ALVO_RS_MIN = 0.01, ALVO_RS_MAX = 9999;
function alvoOk(v, em) {
  const n = Number(v), rs = em === 'rs'; if (v == null || v === '' || !Number.isFinite(n) || (em != null && em !== 'pct' && !rs)) return null;
  return n >= (rs ? ALVO_RS_MIN : ALVO_MIN) && n <= (rs ? ALVO_RS_MAX : ALVO_MAX) ? (rs ? cent(n) / 100 : n) : null;
}
/* a conta c dá o lucro pedido? */
const serveNo = (o, c) => (o.em === 'rs' ? c.mc : c.mc_pct) >= o.alvo;

/* `sem50`: só no Magalu contando com os 50% de desconto no frete (lib/magalu-margem) — o lucro deste preço com o frete que a loja paga */
const pronto = (preco, c) => Object.assign({ ok: true, preco_por: preco, preco_de: precoDe(preco), mc: c.mc, mc_pct: c.mc_pct, aproximado: c.aproximado || null },
  c.sem50 ? { sem50: { mc: c.sem50.mc, mc_pct: c.sem50.mc_pct, sabido: c.sem50.sabido } } : {});
/* 25/12 (2.1.44) — o dono: "colocar margem de 95% buga não vai". Nenhum preço dá 95% do próprio preço quando comissão e imposto já levam um terço:
   a resposta diz o MÁXIMO que existe naquele canal (`maximo`, sem casas, pra baixo) */
const naoDa = (o, pct) => {
  if (o.em === 'rs') return { ok: false, falta: ['nenhum preço até R$ 99.999 dá esse lucro'] };
  const m = Number.isFinite(pct) && pct > 0 ? Math.floor(pct) : null;
  return Object.assign({ ok: false, falta: ['nenhum preço dá ' + String(o.alvo).replace('.', ',') + '%: a comissão e o imposto levam a maior parte' + (m != null ? ', e o máximo é ' + m + '%' : '')] }, m != null ? { maximo: m } : {}); };

/* conta barata (Shopee, TikTok, Magalu — sem rede). o: { alvo, em: 'pct' | 'rs', custo, conta }. conta(preco) → { ok, mc, mc_pct, falta }
   Até SEM_FAIXA testa cada preço ,90, do custo pra cima: é onde a taxa muda por faixa (79, 80, 100, 199, 200) e um preço maior pode dar menos
   lucro. Dali pra cima a taxa é a mesma e o lucro % só cresce com o preço: acha dividindo ao meio. (Codex #1853: parava em 20× o custo e dizia que
   não havia preço quando havia; e testar um a um até R$ 99.999 travaria o servidor.) */
const SEM_FAIXA = 600, TETO = 99999;
function varrer(o) {
  const da = (n) => { const c = o.conta(n); return Object.assign({ serve: !!c.ok && serveNo(o, c) }, c); };
  let n = finalNoventa(o.custo);
  for (; n <= SEM_FAIXA; n = (cent(n) + 100) / 100) { const c = da(n); if (!c.ok) return { ok: false, falta: c.falta }; if (c.serve) return pronto(n, c); }
  let lo = Math.floor(n), hi = TETO - 1; const em = (i) => (i * 100 + 90) / 100;   /* em reais inteiros: o preço é sempre i,90 */
  if (lo > hi) return naoDa(o);
  const fim = da(em(hi)); if (!fim.ok) return { ok: false, falta: fim.falta }; if (!fim.serve) return naoDa(o, fim.mc_pct);
  while (lo < hi) { const m = Math.floor((lo + hi) / 2), c = da(em(m)); if (!c.ok) return { ok: false, falta: c.falta }; if (c.serve) hi = m; else lo = m + 1; }
  return pronto(em(lo), da(em(lo)));
}

/* conta que pergunta ao marketplace (Mercado Livre). O frete é a nossa cópia da tabela oficial; da tarifa, o % é o mesmo em qualquer preço e a parte
   fixa muda por faixa. Cada resposta ensina, então dá pra PREVER a margem de cada preço ,90: varre a previsão e pergunta só o menor que serve. Acaba
   quando o menor que a previsão aponta é um preço que o ML JÁ confirmou — só devolve preço confirmado.
   (Codex #1853: o frete sobe por faixa — R$ 149,90 pode dar o lucro e R$ 150,90 não —, então não se conclui um preço pelo outro.)
   25/12 (2.1.44) — o dono: "o MLivre veio com lucro ACIMA de 30%. Sendo q eu pedi 30%. pq isso acontece?". A 1ª pergunta é no preço do custo
   (R$ 8,90), onde a tarifa do ML traz uma parte fixa (a conta fecha com R$ 4,45, metade do preço); essa parte fixa ia pra previsão de todos os preços, saía R$ 54,90, o ML confirmava
   que dava MAIS de 30% e parava ali. Agora o que serviu também ensina: a parte fixa de um preço é a menor entre as duas respostas vizinhas dele (de cada
   lado dos R$ 79; sem vizinha, zero), e se com isso um menor pode servir, ele é perguntado. Caiu de R$ 79 pra cima sem ter visto o fim da faixa de
   baixo: pergunta R$ 78,90 antes de concluir (a parte fixa do preço baixo pode não existir mais lá).
   o: { alvo, em, custo, conta(preco) → Promise, prever(preco, { pct, fixa }) → { ok, mc, mc_pct }, sabidas?: [[preco, resposta]] (o que já se perguntou) } */
const PISO = 79;
async function perguntar(o) {
  const vistas = new Map(); let pct = null, melhor = null;
  const aprender = (n, c) => {
    const fixa = c.tarifa_fixa > 0 ? c.tarifa_fixa : 0; vistas.set(n, { mc: c.mc, mc_pct: c.mc_pct, fixa });
    pct = c.tarifa_pct > 0 ? c.tarifa_pct : (c.componentes.tarifa - fixa) / n * 100;
    if (serveNo(o, c) && (!melhor || n < melhor.preco_por)) melhor = pronto(n, c);
  };
  const fixaEm = (p) => {
    let abaixo = null, acima = null;
    for (const [n, v] of vistas) { if ((n < PISO) !== (p < PISO)) continue; if (n < p && (!abaixo || n > abaixo.n)) abaixo = { n, fixa: v.fixa }; if (n > p && (!acima || n < acima.n)) acima = { n, fixa: v.fixa }; }
    const f = [abaixo, acima].filter(Boolean).map((x) => x.fixa); return f.length ? Math.min(...f) : 0;
  };
  const menor = () => varrer({ alvo: o.alvo, em: o.em, custo: o.custo, conta: (p) => (vistas.has(p) ? { ok: true, mc: vistas.get(p).mc, mc_pct: vistas.get(p).mc_pct } : o.prever(p, { pct, fixa: fixaEm(p) })) });
  const FIM = PISO - 0.1;
  const faltaOFimDaFaixa = () => { if (melhor.preco_por < PISO || o.custo > FIM || vistas.has(FIM)) return false; const r = o.prever(FIM, { pct, fixa: 0 }); return !!r.ok && serveNo(o, r); };
  for (const [n, c] of o.sabidas || []) aprender(n, c);
  for (let i = 0; i <= PASSOS; i++) {
    let n = finalNoventa(o.custo);
    if (vistas.size) { const r = menor(); if (!r.ok) return melhor || r; n = r.preco_por; if (vistas.has(n)) { if (!faltaOFimDaFaixa()) return melhor; n = FIM; } }
    if (i === PASSOS) break;
    const c = await o.conta(n);
    if (!c.ok) return { ok: false, falta: c.falta };
    aprender(n, c);
  }
  return melhor || { ok: false, falta: ['não fechei o preço no Mercado Livre em ' + PASSOS + ' tentativas'] };
}

module.exports = { finalNoventa, precoDe, alvoOk, varrer, perguntar, ACRESCIMO_DO_DE, ALVO_MIN, ALVO_MAX, ALVO_RS_MAX };
