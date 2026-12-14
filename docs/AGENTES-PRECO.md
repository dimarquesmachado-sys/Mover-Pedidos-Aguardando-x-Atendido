# Agentes de preço — o desenho (13/12/2026)

> O dono, 13/12: *"criar aí um grupo de 10 agentes para competir com determinados produtos e ver quem tem o maior lucro de
> margem de contribuição no final … definindo uma rentabilidade mínima … sabendo quanto que tem de estoque … tem 100 peças
> para vender em um mês ou em 6 meses e eles controlarem ali"*. E depois: *"já multi-empresa, para só ligar CNPJ, ter essa
> gaiola aí, cada uma aí baseada em Simples Nacional, outra com lucro presumido … Qualquer errinho aí gera prejuízo."*

Um **agente** aqui é uma rotina que, todo dia, olha cada anúncio liberado, **propõe** uma mudança (hoje: só preço),
passa a proposta por uma **gaiola** de travas escritas em código e **registra** tudo num diário. Quem propõe pode ser uma
regra fixa ou uma IA; quem decide se pode é sempre a gaiola; quem mexe no anúncio é uma "mão" — e cada mão entra num PR
próprio, depois de semanas em sombra.

## As peças (todas no `lib/`, a empresa como parâmetro)

| Peça | O que faz |
|---|---|
| `lib/agente-preco-config.js` | lê e confere o `_agentes-preco.json` da empresa; erro = configuração recusada e desligada; o freio da env |
| `lib/agente-preco-margem.js` | a margem de contribuição de uma unidade num preço — cada parcela medida NESTE preço, ou não há margem |
| `lib/agente-preco-gaiola.js` | julga cada proposta: `nada`, `recusar`, `adiar` (não sei), `sombra`, `aprovar` ou `executar` |
| `lib/agente-preco-diario.js` | uma linha por decisão em `agentes-preco/diario-AAAA-MM.jsonl` (mês de São Paulo); nenhum efeito sem registro |
| `lib/agente-preco-estrategias.js` | quem propõe: `controle` (nunca mexe — a régua) e `cobertura` (o prazo pra vender o estoque) |
| `lib/agente-preco-rodada.js` | uma rodada: propõe → mede → julga → registra, pra cada anúncio observado |

Testes: `scripts/teste-agente-preco-gaiola.js` e `scripts/teste-agente-preco-rodada.js`; mutações em
`scripts/fixtures/mutacoes/agente-preco.json` (30, todas pegas).

## O caminho até a produção — um PR por passo

| # | Passo | O que entra | Aceite |
|---|---|---|---|
| 1 | **As peças** (este) | o que está acima. Nada é montado no servidor: zero efeito em produção | bateria verde, mutações pegas |
| 2 | **Sombra numa empresa** (a AMB primeiro) | os "olhos" (abaixo), a rodada 1×/dia fora do horário do galpão, e a leitura do diário (rota só admin, chave no header) | 2 a 4 semanas lendo o diário: nenhuma decisão com número que o dono não reconheça |
| 3 | **Aprovação** | a tela: cada proposta com os números → Aprovar / Recusar; fila sem duplicar a mesma proposta | o dono aprova pela tela |
| 4 | **A mão do preço no ML** | registrar a intenção → `PUT /items/{id}` → ler o preço de volta → registrar o resultado; preço que não confere = `falhou` e o anúncio congela | em 20–30 SKUs, com aprovação antes |
| 5 | **A liga** | carteiras sorteadas por estrato (curva, faixa de preço), um grupo controle, placar semanal em R$ de margem pós-Ads + o estoque no fim do prazo | — |
| depois | promoções, Ads, Shopee, a estratégia de IA | cada uma com PR próprio e as regras dela na gaiola antes de a ação ser aceita na configuração | — |

### Os olhos do passo 2 — o que ler de cada anúncio, e de onde

| Dado | Fonte | Situação no repositório |
|---|---|---|
| preço de hoje, situação, logística | `GET /items?ids=…` | já lido por `lib/checkout/anuncio-produto.js` |
| em promoção? | `GET /seller-promotions/items/{id}?app_version=v2` (`started` = está; `candidate` = pode entrar) | já lido por `lib/checkout/anuncio-produto.js` |
| automatização de preço ligada? | `GET /pricing-automation/items/{id}/…` | **a provar por sonda** antes de usar |
| tarifa no preço proposto | `GET /sites/MLB/listing_prices?price=…&listing_type_id=…&category_id=…` + a logística | **a provar por sonda** |
| frete do vendedor no preço proposto | `GET /users/{id}/shipping_options/free?…` | **a provar por sonda** |
| estoque | o saldo do Plano de Compra (`lib/checkout/plano-compra-saldos.js`) | já existe |
| ritmo de venda | o mesmo do Plano de Compra (`lib/checkout/plano-compra-periodo.js` › `ritmo`) | já existe |
| custo | `_custos.json` da empresa (o do dashboard) | já existe |
| alíquota do mês | `_config-fiscal.json` da empresa (o do dashboard) | já existe |

O que estiver marcado "a provar por sonda" segue a regra da casa: resposta real da conta → caminho que já funciona no
repositório → documentação. Divergiu, não usa.

## A gaiola — as travas, na ordem

| Trava | Código quando barra | Decisão |
|---|---|---|
| modo efetivo / configuração conferida | `DESLIGADO`, `CONFIG_INVALIDA` | recusar |
| proposta bem formada, desta empresa, ação/canal/SKU liberados | `PROPOSTA_MALFORMADA`, `EMPRESA_ERRADA`, `ACAO_FORA`, `CANAL_FORA`, `SKU_FORA_DA_LISTA` | recusar |
| preço de hoje conhecido | `PRECO_ATUAL_DESCONHECIDO` | adiar |
| preço igual | `SEM_MUDANCA` | nada |
| variação ≤ `variacao_max_pct` | `VARIACAO_ACIMA` | recusar |
| anúncio: situação, automatização (ML), promoção — cada um conhecido | `NAO_SEI_ANUNCIO` | adiar |
| anúncio ativo, sem automatização, fora de promoção | `ANUNCIO_INATIVO`, `AUTOMATIZACAO_ML`, `EM_PROMOCAO` | recusar |
| intervalo desde a última mudança no anúncio (feita ou simulada) | `NAO_SEI_HISTORICO`, `INTERVALO` | adiar |
| máximo de mudanças no dia da empresa (quem passa quando o teto aperta: o anúncio há mais tempo sem mudança, depois o SKU — nunca a ordem em que a lista chegou) | `NAO_SEI_TETO_DIA`, `TETO_DIA` | adiar |
| baixar preço: estoque conhecido e > 0 | `NAO_SEI_ESTOQUE` / `SEM_ESTOQUE` | adiar / recusar |
| baixar preço no Simples com teto: receita do mês abaixo do limiar | `NAO_SEI_RECEITA` / `TETO_RECEITA` | adiar / recusar |
| margem no preço novo medida, no preço certo | `MARGEM_DESCONHECIDA`, `MARGEM_DE_OUTRO_PRECO` | adiar |
| margem ≥ piso em % e em R$ (e pós-Ads, se houver) | `ABAIXO_DO_PISO`, `NAO_SEI_ADS`, `ABAIXO_DO_PISO_POS_ADS` | recusar / adiar |

Exceção única no piso: abaixo do piso, mas **melhor** que a margem medida no preço de hoje (subir um preço que já está
abaixo do piso). "Melhor" é medido nos dois preços — subir e cair na faixa do frete grátis pode piorar, e aí não passa.

Passou em tudo: `sombra` (registra o que faria), `aprovar` (espera o dono) ou `executar` (autônomo). Enquanto a mão não
existir, `executar` vira `SEM_MAOS` no diário e nada é mexido.

## Regime tributário — Simples × Presumido

- **A alíquota do mês é a do `_config-fiscal.json`**, a mesma do dashboard, com a mesma origem (`painel` > `apurada`). Mês
  sem alíquota = sem margem = o agente não mexe. O dashboard, nesse caso, mostra o padrão com aviso; o agente não.
- **Simples:** `teto_receita_mes` (opcional) — perto do limiar, o agente não baixa preço (vender mais pode mudar a faixa ou
  estourar o Simples). Receita do mês desconhecida = não baixa.
- **Presumido:** `folga_imposto_pp` obrigatória (pode ser 0, mas escrita). O imposto real varia com o destino da venda
  (ICMS, DIFAL), e em janeiro de 2027 o PIS/Cofins dá lugar à CBS — com alíquota maior e crédito nas compras; em
  dezembro/2026 a alíquota de 2027 ainda estava sendo fixada. Por isso o número vem do contador, mês a mês, e não daqui.

## A configuração — `_agentes-preco.json` na pasta de cache da empresa

```json
{
  "modo": "sombra",
  "empresa": "amb",
  "regime": "simples",
  "piso_margem_pct": 12,
  "piso_margem_rs": 5,
  "skus": ["KP16", "LX-80"],
  "prazo_dias_padrao": 60,
  "prazo_por_sku": { "LX-80": 180 },
  "teto_receita_mes": 380000
}
```

Travas com padrão (podem ser escritas, dentro da faixa): `variacao_max_pct` 5 (0,5–15), `intervalo_min_horas` 24 (1–336),
`acoes_max_dia` 20, `limiar_teto_pct` 90, `canais` `["mercado_livre"]`, `acoes` `["preco"]`, `estrategia` `cobertura`.
Opcional: `piso_pos_ads_pct`. Campo com nome errado, número fora da faixa ou arquivo de outra empresa = configuração
recusada inteira.

**O freio:** a env `AGENTES_PRECO_DESLIGAR` no Render — `1` desliga todas; `amb,girassol` desliga as citadas. Vale na hora,
em qualquer modo, sem mexer em arquivo.

## O que é decisão do dono (nada disso tem padrão no código)

1. o piso de margem de cada empresa (% e R$) e, se quiser, o piso pós-Ads;
2. os SKUs liberados e o prazo de cada um ("100 peças em um mês ou em 6 meses");
3. o teto de receita do mês no Simples e a folga de imposto no Presumido (com o contador);
4. quando cada empresa passa de sombra → aprovação → autônomo.

## Armadilhas da API do Mercado Livre já mapeadas (13/12/2026)

- **Automatização de preço:** desde 18/03/2026, anúncio com automatização ativa tem a edição de preço por API bloqueada
  (o `price` é ignorado com aviso, ou a chamada volta `item.price.not_modifiable`). A gaiola não mexe nesses anúncios.
  Fonte: https://developers.mercadolivre.com.br/devcenter/automatizacoes-de-precos
- **Baixar abaixo da oferta elimina a promoção:** o preço que fica é o novo preço normal.
  Fonte: https://developers.mercadolivre.com.br/pt-br/api-de-precos
- **Desconto automático do ML** em algumas campanhas (DEAL, PRICE_DISCOUNT, PRE_NEGOTIATED, SMART, PRICE_MATCHING,
  LIGHTNING), compensado como redução nos custos por venda — a margem tem que vir da venda real, não da suposição.
  Na PRICE_MATCHING_MELI_ALL o ML ativa os itens sozinho. Fontes: https://developers.mercadolivre.com.br/devcenter/gerenciar-ofertas
  e https://developers.mercadolivre.com.br/devcenter/campanhas-price-matching
- **Tarifa:** desde 02/03 (Brasil) a taxa fixa depende do tipo de logística, e o percentual pode variar por outros
  critérios do ML — por isso a tarifa é simulada no preço proposto, nunca calculada aqui.
  Fonte: https://developers.mercadolivre.com.br/pt_br/comissao-por-vender
- **Catálogo:** `GET /items/{id}/price_to_win` diz o preço pra ganhar — e o que a API diz pode diferir do que o site mostra
  (geolocalização, Full). Fonte: https://developers.mercadolivre.com.br/concorrencia-em-catalogo
- **Ads:** o ACOS objetivo das campanhas foi migrado pra ROAS objetivo.
  Fonte: https://developers.mercadolivre.com.br/product-ads-leitura
