# Conector de leitura — o Claude consulta o que é nosso, sem editar

**O pedido do dono (23/12/2026):** "Nao é melhor criar um acesso ao dashboard checkout etc tudo nosso só com visao sem
edição? Assim vc acessa e nao fica me pedindo." … "As env var vc nao vai conseguir ler certo? As 3 d uma vez".

É um conector do Claude (servidor MCP, o mesmo tipo do conector do Jodda) dentro do Mover-Pedidos. Ligado uma vez, as
conversas do Claude passam a consultar sozinhas — sem print, sem JSON colado.

## O que ele lê

| Grupo | Consultas |
|---|---|
| Dashboard | `resumo_periodo`, `comparar_periodos`, `comparar_mesmo_dia_da_semana`, `ranking_itens`, `buscar_item`, `evolucao_item`, `calendario_comercial`, `gasto_anuncios`, `reputacao_mercado_livre`, `anuncios_mercado_livre`, `saude_conta_shopee`, `anuncios_do_item`, `fatura_mercado_livre` (as cobranças do ML por descrição e onde o dashboard conta cada uma) |
| Pedido a pedido | `pedidos_do_periodo` — a lista de vendas do dashboard (até 31 dias, 200 por página): o número do pedido no marketplace, os itens, valor, custo, comissão, frete, margem e a fonte da comissão/frete (real, estimado, ausente). Pra conferir contra outro sistema e achar a venda sem comissão ou frete gravado |
| Margem por anúncio | `margem_por_anuncio` — a aba Margem da página 🤖 Agentes: quanto sobra de 1 unidade de cada anúncio ativo do Mercado Livre, a pior primeiro, e o que falta quando não dá pra calcular (só onde a leitura está liberada: hoje a AMBTotal). Não dispara leitura |
| Magalu, o que foi cobrado | `vendas_magalu` — o cofre do Magalu (a API e o relatório de vendas que o dono sobe no Financeiro): por mês e, com datas (até 92 dias), pedido a pedido: venda, serviços, tarifa fixa, coparticipação, descontos pagos pela loja e pelo Magalu, repasse, cancelado; e os pedidos do relatório que não fecharam a conta |
| Leroy, o extrato do portal | `extrato_leroy` — o que a Leroy cobrou e pagou, pedido a pedido (venda, frete repassado, comissão, estorno), quanto já foi pago e quanto falta receber, a mensalidade, e a venda do extrato que falta no dashboard. 200 por página. Lido toda madrugada pela API, só leitura. |
| Os anúncios do Mercado Livre no Bling | `anuncios_no_bling` — o que a API do Bling responde sobre os anúncios de um SKU (a "Nova experiência de anúncios"), por cada acesso da empresa, e se falta permissão. Vai ao Bling: um SKU por vez, só leitura |
| Financeiro | `financeiro_guardado` — o que está guardado na tela Financeiro (dentro do DRE), por ano ou por mês: de quem é, o que é, de que mês, e o que falta no que chega todo mês. Com `mes`, as notas de serviço do Magalu lidas por dentro: o total de cada uma e, com `linhas` ou `pedido`, linha por linha. Mostra o nome e a observação de cada arquivo, com CPF, e-mail e telefone cobertos; não o conteúdo de extrato. Só onde o DRE está ligado |
| As outras telas | `ler_tela` — o que a própria tela lê, sem conta nova: o DRE (o mês em cascata, lançamentos, tributos, notas, lembretes, configuração, inscrições estaduais, ICMS por estado), o dinheiro da Shopee (saldo na carteira, saques e se caíram no banco), o do TikTok (cada pagamento dele e se caiu no banco), a página 🤖 Agentes (e os anúncios de uma promoção, e a publicidade da fatura), o estoque do dia, o galpão (o que está contado e onde, histórico, casas, trocas, espaço, planta, medidas, configurações, etiquetas de caixa, relatórios, pesos e medidas) e o andamento das rotinas (madrugada, recarga do histórico, imposto). A lista é fechada (`lib/conector-leitura-telas.js`): só entra rota que não grava e não vai ao Bling. O dono, 26/12: "Tem q dar um jeito pra vc entrar com o conector e ver tudo leitura 100%" |
| Checkout | `expedicao_do_galpao` (fila, sem etiqueta, presos sem nota fiscal, conferidos por dia), `notas_travadas`, `vendas_recriadas` (as vendas do ML que o sistema recriou sozinho no Bling, com o número do pedido, e as que não criou, com o motivo) |
| Saúde | `saude_do_sistema` (porteiro do Bling, canário de tokens, notas do Magalu Full, vigia do ML Full, backup dos dados) |

Cada consulta pede a `empresa` (`empresas` lista os ids). Os números do dashboard são os do chat de análise: o mesmo
agregado da tela, com as contas feitas em código e os avisos de cada período.

## O que ele NÃO faz

- **Não grava nada**: não existe consulta que mova pedido, emita nota, resolva aviso ou dispare rotina.
- **Não lê variável do Render**, chave, senha nem token — não há consulta pra isso, e toda resposta passa pela rede da
  saída (`lib/http/saida-sem-segredo.js`).
- **Não gasta cota do Bling**: a única consulta do chat que vai ao Bling (`estoque_atual`) fica de fora.
- **Não devolve dado de cliente** (nome, documento, endereço). Em `ler_tela` e `financeiro_guardado`, o campo de cliente é tirado pelo nome dele, e CPF, e-mail e telefone escritos num texto são cobertos. O número do pedido só sai em `pedidos_do_periodo`, `vendas_magalu`, `vendas_recriadas` e nas linhas de `financeiro_guardado`, que existem pra conferir pedido a pedido.

## Como ligar (o dono, uma vez)

1. No Render, serviço **Mover-Pedidos-Aguardando-x-Atendido** → Environment → criar a variável
   `CONECTOR_LEITURA_SENHA` com uma senha nova de **16 caracteres ou mais** (não use a ADMIN_KEY). Salvar e esperar o
   deploy.
2. No Claude: Configurações → Conectores → adicionar conector personalizado, com o endereço
   `https://mover-pedidos-aguardando-x-atendido.onrender.com/conector-leitura/mcp`
3. Clicar em conectar: abre uma tela **do nosso serviço** pedindo a senha do conector. Digitar ali — nunca na conversa.

Sem a variável (ou com ela curta) o conector fica desligado: os endereços dele respondem 404.

## Como desligar ou revogar

- **Desligar na hora, sem ir ao Render (o dono, 23/12: "botão On/OFF Conector Claude"):** no Checkout Offline de qualquer
  empresa, logado como admin, o botão **🔌 Claude: ON/OFF** na fileira de cima. OFF = o conector responde 404 em tudo, pras
  três empresas. Ligar de novo por ali não exige refazer a ligação no Claude (os crachás não são apagados). O estoquista não
  vê o botão e a rota dele responde 404.
- **Revogar tudo na hora:** trocar o valor de `CONECTOR_LEITURA_SENHA` no Render (todo crachá emitido deixa de valer).
- **Desligar:** apagar a variável.

## Pra quem mexe no código

- A porta e os crachás: `lib/conector-leitura.js`. As consultas: `lib/conector-leitura-consultas.js`. O botão: `lib/conector-leitura-chave.js`,
  `lib/checkout/rotas-conector-claude.js` e `lib/checkout/painel/painel-conector-claude.js` (teste `scripts/teste-conector-claude-botao.js`).
- `vendas_magalu` lê o disco direto (`lib/conector-leitura-magalu.js`, teste `scripts/teste-conector-magalu.js`).
- `extrato_leroy` lê o último extrato guardado (`lib/conector-leitura-leroy.js`, teste `scripts/teste-conector-leroy.js`).
- Consulta nova = de leitura, sem dado de cliente, sem segredo, sem Bling ao vivo. Entra no catálogo de
  `conector-leitura-consultas.js`; se chamar rota por dentro, o caminho entra em `CAMINHOS_PERMITIDOS` (e a rota não
  pode gravar).
- Teste: `scripts/teste-conector-leitura.js`; mutações: `scripts/fixtures/mutacoes/conector-leitura.json`.

## O que ele ainda não enxerga (e a fila)

1. **Do galpão, o que grava ao ser lido**: as listas de separação e os carrinhos (confirmam a separação que ficou no meio), as tarefas (marcam quando nasceram), a reposição e o juntar (perguntam às listas de separação) e a lista da contagem. Entram quando essas rotas tiverem um jeito de só ler. O que vai ao Bling (a posição, os saldos, o Aprovar) fica fora pela cota.
2. **O conteúdo dos extratos do Financeiro**: tem nome de cliente em Pix. Entra com o leitor de extratos (F4 de `docs/NORTE-FINANCAS.md`), já sem os nomes.
3. **O Ponto**, a Expedição, o Devoluções e o serviço da Shopee.
