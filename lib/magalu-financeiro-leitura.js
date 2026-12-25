'use strict';
/* ──────────────────────────────────────────────────────────────────────────────────────────────────
   A LEITURA DO FINANCEIRO DO MAGALU — o que cada transação da API é (24/12/2026)

   A API `/seller/v1/financial-analysis/orders` devolve, por pedido, uma lista de transações
   (`category` / `subcategory` / `type` / `value` ÷ `normalizer`). O sistema lia `SHIPPING_COST` como o
   frete que a loja paga — e NÃO é. Conferido em 24/12/2026 contra o Relatório de vendas do portal, com a
   resposta crua de dois pedidos da Girassol que o dono abriu na rota `/magalu/financeiro`:

     · `SHIPPING_COST / FREIGHT` — "Custo total do frete" (R$ 239,90; R$ 16,90): é o frete do COMPRADOR.
       NÃO sai do repasse: o líquido do portal (R$ 1.458,32; R$ 50,13) fecha SEM ele.
     · `SHIPPING_SHARE / FREIGHT` — "Coparticipação de frete compartilhado por item" (R$ 145,90; R$ 2,72):
       ESTA é a coparticipação, igual à do relatório ao centavo. O código antigo nem olhava pra ela.
     · `FEES / PLATFORM` — a tarifa fixa por item (R$ 11,00 nas 2 unidades; R$ 5,00).
     · `COMMISSION / *` + `FEES / PAYMENT_PROCESSING` — os serviços (14,80% do contrato da Girassol).

   O dono, 24/12/2026: "O ano todo, mesmo te dando acesso, API, e o dashboard tudo errado. … Faça o
   conserto absoluto, total. Tem q replicar na GOOD e na AMB tb" — esta peça não conhece empresa: as três
   leem o financeiro por ela (a rota `/magalu/financeiro-lote` e a sonda `/magalu/financeiro`).

   O QUE NÃO SE SABE (e por isso fica dito, não adivinhado):
     · categoria que esta peça não conhece entra no `repasse` pelo sinal dela (crédito/débito) e sai na
       lista `desconhecidas` — pra alguém olhar, em vez de sumir num total;
     · pedido com o frete liquidado (há `SHIPPING_COST`) e SEM linha `SHIPPING_SHARE`: a coparticipação é
       ZERO (`coparticipacao: 0`, `coparticipacao_na_api: false`). É o que o relatório mostra nos casos
       sem coparticipação (VAPT; abaixo de R$ 79 até 30/06/2026), mas a resposta crua de um pedido desses
       ainda não foi vista — `docs/MAGALU-COBRANCAS.md`.
   A regra das cobranças (quanto DEVERIA ser) é outra peça: `lib/magalu-cobrancas.js`.
   ────────────────────────────────────────────────────────────────────────────────────────────────── */

const cent = (n) => Math.round(n * 100) / 100;

/* o valor em reais de uma transação: `value` vem em centavos, com o divisor em `normalizer` */
function valorDe(t) {
  const v = Number(t && t.value);
  if (!isFinite(v)) return 0;
  const n = Number(t && t.normalizer);
  return v / (n > 0 ? n : 100);
}

/* As transações de UM pedido → os campos que o dashboard usa. Tudo em reais, sempre positivo
   (o sinal está no nome do campo). */
function resumirTransacoes(transacoes) {
  const txs = Array.isArray(transacoes) ? transacoes : [];
  let sale = 0, comissao = 0, mdr = 0, tarifa = 0, refund = 0;
  let copart = 0, temShare = false;
  let freteComprador = 0, freteCompradorCredito = 0, temCusto = false;
  let promoReembolso = 0, descontoItem = 0;
  let repasse = 0;
  const desconhecidas = [];
  for (const t of txs) {
    if (!t) continue;
    const v = valorDe(t);
    const cat = t.category, sub = t.subcategory, tp = t.type;
    const sinal = tp === 'CREDIT' ? 1 : (tp === 'DEBIT' ? -1 : 0);
    if (cat === 'SHIPPING_COST') {                      // o frete do comprador: não é custo nem repasse da loja
      temCusto = true;
      if (tp === 'DEBIT') freteComprador += v; else if (tp === 'CREDIT') freteCompradorCredito += v;
      continue;
    }
    repasse += sinal * v;
    if (cat === 'SALE') sale += v;
    else if (cat === 'COMMISSION') comissao += v;       // SERVICE + TECHNOLOGY
    else if (cat === 'FEES' && sub === 'PAYMENT_PROCESSING') mdr += v;
    else if (cat === 'FEES' && sub === 'PLATFORM') tarifa += v;
    else if (cat === 'SHIPPING_SHARE') { temShare = true; copart += -sinal * v; }   // débito soma, crédito (estorno) abate
    else if (cat === 'REFUND') refund += v;
    /* 25/12/2026 — a CAMPANHA do Magalu (visto cru no pedido 1583070110216561, "Acelera Novembro Magalu - com 8% off"): o
       desconto dado no item sai como `DISCOUNT/PRODUCT` (débito, R$ 19,03) e o Magalu o devolve como `PROMOTION/…`
       (crédito, "Reembolso ref.: …", R$ 19,03). Os dois entram no repasse pelo sinal; aqui ficam com nome próprio em
       vez de irem pra lista das desconhecidas. O Relatório de vendas do portal mostra esse pedido com R$ 19,03 a MENOS
       de líquido (178,66 × 197,69): qual dos dois cai na conta ainda não foi conferido — docs/MAGALU-COBRANCAS.md. */
    else if (cat === 'PROMOTION') promoReembolso += sinal * v;
    else if (cat === 'DISCOUNT') descontoItem += -sinal * v;
    else desconhecidas.push({ categoria: cat == null ? null : String(cat), sub: sub == null ? null : String(sub), tipo: tp == null ? null : String(tp), valor: cent(v) });
  }
  const liquidado = temShare || temCusto;
  return {
    sale: cent(sale),
    comissao: cent(comissao),
    mdr: cent(mdr),
    tarifa_fixa: cent(tarifa),
    coparticipacao: liquidado ? cent(copart) : null,    // null = o frete ainda não foi liquidado (não se sabe)
    coparticipacao_na_api: temShare,
    frete_liquidado: liquidado,
    frete_comprador: cent(freteComprador),
    frete_comprador_credito: cent(freteCompradorCredito),
    refund: cent(refund),
    desconto_item: cent(descontoItem),             /* o desconto de campanha que saiu do item (débito) */
    promocao_reembolso: cent(promoReembolso),      /* o que o Magalu devolveu da campanha (crédito) */
    tem_devolucao: refund !== 0,
    repasse: cent(repasse),
    saldo_liquido: cent(repasse),                       // o nome antigo: agora SEM o frete do comprador
    desconhecidas
  };
}

module.exports = { resumirTransacoes, valorDe };
