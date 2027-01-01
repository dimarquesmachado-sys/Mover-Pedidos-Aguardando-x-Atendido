# As tarifas de todos os marketplaces — o que cada um cobra e onde consultar

O dono, 25/12/2026: "não seria legal ter um documento só de tarifas taxas comissões etc de todos marketplaces pra sempre consultar entre as
conversas? se o DRE precisar ver algo, onde ele consulta? se a conversa dos agentes vendedores precisar checar tb, daonde ele tira a
referência dele pra saber se deu lucro ou não? … ou vem tudo do dashboard, e aqui q vem o motor?"

**É a referência de qualquer conversa.** Mudou uma tarifa: muda-se a regra no código, com a data e a fonte, e este documento (as tabelas marcadas
"do código" se refazem com `node scripts/gera-tarifas-marketplaces.js`; um teste acusa o documento atrasado).

## 1. Duas perguntas, dois lugares

| A pergunta | De onde vem | Quem usa |
|---|---|---|
| **A venda deu lucro?** (já aconteceu) | O **histórico de vendas** (`vendas_historico`), que o dashboard mostra: comissão e frete que o marketplace cobrou daquele pedido. Pelo conector: `pedidos_do_periodo` e `resumo_periodo`. | DRE, agentes (pra avaliar o resultado), dashboard |
| **Vai dar lucro a este preço?** (antes de vender) | A **regra da tarifa**, no preço: `GET <prefixo>/margem-do-produto` (`lib/margem-do-produto.js`), a mesma calculadora da Esteira. O caminho de volta, do lucro pro preço: `GET <prefixo>/preco-pela-margem` (`lib/preco-pela-margem.js`). | agentes (pra propor preço), Esteira |

**As regras da casa**
1. **Ninguém recalcula por fora.** DRE e agentes leem o realizado do histórico; não aplicam percentual em cima do faturamento.
2. **Olhe a fonte do número**: cada linha do histórico diz `real` (o marketplace cobrou), `estimado` (completado por uma regra) ou `ausente` (não se
   sabe). Lucro que decide alguma coisa sai de linha `real`.
3. **Margem nunca por média**: tipo do anúncio, categoria, preço e peso daquele produto.
4. **"Não sei" não vira zero.** Falta uma parcela, não há margem.

### Onde o realizado pede cuidado (revisto em 01/01/2027)
- **Magalu**: o histórico **já lê o cofre** (`lib/magalu-financeiro-cofre.js`): a comissão e o frete de cada pedido são os que o Magalu cobrou, e a rotina da
  madrugada acerta as linhas antigas (`docs/MAGALU-COBRANCAS.md`, seção 5). Pode ser usado, com a regra nº 2 acima: o pedido que o Magalu ainda não
  fechou fica `estimado` até fechar. Ficam fora do acerto o pedido que não está no cofre, o cancelado e o com devolução.
  (O aviso de 25/12/2026, "não use o histórico do Magalu", era de antes dessa leitura.)

## 2. O que cada um cobra

Em todos, fora desta conta: Ads, afiliado, cupom e campanha da loja, devolução.

### Mercado Livre — `docs/ML-COBRANCAS.md`
- **Comissão**: por categoria e tipo — Clássico 10% a 14%, Premium 15% a 19%. **Não há percentual escrito no código**: pergunta-se ao próprio ML, no preço
  (`listing_prices`, `lib/ml-margem-no-preco.js`).
- **Custo dos Envios** (Full, Coleta, Agências): peso × faixa de preço × reputação, na tabela oficial (`lib/ml-custo-envios.js`). Sobe de degrau em R$ 79.
- **Flex**: a loja paga o motoboy (seção 3), a tarifa fixa por unidade abaixo de R$ 79 (R$ 6,25 até 18,99 · R$ 6,65 até 48,99 · R$ 7,75 até 78,99), e recebe o
  repasse do ML.
- **Mais de uma unidade**: a venda comum paga o envio × a quantidade; a do **preço de atacado**, UM envio, pelo valor e pelo peso totais (`lib/ml-margem-atacado.js`).
- **Do período, não da venda**: Ads, armazenagem do Full, Minha página.

### Shopee
<!-- do código: shopee -->
Desde 01/10/2026. Fonte: Shopee — Política de Comissão para vendedores CNPJ e CPF (seller.shopee.com.br/edu/article/26839). Conferida: 139 de 159 pedidos de um SKU da AMBTotal (01 a 20/12/2026) ao centavo.

| Preço do item | Comissão | Fixo por item |
|---|---|---|
| até R$ 79,99 | 20% | R$ 4,50 |
| de R$ 80,00 a R$ 99,99 | 14% | R$ 16,00 |
| de R$ 100,00 a R$ 199,99 | 14% | R$ 20,00 |
| de R$ 200,00 em diante | 14% | R$ 26,00 |

Abaixo de R$ 9,00, o fixo é metade do preço. Mais R$ 0,49 por pedido do seguro de envio, só na loja que o contratou.
<!-- fim: shopee -->

O envio pela Shopee não é cobrado da loja. Regra: `lib/tarifa-canal-regra.js`. Realizado: o repasse (`lib/shopee-escrow.js`).

### TikTok Shop
<!-- do código: tiktok -->
Desde 15/07/2026. Fonte: TikTok Shop — Comissões e taxas (seller.tiktok.com/br), tabela desde 15/07/2026. Conferida: 9 de 11 vendas com tarifa real da AMBTotal (01 a 20/12/2026) ao centavo.

| Preço do item | Comissão | Fixo por item |
|---|---|---|
| até R$ 49,99 | 10% | R$ 4,00 |
| de R$ 50,00 em diante | 6% | R$ 6,00 |

Mais 6% do programa de envio.
<!-- fim: tiktok -->

Regra: `lib/tarifa-canal-regra.js`. Realizado: `lib/tiktok-financeiro.js`.

### Magalu — `docs/MAGALU-COBRANCAS.md`
- **Comissão**: o percentual do contrato de cada empresa, sobre o preço cheio (na Girassol, 14,80%). A calculadora mede nas vendas da loja.
- **Tarifa por item**: R$ 5,00 ou R$ 5,50, pela categoria no Magalu.
- **Coparticipação de frete, item abaixo de R$ 79**: 4% do preço (3% no Full).
- **Full**: a armazenagem e o manuseio estão grátis até dezembro de 2026; a tabela que passa a valer está em `docs/MAGALU-COBRANCAS.md`.
- **Coparticipação de frete, de R$ 79 pra cima**: pelo peso, o maior entre o real e o cubado (cm³ ÷ 1.000.000 × 167). A loja com despacho no prazo acima
  de 97% paga metade. No Full, 25% do valor cheio até R$ 199 e 30% acima.

<!-- do código: magalu -->
Desde 01/07/2026, o valor cheio (a loja com o desconto do mês paga a metade):

| Peso considerado | Item de R$ 79 a R$ 199 | Item acima de R$ 199 |
|---|---|---|
| até 500 g | R$ 35,90 | R$ 38,90 |
| de 500 g a 1 kg | R$ 40,90 | R$ 44,90 |
| de 1 kg a 2 kg | R$ 42,90 | R$ 46,90 |
| de 2 kg a 5 kg | R$ 50,90 | R$ 54,90 |
| de 5 kg a 9 kg | R$ 77,90 | R$ 84,90 |
| de 9 kg a 13 kg | R$ 98,90 | R$ 106,90 |
| de 13 kg a 17 kg | R$ 111,90 | R$ 120,90 |
| de 17 kg a 23 kg | R$ 134,90 | R$ 145,90 |
| de 23 kg a 30 kg | R$ 148,90 | R$ 160,90 |
| de 30 kg a 40 kg | R$ 159,90 | R$ 172,90 |
| de 40 kg a 50 kg | R$ 189,90 | R$ 205,90 |
| de 50 kg a 60 kg | R$ 197,90 | R$ 213,90 |
| de 60 kg a 70 kg | R$ 206,90 | R$ 223,90 |
| de 70 kg a 80 kg | R$ 215,90 | R$ 233,90 |
| de 80 kg a 90 kg | R$ 225,90 | R$ 243,90 |
| de 90 kg a 100 kg | R$ 235,90 | R$ 254,90 |
| de 100 kg a 110 kg | R$ 245,90 | R$ 265,90 |
| de 110 kg a 120 kg | R$ 256,90 | R$ 277,90 |
| de 120 kg a 130 kg | R$ 267,90 | R$ 289,90 |
| de 130 kg a 140 kg | R$ 279,90 | R$ 302,90 |
| de 140 kg a 150 kg | R$ 291,90 | R$ 315,90 |
| de 150 kg a 160 kg | R$ 304,90 | R$ 329,90 |
| de 160 kg a 170 kg | R$ 317,90 | R$ 343,90 |
| de 170 kg a 180 kg | R$ 331,90 | R$ 358,90 |
| de 180 kg a 190 kg | R$ 345,90 | R$ 373,90 |
| de 190 kg a 200 kg | R$ 360,90 | R$ 389,90 |
| acima de 200 kg | R$ 375,90 | R$ 405,90 |
<!-- fim: magalu -->

Fonte: https://universo.magalu.com/blog/artigo/mudancapoliticacoparticipacao. Regra: `lib/magalu-cobrancas.js` e `lib/magalu-margem.js`.

### Amazon
Fonte: as páginas oficiais que o dono mandou em 25/12/2026: comissões (https://sellercentral.amazon.com.br/help/hub/reference/200336920), Vantagens
(https://venda.amazon.com.br/precos), DBA (https://sellercentral.amazon.com.br/help/hub/reference/201382050) e FBA (https://venda.amazon.com.br/cresca/fba).

- **DBA** (Delivery by Amazon): a gente embala, a Amazon entrega. **FBA**: a peça fica no armazém dela, que embala e entrega (é o Full).
- **Peso considerado**: o maior entre o real e o cúbico (cm³ ÷ 6.000), mais 20 g da embalagem. O destino do comprador não muda o frete. As tarifas já têm imposto.
- **Limite**: 22 kg no FBA. No DBA a página fala em 30 kg e a ajuda do Seller Central em 22 kg.
- **A comissão incide sobre tudo que o comprador paga**, o frete dele incluído.
- **Devolução**: a Amazon devolve a comissão menos 20% dela (no máximo R$ 10,00). Plano Profissional: R$ 19,00 por mês, sem taxa por item.
- **Conferida nas vendas**: das 193 vendas da GOOD e da Girassol de 24/09 a 25/12/2026, as 183 fora do FBA pagaram 11% ou 12% do produto, como a tabela. As 10 do FBA variaram de
  10,8% a 14%, sem explicação. **Ainda não conferidos**: DBA, FBA e Vantagens, porque o histórico só tem a comissão. Pra conferir: em Pedidos › Gerenciar
  pedidos › Enviados, o detalhe do pedido mostra a tarifa.
- **Desde quando vale o frete**: a tabela que a Amazon publicou pra 01/08/2025 (https://manuals.plus/m/e84cc84cc09545b445eb717175563b001722df6f4a309d8fb370f06fb7afdfd9) tem os mesmos valores
  das páginas lidas em 25/12/2026. Vale pro ano de 2026 inteiro.
- **No histórico** (27/12/2026, `lib/checkout/amazon-frete.js`): o frete é o desta tabela, "estimado". O que o Bling traz como frete na Amazon é o que o **comprador** pagou (25 de 25: nota menos produtos)
  e não é custo da loja. De R$ 79 pra cima precisa do peso e da medida no cadastro do Bling; sem eles a venda fica fora do lucro. O Vantagens não entra: não se sabe se foi cobrado.
- **Categoria**: a calculadora parte da categoria do Mercado Livre (`lib/amazon-margem.js`), por isso a conta sai com ≈.

<!-- do código: amazon -->
**Comissão**, desde 31/10/2026, no mínimo R$ 1,00 por item:

| Categoria na Amazon | Comissão |
|---|---|
| Comidas e bebidas | 10% |
| Pneus e rodas | 10% |
| TV, áudio e cinema em casa | 10% |
| Ar-condicionado | 11% |
| Bebidas alcoólicas | 11% |
| Câmera e fotografia | 11% |
| Celulares | 11% |
| Eletrodomésticos de linha branca | 11% |
| Ferramentas e Construção | 11% |
| Videogames e consoles | 11% |
| Brinquedos e jogos | 12% |
| Casa e cozinha | 12% |
| Eletroportáteis de cuidado pessoal | 12% |
| Esportes, aventura e lazer | 12% |
| Indústria e Ciência | 12% |
| Instrumentos musicais e acessórios | 12% |
| Jardim e Piscina | 12% |
| PC | 12% |
| Peças e acessórios automotivos | 12% |
| Produtos para animais de estimação | 12% |
| Produtos para bebês | 12% |
| Saúde e cuidados pessoais | 12% |
| Beleza | 13% |
| Eletrônicos portáteis | 13% |
| Papelaria e Escritório | 13% |
| Relógios | 13% |
| Bagagem e acessórios de viagem | 14% |
| Beleza de luxo | 14% |
| Calçados, bolsas e óculos escuros | 14% |
| Joias | 14% |
| Roupas e acessórios | 14% |
| Acessórios para eletrônicos e para PC | 15% até R$ 100,00, e 10% do que passa |
| Demais categorias | 15% |
| Livros, música, vídeo e DVD | 15% |
| Móveis | 15% até R$ 200,00, e 10% do que passa |

**Amazon Vantagens**: 2,5% no plano completo ou 1,5% com uma coisa só (parcelado ou Pix). De R$ 40 a R$ 10.000, a Amazon põe o produto no plano completo sozinha.

**Frete de item abaixo de R$ 79** (por unidade, sem peso):

| Preço do item | DBA | FBA |
|---|---|---|
| até R$ 29,99 | R$ 4,50 | R$ 5,65 |
| de R$ 30,00 a R$ 49,99 | R$ 6,50 | R$ 5,85 |
| de R$ 50,00 a R$ 78,99 | R$ 6,75 | R$ 6,05 |

**DBA de R$ 79 a R$ 199,99** (igual em qualquer origem):

| Peso considerado | R$ 79 a 99,99 | R$ 100 a 119,99 | R$ 120 a 149,99 | R$ 150 a 199,99 |
|---|---|---|---|---|
| até 250 g | R$ 11,95 | R$ 13,95 | R$ 15,95 | R$ 17,95 |
| de 250 g a 500 g | R$ 12,85 | R$ 15,00 | R$ 17,15 | R$ 19,30 |
| de 500 g a 1 kg | R$ 13,45 | R$ 15,70 | R$ 17,95 | R$ 20,20 |
| de 1 kg a 2 kg | R$ 14,00 | R$ 16,35 | R$ 18,75 | R$ 21,10 |
| de 2 kg a 3 kg | R$ 14,95 | R$ 17,45 | R$ 19,95 | R$ 22,40 |
| de 3 kg a 4 kg | R$ 16,15 | R$ 18,85 | R$ 21,55 | R$ 24,20 |
| de 4 kg a 5 kg | R$ 17,00 | R$ 19,90 | R$ 22,75 | R$ 25,60 |
| de 5 kg a 6 kg | R$ 25,00 | R$ 30,00 | R$ 34,00 | R$ 38,00 |
| de 6 kg a 7 kg | R$ 26,00 | R$ 31,00 | R$ 35,00 | R$ 39,00 |
| de 7 kg a 8 kg | R$ 27,00 | R$ 32,00 | R$ 36,00 | R$ 40,00 |
| de 8 kg a 9 kg | R$ 28,00 | R$ 33,00 | R$ 37,00 | R$ 41,00 |
| de 9 kg a 10 kg | R$ 39,50 | R$ 46,00 | R$ 52,75 | R$ 59,00 |
| cada kg a mais | R$ 3,05 | R$ 3,05 | R$ 3,05 | R$ 3,50 |

**DBA de R$ 200 pra cima** (pela origem; o nosso galpão é "Interior do Sul e Sudeste"):

| Peso considerado | SP Capital | Outras capitais do Sul e Sudeste | Interior do Sul e Sudeste | Centro-Oeste, Norte e Nordeste |
|---|---|---|---|---|
| até 250 g | R$ 19,95 | R$ 19,95 | R$ 20,45 | R$ 20,45 |
| de 250 g a 500 g | R$ 20,45 | R$ 20,45 | R$ 20,95 | R$ 20,95 |
| de 500 g a 1 kg | R$ 21,45 | R$ 21,45 | R$ 21,95 | R$ 21,95 |
| de 1 kg a 2 kg | R$ 22,95 | R$ 22,95 | R$ 23,45 | R$ 23,45 |
| de 2 kg a 3 kg | R$ 23,95 | R$ 23,95 | R$ 24,45 | R$ 24,45 |
| de 3 kg a 4 kg | R$ 25,95 | R$ 25,95 | R$ 25,95 | R$ 25,95 |
| de 4 kg a 5 kg | R$ 27,95 | R$ 27,95 | R$ 27,95 | R$ 27,95 |
| de 5 kg a 6 kg | R$ 36,95 | R$ 36,95 | R$ 36,95 | R$ 36,95 |
| de 6 kg a 7 kg | R$ 39,45 | R$ 39,45 | R$ 39,45 | R$ 39,45 |
| de 7 kg a 8 kg | R$ 40,45 | R$ 40,45 | R$ 40,45 | R$ 40,45 |
| de 8 kg a 9 kg | R$ 45,45 | R$ 46,95 | R$ 46,95 | R$ 46,95 |
| de 9 kg a 10 kg | R$ 59,95 | R$ 61,45 | R$ 65,95 | R$ 65,95 |
| cada kg a mais | R$ 4,00 | R$ 4,00 | R$ 4,00 | R$ 4,00 |

**FBA de R$ 79 pra cima**:

| Peso considerado | R$ 79 a 99,99 | R$ 100 a 119,99 | R$ 120 a 149,99 | R$ 150 a 199,99 | R$ 200 ou mais |
|---|---|---|---|---|---|
| até 100 g | R$ 10,05 | R$ 12,05 | R$ 14,05 | R$ 15,05 | R$ 15,55 |
| de 100 g a 200 g | R$ 10,45 | R$ 12,45 | R$ 14,45 | R$ 15,45 | R$ 16,05 |
| de 200 g a 300 g | R$ 10,95 | R$ 12,95 | R$ 14,95 | R$ 15,95 | R$ 16,55 |
| de 300 g a 400 g | R$ 11,45 | R$ 13,45 | R$ 15,45 | R$ 16,95 | R$ 17,15 |
| de 400 g a 500 g | R$ 11,95 | R$ 13,95 | R$ 15,95 | R$ 17,05 | R$ 17,85 |
| de 500 g a 750 g | R$ 12,05 | R$ 14,05 | R$ 16,05 | R$ 18,45 | R$ 18,55 |
| de 750 g a 1 kg | R$ 12,45 | R$ 14,45 | R$ 16,45 | R$ 19,05 | R$ 19,25 |
| de 1 kg a 1,5 kg | R$ 12,95 | R$ 14,95 | R$ 16,95 | R$ 19,45 | R$ 20,35 |
| de 1,5 kg a 2 kg | R$ 13,05 | R$ 15,05 | R$ 17,05 | R$ 19,95 | R$ 21,35 |
| de 2 kg a 3 kg | R$ 14,05 | R$ 16,05 | R$ 18,05 | R$ 20,05 | R$ 22,35 |
| de 3 kg a 4 kg | R$ 15,05 | R$ 17,05 | R$ 19,05 | R$ 21,95 | R$ 23,35 |
| de 4 kg a 5 kg | R$ 16,05 | R$ 18,05 | R$ 20,05 | R$ 22,95 | R$ 24,35 |
| de 5 kg a 6 kg | R$ 24,05 | R$ 27,05 | R$ 29,05 | R$ 30,05 | R$ 30,35 |
| de 6 kg a 7 kg | R$ 25,05 | R$ 28,05 | R$ 30,05 | R$ 31,05 | R$ 33,35 |
| de 7 kg a 8 kg | R$ 26,05 | R$ 29,05 | R$ 31,05 | R$ 32,05 | R$ 35,35 |
| de 8 kg a 9 kg | R$ 27,05 | R$ 30,05 | R$ 32,05 | R$ 33,05 | R$ 37,35 |
| de 9 kg a 10 kg | R$ 35,05 | R$ 40,05 | R$ 46,05 | R$ 51,05 | R$ 51,35 |
| cada kg a mais | R$ 3,05 | R$ 3,05 | R$ 3,05 | R$ 3,50 | R$ 3,50 |

**Armazenagem do FBA**: R$ 75,00 por m³ por mês (caixa de menos de 10.000 cm³) ou R$ 37,50 (maior). Depois de 365 dias, mais R$ 525,00 por m³.
<!-- fim: amazon -->

Regra: `lib/amazon-cobrancas.js`. O plano do Vantagens de cada empresa: `lib/checkout/config-empresa.js` (`amazonVantagens`; hoje ninguém disse, então vale o que a Amazon liga sozinha).

### Leroy Merlin
Conferida em 27/12/2026 no portal (Mirakl), que o dono abriu: um ciclo de pagamento inteiro (Contabilidade › Transações) e a tela da comissão de dois pedidos.

| no extrato | valor |
|---|---|
| valor do pedido | R$ 395,80 |
| valor do envio (o comprador pagou) | + R$ 106,26 |
| comissão: 18% de R$ 502,06 | − R$ 90,37 |
| assinatura do mês | − R$ 49,00 |
| **pago à loja** | **R$ 362,69** |

- **Comissão**: 18% de **produtos + frete** ("base total comissionável"). O Bling traz só os 18% dos produtos: no pedido de R$ 376,02 + R$ 52,08 ele diz R$ 67,68 e a Leroy
  cobrou R$ 77,06. Desde janeiro de 2026, +1,5% na Venda Assistida.
- **Frete**: a Leroy repassa o que o comprador pagou; quem contrata e paga a etiqueta é a loja (Melhor Envio, pelo Bling). O custo é a etiqueta menos o frete repassado, e pode dar
  negativo (sobrou).
- **Mensalidade**: R$ 49,00, descontada no repasse. É por mês, não por venda: não entra na margem do pedido.
- **Repasse**: dia 20 (pedidos recebidos de 10 a 24) e dia 5 (de 25 a 9), pela página oficial (https://www.leroymerlin.com.br/faq-marketplace, lida em 27/12/2026).

No histórico: `lib/checkout/etiqueta-frete-bling.js`. A calculadora ainda não tem a Leroy: o frete depende da etiqueta, e não há tabela dele.

### SHEIN e Madeira Madeira — sem regra conferida
A calculadora não dá margem nesses: falta a tabela oficial de cada um. **Não use percentual de internet**: peça ao dono a página do portal, confira
com vendas reais e só então escreva a regra.

**No histórico e no dashboard, a Madeira Madeira tem conta** (`lib/checkout/madeira-comissao.js`, a tabela que o dono colou em 19/12): o percentual do grupo do
produto + R$ 5,00 do Madeira Envios por pedido, sem outro frete. O Bling traz só o percentual (27/12: 17,6% exatos em 89 de 89 pedidos da GOOD), então os
R$ 5,00 entram por cima. O pedido pesado (R$ 15,00) espera o critério do dono.

### Os degraus de preço: onde subir o preço dá MENOS lucro (27/12/2026)

O caso: o agente vendedor propôs subir um produto de R$ 77 pra R$ 84,90 no Mercado Livre sem ver que passar de R$ 79 troca o frete. O dono: "desconsiderou q ia entrar o frete
grátis, obrigatório ao vendedor … e ia matar minha margem". **Quem propõe preço (agente, grade, promoção, pessoa) compara a sobra dos dois lados do degrau**, no peso do produto.

**Quem dá o frete no Mercado Livre** (`docs/ML-COBRANCAS.md`):

| Preço do item | Pro comprador | Pra loja, na Coleta e no Full |
|---|---|---|
| até R$ 18,99 | paga o frete (grátis se o carrinho passar de R$ 19) | paga o envio mesmo assim, no máximo metade do preço |
| R$ 19 a R$ 78,99 | grátis padrão, automático | paga o envio da tabela (o de R$ 49 em diante é um pouco maior) |
| R$ 79 em diante | grátis rápido, **obrigatório** | paga o envio da coluna de cima: quanto mais pesado, maior o pulo |

No **Flex** o degrau quase some: de R$ 79 em diante a loja deixa de pagar o custo fixo por unidade e deixa de receber o repasse inteiro (vem 10%). O **TikTok** não tem degrau: em R$ 50 as
duas faixas dão a mesma taxa. Valores de busca na internet costumam estar velhos (R$ 6,55 e R$ 7,75 até 300 g); os da tabela bateram com as vendas de outubro a dezembro de 2026
(R$ 6,85 em 210 vendas, R$ 8,15 a R$ 9,15 em 208, R$ 12,95 em 8).

<!-- do código: degraus -->
A conta: imposto de 10%, um item. O número é o **menor preço que sobra tanto quanto parar um centavo antes do degrau**; entre o degrau e ele, subir o preço dá MENOS lucro.

**Mercado Livre** (Coleta e Full, reputação verde, categoria comum, Clássico a 11,5%):

| Peso | Envio em R$ 78,99 | Envio em R$ 79,00 | Passou de R$ 79 | Passou de R$ 100 | Passou de R$ 120 | Passou de R$ 150 | Passou de R$ 200 |
|---|---|---|---|---|---|---|---|
| até 300 g | R$ 8,15 | R$ 12,95 | R$ 85,20 | R$ 102,60 | R$ 122,60 | R$ 152,70 | R$ 203,30 |
| até 1 kg | R$ 8,45 | R$ 14,45 | R$ 86,70 | R$ 103,10 | R$ 122,80 | R$ 153,00 | R$ 204,00 |
| até 2 kg | R$ 8,75 | R$ 15,05 | R$ 87,10 | R$ 103,30 | R$ 122,80 | R$ 153,10 | R$ 204,20 |
| até 5 kg | R$ 10,25 | R$ 19,75 | R$ 91,10 | R$ 104,00 | R$ 124,10 | R$ 154,10 | R$ 204,10 |
| até 10 kg | R$ 10,85 | R$ 38,25 | R$ 131,40 | R$ 108,70 | R$ 128,80 | R$ 158,70 | R$ 209,10 |
| até 20 kg | R$ 12,05 | R$ 55,15 | R$ 169,10 | R$ 123,50 | R$ 131,80 | R$ 161,80 | R$ 211,80 |

**Magalu** (comissão de 14,8%; até R$ 78,99 a coparticipação é 4% do preço, uns R$ 3,16):

| Peso | Frete em R$ 79,00 | Passou de R$ 79 | Com o desconto do mês: frete | Passou de R$ 79 |
|---|---|---|---|---|
| até 300 g | R$ 35,90 | R$ 122,60 | R$ 17,95 | R$ 98,70 |
| até 1 kg | R$ 40,90 | R$ 129,20 | R$ 20,45 | R$ 102,00 |
| até 2 kg | R$ 42,90 | R$ 131,90 | R$ 21,45 | R$ 103,40 |
| até 5 kg | R$ 50,90 | R$ 142,50 | R$ 25,45 | R$ 108,70 |
| até 10 kg | R$ 98,90 | R$ 217,00 | R$ 49,45 | R$ 140,60 |
| até 20 kg | R$ 134,90 | R$ 268,80 | R$ 67,45 | R$ 164,50 |

**Shopee** (não cobra frete; o que pula é o fixo por item):

| Passou de R$ 80 | Passou de R$ 100 | Passou de R$ 200 |
|---|---|---|
| R$ 88,80 | R$ 105,30 | R$ 207,90 |

**Amazon** (DBA, comissão de 15%, sem o Vantagens):

| Peso | Passou de R$ 79 | Passou de R$ 100 | Passou de R$ 120 | Passou de R$ 150 | Passou de R$ 200 |
|---|---|---|---|---|---|
| até 300 g | R$ 87,20 | R$ 102,90 | R$ 122,90 | R$ 152,90 | R$ 202,20 |
| até 1 kg | R$ 88,00 | R$ 103,00 | R$ 123,00 | R$ 153,00 | R$ 202,40 |
| até 2 kg | R$ 88,70 | R$ 103,20 | R$ 123,20 | R$ 153,20 | R$ 203,20 |
| até 5 kg | R$ 92,70 | R$ 103,90 | R$ 123,80 | R$ 153,80 | R$ 203,20 |
| até 10 kg | R$ 140,40 | R$ 108,70 | R$ 129,00 | R$ 158,40 | R$ 209,30 |
| até 20 kg | R$ 211,30 | R$ 108,70 | R$ 129,00 | R$ 164,40 | R$ 216,00 |
<!-- fim: degraus -->

## 3. O que é nosso, em qualquer marketplace

| Custo | De onde vem |
|---|---|
| **Produto** | o custo vigente no dia da venda (`lib/custo.js`); sem ele, o do cadastro do Bling |
| **Imposto** | a alíquota do mês da empresa, no `_config-fiscal.json` (⚙️ do dashboard). Mês ainda sem alíquota: a calculadora usa a do último lançado e diz qual. **No Lucro Presumido** (a Girassol desde 01/01/2027) o imposto é o do estado do cliente: na venda feita, o dele (`lib/checkout/imposto-da-venda`); na calculadora, a média dos estados pra onde a loja vendeu em 90 dias e, no Flex, o de SP (`lib/checkout/imposto-medio`) |
| **Motoboy do Flex (Mercado Livre)** | R$ 12,00 por entrega (o dono, 23/12/2026); o valor de cada empresa fica na ⚙️ do dashboard |
| **Motoboy da Entrega Direta (Shopee)** | R$ 9,00 por entrega (o dono, 23/12/2026). A Shopee devolve **R$ 8,00** por entrega: das 352 vendas com motoboy vistas em nov e dez/2026 nas três empresas, 333 ficaram com R$ 1,00 de frete, em todas as faixas de preço |
| **Motoboy do envio próprio (Magalu)** | R$ 12,00 por entrega (o dono, 25/12/2026); na ⚙️ tem campo próprio. Na venda por Vapt ele não cobra frete. **O Magalu reembolsa** na entrega no prazo e confirmada: pacote com produto de até R$ 79, R$ 9,90 (até 5 km), R$ 14,90 (5 a 10 km) ou R$ 16,90 (mais de 10 km); só com produtos acima de R$ 79, R$ 4,90. Cai na Carteira Magalu 10 dias depois (https://magaluentregas.com.br/servicos/entrega-vapt; `docs/MAGALU-COBRANCAS.md`) |

## 4. Como conferir uma regra nova
1. A página oficial (print ou texto do dono), com o endereço e a data.
2. Vendas reais: a regra tem que dar o valor cobrado ao centavo. Escreva quantas bateram.
3. A regra entra com **vigência**; a antiga fica, porque venda passada se confere com a regra do dia dela.
4. O repositório é público: nenhum relatório real nem dado de comprador aqui. Os arquivos reais ficam no repositório privado
   `DMM-Arquivos-Compartilhados`.
