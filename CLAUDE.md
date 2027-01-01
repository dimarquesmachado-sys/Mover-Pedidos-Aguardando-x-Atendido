# CLAUDE.md — como trabalhar neste repositório

Serviço Node.js no Render que roda a operação de e-commerce de **três empresas** — Magazine Girassol, GOOD Import e
AMBTotal (e as que vierem) — sobre contas separadas do Bling e dos marketplaces (Mercado Livre, Shopee, Magalu,
TikTok Shop, Amazon, Madeira Madeira), num processo só. O dono é o Diego: não é programador, decide o que o sistema
faz, testa no ar e mergeia os PRs.

## Leia antes de mexer

- `docs/CONTEXTO-NOVA-CONVERSA-CLAUDE.md` — o negócio, o sistema, os erros de método já cometidos e o padrão esperado.
- `docs/MODULOS.md` — **pra que serve cada arquivo do `lib/`** (uma linha por módulo).
- `docs/NORTE-2026-11.md` — o rumo atual da consolidação multiempresa; `docs/embarque-empresa-nova.md` — ligar um CNPJ novo.
- `docs/NORTE-WMS.md` — o norte do WMS do galpão: os passos, o que o dono decidiu e o desenho de cada um.
- `docs/PRODUTO-VOLUMES.md` — **o produto em mais de um volume** (o GH1T em 2 caixas, o mesmo EAN): 1 SKU no Bling, o volume 2 em
  diante é o código `SKU-parteN`. Toda tela que bipa, procura, separa, confere, guarda ou recebe produto tem que tratar.
- `docs/NORTE-ESTOQUE-INTELIGENTE.md` — a inteligência do estoque (onde guardar, picking × pulmão, reposição, juntar, troca de
  lugar, contagem cíclica): o porquê, a regra e o critério de aceite de cada passo, e o que o dono ainda decide.
- `docs/NORTE-2026-12.md` — **a fila de agora**: os 11 passos do parecer do Codex de 13/12 (Mover, Expedição, Devoluções e
  dashboard), na ordem dele, com o critério de aceite e o estado de cada um. Um PR por passo; o estado é atualizado lá.
- `docs/AUDITORIA-CODEX-2026-12-ESTADO.md` — **o que já foi feito da auditoria do Codex de dezembro** (A001–A354, os quatro
  repositórios): qual PR tratou cada ficha e quais seguem sem PR. Leia antes de escolher uma ficha; fechou uma, o número dela vai
  no título do PR e a linha dela é atualizada lá (o dono, 23/12/2026: "Assim outra conversa consegue ler, saber o q foi feito").
- `docs/AUDITORIA-GPT-2027-01-ESTADO.md` — **a auditoria do GPT de 01/01/2027** (WMS e dashboard: 11 P1, 11 P2, fichas GW01–GW10, GO1 e GD01–GD12):
  de qual conversa é cada ficha, a ordem e o que já entrou. Uma ficha por PR, com ela no título (`GPT GW03: …`), e a linha dela atualizada lá.
- `docs/OTIMIZACAO-ACTIONS.md` — **o custo do GitHub Actions**: o plano por etapas, o aceite e as medições de antes e depois. Leia antes de
  mexer em `.github/workflows/`, no `verifica.js` ou no paralelismo da bateria (o dono, 25/12/2026).
- `docs/NORTE-INDICADORES-ML.md` — os indicadores do Mercado Livre que o Jodda mostra (Ads, promoções, margem por anúncio,
  vínculos, qualidade, Full) e a fila de PRs pra os agentes e o dashboard terem cada um, com o aceite contra o Jodda.
- `docs/PASSAGEM-INDICADORES-ML-MP.md` — o que já foi medido do custo real do ML e do extrato do Mercado Pago (estado, números
  de referência, armadilhas): leia antes de continuar essa frente.
- `docs/NORTE-DRE.md` — o DRE de cada empresa (só do admin): o regime tributário por empresa, lançamentos com anexo, a
  cascata do mês, a exportação pra contabilidade — a fila de PRs (D0 a D10) e o que o Jodda entrega, medido.
- `docs/NORTE-DRE-PRESUMIDO.md` — o Lucro Presumido da Girassol em 2027: o que foi conferido na lei, com a fonte, e a fila (P1 a P8).
- `docs/TARIFAS-MARKETPLACES.md` — **as tarifas de todos os marketplaces num lugar só**: o que cada um cobra, a fonte, e de onde ler — "deu lucro?" vem do
  histórico (o dashboard), "vai dar lucro a este preço?" vem da regra. DRE, agentes e calculadora leem daqui antes de mexer em margem (o dono, 25/12/2026).
- `docs/MAGALU-COBRANCAS.md` — **o que o Magalu cobra** (serviços, tarifa fixa por unidade, coparticipação de frete e o nível do mês) e o que o
  dashboard errou o ano inteiro; a regra é `lib/magalu-cobrancas.js`, conferida contra o Relatório de vendas do portal. Leia antes de
  mexer em Magalu, margem ou calculadora (o dono, 24/12/2026: "Vc tem q aprender com isso").
- `docs/NORTE-FINANCAS.md` — **o Financeiro de cada empresa** (só do admin, junto do DRE): o arquivo permanente de extratos, guias, faturas
  e documentos por mês, a conciliação do banco com os repasses dos marketplaces e a fila de PRs (F1 a F8). Antes de pedir um
  extrato ou uma guia ao dono, veja se já está guardado lá.
- O cabeçalho do arquivo que você vai mexer: quase todo arquivo abre com o caso que o motivou, as palavras do dono e as
  armadilhas já encontradas. Leia o arquivo inteiro antes de escrever — trabalhe sobre o que está no repositório, nunca
  de memória.

## Mapa das pastas

Toda pasta da raiz está aqui (`scripts/teste-modulos-documentados.js` cobra): pasta nova entra no mapa no mesmo PR.

| Pasta | O que é |
|---|---|
| `lib/` | **O código único**, com a empresa como parâmetro. Peça nova nasce aqui. Mapa em `docs/MODULOS.md`. |
| `girassol-backup-offline/`, `good-checkout-offline/`, `amb-checkout-offline/` | O checkout offline de cada empresa (painel do galpão, dashboard, rotas): cada vez mais só a montagem das peças do `lib/checkout/` com a configuração da empresa. |
| `girassol/`, `good/`, `ambtotal/` | O módulo fiscal de cada empresa (F1/F2 mover pedidos, Corrigir-NFs, F3 NF → ML), montado pela fábrica de `lib/fiscal/`. |
| `config/` | `config/empresas.js` — os módulos que o processo carrega (lojas e aplicações). |
| `magalu-oauth/` | OAuth e rotinas da API oficial do Magalu (por empresa). |
| `tiktok-oauth/`, `tiktok-ads/` | Conexão e sondas do TikTok Shop e do TikTok Ads. |
| `estoque/`, `estoque-girassol/` | Localização e estoque do galpão por PWA de celular + extensão (anteriores ao WMS do `lib/`), com OAuth Bling próprio. |
| `fragil/` | Painel dos SKUs frágeis e o alerta no checkout do Bling. |
| `lixas-combinar/` | Pedidos de lixa "A COMBINAR": conversa com o cliente, grão escolhido, pedido e nota. |
| `auto-mensagens/` | Mensagens automáticas pós-venda no Mercado Livre. |
| `respostas-rapidas/` | Respostas rápidas pro Mercado Livre (painel + extensão). |
| `ponto/` | Ponto dos funcionários pelo celular (geolocalização, horas extras). |
| `amb-drive-imagens/`, `good-drive-imagens/`, `girassol-drive-imagens/` | Imagens do Google Drive → Bling, Fotos IA e kits. Só a ficha de cada uma: o código é `lib/drive-imagens-empresa.js`. |
| `girassol-mm-etiquetas/`, `good-mm-etiquetas/` | Entradas das etiquetas do Madeira Madeira (a peça é `lib/checkout/mm-etiquetas.js`). |
| `good-mm-diag/` | Diagnóstico (só leitura) da API do Madeira Madeira. |
| `backup-github/` | Backup diário do disco `/data` pro GitHub (cifrado por `lib/backup-cifra.js`). |
| `toolbox-extensao/` | A Toolbox: a extensão de navegador única das três empresas. A versão aparece no menu do ícone. |
| `public/` | Arquivos estáticos das telas (inclui `public/comum/nav.js`, a barra de cima das telas). |
| `scripts/` | Testes (`teste-*.js`), `verifica.js`, a prova de mutações e ferramentas. |
| `test/` | Testes `*.test.js` (rodam pelo `verifica.js`). |
| `docs/` | Documentação: contexto, módulos, planos e históricos. |
| `sql/` | Scripts do banco (Supabase), ex.: a troca segura do período do histórico. |

Na raiz também: `index.js` (o processo — servidor, segurança central, crons; o inventário completo do que sobe),
`bling-ritmo.js` (o porteiro da cota do Bling — a cota é da conta), `ml-full.js` (NF-e do Mercado Livre Full),
`interno-token.js` (rota interna de leitura de token), `contrato-empresas.json` (o contrato das empresas) e
`render.yaml`.

## Regras de trabalho (do dono — valem pra todo PR)

**Fluxo**
- Nunca direto na `main`. Branch → PR com o título **"PR #NNN — …"** (o número do PR no título) → o Codex revisa a cada
  push → **o dono mergeia**. Nunca mergear sozinho.
- **`node scripts/verifica.js` antes de TODO push** (sintaxe, o JS dentro dos HTML, a bateria inteira, boot real).
  A bateria roda dois testes de cada vez (`scripts/verifica-bateria.js` — de ~25 pra ~6 min); um teste que só falha junto de
  outro se caça com `VERIFICA_PARALELO=1` (um por vez, como antes).
- `git add` arquivo por arquivo, pelo nome — **nunca `git add -A`**. `git status --short` antes de cada commit.
- **Reserve o trabalho antes de escrever — pelo quadro** (`node scripts/quadro.js ver` e `pegar`): várias conversas trabalham ao mesmo
  tempo nos quatro repositórios. A regra inteira está em "O quadro das conversas", mais abaixo. É UMA regra só: o PR em rascunho
  `[EM ANDAMENTO]` (que entrou no #1502, na manhã de 23/12) foi trocado pelo quadro — ele confere a colisão sozinho.
- Pedido novo com PR aberto = PR novo. Resolveu o que motivou o PR, parou: melhoria vista no caminho vira anotação, não
  commit no mesmo PR.
- Revisão do Codex: o 1º apontamento numa função é sintoma — revise a função inteira e suba o conserto uma vez.
  Conversas resolvidas só depois da revisão do último push.

**Código**
- **Multiempresa sempre**: todo ajuste vale pras três empresas e pras futuras. Código novo nasce no `lib/` com a empresa
  como parâmetro. Unificar é **nivelar por cima** — nunca diminuir o que uma loja já tem.
- Nome de módulo único no repositório (há vários `index.js`): módulo novo nasce com prefixo do assunto.
- **Teto de ~3.000 linhas por arquivo**: modularize antes de passar. Tela grande se divide em peças com `lib/checkout/painel/tela-em-pecas.js` (o
  dashboard e o Mapeamento já são assim); o `scripts/teste-tela-em-pecas.js` acusa o arquivo do `lib/` que passar.
- Ler o produtor antes de escrever o consumidor: confira que o campo/função existe e como se chama.
- **Número errado é pior que número ausente**: "sem dado" nunca vira zero na tela. Não inferir causa sem ver o dado.
- **Cota do Bling é da conta**: rotina pesada só fora do horário do galpão; chamadas passam pelo porteiro (`bling-ritmo.js`).
- Rotas e sondas nunca devolvem dado pessoal nem credencial; a chave de admin vem pelo header.
- Mexeu em `.js` do front servido por `<script src>` → suba o `?v=` no HTML que o carrega. As telas de `lib/checkout/painel/`
  têm a versão (build) no comentário do topo: suba junto.
- Comentários em português, com a data e as palavras do dono quando a regra veio dele — é o que explica o porquê.

**Testes**
- Teste exercita o **código de produção** (importado), nunca uma cópia da lógica.
- Toda proteção nova é **provada por mutação**: `scripts/prova-mutacoes.js <fixture>` com a lista em
  `scripts/fixtures/mutacoes/<nome>.json`; a mutação tem que compilar e o teste tem que pegá-la.
  `scripts/teste-prova-mutacoes.js` acusa trecho de fixture que sumiu do código — reaponte junto com a mudança.
- Mudou uma tela: teste no navegador de verdade (Chromium/Playwright com o servidor de produção), no notebook e no
  celular.

**Telas (o padrão do dono — 02/12/2026)**
- **Sem exagero de espaço.** "Faça as coisas sem exagerar espaço. Torna isso padrão. Não quero nada exagerado." Nada de
  barra ou botão gigante, nem linha gasta com uma coisa só: o que cabe na mesma linha fica na mesma linha (título,
  descrição, setas e botões), alinhado na altura.
- Botão é do tamanho do texto dele. Ação secundária é botão pequeno; o quadro só abre quando a pessoa pede.
- Lista de produto tem foto pequena e divisão que se vê entre um item e outro.
- No notebook, o detalhe abre AO LADO do que a pessoa tocou (não embaixo, obrigando a rolar). No celular, embaixo.
- **Toda tela do admin tem a barra dos sistemas** (o dono, 25/12/2026: "Vcs precisam criar uma regra … tem q ter botões de atalho rápido …
  no WMS, no dashboard, no checkout offline, no Devoluções, no DRE, enfim, esses sites todos compartilhassem os mesmos botões de levar pra
  um e outro lugar. Todos levando pra todos lugares … só 1 que levasse pra página inicial do WMS. e só 1 q levasse pra tela inicial do DRE").
  A barra é UMA: `public/comum/nav.js`. Um botão por sistema da empresa da tela, à vista no notebook E no celular (26/12: "os principais botões tinham q ta
  mostrando"), o resto no menu; a tela não repete no alto dela o que a barra já tem. Tela
  nova só do admin passa por `lib/checkout/barra-dos-sistemas.js` (`comBarra`); a que o galpão também abre carrega com `data-so-admin`.
  Sistema novo = uma linha no `nav.js`, nunca um botão solto numa tela. As telas de DENTRO de um sistema (Lançamentos, Notas…) ficam no menu
  dele, não na barra. `scripts/teste-barra-dos-sistemas.js` cobra.
- Tudo alinhado no mesmo esquema: ou à esquerda, ou no meio — nunca título de um lado e conteúdo solto do outro.

**Versão das telas: AUTOMÁTICA — ninguém sobe número (o dono — 11/12/2026)**
- "Numero aleatório de versão, não resolveria isso?" → "Dá pra trabalhar em mais de um PR ao mesmo tempo" → "vamos fazer isso
  virar o padrão". O número subido à mão era a MESMA linha em todo PR (dois PRs abertos = conflito; o merge de um deixava o
  outro pra trás). Agora a versão é calculada quando o servidor sobe, por `lib/versao-automatica.js`: a **marca** (impressão
  digital dos arquivos do app — é a identidade que a tela aberta compara pra se atualizar sozinha) e a **hora do deploy**
  (`versão 11/12 14:05`, Brasília — o que o dono olha pra saber se a atualização pegou).
- **NÃO suba número de versão em PR nenhum.** App novo que mostra versão usa a peça (`criar({ raiz, pastas })`), com a lista
  dos arquivos dele. O WMS: `lib/galpao-versao.js` › `PASTAS` — tela nova do WMS, ou arquivo que uma tela passa a ler, entra
  ali (o `scripts/teste-galpao-versao.js` acusa a tela que lê arquivo fora da conta). O checkout offline (as três):
  `lib/checkout/versao-checkout.js` — o `VERSAO` do servidor e o `UI_BUILD` do painel; arquivo novo que o painel lê entra em
  `PAINEL` (o `scripts/teste-versao-checkout.js` acusa). O `painel-marca.js` das empresas não tem mais versão.
- PRs do WMS podem ficar abertos juntos: não brigam mais pela linha da versão.
- O ponto (`ponto/index.js`): o back é a hora dos `ponto/*.js`; o front, a das telas (`public/ponto/*.html`) — o servidor põe
  no lugar de `{{VERSAO_FRONT}}` ao servir a tela (o `scripts/teste-ponto-versao.js` acusa número escrito à mão).
- O `?v=` (e a versão) dos arquivos que uma tela carrega — a barra comum `nav.js`, o `app.js` do Frágil: a tela escreve
  `{{V:caminho no repositório}}` (a marca do arquivo) ou `{{T:caminho}}` (a hora dele), e o servidor troca ao entregar a tela
  (`lib/versao-arquivo.js`; o `scripts/teste-versao-arquivo.js` acusa número escrito à mão).

**Medidas do galpão pra etiqueta (o dono — 02/12/2026)**
- "a bandeja, a altura das estantes, elas tem 3cm de altura" → a etiqueta da bandeja tem no máximo **3 cm de altura**
  (a de hoje é 4×2,5 cm: cabe).
- "a largura da coluna das estantes, onde iria a placa de coluna, tem 3,4cm" → etiqueta na coluna da estante tem no
  máximo **3,4 cm de largura**. A placa de coluna de hoje (10×15 na vertical = 10 cm de largura) não cabe ali — ela é
  opcional e vem desmarcada na 1ª impressão.
- As medidas também estão no cabeçalho de `lib/galpao-planta.js` (a planta: ruas, prédios, níveis).

**A empilhadeira e o palete (o dono — 15/12 e 16/12/2026)**
- A empilhadeira: **Paletrans PTL 1654 Fast**, elétrica patolada, **1.600 kg**, **sobe até 5,40 m** ("essa é nossa
  empilhadeira"). Do site do fabricante (https://paletrans.com.br/equipamentos/ptl-1654-fast/): corredor de até 2,28 m,
  patolas com 68 cm por fora. Quanto ela levanta lá no alto o site não diz (falta a tabela de carga da placa da máquina).
- O palete: PBR 100×120 cm, base de 14,4 cm. Na posição ele ocupa 103×125 cm com as caixas: 7,5 cm de folga de cada lado e 5 cm
  passando atrás. Acima da carga ficam **10 cm de folga** pra empilhadeira levantar o palete ("melhor considerar 10cm … a área de
  sobra q levanta um palete").
- **Livre** é o vão de longarina a longarina, sem descontar o palete: do topo da de baixo (ou do chão) até a parte de baixo da de
  cima; no último nível, até o ferro do telhado. **Carga** = livre − 14,4 − 10, a altura das caixas em cima do palete
  (`lib/galpao-medidas` › `cargaPalete`).
- Até onde a empilhadeira guarda palete: `docs/NORTE-ESTOQUE-INTELIGENTE.md`, D16.

**O prédio 00 (o dono — 22/12/2026)**
- "a gente conseguiu colocar meio palete atrás do porta paletes da rua F, na verdade, seria uma posição antes do C-01" … "faz C-00 por
  favor. só vai ter 1 nível só. lado esquerdo então, ok C-00-01-01". O **C-00** é meio palete no chão (70% de um palete), 1 nível ×
  1 lugar, o 1º do lado esquerdo da rua C — ninguém mudou de número. É o único prédio 00: o número do prédio vai de **00** a 99
  (nível e lugar continuam de 01 em diante), e a rua que tem um diz isso na linha dela da `PLANTA` (`lib/galpao-planta.js`, `zero`).
  Não é porta-palete. No desenho fica NA FILEIRA, antes do C-01, estreito e da mesma altura ("teria q ta ANTES do c-01 … A altura do
  c-00 é igual a todos os outros … uns 30% so da largura"); os 9 daquele lado foram espremidos de leve.
- É **avulso** (`avulso: true` na planta e na medida): não é porta-palete, então a conta de "cabem N" NÃO usa a régua do palete PBR.
  O lugar dele é a **madeira**: a medição do Lucas (22/12) — "47cm largura", "640cm altura", "120cm profundidade" — é o ponto de partida
  na 📏 Medidas (largura, fundo e altura do chão pra cima; sem coluna, sem longarina, sem folga dos lados nem da empilhadeira:
  `lib/galpao-medidas` › `cargaAvulso`, `lib/galpao-palete` › `lugarDoNivel`). Sem alguma das três, sem número. A altura é a medida
  (640 cm, quase o teto): se na prática empilha menos, quem corrige é a equipe, na 📏 Medidas.
- O lado dele é o DITO na planta (esquerdo), não o par/ímpar da conta — a faixa dos 🏷️ Endereços pergunta à planta.
- **É uma posição ESPECIAL** (o dono, 22/12): "a gente tá usando umas caixas grandes e volumosas, pq como só tem 1 nível, precisa ser
  caixa forte grande e produto repetido, no máximo uns 3 diferentes só nesse lugar … Coisa fácil, grande e leve, com caixa boa" …
  "C-00 é especial … tem q ter tratamento diferente". Quem escolhe o que vai pra lá é a EQUIPE (bipando a posição). A posição leva a
  marca `avulso` (`lib/galpao-esforco`) e toda escolha automática a respeita: **nunca é casa de separação** (nem fixada —
  `lib/galpao-casa`); o **onde guardar e o roteiro só a sugerem em dois casos** — o produto JÁ ESTÁ LÁ (mais do mesmo, mesmo com outro
  produto junto) ou o produto COMBINA com ela ("algum sistema de sugestão e o funcionário aceita ou não. Senão o funcionário vai sempre
  esperar o sistema dizer e vai deixar lá vazio"): caixa FECHADA, grande (60 litros pra cima), leve (até 15 kg), repetida (4 caixas ou
  mais chegando), com menos de 3 produtos diferentes lá — aí ela é a 1ª sugestão; o que não se sabe (sem medida, sem peso) não combina
  (`lib/galpao-guardar-onde` › `ESPECIAL_*`: os números são o ponto de partida mostrado ao dono, mudam ali); o **🧩 juntar e a 🔁 troca não mexem nela** (`rotas-galpao-local` › `galpaoDasDuas`). A
  reposição pode buscar caixa lá (é reserva). `scripts/teste-galpao-posicao-especial.js`. Engine novo que escolhe posição: respeitar a marca.
- Quantos produtos diferentes ela tem: a posição (`/localizacao-ver`) responde `especial: { limite: 3, produtos, lista }` com os das DUAS
  empresas do galpão (sem a vizinha: `produtos: null` — não se sabe). O 📥 Guardar avisa quando o produto é novo nela (alerta do 3º em
  diante, sem travar; e não pergunta "por que aqui?") e o 📍 Mapeamento mostra "N de 3" na posição aberta.
  `scripts/teste-galpao-especial-produtos.js`.
- `scripts/teste-galpao-predio-zero.js` passa por todas as pontas (planta, endereço, estoque, desenho, vizinhos, faixa, distância,
  esforço, medidas, painel).

**O mezanino — a rua MZ (o dono — 24/12/2026)**
- "pegamos um espacinho do mezanino e colocamos caixas … É uma sala só, sem rua … sem prateleira ou estante, só encostamos as caixas na
  parede" → **MZ-01** (a parede do lado do J), **MZ-02** (a do fundo), **MZ-03** (a do lado do C): "perfeito assim". Uma posição por
  parede (MZ-01-01-01), `avulso` + `sala` na planta (`lib/galpao-planta.js`). Lá se SOBE (zona 🟠): nunca é casa de separação nem lugar
  de peça solta, e a sugestão só manda pra lá mais do produto que JÁ está lá — quem escolhe o resto é a equipe. O "N de 3" é só do C-00.
  A largura, o fundo e a altura de cada parede: a equipe mede na 📏 Medidas. `scripts/teste-galpao-mezanino.js`.

## O quadro das conversas — antes de avançar (o dono — 23/12/2026)

"De um jeito de fazer q nao colida e q sempre as conversas se leiam, e saibam o q uma fez no projeto ou esta fazendo, antes de
avançar." Várias conversas trabalham ao mesmo tempo nos mesmos repositórios e não se enxergam; o que todas enxergam é o GitHub.
O quadro (`scripts/quadro.js`, com `gh`) mostra o que está **em andamento** (registros: issues `em-andamento` neste
repositório, valendo pra todos os repositórios do dono), o que está **pra entrar** (PRs abertos, com os arquivos) e o que
**entrou** nas últimas 24 h. Vale pra Mover, Expedição, Devoluções e Shopee — de qualquer conversa.

- **Ao começar a conversa e antes de cada tarefa:** `node scripts/quadro.js ver` — leia o que as outras fizeram e estão fazendo.
- **Antes de escrever a 1ª linha:** `node scripts/quadro.js pegar --o-que "…" --conversa "o nome desta conversa" <arquivos e fichas>`
  (`--repo expedicao|devolucoes|shopee` se o trabalho é em outro repositório). Arquivo, pasta (`lib/checkout/`) ou ficha (`A150`,
  `R08`). **Colidiu, não avance:** pegue outra coisa, espere o PR do outro entrar, ou diga ao dono. A ficha que aparece como
  "✅ JÁ ENTROU" (num PR mergeado nos últimos 3 dias) é trabalho feito — confira no código antes de refazer (a lista de pendências pode estar atrasada).
  `--mesmo-assim "por quê"` só quando o encontro é sabido e não atrapalha (trechos diferentes do mesmo arquivo) — fica escrito.
- Pra conferir de novo no meio do trabalho sem colidir com o próprio registro: `ver --registro N <itens>`. Dois que pegam no mesmo
  instante: o quadro relê depois de registrar e fica o de número menor — o outro é avisado e solto.
- **No PR:** `Quadro: #N` no corpo. **Terminou ou desistiu:** `node scripts/quadro.js soltar N [--pr NNN]`. Registro esquecido
  trava os outros — o quadro o chama de "parado" depois de 12 h, mas só quem pegou ou o dono o solta.
- Antes de TODO push em PR: `git ls-remote` da branch — se outro empurrou, leia o que entrou e junte por cima; nunca force-push.
- O quadro não substitui ler o código: ele diz QUEM está onde; o que foi feito está nos PRs e nos arquivos.
- **O que já foi feito da auditoria do Codex de dezembro** (A001–A354) tem registro próprio: `docs/AUDITORIA-CODEX-2026-12-ESTADO.md`
  diz qual PR tratou cada ficha. O quadro avisa da ficha que entrou nos últimos 3 dias; o arquivo guarda todas. Fechou uma ficha:
  o número dela no título do PR (`Codex A123: …`) e a linha dela atualizada lá.

## Documentação viva

- Mexeu num módulo do `lib/` e o papel dele mudou → corrija a linha dele em `docs/MODULOS.md`.
- Módulo novo no `lib/` → linha nova em `docs/MODULOS.md` no mesmo PR; módulo apagado → linha removida.
- Pasta nova na raiz → entra no mapa acima.
- `scripts/teste-modulos-documentados.js` (no `verifica.js`) falha se faltar ou sobrar alguma dessas.

## Com o dono

- Português do Brasil, informal. Ele não acompanha a conversa técnica: diga em poucas linhas o que muda pra ele.
- Toda vez que falar em merge (inclusive "ainda não"), mande a URL completa do PR, em linha própria. "🔔 👉 MERGE AGORA"
  só com os testes do GitHub verdes, o Codex sem apontamento no último commit, nenhuma conversa aberta e a branch em dia.
- **Confira o PR NA HORA antes de qualquer aviso de merge** (o dono, 02/12/2026: "vc tem q conferir isso sempre" … "coloca
  isso de regra, pra nunca mais falhar. é mto importante essa questão de ver o PR na hora"): antes de escrever "mergeia",
  "ainda não mergeia" ou "tá esperando X", consulte o PR no GitHub naquele momento (`merged`, `state`, `head.sha`, checks)
  — nunca de memória nem do que um vigia viu antes. Caso: "ainda não mergeia o #1077" quando ele já tinha sido mergeado.
- Ele nunca comenta no PR (nem `@claude`, nem `@codex`): se o ciclo parar, quem retoma é quem está trabalhando.
