# Auditoria do GPT de 01/01/2027 — QUEM trata cada ficha e o ESTADO dela

> **Pra que serve.** O dono pediu ao GPT "uma auditoria completa" do WMS e do dashboard e, em 01/01/2027, mandou dividir:
> "Me manda o q eu teria q encaminhar em cada uma conversa, pra cada uma tratar os assuntos apontados pelo GPT … se for o caso, suba
> alguns PRs pra cada conversa poder pegar e ler tudo também."
> Este arquivo é o que cada conversa lê antes de começar: **de quem é cada ficha, em que ordem, e o que já entrou.**
>
> - O relatório inteiro, como veio: [`AUDITORIA-GPT-2027-01.md`](AUDITORIA-GPT-2027-01.md).
> - Os 15 roteiros de prova do GPT (dados fictícios): [`auditoria-gpt-2027-01-provas/`](auditoria-gpt-2027-01-provas/) — o `LEIA-ME.txt` diz como rodar.
> - São **11 fichas P1, 11 P2 e 1 melhoria**, em três repositórios (Mover, Devoluções e Expedição da Girassol).

## O nome das fichas

No relatório elas são `W01`–`W10`, `O1` e `D01`–`D12`. **Aqui, no quadro e no título dos PRs elas levam um G na frente**: `GW01`…`GW10`,
`GO1`, `GD01`…`GD12`. Sem o G, `D01`–`D12` se confundem com a fila do DRE (D0–D10) e com as decisões do estoque (D16).

## O que foi conferido em 01/01/2027 (conversa do WMS)

- A main do Mover só andou um PR depois da versão auditada (`eb49b53c` → `83b64e85c`, o #2693 do Magalu): **nenhum arquivo citado nas fichas mudou.**
  Devoluções (`7acb0fda`) e Expedição (`6ebd2218`) estão na mesma versão que o GPT leu.
- **12 dos 15 roteiros foram rodados de novo na main de 01/01 e deram o mesmo resultado que o GPT registrou**, linha por linha: `guarda`, `provas`,
  `ocupacao`, `parado`, `troca`, `compra`, `dashboard-abc`, `dashboard-export`, `dashboard-paginas`, `dashboard-periodos`, `retido` e `retido-servidor`.
  Não rodados aqui: `guarda-postgres` (pede PostgREST) e os dois de navegador.
- Ou seja: **as 23 fichas se reproduzem** (GW01–GW03 pelo roteiro sem banco). Reproduzir não é concordar com o conserto proposto: ver as regras abaixo.
- **Volume real de 2026** (conector de leitura, 01/01/2027), pra quem for tratar GD04 e GD05: Girassol **28.715 pedidos / 36.236 unidades**,
  GOOD **19.313 / 25.547**, AMBTotal **10.951 / 12.597**. Nenhuma empresa chega hoje aos tetos de 40 mil pedidos (Excel) nem de 80 mil linhas
  (índice) num ano. Os outros casos das duas fichas (página que falha, página que repete, resposta do banco cortada) não dependem de volume.

## Regras pra tratar uma ficha (valem pra todas as conversas)

1. **Quadro primeiro**: `node scripts/quadro.js ver` e `pegar … GW03 <arquivos>` (com `--repo devolucoes` ou `--repo expedicao` quando for lá).
2. **Uma ficha por PR**, com a ficha no título: `PR #NNN — GPT GW03: …`. Ficha irmã só entra junto quando é a MESMA causa no mesmo trecho.
3. **Analisar, não obedecer.** O "aceite proposto" do GPT é proposta. Leia a função inteira e os chamadores; se o conserto certo for outro, faça o certo
   e explique no PR. Se a ficha não proceder, escreva o porquê na linha dela aqui.
4. **A prova vira teste do repositório**: o roteiro da pasta de provas é o ponto de partida do teste de regressão (falha antes, passa depois,
   mutação provada). Os roteiros que leem trecho de arquivo por texto precisam ser refeitos pra exercitar o código de produção.
5. **Multiempresa**: o conserto vale pras três empresas e pras futuras.
6. **Nada de recalcular período fechado** por causa de uma ficha do dashboard sem antes medir, só lendo, quanto muda.
7. **Fechou**: atualize a linha da ficha na tabela abaixo (no mesmo PR quando é do Mover; num PR de documentação em seguida quando é de outro repositório).

## A divisão

| Conversa | Fichas | Repositório |
|---|---|---|
| **Devoluções** | GW01, GW02 | Devoluções |
| **WMS do galpão** | GW03, GW10, GW04, GW05, GW06, GW07, GW08, GW09, GO1, GD06, GD10 | Mover (e Expedição, no GW04) |
| **Motor do dashboard** | GD02, GD11, GD04, GD05, GD09, GD08, GD07, GD01, GD03, GD12 | Mover |
| **Agentes vendedores** | nenhuma pra consertar — uma conferência (abaixo) | Mover |
| **DRE** | nenhuma — um aviso (abaixo) | Mover |
| **Imagens e kits** | nenhuma | — |

**Por que assim.** As fichas do dashboard ficam todas com a conversa do motor porque ela já está com `dashboard.html`, `historico.js` e
`backfill-motor.js` reservados no quadro (#2694, Lucro Presumido): outra conversa mexendo ali colidiria. As do galpão ficam com o WMS. As duas do
Devoluções são no repositório dele. O Plano de Compra (GD06, GD10) é de arquivos que ninguém tem reservado e fica com o WMS pra não pesar no motor.

## As fichas, uma por uma

Estado: ⬜ ninguém pegou · 🚧 em andamento (ver o quadro) · ✅ entrou (com o PR) · ➖ não procede (com o porquê).

### Devoluções

| Ficha | P | O problema, em uma frase | Onde | Estado |
|---|---|---|---|---|
| GW01 | P1 | No lançamento **manual do estoque FULL em DEFEITOS**, o depósito fica gravado num campo (`estoque_deposito`) e a triagem lê outro (`nf_devolucao_deposito`): o WMS deixa guardar a peça com defeito em posição de venda. | Devoluções: `lib/nf-devolucao-deposito.js`, `amb-devolucoes/lib-AMB/rotas-admin-AMB.js`, `lib/triagem-da-devolucao.js` | ✅ Devoluções #764 (01/01/2027): a decisão é gravada na NF **antes** de lançar o estoque (em DEFEITOS, sem ela gravada não lança), e a rota antiga cai na mesma porta |
| GW02 | P1 | Quando a NF é vinculada mas a **gravação do depósito falha**, a resposta volta "ok" e o painel aceita: a nota nova fica igual a uma nota antiga sem depósito, e o WMS deixa guardar como boa. | Devoluções: `rotas-admin-AMB.js`, `app-AMB.js`, `painel-gerar-nf.js`, `lib/triagem-da-devolucao.js` | ✅ Devoluções #765 (01/01/2027): a escolha fica no card antes de gerar a NF e entra na mesma gravação do vínculo, também quando é a extensão que registra; depósito que não grava volta "pendente", nunca "ok" |

Ordem: GW01 e depois GW02. São a frente nº 1 do relatório (destino físico da peça). O GW03, do lado do Mover, é independente e anda em paralelo.
Pergunta de campo nº 1 do relatório é desta conversa: o SQL `sql/2026-12-31-nf-devolucao-deposito.sql` foi aplicado em todas as tabelas?
Quantas notas novas têm FULL em DEFEITOS sem a decisão na NF? (medir só lendo; corrigir em lote só depois de conferir com o dono).
**Resposta (01/01/2027, consultas só de leitura que o dono rodou no Supabase):** o SQL está aplicado nas três tabelas (`devolucoes`, `devolucoes_amb`,
`devolucoes_girassol`), e há **zero** notas FULL em DEFEITOS nas três empresas: o furo do GW01 existia e não chegou a acontecer. Nada a corrigir em lote.

### WMS do galpão

| Ficha | P | O problema, em uma frase | Onde | Estado |
|---|---|---|---|---|
| GW03 | P1 | A tela já sabe que a peça é defeito, mas a **conferência na hora de guardar usa uma resposta guardada por 20 segundos** e ainda aceita posição de venda. | `lib/galpao-triagem-devolucao.js`, `lib/checkout/rotas-galpao-entradas.js` | ✅ #2701 (01/01/2027): quem grava pergunta a triagem na hora, e a resposta da lista toma o lugar da guardada |
| GW10 | P2 | Devolução com **produto trocado descoberta depois de guardar parte da nota**: o item que falta continua na lista com o produto errado, sem aviso. | `lib/galpao-entradas.js` | ✅ #2725 (01/01/2027) |
| GW04 | P1 | Pacote **retido no galpão aparece como "expedido"** entre o envio do lote e o envio do pacote (e por até 2 minutos no Mover): o aviso de cancelado some. | Expedição: `public/09-…finalizar.js`, `public/12-sync-init.js`, `server.js` · Mover: `lib/checkout/expedicao-consulta.js`, `rota-cancelados-bling.js` | ✅ Expedição #93 · Mover #2728 |
| GW05 | P1 | **Recontagem que muda a caixa** (3 de 10 → 2 de 15) depois que a lista de separação foi aberta: a lista segue com a embalagem antiga e cria tarefa de caixa aberta que não existe, ou deixa de criar a que existe. | `lib/galpao-separacao.js`, `lib/checkout/rotas-galpao-separacao.js` | ✅ #2743 |
| GW06 | P2 | Ao abrir uma caixa e mover as soltas, a **medida da caixa que ficou** passa a ser a de outra posição do mesmo produto (84 litros viram 3). | `lib/galpao-estoque.js`, `lib/galpao-catalogo.js` | ✅ #2749 |
| GW07 | P2 | **Mover soltas pra uma posição de caixas fechadas** responde "ok" e a posição perde a marca de caixa, a quantidade por caixa e a medida. | `lib/galpao-estoque.js`, `lib/checkout/rotas-galpao-local.js` | ✅ #2718: onde a mão alcança junta ("3 caixas de 10 + 2 soltas"), no alto recusa e diz onde as soltas estão |
| GW08 | P2 | O **% de ocupação** da posição não conta parte das peças soltas quando há caixa e soltas do mesmo produto (mostra 12,5% onde é 25%) e dá número mesmo sem a medida da peça. | `lib/galpao-palete.js`, `lib/checkout/rotas-galpao-local.js` | ✅ #2750: caixas + soltas; sem a medida da peça, a posição fica sem a conta |
| GW09 | P2 | Saída registrada **sem a posição** é ignorada, e o relatório de parados carimba "nunca saiu" num produto que saiu. | `lib/galpao-saidas.js`, `painel/relatorio-parado-galpao.js`, `painel/relatorio-saidas-galpao.js` | ✅ no PR desta linha: a saída incompleta que diz o produto prova que ele saiu |
| GO1 | melhoria | Com duas caixas no carrinho, um pedido que cabe nas duas pega a única em que o outro caberia, e o outro espera. | `lib/galpao-onda.js` | ✅ #2721 (o dono: "sempre opte pela melhoria!") |
| GD06 | P1 | **Plano de Compra**: produto que trocou de SKU (ou SKU reaproveitado) tem o "a caminho" casado pelo TEXTO do código — sugere 22 onde é 10, ou 10 onde é 22. | `lib/checkout/compras-a-caminho.js`, `lib/checkout/fabrica-rotas-painel.js` | ✅ #2745 |
| GD10 | P2 | Plano de Compra: com o cadastro em conflito no cache e o Bling negando a releitura, o saldo de OUTRO produto entra na sugestão. | `lib/checkout/plano-compra-saldos.js` | ✅ #2748 |

Ordem: GW03 → GW07 → GO1 → GW10 → GW04 → GW05 → GW06 → GD06 → GD10 → GW08 → GW09. O Plano de Compra (GD06, GD10) fica aqui mesmo (o dono, 01/01).
O GW07, decidido pelo dono em 01/01: a solta junta das caixas fechadas no piso ou onde se alcança fácil, e de preferência com as soltas que já existem.
Perguntas de campo nº 2, 3 e 5 do relatório são desta conversa (ligação Mover ↔ Devoluções por empresa; retidos em conflito; compras abertas com
código antigo, saídas sem posição e caixas do mesmo produto com tamanhos diferentes) — medir só lendo, dentro da ficha correspondente.

**Medido em 01/01/2027, só lendo** (conector de leitura, Girassol + GOOD, que dividem o galpão):
- **Saídas sem posição: nenhuma.** 41 saídas desde 05/12, 0 linhas incompletas nas duas empresas, histórico lido inteiro. A GW09 é prevenção.
- **Caixas do mesmo produto com tamanhos diferentes** (mais de 2 cm): 3 de 240 produtos com caixa medida — GOOD `PT-06-VERMELHO` (30,5×39×74,5 e 35×55×58) e
  `KJBD-459-GOLD` (uma com 26,5 de altura, as outras 12,5); Girassol `10-PLY-7P-180mm-LISA-100` (7×8×8 e 9×9×22). São estes os que a GW06 e a GW05 atingiam. E a
  GOOD `PT-06-ROSA` está com 40 e com 5 peças por caixa, em posições diferentes.
- **Posição com caixas e soltas do mesmo produto: 1** (GOOD `CUP-801s-PRATA` em D-05-01-01: 2 caixas de 36 + 23 soltas), a única que a GW08 muda hoje.
- **Não dá pra medir pelo conector** (ele não tem essas consultas): a ligação Mover ↔ Devoluções de cada empresa (nº 2), os retidos com estado divergente (nº 3) e
  os pedidos de compra abertos com código antigo (nº 5). O terceiro aparece sozinho depois do #2745: o Plano de Compra diz "⚠️ confira" no produto.

### Motor do dashboard

| Ficha | P | O problema, em uma frase | Onde | Estado |
|---|---|---|---|---|
| GD02 | P1 | O filtro "Lucro (1)" mostra uma venda e o **Excel baixa duas**, com a devolvida levando margem: somar a coluna dobra o lucro. | `painel/dashboard-analise.js` | ✅ #2715: a venda desfeita não tem número em lugar nenhum da Análise (contador, filtro, resumo, tabela, cartões e Excel leem a mesma conta) |
| GD11 | P2 | **Cancelar o aviso** do Excel do período longo deixa o botão travado até recarregar a página. | `painel/dashboard.html` (≈2185–2214) | ✅ #2741: a pergunta vem antes de travar o botão, e ele volta em qualquer saída |
| GD04 | P1 | O **Excel do histórico sai incompleto sem avisar** quando uma página falha (201 → 200), para em 40 mil pedidos calado, e mistura canais se o filtro muda no meio. | `painel/dashboard.html` (≈2185–2214) | ✅ #2741: o filtro é o do clique; página que não vem, pedido repetido ou conta que não bate = não há arquivo, com o motivo. Sem o teto de 40 mil |
| GD05 | P1 | O servidor do histórico pode **repetir ou perder pedido entre páginas** (venda nova no meio, teto de 80 mil linhas calado, resposta do banco cortada em 1.000 linhas com pedido pela metade). | `lib/checkout/historico.js` | ✅ #2742: a página é uma lista de pedidos, lida pelo número e pela chave da linha, com o total conferido; o período trocado no meio refaz a lista. Mede também quantas linhas cada Supabase dá por resposta |
| GD09 | P2 | A coluna "% M.C." mostra **3.000% e −3.000%** quando o total da margem é zero. | `painel/dashboard.html` (≈1908, 1944) | ✅ #2738: a participação só aparece quando o período deu lucro |
| GD08 | P2 | No Excel, a **tarifa estimada do TikTok sai com o rótulo "Bling"**. | `painel/dashboard-conta-do-pedido.js`, `painel/dashboard-analise.js` | ✅ #2739: o rótulo sai da mesma decisão do valor (a tarifa e o frete) |
| GD07 | P2 | O mesmo filtro de 7 dias **troca de fonte às 21h** de São Paulo (a conta usa o dia em UTC). | `painel/dashboard.html` (≈103, 633, 937, 1677) | ✅ #2740: a tela e o servidor contam o dia de São Paulo (o servidor também descartava pelo UTC: a prova do laudo não via) |
| GD01 | P1 | A **margem de um SKU muda de sinal conforme a tela**: o Top Produtos do período curto rateia o lucro do pedido pela receita (A +15, B +15); o histórico abate o custo de cada um (A +50, B −20). | `painel/dashboard.html` (≈1445), `lib/checkout/backfill-motor.js` (≈657) | ✅ #2751: o custo de cada produto em qualquer período (`painel/dashboard-margem-produto.js`) |
| GD03 | P1 | No histórico, **SKU sem custo aparece com lucro R$ 0 e 0%**, e o com custo em parte das vendas aparece com a taxa como se fosse de todas. | `lib/checkout/historico.js` (≈996, 1133), `painel/dashboard.html` | ✅ #2751: a margem diz de quantas unidades fala (`lib/checkout/margem-por-sku.js`); sem nenhuma, não há número. Vale no chat e no conector |
| GD12 | P2 | Com o **frete ausente**, o período curto mostra margem provisória por SKU e o histórico deixa em branco: as duas visões não se comparam. | `painel/dashboard-conta-do-pedido.js`, `lib/checkout/backfill-motor.js` | ✅ #2751: a venda sem o frete entra no produto com o ⏳ e o valor do lucro que está sem ele; no histórico segue sem margem |

Ordem sugerida: primeiro as pequenas de tela e arquivo (GD02, GD11, GD09, GD08), depois o par do Excel (GD04 no cliente e GD05 no servidor — até o
GD05 entrar, dois arquivos do mesmo tamanho ainda podem trazer pedidos diferentes), depois GD07, e por último a regra da margem por SKU (GD01,
GD03, GD12), que é UMA definição a ser usada no ranking, no histórico e no Excel.
Sobre GD01: o critério do histórico (custo próprio de cada SKU) é o que combina com a regra do dono de 23/12/2026 ("margem/lucro de anúncio nunca
por média"). O rateio pela receita do período curto é o que tem de mudar — ou, se ficar por algum motivo, sair escrito na tela e fora de decisão de preço.
Perguntas de campo nº 4 e 6 do relatório são desta conversa (limite de linhas por resposta de cada Supabase; períodos conciliados por canal).
O aviso antigo do `docs/TARIFAS-MARKETPLACES.md` sobre o cofre do Magalu foi corrigido junto com esta tabela.
**Medido em 01/01/2027** (pergunta nº 4): o Supabase das três empresas devolve **no máximo 1.000 linhas por resposta**. É o que as leituras do histórico contam, e confirma
o terceiro furo da GD05 (200 pedidos de seis itens não cabiam numa resposta). A medida se refaz depois de cada deploy e aparece na saúde do conector,
"linhas por resposta do banco" (`lib/checkout/supabase-teto.js`); menos de 1.000 sai como erro.

### Agentes vendedores — uma conferência, sem ficha

**Resolvido pelo #2751** (o texto abaixo é o de antes dele). O chat e o conector agora respondem margem `null` quando não se sabe, e `margem_cobre` diz de
quantas unidades ela fala. Quem decide preço continua lendo `margem_por_anuncio`; do ranking, só com a margem cobrindo todas as unidades.

Enquanto GD01 e GD03 não entram, **a margem por SKU tem dois defeitos que atingem decisão de preço**:
(a) no período curto o Top Produtos rateia o lucro do pedido pela receita, então produto que dá prejuízo dentro de um pedido com outro item aparece com lucro;
(b) no histórico, SKU sem custo aparece com lucro zero e SKU com custo em parte das vendas aparece com a taxa cheia.
O que conferir: **de onde cada agente lê a margem por produto.** Quem lê de `margem_por_anuncio` (a conta de 1 unidade no preço do dia) não é atingido.
Quem lê do ranking do dashboard (`ranking_itens`, `historico-longo`, Top Produtos) precisa, até lá, não decidir preço em SKU com custo faltando
nem pelo período curto. Se algum agente lê dali, registre aqui qual, e combine com a conversa do motor pelo quadro.

**Conferido em 01/01/2027** (conversa Girassol Ads / indicadores ML), no código da main `83b64e85c` e pelo conector de leitura:

| Quem | De onde vem a margem | Atingido? |
|---|---|---|
| Vendedor Piloto (aba Propostas) e os botões de preço, promoção e atacado | a conta de 1 unidade do anúncio no preço, a mesma de `margem_por_anuncio` (`lib/ml-anuncios-margem.js`, `lib/ml-promocoes-margem.js`) | Não. Sem custo não há conta nem proposta: em 01/01 a tela dizia "2 anúncios estão sem conta … não olhei o preço nem as promoções deles" |
| Lucro por anúncio na aba Vendas, no relatório do dia e no veredito da mudança de preço (`lib/ml-diario.js`) | a margem de cada LINHA do histórico (`vendas_historico`), já com o custo próprio do SKU; não passa pelo agregado por SKU | Não. Linha sem custo, tarifa ou frete vem nula, e o lucro daquele período fica "sem dado" |
| Agentes de preço, `vendedor-piloto`, `ads-otimizador` e `vendedor-ia` | a margem que quem chama mede no preço proposto | Não: nenhuma rota ou rotina os roda hoje (a página dos agentes só lê a configuração e o diário). Quem ligar tem que entregar a conta do anúncio, nunca o ranking |
| Aba Ads, por anúncio (`lib/ads-por-anuncio.js`) | as unidades vendidas do anúncio × o que sobra de 1 unidade, da mesma conta de `margem_por_anuncio`, menos o gasto | Não. Sem a conta do anúncio, diz o que falta |
| **Chat de análise do dashboard e o conector de leitura** (`lib/checkout/chat-analise.js`: `ranking_itens`, `buscar_item`, `evolucao_item`, `comparar_periodos`) | o agregado por SKU do `historico-longo` | **Sim, pela GD03.** Não pela GD01: ele usa o histórico também no período curto |

O chat e o conector não mudam preço, mas respondem a quem pergunta. Até a GD03 entrar, a margem por SKU que vier deles **não serve pra decidir preço** em
item com custo faltando: a decisão sai de `margem_por_anuncio`. O alcance medido pelo `resumo_periodo` de 2026 inteiro: GOOD com 16 unidades sem custo;
Girassol e AMBTotal sem aviso de custo faltando.

Pra conversa do motor, na GD03:
- a causa é `mar += (mg || 0)` no agregado por SKU (`lib/checkout/historico.js`): o mesmo zero entra quando falta a **comissão ou o frete**, não só o custo;
- a resposta precisa dizer, por SKU, quantas unidades e quanto faturamento ficaram sem margem; hoje só o total do período diz (`un_sem_custo`, `margens_sem_parcela`);
- o chat (`itemDe` e a comparação de itens de `comparar_periodos`) tem que passar isso adiante: margem nula quando nenhuma unidade tem conta, e a taxa só sobre o que tem;
- o aviso do chat diz que custo faltando deixa a margem "SUPERESTIMADA"; a linha sem custo, gravada sem margem, entra como zero. Conferir o texto no mesmo PR.

### DRE — um aviso, sem ficha

Nenhuma ficha muda o total de um mês: GD01, GD03 e GD12 mudam a margem **por produto**, e o total do pedido fecha igual nas duas contas; GD02, GD04 e
GD05 são do Excel e da lista do dashboard. Então **não há o que recalcular no DRE** por causa desta auditoria. Dois cuidados: não usar o Excel do
histórico pra fechar mês enquanto GD04 e GD05 não entram (pode vir com pedido a menos ou repetido, sem aviso; são o #2741 e o #2742); e `lib/dre-mes.js` está reservado no
quadro pela conversa do motor (#2694) — combinar por lá antes de mexer.

## O que o GPT disse que funciona e é pra preservar

Bipe repetido reconhecido como repetição (o saldo não duplica); a reserva de caixa do carrinho entre as duas empresas do galpão; a recusa (409) de
posição boa pra devolução com depósito de defeito confirmado; o atalho do ano passado; o filtro de empresa no histórico. Nenhum conserto pode
desfazer isso — os controles estão nos roteiros `provas.cjs` e `guarda.cjs`.
