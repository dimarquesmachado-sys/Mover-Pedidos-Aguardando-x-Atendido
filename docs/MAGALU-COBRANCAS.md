# Magalu — o que ele cobra, e o que o dashboard errava

> **Leia antes de mexer em qualquer coisa do Magalu** (frete, tarifa, margem, calculadora de preço, importador).
> O dono, 24/12/2026: "Vc tem q aprender com isso … O ano todo, mesmo te dando acesso, API, e o dashboard tudo errado.
> É problemático demais isso. Faça o conserto absoluto, total. Tem q replicar na GOOD e na AMB tb, entender o motor do
> Magalu e fazer valer pra todas empresas, lib multiempresa".

A regra vive em **`lib/magalu-cobrancas.js`** (peça única, as três empresas). Em 24/12/2026 ela foi conferida contra os 457
pedidos do Relatório de vendas do portal do Magalu da Girassol, de jan a nov/2026 — as contagens desta página são dessa conferência.

> **O REPOSITÓRIO É PÚBLICO: relatório de vendas de verdade não entra aqui**, nem sem os dados do comprador, nem como amostra de
> teste (Codex, 25/12/2026, item 19 — P1). O relatório real vai pro **Financeiro** da empresa (`<prefixo>/financas`,
> `docs/NORTE-FINANCAS.md`), subido pelo dono. O teste (`scripts/teste-magalu-cobrancas.js`) usa pedidos INVENTADOS
> (`scripts/fixtures/magalu-regua-inventada.json`), e o `scripts/teste-magalu-financeiro-cofre.js` acusa se um relatório voltar.

## 1. A fonte da verdade

- **Portal do Magalu → Gestão de pedidos → Relatório vendas**: um zip por mês com `relatorio_vendas_pedidos_*.csv` (uma
  linha por item: valor, tarifa fixa, serviços do marketplace em quatro linhas, coparticipação de frete, líquido) e
  `relatorio_vendas_pacotes_*.csv` (status, estado, modalidade de entrega). **Vem com nome, CPF e endereço do comprador:
  nunca vai pro repositório nem pra conversa — só as colunas de valor.**
- **A tela "Ver cálculo de repasse e comissão"** de cada pedido. Fecha assim, ao centavo (7 vendas conferidas):
  `líquido = valor dos itens − serviços − tarifa fixa − coparticipação de frete`.
- **Portal → Financeiro → Condições comerciais**: o percentual do contrato de cada empresa, por categoria.
- A API financeira (`/seller/v1/financial-analysis/orders`, rota `/magalu/financeiro`) só devolve pedidos entregues ou
  cancelados de **05/05/2026 em diante**, em janelas de 15 dias. **O formato, conferido em 24/12/2026 contra dois
  pedidos do relatório** (o dono abriu a rota): cada transação tem `categoria`/`sub`/`tipo`/`valor` —
  - `SALE/PRODUCT` (crédito): o valor dos itens;
  - `COMMISSION/TECHNOLOGY` + `COMMISSION/SERVICE` + `FEES/PAYMENT_PROCESSING` (MDR): os serviços (14,80%);
  - `FEES/PLATFORM`: a **tarifa fixa** ("Tarifa fixa do item …");
  - **`SHIPPING_SHARE/FREIGHT`: a COPARTICIPAÇÃO** ("Coparticipação de frete compartilhado por item"), igual ao
    relatório ao centavo;
  - `SHIPPING_COST/FREIGHT`: o **"Custo total do frete"** — é o frete do COMPRADOR, **não sai do repasse**: o líquido do portal
    fecha SEM ele.
  O código lia `SHIPPING_COST` como a coparticipação e ignorava `SHIPPING_SHARE` — era por isso que a venda "real" saía
  com o frete do comprador (consertado no #1741).

## 2. As regras (Girassol, conferidas contra o relatório)

### Serviços do marketplace — a "comissão"
- **14,80% do PREÇO CHEIO dos itens** (contrato da Girassol: 14,80% em quase tudo; Moda e Relógios 18%; Serviços 40%;
  categoria fora da lista paga a maior). São três linhas: Tecnologia 9,6% + Intermediação 3,2% + MDR 2,0%.
- O desconto à vista bancado pelo Magalu **não** reduz a base (venda de R$ 1.000 paga por R$ 920: serviços sobre 1.000).
- **Pix de 28/01 a 12/04/2026: 13,76%** (1,04 ponto a menos) — 89 de 89 vendas no Pix do intervalo. Nesse intervalo a peça exige
  a forma de pagamento: sem ela não se sabe qual dos dois percentuais valeu.
- Conferência: 436 de 457 a até 1 centavo (402 exatos). Os 21 restantes: arredondamento de valor alto no intervalo do
  Pix e uns dez pedidos com serviços menores (a regra deles não foi identificada).
- **O percentual é do contrato de CADA empresa.** O da Girassol é o da tela que o dono colou (24/12). O da AMBTotal e o da GOOD foram lidos nas vendas delas
  (25/12): 14,80% ao centavo em 59 de 175 e em 16 de 27 vendas com cobrança real desde julho; as outras pagaram MENOS (na AMBTotal, muito 12,58%, que é
  14,80% de um preço 15% menor: a venda teve desconto), nunca um contrato maior. Fica em `lib/checkout/config-empresa.js` › `magaluPct`. Falta ver a tela do portal
  das duas (Moda, Relógios e Serviços podem ter outro percentual, como na Girassol).

### Tarifa fixa
- **Por UNIDADE, à parte do percentual.**
- Até 09/09/2026: **R$ 5,00** (53 pedidos de alguns produtos — MP3G, KP5, KP2, KP10, KP18… — pagaram **R$ 3,00**).
- Desde 10/09/2026: **R$ 5,50** em parte dos produtos (tosquiadeira 6676, perna mecânica PM1, KP4, mola, 821076…) e
  **R$ 5,00** no resto (lixas, discos, rebolos). É pela categoria do produto no Magalu — que o sistema não vê.
- Conferência: os valores por vigência explicam 455 de 457.
- **Na prática: a tarifa fixa de um produto é a do último pedido real dele.** Produto que nunca vendeu: não se sabe
  (R$ 5,00 ou R$ 5,50) — a peça devolve "falta", não um padrão.

### O Vapt: quem paga a entrega (26/12/2026)

O dono, vendo prejuízo no FLEX do Magalu: "mto estranho o flex da magalu dá prejuízo. qdo o produto é desses de valor baixo, o frete não é por conta do cliente?"

- **Quem paga o motoboy do Vapt é a loja** (o dono, 26/12: "A loja obviamente"), R$ 12 por entrega. E o Magalu **devolve parte**: "Vocês pagam: dá os −R$ 0,55 da tela, mais o que
  o Magalu reembolsar". Antes esta página dizia que ele não pagava nada: estava errado.
- **A política de reembolso** (a página oficial, trazida pelo dono em 26/12/2026: https://magaluentregas.com.br/servicos/entrega-vapt › "Ver política de reembolso"), por pacote:

  | Pacote | Distância da entrega | O Magalu devolve | O motoboy de R$ 12 sai por |
  |---|---|---|---|
  | com pelo menos um produto de até R$ 79 (reembolso cheio) | até 5 km | R$ 9,90 | R$ 2,10 |
  | | de 5 a 10 km | R$ 14,90 | sobra R$ 2,90 |
  | | mais de 10 km | R$ 16,90 | sobra R$ 4,90 |
  | só com produtos acima de R$ 79 (reduzido) | qualquer uma | R$ 4,90 | R$ 7,10 |

  Vale pra **entrega no prazo e confirmada**; pedido cancelado não tem reembolso. Cai sozinho na **Carteira Magalu 10 dias depois** da entrega confirmada, fora do pedido. O Magalu
  avisa que os valores podem mudar com promoção.
- **Os três jeitos de Vapt**: **Transportadora parceira** (a loja paga a transportadora, que coleta e dá a baixa) e **Envio próprio** (a frota é da loja, e a loja dá a **baixa à mão no
  painel de pedidos: sem ela não há reembolso**) têm o reembolso; **Magalu Entregas** (ele coleta e entrega) não tem custo nem reembolso.
- No código: `lib/magalu-cobrancas.js` › `VAPT_REEMBOLSO`, `reembolsoVapt`; a conta, em `lib/margem-no-flex.js` ("de … a …", porque a distância só se sabe depois da venda).
- **No pedido não aparece reembolso.** Nas 48 vendas Vapt da Girassol de 2026 (27 "VAPT Envio Próprio", até o começo de junho, e 21 "VAPT", de junho em diante), o líquido é o que
  o comprador pagou − a comissão − a tarifa. O reembolso cai por fora, na Carteira Magalu.
- **O comprador quase nunca paga o frete no Vapt**: 3 das 48, R$ 4,90 cada. E o frete que ele paga **fica com o Magalu**, em qualquer entrega: 84 de 84 vendas
  em que deu pra conferir (82 por Agência).
- **A coparticipação no "VAPT" é zero em qualquer preço** (21 de 21, duas delas acima de R$ 199). No "VAPT Envio Próprio" antigo, de R$ 79 pra cima, vinha a coparticipação pela tabela (7 de 8; a outra foi cancelada).
- **O reembolso do Vapt no extrato (AMBTotal, 26/12/2026): não dá pra saber.** Todo crédito do extrato do Magalu Pay vem do mesmo pagador, somado e sem descrição. Nenhum é do valor de um
  reembolso, nem de até quatro somados; se ele vem dentro do depósito das vendas, o extrato não mostra. Em novembro e dezembro, venda entregue com coparticipação zero foi sempre Vapt.
- **Nos lançamentos da API também não aparece (Girassol, lançados de 01/10 a 26/12/2026, lidos em 26/12 pelo conector `vendas_magalu` com `lancamentos`).** São 254 lançamentos e só dois
  tipos de crédito: a venda e o "Reembolso ref.: …" de campanha (desconto). Nenhum de entrega, embora 7 entregas Vapt (de 21/09 a 03/11) já tivessem passado dos 10 dias: pela tabela, de
  R$ 64,30 a R$ 106,30. **Isso não prova que não foi pago:** a política diz que cai na Carteira Magalu, fora do pedido, e esta consulta pode não trazer o que cai lá. A pergunta ao suporte do
  Magalu, com os 7 pedidos, está com o dono.
- **Falta**: ver no "Relatório financeiro" do portal, com os lançamentos abertos, se o reembolso está caindo, saber se cada loja usa transportadora parceira ou envio próprio, e o dashboard
  descontar o motoboy e somar o reembolso nas vendas Vapt (a API já diz quais são; falta saber quanto o Magalu devolve de verdade).

### O pedido diz como vai ser entregue (medido em 26/12/2026)
O campo é `deliveries[].shipping.provider.extras.shipping_type`, na lista de pedidos da API: "Agência Magalu", "VAPT" ou "Magalu Entregas - Fulfillment". Lido pelo conector
(`vendas_magalu` com `modalidade`) em 593 pedidos das três lojas, ao lado do que o Magalu cobrou nos fechados:

| Entrega | Girassol (18/09 a 29/11) | AMBTotal (28/08 a 26/12) | GOOD (28/08 a 30/11) | A coparticipação cobrada |
|---|---|---|---|---|
| VAPT | 7 pedidos | 39 | 10 (nenhum fechado) | **zero em 45 de 45**, de R$ 19,05 a R$ 237,90 |
| Full | — | 276 | — | **235 de 235**: 25% da tabela (12,73 de 50,90; 19,48 de 77,90; 24,73 de 98,90) ou 3% abaixo de R$ 79 |
| Agência | 40 | 102 | 119 | a tabela × o nível do mês, ou 4% abaixo de R$ 79 |

- **No código**: a lista de pedidos que a venda do dia já lê guarda a forma de entrega (`lib/magalu-entrega.js`), e o frete **previsto** é o dela. Antes tudo contava como Agência: no Full
  saía R$ 50,90 ou 25,45 onde o Magalu cobra 12,73, e no Vapt saía a tabela onde ele não cobra nada. Sem saber a entrega, continua contando como Agência.
- **A GOOD tem Vapt de setembro que nunca fechou** (8 dos 10 pedidos estão no cofre sem a coparticipação; os outros 2 não estão). A API só é dada como fechada quando traz a linha da coparticipação, e no Vapt ela pode nunca vir. O
  previsto (zero) é o número certo pra eles; o relatório de vendas do portal, que fecha os da Girassol e da AMBTotal, ainda não foi subido na GOOD.

### Coparticipação de frete — por LINHA do pedido
- **Item com preço unitário abaixo de R$ 79**
  - até 30/06/2026: **zero** (155 de 155);
  - desde 01/07/2026: **4% do valor da linha** na entrega por **Agência Magalu** (51 de 61 ao centavo; 9 de julho/agosto
    vieram zeradas e 1 parcial — a virada); **VAPT e VAPT Envio Próprio não pagam** (13 de 13).
- **Item de R$ 79 pra cima**: o valor CHEIO da tabela pra faixa de peso do pacote, **igual pra qualquer estado**,
  **cobrado mesmo quando o comprador paga frete**, com o desconto do nível de **"Despacho no Prazo" do mês** da loja:
  sem desconto, 25% ou 50%. Conferência: 169 de 169 explicados por "valor da tabela × nível", com **um nível só por mês**.
  - Nível da Girassol em 2026: jan 50% · fev, mar, abr sem · mai, jun 25% · jul, ago 50% · set sem · out 50% · nov sem.
  - **Desde 01/07/2026 são DUAS tabelas, pelo preço do item**: de R$ 79 a R$ 199 (os valores de antes) e acima de R$ 199 (mais cara). A
    oficial, por faixa de peso (até 0,5 · 1 · 2 · 5 · 9 · 13 · 17 · 23 · 30 kg … acima de 200), está em `lib/magalu-cobrancas.js`
    (`TABELA_OFICIAL`) — da página do Universo Magalu que o dono mandou em 25/12/2026:
    https://universo.magalu.com/blog/artigo/mudancapoliticacoparticipacao
    Conferida com as vendas de julho a novembro: 65 de 66 linhas caem na coluna do preço delas. (Antes esta página dizia "a tabela subiu",
    porque a mesma perna mecânica de mais de R$ 199 passou de 77,90 pra 84,90; os itens até R$ 199 não mudaram.)
  - **O peso é o maior entre o real e o cubado** (cm³ ÷ 1.000.000 × 167): a perna mecânica de 7,3 kg conta 8,75 kg pela caixa.
  - Desde agosto só há dois níveis: **sem desconto** ou **50%** (despacho no prazo acima de 97%). O de 25% acabou.
  - **Full**: 25% do valor cheio de R$ 79 a R$ 199, 30% acima de R$ 199, e 3% do preço abaixo de R$ 79 (nas coletas, 4%).
  - **Mercado, Suplementos e Pet Shop**: isentos abaixo de R$ 199; acima, a tabela de cima.
- Pedido com um item barato e um caro: 4% do barato + a tabela do caro (R$ 40 e um de tabela 54,90 no nível 50%: 1,60 + 27,45 = 29,05).
- Duas unidades do mesmo produto pesado sobem de faixa (perna mecânica: 1 un. 84,90; 2 un. 145,90).

### Na calculadora da Esteira (25/12/2026)
`lib/magalu-margem.js`: o percentual é o do contrato (`magaluPct`); a tarifa por item e o nível do mês são **medidos nas vendas de cada loja** (o cofre), como o Jodda
faz; o que não é certo aparece com ≈ e o porquê. O percentual também era medido, e a AMBTotal saía sem conta: com metade das vendas em desconto, nenhum
percentual passava da metade. **No Vapt** a conta sai à parte (`lib/margem-no-flex.js`): sem a coparticipação, com o motoboy de R$ 12 menos o reembolso do Magalu
(veja "O Vapt: quem paga a entrega"). **Não confirmado:** a isenção da tarifa pra item de até R$ 10 (um texto da internet diz; nenhuma
venda nossa mostra).

### O Fulfillment (Full): o que é cobrado além da comissão e do frete (a página do portal, 25/12/2026)
**Quase tudo está "grátis até dezembro de 2026"**: em janeiro de 2027 confira na página do Fulfillment do portal o que passou a valer. Por peça, pelo volume da caixa:

| Volume | Armazenagem por dia | Manuseio até 30 kg | Manuseio acima de 30 kg | Parada: 10º mês | 11º e 12º | 13º em diante |
|---|---|---|---|---|---|---|
| até 3.375 cm³ | R$ 0,003 (grátis) | R$ 0,05 (grátis) | R$ 9,90 | grátis | grátis | R$ 6,00 |
| 3.375 a 27.000 cm³ | R$ 0,006 (grátis) | R$ 0,15 (grátis) | R$ 12,90 | grátis | grátis | R$ 9,00 |
| 27.000 a 125.000 cm³ | R$ 0,060 (grátis) | R$ 0,45 (grátis) | R$ 19,90 | R$ 1,00 | R$ 6,00 | R$ 18,00 |
| 125.000 a 512.000 cm³ | R$ 0,070 (grátis) | R$ 3,90 | R$ 32,90 | R$ 5,00 | R$ 15,00 | R$ 25,00 |
| acima de 512.000 cm³ | R$ 1,90 | R$ 17,90 (a página mostra um valor só) | | R$ 8,00 | R$ 30,00 | R$ 95,00 |

- **Parada** é por mês, por peça; até o 9º mês é grátis.
- **Coleta** até 50 km do armazém (por solicitação, pelo volume): de R$ 335,00 por m³ (até 0,1 m³, no máximo R$ 33,50) a R$ 35,00 por m³ (acima de 35 m³). O maior volume entre o programado e o coletado.
- **Tirar a peça de lá**: devolver custa de R$ 4.900,00 por m³ (até 0,01 m³) a R$ 350,00 por m³ (acima de 20 m³); descartar, de R$ 300,00 a R$ 25,00 por m³.

### As entregas e o nível, pelas páginas do portal (25/12/2026)
- **Vapt é o nosso Flex** (o dono, 25/12): "entrega VAPT é o motoboy da Magalu. É o mesmo motoqueiro que faz nossos MercadoLivre que cobra R$12,00."
- **Agência**: lado de 1 a 100 cm, soma dos três lados até 200 cm, de 0,1 a 30 kg.
- **De onde vem o nível do mês, nas contas**: 1º o que o Magalu cobrou nas vendas do mês; 2º a apuração lida na página https://seller.magalu.com/reputacao pela Toolbox (do dia 21 em diante o
  dashboard avisa, com o botão que abre a página); 3º o mês anterior, com ≈. Se o cobrado e o lido não batem, o dashboard diz. `lib/magalu-apuracao.js`.
- **Nível de despacho**: apurado no dia 21, com os pedidos do dia 21 do mês anterior ao dia 20; vale pro mês seguinte. O Full não conta. A AMBTotal, na apuração vigente em 25/12, estava em
  88%: sem o desconto de 50%.
- **88% tem algum desconto?** (o dono, 28/12: "88% não é frete cheio, é reduzido") Conferido no que o Magalu cobrou, nas vendas por Agência de R$ 79 pra cima, de 30/08 a 18/12: das 188
  que fecham com a tabela, nas três lojas, **nenhuma com 25%**; ou metade, ou a tabela cheia. A AMBTotal pagou a cheia em 27 de 27 de novembro (até o dia 27) e em 11 de 11 de dezembro. A faixa de 25% era de 87% a 97% (textos de
  2025) ou de 92% a 97% (texto do Bling), e as páginas de hoje do Magalu só falam dos 50% acima de 97%. Se a página da reputação disser 25%, a conta usa 25% e a Esteira escreve "FRETE −25%".
- **A Esteira conta com os 50%** (o dono, 28/12: "faz considerar o desconto de 50% na nossa esteira!"): na grade, nas margens abertas e no "Preço pelo lucro", o lucro de R$ 79 pra cima sai com metade
  do frete, e o do frete cheio vem junto enquanto a loja não tem o desconto (`lib/magalu-margem.js` › `com50` / `sem50`, pedido pela Toolbox com `&magalu50=1`). O dashboard segue com o que o Magalu cobra.
- A tabela de coparticipação dessa página é a mesma do código, célula a célula.

## 3. O que o dashboard fazia de errado (o confronto de 24/12/2026)

O confronto foi pedido a pedido, nas vendas entregues do ano (os valores não ficam aqui: o repositório é público). Faltava custo na
tarifa e no frete:

1. **A tarifa fixa não entrava em nenhum pedido.**
2. **Item abaixo de R$ 79**: o dashboard lançava quase trinta vezes o frete que o Magalu cobrou. (Estimava pela tabela de peso, com
   50% de desconto, um frete que é zero ou 4%.)
3. **Item de R$ 79 pra cima**: o dashboard lançava menos da metade do que o Magalu cobrou. (`lib/checkout/magalu-frete.js`
   usa a tabela de antes de julho — com dois valores errados, 40,80 e 98,00 no lugar de 40,90 e 98,90 — e um nível de
   desconto ÚNICO, padrão 50%, quando o nível muda de mês a mês; o "banco por SKU" é uma média, e média de meses com
   níveis diferentes não é o frete de mês nenhum.)
4. **A comissão** saiu com 18%, 16,2%, 12,7%… na maioria dos pedidos (o real: 14,80%).
5. **Nas vendas marcadas "real"** (pouquíssimas no ano), o frete gravado era o que o COMPRADOR pagou, não a coparticipação, e a
   tarifa vinha sem a fixa.
6. **Pedidos cancelados** seguiam como venda.

O total parece pequeno porque os erros se compensam: produto barato aparecia PIOR do que é e produto caro, MELHOR —
exatamente o erro que faz precificar errado.

### O que a API NÃO diz, visto cru em 25/12/2026 (um pedido VAPT entregue, sem coparticipação)

- **O pedido que não paga coparticipação não traz NENHUMA linha de frete** — nem `SHIPPING_SHARE`, nem `SHIPPING_COST`. Então
  "o frete apareceu" não serve pra dizer que o pedido liquidou: no cofre da Girassol, dos 251 pedidos que a API trouxe desde
  05/05, só 119 tinham linha de frete (o relatório tem 149 com coparticipação, 86 entregues sem e 20 cancelados). O que diz que
  liquidou tem que estar no próprio pedido (situação, datas): a sonda `/magalu/financeiro` mostra `CAMPOS_DO_PEDIDO` pra achar.
  Até lá, o pedido sem linha de frete fica "não liquidado" pela API — na Girassol o relatório cobre; na GOOD e na AMBTotal, não.
- **Campanha do Magalu** ("Acelera Novembro Magalu - com 8% off"): o desconto sai como `DISCOUNT/PRODUCT` (débito) e
  volta como `PROMOTION/PERCENTAGE_DISCOUNT` (crédito, "Reembolso ref.: …"). Os serviços são 14,80% do preço CHEIO.
  **Em aberto:** num pedido com campanha, o repasse da API é maior que o líquido do Relatório de vendas exatamente no valor do
  reembolso. Qual dos dois cai na conta não foi conferido — falta a tela de repasse desse pedido no portal.

### Quem paga o desconto, provado pela comissão (25/12/2026, o relatório da AMBTotal)

- **A comissão é o % do contrato sobre o preço CHEIO menos o que a LOJA deu de desconto.** O que o Magalu paga não reduz a base. Bate em 186 de 192 pedidos com o
  relatório lido, e em 96 dos 98 que não fechavam. Então o total cobrado de serviços diz quanto do desconto foi da loja, mesmo quando nenhuma coluna diz.
- **De dezembro/2026 em diante** (e em alguns de agosto e setembro) o "Valor total dos itens" do relatório já vem COM a promoção, e ela aparece de novo dentro dos descontos.
  O cofre guarda como `promocao`: o preço cheio é `venda + promocao`.
- **A parte do Magalu no desconto volta pra loja como ABATIMENTO da comissão (26/12/2026, notas de serviço de novembro da Girassol).** Esta página chegou a dizer "provado que não devolve":
  estava errado. O dono: "Apenas confere se realmente ta certo … pra nao ser um tiro no pé e ter q desfazer tudo depois".
  - **Onde se vê:** portal › Financeiro › Notas fiscais de serviço. Nas 4 vendas entregues com desconto do Magalu, o valor exato do desconto abate a comissão, na entrega ou no dia seguinte:
    75% em Serviços de Tecnologia e 25% em Serviços de Marketplace. Cancelou: o abatimento é desfeito. Ainda não entregue: sem abatimento.
  - **Conferido por outro caminho:** somando todas as vendas do mês pelo relatório, as duas notas só fecham COM o abatimento (diferença de menos de R$ 2 no mês; sem ele, falta o desconto inteiro).
  - **Batem com isso:** a tela do pedido ("Valor líquido estimado a receber" só tira a parte da LOJA) e o crédito `PROMOTION` da API, que a documentação do Magalu descreve como subsídio dele.
    **O relatório de vendas NÃO mostra** a devolução: o líquido de lá sai menor.
  - **Falta:** ver o crédito em DINHEIRO, no Relatório financeiro (https://seller.magalu.com/pedidos/relatorio) ou nos lançamentos da API (`vendas_magalu` do conector, com `lancamentos`). O extrato só traz o
    depósito somado. **O histórico não é regravado antes disso.**
  - **Os lançamentos da API (Girassol, 01/10 a 26/12/2026, lidos em 26/12):**
    - **Novembro:** os créditos "Reembolso ref.: …" existem, com o valor exato do desconto (R$ 19,03, R$ 119,99 e 3 de R$ 74,99); o do pedido cancelado (R$ 23,83) entrou e foi estornado. A
      situação deles vem fora das três que a documentação lista (`desconhecida` no conector), então a API diz que o crédito foi **registrado**, não que foi pago.
    - **Outubro:** as 3 vendas entregues com desconto do Magalu (R$ 119,99, R$ 103,99 e R$ 3,89: R$ 227,87) têm o débito "Desconto do Item" e nenhum crédito nos lançamentos da API. **Voltaram pelas
      notas de serviço** (vistas em 27/12), no centavo: em 16/10, 21/10 e 18/10.
  - **Fechado com as notas de agosto a novembro (27/12/2026):** nas 41 vendas entregues com desconto do Magalu, o desconto inteiro voltou, 25% na nota de Marketplace e 75% na de Tecnologia
    (21 em agosto, 13 em setembro, 3 em outubro, 4 em novembro: R$ 1.246,43). O PDF da nota escreve o abatimento por extenso ("DESCONTO INCONDICIONADO REFERENTE A CAMPANHAS PROMOCIONAIS"): em
    setembro, R$ 77,41 + R$ 232,16 = R$ 309,57, a soma exata das 13 vendas. Ou seja: a comissão que o Magalu FATURA já é a menor. (Em agosto o mesmo rótulo soma também a comissão de venda cancelada.)
    **Dois que não voltaram inteiros**: 1566470102717337 (R$ 50,00, nada) e 1562170101201741 (R$ 19,70, voltou R$ 3,35, os 6% do preço). O valor redondo e a sobra parecem cupom; sem prova.
  - **Os reembolsos do motoboy (Vapt) não passam por essas notas**: nos 7 pedidos que esperam resposta do suporte, elas só têm a cobrança.
- **A conta que sai daqui** (depois da prova do dinheiro): a venda é o que o cliente paga (o dono, 26/12: "Tem q ser o q o cliente paga de verdade"); a parte da LOJA (`desconto_loja`) nunca volta e
  hoje fica fora da conta, então a margem sai alta; a parte do Magalu entra como abatimento da comissão, e não some da margem.
- **As outras notas de serviço:** a coparticipação é o frete da loja nas entregas do mês, ao centavo. As duas de entrega (custo + comissão) somam o frete que o COMPRADOR pagou e fica com o Magalu: não é
  custo da loja. O MDR não está em nenhuma delas.
- **O `repasse` que sai da API parece tirar o desconto da loja duas vezes** (visto em vendas de setembro e dezembro): não usar em margem até ver as linhas cruas.

### O frete que a API ainda não disse não é zero (25/12/2026)

O pedido que traz só o frete do comprador (`SHIPPING_COST`), sem a linha da coparticipação (`SHIPPING_SHARE`), era gravado como frete ZERO e "real". Contra o relatório do
portal: das 11 vendas de dezembro da AMBTotal assim, 10 tinham coparticipação (a linha chega até uns 15 dias depois da compra), e das 9 já fechadas da Girassol, 3 (nessas a
linha não chegou nunca). Agora fica como "não se sabe" e o frete é o previsto, marcado como estimado; quem confirma o zero é o relatório. O zero antigo da API não segura o
relatório nem a leitura nova, e o ano é baixado de novo uma vez (`COFRE_HISTORICO`).

### A modalidade de entrega decide o frete (25/12/2026: 178 de 178 vendas da AMBTotal, novembro e dezembro)

O arquivo dos PACOTES do relatório diz a "Modalidade de entrega" (e o "Entregue em"). Com ela, a regra acerta todas: **Agência Magalu** = a tabela oficial × o nível do mês (4%
abaixo de R$ 79) · **Fulfillment** = 25% da tabela (3% abaixo de R$ 79) · **VAPT** = zero. O previsto de hoje conta tudo como Agência e por isso erra onde a loja usa o Full.
Falta saber se o pedido na API diz a modalidade.

## 4. O cofre — onde o financeiro de cada pedido fica guardado (25/12/2026)

O dono: "nao tem como baixar esses dados e salvar tb em algum lugar? senao fica fazendo backfill baixando infinito.
basta baixar 1 x e pronto … se outra conversa precisar desses dados, fica tudo num banco, e criar tb uma rotina de
sempre baixar e armazenar".

- **O que é:** um registro por pedido, por empresa — serviços, tarifa fixa, coparticipação, repasse, devolução, o dia
  da compra, se foi liquidado e de onde veio (`api` ou `relatorio`). Só valores: nenhum dado de cliente.
  A peça é `lib/magalu-financeiro-cofre.js`; o arquivo é `<MAGALU_DATA_DIR>/financeiro/<empresa>.json` (o disco do
  servidor, que tem backup diário).
- **Quem enche** (`magalu-oauth`): a coleta da API financeira (janelas de 15 dias pela data da compra, de 05/05/2026
  em diante), a carga dos relatórios do portal que estiverem no disco (`<MAGALU_DATA_DIR>/carga/`; o da Girassol de
  jan–nov/2026 já entrou no cofre em 25/12, 457 pedidos, e o cofre não precisa mais do arquivo) e a rotina diária das 03:40 (a 1ª vez o histórico inteiro; depois os últimos 60 dias — a
  entrega e a devolução chegam depois da compra).
- **Quem vence:** liquidado não é desfeito por prévia; entre dois liquidados a API vence o relatório.
- **Como consultar** (admin; cole só o resultado, nunca a URL com a chave):
  - `/magalu/financeiro-cofre?empresa=girassol` — o que tem guardado: total, por fonte, por mês, e a coleta em curso;
  - `/magalu/financeiro-cofre?empresa=girassol&code=NÚMERO_DO_PEDIDO` — o registro de um pedido;
  - `/magalu/financeiro-coletar?empresa=girassol` — dispara a coleta agora (com `&de=&ate=`, só aquele período).
- **Sem o arquivo da carga o cofre sobe normal:** o que já entrou fica no disco (que está no backup diário, cifrado); num disco
  vazio, a API devolve de 05/05/2026 em diante, e o que é de antes volta pelo backup ou subindo o relatório de novo.
- **Relatório novo** (GOOD, AMBTotal, ou um mês que a API não tem): o dono sobe no **Financeiro** da empresa (`<prefixo>/financas`).
  O cofre lê de lá sozinho: o zip do portal, inteiro. NUNCA pelo repositório.

## 5. O que falta (a fila do conserto)

1. ✅ O motor (`lib/magalu-cobrancas.js`) e esta página (#1733).
2. ✅ A leitura da API financeira: a coparticipação é `SHIPPING_SHARE`, o repasse não desconta o frete do comprador, o
   banco de frete por SKU recomeça (#1741).
3. ✅ O cofre e a rotina que o enche (seção 4).
4. ✅ O histórico (o backfill) lê o cofre em vez da taxa e do frete do Bling (`lib/checkout/magalu-cobrado.js`, 25/12/2026), e os leitores aceitam
   o frete zero confirmado (`frete_fonte` real).
5. ✅ O ACERTO das linhas já gravadas, direto pelo cofre (`lib/checkout/magalu-historico-acerto.js`): `<prefixo>/magalu-caca?de=&ate=&acertar=ver`
   mostra o antes e o depois sem gravar; `acertar=gravar` grava; de madrugada roda sozinho, desde 1º de janeiro do ano passado. Não mexe em pedido fora do cofre,
   cancelado ou com devolução. O antes de cada linha fica em `_magalu-acerto-antes.jsonl`, na pasta do checkout da empresa.
   Tira também o **pedido contado duas vezes**: a caça gravava a venda da noite no dia UTC (`MG-<código>`) e o Bling no dia de Brasília.
   Pra não voltar (25/12): a caça pergunta ao histórico 60 dias pra cada lado, a troca do período tira a cópia que ficou fora dele, e o vigia da
   madrugada confere 60 dias de todos os canais (`lib/checkout/vigia-vendas.js`; o ano: `<prefixo>/vigia-vendas?conferir=ver&de=&ate=`).
   Falta o dono rodar o ano de cada empresa (o de antes de 60 dias).
6. ✅ A venda que ainda não está no cofre usa a regra no histórico: percentual e tarifa por unidade medidos na loja, frete previsto pela tabela
   oficial × nível do mês — tudo marcado como estimado. Falta a TARIFA na venda do DIA que a API ainda não conhece (`lib/checkout/vendas-dia.js`).
7. GOOD e AMBTotal: o relatório e a tela de Condições comerciais de cada uma. Em dez/2026, as 73 vendas da AMBTotal
   estavam todas com a comissão "estimada".
8. ✅ O frete PREVISTO do dashboard pela tabela oficial e pelo nível MEDIDO nas vendas, uma regra só nos quatro lugares
   (`lib/checkout/magalu-frete-pacote.js`, 25/12/2026). O nível salvo no ⚙️ só vale na loja sem venda que o mostre; sem nenhum dos dois, sem
   desconto. A faixa de peso é a do último frete real de uma unidade do produto e, sem ele, a do cadastro do Bling. O previsto que já foi GRAVADO
   no histórico pela regra velha fica até os itens 4 e 5. Falta a tela do ⚙️ dizer o nível medido (a rota `config-frete-magalu` já o devolve em `medido`).
9. ✅ O cofre lê o relatório do Magalu direto do Financeiro (`lib/magalu-relatorio-portal.js`, 25/12/2026), e qualquer conversa consulta (`vendas_magalu`, no conector de
   leitura). Falta achar por que parte dos pedidos da AMBTotal não fecha a conta do relatório.

## 6. Como conferir de novo

Baixe o Relatório de vendas do mês no portal, tire as colunas de comprador, e compare pedido a pedido com o
`pedidos_do_periodo` do conector de leitura (canal `magalu`): tarifa do dashboard × (serviços + tarifa fixa) e frete do
dashboard × coparticipação. O relatório fica FORA do repositório (no Financeiro);
aqui entram só a regra que mudou, as contagens e casos inventados que a exercitem.
