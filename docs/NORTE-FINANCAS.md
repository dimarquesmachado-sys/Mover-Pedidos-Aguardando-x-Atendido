# NORTE — o Financeiro de cada empresa (só do admin, junto do DRE)

**De onde vem (o dono, 25/12/2026):** "toda empresa deverá ter tipo um Financeiro/Finanças andando junto. Que eu posso subir os DAS que a
contabilidade passar, impostos, etc, e isso ser lido aqui pro nosso sistema" … "tem q ser armazenado pra sempre aqui pra podermos consultar e
refletir comparar os números qdo precisar" … "extratos documentos mercadolivre mercadopago, tem q ser guardados por mês, e q seja possível eu
também acessar e baixar as faturas, NFs, que os marketplaces mandam. e q o nosso sistema cruze isso tudo depois" … "E fazer bater o DRE. Depois
podemos fazer um de-para do q é cada conta no extrato. Vc liga tb com o financeiro da shopee, magalu etc … pra verificar … se realmente tão
pagando o q dizem pagar … hj a gente fica só na confiança de q o dinheiro de uma venda cai mesmo pra gente" … "Criar uma área de arquivos por
cada marketplace de relatórios … uma área que é nosso DRE pra lançar despesas, boletos e seus comprovantes … que tudo se relacione … dashboard
x DRE x arquivos relatórios marketplaces … como o mercado outros sistemas por aí funcionem".

Este arquivo é o contexto inteiro da frente. Um PR por passo; o estado é atualizado na tabela.

## As regras deste norte

- **Só admin, só empresa com DRE** (`dre: true` na ficha): hoje as três. A AMBTotal foi primeiro; a Girassol depois; a GOOD
  entrou em 28/12 (o dono: "Pode criar o DRE da GOOD. Mas não vou mexer … mto não, pq ela vai ser incorporada à Girassol"). Peça única no `lib/`, a empresa como parâmetro: a próxima liga pela ficha.
- **O REPOSITÓRIO É PÚBLICO.** Extrato, guia, saldo, CNPJ, número de conta e inscrição NUNCA entram nele: nem em teste, nem em fixture, nem em
  documento, nem em corpo de PR. Os arquivos moram no disco `/data` da empresa (`<cache>/financas/`), entram no backup cifrado e só saem por
  rota de admin. Teste usa arquivo inventado.
- **Quem sobe os arquivos é o dono, pela tela.** O Claude não grava na produção. O que o dono manda numa conversa volta pra ele num zip
  organizado, e é esse zip que ele arrasta na tela.
- **Nada se apaga.** "Tirar" esconde; o arquivo fica. O mesmo conteúdo não entra duas vezes.
- **O nome do arquivo engana** (caso real: dois extratos com o mês trocado, um repetido e um relatório de julho com nome de agosto). O mês é o das
  datas de dentro quando dá pra ler; a diferença é dita. Sem mês em lugar nenhum: "sem mês", até alguém dizer. Nunca se chuta.
- **Número errado é pior que número ausente.** Leitor de extrato só vale com a prova do saldo (saldo anterior + lançamentos = saldo do dia).
  Extrato que não fecha não entra na conta: fica como arquivo.
- **Só leitura fora daqui:** banco, Mercado Pago, Magalu Pay, Shopee e TikTok nunca recebem escrita por esta frente.
- **Rota e log sem dado pessoal:** o extrato tem nome de cliente em Pix. A tela do admin mostra; o conector de leitura e o log, não.
- Telas no padrão do dono (CLAUDE.md), celular e desktop com o mesmo menu.

## Como os sistemas de gestão fazem (o desenho que se segue)

Quatro peças que se ligam, e que o mercado chama assim:

1. **Arquivo de documentos** (GED): tudo o que chega de fora, guardado por competência, origem e tipo, com o que falta à vista.
2. **Movimento** (extrato lido): cada linha do banco e de cada carteira (Mercado Pago, Magalu Pay, Shopee, TikTok) vira um lançamento com data, valor e
   histórico, conferido pelo saldo. É a "importação de extrato" dos ERPs (OFX, PDF, planilha).
3. **Conciliação**: cada linha do movimento ganha uma explicação. São três tipos:
   - **transferência entre contas da própria empresa** (o saque do Mercado Pago que cai no banco): casa valor e data dos dois lados e some da conta;
   - **repasse de venda** (o marketplace pagando): casa com o que o dashboard diz que aquele canal devia pagar no período;
   - **despesa ou receita** (galpão, contador, imposto, câmbio, fornecedor): casa com um lançamento do DRE, pelo **de-para** (a regra "histórico
     que contém X é a categoria Y"), que o dono confirma uma vez e vale dali em diante.
   O que sobra sem explicação é a lista de trabalho: é ali que aparece o dinheiro que não caiu e a despesa que ninguém lançou.
4. **Fechamento**: o mês em que tudo está explicado bate com o DRE (que já tem o fechar e o reabrir).

## A fila de PRs

| # | O passo | Aceite | Estado |
|---|---|---|---|
| F1 | **O arquivo**: subir (vários, ou zip que se abre), o mês pelas datas de dentro, origem e tipo pelo nome, o quadro do ano com o mês que falta, baixar um arquivo, o mês ou o ano, mudar e tirar | os arquivos reais da AMBTotal de 2026 caem no mês certo, com os de nome trocado avisados | **este PR** |
| F2 | **O leitor dos extratos**: Banco do Brasil (os dois desenhos de PDF), Mercado Pago (PDF e planilha), Magalu Pay (PDF) e o relatório do Magalu (CSV) viram movimento, com a prova do saldo | todo saldo do dia fecha; mês repetido, faltando ou com buraco entre o saldo final e o inicial seguinte é dito | **feito em 27/12**: Banco do Brasil, Magalu Pay e Mercado Pago (`lib/financas-movimento`); em 28/12, a conta investimento do BTG (`lib/financas-btg`) |
| F3 | **Leitura pras outras conversas**: consulta no conector (`docs/CONECTOR-LEITURA.md`) com o que há guardado por empresa, mês, origem e tipo, e os totais do movimento. Sem nome de cliente, sem número de conta | outra conversa descobre sozinha que o extrato de tal mês existe | **feito em 26/12** (`financeiro_guardado`): o que há guardado e o que falta, e as notas de serviço do Magalu linha por linha (o dono: "As NFs de serviço eu subi no finanças, consulte la"). Os totais do movimento dos extratos esperam o F4 |
| F3b | **O Claude guardar direto da conversa** (o dono, 25/12: "quero poder enviar aqui nas conversas e o Claude subir já no nosso sistema"). Hoje não há caminho: o conector é só leitura (regra dele) e o Claude não alcança a produção. Depende de o dono escolher o caminho (ver o fim) | o arquivo mandado numa conversa aparece no quadro sem o dono abrir a tela | **espera a decisão do dono** |
| F2b | **O extrato que entra sozinho** (o dono, 29/12: "Nao tem como pegar os extratos por api e ja salvar no financeiro dre?"): o do Mercado Pago, pela API, todo mês fechado | o mês só entra com o saldo provado; com o PDF, os dois dizem o mesmo saldo; nada conta duas vezes | **feito em 30/12** (`lib/financas-mp-api`). O do Banco do Brasil espera o dono criar o acesso à API de Extratos (certificado e chaves só no Render, nunca no chat) |
| F4 | **Transferências entre contas próprias**: saque do Mercado Pago e do Magalu Pay × entrada no banco, um a um | bate no centavo nos meses já conferidos à mão; o que não casa aparece dos dois lados | **feito em 27/12** (`lib/financas-transferencias`) |
| F5a | **A guia do Simples vai sozinha pro DRE** (o dono, 27/12: "subi os DAS, já disse q já tinha subido … senão pede coisas duplicado à toa"): a guia guardada aqui é lançada no mês das vendas, e o extrato do banco prova o pagamento | toda guia do ano com a saída do valor exato no banco entra como paga, com o dia; sem a prova, entra como prevista | **feito em 27/12** (`lib/financas-guias`) |
| F5 | **O que é cada gasto do extrato** (o dono, 25/12: "um de-para do que é cada conta/lançamento do extrato"): por quem recebeu, dito uma vez. Galpão, contabilidade, motoboy, retirada de sócio viram lançamento no DRE; importação e compra de mercadoria ficam fora, porque já estão no custo | um mês inteiro do banco fica 100% explicado: cada saída é transferência, guia, desconto da venda, gasto dito ou "falta dizer" | **feito em 28/12** (`lib/financas-gastos`) |
| F5b | **O que a aplicação rendeu, no DRE** (`lib/financas-rendimentos`): o rendimento e o cashback do BTG como receita, o imposto retido como despesa, no mês do extrato. A taxa da carteira vai pelo F5, dita uma vez | o rendimento de cada mês do extrato está no DRE uma vez só | **feito em 29/12**. No Simples, o imposto retido é despesa. No Lucro Presumido (a Girassol em 2027) ele não é: o rendimento e o cashback entram na base do IRPJ e da CSLL do trimestre, no mês em que renderam, e o retido desconta do IRPJ a pagar (`docs/NORTE-DRE-PRESUMIDO.md`). O mês fechado, ou o que alguém tirou do DRE, não cobra o imposto |
| F6 | **O repasse de cada canal × o que caiu**: Mercado Livre (extrato do Mercado Pago, já lido por `chat-extrato-mp`), Magalu (`magalu-financeiro-cofre`), Shopee (`shopee-escrow`), TikTok (`tiktok-financeiro`) × o banco e as carteiras | por canal e mês: devia pagar, pagou, falta, com a lista das vendas que não fecharam | **Shopee feito em 28/12** (`lib/financas-carteira-shopee`): saldo parado, saques e o banco. **TikTok feito em 29/12** (`lib/financas-repasse-tiktok`): cada pagamento que ele diz que fez × o depósito "BYTEDANCE" na conta em que ele paga (a API diz os últimos dígitos dela). Faltam Mercado Livre e Magalu |
| F7 | **Área de cada marketplace**: faturas, notas e relatórios que o canal emite, puxados sozinhos onde há API (a fatura do ML já é guardada por `ml-billing-arquivo`) e subidos à mão onde não há; tudo aparece no mesmo quadro | o dono baixa a fatura e a NF do mês de cada canal num lugar só | a fazer |
| F7a | **O que falta, pelas vendas** (o dono, 30/12: "analisar mes a mes e passar a falar se algo falta ou nao … um sistema anti falha, anti documento faltante"): o canal que vendeu no mês tem que ter guardado o que ele emite | o mês com venda no canal e sem a nota dele aparece na tela, com o caminho no painel; mês sem as vendas lidas é "não sei" | **feito em 30/12** (`lib/financas-conferente`) |
| F7b | **A nota das tarifas do Mercado Livre entra sozinha**: `/billing/integration/periods/key/{mês}/documents` e `/billing/integration/legal_document/{file_id}` (PDF e XML) | a de cada mês fechado aparece guardada sem ninguém subir | a fazer |
| F7c | **O CT-e do Mercado Livre entra sozinho** em DRE › Notas, pelo mesmo download em lote das notas de venda (`lib/ml-lote-notas`) | os do mês somam no grupo "Fretes contratados"; o que tem outro tomador é recusado e dito | espera o dono colar o que o Mercado Livre aceita no pedido (a sonda já existe: `/ml-full/sonda-lote`) |
| F7d | **Shopee e TikTok**: ler a nota que o dono sobe (o desenho de cada uma), e ver se a Toolbox consegue baixar da página | a nota subida cai no mês certo sozinha, com o valor | espera a 1ª nota de cada um |
| F7e | **Afiliados**: quanto cada canal cobrou de comissão de afiliado no mês, e os papéis de cada um (ver abaixo) | o número do mês por canal na tela, com o que falta de papel | a fazer |
| F8 | **Fazer bater o DRE**: o mês do DRE mostra o que o banco confirma de cada linha, e a despesa do banco sem lançamento | o lucro do DRE e a variação do caixa do mês se explicam um pelo outro | a fazer |

## Os documentos de cada marketplace (F7, levantado em 30/12/2026)

| Canal | O que ele emite contra a loja | Onde está | Sozinho? |
|---|---|---|---|
| Mercado Livre | a fatura e a nota das tarifas do mês (PDF e XML) | Faturamento › Faturas e relatórios das suas tarifas | **dá**: a API de faturamento lista os documentos e entrega o arquivo (F7b) |
| Mercado Livre | o CT-e dos envios entre cidades | Vendas › Baixar documentos fiscais › Outros documentos fiscais › CT-e | **deve dar**, pelo download em lote que já usamos pras notas de venda (F7c: falta ver o que o pedido aceita) |
| Shopee | as notas das taxas e do frete | Central do Vendedor › Minha Renda › Meus Documentos Fiscais | **não se sabe**: a API que usamos só entrega as notas do Full, e o site de desenvolvedor da Shopee não abre pro Claude. Por ora, à mão |
| TikTok Shop | a nota mensal das tarifas (Bytedance); o CT-e da logística entre cidades até 03/01/2027 e, dos pedidos de 04/01/2027 em diante, uma nota de serviço por mês com logística e taxas juntas | Central do Vendedor › Financeiro › Faturas | **não**: a API dele só tem o envio da nota de venda. À mão |
| Magalu | as notas de serviço e a nota de débito | portal › Financeiro › Notas fiscais de serviço | **não** pela API; já se reconhecem sozinhas ao subir |

**Afiliados (o que cada programa diz, lido em 30/12/2026; a regra do imposto é com a contabilidade):**

- **Mercado Livre:** ele paga o afiliado e cobra da loja a "Tarifa de venda com afiliados", na fatura. O papel é a nota do próprio Mercado Livre. O sistema já conta na comissão da venda.
- **Shopee:** desde 01/08/2026 o afiliado com CNPJ emite uma nota de serviço por loja que pagou comissão no mês, com a loja como tomadora; chega no e-mail fiscal do cadastro. O afiliado pessoa física não emite nota (a Shopee faz o recibo). O sistema já conta (`order_ams_commission_fee`).
- **TikTok Shop:** o guia dele pro vendedor diz que quem contrata o criador é a loja: o TikTok paga em nome dela e não emite nota nem retém imposto. Criador com CNPJ emite nota contra a loja; pro criador pessoa física, o guia diz que a loja emite o recibo (RPA) e que, fora do Simples, há os 20% do INSS da empresa. O demonstrativo das comissões está em Financeiro › Faturas. O sistema já conta (`affiliate_*_commission_amount`).
- **No Simples** nada disso vira crédito: é custo, e o papel é comprovante. **No Lucro Presumido**, de 01/03/2027 em diante, o crédito da CBS depende de nota com o imposto destacado (P7 de `docs/NORTE-DRE-PRESUMIDO.md`): pago a pessoa física não tem nota.

## O movimento das contas (F2, 27/12/2026)

- **O que aparece:** embaixo do quadro, cada conta com um mês por linha: quanto entrou, quanto saiu e o saldo do fim. Tocar num mês abre os lançamentos do lado, com busca,
  filtro (tipo de lançamento, entrou, saiu) e ordem.
- **A prova:** no banco, o saldo anterior mais os lançamentos dá o saldo de cada dia que o extrato escreve, e o do fim. No Magalu Pay, que não escreve saldo, os totais de cada dia.
  O Mercado Pago escreve o saldo em cada linha: confere uma a uma, e também os totais de entradas e saídas.
  O extrato que não fecha não entra, e a tela diz em que dia parou.
- **O mesmo mês em dois arquivos conta uma vez** (dia, valor e documento). O arquivo que não fecha é dito, menos quando o mês veio inteiro por outro da mesma conta.
- **O buraco aparece:** um mês tem que começar com o saldo em que o anterior terminou, e o dia que nenhum extrato cobre é dito mesmo com o saldo igual dos dois lados.
- **Medido nos arquivos da AMBTotal:** os 12 meses do banco fecham em todos os dias, nos dois desenhos de PDF, e um mês emenda no outro de janeiro a dezembro. Os do Magalu Pay também
  fecham, de abril a dezembro. O Mercado Pago fecha de maio a novembro, linha por linha, e um mês emenda no outro.
- **Nome de cliente só na tela do admin:** o log e o conector não mostram.
- **O do Mercado Pago pela API (F2b):** a conta gera sozinha o relatório de Liberações. O mês fechado vira um CSV guardado, e a prova é a do próprio relatório: saldo do começo + lançamentos = total, e o saldo do começo de cada outro
  relatório que caia no meio. O relatório não diz pra quem foi o Pix: a saída só vira transferência entre contas suas se o depósito, no banco, disser que é da empresa. As outras são contadas e ditas ("suba o PDF do mês"), e não viram gasto.
  O que cada mês respondeu (guardou, confere com o PDF, não entrou e por quê) sai na madrugada e na saúde do sistema, em `extrato do Mercado Pago pela API`. O mês fechado de 2026 em diante sem o relatório inteiro é
  pedido sozinho ao Mercado Pago (`lib/financas-mp-pedir`). O dono, 30/12: "faça, sempre pedir, fechou um mês, já importar o extrato. e pegue todos então de 2026 pra todas empresas e suba no DRE". Desde 31/12, **o mês que veio em PDF
  também**: pro Financeiro o PDF basta (e manda), mas ele não diz a venda, e um mês sem relatório no meio deixava o Flex do ML "estimado" em tudo que vinha antes (AMBTotal 487 vendas, Girassol 476; a GOOD, sem PDF, 0). Chegou o
  relatório, o Flex da empresa é acertado na hora, sem o Bling.
- **O do Banco do Brasil pela API (F2c, 30/12):** API Extratos v2 do Portal Developers BB (só ela, só leitura), com mTLS. Credencial por empresa no Render: `BB_APP_KEY_`, `BB_CLIENT_ID_`, `BB_CLIENT_SECRET_`, `BB_CERT_` e `BB_CERT_SENHA_` +
  GIRASSOL, GOOD ou AMB. O `BB_CERT_` é a chave do e-CNPJ A1 trancada com a senha, mais a cadeia, em base64; a página que prepara isso roda no computador do dono, sem internet. Limites do banco: 31 dias por consulta, até 5 anos pra trás, e cada
  consulta é cobrada. A agência e a conta saem dos PDFs já guardados. O certificado da Girassol vence em 27/01/2027: o novo tem que ir pro BB e pro Render.
- **De uma conta sua pra outra (F4):** a saída do Mercado Pago ou do Magalu Pay é casada com a entrada no banco pelo valor e pelo dia verdadeiro (o banco lança na segunda o Pix do sábado, mas
  escreve o dia na descrição). O que não casa é dito: falta o extrato da outra conta, ou saiu e não caiu em conta nenhuma que tem extrato. O Cofrinho do Mercado Pago continua da empresa.
- **Todas as contas juntas:** o mês com o que entrou e saiu de fora, sem contar duas vezes o dinheiro que passou de uma conta pra outra. O mês em que falta extrato de alguma aparece como parcial.
- **Medido na AMBTotal:** as 64 transferências do ano casam no centavo e no mesmo dia. Sobram três entradas no banco, de abril e dezembro, meses sem extrato do Mercado Pago. De junho a
  novembro, o que mudou nos saldos é exatamente o que veio de fora, mais o Cofrinho e o Pix que o banco lançou no mês seguinte.
- **A guia do Simples (F5a):** pouco depois de cada envio e de cada deploy, as guias guardadas são procuradas no banco: a saída pra Receita com o valor exato, depois do fim do mês das vendas e até o prazo (mais 5 dias, por causa
  do feriado). Achou, entra paga; não achou, entra prevista e se confirma quando o extrato chegar. Duas guias do mesmo mês, cada uma com a sua saída, somam. O que alguém lançou à mão, apagou ou voltou pra previsto não é refeito.
- **O que é cada gasto (F5):** as saídas pra fora são juntadas por quem recebeu. O sistema sugere pelo nome, e só isso: nada vira despesa sem o dono dizer. Dito uma vez, os pagamentos de trás e os que
  vierem entram no DRE sozinhos (no mês do pagamento, ou no anterior, se ele marcar), confirmados e com o dia do banco. O que alguém já lançou à mão com o mesmo valor é esse pagamento e não entra de novo;
  o previsto do mês fica confirmado. O que a pessoa mudar ou apagar no DRE vale mais; mês fechado não é mexido. O banco corta o nome: o cortado vai com quem começa por ele, e se serve pra dois fica sozinho.
- **Ainda não é lucro:** o que entrou e saiu é caixa, com aporte de sócio e compra de estoque no meio. O lucro é o do DRE.

## O que o F1 entrega

- `lib/financas-arquivo.js`, `lib/checkout/rotas-financas.js` (atrás da guarda de `rotas-dre`), a tela `<prefixo>/financas` (link no DRE e nas Notas).
- Origens e tipos são listas do código (`ORIGENS`, `TIPOS`); o que chega todo mês (`TODO_MES`: extrato, relatório, saldo, fatura, guia, apuração
  contábil) entra no quadro e pode "faltar"; boleto, comprovante, nota e documento da empresa são guardados sem cobrança de mês.
- "Falta" vai do 1º mês guardado daquela linha até o último mês que já terminou. O mês de agora nunca falta.
- A guia e a apuração contábil são do mês do NOME (a competência): as datas de dentro são de vencimento. O documento da empresa não tem mês.
- O extrato e a carta de saldo do Mercado Pago vêm cifrados com a senha vazia: desde 27/12 são lidos (`lib/pdf-cifrado`). PDF com senha de verdade não se lê: vale o nome. O de letra própria (o extrato do Magalu Pay) é lido
  desde 26/12/2026, pela tabela que o PDF traz (`lib/financas-arquivo` › `leitorDaLetra`).

## As notas de serviço do Magalu (26/12/2026)

- **Onde estão:** portal do Magalu › Financeiro › Notas fiscais de serviço, uma planilha por serviço e por mês. Baixam com um código no lugar do nome.
- **O dono, ao subir as 5 de novembro:** "pq o sistema não conseguiu entender o mês. E o sistema vai saber que isso é um documento do Magalu? não tá muito solto perdido não?". O
  Financeiro reconhece pelas colunas, tira o mês da data (mesmo com duas ou três linhas) e dá um nome que se lê, com o total: é o valor que o portal mostra ao lado de cada serviço.
  Tipo **Nota de serviço**, com linha própria no quadro do ano. O que já estava guardado sem dono se acerta sozinho (`lib/financas-arquivo` › `reler`).
- **O PDF também (27/12):** "adicionei no financeiro mas deu erro de quem é, data etc, mta dificuldade". Os três papéis que o portal dá em PDF são reconhecidos por dentro
  (`lib/financas-nota-pdf`): a NFS-e nacional, a nota de débito e a NFS-e da prefeitura de São Paulo, que é só uma imagem (`lib/nfse-sp-imagem` lê comparando letra por letra). Nos 24
  arquivos de agosto e setembro da Girassol, cada um dos 12 PDFs deu o mês e o valor da planilha dele, no centavo.
- **A mesma nota não entra duas vezes:** o portal gera o arquivo de novo a cada clique, com outros bytes. O que se compara é a nota (o número dela, ou as linhas da planilha). A repetida que já
  estava guardada sai da lista sozinha, e continua em "arquivos tirados".
- **Não se lança no DRE:** a comissão, a tarifa e a coparticipação dessas notas já entram pelas vendas. As duas de entrega somam o frete que o COMPRADOR pagou e ficou com o Magalu:
  não é custo da loja. Lançar à mão contaria duas vezes.
- **O papel escaneado (29/12):** o dono, "Passar a subir tudo na verdade". O PDF sem texto dentro vai pelo caminho da foto: o navegador transforma a página em imagem (PDF.js) e lê (Tesseract). Até 12 páginas;
  se alguma não se lê, o extrato entra sem o mês, e a tela pede. Serve pra dizer de quem é, o que é e o mês: o extrato escaneado NÃO é somado (letra lida errada viraria dinheiro errado), e a tela diz.
- **O comprovante (29/12):** o dono, "tem arquivos q sao fotos, comprovantes às vezes". O print do Pix, da transferência ou do pagamento se reconhece pelo título do papel e vai pro mês em que se pagou (se o nome
  do arquivo diz outro mês, vale o nome). O agendado não conta como pago. No Pix a tela não pergunta de quem é. O comprovante fica guardado: quem lança a despesa no DRE continua sendo o extrato.
- **Automático:** a API do Magalu não documenta consulta de nota de serviço. O caminho é a Toolbox, na página do portal: falta ver como a página pede o arquivo.

## O arquivo na empresa errada (27/12/2026)
O dono: "se acontecer de subir um arquivo da girassol na amb, o sistema deixa eu apagar? ou até entende se ler algo no título no arquivo?"

- **O sistema percebe** pelo CNPJ de dentro, pelo nome da empresa no começo do texto, pelo nome do arquivo e, no Magalu, pelos números dos pedidos (quem prova é a
  API da loja; pedido que está aqui só por relatório não prova nada: pode ter sido este mesmo, subido na loja errada). Se a própria empresa aparece no arquivo, é dela: o extrato que cita a outra num Pix não vira da outra. Duas das outras: não se diz nada.
- **O suspeito entra à parte**: não pinta o mês do quadro nem vira venda até a pessoa tocar em "Mandar pra …" ou "É daqui mesmo". O que já estava guardado também é olhado,
  uma vez, pouco depois do deploy, e a venda do Magalu que tinha entrado na loja errada sai dela na hora.
- **O que ele não percebeu** vai pelo ✏️ ("Mandar pra …"). O ✕ continua só escondendo: nada se apaga.
- **Quem leva é a tela**, com o login que a pessoa tem na outra empresa: a rota de uma nunca grava na outra. Some daqui só depois que o servidor vê o arquivo guardado lá.
- **Os pedidos do Magalu vão junto.** Antes, o relatório que entrava na errada deixava os pedidos lá, e a certa recusava o próprio relatório.

## O relatório de vendas do Magalu vira número (25/12/2026)

O dono: "tem q armazenar, e sempre ser consultado por qqer conversa qdo precisar, motor do dashboard, etc, agentes vendedores". Primeira parte do F2:

- **O que subir:** o zip do portal (Gestão de pedidos → Relatório vendas), um por mês, inteiro. Dentro vêm o CSV dos pedidos (os valores) e o dos pacotes (é ele que
  diz o que foi cancelado). O mês é o da compra.
- **O que acontece:** o arquivo fica guardado e os valores de cada pedido entram no cofre (`lib/magalu-financeiro-cofre`), pela peça `lib/magalu-relatorio-portal`, no
  envio ou ao abrir a tela. O que já estava guardado antes desta peça também é lido. Mandar de novo não duplica, e a mensagem do envio fala do
  arquivo que a pessoa subiu, pelo nome: repetido, ou guardado com quantas vendas entraram e quantas mudaram.
- **A prova:** itens − serviços − tarifa − descontos = líquido do relatório, pedido a pedido. O que não fecha fica de fora e a tela diz quantos.
  Duas diferenças têm explicação e entram, desde que OUTRA coluna prove (`explicar`): a promoção que já saiu do preço e aparece de novo nos descontos (`promocao`), e o
  desconto pago pela loja que não está em coluna nenhuma.
- **O desconto da vitrine** entra separado: o que a LOJA paga e o que o MAGALU paga (`desconto_loja`, `desconto_magalu`). Nenhuma margem usa isso ainda: falta o extrato do
  Magalu Pay dizer se a parte do Magalu volta pra loja.
- **Qualquer conversa lê:** `vendas_magalu`, no conector de leitura (`docs/CONECTOR-LEITURA.md`), com o que não fechou e os valores de cada um. Quando a leitura melhora
  (`VERSAO`), o que já está guardado é lido de novo sozinho depois do deploy.
- **O relatório não diz de que loja é.** Se algum pedido já está no cofre de outra empresa, o arquivo é recusado inteiro e a tela diz de quem é.

## O que já se sabe (medido em 25/12/2026 com os arquivos da AMBTotal, sem os valores)

- **A venda antiga do TikTok sem pagamento (30/12):** com mais de 45 dias e fora de todo extrato, o sistema pergunta ao TikTok o que houve: perdida, entregue, cancelada antes ou depois de sair (`lib/tiktok-sem-pagamento`). A compensação do
  pacote perdido vem no extrato como AJUSTE (`LOGISTICS_REIMBURSEMENT`), sem `order_id`: o pedido vai em `adjustment_order_id`. O dono, de uma amostra de R$ 997,90 que se perdeu: "deveria ter um reembolso ou algo do tipo".
- **BYTEDANCE e PIPO BRASIL são o TikTok**: o repasse dele cai direto no banco, em Pix quase diário. Na AMBTotal vem como BYTEDANCE; na Girassol, como PIPO BRASIL (medido em 29/12/2026:
  setembro e novembro inteiros, cada pagamento no valor exato e no mesmo dia).
- **O Mercado Pago paga por saque** (Pix da própria empresa pro banco). De maio a dezembro, todo saque do extrato do Mercado Pago foi achado no
  banco, um a um, no centavo. Um saque devolvido no mesmo dia aparece como "Devolução de Pix enviado".
- **O Magalu paga no Magalu Pay** (o crédito vem como "HUB PAGAMENTOS"), e de lá sai por Pix pro banco. A conta do Magalu Pay está no nome ANTIGO
  da empresa (ela foi MEI até o começo de 2026), então no banco o remetente aparece com outro nome: o que identifica é o CNPJ.
- **O saldo "comprometido" do Mercado Pago é o Cofrinho** (reserva): "Dinheiro reservado" e "Dinheiro retirado" no extrato.
- **A Shopee paga na carteira dela, e só o saque chega no banco** (o dono, 28/12: "Pix shopee no BB … mesma coisa girassol"). No extrato ela é "MAREE INSTI…" ou "SHPP BRASIL", a instituição de pagamento dela
  (CNPJ 38.372.267, na lista do Banco Central). O Financeiro mostra o saldo parado, cada saque e se ele caiu; o saldo só aparece quando fecha com o lançamento de antes.
- A guia do **MEI** (PGMEI) tem outro desenho: o leitor da DAS (`lib/dre-das.js`) a recusa em vez de ler errado.
- O extrato do Banco do Brasil tem dois desenhos de PDF (o "Extrato de Conta Corrente" com `(+)`/`(-)` e o "Consultas - Extrato" com `C`/`D`), e
  um deles já chegou como IMAGEM (impresso do navegador): esse não se lê sem OCR, só se guarda.

## O que falta o dono decidir ou mandar

- **Como o Claude guarda um arquivo direto da conversa (F3b).** Dois caminhos, os dois mudam uma regra dele:
  1. uma ÚNICA operação de escrita no conector, "guardar arquivo no Financeiro": só acrescenta (nunca muda nem apaga), não repete conteúdo, e fica
     no registro quem mandou. Serve pra arquivo pequeno; o extrato grande não passa bem por ali;
  2. uma caixa de entrada num repositório PRIVADO do GitHub (como o do backup): o Claude põe o arquivo lá, o servidor busca, guarda e apaga da
     caixa. Aguenta arquivo grande; o dado financeiro passa por um repositório privado, sem cifra, até o servidor buscar.
  Até ele decidir, o caminho é o zip organizado que ele arrasta na tela.
- **As planilhas de vendas dos marketplaces como BANCO** (o dono, 25/12: "se o agente vendedor precisar pegar algum dado de vendas anteriores de um SKU …
  já ter esse banco nosso com as planilhas das vendas do ano"): o arquivo (F1) guarda a planilha; o DADO de dentro já tem casa em
  `lib/magalu-financeiro-cofre` (Magalu, pedido a pedido), `lib/checkout/ml-billing-arquivo` (a fatura do ML) e no histórico de vendas do Supabase.
  O F7 liga os dois: a planilha subida no Financeiro alimenta o cofre do canal dela, em vez de cada conversa pedir o arquivo de novo.

- **Um extrato do Banco Bling, em PDF**, quando a conta abrir (28/12, o dono: "estamos em fase de contratar o Banco BLING pra Girassol"). O banco já está na lista; pra virar movimento, o leitor precisa ver um de verdade.
- ~~O extrato do BTG.~~ Lido desde 28/12 (`lib/financas-btg`): é a conta investimento, impressa do site. O rendimento em reais só existe no quadro da aba Evolução Patrimonial (o que aparece com o mouse
  em cima do mês): sem ele na impressão, a tela pede. Desde 29/12 o rendimento, o imposto e o cashback vão pro DRE (F5b).
- ~~Em que conta cai o dinheiro da Shopee.~~ Respondido em 28/12: no Banco do Brasil, nas duas empresas.
- ~~Se as outras conversas podem ver o NOME dos arquivos pelo conector (F3).~~ Decidido em 26/12 (o dono: "Tem q dar um jeito pra vc entrar com o conector e ver tudo leitura 100%"): o nome e a observação saem, com CPF, e-mail e telefone cobertos.
- Os meses que o quadro mostrar em vermelho depois do primeiro envio.
