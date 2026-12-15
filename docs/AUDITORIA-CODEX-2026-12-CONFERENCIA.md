# Conferência das 354 fichas da auditoria — dez/2026

**15/12/2026 · 354 fichas conferidas · 4 versões fixadas · somente testes locais.** Cada linha é contada uma vez no primeiro repositório indicado. A situação descreve o caso da ficha. A confirmação de uma condição de teste não mede a frequência em produção.

## 1. Resultado por repositório

| Repositório | Confirmada | Parcial | Já corrigida | Falso positivo | Decisão documentada | Depende de dado | Mesma causa de | Total |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mover | 202 | 6 | 4 | 0 | 1 | 0 | 0 | 213 |
| Expedição | 43 | 0 | 1 | 0 | 1 | 0 | 1 | 46 |
| Shopee | 48 | 0 | 0 | 0 | 0 | 0 | 0 | 48 |
| Devoluções | 44 | 0 | 0 | 0 | 3 | 0 | 0 | 47 |
| **Total** | 337 | 6 | 5 | 0 | 5 | 0 | 1 | 354 |

**Cinco correções verificadas.** A129 e A131 foram corrigidas no [#1317](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1317), A138 e A144 no [#1318](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1318) e A204 no [#43](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/43) da Expedição. A337 repete A236. Revisei a gravidade de 29 fichas, incluindo as cinco encerradas. O total de confirmadas inclui riscos condicionais e dívida técnica. Ele não mede incidentes ou perdas.

- **Antes de automatizar a guarda**, preservar a conferência física manual e fechar o vínculo com a triagem. A001 e A308 descrevem o desenho atual. A troca de disponibilidade entre pedidos na separação coletiva de A010 e a repetição entre instâncias em A304 merecem correções próprias.
- **Antes de ampliar o uso da GOOD**, comparar os tipos e as restrições das colunas de A320 e A321. Os dois casos falharam com o esquema do repositório em PostgreSQL local. Em A117, conferir o vínculo exato entre SKU e produto antes de montar uma compra.
- **Na Expedição**, 2 de 20 rodadas tiveram falha. A346 falhou em 2 e A347 em 0. A série completa usa as rodadas 2 a 21. A tentativa 1, com uma porta ocupada, está discriminada abaixo.
- **Ads e preço** calculam propostas e podem gravar controles locais quando chamados. Não encontrei nesse fluxo execução autônoma de campanha, gasto de verba ou alteração de preço.

As seis parciais são **A031, A133, A134, A135, A163 e A167**. Em **A001, A236, A308, A322 e A353** a documentação justifica o comportamento atual. A040 e A042 têm provas condicionais reproduzíveis. Por isso as perguntas ao dono sobre frequência e impacto não mudam a classificação. Em A320 e A321 a referência foi o banco reconstruído do esquema versionado.

### Versões e método

A referência é o [arquivo original do PR #1315](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/7d60482658b4d491422d6eb0725cb923d333c6d8/docs/AUDITORIA-CODEX-2026-12.md) no commit `7d60482658b4d491422d6eb0725cb923d333c6d8`. O código de referência do Mover naquele parecer era `41029787`. Fixei as versões da tabela em 15/12, às 06:55 UTC, após detectar duas atualizações durante os testes. No Mover, a comparação encontrou [#1316](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1316), [#1317](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1317), [#1318](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1318) e [#1319](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1319). Na Expedição, o [#43](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/43) mudou a restauração de problemas. Shopee e Devoluções conservavam os SHAs do parecer. A tabela usa os oito primeiros caracteres dos commits abaixo, na mesma ordem dos repositórios em cada linha.

| Nome curto | Repositório | Commit da main verificada |
| --- | --- | --- |
| Mover | Mover-Pedidos-Aguardando-x-Atendido | [`912a8ea286e40b8488ab8f24230c3e76cb4e9dfa`](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/commit/912a8ea286e40b8488ab8f24230c3e76cb4e9dfa) |
| Expedição | GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling | [`d5b66f26be0fd8c1751123b7a7665f8a5687a7ad`](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/commit/d5b66f26be0fd8c1751123b7a7665f8a5687a7ad) |
| Shopee | ambtotal-shopee-nf-sync-x-bling | [`50b4fd217a936233ab1281e60b7b023671a9ad81`](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/commit/50b4fd217a936233ab1281e60b7b023671a9ad81) |
| Devoluções | GOOD-Devolucoes-x-Marketplaces-x-NFsBLING | [`e60ff1b0676c29813d254cf1dab5dda4c26bbd79`](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/commit/e60ff1b0676c29813d254cf1dab5dda4c26bbd79) |

Li antes das provas o `CLAUDE.md` dos dois projetos, `docs/TRIAGEM-DUPLICADA.md` de Devoluções, `docs/NORTE-2026-12.md` e `docs/NORTE-WMS.md` do Mover, além de `AGENTS.md` da Expedição. O índice de testes distingue uma reprodução completa de uma etapa testada e de uma leitura complementar. Usei cópias locais separadas, dados sintéticos, disco temporário e respostas simuladas de ERP, lojas e transportadoras. Os testes de navegador e banco usaram serviços locais. Nenhum pedido, anúncio, saldo ou nota real foi modificado. Não consultei a base implantada.

Refiz os cenários descritos nas fichas. O PR original traz o relato dos testes. Os roteiros de reprodução neste arquivo foram reconstruídos para esta conferência. Quando uma prova só cobre um trecho, a tabela e o índice de testes delimitam o alcance. Um POST observado com resposta simulada prova a tentativa local. A aceitação pelo serviço externo continua desconhecida.

### A001, A308 e a triagem duplicada

**A NF de devolução habilita a guarda manual. Importá-la sozinha não soma saldo à posição.** A condição é informada por quem guarda (`docs/NORTE-WMS.md:20`). No teste, guardar manualmente em posição comum somou uma peça mesmo sem evento de recebimento. A regra de posição de defeito funciona quando declarada. O risco de guardar na área errada explica manter P1 em A001. A vinculação obrigatória à triagem está prevista em `docs/NORTE-2026-12.md:30,40–41,81`.

A308 trata do que Devoluções produz. O fluxo separa peças boas e defeituosas. Ainda falta distinguir o que foi recebido, está pendente ou diverge, identificar caixa e linha e confirmar guarda parcial com recibo que sobreviva à perda de resposta. Um par de cards ligado pelo grupo é insuficiente para liberar saldo automático. Essa diferença de escopo explica P2 em A308.

Em `docs/TRIAGEM-DUPLICADA.md:7–25,92–104` e `CLAUDE.md:165` de Devoluções, **nova triagem intencional com aviso é permitida**. Não recomendo trava por pacote. Na A304 a mesma operação enviada duas vezes em série deixou duas linhas em cada empresa no banco local. Duas instâncias simuladas disputando a mesma chave geraram quatro linhas. Uma única parte sobrevivente também pôde encerrar a repetição como sucesso. A proteção deve reconhecer a operação e verificar a integridade do par.

### A117 e A118 no Plano de Compra
A117 e A118 passam pela seção **Plano de Compra** do dashboard administrativo. O caminho existe em `/girassol-backup-offline/dashboard`, `/good-checkout-offline/dashboard` e `/amb-checkout-offline/dashboard`. A página comum cria `secCompra` e carrega o script do plano em `lib/checkout/painel/dashboard.html:1848,1863,1970,2709`. A rota administrativa está em `lib/checkout/rotas-comuns.js:411–425`. O gerador aplica o prefixo de cada empresa em `lib/checkout/dashboard-modelo.js:121–122`. Ao montar as três telas localmente, confirmei a seção, o caminho do script e o botão de criação em todas. As três entradas injetam o leitor e o gravador da própria empresa em `girassol-backup-offline/gbo-app.js:534–540`, `good-checkout-offline/index.js:669–677` e `amb-checkout-offline/index.js:527–534`.

Sob cada prefixo, `GET /plano-compra` calcula e guarda o cadastro. Marcar itens, clicar em **lançar no Bling…**, escolher o fornecedor via `GET /compras-fornecedores` e clicar em **conferir** chama `POST /compras-pedido` com `ensaio: true`, só para prévia. O botão **criar o Pedido de Compra** exige que os itens e dados digitados confiram e chama o mesmo POST, desta vez com identificação do envio e sem ensaio. Ver `lib/checkout/painel-plano-compra.js:102–112,437,468–495,552–561`. A fábrica requer o perfil administrador, o leitor e o gravador configurados. O campo `ensaio` decide entre montar e lançar em `lib/checkout/fabrica-rotas-painel.js:527–555`. Só no lançamento é feita uma tentativa de `POST /pedidos/compras` ao Bling, em `lib/checkout/compras-lancar.js:205–241`. Não há compra automática ao calcular a sugestão. O teste existente de tela passou ao percorrer os botões e simular perda da resposta em `scripts/teste-plano-compra-lancar.js:76–88,133–140,177–205`.

O teste de rota usou as três fábricas e Bling simulado. Ao buscar A e receber B, a compra levou o ID de B. Repetir o mesmo envio na mesma instância foi barrado. Recriá-la permitiu o segundo POST. **A118 exige nova ação de envio**. A tela grava uma trava local antes de mandar, pede conferência no Bling se faltar resposta e não repete sozinha (`lib/checkout/painel-plano-compra.js:353–367,486–519`). Um segundo computador não compartilha essa trava. O risco é perder a proteção entre computadores após reinício do servidor, sem prova de duplicação histórica. Em A127, mudar o custo entre conferir e criar também alterou o total transmitido.

Em A119–A121, o exemplo com um SKU precisa de todas as curvas para aparecer. O padrão da tela envia `ritmo=estoque` (`lib/checkout/painel-plano-compra.js:88–90,154,586–592`). Isso explica a diferença entre 277 na tela e 284 no padrão da API. Com datas explícitas foram 274 nos dois modos.

### A129 a A147 no piloto de Ads e preço

Rodei `tests/ads.cjs` contra `41029787` e a versão atual. Das 19 fichas, 12 reproduziram, 3 ficaram parciais e 4 foram corrigidas. Os commits que mudaram os resultados foram [`a6ac76139d28ef5f9fca516b21dc1dc9c63c2f39`](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/commit/a6ac76139d28ef5f9fca516b21dc1dc9c63c2f39) e [`dc8a04b2dbb7efa6f78d8bb474bbcbe2b5fcf78b`](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/commit/dc8a04b2dbb7efa6f78d8bb474bbcbe2b5fcf78b).

- `lib/ads-gaiola.js:368–401` pode escrever ou liberar reserva no livro local. A reserva afeta propostas seguintes e não movimenta saldo no marketplace.
- Em `lib/agente-preco-rodada.js:118–130`, sombra registra simulação, aprovação fica pendente e uma decisão de executar retorna `SEM_MAOS`, sem executar a ação.
- O #1319 acrescenta o diário do vendedor. `lib/vendedor-diario.js:171–195,222–228,285` registra eventos e soma resultados. Até uma entrada chamada `EXECUCAO` descreve o que ocorreu. Gravar o evento não dispara a ação. Ver `docs/GIRASSOL-ADS-PILOTO.md:432–449`.
- A busca de chamadores nas rotas e rotinas agendadas não mostrou ligação da rodada ao servidor. `docs/GIRASSOL-ADS-PILOTO.md:148–159` documenta essa etapa. A conclusão vale para esses módulos e para a versão conferida. Não abrange ações manuais em outros sistemas.

### Expedição, A346 a A348
Executei `node test/roda-testes.js` 21 vezes seguidas em `d5b66f26` para obter 20 rodadas completas, preservando as falhas e os resultados de todas as tentativas. Usei Node 22.24.0, Playwright 1.62.1 e Chromium 151.0.7922.173 no Linux, com o mesmo código em todas. O navegador usou o executável local. Servidores e integrações ficaram restritos ao ambiente de teste. Outros ensaios locais compartilharam a máquina durante parte da série. O tempo varia com a carga.

**Primeiras 20 tentativas da versão atual.** Houve 3 rodadas com falha. A346 falhou em 3 delas. O teste de dois aparelhos teve 0 falhas pela presença de 5002 e uma falha de infraestrutura. Na tentativa 1 o servidor local de A347 falhou ao iniciar (`EADDRINUSE`). `test/_servidor.js:15–21,26–42` procura uma porta livre e solta a porta antes de subir o servidor filho. Não atribuí essa ocorrência ao código da coleta. A espera de A346 também falhou naquela tentativa.

**Nas 20 rodadas completas consecutivas, de 2 a 21, 18 terminaram com 9/9 e 2 tiveram falha.** Das 180 execuções individuais, 178 passaram, 2 falharam e nenhuma foi pulada. A346 falhou em 2/20 nas tentativas 2, 5. A347 falhou em 0/20. Os demais sete testes passaram em todas. Não use essa proporção como taxa de incidentes em produção.

**Como conciliar com o resultado anterior ao merge do [PR #42](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/42).** No primeiro pai `ff9113d7`, contei oito testes e obtive 8/8 com navegador em uma execução de controle. A ponta do PR `b2da1515` já tinha nove. Ela e o merge `1bccab1c` têm a mesma árvore Git `ddf85eabdc41c19759f89cf11b7391b446f9b80e`. Portanto uma execução anterior ao merge com 9/9 é plausível. O #43 manteve os nove arquivos de teste e ampliou o cenário de retenção em `test/despacho-no-aparelho.test.js:184–214`. No mesmo simulador, antes do #43 o reinício encaminhava os IDs 1 e 2. Após o #43 só o ID 1 foi despachado, pois o 2 estava retido. A200 continua distinta, pois trata da leitura do lote pelo Mover.

**Controle em `1bccab1c`, antes do #43.** Registrei também 20 rodadas seguidas da árvore do #42, em outra pasta. Houve 10 rodadas com falha, 10 ocorrências de A346 e 0 de A347. Os dois processos de teste coexistiram durante parte do período. Cada série foi sequencial na própria cópia. O resultado do #42 não entra na contagem da main atual. A diferença de frequência não comprova melhoria em A346. A fila e o teste de 9814 não mudaram entre essas versões.

**A346.** No pedido sintético 9814, o outro aparelho retirou o bipe durante a leitura. `antesDeSair` vetou o PATCH, mas a exceção entrou no tratamento de falha transitória. A fila só elimina o item no próximo processamento. O teste em `test/lote-fechado-copia-velha.test.js:215–222` exige isso em 10 segundos. O servidor tem um retorno de pendências 5 segundos após o início, possíveis novos disparos e um ciclo normal de 5 minutos (`server.js:1276–1280,1319–1333,1365–1392,2395–2401`). A ordem desses eventos pode fazer a mesma asserção passar. No controle que retardou a entrada, o item seguiu na fila, com zero PATCH e situação 24. Avançar a rodada no simulador removeu o item sem envio. A correção deve tratar explicitamente a retirada e testar separadamente veto e limpeza.

**A347.** Corrijo a explicação anterior. O roteiro chama `closeColeta` se a coleta estiver ativa. A limpeza automática não cria uma retirada permanente, por decisão em `AGENTS.md:25–33`. Uma cópia no aparelho C ainda pode reapresentar 5002 (`public/06-render-coleta.js:158–184`, `public/12-sync-init.js:494–518`). A restauração filtra as novas etiquetas e a comparação final examina o lote inteiro (`test/navegador/dois-aparelhos.js:156–189,197–207`). Sincronizei C entre o fechamento de E e a abertura de F. O pacote estava ausente, reapareceu e F enviou 5002, 5012 e 5013. Com retirada explícita no aparelho antigo, F enviou só 5012 e 5013. O 5011 continuou fora nos dois casos. Separar os usuários ou o estado dos cenários evita a interferência sem mudar a regra do galpão. A classificação inclui essa reprodução controlada.

**A348.** Sem Playwright, em controle separado, o mesmo comando retornou sucesso com oito testes e avisou que pulou o dos navegadores. Executar a bateria com o navegador e exigir nove resultados torna a cobertura verificável.

<details><summary>Todas as tentativas de 15/12/2026, em UTC. O número identifica a ordem dentro de cada versão</summary>

| Ordem | Início #43 | Duração #43 (s) | Aprovados #43 e motivo de falha | Controle #42 · início e resultado |
| --- | --- | --- | --- | --- |
| 1 | 06:56:04 | 187 | 7/9 · A346 · porta ocupada | 06:22:50 · 9/9 |
| 2 | 06:59:11 | 267 | 8/9 · A346 | 06:27:11 · 9/9 |
| 3 | 07:03:38 | 256 | 9/9 | 06:31:30 · 8/9 · A346 |
| 4 | 07:07:55 | 258 | 9/9 | 06:35:36 · 9/9 |
| 5 | 07:12:13 | 245 | 8/9 · A346 | 06:39:54 · 8/9 · A346 |
| 6 | 07:16:18 | 254 | 9/9 | 06:43:57 · 9/9 |
| 7 | 07:20:32 | 251 | 9/9 | 06:48:11 · 8/9 · A346 |
| 8 | 07:24:43 | 250 | 9/9 | 06:52:18 · 8/9 · A346 |
| 9 | 07:28:53 | 252 | 9/9 | 06:56:24 · 9/9 |
| 10 | 07:33:05 | 254 | 9/9 | 07:01:08 · 8/9 · A346 |
| 11 | 07:37:19 | 253 | 9/9 | 07:05:26 · 9/9 |
| 12 | 07:41:32 | 257 | 9/9 | 07:09:43 · 8/9 · A346 |
| 13 | 07:45:49 | 253 | 9/9 | 07:13:49 · 9/9 |
| 14 | 07:50:02 | 251 | 9/9 | 07:18:02 · 8/9 · A346 |
| 15 | 07:54:13 | 254 | 9/9 | 07:22:05 · 9/9 |
| 16 | 07:58:27 | 251 | 9/9 | 07:26:16 · 9/9 |
| 17 | 08:02:38 | 251 | 9/9 | 07:30:27 · 8/9 · A346 |
| 18 | 08:06:49 | 251 | 9/9 | 07:34:28 · 8/9 · A346 |
| 19 | 08:11:00 | 252 | 9/9 | 07:38:39 · 9/9 |
| 20 | 08:15:12 | 251 | 9/9 | 07:42:55 · 8/9 · A346 |
| 21 | 08:19:24 | 254 | 9/9 | — |

</details>

### Demais verificações locais

- **Mover** · `node scripts/verifica.js` com Node 22.24.0 e contrato de Devoluções servido localmente. Sintaxe de 1.050 arquivos e 499/499 testes passaram, com dois de cada vez. O ESLint apontou zero erros e um aviso em A345. O teste das 16 telas passou. A340 foi repetida com e sem restrição de CPU.
- **Shopee** · `node scripts/verifica.js` com Node 26.15.0 e ESLint local. Passaram a sintaxe e a verificação de variáveis em 26 arquivos, a inicialização do servidor de teste e os 13 testes.
- **Devoluções** · `node verifica.js` com Node 22.24.0. Sintaxe de 94 arquivos e três HTML, 336/336 testes e inicialização local passaram. Na primeira rodada o processo isolado não encontrava o npm, e `lockfile-estrito` falhou. Corrigi o PATH do ambiente, repeti o teste e a bateria. A origem Git do teste era uma cópia local da main verificada. O verificador pulou a análise de escopo de PR por estar na branch main.

## 2. Conferência por ficha

A primeira coluna reproduz o título da alegação original para facilitar a busca. A conclusão atual está nas demais colunas. **P1** indica risco material para saldo, pedido, documento ou decisão operacional. **P2** cobre efeito condicionado, recuperação possível ou risco de integração. **P3** indica impacto limitado, manutenção ou clareza. Nas decisões documentadas, a gravidade expressa a consequência de uso incorreto ou de expansão. A seta indica revisão. Uma ficha encerrada não tem gravidade residual pelo caso testado.

Os códigos T remetem ao índice de reprodução na seção 3. As referências `arquivo:linha` são relativas à raiz indicada. Quando há mais de um repositório, os arquivos acompanham o fluxo descrito na evidência. Os números de pergunta remetem à seção 4.

| Ficha e alegação original | Repositório | Situação | Gravidade e motivo | Evidência na versão conferida | Main |
| --- | --- | --- | --- | --- | --- |
| A001 · Uma devolução entra no estoque bom antes de comprovar a chegada e a triagem (R02) | Mover | **DECISÃO DOCUMENTADA** | P1 mantida · Risco físico até a integração 06/07. | `docs/NORTE-WMS.md:20` atribui a decisão a quem guarda e `docs/NORTE-2026-12.md:30,40–41,81` prevê o vínculo futuro. A NF habilita a ação manual, sem creditar sozinha. Em `lib/checkout/rotas-galpao-entradas.js:235–279` confirmei CFOP 1202 mais posição comum, sem declarar defeito nem enviar triagem → 200 e saldo 1. Não há erro na execução da regra atual. T01 · Pergunta 5 | `912a8ea2` |
| A002 · O recibo da guarda não chega a outro aparelho que já tinha a nota aberta (R01) | Mover | **CONFIRMADA** | P1 mantida · Repetição após resposta perdida pode inflar a posição. | `lib/checkout/painel/guardar.html:320–327,418–433` usa a última lista. Em `lib/checkout/rotas-galpao-entradas.js:182–187,245–256` repeti o envio e ficou 1. Outra chave com o recibo ainda pendente somou 2 de 3. Duas guardas físicas continuam legítimas. T01 | `912a8ea2` |
| A003 · O detalhe incompleto de uma nota vira uma leitura definitiva | Mover | **CONFIRMADA** | P1 mantida · Uma lista incompleta pode ocultar mercadoria da bancada. | `lib/galpao-entradas.js:157–160,181–185` converte ausência de itens em lista vazia. O teste marcou 3 notas lidas, zero falhas. Corrigido o detalhe no simulador, a segunda rodada fez zero buscas e manteve a nota vazia. T01 | `912a8ea2` |
| A004 · A nota recebe “Tudo guardado” com produto sem identificação | Mover | **CONFIRMADA** | P2 mantida · Há aviso na linha, porém o selo global pode ocultar uma peça. | `lib/galpao-entradas.js:292–295` e `lib/checkout/painel/guardar.html:192–199,212,248`. Guardei uma unidade identificada e a nota fechou com duas sem SKU. Ignorar frete é intencional em `scripts/teste-galpao-guardar.js:135`, mas não há distinção para mercadoria. T01 | `912a8ea2` |
| A005 · Uma falha de leitura no clique ainda permite cadastrar a mesma master duas vezes (R05) | Mover | **CONFIRMADA** | P1 mantida · O mesmo recebimento pode criar uma segunda master. | Em duas abas simuladas, uma falha pontual em `outro` ocultou a tentativa A e `antes` aceitou B, apagando A. `lib/checkout/painel/cadastro-pendente-galpao.js:49–54,74–90` e `lib/checkout/rotas-galpao-local.js:965–985`, que distingue as caixas por pedido de cadastro. T01 | `912a8ea2` |
| A006 · Juntar masters de capacidades diferentes remove a tarefa de medir (R06) | Mover | **CONFIRMADA** | P2 mantida · Saldo certo com classificação e tarefa de medição perdidas. | `lib/galpao-estoque.js:644–680,860–882,1148–1164`. Juntei uma master sem medida de 6 a uma medida de 12. Saldo 18 e pendências de 1 para 0, pois capacidades diferentes removem a marca de master. R06 em `docs/NORTE-2026-12.md:85`. T01 | `912a8ea2` |
| A007 · Cadastro e contagem confirmam gravações que desaparecem na releitura | Mover | **CONFIRMADA** | P2 mantida · Depende de arquivo prévio com estrutura inválida. | `lib/galpao-enderecos.js:106–120,163–179` e `lib/galpao-estoque.js:249–270,382–390` aceitam vetor no lugar do mapa. Registrei endereço e 4 peças nesses arquivos temporários. Ambas as gravações responderam sucesso e a releitura deu endereço nulo e saldo 0. T01 | `912a8ea2` |
| A008 · A busca por EAN pode direcionar a baixa a outro produto | Mover | **CONFIRMADA** | P1 mantida · Pode baixar estoque do cadastro de outro produto. | `lib/checkout/estoque-entrada.js:60–83,261–280`. SKU numérico ausente, busca por EAN devolve Y com GTIN divergente. A reconferência por código de Y passou e o simulador recebeu saída de 3 de Y. A aprovação envia por SKU em `lib/checkout/rotas-galpao-aprovar.js:319–326`. T01 | `912a8ea2` |
| A009 · Um pedido atendido ilegível desaparece da proteção da aprovação | Mover | **CONFIRMADA** | P1 mantida · Um ajuste pode ignorar a venda em andamento. | Em `lib/checkout/rotas-galpao-local.js:164–179,283–307`, manifesto com um atendido sem detalhe e aguardando vazio íntegro resultou em zero pedidos sem marca parcial. `lib/checkout/rotas-galpao-aprovar.js:224–232,278–282` usa esses dados no bloqueio. T01 | `912a8ea2` |
| A010 · Uma peça colocada na caixa do pedido A libera o pedido B (R03) | Mover | **CONFIRMADA** | P1 mantida · A separação coletiva transfere a disponibilidade de uma peça já posta em caixa. | `docs/NORTE-WMS.md:518–523` permite peças iguais no grupo. Com uma peça na CAR de A, o próprio `/conferido` aceitou B sem caixa, pediu a transição simulada e depois recusou A com 409 mesmo com a CAR correta. `lib/galpao-separacao.js:1804–1825`, `lib/checkout/rotas-galpao-separacao.js:681–695` e `lib/checkout/rotas-conferido.js:105–117`. T01 | `912a8ea2` |
| A011 · A troca de caixa ainda permite contar e imprimir antes da reconferência (R03) | Mover | **CONFIRMADA** | P1 mantida · A conferência final pode chegar depois de imprimir. | `lib/checkout/painel/painel-carrinho-caixa.js:84–111` e `lib/checkout/painel/painel-galpao.html:1951–1962,2019–2057`. Com lista antiga sem peças postas o bipe conta. O servidor barra caixa faltante na conclusão, mas confere só os códigos, sem distinguir a mesma caixa reocupada (`lib/checkout/rotas-galpao-separacao.js:681–694`). T01 | `912a8ea2` |
| A012 · Uma dispensa antiga segue valendo se o conteúdo do pedido mudar | Mover | **CONFIRMADA** | P2 mantida · Exige liberação excepcional anterior à alteração da venda. | `lib/checkout/rotas-galpao-separacao.js:399–410,657–666` verifica o ID antes dos itens e `lib/checkout/rotas-comuns.js:2098–2115` preserva a dispensa. Liberei um ID e gravei composição pendente depois. O servidor continuou permitindo concluir. T01 | `912a8ea2` |
| A013 · Falha ao gravar uma liberação pode interromper a separação de toda a empresa | Mover | **CONFIRMADA** | P2 mantida · A interrupção depende de escrita parcial no disco. | `lib/checkout/rotas-galpao-separacao.js:384–393,662–666` reescreve a trava inteira. Simulei falta de espaço após três bytes. A liberação falhou com 500 e o pedido anteriormente liberado passou a receber 503. Recusar sem prova é correto. T01 | `912a8ea2` |
| A014 · A tela mostra o pedido B e a Zebra recebe a etiqueta de A | Mover | **CONFIRMADA** | P1 mantida · Pode colar a etiqueta de outra venda. | `lib/checkout/painel/painel-galpao.html:1756–1785,768–784`. Aguardando o texto da etiqueta de A, selecionei B e devolvi a etiqueta A por último. Imprimir B sem NF entregou o texto A à impressora simulada. T01 | `912a8ea2` |
| A015 · A pergunta depois da impressão pode finalizar o pedido seguinte | Mover | **CONFIRMADA** | P1 mantida · A leitura do pedido ativo no retorno ameaça a baixa correta. | `lib/checkout/painel/painel-galpao.html:2019–2057,2147–2164,2184–2199`. Durante a impressão de A troquei para B. O clique de confirmação enviou B ao simulador. A prova termina no envio, a trava da rota ainda pode recusar. T01 | `912a8ea2` |
| A016 · Ao sair de uma tela antiga, um operador libera a reserva que outro acabou de assumir | Mover | **CONFIRMADA** | P1 mantida · Pode deixar três operadores disputando o mesmo pacote. | `lib/checkout/painel/painel-galpao.html:851–853,1756–1777` e `lib/checkout/rotas-separacao.js:179–202`. A reservou, B assumiu, A teve renovação recusada mas liberou por ID. C entrou. Com a escrita recusada, D recebeu sucesso e a reserva persistida seguiu em C. T01 | `912a8ea2` |
| A017 · O painel pode anunciar finalização com uma resposta de erro | Mover | **CONFIRMADA** | P1 → P2 · Exige resposta fora do formato habitual ou ID inválido. A falha comum de disco já é barrada. | `lib/checkout/painel/painel-galpao.html:841–849,2184–2199` exibiu sucesso e limpou o pedido com objeto contendo apenas erro. `lib/checkout/rotas-conferido.js:94–103,149–153` produz esse formato no 400, mas envia `ok:false` no 503. T01 | `912a8ea2` |
| A018 · A contagem de finalizados do dia muda às 21h de Brasília | Mover | **CONFIRMADA** | P2 mantida · Indicador de turno muda sem alterar as conclusões. | `lib/checkout/rotas-comuns.js:1665–1667` compara prefixos UTC. Às 01h UTC do dia 15 só conta a conclusão das 21h30 de Brasília do dia 14. `lib/checkout/painel/painel-galpao.html:2256–2259` inclui também a das 14h no histórico do dia 14. T01 | `912a8ea2` |
| A019 · Uma página malformada apaga a etiqueta anexada na AMB ou GOOD | Mover | **CONFIRMADA** | P1 mantida · A remoção pode levar anexo manual junto. | `lib/checkout/base-funcoes.js:257–263` conserva HTTP bem-sucedido com JSON inválido. Em `lib/checkout/ciclo-empresa.js:514–528,1251–1257,1401–1408`, simulei 100 pedidos e HTTP 200 truncado na segunda página. O ciclo da GOOD declarou reconciliação correta e apagou o anexo do pedido 101. A AMB usa esse fluxo. A Girassol exige confirmação individual em `girassol-backup-offline/ciclo.js:11`. T01 | `912a8ea2` |
| A020 · Uma tela antiga consegue concluir um pedido que já saiu do cache | Mover | **CONFIRMADA** | P1 mantida · A tela antiga ainda pode pedir mudança no ERP. | Sem arquivo do pedido nem trava do galpão, a rota `lib/checkout/rotas-conferido.js:94–117,122–172` respondeu 200 e chamou a mudança de situação simulada. A AMB tem `galpao: false` em `lib/checkout/config-empresa.js:67–75`. Com CAR correta após remover o pedido da cópia local, houve 200 e registro sem itens. O aceite pelo ERP é incerto. T01 | `912a8ea2` |
| A021 · Uma repetição do PATCH sobrevive à reabertura | Mover | **CONFIRMADA** | P1 mantida · O segundo envio pode desfazer a reabertura. | `lib/checkout/ciclo-empresa.js:428–440` e `lib/checkout/base-funcoes.js:283–301,321–323`. Retirei a geração após o primeiro PATCH retornar 429. O simulador recebeu dois PATCH e a fila terminou vazia. A geração protege apenas o registro após o envio. T01 | `912a8ea2` |
| A022 · Duas sincronizações enviam a mesma mudança de situação | Mover | **CONFIRMADA** | P1 mantida · Pode repetir uma transição depois de o estado já ter avançado. | Duas chamadas simultâneas a `sincronizarConferidos` em `lib/checkout/ciclo-empresa.js:407–436` com uma geração pendente enviaram dois PATCH e contabilizaram dois sucessos. O ensaio não comprova duas baixas financeiras. T01 | `912a8ea2` |
| A023 · O resumo confirma sincronização mesmo quando o disco recusou o registro | Mover | **CONFIRMADA** | P1 mantida · Pendência persistida permite novo envio após sucesso externo. | Em `lib/checkout/ciclo-empresa.js:435–440,469–473` simulei escrita local recusada e retorno remoto positivo. Resumo com um sucesso e zero falhas, registro ainda pendente. O retorno de `lib/checkout/conferidos-atualizar.js:22–29` é ignorado nesse caminho. T01 | `912a8ea2` |
| A024 · Uma tentativa sem resposta conclusiva pode encerrar a fila como pedido excluído | Mover | **CONFIRMADA** | P2 mantida · Depende de 404 na mudança de situação e falha na releitura. | `lib/checkout/ciclo-empresa.js:442–463`. PATCH 404 e consulta do pedido 503 resultaram em `pedido-excluido-no-bling`, encerrando tentativas sem confirmar a ausência da venda. T01 | `912a8ea2` |
| A025 · O corte do histórico de uma empresa muda quantos dias de estoque a outra tem (R21) | Mover | **CONFIRMADA** | P2 mantida · A prioridade de reposição muda sem mudar o saldo. | Em `lib/checkout/rotas-galpao-relatorios.js:57–72` e `lib/checkout/painel/relatorio-parado-galpao.js:104–110,146–148`, com 24 da Girassol e 30 saídas, só alterar o corte longo da GOOD reduziu a cobertura de 24 para 6,4 dias. T01 | `912a8ea2` |
| A026 · A fronteira de sete dias muda conforme o arredondamento (R22) | Mover | **CONFIRMADA** | P2 mantida · Muda o alerta no limite exato. | `lib/checkout/painel/relatorio-parado-galpao.js:147–148,165,346`. Simulei 17 peças com 34 saídas e 9 com 18 em 14 datas. Ambos têm 7 dias, mas a comparação após divisões classificou apenas um como acabando. T01 | `912a8ea2` |
| A027 · A cobertura muda à meia-noite mesmo sem atualizar o relatório (R23) | Mover | **CONFIRMADA** | P2 mantida · A virada do dia altera o indicador sem dado novo. | `lib/checkout/painel/relatorios-galpao.html:994,1100` redesenha com o relógio corrente. Em `lib/checkout/painel/relatorio-parado-galpao.js:88–90,106–111` testei os mesmos dados de 30 datas, 7 peças e 30 saídas. No dia seguinte o alerta passou de um para zero. T01 | `912a8ea2` |
| A028 · Atualizar Estoque preserva histórico anterior à última separação (R23) | Mover | **CONFIRMADA** | P2 mantida · A situação mistura instantes mesmo dentro do dia. | `lib/checkout/painel/relatorios-galpao.html:552–572,969–995,1100` troca o índice sem invalidar os dois históricos. Separar 20 de 23 e atualizar só Estoque pode exibir 3 como paradas até a recarga em Parado. T01 | `912a8ea2` |
| A029 · A data de contagem do endereço vem de outra rua (R24) | Mover | **CONFIRMADA** | P2 mantida · A última conferência do produto pode parecer mais recente na rua selecionada. | `lib/checkout/painel/relatorio-parado-galpao.js:117–131,404–405` acumula defeitos e data antes do filtro espacial. Filtrei A com duas peças de 05/12. Saiu 13/12, a data da rua B. T01 | `912a8ea2` |
| A030 · A soma dos volumes do CSV por produto pode dar zero (R25) | Mover | **CONFIRMADA** | P2 mantida · A soma da planilha pode subestimar espaço. | `lib/checkout/painel/relatorio-estoque-galpao.js:239–242,255–267` arredonda em quatro casas. Exportei 0,000027 m³ de uma peça 3 × 3 × 3 cm. A coluna de volume saiu com zero. T01 | `912a8ea2` |
| A031 · Uma onda física mista aparece como duas listas (R26) | Mover | **PARCIAL** | P2 → P3 · Listas estão corretas. Falta uma identidade comum para contar a viagem física. | `lib/galpao-saidas.js:81–83,103` e `lib/galpao-caminho.js:51–54`. Com um ID forçado, 7 + 10 deram duas listas e uma viagem. IDs distintos deram duas viagens. `lib/galpao-separacao.js:912,934–942` cria ID por lista. Não demonstrei dupla contagem na criação normal. Ver `docs/NORTE-2026-12.md:105`. T01 | `912a8ea2` |
| A032 · Empresa omitida na resposta vira zero e um aviso de outra empresa acompanha o filtro (R27) | Mover | **CONFIRMADA** | P2 mantida · Pode apresentar zero ou aviso no filtro errado. | `lib/checkout/painel/relatorios-galpao.html:758–760,776,876,895,1065–1071`. O estoque pode oferecer GOOD sem que Saídas a tenha consultado. O bloqueio exige erro declarado e os avisos usam a resposta inteira. Caminho bloqueia a falta de viagens por empresa. T01 | `912a8ea2` |
| A033 · Sem identificação da empresa ausente, ainda é possível declarar estoque parado (R20 e R27) | Mover | **CONFIRMADA** | P1 → P2 · Exige omitir a identidade da empresa. Indisponibilidade identificada é tratada. | `lib/checkout/painel/relatorio-parado-galpao.js:104–110,142–148`. Para 3 peças GOOD e 10 saídas recentes, a ausência com erro explícito não gerou parado. Omitir a empresa na resposta longa gerou 38 dias sem saída. É necessário também conferir a cobertura das duas janelas. T01 | `912a8ea2` |
| A034 · Um histórico sem data de corte legível pode ser tratado como completo (R28) | Mover | **CONFIRMADA** | P2 mantida · A leitura pode parecer completa no limite de tamanho. | Em `lib/galpao-historico.js:81–93,119–128` cortei a leitura em 500 bytes dentro da linha de 10. A outra empresa com 7 tinha data anterior conhecida. `lib/checkout/rotas-galpao-relatorios.js:58–71` devolveu 7 de 17 e leitura completa nas duas rotas. T01 | `912a8ea2` |
| A035 · Separação sem endereço some antes da contagem de rejeições (R29) | Mover | **CONFIRMADA** | P2 mantida · Uma linha inválida some do controle de qualidade. | Registrei 10 peças sem `celulas` e 7 válidas da outra loja. `lib/galpao-historico.js:87–93` filtrou a primeira linha antes de `lib/galpao-saidas.js:61–83`. A rota de saídas declarou histórico completo, zero ignoradas e só uma linha válida. T01 | `912a8ea2` |
| A036 · O lote com mais de um pedido entrega a mesma folha de etiquetas a todos | Mover | **CONFIRMADA** | P1 mantida · Um lote misto pode entregar etiquetas de pedidos distintos ao mesmo operador. | Em `lib/checkout/mm-etiquetas.js:94–115` e `lib/checkout/etiqueta-madeira.js:54–79` usei lote P com dois pedidos e dois blocos ZPL. Nas pastas separadas ambos receberam os dois blocos e dois volumes. A prova usa um arquivo de lote simulado. T01 | `912a8ea2` |
| A037 · Buscar pelo número de NF pode escolher um pedido diferente de mesmo número | Mover | **CONFIRMADA** | P1 mantida · A colisão escolhe outro lote antes de comparar a origem fiscal. | `lib/checkout/etiqueta-madeira.js:62–65` e `lib/checkout/mm-etiquetas.js:233–245`. Com número de venda ausente no mapa, consultar pela NF 88 do lote P devolveu Q, que tinha pedido 88 e NF 51. T01 | `912a8ea2` |
| A038 · Duas sincronizações do Madeira perdem um lote confirmado | Mover | **CONFIRMADA** | P1 mantida · Uma importação confirmada perde atualizações concorrentes. | `lib/checkout/mm-etiquetas.js:94–127` lê o mapa antes da espera de enriquecimento. Adicionei C e D em paralelo. As duas chamadas confirmaram uma inclusão cada e só uma ficou no mapa. T01 | `912a8ea2` |
| A039 · O recebimento do mapa confirma até a gravação recusada | Mover | **CONFIRMADA** | P1 mantida · Uma única chamada também pode confirmar gravação inexistente. | `lib/checkout/mm-etiquetas.js:49–57,125–128,322–325` ignora a recusa de persistência. Com diretório ausente a função informou duas entradas. A consulta subsequente não encontrou o pedido. T01 | `912a8ea2` |
| A040 · Falha de uma conta do Madeira suspende outra se o lote tem o mesmo número | Mover | **CONFIRMADA** | P2 mantida · O risco entre contas exige colisão real de identificadores de lote. | `lib/checkout/etiqueta-madeira.js:46–50,69–83` compartilha a espera só pelo lote. Em dois adaptadores com lote Z, o segundo não foi chamado após a primeira falha. Falta validar se a plataforma reutiliza lote entre vendedores. T01 · Pergunta 1 | `912a8ea2` |
| A041 · Um arquivo parcial fica marcado como etiqueta disponível | Mover | **CONFIRMADA** | P1 mantida · Um cache inválido pode impedir recuperação da etiqueta. | `lib/checkout/etiquetas.js:56–80` aceitou um PDF de 17 bytes com o prefixo correto. `lib/checkout/etiqueta-madeira.js:26–28,57–60` também marcou o cache truncado como sucesso, um volume. `lib/checkout/ciclo-empresa.js:861–876` reaproveita o arquivo. T01 | `912a8ea2` |
| A042 · Dois PDFs no ZIP resultam em apenas um documento | Mover | **CONFIRMADA** | P2 mantida · O efeito depende da composição real do ZIP. | Em `lib/checkout/etiquetas.js:38–47,65–79` testei dois PDFs com larguras 100 e 200. Voltou apenas a página de largura 100. Falta saber se o segundo PDF representa um volume independente nas vendas reais. T01 · Pergunta 2 | `912a8ea2` |
| A043 · O canal inferido pode prevalecer sobre a identificação oficial recebida depois | Mover | **CONFIRMADA** | P2 mantida · A inferência pode persistir após o detalhe oficial. | Em `lib/checkout/inferir-canal.js:6–15` e `lib/checkout/vendas-dia.js:76,120–127` testei venda LOJA-42 sem loja na lista e com loja Magalu no detalhe. O objeto ficou com detalhe lido e canal Amazon. Escrita simulada. Não medi os efeitos financeiros posteriores. T01 | `912a8ea2` |
| A044 · Um carrinho ausente pode gerar dois pedidos completos no Bling | Mover | **CONFIRMADA** | P1 mantida · Duas criações completas podem afetar reserva e faturamento. | Em `lib/checkout/canario-empresa.js:112–135` e `lib/importar-pedido-ml.js:84–110,270–305`, 2 ordens ausentes de 10 e mapa de tarifas sem irmãs deram dois POSTs com dois itens cada, mesmo refletindo a primeira gravação. Com 2 de 2 a trava de gravidade impede o conserto. T02, T03 | `912a8ea2` |
| A045 · A reimportação pode baixar o produto errado | Mover | **CONFIRMADA** | P1 mantida · A referência de estoque diverge do SKU. | `lib/importar-pedido-ml.js:148–155,245–252`. Ao buscar X, a lista trouxe só Y. X conservou o próprio código mas recebeu no pedido o ID de Y. O ensaio prova o envio, não a baixa no ERP. T03 | `912a8ea2` |
| A046 · Uma falha na leitura de outra ordem permite criar metade do carrinho | Mover | **CONFIRMADA** | P1 mantida · A recuperação pode criar uma venda incompleta. | `lib/importar-pedido-ml.js:87–98,231–233,304–305`. Pacote de duas ordens, 503 ao reler a irmã na importação, POST com um item. Falha anterior na checagem do pacote pelo canário tem proteção distinta. T03 | `912a8ea2` |
| A047 · A recuperação escolhe o primeiro contato mesmo sem confirmar o documento | Mover | **CONFIRMADA** | P1 mantida · A venda recebe um contato sem identificação confirmada. | `lib/importar-pedido-ml.js:114–121,174–180,235–263`. Sem cobrança após 503, a pesquisa genérica com limite 1 retornou um contato, e o pedido usou esse ID sem validar o documento. T03 | `912a8ea2` |
| A048 · O importador pede o formato novo de envio e perde o endereço que chegou | Mover | **CONFIRMADA** | P1 mantida · O endereço enviado pode chegar incompleto à expedição. | `lib/importar-pedido-ml.js:125–140,280–286`. Com CEP presente apenas em `destination.shipping_address`, o CEP no POST ficou vazio. `lib/fiscal/nf-conserto-endereco.js:36–58` já trata esse formato. T03 | `912a8ea2` |
| A049 · A última conferência antes de criar pode recortar uma venda antiga ou aceitar uma página inválida | Mover | **CONFIRMADA** | P1 mantida · A reconferência pode admitir venda já importada. | `lib/checkout/noturna-empresa.js:312–321` e `lib/checkout/canario-empresa.js:46–54,67–76,112–124`. Uma venda de 20 dias faltou no Bling na primeira varredura de 30 dias e entrou antes do conserto. A releitura de 10 dias com um de folga a perdeu e acionou o importador. O mesmo ocorreu com HTTP 200 sem coleção. Uma exceção bloqueia. T02, T03 | `912a8ea2` |
| A050 · O canário aceita páginas incompletas como fim das vendas | Mover | **CONFIRMADA** | P2 mantida · Um alerta pode sumir com leitura parcial. | `lib/checkout/canario-empresa.js:246–264,284–296,335–362` e `lib/canario-conserto.js:103–108`. Shopee com próxima página e sem cursor, TikTok sem coleção e ML com página vazia antes do total até mil terminaram como verificadas. Uma pendência anterior foi dada por resolvida. T03 | `912a8ea2` |
| A051 · O F2 trata envio cancelado ou vazio como etiqueta confirmada | Mover | **CONFIRMADA** | P1 mantida · Um envio cancelado ou desconhecido libera o pedido. | `lib/fiscal/fluxos-pedidos.js:147–178,390–409`. Sem rastreio nem Flex, envio cancelado e HTTP 200 vazio deram um PATCH cada. A Girassol relê a situação no Bling, mas aceita a mesma classificação do ML em `girassol/fluxos.js:113–114,388–402`. T03 | `912a8ea2` |
| A052 · Sem resposta sobre o envio, o F1 pode retirar do galpão um pedido pronto | Mover | **CONFIRMADA** | P1 mantida · Um pedido pronto pode sair de Atendido. | `lib/fiscal/ml-api.js:53–85` e `lib/fiscal/fluxos-pedidos.js:200–204,250–267`. Indisponibilidade do ML e sequência 404 da ordem com 503 do pacote produziram PATCH para Aguardando. O segundo caminho relança o 404, que escapa à proteção de 5xx. T03 | `912a8ea2` |
| A053 · O resumo antigo do Bling pode substituir a confirmação de situação | Mover | **CONFIRMADA** | P1 mantida · Uma situação antiga autoriza mover. | `lib/fiscal/fluxos-pedidos.js:231–244,363–377,405–409`. F2 compartilhado fez PATCH após erro de detalhe com lista antiga e ML pronto. F1 também conserva a lista. O F2 da Girassol protege por releitura em `girassol/fluxos.js:388–398`. T03 | `912a8ea2` |
| A054 · Uma resposta perdida pode repetir o PATCH sobre um pedido já alterado | Mover | **CONFIRMADA** | P1 mantida · A segunda escrita ignora eventual mudança intermediária. | `lib/fiscal/bling-api.js:148–175,248–255`. Simulei perda da resposta inicial e observei PATCH seguido de PATCH, sem GET intermediário. Uma substituição do estado no ERP depende da aceitação remota. T03 | `912a8ea2` |
| A055 · O F2 dá o movimento por concluído antes de conferir se foi aplicado | Mover | **CONFIRMADA** | P1 mantida · Um falso sucesso deixa o pedido parado. | `lib/fiscal/fluxos-pedidos.js:361,405–409` e `lib/fiscal/bling-api.js:361–365`. Em duas rodadas sem aplicar a mudança no ERP simulado, o F2 só leu um detalhe e pediu um PATCH. A marca diária pulou a segunda. T03 | `912a8ea2` |
| A056 · Quarenta pedidos de outros canais podem ocupar todo o F1 repetidamente | Mover | **CONFIRMADA** | P1 mantida · Um pedido elegível pode ficar fora do lote repetidamente. | `lib/fiscal/fluxos-pedidos.js:185–198,225–230`. Com 40 mais novos de outras lojas e um ML antigo, o F1 fez zero leituras de detalhe em duas rodadas. O corte vem antes da seleção do canal. T03 | `912a8ea2` |
| A057 · O teto de páginas corta pedidos antes do rodízio | Mover | **CONFIRMADA** | P2 mantida · A perda de cobertura depende do volume e da configuração. | `lib/fiscal/bling-api.js:123–125,195–225,303–325`. A consulta parou nas páginas 5 e 8. Quinhentos pedidos de outra situação deixaram zero elegíveis, sem buscar a sexta. Somente a consulta de NF avisou do teto. T03 | `912a8ea2` |
| A058 · A geração de NF aceita pedido com itens desconhecidos | Mover | **CONFIRMADA** | P1 mantida · É possível pedir NF antes de definir o produto. | `lib/fiscal/fluxos-pedidos.js:125–143,363–366,398` e `lib/fiscal/lixas-a-combinar.js:24–29`. Detalhe sem itens, catálogo legível, ML pedindo nota e espera zero. No segundo ciclo, houve pedido de geração. T03 | `912a8ea2` |
| A059 · Reiniciar o processo apaga a espera de seis horas de uma geração ambígua | Mover | **CONFIRMADA** | P1 mantida · A proteção de seis horas não sobrevive ao reinício. | `lib/fiscal/fluxos-pedidos.js:106–113,134–143`. Após resposta ambígua e recriação da fábrica, dois pares de ciclos pediram a NF duas vezes com espera inicial zerada. No padrão a espera volta a 30 minutos. Emissão dupla não foi comprovada. T03 | `912a8ea2` |
| A060 · O cron transmite até o rascunho de teste que a tela bloqueia | Mover | **CONFIRMADA** | P1 mantida · Rascunho de teste pode receber solicitação fiscal automática. | `lib/checkout/rota-nf-conserto.js:154–163,215–220` recusou a emissão pelo modo de teste para venda enviada. Em `lib/fiscal/nf-fluxos.js:59–70,197–215,343–354`, após seis minutos, a série 1 sem pedido ficou retida. Com venda comum vinculada houve pedido de transmissão. A opção especial é da rota, o botão comum não a envia. T02, T03 | `912a8ea2` |
| A061 · O F3 pode apagar o aviso da recusada sem criar a tarefa para cancelar a nota original | Mover | **CONFIRMADA** | P1 mantida · A nota original pode ficar sem tarefa para cancelar ou devolver. | `lib/fiscal/nfe-ml-fluxo.js:196–205` retirou o alerta após o aceite da substituta sem anotar `no_ml_em`, que só o fluxo específico grava em `lib/checkout/rota-nf-conserto.js:287–291`. `lib/checkout/rota-nf-conserto-antigas.js:47–48` retornou zero pendências. T02, T03 | `912a8ea2` |
| A062 · A conferência antes de emitir deixa passar itens e total desconhecidos | Mover | **CONFIRMADA** | P1 mantida · O pedido de emissão admite composição sem conferência. | `lib/fiscal/nf-conserto-endereco.js:258–268,283–286` e `lib/checkout/rota-nf-conserto.js:241–251`. Substituta com endereço correto, loja e natureza iguais, sem itens nem total, produziu comparação nula. O filtro só bloqueia falso e houve pedido de emissão. T03 | `912a8ea2` |
| A063 · O número informado para o conserto pode substituir o pedido existente da nota | Mover | **CONFIRMADA** | P1 → P2 · Depende de informar a referência opcional, ausente no clique usual. | `lib/checkout/rota-nf-conserto.js:105–115,152–163`. Para uma nota da venda 71 informei 72 e a nova saiu com 72 em `loja.numero`. O botão em `lib/checkout/painel/painel-galpao.html:1037–1040` envia apenas a NF e a confirmação. T03 | `912a8ea2` |
| A064 · A correção de estado grava a inscrição estadual da UF anterior | Mover | **CONFIRMADA** | P1 mantida · Uma correção propaga a UF errada para a inscrição e o cadastro. | `lib/fiscal/nf-fluxos.js:242–248,263–288,298–315`. Corrigi de SP para RJ pelo CEP. A consulta de IE usou SP e seu resultado foi ao cadastro e à nota já com endereço RJ. T03 | `912a8ea2` |
| A065 · Corrigir um endereço também substitui intermediador e esvazia parcelas | Mover | **CONFIRMADA** | P1 mantida · Altera o conteúdo fiscal solicitado durante outra correção. | `lib/fiscal/nf-bling-api.js:195–203,225–244`. Na correção de endereço e IE, capturei PUT com intermediador padrão e zero parcelas em vez do intermediador de origem e uma parcela. Persistência no ERP não foi medida. T03 | `912a8ea2` |
| A066 · Inscrição desabilitada é promovida a contribuinte ativo | Mover | **CONFIRMADA** | P1 mantida · Registro desabilitado vira contribuinte ativo. | `lib/fiscal/nf-bling-api.js:353–373,404–412`. Única inscrição na UF, com `enabled=false`, retornou contribuinte 1 e dispensou a segunda fonte. A atualização de cadastro depende de a IE diferir da atual. T03 | `912a8ea2` |
| A067 · Pane na consulta de inscrição vira ausência em cache por um dia | Mover | **CONFIRMADA** | P2 mantida · O cache negativo inclui falha da fonte. | `lib/fiscal/nf-bling-api.js:52–55,312–320,346–353,387–414`. Com a segunda fonte desligada, 503 e duas buscas deram uma única consulta. A regra de poupar crédito existe, mas a falha fica indistinguível da ausência por 24 horas. T03 | `912a8ea2` |
| A068 · A proteção de venda Full já confirmada se perde no reinício | Mover | **CONFIRMADA** | P1 mantida · A retenção já comprovada pode desaparecer. | `lib/fiscal/nf-fluxos.js:47–94,229–240`. Confirmei Full e depois simulei 503. A fábrica ativa reteve. Ao recriá-la ocorreu o envio. A regra documenta seguir na dúvida e guardar a prova neste processo. O risco adicional é perder a prova no reinício. T02, T03 | `912a8ea2` |
| A069 · Resposta vazia do ML libera nota com prazo de fabricação confirmado | Mover | **CONFIRMADA** | P1 mantida · A liberação indevida pode antecipar o faturamento. | `lib/fiscal/classificar-full-ml.js:45–51` e `lib/fiscal/nf-fluxos.js:77–94`. Na mesma fábrica, após expirar a pausa simulada, HTTP 200 vazio gerou objeto sem informação e permitiu emissão antes retida por `manufacturing`. Em falha que retorna nulo a retenção permanece. T02, T03 | `912a8ea2` |
| A070 · Reenvio manual da SEFAZ aceita nota em consulta e situação desconhecida | Mover | **CONFIRMADA** | P1 mantida · A transmissão manual alcança situações incompatíveis. | `lib/fiscal/nf-fluxos.js:392–425`. Situação 10, nula e 5 em texto produziram três solicitações. Os testes estritos bloqueiam 5 numérico, 2 e 9. A situação 10 aguarda na outra rota em `lib/checkout/rota-nf-conserto.js:298`. T03 | `912a8ea2` |
| A071 · A tentativa manual e o cron podem transmitir a mesma nota em sequência | Mover | **CONFIRMADA** | P1 mantida · O intervalo de retentativa pode ser ignorado. | `lib/fiscal/criar-modulo.js:284–290` e `lib/fiscal/nf-fluxos.js:156–176,343–354,421–424`. ID textual manual e mesmo ID numérico no cron, em seguida, geraram dois pedidos de transmissão e duas chaves. Não prova duas autorizações. T02, T03 | `912a8ea2` |
| A072 · O F3 tenta entregar XML de nota cancelada | Mover | **CONFIRMADA** | P1 mantida · Há tentativa com documento sem validade fiscal. | `lib/fiscal/nfe-ml-fluxo.js:169–197,353–379`. Lista de autorizadas seguida de detalhe cancelado com XML disponível e `invoice_pending` gerou um envio automático ao ML e um nativo manual em simulação. O bloqueio de cancelada existe na fila de espera, linhas 283–290. T02, T03 | `912a8ea2` |
| A073 · O F3 lê as mesmas sessenta notas e deixa a próxima sem envio | Mover | **CONFIRMADA** | P1 mantida · Repetição pode reter uma nota até sair da janela. | `lib/fiscal/nfe-ml-fluxo.js:146–152,164–193`. Com 61 notas, apenas a mais antiga do ML, duas execuções leram 120 detalhes e não chegaram à mais antiga. O corte antecede a identificação da loja. T03 | `912a8ea2` |
| A074 · Falha de leitura apaga as filas de vendas e notas adiadas | Mover | **CONFIRMADA** | P1 mantida · Falha transitória pode apagar a fila anterior. | `lib/fiscal/f2-adiados.js:21–32` e `lib/fiscal/f3-aguardando-ml.js:24–37`. Injetado EIO na leitura ao registrar o segundo item, as duas funções confirmaram a gravação e só o segundo continuou salvo. A escrita atômica não recupera a leitura perdida. T03 | `912a8ea2` |
| A075 · Detalhe incompleto retira da espera uma venda que saiu da janela | Mover | **CONFIRMADA** | P1 mantida · Pedido fora da janela perde acompanhamento. | `lib/fiscal/fluxos-pedidos.js:337–348` e `lib/fiscal/nfe-ml-fluxo.js:273–290`. Com listas correntes vazias e itens nas filas, situação sem ID em F2 e detalhe nulo em F3 removeram ambos. `lib/fiscal/bling-api.js:328–336` gera nulo se faltar a coleção. T03 | `912a8ea2` |
| A076 · Uma conexão pendurada pode interromper os envios do F3 até o próximo deploy | Mover | **CONFIRMADA** | P1 mantida · O processo inteiro de remessa ao ML pode ficar parado. | `lib/fiscal/nfe-ml-fluxo.js:169–175,335–345`. Mantive a primeira leitura de detalhe pendente. A segunda rodada foi pulada até liberar a primeira. Não há prazo próprio no GET correspondente em `lib/fiscal/bling-api.js:148–164,328–336`. A duração depende da conexão. T03 | `912a8ea2` |
| A077 · O prazo da correção de NF termina antes do corpo de erro | Mover | **CONFIRMADA** | P2 mantida · A interrupção exige corpo de erro que não termina. | `lib/fiscal/nf-bling-api.js:95–119`. Com 500 e corpo retido 120 ms, o sinal não foi cancelado mesmo com prazo de 30 ms e o contador ficou zero. O relógio é encerrado antes de ler o corpo de erro. O corpo 2xx é lido dentro do prazo. T03 | `912a8ea2` |
| A078 · A vigia pode baixar um alerta de consulta sem resposta válida | Mover | **CONFIRMADA** | P2 mantida · A consulta inconclusiva pode encerrar a pendência. | `lib/fiscal/nf-bling-api.js:184–192` e `lib/fiscal/situacao-vigia.js:103–111,125–132`. Registrei dois retornos sem resposta, um com nota datada e outro sem data. Ao reconciliar lista vazia, a consulta individual recebeu 200 sem coleção e a outra foi dispensada. A vigia retirou ambos. T03 | `912a8ea2` |
| A079 · O arquivo das notas travadas ainda pode perder alertas e informar resolução falsa | Mover | **CONFIRMADA** | P2 mantida · A confirmação manual pode divergir do disco. | `lib/nf-travadas.js:43–66,93–98` e `lib/checkout/rotas-comuns.js:455–456`. Simulei disco cheio ao resolver. O retorno foi verdadeiro e a releitura manteve a recusa. A gravação direta também admite interrupção, diferente de `resolverPorPedido` nas linhas 79–90. T03 | `912a8ea2` |
| A080 · A empresa montada pelo contrato não recebe fila de recusas isolada nem a vigia | Mover | **CONFIRMADA** | P2 mantida · Afeta a expansão pelo contrato, sem comprovar mistura nas três lojas. | `lib/fiscal/montar-empresa.js:124–151` omite o diretório e os métodos da vigia. Capturei as opções de duas lojas fictícias sem exceções. Ambas convergem para a mesma pasta em `lib/fiscal/nfe-ml-fluxo.js:78` e ficam sem vigia em `lib/fiscal/criar-modulo.js:28–39`. A GOOD já informa ambos em `good/index.js:31,47–48`. T02, T03 | `912a8ea2` |
| A081 · Uma linha nula no Bling basta para oferecer uma NF Full como ausente | Mover | **CONFIRMADA** | P1 mantida · Uma ausência sem prova pode liberar XML para reimportação. | `ml-full.js:361–384,398–406,677–690`. A lista padrão com `[null]`, seguida de canceladas vazia, deu `verificada=true` e `esta_no_bling=false` em duas consultas. O teste parou na verificação. T03 | `912a8ea2` |
| A082 · O ML Full pode fechar o período mesmo com XML inválido ou cancelada ainda no ZIP | Mover | **CONFIRMADA** | P1 mantida · Uma cancelada permanece disponível mesmo após o fechamento. | `ml-full.js:555–577,744–763,1126,1214–1229`. Forcei erro ao mover o XML de saída já salvo. O lote encerrou com uma anomalia, zero não conferidas, e o arquivo continuou na lista de importação. A decisão de fechamento ignora anomalias. T03 | `912a8ea2` |
| A083 · A marca de cancelada ainda válida no Bling pode se perder na gravação | Mover | **CONFIRMADA** | P1 mantida · O aviso de divergência fiscal pode sumir do acompanhamento. | `ml-full.js:723–728,1322–1333,1375–1391`. Com cancelada no ML e autorizada no Bling, simulei disco cheio só ao persistir o alerta. A rodada exibiu o aviso e fechou. A pendência saiu de `canceladas-ausentes` e faltou o marcador em `canceladas-vivas`. T03 | `912a8ea2` |
| A084 · O teto das notas salvas pode impedir para sempre a revisão das canceladas antigas | Mover | **CONFIRMADA** | P2 mantida · A espera pode se prolongar enquanto houver acúmulo. | `ml-full.js:1230–1233,1338–1355,1364–1392`. Usei 30 XMLs ausentes e uma cancelada pendente. Três reconciliações esgotaram 60 consultas cada uma sem consultar a cancelada. A rotina prioriza as notas normais. T03 | `912a8ea2` |
| A085 · A varredura Full e o importador de pedidos usam cota fora do porteiro | Mover | **CONFIRMADA** | P2 mantida · Há disputa potencial por cota. A incidência real depende da carga. | `ml-full.js:343–358` e `lib/importar-pedido-ml.js:67–73,184–209`. Tanto o importador quanto o Full fizeram requisições simuladas com zero consultas ao controle de ritmo. O 429 do Full também não o notificou. Há pausa local no Full e retomada no boot em `index.js:591–597`. T03 | `912a8ea2` |
| A086 · O ML Full ainda exige código para uma nova empresa | Mover | **CONFIRMADA** | P2 mantida · Incluir uma loja nova exige alterar dois mapas de acesso. | `ml-full.js:48–55,89–96,1398–1402`. Incluí uma quarta empresa fictícia na seleção de ativas. A vigia respondeu `empresa_desconhecida`. A montagem fiscal pelo contrato em `lib/fiscal/montar-empresa.js:55–68` não alimenta esses mapas. T03 | `912a8ea2` |
| A087 · A Magalu pode marcar como boa uma rodada com ZIP quebrado | Mover | **CONFIRMADA** | P1 mantida · Falha no pacote fiscal renova a indicação de sucesso. | `magalu-oauth/index.js:2200–2213,2225–2229,2294–2303,2401–2407` e `lib/magalu-nf-saude.js:19–23`. ZIP truncado iniciado por PK ficou salvo com contagem nula, `ok=true` e horário de verificação renovado. Uma entrada ilegível também é ignorada individualmente. T02, T03 | `912a8ea2` |
| A088 · O recibo de importação da Magalu pode confirmar um lote diferente do enviado | Mover | **CONFIRMADA** | P1 mantida · Uma nota não enviada pode deixar de ser oferecida. | `magalu-oauth/index.js:442–465,2338–2345,2395–2405` e `toolbox-extensao/ct-nf.js:381–388`. Dois disparos manuais concluídos em sequência da mesma empresa no mesmo minuto gravaram A e depois A+B no mesmo nome. Ao confirmar o primeiro lote, a rota registrou duas chaves. Sobraram zero novas. T02, T03 | `912a8ea2` |
| A089 · Falha ao salvar as importações da Magalu ainda devolve sucesso | Mover | **CONFIRMADA** | P2 mantida · A divergência pode provocar novo envio pelo operador. | `magalu-oauth/index.js:451–465,2313–2335`. Com duas chaves salvas, simulei disco cheio ao adicionar a terceira. A confirmação devolveu sucesso com três, e a leitura do arquivo mostrou duas. T02, T03 | `912a8ea2` |
| A090 · Um download lento de uma empresa pode parar a rotina Magalu de todas | Mover | **CONFIRMADA** | P2 mantida · Atraso de uma empresa pode atingir a outra. | `magalu-oauth/index.js:2258–2264,2294–2299,2398–2403,2483–2492` e `lib/magalu-nf-saude.js:35–39`. Enquanto o corpo do primeiro download ficou suspenso, houve só um pedido de link, outro disparo foi recusado e a recuperação informou rodada em andamento. Não há prazo explícito nesse download. T03 | `912a8ea2` |
| A091 · O limite diário de tentativas do F1 muda às 21h de São Paulo | Mover | **CONFIRMADA** | P2 mantida · O limite diário se renova três horas antes da virada local. | `lib/fiscal/fluxos-pedidos.js:60–73,298–302` e `lib/fiscal/bling-api.js:360–370`. Com máximo de uma tentativa, duas rodadas às 20h59 de São Paulo somaram um PATCH. Às 21h01 houve outro. À 0h01, mesmo após a limpeza, o total permaneceu em dois. Ambas as chaves usam UTC. T03 | `912a8ea2` |
| A092 · Voltar ao mesmo período tira as despesas do ML e da Shopee do lucro | Mover | **CONFIRMADA** | P1 mantida · O mesmo período exibe dois lucros sem mudança de vendas. | `lib/checkout/painel/dashboard.html:1468,1597,1719,1728,2431–2436`. A → B → A deu despesas ML/Shopee de 15/10, 1/1 e 0/0. O cache redesenha os blocos sem mudar as chaves do total. Com margem R$ 100, o lucro volta de R$ 75 para R$ 100. T04 | `912a8ea2` |
| A093 · Indisponibilidade financeira aparece como despesa zero no total | Mover | **CONFIRMADA** | P1 mantida · Uma fonte indisponível infla o lucro mesmo sem troca de datas. | `lib/checkout/painel/dashboard.html:1477,1605,1719,1728,2429–2442`. Simulei 503 no ML e na Shopee separadamente. Cada erro zerou só aquela despesa, como uma resposta válida sem movimento. O aviso fica no bloco do canal. T04 | `912a8ea2` |
| A094 · Frete da Magalu entra no pedido e some do total | Mover | **CONFIRMADA** | P1 mantida · O total omite uma despesa já usada no pedido. | `lib/checkout/painel/dashboard.html:2257–2264,3138,3184–3185`. Magalu com frete provisório de R$ 8, sem frete no Bling e sem liquidação, deu margem de R$ 40 no topo e R$ 32 no pedido. T04 | `912a8ea2` |
| A095 · O frete já pago no repasse da Shopee pode sair duas vezes | Mover | **CONFIRMADA** | P1 mantida · O lucro cai duas vezes pelo mesmo frete quando ambas as fontes o incluem. | `lib/checkout/painel/dashboard.html:2243–2259,3140,3184–3185`. Repasse Shopee fechado em R$ 80, custo R$ 40 e imposto R$ 10. Ao repetir no Bling o frete de R$ 8 já descontado, topo e pedido passaram de R$ 30 para R$ 22. O aviso do #1316 não altera a conta. T04 | `912a8ea2` |
| A096 · Repasse conhecido sem comissão destacada fica fora do topo | Mover | **CONFIRMADA** | P2 mantida · A margem some do agregado numa combinação específica de tarifa e configuração. | `lib/checkout/painel/dashboard.html:2235–2244,3156–3162,3185`. Repasse R$ 80, sem comissão destacada e só outro canal com taxa configurada. O total somou zero e o pedido mostrou R$ 30. T04 | `912a8ea2` |
| A097 · TikTok mostra duas margens para a mesma venda | Mover | **CONFIRMADA** | P1 mantida · O histórico marca o financeiro como completo apesar de trocar uma tarifa real. | `lib/checkout/historico.js:875–882,939–960,1005–1028`. Em uma venda TikTok de R$ 100 com comissão real R$ 12, o agregado assumiu R$ 18 e deu margem R$ 32. Pedido, UF e SKU deram R$ 38. T04 | `912a8ea2` |
| A098 · Atualização da tarifa do TikTok pode criar margem sem imposto | Mover | **CONFIRMADA** | P2 mantida · O reparo de tarifa pode preencher margem sem informação fiscal. | `lib/tiktok-completar.js:98–108`. Capturei uma tentativa de gravar R$ 43 para venda de R$ 100 com custo 40, comissão 15, frete 2 e imposto nulo. A incidência em dados antigos é desconhecida. T04 | `912a8ea2` |
| A099 · TikTok conta pedido corrigido mesmo se nenhuma linha foi gravada | Mover | **CONFIRMADA** | P2 mantida · A contagem de correções engana, embora a madrugada sinalize a falha. | `lib/tiktok-completar.js:105–127` e `lib/checkout/noturna-empresa.js:299–303`. O único PATCH falhou. O retorno trouxe sucesso, uma falha, zero linhas atualizadas, um pedido corrigido e R$ 3 reconhecidos. T04 | `912a8ea2` |
| A100 · Itens do TikTok podem ser pulados ou repetidos na virada de página | Mover | **CONFIRMADA** | P2 mantida · No empate entre páginas, um ajuste pode substituir o de outra linha. | `lib/tiktok-completar.js:39–54,106–108`. A consulta pagina por posição e ordena só pelo número da loja. Simulei A no fim da primeira página e A novamente no início da segunda após trocar a ordem dos itens empatados. Os dois PATCHs apontaram ao mesmo ID. T04 | `912a8ea2` |
| A101 · O coletor de devoluções pede um formato e o serviço envia outro | Mover / Shopee | **CONFIRMADA** | P1 mantida · A lista de devoluções não avança com o contrato padrão da Shopee. | Mover `lib/shopee-devolucoes.js:33–40` e Shopee `server.js:442–453,1396–1404`. Sem `cru=1`, chega `devolucoes` e o leitor exige `resposta.response`. Em 45 dias, uma devolução simulada por resposta, três janelas, zero vistas e erro. A madrugada acusa em `lib/checkout/noturna-empresa.js:272`. T05 | `912a8ea2` / `50b4fd21` |
| A102 · A Shopee pode gravar o consumo de anúncios de uma loja no histórico de outra | Mover | **CONFIRMADA** | P1 → P2 · A troca é manual, condicionada a escolher outra loja, e atinge métricas de Ads. | `lib/checkout/shopee-empresa.js:102–107,677–681` e `lib/shopee-ads.js:23–27,40,64–75`. Selecionar GOOD no coletor da AMB trocou R$ 20 por R$ 90 na mesma data e no mesmo arquivo simulado. A permissão para consultar outra loja não separa a gravação. T05 | `912a8ea2` |
| A103 · Débito noturno da Shopee muda de mês e de ano no painel | Mover | **CONFIRMADA** | P1 mantida · O débito desloca lucro entre meses e anos. | `lib/checkout/shopee-empresa.js:147–150,265–277`. Débito de R$ 10 às 22h de 31/12 em São Paulo. O recorte em UTC retornou zero em 31/12 e R$ 10 em 01/01. T05 | `912a8ea2` |
| A104 · A coleta deixa 59 segundos sem consulta entre janelas | Mover / Shopee | **CONFIRMADA** | P2 mantida · A rodada pode omitir transações na fronteira das consultas. | Mover `lib/shopee-devolucoes.js:33–35,81–85` e Shopee `server.js:374–382`. Entre as janelas de carteira medi 60 s de diferença nos limites inclusivos. Nenhuma consulta cobriu o segundo 30 dos 59 omitidos. Outra rodada pode recuperar o dado. T05 | `912a8ea2` / `50b4fd21` |
| A105 · O limite de páginas da Shopee vira confirmação de cobertura | Mover | **CONFIRMADA** | P2 mantida · A conciliação recebe sinal de cobertura mesmo quando há outra página. | `lib/shopee-devolucoes.js:36,64,84–111`. Duas janelas com 4.001 transações cada deram 8.000 vistas em 80 chamadas, sem erro e com `ok_em`. No formato bruto simulado, 20 páginas de 50 devoluções com `more=true` também pararam sem aviso. T05 | `912a8ea2` |
| A106 · Uma devolução cancelada absorve parte do custo de outra | Mover | **CONFIRMADA** | P2 mantida · O rateio distorce o custo por devolução e por SKU. | `lib/checkout/shopee-empresa.js:191–218,230–238`. Uma aceita e uma cancelada no mesmo pedido dividiram o débito de R$ 10 antes da exclusão. A aceita recebeu R$ 5. Com três aceitas a soma ficou em R$ 9,99. T05 | `912a8ea2` |
| A107 · Resposta incompleta apaga gasto de Shopee Ads já conhecido | Mover | **CONFIRMADA** | P2 mantida · A coleta substitui consumo conhecido por zero e melhora artificialmente o ACOS. | `lib/shopee-ads.js:22,64–76,95–100`. Após R$ 30 gravados, uma resposta com gasto nulo e vendas atribuídas de R$ 120 terminou com sucesso e mostrou gasto e ACOS iguais a zero. T05 | `912a8ea2` |
| A108 · Ads pagos no repasse ficam limitados a uma semana | Mover | **CONFIRMADA** | P2 → P3 · O campo da API perde cobertura. A tela usa outra métrica e não encontrei uso dele no cálculo do lucro. | `lib/checkout/vendas-dia.js:560–564` e `lib/checkout/shopee-empresa.js:286–301,332–334`. Após podar o cache de sete datas, R$ 20 de oito dias antes desapareceram do mês. O resumo devolveu zero sem informar o corte. T05 | `912a8ea2` |
| A109 · R13 ainda deixa retorno em trânsito com estado antigo | Mover | **CONFIRMADA** | P2 mantida · A etapa física fica defasada mesmo após o ajuste financeiro R13. | `lib/ml-devolucoes.js:198–199,228–245`. Reclamação fechada e reembolsada. Alterar apenas o retorno de `shipped` para `delivered` não disparou segunda leitura do detalhe. O registro continuou em trânsito. T05 | `912a8ea2` |
| A110 · R14 atribui preço de outra variação à devolução | Mover | **CONFIRMADA** | P2 mantida · O produto e o valor devolvidos podem ser atribuídos à variação errada. | `lib/ml-devolucoes.js:69–78,95–103`. Sem ID do anúncio, a variação 9 herdou SKU A e R$ 100 do único item do pedido, que era da variação 1. T05 | `912a8ea2` |
| A111 · R15 transforma quantidade desconhecida em zero no ranking | Mover | **CONFIRMADA** | P2 mantida · O aviso geral de valor ausente não distingue o desconhecido no ranking. | `lib/ml-devolucoes.js:422–428` e `lib/checkout/painel-devolucoes-ml.js:85–103`. SKU com valor e quantidade nulos retornou zero em ambos no agrupamento, apesar de `sem_valor=1` no total. T05 | `912a8ea2` |
| A112 · R15 associa a soma de itens diferentes ao primeiro SKU em “maiores” | Mover | **CONFIRMADA** | P2 → P3 · O erro está na lista auxiliar da API. A tabela visível usa outro agrupamento. | `lib/ml-devolucoes.js:431,448–451`. Uma unidade de A e duas de B geraram A com três em `maiores`. O painel usa `por_sku` em `lib/checkout/painel-devolucoes-ml.js:137`. T05 | `912a8ea2` |
| A113 · R15 impede recarregar o período depois de uma coleta | Mover | **CONFIRMADA** | P2 mantida · A aba aberta pode esconder uma correção mesmo após clique explícito. | `lib/checkout/painel-devolucoes-ml.js:145,181`. O teste `scripts/teste-devolucoes-ml-painel.js:88–92` passou exigindo reaproveitar a resposta. A meta R15 em `docs/NORTE-2026-12.md:94` pede consulta atual ao repetir o filtro. T06 | `912a8ea2` |
| A114 · Resposta vazia do ML pode apagar a retenção e interromper a revisão | Mover | **CONFIRMADA** | P1 mantida · Uma resposta incompleta altera o total financeiro e impede a revisão seguinte. | `lib/ml-devolucoes.js:182–185,263–271,324–326`. Busca vazia em formato `{}` deu sucesso. Detalhe `{}` apagou a retenção de uma devolução de R$ 100. O cancelamento seguinte não foi consultado e o valor permaneceu. T05 | `912a8ea2` |
| A115 · O último segundo da data final aparece só em parte | Mover | **CONFIRMADA** | P2 mantida · Apenas a fração final de segundo da última data fica fora. | `lib/ml-devolucoes.js:387,395`. Retorno às 23h59min59,500s em São Paulo deu quantidade zero no próprio dia. T05 | `912a8ea2` |
| A116 · A coleta manual pode sobrescrever o trabalho da madrugada | Mover | **CONFIRMADA** | P2 mantida · Duas coletas concorrentes podem perder um retorno já gravado. | `lib/ml-devolucoes.js:127,357`, `lib/checkout/rotas-painel-ml.js:55–60` e `lib/checkout/noturna-empresa.js:663`. Pausei uma execução antiga, concluí outra com dois registros e soltei a primeira. Restou um no arquivo simulado. T05 | `912a8ea2` |
| A117 · O Plano de Compra pode enviar o produto errado ao Bling | Mover | **CONFIRMADA** | P1 mantida · A compra confirmada pelo administrador pode levar o ID de outro produto. | `lib/checkout/plano-compra-saldos.js:50–73` e `lib/checkout/compras-lancar.js:168–175,236`. A pesquisa de A retornou B. A recebeu saldo 42 de B e o POST simulado das quatro unidades usou o ID de B nas três empresas. O desvio da busca foi simulado. T07, T08 | `912a8ea2` |
| A118 · Reinício esquece que o pedido de compra já foi criado | Mover | **CONFIRMADA** | P1 → P2 · Depende de reenvio após reinício. A tela guarda a pendência e exige ação antes de tentar de novo. | `lib/checkout/compras-lancar.js:189–225` e `lib/checkout/painel-plano-compra.js:486–519`. Mesma chave ou mesmo conteúdo com outra chave foram barrados na instância original. Recriar a fábrica antes de cada repetição permitiu novo POST em ambos os casos. T07, T08 | `912a8ea2` |
| A119 · Trinta dias de vendas viram 31 no Plano de Compra | Mover | **CONFIRMADA** | P1 mantida · A janela aumenta a sugestão de compra e cria tendência fictícia. | `lib/checkout/plano-compra-periodo.js:78–91`. Uma venda diária, 30 dias automáticos em UTC, 31 datas divididas por 30. Com todas as curvas, 284 no ritmo do período ou 277 no ritmo de estoque da tela, contra 274 nas datas explícitas. Em 60 dias, tendência de +3%. `scripts/teste-plano-compra-periodo.js:29–38` fixa a janela antiga. T08, T09 | `912a8ea2` |
| A120 · Risco de ruptura e margem unitária aparecem zerados sem margem conhecida | Mover | **CONFIRMADA** | P1 mantida · Risco financeiro zero pode fazer o comprador deixar de repor um produto sem saldo. | `lib/checkout/fabrica-rotas-painel.js:634,725–739` e `lib/checkout/painel-plano-compra.js:327–330`. Com todas as margens nulas e saldo conhecido zero, a rota sugeriu 284 peças no ritmo do período ou 277 no ritmo de estoque. Nos dois, margem unitária e risco zero. T08 | `912a8ea2` |
| A121 · O único produto vendido some das curvas A e A+B | Mover | **CONFIRMADA** | P2 mantida · Os filtros iniciais podem ocultar o único produto a repor. | `lib/checkout/fabrica-rotas-painel.js:354,643–653`. O único SKU fez 100% do faturamento acumulado e caiu em C. A e A+B, filtros iniciais das três lojas, voltaram vazios. A ajuda fala em lucro em `lib/checkout/painel-plano-compra.js:231`. T08 · Pergunta 3 | `912a8ea2` |
| A122 · Pedido em trânsito sem situação ou quantidade desaparece da soma | Mover | **CONFIRMADA** | P2 mantida · Uma compra em aberto omitida pode induzir reposição em excesso. | `lib/checkout/compras-a-caminho.js:41–65,118–126`. A lista indicou pedido aberto. Detalhe com 12 peças sem situação ou aberto com quantidade ilegível deu sucesso e leitura completa, sem o SKU. T08 | `912a8ea2` |
| A123 · Pedido repetido entre páginas dobra o que está a caminho | Mover | **CONFIRMADA** | P2 mantida · A duplicação reduz indevidamente a sugestão de compra. | `lib/checkout/compras-a-caminho.js:107–126`. Mesmo ID com 12 peças no fim da página 1 e início da 2. O leitor somou 24 a caminho. T08 | `912a8ea2` |
| A124 · Dois SKUs que representam o mesmo produto podem consumir o mesmo saldo | Mover | **CONFIRMADA** | P2 mantida · O excesso de saldo depende de dois códigos apontarem ao mesmo produto. | `lib/checkout/plano-compra-saldos.js:82–104` e `lib/checkout/fabrica-rotas-painel.js:730–735`. Dois SKUs de um ID, necessidade 10 por linha e oito em estoque. A rota descontou oito em cada linha e sugeriu quatro no total. Com um só desconto sobre duas necessidades arredondadas seriam 12. Reunir as vendas antes do arredondamento deu 11 na rota. T08 · Pergunta 4 | `912a8ea2` |
| A125 · Página lenta do histórico pode manter o Plano de Compra travado | Mover | **CONFIRMADA** | P2 mantida · O cálculo pode ficar aguardando a leitura do corpo da resposta. | `lib/checkout/fabrica-rotas-painel.js:615–621,679–686`. Simulei corpo que nunca termina, na consulta principal e depois na última venda. As duas rotas ficaram pendentes na observação de 60 ms. O código não define prazo próprio para essas leituras. T08 | `912a8ea2` |
| A126 · O cartão mensal extrapola faturamento de histórico cortado | Mover | **CONFIRMADA** | P2 mantida · O cartão projeta uma base parcial apesar do aviso da API. | `lib/checkout/historico.js:836–837,1074` e `lib/checkout/painel/dashboard.html:920–929`. Em 60.001 linhas com metade da receita na última, a rota cortou em 60 mil. Mesmo com `truncado=true`, o cartão projetou R$ 18,6 milhões no dia 10 de dezembro, metade do ritmo integral. T04 | `912a8ea2` |
| A127 · A compra pode ser criada por valor diferente do conferido | Mover | **CONFIRMADA** | P1 mantida · O total enviado ao Bling pode superar o aprovado na prévia. | `lib/checkout/fabrica-rotas-painel.js:545–554` e `lib/checkout/compras-lancar.js:157–175,215`. Quatro unidades a R$ 10 na conferência, custo atualizado para R$ 20 antes da confirmação. Os mesmos itens geraram POST de R$ 80 após prévia de R$ 40. T07, T08 | `912a8ea2` |
| A128 · Reposição do histórico durante o cálculo pode duplicar a demanda | Mover | **CONFIRMADA** | P2 mantida · A leitura por ID pode contar duas versões da mesma demanda durante a reposição do histórico. | `lib/checkout/fabrica-rotas-painel.js:615–637` e `sql/historico-troca-segura.sql:97,112,128`. Simulei a troca de mil linhas entre páginas, com IDs novos e mais uma venda. A rota somou 2.001 unidades para 1.001 vendas. T08 | `912a8ea2` |
| A129 · A empresa do plano pode divergir da empresa da reserva | Mover | **JÁ CORRIGIDA** | P2 → encerrada · Propriedade verificada antes de reservar e liberar. | `lib/ads-gaiola.js:85,164–167,392–401`. Desde `a6ac761` (#1317), plano AMB na Girassol resulta em RECUSADA e tentar liberar a reserva de outra empresa falha. Antes, ambos passavam. T10 | `912a8ea2` |
| A130 · Uma liberação atrasada cancela a revisão mais recente da rodada | Mover | **CONFIRMADA** | P2 mantida · Duas versões usam o mesmo identificador local. | `lib/ads-gaiola.js:240,376–379,392–401`. A e B aceitaram a mesma rodada. Descartar pelo ID de A liberou B e C reservou R$ 10. Nenhuma compra de mídia. T10 | `912a8ea2` |
| A131 · Cortes propostos já financiam outras campanhas | Mover | **JÁ CORRIGIDA** | P2 → encerrada · A economia futura deixou de liberar saldo. | `lib/ads-gaiola.js:177–182,301–322`. `a6ac761` (#1317) mantém A em R$ 10 enquanto o corte é proposta. B fica em zero com teto 10. Antes B recebia 10. T10 | `912a8ea2` |
| A132 · A decisão informa ausência de expansão mesmo com aumento reservado | Mover | **CONFIRMADA** | P2 mantida · Decisão do plano contradiz a reserva. | `lib/ads-gaiola.js:349–361,384–386`. Pedir 10 para 20 com teto 15 deu AUMENTAR para 15 e reserva 5 junto de ACEITA_SEM_EXPANSAO. T10 | `912a8ea2` |
| A133 · Uma proposta incompleta faz a carteira passar com exposição indefinida | Mover | **PARCIAL** | P2 mantida · A linha incompleta ainda passa sem diagnóstico específico. | `lib/ads-gaiola.js:170–184,333–337,384–386`. `a6ac761` passou a contar os R$ 10 atuais. Sem `ads_dia` em A, B caiu de 20 para 0 e a soma ficou finita. O plano ainda aceita A sem valor. Não reproduzi excesso no caso original. T10 | `912a8ea2` |
| A134 · Consumos e orçamentos de fora podem contradizer os totais da empresa | Mover | **PARCIAL** | P2 mantida · O total externo ainda admite repartição impossível. | `lib/ads-gaiola.js:192–204,213–224,235–236`. `a6ac761` barra gasto 20 com consumo zero. Fora do piloto, total 1 com 9 atribuídos ao agente ainda permitiu reservar mais 9. T10 | `912a8ea2` |
| A135 · O livro aceita itens incompatíveis com o valor reservado | Mover | **PARCIAL** | P2 mantida · A gravação pode prejudicar a próxima leitura. | `lib/ads-gaiola.js:81–102,375–380`. `a6ac761` impediu liberar verba pelo livro com lista vazia. A rodada numérica 123 ainda foi aceita e a seguinte deu GAIOLA_NAO_SEI. T10 | `912a8ea2` |
| A136 · A atribuição de Ads deixa menos unidades do que pedidos nas vendas restantes | Mover | **CONFIRMADA** | P2 mantida · Incoerência de atribuição pode inverter a proposta. | `lib/ads-otimizador.js:125–129,161–181`. De 60 pedidos e 60 unidades, atribuir 50 unidades a 30 pedidos deixou dez para os outros 30. O plano propôs 10 para 18 com OK. T10 | `912a8ea2` |
| A137 · Data inexistente autoriza verba de lançamento | Mover | **CONFIRMADA** | P2 mantida · A autorização simulada aceita calendário inválido. | `lib/ads-otimizador.js:131–135,206–214`. Em 13/12, a data 2026-13-40 permitiu TESTE_AUTORIZADO de R$ 15/dia. T10 | `912a8ea2` |
| A138 · O cartão pode recomendar manter uma campanha cujo orçamento final caiu a zero | Mover | **JÁ CORRIGIDA** | P2 → encerrada · Texto e estratégia agora seguem a ação final. | `lib/vendedor-piloto.js:433–451,490–495`. `dc8a04b` (#1318). C01 com piso 25% diz reduzir a zero, sem perda artificialmente zerada. Com 17%, texto e ação mostram 17,60. T10 | `912a8ea2` |
| A139 · O limite de Ads pode reduzir o piso comercial da empresa | Mover | **CONFIRMADA** | P2 mantida · Depende de campos extras fora do contrato do vendedor. | `lib/vendedor-piloto.js:117,167–168`. Piso 40% levou a zero. Repetir com margem 0,10 e piso 1 no limite de Ads deu proposta de 21,49. Sem alteração de campanha. T10 | `912a8ea2` |
| A140 · A verba de produto novo ignora o teste que já está em andamento | Mover | **CONFIRMADA** | P2 mantida · O dono pode receber pedido incompatível com a parada. | `lib/vendedor-piloto.js:150–157,258–294`. C10 sem vendas, R$ 140 gastos e 400 cliques com parada em 300 ainda pediu 20 por dia e 150 no total. O teste aberto no otimizador é outro caminho. T10 | `912a8ea2` |
| A141 · A empresa da ficha pode ser substituída pela empresa da rodada | Mover | **CONFIRMADA** | P2 mantida · Informação de outra carteira chega à simulação. | `lib/agente-preco-rodada.js:101–126` e `lib/vendedor-piloto.js:131–146`. Observação AMB na Girassol gravou simulação 120 para 123,60 na Girassol. C01 marcada AMB também recebeu sugestão de aumento. T10 | `912a8ea2` |
| A142 · Falha de margem em um produto interrompe o restante da carteira | Mover | **CONFIRMADA** | P2 mantida · Uma medição interrompe o lote de sugestões. | `lib/vendedor-piloto.js:140–147,242–266`. Medidor falha só em C10. Exceção e retorno nulo interromperam a análise sem entregar C01. T10 | `912a8ea2` |
| A143 · A promoção pode recomendar um preço superior ao vigente e apresentar perda negativa | Mover | **CONFIRMADA** | P2 mantida · O cartão pode induzir escolha com estimativa impossível. | `lib/vendedor-piloto.js:345–358,374–376,475`. C07 a 120 com oferta a 140 mostrou participar e perda mensal de −972. É cálculo local. T10 | `912a8ea2` |
| A144 · Um anúncio pausado recebe recomendação de participar de promoção | Mover | **JÁ CORRIGIDA** | P2 → encerrada · Promoção passou a conferir o estado do anúncio. | `lib/vendedor-piloto.js:342–345`. `dc8a04b` (#1318). C07 pausado passou de PARTICIPAR_PROMOCAO a ANUNCIO_INATIVO e preço mantido. T10 | `912a8ea2` |
| A145 · A gaiola de preço aceita margem sem valores | Mover | **CONFIRMADA** | P2 mantida · Depende de medição incompleta entregue à função. | `lib/agente-preco-gaiola.js:153–170`. Passar apenas ok e preço 1.025 para proposta a partir de 1.000 devolveu OK em sombra sem margens. Não prova falha no medidor padrão. T10 | `912a8ea2` |
| A146 · O diário considera legíveis mudanças sem data e pode subestimar o teto diário | Mover | **CONFIRMADA** | P2 mantida · Histórico incompleto deixa o teto local sem prova. | `lib/agente-preco-diario.js:78–82,98–107`. Objeto vazio, lista e simulação sem data deixaram uma ação no histórico, zero ilegíveis e zero ações do dia. T10 | `912a8ea2` |
| A147 · Arredondar a variação antes da comparação deixa passar um centavo acima do teto | Mover | **CONFIRMADA** | P3 mantida · Diferença de um centavo na simulação. | `lib/agente-preco-gaiola.js:102–109,169–170`. Com limite de 5%, 1.000 para 1.050,01 recebeu OK e 5%. A variação exata é 5,001%. T10 | `912a8ea2` |
| A148 · Fotos e pesos disparados à mão ficam fora da cota de fundo | Mover | **CONFIRMADA** | P2 mantida · Sobrecarga possível durante o turno. | O disparo manual de fotos foi pedido em `lib/checkout/noturna-empresa.js:486–496`. Nas rotas de fotos e pesos de 490–511, os dois serviços dispararam sem contexto de fundo. Testei o GET comum em `lib/checkout/base-funcoes.js:26–37` e saiu com 300 s de pausa. A lacuna é a cota sem registro. T11, T12 | `912a8ea2` |
| A149 · A permissão pode vencer antes do envio ao Bling | Mover | **CONFIRMADA** | P2 mantida · Requer outra chamada intercalada. | `lib/checkout/base-funcoes.js:244–251,289–296` espera outra validação depois da permissão. Simulei uma pausa nessa espera, e o GET de fundo chegou ao transporte com os 300 s ainda pendentes. T12 | `912a8ea2` |
| A150 · Erros do fundo levam a primeira falha da operação direto à espera máxima | Mover | **CONFIRMADA** | P2 mantida · Atraso mensurável sob pressão de cota. | Em `bling-ritmo.js:224–246,255–261` há prazos separados e um único degrau. Depois de quatro recusas de fundo espaçadas, o primeiro 429 da operação deu 15 s contra 1 s no controle. Sem outro 429, a pausa de fundo isolada poupa a operação. T12 | `912a8ea2` |
| A151 · Uma data válida de nova tentativa vira espera curta | Mover | **CONFIRMADA** | P2 mantida · O efeito depende do formato do fornecedor. | Em `bling-ritmo.js:230–231` a data HTTP válida para mais 300 s produziu 15 s. `lib/checkout/base-funcoes.js:54–57` repassa o cabeçalho. Não foi medida a frequência desse formato no Bling. T12 | `912a8ea2` |
| A152 · Falha ao salvar uma pausa fica invisível até o reinício | Mover | **CONFIRMADA** | P2 mantida · Perda da pausa exige falha do disco e recarga. | `bling-ritmo.js:81–101,238–246`. Impedi criar o temporário. A chamada informou 300 s, e o estado recarregado sem gravação anterior mostrou zero. T12 | `912a8ea2` |
| A153 · A consulta de cota mistura dois dias na virada | Mover | **CONFIRMADA** | P3 mantida · Inconsistência de diagnóstico transitória. | Em `bling-ritmo.js:117–119,151–152,265–280` usei uma permissão às 23h59min59 UTC. Dois segundos depois apareceu uma chamada de ontem com mapa de serviços vazio. A próxima avaliação de cota atualiza o dia. T12 | `912a8ea2` |
| A154 · O deploy pode sair com uma operação HTTP ainda aberta | Mover | **CONFIRMADA** | P1 mantida · Operação remota pode ficar sem recibo local. | `index.js:648–650` e `lib/encerramento.js:56–71`. Com HTTP pendente e nenhuma rotina de fundo, a saída simulada ocorreu em 0 ms antes da confirmação de fechamento. T12 | `912a8ea2` |
| A155 · Parte das agendas pode disparar durante a parada | Mover | **CONFIRMADA** | P2 mantida · O disparo deve coincidir com a drenagem. | `index.js:38–48,125–129,595–598,605–623,648–650`. A parada alcança a lista de crons das empresas. A vigia Full e os temporizadores de retomada e Magalu ficam fora da lista e do contador de `lib/checkout/contexto-fundo.js:19–31`. Disparei os três callbacks na simulação durante a parada. T11 | `912a8ea2` |
| A156 · A retomada automática do Full pula a AMB ativa | Mover | **CONFIRMADA** | P1 → P2 · Configuração alternativa afeta retomada, não apaga o progresso. | Em `ml-full.js:1427–1449,1484–1496` a vigia resolveu `ambtotal` para `amb`, mas a retomada pulou o arquivo da AMB. Reproduzi com o nome canônico na lista. O padrão `amb` de `lib/empresas.js:60` funciona. T12 | `912a8ea2` |
| A157 · Cancelar a retomada pode devolver sucesso e deixar a série pronta para recomeçar | Mover | **CONFIRMADA** | P1 mantida · Cancelamento confirmado pode não sobreviver à troca do processo. | `ml-full.js:132–155,1458–1469`. Neguei a criação do temporário. A resposta foi `retomada_cancelada` e a releitura ainda mostrou a série interrompida. A reexecução depende de a chave da loja estar ativa. T12 | `912a8ea2` |
| A158 · A purga apaga uma etiqueta sem conseguir determinar a idade | Mover | **CONFIRMADA** | P1 → P2 · O manifesto precisa estar incompleto. `lib/checkout/ciclo-empresa.js:1077,1521` normalmente fornece a data. | `lib/checkout/arquivo-empresa.js:25–32,66–75` e `lib/checkout/ciclo-empresa.js:1737–1739`. Com 30 dias de retenção a rotina apagou a pasta recém-criada sem data e removeu a entrada do manifesto. O zero em `Date.parse` vira o ano 2000. T12 | `912a8ea2` |
| A159 · A conferência pode perder a cópia destinada a reimpressão | Mover | **CONFIRMADA** | P2 mantida · O arquivo de reimpressão pode ficar incompleto. | `lib/checkout/arquivo-empresa.js:36–53`. Provoquei falha ao copiar o segundo arquivo. Sobrou o ZPL, faltou o pedido e a chamada retornou normalmente. `lib/checkout/rotas-conferido.js:154–158` segue para a liberação. T12 | `912a8ea2` |
| A160 · A poda anuncia espaço liberado mesmo quando a remoção inteira falha | Mover | **CONFIRMADA** | P2 mantida · Indicador incorreto de espaço recuperado. | `lib/checkout/limpeza-expedicao.js:53–78` e `lib/checkout/noturna-empresa.js:355–362`. DELETE 500 retornou zero exclusões e 1 MB anunciado como liberado, junto do erro. Listagem ilegível deu zero sem aviso. T12 | `912a8ea2` |
| A161 · A madrugada pode concluir todas as etapas apesar das falhas informadas | Mover | **CONFIRMADA** | P2 mantida · O resumo pode ocultar falhas de etapas. | `lib/checkout/noturna-empresa.js:85–107,231–236,355–362,458–466`. Simulei dez falhas de dez tarifas e erro de poda. O resumo declarou todas as etapas concluídas. Só exceção ou prefixo `PULADO:` mudam o estado. A poda simulada só vem ativa na Girassol (`girassol-backup-offline/gbo-app.js:414`). T11 | `912a8ea2` |
| A162 · O histórico da última noite pode desaparecer no reinício | Mover | **CONFIRMADA** | P2 mantida · Perde-se o diagnóstico durante falha de gravação. | `lib/checkout/noturna-empresa.js:67–79,85–90,103–106` reescreve o único JSON de status por etapa. Trunquei o arquivo no disco temporário e recriei o módulo. O status veio sem etapas nem indicação de interrupção. T11 | `912a8ea2` |
| A163 · A entrega de um pacote pode virar contestação pelo estorno de outro | Mover | **PARCIAL** | P1 → P2 · O aviso pode induzir contestação indevida. Não houve segundo desconto no faturamento. | `lib/magalu-cancelados.js:97–127,210–212`. Estorno de A e entrega posterior de B resultaram em `entregue_apos_estorno` e R$ 300 integrais no resumo. `lib/checkout/painel/dashboard.html:1524,1538,1540–1545` mostra o total para tratar a NF. O faturamento usa o cancelamento do Bling. T12 | `912a8ea2` |
| A164 · Resposta ilegível confirma 120 dias sem cancelamentos | Mover | **CONFIRMADA** | P1 mantida · Ausência de dados vira zero com cobertura declarada. | `magalu-oauth/index.js:2536–2540,2563–2572`. Simulei HTTP 200 ilegível nos dois filtros e obtive êxito, zero vistos e 120 dias declarados. `lib/checkout/rotas-comuns.js:1564–1587` utiliza a marca de sucesso. T12 | `912a8ea2` |
| A165 · Erro temporário na leitura pode apagar o histórico de cancelamentos | Mover | **CONFIRMADA** | P1 mantida · Perda do histórico que excede a janela da coleta. | `magalu-oauth/index.js:2517–2522,2569–2572`. Com uma leitura inicial em erro e as duas listas vazias, o registro anterior sumiu do arquivo após uma coleta dada como bem-sucedida. T12 | `912a8ea2` |
| A166 · Duas coletas de cancelados podem apagar o resultado uma da outra | Mover | **CONFIRMADA** | P1 mantida · Uma coleta pode apagar o resultado da outra. | `magalu-oauth/index.js:2517–2524,2543–2549,2569–2572`. Com duas leituras sobrepostas, salvei B, liberei A e restou só A. Os disparos estão em `index.js:605–623` e `lib/checkout/noturna-empresa.js:168–177`. T12 | `912a8ea2` |
| A167 · Uma consulta de cancelamentos pendurada paralisa outras lojas e pode bloquear a próxima madrugada | Mover | **PARCIAL** | P1 → P2 · Atraso certo enquanto a resposta não termina, duração incerta. | `magalu-oauth/index.js:2531–2539` não estabelece prazo total. Suspendi a resposta na simulação. A espera atrasou a próxima loja na mesma rodada (`index.js:609–619`) e impediu outra noturna da mesma loja (`lib/checkout/noturna-empresa.js:110–113,168–177`). O intervalo diário continua independente. Não se provou espera de um dia inteiro. T11, T12 | `912a8ea2` |
| A168 · Uma falha de leitura do saldo pode trocar o grão do cliente | Mover | **CONFIRMADA** | P1 mantida · Com a automação ligada pode haver troca indevida do produto. | `lixas-combinar/blingProdutos.js:124–161`. Um 503 no grão 80 virou zero. Resolvi 60 lixas como grão 100. A escada pode usar a troca no corte, mas a emissão começa desativada por padrão em `auto-mensagens/escada.js:22,46–49,226–232,369–390`. T13 | `912a8ea2` |
| A169 · Uma busca parcial pode fornecer produtos de outra família | Mover | **CONFIRMADA** | P1 mantida · Pode vincular o produto de outra família. | `lixas-combinar/blingProdutos.js:65–71,97–110`. A busca só trouxe o código com sufixo extra. `lixas-combinar/lixasService.js:71–88,103–112` devolveu o pai solicitado e o filho do outro cadastro. Esse ID segue para o rateio. T13 | `912a8ea2` |
| A170 · A edição ignora pedidos duplicados do mesmo pacote | Mover | **CONFIRMADA** | P1 mantida · Um mesmo pacote pode ser editado na venda errada. | `lixas-combinar/blingPedidos.js:129–151,459–466,552–553`. Dois resultados levaram ao PUT no menor ID. Com um acerto na 100ª linha não houve página 2. `auto-mensagens/fluxos.js:1321–1327` trata o aviso na prévia, mas a escada chama a edição diretamente. T13 | `912a8ea2` |
| A171 · Repetir uma edição pode substituir um item já definido | Mover | **CONFIRMADA** | P1 mantida · Risco de sobrescrever escolha já definida. | `lixas-combinar/blingPedidos.js:482–505,552–559`. Para alvo KIT e única linha OUTRO, o PUT substituiu o item e retornou sucesso. Só carrinho com mais linhas exige localizar a linha e reler o total. T13 | `912a8ea2` |
| A172 · A quantidade comprada pode virar um kit quando o ML falha | Mover | **CONFIRMADA** | P1 mantida · Pode faltar quantidade mesmo com valor preservado. | `auto-mensagens/fluxos.js:1246–1281`. Testei a guarda com 100 escolhidas. Dois kits de 100 barraram o fluxo, mas a consulta 503 o liberou como um kit. `auto-mensagens/escada.js:226–232` usa como alvo a própria soma escolhida. Não houve emissão. T13 | `912a8ea2` |
| A173 · Linhas repetidas reutilizam o mesmo saldo de lixas | Mover | **CONFIRMADA** | P2 mantida · Requer repetição do mesmo componente. | `lixas-combinar/blingPedidos.js:249–266,659–680`. O rateio passou duas linhas de 60 contra saldo 100, produzindo doze pacotes de dez. Kits diferentes também validam em separado. A substituição da escada agrupa grãos iguais em `lixas-combinar/substituicao.js:106–126`. T13 | `912a8ea2` |
| A174 · Ajuste de centavos muda o valor de um desconto percentual | Mover | **CONFIRMADA** | P1 mantida · O valor líquido preparado para envio pode mudar. | `lixas-combinar/blingPedidos.js:296–303,358–364,378–384,698–703`. Ao ratear R$ 200 por três pacotes com 10%, o corpo passou a três vezes R$ 66,67 com R$ 10,01 de desconto em reais. Líquido calculado de R$ 190 em vez de R$ 180. T13 | `912a8ea2` |
| A175 · O ajuste de parcelas aceita valor negativo | Mover | **CONFIRMADA** | P2 mantida · Exige parcelas já inconsistentes. | `lixas-combinar/blingPedidos.js:396–410`. Total de R$ 100 e parcelas de R$ 110 e R$ 1 produziram última parcela de menos R$ 10. A aceitação pelo ERP não foi testada. T13 | `912a8ea2` |
| A176 · Uma diferença de um centavo passa pela conferência do carrinho | Mover | **CONFIRMADA** | P1 → P2 · Divergência comprovada de um centavo por ocorrência. | `lixas-combinar/blingPedidos.js:555–573,715–729` subtrai em ponto flutuante. Na edição de carrinho, a releitura de R$ 10,01 contra R$ 10 passou como igual. A diferença binária ficou abaixo do limiar. T13 | `912a8ea2` |
| A177 · Falha ao conferir a edição dispara uma segunda escrita no pedido | Mover | **CONFIRMADA** | P1 mantida · Restauração sem confirmação pode sobrescrever um pedido. | `lixas-combinar/blingPedidos.js:559–568,715–724`. Um PUT aceito seguido de GET 503 gerou segundo PUT com os itens anteriores. Falha de leitura entra na mesma decisão que total divergente. T13 | `912a8ea2` |
| A178 · NF sem identificação encerra a venda como processada | Mover | **CONFIRMADA** | P1 mantida · A fila pode encerrar sem identificação fiscal confiável. | `lixas-combinar/blingPedidos.js:742–795`. Duas respostas 200 vazias produziram êxito sem ID, número ou chave. `auto-mensagens/fluxos.js:1508–1542` usa esse êxito para gravar processado. O ensaio não afirma que a NF inexiste no ERP. T13 | `912a8ea2` |
| A179 · Uma falha de persistência permite repetir o mesmo aviso ao cliente | Mover | **CONFIRMADA** | P2 mantida · Requer envio aceito e falha no registro. | `auto-mensagens/escada.js:154–176,197–222`. Aceitei a mensagem, recusei a gravação do contador e permiti a do estado. A segunda rodada disparou o mesmo aviso de nível 1, mesmo sem esperar os 30 minutos da agenda. T13 | `912a8ea2` |
| A180 · A escada deixa de ver a venda mais antiga após cem registros | Mover | **CONFIRMADA** | P2 mantida · Depende do volume de pendências por estado. | `auto-mensagens/escada.js:57–83` e `auto-mensagens/lixasCombinarPendentes.js:79–102`. Simulei cem linhas inelegíveis mais recentes. A 101ª, elegível, ficou fora e o total conferido foi zero. O leitor oferece paginação que a escada não percorre. T13 | `912a8ea2` |
| A181 · Uma entrada repetida pode registrar a saída para almoço | Mover | **CONFIRMADA** | P1 mantida · Repetir uma intenção muda a marcação do dia. | `ponto/index.js:189–190,425–430,447–452`. Rodei o seletor sem marcação, depois com a primeira gravada. Retornou entrada e saída para almoço. `public/ponto/index.html:464–487` reativa o botão após erro sem carregar o estado. T14 | `912a8ea2` |
| A182 · O servidor repete inserções de ponto após resposta perdida | Mover | **CONFIRMADA** | P2 mantida · A duplicação final depende da restrição do banco. | `ponto/index.js:37–53,149–152,447–448`. Simulei a perda da primeira resposta e contei dois POSTs para uma inserção. É repetição automática da mesma gravação, diferente de um novo toque em A181. T14 | `912a8ea2` |
| A183 · Sinalização incompleta oculta a batida sem criar solicitação | Mover | **CONFIRMADA** | P1 mantida · Batida some da apuração sem entrar na fila. | `ponto/index.js:405–413,461–464,625–629`. No trecho de sinalização, confirmei a marca de correção pendente antes de recusar a solicitação. O relatório exclui a marca e o administrador procura apenas solicitações criadas. T14 | `912a8ea2` |
| A184 · A aprovação pode ser encerrada sem aplicar a correção | Mover | **CONFIRMADA** | P1 mantida · Decisão do gestor pode divergir da jornada. | `ponto/index.js:633–651,658–670`. Aceitei a alteração para aprovada e recusei a inclusão da batida. O estado já mudara. A gravação filtra pelo ID e permite nova decisão, inclusive sobre o almoço. T14 | `912a8ea2` |
| A185 · Uma jornada parcial é debitada e marcada como completa | Mover | **CONFIRMADA** | P1 mantida · Déficit indevido sem alerta de jornada incompleta. | `ponto/index.js:194–202,218–237` e `public/ponto/admin.html:400`. Na segunda-feira de oito horas, com batidas às 8h, 12h e 17h, o cálculo devolveu 240 minutos trabalhados, déficit de 240 e jornada completa. T14 | `912a8ea2` |
| A186 · A troca de abono apaga o anterior antes de validar o novo | Mover | **CONFIRMADA** | P1 mantida · Erro na substituição pode apagar o abono anterior. | `ponto/index.js:739–746`. Com tipo inválido, a exclusão veio antes do HTTP 400. A tela oferece tipos conhecidos, mas uma falha ao gravar um tipo válido ocorre depois da mesma exclusão. T14 | `912a8ea2` |
| A187 · A ordem de leitura de abonos pode mudar o feriado trabalhado | Mover | **CONFIRMADA** | P1 mantida · O resultado impacta o cálculo de feriado trabalhado. | `ponto/index.js:461–468,683–689,809–819`. O lote distingue tipos, mas o mapa conserva o último por data. Inverti feriado e folga com quatro horas trabalhadas. A rubrica passou de 240 para zero minutos na lógica do histórico. T14 | `912a8ea2` |
| A188 · Falha na edição diária pode perder o horário original | Mover | **CONFIRMADA** | P1 mantida · Pode perder o horário original necessário à conferência. | `ponto/index.js:588–617`. Troquei 8h por 9h e recusei a inserção do histórico. Ao repetir, 9h já era a referência e não se tentou registrar as 8h. T14 | `912a8ea2` |
| A189 · Editar a escala atual recalcula meses anteriores | Mover | **CONFIRMADA** | P1 mantida · Afeta mês já apurado ao emitir novamente o relatório. | `ponto/index.js:277–289,761–773,813–820`. Repeti a consulta com o mesmo vínculo e uma jornada editada no mesmo ID. A segunda-feira passada mudou de 480 para 360 minutos. A vigência controla o vínculo, não a versão da jornada. T14 | `912a8ea2` |
| A190 · O relatório mensal não detecta corte de linhas pelo banco | Mover | **CONFIRMADA** | P2 mantida · A perda de linhas depende do teto e da equipe. | `ponto/index.js:144–148,800–823`. Doze pessoas, 22 dias e quatro registros por dia deram 1.056 linhas. Limitei a consulta a mil. O relatório fez uma leitura única e totalizou 112 horas a menos sem aviso. Com três pessoas, quatro registros em 31 dias seriam 372. Teto real não verificado. T14 | `912a8ea2` |
| A191 · A busca por código de barras devolve produto vencido até após um 404 | Mover | **CONFIRMADA** | P2 mantida · Afeta consulta legada de localização. | `estoque-girassol/blingProdutos.js:141–147,307–344`. Forcei a busca por EAN e não houve consulta nova. Após 12 minutos, com respostas 404, reapareceu o endereço vencido. `estoque/blingProdutos.js:249–256,280–287` repete o padrão. T15 | `912a8ea2` |
| A192 · Recarregar o índice multiplica as consultas periódicas ao Bling | Mover | **CONFIRMADA** | P2 mantida · Carga adicional de cota exige nova inicialização no mesmo processo. | `estoque-girassol/index.js:265–268,289–297` e `estoque-girassol/blingProdutos.js:163–169,250–270`. Duas cargas intercaladas por invalidação deixaram dois temporizadores de cinco minutos. T15 | `912a8ea2` |
| A193 · Uma resposta atrasada pode recolocar no índice o produto da conta anterior | Mover | **CONFIRMADA** | P2 mantida · Exige troca de conta com leitura anterior em curso. | `estoque-girassol/blingProdutos.js:141–156,163–168,191–198`. Retive o detalhe A, invalidei o índice e concluí outra carga vazia. Ao soltar A, a busca pelo EAN antigo voltou a encontrar o SKU. O controle da geração vem depois da escrita nos mapas. T15 | `912a8ea2` |
| A194 · Uma página inválida pode eliminar parte do índice persistente | Mover | **CONFIRMADA** | P2 mantida · Elimina referências do índice reconstruível e aumenta a carga. | `estoque-girassol/blingProdutos.js:111–113,173–184,231–252`. Gravei 200 IDs verificados. Após cem itens e uma segunda página 200 ilegível, restaram cem no disco. `lib/indice-ean-disco.js:111–115` interpretou os demais como ausentes. T15 | `912a8ea2` |
| A195 · R07 parcial. Um bipe novo ainda aberto libera o despacho da coleta recusada | Expedição / Mover | **CONFIRMADA** | P1 mantida · A marca de uma coleta antiga ainda autoriza o envio. | `server.js:1815–1819,2168–2174` e `public/05-bling-api.js:786–807`. O bipe retirado foi recusado, mas outro aberto deixou coletado verdadeiro e lote falso após reinício. A reconciliação sem lote obteve um PATCH simulado. O Mover devolveu expedido em `lib/checkout/expedicao-consulta.js:39–45`. T21, T22 | `d5b66f26` / `912a8ea2` |
| A196 · Dois aparelhos fecham o mesmo bipe em dois lotes | Expedição | **CONFIRMADA** | P1 mantida · O histórico pode indicar duas entregas para um único bipe. | `server.js:2292–2298,2331–2338` e `public/12-sync-init.js:265–283`. O aparelho que tinha o bipe aberto não incorporou o lote. No servidor ficaram dois cabeçalhos X e Y com uma entrega cada, o bipe só em X. Isto não demonstra dois PATCH. T21, T22 | `d5b66f26` |
| A197 · Cancelar uma bipagem deixa uma janela de até um ciclo de sincronização | Expedição | **CONFIRMADA** | P1 mantida · Outro celular pode fechar no intervalo. | `public/08-scan-etiquetas.js:488–508` e `public/12-sync-init.js:500–518`. Confirmar cancelar registrou uma retirada local, zero transmissões imediatas. O ciclo automático é de 30 s. A remoção durável protege depois que chega ao servidor. T21 | `d5b66f26` |
| A198 · R08. Lote recusado por cancelamento volta a despachar | Expedição | **CONFIRMADA** | P1 mantida · Pode renascer um envio cancelado. | `server.js:1114–1135,1285–1303,1414–1424`. Marquei situação 12 como cancelamento e 9 como reabertura. Após recusa e retorno a 24, reenviei a reconciliação do mesmo lote. Só a primeira recebeu PATCH. Requer que a lista local já não a retenha. T22 | `d5b66f26` |
| A199 · R09. A restauração deixa de avisar do cancelado retirado da lista | Expedição | **CONFIRMADA** | P1 mantida · Falta aviso de cancelamento no lote restaurado. | `public/08-scan-etiquetas.js:34–39,542–548,597–622`. Restaurou as duas etiquetas, uma delas só no histórico de canceladas. A lista de cancelados do lote retornou vazia. Uma nova leitura segue caminho diferente. T21 | `d5b66f26` |
| A200 · R10. O pacote com problema sai do aviso fiscal | Expedição / Mover | **CONFIRMADA** | P1 mantida · O fiscal pode considerar entregue o que ficou retido. | `public/09-fotos-problemas-finalizar.js:354–401` e `server.js:2555–2559`. Uma entrega e um problema geraram um ID para despacho e vínculo de lote em ambos. Em `lib/checkout/expedicao-consulta.js:39–45` do Mover, o retido bipado com lote deu expedido. T21, T22 | `d5b66f26` / `912a8ea2` |
| A201 · R11. O lote de ontem decide a situação de hoje | Expedição / Mover | **CONFIRMADA** | P2 mantida · Histórico antigo distorce a situação da nova coleta. | `server.js:2546–2559`. Pendente hoje com bipe aberto e um fechado ontem para o mesmo número retornou lote fechado. `lib/checkout/expedicao-consulta.js:39–45` do Mover classificou expedido. T22 | `d5b66f26` / `912a8ea2` |
| A202 · Uma entrega concluída volta a despachar se o pedido reabrir no mesmo dia | Expedição | **CONFIRMADA** | P1 mantida · Uma venda reaberta pode voltar a despachada. | `public/05-bling-api.js:753–766,784–807` e `server.js:1119–1135,1335–1341`. Entrega feita, leitura seguinte em 24, mesmo lote e bipe. A tela pediu reconciliação e a simulação registrou dois PATCH no total. Aqui a primeira tentativa tinha sucesso. T21, T22 | `d5b66f26` |
| A203 · R12. O aparelho antigo ainda apaga o novo bipe do mesmo minuto | Expedição | **CONFIRMADA** | P2 mantida · Atinge o bipe aberto. Outra cópia viva ainda pode reenviá-lo. | `public/03-storage-helpers-som.js:31–47` e `server.js:2218,2306–2312`. Novo bipe 50 ms depois da retirada. Enviar só a chave antiga do minuto sem um bipe vivo no corpo levou a contagem de um a zero. Não ocorre se o novo vem junto. T22 | `d5b66f26` |
| A204 · Reiniciar a tela perde o problema e manda o pacote retido para despacho | Expedição | **JÁ CORRIGIDA** | P1 → encerrada · O aparelho conserva e aplica a retenção após recarregar. | `79eb3ae` (#43), `public/08-scan-etiquetas.js:520–527,602–625` e `public/09-fotos-problemas-finalizar.js:186–192,243–247`. Dois bipes, segundo retido. Após restaurar, antes saíram os dois IDs e agora só o primeiro. `test/despacho-no-aparelho.test.js:184–214` confirma. T21, T23 | `d5b66f26` |
| A205 · Um trecho de rastreio ou de DANFE confirma o pedido errado | Expedição | **CONFIRMADA** | P1 mantida · A conferência aceita códigos diferentes. | `public/08-scan-etiquetas.js:157–194,202–229`. Um sufixo de nove caracteres e uma chave com apenas os últimos 13 iguais biparam dois pacotes distintos nos exemplos. `AGENTS.md:51–53` exige igualdade exata. T21 | `d5b66f26` |
| A206 · O app cria códigos de bipe a partir de qualquer número longo do transporte | Expedição | **CONFIRMADA** | P1 mantida · Um número administrativo vira etiqueta. | `public/05-bling-api.js:6–17,104,234`. Identificador interno de 18 dígitos gerou código de 16. O leitor aceitou esse prefixo como o único candidato em `public/08-scan-etiquetas.js:189–194`. A origem do código exige correção mesmo com comparação exata. T21 | `d5b66f26` |
| A207 · Uma venda com dois volumes segue para despacho com um único bipe | Expedição | **CONFIRMADA** | P1 mantida · Parte da venda pode ficar no galpão. | `public/05-bling-api.js:678–714` e `public/09-fotos-problemas-finalizar.js:386–401`. Dois volumes de rastreios distintos viraram um pacote. Ler apenas o primeiro permitiu um despacho. A frequência real de vendas multivolume é desconhecida. T21 | `d5b66f26` |
| A208 · A leitura adiada entra em outra coleta | Expedição | **CONFIRMADA** | P1 mantida · O bipe pode entrar na coleta seguinte. | `public/08-scan-etiquetas.js:310–323` e `public/05-bling-api.js:149–157`. Li código sem correspondência no ML e passei à Shopee. Ao concluir o enriquecimento, a fila consumiu a etiqueta da Shopee sem nova leitura. T21 | `d5b66f26` |
| A209 · A restauração substitui a lista de bipes feita logo após reabrir | Expedição | **CONFIRMADA** | P1 mantida · O lote pode fechar com menos itens que os bipados. | `public/08-scan-etiquetas.js:597–622`. Restaurei um pacote, li outro e executei a reaplicação de 1,5 s. A sessão caiu de dois para um, embora continuassem dois bipes. T21 | `d5b66f26` |
| A210 · O X do cartão descarta a coleta sem o aviso usado na troca de cartão | Expedição | **CONFIRMADA** | P1 mantida · Um toque pode descartar a conferência. | `public/index.html:88` e `public/06-render-coleta.js:95–107,158–184`. Com uma leitura, o caminho do X fez zero confirmações, deixou zero bipes e gravou uma remoção. A limpeza comum está prevista em `AGENTS.md:25–31`. A diferença é o aviso. T21 | `d5b66f26` |
| A211 · Na virada de dia a tela registra entrega sem pedido para despachar | Expedição | **CONFIRMADA** | P1 mantida · Entrega registrada sem correspondência no ERP. | `public/09-fotos-problemas-finalizar.js:266–277,342–404`. Mudei o dia operacional depois do bipe e finalizei. Cabeçalho com uma entrega, zero IDs enviados e pacote ainda pendente. T21 | `d5b66f26` |
| A212 · A escolha manual do Magalu pode deixar o pacote sem bipe e sem foto | Expedição | **CONFIRMADA** | P2 mantida · O operador pode precisar repetir o bipe. | `public/08-scan-etiquetas.js:150–153,265–271,413–425`. Selecionar imediatamente após o QR vinculou o número com zero bipes. A chamada de seleção envia foto nula mesmo quando a janela de repetição já passou. T21 | `d5b66f26` |
| A213 · Interromper as fotos do veículo bloqueia a próxima coleta | Expedição | **CONFIRMADA** | P2 mantida · A troca de cartão fica bloqueada até recuperação. | `public/09-fotos-problemas-finalizar.js:70–101,127–137` e `public/06-render-coleta.js:109,158–184`. Após a primeira foto, fechei câmera e coleta. A trava ficou ativa e a próxima seleção não abriu. T21 | `d5b66f26` |
| A214 · “Todos coletados” inclui pacotes com problema | Expedição | **CONFIRMADA** | P2 mantida · O texto de encerramento induz interpretação errada. | `public/06-render-coleta.js:62–88`. Uma entrega e um problema produziram “todos coletados”. A mensagem usa ausência de pendentes como conclusão do conjunto. T21 | `d5b66f26` |
| A215 · O servidor confirma pacotes e bipes que o disco rejeitou | Expedição | **CONFIRMADA** | P1 mantida · Sucesso local pode ocultar perda após reinício. | `server.js:1887–1912,2205–2212,2331–2340`. Falha na escrita dos temporários. Ambos os registros responderam ok e a instância seguinte leu zero pacotes e zero bipes. A retirada durável tem tratamento próprio. T22 | `d5b66f26` |
| A216 · Um erro ao ler as retiradas desativa a proteção contra cópia antiga | Expedição | **CONFIRMADA** | P1 mantida · Uma retirada antiga perde validade no reinício. | `server.js:1740–1751,1801–1804,2285–2295`. Duas retiradas seguidas de erro de leitura no início. Uma cópia antiga voltou à lista e, após outra retirada, o arquivo só conservou uma. T22 | `d5b66f26` |
| A217 · Recuperar uma versão anterior da fila pode reativar o despacho invalidado | Expedição | **CONFIRMADA** | P1 mantida · Recuperar a fila pode desfazer a recusa. | `server.js:1051–1081,1294–1304,2395–2401`. Após invalidar em 9, falhou a leitura principal. A cópia anterior restaurou a pendência e a nova resposta 24 levou a um PATCH sem coleta nova. T22 | `d5b66f26` |
| A218 · O aparelho dá por confiável uma resposta HTTP de erro | Expedição | **CONFIRMADA** | P1 mantida · Um aparelho pode enviar alterações sem base válida. | `public/12-sync-init.js:193–201,367–370`. HTTP 503 com JSON de erro resultou em retorno verdadeiro e base confiável. A rejeição da promessa é outro caminho. T21 | `d5b66f26` |
| A219 · Um download atrasado troca o estado mais recente e herda a hora dele | Expedição | **CONFIRMADA** | P1 mantida · Uma resposta antiga toma o horário da correção. | `public/12-sync-init.js:206–228,312–340` e `server.js:2136–2142`. Pendente no instante 55 recebeu coletado do instante 25. Ficou coletado com 55, que pode vencer a próxima comparação. T21 | `d5b66f26` |
| A220 · O fechamento sem rede confirma a entrega antes de guardar o despacho | Expedição | **CONFIRMADA** | P1 mantida · Confirmação local é insuficiente para retomar a transmissão. | `public/09-fotos-problemas-finalizar.js:380–408,432–450`. Com as chamadas rejeitadas houve aviso positivo de uma entrega e nenhuma operação de despacho persistida. A reconciliação posterior depende de reencontrar a venda em 24. T21 | `d5b66f26` |
| A221 · Fotos obrigatórias não sobrevivem ao recarregamento antes do envio | Expedição | **CONFIRMADA** | P1 mantida · A prova fotográfica depende da página aberta. | `public/03-storage-helpers-som.js:5–27` e `public/12-sync-init.js:5–65`. Com erro de upload, a cópia local ficou sem os três conteúdos, com repetição em temporizadores. Reabrir perde essa memória. T21 | `d5b66f26` |
| A222 · A segunda foto da mesma etiqueta pode substituir a primeira | Expedição | **CONFIRMADA** | P1 mantida · O comprovante de um bipe pode substituir outro. | `public/12-sync-init.js:5–20` e `server.js:2004–2012`. Duas fotos distintas da mesma etiqueta e data usaram chave idêntica. O servidor permite substituir o objeto. O teste comprova a colisão, sem gravar no provedor. T21 | `d5b66f26` |
| A223 · Uma queda prolongada do Supabase aumenta a memória do servidor sem limite de fotos | Expedição | **CONFIRMADA** | P2 mantida · Acúmulo em memória se a queda persistir. | `server.js:1986–2026,2029–2038`. Com falha simulada em 501 arquivos o mapa reteve 501. Após êxito em nova versão do primeiro, a consulta ainda preferiu a antiga. T22 | `d5b66f26` |
| A224 · A migração em massa muda pedidos sem validar a coleta | Expedição | **CONFIRMADA** | P1 → P2 · Rotina extraordinária, sem evidência de uso habitual. | `server.js:1572–1593,1603–1620`. Executei em memória o laço da migração. Dois pedidos sem bipe receberam tentativa, inclusive o segundo que marquei cancelado após a lista. Não houve consulta individual. T22 | `d5b66f26` |
| A225 · A migração pula a página que mudou de posição e anuncia conclusão | Expedição | **CONFIRMADA** | P2 mantida · A conclusão pode ocultar registros ainda pendentes. | `server.js:1581–1592,1615–1620`. Em uma lista dinâmica de 150, moveu 100 e encerrou com 50 restantes. Com 503 na segunda página também anunciou conclusão sem erros. T22 | `d5b66f26` |
| A226 · A busca por cartão aceita pedido fora de Verificado e para antes de atualizar a tela | Expedição | **CONFIRMADA** | P1 mantida · Pedido cancelado é gravado como pendente antes da falha de exibição. | `public/05-bling-api.js:519–534,551–580,600–602`. Uma venda retornada em 12 foi salva pendente com situação 12. A sequência parou antes de redesenhar o cartão pela referência a uma variável diferente. T21 | `d5b66f26` |
| A227 · Resposta sem dados vira lista vazia confirmada e remove pendentes | Expedição | **CONFIRMADA** | P1 mantida · Uma fonte incompleta pode remover pedidos do aparelho. | `public/05-bling-api.js:616–622,638–665`. Resposta 200 de erro sem data limpou o único pendente e pediu remoção confirmada. O efeito remoto ainda depende da lista de IDs. T21 | `d5b66f26` |
| A228 · Lista realmente vazia conserva os IDs da busca anterior | Expedição | **CONFIRMADA** | P1 mantida · Um pendente pode retornar após a limpeza. | `public/05-bling-api.js:638–665,877–878` e `server.js:2189–2195`. Com lista válida vazia, o mesmo ID saiu entre removidos e presentes. O servidor preservou o pacote pendente. T21, T22 | `d5b66f26` |
| A229 · Um aparelho atrasado consegue remover um pacote que outro já coletou | Expedição | **CONFIRMADA** | P1 mantida · O fechamento some da consulta operacional. | `server.js:2189–2202,2546–2559`. A tinha uma entrega. A remoção confirmada de B apagou o pacote, sem cópia de saída por já estar coletado. Um bipe persistiu e a consulta devolveu desconhecido. T22 | `d5b66f26` |
| A230 · Dados antigos de NF e rastreio substituem a atualização do pedido | Expedição | **CONFIRMADA** | P1 mantida · Reemissão pode manter os códigos antigos na bancada. | `public/05-bling-api.js:739–767,909–912`. Forneci novos número de NF, chave e rastreio ao mesmo ID. A listagem conservou os três valores antigos e perdeu o horário. O detalhe ML em `public/05-bling-api.js:223–239` corrigiu só o rastreio. T21 | `d5b66f26` |
| A231 · Uma falha na consulta da NF pode ser guardada por duas horas como ausência | Expedição | **CONFIRMADA** | P2 mantida · Consulta indisponível é tratada como nota ausente. | `server.js:672–692,718–719,754–760,783–795`. Pedido só com ID da NF, detalhe em 503 e segunda leitura após um minuto simulado. Só uma tentativa de detalhe e uma entrada de espera de duas horas. T22 | `d5b66f26` |
| A232 · Uma resposta de outro pedido pode liberar a mudança de situação | Expedição | **CONFIRMADA** | P2 mantida · Depende de resposta externa com identidade divergente. | `server.js:998–1023,1283–1285,1319–1321`. Detalhe de outro pedido e detalhe sem ID, ambos em 24, produziram tentativa de PATCH nos dois IDs pedidos originalmente. T22 | `d5b66f26` |
| A233 · Cada aparelho repete consultas de detalhes já carregados na hora do galpão | Expedição | **CONFIRMADA** | P2 mantida · Consome a cota comum para dados repetidos. | `public/12-sync-init.js:522–528` e `public/05-bling-api.js:159–178,882–904`. Três telas com as mesmas cem vendas completas sem marca FLEX dispararam cem consultas de detalhe cada uma. O controle de ritmo pode espaçar as chamadas. T21 | `d5b66f26` |
| A234 · O histórico coloca um bipe aberto dentro de um lote vazio | Expedição | **CONFIRMADA** | P2 mantida · O histórico atribui uma entrega ao lote errado. | `public/10-dia-historico-calendario.js:564–577,603–622`. Um lote corrigido para zero às 13h e um bipe aberto às 12h45 renderizaram zero entregues e um pedido no mesmo lote. T21 | `d5b66f26` |
| A235 · O backup operacional perde os pedidos que acabaram de sair da lista | Expedição | **CONFIRMADA** | P2 mantida · A exportação não recompõe o histórico de saída. | `server.js:1662–1685,2194–2202,2572–2591`. Removi um pendente. A consulta reconheceu a saída, mas a projeção do backup não incluiu `pacotesSaidos`. Repor só essa exportação não basta. T22 | `d5b66f26` |
| A236 · Uma empresa nova exige adaptar o app de coleta e o destino das fotos | Expedição / Mover | **DECISÃO DOCUMENTADA** | P2 mantida · Limitação para uma segunda empresa, fora do escopo atual. | `lib/empresas/registro.js:41–46` e `contrato-empresas.json:439` do Mover reservam Expedição à Girassol. Em E, `public/01-constantes.js:15–17`, `server.js:965–966,1636–1644` e `public/10-dia-historico-calendario.js:168–179` fixam mapa, situação, disco e miniatura. Outra instalação exige separá-los. T24 | `d5b66f26` / `912a8ea2` |
| A237 · A confirmação de um lote pode dar baixa nas notas do lote seguinte | Shopee / Mover | **CONFIRMADA** | P1 mantida · Uma NF nova sai da fila sem comprovante de importação. | Em `modules/fbs-nf.js:620–632` e `server.js:209–216`, baixei A, gerei A+B e confirmei pelo nome antigo. O registrador marcou duas chaves e o estado ficou sem pendências. T27 | `50b4fd21` / `912a8ea2` |
| A238 · Busca curta substitui notas ainda pendentes | Shopee | **CONFIRMADA** | P1 mantida · Uma busca curta oculta uma pendência anterior. | Em `server.js:107–113` e `modules/fbs-nf.js:608–633,698–735`, rodei 30 dias com A e um dia com B. Sobrou apenas B no ZIP ativo. Diferente de A237, A continua sem baixa e pode reaparecer. T27 | `50b4fd21` |
| A239 · Falha no disco é confirmada como importação registrada | Shopee / Mover | **CONFIRMADA** | P1 mantida · O operador recebe êxito e pode repetir a importação. | Em `modules/fbs-nf.js:472–484,655–664` e `server.js:209–216`, simulei disco cheio ao salvar. A rota informou uma chave adicionada. A releitura contou zero. T27 | `50b4fd21` / `912a8ea2` |
| A240 · Um ZIP ilegível vira zero notas para a extensão | Shopee | **CONFIRMADA** | P1 mantida · Arquivo fiscal inválido parece uma fila em dia. | Em `modules/fbs-nf.js:338–356,668–679`, download inválido retornou sucesso sem nota nova. Em `server.js:168–190`, um ZIP pendente truncado na releitura passou de uma pendência a sucesso com `precisa=false`. T27 | `50b4fd21` |
| A241 · A loja recebe XML de outro emitente no lote de saída | Shopee | **CONFIRMADA** | P1 mantida · Documentos de emitentes diferentes chegam no lote de uma empresa. | Em `modules/fbs-nf.js:207–224,338–356,615–627`, fixei um emitente e forneci dois XMLs de saída com emissores distintos. Ambos entraram no ZIP. O envio ao ERP ficou fora do teste. T27 | `50b4fd21` |
| A242 · Dois XMLs de mesmo nome viram um só no pacote | Shopee | **CONFIRMADA** | P2 mantida · A perda exige nomes repetidos em origens distintas. | Em `modules/fbs-nf.js:341–362,624–627`, dois ZIPs, ambos com `a.xml` e documentos diferentes, deram duas saídas no resumo e uma no arquivo gerado com `adm-zip` 0.6.1. T27 | `50b4fd21` |
| A243 · O limite de cinco mil registros recria pendências antigas | Shopee | **CONFIRMADA** | P2 mantida · Reapresentar nota depende do volume na janela. | Em `modules/fbs-nf.js:479–484,610–613,655–665`, confirmei 5.001 chaves. Registrou 5.001 adicionadas e total 5.000. A releitura preservou as 5.000 últimas. Se a primeira voltar na janela, passa pelo filtro de novas. T27 | `50b4fd21` |
| A244 · O lote pode ultrapassar o limite que a extensão aceita | Shopee / Mover | **CONFIRMADA** | P2 mantida · A trava de tamanho é correta. O lote pode exigir divisão. | Em `modules/fbs-nf.js:359–362,620–627`, oito XMLs sintéticos que cabiam individualmente produziram lote acima de 3.000.000 bytes. Mover `toolbox-extensao/ct-nf.js:735–745` interrompe nesse limite antes do envio. T27 | `50b4fd21` / `912a8ea2` |
| A245 · A instrução de recuperação manda desligar um campo obrigatório desde outubro | Shopee | **CONFIRMADA** | P1 mantida · A orientação de contingência pode parar a importação. | Em `modules/fbs-nf.js:105–146,566–592`, após 30/10 e com CNPJ configurado, simulei recusa temporária. O aviso de prazo estava limpo, mas a mensagem ainda mandou desligar o campo exigido em `docs/shopee-fbs-mudancas-30-10-2026.md:5–13`. T27 | `50b4fd21` |
| A246 · Falhas de geração, consulta ou download aparecem como rodada limpa | Shopee / Mover | **CONFIRMADA** | P1 mantida · A rotina diária pode esconder falha parcial na busca. | Em `modules/fbs-nf.js:258–294,535–548,595–651`, com mais de um tipo de nota, uma tarefa entregue ocultou outra recusada. Consulta e download recusados também deram sucesso sem documento. `server.js:1666–1676` registra zero novas e Mover `toolbox-extensao/ct-nf.js:663–704` só confere o HTTP da busca. T27 | `50b4fd21` / `912a8ea2` |
| A247 · Raio-X declara que a nota está fora do Bling sem receber uma lista | Shopee | **CONFIRMADA** | P1 → P2 · Diagnóstico categórico pode induzir retrabalho, mas esta consulta é só de leitura. | Em `modules/fbs-raio-x.js:80–90,155–185`, forneci uma pendência real do ZIP de teste e resposta HTTP 200 com objeto vazio. A conclusão afirmou que havia nota fora do Bling. T27 | `50b4fd21` |
| A248 · A consulta por pedido esconde a segunda nota vinculada | Shopee | **CONFIRMADA** | P2 mantida · Com vários documentos, o vínculo exibido depende da sequência. | Em `modules/fbs-nf.js:374–389,462–469,635`, importei venda e entrada do mesmo pedido em rodadas separadas. Inverter a ordem trocou a única chave retornada. No mesmo lote as saídas vêm primeiro. `server.js:1570–1587` mostra até 200 no modo lista. T27 | `50b4fd21` |
| A249 · Falha de leitura pode apagar o histórico de vínculos ao gravar uma nota nova | Shopee | **CONFIRMADA** | P2 → P1 · A próxima gravação pode causar perda persistente de vínculos fiscais. | Em `modules/fbs-nf.js:370–398,447–459`, simulei EIO só na leitura de um mapa com dois vínculos e inseri um terceiro. A substituição atômica preservou apenas o novo. Reconstrução depende dos XMLs restantes. T27 | `50b4fd21` |
| A250 · Resposta desconhecida do importador libera a baixa do ZIP inteiro | Mover / Shopee | **CONFIRMADA** | P1 mantida · Resposta inconclusiva pode baixar o lote inteiro. | No Mover, `toolbox-extensao/tb-importacao.js:30–59` classificou “Serviço indisponível, tente novamente” com corpo presente e zero falhas. Com HTTP 200, `toolbox-extensao/ct-nf.js:627–638,747–757` permite registrar no `server.js:209–216` da Shopee. T16 | `912a8ea2` / `50b4fd21` |
| A251 · Nova loja Full herda a loja e a unidade da AMB na extensão | Mover / Shopee | **CONFIRMADA** | P1 → P2 · Afeta a expansão. Hoje só a AMB tem esses parâmetros cadastrados. | No Mover, `toolbox-extensao/tb-empresas.js:32–34` e `toolbox-extensao/ct-nf.js:451–463,616–622`, simulei uma loja nova sem mapeamento. O importador enviou os dois parâmetros da AMB ao cliente fictício. A aceitação pelo Bling é desconhecida. T16 | `912a8ea2` / `50b4fd21` |
| A252 · HTTP 503 pode registrar sucesso no envio da nota e na organização do envio | Shopee | **CONFIRMADA** | P1 mantida · As duas etapas podem encerrar sem confirmação. | Em `modules/shopee-api.js:20–41,165–169,327–337,511–514`, respondi 503 com objeto vazio ao envio da NF e ao despacho. `modules/sync-engine.js:43–50,89–96` registrou dois sucessos. A supressão por seis horas exige histórico ativo. T27 | `50b4fd21` |
| A253 · A checagem de prontidão libera o envio quando a consulta falha | Shopee | **CONFIRMADA** | P1 → P2 · Liberação local comprovada. A Shopee ainda decide se aceita o envio. | Em `modules/shopee-api.js:376–409`, recusa de detalhe retornou `pronto=true`. Forçando exceção no verificador em `modules/sync-engine.js:67–91`, a organização também foi chamada. É o caminho previsto para erro de consulta. T27 | `50b4fd21` |
| A254 · Cancelamento durante a validação da NF vira sucesso ou libera organização | Shopee | **CONFIRMADA** | P1 mantida · Um cancelado pode chegar à organização ou terminar como enviado. | Em `modules/shopee-api.js:411–442`, simulei `CANCELLED`. Sem pacote retornou já organizado. Com pacote pronto e organização falsa retornou pronto. `modules/sync-engine.js:77–91` aceita a primeira sinalização ou chama o envio na segunda. T27 | `50b4fd21` |
| A255 · Só o primeiro pacote decide a conclusão e recebe etiqueta | Shopee | **CONFIRMADA** | P1 mantida · Segundo volume pode ficar sem tratamento. | Em `modules/shopee-api.js:411–425,527–533,686–701`, dois pacotes com primeiro organizado e segundo pendente encerraram a verificação como organizada. O único download pediu o primeiro número. `server.js:943–957` devolve um documento. T27 | `50b4fd21` |
| A256 · A NF de um pedido Full com vínculo no Bling segue o fluxo de envio próprio | Shopee | **CONFIRMADA** | P1 → P2 · A tentativa exige um pedido Full com NF vinculada. | Em `modules/sync-engine.js:18–45`, simulei vínculo fiscal e classificador que indicaria Full. Foram zero consultas ao classificador, uma tentativa de envio e uma de organização. `modules/shopee-api.js:262–287,445–464` também lê pacotes sem pedi-los explicitamente. T27 | `50b4fd21` |
| A257 · Texto de duplicidade é aceito como prova de que a nota certa está no pedido | Shopee | **CONFIRMADA** | P1 mantida · Pode seguir com documento anterior divergente. | Em `modules/sync-engine.js:41–69`, uma resposta com “already” e prontidão positiva liberou a organização. `modules/shopee-api.js:385–396` não compara documentos. Já o reparo em `server.js:1504–1515` sinaliza recusa para intervenção. T27 | `50b4fd21` |
| A258 · Mesmo número de loja em dois pedidos do Bling seleciona o primeiro sem conferência | Shopee / Mover | **CONFIRMADA** | P1 mantida · O vínculo fiscal pode vir da cópia cancelada. | Em `modules/bling-api.js:101–123,148–170`, dois IDs com o mesmo número, um cancelado e um aberto. O motor leu o primeiro. Invertendo a lista, tanto a busca direta como a janela escolheram o outro. Mover `lib/checkout/cancelados-empresa.js:41–47` prevê multiplicidade. T27 | `50b4fd21` / `912a8ea2` |
| A259 · XML divergente dos dados da NF é encaminhado à Shopee | Shopee | **CONFIRMADA** | P1 mantida · Documento divergente pode sair do emissor local. | Em `modules/bling-api.js:251–289` e `modules/shopee-api.js:311–325`, o cadastro indicava A e o XML continha B. O envio fictício recebeu o conteúdo B com A no nome do arquivo. Sem conclusão sobre aceitação externa. T27 | `50b4fd21` |
| A260 · Etiqueta interrompida é entregue ao checkout como documento válido | Shopee / Mover | **CONFIRMADA** | P2 mantida · Conteúdo interrompido pode exigir nova impressão. | `modules/shopee-api.js:569–588,617–631` reconheceu ZPL sem fim com 203 e com 303 bytes. No Mover, `lib/checkout/ciclo-empresa.js:987–997` recusou o de 203 e gravou o de 303 como etiqueta presente. T27 | `50b4fd21` / `912a8ea2` |
| A261 · Busca do Bling interrompida no teto vira pedido inexistente | Shopee | **CONFIRMADA** | P2 mantida · O teto protege a cota. A pendência é distinguir cobertura incompleta. | Em `modules/bling-api.js:148–179`, dois ciclos encontrariam o alvo na 16ª página. Ambos encerraram na 15ª com retorno nulo. `modules/sync-engine.js:18–24` traduz esse valor em pedido não encontrado. T27 | `50b4fd21` |
| A262 · Pedido antigo que se torna pronto sai da recuperação automática | Shopee | **CONFIRMADA** | P2 mantida · Um pedido antigo pode ficar sem recuperação automática. A instrução de contingência está defasada. | `README.md:139–143` orienta POST manual para pedidos antigos e ainda informa três dias. Medi sete dias por criação em `modules/shopee-api.js:185–190,232–259` e `modules/sync-engine.js:142–164`. O pedido criado há oito dias fica fora mesmo se ficou pronto hoje. A ação manual em `server.js:1442–1451` passa limite de 12 páginas. T27 | `50b4fd21` |
| A263 · Observação do vendedor pode ser substituída se o campo faltar no detalhe | Shopee | **CONFIRMADA** | P2 mantida · Omissão do campo na resposta pode substituir a observação. | Em `server.js:485–496,509–522`, simulei o pedido correto sem a propriedade `note`. A escrita enviou só o texto novo e marcou êxito. Não se demonstrou que havia observação remota. T27 | `50b4fd21` |
| A264 · A margem pode receber o repasse de outra venda | Shopee / Mover | **CONFIRMADA** | P1 mantida · A comissão de outra venda pode contaminar a margem. | Em `server.js:1157–1179` pedi A, com detalhe de A e repasse de B de R$ 7. O resultado trouxe R$ 7 em A. Mover `lib/checkout/vendas-dia.js:362–369,389–434` recebe os valores já associados pelo número solicitado. T27 | `50b4fd21` / `912a8ea2` |
| A265 · Lista incompleta de vendas chega como completa, com valores inventados | Shopee / Mover | **CONFIRMADA** | P1 mantida · A venda provisória pode entrar com quantidade e valor incorretos. | Em `server.js:1060–1105`, dois listados, continuação sem cursor e só um detalhe incompleto produziram um pedido com total zero, uma unidade e `parcial=false`. Mover `lib/checkout/fase-direta.js:164–204` consome essa lista. T27 | `50b4fd21` / `912a8ea2` |
| A266 · Varredura de cancelados pode encerrar sem cobrir a janela | Shopee / Mover | **CONFIRMADA** | P1 mantida · Omissão de cancelamento pode manter venda no faturamento. | Em `modules/shopee-api.js:185–214,240–249`, 503 com objeto vazio e continuação sem cursor deram zero e um registro, sem aviso. No teto de 50 páginas o serviço avisou, mas Mover `lib/checkout/cancelados-empresa.js:31–40` lê só os números. T27 | `50b4fd21` / `912a8ea2` |
| A267 · Consulta recusada vira pedido inexistente ou retorno ainda em trânsito | Shopee / Devoluções | **CONFIRMADA** | P1 mantida · Consulta indisponível pode encerrar a busca física sem alerta. | Em `server.js:1246–1270,1722–1757,1813–1826`, recusa da API gerou “pedido não existe” e chegada falsa com êxito. O erro constava só nas etapas da segunda consulta. Devoluções `lib/shopee-proxy.js:123–138` não encontra o pedido nesse retorno. T27 | `50b4fd21` / `e60ff1b0` |
| A268 · Um índice parcial substitui o índice de rastreio válido | Shopee | **CONFIRMADA** | P1 mantida · Perda temporária de rastreios dificulta a triagem. | Em `server.js:788–820,831–869,1284–1296`, preparei índice com um rastreio e forcei atualização com listagens recusadas. O índice anterior foi substituído por zero cancelados. A consulta retornou sucesso e nenhuma correspondência. T27 | `50b4fd21` |
| A269 · Índice de insucesso usa outra data e outro teto para os mesmos cancelamentos | Shopee | **CONFIRMADA** | P2 mantida · A pesquisa de insucesso cobre menos pedidos que a lista fiscal. | Em `server.js:788–802,874–889`, simulei continuação e medi seis páginas por criação. No padrão de 60 dias, compra de 61 dias cancelada ontem fica de fora. `modules/shopee-api.js:185–214,232` usa atualização e até 50 páginas. T27 | `50b4fd21` |
| A270 · Consulta curta serve de resposta para pesquisa de 120 dias | Shopee | **CONFIRMADA** | P2 mantida · Alterar período pode reapresentar seleção anterior. | Em `server.js:1284–1293,1336–1339,1396–1398`, pesquisei um dia e depois 120. A lista fez uma consulta e reutilizou a resposta. O índice de rastreio também respondeu com um dia ao pedir 60. T27 | `50b4fd21` |
| A271 · A consulta individual ignora a segunda página e a lista coletiva também pode ser cortada | Shopee | **CONFIRMADA** | P2 mantida · Pedido em página posterior pode parecer sem devolução. | Em `server.js:1341–1368,1396–1404,1722–1745`, simulei continuação em todas as páginas da mesma fatia. A consulta individual parou na primeira sem indicar chegada. A coletiva retornou sete sem indicar o corte. T27 | `50b4fd21` |
| A272 · O detalhe ignora a devolução escolhida quando a venda tem mais de uma | Shopee | **CONFIRMADA** | P1 mantida · O operador pode receber o estado de outro retorno da venda. | Em `server.js:1742–1756,1762–1766,1813–1820`, solicitei explicitamente a segunda devolução. A primeira apareceu na lista pelo mesmo pedido e prevaleceu no ID e no estado de chegada. T27 | `50b4fd21` |
| A273 · Falha de entrega pode virar a data física de chegada ao estoque | Shopee | **CONFIRMADA** | P1 mantida · A data física apresentada pode ser a de uma tentativa frustrada. | Em `server.js:1762–1766,1773–1804,1813–1824`, detalhe com chegada já positiva e histórico só com “delivery failed” preencheram a data com a hora da falha. O texto determina a data, sem estabelecer sozinho que a peça chegou. T27 | `50b4fd21` |
| A274 · A devolução seleciona o SKU pai mesmo com variação identificada | Shopee / Mover | **CONFIRMADA** | P2 mantida · Variações que compartilham o cadastro pai ficam ambíguas. | Para o mesmo produto, o anúncio em `server.js:428–435` devolveu o SKU filho. O cancelado em `server.js:1238–1242` e a lista em `modules/shopee-devolucoes-detalhe.js:27–31` escolheram o pai. Mover `lib/shopee-devolucoes.js:58–61` prefere a variação. T27 | `50b4fd21` / `912a8ea2` |
| A275 · Uma loja lenta segura o cron e as operações manuais das três | Shopee | **CONFIRMADA** | P1 mantida · Uma loja atrasa a execução das demais no horário de coleta. | Em `modules/sync-engine.js:61–62,182–222`, dez vendas novas impuseram 320 segundos simulados de espera antes da segunda loja. Com ciclo pendente, o pedido manual de outra loja recebeu 409. `server.js:1442–1455,1627–1653` também pula o disparo concorrente. T27 | `50b4fd21` |
| A276 · O ciclo sem acesso aos pedidos prontos declara zero erros | Shopee | **CONFIRMADA** | P2 mantida · O resumo esconde falha de uma fonte, mas a próxima rodada tenta de novo. | Em `modules/sync-engine.js:145–169,211–212`, primeira lista vazia e erro 502 na segunda deram zero pedidos, zero erros e nenhum erro geral. Em `server.js:1627–1639`, a agenda não examina o resultado. T27 | `50b4fd21` |
| A277 · A espera local permite rajadas e ignora o prazo do Bling | Shopee | **CONFIRMADA** | P1 mantida · O modo local pode esgotar cota na ausência do coordenador. | Em `modules/bling-api.js:14–26,36–60,86–96`, após uma leitura, as cinco seguintes agendaram a mesma espera de 400 ms e saíram juntas no relógio controlado. Com 429 pedindo 120 segundos, o recuo local repetiu 1,2 segundo três vezes. T27 | `50b4fd21` |
| A278 · A deduplicação do Supabase ignora a empresa | Shopee | **CONFIRMADA** | P2 mantida · A colisão exige o mesmo número em empresas distintas e histórico ativo. | Em `modules/supabase-log.js:54–69,79–98`, o registro de sucesso da empresa X foi aceito para a consulta de Y no banco simulado. `server.js:1598–1608` também reuniu os dois eventos do mesmo minuto em um. Sem Supabase a sincronização não é pulada por esse critério. T27 | `50b4fd21` |
| A279 · Reinício perde a fila de correção de notas já postadas | Shopee | **CONFIRMADA** | P2 mantida · Uma interrupção deixa o lote de correção sem ponto de retomada. | Em `server.js:1489–1515,1520–1556`, pausei na quarta de cinco notas. A segunda loja enxergava as três trocas da primeira. Uma instância nova com o mesmo diretório mostrou zero no total. T27 | `50b4fd21` |
| A280 · Escritas podem ser repetidas automaticamente após perda de resposta | Shopee | **CONFIRMADA** | P2 mantida · O reenvio é localmente certo no caso testado. O efeito duplicado depende do fornecedor. | Em `modules/shopee-api.js:20–55,165–169,511–514`, após simular conexão encerrada na primeira organização, contei dois envios antes de nova leitura. Não houve operação real na Shopee. T27 | `50b4fd21` |
| A281 · Duas rotinas podem renovar a mesma conta em paralelo e perder continuidade | Shopee | **CONFIRMADA** | P2 mantida · Concorrência pode interromper a continuidade da integração. | Em `modules/shopee-api.js:136–141` e `modules/token-manager.js:69–74`, duas solicitações simultâneas encontraram o mesmo estado vencido e decidiram renovar duas vezes em cada cliente. Persistência e renovação substituídas por funções locais. O ensaio não mede indisponibilidade real. T27 | `50b4fd21` |
| A282 · O teste da rota de devoluções pode passar com a rota real quebrada | Shopee | **CONFIRMADA** | P2 mantida · O teste pode seguir verde com a rota principal sem receber consultas. | Em cópia temporária, retirei o encaminhamento de `server.js:442–455`. `test/rota-devolucoes-nao-duplica.test.js:22–39,50–79` passou no servidor local que ele próprio monta, sem executar o manipulador alterado. T27 | `50b4fd21` |
| A283 · Os testes do aviso de CNPJ exercitam cópias da decisão | Shopee | **CONFIRMADA** | P2 mantida · Os testes podem aprovar o desaparecimento do aviso. | Em cópia, fiz `modules/fbs-nf.js:107` sempre retornar aviso nulo. Ainda passaram `test/lembrete-cnpj-30-out.test.js:69–92,245–265` e `test/erro-nao-e-sem-full.test.js:24–46,64–79`, que combinam decisões copiadas e procura de texto. T27 | `50b4fd21` |
| A284 · O verificador pode aprovar sem executar o analisador de variáveis | Shopee | **CONFIRMADA** | P2 mantida · A verificação pode ficar verde sem executar o lint. | Em `scripts/verifica.js:30–41`, simulei a saída “npm error unavailable” depois de o shell descartar o código de erro. A etapa chamou a função de sucesso. A simulação isolou a decisão do verificador. T27 | `50b4fd21` |
| A285 · O modo de testes ainda inicia a atualização de rastreios | Shopee | **CONFIRMADA** | P2 mantida · Um teste prolongado pode disparar trabalho de fundo. | Em `server.js:874–889,1645–1653,1665–1667`, com `PULAR_CRON=1`, capturei dois agendamentos de rastreio, aos 15 segundos e a cada 25 minutos. Disparei ambos com cliente simulado e houve consulta. O ensaio breve do verificador normalmente termina antes. T27 | `50b4fd21` |
| A286 · A quantidade corrigida pelo administrador é ignorada ao recuperar uma peça | Devoluções | **CONFIRMADA** | P1 mantida · O estoque recebe a quantidade anterior à correção. | `amb-devolucoes/public-AMB/js-AMB/defeitos-ficha.js:1949–1955` envia só ação e quantidade. Em `lib/defeitos-ciclo.js:1550–1557,1605–1610`, trocar cinco por duas sem reenviar o SKU resultou em cinco no POST simulado. T29 | `e60ff1b0` |
| A287 · Uma falha incerta repete a entrada de estoque como se fosse limite de cota | Devoluções | **CONFIRMADA** | P1 mantida · Uma confirmação incerta permite repetir a entrada. | `lib/defeitos-ciclo.js:196–213,224–228`. Simulei 503 com “Falha na requisição” seguido de êxito. O trecho “requisi” bastou para enviar duas vezes a mesma entrada dentro de uma autorização. T29 | `e60ff1b0` |
| A288 · Falha na busca de SKU numérico desvia a recuperação para outro produto | Devoluções | **CONFIRMADA** | P1 mantida · A peça pode ir ao saldo de outro cadastro. | `lib/defeitos-ciclo.js:112–140,171–176`. Após 503 na busca do SKU numérico, o filtro de GTIN devolveu só B com outro código de barras. A autorização enviou o ID de B. T29 | `e60ff1b0` |
| A289 · Duas solicitações para a mesma recuperação podem gerar duas entradas | Devoluções | **CONFIRMADA** | P1 mantida · A proteção por pedido não cobre a duplicação da mesma solicitação. | `lib/defeitos-ciclo.js:1246–1266,1565–1576,1605–1610`. Duas solicitações iguais e duas aprovações distintas produziram dois POSTs simulados. Repetir apenas a aprovação do mesmo pedido tem proteção. T29 | `e60ff1b0` |
| A290 · Recuperar parte de uma ficha encerra todas as unidades dela | Devoluções | **CONFIRMADA** | P1 mantida · Peças ainda avariadas podem sair da lista ativa. | `lib/defeitos-ciclo.js:777–785,914,1636–1675`. Autorizar uma unidade de três mudou a ficha para recuperada sem baixar a quantidade original. A consulta posterior classifica pelo ID. T29 | `e60ff1b0` |
| A291 · O conserto pode terminar sem registrar de onde veio a peça | Devoluções | **CONFIRMADA** | P1 mantida · O histórico do doador pode ficar incorreto mesmo com o conserto registrado. | `lib/defeitos-ciclo.js:1268–1285`. Simulei recusa na segunda de duas retiradas. O pedido teve sucesso, com apenas uma retirada aceita. `server.js:4748–4762` também ignora erro da gravação auxiliar. T29 | `e60ff1b0` |
| A292 · A consulta de doadores nunca preenche o bloco de conserto na AMB e na Girassol | Devoluções | **CONFIRMADA** | P1 mantida · O operador da fábrica não consegue selecionar o doador pelo fluxo previsto. | `amb-devolucoes/lib-AMB/compat-AMB.js:1429–1430` entrega `unidades` de `amb-devolucoes/lib-AMB/supabase-AMB.js:973–984`. Em `public/js/triagem.js:582–585`, um doador nesse formato deixou o bloco vazio. A GOOD fornece `itens`. T29 | `e60ff1b0` |
| A293 · Uma consulta atrasada pode substituir o doador do pacote atual | Devoluções | **CONFIRMADA** | P2 mantida · A divergência exige troca rápida de pacote e resposta invertida. | `public/js/triagem.js:419–444,574–608,676–686`. Respondi B e depois A. A última resposta substituiu a lista por A mesmo com B aberto. O envio lê o doador dessa lista. T29 | `e60ff1b0` |
| A294 · O FULL pode vincular automaticamente uma NF cujo XML indica outra venda | Devoluções | **CONFIRMADA** | P1 mantida · É possível vincular documento de outra venda. | `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:429–452,478–501`. Duas NFs de mesmo SKU e valor, com XML de outra venda, empataram com cinco pontos. A rota vinculou a primeira. T29 | `e60ff1b0` |
| A295 · Busca FULL incompleta ainda aceita candidata fraca ou declara ausência | Devoluções | **CONFIRMADA** | P1 mantida · A busca pode terminar sem comparar a referência correta. | `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:371–383,440–450,457–465,490–524`. Simulei 16 candidatas e XML indisponível nas 15 primeiras. A primeira foi aceita mesmo com a referência correta fora do corte. Lista ausente também vira fim normal. T29 | `e60ff1b0` |
| A296 · O gerador perde a chave da venda no recurso à busca por número | Devoluções | **CONFIRMADA** | P1 mantida · Outra série pode fornecer a NF enviada ao gerador. | `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:1976–2009` e `lib/bling-buscas.js:267–269,302–317`. A busca por chave falhou. Com duas séries de mesmo número, o resolvedor retornou o ID mais recente da série diferente. A tela o usa em `amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js:543–565`. T29 | `e60ff1b0` |
| A297 · A mesma NF pode comandar dois lançamentos de estoque em cartões irmãos | Devoluções | **CONFIRMADA** | P1 mantida · Dois cartões podem pedir o lançamento integral da mesma NF. | `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:494–501,633–654`. O mesmo documento vinculado aos dois cartões gerou dois POSTs ao mesmo depósito na simulação. A reserva é por cartão. A aplicação de ambos no ERP não foi medida. T29 | `e60ff1b0` |
| A298 · Registro tardio pode apagar um vínculo mais recente ou confirmar um cartão ausente | Devoluções | **CONFIRMADA** | P1 mantida · Uma confirmação atrasada pode substituir o vínculo mais novo. | `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:2152–2176`. Na rota compartilhada usada pela GOOD, substituí a NF conciliada e obtive sucesso também para ID ausente no banco simulado. A fábrica devolve falha no corpo em `amb-devolucoes/lib-AMB/supabase-AMB.js:1051–1060`. T29 | `e60ff1b0` |
| A299 · A esteira declara o cartão concluído quando o servidor recusou a baixa | Devoluções | **CONFIRMADA** | P2 mantida · A baixa permanece conferível no painel, mas o resumo pode afirmar conclusão. | `amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js:212–216,239–264`. Um 500 simulado foi ignorado por `concluirQuieto`. O chamador segue para a mensagem de conclusão quando a opção de manter aberto está desligada. T29 | `e60ff1b0` |
| A300 · A busca de reparo da GOOD descarta a nota que o próprio cliente encontrou | Devoluções | **CONFIRMADA** | P2 mantida · O reparo automático pode falhar mesmo havendo outro caminho para localizar a nota. | `server.js:5856–5868,5918–5945` passa série como data e lê `nf` ou `data`. Na consulta direta de `lib/bling-buscas.js:228–230,308–317`, obtive a nota em `match`. A rota de reparo classificou o único resultado exato como não encontrado. T29 | `e60ff1b0` |
| A301 · Uma caixa dividida é anunciada como duas caixas recebidas | Devoluções | **CONFIRMADA** | P1 mantida · A tela pode dar por completa uma entrega parcial. | `lib/devolucao-parcial.js:81–115,138–150`. Um único grupo com dois cartões e duas caixas esperadas resultou em “completo”. O contador usou o número de linhas. A regra de `docs/TRIAGEM-DUPLICADA.md:93–104` considera o par uma triagem. T29 | `e60ff1b0` |
| A302 · Dois produtos com defeito viram uma ficha e uma etiqueta do primeiro SKU | Devoluções | **CONFIRMADA** | P1 mantida · A identificação física dos defeitos pode atribuir peças ao SKU errado. | `lib/triagem-dividida.js:59–77` montou A × 2 na linha de defeito para uma A e uma B avariadas. A lista interna manteve ambas. A etiqueta em `public/js/triagem.js:732–748` e a ficha em `lib/defeitos-ciclo.js:914,961` usam o resumo. T29, T30 | `e60ff1b0` |
| A303 · Concluir na AMB e Girassol faz o defeito desaparecer da consulta e do indicador | Devoluções | **CONFIRMADA** | P1 mantida · A conclusão administrativa altera o indicador e a seleção dos defeitos. | `amb-devolucoes/lib-AMB/supabase-AMB.js:224–229,599–609` e `lib/rotas-relatorios.js:189–196,239–243`. O grupo com tipo genérico e status concluído perdeu o problema no relatório simulado. A consulta exige o tipo problema após concluir. T29 | `e60ff1b0` |
| A304 · A resposta perdida pode duplicar a divisão ou confirmar uma divisão diferente | Devoluções | **CONFIRMADA** | P1 mantida · O reenvio da mesma operação viola a garantia escrita. Nova triagem deliberada continua permitida. | `docs/TRIAGEM-DUPLICADA.md:7–15,93–104`. Testei `server.js:4012–4030,4071` e `amb-devolucoes/lib-AMB/compat-AMB.js:1316–1329`. Mesma chave em duas chamadas deu duas linhas em uma instância e quatro em duas instâncias com banco simulado comum. Uma só parte persistida bastou para o reenvio retornar sucesso. T29, T30, T31 | `e60ff1b0` |
| A305 · A disponibilidade da divisão chega depois do envio | Devoluções | **CONFIRMADA** | P1 mantida · O envio antecipado pode deixar peças sem condição declarada. | `public/js/triagem.js:442–465,482–519,540–543,711–723`. Mantive a consulta de disponibilidade pendente. Ao enviar como administrador sem fotos, três peças bipadas seguiram para a rota comum, com uma declarada defeituosa. T29 | `e60ff1b0` |
| A306 · A aprovação sem bipagem pode liberar a NF inteira com recebimento desconhecido | Devoluções | **CONFIRMADA** | P1 mantida · Sem registro de parcial, o lote pode incluir nota por todas as peças da venda. | `docs/ITENS-DEVOLVIDOS.md:22–28` admite ausência de bipe. Para três vendidas e uma defeituosa, `amb-devolucoes/public-AMB/painel-AMB.html:1485–1517` deu zero faltas. Com NF fora do Full, `amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js:139–151` incluiu só o card sem marca de parcial ou grupo. Sem emissão. T29, T30 | `e60ff1b0` |
| A307 · Um EAN compartilhado aceita o primeiro SKU da nota | Devoluções | **CONFIRMADA** | P1 mantida · O bipe pode identificar o item errado dentro da mesma nota. | `public/js/bipagem.js:125–151,225–239`. A e B tinham o mesmo EAN. Um bipe consumiu A pela ordem da lista. `CLAUDE.md:168–174` alerta explicitamente que o EAN pode repetir. T29 | `e60ff1b0` |
| A308 · O contrato de guarda ainda não permite reconciliar quatro destinos e quantidade recebida | Devoluções / Mover | **DECISÃO DOCUMENTADA** | P1 → P2 · Lacuna prevista para 06 e 07. Antes de automatizar a guarda, o controle manual continua essencial. | No Mover, `docs/NORTE-WMS.md:20` atribui a condição a quem guarda e `docs/NORTE-2026-12.md:40–41,81` deixa a integração pendente. Devoluções prevê dois destinos em `docs/ITENS-DEVOLVIDOS.md:35–49` e `docs/ROTEIRO-LIQUIDACAO-2026-11.md:209`. Em `lib/triagem-dividida.js:38–54`, cinco recebidas e duas boas viraram três defeituosas, sem destinos de espera ou divergência. `server.js:4071–4085` grava o par sem emitir tarefa de guarda. T29 · Pergunta 5 | `e60ff1b0` / `912a8ea2` |
| A309 · O painel da fábrica mostra fila vazia quando o Supabase falha | Devoluções | **CONFIRMADA** | P1 mantida · O funcionário pode encerrar a fila vendo zero sem que a consulta tenha funcionado. | `amb-devolucoes/lib-AMB/supabase-AMB.js:1025–1037` e `amb-devolucoes/lib-AMB/compat-AMB.js:1620–1626,1653–1661`. Recusei a consulta no banco simulado. O painel recebeu sucesso com total zero. T29 | `e60ff1b0` |
| A310 · Pendências antigas desaparecem da fila fiscal e do vínculo automático | Devoluções | **CONFIRMADA** | P1 mantida · Pendências antigas podem ficar fora do trabalho e do vínculo fiscal. | `amb-devolucoes/lib-AMB/supabase-AMB.js:1025–1035` retornou total 80 com 81 problemas. `server.js:4411–4415,4451–4456` filtra a GOOD após limitar mil linhas. `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:2250–2265` limita a 500 antes de separar os candidatos FULL. T29, T30 | `e60ff1b0` |
| A311 · A GOOD pode contar uma caixa capturada por outra empresa | Devoluções | **CONFIRMADA** | P2 mantida · Há corte de cobertura. A colisão entre empresas foi artificial. | Em `server.js:4435–4442` o pedido 301 ficou sem cruzamento. Com o mesmo número em duas lojas, `lib/devolucao-parcial.js:239–242,317–318` deu duas caixas sem quantidade e uma com o teto de uma unidade. `docs/ROTEIRO-LIQUIDACAO-2026-11.md:199` indica que pedidos ML não repetem entre contas. T29, T30 | `e60ff1b0` |
| A312 · O relatório reclassifica uma devolução com defeito ao filtrar por aprovadas | Devoluções | **CONFIRMADA** | P1 → P2 · Muda o indicador filtrado, sem evidência de alteração física do estoque. | `lib/rotas-relatorios.js:148–156,235–243`. Sem filtro o grupo teve um problema. Selecionar aprovadas suprimiu a irmã antes de agrupar e o mesmo grupo passou a uma devolução inteiramente aprovada no cartão. T29 | `e60ff1b0` |
| A313 · Filtro por produto perde o segundo SKU e a planilha atribui o total ao primeiro | Devoluções | **CONFIRMADA** | P1 mantida · A consulta das devoluções por SKU e a composição da planilha podem divergir. | `lib/rotas-relatorios.js:157–159,298–312`. O conjunto contendo A e B somou R$ 40, mas a busca por B retornou zero. Em `public/admin/relatorios.js:493–503`, a planilha simulada atribuiu A e B avariados a A × 2 por R$ 30. T29 | `e60ff1b0` |
| A314 · Um novo registro entre páginas repete quantidade e valor | Devoluções | **CONFIRMADA** | P2 mantida · A divergência depende de uma inclusão enquanto a consulta avança. | `lib/ler-tudo.js:14–23` e `lib/rotas-relatorios.js:116–117,328–355`. Na página de duas linhas, inseri um item no início após a primeira leitura. A repetição da linha de R$ 10 elevou o valor de R$ 40 a R$ 50. T29 | `e60ff1b0` |
| A315 · Devolução de canal desconhecido entra na conta do Mercado Livre | Devoluções | **CONFIRMADA** | P2 mantida · O canal é atribuído sem confirmação e pode alterar o comparativo entre plataformas. | `lib/marketplace-exibido.js:44–48,57–69` e `lib/rotas-relatorios.js:212–216,404–411`. Grupo sem canal e pedido de formato desconhecido apareceu em Mercado Livre. O comentário registra o padrão histórico. T29 | `e60ff1b0` |
| A316 · A planilha pode exibir dia diferente do intervalo de São Paulo | Devoluções | **CONFIRMADA** | P2 mantida · O recorte do servidor está correto. A data exibida e a duração sugerida ainda divergem. | `public/admin/relatorios.js:29–38,51–57,493–504`. Em UTC, simulei 01/01/2027 às 02h30. O filtro sugeriu 01 a 31/12 e a função da planilha mostrou 01/01 para um evento de 31/12 em São Paulo. T29 | `e60ff1b0` |
| A317 · Estorno sem retorno aumenta a contagem de peças aprovadas | Devoluções | **CONFIRMADA** | P1 → P2 · O problema está na leitura física do indicador. Não houve movimento de estoque na prova. | `amb-devolucoes/lib-AMB/sem-retorno-AMB.js:63–78` cria o cartão fiscal. Com a marca de estorno, `lib/devolucao-parcial.js:70–81` contou zero caixas e `lib/rotas-relatorios.js:312,351–353,425–426` incluiu três unidades aprovadas. T29 | `e60ff1b0` |
| A318 · O vigia de FULL no navegador não reconhece os botões que procura | Devoluções | **CONFIRMADA** | P2 mantida · O automatismo do navegador falha. A ação manual e o servidor continuam disponíveis. | Em `amb-devolucoes/public-AMB/painel-AMB.html:1027,1080,1164,2323–2345` simulei os três botões. O ID entre aspas não casou com o padrão que espera dígito após o parêntese. Zero consultas mesmo com a tela em foco. T29 | `e60ff1b0` |
| A319 · A divergência de uma nota com vários produtos aponta sempre para a primeira linha esperada | Devoluções | **CONFIRMADA** | P2 mantida · O erro de atribuição exige nota mista. O relatório sinaliza valor aproximado. | `public/js/triagem.js:261–266,315,801–809,991–999`. Na venda de A por R$ 10 e B por R$ 100 sem bipe, o preparo tomou A e R$ 10. Devolvi C no lugar de B. `lib/rotas-relatorios.js:298–312` manteve os R$ 10 da primeira linha como aproximação. T29 | `e60ff1b0` |
| A320 · A ficha da GOOD usa identificadores incompatíveis com as tabelas de apoio | Devoluções | **CONFIRMADA** | P1 mantida · A GOOD perdeu registros auxiliares no esquema versionado. Um conserto ainda pode pular a retirada. | `sql/schema-producao-2026-11-20.json:5,20,50,90`, `server.js:4698,4749` e `lib/defeitos-ciclo.js:948–955,1005–1011`. UUID em referências inteiras deu 500 em comentário, retirada e recuperação. A ficha retornou 200 com quatro leituras recusadas. AMB e Girassol passaram. T29, T30, T31 · Pergunta 6 | `e60ff1b0` |
| A321 · O registro de estorno sem retorno da GOOD omite um campo obrigatório | Devoluções | **CONFIRMADA** | P1 mantida · O esquema versionado impede registrar o estorno novo da GOOD. | `server.js:7824–7875`, `sql/schema-producao-2026-11-20.json:50,55,65`. Estorno inédito sem `shipment_id` deu 500 por valor nulo proibido no PostgreSQL local. AMB e Girassol retornaram 200. T29, T31 · Pergunta 7 | `e60ff1b0` |
| A322 · A quarta empresa ainda exige editar dois códigos e conferir contratos manualmente | Devoluções / Mover | **DECISÃO DOCUMENTADA** | P2 mantida · A etapa manual faz parte do embarque escrito. Continua sendo trabalho para automatizar uma quarta empresa. | `docs/PLUGAR-EMPRESA-NOVA.md:270–287` requer ficha e extensão. Adicionar só o contrato não ativou a quarta empresa em `lib/empresas.js:686–704`. `scripts/nova-empresa.js:239–246,297–301` lista os complementos, incluindo a Toolbox do Mover. T32 | `e60ff1b0` / `912a8ea2` |
| A323 · Os testes de paridade aceitam contratos incompatíveis entre a GOOD e a fábrica | Devoluções | **CONFIRMADA** | P2 mantida · O teste de presença de rota é útil, mas não assegura compatibilidade das respostas. | `test/tela-unica-contrato-api.test.js:127–138` passou apesar do caso A292. `test/triagem-dividida.test.js:143–150` cobre a contagem inicial, sem verificar o relatório após a conclusão de A303. T33 | `e60ff1b0` |
| A324 · A Toolbox remove um registro pendente mesmo quando a empresa informa falha | Mover / Devoluções | **CONFIRMADA** | P1 mantida · A pendência desaparece sem confirmação do vínculo fiscal. | No Mover, `toolbox-extensao/bg-devolucoes.js:509–515,1069–1079` descartou o item com HTTP 200 e corpo negativo. Com 500 o conservou. Devoluções permite o primeiro resultado em `amb-devolucoes/app-AMB.js:1365–1374` e `amb-devolucoes/lib-AMB/supabase-AMB.js:1051–1060`. T17 | `912a8ea2` / `e60ff1b0` |
| A325 · A fila da extensão descarta vínculos fiscais ainda pendentes | Mover | **CONFIRMADA** | P1 mantida · Perda da pendência pode esconder NF ainda sem vínculo. | `toolbox-extensao/bg-devolucoes.js:107–125,1063–1079`. A 31ª inclusão expulsou a primeira. Após simular leitura falha, restou somente o novo item. A expiração em sete dias é prevista. O descarte no erro de leitura independe dela. T17 | `912a8ea2` |
| A326 · A Toolbox aceita dados de devolução sem comprovar a NF original | Mover | **CONFIRMADA** | P2 mantida · A resposta inconsistente é condicional. O preparo aceitou outro ID sem envio real. | `toolbox-extensao/bg-devolucoes.js:751–754,845–854,904–926`. Consultei A no cenário simulado, forneci dados de B sem informação de devolução existente e os parâmetros de gravação indicaram B. Com duplicidade declarada a função recusou. T17 | `912a8ea2` |
| A327 · Atualizar a lista durante a consulta repete a leitura de uma retirada já resolvida | Devoluções | **CONFIRMADA** | P2 mantida · A corrida gasta cota do Full, sem evidência de movimentação de estoque. | `amb-devolucoes/lib-AMB/ml-returns-AMB.js:678–683,748–762` retira o identificador antes da resposta. `test/retiro-lista-completa.test.js:188–208` passou isolado. Com nova leitura durante a revisão de F, a contagem foi de uma a duas e apenas essa asserção falhou. T34 | `e60ff1b0` |
| A328 · O cadastro em preparação pode impedir a próxima inicialização do Mover | Mover / Devoluções | **CONFIRMADA** | P1 mantida · Um cadastro em preparação pode impedir o carregamento fiscal de todas as lojas. | Devoluções `scripts/nova-empresa.js:192–193` desativa só nesse serviço. No Mover `lib/empresas/registro.js:201–209` e `config/empresas.js:105–113`, sem filtro, cinco selecionadas e montagem interrompida por falta de canais das novas. Com `SKIP_EMPRESAS` carregaram as três antigas. A recusa da montagem está em `lib/fiscal/montar-empresa.js:78–95`. T18 | `912a8ea2` / `e60ff1b0` |
| A329 · O gerador aceita como nova empresa um apelido reservado por outra | Devoluções / Mover | **CONFIRMADA** | P2 mantida · Um identificador aceito na origem impede carregar o contrato espelhado. | Devoluções `scripts/nova-empresa.js:66–98` aceitou `amb` e `gimpo` com sufixo livre. O Mover recusou cada contrato por colisão com apelido em `lib/empresas/registro.js:101–104`. T18 | `e60ff1b0` / `912a8ea2` |
| A330 · A coleta diária de cancelados pode pular a empresa recém-montada ou repetir AMB | Mover | **CONFIRMADA** | P2 mantida · A agenda pode omitir a nova loja ou chamar duas vezes a mesma identidade. | `lib/empresas.js:60–73` e `index.js:607–616`. A simulação chamou só as três históricas por padrão. Com `amb,ambtotal` enviou os dois nomes ao coletor, e excluir `amb` retirou ambos. Isso prova a duplicação de chamadas ao módulo, sem demonstrar duas leituras remotas bem-sucedidas. T18 | `912a8ea2` |
| A331 · A capacidade de checkout declara um caminho que o embarque fiscal não instala | Mover | **CONFIRMADA** | P2 mantida · O fiscal funciona antes de haver checkout para a nova loja. | `lib/checkout/config-empresa.js:162–179` e `config/empresas.js:48–66,109–114`. A montagem aceitou Aurora, o configurador retornou `aurora-checkout-offline` e não havia aplicação correspondente. Limitação já listada em `docs/embarque-empresa-nova.md:122–124`. T18 | `912a8ea2` |
| A332 · O painel exige um segundo cadastro mesmo com capacidades no contrato | Mover | **CONFIRMADA** | P2 mantida · A abertura do painel depende de um segundo cadastro. | `lib/checkout/painel/empresas.js:44–58`. Com o contrato válido de Aurora, `painelDaEmpresa` lançou erro por ausência de perfil. O painel comum já existe (`docs/NORTE-2026-11.md:56`), o perfil ainda é exigido antes das capacidades. T18 | `912a8ea2` |
| A333 · O embarque do histórico exige pasta de integração e canal inaplicável | Mover / Devoluções | **CONFIRMADA** | P2 mantida · O embarque normal do histórico pode parar por canal inaplicável. | Devoluções `scripts/nova-empresa.js:179–182` gerou TikTok como `nao_se_aplica`. Sem a nova loja nas variáveis, a conferência do Mover apontou TikTok e Bling ausentes em `lib/embarcar-empresa.js:38–54,66`. O gestor fiscal dinâmico não fornece a pasta exigida ali. T18 | `912a8ea2` / `e60ff1b0` |
| A334 · Duas empresas adicionais recebem o mesmo minuto de emissão | Mover | **CONFIRMADA** | P3 mantida · A coincidência dos horários está provada. O impacto na cota é desconhecido. | `config/empresas.js:111–113` e `lib/fiscal/montar-empresa.js:36–38,129–136`. Com 0, 2 e 4 ocupados, as duas lojas geradas receberam os minutos 1, 11, 21, 31, 41 e 51 porque a primeira nova ficou fora da lista de ocupados da segunda. T18 | `912a8ea2` |
| A335 · O painel fiscal de embarque mostra sempre as três empresas históricas | Mover | **CONFIRMADA** | P2 mantida · O painel de embarque pode mostrar uma loja desativada e omitir a nova. | `index.js:353–374`. Com Girassol, GOOD e Aurora ativas, a lista que alimenta HTML e JSON manteve AMB, GOOD e Girassol. Testei a seleção comum aos dois formatos. T18 | `912a8ea2` |
| A336 · Habilitar Full na loja Shopee ainda pode deixá-la fora da coleta | Shopee | **CONFIRMADA** | P2 mantida · A coleta automática de notas de uma segunda loja depende de configuração adicional. | Shopee `server.js:1662–1669` e `modules/lojas.js:30–38`. Com AMB e GOOD marcadas com Full, a agenda chamou só AMB. Com `FBS_NF_LOJAS=amb,good` chamou ambas. A orientação em `docs/shopee-fbs-mudancas-30-10-2026.md:46–55` omite a lista. T28 | `50b4fd21` |
| A337 · Uma segunda Expedição exigiria separar mapas, filas e leituras | Expedição | **MESMA CAUSA DE A236** | P2 mantida · É a mesma limitação de expansão por empresa da A236. | Expedição `server.js:398,1031,1051–1085`, `public/03-storage-helpers-som.js:23` e `public/12-sync-init.js:393`. Trocar a conta de ritmo com o mesmo disco e origem simulados conservou fila e bipe. Em armazenamentos separados ambos vieram vazios. Não há prova de mistura na operação atual da Girassol. T24 | `d5b66f26` |
| A338 · A sincronização de imagens repete o processamento para AMB e GOOD | Mover | **CONFIRMADA** | P2 → P3 · A duplicação encarece manutenção. O teste não mostrou divergência de resultado. | `amb-drive-imagens/index.js:186–205` e `good-drive-imagens/index.js:186–205`. Com seis SKUs e falha no segundo, os dois laços em lotes de cinco registraram o erro e concluíram o sexto. Os clientes das lojas devem continuar separados. T18 | `912a8ea2` |
| A339 · A verificação contra cópias ainda tolera pares que já desapareceram | Devoluções | **CONFIRMADA** | P3 mantida · Um teste de prevenção pode deixar uma cópia antiga reaparecer. | Devoluções `test/sem-copia-entre-empresas.test.js:37–47,80–93`. Só Bling e ML formam pares hoje, para 20 nomes tolerados. Acrescentar virtualmente `lib/shopee.js` ao lado de `shopee-AMB.js` não acusou nova cópia. T18, T35 | `e60ff1b0` |
| A340 · O teste das 600 listas oscila com a carga da máquina | Mover | **CONFIRMADA** | P2 mantida · O limite de tempo torna o resultado sensível à carga. | `scripts/teste-galpao-carrinho-colocar.js:251–269`. Com 600 listas guardadas houve 0/10 falhas isoladas, 0/10 em duplas e 0/12 em trios. Em trios limitados a um núcleo falharam 21 de 24. O conteúdo passou e a primeira medição excedeu o limite de 2 s, chegando a 4.297 ms. T19 | `912a8ea2` |
| A341 · O executor perde o motivo da falha | Mover | **CONFIRMADA** | P2 mantida · Diagnóstico insuficiente dificulta corrigir testes instáveis. | `scripts/verifica-bateria.js:18–30,41–49`. O processo local gravou um motivo seguido de 500 caracteres e saiu com erro. O executor marcou falha com os últimos 300 caracteres, sem o motivo. T01 | `912a8ea2` |
| A342 · O verificador central não compila todos os scripts de tela na etapa de HTML | Mover | **CONFIRMADA** | P2 mantida · A cobertura do verificador depende do lint separado. | `scripts/verifica.js:39–49,58–79`. As etapas 1 e 2 passaram com uma página avulsa inválida e um bloco curto inválido com atributo em painel conhecido. Na contraprova, o ESLint do projeto detectou o erro sintático do bloco avulso via entrada padrão. T01 | `912a8ea2` |
| A343 · Três arquivos excedem a referência de três mil linhas do Mover | Mover | **CONFIRMADA** | P2 mantida · A extensão dos arquivos afeta manutenção. Não demonstra quebra funcional. | `CLAUDE.md:64–78` recomenda 3 mil linhas. Contei `lib/checkout/painel/dashboard.html:1–4478`, `lib/checkout/painel/localizacao.html:1–3155` e `toolbox-extensao/ct-esteira.js:1–3537`. O dashboard ganhou oito linhas desde o parecer. T01 | `912a8ea2` |
| A344 · Duas funções da esteira não têm outra ocorrência pelo nome | Mover | **CONFIRMADA** | P3 mantida · Indício de código ocioso de baixo impacto. | `toolbox-extensao/ct-esteira.js:19,352–359,693–770,3537`. `fmtPrecoBr` e `baixarCategorias` têm uma ocorrência cada na declaração em escopo local. Não identifiquei ligação nas mensagens da extensão. Sem execução completa em navegador. T01 | `912a8ea2` |
| A345 · O lint da ferramenta de rotas deixa uma supressão sem efeito | Mover | **CONFIRMADA** | P3 mantida · O aviso é de manutenção e não bloqueia o fluxo atual. | `scripts/_rotas-operacao-ligacao.js:69`. Rodei o ESLint 9.39.5 de `.github/workflows/orfaos.yml:19–27` em cópia temporária. Zero erros e um aviso de supressão inútil de `no-new-func`. O controle das 16 telas passou. T20 | `912a8ea2` |
| A346 · O teste espera em dez segundos uma retirada que o código deixa para a próxima rodada | Expedição | **CONFIRMADA** | P2 mantida · Instabilidade do teste e atraso de limpeza. O veto ao envio funcionou. | `test/lote-fechado-copia-velha.test.js:215–222` exige a remoção em 10 s. `server.js:1276–1280,1319–1333,1365–1392,2395–2401` retém o item até nova rodada. Falhou em 2/20. Controle com 9814 deu zero PATCH, situação 24 e fila vazia após novo ciclo. T22, T25, T26 | `d5b66f26` |
| A347 · O teste em dois navegadores leva um pacote de um cenário ao seguinte | Expedição | **CONFIRMADA** | P2 mantida · O efeito apareceu apenas ao controlar a ordem do sincronismo nesta versão. | O teste fecha a coleta anterior em `test/navegador/dois-aparelhos.js:156–189,197–207`. Outra cópia pode devolver 5002. Nenhuma falha espontânea em 20 rodadas completas. Ao sincronizar C antes de abrir F, saíram 5002, 5012 e 5013. Com retirada explícita, só 5012 e 5013. A retirada de 5011 foi respeitada. T25, T26 | `d5b66f26` |
| A348 · O exercício em navegador depende de uma ferramenta que a instalação comum não traz | Expedição | **CONFIRMADA** | P3 mantida · Instalação comum reduz a cobertura e exibe o aviso. | `package.json:5–16`, `test/roda-testes.js:9–23`. Sem Playwright contei 8 aprovados, 1 pulado e saída 0. Com a dependência, os 9 foram executados nas 20 rodadas. T25 | `d5b66f26` |
| A349 · Um teste de cruzamento continua verde quando o servidor omite NFs em trânsito | Devoluções | **CONFIRMADA** | P2 mantida · O teste mantém uma segunda versão da regra e perde regressão. | `server.js:570–591` e `test/cruzamento-espreita-fonte-unica.test.js:31–85`. Em memória, removi o conteúdo de trânsito preservando a leitura do campo. O servidor calculou zero em vez de uma NF. O teste da cópia continuou passando. T32, T34 | `e60ff1b0` |
| A350 · A classificação dos motivos continua duplicada entre GOOD e a fábrica | Devoluções | **CONFIRMADA** | P2 mantida · Há manutenção em duplicidade. Os resultados testados coincidiram. | As funções de `server.js:5747–5796` e `amb-devolucoes/lib-AMB/admin-helpers-AMB.js:22–71` são idênticas nas 50 linhas. Comparei também as saídas com pedido ausente, vazio e com reclamação. T32 | `e60ff1b0` |
| A351 · O verificador das telas usa lista fixa e só reconhece uma forma de script | Devoluções | **CONFIRMADA** | P2 mantida · A sintaxe pode falhar em uma página fora da seleção. | `verifica.js:50–80`. Simulei HTML ausente e script inválido com atributo. A etapa os ignorou e não programou o JS avulso de `public/admin/relatorios.js:29–57`. Isso não exclui testes de tela separados. T32 | `e60ff1b0` |
| A352 · Um teste sem término pode impedir todo o restante da verificação | Devoluções | **CONFIRMADA** | P2 mantida · Um teste travado adia o restante da verificação e o diagnóstico. | `verifica.js:83–101`. No executor simulado, a segunda prova ficou sem prazo e a terceira não iniciou até a interrupção externa em 100 ms. Um erro apenas na saída de erros não apareceu no resumo. T32 | `e60ff1b0` |
| A353 · A GOOD ainda concentra 9.665 linhas de servidor em um arquivo | Devoluções | **DECISÃO DOCUMENTADA** | P2 mantida · A dívida é reconhecida com aposentadoria gradual planejada. | Contei 9.665 linhas em `server.js:1–9665`. A isenção consta em `test/teto-de-linhas.test.js:23–25` e o desmonte após a fusão em `docs/FUSAO-GOOD-GIRASSOL.md:119–138`. O teste do teto passou. T32, T36 | `e60ff1b0` |
| A354 · Os documentos ainda permitem identificar duas tarefas pelo mesmo código (R31) | Devoluções / Mover | **CONFIRMADA** | P2 → P3 · A duplicação prejudica a referência de planejamento, sem efeito no fluxo das peças. | Encontrei dois H-10 em `docs/ROTEIRO-LIQUIDACAO-2026-11.md:226–227`, um para o Norte e outro para a extensão antiga. No Mover, `docs/NORTE-2026-12.md:48,110,159–165` já reconhece a entrega de 6.2 e o próximo 6.4. T32 | `e60ff1b0` / `912a8ea2` |

## 3. Reprodução local e regressão

O índice abaixo relaciona as 354 fichas com os comandos, provas parciais ou controles usados. Há 36 entradas, das quais 27 são roteiros incluídos neste arquivo. As faixas são inclusivas. Uma ficha com duas entradas teve provas complementares. Em A113, A323 e A345, por exemplo, a bateria já existente cobre o comportamento ou o controle citado. Um teste aprovado pode documentar a limitação descrita. Os códigos T identificam a prova e podem ser buscados no texto. Para os casos em que o teste só cobre uma parte, consulte também os arquivos e as linhas citados na tabela.

Os caminhos `tests/*.cjs` são **relativos ao diretório temporário que o extrator cria**. O código está nos blocos expansíveis do apêndice. Os outros caminhos já pertencem ao repositório indicado. Rode cada teste em processo separado a partir da raiz da cópia correspondente.

| Prova | Raiz | Script | Fichas | Resultado e limite |
| --- | --- | --- | --- | --- |
| T01 | Mover | `tests/wms.cjs` | A001–A043, A341–A344 | Node 22.24.0 com dependências do Mover. Passaram as 47 asserções de caracterização. A005 usa duas abas simuladas, A010 chega ao registro da conclusão com ERP simulado, A011 à impressão, A014–A015 e A017–A018 simulam trechos de tela ou a contagem. A019 usa ciclo da GOOD, A020–A024 simulam respostas externas. A028 e A032 validam partes da interface. A036–A042 usam lotes e arquivos sintéticos. A043 para após detalhar a venda. A341–A342 simulam erro no teste e scripts inválidos, A343–A344 são verificações estáticas. |
| T02 | Mover | `tests/fiscal-mais.cjs` | A044, A049, A060, A061, A068, A069, A071, A072, A080, A087–A089 | 12 contraprovas. Requer `fiscal.cjs` na mesma pasta. A044 e A049 percorrem a conferência do ML com venda paga, envio comum e respostas locais. Houve dois pedidos do mesmo pacote e tentativa de importar a venda incluída entre leituras. A060 reteve a série 1 órfã e tentou transmitir a vinculada. A068 e A069 repetiram após avançar 31 min. A071 deu dois envios com IDs texto e número, um com ambos numéricos e dois em ações manuais simultâneas. A061 e A072 usam o adaptador do ML com XML e `invoice_pending`. Com `ready_to_print` não houve novo POST. A080 substituiu o aviso de outra loja fictícia com o mesmo ID. A087–A089 passam por `nfDisparar` manual, aguardando cada conclusão para uma empresa no mesmo minuto. A confirmação de A marcou A+B. Nenhum serviço real foi chamado. |
| T03 | Mover | `tests/fiscal.cjs` | A044–A091 | 48 fichas reproduzidas com dados sintéticos e a dependência local `adm-zip`. Registra chamadas sem comprovar aceitação pelo ERP. A076 e A090 mantêm a resposta pendente durante uma segunda rodada. A080 captura opções da montagem. A085 mede acesso ao controle compartilhado. A087–A090 executam as rotinas e o trecho da rota Magalu sem subir o servidor. As pausas de reconciliação e entre empresas foram abreviadas. `--corrigido A063` inverte a expectativa da ficha escolhida, mantendo os demais cenários em execução. |
| T04 | Mover | `tests/margem.cjs` | A092–A100, A126 | Reproduziu os cálculos do painel com trechos das funções, as rotas de histórico e a atualização TikTok com dados simulados. A100 força mudança de ordem no empate. A126 alimenta o cartão com a resposta cortada de uma base de 60.001 linhas. |
| T05 | Mover | `tests/canais.cjs` | A101–A112, A114–A116 | Reproduziu coletores e resumos em memória. A101 simula a forma padrão da resposta Shopee. A102 testa o coletor com troca de loja. A104 e A105 usam duas janelas com 4.001 transações cada. A116 intercala duas execuções. |
| T06 | Mover | `scripts/teste-devolucoes-ml-painel.js` | A113 | Passou. O teste existente exige que o clique com o mesmo filtro use a resposta antiga. |
| T07 | Mover | `scripts/teste-plano-compra-lancar.js` | A117, A118, A127 | Passou. Exercita os botões, a prévia, o POST e a trava local após perda de resposta com servidor simulado. Complementa o teste das rotas. |
| T08 | Mover | `tests/compra.cjs` | A117–A125, A127, A128 | Testou as rotas do Plano e o leitor de compras com banco e Bling simulados. Lançamento verificado nas três empresas. A118 recria a fábrica. A125 observa as promessas por 60 ms. A128 simula a troca entre páginas. |
| T09 | Mover | `scripts/teste-plano-compra-periodo.js` | A119 | Passou exigindo o intervalo UTC com as duas pontas separadas por N dias. O efeito na demanda está em `tests/compra.cjs`. |
| T10 | Mover | `tests/ads.cjs` | A129–A147 | Comparação das duas versões. Cada linha imprime o resultado observado, inclusive respostas parciais e duas tentativas em A135 e A142. Unidades monetárias em reais. |
| T11 | Mover | `tests/agenda-op.cjs` | A148, A155, A161, A162, A167 | Passou. Disparos manuais e agendados com serviços substituídos, encerramento e rotina noturna reais. Em A167 prova a espera entre lojas e bloqueio enquanto a primeira rotina segue ativa. |
| T12 | Mover | `tests/operacao.cjs` | A148–A154, A156–A160, A163–A167 | Passou nas asserções de reprodução. GET comum e de fundo, prazos, espera de encerramento, arquivos em disco temporário e Magalu simulado. Em A167 prova a espera pelo corpo sem prazo próprio. |
| T13 | Mover | `tests/lixas.cjs` | A168–A180 | Passou. Respostas sintéticas, seleção de grãos, corpo de edição, releitura, geração, avisos e seleção de pendências. A172 exercita a guarda de quantidade. As provas param antes de qualquer efeito real no ERP. |
| T14 | Mover | `tests/ponto-op.cjs` | A181–A190 | Passou. Trechos de cálculo e de gravação da versão conferida, respostas do banco e quebras entre operações simuladas. A190 compara cortes de 1.000 e 1.056 linhas. Não cobre o banco implantado. |
| T15 | Mover | `tests/estoque-op.cjs` | A191–A194 | Passou. Consulta legada Girassol, EAN vencido, duas cargas na mesma instância, detalhe atrasado e poda após página ilegível. |
| T16 | Mover | `tests/shopee-mover.cjs` | A250, A251 | Resumo real de retorno inesperado e parâmetros de uma empresa nova com importador substituído. Os dois efeitos apareceram sem chamada ao ERP. |
| T17 | Mover | `tests/retorno-toolbox.cjs` | A324–A326 | Reproduziu a drenagem, o descarte e o preparo do pedido de gravação da extensão com respostas simuladas. A326 encerra antes da chamada de gravação. |
| T18 | Mover | `tests/empresas.cjs` | A328–A335, A338, A339 | Rodar da raiz do Mover com `DEVOLUCOES` apontando à cópia de Devoluções. Testou registros e configuração com empresas sintéticas, sem iniciar servidor. Aplicações antigas e clientes simulados. A335 usa a lista comum aos dois formatos. A338 exercita os laços de consulta e A339 injeta um par em memória. |
| T19 | Mover | `tests/wms-tempo.cjs` | A340 | Executa `scripts/teste-galpao-carrinho-colocar.js`. Dez isoladas e dez em duplas com Node 24 passaram, assim como doze em trios com Node 22 e `--trios`. Duas séries com `taskset -c 3 node tests/wms-tempo.cjs --trios` em Linux, ajustando para um núcleo disponível, tiveram 9 e 12 falhas em 12, todas de tempo. Medir pelo campo `tempos` de cada execução. |
| T20 | Mover | `.github/prova-orfaos-tela.mjs` | A345 | Controle complementar nas 16 telas aprovado após `npx eslint --no-config-lookup -c .github/eslint-orfaos.mjs .`, que apontou um aviso e zero erros com as versões de `.github/workflows/orfaos.yml:21`. |
| T21 | Expedição | `tests/aparelho.cjs` | A195–A197, A199, A200, A202, A204–A214, A218–A222, A226–A228, A230, A233, A234 | Tela da Expedição em memória com armazenamento, relógio e respostas simuladas. Imprime os resultados por ficha. O teste de dois navegadores é separado. |
| T22 | Expedição | `tests/coletas.cjs` | A195, A196, A198, A200–A203, A215–A217, A223–A225, A228, A229, A231, A232, A235, A346 | Servidor e disco simulados. Informar `MOVER`. Imprime os efeitos por ficha. A224 observa a falta da nova leitura depois da mudança. Em A346 o teste força o próximo ciclo de fila. |
| T23 | Expedição | `test/despacho-no-aparelho.test.js` | A204 | Regressão incluída no #43. Na restauração da coleta, o teste exige que o segundo pacote permaneça retido e somente o primeiro ID seja despachado. |
| T24 | Expedição | `tests/exp-empresa.cjs` | A236, A337 | Ao reiniciar com outra conta de controle de ritmo, o mesmo volume preservou a fila. A mesma origem restaurou o bipe. Disco e origem distintos começaram vazios. Simulação de persistência, sem segunda implantação real nem despacho. |
| T25 | Expedição | `test/roda-testes.js` | A346–A348 | Na versão atual, 21 tentativas com navegador, 20 completas em sequência e um controle separado sem Playwright. A seção de Expedição separa os resultados desses dois ambientes e os controles. |
| T26 | Expedição | `tests/fase-coleta.cjs` | A346, A347 | Executar três vezes com argumento `fila`, `volta` ou `limpeza`. Altera em memória a ordem dos eventos no teste existente. Nos dois primeiros controles a asserção original falhou como previsto, no terceiro passou. Requer Playwright e Chromium. |
| T27 | Shopee | `tests/shopee.cjs` | A237–A249, A252–A285 | 47 observações, do ZIP até os verificadores, com funções reais, disco temporário, servidores em memória e integrações simuladas. Informar `MOVER` para o controle de A260. Node 24.19.0 e repetição em Node 22 com adm-zip 0.6.1 e Express 4.22.3. O teste A282 usa porta local em 127.0.0.1. A281 conta apenas decisões de renovação. A282 e A283 alteram cópias descartáveis. |
| T28 | Shopee | `tests/cron-fbs.cjs` | A336 | Capturou o agendamento real com executor simulado e comparou a lista padrão com duas listas explícitas, sem emitir nem baixar nota. |
| T29 | Devoluções | `tests/retorno.cjs` | A286–A321 | Reproduziu em memória com funções e tratadores reais, incluindo GOOD e fábrica com duas instâncias de cada e respostas de banco e ERP simuladas. Em A290, A299, A302, A306, A308, A310, A311, A319–321 a prova automatizada cobre etapas. A320–321 usam o esquema exportado. |
| T30 | Devoluções | `tests/retorno-mais.cjs` | A302, A304, A306, A310, A311, A320 | Com tela e banco simulados, o popup recebeu A × 2, o reenvio idêntico aceitou o par incompleto e a esteira incluiu só o caso sem marca de parcial. A GOOD omitiu a 1001ª linha e o cruzamento do 301º pedido. Uma colisão forçada misturou entregas, salvo o teto do ML de uma unidade. Com UUID a rota pulou o registro da retirada e com inteiro tentou gravar. Sem emissão nem impressão. |
| T31 | Devoluções | `tests/retorno-pg.cjs` | A304, A320, A321 | Usa o preparo de `test/postgrest-real-triagem.test.js` e executa as rotas das três empresas sobre PostgreSQL 16 descartável com o esquema versionado e PostgREST 14.5 local. Reenvio em série gerou só duas linhas em cada empresa. A320 e A321 falharam na GOOD e passaram em AMB e Girassol. |
| T32 | Devoluções | `tests/retorno-qa.cjs` | A322, A349–A354 | Confirmou registro da empresa, mutação de trânsito, duplicação do classificador, limitações do verificador e contagens nos arquivos. O ensaio de travamento usa 100 ms em ambiente isolado. |
| T33 | Devoluções | `test/tela-unica-contrato-api.test.js` | A323 | Passou com a diferença de contrato de A292 presente. |
| T34 | Devoluções | `tests/retorno-fila.cjs` | A327, A349 | Inseri uma leitura concorrente de F no teste existente em memória. Uma asserção falhou com duas consultas. Em A349 o teste permaneceu verde após a mutação. O script de caracterização confirmou ambos os resultados. |
| T35 | Devoluções | `test/sem-copia-entre-empresas.test.js` | A339 | Passou no inventário atual. O teste adicional em `tests/empresas.cjs` prova a tolerância a uma regressão de nome. |
| T36 | Devoluções | `test/teto-de-linhas.test.js` | A353 | Passou com a isenção de server.js. |

### Extrair e executar

Partir de cópias descartáveis e sem dados de produção, com os commits indicados, dependências dos projetos já instaladas e acesso externo desligado. Os testes que sobem servidores precisam da interface local disponível. Não carregar arquivos de ambiente de uma implantação. Na raiz do Mover, o comando abaixo lê o Markdown e grava apenas os 27 roteiros em uma pasta temporária nova. Não executa o conteúdo extraído.

```sh
PROVAS=$(node - docs/AUDITORIA-CODEX-2026-12-CONFERENCIA.md <<'NODE'
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const md=fs.readFileSync(process.argv[2],'utf8').replace(/\r\n/g,'\n');
const blocos=[...md.matchAll(/^#### `(tests\/[a-z0-9-]+\.cjs)`\n\n````js\n([\s\S]*?)^````$/gm)];
if(blocos.length!==27||new Set(blocos.map(b=>b[1])).size!==27)throw Error('conferir a versão do arquivo');
const pasta=fs.mkdtempSync(path.join(os.tmpdir(),'auditoria354-'));
fs.mkdirSync(path.join(pasta,'tests'));
for(const [,nome,js] of blocos)fs.writeFileSync(path.join(pasta,nome),js,{flag:'wx'});
console.log(pasta);
NODE
)
printf '%s\n' "$PROVAS"
```

Na mesma sessão, com os quatro diretórios irmãos usando os nomes do GitHub, executar por exemplo o Plano de Compra, o controle da fila e o verificador de Ads. Trocar o diretório e o nome do script conforme o índice. Para os caminhos que já existem, usar `node caminho/do/script` dentro da respectiva cópia.

```sh
MOVER="$PWD"
DEVOLUCOES="$(cd ../GOOD-Devolucoes-x-Marketplaces-x-NFsBLING && pwd)"
EXPEDICAO="$(cd ../GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling && pwd)"
SHOPEE="$(cd ../ambtotal-shopee-nf-sync-x-bling && pwd)"
rodar_prova_local() {
  roteiro=$1
  shift
  env -i PATH="$PATH" HOME="$(mktemp -d)" LANG=C.UTF-8 TZ=UTC \
    NODE_PATH="$PWD/node_modules" MOVER="$MOVER" DEVOLUCOES="$DEVOLUCOES" \
    node "$PROVAS/tests/$roteiro" "$@"
}
rodar_prova_local compra.cjs
rodar_prova_local ads.cjs --verificar
(cd "$EXPEDICAO" && rodar_prova_local coletas.cjs --verificar A346)
(cd "$SHOPEE" && rodar_prova_local shopee.cjs)
(cd "$DEVOLUCOES" && rodar_prova_local retorno-mais.cjs)
```

- **O que significa passar.** Os testes de caracterização demonstram o sintoma atual e os controles esperados. Ao corrigir, mude a asserção do caso para o resultado desejado e conserve o controle. `aparelho.cjs`, `coletas.cjs` e `ads.cjs` imprimem observações. A opção `--verificar` as compara com a versão conferida, podendo receber IDs específicos. Para comparar o antes e depois de Ads, execute também sem essa opção na cópia anterior.
- **Limites.** Há funções executadas em memória, respostas deliberadamente incompletas, pausas abreviadas e recortes que dependem de nomes e posições no código. Ao mover uma função, confira o ponto de extração antes de interpretar a falha. No fiscal, `--corrigido` é auxiliar. Em A045, A047 e A048 deve-se exigir a primeira chamada válida antes de testar a ausência de repetição. A geração fiscal das lixas vem desativada por padrão (`auto-mensagens/escada.js:22,46–49`). A191–A194 cobrem leitura e índice legados, sem demonstrar escrita de saldo no WMS.
- **Navegador.** Em Expedição, instalar Playwright e seu Chromium localmente para os testes de tela. Executar `node test/roda-testes.js` 20 vezes seguidas, registrando a saída de cada uma, mesmo em erro. Os três modos de `fase-coleta.cjs` são controles adicionais, fora da série. O modo `fila` altera a ordem de chegada de 9814. Os modos `volta` e `limpeza` acionam a sincronização com e sem remoção explícita.
- **Banco descartável.** `retorno-pg.cjs` requer o PostgreSQL 16 detectável por `pg_config` e o executável local em `$(node -p "require('os').tmpdir()")/postgrest-cache-v14.5/postgrest`, como em `test/_postgrest-real.js`. O roteiro exige o binário presente e usa o esquema exportado e as migrações do projeto. Os dados e o banco são temporários.

## 4. Perguntas para o dono

As perguntas distinguem a incidência real das condições reproduzidas e a regra desejada para a correção. Bastam respostas de negócio, definições de colunas e contagens agregadas.
1. **A040** · O Madeira garante que o identificador do lote é único entre vendedores, inclusive entre contas Girassol e GOOD? Confirmar pelo contrato ou por histórico anonimizado.
2. **A042** · O Bling entrega nos pedidos Amazon mais de uma etiqueta necessária em PDFs separados do mesmo ZIP, ou cada venda tem um PDF com todas as páginas? Conferir em amostra anonimizada.
3. **A121** · A curva de compra deve usar lucro ou faturamento? O produto que ultrapassa 80% ou 95% deve entrar na faixa anterior ou na seguinte?
4. **A124** · Quando dois códigos históricos apontam para o mesmo produto, deve-se juntar as vendas antes de calcular a necessidade ou suspender o lançamento até conciliar o cadastro?
5. **A001 e A308** · Qual evento libera a guarda física e quem confirma cada condição? Definir o tratamento de sobra, item divergente, pendência e reembolso sem chegada antes de automatizar o passo 07.
6. **A320** · Na GOOD, o identificador de devolução e as colunas de referência nas tabelas de comentários, pedidos e retiradas ainda são UUID e inteiros como no esquema de novembro? Basta a definição das colunas, sem registros de clientes.
7. **A321** · Na GOOD, o campo `shipment_id` continua obrigatório e sem padrão, ou há regra posterior para o estorno sem volta? Basta a definição atual dessa coluna e eventual regra de preenchimento.

## Apêndice de scripts extraíveis

Cada bloco corresponde a um dos caminhos temporários do índice. Os arquivos ficam juntos para preservar as dependências entre ensaios.
<details><summary>Mover · tests/wms.cjs · A001–A043, A341–A344</summary>

#### `tests/wms.cjs`

````js
'use strict';
// Caracterização de comportamentos no Mover. Rodar na raiz. Inverter as expectativas ao corrigir.
const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), vm=require('node:vm');
const assert=require('node:assert/strict'), lib=x=>require(path.resolve('lib',x)), lerJS=x=>fs.readFileSync('lib/'+x,'utf8');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'conf-wms-')), file=x=>path.join(dir,x);
const prova=(id,v,esperado)=>{assert.deepEqual(v,esperado,id);console.log(id,JSON.stringify(v))};
const ok=v=>{assert.ok(v.ok,v.erro);return v};
const ficha=(data)=>({ok:true,status:200,data:{data}});
async function conferir(){
global.fetch=async()=>{throw Error('Sem rede no ensaio')};
const arquivo=file('galpao-estoque.json'),codigo='A-01-01-01',seg='A-01-01-02',agora=()=>Date.parse('2026-12-14T15:00Z');
process.env.GALPAO_ENDERECOS_FILE=file('pos.json');
const pos=lib('galpao-enderecos'),estoque=lib('galpao-estoque'),e=estoque.criar({arquivo});
ok(pos.registrar([{codigo}],'teste'));
const notas=[1,2,3].map(id=>({id,numero:String(id),tipo:0,situacao:6,dataEmissao:'2026-12-13 12:00:00'}));
notas[0].itens=[{codigo:'X',cfop:'1202',quantidade:3,defeito:true}];
notas[1].itens=[{codigo:'Y',cfop:'1102',quantidade:1},{descricao:'Peça',quantidade:2,cfop:'1102'}];
let buscas=0;
const ler=async c=>ficha(c.startsWith('/nfe/')?(buscas++,notas[Number(c.slice(5))-1]):c.includes('situacao=6&')?notas:[]);
const entrada=lib('galpao-entradas').criar({arquivo:file('galpao-entradas.json'),agora});
const r1=ok(await entrada.atualizar({ler}));
notas[2].itens=notas[1].itens;
buscas=0; ok(await entrada.atualizar({ler}));
const nf=n=>ok(entrada.lista()).notas.find(t=>t.id===n);
prova('A003',[r1.lidas,r1.sem_ler,buscas,nf('3').itens.length],[3,0,0,0]);
const rota=lib('checkout/rotas-galpao-entradas').criar({agora,CACHE_DIR:dir,prefixo:'/t',empresaId:'good',json:(res,s,data)=>Object.assign(res,{s,data}),validarSessao:()=> 'teste',readBody:r=>r,blingGet:ler,ehDefeito:()=>false,erroDaPlanta:()=>null,posicaoNaPlanta:()=>null,depoisDaEntrada:async()=>{}});
async function salva(nota,envio){let res={}; await rota({nota,item:0,qtd:1,codigo,envio},res,{pathname:'/t/guardar-posicao'},'POST');return res;}
const soma=sku=>ok(e.ondeEsta(sku)).total;
prova('A001',[(await salva('1','envio001')).s,soma('X')],[200,1]);
prova('A002',[nf('1').itens[0].sem_recibo.length,(await salva('1','envio001')).data.repetido,soma('X'),(await salva('1','envio002')).s,soma('X')],[1,true,1,200,2]);
prova('A004',[(await salva('2','envio003')).s,nf('2').completa,nf('2').itens[1].guardado],[200,true,0]);
let valor,erro=false;
const localStorage={getItem(){if(erro){erro=false;throw Error()}return valor},setItem(k,v){valor=v}};
function aba(){const c={localStorage};vm.runInNewContext(lerJS('checkout/painel/cadastro-pendente-galpao.js'),c);return c.Pendente}
const a=aba(),b=aba(),chave=a.chave('X','good');
assert(a.antes({pedido:'primeiro',chave}));assert(b.outro('segundo',chave));erro=true;
prova('A005',[b.outro('segundo',chave),b.antes({pedido:'segundo',chave}),b.doPedido('primeiro')],[null,true,null]);
for(const q of [6,12])ok(e.definir({sku:'C',endereco:q===6?codigo:seg,qtd:q,master:true,por_caixa:q,medida:q===12?{l:20,a:20,p:20}:undefined}));
const medir=()=>ok(e.caixasSemMedida()).itens.filter(x=>x.sku==='C').length;
const antes=medir();ok(e.juntar({de:[seg],para:codigo,quem:'teste'}));
prova('A006',[antes,soma('C'),medir()],[1,18,0]);
fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE,'{"enderecos":[]}');
fs.writeFileSync(arquivo,'{"itens":[],"mov":[]}');
ok(pos.registrar([{codigo}],'teste'));ok(e.definir({endereco:codigo,sku:'K',qtd:4}));
prova('A007',[pos.buscar(codigo).endereco,soma('K')],[null,0]);
let post;
const y={id:9,codigo:'Y',gtin:'111111111111',formato:'S'};
const api=lib('checkout/estoque-entrada').criar({sleep:async()=>{},blingGet:async url=>ficha(url.endsWith('/9')?y:url.includes('codigo=000')?[]:[y]),blingWrite:async(m,u,b)=>{post=b;return ficha({})}});
ok(await api.saida({sku:'000000000000',quantidade:3,depositoId:1}));
prova('A008',[post.produto.id,post.operacao,post.quantidade],[9,'S',3]);
const dados={m:{101:{etiqueta:true}}},vazio=()=>{},rs=()=>structuredClone(dados.r||{});
let falha=false,transicao='';
const cfg={prefixo:'/t',empresaId:'girassol',tag:'teste',marca:'teste',agora,CACHE_DIR:dir,MANIFEST_FILE:'m',CONFERIDOS_FILE:'f',RESERVAS_FILE:'r',LOC_LOG_FILE:'log',sitAguardando:1,SIT_VERIFICADO:24,SYNC_ON:true,VERSAO:'1',json:(res,s,c)=>Object.assign(res,{s,c}),readBody:async r=>r,readJson:(f,d)=>structuredClone(dados[f]||d),writeJson:(f,d)=>{if(falha)return false;dados[f]=d;return true},lerReservas:rs,validarSessao:()=> 'teste',blingGet:async()=>ficha([]),blingWrite:vazio,souAdmin:()=>true,erroDaPlanta:()=>null,ehDefeito:()=>false,montarSeparacaoPorPedido:()=>({ok:true,pedidos:[]}),depoisDaSeparacao:vazio,contarNaPosicao:vazio,locCache:{},localizacaoDeProduto:vazio,salvarLoc:vazio,montarSeparacao:vazio,moverSituacao:async id=>{transicao=id;return {ok:true}},arquivarFinalizado:vazio,sincronizarConferidos:vazio,rodarCiclo:async()=>{}};
const handle=x=>lib('checkout/rotas-'+x).criar(cfg);
const req=async(h,acao,d)=>{let res={};await h(d,res,{pathname:'/t/'+acao},'POST',cfg.validarSessao);return res};
prova('A009',await handle('galpao-local').filaDe('X'),{atendido:0,aguardando:0,pedidos:0});
fs.unlinkSync(arquivo);
const sep=lib('galpao-separacao').criar({arquivo:file('galpao-separacao.json'),estoque:e,ehDefeito:()=>false});
const ped=id=>({id,numero:id,itens:[{sku:'X',qtd:1}]}),quem='teste',sku='X';
ok(e.definir({endereco:codigo,sku,qtd:2,quem,agora:agora()}));
const {id}=ok(sep.criarLista({pedidos:[ped('1'),ped('2')],carrinho:{numero:1,caixas:2},quem,agora:agora()})).lista;
ok(sep.bipar({id,endereco:codigo,sku,qtd:1,envio:'bip-conf001',quem,agora:agora()}));
const caixa='CAR-1-01';
ok(sep.colocar({id,sku,caixa,envio:'col-conf001',quem,agora:agora()}));
const h=handle('galpao-separacao'),tv=(id,caixas=[])=>h.travaDaFinalizacao({id,caixas,finalizados:[]})?.st||200;
for(const p of ['1','2']){
 const arq=file(p+'/pedido.json');fs.mkdirSync(file(p));dados[arq]=ped(p);fs.writeFileSync(arq,JSON.stringify(dados[arq]));
}
const rota10=lib('checkout/rotas-conferido').criar({...cfg,travaDaFinalizacao:h.travaDaFinalizacao});
const fechar10=(id,caixas=[])=>req(rota10,'conferido',{id,caixas,user:'teste'});
const seq10=[tv('1'),tv('2'),tv('1',[caixa]),(await fechar10('2')).c.ok,transicao,(await fechar10('1',[caixa])).s];
prova('A010',seq10,[409,200,200,true,'2',409]);
const libera=id=>req(h,'separar-liberar',{id,motivo:'teste'});
assert.equal((await libera('3')).s,200);
fs.mkdirSync(file('3'));fs.writeFileSync(file('3/pedido.json'),JSON.stringify(ped('3')));
prova('A012',tv('3'),200);
const escreve=fs.writeFileSync;
try{
  fs.writeFileSync=(f,d)=>{assert.equal(f,file('galpao-trava-separacao.json'));escreve(f,d.slice(0,3));throw Error('ENOSPC')};
  prova('A013',[(await libera('4')).s,tv('3')],[500,503]);
}finally{fs.writeFileSync=escreve}
const reservas=handle('separacao'),reservar=async(user,forcar=false)=>(await req(reservas,'reservar',{id:'77',user,forcar})).c.ok;
const ordem=[await reservar('A'),await reservar('B',true),await reservar('A')];
await req(reservas,'liberar',{id:'77'});ordem.push(await reservar('C'));falha=true;
prova('A016',ordem.concat(await reservar('D',true),rs()['77'].user),[true,true,false,true,true,'C']);
falha=false;
const res=await req(handle('conferido'),'conferido',{id:'87',user:'A'});
prova('A020',[res.s,res.c.ok,transicao],[200,true,'87']);
let avisos=[],retorno={ok:true},emitido,papel,destrava;
const tela={api:async url=>({bling_id:url.split('/').pop()}),postJson:async(url,d)=>{if(url.endsWith('/conferido'))emitido=d.id;return retorno},opAtual:()=> 'A',pedidoAtual:null,zplAtual:null,prepararPedido:vazio,pararHeartbeat:vazio,iniciarHeartbeat:vazio,liberarReserva:vazio,renderDetail:vazio,alertaFragil:vazio,renderLista:vazio,carregarEstoque:vazio,caixaDoCarrinho:vazio,toast:t=>avisos.push(t),mostrarPlaceholder:vazio,carregarLista:vazio,caixasDaFinalizacao:()=>({}),fecharConfirmacao:vazio,abrirConfirmacao:vazio,ehZPL:()=>true,etiquetaJaTemDanfe:()=>false,WMS_LIGADO:true,travaSeparacao:async()=>true,ehPedidoMadeira:()=>false,modoEtiqueta:()=> 'zebra',imprimirZPL:async z=>{papel=z}};
const painel=lerJS('checkout/painel/painel-galpao.html');
const funcao=nome=>{const ini=painel.indexOf('async function '+nome+'(');assert(ini>=0);return painel.slice(ini,painel.indexOf('\n}',ini)+2)};
vm.runInNewContext(['selecionar','imprimirEtiquetaZebra','finalizar','confirmarFinalizar'].map(funcao).join('\n'),tela);
const espera=()=>new Promise(resolve=>{destrava=resolve});
tela.fetch=async u=>({text:()=>u.endsWith('/A')?espera():'B'});
const a1=tela.selecionar('A');await new Promise(setImmediate);await tela.selecionar('B');
destrava('A');await a1;await tela.imprimirEtiquetaZebra('B');
prova('A014',[tela.pedidoAtual.bling_id,papel],['B','A']);
tela.pedidoAtual={bling_id:'A'};tela.imprimirZPL=espera;
const impressão=tela.finalizar('simp');await new Promise(setImmediate);
tela.pedidoAtual={bling_id:'B',numero:'B'};destrava();await impressão;await tela.confirmarFinalizar();
prova('A015',emitido,'B');
retorno={erro:'exemplo'};tela.pedidoAtual={bling_id:'C',numero:'C'};await tela.confirmarFinalizar();
prova('A017',[tela.pedidoAtual,/✓ C finalizado/.test(avisos.at(-1))],[null,true]);
const original=global.fetch;
try{
 const base={...cfg,PAUSA_MS:1,sleep:async()=>{},envOperadores:'TESTE_OP',envAdmin:'TESTE_ADM',BLING_BASE:'mock:',garantirToken:vazio,SKU_EAN_FILE:'x',LOC_FILE:'x',EAN_INDEX_FILE:'x',RESERVA_TTL_MS:1};
 base.moverSituacao=lib('checkout/base-funcoes').criar(base).moverSituacao;
 base.blingGet=async()=>({ok:false,status:503});
 const ciclo=lib('checkout/ciclo-empresa').criarCiclo({base,prefixoEnv:'TESTE',empresaFiscal:'good',mlTokenManager:vazio,mlApi:vazio,fetch:vazio,nf:{},etiquetas:{},comum:{},produtos:{},arquivo:{},separacao:{}});
 const sync=()=>ciclo.sincronizarConferidos();
 for(const n of [21,22,23,24]){
  let qtd=0;falha=n===23;dados.f={9:{geracao:'a',sincronizado:false}};
  global.fetch=async(u,o)=>{
   assert.equal(o.method,'PATCH');qtd++;
   if(n===21&&qtd===1){dados.f={};return {ok:false,status:429}}
   return {ok:n!==24,status:n===24?404:200,text:async()=>''}
  };
  if(n===21)prova('A021',[(await sync()).ok,qtd,Object.keys(dados.f)],[1,2,[]]);
  if(n===22){const pares=await Promise.all([sync(),sync()]);prova('A022',[qtd,...pares.map(r=>r.ok)],[2,1,1])}
  if(n===23){const r=await sync();prova('A023',[r.ok,r.falhas,dados.f[9].sincronizado],[1,0,false])}
  if(n===24){await sync();prova('A024',dados.f[9].sync_resolvido,'pedido-excluido-no-bling')}
 }
}finally{global.fetch=original}
const painelLib=x=>lib('checkout/painel/'+x+'-galpao'),par=painelLib('relatorio-parado'),inv=painelLib('inventario');
const ruas=lib('galpao-planta').ruas(),ag=Date.parse('2027-01-12T15:00Z'),dia=s=>s+'T15:00:00.000Z';
const produto=(sku,qtd,empresa)=>({sku,empresa,locais:[{endereco:codigo,qtd}]}),saida=(sku,unidades,empresa)=>({sku,empresa,unidades,vezes:1,endereco:codigo,ultima:dia('2027-01-02')});
const hist=(saidas,opt)=>({saidas,ok:true,completo:true,ate:dia('2027-01-12'),...opt});
const janela=(s,n=30,opt)=>hist(s,{dias:n,desde:new Date(ag-(n-1)*864e5).toISOString(),...opt});
const montar=(ps,l,j,op)=>par.montar(ruas,inv.indexar(ps),l,j,{casa:{id:'girassol',nome:'Girassol'},agora:ag,dias:7,...op});
const lista=[saida('X',30)],corte={completo:false,lido_desde:dia('2027-01-05'),vizinha:{id:'good'}},sem={vizinha:{id:'good',erro:'teste'}};
prova('A025',[{},corte].map(opt=>montar([produto('X',24)],hist(lista,opt),janela(lista,30,sem),{empresa:'girassol'}).cobertura[0].cobre),[24,6.4]);
const r26=montar([produto('X',17),produto('Y',9)],hist([]),janela([saida('X',34),saida('Y',18)],14));
prova('A026',r26.total.acabando,1);
prova('A027',[ag,ag+864e5].map(agora=>montar([produto('X',7)],hist(lista),janela(lista),{agora}).total.acabando),[1,0]);
const contado=(endereco,qtd,d)=>({endereco,qtd,contado_em:dia('2026-12-'+d)});
const p29=montar([{sku:'X',locais:[contado(codigo,2,'05'),contado('B-03-01-01',25,'13')]}],hist([]),janela([]),{filtro:{rua:'A'}}).parados[0];
prova('A029',[p29.unidades,p29.contado],[2,dia('2026-12-13')]);
prova('A030',painelLib('relatorio-estoque').csv('produtos',[{sku:'X',m3:0.000027}]).split('\n')[1].split(';')[6],'0');
prova('A033',[sem,{}].map(opt=>montar([produto('X',3,'good')],hist([],opt),janela([saida('X',10,'good')])).parados.map(x=>x.parado)),[[],[38]]);
const reg=(qtd,quando)=>({tipo:'separacao',sku:'X',qtd,quem:'teste',lista:'onda1',quando,celulas:[{endereco:codigo}]});
const lt=reg(7,dia('2027-01-02')),lg=reg(10,'2027-01-02T15:01:00.000Z');
const arquivoG=file('viz.jsonl'),viz=lib('galpao-historico').criar({arquivo:arquivoG,maxLer:500});
let inteiro=true;
const rel=lib('checkout/rotas-galpao-relatorios').criar({...cfg,agora:()=>ag,lancamentosDesde:()=>({ok:true,linhas:[lt],inteiro,antiga:dia('2026-12-05')}),vizinha:()=>({id:'good',local:{lancamentosDesde:viz.varrer}})});
async function rotaRel(x){const r={};await rel({},r,new URL('http://localhost/t/galpao-relatorios-'+x+'?dias=30'),'GET');return ok(r.c)}
function linha(l){fs.writeFileSync(arquivoG,JSON.stringify(l)+'\n')}
linha(lg);
const ca=await rotaRel('caminho');
prova('A031',[(await rotaRel('saidas')).listas,ca.viagens.length,ca.viagens[0].unidades],[2,1,17]);
linha({...lg,lista:'onda2'});assert.deepEqual([(await rotaRel('saidas')).listas,(await rotaRel('caminho')).viagens.length],[2,2]);
inteiro=false;linha({...lg,nome:'X'.repeat(700)});
const r34=await rotaRel('saidas');
prova('A034',[r34.completo,r34.saidas[0].unidades,r34.saidas.length,(await rotaRel('caminho')).completo],[true,7,1,true]);
inteiro=true;linha({...lg,celulas:undefined});
const r35=await rotaRel('saidas');
prova('A035',[r35.completo,r35.ignoradas,r35.saidas.length],[true,0,1]);
const mod={exports:{}};
const texto=lerJS('checkout/mm-etiquetas.js').replace('const mod = {','const mod = { aplicarLotes,');
vm.runInNewContext(texto,{module:mod,setTimeout,require:k=>k==='https'?{Agent:class{}}:require(k),
 process:{env:{CASAA_MM_DATA:file('lotes.json'),CASAB_MM_DATA:file('pasta-ausente/lotes.json')}}});
const mm=mod.exports.criarMmEtiquetas('casaa'),etq=lib('checkout/etiqueta-madeira');
const lotes=[{batch:'P',orders:['A','B'],nf:88},{batch:'Q',orders:['88'],nf:51}];
await mm.aplicarLotes(lotes);
const z='^XA^FDA^XZ^XA^FDB^XZ';
let lote='',tentou=0;
async function pedido(numeroLoja,numero,encontrar=mm.acharLote,baixar=async b=>{lote=b;return z}){
 const d=fs.mkdtempSync(file('mm-'));
 const r=await etq.etiquetaMadeiraNoCiclo({dir:d,ped:{numeroLoja},nf:{numero},mmEtq:{acharLote:encontrar,zplPorBatch:baixar}});
 return [r.volumes,fs.existsSync(path.join(d,etq.ARQ_ZPL))?fs.readFileSync(path.join(d,etq.ARQ_ZPL),'utf8'):null,r.ok];
}
prova('A036',[await pedido('A'),await pedido('B')],[[2,z,true],[2,z,true]]);
await pedido('A1',88);prova('A037',lote,'Q');
const respostas=await Promise.all(['C','D'].map(batch=>mm.aplicarLotes([{batch,orders:[batch]}])));
prova('A038',[...respostas.map(q=>q.novos),['C','D'].filter(q=>mm.acharLote(q)).length],[1,1,1]);
const mb=mod.exports.criarMmEtiquetas('casab');
prova('A039',[(await mb.aplicarLotes([lotes[0]])).total,mb.acharLote('A')],[2,null]);
await pedido('a',0,()=>({batch:'Z'}),async()=>null);
const pu=await pedido('b',0,()=>({batch:'Z'}),async()=>{tentou++;return z});
prova('A040',[pu[2],tentou],[false,0]);
const deps=require('node:module').createRequire(path.resolve('package.json'));
const zip=new (deps('adm-zip'))(),{PDFDocument}=deps('pdf-lib');
let bytes=Buffer.from('%PDF-1.4\nparcial\n');
const rotaPDF=lib('checkout/etiquetas').criar({tag:'teste',base:{fs,path,blingGet:async()=>ficha([{link:'local'}]),fetch:async()=>({ok:true,arrayBuffer:async()=>bytes})}});
fs.writeFileSync(file(etq.ARQ_PDF),bytes);
const parcial=await etq.etiquetaMadeiraNoCiclo({dir});
prova('A041',[(await rotaPDF.baixarEtiquetaPDF('4')).length,parcial.ok,parcial.volumes],[17,true,1]);
for(const i of [1,2]){const pdf=await PDFDocument.create();pdf.addPage([i*100,200]);zip.addFile(i+'.pdf',Buffer.from(await pdf.save()))}
bytes=zip.toBuffer();
const pdf=await PDFDocument.load(await rotaPDF.baixarEtiquetaPDF('4'));
prova('A042',pdf.getPages().map(p=>p.getWidth()),[100]);
const etapa={exports:{}};
const vendas=lerJS('checkout/vendas-dia.js').replace("_vsy.fase = 'ml_real';","return atual;");
assert.notEqual(vendas,lerJS('checkout/vendas-dia.js'));
vm.runInNewContext(vendas,{module:etapa,setTimeout,console});
const syncDia=etapa.exports.criarVendasSync({tag:'teste',magEmpresa:vazio,mlTokenManager:vazio,tiktokConta:'',shopeeUrl:vazio,shopeeKey:vazio,shopeeLoja:vazio,fetch:vazio,
 deps:()=>({path,CACHE_DIR:dir,_faseDireta:vazio,_vsy:{},readJson:(k,d)=>d,writeJson:vazio,LOJA_MKT:{7:'magalu'},_inferCanal:lib('checkout/inferir-canal').inferirCanal,
 blingGet:async u=>ficha(u.includes('?')?[{id:2,numero:5,numeroLoja:'LOJA-42'}]:{loja:{id:7},itens:[{codigo:'X'}]})})});
const reg43=(await syncDia())[2];
prova('A043',[reg43.det,reg43.marketplace],[1,'amazon']);
// Consulta ainda na composição anterior à primeira peça em uma CAR.
const tela11={...tela,pedidoAtual:{bling_id:'A',unidades:[{sku:'X',qtd:1,bipado:0}]},modalAberto:()=>false,norm:String,$:vazio,beep:vazio,renderItens:vazio,api:async()=>({ok:true,pode:true}),imprimirZPL:z=>{papel=z},zplAtual:'etiqueta-A'};
vm.runInNewContext(lerJS('checkout/painel/painel-carrinho-caixa.js')+'\n'+lerJS('checkout/painel/painel-trava-separacao.js')+'\n'+painel.slice(painel.indexOf('function onScan('),painel.indexOf('async function imprimirAtual('))+funcao('finalizar')+'\n'+funcao('imprimirEtiquetaZebra'),tela11);
tela11.onScan('X');await tela11.finalizar('simp');
prova('A011',[tela11.pedidoAtual.unidades[0].bipado,papel],[1,'etiqueta-A']);
const txtComum=lerJS('checkout/rotas-comuns.js');
const contagemDia=txtComum.substring(txtComum.indexOf('const hoje = new Date().toISOString().slice(0, 10);',txtComum.indexOf('const jaCancelado =')),txtComum.indexOf('json(res, 200, {',txtComum.indexOf('const finalizadosHoje =')));
const conf=[{conferido_em:'2026-12-14T17:00:00Z'},{conferido_em:'2026-12-15T00:30:00Z'}];
prova('A018',vm.runInNewContext(contagemDia+'\nfinalizadosHoje',{conf,Date:class extends Date {constructor(){super('2026-12-15T01:00:00Z')}}}),1);
const relhtml=lerJS('checkout/painel/relatorios-galpao.html'),casa={id:'girassol',nome:'Girassol'},antigo=hist([]),pedidos=[];
const ui={carregando:false,indice:inv.indexar([produto('X',23)]),$:()=>({}),avisar:vazio,ruas,todosOsPredios:()=>[],sel:[],INV:inv,pTudo:antigo,pJanela:janela([]),desenhar:vazio,desenharSaidas:vazio,desenharCaminho:vazio,desenharParado:vazio,pedir:async url=>{pedidos.push(url);return {j:{ruas,produtos:[produto('X',3)],vizinha:{id:'good'}}}}};
vm.runInNewContext(relhtml.slice(relhtml.indexOf('async function carregar(){'),relhtml.indexOf('function desenhar(){')),ui);
await ui.carregar();prova('A028',[pedidos.length,ui.pTudo===antigo,ui.indice.porEnd[codigo][0].qtd],[2,true,3]);
Object.assign(ui,{SAI:painelLib('relatorio-saidas'),REL:painelLib('relatorio-estoque'),CASA:casa,sDias:30,sMetrica:'unidades',sResp:janela(lista),cResp:null,empresaSel:'good',sFiltro:null,desenharEmpresas:vazio});
const fn=text=>{const i=relhtml.indexOf(text);assert(i>=0);return relhtml.slice(i,relhtml.indexOf('\n}',i)+2)};
const trecho=fn('function desenharSaidas()');
const trecho2=relhtml.slice(relhtml.indexOf('function vizinhaConhecida()'),relhtml.indexOf('function desenharEmpresas()'));
const dado32=vm.runInNewContext(trecho2+trecho.slice(0,trecho.indexOf('sRel = temPlanta'))+'return [emp,Boolean(falta),respVer.saidas.length]}\ndesenharSaidas()',ui);
prova('A032',Array.from(dado32),['good',false,0]);
const bateria=require(path.resolve('scripts/verifica-bateria.js'));
const nome='falha-sintetica.cjs';
const motivo='MARCA DA ASSERCAO';
fs.writeFileSync(file(nome),"require('node:fs').writeSync(2,'"+motivo+"'+'x'.repeat(500));process.exitCode=1");
let falhou='';
await bateria.rodarBateria([{dir,nome}],{log:vazio,falha:s=>{falhou=s}});
prova('A341',[falhou.includes('VERMELHO'),falhou.includes(motivo),falhou.endsWith('x'.repeat(300))],[true,false,true]);
const baseVer=file('verificador');
fs.mkdirSync(path.join(baseVer,'empresa'),{recursive:true});
fs.writeFileSync(path.join(baseVer,'avulsa.html'),'<script>const = ;</script>');
fs.writeFileSync(path.join(baseVer,'empresa/painel.html'),'<script>const valido=true</script><script type="text/javascript">let = ;</script>');
const ver=fs.readFileSync('scripts/verifica.js','utf8');
const validos=[],erros=[];
vm.runInNewContext(ver.slice(ver.indexOf('// ── 1) node --check'),ver.indexOf('// ── 3) espelhos')),{cfg:{modulos:['empresa']},RAIZ:baseVer,fs,path,os:{tmpdir:()=>dir},cp:require('node:child_process'),console,ok:x=>validos.push(x),falha:x=>erros.push(x)});
prova('A342',[validos.length,erros.length],[2,0]);
const caminhos=['lib/checkout/painel/dashboard.html','lib/checkout/painel/localizacao.html','toolbox-extensao/ct-esteira.js'];
const conteudos=caminhos.map(f=>fs.readFileSync(f,'utf8'));
prova('A343',conteudos.map(t=>t.trimEnd().split('\n').length),[4478,3155,3537]);
prova('A344',['fmtPrecoBr','baixarCategorias'].map(n=>conteudos[2].split(n).length-1),[1,1]);
const dir19=file('ciclo'),ped19=Array.from({length:100},(_,i)=>({id:i+1,numero:String(i+1),situacao:{id:9},loja:{id:1}})),man19=Object.fromEntries([...ped19,{id:101}].map(p=>[p.id,{...p,tem_etiqueta:true,etiqueta_anexada:true,tem_danfe:true,servico:'teste',flex:false,schema:1}]));
fs.mkdirSync(path.join(dir19,'101'),{recursive:true});
const anexo=path.join(dir19,'101/etiqueta.zpl');
fs.writeFileSync(anexo,'^XA^XZ');
let paginas=0;
const base19={...cfg,envOperadores:'TESTE_OP',envAdmin:'TESTE_ADM',PAUSA_MS:1,CACHE_DIR:dir19,MANIFEST_FILE:path.join(dir19,'manifest.json'),SIT_ATENDIDO:9,SYNC_ON:false,SCHEMA:1,manifest:()=>man19,salvarManifest:vazio,readJson:(f,d)=>d,writeJson:()=>true,sleep:async()=>{},ensureDir:vazio,LOJA_MKT:{},JANELA_DIAS:60,ETIQ_FORMATO:'zpl',skuEanCache:()=>({}),locCache:()=>({}),dataISO:d=>new Date(d).toISOString().slice(0,10),BLING_BASE:'mock:',garantirToken:vazio,SKU_EAN_FILE:'x',LOC_FILE:'x',EAN_INDEX_FILE:'x',RESERVA_TTL_MS:1};
global.fetch=async u=>{paginas++;return {ok:true,status:200,text:async()=>u.includes('&pagina=1&')?JSON.stringify({data:ped19}):'{'}};
base19.blingGet=lib('checkout/base-funcoes').criar(base19).blingGet;
const c19=lib('checkout/ciclo-empresa').criarCiclo({base:base19,prefixoEnv:'TESTE',empresaFiscal:'good',mlTokenManager:vazio,mlApi:vazio,fetch:vazio,nf:{},etiquetas:{},comum:{kitIncompletoNoCache:()=>false,ehFlex:()=>false},produtos:{limparProdCache:vazio},arquivo:{purgar:vazio,purgarArquivo:vazio,purgarConferidos:vazio},separacao:{montarSeparacao:()=>({linhas:[]})},fullAtivo:false});
const sum19=await c19.rodarCiclo();global.fetch=original;
prova('A019',[paginas,sum19.total,sum19.reconciliacao,fs.existsSync(anexo)],[2,100,'ok',false]);
}
conferir().finally(()=>fs.rmSync(dir,{recursive:true,force:true})).catch(e=>{console.error(e);process.exitCode=1});
````

</details>

<details><summary>Mover · tests/fiscal-mais.cjs · A044, A049, A060, A061, A068, A069, A071, A072, A080, A087–A089</summary>

#### `tests/fiscal-mais.cjs`

````js
'use strict';
// Rode da raiz do Mover, ao lado de fiscal.cjs. Só os cenários em memória mudam.
const fs=require('node:fs'),assert=require('node:assert/strict');
let src=fs.readFileSync(require('node:path').join(__dirname,'fiscal.cjs'),'utf8').replace(/\r\n/g,'\n');
function trocar(a,b){
 assert.equal(src.split(a).length,2,'Rever fiscal.cjs em '+a);
 src=src.replace(a,()=>b);
}
trocar("await recuperar();await canario();await pedidos();await notas();\n await filas();montagem();await full();await magalu();",
 "await recuperar();await canario();await notas();await filas();await montagem();await magalu();");
trocar("process.env.NF_COOL='0'","process.env.NF_COOL='30'");
trocar("etapa++;","etapa++;const agora=Date.now;Date.now=()=>agora()+31*60000;");
trocar("prova(full?68:69","Date.now=agora;prova(full?68:69");

// A044 e A049. O adaptador pagina o ML e determina o tipo de envio.
trocar("const mlTokenManager={garantirTokenML:vazio};","const mlTokenManager={garantirTokenML:async()=>true};");
trocar("fetch:api,LOJA_MKT:{1:'ml'},irmasDoPack:()=>null","fetch:api,LOJA_MKT:{1:'ml'},irmasDoPack:lib('checkout/packs-ml').criar({MLB_FILE:()=>'',readJson:()=>({tarifas:{}})})._irmasDoPack");
trocar("if(p==='P')",`
 if(p==='me')return res({id:1});
 if(p==='search')return res({results:[...outras,'X','Y'].map(id=>({id,status:'paid',
  pack_id:['X','Y'].includes(id)?'P':undefined,date_created:new Date(Date.now()-864e5).toISOString()})),paging:{total:10}});
 if(p==='P')`);
trocar("if(p==='S')return res({destination:","if(p==='S')return res({logistic_type:'cross_docking',destination:");
trocar("lib('canario-marketplace').conferir({...can,listarNoMarketplace:async()=>[...outras,'X','Y']},3,['ml'])","can.conferir(3,['ml'])");
trocar("let ruim=false,imp=0;","const outros=['Q','R','S','T'];let depois=false,ruim=false,imp=0;");
trocar("de>data(20)?[]:[{loja:{id:1},numeroLoja:'Z'}]",`[...outros,...(!depois||de>data(20)?[]:['Z'])].map(numeroLoja=>({numeroLoja,loja:{id:1}}))`);
trocar("fetch:async u=>res(u.endsWith('/users/me')?{id:1}:u.includes('/orders/search')?{results:[],paging:{total:5}}:{})",`fetch:async u=>{
 if(u.includes('/orders/search')){
  const q=new URL(u).searchParams,t=new Date(Date.now()-20*864e5);
  const ok=t>=new Date(q.get('order.date_created.from')) && t<=new Date(q.get('order.date_created.to'));
  const results=ok?[...outros,'Z'].map(id=>({id,status:'paid',date_created:t.toISOString()})):[];
  return res({results,paging:{total:results.length}});
 }
 return res(u.endsWith('/users/me')?{id:1}:u.includes('/orders/')?{shipping:{id:1}}:{logistic_type:'cross_docking'});
 }`);
trocar("const existe=(await can.","const alerta=await can.conferir(30,['ml']);assert.deepEqual(alerta.por_canal.ml.exemplos,['Z']);depois=true;const existe=(await can.");
trocar("const alerta={ok:true,alertas:[{canal:'ml',faltando:1}],por_canal:{ml:{exemplos:['Z']}}};",'');
trocar("prova(49,existe&&imp===2,[existe,imp]);","assert.ok(existe);prova(49,imp>0,imp);return;");

// A060. A mesma série 1 sem vínculo deve ficar retida.
trocar("nf=nova;await fluxo().corrigirNFsPendentes();",`
 net=async u=>u.includes('/orders/')?res({shipping:{id:1}}):res({logistic_type:'cross_docking',status:'shipped'});
 const cl=f('classificar-full-ml').criarClassificadorFullML({mlTokenManager:{garantirTokenML:vazio}});
 nf={...nova,serie:1};await fluxo({},cl).corrigirNFsPendentes();
 assert.equal(envios,0);assert.equal(nova.loja.numero,'71');
 nf.numeroPedidoLoja=nova.loja.numero;await fluxo({},cl).corrigirNFsPendentes();`);

// A071. Mesmo tipo como controle, depois duas manuais simultâneas.
trocar("prova(71,envios===2,[envios,m.getEstadoRetrySEFAZ().lista.length]);",`
 const tipos=[envios,m.getEstadoRetrySEFAZ().lista.length];
 envios=0;const igual=fluxo();await igual.retryNFManual(1);await igual.corrigirNFsPendentes();
 assert.deepEqual([envios,igual.getEstadoRetrySEFAZ().lista.length],[1,1]);
 envios=0;const par=fluxo();await Promise.all([par.retryNFManual('1'),par.retryNFManual('1')]);
 prova(71,tipos[0]>1||envios>1,{tipos,simultaneas:envios});`);

// A061 e A072. Só conta o POST do adaptador real, com HTTP local simulado.
trocar('let enviados=0,nativo=0;',`let enviados=0,nativo=0,sub='invoice_pending';
 net=async(u,o)=>{
   if(u.includes('/orders/'))return res({shipping:{id:1}});
   if(u==='simulado')return {ok:true,text:async()=>'<xml/>'};
   if(o.method==='POST'){assert.match(u,/invoice_data/);enviados++;return res({})}
   return res({status:'pending',substatus:sub});
 };`);
trocar('mlApi:{enviarNFeParaML:async()=>{enviados++}}',"mlApi:f('ml-api').criarMlApi({rotulo})");
trocar('prova(72,enviados===1&&nativo===1,[enviados,nativo]);',`
 const antes=enviados;sub='ready_to_print';await novo([nota],async()=>({...nota,situacao:2})).rotinaNFeML();assert.equal(enviados,antes);
 prova(72,enviados>0||nativo>0,{enviados,nativo});`);

// A080. Usa o F3 real com as opções capturadas na montagem de duas lojas.
trocar("montarEmpresa(id,{registro})","montarEmpresa(id,{registro,excecoes:{dirDados:path.join(dir,id)}})");
trocar('function montagem(){','async function montagem(){');
trocar('prova(80,pasta.length===2&&pasta[0]===pasta[1]&&sem.length===2,[new Set(pasta).size,sem.length]);',`
 assert.equal(f3.length,2);const avisos=[];
 for(const [i,c] of f3.entries()){
  assert.ok(pasta[i]===dir||path.resolve(pasta[i]).startsWith(dir+path.sep));
  const nf={id:306,numeroPedidoLoja:String(90+i),loja:{id:1},xml:'simulado',situacao:5};
  const pecas={tokenManager:{garantirToken:vazio},mlTokenManager:{garantirTokenML:vazio},
   mlApi:{enviarNFeParaML:async()=>{throw Error('wrong_receiver_zipcode')}},
   blingApi:{ME_LOJA_IDS:[1],getNFesAutorizadas:async()=>[nf],getNFeDetalhe:async()=>nf,
    jaProcessado:()=>false,marcarProcessado:()=>{}}};
  await f('nfe-ml-fluxo').criarFluxoNFeML({...c,pecas}).rotinaNFeML();
  const aviso=lib('nf-travadas').lista(pasta[i]).find(x=>x.nfe_id===306);
  assert.equal(aviso.pedido_ml,nf.numeroPedidoLoja);avisos.push(aviso.tentativas);
 }
 prova(80,avisos[1]>1||sem.length>0,{avisos,semVigia:sem.length});`);

// A088. Passa pela trava real do disparo manual, uma empresa por vez.
trocar("const ciclo=()=>m.nfRotina('local',['good']);",`const ciclo=async()=>{
 assert.ok(m.nfDisparar('manual',['good']).disparou);
 for(let i=0;i<100&&!m.nfLerEstado().fim;i++)await new Promise(setImmediate);
 const r=m.nfLerEstado();assert.ok(r.fim);return r;
};`);
trocar('r.fim=new relogio().toISOString();m.nfRegistrarVerificados(r);','');
const casos='A044 A049 A060 A061 A068 A069 A071 A072 A080 A087 A088 A089'.split(' ');
trocar('const dir=fs.mkdtempSync','if(!filtro.length)filtro.push(...casos);for(const id of filtro) assert.ok(casos.includes(id),id);const dir=fs.mkdtempSync');
new Function('require','assert','casos',src)(require,assert,casos);
````

</details>

<details><summary>Mover · tests/fiscal.cjs · A044–A091</summary>

#### `tests/fiscal.cjs`

````js
'use strict';
// Rodar na raiz do Mover. Sem argumentos, reproduz a versão auditada.
// --corrigido cobra a ausência dos sintomas. Filtre por fichas, por exemplo A044 A045.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const args=process.argv.slice(2), filtro=args.filter(x=>/^A\d{3}$/.test(x));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fiscal-'));
const lib=n=>require(path.resolve('lib',n)), f=n=>lib('fiscal/'+n);
const vazio=async()=>{}, res=(d,status=200)=>({ok:status===200,status,json:async()=>d});
function prova(n,sintoma,dado){
 const id='A'+String(n).padStart(3,'0');
 if(filtro.length&&!filtro.includes(id))return;
 console.log(id, sintoma?'reproduz':'não observado',dado);
 if(!!sintoma===args.includes('--corrigido'))process.exitCode=1;
}
async function recuperar(){
 process.env.CANARIO_MAX_AUTO='5';process.env.FISCAL_LOJA='1';
 const antes=ritmo,gravados=[], pack=[{id:'X'},{id:'Y'}];
 let falha=false;
 const api=async(u,o={})=>{
  const p=new URL(u).pathname.split('/').pop();
  if(p==='billing_info'||(falha&&p==='Y'))return res({},503);
  if(p==='P')return res({orders:pack});
  if(p==='S')return res({destination:{shipping_address:{zip_code:'00000000'}}});
  if(p==='X'||p==='Y')return res({id:p,pack_id:'P',status:'paid',shipping:{id:'S'},order_items:[{item:{seller_sku:p},quantity:1,unit_price:4}]});
  if(p==='produtos')return res({data:[{id:2,codigo:'Y'}]});
  if(p==='contatos')return res({data:[{id:7}]});
  if(p==='vendas'){gravados.push(JSON.parse(o.body));return res({data:{id:gravados.length}})}
  throw Error(p);
 };
 const mlTokenManager={garantirTokenML:vazio};
 const imp=lib('importar-pedido-ml').criarImportadorMl({rotulo:'local',tokenManager:{garantirToken:vazio},mlTokenManager,nfBlingApi:{intermediador:()=>({})},envMeLojaIds:'FISCAL_LOJA',fetch:api});
 const outras=Array.from('abcdefgh');
 const can=lib('checkout/canario-empresa').criarCanarioDaEmpresa('girassol',{
  mlTokenManager:()=>mlTokenManager,importarPedido:()=>imp,
  deps:()=>({CACHE_DIR:dir,fetch:api,LOJA_MKT:{1:'ml'},irmasDoPack:()=>null,
   blingGet:async()=>({ok:true,data:{data:[...outras.map(numeroLoja=>({numeroLoja,loja:{id:1}})),...gravados]}})})});
 const rel=await lib('canario-marketplace').conferir({...can,listarNoMarketplace:async()=>[...outras,'X','Y']},3,['ml']);
 await can.consertar(rel);
 prova(85,gravados.length>0&&ritmo===antes,['importador',ritmo-antes]);
 prova(44,gravados.length===2&&gravados.every(g=>g.itens.length===2),gravados.map(g=>g.itens.length));
 const g=gravados[0];
 prova(45,g?.itens.some(i=>i.codigo==='X'&&i.produto?.id===2),g?.itens.map(i=>[i.codigo,i.produto?.id]));
 prova(47,g?.contato?.id===7,g?.contato?.id);
 prova(48,g?.transporte?.etiqueta?.cep==='',g?.transporte?.etiqueta?.cep?.length);
 falha=true;gravados.length=0;
 await imp.testarImportarPedido('X',true).catch(vazio);
 prova(46,gravados[0]?.itens?.length===1,gravados[0]?.itens?.length);
}
process.env.CACHE_DIR=dir;
const Module=require('node:module'), original=Module._load;
let ritmo=0;
let net=async()=>{throw Error('sem rede')};
const fake=(...a)=>net(...a);
Module._load=function(id,...a){
 if(id==='node-fetch')return fake;
 if(id.endsWith('bling-ritmo'))return {_interno:{contaCanonica:x=>x,permissao(){ritmo++;return {ok:true}},aviso429(){ritmo++}}};
 return original.call(this,id,...a);
};
global.fetch=fake;
async function pedidos(){
 const rotulo='LOCAL', x='CONF_NENHUM';
 process.env.EMITIR_NF_ESPERA_MIN='0'; process.env.CONF_PAUSA='0';
 const novo=()=>f('bling-api').criarBlingApi({rotulo,envPausaMs:'CONF_PAUSA',envGetPausaMs:'CONF_PAUSA',envMaxPaginas:x,envMaxPaginasNfe:x,envJanelaUltimosDias:x,envMeLojaIds:'FISCAL_LOJA',envSituacaoAguardando:x});
 const b=novo(),ped={id:1,loja:{id:1},numeroLoja:'Z',situacao:{id:b.SITUACAO_AGUARDANDO}};
 const req=[];
 const D=Date;let hora;
 try{
  global.Date=class extends D{constructor(...a){super(...(a.length?a:[hora]))}static now(){return hora}};
  hora=D.parse('2026-12-14T20:59-03:00');
  process.env.CONF_MAX='1';let n=0;
  const p={...ped,situacao:{id:9}};
  const m=f('fluxos-pedidos').criarFluxosPedidos({rotulo,envMaxPedidosF1:x,envMaxPedidosF2:x,envF1RemoveMax:'CONF_MAX',envF1RemoveEsperaMin:x,
   pecas:{tokenManager:{garantirToken:vazio},mlTokenManager:{garantirTokenML:async()=>true},
    mlApi:{getShipmentInfo:async()=>1,getShipmentSubstatus:async()=>({status:'pending',substatus:'buffered'})},
    blingApi:{...b,getPedidosPorStatus:async()=>[p],getPedidoDetalhe:async()=>p,alterarSituacao:async()=>{n++}}}});
  const contar=async()=>{await m.rotinaExpediente();return n};
  const marcos=[await contar(),await contar()];hora+=120000;
  marcos.push(await contar());hora+=10800000;b.limparMemoriaAntiga();
  marcos.push(await contar());
  prova(91,marcos.join()==='1,1,2,2',marcos);
 }finally{global.Date=D}
 net=async(u,o)=>{req.push(o.method);if(req.length===1)throw Error('resposta perdida');return res({})};
 await b.alterarSituacao(null,1,9).catch(vazio);
 prova(54,req.join()==='PATCH,PATCH',req);
 let maxP=0,maxN=0;
 net=async u=>{
  const n=+new URL(u).searchParams.get('pagina');
  if(u.includes('/nfe?')){maxN=n;return res({data:n<=8?Array(100).fill({}):[ped]})}
  maxP=n;return res({data:n<=5?Array(100).fill({situacao:{id:9}}):[ped]})
 };
 const ps=await b.getPedidosPorStatus(null,ped.situacao.id);
 await b.getNFesAutorizadas(null);
 prova(57,maxP===5&&maxN===8&&!ps.length,[maxP,maxN]);
 const erros=(status)=>({...res({},status),text:async()=>''});
 async function rodada(modo,n=1) {
  let post=0,patch=0,det=0;
  const f1=['ausente','falha','outras'].includes(modo);
  const p={...ped,situacao:{id:f1?9:ped.situacao.id}};
  if(modo==='ambigua')p.itens=[{codigo:'Q'}];const lista=[p];
  if(modo==='outras')for(let id=2;id<=41;id++)lista.push({...p,id,loja:{id:2}});
  net=async u=>modo==='falha'?erros(u.includes('/packs/')?503:404)
    :res(u.includes('/orders/')?{shipping:{id:4}}:['nota','ambigua'].includes(modo)?{substatus:'invoice_pending'}:modo==='cancelado'?{status:'cancelled'}:modo==='vazio'?{}:{status:'ready_to_ship'});
  const criar=()=>f('fluxos-pedidos').criarFluxosPedidos({rotulo,envMaxPedidosF1:x,envMaxPedidosF2:x,envF1RemoveMax:x,envF1RemoveEsperaMin:x,
   pecas:{tokenManager:{garantirToken:vazio},mlTokenManager:{garantirTokenML:async()=>{if(modo==='ausente')throw Error('ML offline');return true}},
    mlApi:f('ml-api').criarMlApi({rotulo}),blingApi:{...novo(),getPedidosPorStatus:async()=>lista,getPedidoDetalhe:async(_,id)=>{det++;if(modo==='antigo')throw Error('falha');return lista.find(v=>v.id===id)},
    alterarSituacao:async()=>{patch++},gerarNFeDoPedido:async()=>{post++;return {ambiguo:true}}}}});
  const executar=async()=>{const m=criar(); for(let i=0;i<n;i++)await (f1?m.rotinaExpediente():m.rotinaManha())};
  await executar(); const inicial=post;
  if(modo==='ambigua')await executar();
  return {post,inicial,patch,det};
 }
 for(const [id,modo,n] of [[51,'vazio'],[51,'cancelado'],[52,'ausente'],[52,'falha'],[53,'antigo'],[55,'inalterado',2],[56,'outras',2],[58,'nota',2]]){
  const r=await rodada(modo,n);
  prova(id,id===56?!r.det:id===58?r.inicial===1:id===55?r.det===1&&r.patch===1:r.patch>0,[modo,r]);
  if(id===58){const z=await rodada('ambigua',2);prova(59,z.post===2,z.post)}
 }
}
async function notas(){
 process.env.IE_CACHE_DIR=dir; process.env.NF_COOL='0';
 delete process.env.SINTEGRA_TOKEN;
 const nfTokenManager={garantirTokenNF:vazio};
 const modelo={id:1,numeroPedidoLoja:'71',serie:1,situacao:1,loja:{id:1},naturezaOperacao:{id:2},contato:{id:3,endereco:{uf:'SP',endereco:'teste'}},dataEmissao:new Date(Date.now()-360000).toISOString()};
 let nf=modelo, envios=0;
 const fluxo=(extras={},ehVendaFullML)=>f('nf-fluxos').criarFluxoNF({
  envCooldown:'NF_COOL',lojasML:[1],ehVendaFullML,nfTokenManager,nfBlingApi:{
   sleepNF:vazio,getNFsParaCorrigir:async()=>[nf],getNFDetalhe:async()=>structuredClone(nf),
   enviarNF:async()=>{envios++},getCidadePorCEP:vazio,...extras}
 });
 for(const caso of [60,62,63]){
  const teste=caso===60;
  let saida,nova,envio=0;
  const id=String(caso),antiga={...modelo,situacao:5,valorNota:5,itens:[{codigo:'Q',valor:5,quantidade:1}]};
  const rota=lib('checkout/rota-nf-conserto').criar({
   empresa:'good',prefixo:'',cacheDir:dir,tokenML:async()=>true,
   validarSessao:()=>true,ehAdmin:()=>true,lerChaveAdmin:()=>null,json:(_,s,b)=>{saida=b},
   blingGet:async p=>({ok:true,data:{data:p.endsWith('/'+id)?antiga:nova}}),
   fetch:async u=>res(u.includes('/orders/')?{shipping:{id:1}}:{status:teste?'shipped':'pending',
    receiver_address:{zip_code:'00000000',street_name:'testes',city:{name:'Teste'},state:{id:'BR-RJ'}}}),
   blingWrite:async(_,p,b)=>{
    if(p==='/nfe'){
      nova={...b,id:99,situacao:1,dataEmissao:modelo.dataEmissao};
      if(!teste){delete nova.itens;delete nova.valorNota}
    }else envio++;
    return {ok:true,status:200,data:{data:nova}};
   }});
  const chamar=acao=>rota({headers:{}},{},{searchParams:new URLSearchParams({nf:id,pedido:caso===63?'72':'71',confirma:'sim',mesmo_ja_enviado:teste?'sim':'nao'})},'GET','/nf-conserto-'+acao);
  await chamar('criar');
  if(caso===63){prova(63,nova?.loja?.numero==='72',nova?.loja?.numero);continue}
  if(!nova)throw Error(saida.etapa);
  await chamar('enviar');
  if(teste){
   nf=nova;await fluxo().corrigirNFsPendentes();
   prova(60,saida.etapa==='nota_de_teste'&&envios===1,[saida.etapa,envios]);
  }else{
   prova(62,envio===1,[saida.etapa,envio]);
  }
 }
 let uf,put,cadastro;
 process.env.NF_PRAZO_LEITURA_MS='30';
 const api=f('nf-bling-api').criarNfBlingApi({rotulo:'LOCAL',nfTokenManager,envPausa:'CONF_PAUSA',intermediadorCnpj:'0',intermediadorNome:'padrao',pastaCacheIE:dir});
 let sinal, corpo;
 net=async(u,o)=>{sinal=o.signal;return {status:500,text:()=>new Promise(r=>{corpo=r})}};
 const pend=api.getNFDetalhe(null,8);
 await new Promise(r=>setTimeout(r,120));
 prova(77,corpo&&!sinal.aborted&&!api.prazosEstourados(),sinal.aborted);
 net=async()=>({ok:true,status:200,text:async()=>'{}'});
 corpo('erro');await pend;
 const vigia=f('situacao-vigia').criar({dirTravadas:dir,listar:async()=>[],confirmar:(id,d)=>api.nfEstaEmConsulta(null,id,d)});
 await vigia.reconciliar([{id:31,dataEmissao:'2026-12-14 17:30:00'}]);
 vigia.receberResultados([{id:31,via:'sem_resposta'},{id:32,via:'sem_resposta'}]);
 const saiu=await vigia.reconciliar([]);
 prova(78,saiu.saiu===2,saiu.saiu);
 const doc='0'.repeat(14);
 net=async(u,o)=>{put=JSON.parse(o.body);return res({})};
 nf={...modelo,intermediador:{nomeUsuario:'origem'},parcelas:[{}],contato:{id:3,numeroDocumento:doc,endereco:{uf:'SP',endereco:'teste',cep:'00000000'}}};
 await fluxo({getCidadePorCEP:async()=>({municipio:'Teste',uf:'RJ'}),getContato:async()=>({}),atualizarIEContato:async(a,b,c,v)=>{cadastro=v},getIEPorCNPJ:async(_,u)=>{uf=u;return {ie:u,contribuinte:1}},salvarNF:api.salvarNF}).corrigirNFsPendentes();
 prova(64,uf==='SP'&&put?.contato.endereco.uf==='RJ'&&cadastro==='SP',[uf,put?.contato.endereco.uf,cadastro]);
 prova(65,put?.intermediador.nomeUsuario==='padrao'&&!put.parcelas.length,put?.parcelas.length);
 net=async()=>res({registrations:[{enabled:false,state:'SP',number:'1'}]});
 const ie=await api.getIEPorCNPJ(doc,'SP');prova(66,ie?.contribuinte===1,ie?.contribuinte);
 let n=0;net=async()=>{n++;return res({},503)};
 for(let i=0;i<2;i++)await api.getIEPorCNPJ(doc,'RJ');prova(67,n===1,n);
 nf=modelo;
 const classificar=f('classificar-full-ml').criarClassificadorFullML({mlTokenManager:{garantirTokenML:vazio}});
 for(const full of [true,false]){
  envios=0;
  let etapa=0;net=async u=>u.includes('/orders/')?res({shipping:{id:1}}):etapa?res({},full?503:200):res(full?{logistic_type:'fulfillment'}:{substatus:'manufacturing'});
  const m=fluxo({},classificar);await m.corrigirNFsPendentes();etapa++;
  await m.corrigirNFsPendentes();const antes=envios;
  if(full)await fluxo({},classificar).corrigirNFsPendentes();
  prova(full?68:69,envios===1&&(!full||!antes),[antes,envios]);
 }
 envios=0;
 for(const situacao of [10,null,'5']){nf={...modelo,situacao};await fluxo().retryNFManual('1')}
 prova(70,envios===3,envios);
 nf=modelo;envios=0;const m=fluxo();await m.retryNFManual('1');await m.corrigirNFsPendentes();
 prova(71,envios===2,[envios,m.getEstadoRetrySEFAZ().lista.length]);
}
async function filas(){
 const t=lib('nf-travadas'),reg=f('nf-conserto-registro'),x='CONF_NENHUM',rotulo='localf3';
 const nota={id:99,loja:{id:1},numeroPedidoLoja:'72',situacao:5,xml:'simulado'};
 let enviados=0,nativo=0;
 const novo=(lista,det)=>f('nfe-ml-fluxo').criarFluxoNFeML({rotulo,dirTravadas:dir,envMaxNfeMl:x,envNfJanelaDias:x,envF3MaxChecagens:x,
  pecas:{tokenManager:{garantirToken:vazio},mlTokenManager:{garantirTokenML:vazio},mlApi:{enviarNFeParaML:async()=>{enviados++}},
   blingApi:{ME_LOJA_IDS:[1],getNFesAutorizadas:async()=>lista,getNFeDetalhe:det,jaProcessado:()=>false,marcarProcessado:()=>{},enviarNFeParaLojaVirtual:async()=>{nativo++}}}});
 const aviso={nfeId:82,pedidoML:'72',erro:'wrong_receiver_zipcode'};
 t.registrar(dir,aviso);reg.abrir(dir,82,{pedido_ml:'72'});reg.fechar(dir,82,nota);
 await novo([nota],async()=>nota).rotinaNFeML();
 let total;
 const antigas=lib('checkout/rota-nf-conserto-antigas').criar({empresa:'good',cacheDir:dir,prefixo:'',lerChaveAdmin:()=>null,validarSessao:()=>true,ehAdmin:()=>true,blingGet:vazio,json:(_,s,d)=>{total=d.total}});
 await antigas({headers:{}},{},{searchParams:new URLSearchParams()},'GET','/nf-conserto-antigas');
 prova(61,enviados===1&&!t.lista(dir).length&&!reg.de(dir,82).no_ml_em&&total===0,[enviados,t.lista(dir).length,total]);
 enviados=0;
 const m=novo([nota],async()=>({...nota,situacao:2}));
 await m.rotinaNFeML();await m.enviarNFeUnica(99).catch(vazio);
 prova(72,enviados===1&&nativo===1,[enviados,nativo]);
 let lidas=[];
 const fila=novo(Array.from({length:61},(_,i)=>({id:i+1})),async(_,id)=>{lidas.push(id);return {...nota,loja:{id:id===1?1:2}}});
 await fila.rotinaNFeML();await fila.rotinaNFeML();
 prova(73,lidas.length===120&&!lidas.includes(1),lidas.length);
 const q2=f('f2-adiados'),q3=f('f3-aguardando-ml');
 for(const q of [q2,q3]){
  q.registrar('eio',1);
  const ler=fs.readFileSync;let ok;
  try{
   fs.readFileSync=function(p,...a){if(p===q.arquivo('eio'))throw Object.assign(Error('EIO'),{code:'EIO'});return ler(p,...a)};
   ok=q.registrar('eio',2);
  }finally{fs.readFileSync=ler}
  prova(74,ok&&!q.ler('eio')[1],Object.keys(q.ler('eio')));
 }
 q2.registrar(rotulo,12);q3.registrar(rotulo,13,{pedido_ml:'15'});
 await f('fluxos-pedidos').criarFluxosPedidos({rotulo,envMaxPedidosF1:x,envMaxPedidosF2:x,envF1RemoveMax:x,envF1RemoveEsperaMin:x,
  pecas:{tokenManager:{garantirToken:vazio},mlTokenManager:{garantirTokenML:vazio},mlApi:{},blingApi:{getPeriodo:()=>({}),SITUACAO_AGUARDANDO:7,getPedidosPorStatus:async()=>[],getPedidoDetalhe:async()=>({situacao:{}})}}}).rotinaManha();
 await novo([],async()=>null).rotinaNFeML();
 const saldos=[Object.keys(q2.ler(rotulo)).length,Object.keys(q3.ler(rotulo)).length];
 prova(75,saldos.every(n=>!n),saldos);
 let soltar,consultas=0;
 const preso=novo([nota],async()=>{consultas++;return new Promise(resolve=>{soltar=resolve})});
 const rodando=preso.rotinaNFeML();
 await new Promise(setImmediate);await preso.rotinaNFeML();soltar(null);await rodando;
 prova(76,consultas===1,consultas);
 const escrever=fs.writeFileSync;let resolveu;
 t.registrar(dir,aviso);
 try{
  fs.writeFileSync=(p,...a)=>{if(p===path.join(dir,'_nf_travadas.json'))throw Object.assign(Error('cheio'),{code:'ENOSPC'});return escrever(p,...a)};
  resolveu=t.resolver(dir,82);
 }finally{fs.writeFileSync=escrever}
 prova(79,resolveu&&t.estaTravada(dir,82),[resolveu,!!t.estaTravada(dir,82)]);
}
const raiz=Module.createRequire(path.resolve('package.json'));
const zipDe=itens=>{const z=new (raiz('adm-zip'))();for(const [nome,txt] of itens)z.addFile(nome,Buffer.from(txt));return z.toBuffer()};
const chave=n=>String(n).padStart(44,'0');
const xml=n=>'<infNFe Id="NFe'+chave(n)+'"><tpNF>1</tpNF></infNFe>';
async function full(){
 const data=process.env.ML_FULL_DIR=path.join(dir,'ml'),pasta=path.join(data,'saida'),emp='good';
 fs.mkdirSync(pasta,{recursive:true});
 const a=raiz('./ml-full'), m=a._interno;
 const selecao=a.vigiaSelecionar(['lojaextra'],['lojaextra']);
 const nova=a.vigiaDiaria(selecao.ativas);
 prova(86,nova[0]?.resultado==='empresa_desconhecida',nova[0]?.resultado);
 m._trocarBlingTokensParaTeste({good:()=>({garantirToken:async()=>true})});
 const js=d=>({status:200,text:async()=>JSON.stringify(d)});
 let n=0;
 m._trocarFetchParaTeste(async()=>js({data:++n===1?[null]:[]}));
 const antes=ritmo;
 const r=await m.blingTemChave(null,chave(1),8,'saida');
 prova(81,r.verificada&&!r.esta_no_bling,[r.verificada,r.esta_no_bling,n]);
 m._trocarFetchParaTeste(async()=>({status:429,text:async()=>''}));
 const falha=await m.blingTemChave(null,chave(1),8,'saida');
 prova(85,ritmo===antes&&n===2&&!falha.verificada,['Full',ritmo-antes,falha.erro]);
 const lote=async(k,presente)=>{
  const z=zipDe([['Canceladas/4_'+chave(k)+'-procNFe.xml',xml(k)]]);
  m._trocarFetchParaTeste(async u=>{
   if(u.endsWith('/users/me'))return js({id:3});
   if(u.includes('/period/stream'))return {status:200,buffer:async()=>z};
   if(!presente)return js({data:[]});
   return js({data:u.includes('/nfe?')?[{id:7}]:{id:7,situacao:5,chaveAcesso:chave(k)}});
  });
  return m.varrerLote(emp,'20261201','20261202',30,{tokenML:true,tokenBling:true});
 };
 const nome=k=>emp+'-4-'+chave(k)+'.xml', antiga=path.join(pasta,nome(2)), canc=path.join(data,'canceladas-ausentes');
 fs.writeFileSync(antiga,xml(2));
 const mover=fs.renameSync;let res;
 try{
  fs.renameSync=(orig,dst)=>{if(orig===antiga)throw Error('EIO');return mover(orig,dst)};
  res=await lote(2,false);
 }finally{fs.renameSync=mover}
 const visivel=m.listarArquivos(emp,'saida').some(o=>o.arquivo===nome(2));
 prova(82,m._pedacoFechado(res)&&visivel&&res.anomalias?.length,[res.ok,res.nao_conferidas,res.anomalias?.length,visivel]);
 fs.mkdirSync(canc,{recursive:true});
 const pend=path.join(canc,nome(3));
 fs.writeFileSync(pend,xml(3));
 const gravar=fs.writeFileSync;
 try{
  fs.writeFileSync=(p,...a)=>{if(String(p).includes('canceladas-vivas'))throw Error('ENOSPC');return gravar(p,...a)};
  res=await lote(3,true);
 }finally{fs.writeFileSync=gravar}
 const semAviso=!fs.existsSync(path.join(data,'canceladas-vivas',emp+'-'+chave(3)+'.json'));
 prova(83,m._pedacoFechado(res)&&!fs.existsSync(pend)&&semAviso,[res.canceladas_vivas_no_bling?.length,fs.existsSync(pend),semAviso]);
 fs.writeFileSync(pend,xml(3));
 fs.rmSync(antiga,{force:true});
 for(let i=10;i<40;i++)fs.writeFileSync(path.join(pasta,nome(i)),xml(i));
 let viu=false;
 m._trocarFetchParaTeste(async u=>{if(u.includes(chave(3)))viu=true;return js({data:[]})});
 // Apenas encurta a pausa de 350 ms entre leituras simuladas.
 const espera=global.setTimeout;let consultas=[];
 try{
  global.setTimeout=(cb,ms,...a)=>espera(cb,ms===350?0:ms,...a);
  for(let i=0;i<3;i++)consultas.push((await m.reconciliarSalvas(emp,60)).consultas);
 }finally{global.setTimeout=espera}
 prova(84,!viu&&consultas.every(c=>c===60),[consultas,viu]);
}
async function magalu(){
 // Só as rotinas e o corpo da rota, sem iniciar servidor ou cron.
 const arquivo=path.resolve('magalu-oauth/index.js'),src=fs.readFileSync(arquivo,'utf8');
 const req=Module.createRequire(arquivo);
 function bloco(inicio,fim){
  const a=src.indexOf(inicio),b=src.indexOf(fim,a);
  if(a<0||b<a)throw Error('Conferir delimitadores de '+inicio);
  return src.slice(a,b);
 }
 const rotina=bloco('function nfChave(','// Agenda no carregamento do modulo');
 const rota=bloco("if (p === '/magalu/nf-full/ext/registrar'","// ── TESTA SE A SESSAO DO BLING");
 let saida,buf=Buffer.from('PKtruncado'),links=0,preso=false,liberar;
 const relogio=class extends Date{
  constructor(...a){super(...(a.length?a:['2026-12-01T15:30Z']))}
  static now(){return Date.parse('2026-12-01T15:30Z')}
 };
 const inj={
  fs,path,process:{env:{}},Date:relogio,setTimeout:(cb,ms)=>setTimeout(cb,ms===120000?0:ms),
  require:id=>id==='../lib/empresas'?{valida:()=>true}:req(id),
  NF_DIR:path.join(dir,'mag'),NF_EMPRESAS:['good','amb'],NF_DIAS:31,NF_MANTER:20,BLING_IMP:{good:{},amb:{}},
  getAccessToken:vazio,readBody:async b=>b,json:(_,s,d)=>{saida=d},
  fetch:async u=>{
   if(u==='arquivo')return {ok:true,arrayBuffer:()=>preso?new Promise(r=>{liberar=r}):buf};
   links++;return {status:200,text:async()=>JSON.stringify({signed_url:'arquivo'})};
  }
 };
 const m=new Function(...Object.keys(inj),rotina+
  "async function registrar(req){const res={},method='POST',p='/magalu/nf-full/ext/registrar';"+rota+"}\n"+
  'return {nfRotina,nfDisparar,nfRecuperarSeDevido,nfRegistrarVerificados,nfLerVerificados,nfNovasDoArquivo,nfLerImportadas,nfLerEstado,registrar}')( ...Object.values(inj));
 const ciclo=()=>m.nfRotina('local',['good']);
 const r=await ciclo(),item=r.resultado[0];
 r.fim=new relogio().toISOString();m.nfRegistrarVerificados(r);
 const tempo=m.nfLerVerificados().good?.em;
 prova(87,item.ok&&item.notas===null&&tempo===r.fim,[item.ok,item.notas,tempo]);
 const itens=[['a.xml',xml(11)],['b.xml',xml(12)],['c.xml',xml(13)]];
 buf=zipDe(itens.slice(0,1));
 const a=(await ciclo()).resultado[0].arquivo;
 const lote1=m.nfNovasDoArquivo('good',a,'S').novas.length;
 buf=zipDe(itens.slice(0,2));
 const b=(await ciclo()).resultado[0].arquivo;
 const confirmar=arquivo=>m.registrar({empresa:'good',arquivo,tipo:'S',resumo:{}});
 await confirmar(a);
 const novas=()=>m.nfNovasDoArquivo('good',b,'S').novas.length;
 prova(88,a===b&&lote1===1&&saida.chaves_novas===2&&!novas(),[a===b,lote1,saida.chaves_novas,novas()]);
 buf=zipDe(itens);
 const c=(await ciclo()).resultado[0].arquivo;
 const gravar=fs.writeFileSync;
 try{
  fs.writeFileSync=(p,...a)=>{if(String(p).endsWith('_importado-good.json'))throw Error('ENOSPC');return gravar(p,...a)};
  await confirmar(c);
 }finally{fs.writeFileSync=gravar}
 const salvas=m.nfLerImportadas('good').saida.length;
 prova(89,saida.ok&&saida.guardadas_saida===3&&salvas===2,[saida.ok,saida.guardadas_saida,salvas]);
 preso=true;links=0;
 m.nfDisparar('local');
 await new Promise(setImmediate);
 const segundo=m.nfDisparar('local'),rec=m.nfRecuperarSeDevido();
 prova(90,liberar&&links===1&&!segundo.disparou&&rec.motivo==='rodada em andamento',[links,segundo.disparou,rec.motivo]);
 preso=false;liberar(buf);
 for(let i=0;i<20&&!m.nfLerEstado().fim;i++)await new Promise(r=>setTimeout(r,5));
}
async function canario(){
 const cfg=lib('checkout/config-empresa'),real=cfg.configCheckout;
 let ruim=false,imp=0;const data=n=>new Date(Date.now()-n*864e5).toISOString().slice(0,10);
 cfg.configCheckout=x=>({...real(x),ler:()=>true});
 const can=lib('checkout/canario-empresa').criarCanarioDaEmpresa('girassol',{
  mlTokenManager:()=>({garantirTokenML:async()=>true}),
  tiktokOAuth:()=>({chamar:async()=>({ok:true,corpo:{code:0}}),lerToken:()=>true}),
  importarPedido:()=>({testarImportarPedido:async()=>{imp++;return {modo:'CRIADO'}}}),
  deps:()=>({CACHE_DIR:dir,LOJA_MKT:{1:'ml'},irmasDoPack:()=>null,
   blingGet:async u=>{
    const de=new URLSearchParams(u.split('?')[1]).get('dataInicial');
    return {ok:true,data:ruim?{}:{data:de>data(20)?[]:[{loja:{id:1},numeroLoja:'Z'}]}};
   },
   pedirAoSync:async()=>({dados:{resposta:{response:{more:true,order_list:[]}}}}),
   fetch:async u=>res(u.endsWith('/users/me')?{id:1}:u.includes('/orders/search')?{results:[],paging:{total:5}}:{})
  })
 });
 cfg.configCheckout=real;
 const existe=(await can.listarNoBling(data(30),data(0))).ml.has('Z');
 const alerta={ok:true,alertas:[{canal:'ml',faltando:1}],por_canal:{ml:{exemplos:['Z']}}};
 await can.consertar(alerta);ruim=true;
 await can.consertar(alerta);ruim=false;
 prova(49,existe&&imp===2,[existe,imp]);
 await can.consertar({ok:true,alertas:[{canal:'ml',faltando:10}]});
 const r=await can.conferir(1,['ml','shopee','tiktok']);
 await can.consertar(r);
 const resolveu=lib('canario-conserto').historico(dir,1)[0]?.resolvido;
 prova(50,r.ok&&!r.nao_verificados.length&&!r.alertas.length&&resolveu,[r.nao_verificados,resolveu]);
}
function montagem(){
 const f3=[],ant=Module._load;
 const registro={obter:id=>({id,nome:id,slugHttp:'/'+id}),temCapacidade:()=>true,nomeEnv:(id,s)=>id+'_'+s};
 Module._load=function(id,parent,...a){
  if(parent.filename.endsWith('/montar-empresa.js')){
   if(id==='./nfe-ml-fluxo')return {criarFluxoNFeML:c=>{f3.push(c);return {}}};
   if(id==='./criar-modulo')return {criarModuloFiscal:c=>c};
   if(id.endsWith('token-manager'))return {criarTokenManager:()=>({}),criarNfTokenManager:()=>({}),criarMlTokenManager:()=>({garantirTokenML:vazio})};
  }
  return ant.call(this,id,parent,...a);
 };
 try{
  const lojas=['localx','localy'].map(id=>{
   process.env[id+'_ME_LOJA_IDS']='1';
   return f('montar-empresa').montarEmpresa(id,{registro});
  });
  const pasta=f3.map(c=>c.dirTravadas||process.env.CACHE_DIR);
  const sem=lojas.filter(c=>!c.dirTravadas&&!c.pecas.getNFsSituacaoConsulta);
  prova(80,pasta.length===2&&pasta[0]===pasta[1]&&sem.length===2,[new Set(pasta).size,sem.length]);
 }finally{Module._load=ant}
}
(async()=>{
 await recuperar();await canario();await pedidos();await notas();
 await filas();montagem();await full();await magalu();
})().finally(()=>{
 Module._load=original;fs.rmSync(dir,{recursive:true,force:true});
});
````

</details>

<details><summary>Mover · tests/margem.cjs · A092–A100, A126</summary>

#### `tests/margem.cjs`

````js
// Fatias do dashboard da revisão 33f6bd56. Em outra revisão confira os limites das funções.
const eq=require('assert/strict').deepEqual, fs=require('fs'),path=require('path');
const mod=n=>require(path.resolve('lib',n));
const html=fs.readFileSync('lib/checkout/painel/dashboard.html','utf8').split('\n');
const parte=(a,b)=>html.slice(a-1,b).join('\n');
async function cards(){
 let data,ctx={document:{getElementById:()=>({})},MOD:'',render(){},desenharDespesasML(){},desenharDespesasShopee(){},
 intervalo:()=>({de:data,ate:data}),hojeSP:()=>'2026-12-10',
 fetch:async url=>{
   if(url.includes('/historico-longo'))return {status:200,json:async()=>mensal};
   const falha=(data===3&&url.includes('/ml-'))||(data===4&&url.includes('/shopee/'));
   return {status:falha?503:200,json:async()=>falha?{}:{ok:true,categorias:{ads:data===1?15:data===5?0:1},carteira:{sai_do_bolso:data===1?10:data===5?0:1}}}
 }};
 const ver=Function(...Object.keys(ctx),[parte(1393,1393),parte(1486,1486),parte(1465,1479),parte(1594,1607),
  parte(1717,1738),parte(910,933),'return async()=>{await carregarDespesasML();await carregarDespesasShopee();await carregarPrevisaoMes();return [despesasMLper(),despesasSHPper(),PREV_MES.previsto]}'].join('\n'))(...Object.values(ctx));
 for(const [n,a,b] of [[1,15,10],[2,1,1],[1,0,0],[3,0,1],[4,1,0],[5,0,0]]){data=n;eq(await ver(),[a,b,18600000])}
 console.log('A092 A093 A126 retorno sem despesas, 503 como zero, mês truncado projetado');
 const calc=Function('h','const TODOS=[h],diaVenda=()=>"2026-12-01",canalKey=x=>x,aliqDe=()=>10,CFG={taxas:{outro:1}},nomeCanal=x=>x,_plMLFee={};'+parte(2166,2265)+'\n'+parte(3104,3187)+'\nreturn [MC.mc,calcPL(h).mc]');
 const item={itens:[{qtd:1,custo:40,valor_total:100}],valor:100};
 eq(calc({...item,marketplace:'magalu',tarifa_ml:10,mag_frete_copart:8,mag_frete_fonte:'prov'}),[40,32]);
 const shp={...item,marketplace:'shopee',escrow_final:1,renda_canal:80};
 eq(calc({...shp,tarifa_ml:12,frete_mkt:8,frete_vendedor_shopee:8}),[22,22]);
 eq(calc({...shp,tarifa_ml:12,frete_vendedor_shopee:8}),[30,30]);
 eq(calc(shp),[0,30]);
 console.log('A094 A095 A096 topo e detalhe', [40,32],[22,22],[0,30]);
}
async function tk(){
 const venda={id:1,sku:'A',numero_loja:'N',numero_pedido:1,uf:'SP',canal:'tiktok',quantidade:1,data_venda:'2026-12-01',valor_produto:100,valor_nota:100,custo:40,comissao:12,frete_vendedor:0,imposto:10,margem:38,comissao_fonte:'real',frete_fonte:'real'};
 let payload=[],pages=[[{...venda,imposto:null}]];
 const sim=()=>mod('tiktok-completar').completarTarifas({empresa:'amb',lerFinanceiro:()=>({N:{tarifa:15,frete_liquido:-2}}),supaReq:async(e,m,c,b)=>{
 if(m==='GET')return {ok:true,body:JSON.stringify(pages.shift())};
 payload.push([c,b]);return {ok:false}
 }},45);
 const d=await sim();
 eq([payload[0][1].margem,d.ok,d.falhas,d.linhas_atualizadas,d.pedidos_corrigidos,d.tarifa_a_mais_reconhecida],[43,true,1,0,1,3]);
 pages=[[...Array(999).fill({numero_loja:'x'}),venda],[venda]];payload=[];await sim();
 eq(payload.length,2);eq(payload[0][0],payload[1][0]);
 console.log('A098 A099 A100 margem sem imposto, correção sem gravação e mesmo ID 2x');
 let base=[venda];
 global.fetch=async u=>{
   const o=Number(new URL(u).searchParams.get('offset'));
   const page=base.slice(o,o+1000);
   return {ok:true,status:200,json:async()=>page,text:async()=>JSON.stringify(page)}
 };
 const M=require("module"),load=M._load; M._load=function(n,...a){return n==="node-fetch"?global.fetch:load.call(this,n,...a)};
 const handler=mod('checkout/historico').rotasHistorico({empresa:'amb',modulo:'teste',validarSessao:()=>({}),supaCfg:()=>({url:'http://localhost',key:true}),CACHE_DIR:'.',CONFERIDOS_FILE:'',readJson:(_,d)=>d,writeJson:()=>{},ehAdmin:()=>true,blingGet:async()=>({}),nfDoPedido:async()=>null,detalhePedido:async()=>null,sleep:async()=>{},json:(r,s,b)=>r.body=b,histCache:{},PAUSA_MS:0});
 const ler=async (nome,ate='2026-12-01')=>{const r={},url='/teste/historico-'+nome+'?de=2026-12-01&ate='+ate;await handler({method:'GET',headers:{},url},r,new URL('http://localhost'+url));return r.body};
 const a=await ler('longo'),b=await ler('linhas');eq([a.totais.comissao,a.totais.margem,a.totais.financeiro.completo,b.pedidos[0].margem,a.ufs[0].mar,a.skus[0].mar],[18,32,true,38,38,38]);
 base=Array.from({length:60001},(_,i)=>({...venda,canal:'ml',id:i+1,numero_pedido:i+1,valor_nota:i===60000?6000000:100}));
 mensal=await ler('longo','2026-12-10');
 eq([mensal.truncado,mensal.paginas,mensal.totais.faturamento],[true,60,6000000]);
 console.log('A097 margem 32 no agregado e 38 no pedido');
}
let mensal;tk().then(cards).catch(e=>{console.error(e);process.exitCode=1})
````

</details>

<details><summary>Mover · tests/canais.cjs · A101–A112, A114–A116</summary>

#### `tests/canais.cjs`

````js
// Processo separado e dados em memória. Nenhum transporte real.
const assert=require('node:assert/strict'),eq=assert.deepEqual,path=require('node:path');
const lib=n=>require(path.resolve('lib',n));
const mem={}; const readJson=(p,pad)=>structuredClone(mem[p]||pad),writeJson=(p,v)=>mem[p]=structuredClone(v);
const base={CACHE_DIR:'.',readJson,writeJson,path};
global.setTimeout=(f)=>queueMicrotask(f);
const dia='2026-12-31';
async function shp(){
 const s=lib('checkout/shopee-empresa').criarShopeeDaEmpresa({base,prefixo:'/amb-checkout-offline',shopee:()=>({loja:'amb'}),fetch:()=>{throw Error('sem rede')}});
 const d=await s.coletarDevolucoes(45,async (_,q)=>{eq(q.cru,undefined);return {dados:{ok:true,devolucoes:[{return_sn:'r'}]}}});
 eq([d.janelas,d.vistas,!!d.erro],[3,0,true]);
 let chamadas=[];
 const c=await s.coletarCarteira(30,async (_,q)=>{
   chamadas.push(q);
   const itens=Array.from({length:4001},(_,i)=>({transaction_id:q.de+'-'+i}));
   return {dados:{resposta:{response:{transaction_list:itens.slice((q.page-1)*100,q.page*100)}}}};
 });
 eq([chamadas.length,c.erro,c.vistas,Number(chamadas[0].de)-Number(chamadas[40].ate),!!mem['_shopee_carteira.json'].ok_em],[80,null,8000,60,true]);
 const meio=Number(chamadas[40].ate)+30;
 eq(chamadas.some(q=>+q.de<=meio&&+q.ate>=meio),false);
 const bruto=await s.coletarDevolucoes(15,async (_,q)=>({dados:{resposta:{response:{more:true,
 return:Array.from({length:50},(_,i)=>({return_sn:q.page+'-'+i}))}}}}));
 eq([bruto.vistas,bruto.erro],[1000,null]);
 const a=lib('shopee-ads');
 let valores={amb:20,good:90};
 const ads=loja=>a.coletarAds({...base,pedirAoSync:async(_,q,l)=>({dados:{resposta:{response:[{date:'31-12-2026',expense:valores[l],broad_gmv:120}]}}})},1,loja);
 const gasto=()=>a.resumoAds(base,dia,dia);
 await ads('amb');eq(gasto().gasto,20);await ads('good');eq(gasto().gasto,90);
 valores.amb=30;await ads('amb');eq(gasto().gasto,30);
 valores.amb=null;eq((await ads('amb')).ok,true);eq([gasto().gasto,gasto().acos],[0,0]);
 const quando=Date.parse(dia+'T22:00:00-03:00')/1000,prox='2027-01-01';
 mem['_shopee_carteira.json']={transacoes:{x:{order_sn:'N',quando,tipo:'ADJUSTMENT_FOR_RR',valor:-10}}};
 const dev=(i,status)=>({order_sn:'N',return_sn:i,status,criado_em:quando,itens:[{sku:'X',qtd:1,devolvido:20}]});
 mem['_shopee_devolucoes.json']={devolucoes:[dev(1,'ACCEPTED'),dev(2,'CANCELLED')]};
 const r=s.resumoShopee(prox,prox);
 eq([s.resumoShopee(dia,dia).carteira.sai_do_bolso,r.carteira.sai_do_bolso,r.devolucoes.por_sku[0].custo_real],[0,10,5]);
 mem['_shopee_devolucoes.json']={devolucoes:[1,2,3].map(i=>dev(i,'ACCEPTED'))};
 eq(s.resumoShopee(prox,prox).devolucoes.custo_real_na_carteira,9.99);
 const vendas=mem['_vendas_dia.json']={a:{data:'2026-12-23',marketplace:'shopee',ads_escrow:20}};
 const soma=()=>s.resumoShopee('2026-12-01',dia).carteira.ads_pago_no_repasse;
 eq(soma(),20);
 const poda=require('fs').readFileSync('lib/checkout/vendas-dia.js','utf8').split('\n').slice(559,564).join('\n');
 Function('hoje','isoD','atual','_gravarDia',poda)(new Date(dia+'T12:00Z'),d=>d.toISOString().slice(0,10),vendas,()=>{});
 eq(soma(),0);
 console.log('A101–A108 reproduzidos com fontes controladas')
}
async function ml(){
 const m=lib('ml-devolucoes'),it={item:{id:1,variation_id:1,seller_sku:'A'},quantity:1,unit_price:100};
 const pedido={order_items:[it]};
 const [linha]=m.itensDaDevolucao([{variation_id:9,return_quantity:1}],{N:pedido},'N');
 eq([linha.variacao_id,linha.sku,linha.valor],['9','A',100]);
 let disk,ctx={path,CACHE_DIR:'.',readJson:(_,pad)=>structuredClone(disk||pad),writeJson:(_,d)=>disk=structuredClone(d)};
 const resumo=()=>m.resumoDevolucoesML(ctx,dia,dia);
 const sim=itens=>({regra:m.REGRA,itens,criado_em:dia+'T12:00:00-03:00'});
 disk={devolucoes:[sim([{sku:'A',valor:null,qtd_devolvida:null}])]};
 let r=await resumo();eq([r.sem_valor,r.por_sku[0].qtd,r.por_sku[0].valor],[1,0,0]);
 disk={devolucoes:[{...sim([linha,{sku:'B',valor:2,qtd_devolvida:2}]),qtd_devolvida:3}]};
 const b=(await resumo()).maiores[0];eq([b.sku,b.qtd_devolvida],['A',3]);
 disk.devolucoes[0].criado_em=dia+'T23:59:59.500-03:00';eq((await resumo()).quantidade,0);
 const collect=()=>m.coletarDevolucoesML(ctx,60);
 const claim=id=>({id,type:'returns',resource_id:'N',date_created:new Date().toISOString(),status:'closed'});
 let consulta={},ret={},leituras=0;
 global.fetch=async u=>({ok:true,status:200,json:async()=>{
 if(u.includes('/users/me'))return {id:1};
 if(u.includes('/claims/search'))return u.includes('=closed')?consulta:{data:[]};
 if(u.endsWith('/returns')){leituras++;return ret}
 if(u.includes('/orders/'))return pedido;
 return {};
 }});
 disk=null;
 let c=await collect();eq([c.ok,c.vistas],[true,0]);
 consulta={data:[claim(1)]};ret={status:'shipped',status_money:'refunded'};await collect();
 ret={status:'delivered',status_money:'refunded'};await collect();
 eq([leituras,disk.devolucoes[1].status_retorno],[1,'shipped']);
 ret={status:'shipped',status_money:'retained'};disk=null;await collect();
 ret={};c=await collect();eq([c.ok,disk.devolucoes[1].dinheiro],[true,null]);
 ret={status:'cancelled'};await collect();eq([leituras,disk.devolucoes[1].valor_item],[3,100]);
 const fetchAnterior=global.fetch;let liberar,esperou;
 const espera=new Promise(ok=>esperou=ok);
 global.fetch=async u=>{if(u.endsWith('/users/me')&&!liberar){await new Promise(ok=>{liberar=ok;esperou()})}return fetchAnterior(u)};
 const lenta=collect();await espera;consulta={data:[claim(1),claim(2)]};await collect();eq(Object.keys(disk.devolucoes).length,2);
 consulta={data:[claim(1)]};liberar();await lenta;eq(Object.keys(disk.devolucoes).length,1);
 console.log('A109 A110 A111 A112 A114 A115 A116 reproduzidos em memória')
}
shp().then(ml).catch(e=>{console.error(e);process.exitCode=1})
````

</details>

<details><summary>Mover · tests/compra.cjs · A117–A125, A127, A128</summary>

#### `tests/compra.cjs`

````js
// Execute de uma cópia do Mover, em processo separado. Asserções descrevem os sintomas da revisão.
const assert=require('node:assert/strict'), path=require('node:path');
const mod=n=>require(path.resolve('lib/checkout',n));
const eq=assert.deepEqual, good=data=>({ok:true,status:200,data:{data}});
const dia='2026-12-14', time=Date.parse(dia+'T15:00Z');
global.Date=class extends Date{constructor(...a){super(...(a.length?a:[time]))} static now(){return time}};
let dados=[],saldo=42,custo=10, paginas=null;
const diaN=n=>new Date(time-n*86400000).toISOString().slice(0,10);
const v=(n,sku='A')=>({id:n+1,sku,data_venda:diaN(n),quantidade:1,valor_produto:10,margem:null});
global.fetch=async url=>({ok:true,json:async()=>paginas?paginas.shift():dados.filter(x=>x.data_venda>=url.match(/gte\.([\d-]+)/)[1])});
const BP=mod('fabrica-rotas-painel');
function fabrica(empresa,base,cache,posts) {
 let resp,entrada;
 const pecas={
   json:(_,code,b)=>{resp=b}, validarSessao:()=>({}),ehAdmin:()=>true, lerChaveAdmin:()=>null,
   readJson:f=>f.endsWith('_prod_compra.json')?cache:{A:{custo}},writeJson:()=>{},
   CACHE_DIR:'.',fsx:{},pathx:path,readBody:()=>entrada,estadoRotinas:{custo:{},vendas:{}},travaPesada:{},
   _urlStatus:()=>'',LOJA_MKT:{},CONFERIDOS_FILE:'',primeiraImagem:()=>null,
   supaCfg:()=>({url:'http://localhost',key:true}),
   blingGet:async u=>good(u==='/contatos/tipos'?[{id:1,descricao:'Fornecedor'}]:
     u.startsWith('/contatos?')?[{id:2,nome:'Fornecedor'}]:
     u.startsWith('/produtos?')?[{id:42,codigo:'B',nome:'Outro produto'}]:
     u.startsWith('/estoques/')?[{produto:{id:42},saldoVirtualTotal:saldo}]:[]),
   blingWrite:async(m,u,b)=>{posts.push([m,u,b]);return good({id:posts.length})}
 };
 const rota=BP.criarRotasPainel({empresa,pecas});
 return async (s,corpo)=>{
   entrada=corpo;resp=null;
   const url=new URL('http://localhost/'+base+'/'+s);
   await rota({headers:{}},{writeHead(){},end:b=>resp=b},url.pathname,corpo?'POST':'GET',url);
   assert(resp); return resp
 }
}
async function compras(){
 for(const [empresa,base] of [['amb','amb-checkout-offline'],['good','good-checkout-offline'],['girassol','girassol-backup-offline']]){
  const cache={},posts=[], nova=()=>fabrica(empresa,base,cache,posts);
  let r=nova(); dados=[v(0)]; custo=10;saldo=42;
  const gerador=mod('painel/empresas');
  const html=gerador.painelDaEmpresa(empresa==='amb'?'ambtotal':empresa,{defaultAliq:{}});
  assert(html.includes('id="secCompra"')&&html.includes('/'+base+'/js/plano-compra.js'));
  const tela=await r('js/plano-compra.js');
  assert(tela.includes('pcCriar')&&tela.includes('/compras-pedido')&&tela.includes('/'+base));
  eq((await r('compras-fornecedores')).fornecedores.length,1);
  eq((await r('plano-compra?base=30')).itens[0].saldo,42);
  eq(cache.A.id,42);
  const req={fornecedor:2,itens:[{sku:'A',quantidade:4}],chave:'teste001'};
  const previa=await r('compras-pedido',{...req,ensaio:true});
  eq([previa.resumo.total,posts.length],[40,0]);
  custo=20;
  eq((await r('compras-pedido',req)).ok,true);
  const item=posts[0][2].itens[0];
  eq([...posts[0].slice(0,2),item.produto.id,item.quantidade*item.valor],['POST','/pedidos/compras',42,80]);
  eq((await r('compras-pedido',req)).repetido,true);
  const outro={...req,chave:'teste002'};
  eq((await r('compras-pedido',outro)).igual_recente,true);
  eq(posts.length,1);
  eq((await nova()('compras-pedido',req)).ok,true);
  eq((await nova()('compras-pedido',outro)).ok,true);
  eq(posts.length,3);
  console.log('A117 A118 A127',empresa,'ID de B, 40 para 80, novos envios após recriar a fábrica')
 }
 saldo=0;
 const cad={A:{id:42,ts_cad:time}},plano=fabrica('amb','amb-checkout-offline',cad,[]);
 dados=Array.from({length:61},(_,n)=>v(n));
 let x=(await plano('plano-compra?base=30')).itens[0];
 eq([x.un,x.comprar,x.mc_un,x.risco,x.curva],[31,284,0,0,'C']);
 eq((await plano('plano-compra?de=2026-11-15&ate='+dia)).itens[0].comprar,274);
 const y=(await plano('plano-compra?base=30&ritmo=estoque')).itens[0];
 eq([y.un,y.comprar,y.mc_un,y.risco,y.curva],[31,277,0,0,'C']);
 eq((await plano('plano-compra?de=2026-11-15&ate='+dia+'&ritmo=estoque')).itens[0].comprar,274);
 eq((await plano('plano-compra?base=60')).itens[0].tendencia,3);
 for(const filtro of ['A','AB'])eq((await plano('plano-compra?base=30&curva='+filtro)).itens.length,0);
 console.log('A119 A120 A121',x.un,x.comprar,x.mc_un,x.risco,x.curva);
 saldo=8;cad.A.ts=0;cad.B={id:42,ts_cad:time};
 dados=[v(0),{...v(0,'B'),id:2}];
 eq((await plano('plano-compra?base=30')).itens.map(i=>[i.precisa,i.saldo,i.comprar]),[[10,8,2],[10,8,2]]);
 dados=[v(0),{...v(0),id:2}];
 eq((await plano('plano-compra?base=30')).itens[0].comprar,11);
 console.log('A124 dois SKUs, ID único, descontado duas vezes');
 const mil=Array.from({length:1000},(_,n)=>({...v(0),id:n+1}));
 paginas=[mil,mil.map(x=>({...x,id:x.id+1000})),[{...v(0),id:2001}]];
 eq((await plano('plano-compra?base=30')).itens[0].un,2001);
 console.log('A128 duas versões das mesmas mil linhas e mais uma');
 global.fetch=async()=>({ok:true,json:()=>new Promise(()=>{})});
 const checar=p=>Promise.race([p.then(()=>false),new Promise(ok=>setTimeout(()=>ok(true),60))]);
 eq(await checar(plano('plano-compra?base=30')),true);
 let ultima=false;saldo=0;cad.A.ts=0;
 global.fetch=async url=>({ok:true,json:async()=>{if(url.includes('sku=eq.')){ultima=true;return new Promise(()=>{})}return [v(2)]}});
 eq(await checar(plano('plano-compra?de=2026-11-01&ate=2026-12-13')),true);
 eq(ultima,true);
 console.log('A125 rotas com corpo pendente na leitura inicial e na última venda');
 const a=mod('compras-a-caminho'),situacao={valor:0},ab={id:1,situacao};
 async function ler(s,q,duplo=false){
  const p1=duplo?[...Array(a.POR_PAGINA-1).fill({id:3,situacao:{valor:1}}),ab]:[ab];
  return a.lerACaminho(async u=>good(u.includes('pagina=1&')?p1:u.includes('pagina=2&')?[ab]:{situacao:s,itens:[{produto:{codigo:'A'},quantidade:q}]}))
 }
 for(const r of [await ler(null,12),await ler(situacao,'?')])eq([r.ok,r.incompleto,r.porSku.A],[true,false,undefined]);
 eq((await ler(situacao,12,true)).porSku.A.qtd,24);
 console.log('A122 A123 linhas ignoradas e pedido duplicado entre páginas');
}
compras().catch(e=>{console.error(e);process.exitCode=1})
````

</details>

<details><summary>Mover · tests/ads.cjs · A129–A147</summary>

#### `tests/ads.cjs`

````js
'use strict';

// Com --verificar, compara a saída observada na main conferida. Aceita IDs para limitar a comparação.
function verificarSaidas(){
 const ids=process.argv.slice(2).filter(i=>/^A\d{3}$/.test(i));
 const filtrar=l=>!ids.length||ids.includes(l.split(' ')[0]);
 const esperado=[
  "A129 RECUSADA false",
  "A130 ACEITA ACEITA true 10",
  "A131 ACEITA_SEM_EXPANSAO 10 0",
  "A132 ACEITA_SEM_EXPANSAO AUMENTAR 15 5",
  "A133 ACEITA_SEM_EXPANSAO 0 10 undefined",
  "A134 0 9",
  "A135 id ACEITA ACEITA_SEM_EXPANSAO GAIOLA_NAO_SEI",
  "A135 itens ACEITA ACEITA_SEM_EXPANSAO GAIOLA_NAO_SEI",
  "A136 OK 18",
  "A137 TESTE_AUTORIZADO 15",
  "A138 17 AUMENTAR_ADS 17.6 aumentar o Ads pra R$ 17.6/dia (piso pós-Ads) 228",
  "A138 25 REDUZIR_ADS 0 reduzir o Ads pra R$ 0/dia (piso pós-Ads) null",
  "A139 AUMENTAR_ADS 21.49",
  "A139 CORTAR_DESPERDICIO 0",
  "A140 VERBA_EXPERIMENTAL 20 150",
  "A141 AUMENTAR_ADS",
  "A141 true girassol simulada OK 123.6",
  "A142 false Error",
  "A142 true TypeError",
  "A143 PARTICIPAR_PROMOCAO -972 MARGEM_OK",
  "A144 NADA_A_FAZER 0 ANUNCIO_INATIVO",
  "A145 OK sombra 2.5",
  "A146 0 0 1",
  "A147 OK sombra 5"
].filter(filtrar);
 if(!esperado.length||ids.some(id=>!esperado.some(l=>l.startsWith(id+' '))))throw Error('ficha fora deste roteiro');
 const real=[],mostrar=console.log;
 console.log=(...args)=>{
   const l=require('node:util').format(...args).replace(/S_201_[^"]+\|\d+/g,'BIPE');
   if(/^A\d{3} /.test(l)&&filtrar(l))real.push(l);
   mostrar(...args);
 };
 process.once('beforeExit',()=>require('node:assert/strict').deepEqual(real.sort(),esperado));
}
if(process.argv.includes('--verificar'))verificarSaidas();
// Rodar na raiz do Mover. Fatos observados por ficha, sem chamadas de rede.
'use strict';
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const local=p=>require(path.resolve(p));
const lib=x=>local('lib/'+x);
const G=lib('ads-gaiola'), O=lib('ads-otimizador'), V=lib('vendedor-piloto');
const CFG=lib('agente-preco-config'), AP=lib('agente-preco-gaiola'), D=lib('agente-preco-diario');
const raiz=fs.mkdtempSync(path.join(os.tmpdir(),'conferir-ads-'));
const dir=()=>fs.mkdtempSync(path.join(raiz,'livro-'));
const log=(n,...x)=>console.log('A'+n,...x);
const empresa='girassol', fim=Date.parse('2026-12-31T15:00Z'),agora=Date.parse('2026-12-13T15:00Z');
function item(sku='A',orcamento_atual=0,ads_dia=10) {
  return {sku,agente:'Alfa',anuncio:'M'+sku,campanha:'C'+sku,orcamento_atual,ads_dia,acao:'AUMENTAR',retorno:2};
}
function caso(propostas=[item()],dia=10) {
  return {empresa,agora:fim,dir:dir(),plano:{empresa,propostas},
   limites:{da_empresa:empresa,empresa:{dia,mes:1000},agentes:{Alfa:{dia:20,mes:1000}}},
   consumo:{da_empresa:empresa,coletado_em:fim,empresa:{dia:0,mes:0},agentes:{Alfa:{dia:0,mes:0}}},
   fora_do_piloto:{orcamento_dia:0}};
}
async function verba(){
  let x=caso();x.plano.empresa='amb';
  const a=await G.conferir(x);

  const y=caso(), b=await G.conferir(y);
  const lib=await G.liberar(y.dir,b.reserva.id,'amb').catch(()=>false);
  log(129,a.decisao,lib);
  x=caso();x.rodada='AB';
  const [r1,r2]=await Promise.all([G.conferir(x),G.conferir({...x,plano:{empresa,propostas:[item('B')]}})]);
  const liberou=await G.liberar(x.dir,r1.reserva.id,empresa);
  log(130,r1.decisao,r2.decisao,liberou,(await G.conferir({...caso([item('C')]),dir:x.dir})).reserva?.dia);
  let z=await G.conferir(caso([{...item('A',10,0),acao:'PAUSAR'},item('B')]));
  log(131,z.decisao,z.contas?.mantido_dia,z.propostas[1].ads_dia);
  z=await G.conferir(caso([item('A',10,20)],15));
  log(132,z.decisao,z.propostas[0].acao,z.propostas[0].ads_dia,z.reserva?.dia);
  const incompleto=item('A',10);delete incompleto.ads_dia;
  z=await G.conferir(caso([incompleto,item('B',0,20)]));
  log(133,z.decisao,z.propostas[1].ads_dia,z.contas?.mantido_dia,z.reserva?.dia);
  z=await G.conferir(caso([{...item('A',0,20),gasto_hoje:20}]));
  x=caso([item('A',0,9)]);x.fora_do_piloto={orcamento_dia:1,por_agente:{Alfa:{orcamento_dia:9}}};
  log(134,z.propostas[0].ads_dia,(await G.conferir(x)).reserva?.dia);
  for(const numerico of [false,true]){
    x=caso();if(numerico)x.rodada=123;
    z=await G.conferir(x);
    if(!numerico){
      const f=G.arquivoLivro(x.dir), j=JSON.parse(fs.readFileSync(f));
      j.reservas[0].itens=[];fs.writeFileSync(f,JSON.stringify(j));
    }
    const outro=await G.conferir({...caso([item('B')]),dir:x.dir});
    log(135,numerico?'id':'itens',z.decisao,outro.decisao,outro.propostas[0].codigo);
  }
}
function otimizador(){
  const linha={ciclo:'SIM-T',agente:'Alfa',curva:'A',sku:'X',anuncio:'X',familia:'X',campanha:'X',
   preco:100,custo_un:40,taxa_pct:0.2,ia_un:0,estoque:100,dias_repor:10,dias:30,unidades:60,receita:6000,
   custos:3600,ads:300,ia:0,pedidos_ads:30,unidades_ads:50,receita_ads:5000,cliques:600,visitas:3000,pedidos:60,base_mc:2000,
   preco_ref:100,orcamento_atual:10};
  const limite={agente:'Alfa',margem_pct:0.1,piso_reais:2,dia:50,mes:1500,usado_dia:0,usado_mes:0,reservado:0};
  const novo={...linha,unidades:0,pedidos:0,receita:0,unidades_ads:0,pedidos_ads:0,receita_ads:0,
   custos:0,ads:0,cliques:0,visitas:0,base_mc:0,orcamento_atual:0,
   lancamento:{autorizado_ate:'2026-13-40',teto_dia:15,perda_maxima:100,cliques_max:300}};
  for(const [id,l] of [[136,linha],[137,novo]]){
    try{let a=O.planejar({empresa,linhas:[l],limites:[limite],agora}).propostas[0];log(id,a.codigo,a.ads_dia)}
    catch(e){log(id,'recusou',e.message)}
  }
}
const {medirMargem}=local('scripts/fixtures/vendedor-piloto/tarifa-ficticia');
const fix=local('scripts/fixtures/vendedor-piloto/cenarios.json').cenarios;
const ficha=n=>structuredClone(fix[n-1].ficha);
const config=(mais={})=>{
  const d=dir();
  fs.writeFileSync(path.join(d,CFG.ARQUIVO),JSON.stringify({modo:'sombra',empresa,regime:'simples',piso_margem_pct:10,
    piso_margem_rs:5,skus:[...new Set(fix.map(c=>c.ficha.sku))],prazo_dias_padrao:60,...mais}));
  const r=CFG.carregar(d,{empresa,env:{}});if(!r.ok)throw Error(String(r.erros));return r;
};
const teto={dia:50,mes:1500,usado_dia:0,usado_mes:0,reservado:0};
function vendedor(){
  const avaliar=(fichas,o={})=>V.analisar({empresa,config:config(),fichas,medirMargem,ads_limite:teto,
    experimental:{teto_dia:20,teto_total:150,prazo_dias:14,cliques_max:300,teto_carteira:300},
    historico:[],acoes_hoje:0,agora,...o}).cartoes;
  for(const p of [25,17]){
    const a=avaliar([ficha(1)],{config:config({piso_pos_ads_pct:p}),ads_limite:p===25?{...teto,dia:0,mes:0}:teto})[0];
    log(138,p,a.estrategia,a.ads.sugerido,a.estrategia_texto,a.risco.perda_maxima_mes);
  }
  for(const extra of [{},{margem_pct:0.1,piso_reais:1}]){
    const a=avaliar([ficha(1)],{config:config({piso_margem_pct:40}),ads_limite:{...teto,...extra}})[0];log(139,a.estrategia,a.ads.sugerido);
  }
  const n=ficha(10);n.ads={orcamento_dia:15,gasto:140,cliques:400,receita:0,pedidos:0,unidades:0};
  const a=avaliar([n])[0];log(140,a.estrategia,a.ads.sugerido,a.risco.perda_maxima_mes);
  log(141,avaliar([{...ficha(1),empresa:'amb'}])[0].estrategia);
  for(const nulo of [false,true]){
    try{log(142,avaliar([ficha(1),ficha(10)],{medirMargem(f,p){
      if(f.sku!==ficha(10).sku)return medirMargem(f,p);
      if(nulo)return null;throw Error('sem medição');
    }}).length)}catch(e){log(142,nulo,e.name)}
  }
  for(const id of [143,144]){
    const f=ficha(7);if(id===143)f.promocao.preco=140;else f.anuncio_info.status='paused';
    const r=avaliar([f])[0];log(id,r.estrategia,r.risco.perda_maxima_mes,r.gaiola.promocao?.codigo)
  }
}
async function preco(){
  const c=config(),sku=ficha(1).sku,anuncio_info={status:'active',automatizado:false,promocao_ativa:false};
  const p={empresa,sku,canal:'mercado_livre',anuncio:'X',acao:'preco',preco_atual:1000};
  const margem=preco=>({ok:true,preco,mc:280,mc_pct:28});
  const d=dir();
  const x=await lib('agente-preco-rodada').rodada({empresa,dir:d,env:{},config:c,agora,
    observacoes:[{...p,empresa:'amb',preco_atual:120,saldo:20,venda_dia:2,anuncio_info}],margemDe:(_,pr)=>margem(pr)});
  const registro=D.lerMes(d,'2026-12').entradas[0];
  log(141,x.rodou,registro?.empresa,registro?.efeito,registro?.codigo,registro?.preco_novo);
  for(const [id,v] of [[145,1025],[147,1050.01]]){
    const r=AP.avaliar({...p,preco_novo:v},{config:c,anuncio:anuncio_info,historico:[],acoes_hoje:0,estoque_saldo:40,
     receita_mes:100000,margem:id===145?{ok:true,preco:v}:margem(v),margem_atual:margem(1000),agora});
    log(id,r.codigo,r.decisao,r.detalhes?.variacao_pct);
  }
  const f=D.arquivoDoMes(dir(),'2026-12');fs.mkdirSync(path.dirname(f),{recursive:true});
  fs.writeFileSync(f,'{}\n[]\n{"efeito":"simulada","anuncio":"X"}\n');
  const a=D.recentes(path.dirname(path.dirname(f)),{agora});log(146,a.ilegiveis,a.acoes_hoje,a.historico.length);
}
(async()=>{try{await verba();otimizador();vendedor();await preco()}finally{fs.rmSync(raiz,{force:true,recursive:true})}})().catch(e=>{console.error(e);process.exitCode=1});
````

</details>

<details><summary>Mover · tests/agenda-op.cjs · A148, A155, A161, A162, A167</summary>

#### `tests/agenda-op.cjs`

````js
// Raiz do Mover. Agendas chamadas com relógio, serviços e disco temporário controlados.
// O servidor não sobe. Os trechos de registro vêm diretamente do index.js.
const {ok,deepStrictEqual:eq}=require('node:assert'),fs=require('node:fs'),path=require('node:path')
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'agenda-'))
const req=x=>require(path.resolve(x))
const stub=(x,exports)=>{require.cache[require.resolve(path.resolve(x))]={loaded:true,exports}}
process.env.ENCERRAMENTO_FILE=path.join(tmp,'fim')
process.env.ML_FULL_VIGIA_CRON='0 3 * * *'
global.fetch=async()=>{throw Error('sem rede')}
const vazio=()=>({})
stub('lib/tiktok-devolucoes-rotina',{coletar:vazio,textoColeta:vazio,completarLinhaDoTempo:vazio,textoLinha:vazio})
const src=fs.readFileSync('index.js','utf8')
function trecho(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i+1)
 ok(i>=0&&j>i,a)
 return src.slice(i,j)
}
const chamadas=[]
let resolver
const espera=new Promise(r=>{resolver=r})
const mag={coletarCancelados:async emp=>{
 chamadas.push(emp);await espera;return {ok:true,vistos:0,novos:0}}}
stub('magalu-oauth',mag)
const vigia={vigiaSelecionar:()=>({ativas:['x'],fora:[]}),vigiaEmpresas:()=>['x'],
 vigiaDiaria(){chamadas.push('vigia')},retomarSeriesInterrompidas(){chamadas.push('retomar')}}
const tt={}, registrar=(fn,ms)=>{if(ms<60000)return queueMicrotask(fn);tt[ms]=fn}
const cron={validate:()=>true,schedule:(_,fn)=>{tt.vigia=fn;return {stop(){delete tt.vigia}}}}
const fundo=req('lib/checkout/contexto-fundo')
const agendado=trecho('const exprVigia =','// ── HTTP server').trim().replace(/}$/,'')+
 '\nsetTimeout(() => {'+trecho("try { require('./ml-full').retomarSeriesInterrompidas();",'/* Canário de tokens')+
 '\n'+trecho('const rodarColetas = async','console.log(\'[coletas diarias] agendadas')+
 '\n'+trecho('_encerramento.registrarParada','_encerramento.instalar();')
async function prova(){
 let fim
 const suporte=new Promise(r=>{fim=r})
 const rotina=fundo.emFundo('anterior',()=>suporte)
 const E=req('lib/encerramento').criar({fundo,sair(){},esperar:async()=>{fim();await rotina}})
 const dep={'./ml-full':vigia,'./magalu-oauth':mag,'./lib/empresas':{lista:()=>['x','y'],sellerMagalu:vazio}}
 Function('require','_tarefasCron','_encerramento','empresas','cron','TZ','setTimeout','setInterval',agendado)(
  k=>dep[k],[],E,{lojas:[]},cron,'UTC',registrar,registrar)
 const fimProc=E.encerrar('SIGTERM')
 ok(fundo.encerrando())
 tt.vigia();tt[420000]();tt[600000]()
 eq(chamadas,['vigia','retomar','x'])
 eq((await fimProc).cortadas,[])
 eq(fundo.emCurso().length,0)
 console.log('A155')
 global.setTimeout=fn=>queueMicrotask(fn)
 const N=req('lib/checkout/noturna-empresa')
 let ultimo
 const cfg={empresa:'good',prefixo:'/n',cacheDir:tmp,mlBillingSync:vazio,
  backfillVendas:vazio,mlSyncFees:()=>({total:10,falhas:10}),varrerCancelados:vazio,
  podarExpedicao:()=>({apagados:0,mb:1,erro:'recusado'}),validarSessao:()=>true,
  ehAdmin:()=>true,json:(_,status,r)=>{ultimo=r}}
 const n=N.criarNoturna(cfg)
 const rodando=n.rotinaNoturna()
 await new Promise(setImmediate)
 eq(chamadas.slice(2),['x','good'])
 ok((await n.rotinaNoturna()).rodando)
 eq(chamadas.slice(2),['x','good'])
 resolver()
 const r=await rodando
 await new Promise(setImmediate)
 eq(chamadas.slice(2),['x','good','y'])
 console.log('A167')
 ok(r.etapas.some(x=>x.estado==='ok' && /10 falhas/.test(x.detalhe)))
 ok(r.etapas.some(x=>x.estado==='ok' && /recusado/.test(x.detalhe)))
 ok(r.resumo.includes('todas as etapas concluídas'))
 console.log('A161')
 const arquivo=path.join(tmp,'_noturna_ultima.json')
 ok(JSON.parse(fs.readFileSync(arquivo,'utf8')).etapas.length>=3)
 fs.writeFileSync(arquivo,'{"etapas":[')
 const ver=N.criarNoturna(cfg)
 let semContexto=0
 const job={estado:vazio,rodar:async()=>{if(!fundo.contexto.getStore())semContexto++;return {}}}
 const clicar=(obj,op)=>obj.rotas({method:'GET',headers:{}},{},new URL('http://localhost/n/'+op))
 clicar(ver,'noturna-status')
 eq(ultimo.etapas,[]);ok(!ultimo.interrompida)
 console.log('A162')
 const manual=N.criarNoturna({...cfg,fotosCatalogo:job,pesosGalpao:job})
 clicar(manual,'fotos-catalogo?agora=1')
 clicar(manual,'galpao-pesos?agora=1')
 eq(semContexto,2)
 console.log('A148')
}
prova().finally(()=>fs.rmSync(tmp,{recursive:true,force:true}))
````

</details>

<details><summary>Mover · tests/operacao.cjs · A148–A154, A156–A160, A163–A167</summary>

#### `tests/operacao.cjs`

````js
// Executar em processo próprio a partir da raiz do Mover.
// Verifica o comportamento observado, inverter as asserções afetadas ao corrigir.
const fs=require('node:fs'), path=require('node:path'), M=require('node:module')
const {deepStrictEqual:eq,ok}=require('node:assert')
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'op-'))
const arq=x=>path.join(tmp,x), usar=x=>require(path.resolve(x))
Object.assign(process.env,{EMPRESAS:'ambtotal,good',SKIP_EMPRESAS:'',BLING_RITMO_DIR:tmp,
 ML_FULL_DIR:tmp,MAGALU_DATA_DIR:tmp,ENCERRAMENTO_FILE:arq('fim')})
const orig=M._load
global.fetch=async()=>{throw Error('sem rede')}
M._load=function(x,...a){return x==='node-cron'?{schedule(){} }:x==='node-fetch'? (...p)=>global.fetch(...p):orig.call(this,x,...a)}
const write=(x,obj)=>fs.writeFileSync(x,JSON.stringify(obj))
async function prova(){
 const P=usar('bling-ritmo')._interno, a=P.contaCanonica('good')
 let t=Date.parse('2026-12-04T10:00Z'), n=0, enviou=[]
 P._agoraRef.fn=()=>t
 const {emFundo}=usar('lib/checkout/contexto-fundo')
 const base=usar('lib/checkout/base-funcoes').criar({
  tag:'op',envOperadores:'',envAdmin:'',BLING_BASE:'',PAUSA_MS:0,MANIFEST_FILE:'',
  SKU_EAN_FILE:'',LOC_FILE:'',EAN_INDEX_FILE:'',RESERVAS_FILE:'',RESERVA_TTL_MS:1,
  sleep:async()=>{},CONFERIDOS_FILE:arq('c'),contaPorteiro:'good',
  garantirToken:async()=>{if(++n===2) P.aviso429(a,300,'operacao')}})
 global.fetch=async()=>{enviou.push(P.estado(a).pausa_s);return new Response('{}')}
 await emFundo('lote',()=>base.blingGet('/produtos',1))
 await base.blingGet('/produtos',1)
 eq(enviou,[300,300])
 console.log('A148 A149 pausas no envio',enviou)
 for(const s of [15,30,60,120]){
  eq(P.aviso429('b',0,'fundo').pausa_s,s);t+=1000*s
 }
 eq(P.aviso429('b',0,'operacao').pausa_s,15)
 eq(P.aviso429('c',0,'operacao').pausa_s,1)
 eq(P.aviso429('d',new Date(t+300000).toUTCString(),'fundo').pausa_s,15)
 fs.mkdirSync(P.ARQ+'.tmp')
 eq(P.aviso429('e',300,'operacao').pausa_s,300)
 P._contas.clear();P._carregar()
 eq(P.estado('e').pausa_s,0)
 t=Date.parse('2026-12-04T23:59:59Z')
 ok(P.permissao('f','fundo','x').ok);t+=2000
 const c=P.estado('f')
 eq([c.dia,c.usadas_no_dia,Object.keys(c.por_servico)],['2026-12-04',1,[]])
 console.log('A150 A151 A152 A153')
 const eventos=[]
 const encerramento=usar('lib/encerramento').criar({agora:()=>t,log:()=>{},
  fundo:{emCurso:()=>[],marcarEncerrando(){}},
  server:{close(){setImmediate(()=>eventos.push('fechou'))}},
  sair(){eventos.push('saiu')}})
 eq((await encerramento.encerrar('SIGTERM')).esperou_ms,0)
 await new Promise(setImmediate)
 eq(eventos,['saiu','fechou'])
 console.log('A154',eventos)
 const full=usar('ml-full'), F=full._interno
 F._trocarManagersMLParaTeste({amb:()=>{throw Error('simulação')}})
 F._salvarSerie('amb',{rodando:true,janela:{de:'20261201',ate:'20261202'}})
 ok(usar('lib/empresas').valida('amb'))
 eq(full.vigiaSelecionar(['amb'],['ambtotal']).ativas,['amb'])
 eq(full.retomarSeriesInterrompidas(),[])
 fs.mkdirSync(F._arqSerie('amb')+'.tmp')
 eq(F.pararSerie('amb').resultado,'retomada_cancelada')
 ok(F._lerSerieDoDisco('amb').interrompida)
 console.log('A156 A157')
 const ensureDir=d=>fs.mkdirSync(d,{recursive:true})
 const arquivos=usar('lib/checkout/arquivo-empresa').criar({empresa:'good',
  base:{CACHE_DIR:tmp,ARQUIVO_DIR:arq('backup'),RETENCAO_DIAS:30,ETIQ_FORMATO:'zpl',ensureDir}})
 ensureDir(arq('doc'));ensureDir(arq('backup/doc/etiqueta.pdf'))
 for(const f of ['etiqueta.zpl','etiqueta.pdf','pedido.json'])write(arq('doc/'+f),{})
 arquivos.arquivarFinalizado('doc')
 ok(fs.existsSync(arq('backup/doc/etiqueta.zpl')))
 ok(!fs.existsSync(arq('backup/doc/pedido.json')))
 const man={doc:{}};arquivos.purgar(man);eq(man,{})
 ok(!fs.existsSync(arq('doc')))
 console.log('A158 A159')
 process.env.EXPEDICAO_SUPABASE_URL='http://localhost'
 process.env.EXPEDICAO_STORAGE_KEY=String(true)
 const {podarExpedicao}=usar('lib/checkout/limpeza-expedicao')
 global.fetch=async(_,o)=>o.method==='DELETE'?new Response(null,{status:500}):
  Response.json([{name:'a',metadata:{size:1048576},created_at:'2001-01-01'}])
 const poda=await podarExpedicao(45,1)
 eq([poda.mb,poda.apagados],[1,0]);ok(poda.erro)
 global.fetch=async()=>new Response('[')
 eq(await podarExpedicao(45,1),{apagados:0,mb:0})
 console.log('A160')
 const mg=usar('lib/magalu-cancelados')
 const nf=id=>[{issued_at:'2026-11-20',status:{id}}]
 const r=mg.resumirPedido({status:'cancelled',code:'1',amounts:{total:30000},deliveries:[
  {seller:{name:'exemplo'},returns:[{date:'2026-12-01'}],shipping:{},invoices:nf('cancelled')},
  {shipping:{delivered_at:'2026-12-03'},invoices:nf('ok')}]})
 ok(r.entregas_parciais)
 eq([r.classe,mg.totalNoPeriodo([r]).valor_a_descontar],['entregue_apos_estorno',300])
 console.log('A163')
 const {coletarCancelados}=usar('magalu-oauth')
 const cache=arq('cancelados-good.json')
 const ler=()=>JSON.parse(fs.readFileSync(cache,'utf8'))
 const read=fs.readFileSync
 let falha=false
 fs.readFileSync=function(f,...opts){
  if(f===arq('good.json'))return JSON.stringify({access_exp:Date.now()+3600000,access_token:true,refresh_token:true})
  if(f===cache && falha){falha=false;throw Error('EIO')}
  return read(f,...opts)
 }
 const coleta=op=>coletarCancelados('good',120,op)
 const res=await coleta()
 eq([res.ok,res.vistos,ler().varreu_dias],[true,0,120]);ok(ler().ok_em)
 write(cache,{pedidos:{anterior:{}}});falha=true
 global.fetch=async()=>Response.json([])
 ok((await coleta()).ok);eq(ler().pedidos,{})
 let soltar,comecou
 const espera=new Promise(r=>{soltar=r}), inicio=new Promise(r=>{comecou=r})
 let i=0
 global.fetch=async()=>{const n=++i
  if(n===1){comecou();await espera}
  return Response.json(n<=2?[{status:'cancelled',code:n===1?'a':'b',deliveries:[{seller:{name:'exemplo'}}]}]:[])}
 const pendente=coleta({seller:'exemplo'})
 await inicio;ok((await coleta()).ok);eq(Object.keys(ler().pedidos),['b'])
 soltar();ok((await pendente).ok);eq(Object.keys(ler().pedidos),['a'])
 console.log('A164 A165 A166')
 let recebeu=false,liberar,concluiu=false
 const corpo=new Promise(r=>{liberar=r})
 global.fetch=async(_,o)=>{eq(o.signal,undefined);return {ok:true,json:()=>{recebeu=true;return corpo}}}
 const aberta=coleta().then(r=>{concluiu=true;return r})
 await new Promise(setImmediate)
 ok(recebeu);eq(concluiu,false)
 liberar([]);ok((await aberta).ok)
 console.log('A167 espera pelo corpo')
}
prova().finally(()=>fs.rmSync(tmp,{recursive:true,force:true}))
````

</details>

<details><summary>Mover · tests/lixas.cjs · A168–A180</summary>

#### `tests/lixas.cjs`

````js
// A partir da raiz do Mover, em processo isolado. Plataformas e persistência simuladas.
const {deepStrictEqual:eq,ok}=require('node:assert')
const absoluto=x=>require.resolve(require('node:path').resolve(x))
const stub=(x,exports)=>{require.cache[absoluto(x)]={loaded:true,exports}}
const L=x=>require(absoluto('lixas-combinar/'+x))
Object.assign(process.env,{LIXAS_BLING_PAUSA_MS:'0',LIXAS_ESCADA_HABILITADO:'true',LIXAS_AUTO_EMITIR_NF_HABILITADO:'true'})
let api
global.fetch=async()=>{throw Error('sem rede')}
stub('lixas-combinar/tokenManager',{fetchComRetry:(...a)=>api(...a)})
const bp=L('blingPedidos'),svc=L('lixasService'),sub=L('substituicao')
const dados=data=>Response.json({data})
const g=quantidade=>({grao:80,quantidade})
async function prova(){
 const sku=Object.keys(svc.listarCatalogo()).find(k=>svc.listarCatalogo()[k].ativo && +svc.listarCatalogo()[k].unidades_por_pacote===10)
 ok(sku)
 const pai=svc.listarCatalogo()[sku].pai_10_lixas_codigo
 let codigo=pai
 api=async u=>u.includes('?')?dados([{id:1,codigo}]):u.endsWith('/1')?
  dados({variacoes:[{id:2,codigo:'G80'},{id:3,codigo:'G100',estoque:{saldoVirtualTotal:10}}]}):new Response('{}',{status:503})
 const disponivel=()=>svc.getGraosDisponiveisPorSkuACombinar(sku)
 const r=await disponivel()
 eq(r.graos.map(x=>x.grao),['100'])
 eq(sub.resolverPedidoComSubstituicao([g(60)],r.graos,60).pedidoFinal,[{grao:100,quantidade:60}])
 codigo=pai+'-EXTRA'
 const outro=await disponivel()
 eq([outro.pai_10_lixas,outro.graos[0].id_bling],[pai,3])
 console.log('A168 A169')
 const base={graosDisponiveis:[{grao:80,id_bling:4,sku:'G80',estoque_lixas:100}],
   unidadesPorPacote:10,graosEscolhidos:[g(30)],skuACombinar:'KIT',orderId:'A'}
 const rateio=bp.calcularRateio({...base,valorTotalPedido:200})
 const d=bp.montarBodyPUT({pedidoOriginal:{total:180,desconto:{unidade:'PERCENTUAL',valor:10}},rateio})
 eq(d.desconto,{unidade:'REAL',valor:10.01})
 const p=bp.montarBodyPUT({pedidoOriginal:{total:100,parcelas:[{valor:110},{valor:1}]},rateio})
 eq(p.parcelas[1].valor,-10)
 const dup=bp.calcularRateio({...base,valorTotalPedido:60,graosEscolhidos:[g(60),g(60)]})
 eq(dup.linhas.map(x=>x.quantidade),[6,6])
 console.log('A173 A174 A175')
 // A172. Executa as guardas da soma e do estoque com duas respostas do ML.
const trecho=require('node:fs').readFileSync('auto-mensagens/fluxos.js','utf8')
const inicio=trecho.indexOf('let qtdKits = 1;',trecho.indexOf('// Guarda 3 — soma confere'))
const fim=trecho.indexOf('// Args comuns pro blingPedidos',inicio)
ok(inicio>=0 && fim>inicio)
const validar=Function('ml','graosEscolhidos','graosResult','venda','orderId','lcp',
 'return (async()=>{'+trecho.slice(inicio,fim)+'\nreturn totalLixas})()')
const total=ml=>validar(ml,[g(100)],{graos:base.graosDisponiveis,lixas_por_kit:100},
 {order_id:1},1,{atualizarVenda(){}})
eq((await total({getOrderDetalhe:()=>({quantidade:2}),extrairSkuACombinar:x=>x})).motivo,'soma_diverge')
eq(await total({getOrderDetalhe(){throw Error('503')}}),100)
console.log('A172')

 const achado={numeroLoja:'A',id:3}
 let cabecalhos=[achado,{...achado,id:2}], put=[],lista=0, itens=[{codigo:'OUTRO',valor:10,quantidade:1}]
 let falhar=false
 api=async(u,o)=>{
  if(o.method==='PUT'){put.push({u,b:JSON.parse(o.body)});return dados({})}
  if(u.includes('?')){lista++;return dados(cabecalhos)}
  if(!put.length)return dados({total:10,itens,situacao:{id:24}})
  return falhar?new Response('{}',{status:503}):dados({total:10.01})
 }
 ok((await bp.editarPedidoComGraos(base)).ok)
 ok(put[0].u.endsWith('/2'));eq(put[0].b.itens[0].produto.id,4)
 cabecalhos=[...Array(99).fill({numeroLoja:'B'}),achado];lista=0
 ok((await bp.buscarPedidoPorOrderId('A')).ok);eq(lista,1)
 console.log('A170 A171')
 itens=[{codigo:'OUTRO',valor:4,quantidade:1},{codigo:'KIT',valor:3,quantidade:2}]
 put=[]
 ok((await bp.editarPedidoComGraos(base)).ok);eq(put.length,1)
 falhar=true;put=[]
 eq((await bp.editarPedidoComGraos(base)).etapa,'validar_total');eq(put.length,2)
 eq(put[1].b.itens,itens)
 api=async()=>Response.json({})
 const nf=await bp.gerarNFe(1)
 eq([nf.ok,nf.nfeId,nf.numero,nf.chave],[true,null,null,null])
 console.log('A176 A177 A178')
 let fila=[],avisos=0
 const venda={status:'precisa_atencao_humano',order_id:1,sku_a_combinar:sku,bling_erro:'indisponível',
  ia_pedido_estruturado:JSON.stringify([g(60)]),escada_avisos:0}
 const t=Date.now()+12*3600000
 const mock=(f,obj)=>stub('auto-mensagens/'+f,obj)
 mock('supabaseTracker',{configurado:()=>true})
 mock('prazoPostagem',{calcularPrazoPostagem:()=>({ok:true,prazo_postagem:t}),calcularCorteColeta:()=>({ok:true,corte_iso:t})})
 mock('mlApi',{getPrazoPostagem:()=>({}),getOrderDetalhe:()=>({}),enviarMensagem:()=>{avisos++;return {ok:true}}})
 mock('lixasCombinarPendentes',{
  listarPendentes:({limit,status})=>({ok:true,data:fila.filter(x=>x.status===status).slice(0,limit)}),
  atualizarVenda:(_,x)=>{if(x.escada_avisos)return {ok:false};Object.assign(venda,x);return {ok:true}}})
 const rodar=require(absoluto('auto-mensagens/escada')).rotinaEscadaIndisponivel
 svc.getGraosDisponiveisPorSkuACombinar=async()=>r
 fila=[...Array(100).fill({status:venda.status}),venda]
 eq((await rodar()).verificados,0)
 fila=[venda]
 await rodar();await rodar();eq(avisos,2)
 console.log('A179 A180')
}
prova()
````

</details>

<details><summary>Mover · tests/ponto-op.cjs · A181–A190</summary>

#### `tests/ponto-op.cjs`

````js
// Raiz do Mover. Reproduções da lógica de negócio e ordem das operações com banco em memória.
const {deepStrictEqual:eq,ok,rejects}=require('node:assert')
const src=require('node:fs').readFileSync('ponto/index.js','utf8')
function parte(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i+1)
 ok(i>=0&&j>i,a)
 return src.slice(i,j)
}
const calc=parte('function diaSemana','function hashSenha')
function executar(codigo,ctx){
 return Function(...Object.keys(ctx),calc+'\nreturn (async()=>{'+codigo+'\n})()')(...Object.values(ctx))
}
const dia='2026-12-07', pessoa=1, f={id:pessoa}
const registro={funcionario_id:pessoa,data:dia,tipo:'entrada'}
const ficha=(tipo,h)=>({...registro,tipo,momento:dia+'T'+h+':00:00-03:00'})
const batidas=[ficha('entrada','08'),ficha('saida_almoco','12'),ficha('saida','17')]
async function prova(){
 const proxima=bs=>executar(parte('const temT = t => bs.some','if(!tipo)')+'return tipo',{bs})
 eq([await proxima([]),await proxima(batidas.slice(0,1))],['entrada','saida_almoco'])
 let posts=0
 const rede=parte('async function sbFetch','const VA =')+parte('async function sbInsert','async function sbPatch')
 await executar(rede+'return sbInsert("batidas",{})',{SB_URL:'',sbHeaders:()=>({}),_agent:()=>{},
  fetch:async(_,o)=>{eq(o.method,'POST');if(++posts===1)throw Error('sem recibo');return Response.json([])}})
 eq(posts,2)
 console.log('A181 A182')
 let patch,erro
 const comum={f,enc:encodeURIComponent,res:{},json:(_,status)=>{erro=status},id:'1',
  sbGet:async()=>[{id:1}],sbInsert:async()=>{throw Error('recusado')},
  sbPatch:async(t,q,d)=>{patch=d;return [d]}}
 await rejects(executar(parte('const { data, tipo, justificativa } = b;', '\n      }'),{
  ...comum,b:{...registro,justificativa:'exemplo'}}),/recusado/)
 eq(patch.correcao_pendente,true)
 await rejects(executar(parte("const upd=await sbPatch('solicitacoes_batida'",'\n      }'),{
  ...comum,b:{status:'aprovado'},sbGet:async()=>[]}),/recusado/)
 eq(patch.status,'aprovado')
 console.log('A183 A184')
 const apurar=tipos=>executar(parte('const lmap={}; for(const l of lancs) lmap','const escDe=')+
 'return agregar({[dia]:batidas},lmap,()=>({jornada_min:{1:480}}),60)',{dia,batidas,lancs:tipos.map(tipo=>({tipo,data:dia}))})
 const p=await apurar([])
 eq([p.trabalhado,p.deficit,p.detalhe[0].completo],[240,-240,true])
 let apagou=false
 await executar(parte("const { funcionario_id, data, tipo }=b;",'\n      }'),{
  ...comum,b:{...registro,tipo:'invalido'},sbDelete:()=>{apagou=true}})
 eq([apagou,erro],[true,400])
 eq((await apurar(['folga','feriado'])).feriado_trabalhado,240)
 eq((await apurar(['feriado','folga'])).feriado_trabalhado,0)
 console.log('A185 A186 A187')
 const linha={id:1,...batidas[0]}
 const salvar=()=>executar(parte('const { funcionario_id, data, horarios }=b;', '\n      }'),{
  ...comum,b:{...registro,horarios:{entrada:'09:00'}},sbGet:async q=>q.startsWith('batidas?')?[linha]:[],
  sbPatch:(_,q,d)=>Object.assign(linha,d)})
 await rejects(salvar(),/recusado/);eq(linha.momento,dia+'T12:00:00.000Z')
 await salvar();eq(erro,200)
 const j=async mins=>executar(parte('async function montarEscalas','async function buscarPorEmail')+
 'return (await montarEscalas([1]))(1,dia).jornada_min[1]',{dia,
 sbGet:q=>q.startsWith('escalas?')?[{id:1,jornada_min:{1:mins}}]:
  [{funcionario_id:1,vigencia_inicio:'2026-01-01',escala_id:1}]})
 eq([await j(480),await j(360)],[480,360])
 const rel=parte("const bs=await sbGet(`batidas?select=*&correcao_pendente=is.false&data=gte.",'\n      }')
const todas=[]
for(let d=1;d<=22;d++)for(let i=1;i<=12;i++)for(const [tipo,h] of [['entrada','08'],['saida_almoco','12'],['retorno_almoco','13'],['saida','17']]){
 todas.push({...ficha(tipo,h),funcionario_id:i,data:'2026-12-'+String(d).padStart(2,'0')})
}
async function calcular(limite){
 let relatorio,leituras=0
 await executar(rel,{inicio:'2026-12-01',fim:'2026-12-31',tol:0,res:{},fmap:{},fb:{},cfg:{},
  json:(_,codigo,o)=>{eq(codigo,200);relatorio=o.relatorio},
  sbGet:q=>{if(!q.startsWith('batidas?'))return [];leituras++;return todas.slice(0,limite)},
  montarEscalas:()=>()=>({jornada_min:{}})})
 eq(leituras,1)
 return relatorio.reduce((a,x)=>a+x.trabalhado,0)
}
eq(await calcular(1056)-await calcular(1000),14*480)
console.log('A190')

 console.log('A188 A189')
}
prova()
````

</details>

<details><summary>Mover · tests/estoque-op.cjs · A191–A194</summary>

#### `tests/estoque-op.cjs`

````js
// Execute na raiz do Mover em processo exclusivo. Relógio e Bling simulados.
const fs=require('node:fs'),path=require('node:path'),M=require('node:module')
const {deepStrictEqual:eq,ok}=require('node:assert')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ean-'))
const file=process.env.ESTOQUE_GIRASSOL_INDICE_EAN_FILE=path.join(dir,'eans.json')
const req=x=>require(path.resolve(x))
let api,n=0,agora=Date.now()
Date.now=()=>agora
global.fetch=async(...p)=>{n++;return api(...p)}
const original=M._load
M._load=function(x,...a){return x==='node-fetch'?global.fetch:original.call(this,x,...a)}
require.cache[require.resolve(path.resolve('estoque-girassol/tokenManager'))]={loaded:true,
 exports:{lerTokens:()=>({access_token:true}),garantirToken:async()=>{}}}
const timers=[]
global.setInterval=(f,tempo)=>{timers.push(tempo)}
const E=req('estoque-girassol/blingProdutos')
const disco=req('lib/indice-ean-disco')
const a={id:1,codigo:'A',gtin:'00000001',localizacao:'ESTANTE'}
const payload=data=>Response.json({data})
async function prova(){
 api=async u=>payload(u.includes('?')?[a]:a)
 ok((await E.resolverProduto('SKU','A')).ok)
 const antes=n
 const buscar=()=>E.resolverProduto('EAN',a.gtin,true)
 ok((await buscar()).ok);eq(n,antes)
 agora+=720000
 api=async()=>new Response(null,{status:404})
 eq((await buscar()).produto.localizacao,'ESTANTE');ok(n>antes)
 console.log('A191')
 E.invalidarIndice()
 let soltar,inicio
 const iniciado=new Promise(f=>{inicio=f})
 const espera=new Promise(f=>{soltar=f})
 api=async u=>{if(u.includes('?'))return payload([a])
   inicio();await espera;return payload(a)}
 await E.carregarIndiceListagem()
 await iniciado
 E.invalidarIndice()
 api=async()=>payload([])
 await E.carregarIndiceListagem()
 eq(timers,[300000,300000])
 soltar();await new Promise(setImmediate)
 eq((await buscar()).produto.codigo,'A')
 console.log('A192 A193')
 E.invalidarIndice()
 const lista=Array.from({length:200},(_,i)=>({id:i+1,codigo:'P'+i}))
 const pares=lista.map(x=>[String(x.id),agora])
 disco.salvar(file,new Map(),new Map(pares))
 eq(disco.carregar(file).verificados.size,200)
 api=async u=>u.includes('pagina=1')?payload(lista.slice(0,100)):new Response('[')
 await E.carregarIndiceListagem()
 eq(disco.carregar(file).verificados.size,100)
 console.log('A194')
}
prova().finally(()=>fs.rmSync(dir,{recursive:true,force:true}))
````

</details>

<details><summary>Mover · tests/shopee-mover.cjs · A250, A251</summary>

#### `tests/shopee-mover.cjs`

````js
// Executar na raiz do Mover. O envio ao Bling é simulado.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const pasta = process.cwd() + '/toolbox-extensao/';
const { resumirImportacaoBling } = require(pasta + 'tb-importacao.js');
const texto = resumirImportacaoBling('Serviço indisponível, tente novamente');
assert(!texto.falhas_reais && !texto.corpo_vazio);
console.log('A250 observado');
const src = fs.readFileSync(pasta + 'ct-nf.js', 'utf8');
const ini = src.lastIndexOf('async function processar(tmp, lojaKey, tipo)');
assert(ini >= 0);
const dados = [];
const processar = vm.runInNewContext('(' + src.slice(ini, src.indexOf('\n  }', ini) + 4) + ')', {
  LOJA_BLING: { amb: 'L' },
  UNIDADE_BLING: { amb: 'U' },
  CFG_PADRAO: { sp_loja: 'amb' },
  fetch: async (_, o) => {
    dados.push(...new URLSearchParams(o.body).getAll('xajaxargs[]'));
    return { ok: true, text: async () => '' };
  },
});
processar('tmp', 'nova', 'S').then(() => {
  assert.deepEqual(dados.slice(2, 4), ['L', 'U']);
  console.log('A251 observado');
});
````

</details>

<details><summary>Mover · tests/retorno-toolbox.cjs · A324–A326</summary>

#### `tests/retorno-toolbox.cjs`

````js
// Raiz do Mover. Apenas fila em memória e montagem dos parâmetros da nota.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const s=fs.readFileSync('toolbox-extensao/bg-devolucoes.js','utf8')
function entre(a,b){
 const i=s.indexOf(a),j=s.indexOf(b,i+1)
 assert.ok(i>=0&&j>i)
 return s.slice(i,j)
}
async function rodar(){
 let falha=false,status=200,memoria={}
 const local={get:async()=>{if(falha)throw Error('leitura');return memoria},set:async v=>{memoria=v}}
 const fila=entre('let _filaReg =','async function idsFiscaisDaEmpresa(')+entre('async function drenarRegPendentes(','drenarRegPendentes(0);')
 const [ins,drenar]=vm.runInNewContext(fila+';[enfileirarRegistro,drenarRegPendentes]',{
  chrome:{storage:{local}},prefixoDaEmpresa:()=>'/empresa',API_SISTEMA:'',
  fetch:async()=>({status,ok:status===200,json:async()=>({ok:false})})
 })
 const add=(id,quando=Date.now())=>ins({empresa:'teste',devolucaoId:id,quando})
 await add(1)
 status=500;await drenar()
 assert.equal(memoria.reg_pendentes.length,1)
 status=200;await drenar()
 assert.equal(memoria.reg_pendentes.length,0,'A324')
 status=500
 for(let i=1;i<=31;i++)await add(i)
 assert.deepEqual([memoria.reg_pendentes.length,memoria.reg_pendentes[0].devolucaoId],[30,2],'A325')
 falha=true;await add(32,0);falha=false
 assert.equal(memoria.reg_pendentes.length,1,'A325 leitura')
 await drenar()
 assert.equal(memoria.reg_pendentes.length,0,'A325 expiração')
 const trecho=entre('const dados = j1 && j1.data;', 'const r3 = await fetch(')
 const montar=vm.runInNewContext('(p,j1)=>{'+trecho+';return bodySalvar}',{montarXmlDevolucao:()=>'<xml/>'})
 const v={dadosNota:{id:'B'},itens:[{sku:'X'}]}
 const montado=montar({idNFOriginal:'A'},{data:v})
 assert.equal(new URLSearchParams(montado).get('xajaxargs[]'),'B','A326')
 assert.equal(montar({idNFOriginal:'A'},{data:{...v,devolucaoExistente:true}}).ok,false)
 console.log('A324 a A326 reproduzidas sem saída de rede')
}
rodar().catch(e=>{console.error(e);process.exitCode=1})
````

</details>

<details><summary>Mover · tests/empresas.cjs · A328–A335, A338, A339</summary>

#### `tests/empresas.cjs`

````js
// Rodar no Mover com a cópia local de Devoluções ao lado, em processo separado e sem configuração externa.
const M=require("module"),load=M._load;M._load=function(n,...a){if(n==="node-fetch")return ()=>{throw Error("rede")};return load.call(this,n,...a)};
const fs=require('fs'),p=require('path'),assert=require('node:assert/strict'),eq=assert.deepEqual;
const D=p.resolve(process.env.DEVOLUCOES||'../GOOD-Devolucoes-x-Marketplaces-x-NFsBLING');
const lib=n=>require(p.resolve('lib',n));
const {gerar}=require(p.join(D,'scripts/nova-empresa'));
const {carregar}=lib('empresas/registro');
const area=fs.mkdtempSync(p.join(require('os').tmpdir(),'conf-'));
const caminho=p.join(area,'amostra.json'),c=JSON.parse(fs.readFileSync('contrato-empresas.json'));
delete process.env.EMPRESAS;delete process.env.SKIP_EMPRESAS;
const adicionar=(id,suf=id)=>{
 const pedido=gerar(id,'Teste',suf);eq(pedido.ok,true);
 const empresas={...c.empresas,...JSON.parse(pedido.contrato)};
 fs.writeFileSync(caminho,JSON.stringify({empresas}));
 const reg=carregar({caminho});
 c.empresas=empresas;
 return reg
};
async function testar(){
 for(const id of ['amb','gimpo'])assert.throws(()=>adicionar(id,'lojanova'),/alias/);
 const r1=adicionar('aurora'),registro=adicionar('beta');
 eq(registro.ativas().length,5);
 eq(c.empresas.aurora.ativa_em.devolucoes,false);
 process.env.CONTRATO_EMPRESAS_ARQ=caminho;
 const cfg=Function('require','module','console',fs.readFileSync('config/empresas.js','utf8')+'\nreturn module.exports;');
 const mod=n=>{
   if(n.startsWith('../lib/'))return lib(n.slice(7));
   const id=n.slice(3),min=['girassol','good','ambtotal'].indexOf(id)*2;
   return {id,crons:{nfeMl:min+',...'}}
 };
 const carregarApps=()=>cfg(mod,{}, {log(){},warn(){}});
 for(const id of ['aurora','beta'])delete process.env[registro.nomeEnv(id,'ME_LOJA_IDS')];
 assert.throws(()=>carregarApps(),/ME_LOJA_IDS/);
 process.env.SKIP_EMPRESAS='aurora,beta';
 eq(carregarApps().lojas.length,3);
 delete process.env.SKIP_EMPRESAS;
 const criar=id=>lib('fiscal/montar-empresa').montarEmpresa(id,{registro,ocupadosF3:[0,2,4]});
 const montar=id=>{
  const campo=registro.nomeEnv(id,'ME_LOJA_IDS');delete process.env[campo];
  assert.throws(()=>criar(id),/ME_LOJA_IDS/);
  process.env[campo]='9';return criar(id)
 };
 eq([montar('aurora').crons.nfeMl,montar('beta').crons.nfeMl],Array(2).fill('1,11,21,31,41,51 * * * *'));
 eq(lib('checkout/config-empresa').configCheckout('aurora',{registro}).modulo,'aurora-checkout-offline');
 eq(fs.existsSync('aurora-checkout-offline'),false);
 assert.throws(()=>lib('checkout/painel/empresas').painelDaEmpresa('aurora',{registro}),/sem painel configurado/);
 const apps=carregarApps();
 eq(apps.lojas.length,5);
 eq(apps.lojas.slice(-2).map(l=>l.crons.nfeMl),Array(2).fill('1,11,21,31,41,51 * * * *'));
 eq(apps.aplicacoes.some(a=>a.id.includes('aurora')),false);
 const emp=lib('empresas');
 eq(emp.lista().length,3);eq(r1.ativas().length,4);
 process.env.EMPRESAS='amb,ambtotal';eq([emp.lista().length,emp.listaCanonica().length],[2,1]);
 process.env.SKIP_EMPRESAS='amb';eq(emp.lista(),[]);
 delete process.env.EMPRESAS;delete process.env.SKIP_EMPRESAS;delete process.env.TIKTOK_LOJAS;
 const f=lib('embarcar-empresa').conferir('aurora');
 eq(c.empresas.aurora.conta_marketplace.tiktok,'nao_se_aplica');assert(f.faltando.includes('TikTok')&&f.faltando.includes('Bling'));
 const linhas=(f,i,j)=>fs.readFileSync(f,'utf8').split('\n').slice(i-1,j).join('\n');
  const job=Function('require','process','setTimeout','console','global',linhas('index.js',606,621)+';return rodarColetas');
 const mag=async(ativas,pular)=>{
   if(ativas)process.env.EMPRESAS=ativas;else delete process.env.EMPRESAS;
   if(pular)process.env.SKIP_EMPRESAS=pular;else delete process.env.SKIP_EMPRESAS;
   const pedidos=[];
   const falso={coletarCancelados:async e=>{pedidos.push(e);return {ok:true}}};
   await job(n=>n==='./lib/empresas'?emp:falso,process,queueMicrotask,{log(){}},{})();
   return pedidos
 };
 eq(await mag(),['girassol','good','amb']);
 eq(await mag('girassol,good,amb,ambtotal,aurora'),['girassol','good','amb','ambtotal','aurora']);
 eq(await mag('girassol,good,amb,ambtotal,aurora','amb'),['girassol','good','aurora']);
 eq(carregarApps().lojas.map(x=>x.id).sort(),['aurora','girassol','good']);
 const ids=Function('require','__dirname','process','return ({'+linhas('index.js',353,370)+'}).empresas.map(x=>x.id)')(require,'.',process);
 eq(ids,['amb','good','girassol']);
 console.log('A328–A335 registro, painel e montagem separados');
 for(const nome of ['amb','good']){
  const obter=Function('skus','blingProdutos','return (async()=>{'+linhas(nome+'-drive-imagens/index.js',186,193)+';return resultados})()');
  const r=await obter(['A','B','C','D','E','F'],{buscarProdutoPorCodigo:async s=>{if(s==='B')throw Error('teste');return s}});
  eq([r.A,r.B.erro,r.F],['A','teste','F']);
 }
 const vv=linhas(p.join(D,'test/sem-copia-entre-empresas.test.js'),80,92);
 const novos=Function('fs','LIB','LIB_AMB',vv+';return novasCopias');
 const L=p.join(D,'lib'),A=p.join(D,'amb-devolucoes/lib-AMB');
 eq(fs.readdirSync(A).includes('shopee-AMB.js'),true);
 eq(fs.readdirSync(L).includes('shopee.js'),false);
 eq(fs.readdirSync(A).map(f=>f.replace(/-AMB\.js$/,'.js')).filter(f=>f.endsWith('.js')&&fs.readdirSync(L).includes(f)).sort(),['bling.js','ml.js']);
 eq(novos({readdirSync:k=>fs.readdirSync(k).concat(k===L?['shopee.js']:[])},L,A),[]);
 console.log('A338 A339 duas rotinas de lote, par fictício tolerado')
}
testar().finally(()=>fs.rmSync(area,{recursive:true,force:true})).catch(e=>{console.error(e);process.exitCode=1})
````

</details>

<details><summary>Mover · tests/wms-tempo.cjs · A340</summary>

#### `tests/wms-tempo.cjs`

````js
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert');
if(process.argv[2]==='rodada'){
 const antigo=assert.ok,tempos=[];
 assert.ok=(v,m)=>{const r=String(m).match(/levou (\d+) ms/);if(r)tempos.push(+r[1]);return antigo(v,m)};
 process.on('exit',()=>{
  const u=process.resourceUsage();
  fs.writeFileSync(path.join(process.argv[3],'medidas'),JSON.stringify({tempos,cpuMs:Math.round((u.userCPUTime+u.systemCPUTime)/1000),rssKB:u.maxRSS}));
 });
 require(path.resolve('scripts/teste-galpao-carrinho-colocar.js'));
}else{
 async function uma(n){
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'carga-wms-'));
  try{
   const r=await new Promise(done=>cp.execFile(process.execPath,[__filename,'rodada',d],{env:{...process.env,TMPDIR:d,TMP:d,TEMP:d},timeout:120000},(erro,out,err)=>done({erro,out,err})));
   const medidas=JSON.parse(fs.readFileSync(path.join(d,'medidas'),'utf8'));
   console.log(JSON.stringify({paralelos:n,passou:!r.erro,limite:medidas.tempos.some(t=>t>=2000),...medidas}));
  }finally{fs.rmSync(d,{recursive:true,force:true})}
 }
 (async()=>{
  for(const n of (process.argv.includes('--trios')?[3]:[1,2]))for(let i=0;i<(n===3?12:10);i+=n)await Promise.all(Array.from({length:n},()=>uma(n)));
 })().catch(e=>{console.error(e);process.exitCode=1});
}
````

</details>

<details><summary>Expedição · tests/aparelho.cjs · A195–A197, A199, A200, A202, A204–A214, A218–A222, A226–A228, A230, A233, A234</summary>

#### `tests/aparelho.cjs`

````js
'use strict';

// Com --verificar, compara a saída observada na main conferida. Aceita IDs para limitar a comparação.
function verificarSaidas(){
 const ids=process.argv.slice(2).filter(i=>/^A\d{3}$/.test(i));
 const filtrar=l=>!ids.length||ids.includes(l.split(' ')[0]);
 const esperado=[
  "A195 [{\"blingIds\":[1],\"reconciliacao\":true}]",
  "A196 [\"aberto\"]",
  "A197 [1,0]",
  "A199 [[\"ETQ1\",\"ETQ2\"],0]",
  "A200 [1,true,[[\"1\"]]]",
  "A202 [{\"blingIds\":[1],\"reconciliacao\":true,\"lote\":\"lote_ml_88\",\"bipes\":{\"1\":\"BIPE\"}}]",
  "A204 [[\"1\"]]",
  "A205 [\"ETQ1\",\"ETQ2\"]",
  "A206 [16,[\"ETQ1\"]]",
  "A207 [1,1,[[1]]]",
  "A208 [1,\"shopee\",[\"ETQ2\"]]",
  "A209 [2,[\"ETQ1\"],2]",
  "A210 [0,0,1]",
  "A211 [1,[],\"pendente\"]",
  "A212 [true,0]",
  "A213 [true,\"\"]",
  "A214 true",
  "A218 [true,true]",
  "A219 [\"coletado\",55]",
  "A220 [true,[]]",
  "A221 [false,2]",
  "A222 true",
  "A226 [[[\"pendente\",12]],0]",
  "A227 [0,true,[\"1\"],[\"1\"]]",
  "A228 [0,true,[\"1\"],[\"1\"]]",
  "A230 [\"N1\",\"1\",\"TRK-ANTIGO\",null]",
  "A233 [100,100,100]",
  "A234 [true,true]"
].filter(filtrar);
 if(!esperado.length||ids.some(id=>!esperado.some(l=>l.startsWith(id+' '))))throw Error('ficha fora deste roteiro');
 const real=[],mostrar=console.log;
 console.log=(...args)=>{
   const l=require('node:util').format(...args).replace(/S_201_[^"]+\|\d+/g,'BIPE');
   if(/^A\d{3} /.test(l)&&filtrar(l))real.push(l);
   mostrar(...args);
 };
 process.once('beforeExit',()=>require('node:assert/strict').deepEqual(real.sort(),esperado));
}
if(process.argv.includes('--verificar'))verificarSaidas();
// Na raiz da Expedição. Isola DOM, persistência, API e relógio da tela.
'use strict';
const vm=require('node:vm'),fs=require('node:fs');
const noop=()=>{}, flush=async()=>{for(let i=0;i<10;i++)await new Promise(setImmediate)};
const tela=()=>{
  const timers=[],calls=[],store={},avisos=[],els={},elemento=()=>({
    value:'',textContent:'',innerHTML:'',style:{},classList:{remove:noop,add:noop,contains:()=>false,toggle:noop},
    getContext:()=>({drawImage:noop}),toDataURL:()=>'foto',scrollIntoView:noop,focus:noop,addEventListener:noop,
    querySelectorAll:()=>[],querySelector:()=>null,removeAttribute:noop,setAttribute:noop});
  const doc={getElementById:id=>els[id]??=elemento(),createElement:elemento,addEventListener:noop,
    querySelectorAll:()=>[],body:{appendChild:noop},querySelector:()=>null};
  const x={console:{log:noop,warn:noop,error:noop},document:doc,navigator:{},confirm:()=>true,alert:noop,
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},
    setInterval:noop,clearInterval:noop,clearTimeout:noop,addEventListener:noop,
    setTimeout(fn,ms){timers.push({fn,ms});return timers.length}};
  x.window=x;vm.createContext(x);
  for(const file of fs.readdirSync('public').sort().filter(f=>/^(01|02|03|05|06|07|08|09|10|12)-.*\.js$/.test(f)))
    vm.runInContext(fs.readFileSync('public/'+file,'utf8'),x,{filename:file});
  const original={...x};
  const resposta=(d,st=200)=>({ok:st<300,status:st,json:async()=>d,text:async()=>JSON.stringify(d)});
  Object.assign(x,{showModal:noop,closeTopModal:noop,toast:(...a)=>avisos.push(a),flash:noop,showFb:noop,beepSuccess:noop,
    beepError:noop,renderPkgList:noop,renderProgress:noop,renderMktGrid:noop,updateBadge:noop,startColetaTimer:noop,
    closeColeta:noop,stopCamera:noop,renderActiveUsers:noop,renderDia:noop,showMagaluPicker:noop,syncToServer:noop,
    startCamera:noop,renderFotosVeiculo:noop,renderProblemaList:noop,renderProblemaSelect:noop,checkAuth:noop,
    currentUser:'turno',activeMkt:'ml',baseConfiavel:true,fotosVeiculo:['a','b','c']});
  let responder=()=>resposta({ok:true});
  x.apiFetch=async (url,opts={})=>{calls.push([url,opts.body?JSON.parse(opts.body):null]);return responder(url,opts)};
  const dia=x.todayStr();
  const p=i=>({destinatario:'TESTE',blingId:String(i),numero:String(200+i),etiqueta:'ETQ'+i,date:dia,mkt:'ml',status:'pendente'});
  const b=i=>({...p(i),time:x.nowTS(),ts:Date.now(),user:x.currentUser});
  const carregar=(...ids)=>{x.packages=ids.map(p);x.scans=ids.map(b);x.colSession=x.scans.map(s=>s.etiqueta)};
  const envios=()=>calls.filter(([u])=>u==='/despachar').map(([,d])=>d.blingIds);
  return {x,els,store,timers,calls,avisos,carregar,dia,p,b,envios,original,resposta,
    sim:(d,st)=>{responder=()=>resposta(d,st)},def:f=>{responder=f}};
};
async function caso(n,run){
  try{const o=tela();const r=await run(o);await flush();console.log('A'+n,JSON.stringify(r))}
  catch(e){console.error('A'+n,e.stack.split('\n').slice(0,3).join(' '));process.exitCode=1}
}
(async()=>{
await caso(196,async({x,carregar,b,sim})=>{carregar(1);sim({scans:[{...x.scans[0],loteId:'lote_ml_1'}]});x.loadFromServer();await flush();return x.scans.map(s=>s.loteId||'aberto')});
await caso(197,async({x,carregar,calls,original})=>{carregar(1);x.syncToServer=original.syncToServer;x.cancelarScan('ETQ1');await flush();return [x.retiradasScan.length,calls.length]});
await caso(199,({x,carregar,p})=>{carregar(1,2);x.packages.pop();x.colSession=[];x.canceladosIds={'2':1};x.canceladosInfo=[p(2)];x.activeMkt='';x.restaurarSessaoColeta();return [x.colSession,x.canceladosNoLote().length]});
await caso(200,async({x,carregar,envios})=>{carregar(1,2);x.problemaPkgs=['ETQ2'];x.finalizeColeta(true);await flush();return [x.scans[0].qtd,x.scans[2].loteId===x.scans[0].id,envios()]});
await caso(204,async({x,carregar,envios})=>{carregar(1,2);x.problemaPkgs=['ETQ2'];x.salvarSessaoColeta();x.svScans();x.scans=x.ld('expv5_scans',[]);x.colSession=[];x.problemaPkgs=[];x.activeMkt='';x.restaurarSessaoColeta();x.fotosVeiculo=['a','b','c'];x.finalizeColeta(true);await flush();return envios()});
await caso(205,({x,p})=>{x.packages=[{...p(1),numeracao:'ABC123456789'},{...p(2),nfChave:'4'.repeat(31)+'6'.repeat(13)}];x.handleScan('123456789');x.handleScan('7'.repeat(31)+'6'.repeat(13));return x.colSession});
await caso(206,({x,p})=>{const codigosBip=x.capturarCodigosBip({transporte:{interno:'8'.repeat(18)}});x.packages=[{...p(1),codigosBip,numeracao:'TESTE'}];x.handleScan('8'.repeat(16));return [codigosBip[0].length,x.colSession]});
await caso(208,async({x,p,timers})=>{x.packages=[p(1),{...p(2),mkt:'shopee'}];x.inicioFilaDetalhe();x.handleScan('RASTREIO-X','foto');const pend=x.scanPendentes.length;x.activeMkt='shopee';x.packages[1].numeracao='RASTREIO-X';x.fimFilaDetalhe();for(const t of timers.splice(0))if(t.ms<500)t.fn();await flush();return [pend,x.activeMkt,x.colSession]});
await caso(209,({x,carregar,p,timers})=>{carregar(1);x.packages.push(p(2));x.colSession=[];x.activeMkt='';x.restaurarSessaoColeta();x.handleScan('ETQ2');const antes=x.colSession.length;timers.find(t=>t.ms===1500).fn();return [antes,x.colSession,x.scans.length]});
await caso(210,({x,carregar,original})=>{carregar(1);let confirmou=0;x.confirm=()=>++confirmou;original.closeColeta();return [confirmou,x.scans.length,x.removedScanKeys.length]});
await caso(211,async({x,carregar,envios})=>{carregar(1);x.todayStr=()=>'2099-01-01';x.finalizeColeta();await flush();return [x.scans[0].qtd,envios(),x.packages[0].status]});
await caso(212,({x,p})=>{x.activeMkt='magalu';x.packages=[{...p(1),mkt:'magalu'}];x.handleScan('{"TAG_CODE":"12345678"}','foto');x.selectMagaluPkg('ETQ1','12345678');return [!!x.packages[0].numeracao,x.scans.length]});
await caso(213,({x,original})=>{x.fotosVeiculo=[];x.capturarFotoVeiculo();x.fecharCameraVeiculo();original.closeColeta();x.selectMkt('shopee');return [x._tirando_fotos,x.activeMkt]});
await caso(214,({x,carregar,els,original})=>{carregar(1,2);x.packages[0].status='coletado';x.packages[1].status='problema';x.colSession=[];original.renderMktGrid();return Object.values(els).some(e=>/todos coletados/i.test(e.innerHTML))});
await caso(218,async({x,sim})=>{let ok;x.baseConfiavel=false;sim({erro:'indisponível'},503);x.loadFromServer(v=>ok=v);await flush();return [ok,x.baseConfiavel]});
await caso(219,async({x,sim,p})=>{x.packages=[{...p(1),colTs:55}];sim({packages:[{...p(1),status:'coletado',colTs:25}]});x.loadFromServer();await flush();return [x.packages[0].status,x.packages[0].colTs]});
await caso(220,async({x,def,carregar,original,avisos,store})=>{carregar(1);x.syncToServer=original.syncToServer;def(()=>Promise.reject(Error('offline')));x.finalizeColeta();await flush();return [avisos.some(a=>/1 entregues/.test(a[0])&&a[1]==='ok'),Object.keys(store).filter(k=>/despach/.test(k))]});
await caso(221,async({x,carregar,store,sim,timers})=>{carregar(1);sim({erro:'sem foto'},503);x.finalizeColeta(true);await flush();return [Object.values(store).some(v=>v.includes('["a","b","c"]')),timers.length]});
await caso(222,async({x,calls,dia})=>{x.uploadScanPhoto('ETQ1',dia,'foto1');x.uploadScanPhoto('ETQ1',dia,'foto2');return calls.length===2&&calls[0][1].key===calls[1][1].key});
const venda=(x,id=1,sit=24)=>({id,numero:200+id,loja:{id:Object.keys(x.LOJA_MAP).find(k=>x.LOJA_MAP[k]==='ml')},
 situacao:{id:sit},notaFiscal:{numero:'N2',chave:'9'.repeat(44)},numeroLoja:'NOVA',
 transporte:{volumes:[{numeracao:'TRK-ATUAL'},{numeracao:'TRK-OUTRO'}]}});
const carregarVenda=async(o,vendas)=>{
 const {x,def,resposta}=o;
 def(url=>resposta(url.includes('/vendas?')?{data:vendas}:{ok:true,data:{}}));
 x.detectNF=noop;x.pullFromBling();await flush();
};
for(const n of [195,202,207,226,227,228,230,233,234])await caso(n,async o=>{
 const {x,p,b,carregar,original,els,sim,def,resposta,calls,dia,timers,envios}=o;
 x.detectNF=noop;
 if(n===195||n===202){
  x.packages=[{...p(1),etiqueta:'201',status:'coletado',colTs:Date.now()}];
  x.scans=[{...b(1),etiqueta:'201',...(n===202?{loteId:'lote_ml_88'}:{})}];
  await carregarVenda(o,[venda(x)]);
  return calls.filter(([u])=>u==='/despachar').map(c=>c[1]);
 }
 if(n===207){
  await carregarVenda(o,[venda(x)]);x.handleScan('TRK-ATUAL');x.finalizeColeta(true);await flush();
  return [x.packages.length,x.scans[0]?.qtd,envios()];
 }
 if(n===226){
  let render=0;x.renderMktGrid=()=>render++;x.renderPkgList=()=>render++;
  sim({data:[venda(x,1,12)]});x.pullFromBlingMkt('ml');await flush();
  return [x.packages.map(p=>[p.status,p.blingStatus]),render];
 }
 if(n===227||n===228){
  x.packages=[p(1)];x.ultimosIdsBling=['1'];x.syncToServer=original.syncToServer;
  sim(n===227?{erro:'incompleto'}:{data:[]});x.pullFromBling();await flush();
  const y=calls.find(c=>c[0]==='/sync/packages')?.[1];return [x.packages.length,y?.confirmado,y?.removidos,y?.idsBling]
 }
 if(n===230){
  x.packages=[{...p(1),etiqueta:'201',nf:'N1',nfChave:'1'.repeat(44),numeracao:'TRK-ANTIGO',colTs:55}];
  await carregarVenda(o,[venda(x)]);const z=x.packages[0];return [z.nf,z.nfChave[0],z.numeracao,z.colTs]
 }
 if(n===233){
  const cont=[];
  for(let j=0;j<3;j++){
   const t=tela();const l=Array.from({length:100},(_,i)=>venda(t.x,i+1));
   t.def(u=>t.resposta({data:u.includes('/vendas?')?u.includes('pagina=1&')?l:[]:{}}));
   t.x.detectNF=noop;t.x.pullFromBling();await flush();
   for(let i=0;t.timers.length&&i<500;i++){t.timers.shift().fn();await flush()}
   cont.push(t.calls.filter(([url])=>url.includes('/vendas/')).length);
  }
  return cont;
 }
 if(n===234){
  x.scans=[{tipo:'lote',mkt:'ml',date:dia,time:'13:00',qtd:0,id:'lote_ml_8'},{...b(1),time:'12:45'}];
  x.renderHistContent();const h=els.histContent.innerHTML;return [h.includes('0 entregues'),h.includes('1 pedidos')];
 }
});
})();
````

</details>

<details><summary>Expedição · tests/coletas.cjs · A195, A196, A198, A200–A203, A215–A217, A223–A225, A228, A229, A231, A232, A235, A346</summary>

#### `tests/coletas.cjs`

````js
'use strict';

// Com --verificar, compara a saída observada na main conferida. Aceita IDs para limitar a comparação.
function verificarSaidas(){
 const ids=process.argv.slice(2).filter(i=>/^A\d{3}$/.test(i));
 const filtrar=l=>!ids.length||ids.includes(l.split(' ')[0]);
 const esperado=[
  "A195 [\"expedido\"]",
  "A195 [true,0,true,false,[\"1\"]]",
  "A196 [[\"X\",\"X\",\"Y\"]]",
  "A198 [[\"12\"],2]",
  "A200 [\"expedido\"]",
  "A200 [\"problema\",true,true]",
  "A201 [\"expedido\"]",
  "A201 [\"pendente\",true,true]",
  "A202 [[\"1\",\"1\"]]",
  "A203 [1,0]",
  "A215 [true,true,[0,0]]",
  "A216 [1,1]",
  "A217 [[],[\"1\"]]",
  "A223 [501,true,true]",
  "A224 [\"mudou\",2,0,true,\"✅ CONCLUÍDO! Total: 2, Erros: 0\"]",
  "A225 [\"503\",100,50,false,\"✅ CONCLUÍDO! Total: 100, Erros: 0\"]",
  "A225 [\"encolheu\",100,50,false,\"✅ CONCLUÍDO! Total: 100, Erros: 0\"]",
  "A228 [\"pendente\"]",
  "A229 [false,1]",
  "A231 [1,1]",
  "A232 [[\"1\",\"2\"]]",
  "A235 [true,false]",
  "A346 [1,0,0]"
].filter(filtrar);
 if(!esperado.length||ids.some(id=>!esperado.some(l=>l.startsWith(id+' '))))throw Error('ficha fora deste roteiro');
 const real=[],mostrar=console.log;
 console.log=(...args)=>{
   const l=require('node:util').format(...args).replace(/S_201_[^"]+\|\d+/g,'BIPE');
   if(/^A\d{3} /.test(l)&&filtrar(l))real.push(l);
   mostrar(...args);
 };
 process.once('beforeExit',()=>require('node:assert/strict').deepEqual(real.sort(),esperado));
}
if(process.argv.includes('--verificar'))verificarSaidas();
// Executar na raiz da Expedição. Teste interno dos manipuladores e cálculos.
// O disco e a aplicação são objetos em memória. Não há servidor de rede.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const fonte=fs.readFileSync('server.js','utf8');
const linhas=(a,b)=>fonte.split('\n').slice(a-1,b).join('\n');
const noop=()=>{},tick=async()=>{for(let i=0;i<5;i++)await new Promise(setImmediate)};
const hoje=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
const pac=(i,o={})=>({blingId:i,numero:String(i),etiqueta:'E'+i,mkt:'ml',status:'pendente',date:hoje,...o});
const bi=(i,o={})=>({...pac(i),time:'12:00',ts:Date.now(),user:'teste',...o});
const id=b=>['S',b.etiqueta,b.date,b.time].join('_')+'|'+b.ts;
const resp=(status,d)=>({ok:status===200,status,json:async()=>d,text:async()=>JSON.stringify(d)});
const fake=()=>({disco:new Map(),erro:'',grava:false});
function criar(d=fake(),fotos=false){
 const {disco}=d,rotas={},chamadas=[],mudou=[],erros=[];
 const ler=p=>{if(!disco.has(p)||p===d.erro)throw Object.assign(Error('leitura'),{code:disco.has(p)?'EIO':'ENOENT'});return disco.get(p)};
 const gravar=(p,v)=>{if(d.grava&&p.endsWith('.tmp'))throw Error('gravação');disco.set(p,v)};
 const arquivos={existsSync:p=>disco.has(p),readFileSync:ler,writeFileSync:gravar,
  renameSync:(p,q)=>{gravar(q,ler(p));disco.delete(p)},copyFileSync:(p,q)=>gravar(q,ler(p)),
  mkdirSync:noop,unlinkSync:p=>disco.delete(p),readdirSync:()=>[]};
 const app={get:noop,use:noop,all:noop,listen:noop,post:(nome,...args)=>rotas[nome]=args.at(-1)};
 const express=Object.assign(()=>app,{json:noop,urlencoded:noop,static:noop});
 const libs={express,fs:arquivos,path,crypto:require('node:crypto'),'node-fetch':async()=>resp(sim.ok?200:503,{})};
 const cx={require:n=>{if(!libs[n])throw Error('módulo inesperado');return libs[n]},
   process:{env:new Proxy({},{get:(_,k)=>fotos&&String(k).startsWith('SUPABASE_')?'simulado':undefined}),on:noop},__dirname:'.',URL,Buffer,console:{log:noop,warn:noop,error:noop},
   setTimeout:(f,t)=>{if(t===700||t===120||t===400||t===1500||t===3000&&f.name!=='testSupabase')queueMicrotask(f);return {unref:noop}},
   setInterval:noop,clearInterval:noop,clearTimeout:noop,AbortController};
 vm.createContext(cx);
 const run=t=>vm.runInContext(t,cx);
 const sim={sit:24};run(fonte);
 run('sitCancel.ids=[12];cancelados.em=Date.now();canceladosFrescos=async()=>{}');
 cx.blingFetch=async (url,opts={})=>{
   const i=String(url).split('/vendas/')[1]?.split('/')[0];
   chamadas.push(opts.method||'GET');
   if(opts.method==='PATCH'){if(opts.antesDeSair)opts.antesDeSair();mudou.push(i);return resp(200,{})}
   if(sim.detalhe)return sim.detalhe(url);
   return resp(200,{data:{id:i,situacao:{id:sim.sit}}});
 };
 async function post(nome,body){
   let valor;
   const res={json:v=>valor=v,status(){return this}};
   await rotas[nome]({body,query:{},headers:{}},res);await tick();return valor
 }
 const lerInfo=i=>{
   cx.ids=[String(i)];cx.res={json:r=>r};
   return run('(()=>{'+linhas(2544,2561)+';return pedidos})()')[i];
 };
 return {d,run,post,lerInfo,sim,chamadas,mudou,cx,
  pac:(packages,mais={})=>post('/sync/packages',{packages,confirmado:true,...mais}),
  scan:(scans,retiradas=[],removedKeys=[])=>post('/sync/scans',{scans,retiradas,removedKeys}),
  enviar:(i,mais={})=>post('/despachar',{blingIds:[String(i)],...mais})};
}
const out=(n,...a)=>console.log('A'+n,JSON.stringify(a));
async function caso(i,fn){try{await fn(criar())}catch(e){console.error('A'+i,e.stack.split('\n').slice(0,4).join(' '));process.exitCode=1}}
(async()=>{
await caso(195,async a=>{
 const x=bi(1),y=bi(1,{time:'12:01',ts:x.ts+60000});
 await a.pac([pac(1)]);await a.scan([x]);await a.scan([],[id(x)]);await a.scan([y]);
 const r=await a.scan([{...x,loteId:'lote_ml_1'}]);
 await a.pac([pac(1,{status:'coletado',colTs:x.ts+100})]);
 const refusado=await a.enviar(1,{lote:'lote_ml_1',bipes:{1:id(x)}});
 const b=criar(a.d),info=b.lerInfo(1);
 await b.enviar(1,{reconciliacao:true});
 out(195,!!r.recusados_no_lote,refusado.total,info.coletado,info.lote_fechado,b.mudou);
});
await caso(196,async a=>{
 const b=bi(1);for(const k of ['X','Y'])await a.scan([{tipo:'lote',id:k,qtd:1,mkt:'ml',date:hoje},{...b,loteId:k}]);
 out(196,a.run('sharedScans.map(s=>s.tipo==="lote"?s.id:s.loteId)'));
});
await caso(198,async a=>{
 for(const i of [12,9]){a.sim.sit=i;await a.enviar(i,{lote:'lote_ml_1'+i});a.sim.sit=24;await a.enviar(i,{lote:'lote_ml_1'+i,reconciliacao:true})}
 out(198,a.mudou,a.run('despachoFalhas.length'));
});
await caso(200,async a=>{
 await a.pac([pac(1,{status:'problema'}),pac(2)]);
 await a.scan([bi(1,{loteId:'lote_ml_1'}),bi(2,{loteId:'lote_ml_2',date:new Date(Date.now()-86400000).toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})}),bi(2)]);
 const p=a.lerInfo(1),q=a.lerInfo(2);
 out(200,p.status,p.bipado,p.lote_fechado);out(201,q.status,q.bipado,q.lote_fechado);
 const mover=process.env.MOVER||'../Mover-Pedidos-Aguardando-x-Atendido';
 if(fs.existsSync(path.resolve(mover,'lib/checkout/expedicao-consulta.js'))){
  const {estadoDe}=require(path.resolve(mover,'lib/checkout/expedicao-consulta.js'));
  out(200,estadoDe(p));out(201,estadoDe(q));out(195,estadoDe({coletado:true,lote_fechado:false,bipado:true}));
 }
});
await caso(202,async a=>{
 const b=bi(1,{loteId:'lote_ml_1'});await a.scan([b]);await a.pac([pac(1,{status:'coletado',colTs:b.ts})]);
 await a.enviar(1,{lote:'lote_ml_1',bipes:{1:id(b)}});
 await a.enviar(1,{lote:'lote_ml_1',bipes:{1:id(b)},reconciliacao:true});out(202,a.mudou)
});
await caso(203,async a=>{
 const b=bi(1);await a.scan([b]);await a.scan([],[id(b)]);await a.scan([{...b,ts:b.ts+50}]);
 const n=a.run('sharedScans.length');await a.scan([],[],[id(b).split('|')[0]]);out(203,n,a.run('sharedScans.length'));
});
await caso(215,async a=>{
 a.d.grava=true;const p=await a.pac([pac(1)]),b=await a.scan([bi(1)]);
 a.d.grava=false;out(215,p.ok,b.ok,criar(a.d).run('[sharedPackages.length,sharedScans.length]'));
});
await caso(216,async a=>{
 const x=bi(1),y=bi(2),z=bi(3);
 await a.scan([x,y]);await a.scan([],[id(x),id(y)]);
 a.d.erro='/data/scans-retirados.json';const b=criar(a.d);a.d.erro='';
 await b.scan([x]);await b.scan([],[id(z)]);
 out(216,b.run('sharedScans.length'),criar(a.d).run('Object.keys(scansRetirados).length'));
});
await caso(217,async a=>{
 a.sim.sit=9;await a.enviar(1,{lote:'lote_ml_1'});a.d.erro='/data/despacho-fila.json';
 const b=criar(a.d);a.d.erro='';await b.run('processarFilaDespacho()');out(217,a.mudou,b.mudou);
});
for(const modo of ["mudou","encolheu","503"])await caso(224,async a=>{
 const n=modo==="mudou"?224:225;let cancelado=false;
 const ids=Array.from({length:n===224?2:150},(_,i)=>i+1), feitos=[];
 a.cx.blingFetch=async (u,o={})=>{
  if(o.method==='PATCH'){const id=Number(u.split('/vendas/')[1].split('/')[0]);if(modo==='mudou'&&id===1)cancelado=true;feitos.push(id);ids.splice(ids.indexOf(id),1);return resp(200,{})}
  const off=(Number(u.split('pagina=')[1].split('&')[0])-1)*100;
  if(off&&modo==='503')return resp(503,{erro:true});
  return resp(200,{data:ids.slice(off,off+100).map(id=>({id}))});
 };
 await a.run('(async()=>{'+linhas(1580,1625)+'})()');
 out(n,modo,feitos.length,ids.length,cancelado&&feitos.includes(2),a.run('migrationLog.at(-1)'));
});
await caso(228,async a=>{
 await a.pac([pac(1)]);await a.pac([],{removidos:['1'],idsBling:['1']});out(228,a.lerInfo(1).status)
});
await caso(229,async a=>{
 await a.pac([pac(1,{status:'coletado',colTs:55})]);await a.scan([bi(1,{loteId:'lote_ml_1'})]);
 await a.pac([],{removidos:['1'],idsBling:[]});out(229,a.lerInfo(1).conhecido,a.run('sharedScans.length'));
});
await caso(231,async a=>{
 let n=0;a.sim.detalhe=u=>u.includes('/nfe/')?++n===1?resp(503,{}):resp(200,{data:{numero:'1'}}):resp(200,{data:{notaFiscal:{id:2}}});
 const lote=()=>a.post('/nfs-batch',{pedidos:[{blingId:1}]});
 await lote();a.run('for (const [i,v] of nfSemNota) nfSemNota.set(i,v-60000)');await lote();
 out(231,n,a.run('nfSemNota.size'));
});
await caso(232,async a=>{
 for(const i of [1,2]){a.sim.detalhe=()=>resp(200,{data:{id:i===1?3:undefined,situacao:{id:24}}});await a.enviar(i,{lote:'lote_ml_1'})}out(232,a.mudou);
});
await caso(235,async a=>{
 await a.pac([pac(1)]);await a.pac([],{removidos:['1'],idsBling:[]});
 const copia=a.run('('+linhas(2572,2591).split('res.json(')[1].split(');')[0]+')');
 out(235,a.lerInfo(1).conhecido,'pacotesSaidos' in copia)
});
await caso(223,async()=>{
 const a=criar(fake(),true);
 for(let i=0;i<501;i++)await a.cx.supabaseUpload('teste'+i,'YQ==');
 a.sim.ok=true;
 const gravado=await a.cx.supabaseUpload('teste0','Yg==');
 const lido=await a.cx.supabaseGet('teste0');
 out(223,a.run('photoStore.size'),gravado.ok,lido==='YQ==')
});
await caso(346,async a=>{
 const b=bi(1);
 await a.pac([pac(1)]);await a.scan([b]);
 let liberar,comecou=false;
 a.sim.detalhe=()=>new Promise(r=>{comecou=true;liberar=()=>r(resp(200,{data:{id:1,situacao:{id:24}}}))});
 await a.enviar(1,{bipes:{1:id(b)},lote:'lote_ml_1'});
 if(!comecou)throw Error('leitura ainda não iniciada');
 await a.scan([],[id(b)]);liberar();await tick();
 const agora=a.run('despachoFila.length');
 await a.run('processarFilaDespacho()');
 out(346,agora,a.run('despachoFila.length'),a.mudou.length);
});
})();
````

</details>

<details><summary>Expedição · tests/exp-empresa.cjs · A236, A337</summary>

#### `tests/exp-empresa.cjs`

````js
// Fila e cache do cliente simulados em memória. Não há segundo cadastro na aplicação atual.
const eq=require('node:assert/strict').deepEqual;
const trecho=(f,i,j)=>require('fs').readFileSync(f,'utf8').split('\n').slice(i-1,j).join('\n')+'\n';
function volume(){
 const m=new Map();
 return {existsSync:k=>m.has(k),writeFileSync:(k,v)=>m.set(k,v),readFileSync:k=>m.get(k),
 renameSync:(a,b)=>{m.set(b,m.get(a));m.delete(a)},getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}
}
const reiniciar=Function('fs','process','pedido',
 trecho('server.js',398,398)+trecho('server.js',1031,1086)+
 'loadDespachoFila();if(pedido){despachoFila.push(pedido);saveDespachoFila()}return [RITMO_CONTA,despachoFila]');
const abrir=Function('localStorage','bipe','let scans,packages;'+
 trecho('public/03-storage-helpers-som.js',1,28)+trecho('public/12-sync-init.js',393,393)+
 'if(bipe){scans.push(bipe);svScans()}return scans');
const disco=volume(),origem=volume(),pedido={id:'42'},bipe={etiqueta:'X',pedido:'42'};
const env=empresa=>({env:{BLING_RITMO_CONTA:empresa}});
eq(reiniciar(disco,env('origem'),pedido),['origem',[pedido]]);
eq(reiniciar(disco,env('outra')),['outra',[pedido]]);
eq(reiniciar(volume(),env('outra')),['outra',[]]);
abrir(origem,bipe);
eq(abrir(origem),[bipe]);eq(abrir(volume()),[]);
console.log('A337 persistência após mudar a conta de ritmo. Controle com disco e origem próprios')
````

</details>

<details><summary>Expedição · tests/fase-coleta.cjs · A346, A347</summary>

#### `tests/fase-coleta.cjs`

````js
// Diagnóstico complementar para #42, separado das 20 execuções padrão.
// Da raiz da Expedição, passar fila, volta ou limpeza. O ensaio espera o desfecho de cada asserção original.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const modo=process.argv[2];
if(!['fila','volta','limpeza'].includes(modo))throw Error('escolha fila, volta ou limpeza');
const fila=modo==='fila';
const f=path.resolve(fila?'test/lote-fechado-copia-velha.test.js':'test/navegador/dois-aparelhos.js');
let fonte=fs.readFileSync(f,'utf8');
function antes(de,texto){
  const n=fonte.indexOf(de);
  if(n<0||n!==fonte.lastIndexOf(de))throw Error('revisar o ponto de medição');
  fonte=fonte.slice(0,n)+texto+'\n'+fonte.slice(n);
}
if(fila){
  antes('const X14 =', 'await new Promise(r=>setTimeout(r,5500));');
  antes("assert.ok(await esperar(async () => (await fila()).indexOf('9814')", "await new Promise(r=>setTimeout(r,3000));console.log('A346 em fila, envios, situação', (await fila()).includes('9814'), patchesDe(9814), situacao(9814));");
}else{
  antes('const F = await aparelho(', "console.log('A347 antes do controle', (await noServidor()).some(t=>t.startsWith('ETQ-2/')));"+
    (modo==='volta'?"await C.sincronizar();":"await C.p.evaluate(()=>cancelarScan('ETQ-2'));await C.sincronizar();")+
    "console.log('A347 após controle', (await noServidor()).some(t=>t.startsWith('ETQ-2/')));");
  antes("assert.deepStrictEqual((await F.estado()).sessao.filter", "console.log('A347 F restaurou o anterior', (await F.estado()).sessao.includes('ETQ-2'));");
  antes("assert.deepStrictEqual([await lotesF(), despachos.map", "console.log('A347 tamanho enviado',despachos.map(d=>d.blingIds.length));");
}
const mod=new Module(f,module);
mod.filename=f;mod.paths=Module._nodeModulePaths(path.dirname(f));
mod._compile(fonte,f);
````

</details>

<details><summary>Shopee · tests/shopee.cjs · A237–A249, A252–A285</summary>

#### `tests/shopee.cjs`

````js
// Raiz da Shopee, Node e adm-zip do lock. As asserções descrevem o comportamento observado.
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const Zip = require('node:module').createRequire(path.resolve('server.js'))('adm-zip');
const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'fbs-revisao-'));
const env = {
  DATA_DIR: dir,
  PULAR_CRON: '1',
  FBS_ENVIAR_CNPJ: '1',
  FBS_CNPJ_X: '1'.repeat(14),
  INTERNAL_KEY: require('node:crypto').randomUUID(),
};
// Entradas e saídas vivem em um diretório novo. A única porta real é local no teste A282.
let agora = Date.UTC(2026, 11, 15),
  cenarios = 0;
const t = { key: 'x', shopee: {} },
  q = [],
  timers = [],
  nothing = () => {},
  esc = {};
const ret = (n, hit) => {
  cenarios++;
  console.log('A' + n, hit ? 'observado' : 'divergiu');
  if (!hit) process.exitCode = 1;
};
const mod = (name, deps, after = '', params = {}) => {
  const file = name === 'server' ? 'server.js' : 'modules/' + name + '.js';
  const box = {
    module: { exports: {} },
    process: { env },
    Buffer,
    __dirname: dir,
    URLSearchParams,
    global: esc,
    Date: class extends Date {
      constructor(...a) {
        super(...(a.length ? a : [agora]));
      }
      static now() {
        return agora;
      }
    },
    console: { log: nothing, warn: nothing, error: nothing },
    setTimeout: (f) => f(),
    ...params,
    require(k) {
      if (k in deps) return deps[k];
      if (['fs', 'path', 'https', 'crypto', 'zlib'].includes(k)) return require(k);
      throw Error('Dependência inesperada ' + k);
    },
  };
  vm.runInNewContext(fs.readFileSync(file, 'utf8') + '\n' + after, box, { filename: file });
  return box.module.exports;
};
const resp = (data, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => data,
  text: async () => JSON.stringify(data),
});
const ok = (response) => ({ ok: true, data: { response } }),
  recusa = { ok: false, data: { error: 'temporario' } };
// ZIPs com conteúdo de teste. As chaves são sequências sem validade fiscal.
async function testar() {
  let zips = [],
    modo;
  const fb = mod('fbs-nf', {
    'adm-zip': Zip,
    'node-fetch': (i) => ({ ok: true, arrayBuffer: () => zips[i] }),
    './shopee-api': {
      shopeeApiCall: async (_, ep, m, b) => {
        if (ep.includes('generate'))
          return modo === 'erro' || b.batch_download.document_type === 1
            ? recusa
            : { ok: true, data: { result_list: [{ request_id: 1 }] } };
        if (ep.includes('result'))
          return modo === 'status' ? recusa : { ok: true, data: { result_list: [{ request_id: 1, status: 'READY' }] } };
        return modo === 'parcial' ? recusa : ok(zips.map((_, i) => ({ file_link: String(i) })));
      },
    },
  });
  const handlers = {},
    express = Object.assign(
      () => ({
        get: (p, ...fn) => {
          handlers[p] = fn.at(-1);
        },
        post: nothing,
        listen: nothing,
        use: nothing,
      }),
      { json: nothing },
    );
  const sim = { express, dotenv: { config: nothing }, 'node-cron': {}, 'node-fetch': nothing, './modules/fbs-nf': fb };
  for (const nome of [
    'lojas',
    'shopee-api',
    'sync-engine',
    'bling-api',
    'supabase-log',
    'token-manager',
    'fbs-raio-x',
    'fbs-sonda-tipos',
  ])
    sim['./modules/' + nome] = {};
  mod('server', sim, '', { setTimeout: nothing, setInterval: nothing });
  async function rota(loja, nome, query = {}) {
    let data;
    await handlers['/:loja/fbs/ext/' + nome](
      { loja, headers: {}, query: { k: env.INTERNAL_KEY, ...query } },
      {
        json: (r) => {
          data = r;
        },
        status() {
          return this;
        },
      },
    );
    if (!data) throw Error('Sem retorno do Full');
    return data;
  }
  const xml = (nome, id, tipo = 1, pad = '', digito = id) => {
    const z = new Zip(),
      c = id.repeat(43) + digito;
    z.addFile(
      nome + '.xml',
      Buffer.from(
        '<NFe Id="NFe' +
          c +
          '"><tpNF>' +
          tipo +
          '</tpNF><emit><CNPJ>' +
          id.repeat(14) +
          '</CNPJ></emit><xPed>P</xPed>' +
          pad +
          '</NFe>',
      ),
    );
    return z.toBuffer();
  };
  const rodada = (key, b, dias = 30) => {
    zips = b;
    return fb.rotina({ key }, { dias });
  };
  const a = xml('a', '1'),
    b = xml('b', '2'),
    l = await rodada('x', [a]),
    nome = l.arquivos.saida.nome;
  const anterior = fb.chavesDoZip(nome);
  await rodada('x', [a, b]);
  const entrada = fb.chavesDoZip(nome);
  ret(241, entrada.length === 2 && entrada.some((k) => fb.cnpjDaChave(k) !== env.FBS_CNPJ_X));
  const confirm = (await rota(t, 'registrar', { arquivo: nome })).marcadas;
  ret(237, anterior.length === 1 && confirm.adicionadas === 2 && !fb.estadoAtual(t).precisa);
  await rodada('c', [a]);
  const seg = await rodada('c', [b], 1);
  ret(238, fb.chavesDoZip(seg.arquivos.saida.nome).join() === '2'.repeat(44));
  const disco = await rodada('d', [a]),
    write = fs.writeFileSync;
  let reg;
  try {
    fs.writeFileSync = () => {
      throw Error('ENOSPC');
    };
    reg = (await rota({ key: 'd' }, 'registrar', { arquivo: disco.arquivos.saida.nome })).marcadas;
  } finally {
    fs.writeFileSync = write;
  }
  ret(239, reg.adicionadas === 1 && !fb.lerImportadas('d').saida.length);
  const ruim = await rodada('r', [Buffer.from('ruim')]);
  const pendente = await rota({ key: 'd' }, 'estado');
  fs.writeFileSync(fb.caminhoZip(disco.arquivos.saida.nome), 'ruim');
  const estado = await rota({ key: 'd' }, 'estado');
  ret(240, pendente.precisa && ruim.ok && !ruim.novas.saida && estado.ok && !estado.precisa);
  const dup = await rodada('dup', [a, xml('a', '2')]);
  ret(242, dup.novas.saida === 2 && fb.chavesDoZip(dup.arquivos.saida.nome).length === 1);
  const nums = Array.from({ length: 5001 }, (_, i) => String(i).padStart(44, '0'));
  const add = fb.marcarImportadas('m', 'saida', nums);
  ret(
    243,
    add.adicionadas === 5001 && add.total === 5000 &&
      fb.lerImportadas('m').saida.length === 5000 &&
      !fb.lerImportadas('m').saida.includes(nums[0]),
  );
  // Cada parte individual fica abaixo do limite. O lote inteiro passa do limite.
  const partes = Array.from({ length: 8 }, (_, i) =>
    xml('parte' + i, '3', 1, require('crypto').randomBytes(400000).toString('base64'), String(i)),
  );
  const big = await rodada('big', partes);
  ret(
    244,
    partes.every((p) => p.length < 3000000) &&
      big.novas.saida === 8 &&
      fs.statSync(fb.caminhoZip(big.arquivos.saida.nome)).size > 3000000,
  );
  agora = Date.UTC(2026, 9, 30, 3) - 1;
  const antes = fb.avisoPrazoCnpj(t);
  agora++;
  const depois = fb.avisoPrazoCnpj(t),
    sem = fb.avisoPrazoCnpj({ key: 'sem' });
  delete env.FBS_CNPJ_X;
  const descoberto = fb.cnpjDaLoja(t);
  env.FBS_CNPJ_X = '1'.repeat(14);
  agora = Date.UTC(2026, 11, 15);
  modo = 'erro';
  const erro = await rodada('x', []);
  ret(245, antes && depois === null && sem && descoberto && /DESLIGUE/.test(erro.motivo) && !erro.aviso_prazo);
  modo = 'parcial';
  env.FBS_DOC_TYPES = '4,1';
  const falha = await rodada('x', []);
  modo = 'status';
  const estadoRuim = await rodada('x', []);
  modo = '';
  const parcial = await rodada('outra', [a]);
  env.FBS_ENVIAR_CNPJ = '0';
  const aviso = fb.avisoPrazoCnpj(t),
    loteAnterior = await rota(t, 'estado');
  env.FBS_ENVIAR_CNPJ = '1';
  ret(
    246,
    aviso &&
      !loteAnterior.aviso_prazo &&
      !loteAnterior.precisa &&
      falha.ok &&
      falha.sem_documento &&
      !falha.erro_api &&
      estadoRuim.ok &&
      estadoRuim.sem_documento &&
      estadoRuim.status.aindaProcessando.length === 1 &&
      parcial.ok &&
      !parcial.erro_api,
  );
  modo = '';
  env.FBS_DOC_TYPES = '4';
  const raio = mod('fbs-raio-x', { './fbs-nf': fb });
  const r = await raio.raioX({ key: 'c' }, { blingFetchFn: async () => resp({}) });
  ret(247, r.veredito === 'HA_NOTAS_REALMENTE_FORA_DO_BLING');
  const ent = xml('e', '3', 0);
  await rodada('p', [ent]);
  await rodada('p', [a]);
  await rodada('v', [a]);
  await rodada('v', [ent]);
  await rodada('juntos', [ent, a]);
  ret(
    248,
    fb.acharPorPedido('juntos', 'P').chave === '1'.repeat(44) &&
      fb.acharPorPedido('p', 'P').chave !== fb.acharPorPedido('v', 'P').chave,
  );
  const read = fs.readFileSync;
  try {
    fs.readFileSync = (n, ...args) => {
      if (String(n).endsWith('_depara-pedido-p.json')) throw Error('EIO');
      return read(n, ...args);
    };
    await rodada('p', [b]);
  } finally {
    fs.readFileSync = read;
  }
  ret(249, Object.keys(fb.lerDePara('p')).length === 1);
}
// Todas as respostas de rede são objetos locais. A coleta de NF e o motor rodam juntos.
let inicioSegunda;
async function envios() {
  let fetch,
    arquivo,
    postagens = 0,
    upload = 0,
    volumes = [],
    erro = '',
    pedido = { order_status: 'READY_TO_SHIP' },
    origem;
  const api = mod(
    'shopee-api',
    {
      './lojas': { SHOPEE_BASE: 'lab' },
      'node-fetch': (...a) => fetch(...a),
      'form-data': class {
        append(k, v) {
          if (k === 'file') arquivo = v.toString();
        }
        getHeaders() {
          return {};
        }
      },
    },
    'getValidShopeeToken=async()=>({});generateSign=()=>null',
  );
  const esperar = [],
    lojas = [t, { key: 'y' }];
  let erp;
  const b = mod(
    'bling-api',
    { './token-manager': { getValidBlingToken: async () => null }, 'node-fetch': (u) => erp(u) },
    '',
    {
      setTimeout: (f, d) => {
        esperar.push(d);
        f();
      },
    },
  );
  const etapa = [],
    ids = [];
  const log = { logSync: (o) => etapa.push(o), jaSincronizado: () => false };
  let tempo = 0;
  const motor = mod(
    'sync-engine',
    { './shopee-api': api, './bling-api': b, './supabase-log': log, './lojas': { lojasConfiguradas: () => lojas } },
    '',
    {
      setTimeout: (f, d) => {
        tempo += d;
        f();
      },
    },
  );
  const venda = 'A',
    duplicados = [
      { numeroLoja: venda, id: 1, situacao: 'cancelado' },
      { numeroLoja: venda, id: 2, situacao: 'aberto' },
    ];
  erp = (u) => {
    if (u.includes('/vendas?')) return resp({ data: duplicados });
    if (u.includes('/vendas/')) {
      ids.push(u.split('/').pop());
      return resp({ data: { notaFiscal: { id: 5 } } });
    }
    return resp({ data: { situacao: 5, xml: '<NFe Id="B"/>', chaveAcesso: 'A' } });
  };
  let pleno = 0;
  api.ehPedidoFull = async () => {
    pleno++;
    return { full: true };
  };
  fetch = (u, o) => {
    if (u.includes('upload_invoice')) {
      upload++;
      return resp(erro ? { error: erro } : {}, 503);
    }
    if (u.includes('ship_order')) {
      postagens++;
      return resp({}, 503);
    }
    if (u.includes('get_order_detail')) return resp({ response: { order_list: [pedido] } });
    if (u.includes('download_shipping_document')) {
      volumes.push(JSON.parse(o.body).order_list[0].package_number);
      return { status: 200, buffer: () => Buffer.from('^XA' + 'x'.repeat(volumes.length===1?200:300)) };
    }
    return resp({ response: { info_needed: { dropoff: [] } } });
  };
  const s = await motor.processarPedido(t, venda);
  ret(252, s.status === 'sucesso' && etapa.length === 2 && etapa.every((e) => e.status === 'sucesso'));
  ret(256, !pleno && upload === 1 && postagens === 1);
  duplicados.reverse();
  const direto = await b.buscarPedidoPorNumeroLoja(t, 'A'),
    pelaData = await b.criarBuscaPorJanela(t, {})('A');
  ret(258, ids.join() === '1' && direto.id === 2 && pelaData.id === 2);
  ret(259, s.chave === 'A' && arquivo === '<NFe Id="B"/>');
  erro = 'already';
  const dup = await motor.processarPedido(t, venda);
  ret(257, dup.status === 'sucesso' && postagens === 2);
  const ver = () => api.checarProntidaoEnvio(t, 'A');
  const pacote = { fulfillment_status: 'LOGISTICS_READY', is_shipment_arranged: false, package_number: 'segundo' };
  pedido = { order_status: 'CANCELLED' };
  const sem = await ver();
  pedido.package_list = [pacote];
  ret(254, sem.jaArranjado && (await ver()).pronto);
  pedido = {
    order_status: 'READY_TO_SHIP',
    package_list: [{ is_shipment_arranged: true, package_number: 'primeiro' }, pacote],
  };
  const etiqueta = await api.etiquetaPedido(t, 'A', null, true);
  ret(255, (await ver()).jaArranjado && volumes.join() === 'primeiro');
  {
  const longa=await api.etiquetaPedido(t,'A',null,true);
  const fonte=fs.readFileSync(path.resolve(process.env.MOVER||'../Mover-Pedidos-Aguardando-x-Atendido','lib/checkout/ciclo-empresa.js'),'utf8');
  const inicio=fonte.indexOf('const ehZpl = fmtSh');
  const corte=fonte.indexOf('} else {',fonte.indexOf('ehPdfSh) {',inicio));
  if(inicio<0||corte<inicio)throw Error('rever o consumidor do Mover');
  function gravou(et){
    let n=0;
    const ctx={bufSh:et.conteudo,fmtSh:et.formato,temEtiqueta:false,fs:{writeFileSync:()=>n++},
      _etqPath:'teste',_freioSh:{ok(){}},_shKey:'t',LOG:'teste',ped:{},console:{log(){}}};
    vm.runInNewContext(fonte.slice(inicio,corte+1),ctx);
    return n===1&&ctx.temEtiqueta;
  }
  ret(260, etiqueta.formato==='zpl'&&longa.formato==='zpl'&&etiqueta.conteudo.length===203&&longa.conteudo.length===303&&!gravou(etiqueta)&&gravou(longa));
  }
  const verificar = api.checarProntidaoEnvio;
  api.checarProntidaoEnvio = () => {
    throw Error('pane');
  };
  const excecao = await motor.processarPedido(t, venda);
  api.checarProntidaoEnvio = verificar;
  fetch = () => resp({ error: 'pane' });
  const prontidao = await ver();
  ret(
    253,
    excecao.status === 'sucesso' && postagens === 3 && prontidao.pronto && prontidao.status === 'check_api_erro',
  );
  let pags = 0;
  erp = () => resp({ data: ++pags > 15 ? [{ numeroLoja: 'fim' }] : Array(100).fill(duplicados[0]) });
  for (let i = 0; i < 2; i++) {
    pags = 0;
    const fim = await b.criarBuscaPorJanela(t, {})('fim');
    q.push(!fim && pags === 15);
  }
  ret(261, q.every(Boolean));
  fetch = (u) => {
    origem = new URLSearchParams(u.split('?')[1]);
    return resp({ response: { order_list: [] } });
  };
  await api.listarPedidosReadyToShip(t, 7);
  ret(
    262,
    origem.get('time_range_field') === 'create_time' && origem.get('time_to') - origem.get('time_from') === 604800,
  );
  fetch = () => resp({}, 503);
  const vazio = await api.listarPedidosPorStatus(t, 'CANCELLED');
  fetch = () => resp({ response: { order_list: [{ order_sn: 'A' }], more: true } });
  const parcial = await api.listarPedidosPorStatus(t, 'CANCELLED');
  let paginas = 0;
  fetch = () => resp({ response: { order_list: [{ order_sn: 'A' }], more: true, next_cursor: String(++paginas) } });
  const cortado = await api.listarPedidosPorStatus(t, 'CANCELLED');
  ret(
    266,
    paginas === 50 &&
      cortado.truncado.length === 1 &&
      !vazio.length &&
      !vazio.truncado &&
      parcial.length === 1 &&
      !parcial.truncado,
  );
  let envios = 0;
  fetch = (u) => {
    if (u.includes('ship_order') && ++envios === 1) throw Error('socket hang up');
    return resp({ response: {} });
  };
  await api.shipOrder(t, 'A');
  ret(280, envios === 2);
  api.listarPedidosPendentesNf = () => [];
  api.listarPedidosReadyToShip = () => {
    throw Error('502');
  };
  const falha = await motor.cicloLoja(t);
  ret(276, !falha.erros && !falha.detectados && !falha.erro_geral);
  let inicio;
  api.listarPedidosReadyToShip = (l) => {
    if (l.key === 'y') {
      inicio = tempo;
      return [];
    }
    return Array.from({ length: 10 }, (_, i) => ({ order_sn: String(i) }));
  };
  Object.assign(b, {
    buscarPedidoPorNumeroLoja: () => ({ id: 1 }),
    buscarNfPorPedido: () => 5,
    baixarXmlAutorizado: () => ({}),
  });
  api.uploadInvoice = nothing;
  api.shipOrder = nothing;
  api.checarProntidaoEnvio = () => ({ pronto: true });
  tempo = 0;
  await motor.cicloTodasLojas();
  inicioSegunda = inicio;
  // As cinco chamadas ficam pendentes enquanto o relógio manual está parado.
  const saidas = [],
    resolucoes = [];
  let relogio = 10000;
  const paralelo = mod(
    'bling-api',
    {
      './token-manager': { getValidBlingToken: async () => null },
      'node-fetch': () => {
        saidas.push(relogio);
        return resp({});
      },
    },
    '',
    { Date: { now: () => relogio }, setTimeout: (fn, d) => resolucoes.push({ fn, d }) },
  );
  await paralelo.blingFetch(t, 'local');
  const cinco = Promise.all(Array.from({ length: 5 }, () => paralelo.blingFetch(t, 'local')));
  await new Promise((r) => setImmediate(r));
  if (resolucoes.length !== 5) throw Error('A277 mudou o agendamento');
  relogio += 400;
  resolucoes.forEach((p) => p.fn());
  await cinco;
  esperar.length = 0;
  erp = () => ({ status: 429, headers: { get: () => 120 } });
  await b.blingFetch(t, 'local');
  ret(
    277,
    esperar.filter((d) => d === 1200).length === 3 &&
      !esperar.includes(120000) &&
      saidas[5] === saidas[1] &&
      resolucoes.every((p) => p.d === 400),
  );
}
// Manipuladores finais do Express, sem abrir servidor, inclusive o da lista após o encaminhamento.
async function rotas() {
  const handlers = {},
    agenda = (f, d) => {
      if (f.name === '_preAquecerIndices') timers.push([f, d]);
      else f();
    };
  const add = (p, ...args) => {
    handlers[p] = args.at(-1);
  };
  const express = Object.assign(() => ({ use: nothing, get: add, post: add, listen: nothing }), { json: nothing });
  const det = mod('shopee-devolucoes-detalhe', {});
  const item = { item_sku: 'pai', model_sku: 'filho', variation_sku: 'filho' };
  const negocio = { order_sn: 'A', item_list: [item], order_status: 'CANCELLED' };
  const api = {
    buscarDetalhesPedidos: () => [negocio],
    escrowPedido: () => ({ order_sn: 'B', order_income: { commission_fee: 7 } }),
  };
  const sim = {
    dotenv: { config: nothing },
    express,
    'node-cron': {},
    'node-fetch': () => {
      throw Error('fora do ensaio');
    },
    './modules/lojas': { getConfigLoja: () => t },
    './modules/shopee-api': api,
    './modules/shopee-devolucoes-detalhe': det,
  };
  for (const nome of [
    'token-manager',
    'sync-engine',
    'bling-api',
    'supabase-log',
    'fbs-nf',
    'fbs-raio-x',
    'fbs-sonda-tipos',
  ])
    sim['./modules/' + nome] = {};
  env.ADMIN_KEY = env.INTERNAL_KEY;
  const boot = () => mod('server', sim, '', { setTimeout: agenda, setInterval: agenda });
  boot();
  async function call(p, query = {}, body = {}) {
    let data;
    const req = { loja: t, headers: {}, query: { k: env.INTERNAL_KEY, ...query }, body };
    const res = {
      status() {
        return this;
      },
      json: (r) => {
        data = r;
      },
    };
    await handlers['/:loja/' + p](req, res);
    if (!data?.ok) throw Error('Resultado inesperado em ' + p);
    return data;
  }
  let nota;
  const sn = 'TESTE000001';
  api.shopeeApiCall = (_, ep, m, b) => {
    if (b) nota = b.note;
    return ok({ order_list: [{ order_sn: sn }] });
  };
  const n = await call('interno/nota-pedido', {}, { sn, nota: 'nova' });
  ret(263, n.anotada && nota === 'nova');
  const margem = await call('interno/margem-pedidos', { order_sns: 'A' });
  ret(264, margem.pedidos[0].order_sn === 'A' && margem.pedidos[0].escrow.commission_fee === 7);
  api.shopeeApiCall = (_, ep) =>
    ok(
      ep.includes('order_list')
        ? { more: true, order_list: [{ order_sn: 'A' }, { order_sn: 'B' }] }
        : { order_list: [{ order_sn: 'A', item_list: [{}] }] },
    );
  const venda = await call('interno/pedidos-do-dia');
  ret(
    265,
    venda.listados === 2 &&
      venda.pedidos.length === 1 &&
      !venda.parcial &&
      venda.pedidos[0].total === 0 &&
      venda.pedidos[0].itens[0].qtd === 1,
  );
  const dev = (q) => call('interno/devolucoes', q),
    um = (q) => call('devolucao', { dias: '1', order_sn: 'A', ...q });
  api.shopeeApiCall = () => recusa;
  const neg = await dev({ pedido: 'A' }),
    volta = await um();
  ret(267, /nao existe/.test(neg.motivo) && !volta.chegou_no_estoque && volta.passos.some((p) => p.erro));
  const track = { tracking: 'TESTE0001', dias: '1', refresh: '1' };
  esc._idxTrackingCancelados = { x: { mapa: { TESTE0001: negocio }, ts: 0, total: 1 } };
  const rec = await dev(track);
  ret(268, !rec.encontrado && rec.indice.cancelados === 0 && esc._idxTrackingCancelados.x.total === 0);
  let pags = 0,
    filtro;
  api.shopeeApiCall = (_, ep, m, b, q) => {
    if (ep.includes('order_list')) {
      filtro = q;
      pags++;
      return ok({ more: true, next_cursor: 'sig', order_list: [] });
    }
    return recusa;
  };
  await dev(track);
  ret(269, pags === 6 && filtro.includes('create_time'));
  let listas = 0;
  api.shopeeApiCall = () => {
    listas++;
    return ok({ return: [] });
  };
  const longo = await dev({ tracking: 'TESTE0001', dias: 60 });
  await dev({ dias: 1 });
  const rec2 = await dev({ dias: 120 });
  ret(270, longo.indice.dias === 1 && listas === 1 && rec2.cache);
  let paginas = 0;
  api.shopeeApiCall = (_, ep, m, b, q) => {
    paginas++;
    return ok({
      more: true,
      return: [{ return_sn: 'r' + paginas, order_sn: 'B', status: 'DONE', tracking_number: 'T' }],
    });
  };
  const pag = await um(),
    unica = paginas;
  paginas = 0;
  const col = await dev({ dias: 1, refresh: '1' });
  ret(271, !pag.return_sn && unica === 1 && paginas === 7 && col.qtd === 7 && !col.truncado);
  const ts = Date.UTC(2026, 9, 2) / 1000;
  api.shopeeApiCall = (_, ep) =>
    ok(
      ep.includes('return_list')
        ? { return: [{ order_sn: 'A', return_sn: 'um' }] }
        : ep.includes('detail')
          ? { is_arrived_at_warehouse: 1 }
          : { description: 'delivery failed', timestamp: ts },
    );
  const qual = await um({ return_sn: 'dois' });
  ret(272, qual.return_sn === 'um' && qual.chegou_no_estoque);
  ret(273, Date.parse(qual.chegou_em) === ts * 1000);
  api.shopeeApiCall = () => ok({ order_list: [negocio] });
  const canc = await dev({ pedido: 'A' }),
    anun = await call('interno/anuncio-do-pedido', { sn: 'A' });
  ret(
    274,
    canc.devolucao.itens[0].sku === 'pai' &&
      det.normalizarDaLista({ item: [item] }).itens[0].sku === 'pai' &&
      anun.itens[0].sku === 'filho',
  );
  let eventos = 0;
  api.shopeeApiCall = () => {
    eventos++;
    return recusa;
  };
  for (const [f] of timers) f();
  await new Promise((r) => setImmediate(r));
  ret(285, timers.map((x) => x[1]).join() === '15000,1500000' && eventos > 0); // Parada entre a terceira e quarta NF, nova instância com o mesmo diretório.
  let i = 0;
  Object.assign(sim['./modules/bling-api'], {
    buscarPedidoPorNumeroLoja: () => (++i <= 3 ? { id: i } : new Promise(nothing)),
    buscarNfPorPedido: () => 1,
    baixarXmlAutorizado: () => ({}),
  });
  sim['./modules/supabase-log'].logSync = nothing;
  api.uploadInvoice = nothing;
  const reparar = (query, loja = t) =>
    handlers['/:loja/resync-nfs']({ loja, query: { k: env.INTERNAL_KEY, ...query } }, { json: (o) => o });
  await reparar({ sns: 'A,B,C,D,E' });
  await new Promise((r) => setImmediate(r));
  const antes = await reparar({ status: 1 }),
    outro = await reparar({ status: 1 }, { key: 'y' });
  boot();
  const depois = await reparar({ status: 1 });
  ret(279, outro.loja === 'x' && antes.trocadas === 3 && antes.total === 5 && !depois.total);
  // A operação manual de outra loja encontra o ciclo em andamento.
  let terminar, codigo;
  sim['./modules/sync-engine'].cicloTodasLojas = () =>
    new Promise((r) => {
      terminar = r;
    });
  const trava = handlers['/sincronizar-ciclo']({ query: { k: env.INTERNAL_KEY } }, { json: nothing });
  await handlers['/:loja/sincronizar/:orderSn'](
    { loja: { key: 'y' }, query: { k: env.INTERNAL_KEY } },
    {
      status(c) {
        codigo = c;
        return this;
      },
      json: nothing,
    },
  );
  terminar({});
  await trava;
  ret(275, inicioSegunda === 320000 && codigo === 409);
  const dados = [
    { loja: 'x', order_sn: 'Z', criado_em: new Date().toISOString(), status: 'sucesso', etapa: 'ship_order' },
  ];
  const db = {
    from() {
      return this;
    },
    select() {
      return this;
    },
    eq(k, v) {
      this.rows = this.rows.filter((o) => o[k] === v);
      return this;
    },
    rows: dados,
    gte() {
      return this;
    },
    limit() {
      return { data: this.rows };
    },
  };
  const la = mod('supabase-log', { '@supabase/supabase-js': {}, fs: { existsSync: () => false } }, 'getClient=()=>db', {
    db,
  });
  let lista;
  Object.assign(sim['./modules/supabase-log'], {
    ultimasExecucoes: () => dados,
    lerLogDoDisco: () => [{ ...dados[0], loja: 'y' }],
  });
  await handlers['/logs'](
    { query: { k: env.INTERNAL_KEY } },
    {
      json: (r) => {
        lista = r;
      },
    },
  );
  ret(278, lista.total === 1 && (await la.jaSincronizado('Z', 6, 'y')));
  // Duas chamadas simultâneas sob estado vencido. Só contar a decisão de renovar.
  // Tanto o armazenamento como a renovação são locais e vazios.
  const duplo = async (nome, fn, ler, renovar) => {
    let contagem = 0;
    const vazio = () => ({ expires_at: 0 });
    const simular = async () => {
      contagem++;
      await new Promise((r) => setImmediate(r));
      return {};
    };
    const fonte = mod(nome, { 'node-fetch': nothing, './lojas': {}, fs: {} }, ler + '=vazio;' + renovar + '=simular;', {
      vazio,
      simular,
    });
    await Promise.all([fonte[fn](t), fonte[fn](t)]);
    return contagem;
  };
  const umCliente = await duplo('token-manager', 'getValidBlingToken', 'loadTokens', 'refreshBlingToken');
  const outroCliente = await duplo('shopee-api', 'getValidShopeeToken', 'loadShopeeTokens', 'refreshShopeeToken');
  ret(281, umCliente === 2 && outroCliente === 2);
  // Lint isolado com o resultado do shell quando o npx termina com erro em minúsculas.
  const ver = fs.readFileSync('scripts/verifica.js', 'utf8');
  const lint = ver.slice(ver.indexOf("const saida = execSync('npx"), ver.indexOf("} catch (e) { ruim('eslint"));
  let passou = false;
  vm.runInNewContext(lint, {
    js: [],
    cfg: '',
    RAIZ: dir,
    execSync: (c) => {
      if (c.endsWith('|| true')) return 'npm error unavailable';
      throw Error('sem ESLint');
    },
    ruim: nothing,
    ok: () => (passou = true),
  });
  ret(284, passou);
}
// Alterações deliberadas em cópias descartáveis que os testes deveriam perceber.
function cobertura() {
  const trocar = (nome, a, b) => {
    const texto = fs.readFileSync(nome, 'utf8'),
      novo = texto.replace(a, b);
    if (novo === texto) throw Error('Rever trecho em ' + nome);
    fs.mkdirSync(path.join(dir, path.dirname(nome)), { recursive: true });
    fs.writeFileSync(path.join(dir, nome), novo);
  };
  trocar('server.js', "if (req.query.cru !== '1') return next();", 'return res.json({});');
  trocar('modules/fbs-nf.js', 'function avisoPrazoCnpj(loja) {', '$& return null;');
  const executar = (nome) => {
    const f = 'test/' + nome + '.test.js';
    fs.mkdirSync(path.join(dir, 'test'), { recursive: true });
    fs.copyFileSync(f, path.join(dir, f));
    return (
      require('child_process').spawnSync(process.execPath, [f], {
        cwd: dir,
        env: { NODE_PATH: path.resolve('node_modules') + path.delimiter + (process.env.NODE_PATH || '') },
        timeout: 12000,
      }).status === 0
    );
  };
  ret(282, executar('rota-devolucoes-nao-duplica'));
  ret(283, executar('lembrete-cnpj-30-out') && executar('erro-nao-e-sem-full'));
}
testar()
  .then(envios)
  .then(rotas)
  .then(cobertura)
  .then(() => {
    if (cenarios !== 47) throw Error('Ensaio incompleto');
  })
  .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
````

</details>

<details><summary>Shopee · tests/cron-fbs.cjs · A336</summary>

#### `tests/cron-fbs.cjs`

````js
// Captura o agendamento de server.js. A rotina simulada registra as lojas recebidas.
const eq=require('node:assert/strict').deepEqual;
const {getConfigLoja}=require(require('path').resolve('modules/lojas'));
const js=require('fs').readFileSync('server.js','utf8').split('\n').slice(1661,1683).join('\n');
const agendar=Function('process','cron','getConfigLoja','fbsNf','setTimeout','console',js);
process.env.AMB_SYNC_FBS=process.env.GOOD_SYNC_FBS='1';
process.env.GIRASSOL_SYNC_FBS='0';
async function sim(FBS_NF_LOJAS){
 let chamada,lojas=[];
 agendar({env:{FBS_NF_LOJAS}},{schedule:(_,cb)=>{chamada=cb}},getConfigLoja,
 {rotina:async l=>{lojas.push(l.key+' '+l.fbs);return {ok:true}}},queueMicrotask,{log(){},error:console.error});
 await chamada();return lojas
}
(async()=>{
 eq(getConfigLoja('good').fbs,'sim');
 eq(await sim(),['amb sim']);
 eq(await sim('amb,good'),['amb sim','good sim']);
 eq(await sim('good,girassol'),['good sim','girassol nao']);
 console.log('A336 padrão, duas com Full e lista explícita. A rotina interna não foi acionada')
})().catch(e=>{console.error(e);process.exitCode=1})
````

</details>

<details><summary>Devoluções · tests/retorno.cjs · A286–A321</summary>

#### `tests/retorno.cjs`

````js
// Executar da raiz de Devoluções. Testes de caracterização da revisão.
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm')
const imp=require('node:module').createRequire(process.cwd()+'/package.json')
const lib=n=>imp('./lib/'+n)
function trecho(file,ini,fim){
 const s=fs.readFileSync(file,'utf8'), a=s.indexOf(ini), b=s.indexOf(fim,a+1)
 assert.ok(a>=0 && b>a,file)
 return s.slice(a,b)
}
function app(){
 const r={}; for (const m of ['get','post','delete','patch','put']) r[m]=(k,...h)=>{ r[k]=h.at(-1) }
 return r
}
async function chamar(fn,body,query={},id=1){
 let result
 await fn({body,query,params:{id},tipoUsuario:'admin',usuario:'teste'},{
 status(){return this}, json(x){result=x}})
 assert.ok(result?.ok,result?.erro||'sem resposta')
 return result
}
async function ciclo(qtd,novo,modo=''){
 const rotas=app(), envios=[], pedidos=[], retiradas=[], decisoes=[],ficha={id:5,tipo:'problema',defeito_qtd:3}
 const db={from(t){
  let filtros=[],patch,insert
  const q={eq(k,v){filtros.push(x=>x[k]===v);return q},
   in(k,v){filtros.push(x=>v.includes(x[k]));return q},limit(){return q},select(){return q},
   update(v){patch=v;return q},insert(v){insert=v;return q},
   then(done){
    if(t==='pecas'){
     if(insert[0].defeito_id===12) return done({error:{message:'recusa de teste'}})
     retiradas.push(...insert)
    }
    if(t==='devolucoes'&&filtros.every(f=>f(ficha))){Object.assign(ficha,patch);decisoes.push(ficha.tipo)}
    if(t!=='defeito_pedidos') return done({data:[]})
    if(insert){
     const p={...insert[0],id:pedidos.length+1}
     pedidos.push(p);return done({data:[{...p}]})
    }
    const achados=pedidos.filter(x=>filtros.every(f=>f(x)))
    if(patch) achados.forEach(x=>Object.assign(x,patch))
    done({data:achados.map(x=>({...x}))})
   }}
  return q
 }}
 const sku=modo==='ean'?'1'.repeat(13):'A'
 const chamarBling=async(u,o)=>{
  if(o?.method==='POST'){
   envios.push(o.data)
   if(modo==='503' && envios.length===1) return {ok:false,status:503,error:'Falha na requisição'}
   return {ok:true}
  }
  if(u.includes('codigo='+sku) && modo==='ean')return {ok:false,status:503}
  return {ok:true,data:{data:u.includes('?')?[{id:9,codigo:modo==='ean'?'B':'A',gtin:'0'.repeat(13)}]:{precoCusto:1}}}
 }
 lib('defeitos-ciclo')(rotas,{supabase:db,requerLogin(){},chamarBling,DEPOSITO_GERAL:4,
 modelo:{tabelas:{devolucoes:'devolucoes',pecasRetiradas:'pecas'},colunaData:'created_at',ativos:{},exclusao:'marca',tipoRestauradoPadrao:'problema'}})
 const criar=rotas['/api/defeitos/pedido'],decidir=rotas['/api/defeitos/pedido/:id/decidir']
 const entrada={sku,quantidade:qtd,defeito_id:5,doadores:[{defeito_id:11,peca:'x'},{defeito_id:12,peca:'y'}]}
 await chamar(criar,entrada)
 if(modo==='duplo')await chamar(criar,entrada)
 for(const p of pedidos)await chamar(decidir,{acao:'autorizar',quantidade:novo},{},p.id)
 return {envios,retiradas,decisoes,ficha}
}
async function relatorio(linhas,query={},tipoNoStatus=false,mudar=false){
 const a=app()
 const supabase={from(){
  let dados=linhas.slice()
  const q={order(){return q},neq(){return q},or(){return q},select(){return q},
   eq(k,v){dados=dados.filter(d=>d[k]===v);return q},
   ilike(k,v){dados=dados.filter(d=>d[k].includes(v.slice(1,-1)));return q},
   range(i,j){if(mudar&&i===0)linhas.unshift({...linhas[0],id:90});return {data:dados.slice(i,j+1)}}}
  return q
 }}
 lib('rotas-relatorios')(a,{supabase,buscarProdutos:null,tipoNoStatus,tamanhoDaPagina:2,
 tabelas:{devolucoes:'devolucoes',tags:'tags',devolucaoTags:'devolucao_tags'}})
 return chamar(a['/api/admin/relatorios/devolucoes'],{},query)
}
async function documentos(){
 const arquivo='amb-devolucoes/lib-AMB/rotas-admin-AMB.js'
 const bloco=(a,b)=>trecho(arquivo,'app.'+a,'app.'+b)
 const src=bloco("post('/api/admin/full-vincular/","post('/api/admin/lancar-por-nf")+
 bloco("get('/api/admin/resolver-id-nf","get('/api/admin/preparar-devolucao")+
 bloco("put('/api/admin/registrar-devolucao-gerada","put('/api/admin/concluir")
 const rotas=app(),chave='1'.repeat(44),posts=[]
 const cards=[1,2].map(id=>({id,grupo_triagem:'teste123',nf_chave:chave,nf_serie:'2',produto_sku:'A',produto_valor_unit:10,produto_qtd:1}))
 const supabase={from(){
  let linhas=cards,campos
  const q={select(){return q},eq(k,v){linhas=linhas.filter(x=>String(x[k])===String(v));return q},
   is(k,v){linhas=linhas.filter(x=>x[k]==v);return q},single(){return {data:linhas[0]}},
   update(c){campos=c;return q},then(f){linhas.forEach(x=>Object.assign(x,campos));f({data:linhas})}}
  return q
 }}
 const lista=Array.from({length:16},(_,i)=>({id:i+1,numero:100+i,serie:2,valorNota:10,itens:[{codigo:'A'}],xml:'teste'+i}))
 const opcoes=[{numero:1,id:9,serie:2,dataEmissao:'2026-01-02'},{numero:1,id:8,serie:1,dataEmissao:'2026-01-01'}]
 const {buscarNFnoBlingPorNumero}=lib('bling-buscas')({sleep(){},buscarNFePorId(){},buscarPedidoPorId(){},chamarBling:async()=>({ok:true,data:{data:opcoes}})})
 let modo='xml'
 const ctx={app:rotas,requerAdmin(){},supabase,TAB:'exemplo',sleep(){},console:{log(){},error(){}},
 listarDepositos:async()=>({depositos:[{id:3,descricao:'Geral',padrao:true}]}),
 chamarBling:async(u,o)=>{if(o?.method==='POST')posts.push(u);return {ok:true,data:{data:modo==='xml'?lista.slice(0,2):lista}}},
 buscarNFePorId:async id=>({ok:true,data:{data:lista[id-1]}}),
 fetch:async ref=>({ok:modo==='xml'||ref==='teste15',text:async()=>ref==='teste15'?chave:'2'.repeat(44)}),
 resolverIdNFPorChave:async()=>null,buscarNFnoBlingPorNumero}
 vm.runInNewContext(src,ctx)
 const acao=n=>rotas['/api/admin/'+n+'/:id']
 const v=acao('full-vincular')
 assert.equal((await chamar(v,{})).nf_devolucao_id_bling,'1','A294')
 modo='503'
 assert.equal((await chamar(v,{}, {},2)).nf_devolucao_id_bling,'1','A295')
 for(const id of [1,2]) await chamar(acao('full-lancar-estoque'),{}, {},id)
 assert.ok(posts.length===2&&posts[0]===posts[1],'A297')
 const registrar=acao('registrar-devolucao-gerada')
 for(const id of [1,90]) await chamar(registrar,{nf_devolucao_id_bling:'7'}, {},id)
 assert.equal(cards[0].nf_devolucao_id_bling,'7','A298')
 const b=await chamar(rotas['/api/admin/resolver-id-nf'],{},{numero:'1',chave:'0'.repeat(24)+'1'+'0'.repeat(19)})
 assert.equal(b.idBling,'9','A296')
 const r=await buscarNFnoBlingPorNumero('1','1')
 assert.ok(r.match && !r.nf && !r.data,'A300')
 const unico=lib('bling-buscas')({sleep(){},buscarNFePorId(){},buscarPedidoPorId(){},chamarBling:async()=>({ok:true,data:{data:[opcoes[1]]}})})
 const q={select(){return q},not(){return q},neq(){return q},is(){return q},limit(){return {data:[{id:1,nf_numero:'1',nf_serie:'1'}]}}}
 vm.runInNewContext(trecho('server.js',"app.post('/api/admin/reparar-nf-bling'",'// v4.26 - DIAGNOSTICO SHOPEE'),
 {app:rotas,requerAdmin(){},supabase:{from:()=>q},setTimeout:f=>f(),buscarNFnoBlingPorNumero:unico.buscarNFnoBlingPorNumero})
 const reparo=await chamar(rotas['/api/admin/reparar-nf-bling'],{})
 assert.deepEqual([reparo.corrigidos,reparo.nao_achados.length,reparo.nao_achados[0].erro],[0,1,undefined],'A300 NF encontrada, descartada no reparo')
}
async function tela(){
 const itens=['A','B'].map(sku=>({sku,ean:'0'.repeat(12),bipados:0,quantidade:1}))
 const estado={totalBipado:0,totalEsperado:2,itensEsperados:itens}
 const els={},document={getElementById:k=>els[k]??={style:{},value:0}}
 const bp=trecho('public/js/bipagem.js','function processarBipagem(','function eanTalvezTrocadoNaBipagem(')
 vm.runInNewContext(bp+";processarBipagem('0'.repeat(12))",{bipagemEstado:estado,document,beepOk(){},atualizarBotaoParcial(){}})
 assert.deepEqual(itens.map(x=>x.bipados),[1,0],'A307')
 const t=trecho('public/js/triagem.js','window._divisao = { chave:','function toggleConserto()')
 let sku='A'
 const janela={},futuros={}
 const ctx={document,window:janela,montarPayloadTriagem:()=>({produto_sku:sku,itens_devolvidos:[{sku,qtd:3}]}),
 fetch:u=>new Promise(resolve=>futuros[u.at(-1)]=x=>resolve({json:async()=>x}))}
 const [consulta,preparar,escolhida]=vm.runInNewContext(t+';[consultarDefeitosMesmoSku,prepararDivisao,divisaoEscolhida]',ctx)
 const un=consulta(); futuros.A({ok:true,unidades:[{id:1}]});await un
 assert.equal(janela._defeitosMesmoSku,undefined,'A292')
 const a=consulta();sku='B';const b=consulta()
 futuros.B({ok:true,itens:[{id:2}]});await b
 futuros.A({ok:true,itens:[{id:1}]});await a
 assert.equal(janela._defeitosMesmoSku[0].id,1,'A293')
 const aguarda=preparar()
 assert.equal(escolhida(),null,'A305')
 futuros.l({disponivel:false});await aguarda
}

async function formulario(){
 const tri='public/js/triagem.js',painel='amb-devolucoes/public-AMB/painel-AMB.html'
 const fonte=trecho(tri,'function montarPayloadTriagem()','function mostrarSucesso(')+
  trecho(tri,'window._divisao = { chave:','function abrirModalDivergente()')+
  trecho(painel,'function faltasDevolucaoParcial(reg)','function faltasDoCard(')
 const nf={itens:[{sku:'A',quantidade:1,valor:10},{sku:'B',quantidade:2,valor:100}]}
 const ultimaBusca={nf},bipagemEstado={},envios=[],els={}
 const document={getElementById:k=>els[k]??={style:{},value:'texto'}}
 const ctx={ultimaBusca,bipagemEstado,document,window:{},semFotosMarcado:()=>true,toast(){},fetch:async(u,o)=>{
   if(!o?.body)return new Promise(()=>{})
   envios.push([u,JSON.parse(o.body)])
   return {json:async()=>({ok:false})}
 }}
 const [montar,faltas,iniciar,enviar]=vm.runInNewContext(fonte+';[montarPayloadTriagem,faltasDevolucaoParcial,prepararDivisao,enviarProblema]',ctx)
 const sem=montar()
 assert.deepEqual([sem.produto_qtd,sem.itens_devolvidos,faltas({...sem,nf_itens:nf.itens,defeito_qtd:1}).length],[3,null,0],'A306')
 assert.deepEqual([sem.produto_sku,sem.produto_valor_unit],['A',10],'A319')
 const v=trecho(tri,'function abrirModalDivergente()','async function buscarProdutoDivergente(')+trecho(tri,'async function encerrarDivergente()','function iniciarFluxoParcial(')
 const entrada=vm.runInNewContext(v+';[abrirModalDivergente,encerrarDivergente,()=>divergenteEstado]',Object.assign(ctx,{divergenteEstado:{},escapeHtml:x=>x,setTimeout(){},montarPayloadTriagem:montar}))
 for(const id of ['modalDivergente','divergenteObs'])document.getElementById(id).classList={add(){}}
 entrada[0]()
 entrada[2]().produtoCorreto={sku:'C',titulo:'C'}
 ctx.window._fotosDivergente=['x','y','z']
 await entrada[1]()
 const registro=envios.shift()[1]
 assert.deepEqual([registro.produto_sku_esperado,registro.produto_correto_sku,registro.produto_valor_unit],['A','C',10],'A319 esperado e recebido')
 const rel=await relatorio([{...registro,id:4,produto_sku:'C',tipo:'divergente'}])
 assert.equal(rel.cards.valorTotal,10,'A319 valor')

 Object.assign(bipagemEstado,{busca:ultimaBusca,itensEsperados:[{sku:'C',bipados:3}]})
 iniciar()
 await enviar()
 assert.deepEqual([envios[0][0],envios[0][1].produto_qtd,envios[0][1].defeito_qtd],['/api/triagem/problema',3,1],'A305')
 const codigo=trecho(painel,'(function vigiaFull()', '// Lança o estoque de entrada da devolução vinculada')
 const bots=Array.from(fs.readFileSync(painel,'utf8').matchAll(/onclick="(fullVincular[^"]*)"/g),x=>x[1])
 assert.equal(bots.length,3)
 for(const exemplo of bots){
  let ciclo,n=0
  vm.runInNewContext(codigo,{document:{hasFocus:()=>true,querySelector:()=>({getAttribute:()=>exemplo.replace('$'+'{d.id}','2')})},
   setInterval(){},setTimeout(f){ciclo=f},fullVincular:async()=>{n++;return {ok:true}}})
  await ciclo()
  assert.equal(n,0,'A318')
 }
 const quieto=trecho('amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js','async function concluirQuieto(id)','const ehProblemas = secao')
 let chamadas=0
 const r=await vm.runInNewContext(quieto+';concluirQuieto(1)',{window:{},fetch:async()=>{chamadas++;return {status:500,ok:false}}})
 assert.deepEqual([chamadas,r],[1,undefined],'A299')
}
async function painel(){
 const p='amb-devolucoes/lib-AMB/', f=p+'compat-AMB.js'
 const todas=Array.from({length:81},(_,id)=>({id,status:'problema'}))
 let erro=true
 const q={select(){return q},eq(k,v){q.v=v;return q},order(){return q},limit(n){
   return erro?{error:{message:'simulada'}}:{data:todas.filter(x=>x.status===q.v).slice(0,n)}
 }}
 const src=trecho(p+'supabase-AMB.js','async function listarFila(','async function obterTriagem(')
 const listarFila=vm.runInNewContext(src+';listarFila',{T:{},conectar:()=>({from:()=>q})})
 const router=app()
 const rota=trecho(f,"router.get('/api/admin/devolucoes'","router.get('/api/admin/sku-depara'")
 vm.runInNewContext(rota,{db:{listarFila},router,auth:{},_marcadoresEstornada:x=>x,require:require('node:module').createRequire(process.cwd()+'/'+f)})
 const fila=()=>chamar(router['/api/admin/devolucoes'],{})
 assert.equal((await fila()).total,0,'A309')
 erro=false
 assert.equal((await fila()).total,80,'A310')
 const cap=['G','A'].map((empresa,i)=>({pedido:'same',empresa,shipment:'pacote'+i,marketplace:'ml'}))
 const esperado=lib('devolucao-parcial').esperadoDeCapturadas
 assert.deepEqual([esperado(cap).SAME,esperado(cap.slice(0,1)).SAME],[2,1],'A311')
}
async function esquema(){
 const dados=imp('./sql/schema-producao-2026-11-20.json')
 const tabela=k=>dados.find(x=>x.tabela===k).estrutura
 assert.match(tabela('devolucoes'),/col id uuid/,'A320')
 for(const tab of ['pecas_retiradas','defeito_comentarios','defeito_pedidos'])assert.match(tabela(tab),/col defeito_id bigint/,'A320')
 assert.match(tabela('devolucoes'),/col shipment_id text not null/,'A321')
 let linha,codigo
 const q={select(){return q},eq(){return {data:[]}},insert(x){linha=x;return q},single(){return {error:{message:'recusa simulada'}}}}
 const rotas=app(),marcadores=lib('marcadores-estornada')
 vm.runInNewContext(trecho('server.js',"app.post('/api/admin/sem-retorno/registrar'","app.get('/api/admin/sem-retorno'"),
 {app:rotas,requerAdmin(){},marcadores,supabase:{from:()=>q}})
 await rotas['/api/admin/sem-retorno/registrar']({body:{pedido:'pedido',chave_caso:'caso'}},{status(v){codigo=v;return this},json(){}})
 assert.ok(linha&&!('shipment_id' in linha)&&codigo===500,'A321')
}

async function gruposGood(envio){
 const corpo=trecho('server.js','const umaVezPorGrupoGood =','// v3.18.0 - PRODUTO DIVERGENTE')
 const gravados=[],supabase={from(){
  let dados=gravados.slice(),inserir
  const q={eq(k,v){dados=dados.filter(x=>x[k]===v);return q},limit(){return q},
   insert(rows){inserir=rows;return q},select(){
    if(inserir){
     dados=inserir.map((x,i)=>({...x,id:gravados.length+i+1}))
     gravados.push(...dados)
    }
    return q
   },then(f){f({data:dados})}}
  return q
 }}
 function instancia(){
  const rotas=app()
  vm.runInNewContext(corpo,{app:rotas,require:imp,TRIAGEM_DIVIDIDA:lib('triagem-dividida'),supabase,
   requerEstoquista(){},exigirFotosValidas(){},recadoPendente:()=>null,mailer:null,skuAtualGOOD:x=>x,agendarEnriquecimento(){}})
  return rotas['/api/triagem/dividida']
 }
 const um=instancia()
 const dados={...envio,shipment_id:'teste',fotos:Array(6).fill('foto-local')}
 await Promise.all([chamar(um,dados),chamar(um,dados)])
 assert.equal(gravados.length,2)
 const reenvio=await chamar(um,dados)
 assert.equal(reenvio.ja_gravado,true)
 await chamar(um,{...dados,forcar:true,grupo_triagem:'nova-operacao'})
 assert.equal(new Set(gravados.map(x=>x.grupo_triagem)).size,2,'A304 retriagem distinta permitida')
 gravados.length=0
 await Promise.all([chamar(um,dados),chamar(instancia(),dados)])
 assert.equal(gravados.length,4,'A304 GOOD mesma chave entre instâncias')
 gravados.length=1
 const parcial=await chamar(um,dados)
 assert.ok(parcial.ja_gravado && !parcial.aprovado.id,'A304 GOOD par incompleto')
}
async function concluirFabrica(linhas){
 const admin='amb-devolucoes/lib-AMB/'
 const criar=vm.runInNewContext(trecho(admin+'supabase-AMB.js','function linhaDaTriagem(','async function registrarTriagem(')+';linhaDaTriagem',{})
 const cards=linhas.map(({tipo,...x})=>({...x,...criar({...x,status:tipo})}))
 const antes=await relatorio(cards,{},true)
 assert.equal(antes.cards.percentualProblema,100,'A303 antes')
 const rotas=app(),supabase={from(){return {update(p){return {eq(k,v){Object.assign(cards.find(x=>x[k]===v),p);return {}}}}}}}
 vm.runInNewContext(trecho(admin+'rotas-admin-AMB.js',"app.put('/api/admin/concluir/:id'","app.delete('/api/admin/devolucao/:id'"),
 {app:rotas,supabase,TAB:'ficticia',requerAdmin(){}})
 for(const {id} of cards)await chamar(rotas['/api/admin/concluir/:id'],{}, {},id)
 const depois=await relatorio(cards,{},true)
 assert.deepEqual([depois.cards.percentualProblema,depois.cards.totalUnidades,depois.cards.valorTotal],[0,3,40],'A303 depois')
}

async function main(){
 await formulario();await painel();await esquema()
 await documentos();await tela()
 const p=await ciclo(5,2)
 assert.equal(p.envios[0].quantidade,5,'A286')
 assert.equal(p.retiradas.length,1,'A291')
 assert.equal((await ciclo(1,1,'503')).envios.length,2,'A287')
 assert.equal((await ciclo(1,1,'ean')).envios[0].produto.id,9,'A288')
 const uma=await ciclo(1,1)
 assert.deepEqual([uma.envios[0].quantidade,uma.ficha.defeito_qtd,uma.ficha.tipo],[1,3,'recuperado'],'A290 uma de três')
 const dup=await ciclo(1,1,'duplo')
 assert.equal(dup.envios.length,2,'A289')
 assert.deepEqual(dup.decisoes,['recuperado','recuperado'],'A290 estado da ficha')
 const td=lib('triagem-dividida')
 const itens=[{sku:'A',qtd:2,boas:1,valor_unit:10},{sku:'B',qtd:1,boas:0,valor_unit:20}]
 const par=td.montarPar({},td.dividirItens(itens))
 const linhas=['problema','aprovado'].map((tipo,i)=>({...par[tipo],id:i+1,tipo,grupo_triagem:'mesmogrupo',order_id:'X'}))
 assert.equal(lib('devolucao-parcial').agrupar(linhas,{X:2})[0].completo,true,'A301')
 assert.deepEqual([linhas[0].produto_sku,linhas[0].produto_qtd],['A',2],'A302')
 const original=await relatorio(linhas)
 assert.equal(original.cards.totalProblema,1)
 await concluirFabrica(linhas)
 const fim=linhas.map(x=>({...x,tipo:'devolucao',status:'concluido'}))
 assert.equal((await relatorio(fim,{},true)).cards.totalProblema,0,'A303')
 const base='amb-devolucoes/lib-AMB/compat-AMB.js'
 const src=trecho(base,'const umaVezPorGrupo = TRIAGEM_DIVIDIDA.umaVezPorChave()',"/** Veio produto DIFERENTE")
 const salvos=[],db={triagensDoGrupo:async()=>({ok:true,registros:salvos.slice()}),
  registrarGrupoTriagem:async rows=>{
   const registros=rows.map(r=>({...r,id:salvos.length+1+(r.status==='aprovado'?1:0)}))
   salvos.push(...registros);return {ok:true,registros}
  },defeitosDoSku:async()=>({ok:true,unidades:[]})}
 function instancia(){
  const router=app()
  vm.runInNewContext(src,{router,db,TRIAGEM_DIVIDIDA:td,auth:{},exigirFotosValidas(){},minimoDeFotosNoProblema(){},
   require:require('node:module').createRequire(process.cwd()+'/'+base),corpo:r=>r.body,comDescricao:x=>x,completarRegistro:x=>x})
  return router['/api/triagem/dividida']
 }
 const envio={itens_devolvidos:itens,grupo_triagem:'mesmogrupo',localizacao:'RET',order_id:'X'}
 await gruposGood(envio)
 const f=instancia()
 await Promise.all([chamar(f,envio),chamar(f,envio)])
 assert.equal(salvos.length,2)
 salvos.length=0
 await Promise.all([chamar(f,envio),chamar(instancia(),envio)])
 assert.equal(salvos.length,4,'A304')
 salvos.length=1
 const outra=await chamar(f,{...envio,itens_devolvidos:[{sku:'C',qtd:5,boas:3}]})
 assert.ok(outra.ja_gravado && !outra.aprovado.id,'A304 parte ausente')
 const cinco=td.dividirItens([{qtd:5,boas:2,aguardando:1,divergente:1}])
 assert.deepEqual([cinco.qtdDefeito,cinco.qtdBoas],[3,2],'A308')
 assert.equal((await relatorio(linhas,{tipo:'aprovado'})).cards.totalAprovado,1,'A312')
 assert.equal((await relatorio(linhas,{produto_sku:'B'})).cards.total,0,'A313')
 assert.equal(original.cards.valorTotal,40)
 const movel=await relatorio([...linhas],{},false,true)
 assert.equal(movel.cards.valorTotal,50,'A314')
 assert.equal(original.porMarketplace[0].nome,'mercadolivre','A315')
 process.env.TZ='UTC'
 const data=trecho('public/admin/relatorios.js','function fmtData(','// CARREGAR DADOS')
 const campos={dataInicio:{},dataFim:{}},iso='2027-01-01T02:30:00Z'
 const d=vm.runInNewContext(data+';setarDatasPadrao();fmtDataCurta(iso)',{iso,document:{getElementById:k=>campos[k]},Date:class extends Date{static now(){return Date.parse(iso)}}})
 assert.deepEqual([d,campos.dataInicio.value,campos.dataFim.value],['01/01/2027','2026-12-01','2026-12-31'],'A316')
 const arq='public/admin/relatorios.js'
 const planilhas=[]
 const XLSX={utils:{json_to_sheet:x=>{planilhas.push(x);return {}},book_new(){},book_append_sheet(){}},writeFile(){}}
 const excel=trecho(arq,'function valorDaDevolucao(','function ordenarPor(')+trecho(arq,'function exportarExcel()','// EVENTS')
 const dadosAtual={devolucoes:original.devolucoes.map(x=>({...x,created_at:iso}))}
 vm.runInNewContext(data+excel+';exportarExcel()',{
  dadosAtual,XLSX,ordenacaoAtual:{col:'produto_qtd',dir:'desc'},document:{getElementById:()=>({})}})
 const linha=planilhas[0][0]
 assert.deepEqual([linha.SKU,linha.Qtde,linha['Valor total']],['A',2,30],'A313 exportação')
 assert.equal(linha.Data,'01/01/2027','A316 exportação')
 const estorno={...linhas[1],problema_descricao:'[ESTORNADA SEM RETORNO]',itens_devolvidos:null,produto_qtd:3}
 assert.equal(lib('devolucao-parcial').agrupar([estorno],{}).length,0)
 assert.equal((await relatorio([estorno])).cards.totalUnidades,3,'A317')
 console.log('Cenários de Devoluções reproduzidos')
}
main().catch(e=>{console.error(e);process.exitCode=1})
````

</details>

<details><summary>Devoluções · tests/retorno-mais.cjs · A302, A304, A306, A310, A311, A320</summary>

#### `tests/retorno-mais.cjs`

````js
// Rodar da raiz de Devoluções. Cada asserção descreve o comportamento na revisão.
const fs=require('node:fs'), assert=require('node:assert/strict'), vm=require('node:vm')
const mod=require('node:module').createRequire(process.cwd()+'/package.json')
function trecho(arquivo,de,ate){
 const t=fs.readFileSync(arquivo,'utf8'),i=t.indexOf(de),j=t.indexOf(ate,i+1)
 assert.ok(i>=0&&j>i,de)
 return t.slice(i,j)
}
function rota(codigo,ctx,endereco){
 const tabela={},guardar=(p,...f)=>{tabela[p]=f.at(-1)},app={get:guardar,post:guardar}
 vm.runInNewContext(codigo,{app,router:app,...ctx})
 return async(body={})=>{
  let resposta
  await tabela[endereco]({body,usuario:'teste'},{status(){return this},json(x){resposta=x}})
  assert.ok(resposta?.ok,resposta?.erro||endereco)
  return resposta
 }
}

async function tela(){
 const tri='public/js/triagem.js', painel='amb-devolucoes/public-AMB/painel-AMB.html'
 const fonte=trecho(tri,'function montarPayloadTriagem()','function mostrarSucesso(')+
  trecho(tri,'window._divisao = { chave:','function abrirModalDivergente()')
 const nf={numero:'1',serie:'1',itens:[{sku:'A',quantidade:2,valor:10},{sku:'B',quantidade:1,valor:20}]}
 const ultimaBusca={nf},bipagemEstado={},els={},etiquetas=[],envios=[]
 const campo=k=>els[k]??={style:{},value:'teste'}
 const fotos=()=>Array.from({length:6},(_,i)=>({url:'local-'+i}))
 const janela={fotosUploadadas:fotos()}
 const [abrir,enviar]=vm.runInNewContext(fonte+';[prepararDivisao,enviarProblema]',{
  ultimaBusca,bipagemEstado,document:{getElementById:campo},window:janela,
  semFotosMarcado:()=>false,toast(){},avisarFotosPendentes(){},escapeHtml:x=>x,
  abrirPopupEtiquetaDefeito:x=>etiquetas.push(x),fetch:async(u,o)=>{
   if(o?.body)envios.push([u,JSON.parse(o.body)])
   return {json:async()=>({ok:true,disponivel:true})}
  }})
 campo('problemaQtd').value='1'
 await abrir()
 await enviar()
 const [url,sem]=envios[0]
 assert.deepEqual([url,sem.produto_qtd,sem.itens_devolvidos,sem.defeito_qtd],['/api/triagem/problema',3,null,1])
 const problemas=[{},{problema_descricao:'[DEVOLUCAO PARCIAL]'},{grupo_triagem:'mesmogrupo'}]
  .map((x,i)=>({...sem,nf_itens:nf.itens,id:String(i+1),...x}))
 const marcados=problemas.map(m=>({dataset:{id:m.id,nfnum:m.nf_numero,sorascunho:'0',full:'0'}}))
 const filtro=trecho(painel,'function faltasDevolucaoParcial(reg)','function travaDevolucaoParcial(')+
  trecho('amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js','const fila = marcados','const puladosFull =')
 const ids=vm.runInNewContext(filtro+';fila.map(x=>x.id)',{dados:{problemas},marcados})
 assert.deepEqual([...ids],['1'],'A306 somente a NF sem marca de parcial entrou no lote')
 Object.assign(bipagemEstado,{busca:ultimaBusca,itensEsperados:nf.itens.map(x=>({...x,bipados:x.quantidade}))})
 janela.fotosUploadadas=fotos()
 campo('divBoas0').value='1'
 campo('divBoas1').value='0'
 await abrir()
 await enviar()
 const [destino,par]=envios[1]
 assert.equal(destino,'/api/triagem/dividida')
 assert.deepEqual(par.itens_devolvidos.map(x=>[x.sku,x.qtd-x.boas]),[['A',1],['B',1]])
 assert.deepEqual(etiquetas.slice(1).map(x=>[x.sku,x.qtd]),[['A',2]],'A302 etiqueta no popup')
 return par
}

async function reenvio(body){
 const f='amb-devolucoes/lib-AMB/compat-AMB.js'
 const codigo=trecho(f,'const umaVezPorGrupo = TRIAGEM_DIVIDIDA.umaVezPorChave()',"/** Veio produto DIFERENTE")
 const salvos=[],db={
  triagensDoGrupo:async k=>({ok:true,registros:salvos.filter(x=>x.grupo_triagem===k)}),
  registrarGrupoTriagem:async(rows,k)=>{
   const registros=rows.map((x,i)=>({...x,grupo_triagem:k,id:salvos.length+i+1}))
   salvos.push(...registros)
   return {ok:true,registros}
  },defeitosDoSku:async()=>({ok:true,unidades:[]})}
 const enviar=rota(codigo,{db,TRIAGEM_DIVIDIDA:mod('./lib/triagem-dividida'),auth:{},exigirFotosValidas(){},
  minimoDeFotosNoProblema(){},require:require('node:module').createRequire(process.cwd()+'/'+f),
  corpo:r=>r.body,comDescricao:x=>x,completarRegistro:x=>x},'/api/triagem/dividida')
 const primeira=await enviar({...body}),inteira=await enviar({...body})
 assert.ok(inteira.ja_gravado&&inteira.aprovado.id===primeira.aprovado.id&&salvos.length===2)
 salvos.splice(salvos.findIndex(x=>x.status==='aprovado'),1)
 const parcial=await enviar({...body})
 assert.ok(parcial.ja_gravado&&parcial.problema.id&&!parcial.aprovado.id&&salvos.length===1,'A304 mesma chave e itens, irmã excluída')
}
async function painel(){
 const codigo=trecho('server.js','function ehDefeitoDeEstoqueManual(d)','// v3.15.0 (Fase 3B)')
 const lista=Array.from({length:1001},(_,i)=>({id:i+1,order_id:'P'+(i+1),tipo:i<1000?'aprovado':'problema'}))
 const cap=[]
 for(const [i,marketplace,produto_qtd] of [[1,'ml'],[2,'ml',1],[3,'ml',2],[4,'tiktok',1],[300,'tiktok',1],[301,'tiktok',1]]){
  for(const j of [1,2])cap.push({pedido:'P'+i,marketplace,produto_qtd,shipment:'pacote'+i+'-'+j,empresa:i<=4&&j===2?'outra':'good'})
 }
 const devParcial=mod('./lib/devolucao-parcial'),esperado=devParcial.esperadoDeCapturadas(cap.filter(x=>x.empresa==='good'))
 assert.deepEqual([esperado.P1,esperado.P3,esperado.P4,esperado.P300,esperado.P301],[1,1,1,2,2])
 const supabase={from(t){
  let dados=t==='devolucoes'?lista:cap
  return {select(){return this},order(){return this},limit(n){return {data:dados.slice(0,n)}},
   eq(k,v){dados=dados.filter(x=>x[k]===v);return this},in(k,vs){return {data:dados.filter(x=>vs.includes(x[k]))}}}
 }}
 const carregar=rota(codigo,{devParcial,supabase,requerAdmin(){},marcadores:mod('./lib/marcadores-estornada'),
  corrigirMarketplaceExibido:mod('./lib/marketplace-exibido').corrigirMarketplaceExibido},'/api/admin/devolucoes')
 const r=await carregar()
 assert.deepEqual([r.total,r.problemas.length],[1000,0],'A310 problema na 1001ª linha')
 const caixas=i=>r.aprovadas.find(x=>x.id===i).parcial?.esperadas
 assert.deepEqual([1,2,3,4].map(caixas),[2,undefined,2,2],'A311 colisão forçada e teto do ML')
 assert.deepEqual([300,301].map(caixas),[2,undefined],'A311 301º pedido sem cruzamento')
}

async function doador(){
 const codigo=trecho('server.js',"app.post('/api/triagem/consertado'","// v4.00 - BUSCA DE PRODUTO")
 const tabelas=[],supabase={from(t){return {
  insert(){tabelas.push(t);return this},select(){return this},single(){return {data:{id:'novo'}}}
 }}}
 const consertar=rota(codigo,{supabase,requerEstoquista(){},exigirFotosValidas(){},recadoPendente(){},
  skuAtualGOOD:x=>x,enviarEmailProblema(){},gravarMarketplaceTriagem(){}},'/api/triagem/consertado')
 const gravar=async doador_id=>{
  tabelas.length=0
  await consertar({shipment_id:'teste',descricao:'teste',peca:'a',doador_id})
  return tabelas.slice()
 }
 assert.deepEqual(await gravar('123'),['devolucoes','pecas_retiradas'],'A320 controle numérico')
 assert.deepEqual(await gravar('00000000-0000-4000-8000-000000000001'),['devolucoes'],'A320 UUID sem tentativa de registrar retirada')
}

async function main(){
 await reenvio(await tela())
 await painel()
 await doador()
 console.log('A302 A304 A306 A310 A311 A320 reproduzidas com controles locais')
}
main().catch(e=>{console.error(e);process.exitCode=1})
````

</details>

<details><summary>Devoluções · tests/retorno-pg.cjs · A304, A320, A321</summary>

#### `tests/retorno-pg.cjs`

````js
// Complemento descartável do teste de PostgREST. Na raiz de Devoluções, com os binários locais do teste.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const f=path.resolve('test/postgrest-real-triagem.test.js'),fonte=fs.readFileSync(f,'utf8');
const ini=fonte.indexOf('      const r1 ='),fim=fonte.lastIndexOf('  } catch (err) {');
if(ini<0||fim<ini||!fs.existsSync(path.join(require('os').tmpdir(),'postgrest-cache-v14.5/postgrest')))throw Error('Conferir o teste e o binário local do PostgREST 14.5');
const trecho=`
      const good=e.nome==='GOOD',chave='auditoria-354-'+e.nome;
      const post=(p,corpo)=>s.pedir(e.rota+'/api/'+p,{metodo:'POST',cookie:dono,corpo});
      const dados={...base(7),grupo_triagem:chave,sem_fotos:true,fotos:[],localizacao:'DEF-1',descricao:'teste',produto_qtd:2,
        itens_devolvidos:[{sku:'A',qtd:2,boas:1,valor_unit:10}]};
      const criar=()=>post('triagem/dividida',dados);
      const par=await criar(),repetir=await criar();
      const qtd=pg.sql("select count(*) from "+T+" where grupo_triagem='"+chave+"'");
      ok(par.status===200&&repetir.status===200&&qtd==='2','A304 série local '+par.status+' '+repetir.status+' linhas '+qtd);
      const id=json(par).problema?.id || json(par).id;
      const a=await post('defeitos/'+id+'/comentario',{texto:'conferir'});
      const b=await post('defeitos/'+id+'/peca-retirada',{peca:'base'});
      const c=await post('defeitos/pedido',{tipo:'recuperado',sem_doadores:true,defeito_id:id,sku:'A',quantidade:1});
      const antes=marcaEscritas();
      const ficha=await s.pedir(e.rota+'/api/defeitos/ficha/'+id,{cookie:dono});
      const recusas=rest.pedidos.slice(antes).filter(p=>p.metodo==='GET'&&p.status>=400);
      const erros=[a,b,c].filter(r=>/bigint|integer/i.test(json(r)?.erro)).length;
      ok([a,b,c].every(r=>r.status===(good?500:200))&&erros===(good?3:0)&&ficha.status===200&&recusas.length===(good?4:0),
        'A320 '+[a,b,c,ficha].map(r=>r.status)+' erros de inteiro '+erros+' recusas de leitura '+recusas.length);
      const est=await post('admin/sem-retorno/registrar',{pedido:'P-A321-'+e.nome,chave_caso:'CASO-A321-'+e.nome,produto:'A',qtd:1});
      const sem=/shipment_id/.test(json(est)?.erro)&&/null/i.test(json(est)?.erro);
      ok(est.status===(good?500:200)&&sem===good,'A321 '+est.status+' falta shipment_id '+sem);
    }
`;
const mod=new Module(f,module);mod.filename=f;mod.paths=Module._nodeModulePaths(path.dirname(f));
mod._compile(fonte.slice(0,ini)+trecho+fonte.slice(fim),f);
````

</details>

<details><summary>Devoluções · tests/retorno-qa.cjs · A322, A349–A354</summary>

#### `tests/retorno-qa.cjs`

````js
// Devoluções. Somente leitura e simulações em memória.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const ler=f=>fs.readFileSync(f,'utf8')
function bloco(f,inicio,fim){
 const s=ler(f),i=s.indexOf(inicio),j=s.indexOf(fim,i+1)
 assert.ok(i>=0&&j>i,f)
 return s.slice(i,j).trim()
}
const fabrica=bloco('lib/empresas.js','function empresasAtivasNoDevolucoes()', '/*')
const reg={EMPRESAS:{},CONTRATO_EMPRESAS:{empresas:{quarta:{ativa_em:{devolucoes:true}}}}}
const ativas=vm.runInNewContext(fabrica+';empresasAtivasNoDevolucoes',reg)
assert.equal(ativas().length,0,'A322')
reg.EMPRESAS.quarta={prefixoRota:'/quarta'}
assert.equal(ativas()[0].chave,'quarta')
const cruz=bloco('server.js','function montarCruzamentoEspreita(cache)','// 09/10')
const mutante=cruz.replace('? c.em_transito : []','? [] : []')
const n=s=>vm.runInNewContext(s+';montarCruzamentoEspreita({em_transito:[{nf:1}]}).porNF.size')
assert.deepEqual([n(cruz),n(mutante)],[1,0],'A349')
const nome='function classificarMotivoDevolucao('
const a=bloco('server.js',nome,'// v4.15'),b=bloco('amb-devolucoes/lib-AMB/admin-helpers-AMB.js',nome,'// b703')
assert.equal(a,b,'A350')
const executar=(texto,args)=>vm.runInNewContext(texto+'; JSON.stringify(classificarMotivoDevolucao(...args))',{args})
for(const args of [[null,null],[{},{}],[{tags:[],mediations:[{id:1}]},{status:'cancelled'}]])assert.equal(executar(a,args),executar(b,args))
const verifica='verifica.js'
const sintaxe=bloco(verifica,"console.log('1. sintaxe');","console.log('3. testes")
const compilados=[],vistos=[]
const ctx={path,RAIZ:process.cwd(),fs:{readdirSync:fs.readdirSync,existsSync:x=>!x.endsWith('index.html'),
 readFileSync:x=>{vistos.push(x);return '<script type="text/javascript">let = ;</script>'}},
 passo:(titulo,fn)=>fn(),execSync:cmd=>compilados.push(cmd)}
vm.runInNewContext(sintaxe,ctx)
assert.ok(compilados.length>0&&compilados.every(x=>!x.includes('public/admin/relatorios.js')))
assert.ok(vistos.length>0&&vistos.every(x=>!x.endsWith('index.html')),'A351')
const bateria=bloco(verifica,"console.log('3. testes", "console.log('4. boot")
const passos=[],mensagens=[]
const prova={RAIZ:process.cwd(),path,fs:{readdirSync:()=>['a.test.js','b.test.js','c.test.js']},
 console:{log:x=>mensagens.push(String(x))},falhou:false}
vm.runInNewContext(bateria,{...prova,execSync:(cmd,opts)=>{
 passos.push(cmd)
 assert.equal(opts.timeout,undefined)
 if(passos.length===1)throw Object.assign(Error('falha'),{stderr:'apenas erro',stdout:''})
}})
assert.equal(passos.length,3)
assert.equal(mensagens.some(x=>x.includes('apenas erro')),false,'A352 saída')
const conta={...prova,k:0}
assert.throws(()=>vm.runInNewContext('function execSync(cmd,opts){k++;if(k===2&&!opts.timeout)for(;;){}};'+bateria,conta,{timeout:100}),{code:'ERR_SCRIPT_EXECUTION_TIMEOUT'})
assert.equal(conta.k,2,'A352 terceiro teste não chamado')
assert.equal(ler('server.js').trimEnd().split('\n').length,9665,'A353')
assert.equal(ler('docs/ROTEIRO-LIQUIDACAO-2026-11.md').split('\n').filter(x=>x.startsWith('| H-10 |')).length,2,'A354')
console.log('A322, A349–A354. Comportamento reproduzido')
````

</details>

<details><summary>Devoluções · tests/retorno-fila.cjs · A327, A349</summary>

#### `tests/retorno-fila.cjs`

````js
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
function executar(f,nova){
 const alvo=path.resolve('test',f+'.test.js')
 const antigo=fs.readFileSync(alvo,'utf8'), alterado=nova(antigo)
 assert.notEqual(antigo,alterado,'Marcadores do teste não localizados')
 const js='const M=require("node:module"),p='+JSON.stringify(alvo)+',m=new M(p,module);m.filename=p;m.paths=M._nodeModulePaths(require("node:path").dirname(p));m._compile('+JSON.stringify(alterado)+',p)'
 return spawnSync(process.execPath,['-e',js],{encoding:'utf8',timeout:40000})
}
const prova=executar('cruzamento-espreita-fonte-unica',s=>s.replace("const SRV = fs.readFileSync(path.join(RAIZ, 'server.js'), 'utf8');","const SRV = fs.readFileSync(path.join(RAIZ, 'server.js'), 'utf8').replace('? c.em_transito : []','? [] : []');if(SRV===fs.readFileSync(path.join(RAIZ,'server.js'),'utf8'))throw Error('sem alteração');"))
assert.equal(prova.status,0,'A349 o teste passa mesmo retirando em_transito')
const res=executar('retiro-lista-completa',s=>s.replace('await r.construirIndice();','global.instancia=r; await r.construirIndice();')
 .replace('await new Promise((ok2) => setTimeout(ok2, 15));',"if(url.includes('/556/'))global.instancia.resumoEspreita(); await new Promise((ok2) => setTimeout(ok2, 15));")
 .replace("ok(conta('INVA') === antes.A","global.sinalF = antes.F===1 && conta('INVF')===2; ok(conta('INVA') === antes.A")
 .replace('process.exit(falhas ? 1 : 0);','process.exit(falhas===1 && global.sinalF ? 42 : 1);'))
assert.equal(res.status,42,'A327, F deve subir de uma para duas consultas e somente uma asserção deve falhar')
console.log('A327 e A349 reproduzidas')
````

</details>
