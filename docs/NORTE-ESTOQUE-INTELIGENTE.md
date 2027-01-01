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

> **De onde vêm as regras** (o dono, 15/12: *"Vc realmente se baseou em wms do mercado com ideias e montar o nosso wms
> inteligente? Senao fica falho e capanga. Como vc montou? Fonte?"*): a 1ª versão foi escrita com os conceitos clássicos de
> armazém, sem uma pesquisa feita pra ela. Depois foi conferida com o SAP EWM, o Oracle WMS, o Microsoft Dynamics, o livro e o
> artigo de Bartholdi & Hackman (Georgia Tech) e estudos do setor. A conferência confirmou a espinha e achou 4 falhas, já
> corrigidas: o tamanho da casa (6f), os produtos que saem juntos (6d/6f), a empilhadeira intercalada (8b1) e o
> congestionamento (6f). As fontes e o que cada uma sustenta estão na seção 8.

Legenda: ⬜ a fazer · 🔄 em curso · ✅ feito (PR)

---

## 1. O que o dono quer evitar, e a regra que evita cada coisa

| O erro de hoje (palavras do dono) | A regra do sistema | Onde entra |
|---|---|---|
| "guardando coisa em lugar alto, que sai mto" | **O que sai muito fica embaixo e perto.** O que a separação vai pegar (a casa do produto) nunca é sugerido em nível de empilhadeira, só no chão ou na zona de ouro da estante. No alto fica só a reserva, em caixa master fechada. O estoquista que bipa o alto pra isso tem que confirmar e ouve o porquê. | 6d, 6e, 6f, 6g |
| "evitando movimentar empilhadeira à toa" | **Empilhadeira só pra reserva, e em lote.** A separação tira da casa, que fica embaixo. A empilhadeira desce caixa master na reposição, várias descidas numa volta só, fora do pico. Pedido de uma peça nunca manda descer palete. | 6f, 8b1, 8b2 |
| "ou colocar peso no alto" | **O pesado vai embaixo e o limite nunca passa.** Peso por posição, nível e módulo é TRAVA, não sugestão. Entre duas posições boas, o mais pesado fica na mais baixa. Dentro do palete, a camada mais pesada vai embaixo. | 6b, 6g, 6h |
| "deixando uma caixa só onde cabem 20" | **A posição do tamanho certo.** Primeiro completa a posição do mesmo produto que ainda tem espaço (na zona permitida). Depois vem a MENOR posição vazia em que cabe. O que ficou espalhado ou ocupando pouco vira tarefa de juntar. | 6b, 6c, 6g, 8b2 |
| "fazer o estoquista andar o menos possível" | **Menos visitas e mais perto.** Quem é mais visitado fica mais perto da bancada (o LUGAR é pela visita, não pelas peças). A casa guarda dias de PEÇAS, sem reposição a toda hora. A separação continua na ordem de andar. | 6d, 6e, 6f, 8b3 |
| "tudo tem q ser inteligente" | **O sistema propõe, aprende e mede.** Cada sugestão diz o porquê em uma linha. O desvio do estoquista é registrado e ensina. E um painel mostra se o galpão está melhorando (seção 6). | todos, 10e |

---

## 2. Os princípios (valem pra todos os passos)

1. **O sistema sugere; o estoquista confirma.** A sugestão vem pronta (bipar e guardar) e o estoquista pode escolher outra
   posição. Três níveis:
   - **RECUSA** o que é perigoso ou impossível: passa do peso, não cabe pela medida, área de defeito;
   - **PEDE CONFIRMAÇÃO, com o porquê,** o que é o erro que o dono quer acabar: a casa de um produto que sai muito indo pro
     alto, o pesado subindo. O estoquista pode ter razão (a casa cheia, a posição bloqueada), então ele confirma e o motivo fica;
   - **SÓ AVISA** o resto.

   O desvio fica registrado (com o motivo de um toque) e serve pra aprender (6c).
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
8. **Caixa com código é contada caixa a caixa.** Na posição com caixas com código (LPN), as peças e a medida são de CADA caixa
   (o registro dela, `resumo({ caixas: true })`); a posição perde o `por_caixa` e a `medida` próprios ao ser etiquetada. Toda
   conta daqui usa a caixa de verdade (quantas caixas, as peças e a medida de cada uma), nunca "as peças ÷ a última caixa
   conhecida do produto". A divisão só vale pra posição SEM código e com uma caixa só (a `medida` e o `por_caixa` dela).
9. **O papel da posição vem antes de qualquer nota.** Toda proposta de movimento (guardar 6g, repor 8b1, juntar 8b2, trocar
   8b3) primeiro aplica os papéis e as zonas, e só depois ordena o que sobrou:
   - a **CASA** ativa de um produto (6f) só RECEBE peça do produto dela, mesmo vazia: a casa de um produto não é destino de outro.
     Nenhuma proposta a esvazia pra reserva ou pra outra posição. Só a separação tira dela; só a troca de casa (8b3) muda o
     papel;
   - a **RESERVA** guarda caixa fechada. Peça solta de produto A/B não vai pra ela nem pra nível aéreo;
   - só depois vem a nota (completar o mesmo produto, o menor lugar, o peso, o caminho).

   "O destino é o que já tem mais" nunca passa por cima disso. O caso do Codex: a casa com poucas peças soltas e a reserva
   aérea com mais estoque não fazem a juntada esvaziar a casa no alto.

---

## 3. O que o WMS já sabe hoje, e o que falta saber

| Dado | Tem? | De onde |
|---|---|---|
| Endereços, ruas, prédios, níveis, apartamentos, estante × porta-palete, área de defeito | ✅ | `lib/galpao-planta` (+ ajustes do painel) |
| Quanto tem de cada produto em cada posição, quem contou e quando | ✅ | `lib/galpao-estoque` |
| Caixa master: Sim/Não por posição, peças por caixa, a MEDIDA da caixa, o código (LPN) | ✅ (a medida conforme a equipe conta) | `lib/galpao-estoque`, `lib/galpao-lpn` |
| Medidas das posições: vão, coluna, altura de cada longarina, folga até o teto, profundidade da estante; a altura livre e a CARGA de cada nível | 🔄 a rua A medida; o resto a equipe mede pela 📏 | `lib/galpao-medidas` |
| Como montar o palete (caixas por camada, em pé e deitada) | ✅ 6a (#1342) | `lib/galpao-palete` |
| Peso de cada produto (bruto/líquido, do Bling) e peso de cada posição, nível e prédio | ✅ | `lib/galpao-pesos` |
| Limites de peso (posição, nível, módulo, bandeja) | ✅ o dono deu (21/12, sem plaqueta de carga; ajustados na mesma manhã): por palete, o chão sem limite, o 02 até 1.300 kg, o 03 até 900, o 04 até 800, o 05 até 700, do 06 pra cima 600 kg; a bandeja da estante até 50 kg. O módulo não tem número | `lib/checkout/painel/relatorio-peso-galpao` › LIMITES |
| Saídas da separação (vezes e peças por produto e posição, por dia), curva ABC, "fundo da rua" | ✅ desde 05/12 | `lib/galpao-saidas` |
| O caminho do estoquista (ordem das ruas, voltas) | ✅ | `lib/galpao-caminho` |
| Vendas por produto de antes do WMS e previsão de vendas | ✅ por empresa | o histórico de vendas (Supabase) e a previsão do dashboard (`lib/checkout/historico`) |
| Produto frágil | ✅ | `fragil/` |
| **Onde fica a bancada de embalagem e a doca de entrada** | ✅ o admin marca no desenho (6e2a, 20/12); ⬜ **falta** o dono marcar | ✏️ Editar planta, nos 🏷️ Endereços (`lib/galpao-planta › marcos`) |
| **Até onde se alcança sem empilhadeira e sem escada** | ⬜ **falta** | o dono decide (D2) |
| A empilhadeira: até onde ela sobe e quanto levanta | ✅ Paletrans PTL 1654 Fast: 1.600 kg, até 5,40 m (o dono, 16/12); ⬜ **falta** quanto ela levanta lá no alto (a tabela de carga) | `CLAUDE.md` ("A empilhadeira e o palete"); D16 |
| **Quantas camadas a caixa aguenta empilhada; se pode deitar** | ⬜ **falta** (6a mostra a deitada só como "se pode deitar") | por produto, aprendido ou marcado (D4) |

---

## 4. Os passos, na ordem

| # | Passo | Estado |
|---|---|---|
| 6a | Como montar o palete (caixas por camada) | ✅ #1342 |
| 6b | Quanto cabe em cada posição, por produto | ✅ (6b1) a conta, `lib/galpao-palete › capacidade` · ✅ (6b2) o selo 🧱 no card da posição do 📍 Mapeamento |
| 6c | O retrato de hoje: o que já coube e o espaço mal usado — com tudo o que está na posição (o dono, 16/12: "checar c cada produto, seja cxa master, caixa solta, e ate ambos juntos, e ate produtos misturados de diferentes SKUs") | 🔄 ✅ (6c1) a aba 📏 Espaço: mal usadas e não fecham · ✅ (6c2) o "já coube" guardado toda madrugada · ✅ (6c3) a conta usa o "já coube" |
| 6d | O giro e a classe de cada produto | ✅ (6d1) a composição dos kits vendidos · ✅ (6d2) as visitas, as peças, a classe e o fluxo · ✅ (6d3) a afinidade · ✅ (6d4a) a temporada no giro (o ano passado) · ✅ (6d4b) a 🏠 Casas dizer que é pela temporada |
| 6e | O custo de cada posição (o mapa do esforço) | ✅ (6e1) a zona e o andar de cada posição · ✅ (6e2a) a 🧰 bancada e a 🚚 doca marcadas no desenho (D1) · ✅ (6e2b) os metros (≈) da bancada até cada posição |
| 6f | Picking × pulmão: a casa de cada produto e o mínimo/máximo | 🔄 ✅ (6f1) o tamanho da casa: o alvo, o mínimo e o máximo · ✅ (6f2a) a casa sugerida (a escolha) · ✅ (6f2b) as casas do galpão (as duas empresas, a rota) · ✅ (6f2c1) a aba 🏠 Casas dos 📊 Relatórios · ✅ (6f2c2) fixar e trocar a casa · ✅ (6f3) a separação tirando da casa |
| 6g | Onde guardar: a sugestão no 📥 Guardar | ✅ (6g1) a conta: a divisão, as travas e as notas · ✅ (6g2a) a rota da sugestão · ✅ (6g2b1) a sugestão na tela do 📥 Guardar · ✅ (6g2b2) o motivo de guardar fora da sugestão (e a confirmação do aéreo pra peça da casa), no 🕘 Histórico · ✅ (6g3a) a conta e a rota do plano da nota · ✅ (6g3b) o 📋 Plano da nota na tela |
| 6g4 | A peça solta junto das caixas fechadas dela, embaixo (D22 — o dono, 23/12) | ✅ (6g4a) o item com caixas e soltas · 🔄 (6g4b) a contagem e o mover: ✅ o estoque aceita a contagem com soltas · ✅ o ➡️ mover das duas · ✅ as telas (📍 Mapeamento) · ✅ (6g4c) a separação: o estoque tira a solta primeiro e mantém a marca, e a lista de separação diz "pegue a solta" · ✅ (6g4d) a entrada e a sugestão · ✅ (6g4e) as telas: a reposição, o volume e o histórico; Casas, Relatórios e o "já está em" conferidos no código |
| 8b1 | Reposição: descer caixa master do pulmão pro picking | ✅ (8b1a) a conta: quando, quanto, de onde, a falta da onda · ✅ (8b1b) a rota: a reposição de cada casa, com a fila e a reserva · ✅ (8b1c) abrir a caixa na casa (a operação, com histórico e desfazer) · ✅ (8b1d1) o fazer, no servidor · ✅ (8b1d2a) a tela ⬇️ Reposição · ✅ (8b1d2b) a tarefa na 📋 fila |
| 8b2 | Juntar e liberar espaço | ✅ (8b2a) a conta · ✅ (8b2b1) a rota (as duas empresas, as listas) · ✅ (8b2b2) a tarefa na 📋 fila · ✅ (8b2c) em lote com a reposição |
| 8b3 | Troca de lugar (o que sobe, o que desce) | ✅ (8b3a) a conta · ✅ (8b3b) a rota e a lista de sábado de madrugada · ✅ (8b3c) a tarefa e a casa gravada na troca |
| 8b4 | Contagem cíclica | ✅ (8b4a) a conta · ✅ (8b4b) a tarefa na 📋 fila (a contagem, o giro e a marca da divergência) · ✅ (8b4c) logo depois da reposição |
| 6h | Os limites de peso como trava | 🔄 ✅ (6h1) os limites do dono e a aba ⚖️ Peso (o maior de cada nível hoje, o que passou) · ✅ (6h2) a trava no 📥 Guardar e no ➡️ Mover · ✅ (6h4) os limites digitados no painel e a conta de cada posição · ✅ (6h3) as sugestões deixam de oferecer a posição que passaria: o 📥 onde guardar, a ⬇️ reposição, o 🧩 juntar e a 🔁 troca |
| 10e | O painel do resultado: o galpão está melhorando? | ✅ (10e1) o resultado de cada dia, gravado de madrugada · ✅ (10e2) o 🚶 caminho e a foto do espaço · 🔄 ✅ (10e3a) a rota e a conta da semana · ✅ (10e3b) a aba 📈 Resultado no 📊 Relatórios · ✅ (10e4) a ocupação das posições contadas, do galpão e por rua |

**Por que nessa ordem.** 6a–6e são a FUNDAÇÃO: o sistema só decide bem sabendo como o palete monta (6a), quanto cabe (6b), o
que o galpão já mostrou (6c), quem sai muito (6d) e quanto custa cada lugar (6e). Cada um usa só os de antes. 6f dá a cada
produto uma casa embaixo e põe o resto na reserva: é o que a sugestão de onde guardar precisa saber (quanto vai pra casa, quanto
vai pro alto). 6g é a DECISÃO de maior efeito: toda compra que chega já vai pro lugar certo e o galpão melhora sozinho, sem
mover nada do que está guardado. 8b1 repõe a casa a partir da reserva (precisa das duas, 6f). 8b2 e 8b3 consertam o que JÁ está
mal guardado (custa movimento, por isso vem depois da entrada certa). 8b4 mantém o número confiável, que é a base de tudo. 6h
entra quando o dono fechar os limites; até lá, a regra segura do 6g (o pesado não sobe) cobre. 10e mede se funcionou.

---

### 6a ✅ — Como montar o palete (caixas por camada) — PR #1342

- **O quê.** No 🚚 A guardar, cada produto com a caixa master medida mostra: quantas caixas a nota traz, quantas vão em cada
  camada (em pé; e deitada, quando cabe mais) e o desenho da camada vista de cima.
- **Por quê.** O dono: "como o funcionário vai colocar a caixa no pallet … se ele vai colocar de lado, se vão ser tipo cada
  andar com 5 caixas". Palete mal montado desperdiça a posição inteira, e é a base do "quanto cabe" (6b).
- **Como.** O palete montado é o PBR com as caixas: 103 cm de largura (o vão de 229 com 7,5 cm de folga de cada lado) por 125 de
  fundo (5 cm passando atrás). A camada mistura os dois sentidos da caixa em dois blocos, o padrão que os montadores usam.
  `lib/galpao-palete` (`camada`, `montar`, `noNivel`), na `main` desde o #1342.

### 6b — Quanto cabe em cada posição, por produto

- **O quê.** Pra cada posição medida e cada caixa master medida, o número de caixas que cabem:
  - **porta-palete:** camadas × caixas por camada. As camadas são a carga do nível (`cargaPalete`: a altura livre − a base do
    palete − 10 cm pra empilhadeira) ÷ a altura da camada. A área da camada é a do palete daquela posição (o vão dela, não o
    padrão), no máximo a do palete montado (103 × 125). O vão em que o próprio PBR não entra dá 0, pela largura. O NÍVEL DE
    CHAPA (a chapa inteira, 1 lugar) fica SEM NÚMERO: as caixas vão direto na chapa e o fundo dela não está medido (D12);
  - **estante:** a bandeja (largura × profundidade × altura livre), sem palete. Caixas por camada na área da bandeja, camadas
    pela altura livre menos 2 cm de respiro pra mão (D13).
  
  Junto vai o PESO: caixas × peso da caixa (o peso do produto × peças por caixa). Quando o limite (6h) existir, cabe o MENOR dos
  dois, a medida ou o peso. E o empilhamento: as camadas nunca passam do máximo que a caixa aguenta (D4), quando se souber.
- **Por quê.** Sem "quanto cabe" não há "onde cabe" (6g), nem "posição mal usada" (6c), nem máximo da casa (6f).
- **Como.** Uma função pura no `lib/` (na `galpao-palete` ou numa `galpao-capacidade`) que recebe a posição medida e a caixa e
  devolve `{ caixas, camadas, por_camada, sentido, limitado_por: 'altura'|'peso'|'empilhamento'|'largura', peso_kg }`, ou `null`
  sem medida. Mostrada no 📍 Mapeamento (o card da posição: "cabe 20 caixas de X") e usada por 6c, 6f e 6g.
- **Aceite (Codex).** Testada pela função de produção: o caso que não cabe na largura (vão estreito, B-01/D-01 de 1 palete)
  dá 0 com `limitado_por: 'largura'`; o nível de chapa fica sem número (`motivo: 'chapa'`), nunca a conta do palete; sem medida
  da posição ou da caixa dá `null` (nunca 0); o peso só limita quando há limite. Prova por mutação.
- **Feito (6b1, 15/12).** `lib/galpao-palete › capacidade(predio, nivel, caixa, lim)` e `lugarDoNivel`. Recebe o prédio e o
  nível da `lib/galpao-medidas › vista` e devolve `{ caixas, camadas, por_camada, altura_camada, limitado_por: null | 'largura'
  | 'area' | 'altura' | 'empilhamento' | 'peso', sentido: 'em_pe', lugar, deitada?, peso_kg? }`, ou `{ caixas: null, motivo:
  'sem_medida' | 'sem_caixa' | 'chapa' }`. O nível de chapa é o do prédio de 2 paletes com 1 lugar no nível (`aptos`); no prédio
  de 1 palete não dá pra distinguir, e a conta é a do palete.
- **O produto sem caixa mãe (16/12).** O dono: *"Da pra paletizar tb produto sem estar na caixa mae. Marteletes, plantadeiras,
  tem mtos itens q vem só a caixa unitaria sem estar em caixa mae"*. Sem caixa master, cada peça é uma caixa: a medida da
  embalagem de uma peça vem da tabela do Bling guardada (`lib/galpao-catalogo › medidaDaPeca`). O 🚚 A guardar monta o palete com
  ela ("N unidades, na caixa do produto"), e o selo do 📍 Mapeamento conta em unidades ("cabem 40 un. · tem 12"). O produto com
  caixa master conhecida nunca cai na conta da peça: ele vem em caixa mãe.
- **Feito (6b2, 15/12).** No 📍 Mapeamento, o item em caixa master ganha o selo "🧱 cabem 30 caixas · tem 8" (o "não cabe aqui",
  em vermelho, com o porquê no toque). A caixa da conta segue o princípio 8: com código, a de cada caixa (todas iguais até 0,5 cm;
  de tamanhos diferentes, sem selo); sem código, a 📏 da posição; sem ela, a última do produto, dita no toque. "Tem" só quando se
  sabe (as caixas com código, ou as peças fechando em caixas inteiras). Fora a área de defeito; sem medida, sem selo
  (`lib/galpao-palete › capacidadeDoItem`, `/localizacao-ver`).

### 6c — O retrato de hoje: o que já coube e o espaço mal usado

- **O quê.** Ler o galpão como ele está e:
  1. **o que JÁ COUBE** (o padrão de ouro): em cada posição com caixa master contada, quantas caixas estão lá:
     - **com código (LPN):** as caixas de verdade, cada uma com as peças e a medida dela (princípio 8). Só a posição em que
       TODAS as caixas do produto têm a MESMA medida (até 0,5 cm) vira observação daquela caixa; a posição com caixas de medidas
       diferentes não vira observação de tamanho nenhum (a soma de tamanhos diferentes não prova quanto cabe de um), mas
       entra na ocupação por volume (item 2), somando o volume de cada caixa;
     - **sem código:** as peças ÷ as peças por caixa DA POSIÇÃO, só com a `medida` e o `por_caixa` dela e a conta fechando em
       caixas inteiras. Sem isso, não há observação (nunca com a caixa de outra posição ou a última do produto).

     O MAIOR número já visto pra aquela caixa fica guardado como a capacidade observada. Ela só vale pra
     posições com a MESMA geometria útil: o mesmo tipo (estante ou porta-palete), a mesma largura de cada lugar (o vão ÷ os
     apartamentos do nível, ou a chapa inteira), o mesmo fundo (a profundidade da estante; o palete), a mesma altura livre ou
     carga, com até 1 cm de diferença. Nunca passa de uma posição pra outra MENOR ou de outro formato. Quando a observada passa
     da calculada (6b), vale a observada e a tela diz "já couberam 10 aqui". A observada só SOBE a conta da medida: nunca passa
     de uma TRAVA. Nem do peso (6h), nem do empilhamento da caixa (D4), nem de outra que vier. Quando um limite desses passa a
     existir ou muda, a observada é cortada por ele na hora (5 camadas observadas com o limite de 2 viram 2);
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
- **Feito (6c1, 16/12).** A aba **📏 Espaço** dos 📊 Relatórios (`GET /localizacao-espaco`, `lib/galpao-palete › retratoDoEspaco`,
  `lib/checkout/painel/relatorio-espaco-galpao`; só o admin, como os outros relatórios). Junta as duas empresas do galpão. A ocupação de uma posição é a soma, produto a
  produto, de quanto cada um ocupa do que caberia dele sozinho ali: caixa master, peça na caixa dela e SKUs diferentes juntos (o
  dono, 16/12). Uma posição com um item sem a conta fica "sem conta", com o porquê. Mal usada: abaixo de 20% (D7), e só com o
  estoque das duas empresas. Não fecha: o produto com mais do que a conta diz. O inventário em andamento (o dono, 16/12: *"os
  estoquistas ainda tao fazendo inventario"*): a posição sem nada contado não entra, porque não é "vazia"; cada posição mostra a
  data da contagem de verdade (`contagem_em`).
- **Feito (6c2, 16/12).** O que já coube fica guardado (`lib/galpao-ja-coube`, a etapa "o que já coube no galpão" da madrugada
  de cada empresa; o arquivo `galpao-ja-coube.json` na pasta dela). A observação é a do item 1 acima. A chave é o produto, a caixa
  (as três medidas em qualquer ordem, até 0,5 cm) e a geometria útil do lugar (`lugarDoNivel`, até 1 cm). Só sobe. Fica de fora:
  a área de defeito, o prédio ou o nível com medida pra conferir, e as medidas que não leram. Uma escolha minha: as caixas que
  somam MAIS volume do que o lugar tem não ensinam. Isso não é a equipe guardando melhor que a conta, é medida ou contagem errada,
  e uma observação errada guardada nunca sairia (só sobe). A rodada diz quantas são.
- **Feito (6c3, 16/12).** A conta do quanto cabe (a 📍 posição e o 📏 espaço) passa a valer o que já coube quando ele passa da conta
  das medidas (`lib/galpao-ja-coube › aplicar`), com as travas por cima: o empilhamento (as camadas que a caixa aguenta × o máximo
  por camada, em pé ou deitada) e o peso (o limite ÷ o peso de uma caixa). A trava que deixa no máximo a conta: vale a conta. Só pra
  caixa master (nunca a peça solta). O selo da posição diz "🧱 já couberam N caixas"; no título, a conta das medidas e de onde veio
  (a posição de mesma medida e a data da contagem). O arquivo que não lê: vale a conta.
- **Aceite (Codex).** A posição com código conta as caixas pelos registros delas (nunca as peças ÷ a última caixa do produto);
  a de caixas de medidas diferentes não vira observação; a sem código só divide com a medida e o `por_caixa` da própria posição;
  a observada nunca vira capacidade sem a medida da caixa (o retrato não inventa); ela só vale pra posição
  de geometria útil igual (o tipo, a largura de cada lugar, o fundo e a altura); duas posições de mesma altura e vão, mas com
  apartamentos ou profundidade diferentes, NÃO dividem a observada; a observada nunca libera passar do peso nem do
  empilhamento (D4), e o limite novo corta a observada antiga; a posição de defeito
  fica fora; a posição com dois produtos divide o volume (a soma, não um só); "não fecha" não vira tarefa duas vezes.

### 6d — O giro e a classe de cada produto

- **O quê.** Pra cada produto de cada empresa:
  - **visitas por dia**: quantas vezes alguém vai buscar, das saídas do WMS (`lib/galpao-saidas`, desde 05/12). Enquanto o WMS
    tiver pouco histórico, completa com o HISTÓRICO DE VENDAS (os pedidos com aquele produto por dia, do Supabase de cada
    empresa) e, pra frente, com a PREVISÃO (a do dashboard). A fonte de cada número fica dita;
  - **a classe ABC por VISITAS**: A = os que fazem os primeiros 80% das visitas, B até 95%, C o resto. É por visita e não por
    peças porque o que cansa é ir buscar: 100 peças numa ida custam uma viagem, 1 peça em 100 pedidos custam 100;
  - **o COI** (o índice cubo por pedido, o padrão do setor pra escolher lugar): o volume que o produto ocupa na casa ÷
    as visitas por dia. **Quanto MENOR, mais perto ele merece ficar**: muito visitado e pequeno ganha o melhor lugar; grande e
    pouco visitado vai pro fundo e pro alto;
  - **as PEÇAS por dia** (e o maior pedido comum, as peças de uma visita no percentil 95): é por elas que se calcula QUANTO
    guardar na casa e quando repor (6f, 8b1). A visita decide o LUGAR; a peça decide a QUANTIDADE. Duas visitas por dia de 100
    peças pedem 2.000 peças pra 10 dias, não 20;
  - **a sazonalidade**: produto C que a previsão diz que vai virar A (festa, volta às aulas) é tratado como A antes de virar;
  - **os que saem JUNTOS (a afinidade)**: pra cada par de produtos, quantas vezes foram no MESMO pedido ÷ quantas vezes foi um
    ou o outro (a medida usada pelos WMS — seção 8). O par de afinidade alta fica com as casas perto uma da outra (6f, 8b3): o
    pedido que leva os dois vira uma parada só. Lido dos pedidos conferidos (como as visitas, 6d2), só os pares com pedidos
    bastantes pra não ser acaso (D15).
- **Por quê.** É a base de "o que sai muito fica embaixo e perto". A ABC do 10b é por vezes OU por peças e só do WMS; a da
  decisão precisa ser por visitas, com histórico e previsão.
- **Como.** De madrugada, por empresa (peça única com a empresa como parâmetro), gravado em /data: `{ sku: { visitas_dia,
  pecas_dia, pecas_visita_p95, fluxo_cm3_dia, classe, coi, afins: [{ sku, afinidade, juntos }], fonte, dias_de_dado } }` (o fluxo é o
  volume que sai por dia: as peças × o volume de uma peça, da caixa master ÷ as peças dela — é o que dimensiona a casa, 6f). Produto novo, sem venda: classe "—" (não sabe), e o 6f e
  o 6g tratam como B até ter 14 dias de dado.
- **Aceite (Codex).** A classe é por visitas; o produto sem dado não vira C (vira "—"); kit e produto pai não entram (o kit sai
  pelos componentes, como na separação); as duas empresas não se misturam (o mesmo SKU nas duas são dois produtos).
- **Feito (6d1, 16/12) — a composição dos kits vendidos.** O dono: *"Kit é virtual no bling. Nao conta como produto mesmo, tanto q
  na Nf lança os produtos únicos qdo vende"*. O histórico de vendas é gravado do PEDIDO, onde o item é o SKU do kit
  (`lib/checkout/backfill-motor`). Pro giro de cada produto único, cada SKU vendido nos últimos 90 dias (`lib/galpao-vendas`) fica
  sabido como produto único, kit (com os produtos e as quantidades), pai de variação ou não achado (`lib/galpao-kits`, a etapa da
  madrugada). O mínimo de cota: o contado no galpão é produto único (o WMS não deixa contar kit), e o kit que já passou pelo checkout
  tem a composição guardada (`kit-estrutura.json`), achada pelo ID da tabela de produtos do Bling. Só o resto vai ao Bling: pelo
  porteiro, até 1.500 chamadas por noite, relido depois de 30 dias — o do checkout em 7 (a composição guardada lá não prova que
  ainda vale, e o ID veio da tabela, que pode estar velha: o código do detalhe é conferido, e o que não bate é buscado pelo código). O código vira cadastro pela mesma regra dos checkouts (`lib/checkout/produto-ativo`: nunca o excluído, o ativo
  antes). O kit com outro kit dentro desce até os produtos únicos (os componentes também são lidos). A empresa com o WMS desligado
  não gasta cota. O kit que não dá pra desmontar fica "não sei" (`explodir`), nunca zero nem o kit de dentro contado como produto.
- **Feito (6d2, 16/12) — as visitas, as peças, a classe e o fluxo** (`lib/galpao-giro`, a etapa da madrugada). **Uma mudança no
  desenho, e o porquê:** as visitas vêm dos pedidos **conferidos** no checkout (o que a equipe separou e conferiu de verdade, guardado
  30 dias), e não do histórico de vendas. No histórico, a venda do **Full** (que sai do galpão do Mercado Livre) não dá pra separar, e
  contaria como visita que ninguém fez. E o Full que chegou a ser finalizado no checkout também sai: o conferido passa a guardar a
  marca dele (`full_ml`, desde 16/12), e o encerrado como Full despachado já vinha marcado. O conferido guarda o kit inteiro: ele é
  desmontado pelo 6d1. Um pedido = uma visita ao
  produto (o mesmo produto por dois kits no mesmo pedido = uma). Classe por visitas: A até 80%, B até 95%, C o resto; com menos de 14
  dias de conferidos, ninguém tem classe. O produto sem visita na janela não entra (não vira C). O fluxo (cm³/dia) usa o volume da
  peça pela caixa master contada (a medida ÷ as peças) ou pela tabela do Bling; sem volume, sem fluxo. O item que não dá pra desmontar
  fica fora da conta e é dito (`nao_sabidos`). A sazonalidade: 6d4, abaixo.
- **Decidido (6d4, 16/12) — de onde vem a temporada.** A previsão do dashboard não enxerga data comemorativa: ela mistura o ritmo
  dos últimos 30 dias com a média do período (lib/checkout/historico › previsao-vendas), o que o giro já mostra. O sinal de temporada
  é o MESMO PERÍODO DO ANO PASSADO. O dono: "Se vc quiser saber pra tratar janeiro, pega do dashboard da girassol e da good o q
  vendeu de itens" — o histórico de vendas de cada empresa (o Supabase do dashboard, `vendas_historico`, que começa em jan/2026: o
  "ano passado" existe a partir de janeiro de 2027). O histórico vem do pedido do Bling: o Full vai junto (não dá pra separar) e o
  kit vem como kit (desmonta pela peça do 6d1). E só conta o produto que **ainda tem estoque** (o dono: "É só tem q ver se tem
  estoque ainda"): o que vendeu no ano passado mas não tem nada contado no galpão não ganha casa por temporada.
- **Feito (6d4a, 18/12) — a temporada no giro** (`lib/galpao-temporada`, dentro da etapa do giro da madrugada). A janela: os próximos
  30 dias, um ano antes (hoje 18/12/2026 → de 18/12/2025 a 16/01/2026). As vendas dela, do histórico de vendas da empresa, viram visitas
  (um pedido com o produto = uma visita, o kit desmontado — os kits vendidos na temporada também são lidos pelo 6d1) e a classe ABC do ano
  passado pela mesma conta do giro. O produto que lá era A ou B, **ainda tem estoque contado** (fora a área de defeito) e hoje está abaixo
  disso passa a valer a classe do ano passado, com o maior de cada número (visitas, peças, o maior pedido comum, o fluxo), marcado
  `temporada` — o arquivo do giro já leva a classe que vale, então as 🏠 casas, o 📌 fixar e o 📥 onde guardar a usam sem mudar nada.
  **O ano passado tem que estar inteiro no histórico:** a janela que começa antes do 1º dia guardado não é calculada (pela metade, diria
  que o produto vende menos do que vendeu) — o histórico começa em jan/2026, então a temporada passa a valer na virada pra 2027; até lá a
  linha da madrugada diz "ainda sem o ano passado". A temporada que não lê não derruba o giro dos conferidos: vai dita na linha.
- **Feito (6d4b, 18/12) — a 🏠 Casas diz.** O produto cuja classe veio da temporada mostra "📅 temporada (hoje C)" junto da classe; a
  nota conta quantos são ("vendem muito nesta época"); a temporada que não leu de madrugada vai dita por empresa (só vale a classe dos
  últimos 30 dias); a empresa ainda sem dias de venda bastantes diz que os da temporada entram mesmo assim.
- **Feito (6d3, 16/12) — os que saem juntos** (`lib/galpao-giro`, na mesma etapa). Dos mesmos pedidos conferidos: cada par de produtos
  do mesmo pedido conta uma vez por pedido, depois de desmontar os kits (os produtos de um kit são separados juntos, então o kit é o
  par mais forte que existe). A afinidade = os pedidos com os dois ÷ os pedidos com um OU o outro. Só conta o par com 10 pedidos
  juntos ou mais (D15) — na janela dos conferidos, 30 dias (o desenho falava em 60 com o histórico de vendas; com 30, o mesmo 10 é
  mais exigente). Cada produto guarda os 10 pares mais fortes (`afins: [{ sku, afinidade, juntos }]`, do mais forte ao mais fraco);
  sem par que chegue a 10, a lista vem vazia. O Full e o que não dá pra desmontar ficam fora, como nas visitas. Quem usa: o 6f (entre
  duas casas boas, a mais perto da casa do par de maior afinidade) e o 8b3.

### 6e — O custo de cada posição (o mapa do esforço)

- **O quê.** Cada posição ganha um custo de acesso e uma ZONA:
  - **🟢 ouro:** estante na altura entre o joelho e o ombro, e o nível 01 do porta-palete na frente da rua. Pega sem abaixar
    nem subir;
  - **🟡 mão:** estante baixa (agachar) ou alta mas no alcance; o nível 01 do porta-palete no fundo da rua;
  - **🟠 escada:** bandeja acima do alcance (D2);
  - **🔴 empilhadeira:** todo nível aéreo do porta-palete (02 pra cima);
  - **⛔ fora do alcance:** o nível que a empilhadeira não alcança (D16) não recebe palete.

  O custo soma o ANDAR (a distância da bancada de embalagem até a posição pelo corredor) e a ALTURA (a zona). Até o dono marcar
  a bancada (D1), o andar é a ordem de andar da separação mais a regra do "fundo da rua" do 10b (da metade pra trás).
- **Por quê.** Sem o custo de cada lugar, "perto" e "embaixo" são achismo. Com ele, o 6f e o 6g escolhem e o 8b3 mede o ganho.
- **Como.** Da planta (ruas, prédios, níveis), das medidas (a altura de cada nível: a zona sai da altura REAL da bandeja, não do
  número do nível) e do desenho da planta (o lugar de cada prédio). Uma vez marcada a bancada, a distância em metros sai do
  desenho na escala das medidas (vão + coluna). Refeito quando a planta ou as medidas mudam.
- **Aceite (Codex).** O nível aéreo do porta-palete nunca é 🟢 nem 🟡; a estante sem medida de altura fica "zona não sabida" (não
  chuta pelo número da bandeja); a área de defeito não tem custo (não é lugar de guardar estoque bom); o nível fora do alcance
  da empilhadeira (D16) nunca é sugerido pra palete, e o sem a altura da longarina medida fica "alcance não sabido".
- **Feito (6e1, 16/12) — a zona e o andar** (`lib/galpao-esforco`). Cada posição da planta (com o que o painel mudou: a chapa tem um
  lugar só) ganha a zona pela altura das medidas da equipe (`lib/galpao-medidas`): a estante pelo topo da bandeja (D2), o chão do
  porta-palete pela frente ou fundo da rua, o aéreo sempre 🔴 e ⛔ acima de 530 cm de longarina (D16). Sem a altura medida, a estante
  fica sem zona e o aéreo fica 🔴 com o alcance não sabido; o nível com a medida pra conferir também fica sem número. O andar é o
  prédio contado da entrada (D1 até a bancada ser marcada) e o fundo é a mesma regra do relatório 🔥 O que mais sai (da metade pra
  trás; rua de menos de 4 prédios não tem fundo). A área de defeito não tem zona nem andar. **Sem inventar peso** entre andar e
  subir: até a bancada ser marcada e as ruas medidas (6e2, os metros), `comparar` põe as posições em ordem — a melhor zona primeiro
  e, nela, a mais perto da entrada. É o que o 6f e o 6g usam pra escolher.
- **Feito (6e2a, 20/12) — a 🧰 bancada e a 🚚 doca no desenho** (D1). Na aba ✏️ Editar planta dos 🏷️ Endereços (só o admin), "🧰 Marcar
  a bancada" e "🚚 Marcar a doca" levam pro desenho da planta: o próximo toque nele vira o ponto (no lugar de escolher o prédio), com o
  zoom e o esticar descontados (`mapa-galpao › pontoDoToque`). O ponto fica nos ajustes da planta (`lib/galpao-planta-ajustes`,
  `marcos`, em px do desenho), com quem marcou no histórico; marcar de novo muda o lugar e "tirar" apaga. O desenho mostra as duas
  marcas pra todos (`marcarMarcos`). Ajustes ilegíveis = "não sei onde está", nunca "não marcada".
- **Feito (6e2b, 20/12) — os metros (≈) da bancada** (`lib/galpao-distancia`). Perguntado (o desenho bate com as medidas ao longo da
  rua, mas não foi feito em escala certinha em todas as direções), o dono escolheu "Aproximado pelo desenho". A escala sai das medidas
  da equipe: de cada prédio medido (vão + coluna) até o vizinho do mesmo lado, no desenho — a média das amostras a até 15% da mediana
  (o A-15→A-17 e o B-01, desenhados tortos, saem e são contados; com as ruas A e B medidas dá ~3,97 cm por px). O caminho é o mais
  curto da bancada até a FRENTE do prédio (o lado virado pro corredor da rua dele) andando pelo corredor (uma grade de 4 px; os
  prédios e as paredes desenhadas — atrás do E, da J par e da K — são parede, inclusive a fresta entre dois prédios; a diagonal não
  corta quina). Cada posição ganha `metros` no mapa do esforço (`lib/galpao-esforco`) e, na mesma zona,
  `comparar` põe a de menos metros primeiro — é o que a casa (6f) e o 📥 Guardar (6g) usam. Nos 🏷️ Endereços, tocar num prédio
  mostra "🚶 ≈ X m da bancada", e o cartão do ✏️ Editar planta mostra do mais perto ao mais longe. Sem a bancada marcada, sem
  escala (menos de 3 vizinhos medidos, ou mais de um terço torto) ou sem caminho = sem metros, com o motivo — e a ordem de antes.
  O que o desenho não tem (o mezanino, uma parede, uma pilha no chão), o caminho não vê.

### 6f — Picking × pulmão: a casa de cada produto e o mínimo/máximo

- **O quê.**
  - **cada produto A e B ganha uma CASA** (posição 🟢/🟡, de onde a separação tira) e **a RESERVA (pulmão)**: as caixas master
    fechadas em cima ou no fundo;
  - **o tamanho da casa é em PEÇAS, não em visitas** (6d). Dois limites diferentes:
    - o **ALVO**: o volume da casa pela **RAIZ QUADRADA do fluxo** (Bartholdi & Hackman — seção 8), em caixas inteiras. É a
      META: a entrada e a reposição miram nele. Dar a todo produto "N dias" (o jeito comum, chamado de "tempo igual") faz
      muito mais reposições que o necessário: o artigo mediu 1,45 vez numa rede de farmácias e 2,44 vezes numa empresa de
      telecom. O certo é dar a cada produto um espaço proporcional à raiz quadrada do volume que sai dele: o que sai muito
      ganha mais espaço, mas MENOS dias de cobertura que o que sai pouco. A conta: o volume que as casas somam (D5) × √fluxo do
      produto ÷ a soma das √fluxo de todos os produtos com casa;
    - a **CAPACIDADE**: o que cabe fisicamente na casa (6b). É a TRAVA: nunca passa.

    O **MÍNIMO**, o ponto de reposição, são as peças até a próxima rodada de reposição mais a folga (D5). Nunca fica abaixo do
    maior pedido comum (6d). E nunca fica acima da capacidade menos UMA caixa (a de mais peças da reserva). Assim, quando a casa
    cai do mínimo, sempre cabe pelo menos uma caixa inteira: a reposição nunca fica impossível com peça solta na casa. A casa em
    que nem "maior pedido comum + 1 caixa" cabe é PEQUENA DEMAIS pro produto. O sistema diz isso e propõe casa maior (8b3);
    enquanto isso, ela repõe quando a caixa couber e a lista de agora tira a caixa fechada inteira da reserva (a regra 3b);
  - **o C não tem casa fixa**: vai inteiro pra onde cabe melhor (6g). Como é pouco visitado, buscar no alto de vez em quando
    custa menos que ocupar um lugar bom.
- **Por quê.** É o que separa "andar pouco" de "empilhadeira à toa". A separação tira SEMPRE da casa, embaixo; a empilhadeira só
  desce a reserva, em lote. A lista de hoje já tira da solta antes da master (3b); a casa é a evolução disso. Casa medida em
  visitas sai pequena (o exemplo do Codex: 2 visitas de 100 peças por dia pedem 2.000 peças pra 10 dias, não 20) e faz nascer a
  reposição urgente que este plano quer acabar.
- **A casa guarda peças SOLTAS.** Hoje uma posição não junta as caixas com código (LPN) e as peças sem código do mesmo produto
  (`lib/galpao-estoque › levar`: "as caixas com código ficam numa posição só delas"). Por isso a casa é das soltas e a reserva
  é das caixas fechadas com código. A reposição ABRE a caixa na casa (8b1). Produto que sai em caixa fechada inteira (pedido
  de atacado, D11) pode ter a casa de caixas fechadas: aí a casa é de LPN e a reposição só leva caixa.
- **Como.** A casa é sugerida (6d + 6e: o menor COI na melhor zona) e o admin pode fixar ou trocar. Ela fica gravada no produto
  (por empresa), e a separação passa a preferir a casa às outras posições do mesmo produto. Na escolha:
  - **o tamanho da posição segue o alvo** (a raiz quadrada): o produto cujo alvo é uma bandeja não ganha um palete inteiro, e
    o que pede um palete não fica numa bandeja que vai pedir reposição todo dia;
  - **o par que sai junto fica perto** (6d): entre duas casas boas, a mais perto da casa do produto de maior afinidade;
  - **sem congestionar** (os guias de slotting — seção 8): com 2 ou mais estoquistas (a lista dividida, passo 9 do WMS), os
    produtos de mais visitas não se amontoam no mesmo corredor. Uma rua não leva mais que ~40% das visitas da classe A (D14):
    passando disso, a próxima casa boa vai pra outra rua.
- **Aceite (Codex).** O alvo sai da raiz quadrada do fluxo em volume (nunca "N dias" igual pra todos): pra dois produtos, um
  com 4× o fluxo do outro, o alvo do maior é 2× o do menor; o alvo e o mínimo saem das PEÇAS (nunca das visitas), em caixas
  inteiras; a capacidade física é
  trava; o mínimo nunca passa da capacidade menos uma caixa, então abaixo do mínimo sempre cabe uma caixa. O caso do Codex é
  coberto: casa de 1 caixa (100 peças) com 10 soltas é "pequena demais", dito, e não uma reposição impossível; a separação nunca manda à reserva aérea quando a casa cobre; a casa de um produto não é casa de outro; produto
  sem medida tem casa, mas sem máximo calculado (o "—" é dito); o mínimo maior que a casa é dito, nunca cortado em silêncio.
- **Feito (6f1, 16/12) — o tamanho da casa** (`lib/galpao-casa`, a conta pura). `partes` dá a fatia de cada produto A e B pela raiz
  quadrada do fluxo do giro (6d2); o produto sem fluxo (sem o volume da peça) fica de fora e é listado. `tamanho` dá, em peças:
  - o **alvo** = o volume da área × a fatia ÷ o volume da peça, em caixas inteiras (a caixa master; sem ela, a peça), pelo menos
    uma caixa e **pelo menos o mínimo + uma caixa** (encher até um alvo abaixo do mínimo deixaria a casa pedindo reposição assim
    que enchesse), com a capacidade de trava;
  - o **mínimo** (D5: 2 dias de peças, nunca menos que o maior pedido comum), nunca acima da capacidade menos uma caixa. Passou:
    fica no teto e vai dito (`minimo_cortado`);
  - a casa **pequena demais**, dita: nem o maior pedido comum + 1 caixa cabe (o caso do Codex);
  - o que não tem número fica sem: sem a medida da posição, sem máximo (—); sem o volume, sem alvo; sem o giro, sem mínimo.

  Falta o volume da área de picking (D5: o que as casas somam): ele vem de quem escolhe as casas (6f2).
- **Feito (6f2a, 16/12) — a casa sugerida** (`lib/galpao-casa › sugerir`, a escolha pura). Os produtos A e B escolhem na ordem do
  **COI** (o volume na casa ÷ as visitas; com o espaço pela raiz quadrada, √fluxo ÷ visitas): o menor primeiro, empate pelo mais
  visitado; o sem COI (sem o volume da peça) escolhe depois, pelas visitas. Cada um:
  - só **posição 🟢 ou 🟡** (6e1), nunca o alto, a escada, a sem zona ou a área de defeito;
  - a casa de um produto não é casa de outro, e a posição com **outro produto** contado não é sugerida (D17): tirar o que está lá
    é a troca de lugar (8b2). Quem **já está** numa posição boa fica nela (não mexe em nada), e fica antes de os outros
    escolherem, pra que o peso da rua dele já conte (o Codex, 16/12);
  - a **melhor zona** primeiro e, nela, perto da casa do **par de maior afinidade** já escolhido (a mesma rua, o andar mais perto);
    sem par, a mais perto da entrada;
  - **sem congestionar** (D14): a rua que passaria de ~40% das visitas da classe A fica pra depois. O 1º produto de uma rua sempre
    entra (o que sozinho passa dos 40% não tem como se dividir); sem rua abaixo do limite, vai pra menos carregada, marcado
    `congestiona`. Quem ficou onde já estava numa rua acima do limite junto com outros A também vai marcado (fica, mas dito);
  - a posição que se **sabe** pequena demais pro produto é pulada; a que não se sabe (sem medida) vale.

  O admin fixando ou trocando a casa, gravada no produto por empresa: o 6f2c2, abaixo (a tela é o 6f2c1).
- **Feito (6f2b, 16/12) — as casas do galpão** (`lib/galpao-casa › juntar` e a rota GET `/localizacao-casas`, só o admin). O galpão é
  um só: a escolha é UMA pras duas empresas, que disputam as mesmas posições boas. Cada empresa manda a parte dela (o giro, só A e B;
  o que está contado em cada posição, fora a área de defeito; as caixas master; se o inventário dela terminou). O mesmo SKU nas duas
  são dois produtos. Com o inventário de alguma andando (D18), só a posição onde o produto já está. A capacidade de cada casa é a da
  caixa master do produto ali (6b), e o volume da área de picking (D5) é o que as casas somam, só com todas sabidas (com uma sem
  conta, o alvo fica sem número, dito). Sem a resposta da outra empresa, nada é sugerido (502): a posição que parece livre pode ter
  o dela. O giro e a configuração que não leem vão ditos (a configuração ilegível conta como inventário andando, o lado seguro).
- **Feito (6f2c1, 17/12) — a aba 🏠 Casas dos 📊 Relatórios** (`lib/checkout/painel/relatorio-casas-galpao`, só o admin). A escolha da
  rota, desenhada: os números (com casa, pra levar, sem casa, pequenas demais), as notas (o inventário andando, o giro de cada empresa ou
  o que não leu, as medidas, a área de picking sem número, as visitas A por rua) e uma linha por produto na ordem da escolha: a foto, o
  nome (a rota passa a mandar o nome e a foto do que está contado), a casa com o link pro 📍 Mapeamento, se já está lá ou é pra levar, o
  alvo, o mínimo, o que cabe, pra quantos dias dá e o que precisa de olho (pequena demais, o mínimo cortado, a rua cheia, o par perto).
  Os sem casa vão embaixo, com o porquê. O que não se sabe é "—".
- **Feito (6f2c2, 17/12) — fixar e trocar a casa** (`lib/galpao-casas-fixas`, um arquivo por empresa; a rota POST
  `/localizacao-casa-fixar`, só o admin). Na aba 🏠 Casas: **📌 Fixar** (a sugerida vira a casa dele), **🔁 Trocar** (digita a posição),
  **Soltar** (volta a sugestão) e, no sem casa, **🏠 Escolher**. A fixada vale onde o admin pôs, em qualquer zona e mesmo com o
  inventário andando — a decisão é dele —, e toma a posição (nenhum outro produto é sugerido nela). Antes de gravar, a rota confere
  que a posição está na planta, que não é área de defeito, que o produto é A ou B no giro (o C não tem casa fixa) e que a posição não
  é a casa fixada de outro produto **nas duas empresas** (sem a resposta da outra: não fixa, 502). A fixada que deixou de valer (a
  posição saiu da planta ou virou defeito) é dita e o produto volta pra sugestão; fora da zona boa ou com outro produto contado, ela
  vale e vai dita.
- **Feito (6f3, 17/12) — a separação tira da casa primeiro** (`lib/galpao-separacao` › alocar, com a casa fixada que a rota da
  separação lê do arquivo da empresa). Na lista, a casa fixada do produto vem antes das outras posições do mesmo tipo (entre as soltas
  e entre as caixas master), e o "de onde tem menos" vale depois dela: a casa que cobre o pedido leva tudo, e ninguém vai na reserva; a
  que não cobre vai toda, e o resto sai pela regra de antes. A regra do 3b fica: a solta que não cobre ainda puxa a caixa fechada
  inteira, e abrir caixa é o último (a casa primeiro entre as que cobrem). Sem casa fixada, com a casa sem o produto, na área de defeito,
  marcada "não tem aqui" ou com o arquivo que não lê: a regra de antes — a separação nunca para por causa da casa. Só a casa
  **fixada** conta: a sugerida não muda a lista até o admin fixar.
- **Feito (16/12) — 📋 Inventário terminado** (`lib/galpao-configuracoes`, a chave nas ⚙️ Configurações de cada empresa; D18). O
  padrão é desligado: o inventário ainda anda, e a posição sem nada contado pode só não ter sido contada. Enquanto isso, a casa
  sugerida só usa as posições onde o produto já está. Ligada nas duas empresas do galpão, a posição sem nada contado vale como vazia.

### 6g — Onde guardar: a sugestão no 📥 Guardar

- **O quê.** Ao guardar um produto da nota (ou uma caixa que sobrou, ou uma devolução boa), a tela sugere A posição, com 2
  alternativas, e o porquê em uma linha ("📍 A-03-01-02 · completa o palete que já tem 8 desse produto · cabe mais 12"). O
  estoquista bipa a sugerida, ou outra; escolhendo outra, um toque diz o motivo (estava ocupada · não coube · outro).
  Pra nota grande, um PLANO DA NOTA: "chegaram 77 caixas = 4 paletes: o que falta pra casa vai pra A-01-01-01, 3 paletes pra
  reserva (B-05-03, B-05-04, B-05-05)".
- **Por quê.** É a decisão que mais pesa: tudo que entra passa por ela. Acerta a entrada e o galpão melhora sozinho, sem mover
  nada.
- **Como.** Em três etapas, nesta ordem:
  1. **DIVIDIR a quantidade** (6f), sempre em CAIXAS INTEIRAS, a mesma conta da reposição (8b1):
     - **pra CASA** vão as caixas que levam a casa até o ALVO, cada uma ABERTA INTEIRA lá (todas as peças dela ficam soltas
       na casa). Abre a caixa que ainda cabe INTEIRA na CAPACIDADE, mesmo que passe do alvo (o alvo é meta; a capacidade é
       trava). A caixa que não cabe inteira não abre: vai fechada pra reserva. Nunca uma caixa aberta pela metade (o caso do
       Codex: 80 soltas na casa, alvo 100, capacidade 300, chega 1 caixa de 100 → a caixa abre inteira e a casa fica com 180,
       dentro da capacidade; com capacidade 150, a caixa não abre e vai fechada pra reserva);
     - **pra RESERVA** vão as caixas fechadas que sobraram;
     - **as peças que a nota traz fora de caixa** (a quantidade que não fecha em caixas inteiras, ou o produto sem caixa
       master) são SOLTAS: vão pra casa até a capacidade; o que não couber vai pra uma posição 🟢/🟡 de peça solta do produto
       (a de 6g, com a mesma zona), nunca pra reserva aérea;
     - **a casa de caixas fechadas (D11)** recebe as caixas FECHADAS, com o código (LPN), sem abrir, como na reposição (8b1).
       Abrir ali produziria peça solta numa posição de caixas com código, que o `levar` não junta. As peças soltas da nota
       desse produto vão pra uma posição de solta 🟢/🟡 dele, nunca pra casa D11;
     - o produto C (sem casa) é todo "onde cabe melhor", com as mesmas caixas inteiras;
  2. **as TRAVAS de cada parte** (a posição sai da lista daquela parte):
     - pra TODAS: não cabe pela medida (6b, ou a observada 6c); passa do peso (6h; até lá, o produto acima de X kg por caixa,
       D3, não vai pra nível aéreo); área de defeito; posição de palete já com OUTRO produto (no porta-palete, um produto por
       posição; a estante pode dividir a bandeja, D6); a casa de OUTRO produto, mesmo vazia (princípio 9); posição que mistura
       caixa com código e peça solta do mesmo produto (a regra do `levar`);
     - **pra parte da CASA e pro A/B sem casa: a ZONA** — só 🟢/🟡. Isso vem ANTES de qualquer nota: um A com uma posição
       aérea pela metade NÃO tem essa posição oferecida pra peça que é da casa (o Codex: senão o "completar o mesmo produto"
       mandava pro alto o que a separação vai buscar);
     - **pra parte da RESERVA: 🔴/🟠** (o alto e o fundo), salvo quando não há nenhuma; aí o chão, dito;
     - sem as medidas, a posição continua possível, mas com o aviso "sem medida: confira se cabe" e atrás das medidas;
  3. **a NOTA de cada posição que sobrou**, nesta ordem de peso (dentro da zona que a trava deixou):
     1. **o mesmo produto, mesma caixa, com espaço**: completa antes de abrir outra (consolida já na entrada);
     2. **a reserva perto da casa**: a posição de reserva mais perto da casa do mesmo produto (a reposição desce menos);
     3. **o menor lugar em que cabe**: não usa porta-palete inteiro pra 1 caixa quando há bandeja que serve (a sobra de
        espaço conta contra);
     4. **o peso desce**: entre duas boas, a mais pesada na mais baixa;
     5. **o caminho**: entre duas iguais, a mais perto da doca (guardar anda menos) e na rua que o estoquista já vai passar.
- **Aceite (Codex).** Na casa D11 a caixa entra fechada, com o LPN, e a peça solta não entra nela; a divisão casa/reserva é em
  caixas inteiras: a caixa que vai pra casa (de peças soltas) abre inteira e só se cabe inteira
  na capacidade, e a que não cabe vai fechada pra reserva (o caso 80 + 100 com capacidade 300 e com 150); a peça solta da nota
  nunca vai pra reserva aérea; a trava nunca é passada pela nota (posição que não cabe nunca aparece, nem como alternativa); a peça da
  casa e o A/B sem casa NUNCA são sugeridos em nível aéreo, nem quando há posição aérea do mesmo produto pela metade; a reserva
  em caixa fechada vai pro alto, e é a única coisa que vai; bipar o aéreo pra peça da casa pede confirmação com o porquê (e o
  motivo fica no 🕘 Histórico); sem medida nenhuma, a sugestão diz isso e não finge certeza; a sugestão é de leitura (não reserva
  a posição; quem grava é o bipe, como hoje); a conta lê o estoque UMA vez (sem N leituras por posição). Teste com a função de
  produção, cenário a cenário: a divisão casa/reserva, as travas (com o caso do A aéreo pela metade) e as cinco notas.

- **Feito (6g1, 17/12) — a conta** (`lib/galpao-guardar-onde`, pura; quem lê os arquivos e mostra é o 6g2). `dividir`: as soltas vão
  pra casa até a capacidade (o resto, pra posição de solta 🟢/🟡); as caixas abrem INTEIRAS na casa até a meta, só a que cabe inteira na
  capacidade (o caso do Codex: 80 + 100 com capacidade 300 abre; com 150 vai fechada pra reserva); a META é o alvo ou, sem ele, o mínimo
  + 1 caixa (o piso do alvo); sem os dois, nenhuma abre (dito); sem a medida da casa, a caixa só abre se não passa da meta (dito); o C,
  e o A/B que ainda não tem casa, não têm parte da casa; o produto sem classe (menos de 14 dias de venda) vale como B; a casa onde o
  produto está em caixa master fechada não recebe nada até as caixas dela serem abertas (dito). `lugares`: as travas (defeito, a casa de outro, um produto por palete, até 2
  por bandeja — D6, a posição das caixas com código do produto — a entrada recusa ali —, o produto em outra forma na posição — a caixa
  fechada onde ele está solto, a solta onde está em caixa master, a caixa com outras peças ou de outra medida (até 2 cm por lado é a
  mesma) —, a casa dele (a parte da casa é do `dividir`), o que se SABE que não cabe — em caixas inteiras, na reserva —, a caixa de 25 kg acima do nível 01 — D3, a zona: a
  solta e tudo do A/B sem casa só 🟢/🟡; a reserva no alto, e no chão — dito — quando o alto não tem lugar) e as notas, nesta ordem: o
  mesmo produto, perto da casa, a medida conhecida, o menor que cabe, o peso desce (D19) e o caminho. Cada sugestão com o porquê em
  uma linha ("🔴 perto da casa (A-01-01-01) · cabe mais 100"). A casa de caixas fechadas (D11) fica pra quando o dono apontar uma.

- **Feito (6g2a, 17/12) — a rota** (GET `<prefixo>/localizacao-guardar-onde?sku=&qtd=`, em lib/checkout/rotas-galpao-local; qualquer
  sessão — é o estoquista). As duas empresas do galpão numa conta: a parte de cada uma (a da 🏠 Casas, com o detalhe de cada posição)
  lida UMA vez; a casa do produto (a fixada, ou a sugerida); a divisão; e, de cada parte fora da casa, a sugerida e 2 alternativas, com o
  que cabe em cada posição pela conta da caixa (a posição com outro produto contado: "confira se cabe"). Só as posições CADASTRADAS (a
  da planta sem etiqueta não se bipa — vale também pra 🏠 Casas). Sem a resposta da vizinha, nada no escuro (502); com a planta que não
  lê (as áreas de defeito somem), nada sugerido (409 — as casas também). A casa com outro produto contado não recebe (no palete) ou
  recebe com a conta como teto e o que sobra incerto (na bandeja com 1 outro), dito; a peça solta não vai pra posição sugerida pra caixa fechada; e o que
  não cabe nem na posição vazia (ou que só ele já enche) fica fora, mesmo dividida; a casa sem caixa master conta pela medida da peça; o
  giro que não leu vai dito na resposta (`avisos`), nunca como "sem classe" calado. É leitura.

- **Feito (6g2b1, 17/12) — a sugestão na tela** (`lib/checkout/painel/guardar.html`). O quadro do 📥 Guardar abre pedindo a sugestão pro
  que FALTA guardar do produto e mostra, em cima do campo da etiqueta: 🏠 quanto vai pra casa (e quantas caixas abrir lá — ou "nada vai
  pra lá agora"), 📦 as caixas fechadas pra reserva (com as peças) e 🧩 as peças soltas, cada parte com a posição sugerida, as 2
  alternativas e o porquê que a conta escreveu; os avisos, cada um uma vez. Só na etiqueta (na quantidade ela sai; o ↩ Outra posição
  volta com ela). É leitura: não trava o bipe — a que não veio (sem rede, a outra empresa, a planta) é uma linha, e o bipe segue. A
  quantidade que não é número inteiro de peças (kg, metro) não pede sugestão.
- **Feito (6g2b2, 17/12) — o motivo, no 🕘 Histórico.** Bipada uma posição que não é a casa nem uma das sugeridas (as alternativas
  contam como sugeridas), a tela pergunta o porquê num toque: estava ocupada · não coube · outro — ou ↩ Voltar, e bipa outra. A posição
  NO ALTO (🔴/🟠: a lista `alto` vem da rota, a zona é a do servidor) quando algo do que chega vai embaixo pede a confirmação com o
  porquê: a da casa e a solta ("no alto, só caixa fechada") e tudo do A/B sem casa ("este produto vai todo embaixo") — quem diz é a
  rota (`embaixo`, pela regra da zona da conta), a tela não adivinha pela classe. O motivo vai com o guardado (e na tentativa sem resposta, que volta igual); a
  rota confere (o que não é da tela: 400, depois da repetição) e a linha da entrada no 🕘 Histórico diz "fora da sugestão (A-01-01-01,
  A-01-02-01): estava ocupada". Sem a sugestão na tela (ainda chegando, ou que não veio), nada é perguntado: não há com o que comparar.
- **Feito (6g3a, 17/12) — a conta e a rota do plano da nota.** `lib/galpao-guardar-onde` › `encher`: o plano de uma parte — as posições na
  ordem da sugestão até cobrir as peças (na reserva, em caixas inteiras; a posição sem medida não entra — não se sabe quanto cabe — e o que
  sobra sem lugar certo é `falta`, dito). A rota `/localizacao-guardar-onde` ganha `encher=1` (cada parte com o plano dela) e `evitar` (as
  posições que o plano já deu a outro produto da mesma nota: a tela pede produto por produto e a posição de um não vai pro outro). As soltas
  ficam longe da caixa fechada também no plano (a sugerida e as do plano). Acerto achado no caminho: a caixa do A/B sem casa vai embaixo, e o
  porquê dizia "🟢 no alto (reserva)" — agora "embaixo, onde a separação pega".
- **Feito (6g3b, 17/12) — o 📋 Plano da nota na tela.** Um botão pequeno na nota aberta, ao lado do "🚫 Não vem pro galpão" (o quadro só
  abre quando a pessoa pede — o padrão das telas; só na nota com o que guardar). O plano é pedido produto por produto, com o que falta de
  cada um, e a posição que o plano deu a um não vai pro seguinte: 🏠 quanto pra casa e quantas caixas abrir, 📦 as caixas em cada posição
  ("A-01-02-01 12 cx · A-02-02-01 10 cx"), 🧩 as soltas, o que fica sem lugar certo e os avisos de cada produto; embaixo, o total ("🏠 1
  casa · 📦 22 caixas em 2 posições · 🧩 1 posição de soltas") e os avisos gerais, uma vez. O botão fecha (abrir de novo monta outro, com a
  contagem de agora); o que falha no meio para o plano ali, dito (os avisos gerais do que já veio ficam). O mesmo produto em mais de uma
  linha da nota é um plano só, com as linhas somadas (o Codex: senão cada linha mediria a casa vazia de novo). Passou de 300 posições já
  planejadas (o limite da rota), o plano para, dito. Leitura, como a sugestão: nada é reservado.

### 6g4 — A peça solta junto das caixas fechadas dela (embaixo) — decisão do dono, 23/12

**O caso.** A devolução de 1 peça do KJDD-E-187: o produto já estava em D-18-01-02 (164) e a sugestão foi B-08-01-01. O dono: "o aonde
guardar, sempre deve procurar guardar onde já tenha o produto no estoque. agrupando os SKUs juntos. Isso q tem q priorizar." Perguntado
caso a caso (23/12):
- o produto só em caixa fechada NO ALTO: "aí tranquilo, manda guardar num local novo embaixo e fácil" — é o que a conta já faz (a zona
  vem antes de qualquer nota: peça solta nunca sobe);
- o produto em caixa fechada EMBAIXO, com espaço: "pede pra colocar junto sim, é melhor" — **é o que muda** (D22).

**Por que não é só soltar a trava.** A contagem de uma posição guarda UM item por produto, com uma marca só: `master` (tudo ali é caixa
fechada, com as `por_caixa` e a medida). Hoje a peça solta que entra numa posição de caixa fechada faz a conta não fechar em caixas
inteiras, e a marca cai (`lib/galpao-estoque` › a entrada: `total % por_caixa`): a posição inteira passa a valer como peça solta — a
separação deixa de saber que ali há caixas inteiras, a reposição não desce caixa de lá, e o "quanto cabe" troca a medida da caixa pela
da peça. Por isso o ➡️ Mover recusa hoje ("leve as soltas pra posição das soltas") e o `lugares` do 6g trava a posição — a entrada pela
nota não recusa: quem bipa ali por conta própria derruba a marca, calado (o 6g4d conserta junto). Pra
pôr junto sem perder as caixas, o item precisa saber **quantas das peças dele ali estão soltas**.

**Os passos** (um PR cada; até o 6g4d entrar, nada muda no galpão: a peça solta continua indo pra posição nova embaixo, e o 📍 Onde
guardar diz o porquê — #1556):
- **6g4a — o item com caixas fechadas E soltas.** No item `master`, o campo `soltas` (inteiro ≥ 0; sem ele, 0): `qtd` continua o total
  de peças; as caixas fechadas são `(qtd − soltas) ÷ por_caixa`, e isso tem que fechar em caixas inteiras. Quem lê `qtd ÷ por_caixa`
  como "caixas" passa a ler pela peça única que faz essa conta (a separação, a reposição, o juntar, a troca, o quanto cabe, o retrato,
  o peso). Só a posição de caixa master SEM código (as 📦 com código continuam só de caixa fechada). **Aceite:** a contagem antiga (sem
  `soltas`) lê igual a hoje; um teste por consumidor com 3 caixas de 10 + 2 soltas (32 peças) dá 3 caixas, nunca 3,2 nem "tudo solto".
- **6g4b — a contagem e o ➡️ Mover dizem as duas.** O 📍 Mapeamento, ao contar uma posição de caixa master, pergunta as caixas e as
  soltas ("3 caixas de 10 + 2 soltas"); o card mostra assim. O mover leva caixa inteira ou solta, e diz qual. **Aceite:** contar 32 com
  "3 caixas + 2 soltas" grava `soltas: 2` e mantém a marca; contar 32 dizendo só "caixas de 10" continua recusado (não fecha).
- **6g4c — a separação tira a solta primeiro, na mesma posição.** A regra do dono de 05/12 continua ("a separação tira primeiro da
  unidade solta"; "nunca deixar uma caixa master semiaberta"): na posição com as duas, as soltas saem antes de abrir caixa; abrir
  caixa ali com soltas presentes soma as que sobraram às soltas (não é mais "caixa semiaberta": é caixa fechada + soltas contadas).
  **Aceite:** pedido de 3 peças numa posição com 3 caixas de 10 + 2 soltas → sai 2 soltas + 1 de uma caixa aberta; ficam 2 caixas + 9
  soltas, com a marca.
- **6g4d — a entrada e a sugestão.** O 📥 Guardar aceita a peça solta na posição de caixa fechada do produto quando ela é EMBAIXO
  (🟢/🟡) — soma em `soltas`; no alto continua recusando. O `lugares` deixa de travar essa posição pra parte solta (a nota 1, "o mesmo
  produto", passa a valer pra ela), com o lugar que sobra pela medida da PEÇA. **Aceite:** o caso do dono — produto em caixa fechada
  embaixo com espaço → a 1ª sugestão é a posição dele; em caixa fechada no alto → posição nova embaixo, dito; sem a medida da peça →
  "confira se cabe", nunca um número.
- **6g4e — as telas que mostram a posição** (📥 Guardar, 🧭 roteiro, 🏠 Casas, ⬇️ Reposição, 🧩 Juntar, 📊 Relatórios): onde hoje diz "N
  caixas", diz as caixas e as soltas. **Aceite:** nenhuma tela mostra as 32 peças como "3 caixas" nem como "32 soltas".

- **Feito (6g4a1, 23/12) — a peça que lê.** `lib/galpao-forma-item` › `formaDoItem(it)` → `{ caixas, soltas, por_caixa }`: no item `master`,
  as caixas são `(qtd − soltas) ÷ por_caixa`; o que não fecha em caixas inteiras é `null` (não se sabe — nunca 3,2, nunca arredondado); sem
  `soltas` (toda contagem de hoje) lê igual a sempre. O quanto cabe (`lib/galpao-palete` › `capacidadeDoItem`: o `tem`) e a troca
  (`lib/galpao-troca` › `caixasDe`) já perguntam a ela. A posição lida pra fora (`lib/galpao-estoque`: `ondeEsta`, as listas) leva o
  `soltas` do item; a marca que vai pro destino de um ➡️ mover de caixas inteiras não leva. **Nada grava `soltas` ainda** — no galpão,
  nada muda. O 🧩 juntar continua tratando a posição com soltas como "não é só caixa fechada" (não mexe nela) até o 6g4a2.
- **Feito (23/12) — o estoque grava e mantém (a parte do `lib/` dos 6g4a2, 6g4b e 6g4c).** Ainda sem tela: nada grava soltas no galpão.
  - *A contagem* (`lib/galpao-estoque` › `definir`): com o Sim e as peças por caixa, aceita `soltas` — as caixas são `(qtd − soltas) ÷
    por_caixa`, inteiras e pelo menos uma. Recusa, com o porquê: sem o Sim ou sem as peças por caixa; mais soltas que peças; tudo solto
    ("não é caixa master fechada — conte sem a marca"); o que não fecha. Sem `soltas`, a contagem de sempre.
  - *A separação* (`separar` → `lib/galpao-forma-item` › `depoisDeTirar`), só na posição que TEM soltas: a solta sai primeiro; saindo
    caixa inteira a marca fica; abrindo caixa, o que sobrou dela soma às soltas e a marca fica (o aceite: 3 de "3 caixas + 2 soltas" → 2
    caixas + 9 soltas); sem caixa fechada sobrando, a posição vira de peça solta. Na posição SÓ de caixas, como sempre (a aberta vira "não").
  - *A entrada* (`guardar` → `depoisDeEntrar`), só na posição que já tem soltas: caixa inteira não mexe nelas, peça solta soma. Na posição só
    de caixas, como sempre ("não") — é o 6g4d que muda, embaixo.
  - *O ➡️ Mover*: neste passo a posição com caixas e soltas era recusada (a conta pelo total derrubaria a marca, calada); o mover das duas
    entrou no passo seguinte (abaixo).
  - *O 🧩 juntar* não mexe na posição com soltas (nem de origem, nem de destino).
  - **A ordem que falta:** ~~o mover das duas~~ e ~~a tela do ➡️ Mover perguntar o que vai~~ e ~~a lista de separação entender a solta (6g4c)~~ (feitos, abaixo) → ~~as telas da
    contagem (6g4b)~~ (feito, abaixo) → ~~a entrada e a sugestão (6g4d)~~ (feito, abaixo) → ~~as outras telas (6g4e)~~ (feito, abaixo).
- **Feito (23/12, 6g4b) — a contagem do 📍 Mapeamento pergunta as soltas** (`lib/checkout/painel/soltas-mover-galpao.js` ›
  `soltasHtml`, `soltasDoCampo`, `contadoTxt`, `tagHtml`; `localizacao.html` › `lancar` e `gravarContei`; a rota `/localizacao-definir`).
  É a 1ª tela que GRAVA soltas no galpão. Com o Sim da caixa master, embaixo de "peças por caixa" aparece "🧩 soltas junto" (em branco =
  nenhuma; some com o Não). O total continua sendo o total: 32 com caixas de 10 e 2 soltas grava "3 caixas de 10 + 🧩 2 soltas"; 32 com
  caixas de 10 e sem soltas continua recusado, e o aviso agora aponta o campo. A ✏️ Contagem Total já traz as soltas que a posição tem;
  o produto na posição ganha o selo "🧩 2 soltas" ao lado do 📦. Soltas que não valem (mais que o total, tudo solto, letra) param na
  tela; se chegarem à rota, ela responde 400 com o porquê. A posição com soltas **não ganha código de caixa** (o Codex, #1645): fica fora do
  🏷️ Etiquetar (a linha, o Sim da contagem, o 🏢 prédio todo e a lista), e o servidor recusa dar código às "caixas de lá" — a conta pelo
  total faria das soltas uma caixa; as soltas saem antes (➡️ Mover). O 📏 Medir dela confere as caixas por (peças − soltas).
- **Feito (24/12, 6g4e, 1ª parte) — as contas que leem a posição com caixas e soltas.** As telas do 6g4e quase não fazem a conta
  sozinhas (mostram o que o servidor manda): o que estava errado era quem LÊ a posição.
  - *A ⬇️ reposição*: a reserva com soltas junto travava ("diga o que vai: caixas fechadas ou soltas") — agora desce UMA caixa fechada e
    as soltas ficam (`lib/galpao-estoque` › `abrirCaixa`); e a conta do que pode descer não toma as soltas por caixa (`lib/galpao-reposicao`
    › `caixasDoLivre`, `sol`: 3 caixas de 10 + 12 soltas são 3, não 4).
  - *O volume do 🗺️ Mapa* (`lib/galpao-catalogo` › `volumeNaPosicao`): as caixas cheias são as de (peças − soltas).
  - *O 🕘 Histórico do ➡️ Mover*: a linha leva a `forma` e diz "(📦 em caixa fechada)" ou "(🧩 soltas)".
  - *Conferido, sem mudança:* o 🧩 juntar não mexe na posição com soltas; a 🔁 troca e o "quanto cabe" já leem por `lib/galpao-forma-item`.
  - *Conferido no código das telas (24/12, 2ª parte — sem mudança):* o 📥 "📍 Já está em…" mostra as PEÇAS da posição (`guardar.html` ›
    `it.onde`: "A-01-01-01 (32)"); as 🏠 Casas e os 📊 Relatórios mostram peças, volume e ocupação que o servidor manda (nenhum lê
    `master`/`por_caixa` pra dizer "N caixas"); a ocupação e o volume já descontam as soltas (`lib/galpao-palete`, `lib/galpao-catalogo`).
    Nenhuma mostra 32 como "3 caixas" nem como "32 soltas". Não foi aberto no navegador com uma posição mista de verdade — foi leitura do
    código; se alguma tela aparecer errada no galpão, é print e conserto.
- **Feito (23/12, 6g4d) — o 📥 Guardar aceita e sugere a peça solta junto das caixas fechadas, embaixo.** É o que muda pro estoquista.
  - *A entrada* (`lib/galpao-estoque` › `guardar`, `junto`; a rota `/guardar-posicao` diz a zona do servidor — `lib/galpao-esforco`): a peça
    solta que chega na posição só de caixas fechadas do produto — EMBAIXO (🟢/🟡), a marca das caixas fica e as que chegam viram `soltas`
    (a resposta diz, e a tela: "🧩 junto das caixas fechadas"); NO ALTO não entra (409 `alto`, nada guardado, com o porquê) — antes a
    marca caía, calada; a zona que não se sabe (o mapa que não leu), como sempre. A caixa inteira entra em qualquer das duas, como sempre.
  - *A sugestão* (`lib/galpao-guardar-onde` › `lugares`, `juntoDasCaixas`): a posição dele em caixa master sem código, com as peças por
    caixa e a conta fechando, deixa de ser trava pra parte solta — entra como "o mesmo produto" (depois da posição onde ele já está
    solto), com o porquê "junto das 📦 caixas fechadas desse produto". O que a contagem não deixa juntar (sem as peças por caixa, a
    conta que não fecha, as caixas com código) e a posição especial (o C-00) continuam de fora, com o porquê de sempre.
  - *O lugar que sobra* (a rota `/localizacao-guardar-onde`): a parte da posição que as caixas ocupam (as de lá ÷ as que cabem, pela
    medida da caixa — a da posição ou a última do produto) sai, e o resto conta pela medida da PEÇA, menos as soltas de lá. Sem a medida
    da peça, do prédio ou da caixa: "confira se cabe", nunca um número.
  - *Ficou como estava (anotado, não é deste passo):* a CASA do produto contada em caixa fechada continua sem receber soltas na divisão
    (`dividir`, `casa.master`); e as soltas não vão pra posição que o MESMO plano sugeriu pras caixas da mesma nota (`evitarSolta`) — a
    ordem em que se guarda mudaria o que a posição vira.
- **Feito (23/12, 6g4c) — a lista de separação na posição com caixas fechadas e soltas** (`lib/galpao-separacao`, `lib/galpao-estoque` ›
  `separar`, a tela `separar.html`). `scripts/teste-galpao-soltas-separacao.js`.
  - A posição mista entra na regra como as DUAS coisas: as soltas dela são unidade solta (saem antes de abrir caixa), as caixas são
    caixa master. A regra do 3b não muda: a solta que cobre, só ela; a que não cobre, as caixas inteiras que cabem e a solta no resto;
    abrir caixa é o último. As SOLTAS que outra lista ainda vai pegar ali não contam de novo (a caixa inteira reservada não gasta
    solta). O "não tem aqui" leva embora as soltas que faltava pegar na posição. A posição mista que não fecha em caixas inteiras
    segue como caixa master de sempre.
  - A posição da lista guarda `soltas` (quantas ela manda pegar soltas ali) e `soltas_pegou`; a tela diz **"🧩 2 soltas + 📦 1 fechada
    de 10"** e, quando são só as soltas, **"(não abra caixa)"**.
  - O bipe diz à contagem quantas das peças saem soltas (`das_soltas`): a contagem tira o que a LISTA mandou (a caixa inteira é caixa).
    Sem dizer (o bipe fora de lista), a solta primeiro, como antes.
  - **Nada do que sai da posição mista é "caixa aberta esperando fechar"**: o que sobra da caixa aberta ali soma às soltas (a marca fica).
    Quem diz como a posição ESTAVA na hora do bipe é a contagem (`forma`: 'mista', 'master' ou 'solta'), não o que a lista planejou —
    outra lista, um ➡️ Mover ou uma recontagem podem ter mudado a posição. Mista: o que saiu fica fora da conta da caixa aberta e as
    soltas que a lista manda pegar ali são refeitas com o que ficou (o bipe parcial não faz o próximo abrir outra caixa à toa); se não
    sobrou caixa fechada, a posição da lista deixa de ser de caixa. Só de caixas: a regra de sempre (a caixa aberta espera fechar).
    De peça solta: se esta lista tem ali uma caixa aberta esperando fechar, o que sai é do resto dela (a conta de sempre); se não
    tem, tudo o que saiu é peça solta e fica fora da conta (nunca uma caixa aberta que esta lista não abriu). A posição da lista que PASSA a ser de caixa (recontada)
    começa a conta da caixa aberta dali. O aceite: 3 peças em "3 caixas de 10 + 2 soltas" → 2 soltas + 1 de uma caixa; ficam 2 caixas +
    9 soltas e a lista conclui.
  - O bipe que não terminou (o acerto) refaz a mesma conta.
- **Feito (23/12) — o ➡️ Mover da posição com caixas fechadas e soltas (`lib/galpao-estoque` › `levar`, a rota `/localizacao-mover`).**
  Quem move diz O QUE vai — `forma: 'caixas' | 'soltas'` — porque a quantidade sozinha não diz (10 peças: a caixa de 10 ou dez soltas?).
  - Sem dizer, só vai TUDO (a posição inteira: no destino sem o produto ela chega igual, com a marca, a 📏 e as soltas). Uma parte sem
    dizer é recusada, e a recusa leva `tem: { caixas, por_caixa, soltas }` pra tela perguntar.
  - As **soltas** (até as que há) chegam como peça solta; as **caixas** (inteiras, até as que há) levam a marca e a 📏, sem as soltas.
  - Na origem fica o que ficou: sem soltas, só caixas (o campo sai); sem caixa nenhuma, posição de peça solta ("não").
  - O destino que JÁ é misto soma: caixa inteira não mexe nas soltas, peça solta soma a elas (de qualquer origem).
  - O mover **não cria** posição mista: a solta (ou a posição inteira) que iria pra uma posição SÓ de caixas fechadas é recusada com o
    porquê — juntar a solta às caixas é o 📥 Guardar embaixo e com espaço (6g4d).
- **Feito (01/01/2027, auditoria do GPT, GW07) — o ➡️ Mover também junta a solta às caixas fechadas, sem apagar a marca.** O defeito: 2 soltas
  movidas pra uma posição de 3 caixas de 10 davam 32 certo e a posição esquecia que eram caixas (sem a marca, as peças por caixa e a 📏). O
  dono: "a preferência é guardar as soltas embaixo, fácil de pegar. Se essas caixas mãe estiverem embaixo no piso ou 1 nível acima é tranquilo"
  … "Se já tem solta, junta com as soltas dela" … "Sendo embaixo ou onde o funcionário alcança fácil, tanto faz" … "não dá pra deixar esse
  defeito não".
  - **Onde a mão alcança** (`lib/galpao-esforco` › `pegaSemSubir`, a mesma conta no 📥 Guardar e no ➡️ Mover): junta — "3 caixas de 10 + 2
    soltas" — e a mensagem diz onde há outras soltas do produto. No porta-palete vale a altura da longarina (até 160 cm), não o número do
    nível: em 01/01, metade dos 02 do galpão estava entre 63 e 110 cm (alcança) e a outra metade a 2 m ou mais (não alcança).
  - **No alto:** recusa antes de gravar, e diz em que posição as soltas dele estão.
  - **O que não se sabe** (a origem sem a resposta de caixa; a posição de caixas sem as peças por caixa, ou que não fecha): pergunta antes. A
    altura que não leu não recusa: entra dito como é.
  - **Ficou como estava:** a 📦 caixa fechada movida pra uma posição de peça solta vira solta (ao pôr a caixa na casa, ela costuma ser aberta).
  - A `forma` numa origem que não é mista (a tela atrasada) é recusada; a posição mista que não fecha (arquivo torto) não move até
    contarem de novo. O `envio` leva a `forma` (caixas e soltas não são o mesmo movimento). `scripts/teste-galpao-soltas-mover.js`.
  - **Feito (23/12) — a tela do ➡️ Mover pergunta o que vai** (`lib/checkout/painel/soltas-mover-galpao`, injetada no 📍 Mapeamento): no
    quadro do Mover da posição e no "Mover daqui" do produto, quando o lugar tem caixas fechadas E soltas, o campo "O que vai" (📦 caixas ·
    🧩 soltas · tudo) antes da quantidade. Sem escolher, não pergunta nem manda; as caixas em peças fechando caixas inteiras; "tudo" põe a
    quantidade da posição e vai sem `forma`. A pergunta e o aviso de feito dizem o que foi. A recusa de quem mudou (`tem`, `mudou`)
    recarrega a posição (ou o produto), com o aviso. Na posição de sempre, nada muda. O 📍 Mapeamento é a única tela que
    chama `/localizacao-mover` (conferido no código); como a 🔁 troca e a ⬇️ reposição executam o movimento delas numa posição com soltas
    fica pra conferir no 6g4e (o 🧩 juntar não mexe na posição com soltas).

**O que NÃO muda:** peça solta no alto; a posição das 📦 caixas com código; "um produto por posição" no porta-palete; a casa (toda casa é
de peças soltas — D11).

### 8b1 — Reposição: descer caixa master do pulmão pro picking

- **O quê.** A tarefa "⬇️ Repor X: descer 3 caixas da B-05-03 pra A-01-01-01".
  - **Quando nasce.** A casa caiu do mínimo (🟢/🟡). Ou a DEMANDA DE AGORA passa do que a casa tem: aí é 🔴, porque a
    separação vai faltar. A **demanda de agora** são as peças do produto AINDA NÃO SEPARADAS dos pedidos da fila do checkout,
    contadas UMA vez. O pedido que está numa lista aberta também está na fila (NORTE-WMS, "A reserva"), então não soma duas
    vezes. O que já foi separado e espera o checkout não conta: já saiu da posição (a conta do `separadoDaFila` de
    `lib/galpao-separacao`). Exemplo: 1 pedido de 90 peças, numa lista aberta e na fila, com 100 na casa, é demanda de 90, não
    de 180, e não é 🔴.
  - **Quanto.** Caixas inteiras, contadas pelas peças de CADA caixa (princípio 8), até o NÍVEL DE REPOSIÇÃO:
    - na 🟢/🟡: o ALVO;
    - na 🔴: o MAIOR entre o alvo e "a demanda de agora + o mínimo". Assim a casa cobre a onda e ainda fica com o mínimo pro
      que vier depois (o exemplo do Codex: 80 na casa, alvo 100, mínimo 20, capacidade 300, demanda de agora 150 → repõe até
      170, não até 100);
    - sempre sem passar da CAPACIDADE física (trava). Abaixo do mínimo com o nível já passado, desce UMA caixa, a que couber.

    **A falta que a reposição não cobre sai da reserva.** A regra é uma só, seja qual for o motivo. Conta-se o que a casa terá
    depois das caixas inteiras que CABEM. Se isso ainda não cobre a demanda de agora, a diferença sai DIRETO da reserva, em
    caixa fechada inteira (a regra 3b da separação: caixas fechadas inteiras, nunca uma aberta pela metade). Os motivos podem
    ser: a demanda passa da capacidade; nenhuma caixa inteira cabe na folga que sobrou; ou a reserva não tem caixa que caiba.
    A tela diz "a casa não comporta a onda: N caixas saem da reserva".

    **A falta menor que uma caixa vai EM ETAPAS**, pela regra 3b como ela já é (`lib/galpao-separacao`). Primeiro a onda tira
    tudo o que a casa tem (a solta antes da master). Depois as caixas fechadas que cabem INTEIRAS no que falta. Por fim abre UMA
    caixa da reserva só pro resto, e a SOBRA dela vai pra posição das soltas, que é a casa. A casa tem espaço nessa hora, porque
    a onda acabou de esvaziá-la, e a capacidade cabe pelo menos uma caixa (o mínimo fica abaixo da capacidade menos uma caixa,
    6f). Nenhuma caixa fica aberta pela metade e nada é pego a mais. Os exemplos do Codex:
    - 80 na casa, capacidade 150, mínimo 20, demanda 90, caixas de 100: a onda tira as 80 da casa, abre 1 caixa, tira 10, e as 90
      que sobram vão pra casa (90 ≤ 150);
    - 250 na casa, capacidade 300, mínimo 100, demanda 280, caixas de 100: tira as 250, abre 1 caixa, tira 30, e as 70 vão pra
      casa.

    Só a casa PEQUENA DEMAIS (6f, a que não comporta uma caixa) manda a sobra pra outra posição de solta 🟢/🟡 do produto, nunca
    pra reserva aérea. Depois da onda, a tarefa é refeita com o estoque novo. Nunca uma caixa aberta no pulmão.
  - **De onde.** A posição da reserva com MENOS caixas do produto primeiro (esvazia e libera a posição) e, empatando, a mais
    antiga (o que entrou primeiro sai primeiro).
  - **Em lote.** As reposições da mesma rua viram uma volta só de empilhadeira, com a ordem das descidas. As 🟢/🟡 esperam a
    hora ociosa ou o começo do dia (antes da onda); só a 🔴 interrompe. É a reposição "na hora parada" dos WMS (seção 8).
  - **A empilhadeira não volta vazia (intercalar).** Quem sobe pra guardar um palete da nota (6g) recebe em seguida a
    reposição pendente mais perto daquele lugar, e quem desce uma reposição recebe a guardada pendente da mesma rua. É o
    "task interleaving" do SAP: o que se tira é a viagem de empilhadeira sem carga. Na prática do setor ele é menos usado do
    que se fala, porque depende do layout. Aqui é simples: as tarefas de empilhadeira saem ordenadas pela posição da anterior.
  - **A caixa é ABERTA na casa.** A casa guarda peças soltas (6f), e hoje a mesma posição não junta caixa com código e peça
    solta do produto: o `levar` recusa ("as caixas com código ficam numa posição só delas"). Então a reposição não é um ➡️ Mover
    da caixa. É: bipar a caixa (o LPN) na reserva, bipar a casa, e as peças da caixa entram SOLTAS na casa, com o código baixado
    (a caixa acabou). É o mesmo caminho da caixa aberta na separação (`separarDaCaixa` e o `levar` com `solta`, v146). Se hoje não
    há operação que abra a caixa INTEIRA noutra posição, o 8b1 cria essa operação no `lib/galpao-estoque`, com histórico e
    desfazer. A casa de caixas fechadas (D11) recebe a caixa sem abrir: aí sim é ➡️ Mover. A caixa master da reserva ainda
    SEM código (contada antes do v154) desce pela quantidade de uma caixa (as peças por caixa), sem o bipe da caixa; a tarefa
    de etiquetá-la (v153) é proposta junto, já que a empilhadeira está lá.
- **Por quê.** Sem reposição planejada, o estoquista sobe a empilhadeira no meio da separação por uma peça, ou a separação pega
  direto do alto. As duas coisas que o dono quer acabar.
- **Aceite (Codex).** A reposição numa casa que ainda tem peças soltas funciona (é o caso normal, não a exceção): a caixa abre
  e as peças somam às soltas; nunca duas tarefas pra mesma casa; a tarefa se refaz quando a separação ou a contagem mudam o
  estoque (não manda descer o que já desceu); a demanda de agora conta cada pedido uma vez (lista aberta e fila são o mesmo
  pedido) e não conta o já separado; a 🔴 só nasce com a falta provada pela lista, e repõe até cobrir a demanda de
  agora mais o mínimo (não só até o alvo); a falta que as caixas inteiras que cabem não cobrem (por capacidade, por folga ou
  pela reserva) sai da reserva em caixa fechada, dita; a falta menor que uma caixa vai em etapas pela regra 3b (a casa
  esvaziada pela onda recebe a sobra da caixa aberta), sem pegar a mais e sem caixa aberta pela metade (os casos 80/150/90 e
  250/300/280 com caixas de 100); a caixa bipada
  que não é do produto
  é recusada; a casa nunca passa da capacidade física; com peça solta na casa abaixo do mínimo, sempre há uma caixa que cabe
  (6f); as peças repostas são as da caixa bipada (o registro dela), não a média do produto.

- **Feito (8b1a, 17/12) — a conta** (`lib/galpao-reposicao` › `repor`, pura, de UMA casa). Nasce abaixo do mínimo, ou urgente quando
  a demanda de agora passa do que a casa tem. Desce caixas inteiras (as peças de cada uma) até o alvo — na urgente, até a demanda + o
  mínimo —, nunca passando da capacidade (a caixa que não cabe é pulada, vai a próxima que cabe); sem o alvo, UMA caixa. De onde: a
  posição com menos caixas, depois a mais antiga. A falta da onda (o que a casa não cobre nem com as caixas que cabem) é dita, em
  peças — a separação a tira da reserva pela regra 3b. Sem a medida da casa nenhuma caixa é proposta; a casa com caixa fechada (D11)
  fica de fora; tudo dito. Os casos do Codex (80/100/20/300/150 → 170; 80/150/90 e 250/300/280) são o teste.
- **Feito (8b1b, 17/12) — a rota** (`GET /localizacao-reposicao`, qualquer sessão, leitura). As casas são a escolha das DUAS empresas
  (sem a vizinha: 502, como as casas); de cada casa DESTA empresa, o que tem nela pela contagem (a casa com caixa master ou com código é
  de caixa fechada, D11 — fica de fora); a **demanda de agora** — os pedidos da fila do checkout (o kit nos componentes, o conferido e o
  Full fora) menos o que a separação já tirou pra eles (cada pedido UMA vez: a lista aberta e a fila são o mesmo pedido); a **reserva** só
  com o que nenhuma lista vai pegar (`lib/galpao-separacao` › `livres`, a mesma regra da lista: a caixa que uma lista escolheu não desce).
  A cor (D20): 🔴 a urgente com caixa pra descer, 🟡 a normal; a que não tem o que descer vai sem cor, dita. A fila que não lê vira "a
  urgência não se sabe" (vale o mínimo) — lida a sério: o manifesto, os finalizados ou o pedido.json estragados não viram fila vazia (o Codex,
  #1390); o livre que não lê, nada proposto (500). A casa fixada onde tem outro produto: a regra do 📥 Guardar (D6) — no porta-palete nada
  desce; na bandeja com 1 outro, só até o nível, dito. A caixa com código desce só até somar o livre (a reserva da lista em peças fica).
- **Feito (8b1c, 17/12) — abrir a caixa na casa** (`lib/galpao-estoque` › `abrirCaixa`). A caixa master desce da reserva e é ABERTA na
  casa: as peças dela entram SOLTAS e somam às que a casa tem (a casa nova nasce solta; a pendente fica pendente). A com código: as
  peças são as DA CAIXA (o registro dela), a de outro produto é recusada, a origem fica contada pelas caixas que ficam (a conta tem que
  fechar) e a etiqueta acaba (`saiu`, com a casa — guardar ou abrir de novo é recusado; as telas 🔖 Caixas com código e 📦 Separar dizem
  "aberta na casa", não "separação"). A master sem código: UMA caixa, pelas peças por caixa da posição (a posição das com código pede o
  bipe; a peça solta, a pendente e a sem as peças por caixa, recusadas). A casa de caixas fechadas (D11 — vai fechada, pelo ➡️ Mover) e a
  das caixas com código recusam. O 🕘 Histórico (o mover, com o motivo "⬇️ reposição"), o envio repetido (não abre duas vezes) e o ↩️
  Desfazer (as duas posições e a caixa voltam). A capacidade física da casa quem confere é a rota (8b1d).
- **Feito (8b1d1, 18/12) — o fazer, no servidor** (`POST /localizacao-repor`): a caixa bipada (a com código, ou a master sem código da
  posição) é aberta na casa (`abrirCaixa`) só se a REPOSIÇÃO DE AGORA a pede — a mesma conta da rota de leitura: a casa é a do produto,
  ela precisa de caixa agora ('repor') e a caixa está entre as que a conta manda descer (a conta já respeitou a capacidade, o nível e o
  que as listas reservaram). Como a conta se refaz a cada caixa, nunca desce o que já desceu (a mesma caixa de novo: "não precisa de
  reposição agora"). As duas posições na planta e fora da área de defeito; a posse delas (a pessoa que está na casa), como o ➡️ Mover; o
  envio repetido responde o que foi feito antes de conferir de novo; o produto da vizinha vai pra ela. A conta espera a vizinha, então
  logo antes de abrir a conta DESTA casa é refeita com o estoque de agora, sem esperar nada até gravar (o Codex, #1393: duas reposições ao
  mesmo tempo abriam duas caixas onde a conta pedia uma, passando da capacidade).
- **Feito (8b1d2a, 18/12) — a tela ⬇️ Reposição** (`/localizacao-repor`, no menu do WMS): as reposições de agora juntas pela RUA da
  reserva (uma volta só de empilhadeira), 🔴 primeiro; as que precisam mas não têm caixa pra descer, dobradas, com o porquê. Tocar no
  produto abre o fazer — embaixo dele no celular, ao lado no notebook: as caixas que descem, bipar a caixa (a etiqueta CXM, ou a posição
  da caixa sem etiqueta) e bipar a casa. Deu certo: a lista se refaz (a casa coberta some). A conta que mudou: a lista de novo. Sem rede:
  ↻ Enviar de novo com o mesmo envio (não abre duas vezes). `?sku=` abre direto o produto (o link da tarefa).
- **Feito (8b1d2b, 18/12) — a tarefa na 📋 fila** (`lib/checkout/rotas-galpao-tarefas`, a fonte `rp`, da mesma conta da tela): cada
  reposição com caixa pra descer vira "Repor X na casa (N caixas)" — 🔴 a urgente (a barra vermelha do checkout aparece na hora, D20 —
  a única 🔴 que o sistema manda; `lib/galpao-tarefas` › `doSistema` aceita só ela), 🟡 a abaixo do mínimo —, com o ↗ Abrir na tela ⬇️
  Reposição no produto. Some sozinha quando a casa fica coberta. Ela não deixa data no estoque (a casa que a separação esvaziou, os
  pedidos que chegaram): nasce quando a 📋 lista a vê, e a que volta depois de feita é outra vez (a pega de antes não vale, o sinal das
  novas acende — o Codex, #1396). A conta que não lê (a vizinha fora) é aviso, nunca "nenhuma tarefa"; a que veio pela metade (o giro
  de uma empresa, a fila do checkout, as medidas) mostra o que deu, com o aviso, e não diz que a que falta foi feita.

### 8b2 — Juntar e liberar espaço

- **O quê.** A tarefa "🧩 Juntar X: levar as 2 caixas da C-07-02-01 pra C-07-02-02 (fica 1 posição livre)". Nasce do retrato
  (6c): o produto em 3+ posições, ou a posição com menos de ~20% do que cabe (D7).
- **Os papéis primeiro** (princípio 9). A ORIGEM nunca é a casa ativa do produto: a casa não se esvazia pra juntar. O DESTINO
  sai dos papéis:
  - **peça solta fora da casa** vai PRA CASA, se cabe (até a capacidade); senão fica, e a casa pequena é dita (6f);
  - **caixa fechada** vai pra outra posição de RESERVA do mesmo produto (a mesma caixa, princípio 8);
  - **peça solta de A/B** nunca vai pro aéreo.
- **Regra de ganho.** Só propõe se libera posição INTEIRA, tira peça solta do alto, ou leva a peça solta pra casa; e só se cabe
  no destino. Entre os destinos que os papéis deixam, o que já tem mais (menos coisa a mexer). Movimento que só arruma não
  vale.
- **Em lote.** Se a empilhadeira já vai à rua por uma reposição (8b1), as juntadas da rua vão juntas.
- **Por quê.** "Perder espaço deixando uma caixa só onde cabem 20" acontece depois da separação ir tirando. O 6g evita na
  entrada; o 8b2 conserta o que a saída deixa.
- **Aceite (Codex).** Nunca esvazia a casa ativa (nem pra reserva, nem pro alto), mesmo quando a reserva tem mais; nunca junta
  produtos diferentes no mesmo palete; nunca junta caixas de medidas diferentes do mesmo produto sem conferir que cabem; nunca
  junta caixa com código e peça solta na mesma posição (o `levar`); o ganho de cada proposta é mostrado (quantas posições
  ficam livres).
- **Feito (8b2a, 18/12) — a conta** (`lib/galpao-juntar › propor`, pura; pra uma empresa, olhando o galpão das duas). **Pra casa:** a
  peça solta do produto fora da casa (a fixada, ou a sugerida onde ele já está) vai pra ela até o que cabe — a ocupação da casa com
  tudo o que tem lá, das duas empresas; a do alto primeiro, depois a que deixa a posição livre. A casa com caixa fechada dele não
  recebe solta (a reposição abre a caixa lá); a casa com outro produto, a regra do 📥 Guardar (D6): no porta-palete nada, na bandeja com
  2 outros nada; a casa vazia só com o 📋 inventário terminado (D18); a casa no alto não recebe solta de A/B. **Reserva:** as caixas fechadas de uma posição que só tem esse produto, mal usada (menos de 20%) ou com o produto em 3+
  posições, vão TODAS pra outra posição de reserva dele, na mesma forma (a caixa master da mesma medida e das mesmas peças por caixa,
  ou as com código todas de medida igual — a conta do quanto cabe usa uma caixa de referência), a que já tem mais e as comporta (a ocupação exata,
  sem arredondar); a casa de outro produto (das duas empresas) não recebe, mesmo sem nada dele lá ainda. A casa nunca sai nem recebe caixa; a posição que vai ficar livre
  não recebe e a que recebe não sai (sem corrente). Só o que nenhuma lista de separação escolheu, e só com a conta do quanto cabe (sem
  medida, fora). Cada proposta diz se deixa a posição livre e se tira do alto; as que liberam posição vêm primeiro.
- **Feito (8b2b1, 18/12) — a rota** (`GET /localizacao-juntar`, qualquer sessão, leitura; `rotas-galpao-local › juntarAgora`). As casas
  das duas empresas (a mesma escolha da ⬇️ reposição), o que está em cada posição com a conta do quanto cabe (o 📏 espaço das duas, que
  passa a mandar a forma de cada item: as peças, a caixa master e a medida dela, e a medida de cada caixa com código) e só o que nenhuma
  lista escolheu. Sem a outra empresa, nada (502: a posição pode ter o dela); a planta, as listas ou as medidas que não leem: parado ou
  dito, nunca proposta no escuro.
- **Feito (8b2b2, 18/12) — a tarefa na 📋 fila** (`lib/checkout/rotas-galpao-tarefas`, a fonte `jt`). Cada juntada vira 🟢 "Juntar X: 3 peças
  soltas da C-07-03-01 pra a casa A-01-01-01" (ou "1 caixa da D-01-02-01 pra D-01-03-01"), com o ganho ("a C-07-03-01 fica livre", "tira
  a peça solta do alto") e o ↗ Abrir na posição de origem no 📍 Mapeamento, onde o ➡️ Mover leva. Uma por posição de origem. A conta é a
  da rota, guardada por 2 minutos (a lista das tarefas é pedida a cada minuto em cada tela, e a conta lê o galpão inteiro das duas —
  princípio 6); a lista usa a hora da conta pra pôr as leituras em ordem. Sem data própria (nasce quando a lista a vê, como a
  reposição); a conta pela metade mostra o aviso e não dá a que falta por feita.
- **Feito (8b2c, 18/12) — em lote com a reposição** (`lib/checkout/painel/repor.html`). Cada juntada diz se precisa da empilhadeira (a
  origem ou o destino no nível dela — a zona da planta). Na ⬇️ Reposição, embaixo das reposições de cada rua, vem "🧩 Na mesma volta,
  junte também:" com as juntadas da empilhadeira que saem ou chegam naquela rua (a que passa por duas ruas, na primeira), cada uma
  abrindo a posição de origem no 📍 Mapeamento. A juntada no chão não entra (não precisa da empilhadeira: fica na 📋 fila); a rua sem
  reposição também não (a empilhadeira não vai lá agora). As juntadas que não leem: dito nos avisos, a reposição segue.

### 8b3 — Troca de lugar (o que sobe, o que desce)

- **O quê.** Uma vez por semana (D8), a lista das trocas que mais economizam: "o X (A, 40 visitas/semana) está na D-21 nível
  02; o Y (C, 1 visita/semana) está na A-01 nível 01: trocar economiza ~39 subidas por semana". No máximo N trocas por semana,
  as de maior ganho primeiro.
- **Re-slot de graça primeiro.** Quando uma casa ESVAZIA (a separação levou tudo), a casa nova do produto já pode ser a certa e o
  próximo guardado vai pra ela (6f e 6g). A troca com as duas posições cheias fica só pro que não se resolve sozinho.
- **Por quê.** Produto muda de giro (moda, estação, anúncio novo). Sem isso, o galpão bem montado hoje fica errado em três meses.
- **Os papéis.** A troca é o ÚNICO passo que muda a casa de um produto (princípio 9): a casa nova é gravada no mesmo movimento,
  e a reserva de cada um segue a casa dele (perto dela, 6g).
- **Aceite (Codex).** O ganho estimado é dito em visitas (e subidas de empilhadeira) por semana; a troca não passa do peso nem
  da medida dos dois lados; a casa só muda pela troca, com o papel gravado junto; peça solta de A/B não vai pro aéreo; a lista é
  de madrugada, nunca no horário do galpão.
- **Feito (8b3a, 19/12) — a conta** (`lib/galpao-troca › propor`, pura; pra uma empresa, olhando o galpão das duas). **Desce** o produto
  A ou B SEM casa (o 🏠 Casas não achou posição 🟢/🟡 livre pra ele) que hoje é pego no alto (🟠 escada, 🔴 empilhadeira): uma posição
  dele lá, só dele — a da peça solta primeiro. **Sobe** o C (ou o que não teve visita na janela do giro; o do giro sem classe, não: vale
  B) de uma posição 🟢/🟡 que não é casa de ninguém (das duas empresas). As duas posições só com aquele produto e todo livre (nada escolhido por lista aberta); cada lado
  cabe no outro pela conta do quanto cabe (sem a conta, a troca não entra); a unidade que sobe de 25 kg ou mais não vai acima do nível
  01 (D3) e o peso que não se sabe vai dito. O ganho: (as visitas por dia de quem desce − as de quem sobe) × 7, por semana. A lista,
  uma troca de cada vez: a de mais ganho (de cada um, a posição da peça solta antes da de caixa), cada produto e cada posição numa
  troca só, até 10 (D8). **Espera o inventário:** a troca
  muda a casa pra onde o produto não está — o D18 segura isso até o 📋 Inventário terminado; até lá, nenhuma. **Por empresa:** os dois
  produtos da troca são da mesma empresa (o C da outra empresa numa posição boa fica pra depois: a troca entre as duas precisa das
  listas e do bipe das duas) e o limite de 10 vale pra cada uma.
- **Feito (8b3b, 19/12) — a lista da semana** (`rotas-galpao-local › trocasAgora / trocasDaNoite`, `GET /localizacao-trocas`). A
  madrugada de cada empresa ganhou a etapa "as 🔁 trocas de lugar da semana", logo depois do giro (a classe nova): só no **sábado** (D8,
  o horário de São Paulo) ela calcula a conta e guarda a lista (`galpao-trocas.json`, na pasta da empresa); nos outros dias a lista da
  semana fica. A conta lê o galpão das duas (a mesma leitura do 🧩 juntar — agora uma peça só, `galpaoDasDuas`), o giro da empresa com
  todas as classes (quem sobe é o C), os pesos (o da caixa com código: a mais pesada) e as listas abertas. O que não lê (a outra
  empresa; as casas de qualquer uma das duas — o giro ou as fixadas: sem elas a troca tomaria a casa de alguém; as medidas; as listas;
  o arquivo) não grava nada — fica a lista da semana passada, e a etapa diz o erro. O GET devolve a lista
  guardada (qualquer sessão), com o nome de cada produto; nunca calculada: vazia, sem data; o arquivo torto: erro, nunca "nenhuma
  troca" calado. Ainda não aparece pro estoquista: a tarefa vem no 8b3c.
- **Feito (8b3c, 19/12) — a tarefa e a casa gravada na troca.** Cada troca da semana vira uma tarefa 🟢 na 📋 fila (com a data da
  lista), no estado de agora: "o X desce pra P (a casa nova dele) e o Y sobe pra D" com o ganho por semana (e "confira o peso do Y"
  quando ele não se sabe); se um já foi, ela diz o que falta ("o X já desceu — falta o Y subir pra D", "o Y já saiu — falta o X descer
  pra P") e abre no 📍 Mapeamento a posição de onde sai o que falta levar (o ➡️ Mover leva — nada de botão novo). **A casa nova
  gravada no mesmo movimento:** depois de todo lançamento que mexe na contagem (o Mover, a contagem, a caixa, o desfazer), de cada peça
  que a separação tira ou a entrada guarda, e toda madrugada (o que escapou), a troca que ficou PRONTA (quem desce chegou na posição de
  quem sobe e quem sobe saiu de lá) ganha a casa fixada de quem desce, com quem lançou ("lucas (🔁 troca)"), e a tarefa some. A decisão
  e a gravação são feitas com o que está no disco naquele instante (depois de esperar a outra empresa, tudo é lido de novo). A posição
  que virou a casa fixada de outro produto na semana (das duas empresas), que virou área de defeito ou saiu da planta não é tomada; a
  casa dele fixada em outro lugar, ou ele sumir dos dois lugares, tira a troca da fila (o 🏠 Casas segue o resto); a vizinha que não
  responde segura a gravação e a próxima vez grava; o que não lê vira aviso na fila e nunca trava o lançamento. A troca que terminou
  fica MARCADA na lista da semana (a casa fixada sozinha não basta: o admin que solta a casa depois não a vê voltar). A casa que não
  gravou (ou a marca) segura a lista no sábado — trocá-la perderia a troca —, e a lista que ficou da semana passada troca na
  madrugada seguinte em que der certo.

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
- **Feito (8b4a, 19/12) — a conta** (`lib/galpao-ciclica › propor`, pura). Quais posições desta empresa contar agora, e por
  quê, nesta ordem: **a divergência** — a posição cuja última recontagem MUDOU o número (o histórico: `antes` ≠ `depois`), de novo
  7 dias depois se ninguém contou desde então (o "voltou a dar contagem diferente"); **a classe** — vencida pelo D9 (A 30, B 60, C
  90 dias; o sem classe vale B; a posição com vários produtos vence pelo que vencer primeiro), a mais atrasada pro tamanho do prazo
  dela primeiro; **a barata** — a quase vazia (até 3 peças no total) que ninguém contou na última semana. A contagem sem data conta
  como nunca feita. No máximo 10 ao mesmo tempo (D21): contou uma, entra a próxima. A posição que já tem a tarefa de recontar do
  "não tem aqui" fica de fora (uma tarefa por posição). A "diferença numa reposição" do sinal ainda não tem de onde vir (a reposição
  não guarda diferença): entra a recontagem que mudou o número; e o "logo depois de uma reposição" é o 8b4c.
- **Feito (8b4b, 19/12) — a tarefa na 📋 fila** (fonte `cc`, id `sis:cc:POSIÇÃO`; `lib/checkout/rotas-galpao-local › ciclicaParaTarefas`
  → `lib/checkout/rotas-galpao-tarefas`). "🔢 Contar a posição Y (os produtos)": 🟡 a recontagem que mudou o número, 🟢 a de rotina e
  a quase vazia; o ↗ Abrir leva à posição no 📍 Mapeamento (a ✏️ contagem de sempre, com histórico e desfazer); some quando a posição
  é contada. A conta lê a contagem (a última contagem DE VERDADE de cada item — o Mover e a separação guardam a de antes) e a classe
  do giro desta empresa. **A divergência é uma marca no item** (`divergiu_em`, lib/galpao-estoque — o Codex no #1420: o histórico é lido
  só pelo fim e a recontagem velha sumia): a ✏️ contagem que muda o número marca; a que confere tira; a 1ª contagem do produto na
  posição (o inventário colocando) não marca; a separação, a entrada e a caixa com código levam a marca de antes; o ↩️ Desfazer volta a
  de antes; o ➡️ Mover deixa a de cada posição onde está. Cada produto com a sua: o outro produto da posição contado depois não tira.
  As recontagens de antes deste passo não têm a marca (entram pela classe). **Fora, até ter como confirmar: o produto em 📦 caixas com
  código** — a ✏️ não conta o número dele e bipar a caixa que já está lá não muda a data da contagem (a tarefa nunca sairia da fila);
  a posição só com elas não entra. A planta que não lê é erro (sem saber o que é área de defeito). **A fila não se embaralha** (o D21 ao pé da letra): a posição que está na fila fica até ser contada; a vaga que abre
  é da próxima da ordem de agora — a nova mais urgente (mesmo a 🟡) espera a vaga, e a tarefa que alguém pegou não some sem ser feita.
  O arquivo da fila (`galpao-ciclica.json`) só guarda quem está nela: perdido, a fila recomeça pela ordem de agora (vai como aviso).
  Não espera o inventário terminar: o inventário conta tudo, então no começo só entram a divergência e a quase vazia. Ressalva: a
  contagem do ✏️ usada pra AUMENTAR o estoque (em vez da 📥 entrada) também conta como "mudou o número" — vira uma recontagem uma
  semana depois.

- **Feito (8b4c, 19/12) — logo depois da reposição** ("na hora barata … logo depois de uma reposição, que já está aberta"). A caixa
  aberta na casa pela ⬇️ Reposição: se a casa precisa de contagem AGORA (qualquer motivo — a divergência, a classe vencida, a quase
  vazia; fora da fila de 10: a hora é esta), a tela diz "🔢 Aproveite que a casa Y está aberta: (o porquê) — Contar ↗", e o Contar
  abre a casa no 📍 Mapeamento (a ✏️ de sempre). A resposta do POST `/localizacao-repor` traz `contar`
  (`lib/checkout/rotas-galpao-local › contarNaReposicao`: a mesma conta da fila, só leitura — não mexe na fila); a repetição (o mesmo
  envio) também. Abrir a caixa não é contar: o motivo é o de antes. Sem a conta (o giro que não leu…): a reposição segue, sem a linha
  (vai `contar_erro`; a 📋 fila avisa o mesmo). O porquê é o mesmo texto da tarefa (`lib/galpao-ciclica › porque`).

### 6h — Os limites de peso como trava

- **O quê.** Os limites que o dono vai fechar (NORTE-WMS, "Peso"): por apartamento, por nível (o par de longarinas), por módulo
  (entre as duas laterais) e por bandeja da estante. Os três ao mesmo tempo. A barra de ocupação por peso no 🗺️ Mapa (🟢 até
  70%, 🟡 até 85%, 🟠 até 95%, 🔴 até 100%, ⛔ bloqueia).
- **Como entra.** O 6g e o 8b1/8b2 deixam de sugerir posição que passaria do limite. O 📥 Guardar e o ➡️ Mover RECUSAM passar do
  limite, com o porquê. O produto sem peso conta como "peso não sabido": a posição fica com o aviso e nunca é dada como livre de
  peso.
- **Até lá (a regra segura).** O produto com caixa acima de X kg (D3) não é sugerido acima do nível 01.
- **Os números (o dono, 21/12).** Não há plaqueta de carga nos porta-paletes ("Nao tem plaqueta d carga nos porta paletes"); o dono deu um
  limite conservador: "piso primeiro chao tanto faz o peso, depois 2o nivel maximo nao pode ter mais q 1200kg. Depois 3o nivel max 800kg.,
  4o nivel ou mais maximo 600kg" (por palete — "Hj sei q tem palete de mais de 1000kg"); "Bandeja maximo 50kg"; "Estantes td igual". Depois de ver a aba ⚖️ Peso, ajustou (21/12 de manhã): "Ok ajusta maior peso pra nivel 2 ate 1300kg. Maior peso pra nivel 3 (900 kg).
  Nivel 4 800kg, nivel 5 ou mais 700kg, nicel 6 ou mais altos ate 600kg" — o 02 até 1.300, o 03 até 900, o 04 até 800, o 05 até 700 e do
  06 pra cima 600 kg.
- **Feito (6h1, 21/12) — os limites e a aba ⚖️ Peso** (`lib/checkout/painel/relatorio-peso-galpao`). Do estoque contado das DUAS
  empresas (a estrutura é uma só) e do peso do cadastro do Bling (`lib/galpao-pesos`): o maior palete de cada nível do porta-palete e
  a maior bandeja da estante (o nível do prédio, as posições somadas) contra o limite, quantos passaram, a lista do que passou e do
  que está perto (mais de 85%), com o link da posição. O produto sem peso deixa o número como MÍNIMO ("pelo menos") — passou do
  limite mesmo assim, está acima; e um só sem o peso inteiro no nível faz o maior dele virar "pelo menos" (Codex #1434: ele pode ser o
  mais pesado). O limite compara o peso sem arredondar. A outra empresa que não carregou: não se diz.
- **Feito (6h2, 21/12) — a trava no 📥 Guardar e no ➡️ Mover** (`lib/galpao-peso-trava`; `rotas-galpao-local › conferirPeso`). O que
  entra soma com o que já está no palete (ou na bandeja inteira) das DUAS empresas — o /localizacao-ver de cada uma leva o peso de uma
  peça. O que se SABE passar do limite é recusado (409, "Em A-01-02-01 ficariam 1.400 kg — o limite é 1.300 kg por palete… nada foi
  movido"); o que não se sabe inteiro (produto sem peso, os pesos que não leram, a outra empresa fora do ar) vai, com o aviso ⚖️ na
  tela. O chão do porta-palete não confere; mover dentro da mesma unidade também não; a repetição de um movimento já feito não é
  travada. A CONTAGEM (✏️) nunca é travada — ela diz o que já está lá. O que JÁ passa hoje não sai sozinho: a aba ⚖️ Peso mostra.
- **✅ (6h4) — os limites digitados no painel e a conta de cada posição** (o dono, 21/12: "Ou tem lugar no wms pra eu informar la
  dentro?"). No ⚖️ Peso, o ✏️ Limites abre um campo pra cada número (o palete do nível 02, 03, 04, 05 e do 06 pra cima, e a bandeja),
  kg inteiros. Só o admin salva; fica gravado com a planta mudada (lib/galpao-planta-ajustes › pesos, com quem mudou no histórico), e o
  relatório e a trava passam a usar esses. Igual ao do código, a mudança sai do arquivo; o arquivo ilegível faz valer os do código, com
  o aviso. E o dono perguntou se o peso vinha do estoque do Bling: não — é a quantidade CONTADA na posição × o peso de uma peça do
  cadastro do Bling. A lista do que passou (e do que está perto) mostra "a conta", produto a produto, pra ele ver de onde sai o número.
- **Feito (6h3, 24/12, 1ª parte) — o 📥 onde guardar** (`lib/galpao-peso-trava › pecasQueCabem`; `lib/galpao-guardar-onde`; a rota
  `/localizacao-guardar-onde`). A mesma régua e os mesmos limites da trava: a posição que não aguenta nem uma peça (ou nem uma caixa, na
  reserva) sai da sugestão — se o produto já está lá, o porquê é dito; a que aguenta só parte diz quanto "(limite de peso)"; a 🏠 casa
  recebe só o que aguenta, com o aviso; e o plano da nota respeita a bandeja inteira. Só conta o que se SABE (o produto sem peso não
  tira nada). Na bandeja com vários lugares o limite é um só (o Codex, #1670): o que a casa e a reserva já levaram não é oferecido de
  novo às soltas, e a área de defeito dela também pesa. Entre PRODUTOS diferentes da mesma nota na mesma bandeja o plano não soma: quem segura ali é a trava, na hora de guardar.
- **Feito (6h3, 24/12, 2ª parte) — a ⬇️ reposição, o 🧩 juntar e a 🔁 troca** (`lib/galpao-peso-trava › contaDasSugestoes`; `rotas-galpao-local ›
  pesoDasSugestoes`), com a mesma régua. A reposição pula a caixa que passaria do limite da casa e diz (nenhuma cabe: "⚖️ a casa não aguenta mais
  uma caixa"); as casas da mesma bandeja dividem um limite, a mais urgente primeiro; e o ⬇️ fazer, que abre a caixa, confere de novo com o peso de
  agora. O juntar leva a peça solta até o que a casa aguenta e as caixas da reserva só inteiras. A troca só entra se dá pra fazer sem a trava
  recusar, em pelo menos uma ordem (quem sobe ou quem desce primeiro). O peso que não se sabe não tira nada.

### 10e — O painel do resultado: o galpão está melhorando?

Uma aba nova no 📊 Relatórios (só admin), com a semana contra a anterior:

| Medida | O que diz | Bom é |
|---|---|---|
| % das visitas da separação em 🟢/🟡 | quanto do que sai está embaixo e perto | subir (meta D10: 90%) |
| Descidas de empilhadeira por dia e por 100 pedidos | empilhadeira à toa | cair |
| Reposições 🔴 por semana | a casa que faltou na hora da separação | perto de zero |
| Reposições por semana, no total | o trabalho de manter as casas (a medida do Bartholdi & Hackman) | cair, com a casa pela raiz quadrada |
| Trocas de rua e voltas por viagem (o 🚶 do 10c) | andar | cair |
| Ocupação por VOLUME do galpão e por rua | espaço de verdade, não só "posição com algo" | subir sem passar de ~85% |
| Posições com menos de 20% do que cabe | caixa só onde cabem 20 | cair |
| Produtos em 3+ posições | espalhado | cair |
| Sugestões seguidas (% do 📥 Guardar na sugerida) e os motivos de desvio | se a sugestão presta | subir; o motivo mais comum vira conserto |
| Peso acima de 85% do limite (quando existir) | risco | zero no ⛔ |
| Diferença na contagem cíclica | número confiável | cair |

- **Feito (10e1, 19/12) — o resultado de cada dia, gravado de madrugada** (`lib/galpao-resultado`; a etapa "o 📈 resultado do galpão
  (ontem)" da madrugada de cada empresa, pelo WMS dela — `rotas-galpao-local › resultadoDaNoite`). Pra comparar semanas o dia tem
  que estar guardado: o histórico é lido só pelo fim e a zona é a de agora. Toda madrugada: o dia de ONTEM e o de ANTEONTEM
  refeito (a lista que confirmou depois, o desfazer da manhã), em `galpao-resultado.json` (400 dias). Por dia: as **visitas** da
  separação por zona (🟢 ouro, 🟡 mão, 🟠 escada, 🔴 empilhadeira, ⛔ fora, sem zona); as **descidas** da empilhadeira (a mesma lista
  na mesma posição aérea é UMA; cada ➡️ Mover / ⬇️ reposição que tira do alto); os **pedidos** conferidos (o Full fora; sem os
  conferidos, sem dado); as **reposições** pela cor da hora (a cor agora vai na linha do histórico; as de antes, "sem cor"); o
  📥 **guardado fora da sugestão** e os motivos; as **recontagens** (a 1ª contagem não) e as que mudaram o número. O dia que o
  histórico lido não cobre inteiro fica de fora, dito. O que não lê é erro, e nada é gravado por cima.
- **Feito (10e2, 19/12) — o 🚶 caminho e a foto do espaço**, no mesmo registro do dia. **As viagens** da separação do dia (a mesma
  conta do relatório 🚶 O caminho — `lib/galpao-caminho` e o `percurso` dele): quantas, as TROCAS de rua e as VOLTAS (entrou de novo
  numa rua em que já tinha passado). **A foto do espaço** de cada madrugada (vai no dia de ontem; o anteontem refeito fica com a foto
  dele): as posições contadas, as com a conta e as MAL USADAS (menos de 20% do que cabe — o retrato do 📏 Espaço, as duas empresas;
  sem a vizinha, não se diz) — estes três são do GALPÃO, o mesmo nas duas empresas (o painel não soma); e os produtos DESTA empresa
  em 3 posições ou mais. A foto que não sai deixa o dia sem ela, com o porquê. **A ocupação por VOLUME** (o volume das caixas ÷ o
  das posições — "espaço de verdade, não só posição com algo") fica pro 10e4: precisa do volume de cada posição e de cada item, e
  durante o inventário a posição sem contagem não é vazia.
- **Feito (10e3a, 19/12) — a rota e a conta da semana.** `GET <prefixo>/galpao-relatorios-resultado` (só admin): o resultado guardado
  das duas empresas do galpão (a vizinha fora: dita, nunca como "nenhum dia"). A conta (`lib/checkout/painel/relatorio-resultado-galpao`,
  pura): ESTA semana são os 7 dias até ontem e a ANTERIOR, os 7 de antes; só o dia que TODAS as empresas da conta gravaram vale (o de
  uma só seria o galpão pela metade); a % é soma ÷ soma, o "por dia" é soma ÷ dias; a medida que um dia não tem, ou sem de onde dividir,
  fica "—"; o 🔴 da semana com reposição sem a cor fica "—"; a foto do espaço é a do dia mais novo da semana que todas têm; ▲ melhor / ▼
  pior pelo "bom é" de cada medida. As duas empresas (o galpão) ou uma escolhida; a que não respondeu deixa o galpão sem número (dito).
- **Feito (10e3b, 20/12) — a aba 📈 Resultado** no 📊 Relatórios (só admin; `?r=resultado` abre direto): a tabela — a medida (com o
  "bom é" embaixo), esta semana (com ▲ melhor / ▼ pior / = igual) e a anterior — e as notas (quantos dias cada semana tem, o motivo
  mais comum de guardar fora da sugestão, de quando é a foto do espaço, o que ainda não é medido). A escolha "as duas / Girassol / GOOD"
  do alto refaz a conta sem ler de novo; o 🔄 lê de novo. Não carregou: sem tabela, com o motivo. No celular a seta fica embaixo do
  número; no notebook, ao lado (a tabela com no máximo 760 px).
- **Feito (10e4, 20/12) — a ocupação das posições contadas** (o norte: "Ocupação por VOLUME do galpão e por rua … subir sem passar de
  ~85%"). Da mesma foto do espaço da madrugada (`lib/galpao-palete › retratoDoEspaco`, as duas empresas): a média da ocupação das
  posições que têm a conta — o "cabem" já é a conta do volume da caixa dentro do da posição, do jeito que cabe mais, melhor que
  dividir volume por volume (que daria por cheia a posição com o vão que nenhuma caixa usa). Cada posição conta até 100% (a que não
  fecha tem a conta errada e não puxa a média). Do galpão e de cada rua, guardada no dia (`ocupacao`, `ocupacao_rua`); sem a vizinha,
  não se diz. Na aba 📈 Resultado: a linha "📦 Ocupação das posições contadas", bom é subir ATÉ 85% (acima, subir é pior), e a de cada
  rua nas notas. Só as contadas e com a medida: durante o inventário, a que falta contar não é vazia.

---

## 5. O que o dono precisa decidir (com o que eu assumo até ele dizer)

| # | Decisão | O que assumo até lá |
|---|---|---|
| D1 | Onde fica a **bancada de embalagem** e a **doca** de entrada (marcar uma vez no mapa) | a entrada de cada rua; o "fundo da rua" do 10b |
| D2 | **Até que altura** o estoquista pega sem escada (a zona de ouro da estante) | bandeja com o topo entre 40 cm e 160 cm do chão = 🟢; até 180 cm = 🟡; acima = 🟠 |
| D3 | Os **limites de peso** (posição, nível, módulo, bandeja) e, até lá, o peso que não sobe | caixa de 25 kg ou mais não vai acima do nível 01 |
| D4 | **Empilhamento**: quantas camadas a caixa aguenta, e se pode deitar (por produto, ou aprender da contagem) | **deitar: decidido** (o dono, 16/12: "Praticamente nao tem essa de deitada, de pé, os estoquistas fazem da forma pra caber mais, que de pra montar o palete ou estante") — a conta vale o jeito que cabe mais (`lib/galpao-palete › capacidade`); camadas até a altura (sem limite próprio); frágil (`fragil/`) nunca embaixo de pesado |
| D5 | **O tamanho da área de picking** (o volume que as casas somam, dividido pela raiz quadrada) e a folga do mínimo | as casas que existirem (a soma do que cabe nelas); mínimo = 2 dias de peças, nunca menos que o maior pedido comum |
| D6 | Estante: **pode dividir bandeja** entre produtos? | sim, na estante (até 2 produtos por bandeja); no porta-palete, nunca |
| D7 | O que é **posição mal usada** (o % do que cabe) | menos de 20% |
| D8 | **Quantas trocas de lugar** por semana, e em que dia | 10 por empresa, no sábado (de madrugada) |
| D9 | A **frequência da contagem cíclica** por classe | A 30 dias, B 60, C 90 |
| D10 | A **meta** das visitas em 🟢/🟡 | 90% |
| D11 | Produto que sai em **caixa fechada inteira** (atacado) tem casa de caixas fechadas? Quais? | não; toda casa é de peças soltas até o dono apontar um |
| D12 | O **nível de chapa**: o fundo da chapa (e se as caixas vão direto nela ou num palete em cima) | sem número até medir |
| D13 | O **respiro** em cima da caixa na bandeja da estante | 2 cm |
| D14 | Quanto das visitas da classe A uma rua pode ter (pra não congestionar) | ~40% |
| D15 | Quantos pedidos juntos um par precisa pra contar como afinidade | 10 pedidos nos 30 dias dos conferidos (o que o checkout guarda — 6d3) |
| D16 | **Até que altura de longarina a empilhadeira guarda palete**, e quanto ela levanta lá no alto. A máquina (o dono, 16/12): Paletrans PTL 1654 Fast, 1.600 kg, elevação máxima 5,40 m | longarina com o topo até 530 cm (5,40 m − 10 cm pra passar o palete por cima dela); acima, o nível não recebe palete. Quanto ela levanta no alto: até ver a tabela de carga (a placa da máquina), vale o D3 |
| D17 | A casa sugerida pode ir pra uma posição que tem **outro produto** contado? | não: só posição vazia ou que já tem o produto; tirar o que está lá é a troca de lugar (8b2), com o dia e o limite dela (D8) |
| D18 | A casa sugerida pode usar uma posição **sem nada contado** enquanto o inventário anda? | não (o dono, 16/12: "Esperar o fim do inventário"): só a posição onde o produto já está, até o admin ligar 📋 Inventário terminado nas ⚙️ Configurações — nas duas empresas do galpão (a posição que uma não contou pode ter o da outra) |
| D19 | **O peso desce**: a partir de quantos kg a caixa, entre duas posições boas, vai na mais baixa (a nota 5 do 6g) | caixa de 15 kg ou mais (o padrão, até o dono decidir) |
| D20 | **A cor da reposição na 📋 fila** (8b1): as do sistema eram só 🟡 e 🟢 (11/12) | o dono, 17/12: a **urgente** (os pedidos da fila precisam de mais do que a casa tem e há caixa pra descer) é 🔴 — "se tiver q pegar mais caixas, durante a separação, aí tem q ser na hora sim"; a **normal** (a casa abaixo do mínimo, os pedidos de agora cobertos) é 🟡 |
| D21 | **Quantas contagens cíclicas na 📋 fila ao mesmo tempo** (8b4) | 10 (as que mais precisam): contou uma, entra a próxima — a fila não vira um inventário inteiro |
| D22 | **A peça solta pode ficar junto das caixas fechadas do mesmo produto?** (6g4) | o dono, 23/12: **sim, embaixo e com espaço** ("pede pra colocar junto sim, é melhor"); no alto, não — vai pra posição nova embaixo ("aí tranquilo"). Até o 6g4d, a conta segue mandando pra posição nova e dizendo o porquê |

---

## 6. O que NÃO fazer

- Não dar ORDEM onde é sugestão: o estoquista conhece o galpão e o sistema aprende com ele. A recusa é só pra peso, medida e
  defeito; o que sai muito indo pro alto e o pesado subindo pedem confirmação com o porquê.
- Não sugerir com cara de certeza o que não se sabe: sem medida, sem peso, sem giro, a tela DIZ.
- Não mover o que está guardado sem ganho medido. A entrada certa (6g) e o re-slot de graça (8b3) vêm antes de qualquer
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
6. **Contra as fontes** (a seção 8): algum passo contradiz o que elas mostram?

---

## 8. As fontes: o que o mercado e os estudos fazem, e onde entra aqui

| Prática | O que a fonte diz | Onde entra |
|---|---|---|
| Área de picking × reserva | A área de picking guarda os produtos no menor espaço, perto da expedição; a reserva a abastece (o "armazém dentro do armazém"). | 6f, 8b1 |
| **Tamanho da casa pela raiz quadrada** | Os dois jeitos comuns (espaço igual e "N dias" igual) são piores que o ótimo, que dá a cada produto espaço proporcional à raiz quadrada do fluxo. Com "N dias", 1,45× a 2,44× mais reposições. | 6f (ALVO) |
| Pedido grande sai da reserva | O pedido de quantidade fora do comum é atendido direto do estoque de reserva. | 8b1 (a falta que a casa não cobre) |
| Zona de ouro e COI | Num estudo de simulação de separação manual em estante, popularidade, giro e COI foram as melhores medidas pra escolher lugar, e guardar o de mais saída entre a cintura e o ombro economizou tempo. | 6d, 6e |
| Guardar dirigido pelo sistema | O SAP EWM acha a posição por regra (somar ao estoque que já está lá / posição vazia / posição fixa) com checagem de capacidade (peso, volume). O Oracle WMS olha o máximo de unidades, de caixas (LPN), de volume e de peso da posição, e uma sequência. | 6g |
| Reposição mín/máx, por demanda e "na hora parada" | Mín/máx a partir do giro, do tamanho da posição e do prazo; por demanda olhando os pedidos que vêm; e completar a posição nos momentos de pouco movimento. | 6f, 8b1 |
| Reposição em múltiplos da caixa | A quantidade reposta é a caixa (ou múltiplos dela), não a demanda solta. | 6f, 8b1 |
| Intercalar a empilhadeira | Depois de guardar, a empilhadeira recebe uma reposição perto, em vez de voltar vazia. É menos usado do que se fala, por causa do layout. | 8b1 |
| Produtos que saem juntos | A afinidade de um par = vezes no mesmo pedido ÷ vezes de um ou do outro. | 6d, 6f |
| Não congestionar | Além de pôr o que sai muito perto, espalhar os de muito volume pra evitar trânsito no mesmo corredor. | 6f |
| Espaço mal usado ("favo de mel") | Posições parcialmente cheias reduzem a capacidade útil. A medida é o volume guardado ÷ o volume que cabe. A saída é ver o tamanho do problema e consolidar. Ocupação acima de ~85% vira ineficiente. | 6c, 8b2, 10e |
| Contagem cíclica pela ABC | A regra de bolso é A todo mês, B a cada trimestre e C uma vez por ano, mais as contagens disparadas por evento. | 8b4 (aqui mais frequente: D9) |

Os links:
- Bartholdi & Hackman, *Allocating space in a forward pick area of a distribution center for small parts* (IIE Transactions,
  2008): https://www2.isye.gatech.edu/~jjb/papers/2008_IIE_Bartholdi_Hackman.pdf
- Bartholdi & Hackman, *Warehouse & Distribution Science* (livro aberto, Georgia Tech), cap. "fast-pick area":
  https://www2.isye.gatech.edu/~jjb/wh/book/editions/wh-sci-0.97.pdf
- Petersen et al., slotting e zona de ouro em separação manual (resumo): https://www.proquest.com/docview/232354916
- SAP EWM, regras de guardar e checagem de capacidade:
  https://learning.sap.com/courses/basic-customizing-in-sap-s-4hana-ewm/applying-putaway-rules e
  https://help.sap.com/doc/9f3cbf53d25ab64ce10000000a174cb4/3.6/en-US/d890c95360267214e10000000a174cb4.html
- SAP, intercalar a empilhadeira: https://help.sap.com/saphelp_46c/helpdata/en/54/098ba835e1d311ba4d0800060d888b/content.htm
- Oracle WMS, guardar dirigido: https://docs.oracle.com/en/cloud/saas/warehouse-management/21b/owmol/onlinehelp/topics/system_directed_putaway.html
- Oracle WMS, reposição: https://docs.oracle.com/en/cloud/saas/warehouse-management/23d/owmol/overview-of-replenishment.html
- Microsoft Dynamics 365, reposição mín/máx:
  https://learn.microsoft.com/en-us/dynamics365/supply-chain/warehousing/tasks/set-up-min-max-replenishment-process
- Reposição (mín/máx, por demanda, na hora parada): https://www.infios.com/en/knowledge-center/glossary/wms-replenishment e
  https://www.mmh.com/article/replenishment_101_tipping_the_scales_in_favor_of_productivity/features
- Intercalar (o alerta do layout): https://www.softeon.com/glossary/task-interleaving/
- Afinidade de pares (patente de gestão de armazém): https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10683173
- Slotting, congestionamento e zona de ouro (guia do setor): https://www.shopify.com/enterprise/blog/warehouse-slotting
- "Favo de mel" e ocupação: https://www.softeon.com/?p=4114 e https://storage-solutions.com/the-hidden-costs-of-honeycombing/
- Contagem cíclica: https://industryweek.com/operations/continuous-improvement/article/21131220/ask-the-expert-whats-the-best-way-to-account-for-inventory
