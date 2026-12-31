# As cobranças do Mercado Livre — o raciocínio (23/12/2026)

O dono (23/12/2026): "vamos montar então todo raciocínio de cobranças do mercadolivre pra vender na plataforma. pra tb ver se
não tá errado no dashboard" … "se vc não fizer a lição de casa completa, vai nos trazer prejuízos!". E antes: "Cada anúncio diz o
custo do envio frete, e se for motoboy se mlivre ou shopee, muda tb."

**A regra da casa que sai daqui: margem de anúncio NUNCA por média.** Cada venda paga o que o ML cobra DELA — pelo tipo do anúncio,
pela categoria, pelo preço, pelo peso e pela logística daquela entrega. Este arquivo diz quais são as cobranças, de onde cada uma
vem pela API, e o que a conferência de 23/12 (AMBTotal, 01–21/12) achou no dashboard.

## 1. O que o ML cobra numa venda

Fonte principal: a página "Tarifas de venda" da Central de vendedores (texto colado pelo dono em 23/12, conta da Girassol) e a
fatura real da AMBTotal (01–21/12, ferramenta `fatura_mercado_livre` do conector). Guias de terceiros só onde a página oficial não
abre (dito em cada linha).

| Cobrança | Regra | Quando |
|---|---|---|
| **Tarifa de venda** (a "comissão") | **Clássico 10–14%**, conforme a categoria: a tarifa por vender + o custo por cobrar com o Mercado Pago. **Premium 15–19%**: as duas + a taxa por oferecer parcelamento sem juros. Categorias selecionadas de R$ 150 a R$ 700 pagam menos. Kit paga o mesmo % do avulso. | Toda venda |
| **Custo dos Envios** (Full, Coleta, Agências) | "Todos os envios com nossos serviços têm um custo operacional … inclusive quando o frete é pago pelo comprador." Calculado por **peso, medidas e preço**; descontado do valor da venda. Desde 02/03/2026 substituiu a tarifa fixa abaixo de R$ 79 nessas logísticas (guias de terceiros; a tarifa fixa veio **0** na API nos dois anúncios testados — Full e coleta). Abaixo de R$ 19: no máximo metade do preço (guias). | Toda venda pela logística do ML |
| **Tarifa fixa por unidade** (só Flex, logística própria, acordo, retirada) | Abaixo de R$ 79: **até R$ 18,99 → R$ 6,25 · R$ 19 a 48,99 → R$ 6,65 · R$ 49 a 78,99 → R$ 7,75** (Ajuda, "Tarifas do Envios Flex"). É por UNIDADE: 5 de R$ 12,90 pagaram 5 × (16,5% + 6,25). A página "Tarifas de envio" mostra outra (até 12,50 → 6,25 · 12,51–29 → 6,50 · 29,01–50 → 6,75; Livros 3 / 3,50 / 4) e **as vendas seguiram a da Ajuda** (AMBTotal, set. a dez./2026): 6,25 nas de R$ 12,51 a 14,90, 6,65 nas de R$ 23,90 (41) e na de R$ 37,90. A de 7,75 ainda não apareceu em venda. O código não usa nenhuma das duas: pergunta ao ML (`listing_prices`). | Flex abaixo de R$ 79 |
| **O que o ML PAGA no Flex** | A tarifa do Envios Flex, por **peso** e área de entrega (perto · média · distante): até 0,5 kg **7,99 · 9,89 · 9,99**; de 0,5 a 5 kg **8,99 · 10,89 · 10,99**; acima de 5 kg **11,99 · 14,89 · 14,99** (nas cidades menores, só a primeira coluna). Abaixo de R$ 79, a tarifa inteira; a partir de R$ 79, **10% dela** (reputação verde). Página do ML "Como funcionam as tarifas e os bônus do Envios Flex?" (https://vendedores.mercadolivre.com.br/nota/como-entender-o-fluxo-financeiro-do-envios-flex, lida pela busca em 27/12/2026), igual, nos nove valores, à página do Envios Flex que o dono mandou no mesmo dia ("Áreas próximas · de média distância · distantes"), e conferida com o extrato (seção 4). Até 27/12 aqui estava só a primeira coluna, chamada de região: era o peso. **Medido (27/12, AMBTotal, out–dez): quando o comprador paga o frete, o ML repassa exatamente esse valor — 86 de 86 vendas, no centavo, uns 9 dias depois da venda; com frete grátis, R$ 0,90 a R$ 1,50.** É o que o histórico usa (`lib/checkout/flex-repasse-mp`). | Flex |
| **O motoboy** (custo NOSSO, fora do ML) | Mercado Livre Flex: **R$ 12 por entrega**; Shopee Entrega Direta: R$ 9 (o dono, 23/12). | Flex |
| **Full** | Armazenamento (por unidade/dia), coleta do Full, estoque antigo e inconformidades. Não é por venda: é despesa do período. | Quem usa Full |
| **Afiliados** | "Tarifa de venda com afiliados" — cobrança à parte quando a venda veio de afiliado. | Venda de afiliado |
| **Recebimento** | "Taxa de recebimento" (Mercado Pago). | Algumas vendas |
| **Ads, Minha página, devolução** | Despesas do período, não da venda (Ads: Product Ads e Publicidade de Seguidores). | — |

**A virada dos R$ 79**: abaixo, frete grátis padrão (de R$ 19 a 78,99) ou pago pelo comprador (abaixo de R$ 19); a partir de R$ 79,
frete grátis rápido obrigatório e o Custo dos Envios sobe de faixa. Promoção que leva o preço de R$ 79 pra baixo muda a conta
inteira — por isso a conta é sempre feita NO PREÇO da promoção.

### A tabela oficial do Custo dos Envios (Ajuda do ML 40538 / 40545 / 40547 / 3922, colada pelo dono em 23/12)

Válida pra produtos novos por Full, Coleta e Agências. **"Se aplica a todas as vendas, mesmo que o comprador pague pelo envio"**;
calculada pelo **peso e medidas do produto na embalagem final** e pelo **preço**; descontada no Mercado Pago e mostrada no detalhe
da venda. **Kit paga um custo só.** Abaixo de R$ 19: no máximo metade do preço. Há quatro tabelas — **reputação verde/MercadoLíder**
(até 50% de desconto, já embutido), **amarela** (até 40%), **laranja/vermelha** (sem desconto) — e uma à parte pras **categorias
especiais** (Acessórios para Veículos, Agro, Animais, Brinquedos, Calçados/Roupas, Casa/Móveis/Decoração, Eletrodomésticos,
Eletrônicos, Esportes, Informática e mais — com subcategorias), onde a coluna de R$ 79 em diante é ~50% mais cara. Frete grátis
RÁPIDO abaixo de R$ 79 é opcional e usa a coluna de R$ 79–99,99.

**A tabela inteira está no código**: `lib/ml-custo-envios.js` › `custoDosEnvios({ pesoG, preco, reputacao, especial, rapido })`, com os
dados em `lib/ml-custo-envios-tabela.json` (as seis tabelas, geradas das páginas). Trecho da tabela verde (reputação verde, produtos comuns), pra conferência rápida:

| Peso | até 18,99 | 19–48,99 | 49–78,99 | 79–99,99 | 100–119,99 | 120–149,99 | 150–199,99 | 200+ |
|---|---|---|---|---|---|---|---|---|
| até 0,3 kg | 5,65 | 6,85 | 8,15 | 12,95 | 14,95 | 16,95 | 19,05 | 21,65 |
| 1–1,5 kg | 6,15 | 7,35 | 8,65 | 14,75 | 17,15 | 19,45 | 21,75 | 25,45 |
| 3–4 kg | 6,45 | 8,75 | 9,75 | 17,85 | 20,75 | 23,35 | 26,35 | 29,25 |
| 9–10 kg | 7,05 | 9,45 | 10,85 | 38,25 | 45,05 | 51,95 | 58,75 | 65,85 |
| 17–20 kg | 7,45 | 10,65 | 12,05 | 55,15 | 64,35 | 73,55 | 82,75 | 91,95 |

**O degrau dos R$ 79** (3–4 kg, verde): R$ 78,99 paga **R$ 9,75**; R$ 79,00 paga **R$ 17,85**. Promoção que cruza essa linha muda
o frete pela metade (ou pelo dobro).

### Mais de uma unidade na mesma venda: quase sempre o custo é POR UNIDADE (medido em 24/12)

A tabela dá o custo de UMA unidade. Conferência da AMBTotal, ML, 01 a 23/12/2026 (606 pedidos, 516 com o frete real da fatura,
pelo conector de leitura): das **56 vendas com 2 ou mais unidades do mesmo produto, 50 pagaram a célula da tabela × a quantidade**
— 2 × 6,85 = 13,71 (11 vendas) · 3 × 6,85 = 20,56 · 2 × 5,65 = 11,30 (10) · 2 × 23,35 = 46,70 (9) · 2 × 26,35 = 52,70 ·
2 × 50,75 = 101,50 · 2 × 65,85 = 131,70. Vale abaixo e acima de R$ 79.

**Não é soma em dobro nossa.** A venda 2000016801130343 (21/12, 2 unidades, R$ 272) no `/ml-flex-debug`: UM envio, UMA linha de
frete na fatura (R$ 46,70, "Tarifa de envio extra ou intermunicipal"), e o envio no ML com `base_cost` 93,40, desconto de 50%
(`mandatory`) e `sender_cost` 46,70 — o ML calculou 2 × 46,70 cheios e deu a metade.

**As que pagam um valor só: o preço de ATACADO (fechado em 27/12).** O ML tem o preço por quantidade pro comprador com perfil de negócio (a loja liga; o ML
também cria e ajusta sozinho, e as promoções valem em cima). A Ajuda: no Full e na Coleta o frete desse pedido é UM só, pelo **peso total** e pelo **valor
total**. Medido nas três empresas, 01/10 a 27/12, nas 207 vendas de 2 ou mais do mesmo produto com o frete real:

- 169 pagaram o frete de uma × a quantidade: a venda comum.
- **27 pagaram, no centavo, a célula do valor total** (22 da AMBTotal, 3 da GOOD, 2 da Girassol). Nas 23 em que o peso de uma unidade se conhece, as 23 caíram
  no que a tabela dá pra N × esse peso: 2 × CM5 a R$ 304,31 → 91,95 (a venda comum paga 131,70) · 4 × 10xE14 a R$ 58,30 → 24,45 · 20 × E27 a R$ 10,50 → 32,45.
- 11 não são nem uma coisa nem outra: 5 são venda comum com um valor a mais no frete (5,99 a 13,99), 3 da GOOD ficaram sem explicação, e 3 são de preço baixo e
  fogem da regra: 5 × R$ 10,50 (uma pagou 7,75, outra 5 × 5,65) e 8 × R$ 17,90 (19,33). A regra é a da tabela; a venda feita vale pela fatura.
- A economia não vale pra produto volumoso nem pro Full Super (Ajuda).

A tarifa de venda é por unidade, no preço de atacado (4 × 6,70 = 26,80). A conta do pedido está na seção 4. Pra estimar a venda COMUM de N unidades, `custo × N`.

**Full**: armazenamento por unidade/dia (pequeno R$ 0,007 · médio R$ 0,015 · grande R$ 0,050 · extragrande R$ 0,107), estoque
antigo a partir de 4 meses (pequeno R$ 1 a R$ 28/mês; extragrande R$ 8 a R$ 145/mês), coleta a domicílio por volume e distância,
retirada/descarte por m³, R$ 5 por unidade declarada e não enviada, R$ 3/R$ 9 por unidade com diferença, excesso de espaço
R$ 0,065/R$ 0,47 por unidade/dia.

## 2. De onde cada número vem pela API (só leitura)

| Número | Rota oficial | Conferido em 23/12 (sonda `oque=custos`) |
|---|---|---|
| Tipo (Clássico `gold_special` × Premium `gold_pro`), categoria, logística, frete grátis do anúncio | `GET /items/bulk?ids=…&attributes=body.…` (o `/items?ids=` responde 410 desde out/2026 — PR #1617) | ✅ luminária: Premium, `cross_docking`, frete grátis; lâmpada: Premium, `fulfillment`, sem frete grátis |
| A tarifa de venda num preço (com a tarifa fixa da logística) | `GET /sites/MLB/listing_prices?price=&listing_type_id=&category_id=&logistic_type=` → `sale_fee_amount`, `sale_fee_details.percentage_fee` e `fixed_fee` | ✅ 16,5% nos dois; `fixed_fee` 0 (Full e coleta) |
| O Custo dos Envios do anúncio num preço | ⚠ `GET /users/{id}/shipping_options/free?…` **só com `free_shipping=true`, e conferido com a tabela** (26/12: o dono mostrou que o painel do ML já diz o frete antes de vender — R$ 69,35 no CM6, a linha de 11 kg da tabela comum. A sonda de 23/12 não mandava esse parâmetro, que a documentação exige; `lib/ml-anuncios-leitura` › `freteDoML` só aceita a resposta que bate no centavo). Sem ele: na luminária (3,04 kg cobrados, R$ 177,90) devolveu `list_cost` R$ 7,75, mas a tabela oficial dá **R$ 26,35** e as vendas reais no dashboard pagaram **R$ 26,35** (e R$ 23,35 nas de R$ 120–149,99). Na lâmpada (216 g, R$ 14,90) bateu por coincidência com o piso (R$ 5,65). **Usar a tabela oficial** (peso cobrado do anúncio × faixa de preço × reputação × categoria especial) e conferir com o que as vendas pagaram. | ❌ ver ao lado |
| O que a venda pagou DE VERDADE | a fatura (billing) ligada à venda — o dashboard já lê (`lib/checkout/ml-sync-fees.js`, `/shipments/{id}`, `/shipments/{id}/costs`: `senders[0].cost` = o que o ML cobra; `base_cost` = o que o ML paga no Flex) | ver a seção 3 |

## 3. A conferência de 23/12 — AMBTotal, ML, 01 a 21/12/2026

Três fontes: a **fatura do ML** (a verdade do que foi cobrado), o **dashboard** (`pedidos_do_periodo`) e o **Jodda** (`listar_pedidos`).
Pedidos casados pelo número da venda no ML (o dashboard às vezes guarda o número do pacote; o número da venda está no `ML-…` do Bling).

- **Fatura, tarifas ligadas às vendas**: custo por vender + custo por cobrar no MP + parcelamento + afiliados + recebimento,
  menos cancelamentos. **Envios ligados às vendas**: o custo dos envios, menos cancelamentos. Full (coleta e armazenamento), Ads e
  Minha página são do período. (Os valores do mês saem pelo conector, `fatura_mercado_livre`: este repositório é público.)
- **Dashboard × Jodda, pedido a pedido** (391 vendas com a origem "real" no dashboard): **320 iguais** no centavo em tarifa +
  frete. **63 com o dashboard mais alto**, quase todas **Full**; 8 com o dashboard mais baixo.
- **O frete que o dashboard grava bate com a tabela oficial**: luminária (3–4 kg) a R$ 137,90 → R$ 23,35; a R$ 177,90 → R$ 26,35.
- O **Jodda** junta o Custo dos Envios dentro da "comissão" (ele mesmo avisa) e põe na venda o frete que o comprador pagou; o
  dashboard separa tarifa e frete e usa só o valor dos produtos. As duas formas dão o mesmo total quando batem.

### O que estava errado no dashboard (as telas de venda que o dono mandou em 23/12)

Três vendas da AMBTotal, a tela "Detalhe da venda" do ML × o dashboard:

| Venda | Tela do ML | Dashboard |
|---|---|---|
| 2000019993286520 (R$ 39,80, Full) | tarifa 6,56 · envio "por sua conta" 13,71 · envio "por conta do comprador" 35,99, pago pelo comprador | frete 49,70 (= 13,71 + 35,99) |
| 2000020238595692 (R$ 137,90, Full) | acréscimo pago pelo comprador +22,48 · taxa de parcelamento −22,48 · tarifa 15,86 · envio 23,35 + 14,99 do comprador | tarifa 38,34 (= 15,86 + 22,48) · frete 38,34 (= 23,35 + 14,99) |
| 2000020151911760 (R$ 117,21, Full) | tarifa 13,48 · envio 20,75 + 51,99 do comprador | frete 72,74 (= 20,75 + 51,99) |

1. **A taxa de parcelamento paga pelo comprador entrava na comissão** — ✅ consertado (`lib/ml-billing-mapa` › `entraNaComissao`):
   a linha "Taxa de parcelamento (equivalente ao acréscimo no preço pago pelo comprador)" não é custo da venda.
2. **O frete que o comprador pagou entrava como custo da loja** — ✅ consertado. A linha de envio da fatura traz o envio INTEIRO,
   nos dois casos vistos em `/ml-flex-debug` (23/12): Full 2000020151911760 → 72,74 = 20,75 da loja (`senders[0].cost`) + 51,99 do
   comprador; coleta 2000020250873430 → 79,74 = 50,75 + 28,99. (A da coleta aparecia certa porque a linha da fatura dela, de 22/12,
   ainda não tinha passado pelo histórico: valia o `list_cost − cost` do envio, que o `ml-sync-fees` grava.) A coleta da fatura
   guarda `shipping_info.receiver_shipping_cost` na linha de envio (`rc`, com o envio em `s`) e o frete do pedido desconta, uma vez
   por envio (`lib/ml-billing-mapa` › `novoSomador`). Linha gravada antes não tem `rc`: corrige quando a fatura do período é relida.
   **A conferir no ar**: `/ml-flex-debug?venda=…` mostra `pago_pelo_comprador` em cada linha de envio — se vier vazio depois da
   releitura, a fatura real não traz o campo e o plano B é o `senders[0].cost` do envio de cada venda.
3. **Flex sem frete na lista** — já tratado no #b3a3e7c (o motoboy da ⚙️ entra no frete do histórico) e, em 27/12, o repasse do ML abatendo o motoboy no ano todo
   (`lib/checkout/flex-historico-acerto`). Em 31/12, o que ele paga na venda com frete grátis (R$ 0,80 a R$ 1,50) passou a ser perguntado ao ML na hora, no custo do envio (`lib/checkout/flex-repasse-envio`): `base_cost` −
   `senders[0].cost`, ou o `gross_amount` quando a loja não paga nada. O extrato do Mercado Pago confere depois, e manda.
4. **Afiliados**: confirmar que a "Tarifa de venda com afiliados" entra na tarifa da venda.

### A venda sem linha de envio na fatura (27/12/2026)
Sem linha não quer dizer "não sei" nem "zero": em janeiro a fatura da Girassol tem 557 cobranças de envio pra 1.522 vendas. Pode ser o comprador que pagou (antes de
02/03/2026, abaixo de R$ 79), um Flex (o custo é o motoboy), uma venda cancelada ou a fatura atrasada. Quem decide é o ML, venda por venda: o envio e o
`/shipments/{id}/costs` (`senders[].cost`, o "por sua conta" da tela) — `lib/checkout/ml-frete-que-faltava.js`, toda madrugada, e a resposta fica num livro que o motor lê.

## 4. A conta de uma promoção (o que o leitor faz)

A conta muda com a logística DA VENDA (o mesmo anúncio pode sair por coleta e por Flex):

- **Full, Coleta, Agências**: `sobra = preço − custo do produto − tarifa de venda − Custo dos Envios − imposto`.
  A tarifa de venda é o `sale_fee_amount` do `listing_prices` com a logística (`fulfillment`/`cross_docking`); o Custo dos Envios é
  a tabela oficial (peso cobrado × faixa do PREÇO DA PROMOÇÃO × reputação × categoria especial).
- **Flex**: `sobra = preço − custo do produto − tarifa de venda − motoboy + o que o ML paga − imposto`. Aqui a tarifa de venda é o
  `sale_fee_amount` do `listing_prices` com `logistic_type=self_service`, que **já traz a tarifa fixa** abaixo de R$ 79
  (`sale_fee_details.fixed_fee`) — **não descontar de novo** (Codex, #1626). Sem Custo dos Envios: a entrega é nossa.
  O que o ML paga: a tabela da seção 1, pelo preço e pelo peso cobrado do SKU, da entrega **perto à distante** (`lib/ml-margem-no-preco` › `repasseFlex`).
  27/12, o dono: "se pega variação de distância, aí realmente nao tem como fixar 1 só preço, varia mesmo e tem q mostrar mais de 1 valor". Medido no extrato da
  AMBTotal (liberações de 27/11 a 26/12), nas 132 entregas em que o valor é um da tabela: perto 23, média 47, distante 62. De R$ 79 pra cima são centavos: vale só o menor.
  Bate por produto: 2 lâmpadas (300 g) 7,99/9,89/9,99; luminária (4 kg, acima de R$ 79) 0,90/1,09/1,10; carrinho 1,20/1,49/1,50.

**O preço de atacado (pedido de N unidades)**: `lib/ml-margem-atacado.js`, sobre as mesmas peças.
- **Coleta, Full, Agências** (`margemNoAtacado`): `sobra = N × preço − N × custo − N × tarifa − UM Custo dos Envios − imposto`, com o envio no valor total e no peso
  das N. O peso pode ir como faixa `[menor, maior]`: responde o pior caso e, quando muda, o melhor ("de … a …").
- **Flex** (`margemNoAtacadoFlex`): `sobra = N × preço − N × custo − N × tarifa − UM motoboy + UM repasse − imposto`. Medido em 33 entregas de 2 ou mais do mesmo
  produto (AMBTotal, out. a dez.): o repasse é um por entrega, na faixa de preço de **uma** unidade (6 × R$ 19,90 = R$ 119,40 recebeu a tarifa inteira, 10,89) e
  no peso do pacote (2 luminárias de R$ 137,90 receberam 1,50, o de acima de 5 kg). O custo fixo, por unidade, come o atacado barato: 5 lâmpadas de R$ 12,90 pagaram R$ 41,90.
- Os preços de atacado do anúncio são lidos por quem chama (só GET): `/items/{id}/prices` com `show-all-prices: true`. O formato ainda precisa da sonda num anúncio real.

Fica de fora (dizer sempre): Ads, devolução, embalagem, armazenagem do Full, despesas fixas. Frete grátis desligado NÃO zera o
Custo dos Envios (a página: "inclusive quando o frete é pago pelo comprador").
