# 🧰 Toolbox — Girassol · GOOD · AMB (extensão única)

UMA extensão, instalada nos 3 navegadores. Na primeira vez que abrir o popup, escolha a
EMPRESA daquela instalação — os módulos passam a agir por ela.

| Navegador | Empresa | Instalação |
|---|---|---|
| Chrome | Girassol | `chrome://extensions` → Modo do desenvolvedor → **Carregar sem compactação** |
| Edge | GOOD | `edge://extensions` → Modo de desenvolvedor → **Carregar sem pacote** |
| Firefox | AMBTotal | `about:debugging` → Este Firefox → **Carregar extensão temporária** (manifest.json) — some ao fechar o navegador; recarregar leva 30s |

Pasta a carregar: `toolbox-extensao` (baixe o repositório em Code → Download ZIP).

## Módulos por empresa
- **Todas**: Respostas Rápidas ML · Sessão Shopee · Alerta Frágil (config nas opções) · NF-e Fulfillment Magalu+Shopee (config dentro do Bling — Ctrl+Alt+S força o cartão da Shopee) · Devoluções Bridge
- **Só Girassol**: Etiquetas Madeira Madeira (a GOOD encerrou o contrato lá — saiu na 2.1.36, 23/12/2026)
- **Girassol e GOOD/AMB**: Cookie Bling → importador NF Magalu Full (cartão nas instâncias GOOD/AMB). **As três (2.1.35)**: Esteira do Bling (botão flutuante em produtos.php — automática, sem cartão; exporta os produtos pros marketplaces e cuida dos preços por loja). No quadro dela, **📖 Ajuda** abre as instruções e a **conferência da tela do Bling** (diz qual peça da tela a Esteira não acha mais — pra quando o Bling mudar). **2.1.36** (pedidos da equipe): o quadro encolhe bem mais (220×110) e ROLA em vez de cortar os botões; abrir a grade minimiza o quadro; na grade, a foto do produto (a miniatura da lista do Bling), reajuste começando em R$ e vazio, o card de opções antes do "copiar", **✕ tirar origem**, **✕ cancelar tudo** e **▽ Ver a lista do Bling** (recolhe a grade sem perder nada).

## Configurar (1x por navegador — nada migra sozinho)
Popup → cada cartão pede a própria chave: MM (…_MM_SYNC_KEY da empresa), Respostas
(RESPOSTAS_API_KEY + loja), Sessão Shopee (ADMIN_KEY), Frágil (URL do servidor). Os NF-e:
botão **Configurar** nos cartões dentro do Bling (servidor, loja, importar sozinho).
**A margem de contribuição na grade da Esteira (2.1.38, 25/12/2026)**: embaixo do preço de cada marketplace a grade mostra a
MC de UMA unidade em R$ e % — preço − custo − tarifa do canal − frete do envio − imposto do mês — no lugar do antigo
"(preço − custo) ÷ preço". A conta é do servidor (`GET <checkout>/margem-do-produto`); quem pergunta é o fundo da extensão
(`bg-margem.js`), com a ADMIN_KEY da Central — a chave não passa pela página do Bling. No Mercado Livre a célula mostra o tipo
do anúncio (`C` Clássico, `P` Premium) e, passando o mouse, a conta dos dois. `MC ?` = faltou algum dado (o motivo aparece
passando o mouse); `MC …` = calculando. Marketplace que a calculadora não
conhece continua com o texto de antes.

**A margem do produto que ainda NÃO tem anúncio no Mercado Livre (2.1.39, 25/12/2026)**: a comissão é da categoria, e sem
anúncio não havia categoria. Agora a grade manda ao servidor o código da categoria do ML que está marcada no cadastro do
produto no Bling (Categorias de produtos → 🛒 multiloja → MLIVRE → "ID na loja", ex.: `MLB277421`); mudou a categoria na
grade, a margem refaz. Sem esse código, o servidor usa a categoria que o ML PREVÊ pelo nome do produto e a célula mostra o
número com `≈` na frente (passando o mouse aparece qual categoria foi — confira). Com anúncio publicado, vale a do anúncio.

**A grade em outra aba, com as margens abertas (2.1.40, 25/12/2026)**: o botão **📊 GRADE DE PREÇOS** (laranja, no alto da Esteira)
abre a grade numa aba nova e a lista do Bling fica onde estava. **Deixe a aba da lista aberta: é nela que a grade salva** (o robô
clica nas linhas dos produtos) — ela vem pra frente sozinha na hora de salvar. Se ela foi fechada ou mudou de página, a grade diz
que NÃO salvou e nada se perde. Na grade:
- **🧮 margens** (em cada linha) e **🧮 Ver todas as margens** (no alto): a conta de cada canal — preço, taxas, frete, imposto, custo e
  quanto sobra —, com um campo pra testar um preço em todas.
- **Mercado Livre** ganhou coluna, como **simulação** (Clássico e Premium): nada dela é gravado no Bling nem no Mercado Livre. (Até a
  2.1.39 a grade escondia o Mercado Livre, e a margem dele não aparecia.)
- **+ ativar todas**: liga o produto em todas as lojas da grade de uma vez.
- O nome do produto aparece inteiro e a foto é maior. "sem tabela de taxas" (cinza): marketplace cuja tabela de taxas a
  calculadora ainda não conhece (Amazon, Leroy Merlin, Shein). `MC ?` agora diz o motivo na própria célula.
- Produto novo, que não está na planilha guardada no servidor: a grade manda o custo do fornecedor, o peso, o nome e a categoria do
  ML do cadastro do Bling.

**O lucro na grade (2.1.43, 25/12/2026)**: cada célula mostra "LUCRO (MC)" (ou "PREJUÍZO"), o valor em reais e a margem, com fundo da cor do resultado; no Mercado
Livre, o Clássico e o Premium. A legenda no alto diz o que entra na conta.

**3 · Preço pelo lucro (2.1.43, 25/12/2026; refeito na 2.1.44)**: digite o lucro que quer e a grade preenche os produtos marcados. POR = o menor preço ,90 que dá pelo
menos esse lucro (o mesmo % da grade, sobre o preço de venda); DE = 30% acima, terminando em 4,90 ou 9,90. Loja sem tabela de taxas não é mexida. Nada é gravado
antes do Salvar. No Mercado Livre são dois preços, só de simulação: um pro Clássico e outro pro Premium. Lucro que não existe em preço nenhum (95%): a tela diz o
máximo de cada marketplace.

**DE, POR e dois preços lado a lado (2.1.44, 25/12/2026)**: os campos se chamam DE: e POR: (o POR com contorno amarelo). Digitou um POR maior que o DE, o DE sobe junto; o
Salvar barra POR maior que o DE. Em 🧮 margens, "e comparar com" mostra dois preços lado a lado (taxas, frete, lucro e a diferença); a conta diz a faixa que
valeu, e o frete da Shopee e do TikTok aparece "já na taxa".

**As janelas sem vão e o prompt comprido (2.1.52, 28/12/2026)**: na tela Criar fotos, a pastinha encosta na direita e o GPT e o Gemini dividem todo o resto da tela (sozinho, um ocupa tudo),
mesmo com zoom na página. Só arruma quando abre janela nova. Prompt comprido vai em partes, porque o ChatGPT transforma um Ctrl+V grande em arquivo anexado.

**O preço do Mercado Livre pela grade (2.1.61, 28/12/2026)**: o Clássico e o Premium digitados na coluna Mercado Livre vão, ao salvar, pra todos os anúncios daquele tipo do SKU, no Bling e no
Mercado Livre. Antes, a Esteira lê cada anúncio lá e mostra a lista "de → para" pra confirmar. Não muda, e diz por quê: anúncio com outro SKU (vínculo errado no Bling), em promoção, com variação
ou com preço automático. Tipo sem anúncio continua só simulação. Desde a 2.1.63, igualar, copiar, colar nos marcados e reajustar valem também pro Mercado Livre (dá pra tirar em "marketplaces").

**Anúncio novo no Mercado Livre pela grade (2.1.64, 28/12/2026)**: marca os produtos na grade e "📢 Anunciar no ML". A categoria já vem do cadastro (a pessoa troca), o preço vem da grade, e a pessoa
escreve o título do Clássico e o do Premium. Sai uma planilha por tipo, que sobe na tela "Criar anúncios" do Bling (seta pra cima, ver a prévia); quem publica é a pessoa. Um tipo por vez: juntos,
o Bling mistura título e preço. O que falta é dito, e sem isso a planilha não sai.

**Revisão geral (2.1.68, 29/12/2026)**: a chave de admin não viaja mais no endereço (`?k=`) — vai no cabeçalho `X-Admin-Key` em tudo que a
extensão chama: Central, sessão da Shopee, cookie do Bling, Consultar situação e os três importadores de NF-e (Magalu Full, ML Full, Shopee Full).
De dentro da aba do Bling quem leva é o carteiro (`tb-importacao.js` › `tbCarteiro`): com o servidor que ainda não aceita o cabeçalho vindo de lá,
a 1ª leitura é barrada pelo navegador e a chave vai como ia — nenhuma importação para. O sinal diário de "extensão instalada" saiu do
`bg-toolbox.js` (que o Firefox não roda) pro `bg-vivo.js`, nas duas listas do fundo: **o que o fundo faz mora nos arquivos da lista
`background.scripts`; o `bg-toolbox.js` só junta**. O texto que vem do servidor entra como texto nas telas da Shopee, do Frágil e das respostas.

**Abaixo de R$ 79 a loja escolhe o frete grátis (2.1.72, 30/12/2026)**: a tela "Anunciar no Mercado Livre" dizia "frete grátis só a partir de R$ 79" e decidia sozinha
(ligado de R$ 79 pra cima, onde o Mercado Livre obriga; desligado abaixo). O dono: "da pra escolher qdo abaixo de 79 reais, se o frete é pago pelo vendedor ou se sem frete
grátis, paga pelo comprador" · "é bom deixar, se existe essa possibilidade, deixa a gente escolher". Agora há a linha **Frete grátis**, com uma opção por tipo marcado
(Clássico, Premium), **desligada por padrão**, e ao lado o que a loja paga de envio por venda com ela e sem ela — no K10G (200 g, R$ 44,90), R$ 12,95 × R$ 6,85. A conta é do
servidor, pela tabela oficial do Custo dos Envios, com o peso da embalagem e a reputação da conta (`GET <checkout>/ml-anuncio-novo?frete=<gramas>&precos=…`); quando a categoria
pode ser das que o Mercado Livre chama de especiais (o envio com frete grátis é mais caro nelas, e antes da 1ª venda não se sabe), a tela mostra os DOIS valores. O que não deu
pra calcular é dito, a opção continua lá, e a tela pergunta de novo meio minuto depois, na próxima mexida (a falha de um instante não fica na tela). Quando o custo chega, só
a linha do frete é refeita: o que a pessoa abriu ou está digitando fica como está. A escolha fica salva com o resto do produto, vai no botão verde e na planilha de reserva, e depois de publicar o servidor confere no
Mercado Livre se o frete ficou como pedido (se o Bling não repassar, a tela diz "o frete grátis ficou desligado no Mercado Livre, e era pra ficar ligado: a escolha não chegou lá — ligue no próprio anúncio, pelo ↗ Ver"). Marcada num preço que
depois subiu pra R$ 79, não muda nada. No lucro da grade, cada tipo passa a usar o frete do anúncio DAQUELE tipo (antes, o de um anúncio de referência valia pros dois).

**A hora é a de São Paulo (2.1.73, 01/01/2027)**: a última sincronização, o envio do código da coleta, as etiquetas do Madeira Madeira, o aviso da NF da Magalu e o
"salvo em" do Anunciar no Mercado Livre mostravam a hora do fuso do computador. Agora é sempre a hora de São Paulo, onde quer que o computador esteja.

**Um botão pra publicar, excluir o publicado, e a tela que confere o que existe (2.1.70, 29/12/2026)**: na tela "Anunciar no Mercado Livre", o botão verde de cada
tipo cria o anúncio no Bling, confere e publica no Mercado Livre de uma vez, sem pergunta (só para no meio se o Bling guardou diferente do que está na tela). Toda vez
que abre, e depois de cada ação, a tela pergunta ao servidor o que existe AGORA deste produto no Bling e no Mercado Livre: mostra cada anúncio com a situação de
verdade (ativo, pausado, "baixando as fotos"), solta o que foi excluído por fora e lista embaixo o rascunho solto e o registro que sobrou. "Excluir" tira o anúncio
do Mercado Livre e do Bling (pergunta antes: não tem volta) e libera o tipo; "+ Publicar outro" faz mais um do mesmo tipo (também pergunta: anúncio repetido é punido
lá). Na grade, a coluna do Mercado Livre mostra a categoria escolhida nessa tela ("★ nome") no lugar de "categoria automática", e a conta do lucro usa ela; o botão
verde "💾 Salvar ▾" de cima, com as três opções, fica sempre à vista (antes só aparecia com mudança na grade). O preço do tipo que ainda não tem anúncio é só
simulação: o campo diz isso, e quem clica em salvar só com isso mexido lê o porquê. Os cuidados: nada vai pro ar sem valer NA HORA — a
ação que espera a vez de outra do mesmo produto confere tudo de novo antes de apagar ou criar, e de novo antes de publicar (se a pessoa mudou o título ou o preço
enquanto isso, se o custo chegou e o preço ficou abaixo do piso, se ela clicou em "Começar do zero", ou se a conferência achou outro anúncio do mesmo tipo no ar, a tela
para, diz o porquê e pede o clique de novo); se a conferência não conseguiu ler tudo, a tela não conclui que "não tem anúncio" — pergunta antes de publicar, dizendo
que é dúvida; o que a tela publica ou exclui vale na grade na hora, inclusive no "cancelar tudo" (o excluído não volta; o que entrou no ar aparece como "(novo)" — pra
mudar o preço dele pela grade, feche e abra a grade); a categoria que a pessoa escolhe enquanto a grade ainda está perguntando a salva ao servidor não é trocada
pela resposta, que é mais velha — e a resposta vale pras linhas que estão na tela, mesmo depois de um "cancelar tudo"; e a conferência manda ao servidor todo anúncio
que a tela conhece (o que ela publicou, o que viu no ar, o que a grade leu ao abrir), pra ele ler no Mercado Livre o que o Bling não listar: o anúncio cujo vínculo
saiu do Bling e segue no ar continua contando (aparece como "saiu do Bling"), e publicar outro do mesmo tipo pergunta antes.

**Salvar e continuar, e a categoria sugerida (2.1.69, 29/12/2026)**: na tela "Anunciar no Mercado Livre", o que a pessoa preenche (categoria, tipos, títulos, ficha
técnica, variações e o rascunho ou anúncio que já existe) fica salvo no servidor, por empresa e por produto — sozinho, 1,5 s depois da última mudança, e no botão
"💾 Salvar". Reabrindo o produto (depois do F5, ou em outro computador) a tela continua de onde parou e diz de quando é o que foi salvo; "Começar do zero" apaga. O
preço vem sempre da grade. Sem categoria no cadastro do Bling, a tela pede uma sugestão: a que a casa já usou num produto parecido (o K10G pro K15G) já vem escolhida
e dita como sugerida, e as que o Mercado Livre sugere pelo nome ficam ao lado. Quem decide é a pessoa.

**Anúncio do Mercado Livre sem planilha (2.1.67, 29/12/2026)**: na grade, cada produto tem o botão "📢 Anunciar" na coluna do Mercado Livre (e o de cima segue valendo pros marcados). Preenche ali mesmo,
"Criar no Bling" deixa um rascunho e mostra o que não ficou igual, e "Publicar no Mercado Livre" publica depois de confirmar e acerta a garantia de 3 meses e a retirada em mãos. A planilha fica
de reserva, em "prefiro por planilha".

**A Esteira em arquivos menores (2.1.66, 29/12/2026)**: por dentro, a Esteira virou seis arquivos (a planilha, a tela do Bling, o quadro na tela, a sincronização de preço e o resumo saíram do
`ct-esteira.js`). Nada muda no uso.

**A nota de devolução só sai da nota pedida (2.1.65, 29/12/2026)**: antes de criar a devolução, a extensão confere que o Bling respondeu com a mesma nota que foi pedida e que ele disse, com todas as
letras, que ela ainda não tem devolução. Veio outra nota, ou o Bling não disse: nada é criado, e a mensagem explica.

**As fotos pros anúncios do Mercado Livre (2.1.62, 28/12/2026)**: "📷 Fotos pro ML" troca as fotos de todos os anúncios do Mercado Livre dos SKUs marcados pelas que estão no Bling, sem mexer em
preço, título ou descrição. Mostra a lista antes (o que ficaria com menos fotos vem primeiro) e confere no Mercado Livre depois. Não vai, e diz por quê: produto sem foto ou com variações, anúncio
de outro SKU, com variações ou de catálogo.

**As 9 fotos do TikTok (2.1.60, 28/12/2026)**: o TikTok recusa produto com mais de 9 fotos, e a exportação do Bling manda todas. Na hora do TikTok, a Esteira deixa o produto com as 9
primeiras, exporta e devolve todas em seguida. Quem guarda a lista é o servidor: se a aba fechar no meio, ele devolve sozinho em até 30 minutos.

**A nota do Full só entra na empresa dela (2.1.59, 28/12/2026)**: antes de mandar uma nota do Magalu Full ou do Shopee Full pro Bling, a Toolbox confere
a conta aberta na aba e o cadastro da empresa (`blingFull` em `tb-empresas.js`: conta, loja e unidade). Empresa nova sem esses números era importada com os da
AMBTotal; agora ela é recusada, e o aviso diz o que falta cadastrar. A conta é conferida de novo na hora de enviar.
O servidor confere no Bling, nota por nota, antes de dar baixa no lote: se alguma não entrou, a tela diz quais e o lote continua oferecido.

**O quadro acompanha a exportação (2.1.58, 28/12/2026)**: ao exportar, cada SKU em cada marketplace começa em ○ (ainda não foi), passa por ⏳ e só fica ✔ quando o Bling confirmou. Recusado é ✖, com o motivo ao passar o mouse; o que o Bling não disse de qual SKU era sai com "?". O botão Conferir vínculos mostra "sim" e "não", e diz que nada foi exportado. O Magalu não tem categoria e não leva mais o aviso.

**Os avisos crescem com o quadro (2.1.58, 28/12/2026)**: esticou o quadro da Esteira, a sobra vira área dos avisos, em vez de ficar vazia embaixo. No quadro pequeno, os botões continuam à vista, rolando.

**O frete do Magalu com os 50% de desconto (2.1.57, 28/12/2026)**: na grade, nas margens abertas e no "Preço pelo lucro", o lucro do Magalu de R$ 79 pra cima conta com metade do frete ("FRETE −50%"). Esse desconto é de quem passa de 97% no despacho no prazo; enquanto a loja não o tem, a linha "FRETE CHEIO" mostra embaixo o lucro com o que ela paga hoje ("FRETE −25%", se o Magalu disser que o nível dela é esse).

**O quadro dos vínculos (2.1.55, 28/12/2026)**: o título ficava espremido entre três botões, e não dizia o que era. Agora vem o título sozinho, uma frase ("Conferidos antes de exportar: 1 SKU em 4
marketplaces marcados"), a tabela, o que cada sinal quer dizer e os botões embaixo. E o SKU vinculado mas SEM CATEGORIA sai com ⚠ e um aviso no registro antes de exportar: o K5G tinha tudo
verde e foi recusado por falta de categoria. Na recusa, o registro diz o que fazer. Conta e desenho em `ct-esteira-vinculos.js`.

**Todas as linhas de uma vez (2.1.54, 28/12/2026)**: no alto da tabela da grade, "+ ativar geral" ativa as lojas que faltam em todos os SKUs, e "⇄ copiar pras outras", em cima de cada
loja, copia o preço de cada linha naquela loja (DE e POR) pras outras lojas ativadas da mesma linha. No Mercado Livre dá pra copiar do Clássico ou do Premium: o preço vira o POR e o DE sai
30% acima. Vale nos marcados (sem nenhum marcado, em todas as linhas) e nas lojas de "marketplaces". Se vai trocar preço já preenchido, pergunta antes. Conta em `ct-esteira-geral.js`.
E o custo não fica mais guardado 24 horas no navegador: o K50G corrigido de R$ 12,70 pra R$ 63,30 no Bling continuava com o custo velho na coluna (e no piso do Salvar). A grade lê ao abrir,
e o botão "↻ Ler custos de novo" relê a coluna e refaz o lucro.

**Os avisos da Esteira no alto (2.1.55, 28/12/2026)**: ficam logo abaixo do título do quadro, sempre à vista, e o mais novo entra em cima. Pra ler os antigos, role dentro deles.

**O custo do kit na grade (2.1.53, 28/12/2026)**: o kit sem fornecedor ficava com "—" na coluna Custo, e o aviso do Salvar abaixo do piso não enxergava. Agora a grade pergunta ao
servidor (`/custo-do-produto`): mostra "soma do kit" ou "dashboard" embaixo do valor, e quando falta, o motivo ao passar o mouse. E a barra não acusa mais "Extensão QUEBRADA: esteira"
porque alguém trocou de tela antes de a Esteira montar: o "carregou" espera 15 segundos na página.

**As três janelas juntas, o GPT novo e a conta do Gemini (2.1.51, 27/12/2026)**: clicou na pastinha, no GPT ou no Gemini vindo de outro programa, as três voltam pra frente. O
ChatGPT mudou o campo de mensagem e a 2.1.50 não o achava. Na tela dá pra escolher com qual conta do Google o Gemini abre (1ª, 2ª…), porque trocar dentro da janelinha abre
outra aba do navegador.

**Criar fotos: o pedido e a foto já vão pro GPT e pro Gemini (2.1.50, 27/12/2026)**: na tela 📷 Criar fotos, os botões GPT, Gemini e Os dois abrem as janelas e já põem a
foto e o pedido no campo de mensagem. Quem envia é a pessoa, e a foto pronta volta pra pastinha arrastando ou com Ctrl+V: a Toolbox não lê a resposta. Ela só mexe na janela
que ela mesma abriu. O navegador pede a permissão dos dois sites (⚡ Central → Atualizar tudo).

**Os sites que o navegador ainda não liberou (2.1.49, 27/12/2026)**: no Firefox cada site novo nasce sem permissão, e a Toolbox fica muda nele (uma bolinha aparece no ícone).
A Central agora pede a permissão de todos os sites em que a Toolbox trabalha, inclusive o Magalu, e diz qual falta. Aceitou o pedido: recarregue (F5) a página do site. O
código da coleta passa a mostrar o que o servidor sabe: se o e-mail não saiu, por quê, e a que horas ele tenta de novo sozinho.
O aviso "Extensão QUEBRADA: devolucoes" não acende mais só por abrir o painel de Devoluções.

**A apuração do Magalu (2.1.47, 25/12/2026)**: todo dia 21 o Magalu apura o despacho no prazo, que decide se a loja paga metade do frete no mês seguinte. Do dia 21 em diante o
dashboard mostra um botão que abre a página de reputação do Magalu; a Toolbox lê a apuração e a manda pro servidor, e um recado no canto da página diz o que foi guardado e de qual
empresa. Ela só lê: não clica nem abre nada. A calculadora e o frete previsto do dashboard usam o que foi lido.

**Amazon na calculadora (2.1.46, 25/12/2026)**: a célula da Amazon mostra o lucro pelo DBA (a gente embala, a Amazon entrega), pela tabela oficial. A comissão é da categoria
do produto, tirada da categoria do Mercado Livre, por isso o ≈. O preço pelo lucro preenche a Amazon também. Em 🧮 margens, a linha de baixo é o lucro no FULL (FBA).

**Lucro em R$, MKTP × FLEX e "e se eu vender por outro preço?" (2.1.45, 25/12/2026)**: no card 3 o lucro pode ser em % (primeiro da lista) ou em R$ por unidade. No Mercado
Livre, na Shopee e no Magalu cada célula mostra dois lucros: **MKTP** (o marketplace entrega) e **FLEX** (o nosso motoboy entrega, com o valor da ⚙️ do dashboard). No Mercado
Livre abaixo de R$ 79 o FLEX é "de … a …", porque ele paga conforme a distância. Em 🧮 margens, uma frase diz o que a tabela mostra, e um campo só pergunta "E se eu vender
por outro preço?": o preço digitado aparece ao lado dos preços da grade (o segundo preço é opcional). O frete da Shopee mostra até quanto ela cobre.

**A grade no Firefox (2.1.44)**: quando o Firefox não consegue gravar no armazenamento da extensão ("An unexpected error occurred"), a lista e a grade se falam pela memória do
fundo da extensão (`bg-esteira-aba.js`), sem o disco.

**A categoria do Mercado Livre na grade (2.1.42, 25/12/2026)**: a grade lê uma vez a lista inteira de vínculos de categoria do Bling (Categorias de
produtos → carrinho → MLIVRE → "ID na loja"); se a página do Bling não entrega, o nosso servidor a lê pela API oficial (`categorias-ml`). A
célula diz "não li o Bling" quando a leitura falhou e "sem vínculo no ML" quando a categoria não tem o código; o motivo inteiro está ao passar o
mouse. A ordem das lojas é a do dono: Mercado Livre, Shopee, TikTok, Magalu, Amazon, Madeira Madeira, Leroy Merlin e SHEIN.

**Sincronizar estoque (2.1.41, 25/12/2026)**: SKUs marcados na lista × marketplaces ticados. A Esteira faz, loja por loja, o que se faz à mão
em "Sincronizar estoque do sistema na loja virtual": quem monta o pedido é a janela do Bling, sempre com o depósito **Geral** (sem ele na
janela, a loja não é enviada: "Todos os Depósitos" somaria defeito e Full). Loja sem vínculo é pulada. O Bling processa em segundo plano, então
a Esteira diz **ENVIADO**; o resultado sai no quadro "Processo concluído" do Bling.

**As chaves dos NF-e ficam na ⚡ Central (2.1.37, 24/12/2026)**: o cartão dentro do Bling não tem mais campo
de senha (o Chrome tratava cada página do Bling como troca de senha, e a chave de admin ficava no HTML da
página). Magalu Full e ML Full usam a ADMIN_KEY do Mover-Pedidos da Central; o Shopee Full tem o campo dele
na Central (só na empresa com conta FBS). A chave que já estava salva pelo cartão antigo continua valendo.

## Migrando da GOOD Toolbox (Edge)
A `good-toolbox-extensao` virou esta e foi REMOVIDA do repo (absorvida) — o mesmo valeu pra
`shopee-cookies-extensao`. No Edge: instale a Toolbox, escolha GOOD, reconfigure as chaves,
desative a GOOD Toolbox antiga que estiver carregada na máquina, teste os fluxos e remova.
Precisou do código antigo? Ele está no histórico do git (antes da remoção).

## Roteiro de teste (antes de aposentar extensões antigas do navegador)
Com a Toolbox instalada e as antigas DESATIVADAS (não removidas), um fluxo de cada módulo
da empresa. Tudo ok → remove as antigas. Estranho → reativa a antiga daquele módulo e avisa.
