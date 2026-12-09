'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/checkout/medida-produto.js — A MEDIDA DO PRODUTO, DO BLING (09/12/2026 — o 2º passo das ONDAS, docs/NORTE-WMS.md)

   O dono: "não existe produto sem medida no Bling"; "tem q considerar medidas pro carrinho sim, senão não cabe, e definir o
   melhor lugar pros pedidos produtos, baseado nisso". A onda (o 3º passo) põe cada pedido num lugar do 🛒 carrinho em que ele
   cabe — e pra isso precisa da medida de cada produto do pedido.

   DE ONDE VEM: do detalhe do produto (GET /produtos/{id} → `dimensoes`), que o ciclo do checkout JÁ lê pra cada item de pedido
   novo (o EAN, a foto, a localização, os componentes do kit — lib/checkout/ciclo-empresa › cachearPedido). A medida vai junto,
   no pedido guardado (`dim` no item e em cada componente do kit): nenhuma chamada a mais ao Bling.

   O QUE SE GUARDA: o que o Bling mandou, sem converter — { l, a, p, u } (largura, altura, profundidade e a unidadeMedida como
   veio). A conversão fica com quem usa (a onda): a unidade 1 é centímetro (a que a casa já usa — lib/checkout/magalu-frete);
   outra unidade ainda não foi vista num produto de verdade. Guardar o que veio deixa a leitura de outra unidade ser decidida
   quando ela aparecer, sem reler o Bling.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim().replace(',', '.')) : NaN);

/* o detalhe do produto do Bling → { l, a, p, u } | null (sem medida: faltou uma das três, ou zero, ou não é número) */
function dimDoBling(prod) {
  const d = prod && prod.dimensoes;
  if (!d || typeof d !== 'object') return null;
  const l = num(d.largura), a = num(d.altura), p = num(d.profundidade);
  if (!(l > 0 && a > 0 && p > 0)) return null;
  const u = num(d.unidadeMedida);
  return { l, a, p, u: Number.isFinite(u) ? u : null };
}

module.exports = { dimDoBling };
