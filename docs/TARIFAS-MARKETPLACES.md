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

### Onde o realizado ainda não é confiável (25/12/2026)
- **Magalu**: o histórico da Girassol tem a tarifa e o frete errados na maioria dos pedidos do ano (`docs/MAGALU-COBRANCAS.md`, seção 3). O certo, pedido a
  pedido, está no **cofre** (`lib/magalu-financeiro-cofre.js`, rota `/magalu/financeiro-cofre`). Até o histórico ler o cofre (a fila está
  no fim daquele documento), não use o histórico do Magalu pra decidir preço nem pra fechar DRE.

## 2. O que cada um cobra

Em todos, fora desta conta: Ads, afiliado, cupom e campanha da loja, devolução.

### Mercado Livre — `docs/ML-COBRANCAS.md`
- **Comissão**: por categoria e tipo — Clássico 10% a 14%, Premium 15% a 19%. **Não há percentual escrito no código**: pergunta-se ao próprio ML, no preço
  (`listing_prices`, `lib/ml-margem-no-preco.js`).
- **Custo dos Envios** (Full, Coleta, Agências): peso × faixa de preço × reputação, na tabela oficial (`lib/ml-custo-envios.js`). Sobe de degrau em R$ 79.
- **Flex**: a loja paga o motoboy (seção 3), a tarifa fixa por unidade abaixo de R$ 79, e recebe o repasse do ML.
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

### Amazon, SHEIN, Leroy Merlin e Madeira Madeira — sem regra conferida
A calculadora não dá margem nesses: falta a tabela oficial de cada um. **Não use percentual de internet**: peça ao dono a página do portal, confira
com vendas reais e só então escreva a regra.

## 3. O que é nosso, em qualquer marketplace

| Custo | De onde vem |
|---|---|
| **Produto** | o custo vigente no dia da venda (`lib/custo.js`); sem ele, o do cadastro do Bling |
| **Imposto** | a alíquota do mês da empresa, no `_config-fiscal.json` (⚙️ do dashboard). Mês ainda sem alíquota: a calculadora usa a do último lançado e diz qual |
| **Motoboy do Flex (Mercado Livre)** | R$ 12,00 por entrega (o dono, 23/12/2026); o valor de cada empresa fica na ⚙️ do dashboard |
| **Motoboy da Entrega Direta (Shopee)** | R$ 9,00 por entrega (o dono, 23/12/2026). A Shopee devolve **R$ 8,00** por entrega: das 352 vendas com motoboy vistas em nov e dez/2026 nas três empresas, 333 ficaram com R$ 1,00 de frete, em todas as faixas de preço |
| **Motoboy do envio próprio (Magalu)** | R$ 12,00 por entrega (o dono, 25/12/2026); na ⚙️ tem campo próprio. Na venda por Vapt ele não cobra frete. **Pela página dele, reembolsa parte do frete** quando a loja paga a entrega (transportadora parceira ou envio próprio), e nada quando é ele que entrega (https://magaluentregas.com.br/servicos/entrega-vapt); falta saber quanto, e a calculadora avisa |

## 4. Como conferir uma regra nova
1. A página oficial (print ou texto do dono), com o endereço e a data.
2. Vendas reais: a regra tem que dar o valor cobrado ao centavo. Escreva quantas bateram.
3. A regra entra com **vigência**; a antiga fica, porque venda passada se confere com a regra do dia dela.
4. O repositório é público: nenhum relatório real nem dado de comprador aqui. Os arquivos reais ficam no repositório privado
   `DMM-Arquivos-Compartilhados`.
