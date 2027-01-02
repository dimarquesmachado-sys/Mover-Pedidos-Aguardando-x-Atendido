# O Lucro Presumido no DRE — Magazine Girassol, 2027

Continuação de `docs/NORTE-DRE.md`. O dono mandou dois pedidos em 23/12/2026 ("Quero abrir a DRE de janeiro com os tributos, percentuais,
faixas, datas e fórmulas já configurados. O sistema deve identificar sozinho quando cada regra se aplica. Eu só edito se precisar"; e o
complemento da importação e da venda a consumidor final). Este arquivo é o plano: um PR por passo. **O repositório é público: nenhum número
da empresa entra aqui.**

## O que mudou em relação ao norte

A regra "percentual não mora no código" valia enquanto se esperava a contabilidade. **O dono a trocou**: os percentuais da lei vêm prontos, com
vigência e fonte, num lugar só, e a configuração da empresa pode mudar qualquer um. O que continua valendo: só admin; sem dado não é zero;
estimado e apurado são ditos; mês fechado não muda sozinho; o Simples (até 12/2026) e a AMBTotal ficam como estão; a GOOD não entra.

## Conferido nas fontes oficiais (23/12/2026)

| Regra | Onde |
|---|---|
| presunção maior só sobre o que passa de R$ 5 milhões no ano; acréscimo de 20% (era 10%); IRPJ desde 01/01/2027, CSLL desde 01/03/2027 | LC 224/2025, art. 4º, §§ 4º e 5º; LC 239/2026, arts. 4º e 15 |
| quota de R$ 1.250.000 por trimestre, a sobra vai pros seguintes do mesmo ano, o acerto no 4º | IN RFB 2.305/2025, art. 15 (IN 2.306/2026) |
| PIS/Cofins e IPI até 28/02/2027; CBS (10,4%) e IBS (0,1%) valem de 01/03/2027; antes disso o destaque na nota é teste | comunicado conjunto RFB/CGIBS de 23/12/2026 (acordo submetido a referendo do STF: reconferir) |
| crédito da CBS sobre o estoque: inventário em 31/12/2026, uma vez só; importado = o PIS/Cofins-Importação pago, sem o adicional; apropriar até 30/06/2027; 12 parcelas | Decreto 12.955/2026, arts. 605 a 610 |

**Atenção no crédito de estoque da CBS:** o art. 605 dá o direito a quem, em 31/12/2026, estava no regime CUMULATIVO do PIS/Cofins (ou tinha
bens com ST ou monofásicos). Nessa data a Girassol ainda está no Simples. Ter ou não o direito é pergunta pra contabilidade — o sistema não
lança esse crédito sozinho. O crédito de ICMS da saída do Simples é outra conta, estadual, com o mesmo inventário.

## A fila

| # | Passo | Aceite | Estado |
|---|---|---|---|
| P1 | **A conta do IRPJ e da CSLL** (`lib/dre-presumido.js`): adicional pela base, presunção maior, sobra, acerto do ano, provisão do mês | as tabelas do pedido, ao centavo; a CSLL do 1º trimestre com excedente sai "em revisão" | **entregue** |
| P2 | **A configuração que já vem pronta**: os 11 tributos, os dois períodos (jan–fev, mar–dez), fonte e data de cada um; "Editar a partir de", "Restaurar padrão" com prévia, histórico | instalar duas vezes não duplica nem desfaz edição; quem preencheu à mão fica com o dele; só onde o regime é o Presumido (hoje, a Girassol) | **entregue** |
| P3 | **O mês e o trimestre no DRE**: PIS/Cofins sem o ICMS na base; IRPJ e CSLL abaixo do resultado antes dos tributos, com a provisão; "Ver cálculo" | dezembro/2026 continua Simples; sem o ICMS da nota, a margem diz o que falta | **entregue** |
| P4 | **Apurado × pago por tributo**: várias guias, parcelas, juros e multa à parte, competência | o pagamento baixa a obrigação e não vira despesa de novo | P4a, o apurado: **entregue**. P4b, crédito, guia e saldo: **entregue** |
| P5 | **O leitor de XML** (o dono, 24/12: "puxar pra dentro do nosso sistema as NF que o mlivre emitir … um lugar pra subir os XML e aí sim rodar ler eles tudo"): NF-e de venda, devolução, compra e importação, CT-e e NFS-e; por upload (muitos de uma vez, ou zip) e, sozinho, as que o Mercado Livre emite | por item, com cancelamento e nota repetida contada uma vez; débito e crédito saem da nota e batem com o da contabilidade, ou a diferença é dita nota a nota; sem guardar CPF | P5a1, o leitor: **entregue** (`lib/dre-xml.js`), falta conferir com um XML de verdade de cada tipo; P5a2, subir (XML ou zip), guardar sem CPF e somar o mês por imposto: **entregue** (`lib/dre-notas.js`); P5a3, comparar com o apurado da contabilidade, por imposto: **entregue** (`lib/dre-notas-apurado.js`; nota a nota só se ela mandar a lista dela); P5b, as do Mercado Livre, sozinhas todo dia ou por mês: **no ar, a conferir com as notas de verdade** (`lib/dre-notas-ml.js`); P5d, as que o Bling emite, de todos os canais, com as canceladas, toda noite: **entregue** (`lib/dre-notas-bling.js`) |
| P6 | **ICMS por estado**: 4% / 7% / 12% na saída, 18% em SP, DIFAL e FCP das 27 UFs; o DIFAL que o ML já cobra uma vez só | T1 a T3 do pedido; UF ou item sem regra validada aparece com o faturamento afetado | P6a, a alíquota e o FCP das 27 UFs, com a lei e a vigência, na Configuração: **entregue** (`lib/dre-uf.js`; é a regra geral: produto com alíquota própria fica com a nota). P6b, a conta de uma venda por estado, jan–fev × mar–dez, na tela Imposto da venda: **entregue** (`lib/dre-venda-imposto.js`, T1 a T3 ao centavo; simulação). P6c, as notas de venda contra a regra do mês (regime de quem emitiu, ICMS, DIFAL, FCP, PIS/Cofins e a base, CBS), na tela Notas e nos lembretes: **entregue** (`lib/dre-notas-regra.js`; só aponta; produto de regra própria é contado, não conferido). P6d, a nota de qualquer canal que sai no regime errado vira aviso vermelho no checkout, na hora (`lib/nf-regime-vigia.js`) |
| P7 | **Créditos e estoque**: inventário de 31/12, importação por lote, ST de SP em 01/04/2027, créditos de CBS sobre comissão, Ads e frete | T4 e T5; crédito sem documento é zero; saldo por tributo, sem misturar | a fazer |
| P8 | **O simulador jan–fev × mar–dez** por SKU, canal e UF, com 90 dias de venda | não muda preço nem anúncio; diz a cobertura | **entregue** (01/01/2027, `lib/dre-simulador.js`, na tela Imposto da venda › Vendas de 90 dias: a margem do dashboard com o imposto de cada período, por produto, canal e estado; sem IRPJ, CSLL, INSS da folha e créditos, e a tela diz) |

## Decidido no P1

- **A CSLL do 1º trimestre de 2027:** o acréscimo é 10% até fevereiro e 20% de março em diante, e não há regra oficial pra dividir o excedente.
  A conta usa a menor taxa e mostra, em `em_revisao`, quanto a mais daria pela maior. Sem excedente, nada fica pendente.
- **A diferença a favor no acerto do ano** sai em `ajustes`, por trimestre. O trimestre fechado não muda; deduzir, compensar ou pedir de volta
  é com a contabilidade.
- **Trimestre sem a receita** zera a sobra conhecida e impede o acerto do ano: a tela tem que dizer.

## Decidido no P2

- **O ponto de partida é o dos dois arquivos do dono** ("configura agora inicialmente exatamente conforme o apontamento"), com as referências do
  ICMS (18%, 4%, 7% e 12%) e do PIS/Cofins-Importação. As exceções por produto e a tabela das 27 UFs são do P6; a importação por lote, do P7.
- **O que se edita manda** ("se a Contabilidade falar que é X, eu entro no sistema e altero e passa a valer X"): vale do mês escolhido em diante,
  mesmo que a lei troque aquele número depois; a prévia avisa da troca. O que não foi editado segue a lei — mudar o percentual do PIS em
  janeiro não o segura depois de fevereiro.
- O padrão mora em `lib/dre-tributos.js`; o arquivo da empresa guarda só as mudanças. Não há instalação que duplique ou desfaça edição.
- CBS e IBS de 2028 ficam em branco de propósito: em dezembro de 2027 a configuração cobra. A CBS que a pessoa tiver editado continua valendo.

## Decidido no P3

- **A provisão do mês** é a conta acumulada do trimestre até ele − a acumulada até o mês anterior, cada uma com a regra que valia no mês dela: os
  três meses somam sempre a conta do trimestre, e o mês que já passou não muda quando alguém edita um percentual depois.
- **A receita** é a do histórico do dashboard (valor da nota, pelo dia da venda, todos os canais). É estimativa e a tela diz.
- **A margem do pedido já desconta a alíquota do Simples** (o dashboard sempre aplica uma): no Presumido ela é devolvida antes de entrarem os
  impostos da venda. (01/01/2027: o dashboard passou a descontar o imposto de cada venda — ver "O dashboard no Presumido", no fim.)
- **Sem o ICMS das notas** não há PIS/Cofins (a base é a venda sem ele) nem margem final. Aparecem a margem antes dos impostos, o IRPJ, a CSLL e
  o nome do que falta. O P4 (lançar o apurado pela contabilidade) já fecha o mês sem esperar o P5.

## Decidido no P4a

- **O apurado manda no calculado**, e é informado na própria conta do DRE (✏️), só de período que já acabou. Zero é zero; apagar volta ao calculado.
- **Dois números**: o imposto sobre as vendas (sai da margem) e o valor a recolher (depois dos créditos). O segundo não mexe no DRE: é dele que as
  guias vão dar baixa, no P4b.
- Com o ICMS e o DIFAL do mês, o PIS e a Cofins se calculam sozinhos sobre a venda sem eles.
- **O DIFAL que o Mercado Livre cobra** sai da soma quando o DIFAL do mês é informado: a tela pede pra somar os dois no campo.
- IRPJ e CSLL são do trimestre: a diferença entre o apurado e o estimado cai no 3º mês, e os dois primeiros não mudam.
- Os impostos da venda são os do mês inteiro, inclusive das vendas ainda fora da margem (como já era com a guia do Simples), com aviso.

## Decidido no P4b

- **Crédito e guia são lançamentos**, em categorias fixas que só aparecem pra quem tem mês no Lucro Presumido: já têm anexo, previsto/confirmado e
  histórico. Crédito previsto = a conferir; confirmado = validado, e só esse abate.
- **Cada crédito só abate o seu imposto**: ICMS de SP não paga DIFAL, FCP nem ST; CBS não paga IBS. O que sobra passa pro mês seguinte.
- **A guia dá baixa e nunca é despesa.** Juros e multa são despesa do mês em que foram pagos. Uma despesa chamada "GNRE", "DARF IRPJ"… é avisada.
- **Crédito de frete e serviço soma no resultado; o de compra, importação e estoque não**: ele barateia a mercadoria, e falta saber se o custo do
  Bling já está sem o ICMS e o IPI (pergunta em aberto pro dono e pra contabilidade).
- **GNRE**: o Bling gera GNRE e DARE-SP sozinho quando a nota é autorizada (opção "Lançar GNREs e DARE ao emitir nota") e paga pela Bling Conta, com
  autorização no aplicativo (ajuda.bling.com.br, artigo do DARE-SP, lido em 24/12/2026). Com a inscrição estadual no destino o DIFAL passa a ser
  mensal. No DRE o DIFAL é o da venda nos dois casos: muda só como se paga. Ler as GNREs pagas do Contas a Pagar do Bling fica pra depois do P5.
- **Inscrição estadual por estado (24/12, `lib/dre-ie.js`): entregue.** O dono: "tem q ter um campo pra eu assinalar se tenho ou não a IE, pq aí não preciso tirar GNRE". Marca-se na
  Configuração, com o dia e o número (opcional, "fica um controle a mais"); a tela das Notas separa o DIFAL das vendas em GNRE por venda × guia do mês. A área Financeiro › GNRE do Bling (24/12) exporta XML; falta saber se dá pra ler sozinho.

**O estoque de 31/12 (24/12/2026):** a foto do estoque é tirada sozinha todo fim de dia (23h45), nas três empresas — 📸 Estoque do dia, `lib/estoque-foto.js`. A equipe está contando
pelo WMS e o dono aprova no Bling; a de 31/12/2026 traz o saldo do Bling, o contado ao lado (e o que ninguém contou), custo e posições. O dono: "não tem nada mais no FULL".
Ela não substitui o inventário formal que a contabilidade pedir; o crédito em si é o P7.

**O rendimento da aplicação (29/12/2026):** o que o BTG rendeu e o cashback entram inteiros na base do IRPJ e da CSLL, sem presunção, no mês em que renderam (`lib/dre-presumido-mes.js`). É provisão: a Receita
cobra no resgate e, nos fundos, em maio e novembro (IN RFB 1.700/2017, art. 215; Solução de Consulta Cosit 335/2018), então a guia do trimestre pode vir diferente, e o apurado pela contabilidade manda. O IR que o
banco reteve não é despesa: desconta do IRPJ a pagar, menos quando a contabilidade informou o "a recolher". O mês de perda não abate a base das vendas. **A conferir com a contabilidade:** se ela prefere ver o
rendimento só no trimestre do resgate, e se o cashback entra como outra receita.

## O dashboard no Presumido (01/01/2027)

O dono, no primeiro dia da Girassol fora do Simples: "o dashboard da girassol não é um a alíquota única agora, é lucro presumido. veja o DRE". `lib/checkout/imposto-da-venda.js`: no mês do Presumido, cada venda desconta o
imposto do estado do cliente, com a conta da tela Imposto da venda e os percentuais da Configuração do DRE. Nada é cadastrado no dashboard: mudou no DRE, muda lá, sem recarga do histórico (a conta é refeita na leitura).

- **Só o estado importa**: ICMS + DIFAL dão a alíquota interna do destino, seja o produto importado ou nacional. Sem o estado, vale o de SP e a tela diz quantas são.
- **A venda de hoje, ainda não bipada**: guarda só a sigla do estado — a do pedido do Bling ou, antes da etiqueta, a do envio do Mercado Livre —, nas consultas que já eram feitas.
- **Fora da conta, e a tela diz**: IRPJ e CSLL (do trimestre, no DRE), ST (só a nota diz) e o crédito do ICMS da importação — que abate o imposto a pagar, não o da venda. O IPI entrou em 02/01/2027, pela nota de cada venda
  (`lib/dre-ipi-das-vendas.js`); as calculadoras de preço ainda não o contam.
- **Percentual que falta ou arquivo que não se lê**: sem número e com o motivo; no histórico fica o que estava gravado. Nunca a alíquota do Simples no lugar.
- **O DRE não muda**: ele devolve o que o dashboard descontou e põe o que a contabilidade apurou.
- **As calculadoras de preço** (Esteira, margem por anúncio, promoções, atacado, agentes) não sabem o estado do cliente: usam a média dos estados pra onde a loja vendeu nos últimos 90 dias, cada um com o peso do que
  faturou (`lib/checkout/imposto-medio.js`, medida de madrugada). Na entrega Flex o motoboy só vai até a região da loja: a conta usa o de SP, e as vendas Flex do Mercado Livre ficam fora da média (as da Entrega
  Direta da Shopee e do Vapt do Magalu entram: o histórico não diz quais são). As telas dizem quanto é a média e de quanto a quanto vai.
- **A fazer**: trocar a regra pelo imposto da nota, venda a venda, quando o P5 estiver conferido.
