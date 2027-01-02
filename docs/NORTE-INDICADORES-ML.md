# NORTE — os indicadores do Mercado Livre pros agentes (e pro dono)

**De onde vem (o dono, 22/12/2026, com 17 prints do painel do Jodda):** "tem mtos dados q o jodda consegue pegar via API
do MLivre. Nossos agentes precisam ter isso. Faz um apanhado geral e cria um norte a seguir, pra ir fazendo os PR e
incluindo esses indicadores todos q o Jodda faz hj, pra gente ter."

O Jodda é a **régua do QUE medir**, não um modelo de tela a copiar. Cada indicador aqui nasce como peça do `lib/`
(multiempresa: Girassol, GOOD, AMBTotal e as próximas), alimenta os agentes (o Vendedor Piloto e os de preço) e, depois,
uma tela. Um PR por passo; o estado de cada passo é atualizado neste arquivo.

## As regras deste norte

- **Margem de anúncio nunca por média** (o dono, 23/12/2026): as cobranças do ML — tarifa por tipo e categoria, Custo dos Envios por peso e preço, tarifa fixa e o que o ML paga no Flex, o motoboy — e de onde cada uma vem pela API estão em `docs/ML-COBRANCAS.md`.

- **Só leitura.** Nada aqui altera preço, promoção, campanha ou orçamento no ML. O que o Jodda *executa* (entrar em
  promoção sozinho, "desfazer" rodada) é a fase do executor, que só existe com a autorização do dono por escrito.
- **Número errado é pior que número ausente.** O que a API não devolveu fica "sem dado" com o motivo, nunca zero. O que
  depende de custo só aparece com custo cadastrado ("sem custo" é uma situação, não um lucro).
- **Formato lido de documentação não é formato conferido** (a lição da reputação, 14/11): toda rota nova passa antes pela
  sonda (`lib/checkout/sondas-marketplace.js`) numa conta real, e o leitor é escrito em cima do JSON que voltou.
- **Aceite contra o Jodda:** pra mesma conta e o mesmo período, o número nosso bate com o do Jodda ou a diferença é
  explicada (como em `docs/`/memória da reconciliação Jodda de 25/07: lá o dashboard estava mais certo). A foto de
  referência está no fim deste arquivo.
- **Multiempresa desde o 1º PR**, testes no código de produção e proteção nova provada por mutação (regras do CLAUDE.md).

## O que o Jodda mostra × o que já temos

| Bloco do Jodda | Indicadores | Fonte no ML | O que JÁ temos | Falta |
|---|---|---|---|---|
| **Custos e vínculos** | anúncios vinculados ao cadastro, sem vínculo, para corrigir, produtos sem anúncio, "vincular SKUs iguais" | `GET /users/{id}/items/search` + multiget (`seller_custom_field`, `user_product_id`) | custo por SKU (`lib/custo.js`, `custo-sync`), leitura de anúncios por SKU (`anuncio-produto.js`) | o MAPA anúncio (MLB) → SKU → produto do cadastro → custo, da conta inteira, com as quatro situações |
| **Anúncios** | ativos, em promoção, margem negativa, abaixo da mínima, sem custo; preço hoje, custo, lucro/un, margem estimada, próxima ação; alertas do ML e pausados | itens (status, sub_status, health), promoções do item | contagens da conta por situação (`anuncios-ml.js`), margem de uma unidade (`agente-preco-margem.js`) | a margem POR ANÚNCIO no preço de hoje e a margem mínima/ideal por empresa e por anúncio |
| **Resultados** | faturamento, unidades, Ads, lucro realizado e margem real por anúncio, por categoria, Clássico × Premium | pedidos (já no histórico), tipo de anúncio, categoria | histórico de vendas com custo, tarifa, frete e imposto (Supabase + `historico.js`) | o recorte por ANÚNCIO, categoria e tipo; o Ads por anúncio (depende do passo 0) |
| **Dashboard de Ads** | faturamento Ads, orgânico dos itens com Ads, orgânico sem Ads, gasto, unidades Ads/orgânicas, ACOS, TACOS, ROAS, lucro e margem pós-Ads, % cancelados, gráfico diário; alertas: "queimando verba" (gasto sem venda Ads), ROAS < 1, oportunidade (sem Ads, ≥ 5 un e margem ≥ 10%) | Product Ads (métricas por anúncio/campanha) | gasto de Ads da fatura (`ml-billing`), cliente de leitura SIMULADO (`ads-leitura.js`), otimizador e gaiola | a leitura real (passo 0) e a conta dos indicadores |
| **Anúncios patrocinados** | investido, receita Ads, ACOS, ROAS, lucro e margem pós-Ads por anúncio; saúde: crítico (prejuízo depois do Ads), atenção (ACOS > 1,5× o da conta), top | Product Ads por anúncio + custo | o Vendedor Piloto já classifica (desperdício, margem paga) com dado fictício | ligar no dado real |
| **Campanhas** | ativas, investimento, ROAS e ACOS médios, saúde por campanha, distribuição do investimento | Product Ads campanhas | rotas de campanha no cliente simulado | idem |
| **Promoções** | campanhas e cupons (tipo, status, período, quantos participam, termina em 7 dias); produtos com convite, preço, custo, margem na oferta, melhor opção; resultados: receita em promoção, margem realizada × fora de promoção, desconto médio, melhores e piores campanhas | `/seller-promotions/users/{id}`, `/seller-promotions/items/{id}`, desconto por pedido | promoções abertas da conta (`anuncios-ml.js`) e do item (`anuncio-produto.js`) | a lista completa com itens, a margem NA OFERTA e o resultado por campanha (precisa do desconto por pedido — rota a sondar) |
| **Qualidade e alertas** | com algo a melhorar, para corrigir (exigido pelo ML), risco/revisão (venda ameaçada), ficha incompleta; os atributos que mais faltam | `/item/{id}/performance`, `reputation_health_gauge`, atributos da categoria | qualidade de UM anúncio (`anuncio-produto.js`), contagem de "perdendo exposição" | a varredura da conta inteira e o ranking dos atributos faltando |
| **Full** | perda estimada por dia (ruptura), sem estoque, acabando (< 7 dias), atenção (7–30), estoque OK; cobertura em dias, vendas 30 dias com variação, em trânsito, valor em estoque, plano de envio, capacidade | `/user-products/{id}/stock`, estoque do Full, envios de entrada | estoque por local (`anuncio-produto.js`), previsão de vendas (`painel-previsao-vendas.js`), giro do galpão | a visão da conta, a perda estimada e o "em trânsito" (rota de envios a sondar) |
| **Reputação** | o termômetro e as métricas | `GET /users/me` → `seller_reputation` | `reputacao-ml.js` com foto diária | só a tela |

## A fila (um PR por passo)

Cada passo diz o que entra, de onde vem e o aceite. O estado fica na coluna da direita.

| # | Passo | Entra | Aceite | Estado |
|---|---|---|---|---|
| 0 | **Resolver as rotas de Product Ads e a autorização** | **Rotas resolvidas (22/12):** a página oficial ("Product Ads para Catálogo e User Products", atualizada em 15/12/2026, colada pelo dono) diz que os endpoints legados retornam 404 — vale a lista do cliente novo (`lib/ads-leitura.js`), não a família `/marketplace/advertising/…` que a sonda e a ficha do chat (`sondas-marketplace.js`, `anuncio-produto.js`) ainda usam (acerto delas = PR próprio). O anunciante: `GET /advertising/advertisers?product_id=PADS` com `Api-Version: 1`. A permissão do app da Girassol (Envio NFe Bling x MLivre) tem Publicidade liberada. **Falta:** a decisão da cláusula 5.4 e a autorização do dono (`docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md`, seção 8). Rotas a mais que a página mostra e entram no passo 4: Ad Groups do anunciante com métricas (`…/ad_groups/search` com `metrics` e `metrics_summary`), as métricas de competitividade da campanha (`impression_share`, `lost_impression_share_by_budget`…) e as métricas do dia (NRT, a cada 15 min). | cliente conferido contra a página oficial; autorização marcada pelo dono | rotas ✅ · autorização: espera o dono |
| 1 | **Vínculos e custo por anúncio** (`lib/ml-vinculos.js`) | todos os anúncios da conta → SKU → produto do cadastro → custo vigente; situações: vinculado, sem vínculo, para corrigir (produto removido ou sem custo), produto do cadastro sem anúncio; sugestão de "SKU igual" | as quatro contagens batem com a lista; kit resolve pelo custo da composição; anúncio sem SKU é "sem vínculo", nunca custo zero | a fazer |
| 2 | **Margem por anúncio no preço de hoje** | preço hoje, custo, tarifa, frete, imposto → lucro/un e margem estimada (a mesma conta de `agente-preco-margem.js`); margem MÍNIMA e IDEAL por empresa e por anúncio (no `_agentes-preco.json`); situações: negativa, abaixo da mínima, sem custo | a margem de um anúncio aqui = a margem do agente de preço no mesmo preço; sem a mínima configurada, "abaixo da mínima" fica "configure", não zero | a fazer |
| 3 | **Resultados por anúncio no período** | unidades, faturamento, lucro realizado, margem real por anúncio, por categoria e Clássico × Premium, do histórico de vendas | o total do recorte fecha com o faturamento do período no dashboard | a fazer |
| 4 | **Ads: os indicadores da conta e por anúncio** | faturamento Ads, orgânico dos itens com Ads, orgânico sem Ads, gasto, unidades Ads e orgânicas, ACOS, TACOS, ROAS, lucro e margem pós-Ads, % cancelados, a série diária; saúde por anúncio (crítico, atenção, top) e os três alertas | com o passo 0 resolvido; o gasto bate com a fatura do ML (`ml-billing`) do mesmo período; os números da conta batem com a foto de referência ou a diferença é explicada | depende do 0 |
| 5 | **Ads: campanhas** | campanhas ativas, investimento, ROAS e ACOS médios, saúde e distribuição | idem 4 | depende do 0 |
| 6 | **Promoções: campanhas, convites e margem na oferta** | a lista completa de campanhas e cupons da conta com período e quantos participam; por produto: os convites, o preço da oferta e a margem NELA (passo 2), a "melhor opção" (a que fecha a margem ideal, senão a mínima) | paginação sem lista incompleta; margem na oferta = margem do agente no preço da oferta | a fazer |
| 7 | **Promoções: resultados** | receita em promoção, margem realizada dentro × fora, desconto médio, por campanha (pedidos, unidades, receita, margem, desconto, participação) | rota do desconto por pedido passada pela sonda primeiro; cobertura informada ("X de Y itens com detalhe de promoção") | sonda primeiro |
| 8 | **Qualidade e alertas da conta** | varredura dos anúncios ativos: nota, o que o ML exige corrigir, risco/revisão, atributos faltando (ranking dos que mais faltam); pausados e com alerta | ritmo de leitura com teto (a conta da Girassol tem milhares de anúncios: rotina da madrugada, não a cada clique) | a fazer |
| 9 | **Full: risco de ruptura e plano de envio** | por SKU no Full: estoque, cobertura em dias, vendas 30 dias e a variação, valor em estoque, classificação (sem estoque, < 7 dias, 7–30, OK), perda estimada por dia; depois "em trânsito" e o plano de envio | a cobertura usa a mesma previsão do painel; "em trânsito" só depois da sonda da rota de envios | a fazer |
| 10 | **Os agentes passam a ler daqui** | as fichas do Vendedor Piloto (`vendedor-piloto.js`) deixam o fictício e passam a vir dos passos 1–9 (em SOMBRA, como hoje) | a ficha de um produto real tem os mesmos números das telas | depois do 4 |
| 11 | **As telas** | uma aba "Mercado Livre" no dashboard de cada empresa com os blocos acima (padrão de telas do dono: sem exagero de espaço, celular e desktop com o mesmo menu) | print no celular (320/360/412 px) e no notebook antes do PR | por último |

**Ordem do valor:** 1 → 2 → 3 (e 12, 14, 15, 16, que saem do histórico que já temos) não dependem de nada novo e já respondem "quais anúncios dão prejuízo". 4 e 5 esperam o
passo 0. 6 a 9 podem ir em paralelo depois do 2.

## A fase do painel e dos comandos (o dono, 23/12/2026)

"será q não é legal já termos um painel completo, usando nossos modelos similares ao checkout offline, WMS, etc, lib
multiempresa? e com dados e modelos similares aos do Jodda e outros q vc achar interessante e completos para nós? Que seja
possível fazer comandos que reflitam já no marketplace, igual o Jodda já faz?" — e a condição que ele pôs na leitura vale
dobrado aqui: "Só nao podemos ferir as normas do mlivre e de repente eles nos bloquearem".

**Estado (25/12):** a 1ª tela, `/agentes`, só leitura (quem são os agentes, Ads, promoções, propostas) — `lib/agentes-painel.js`.
A aba Margem (passos 1 e 2, na AMBTotal): `lib/ml-anuncios-leitura.js` e `lib/ml-anuncios-margem.js`.  Ela mostra à parte a venda pelo Flex e tem o campo da margem mínima (`_agentes-preco.json`, sem ligar agente). O Ads por anúncio com o que sobra depois dele
(parte do passo 4): `lib/ads-por-anuncio.js`. A margem no preço da oferta e a revisão antes de entrar
(passo 6): `lib/ml-promocoes-margem.js`. O envio: `lib/ml-promocoes-envio.js`. Faltam os outros tipos de promoção, produto do cadastro sem anúncio, e as propostas de verdade (a simulação).

**O Vendedor Piloto em simulação (27/12/2026).** A pergunta: "Posso ligar o Vendedor Piloto em simulação na AMBTotal, só escrevendo propostas no painel, sem mudar preço,
promoção nem Ads?" — o dono: "Sim". `lib/vendedor-simulacao.js`, na aba Propostas: roda quando a leitura dos anúncios termina (madrugada ou "Ler agora") e no "Simular agora". Uma
proposta por anúncio, na ordem: sair da promoção que não paga a mínima, subir o preço, tirar do Ads que não se paga, entrar em promoção (só se o ML paga pelo menos metade do
desconto ou se o produto está parado há 15 dias: a 1ª rodada, 27/12, mandava entrar com o ML pagando R$ 2,27 de R$ 11,34). Ele diz o empate (até quanto a venda pode cair, ou quanto
precisa crescer, pra o lucro total ficar igual) e o Flex de hoje quando o do preço novo não se sabe. `meli_percentage` é parte do PREÇO CHEIO, não do desconto. **O diário de cada anúncio (27/12):** `lib/ml-diario.js`, na aba Vendas: visitas, vendas e lucro por dia e por anúncio (não por SKU), e cada preço que ele teve. Uma mudança só é julgada com
7 dias de cada lado e 15 vendas somadas. É a base do relatório diário e de testar táticas diferentes em anúncios do mesmo produto (pedido do dono).
**A tática por perfil (27/12):** `lib/ml-perfil-anuncio.js`. O dono: "Acho legal ativar promocao sempre q um anúncio novo ta no ar … anuncio antigo precise de ads … Aumentar preco em anuncio q ng vê é meio ruim".
Novo (menos de 14 dias): promoção sem prejuízo, mesmo abaixo da mínima; escondido (menos de 1 visita por dia): Ads com a conta da categoria; nenhum dos dois sobe de preço, só se cada venda dá prejuízo.
**O preço de atacado (27/12):** `lib/ml-atacado-leitura.js` + `lib/ml-anuncios-margem.js` › `faixasDeAtacado`, na aba Margem: cada faixa do anúncio com o lucro do pedido, e o aviso
quando dá prejuízo ("Chegamos a tomar prejuízo em alguns sim"). Falta conferir contra o ML num anúncio real, depois da 1ª leitura.
**O relatório de todo dia (27/12):** `lib/ml-relatorio-dia.js`, na aba Vendas: sai depois da leitura da madrugada e fica guardado ("todo dia tem q ter relatório, análise").
O dia 26/12 foi conferido com o dashboard da AMBTotal: 23 un, R$ 2.320,50 e R$ 569,42 de lucro, iguais. A loja que cai inteira (Natal) sai à parte, e o anúncio que só a acompanhou não é acusado.
**Os degraus do frete (27/12):** ele compara o preço de hoje com
o logo abaixo de cada faixa da tabela (R$ 79, 100, 120, 150, 200): se embaixo sobra mais, propõe BAIXAR; subir só pra um preço que sobra mais do que qualquer menor. A tarifa é perguntada ao ML no
preço exato. Anúncio em promoção: o ML não deixa mudar o preço (o dono), então a proposta é sair dela antes. Ele responde de três jeitos: concorda, discorda ou SUGERE outro preço ou margem, com o
porquê (pedido dele, 27/12: "uma outra via, a de propor"). Responder só guarda a opinião: é o placar que diz se ele acerta. **Fazer de verdade é outra autorização.** Ainda não é o cartão completo de `lib/vendedor-piloto.js`
(faltam visitas, prazo de reposição e a lista de SKUs liberados).

**O painel** é o passo 11 crescido: uma tela por empresa, no padrão do checkout e do WMS (peças em `lib/`, empresa como
parâmetro, mesmo menu no celular e no notebook), com os blocos dos passos 1–16. Lê só do que as peças já guardam — abrir a
tela não chama o marketplace.

**Os comandos** (o que muda no marketplace) seguem, cada um, o mesmo trilho — o do Jodda, que faz assim, e o da gaiola do
Vendedor Piloto, que já existe:
1. **Prévia:** o sistema mostra o que vai mudar, de quanto pra quanto, e o efeito esperado na margem; nada é gravado.
2. **Confirmação do dono** na tela (ou de quem ele liberar), com prazo — prévia vencida não grava.
3. **Execução pela API oficial**, com o token da empresa, uma mudança por vez e com ritmo; erro do marketplace para e mostra.
4. **Diário** (o que mudou, quem confirmou, quando, a resposta do ML) e **desfazer** quando a API permitir.

**Cada TIPO de comando é uma autorização à parte do dono**, escrita no documento de autorização e com teto (quanto pode mudar
por vez e por dia). Ordem — do que menos arrisca ao que mais arrisca:

| # | Comando | Escreve em | Pré-requisito |
|---|---|---|---|
| C1 | pausar / reativar campanha de Ads | Product Ads (campanha) | passos 4–5 lendo de verdade |
| C2 | mudar orçamento diário / ACOS alvo da campanha | Product Ads (campanha) | C1 + o teto do dono |
| C3 | tirar / pôr anúncio na campanha | Product Ads (Ad Group) | C1 |
| C4 | aceitar / sair de convite de promoção | Promoções do vendedor | passos 6–7 (margem na oferta). **AUTORIZADO pelo dono em 25/12/2026, só na AMBTotal**, com o clique dele em cada envio; desde 26/12, um clique só (abaixo). Desde 28/12 também direto da proposta (`lib/ml-promocoes-proposta.js`): ele concordou com entrar na Anittaço e perguntou "Pq nessa o mlivre nada mudou?". Ali, e só ali, o anúncio NOVO pode entrar abaixo da margem mínima, como ele pediu em 27/12 ("Acho legal ativar promocao sempre q um anúncio novo ta no ar"); prejuízo continua barrado. A entrada só marcada que passou a dar prejuízo (ou a ficar abaixo da mínima) vira proposta de sair antes que comece: o K5G ia entrar na Anittaço a R$ 17,30 com o custo errado |
| C5 | preço do anúncio | Itens | passo 2 + a gaiola dos agentes de preço. **AUTORIZADO pelo dono em 27/12/2026, só na AMBTotal e só no clique dele**: à pergunta "posso construir o botão "Mudar no Mercado Livre", que altera o preço do anúncio na AMBTotal só quando você clicar?", "Sim". `lib/ml-preco-envio.js`. Depois do 1º que deu certo, no mesmo dia, ele pediu: voltar o preço ("E se eu quiser desfazer o valor no MLivre?"), vários de uma vez ("dá um jeito de eu selecionar vários … e Mudar no ML em massa tb") e, abaixo de R$ 79, desligar junto o frete grátis rápido ("vc não consegue já fazer o necessário pra resolver e ajustar o valor?"). Em 28/12, o anúncio em promoção ("se 1 anúncio tá participando de alguma promoção campanha, e eu tento subir o preço dele, acaba não me deixando"): com a entrada só marcada, o botão sai dela e muda o preço em seguida; na que já vale, só sai. Em 01/01/2027, no quadro Condições de venda ("Vc não consegue espelhar isso não pra dentro do nosso ap?"): o botão muda pro preço de ganhar no catálogo, ou pro que ele testou, com as mesmas conferências. O agente mudar sozinho é outra autorização |
| C6 | preço de atacado do anúncio | Preços por quantidade | o recomendado lido (`lib/ml-atacado-recomendado.js`). **AUTORIZADO pelo dono em 27/12/2026, só na AMBTotal e só no clique dele**: "Faz enbtão o mínimo q o MLivre pede. Pq isso ajuda na relevância do anúncio. Se for prejuízo algo assim, deixa um alerta ao lado." `lib/ml-atacado-envio.js`: um anúncio por clique, o prejuízo avisa e não trava. **28/12:** sobre os 25 anúncios com atacado no prejuízo, "Mas fik no prejuízo nao da nao": o Vendedor Piloto propõe a troca pelo mínimo (e o preenchimento de quem está sem) quando o mínimo dá lucro, com o botão na proposta e no "Mudar vários", que manda só os que ele marcou, um por vez, e para na 1ª recusa. Medido na AMBTotal naquele dia: em 11 dos 25 o mínimo tira do prejuízo; pros outros 14 (R$ 14,50 a R$ 35,90) o ML não recomenda desconto (responde 204). **No mesmo dia a regra mudou**, e ele autorizou tirar: "se eu tomar prejuízo nao quero nao. Ai cria uma forma de filtrar todos anúncios no prejuízo e tirar esse atacado em massa,,, ou melhor, deixar o atacado só onde compensa e acima de X margem … exclui a opção de atacado em 5 pecas p exemplo se ela der prejuízo … uma ou duas ja basta". É `lib/ml-atacado-regra.js`: a quantidade só fica se paga a mínima do atacado em toda entrega; vale nos dois botões. Sozinho é outra autorização **01/01/2027, no primeiro uso em massa:** o "Tirar" entrou em todos; o "Trocar" foi recusado em todos porque a faixa ia sem `conditions.eligible: true`, que o ML exige; e o anúncio barato que respondia 204 pras nossas quantidades tem recomendação nas que o próprio ML escolhe (4, 5, 10, 15, 20). |

**A autorização do C4 (25/12/2026, no chat).** O dono: "no jodda dá pra fazer esses ajustes, entrar em campanha, selecionar vários anúncios, clicar em
participar … nosso painel vai ser assim interativo, a gente mexe e altera lá no MLivre?". A pergunta: "Você autoriza o painel a colocar e tirar anúncios da
AMBTotal em promoções do Mercado Livre, sempre com a sua revisão e o seu clique antes de cada envio?" — "ok". O combinado: só admin; preço de → para e
quanto sobra antes de enviar; abaixo da margem mínima não envia; tudo registrado; o 1º envio é de 1 anúncio, escolhido por ele. Em dois PRs: a revisão, que
só lê (`lib/ml-promocoes-margem.js`), e o envio (`lib/ml-promocoes-envio.js`, 26/12): DEAL, campanha do vendedor e SMART (o ML paga parte: o preço é dele e vai o número da oferta). Faltam
as relâmpago, LIGHTNING e SMART_LIGHTNING (pedem quantas unidades reservar). A lei do envio: a tela manda só o número da revisão; tudo é conferido de novo na hora; anota antes de
mandar; sem resposta não repete, lê a promoção pra saber; só diz "feito" depois de ver no ML. `ML_PROMOCOES_ENVIO=desligada` no Render desliga sem deploy.
**Um clique (26/12/2026).** No 1º envio real (confirmado: MLB6585886280 na "Anittaço", R$ 146,07), o dono achou enrolação as duas telas de confirmação: "Se eu cliquei, já
habilita na hora, sem esse segundo passo", "Só um botão mesmo ATIVAR pra eu clicar / DESATIVAR já resolve, sem confirmações extras". O botão de cada anúncio confere ao
vivo e envia em seguida; prejuízo, abaixo da mínima e preço fora do limite continuam sem ir, com o motivo na linha. Os anúncios do mesmo SKU ficam num card só.

**Regra que não muda:** nada roda sozinho. Sugestão automática (do Vendedor Piloto ou de uma IA) só vira comando depois da
confirmação; executar sem confirmação, em lote ou num horário marcado, é outra autorização, à parte, e só depois de semanas
de comandos confirmados sem erro. As rotas de escrita usadas são só as da documentação vigente do ML — e são conferidas pela
sonda e por uma página oficial colada pelo dono antes do 1º PR de cada comando, como foi com a leitura.

## O conector do Jodda (MCP) — o que ele entrega e o que isso ensina (23/12/2026)

**De onde vem (o dono, 22-23/12):** ligou o conector oficial do Jodda (`https://mcp.joddaia.com.br/mcp`) no Claude, na conta
da **AMBTotal** (o Jodda é só dela), e pediu: "veja tudo q podemos pegar de indicadores pra nosso agentes … Pegue todas
ideias, rotas, acessos, chamadas, etc." O conector serve **ao chat** (comparar e conferir); **o sistema não depende dele** —
cada indicador abaixo é lido pela API do próprio marketplace, nas três empresas. A permissão de escrita no cadastro do
Jodda foi exigida pra conectar; quem usa o conector só lê (toda escrita lá pede prévia e confirmação do dono).

**As ferramentas do conector e o que cada uma devolve** (conferido chamando, 23/12):

| Ferramenta | O que devolve | Pra nós vira |
|---|---|---|
| `resumo_vendas` | faturamento, pedidos, ticket médio, unidades, lucro, margem (antes e depois do Ads), imposto, **previsão do mês**, Ads por marketplace, comparação com o período anterior, quebras por marketplace, conta, CNPJ, **UF** e **logística** (Full × Flex × Coleta, com faturamento e lucro de cada uma) | passo 12 |
| `resumo_ads` (níveis cnpj → conta → produto → anúncio → campanha) | gasto, receita atribuída, ACOS, ROAS, cliques, conversões, custo por unidade, **gasto sem venda**, anúncios sem vínculo, gasto **não atribuído**, participação do Ads no faturamento (TACOS), cobertura (contas com Ads × contas vendendo) | passos 4, 5 e 13 |
| `consultar_produtos` (resumo, lista, **curva ABC**, detalhe, anúncios, kit, sem custo, categorias/marcas/fornecedores) | por SKU: faturamento, unidades, custo, comissão, frete, desconto, imposto, repasse, lucro, margem, cancelados e taxa, variação contra o período anterior, em quantos anúncios/marketplaces vendeu, **margem mínima e ideal** (por padrão 5% e 15%) e uma **ação** por produto ("Campeão" etc.) | passos 1, 2, 3 e 14 |
| `cancelamentos` | quantidade, faturamento e lucro perdidos, taxa, por marketplace, os produtos mais cancelados (com taxa por SKU), logística, UF, comparação | passo 15 |
| `consultar_financas` (DRE e movimentações) | receita bruta → devoluções e cancelamentos → impostos → promoções e frete → envios Flex → receita líquida → tarifas → custo da mercadoria → publicidade (ML, Shopee, Amazon, TikTok) → Full do ML → resultado das devoluções → **margem de contribuição** → despesas → **lucro líquido**; ponto de equilíbrio, índice de cobertura, margem de segurança, se o imposto é estimado ou da DAS paga | passo 16 |
| `listar_pedidos` / `pedido` | por item: comissão, frete, desconto, custo, imposto, lucro, margem, repasse, logística, UF; filtro "alterados desde" (pra sincronizar) | já temos no histórico |

**O que os avisos do Jodda ensinam (armadilhas que valem pra nós também):**
- **Shopee Ads não casa por anúncio:** o Ads da Shopee identifica o anúncio pelo `product_id` numérico e a venda pelo SKU —
  não há chave comum; o ACOS da Shopee se mede por **produto**. Parte do gasto da Shopee não é atribuída a SKU nenhum
  (formatos que a Open API não detalha) e fica fora das linhas: o total vem separado, nunca somando linhas.
- **Amazon Ads só tem gasto** (sem receita atribuída, clique nem campanha): ACOS/ROAS dela são "sem dado", nunca zero; dela
  só se mede o TACOS (gasto ÷ faturamento). O gasto de um dia só fica final em D+2.
- **TikTok Ads** na DRE é a recarga do saldo paga com o dinheiro da loja; o anúncio cobrado no pedido já está na tarifa.
- **ACOS ≠ participação:** ACOS é gasto ÷ receita que o marketplace atribui ao anúncio (o número do painel do ML);
  participação/TACOS é gasto ÷ faturamento total. Perguntas diferentes, nunca trocar uma pela outra.
- **Três lucros diferentes:** produto (sem Ads), dashboard (com Ads) e DRE (com Ads, Full e despesas). Cada tela diz qual é.
- Campanha nominal só existe no ML; nome, status, orçamento e ACOS alvo da campanha são o estado **de hoje**, não do período.
- `impression_share` e perdido por orçamento costumam vir vazios no coletor deles; na API do ML eles vêm no **detalhe da
  campanha** (`…/product_ads/campaigns/{id}` com essas métricas) — nós lemos de lá.

**Passos novos na fila** (mesma regra: só leitura, multiempresa, aceite contra o Jodda na AMBTotal):

| # | Passo | Entra | Aceite |
|---|---|---|---|
| 12 | **Resumo de vendas com previsão, UF e logística** | previsão do mês, quebra por UF e por logística (Full × Flex × Coleta/Agência, com lucro), comparação com o período anterior | bate com `resumo_vendas` do mesmo mês na AMBTotal ou a diferença é explicada |
| 13 | **Ads da Shopee, TikTok e Amazon na mesma régua** | Shopee por produto (com o não atribuído à parte), TikTok pela recarga, Amazon só gasto/TACOS; a cobertura "contas com Ads × contas vendendo" | idem, contra `resumo_ads` |
| 14 | **Curva ABC e a ação por produto** | ABC por faturamento ou unidades; a ação ("campeão", "revisar", "parar"…) a partir da margem mínima/ideal e da variação — vira o rótulo que o Vendedor Piloto já usa | a lista bate com `consultar_produtos` (abc e lista) |
| 15 | **Cancelamentos** | taxa e prejuízo de cancelamento por marketplace, produto, logística e UF (já temos a varredura dos cancelados — falta a análise) | contra `cancelamentos` |
| 16 | **DRE por empresa** | a cascata acima, mês a mês, com ponto de equilíbrio e margem de segurança; imposto estimado × DAS | contra `consultar_financas` (AMBTotal) — desdobrado em `docs/NORTE-DRE.md` (23/12) |

## Foto de referência — Jodda, AMBTotal, 01 a 21/12/2026 (prints do dono, 22/12)

Pra conferir os passos 3 e 4 contra o Jodda no mesmo período e conta.

Os valores saíram daqui em 26/12/2026: este repositório é público, e nele não entra faturamento, gasto nem lucro das empresas. Os
números do Jodda se leem na hora pelo conector dele (`resumo_ads`, `consultar_produtos`), no mesmo período e conta.

Notas pra comparar sem se enganar: o próprio Jodda mostra dois números pra margem pós-Ads (no painel e na aba
de anúncios patrocinados) e dois pro investimento (no painel e nas campanhas); os dados de Ads chegam com 1 dia de atraso (o dia
anterior depois das 10h30); e o custo no Jodda vem do cadastro DELE ("sem vínculo no cadastro" em todos os anúncios
patrocinados) — o nosso vem do Bling. Diferença de custo explica diferença de lucro.
