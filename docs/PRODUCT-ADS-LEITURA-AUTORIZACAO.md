# Product Ads — o pedido de autorização pra LEITURA real (Girassol)

**Estado: AUTORIZADO pelo dono em 23/12/2026** (seção 8) — na Girassol e na **AMBTotal** — e ligado em `lib/ads-coleta.js`
(a rotina da madrugada de cada uma). Este documento é o limite que a leitura respeita; `ADS_LEITURA_REAL=desligada` no Render desliga sem deploy. Pedido da revisão
consolidada do ChatGPT (14/12/2026), etapa 3: "Nenhuma primeira consulta real deverá acontecer sem apresentação prévia ao
proprietário e sua autorização específica."

Só LEITURA. Nada aqui cria, muda ou pausa campanha, orçamento ou anúncio.

## 1. Pra que serve

Trazer o que o vendedor precisa e hoje não tem de fonte oficial: o orçamento de cada campanha, o gasto, os cliques e as
vendas atribuídas ao Ads por anúncio. Com isso o otimizador e a gaiola da verba trabalham com o número real em vez do
fictício — ainda em SOMBRA (o vendedor recomenda, o dono decide, nada é executado).

## 2. As rotas (todas GET, cabeçalho `api-version: 2`)

| Rota no cliente | Caminho | Pra quê | Estado |
|---|---|---|---|
| `campanhas` | `/advertising/MLB/advertisers/{advertiser_id}/product_ads/campaigns/search` | as campanhas com orçamento e métricas do período | vigente na documentação |
| `adGroupsPorItens` | `/advertising/MLB/advertisers/{advertiser_id}/product_ads/ad_groups/search?filters[item_ids]=…` | achar o `ad_group_id` de cada anúncio do piloto | vigente |
| `adGroupsDaCampanha` | `/advertising/MLB/product_ads/campaigns/{campaign_id}/ad_groups/metrics` | as métricas de cada grupo da campanha | vigente |
| `adGroup` | `/advertising/MLB/product_ads/ad_groups/{ad_group_id}` | o detalhe de um grupo (tipo ITEM, FAMILY ou CATALOG) | vigente |
| `anunciosDoAdGroup` | `/advertising/MLB/product_ads/ad_groups/{ad_group_id}/ads` | separar por anúncio os grupos FAMILY/CATALOG | vigente |
| `anunciante` | `/advertising/advertisers?product_id=PADS` (**`Api-Version: 1`**) | descobrir o id do anunciante da conta no MLB | vigente — conferido na página oficial colada pelo dono em 22/12/2026 (atualizada em 15/12) |

**Desligadas — o cliente recusa montar (lista negra):** toda a família `/marketplace/advertising/…`;
`/advertising/product_ads/ads/search`; `…/campaigns/{id}/ads/metrics`; `…/product_ads/items`; `/advertising/product_ads_2/…`.
Foram desligadas entre 27 e 30/05/2026; uma resposta 200 delas não prova que são suportadas (pacote do piloto).

## 3. Quanto vai chamar

Uma rodada por dia, depois das 10h (as métricas do dia anterior ficam prontas nesse horário, pelo pacote do piloto; a
atribuição fecha 14 dias depois do clique).

Por rodada: `campanhas` = 1 chamada a cada 50 campanhas · `adGroupsDaCampanha` = 1 por campanha · `anunciosDoAdGroup` =
1 por grupo FAMILY/CATALOG que gastou no dia · `adGroupsPorItens` = só quando entra SKU novo no piloto.

Exemplo: 10 campanhas e 20 grupos FAMILY/CATALOG com gasto → cerca de **31 chamadas por dia**. O cliente conta toda
chamada (`chamadas()`), pra conferir contra este número.

## 4. O que é coletado

- **Campanha:** id, nome, situação, orçamento diário, ROAS objetivo; custo, cliques, impressões, unidades e valor das
  vendas diretas e indiretas, unidades e valor orgânicos.
- **Ad Group:** id, tipo, campanha, id externo (o anúncio, no tipo ITEM), situação e as mesmas métricas.
- **Nada de comprador, pedido, endereço, mensagem ou pagamento:** essas rotas não trazem, e o cliente só guarda os
  campos acima.

## 5. Onde fica, por quanto tempo, com quem

- **Onde:** no disco do serviço Mover-Pedidos (Render), na pasta da Girassol: `agentes-preco/ads-ml/AAAA-MM-DD.json`, uma
  foto por dia (o dia lido é D-2, já consolidado: a madrugada roda antes das 10h). Sem token, sem dado de comprador.
- **Retenção:** 13 meses (396 dias), depois apagado pela própria rotina.
- **Com quem:** com ninguém. A IA está desligada; nenhum dado vai pra API de IA, planilha ou outro serviço.

## 6. Pendências

**Contratuais (do dono):**
- Termos do programa de desenvolvedores, cláusula 5.4 (enviar dado a terceiros): o Render hospeda o serviço. É a
  pergunta pronta do anexo C do pacote, que o dono decide se envia ao Mercado Livre.

**Técnicas (a conferir antes da primeira leitura real):**
- ~~O caminho exato da consulta do anunciante~~ — conferido em 22/12/2026 (a página oficial que o dono colou).
- ~~A permissão de Product Ads no aplicativo do ML que vai ler~~ — conferida em 22/12/2026 (print do dono): o app
  **Envio NFe Bling x MLivre** (o `ML_CLIENT_ID` da Girassol no Render) tem "Publicidade de um produto" em leitura e
  escrita. O cliente só faz GET; a permissão do app não é mexida (é o mesmo app do envio de NF).
- Se a conta não tiver Product Ads habilitado, a resposta é 404 "No permissions found for user_id". O cliente devolve
  `SEM_PRODUTO_ADS`; habilita-se em Mercado Livre > Meu perfil > Publicidade.
- O tamanho máximo de página e de `filters[item_ids]`. O cliente usa 50 por página e para em 40 páginas: lista
  incompleta vira "não sei", nunca lista menor.
- O limite de chamadas por minuto da aplicação.
- A janela de 90 dias das métricas (vem do pacote): a vigência tem que ser conferida na documentação.

## 7. Como o cliente se comporta com erro

| Resposta | O que vira | O que o vendedor faz |
|---|---|---|
| 404 "No permissions found for user_id" | `SEM_PRODUTO_ADS` | não propõe Ads; avisa o dono |
| 401 / 403 | `SEM_PERMISSAO` | idem |
| 429, 5xx, falha de rede, corpo fora do formato, paginação que não fecha | `NAO_SEI` | tenta na próxima rodada; o número NÃO vira zero |

## 8. O que o dono autoriza (preencher)

- [x] a leitura das rotas **vigentes** da seção 2, só na conta da Girassol, 1 vez por dia;
- [x] guardar os campos da seção 4 por 13 meses no disco do serviço;
- [x] a decisão sobre a cláusula 5.4: **seguir sem enviar a pergunta ao ML** — o dado fica onde já ficam as vendas, as
  tarifas e as devoluções do ML (Render e Supabase), como hoje.

Autorizado por: Diego (o dono), no chat, em 23/12/2026 — "Sem problemas ler dados ads. Pq teria problema?" … "Sem
problemas. Só nao podemos ferir as normas do mlivre e de repente eles nos bloquearem, pois este ano ficaram rígidos qto a
IAs operando no sistema e tiveram ate casos de conta derrubad[a]".

**23/12/2026 — a AMBTotal entra** (o dono, no chat): "acho q a gente pode melhorar, e fazer na AMBTotal. Os testes e tal.
Isto porque a Girassol está fazendo inventário até fim deste mês, iniciando vender só em 1/1/27 quando tambem mudar pra
Lucro Presumido. Contudo, a AMBTotal está vendendo no MLivre nos outros marketplaces, não parou … a gente já sobe e liga
lá, e começa a tratar lá". Mesmas regras (rotas, volume, campos, 13 meses, cláusula 5.4) da Girassol. Lê com o app do ML
da AMBTotal (o `AMB_ML_CLIENT_ID` do Render); a permissão "Publicidade de um produto" desse app é conferida pelo dono no
DevCenter, logado na conta da AMBTotal. Sem ela, a etapa da madrugada aparece como `SEM_PERMISSAO` e nada mais acontece.

**23/12/2026 — testar na hora:** a rota do admin `<prefixo>/ads-leitura?agora=1` roda só a leitura de Ads, e `&dia=AAAA-MM-DD`
escolhe o dia lido (até ontem). O dono: "amanhã não, vamos resolver isso hoje, testar hoje". Cada dia lido continua com uma
tentativa só (são ~3 a 31 chamadas por dia, o mesmo volume da seção 3).

**25/12/2026 — os dias que faltam e o parcial de hoje:** vendo "Só 32 de 90 dias foram lidos", o dono perguntou "Pq nao le o
resto tudo?", e pediu os períodos "hoje, ontem, 3 dias". Entraram: (a) na madrugada, até 10 dias que faltam, do mais antigo pro
mais novo (o ML apaga depois de 90 dias), e um botão do admin que lê todos os que faltam de uma vez; um dia por vez, com a mesma
pausa entre as chamadas e parada no 1º erro; cada dia só é lido uma vez, então isso acaba. (b) quando o admin abre "Hoje",
"Ontem", "3 dias" ou um período que chega até ontem, 3 chamadas (o anunciante e as campanhas de cada dia), no máximo de 15 em 15
minutos. As mesmas rotas, só GET, só nas empresas acima. Se uma leitura falhou (429, sem permissão, fora do ar), as outras esperam
15 minutos.

**25/12/2026 — o anúncio de cada grupo:** a foto diária traz o gasto por Ad Group, sem dizer o anúncio. `lib/ads-por-anuncio.js` pergunta
o grupo de cada anúncio ativo (`adGroupsPorItens`, rota já autorizada acima), um por chamada: uma vez por anúncio novo e uma vez
por semana pros outros (na AMBTotal, cerca de 55 chamadas na 1ª vez), até 150 chamadas por rodada, contando todas, com a mesma pausa e parada no 1º erro.

**A condição do dono, que vale pra todo PR daqui pra frente: não ferir as normas do Mercado Livre.** Por isso a leitura:
- usa só a API oficial, com o app e o token da própria empresa (o mesmo do envio de NF), nas rotas da documentação vigente;
- só GET — nada cria, muda ou pausa campanha, orçamento, preço ou anúncio; nenhuma IA age na conta;
- 1 vez por dia, poucas chamadas (seção 3; mais o que está em "25/12/2026", acima), com ritmo e parada no 429 — nunca varredura em massa;
- não usa navegador, raspagem de tela nem rota não documentada;
- qualquer passo que ESCREVA no ML (executar uma recomendação) é outra autorização, à parte.

## Fontes

As páginas oficiais não abrem para leitura automática. As rotas acima vêm dos trechos oficiais indexados das páginas
abaixo, e precisam ser conferidas pelo dono no navegador antes de autorizar:
- [Product Ads — leitura](https://developers.mercadolivre.com.br/product-ads-leitura)
- [Product Ads para Catálogo e User Products — leitura (Ad Groups, endpoints descontinuados)](https://developers.mercadolivre.com.br/pt-br/product-ads-para-catalogo-e-user-products-leitura)
- [Termos e condições do programa de desenvolvedores](https://developers.mercadolivre.com.br/pt_br/termos-e-condicoes)
