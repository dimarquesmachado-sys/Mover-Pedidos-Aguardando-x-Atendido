# 📦 Produto em mais de um volume (21/12/2026)

**Leia isto antes de mexer em qualquer tela ou rota que bipa, procura, separa, confere, guarda ou recebe produto** — checkout
offline, WMS (Mapeamento, Guardar, separação), Expedição (repositório `GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling`) e
Devoluções (repositório `GOOD-Devolucoes-x-Marketplaces-x-NFsBLING`). É uma regra nova: daqui a uns meses ninguém vai lembrar dela.

## O caso

O **GH1T** (guincho hidráulico, Girassol) chega e sai em **2 caixas**, com o **mesmo EAN** nas duas. O Bling tem o campo **Volumes**
no cadastro do produto, mas **não dá um código pra cada caixa** (o EAN é único por SKU), nem um cadastro à parte pro 2º volume.

## O que o dono decidiu (21/12)

- O produto continua **UM SKU no Bling**: um custo, um estoque em unidades (1 guincho = 1). **Nada de kit/composição**: o
  fornecedor fatura 1 item, o custo entra inteiro no SKU, e o dashboard não duplica nada ("não são tipo 2 custos duas vezes, não
  duplicar nada, pois é 1 produto só, apenas 2 ou mais volumes").
- **O volume 1 é o código de sempre** (o EAN; sem EAN, o SKU). **Do 2º em diante, o código é `<SKU>-parte<N>`**: `GH1T-parte2`,
  `GH1T-parte3`… — impresso pelo nosso sistema numa etiqueta com código de barras que o leitor lê.
- **Nas próximas compras da China**, quando o produto for de 2 ou mais volumes, o dono pede ao fornecedor que a caixa do volume 2
  já venha com `SKU-parte2` (e `-parte3`… nas demais). Chegando sem, a etiqueta sai pelo painel.
- **Na NF de compra/venda**, o dono confere se constam os volumes; senão, ajusta o campo **Volumes** no cadastro do produto no Bling.
  "Se atualizar o sistema nosso tem q pegar essa informação de volumes e dar o devido tratamento pros demais apps nossos."
- **Frete**: o Volumes do Bling vai na NF; postagem própria (Melhor Envio, centraldofrete) leva assim. Nada a fazer no nosso lado.

## Onde mora a informação

`lib/produto-volumes.js` — um arquivo por empresa (`produto-volumes.json` na pasta de cache dela). Cada SKU com mais de um volume
tem `{ volumes, fonte }`:

| fonte | de onde vem |
|---|---|
| `bling` | o campo **Volumes** do cadastro do Bling (≥ 2), gravado **sozinho** quando o produto é lido (`doBling`, chamado pela busca do produto em `lib/checkout/rotas-catalogo.js`). O Volumes que volta pra 1 no Bling tira daqui. |
| `painel` | o **admin marcou** na tela de produto (🔎 Buscar produto do checkout: "Volumes do produto" + Salvar → `POST <prefixo>/produto-volumes`). Vale **por cima** do Bling — inclusive "1", quando o Volumes do Bling está errado. |

Funções (todas recebem a pasta da empresa):
- `volumesDe(dir, sku)` → `N` (1 = normal) | `null` (o arquivo não lê: **não se sabe** — nunca tratar como 1 calado).
- `lerCodigo(codigo)` → `{ sku, parte }` se o código tem a forma `<SKU>-parte<N>` (N de 2 a 9) — sem conferir o cadastro.
- `parteDe(dir, codigo)` → `{ sku, parte, volumes }` só se o SKU está **marcado** com pelo menos N volumes; `{ erro }` se está
  marcado mas não tem aquele volume; `null` se não é parte de nada marcado (um SKU que por acaso termine em "-parte2" não vira volume
  de outro).
- `codigoDaParte(sku, n)` → `"GH1T-parte2"` (n ≥ 2) ou o SKU (n = 1).

## Como a busca responde (`GET <prefixo>/buscar-produto?q=`)

- O produto normal: a resposta leva `volumes` (só quando não é 1; `null` = não se sabe) e `volumes_bling` (o campo do Bling, ≥ 2).
- O código bipado é `GH1T-parte2`: a resposta é o **produto GH1T** com `parte: 2`, `volumes: 2` e `codigo_lido`. Se o SKU ainda não
  estava marcado, a busca lê o produto no Bling e, se o Volumes dele cobre aquela parte, grava e responde (o código que veio na caixa
  do fornecedor funciona de primeira). Com a vizinha do galpão (`vizinha=1`), a parte de um produto marcado NELA também é achada.
- `GH1T-parte3` num produto de 2 volumes: `ok:false` com o erro ("o GH1T tem 2 volumes — não existe a parte 3").

## Quem está fora do Mover-Pedidos (o Devoluções) pergunta assim

`GET /<pasta-do-checkout>/produto-volumes?skus=A,B,C` (até 50 SKUs; a ponte de sempre, a mesma chave do `/buscar-produto`) →
`{ ok: true, volumes: { A: 2, B: 1, C: 1 } }` — só do registro, sem chamar o Bling (rápido, sem cota). O registro ilegível responde
**409 `{ ok:false, nao_sei: true }`**: "não sei" não é "1 volume".

## As caixas de cada pedido (pra Expedição) — 22/12/2026

O pedido de 1 GH1T pode vir do Bling com 1 volume no transporte, e a Expedição pediria 1 foto só. A lista de pedidos do Bling não
traz os itens (ler o detalhe de todo pedido lá gastaria a cota). Quem já lê os itens é o ciclo do checkout daqui: ao guardar o
pedido ele anota em `<CACHE_DIR>/pedidos-volumes.json` quantas **caixas** o pedido tem pelos produtos de 2+ volumes (unidades ×
volumes; o kit pelos componentes) — `lib/pedidos-volumes.js`. A Expedição consulta `GET /servico/pedidos-volumes?conta=girassol`
(`lib/pedidos-volumes-servico.js`; a chave dedicada dos serviços no header `x-ritmo-key`, a mesma do porteiro do Bling) e usa o
**maior** entre isso e os volumes do Bling. É o mínimo: os outros itens do pedido podem ir em mais caixas. O registro ilegível
responde 409 "não sei". O produto marcado como 2+ volumes DEPOIS de o pedido ser guardado só entra quando o ciclo guardar o pedido
de novo.

## O que cada app TEM que fazer (o combinado — o que já foi feito está marcado)

- [x] **Cadastro e etiqueta** (checkout, 🔎 Buscar produto): a linha "📦 N volumes" com 🏷️ Vol 1 (o EAN de sempre) … 🏷️ Vol N
  (`SKU-parteN`); o admin marca quantos. A etiqueta 4×2,5 do volume N: título "VOLUME N/M · nome", o código `SKU-parteN` e as barras
  dele (`lib/checkout/painel/etiqueta-produto.js`).
- [x] **Checkout offline (bipe do pedido)** (21/12, parte 2): o pedido (`GET <prefixo>/pedido/:id`) leva em cada peça bipada os
  `volumes` (o item simples; no kit, cada componente). A peça de N volumes só fica pronta com o bipe de **todos**: o EAN (volume 1)
  e o `SKU-parteN` de cada um, na quantidade da peça (`lib/checkout/painel/painel-volumes.js`). A linha da peça mostra "📦 N
  volumes" com o que já foi bipado de cada um; o EAN bipado de novo, com o volume 1 completo, avisa qual código falta (não conta).
  O +1 do admin é a unidade inteira. **`volumes: null`** (o registro não leu) conta como 1 volume, **com o aviso** na linha pra
  conferir a caixa — o checkout do dia não para por um arquivo ilegível.
  O ciclo do checkout (`lib/checkout/ciclo-empresa` › `cachearPedido`) grava o Volumes do Bling de cada produto que o pedido lê (o
  item e os componentes do kit): o produto vendido não precisa ter sido aberto no 🔎 Buscar produto pra o checkout saber.
  O kit guardado (o `KIT_CACHE_FILE`) leva o Volumes de cada componente; o kit guardado ANTES disto (sem o campo) relê os
  componentes uma vez, fora do horário do galpão (como a medida) — até lá, o componente vendido só dentro de um kit antigo conta
  como 1 volume. O mesmo produto em mais de uma linha do pedido (dois kits com o GH1T): cada linha espera os volumes dela.
  Os pedidos que já estavam baixados quando isto entrou (o pedido com etiqueta não é baixado de novo): UMA varredura, à noite,
  lê o Volumes dos produtos deles que ainda não têm registro (`lib/produto-volumes-varredura.js`). Até ela rodar, um pedido
  antigo com um produto de vários volumes que ninguém abriu no 🔎 Buscar produto conta como 1.
- [x] **Expedição** (`GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling`, 21 e 22/12): uma foto por volume na coleta, e as caixas do
  pedido pelo produto (a seção "As caixas de cada pedido", acima).
- [x] **Devoluções** (`GOOD-Devolucoes-x-Marketplaces-x-NFsBLING`, 21/12): o produto devolvido de N volumes espera os N bipes; chegou só uma
  caixa → "1 de N" (como a devolução em vários pacotes, `/areas/devolucao-parcial-multipacote`), sem fechar a triagem.
- [ ] **WMS** — o dono decidiu (22/12): **"Cada caixa na sua posição"**; o peso e a medida de cada caixa informados **pelos dois**
  (o estoquista na contagem e o admin na busca de produto); a separação **manda buscar as 2 caixas**.
  - [x] **A contagem (22/12)**: a caixa 1 é o SKU (`GH1T`, o EAN); a caixa 2 em diante é uma LINHA própria no estoque do galpão, com
    o código dela no lugar do SKU (`GH1T-parte2`) — contar, mover, desfazer e o histórico como qualquer linha. `lib/galpao-volume.js`
    diz qual SKU é caixa (só de produto marcado com 2+ volumes NAQUELA empresa) e de qual produto. O que muda por ser caixa: **não vai
    pro Bling** (nem a contagem — sai da lista do ✅ Aprovar e vai pra carta "📦 Caixas…", com o "bate / ⚠️ não bate" contra a caixa 1 —,
    nem a localização, nem a pergunta de kit); o saldo e a fila de pedidos dela são os **do produto**. Na tela, a busca do código da
    caixa vira a linha dela (`inventario-galpao.js` › `caixaDaBusca`), e quem escolhe a caixa 1 vê o aviso de onde contar as outras.
  - [x] **Obrigatório no 📍 Mapeamento (24/12)** — bipou uma caixa (GH1T = a 1; GH1T-parte2 = a 2) sem o peso ou a medida DELA: o quadro
    ⚠️ ATENÇÃO pede antes de lançar, como no produto de 1 volume (o dono: "eh só pegar pelo SKU, lembra q quando tem mais de 1 volume, já
    vai ter um SKU pro 2o volume"). Fica no registro das caixas; não vai pro Bling (lá é um cadastro só, o do produto inteiro).
  - [x] **O peso e a medida de cada caixa (22/12)** — o dono, perguntado se quem informa é o estoquista ou o admin: "Os dois. Pq ppr
    exemplo, eu ja tenho aqui o peso e a medida, entao dessa vez posso preencher. Mas deixa tb pra ele preencher la … Entao os 2
    podem." O Bling só tem o peso e a medida do produto INTEIRO; os de cada caixa ficam em `<CACHE_DIR>/produto-volumes-caixas.json`
    (`lib/produto-volumes-caixas.js`), com quem informou, quando e o histórico. Informa-se em dois lugares, por qualquer pessoa
    logada (`POST <prefixo>/produto-volumes-caixa { sku, parte, kg?, medida? }`; o produto da empresa vizinha grava no registro
    dela): no 📍 Mapeamento, na linha "⚖️ caixa n/N" do produto escolhido (✏️ abre os campos), e na 🔎 Buscar produto do checkout,
    uma linha por volume. A busca do produto manda o que se sabe em `vol_caixas`. No WMS, todo peso passa por
    `pesoComCaixas`: a linha da caixa 2+ pesa o informado dela (sem informar, **sem peso** — nunca o do produto); a da caixa 1, o
    informado dela (sem informar, o do Bling, que é o produto inteiro — pesa a mais, o lado seguro da ⚖️ trava). O volume (m³) no
    🗺️ Mapa segue a mesma regra, pela medida.
    - (22/12) A capacidade da posição ("cabem N") e o 📥 Guardar usam a medida da caixa (`medidaDaPeca`): a informada dela; a
      caixa 2+ sem informar fica sem conta (nunca a do produto inteiro); a caixa 1 sem informar, a do Bling.
  - [x] **A separação (22/12)** — o dono: "Mandar buscar as 2 caixas". Ao criar a lista (e a onda), cada caixa 2+ entra no pedido como
    uma linha a mais, na mesma quantidade (`lib/galpao-volume.js` › `itensComCaixas`, em `rotas-galpao-separacao.js` › `filaDeHoje`):
    a lista manda buscar na posição DELA, o bipe é o da etiqueta DELA (`GH1T-parte2` — o EAN, que é o da caixa 1, não vale nessa
    linha) e a baixa é na linha DELA do estoque. A lista só fecha com as duas; a caixa 2 que ninguém contou fica "sem posição" (dito,
    não escondido). A trava da finalização do checkout espera a caixa 2 dos pedidos cuja lista a levou. O pedido que já estava
    numa lista quando o produto foi marcado: a próxima lista criada leva a caixa 2 dele como diferença (`mudou`). O registro dos
    volumes que não lê não para a separação: a lista sai sem as caixas 2+, fica marcada (`sem_volumes`) e
    a tela diz no cabeçalho dela, pra quem abrir a qualquer hora.
    - (22/12) O lugar do 🛒 carrinho: a linha de cada caixa vai com a medida informada dela (`dim`, em cm); sem informar, sem medida
      (o maior lugar livre, marcado). O produto com a caixa 1 informada entra com a medida dela, não a do produto inteiro.
  - [x] **O giro (22/12)**: cada pedido com o produto é uma visita também a cada caixa 2+ dele, com as mesmas peças
    (`lib/galpao-giro.js` › `contar`, `volumesDe`) — a caixa fica com a classe do produto (não vira "sem visita", que a 🔁 troca
    mandaria subir) e sai junto dele (a afinidade: as casas perto). O volume da caixa no fluxo é o da medida informada dela; sem
    informar, sem fluxo. Quem lê o giro pela linha do estoque (casa, reposição, troca, guardar) acha a caixa pelo código dela.
    Os volumes que não leram: o giro sai sem as caixas e a etapa da madrugada diz.
    - A 🌦️ temporada (as vendas do ano passado) eleva a caixa junto com o produto (`herdarClasse`, depois da temporada).
  - [ ] Conferir na prática o 📥 Guardar, a casa, o juntar e a reposição com a linha da caixa (agora com giro e medida).
  - **Decidido (o dono, 22/12): a caixa 2 CONTA nos totais** — "GH1T, como sao 2 partes, tem q entender q cada parte é uma coisa. e elas
    podem estar juntas ou separadas no estoque". O resumo da posição, do prédio, da rua e do galpão ("N SKUs · M un.") soma a linha da
    caixa 2 como a coisa que ela é (10 GH1T = 10 na caixa 1 + 10 na caixa 2). Não tirar da soma. (O custo continua o da caixa 1: não dobra.)

Regras pra quem for fazer qualquer um desses:
- **Ler os volumes pela busca do produto** (a mesma rota, ou `lib/produto-volumes` dentro deste repositório) — nunca copiar a regra.
- **`null` é "não se sabe"**: não liberar a conferência como se fosse 1 volume; avisar.
- **O estoque e o custo são do SKU**, em unidades: o volume 2 bipado não soma unidade nem custo nenhum.
- Vale pras **três empresas** e as que vierem (a regra está no `lib/`, a empresa é a pasta).
