# NORTE DO ESTOQUE INTELIGENTE — onde guardar, de onde tirar, quando repor (dezembro/2026)

> O dono, 15/12: *"aquele negócio do palete, como organizar as caixas, do modo mais otimizado possível num palete, depois
> onde guarda no estoque, de onde tirar caixa, onde repor, onde pegar caixa master e levar pra picking, toda inteligência de
> estoque"*; e, pedindo este documento: *"faz um norte, registra o documento. e todos os passos a seguir, o que fazer, porque
> fazer, no modo máximo possível inteligência otimização. quando vc acabar, vou pedir ao codex revisar vc. assim evitar cagada
> do funcionário guardando coisa em lugar alto, que sai mto, evitando movimentar empilhadeira à toa. ou colocar peso no alto,
> ou fazer perder espaço deixando uma caixa só onde cabem 20. enfim, coisas assim. fazer o estoquista andar o menos possível no
> estoque. tudo tem q ser inteligente."*
>
> Este arquivo é o norte da INTELIGÊNCIA do WMS: os passos 6 (onde guardar) e 8b (reposição, juntar, contagem cíclica) do
> `docs/NORTE-WMS.md`, abertos em detalhe. O NORTE-WMS continua sendo o registro do que foi feito (PR a PR); aqui fica o
> PORQUÊ, a REGRA de cada decisão e o CRITÉRIO DE ACEITE de cada passo. Quem for mexer no onde guardar, na reposição ou nas
> tarefas do sistema lê aqui primeiro. Um PR por passo; o estado de cada um é atualizado na tabela abaixo.

Legenda: ⬜ a fazer · 🔄 em curso · ✅ feito (PR)

---

## 1. O que o dono quer evitar, e a regra que evita cada coisa

| O erro de hoje (palavras do dono) | A regra do sistema | Onde entra |
|---|---|---|
| "guardando coisa em lugar alto, que sai mto" | **O que sai muito fica embaixo e perto.** Produto de giro alto nunca é sugerido em nível de empilhadeira, só no chão ou na zona de ouro da estante. No alto fica a reserva em caixa master fechada. | 6d, 6e, 6f, 6g |
| "evitando movimentar empilhadeira à toa" | **Empilhadeira só pra reserva, e em lote.** A separação tira do picking, que fica embaixo. A empilhadeira desce caixa master na reposição, várias descidas numa volta só, fora do pico. Pedido de uma peça nunca manda descer palete. | 6g, 8b1, 8b2 |
| "ou colocar peso no alto" | **O pesado vai embaixo e o limite nunca passa.** Peso por posição, nível e módulo é TRAVA, não sugestão. Entre duas posições boas, o mais pesado fica na mais baixa. Dentro do palete, a camada mais pesada vai embaixo. | 6b, 6f, 6h |
| "deixando uma caixa só onde cabem 20" | **A posição do tamanho certo.** Primeiro completa a posição do mesmo produto que ainda tem espaço. Depois vem a MENOR posição vazia em que cabe. O que ficou espalhado ou ocupando pouco vira tarefa de juntar. | 6b, 6c, 6f, 8b2 |
| "fazer o estoquista andar o menos possível" | **Menos visitas e mais perto.** Quem é mais visitado fica mais perto da bancada (a classe é por VISITAS, não por peças). O picking guarda dias de pedidos, sem reposição a toda hora. A separação continua na ordem de andar. | 6d, 6e, 6g, 8b3 |
| "tudo tem q ser inteligente" | **O sistema propõe, aprende e mede.** Cada sugestão diz o porquê em uma linha. O desvio do estoquista é registrado e ensina. E um painel mostra se o galpão está melhorando (seção 6). | todos, 10e |

---

## 2. Os princípios (valem pra todos os passos)

1. **O sistema sugere; o estoquista confirma.** A sugestão vem pronta (bipar e guardar) e o estoquista pode escolher outra
   posição. O sistema TRAVA só o que é perigoso ou impossível: passa do peso, não cabe pela medida, área de defeito. Fora isso,
   ele avisa e o estoquista decide. O desvio fica registrado (com o motivo de um toque) e serve pra aprender (6c).
2. **O que os estoquistas já fazem é o padrão de ouro** (o dono, 15/12): o que JÁ COUBE numa posição vale mais que a conta.
   "Cabe 10 naquele espaço" visto no galpão manda, mesmo que o cálculo diga 8 (6c).
3. **Número errado é pior que número ausente.** Sem a medida da caixa, a medida da posição, o peso ou o giro, a sugestão diz o
   que não sabe ("sem a medida da caixa: confira se cabe") e cai na regra segura. Nunca inventa número nem chuta zero.
4. **Mexer custa.** Todo movimento (guardar, repor, juntar, trocar de lugar) só é proposto quando o ganho paga o custo:
   viagens economizadas, posições liberadas, empilhadeira evitada. Mover por mover é desperdício.
5. **O galpão é um só e as empresas são duas** (Girassol e GOOD). Espaço, peso e caminho são do GALPÃO: somam as duas, como o
   🗺️ Mapa já soma. Giro, classe e reposição são de cada PRODUTO, de cada empresa. A AMB (sem WMS) entra igual quando ligar: a
   empresa é parâmetro, a peça é uma só no `lib/`.
6. **Conta pesada fica fora do horário do galpão.** A classe dos produtos, o custo das posições e a lista de trocas são
   refeitos de madrugada (a noturna). No dia, só as contas leves e na hora: sugerir uma posição, ver se o picking caiu do mínimo.
   Nenhum passo daqui chama o Bling no horário do galpão. Peso, medida e vendas já estão guardados (cota do Bling é da conta).
7. **Tarefa nunca repete tarefa.** Reposição, juntar, contagem e troca entram na 📋 fila única do passo 8a, uma por posição. Elas
   aparecem na hora ociosa (a tela sem pedidos, o fim do dia), salvo a urgente: o picking que não cobre a lista de agora é 🔴.

---

## 3. O que o WMS já sabe hoje, e o que falta saber

| Dado | Tem? | De onde |
|---|---|---|
| Endereços, ruas, prédios, níveis, apartamentos, estante × porta-palete, área de defeito | ✅ | `lib/galpao-planta` (+ ajustes do painel) |
| Quanto tem de cada produto em cada posição, quem contou e quando | ✅ | `lib/galpao-estoque` |
| Caixa master: Sim/Não por posição, peças por caixa, a MEDIDA da caixa, o código (LPN) | ✅ (a medida conforme a equipe conta) | `lib/galpao-estoque`, `lib/galpao-lpn` |
| Medidas das posições: vão, coluna, altura de cada longarina, folga até o teto, profundidade da estante; a altura livre e a CARGA de cada nível | 🔄 a rua A medida; o resto a equipe mede pela 📏 | `lib/galpao-medidas` |
| Como montar o palete (caixas por camada, em pé e deitada) | ✅ 6a | `lib/galpao-palete` |
| Peso de cada produto (bruto/líquido, do Bling) e peso de cada posição, nível e prédio | ✅ | `lib/galpao-pesos` |
| Limites de peso (posição, nível, módulo, bandeja) | ⬜ o dono fecha os números (NORTE-WMS, "Peso") | — |
| Saídas da separação (vezes e peças por produto e posição, por dia), curva ABC, "fundo da rua" | ✅ desde 05/12 | `lib/galpao-saidas` |
| O caminho do estoquista (ordem das ruas, voltas) | ✅ | `lib/galpao-caminho` |
| Vendas por produto de antes do WMS e previsão de vendas | ✅ por empresa | o histórico de vendas (Supabase) e a previsão do dashboard (`lib/checkout/historico`) |
| Produto frágil | ✅ | `fragil/` |
| **Onde fica a bancada de embalagem e a doca de entrada** | ⬜ **falta** (o 🚶 do 10c já diz que sem isso não há distância) | o dono marca no mapa (D1) |
| **Até onde se alcança sem empilhadeira e sem escada** | ⬜ **falta** | o dono decide (D2) |
| **Quantas camadas a caixa aguenta empilhada; se pode deitar** | ⬜ **falta** (6a mostra a deitada só como "se pode deitar") | por produto, aprendido ou marcado (D4) |

---

## 4. Os passos, na ordem

| # | Passo | Estado |
|---|---|---|
| 6a | Como montar o palete (caixas por camada) | ✅ #1342 |
| 6b | Quanto cabe em cada posição, por produto | ⬜ |
| 6c | O retrato de hoje: o que já coube e o espaço mal usado | ⬜ |
| 6d | O giro e a classe de cada produto | ⬜ |
| 6e | O custo de cada posição (o mapa do esforço) | ⬜ |
| 6f | Onde guardar: a sugestão no 📥 Guardar | ⬜ |
| 6g | Picking × pulmão: a casa de cada produto e o mínimo/máximo | ⬜ |
| 8b1 | Reposição: descer caixa master do pulmão pro picking | ⬜ |
| 8b2 | Juntar e liberar espaço | ⬜ |
| 8b3 | Troca de lugar (o que sobe, o que desce) | ⬜ |
| 8b4 | Contagem cíclica | ⬜ |
| 6h | Os limites de peso como trava | ⬜ (depende do dono, D3) |
| 10e | O painel do resultado: o galpão está melhorando? | ⬜ |

**Por que nessa ordem.** 6b–6e são a FUNDAÇÃO: o sistema só decide bem sabendo quanto cabe (6b), o que o galpão já mostrou
(6c), quem sai muito (6d) e quanto custa cada lugar (6e). 6f é a primeira DECISÃO e a de maior efeito: toda compra que chega já
vai pro lugar certo e o galpão melhora sozinho, sem mover nada do que está guardado. 6g dá a cada produto que sai muito uma casa
embaixo e põe o resto na reserva; sem isso a reposição (8b1) não sabe de onde pra onde. 8b2 e 8b3 consertam o que JÁ está mal
guardado (custa movimento, por isso vem depois da entrada certa). 8b4 mantém o número confiável, que é a base de tudo. 6h entra
quando o dono fechar os limites; até lá, a regra segura do 6f (o pesado não sobe) cobre. 10e mede se funcionou.

---

### 6a ✅ — Como montar o palete (caixas por camada)

- **O quê.** No 🚚 A guardar, cada produto com a caixa master medida mostra: quantas caixas a nota traz, quantas vão em cada
  camada (em pé; e deitada, quando cabe mais) e o desenho da camada vista de cima.
- **Por quê.** O dono: "como o funcionário vai colocar a caixa no pallet … se ele vai colocar de lado, se vão ser tipo cada
  andar com 5 caixas". Palete mal montado desperdiça a posição inteira, e é a base do "quanto cabe" (6b).
- **Como.** O palete montado é o PBR com as caixas: 103 cm de largura (o vão de 229 com 7,5 cm de folga de cada lado) por 125 de
  fundo (5 cm passando atrás). A camada mistura os dois sentidos da caixa em dois blocos, o padrão que os montadores usam.
  `lib/galpao-palete` (`camada`, `montar`, `noNivel`).

### 6b — Quanto cabe em cada posição, por produto

- **O quê.** Pra cada posição medida e cada caixa master medida, o número de caixas que cabem:
  - **porta-palete:** camadas × caixas por camada. As camadas são a carga do nível (`cargaPalete`: a altura livre − a base do
    palete − 10 cm pra empilhadeira) ÷ a altura da camada. A área da camada é a do palete daquela posição (o vão dela, não o
    padrão). O nível de chapa (a chapa inteira, 1 lugar) usa a largura toda;
  - **estante:** a bandeja (largura × profundidade × altura livre), sem palete. Caixas por camada na área da bandeja, camadas
    pela altura livre.
  
  Junto vai o PESO: caixas × peso da caixa (o peso do produto × peças por caixa). Quando o limite (6h) existir, cabe o MENOR dos
  dois, a medida ou o peso. E o empilhamento: as camadas nunca passam do máximo que a caixa aguenta (D4), quando se souber.
- **Por quê.** Sem "quanto cabe" não há "onde cabe" (6f), nem "posição mal usada" (6c), nem máximo do picking (6g).
- **Como.** Uma função pura no `lib/` (na `galpao-palete` ou numa `galpao-capacidade`) que recebe a posição medida e a caixa e
  devolve `{ caixas, camadas, por_camada, sentido, limitado_por: 'altura'|'peso'|'empilhamento'|'largura', peso_kg }`, ou `null`
  sem medida. Mostrada no 📍 Mapeamento (o card da posição: "cabe 20 caixas de X") e usada por 6c e 6f.
- **Aceite (Codex).** Testada pela função de produção: o caso que não cabe na largura (vão estreito, B-01/D-01 de 1 palete)
  dá 0 com `limitado_por: 'largura'`; o nível de chapa usa a largura toda; sem medida da posição ou da caixa dá `null` (nunca
  0); o peso só limita quando há limite. Prova por mutação.

### 6c — O retrato de hoje: o que já coube e o espaço mal usado

- **O quê.** Ler o galpão como ele está e:
  1. **o que JÁ COUBE** (o padrão de ouro): em cada posição com caixa master contada, quantas caixas estão lá (as peças ÷ as
     peças por caixa). O MAIOR número já visto pra aquele produto naquele tipo de posição (a mesma altura livre e o mesmo vão,
     arredondados) fica guardado como a capacidade observada. Quando a observada passa da calculada (6b), vale a observada e a
     tela diz: "já couberam 10 aqui";
  2. **o espaço mal usado:** a posição com pouco do que cabe ("1 caixa onde cabem 20" = 5%) e o produto espalhado (o 🧩 do 10d)
     viram a lista de 8b2;
  3. **o que não fecha:** contado MAIS do que cabe pela conta e nunca observado assim antes → a medida da posição ou da caixa
     está errada, ou a contagem. Vira a tarefa 🟢 "conferir a medida de X na Y".
- **Por quê.** O dono: "o padrão de ouro é conseguir tentar identificar como essas caixas e os produtos SKU estão guardados hoje
  no nosso estoque, para você aprender já do que o nosso estoquista já fazem hoje em dia". A conta não sabe que a caixa cede um
  pouco, que passa da folga, que a equipe empilha mais. O galpão sabe.
- **Como.** De madrugada, um retrato por posição (`ocupação = caixas × volume da caixa ÷ volume útil da posição`, e a observada
  por produto e tipo de posição), guardado em /data. A observada só SOBE com contagem nova; contagem menor não apaga o que já
  coube. A observada de um produto vence quando a caixa master dele muda de medida.
- **Aceite (Codex).** A observada nunca vira capacidade sem a medida da caixa (o retrato não inventa); a posição de defeito fica
  fora; a posição com dois produtos divide o volume (a soma, não um só); "não fecha" não vira tarefa duas vezes.

### 6d — O giro e a classe de cada produto

- **O quê.** Pra cada produto de cada empresa:
  - **visitas por dia**: quantas vezes alguém vai buscar, das saídas do WMS (`lib/galpao-saidas`, desde 05/12). Enquanto o WMS
    tiver pouco histórico, completa com o HISTÓRICO DE VENDAS (os pedidos com aquele produto por dia, do Supabase de cada
    empresa) e, pra frente, com a PREVISÃO (a do dashboard). A fonte de cada número fica dita;
  - **a classe ABC por VISITAS**: A = os que fazem os primeiros 80% das visitas, B até 95%, C o resto. É por visita e não por
    peças porque o que cansa é ir buscar: 100 peças numa ida custam uma viagem, 1 peça em 100 pedidos custam 100;
  - **o COI** (o índice cubo por pedido, o padrão do setor pra escolher lugar): o volume que o produto ocupa no picking ÷
    as visitas por dia. **Quanto MENOR, mais perto ele merece ficar**: muito visitado e pequeno ganha o melhor lugar; grande e
    pouco visitado vai pro fundo e pro alto;
  - **a sazonalidade**: produto C que a previsão diz que vai virar A (festa, volta às aulas) é tratado como A antes de virar.
- **Por quê.** É a base de "o que sai muito fica embaixo e perto". A ABC do 10b é por vezes OU por peças e só do WMS; a da
  decisão precisa ser por visitas, com histórico e previsão.
- **Como.** De madrugada, por empresa (peça única com a empresa como parâmetro), gravado em /data: `{ sku: { visitas_dia,
  pecas_dia, classe, coi, fonte, dias_de_dado } }`. Produto novo, sem venda: classe "—" (não sabe), e o 6f trata como B até ter
  14 dias de dado.
- **Aceite (Codex).** A classe é por visitas; o produto sem dado não vira C (vira "—"); kit e produto pai não entram (o kit sai
  pelos componentes, como na separação); as duas empresas não se misturam (o mesmo SKU nas duas são dois produtos).

### 6e — O custo de cada posição (o mapa do esforço)

- **O quê.** Cada posição ganha um custo de acesso e uma ZONA:
  - **🟢 ouro:** estante na altura entre o joelho e o ombro, e o nível 01 do porta-palete na frente da rua. Pega sem abaixar
    nem subir;
  - **🟡 mão:** estante baixa (agachar) ou alta mas no alcance; o nível 01 do porta-palete no fundo da rua;
  - **🟠 escada:** bandeja acima do alcance (D2);
  - **🔴 empilhadeira:** todo nível aéreo do porta-palete (02 pra cima).

  O custo soma o ANDAR (a distância da bancada de embalagem até a posição pelo corredor) e a ALTURA (a zona). Até o dono marcar
  a bancada (D1), o andar é a ordem de andar da separação mais a regra do "fundo da rua" do 10b (da metade pra trás).
- **Por quê.** Sem o custo de cada lugar, "perto" e "embaixo" são achismo. Com ele, o 6f escolhe e o 8b3 mede o ganho.
- **Como.** Da planta (ruas, prédios, níveis), das medidas (a altura de cada nível: a zona sai da altura REAL da bandeja, não do
  número do nível) e do desenho da planta (o lugar de cada prédio). Uma vez marcada a bancada, a distância em metros sai do
  desenho na escala das medidas (vão + coluna). Refeito quando a planta ou as medidas mudam.
- **Aceite (Codex).** O nível aéreo do porta-palete nunca é 🟢 nem 🟡; a estante sem medida de altura fica "zona não sabida" (não
  chuta pelo número da bandeja); a área de defeito não tem custo (não é lugar de guardar estoque bom).

### 6f — Onde guardar: a sugestão no 📥 Guardar

- **O quê.** Ao guardar um produto da nota (ou uma caixa que sobrou, ou uma devolução boa), a tela sugere A posição, com 2
  alternativas, e o porquê em uma linha ("📍 A-03-01-02 · completa o palete que já tem 8 desse produto · cabe mais 12"). O
  estoquista bipa a sugerida, ou outra; escolhendo outra, um toque diz o motivo (estava ocupada · não coube · outro).
  Pra nota grande, um PLANO DA NOTA: "chegaram 77 caixas = 4 paletes: 2 pro picking (A-01-01-01), 2 pra reserva (B-05-03,
  B-05-04)".
- **Por quê.** É a decisão que mais pesa: tudo que entra passa por ela. Acerta a entrada e o galpão melhora sozinho, sem mover
  nada.
- **Como.** Em duas etapas:
  1. **as TRAVAS** (a posição sai da lista): não cabe pela medida (6b, ou a observada 6c); passa do peso (6h; até lá, o
     produto acima de X kg por caixa (D3) não vai pra nível aéreo); área de defeito; posição de palete já com OUTRO produto
     (no porta-palete, um produto por posição; a estante pode dividir a bandeja, ver D6); sem as medidas, a posição continua
     possível mas com o aviso "sem medida: confira se cabe" e atrás das medidas;
  2. **a NOTA de cada posição que sobra**, nesta ordem de peso:
     1. **o mesmo produto, mesma caixa, com espaço**: completa antes de abrir outra (consolida já na entrada);
     2. **a zona certa pra classe**: o que é picking (6g) vai pra casa dele; A só em 🟢/🟡; a reserva (caixa master fechada além
        do máximo do picking) vai pra 🔴/🟠, perto da casa do picking do mesmo produto (a reposição desce menos);
     3. **o menor lugar em que cabe**: não usa porta-palete inteiro pra 1 caixa quando há bandeja que serve (a sobra de
        espaço conta contra);
     4. **o peso desce**: entre duas boas, a mais pesada na mais baixa;
     5. **o caminho**: entre duas iguais, a mais perto da doca (guardar anda menos) e na rua que o estoquista já vai passar.
- **Aceite (Codex).** A trava nunca é passada pela nota (posição que não cabe nunca aparece, nem como alternativa); produto
  A nunca é sugerido em nível aéreo; sem medida nenhuma, a sugestão diz isso e não finge certeza; a sugestão é de leitura (não
  reserva a posição; quem grava é o bipe, como hoje); a conta lê o estoque UMA vez (sem N leituras por posição); o desvio
  fica no 🕘 Histórico com o motivo. Teste com a função de produção, cenário a cenário (as cinco notas e as travas).

### 6g — Picking × pulmão: a casa de cada produto e o mínimo/máximo

- **O quê.**
  - **cada produto A e B ganha uma CASA de picking** (posição 🟢/🟡, de onde a separação tira) e **a RESERVA (pulmão)**: as
    caixas master fechadas em cima ou no fundo;
  - **o tamanho da casa**: o MÁXIMO é o que cabe nela (6b) ou N dias de visitas (D5), o menor dos dois, arredondado pra caixas
    inteiras. O MÍNIMO, o ponto de reposição, é a demanda até a próxima rodada de reposição mais uma folga;
  - **o C não tem casa fixa**: vai inteiro pra onde cabe melhor (6f). Como é pouco visitado, buscar no alto de vez em quando
    custa menos que ocupar um lugar bom.
- **Por quê.** É o que separa "andar pouco" de "empilhadeira à toa". A separação tira SEMPRE da casa, embaixo; a empilhadeira só
  desce a reserva, em lote. A lista de hoje já tira da solta antes da master (3b); a casa é a evolução disso.
- **Como.** A casa é sugerida (6d + 6e: o menor COI na melhor zona) e o admin pode fixar ou trocar. Ela fica gravada no produto
  (por empresa), e a separação passa a preferir a casa às outras posições do mesmo produto.
- **Aceite (Codex).** A separação nunca manda à reserva aérea quando a casa cobre; o mínimo e o máximo vêm em caixas inteiras;
  a casa de um produto não é casa de outro; produto sem medida tem casa, mas sem máximo calculado (o "—" é dito).

### 8b1 — Reposição: descer caixa master do pulmão pro picking

- **O quê.** A tarefa "⬇️ Repor X: descer 3 caixas da B-05-03 pra A-01-01-01".
  - **Quando nasce.** A casa caiu do mínimo. Ou a lista de separação de AGORA (e os pedidos na fila do checkout) vai pedir mais
    do que a casa tem: aí é 🔴, porque a separação vai faltar.
  - **Quanto.** Caixas inteiras até o máximo, nunca uma caixa aberta no pulmão.
  - **De onde.** A posição da reserva com MENOS caixas do produto primeiro (esvazia e libera a posição) e, empatando, a mais
    antiga (o que entrou primeiro sai primeiro).
  - **Em lote.** As reposições da mesma rua viram uma volta só de empilhadeira, com a ordem das descidas. As 🟢/🟡 esperam a
    hora ociosa ou o começo do dia (antes da onda); só a 🔴 interrompe.
  - **Confirmada pelo bipe.** A caixa (o LPN) e a posição de destino. É um ➡️ Mover, então o histórico e o desfazer já valem.
- **Por quê.** Sem reposição planejada, o estoquista sobe a empilhadeira no meio da separação por uma peça, ou a separação pega
  direto do alto. As duas coisas que o dono quer acabar.
- **Aceite (Codex).** Nunca duas tarefas pra mesma casa; a tarefa se refaz quando a separação ou a contagem mudam o estoque (não
  manda descer o que já desceu); a 🔴 só nasce com a falta provada pela lista; a caixa bipada que não é do produto é recusada.

### 8b2 — Juntar e liberar espaço

- **O quê.** A tarefa "🧩 Juntar X: levar as 2 caixas da C-07-02-01 pra C-07-02-02 (fica 1 posição livre)". Nasce do retrato
  (6c): o produto em 3+ posições, ou a posição com menos de ~20% do que cabe (D7).
- **Regra de ganho.** Só propõe se libera posição INTEIRA ou tira o produto do alto, e se cabe no destino. O destino é o que já
  tem mais (menos coisa a mexer). Movimento que só arruma não vale.
- **Em lote.** Se a empilhadeira já vai à rua por uma reposição (8b1), as juntadas da rua vão juntas.
- **Por quê.** "Perder espaço deixando uma caixa só onde cabem 20" acontece depois da separação ir tirando. O 6f evita na
  entrada; o 8b2 conserta o que a saída deixa.
- **Aceite (Codex).** Nunca junta produtos diferentes no mesmo palete; nunca junta caixas de medidas diferentes do mesmo produto
  sem conferir que cabem; o ganho de cada proposta é mostrado (quantas posições ficam livres).

### 8b3 — Troca de lugar (o que sobe, o que desce)

- **O quê.** Uma vez por semana (D8), a lista das trocas que mais economizam: "o X (A, 40 visitas/semana) está na D-21 nível
  02; o Y (C, 1 visita/semana) está na A-01 nível 01: trocar economiza ~39 subidas por semana". No máximo N trocas por semana,
  as de maior ganho primeiro.
- **Re-slot de graça primeiro.** Quando uma casa ESVAZIA (a separação levou tudo), o próximo guardado do produto já vai pro
  lugar certo (o 6f faz isso). A troca com as duas posições cheias fica só pro que não se resolve sozinho.
- **Por quê.** Produto muda de giro (moda, estação, anúncio novo). Sem isso, o galpão bem montado hoje fica errado em três meses.
- **Aceite (Codex).** O ganho estimado é dito em visitas (e subidas de empilhadeira) por semana; a troca não passa do peso nem
  da medida dos dois lados; a lista é de madrugada, nunca no horário do galpão.

### 8b4 — Contagem cíclica

- **O quê.** As tarefas "🔢 Contar a posição Y" pra manter o número confiável sem parar o galpão:
  - **pela classe**: o A a cada 30 dias, o B a cada 60, o C a cada 90 (D9);
  - **pelo sinal**: a posição do "não tem aqui" (já existe), a que ficou com diferença numa reposição, e a que voltou a dar
    contagem diferente;
  - **na hora barata**: a posição quase vazia (contar 3 peças é rápido). E logo depois de uma reposição, que já está aberta.
- **Por quê.** Toda a inteligência anda em cima do número contado. Número errado manda guardar onde não cabe e repor o que não
  falta.
- **Aceite (Codex).** A contagem da tarefa é a mesma ✏️ de hoje (com histórico e desfazer); uma tarefa por posição; a frequência
  vem de 6d (o produto sem classe entra como B).

### 6h — Os limites de peso como trava

- **O quê.** Os limites que o dono vai fechar (NORTE-WMS, "Peso"): por apartamento, por nível (o par de longarinas), por módulo
  (entre as duas laterais) e por bandeja da estante. Os três ao mesmo tempo. A barra de ocupação por peso no 🗺️ Mapa (🟢 até
  70%, 🟡 até 85%, 🟠 até 95%, 🔴 até 100%, ⛔ bloqueia).
- **Como entra.** O 6f e o 8b1/8b2 deixam de sugerir posição que passaria do limite. O 📥 Guardar e o ➡️ Mover RECUSAM passar do
  limite, com o porquê. O produto sem peso conta como "peso não sabido": a posição fica com o aviso e nunca é dada como livre de
  peso.
- **Até lá (a regra segura).** O produto com caixa acima de X kg (D3) não é sugerido acima do nível 01.

### 10e — O painel do resultado: o galpão está melhorando?

Uma aba nova no 📊 Relatórios (só admin), com a semana contra a anterior:

| Medida | O que diz | Bom é |
|---|---|---|
| % das visitas da separação em 🟢/🟡 | quanto do que sai está embaixo e perto | subir (meta D10: 90%) |
| Descidas de empilhadeira por dia e por 100 pedidos | empilhadeira à toa | cair |
| Reposições 🔴 por semana | a casa que faltou na hora da separação | perto de zero |
| Trocas de rua e voltas por viagem (o 🚶 do 10c) | andar | cair |
| Ocupação por VOLUME do galpão e por rua | espaço de verdade, não só "posição com algo" | subir sem passar de ~85% |
| Posições com menos de 20% do que cabe | caixa só onde cabem 20 | cair |
| Produtos em 3+ posições | espalhado | cair |
| Sugestões seguidas (% do 📥 Guardar na sugerida) e os motivos de desvio | se a sugestão presta | subir; o motivo mais comum vira conserto |
| Peso acima de 85% do limite (quando existir) | risco | zero no ⛔ |
| Diferença na contagem cíclica | número confiável | cair |

---

## 5. O que o dono precisa decidir (com o que eu assumo até ele dizer)

| # | Decisão | O que assumo até lá |
|---|---|---|
| D1 | Onde fica a **bancada de embalagem** e a **doca** de entrada (marcar uma vez no mapa) | a entrada de cada rua; o "fundo da rua" do 10b |
| D2 | **Até que altura** o estoquista pega sem escada (a zona de ouro da estante) | bandeja com o topo entre 40 cm e 160 cm do chão = 🟢; até 180 cm = 🟡; acima = 🟠 |
| D3 | Os **limites de peso** (posição, nível, módulo, bandeja) e, até lá, o peso que não sobe | caixa de 25 kg ou mais não vai acima do nível 01 |
| D4 | **Empilhamento**: quantas camadas a caixa aguenta, e se pode deitar (por produto, ou aprender da contagem) | em pé; camadas até a altura (sem limite próprio); frágil (`fragil/`) nunca embaixo de pesado |
| D5 | **Quantos dias de pedidos** a casa do picking guarda (o máximo) e a folga do mínimo | máximo 10 dias, ou o que cabe; mínimo = 2 dias |
| D6 | Estante: **pode dividir bandeja** entre produtos? | sim, na estante (até 2 produtos por bandeja); no porta-palete, nunca |
| D7 | O que é **posição mal usada** (o % do que cabe) | menos de 20% |
| D8 | **Quantas trocas de lugar** por semana, e em que dia | 10, no sábado |
| D9 | A **frequência da contagem cíclica** por classe | A 30 dias, B 60, C 90 |
| D10 | A **meta** das visitas em 🟢/🟡 | 90% |

---

## 6. O que NÃO fazer

- Não dar ORDEM onde é sugestão: o estoquista conhece o galpão e o sistema aprende com ele. A trava é só pra peso, medida e
  defeito.
- Não sugerir com cara de certeza o que não se sabe: sem medida, sem peso, sem giro, a tela DIZ.
- Não mover o que está guardado sem ganho medido. A entrada certa (6f) e o re-slot de graça (8b3) vêm antes de qualquer
  mudança grande.
- Não rodar conta pesada nem ler o Bling no horário do galpão.
- Não fazer uma regra por empresa: a peça é uma, a empresa é parâmetro, e o espaço é do galpão.
- Não esconder o "não sei" atrás de um zero (a regra da casa: número errado é pior que número ausente).

---

## 7. Pra quem revisar este norte (o Codex)

O que conferir, além do texto:
1. **Contra o código de hoje**: cada "já existe" da seção 3 está mesmo lá (os módulos citados), e nenhum passo daqui contradiz
   uma regra do `docs/NORTE-WMS.md` (a separação da solta antes da master, a caixa fechada inteira, a área de defeito, o galpão
   dividido entre Girassol e GOOD).
2. **A ordem**: algum passo depende de outro que vem DEPOIS dele?
3. **Os furos**: alguma decisão que dá número errado quando falta dado (medida, peso, giro, planta)? Algum caso em que a
   sugestão manda o pesado pro alto, o A pro aéreo, ou 1 caixa num palete inteiro?
4. **O custo de cota e de CPU**: algum passo lê o Bling no horário do galpão, ou faz N leituras do estoque por pedido?
5. **O que falta**: alguma regra de armazém que o dono pediu (a seção 1) sem passo que a cumpra?
