# Auditoria geral do Codex — dez/2026

**Mover 41029787 · Expedição 1bccab1c · Shopee 50b4fd21 · Devoluções e60ff1b0**

Revisão de 14/12/2026, com referência nas quatro branches `main` às 16h04 UTC e novas confirmações às 16h22 e 16h34 UTC.

<a name="dono"></a>
## A. Decisão para o dono

**Manter o picking por ondas. Colocar uma conferência humana antes de despachar um pacote retirado, emitir uma nota de exceção, lançar novamente estoque ou confirmar uma compra automática.** Os testes mostraram situações em que o operador faz a ação certa e uma resposta atrasada, um segundo aparelho ou uma recuperação após reinício altera o resultado.

O primeiro objetivo para a equipe de três pessoas é que o segundo funcionário consiga continuar de onde o primeiro parou e o terceiro consiga confirmar o que foi entregue e o que voltou. Essas dez situações merecem atenção primeiro. Os exemplos são de laboratório. Nenhum valor abaixo representa perda apurada nas lojas.

| Ordem | O que pode acontecer | Medida imediata até a correção | Fichas |
|---|---|---|---|
| 1 | Um pacote retirado volta ao despacho. Um pacote com problema pode perder o bloqueio ao reabrir a tela. | Usar um único responsável para fechar a coleta e conferir o palete com a relação final dos retidos. | [A195](#a195) [A198](#a198) [A204](#a204) |
| 2 | A Zebra imprime a etiqueta de A enquanto a tela mostra B. A confirmação também pode fechar o pedido seguinte. | Concluir uma impressão por vez e ler o identificador do papel contra o da caixa antes de colar. | [A014](#a014) [A015](#a015) |
| 3 | Uma nota de devolução sem chegada comprovada ou um recibo perdido podem criar saldo bom indevido. | Separar fisicamente “aguarda triagem”, “boa”, “defeito” e “retido”. Conferir a operação anterior antes de repetir. | [A001](#a001) [A002](#a002) [A005](#a005) |
| 4 | Uma única caixa mista vira duas recebidas. Reenvios simultâneos geraram quatro cartões para o mesmo par. | Identificar o volume e conferir o grupo e o saldo antes de repetir a triagem ou liberar as notas. | [A301](#a301) [A304](#a304) |
| 5 | Os dois cartões podem usar a mesma NF e mandar lançar estoque duas vezes. Uma recuperação de duas peças pode movimentar cinco. | Conferir item, condição, depósito, quantidade e documento com outra pessoa no retorno de exceção. | [A286](#a286) [A297](#a297) |
| 6 | A reconstrução de duas ordens de um carrinho pode criar duas vendas completas no Bling. | Conferir o pacote inteiro no ERP antes de repetir a importação. | [A044](#a044) [A045](#a045) |
| 7 | O robô pode transmitir o rascunho de teste que a tela bloqueou ou encaminhar XML de nota cancelada. | Evitar rascunhos de teste em conta real. Revisar o estado fiscal imediatamente antes de autorizar a exceção. | [A060](#a060) [A072](#a072) |
| 8 | A Shopee pode aparecer como atendida após 503. O recibo de um ZIP antigo pode baixar uma nota nova. | Verificar a confirmação da plataforma e comparar o conteúdo exato do lote que foi importado. | [A252](#a252) [A237](#a237) |
| 9 | O Plano de Compra pode usar estoque e identificador de outro SKU ou repetir o pedido depois de reiniciar. | Conferir o código do fornecedor, quantidade, custo e último pedido registrado antes da confirmação. | [A117](#a117) [A118](#a118) [A127](#a127) |
| 10 | Alterar o período muda o lucro ao voltar. O frete pode entrar duas vezes e a coleta de devoluções pode ler a resposta errada. | Antes de decidir preço ou reposição, comparar uma amostra por loja com repasse, NF, frete e devoluções. | [A092](#a092) [A095](#a095) [A101](#a101) |

**Quando ampliar o piloto.** Após três fechamentos acompanhados, com dois aparelhos e os três operadores alternando as funções. Exigir zero duplicidade, zero peça com defeito elegível para venda e zero despacho de retido. O saldo por empresa e SKU precisa fechar entre chegada, trânsito, guarda, expedição e baixas justificadas.

**Como navegar.** [Versões e testes](#metodo) · [Estado R01–R31](#revisao-r) · [Achados por área](#achados) · [Controles defensivos](#defesa) · [Novo Norte](#novo-norte) · [O que preservar](#preservar)

<a name="metodo"></a>
## Escopo, confiança e limites

As versões examinadas foram lidas em cópias isoladas. A branch local de trabalho do Mover estava em novembro. A revisão usa os quatro commits remotos abaixo, mantidos fixos durante os ensaios. Só o parecer entra no PR.

| Sigla | Repositório de dimarquesmachado-sys | SHA completo | Mudança incorporada na ponta |
|---|---|---|---|
| M | Mover-Pedidos-Aguardando-x-Atendido | `41029787cabe39bc18730077a0b1aa0fc04a02ee` | #1312, com #1313 e #1314 já na base |
| E | GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling | `1bccab1caefc4a57c83ea15e9f05c9c464028fe8` | #42, revalidação da coleta |
| S | ambtotal-shopee-nf-sync-x-bling | `50b4fd217a936233ab1281e60b7b023671a9ad81` | #36, localização do pedido no Bling |
| D | GOOD-Devolucoes-x-Marketplaces-x-NFsBLING | `e60ff1b0676c29813d254cf1dab5dda4c26bbd79` | #671, triagem dividida |

O foco foram os fluxos de negócio e as consequências para os três operadores, as três empresas e uma quarta empresa de teste. Considerei os arquivos de orientação existentes, os mapas de módulos e os cabeçalhos. As referências principais são `CLAUDE.md`, `docs/NORTE-2026-11.md`, `docs/NORTE-2026-12.md`, `docs/NORTE-WMS.md`, `docs/MODULOS.md` e `docs/embarque-empresa-nova.md` do Mover, `AGENTS.md` da Expedição, `README.md` e a documentação de Full da Shopee, `CLAUDE.md` e `docs/ROTEIRO-LIQUIDACAO-2026-11.md` de Devoluções. Uma decisão documentada é mantida quando o risco se resolve com uma validação adicional ou informação melhor.

### Extensão efetivamente verificada

| Serviço | Arquivos de código, páginas, estilo e SQL | Linhas de arquivo | JavaScript analisado por árvore sintática | Funções e expressões de função localizadas |
|---|---:|---:|---:|---:|
| Mover | 1.082 | 238.747 | 1.047 | 28.227 |
| Expedição | 30 | 10.228 | 27 | 2.657 |
| Shopee | 26 | 6.447 | 26 | 575 |
| Devoluções | 487 | 108.004 | 471 | 8.681 |
| Total | 1.625 | 363.426 | 1.571 | 40.140 |

Inventário recursivo de JS, CJS, MJS, HTML, SQL, TS e CSS das cópias limpas, incluindo testes e bibliotecas distribuídas, excluindo metadados Git e `.github`. Contei as linhas lidas, inclusive a última sem quebra final. Analisei as árvores JavaScript com Acorn, incluindo funções anônimas e callbacks. Comparei corpos idênticos com 15 linhas ou mais entre arquivos de aplicação e fiz uma segunda comparação normalizando comentários e espaços entre testes e implementação. Conferi manualmente os candidatos registrados como achado. A varredura automática abrangeu esse inventário. A leitura semântica e a execução foram dirigidas aos fluxos indicados. Não posso atestar a leitura manual integral de cada uma das 363.426 linhas, nem afirmar ausência de defeitos nos demais caminhos.

Um nome de arquivo ausente dos testes não prova ausência de cobertura. Por exemplo, o navegador exercita scripts sem importá-los por nome. No Mover, as coincidências de funções com arquivos de referência em `scripts/fixtures` podem ser propositais para verificar paridade. No Devoluções, uma alteração controlada demonstrou um teste que passou mesmo perdendo uma NF em trânsito. A ficha [A349](#a349) apresenta a prova.

### Execuções de referência

Trabalhei com Node 22.24.0 para as baterias de Mover, Expedição e Devoluções e 26.15.0 para Shopee, em cópias descartáveis. Alguns testes focados também usaram Node 24.19.0. Usei telas em memória, Chromium com Playwright, servidores locais, arquivos temporários, respostas controladas e falhas simuladas. Serviços comerciais e dados de produção ficaram fora da execução. Uma requisição ao ERP fictício comprova a decisão de enviar. O efeito contábil em uma conta real exige conciliação separada.

| Serviço | Verificação e resultado |
|---|---|
| Mover | `node scripts/verifica.js` com dois testes paralelos, padrão do projeto, **497 de 497 passaram** na bateria. Sintaxe de 1.047 JS, três painéis, espelhos e contrato também passaram. Primeira execução com quatro em paralelo, 496 passaram e um falhou. A paridade usou o contrato da cópia congelada de Devoluções servido localmente, verificado também byte a byte. Na repetição, o primeiro servidor local ainda ocupava a porta e serviu o mesmo conteúdo. |
| Mover · lint | Configuração `.github/eslint-orfaos.mjs`, ESLint 9.39.5 e complementos do fluxo oficial. Zero erros e um aviso em [A345](#a345). A prova de símbolos ausentes nas 16 telas passou. |
| Expedição | `node test/roda-testes.js` com Chromium do ambiente. **7 de 9 passaram**. A falha de prazo se repetiu em execução isolada. O cenário do navegador passou ao ser isolado. Ver [A346](#a346) e [A347](#a347). |
| Shopee | `node scripts/verifica.js` com as dependências do arquivo de versões e lint preparado fora da cópia. Sintaxe e verificação de variáveis em 26 JS, inicialização e **13 de 13 testes passaram**. |
| Devoluções | `node verifica.js` terminou com falha em 1.308 segundos. **335 de 336 passaram**. Sintaxe de 94 arquivos, três HTMLs, inicialização e higiene passaram. O caso `retiro-lista-completa` passou isolado e voltou a falhar com uma leitura concorrente controlada, ver [A327](#a327). A etapa de escopo do próprio verificador não conseguiu buscar a base isolada. O SHA remoto foi conferido à parte. |
| Devoluções · banco | PostgreSQL 16.2 descartável e PostgREST 14.5 com assinatura de conteúdo conferida pelo hash do projeto. Duas instâncias locais e esquema versionado. Testes de escrita, repetição de triagem, relatórios e separação entre empresas. O banco implantado pode ter migrações diferentes. |

Não há comando de build declarado nos quatro `package.json`. Os verificadores são próprios de cada repositório. Não houve deploy, teste de carga em conta real, impressão na Zebra física, movimentação real de mercadorias, contato com adquirente ou emissão fiscal. A seção C delimita a parte de segurança.

**Critérios das fichas.** A divisão em fichas identifica cenários verificáveis. Uma mesma causa pode exigir aceitar dois comportamentos diferentes. Contar fichas não estima frequência, prejuízo ou número de incidentes.

- **P0** requer evidência de perda atual. Nenhum caso recebeu P0 com as provas disponíveis. Uma duplicação local exige ação, mas não demonstra um prejuízo corrente nas lojas.
- **P1** indica erro operacional provável quando o fluxo descrito é usado, com consequência relevante para produto, documento, dinheiro, compromisso de envio ou continuidade. As condições de ativação e falha são parte da ficha.
- **P2** indica risco condicionado, dívida ou divergência que admite conferência. **P3** indica melhoria preventiva.
- **Reproduzido** identifica o efeito específico observado no ensaio descrito. Alguns ensaios cobrem uma função ou uma parte do fluxo. O restante do campo “Teste” pode indicar o controle a repetir no futuro.
- **Prova em código** indica o encadeamento lido no código fixado. A receita de teste é proposta. **Suspeita** precisa de confirmação adicional. A ordem de atendimento pode ser revista com os volumes e a frequência reais.

<a name="revisao-r"></a>
## Revisão da fila R01–R31

O critério é o que aconteceria com o operador ao reproduzir cada caso da seção R de `docs/NORTE-2026-12.md`. **Cinco feitos, sete parciais e dezenove não feitos.** “Parcial” indica proteção válida para parte da situação, ainda insuficiente para fechar o critério. “Não feito” classifica o resultado residual descrito na linha, mesmo quando uma entrega anterior resolveu outro aspecto do módulo. A referência a um PR incorporado não significa que a mudança está ativa em produção.

| Item | Situação | Evidência e limite do aceite | Fichas |
|---|---|---|---|
| R01 | **Parcial** | O #1310 recupera o recibo ao recarregar a nota para o mesmo operador. O segundo aparelho que abriu antes da gravação pode repetir a guarda. | [A002](#a002) |
| R02 | **Não feito** | A NF habilita o destino sem a prova de chegada e qualidade. O #671 ainda não envia uma autorização física de guarda. | [A001](#a001) [A308](#a308) |
| R03 | **Parcial** | O #1313 barra o identificador antigo na conclusão do caso simples. Ainda há colocação em outro pedido e bipes ou impressão antes de validar a revisão da CAR. | [A010](#a010) [A011](#a011) |
| R04 | **Feito** | O #1304 protegeu a gravação após erro de leitura. Em EIO, resposta 503 e arquivo anterior preservado. Conferido em `lib/checkout/base-funcoes.js:90–137`, `lib/checkout/rotas-conferido.js:149–155` e `scripts/teste-conferidos-ilegivel.js`. | No texto |
| R05 | **Parcial** | O #1311 cobre a retomada habitual e a leitura indisponível na abertura. Persistem duplicações se a própria releitura falhar no clique. | [A005](#a005) |
| R06 | **Não feito** | Juntar fechadas de seis com uma de doze ainda remove a pendência de medir. | [A006](#a006) |
| R07 | **Parcial** | O #42 impede o fechamento antigo simples com retirada conhecida. Há caminho com novo bipe aberto, pacote marcado como coletado e reconciliação posterior. Os dois testes oficiais vermelhos estão identificados à parte. | [A195](#a195) [A346](#a346) [A347](#a347) |
| R08 | **Não feito** | O caminho do cancelado ainda difere do reaberto ao invalidar o lote. | [A198](#a198) |
| R09 | **Não feito** | A restauração do aparelho que perdeu a lista de pacotes não identifica todo o cancelamento. | [A199](#a199) |
| R10 | **Não feito** | O volume com problema herda o fechamento. Ao restaurar também pode perder a própria indicação de problema. | [A200](#a200) [A204](#a204) |
| R11 | **Não feito** | A entrega anterior ainda decide o estado do novo ciclo. | [A201](#a201) [A202](#a202) |
| R12 | **Não feito** | A remoção legada conserva o conflito de dois bipes no mesmo minuto. | [A203](#a203) |
| R13 | **Parcial** | O #1308 corrigiu o cancelamento com retenção do caso original. Um retorno em trânsito sem retenção pode ficar sem atualização quando a reclamação já fechou. | [A109](#a109) |
| R14 | **Não feito** | A falta do anúncio ainda permite atribuir outra variação ao único produto. | [A110](#a110) |
| R15 | **Não feito** | A quantidade desconhecida, o primeiro SKU em “maiores” e o recarregamento do período conservam problemas distintos. | [A111](#a111) [A112](#a112) [A113](#a113) |
| R16 | **Feito** | O #1314 passou a considerar a primeira linha excluída e os dias completos vazios. Ver `lib/checkout/historico.js:436–454` e `scripts/teste-previsao-janela.js:115–122`. O Plano de Compra usa outra conta. | [A119](#a119) |
| R17 | **Feito** | O #1314 diferencia base anterior igual a zero, com sinal próprio e tratamento explícito no cálculo. A tela mostra “sem base”. Ver `lib/checkout/historico.js:461–466,493–495` e `lib/checkout/painel-previsao-vendas.js:310,349`. | No texto |
| R18 | **Feito** | O #1303 permite buscar além do topo. A consulta inicial ainda limita o enriquecimento de dados. Conferir `lib/checkout/painel/dashboard.html:4253–4268,4282–4313,4408–4410`, com busca do 41º SKU. | No texto |
| R19 | **Não feito** | O filtro do servidor é paulista desde o #670. A tabela, exportação e janela sugerida ainda falham. Com relógio UTC em 01/01/2027 às 02h30, o filtro propôs 01/12 a 31/12, 31 datas, e a linha mostrou 01/01. Exigir 02/12 a 31/12 e exibição de 31/12 às 23h30. | [A316](#a316) |
| R20 | **Feito** | Aceite estrito do #1305 para a falha declarada da outra empresa. O caso diferente de empresa omitida, ligado ao R27, segue aberto. Ver `scripts/teste-galpao-relatorio-parado.js:353–404`. | [A033](#a033) |
| R21 | **Não feito** | A cobertura ainda herda o corte da vizinha. | [A025](#a025) |
| R22 | **Não feito** | Dois saldos de sete dias exatos ainda não recebem a mesma classificação. | [A026](#a026) |
| R23 | **Não feito** | O relógio da tela e as atualizações independentes misturam instantes. | [A027](#a027) [A028](#a028) |
| R24 | **Não feito** | A data filtrada e o subtotal de defeitos têm escopos diferentes da seleção. | [A029](#a029) |
| R25 | **Não feito** | O CSV ainda arredonda volumes pequenos para zero. | [A030](#a030) |
| R26 | **Não feito** | Uma onda pode valer duas listas na contagem conjunta. | [A031](#a031) |
| R27 | **Não feito** | Faltam os resultados e a qualidade de leitura por empresa, inclusive para ausência sem erro explícito. | [A032](#a032) [A033](#a033) |
| R28 | **Não feito** | O corte sem data ainda pode virar leitura completa. | [A034](#a034) |
| R29 | **Não feito** | O leitor ainda descarta o registro antes de contar a rejeição. | [A035](#a035) |
| R30 | **Parcial** | O #671 divide as condições e insere o par junto. Persistem limitações por volume, por linha, em reenvio concorrente, NF, relatórios e registro de guarda. Abertura detalhada abaixo. | [A297](#a297) [A301](#a301) [A302](#a302) [A303](#a303) [A304](#a304) [A308](#a308) [A312](#a312) |
| R31 | **Parcial** | A ordem do Mover foi atualizada. A duplicidade H-10 e a indicação de fase no roteiro do Devoluções ficaram para trás. | [A354](#a354) |

### Decisão específica sobre 06, 07 e R30

**Aprovo manter a divisão em dois cartões. O evento que autoriza guardar uma peça ainda falta.** O #671 resolveu uma parte importante. O estado da bipagem carrega a busca de origem e a tela só usa os itens associados à busca atual (`public/js/triagem.js:39–47,253–266`). Na GOOD, `server.js:4063–4072` envia as duas linhas juntas. A fábrica faz o mesmo em `amb-devolucoes/lib-AMB/supabase-AMB.js:253–264`. Há tratamento de grupo no relatório, em `lib/rotas-relatorios.js:239–243`. Isso reduz a chance de um cartão ficar sem o outro numa inserção comum.

A prova que falta é física. Para um único volume contendo A × 2 e B × 1, com uma A boa e as outras duas peças defeituosas, o galpão deve receber um volume, três peças, uma tarefa vendável e duas linhas de defeito. O financeiro pode ter dois documentos. A tela pode apresentar dois cartões. O relatório de volumes deve mostrar um. Hoje a etiqueta pode virar A × 2 defeituosas, o par pode completar duas caixas e o segundo envio simultâneo pode gravar mais um par. Ver [A301](#a301), [A302](#a302), [A303](#a303), [A304](#a304). A NF de venda pode ser a mesma referência de origem. As NFs de devolução e os lançamentos de estoque precisam conservar os destinos, como mostra [A297](#a297).

1. **Receber.** Gerar a identificação do volume na chegada, preservar empresa, venda, rastreio e a quantidade realmente recebida de cada linha. A busca pode ser reutilizada. Se o operador pular o bipe, registrar o que ele confirmou explicitamente. Estorno sem retorno físico não gera tarefa.
2. **Triar.** Manter o modal de Problema sem seleção automática, as seis fotos e o local de guarda quando exigidos. Exigir equilíbrio por linha entre boas, defeito, aguardando avaliação e divergentes. Deixar faltas da venda separadas das peças recebidas. Se houver só uma condição, manter o caminho de um cartão. Aguardar a resposta sobre a disponibilidade do recurso antes da escolha. Ver [A305](#a305), [A306](#a306), [A307](#a307).
3. **Gravar.** Uma operação estável por empresa e volume, cada parte identificada e prova do conjunto completo na mesma transação da composição e do registro de saída para o Mover. Uma repetição idêntica recupera os mesmos cartões. Conflito de quantidade leva à conferência. Uma retriagem intencional tem nova revisão vinculada. Não usar somente número do pedido como identificador. O mesmo pedido pode voltar em pacotes diferentes.
4. **Transportar e guardar.** Um recipiente rotulado por condição, por exemplo RET-01 e RET-02. A tarefa especifica empresa, volume, revisão, SKU, quantidade, condição e destino permitido. O operador bipa recipiente, posição e produto. Uma guarda de duas entre cinco unidades deixa três em trânsito. Retirada do trânsito, entrada na posição e recibo são uma operação. Reabrir em outro aparelho mostra o mesmo saldo e a origem pode recuperar o recibo. Ver [A308](#a308), [A001](#a001), [A002](#a002).
5. **Conciliar.** Testar NF antes e depois da triagem, indisponibilidade temporária do Mover, perda da resposta após gravar e reinício com o segundo aparelho aberto. Por empresa, linha e condição, recebido físico deve ser igual a pendente na origem mais em trânsito mais guardado mais demais saídas justificadas, sem contar um recibo duas vezes. Confrontar separadamente com os documentos do depósito. Diferença vira tarefa visível com responsável.

**Pacote pronto que o cliente cancelou.** Até a entrega comprovada, registrar “retido” com o identificador do pacote. Se não há certeza sobre a posse, classificar como “incerto” até conferir com o responsável pela coleta. Ao localizar o pacote no galpão, retirar o volume da relação válida de despacho, ler a etiqueta, conferir a composição real na abertura e encaminhar a um recipiente. Reaproveitar o recibo da guarda com origem “cancelamento interno”. Uma reversão já lançada pelo ERP não autoriza somar a mesma entrada de novo. Se o pacote saiu, aguardar a devolução física. A escolha final do momento de entrega ao motorista continua sendo uma decisão operacional do dono, conforme `docs/NORTE-2026-12.md:159–165`.

**Aceite do 09.** Em 6.1, a correspondência por item já existe. Faltam as situações sem chave de anúncio, sem quantidade e com dados desatualizados após a reclamação ([A109](#a109) a [A113](#a113)). Em 6.2, #670 já está na versão lida. A seleção do servidor e a apresentação do relatório têm estados diferentes ([A316](#a316)). Em 6.3, manter as N datas comerciais e o aviso do teto de 120 mil linhas. Uma data incompleta não pode compor o divisor como se fosse inteira. Preservar a busca além dos primeiros 40 e 400 SKUs. O cálculo do Plano de Compra exige sua própria correção ([A119](#a119)). Antes de compras, validar por loja a igualdade entre totais, linhas filtradas e uma amostra de documentos em ambiente apropriado.

<a name="achados"></a>
## B. Achados por serviço e categoria

**354 fichas**. Há 239 com efeito reproduzido em ambiente local, 114 demonstradas pelo caminho no código e 1 suspeita de código sem uso. Nenhum P0 confirmado. Os caminhos são relativos à raiz do repositório indicado em cada subseção. Quando dois serviços participam, a ficha identifica a origem dos arquivos ou o serviço no próprio nome do caminho. A gravidade é a da condição testada. Há impactos diferentes de uma mesma causa, por exemplo o aviso de um pacote e o despacho no ERP.

| Área | Fichas | P1 | P2 | P3 | Total |
|---|---|---:|---:|---:|---:|
| [Mover · Galpão e checkout](#b-wms) | [A001](#a001)–[A024](#a024) | 17 | 7 | 0 | 24 |
| [Mover · Relatórios do WMS](#b-rel) | [A025](#a025)–[A035](#a035) | 1 | 10 | 0 | 11 |
| [Mover · Transportadoras, Madeira e Amazon](#b-frete) | [A036](#a036)–[A043](#a043) | 5 | 3 | 0 | 8 |
| [Mover · Canário, F1, F2, F3 e Full](#b-fiscal) | [A044](#a044)–[A091](#a091) | 35 | 13 | 0 | 48 |
| [Mover · Margem, devoluções, previsão e compras](#b-margem) | [A092](#a092)–[A128](#a128) | 14 | 23 | 0 | 37 |
| [Mover · Ads e preço](#b-ads) | [A129](#a129)–[A147](#a147) | 0 | 18 | 1 | 19 |
| [Mover · Cota, agendas, interrupções e Magalu](#b-operacao) | [A148](#a148)–[A167](#a167) | 9 | 10 | 1 | 20 |
| [Mover · Operação auxiliar e catálogo](#b-periferia) | [A168](#a168)–[A194](#a194) | 17 | 10 | 0 | 27 |
| [Expedição · Coletas e sincronização](#b-expedicao) | [A195](#a195)–[A236](#a236) | 29 | 13 | 0 | 42 |
| [Shopee · NF, envio, valores e retiradas](#b-shopee) | [A237](#a237)–[A285](#a285) | 27 | 22 | 0 | 49 |
| [Devoluções · Triagem, estoque, NF, painel e Toolbox](#b-retorno) | [A286](#a286)–[A326](#a326) | 29 | 12 | 0 | 41 |
| [Devoluções · Retiradas e cota](#b-extra) | [A327](#a327) | 0 | 1 | 0 | 1 |
| [Quatro serviços · Nova empresa](#b-empresas) | [A328](#a328)–[A339](#a339) | 1 | 9 | 2 | 12 |
| [Qualidade, testes e documentação](#b-qa) | [A340](#a340)–[A354](#a354) | 0 | 12 | 3 | 15 |
| **Total** | | **184** | **163** | **7** | **354** |

<a name="b-wms"></a>
### Mover · Entrada, contagem e endereços do galpão

Mantive as decisões de separar por ondas, reservar caixas fixas por pedido e exigir confirmação de defeito por item. Testei os módulos reais em Node, com arquivos temporários e respostas simuladas. As reproduções descrevem o que o código fez nessas condições. Não medem a frequência em produção.

<a name="a001"></a>
#### A001 · P1 · Uma devolução entra no estoque bom antes de comprovar a chegada e a triagem (R02)

**Reproduzido** · Mover · `lib/galpao-entradas.js:94–98,181–185`, `lib/checkout/rotas-galpao-entradas.js:235–268,275–282`, `lib/galpao-estoque.js:575–587`.

Uma NF com CFOP de devolução basta para habilitar a guarda. A importação retém dados fiscais e descarta eventual condição física. A tela pergunta sobre defeito ao ler a área de defeito. Quem lê uma posição boa consegue guardar sem que o servidor confira o recebimento ou o resultado da triagem. A peça soma no saldo comum. O bloqueio entre posição e condição declarada funciona, mas depende de quem guarda.

**Teste** Importei uma nota sintética de três unidades com CFOP 1202 e uma marca de defeito de teste, sem nenhum evento de recebimento. Enviei uma unidade para posição boa sem declarar defeito. Obtive HTTP 200 e saldo 1. A marca simulada ilustra a perda de informação, sem presumir que o Bling ofereça esse campo.

**Correção e aceite** Ligar a linha da devolução a um recebimento identificado por empresa, documento, item e condição. Debitar somente a quantidade autorizada e registrar o movimento uma única vez. Sem vínculo, a peça aguarda triagem e a onda não a reserva. Preservar o fluxo de compras.

<a name="a002"></a>
#### A002 · P1 · O recibo da guarda não chega a outro aparelho que já tinha a nota aberta (R01)

**Reproduzido** · Mover · `lib/checkout/painel/guardar.html:299–327,418–437`, `lib/checkout/rotas-galpao-entradas.js:182–187,245–256,275–282`, `lib/galpao-entradas.js:225–239,290–295`.

O caso original melhorou. A consulta nova do mesmo operador recupera o envio sem recibo e repeti-lo devolve `repetido`. Porém, o segundo aparelho usa a última lista que já recebeu. Sem recibo local, gera outro envio. A rota aceita os dois enquanto o total cabe na nota. O mesmo ocorre na troca de operador, pois a consulta devolve somente os recibos da própria pessoa.

**Teste** Na rota real, registrei 1 de 3, simulei a perda da resposta e confirmei o recibo pendente. Repetir a identidade manteve 1. Mandar um segundo envio para a mesma unidade, como faria uma tela com lista anterior, retornou 200 e saldo 2. Para o teste de interface, abrir a mesma nota em dois celulares antes de A guardar e retomar em B sem atualizar.

**Correção e aceite** Na gravação, confrontar a revisão da linha vista com a revisão atual. Em caso de divergência, mostrar a quantidade e posição já registradas e permitir escolher entre retomar e guardar outra peça. A mesma unidade conta uma vez. Duas operações físicas confirmadas continuam somando duas.

<a name="a003"></a>
#### A003 · P1 · O detalhe incompleto de uma nota vira uma leitura definitiva

**Reproduzido** · Mover · `lib/galpao-entradas.js:157–160,173–185,287–300`.

Uma resposta com ID e tipo corretos, sem o campo de itens, vira `itens: []` e incrementa o contador de notas lidas. Nas rodadas seguintes, qualquer array dispensa novo detalhe. A nota permanece sem os produtos e fora da lista de falhas, mesmo que a consulta seguinte já pudesse recuperá-los.

**Teste** Devolvi três notas, uma sem itens no detalhe. A primeira rodada exibiu três lidas e zero falhas. Na segunda, disponibilizei o detalhe corrigido e registrei as chamadas. Nenhum detalhe foi consultado de novo. A nota continuou com zero linhas.

**Correção e aceite** Tratar detalhe sem coleção válida de produtos como incompleto e sinalizá-lo na lista. Reconsultar apenas os detalhes pendentes dentro do orçamento da rotina. A segunda rodada deve recuperar o produto e preservar os recibos já conciliados.

<a name="a004"></a>
#### A004 · P2 · A nota recebe “Tudo guardado” com produto sem identificação

**Reproduzido** · Mover · `lib/galpao-entradas.js:208–209,292–295`, `lib/checkout/painel/guardar.html:192–199,212–219,247–248`.

A conclusão usa somente as linhas com código e quantidade positiva. Uma linha sem SKU ainda pode aparecer no detalhe, mas a nota inteira sai de “A guardar” e ganha o selo verde.

**Teste** Importei uma linha de 1 unidade com código e outra de 2 sem código. Após guardar a primeira, a lista devolveu `completa: true`. Repetir com quantidade ausente em uma das linhas.

**Correção e aceite** Separar “guardadas” de “sem identificação” e “quantidade desconhecida”. A nota continua pendente enquanto existir linha sem destino ou justificativa explícita. Para nota só com itens identificados, manter a conclusão automática.

<a name="a005"></a>
#### A005 · P1 · Uma falha de leitura no clique ainda permite cadastrar a mesma master duas vezes (R05)

**Reproduzido** · Mover · `lib/checkout/painel/cadastro-pendente-galpao.js:49–54,62–65,74–90`, `lib/checkout/painel/localizacao.html:1534–1545`, `lib/checkout/rotas-galpao-local.js:965–985,1002–1008`.

O novo controle encontra a tentativa da outra aba quando a leitura no clique funciona. Se a leitura falhar apenas em `outro()`, a aba sem memória anterior recebe lista vazia. A leitura seguinte, em `antes()`, já encontra o registro, mas o filtro o retira por ter o mesmo produto e empresa. Só a existência do novo pedido é conferida depois de gravar.

**Teste** Executei o módulo em dois contextos de navegador simulados com armazenamento comum. Abri A e B, gravei o pedido de A e deixei a resposta pendente. B detectou A no controle. Com exceção em uma única leitura de B no clique, `outro` devolveu nulo, `antes` devolveu verdadeiro e o pedido de A sumiu. Na rota real, dois identificadores diferentes para caixas de 12 geraram duas CXM e saldo 24. O teste de estoque foi separado do teste de navegador.

**Correção e aceite** Diferenciar erro de leitura de ausência de recibo. Conferir conflito dentro da mesma operação que registra o envio, com exclusão entre abas. Se a leitura falhar ou houver conflito, suspender e reconciliar. Resultado esperado de 12 para uma caixa física e 24 para duas deliberadas. Manter os testes de abertura de `scripts/teste-galpao-cxm-retomada.js:209–220`.

<a name="a006"></a>
#### A006 · P2 · Juntar masters de capacidades diferentes remove a tarefa de medir (R06)

**Reproduzido** · Mover · `lib/galpao-estoque.js:644–647,658–680,860–882,1148–1164`.

A comparação das medidas só impede a união quando ambas existem e divergem. Com capacidades diferentes, a combinação deixa de ser master e o destino passa a representar peças soltas, perdendo a tarefa de medir a caixa incompleta.

**Teste** Defini uma posição com 6 peças por caixa sem medida e outra com 12 por caixa medida. Antes havia uma tarefa. Após `juntar`, o saldo foi 18, `master` ficou falso e `caixasSemMedida()` devolveu lista vazia.

**Correção e aceite** Pedir identificação individual antes de misturar capacidades ou preservar a composição por caixa. Testar as duas direções da transferência e o fechamento por chapa. A tarefa só desaparece após medir ou registrar abertura real.

<a name="a007"></a>
#### A007 · P2 · Cadastro e contagem confirmam gravações que desaparecem na releitura

**Reproduzido** · Mover · `lib/galpao-enderecos.js:106–120,163–179`, `lib/galpao-estoque.js:249–270,382–390`.

O teste de tipo aceita um array onde o arquivo exige um mapa por endereço. A atribuição por código alfanumérico funciona em memória, mas o JSON do array omite essas propriedades. O cadastro de endereços também trata certos objetos sem a coleção esperada como cadastro novo. A troca atômica do arquivo preserva a gravação do conteúdo errado.

**Teste** Iniciei dois arquivos sintéticos com `{"enderecos":[]}` e `{"itens":[],"mov":[]}`. O primeiro confirmou um novo endereço e depois devolveu endereço nulo. O segundo confirmou contagem de quatro e depois informou total zero. Não há evidência de arquivos nesse formato em produção.

**Correção e aceite** Validar os mapas antes de alterar o arquivo e recusar conteúdo incompatível. Reservar inicialização vazia para arquivo realmente novo. Repetir com array, nulo e coleção ausente. Qualquer falha preserva os bytes anteriores e não produz recibo de sucesso.

### Mover · Aprovação de estoque e integração com o Bling

<a name="a008"></a>
#### A008 · P1 · A busca por EAN pode direcionar a baixa a outro produto

**Reproduzido** · Mover · `lib/checkout/estoque-entrada.js:60–83,154–170,261–280`, `lib/checkout/rotas-galpao-aprovar.js:180–186,288–306,319–326`.

Sem achar um SKU numérico de 12 a 14 dígitos, a busca aceita o primeiro resultado com código da consulta por EAN. A segunda consulta confirma que esse outro código existe. Não verifica o EAN solicitado, a unicidade ou se o ID é o mesmo usado para calcular a diferença. Uma resposta com filtro ignorado, ambígua ou uma busca de SKU cortada em 500 candidatos pode direcionar o lançamento a outro produto.

**Teste** Simulei a busca por SKU sem resultado e a busca por EAN devolvendo um produto Y com outro GTIN. Confirmei o cadastro simples de Y. A função real de saída enviou ao simulador uma baixa de três unidades no ID de Y e retornou sucesso. Repetir com dois resultados e com mudança de ID entre leitura do saldo e aprovação.

**Correção e aceite** Distinguir SKU obrigatório de leitura por EAN. Na segunda, exigir um único produto com GTIN correspondente. Conferir o mesmo ID do cálculo na gravação e parar com indicação de busca incompleta no limite de páginas. Nenhum lançamento nas divergências.

<a name="a009"></a>
#### A009 · P1 · Um pedido atendido ilegível desaparece da proteção da aprovação

**Reproduzido** · Mover · `lib/checkout/rotas-galpao-local.js:164–179,283–307`, `lib/checkout/rotas-galpao-aprovar.js:92–93,224–232,278–282`.

O leitor exclui o pedido cujo arquivo de itens não pôde ser lido. A indicação de fila parcial considera apenas a leitura dos aguardando. Na aprovação com base atual, o cadastro pode aparecer livre do aviso de venda em aberto mesmo quando faltam os itens de um pedido atendido. Isso permite interpretar a diferença de uma venda como ajuste de inventário.

**Teste** Forneci um manifesto com um pedido etiquetado, detalhe indisponível e aguardando completo e vazio. A função `filaDe` retornou atendido, aguardando e pedidos iguais a zero, sem sinal de incompletude. O efeito na aprovação foi conferido no código.

**Correção e aceite** Propagar a falha de manifesto ou de detalhe até a referência e a aprovação. Exigir recuperação dos dados ou a conferência explícita já prevista para fila incompleta. Em teste, recuperar o detalhe com uma unidade do SKU e verificar que a venda volta a contar.

### Mover · Carrinho, separação e conclusão do pedido

<a name="a010"></a>
#### A010 · P1 · Uma peça colocada na caixa do pedido A libera o pedido B (R03)

**Reproduzido** · Mover · `lib/galpao-separacao.js:1792–1825,1844–1852`, `lib/checkout/rotas-galpao-separacao.js:681–695`, `lib/checkout/rotas-conferido.js:105–113`.

Com carrinho, a verificação de separação soma peças retiradas do grupo e desconta as de pedidos já finalizados. A peça já alocada a outro pedido aberto continua disponível nessa conta. A conferência de CAR do pedido B, ainda sem peça colocada, exige zero caixas. As duas verificações liberam B ao mesmo tempo.

**Teste** Criei dois pedidos de uma unidade do mesmo SKU e uma lista com duas caixas. Retirei uma unidade e coloquei na CAR-1-01 de A. Sem bipar caixa, a trava real recusou A com 409 e liberou B. Como controle, a CAR correta liberou A. Antes da colocação, ambos passavam sem CAR. O teste verificou a decisão do servidor, sem movimentar um pedido externo.

**Correção e aceite** Nas linhas com carrinho, reservar a peça colocada para o pedido correspondente e tratar peças ainda na mão como pendentes. Exigir cobertura por pedido antes da impressão e conclusão. A pode concluir após seu bipe, B deve aguardar sua peça. Manter o agrupamento das listas sem carrinho e a opção explícita de item fora da caixa.

<a name="a011"></a>
#### A011 · P1 · A troca de caixa ainda permite contar e imprimir antes da reconferência (R03)

**Prova em código** · Mover · `lib/checkout/painel/painel-carrinho-caixa.js:24–40,84–111`, `lib/checkout/painel/painel-galpao.html:1951–1962,2019–2057,2184–2189`, `lib/checkout/rotas-galpao-separacao.js:681–694`.

O PR #1313 verifica no servidor se os códigos necessários estão entre os enviados. Um código antigo isolado é recusado na conclusão. Na tela, porém, a confirmação da caixa conhecida sai antes de a consulta em segundo plano confirmar a alocação. Se a tela abriu sem peças postas, o produto passa direto. A validação anterior à impressão consulta a separação, sem enviar a versão da caixa. A recusa posterior limpa as caixas conferidas, mantendo a quantidade de produtos já contada.

**Teste** Abrir o pedido antes da primeira colocação. Colocar a peça por outro aparelho, bipar o produto na tela antiga e tentar imprimir. Testar ainda a mudança 01 → 03 → 01 e a perda da consulta. A lista de códigos não diferencia duas ocupações da 01. O teste atual aceita inclusive código antigo junto do atual em `scripts/teste-galpao-carrinho-checkout.js:82–88`.

**Correção e aceite** Vincular o bipe à revisão da alocação, validá-la antes de aceitar peças e imprimir e repeti-la na conclusão. Se mudar ou faltar prova, pedir reconferência das peças afetadas. Preservar o fluxo de pedido comprovadamente sem caixa.

<a name="a012"></a>
#### A012 · P2 · Uma dispensa antiga segue valendo se o conteúdo do pedido mudar

**Prova em código** · Mover · `lib/checkout/rotas-galpao-separacao.js:399–410,657–666,691–695`, `lib/checkout/rotas-comuns.js:2098–2115`.

A autorização excepcional do responsável fica gravada pelo ID do pedido. Na consulta seguinte ela é aceita antes de comparar os produtos. Reabrir a venda remove o conferido e a reserva, mas preserva a autorização. O mesmo pedido com uma peça adicional continua dispensado, ainda que o motivo anterior se refira apenas à composição antiga.

**Teste** Liberar um pedido com X, finalizar, reabrir e atualizar o cache para X + Y. Consultar a separação sem retirar Y. A resposta ainda traz a liberação antiga e permite terminar se não houver caixa pendente.

**Correção e aceite** Preservar o motivo no histórico e associar a validade da dispensa ao ciclo e à composição autorizados. Após mudança relevante, pedir nova análise. Uma simples reimpressão do ciclo original continua disponível.

<a name="a013"></a>
#### A013 · P2 · Falha ao gravar uma liberação pode interromper a separação de toda a empresa

**Prova em código** · Mover · `lib/checkout/rotas-galpao-separacao.js:384–393,402–404,662–666`.

A configuração com a data inicial da trava e todas as liberações é reescrita diretamente. Se o disco encher após abrir o arquivo para escrita, o conteúdo anterior pode ficar truncado. A consulta seguinte recusa o arquivo ilegível e impede a conclusão de outros pedidos. A recusa é correta diante da incerteza.

**Teste** Em diretório temporário, forçar erro após escrever os primeiros bytes da nova liberação. Reiniciar a peça e consultar outro pedido. Conferir se a data e as liberações anteriores continuam legíveis.

**Correção e aceite** Usar a escrita atômica do projeto nas duas gravações. Em erro, a liberação nova falha e o arquivo anterior continua idêntico e utilizável.

### Mover · Checkout offline, impressão e concorrência

<a name="a014"></a>
#### A014 · P1 · A tela mostra o pedido B e a Zebra recebe a etiqueta de A

**Reproduzido** · Mover · `lib/checkout/painel/painel-galpao.html:1756–1785,768–784,1965`.

Ao selecionar um pedido, a tela grava o pedido atual, aguarda a etiqueta e depois grava a etiqueta em outra variável global. Quando duas seleções se sobrepõem, a resposta mais lenta mistura os dois pedidos e ainda reinicia a renovação de reserva para o pedido anterior.

**Teste** Executei as funções reais do HTML em Node com respostas controladas e impressora simulada. Selecionei A, deixei sua etiqueta pendente, selecionei B e entreguei primeiro a etiqueta de B. Após chegar A, o pedido aberto era B. Imprimir B sem NF enviou o ZPL de A. A última renovação agendada também era de A.

**Correção e aceite** Atribuir uma sequência a cada seleção, conferir a sequência depois de cada espera e publicar pedido e etiqueta juntos. Desabilitar a impressão durante a troca. Inverter a ordem das respostas e testar erro de uma delas. O que aparece, o que sai na impressora e a reserva devem corresponder ao mesmo pedido.

<a name="a015"></a>
#### A015 · P1 · A pergunta depois da impressão pode finalizar o pedido seguinte

**Reproduzido** · Mover · `lib/checkout/painel/painel-galpao.html:2019–2057,2147–2164,2184–2199`, `lib/checkout/painel/painel-trava-separacao.js:13–20`.

A tela confere se o pedido permaneceu aberto durante a consulta do WMS. Depois disso, a impressão pela Zebra também pode demorar. Ao terminar, a janela de confirmação usa o pedido global daquele instante. O clique em “Sim, finalizar” lê essa variável mais uma vez. Assim, o comprovante de A pode levar ao registro de B.

**Teste** No painel executado em Node, iniciei a impressão de A, segurei a resposta da impressora, troquei o pedido ativo para B e resolvi a espera. A função de confirmação enviou o ID de B para o simulador de `/conferido`. O teste verificou o corpo enviado. Uma trava independente no servidor ainda pode recusar B.

**Correção e aceite** Associar o quadro e a confirmação à mesma operação de impressão, com empresa, pedido, revisão e volumes. Se a seleção mudar, interromper a confirmação antiga sem fechar o novo pedido. Testar a troca durante a impressão e durante a resposta da finalização.

<a name="a016"></a>
#### A016 · P1 · Ao sair de uma tela antiga, um operador libera a reserva que outro acabou de assumir

**Reproduzido** · Mover · `lib/checkout/painel/painel-galpao.html:851–853,1756–1777`, `lib/checkout/rotas-separacao.js:179–202`.

A assume um pedido. B confirma a transferência pelo botão previsto. A tela de A ignora a recusa na renovação automática. Ao escolher outro pedido, A envia a liberação somente pelo ID, apagando a reserva de B. Um terceiro aparelho pode abrir o pedido sem o aviso de ocupação. A reserva e a liberação também respondem sucesso se a escrita retornar falso.

**Teste** Executei na rota as operações de reservar por A, assumir por B, renovar por A, liberar por A e reservar por C. A renovação de A foi recusada, mas a liberação apagou a reserva de B e C entrou sem aviso. Simulei então uma transferência com falha ao gravar. A rota confirmou a troca e o arquivo simulado manteve C.

**Correção e aceite** Gerar uma revisão de posse a cada transferência. Aceitar renovação ou liberação só da revisão ativa e avisar a tela anterior ao perder a vez. Uma gravação mal sucedida deve impedir a confirmação. C continua vendo a ocupação de B.

<a name="a017"></a>
#### A017 · P1 · O painel pode anunciar finalização com uma resposta de erro

**Reproduzido** · Mover · `lib/checkout/painel/painel-galpao.html:841–849,2184–2199`, `lib/checkout/rotas-conferido.js:94–103,149–153`.

A API do painel lê o JSON sem exigir sucesso HTTP. Na confirmação, um objeto com apenas o campo de erro passa pelo teste que procura `ok === false`. A rota devolve exatamente esse formato quando falta o ID ou ele é inválido. A tela pode então exibir “finalizado”, encerrar a renovação e limpar o pedido. O retorno de disco com `ok: false` está protegido.

**Teste** Devolvi ao código real de confirmação do painel um objeto somente com o campo de erro, no formato do 400. A função exibiu sucesso e limpou o pedido. Repetir com 502 e um objeto JSON sem confirmação. Usar como controles o sucesso explícito e o pedido já finalizado.

**Correção e aceite** Só confirmar com HTTP de sucesso e recibo explícito do pedido correspondente. Tratar “já finalizado” à parte. Qualquer resposta inconclusiva mantém o pedido e pede reconciliação.

<a name="a018"></a>
#### A018 · P2 · A contagem de finalizados do dia muda às 21h de Brasília

**Prova em código** · Mover · `lib/checkout/rotas-comuns.js:1665–1667,1691`, `lib/checkout/painel/painel-galpao.html:940,2256–2259`.

O indicador de hoje compara os dez primeiros caracteres do instante UTC. O histórico usa a data de São Paulo. Às 21h05, o indicador já desconsidera a manhã do mesmo dia. Na manhã seguinte, inclui as finalizações da noite anterior.

**Teste** Fixar o relógio em 15/12 às 01h UTC, ainda dia 14 no galpão. Com uma conclusão às 14h e outra às 21h30 do dia 14 em Brasília, o contador mostra uma e o período local inclui duas.

**Correção e aceite** Compartilhar uma função de dia operacional em `America/Sao_Paulo` entre o contador e o histórico. Conferir os limites das 21h e da meia-noite local.

### Mover · Ciclo do Bling, cache e conferidos

<a name="a019"></a>
#### A019 · P1 · Uma página malformada apaga a etiqueta anexada na AMB ou GOOD

**Reproduzido** · Mover · `lib/checkout/base-funcoes.js:257–263`, `lib/checkout/ciclo-empresa.js:22–25,514–528,1212–1214,1251–1257,1401–1408`, `amb-checkout-offline/ciclo.js:6–12`, `good-checkout-offline/ciclo.js:6–13`, `girassol-backup-offline/ciclo.js:11`.

O leitor preserva o sucesso HTTP mesmo que o corpo não possa ser convertido em JSON. O ciclo converte falta de dados em fim da lista. Se a primeira página trouxer pedidos e poucos sumirem da seguinte, o ramo de remoção direta apaga as pastas ausentes. A Girassol já exige confirmação individual. AMB e GOOD não habilitam essa opção.

**Teste** Executei o ciclo com 101 pedidos no manifesto, uma etiqueta sintética anexada ao último, primeira página com 100 e segunda com sucesso HTTP e dados nulos. O ciclo removeu a pasta do último, reportou 100 pedidos, zero erros e reconciliação `ok`. Não houve consulta individual. Repetir com uma página legitimamente vazia e com 429.

**Correção e aceite** Validar a coleção e os identificadores de cada página antes de considerar a lista completa. Adotar a confirmação individual limitada e rotativa da Girassol nas demais empresas para os candidatos à remoção. A página inválida preserva os 101 pedidos e anexos e identifica o ponto de falha. Uma saída comprovada continua sendo removida.

<a name="a020"></a>
#### A020 · P1 · Uma tela antiga consegue concluir um pedido que já saiu do cache

**Reproduzido** · Mover · `lib/checkout/rotas-comuns.js:1654–1662`, `lib/checkout/rotas-conferido.js:94–117,122–149,165–172`, `lib/checkout/rotas-operacao.js:230–245`.

A lista retira as vendas cujo cancelamento já foi tratado. Uma tela aberta anteriormente pode continuar com os dados locais. A finalização aceita a ausência de `pedido.json`, gera um conferido sem itens e tenta mover o pedido. O caminho sem WMS não tem sequer a verificação adicional da separação. É possível tentar a transição de um cancelado ou de um pedido que já avançou. O aceite dessa transição depende do Bling.

**Teste** Chamei a rota real sem arquivo do pedido, com sincronização ligada e sem WMS. O simulador recebeu um PATCH e o cliente recebeu HTTP 200 com sucesso. Repetir removendo o cache entre abrir e confirmar e com cancelamento tratado enquanto o cartão estava aberto.

**Correção e aceite** Exigir evidência local válida da revisão aberta e consultar cancelamentos antes de arquivar ou mover. Tratar em separado o Full já despachado. Preservar o checkout offline quando o cache é válido. Em dúvida, reter a tentativa para conferência sem criar uma finalização vazia.

<a name="a021"></a>
#### A021 · P1 · Uma repetição do PATCH sobrevive à reabertura

**Reproduzido** · Mover · `lib/checkout/ciclo-empresa.js:428–440`, `lib/checkout/base-funcoes.js:283–301,321–323`, `lib/checkout/conferidos-atualizar.js:22–29`, `lib/checkout/rotas-comuns.js:2055–2067,2098–2114`.

A geração protege a atualização local depois do retorno do Bling. Durante a espera por uma nova tentativa, o pedido pode ser reaberto e sair da fila. A função de mudança de situação não usa a condição que a base já permite verificar imediatamente antes de cada escrita. O segundo PATCH sai mesmo assim.

**Teste** Executei a sincronização com a escrita real apontada para uma função de rede simulada. Na primeira tentativa devolvi 429 e retirei a geração da fila, como numa reabertura ainda sem sincronização. Observei duas tentativas e sucesso no resumo, com a fila vazia. Repetir com nova geração sob o mesmo ID.

**Correção e aceite** Passar a condição de geração até cada tentativa e conferir a situação atual antes de repetir um efeito incerto. Se o pedido saiu da fila ou mudou de geração, parar a tentativa antiga. Manter o controle atual de geração no retorno.

<a name="a022"></a>
#### A022 · P1 · Duas sincronizações enviam a mesma mudança de situação

**Reproduzido** · Mover · `lib/checkout/rotas-conferido.js:157–179,210–213`, `lib/checkout/ciclo-empresa.js:407–436,1726–1733`.

A sincronização manual, a automática e o envio imediato da finalização podem encontrar a mesma geração pendente enquanto a primeira requisição aguarda o Bling. A leitura antes da chamada ainda vê o registro sem confirmação. Isso consome cota e permite que a segunda solicitação chegue depois de uma transição posterior. O teste prova o envio repetido, sem afirmar movimentação financeira em dobro.

**Teste** Executei duas chamadas simultâneas de `sincronizarConferidos` com um só registro. A função de rede simulada recebeu dois PATCH e os dois resumos contabilizaram sucesso.

**Correção e aceite** Compartilhar uma única operação em andamento por empresa, pedido e geração entre os três chamadores. Após reinício ou resposta ambígua, reconciliar a situação antes de reenviar. Duas chamadas simultâneas produzem um único PATCH.

<a name="a023"></a>
#### A023 · P1 · O resumo confirma sincronização mesmo quando o disco recusou o registro

**Reproduzido** · Mover · `lib/checkout/ciclo-empresa.js:425–440,455–473`, `lib/checkout/conferidos-atualizar.js:22–29`, `lib/checkout/rotas-conferido.js:177–181`.

A marcação da sincronização devolve falso quando não conseguiu persistir a mudança ou a geração já mudou. O ciclo incrementa o sucesso mesmo assim. O pedido continua pendente no disco, pronto para novo PATCH. O envio imediato já verifica o retorno. Essa falha é posterior à gravação inicial protegida em R04.

**Teste** Simulei sucesso remoto e erro de disco cheio na troca do arquivo dos conferidos. O resumo registrou um sucesso, zero falhas. A releitura mostrou `sincronizado: false`. Em controle separado, erro de leitura antes da primeira finalização devolveu 503, zero PATCH e preservou o arquivo, como exige R04.

**Correção e aceite** Distinguir “confirmado no Bling, pendente de gravação”, “geração substituída” e “sincronizado”. Só incrementar o último após gravar. Ao recuperar o disco, reconciliar a situação remota e concluir sem repetir uma transição já aplicada.

<a name="a024"></a>
#### A024 · P2 · Uma tentativa sem resposta conclusiva pode encerrar a fila como pedido excluído

**Prova em código** · Mover · `lib/checkout/ciclo-empresa.js:442–463`, `lib/checkout/base-funcoes.js:310–323`.

O sincronizador consulta a venda depois de uma falha de escrita. Se o PATCH da transição respondeu 404 e o GET da venda seguinte falhou por indisponibilidade, a regra ainda considera a venda excluída. O 404 da rota de transição não identifica qual recurso faltou. A fila passa a ignorar o pedido mesmo sem uma resposta conclusiva sobre a existência da venda.

**Teste** Simular PATCH 404 e depois GET 429 ou 503. Conferir a marca de resolução por pedido excluído. Como controle, devolver 404 no próprio detalhe da venda.

**Correção e aceite** Encerrar por exclusão somente após confirmação na consulta do pedido. Resposta inconclusiva preserva a pendência com intervalo para nova consulta e aviso da causa. Manter o encerramento de exclusões confirmadas.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-rel"></a>
### Mover · Relatórios e histórico do galpão

O #1305 protegeu o caso literal do R20. Simulei em `montar` a ausência do histórico longo da GOOD com erro explícito e o item saiu dos parados. A suíte testa também a falta da janela curta, o CSV e a preservação das empresas íntegras em `scripts/teste-galpao-relatorio-parado.js:353–404`. O significado de uma resposta sem identificação da empresa ainda merece atenção.

<a name="a025"></a>
#### A025 · P2 · O corte do histórico de uma empresa muda quantos dias de estoque a outra tem (R21)

**Reproduzido** · Mover · `lib/checkout/rotas-galpao-relatorios.js:57–72`, `lib/checkout/painel/relatorio-parado-galpao.js:52–55,89,104–110,146–148`.

As datas de corte são combinadas antes de selecionar a empresa. Uma janela recente inteira da Girassol usa o início tardio do histórico longo da GOOD. Isso põe um produto na fila de reposição sem mudança em venda ou saldo.

**Teste** Em 12/01, selecionar Girassol, saldo 24, saída de 30 em 02/01. Leitura longa da GOOD cortada em 05/01 e curta da GOOD com falha. O cálculo usa oito dias e dá 6,4. Com histórico íntegro da Girassol dá 24 dias. O total “acabando” muda de zero para um.

**Correção e aceite** Calcular por empresa com as mesmas datas na quantidade e no divisor. A Girassol continua com 24 dias nas duas leituras.

<a name="a026"></a>
#### A026 · P2 · A fronteira de sete dias muda conforme o arredondamento (R22)

**Reproduzido** · Mover · `lib/checkout/painel/relatorio-parado-galpao.js:147–148,165,346,386,408`.

O sistema divide pela média diária antes de comparar e trunca a representação na tela. Duas coberturas equivalentes recebem decisões diferentes.

**Teste** Em 14 datas, saldos e saídas de 17 e 34, depois 9 e 18. Obtive 7,000000000000001 e 6,999999999999999. Só um de dois conta como acabando.

**Correção e aceite** Comparar saldo × dias com 7 × saídas. Calcular a cobertura como saldo × dias ÷ saídas. Ambos devem mostrar sete na tela e CSV e ambos devem estar no alerta.

<a name="a027"></a>
#### A027 · P2 · A cobertura muda à meia-noite mesmo sem atualizar o relatório (R23)

**Reproduzido** · Mover · `lib/checkout/painel/relatorios-galpao.html:989–994,1098–1100`, `lib/checkout/painel/relatorio-parado-galpao.js:88–90,106–111`.

A consulta tem fim explícito, mas a tela passa o relógio atual para a conta sempre que redesenha. O efeito aparece sem nova venda.

**Teste** Sete peças, trinta saídas, datas de 14/12 a 12/01. Reutilizar as mesmas respostas em 13/01. A janela passou de 30 a 31, a cobertura de 7 a 7,23 e o alerta desapareceu.

**Correção e aceite** Usar a data final dos dados e recarregar as consultas na virada do dia paulista. Uma resposta guardada conserva a conta e a indicação do instante de referência.

<a name="a028"></a>
#### A028 · P2 · Atualizar Estoque preserva histórico anterior à última separação (R23)

**Prova em código** · Mover · `lib/checkout/painel/relatorios-galpao.html:552–572,989–995,1098–1100`.

A aba reaproveita as respostas de histórico já presentes, mesmo depois de trocar o índice de estoque. Nova quantidade com ritmo antigo muda o diagnóstico.

**Teste** Abrir Parado com 23 unidades sem saída, separar 20, recarregar apenas Estoque e voltar a Parado. Comparar as requisições e a linha das três restantes com uma atualização integral da aba.

**Correção e aceite** Invalidar os históricos dependentes quando o estoque mudar, impedir que uma resposta antiga substitua uma nova e mostrar o horário de cada fonte. As três restantes devem levar em conta a saída das 20.

<a name="a029"></a>
#### A029 · P2 · A data de contagem do endereço vem de outra rua (R24)

**Reproduzido** · Mover · `lib/checkout/painel/relatorio-parado-galpao.js:113–132,404–408`.

A data máxima é calculada antes de aplicar o filtro. O subtotal de defeito também é acumulado antes do filtro espacial. A visão global da planta é intencional. O operador precisa distinguir seu escopo do escopo das linhas filtradas.

**Teste** Colocar Z × 2 na rua A, contado em 05/12, e Z × 25 na B, contado em 13/12. Só A mostrou duas peças com data de 13/12. Repetir incluindo defeito fora da A.

**Correção e aceite** Calcular a data dentro da seleção e rotular à parte o que for do galpão todo. Para A, exigir duas peças em 05/12, na tela e na exportação.

<a name="a030"></a>
#### A030 · P2 · A soma dos volumes do CSV por produto pode dar zero (R25)

**Reproduzido** · Mover · `lib/checkout/painel/relatorio-estoque-galpao.js:239–242,255–267`.

O exportador arredonda todas as colunas numéricas da mesma maneira. Isso perde medidas pequenas sem deixar uma pendência.

**Teste** Uma peça de 3 × 3 × 3 cm tem 0,000027 m³. O exportador de produtos devolveu 0 para esse valor. Para cem linhas a soma correta é 0,0027 m³ ou 2,7 litros.

**Correção e aceite** Exportar cm³ ou manter pelo menos seis casas decimais em m³. Somar as cem linhas e confrontar com o prédio. Conservar o campo vazio quando não houver medida.

<a name="a031"></a>
#### A031 · P2 · Uma onda física mista aparece como duas listas (R26)

**Reproduzido** · Mover · `lib/galpao-saidas.js:81–83,103`, `lib/checkout/rotas-galpao-relatorios.js:74–91`, `scripts/teste-galpao-saidas.js:126–140`.

O indicador soma contagens por empresa, comportamento protegido pelo teste atual. Se o dono avaliar produtividade pelas listas, a onda mista vale o dobro. O caminho já consegue agrupar os bipes.

**Teste** Mesmo operador e identificador de onda, dois bipes separados por um minuto, sete unidades da Girassol e dez da GOOD. As rotas retornaram duas listas e uma viagem, com 17 unidades.

**Correção e aceite** Manter a contagem por empresa com nome explícito e acrescentar uma identidade da onda física partilhada. A onda do ensaio deve contar uma vez. Duas ondas independentes de mesmo número devem continuar separadas.

<a name="a032"></a>
#### A032 · P2 · Empresa omitida na resposta vira zero e um aviso de outra empresa acompanha o filtro (R27)

**Prova em código** · Mover · `lib/checkout/painel/relatorios-galpao.html:758–760,776,876,895,1065–1071`, `lib/checkout/rotas-galpao-relatorios.js:57–78`.

A identificação da vizinha pode vir da tela de estoque. Na aba de saídas, o bloqueio exige que a resposta da própria aba tenha vizinha com erro. Filtrar só as linhas não filtra a qualidade da leitura.

**Teste** Estoque conhece GOOD. Omitir a vizinha da resposta de saídas e selecionar GOOD. A lista filtrada fica vazia sem provar que foi lida. Em outro ensaio, inserir uma linha inválida só na GOOD e selecionar Girassol. Conferir o aviso global que restou.

**Correção e aceite** Retornar empresas esperadas, consultadas e seus avisos. A omitida fica indisponível. A empresa íntegra conserva seus números sem herdar os avisos da omitida.

<a name="a033"></a>
#### A033 · P1 · Sem identificação da empresa ausente, ainda é possível declarar estoque parado (R20 e R27)

**Reproduzido** · Mover · `lib/checkout/painel/relatorio-parado-galpao.js:104–111,142–148` e `lib/checkout/painel/relatorios-galpao.html:993–994,1065–1071`.

A proteção do R20 usa o sinal de erro da vizinha. Se a janela comprova saídas da GOOD mas a leitura longa não declara essa empresa, a ausência de linha ainda vira “nunca saiu”. A frequência dessa combinação em produção é desconhecida.

**Teste** GOOD, três X, dez saídas na janela curta e nenhuma linha da GOOD na longa. Com erro explícito o produto não entra nos parados. Removendo a identificação da vizinha da longa, entrou com 38 dias sem saída em 12/01, embora a curta comprovasse saída em 02/01.

**Correção e aceite** Verificar coerência entre as fontes por empresa antes de classificar. Nunca exibir “nunca saiu” diante de uma saída documentada. A divergência deve bloquear apenas os cálculos atingidos e ser visível no CSV.

<a name="a034"></a>
#### A034 · P2 · Um histórico sem data de corte legível pode ser tratado como completo (R28)

**Reproduzido** · Mover · `lib/checkout/rotas-galpao-relatorios.js:58–71`, `lib/checkout/painel/relatorio-saidas-galpao.js:257–261,270–272`, `lib/galpao-historico.js:81–93,119–128`.

A combinação conserva a maior data conhecida e perde a informação de que um corte não tinha data. Sozinha, uma data de corte vazia também não marca as barras sem leitura.

**Teste** Limitar a leitura de teste a 500 bytes, deixando uma linha de dez peças maior que o trecho lido. A outra empresa tem sete peças e corte conhecido anterior ao período. Obtive sete das 17 unidades e `completo=true` em saídas e caminho. É um teste de limite, sem estimativa de frequência.

**Correção e aceite** Propagar o corte desconhecido por empresa. Sem alcance comprovado, devolver incompleto e barras sem dado, inclusive quando o outro arquivo cobre toda a janela.

<a name="a035"></a>
#### A035 · P2 · Separação sem endereço some antes da contagem de rejeições (R29)

**Reproduzido** · Mover · `lib/galpao-historico.js:87–93,119–128`, `lib/galpao-saidas.js:61–83`.

O leitor exige a lista de células para admitir a linha. O agregador já não recebe o movimento inválido, logo não pode contar a rejeição.

**Teste** Escrever no histórico temporário uma separação sintética de dez peças sem `celulas`. Outra empresa traz sete peças válidas. Ambas as rotas declararam leitura completa e zero ignoradas. Apenas as sete foram computadas.

**Correção e aceite** Registrar no leitor os descartes por motivo e arquivo, mantendo distinção entre fragmento inicial de corte e linha completa corrompida. Exibir uma ocorrência rejeitada e as sete peças válidas.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-frete"></a>
### Mover · Etiquetas de transportadora, Madeira Madeira e Amazon

Os cenários de lote e ZIP usam arquivos gerados para o ensaio. A aplicação processou esses formatos. A frequência e o eventual envio desses formatos pelos fornecedores precisam de uma amostra comercial. Para o mapa do Madeira, usei as funções internas do arquivo em memória com diretórios temporários.

<a name="a036"></a>
#### A036 · P1 · O lote com mais de um pedido entrega a mesma folha de etiquetas a todos

**Reproduzido** · Mover · `lib/checkout/mm-etiquetas.js:91–115,233–245`, `lib/checkout/etiqueta-madeira.js:54–79`, `lib/checkout/ciclo-empresa.js:1024–1025,1067–1074`.

O mapa admite vários pedidos no lote. A consulta de cada pedido baixa o arquivo completo do lote e conta cada bloco como volume desse pedido. Há risco de trocar destinatários, duplicar volumes ou enviar ao operador etiquetas de encomendas diferentes.

**Teste** Lote P pronto com pedidos sintéticos A e B, um ZPL para A e outro para B no mesmo arquivo. Rodar o ciclo de etiquetas em diretórios separados. Os dois caches guardaram A e B e ambos os pedidos ficaram com dois volumes.

**Correção e aceite** Associar cada etiqueta ao pedido e ao volume por identificador confirmado. Sem associação segura deixar para conferência e permitir impressão no nível do lote. Preservar múltiplos volumes legítimos do mesmo pedido. O exemplo deve resultar em uma etiqueta exclusiva em cada diretório.

<a name="a037"></a>
#### A037 · P1 · Buscar pelo número de NF pode escolher um pedido diferente de mesmo número

**Reproduzido** · Mover · `lib/checkout/etiqueta-madeira.js:62–65`, `lib/checkout/mm-etiquetas.js:231–245`.

O mesmo buscador procura o identificador direto de pedido antes do número de NF, inclusive quando o argumento veio do campo fiscal. A normalização dos zeros à esquerda amplia as possibilidades de colisão.

**Teste** A1 não aparece como número de pedido no mapa. A NF de A1 é 88. Criar um pedido 88 com NF 51 e, em outra linha P, NF 88 com pedido externo ainda vazio. A consulta usou o lote do pedido 88. Se o número externo A1 já está na linha P o controle escolhe corretamente P.

**Correção e aceite** Separar índices por tipo de identificador, mantendo a normalização de NF. Se não houver correspondência inequívoca, não liberar a etiqueta. A NF 88 jamais pode usar a NF 51.

<a name="a038"></a>
#### A038 · P1 · Duas sincronizações do Madeira perdem um lote confirmado

**Reproduzido** · Mover · `lib/checkout/mm-etiquetas.js:49–57,94–127,313–325`.

O mapa é lido antes do enriquecimento assíncrono. Duas operações escrevem versões incompatíveis depois da espera.

**Teste** Partindo de A e B, executar em paralelo a inclusão de C e D. Cada resultado anunciou um novo e total três. A releitura mostrou A, B e D. C desapareceu apesar do sucesso.

**Correção e aceite** Fazer o enriquecimento fora da seção de gravação. Reabrir o estado mais recente antes de integrar as mudanças e serializar a publicação por empresa. Aceitar as duas ordens de conclusão com quatro pedidos ao reiniciar.

<a name="a039"></a>
#### A039 · P1 · O recebimento do mapa confirma até a gravação recusada

**Reproduzido** · Mover · `lib/checkout/mm-etiquetas.js:49–57,125–128,322–325`.

A persistência devolve falso e a função retorna os totais de memória. A rota monta sucesso sem verificar o resultado. Uma leitura ilegível também inicia o próximo mapa vazio.

**Teste** Usar no ensaio um diretório de destino inexistente. Duas entradas foram reportadas como novas, total dois, mas a próxima leitura veio vazia. Repetir com erro de leitura sobre arquivo já existente e exigir conservação.

**Correção e aceite** Gravar por substituição atômica, diferenciar criação inicial de falha e só reconhecer o que persistiu. Com falha, indicar a parte pendente e aceitar reenvio sem perder o mapa anterior.

<a name="a040"></a>
#### A040 · P2 · Falha de uma conta do Madeira suspende outra se o lote tem o mesmo número

**Reproduzido** · Mover · `lib/checkout/etiqueta-madeira.js:46–50,69–83`.

O intervalo de dez minutos protege o ciclo contra tentativas caras. O mapa de falhas é compartilhado por processo e só usa o lote. Não há comprovação de que os números sejam exclusivos entre vendedores.

**Teste** Simular um adaptador A sem arquivo para Q. Logo depois usar outro adaptador B e pasta própria, também com Q e arquivo disponível. A segunda busca foi pulada, com zero chamadas ao adaptador B.

**Correção e aceite** Manter a espera e separar por conta e lote. A segunda conta recebe o arquivo imediatamente e a primeira respeita a espera.

<a name="a041"></a>
#### A041 · P1 · Um arquivo parcial fica marcado como etiqueta disponível

**Reproduzido** · Mover · `lib/checkout/etiquetas.js:56–80`, `lib/checkout/ciclo-empresa.js:861–876`, `lib/checkout/etiqueta-madeira.js:26–28,57–60,78–80`.

No caminho usado pela Amazon basta o início de PDF. No Madeira a falha de leitura das páginas vira uma página e o cache não vazio é aceito. Em outro ciclo o arquivo local pode suprimir a recuperação.

**Teste** Entregar PDF truncado de 17 bytes começando com a assinatura correta. O leitor do Bling devolveu o arquivo, que a biblioteca de PDF não abriu. No Madeira um cache truncado retornou sucesso e um volume. Controle com conteúdo sem assinatura no primeiro caminho foi recusado.

**Correção e aceite** Validar que o documento tem páginas legíveis antes de publicar o cache, separar o arquivo defeituoso para diagnóstico e fazer nova tentativa limitada. Arquivo válido em ZIP deve continuar funcionando.

<a name="a042"></a>
#### A042 · P2 · Dois PDFs no ZIP resultam em apenas um documento

**Reproduzido** · Mover · `lib/checkout/etiquetas.js:38–47,65–79`, `lib/checkout/ciclo-empresa.js:1067–1074`.

O leitor escolhe a primeira entrada de formato compatível. É adequado para arquivo único. Um pacote de documentos independentes exige confirmação de quais se aplicam à venda.

**Teste** Gerar ZIP com dois PDFs de uma página de larguras distintas. A função de download retornou só a primeira página do primeiro PDF. O leitor de ZPL também escolhe apenas uma entrada. Falta validar se a Amazon entrega ZIP com essa composição.

**Correção e aceite** Detectar múltiplos arquivos, distinguir anexos de etiquetas e validar cada volume antes de juntar. Sem identificação suficiente, avisar o operador. Cobrir ZIP simples, dois volumes e PDF acompanhado de documento auxiliar.

<a name="a043"></a>
#### A043 · P2 · O canal inferido pode prevalecer sobre a identificação oficial recebida depois

**Prova em código** · Mover · `lib/checkout/inferir-canal.js:6–15`, `lib/checkout/vendas-dia.js:76,120–127`, `lib/checkout/fabrica-rotas-painel.js:402`.

Sem identificação da loja, qualquer hífen sugere Amazon. Quando chega o detalhe oficial, a correção só roda se o canal estiver ausente ou como “outro”. Isso pode manter venda e custo associados ao canal incorreto.

**Teste** Listagem sem loja com número sintético LOJA-42, seguida de detalhe identificando uma loja Magalu do contrato. Comparar canal e tarifa antes e depois do detalhe. Testar ainda um pedido genuíno da Amazon.

**Correção e aceite** Guardar se o canal veio de inferência ou de fonte confirmada. O mapeamento oficial precisa substituir a inferência e recomputar as métricas afetadas.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-fiscal"></a>
### Mover · Canário e recuperação de vendas do Mercado Livre

Os ensaios abaixo usaram funções reais do Mover, diretórios temporários e respostas sintéticas. Um POST ou PATCH observado comprova a decisão do programa. A aceitação do pedido, a autorização fiscal e o eventual prejuízo em produção continuam sem medição.

<a name="a044"></a>
#### A044 · P1 · Um carrinho ausente pode gerar dois pedidos completos no Bling

**Reproduzido** · Mover · `lib/checkout/noturna-empresa.js:312–321`, `lib/canario-marketplace.js:123–141`, `lib/canario-conserto.js:84–98`, `lib/checkout/canario-empresa.js:112–135`, `lib/importar-pedido-ml.js:84–110,270–278,304–309`.

O canário trata cada ordem faltante. Ao importar a primeira, agrega os itens de todas as irmãs e usa o número da primeira como número na loja. Na segunda, a reconferência procura a segunda e o pacote. Se o cadastro das irmãs ainda estiver vazio, passa mesmo com o primeiro pedido já visível. Cada criação pode afetar reserva, faturamento e separação.

**Teste** Dei a `consertar` duas ordens faltantes do mesmo pacote. Fiz a listagem do Bling refletir imediatamente cada gravação e `irmasDoPack` retornar vazio. Obtive dois POSTs com os mesmos dois itens, em ordens inversas. Para testar também a noturna inteira, usar duas ordens faltantes e oito já localizadas. Uma janela só com faltantes ativa o bloqueio por gravidade em `lib/canario-marketplace.js:219–230` e `lib/canario-conserto.js:68–84`.

**Correção e aceite** Agrupar pelo pacote por empresa antes de criar, conferir pacote e todas as ordens, registrar a tentativa por pacote e reconciliar respostas perdidas. Duas irmãs juntas ou em rodadas diferentes geram no máximo um pedido com ambas.

<a name="a045"></a>
#### A045 · P1 · A reimportação pode baixar o produto errado

**Reproduzido** · Mover · `lib/importar-pedido-ml.js:144–165,241–255,304–312`, `lib/checkout/canario-empresa.js:126–135`.

Se o filtro por código for ignorado, a primeira linha da resposta serve como produto mesmo com outro código. O pedido leva o SKU vendido junto do ID de outro produto. Se a busca falhar por completo, o fluxo ainda aceita item solto, sem vínculo de estoque.

**Teste** Para dois SKUs distintos, o Bling simulado devolveu só o produto Y. Os dois itens foram para o POST com o mesmo ID de Y e seus SKUs originais.

**Correção e aceite** Exigir correspondência inequívoca de código e ID antes da criação automática. Testar filtro ignorado, homônimos, ausência, 429 e coincidência exata na segunda posição. Apenas o último cenário deve permitir gravar.

<a name="a046"></a>
#### A046 · P1 · Uma falha na leitura de outra ordem permite criar metade do carrinho

**Reproduzido** · Mover · `lib/importar-pedido-ml.js:76–110,231–233,270–279,304–309`.

A consulta do pacote pode falhar ou uma ordem irmã pode lançar erro. Em ambos os casos a montagem segue com o que veio. Também entram ordens sem conferir de novo se estão pagas. Quantidade e preço ausentes viram uma unidade e zero.

**Teste** Simulei pacote com duas ordens e 503 na segunda. O importador enviou o pedido com apenas um item. Acrescentar casos de irmã cancelada, quantidade ausente e preço nulo.

**Correção e aceite** Exigir leitura completa do pacote e validar situação, quantidade e preço de cada linha. Qualquer incerteza impede a escrita e separa a venda para reconciliação.

<a name="a047"></a>
#### A047 · P1 · A recuperação escolhe o primeiro contato mesmo sem confirmar o documento

**Reproduzido** · Mover · `lib/importar-pedido-ml.js:114–122,174–198,235–239,257–275`.

Falha nos dados de cobrança permite pesquisar por nome, apelido ou até pelo texto genérico de cliente. Uma busca com limite de um associa o primeiro contato sem validar documento. Se a própria pesquisa falhar, a rotina ainda pode criar outro cadastro.

**Teste** A simulação devolveu 503 na cobrança e um contato genérico na pesquisa. O POST do pedido levou o ID desse contato. Repetir com 503 na pesquisa e verificar também o POST de cadastro.

**Correção e aceite** Exigir identidade fiscal confirmada para a recuperação automática, comparar o documento retornado e distinguir pesquisa indisponível de ausência comprovada. Nenhum contato escolhido ou criado nos casos inconclusivos.

<a name="a048"></a>
#### A048 · P1 · O importador pede o formato novo de envio e perde o endereço que chegou

**Reproduzido** · Mover · `lib/importar-pedido-ml.js:125–140,280–286`, `lib/fiscal/nf-conserto-endereco.js:36–58`.

O envio pode trazer o endereço em `destination.shipping_address`. O conserto fiscal já o reconhece. O importador lê só `receiver_address` e monta a etiqueta com campos vazios, inclusive o CEP.

**Teste** Forneci CEP apenas no formato novo. O campo enviado ao Bling ficou com zero caracteres.

**Correção e aceite** Reaproveitar o extrator fiscal e validar dados obrigatórios. O mesmo envio nos dois formatos produz etiqueta equivalente. Dados essenciais ausentes geram pendência.

<a name="a049"></a>
#### A049 · P1 · A última conferência antes de criar pode recortar uma venda antiga ou aceitar uma página inválida

**Prova em código** · Mover · `lib/checkout/noturna-empresa.js:313–321`, `lib/checkout/canario-empresa.js:33–48,67–75,112–124`.

No domingo a conferência pode achar uma venda de vinte dias. Se o Bling importá-la entre a conferência e o conserto, a reconferência olha dez dias para trás mais um de folga e perde o pedido. Outra falha ocorre com HTTP 200 sem a coleção de pedidos, interpretado como página vazia.

**Teste** Simular ausência na primeira listagem de trinta dias e inclusão antes do conserto com data de vinte dias atrás. Repetir com a última listagem retornando objeto vazio. Hoje as duas permitem tentar criar.

**Correção e aceite** Transportar a janela original até a reconferência, validar o formato das páginas e diferenciar presença, ausência e consulta inconclusiva. Só criar no segundo caso.

<a name="a050"></a>
#### A050 · P2 · O canário aceita páginas incompletas como fim das vendas

**Prova em código** · Mover · `lib/checkout/canario-empresa.js:246–264,284–296,335–362`, `lib/canario-conserto.js:103–108`.

Shopee com mais resultados e sem cursor encerra a coleta. TikTok com sucesso sem coleção e ML sem total ou com página vazia antes do total também podem passar sem marca de corte. Um resultado aparentemente limpo pode baixar o alerta anterior.

**Teste** Devolver em cada adaptador uma página nesses formatos, com uma venda faltante na parte omitida. Verificar a classificação do canal e a permanência da pendência anterior.

**Correção e aceite** Marcar coleta incompleta em ausência de campos necessários ou contradição na paginação. Exigir leitura conclusiva para limpar aviso.

### Mover · F1, F2 e geração de nota

A estratégia de retentativa própria da Girassol está documentada em `lib/fiscal/fluxos-pedidos.js:10–20`. As verificações de elegibilidade podem ser comuns preservando os limites e a forma como cada empresa reconhece um movimento desfeito.

<a name="a051"></a>
#### A051 · P1 · O F2 trata envio cancelado ou vazio como etiqueta confirmada

**Reproduzido** · Mover · `lib/fiscal/ml-api.js:90–103`, `lib/fiscal/fluxos-pedidos.js:147–178,390–409`, `girassol/fluxos.js:86–117,370–404`.

Depois de excluir alguns substatus, a consulta retorna verdadeiro para qualquer outro estado. Um pedido ainda em Aguardando no Bling entra em Atendido mesmo com o envio cancelado no ML. O diagnóstico diz que há etiqueta.

**Teste** Na fábrica compartilhada, simulei um envio `cancelled` e outro HTTP 200 com objeto vazio. Ambos produziram PATCH para Atendido e contagem de uma etiqueta confirmada. A Girassol repete a decisão e reconfere só a situação do Bling.

**Correção e aceite** Compartilhar uma classificação explícita de etiqueta disponível, indisponível, envio encerrado e desconhecido. Somente evidência positiva permite avançar por esse ramo. Preservar os casos documentados de Flex, rastreio e fabricação.

<a name="a052"></a>
#### A052 · P1 · Sem resposta sobre o envio, o F1 pode retirar do galpão um pedido pronto

**Reproduzido** · Mover · `lib/fiscal/ml-api.js:53–85`, `lib/fiscal/fluxos-pedidos.js:175–178,200–204,250–267`, `girassol/fluxos.js:115–118,228–244`.

Uma indisponibilidade na obtenção da conexão com o ML ou a falta do número de venda pula a consulta e deixa o PATCH liberado. No carrinho, o 404 esperado da ordem encobre 429 ou 503 do pacote. O F1 também interpreta outras recusas da consulta como ausência de etiqueta.

**Teste** Na fábrica, tanto a falha ao obter acesso ao ML quanto a sequência 404 da ordem e 503 do pacote dispararam PATCH para Aguardando sem prova de indisponibilidade da etiqueta.

**Correção e aceite** Preservar o resultado da consulta efetiva inclusive no pacote. Sem leitura válida, manter o pedido e agendar nova verificação. Com `buffered` confirmado, manter a regra atual.

<a name="a053"></a>
#### A053 · P1 · O resumo antigo do Bling pode substituir a confirmação de situação

**Reproduzido** · Mover · `lib/fiscal/fluxos-pedidos.js:230–244,363–377,403–409`, `girassol/fluxos.js:205–225,386–402`.

Se o detalhe falha, o F1 das três e o F2 compartilhado testam a situação da própria lista. Um pedido cancelado depois da listagem pode ser movido. O F2 da Girassol já relê na hora do PATCH e para se a leitura falhar.

**Teste** No F2 compartilhado, a lista disse Aguardando, o detalhe falhou e o ML disse pronto. Houve PATCH para Atendido. Incluir no teste a troca de canal e cancelamento durante a consulta do ML.

**Correção e aceite** Exigir detalhe atual e compatível em ID, canal e estado imediatamente antes da alteração. Em falha ou mudança, zero PATCH. Registrar a janela residual entre a última leitura e a escrita externa.

<a name="a054"></a>
#### A054 · P1 · Uma resposta perdida pode repetir o PATCH sobre um pedido já alterado

**Prova em código** · Mover · `lib/fiscal/bling-api.js:148–177,248–255`.

O mesmo mecanismo de até seis tentativas atende GET e PATCH. Se o primeiro PATCH for aplicado e a conexão cair, a repetição ocorre sem reler o pedido. Uma mudança posterior para Cancelado ou Despachado pode ser sobrescrita. Também se repetem recusas definitivas como 400.

**Teste** Fazer o primeiro PATCH mudar a situação e perder a resposta. Antes da segunda tentativa, simular cancelamento. Contar PATCHs e leituras intermediárias.

**Correção e aceite** Reconciliar a situação antes de repetir escrita ambígua, encerrar se o alvo já foi atingido e parar se o pedido saiu da origem. Um único PATCH no teste, sem repetição automática de recusa definitiva.

<a name="a055"></a>
#### A055 · P1 · O F2 dá o movimento por concluído antes de conferir se foi aplicado

**Reproduzido** · Mover · `lib/fiscal/fluxos-pedidos.js:361–362,406–409`, `girassol/fluxos.js:339–340,401–404`, `lib/fiscal/bling-api.js:360–365`.

O F1 já conhece o caso de sucesso HTTP sem mudança real. O F2 marca o pedido como feito no dia assim que o PATCH retorna. Se continuar em Aguardando, a marca impede a recuperação nas rodadas seguintes.

**Teste** Duas rodadas do F2 compartilhado, uma etiqueta disponível e um PATCH aceito sem mudar a situação. A segunda rodada pulou o pedido. Houve só uma consulta de detalhe ao todo.

**Correção e aceite** Conferir a transição, distinguir aceito de confirmado e reabrir com espera e teto por empresa se reaparecer pendente. Controlar também a situação que mudou legitimamente.

<a name="a056"></a>
#### A056 · P1 · Quarenta pedidos de outros canais podem ocupar todo o F1 repetidamente

**Reproduzido** · Mover · `lib/fiscal/fluxos-pedidos.js:185–198,225–230`, `girassol/fluxos.js:167–169,201–205,225–238`.

O lote é cortado antes da filtragem por loja. Pedidos ignorados continuam à frente enquanto permanecerem em Atendido. Na Girassol esse efeito também alcança vários casos já resolvidos, como rastreio existente.

**Teste** Listei um pedido ML mais antigo e quarenta novos de outro canal, em duas rodadas. Ambas processaram quarenta ignorados. Nenhum detalhe do ML foi lido.

**Correção e aceite** Filtrar lojas antes do teto e distribuir as rechecagens em rodízio. Com lista estável, todo elegível ganha vez, inclusive quando os primeiros persistem sem solução.

<a name="a057"></a>
#### A057 · P2 · O teto de páginas corta pedidos antes do rodízio

**Prova em código** · Mover · `lib/fiscal/bling-api.js:123–125,191–225,303–325`, `lib/fiscal/fluxos-pedidos.js:323–338`, `lib/fiscal/nfe-ml-fluxo.js:137–150`.

Nos padrões, só chegam aos ordenadores até 500 registros brutos de pedidos ou 800 notas. Com filtro de situação ignorado, até pedidos de outras situações consomem a janela. O F3 avisa no log e os pedidos retornam sem sinal de truncamento.

**Teste** Simular quinhentos registros de outras situações e o primeiro elegível na página seis. Repetir com a primeira nota desejada na página nove. Nenhum rodízio interno alcança o registro seguinte.

**Correção e aceite** Manter orçamento por rodada, cursor ou fatias de data, sinal de cobertura incompleta e retomada até fechar. Não elevar indefinidamente o teto no expediente.

<a name="a058"></a>
#### A058 · P1 · A geração de NF aceita pedido com itens desconhecidos

**Reproduzido** · Mover · `lib/fiscal/fluxos-pedidos.js:125–141,363–366,398`, `lib/fiscal/lixas-a-combinar.js:22–30`, `girassol/fluxos.js:64–81`.

Um detalhe parcial com situação, porém sem itens, vira lista vazia. A verificação conclui que não há lixa a combinar. A mesma regra aceita linha sem código identificável. A geração pode ocorrer antes de acertar o grão com o comprador.

**Teste** Simulei `invoice_pending` com detalhe sem itens, catálogo legível, espera zerada e duas rodadas. A segunda pediu geração de NF.

**Correção e aceite** Exigir coleção não vazia com SKU identificável em cada item e evidência suficiente da situação fiscal. Ausência de itens ou linha ilegível adia a operação. SKU comum confirmado mantém a geração.

<a name="a059"></a>
#### A059 · P1 · Reiniciar o processo apaga a espera de seis horas de uma geração ambígua

**Reproduzido** · Mover · `lib/fiscal/fluxos-pedidos.js:104–113,134–143`, `girassol/fluxos.js:48–53,73–82`, `lib/fiscal/bling-api.js:263–275,292–295`.

O cliente protege a tentativa isolada, mas o bloqueio do pedido fica em memória e só nasce depois do retorno. Se a NF já tiver sido criada e ainda não aparecer no pedido, outra instância volta a pedir a geração após a espera inicial, normalmente trinta minutos.

**Teste** Com espera inicial zerada e resposta ambígua, recriei a fábrica entre dois pares de ciclos. Houve duas solicitações no mesmo intervalo de seis horas. A criação de duas notas reais depende da resposta do Bling.

**Correção e aceite** Registrar intenção durável por empresa e pedido antes da escrita e conciliar a dúvida depois de reiniciar. Simular queda antes e depois da resposta e manter uma só solicitação enquanto o resultado continuar incerto.

### Mover · Correção de notas e transmissão à SEFAZ

<a name="a060"></a>
#### A060 · P1 · O cron transmite até o rascunho de teste que a tela bloqueia

**Reproduzido** · Mover · `lib/checkout/rota-nf-conserto.js:154–163,186–193,215–220`, `lib/fiscal/nf-fluxos.js:197–215,227–240,340–354`, `good/index.js:20–24`.

O conserto de endereço permite criar uma nota pendente de teste para venda já enviada. A rota de emissão respeita a marca de teste. O Corrigir-NFs varre as pendentes de toda a empresa sem consultar o registro dos consertos. Passados cinco minutos, até uma venda encerrada pode ganhar uma solicitação de transmissão dessa nota. Uma nota de substituição comum também pode avançar antes da conferência exigida pela tela.

**Teste** Criei um rascunho com a rota real, venda simulada já enviada e teste habilitado. A emissão manual do conserto devolveu `nota_de_teste`. Entreguei o mesmo rascunho pendente com seis minutos de idade à rotina de correção e observei uma chamada a `enviarNF`. O teste existente em `scripts/teste-nf-conserto-enviar.js:105–106` cobre a rota isolada.

**Correção e aceite** Compartilhar o registro por empresa com todo caminho de transmissão. Excluir testes e reservar as substituições para a conferência específica. Se o registro estiver ilegível ou a criação estiver incerta, indicar intervenção. Zero envio de teste por cron e reenvio, inclusive após reinício.

<a name="a061"></a>
#### A061 · P1 · O F3 pode apagar o aviso da recusada sem criar a tarefa para cancelar a nota original

**Reproduzido** · Mover · `lib/fiscal/nfe-ml-fluxo.js:196–205,293–299`, `lib/checkout/rota-nf-conserto.js:271–291`, `lib/checkout/rota-nf-conserto-antigas.js:5–15,47–48`.

Se a substituta for autorizada e o F3 a enviar primeiro, ele retira o aviso da antiga por pedido. Apenas a rota específica anota `no_ml_em`, obrigatório para a antiga aparecer em cancelar ou devolver. Se o operador fechar a tela antes da entrega ao ML, a venda pode ficar com dois documentos autorizados e nenhum lembrete. A própria rota também retira o aviso quando a gravação de aceite falha.

**Teste** Preparei registro de substituta criada, de produção simulada, e recusa por CEP. Antes do F3 havia um aviso. Com aceite simulado da substituta pelo ML, ficaram zero avisos, campo de aceite ausente e zero notas na rota de antigas.

**Correção e aceite** Centralizar o aceite pelo ID da substituta em todos os caminhos e gravá-lo antes de resolver a recusa. Com queda parcial, preservar aviso recuperável. Após sucesso, exatamente uma antiga a tratar, com a regra de 24 horas intacta.

<a name="a062"></a>
#### A062 · P1 · A conferência antes de emitir deixa passar itens e total desconhecidos

**Reproduzido** · Mover · `lib/fiscal/nf-conserto-endereco.js:258–268,273–286`, `lib/checkout/rota-nf-conserto.js:241–251`.

A comparação devolve nulo quando não consegue comparar itens ou valor. A seleção de divergências bloqueia apenas o valor falso. Duas estruturas de loja ou natureza sem ID também podem parecer iguais porque ambos os IDs viram o mesmo texto.

**Teste** Usei uma substituta pendente sem itens e sem total, mesmo endereço, loja e natureza. O fluxo chamou a transmissão e passou a aguardar a SEFAZ.

**Correção e aceite** Exigir resultado positivo em cada comparação obrigatória e IDs válidos nos dois lados. Testar ausência, divergência e igualdade. Somente igualdade completa autoriza o POST.

<a name="a063"></a>
#### A063 · P1 · O número informado para o conserto pode substituir o pedido existente da nota

**Prova em código** · Mover · `lib/checkout/rota-nf-conserto.js:105–115,152–163,271–276`, `lib/fiscal/nf-conserto-endereco.js:174–178,283–288`.

Se o número da venda preenchido manualmente pertencer a outro pedido, ele prevalece sobre o já gravado na nota. O plano incorpora o endereço e a referência dessa outra venda aos itens da primeira. A conferência pergunta se há número, sem comparar as duas identidades.

**Teste** Nota associada à venda A e parâmetro da venda B, mesma loja e entregas diferentes. Inspecionar a referência no plano e no registro. Repetir com dois identificadores válidos de uma mesma compra em pacote.

**Correção e aceite** Usar referência manual quando faltar a original ou quando o ML confirmar equivalência entre ordem e pacote. Divergência sem prova bloqueia criação e envio.

<a name="a064"></a>
#### A064 · P1 · A correção de estado grava a inscrição estadual da UF anterior

**Reproduzido** · Mover · `lib/fiscal/nf-fluxos.js:242–248,262–288,298–315,330–335`.

O código guarda a UF antes de resolver o CEP. Ao corrigir o endereço, a próxima consulta de inscrição ainda usa o estado anterior. Pode alterar tanto a NF quanto o cadastro usado em vendas futuras.

**Teste** Simulei cliente PJ, endereço inicial de SP, CEP resolvido no RJ e busca de inscrição por estado. O resultado foi endereço RJ com inscrição consultada em SP, também enviada ao cadastro.

**Correção e aceite** Ler a UF efetiva após a correção, validar o vínculo da inscrição e conferir a UF do cadastro antes de alterá-lo. Testar também UF inicial ausente e cadastro com endereço diferente.

<a name="a065"></a>
#### A065 · P1 · Corrigir um endereço também substitui intermediador e esvazia parcelas

**Reproduzido** · Mover · `lib/fiscal/nf-bling-api.js:195–203,225–244`, `lib/fiscal/nf-fluxos.js:262–275,330–335`.

A busca de pendentes abrange todos os canais. Ao salvar, o cliente força o intermediador configurado para a empresa e envia parcelas vazias. Uma NF de outro marketplace pode sair da correção com dados fiscais de intermediação trocados.

**Teste** Passei uma NF com intermediador próprio e uma parcela pelo fluxo de correção. Capturei no PUT o intermediador padrão e uma lista de zero parcelas. A alteração definitiva no Bling depende de como a API trata esses campos.

**Correção e aceite** Preservar os campos válidos de origem, mapear intermediador por canal quando necessário e omitir campos alheios à correção conforme o contrato do PUT. Testar duas lojas em uma empresa, venda parcelada e venda sem intermediador.

<a name="a066"></a>
#### A066 · P1 · Inscrição desabilitada é promovida a contribuinte ativo

**Reproduzido** · Mover · `lib/fiscal/nf-bling-api.js:353–373,404–412`, `lib/fiscal/nf-fluxos.js:298–311`.

A consulta prioriza inscrição ativa, mas aceita o primeiro registro da UF quando nenhuma está ativa. A saída informa contribuinte 1 e é guardada como resultado positivo por até sete dias. A segunda fonte deixa de ser consultada.

**Teste** A única inscrição da UF tinha `enabled: false`. O cliente fiscal devolveu seu número com contribuinte 1.

**Correção e aceite** Exigir atividade confirmada para substituir uma inscrição, preservar o registro em caso de dúvida e consultar a outra fonte segundo o orçamento. Inscrição desabilitada sozinha nunca atualiza cadastro nem nota.

<a name="a067"></a>
#### A067 · P2 · Pane na consulta de inscrição vira ausência em cache por um dia

**Reproduzido** · Mover · `lib/fiscal/nf-bling-api.js:52–55,312–320,346–353,387–414`.

Indisponibilidade HTTP, queda de rede e ausência de dados convergem para nulo. A resposta negativa impede outra consulta por 24 horas no padrão, mesmo se o serviço voltar logo depois.

**Teste** Com a segunda fonte desativada, duas buscas da mesma UF e documento fictício após 503 fizeram uma única consulta externa simulada.

**Correção e aceite** Separar ausência comprovada de indisponibilidade. Repetir erro passageiro após intervalo curto e limitado, mantendo o cache longo de consulta conclusiva para proteger os créditos pagos.

<a name="a068"></a>
#### A068 · P1 · A proteção de venda Full já confirmada se perde no reinício

**Reproduzido** · Mover · `lib/fiscal/nf-fluxos.js:47–70,78–94,229–240,416–424`.

A decisão documentada permite seguir quando o ML nunca informou o tipo. O problema é perder o que já foi confirmado. Uma série 1 retida por Full pode voltar à transmissão após reinício se o ML estiver fora. O ML já emite a série 2 desse tipo de venda.

**Teste** Confirmei Full, depois simulei indisponibilidade. Na mesma fábrica houve retenção. Recriando a fábrica e mantendo a consulta indisponível, houve uma solicitação de transmissão.

**Correção e aceite** Persistir a evidência por empresa, NF e venda. Reiniciar com o ML fora mantém a retenção confirmada. Preservar a política do primeiro contato inconclusivo e resolver registros por mudança efetivamente comprovada.

<a name="a069"></a>
#### A069 · P1 · Resposta vazia do ML libera nota com prazo de fabricação confirmado

**Reproduzido** · Mover · `lib/fiscal/ml-api.js:110–116`, `lib/fiscal/classificar-full-ml.js:45–51`, `lib/fiscal/nf-fluxos.js:77–94`.

Um HTTP 200 sem campos válidos produz um objeto com dados nulos. A proteção de disponibilidade exige que o objeto inteiro esteja ausente para conservar a retenção anterior. A venda pode ser faturada antes da liberação planejada pelo dono.

**Teste** Usei o classificador real. Primeiro envio com `manufacturing` ficou retido. Depois, HTTP 200 com objeto vazio na mesma instância produziu uma chamada de transmissão.

**Correção e aceite** Manter retenção até receber estado válido que comprove a liberação. Corpo vazio, ilegível e ausência dos campos mínimos mantêm espera. Liberação positiva permite prosseguir.

<a name="a070"></a>
#### A070 · P1 · Reenvio manual da SEFAZ aceita nota em consulta e situação desconhecida

**Reproduzido** · Mover · `lib/fiscal/nf-fluxos.js:59–60,392–425`, `lib/checkout/rota-nf-conserto.js:295–299`.

A ação manual descarta três números específicos. As demais situações passam para transmissão, inclusive notas aguardando consulta ou processamento. Respostas em texto também escapam às comparações numéricas.

**Teste** A função chamou `enviarNF` com situação 10, nula e autorizada representada pelo texto `5`.

**Correção e aceite** Normalizar as formas válidas e permitir apenas pendente ou rejeitada após as proteções fiscais. Continuar permitindo que a decisão manual dispense a espera de retentativa. Zero transmissão nas três entradas ensaiadas.

<a name="a071"></a>
#### A071 · P1 · A tentativa manual e o cron podem transmitir a mesma nota em sequência

**Reproduzido** · Mover · `lib/fiscal/criar-modulo.js:284–290`, `lib/fiscal/nf-fluxos.js:156–176,343–354,401–424`.

O ID da rota chega como texto. O da lista pode ser número. O mapa de retentativas considera esses valores distintos. A tentativa manual só é anotada após a transmissão e não há exclusão entre chamadas manuais.

**Teste** Enviei manualmente o ID textual e rodei o cron imediatamente com o mesmo ID numérico ainda pendente. Duas solicitações e duas entradas no mapa. Duas chamadas manuais simultâneas também produziram duas solicitações.

**Correção e aceite** Canonizar o ID e reservar uma transmissão por empresa e nota antes do efeito. Conservar a intervenção deliberada depois da conclusão. Uma única solicitação nas duas corridas ensaiadas.

### Mover · F3, filas e alertas fiscais

<a name="a072"></a>
#### A072 · P1 · O F3 tenta entregar XML de nota cancelada

**Reproduzido** · Mover · `lib/fiscal/nfe-ml-fluxo.js:169–197,283–293,353–379`, `lib/fiscal/nf-fluxos.js:419`.

A janela automática filtra a situação na listagem, mas ignora a situação do detalhe. O reenvio manual também usa a existência do XML como autorização. O próprio sistema documenta que até pendentes e rejeitadas podem ter XML local. A fila de espera já faz uma verificação melhor.

**Teste** A listagem simulada devolveu autorizada, o detalhe trouxe cancelada com XML. O automático chamou o envio ao ML e o manual chamou o envio nativo. A aceitação externa de uma nota inválida não foi testada.

**Correção e aceite** Compartilhar a validação da situação atual e vínculo de venda antes de qualquer entrega. Cancelada, rejeitada, pendente, denegada ou inconclusiva não podem gerar envio. Cobrir mudança entre lista e detalhe.

<a name="a073"></a>
#### A073 · P1 · O F3 lê as mesmas sessenta notas e deixa a próxima sem envio

**Reproduzido** · Mover · `lib/fiscal/nfe-ml-fluxo.js:146–152,164–193`.

O corte vem antes da leitura de loja. NFs de outros canais são ignoradas sem marca nem rodízio. Se as sessenta mais recentes forem de outros canais, elas ocupam todo o lote a cada dez minutos. A empresa paga dezenas de consultas por rodada sem alcançar a NF anterior.

**Teste** Com 61 notas e apenas a mais antiga do ML, duas rodadas fizeram 120 leituras de detalhe. A nota do ML recebeu zero consultas.

**Correção e aceite** Rodar a fila por empresa preservando prioridade para novas e vez para antigas, com espera para leituras improdutivas. Confirmar envio da 61ª em até duas rodadas estáveis sem aumentar o teto.

<a name="a074"></a>
#### A074 · P1 · Falha de leitura apaga as filas de vendas e notas adiadas

**Reproduzido** · Mover · `lib/fiscal/f2-adiados.js:21–32`, `lib/fiscal/f3-aguardando-ml.js:24–37,48–52`.

Qualquer erro lendo o arquivo devolve mapa vazio. A gravação atômica seguinte substitui o arquivo íntegro por esse mapa com apenas o novo registro. Vendas fora da janela de busca passam a depender de recuperação manual.

**Teste** Gravei uma pendência em cada fila e injetei erro de leitura EIO ao registrar outra, com escrita funcionando. Nos dois casos a função declarou sucesso e só a segunda permaneceu.

**Correção e aceite** Tratar como primeira instalação apenas arquivo inexistente. Recusar leitura inválida, impedir substituição e expor pendência. Após EIO transitório, nova tentativa conserva as duas entradas.

<a name="a075"></a>
#### A075 · P1 · Detalhe incompleto retira da espera uma venda que saiu da janela

**Reproduzido** · Mover · `lib/fiscal/fluxos-pedidos.js:337–348`, `girassol/fluxos.js:321–326`, `lib/fiscal/bling-api.js:328–336`, `lib/fiscal/nfe-ml-fluxo.js:273–290`.

No F2 basta existir o objeto situação sem um ID válido. A comparação numérica interpreta a situação inválida como diferente de Aguardando. No F3 um HTTP 200 sem dados de NF produz nulo, tratado como desaparecimento definitivo.

**Teste** Cadastrei um pedido e uma nota fora da janela. O detalhe do pedido trouxe situação vazia e o da NF retornou nulo. Os dois arquivos terminaram sem registros.

**Correção e aceite** Exigir prova positiva para remover cada pendência. Resposta parcial preserva o registro e agenda consulta com limite. Cancelamento confirmado continua retirando da fila.

<a name="a076"></a>
#### A076 · P1 · Uma conexão pendurada pode interromper os envios do F3 até o próximo deploy

**Prova em código** · Mover · `lib/fiscal/bling-api.js:148–164,303–317,328–336`, `lib/fiscal/ml-api.js:37–40,119–123,148–174`, `lib/fiscal/nfe-ml-fluxo.js:335–345`.

Listagem, detalhe e XML podem esperar indefinidamente. A trava só é liberada no fim. A proteção documentada contra repetir POST ambíguo continua necessária e pode coexistir com prazo para leituras.

**Teste** Suspender a resposta do detalhe ou do corpo do XML, disparar nova rodada e verificar que ela é pulada. Simular também recebimento do POST pelo ML sem retorno.

**Correção e aceite** Limitar conexão e corpo nas leituras, expor última rodada e isolar a dúvida de entrega por nota. Uma NF lenta não bloqueia as demais nem autoriza reenvio cego.

<a name="a077"></a>
#### A077 · P2 · O prazo da correção de NF termina antes do corpo de erro

**Prova em código** · Mover · `lib/fiscal/nf-bling-api.js:95–119,236–251,258–273,319–321,348–352`, `lib/fiscal/nf-fluxos.js:179–186,382–385`.

O prazo introduzido para leituras cobre o corpo 2xx. Um 500 com cabeçalhos e corpo que nunca termina passa pelo desligamento do relógio antes da leitura. Também há esperas sem prazo nas fontes de inscrição e escritas. A trava fica ocupada.

**Teste** Retornar 500 e iniciar o corpo sem finalizá-lo. Verificar que o contador de prazos não sobe. Rodar o mesmo controle com 200 e com consulta de inscrição pendurada.

**Correção e aceite** Cobrir corpos de erro e consultas auxiliares. Escrita de resultado incerto deve abrir reconciliação. Cada rodada termina com pendência observável e a próxima inicia.

<a name="a078"></a>
#### A078 · P2 · A vigia pode baixar um alerta de consulta sem resposta válida

**Reproduzido** · Mover · `lib/fiscal/nf-bling-api.js:184–192`, `lib/fiscal/situacao-vigia.js:103–111,125–132`.

O retorno sem coleção vira página vazia e a conferência individual diz que a nota saiu da consulta. A vigia também considera resolvida uma nota sem data de emissão, caso possível quando o resultado da Toolbox chega antes da listagem.

**Teste** HTTP 200 com objeto vazio em `nfEstaEmConsulta` devolveu falso. Acrescentar um resultado da Toolbox sem data, depois uma listagem sem a nota, e verificar a baixa indevida.

**Correção e aceite** Retornar indeterminado para página inválida e buscar a data faltante. Conservar alerta até prova de saída ou decisão registrada.

<a name="a079"></a>
#### A079 · P2 · O arquivo das notas travadas ainda pode perder alertas e informar resolução falsa

**Prova em código** · Mover · `lib/nf-travadas.js:41–66,93–98,107–123`, `lib/fiscal/situacao-vigia.js:63–65`.

O registro de recusa permanente regrava o arquivo inteiro diretamente. Uma interrupção pode deixá-lo truncado e a leitura seguinte devolve mapa vazio. A resolução manual devolve sucesso mesmo se a escrita lançar erro. A vigia conta um aviso sem conferir se foi gravado.

**Teste** Injetar disco cheio ao resolver e ao registrar, com outro aviso já guardado. Reiniciar e conferir o retorno e os registros preservados.

**Correção e aceite** Aplicar escrita atômica e leitura estrita em todas as operações. Só confirmar resolução e contar aviso após persistência bem-sucedida.

<a name="a080"></a>
#### A080 · P2 · A empresa montada pelo contrato não recebe fila de recusas isolada nem a vigia

**Prova em código** · Mover · `lib/fiscal/montar-empresa.js:51–54,124–127,139–151`, `lib/fiscal/nfe-ml-fluxo.js:77–78`, `lib/fiscal/criar-modulo.js:28–39`, `good/index.js:31,47–48`.

A fábrica cria o diretório da empresa para outras peças, mas omite o diretório de avisos e os métodos da vigia. Duas empresas futuras usam o mesmo arquivo de recusas na raiz comum e podem substituir registros com o mesmo ID local. As três fachadas atuais já passam os diretórios.

**Teste** Montar duas lojas fictícias sem pasta, registrar recusas com mesmo ID e rodar a vigia. Conferir o destino de cada aviso e se cada vigia consultou sua conta.

**Correção e aceite** Derivar diretório por empresa e passar os métodos de consulta pela fábrica, mantendo a opção explícita de desligar a vigia. O mesmo ID persiste independentemente.

### Mover · ML Full, Magalu Full e cota do Bling

<a name="a081"></a>
#### A081 · P1 · Uma linha nula no Bling basta para oferecer uma NF Full como ausente

**Reproduzido** · Mover · `ml-full.js:361–384,398–406,677–690`.

A lista padrão com exatamente uma linha nula atravessa a validação do conjunto. Como a linha é falsa, não recebe a marca de inconclusiva. Com a lista de canceladas vazia, a rotina pode gravar o XML para importação.

**Teste** Passei à função real `blingTemChave` uma coleção com uma única linha nula, seguida de coleção vazia. Obtive verificação positiva de ausência em duas chamadas.

**Correção e aceite** Validar a estrutura de cada linha. Ausência conclusiva somente com ambas as listas válidas e vazias. Linha nula, sem ID ou falsa fica pendente.

<a name="a082"></a>
#### A082 · P1 · O ML Full pode fechar o período mesmo com XML inválido ou cancelada ainda no ZIP

**Reproduzido** · Mover · `ml-full.js:555–568,573–577,744–763,1126,1214–1229,1294–1301`.

Divergência entre nome e XML, tipo ilegível e falha de quarentena podem entrar somente em anomalias. A série descarta essa lista e conclui o intervalo quando não há notas contadas como não conferidas. A vigia pode avançar e uma cancelada cuja movimentação falhou pode continuar disponível para importar.

**Teste** A função de fechamento real retornou verdadeiro para resultado com uma anomalia e zero não conferidas. Para o teste integrado, falhar a movimentação de uma cancelada já salva e conferir também o conteúdo oferecido para importação.

**Correção e aceite** Propagar anomalias impeditivas ao estado e bloquear a disponibilização de uma cancelada independentemente do sucesso da movimentação física. Só avançar o período após resolver ou registrar exceção acompanhada.

<a name="a083"></a>
#### A083 · P1 · A marca de cancelada ainda válida no Bling pode se perder na gravação

**Prova em código** · Mover · `ml-full.js:723–728,1307–1333,1357–1358`.

A primeira conferência ignora o retorno de falha de `_resolverCancelada`. A função pode mover o XML para resolvidas e só depois falhar ao gravar o alerta persistente. A resposta daquela rodada mostra o problema, mas a próxima pode não ter o arquivo nem o alerta para reconferir.

**Teste** Simular XML em canceladas ausentes, Bling dizendo autorizada e disco cheio só na gravação do aviso. Reiniciar fora da janela e listar as reconciliações.

**Correção e aceite** Persistir a pendência antes de retirar a evidência anterior, verificar o retorno e marcar o período incompleto em erro. A venda continua localizável até confirmação de cancelamento.

<a name="a084"></a>
#### A084 · P2 · O teto das notas salvas pode impedir para sempre a revisão das canceladas antigas

**Prova em código** · Mover · `ml-full.js:1015,1230–1233,1338–1355,1364–1392`.

A revisão diária fora da janela percorre sempre os XMLs mais novos primeiro. Canceladas e registros ainda válidos ficam para o fim. Trinta notas normais que continuam ausentes gastam sessenta consultas em duas listas cada e deixam a mesma cauda sem vez.

**Teste** Manter trinta notas ausentes e uma cancelada antiga em disco durante três revisões com teto sessenta. Contar consultas dedicadas à cancelada.

**Correção e aceite** Reservar parte do orçamento para canceladas e manter cursor por empresa também fora da janela. Com conjunto estável, todos recebem vez sem elevar o teto.

<a name="a085"></a>
#### A085 · P2 · A varredura Full e o importador de pedidos usam cota fora do porteiro

**Prova em código** · Mover · `ml-full.js:343–358,1395–1414`, `lib/importar-pedido-ml.js:67–73,184–209`, `index.js:109–130,591–597`, `lib/fiscal/porteiro-fiscal.js:19–49`.

A varredura usa pausa local de 350 ms e até duzentas consultas por trecho. O importador usa chamadas diretas. O horário padrão da vigia é adequado, mas a retomada após deploy pode ocorrer no expediente. Essas chamadas disputam a mesma conta sem informar consumo e 429 ao controle comum.

**Teste** Simular pausa da conta para trabalho de fundo e observar as chamadas diretas durante uma retomada. Repetir com 429 e uma segunda empresa livre.

**Correção e aceite** Passar cada consulta pelo controle da conta com prioridade de fundo, registrar 429 e adiar o trabalho pesado em horário operacional. Preservar os limites próprios e a autonomia das demais empresas.

<a name="a086"></a>
#### A086 · P2 · O ML Full ainda exige código para uma nova empresa

**Prova em código** · Mover · `ml-full.js:48–55,89–96,1398–1402`, `lib/fiscal/montar-empresa.js:55–68`.

A quarta empresa pode ter fiscal montado mas faltar aos dois mapas fixos de acesso a ML e Bling. A vigia diretamente chamada para ela a classifica como desconhecida.

**Teste** Habilitar Full no registro de uma empresa fictícia, selecioná-la na vigia e verificar se o carregamento alcança os dois clientes corretos.

**Correção e aceite** Injetar os clientes por capacidade a partir da configuração ativa, com normalização de apelidos. Preservar o padrão de agendamento só para a empresa escolhida pelo dono.

<a name="a087"></a>
#### A087 · P1 · A Magalu pode marcar como boa uma rodada com ZIP quebrado

**Prova em código** · Mover · `magalu-oauth/index.js:2200–2213,2225–2229,2294–2303,2401–2407`, `lib/magalu-nf-saude.js:19–23`.

Um arquivo truncado que começa por PK passa pela primeira verificação. A contagem pode devolver nulo ou ignorar uma entrada danificada. Mesmo assim o arquivo passa a ser o mais recente, a rodada registra sucesso e o relógio de recuperação é renovado.

**Teste** Devolver ZIP truncado após o prefixo e, separadamente, arquivo com XML íntegro e outro ilegível. Verificar última rodada boa, contagem e arquivo disponível.

**Correção e aceite** Validar o pacote e todas as entradas esperadas antes de promovê-lo. Manter último arquivo íntegro e pendência explícita. Preservar o resultado vazio legítimo documentado pela Magalu.

<a name="a088"></a>
#### A088 · P1 · O recibo de importação da Magalu pode confirmar um lote diferente do enviado

**Prova em código** · Mover · `magalu-oauth/index.js:442–465,2327–2345,2395–2405`, `toolbox-extensao/ct-nf.js:381–388`.

O nome do arquivo tem precisão de minuto. A extensão informa empresa, arquivo, tipo e resumo. O servidor recalcula as notas novas usando o conteúdo atual do arquivo. Se outra execução substituiu o ZIP no mesmo minuto, uma nota que nunca seguiu ao Bling pode ser marcada como importada.

**Teste** Baixar o lote A, concluir outra rodada no mesmo minuto com A e B, registrar a conclusão do primeiro. Conferir se B desaparece da próxima oferta.

**Correção e aceite** Identificar lote imutável e guardar o conjunto exato entregue. A confirmação de A preserva B pendente. Repetir a confirmação de A não modifica a contagem.

<a name="a089"></a>
#### A089 · P2 · Falha ao salvar as importações da Magalu ainda devolve sucesso

**Prova em código** · Mover · `magalu-oauth/index.js:451–465,2313–2335`, `toolbox-extensao/ct-nf.js:383–388`.

Arquivo ausente ou ilegível na confirmação é ignorado. A gravação direta também engole erros e a resposta informa sucesso com os totais em memória. O operador recebe confirmação e o lote reaparece.

**Teste** Injetar falha de escrita na lista persistente de importadas. Conferir resposta, estado após reinício e histórico existente.

**Correção e aceite** Validar as leituras, gravar atomicamente e só acusar sucesso após persistência. A extensão deve distinguir falha de recibo de falha no próprio processamento.

<a name="a090"></a>
#### A090 · P2 · Um download lento de uma empresa pode parar a rotina Magalu de todas

**Prova em código** · Mover · `magalu-oauth/index.js:2258–2264,2294–2299,2398–2403,2483–2492`, `lib/magalu-nf-saude.js:35–39`.

O intervalo máximo comentado soma apenas as esperas entre tentativas. Um corpo que nunca termina não tem prazo explícito nesse caminho. A fila sequencial fica presa na primeira empresa, com uma única trava também bloqueando a recuperação.

**Teste** Suspender o corpo do pacote da primeira empresa e disparar nova rodada e recuperação. A segunda empresa continua sem atendimento enquanto a primeira aguarda.

**Correção e aceite** Aplicar prazo por tentativa e por empresa, incluindo o corpo, registrar falha e prosseguir para a próxima. A recuperação posterior busca só quem ficou atrasado.

<a name="a091"></a>
#### A091 · P2 · O limite diário de tentativas do F1 muda às 21h de São Paulo

**Prova em código** · Mover · `lib/fiscal/fluxos-pedidos.js:60–73,298–302`, `girassol/fluxos.js:140–151`, `lib/fiscal/bling-api.js:360–370`, `girassol/index.js:20–23`.

A memória de pedidos processados e a contagem de novas tentativas usam dia UTC. Ao atingir o teto às 20h59 locais, o mesmo pedido volta a ter orçamento às 21h. A limpeza ligada à virada local não altera a chave que surgiu três horas antes.

**Teste** Fixar relógio em São Paulo, atingir o limite, avançar de 20h59 a 21h01 e depois atravessar meia-noite. A chave atual muda no primeiro salto.

**Correção e aceite** Centralizar o dia operacional em São Paulo para F1 e memória dos fluxos. O pedido respeita o teto até a virada local inclusive no fim do mês. Manter separada a definição de janela de cota externa do Bling.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-margem"></a>
### Mover · Margem, impostos, tarifas e frete

Os ensaios desta seção usaram funções e rotas do serviço com respostas fictícias. Para o painel, executei os trechos do próprio HTML em Node com dependências simuladas. Os valores ilustram diferenças de cálculo. Não medem perdas ocorridas nas lojas.

<a name="a092"></a>
#### A092 · P1 · Voltar ao mesmo período tira as despesas do ML e da Shopee do lucro

**Reproduzido** · Mover · `lib/checkout/painel/dashboard.html:1465–1478`, `lib/checkout/painel/dashboard.html:1594–1606`, `lib/checkout/painel/dashboard.html:1717–1737`, `lib/checkout/painel/dashboard.html:2382–2388`, `lib/checkout/painel/dashboard.html:2429–2442`.

O cache redesenha os detalhes, mas só a resposta de rede troca o período usado no cálculo. Também falta descartar respostas atrasadas do período anterior. Isso afeta Lucro Bruto e Taxas e Fretes.

**Teste** Executei os dois carregadores e leitores em A → B → A. Obtive despesas de R$ 15 + R$ 10, depois R$ 1 + R$ 1 e por fim zero + zero. Uma margem inicial de R$ 100 volta como R$ 100 depois de ter aparecido como R$ 75.

**Correção e aceite** Ler a mesma entrada por período no detalhe e no total. Descartar respostas antigas ao trocar o filtro. Repetir a sequência também com B chegando por último. Em A deve haver sempre R$ 25 de despesas confirmadas.

<a name="a093"></a>
#### A093 · P1 · Indisponibilidade financeira aparece como despesa zero no total

**Prova em código** · Mover · `lib/checkout/painel/dashboard.html:1470–1478`, `lib/checkout/painel/dashboard.html:1599–1606`, `lib/checkout/painel/dashboard.html:1681–1701`, `lib/checkout/painel/dashboard.html:2429–2442`.

Se o faturamento do ML ou o resumo da Shopee falha, o aviso fica na seção inferior. O topo desconta zero pela fonte ausente e pode dizer “histórico completo”. O aviso de margem avalia as linhas da venda e ignora a disponibilidade das despesas do período.

**Teste** Com vendas de margem conhecida, simular 503 em uma fonte de cada vez e abrir o painel antes da resposta. Repetir com fonte habilitada e sem movimento e em empresa que não usa o canal.

**Correção e aceite** Distinguir carregando, falha, ausência de cobertura, zero confirmado e canal inaplicável. Destacar total parcial e fonte pendente nos dois indicadores até a recuperação.

<a name="a094"></a>
#### A094 · P1 · Frete da Magalu entra no pedido e some do total

**Reproduzido** · Mover · `lib/checkout/vendas-dia.js:526–552`, `lib/checkout/painel/dashboard.html:2243–2264`, `lib/checkout/painel/dashboard.html:3129–3132`, `lib/checkout/painel/dashboard.html:3170–3177`.

Quando a coparticipação é provisória, falta o repasse líquido e é preciso descontar o frete estimado. A análise desconta. A soma do período curto procura apenas o frete do ML, Flex ou Bling.

**Teste** Venda R$ 100, imposto R$ 10, custo R$ 40, comissão R$ 10 e coparticipação prevista R$ 8 sem frete no Bling. O topo deu R$ 40 e o detalhe R$ 32.

**Correção e aceite** Compartilhar a decisão do frete efetivo com o cálculo por pedido. Exigir R$ 32 nos dois, marcar estimativa e, quando o repasse já vier líquido, evitar novo desconto.

<a name="a095"></a>
#### A095 · P1 · O frete já pago no repasse da Shopee pode sair duas vezes

**Reproduzido** · Mover · `lib/checkout/vendas-dia.js:129`, `lib/checkout/vendas-dia.js:427–452`, `lib/checkout/painel/dashboard.html:614–627`, `lib/checkout/painel/dashboard.html:2243–2259`, `lib/checkout/painel/dashboard.html:3131–3146`, `lib/checkout/painel/dashboard.html:3173–3177`.

O custo do Bling sobrevive à chegada do extrato fechado. A análise usa esse campo antes do frete do extrato. O topo registra o frete embutido e ainda desconta o do Bling.

**Teste** Venda de R$ 100 com comissão R$ 12 e frete R$ 8, repasse fechado R$ 80. Repeti R$ 8 no frete do Bling. Com R$ 40 de custo e R$ 10 de imposto, os dois cálculos deram R$ 22. O correto é R$ 30.

**Correção e aceite** Priorizar o repasse fechado e separar qualquer serviço externo comprovado, como motoboy. Repetir com e sem o frete importado. A margem deve ser igual e o frete da plataforma deve aparecer uma vez.

<a name="a096"></a>
#### A096 · P2 · Repasse conhecido sem comissão destacada fica fora do topo

**Reproduzido** · Mover · `lib/checkout/painel/dashboard.html:2235–2244`, `lib/checkout/painel/dashboard.html:3148–3154`, `lib/checkout/painel/dashboard.html:3177`.

O topo exige uma tarifa ou percentual antes de verificar o repasse oficial. O detalhe aceita o repasse como fonte suficiente.

**Teste** Com taxa de outro canal configurada, repasse Shopee de R$ 80, imposto de R$ 10 e custo de R$ 40, sem tarifa destacada nem percentual próprio, obtive R$ 0 somado e R$ 30 no pedido.

**Correção e aceite** Avaliar o repasse primeiro. Incluir os R$ 30 quando ele for válido e continuar sinalizando dados faltantes quando não houver base para margem.

<a name="a097"></a>
#### A097 · P1 · TikTok mostra duas margens para a mesma venda

**Reproduzido** · Mover · `lib/checkout/fonte-financeira.js:27–39`, `lib/checkout/historico.js:645–665`, `lib/checkout/historico.js:875–882`, `lib/checkout/historico.js:939–960`, `lib/checkout/historico.js:1005–1028`, `lib/tiktok-completar.js:101–104`.

O histórico estima a tarifa pela semelhança com 12%, mesmo se já houver extrato real. A diferença altera total, canal e dia. Ficam sem ajuste pedido, SKU e estado. A classificação “real” engloba tanto Bling quanto extrato.

**Teste** Uma unidade de R$ 100, custo R$ 40, imposto R$ 10, tarifa R$ 12, frete zero e fontes reais. O agregado deu comissão de R$ 18, margem de R$ 32 e financeiro completo. Pedido, UF e SKU deram margem de R$ 38.

**Correção e aceite** Guardar a origem específica da tarifa. Preservar o extrato comprovado e distribuir qualquer estimativa de forma consistente nos agrupamentos. Provar R$ 38 em todos com extrato e R$ 32 em todos quando a regra provisória for aplicável, com aviso.

<a name="a098"></a>
#### A098 · P2 · Atualização da tarifa do TikTok pode criar margem sem imposto

**Reproduzido** · Mover · `lib/tiktok-completar.js:98–108`, `lib/checkout/historico.js:884–895`, `lib/checkout/historico.js:906–918`.

O reparo de tarifa recalcula a margem assim que há custo e assume imposto zero se o campo estiver nulo. Sem alíquota conhecida, o histórico mantém essa margem gravada, embora exija imposto positivo para reconstruí-la quando nula.

**Teste** Capturei o corpo de atualização com produto R$ 100, custo R$ 40, comissão R$ 15, frete R$ 2 e imposto ausente. O reparo tentou gravar margem R$ 43. A frequência de linhas antigas nessa condição depende da base.

**Correção e aceite** Atualizar as parcelas conhecidas e preservar margem indeterminada quando faltar imposto. Com alíquota válida de 10% sobre R$ 100, exigir R$ 33.

<a name="a099"></a>
#### A099 · P2 · TikTok conta pedido corrigido mesmo se nenhuma linha foi gravada

**Reproduzido** · Mover · `lib/tiktok-completar.js:105–127`, `lib/checkout/noturna-empresa.js:299–303`, `lib/checkout/fabrica-rotas-painel.js:2147–2153`.

O contador de pedidos e a diferença de tarifa avançam independentemente do resultado das gravações. A madrugada confere falhas separadamente, mas os números retornados ao operador divergem.

**Teste** Simulei falha na única atualização de R$ 12 para R$ 15. Retornou sucesso, uma falha, zero linhas alteradas, um pedido corrigido e R$ 3 reconhecidos.

**Correção e aceite** Contar só alterações confirmadas no resultado efetivo e separar simulação, falha parcial e sucesso. Com duas linhas e falha na segunda, reprocessar e fechar a soma sem repetir o valor já reconhecido.

<a name="a100"></a>
#### A100 · P2 · Itens do TikTok podem ser pulados ou repetidos na virada de página

**Prova em código** · Mover · `lib/tiktok-completar.js:34–55`, `lib/tiktok-completar.js:58–66`, `lib/tiktok-completar.js:87–108`.

O reparo pagina por posição ordenando apenas por número da loja. Dois itens do mesmo pedido empatam nesse campo. Se o banco inverter o empate entre consultas, o mesmo ID pode receber dois rateios e o irmão ficar intacto.

**Teste** Colocar os itens A e B nas posições 1.000 e 1.001. Responder à primeira página com A no fim e à seguinte com A no começo, trocando apenas o empate. Conferir IDs dos ajustes.

**Correção e aceite** Desempatar por ID imutável, controlar duplicatas e interromper se o conjunto mudar durante a leitura. Exigir uma atualização por item e a soma exata da tarifa.

### Mover · Shopee financeira e publicidade

<a name="a101"></a>
#### A101 · P1 · O coletor de devoluções pede um formato e o serviço envia outro

**Reproduzido** · Mover e Shopee · `lib/shopee-devolucoes.js:33–45`, `lib/checkout/shopee-empresa.js:100–113`, `lib/checkout/noturna-empresa.js:264–273`. No repositório Shopee, `server.js:442–453`, `server.js:1196–1200`, `server.js:1336–1338`, `server.js:1396–1404`.

O Mover envia janela e página sem selecionar o formato bruto. A rota padrão da Shopee usa outra janela e devolve a lista em `devolucoes`. O coletor espera `resposta.response.return`. Assim, uma lista com dados vira “sem resposta”. A madrugada já acusa a falha, mas a lista local não avança.

**Teste** Executei o coletor de 45 dias com uma devolução por resposta no formato padrão do serviço. Deu três janelas, zero vistas e erro na página inicial. A carteira tem rota própria e pode continuar atualizando.

**Correção e aceite** Solicitar explicitamente o contrato bruto paginado que fornece os campos financeiros, preservando o formato padrão usado pelo serviço de Devoluções. Testar as duas interfaces juntas, a base da paginação, segunda página e repetição da coleta. Uma devolução precisa virar um registro com valor, itens e motivo.

<a name="a102"></a>
#### A102 · P1 · A Shopee pode gravar o consumo de anúncios de uma loja no histórico de outra

**Prova em código** · Mover · `lib/checkout/shopee-empresa.js:100–113`, `lib/checkout/shopee-empresa.js:667–681`, `lib/shopee-ads.js:23–28`, `lib/shopee-ads.js:40–42`, `lib/shopee-ads.js:61–76`.

A opção de consultar outra loja foi documentada para inspeção. A coleta de Ads também a aceita, porém grava no diretório da empresa de origem, por dia, sem distinguir loja. Uma atualização manual com empresa divergente substitui o consumo usado em ROAS e ACOS.

**Teste** Em ambiente local com duas lojas simuladas, configurar consumos de R$ 20 e R$ 90 no mesmo dia e fornecer uma seleção de loja incompatível ao coletor da primeira. Comparar os arquivos antes e depois.

**Correção e aceite** Nas operações que gravam, derivar a loja da configuração da empresa e rejeitar divergência, como já ocorre na conciliação. Manter a consulta comparativa separada. Cada histórico deve conservar seu valor.

<a name="a103"></a>
#### A103 · P1 · Débito noturno da Shopee muda de mês e de ano no painel

**Reproduzido** · Mover · `lib/checkout/shopee-empresa.js:147–150`, `lib/checkout/shopee-empresa.js:221–230`, `lib/checkout/shopee-empresa.js:265–277`, `lib/checkout/painel/dashboard.html:1329–1335`, `lib/checkout/painel/dashboard.html:1726–1737`.

As datas escolhidas em São Paulo são convertidas para meia-noite UTC no resumo da carteira e das devoluções. A faixa das 21h às 23h59 muda para o dia seguinte.

**Teste** Simulei débito de R$ 10 às 22h de 31/12 em Brasília. O resumo deu zero em 31/12 e R$ 10 em 01/01. O lucro do período desconta a carteira conforme esse recorte.

**Correção e aceite** Compartilhar o intervalo de São Paulo, do início local até o início seguinte exclusivo, inclusive na conciliação. Testar 20h59, 21h, 23h59 e 00h. O débito deve sair uma única vez no mês correto.

<a name="a104"></a>
#### A104 · P2 · A coleta deixa 59 segundos sem consulta entre janelas

**Reproduzido** · Mover e Shopee · `lib/shopee-devolucoes.js:33–37`, `lib/shopee-devolucoes.js:81–85`. No repositório Shopee, `server.js:374–382`.

A janela mais recente começa 60 segundos depois do fim da anterior. Mesmo contando as duas extremidades, há 59 segundos sem cobertura. Outra rodada sobreposta pode recuperar o evento depois.

**Teste** Capturei os limites do coletor de carteira de 30 dias. A diferença foi 60 segundos. Colocar uma transação no segundo 30 da lacuna e repetir a consulta.

**Correção e aceite** Avançar a partir do limite já lido, sem buracos, mantendo a janela máxima e a deduplicação. Cobrir também o primeiro minuto da janela mais antiga.

<a name="a105"></a>
#### A105 · P2 · O limite de páginas da Shopee vira confirmação de cobertura

**Reproduzido** · Mover · `lib/shopee-devolucoes.js:36–40`, `lib/shopee-devolucoes.js:64–71`, `lib/shopee-devolucoes.js:84–112`, `lib/shopee-conciliar.js:38–45`.

A carteira para após 40 páginas por janela sem verificar o fim. A coleta de devoluções, quando recebe o formato esperado, também para na 20ª mesmo com continuação. A marca de sucesso da carteira avança e é usada na conciliação.

**Teste** Fiz a carteira devolver uma lista não vazia em cada chamada. Após 80 respostas em duas janelas, o resultado veio sem erro e marcou sucesso. Repetir com 4.001 transações por janela e 50 devoluções por página com continuação.

**Correção e aceite** Detectar página adicional ou dividir o intervalo ao atingir o teto. Exigir sinal explícito de cobertura parcial e preservar a última confirmação até ler tudo.

<a name="a106"></a>
#### A106 · P2 · Uma devolução cancelada absorve parte do custo de outra

**Reproduzido** · Mover · `lib/checkout/shopee-empresa.js:191–218`, `lib/checkout/shopee-empresa.js:221–249`.

O rateio de débitos sem referência específica usa todas as solicitações do pedido. Só depois a soma exclui as canceladas. Uma parte do débito fica sem destino. Há ainda arredondamento independente de todas as frações.

**Teste** Um pedido com uma devolução aceita, outra cancelada e débito de R$ 10 sem identificação da devolução. A carteira registrou R$ 10. A devolução aceita e o SKU ficaram com R$ 5. Repetir com três aceitas e dividir R$ 10.

**Correção e aceite** Determinar os destinos elegíveis antes do rateio e atribuir a sobra de centavos. Marcar valor sem vínculo quando não houver prova. O total distribuído mais o pendente deve fechar com o débito.

<a name="a107"></a>
#### A107 · P2 · Resposta incompleta apaga gasto de Shopee Ads já conhecido

**Reproduzido** · Mover · `lib/shopee-ads.js:22–23`, `lib/shopee-ads.js:57–76`, `lib/shopee-ads.js:93–100`, `lib/checkout/render-despesas-shopee.js:33–38`.

O coletor aceita uma linha com data e sem despesa válida. Ao regravar o dia, converte ausência em zero e altera a relação entre consumo e vendas atribuídas.

**Teste** Parti de R$ 30 conhecidos e simulei nova leitura com despesa nula e vendas atribuídas de R$ 120. A coleta saiu boa e o resumo devolveu consumo zero e ACOS zero.

**Correção e aceite** Separar zero confirmado, campo ausente e dia sem leitura. Manter o último dado válido identificado como antigo e sinalizar a cobertura das métricas. Preservar a decisão de exibir consumo de crédito separado do desembolso.

<a name="a108"></a>
#### A108 · P2 · Ads pagos no repasse ficam limitados a uma semana

**Prova em código** · Mover · `lib/checkout/vendas-dia.js:454–462`, `lib/checkout/vendas-dia.js:560–564`, `lib/checkout/shopee-empresa.js:286–301`, `lib/checkout/shopee-empresa.js:331–339`.

O resumo lê o arquivo de vendas do dia, descrito ali como tendo cerca de 60 dias. O produtor elimina registros anteriores aos seis dias que antecedem hoje. Um relatório de 30 dias pode retornar zero em `ads_pago_no_repasse` apesar de descontos no começo do mês.

**Teste** Simular desconto de R$ 20 há oito dias e nenhum mais recente. Rodar a poda e consultar 30 dias. Conferir o valor e a ausência de indicação de cobertura dessa parcela na resposta.

**Correção e aceite** Armazenar o dado por pedido em histórico apropriado ou restringir o indicador às datas comprovadas. Manter o desconto fora da soma adicional quando já estiver embutido no repasse.

### Mover · Devoluções do Mercado Livre

<a name="a109"></a>
#### A109 · P2 · R13 ainda deixa retorno em trânsito com estado antigo

**Reproduzido** · Mover · `lib/ml-devolucoes.js:194–200`, `lib/ml-devolucoes.js:224–245`, `lib/ml-devolucoes.js:267–270`, `lib/ml-devolucoes.js:404–411`.

O caso de R$ 100 retidos seguido de cancelamento ficou corrigido. A fila ainda depende de mudança na reclamação, reclamação aberta vista durante a coleta ou retenção de dinheiro. Com a reclamação encerrada, o retorno físico pode continuar aberto sem atender a nenhum desses critérios.

**Teste** Reproduzi a liberação dos R$ 100. Em outro ciclo, fechei a reclamação com retorno em trânsito e dinheiro já reembolsado. Mudei apenas o retorno de `shipped` para `delivered`. A consulta seguinte não buscou o detalhe e o resumo manteve `shipped`.

**Correção e aceite** Incluir estados físicos não terminais no rodízio com limite de lote. Atualizar o retorno mesmo quando o cabeçalho fica estável. Parar ao confirmar o desfecho físico e financeiro.

<a name="a110"></a>
#### A110 · P2 · R14 atribui preço de outra variação à devolução

**Reproduzido** · Mover · `lib/ml-devolucoes.js:69–80`, `lib/ml-devolucoes.js:85–104`.

A regra do pedido com um só item é aplicada antes de confrontar a variação informada no retorno sem anúncio. O resultado combina a variação de uma peça com SKU e preço de outra.

**Teste** Pedido com uma unidade da variação 1 a R$ 100. Retorno sem anúncio, variação 9 e quantidade 1. A função atribuiu o SKU da variação 1 e R$ 100 ao retorno da 9.

**Correção e aceite** Exigir compatibilidade de todos os identificadores disponíveis. Em conflito, manter identificação pendente e valor ausente. Reavaliar registros já materializados nessa condição. Com variação coincidente, preservar os R$ 100.

<a name="a111"></a>
#### A111 · P2 · R15 transforma quantidade desconhecida em zero no ranking

**Reproduzido** · Mover · `lib/ml-devolucoes.js:417–430`, `lib/ml-devolucoes.js:455–467`, `lib/checkout/painel-devolucoes-ml.js:85–103`.

O aviso geral de devolução sem valor já existe. A linha individual nasce com quantidade e valor zero mesmo se o único registro do SKU não tiver esses dados. O painel ainda calcula participação de 0%.

**Teste** Simulei SKU identificado com quantidade e valor nulos. O resumo por SKU devolveu zero nas duas colunas. Testar também o mesmo SKU com uma linha conhecida e outra desconhecida e uma ocorrência fora dos dez primeiros.

**Correção e aceite** Propagar quantidade e valor pendentes até a tabela e o grupo de demais SKUs. Mostrar traço ou subtotal parcial e suspender a porcentagem inconclusiva.

<a name="a112"></a>
#### A112 · P2 · R15 associa a soma de itens diferentes ao primeiro SKU em “maiores”

**Prova em código** · Mover · `lib/ml-devolucoes.js:316–323`, `lib/ml-devolucoes.js:431`, `lib/ml-devolucoes.js:448–451`, `lib/ml-devolucoes.js:468`.

O coletor soma as quantidades de todas as linhas e grava o primeiro SKU. A lista de maiores devoluções publica essa combinação. O cálculo por item do total principal já está separado.

**Teste** Devolver uma unidade de A e duas de B. Verificar no resumo que a lista descreve A com três unidades.

**Correção e aceite** Identificar devolução com múltiplos produtos e fornecer as quantidades por item. Inverter a ordem das linhas deve preservar a descrição e os totais por SKU.

<a name="a113"></a>
#### A113 · P2 · R15 impede recarregar o período depois de uma coleta

**Prova em código** · Mover · `lib/checkout/painel-devolucoes-ml.js:142–165`, `lib/checkout/painel-devolucoes-ml.js:172–181`.

O botão manual segue o mesmo retorno imediato do cache por intervalo. Uma atualização da madrugada ou uma correção feita no servidor permanece invisível na aba aberta.

**Teste** Abrir o resumo com um retorno retido, atualizar o servidor simulado para cancelado e clicar em carregar sem trocar datas. Contar as chamadas. O clique apenas redesenha o dado anterior.

**Correção e aceite** Ignorar o cache no clique explícito e expirar consultas automáticas. Preservar a proteção contra resposta fora de ordem. O mesmo filtro deve passar a mostrar o cancelamento.

<a name="a114"></a>
#### A114 · P1 · Resposta vazia do ML pode apagar a retenção e interromper a revisão

**Reproduzido** · Mover · `lib/ml-devolucoes.js:181–185`, `lib/ml-devolucoes.js:263–271`, `lib/ml-devolucoes.js:313–326`, `lib/ml-devolucoes.js:349–358`.

Um HTTP 200 com objeto vazio passa na validação da busca e do retorno. Na busca, significa fim de lista. No detalhe, apaga os estados físico e financeiro, recria os itens pelo pedido e remove a marca de reconsulta.

**Teste** Simulei objeto vazio na busca e obtive sucesso com zero vistas. Depois, com R$ 100 retidos, encerrei a reclamação e devolvi objeto vazio no detalhe. A coleta indicou sucesso e retirou a retenção. Ao devolver cancelamento válido na rodada seguinte, o coletor nem consultou o detalhe e manteve R$ 100 no total.

**Correção e aceite** Validar o formato de cada resposta antes de substituir o último detalhe confiável. Ausência de lista ou de dados mínimos de estado deve reprovar a coleta, preservar o registro e garantir nova tentativa. Manter os tratamentos específicos de 404 documentados.

<a name="a115"></a>
#### A115 · P2 · O último segundo da data final aparece só em parte

**Reproduzido** · Mover · `lib/ml-devolucoes.js:384–387`, `lib/ml-devolucoes.js:395–402`.

A fronteira final é 23h59min59s exatos. Qualquer fração posterior desse segundo fica fora tanto do próprio dia como do dia seguinte.

**Teste** Uma devolução às 23h59min59,500s de Brasília retornou quantidade zero no próprio dia.

**Correção e aceite** Usar meia-noite seguinte exclusiva. Testar milissegundos 000, 500 e 999, além da meia-noite, exigindo uma única aparição em dias consecutivos.

<a name="a116"></a>
#### A116 · P2 · A coleta manual pode sobrescrever o trabalho da madrugada

**Prova em código** · Mover · `lib/checkout/noturna-empresa.js:250–253`, `lib/checkout/noturna-empresa.js:663`, `lib/checkout/rotas-painel-ml.js:50–61`, `lib/ml-devolucoes.js:127–136`, `lib/ml-devolucoes.js:242–247`, `lib/ml-devolucoes.js:344–357`.

As duas entradas leem o arquivo inteiro antes das chamadas externas e gravam sua cópia no fim. Uma consulta curta iniciada antes pode terminar depois de outra que encontrou novos casos ou resolveu pendências. A última gravação substitui a primeira, mesmo que a troca do arquivo seja atômica.

**Teste** Pausar a primeira consulta com uma devolução na memória. Concluir a segunda com duas e liberar a primeira. Conferir o arquivo e a data de sucesso.

**Correção e aceite** Serializar por empresa ou reconciliar alterações por registro e versão antes de gravar. Preservar os dois casos e o detalhe mais recente, mantendo independência entre empresas.

### Mover · Previsão, estoque e Plano de Compra

<a name="a117"></a>
#### A117 · P1 · O Plano de Compra pode enviar o produto errado ao Bling

**Reproduzido** · Mover · `lib/checkout/plano-compra-saldos.js:23–26`, `lib/checkout/plano-compra-saldos.js:50–73`, `lib/checkout/fabrica-rotas-painel.js:184–193`, `lib/checkout/compras-lancar.js:168–175`, `lib/checkout/compras-lancar.js:231–241`.

A busca pelo código do produto aceita o primeiro resultado sem conferir o código devolvido. Guarda esse ID sob o SKU solicitado por até 30 dias. O lançamento usa o ID guardado e o custo do SKU solicitado.

**Teste** Simulei a busca de A devolvendo B. O saldo de B, 42 unidades, apareceu em A. Ao solicitar quatro unidades de A, capturei o ID de B no corpo enviado ao Bling simulado. Não medi com que frequência o filtro externo diverge.

**Correção e aceite** Validar código e identidade do produto no cadastro e antes do lançamento. Revalidar entradas antigas sem prova. Retorno divergente, ambíguo ou sem identificação deve deixar saldo pendente e impedir o envio daquele pedido.

<a name="a118"></a>
#### A118 · P1 · Reinício esquece que o pedido de compra já foi criado

**Reproduzido** · Mover · `lib/checkout/compras-lancar.js:37–51`, `lib/checkout/compras-lancar.js:184–225`, `lib/checkout/compras-lancar.js:231–268`, `lib/checkout/fabrica-rotas-painel.js:184–193`.

A proteção de seis horas por envio e conteúdo existe apenas em memória. Se a resposta ao navegador se perder e houver reinício, o reenvio pode gerar outra compra antes da conferência.

**Teste** Lancei o mesmo pedido com a mesma identificação duas vezes e recriei a fábrica da empresa para simular reinício. A segunda tentativa foi bloqueada na instância inicial. A nova instância emitiu outro POST. O simulador registrou dois pedidos.

**Correção e aceite** Persistir a intenção antes de enviar, bem como resultado, empresa e conteúdo. Recuperar a pendência após reinício. Com resposta perdida, exigir conciliação e preservar a possibilidade de criar outro pedido igual por decisão explícita.

<a name="a119"></a>
#### A119 · P1 · Trinta dias de vendas viram 31 no Plano de Compra

**Reproduzido** · Mover · `lib/checkout/plano-compra-periodo.js:78–91`, `lib/checkout/fabrica-rotas-painel.js:602–603`, `lib/checkout/fabrica-rotas-painel.js:615–635`, `lib/checkout/fabrica-rotas-painel.js:716–735`, `scripts/teste-plano-compra-periodo.js:29–38`.

A janela automática preservou intencionalmente a regra antiga em UTC. O intervalo inclusivo começa N dias antes de hoje e o cálculo divide por N. Os últimos 30 dias também incluem uma data excedente. Às 21h de Brasília a janela já muda. A correção R16 na previsão de vendas usa outra função.

**Teste** No dia 14/12 ao meio-dia de São Paulo, simulei uma venda diária, saldo e compras em trânsito zerados e horizonte de 274 dias. A opção de 30 dias buscou 14/11 a 14/12 e sugeriu 284 peças. Selecionar 15/11 a 14/12 deu 274. Em base de 60 dias, vendas constantes apareceram como alta de 3%.

**Correção e aceite** Compartilhar o calendário de `lib/checkout/historico.js:101–106`. Atualizar o teste que preserva as datas antigas. Exigir 274 peças e tendência estável nos casos aplicáveis, inclusive às 22h30. Preservar os pesos e o teto conservador do plano.

<a name="a120"></a>
#### A120 · P1 · Risco de ruptura e margem unitária aparecem zerados sem margem conhecida

**Reproduzido** · Mover · `lib/checkout/fabrica-rotas-painel.js:629–635`, `lib/checkout/fabrica-rotas-painel.js:725–739`, `lib/checkout/fabrica-rotas-painel.js:755–768`, `lib/checkout/painel-plano-compra.js:327–330`, `lib/checkout/painel-plano-compra.js:631`, `lib/checkout/painel-plano-compra.js:708–716`.

O plano soma margem nula como zero e divide pelas unidades de todas as vendas. A ordenação por lucro em risco esconde produtos cuja margem não foi apurada. A tela só trata a falta de saldo e a planilha ainda exporta risco zero quando falta o próprio saldo.

**Teste** Simulei vendas diárias com margem nula e saldo zero. A resposta sugeriu comprar 284 unidades, mas informou margem unitária e risco de R$ 0. Repetir com metade das margens conhecidas e saldo indisponível.

**Correção e aceite** Contar unidades com margem conhecida e indicar a cobertura. Sem base suficiente, deixar risco e margem sem valor na tela e na planilha. Tratar o total como parcial e manter a previsão física.

<a name="a121"></a>
#### A121 · P2 · O único produto vendido some das curvas A e A+B

**Reproduzido** · Mover · `lib/checkout/fabrica-rotas-painel.js:643–653`, `lib/checkout/historico.js:1051–1056`, `lib/checkout/painel-plano-compra.js:23–26`, `lib/checkout/painel-plano-compra.js:231`.

O algoritmo soma o faturamento do item antes de classificá-lo. Um SKU que sozinho ultrapassa 95% cai na classe C. A ajuda da tela ainda diz que a classificação usa lucro, embora seja por faturamento.

**Teste** Em um período com um produto e necessidade de reposição, obtive curva C. Filtrar A devolveu lista vazia e investimento total zero.

**Correção e aceite** Definir e documentar como tratar o item que cruza o limite. Recomendo usar a participação acumulada anterior à inclusão do item de receita positiva. Exigir que o líder absoluto entre em A, com o mesmo critério no dashboard e na compra. Corrigir o texto da coluna.

<a name="a122"></a>
#### A122 · P2 · Pedido em trânsito sem situação ou quantidade desaparece da soma

**Reproduzido** · Mover · `lib/checkout/compras-a-caminho.js:41–63`, `lib/checkout/compras-a-caminho.js:110–126`, `lib/checkout/fabrica-rotas-painel.js:733–735`.

O leitor confere a existência da lista de itens, mas trata como encerrado o pedido cujo detalhe veio sem situação. Uma quantidade ilegível também vira zero. A compra sugerida pode incluir novamente mercadoria já encomendada.

**Teste** Simulei pedido aberto na lista e detalhe com 12 peças sem situação. Recebi sucesso, zero pedidos e leitura completa. Repeti com situação aberta e quantidade ilegível. O SKU sumiu da soma.

**Correção e aceite** Validar situação, quantidade pedida e quantidade já recebida antes de declarar cobertura. Preservar os avisos de leitura inconclusiva e diferenciar pedido realmente atendido.

<a name="a123"></a>
#### A123 · P2 · Pedido repetido entre páginas dobra o que está a caminho

**Reproduzido** · Mover · `lib/checkout/compras-a-caminho.js:66–69`, `lib/checkout/compras-a-caminho.js:107–126`.

A relação de pedidos é concatenada por página. Se entrar um pedido novo durante a consulta, um ID pode se repetir na fronteira. O número é deduplicado na descrição, mas a quantidade já foi somada.

**Teste** Entreguei duas ocorrências do mesmo ID de compra de 12 peças. O leitor informou 24 e dois pedidos. Repetir separando as ocorrências entre as páginas 1 e 2.

**Correção e aceite** Deduplicar por empresa e ID antes de ler o detalhe e aplicar o limite. Exigir 12 peças para a repetição e 24 para dois IDs legítimos.

<a name="a124"></a>
#### A124 · P2 · Dois SKUs que representam o mesmo produto podem consumir o mesmo saldo

**Prova em código** · Mover · `lib/checkout/plano-compra-saldos.js:82–104`, `lib/checkout/fabrica-rotas-painel.js:698–700`, `lib/checkout/fabrica-rotas-painel.js:730–736`, `lib/checkout/compras-lancar.js:160–174`.

A consulta em lote aceita explicitamente dois SKUs ligados ao mesmo ID. Atribuir o saldo aos dois serve à consulta individual, mas o plano desconta todo o estoque em cada linha. A proteção contra item repetido no pedido usa apenas o SKU.

**Teste** Com dois códigos históricos do mesmo ID, necessidade de dez em cada linha e saldo único de oito, as linhas sugerem duas peças cada. Se os códigos forem equivalentes, faltam 12.

**Correção e aceite** Consolidar demanda e estoque por identidade comprovada ou sinalizar conflito de cadastro. Exigir um único desconto do saldo e impedir duas linhas inadvertidas do mesmo produto no pedido.

<a name="a125"></a>
#### A125 · P2 · Página lenta do histórico pode manter o Plano de Compra travado

**Prova em código** · Mover · `lib/checkout/fabrica-rotas-painel.js:612–621`, `lib/checkout/fabrica-rotas-painel.js:679–686`, `lib/checkout/plano-compra-periodo.js:110–124`, `lib/checkout/painel-plano-compra.js:580–592`.

A leitura principal e a consulta de última venda aguardam a conexão e o corpo sem prazo próprio. O controle de concorrência limita a quantidade de consultas, mas uma única promessa pendente impede a conclusão do conjunto.

**Teste** Simular página que abre e nunca termina o corpo. Repetir com as vendas disponíveis e uma consulta de última venda parada. Verificar a liberação dos controles.

**Correção e aceite** Aplicar prazo por página e por operação. Falha da leitura principal interrompe o cálculo com aviso. Falha da data opcional deve permitir o restante do plano e manter a data ausente.

<a name="a126"></a>
#### A126 · P2 · O cartão mensal extrapola faturamento de histórico cortado

**Prova em código** · Mover · `lib/checkout/historico.js:833–837`, `lib/checkout/historico.js:1074–1080`, `lib/checkout/painel/dashboard.html:915–930`, `lib/checkout/painel/dashboard.html:2450–2455`.

A previsão do mês usa a soma cronológica de até 60 mil linhas. Mesmo quando a resposta informa corte, divide o faturamento pelo dia atual e projeta o mês inteiro. É um cartão separado da previsão por SKU de R16. Não há medição do volume mensal das lojas.

**Teste** Simular mês com 60.001 itens, concentrando metade da receita no último. A resposta sinaliza corte e o cartão projeta sobre a outra metade.

**Correção e aceite** Confirmar se há linha adicional ao atingir exatamente o limite. Se houver, usar um agregado completo ou informar projeção indisponível. Validar 60.000 e 60.001 itens.

<a name="a127"></a>
#### A127 · P1 · A compra pode ser criada por valor diferente do conferido

**Reproduzido** · Mover · `lib/checkout/painel-plano-compra.js:468–495`, `lib/checkout/fabrica-rotas-painel.js:545–554`, `lib/checkout/compras-lancar.js:157–180`, `lib/checkout/compras-lancar.js:215–218`.

A tela confere se os dados digitados mudaram. O servidor consulta cadastro e custo de novo ao lançar, sem comparar o resultado com o que o comprador aprovou. Uma atualização de custo entre os dois cliques altera o total enviado.

**Teste** Conferi quatro unidades com custo de R$ 10 no módulo real. A prévia deu R$ 40. Alterei só o custo cadastrado para R$ 20 e confirmei os mesmos itens. O simulador recebeu a compra de R$ 80.

**Correção e aceite** Vincular a confirmação à versão dos produtos, quantidades e preços da prévia. Quando houver mudança, devolver nova prévia e pedir conferência antes de transmitir. Incluir o caso em que um custo desaparece.

<a name="a128"></a>
#### A128 · P2 · Reposição do histórico durante o cálculo pode duplicar a demanda

**Prova em código** · Mover · `lib/checkout/fabrica-rotas-painel.js:605–638`, `lib/checkout/backfill-motor.js:879–893`, `sql/historico-troca-segura.sql:97–98`, `sql/historico-troca-segura.sql:110–128`.

A paginação por ID preserva o avanço quando uma linha some. A troca atômica do período apaga e reinsere as vendas com novos IDs. Uma página pode ler a versão antiga e outra, a nova versão das mesmas vendas. O limite de ID crescente continua satisfeito.

**Teste** Fornecer mil linhas na primeira consulta. Antes da próxima, substituir essas mil por cópias com IDs maiores e mais uma venda. A soma passa a incluir 2.001 linhas para 1.001 vendas de uma linha cada.

**Correção e aceite** Detectar troca de período sobreposto durante a leitura ou agregar sobre uma única versão consistente do banco. Repetir a consulta ou avisar indisponibilidade. Manter a troca transacional e exigir 1.001 linhas no resultado definitivo.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-ads"></a>
### Mover · Piloto de Ads, reservas e atribuição

O piloto está em sombra, com a IA desligada. Os casos abaixo medem a qualidade das recomendações e das reservas antes de qualquer autorização de gasto. Nenhuma campanha foi acionada. A fila protegeu a mesma empresa no mesmo processo quando usei duas rodadas com identificadores distintos. Com R$ 10 disponíveis, a primeira reservou R$ 10 e a segunda ficou em zero. Convém preservar esse teste, a gravação por troca de arquivo e a exigência de autorização para o experimento controlado (`lib/ads-gaiola.js:32–38,79–85,110–119`, `docs/GIRASSOL-ADS-PILOTO.md:350–367`).

Nas provas de reserva usei 31/12/2026 ao meio-dia de São Paulo, arquivos temporários, consumo inicial zero e tetos diário e mensal iguais. Assim o restante do mês coincide com o dia do teste.

<a name="a129"></a>
#### A129 · P2 · A empresa do plano pode divergir da empresa da reserva

**Reproduzido** · Mover · `lib/ads-otimizador.js:351–364`, `lib/ads-gaiola.js:119–129,154–163,291–294,307–314`.

O otimizador identifica a empresa no plano. A conferência usa apenas a empresa do chamador e a pasta recebida. A liberação usa o identificador da reserva sem conferir sua titularidade. Um erro de seleção de carteira pode comprometer a verba de outra operação.

**Teste** Entreguei um plano marcado AMB à conferência Girassol. O resultado foi `ACEITA` com R$ 10 reservados para Girassol. Na mesma pasta, a liberação informando AMB devolveu verdadeiro.

**Correção e aceite** Resolver a empresa canônica uma vez, conferir o plano e derivar dela a pasta e a chave da fila. Rejeitar divergências no livro e na liberação antes de gravar. Com o mesmo ID nas duas empresas, cada uma só pode liberar a própria reserva.

<a name="a130"></a>
#### A130 · P2 · Uma liberação atrasada cancela a revisão mais recente da rodada

**Reproduzido** · Mover · `lib/ads-gaiola.js:110–119,163,280–294,299–301,307–314`.

A revisão de uma rodada nomeada substitui a reserva anterior. As duas respostas têm a mesma chave de liberação. O descarte da versão antiga também descarta a nova, mesmo com a fila funcionando.

**Teste** Com teto de R$ 10, enviei simultaneamente A e B com o mesmo ID de rodada e R$ 10 por campanha. Ambas receberam `ACEITA`. Liberar pelo ID devolvido a A removeu a reserva de B e C conseguiu outros R$ 10.

**Correção e aceite** Devolver uma versão imutável por revisão. Reservar, descartar e futuramente aplicar somente a versão vigente. Repetir uma chamada idêntica deve ser idempotente. Descartar A após a revisão de B deve deixar C bloqueada.

<a name="a131"></a>
#### A131 · P2 · Cortes propostos já financiam outras campanhas

**Reproduzido** · Mover · `lib/ads-gaiola.js:24–28,137–138,205–228,254–275`.

O valor mantido usa o menor entre o atual e o proposto. A conferência libera a diferença antes da confirmação do corte, que depende do dono. A conta só fecha se todas as reduções forem aplicadas primeiro.

**Teste** Com teto de R$ 10, A configurada em R$ 10 e B em zero, solicitei pausar A e subir B para R$ 10. Recebi `ACEITA`, `mantido_dia = 0` e reserva de R$ 10. Aplicar apenas B deixaria R$ 20 configurados.

**Correção e aceite** Manter o orçamento vigente até confirmar a redução ou registrar a dependência explícita e conferir novamente antes da expansão. Se A continuar ativa, B deve ficar em zero.

<a name="a132"></a>
#### A132 · P2 · A decisão informa ausência de expansão mesmo com aumento reservado

**Reproduzido** · Mover · `lib/ads-gaiola.js:264–275,289–301`.

Qualquer corte em uma proposta incrementa o contador de expansões barradas. O resumo deixa de distinguir aumento parcial de bloqueio completo. Quem usar apenas o resumo pode descartar o plano e deixar verba presa.

**Teste** Com teto de R$ 15, solicitei R$ 10 → R$ 20. O item voltou como `AUMENTAR` para R$ 15 e reservou R$ 5. A decisão foi `ACEITA_SEM_EXPANSAO`.

**Correção e aceite** Derivar a decisão das ações finais, distinguir aceite parcial e informar os valores solicitados e autorizados. Só usar a decisão sem expansão se nenhum orçamento subir.

<a name="a133"></a>
#### A133 · P2 · Uma proposta incompleta faz a carteira passar com exposição indefinida

**Reproduzido** · Mover · `lib/ads-gaiola.js:49–51,125–138,217–228,257–275,299–301`.

A conferência final pressupõe propostas íntegras. Uma linha sem orçamento proposto contamina as somas com `NaN`. As comparações de excesso e de redução falham e a proposta seguinte conserva o valor integral. O risco aparece ao receber um plano incompleto entre etapas.

**Teste** A tinha R$ 10 atuais e estava sem `ads_dia`. B pediu R$ 20 com teto da empresa de R$ 10. Obtive `ACEITA`, B em R$ 20, valor mantido indefinido e reserva nula.

**Correção e aceite** Validar os valores monetários de cada proposta antes das contas e recusar qualquer plano com totais não finitos. Repetir com orçamento ausente, negativo e inválido. Nenhum caso deve devolver aumento.

<a name="a134"></a>
#### A134 · P2 · Consumos e orçamentos de fora podem contradizer os totais da empresa

**Reproduzido** · Mover · `lib/ads-gaiola.js:143–153,197–203,209–222,254–275`.

A conferência valida números individualmente. Um gasto de campanha maior que o gasto total declarado vira desconto indevido. Na verba externa, a soma atribuída aos agentes pode superar o total computado para a empresa.

**Teste** Com teto de R$ 10 e consumo zero, uma campanha com `gasto_hoje = 20` foi aceita de zero para R$ 20 com reserva de valor zero. Em teste separado, informei R$ 1 fora do piloto, dos quais R$ 9 atribuídos ao Piloto. Com teto do agente de R$ 20, a empresa aceitou mais R$ 9.

**Correção e aceite** Conciliar dados da mesma competência. Exigir que os gastos conhecidos estejam contidos nos totais do agente e da empresa e que a parcela atribuída caiba no orçamento externo. Preservar a possibilidade de verba externa sem agente. Bloquear expansão diante de divergência.

<a name="a135"></a>
#### A135 · P2 · O livro aceita itens incompatíveis com o valor reservado

**Reproduzido** · Mover · `lib/ads-gaiola.js:63–76,169–192,291–294`.

A leitura valida a forma de cada item. Se a lista existir vazia, ignora os totais gravados. Também há assimetria no identificador. A escrita aceita um número que a próxima leitura considera ilegível.

**Teste** Reservei os R$ 10 disponíveis, preservei os totais e simulei perda dos itens com `itens = []`. Outra rodada conseguiu os mesmos R$ 10. Em livro novo, a rodada numérica 123 foi aceita e tornou o livro ilegível na conferência seguinte.

**Correção e aceite** Usar o mesmo validador na escrita e leitura. Conferir identificador, data, totais originais e decomposição por item e agente. Preservar reservas antigas sem lista de itens conforme a regra existente. Uma lista vazia com saldo positivo deve bloquear a expansão.

<a name="a136"></a>
#### A136 · P2 · A atribuição de Ads deixa menos unidades do que pedidos nas vendas restantes

**Reproduzido** · Mover · `lib/ads-otimizador.js:121–125,168–178,217–226,305–312`.

A validação limita as unidades pagas ao total vendido. Falta reservar pelo menos uma unidade para cada pedido restante. Nesse caso, a margem da venda paga é calculada sobre uma divisão impossível.

**Teste** Usei a linha sintética de `scripts/teste-ads-otimizador.js:77–83`, com 60 pedidos, 60 unidades e 30 pedidos atribuídos. Atribuí 50 unidades e R$ 5 mil de R$ 6 mil ao Ads. Sobraram 10 unidades para 30 pedidos. O otimizador recomendou subir de R$ 10 para R$ 18 por dia com código `OK`.

**Correção e aceite** Validar também o saldo de unidades e pedidos fora de Ads na mesma janela. Encaminhar a divisão incoerente para conciliação, sem elevar o orçamento. Cobrir pedidos com múltiplas unidades e atribuição parcial válida.

<a name="a137"></a>
#### A137 · P2 · Data inexistente autoriza verba de lançamento

**Reproduzido** · Mover · `lib/ads-otimizador.js:126–130,201–210,243,297–304`.

A data de autorização passa por uma expressão de formato e comparação textual. Erros de calendário podem estender a autorização presumida.

**Teste** Em 13/12/2026 usei produto sem histórico, orçamento zero, perda máxima de R$ 100, limite de 300 cliques e autorização até `2026-13-40`. O retorno foi `TESTE_AUTORIZADO` e R$ 15 por dia.

**Correção e aceite** Validar ano, mês e dia por calendário antes de comparar com a data de São Paulo. Recusar mês 13 e 29 de fevereiro em ano comum. Preservar o último dia válido da autorização.

### Mover · Vendedor Piloto 01 e agente de preço

Nos cartões usei os cenários fictícios e a função de margem da demonstração em `scripts/fixtures/vendedor-piloto/`, variando as condições indicadas. A rodada de preços também foi local. O modo de execução ainda retorna `SEM_MAOS` em `lib/agente-preco-rodada.js:118–121`.

<a name="a138"></a>
#### A138 · P2 · O cartão pode recomendar manter uma campanha cujo orçamento final caiu a zero

**Reproduzido** · Mover · `lib/vendedor-piloto.js:363–370,400–415,421–427,468–470,487–494`.

O piso pós-Ads ajusta o orçamento após a escolha da estratégia. Só uma das mudanças de estratégia atualiza a manchete. O cálculo de risco ainda pode assumir que nada mudou.

**Teste** No cenário C01, com verba adicional diária zero e piso pós-Ads de 25%, obtive orçamento de R$ 10 → R$ 0, manchete `MANTER_CAMPANHA` e risco zero por “nenhuma mudança”. Com a verba padrão e piso de 17%, o texto recomendou R$ 21,49 e a ação final ficou em R$ 17,60.

**Correção e aceite** Montar texto, estratégia, risco e resumo financeiro depois de todos os cortes. Nos dois testes, todos os campos devem concordar com o orçamento final. Identificar separadamente o plano preliminar do otimizador.

<a name="a139"></a>
#### A139 · P2 · O limite de Ads pode reduzir o piso comercial da empresa

**Reproduzido** · Mover · `lib/vendedor-piloto.js:155–170`, `lib/ads-otimizador.js:138–145,158–161,213–217`.

A configuração define o piso, mas a cópia de todas as propriedades de `ads_limite` pode substituí-lo. O limite completo do otimizador possui campos de piso que não fazem parte do contrato restrito do vendedor.

**Teste** Com piso empresarial de 40%, C01 recebeu `PAUSAR` por falta de folga. Mantive a configuração e acrescentei `margem_pct = 0.10` e `piso_reais = 1` ao limite de Ads. A recomendação passou de pausa para R$ 21,49 por dia, acima dos R$ 10 atuais.

**Correção e aceite** Copiar apenas os campos financeiros previstos e fixar agente e pisos após essa cópia. Caso o limite também ofereça pisos, aplicar os mais restritivos. Em ambos os casos C01 deve ficar sem expansão.

<a name="a140"></a>
#### A140 · P2 · A verba de produto novo ignora o teste que já está em andamento

**Reproduzido** · Mover · `lib/vendedor-piloto.js:69–79,150–152,241–271`, `lib/ads-otimizador.js:201–207`.

O produto classificado como novo é excluído do otimizador e entra diretamente no pedido de verba. Uma campanha já existente pode ultrapassar a condição de parada e ainda receber uma proposta de elevação. O pedido continua sujeito ao dono.

**Teste** No C10 mantive zero vendas e acrescentei uma campanha de R$ 15 por dia com R$ 140 de gasto e 400 cliques. Configurei R$ 150 totais e parada em 300 cliques. Recebi pedido de R$ 20 por dia e risco de R$ 150.

**Correção e aceite** Distinguir primeiro pedido de continuação do mesmo teste. Reconciliar identificação, gasto e cliques acumulados. Com 400 cliques, sinalizar parada. Abaixo do limite de cliques, restam no máximo R$ 10 para esse teste.

<a name="a141"></a>
#### A141 · P2 · A empresa da ficha pode ser substituída pela empresa da rodada

**Reproduzido** · Mover · `lib/agente-preco-rodada.js:74–81,101–115,123–129`, `lib/vendedor-piloto.js:123–135,161–170,489–493`.

As duas entradas validam a empresa da configuração. Falta conferir a origem das observações e fichas. A estratégia de preço recebe a empresa substituída, enquanto a função de margem recebe a observação original. Com SKUs compartilhados, o diário pode registrar na empresa errada uma decisão baseada nos custos da outra.

**Teste** Enviei à rodada Girassol uma observação marcada AMB, com preço de R$ 120, saldo 20 e duas vendas por dia. O diário Girassol registrou uma subida simulada para R$ 123,60 com código `OK`. O vendedor também recomendou aumento de Ads para a ficha C01 marcada AMB.

**Correção e aceite** Vincular a origem de cada lote à empresa canônica no extrator e recusar linhas com identificação divergente antes de medir preço ou margem. Uma linha de outra empresa deve ficar fora das propostas, dos totais e do diário de mudanças dessa empresa.

<a name="a142"></a>
#### A142 · P2 · Falha de margem em um produto interrompe o restante da carteira

**Reproduzido** · Mover · `lib/vendedor-piloto.js:79–80,105–110,130–135,231–233,297–299,317–319`.

A análise prevê um cartão de dados faltantes por produto. As chamadas ao medidor podem lançar exceção. Uma resposta nula para o produto novo também chega à leitura de `mc` sem diagnóstico.

**Teste** Reuni C01 e C10 e simulei falha apenas no medidor de C10. Tanto a exceção quanto o retorno nulo encerraram a carteira sem entregar o cartão de C01.

**Correção e aceite** Tratar falhas por produto e por preço medido. Gerar `FALTAM_DADOS` quando faltar a margem de referência e bloquear somente a ação dependente quando faltar uma medição alternativa. O cartão de C01 deve permanecer disponível.

<a name="a143"></a>
#### A143 · P2 · A promoção pode recomendar um preço superior ao vigente e apresentar perda negativa

**Reproduzido** · Mover · `lib/vendedor-piloto.js:315–329,344–348,375–377,438–442`.

A avaliação aceita qualquer preço promocional positivo que preserve margem. O cálculo de risco pressupõe que a promoção reduz a margem. Um preço de referência incorreto transforma o ganho calculado em perda máxima negativa.

**Teste** Em C07 substituí o preço da oferta por R$ 140, mantendo o preço corrente de R$ 120. O cartão propôs participar e calculou perda máxima mensal de menos R$ 972.

**Correção e aceite** Comparar oferta e preço vigente na mesma base e sinalizar ofertas incoerentes. Separar variação de contribuição de perda potencial. O risco deve ser não negativo ou desconhecido quando depender de elasticidade.

<a name="a144"></a>
#### A144 · P2 · Um anúncio pausado recebe recomendação de participar de promoção

**Reproduzido** · Mover · `lib/vendedor-piloto.js:292–303,315–329,344–348`, `lib/agente-preco-gaiola.js:112–121`.

A conferência de preço verifica o estado do anúncio. A avaliação de promoção só descarta a promoção já ativa e testa margem. Pode assim recomendar uma ação comercial sem confirmar se o anúncio está apto.

**Teste** Em C07 mudei apenas o estado para `paused`. O cartão continuou com `PARTICIPAR_PROMOCAO` e preço de R$ 110. A ausência de confirmação de anúncio ativo deve levar à revisão.

**Correção e aceite** Exigir estado conhecido e elegibilidade para a oferta antes de recomendar participação. Verificar anúncio pausado, estado ausente e anúncio ativo com oferta válida, mantendo a regra específica de margem promocional.

<a name="a145"></a>
#### A145 · P2 · A gaiola de preço aceita margem sem valores

**Reproduzido** · Mover · `lib/agente-preco-gaiola.js:153–170`, `lib/agente-preco-rodada.js:112–119`.

A verificação aceita o indicador de sucesso e o preço de referência do medidor. Quando os campos de margem faltam, a comparação com o piso não acusa insuficiência. A simulação é contada como válida.

**Teste** Para R$ 1.000 → R$ 1.025 com anúncio ativo e histórico vazio, forneci apenas `ok = true` e o preço correto na margem. Recebi decisão `sombra`, código `OK` e as duas margens indefinidas.

**Correção e aceite** Exigir valores finitos em reais e percentual antes de comparar com o piso, inclusive na margem pós-Ads quando exigida. Medição parcial deve adiar a ação e não consumir o limite de mudanças.

<a name="a146"></a>
#### A146 · P2 · O diário considera legíveis mudanças sem data e pode subestimar o teto diário

**Reproduzido** · Mover · `lib/agente-preco-diario.js:72–83,98–107`, `lib/agente-preco-rodada.js:87–90`, `lib/agente-preco-gaiola.js:127–138`.

Qualquer objeto JSON entra na leitura. A ação sem data válida entra no histórico, mas fica fora da contagem diária. A gaiola só percebe a falta quando avalia o mesmo anúncio. Os demais podem usar uma folga que não foi comprovada.

**Teste** No arquivo mensal temporário incluí um objeto vazio, uma lista e uma simulação com anúncio e sem data. O resultado informou zero ilegíveis e zero ações no dia, embora houvesse uma mudança de data desconhecida.

**Correção e aceite** Validar o formato dos registros na leitura. Se uma ação relevante não puder ser datada, marcar a contagem como desconhecida para toda a empresa até conciliação. Preservar o comportamento de mês sem arquivo.

<a name="a147"></a>
#### A147 · P3 · Arredondar a variação antes da comparação deixa passar um centavo acima do teto

**Reproduzido** · Mover · `lib/agente-preco-gaiola.js:102–109,169–170`.

A variação percentual é arredondada para exibição antes de ser comparada ao máximo. Perto do limite, a decisão pode contrariar a configuração.

**Teste** Com máximo de 5%, o movimento de R$ 1.000 para R$ 1.050,01, equivalente a 5,001%, recebeu `OK` e apareceu como 5%.

**Correção e aceite** Comparar a diferença em centavos com a razão máxima permitida. Arredondar somente na apresentação. Aceitar R$ 1.050 exatos e recusar R$ 1.050,01. Cobrir o limite equivalente de baixa.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-operacao"></a>
### Mover · Cota do Bling e diagnóstico

O porteiro separa a reserva diária da operação, conta as permissões por conta canônica e correlaciona os avisos com uma ficha. Os casos abaixo foram isolados com relógio controlado, módulos do checkout e respostas simuladas. A hora real de renovação da cota do provedor e a frequência desses eventos em produção permanecem sem medição.

<a name="a148"></a>
#### A148 · P2 · Fotos e pesos disparados à mão ficam fora da cota de fundo

**Prova em código** · Mover · `lib/checkout/noturna-empresa.js:490–511`, `lib/checkout/fotos-catalogo.js:61`, `lib/galpao-pesos.js:169–175`, `lib/checkout/base-funcoes.js:24–37`, `index.js:38–48`.

As duas rotas com `agora=1` lançam a varredura em segundo plano diretamente. O acesso comum ao Bling só pede vez quando encontra o contexto criado pela agenda. A leitura em lote pode ocupar o horário do galpão mesmo durante pausa da conta e fica de fora do consumo informado por serviço.

**Teste** Com 300 segundos de pausa, o GET simulado fora do contexto saiu imediatamente. Acionar as duas rotas em horário de expediente e comparar permissões, chamadas e estado de execução com os mesmos trabalhos agendados.

**Correção e aceite** Colocar as varreduras manuais na mesma fila de fundo com nome, janela e pausa por conta. Manter o atendimento interativo independente. Uma solicitação aceita durante a pausa deve indicar quando poderá começar.

<a name="a149"></a>
#### A149 · P2 · A permissão pode vencer antes do envio ao Bling

**Reproduzido** · Mover · `lib/checkout/base-funcoes.js:240–251`, `lib/checkout/base-funcoes.js:289–296`, `bling-ritmo.js:145–166`.

O GET e a escrita obtêm a ficha e aguardam uma segunda validação do token. Nesse intervalo outra requisição pode receber 429 ou a janela de contagem pode expirar. A chamada sai sem conferir se a conta ainda está liberada.

**Teste** Na segunda validação de um GET de fundo, simulei um aviso de operação com espera de 300 segundos. O transporte foi acionado com os 300 segundos ainda pendentes. Repetir com validações lentas de duas rotinas e comparar os horários dos envios.

**Correção e aceite** Revalidar a pausa e a validade da ficha imediatamente antes de enviar. Reagendar fichas vencidas com contabilidade única e preservar a última conferência da regra de escrita.

<a name="a150"></a>
#### A150 · P2 · Erros do fundo levam a primeira falha da operação direto à espera máxima

**Reproduzido** · Mover · `bling-ritmo.js:47–53`, `bling-ritmo.js:221–246`, `bling-ritmo.js:249–262`.

Há dois prazos e duas tabelas de espera. O índice da tabela é único por conta. Quatro recusas do fundo elevam a primeira pausa do atendimento de 1 para 15 segundos. No sentido inverso, um sucesso de operação zera também a progressão de erros do fundo.

**Teste** Apliquei 429 de fundo espaçados pelos próprios prazos de 15, 30, 60 e 120 segundos. O primeiro 429 de operação resultou em 15 segundos contra 1 segundo na conta de controle.

**Correção e aceite** Separar a progressão de recuo por classe e registrar a classe na ficha. A pausa da operação continua valendo para as duas classes. Falhas anteriores exclusivas do fundo devem preservar o recuo inicial da operação.

<a name="a151"></a>
#### A151 · P2 · Uma data válida de nova tentativa vira espera curta

**Reproduzido** · Mover · `lib/checkout/base-funcoes.js:54–57`, `bling-ritmo.js:224–232`.

O checkout repassa o cabeçalho `Retry-After` ao porteiro. A conversão com `Number` descarta o formato de data HTTP, admitido para esse cabeçalho. Na condição simulada a leitura volta antes do prazo. Não foi confirmado se o Bling usa esse formato hoje.

**Teste** Enviei uma data HTTP cinco minutos à frente. O porteiro aplicou 15 segundos ao fundo. Comparar com o mesmo prazo em segundos e com uma data inválida.

**Correção e aceite** Converter os dois formatos antes de aplicar os limites de duração. Os dois valores válidos devem produzir a mesma hora de retomada, mantendo o recuo padrão em caso de cabeçalho inválido.

<a name="a152"></a>
#### A152 · P2 · Falha ao salvar uma pausa fica invisível até o reinício

**Reproduzido** · Mover · `bling-ritmo.js:81–101`, `bling-ritmo.js:238–246`, `bling-ritmo.js:265–285`.

Uma falha de gravação ou leitura desaparece do diagnóstico. O processo pode informar que aplicou a pausa e, ao subir de novo, voltar a usar o saldo e os prazos antigos. Isso afeta também avisos cuja persistência é imediata.

**Teste** Induzi erro na escrita do temporário de teste, registrei 429 com pausa de 300 segundos e recarreguei o módulo. A pausa observada caiu de 300 para zero no relógio controlado.

**Correção e aceite** Exibir falha e idade da última gravação íntegra, tentar novamente em prazo limitado e definir uma retomada conservadora do fundo quando houver falha de leitura. Um reinício com gravação pendente deve produzir alerta verificável.

<a name="a153"></a>
#### A153 · P3 · A consulta de cota mistura dois dias na virada

**Reproduzido** · Mover · `bling-ritmo.js:104–119`, `bling-ritmo.js:145–156`, `bling-ritmo.js:265–281`.

A leitura de estado reinicia as contagens por serviço. O total da conta só muda na próxima avaliação de permissão após as pausas. A consulta combina a data e o total de ontem com os serviços de hoje.

**Teste** Autorizei uma chamada às 23h59m59 UTC. Dois segundos depois o estado ainda mostrava o dia anterior com uma chamada e nenhum serviço.

**Correção e aceite** Usar a mesma virada na consulta e na admissão, inclusive durante pausa. Exibir o fuso da contagem. O total e o detalhamento precisam indicar o mesmo período mesmo sem tráfego novo.

### Mover · Encerramento e retomada

<a name="a154"></a>
#### A154 · P1 · O deploy pode sair com uma operação HTTP ainda aberta

**Reproduzido** · Mover · `index.js:646–650`, `lib/encerramento.js:52–71`.

O encerramento solicita o fechamento do servidor e aguarda só as tarefas de fundo. Uma requisição em curso pode ter iniciado uma operação externa e perder a resposta e o registro local quando o processo sair. O diagnóstico ainda informa que tudo terminou.

**Teste** Com fechamento assíncrono pendente e lista de fundo vazia, o simulador registrou a saída em 0 ms e nenhuma espera pelo servidor. Repetir com uma resposta concluída dentro do prazo e outra após o prazo.

**Correção e aceite** Aguardar o término do servidor e das tarefas sob o mesmo prazo global. Registrar requisições pendentes quando o limite expirar. Um fechamento normal deve preservar a resposta em andamento.

<a name="a155"></a>
#### A155 · P2 · Parte das agendas pode disparar durante a parada

**Prova em código** · Mover · `index.js:38–48`, `index.js:125–129`, `index.js:595–598`, `index.js:605–623`, `index.js:648–650`, `lib/encerramento.js:56–65`.

A parada percorre as tarefas cadastradas em `_tarefasCron`. A vigia Full, a retomada sete minutos após subir e a coleta diária do Magalu são disparadas à parte. Seus temporizadores continuam ativos durante a espera e esses disparos escapam da contagem usada para decidir a saída.

**Teste** Manter outra rotina ativa, iniciar a parada um segundo antes dos disparos e avançar o relógio. Verificar se algum trabalho novo começa e se a coleta já iniciada consta do registro final.

**Correção e aceite** Registrar cada temporizador e cron, impedir novos disparos no encerramento e acompanhar a promessa até o fim do trabalho efetivo. A lista de cortes deve incluir os trabalhos ainda incompletos.

<a name="a156"></a>
#### A156 · P1 · A retomada automática do Full pula a AMB ativa

**Reproduzido** · Mover · `lib/empresas.js:60–72`, `lib/empresas.js:89–107`, `ml-full.js:50–54`, `ml-full.js:1430–1449`, `ml-full.js:1484–1496`, `index.js:595–598`.

O cadastro valida `amb` como a empresa `ambtotal`. A retomada compara o nome do gerenciador diretamente com o conjunto de IDs ativos. A vigia diária já resolve essa diferença. A série interrompida continua no disco e o log classifica a empresa ativa como desligada.

**Teste** Com `EMPRESAS=ambtotal`, gerenciador `amb` e período interrompido, a validação de empresa retornou verdadeiro e a retomada devolveu lista vazia com aviso de empresa desativada.

**Correção e aceite** Resolver ambos os lados pelo mesmo contrato usado na vigia. Testar os dois nomes e uma desativação explícita. Retomar uma vez apenas a empresa ativa e preservar o progresso da desligada.

<a name="a157"></a>
#### A157 · P1 · Cancelar a retomada pode devolver sucesso e deixar a série pronta para recomeçar

**Reproduzido** · Mover · `ml-full.js:132–155`, `ml-full.js:1453–1469`, `ml-full.js:1493–1502`.

A função que grava o progresso absorve a falha de disco. O comando de parada confirma o cancelamento da retomada mesmo se o arquivo ainda diz que a série rodava. Em empresa ativa, o próximo disparo poderá consumir cota contra a decisão do operador.

**Teste** Gravei uma série interrompida e impedi a criação do temporário seguinte. O comando devolveu `retomada_cancelada`. A releitura devolveu `interrompida=true` e a data para retomada.

**Correção e aceite** Diferenciar parada solicitada em memória de parada persistida. Em falha, suspender a retomada local, retornar pendência e repetir a gravação. Só confirmar o cancelamento que continua válido após recarga.

### Mover · Cópias offline e prestação de contas da madrugada

<a name="a158"></a>
#### A158 · P1 · A purga apaga uma etiqueta sem conseguir determinar a idade

**Reproduzido** · Mover · `lib/checkout/arquivo-empresa.js:25–32`, `lib/checkout/arquivo-empresa.js:66–75`, `lib/checkout/ciclo-empresa.js:1736–1740`.

Se faltar a data de cache, `Date.parse(0)` no Node usado retorna janeiro de 2000. A purga remove a pasta inteira e a referência do manifesto. O mesmo padrão aparece nos conferidos sincronizados sem data. O ciclo executa a purga inclusive ao final de uma consulta incompleta.

**Teste** Criei uma etiqueta em diretório temporário e uma entrada sem `cacheado_em`. Com retenção de 30 dias, a execução apagou a pasta recém-criada e esvaziou o manifesto. A frequência de registros sem data no ambiente real é desconhecida.

**Correção e aceite** Exigir data válida antes de calcular vencimento. Preservar e sinalizar idade desconhecida. Verificar a remoção no disco antes de excluir a referência. Testar ainda limite exato, data vencida e falha de remoção.

<a name="a159"></a>
#### A159 · P2 · A conferência pode perder a cópia destinada a reimpressão

**Prova em código** · Mover · `lib/checkout/rotas-conferido.js:146–159`, `lib/checkout/arquivo-empresa.js:36–53`.

A fila de finalização já interrompe o fluxo se a gravação falhar. A etapa seguinte, que copia a etiqueta, o pedido e os dados fiscais, registra apenas um log na primeira exceção. A finalização continua sem identificar o arquivo parcial. Depois da saída do cache, a operação pode precisar desses documentos para reimprimir ou reenviar.

**Teste** Permitir a gravação da fila, falhar ao copiar o segundo arquivo e simular retirada da pasta ativa. Consultar os documentos disponíveis para reimpressão e a lista de pendências.

**Correção e aceite** Rastrear documentos realmente presentes na origem, validar a cópia e repetir pendências antes da purga da última via. Manter a conferência já registrada e permitir recuperação sem novo movimento no Bling.

<a name="a160"></a>
#### A160 · P2 · A poda anuncia espaço liberado mesmo quando a remoção inteira falha

**Reproduzido** · Mover · `lib/checkout/limpeza-expedicao.js:53–78`, `lib/checkout/noturna-empresa.js:355–362`.

Os bytes são somados ao selecionar candidatos. Uma recusa do armazenamento mantém essa soma no campo usado como espaço liberado. Uma listagem com JSON inválido também pode encerrar a busca como se estivesse vazia.

**Teste** Com uma imagem antiga de 1 MiB e DELETE 500 simulados, a poda retornou zero apagados, 1 MB e o erro. Em outra execução, a lista ilegível retornou zero apagados e zero MB sem erro.

**Correção e aceite** Separar volume candidato e volume removido confirmado. Com falha total, o segundo deve ser zero. Com página inválida ou remoção parcial, indicar cobertura e pendências.

<a name="a161"></a>
#### A161 · P2 · A madrugada pode concluir todas as etapas apesar das falhas informadas

**Prova em código** · Mover · `lib/checkout/noturna-empresa.js:85–107`, `lib/checkout/noturna-empresa.js:231–236`, `lib/checkout/noturna-empresa.js:355–362`, `lib/checkout/noturna-empresa.js:458–466`.

O classificador considera sucesso todo retorno normal salvo a cadeia iniciada por `PULADO:`. Uma pesca de tarifas com 100% de falhas e uma poda que devolve erro viram texto com estado `ok`. Até a poda delegada à outra empresa entra como executada.

**Teste** Devolver dez falhas em dez tarifas, uma remoção recusada e sucesso nas demais etapas. Conferir o estado de cada etapa e o resumo salvo. Repetir com poda delegada.

**Correção e aceite** Padronizar respostas com estado, quantidades e motivo. Incluir falhas parciais, erros e dispensas no resumo, distinguindo uma delegação prevista. A noite com dez falhas precisa apontar a pesca para revisão.

<a name="a162"></a>
#### A162 · P2 · O histórico da última noite pode desaparecer no reinício

**Prova em código** · Mover · `lib/checkout/noturna-empresa.js:63–79`, `lib/checkout/noturna-empresa.js:85–90`, `lib/checkout/noturna-empresa.js:103–106`.

A cada etapa o processo sobrescreve o único arquivo da última noite. Uma interrupção durante a gravação pode destruir o último estado válido. O erro de leitura na partida segue o caminho do primeiro uso, sem indicar perda de histórico. O marcador de interrupção só funciona com arquivo legível.

**Teste** Preservar uma noite com duas etapas completas e simular uma gravação truncada na terceira. Reiniciar e verificar se é possível identificar a última etapa concluída e a falha de registro.

**Correção e aceite** Gravar em temporário e publicar por troca atômica. Exibir a última gravação válida e eventual falha. Uma interrupção durante a escrita deve manter a versão anterior recuperável.

### Mover · Coletas e cancelamentos do Magalu

As simulações de coleta executaram a função `coletarCancelados` extraída do arquivo, com o módulo de resumo real, transporte controlado e arquivos temporários. Nenhum pedido real foi consultado.

<a name="a163"></a>
#### A163 · P1 · A entrega de um pacote pode virar contestação pelo estorno de outro

**Reproduzido** · Mover · `lib/magalu-cancelados.js:46–60`, `lib/magalu-cancelados.js:93–102`, `lib/magalu-cancelados.js:124–128`, `lib/magalu-cancelados.js:159–167`, `lib/magalu-cancelados.js:194–212`.

A classificação compara a entrega mais recente do pedido com um estorno de qualquer entrega. O marcador de entrega parcial fica disponível, mas o total considera o pedido inteiro quando ao menos uma nota segue válida. Isso pode sugerir contestação indevida e descontar a parte entregue normalmente.

**Teste** Simulei pedido de R$ 300. O pacote A teve devolução em 1º de dezembro e nota cancelada. B foi entregue em 3 de dezembro, com nota válida e sem estorno. O resultado indicou `entregue_apos_estorno`, entrega parcial e R$ 300 a descontar.

**Correção e aceite** Relacionar entrega, estorno, nota e valor por pacote. Exigir que o evento posterior pertença ao pacote estornado. Sem rateio comprovável, destacar para conciliação e preservar o valor ainda incerto fora do desconto confirmado.

<a name="a164"></a>
#### A164 · P1 · Resposta ilegível confirma 120 dias sem cancelamentos

**Reproduzido** · Mover · `magalu-oauth/index.js:2536–2540`, `magalu-oauth/index.js:2560–2572`, `lib/checkout/rotas-comuns.js:1564–1569`, `lib/checkout/rotas-comuns.js:1581–1587`.

Uma resposta HTTP bem-sucedida com JSON inválido vira objeto vazio e encerra a paginação. A proteção para os dois filtros recusados não cobre essa falha. A coleta avança a última data boa e a cobertura, o que habilita o uso de zero ou de valores antigos no painel.

**Teste** Em cache novo e com JSON inválido nos dois estados consultados, recebi sucesso, zero vistos, cobertura de 120 dias e `ok_em` preenchido.

**Correção e aceite** Exigir lista reconhecida em cada página. Em erro, manter o último sucesso e expor a tentativa incompleta. Apenas uma lista vazia válida permite concluir que não há registros.

<a name="a165"></a>
#### A165 · P1 · Erro temporário na leitura pode apagar o histórico de cancelamentos

**Reproduzido** · Mover · `magalu-oauth/index.js:2517–2522`, `magalu-oauth/index.js:2564–2572`.

Qualquer exceção ao ler o cache inicializa uma base vazia. A gravação direta seguinte pode substituir o arquivo íntegro. A coleta limitada no tempo não recompõe automaticamente pedidos antigos.

**Teste** Preparei uma base com um registro anterior, simulei uma falha de leitura isolada e deixei a escrita funcionar. A rodada com listas vazias retornou sucesso e removeu o registro do arquivo.

**Correção e aceite** Iniciar base vazia só na primeira coleta comprovada. Em erro de leitura ou estrutura, conservar o arquivo e registrar indisponibilidade. Publicar a nova versão atomicamente depois da validação.

<a name="a166"></a>
#### A166 · P1 · Duas coletas de cancelados podem apagar o resultado uma da outra

**Reproduzido** · Mover · `index.js:605–623`, `lib/checkout/noturna-empresa.js:168–177`, `magalu-oauth/index.js:2517–2524`, `magalu-oauth/index.js:2543–2549`, `magalu-oauth/index.js:2564–2572`.

A rotina diária após o reinício e a noturna podem trabalhar sobre o mesmo arquivo da empresa. Cada execução lê sua própria cópia antes da consulta e depois a publica inteira. A coleta diária ainda passa filtro de vendedor que a noturna omite.

**Teste** Suspendi a consulta A, completei B com um pedido exclusivo e soltei A com outro registro. As duas retornaram sucesso. A releitura final mostrou apenas o pedido de A.

**Correção e aceite** Unificar o filtro e serializar ou compartilhar a execução por empresa. Garantir que uma resposta antiga não apague registros já consolidados. Repetir em ordem inversa e com empresas distintas.

<a name="a167"></a>
#### A167 · P1 · Uma consulta de cancelamentos pendurada paralisa outras lojas e pode bloquear a próxima madrugada

**Prova em código** · Mover · `magalu-oauth/index.js:2531–2539`, `index.js:606–619`, `lib/checkout/noturna-empresa.js:110–113`, `lib/checkout/noturna-empresa.js:168–177`, `lib/checkout/noturna-empresa.js:458–466`.

A página e seu corpo são aguardados sem prazo próprio. A agenda diária passa à próxima empresa apenas após a anterior e publica o estado no fim. Na noturna, a espera impede as etapas seguintes e mantém o indicador de execução que rejeita novo disparo.

**Teste** Suspender o corpo da primeira página na primeira empresa. Avançar o relógio até a próxima agenda e observar a coleta das demais lojas, a idade do diagnóstico e o estado da madrugada.

**Correção e aceite** Cancelar a consulta e o corpo por prazo, registrar o erro por empresa, continuar o restante e liberar o indicador em bloco de finalização. Uma resposta tardia deve ser descartada sem substituir dados recentes.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-periferia"></a>
### Mover · Lixas, mensagens e edição de pedidos

O vínculo com a Girassol consta em `config/empresas.js:132–136`. A escada de avisos e substituição depende das chaves de ativação de `auto-mensagens/escada.js:43–49`. As provas abaixo usam respostas locais simuladas. Não houve envio de mensagem, gravação no Bling ou emissão real. Convém preservar as reservas de emissão e as verificações de cancelamento.

<a name="a168"></a>
#### A168 · P1 · Uma falha de leitura do saldo pode trocar o grão do cliente

**Reproduzido** · Mover · `lixas-combinar/blingProdutos.js:124–161`, `lixas-combinar/lixasService.js:68–89,103–112`, `lixas-combinar/substituicao.js:99–137`, `auto-mensagens/escada.js:96–100,226–232,369–390`.

A falha individual ao consultar uma variação vira saldo zero. Basta outra ter estoque para a consulta geral prosseguir. Na hora do corte a escada pode editar o pedido e emitir com a substituição.

**Teste** Simulei 503 no detalhe de g80 e dez pacotes de g100. A lista disponível perdeu g80 e a resolução de 60 lixas aprovou as 60 em g100.

**Correção e aceite** Manter saldo desconhecido separado de zero. Reconsultar o grão antes de avisar ou substituir e bloquear a troca enquanto o saldo for incerto.

<a name="a169"></a>
#### A169 · P1 · Uma busca parcial pode fornecer produtos de outra família

**Reproduzido** · Mover · `lixas-combinar/blingProdutos.js:65–71,97–110`, `lixas-combinar/lixasService.js:71–88,103–112`, `lixas-combinar/blingPedidos.js:266–288`.

Sem correspondência exata, o primeiro produto vira o pai consultado. O serviço exibe o código de pai esperado pelo catálogo junto com os IDs de filhos do pai encontrado. O pedido usa esses IDs.

**Teste** Pedi `PAI` e devolvi somente `PAI-EXTRA` com variações. O resolvedor carregou os filhos de `PAI-EXTRA` sem erro.

**Correção e aceite** Exigir um único código exato e reconferir o detalhe. Ausência, resultado parcial ou duplicidade interrompem a montagem e indicam o SKU a revisar.

<a name="a170"></a>
#### A170 · P1 · A edição ignora pedidos duplicados do mesmo pacote

**Reproduzido** · Mover · `lixas-combinar/blingPedidos.js:109–151,459–466,552–553`, `auto-mensagens/fluxos.js:1321–1327`, `auto-mensagens/escada.js:247,369–390`.

A prévia da autoemissão bloqueia duplicidade visível na mesma página. A busca termina na primeira página com resultado e a própria edição ignora o aviso. A escada chama a edição diretamente pelo pacote.

**Teste** Devolvi dois pedidos com o mesmo número de loja. A edição enviou PUT ao de menor ID. Com um acerto no fim de uma página cheia, a busca também terminou sem inspecionar a próxima.

**Correção e aceite** Resolver uma única venda na janela, distinguir busca incompleta de ausência e rejeitar ambiguidades no ponto de escrita. Testar duplicatas na mesma página e em páginas consecutivas.

<a name="a171"></a>
#### A171 · P1 · Repetir uma edição pode substituir um item já definido

**Reproduzido** · Mover · `lixas-combinar/blingPedidos.js:475–505,522–558`, `auto-mensagens/fluxos.js:1327–1348`.

Com uma única linha, tanto a prévia quanto a edição dispensam a identificação do SKU a combinar. Uma venda alterada manualmente entre tentativas pode ter seu único produto substituído. O mesmo caminho dispensa a conferência do total após o PUT.

**Teste** Informei SKU alvo `KIT` e simulei pedido com uma única linha `OUTRO`. A sequência foi busca, detalhe e PUT, com retorno de sucesso.

**Correção e aceite** Exigir identidade do item mesmo em pedido simples, distinguir edição idêntica de conflito e confirmar o resultado antes da NF. Repetir a mesma resolução não gera nova escrita.

<a name="a172"></a>
#### A172 · P1 · A quantidade comprada pode virar um kit quando o ML falha

**Prova em código** · Mover · `auto-mensagens/fluxos.js:1246–1266,1270–1280`, `auto-mensagens/escada.js:89–100,226–231,369–390`, `lixas-combinar/blingPedidos.js:482–485,522–529`.

A autoemissão assume um kit ao falhar a consulta ou extração da quantidade. A escada usa como total esperado a soma da própria escolha. O rateio distribui todo o valor entre as unidades informadas. A conferência financeira não detecta quantidade faltante.

**Teste** Simular compra de dois kits de 100, escolha de 100 e consulta indisponível. A guarda aceita 100. Repetir com a escolha parcial gravada na fila da escada.

**Correção e aceite** Usar a quantidade confirmada da linha vendida em ambos os caminhos. Com compra de 200, escolha de 100 ou quantidade desconhecida, suspender edição e emissão.

<a name="a173"></a>
#### A173 · P2 · Linhas repetidas reutilizam o mesmo saldo de lixas

**Reproduzido** · Mover · `lixas-combinar/blingPedidos.js:249–266,659–680`, `auto-mensagens/fluxos.js:1269–1281`.

Cada linha passa pela conferência individual. Kits distintos também calculam a disponibilidade separadamente, ainda que consumam o mesmo filho.

**Teste** Com 100 lixas de saldo, passei duas linhas de 60 para g80. O rateio aprovou 120 e montou duas linhas de seis pacotes.

**Correção e aceite** Agrupar a demanda pelo produto físico e conferir o total de todos os kits antes de editar. O caso deve informar falta de 20, incluindo quando as linhas pertencem a kits diferentes.

<a name="a174"></a>
#### A174 · P1 · Ajuste de centavos muda o valor de um desconto percentual

**Reproduzido** · Mover · `lixas-combinar/blingPedidos.js:233–238,296–303,358–364,378–384,698–703`.

Ao adicionar o resíduo de arredondamento ao desconto, o código soma o número original em reais e força a unidade monetária. Se o desconto veio em percentual, isso altera o líquido ou faz o Bling recusar as parcelas.

**Teste** Rateei R$ 200 em três pacotes com desconto original de 10%. O corpo trouxe três vezes R$ 66,67 e desconto de R$ 10,01. O resultado líquido seria R$ 190, ante R$ 180 na origem.

**Correção e aceite** Calcular a base e o desconto conforme a unidade original e preservar o líquido em centavos. Testar com e sem frete, em pedido simples, carrinho e múltiplos kits.

<a name="a175"></a>
#### A175 · P2 · O ajuste de parcelas aceita valor negativo

**Reproduzido** · Mover · `lixas-combinar/blingPedidos.js:396–410`.

O algoritmo transfere qualquer diferença para a última parcela, mesmo que os dados de origem já sejam inconsistentes.

**Teste** Para total R$ 100 e parcelas de R$ 110 e R$ 1, a última virou R$ −10.

**Correção e aceite** Admitir somente o resíduo explicado pelo rateio e conferir limites e sinal. Divergência anterior ou parcela inválida exige revisão antes do PUT.

<a name="a176"></a>
#### A176 · P1 · Uma diferença de um centavo passa pela conferência do carrinho

**Reproduzido** · Mover · `lixas-combinar/blingPedidos.js:555–573,715–729`.

A subtração em ponto flutuante pode ficar abaixo do limiar de 0,01 mesmo quando os totais em centavos são diferentes.

**Teste** Simulei carrinho de R$ 10 com R$ 10,01 após a edição. A função registrou totais iguais e devolveu sucesso.

**Correção e aceite** Comparar totais em centavos inteiros em ambos os caminhos. Bloquear continuidade para divergência de um centavo nos dois sentidos.

<a name="a177"></a>
#### A177 · P1 · Falha ao conferir a edição dispara uma segunda escrita no pedido

**Reproduzido** · Mover · `lixas-combinar/blingPedidos.js:559–568,715–724`.

Se a leitura após o PUT falha, o total se torna inválido. O sistema reenvia o corpo original inteiro sem saber como está a venda. Pode desfazer a edição correta ou uma mudança posterior.

**Teste** Respondi sucesso no PUT de um carrinho e 503 no GET seguinte. Observei um segundo PUT de restauração.

**Correção e aceite** Manter resultado incerto e repetir a leitura. Restaurar só depois de confirmar divergência e ausência de alterações externas. Testar mudança manual no intervalo.

<a name="a178"></a>
#### A178 · P1 · NF sem identificação encerra a venda como processada

**Reproduzido** · Mover · `lixas-combinar/blingPedidos.js:742–795`, `auto-mensagens/fluxos.js:1508–1514,1530–1542`, `auto-mensagens/escada.js:390–405`.

A rotina devolve sucesso mesmo quando a geração e a releitura não identificam a nota. Os consumidores gravam emissão e processamento. Na escada, o erro 74 também pode fechar a venda com o ID vazio.

**Teste** Simulei HTTP 200 com objeto vazio tanto na geração quanto no detalhe do pedido. Obtive sucesso com ID, número, série e chave nulos. A gravação terminal foi verificada em código.

**Correção e aceite** Registrar geração pendente de conciliação, preservar a proteção contra reemissão e consultar a NF vinculada ao pedido. Só fechar o vínculo após identificar a nota e conferir a situação.

<a name="a179"></a>
#### A179 · P2 · Uma falha de persistência permite repetir o mesmo aviso ao cliente

**Prova em código** · Mover · `auto-mensagens/escada.js:154–176,197–222`, `auto-mensagens/index.js:58–62`.

O aviso sai antes da atualização do contador e do horário. Se essa gravação falha, a tentativa seguinte de persistência grava só o status. A próxima rodada ainda vê a venda elegível e o nível anterior.

**Teste** Simular envio aceito, erro ao salvar horário e sucesso ao gravar apenas o status. Rodar novamente em 30 minutos com o mesmo grão indisponível e o aviso anterior já vencido.

**Correção e aceite** Reservar o nível por pedido antes do envio e reconciliar recibos incertos. A repetição da rodada deve produzir um único envio por nível.

<a name="a180"></a>
#### A180 · P2 · A escada deixa de ver a venda mais antiga após cem registros

**Prova em código** · Mover · `auto-mensagens/escada.js:57–83`, `auto-mensagens/lixasCombinarPendentes.js:79–102`.

A rotina lê somente as cem vendas mais novas por status e filtra as candidatas em memória. Uma venda próxima do corte pode ficar fora de todas as rodadas. Erros de leitura também viram listas vazias.

**Teste** Colocar cem vendas sem problema de grão à frente da única travada no mesmo status. Simular também uma lista indisponível.

**Correção e aceite** Percorrer as páginas pelo cursor existente e sinalizar leitura parcial. A venda 101 deve ser avaliada uma vez mesmo que outra venda entre na fila durante a leitura.

### Mover · Ponto e apuração de horas

As reproduções usaram funções e trechos das rotas em Node isolado, com jornadas fictícias e respostas de banco simuladas. As restrições efetivas do banco em produção não foram consultadas.

<a name="a181"></a>
#### A181 · P1 · Uma entrada repetida pode registrar a saída para almoço

**Reproduzido** · Mover · `ponto/index.js:189–190,419–430,447–452`.

Cada envio escolhe a primeira batida ausente no dia. Se a entrada já foi gravada e o celular perdeu a resposta, repetir a mesma intenção consome o horário seguinte.

**Teste** Executei a escolha duas vezes seguidas, incluindo o resultado da primeira na consulta seguinte. Obtive entrada e saída para almoço.

**Correção e aceite** Preservar um identificador da operação no celular até a confirmação e conferir o tipo esperado no banco. O reenvio deve devolver a primeira batida sem adiantar a jornada.

<a name="a182"></a>
#### A182 · P2 · O servidor repete inserções de ponto após resposta perdida

**Reproduzido** · Mover · `ponto/index.js:34–53,149–152,398,440,447–448`.

O mecanismo de repetição trata POST como leitura. Se o banco grava e a conexão cai antes do recibo, há nova inserção sem chave de operação. O efeito final pode ser duplicata ou erro por conflito, conforme as restrições da tabela.

**Teste** Simulei perda da primeira resposta e sucesso na segunda, sem novo clique. Uma chamada a `sbInsert` produziu dois POSTs.

**Correção e aceite** Repetir escritas apenas com deduplicação persistida ou conciliação da primeira operação. Testar solicitações de batida, aprovações e marcações.

<a name="a183"></a>
#### A183 · P1 · Sinalização incompleta oculta a batida sem criar solicitação

**Reproduzido** · Mover · `ponto/index.js:405–413,461–464,625–629,808–811`.

A marca de correção pendente retira a batida dos relatórios antes de criar o pedido de remoção. Se o pedido falha, a batida também some da busca usada para sinalizar de novo.

**Teste** Simulei sucesso na alteração da batida e erro na criação da solicitação. Restou a marca de pendência com zero solicitações.

**Correção e aceite** Unir os dois passos em transação e reconciliar pendências órfãs. Em caso de falha, a batida continua aparecendo ou há solicitação correspondente para decisão.

<a name="a184"></a>
#### A184 · P1 · A aprovação pode ser encerrada sem aplicar a correção

**Reproduzido** · Mover · `ponto/index.js:625–651,654–670`.

A decisão sai da lista de pendentes antes de criar, remover ou corrigir a batida. A escrita também aceita nova decisão pelo mesmo ID, inclusive após a primeira. Uma decisão tardia pode divergir do horário efetivo.

**Teste** Na aprovação de uma inclusão, simulei erro ao inserir a batida. A solicitação ficou aprovada sem o ponto. Testar também rejeição do almoço seguida por aprovação do mesmo ID.

**Correção e aceite** Executar decisão e efeito em transação condicionada ao estado pendente. Em falha, manter a solicitação visível. Duas decisões concorrentes produzem um único resultado coerente.

<a name="a185"></a>
#### A185 · P1 · Uma jornada parcial é debitada e marcada como completa

**Reproduzido** · Mover · `ponto/index.js:194–202,218–237,818–823`.

Basta haver entrada e saída final para o dia aparecer completo, mesmo com só uma das marcações de almoço. O cálculo usa apenas o intervalo que conseguiu fechar e lança a diferença no déficit.

**Teste** Jornada prevista de oito horas, entrada às 8h, saída para almoço às 12h, retorno ausente e saída final às 17h. Obtive 240 minutos trabalhados, déficit de 240 e `completo=true`.

**Correção e aceite** Validar pares e sequência cronológica e separar as pendências dos totais fechados. Preservar a regra de jornada sem intervalo quando ambas as batidas do almoço estão ausentes.

<a name="a186"></a>
#### A186 · P1 · A troca de abono apaga o anterior antes de validar o novo

**Reproduzido** · Mover · `ponto/index.js:737–746`.

O lançamento diário apaga todos os tipos da pessoa naquela data antes de validar e inserir o substituto. Tanto entrada inválida quanto falha de gravação podem deixar o dia sem abono.

**Teste** Simulei a troca por tipo inválido. A rota chamou a exclusão antes de devolver HTTP 400.

**Correção e aceite** Validar primeiro e substituir em transação. Testar rejeição, falha ao inserir e remoção intencional. Só a última deixa o dia sem lançamento.

<a name="a187"></a>
#### A187 · P1 · A ordem de leitura de abonos pode mudar o feriado trabalhado

**Prova em código** · Mover · `ponto/index.js:214–226,462–468,683–689,808–819`.

O lançamento em lote usa pessoa, dia e tipo como chave. O relatório guarda apenas o último tipo por data, sem ordenar a consulta. Com folga e feriado coincidentes, as horas do feriado podem desaparecer do cálculo em dobro.

**Teste** Inverter a ordem de folga e feriado para a mesma data com quatro horas de ponto. No cálculo isolado, o tipo efetivo feriado produziu 240 minutos na rubrica e folga produziu zero.

**Correção e aceite** Aplicar uma regra única de compatibilidade ou prioridade no cadastro e na leitura. Histórico e relatório devem concordar para qualquer ordem.

<a name="a188"></a>
#### A188 · P1 · Falha na edição diária pode perder o horário original

**Prova em código** · Mover · `ponto/index.js:585–617`.

A edição grava cada horário antes do respectivo histórico. Se a gravação da correção falha, a tentativa seguinte lê o horário novo como original. As demais marcações ainda podem estar sem a alteração pretendida.

**Teste** Alterar entrada das 8h para as 9h e interromper na criação do registro de correção. Repetir o envio. O código compara 9h com 9h e deixa de registrar a primeira alteração.

**Correção e aceite** Gravar o dia e seu histórico em uma transação, preservando a primeira hora original. Falhar no segundo horário e repetir deve manter a origem dos quatro horários.

<a name="a189"></a>
#### A189 · P1 · Editar a escala atual recalcula meses anteriores

**Reproduzido** · Mover · `ponto/index.js:277–289,761–773,813–820`.

A atribuição tem vigência, mas aponta para uma escala mutável. A edição muda a jornada de todas as vigências anteriores. A exclusão remove também os vínculos históricos.

**Teste** Consultei a mesma segunda-feira passada antes e depois de alterar a jornada da escala de 480 para 360 minutos. O previsto histórico passou a 360 mantendo a mesma atribuição.

**Correção e aceite** Versionar a escala por vigência e arquivar versões usadas. O relatório anterior permanece estável depois de uma alteração futura ou desativação.

<a name="a190"></a>
#### A190 · P2 · O relatório mensal não detecta corte de linhas pelo banco

**Prova em código** · Mover · `ponto/index.js:144–148,800–823`.

Uma única leitura busca as batidas de toda a equipe. O relatório soma o que receber sem conferir a quantidade disponível. Se a API aplicar teto de linhas, os horários finais do mês ficam fora da apuração.

**Teste** Simular limite de mil linhas com 12 pessoas, 22 dias e quatro batidas por dia. Das 1.056 marcações, 56 ficam fora. Comparar com a soma dos históricos individuais.

**Correção e aceite** Paginar com ordenação estável e desempate por ID, inclusive nos dados auxiliares. O relatório completo deve coincidir com os históricos. Falha de página impede tratar o mês como fechado.

### Mover · Consultas antigas de estoque e índice de produtos

As rotas antigas de gravação estão desativadas em `estoque/index.js:225–226` e `estoque-girassol/index.js:247–248`. As buscas e a carga de índices continuam no código. Os testes usaram o módulo Girassol com rede, relógio, disco e agendamento simulados.

<a name="a191"></a>
#### A191 · P2 · A busca por código de barras devolve produto vencido até após um 404

**Reproduzido** · Mover · `estoque-girassol/index.js:122–132`, `estoque-girassol/blingProdutos.js:141–147,307–344`, `estoque/blingProdutos.js:249–256,280–287`.

A opção de forçar a atualização é ignorada na busca por EAN. Se a consulta atual não localizar o produto, a varredura final do cache também aceita registros expirados. O endereço antigo reaparece como válido.

**Teste** Carreguei um SKU e busquei seu EAN forçando atualização. Nenhuma requisição adicional saiu. Avancei 12 minutos, respondi 404 nas consultas e recebi sucesso com a localização antiga.

**Correção e aceite** Propagar a atualização forçada e respeitar a validade em todos os caminhos. Após 404 confirmado, remover o vínculo. Em falha transitória, indicar indisponibilidade em vez de devolver uma localização como atual.

<a name="a192"></a>
#### A192 · P2 · Recarregar o índice multiplica as consultas periódicas ao Bling

**Reproduzido** · Mover · `estoque-girassol/index.js:265–268,289–297`, `estoque-girassol/blingProdutos.js:163–169,250–270`.

A inicialização e cada reconexão disparam a carga do índice. Cada conclusão registra um novo intervalo de cinco minutos. Limpar os mapas deixa os intervalos anteriores ativos, consumindo cota até reiniciar o processo.

**Teste** Executei duas cargas seguidas com agendador simulado. Foram registrados dois intervalos independentes para a mesma consulta.

**Correção e aceite** Manter um único agendamento por conta ativa e descartar cargas substituídas. Três recargas devem produzir uma consulta por ciclo.

<a name="a193"></a>
#### A193 · P2 · Uma resposta atrasada pode recolocar no índice o produto da conta anterior

**Prova em código** · Mover · `estoque-girassol/index.js:265–268`, `estoque-girassol/blingProdutos.js:141–156,163–168,191–198,231–252`.

A rotina de fundo confere se a conta mudou depois que a busca de detalhe já alterou os mapas globais. A carga das páginas também escreve no índice sem conferir a geração. Uma resposta em trânsito pode desfazer parte da limpeza.

**Teste** Suspender o detalhe de A, trocar para B, deixar a carga de B terminar e só então entregar o detalhe de A. Consultar o EAN antigo durante a validade do cache.

**Correção e aceite** Associar cada consulta à geração que a iniciou e conferir antes de qualquer alteração em memória ou disco. Respostas de A após a troca devem deixar o índice de B intacto.

<a name="a194"></a>
#### A194 · P2 · Uma página inválida pode eliminar parte do índice persistente

**Prova em código** · Mover · `estoque-girassol/blingProdutos.js:111–113,173–184,209–212,231–252`, `lib/indice-ean-disco.js:111–115`.

JSON ilegível ou sem a lista esperada em HTTP 200 vira página vazia e sinaliza listagem completa. Se já houve uma página cheia, a poda recebe o conjunto parcial e descarta os registros das páginas seguintes, provocando novas buscas de detalhe.

**Teste** Preparar índice com 200 produtos, devolver 100 na primeira página e corpo inválido na segunda. Verificar a poda dos 100 ausentes e o custo de recomposição na próxima carga.

**Correção e aceite** Só aceitar fim de listagem com resposta de formato válido. Em leitura parcial preservar o índice anterior, sinalizar a falha e retomar sem consultar novamente os detalhes já conferidos.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-expedicao"></a>
### Expedição · Coleta física, reconciliação e aviso fiscal no Mover

Nas reproduções específicas desta seção executei os scripts do aplicativo em Node com tela, relógio ou respostas simuladas conforme o caso. Para o servidor, chamei os tratadores Express em memória, com disco temporário e o Bling de teste de `test/_preparo.js`. Reinício aqui significa carregar de novo o servidor sobre esse disco. A classificação do Mover usa `estadoDe` importado. A evidência demonstra o comportamento nas entradas indicadas. Não mede ocorrências no galpão.

<a name="a195"></a>
#### A195 · P1 · R07 parcial. Um bipe novo ainda aberto libera o despacho da coleta recusada

**Reproduzido** · Expedição e Mover · `server.js:1815–1819`, `server.js:1862–1865`, `server.js:2168–2174`, `server.js:2285–2290`, `public/05-bling-api.js:786–806`. No Mover, `lib/checkout/expedicao-consulta.js:39–44`.

A retirada gravada barra o bipe antigo e o pedido de despacho com a identidade antiga. O problema aparece quando há outro bipe aberto da mesma etiqueta no dia. A proteção de `/sync/packages` procura qualquer bipe vivo. Aceita o “coletado” do aparelho atrasado. O Mover lê `coletado=true` antes de olhar `lote_fechado=false`. Outro aparelho baixa esse estado e reconcilia sem lote nem identidade. A mesma proteção por etiqueta e dia permite o PATCH.

**Teste** Retirar o primeiro bipe, bipar de novo no minuto seguinte e deixar aberto. Sincronizar o fechamento antigo depois de falhar a conferência prévia. Simular a interrupção antes de o aparelho corrigir o estado. Observei o bipe antigo recusado, zero enfileirados no envio original e “expedido” no Mover, inclusive após reinício. Em outra execução, carreguei a resposta em uma tela limpa e rodei `pullFromBling` com o pedido em 24. A tela enviou só IDs e `reconciliacao=true`. O Bling simulado recebeu GET e PATCH para 743515.

**Correção e aceite** Associar o “coletado” e a reconciliação à mesma operação, exigindo o bipe exato aceito em um lote fechado. Enquanto faltar uma parte, informar pendência. Inverter a ordem dos dois envios, perder a resposta e reiniciar deve manter o novo lote aberto e zero PATCH até o novo fechamento.

<a name="a196"></a>
#### A196 · P1 · Dois aparelhos fecham o mesmo bipe em dois lotes

**Reproduzido** · Expedição · `public/12-sync-init.js:265–283`, `public/09-fotos-problemas-finalizar.js:275–305`, `server.js:2238–2242`, `server.js:2292–2298`, `server.js:2331–2338`.

A revisão comparada antes de fechar é local. O servidor procura retiradas e aceita cabeçalhos de lotes distintos. Quando o mesmo bipe já tem lote, preserva o primeiro vínculo sem recusar o segundo cabeçalho. O aparelho que já tinha o bipe aberto ignora o vínculo recebido, pois já conhece a chave do minuto.

**Teste** Em tela simulada, baixar o bipe local já fechado no servidor. Continuou sem `loteId` localmente. Nos tratadores, enviar o mesmo bipe primeiro com lote X e depois com Y, ambos com uma entrega. Ficaram dois lotes de uma entrega e um único bipe, ligado a X. Não se conclui daí que ocorreram dois PATCH.

**Correção e aceite** Reservar cada identidade em uma única revisão de fechamento no servidor. Repetir a mesma operação devolve o recibo e outro lote recebe conflito, com sua quantidade corrigida. O download incorpora o vínculo confirmado e atualiza o lote aberto no aparelho.

<a name="a197"></a>
#### A197 · P1 · Cancelar uma bipagem deixa uma janela de até um ciclo de sincronização

**Reproduzido** · Expedição · `public/08-scan-etiquetas.js:88–109`, `public/08-scan-etiquetas.js:488–508`, `public/12-sync-init.js:158–174`, `public/12-sync-init.js:500–518`.

Ao usar o X ou desfazer, o celular mostra a retirada e grava a intenção local. Até o próximo envio, o servidor continua permitindo o fechamento pelo outro aparelho. A ação “Tirei do carro” já dispara a sincronização imediata.

**Teste** Com base carregada e único bipe publicado, chamar `cancelarScan` e confirmar. Registrei uma retirada local e zero envios de scans. Fechar no segundo aparelho antes do ciclo de 30 s exercita o intervalo em que a retirada ainda é desconhecida.

**Correção e aceite** Publicar a retirada imediatamente, manter a intenção até o recibo e distinguir na tela “em envio”, “retirada confirmada” e “já fechado em outro aparelho”. Cobrir também suspensão do celular logo após o toque.

<a name="a198"></a>
#### A198 · P1 · R08. Lote recusado por cancelamento volta a despachar

**Reproduzido** · Expedição · `server.js:1088–1098`, `server.js:1114–1135`, `server.js:1259–1264`, `server.js:1285–1308`, `server.js:1414–1424`.

A fila descarta o lote ao registrar o cancelamento. Mesmo quando o plano alternativo grava o lote, os bloqueios só reconhecem `mudou`. A invalidação por outra situação já preserva o lote.

**Teste** Com consulta da lista indisponível e detalhes disponíveis, tentei despachar no mesmo lote dois pedidos, um em 12 e outro em 9. Ambos foram recusados. Voltei os dois a 24 e reconciliei o lote. Só o primeiro recebeu o PATCH para 743515.

**Correção e aceite** Invalidar a operação também nas recusas por lista e detalhe de cancelamento, guardar os lotes e tratar falha de gravação. Repetição, reconciliação e plano alternativo ficam bloqueados após reinício. Uma coleta nova legítima continua possível.

<a name="a199"></a>
#### A199 · P1 · R09. A restauração deixa de avisar do cancelado retirado da lista

**Reproduzido** · Expedição · `server.js:2061–2068`, `public/08-scan-etiquetas.js:34–39`, `public/08-scan-etiquetas.js:88–100`, `public/08-scan-etiquetas.js:541–547`, `public/08-scan-etiquetas.js:596–614`, `public/09-fotos-problemas-finalizar.js:313–323`, `public/09-fotos-problemas-finalizar.js:362–395`.

O aplicativo reconhece `canceladosInfo` numa nova leitura. Ao restaurar, recompõe a sessão pelos bipes e procura cancelados só em `packages`. A etiqueta ausente entra na contagem e recebe o lote. O despacho direto só reúne IDs de pacotes presentes.

**Teste** Restaurei dois bipes recentes do mesmo cartão. Só o válido estava em `packages`. O outro constava na lista de cancelados e em `canceladosInfo`. A verificação retornou zero cancelados e o lote registrou duas entregas.

**Correção e aceite** Cruzar os bipes restaurados também com os códigos dos cancelados que saíram. Permitir “Tirei do carro” com registro da identidade. Sem identificação confiável, exigir conferência. Só o válido conta como entregue.

<a name="a200"></a>
#### A200 · P1 · R10. O pacote com problema sai do aviso fiscal

**Reproduzido** · Expedição e Mover · `public/09-fotos-problemas-finalizar.js:353–385`, `server.js:2555–2559`. No Mover, `lib/checkout/expedicao-consulta.js:39–45` e `lib/checkout/rota-cancelados-bling.js:159–163`, `lib/checkout/rota-cancelados-bling.js:336–347`.

O app desconta o problema das entregas e da fila, porém aplica o identificador de lote a ambos. O Mover entende qualquer bipe com lote fechado como expedido. Retira o cancelado da lista de pendências e recusa o tratamento fiscal por ali.

**Teste** Fechei dois bipes com um marcado como problema. A tela contou uma entrega e enviou um ID. No servidor, o registro com `status=problema`, `coletado=false` e bipe no lote retornou `lote_fechado=true`. O consumidor classificou “expedido”.

**Correção e aceite** Gravar o destino de cada volume e dar precedência à retenção ou incerteza no consumidor. Manter o histórico do bipe vinculado ao lote. Só o entregue sai do aviso e a incerteza não autoriza devolução automática.

<a name="a201"></a>
#### A201 · P2 · R11. O lote de ontem decide a situação de hoje

**Reproduzido** · Expedição e Mover · `server.js:2546–2559`, `public/08-scan-etiquetas.js:364–367`. No Mover, `lib/checkout/expedicao-consulta.js:39–44`.

A consulta identifica o pacote pelo ID do Bling, mas reúne os bipes pelo número exibido em todo o histórico. Basta um deles ter lote.

**Teste** Cadastrei um pedido pendente hoje com bipe de ontem em lote fechado. Acrescentei bipe aberto de hoje e depois retirei este último. Nas duas leituras o Mover respondeu “expedido”.

**Correção e aceite** Guardar empresa, pedido, volume e ciclo nos bipes e consultar o ciclo vigente. Exibir o anterior no histórico. No exemplo, mostrar lote aberto e depois pendente sem bipe. Onde faltar o vínculo, indicar incerteza.

<a name="a202"></a>
#### A202 · P1 · Uma entrega concluída volta a despachar se o pedido reabrir no mesmo dia

**Prova em código** · Expedição · `public/05-bling-api.js:753–766`, `public/05-bling-api.js:784–807`, `server.js:1119–1135`, `server.js:1313–1322`, `server.js:1335–1341`, `server.js:2314–2331`.

O próprio NORTE de dezembro, seção D, registra essa pendência. Depois do sucesso, a fila remove a entrada e não guarda um recibo de conclusão por operação. Se o Mover reabrir e conferir novamente, a busca conserva “coletado” e pode reenviar o lote já atendido. O servidor vê 24 e nenhuma invalidação.

**Teste** Despachar uma vez, voltar a 24 no mesmo dia, recarregar o app e observar as chamadas sem nova bipagem. Cobrir também a perda da resposta de um PATCH aceito.

**Correção e aceite** Guardar recibo durável por operação e permitir uma segunda coleta explícita independente, sem deduplicá-la só por etiqueta e dia. Nova consulta ao primeiro lote não repete a mudança. O segundo lote legítimo tem seu próprio recibo.

<a name="a203"></a>
#### A203 · P2 · R12. O aparelho antigo ainda apaga o novo bipe do mesmo minuto

**Reproduzido** · Expedição · `public/03-storage-helpers-som.js:31–47`, `public/12-sync-init.js:158–162`, `public/12-sync-init.js:265–276`, `server.js:2218`, `server.js:2306–2312`.

A retirada humana registra a identidade com milissegundos, mas `removedKeys` segue sendo reenviado só com etiqueta, data e minuto. Também impede a entrada do novo bipe pelo download.

**Teste** Retirei um bipe, publiquei outro da mesma etiqueta 50 ms depois no mesmo minuto e repeti a limpeza antiga sem bipes vivos. O Mover passou de `lote_aberto` para `nao_expedido`.

**Correção e aceite** Restringir a limpeza ao instante conhecido, com recibo e descarte das intenções atendidas. Preservar a distinção entre retirada humana e expiração automática. Testar as duas ordens, novo envio e lote já fechado.

### Expedição · Bipe e fechamento no celular

<a name="a204"></a>
#### A204 · P1 · Reiniciar a tela perde o problema e manda o pacote retido para despacho

**Reproduzido** · Expedição · `public/09-fotos-problemas-finalizar.js:184–191`, `public/09-fotos-problemas-finalizar.js:345–358`, `public/09-fotos-problemas-finalizar.js:385–400`, `public/08-scan-etiquetas.js:520–527`, `public/08-scan-etiquetas.js:541–547`, `public/08-scan-etiquetas.js:596–614`.

O app só passa o problema de `problemaPkgs` para o pacote ao finalizar. A restauração antes desse instante recupera os bipes sem a decisão de reter. Aqui o erro chega à lista enviada para despacho, além do erro de classificação fiscal de R10.

**Teste** Marquei o segundo de dois bipes como problema, salvei os dados pelos métodos do app e restaurei a tela com esses valores. Ao fechar após as três fotos, os dois IDs saíram em `/despachar`. Sem recarregar, só saiu o primeiro.

**Correção e aceite** Registrar e propagar a retenção na hora de marcar, vinculada à identidade do bipe. Recarregar ou continuar em outro aparelho deve manter a exclusão do despacho até retirada explícita da retenção.

<a name="a205"></a>
#### A205 · P1 · Um trecho de rastreio ou de DANFE confirma o pedido errado

**Reproduzido** · Expedição · `public/08-scan-etiquetas.js:157–194`, `public/08-scan-etiquetas.js:202–229`, `public/08-scan-etiquetas.js:354–369`.

A busca por sufixo, trecho e últimos 13 dígitos continua ativa apesar da regra de identificação exata do `AGENTS.md`. A proteção contra ambiguidade funciona só se dois candidatos estiverem carregados.

**Teste** Com um único pendente, `123456789` confirmou `ABC123456789`. Uma chave sintética de 44 dígitos também confirmou outra com os mesmos 13 finais e todos os 31 primeiros diferentes. Em ambos os casos o app incluiu o pacote na coleta.

**Correção e aceite** Interpretar formatos conhecidos e comparar identificadores completos, preservando o bloqueio de ambiguidade. Rejeitar os dois exemplos, manter leitura legítima por código completo e testar quando o verdadeiro pedido ainda não foi carregado.

<a name="a206"></a>
#### A206 · P1 · O app cria códigos de bipe a partir de qualquer número longo do transporte

**Prova em código** · Expedição · `public/05-bling-api.js:6–17`, `public/05-bling-api.js:104`, `public/05-bling-api.js:234`, `public/08-scan-etiquetas.js:189–194`.

A extração percorre a representação inteira de transporte com grupos de 10 a 16 dígitos. Um identificador interno ou os primeiros 16 dígitos de uma referência maior viram um código aceito, mesmo com comparação exata no leitor.

**Teste** Passar um pedido com um identificador logístico interno de 18 dígitos e um rastreio alfanumérico diferente. Verificar que o prefixo de 16 entra em `codigosBip` e pode confirmar o único candidato.

**Correção e aceite** Permitir apenas campos de referência documentados por canal. Preservar o valor inteiro como texto, validar o formato e testar QR de envio legítimo, identificador interno e prefixo truncado.

<a name="a207"></a>
#### A207 · P1 · Uma venda com dois volumes segue para despacho com um único bipe

**Reproduzido** · Expedição · `public/05-bling-api.js:678–714`, `public/05-bling-api.js:866–871`, `public/08-scan-etiquetas.js:246–253`, `public/09-fotos-problemas-finalizar.js:385–400`.

Há um pacote por pedido, com rastreio principal do primeiro volume. O aplicativo não verifica a quantidade física esperada. A frequência de vendas com vários volumes distintos depende do canal e da conta.

**Teste** Devolvi uma venda em 24 com dois elementos em `transporte.volumes` e dois rastreios. Um pacote apareceu na tela. Li só o primeiro, forneci as fotos e a aplicação enviou o pedido para despacho.

**Correção e aceite** Quando houver vários volumes identificáveis, exigir a conferência de cada um. Quando não for possível distingui-los, pedir conferência assistida. Testar um de dois, duas leituras do mesmo e dois distintos.

<a name="a208"></a>
#### A208 · P1 · A leitura adiada entra em outra coleta

**Reproduzido** · Expedição · `public/08-scan-etiquetas.js:310–323`, `public/08-scan-etiquetas.js:333–339`, `public/05-bling-api.js:149–157`, `public/06-render-coleta.js:136–139`.

Enquanto busca o rastreio, o app mantém o código e a foto em uma função que roda depois. Ela chama a leitura usando o cartão que estiver aberto naquele momento. Uma etiqueta lida para um veículo pode aparecer como conferida no seguinte.

**Teste** Simulei enriquecimento em curso, li um código desconhecido no cartão ML, passei para Shopee e completei os dados do pedido com aquele rastreio no cartão novo. Ao terminar a fila, o pedido entrou na sessão Shopee sem nova leitura.

**Correção e aceite** Associar a espera à sessão original. Ao trocar, expirar ou fechar o cartão, avisar que a leitura precisa ser repetida. No mesmo lote ainda aberto, repetir uma vez.

<a name="a209"></a>
#### A209 · P1 · A restauração substitui a lista de bipes feita logo após reabrir

**Reproduzido** · Expedição · `public/08-scan-etiquetas.js:596–614`, `public/09-fotos-problemas-finalizar.js:345–375`.

Um temporizador reatribui `colSession` a partir do retrato da restauração após 1,5 segundo. Um bipe adicional feito nesse intervalo permanece no histórico, mas desaparece da lista usada para fechar.

**Teste** Restaurei uma etiqueta, li outra e executei a função agendada para 1,5 segundo. A sessão caiu de duas para uma etiqueta, com dois scans guardados.

**Correção e aceite** Aplicar as retiradas sobre o estado corrente, conferindo a identidade do cartão ainda aberto. Preservar a leitura nova e impedir que o temporizador reabra uma sessão encerrada.

<a name="a210"></a>
#### A210 · P1 · O X do cartão descarta a coleta sem o aviso usado na troca de cartão

**Reproduzido** · Expedição · `public/index.html:88`, `public/06-render-coleta.js:95–107`, `public/06-render-coleta.js:158–184`, `public/11-modal-nav-busca-nf.js:24–34`.

O toque no próprio cartão pede confirmação. O botão X entra diretamente na limpeza. O aplicativo até orienta usar esse botão ao interceptar Voltar. Um toque acidental elimina da sessão os bipes ainda abertos e publica a remoção.

**Teste** Executei a chamada do botão com um bipe aberto. Ficaram zero bipes e uma chave de remoção. Validar também o fechamento após desistir da confirmação.

**Correção e aceite** Usar a mesma confirmação em todas as saídas manuais com bipes. Distinguir da finalização bem-sucedida e da expiração automática já documentada. Ao escolher continuar, manter fotos, bipes e prazo.

<a name="a211"></a>
#### A211 · P1 · Na virada de dia a tela registra entrega sem pedido para despachar

**Reproduzido** · Expedição · `public/09-fotos-problemas-finalizar.js:265–276`, `public/09-fotos-problemas-finalizar.js:341–375`, `public/09-fotos-problemas-finalizar.js:385–403`.

A sessão guarda etiquetas do dia anterior. Ao finalizar o app procura pacotes e bipes de hoje, mas calcula a quantidade usando a sessão antiga. Sem bipes de hoje ele pula a conferência.

**Teste** Avancei a data comercial depois do bipe e antes de fechar. Houve uma entrega no lote, nenhum envio a `/despachar` e pacote ainda pendente.

**Correção e aceite** Fixar a data operacional da sessão ou exigir transição conferida. Validar que cada entrega tenha pacote e bipe correspondentes. Testar 23h59 a 00h01 de São Paulo com e sem atualização da lista.

<a name="a212"></a>
#### A212 · P2 · A escolha manual do Magalu pode deixar o pacote sem bipe e sem foto

**Reproduzido** · Expedição · `public/08-scan-etiquetas.js:150–153`, `public/08-scan-etiquetas.js:265–271`, `public/08-scan-etiquetas.js:397–425`.

A leitura do QR já ocupa a janela de dois segundos contra repetição. A seleção manual associa o rastreio e chama o leitor outra vez. Se a escolha for rápida, o leitor sai imediatamente. Se for lenta, recebe foto nula.

**Teste** Li um QR sintético com `TAG_CODE`, passei uma foto e selecionei imediatamente um pedido sem rastreio. O número ficou gravado e a quantidade de bipes continuou zero.

**Correção e aceite** Concluir a mesma leitura uma única vez, com a foto original e nova validação do cartão e do pedido. Confirmar em 0,5 s e em 3 s deve produzir um bipe cada.

<a name="a213"></a>
#### A213 · P2 · Interromper as fotos do veículo bloqueia a próxima coleta

**Prova em código** · Expedição · `public/09-fotos-problemas-finalizar.js:70–101`, `public/09-fotos-problemas-finalizar.js:127–137`, `public/06-render-coleta.js:109`, `public/06-render-coleta.js:158–184`.

A primeira foto ativa `_tirando_fotos` e só a terceira desativa. Fechar a câmera antes ou deixar a coleta expirar conserva a trava. A próxima escolha de cartão retorna sem aviso.

**Teste** Tirar uma foto, fechar a câmera e o cartão e selecionar outro. Conferir a trava e o cartão ativo. Repetir com três fotos como controle.

**Correção e aceite** Vincular a trava ao ciclo de abertura e fechamento da câmera, inclusive no abandono. Preservar as fotos já tiradas ao continuar na mesma coleta.

<a name="a214"></a>
#### A214 · P2 · “Todos coletados” inclui pacotes com problema

**Reproduzido** · Expedição · `public/06-render-coleta.js:62–72`, `public/06-render-coleta.js:75–88`, `public/10-dia-historico-calendario.js:61–75`.

O cartão comum fica verde quando não há pendência. O FLEX acrescenta a condição de ao menos uma coleta. Ambos podem afirmar que todos foram coletados apesar das retenções.

**Teste** No fechamento com uma entrega e um problema, o HTML do cartão comum continha “todos coletados”. Conferir também um problema único e o caso FLEX.

**Correção e aceite** Exibir a contagem de problemas no cartão e reservar a conclusão integral para todos entregues. As quantidades devem bater com a aba Dia.

### Expedição · Sincronização, arquivos e comprovantes

<a name="a215"></a>
#### A215 · P1 · O servidor confirma pacotes e bipes que o disco rejeitou

**Reproduzido** · Expedição · `server.js:1887–1912`, `server.js:2205–2212`, `server.js:2331–2340`, `public/12-sync-init.js:143–174`.

A gravação segura devolve falha, mas as duas funções que a chamam descartam o retorno. O servidor publica o estado em memória e devolve sucesso. O celular pode retirar remoções da fila e marcar os registros confirmados. A gravação específica das retiradas humanas já tem uma proteção própria que merece ser mantida.

**Teste** Transformei os dois caminhos temporários de escrita em diretórios no disco de teste. Recebi 200 e `ok=true` nas duas sincronizações. O pedido apareceu como lote aberto. Recarregado o servidor sobre o mesmo disco, apareceu como desconhecido. Um aparelho com cópia local ainda pode recuperá-lo.

**Correção e aceite** Confirmar só as operações persistidas. Manter o último estado confirmado disponível e as alterações sem recibo pendentes no aparelho. Testar falha em cada arquivo separadamente, reinício e repetição sem duplicatas.

<a name="a216"></a>
#### A216 · P1 · Um erro ao ler as retiradas desativa a proteção contra cópia antiga

**Prova em código** · Expedição · `server.js:1740–1751`, `server.js:1801–1804`, `server.js:1874–1878`, `server.js:2285–2295`.

Se o arquivo existe mas a leitura falha no reinício, a tabela de retiradas vira vazia. O aparelho antigo pode reenviar o bipe. A próxima retirada bem-sucedida grava uma tabela nova sobre o arquivo recuperável.

**Teste** Gravar duas retiradas, injetar uma falha de leitura só no reinício, publicar a cópia anterior e registrar uma terceira retirada. Conferir a proteção das três identidades após novo reinício.

**Correção e aceite** Distinguir primeira execução de leitura impossível. Sinalizar indisponibilidade, preservar o arquivo e suspender apenas as decisões dependentes até recuperar todas as retiradas.

<a name="a217"></a>
#### A217 · P1 · Recuperar uma versão anterior da fila pode reativar o despacho invalidado

**Prova em código** · Expedição · `server.js:1051–1081`, `server.js:1294–1304`, `server.js:2395–2401`.

A cópia da fila é a versão imediatamente anterior. Se o pedido saiu de Verificado e a invalidação foi a última gravação, a cópia contém o envio pendente sem a recusa. Um erro de leitura no reinício faz o servidor regravar a principal com essa cópia e processá-la. Se a situação já voltou a 24, a leitura atual permite despachar de novo.

**Teste** Enfileirar, invalidar em 9, voltar a 24, falhar uma leitura do arquivo principal e reiniciar sem outras gravações. Verificar quais operações a cópia recuperada tenta executar.

**Correção e aceite** Identificar a geração e conservar as invalidações em registro recuperável. Uma versão recuada exige reconciliação das operações duvidosas antes de executar. Se ambas as cópias falharem, preservar os arquivos e alertar.

<a name="a218"></a>
#### A218 · P1 · O aparelho dá por confiável uma resposta HTTP de erro

**Reproduzido** · Expedição · `public/12-sync-init.js:103–107`, `public/12-sync-init.js:193–201`, `public/12-sync-init.js:367–370`, `public/12-sync-init.js:469–485`, `public/11-modal-nav-busca-nf.js:74–95`.

A leitura usa o JSON sem validar o status e substitui listas ausentes por vazias. Libera o envio da base antiga, permite busca no Bling e pode marcar o histórico como completo.

**Teste** Respondi a `/sync/data` com 503 e um objeto de erro. A função de retorno recebeu sucesso e `baseConfiavel` passou de falso para verdadeiro.

**Correção e aceite** Validar status, listas e escopo da resposta antes de qualquer alteração ou confirmação. Distinguir 200 com listas vazias de 503, objeto vazio e histórico parcial. Manter a operação local identificada como pendente.

<a name="a219"></a>
#### A219 · P1 · Um download atrasado troca o estado mais recente e herda a hora dele

**Reproduzido** · Expedição · `public/12-sync-init.js:206–228`, `public/12-sync-init.js:312–340`, `server.js:2136–2142`.

Uma primeira passagem promove o pendente local a coletado sem comparar datas ou copiar `colTs`. Quando a segunda passagem compara os instantes, o estado já foi alterado. Um envio seguinte carrega a decisão antiga com o instante novo e ganha o desempate no servidor.

**Teste** Simulei um pacote local devolvido a pendente com `colTs=55` e resposta atrasada com coletado em 25. O resultado local foi coletado em 55. Repetir com os retornos em ordem e datas diferentes.

**Correção e aceite** Resolver a versão uma única vez e copiar estado, data, hora e observação como um conjunto. Enriquecimento de rastreio e NF não pode desfazer a retirada.

<a name="a220"></a>
#### A220 · P1 · O fechamento sem rede confirma a entrega antes de guardar o despacho

**Reproduzido** · Expedição · `public/09-fotos-problemas-finalizar.js:257–263`, `public/09-fotos-problemas-finalizar.js:302–306`, `public/09-fotos-problemas-finalizar.js:379–407`, `public/09-fotos-problemas-finalizar.js:431–449`, `public/05-bling-api.js:753–765`, `public/05-bling-api.js:786–789`.

Fechar localmente sem rede é uma decisão documentada. O aviso de sucesso aparece antes dos recibos e a tentativa alternativa usa temporizadores em memória. Se o celular fechar enquanto está offline, a reconciliação busca apenas o que foi coletado hoje. Amanhã pode devolver o pacote à lista de pendentes para nova coleta.

**Teste** Fiz todas as requisições do fechamento falharem. Recebi “1 entregues” com sinal de sucesso. Como teste de recuperação, encerrar o navegador antes do próximo envio e abrir no dia seguinte com a venda em 24.

**Correção e aceite** Preservar o fechamento offline e guardar a operação local com identidade, lote e confirmação pendente até o recibo do servidor. Exibir separadamente entrega física, envio e resultado no Bling. A retomada atravessa meia-noite e não repete uma operação concluída.

<a name="a221"></a>
#### A221 · P1 · Fotos obrigatórias não sobrevivem ao recarregamento antes do envio

**Prova em código** · Expedição · `public/03-storage-helpers-som.js:5–27`, `public/12-sync-init.js:5–36`, `public/12-sync-init.js:39–65`, `server.js:1989–1998`, `server.js:2364–2376`.

O armazenamento local descarta a foto de etiqueta e guarda textos vazios para o veículo antes de haver recibo. Quatro tentativas dependem da página aberta. Após falha, o aviso final vai para o console. Sem armazenamento externo configurado, o servidor confirma até a cópia apenas em memória.

**Teste** Fotografar, simular falha na segunda imagem do lote e reiniciar o navegador antes da nova tentativa. Repetir com o servidor sem armazenamento externo e reiniciá-lo. Conferir a disponibilidade real de cada foto.

**Correção e aceite** Guardar imagens pendentes em armazenamento local adequado ou fila durável do servidor, preservar as retentativas e só liberar a cópia após confirmação durável. Exibir quantas faltam e a possibilidade de recuperação.

<a name="a222"></a>
#### A222 · P1 · A segunda foto da mesma etiqueta pode substituir a primeira

**Prova em código** · Expedição · `public/12-sync-init.js:5–20`, `server.js:2004–2012`, `public/08-scan-etiquetas.js:429–446`, `public/10-dia-historico-calendario.js:646–651`.

A chave da imagem usa apenas etiqueta e data. Uma nova leitura legítima no mesmo dia grava sobre o mesmo objeto. Se a tentativa atrasada da primeira foto chegar por último, ela substitui a nova. Ao abrir outra data, o clique ainda procura a primeira ocorrência da etiqueta.

**Teste** Simular duas fotos diferentes antes e depois de uma retirada. Completar os envios em ordem inversa. Abrir também dois dias com a mesma etiqueta e verificar qual imagem aparece em cada registro.

**Correção e aceite** Gravar por empresa e identidade imutável do bipe e transmitir essa identidade ao abrir o histórico. Manter leitura das imagens antigas. As duas fotos conservam os vínculos em qualquer ordem.

<a name="a223"></a>
#### A223 · P2 · Uma queda prolongada do Supabase aumenta a memória do servidor sem limite de fotos

**Prova em código** · Expedição · `server.js:1986–2026`, `server.js:2029–2038`.

O limite de 500 imagens só é aplicado quando o armazenamento externo está desconfigurado. Quando está configurado e falha, cada nome novo adiciona uma imagem em memória. Um sucesso posterior não remove a cópia. A leitura prefere essa cópia mesmo depois da recuperação. Falta prazo explícito para o envio.

**Teste** Usar armazenamento simulado que falha para 501 nomes e depois aceita uma imagem corrigida. Medir tamanho do mapa, resposta de leitura e espera diante de uma chamada suspensa.

**Correção e aceite** Combinar fila durável, limite de memória, tempo máximo e remoção da cópia transitória após confirmação. A indisponibilidade deve aparecer na operação sem descartar a única cópia.

### Expedição · Bling, cota e entrada de pedidos

<a name="a224"></a>
#### A224 · P1 · A migração em massa muda pedidos sem validar a coleta

**Prova em código** · Expedição · `server.js:1572–1593`, `server.js:1603–1620`, `server.js:1276–1321`.

Ao executar a rotina antiga de migração, cada linha da listagem recebe mudança direta para 743515. Não há consulta atual do pedido, conferência do lote ou trava comum aos dois fluxos normais. A situação pode ter mudado durante o processamento da página. Não há evidência de uso recente dessa rotina.

**Teste** Só em simulador, listar dois pedidos em 24, cancelar o segundo enquanto o primeiro é tratado e deixar um deles sem bipe. Verificar as chamadas pretendidas.

**Correção e aceite** Retirar a escrita dessa rotina se a migração terminou. Se necessária, exigir seleção comprovada dos lotes e passagem pela decisão comum da fila. Zero mudanças em itens sem entrega, cancelados ou com situação incerta.

<a name="a225"></a>
#### A225 · P2 · A migração pula a página que mudou de posição e anuncia conclusão

**Prova em código** · Expedição · `server.js:1581–1592`, `server.js:1615–1620`.

Se o filtro de Verificado funciona, mudar os primeiros 100 de 150 pedidos reduz a lista a 50. Ao pedir a segunda página, recebe vazio. Uma resposta de erro sem lista também encerra o laço. Até uma interrupção por pausa pode ser seguida da mensagem de conclusão.

**Teste** Simular uma lista dinâmica de 150 registros e, separadamente, resposta 503 ou pausa na segunda consulta. Comparar restante, erros e mensagem final.

**Correção e aceite** Se a migração continuar necessária, congelar os IDs antes de alterar, registrar o ponto de retomada e distinguir pausa, falha e conclusão. Aposentar a rotina também elimina este risco.

<a name="a226"></a>
#### A226 · P1 · A busca por cartão aceita pedido fora de Verificado e para antes de atualizar a tela

**Reproduzido** · Expedição · `public/05-bling-api.js:519–534`, `public/05-bling-api.js:551–580`, `public/05-bling-api.js:600–602`.

A consulta do cartão confia nos filtros externos de loja e situação. Grava como pendente o pedido recebido e, havendo novidade, usa `data.data` embora a resposta local se chame `d`. O erro é silenciado antes do envio confirmado, da renderização e da busca de detalhe. A leitura decisiva no servidor ainda protege o PATCH.

**Teste** Simulei retorno com uma venda em situação 12. Ela ficou pendente localmente com situação 12. A instrumentação só registrou a mensagem inicial, sem envio confirmado. Repetir com uma venda válida nova e conferir que aparece de imediato.

**Correção e aceite** Usar a mesma validação da lista geral com verificação adicional de loja, montar IDs da resposta efetiva e exibir erro caso a atualização falhe. Cobrir também a primeira página cheia, pois a busca por cartão só pede uma.

<a name="a227"></a>
#### A227 · P1 · Resposta sem dados vira lista vazia confirmada e remove pendentes

**Reproduzido** · Expedição · `server.js:914–924`, `public/05-bling-api.js:615–623`, `public/05-bling-api.js:638–659`, `server.js:2189–2202`.

O intermediário troca corpo ilegível por objeto vazio mantendo o status HTTP. Na busca geral, um 200 sem `data` vira fim confirmado da lista. Sem coleta aberta, o aparelho apaga os pendentes do dia e publica remoções. Se a falha ocorrer depois da primeira página, a lista parcial também ganha confirmação.

**Teste** Respondi 200 com um objeto de erro a uma tela com um pedido. A lista caiu a zero e saiu `confirmado=true` com uma remoção. Repetir com JSON truncado e página dois ausente.

**Correção e aceite** Validar o formato e os identificadores em todas as páginas. Resposta inconclusiva conserva os ausentes e avisa da leitura incompleta. Manter a proteção já existente quando o teto de páginas é alcançado.

<a name="a228"></a>
#### A228 · P1 · Lista realmente vazia conserva os IDs da busca anterior

**Reproduzido** · Expedição · `public/05-bling-api.js:638–665`, `public/05-bling-api.js:877–878`, `public/12-sync-init.js:143–153`, `server.js:2189–2195`.

O caminho de zero pedidos retorna antes de zerar `ultimosIdsBling`. A tela envia o mesmo ID como removido e confirmado pelo Bling. O servidor prioriza a confirmação e o aparelho descarta a remoção ao receber sucesso. Um novo download pode trazer o pendente de volta.

**Teste** Simulei lista anterior com um ID e leitura válida seguinte com `data=[]`. O corpo enviado trouxe o ID nas duas listas. Verificar a próxima sincronização e um segundo aparelho.

**Correção e aceite** Derivar confirmação e remoções da mesma consulta concluída, inclusive vazia. O último pendente deve sair de todos os aparelhos e reaparecer só após nova confirmação real.

<a name="a229"></a>
#### A229 · P1 · Um aparelho atrasado consegue remover um pacote que outro já coletou

**Prova em código** · Expedição · `public/05-bling-api.js:837–854`, `server.js:2189–2205`, `server.js:2546–2556`.

O aparelho A fecha e despacha. B ainda tem a versão pendente e busca Verificados depois da mudança no Bling. O ID ausente vira remoção. O servidor apaga o pacote sem comparar seu estado atual, guarda em `pacotesSaidos` apenas se era pendente e bloqueia o reenvio comum. O bipe pode permanecer, porém a consulta sem pacote nem cópia de saída responde desconhecido.

**Teste** Em dois aparelhos, publicar coletado por A e enviar a remoção confirmada de B com lista atual vazia. Consultar Dia e `/info/expedido` antes e depois do reinício.

**Correção e aceite** Conferir a revisão e o estado do registro no servidor antes da baixa por ausência. Histórico, problema ou coleta posteriores à leitura de B devem permanecer recuperáveis e vinculados ao pedido.

<a name="a230"></a>
#### A230 · P1 · Dados antigos de NF e rastreio substituem a atualização do pedido

**Reproduzido** · Expedição · `public/05-bling-api.js:739–767`, `public/05-bling-api.js:909–912`, `public/12-sync-init.js:210–217`.

Se o Bling substitui a nota ou reemite a etiqueta no mesmo dia, a atualização restaura número, chave e rastreio anteriores sobre os recém-lidos. A busca complementar seleciona os pedidos sem NF. Ao reconstruir o estado também se perde `colTs`, usado para resolver alterações entre aparelhos.

**Teste** Devolvi uma venda conhecida com novos valores nos três campos. A tela permaneceu com os três antigos e `colTs` indefinido. Repetir com retorno que omite um campo para proteger a complementação legítima.

**Correção e aceite** Diferenciar omissão de substituição confirmada, comparar pelo vínculo atual e retirar a referência superada da leitura ativa. Guardar o histórico e preservar a hora da última decisão.

<a name="a231"></a>
#### A231 · P2 · Uma falha na consulta da NF pode ser guardada por duas horas como ausência

**Prova em código** · Expedição · `server.js:672–692`, `server.js:718–719`, `server.js:754–760`, `server.js:783–795`.

O detalhe do pedido ilegível vira objeto vazio. Se existe relação com a NF, mas falta o número e a segunda consulta falha, o retorno também pode ficar vazio ou só com a chave. A busca em lote grava espera de duas horas. O tratamento especial de erro na primeira chamada já evita isso para alguns status.

**Teste** Simular pedido com NF vinculada só por ID, detalhe da nota em 503 e resposta normal um minuto depois. Contar se o segundo lote volta a consultar. Repetir com JSON truncado.

**Correção e aceite** Aplicar a espera longa apenas à ausência comprovada. Diferenciar consulta indisponível, vínculo incompleto e NF confirmada. Repetir falhas transitórias respeitando a cota.

<a name="a232"></a>
#### A232 · P2 · Uma resposta de outro pedido pode liberar a mudança de situação

**Prova em código** · Expedição · `server.js:998–1023`, `server.js:1184–1187`, `server.js:1283–1285`, `server.js:1319–1321`.

A consulta decisiva exige situação numérica positiva, mas não verifica se o ID devolvido corresponde ao solicitado. Uma resposta trocada ou incompleta com situação 24 libera o envio para o ID original. Não foi observado retorno desse tipo no Bling real.

**Teste** No simulador, consultar A, devolver detalhe de B em 24 e repetir com o ID ausente. Verificar se houve tentativa de alteração de A pela fila e pelo plano alternativo.

**Correção e aceite** Exigir identidade coincidente e situação válida antes da decisão. Respostas divergentes deixam a operação pendente com motivo visível.

<a name="a233"></a>
#### A233 · P2 · Cada aparelho repete consultas de detalhes já carregados na hora do galpão

**Prova em código** · Expedição · `public/12-sync-init.js:522–528`, `public/05-bling-api.js:882–904`, `public/05-bling-api.js:159–178`, `server.js:432–439`.

Mesmo com NF e rastreio completos, cada tela ociosa prepara uma busca a cada dez minutos e solicita o detalhe de cada pedido ML ou Shopee sem marca FLEX. As consultas passam pelo mesmo controle de ritmo das operações. A atualização do serviço logístico é útil, porém os aparelhos não compartilham esse trabalho.

**Teste** Com três telas e 100 vendas elegíveis em cada uma, contar as chamadas solicitadas por rodada antes de eventuais pausas. O caminho agenda até 300 consultas de detalhe para os mesmos 100 pedidos.

**Correção e aceite** Consolidar por empresa e pedido, com prazo curto de atualização e prioridade para lacunas de uma leitura ativa. Compartilhar a resposta entre aparelhos sem perder mudanças de serviço nem bloquear despachos.

### Expedição · Histórico e expansão da operação

<a name="a234"></a>
#### A234 · P2 · O histórico coloca um bipe aberto dentro de um lote vazio

**Reproduzido** · Expedição · `public/10-dia-historico-calendario.js:564–577`, `public/10-dia-historico-calendario.js:603–622`, `public/10-dia-historico-calendario.js:664–685`.

Sem bipes ligados ao lote, a leitura antiga por horário tenta deduzir quais pertencem a ele. Isso se aplica também a lotes recentes que ficaram vazios após uma recusa. Se existir qualquer lote, a seção separada de bipes abertos deixa de ser exibida.

**Teste** Informei um lote corrigido para zero às 13h e um bipe aberto às 12h45 do mesmo cartão. A tela mostrou um pedido dentro do lote e omitiu a seção sem lote.

**Correção e aceite** Reservar a aproximação por horário aos registros legados identificados, indicando a incerteza. Separar os bipes sem vínculo mesmo em dias com lotes. O exemplo deve mostrar zero no lote e um aberto.

<a name="a235"></a>
#### A235 · P2 · O backup operacional perde os pedidos que acabaram de sair da lista

**Prova em código** · Expedição · `server.js:1662–1685`, `server.js:2061–2068`, `server.js:2194–2202`, `server.js:2548–2553`, `server.js:2572–2591`.

A recuperação só pelo arquivo exportado traz a marca de remoção, mas omite `pacotesSaidos`. Esse é o conjunto que permite reconhecer na bancada um cancelado já ausente da lista e informar ao Mover que ele esteve na Expedição. A divergência dura até o fim da janela de sete dias.

**Teste** Retirar um pendente pela atualização do Bling, registrar cancelamento, exportar e reconstruir um disco vazio só com as coleções exportadas. Comparar `canceladosInfo` e `/info/expedido` antes e depois.

**Correção e aceite** Incluir a coleção de códigos e o instante de saída no backup, validar sua restauração e preservar o prazo original.

<a name="a236"></a>
#### A236 · P2 · Uma empresa nova exige adaptar o app de coleta e o destino das fotos

**Prova em código** · Expedição e Mover · `public/01-constantes.js:15–17`, `public/05-bling-api.js:258–261`, `server.js:398–400`, `server.js:965–966`, `server.js:1636–1644`, `server.js:1963–1969`, `public/10-dia-historico-calendario.js:168–179`, `public/12-sync-init.js:564–570`. No Mover, `contrato-empresas.json:439` e `lib/checkout/fabrica-rotas-painel.js:155`.

A coleta separada só da Girassol é decisão explícita. O Mover já parametriza o destino da consulta. Para outra conta, faltam configuração única de lojas nos dois sentidos, situações, armazenamento e caminhos das fotos. Estado, arquivos e filas são únicos por processo. Miniaturas ainda usam um destino fixo mesmo quando o servidor recebe outra configuração.

**Teste** Em duas instâncias de teste com contas, discos e armazenamentos sintéticos distintos, usar o mesmo número de pedido. Verificar loja, fila, situação, consulta no Mover e miniatura após reinício.

**Correção e aceite** Começar por um perfil de implantação por empresa com disco próprio, mapas derivados de uma fonte e destino de fotos fornecido pelo servidor. Ativar a capacidade no Mover apenas quando a nova etapa estiver pronta. Preservar o fluxo direto das empresas sem coleta separada.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-shopee"></a>
### Shopee · Documentos do Full e importação no Bling

Os testes locais desta seção usaram os módulos do serviço e, para as rotas, os próprios manipuladores do Express em memória. Os pedidos, XMLs e ZIPs eram sintéticos. O disco ficava numa pasta temporária, e as chamadas de rede foram substituídas por respostas controladas. A prova alcança as decisões do programa. A efetivação no Bling e na Shopee e a configuração do Render permanecem sem medição.

<a name="a237"></a>
#### A237 · P1 · A confirmação de um lote pode dar baixa nas notas do lote seguinte

**Reproduzido** · Mover e Shopee · `modules/fbs-nf.js:620–633`, `server.js:155–162,209–216`. Consumidor no Mover em `toolbox-extensao/ct-nf.js:735–756`.

A extensão baixa A. Durante o processamento, o cron ou outra aba grava A+B no mesmo nome. A confirmação leva só o nome e relê o conteúdo atual. O serviço tira B da fila sem prova de envio ao Bling. A confirmação manual tem a mesma corrida.

**Teste** Rodei duas buscas, primeiro A e depois A+B. Confirmei no manipulador da extensão com o nome guardado da primeira busca. O resultado foi duas adicionadas e zero pendentes. Esperava uma adicionada e B pendente.

**Correção e aceite** Publicar lote imutável com versão no próprio nome, preservando a forma de chamada da extensão. Confirmar somente as notas daquele lote. Repetir a confirmação em duas abas deve acrescentar uma única vez. Lote desconhecido ou expirado deve pedir nova conferência.

<a name="a238"></a>
#### A238 · P1 · Busca curta substitui notas ainda pendentes

**Reproduzido** · Shopee · `server.js:107–113`, `modules/fbs-nf.js:608–635,698–735`.

Uma busca de um dia com uma nota nova substitui o arquivo da janela de 30 dias. Toda pendência mais antiga desaparece do estado da extensão até reaparecer em outra busca. Se já saiu da janela, depende de recuperação manual. Isso ocorre mesmo sem concorrência.

**Teste** Gravei um ZIP com uma nota pendente, depois rodei a rotina com um dia e outra nota. O ZIP ativo passou a conter uma única nota, sem a anterior.

**Correção e aceite** Preservar as pendências por loja, sentido e chave até confirmação ou baixa justificada. Mesclar as descobertas da rodada. Após busca curta, reinício e confirmação da nova, a anterior deve seguir disponível.

<a name="a239"></a>
#### A239 · P1 · Falha no disco é confirmada como importação registrada

**Reproduzido** · Mover e Shopee · `modules/fbs-nf.js:472–484,655–665`, `server.js:209–216`. Consumidor no Mover em `toolbox-extensao/ct-nf.js:756–765`.

O arquivo que evita reenvios é sobrescrito diretamente. A rotina engole a falha e devolve o total da memória. Na leitura, um arquivo cortado equivale a histórico vazio. A extensão só acusa falha se o servidor sinalizar erro HTTP.

**Teste** Simulei disco cheio em `writeFileSync`. O retorno indicou uma inclusão. A releitura mostrou zero inclusões efetivas. Repetir com JSON truncado deve preservar o arquivo para recuperação.

**Correção e aceite** Escrever em temporário e renomear, como no mapa de pedidos. Distinguir arquivo inexistente na primeira execução de erro de leitura. Em falha, manter a última versão íntegra, devolver erro à extensão e permitir repetir só o registro.

<a name="a240"></a>
#### A240 · P1 · Um ZIP ilegível vira zero notas para a extensão

**Reproduzido** · Shopee · `modules/fbs-nf.js:338–356,624–632,668–679,719–735`, `server.js:168–190`.

A abertura do ZIP da Shopee pode falhar e o lote desaparecer da contagem. Uma gravação interrompida do ZIP local produz o mesmo efeito na leitura. O diagnóstico especial do raio-X já reconhece a falha em `modules/fbs-raio-x.js:131–135`, mas o caminho normal diz que está em dia.

**Teste** Um arquivo inválido no download gerou sucesso com zero notas novas. Corrompi o ZIP em disco e a rota de estado respondeu `ok=true` e `precisa=false`.

**Correção e aceite** Contar falhas por arquivo e XML, validar o ZIP temporário antes da publicação e reter o anterior. Estado e confirmação devem sinalizar lote ilegível e bloquear baixa. ZIP válido sem novidade deve seguir silencioso.

<a name="a241"></a>
#### A241 · P1 · A loja recebe XML de outro emitente no lote de saída

**Reproduzido** · Shopee · `modules/fbs-nf.js:207–224,338–356,608–635`, `docs/shopee-fbs-mudancas-30-10-2026.md:34–43`.

A descoberta por frequência reconhece que um pacote pode misturar emitentes. A rotina confere apenas uma amostra para exibição. A seleção para o ZIP e para o mapa de pedidos usa o sentido e a chave, sem confrontar cada emitente com a empresa configurada.

**Teste** Forneci dois XMLs de saída, um do emitente configurado e outro distinto. Ambos entraram no ZIP da mesma loja. O teste prova a mistura na entrega à extensão. O resultado da importação externa é desconhecido.

**Correção e aceite** Para saídas, conferir emitente no XML e na chave contra o cadastro da loja. Isolar divergências para revisão, excluir da aprendizagem e do mapa, preservar as notas válidas. Definir regra própria para entradas que admitem emissor externo.

<a name="a242"></a>
#### A242 · P2 · Dois XMLs de mesmo nome viram um só no pacote

**Reproduzido** · Shopee · `modules/fbs-nf.js:341–362,624–632`.

A abertura descarta o caminho de cada arquivo. A montagem reutiliza o nome simples. A biblioteca substitui uma entrada com o mesmo nome mesmo quando as chaves são distintas.

**Teste** Dois ZIPs com um `item.xml` cada e chaves diferentes deram duas notas novas no resumo e só uma chave no ZIP gerado.

**Correção e aceite** Nomear cada XML pela identidade fiscal verificada e conferir a igualdade dos conjuntos antes de publicar. Duas chaves distintas precisam resultar em dois documentos. A mesma chave repetida deve aparecer uma vez.

<a name="a243"></a>
#### A243 · P2 · O limite de cinco mil registros recria pendências antigas

**Reproduzido** · Shopee · `modules/fbs-nf.js:479–484,610–613,655–665`.

O descarte usa a ordem de registro independentemente da janela ainda consultável. Quando houver mais de cinco mil notas do mesmo sentido na janela, as mais antigas voltarão como novas. O volume real por loja precisa de medição.

**Teste** Registrei 5.001 chaves sintéticas. A chamada contou 5.001 inclusões, guardou 5.000 e descartou a primeira.

**Correção e aceite** Particionar o histórico por período e consultar todos os períodos abrangidos, inclusive nas buscas retroativas. Repetir a mesma rodada com 5.001 notas já confirmadas deve produzir zero novas.

<a name="a244"></a>
#### A244 · P2 · O lote pode ultrapassar o limite que a extensão aceita

**Prova em código** · Mover e Shopee · `modules/fbs-nf.js:359–362,620–633`, `server.js:182–188`. Consumidor no Mover em `toolbox-extensao/ct-nf.js:735–745`.

O serviço agrupa todas as saídas em um único ZIP e todas as entradas em outro. A Toolbox interrompe antes de enviar qualquer arquivo acima de 3.000.000 bytes. A busca seguinte pode devolver o mesmo volume acrescido das novas vendas.

**Teste** Preparar XMLs válidos com pouca compressibilidade até obter um lote acima do limite. Verificar que a extensão recusa antes do envio e que nenhuma parte menor está disponível.

**Correção e aceite** Entregar lotes sucessivos dentro do teto, mantendo a interface de um ZIP por vez. Exibir separadamente um XML que exceda o limite sozinho. Confirmar e repetir até esgotar o conjunto sem pular notas.

<a name="a245"></a>
#### A245 · P1 · A instrução de recuperação manda desligar um campo obrigatório desde outubro

**Reproduzido** · Shopee · `modules/fbs-nf.js:105–146,227–251,566–592`, `test/erro-nao-e-sem-full.test.js:39–46`.

Com o envio do CNPJ ligado, qualquer erro de geração sem tarefa traz a instrução de desligá-lo. A orientação era válida antes da mudança de 30/10/2026. Em dezembro, segui-la remove o campo que o próprio aviso e o documento da Shopee consideram obrigatório.

**Teste** Em dezembro, simulei erro temporário com CNPJ configurado e envio ligado. A rotina sugeriu desligar a opção. O teste atual exige essa frase sem avaliar a data.

**Correção e aceite** Centralizar o texto e a decisão no mesmo calendário de São Paulo. Após a virada, erro genérico deve mostrar a etapa e recomendar nova tentativa ou conferência da configuração. Preservar a dispensa explícita de Full por loja.

<a name="a246"></a>
#### A246 · P1 · Falhas de geração, consulta ou download aparecem como rodada limpa

**Prova em código** · Mover e Shopee · `modules/fbs-nf.js:258–294,535–548,581–605,635–651`, `server.js:197–205,1666–1676`. Consumidor no Mover em `toolbox-extensao/ct-nf.js:663–667,688–707`.

Se um tipo gera tarefa e outro falha, os erros de geração saem do resultado. Na consulta de situação e download, recusas podem virar lista vazia. Se nada baixou, o retorno ainda pode ter sucesso. O cron imprime zero novas e a extensão olha só o HTTP da busca antes de ler o ZIP anterior. Com ZIP já existente, `estadoAtual` também omite o aviso de prazo.

**Teste** Simular dois tipos, um recusado e um disponível. Depois recusar o download do disponível e manter em disco um ZIP totalmente confirmado. Conferir que falta um aviso ao operador em cada etapa.

**Correção e aceite** Adicionar estado completo, parcial ou falho por loja com faltantes por tipo e tarefa, instante da última rodada íntegra e nova tentativa limitada às pendências. Preservar os campos consumidos hoje. O cron e a extensão devem apontar a falha mesmo com zero novas.

<a name="a247"></a>
#### A247 · P1 · Raio-X declara que a nota está fora do Bling sem receber uma lista

**Reproduzido** · Shopee · `modules/fbs-raio-x.js:80–90,155–185`.

Um corpo JSON válido sem a propriedade de dados vira lista vazia verificada. A conclusão categórica contraria a regra de declarar incompleta qualquer consulta inconclusiva.

**Teste** Injetei uma pendência e HTTP 200 com `{}`. O resultado foi `HA_NOTAS_REALMENTE_FORA_DO_BLING`.

**Correção e aceite** Exigir uma lista válida para concluir ausência. Repetir com dados ausentes, nulos e de tipo errado deve resultar em `INDETERMINADO`. Manter a confirmação da chave no detalhe para candidatos.

<a name="a248"></a>
#### A248 · P2 · A consulta por pedido esconde a segunda nota vinculada

**Prova em código** · Shopee · `modules/fbs-nf.js:374–389,462–469,635`, `server.js:1570–1587`.

O vínculo inclui entradas e saídas. A consulta inversa devolve a primeira chave encontrada sem informar o sentido. Se a mesma venda tiver duas notas ou um retorno com o mesmo pedido, a resposta singular depende da ordem de gravação. A listagem geral também se limita a 200 registros.

**Teste** Gravar entrada e venda com o mesmo pedido. Repetir invertendo a ordem e consultar o pedido. Verificar também 201 vínculos no modo de listagem.

**Correção e aceite** Guardar o sentido e devolver as candidatas com distinção de venda e devolução, mantendo o campo singular apenas para correspondência inequívoca. Paginar a listagem com indicação de continuação.

<a name="a249"></a>
#### A249 · P2 · Falha de leitura pode apagar o histórico de vínculos ao gravar uma nota nova

**Prova em código** · Shopee · `modules/fbs-nf.js:370–380,395–404,447–459`.

O mapa é publicado por renomeação atômica, mas qualquer falha na leitura anterior vira objeto vazio. Se a escrita seguinte funcionar, só os vínculos novos sobreviverão. Reconstruir pelos ZIPs ativos alcança apenas parte do passado.

**Teste** Ler um mapa existente simulando erro de entrada e saída na primeira tentativa. Permitir a gravação normal e conferir se o vínculo antigo foi substituído pelo novo.

**Correção e aceite** Tratar somente arquivo ausente na inicialização como mapa vazio. Preservar o original nas outras falhas e expor a interrupção do vínculo. Após a recuperação, a união deve manter o instante original de cada registro.

### Shopee e Mover · Toolbox nas contas do Bling

<a name="a250"></a>
#### A250 · P1 · Resposta desconhecida do importador libera a baixa do ZIP inteiro

**Reproduzido** · Mover e Shopee · Mover em `toolbox-extensao/tb-importacao.js:30–59`, `toolbox-extensao/ct-nf.js:627–634,747–757`. Shopee em `server.js:209–216`.

A extensão considera sucesso qualquer texto não vazio que não contenha a frase específica de recusa. Um aviso de indisponibilidade servido com HTTP 200 libera a confirmação de todas as notas. O servidor confia no nome do lote.

**Teste** Executei o interpretador real com o texto “Serviço indisponível, tente novamente”. Ele retornou zero falhas reais e corpo não vazio, as duas condições para registrar. A chamada externa foi avaliada por leitura do código.

**Correção e aceite** Exigir evidência positiva de processamento para cada nota ou conciliação das pendentes antes da baixa. Preservar a duplicata confirmada como presença válida. Corpo inesperado, vazio ou com menos resultados que documentos deve manter pendências.

<a name="a251"></a>
#### A251 · P1 · Nova loja Full herda a loja e a unidade da AMB na extensão

**Prova em código** · Mover e Shopee · Mover em `toolbox-extensao/tb-empresas.js:32–34`, `toolbox-extensao/ct-nf.js:451–463,616–622,670–691,767–770`. Shopee em `server.js:168–190`.

Hoje só a AMB tem os dois identificadores de importação Shopee na ficha da Toolbox. Habilitar outra loja sem essa dupla faz a extensão preencher os parâmetros da AMB. O vínculo local só é aprendido após a primeira operação. O identificador de empresa enviado na consulta de estado é ignorado pelo serviço. O efeito no ERP depende de como o Bling trata parâmetros de outra conta.

**Teste** Em uma ficha fictícia sem unidade Full, capturar os argumentos da importação com Bling simulado. Depois preencher a ficha e simular a abertura na conta errada em um navegador novo.

**Correção e aceite** Exigir os dados da própria ficha e confrontar a empresa ativa com o vínculo cadastrado antes de preparar o envio. Em divergência, indicar o cadastro a corrigir e manter as pendências. Preservar o fluxo atual da AMB.

### Shopee · NF do Bling, organização de envio e etiqueta

Vale preservar a exigência de igualdade exata do número do pedido da loja, a busca por janela reutilizada em todo o ciclo, a preferência por postagem quando disponível e a geração rápida de etiqueta quando a Shopee informa que o documento ainda precisa ser gerado.

<a name="a252"></a>
#### A252 · P1 · HTTP 503 pode registrar sucesso no envio da nota e na organização do envio

**Reproduzido** · Shopee · `modules/shopee-api.js:20–41,165–169,327–337,511–514`, `modules/sync-engine.js:43–50,89–96,186–189`, `server.js:1504–1515`.

Os dois caminhos aceitam um JSON sem a propriedade de erro mesmo quando a resposta HTTP indica indisponibilidade. O motor registra sucesso nas duas etapas. Se o histórico no Supabase estiver ativo e a gravação funcionar, o ciclo pode pular o pedido por seis horas. No reparo manual, a mesma resposta pode contabilizar nota trocada.

**Teste** Executei o motor com Bling simulado, pedido pronto e parâmetros de postagem válidos. O envio da NF e a organização receberam HTTP 503 com `{}`. O pedido terminou em sucesso e o registrador simulado recebeu dois sucessos.

**Correção e aceite** Validar o estado HTTP antes do resultado de negócio e definir resposta válida por operação. Resposta ambígua deve gerar conferência remota e pendência rastreável. Em 429, 503 e resposta incompleta, nenhum sucesso nem bloqueio de seis horas pode ser criado sem confirmação.

<a name="a253"></a>
#### A253 · P1 · A checagem de prontidão libera o envio quando a consulta falha

**Reproduzido** · Shopee · `modules/shopee-api.js:376–409`, `modules/sync-engine.js:64–75,82–91`.

A decisão documentada de tentar para evitar travamento entrega a última decisão à Shopee mesmo sem conseguir conferir o pedido. Há um segundo caminho que repete essa decisão no motor. A operação já tem novo ciclo automático, então é possível preservar a continuidade com um prazo curto e visível para a nova consulta.

**Teste** Induzi erro da API no detalhe. O resultado teve `pronto=true` e motivo de erro de consulta. Cobrir também uma exceção no próprio verificador. O efeito provado é a liberação local, sem afirmar que o marketplace aceita um pedido inválido.

**Correção e aceite** Criar estado de prontidão desconhecida e repetir a leitura em prazo limitado. Resposta inválida, falha de rede ou exceção devem deixar zero chamadas de organização até chegar uma confirmação.

<a name="a254"></a>
#### A254 · P1 · Cancelamento durante a validação da NF vira sucesso ou libera organização

**Reproduzido** · Shopee · `modules/shopee-api.js:411–442`, `modules/sync-engine.js:61–69,77–91`.

Durante os 30 segundos de validação, o pedido pode entrar em cancelamento. Sem dados de pacote, os estados cancelado e em cancelamento contam como envio já organizado e o motor considera sucesso. Com pacote ainda pronto, a checagem prioriza o pacote e permite chamar a organização.

**Teste** Para um pedido cancelado sem pacotes obtive `jaArranjado=true`. Para o mesmo estado com pacote pronto e ainda sem organização obtive `pronto=true`.

**Correção e aceite** Conferir primeiro a identidade e os estados impeditivos do pedido. Separar cancelado, em cancelamento e organizado. Nos dois casos, registrar impedimento, evitar organização e disponibilizar a pendência fiscal.

<a name="a255"></a>
#### A255 · P1 · Só o primeiro pacote decide a conclusão e recebe etiqueta

**Reproduzido** · Shopee · `modules/shopee-api.js:411–425,466–470,527–533,686–701`, `modules/sync-engine.js:77–80`, `server.js:943–957`.

Em um pedido com dois volumes, o primeiro já organizado encerra o pedido mesmo que o segundo ainda precise de envio. A etiqueta também escolhe o primeiro número e devolve o primeiro documento válido. O restante pode ficar fora da conferência no checkout.

**Teste** Com dois pacotes em estados diferentes, a rotina declarou o pedido organizado. No download simulado com dois números, foi solicitado apenas o primeiro e retornado um único documento. A frequência de pedidos divididos nas lojas é desconhecida.

**Correção e aceite** Controlar prontidão e resultado por pacote. Enquanto o consumidor receber só um arquivo, informar explicitamente que há múltiplos volumes e encaminhar para conferência. Só concluir quando todos os volumes aplicáveis tiverem resposta.

<a name="a256"></a>
#### A256 · P1 · A NF de um pedido Full com vínculo no Bling segue o fluxo de envio próprio

**Reproduzido** · Shopee · `modules/sync-engine.js:18–45`, `modules/shopee-api.js:262–287,445–464`.

A verificação de Full acontece apenas sem vínculo de NF no Bling. Se uma conciliação ou intervenção manual já ligou a nota, o motor tenta subir o XML e organizar a remessa que cabe à Shopee. Além disso, o detalhe consultado pela identificação não solicita explicitamente os pacotes que o classificador tenta ler.

**Teste** Simulei NF vinculada e classificador que responderia Full. O motor consultou o classificador zero vezes, tentou o envio de XML uma vez e chamou a organização uma vez.

**Correção e aceite** Resolver a responsabilidade logística antes de qualquer escrita, preferindo a consulta em lote com os campos necessários. Pedido Full confirmado, com ou sem NF vinculada, deve gerar zero tentativas de envio próprio. Identificação incompleta deve pedir nova conferência.

<a name="a257"></a>
#### A257 · P1 · Texto de duplicidade é aceito como prova de que a nota certa está no pedido

**Reproduzido** · Shopee · `modules/sync-engine.js:41–69,89–95`, `modules/shopee-api.js:385–396`, `server.js:1491–1511`.

Qualquer mensagem contendo um dos termos de duplicidade ou organização basta para o motor seguir. O detalhe seguinte pede status e pacotes e não confronta a identificação fiscal. A rotina de reparo já reconhece que a recusa de substituição pode exigir ação humana.

**Teste** Fiz o envio devolver uma exceção com “already”, com o pedido pronto. A organização foi chamada e a saída indicou sucesso sem leitura da nota existente. Repetir com nota anterior divergente e com documento coincidente.

**Correção e aceite** Interpretar códigos conhecidos e reconciliar a nota existente com a NF autorizada do pedido. Prosseguir automaticamente apenas quando houver correspondência. Divergência deve abrir revisão e manter o envio bloqueado.

<a name="a258"></a>
#### A258 · P1 · Mesmo número de loja em dois pedidos do Bling seleciona o primeiro sem conferência

**Reproduzido** · Shopee e Mover · `modules/bling-api.js:101–123,148–170,194–200`, `modules/sync-engine.js:18–26`. O Mover documenta a multiplicidade em `lib/checkout/cancelados-empresa.js:41–47`.

Um pedido duplicado no Bling pode ter uma cópia cancelada e outra ativa. O acerto exato de texto elimina resultados alheios, mas a busca direta escolhe o primeiro acerto e a janela guarda só um por número. A situação e a origem do candidato não entram na decisão.

**Teste** Entreguei dois registros com o mesmo número de loja e IDs distintos. Só o primeiro recebeu uma consulta de detalhe e sua nota seguiu para envio. Repetir com a ordem trocada e situações conflitantes.

**Correção e aceite** Guardar os candidatos e identificar o vínculo pelo canal, loja e situação válidos, aproveitando as páginas já lidas. Em ambiguidade, impedir o envio e mostrar os candidatos. A ordem das linhas da resposta não pode decidir a NF.

<a name="a259"></a>
#### A259 · P1 · XML divergente dos dados da NF é encaminhado à Shopee

**Reproduzido** · Shopee · `modules/bling-api.js:217–237,251–289`, `modules/shopee-api.js:311–325`.

A validação aceita qualquer início com um sinal de abertura de marcação. O conteúdo pode ser uma página HTML, um XML interrompido ou outra NF. A identificação usada no nome do arquivo vem do cadastro recebido separadamente.

**Teste** Simulei uma NF em situação autorizada com uma identificação no cadastro e outra no XML. A execução chegou ao envio do documento. A aceitação externa permanece desconhecida.

**Correção e aceite** Analisar a estrutura completa da NF e o protocolo aplicável, confrontar identidade fiscal e emitente esperado antes de preparar o arquivo. Para XML divergente, truncado ou HTML, exigir zero uploads e uma pendência com a causa.

<a name="a260"></a>
#### A260 · P2 · Etiqueta interrompida é entregue ao checkout como documento válido

**Reproduzido** · Shopee · `modules/shopee-api.js:542–588,617–631`, `server.js:947–957`.

O reconhecedor de ZPL considera suficiente um marcador, e o de PDF verifica o início. Dentro do ZIP, o nome de um texto pode bastar. O primeiro arquivo é o único lido e o estado HTTP do download não decide a validade.

**Teste** Um documento de 203 bytes com início de ZPL e sem término retornou formato ZPL e origem de documento disponível. Incluir PDF interrompido e ZIP com aviso textual antes de uma etiqueta válida.

**Correção e aceite** Exigir sucesso HTTP, integridade do arquivo compactado e documento completo. Procurar o arquivo correto no conjunto. Preservar ZPL com logotipo anterior ao primeiro bloco de impressão e os ZIPs com tamanhos no diretório central.

<a name="a261"></a>
#### A261 · P2 · Busca do Bling interrompida no teto vira pedido inexistente

**Prova em código** · Shopee · `modules/bling-api.js:148–179`, `modules/sync-engine.js:18–24`, `test/cron-acha-pedido-fora-do-topo.test.js:113–121`.

Após 15 páginas cheias, o motor sabe que a janela pode conter mais vendas, escreve um aviso e retorna ausência. O próximo ciclo recomeça no topo. Uma loja com 1.501 vendas na janela pode deixar a última fora do processamento até sair da janela automática. O teste já fixa o retorno nulo no teto.

**Teste** Colocar o alvo na posição 1.501, com todas as páginas anteriores completas, e executar dois ciclos consecutivos. Espera-se retomada com cota limitada.

**Correção e aceite** Preservar o teto de chamadas e distinguir pesquisa incompleta. Retomar por período menor ou posição persistida, com reaproveitamento entre pedidos e controle da cota por conta.

<a name="a262"></a>
#### A262 · P2 · Pedido antigo que se torna pronto sai da recuperação automática

**Prova em código** · Shopee · `modules/shopee-api.js:185–190,232–259`, `modules/sync-engine.js:111–130,142–164`.

Para envio e NF, a janela de sete dias considera a criação. Um pedido de oito dias liberado hoje após pendência fiscal ou indisponibilidade prolongada fica de fora. A janela do Bling também limita a antiguidade e só é montada para os pedidos detectados.

**Teste** Gerar uma venda de oito dias com atualização para pronto hoje. Repetir após uma parada de oito dias com pedido ainda pendente e sem atualização.

**Correção e aceite** Manter o ciclo diário barato, complementar com alterações recentes e uma fila persistida de pendências por pedido. Recuperar lacunas da parada em períodos menores fora do pico. Exibir a idade do mais antigo por loja.

<a name="a263"></a>
#### A263 · P2 · Observação do vendedor pode ser substituída se o campo faltar no detalhe

**Reproduzido** · Shopee · `server.js:485–496,509–522`, `test/nota-pedido.test.js:41–53`.

A fila por pedido protege duas chamadas simultâneas deste processo. Entretanto, uma resposta com o pedido correto e o campo de observação omitido é convertida para texto vazio. A escrita seguinte substitui a observação remota. O apagamento real depende de a Shopee omitir um campo que já tinha conteúdo.

**Teste** Respondi à leitura com o pedido correto sem a propriedade `note`. O serviço executou a escrita só com o texto novo e declarou sucesso.

**Correção e aceite** Distinguir observação explicitamente vazia de leitura incompleta conforme o contrato confirmado. Se houver dúvida, repetir a leitura e manter pendência. Preservar o texto original na concatenação e a fila por loja e pedido.

### Shopee · Valores do dashboard e cancelamentos

<a name="a264"></a>
#### A264 · P1 · A margem pode receber o repasse de outra venda

**Reproduzido** · Shopee e Mover · `modules/shopee-api.js:725–734`, `server.js:1157–1179`. Mover em `lib/checkout/vendas-dia.js:362–369,389–392,407–434`.

O detalhe do pedido é associado pelo número, mas o repasse é atribuído ao número solicitado mesmo quando a resposta identifica outra venda. Ao extrair só os valores, o servidor elimina a evidência da divergência. A conferência aritmética do dashboard pode fechar com os números do outro pedido.

**Teste** Solicitei A e simulei resposta de repasse identificada como B com comissão de R$ 7. A rota de margem devolveu R$ 7 em A. A ocorrência desse tipo de divergência na API real é desconhecida.

**Correção e aceite** Conferir a identidade retornada antes de extrair os valores e validar a estrutura da resposta. Dado divergente fica pendente com motivo, sem substituir valores confirmados. Aplicar a mesma verificação no contrato individual.

<a name="a265"></a>
#### A265 · P1 · Lista incompleta de vendas chega como completa, com valores inventados

**Reproduzido** · Shopee e Mover · `server.js:1060–1105`. Mover em `lib/checkout/fase-direta.js:164–181,187–204`.

Se a lista indica continuação sem cursor, a coleta termina. Se a Shopee omite parte do detalhe, o lote continua válido desde que a chamada tenha respondido sem erro. Total ausente vira zero e itens incompletos ganham quantidade um e valor zero. No Mover, a venda provisória pode entrar nesses termos, e mesmo a indicação explícita de parcialidade não aparece no resumo da coleta.

**Teste** Listei dois pedidos com indicação de mais páginas e sem cursor. Forneci detalhe de um, sem total e com um item vazio. O resultado trouxe dois listados, um devolvido, `parcial=false`, total zero e uma unidade a zero.

**Correção e aceite** Comparar os números solicitados e devolvidos, validar continuação, conservar ausências e indicar pendências por pedido. O Mover deve exibir a cobertura e repetir as lacunas, preservando brindes com valor explicitamente zero.

<a name="a266"></a>
#### A266 · P1 · Varredura de cancelados pode encerrar sem cobrir a janela

**Reproduzido** · Shopee e Mover · `modules/shopee-api.js:185–214,240–249`, `server.js:1129–1137`. Mover em `lib/checkout/cancelados-empresa.js:31–40`.

A rotina já divide por data de atualização e marca o teto de 50 páginas. Mas um erro HTTP sem campo de erro ou uma página sem cursor com continuação declarada termina a fatia sem marcar corte. Quando o teto é corretamente sinalizado, o Mover ainda lê só a lista de números. Um cancelamento ausente pode continuar no faturamento até outra conciliação.

**Teste** Simulei 503 com JSON vazio e obtive zero cancelados sem alerta. Simulei um pedido e continuação sem cursor e obtive um único registro sem alerta. Conferir o consumidor com a marca explícita de truncamento.

**Correção e aceite** Tratar ausência de lista, cursor faltante ou repetido e teto como cobertura incompleta. O consumidor deve aproveitar cancelamentos confirmados, manter a janela aberta e refazer somente os trechos incompletos.

### Shopee · Devoluções, rastreio e recebimento

<a name="a267"></a>
#### A267 · P1 · Consulta recusada vira pedido inexistente ou retorno ainda em trânsito

**Reproduzido** · Shopee e Devoluções · `server.js:1246–1270,1722–1757,1813–1826`. Devoluções em `lib/shopee-proxy.js:123–138`.

Uma recusa no detalhe do pedido gera resposta de sucesso dizendo que a venda inexiste na loja. Na consulta de chegada, erros de listagem e detalhe ficam nos passos, enquanto o resultado principal afirma que ainda não consta chegada. O bipe pode esgotar as alternativas sem informar a indisponibilidade.

**Teste** Com respostas negativas da API, a busca por pedido declarou inexistência e a de devolução respondeu `ok=true` e chegada falsa.

**Correção e aceite** Distinguir ausência verificada de consulta indisponível nas duas interfaces. Em falha, preservar o último resultado datado e devolver estado desconhecido. Exibir a etapa e permitir nova tentativa no Devoluções.

<a name="a268"></a>
#### A268 · P1 · Um índice parcial substitui o índice de rastreio válido

**Reproduzido** · Shopee · `server.js:788–820,831–869,1284–1296`.

Ao receber recusa na listagem, o construtor interrompe aquela fatia e segue para a próxima. Pedidos sem detalhe também deixam de chegar à busca de rastreio porque falta o status do pacote. O índice resultante é publicado por até 30 minutos. A métrica de quem nunca postou inclui os casos sem detalhe.

**Teste** Com a Shopee recusando as chamadas, o bipe recebeu uma consulta bem-sucedida com índice de zero cancelados e nenhum rastreio. Repetir com um índice anteriormente preenchido e uma única página recusada.

**Correção e aceite** Registrar a cobertura de cada etapa, distinguir logística desconhecida de postagem inválida, preservar o último índice íntegro e indicar quando a consulta negativa exige reconferência.

<a name="a269"></a>
#### A269 · P2 · Índice de insucesso usa outra data e outro teto para os mesmos cancelamentos

**Prova em código** · Shopee · `server.js:788–802,874–889`, `modules/shopee-api.js:185–214`.

Um pedido criado há 61 dias e cancelado ontem entra na varredura de cancelamentos por atualização, mas fica fora do índice padrão usado para o bipe. O índice também para na sexta página de cada fatia sem indicar se ainda existe continuação.

**Teste** Simular o cancelamento recente de uma compra antiga e colocar outro na posição 601 de uma única fatia. Comparar os cancelados candidatos nos dois caminhos.

**Correção e aceite** Reutilizar a listagem por atualização e sua indicação de cobertura. Completar o índice em segundo plano com retomada limitada. O bipe deve localizar os dois ou informar cobertura pendente.

<a name="a270"></a>
#### A270 · P2 · Consulta curta serve de resposta para pesquisa de 120 dias

**Reproduzido** · Shopee · `server.js:1196–1200,1284–1293,1336–1339,1394–1398`.

O cache da lista dura dez minutos por loja e ignora o período solicitado. O índice de rastreio faz o mesmo com duração de 30 minutos. Quem pede uma janela maior recebe uma amostra menor, e a sequência inversa pode exibir devoluções anteriores ao recorte.

**Teste** Solicitei um dia e depois 120 dias para a mesma loja. Houve uma única chamada externa simulada e a segunda resposta veio do cache de um dia.

**Correção e aceite** Guardar a cobertura efetiva e recortar apenas quando a janela solicitada estiver coberta. Testar as duas ordens de consulta e um segundo estabelecimento em paralelo.

<a name="a271"></a>
#### A271 · P2 · A consulta individual ignora a segunda página e a lista coletiva também pode ser cortada

**Reproduzido** · Shopee · `server.js:1341–1368,1396–1404,1715–1745`.

A busca individual pede só a primeira página de cada fatia de quinze dias. A coletiva permite sete páginas por fatia, mas não informa que atingiu o teto com continuação. A pessoa pode encontrar um pedido na lista e receber ausência de devolução ao consultar a chegada.

**Teste** Retornei uma primeira página com continuação e sem o pedido procurado. A rota individual encerrou com sucesso, sem identificação de devolução e chegada falsa. Acrescentar o alvo na página seguinte e repetir na oitava página da coletiva.

**Correção e aceite** Compartilhar um paginador que trate a base da conta, a continuação e a resposta parcial. Um teto atingido deve impedir uma conclusão negativa definitiva e a substituição da lista inteira em cache.

<a name="a272"></a>
#### A272 · P1 · O detalhe ignora a devolução escolhida quando a venda tem mais de uma

**Reproduzido** · Shopee · `server.js:1742–1756,1760–1766,1813–1820`.

A consulta usa a primeira devolução encontrada por pedido antes de considerar o identificador explícito da solicitação. Um retorno concluído e outro aberto da mesma venda podem trocar de status na consulta.

**Teste** Solicitei a segunda devolução e forneci a primeira na lista. O serviço devolveu a identificação da primeira e a chegada dela.

**Correção e aceite** Priorizar a solicitação explícita, verificar se pertence à venda e sinalizar ambiguidade quando houver várias sem escolha. A ordem da listagem não pode alterar o resultado.

<a name="a273"></a>
#### A273 · P1 · Falha de entrega pode virar a data física de chegada ao estoque

**Reproduzido** · Shopee · `server.js:1760–1766,1773–1804,1813–1824`.

A busca de horário aceita qualquer texto contendo termos amplos de entrega ou chegada. Até uma tentativa frustrada satisfaz o filtro. A consulta também encerra no primeiro retorno com conteúdo, mesmo sem um evento conclusivo.

**Teste** Com o detalhe indicando chegada e histórico contendo apenas “delivery failed”, a rota apresentou a hora dessa falha como data física de recebimento.

**Correção e aceite** Vincular o evento à devolução e reconhecer somente estados terminais confirmados da logística reversa. Manter a chegada sem horário exato quando faltar evidência. Eventos de saída, passagem por centro de distribuição ou falha devem deixar a data vazia.

<a name="a274"></a>
#### A274 · P2 · A devolução seleciona o SKU pai mesmo com variação identificada

**Prova em código** · Shopee e Mover · `modules/shopee-devolucoes-detalhe.js:27–31`, `server.js:428–435,1238–1242`. Mover em `lib/shopee-devolucoes.js:58–61`.

O anúncio da venda e o coletor financeiro preferem a variação. As listas para o bipe e o retorno por insucesso preferem o SKU pai. Quando duas voltagens têm o mesmo cadastro pai, a informação entregue à triagem perde a distinção.

**Teste** Informar o mesmo produto pai em duas variações com SKUs distintos. Comparar anúncio, lista de devoluções e pedido cancelado.

**Correção e aceite** Preservar os dois campos, priorizando a variação identificada e usando o pai como alternativa. Cada produto deve chegar à triagem com a mesma identificação da venda.

### Shopee · Cota, continuidade e provas de regressão

<a name="a275"></a>
#### A275 · P1 · Uma loja lenta segura o cron e as operações manuais das três

**Prova em código** · Shopee · `modules/shopee-api.js:240–244,282–287,327–334`, `modules/bling-api.js:55–68`, `modules/sync-engine.js:61–62,182–209,216–222`, `server.js:1427–1439,1627–1653`.

As lojas são atendidas em série sob uma trava global. Listagem, detalhe, envio do XML e buscas normais do Bling não têm limite de tempo próprio. Mesmo com rede rápida, dez uploads novos na primeira loja já consomem pelo menos 320 segundos só nas esperas. Isso ultrapassa o intervalo crítico de cinco minutos. O disparo seguinte é descartado.

**Teste** Simular dez uploads novos e medir o início da segunda loja com relógio controlado. Depois manter uma resposta da primeira loja pendente e tentar um ciclo manual na segunda.

**Correção e aceite** Aplicar prazo por chamada e orçamento por loja, com trava compartilhada entre operações da mesma loja. Persistir a etapa de validação e retomar sem reenviar o XML. As demais contas devem continuar atendidas durante o prazo crítico.

<a name="a276"></a>
#### A276 · P2 · O ciclo sem acesso aos pedidos prontos declara zero erros

**Reproduzido** · Shopee · `modules/sync-engine.js:145–169,211–212`, `server.js:74,1633–1639`.

Se a primeira lista vier vazia e a consulta de pedidos prontos falhar, a falha fica no console. O resumo diz que não há pendentes, o agendador descarta o resultado e o indicador de saúde informa apenas que o processo responde.

**Teste** Simulei primeira lista vazia e exceção 502 na segunda. O motor retornou zero detectados, zero erros e nenhum erro geral.

**Correção e aceite** Registrar por loja a cobertura das duas listas, horário do último sucesso completo e idade das pendências. Manter a parte disponível em execução e mostrar o atraso sem depender da leitura do console.

<a name="a277"></a>
#### A277 · P1 · A espera local permite rajadas e ignora o prazo do Bling

**Reproduzido** · Shopee · `modules/bling-api.js:14–26,36–60,86–96`, `test/bling-porteiro.test.js:25–37`.

Sem resposta do coordenador central, chamadas simultâneas calculam a espera com a mesma referência e saem juntas. No 429, o prazo informado é encaminhado ao coordenador, mas a contingência local sempre dorme 1,2 segundo. Isso consome cota justamente quando o controle central está indisponível.

**Teste** Sem coordenador, disparei uma chamada e cinco concorrentes. As cinco saíram no mesmo milissegundo cerca de 400 ms depois. Em outro ensaio, uma resposta pedindo pausa de 120 segundos gerou três esperas programadas de 1,2 segundo.

**Correção e aceite** Reservar horários em fila por conta e aplicar localmente o prazo informado pelo Bling. Adiar a pendência se a pausa ultrapassar o orçamento do ciclo. Preservar a comunicação com o coordenador e a continuidade das outras lojas.

<a name="a278"></a>
#### A278 · P2 · A deduplicação do Supabase ignora a empresa

**Prova em código** · Shopee · `modules/supabase-log.js:54–69,79–98`, `modules/sync-engine.js:186–189`, `server.js:1598–1608`.

O histórico grava a loja, mas a consulta de sucesso recente filtra apenas por pedido, etapa, estado e tempo. A união dos logs também omite a loja. Se duas contas tiverem o mesmo número, o sucesso de uma pode impedir a outra por seis horas. A possibilidade de colisão real ou de Supabase ativo neste serviço não foi verificada.

**Teste** Simular na base uma organização concluída em uma loja e consultar outra com o mesmo número. Incluir dois registros no mesmo minuto, um exclusivamente local.

**Correção e aceite** Incluir a loja no contrato de consulta, nos filtros e na identidade dos eventos. Preservar tentativas distintas do mesmo minuto e testar o funcionamento sem Supabase.

<a name="a279"></a>
#### A279 · P2 · Reinício perde a fila de correção de notas já postadas

**Prova em código** · Shopee · `server.js:1489–1515,1520–1556`.

O lote de reparo e suas recusas existem apenas na memória. Um deploy após a terceira nota de um lote maior perde a lista restante. O status é global para as lojas. Repetir o lote pode fazer uma nota já trocada aparecer como recusa manual.

**Teste** Interromper uma execução simulada após três de cinco e reiniciar. Consultar o andamento nas duas lojas, incluindo a hipótese de queda entre aceite remoto e gravação local.

**Correção e aceite** Guardar lote, loja, progresso e resultados de cada item em disco de forma atômica. Após reinício, reconciliar as operações incertas antes de repetir e retomar somente as pendentes. Preservar o reparo sem organizar remessa.

<a name="a280"></a>
#### A280 · P2 · Escritas podem ser repetidas automaticamente após perda de resposta

**Prova em código** · Shopee · `modules/shopee-api.js:20–55,148–169,511–514`, `server.js:509–522`, `modules/fbs-nf.js:250–254`.

O mesmo tratamento de falha transitória cobre leituras, organização da remessa, geração de documentos e substituição da observação. Se a primeira gravação for recebida mas a conexão cair, o código pode reenviar o mesmo comando mais três vezes. A criação efetiva em duplicidade depende do comportamento remoto.

**Teste** Simular uma organização aceita seguida de conexão encerrada, com o detalhe já mostrando remessa organizada. Contar quantas escritas acontecem antes da releitura.

**Correção e aceite** Manter as tentativas automáticas para leituras. Após uma escrita de resultado incerto, consultar o estado aplicável ou usar idempotência documentada antes da próxima escrita. Preservar mudanças intermediárias da observação do vendedor.

<a name="a281"></a>
#### A281 · P2 · Duas rotinas podem renovar a mesma conta em paralelo e perder continuidade

**Prova em código** · Shopee · `modules/shopee-api.js:69–84,97–141`, `modules/token-manager.js:14–32,53–74`, `server.js:540–546,878–889`.

A decisão de manter um único serviço responsável pela renovação é adequada. Dentro dele, o índice de rastreio e o ciclo de envio podem ler ao mesmo tempo o mesmo estado vencido antes da primeira resposta. Também há escrita direta no arquivo ativo e o caminho da Shopee aceita resposta incompleta sem erro explícito. A loja pode precisar de intervenção para retomar o serviço.

**Teste** Usar arquivos descartáveis e duas chamadas simultâneas com renovação simulada e atrasada. Repetir com resposta incompleta e erro de escrita. Verificar apenas a quantidade de renovações e a continuidade da operação.

**Correção e aceite** Compartilhar a operação em andamento por provedor e empresa, validar a resposta inteira e publicar por renomeação atômica. Uma renovação deve atender todos os solicitantes da conta. Falha de persistência deve alertar a operação.

<a name="a282"></a>
#### A282 · P2 · O teste da rota de devoluções pode passar com a rota real quebrada

**Prova em código** · Shopee · `test/rota-devolucoes-nao-duplica.test.js:22–39,50–79`, `server.js:442–455,1185–1208`.

O teste constrói outro servidor Express com duas rotas escritas no próprio teste. Uma regressão na ordem ou na passagem entre os manipuladores reais não altera o que ele exercita.

**Teste** Em cópia descartável, suprimir o encaminhamento da primeira rota real. A bateria substituta ainda chama o aplicativo local criado no teste.

**Correção e aceite** Montar a aplicação real com chamadas externas simuladas e testar lista normal, modo cru, pedido e rastreio nas três lojas. A mutação precisa ser detectada.

<a name="a283"></a>
#### A283 · P2 · Os testes do aviso de CNPJ exercitam cópias da decisão

**Prova em código** · Shopee · `test/lembrete-cnpj-30-out.test.js:69–92,245–265`, `test/erro-nao-e-sem-full.test.js:24–46,64–79`, `scripts/verifica.js:73–78`.

As funções do teste reproduzem parcialmente a decisão e as demais verificações procuram frases no fonte. Isso preserva uma orientação vencida. A bateria de execução também deixa de fora `scripts/teste-fbs-cnpj.js`, que recebe apenas verificação estática.

**Teste** Executar a função real com relógio controlado antes e depois da meia-noite de São Paulo, sem CNPJ, com configuração explícita, com histórico descoberto e com recusa temporária.

**Correção e aceite** Substituir as cópias por chamadas reais e incorporar o teste adicional à bateria executada. Alterar a virada ou remover o aviso do resultado com ZIP deve quebrar um teste comportamental.

<a name="a284"></a>
#### A284 · P2 · O verificador pode aprovar sem executar o analisador de variáveis

**Prova em código** · Shopee · `scripts/verifica.js:30–41,74–79`, `package.json:6–20`.

O comando descarta o código de saída do ESLint e decide pela presença de palavras no texto. Uma falha como `npm error` em minúsculas, sem os termos procurados, entra como etapa bem-sucedida. O pacote também não fixa o analisador.

**Teste** Simular um executável que sai com código 1 e imprime apenas `npm error unavailable`. A etapa deve bloquear a aprovação independentemente do idioma da saída.

**Correção e aceite** Fixar a dependência de desenvolvimento e tratar o código de saída como obrigatório. Testar erro do executável, variável ausente, execução limpa e bateria de testes vazia.

<a name="a285"></a>
#### A285 · P2 · O modo de testes ainda inicia a atualização de rastreios

**Prova em código** · Shopee · `server.js:874–889,1645–1653,1665–1667`, `scripts/verifica.js:46–51`.

O desligamento do cron cobre as agendas de sincronização e Full. Os temporizadores do índice continuam ativos após 15 segundos e a cada 25 minutos. O ensaio curto normalmente termina antes, mas um servidor de testes mais longo pode disparar trabalho de integração.

**Teste** Com agendamentos desativados, avançar um relógio falso por 26 minutos e contar chamadas ao construtor com cliente externo totalmente simulado.

**Correção e aceite** Subordinar também esses temporizadores ao modo sem tarefas externas. Deixar explícito no log quais agendas estão ativas e provar zero atualizações em uma hora simulada de testes.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-retorno"></a>
### Devoluções · Estoque, conserto e peças retiradas

Os casos reproduzidos abaixo usaram Node local, dados inventados e os módulos ou as rotas do repositório. Nos ensaios de banco subi dois processos do aplicativo, PostgreSQL 16.2 descartável pelo `test/_postgres-descartavel.js` e PostgREST 14.5. Apliquei ao esquema exportado em 20/11 as migrações de 08/12 e 13/12. Nos demais ensaios simulei os serviços e recursos necessários, incluindo Bling e XML. Nenhum resultado afirma o estado do banco implantado. Uma segunda chamada observada comprova o envio repetido pelo aplicativo. O efeito no saldo real depende do Bling.

<a name="a286"></a>
#### A286 · P1 · A quantidade corrigida pelo administrador é ignorada ao recuperar uma peça

**Reproduzido** · Devoluções · `amb-devolucoes/public-AMB/js-AMB/defeitos-ficha.js:1868–1874,1949–1955`, `lib/defeitos-ciclo.js:1544–1557,1605–1610`.

Pedido de 5 unidades. O administrador troca para 2 e confirma. A tela envia ação e quantidade. O servidor valida 2 e só grava a correção se receber também o SKU. O POST de estoque envia as 5 originais.

**Teste** Executei a rota de decisão com esse corpo e capturei 5 na entrada. Cobrir também a correção de 2 para 5 e o relançamento após recusa.

**Correção e aceite** Gravar a quantidade confirmada na reserva independentemente de editar o SKU. Pedido, histórico e único POST devem refletir as 2 unidades.

<a name="a287"></a>
#### A287 · P1 · Uma falha incerta repete a entrada de estoque como se fosse limite de cota

**Reproduzido** · Devoluções · `lib/defeitos-ciclo.js:196–213,224–228,1605–1613`.

A condição de repetição inclui qualquer mensagem contendo “requisi”. HTTP 503 com “Falha na requisição” provocou um segundo POST em três segundos. O segundo sucesso apagou a dúvida sobre o primeiro. A reserva impede uma segunda autorização do pedido, mas ambos os envios ocorrem dentro da primeira.

**Teste** Simulei 503 com essa mensagem seguido de sucesso. Capturei dois movimentos iguais. Repetir com queda após aplicação, 408, 429 e recusa definitiva.

**Correção e aceite** Repetir automaticamente somente diante de recusa comprovada, com política única de cota por conta. Falha incerta conserva a reserva e exige conciliação, com apenas um envio.

<a name="a288"></a>
#### A288 · P1 · Falha na busca de SKU numérico desvia a recuperação para outro produto

**Reproduzido** · Devoluções · `lib/defeitos-ciclo.js:112–140,171–176,197–201`.

Devolvi 503 na busca pelo código, seguido de um único produto diferente no filtro por GTIN. O cliente converteu a falha em lista vazia e aceitou o outro ID até com GTIN divergente. Confirmar o código desse outro produto só confirma que ele existe.

**Teste** Na rota de decisão, SKU de 13 dígitos, falha na consulta exata, candidato B com outro GTIN. O POST usou B. Incluir lista truncada, detalhe indisponível e dois IDs para o mesmo EAN.

**Correção e aceite** Separar erro de resultado vazio. Só usar a via alternativa após busca conclusiva e correspondência conferida no cadastro. Identidade incerta mantém a pendência sem mover saldo.

<a name="a289"></a>
#### A289 · P1 · Duas solicitações para a mesma recuperação podem gerar duas entradas

**Prova em código** · Devoluções · `amb-devolucoes/public-AMB/js-AMB/defeitos-ficha.js:1696–1711`, `lib/defeitos-ciclo.js:1246–1266,1565–1576,1605–1610`, `sql/schema-producao-2026-11-20.json:18–30`.

Dois envios do mesmo conserto criam pedidos distintos. O estado anterior é conferido pelo ID do pedido, e cada um pode receber autorização e movimentar o estoque. O esquema versionado permite repetir a referência ao defeito. A aprovação de ambos depende da operação.

**Teste** A criação duplicada retornou 200 nas duas tentativas na AMB e Girassol com banco local. O efeito da dupla aprovação foi rastreado no código. Testar duas autorizações com Bling simulado e duas recuperações legítimas de unidades diferentes.

**Correção e aceite** Identificar a solicitação e reservar as unidades da ficha numa transação. Reenvio recupera o mesmo pedido. A soma das autorizações fica limitada ao saldo recuperável, com descarte concorrente coberto.

<a name="a290"></a>
#### A290 · P1 · Recuperar parte de uma ficha encerra todas as unidades dela

**Prova em código** · Devoluções · `amb-devolucoes/public-AMB/js-AMB/defeitos-ficha.js:1636,1696–1706`, `lib/defeitos-ciclo.js:777–785,914,1636–1675`.

Ficha com três peças defeituosas, uma recuperada. O pedido registra uma, mas a autorização troca o estado da ficha inteira e o mapa histórico classifica pelo ID da ficha. As outras duas ficam fora do saldo ativo.

**Teste** Autorizar uma de três e recarregar as abas de defeitos e recuperadas. Repetir com uma recuperação seguida de descarte das demais.

**Correção e aceite** Manter saldo e movimentos por unidade ou dividir a ficha ao realizar uma saída parcial. Uma recuperada e duas pendentes devem continuar visíveis, sem alterar os doadores.

<a name="a291"></a>
#### A291 · P1 · O conserto pode terminar sem registrar de onde veio a peça

**Prova em código** · Devoluções · `lib/defeitos-ciclo.js:1268–1285`, `server.js:4748–4762`, `amb-devolucoes/lib-AMB/compat-AMB.js:1414–1425`.

A retirada do doador acontece depois do pedido ou conserto. O resultado da gravação é ignorado e exceções também permitem sucesso. A ficha pode indicar que uma peça já retirada continua disponível. O pedido contém informação útil à reconciliação.

**Teste** Recusar a inserção do segundo doador, com o primeiro aceito. Reabrir ambas as fichas e repetir a operação.

**Correção e aceite** Gravar o vínculo e as retiradas juntos ou registrar pendência durável por doador. Corrigir a pendência uma vez, sem duplicar a primeira retirada e sem apagar a sucata.

<a name="a292"></a>
#### A292 · P1 · A consulta de doadores nunca preenche o bloco de conserto na AMB e na Girassol

**Prova em código** · Devoluções · `public/js/triagem.js:574–608`, `amb-devolucoes/lib-AMB/compat-AMB.js:1429–1430`, `amb-devolucoes/lib-AMB/supabase-AMB.js:973–984`, `server.js:4631–4667`.

A tela procura `itens` com local, quantidade, defeito e peças retiradas. A fábrica entrega `unidades` com nomes de colunas brutos. Mesmo com um doador o bloco fica oculto. Há também diferença no filtro da fábrica, que inclui triagens pendentes. Apenas renomear a lista ofereceria doadores antes da conclusão fiscal.

**Teste** Cadastrar um doador disponível, um pendente e um já recuperado. Abrir Problema nas três empresas. Conferir o conteúdo retornado e as opções visíveis.

**Correção e aceite** Usar a classificação do ciclo e um mesmo formato de resposta. Só o doador disponível deve aparecer, com local e retiradas anteriores.

<a name="a293"></a>
#### A293 · P2 · Uma consulta atrasada pode substituir o doador do pacote atual

**Prova em código** · Devoluções · `public/js/triagem.js:419–444,574–608,676–686`.

Abrir Problema em A e logo depois em B. Se a consulta de A terminar por último, ela reescreve as opções de doador de B. O conserto usa o ID selecionado naquele bloco. O isolamento da bipagem do passo 06 não cobre esse retorno assíncrono.

**Teste** Atrasar a resposta de A até depois de B e conferir o doador enviado em Consertei.

**Correção e aceite** Vincular a consulta ao pacote, ao modal e ao SKU ainda selecionados. Uma resposta vencida não altera opções ou seleção.

### Devoluções · NF de entrada, FULL e registro fiscal

<a name="a294"></a>
#### A294 · P1 · O FULL pode vincular automaticamente uma NF cujo XML indica outra venda

**Reproduzido** · Devoluções · `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:429–452,478–501,2264–2275`.

Mesmo SKU e preço dão cinco pontos. Quando o XML referencia outra venda, a pontuação permanece. Em empate vence a primeira candidata. O efeito alcança a varredura automática e libera o vínculo usado no estoque.

**Teste** Com duas candidatas da série correta, mesmo preço e produto, ambas com XML referenciando outra venda, a rota vinculou a primeira. Também reproduzi com 16 candidatas. Inverter a ordem deve manter a decisão em aberto.

**Correção e aceite** Ler as referências fiscais estruturadas, rejeitar referência incompatível e exigir prova inequívoca para vínculo automático. Empate ou semelhança isolada fica para conferência. Conservar a conferência de série.

<a name="a295"></a>
#### A295 · P1 · Busca FULL incompleta ainda aceita candidata fraca ou declara ausência

**Prova em código** · Devoluções · `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:369–383,406–408,440–450,457–465,490–524`.

HTTP 200 sem a lista vira fim normal. XML com HTTP de erro não marca falha, pois só a exceção o faz. A decisão de sucesso considera páginas incompletas e detalhes falhos, mas ignora candidatas cortadas por prazo ou pelo limite de 15. Pode aceitar uma semelhança antes de examinar a prova correta.

**Teste** Simular lista sem campo de dados, XML 503 e uma 16ª candidata com a referência correta. Esperar resultado incompleto e nenhum vínculo por aproximação.

**Correção e aceite** Validar a estrutura das respostas, registrar pendências de leitura e retomar a varredura dentro da cota. Só prova fiscal suficiente pode encerrar uma busca incompleta.

<a name="a296"></a>
#### A296 · P1 · O gerador perde a chave da venda no recurso à busca por número

**Prova em código** · Devoluções · `amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js:539–568`, `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:1976–2017`, `lib/bling-buscas.js:267–269,302–317`.

Sem ID no cartão e sem resultado por chave, o servidor consulta por número sem passar a chave. A função devolve várias candidatas e escolhe como principal a mais recente. O gerador aceita esse ID mesmo que a venda pertença a outra série e o encaminha à extensão.

**Teste** Duas séries com o mesmo número, sendo a mais recente de outra venda. Fazer a primeira busca voltar sem resultado. Inspecionar qual ID chega à extensão simulada.

**Correção e aceite** Conferir o documento encontrado contra a chave conhecida. Se só houver número e mais de uma possibilidade, preservar a escolha explícita da NF. Nenhum envio para a venda incorreta.

<a name="a297"></a>
#### A297 · P1 · A mesma NF pode comandar dois lançamentos de estoque em cartões irmãos

**Reproduzido** · Devoluções · `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:494–501,629–654,983–990,2163–2176`, `server.js:9238–9253`.

Vinculei a mesma NF aos dois cartões de uma divisão. Ambos foram aceitos. A reserva condicional é feita por cartão. A rota FULL enviou duas vezes a mesma operação sobre a nota inteira. Uma referência correta à venda identifica a origem, sem distinguir os destinos físicos.

**Teste** Nas três empresas a mesma NF ficou nos dois cartões no PostgreSQL. Em ensaio separado com banco e Bling simulados, lançar estoque em cada cartão sem forçar resultou em dois POSTs idênticos. Repetir inclusive com busca automática e vínculo por XML concorrentes.

**Correção e aceite** Centralizar a alocação do documento por empresa, NF e itens. Se cobrir vários destinos, explicitar o rateio e reservar uma única execução do lançamento integral. Manter o bloqueio por cartão e recusar atribuição incompatível.

<a name="a298"></a>
#### A298 · P1 · Registro tardio pode apagar um vínculo mais recente ou confirmar um cartão ausente

**Reproduzido** · Devoluções · `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:2152–2176`, `amb-devolucoes/app-AMB.js:1365–1374`, `amb-devolucoes/lib-AMB/supabase-AMB.js:1051–1060`, `amb-devolucoes/public-AMB/js-AMB/painel-bridge.js:137–155`.

A escrita usa só o ID do cartão. Um retorno atrasado pode substituir a NF conciliada depois. Na GOOD, atualizar zero linhas sem erro basta para confirmar e retirar a pendência da extensão. Na fábrica, uma rota registrada antes da compartilhada usa um formato diferente para sinalizar falha.

**Teste** No PostgreSQL, a troca de uma NF já vinculada por outra foi aceita nas três empresas. Depois de apagar o cartão no banco de teste, a GOOD respondeu HTTP 200 e `ok:true`. AMB e Girassol responderam HTTP 200 e `ok:false`.

**Correção e aceite** Gravar condicionalmente e verificar o retorno do banco. Mesmo documento é repetição válida, conflito e ausência mantêm a pendência com instrução de conciliação.

<a name="a299"></a>
#### A299 · P2 · A esteira declara o cartão concluído quando o servidor recusou a baixa

**Prova em código** · Devoluções · `amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js:211–216,239–247,256–264`, `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:2188–2199`.

Depois de emitir ou vincular, a conclusão silenciosa ignora HTTP e corpo da resposta. Mesmo uma exceção é absorvida e o próximo registro anuncia conclusão. O cartão pode continuar na fila.

**Teste** Simular emissão confirmada e conclusão HTTP 500. Conferir resumo e cartão após atualizar.

**Correção e aceite** Separar emissão, vínculo e baixa no resultado do lote. Repetir apenas a baixa pendente. Exigir confirmação de uma linha atualizada.

<a name="a300"></a>
#### A300 · P2 · A busca de reparo da GOOD descarta a nota que o próprio cliente encontrou

**Prova em código** · Devoluções · `server.js:5856–5868,5918–5945`, `lib/bling.js:469–476`, `lib/bling-buscas.js:228–230,308–317`.

A inclusão pela espreita e o reparo passam série no argumento de data e leem `nf` ou `data`. O retorno do filtro direto traz `match` e `candidatas`. Uma busca exitosa acaba sem ID de vínculo ou em “não achados”.

**Teste** Devolver uma candidata exata pelo cliente real com transporte simulado e conferir a atualização do cartão nos dois caminhos.

**Correção e aceite** Usar o mesmo resolvedor por chave e série nos dois pontos, verificar a gravação e distinguir falha de leitura de ausência.

### Devoluções · Triagem, caixas e passagem para o Guardar

O passo 06 avançou. `public/js/triagem.js:39–47,250–266` isola a bipagem por busca. Nas três empresas o par com fotos e itens usa um único insert em `server.js:4056–4078` e `amb-devolucoes/lib-AMB/supabase-AMB.js:253–264`. Preservar o aviso com opção de retriar deliberadamente, conforme `docs/TRIAGEM-DUPLICADA.md`.

<a name="a301"></a>
#### A301 · P1 · Uma caixa dividida é anunciada como duas caixas recebidas

**Reproduzido** · Devoluções · `lib/devolucao-parcial.js:81–115,138–150`, `server.js:4435–4442`, `amb-devolucoes/lib-AMB/compat-AMB.js:1640–1650`, `amb-devolucoes/public-AMB/painel-AMB.html:924–945`.

A contagem usa o número de registros. Um único volume com problema e aprovação preenche a expectativa de dois. O painel pode orientar a emissão antes da segunda entrega.

**Teste** Executei `anotar` com dois cartões de um grupo e duas caixas previstas. Obtive posições 1 e 2, completo e zero faltantes. Repeti pelas rotas das três empresas com duas capturas distintas no PostgreSQL e uma única triagem dividida. As três responderam que todas chegaram.

**Correção e aceite** Contar volumes distintos, usando o grupo para a divisão atual e mantendo os dois cartões no mesmo ordinal. Só a segunda caixa física completa a entrega.

<a name="a302"></a>
#### A302 · P1 · Dois produtos com defeito viram uma ficha e uma etiqueta do primeiro SKU

**Reproduzido** · Devoluções · `lib/triagem-dividida.js:59–77`, `public/js/triagem.js:732–748`, `lib/defeitos-ciclo.js:617,914,961`.

A com uma boa e uma defeituosa, B com uma defeituosa. A lista interna preservou A e B com uma cada. A linha de defeito ficou A × 2. A etiqueta seleciona o primeiro e usa o total do grupo, assim como a ficha.

**Teste** Executei a divisão e a montagem do par com essas três unidades. Conferir também as etiquetas, destinos e solicitações de recuperação.

**Correção e aceite** Persistir e imprimir por produto, quantidade e destino. Duas fichas de uma peça, uma boa e um único volume. Manter o agrupamento fiscal.

<a name="a303"></a>
#### A303 · P1 · Concluir na AMB e Girassol faz o defeito desaparecer da consulta e do indicador

**Reproduzido** · Devoluções · `amb-devolucoes/lib-AMB/supabase-AMB.js:224–229,599–609`, `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:2183–2199`, `lib/rotas-relatorios.js:189–196,239–243`.

Na fábrica, a condição fica em `status` com tipo genérico. Concluir troca esse campo. A lista de itens do par retém a condição, mas a consulta de defeitos exige tipo problema e o relatório interpreta “concluído” como desfecho físico.

**Teste** No banco local da AMB e da Girassol, concluir o par levou o relatório de 100% a 0% de problemas, com três unidades e R$ 40 em ambos. Na GOOD a mesma operação preservou os 100%.

**Correção e aceite** Separar conclusão administrativa e condição física. Preservar o desfecho nas três empresas, inclusive no histórico comprovável. Um defeito concluído entra na consulta e mantém a classificação do relatório.

<a name="a304"></a>
#### A304 · P1 · A resposta perdida pode duplicar a divisão ou confirmar uma divisão diferente

**Reproduzido** · Devoluções · `public/js/triagem.js:482–486,711–730`, `lib/triagem-dividida.js:101–108`, `server.js:4012–4030`, `amb-devolucoes/lib-AMB/compat-AMB.js:1316–1329`, `sql/2026-12-13-grupo-triagem.sql:10–12`.

No mesmo modal o reenvio idêntico é protegido. Reabrir gera outra chave. Dois processos podem consultar a mesma chave antes de ambos inserirem. O SQL apenas adiciona a coluna. Com chave reaproveitada e quantidades alteradas, basta existir uma linha para confirmar sucesso, mesmo faltando a irmã.

**Teste** Em cada empresa, dois processos e atraso de 500 ms antes de inserir no banco local. Dois envios simultâneos da mesma chave receberam 200 e gravaram quatro linhas. O reenvio com quantidades alteradas recebeu confirmação do par antigo. Após exclusão de uma parte, o retorno continuou positivo. Na AMB e Girassol, apenas concluir o par já fez o reenvio devolver ambos os IDs vazios.

**Correção e aceite** Persistir a intenção até confirmação, com unicidade por empresa, operação e parte imutável, conferindo conteúdo e par completo. Repetição idêntica retorna os mesmos IDs. Edição exige reconciliação. Nova triagem deliberada continua permitida.

<a name="a305"></a>
#### A305 · P1 · A disponibilidade da divisão chega depois do envio

**Reproduzido** · Devoluções · `public/js/triagem.js:442–465,482–519,540–543,711–723`.

A janela permite continuar enquanto a consulta de disponibilidade aguarda o banco. Antes da resposta, a divisão fica inativa. Quem envia imediatamente pode gravar o problema comum, sem separar boas, mesmo com a coluna instalada.

**Teste** Executei a tela em Node com elementos simulados, três peças bipadas e a consulta pendente. Enviar sem fotos antes da resposta chamou a rota comum com três unidades de produto e uma de defeito. As duas restantes ficaram sem condição explícita.

**Correção e aceite** Aguardar a consulta com prazo visível ou pedir confirmação explícita do modo sem divisão. Falha transitória permite nova tentativa. Preservar o fluxo legado quando escolhido.

<a name="a306"></a>
#### A306 · P1 · A aprovação sem bipagem pode liberar a NF inteira com recebimento desconhecido

**Prova em código** · Devoluções · `public/js/triagem.js:257–280,491–504`, `amb-devolucoes/public-AMB/painel-AMB.html:1485–1498`, `amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js:139–145`.

Nota de três peças, uma chegou e o operador foi direto a Problema. A quantidade principal vem da venda e a lista de recebidos fica vazia. Sem outra marca de parcial o painel devolve zero faltas, inclusive para a esteira. Uma peça com defeito declarada não comprova que as outras duas chegaram.

**Teste** Criar esse cartão, sem marca de parcial, e verificar se entra no lote de emissão direta. Repetir com todos os itens confirmados.

**Correção e aceite** Conservar a triagem sem bipagem e pedir confirmação da composição para a transmissão integral. Dúvida permite conferir em rascunho.

<a name="a307"></a>
#### A307 · P1 · Um EAN compartilhado aceita o primeiro SKU da nota

**Reproduzido** · Devoluções · `public/js/bipagem.js:125–151,225–239`, `public/js/triagem.js:253–279`.

Dois produtos da venda com o mesmo código de barras e uma única devolução física. A busca pelo primeiro item com saldo consumiu A, mesmo sem evidência para escolher entre A e B. A consulta do EAN atual também interrompe a procura na primeira correspondência.

**Teste** Executei a função da tela com duas linhas de mesmo EAN. Resultado A com um bipe e B com zero. Inverter a ordem e repetir com os códigos atuais.

**Correção e aceite** Verificar os SKUs distintos elegíveis e pedir identificação quando houver mais de um. Conservar códigos antigos e novos para correspondências únicas.

<a name="a308"></a>
#### A308 · P1 · O contrato de guarda ainda não permite reconciliar quatro destinos e quantidade recebida

**Prova em código** · Devoluções · `lib/triagem-dividida.js:38–54,71–77`, `server.js:4071–4085`, `amb-devolucoes/lib-AMB/supabase-AMB.js:253–264`, `public/js/triagem.js:711–720`.

A divisão só representa bom e defeito. Aceita item sem SKU e não confere as quantidades contra um recebimento independente. Zero boas segue a rota comum. Não há evento transacional identificando volume, linha e destino para o Mover. Isso impede comprovar o saldo de guarda ao receber NF e triagem fora de ordem.

**Teste** Receber cinco unidades, duas boas e uma em cada outra condição. Repetir a entrega do evento, inverter a ordem com a NF e simular reembolso sem chegada.

**Correção e aceite** Gravar no mesmo commit a composição validada e um evento identificável por empresa, volume, linha e revisão. A soma deve dar cinco, com duas vendáveis. Reembolso sem recebimento gera zero tarefa física. Preservar o bloqueio de venda para peças incertas.

### Devoluções · Painel, relatório e qualidade dos dados

<a name="a309"></a>
#### A309 · P1 · O painel da fábrica mostra fila vazia quando o Supabase falha

**Reproduzido** · Devoluções · `amb-devolucoes/lib-AMB/supabase-AMB.js:1025–1037`, `amb-devolucoes/lib-AMB/compat-AMB.js:1620–1626,1653–1661`.

Se apenas a leitura de problemas falhar, a função retorna erro representado em dados. O agregador troca por lista vazia e entrega sucesso com total reduzido.

**Teste** Tornei indisponível a tabela local, antes preenchida. Nas duas empresas, a rota retornou HTTP 200, sucesso e total zero. Repetir com falha em só uma das três consultas.

**Correção e aceite** Identificar as filas incompletas, manter o último resultado datado e suspender o total consolidado até recuperação.

<a name="a310"></a>
#### A310 · P1 · Pendências antigas desaparecem da fila fiscal e do vínculo automático

**Reproduzido** · Devoluções · `server.js:4411–4415,4451–4456`, `amb-devolucoes/lib-AMB/supabase-AMB.js:1025–1035`, `amb-devolucoes/lib-AMB/compat-AMB.js:1620–1626`, `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:2250–2265`.

GOOD limita aos mil registros recentes antes de separar as filas. A fábrica lê 80 por fila e apresenta o tamanho como total. O FULL limita a 500 sem vínculo antes de eliminar série 1, concluídos e demais inelegíveis. A mesma linha pode ficar de fora em todas as rodadas.

**Teste** Inseridos 81 problemas na AMB e 81 na Girassol, as respectivas listas mostraram 80. Os outros dois limites foram conferidos no código. Testá-los com um problema após mil concluídos e uma nota FULL elegível atrás de 500 inelegíveis.

**Correção e aceite** Filtrar pendências antes do limite, paginar com desempate e manter cursor da rotina. Totais e acesso ao mais antigo devem ser completos, preservando o orçamento de três buscas por rodada.

<a name="a311"></a>
#### A311 · P2 · A GOOD pode contar uma caixa capturada por outra empresa

**Reproduzido** · Devoluções · `server.js:4435–4442`, `lib/devolucoes-capturadas.js:93–95,193`, `amb-devolucoes/lib-AMB/compat-AMB.js:1635–1639`.

A tabela de capturas é compartilhada. A consulta da GOOD usa apenas o pedido, enquanto a fábrica também filtra a empresa. Pedidos de mesmo número e rastreios distintos podem aumentar a expectativa da GOOD. O corte em 300 pedidos omite os demais.

**Teste** Adicionei uma captura de outra loja com o mesmo pedido e rastreio distinto no banco descartável. A expectativa da GOOD passou de uma para duas. AMB e Girassol continuaram mostrando uma nos testes equivalentes. Incluir também a 301ª referência.

**Correção e aceite** Aplicar a chave de dados da ficha, considerar o canal e consultar os pedidos em lotes completos. Uma captura de outra loja não muda o selo.

<a name="a312"></a>
#### A312 · P1 · O relatório reclassifica uma devolução com defeito ao filtrar por aprovadas

**Reproduzido** · Devoluções · `lib/rotas-relatorios.js:148–156,218–243,414–432`, `public/admin/relatorios.js:263`.

Com todas as linhas, a devolução dividida conta uma vez com problema. Filtrar aprovadas retira a irmã antes da classificação e o mesmo grupo passa a contar como totalmente aprovado. Já o título da tabela conta as duas linhas como duas devoluções.

**Teste** Nas três empresas com PostgreSQL local, no cenário de R$ 40, o filtro deu uma aprovada, zero problemas e R$ 10, embora o total sem filtro indique zero aprovações integrais. Exercitar também etiqueta aplicada em só uma parte.

**Correção e aceite** Definir filtros de devolução e de peças separadamente. Classificar o grupo inteiro e apresentar quantos volumes e quantos registros compõem o resultado.

<a name="a313"></a>
#### A313 · P1 · Filtro por produto perde o segundo SKU e a planilha atribui o total ao primeiro

**Reproduzido** · Devoluções · `lib/rotas-relatorios.js:157–159,274–292,328–355`, `public/admin/relatorios.js:303–314,493–503`.

O ranking lê os itens e resolve renomeações. O filtro consulta apenas o SKU principal. Tabela e Excel também identificam a linha só pelo primeiro produto e mostram a quantidade somada.

**Teste** Nas três empresas com PostgreSQL local, no par com A e B defeituosos, o relatório encontrou dois SKUs. Filtrar B devolveu zero. Conferir ainda A antigo renomeado e a exportação.

**Correção e aceite** Filtrar pelos itens normalizados e exportar composição por produto com identificação do grupo. Buscar B recupera uma unidade dele. A soma financeira deve coincidir com o ranking.

<a name="a314"></a>
#### A314 · P2 · Um novo registro entre páginas repete quantidade e valor

**Reproduzido** · Devoluções · `lib/ler-tudo.js:14–23`, `lib/rotas-relatorios.js:116–117,178–182,328–355`.

A ordenação tem desempate, mas a leitura usa deslocamento. Ao inserir um registro no topo entre páginas, obtive a sequência 3, 2, 2, 1. O conjunto de grupos esconde a duplicação no total de devoluções, enquanto o laço soma as unidades e valores duas vezes.

**Teste** Executei o leitor com duas linhas por página e inserção após a primeira. Repetir com exclusão intermediária e datas iguais.

**Correção e aceite** Paginar pela última data e ID, fixando o início da consulta. Cada linha no período deve ser contabilizada uma vez.

<a name="a315"></a>
#### A315 · P2 · Devolução de canal desconhecido entra na conta do Mercado Livre

**Reproduzido** · Devoluções · `lib/marketplace-exibido.js:44–48,57–69`, `lib/rotas-relatorios.js:212–216,404–411`.

Pedido sem formato reconhecível, sem marketplace. O agrupamento mostrou uma devolução do ML. O mesmo valor presumido serve ao filtro.

**Teste** Executei a rota com canal ausente. Acrescentar registros comprovados sob os dois nomes históricos do ML.

**Correção e aceite** Usar categoria “não identificado” para quem continua sem evidência e manter a união dos dois nomes confirmados do ML. A soma por canal continua igual ao total.

<a name="a316"></a>
#### A316 · P2 · A planilha pode exibir dia diferente do intervalo de São Paulo

**Reproduzido** · Devoluções · `lib/rotas-relatorios.js:77–81,141–146`, `public/admin/relatorios.js:29–38,51–57,494–504`.

O filtro e o padrão de hoje usam São Paulo. Tabela e Excel usam o fuso do aparelho. Em UTC, uma triagem de 12/12 às 22h30 de Brasília aparece em 13/12. Em São Paulo, uma data fiscal sem hora interpretada como meia-noite UTC recua um dia.

**Teste** Executei a formatação e a seleção padrão em UTC com relógio em 01/01/2027 às 02h30. A data curta ficou em janeiro e o intervalo sugeriu 31 datas, de 01/12 a 31/12. Abrir a mesma consulta em UTC e São Paulo com esse instante e uma data fiscal no formato AAAA-MM-DD. Comparar tela e exportação.

**Correção e aceite** Formatar instantes no fuso comercial e interpretar datas civis sem conversão de instante. Ambos os ambientes devem mostrar as mesmas datas.

<a name="a317"></a>
#### A317 · P1 · Estorno sem retorno aumenta a contagem de peças aprovadas

**Reproduzido** · Devoluções · `amb-devolucoes/lib-AMB/sem-retorno-AMB.js:63–78,97–105`, `lib/devolucao-parcial.js:70–81`, `lib/rotas-relatorios.js:133–138,239–243,312,425–426`.

O cartão financeiro é criado como aprovado para viabilizar o rascunho. A contagem de caixas reconhece o marcador e o exclui. O relatório de produtos inclui o cartão, embora não haja entrada física comprovada.

**Teste** Na AMB e Girassol, com três unidades já triadas no PostgreSQL, registrar um estorno sem retorno de uma unidade aumentou o total para quatro e as aprovadas de zero para uma.

**Correção e aceite** Separar reembolso e recebimento no relatório. Preservar a fila fiscal. O teste deve continuar mostrando três unidades recebidas e um estorno em indicador próprio.

<a name="a318"></a>
#### A318 · P2 · O vigia de FULL no navegador não reconhece os botões que procura

**Reproduzido** · Devoluções · `amb-devolucoes/public-AMB/painel-AMB.html:1027,1080,1164,2323–2345`, `amb-devolucoes/lib-AMB/rotas-admin-AMB.js:2239–2252,2290–2294`.

As três filas colocam o ID entre aspas. O vigia exige um dígito logo depois do parêntese e retorna antes de chamar a busca, inclusive para IDs numéricos. O botão manual e a rotina de servidor são independentes.

**Teste** Executei o ciclo com foco e botões simulando a marcação real. Tanto o ID numérico quanto o textual resultaram em zero consultas.

**Correção e aceite** Centralizar o agendamento no servidor e mostrar no painel a última rodada ou coordenar a execução por ID e empresa. Preservar o botão manual e comprovar que abrir duas abas não aumenta o consumo da cota.

<a name="a319"></a>
#### A319 · P2 · A divergência de uma nota com vários produtos aponta sempre para a primeira linha esperada

**Prova em código** · Devoluções · `public/js/triagem.js:261–266,313–315,800–818,990–999`, `server.js:4197–4203`, `amb-devolucoes/lib-AMB/compat-AMB.js:1358–1377`, `lib/rotas-relatorios.js:298–313`.

A nota vende A e B. O cliente recebe C no lugar de B. Ao entrar diretamente em Divergente, a tela marca A como esperado. O produto recebido C fica correto no banco, mas o preço carregado pela triagem pode vir de A. O relatório aceita o valor da linha como aproximação e o atribui a C.

**Teste** A por R$ 10 e B por R$ 100, com C divergindo de B. Conferir produto esperado na abertura, descrição gravada e valor atribuído a C.

**Correção e aceite** Permitir selecionar a linha fiscal afetada e registrar separadamente o recebido e a base de valor da venda. Sem vínculo confiável, preservar a quantidade e indicar valor desconhecido.

### Devoluções · Esquema, novas empresas e cobertura de testes

<a name="a320"></a>
#### A320 · P1 · A ficha da GOOD usa identificadores incompatíveis com as tabelas de apoio

**Reproduzido** · Devoluções · `sql/schema-producao-2026-11-20.json:3–5,18–20,48–50,88–90`, `server.js:4662–4668,4696–4705,4748–4757,9261–9268`, `lib/defeitos-ciclo.js:948–955,981–987,1005–1011,1122–1129,1251–1266`.

O ID da devolução da GOOD é UUID no esquema exportado. As referências de comentários, pedidos e retiradas são inteiros. A tela devolve o identificador do doador e o servidor o converte para número, obtendo um valor inválido e pulando a retirada. Consultar ou inserir um UUID numa referência inteira também falha nesse esquema. A situação do banco em uso exige conferência.

**Teste** Após concluir a divisão no banco local, comentar, registrar retirada e solicitar recuperação deram HTTP 500 por tipo inteiro inválido na GOOD. A ficha voltou 200 com as quatro leituras auxiliares recusadas. Na AMB e Girassol os três registros retornaram 200 e as quatro leituras passaram.

**Correção e aceite** Alinhar referências ao tipo real da empresa, preservar IDs como texto no transporte e reconciliar vínculos históricos antes de trocar as colunas. Cobrir UUID e inteiro nas rotas.

<a name="a321"></a>
#### A321 · P1 · O registro de estorno sem retorno da GOOD omite um campo obrigatório

**Reproduzido** · Devoluções · `server.js:7775–7781,7824–7845,7861–7875`, `sql/schema-producao-2026-11-20.json:48–50`.

A inclusão de um caso novo sem bipagem omite `shipment_id`. A coluna é obrigatória e sem valor padrão na exportação da GOOD. O banco descrito recusa a inclusão, que devolve 500. Não foi consultado o esquema implantado.

**Teste** No PostgreSQL local registrei um estorno inédito com pedido e identificação do caso. A GOOD retornou 500 por violação de campo obrigatório. AMB e Girassol aceitaram o mesmo cenário com 200.

**Correção e aceite** Representar explicitamente o caso financeiro sem rastreio físico, com migração compatível e identidade por solicitação. Um único cartão de rascunho e zero caixas recebidas.

<a name="a322"></a>
#### A322 · P2 · A quarta empresa ainda exige editar dois códigos e conferir contratos manualmente

**Prova em código** · Devoluções e Mover · `lib/empresas.js:686–704`, `scripts/nova-empresa.js:239–246,297–305`, `sql/2026-12-13-grupo-triagem.sql:10–12`. No Mover, `toolbox-extensao/tb-empresas.js:31–34`.

O registro percorre as fichas JavaScript. Só acrescentar o contrato não monta a rota. A extensão tem ficha própria e a migração da divisão enumera as três tabelas. A revisão de configuração em PR é uma decisão documentada que vale preservar.

**Teste** Adicionar uma quarta ficha declarativa em ambiente descartável e verificar montagem, tabela nova e preexistente, bipe, divisão, painel, relatório e registro da extensão.

**Correção e aceite** Gerar as fichas necessárias de uma declaração validada. Conferir prefixos, sufixos, marca, pasta do checkout, canais, depósitos e natureza fiscal. Manter explícitos o provisionamento, os cadastros externos e a confirmação fiscal. O quarto CNPJ não exige editar lógica de negócio.

<a name="a323"></a>
#### A323 · P2 · Os testes de paridade aceitam contratos incompatíveis entre a GOOD e a fábrica

**Prova em código** · Devoluções · `test/tela-unica-contrato-api.test.js:127–138`, `test/triagem-dividida.test.js:5–14,143–150`, `test/teto-de-linhas.test.js:23–25`, `server.js:4662–4678`, `amb-devolucoes/lib-AMB/supabase-AMB.js:973–984`.

A existência da rota passa mesmo com `itens` de um lado e `unidades` do outro. O teste do par cobre persistência real e contagem inicial, sem atravessar a conclusão e a recuperação. O servidor da GOOD, com 9.665 linhas, tem isenção explícita do teto. Convém usar os testes para orientar a retirada gradual prevista na fusão.

**Teste** Trocar só o nome da lista na resposta de uma empresa e exigir que o teste da tela falhe. Concluir um grupo com dois SKUs defeituosos e validar as fichas nas três empresas.

**Correção e aceite** Testar respostas e efeitos com o mesmo cenário nas instâncias reais do aplicativo. Incluir os tipos de ID e a ordem dos passos até o estoque. Preservar a exceção de tamanho enquanto a migração for incremental.

### Mover · Toolbox e integração com Devoluções

<a name="a324"></a>
#### A324 · P1 · A Toolbox remove um registro pendente mesmo quando a empresa informa falha

**Reproduzido** · Mover e Devoluções · `toolbox-extensao/bg-devolucoes.js:465–471,500–515,1069–1079`. Em Devoluções, `amb-devolucoes/app-AMB.js:1365–1374`, `amb-devolucoes/lib-AMB/supabase-AMB.js:1051–1060` e `amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js:95–115`.

A extensão decide só pelo sucesso HTTP. A fábrica devolve 200 com falha no corpo ao faltar o cartão ou quando o banco recusa a atualização. A extensão considera resolvida a pendência e pode indicar ao painel que o registro foi confirmado. O painel aceita esse sinal mesmo se sua própria gravação também falhou.

**Teste** Reproduzi HTTP 200 com `ok:false` nas rotas da AMB e Girassol com PostgreSQL local. Com armazenamento e HTTP simulados, executei a drenagem da Toolbox. A única pendência sumiu tanto com esse retorno quanto com JSON ilegível. Com 500 ela permaneceu.

**Correção e aceite** Validar a confirmação no corpo em todos os caminhos de registro. Manter a pendência até obter confirmação inequívoca da mesma nota no cartão.

<a name="a325"></a>
#### A325 · P1 · A fila da extensão descarta vínculos fiscais ainda pendentes

**Reproduzido** · Mover · `toolbox-extensao/bg-devolucoes.js:107–125,509–515,1063–1079`.

Com o servidor de registro indisponível, a 31ª pendência expulsou a primeira. Falha de leitura do armazenamento seguida de escrita bem-sucedida deixou apenas a entrada nova. A drenagem também remove pendências de mais de sete dias sem preservar uma lista de conciliação.

**Teste** Executei as funções de fila com armazenamento simulado. Após 31 inclusões sobraram 30. Após a leitura falhar e a gravação seguinte funcionar sobrou uma. Cobrir também vencimento e falha de gravação.

**Correção e aceite** Conservar a serialização existente e suspender a gravação quando a leitura falhar. Reter excedentes e vencidas em conciliação visível por empresa até confirmação. Nunca perder referência pendente por idade ou volume.

<a name="a326"></a>
#### A326 · P2 · A Toolbox aceita dados de devolução sem comprovar a NF original

**Prova em código** · Mover · `toolbox-extensao/bg-devolucoes.js:751–754,845–854,904–926`.

A leitura usa o ID pedido. Se os dados devolvidos trouxerem outro ID de nota, basta ele estar preenchido para o salvamento usar esse outro documento. A ausência do indicador de devolução existente também permite prosseguir. O cenário depende de resposta inconsistente do serviço externo.

**Teste** Simular uma consulta de A que responde com B, itens preenchidos e mesma empresa. Em outro caso omitir a sinalização de duplicidade. Observar o pedido de salvamento.

**Correção e aceite** Verificar a identidade fiscal retornada e exigir decisão conclusiva sobre duplicidade ou conciliar antes de salvar. Resposta incompatível deve resultar em zero gravações.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-extra"></a>
### Devoluções · Fila de retiradas do Mercado Livre

<a name="a327"></a>
#### A327 · P2 · Atualizar a lista durante a consulta repete a leitura de uma retirada já resolvida

**Reproduzido** · Devoluções · `amb-devolucoes/lib-AMB/ml-returns-AMB.js:671–686,748–763,788–801` e `test/retiro-lista-completa.test.js:35–41,115–125,188–208`.

A fila retira a identificação da reclamação antes de buscar os dados. O resultado ainda não está gravado quando uma segunda leitura pede o mesmo resumo. A reclamação entra de novo. O consumidor trabalha uma por vez, mas não confere se a segunda entrada já ganhou resposta definitiva enquanto esperava. Gasta consulta da cota limitada do Full e pode atrasar as seguintes. Não observei lançamento de estoque nesse caminho.

**Teste** O verificador completo falhou no caso de 31 minutos. O teste original isolado passou. Na simulação em memória, pedi o resumo uma única vez durante a resposta de revisão de F, que tem operação de entrada e nenhuma retirada. A mesma asserção falhou. F passou de uma a duas buscas, A ficou em duas e G em uma. O texto da falha só imprime A e G. O salto de tempo permite observar a segunda leitura, que já estava na fila antes do salto.

**Correção e aceite** Manter por empresa o conjunto de reclamações em processamento até publicar o resultado, inclusive na falha. Conferir a validade ao retirar da fila. Incluir F no diagnóstico e controlar o instante da segunda leitura por uma promessa, sem depender da velocidade da máquina. Em 31 minutos F continua com uma busca, a resposta transitória é refeita uma vez e o máximo de revisões simultâneas continua um.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-empresas"></a>
### Quatro serviços · Até onde um CNPJ novo entra por configuração

Os dois arquivos `contrato-empresas.json` de Mover e Devoluções são idênticos nesta revisão. A experiência com a quarta e a quinta empresa fictícias mostra que o cadastro fiscal já pode ser montado a partir do registro. A cobertura do restante depende do serviço.

| Serviço | O que já existe | Pré-requisito para liberar uma empresa |
|---|---|---|
| Devoluções | Gerador de cadastro e SQL, teste local de integração com banco em `test/empresa-nova-de-ponta-a-ponta.test.js:5–19,53–60` | Revisar o cadastro JavaScript, espelhar o contrato, conferir depósito, natureza, identificadores do ERP, nove tabelas e configuração da conta. O processo percorre o cadastro de `lib/empresas.js:686–704`. Ver `scripts/nova-empresa.js:108–143,240–254,273–312`. |
| Mover | Registro, normalização de aliases, montagem fiscal e exclusão por `SKIP_EMPRESAS` | Conferir canais próprios, dono da renovação de cada integração, histórico, painel e coletores. Preservar a diferença entre aplicativos independentes e acesso delegado em `docs/embarque-empresa-nova.md:138–172`. |
| Shopee | Cadastro das três lojas em `modules/lojas.js:11–27,42–73` | Registrar loja e prefixo localmente, conferir ativação de cada rotina e CNPJ para Full conforme `modules/fbs-nf.js:227–251`. |
| Expedição | Aplicação da Girassol. A capacidade está declarada em Mover, `lib/empresas/registro.js:39–47` | Manter o escopo atual até decisão operacional. Outra conta exigiria mapear lojas e situações do ERP e separar os registros de leitura. |

**Diferenças justificadas.** Manter os nomes históricos de AMB e seus arquivos, os caminhos legados de renovação e a decisão de deixar AMB fora do galpão enquanto não compartilha o local. O histórico Olist e o início das vendas dependem da empresa. Ver Mover em `lib/empresas.js:91–105`, `lib/fiscal/montar-empresa.js:10–20` e `lib/checkout/config-empresa.js:24–32,67–78,93–100,178–194`. Na transição de GOOD para Girassol, separar a interrupção do faturamento novo da leitura de pedidos antigos, conforme Devoluções em `docs/ROTEIRO-LIQUIDACAO-2026-11.md:218`.

<a name="a328"></a>
#### A328 · P1 · O cadastro em preparação pode impedir a próxima inicialização do Mover

**Reproduzido** · Mover e Devoluções · Devoluções em `scripts/nova-empresa.js:170–195`. Mover em `index.js:16`, `lib/empresas/registro.js:201–209`, `config/empresas.js:74–82,98–114` e `lib/fiscal/montar-empresa.js:45–49,78–95`.

O gerador desativa a empresa em Devoluções. Ao espelhar o contrato, um Mover sem lista explícita de empresas inclui o cadastro novo no carregamento inicial. Se os canais ML próprios ainda estiverem em preparação, a montagem fiscal lança erro antes de abrir o servidor.

**Teste** Gerei duas empresas em memória e espelhei o contrato em arquivo temporário. Sem filtros, o registro do Mover selecionou cinco. As duas montagens novas rejeitaram a falta de canais. Ambas passaram com um canal sintético. O teste cobriu registro e montagem, sem iniciar o servidor.

**Correção e aceite** Gerar a indicação de inatividade também para o Mover e respeitá-la na seleção padrão. Preservar as três contas antigas e a recusa de empresa explicitamente ativada sem canais. Testar a sequência de cadastro, ativação e retirada.

<a name="a329"></a>
#### A329 · P2 · O gerador aceita como nova empresa um apelido reservado por outra

**Reproduzido** · Devoluções e Mover · Devoluções em `scripts/nova-empresa.js:63–98`. Mover em `lib/empresas/registro.js:96–107`.

A validação por chave e sufixo permite uma identidade que o consumidor do mesmo contrato rejeita. O impedimento aparece depois de preparar o cadastro e o SQL.

**Teste** Usei `amb` e `gimpo` separadamente, com sufixo fictício livre. O gerador aceitou cada proposta e o carregador do Mover rejeitou ambas por conflito de alias.

**Correção e aceite** Reservar todos os aliases na validação do gerador. Testar chaves antigas, apelido, variação de caixa e nome realmente livre antes de produzir qualquer artefato.

<a name="a330"></a>
#### A330 · P2 · A coleta diária de cancelados pode pular a empresa recém-montada ou repetir AMB

**Prova em código** · Mover · Mover em `lib/empresas.js:49–74`, `lib/empresas/registro.js:201–209` e `index.js:603–619`.

Sem `EMPRESAS`, a coleta Magalu usa uma lista fixa de três enquanto o registro fiscal aceita as empresas adicionais. Com `amb,ambtotal`, a lista do coletor preserva duas entradas para a mesma conta. A última gravação de um resultado por nome também dificulta perceber repetições.

**Teste** Simular a coleta com quatro empresas aptas, dois nomes da mesma conta e exclusão pelo apelido. Conferir a quantidade de chamadas por identidade canônica.

**Correção e aceite** Compartilhar a seleção de ativas, deduplicar por identidade antes do agendamento, aplicar a exclusão e manter o nome de armazenamento legado na saída. Cada empresa apta recebe uma coleta.

<a name="a331"></a>
#### A331 · P2 · A capacidade de checkout declara um caminho que o embarque fiscal não instala

**Reproduzido** · Mover · Mover em `config/empresas.js:47–66,109–114` e `lib/checkout/config-empresa.js:162–179`.

A nova empresa recebe um nome de diretório por convenção. O ramo das empresas adicionais só monta a parte fiscal. As aplicações existentes ainda dependem dos caminhos definidos em código.

**Teste** A quarta empresa retornou `aurora-checkout-offline` no configurador, sem aplicação correspondente na árvore. A montagem fiscal com o canal preenchido passou.

**Correção e aceite** Resolver a aplicação de checkout por uma fábrica comum para os novos cadastros. Até o carregamento real, indicar checkout pendente. Exigir que o teste da quarta empresa alcance um manipulador de checkout com dados próprios.

<a name="a332"></a>
#### A332 · P2 · O painel exige um segundo cadastro mesmo com capacidades no contrato

**Reproduzido** · Mover · Mover em `lib/checkout/painel/empresas.js:19–30,36–59`.

O painel consulta as capacidades do registro, mas a construção depende de uma base local cadastrada para aquela chave. A quarta empresa habilitada em contrato fica sem painel.

**Teste** Chamei `painelDaEmpresa` com o registro temporário e a quarta empresa. A função recusou a empresa por ausência de painel configurado.

**Correção e aceite** Montar a base mínima pelo registro e manter as personalizações históricas como opções. Testar nome, rotas e abas da quarta empresa, inclusive sem ícone de instalação.

<a name="a333"></a>
#### A333 · P2 · O embarque do histórico exige pasta de integração e canal inaplicável

**Reproduzido** · Mover e Devoluções · Mover em `lib/embarcar-empresa.js:28–54,61–69`, `lib/fiscal/montar-empresa.js:51–68` e `index.js:432–474`. Devoluções em `scripts/nova-empresa.js:180–194`.

A conferência procura o módulo Bling no diretório particular da empresa e exige TikTok inclusive quando o contrato o declara inaplicável. A ausência de qualquer requisito interrompe o embarque normal antes das coletas. Ter um gestor fiscal dinâmico também não comprova disponibilidade do histórico Bling.

**Teste** A conferência da empresa fictícia sem integrações apontou Bling, TikTok, Magalu e banco. O gerador marcara TikTok como inaplicável. A dependência da pasta particular foi verificada no código.

**Correção e aceite** Resolver os passos conforme capacidades e verificar o adaptador realmente usado na coleta histórica. Uma empresa sem TikTok deve concluir os demais passos com os adaptadores simulados e continuar bloqueada quando faltar uma integração necessária.

<a name="a334"></a>
#### A334 · P3 · Duas empresas adicionais recebem o mesmo minuto de emissão

**Reproduzido** · Mover · Mover em `config/empresas.js:109–114` e `lib/fiscal/montar-empresa.js:34–39,129–136`.

Cada montagem calcula os minutos ocupados a partir das pastas antigas. A empresa anterior construída no mesmo laço fica fora da reserva e o escalonamento perde efeito para as seguintes.

**Teste** Com os minutos 0, 2 e 4 ocupados, as duas empresas geradas receberam 1, 11, 21, 31, 41 e 51. O teste confirma simultaneidade, sem medir impacto na cota.

**Correção e aceite** Acrescentar o minuto escolhido à reserva durante o laço. Conferir minutos distintos enquanto houver vaga e comportamento definido quando todas estiverem ocupadas.

<a name="a335"></a>
#### A335 · P2 · O painel fiscal de embarque mostra sempre as três empresas históricas

**Prova em código** · Mover · Mover em `index.js:344–372` e `config/empresas.js:74–82,98–114`.

A relação usada para diagnosticar o embarque é fixa. Uma quarta empresa ativa fica sem diagnóstico e uma empresa propositalmente desativada pode continuar aparecendo como pendente.

**Teste** Montar o painel HTML e o JSON com duas contas históricas e uma nova, desativando a terceira histórica. Comparar os identificadores com os efetivamente montados.

**Correção e aceite** Gerar ambos os formatos a partir da seleção fiscal efetiva. Preservar os caminhos históricos das três contas e apresentar eventuais inativas em seção distinta, fora das pendências.

<a name="a336"></a>
#### A336 · P2 · Habilitar Full na loja Shopee ainda pode deixá-la fora da coleta

**Prova em código** · Shopee · Shopee em `modules/lojas.js:11–27,30–48` e `server.js:874–889,1662–1669`.

O cadastro local e a declaração de uso de Full por empresa são independentes da relação do agendador. Uma segunda loja explicitamente habilitada fica sem rotina caso a lista continue no padrão AMB. O pré-aquecimento do rastreamento também usa lista própria, com GOOD por padrão. Pré-aquecimento é opcional.

**Teste** Simular duas lojas habilitadas para Full com configuração completa. O agendador padrão percorre só AMB. Repetir com lista intencionalmente restrita e com uma empresa sem Full.

**Correção e aceite** Na ausência de lista explícita, incluir as empresas declaradas com Full além do padrão histórico aplicável. Com lista restrita, mostrar claramente quais empresas ficaram fora. Preservar a escolha das lojas que antecipam o índice de rastreamento.

<a name="a337"></a>
#### A337 · P2 · Uma segunda Expedição exigiria separar mapas, filas e leituras

**Prova em código** · Expedição · Expedição em `server.js:398,965–966,1031,1640–1641,1715,2431`, `public/01-constantes.js:15`, `public/03-storage-helpers-som.js:23` e `public/09-fotos-problemas-finalizar.js:547`.

A escolha de conta do controle de ritmo só trata da cota. O mapa de lojas e o destino do despacho são fixos. Leituras, retiradas e cancelamentos usam arquivos comuns e há armazenamento no dispositivo. Trocar a conta reutilizando o mesmo disco e a mesma origem do navegador deixaria registros da empresa anterior. É uma limitação para expansão. A operação atual da Girassol não demonstra mistura de empresas.

**Teste** Antes de expandir, simular dois cadastros com o mesmo número de pedido e situações diferentes. Despachar em uma conta, ficar offline e sincronizar após reinício, conferindo a outra.

**Correção e aceite** Condicionar a segunda instalação a uma configuração de lojas e situações por empresa, com origem, filas e volume próprios. Validar a separação sem limpar dados da Girassol e mantendo compatibilidade com os aparelhos em uso.

<a name="a338"></a>
#### A338 · P2 · A sincronização de imagens repete o processamento para AMB e GOOD

**Prova em código** · Mover · Mover em `amb-drive-imagens/index.js:186–212,297–301` e `good-drive-imagens/index.js:186–212,297–301`.

A consulta em lotes de cinco, o tratamento de erro por SKU e o processamento item a item estão repetidos nos dois módulos. Um ajuste no tamanho do lote ou no tratamento de falha exige manutenção dupla. Os horários de execução diferem intencionalmente.

**Teste** Usar seis SKUs com erro simulado no segundo e comparar lotes e resultados dos dois módulos, mantendo o cliente de cada loja.

**Correção e aceite** Extrair primeiro a consulta em lotes para uma função compartilhada com o cliente recebido por parâmetro. Preservar rotas, horários e resultados atuais para as duas empresas.

<a name="a339"></a>
#### A339 · P3 · A verificação contra cópias ainda tolera pares que já desapareceram

**Prova em código** · Devoluções · Devoluções em `test/sem-copia-entre-empresas.test.js:37–56,79–93`.

A comparação pelos nomes usados no teste encontrou dois pares atuais, Bling e ML, entre vinte nomes tolerados. A presença de um par por nome pode representar apenas um adaptador. Há proteção adicional para cinco módulos específicos, mas criar novamente `lib/shopee.js` ao lado de `amb-devolucoes/lib-AMB/shopee-AMB.js` passaria pelo filtro de pares novos.

**Teste** Simular as duas listas de arquivos com esse par adicional e verificar que a regra o rejeita. Incluir um adaptador histórico permitido como controle.

**Correção e aceite** Reduzir a lista ao inventário atual, registrando a justificativa por adaptador, e testar a regressão de um par removido.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="b-qa"></a>
### Mover · Qualidade, tamanho e integridade da bateria

<a name="a340"></a>
#### A340 · P2 · O teste das 600 listas oscila com a carga da máquina

**Reproduzido** · Mover · `scripts/teste-galpao-carrinho-colocar.js:251–269`.

A verificação funcional e um orçamento de tempo absoluto ficam no mesmo teste. Além de uma falha na primeira bateria e um sucesso isolado, rodei 12 repetições em grupos de três. Onze passaram. Uma terminou a checagem de conteúdo e falhou por levar 3.302 ms para um limite inferior a 2.000 ms. O primeiro relatório cortou a mensagem, por isso não atribuo sua falha automaticamente ao mesmo tempo.

**Teste** Manter a mesma massa e comparar dez rodadas isoladas com dez concorrentes, registrando tempo, uso de CPU e memória. Medir separadamente em hardware comparável ao serviço.

**Correção e aceite** Preservar o limite como objetivo de experiência. Separar a regressão de quantidade do ensaio de desempenho em ambiente controlado. Registrar amostras e percentis, com falha quando a lentidão for repetível.

<a name="a341"></a>
#### A341 · P2 · O executor perde o motivo da falha

**Reproduzido** · Mover · `scripts/verifica-bateria.js:18–30,41–49`.

Em falha, o resumo imprime os últimos 300 caracteres. Uma asserção longa vira apenas o fim do rastreamento e dois booleanos.

**Teste** Comparar a saída do carrinho no executor e a repetição direta. A primeira não permitia saber qual asserção falhou. A execução direta mostrou a linha, o tamanho do cenário e o tempo.

**Correção e aceite** Conservar o nome do teste, a primeira asserção, a primeira linha do projeto e o trecho final necessário. Validar com erro longo e timeout. Reter só dados de teste, sem conteúdo dos pedidos.

<a name="a342"></a>
#### A342 · P2 · O verificador central não compila todos os scripts de tela na etapa de HTML

**Prova em código** · Mover · `scripts/verifica.js:36–50,58–79` e `lib/checkout/painel/relatorios-galpao.html:1098–1105`.

A varredura geral lê arquivos JS. A segunda etapa monta os painéis das empresas configuradas. Páginas avulsas dependem de verificações específicas ou do lint separado. Um novo HTML pode ficar de fora da etapa mesmo com código executável.

**Teste** Em árvore descartável, acrescentar uma página de exemplo com bloco inline inválido fora dos painéis listados. Verificar quais etapas de CI efetivamente a compilam. Manter um caso com atributo no elemento script.

**Correção e aceite** Gerar inventário das páginas servidas e dos scripts que foram compilados. Exigir que cada tela de aplicação esteja coberta ou tenha exclusão explícita. Preservar o teste de montagem por empresa.

<a name="a343"></a>
#### A343 · P2 · Três arquivos excedem a referência de três mil linhas do Mover

**Prova em código** · Mover · `CLAUDE.md:64–78`, `lib/checkout/painel/dashboard.html:1–4470`, `lib/checkout/painel/localizacao.html:1–3155`, `toolbox-extensao/ct-esteira.js:1–3537`.

A dimensão é um risco de manutenção. O dashboard combina filtros, estado assíncrono e renderização. A localização reúne recibos e interface de contagem. A extensão mantém rotinas de catálogo e execução. O tamanho sozinho não comprova erro de negócio.

**Teste** Recontar por linhas lógicas incluindo a última sem quebra final. Antes de extrair uma unidade, registrar a resposta para o mesmo carregamento, troca de tela, recarga e empresa.

**Correção e aceite** Começar pela montagem da Projeção no dashboard, extraindo só esse módulo. Em PRs posteriores separar recibos e catálogo. Preservar a API das telas, o tempo de resposta e os ensaios de recarga.

<a name="a344"></a>
#### A344 · P3 · Duas funções da esteira não têm outra ocorrência pelo nome

**Suspeita** · Mover · `toolbox-extensao/ct-esteira.js:352–359,693–770`.

O percurso de JavaScript e a busca textual localizaram `fmtPrecoBr` e `baixarCategorias` apenas na declaração. Isso não exclui ligação dinâmica, uso externo ou um fluxo mantido em espera.

**Teste** Percorrer criação, edição, categoria e retomada da esteira com contadores de chamada no ambiente de teste. Verificar carregamento por nome composto e mensagens da extensão.

**Correção e aceite** Confirmar alcance antes de excluir. Se não houver consumidor, retirar uma rotina por vez mantendo os fluxos exercitados. Se houver, documentar o consumidor e cobri-lo por teste.

<a name="a345"></a>
#### A345 · P3 · O lint da ferramenta de rotas deixa uma supressão sem efeito

**Reproduzido** · Mover · `scripts/_rotas-operacao-ligacao.js:69`, `.github/workflows/orfaos.yml:19–27`.

O lint configurado pelo próprio projeto encontrou uma diretiva sem ocorrência da regra. O resultado geral foi zero erros e um aviso.

**Teste** Rodar o comando de ESLint do fluxo orfaos e a prova de identificação de símbolos ausentes nas telas.

**Correção e aceite** Remover só a supressão redundante. O lint deve continuar sem erros e a prova deve continuar detectando os casos introduzidos para teste.

### Expedição · Cobertura e repetibilidade das provas

<a name="a346"></a>
#### A346 · P2 · O teste espera em dez segundos uma retirada que o código deixa para a próxima rodada

**Reproduzido** · Expedição · `test/lote-fechado-copia-velha.test.js:215–222`, `server.js:1276–1280,1319–1333,1365–1370,2401`.

A retirada durante a consulta bloqueia o envio. O tratamento genérico da exceção a deixa como tentativa transitória. A retirada definitiva está prevista para a próxima rodada, normalmente em cinco minutos. O teste de dez segundos falhou na bateria e isolado.

**Teste** Enfileirar o pedido sintético 9814 e retirar seu bipe durante a leitura. Após 10,5 s o pedido ainda estava na fila, com zero PATCH e situação 24 no Bling simulado. Ao observar o estado em vez de interromper o roteiro nessa asserção, os passos seguintes passaram. Essa execução diagnóstica não altera o resultado oficial.

**Correção e aceite** Tratar retirada confirmada como desfecho da tentativa antiga, preservando nova coleta com outro bipe. Exigir fila limpa no mesmo processamento e zero envio mesmo após reinício, sem esperar cinco minutos no teste.

<a name="a347"></a>
#### A347 · P2 · O teste em dois navegadores leva um pacote de um cenário ao seguinte

**Reproduzido** · Expedição · `test/navegador/dois-aparelhos.js:156–176,179–190,197–207`.

O cenário anterior termina com o pacote 5002 no lote do mesmo usuário. A primeira comparação do cenário seguinte olha apenas as três etiquetas novas. O fechamento compara o lote inteiro. Falhou porque o pedido anterior também apareceu na requisição.

**Teste** No roteiro completo, a lista efetiva foi 5002, 5012 e 5013. Executar em Chromium apenas o cenário de fechamento sobre a cópia antiga, com servidor novo, devolveu 5012 e 5013. A retirada de 5011 foi preservada nesse controle.

**Correção e aceite** Isolar os dados de cada cenário e testar a restauração com pendência antiga separadamente. Comparar a sessão inteira antes de fechar. Se um pacote anterior for retido, mostrar explicitamente o que se está retomando.

<a name="a348"></a>
#### A348 · P3 · O exercício em navegador depende de uma ferramenta que a instalação comum não traz

**Prova em código** · Expedição · `package.json:5–16`, `test/roda-testes.js:9–23`.

O executor avisa e pula os testes de interface se não encontrar Playwright. Justamente um dos dois erros detectados nesta execução exigiu o navegador.

**Teste** Comparar a quantidade executada com as dependências normais e com Chromium e Playwright instalados. Manter os testes rápidos disponíveis em ambos os ambientes.

**Correção e aceite** Em uma etapa obrigatória de CI para mudanças de coleta, instalar versões definidas e exigir o cenário com navegador. Mostrar em separado a soma de executados e pulados.

### Devoluções · Manutenção e cobertura de testes

<a name="a349"></a>
#### A349 · P2 · Um teste de cruzamento continua verde quando o servidor omite NFs em trânsito

**Reproduzido** · Devoluções · `server.js:570–591`, `test/cruzamento-espreita-fonte-unica.test.js:31–69`.

O teste inclui uma segunda implementação da função e verifica o arquivo real por padrões de texto. A cópia preservou o acerto mesmo com uma regressão sintética no servidor.

**Teste** Em memória, ignorar no laço da função do servidor os itens em trânsito. Uma entrada exclusivamente em trânsito passou de uma NF para zero. O arquivo de teste continuou encerrando com sucesso. Não houve alteração em disco do fonte.

**Correção e aceite** Extrair o cruzamento para módulo puro importado pelo servidor e pelo teste. Manter também a verificação das rotas. Repetir a mesma alteração em memória deve deixar o teste vermelho.

<a name="a350"></a>
#### A350 · P2 · A classificação dos motivos continua duplicada entre GOOD e a fábrica

**Prova em código** · Devoluções · `server.js:5747–5796` e `amb-devolucoes/lib-AMB/admin-helpers-AMB.js:22–71`.

Os dois corpos de 50 linhas são idênticos. Uma nova regra aplicada em só um deles pode mudar o motivo e o agrupamento dos relatórios de uma empresa.

**Teste** Passar as mesmas entradas com motivo ausente, mais de um motivo e descrições equivalentes para os dois consumidores. Registrar os rótulos e a soma por categoria.

**Correção e aceite** Usar uma função comum no servidor e na fábrica, com diferenças documentadas passadas pela configuração. Resultados antigos iguais nas três empresas.

<a name="a351"></a>
#### A351 · P2 · O verificador das telas usa lista fixa e só reconhece uma forma de script

**Prova em código** · Devoluções · `verifica.js:50–80` e `public/admin/relatorios.js:29–57`.

A checagem isolada de sintaxe abrange 94 arquivos no servidor. Quatro HTMLs são listados para os scripts inline, que precisam abrir com a forma literal esperada. O JavaScript avulso de relatório depende de outras provas. Uma página esperada ausente ainda pode ser filtrada da lista.

**Teste** Usar cópia de teste com script que tem atributo, arquivo avulso de administração e HTML esperado ausente. Confirmar que a fase de sintaxe identifica cada falha e dá o caminho correspondente.

**Correção e aceite** Separar páginas opcionais e obrigatórias, compilar também os scripts externos servidos, verificar os atributos admitidos e manter o navegador como teste de comportamento.

<a name="a352"></a>
#### A352 · P2 · Um teste sem término pode impedir todo o restante da verificação

**Prova em código** · Devoluções · `verifica.js:83–101`.

Os arquivos são executados em série por subprocesso síncrono sem prazo individual. A saída de falha procura mensagens específicas no fluxo normal. Uma espera que nunca termine impede até a etapa de boot, e exceções emitidas só no fluxo de erro ficam difíceis de diagnosticar.

**Teste** No verificador de teste, incluir um processo que espera indefinidamente e outro que termina com erro apenas no fluxo de erro. Conferir se o terceiro teste chega a executar.

**Correção e aceite** Definir prazo por classe de teste, registrar qual está rodando e exibir a causa relevante. Encerrar também os processos locais filhos e preservar o resultado global de falha. Não encurtar arbitrariamente testes de banco e navegador.

<a name="a353"></a>
#### A353 · P2 · A GOOD ainda concentra 9.665 linhas de servidor em um arquivo

**Prova em código** · Devoluções · `server.js:1–9665`, `server.js:570–591,4071,5747–5796`.

A classificação e o cruzamento acima exemplificam a dificuldade de importar regras sem iniciar o serviço. Uma separação ampla de uma vez elevaria o risco de regressão.

**Teste** Caracterizar uma rota e seus efeitos em banco local para GOOD, AMB e Girassol, incluindo divergência e ausência de dados. Conferir os formatos consumidos pelo painel atual.

**Correção e aceite** Migrar primeiro um cálculo puro e depois um caso de uso inteiro por vez, mantendo adaptadores de contrato e os dois caminhos de leitura durante a verificação. Definir a retirada de uma cópia pela paridade comprovada.

### Mover e Devoluções · Roteiro de entrega

<a name="a354"></a>
#### A354 · P2 · Os documentos ainda permitem identificar duas tarefas pelo mesmo código (R31)

**Prova em código** · Mover e Devoluções · Mover em `docs/NORTE-2026-12.md:48,110,159–165` e Devoluções em `docs/ROTEIRO-LIQUIDACAO-2026-11.md:226–227`.

A ordem do Mover já aponta 6.4 como próximo passo e reconhece entregas anteriores. A fila do Devoluções ainda traz dois H-10 e o estado da mudança de fuso como em curso. Na tabela R, algumas linhas abertas já receberam implementações.

**Teste** Enumerar os identificadores e comparar a ordem com os testes do #670 e do #1314. Dois trabalhos distintos resolvem para H-10.

**Correção e aceite** Manter uma referência estável por entrega, registrar o que foi aceito e separar pendências residuais. Atualizar o outro repositório em PR documental próprio conforme a regra da casa.

[Índice de achados](#achados) · [Sequência de PRs](#novo-norte)

<a name="defesa"></a>
## C. Controles defensivos e continuidade

Não posso fornecer um mapa de ataque ou executar a busca de vulnerabilidades solicitada. Não executei `npm audit`, testes ofensivos ou verificações de acesso externo. Esta seção oferece um plano de controle interno. O funcionamento dos fluxos comerciais e os testes verdes não certificam a segurança dos serviços. Os controles abaixo são recomendações a validar pelo responsável designado, sem inferir falhas individuais nos sistemas.

| Controle | Decisão operacional recomendada | Evidência de que está funcionando |
|---|---|---|
| Identidades | Contas individuais e autenticação multifator para administração, acesso por empresa e função, revisão das exceções e retirada de acesso no desligamento | Relação de responsáveis e revisão periódica datada, sem registrar dados pessoais no parecer |
| Aparelhos do galpão | Manter troca rápida de operador, bloqueio do aparelho ocioso e registro da passagem de turno | No piloto, cada tarefa de exemplo tem responsável, horário e empresa antes e depois da troca de operador |
| Aprovações | Identificar quem pediu e quem conferiu nova entrada após resposta incerta, nota excepcional ou ajuste de quantidade | Relatório de exceções reconciliado diariamente por empresa |
| Guarda das informações | Administração centralizada das credenciais, acesso mínimo, rotação planejada e registros com dados reduzidos | Inventário por finalidade e responsável, com datas de revisão e nenhum valor confidencial |
| Recuperação | Inventariar o que depende do disco do serviço, do navegador, do banco e das plataformas. Manter cópias cifradas e restauração periódica em ambiente separado | Exercício datado com contagens por empresa, idade da última cópia, tempo de retorno e verificação de filas pendentes |
| Versões e integrações | Responsável por revisar atualizações e comunicados dos fornecedores, com política de suporte e reversão | Relação de componentes, versões, datas e resultado de homologação. A validação técnica de segurança fica pendente |
| Incidentes | Definir quem interrompe uma automação afetada, quem confere os documentos e quem autoriza retomada | Simulação de indisponibilidade com comunicações internas e reconciliação, sem repetir a movimentação |

**Ensaio de recuperação proposto.** Criar em homologação duas lojas fictícias com o mesmo SKU e uma terceira sem galpão. Guardar parte de uma caixa, deixar uma NF aguardando resposta, marcar um pacote retido e interromper a instância. Recuperar a partir da cópia, comparar os saldos por loja e exigir que uma resposta ainda incerta permaneça visível para conferência. Anotar a maior janela sem dados e o tempo até o primeiro atendimento confiável. Usar esse resultado para pactuar os limites de perda e de parada com o dono.

<a name="novo-norte"></a>
## D. Novo Norte

**Como usar a fila.** Cada linha numerada desta seção é uma entrega pequena. O link A abre a especificação do PR, com o repositório indicado pelo título da seção ou pela própria ficha, arquivos e linhas no início, caso em **Teste** e resultado obrigatório em **Correção e aceite**. Os arquivos listados mostram o caminho envolvido. Mexer somente no componente responsável pelo resultado daquela entrega. Um mesmo arquivo pode aparecer em várias fichas. Cada entrega deve poder ser desligada ou revertida separadamente. Omitir do código as mudanças que só organizam o texto desta auditoria.

Começar pelo teste que reproduz a diferença na versão fixada, fazer a correção mínima, repetir o caso com a outra empresa intacta e rodar o verificador correspondente. Para uma suspeita, o primeiro PR é o teste de caracterização. Se o risco não se confirmar, encerrar com a evidência. Para mudanças compartilhadas, introduzir primeiro a leitura compatível no consumidor, depois a gravação na origem, em PR separado no outro repositório, e só então habilitar por empresa. Cada fila abaixo indica a primeira mudança independente. Um recibo novo precisa conviver com o anterior durante a transição.

A ordem considera o impacto no fechamento de hoje, a possibilidade de detectar o erro antes de enviar e a facilidade de desfazer a operação. Os horizontes são de prioridade e planejamento. Não há estimativa de que uma equipe consiga publicar centenas de PRs em um mês. Enquanto um caso estiver aberto, aplicar a conferência temporária da seção A. Para três pessoas, recomendo um único piloto operacional aberto por vez.

### D1. Urgente nesta semana

Antes do primeiro PR, revisar as exceções ainda abertas. Cruzar retidos com coletas no Bling, grupos de devolução com quantidade de volumes e documentos, caixas em trânsito com o último recibo, carrinhos reimportados com pedidos já existentes e lotes da Shopee com confirmação efetiva. Dono e responsável pelo turno devem decidir o que pode ser liberado. A revisão é proposta para a equipe que opera os dados. A auditoria não consultou nenhuma venda real.

Priorizar as primeiras quatro mudanças durante os próximos fechamentos. Avançar com as demais em ordem, de acordo com a capacidade de testar e acompanhar. A coluna de prova resume o caso mínimo. Cada ficha contém também o caminho do código e os controles adicionais.

| Ordem | Serviço e ficha | Objetivo do PR | Prova mínima para liberar |
|---:|---|---|---|
| 01 | E [A204](#a204) | Preservar a retenção no reinício | Marcar problema, recarregar, fechar e obter zero despachos desse volume. |
| 02 | E [A195](#a195) | Exigir o bipe e o fechamento da mesma operação na reconciliação | Remover, bipar de novo, manter aberto e receber o fechamento antigo. Zero mudança no Bling. |
| 03 | E [A198](#a198) | Invalidar o vínculo ao cancelar | Após a recuperação, só o novo fechamento válido pode atualizar a situação. |
| 04 | E [A196](#a196) | Reservar cada bipe para um único lote | Dois aparelhos tentam fechar o mesmo volume. Só um lote fica com a entrega. |
| 05 | M [A014](#a014) | Vincular a resposta da etiqueta à seleção atual | A responde depois de B. Só B pode imprimir e renovar a seleção. |
| 06 | M [A015](#a015) | Fixar o pedido na confirmação de impressão | Trocar de pedido enquanto a pergunta está aberta. O segundo permanece aberto. |
| 07 | M [A010](#a010) | Conferir a caixa do próprio pedido | A peça de A nunca libera B, mesmo SKU e mesma onda. |
| 08 | M [A011](#a011) | Exigir a versão atual da caixa antes de contar e imprimir | Trocar a caixa em outro aparelho. A tela antiga exige nova leitura antes de agir. |
| 09 | M [A060](#a060) | Aplicar ao agendamento a regra fiscal do rascunho de teste | O mesmo rascunho fica bloqueado na tela e na rotina automática. |
| 10 | M [A072](#a072) | Só entregar XML de nota fiscal elegível | Nota cancelada entre coleta e envio gera zero remessas do documento. |
| 11 | M [A044](#a044) | Unificar a recuperação das ordens do mesmo pacote | Duas ordens irmãs ausentes resultam em um pedido completo. |
| 12 | D [A304](#a304) | Proteger a divisão por operação, parte e conteúdo | Dois processos e resposta perdida resultam no mesmo par completo. Alterar quantidades exige conciliar. |
| 13 | D [A297](#a297) | Reservar o lançamento pelo documento | Dois cartões apontam a mesma NF. No máximo um lançamento integral. |
| 14 | D [A286](#a286) | Persistir correção de quantidade isolada | Cinco alteradas para duas. O ERP recebe duas. |
| 15 | M [A001](#a001) | Separar compra de devolução pendente na entrada | Devolução só com NF vai para pendência sem saldo vendável. Compra válida segue normal. |
| 16 | M [A002](#a002) | Reaproveitar o recebimento entre aparelhos | Duas telas já abertas e um recibo perdido deixam uma única entrada. |
| 17 | M [A005](#a005) | Preservar a identidade da master na retomada | A falha de leitura no clique não permite gravar a mesma caixa de novo. |
| 18 | S [A252](#a252) | Tratar indisponibilidade sem confirmar envio | 503 em cada operação preserva pendência. Só confirmação válida encerra a etapa. |
| 19 | S [A237](#a237) | Confirmar o conteúdo exato do ZIP | Recibo de um lote antigo mantém pendentes as notas que chegaram depois. |
| 20 | M [A117](#a117) | Conferir SKU e identificador da compra | Resposta com um segundo produto não pode gerar pedido com o identificador errado. |
| 21 | M [A118](#a118) | Recuperar a compra confirmada depois de reiniciar | Repetir a confirmação recupera o pedido já criado. |

### D2. Próximo mês

Dar sequência aos P1, começando pelos pontos de estoque e confirmação ainda sem proteção. Os casos P2 de fechamento em dois aparelhos e os verificadores que falharam ajudam a provar as correções, por isso aparecem cedo. A operação deve poder manter o fluxo manual assistido se um dos critérios falhar. Separar a liberação da compra automática da correção de cada indicador.

**Ordem funcional para o WMS.** Começar as entregas abaixo depois de estabilizar a retenção de pacotes e o lançamento único. Os códigos W identificam as evoluções previstas no Norte. Cada linha cobre uma capacidade adicional aos consertos A. Nas integrações, a coluna de serviço indica onde entra o PR. Os outros caminhos identificam o contrato de referência.

| PR | Serviço e arquivos de partida | Objetivo | Teste e aceite |
|---|---|---|---|
| W01 · 06 | D · `lib/triagem-dividida.js` | Validar as quatro condições por linha recebida | A × 3 e B × 2, duas boas, uma com defeito, uma aguardando e uma divergente. Aceitar cinco. Recusar seis ou distribuição indevida entre A e B. Exigir [A302](#a302) e [A304](#a304). |
| W02 · 06 | D · `public/js/triagem.js` | Capturar quantidade e condição com revisão do operador | Nada vem escolhido ao abrir. Trocar de pacote, voltar e simular atraso de disponibilidade. Foto, local e divisão ficam no pacote correto. Zero liberação pela mera ausência de valor. |
| W03 · 06 | D · `sql/`, `lib/triagem-dividida.js` | Persistir o registro de saída da triagem na transação das partes | Derrubar a gravação de uma parte e verificar que nenhum evento ficou publicável. No sucesso, duas partes e um único volume. Preservar identificadores antigos, ver [A320](#a320). |
| W04 · 07 | M · `lib/galpao-entradas.js` | Receber evento de guarda de forma compatível, inicialmente só para conferência | Repetir evento, mandar revisão antiga e inverter a ordem com a NF. Uma tarefa por linha e destino. Saldo não muda até confirmar a posição. |
| W05 · 06 | D · `server.js`, `amb-devolucoes/lib-AMB/supabase-AMB.js` | Entregar o evento pendente e consultar seu recibo | O consumidor grava, a resposta se perde e a origem reinicia. O mesmo identificador é reapresentado, com uma entrega efetiva e recibo recuperável nas três empresas. |
| W06 · 07 | M · `lib/checkout/painel/guardar.html` | Mostrar recipiente e destino permitido por tarefa | RET-01 bom e RET-02 defeito, SKU coincidente e dois operadores. A troca acidental de recipiente ou condição interrompe o bipe, sem apagar a seleção anterior. |
| W07 · 07 | M · `lib/checkout/rotas-galpao-entradas.js`, `lib/galpao-estoque.js` | Baixar do transporte e confirmar guarda parcial uma vez | De cinco, guardar duas e repetir após queda. Duas guardadas, três em trânsito. Na conclusão, cinco e zero. Outro aparelho recupera o mesmo recibo. |
| W08 · 07 | E · `public/09-fotos-problemas-finalizar.js`, `server.js` | Distinguir retido, incerto e entregue após o dono definir o momento da passagem de posse | Cancelar antes de entregar, durante conferência e depois de entregar. Somente o último segue como entregue. No caso incerto exigir confirmação antes de qualquer nova movimentação. |
| W09 · 07 | M · `lib/galpao-entradas.js` | Criar retorno interno com a prova de pacote retido | Reabrir, ler conteúdo e guardar a partir do pacote de W08. Nunca criar uma segunda entrada financeira. Entregue ao motorista sem volta física gera zero tarefa de guarda. |
| W10 · 08 | M · `lib/checkout/noturna-empresa.js` | Conciliar os recibos por empresa em modo de leitura | Criar volume sem guarda, recibo sem origem, pacote retirado ainda em despacho e depósito antigo. Mostrar quatro pendências e respectivas ações. ERP indisponível tem estado próprio e não gera ajuste automático. |
| W11 · 6.4 | M · `lib/checkout/painel/painel-galpao.html` | Exibir a fila mínima para os três estoquistas | Vermelho para bloquear movimentação, amarelo para conferir e verde para tarefa pronta, sempre com texto, responsável e tempo. Trocar o funcionário durante uma guarda não repete tarefa. |

O desenho da tela de 6.4 pode começar em paralelo com 06. A liberação depende de a tela conseguir explicar o que está incerto. As medições da rua piloto podem começar agora, sem habilitar sugestão automática. A conciliação não deve disputar a cota do Bling durante o turno. Preferir os comprovantes locais e consultar fora de pico só o que continua sem prova.

#### Sequência das demais correções

Em cada bloco, seguir a ordem numérica de entrega. A sigla identifica o serviço principal. O texto do link leva ao caso e à prova completos. Controles que pedem acesso a serviços reais continuam fora dos testes automáticos.

##### Provas de fechamento e correções do turno

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 022 | [A346](#a346) | E | P2 | Tratar retirada confirmada como desfecho da tentativa antiga, preservando nova coleta com outro bipe |
| 023 | [A347](#a347) | E | P2 | Isolar os dados de cada cenário e testar a restauração com pendência antiga separadamente |
| 024 | [A199](#a199) | E | P1 | Cruzar os bipes restaurados também com os códigos dos cancelados que saíram |
| 025 | [A200](#a200) | E/M | P1 | Gravar o destino de cada volume e dar precedência à retenção ou incerteza no consumidor |
| 026 | [A202](#a202) | E | P1 | Guardar recibo durável por operação e permitir uma segunda coleta explícita independente, sem deduplicá-la só por etiqueta e dia |
| 027 | [A203](#a203) | E | P2 | Restringir a limpeza ao instante conhecido, com recibo e descarte das intenções atendidas |
| 028 | [A008](#a008) | M | P1 | Distinguir SKU obrigatório de leitura por EAN |
| 029 | [A016](#a016) | M | P1 | Gerar uma revisão de posse a cada transferência |
| 030 | [A017](#a017) | M | P1 | Só confirmar com HTTP de sucesso e recibo explícito do pedido correspondente |
| 031 | [A301](#a301) | D | P1 | Contar volumes distintos, usando o grupo para a divisão atual e mantendo os dois cartões no mesmo ordinal |
| 032 | [A302](#a302) | D | P1 | Persistir e imprimir por produto, quantidade e destino |
| 033 | [A303](#a303) | D | P1 | Separar conclusão administrativa e condição física |
| 034 | [A308](#a308) | D | P1 | Gravar no mesmo commit a composição validada e um evento identificável por empresa, volume, linha e revisão |
| 035 | [A327](#a327) | D | P2 | Manter por empresa o conjunto de reclamações em processamento até publicar o resultado, inclusive na falha |

##### Expedição · Coletas e sincronização · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 036 | [A197](#a197) | E | P1 | Publicar a retirada imediatamente, manter a intenção até o recibo e distinguir na tela “em envio”, “retirada confirmada” e “já fechado em outro aparelho” |
| 037 | [A205](#a205) | E | P1 | Interpretar formatos conhecidos e comparar identificadores completos, preservando o bloqueio de ambiguidade |
| 038 | [A206](#a206) | E | P1 | Permitir apenas campos de referência documentados por canal |
| 039 | [A207](#a207) | E | P1 | Quando houver vários volumes identificáveis, exigir a conferência de cada um |
| 040 | [A208](#a208) | E | P1 | Associar a espera à sessão original |
| 041 | [A209](#a209) | E | P1 | Aplicar as retiradas sobre o estado corrente, conferindo a identidade do cartão ainda aberto |
| 042 | [A210](#a210) | E | P1 | Usar a mesma confirmação em todas as saídas manuais com bipes |
| 043 | [A211](#a211) | E | P1 | Fixar a data operacional da sessão ou exigir transição conferida |
| 044 | [A215](#a215) | E | P1 | Confirmar só as operações persistidas |
| 045 | [A216](#a216) | E | P1 | Distinguir primeira execução de leitura impossível |
| 046 | [A217](#a217) | E | P1 | Identificar a geração e conservar as invalidações em registro recuperável |
| 047 | [A218](#a218) | E | P1 | Validar status, listas e escopo da resposta antes de qualquer alteração ou confirmação |
| 048 | [A219](#a219) | E | P1 | Resolver a versão uma única vez e copiar estado, data, hora e observação como um conjunto |
| 049 | [A220](#a220) | E | P1 | Preservar o fechamento offline e guardar a operação local com identidade, lote e confirmação pendente até o recibo do servidor |
| 050 | [A221](#a221) | E | P1 | Guardar imagens pendentes em armazenamento local adequado ou fila durável do servidor, preservar as retentativas e só liberar a cópia após confirmação durável |
| 051 | [A222](#a222) | E | P1 | Gravar por empresa e identidade imutável do bipe e transmitir essa identidade ao abrir o histórico |
| 052 | [A224](#a224) | E | P1 | Retirar a escrita dessa rotina se a migração terminou |
| 053 | [A226](#a226) | E | P1 | Usar a mesma validação da lista geral com verificação adicional de loja, montar IDs da resposta efetiva e exibir erro caso a atualização falhe |
| 054 | [A227](#a227) | E | P1 | Validar o formato e os identificadores em todas as páginas |
| 055 | [A228](#a228) | E | P1 | Derivar confirmação e remoções da mesma consulta concluída, inclusive vazia |
| 056 | [A229](#a229) | E | P1 | Conferir a revisão e o estado do registro no servidor antes da baixa por ausência |
| 057 | [A230](#a230) | E | P1 | Diferenciar omissão de substituição confirmada, comparar pelo vínculo atual e retirar a referência superada da leitura ativa |

##### Mover · Galpão e checkout · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 058 | [A003](#a003) | M | P1 | Tratar detalhe sem coleção válida de produtos como incompleto e sinalizá-lo na lista |
| 059 | [A009](#a009) | M | P1 | Propagar a falha de manifesto ou de detalhe até a referência e a aprovação |
| 060 | [A019](#a019) | M | P1 | Validar a coleção e os identificadores de cada página antes de considerar a lista completa |
| 061 | [A020](#a020) | M | P1 | Exigir evidência local válida da revisão aberta e consultar cancelamentos antes de arquivar ou mover |
| 062 | [A021](#a021) | M | P1 | Passar a condição de geração até cada tentativa e conferir a situação atual antes de repetir um efeito incerto |
| 063 | [A022](#a022) | M | P1 | Compartilhar uma única operação em andamento por empresa, pedido e geração entre os três chamadores |
| 064 | [A023](#a023) | M | P1 | Distinguir “confirmado no Bling, pendente de gravação”, “geração substituída” e “sincronizado” |

##### Devoluções · Triagem, estoque, NF, painel e Toolbox · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 065 | [A287](#a287) | D | P1 | Repetir automaticamente somente diante de recusa comprovada, com política única de cota por conta |
| 066 | [A288](#a288) | D | P1 | Separar erro de resultado vazio |
| 067 | [A289](#a289) | D | P1 | Identificar a solicitação e reservar as unidades da ficha numa transação |
| 068 | [A290](#a290) | D | P1 | Manter saldo e movimentos por unidade ou dividir a ficha ao realizar uma saída parcial |
| 069 | [A291](#a291) | D | P1 | Gravar o vínculo e as retiradas juntos ou registrar pendência durável por doador |
| 070 | [A292](#a292) | D | P1 | Usar a classificação do ciclo e um mesmo formato de resposta |
| 071 | [A294](#a294) | D | P1 | Ler as referências fiscais estruturadas, rejeitar referência incompatível e exigir prova inequívoca para vínculo automático |
| 072 | [A295](#a295) | D | P1 | Validar a estrutura das respostas, registrar pendências de leitura e retomar a varredura dentro da cota |
| 073 | [A296](#a296) | D | P1 | Conferir o documento encontrado contra a chave conhecida |
| 074 | [A298](#a298) | D | P1 | Gravar condicionalmente e verificar o retorno do banco |
| 075 | [A305](#a305) | D | P1 | Aguardar a consulta com prazo visível ou pedir confirmação explícita do modo sem divisão |
| 076 | [A306](#a306) | D | P1 | Conservar a triagem sem bipagem e pedir confirmação da composição para a transmissão integral |
| 077 | [A307](#a307) | D | P1 | Verificar os SKUs distintos elegíveis e pedir identificação quando houver mais de um |
| 078 | [A309](#a309) | D | P1 | Identificar as filas incompletas, manter o último resultado datado e suspender o total consolidado até recuperação |
| 079 | [A310](#a310) | D | P1 | Filtrar pendências antes do limite, paginar com desempate e manter cursor da rotina |
| 080 | [A312](#a312) | D | P1 | Definir filtros de devolução e de peças separadamente |
| 081 | [A313](#a313) | D | P1 | Filtrar pelos itens normalizados e exportar composição por produto com identificação do grupo |
| 082 | [A317](#a317) | D | P1 | Separar reembolso e recebimento no relatório |
| 083 | [A320](#a320) | D | P1 | Alinhar referências ao tipo real da empresa, preservar IDs como texto no transporte e reconciliar vínculos históricos antes de trocar as colunas |
| 084 | [A321](#a321) | D | P1 | Representar explicitamente o caso financeiro sem rastreio físico, com migração compatível e identidade por solicitação |
| 085 | [A324](#a324) | M/D | P1 | Validar a confirmação no corpo em todos os caminhos de registro |
| 086 | [A325](#a325) | M | P1 | Conservar a serialização existente e suspender a gravação quando a leitura falhar |

##### Mover · Transportadoras, Madeira e Amazon · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 087 | [A036](#a036) | M | P1 | Associar cada etiqueta ao pedido e ao volume por identificador confirmado |
| 088 | [A037](#a037) | M | P1 | Separar índices por tipo de identificador, mantendo a normalização de NF |
| 089 | [A038](#a038) | M | P1 | Fazer o enriquecimento fora da seção de gravação |
| 090 | [A039](#a039) | M | P1 | Gravar por substituição atômica, diferenciar criação inicial de falha e só reconhecer o que persistiu |
| 091 | [A041](#a041) | M | P1 | Validar que o documento tem páginas legíveis antes de publicar o cache, separar o arquivo defeituoso para diagnóstico e fazer nova tentativa limitada |

##### Mover · Canário, F1, F2, F3 e Full · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 092 | [A045](#a045) | M | P1 | Exigir correspondência inequívoca de código e ID antes da criação automática |
| 093 | [A046](#a046) | M | P1 | Exigir leitura completa do pacote e validar situação, quantidade e preço de cada linha |
| 094 | [A047](#a047) | M | P1 | Exigir identidade fiscal confirmada para a recuperação automática, comparar o documento retornado e distinguir pesquisa indisponível de ausência comprovada |
| 095 | [A048](#a048) | M | P1 | Reaproveitar o extrator fiscal e validar dados obrigatórios |
| 096 | [A049](#a049) | M | P1 | Transportar a janela original até a reconferência, validar o formato das páginas e diferenciar presença, ausência e consulta inconclusiva |
| 097 | [A051](#a051) | M | P1 | Compartilhar uma classificação explícita de etiqueta disponível, indisponível, envio encerrado e desconhecido |
| 098 | [A052](#a052) | M | P1 | Preservar o resultado da consulta efetiva inclusive no pacote |
| 099 | [A053](#a053) | M | P1 | Exigir detalhe atual e compatível em ID, canal e estado imediatamente antes da alteração |
| 100 | [A054](#a054) | M | P1 | Reconciliar a situação antes de repetir escrita ambígua, encerrar se o alvo já foi atingido e parar se o pedido saiu da origem |
| 101 | [A055](#a055) | M | P1 | Conferir a transição, distinguir aceito de confirmado e reabrir com espera e teto por empresa se reaparecer pendente |
| 102 | [A056](#a056) | M | P1 | Filtrar lojas antes do teto e distribuir as rechecagens em rodízio |
| 103 | [A058](#a058) | M | P1 | Exigir coleção não vazia com SKU identificável em cada item e evidência suficiente da situação fiscal |
| 104 | [A059](#a059) | M | P1 | Registrar intenção durável por empresa e pedido antes da escrita e conciliar a dúvida depois de reiniciar |
| 105 | [A061](#a061) | M | P1 | Centralizar o aceite pelo ID da substituta em todos os caminhos e gravá-lo antes de resolver a recusa |
| 106 | [A062](#a062) | M | P1 | Exigir resultado positivo em cada comparação obrigatória e IDs válidos nos dois lados |
| 107 | [A063](#a063) | M | P1 | Usar referência manual quando faltar a original ou quando o ML confirmar equivalência entre ordem e pacote |
| 108 | [A064](#a064) | M | P1 | Ler a UF efetiva após a correção, validar o vínculo da inscrição e conferir a UF do cadastro antes de alterá-lo |
| 109 | [A065](#a065) | M | P1 | Preservar os campos válidos de origem, mapear intermediador por canal quando necessário e omitir campos alheios à correção conforme o contrato do PUT |
| 110 | [A066](#a066) | M | P1 | Exigir atividade confirmada para substituir uma inscrição, preservar o registro em caso de dúvida e consultar a outra fonte segundo o orçamento |
| 111 | [A068](#a068) | M | P1 | Persistir a evidência por empresa, NF e venda |
| 112 | [A069](#a069) | M | P1 | Manter retenção até receber estado válido que comprove a liberação |
| 113 | [A070](#a070) | M | P1 | Normalizar as formas válidas e permitir apenas pendente ou rejeitada após as proteções fiscais |
| 114 | [A071](#a071) | M | P1 | Canonizar o ID e reservar uma transmissão por empresa e nota antes do efeito |
| 115 | [A073](#a073) | M | P1 | Rodar a fila por empresa preservando prioridade para novas e vez para antigas, com espera para leituras improdutivas |
| 116 | [A074](#a074) | M | P1 | Tratar como primeira instalação apenas arquivo inexistente |
| 117 | [A075](#a075) | M | P1 | Exigir prova positiva para remover cada pendência |
| 118 | [A076](#a076) | M | P1 | Limitar conexão e corpo nas leituras, expor última rodada e isolar a dúvida de entrega por nota |
| 119 | [A081](#a081) | M | P1 | Validar a estrutura de cada linha |
| 120 | [A082](#a082) | M | P1 | Propagar anomalias impeditivas ao estado e bloquear a disponibilização de uma cancelada independentemente do sucesso da movimentação física |
| 121 | [A083](#a083) | M | P1 | Persistir a pendência antes de retirar a evidência anterior, verificar o retorno e marcar o período incompleto em erro |
| 122 | [A087](#a087) | M | P1 | Validar o pacote e todas as entradas esperadas antes de promovê-lo |
| 123 | [A088](#a088) | M | P1 | Identificar lote imutável e guardar o conjunto exato entregue |

##### Shopee · NF, envio, valores e retiradas · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 124 | [A238](#a238) | S | P1 | Preservar as pendências por loja, sentido e chave até confirmação ou baixa justificada |
| 125 | [A239](#a239) | M/S | P1 | Escrever em temporário e renomear, como no mapa de pedidos |
| 126 | [A240](#a240) | S | P1 | Contar falhas por arquivo e XML, validar o ZIP temporário antes da publicação e reter o anterior |
| 127 | [A241](#a241) | S | P1 | Para saídas, conferir emitente no XML e na chave contra o cadastro da loja |
| 128 | [A245](#a245) | S | P1 | Centralizar o texto e a decisão no mesmo calendário de São Paulo |
| 129 | [A246](#a246) | M/S | P1 | Adicionar estado completo, parcial ou falho por loja com faltantes por tipo e tarefa, instante da última rodada íntegra e nova tentativa limitada às pendências |
| 130 | [A247](#a247) | S | P1 | Exigir uma lista válida para concluir ausência |
| 131 | [A250](#a250) | M/S | P1 | Exigir evidência positiva de processamento para cada nota ou conciliação das pendentes antes da baixa |
| 132 | [A251](#a251) | M/S | P1 | Exigir os dados da própria ficha e confrontar a empresa ativa com o vínculo cadastrado antes de preparar o envio |
| 133 | [A253](#a253) | S | P1 | Criar estado de prontidão desconhecida e repetir a leitura em prazo limitado |
| 134 | [A254](#a254) | S | P1 | Conferir primeiro a identidade e os estados impeditivos do pedido |
| 135 | [A255](#a255) | S | P1 | Controlar prontidão e resultado por pacote |
| 136 | [A256](#a256) | S | P1 | Resolver a responsabilidade logística antes de qualquer escrita, preferindo a consulta em lote com os campos necessários |
| 137 | [A257](#a257) | S | P1 | Interpretar códigos conhecidos e reconciliar a nota existente com a NF autorizada do pedido |
| 138 | [A258](#a258) | S/M | P1 | Guardar os candidatos e identificar o vínculo pelo canal, loja e situação válidos, aproveitando as páginas já lidas |
| 139 | [A259](#a259) | S | P1 | Analisar a estrutura completa da NF e o protocolo aplicável, confrontar identidade fiscal e emitente esperado antes de preparar o arquivo |
| 140 | [A264](#a264) | S/M | P1 | Conferir a identidade retornada antes de extrair os valores e validar a estrutura da resposta |
| 141 | [A265](#a265) | S/M | P1 | Comparar os números solicitados e devolvidos, validar continuação, conservar ausências e indicar pendências por pedido |
| 142 | [A266](#a266) | S/M | P1 | Tratar ausência de lista, cursor faltante ou repetido e teto como cobertura incompleta |
| 143 | [A267](#a267) | S/D | P1 | Distinguir ausência verificada de consulta indisponível nas duas interfaces |
| 144 | [A268](#a268) | S | P1 | Registrar a cobertura de cada etapa, distinguir logística desconhecida de postagem inválida, preservar o último índice íntegro e indicar quando a consulta negativa exige reconferência |
| 145 | [A272](#a272) | S | P1 | Priorizar a solicitação explícita, verificar se pertence à venda e sinalizar ambiguidade quando houver várias sem escolha |
| 146 | [A273](#a273) | S | P1 | Vincular o evento à devolução e reconhecer somente estados terminais confirmados da logística reversa |
| 147 | [A275](#a275) | S | P1 | Aplicar prazo por chamada e orçamento por loja, com trava compartilhada entre operações da mesma loja |
| 148 | [A277](#a277) | S | P1 | Reservar horários em fila por conta e aplicar localmente o prazo informado pelo Bling |

##### Mover · Margem, devoluções, previsão e compras · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 149 | [A092](#a092) | M | P1 | Ler a mesma entrada por período no detalhe e no total |
| 150 | [A093](#a093) | M | P1 | Distinguir carregando, falha, ausência de cobertura, zero confirmado e canal inaplicável |
| 151 | [A094](#a094) | M | P1 | Compartilhar a decisão do frete efetivo com o cálculo por pedido |
| 152 | [A095](#a095) | M | P1 | Priorizar o repasse fechado e separar qualquer serviço externo comprovado, como motoboy |
| 153 | [A097](#a097) | M | P1 | Guardar a origem específica da tarifa |
| 154 | [A101](#a101) | M/S | P1 | Solicitar explicitamente o contrato bruto paginado que fornece os campos financeiros, preservando o formato padrão usado pelo serviço de Devoluções |
| 155 | [A102](#a102) | M | P1 | Nas operações que gravam, derivar a loja da configuração da empresa e rejeitar divergência, como já ocorre na conciliação |
| 156 | [A103](#a103) | M | P1 | Compartilhar o intervalo de São Paulo, do início local até o início seguinte exclusivo, inclusive na conciliação |
| 157 | [A114](#a114) | M | P1 | Validar o formato de cada resposta antes de substituir o último detalhe confiável |
| 158 | [A119](#a119) | M | P1 | Compartilhar o calendário de `lib/checkout/historico.js:101–106` |
| 159 | [A120](#a120) | M | P1 | Contar unidades com margem conhecida e indicar a cobertura |
| 160 | [A127](#a127) | M | P1 | Vincular a confirmação à versão dos produtos, quantidades e preços da prévia |

##### Mover · Cota, agendas, interrupções e Magalu · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 161 | [A154](#a154) | M | P1 | Aguardar o término do servidor e das tarefas sob o mesmo prazo global |
| 162 | [A156](#a156) | M | P1 | Resolver ambos os lados pelo mesmo contrato usado na vigia |
| 163 | [A157](#a157) | M | P1 | Diferenciar parada solicitada em memória de parada persistida |
| 164 | [A158](#a158) | M | P1 | Exigir data válida antes de calcular vencimento |
| 165 | [A163](#a163) | M | P1 | Relacionar entrega, estorno, nota e valor por pacote |
| 166 | [A164](#a164) | M | P1 | Exigir lista reconhecida em cada página |
| 167 | [A165](#a165) | M | P1 | Iniciar base vazia só na primeira coleta comprovada |
| 168 | [A166](#a166) | M | P1 | Unificar o filtro e serializar ou compartilhar a execução por empresa |
| 169 | [A167](#a167) | M | P1 | Cancelar a consulta e o corpo por prazo, registrar o erro por empresa, continuar o restante e liberar o indicador em bloco de finalização |

##### Mover · Relatórios do WMS · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 170 | [A033](#a033) | M | P1 | Verificar coerência entre as fontes por empresa antes de classificar |

##### Mover · Operação auxiliar e catálogo · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 171 | [A168](#a168) | M | P1 | Manter saldo desconhecido separado de zero |
| 172 | [A169](#a169) | M | P1 | Exigir um único código exato e reconferir o detalhe |
| 173 | [A170](#a170) | M | P1 | Resolver uma única venda na janela, distinguir busca incompleta de ausência e rejeitar ambiguidades no ponto de escrita |
| 174 | [A171](#a171) | M | P1 | Exigir identidade do item mesmo em pedido simples, distinguir edição idêntica de conflito e confirmar o resultado antes da NF |
| 175 | [A172](#a172) | M | P1 | Usar a quantidade confirmada da linha vendida em ambos os caminhos |
| 176 | [A174](#a174) | M | P1 | Calcular a base e o desconto conforme a unidade original e preservar o líquido em centavos |
| 177 | [A176](#a176) | M | P1 | Comparar totais em centavos inteiros em ambos os caminhos |
| 178 | [A177](#a177) | M | P1 | Manter resultado incerto e repetir a leitura |
| 179 | [A178](#a178) | M | P1 | Registrar geração pendente de conciliação, preservar a proteção contra reemissão e consultar a NF vinculada ao pedido |
| 180 | [A181](#a181) | M | P1 | Preservar um identificador da operação no celular até a confirmação e conferir o tipo esperado no banco |
| 181 | [A183](#a183) | M | P1 | Unir os dois passos em transação e reconciliar pendências órfãs |
| 182 | [A184](#a184) | M | P1 | Executar decisão e efeito em transação condicionada ao estado pendente |
| 183 | [A185](#a185) | M | P1 | Validar pares e sequência cronológica e separar as pendências dos totais fechados |
| 184 | [A186](#a186) | M | P1 | Validar primeiro e substituir em transação |
| 185 | [A187](#a187) | M | P1 | Aplicar uma regra única de compatibilidade ou prioridade no cadastro e na leitura |
| 186 | [A188](#a188) | M | P1 | Gravar o dia e seu histórico em uma transação, preservando a primeira hora original |
| 187 | [A189](#a189) | M | P1 | Versionar a escala por vigência e arquivar versões usadas |

##### Expedição · Coletas e sincronização · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 188 | [A201](#a201) | E/M | P2 | Guardar empresa, pedido, volume e ciclo nos bipes e consultar o ciclo vigente |
| 189 | [A212](#a212) | E | P2 | Concluir a mesma leitura uma única vez, com a foto original e nova validação do cartão e do pedido |
| 190 | [A213](#a213) | E | P2 | Vincular a trava ao ciclo de abertura e fechamento da câmera, inclusive no abandono |
| 191 | [A214](#a214) | E | P2 | Exibir a contagem de problemas no cartão e reservar a conclusão integral para todos entregues |
| 192 | [A223](#a223) | E | P2 | Combinar fila durável, limite de memória, tempo máximo e remoção da cópia transitória após confirmação |
| 193 | [A225](#a225) | E | P2 | Se a migração continuar necessária, congelar os IDs antes de alterar, registrar o ponto de retomada e distinguir pausa, falha e conclusão |
| 194 | [A231](#a231) | E | P2 | Aplicar a espera longa apenas à ausência comprovada |
| 195 | [A232](#a232) | E | P2 | Exigir identidade coincidente e situação válida antes da decisão |
| 196 | [A233](#a233) | E | P2 | Consolidar por empresa e pedido, com prazo curto de atualização e prioridade para lacunas de uma leitura ativa |
| 197 | [A234](#a234) | E | P2 | Reservar a aproximação por horário aos registros legados identificados, indicando a incerteza |
| 198 | [A235](#a235) | E | P2 | Incluir a coleção de códigos e o instante de saída no backup, validar sua restauração e preservar o prazo original |

##### Mover · Galpão e checkout · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 199 | [A004](#a004) | M | P2 | Separar “guardadas” de “sem identificação” e “quantidade desconhecida” |
| 200 | [A006](#a006) | M | P2 | Pedir identificação individual antes de misturar capacidades ou preservar a composição por caixa |
| 201 | [A007](#a007) | M | P2 | Validar os mapas antes de alterar o arquivo e recusar conteúdo incompatível |
| 202 | [A012](#a012) | M | P2 | Preservar o motivo no histórico e associar a validade da dispensa ao ciclo e à composição autorizados |
| 203 | [A013](#a013) | M | P2 | Usar a escrita atômica do projeto nas duas gravações |
| 204 | [A018](#a018) | M | P2 | Compartilhar uma função de dia operacional em `America/Sao_Paulo` entre o contador e o histórico |
| 205 | [A024](#a024) | M | P2 | Encerrar por exclusão somente após confirmação na consulta do pedido |

##### Devoluções · Triagem, estoque, NF, painel e Toolbox · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 206 | [A293](#a293) | D | P2 | Vincular a consulta ao pacote, ao modal e ao SKU ainda selecionados |
| 207 | [A299](#a299) | D | P2 | Separar emissão, vínculo e baixa no resultado do lote |
| 208 | [A300](#a300) | D | P2 | Usar o mesmo resolvedor por chave e série nos dois pontos, verificar a gravação e distinguir falha de leitura de ausência |
| 209 | [A311](#a311) | D | P2 | Aplicar a chave de dados da ficha, considerar o canal e consultar os pedidos em lotes completos |
| 210 | [A314](#a314) | D | P2 | Paginar pela última data e ID, fixando o início da consulta |
| 211 | [A315](#a315) | D | P2 | Usar categoria “não identificado” para quem continua sem evidência e manter a união dos dois nomes confirmados do ML |
| 212 | [A316](#a316) | D | P2 | Formatar instantes no fuso comercial e interpretar datas civis sem conversão de instante |
| 213 | [A318](#a318) | D | P2 | Centralizar o agendamento no servidor e mostrar no painel a última rodada ou coordenar a execução por ID e empresa |
| 214 | [A319](#a319) | D | P2 | Permitir selecionar a linha fiscal afetada e registrar separadamente o recebido e a base de valor da venda |
| 215 | [A326](#a326) | M | P2 | Verificar a identidade fiscal retornada e exigir decisão conclusiva sobre duplicidade ou conciliar antes de salvar |

##### Mover · Transportadoras, Madeira e Amazon · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 216 | [A040](#a040) | M | P2 | Manter a espera e separar por conta e lote |
| 217 | [A042](#a042) | M | P2 | Detectar múltiplos arquivos, distinguir anexos de etiquetas e validar cada volume antes de juntar |
| 218 | [A043](#a043) | M | P2 | Guardar se o canal veio de inferência ou de fonte confirmada |

##### Mover · Canário, F1, F2, F3 e Full · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 219 | [A050](#a050) | M | P2 | Marcar coleta incompleta em ausência de campos necessários ou contradição na paginação |
| 220 | [A057](#a057) | M | P2 | Manter orçamento por rodada, cursor ou fatias de data, sinal de cobertura incompleta e retomada até fechar |
| 221 | [A067](#a067) | M | P2 | Separar ausência comprovada de indisponibilidade |
| 222 | [A077](#a077) | M | P2 | Cobrir corpos de erro e consultas auxiliares |
| 223 | [A078](#a078) | M | P2 | Retornar indeterminado para página inválida e buscar a data faltante |
| 224 | [A079](#a079) | M | P2 | Aplicar escrita atômica e leitura estrita em todas as operações |
| 225 | [A080](#a080) | M | P2 | Derivar diretório por empresa e passar os métodos de consulta pela fábrica, mantendo a opção explícita de desligar a vigia |
| 226 | [A084](#a084) | M | P2 | Reservar parte do orçamento para canceladas e manter cursor por empresa também fora da janela |
| 227 | [A085](#a085) | M | P2 | Passar cada consulta pelo controle da conta com prioridade de fundo, registrar 429 e adiar o trabalho pesado em horário operacional |
| 228 | [A086](#a086) | M | P2 | Injetar os clientes por capacidade a partir da configuração ativa, com normalização de apelidos |
| 229 | [A089](#a089) | M | P2 | Validar as leituras, gravar atomicamente e só acusar sucesso após persistência |
| 230 | [A090](#a090) | M | P2 | Aplicar prazo por tentativa e por empresa, incluindo o corpo, registrar falha e prosseguir para a próxima |
| 231 | [A091](#a091) | M | P2 | Centralizar o dia operacional em São Paulo para F1 e memória dos fluxos |

##### Shopee · NF, envio, valores e retiradas · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 232 | [A242](#a242) | S | P2 | Nomear cada XML pela identidade fiscal verificada e conferir a igualdade dos conjuntos antes de publicar |
| 233 | [A243](#a243) | S | P2 | Particionar o histórico por período e consultar todos os períodos abrangidos, inclusive nas buscas retroativas |
| 234 | [A244](#a244) | M/S | P2 | Entregar lotes sucessivos dentro do teto, mantendo a interface de um ZIP por vez |
| 235 | [A248](#a248) | S | P2 | Guardar o sentido e devolver as candidatas com distinção de venda e devolução, mantendo o campo singular apenas para correspondência inequívoca |
| 236 | [A249](#a249) | S | P2 | Tratar somente arquivo ausente na inicialização como mapa vazio |
| 237 | [A260](#a260) | S | P2 | Exigir sucesso HTTP, integridade do arquivo compactado e documento completo |
| 238 | [A261](#a261) | S | P2 | Preservar o teto de chamadas e distinguir pesquisa incompleta |
| 239 | [A262](#a262) | S | P2 | Manter o ciclo diário barato, complementar com alterações recentes e uma fila persistida de pendências por pedido |
| 240 | [A263](#a263) | S | P2 | Distinguir observação explicitamente vazia de leitura incompleta conforme o contrato confirmado |
| 241 | [A269](#a269) | S | P2 | Reutilizar a listagem por atualização e sua indicação de cobertura |
| 242 | [A270](#a270) | S | P2 | Guardar a cobertura efetiva e recortar apenas quando a janela solicitada estiver coberta |
| 243 | [A271](#a271) | S | P2 | Compartilhar um paginador que trate a base da conta, a continuação e a resposta parcial |
| 244 | [A274](#a274) | S/M | P2 | Preservar os dois campos, priorizando a variação identificada e usando o pai como alternativa |
| 245 | [A276](#a276) | S | P2 | Registrar por loja a cobertura das duas listas, horário do último sucesso completo e idade das pendências |
| 246 | [A278](#a278) | S | P2 | Incluir a loja no contrato de consulta, nos filtros e na identidade dos eventos |
| 247 | [A279](#a279) | S | P2 | Guardar lote, loja, progresso e resultados de cada item em disco de forma atômica |
| 248 | [A280](#a280) | S | P2 | Manter as tentativas automáticas para leituras |
| 249 | [A281](#a281) | S | P2 | Compartilhar a operação em andamento por provedor e empresa, validar a resposta inteira e publicar por renomeação atômica |

##### Mover · Margem, devoluções, previsão e compras · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 250 | [A096](#a096) | M | P2 | Avaliar o repasse primeiro |
| 251 | [A098](#a098) | M | P2 | Atualizar as parcelas conhecidas e preservar margem indeterminada quando faltar imposto |
| 252 | [A099](#a099) | M | P2 | Contar só alterações confirmadas no resultado efetivo e separar simulação, falha parcial e sucesso |
| 253 | [A100](#a100) | M | P2 | Desempatar por ID imutável, controlar duplicatas e interromper se o conjunto mudar durante a leitura |
| 254 | [A104](#a104) | M/S | P2 | Avançar a partir do limite já lido, sem buracos, mantendo a janela máxima e a deduplicação |
| 255 | [A105](#a105) | M | P2 | Detectar página adicional ou dividir o intervalo ao atingir o teto |
| 256 | [A106](#a106) | M | P2 | Determinar os destinos elegíveis antes do rateio e atribuir a sobra de centavos |
| 257 | [A107](#a107) | M | P2 | Separar zero confirmado, campo ausente e dia sem leitura |
| 258 | [A108](#a108) | M | P2 | Armazenar o dado por pedido em histórico apropriado ou restringir o indicador às datas comprovadas |
| 259 | [A109](#a109) | M | P2 | Incluir estados físicos não terminais no rodízio com limite de lote |
| 260 | [A110](#a110) | M | P2 | Exigir compatibilidade de todos os identificadores disponíveis |
| 261 | [A111](#a111) | M | P2 | Propagar quantidade e valor pendentes até a tabela e o grupo de demais SKUs |
| 262 | [A112](#a112) | M | P2 | Identificar devolução com múltiplos produtos e fornecer as quantidades por item |
| 263 | [A113](#a113) | M | P2 | Ignorar o cache no clique explícito e expirar consultas automáticas |
| 264 | [A115](#a115) | M | P2 | Usar meia-noite seguinte exclusiva |
| 265 | [A116](#a116) | M | P2 | Serializar por empresa ou reconciliar alterações por registro e versão antes de gravar |
| 266 | [A121](#a121) | M | P2 | Definir e documentar como tratar o item que cruza o limite |
| 267 | [A122](#a122) | M | P2 | Validar situação, quantidade pedida e quantidade já recebida antes de declarar cobertura |
| 268 | [A123](#a123) | M | P2 | Deduplicar por empresa e ID antes de ler o detalhe e aplicar o limite |
| 269 | [A124](#a124) | M | P2 | Consolidar demanda e estoque por identidade comprovada ou sinalizar conflito de cadastro |
| 270 | [A125](#a125) | M | P2 | Aplicar prazo por página e por operação |
| 271 | [A126](#a126) | M | P2 | Confirmar se há linha adicional ao atingir exatamente o limite |
| 272 | [A128](#a128) | M | P2 | Detectar troca de período sobreposto durante a leitura ou agregar sobre uma única versão consistente do banco |

##### Mover · Cota, agendas, interrupções e Magalu · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 273 | [A148](#a148) | M | P2 | Colocar as varreduras manuais na mesma fila de fundo com nome, janela e pausa por conta |
| 274 | [A149](#a149) | M | P2 | Revalidar a pausa e a validade da ficha imediatamente antes de enviar |
| 275 | [A150](#a150) | M | P2 | Separar a progressão de recuo por classe e registrar a classe na ficha |
| 276 | [A151](#a151) | M | P2 | Converter os dois formatos antes de aplicar os limites de duração |
| 277 | [A152](#a152) | M | P2 | Exibir falha e idade da última gravação íntegra, tentar novamente em prazo limitado e definir uma retomada conservadora do fundo quando houver falha de leitura |
| 278 | [A155](#a155) | M | P2 | Registrar cada temporizador e cron, impedir novos disparos no encerramento e acompanhar a promessa até o fim do trabalho efetivo |
| 279 | [A159](#a159) | M | P2 | Rastrear documentos realmente presentes na origem, validar a cópia e repetir pendências antes da purga da última via |
| 280 | [A160](#a160) | M | P2 | Separar volume candidato e volume removido confirmado |
| 281 | [A161](#a161) | M | P2 | Padronizar respostas com estado, quantidades e motivo |
| 282 | [A162](#a162) | M | P2 | Gravar em temporário e publicar por troca atômica |

##### Mover · Relatórios do WMS · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 283 | [A025](#a025) | M | P2 | Calcular por empresa com as mesmas datas na quantidade e no divisor |
| 284 | [A026](#a026) | M | P2 | Comparar saldo × dias com 7 × saídas |
| 285 | [A027](#a027) | M | P2 | Usar a data final dos dados e recarregar as consultas na virada do dia paulista |
| 286 | [A028](#a028) | M | P2 | Invalidar os históricos dependentes quando o estoque mudar, impedir que uma resposta antiga substitua uma nova e mostrar o horário de cada fonte |
| 287 | [A029](#a029) | M | P2 | Calcular a data dentro da seleção e rotular à parte o que for do galpão todo |
| 288 | [A030](#a030) | M | P2 | Exportar cm³ ou manter pelo menos seis casas decimais em m³ |
| 289 | [A031](#a031) | M | P2 | Manter a contagem por empresa com nome explícito e acrescentar uma identidade da onda física partilhada |
| 290 | [A032](#a032) | M | P2 | Retornar empresas esperadas, consultadas e seus avisos |
| 291 | [A034](#a034) | M | P2 | Propagar o corte desconhecido por empresa |
| 292 | [A035](#a035) | M | P2 | Registrar no leitor os descartes por motivo e arquivo, mantendo distinção entre fragmento inicial de corte e linha completa corrompida |

##### Mover · Operação auxiliar e catálogo · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 293 | [A173](#a173) | M | P2 | Agrupar a demanda pelo produto físico e conferir o total de todos os kits antes de editar |
| 294 | [A175](#a175) | M | P2 | Admitir somente o resíduo explicado pelo rateio e conferir limites e sinal |
| 295 | [A179](#a179) | M | P2 | Reservar o nível por pedido antes do envio e reconciliar recibos incertos |
| 296 | [A180](#a180) | M | P2 | Percorrer as páginas pelo cursor existente e sinalizar leitura parcial |
| 297 | [A182](#a182) | M | P2 | Repetir escritas apenas com deduplicação persistida ou conciliação da primeira operação |
| 298 | [A190](#a190) | M | P2 | Paginar com ordenação estável e desempate por ID, inclusive nos dados auxiliares |
| 299 | [A191](#a191) | M | P2 | Propagar a atualização forçada e respeitar a validade em todos os caminhos |
| 300 | [A192](#a192) | M | P2 | Manter um único agendamento por conta ativa e descartar cargas substituídas |
| 301 | [A193](#a193) | M | P2 | Associar cada consulta à geração que a iniciou e conferir antes de qualquer alteração em memória ou disco |
| 302 | [A194](#a194) | M | P2 | Só aceitar fim de listagem com resposta de formato válido |

##### Qualidade, testes e documentação · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 303 | [A340](#a340) | M | P2 | Preservar o limite como objetivo de experiência |
| 304 | [A341](#a341) | M | P2 | Conservar o nome do teste, a primeira asserção, a primeira linha do projeto e o trecho final necessário |
| 305 | [A349](#a349) | D | P2 | Extrair o cruzamento para módulo puro importado pelo servidor e pelo teste |
| 306 | [A354](#a354) | M/D | P2 | Manter uma referência estável por entrega, registrar o que foi aceito e separar pendências residuais |

### D3. Estrutural

**Uma quarta empresa ainda exige trabalho nos quatro serviços.** Preservar as três empresas atuais e permitir que uma empresa em preparação suba com recursos desligados. O cadastro precisa indicar nome canônico, apelidos exclusivos, conta de cota, canais habilitados, depósitos por finalidade, relógio comercial, capacidade de checkout, participação no galpão e integrações ativas. A tabela de embarque da seção B e os testes por capacidade abaixo são o critério de liberação. Resolver [A328](#a328) antes de levar um cadastro incompleto ao ambiente de operação.

| PR | Serviço e arquivos de partida | Objetivo | Teste e aceite |
|---|---|---|---|
| S01 | M · `lib/checkout/noturna-empresa.js` | Publicar conclusão por empresa e etapa, com hora da última resposta válida | Provocar HTTP 429 em uma loja e êxito na outra. A primeira mostra atraso e próxima tentativa. A segunda segue dentro da própria cota. Ver [A161](#a161). |
| S02 | M · `lib/checkout/painel/dashboard.html` | Mostrar no fechamento os dados vencidos ou incompletos | Cortar histórico e interromper uma fonte. Tela e exportação identificam loja afetada e data válida. Não fechar lucro consolidado sem os componentes necessários. |
| S03 | D · `lib/empresas.js`, `scripts/nova-empresa.js` | Produzir exemplo de configuração de empresa inativa com capacidades explícitas | Gerar uma quarta empresa fictícia, validar paridade do contrato e deixar inativas todas as rotinas não contratadas. As três anteriores preservam a configuração. |
| S04 | M · `lib/empresas/registro.js`, `config/empresas.js` | Validar o mesmo exemplo no consumidor | Quarta empresa sem galpão nem TikTok inicia, com serviços não habilitados ausentes das agendas. Dois apelidos conflitantes falham antes de publicar. |
| S05 | M · `lib/galpao-estoque.js` | Registrar a rua piloto com dimensão útil, carga admissível e folgas | Posição compartilhada, caixa sem medida e master de seis misturada com doze. Desconhecido impede sugestão automática. Embalagem de cadastro diferente exige medição separada. Ver [A006](#a006). |
| S06 | M · `lib/checkout/painel/guardar.html` | Sugerir um endereço que comporte fisicamente a master | Uma caixa de volume menor que o vão, porém larga demais, é rejeitada. Testar orientação permitida, peso acumulado e ocupação da outra empresa. Sem dados confiáveis, pedir medição. |
| S07 | M · `lib/galpao-estoque.js` | Ligar caixas identificadas ao palete, conforme passo 11 | Montar palete com três caixas, retirar uma, mover o conjunto, perder a resposta e repetir. Só as duas remanescentes mudam de posição, uma vez, com seus respectivos proprietários. |
| S08 | M · `lib/checkout/rotas-galpao-relatorios.js` | Propor consolidação por espaço físico e visitas, com conferência humana | Quatro saldos pequenos, uma posição já aberta e outra compartilhada. Só sugerir o que cabe sem misturar condição. Confirmar a liberação real do espaço após os dois bipes. |

**Meta da rua piloto.** Separar as unidades soltas primeiro quando isso evita abrir uma master. Entre opções que conseguem atender a demanda, testar esvaziar o menor saldo compatível e depois ordenar o percurso. Comparar percursos e posições efetivamente liberadas por cem linhas separadas. Um SKU que zera em posição compartilhada não liberou automaticamente a posição inteira. Para o operador, mostrar de qual posição tirar, quantidade a retirar e em qual caixa colocar. O EAN identifica o produto. A etiqueta da master identifica aquela embalagem e seu conteúdo confirmado. Dar baixa parcial e reimprimir conservam a identidade da caixa.

Para o palete, registrar base, altura, peso, quantidade por camada e restrições declaradas de empilhamento e orientação. Considerar os limites aprovados para a estrutura e a capacidade real disponível. Uma sugestão é convite à conferência. Confirmar a condição física com o operador. Reservar a balança para uma fase posterior, com tara por embalagem, peso de referência e tolerância medida. Antes, medir despachos de retidos, divergências por cem linhas, idade de pendências, distância ou tempo por onda e espaços liberados.

#### Sequência de infraestrutura, qualidade e manutenção

##### Quatro serviços · Nova empresa · P1

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 307 | [A328](#a328) | M/D | P1 | Gerar a indicação de inatividade também para o Mover e respeitá-la na seleção padrão |

##### Quatro serviços · Nova empresa · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 308 | [A329](#a329) | D/M | P2 | Reservar todos os aliases na validação do gerador |
| 309 | [A330](#a330) | M | P2 | Compartilhar a seleção de ativas, deduplicar por identidade antes do agendamento, aplicar a exclusão e manter o nome de armazenamento legado na saída |
| 310 | [A331](#a331) | M | P2 | Resolver a aplicação de checkout por uma fábrica comum para os novos cadastros |
| 311 | [A332](#a332) | M | P2 | Montar a base mínima pelo registro e manter as personalizações históricas como opções |
| 312 | [A333](#a333) | M/D | P2 | Resolver os passos conforme capacidades e verificar o adaptador realmente usado na coleta histórica |
| 313 | [A335](#a335) | M | P2 | Gerar ambos os formatos a partir da seleção fiscal efetiva |
| 314 | [A336](#a336) | S | P2 | Na ausência de lista explícita, incluir as empresas declaradas com Full além do padrão histórico aplicável |
| 315 | [A337](#a337) | E | P2 | Condicionar a segunda instalação a uma configuração de lojas e situações por empresa, com origem, filas e volume próprios |
| 316 | [A338](#a338) | M | P2 | Extrair primeiro a consulta em lotes para uma função compartilhada com o cliente recebido por parâmetro |

##### Devoluções · Triagem, estoque, NF, painel e Toolbox · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 317 | [A322](#a322) | D/M | P2 | Gerar as fichas necessárias de uma declaração validada |
| 318 | [A323](#a323) | D | P2 | Testar respostas e efeitos com o mesmo cenário nas instâncias reais do aplicativo |

##### Expedição · Coletas e sincronização · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 319 | [A236](#a236) | E/M | P2 | Começar por um perfil de implantação por empresa com disco próprio, mapas derivados de uma fonte e destino de fotos fornecido pelo servidor |

##### Qualidade, testes e documentação · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 320 | [A342](#a342) | M | P2 | Gerar inventário das páginas servidas e dos scripts que foram compilados |
| 321 | [A343](#a343) | M | P2 | Começar pela montagem da Projeção no dashboard, extraindo só esse módulo |
| 322 | [A350](#a350) | D | P2 | Usar uma função comum no servidor e na fábrica, com diferenças documentadas passadas pela configuração |
| 323 | [A351](#a351) | D | P2 | Separar páginas opcionais e obrigatórias, compilar também os scripts externos servidos, verificar os atributos admitidos e manter o navegador como teste de comportamento |
| 324 | [A352](#a352) | D | P2 | Definir prazo por classe de teste, registrar qual está rodando e exibir a causa relevante |
| 325 | [A353](#a353) | D | P2 | Migrar primeiro um cálculo puro e depois um caso de uso inteiro por vez, mantendo adaptadores de contrato e os dois caminhos de leitura durante a verificação |

##### Shopee · NF, envio, valores e retiradas · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 326 | [A282](#a282) | S | P2 | Montar a aplicação real com chamadas externas simuladas e testar lista normal, modo cru, pedido e rastreio nas três lojas |
| 327 | [A283](#a283) | S | P2 | Substituir as cópias por chamadas reais e incorporar o teste adicional à bateria executada |
| 328 | [A284](#a284) | S | P2 | Fixar a dependência de desenvolvimento e tratar o código de saída como obrigatório |
| 329 | [A285](#a285) | S | P2 | Subordinar também esses temporizadores ao modo sem tarefas externas |

##### Mover · Ads e preço · P2

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 330 | [A129](#a129) | M | P2 | Resolver a empresa canônica uma vez, conferir o plano e derivar dela a pasta e a chave da fila |
| 331 | [A130](#a130) | M | P2 | Devolver uma versão imutável por revisão |
| 332 | [A131](#a131) | M | P2 | Manter o orçamento vigente até confirmar a redução ou registrar a dependência explícita e conferir novamente antes da expansão |
| 333 | [A132](#a132) | M | P2 | Derivar a decisão das ações finais, distinguir aceite parcial e informar os valores solicitados e autorizados |
| 334 | [A133](#a133) | M | P2 | Validar os valores monetários de cada proposta antes das contas e recusar qualquer plano com totais não finitos |
| 335 | [A134](#a134) | M | P2 | Conciliar dados da mesma competência |
| 336 | [A135](#a135) | M | P2 | Usar o mesmo validador na escrita e leitura |
| 337 | [A136](#a136) | M | P2 | Validar também o saldo de unidades e pedidos fora de Ads na mesma janela |
| 338 | [A137](#a137) | M | P2 | Validar ano, mês e dia por calendário antes de comparar com a data de São Paulo |
| 339 | [A138](#a138) | M | P2 | Montar texto, estratégia, risco e resumo financeiro depois de todos os cortes |
| 340 | [A139](#a139) | M | P2 | Copiar apenas os campos financeiros previstos e fixar agente e pisos após essa cópia |
| 341 | [A140](#a140) | M | P2 | Distinguir primeiro pedido de continuação do mesmo teste |
| 342 | [A141](#a141) | M | P2 | Vincular a origem de cada lote à empresa canônica no extrator e recusar linhas com identificação divergente antes de medir preço ou margem |
| 343 | [A142](#a142) | M | P2 | Tratar falhas por produto e por preço medido |
| 344 | [A143](#a143) | M | P2 | Comparar oferta e preço vigente na mesma base e sinalizar ofertas incoerentes |
| 345 | [A144](#a144) | M | P2 | Exigir estado conhecido e elegibilidade para a oferta antes de recomendar participação |
| 346 | [A145](#a145) | M | P2 | Exigir valores finitos em reais e percentual antes de comparar com o piso, inclusive na margem pós-Ads quando exigida |
| 347 | [A146](#a146) | M | P2 | Validar o formato dos registros na leitura |

##### Quatro serviços · Nova empresa · P3

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 348 | [A334](#a334) | M | P3 | Acrescentar o minuto escolhido à reserva durante o laço |
| 349 | [A339](#a339) | D | P3 | Reduzir a lista ao inventário atual, registrando a justificativa por adaptador, e testar a regressão de um par removido |

##### Mover · Cota, agendas, interrupções e Magalu · P3

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 350 | [A153](#a153) | M | P3 | Usar a mesma virada na consulta e na admissão, inclusive durante pausa |

##### Qualidade, testes e documentação · P3

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 351 | [A344](#a344) | M | P3 | Confirmar alcance antes de excluir |
| 352 | [A345](#a345) | M | P3 | Remover só a supressão redundante |
| 353 | [A348](#a348) | E | P3 | Em uma etapa obrigatória de CI para mudanças de coleta, instalar versões definidas e exigir o cenário com navegador |

##### Mover · Ads e preço · P3

| Ordem | Ficha | Serviço | Prioridade | Objetivo do PR |
|---:|---|---|---|---|
| 354 | [A147](#a147) | M | P3 | Comparar a diferença em centavos com a razão máxima permitida |

<a name="preservar"></a>
## E. O que manter

| Decisão que funciona | Por que vale preservar | Controle contra regressão |
|---|---|---|
| Ondas com carrinho, caixas identificadas e conferência de posição e produto | Atende à separação em lote da equipe. O segundo estoquista pode continuar a preparação sem memorizar quem pegou cada item. | Dois pedidos com o mesmo SKU, uma troca de caixa e dois aparelhos. Só o pedido com a caixa certa pode avançar. |
| Diferença entre estoque por empresa e espaço físico compartilhado | O saldo fiscal é de uma empresa. A posição pode estar ocupada por outra. A AMB não precisa participar do galpão compartilhado para receber checkout. | Falha de uma loja preserva o que se sabe da outra. A posição que depende de duas leituras fica indeterminada. |
| Confirmação de defeito e isolamento das posições de defeito | A separação comum deve continuar fora da área de defeitos. | Marcar defeito e conferir que nenhuma onda o oferece. Testar também a peça ainda sem laudo. |
| Dois cartões na triagem parcial, uma busca e inserção conjunta | O operador mantém a evidência do problema e a equipe pode trabalhar cada destino fiscal. | Uma devolução, três peças, dois destinos, dois cartões, um volume e zero duplicações na repetição. |
| Arquivo anterior preservado na falha de leitura dos conferidos | #1304 evita perder uma lista inteira ao tentar registrar mais um pedido com o disco indisponível. | Repetir a prova do R04 e verificar os bytes do arquivo anterior. |
| Consulta de recibo na reabertura e revisão da caixa | #1310, #1311 e #1313 resolvem partes importantes da recuperação normal. | Conservar o caso simples junto da repetição com dois operadores, resposta perdida e falha de leitura. |
| Conferência no fechamento da Expedição | #42 rejeita o caso básico de um celular desatualizado. | Preservar o teste e acrescentar o bipe seguinte aberto e a reconciliação após reinício. |
| Calendário paulista e aviso de histórico incompleto | Os acertos de R16, R17 e R18 evitam médias artificiais e preservam a consulta de produtos fora do topo. | Dia sem venda, corte dentro do dia, base anterior zero e SKU fora da primeira página. |
| Leitura parcial declarada no relatório de parados | #1305 mantém os dados confiáveis disponíveis quando a outra empresa declara erro. | Simular empresa indisponível, omitida e saudável em ordens invertidas. |
| Cota por conta, proteção do turno diurno e rotinas de fundo | São importantes para que a coleta, o checkout e a NF do dia continuem funcionando. | Atrasar apenas a conta afetada, registrar a próxima tentativa e preservar prioridade da operação. |
| Contrato compartilhado de empresas e adaptadores legados | Permitem mover uma capacidade por vez sem tirar da AMB, GOOD ou Girassol o que já funciona. | Comparar os contratos gerados, testar uma quarta empresa e observar os três resultados anteriores sem mudanças. |
| Verificadores próprios, banco temporário e cenários de navegador | Reproduzem comportamentos diferentes. A combinação encontrou casos que uma função isolada não revelava. | Separar testes de tempo dos funcionais, isolar os estados e manter um cenário adicional de retomada com dados anteriores. |

**Decisão de avanço.** Manter as ondas e a conferência diária. Ampliar o uso de caixas e da rua piloto quando os três fechamentos da seção A forem reproduzíveis. Para liberar a próxima empresa ou uma decisão automática de compra, exigir a própria prova de cadastro e conciliação. Os sinais mais úteis para o dono são quantas peças não têm destino confirmado, quantos documentos não fecharam e qual é a pendência mais antiga de cada loja.

[Resumo](#dono) · [Fila R](#revisao-r) · [Índice de achados](#achados) · [Novo Norte](#novo-norte)
