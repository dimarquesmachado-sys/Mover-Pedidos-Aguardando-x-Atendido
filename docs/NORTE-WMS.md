# NORTE DO WMS DO GALPÃO — dezembro/2026

> O dono, 04/12: *"o mundo ideal era ter uma inteligência por trás do estoque … O q vc acha, colocar um norte, fazer passo
> por passo?"*. Este arquivo é esse norte: o que vem, em que ordem, o que ele já decidiu e o desenho de cada passo. Quem
> retomar o trabalho do WMS lê AQUI primeiro; o estado de cada passo é mantido aqui, PR a PR.
>
> O que já existe (01–05/12): endereços e etiquetas (`lib/galpao-enderecos`), a planta (`lib/galpao-planta`), a contagem
> por posição com histórico e desfazer (`lib/galpao-estoque`), o 📍 Mapeamento de Estoque (`lib/checkout/rotas-galpao-local`),
> a aprovação no Bling (`lib/checkout/rotas-galpao-aprovar`), a área de defeito (prédio ou posição) e a vizinha no galpão
> (Girassol ↔ GOOD, `lib/checkout/galpao-vizinha`).
>
> **A inteligência** (o onde guardar do passo 6 e a reposição, juntar e contagem cíclica do 8b) tem o norte dela, em detalhe:
> `docs/NORTE-ESTOQUE-INTELIGENTE.md` — o porquê, a regra de cada decisão, o critério de aceite e o que o dono decide.

Legenda: ⬜ a fazer · 🔄 em curso · ✅ feito (PR)

## Os passos, na ordem

| # | Passo | Estado |
|---|---|---|
| 1+2 | **Separar pela posição**: a lista de separação diz de onde tirar cada peça; quem separa bipa a posição e depois o produto; a peça sai da posição | ✅ (a) as peças #1137 · ✅ (b1) as rotas #1140 · ✅ (b2) as telas #1141 |
| 3 | **Caixa master × unidade solta**: (a) agora — marcar, na contagem, "📦 caixa master fechada"; (b) depois — a separação sabe disso (ver abaixo) | ✅ (a) #1138 (a separação tira a marca: a caixa foi aberta) · ✅ (b1) a lista tira da unidade solta antes da master #1142 · ✅ (b2) quantas peças em cada caixa, na contagem #1143 · ✅ (b2') a pergunta Sim/Não obrigatória na contagem #1144 · ✅ (b2'') a lista do que foi contado sem a resposta #1146 · ✅ (b3, 1ª parte) a lista manda a caixa fechada inteira #1147 · ✅ (b3, 2ª parte) a caixa aberta é fechada na hora: quantas tinha (só ela ou todas da posição) e as que sobram pra posição das soltas · ✅ (v123) a caixa aberta é de uma lista só: outra lista não tira o mesmo produto da posição até ela fechar |
| 4 | **Tudo que entra, entra numa posição**: compra, devolução, peça recuperada — sem isso o mapa fica atrás do físico | ✅ (a) o 🚚 A guardar: as notas de entrada do Bling e onde cada produto já está (v118) · ✅ (b) o 📥 Guardar: a etiqueta da posição e quantas peças do produto da nota foram pra lá — a posição soma, a nota conta ("guardado 1.500 de 3.072"); a nota que não vem pro galpão sai da lista (v119) · ✅ (v122) o guardado que ficou sem resposta não vira outro: fechar, abrir de novo ou recarregar volta nele, com o mesmo envio · ✅ (13/12) a devolução que voltou com defeito vai pra área de defeito: no produto de devolução (o CFOP dele), bipar uma posição da área de defeito pergunta se a peça voltou com defeito e, com o Sim, guarda ali — fora das vendas (antes a área de defeito recusava toda nota e a peça só tinha a posição boa pra entrar) · ⬜ a triagem do Devoluções dizer sozinha, por peça, o que é bom e o que é defeito (hoje quem guarda diz) |
| 5 | **Medidas** das posições (estante, porta-palete — o dono vai medir) e das caixas dos produtos (o cadastro do Bling) | ✅ (5a, v138) a medida da 📦 caixa master, na contagem: com o Sim, obrigatória, uma vez por produto (depois vem preenchida: a pessoa confere, ou muda se a caixa é de outro tamanho); cada posição guarda a caixa dela · 🔄 as das posições: ✅ (5b, 15/12) a tela 📏 Medidas do galpão — a equipe toca no prédio do mapa e preenche em cm (vão, coluna, a altura de cada longarina e a dela, a folga até o ferro; a estante, a profundidade), a altura livre de cada nível sai na hora (lib/galpao-medidas); cada medida com a seta dela e só o valor com o cm no botão, na cor da seta (laranja do chão ao topo da longarina, roxa a altura dela, verde do topo da última até o teto, branca o vão e a coluna — com a legenda embaixo do desenho) — o vão e a coluna perto do chão, a seta do chão até o topo de cada longarina, a setinha da altura dentro de cada longarina, a da folga do topo da última longarina até o ferro — e o ◂ voltar pra fechar o campo; na barra do notebook, o 📏; no celular, o teclado não cobre o OK nem o pular (15/12); o vão e a coluna das ruas A e B e a altura de cada longarina da rua A já vêm da medição de 15/12 (2ª mensagem do funcionário), as alturas do chão até a longarina e a folga a equipe mede na tela (o dono: "As medidas da longarina nao estao corretas") · ✅ (5c, 15/12) a carga de cada posição do porta-palete na tela 📏 Medidas (o dono: palete PBR de madeira, base 14,4 cm; as caixas passando até 5 cm no fundo; 7,5 cm de folga de cada lado — "o mínimo de padrão que pede"; 10 cm em cima pra empilhadeira): o palete com as caixas pode ter até (vão − 7,5 × (paletes + 1)) ÷ paletes de largura e 125 de fundo, e a carga de cada nível é o livre − 14,4 − 10; o vão que não cabe o palete de 1 m, avisa · ⬜ o volume de cada posição no mapa e no "onde guardar" — com o retrato de hoje (as caixas que já couberam em cada posição valem mais que a conta), a montagem do palete por SKU (caixas por camada × camadas) e o peso |
| 6 | **Onde guardar** (putaway): sugerir a posição pela medida e pelo giro; os mais vendidos perto da separação (as vendas por SKU do dashboard) | 🔄 ✅ (6a, 15/12) **como montar o palete**: no 🚚 A guardar, cada produto com a caixa master medida mostra quantas caixas a nota traz, quantas vão em cada camada (em pé; e deitada, quando cabe mais) e o desenho da camada vista de cima (`lib/galpao-palete`) · ⬜ o resto: o retrato de hoje (o que já coube em cada posição), a sugestão da posição, o peso |
| 7 | **Carrinho de picking com caixas endereçadas**: cada caixa do carrinho com uma etiqueta (um código); a lista atribui cada pedido e os produtos dele a uma caixa (ver abaixo) | ✅ (7a, v127) o cadastro dos carrinhos (1 a 9, cada um com o número de caixas dele, de 1 a 60 — só o admin) e a etiqueta de cada caixa (CAR-1-07 = carrinho 1, caixa 07), impressa na aba 🛒 Carrinhos dos 🏷️ Endereços, na 10×5, 10×15 ou 4×2,5 · ✅ (7b, v128) a lista com o carrinho (opcional, ao criar): um pedido por caixa até encher — os que voltam (o que faltou de uma encerrada, a diferença de quem mudou) primeiro, depois a fila; o resto fica pra próxima; o carrinho numa lista aberta (desta empresa ou da vizinha do galpão) não entra em outra, e a lista que fecha o solta; com carrinho a lista não se divide; a tela diz a caixa de cada pedido · ✅ (7c, v129) a separação com o carrinho: depois do produto, a tela diz pra qual caixa vai cada peça na mão e o estoquista bipa a caixa — vai o que o pedido ainda leva (até o que está na mão); a caixa errada é recusada; até pôr tudo, a posição e o produto esperam; a lista só fecha com tudo nas caixas · ✅ (7d, v131) o checkout mostra a caixa do pedido: ao abrir o pedido, "🛒 caixa 03 · carrinho 1" no alto (a lista que ainda separa, com ⏳; o pedido em duas caixas, as duas) · ✅ (v132) a chave nas ⚙️ Configurações do WMS (só admin, por empresa): desligado, a lista sai sem carrinho · ✅ (v134) o cadastro das ondas: a medida de cada lugar, as ruas em que o carrinho entra e o de volumosos (a onda que usa vem depois) · ✅ (v135) a lista com o carrinho põe cada pedido num lugar em que cabe, pela medida (o que não coube fica pra próxima; o sem medida, marcado) · ✅ (v136) as ruas do carrinho: a lista só manda pegar nelas, e o pedido com produto só fora delas fica pra próxima; ✅ (v137) a onda: uma lista por carrinho livre, sem escolher, com os pedidos das mesmas ruas juntos, o volumoso no carrinho de volumosos e o que não cabe em nenhum fora do carrinho |
| 8 | **Tarefas pendentes do estoquista**, no checkout: recontar, mover…; aparecem quando a tela fica sem pedidos ou no fim do dia, e cada uma cobra um "feito" (ver abaixo) | 🔄 ✅ (8a, v152) a fila única no checkout: o 📋 com o sinal das novas, 🔴 🟡 🟢, as do admin e as do sistema (recontar, caixa master sem resposta, sem medida), pegar/soltar/feito (o bipe da posição) · ⬜ (8b) a inteligência: contagem cíclica, reposição, juntar posições |
| 9 | **Dividir a lista entre os estoquistas** (em 1, 2 ou 3): os mesmos pedidos, cada um com as posições da sua parte do galpão (ver abaixo) | ✅ a lista em partes (o trecho de cada uma, quem pegou, a tela só com a sua) |
| 10 | **📊 Relatórios** (13/12): uma tela só pros números do galpão — o estoque do que for marcado (prédios soltos, uma rua, duas, o galpão todo), o que mais sai, o caminho do estoquista, o parado e o espaço livre (ver abaixo) | 🔄 ✅ (10a, 13/12) a tela 📊 Relatórios (só admin) com o estoque do que for marcado · ✅ (10b, 13/12) 🔥 o que mais sai: o mapa de calor, a curva ABC, de onde sai, quem sai do fundo da rua · ✅ (10c, 13/12) 🚶 o caminho do estoquista: as viagens, o mapa das passagens de uma rua pra outra, os caminhos mais feitos, por pessoa · ✅ (13/12) 🗺️ o mapa do 🔥 e do 📦 desenhado na planta do galpão (o mapinha) · ✅ (13/12) 🚶 o caminho desenhado na planta (as setas de uma rua pra outra) · ✅ (10d, 13/12) 🧊 o parado e o espaço: o sem saída há N dias (com o custo parado), o espalhado, a cobertura e as posições livres · ✅ (13/12) escolher a empresa (as duas, uma ou a outra) nos quatro |

**O que o dono já quer desses passos de depois** (pra não perder o caminho; o 3b começou depois do 1+2):
- **Carrinho de picking** (passo 7, 06/12): "Mais pra frente eu vou querer endereçar os pacotes da separação. Vou arrumar um
  carrinho de picking, colocar caixas, etiqueto cada caixa com um código, e vc poderá atribuir cada pedido e seus produtos a
  uma caixa". Hoje a lista soma por produto (uma "onda", na ordem de andar) e quem junta cada pedido é a conferência do
  checkout; com o carrinho, a peça já vai pra caixa do pedido dela — um pedido com peça na A1 e no prédio D5 termina na
  mesma caixa. As escolhas (08/12): cada carrinho cadastrado com o número de caixas dele; o estoquista bipa a caixa depois do
  produto (caixa errada é recusada); a lista não passa do carrinho (um pedido por caixa); as etiquetas o sistema imprime, na
  Zebra. O código da caixa começa com CAR- (como o LOC- da posição): o leitor nunca confunde com EAN, SKU ou posição.
  - (11/12, Codex — revisão de 11/12, item 3) **o bipe da caixa vai até o que a tela mostrou**: a tela de Ana dizia "1 peça" pra
    caixa 01; antes do bipe dela, outra pessoa tirou mais uma da mesma linha noutra tela, e o servidor punha 2. Agora o bipe leva o
    que a tela mostrava pra cada caixa (`mostrou`): vai só isso, e o resto fica esperando caixa; a tela que mostrava mais (ou nada)
    pra caixa bipada: nada é posto, a lista de agora aparece e ela confere. (galpao-separacao › colocar; separar.html › caixaBipada.)
- **Dividir a lista** (passo 9, 06/12): "E quando tiver 2 estoquistas bipando, dá pra criar lista de separação por estoquista?
  O sistema vê metade pra um, tipo rua A pro Adriano, e metade pra outro pegar na rua B e rua C?"; e, depois: "Dividir a lista
  em 1, 2 ou 3 acho legal. Pq lá são 3 estoquistas. Daria pra cada um no começo do dia ir pegando um pouco. Mas isso mais pra
  frente". ✅ (06/12, o dono escolheu este passo): ao criar, "Dividir entre 1, 2 ou 3 estoquistas". É uma lista só (o pedido
  continua numa lista só), em partes: cada parte é um trecho do galpão na ordem de andar — as posições por igual, com o corte
  puxado pra troca de rua quando ela está perto (rua A pra um, B e C pro outro). Ao abrir, cada um pega a sua parte (fica dito
  quem; não tranca) e a tela mostra só ela: a lista, as próximas, a caixa aberta dela; a etiqueta de outra parte diz de quem é.
  O que ficou fora do WMS vai com a parte 1. O "não tem aqui" fica com a parte de quem estava procurando (a outra posição e o
  que ficou sem posição), mesmo no trecho de outra — a outra parte pode já ter acabado e ido embora; a posição que outra parte
  ainda vai pegar soma ali. A parte que acaba avisa ("✅ Sua parte terminou", com o fora do WMS dela); a lista conclui quando
  todas acabam. "Ver a lista inteira" mostra tudo, como a não dividida. A conferência do checkout junta cada pedido no fim, como já é.
- **Tarefas pendentes do estoquista** (passo 8, 05/12): "é bom termos um botão de tarefas pendentes no checkout pro
  estoquista, e q sempre q fique sem pedidos na tela ou no fim do dia, algum racional pra pensarmos, aparecer pro estoquista
  se mexer e agilizar aquela tarefa, acabando com ociosidade dele. Seja pra recontar, seja pra movimentar algo, onde fique
  dando avisos e tarefas pra ele fazer e não esquecer, cobrando com um confirmado assim q ele procede". O que já gera
  tarefa hoje, sem esse lugar: a posição do "não tem aqui" (recontar) e a 📦 caixa master pendente.
- **As tarefas — o desenho e o que vem** (passo 8, 11/12): o dono aprovou a fila única com 🔴 🟡 🟢 ("As do sistema sempre verde
  e amarelo"; "sistema sozinho … qualquer hora do dia e ir entrando na fila única. E qual estoquista então tb"). O 8b é a
  inteligência — "se ver q tem produtos em posições diversas, entender se dá pra juntar tudo. Ou se precisa pegar reposição da
  caixa master e levar pra posições mais embaixo … Pra ser inteligente e o menos redundante possível": a contagem cíclica (a
  posição sem contagem há X dias; a curva A mais vezes), a reposição (as posições de baixo que não cobrem os pedidos do dia, com
  caixa em cima) e juntar posições (de verdade com as medidas das posições); uma tarefa nunca repete outra da mesma posição.
  - (11/12, Codex — revisão de 11/12, item 7) **a tarefa criada não sai duas vezes**: a 🔴 pra Ana gravou, a resposta se perdeu e o
    Criar de novo fazia outra (a mesma transferência ou recontagem feita duas vezes). Agora o formulário leva o recibo da ação
    (`envio`): o Criar de novo depois da resposta perdida devolve a que já existe ("já tinha sido criada"); abrir o formulário de
    novo é outra ação — a segunda tarefa com o mesmo texto continua possível. (galpao-tarefas › criarTarefa; painel-tarefas.js.)
- **Toda caixa master com código** — ✅ (v153) o 🏷️ Etiquetar, a etiqueta com o conteúdo e a tarefa; ✅ (v154) o Sim já com código.
  (11/12, o dono: "Não seria melhor já começar a etiquetar todas cxa master? Sempre q tiver cxa
  master etiquetar. De tamanho igual ou não. E as q tão contadas já … entra pra fila de tarefas do estoquista pra depois q eles
  acabarem o inventário"): o Sim da contagem cadastra com código (acaba a regra da "caixa padrão"); as já contadas sem código
  viram 🟢 "Etiquetar as caixas master de X" (o "🏷️ Etiquetar as caixas daqui", sem caixa nova); a etiqueta passa a levar o
  SKU, as peças e a posição (pra colar em lote, por prédio, sem trocar caixa). O estoquista ESCOLHE imprimir as da posição ou
  as do prédio todo (o dono: "o prédio todo vai exigir descer todos paletes na empilhadeira. então deixa o funcinário escolher");
  e onde ele mexer o sistema avisa (o dono: "se o WMS identificar que o estoquista vai adicionar algum iten numa posição, ele
  precisa saber se tem ou não caixa master ali, se levou ou não etiqueta … e daí, já aparecer na tela pro estoquista poder
  imprimir"): ao contar/guardar numa posição com caixa master sem etiqueta, a tela oferece imprimir na hora (no notebook).
- **🏷️ As peças sem etiqueta EAN** (11/12, v155). O dono: "Percebi q os estoquistas tão passando produto sem etiqueta pra não atrasar
  a contagem. Tem como então criar um botão check dizendo se o produto tem ou não etiqueta EAN? Se não tiver, fica pra depois nas
  tarefas pendentes … A gente pega essa informação a partir de agora". E escolheu: o check **só quando falta** (não atrasa — quem
  não marca, as peças têm etiqueta) e a tarefa sai no **✅ Etiquetei** ou quando a posição é contada de novo sem marcar. Na ✏️
  Contagem Total e no card de lançar do 📍 Mapeamento, o check "🏷️ Sem etiqueta EAN" (fora a área de defeito) vai com a contagem
  (`sem_ean`: true marca — com quando e quem —, false tira). Quem não pergunta (a separação, a entrada, as caixas com código) deixa a
  marca de antes; o "0" leva junto; o ➡️ Mover leva a marca pro destino; o ↩️ Desfazer volta como estava. O produto marcado ganha
  no card a linha "🏷️ Sem etiqueta EAN desde …" com o ✅ Etiquetei (tira a marca sem recontar; a da vizinha, na dona); e a tarefa
  🟢 "Etiquetar o EAN em X (N produtos)" — uma por posição, desde a marca mais velha. (sem-etiqueta-ean-galpao.js; galpao-estoque ›
  definir, levar, semEtiquetaEan, etiquetouEan; rota /localizacao-ean-ok; rotas-galpao-tarefas › `ea`.)
- **Entrada pela NF de compra** (passos 4–6, 05/12): "pegar uma nota fiscal de compra entrada no bling e já conseguir
  identificar os skus, os tamanhos cadastrados no bling de cada sku, e já propor onde guardar cada coisa" — depende das
  medidas das posições (ele mede os porta-paletes e as estantes) e das do produto no Bling. A compra chega e é guardada no
  palete de 1 × 1,2 m, na empilhadeira (11/12); a medição de cada posição (porta-paletes, estantes) o estoquista ainda vai fazer.
- **Peso** (passos 5 e 6, 08/12): "peso tem q ser considerado no futuro no nosso WMS tambem" — dito ao estudar um galpão
  de 10 m de altura livre (porta-palete de 6 níveis, piso de 4 t/m²). Entra junto com as medidas: o peso de cada produto (o
  cadastro do Bling), quanto cada nível do porta-palete e cada bandeja da estante aguentam, e o piso; o "onde guardar" não
  propõe posição que passe do peso e põe o pesado embaixo.
  E o LIMITE DA FILEIRA (08/12): "limitar uma fileira do porta paletes ate um maximo de x quilos, toneladas, caso a gte mude um
  dia de galpao" — cada fileira de porta-palete com o peso máximo dela (o que o piso e a estrutura aguentam); o WMS soma o que
  está guardado na fileira e não deixa guardar além (o "onde guardar" nem propõe, e o 📥 Guardar avisa).
  (12/12) O dono detalhou os limites, ainda a confirmar com as medidas e a placa do fabricante: no chão (nível 01 do porta-palete)
  "não tem problema se bater 1000kg … só tem produto no palete, já q não apoia na estrutura"; nos aéreos "não deixa passar de
  800kg"; estante "máximo 40kg por bandeja"; três limites ao mesmo tempo — "Por apartamento: peso máximo de cada palete. Por nível:
  peso máximo suportado pelo par de longarinas … Por módulo: peso máximo suportado pela estrutura entre as duas laterais azuis.
  Esses limites são independentes e precisam ser respeitados simultaneamente" — e a ideia (de uma tabela que ele trouxe) de 400 kg
  por apartamento no último nível e 700 kg nos de baixo, 2.500 kg por lado e 5.000 kg por módulo, ou um teto de 3.000 kg por
  módulo; e no mapa a barra de ocupação por peso em cada apartamento (até 70% 🟢, até 85% 🟡, até 95% 🟠, até 100% 🔴, acima ⛔
  bloquear entrada), o peso acumulado por nível e por módulo. A ordem que ele escolheu: "Hj ja da pra saber os pesos e termos uma
  noção de cada predio? Depois a gente define os limites?" (o cadastro das medidas: por prédio e nível, a posição diferente se
  corrige sozinha).
  ✅ (1ª parte) **o peso de cada produto contado** (lib/galpao-pesos): o detalhe do produto no Bling (`pesoBruto`, `pesoLiquido`, em
  kg), de madrugada (a etapa "pesos dos produtos do galpão", antes das fotos), só os contados com peça, cada um lido UMA vez e depois
  só o que o Bling dá como alterado (o dono: "vai pegar mta cota. A gte nao tinha feito um negócio de pegar ean de produto sku q
  tivesse tido só alteração? Nao da pra fazer igual?" — a lista dos alterados desde a véspera, como as fotos do catálogo; o
  alterado ganha uma marca no peso guardado, pelo SKU ou pelo id do Bling, esteja contado ou não, e a leitura a tira — a marca guarda
  o andamento de uma noite pra outra), os nunca lidos primeiro, no máximo 1.500 por noite; sem peso no Bling fica "sem peso" (nunca 0 kg); o Bling que pára no meio deixa o lido gravado e a etapa diz. E (o
  dono, 12/12: "As duas") a planilha de produtos do Bling, subida no WMS, pra o peso na hora — ✅ (12/12) na ⚙️ Configurações › ⚖️ Pesos dos produtos: o admin escolhe os .xls da exportação de produtos do Bling (XLS, campos Padrão — os 9 de uma vez), cada um lido no servidor sem biblioteca (lib/planilha-xls) e gravado na hora, de todos os produtos (o ainda não contado também). A hora da planilha é a da exportação (o nome do arquivo): o peso lido do Bling depois dela fica, e a noite volta pra véspera dela (o que mudou depois aparece na lista dos alterados). O .csv da exportação também entra (12/12, o dono: "Pq nao ta deixando eu subir os csv?" — o Bling limita a exportação em .xls): lib/planilha-csv; e grande ("deixa eu subir arquivo grande se precisar"): o .csv até 50 MB (o cadastro inteiro num arquivo só), lido pelos bytes, só as colunas do peso viram texto; o .xls fica nos 16 MB. E a tabela inteira fica guardada (12/12, o dono: "Nao limite a tabela" — lib/galpao-catalogo): todas as colunas menos os 4 textos longos, por ID, pra medidas, EAN, custo e fornecedor virarem uso no WMS sem gastar cota do Bling. ✅ (12/12) o 📦 volume ocupado (as medidas) e o 💰 valor parado (o custo — só pro admin) no 🗺️ Mapa: por posição (o título), no prédio e no 📊 de cada empresa. (12/12, o dono: "Mapa de volume é o q tiver na posicao, seja caixa master ou produto unitario") o volume de cada posição é o do que está nela: a 📦 caixa master pela 📏 dela (as com código, cada uma pela dela), o solto pela peça da tabela. ✅ (12/12) o EAN e o código da tabela como atalho do bipe (lib/checkout/rotas-catalogo): o detalhe direto, sem varrer o Bling, e sempre conferido no Bling de agora (o dono: "E se eu atualizar algum EAN no bling?" — o Bling manda). A planilha de outra empresa é recusada antes de gravar (o dono, 12/12, depois de subir a da Girassol na tela da GOOD: "é bom o sistema recusar e falar se ver algum problema no futuro, outras empresas cnpj"): o SKU contado aqui com outro ID no Bling recusa; a grande (50+ produtos) sem nenhum dos contados pergunta ("Subir mesmo assim"); e a linha da subida diz quantos contados ela tem, quantos não estão nela e quantos têm outro ID. O admin vê o andamento em `<prefixo>/galpao-pesos` (e `?agora=1` roda na hora — fora do horário do
  galpão). ✅ (2ª parte, 12/12) o peso de cada apartamento, nível e prédio no 🗺️ Mapa (o que já se sabe, e quantos produtos estão sem peso): no prédio de frente, cada posição com o ⚖️ embaixo do chip, cada nível no botão dele, o prédio no resumo e no botão da lista; a rua em cada prédio; o título do prédio no mapa — somando as duas empresas do galpão; o peso de uma peça é o bruto (com a embalagem), senão o líquido; com algum produto sem peso, "340 kg + ?" (no resumo: "+ 2 produtos sem peso"); os pesos que não leram não mostram nada (nunca "0 kg") (lib/galpao-pesos › lerArquivo, kgDaPeca; rotas-galpao-local › /localizacao-tudo; inventario-galpao; ocupacao-mapa-galpao);
  ⬜ (3ª parte) os limites, quando o dono fechar os números.
- **Quanto cada prédio está cheio, no 🗺️ Mapa** (passos 5 e 6, 11/12). O dono: "pra depois o funcionário saber onde tem espaço ou
  posições livres"; "É mais difícil ter posições livres… usar cores pra dar a entender se está mais vazio o prédio, se na metade, ou
  se cheio… como se fosse um copo de água pela metade"; "funcionário não marca se tá cheio ou não. Isso quem fará é o WMS"; e, vendo
  as duas no celular: "dá para usar as duas versões e deixar lá para escolher… aquela parte de defeito a gente muda, faz uma outra
  cor, de repente branco". ✅ O WMS calcula sozinho: a ocupação = as posições do prédio (as da planta) com estoque contado ÷ as
  posições dele. Dois jeitos, num botão em cima do mapa (lembrado no aparelho): **🥛 Copo d'água** (o padrão — o verde sobe do pé
  do prédio até a ocupação) e **🎨 Cores** (verde bastante espaço · amarelo metade · laranja quase cheio · vermelho cheio; a área
  de defeito branca; o prédio tocado / onde está o produto com o contorno azul). Parar em cima do prédio diz quantas posições têm
  estoque. O ☰ Mapa (em lista) e os prédios acrescentados também. ⬜ Depois, com as medidas das posições (passo 5): por VOLUME
  (quanto da posição as caixas ocupam), e o "onde guardar" (passo 6) usa a mesma conta. (ocupacao-mapa-galpao.js.)
- **Ondas com os carrinhos, pelas medidas e pelas ruas** (passos 5 e 7, 09/12). O dono: "o ideal é depois eu criar o carrinho,
  pegar as medidas de cada posição, cada caixa e informar isso dentro do sistema … Senão pode me orientar para eu colocar um
  produto muito grande num local que não vai caber"; "Tem q considerar medidas pro carrinho sim, senão não cabe, e definir o
  melhor lugar pros pedidos produtos, baseado nisso"; num dia de 100 pedidos, "tem q ser inteligente, tentar acertar pedidos
  d uma mesma rua num único carrinho … pra fazer o funcionário andar o menos possível" e "já definir quais carrinhos
  disponíveis pra cada onda … não precisa perguntar pro estoquista. Se tem carrinho cadastrado no sistema e tá disponível,
  pode usar". Hoje (v131), uma lista = um carrinho escolhido pelo estoquista, os pedidos na ordem da fila, um por lugar, sem
  olhar tamanho nem rua. O que fica decidido:
  - cada lugar do carrinho com a medida dele (largura × altura × profundidade, em cm);
  - cada carrinho com as ruas em que ele entra (um carrinho grande pode não passar numa rua);
  - um carrinho só pra volumosos; não havendo carrinho em que caiba, o pedido vai fora do carrinho (último caso), com aviso;
  - as medidas dos produtos vêm do Bling (o dono: "não existe produto sem medida no Bling");
  - a ONDA: ao criar, o WMS usa sozinho os carrinhos cadastrados e livres e monta uma lista por carrinho (um estoquista por
    carrinho); junta no mesmo carrinho os pedidos das mesmas ruas — o pedido com item na rua A e na J espera pra ir com os
    que mais têm itens nessas ruas; e cada pedido vai pro lugar onde cabe (o maior no maior).
  A ordem: (1) o cadastro (as medidas de cada lugar, as ruas do carrinho, o de volumosos); (2) as medidas dos produtos do
  Bling, guardadas (lidas fora do horário do galpão); (3) a onda.
  - (2, 09/12) **a medida vem junto do que o ciclo já lê**: o ciclo do checkout lê o detalhe de cada produto de pedido novo (o
    EAN, a foto, os componentes do kit) — a medida (`dimensoes`) vem nele e fica no pedido guardado (`dim` no item, em cada
    componente do kit e no kit guardado — lib/checkout/medida-produto), sem nenhuma chamada a mais ao Bling. O kit guardado
    antes (sem a medida dos componentes) relê os componentes só fora do horário do galpão; no galpão, segue o guardado e o
    componente fica sem medida. Guarda-se o que o Bling mandou (com a unidade): a unidade 1 é centímetro (a que a casa já usa);
    outra unidade se decide quando aparecer num produto de verdade. O pedido guardado antes da medida fica sem ela.
  - (3, 1ª parte, v135) **cada pedido num lugar em que cabe**: a lista com o carrinho que tem a medida dos lugares põe cada
    pedido num lugar em que ele cabe (lib/galpao-onda) — virado como for preciso, e pelo volume das peças; do maior pedido pro
    menor, cada um no menor lugar em que cabe (o lugar grande fica pro pedido grande — e, desde 01/01/2027, quem cabe em dois lugares cede o único do outro: os dois na mesma volta); a fila na ordem dela; o que não coube fica
    pra próxima lista (a tela diz quantos); o pedido com produto sem medida vai por último, pro maior lugar que sobrou, e a tela
    marca "sem medida: confira se cabe"; o lugar sem medida aceita qualquer um; o carrinho sem medida nenhuma, como antes.
  - (3, 2ª parte, v136) **as ruas do carrinho**: a lista com o carrinho que tem ruas no cadastro só manda pegar nelas — na
    criação, no "não tem aqui" e no contado na hora (a posição de outra rua fica de fora, mesmo com menos peça). O pedido da fila
    que precisa de produto que só está fora delas (somando o que os de antes na lista já levam) fica pra próxima lista, e a tela
    diz quantos; o produto sem posição no WMS não decide (sai sem posição, como sem carrinho), nem o de quantidade quebrada (a
    linha dele já sai sem posição). A contagem de cada produto se lê só quando um pedido que o pede chega a vez. O que volta de uma encerrada com
    produto só fora das ruas: a lista não sai (409).
  - (3, 3ª parte, v137) **a onda** (📦 Separar pela posição › 🌊 Criar a onda): uma lista por carrinho LIVRE do cadastro (o que está
    numa lista aberta desta empresa ou da vizinha fica de fora), sem perguntar qual — um estoquista por carrinho, cada um abre a
    do carrinho dele. Pra cada carrinho, a fila na ordem de andar menos: o pedido mais antigo que serve pras ruas dele primeiro
    (ninguém espera pra sempre), depois, a cada vez, o que pede menos ruas novas (contadas por rua, não por produto — pelas ruas
    em que os produtos têm o que pegar; o pedido de A e J espera os de A e J); a lista do carrinho segue a medida e as ruas (1ª
    e 2ª partes). O pedido que não serve pra nenhum carrinho comum do cadastro (não cabe sozinho em lugar nenhum dele, ou não
    tem nas ruas dele o que precisa — a conta da lista: o livre, fora o reservado e o "não tem aqui" sem recontagem) vai pro
    carrinho de VOLUMOSOS (o de volumosos só leva esses); o que não serve pra carrinho nenhum vai numa lista FORA DO CARRINHO,
    marcada (último caso). O que volta (o que faltou das encerradas, a diferença de quem mudou depois da lista — medidos pela
    medida de hoje) vai no primeiro carrinho que o aceita, os comuns primeiro; nenhum livre o levou, vai na lista fora do
    carrinho. O resto espera a próxima onda, e a tela diz quantos.
  - (12/12, Codex — revisão de 11/12, "aproveitamento das ondas") **a conta refeita depois de cada lista**: "Um carrinho reservou a
    última peça disponível em uma rua. Havia saldo em outra rua e um segundo carrinho livre capaz de atendê-la, mas ele só foi usado no
    clique seguinte". A classe (comum, volumoso, fora) e as ruas de cada pedido eram contadas uma vez, antes da 1ª lista: o pedido que
    só servia pros comuns pela peça que a lista de antes levou ficava esperando um comum. Agora, a cada lista da onda (a do carrinho e
    a fora do carrinho), o que ela reservou sai do livre e quem ainda espera é contado de novo — ele vai pro de volumosos (ou fora do
    carrinho) no mesmo clique, como iria no seguinte. A classe só piora (comum → volumoso → fora, a ordem em que a onda passa): o
    produto que acabou sai da conta e "melhoraria" quem espera, mas os carrinhos daquela classe já passaram (Codex #1257). As listas
    que não se leem depois de uma lista: as já criadas ficam, e a resposta diz. (galpao-separacao › criarOnda: avaliar, reavaliar.)
  - (11/12, Codex — revisão de 11/12, item 4) **a caixa do carrinho só volta depois do checkout**. O dono: "só liberar qdo terminar
    tudo"; "se o funcionario quiser ir pegar mais uns 5 pedidos, mesmo q tenha coisa no carrinho, ele desbloqueia, e o wms trava
    aquelas posições de endereco no carrinho, designando outras pra outros pedidos"; "checkout é qdo livra o endereco" (o
    estoquista fica com o carrinho do lado no checkout). As caixas são fixas no carrinho (caixa-endereço: CAR-1-03). Antes, a lista
    que fechava soltava o carrinho e a lista nova punha o 102 na mesma caixa do 101 ainda não embalado. Agora: a caixa com peça
    posta pra um pedido que ainda está na fila do checkout fica TRAVADA (das duas empresas — as caixas são do galpão); o carrinho
    sai de novo com as outras — escolher ele pergunta "Deseja desbloquear o carrinho? … esses endereços ficam bloqueados; para
    separar os pedidos novos, usaremos os outros" (a onda pergunta igual) e a lista e a onda só usam as livres, pela medida; o
    carrinho com todas travadas não entra. O 🔓 libera a caixa que já foi esvaziada (o pedido cancelado, por exemplo — o do carrinho com todas
    travadas fica à mão sem escolher o carrinho, que não se escolhe); o checkout
    continua achando o pedido pela caixa ("🔓 já tirada da caixa"). Encerrar a lista com peça na mão que uma caixa espera: recusado.
    (galpao-separacao › caixasPresas, liberarCaixas, fechar; rotas-galpao-separacao › /separar-caixas-liberar; separar.html.)
    Acerto (Codex #1248): a caixa que o checkout esvaziou fica liberada DE VEZ (a soltura é gravada na lista — o pedido reaberto
    no checkout não prende de novo a caixa que já tem outro pedido); e a lista fechada com caixa ocupada não sai do arquivo com
    os 30 dias (a trava sai dela). (galpao-separacao › marcarEmbaladas, caixaOcupada, gravar.)
    (13/12, Codex — revisão de 13/12, item 2.5) **sem a prova da baixa, a caixa com peça continua ocupada**: com o registro dos
    finalizados do checkout sem ler, valia só a fila — a caixa do pedido CANCELADO soltava e outro pedido entrava nela (o 101 e o 102
    na mesma CAR-1-01). Agora "não consegui consultar" não é "ninguém finalizou" nem "sem registro": a caixa com peça que ninguém
    liberou segue travada, a lista e a onda saem só com as comprovadamente livres (a sem peça, a 🔓 liberada, a que o checkout já
    tinha soltado), e a recusa e a tela dos carrinhos dizem o porquê. O registro que ainda não existe, ou vazio, é válido (ninguém
    finalizou). No checkout, a consulta da caixa que falha deixou de passar em silêncio: o alto do pedido avisa e o bipe seguinte
    pergunta de novo (continuando a falhar, o bipe segue e a pergunta volta a cada 30 s — quem segura o pedido é a trava da
    finalização). (galpao-separacao › provaDaBaixa; rotas-galpao-separacao › finalizadosAgora; painel-carrinho-caixa.js ›
    caixaFalhou, reconferirFalha; scripts/teste-galpao-carrinho-sem-prova.js.)
  - (11/12, Codex item 4 parte B) **o bipe da caixa no checkout** (o dono: "acho ideal bipar a caixa do carrinho, o endereco, pra ter
    certeza q o estoquista ta pegando os produtos corretos para o pedido"): o pedido com peça numa caixa do carrinho (não liberada) pede
    o bipe dela ANTES dos produtos — a caixa errada é recusada (diz qual é a dele), o produto bipado antes também; bipada, o selo
    marca ✅. Bipar a caixa na busca da lista abre o pedido dela (o da fila deste checkout; dois na mesma caixa: diz, não abre). A
    caixa continua sendo liberada pelo checkout concluído. (galpao-separacao › pedidosDaCaixa; rotas-galpao-separacao ›
    /separar-pedido-da-caixa; painel-carrinho-caixa.js; o onScan e a busca do painel-galpao.html.)
  - ✅ **o "não coube"** (o dono: "O legal é nosso WMS ir aprendendo com o q cabe. Nao virar só uma negativa erro"): o estoquista diz
    que não coube, o pedido vai pra outra caixa livre maior, e o WMS aprende (o produto fica "maior" que o cadastro naquela conta;
    o que coube também confirma); cada "não coube" vira a tarefa 🟡 "📏 Medir o produto" — a medida medida passa a valer no WMS
    (o dono: "Será que então a medida dele no Bling está desatualizado?"); gravar no Bling também, só com o OK dele.
    A revisão do Codex de 11/12 chegou no mesmo ponto: "duas caixas rígidas de 8 × 8 × 6 cm foram aceitas em um vão de 10 × 10 × 10 cm
    … Apresentar a capacidade como estimativa e oferecer ao estoquista a opção 'não coube' com replanejamento". O que o dono escolheu
    (12/12): sem caixa livre maior, "Fora da caixa, marcado"; e a medida — "Ja pede pra medir ali na hora ou no checkout. Onde seria
    melhor?" → no checkout (a peça na mão, na bancada, o mesmo pedido; na separação a pessoa está andando com o carrinho); até medir, o
    WMS não confia na medida do Bling daquele produto (vai pro maior lugar, "confira se cabe").
    ✅ (1ª parte) **o "não coube" na separação**: do lado de cada caixa, o ↔ Não coube — a tela mostra as caixas livres do carrinho (nem
    desta lista, nem travadas esperando a embalagem aqui ou na vizinha; as maiores pela medida do cadastro primeiro), a pessoa bipa a
    nova e o pedido vai pra ela (o que já estava na de antes, ela passa — a tela diz quantas); sem nenhuma, ✋ Fica fora da caixa: as
    peças desse pedido ficam com ela (o ✓ Está com o pedido, sem caixa pra bipar), a lista fecha igual, o encerrar com peça dele na mão
    é recusado, e o checkout mostra "✋ fora da caixa · carrinho 1" (sem pedir bipe de caixa). A troca fica gravada na lista (`trocas`: o
    pedido, o produto que não coube, de qual caixa pra qual). (Codex #1258) A caixa que o checkout esvaziou conta como livre: a soltura
    fica gravada antes de outro pedido ir pra ela (como no criar a lista) — o pedido reaberto no checkout não a retoma.
    (Codex #1258, 2º) O checkout que já tinha aberto o pedido guardava a caixa de antes: o bipe que não bate (a caixa nova, ou o produto
    do que ficou fora da caixa), com a lista dele ainda separando, pergunta de novo antes de recusar (no máximo a cada 5 s).
    (galpao-separacao › caixasLivres, trocarCaixa, colocar com `fora`;
    rotas /separar-caixas-livres e /separar-trocar-caixa; separar.html; painel-carrinho-caixa.js.)
    ✅ (2ª parte, 24/12) **o WMS aprende** (`lib/produto-nao-coube.js`): o ↔ Não coube anota o produto; até medir, o carrinho não confia
    na medida do Bling dele (vai pro maior lugar, "confira se cabe"). No checkout, o pedido com ele mostra o quadro 📏 e o bipe DELE espera a
    medida (os outros produtos seguem) — é pedida antes de embalar, e nunca depois da etiqueta impressa; uma vez só, vale pra todos
    os pedidos. A medida estranha é perguntada de novo, como a do produto sem medida. Medido, vale no lugar da do Bling no carrinho e no quanto cabe
    das posições. O produto em 2+ volumes fica de fora (a medida é de cada caixa). O admin finaliza sem medir (✓ VERIFICADO, o +1).
    (painel-medir-produto.js; rotas /separar-caixas-do-pedido › `medir` e /separar-medir; galpao-catalogo › medidoNoWms.)
    ✅ (3ª parte, 24/12) **o admin troca no Bling**: na ⚖️ Peso e medida, o que não coube aparece com a medida do Bling e a medida nova; o admin
    corrige, manda medir de novo ou **troca no Bling** (só a medida; lida lá antes e depois; se a de lá já é outra, mostra qual e não troca
    às cegas). Se alguém mudar a medida no Bling depois, volta a valer a de lá
    quando a planilha exportada depois da troca for subida. (peso-medida-bling › trocarMedida; produto-nao-coube › mudouLa.)
  - ✅ (24/12) **as 2 vias** (o dono: "sair pruma onda de separacao e ter na tela um item ou devolução pra guardar … Usar o carrinho pras 2
    vias"): intercalar tarefas — na volta da separação, guardar no caminho o que está pra guardar (a devolução, o item solto). O
    carrinho é do picking (11/12, o dono: "O carrinho é mais picking. Qdo for recebimento de compra, aí é na empilhadeira, no palete
    aqui q a gente usa que é 1x1.2m"): a entrada da compra vai no palete de 1 × 1,2 m, na empilhadeira — não no carrinho.
    Como ficou: ao abrir a lista (ou a parte), a tela de separar mostra **📥 Guardar no caminho: N produtos** (fechado, uma linha) — o que
    está em 🚚 A guardar, vai **embaixo** e fica numa **rua por onde a lista ainda passa**: até 5 produtos, de até 10 peças e 15 kg cada. Não
    entram a compra e a importação, a caixa fechada da reserva, o produto em 2+ volumes nem a devolução que a triagem não aprovou. O 📥 Guardar
    abre já no produto e tem o ← de volta pra lista. É ajuda: não trava a separação. (lib/galpao-no-caminho.js; rota /guardar-no-caminho.)
  - (futuro, o dono: "Luz é mais pra frente") a luz em cada caixa do carrinho.
- **A medida da caixa master** (passo 5a, 09/12, v138). O dono: "Não era ideal já pedir a medida da caixa mãe?"; "1x por
  produto, questao da cxa master. Qdo responde sim. Nao deixar pra depois"; "pode ter caixa master em tamanhos diferentes. Será
  q é bom mostrar as medidas?". Com o Sim — na contagem do 📍 Mapeamento (o card e o ✏️ Total) e no 🗃️ Caixa master pendente —,
  largura × altura × profundidade em cm, obrigatória (a rota recusa o Sim sem ela). Mora no WMS: a posição guarda a da caixa
  dela (duas posições, duas caixas) e o produto, a última conhecida, que a tela traz preenchida (digita uma vez; depois confere,
  e muda se a caixa é de outro tamanho); o selo da posição mostra a medida. A separação e a entrada de caixas inteiras mantêm; a
  caixa aberta tira; o ➡️ Mover leva (no que tinha, fica a dele); a caixa aberta pela lista que volta a ser master volta com a
  última conhecida; o ↩️ Desfazer devolve a última conhecida de antes. O que já era master antes desta versão fica sem medida até
  alguém responder de novo o Sim do produto. É o que o "onde guardar" (passo 6) vai cruzar com as medidas das posições.
  - (11/12, Codex — revisão de 11/12, item 6) **caixas master sem código de tamanhos diferentes não se juntam**: o ➡️ Mover (e o
    juntar do nível em chapa) levava caixas inteiras pra uma posição com o mesmo produto em caixa de outro tamanho, e as que chegavam
    ficavam com a medida das de lá — o tamanho delas sumia. Agora é recusado, com as duas medidas e o porquê ("cada tamanho numa
    posição": leve pra outra, ou dê código às caixas — 🔖). A mesma caixa continua juntando: as peças por caixa iguais e a medida até
    2 cm por lado, em qualquer ordem (a regra do dono, caixa-medida-galpao › mesma). (galpao-estoque › levar.)
  - (13/12, Codex — revisão de 13/12, §7 item 6) **a medida não passa pra caixa que ninguém mediu**: a recusa acima só pega
    quando os dois lados têm medida. Com um lado só medido, a junção deixava a posição inteira com a medida dele — e as
    caixas sem medida saíam do 📏 Medir sem ninguém ter medido. Agora a posição que juntou medida com sem-medida fica **sem
    medida** (número errado é pior que ausente) e continua no 📏 Medir, pra posição inteira; a última conhecida do produto
    não muda. Nas duas direções, no ➡️ Mover e no juntar do nível. `lib/galpao-estoque › levar › marcaDoDestino`.
- **O produto pai (grade) não se lança nem tem etiqueta** (10/12, v139). Um dia de etiquetas do pai (JZDW-5, sem EAN: as barras
  e o número eram o SKU) coladas nas caixas do filho (JZDW-5A), recusadas só na entrada na posição. O dono: "pq não bloqueia logo
  o produto pai? Já avisa antes ESTE É PRODUTO PAI, NÃO PODE TER LANÇAMENTO. E também precisa bloquear a impressão de etiqueta";
  "se digitar o produto pai, dar as opções da grade pro funcionário escolher". A busca marca o pai (`formato` V no Bling) e traz
  os filhos (lib/checkout/rotas-catalogo); no 📍 Mapeamento, bipou/digitou o pai → o aviso e os filhos pra tocar (cada um com a
  etiqueta dele); no 🔎 Onde está, o aviso com os SKUs dos filhos; a etiqueta do pai não tem botão e não imprime (nem pelo 🔎 do
  painel). A recusa do servidor no lançamento continua como a última trava.
- **O kit também não se lança nem tem etiqueta no WMS** (10/12, v141). O dono: "checa se KIT no WMS dá barrada, tipo q fizemos
  ontem com produto PAI … Mas nunca 1 kit no WMS"; "mostra do q é composto o kit, e seu SKU e EAN, imagem tal … os produtos
  aberto embaixo … pro funcionário selecionar qual ele quer dar entrada, quantidade, e qdo for confirmar, mostrar um bannerzinho
  do sistema dizendo q o item a ser cadastrado é o X, SKU tal, EAN tal. e nao o KIT. Pra ele confirmar no OK". A busca marca o
  kit (composição no Bling, ou `formato` E) e traz os produtos dele com quantos vão no kit; no 📍 Mapeamento, bipou/digitou o kit
  → o aviso ("No kit: 10× …"), o kit em cima (foto, SKU, EAN) e os produtos pra tocar; o Lançar do produto tocado pede o OK
  ("📦 Confere o produto … Não o kit X"); no 🔎 Onde está, o aviso; sem a etiqueta do kit no WMS (no painel do checkout ela
  continua — o pacote montado pode precisar). A recusa do servidor no lançamento continua como a última trava.
  **28/12 — o kit de UM produto se bipa e conta em pacotes.** O dono: "libera de poder bipar kit"; "tem caixas com 500 peças, Bipar 1 por 1
  vai matar de demorado"; "pra depois enviar pro BLING, precisa ser o produto origem pai, não pode ser o kit". No 📍 Mapeamento, bipou o
  kit → abre no produto dele e pergunta os pacotes (cada bipe do pacote soma 1; "Em peças" quando tem peça fora do pacote); o
  OK mostra a conta ("2 pacotes × 500 = 1000 peças") e o que se grava são as peças do produto — nunca o kit. O kit de produtos
  diferentes, ou sem o Bling dizer quantos vão nele (`qtd_no_kit_nao_dita`), continua no toque. No 🔎 Onde está, o kit mostra onde
  está o produto dele (`inventario-galpao › kitDeUm`).
  **31/12 — o KIT bipado na cara.** O dono, com o EAN do pacote de 100 lixas (kit de 20 × o pacote de 5) que abria o produto de 5 sem
  deixar claro que o bipado era o kit: "vc vai confundir o estoquista … Tem q ser mais similar ao checkout offline qdo tem kit. pra
  ficar fácil do estoquista bater o olho, e saber que aquele determinado EAN é do kit". A conta já saía certa (5 × 20 = 100 do
  produto); faltava a tela dizer. Agora, no card de lançar e no 🔎 Onde está, a faixa do KIT vem em cima do produto dele (a etiqueta
  KIT, a foto, o nome, o SKU e o EAN do kit, e "1 kit = 20 × o produto"); o campo pede "Quantos KITS nesta posição" e a conta
  aparece enquanto se digita ou bipa ("5 kits × 20 = 100 peças do 5x…"); o OK diz "5 kits × 20 = 100 peças"
  (`inventario-galpao › faixaDoKit`, `contaDoKit`).
  **31/12 — o produto contado ANTES de virar pacote.** O dono tinha as lixas folha contadas no SKU de 100 (200 em A-09-03-01), criou o
  pacote de 5 pra vender no marketplace e fez do de 100 um kit de 20 × o de 5: a busca passou a levar pro de 5, que não tinha nada
  contado — a contagem de antes ficou no código do pacote. "Tem q fazer essa passagem sim acontecer, senão some com o q o Adriano
  contou e local". Na tela 🚫 Sem cadastro no Bling (só admin), a seção 📦 Contado antes de virar pacote lista o contado que o
  índice de produtos diz que é kit; "Ver no Bling" confirma (kit de UM produto, quantos vão nele) e mostra a conta com o saldo do
  Bling ao lado (o físico do depósito da contagem — o mesmo da aprovação); o admin diz quantas do produto vale cada unidade contada (o Bling sugere, mas ali o estoquista tinha contado de 10 em
  10: 200 × 2 = 400, não × 20) e passa — a contagem vai pro produto na mesma posição, com a tarefa 🏷️ de trocar a etiqueta
  (`lib/checkout/galpao-virou-pacote`, `galpao-estoque › passarPara` com `vezes`). Kit de vários produtos, pai de grade e caixa com
  código não passam por ali (a tela diz por quê). O "Passar" só vale pro que o admin viu: se entre o "Ver no Bling" e o "Passar"
  trocarem o produto do kit no Bling ou contarem de novo, nada passa e ele vê de novo (Codex #2647).
- **A impressora da etiqueta de produto no 📍 Mapeamento** (10/12, v142). Num notebook com duas Zebras a de 4×2,5 "não saiu":
  a etiqueta foi pra uma ZD220 numa porta USB velha (a certa era a ZD230, escolhida depois no 🖨️ do Endereços), e o Mapeamento
  não tinha onde escolher — sem nenhuma escolhida, o produto caía na Zebra das etiquetas grandes. O dono: "Tinha q ver de conseguir escolher a impressora pro WMS". O 🖨️ no alto (só na tela larga: o
  celular imprime pelo aparelho) diz em qual sai e troca — é a mesma escolha (`gbkp_printer_etq`) do 🖨️ do Endereços e do
  painel; sem nenhuma escolhida naquele computador, o 🏷️ pergunta antes de imprimir, e cancelar não imprime. No painel do
  checkout nada mudou (sem a pequena, continua na Zebra das grandes). E o número embaixo das barras "um pouco maior … e
  levemente mais espaçado": o EAN em 20×24 pontos (era 17×17), com as barras 4 pontos mais baixas pra caber — a mesma
  etiqueta no Mapeamento e no painel.
- **O código de cada caixa master (LPN)** (10/12, v143 — a 1ª parte). Um SKU com 4 caixas master de tamanhos diferentes: na
  mesma posição, a posição guarda UMA medida e um "peças por caixa", e na hora de tirar uma o sistema não sabe qual saiu. O dono:
  "não vai saber qual pegou … se tivesse um cód nelas, blz"; "deixa eu cadastrar um cód interno nosso de caixa master. assim
  cadastro, imprimo no padrão 4x2,5cm e o funcionário cola na caixa. ou 10x15cm tb … as duas pra escolher. aí atribui a caixa
  master a 1 tipo de SKU, várias caixas master, e ele vai lançando as medidas, o código da caixa master e a qtdade no sistema";
  e, entre um código por caixa e um por tipo de caixa: "LPN então" (um por caixa). E: "e se eu tiver 10 caixas mãe com mesma
  medida igual? Esse LPN tem q funcionar só pra qdo tiver caixas master diferente" — **o código é a EXCEÇÃO**: as caixas iguais
  seguem como hoje (o Sim, as peças por caixa e a medida, uma vez na posição, sem etiqueta); só a caixa de tamanho diferente
  ganha o código. Enquanto não chega, a regra do galpão: cada tamanho de caixa numa posição.
  - (1ª parte, v143) **gerar e imprimir**: no 🏷️ Endereços, a aba 📦 Caixas master — o admin diz quantas (até 300), os números
    seguem o último (CXM-000001, CXM-000002…; nenhum volta: a etiqueta colada não vale pra outra caixa) e já saem na Zebra
    (10×15 ou 4×2,5, na pequena); os lotes ficam na lista pra ver e imprimir de novo (quem está logado). UMA numeração pro
    galpão (lib/galpao-lpn, como os carrinhos). A caixa nasce em branco. (v147) Quem está logado gera — o estoquista também (o
    dono: "é bom ele conseguir imprimir essas etiquetas de cx master, pq ele q tá na operação, ele q vai medir"); quem gerou fica
    no lote.
  - (2ª parte, v144) **a caixa entra no estoque**: a tela 🔖 Caixas com código (no "opções" do celular; e bipar CXM- no campo de
    cima do 📍 Mapeamento abre ela). Bipou a caixa: na 1ª vez (em branco), o produto (o EAN tem que ser o do Bling), quantas peças
    tem dentro e a medida; depois a posição — guardou (é a CONTAGEM da posição, com a foto do Bling, o "mais do que o Bling" e o
    ↩️ Desfazer). Caixa conhecida: mostra o que tem e onde está; bipar outra posição muda ela de lugar (o ➡️ dela); ✏️ corrige as
    peças ou a medida; 🗑️ tira (não está mais lá — o que ela tem continua sabido). **A posição com caixa com código de um produto
    fica SÓ com as caixas com código dele** (o número da posição é a soma delas): as iguais sem código e as peças soltas desse
    produto ficam em outra posição; contar com peças, mover parte, guardar a entrada ou juntar com o sem código ali é recusado,
    dizendo o porquê; a posição que já tinha o produto contado sem código pergunta antes ("as N peças sem código saem daqui").
    A caixa é da 1ª empresa do galpão que guarda (bipada na outra, lê da dona). Até a 3ª parte, a separação que tira de uma
    posição de caixas esquece onde elas estão (não sabe qual abriu): o que ficou volta a "pendente" (lib/galpao-estoque ›
    guardarCaixa; rotas /localizacao-caixa…).
  - (v145) **📏 a caixa master sem medida, pro dia sem tarefa** (o dono: "as q já contaram deixa pra lá. Vc pode deixar uma
    atividade por fazer disso, pra um dia q o estoquista não tenha mais tarefa por fazer. Aí pega o palete, as cxs master e
    etiqueta e mede elas, as q não tiverem tal informação"): na 🗃️ Caixa master pendente, a seção "📏 Pra quando sobrar tempo"
    (fechada até tocar) lista a caixa master contada sem a medida (antes de 09/12, v138) ou sem as peças por caixa (antes de
    05/12) — a com código não entra (tem a dela). O 📏 Medir completa sem recontar (as peças por caixa fechando em caixas inteiras
    e a medida, da versão que a lista mostrou). A de tamanho diferente das outras do produto ganha a etiqueta CXM na 🔖 Caixas com
    código.
  - (3ª parte, v146) **separar pela caixa**: bipou a caixa, sai exatamente ela (com as peças e a medida dela). A ordem
    combinada com o dono ("o melhor então é começar pela caixa sem etiqueta … e deixa as c etiqueta em estoque pra sair depois"):
    1º a unidade solta (a posição com menos), 2º a caixa master sem etiqueta, 3º a caixa com etiqueta — a que sozinha cobre o
    pedido sai inteira, sem abrir; aberta, o que sobra vai pra posição das soltas e a etiqueta deixa de valer. ✅ (v146) A lista
    escolhe as caixas com código só depois da solta e da master sem etiqueta: inteiras as que cabem (a maior primeiro) e o resto
    de UMA aberta (a menor que cobre); a caixa escolhida por uma lista, a outra não escolhe nem tira (Codex #1222). Na 📦 Separar, a posição mostra as
    caixas ("📦 CXM-000003 inteira + abrir CXM-000007 e separar 2"); bipar a peça ali não conta — bipa a etiqueta da caixa: cabe
    no que falta, sai inteira; tem mais, o quadro manda abrir, separar o que falta e bipar a posição das soltas pro resto (no
    estoque bom, na planta, sem ninguém contando). A etiqueta que saiu não vale mais (a 🔖 Caixas com código diz; guardar de
    novo, não — cola uma nova). (lib/galpao-estoque › separarDaCaixa; lib/galpao-separacao › alocar; rota /separar-bipar com
    `caixa` e `para`.)
  - (v148) **o admin apaga** (o dono: "deixa o admin apagar caixas e o que quiser. deixa reaproveitar sim se não tiver em uso"):
    na 🔖 Caixas com código, o 🗑️ Apagar (só o admin) — a etiqueta em branco (nenhuma empresa usou) deixa de valer e o número
    volta pra numeração (o próximo gerar começa pelos apagados; os do fim descem o último); a caixa usada sai da posição (as
    peças dela saem de lá, com o ↩️ Desfazer) e fica marcada apagada — a etiqueta não vale mais e o número NÃO volta (está
    colado numa caixa). No 🏷️ Endereços › 📦 Caixas master, o 🗑️ de cada lote (só o admin; o toque de novo confirma): as que
    ninguém usou saem, as usadas ficam no lote. (lib/galpao-lpn › apagar; lib/galpao-estoque › apagarCaixa; rotas
    /localizacao-caixa-apagar e /enderecos-lpn-apagar, 403 pra quem não é admin.)
  - (v149) **a caixa nasce no 📍 Mapeamento e a etiqueta sai no notebook** (o dono: "tem q dar um jeito de ser nessa tela aí pra
    cadastrar a nova caixa e já conseguir imprimir"; "do celular, ele dar um comando, q imprima ali na zebra conectada ao notebook
    dele? … pq ele estará quase sempre na rua contando"): no card de lançar, com o Sim, o 🔖 "Caixa de tamanho diferente?" abre o
    quadro dela — as peças, a 📏 e a posição (esta; se aqui tem o produto SEM código, avisa e pede outra: as duas não se misturam).
    O servidor dá o código (o que voltou primeiro, ou o próximo) e guarda a caixa pelo guardar de sempre; não guardou, o número
    volta. O envio leva um identificador (o mesmo nas tentativas do quadro): a resposta perdida na rede e o envio de novo acham a
    caixa que já nasceu, nunca uma segunda. Guardada — só então — a etiqueta cai na fila **🖨️ A imprimir** do 🏷️ Endereços › 📦
    Caixas master (com o produto, as peças, a medida e a posição): "Imprimir todas" num toque, ou "Imprimir sozinho" (com a aba
    aberta no notebook, confere a cada 15 s; a Zebra que falha espera 1 minuto). Quem imprime PEGA as etiquetas antes (5 minutos
    só dela): duas abas não imprimem a mesma. A que já foi pra Zebra não volta pra Zebra: a fila grande vai em pedaços, e a
    Zebra parando no meio, sai da fila a que saiu e só as outras voltam; a baixa falhando, a tela a dá antes de pegar de novo.
    O "acima do Bling" é pela conta da posição DA CAIXA. (lib/galpao-lpn › doPedido,
    porNaFila, fila, pegarDaFila, soltarDaFila, tirarDaFila; rota /localizacao-caixa-nova; rotas /enderecos-lpn-fila, -pegar,
    -soltar e -impressas.)
  - (v150) **o 🗑️ confirma num quadro do WMS** (o dono, vendo o aviso de "toque de novo" só embaixo: "um pop up no mesmo
    layout e cor do WMS, pra confirmar o apagar"): o 🗑️ Apagar do lote de caixas master e o 🗑️ Tirar do carrinho abrem um
    quadro no meio da tela, com o fundo escurecido — o que vai acontecer, Cancelar (com o foco) e o botão vermelho. Cancelar, Esc
    ou um toque fora não apagam. Aberto, o quadro fica por cima de tudo (até do 📖 Instruções), a tela de trás não recebe
    toque nem foco, o Tab gira só entre os dois botões e, fechado, o foco volta no 🗑️. (enderecos.html › confirmarWms.)
  - (v151) **as caixas da posição** (o dono: "toda caixa master na verdade tinha q ter uma etiqueta"; "se to com a posição aberta
    é pq a caixa tá la"). A posição de um produto é contada pelas caixas com código OU pelo número — nunca as duas. No quadro do 🔖:
    **"quantas caixas assim"** (as iguais, cada uma com o seu código e a sua etiqueta, numa contagem só); chegando uma caixa de
    tamanho diferente onde o produto está em **caixa master sem código**, o quadro pede pra conferir as de lá (quantas, as peças e
    a 📏, já preenchido) e **todas ganham código junto** — a caixa fica nesta posição (peças soltas sem código continuam pedindo
    outra posição). A conta das de lá tem que fechar com o contado; não fechando, nada muda. **A caixa padrão não precisa de
    código** — "mm peças e medidas, em qqer ordem até 2cm cada lado diferença, é a mm caixa master": o quadro recusa e manda
    lançar no "Caixa master fechada? Sim" (menos onde a posição já é contada pelas caixas com código). E na ordem inversa
    (cadastrou a diferente primeiro): o lançar recusado ali abre o mesmo quadro, já com as peças, a 📏 e quantas caixas NOVAS —
    o lançado é o total da posição, então as novas são o que passa das que já têm código (não fechando, o quadro pergunta); ali o
    total não precisa fechar em caixas inteiras (a diferente de 10 + a padrão de 12 = 22). O ↩️ Desfazer volta tudo (as caixas voltam em branco). (galpao-estoque › guardarCaixa
    `juntas`; galpao-lpn › gerar/doPedido `codigos`; rota /localizacao-caixa-nova `quantas`/`converter`; caixa-medida-galpao ›
    mesma; localizacao.html › abrirCaixaNova.)
  - (v152) **📋 as tarefas do estoquista** (passo 8a; o dono: "um botão de tarefas pendentes no checkout … cobrando com um
    confirmado"; "Se eu coloquei tarefa, deixa o botão com sinal"; prioridades 🔴 🟡 🟢). UMA fila: as que o admin cria (o texto, a
    prioridade, e se quiser a posição, o produto e pra quem — com nome, já é dele) e as que o SISTEMA gera a qualquer hora, só 🟡 e
    🟢: 🟡 recontar a posição que deu "não tem aqui" na separação (até alguém contar, a separação não tira de lá); 🟢 responder a
    caixa master sem resposta; 🟢 medir a caixa master sem medida — uma por posição, fora a área de defeito. No checkout: o botão
    📋 Tarefas (com o WMS ligado) com quantas são pra mim e o SINAL das novas (apaga quando abro a lista); a 🔴 numa faixa no alto,
    na hora, mesmo com pedido na fila; com a fila de pedidos vazia, as tarefas no lugar do "nenhum pedido". Quem PEGA fica com ela
    (os outros veem com quem está); o FEITO da com posição é o bipe da etiqueta dela (a prova de que foi lá), sem posição é o ✅
    com nome e hora; a do sistema some sozinha quando o sistema vê que foi feita (o ↗ abre a posição no 📍 Mapeamento —
    `?pos=` — ou a 🗃️ Caixa master pendente). O admin cria, cancela e vê as feitas (quem, quando, quanto levou). A fonte que não
    lê vira aviso na lista — nunca "nenhuma tarefa" calado. (lib/galpao-tarefas; rotas-galpao-tarefas; painel-tarefas.js;
    galpao-separacao › recontarAbertos.) (12/12, o dono: "ve de permitir abrir as tarefas ali do lado esquerdo clicando em cima … E
    enquanto tiver tarefas pendentes, deixa aquele marcador Vermelho … Pois o funcinário abre uma vez, já some.") O número do 📋 é
    VERMELHO enquanto houver tarefa pra mim — abrir a lista só apaga o sinal • das novas; tocar numa tarefa da fila vazia abre a
    lista NELA (marcada; rola até ela uma vez).
  - (v153) **🏷️ toda caixa master com etiqueta** (o dono: "Sempre q tiver cxa master etiquetar. De tamanho igual ou não"; "deixa o
    funcionário escolher se ele quer fazer da posição toda ou se do prédio todo"; "onde o estoquista mexer, o sistema saber se precisa
    de caixa master, e já avisar ele"). No card da posição do 📍 Mapeamento, o produto em caixa master SEM código ganha a linha
    "🏷️ N caixas master sem etiqueta" (fora a área de defeito) e o **🏷️ Etiquetar**: o quadro confere quantas caixas, as peças de
    cada uma e a 📏 (já preenchido; a conta fecha com o contado) — **esta posição**, ou **🏢 o prédio todo** (a lista das do
    prédio, as das duas empresas: as prontas — as peças e a 📏 da própria posição, caixas inteiras — uma posição por vez; a com
    outra pessoa fica pra depois 👤; a que falta medir abre a posição). Nenhuma caixa chega: as que estavam ali ganham código
    (o /localizacao-caixa-nova com `quantas: 0` e o `converter`; o servidor confere a conta de novo; o ↩️ Desfazer volta). Etiquetar
    NÃO é contar (Codex #1233): a hora e quem contou, a foto do Bling da aprovação e a recontagem ficam as de antes, e nada vai pro
    Bling — no 🕘 Histórico é "🏷️ Etiquetou N caixas master". A
    etiqueta da fila 🖨️ passa a levar o **SKU, as peças e a posição** (no lugar do "CAIXA MASTER") e a fila sai **na ordem das
    posições** — dá pra colar com o palete no chão. A etiqueta sai com o que a caixa tem **na hora de imprimir** (a caixa corrigida ou
    mudada de lugar depois de entrar na fila — pela empresa dona); a que não deu pra conferir, ou ficou em branco, sai só com o código. A tarefa 🟢 **"Etiquetar as caixas master de X"** (abre a posição) entra no
    lugar da "Medir" (o etiquetar pede a 📏 que faltar). (etiquetar-caixas-galpao.js; galpao-estoque › caixasSemCodigo e
    guardarCaixa `sem_codigo`; rota /localizacao-caixa-semcodigo; etiqueta-endereco › desenharLpn; enderecos.html › itensDaFila.)
  - (v154) **o "Sim" da contagem já etiqueta** (o dono: "Pro estoquista então só ir lá pegar as etiquetas no notebook"). No ✏️ lançar
    e na ✏️ Contagem Total do 📍 Mapeamento, a contagem gravada em caixa master SEM código e pronta (as peças e a 📏 desta posição,
    caixas inteiras, até 99 — fora a área de defeito) ganha os códigos na mesma ação, pelo pedido do 🏷️ Etiquetar: a mensagem diz
    "· 🏷️ N etiquetas (CXM-… a CXM-…) na fila 🖨️ do notebook" e o ↩️ Desfazer fica o da etiquetagem. Sem a pergunta de tirar alguém
    da posição (quem contou está nela); o que não deu fica com a linha 🏷️ do card e a tarefa 🟢 — o servidor que disse não: "NÃO
    ganharam etiqueta"; sem resposta: "se o produto ainda disser sem etiqueta" (o 🏷️ Etiquetar manda o mesmo envio: nunca outro
    código). (etiquetar-caixas-galpao › aposContar; localizacao.html › definir e gravarContei.)
  - (11/12, Codex — revisão de 11/12, itens 1 e 2) **o cadastro não duplica nem fica pela metade**: a resposta que se perdeu não é mais
    "nada foi cadastrado" — o envio fica guardado no celular ANTES de ir, e fechar e abrir o quadro usa o MESMO envio (era outro: 12
    peças viravam 24), conferindo no servidor antes de oferecer outro; o recibo do servidor dura 30 dias (era só os últimos 200); o
    mesmo envio, um por vez; o servidor que caiu entre reservar os códigos e guardar retoma com os mesmos códigos, e o que caiu depois
    de guardar completa a fila 🖨️ só com as que nunca entraram (a situação de cada etiqueta: na fila / impressa); (Codex #1244) a
    caixa cadastrada e depois desfeita (↩️) nunca volta pelo mesmo envio, a consulta que chega antes do envio não troca o envio, e a
    etiqueta que não entrou na fila fica guardada no celular até entrar; o envio guardado é da tela que o mandou (o Mapeamento da
    Girassol e o da GOOD dividem o armazenamento do navegador) e o armazenamento cheio não volta pro de antes; o erro do servidor
    (5xx — não leu o recibo) também não é "nada foi cadastrado": o envio fica; e o envio guardado é do PRODUTO (não da posição
    aberta — o quadro aberto na A manda a caixa pra B quando a A tem peça solta, e abrir o produto na B acha o mesmo envio; o
    guardado com a chave antiga vira a nova ao ler), e retomado ele vai como ERA: o quadro volta com os campos, e as caixas sem código
    que ganhavam código junto vão mesmo com o quadro aberto em outra posição. (galpao-lpn ›
    doPedido, marcarPedido, comecarPedido, etiqueta; rotas-galpao-local › /localizacao-caixa-nova e /localizacao-caixa-pedido;
    cadastro-pendente-galpao.js.)
  - (13/12, Codex — revisão de 13/12, §7 item 1, o residual) **sem conseguir guardar o envio no aparelho, o cadastro não vai**: com o
    armazenamento do navegador cheio ou bloqueado o envio ficava só na memória da tela; a resposta perdida e a tela recarregada
    juntas davam 12 → 24 de novo. Agora o 📍 Mapeamento confere (lendo de volta) que o envio ficou guardado antes de mandar; se
    não ficou, **não manda** e diz por quê ("NADA foi enviado… ou use outro aparelho"). O envio que já estava guardado
    (o mesmo `pedido`) continua podendo ir; duas caixas iguais de propósito continuam possíveis. Recuperar pelo servidor (sem
    depender do aparelho) fica pra se o bloqueio atrapalhar. cadastro-pendente-galpao.js › antes/ficouGuardado.
  - (11/12, Codex — revisão de 11/12, item 5) **a mesma etiqueta não sai em duas caixas**. Duas portas fechadas:
    (a) **a remessa marcada antes da Zebra** — a tela do notebook marca no servidor as que vão (a identidade da remessa) antes do
    qz.print; a marcada não volta pra fila sozinha (antes: a tela fechou, a resposta da baixa se perdeu ou o QZ falhou depois de
    mandar → em 5 minutos ela saía de novo, e as duas etiquetas iguais iam pra duas caixas). O QZ fora / sem impressora (nada foi):
    voltam na hora. O qz.print que falhou (pode ter saído): a fila pergunta **"saíram na Zebra?"** — ✅ Saíram dá a baixa; 🖨️ Não
    saíram devolve pra fila. Nem o "Imprimir sozinho", nem outra tela mandam a em dúvida; a remessa de outra tela ainda no prazo
    dela fica ⏳ (sem a pergunta). (b) **o número que volta** — o dono (11/12): "Faz uma nova então" (o número de etiqueta já
    impressa não volta): apagado, o número só volta pro próximo gerar se a etiqueta **nunca foi impressa** (a do cadastro do 📍
    Mapeamento que não chegou na fila, nem na tela do admin); a do lote do admin (impressa ao gerar) e a que foi pra fila ficam
    **anuladas** — bipada, "foi apagada"; o número não volta e a numeração não desce (nem com os testes apagados inteiros). O
    cadastro de antes desta versão: os apagados de antes não voltam, e o gerar pula o fim de lote que desceu. O 🗑️ do admin diz
    quantas voltam e quantas não. (galpao-lpn › enviarDaFila, resolverEnvio, apagar/gerar com `reusar` e `anulados`, lote `marcar`;
    rotas-enderecos › /enderecos-lpn-enviando e /enderecos-lpn-incerta; enderecos.html › filaImprimir e filaIncertas.)
- **Caixa master na separação** (passo 3b, 05/12): o WMS diz se o estoquista precisa ABRIR uma caixa master e onde guardar o
  que sobrou, "tudo pela lógica, conforme saída de estoque"; e **nunca deixar uma caixa master semiaberta** — "Eles abrem
  uma caixa master com 10 peças, pegam 4 peças e a caixinha master lá grandona ocupando espaço". Ou seja: a separação tira
  primeiro da unidade solta; precisando abrir uma master, abre uma só e diz pra onde vão as peças que sobraram (a posição
  de unidade solta daquele produto), e a master vazia sai.
  - (b1, 05/12) **a unidade solta antes da master**: a lista tira da solta (a que tem menos primeiro) e só manda abrir master
    no que a solta não cobre; entre as masters, a que tem menos. A caixa que a separação abriu perde a marca (#1138) e vira
    solta — a próxima lista tira dela antes de abrir outra.
  - (b2) **quantas peças vêm em cada caixa master** — o dono (05/12): "melhor o estoquista confirmar na contagem. Cadastra uma
    vez. Se um dia precisar mudar, qdo for precisar abrir uma caixa master, algum botão pro estoquista marcar e informar q está
    diferente"; "pq o fornecedor manda num modelo de caixa, mas vai q de um lote pra outro muda". Na contagem com a 📦, o
    estoquista informa as peças por caixa (já vem preenchido com a desta posição ou a última conhecida do produto); fica na
    posição (as caixas dela são de um lote) e vira a última conhecida do produto; o total fecha em caixas inteiras.
  - (b2') **a pergunta obrigatória** — o dono (05/12): "poderia fazer obrigatório incluir estoque posição, dizer se é caixa
    master ou não. Se sim, aí perguntando quantas unidades tem em cada caixa master". Toda contagem com peça responde "📦 Caixa
    master fechada? Sim / Não" (já marcada com a resposta de antes da posição); o "não" fica guardado (`master: false`) e a
    contagem sem resposta é a de antes da pergunta (pendente).
  - (b2'') **o que já foi contado sem a resposta** — o dono: "alguma coisa melhor pros estoquistas, de informar se de repente a
    posição toda tem caixa master ou não, pra não ter que refazer de novo item por item". Uma lista "🗃️ Caixa master pendente"
    por posição: "nada aqui é caixa master" num toque; nas outras, Sim ou Não por produto, sem recontar. É a tela
    `/localizacao-caixas` (no "opções" do celular, logo depois da 📦 Separar), com as duas empresas do galpão; fora a área de
    defeito. O Sim pede as peças por caixa (já com a última conhecida do produto; o total fecha em caixas inteiras). Só a
    resposta muda: a quantidade, quem contou e quando ficam (não é uma contagem). A resposta vale só pro que a lista mostrou: contado
    de novo, mexido ou já respondido depois que ela abriu, a tela diz e traz a lista nova. (06/12) A posição é um cartão com os
    produtos dela dentro, e o "Nenhum dos N é caixa master" fica no pé dele, só com 2 ou mais produtos (com 1, é o Não dele — o
    dono: "Qual a diferença pro botão não, pro nada aqui é master?"); a tela ganhou o 🗃️ (o 📦 é da Separar). Errou a resposta
    (o "Não" que era Sim, ou as peças por caixa)? Corrige pelo ✏️ Total do 📍 Mapeamento, que traz a resposta de antes. O voltar
    do celular fecha o Sim aberto (as peças por caixa), em vez de sair da tela; e o "opções" do menu fecha com o toque fora dele.
  - Depois: **o código da caixa** — o dono: "o ideal era ter também um EAN na caixa master que já dissesse o produto e a
    quantidade". É o DUN-14 (GTIN-14) da caixa de embarque: o Bling tem o "GTIN/EAN da embalagem" (o índice de códigos já lê);
    pra caixa sem código, uma etiqueta nossa (produto + quantidade).
    **10/12 — medido com produtos de verdade (a rota `/debug-produto-cru/<SKU>?tudo=1`):** o `gtinEmbalagem` da API NÃO é a caixa,
    é o "GTIN/EAN tributário" da tela (o dono trocou só ele e a API devolveu o novo nele) — o código da unidade pro imposto, que
    vai na NF-e; o dono: "a gente sempre cadastrou o GTIN/EAN e o GTIN/EAN tributário iguais". O WMS parou de ler ele como caixa
    (lib/checkout/produtos › codigosDaEmbalagem: nenhum código é da caixa, a marca e a conferência ficam prontas sem fonte). E a
    API **não devolveu o DUN** cadastrado na tela (`duns: []`), nem na variação (KJDD-L-013-PRETO, nem dentro do pai) nem em
    produto simples (KJBD-013-BRANCO) — nem com um DUN-14 válido (17898680303456, o dígito verificador certo), salvo na tela
    às 10:37. Sem o DUN pela API, a caixa sai da etiqueta nossa (produto + quantidade); um chamado no Bling pode destravar o DUN.
  - (b3) **a separação com a caixa fechada** — o dono (05/12): "a maioria dos nossos pedidos são picados pq são pra consumidor
    final. Nesse caso, acho melhor pegar 1 cxa fechada + 2 soltas mesmo … senão ele vai pegar as 5 soltas, vai ter q abrir a
    caixa fechada com 10, e no fim deixar 3 na posição das soltas"; "Mas se tivesse 20 soltas, aí pegava das 20 soltas". Ou
    seja: a solta cobre tudo → só a solta; não cobre → as caixas fechadas inteiras que couberem e a solta no resto; abrir caixa
    só no que sobrar, uma só, com a tela dizendo pra onde vão as que sobram e o botão "a caixa veio com outra quantidade".
    ✅ Primeira parte (#1147): a lista manda as 📦 caixas fechadas inteiras (a master com as peças por caixa), a solta no resto e só
    então abrir uma caixa (a posição que cobre o resto de uma vez antes); a tela diz em cada posição "📦 1 caixa fechada de 10"
    ou "📦 2 fechadas de 10 + abrir 1 e tirar 5". ✅ Segunda (06/12): a caixa aberta pela lista é fechada na hora. Com a posição
    toda pega, a tela fica na caixa (outra posição, as listas e o voltar não vão; encerrar vai) e pergunta: a caixa tinha as peças
    por caixa? Não → quantas tinha, e (o dono, 06/12: "pergunta pro estoquista confirmar se só aquela que mudou ou se todas da
    posição também mudam") se só ela ou todas as fechadas da posição. Depois, as que sobraram vão pra posição das soltas (a tela
    sugere uma de unidade solta do produto; ele bipa a etiqueta de onde deixou — estoque bom, na planta, sem outra pessoa
    contando, nunca a da caixa nem outra master do produto); sem sobra, a caixa vazia sai. Numa gravação: a posição fica com as
    fechadas que restam e a marca 📦 volta (com as peças por caixa de agora); a diferença que a caixa trouxe é um ajuste da
    posição, com o motivo no 🕘 Histórico (não é recontagem); as soltas entram como ➡️ Mover. A lista só conclui depois.

## O que o dono decidiu (com data)

- 04/12 — a lista de separação do checkout offline traz a posição EXATA de onde tirar cada produto, de forma inteligente,
  nunca aleatória: **de onde tem MENOS primeiro** ("pq aí vai livrando aquele espaço"); a caixa aberta, os produtos soltos.
- 04/12 — depois, quem separa **bipa a posição e depois o produto** ("evita q o funcionário pegue de qualquer lugar").
- 05/12 — **nunca da área de defeito**.
- 05/12 — **a lista reserva**: criada a lista, aquelas peças ficam reservadas naquelas posições — duas pessoas não vão
  atrás das mesmas peças.
- 05/12 — o fluxo do pedido (o dono): o pedido chega ao Bling "em aberto"; vira "aguardando" ou "atendido" quando a NF é
  gerada (automática, se não der erro de endereço, IE, situação fiscal…); o Bling dá a baixa do estoque quando a NF é
  validada; o checkout offline só mostra pro estoquista o que está **atendido**. Ou seja: quando a peça é separada, o
  Bling JÁ baixou — o WMS só registra de que posição ela saiu. **A separação não mexe no Bling.**
- 05/12 — caixa master: "coloca opção caixa master fechada" na contagem — os estoquistas marcam no inventário destas
  semanas (ou alguém passa posição por posição depois).
- 06/12 — **fechar a lista devolve o que faltou** (✅ feito): "a lista pode permanecer se já tiver 1 item bipado … pq já vai ter
  dado baixa no WMS. Mas aí, se o funcionário quiser fechar aquela lista, o que não foi bipado tem que sair e ir pro espaço dos
  itens que virão entrar numa nova lista a ser ainda criada". O porquê: "novos itens pode ser que já estejam na mesma posição
  da lista anterior, assim ele passa só 1 vez no local pra pegar". Antes, o pedido de uma lista encerrada não entrava em
  outra; agora o que não foi bipado dela vai junto na próxima lista criada (do mesmo marketplace, só dos pedidos que ainda
  estão na fila), e o que ficou sem posição no WMS não volta (pega pelo local do Bling).
- 07/12 — **o fora do WMS se conta na posição e se separa pela lista**: "Se tiver sem WMS, manda o funcionário informar e só
  depois libera. Pq afinal ele vai ter q ir à posicao e pegar certo? Então já faca ele ao menos informar o q tem ali"; e "ele vai
  contar, informar a posição. aí DEPOIS ele vai pegar e bipar a separação WMS … primeiro ele conta tudo, e só depois separa
  retirando as peças". Na tela de separar, o produto sem posição contada (com SKU e quantidade inteira) tem o 📍 Contar e
  separar: a etiqueta da posição onde ele está, quantas peças dele tem ali (todas — a contagem do 📍 Mapeamento, a mesma rota) e a
  lista manda separar dali (`lib/galpao-separacao` › realocar), bipando como o resto. A lista só fecha com ele contado e separado
  (a quantidade quebrada e o sem SKU continuam como antes), e encerrada, o que dele faltou volta na próxima — muda o "não volta"
  de 06/12. A 📦 caixa master não é perguntada nessa contagem: a posição cai na ⏳ Caixa master pendente.
- 07/12 — **o 📍 Pela posição dentro do checkout**: "se eu clico na 3a opção PELA POSIÇÃO, meio q abre OUTRA página. deveria
  ficar tudo visível ali mesmo, sem levar pra outra URL"; "o ideal é q no checkout offline, qdo clicasse lá em SEPARAR, mostrasse
  Pela Posição de primeira também, q ele fosse tb o 1o dos botões". O 📋 Separar do checkout abre a gaveta na aba 📍 Pela posição
  (a primeira), com a tela de separar de verdade num quadro (`painel-separacao-wms.js` › verSepPos; a tela se vê num quadro e
  some com a barra do WMS). O 📦 Por produto e o 🧾 Por pedido continuam a consulta.
- 07/12 — **a trava do checkout: só finaliza o pedido separado pelo WMS**: "o ideal é vincular uma coisa a outra. Não se libera
  pedido sem q o produto do pedido tenha sido separado seguindo o wms separação". Com o WMS ligado, o finalizar do checkout
  pergunta antes de imprimir a etiqueta e a finalização confere de novo no servidor (`lib/galpao-separacao` ›
  separacaoDoPedido): cada produto do pedido pego pelas listas — as peças iguais servem a quem precisa, e as dos finalizados
  saíram com eles; a quantidade quebrada e o sem SKU, não. Fora da trava: o pedido que já estava na fila quando ela chegou, o
  Full do ML e o liberado pelo admin, com o motivo (a saída escolhida: só admin). Travado: o quadro diz o que falta e manda pro
  📍 Pela posição. (v124, revisão de 08/12) O que o pedido precisa é o de AGORA (o cache dele): o pedido que mudou depois da
  lista trava com "o pedido mudou", e a próxima lista leva a diferença (com o EAN do pedido). A peça a mais não sai das que foram
  separadas pros outros pedidos do mesmo produto, nem sobrando: só a lista da diferença libera (Codex #1188) — e, com ela criada, o
  pedido que cresceu espera a diferença ser separada (não usa as peças que os outros pedidos do grupo ainda precisam) — (v126) só no
  produto que cresceu; a linha quebrada (outro pedido com metro) não se compara; a lista de antes de um pedido que tem a lista da
  diferença não se cancela (encerra: o que não foi bipado volta na próxima). Duas encerradas
  do mesmo pedido (a dele e a da diferença) não somam a precisão dele: vale a maior.
  📝 Anotado (Codex #1188, 08/12): o pedido que **diminuiu** depois da lista continua precisando do que a lista guardou, como
  antes da v124. Deixar ele finalizar com menos pede saber o que cada finalizado levou de fato — a conta do grupo, a sobra das
  encerradas, a aprovação do estoque e o reabrir teriam que usar isso juntos (três rodadas do Codex mostraram os furos de fazer
  pela metade). Fica pra quando aparecer o caso.
- 07/12 — **a lista aberta em colunas**: o dono, com um desenho: "fica mais inteligente, visualmente mais fácil de entender, uma
  vez que então agora há uma coluna de Separar e outra de Bipado". As colunas Produto · Separar · Bipado; a posição é o título do
  grupo dos produtos dela (riscada quando tudo dela saiu) e o fora do WMS fica no grupo "Sem posição no WMS", no fim, com o
  **📍 Cadastrar posição** (era o "Contar e separar" — "O botão amarelo é pra erro ou produto sem Posição no wms … Sem Posição:
  cadastrar"). Os números dos pedidos vão pro rodapé ("e se eu tiver 60 pedidos no dia, 100 pedidos? … no rodapé da lista").
- 11/12 — **o que já foi contado, por empresa, só pro admin** — o dono, "Dá pra saber qtos sku foram contados, unidades até
  agora, só da GOOD. E da outra empresa tb só Girassol?" e "Deixa esse número de sku, quantos itens já contados, pra admin só ver". No
  📊 Todo o estoque do 📍 Mapeamento, a página do admin mostra embaixo do "N produtos contados" o "📊 Contado (fora a área de
  defeito):" e uma linha por empresa ("GOOD: X SKUs · Y un."); a vizinha que não carregou é dita ("não carregou"), nunca um número a
  menos calado. Quem
  não é admin não vê (a rota diz, como no ✅ Aprovar dos atalhos). (inventario-galpao › resumoEmpresas.)

- 13/12 — **o volume e o custo em cada quadrinho da rua, e o total embaixo** — o dono, com o print dos prédios da Rua D ("14 SKUs ·
  1959 un. · ⚖️ 465 kg"): "Tenta adicionar tb em cada predio o volume total e o custo das mercadorias nele de tro de cada
  quadrinho. Lembrando, custo só o admin consegue ver!"; e: "embaixo, qdo eu seleciona tipo rua q sao mais de 1 predio, coloca
  embaixo um somatório total de tudo q está selecionado de prédios, volume, unidades skus, custo etc... Pra dar uma visao mais
  geral e facil de quem vê". ✅ No 🗺️ Mapa do 📍 Mapeamento, tocar na rua: cada quadrinho com "N SKUs · N un.", o ⚖️ peso, o 📦
  volume e o 💰 custo do prédio — curtos ("+ ?" = tem produto ali sem a medida ou sem o custo; o prédio aberto e o total dizem
  quantos) — e, embaixo dos quadrinhos, o **Total**: quantos prédios (e quantos com estoque), os SKUs diferentes, as unidades, o
  peso, o volume e o custo de tudo. O custo só aparece pra sessão de admin (o servidor não manda pros outros).
  (inventario-galpao › vistaGrupo.)
- 13/12 — **a tela de 📊 Relatórios** (o passo 10) — o dono: "Tem parte de relatório? Pra usar pra isso, ver qtas unidades alguns
  prédios, todos de uma rua, todo galpao, mapa de onde as caixas q mais saem e caminho q o estoquista mais percorre, volume de um
  ou mais prédios, da rua roda, do galpao ou 2 ruas etc, mm coisa pra dizer unidades , volumes, custo etc enfim, pense td q da pra
  bolar e entregar de relatorio e dados e apresentar nessa tela de relatórios. Se é q talvez ja tenha, aí me diz só onde está.
  Senao, bora criar." Hoje os números estão espalhados (o prédio e a rua no 🗺️ Mapa; o galpão todo, por empresa, no 📦 Todo o
  estoque; os pedidos por canal e a curva A no 📊 Relatório do checkout) e não dá pra escolher livre. O plano, um PR por parte:
  - ✅ (10a, 13/12) **o estoque por seleção**: a tela **📊 Relatórios** (`<prefixo>/galpao-relatorios`; no menu do WMS, o 📊). Marca-se
    o 🏭 galpão todo, uma rua (ou várias) pelas teclas das ruas, ou prédios soltos no mapa (o do 🏷️ Endereços: o lado, a rua
    inteira, o prédio); a tela soma o que está contado ali — prédios (e quantos com estoque), posições (com estoque e livres),
    SKUs diferentes, unidades, peso, volume e custo — e quebra por rua, por prédio, por produto e por empresa, com a ordem no
    título da coluna e a ⬇️ planilha (.csv) do que estiver aberto, com todas as linhas.
    Abre no galpão todo, por rua; o que foi marcado fica lembrado no aparelho. No notebook o resultado fica ao lado do mapa; no
    celular, embaixo — e, com o mapa aberto (comprido), um pé na beira de baixo da tela diz o total do que está marcado e, no toque,
    fecha o mapa e mostra o resultado. As contas são as do 🗺️ Mapa (o que não se sabe fica "—", nunca zero).
    O que eu decidi (o dono muda se quiser): **só o admin vê a tela** (ela soma o galpão inteiro e o custo — a regra de 11/12,
    "pra admin só ver"; o estoquista nem recebe o link); **a área de defeito entra no total** do que foi marcado e é dita à
    parte, numa linha (o total diz tudo o que está nos prédios; nada escondido); o contado em prédio que não está mais na planta
    não dá pra marcar — fica fora, e a tela avisa.
    (lib/checkout/painel/relatorio-estoque-galpao, relatorios-galpao; lib/checkout/rotas-galpao-relatorios.)
    No menu do notebook o 📊 é só o ícone, colado na ⚙️ (sem o tracinho entre os dois), e a barra do admin ficou do tamanho que
    tinha: medida no Chromium em todas as telas do WMS, a 1366, 1600 e 1920 px — nenhum alto de tela cresceu e nenhuma barra que
    cabia passou a rolar; a do estoquista não mudou 1 px.
    **Visto no caminho (anotado, não entrou neste PR):** (1) a barra do ADMIN já não cabia inteira nas telas de coluna estreita
    (📦 Separar, 🗃️ Caixa master pendente, 🔖 Caixas com código; e 🔓 Logins abertos a partir de 1600 px): ela rola de lado e o
    🚪 Sair fica escondido no fim — é de antes do 📊 (que não piorou: ±1 px) e pede um conserto só dela; (2) o prédio da tabela
    ainda não abre no 📍 Mapeamento: o `?pos=` de lá abre POSIÇÃO (um prédio daria "não está cadastrado") — fica pra quando o
    Mapeamento aceitar o prédio no endereço (vai servir também ao 10b, pra abrir o prédio que mais sai).
  - ✅ (10b, 13/12) **o que mais sai** — a 2ª aba da tela 📊 Relatórios (🔥 O que mais sai; `?r=saidas` abre direto nela). O dono:
    "mapa de onde as caixas q mais saem". As saídas são as separações do WMS (as linhas `separacao` do 🕘 Histórico de cada
    empresa — existem desde 05/12), das DUAS empresas do galpão, no período escolhido (hoje, 7, 15, 30 dias ou tudo), contadas por
    **vezes** (quantas vezes alguém foi buscar) ou por **unidades**:
    · o **mapa de calor**: cada prédio da planta com a cor do quanto sai dele (5 tons, o mais forte é o que mais sai) e o
      número; o toque num prédio ou na letra da rua mostra só o dali (de novo, volta o galpão todo);
    · os números (saídas, unidades, produtos, posições, listas, a média e o pico por dia) e as barrinhas por dia (o período de
      mais de 62 dias junta dias seguidos por barra — o pé diz de quantos —, e o que pega mais de um ano leva o ano nos dias);
    · a **curva ABC** dos produtos (os que fazem os primeiros 80% são A; até 95%, B; o resto, C) e a tabela por produto (a
      classe, de onde ele sai), por posição, por prédio e por rua, com a ordem no título da coluna e a ⬇️ planilha;
    · **os que mais saem e estão guardados longe** (a entrada do passo 6): o produto da classe A cujo PRÉDIO de onde ele mais sai
      (a soma das posições dele ali — Codex #1287: quatro saídas de cada uma de duas posições do D-21 são mais que cinco de uma
      do D-01) fica **no fundo da rua** — da metade pra trás, contando da entrada (o 1º prédio de cada lado é o da entrada; o
      comprimento da rua é o do lado mais comprido, porque dois prédios frente a frente estão na mesma altura dela; rua de menos
      de 4 prédios de comprimento não tem "fundo") — é dito embaixo da curva e marcado na tabela e na planilha (que traz também o
      prédio de onde mais sai). Com uma rua ou um prédio filtrado, a conta é só do que saiu dali.
    O que faltou é dito: a outra empresa que não carregou, o período que começa antes do que o relatório leu do histórico
    (`completo: false` — e nas barrinhas o dia que não foi lido inteiro sai apagado ou riscado, nunca como "nenhuma saída"), a
    linha do histórico sem posição ou sem quantidade (fora da conta, contada), o que saiu de posição que não está mais na planta
    (conta no total, fora do mapa). A série dos dias nunca corta um dia que tem saída (Codex #1287: o "tudo" de mais de um ano
    perdia os dias mais novos): a soma dela é sempre a das saídas. O nome de quem separou não vai pra tela (fica pro 10c, por
    pessoa).
    O que eu decidi (o dono muda se quiser): **o "fundo da rua" é da metade pra trás** (não sei onde fica a bancada de embalagem
    em relação a cada rua — a regra só usa a entrada da rua, que a planta desenha); **a classe ABC é a do galpão todo** mesmo
    com uma rua ou um prédio filtrado; **o período padrão são 30 dias**.
    Anotado pra depois (não entrou): a cobertura (quantos dias de estoque o que mais sai ainda tem) — fica pro 10d, com o parado.
    (lib/galpao-saidas, lib/galpao-historico › varrer, lib/checkout/rotas-galpao-relatorios › /galpao-relatorios-saidas,
    lib/checkout/painel/relatorio-saidas-galpao, relatorios-galpao.)
  - ✅ (10c, 13/12) **o caminho do estoquista** — a 3ª aba da tela 📊 Relatórios (🚶 O caminho; `?r=caminho` abre direto nela). O
    dono: "caminho q o estoquista mais percorre". O que o WMS sabe do caminho é a **ordem dos bipes** (as mesmas linhas `separacao`
    do 🕘 Histórico das DUAS empresas, com quem separou e de que lista):
    · uma **viagem** = os bipes seguidos da mesma pessoa na mesma lista (ou sem lista), na ordem da hora; mais de 30 minutos entre um
      bipe e o seguinte, começa outra (a pessoa foi fazer outra coisa); o **caminho** dela são as ruas na ordem ("A → B → A");
    · o **mapa das passagens**: a matriz das ruas da planta — a linha é de onde a pessoa saiu, a coluna pra onde foi, a casa quantas
      vezes (no tom do quanto); o toque numa casa mostra só as viagens que fizeram aquela passagem, o toque na letra as que passaram
      naquela rua; e **quem**: todas as pessoas ou uma (vale pra tudo, o mapa também);
    · os números (viagens, bipes, unidades, ruas por viagem, trocas de rua, **voltas** — a viagem que entrou de novo numa rua em que
      já tinha passado, o vai e volta), a frase do que mais se repete (o caminho mais feito, a passagem mais feita, quantas viagens
      voltaram) e as tabelas: por passagem, por caminho, por rua (as visitas, onde as viagens começam e terminam), por pessoa e
      viagem por viagem (a hora, quem, o caminho, o tempo entre o 1º e o último bipe), com a ordem e a ⬇️ planilha.
    O que faltou é dito (a outra empresa que não carregou, o período que começa antes do que foi lido, a linha que não dá pra pôr no
    caminho — contada —, a rua que não está mais na planta). Só admin: aqui o nome de quem separou VAI (é o assunto do relatório); a
    rota das saídas continua sem ele.
    **O que o relatório NÃO diz — e por quê:** distância. A planta não tem metro nem o lugar de uma rua em relação à outra, e o WMS não
    sabe de onde a pessoa veio antes do 1º bipe nem pra onde foi depois do último (a bancada de embalagem): só a ordem das ruas é
    fato. Também não entrou "bipes por hora" por pessoa: listas diferentes não se comparam (anotado; o dono pede se quiser).
    O que eu decidi (o dono muda se quiser): **a pausa de 30 minutos** fecha a viagem; **a pessoa é o nome do login** (o mesmo nome nas
    duas empresas é a mesma pessoa; a viagem leva a empresa do histórico do 1º bipe); o "recuo" dentro da rua (voltar pra trás no
    mesmo corredor) NÃO é contado — entrar por um lado e sair pelo outro é caminho bom, e a conta acusaria errado.
    (lib/galpao-caminho, lib/checkout/rotas-galpao-relatorios › /galpao-relatorios-caminho, lib/checkout/painel/relatorio-caminho-galpao,
    relatorios-galpao.)
  - ✅ (13/12) **o mapa na PLANTA do galpão** — o dono, com o print do mapa de calor do 🔥 (as ruas em fileiras, uma embaixo da
    outra): "Aqui me da um mapinha igual da planta pra ficar.facil tb d entender." O mapa de calor do 🔥 e o de marcar prédios do 📦
    abrem desenhados como a planta (o desenho dos 🏷️ Endereços e do 📍 Mapeamento — `planta-galpao.html`): o **mapinha**, o galpão
    INTEIRO na largura do quadro (no celular, ~320 × 265 px; no notebook, ao lado do resultado), cada prédio no lugar dele com o tom
    do quanto sai (ou cheio, se marcado), e a letra de cada rua. O toque é o mesmo das fileiras (o prédio, a rua). "🗺️ planta | ☰
    ruas" troca pelas fileiras de antes; o − + ⤢ e a pinça dos dedos aumentam (aí rola de lado) — as duas escolhas ficam no aparelho.
    · As letras do desenho não se leem nesse tamanho: ele entra só como FUNDO e os botões são feitos pela tela, com a letra no
      tamanho da TELA. Só se escreve o que CABE: no celular, o valor (o número do prédio está no título e no resultado); com mais
      tamanho, o número do prédio em cima e o valor embaixo; o valor que não cabe fica sem número (a cor diz) — nunca cortado.
    · O prédio do desenho que o painel tirou da planta sai riscado (sem toque); o que ele acrescentou e ainda não foi desenhado
      vai numa fila embaixo, com o mesmo toque.
    · UM desenho só na página: ele vai pra dentro do relatório aberto. No meio da pinça os botões ficam (trocar o que está debaixo
      do dedo solta o gesto); são refeitos quando os dedos saem.
    O 🚶 ganhou o desenho dele no PR seguinte (o item abaixo: as setas de uma rua pra outra). Anotado: no celular de 320 px o número de 3 algarismos não cabe no prédio do salão (fica só a cor) — o zoom mostra.
    (lib/checkout/painel/relatorio-planta-galpao, `pintaPlanta` de relatorio-saidas-galpao e de relatorio-estoque-galpao,
    relatorios-galpao.)
  - ✅ (13/12) **o caminho desenhado na planta** — no 🚶 o desenho da planta leva as SETAS de uma rua pra outra (as mesmas passagens,
    com o mesmo número, tom e título das casas do quadro): saem da beira do nome de uma rua e chegam, com a ponta, na beira do da
    outra, entortando pro lado esquerdo de quem vai (a ida e a volta não ficam uma em cima da outra); mais grossa e mais forte =
    mais vezes; o número da seta é o BOTÃO dela. O lugar dele: no meio da curva; se ali cobre o nome de uma rua ou outro número,
    mais pra um lado da curva e, não achando, em volta dela (o mais perto, o lado de fora primeiro). NUNCA em cima do nome de uma rua
    (o nome sumiria e o toque ali escolheria a passagem — Codex #1290: no celular o "12" da L → N cobria o M) nem fora da moldura
    (sairia cortado); sem lugar nenhum, a seta fica sem o número (ele está no quadro e na tabela).
    · Quais: sem lugar escolhido, as 12 MAIS FEITAS (todas juntas viram um novelo — o quadro e a tabela têm todas); o toque na
      letra de uma rua, ou num prédio dela, mostra TODAS as dela (chegando e saindo) e acende os prédios dela; o toque no número
      de uma seta mostra só as viagens daquela passagem (ela fica branca; as outras continuam no desenho).
    · A legenda diz o que está desenhado ("as 12 mais feitas, de 31 — toque numa rua pra ver todas as dela") e o que ficou DE
      FORA: a passagem de/pra uma rua que não está no desenho é contada e dita (só no quadro e na tabela).
    · "🗺️ planta | ▦ quadro" troca pelo quadro das passagens de antes — a mesma escolha lembrada do 🔥 e do 📦.
    · O prédio que o painel acrescentou e ainda não está no desenho (a fila embaixo dele) leva o MESMO toque dos do desenho: a rua
      dele (Codex #1290: levava o código, e o 🚶 filtrava uma "rua A-23" que não existe).
    (`setasHtml` de lib/checkout/painel/relatorio-planta-galpao, `pintaPlanta` e `legendaPlanta` de relatorio-caminho-galpao,
    relatorios-galpao.)
  - ✅ (10d, 13/12) **o parado e o espaço** — a 4ª aba da tela 📊 Relatórios (🧊 Parado e espaço; `?r=parado` abre direto nela).
    As teclas do prazo são "7 15 30 60 90 dias sem sair" (só o número: cabem numa linha do celular); o livre é 🟩.
    Junta o estoque contado, a planta e as saídas da separação (as mesmas do 🔥, lidas duas vezes: desde o começo e os últimos 30
    dias). Quatro olhares, cada um uma aba da tabela, com a ⬇️ planilha:
    · 🧊 PARADO: o produto com estoque e sem saída há 7, 15, 30, 60 ou 90 dias ou mais — as peças, as posições, o custo parado (o
      produto sem custo fica fora da soma e é contado ao lado) e a última saída. As saídas só existem desde 05/12/2026: o prazo
      que o registro ainda não alcança fica APAGADO (com o porquê) e vale o maior que ele alcança; o que nunca saiu aparece como
      "15+ dias" (de antes do registro não se sabe). Com menos de 7 dias de registro o parado NÃO SE SABE: "—" e o porquê, sem a
      aba, e o mapa não diz "nada parado" (pinta o livre).
    · 🧩 ESPALHADO: o produto em 3 posições ou mais — quantas, em quantos prédios e ruas, e qual é a menor (a entrada do 8b: juntar).
    · ⏳ COBERTURA: do que saiu na janela, pra quantos dias o estoque dá no ritmo dela (o estoque ÷ a saída por dia — sem conta de
      reposição); a janela vai do começo do registro (ou dos 30 dias) até hoje e é dita; dar pra 7 dias ou menos é "acabando".
    · 🟩 LIVRE: as posições da planta sem estoque — por rua, por prédio e uma a uma (com o nível e se é porta-palete ou estante).
    O mapa (na planta ou em fileiras) pinta as peças paradas ou as posições livres de cada prédio; o toque numa rua ou num prédio
    mostra só o dali (as peças, as posições e o custo de DENTRO; o espalhado e a cobertura continuam do produto inteiro) — o mapa
    continua o galpão todo. A área de defeito fica de fora (não é estoque de venda, e posição dela não é espaço livre) e é dita;
    o mesmo SKU nas duas empresas são dois produtos. O prazo, o que o mapa pinta, a aba e a ordem ficam lembrados no aparelho (o
    filtro, não). Não carregou (basta uma das duas leituras) → nenhum número e o Tentar de novo; o 🔄 dele lê também o estoque e
    a planta. (lib/checkout/painel/relatorio-parado-galpao, relatorios-galpao.)
    O que não se sabe (Codex #1291): sem o estoque contado da outra empresa, o LIVRE não se sabe (a posição dela pareceria vazia) —
    "—", sem as abas do livre, a tecla apagada e o mapa no parado; com o histórico das saídas lido só em parte na janela (uma
    empresa lida de mais longe que a outra), a COBERTURA não se sabe (as quantidades não são do mesmo período); as posições
    paradas são as distintas (dois parados na mesma posição são uma).
  - ✅ (13/12) **o que tem no prédio** — o dono, com o print da quebra por prédio do 📦: "Relaciona o nome e o q tem d produtos
    nesses lugares, qtdade, volume, etc pra nao precisar sair da tela e ter q.consultar em outro lugar". No 📦 Estoque, por prédio,
    o prédio com estoque é um botão: abre os produtos dele — a foto pequena, o nome, o SKU e a empresa, as unidades, o peso, o volume
    e o custo (o que não se sabe não aparece) e as posições dele no prédio (🛠️ a de área de defeito; a que saiu da planta, dita).
    No notebook o detalhe abre AO LADO (no quadro do mapa, que gruda na tela); no celular, na linha de baixo do prédio. De novo, o ✕,
    outra aba, desmarcar o prédio ou ele ficar vazio: fecha; não fica lembrado. (relatorio-estoque-galpao › predioDetalhe,
    detalheHtml; relatorios-galpao.)
  - ✅ (13/12) **o 🚶 mostra quem não troca de rua** — o dono, com os prints do Lucas e do Adriano: "Pq no lucas nao tem mostrando o
    caminho?" / "Fala 3 viagens mas só mostra 1 caminho". A seta é a TROCA de rua: a viagem que fica numa rua só não tinha nada no
    desenho. Agora o prédio onde as viagens pararam fica VERDE (mais forte = mais viagens pararam ali; o laranja continua das setas),
    o título dele diz quantas, e a legenda diz "nenhuma troca de rua neste período" e o que é o verde. O desenho é o da pessoa
    escolhida (o lugar escolhido não mexe nele). (relatorio-caminho-galpao › noPredio, pintaPlanta, legendaPlanta.)
    ✅ (13/12) o 📦 Estoque tinha o mesmo ponto do livre sem o estoque da outra empresa: sem ele, as posições dizem "N% com
      estoque da Girassol" e não contam "livres" (a posição da outra pareceria livre) — como na escolha de uma empresa só.
  - ✅ (13/12) **escolher a empresa** — o dono: "Parte relatorio, pro admin, deixa eu escolher girassol, good uma d cada vez ou ver
    ambas." No galpão dividido, ao lado das abas, as teclas "as duas · Girassol · GOOD" (a escolhida fica lembrada no aparelho) valem
    pros quatro relatórios; o título diz "· só GOOD" e a planilha leva o nome dela. No galpão de uma empresa só, as teclas não aparecem.
    · 📦 Estoque: só o estoque contado dela (os números, a tabela, o que tem no prédio). As posições dizem "N% com estoque da GOOD" e
      NÃO "livres" — a posição sem o estoque dela pode ter o da outra.
    · 🔥 O que mais sai: só as saídas dela. As listas e as saídas por dia (as barrinhas) são das duas juntas — a rota não separa —:
      com uma só, saem, e a nota diz por quê (número das duas não aparece como se fosse de uma).
    · 🚶 O caminho: só as viagens dela (a pessoa escolhida que não tem viagem dela deixa de estar escolhida) — refeitas pelo servidor só
      com os bipes dela (Codex #1297: a mesma pessoa na mesma lista bipando produto das duas empresas é uma viagem só, que leva a
      empresa do 1º bipe; filtrar essas viagens punha os bipes da outra na escolhida).
    · 🧊 Parado e espaço: o parado, o espalhado e a cobertura só dos produtos dela; o LIVRE continua o do galpão (é espaço: a posição
      com o estoque da outra não está livre).
    · A escolhida que não carregou (a outra empresa fora do ar) diz "O estoque contado da GOOD não carregou…" — não vira zero.
    · Trocar de empresa limpa os filtros (a rua, o prédio, a pessoa, o prédio aberto): o de antes pode não existir na outra.
    (relatorio-estoque-galpao › empresasDoGalpao, empresaDe, daEmpresa, empresasHtml; relatorio-parado-galpao › `empresa`;
    relatorios-galpao.)
  O custo, em todos, só pro admin.
- 25/12 — **quem manda na localização é o WMS; o Bling é espelho**: "o WMS mandando e sendo o orientador pra todo resto, checkout,
  separação, guarda de produto etc, aí OK. O Bling fica espelhado, mas é só segundo plano". O campo do Bling corta em 50 letras
  ("…/+9"): nenhuma tela usa o texto dele no lugar das posições do WMS.
- 25/12 — **a movimentação do WMS não se liga ao DRE**: "o custo da mercadoria (CMV) é etapa futura, combinada com a conversa do DRE".

## Passos 1+2 — o desenho

**A lista** (uma "onda"): quem cria escolhe o filtro de marketplace, como hoje; entram os pedidos que a separação de hoje
mostra (no manifesto, não conferidos, com etiqueta) e que **não estão em outra lista aberta**. O kit vira os componentes,
como hoje. Uma linha por produto, com a quantidade somada.

**De onde tirar** (por produto): as posições contadas DA EMPRESA (cada empresa separa o que é dela, na contagem dela), fora
a área de defeito e as marcadas "não tem aqui", menos o que outras listas abertas reservaram; da que tem menos pra que tem
mais (empate: a ordem do endereço; desde o passo 3b, a unidade solta antes da 📦 caixa master; desde 17/12 — passo 6f3 do
docs/NORTE-ESTOQUE-INTELIGENTE.md —, a 🏠 casa fixada pelo admin antes das outras do mesmo tipo); vai pegando até completar. O que não couber fica "sem posição": a lista mostra o local
do Bling, como hoje — o inventário ainda está acontecendo, e produto não contado não pode travar a separação.

**A reserva** é o que as listas abertas ainda não pegaram, posição por posição. A lista fecha quando tudo foi pego (ou dado
como "não tem aqui"); quem não vai terminar **encerra** (o que faltou fica "não separado" e deixa de estar reservado).
**Cancelar** só a lista em que nada foi pego. O pedido entra numa lista uma vez só (o de uma lista que não foi cancelada
não entra em outra, mesmo concluída): ele continua na fila do checkout até ser conferido, e listar de novo mandaria
separar outra vez o que já saiu da posição.

**O bipe**: a posição, depois o produto, e a quantidade. Só vale posição que está na linha daquele produto (outra é
recusada — a lista é que diz de onde). A peça sai da posição como uma **contagem daquela posição** (`lib/galpao-estoque`,
tipo `separacao`): o que tinha menos o que saiu, com a foto do Bling da hora e o 🕘 Histórico. Ela NÃO entra no ↩️
Desfazer (desfazer só a contagem devolveria a peça com a lista contando ela como pega): a correção de um bipe errado é
contar a posição de novo — o desfazer pela própria lista fica pra depois.
Por que contagem e não "saída": a aprovação compara o contado com o Bling DA HORA DA CONTAGEM; uma saída que não
renova essa foto faria a aprovação lançar de novo, no Bling, uma baixa que a NF já deu. Como contagem nova, a conta da
aprovação continua certa sem mudar uma linha dela (o pedido ainda na fila do checkout deixa o produto pra conferir um a
um, como já é). O envio da tela tem o código dela (a resposta perdida, mandada de novo, não tira duas vezes — o mesmo
mecanismo do ➡️ Mover, #1135).

**"Não tem aqui"**: o que faltava pegar naquela posição vai pra próxima (a mesma regra), e a posição fica marcada pra
recontar — sai da conta de onde tirar até alguém contar de novo.

**Entrega**: (a) as peças — o `separar` da contagem e as listas (`lib/galpao-separacao`: de onde tirar, a reserva, o bipe,
"não tem aqui", cancelar e encerrar), com testes; (b) as rotas e as telas — a lista no painel com as posições e a tela de
separar no celular (bipar a posição, o produto, "não tem aqui").
(b1) as rotas (`lib/checkout/rotas-galpao-separacao`): a lista nasce dos pedidos da separação de hoje (o filtro de
marketplace); o bipe recebe a etiqueta da posição e o produto LIDOS (o SKU dele ou um EAN dele — o do pedido ou um do
índice do catálogo: o EAN só confirma o produto que a lista mandou pegar); a posição que está com outra pessoa no 📍
Mapeamento recusa até quem separa confirmar que tira ela; depois de cada peça, a foto do Bling daquela contagem e — só
quando a posição fica sem o produto — a localização no Bling (a cada peça seria uma gravação à toa). A AMB (WMS desligado)
responde "desligado" também aqui.
(b2) as telas (`lib/checkout/painel/separar`, em `/separar`, e o 📍 Pela posição na gaveta da 📋 Lista de Separação do
painel, só com o WMS ligado): criar a lista (o filtro de marketplace de hoje) e abrir uma; a lista na ordem de andar, cada
produto com as posições e o que já foi; o bipe — a etiqueta da posição (o servidor diz qual é), o produto (o SKU ou o EAN;
um só produto na posição vai pro servidor conferir; vários sem bater, "É este" depois de bipar), a quantidade (já vem o
que a lista manda tirar ali) e ✓ Tirar; a posição com outra pessoa pergunta antes; "não tem aqui"; encerrar e cancelar. A
câmera do celular é a do Mapeamento. No menu do WMS: no "opções" do celular de toda tela (o dono: "pode colocar no dropdown do
layout no celular"); na barra da tela larga, só nela mesma (a barra das outras telas fica como estava).
(b2, 06/12) **cada peça bipada** — o dono: "exigir que o estoquista bipe 5x. Ao invés de deixar ele digitar o número 5 … Na
preguiça ou pra ser mais rápido às vezes ele só digita a quantidade bipando um item, e acaba errando". Sem a quantidade digitada
e sem o "É este": cada bipe do produto (o SKU, o EAN do pedido ou um do catálogo) conta uma peça; o da 📦 caixa (a chave marcada
`emb` no índice do catálogo — ✅ #1151; 10/12: o "GTIN da embalagem" da API era o GTIN tributário, que é da peça — sem fonte do
código da caixa até o DUN, veja acima) conta as peças por
caixa da posição ("Se ler da caixa, sucesso. Senão, vai ter que
bipar as 10 vezes o código EAN do produto"); a tela mostra o "k/N" e o ×N do lado do SKU, como a conferência do checkout ("fica
mais fácil pro estoquista associar"), com a caixa em destaque, e no último bipe a peça sai sozinha. "Não tem aqui" tira o que já foi bipado e manda o resto pra outra posição. Os campos de bipar não chamam o teclado do
celular sozinhos. A lista que termina: "✅ Separação concluída com sucesso" e o OK; a concluída e o produto todo tirado ganham
a borda verde. O verde é só o que o servidor confirmou: o produto todo bipado e ainda sem a confirmação fica laranja, e
o que ficou sem resposta diz no card "toque em ↻ Enviar de novo" (o dono: "o card tá verde, o estoquista vai pensar que tá tudo
OK"; "não pode ficar verde em erro"). O botão do produto é o "✓ Separar" ("Muda a palavra Tirar pra Separar"). E o sem
resposta trava a lista até ter resposta: outra posição, outro produto, as listas, encerrar e cancelar esperam o ↻ Enviar de novo
(o dono: "obrigar o estoquista a tratar e finalizar esse problema antes de deixar seguir pra outra separação").
A lista aberta, por posição (06/12, o dono: "Faz ficar separação por ordem de posição. Todos primeiro de uma mesma posição, aí
entra a próxima"): uma linha por produto em cada posição, na ordem de andar, com o quanto separar num quadrado laranja e a
posição embaixo dele; o "tirar" virou "separar"; o "não tem aqui" é um ! pequeno no canto do produto ("não ter aqui é exceção e
não deve ficar na cara"); e só o 📷 do campo da vez fica verde. O voltar do celular desfaz uma etapa (o dono: "não tem como só
voltar 1 etapa?"): da posição, volta pra lista; da lista, pras listas; das listas, sai da tela.

## A vida da venda no WMS (01/01/2027)

O dono: "como essas vendas no Bling já tão sendo transmitidas pro WMS, questão de contagem, se vai ser abatido certinho, como fazer se de repente a venda for cancelada antes ou
depois de um checkout, como volta pro estoque. Como fazer se a venda já tiver saído pra entregar via FLEX mas for devolvida … sem contar dobrado".

A regra: **a peça sai da contagem uma vez (no bipe da separação) e volta uma vez (no 📥 Guardar)**.

| Situação | O que acontece com a contagem |
|---|---|
| Venda normal | sai no bipe da posição; finalizar no checkout não mexe de novo |
| Cancelada antes de separar | nada saiu, nada volta |
| Cancelada com a lista de separação aberta | a lista avisa quem saiu da fila e o que não precisa mais pegar; o que for pego assim mesmo volta pela linha de baixo |
| Cancelada depois de separada, antes do checkout | entra no 🚚 A guardar como 🚫 Venda cancelada, só com as peças que foram pegas pra ela |
| Cancelada depois de conferida (o pacote aqui, ou o Flex que saiu) | fica em "📦 Canceladas depois de conferidas": guarda-se quando o pacote estiver aqui; não entra no roteiro |
| A mesma venda com NF de devolução | só uma das duas fica a guardar: a nota (é ela que a triagem conhece), descontado o que já entrou pela venda; ou a venda, quando o pacote não saiu do galpão ou já foi tudo guardado por ela. A outra sai sozinha (o admin pode trazer de volta) |
| NF de devolução de parte das peças da venda | a parte da nota fica a guardar pela nota; o resto, pela venda (em "📦 Canceladas depois de conferidas": só se o pacote chegar) |
| Uma NF de devolução de mais de uma venda | cada peça conta uma vez; a nota que também é de venda que não está no WMS fica com o resto |
| A NF de devolução é cancelada ou removida com peça já guardada | a venda volta pro A guardar sem as peças que já entraram |
| A cancelada volta a valer, e ninguém guardou nada | as peças separadas são dela: sai do A guardar |
| A cancelada volta a valer depois de guardarem peça dela | a separação de antes não vale: é separada de novo, e o que ficou fora da prateleira termina de ser guardado |
| Cancelada mais de 30 dias depois de separada | a lista dela já não existe: volta só pela NF de devolução |
| O admin libera o pedido sem separar | a contagem não baixa sozinha (ninguém disse de onde a peça saiu): o produto entra na 🔢 fila de contar |
| Devolução com NF, boa ou com defeito | a triagem do Devoluções manda (boa: posição de venda; defeito: área de defeito) |
| A nota (ou a triagem) diz o SKU do kit | vira os produtos do kit, com a quantidade multiplicada; nunca entra um kit na prateleira |
| Voltou com defeito sem NF (a venda cancelada) | quem guarda bipa a área de defeito e confirma |
| A posição contada de novo depois de a peça sair | a tela avisa: ela pode já ter voltado pra lá |

(`lib/galpao-venda-cancelada`, `lib/galpao-entradas` › lista; `scripts/teste-galpao-venda-cancelada.js` simula as situações e centenas de vendas ao acaso, e confere que a soma fecha.)

## Anotado (fora dos passos)

- O crachá da sessão (o cookie) não leva a empresa: quem limita é o caminho do cookie no navegador (#1136).
- A foto da conferência (referência da contagem) não guarda de qual depósito do Bling ela é — só pega se o depósito da
  empresa mudar na configuração (revisão do GPT, 05/12). A revisão de 08/12 repete: importa se o depósito ou a conta mudar na
  incorporação das empresas — as referências antigas teriam que ser invalidadas ou migradas de propósito.
  ✅ (12/12, revisão do Codex de 11/12) a foto guarda o depósito (rotas-galpao-local › saldoDaContagem; galpao-estoque ›
  referencia, e o aprovado em fixarReferencias), e o registro da aprovação também. Mudou o depósito da empresa: a foto de outro
  depósito não é base ("o saldo da contagem é de outro depósito do Bling … — reconte"; contra o Bling de agora, só um a um), o
  aprovado em outro depósito volta a pendente, e o Mover não junta o mesmo saldo de depósitos diferentes (misto). As de antes
  desta versão não dizem o depósito: valem como até aqui. (rotas-galpao-aprovar ›
  referenciaDe, estado.)
- **Revisão de 08/12 (o dono trouxe; antes de passo novo, estabilizar o que já está em uso)**, um PR por ponto, nesta ordem:
  ✅ (v122) o 📥 Guardar sem resposta, fechado e aberto de novo, somava outra vez (o quadro novo nascia com outro envio) ·
  ✅ (v123) duas listas diferentes tirando da mesma 📦 caixa master antes de resolver a caixa aberta — a caixa aberta é de uma
  lista só: a outra não tira o mesmo produto dali (nem caixa inteira) até ela fechar ou a lista dela ser encerrada; a tela
  dela mostra o 🔒 no produto e não conta o bipe · ✅ (v124) a trava da finalização olhando a composição do pedido da hora
  da lista (o pedido que mudou depois) — a trava confere a composição de AGORA (o cache do pedido, o kit nos componentes, só
  produto e quantidade): a mais, ou o produto que a lista não tem, trava com "o pedido mudou"; a próxima lista criada leva a
  diferença, e o que já foi separado vale; a menos, continua o da lista (anotado abaixo) · ✅ (v125) a busca pelo nome escondendo
  o produto da vizinha quando o mesmo SKU existe nas duas — agora os dois candidatos, cada um com a sua dona (como o `ambas` do
  bipe), em qualquer texto buscado. Depois deles, o carrinho de picking (passo 7).
