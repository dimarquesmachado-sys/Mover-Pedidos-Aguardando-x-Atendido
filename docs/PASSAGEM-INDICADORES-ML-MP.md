# Passagem de bastão — custo real do Mercado Livre e extrato do Mercado Pago (24/12/2026)

O que a conversa "Girassol Ads / indicadores ML" mediu e errou até 24/12/2026, pra quem continua não bater cabeça no que já foi
tratado. O dono (24/12): "mais algo q eu deva informar na conversa nova, pra não errar, bater cabeça em problemas já tratados".
O raciocínio das cobranças está em `docs/ML-COBRANCAS.md`; a fila, em `docs/NORTE-INDICADORES-ML.md`. Aqui ficam o estado e as
armadilhas. Tudo abaixo foi MEDIDO (com a data); o que é hipótese está escrito como hipótese.

## 1. O objetivo e os limites

- O dono quer a margem de cada venda "na vírgula, no centavo" antes de os agentes de preço agirem. Piloto: **AMBTotal**.
- Margem nunca por média: comissão do tipo do anúncio, tarifa fixa abaixo de R$ 79, frete real no preço, motoboy do Flex.
- Piloto sem: gasto real com publicidade, alteração comercial no ML, API paga, dado comercial novo a terceiros, ativação em
  produção sem o dono autorizar. No ML: só a API oficial, só GET, poucas chamadas — nada de automação de tela (conta derrubada).
- No Mercado Pago, a escrita autorizada ("faz então", 24/12) é SÓ os três comandos do relatório de Liberações: `configurar`,
  `gerar`, `agendar`, cada um com prévia e confirmação do admin. Não autorizado: mudar configuração existente (PUT), desligar o
  agendamento (DELETE), mexer no relatório "Dinheiro em conta", qualquer coisa de dinheiro/preço/anúncio/venda.
- Token e chave de admin nunca passam pelo chat; link pro dono sempre sem `k=`. Dado de comprador nunca aparece em resposta.

## 2. Mercado Pago — o que está no ar

- Token por empresa: `MP_ACCESS_TOKEN_AMB`, `MP_ACCESS_TOKEN_GOOD`, `MP_ACCESS_TOKEN_GIRASSOL` (as três existem e funcionam).
- Sonda (só GET): `<prefixo>/chat-analise?sonda=mp&arquivo=1`. Comandos: `<prefixo>/chat-analise?mp-relatorio=configurar|gerar|agendar`
  (`&de=&ate=` no gerar); sem `&confirmar=` é prévia; o código de confirmação vale só no dia e só praquele corpo.
- Consulta de leitura `extrato_mercado_pago` (chat e conector): `lib/checkout/chat-extrato-mp.js`.
- Estado em 24/12: geração diária LIGADA nas três (o 1º automático, do dia 24/12, sai às 03:00 de 25/12). Três meses
  (01/10 a 23/12) prontos na AMBTotal e na GOOD; o da Girassol foi pedido às 17:49 de 24/12.
- A configuração da AMBTotal e a da GOOD foram criadas por nós (22 colunas, sem dado de pagador). A da **Girassol já existia**
  (prefixo `release-<id>-`, 28 colunas, tem `ORDER_ID`, `PACK_ID`, `SHIPPING_ID`) e NÃO foi mexida. A Girassol também tem
  relatórios de 2018/2019 na lista (`bank-report-…`, sem `ORDER_ID`): a consulta só lê os que cobrem o período pedido.

### Armadilhas medidas no Mercado Pago

- **Frequência diária vai SEM `value`**: `{ hour: 0, type: 'daily' }`. Com `value: 0` e com `value: 1` o MP devolve 400
  "Invalid frequency". (A sugestão do Codex de mandar `value: 0` estava errada — foi recusada na conta de verdade.)
- Relatório pronto aparece na lista com status **`enabled`** (a documentação diz `processed`). Nome: `reserve-<prefixo>-manual-<data>.csv`.
- O relatório de três meses levou de **9 minutos (GOOD) a mais de 1 hora (AMBTotal)**. Lista vazia logo depois do 202 não é
  falha — é espera. O MP manda um e-mail quando fica pronto.
- O dia do extrato (`DATE`) é o da **liberação**, não o da venda. Por isso os totais do extrato não fecham com os da fatura do ML
  no mesmo período: o cruzamento tem que ser **venda por venda**.
- Só as linhas `RECORD_TYPE = release` contam. `initial_available_balance`, `subtotal`, `total` e as de descrição vazia são
  totais do próprio arquivo.
- `reserve_for_*` entra e sai (bloqueio e desbloqueio): olhe o líquido. `payout` é saque. A tarifa líquida é a das vendas menos
  a que voltou nos reembolsos.
- **DIFAL não aparece no extrato do MP** (`TAX_DETAIL` vazio e `TAXES_AMOUNT` zero em todas as linhas, AMBTotal e GOOD). Ele vem
  só pela fatura do ML (categoria imposto, despesa do período), com uns 6 dias de atraso.

### Números de referência (01/10 a 23/12/2026)

| | AMBTotal | GOOD |
|---|---|---|
| Lançamentos | 2.838 | 3.607 |
| Vendas liberadas (entrou) | 1.822 · R$ 218.645,07 | 2.042 · R$ 277.958,31 |
| Mediações (saiu) | 151 · R$ 20.899,81 | 219 · R$ 51.515,94 |
| Reembolsos | 140 | 188 |
| Saques | 13 · R$ 226.224,00 | 13 · R$ 258.666,75 |

## 3. Mercado Livre — o que já se sabe (não refazer)

- O Custo dos Envios vale pra TODA venda que não é Flex, mesmo quando o comprador paga o envio. A tabela está em
  `lib/ml-custo-envios.js` (ninguém chama ainda).
- A linha de frete da fatura traz o envio INTEIRO; a parte do comprador vem em `shipping_info.receiver_shipping_cost` e é
  descontada (PR #1643; dezembro refeito nas três empresas em 24/12).
- `shipping_options/free` só dá o custo do vendedor com `free_shipping=true` (26/12), e só vale o que bate com a tabela (`lib/ml-anuncios-leitura` › `freteDoML`).
- Com 2 ou mais unidades, o frete quase sempre é a célula × a quantidade, e é o ML que cobra (ver `docs/ML-COBRANCAS.md`).
- Flex: o frete é "estimado" com o motoboy (R$ 12 na conferência de dezembro da AMBTotal); o valor por empresa é do dono.
- O "Reporte_facturas" que o dono baixa do ML é a lista de NF-e, sem tarifa nenhuma.
- No conector, os 3 últimos dias vêm com aviso de PROVISÓRIO: não concluir divergência deles. `fonte_da_comissao_e_frete`
  (real/estimado/ausente) é a origem do número; `margem_incompleta` é outra coisa.

## 4. Pendências abertas

1. **O cruzamento venda por venda** do extrato × dashboard (AMBTotal primeiro; depois GOOD e Girassol): quanto das mediações
   voltou e quanto virou perda; vendas em que o saldo não bate; lançamento que saiu do saldo e não está no dashboard.
2. A tabela de margem das promoções dos 95 anúncios da AMBTotal, com custo real.
3. AMBTotal: venda 2000016176747115 (04/12, produto R$ 1,00, frete R$ 140,10); venda 2000016824397149 (22/12, frete zero
   marcado real — dia recente); 42 notas de novembro não achadas no dashboard (2 de 3 amostradas no Jodda eram vendas
   canceladas depois da nota — possível imposto a recuperar).
4. GOOD: pedido da Amazon de 06/12 (R$ 175,80) com fonte "ausente". Tarifa de afiliados do ML: não mapeada.
5. Quando o ML junta o peso e quando multiplica o frete por unidade: a regra não fechou (6 exceções em 56).

## 5. Armadilhas do método (custaram tempo)

- **A lista de consultas do conector é a do início da conversa.** Consulta nova só aparece em conversa nova (e na aba
  Permissões do conector, nas configurações do Claude). Não é deploy quebrado.
- Merges em sequência: o Render cancela os deploys do meio e publica o último. Cancelado ali é normal.
- O sandbox não alcança o Render: teste no ar é o dono que abre (Girassol no Chrome, GOOD no Edge, AMBTotal no Firefox).
- **O bot `ciclo` empurra o conserto dele na branch** depois de cada apontamento do Codex. Espere ele terminar, leia o que ele
  fez, e nunca force-push. Ele já errou: usou `getReader` (o serviço usa node-fetch 2: o corpo é stream do Node) e criou um
  global de módulo. Quando o conserto dele é bom, adote e prove por mutação.
- Consulta nova no chat: a lista esperada está em cinco testes (`teste-anuncio-produto`, `teste-chat-analise-sabedoria`,
  `teste-chat-analise`, `teste-chat-olhos`, `teste-leitores-da-conta`).
- Arquivo de dados (`.json`) no `lib/` também pede linha em `docs/MODULOS.md`.
- `teste-porteiro-caminhos.js` às vezes falha com "o servidor não subiu": rode o `verifica` de novo antes de investigar.
- Refazer o histórico (`<prefixo>/backfill?de=&ate=`) come cota do Bling: depois das 18h, uma empresa por vez, sem merge no meio.
- Há outra conversa na calculadora de margem (Shopee/TikTok, `lib/tarifa-canal-regra.js`): olhar o quadro antes.
