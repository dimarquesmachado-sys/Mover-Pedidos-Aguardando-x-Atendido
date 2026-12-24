# Magalu — o que ele cobra, e o que o dashboard errava

> **Leia antes de mexer em qualquer coisa do Magalu** (frete, tarifa, margem, calculadora de preço, importador).
> O dono, 24/12/2026: "Vc tem q aprender com isso … O ano todo, mesmo te dando acesso, API, e o dashboard tudo errado.
> É problemático demais isso. Faça o conserto absoluto, total. Tem q replicar na GOOD e na AMB tb, entender o motor do
> Magalu e fazer valer pra todas empresas, lib multiempresa".

A regra vive em **`lib/magalu-cobrancas.js`** (peça única, as três empresas) e é conferida pelo
`scripts/teste-magalu-cobrancas.js` contra a **régua**: `scripts/fixtures/magalu-relatorio-girassol-2026.json` — os 457
pedidos do Relatório de vendas do portal do Magalu da Girassol, de jan a nov/2026 (só os valores cobrados, sem dado de
comprador).

## 1. A fonte da verdade

- **Portal do Magalu → Gestão de pedidos → Relatório vendas**: um zip por mês com `relatorio_vendas_pedidos_*.csv` (uma
  linha por item: valor, tarifa fixa, serviços do marketplace em quatro linhas, coparticipação de frete, líquido) e
  `relatorio_vendas_pacotes_*.csv` (status, estado, modalidade de entrega). **Vem com nome, CPF e endereço do comprador:
  nunca vai pro repositório nem pra conversa — só as colunas de valor.**
- **A tela "Ver cálculo de repasse e comissão"** de cada pedido. Fecha assim, ao centavo (7 vendas conferidas):
  `líquido = valor dos itens − serviços − tarifa fixa − coparticipação de frete`.
- **Portal → Financeiro → Condições comerciais**: o percentual do contrato de cada empresa, por categoria.
- A API financeira (`/seller/v1/financial-analysis/orders`, rota `/magalu/financeiro`) só devolve pedidos entregues ou
  cancelados de **05/05/2026 em diante**, em janelas de 15 dias. **O formato real, conferido em 24/12/2026 contra dois
  pedidos do relatório** (o dono abriu a rota): cada transação tem `categoria`/`sub`/`tipo`/`valor` —
  - `SALE/PRODUCT` (crédito): o valor dos itens;
  - `COMMISSION/TECHNOLOGY` + `COMMISSION/SERVICE` + `FEES/PAYMENT_PROCESSING` (MDR): os serviços (14,80%);
  - `FEES/PLATFORM`: a **tarifa fixa** ("Tarifa fixa do item …") — R$ 11,00 nas 2 pernas, R$ 5,00 no kit de lixa;
  - **`SHIPPING_SHARE/FREIGHT`: a COPARTICIPAÇÃO** ("Coparticipação de frete compartilhado por item") — R$ 145,90 e R$ 2,72,
    iguais ao relatório;
  - `SHIPPING_COST/FREIGHT`: o **"Custo total do frete"** (R$ 239,90; R$ 16,90) — é o frete do COMPRADOR, **não sai do
    repasse**: o líquido do portal (R$ 1.458,32; R$ 50,13) fecha SEM ele.
  O código lia `SHIPPING_COST` como a coparticipação e ignorava `SHIPPING_SHARE` — era por isso que a venda "real" saía
  com R$ 239,90 de frete. O "saldo líquido" da rota também desconta o `SHIPPING_COST` (R$ 1.218,42 em vez de 1.458,32).

## 2. As regras (Girassol, conferidas contra o relatório)

### Serviços do marketplace — a "comissão"
- **14,80% do PREÇO CHEIO dos itens** (contrato da Girassol: 14,80% em quase tudo; Moda e Relógios 18%; Serviços 40%;
  categoria fora da lista paga a maior). São três linhas: Tecnologia 9,6% + Intermediação 3,2% + MDR 2,0%.
- O desconto à vista bancado pelo Magalu **não** reduz a base (venda de R$ 1.499,90 paga por R$ 1.379,91: serviços
  sobre 1.499,90).
- **Pix de 28/01 a 12/04/2026: 13,76%** (1,04 ponto a menos) — 89 de 89 vendas no Pix do intervalo. Nesse intervalo a peça exige
  a forma de pagamento: sem ela não se sabe qual dos dois percentuais valeu.
- Conferência: 436 de 457 a até 1 centavo (402 exatos). Os 21 restantes: arredondamento de valor alto no intervalo do
  Pix e uns dez pedidos com serviços menores (a regra deles não foi identificada).
- **O percentual é do contrato de CADA empresa**: a AMBTotal e a GOOD têm a tela delas — não presumir 14,80%.

### Tarifa fixa
- **Por UNIDADE, à parte do percentual.**
- Até 09/09/2026: **R$ 5,00** (53 pedidos de alguns produtos — MP3G, KP5, KP2, KP10, KP18… — pagaram **R$ 3,00**).
- Desde 10/09/2026: **R$ 5,50** em parte dos produtos (tosquiadeira 6676, perna mecânica PM1, KP4, mola, 821076…) e
  **R$ 5,00** no resto (lixas, discos, rebolos). É pela categoria do produto no Magalu — que o sistema não vê.
- Conferência: os valores por vigência explicam 455 de 457.
- **Na prática: a tarifa fixa de um produto é a do último pedido real dele.** Produto que nunca vendeu: não se sabe
  (R$ 5,00 ou R$ 5,50) — a peça devolve "falta", não um padrão.

### Coparticipação de frete — por LINHA do pedido
- **Item com preço unitário abaixo de R$ 79**
  - até 30/06/2026: **zero** (155 de 155);
  - desde 01/07/2026: **4% do valor da linha** na entrega por **Agência Magalu** (51 de 61 ao centavo; 9 de julho/agosto
    vieram zeradas e 1 parcial — a virada); **VAPT e VAPT Envio Próprio não pagam** (13 de 13).
- **Item de R$ 79 pra cima**: o valor CHEIO da tabela pra faixa de peso do pacote, **igual pra qualquer estado**,
  **cobrado mesmo quando o comprador paga frete**, com o desconto do nível de **"Despacho no Prazo" do mês** da loja:
  sem desconto, 25% ou 50%. Conferência: 169 de 169 explicados por "valor da tabela × nível", com **um nível só por mês**.
  - Nível da Girassol em 2026: jan 50% · fev, mar, abr sem · mai, jun 25% · jul, ago 50% · set sem · out 50% · nov sem.
  - **A tabela subiu em 01/07/2026.** Valores cheios vistos — até junho: 35,90 · 40,90 · 42,90 · 50,90 · 77,90 · 98,90 ·
    111,90 · 134,90. Desde julho: 35,90 · 40,90 · 42,90 · 44,90 · 46,90 · 50,90 · 54,90 · 84,90 · 120,90 · 145,90
    (mesmo produto: 42,90 → 46,90; 50,90 → 54,90; 77,90 → 84,90; 111,90 → 120,90).
  - **As faixas de peso da tabela nova não são conhecidas** (falta a tabela oficial do portal). Por isso a peça não
    converte peso em valor: recebe o **valor cheio daquele produto** (visto no último pedido real dele) e aplica o nível.
- Pedido com um item barato e um caro: 4% do barato + a tabela do caro (06/08: 1,40 + 27,45 = 28,85).
- Duas unidades do mesmo produto pesado sobem de faixa (perna mecânica: 1 un. 84,90; 2 un. 145,90).

## 3. O que o dashboard fazia de errado (o confronto de 24/12/2026)

Girassol, jan a nov/2026, 408 vendas entregues, R$ 121 mil — relatório × dashboard, pedido a pedido:

| | Magalu cobrou | Dashboard | |
|---|---|---|---|
| Tarifa (serviços + fixa) | R$ 19.896,61 | R$ 18.081,19 | faltavam R$ 1.815,42 |
| Frete (coparticipação) | R$ 9.786,44 | R$ 8.300,88 | faltavam R$ 1.485,56 |
| **Total** | | | **faltavam R$ 3.300,98** |

1. **A tarifa fixa não entrava em nenhum pedido** (R$ 2.188 no ano).
2. **Item abaixo de R$ 79**: o dashboard lançou R$ 3.736,58 de frete; o Magalu cobrou R$ 134,42. (Estimava pela tabela
   de peso, com 50% de desconto, um frete que é zero ou 4%.)
3. **Item de R$ 79 pra cima**: o dashboard lançou R$ 4.564,30; o Magalu cobrou R$ 9.652,02. (`lib/checkout/magalu-frete.js`
   usa a tabela de antes de julho — com dois valores errados, 40,80 e 98,00 no lugar de 40,90 e 98,90 — e um nível de
   desconto ÚNICO, padrão 50%, quando o nível muda de mês a mês; o "banco por SKU" é uma média, e média de meses com
   níveis diferentes não é o frete de mês nenhum.)
4. **A comissão** saiu com 18%, 16,2%, 12,7%… em 311 dos 408 pedidos (o real: 14,80%).
5. **Nas vendas marcadas "real"** (5 no ano), o frete gravado era o que o COMPRADOR pagou (R$ 239,90; R$ 16,90), não a
   coparticipação (R$ 145,90; R$ 2,72), e a tarifa vinha sem a fixa. Só 5 de 430 pedidos tinham chegado a "real".
6. **22 pedidos cancelados** seguiam como venda (R$ 1.556,69).

O total parece pequeno porque os erros se compensam: produto barato aparecia PIOR do que é e produto caro, MELHOR —
exatamente o erro que faz precificar errado.

## 4. O que falta (a fila do conserto)

1. ✅ O motor (`lib/magalu-cobrancas.js`) e esta página.
2. O dashboard usar o motor: tarifa fixa, percentual do contrato, 4% abaixo de R$ 79, valor cheio por produto × nível do mês.
3. Importar o Relatório de vendas pelo sistema, pra o histórico ficar com o valor real de cada pedido (é o que conserta
   de janeiro pra cá — a API financeira não alcança antes de 05/05/2026).
4. Consertar a leitura da API financeira: a coparticipação é `SHIPPING_SHARE` (não `SHIPPING_COST`), o saldo não
   desconta o `SHIPPING_COST`, e TODOS os pedidos desde 05/05/2026 são relidos (hoje só os 30 mais recentes) — vale
   pras três empresas de uma vez. O "banco por SKU" de frete nasceu do campo errado: tem que ser refeito.
5. GOOD e AMBTotal: o relatório e a tela de Condições comerciais de cada uma. Em dez/2026, as 73 vendas da AMBTotal
   estavam todas com a comissão "estimada".
6. A tabela oficial de coparticipação (as faixas de peso) e o nível de Despacho no Prazo do mês corrente.

## 5. Como conferir de novo

Baixe o Relatório de vendas do mês no portal, tire as colunas de comprador, e compare pedido a pedido com o
`pedidos_do_periodo` do conector de leitura (canal `magalu`): tarifa do dashboard × (serviços + tarifa fixa) e frete do
dashboard × coparticipação. Régua nova entra em `scripts/fixtures/` e o teste ganha as contagens medidas.
