# NORTE — o DRE de cada empresa (só do admin)

**De onde vem (o dono, 23/12/2026):** "instalar um sistema DRE, sendo simples nacional pra ambtotal. E outro pra Girassol,
Lucro Presumido … esse DRE acessível só pra admin em todas empresas lib. Faz uma 1a configuração cada empresa, marca qual o
regime tributário … e começa interligando tudo, igual é hoje no Jodda, onde é possível subir já despesa, informar o nome da
empresa ou o q é o gasto, alguma observação, subir boleto, comprovante, alguma NF, enfim, uma área de anexo pra aquela linha
de despesa … e no final ter a visão perfeita do DRE mensal da empresa com todas contas lançadas, gastos fretes, ads,
compras, saques sócio … um DRE de verdade fácil e layout inteligente … q possa ser exportado mensalmente pra mandarmos pra
nossa contabilidade … sempre layout pra desktop e celular … Gosto bastante do Jodda … se conseguir fazer bem no modelo
deles, seria legal."

Este arquivo é o contexto inteiro da frente: quem pegar o DRE (nesta ou noutra conversa) começa por aqui. Ele desdobra o
passo 16 de `docs/NORTE-INDICADORES-ML.md`. Um PR por passo; o estado de cada passo é atualizado na tabela.

## As regras deste norte

- **Só admin.** Nenhuma rota, tela ou item de menu do DRE chega ao estoquista — nem o título. Quem decide é o servidor
  (a sessão de admin ou a chave no header), e o `scripts/teste-acesso-estoquista.js` tem que cobrir as rotas novas.
- **Multiempresa desde o 1º PR:** peça única no `lib/`, a empresa como parâmetro (Girassol, GOOD, AMBTotal e as próximas).
  As três têm (a GOOD entrou em 28/12: "Pode criar o DRE da GOOD … ela vai ser incorporada à Girassol"). Cada empresa tem o DRE DELA; não existe DRE somado de empresas (são CNPJs independentes).
- **Regra fiscal não mora no código.** O regime e os percentuais são CONFIGURAÇÃO da empresa, com vigência, conferida com a
  contabilidade (Blanco). A lei está mudando (ver "Os regimes"): número cravado no código envelhece calado.
- **Número errado é pior que número ausente.** Fonte que falhou = "sem dado" com o motivo, nunca zero. Imposto estimado
  aparece como ESTIMADO até a guia paga ser lançada (o ritual do dono: ele estima a alíquota e por volta do dia 20 a
  contabilidade manda a apuração).
- **O DRE não muda o dashboard.** A margem de contribuição do dashboard de hoje continua como está; o DRE lê as MESMAS
  fontes e, na linha em que os dois se encontram, o número tem que ser igual (aceite de cada passo).
- **Anexo é documento da empresa:** boleto, comprovante e NF ficam no disco `/data` da empresa, entram no backup
  (`backup-github`, cifrado), só saem por rota de admin, com teto de tamanho e tipo conferido (PDF e imagem). Nome de
  arquivo que vem de fora nunca vira caminho.
- **Nada de segredo nem dado pessoal** em rota, log ou exportação além do que o documento anexado já traz.
- **Telas no padrão do dono:** sem exagero de espaço, celular e desktop com o mesmo menu, print em 320/360/412 px e no
  notebook antes do PR; testes no código de produção; proteção nova provada por mutação (CLAUDE.md).
- **O Jodda é a régua, não a fonte.** O sistema não depende do conector: ele serve pra conferir a AMBTotal (o Jodda é só
  dela) — e SÓ leitura (as ferramentas de escrita do conector nunca são usadas).

## O que o Jodda entrega (medido pelo conector em 23/12/2026, AMBTotal)

### A cascata do DRE (`consultar_financas`, visão `dre`), mês a mês

| Linha | O que é |
|---|---|
| `receita_bruta` | tudo que foi vendido no mês |
| − `devolucoes_cancelamentos` | o que voltou ou foi cancelado |
| − `impostos` | estimado pela alíquota cadastrada, ou a DAS paga (`imposto_origem`: estimado · das_aplicada · parcial · sem_vendas) |
| − `promocoes_frete` | descontos e frete bancados pela loja |
| − `envios_flex` | o custo das entregas Flex |
| + `outras_receitas` | receitas lançadas à mão |
| = **`receita_liquida`** | |
| − `taxas_marketplaces` | comissões e tarifas |
| − `custo_mercadoria` | CMV |
| − `publicidade_ml` / `_shopee` / `_amazon` / `_tiktok` | Ads de cada canal (TikTok = a recarga do saldo) |
| − `full_ml` | o custo do Full do ML (a cobrança mensal) |
| ± `resultado_devolucoes` | o saldo econômico das devoluções já finalizadas (`devolucoes_em_transito` fica de fora, à vista) |
| = **`margem_contribuicao`** (e o %) | |
| − `despesas_operacionais` (confirmadas) e `despesas_previstas`; + `receitas_previstas` | os lançamentos |
| = **`lucro_operacional`** | |
| − `retirada_de_lucro` | os saques dos sócios (categoria própria) |
| = **`lucro_liquido`** (e o %) | |
| `ponto_equilibrio`, `indice_cobertura`, `margem_seguranca_pct` | "sem dado" (nunca zero) quando a margem de contribuição é ≤ 0 |

Cada resposta traz `fontes` (vendas, movimentações, Ads de cada canal, Full, imposto, devoluções: ok/falhou/sem conta) e
`avisos` em texto — o que NÃO entrou fica dito ("12 pedidos cancelados sem registro do canal ficaram fora"). Copiar isso.

### O lançamento (`movimentacoes`)

Campos: tipo (despesa/receita) · categoria · descrição · valor · data de referência (o mês do DRE) · data de vencimento ·
status (**previsto** → **confirmado**) · observações · **modelo recorrente** (nome + frequência mensal: o aluguel nasce
"previsto" todo mês e o dono só confirma). Categorias em uso na AMBTotal: Aluguel · Honorários Contábeis · Licenças e
Assinaturas SaaS · Sistemas e Software · Telefone e Internet · Frete e Logística · Combustível e Transporte · Impostos e
Taxas · Prestação de Serviços · Outras Despesas Operacionais · Retirada de Lucro. O conector não mostra os anexos (existem na
tela do Jodda; aqui é requisito do dono).

### As telas do Jodda (o dono mandou os prints em 23/12: "olha com é hj no jodda da ambtotal simples nacional")

Finanças tem quatro abas — é o desenho a seguir, no nosso padrão de espaço:

- **Movimentações:** o mês; receitas (a margem de contribuição + as previstas), despesas (confirmadas e previstas) e saldo; a lista em
  dois grupos com o total de cada um; filtro por status, categoria e busca; por linha: data, vencimento, categoria, descrição, valor,
  observação, status, anexos e ações; embaixo, gerenciar categorias e recorrências. (Aqui: D2 e D3.)
- **DRE:** quatro cartões (receita líquida, margem de contribuição, lucro líquido, ponto de equilíbrio) e a cascata em três blocos —
  Receita, Custos variáveis, Despesas e resultado. Colunas: o mês · % da receita bruta · o mês anterior · variação · acumulado do ano ·
  %. As despesas operacionais abrem por categoria. Três visões: mês, ano mês a mês, por conta. Embaixo, 12 meses de receita líquida,
  margem e lucro. (Aqui: D7.)
- **Passivos:** dívidas, empréstimos e parcelamentos que NÃO passam pelo DRE (valor original, saldo devedor, vencimento). Vazio na
  AMBTotal; não está na fila: só se o dono pedir.
- **Imposto (DAS):** escolhe a empresa e o mês, lança a DAS paga e a alíquota estimada dá lugar à real; a lista das competências
  ajustadas (faturamento, estimado, DAS paga, alíquota). (Aqui: D5.) Na AMBTotal nenhuma foi ajustada: **o dono avisou que não
  atualizava a alíquota lá** — imposto, receita líquida, margem e lucro do Jodda não servem de régua; as linhas sem imposto, sim.

O que as contas da tela mostram (conferido nos prints): o lucro operacional e o líquido de lá JÁ descontam as despesas previstas; o
ponto de equilíbrio = (confirmadas + previstas) ÷ (margem de contribuição ÷ receita bruta); e a margem da aba Movimentações é maior que a
da aba DRE no mesmo mês exatamente pelo Full do ML, que a primeira não desconta. Na nossa, os dois números saem do mesmo lugar.

### Três lucros diferentes — cada tela diz qual é

Produto (sem Ads) · dashboard (com Ads) · DRE (com Ads, Full e despesas). No mesmo período os três dão números diferentes,
e o DRE é por mês inteiro.

### A conta por pedido (21/12/2026, 34 linhas conferidas uma a uma)

- `lucro = total − custo − comissão − frete − imposto` fecha ao centavo em 29 das 34 linhas.
- **Não fecha** em 2 linhas do Magalu Full (sobra R$ 16,91 e R$ 16,63, com `desconto` de R$ 20,91 e R$ 19,52) e em 3 da
  Shopee Entrega Direta (o lucro informado é R$ 4,00, R$ 8,00 e R$ 4,00 MAIOR que a conta). A regra por trás não está no glossário — NÃO deduzir: perguntar ao
  Jodda ou conferir com o extrato do canal antes de copiar.
- `repasse = lucro + imposto + custo`, mais o frete quando a entrega é própria (Flex do ML: R$ 12,00 por pedido; Shopee
  Entrega Direta: R$ 9,00 — valores cadastrados lá).
- A comissão do ML inclui o rateio do frete subsidiado (33,5% numa luminária de R$ 136,00; 11,4% no Flex).
- O imposto está com alíquota velha (o dono avisou): 10% no ML, 8,5% no Magalu, 6,17% a 10% na Shopee. **Lucro e imposto
  do Jodda não batem com os nossos por isso** — faturamento, comissão, frete, custo e Ads são os comparáveis.

### Foto de referência — DRE do Jodda, AMBTotal

A tabela mês a mês saiu daqui em 26/12/2026: este repositório é público, e nele não entra faturamento, imposto, margem nem lucro das
empresas. Pra conferir a parte de cima da cascata, ler na hora pelo conector do Jodda (`consultar_financas`, `visao="dre"`), que dá os
mesmos números. Lá o imposto é ESTIMADO em todos os meses, e dezembro não tinha despesa lançada: não serve de régua pras despesas.

## Os regimes (o que o DRE precisa saber de cada empresa)

O regime é da EMPRESA e tem vigência — a Girassol é Simples até 31/12/2026 e, incorporando a GOOD, passa ao Lucro
Presumido em 01/01/2027 (o dono, 12/12). O mês de dezembro continua Simples no DRE dela; janeiro já nasce Presumido.

- **Simples Nacional (AMBTotal; Girassol até 2026):** UMA guia por mês (DAS), alíquota efetiva que muda todo mês com
  o faturamento dos 12 meses. Já existe no sistema: a alíquota por mês em `_config-fiscal.json` de cada empresa (é a que o
  dashboard usa). No DRE: imposto do mês = estimado pela alíquota → vira "apurado" quando o dono lança a DAS paga.
- **Lucro Presumido (Girassol a partir de 2027):** vários tributos, com ritmos diferentes — sobre a venda, todo mês
  (PIS e Cofins; ICMS, que tem crédito na compra); sobre o lucro presumido, por trimestre (IRPJ e CSLL). A configuração
  guarda cada componente (nome, base, percentual, mensal ou trimestral, vigência) e o DRE mostra cada um na linha dele,
  estimado → apurado pela guia.
- **Atenção — a lei está em movimento** (pesquisado em 23/12/2026, fontes divergem entre si): a reforma do consumo troca
  PIS/Cofins pela CBS a partir de 2027 e vai trocando ICMS/ISS pelo IBS até 2033 (2026 foi o ano de teste, com alíquotas
  simbólicas); e houve discussão sobre aumentar a presunção do IRPJ/CSLL. **Nenhum percentual entra no código por
  pesquisa de internet:** a 1ª configuração de cada empresa é preenchida com o que a contabilidade informar (a conta
  dela pra Girassol em 2027: de uns 15% pra uns 22%, já com crédito, débito, importação e ICMS).

## O que já temos (pra não refazer)

| Linha do DRE | De onde sai hoje |
|---|---|
| Receita bruta, tarifas, frete, CMV, imposto pela alíquota do mês | o histórico de vendas no Supabase (`lib/checkout/historico.js`) e o `_config-fiscal.json` de cada empresa |
| Cancelados | a varredura dos cancelados (`lib/imposto-cancelados.js`) |
| Ads e Full do ML | a fatura oficial (`ml-billing`) |
| Ads da Shopee | a carteira (recarga paga do saldo) e o Ads no repasse — `lib/shopee-ads.js`, `lib/shopee-devolucoes.js` |
| TikTok | `lib/tiktok-financeiro.js`, `lib/tiktok-custo-devolucoes.js` |
| Devoluções do ML | `lib/ml-devolucoes.js` |
| "Despesas do período" no dashboard | o bloco de despesas por canal (ML + Shopee + devoluções do TikTok) |
| Menu e sessão de admin × estoquista | as rotas comuns do checkout e o teste de acesso |

**Não existe ainda:** lançamento manual de despesa/receita, categoria, recorrência, anexo, guia de imposto paga, a cascata
montada por mês, os indicadores de equilíbrio e a exportação.

## A fila (um PR por passo)

| # | Passo | Entra | Aceite | Estado |
|---|---|---|---|---|
| D0 | **Decisões do dono e da contabilidade** | as decisões do fim deste arquivo; o plano de contas aprovado | o dono respondeu por escrito | **respondido em 23/12** (ver "As decisões do D0"); faltam os itens 7 e 8, da contabilidade |
| D1 | **A configuração da empresa** (`lib/dre-config.js`) | o regime com vigência (Simples × Presumido), os componentes do imposto, o plano de contas (as categorias acima como ponto de partida), a tela "1ª configuração" do admin | sem configuração o DRE não inventa regime: mostra "configure"; a Girassol aceita dois regimes com datas | **entregue** (#1511) |
| D2 | **Lançamentos** (`lib/dre-lancamentos.js`) | despesa/receita com fornecedor, o que é o gasto, valor, mês de referência, vencimento, previsto → confirmado, observação, recorrência mensal; gravação atômica, leitura estrita, histórico de quem lançou e mudou | lançar, editar, confirmar e apagar (com rastro) sobrevivem a reinício e a disco cheio; só admin | **entregue** (o PR que traz `lib/dre-lancamentos.js`) |
| D2b | **O que se repete, numa lista, e as categorias** | o dono, 23/12, com o print dos Cadastros do Jodda: "é legal poder cadastrar tb pagamentos Recorrentes, igual tem lá no jodda … ó como eles categorizam, veja o q vale ou não a pena pra gente". A lista ↻ Repetem com o total do mês, "repete até", mudar o valor daqui em diante sem mexer no confirmado, parar; as categorias do padrão deles que valem aqui, mais as que ele pediu (13º, férias, bônus, pensão do funcionário, IPTU, licenciamento, limpeza, insumos) | o modelo trocado não volta por cima do novo (contaria duas vezes); o que o DRE já traz de outro lugar não é categoria de lançar: ADS, comissões, devoluções, estornos (D4) e a DAS (D5) | **entregue** (o PR que traz "↻ Repetem") |
| D3 | **Anexos do lançamento** | boleto, comprovante, NF (PDF/imagem) por linha; teto de tamanho; download só admin; entram no backup | arquivo de outro tipo ou grande demais é recusado; estoquista não baixa; apagar o lançamento não deixa anexo órfão | **entregue** (o PR que traz `lib/dre-anexos.js`) |
| D4 | **A cascata do mês — do topo à margem de contribuição** (`lib/dre-mes.js`) | as linhas de cima lidas das fontes que já temos, com `fontes` e `avisos` | a margem de contribuição do DRE = a do dashboard no mesmo mês; AMBTotal: receita, tarifas, CMV e Ads batem com a foto de referência ou a diferença é explicada | **entregue** (o PR que traz `lib/dre-mes.js`; os números saem em `/dre-mes-ler?mes=`, a tela é o D7) |
| D5 | **Imposto: estimado × apurado** | Simples: a DAS do mês lançada troca o estimado; Presumido: cada componente na linha dele, mensal ou trimestral | o mês diz "estimado" até a guia; a soma das guias lançadas bate com os anexos | **Simples: entregue** (a guia paga, na categoria "Simples Nacional (DAS)", troca o estimado). A guia entra pelo PDF da Receita, uma ou várias por arquivo, no botão ⬆ DAS dos Lançamentos: **entregue** (`lib/dre-das.js`). O ICMS pago na compra (DIFAL ou ST) é custo da mercadoria: lançar como despesa pede confirmação (`lib/dre-ja-contado.js`). Presumido: ver `docs/NORTE-DRE-PRESUMIDO.md` |
| D6 | **Do operacional ao líquido** | despesas confirmadas e previstas, lucro operacional, retirada de sócio, lucro líquido, ponto de equilíbrio, índice de cobertura, margem de segurança; o lucro só com o confirmado E com o previsto, cada um dito (o Jodda mistura) | "sem dado" quando a margem ≤ 0; previsto não se mistura com confirmado | **entregue** (`lib/dre-resultado.js`, em `resultado` do `/dre-mes-ler`), menos a diferença do motoboy (D6b) |
| D6b | **O motoboy pago × descontado** | guardar, em cada venda Flex, o motoboy que entrou no frete (hoje a Shopee grava os dois num número só) e somar no mês; a diferença entra no resultado | o total descontado do mês = a soma dos pedidos; venda antiga sem a marca → "sem dado" | a fazer |
| D7 | **A tela do DRE** | o mês em cascata (as colunas e os blocos de "As telas do Jodda"), mês × mês (12 meses), detalhe por categoria abrindo ao lado (desktop) ou embaixo (celular), o que falta lançar/confirmar | print 320/360/412 px e notebook; item de menu só do admin | **entregue** (`/dre`; o atalho 📑 DRE fica no dashboard, que só abre pra admin: a barra comum é um arquivo que o estoquista também baixa) |
| D8 | **Exportar pra contabilidade** | o mês em planilha (xlsx) + PDF, e um ZIP com os anexos do mês nomeados pela linha | o total da planilha = o da tela; o ZIP tem um arquivo por anexo lançado | a planilha e os anexos num .zip: **entregue** (`lib/dre-exportar.js`, botão ⬇ Exportar); D8b, fechar o mês (os números guardados, o que mudou depois à vista, reabrir com motivo): **entregue** (`lib/dre-fechamento.js`); a diferença entra no 1º mês ainda aberto, na linha "Ajuste de MM/AAAA": **entregue**; o PDF, dentro do mesmo .zip (`lib/dre-pdf.js`): **entregue** |
| D9 | **Compras e estoque (CMV de verdade)** | decidir com a contabilidade: CMV pelo custo da venda (o de hoje) ou compras + variação de estoque; importação (o pedido do fornecedor da China) como lançamento | decisão escrita aqui antes do código | depende do D0 |
| D10 | **Lembretes** | o que vence na semana, recorrente não confirmado, mês sem DAS lançada | aviso só pro admin | **entregue** (`lib/dre-lembretes.js`, no alto da tela do DRE). Desde 28/12, também o dinheiro parado na carteira da Shopee: 10 dias ou mais sem saque |

**Sem boleto nem comprovante (28/12/2026).** O dono: "temos pagos recorrentes mas nao tenho boleto nem nada, pra facilitar, deixa eu lançar sem anexar boleto ou comprovante. E marco uma caixinha
confirmando isso, só pra facilitar nosso ano de 2026". O lançamento leva a marca "Não tenho boleto nem comprovante" (sai sozinha quando chega um arquivo), e o filtro "Sem anexo" mostra só o que ainda
falta. No que se repete, "Já paguei todos os que venceram até hoje" confirma os meses de trás de uma vez; o do mês que vem segue previsto e sem a marca.

### O que já é contado (e por isso não se lança à mão)

O dono, 23/12: "Tem q ver tudo q o dashboard contabiliza e não deixar duplicar". Levantado no código do dashboard e conferido com os
lançamentos da AMBTotal no Jodda. A trava é `lib/dre-ja-contado.js`: para, diz por quê, e só entra com confirmação.

| O gasto | Onde já é contado | No DRE |
|---|---|---|
| imposto da venda (Simples) | a alíquota do mês, em cada pedido | a DAS substitui o estimado (D5); nunca soma |
| comissão, tarifas, parcelamento, antecipação, afiliados | em cada pedido | não se lança |
| frete da venda e motoboy do Flex | em cada pedido (Flex: o valor por entrega da configuração) | o pago vai em "Motoboy (Flex)"; só a diferença entra (D6) |
| custo da mercadoria | em cada pedido, pelo custo do SKU | compra e contêiner não são despesa (D9) |
| Ads, Full, Minha página, Decola, DIFAL e tarifa de devolução do ML | a fatura do ML (`lib/checkout/ml-tarifa-categoria`) | uma linha cada (D4) |
| Ads da Shopee | três leituras do MESMO dinheiro: o consumo (`shopee-ads`), a recarga paga da carteira e a recarga tirada do repasse (`ads_escrow`, que já baixou a margem do pedido) | **uma só entra: a recarga paga da carteira**, como no dashboard; as outras duas vão como informação, fora da soma (D4) |
| estorno de devolução, ajuste e FBS da Shopee | a carteira (`sai_do_bolso`) | uma linha (D4); sem a recarga de Ads junto |
| frete e coleta do Full da Magalu, MelhorEnvio avulso, Ads do TikTok | **não são contados hoje** | lançam-se à mão |

**A venda devolvida na Shopee (31/12/2026) e no TikTok (01/01/2027):** no dashboard ela sai no dia da venda (o dono: "Dashboard faz sair no dia então") e fica só o que custou;
aqui ela segue na receita, e os débitos da carteira também (`devolvidas=dentro`), porque o desconto é no mês da NF de devolução — passo que falta fazer, e
espera a resposta da contabilidade sobre a venda de 2026 devolvida em 2027. O DRE mostra quanto é (`informativo` › `shopee_devolvidas`).
Do TikTok, o que as devoluções custaram já sai do lucro do dashboard, e no DRE ainda não tem linha: é dito em `informativo` › `tiktok_devolucoes`.

**A conferir no D4:** o reembolso parcial pago ao cliente no ML (erro de expedição) — se a devolução do ML já o traz, também não se
lança. **Pergunta pro dono/contabilidade:** o ICMS pago na compra de outro estado (DARE) já está no custo cadastrado do produto?
O Jodda não tem essa trava: num dos meses, o frete do Full aparece igual ao centavo na linha do Full e nas despesas.

**O motoboy do Flex não pode descontar duas vezes** (o dono, 23/12: "nos pedidos no dashboard já desconta pra calcular a margem de
lucro.. aí depois eu pago o motoboy quinzenalmente"). A margem já tira um valor por entrega (o configurado no dashboard, por canal). O
pagamento quinzenal é lançado na categoria **Motoboy (Flex)**, do tipo "já descontada nos pedidos": guarda o recibo e tem total à parte,
fora das despesas. No D6, a DRE compara o pago com o descontado no mês e só a DIFERENÇA entra no resultado, numa linha própria — sem o
total descontado de alguma loja, a linha diz "sem dado", nunca zero.

### O D6 na prática: dois lucros, cada um com o nome

`resultado.confirmado` e `resultado.com_previsto`: margem + outras receitas − despesas = operacional; − saques = líquido. Os indicadores usam as
contas do Jodda, conferidas num mês da AMBTotal: equilíbrio = despesas ÷ (margem ÷ receita), cobertura = margem ÷ despesas, segurança = a sobra
da receita acima do equilíbrio. A guia do imposto e o que o sistema já conta ficam de fora. **O motoboy** aparece com o pago e, na diferença,
"sem dado": o descontado da Shopee não sai separado do frete dela (D6b).

### O D5 na prática: a guia do Simples no lugar do estimado

A DAS é um lançamento da categoria **Simples Nacional (DAS)** (tipo "guia do imposto das vendas", uma só), com o anexo. **O mês de referência é
o das VENDAS**, não o do pagamento: a que vence no próprio mês, ou a paga de mês que não acabou, é recusada. Prevista não troca nada; confirmada,
entra no lugar do estimado (`lib/dre-mes` › `imposto`) e a margem do DRE se afasta da do dashboard exatamente pela diferença — as duas saem na
resposta. Não se repete, não soma nas despesas. O arquivo que não lê não vira "sem guia". Falta o Lucro Presumido: até lá, sem margem.

### O D4 na prática: por que a margem é a do dashboard

A margem do DRE é o "Lucro Bruto (M.C.)" do dashboard: margem dos pedidos − despesas do ML − débitos da carteira da Shopee, lidas pelas mesmas
rotas. **As diferenças sabidas contra o Jodda:** o cancelado já não está na nossa receita (lá ele entra e sai numa linha); os Ads da Shopee
aqui são a recarga paga, lá é o consumo do mês; o crédito do ML fica à parte. A conferência com um mês fechado da AMBTotal é feita com o
serviço no ar, e o resultado (sem valores, o repositório é público) entra aqui.

**Conferido em 23/12 na fatura da AMBTotal (abr–dez), linha por linha:** a coleta do Full ("Custo do serviço de coleta Full") e a armazenagem
diária ("Tarifa pelo serviço de armazenamento Full") JÁ são contadas, na categoria `full`; não há nenhuma cobrança sem lugar. **Decidido (o
dono, 23/12: "tem q acontecer isso. não pode sumir dinheiro do nada"):** o estorno de Ads, Full e tarifa de devolução abate a despesa dele,
no dashboard e no DRE (`ml-tarifa-categoria`).

**Estorno que chega depois** (ele: "descobriu q o desconto entrou no dia 23/12 mas era relativo a uma venda de 10/11 … tem q pensar
contabilmente"): vale a competência. O estorno entra no dia da cobrança que ele devolve (o da venda, ou o da cobrança que o ML aponta em
`charge_bonified_id`) enquanto o mês está ABERTO. **Pro D8** (feito com um botão próprio, 🔒 Fechar mês: exportar pra conferir não congela nada)**:** fechar o mês — os números ficam guardados como foram —,
e o que chegar depois entra no mês em que apareceu, na linha "Ajustes de meses anteriores", dizendo de qual mês é. Reabrir é ação do admin,
com registro. O dashboard não fecha: ele mostra sempre a competência.

**Ordem do valor:** D1 → D2 → D4 já mostram um DRE honesto (com o imposto estimado). D3 e D5 fecham o que a contabilidade
precisa. D8 é o que sai todo mês.

## As decisões do D0 (o dono, 23/12/2026)

Respondidas por ele nesta data, escolhendo entre as opções mostradas:

1. **Plano de contas:** começa pelas categorias do Jodda (lista acima), **editáveis**. Cada categoria pode guardar também o
   nome que a contabilidade usa, pra exportação (D8).
2. **GOOD:** **não entra** — só Girassol e AMBTotal (mudou em 28/12: entrou, pra uso leve até a incorporação). A peça continua multiempresa: a GOOD fica desligada na configuração (não
   é código diferente), e ligar uma empresa nova é configurar.
3. **Saque de sócio:** **separado por sócio** — a linha "Retirada de Lucro" mostra o total e abre por sócio.
4. **Quem vê e lança:** **todo admin da empresa** (a sessão de admin de hoje, sem trava a mais). Estoquista: nada.

Assumido pela sugestão deste arquivo, sem resposta dele ainda (muda se ele disser):

5. **Competência**, igual ao Jodda: vale o mês de referência do lançamento, com previsto × confirmado.
6. **Anexos:** até 10 MB por arquivo; sem prazo pra apagar (nada é apagado sozinho).

Ainda aberto, com a contabilidade:

7. **Lucro Presumido da Girassol (2027):** quais tributos, percentuais e periodicidade; e o ICMS como débito − crédito ou como
   alíquota efetiva. Não trava o D1 a D4: até ela informar, janeiro/2027 mostra "configure", nunca um percentual inventado.
   (23/12, à tarde: o dono mandou o estudo de 2027 da contabilidade, de 10/12, e fez uma pergunta a ela sobre a conta. Os números não
   ficam aqui: o repositório é público.) **Cuidado pro D5 e o D9:** o percentual "depois dos créditos" só fecha com o custo do produto
   INCLUINDO o imposto pago na importação; com o custo SEM esse imposto, vale o percentual cheio da nota. Trocar um pelo outro conta o
   crédito duas vezes. A contabilidade diz qual dos dois antes do código.
8. **CMV (D9):** pelo custo da venda ou por compras + variação de estoque.

## A auditoria do Codex de 25/12/2026 (17 itens): por onde vai

O dono pôs esta frente pra coordenar os itens 01 a 17. Um PR por etapa, com o teste do cenário de cada item confirmado:

| Etapa | Itens | Estado |
|---|---|---|
| 1. Fechamento confiável | 02 (fechar números que ninguém conferiu), 03 (a tela aberta com número velho), 12 (a receita do ano do IRPJ/CSLL cortada no limite de leitura) | **entregue** (25/12): fechar exige a `versao` do que a tela mostrou; a tela relê ao voltar pra ela e diz o que mudou; a receita do ano é lida mês a mês e mês ilegível é "sem dado" |
| 1b. Mês incompleto | 04 | espera o dono: fechar "com ressalva", com o motivo escrito, ou só travar |
| 2. Lançamentos | 05, 10 e o resto do 15 | a fazer |
| 3. Tributos | 01, 06, 07, 11 | a fazer (o 06 depois do `imposto_por_tipo` no `/ml-billing-resumo`; o 07 tem pergunta pra contabilidade) |
| 4. Financeiro | 17 e a F2 em diante (`docs/NORTE-FINANCAS.md`) | a fazer |
| 5. Com a contabilidade | 08, 09 | por último |

Já resolvidos antes: 13, 14, 16 e metade do 15.
