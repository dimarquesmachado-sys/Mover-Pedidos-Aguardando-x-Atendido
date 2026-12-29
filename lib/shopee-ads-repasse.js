'use strict';
/* lib/shopee-ads-repasse.js — O ADS PAGO NO REPASSE DA SHOPEE, guardado por pedido (28/12/2026 — auditoria do Codex, ficha A108: "Ads pagos no repasse
   ficam limitados a uma semana").

   Em alguns pedidos a Shopee desconta do repasse uma recarga do saldo de Ads (`ads_escrow`, que a venda do dia lê do escrow). O resumo do período somava
   isso do arquivo da venda do dia — que só guarda 6 dias. Pedindo o mês, o começo dele saía zero com cara de conferido.
   Agora cada leitura da venda do dia anota aqui (`_shopee_ads_repasse.json`) o pedido que teve desconto e o que ainda espera a Shopee dizer. `desde` é o
   primeiro dia guardado sem buraco: período que começa antes sai como parcial, e o que termina antes sai SEM número (null), nunca zero.
   Dentro da janela da venda do dia, quem manda é ela: o pedido que saiu de lá (cancelado, corrigido) sai daqui. */
const path = require('path');
const ARQ = '_shopee_ads_repasse.json', DIA = /^\d{4}-\d{2}-\d{2}$/, GUARDA = 400;
/* a venda do dia: quantos dias ela relê do Bling a cada rodada, e quantos o arquivo dela pode ter */
const VOLTA = 3, JANELA = 7;
const mais = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), cent = (v) => Math.round(v * 100) / 100;

/* o guardado com a venda do dia por cima. hoje: o dia de agora (AAAA-MM-DD). leuTudo: esta rodada leu a lista do Bling até o fim — é o que diz que
   o dia está coberto, com venda ou sem (Codex, no PR #2420: a loja sem venda por uns dias perdia o que já sabia). Sem isso, junta e não afirma nada */
function juntar(guardado, vendasDia, hoje, leuTudo) {
  const g = guardado && typeof guardado === 'object' && guardado.pedidos && DIA.test(guardado.desde) ? guardado : null, leu = leuTudo === true;
  const vendas = Object.entries(vendasDia && typeof vendasDia === 'object' ? vendasDia : {}).filter(([, v]) => v && DIA.test(String(v.data || '').slice(0, 10)));
  const comeco = vendas.map(([, v]) => String(v.data).slice(0, 10)).filter((d) => d >= mais(hoje, -JANELA)).sort()[0] || (leu ? mais(hoje, -VOLTA) : null), pedidos = {}, guarda = mais(hoje, -GUARDA);
  if (!comeco) return g;   /* a venda do dia vazia não apaga nada, nem prova nada */
  /* o buraco: ninguém leu por mais dias do que a venda do dia relê */
  const seguido = g && (!leu || (DIA.test(g.lido_em) && mais(g.lido_em, VOLTA) >= hoje));
  for (const [sn, x] of Object.entries(g ? g.pedidos : {})) if (Array.isArray(x) && x[0] < comeco && x[0] >= guarda) pedidos[sn] = x;
  for (const [k, v] of vendas) {
    if (v.marketplace !== 'shopee' || v.cancelado_mkt) continue;
    const a = v.ads_escrow == null || v.ads_escrow === '' ? null : Number(v.ads_escrow), dito = a !== null && Number.isFinite(a);
    if (!dito || a > 0) pedidos[String(v.numero_loja || k)] = [String(v.data).slice(0, 10), dito ? cent(a) : null];
  }
  /* sem continuidade, só se sabe do que esta rodada releu: a venda velha que sobrou no arquivo não prova os dias em volta dela (Codex, no PR #2420) */
  const desde = seguido ? g.desde : mais(hoje, -VOLTA);
  return { desde: desde < guarda ? guarda : desde, lido_em: leu ? hoje : g ? g.lido_em : null, pedidos };   /* o que saiu da guarda não é mais "zero" */
}
const arqDe = (ctx) => path.join(ctx.CACHE_DIR, ARQ);
/* a venda do dia chama a cada rodada, antes de podar o arquivo dela. Só grava quando muda */
function anotar(ctx, vendasDia, hoje, leuTudo) {
  const antes = ctx.readJson(arqDe(ctx), null), depois = juntar(antes, vendasDia, hoje, leuTudo);
  if (!depois || JSON.stringify(antes) === JSON.stringify(depois)) return false;
  ctx.writeJson(arqDe(ctx), depois); return true;
}
/* → { valor (null = nenhum dia do período está guardado), pedidos, sem_leitura, desde, parcial } */
function resumo(ctx, de, ate, hoje) {
  const g = juntar(ctx.readJson(arqDe(ctx), null), ctx.readJson(path.join(ctx.CACHE_DIR, '_vendas_dia.json'), {}), hoje);
  if (!g || ate < g.desde) return { valor: null, pedidos: 0, sem_leitura: 0, desde: g ? g.desde : null, parcial: true };
  const dele = Object.values(g.pedidos).filter(([d]) => d >= de && d <= ate && d >= g.desde), com = dele.filter(([, v]) => v > 0);
  return { valor: cent(com.reduce((s, [, v]) => s + v, 0)), pedidos: com.length, sem_leitura: dele.length - com.length, desde: g.desde, parcial: de < g.desde };
}
module.exports = { anotar, resumo, juntar, ARQ };
