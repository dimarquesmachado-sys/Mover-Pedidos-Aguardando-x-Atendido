# Girassol Ads — o piloto de Product Ads (diário das etapas)

> O dono, 13/12/2026, trouxe o pacote **Girassol Ads** (instruções em 10 etapas, código, planilha e testes) pra rodar como
> piloto: descobrir quais estratégias aumentam a contribuição em reais **depois** de custos, publicidade e IA, com Product
> Ads do Mercado Livre na Girassol. Autorização desta fase: diagnóstico, protótipo, simulação e testes locais.
> **Fora desta fase:** implantação, chamada paga, dado real de comprador e qualquer operação comercial (anúncio, preço,
> campanha, orçamento). Nada aqui liga coisa nenhuma no servidor.

Cada etapa registra cinco campos: **situação · arquivos · evidência de teste · pendência · próxima ação**.

## O pacote recebido (conferido em 13/12/2026)

Os 27 arquivos chegaram: 24 anexos soltos + os 3 de `render/` (`ponte.cjs`, `product-ads.cjs`, `rodada.cjs`) num texto
único, reconstruídos e conferidos pelo tamanho e pelo SHA-256 informados (os três batem). O `Girassol-Ads.xlsx` chegou
duas vezes, com tamanhos diferentes e **o mesmo conteúdo célula por célula** (6 abas; cabeçalhos iguais ao `contrato.json`).
O pacote fica FORA do repositório por enquanto (pasta de trabalho) — entra quando a etapa que o usa tiver PR.

| Arquivo | SHA-256 (início) |
|---|---|
| `simular.cjs` | `91358ee48c28` |
| `planilha/Motor.gs` · `planilha/Fluxo.gs` | `4cee4ecde587` · `30d0475cdae9` |
| `render/equipe.cjs` · `ponte.cjs` · `product-ads.cjs` · `rodada.cjs` · `girassol.py` | `4033058cb363` · `dfcb665d8c1c` · `0c54f7e4d4cb` · `88dba9934ef0` · `e4f14c893105` |
| `amostra/dados.json` · `lote.json` · `resultado.json` | `114f67f7736a` · `51c4eaf89e21` · `4fc8800c5dd2` |

## Etapa 01 — localizar o sistema certo e reproduzir a base

- **Situação:** feita (sem nenhuma chamada à loja).
- **Arquivos:** nenhum do repositório mudou; este documento é o registro.
- **Evidência de teste** (Node 22.23.5, Python 3.13, sem rede):
  - `node simular.cjs amostra/lote.json` → **idêntico** ao `amostra/resultado.json` (90 propostas, 90 decisões, 5 no
    placar, `executar: false`). SIM-001: BLOQUEADO, preço mínimo R$ 150,15, folga por unidade −R$ 0,10 — o caso 01 do anexo D.
    Na amostra: 41 SIMULAR, 48 REVISAR, 1 BLOQUEADO.
  - `node render/equipe.cjs` → 5 carteiras de 18.
  - `node --test testes/*.test.cjs` → **27 de 27**; `python3 -m unittest` → **10 de 10** (a mesma contagem da entrega de
    referência).
- **A instância da Girassol, confirmada no código** (main de 13/12/2026): o checkout/dashboard da Girassol é
  `girassol-backup-offline/` (rotas com o prefixo `/girassol-backup-offline`); no histórico (`vendas_historico`) a empresa
  vem na coluna `empresa` e o canal do Mercado Livre é `canal = 'ml'` (`lib/checkout/backfill-motor.js` grava assim);
  datas no fuso de São Paulo. A versão no ar só se confere no Render (daqui não alcanço) — o deploy é automático a cada
  merge na `main`.
- **Os módulos que o pacote cita — todos existem na `main`:** `girassol-backup-offline/gbo-app.js`, `…/historico.js`,
  `lib/checkout/painel/dashboard.html`, `lib/checkout/painel/empresas.js`, `lib/checkout/historico.js`,
  `lib/checkout/backfill-motor.js`, `lib/custo.js`, `lib/custo-composicao.js`, `lib/checkout/custo-empresa.js`,
  `lib/checkout/fonte-financeira.js`, `lib/checkout/chat-analise.js`, `lib/checkout/chat-olhos.js`,
  `lib/checkout/anuncios-ml.js`, `lib/checkout/anuncio-produto.js`, `lib/checkout/ml-billing.js`,
  `lib/ml-fatura-cartao.js`, `lib/galpao-estoque.js`, `estoque-girassol/blingProdutos.js`,
  `lib/checkout/expedicao-consulta.js`, `lib/checkout/reputacao-ml.js` e `lib/checkout/sondas-marketplace.js`.
  A rota `/historico-linhas` existe (`lib/checkout/historico.js`).
- **Pendência — três divergências entre o pacote e o repositório:**
  1. **Os caminhos de Product Ads.** O pacote usa `/advertising/MLB/advertisers/{id}/product_ads/campaigns/search` e diz
     que `…/product_ads/ads/search` foi descontinuado em maio/2026. A sonda do repositório (`lib/checkout/sondas-marketplace.js`),
     rodada na conta da Girassol em **15/11/2026**, registrou outra coisa: na família `/marketplace/advertising/{site}/…`,
     o `…/ads/search` **respondeu** e o `…/campaigns` deu 404 de verdade (o `…/campaigns/search` ficou como candidato).
     E o chat de análise lê hoje o Product Ads de um anúncio por `GET /marketplace/advertising/{site}/product_ads/ads/{id}`.
     Regra da casa: resposta real > caminho que já funciona > documentação. Antes do extrator, uma sonda só-leitura na
     conta da Girassol compara as duas famílias (`/advertising/MLB/…` e `/marketplace/advertising/MLB/…`).
  2. **"Só Girassol" × "multiempresa sempre".** O pacote pede pra não misturar AMB e GOOD; a regra do dono é que todo
     código nasce no `lib/` com a empresa como parâmetro. Os dois cabem juntos: código único, ligado só na Girassol pela
     configuração, dado de uma empresa nunca na conta de outra.
  3. **Duas gaiolas.** A gaiola do pacote (`Motor.gs`) decide verba de Ads; a do PR #1294 (`lib/agente-preco-gaiola.js`)
     decide preço. Elas concordam no essencial — mudar preço exige recotar tarifa e frete (o Motor manda pra REVISAR; a peça
     de margem exige tarifa medida no preço novo) — mas a conferência final no servidor tem que ser UMA só quando as duas
     ações existirem. Anotado, não mexido agora.
- **Próxima ação:** etapa 03 (o extrator), depois da sonda que resolve a divergência 1.

## Etapa 02 — permissões e destino dos dados

- **Situação:** matriz montada a partir do código e da documentação; **as autorizações em si dependem do dono e do Mercado
  Livre** (eu não abro o DevCenter nem mando chamado em nome de ninguém).
- **Arquivos:** este documento.
- **Evidência:** as leituras que o sistema JÁ faz na conta da Girassol respondem (o dashboard roda com pedidos e
  faturamento do ML há meses; a sonda de 15/11 leu anúncios, promoções e Product Ads). A página dos Termos do Programa de
  Desenvolvedores **não abriu daqui** (o site recusou a leitura automática) — a cláusula 5.4 citada pelo pacote não foi
  conferida no texto original.

Classificação de cada uso: **A** documentado e autorizado · **B** documentado, autorização pendente · **C** sem
documentação confirmada · **D** vedado nesta fase. Em B, C e D a operação real fica DESLIGADA.

| Recurso (origem → finalidade) | 1. Consulta pelo app da Girassol | 2. Estatística derivada (vendas, conversão, ROAS) | 3. Render · Sheets · IA | 4. Escrita comercial |
|---|---|---|---|---|
| Pedidos, itens, tarifas e frete (`/orders`, `/shipments/…/costs`, faturamento) → margem | **A** — em uso no dashboard | **C** — é o que o dashboard já calcula; a pergunta do anexo C cobre | Render: **A** (é onde o sistema roda) · Sheets: **C** · IA: **C** (ver nota) | não se aplica |
| Anúncios, preço, promoções (`/items`, `/seller-promotions`) | **A** — lidos pelo chat e pela sonda | **C** | Render **A** · Sheets **C** · IA **C** | **D** (preço e promoção: PR próprio, depois da sombra) |
| Automatização de preço (`/pricing-automation/…`) | **B** — ainda não lido pelo sistema; sonda primeiro | — | Render **A** | **D** |
| Product Ads — anunciante, campanhas, grupos, anúncios | **B** — respondeu na sonda de 15/11, mas a permissão no DevCenter e o caminho atual precisam de conferência | **C** — cláusula 5.4 a confirmar por escrito | Render **A** · Sheets **C** · IA **C** | **D** — não há rota de escrita documentada pro app; nada de PUT deduzido de GET |
| Visitas (`/items/visits`) | **A** — lidas pelo chat | **C** | Render **A** · Sheets **C** · IA **C** | não se aplica |
| Custo, prazo de reposição, estoque do galpão (dados próprios, não do ML) | dado próprio | dado próprio | liberado por ser dado da empresa | não se aplica |
| Comprador (nome, CPF, endereço, mensagem, pedido individual) | — | — | **D** — nunca sai do sistema | — |

**Nota — o chat de análise já manda agregados pra IA.** Desde 14/11 o chat do dashboard envia à API da Anthropic agregados
de venda por SKU (sem dado de cliente). Pela régua do pacote isso é **C** (sem documentação confirmada). Não desliguei nada:
é decisão do dono, e a mesma pergunta ao suporte cobre os dois usos.

- **Pendência (do dono):**
  1. um print das **permissões do app da Girassol** no DevCenter (*editar o app → Permissões*), principalmente a de Publicidade;
  2. decidir se manda a **pergunta pronta ao suporte** (anexo C do pacote) — ela cobre a cláusula 5.4, o Render, o Sheets e
     a IA. Eu não envio por você;
  3. os **parâmetros comerciais de verdade** (o piso de 10%, os R$ 2 por unidade, os R$ 50/dia e R$ 1.500/mês por agente
     são exemplos da simulação).
- **Próxima ação:** com o print, fechar a coluna 1; com a resposta escrita do ML, as colunas 2 e 3. Até lá, só dado
  fictício (ciclos `SIM-`) passa pela ponte com o Sheets — que já é o que o código do pacote exige.

## Etapas 03 a 10

| Etapa | Situação | Depende de |
|---|---|---|
| 03 extrator agregado (empresa + canal no servidor) | não iniciada | a sonda da divergência 1 (pra parte de Ads); vendas/custos já podem ser agregados |
| 04 leitura central de Product Ads | não iniciada | etapa 02 (permissão) + sonda |
| 05 gaiola financeira | **reproduzida localmente** (`Motor.gs`, 27 testes) | trazer pro servidor junto com a 03 |
| 06 carteiras dos cinco | **reproduzida localmente** (`equipe.cjs`, 18 por agente, 6 por curva) | a curva ABC do dashboard pra dado real |
| 07 Google Sheets | ponte testada com planilha simulada (testes `planilha` e `ponte`) | cópia privada do Sheets + Apps Script, feitas pelo dono |
| 08 qualidade das decisões | não iniciada | 03 e 04 |
| 09 placar no painel | não iniciada | 03 a 06 |
| 10 homologação (10 SKUs) | não iniciada | autorizações da etapa 02 |
| 11 a 20 (revisão do ChatGPT, 13/12) | **analisadas** — parecer, classificação e prioridade na seção abaixo | decisões do dono listadas no fim |

**Parada de emergência (vale desde já):** o piloto não tem nada ligado; quando tiver, parar = interromper os ciclos,
suspender a ponte, revogar o segredo do Web App. Parar o integrador **não** para campanha já ativa — isso se confere no
Administrador de Publicidade.

## Etapas 11 a 20 — a revisão do ChatGPT (13/12) e a análise crítica do Claude

O dono trouxe, no mesmo dia, uma segunda revisão do ChatGPT: dois defeitos no código do pacote e dez etapas novas (11 a
20), com o pedido de **análise crítica antes de implementar** — "não concorde automaticamente". O ChatGPT vai fazer uma
segunda avaliação independente; por isso o parecer vem organizado pelos temas que ele pediu. Nada abaixo liga coisa
nenhuma: tudo segue em simulação.

### 1. Os dois defeitos — reproduzidos no código do pacote

Rodei o `Motor.gs` do pacote (o mesmo do `simular.cjs`) com os 90 anúncios fictícios, por um script fora do repositório:

- **Etapa 13 (a ordem decide a verba) — confirmado.** Invertendo as linhas: **20** anúncios com verba diferente, **19** com
  ação diferente, o **SIM-004 vai de R$ 50 a zero** (Delta). Em 20 embaralhamentos, o pior caso mudou 16 verbas. Causa: o
  `planoBase` anda linha a linha e cada agente gasta o saldo do dia (`livre`) com o primeiro elegível que encontra — na
  amostra cada um tem R$ 50/dia, então o primeiro leva tudo.
- **Etapa 14 (o placar não reage) — confirmado.** Todas as propostas em PAUSAR/REVISAR com verba zero: o placar dos cinco
  fica **idêntico** (só `ads_proposto` cai de 50 pra 0). Causa: o `avaliar` soma a contribuição histórica da carteira
  (`base_mc`, `ads`) e o `delta_mc` medido no preço proposto — nenhum dos dois depende da verba proposta.
- **O mesmo tipo de defeito existia no nosso código:** nos agentes de preço (#1294), quando o teto de mudanças do dia
  aperta, passava quem chegava primeiro na lista. Consertado em PR próprio — ordem fixa pelo conteúdo e rodízio (quem
  ficou pra trás passa primeiro no dia seguinte), provado com 20 ordens diferentes dando as mesmas decisões.

### 2. Arquitetura dos agentes e das skills

- **Quem decide os números não deve ser um modelo de IA.** Os "cinco vendedores" viram cinco jogos de parâmetros do mesmo
  otimizador determinístico: mesmo dado → mesma decisão (que é justamente o conserto da 13), testável por mutação, custo
  zero. A IA entra onde ela é boa: escrever a avaliação periódica de cada estratégia (os itens da etapa 16), explicar
  anomalias e propor hipóteses — que o dono aprova antes de virar parâmetro.
- **O caminho de uma decisão:** dados agregados (servidor) → estratégia propõe → margem medida no preço/verba propostos →
  **gaiola única no servidor** → diário → efeito (hoje: só simulado). É o desenho do #1294 — **que está na `main`, mas não
  está ligado**: nenhuma rota nem rotina do servidor chama a rodada, e nenhuma empresa tem o `_agentes-preco.json`
  (correção: a primeira versão deste parecer dizia "já no ar em sombra"; o ChatGPT apontou, e o código confirma). Ads
  entra como a segunda ação, passando pela mesma porta.
- **Uma gaiola só.** A do pacote mora na planilha (`Motor.gs`); a de preço, no servidor. A conferência final tem que ser
  uma, no servidor: portar a lógica do `Motor.gs` pro `lib/` (já com o conserto da 13); a planilha vira tela e entrada.
- **"Skill" = função testada no `lib/`** com a empresa como parâmetro (não um texto pro modelo), construída quando uma
  decisão consumir. Das 30 da etapa 12, ~12 já existem no repositório, algumas em parte (tabela na seção 10). As etapas 11 e 12 no tamanho
  proposto são meses; a 11 vira pesquisa curta com prazo, e nenhum código de terceiro entra sem revisão (de acordo).
- **Gerente (etapa 18):** primeiro um auditor determinístico (regras, desperdício, comportamento fora do padrão) — barato e
  testável; o relatório executivo escrito por IA vem depois, em cima dele. Nem ele nem os vendedores escrevem na gaiola:
  a configuração é arquivo do dono, os agentes só leem.
- **Etapa 20:** como princípio, sim; construir agora, não. Multiempresa já é o padrão; versionar estratégia = configuração
  + diário; reverter = voltar a configuração anterior.

### 3. Inteligência das estratégias comerciais

- **Hoje as cinco diferem quase só em QUANTO gastam.** No `planoBase`, todas passam pelos mesmos filtros e usam o mesmo teto
  diário (`limiteDia`); o que muda é a fração (`fUso` de 0,35 a 0,95) com gatilhos de limiar fixo (Beta com conversão ≥ 5%,
  Gama com ACOS < 8%...). O campeonato acabaria medindo nível de gasto, não estratégia.
- **Proposta:** cada estratégia é uma **função-objetivo** sobre as mesmas grandezas estimadas, com as mesmas travas —
  contribuição incremental esperada, confiança, cobertura de estoque contra o prazo, idade do estoque, curva:
  Alfa = mais contribuição por real; Beta = volume sob piso de margem; Gama = eficiência de Ads (ROAS objetivo com piso);
  Delta = vender o estoque no prazo (a `cobertura` do #1294); Omega = recuperar curva C e encalhados. A decisão vira
  "ordenar oportunidades por objetivo e distribuir a verba" — a etapa 13 já é isso.
- **Preço e Ads são a mesma alavanca vista de dois lados** (baixar preço × anunciar mais). Com as duas ações na mesma porta,
  a estratégia escolhe a combinação — e a gaiola mede a margem com as duas juntas.

### 4. Segurança da gaiola financeira

O que a gaiola do pacote já faz bem: piso de margem em % e R$, saldo diário e mensal por agente, amostra mínima (7 dias,
3 pedidos pagos, 20 cliques), atribuição incoerente bloqueia, Ads não financiado por venda orgânica, ruptura bloqueia.
O que falta, e o #1294 já resolve pra preço:

- **Mora numa planilha** — editável por quem tiver acesso. A conferência que vale tem que estar no servidor.
- **Tarifa como percentual único** (`taxa_pct`): a do ML tem taxa fixa por faixa de preço e por tipo de logística, e o frete
  muda na faixa do frete grátis — o `preco_min` calculado com taxa plana erra justamente perto dessas faixas. No #1294 a
  margem só vale com tarifa e frete medidos **no preço proposto** (senão `MARGEM_DE_OUTRO_PRECO`, adia).
- **Sem regime tributário:** Simples (teto de receita) e Presumido (folga de imposto) mudam o piso; o #1294 trata.
- **Sem teto da empresa** independente da tabela dos agentes: a soma dos cinco precisa de um limite próprio, no servidor.
- **"Não sei" ≠ "pode":** no #1294 todo dado desconhecido adia (`NAO_SEI_*`); a do pacote cobre parte (atribuição), não
  tudo (situação do anúncio, automatização, promoção, histórico de mudanças).
- **Freio e registro:** desligar por variável de ambiente na porta da rodada; nenhum efeito sem linha no diário; intervalo
  mínimo entre mudanças e teto por dia — precisa do equivalente pra mudança de verba/ROAS objetivo.

### 5. Restrições do Mercado Livre

Já mapeadas (fontes em `docs/AGENTES-PRECO.md`):

- desde 18/03/2026, anúncio com **automatização de preço** tem a edição de preço por API bloqueada — a gaiola não mexe neles;
- **baixar abaixo da oferta elimina a promoção** (o preço novo vira o normal);
- **desconto automático do ML** em várias campanhas — a margem tem que vir da venda real, não da suposição;
- **tarifa:** desde 02/03 a taxa fixa depende do tipo de logística — simular no preço proposto, nunca calcular;
- **catálogo:** `price_to_win` pode diferir do que o site mostra (geolocalização, Full);
- **Ads:** o ACOS objetivo virou **ROAS objetivo**, e a leitura traz `roas_target` desde 01/2026;
- **Ads:** pela referência do pacote, métricas até 90 dias pra trás, atualizadas às 10h e atribuição de 14 dias após o
  clique — o dia só fecha depois disso;
- **caminhos:** a família `/marketplace/advertising/…` de Product Ads foi desativada em 27/05/2026 (documentação do Global
  Selling; o ChatGPT achou a busca de anúncios nessa lista). A nossa sonda tê-la visto responder em 15/11 **não prova que
  é suportada** — não usar, nem sondar. O extrator usa campanhas e grupos de anúncio (`ad_group_id`) da documentação
  brasileira vigente;
- **termos:** a cláusula 5.4 dos termos de desenvolvedor (mandar dado a terceiros: Render, Sheets, IA) ficou sem leitura
  direta — é a pergunta pronta do anexo C, que o dono decide se envia.

Sem raspagem, sem simular gente, sem endpoint inventado — de acordo com as diretrizes.

### 6. Custos mensais de IA

- **Servidor, banco e API do ML:** nada novo (Render e Supabase já pagos; API sem custo — o limite é de chamadas, e a
  coleta diária agregada é pequena).
- **IA**, pela tabela oficial (Sonnet 5.5: US$ 2 entrada / US$ 10 saída por milhão de tokens; Haiku 5.5: US$ 0,10 / 0,50;
  em lote, metade) — os mesmos valores do `PRECO_USD_MTOK` do chat de análise. Os tamanhos abaixo são estimativa minha:
  - **o desenho proposto aqui** (números sem IA; a IA escreve a avaliação semanal das 5 estratégias + gerente, ~40 mil
    tokens lidos e ~3 mil escritos cada): ~US$ 0,66 por semana no Sonnet → **~US$ 3/mês**; se fosse diária, ~US$ 20/mês;
  - **o desenho do ChatGPT** (5 agentes de IA decidindo todo dia + gerente, ~100 mil lidos e ~10 mil escritos por agente
    por dia): ~US$ 0,30 por agente por dia → **~US$ 55/mês**, e US$ 100–160/mês com as idas e voltas de ferramenta. Com
    R$ 50/dia de verba por agente (a amostra), a IA come uma fatia do que ele deveria acrescentar — e o próprio placar,
    que desconta a IA, o puniria.
- Nenhuma chamada paga sai sem orçamento aprovado pelo dono (regra do pacote, mantida).

### 7. Aprendizado e evolução dos vendedores

- **As três memórias que a etapa 15 pede separar:**
  - *operacional* = o diário (situação, números, decisão, porquê, efeito) — existe; falta o **esperado × observado**;
  - *recuperação de experiências* = consulta determinística no diário (mesmo SKU, mesma curva, situação parecida),
    resumida pra estratégia; a IA pode resumir, não inventar;
  - *treinamento de modelo* = **não precisa** (e não teria dado: milhares de decisões em meses ainda é pouco).
    O que "aprende" são os **parâmetros** da estratégia.
- **O ciclo:** hipótese → experimento com controle → efeito medido com intervalo de confiança → proposta de parâmetro →
  **aprovação do dono** → estratégia versionada → volta atrás se piorar. Nenhum agente muda a própria gaiola nem o próprio
  parâmetro sozinho (de acordo).
- **"Retorno de cada real adicional" a API não dá:** ela entrega médias (ROAS, ACOS, custo por campanha e grupo). O
  marginal só se mede variando a verba de forma controlada. Até lá: média com desconto conservador, confiança baixa, e a
  oportunidade perde o desempate. O pacote cita `lost_impression_share_by_budget` por campanha — se a sonda confirmar, é o
  melhor sinal de que mais verba compra alguma coisa.
- **Orgânico × patrocinado sim; canibalização, só com experimento:** a API traz unidades orgânicas e vendas diretas e
  indiretas, mas isso não diz se a venda patrocinada teria acontecido sem o anúncio. Só pausando num grupo de controle.
- **Etapa 19 prova a mecânica, não o lucro:** o histórico prova que não há informação do futuro, que a gaiola e a verba
  seguram e que a decisão é estável — mas não tem o contrafactual de decisões nunca tomadas. Lucro só em experimento
  controlado ao vivo. E tem relógio: **dia de métrica de Ads não coletado é dia perdido** (janela de 90 dias) — a coleta
  diária só-leitura deve começar o quanto antes.

### 8. Qualidade da competição entre os agentes

- **18 SKUs por uma semana mede sorte.** Pra medir o que cada um ACRESCENTOU: grupo de controle que não mexe (a estratégia
  `controle` já existe), **rodízio das carteiras** (cada estratégia passa por cada carteira — resolve a "carteira
  naturalmente mais rentável" melhor do que ajuste estatístico), períodos de 4 a 8 semanas e intervalo de confiança.
  O veredito sai do **intervalo da DIFERENÇA contra o controle**, com uma diferença mínima que importa em reais: superior,
  inferior, equivalente ou inconclusivo. (Correção do ChatGPT: "os intervalos de cada um se cruzam" não basta pra dizer
  empate.) Número errado é pior que ausente.
- **As três visões da etapa 14** (antes, projetado, observado) — sim; o indicador principal é o observado contra o
  controle, descontados Ads, IA e devoluções; o projetado serve pra medir a calibração (quem promete e não entrega).
- **Etapa 16: o placar não entra na decisão.** Quem está atrás perto do fim ganha arriscando mais (no último lugar, a
  variância compensa) — mostrar a distância até o primeiro empurra pra isso. O placar vai pro painel do dono e pra
  avaliação semanal, não pra entrada da proposta. A gaiola limita o estrago, mas não tira o incentivo.
- **Interferência:** as estratégias dividem a mesma conta. Campanha com anúncio de duas carteiras mistura verba; produto
  parecido em carteiras diferentes rouba venda um do outro. O pacote já exige campanha e família únicas por linha do
  ciclo — isso tem que valer também no servidor, e a família inteira fica na mesma carteira.

### 9. Onde acho que há solução melhor que a proposta

1. **Otimizador determinístico + IA narradora**, no lugar de cinco IAs decidindo: reproduzível, testável e uma fração do
   custo (seção 6).
2. **Rodízio + controle + veredito pela diferença contra o controle**, no lugar de ajuste por carteira: menos modelo, menos
   erro de medida.
3. **Depois do rodízio, realocar por evidência** (bandido multibraço com piso de exploração): a estratégia que prova ser
   melhor ganha mais carteira aos poucos, em vez de um campeonato fixo em que a pior segue gastando até o fim.
4. **Uma gaiola só, no servidor**, pras duas ações (preço e Ads), com tarifa e frete medidos no preço proposto.
5. **Começar a coleta já** (só leitura, agregada): é o único ativo que não se recupera depois.
6. **Reusar o que existe:** previsão, devoluções, faturamento do ML, reputação, estoque do WMS, diário, margem.

### 10. As 30 habilidades da etapa 12, classificadas

✅ já existe (reusar) · 🔧 dá pra fazer agora · 🔐 depende da sonda/permissão do ML · 🧪 depende de experimento · ⏳ depois

| # | Habilidade | | O que já existe / do que depende |
|---|---|---|---|
| 01 | Gestão de Product Ads | 🔐 | leitura depois da sonda; escrita é fase futura |
| 02 | ROAS objetivo | 🔐 | a leitura traz `roas_target` desde 01/2026; mexer nele é escrita |
| 03 | ACOS e TACOS | 🔐 | ACOS vem da API; TACOS = Ads ÷ venda total (a venda total já está no histórico) |
| 04 | Otimização de orçamento | 🔧 | a etapa 13 (portar + consertar), em simulação |
| 05 | Desperdício de publicidade | 🔐 | custo sem venda depois de N cliques, depois da coleta |
| 06 | Orgânico × patrocinado | 🔐 | campos de unidades orgânicas e vendas diretas/indiretas da API |
| 07 | Canibalização | 🧪 | só com grupo pausado de controle |
| 08 | Rentabilidade marginal | 🧪 | a margem por unidade ✅ (`lib/agente-preco-margem.js`, dashboard); a marginal, só variando verba |
| 09 | Elasticidade de preço | 🧪 | experimento de preço; armadilhas do ML (automação, promoção) já mapeadas |
| 10 | Precificação dinâmica | ✅ | gaiola + rodada em sombra (#1294); a mão vem depois, PR próprio |
| 11 | Promoções e descontos | 🔐 | as sondas leem promoções (`lib/checkout/sondas-marketplace.js`) |
| 12 | Competitividade de catálogo | 🔐 | `price_to_win` só-leitura, conferir permissão |
| 13 | Conversão | 🔧 | visitas (`/items/visits`) + pedidos do histórico |
| 14 | Impressões e cliques | 🔐 | `prints` e `clicks`, depois da coleta |
| 15 | Oportunidades de crescimento | ⏳ | junta 03, 13 e 14 |
| 16 | Anúncio com baixo desempenho | ⏳ | junta 13 e 14 |
| 17 | Encalhados | ✅ | relatório 🧊 Parado e espaço do WMS + estratégia `cobertura` |
| 18 | Previsão de demanda | ✅ | previsão de vendas por produto (`lib/checkout/painel-previsao-vendas.js`) |
| 19 | Sazonalidade | ✅ parcial | calendário comercial do chat de análise; só um ano de histórico = sazonalidade fraca |
| 20 | Cobertura de estoque | ✅ | estratégia `cobertura` (#1294) + WMS |
| 21 | Prevenção de ruptura | ✅ | cobertura × prazo de reposição (pacote e #1294) |
| 22 | Reposição com importação | ✅ parcial | o Plano de Compra / "a caminho" do dashboard |
| 23 | Custos logísticos e Full | ✅ | `lib/checkout/ml-billing.js`, `lib/ml-fatura-cartao.js`, `ml-full.js` |
| 24 | Devoluções e cancelamentos | ✅ | `lib/ml-devolucoes.js`, cancelados no histórico |
| 25 | Reputação | ✅ | `lib/checkout/reputacao-ml.js` (foto por dia) |
| 26 | Problemas operacionais | ✅ parcial | canário marketplace × Bling, sondas |
| 27 | Anomalias comerciais | ⏳ | o auditor determinístico (seção 2) |
| 28 | Experimentação controlada | 🔧 | é o coração da etapa 14 (controle + rodízio) |
| 29 | Aprendizado com decisões | ✅ base | o diário; falta esperado × observado |
| 30 | Retorno sobre capital | 🔧 | estoque × custo (relatório de estoque do WMS) + margem |

### 11. Prioridade

| | O quê | Precisa de |
|---|---|---|
| **P0** | ordem fixa no teto do dia dos agentes de preço | PR aberto |
| **P0** | portar a gaiola e a distribuição do `Motor.gs` pro `lib/` com o conserto da 13 (20 embaralhamentos no teste) | nada |
| **P0** | placar v2 (14): 3 visões, controle, rodízio, diferença contra o controle (superior/inferior/equivalente/inconclusivo), por curva | nada (simulação) |
| **P0** | sonda só-leitura de Product Ads → coleta diária agregada (etapas 03/04) | **OK do dono** |
| P1 | sombra por 4+ semanas; esperado × observado no diário (15); central de exceções (17); auditor (18, parte 1) | P0 |
| P2 | estratégias como função-objetivo; avaliação semanal por IA (16, sem placar na decisão); relatório executivo (18); pesquisa curta (11) | P1 + orçamento de IA |
| P3 | realocação por evidência; elasticidade e preço dinâmico com experimento; cenários históricos (19); evolução (20) | P2 |

### 12. Como trabalhar junto (a proposta do ChatGPT, 13/12)

De acordo: o Claude desenvolve com acesso ao repositório; o ChatGPT faz a revisão estratégica e técnica; o dono decide o
comercial e mergeia. O Codex segue revisando cada push. **Tudo em simulação** até haver evidência de que o sistema pode
administrar dinheiro real — e a passagem de sombra → aprovação → autônomo é decisão do dono, empresa por empresa.

### 13. O que precisa do dono (além das três da etapa 02)

- **OK pra primeira leitura real** nas rotas oficiais (campanhas e grupos), depois de apresentadas as permissões, as
  rotas, a finalidade, o volume e os dados coletados. A divergência 1 ficou resolvida pela documentação: a rota antiga não
  se usa.
- **Decidir o desenho dos vendedores:** cinco estratégias determinísticas com IA só no relatório (o que eu recomendo) ou
  cinco agentes de IA decidindo (o do ChatGPT).

### Fontes

- [Product Ads — leitura (métricas, `roas_target`)](https://developers.mercadolivre.com.br/product-ads-leitura)
- [Product Ads — lista de métricas, inclusive orgânicas](https://developers.mercadolibre.com.ar/pads-read)
- [Product Ads para catálogo e User Products — endpoints descontinuados](https://developers.mercadolivre.com.br/pt-br/product-ads-para-catalogo-e-user-products-leitura)
- [Preços da API da Anthropic](https://platform.claude.com/docs/en/about-claude/pricing)

## Vendedor Piloto 01 — a nova prioridade do dono (13/12/2026)

O dono, via ChatGPT: *"Antes de iniciarmos qualquer campeonato entre os cinco agentes, precisamos comprovar que pelo menos
UM vendedor consegue funcionar corretamente, de ponta a ponta"* … *"Quero qualidade antes de escala."* As 20 etapas
seguem valendo, reorganizadas nas Fases 1 a 10 (construção → testes → simulação histórica → sombra → avaliação do dono →
experimento controlado → comprovação → autonomia limitada → demais vendedores → campeonato).

**Fase 1, primeira peça (`lib/vendedor-piloto.js`):** o cartão de recomendação por produto, em sombra, montado das peças
que já existem — preço (estratégia `cobertura` + gaiola de preço com a margem medida no preço), Ads (`lib/ads-otimizador.js`),
promoção (margem no preço da oferta) e verba experimental de lançamento (sempre pedida ao dono, com teto, prazo, cliques e
parada). Os 14 campos pedidos; "não é possível estimar" onde não há como; "manter tudo" é decisão válida.

**A prova de inteligência** (`scripts/fixtures/vendedor-piloto/cenarios.json`, dados fictícios): os 12 cenários do dono,
cada um com a decisão esperada — se o vendedor errar, o teste falha — e a carteira de 10 (3 A, 3 B, 3 C, 1 novo).

**O que a sombra prova e o que não prova:** sem nada executado, não há o "e se ele tivesse feito" — a sombra mede a
calibração das previsões e a concordância do dono; a contribuição incremental só se prova no experimento controlado
(Fase 6), com nova autorização.

### A revisão consolidada do ChatGPT (14/12) — etapa 0, parte 2: o otimizador e o vendedor

(A parte 1, a gaiola da verba, está no PR dela, mais abaixo neste arquivo.) Cada caso virou teste com os números dele e
cada proteção nova tem mutação provada (otimizador 32/32, vendedor 35/35).

| Caso | Confirmado? | O que muda |
|---|---|---|
| 07 gasto do dia perdido | sim | o otimizador aceita `gasto_hoje` e o devolve na proposta (desconhecido = `null`, nunca zero); o vendedor o passa da ficha (`ads.gasto_hoje`). Teste integrado: o plano verdadeiro do otimizador vai pra gaiola e cabe; sem o gasto, contenção |
| 09 verba liberada pelo preço | sim (C ficava em R$ 10) | o vendedor decide o preço ANTES de distribuir a verba: o SKU cujo preço muda é travado no otimizador (`travar_expansao`) e o plano roda de novo — A 10, B 10, C 20, total 40, ociosa 10. Os totais FINAIS (`ads.final`) saem dos cartões; o do otimizador fica como auditoria |
| 5.1 lançamento com venda orgânica | sim | teste aberto segue as regras do teste com ou sem venda orgânica: perda máxima sempre para (passar dela pede nova autorização); "cliques sem venda" olha a venda PAGA |
| 5.2 Controle no vendedor | sim | configuração `estrategia: controle` → o vendedor não roda pra carteira (o orçamento dela segue contando na gaiola) |
| 5.3 cartão × valor final | sim (os dois cenários) | manchete, texto e ação de Ads saem do valor FINAL depois de todas as validações; o que o otimizador propôs fica em `ads.otimizador` |
| 5.4 anúncio desconhecido ou inativo | sim | sem situação conhecida ou fora de `active`: sem verba nova de Ads (trava), sem promoção (`NAO_SEI_ANUNCIO` / `ANUNCIO_INATIVO`), sem pedido de verba experimental. O preço já era barrado pela gaiola de preço |

Continua pra frente: a gaiola UNIFICADA (etapa 2) receberá os valores finais dos cartões — hoje o vendedor devolve o
plano do otimizador (`ads.plano_otimizador`) e os finais lado a lado.

### A revisão do ChatGPT no #1301 (13/12) — reproduzida antes de mexer

O roteiro dele (`casos.cjs`) rodou sem mudar uma linha na versão revisada e deu o que ele disse: os dois casos de margem
(venda paga −R$ 60 e +R$ 900) recebiam o mesmo AUMENTAR; o lançamento virava de REVISAR pra PAUSAR com R$ 0,10 de IA; na
carteira de 90, R$ 240,19 de aumentos sobre R$ 250 de verba adicional davam R$ 303,97 de total sem teto absoluto.

- **Feito (otimizador):** margem da venda paga com as unidades reais do Ads (sem elas, não expande); lançamento como estado
  próprio, com teste autorizado (até quando, teto, perda máxima, cliques); totais à vista (orçamento de hoje, adicional,
  aumentos, reduções, total, teto ou "sem teto total"). Os critérios dele viraram testes com os números dele.
- **Feito (vendedor):** a rodada de demonstração dos 10 (`node scripts/vendedor-piloto-rodada.js`) com valor atual,
  proposto, ação, motivo numérico, risco, dado faltante e gaiola, e os totais; previsão ≠ observado ≠ incremental.
- **Feito (14/12) — a gaiola da verba (`lib/ads-gaiola.js`):** o caso dele vira teste com os números dele (R$ 3 de folga,
  R$ 10 de exposição → R$ 7 de excesso, contenção); duas rodadas simultâneas não usam a mesma folga (fila por empresa +
  livro de reservas). Fica pra depois: preço e promoção julgados na mesma porta da verba (hoje cada um tem a sua gaiola).
- **Era o próximo — a gaiola integrada:** limites totais por empresa e por agente, por dia e por mês; consumo, reservas e a
  exposição das campanhas mantidas (inclusive fora do piloto), sem duplicar; expansão bloqueada sem limite total; o caso
  dele (R$ 1.500 − R$ 1.495 − R$ 2 = R$ 3; exposição de R$ 10 → R$ 7 de excesso, bloqueia e pede contenção) e duas rodadas
  simultâneas que não usam a mesma folga. **E o diário do vendedor** (previsão → decisão do dono → resultado).

### A revisão consolidada do ChatGPT (14/12) — etapa 0, parte 1: a gaiola da verba

Cada caso dele virou teste com os números dele (`scripts/teste-ads-gaiola.js`, blocos "GPT 01…08") e cada proteção nova
tem mutação provada (`scripts/fixtures/mutacoes/ads-gaiola.json`, g40–g67).

| Caso | Confirmado? | O que muda na gaiola |
|---|---|---|
| 01 economia não confirmada | sim (aceitava B a R$ 50 com A ainda em R$ 90) | redução proposta conta pelo orçamento de HOJE até a campanha aparecer menor; teto R$ 100 → B só R$ 10 |
| 02 consumo atrasado | sim | `consumo.coletado_em` obrigatório (validade de 1 h); mês ≥ dia; soma dos agentes ≤ empresa; gasto das campanhas ≤ consolidado (empresa, agente e Controle). Senão `CONSUMO_INCONSISTENTE`, nada expande |
| 03 base da reserva caiu | sim (o risco depende de um executor que ainda não existe) | a reserva conta do orçamento de AGORA até o destino (de R$ 10 a R$ 40 = R$ 30), até a rodada ser reconferida ou liberada |
| 04 livro incoerente | sim | totais do dia e do mês = soma dos itens (o mês recalculado pela data da reserva); totais por agente batem; id único; `liberada` booleano; data no formato; destino > origem; `hoje_c` e `aplicado_c` dentro da faixa. Senão livro ilegível, nada expande |
| 05 plano de outra empresa | sim | `plano.empresa`, `limites.da_empresa` e `consumo.da_empresa` obrigatórios e iguais à empresa da chamada; reserva de outra empresa no livro = ilegível. Senão `RECUSADA` com `EMPRESA_DIVERGENTE` |
| 06 apelidos | sim (e achado junto: o arquivo temporário do livro tinha nome fixo — duas gravações simultâneas se atropelavam) | a fila, o livro e o `liberar` usam o id canônico do cadastro central (`lib/empresas.js`); empresa fora do cadastro = recusa; temporário com nome único. Teste com as três empresas e seus apelidos ao mesmo tempo |
| 08 campanha saiu do piloto | sim | `fora_do_piloto.campanhas` (id + orçamento) concilia a reserva pelo id; sem a lista, continua conservador |

**Limitações que continuam (ditas, não escondidas):**
- A fila é do processo: protege uma instância só (o serviço roda numa). Mais de uma instância exige trava compartilhada
  ou reserva transacional no banco.
- Caso 03 por inteiro (vincular a reserva à versão da proposta e invalidar a proposta pendente) é do EXECUTOR, que não
  existe: quando existir, ele reconfere na gaiola antes de aplicar qualquer coisa.
- Conta do ML e id do anunciante ainda não estão no contrato (entram com o cliente de leitura do Product Ads).
- 5.5: o orçamento diário do Product Ads é uma MÉDIA, não um teto rígido. A gaiola conta o configurado × os dias que
  faltam; quanto a plataforma pode passar da média num dia precisa ser confirmado na regra oficial antes de qualquer
  autonomia — até lá, nenhuma autonomia.
- Casos 07 e 09 e o item 5 (lançamento, Controle no vendedor, cartão coerente, dados desconhecidos) são do otimizador e
  do vendedor: vão no PR seguinte.

### Etapa 1 — o diário do vendedor (`lib/vendedor-diario.js`, 15/12)

O que o ChatGPT pediu na seção 7 da revisão consolidada, com a base do diário dos agentes de preço (um arquivo por mês,
só acrescenta, tolera linha cortada) — mas num arquivo próprio (`vendedor-diario-AAAA-MM.jsonl`): recomendação em sombra
não é mudança de preço e não pode entrar na conta de frequência da gaiola de preço.

- **Eventos ligados pelo id da recomendação:** RECOMENDACAO (sai do cartão FINAL — o mesmo número que o dono viu; a
  proposta do otimizador antes das validações fica no cartão como auditoria), DECISAO (as seis do dono; decisão nova
  acrescenta, a velha fica), EXECUCAO (os 11 estados), RESULTADO (as 10 classificações).
- **O que ele recusa:** execução real em SOMBRA; execução real sem CONCORDO / MINHA_DECISAO / OUTRA_ESTRATEGIA;
  "superior/inferior/equivalente ao Controle" e ganho incremental sem execução real; comparação sem o número do
  Controle; evento de uma empresa na recomendação de outra; campo desconhecido (nada de comprador ou endereço).
- **O placar (seção 8):** aceitação do dono (separada do desempenho), acerto de direção só nas avaliáveis, erro médio
  absoluto e viés em reais, calibração por nível de confiança, inconclusivos à parte, por estratégia. Ganho incremental
  só das executadas de verdade e comparadas ao Controle; sem isso, "NÃO AVALIÁVEL". A economia só projetada aparece à
  parte, com o aviso de que não é ganho.
- **Teste do fluxo:** fichas fictícias → vendedor de produção → diário → decisão simulada do dono → resultado simulado →
  placar (`scripts/teste-vendedor-diario.js`); mutações 28/28. Só resultado CONCLUSIVO entra no desempenho, a previsão é sempre a da recomendação, a comparação traz o número do Controle e o desfazer se registra mesmo depois de o dono retirar a aprovação (Codex #1319). A gaiola unificada (etapa 2) e a reserva entram nesse
  fluxo quando existirem.

### Etapa 2 — a gaiola unificada (`lib/vendedor-gaiola.js`, 15/12)

A porta única entre o que o vendedor recomenda e o que o dono vê. Entra a análise do vendedor (os cartões FINAIS), sai a
mesma análise conferida:
1. **o produto inteiro** — no máximo uma mudança por produto e ciclo: preço (ou promoção) e verba a mais juntos, a verba
   a mais cai (`UMA_MUDANCA_POR_VEZ`);
2. **a carteira** — os orçamentos FINAIS dos cartões (não a proposta do otimizador antes das validações) passam pela
   gaiola da verba: limites totais, consumo recente e coerente, reservas, exposição até o fim do mês, empresa única;
3. **o corte volta pro cartão** — manchete, texto, ação e risco refeitos com o valor autorizado (`gaiola.verba` guarda o
   pedido e o autorizado). A análise original não é alterada.

O preço continua julgado pela gaiola de preço dentro do vendedor (piso, frequência, anúncio, automatização); aqui só as
combinações. Só aceita o vendedor em sombra e com a IA desligada. O fluxo testado ponta a ponta com as peças de produção:
fichas → vendedor → gaiola unificada → reserva → diário (com o id da reserva) → placar, os mesmos números em todas
(`scripts/teste-vendedor-gaiola.js`; mutações 13/13). Com manchete de preço ou estoque, o corte refaz contribuição, risco e parada do conjunto pela mesma conta do vendedor (`refazerCombinado`, Codex #1320).

**A proposta tem validade (GPT 03, a parte do executor — 16/12):** a gaiola unificada devolve `proposta` com id,
`valida_ate` (24 h por padrão, no máximo 72) e a FOTO da base (preço e orçamento de hoje) de cada produto que muda.
`reconferir()` é o que o executor (quando existir) chama antes de aplicar qualquer coisa: venceu → `EXPIRADA`; o preço
ou o orçamento de agora não é o da foto → `BASE_MUDOU` (a proposta antiga levaria a outro lugar); o estado de agora não
veio → `NAO_SEI`; já no alvo → `JA_APLICADO`. Só segue com tudo `OK`/`JA_APLICADO` — e mesmo assim passa pela gaiola de
novo. O diário guarda o `proposta_id`. Mutações da gaiola unificada: 22/22.

### Etapa 3 — o cliente de leitura do Product Ads (`lib/ads-leitura.js`, 15/12)

Só as rotas vigentes da documentação (campanhas e Ad Groups, `ad_group_id`, `api-version: 2`); a família desligada em
27-30/05/2026 numa lista negra conferida em toda URL; a rota do anunciante marcada A CONFIRMAR (recusada) — conferida e liberada em 22/12/2026 (`Api-Version: 1`, mutações 26/26). Só o
transporte SIMULADO existe — a leitura real espera o dono autorizar `docs/PRODUCT-ADS-LEITURA-AUTORIZACAO.md` (rotas,
finalidade, volume, campos, retenção, pendências contratuais e técnicas). Mutações 21/21.

### Etapa 4 — a IA híbrida, desligada (`lib/vendedor-ia.js`, 15/12)

O esqueleto, sem chamar ninguém. A IA (quando existir) PROPÕE por cima do algoritmo; o servidor confere e decide.
- **Chave independente:** ligada só com `VENDEDOR_IA=ligada` no ambiente E `orcamento_ia` aprovado na configuração (dia,
  mês, quem aprovou e quando), mais o modelo e a versão das instruções. Faltando qualquer um, desligada — não chama, não
  gasta, não grava. Nesta fase só existe o transporte SIMULADO.
- **Orçamento próprio:** antes de cada chamada, o gasto do dia e do mês + o custo estimado têm que caber; uma chamada por
  vez por empresa. Livro de custos (`vendedor-ia-custos.jsonl`) com modelo, versão das instruções, produto e vendedor;
  sem o custo real vale o estimado (nunca zero); erro da IA também grava o custo; linha ilegível trava novas chamadas.
- **Formato fixo:** SKU liberado, estratégia da lista do vendedor, hipótese, confiança e justificativa. Número de preço
  ou verba vindo da IA é descartado — quem calcula é o vendedor, quem autoriza é a gaiola.
- **Placar separado:** a recomendação vai pro diário com `origem: 'ia'`; `placar().por_origem` mede o acerto da IA à
  parte do algoritmo.

Mutações 30/30 (data estragada no livro trava, custos somados e arredondados só no fim, calibração da confiança separada por origem; JSON cortado ou custo zero no livro travam, custo zero da resposta vale o estimado, soma em reais arredondada antes do teto — Codex #1326). Ligar de verdade = outra etapa: o dono aprova o orçamento e escolhe o modelo.

