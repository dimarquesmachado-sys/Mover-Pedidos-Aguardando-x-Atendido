# As cobranças do Mercado Livre — o raciocínio (23/12/2026)

O dono (23/12/2026): "vamos montar então todo raciocínio de cobranças do mercadolivre pra vender na plataforma. pra tb ver se
não tá errado no dashboard" … "se vc não fizer a lição de casa completa, vai nos trazer prejuízos!". E antes: "Cada anúncio diz o
custo do envio frete, e se for motoboy se mlivre ou shopee, muda tb."

**A regra da casa que sai daqui: margem de anúncio NUNCA por média.** Cada venda paga o que o ML cobra DELA — pelo tipo do anúncio,
pela categoria, pelo preço, pelo peso e pela logística daquela entrega. Este arquivo diz quais são as cobranças, de onde cada uma
vem pela API, e o que a conferência de 23/12 (AMBTotal, 01–21/12) achou no dashboard.

## 1. O que o ML cobra numa venda

Fonte principal: a página "Tarifas de venda" da Central de vendedores (texto colado pelo dono em 23/12, conta da Girassol) e a
fatura real da AMBTotal (01–21/12, ferramenta `fatura_mercado_livre` do conector). Guias de terceiros só onde a página oficial não
abre (dito em cada linha).

| Cobrança | Regra | Quando |
|---|---|---|
| **Tarifa de venda** (a "comissão") | **Clássico 10–14%**, conforme a categoria: a tarifa por vender + o custo por cobrar com o Mercado Pago. **Premium 15–19%**: as duas + a taxa por oferecer parcelamento sem juros. Categorias selecionadas de R$ 150 a R$ 700 pagam menos. Kit paga o mesmo % do avulso. | Toda venda |
| **Custo dos Envios** (Full, Coleta, Agências) | "Todos os envios com nossos serviços têm um custo operacional … inclusive quando o frete é pago pelo comprador." Calculado por **peso, medidas e preço**; descontado do valor da venda. Desde 02/03/2026 substituiu a tarifa fixa abaixo de R$ 79 nessas logísticas (guias de terceiros; a tarifa fixa veio **0** na API nos dois anúncios testados — Full e coleta). Abaixo de R$ 19: no máximo metade do preço (guias). | Toda venda pela logística do ML |
| **Tarifa fixa por unidade** (só Flex, logística própria, acordo, retirada) | Abaixo de R$ 79: **até R$ 12,50 → R$ 6,25 · R$ 12,51–29 → R$ 6,50 · R$ 29,01–50 → R$ 6,75** (Livros: R$ 3 / 3,50 / 4). A faixa R$ 50–79 a página não mostrou. | Flex abaixo de R$ 79 |
| **O que o ML PAGA no Flex** | Até R$ 79: **R$ 7,99** (sua região) · **R$ 8,99** (próxima) · **R$ 11,99** (distante) — o comprador paga o envio e o vendedor recebe 2 dias após a entrega. A partir de R$ 79: **R$ 0,80 / 0,90 / 1,20** (10% do estorno da tarifa, só MercadoLíder, Loja Oficial ou reputação verde), 5 dias após a entrega. | Flex |
| **O motoboy** (custo NOSSO, fora do ML) | Mercado Livre Flex: **R$ 12 por entrega**; Shopee Entrega Direta: R$ 9 (o dono, 23/12). | Flex |
| **Full** | Armazenamento (por unidade/dia), coleta do Full, estoque antigo e inconformidades. Não é por venda: é despesa do período. | Quem usa Full |
| **Afiliados** | "Tarifa de venda com afiliados" — cobrança à parte quando a venda veio de afiliado (AMB, 01–21/12: R$ 845,62 em 131 vendas). | Venda de afiliado |
| **Recebimento** | "Taxa de recebimento" (Mercado Pago). | Algumas vendas |
| **Ads, Minha página, devolução** | Despesas do período, não da venda (Ads: Product Ads e Publicidade de Seguidores). | — |

**A virada dos R$ 79**: abaixo, frete grátis padrão (de R$ 19 a 78,99) ou pago pelo comprador (abaixo de R$ 19); a partir de R$ 79,
frete grátis rápido obrigatório e o Custo dos Envios sobe de faixa. Promoção que leva o preço de R$ 79 pra baixo muda a conta
inteira — por isso a conta é sempre feita NO PREÇO da promoção.

## 2. De onde cada número vem pela API (só leitura)

| Número | Rota oficial | Conferido em 23/12 (sonda `oque=custos`) |
|---|---|---|
| Tipo (Clássico `gold_special` × Premium `gold_pro`), categoria, logística, frete grátis do anúncio | `GET /items/bulk?ids=…&attributes=body.…` (o `/items?ids=` responde 410 desde out/2026 — PR #1617) | ✅ luminária: Premium, `cross_docking`, frete grátis; lâmpada: Premium, `fulfillment`, sem frete grátis |
| A tarifa de venda num preço (com a tarifa fixa da logística) | `GET /sites/MLB/listing_prices?price=&listing_type_id=&category_id=&logistic_type=` → `sale_fee_amount`, `sale_fee_details.percentage_fee` e `fixed_fee` | ✅ 16,5% nos dois; `fixed_fee` 0 (Full e coleta) |
| O Custo dos Envios do anúncio num preço | `GET /users/{id}/shipping_options/free?item_id=&item_price=&verbose=true` → `coverage.all_country.list_cost` | ✅ luminária 3 kg: R$ 7,75; lâmpada: R$ 5,65 (= o piso da tabela) |
| O que a venda pagou DE VERDADE | a fatura (billing) ligada à venda — o dashboard já lê (`lib/checkout/ml-sync-fees.js`, `/shipments/{id}`, `/shipments/{id}/costs`: `senders[0].cost` = o que o ML cobra; `base_cost` = o que o ML paga no Flex) | ver a seção 3 |

## 3. A conferência de 23/12 — AMBTotal, ML, 01 a 21/12/2026

Três fontes: a **fatura do ML** (a verdade do que foi cobrado), o **dashboard** (`pedidos_do_periodo`) e o **Jodda** (`listar_pedidos`).
Pedidos casados pelo número da venda no ML (o dashboard às vezes guarda o número do pacote; o número da venda está no `ML-…` do Bling).

- **Fatura, tarifas ligadas às vendas**: custo por vender R$ 8.519,52 + custo por cobrar no MP R$ 1.294,15 + parcelamento
  R$ 1.800,94 + afiliados R$ 845,62 + recebimento R$ 67,79 = **R$ 12.528,02**, menos cancelamentos R$ 902,17. **Envios ligados às
  vendas**: R$ 13.579,84, menos cancelamentos R$ 835,61. Full (coleta R$ 647,46 + armazenamento R$ 207,40), Ads (R$ 2.566,92) e
  Minha página (R$ 99) são do período.
- **Dashboard × Jodda, pedido a pedido** (391 vendas com a origem "real" no dashboard): **320 iguais** no centavo em tarifa +
  frete. **63 com o dashboard mais alto** (somam R$ 991,94), quase todas **Full**; 8 com o dashboard mais baixo (R$ 113,92).
- O **Jodda** junta o Custo dos Envios dentro da "comissão" (ele mesmo avisa) e põe na venda o frete que o comprador pagou; o
  dashboard separa tarifa e frete e usa só o valor dos produtos. As duas formas dão o mesmo total quando batem.

### O que pode estar errado no dashboard (a investigar, um PR cada — NÃO concluído sem ver a fatura da venda)

1. **Frete do Full alto demais em parte das vendas.** Ex.: venda 2000020151911760 (R$ 117,21, Full): tarifa R$ 13,48 + frete
   R$ 72,74 no dashboard × R$ 34,23 no Jodda; 2000019993286520 (R$ 39,80, Full): frete R$ 49,70; 2000020238595692 (R$ 137,90, Full):
   tarifa e frete IGUAIS (R$ 38,34 e R$ 38,34) — parece número repetido. Conferir cada uma na fatura da venda antes de mexer.
2. **Flex sem frete na lista do dashboard.** As vendas Flex aparecem com frete do vendedor 0 e a origem "ausente"; o Jodda põe
   R$ 12 (o motoboy). O `ml-sync-fees.js` não grava frete no Flex de propósito (o motoboy vem da configuração do painel por canal) —
   conferir se a margem que o painel MOSTRA desconta o motoboy e soma o que o ML paga (R$ 7,99 a 11,99 abaixo de R$ 79), e se o
   conector de leitura mostra o mesmo número.
3. **84 vendas com a origem "ausente"** no período (o dashboard tem o número gravado, sem a confirmação da fatura).
4. **Afiliados**: confirmar que a "Tarifa de venda com afiliados" entra na tarifa da venda (a fatura diz "ligado a uma venda").

## 4. A conta de uma promoção (o que o leitor faz)

`sobra por unidade = preço da promoção − custo do produto − tarifa de venda (listing_prices, no preço) − Custo dos Envios
(shipping_options/free, no preço) − imposto` — e, se a venda for Flex: `− tarifa fixa (abaixo de R$ 79) − motoboy + o que o ML paga`.
Fica de fora (dizer sempre): Ads, devolução, embalagem, armazenagem do Full, despesas fixas. Frete grátis desligado NÃO zera o
Custo dos Envios (a página: "inclusive quando o frete é pago pelo comprador").
