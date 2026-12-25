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

### O que a API NÃO diz, visto cru em 25/12/2026 (pedido 1583070110216561 — VAPT, R$ 237,90, entregue, sem coparticipação)

- **O pedido que não paga coparticipação não traz NENHUMA linha de frete** — nem `SHIPPING_SHARE`, nem `SHIPPING_COST`. Então
  "o frete apareceu" não serve pra dizer que o pedido liquidou: no cofre da Girassol, dos 251 pedidos que a API trouxe desde
  05/05, só 119 tinham linha de frete (o relatório tem 149 com coparticipação, 86 entregues sem e 20 cancelados). O que diz que
  liquidou tem que estar no próprio pedido (situação, datas): a sonda `/magalu/financeiro` mostra `CAMPOS_DO_PEDIDO` pra achar.
  Até lá, o pedido sem linha de frete fica "não liquidado" pela API — na Girassol o relatório cobre; na GOOD e na AMBTotal, não.
- **Campanha do Magalu** ("Acelera Novembro Magalu - com 8% off"): o desconto sai como `DISCOUNT/PRODUCT` (débito, R$ 19,03) e
  volta como `PROMOTION/PERCENTAGE_DISCOUNT` (crédito, "Reembolso ref.: …", R$ 19,03). Os serviços são 14,80% do preço CHEIO.
  **Em aberto:** pela API o repasse é R$ 197,69; o Relatório de vendas mostra R$ 178,66 de líquido (R$ 19,03 a menos, sem o
  reembolso). Qual dos dois cai na conta não foi conferido — falta a tela de repasse desse pedido no portal.

## 4. O cofre — onde o financeiro de cada pedido fica guardado (25/12/2026)

O dono: "nao tem como baixar esses dados e salvar tb em algum lugar? senao fica fazendo backfill baixando infinito.
basta baixar 1 x e pronto … se outra conversa precisar desses dados, fica tudo num banco, e criar tb uma rotina de
sempre baixar e armazenar".

- **O que é:** um registro por pedido, por empresa — serviços, tarifa fixa, coparticipação, repasse, devolução, o dia
  da compra, se foi liquidado e de onde veio (`api` ou `relatorio`). Só valores: nenhum dado de cliente.
  A peça é `lib/magalu-financeiro-cofre.js`; o arquivo é `<MAGALU_DATA_DIR>/financeiro/<empresa>.json` (o disco do
  servidor, que tem backup diário).
- **Quem enche** (`magalu-oauth`): a coleta da API financeira (janelas de 15 dias pela data da compra, de 05/05/2026
  em diante), a carga dos relatórios do portal que estão em `magalu-oauth/carga/` (o da Girassol de jan–nov/2026 já
  está lá: 457 pedidos) e a rotina diária das 03:40 (a 1ª vez o histórico inteiro; depois os últimos 60 dias — a
  entrega e a devolução chegam depois da compra).
- **Quem vence:** liquidado não é desfeito por prévia; entre dois liquidados a API vence o relatório.
- **Como consultar** (admin; cole só o resultado, nunca a URL com a chave):
  - `/magalu/financeiro-cofre?empresa=girassol` — o que tem guardado: total, por fonte, por mês, e a coleta em curso;
  - `/magalu/financeiro-cofre?empresa=girassol&code=NÚMERO_DO_PEDIDO` — o registro de um pedido;
  - `/magalu/financeiro-coletar?empresa=girassol` — dispara a coleta agora (com `&de=&ate=`, só aquele período).
- **O relatório COMPLETO, pra qualquer conversa ler** (DRE, Financeiro, dashboard): `magalu-oauth/relatorios/girassol-relatorio-de-vendas-2026.json`
  — os 457 pedidos de 02/01 a 29/11/2026 com tudo o que o relatório do portal traz (itens com SKU e valor, pagamento, modalidade,
  serviços, tarifa fixa, coparticipação, descontos e promoções do parceiro, líquido, e de cada pacote a situação, a UF, o frete do
  comprador e a entrega), MENOS os dados de comprador (nome, CPF, nascimento, contato, endereço). Os arquivos originais, que têm esses
  dados, não vão pro repositório: entram pelo arquivo do Financeiro (`docs/NORTE-FINANCAS.md`), subidos pelo dono.
- **Relatório novo** (GOOD, AMBTotal, ou um mês que a API não tem): vira um arquivo `magalu-oauth/carga/relatorio-<empresa>-<nome>.json`
  no formato do da Girassol (código do pedido, dia, venda, serviços, tarifa fixa, coparticipação, repasse, cancelado,
  liquidado) e entra sozinho na rotina seguinte. As colunas de comprador NUNCA vão pro arquivo.

## 5. O que falta (a fila do conserto)

1. ✅ O motor (`lib/magalu-cobrancas.js`) e esta página (#1733).
2. ✅ A leitura da API financeira: a coparticipação é `SHIPPING_SHARE`, o repasse não desconta o frete do comprador, o
   banco de frete por SKU recomeça (#1741).
3. ✅ O cofre e a rotina que o enche (seção 4).
4. O histórico (o backfill) ler o cofre em vez da taxa e do frete do Bling — é aí que o ano inteiro errou: a venda do
   Magalu que vem pelo Bling grava `taxaComissao`/`custoFrete` do Bling como "real". E os leitores do histórico
   aceitarem o frete zero liquidado.
5. Acertar as linhas já gravadas do histórico direto pelo cofre (sem refazer o mês pelo Bling) — é o que resgata de
   janeiro pra cá.
6. A venda ainda não liquidada usar o motor (tarifa fixa, percentual do contrato, 4% abaixo de R$ 79, valor cheio por
   produto × nível do mês) em vez da tabela antiga.
7. GOOD e AMBTotal: o relatório e a tela de Condições comerciais de cada uma. Em dez/2026, as 73 vendas da AMBTotal
   estavam todas com a comissão "estimada".
8. A tabela oficial de coparticipação (as faixas de peso) e o nível de Despacho no Prazo do mês corrente.

## 6. Como conferir de novo

Baixe o Relatório de vendas do mês no portal, tire as colunas de comprador, e compare pedido a pedido com o
`pedidos_do_periodo` do conector de leitura (canal `magalu`): tarifa do dashboard × (serviços + tarifa fixa) e frete do
dashboard × coparticipação. Régua nova entra em `scripts/fixtures/` e o teste ganha as contagens medidas.
