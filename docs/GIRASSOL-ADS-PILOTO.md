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

**Parada de emergência (vale desde já):** o piloto não tem nada ligado; quando tiver, parar = interromper os ciclos,
suspender a ponte, revogar o segredo do Web App. Parar o integrador **não** para campanha já ativa — isso se confere no
Administrador de Publicidade.
