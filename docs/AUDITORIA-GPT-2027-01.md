# Auditoria do GPT de 01/01/2027 — WMS e dashboard de vendas (o texto inteiro)

> O dono pediu ao GPT "uma auditoria completa" e trouxe o relatório em 01/01/2027. **Este arquivo é o relatório como veio, sem mexer.**
> Quem trata cada ficha, em que ordem e o que já foi feito está em [`AUDITORIA-GPT-2027-01-ESTADO.md`](AUDITORIA-GPT-2027-01-ESTADO.md) — leia ele primeiro.
> Os 15 roteiros de prova do pacote estão em [`auditoria-gpt-2027-01-provas/`](auditoria-gpt-2027-01-provas/) (dados fictícios, nada da empresa).
> No quadro e nos títulos dos PRs as fichas levam um **G** na frente (W01 → **GW01**, D05 → **GD05**, O1 → **GO1**), porque D1–D16 já são nomes do DRE e do estoque.

```text
MOVER-PEDIDOS | Auditoria funcional do WMS e do dashboard de vendas
01/01/2027 • Relatório novo da main • Versão Mover eb49b53c • PR #2689
Escopo complementar em Devoluções #763 e Expedição Girassol #92

DECISÃO PARA A OPERAÇÃO

É possível manter o uso assistido. Eu priorizaria a guarda de devoluções, a classificação dos retidos e a recontagem de master antes de ampliar o picking automático. Para decisões de preço, compra e fechamento, confira a origem e a cobertura dos números até corrigir D01 a D06. Uma margem total correta pode esconder o sinal errado por produto.

Encontrei 11 achados P1 e 11 P2, além de uma oportunidade de aproveitar melhor os carrinhos. Agrupei variações da mesma falha em uma ficha. P1 indica que o cenário pode alterar um destino físico, a decisão de despacho, a quantidade de compra ou uma leitura financeira relevante. P2 indica efeito mais localizado, com compensação, condição adicional ou impacto na qualidade do relatório. A prioridade é minha proposta de trabalho. As provas usam dados fictícios e mostram o comportamento da versão fixada. A quantidade de ocorrências na empresa e o impacto em reais ainda são desconhecidos.

Até corrigir, os três estoquistas podem se revezar com quatro cuidados.

1. Devolução com destino de defeito ou informação divergente fica fisicamente identificada e fora do picking. Conferir empresa, NF, depósito do movimento e peça antes de liberar. Se a nota existe, reconciliar o vínculo. Reemitir a NF ou lançar estoque de novo para resolver ausência de informação pode duplicar o movimento.
2. Reservar um local de retidos separado dos volumes entregues. No fechamento, conferir os retidos físicos contra o lote e a situação dos pacotes sincronizados. Usar o recibo do transportador como evidência de saída.
3. Se uma recontagem mudou a capacidade da caixa, parar o item e revisar a separação em aberto antes do próximo bipe. Não somar soltas a uma posição de masters pelo comando Mover sem verificar como ficaram as caixas.
4. Para compras, comparar o ID do produto e os pedidos em aberto com o Bling, principalmente após troca de SKU. Para margem, conferir os itens do pedido, as taxas e a quantidade de pedidos únicos do Excel. Não usar o arquivo afetado para fechar resultado sem conciliação.

VERSÕES FIXADAS E EVIDÊNCIAS

Mover-Pedidos-Aguardando-x-Atendido
eb49b53c884d3193efd504df01337e5e6e24b310
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/commit/eb49b53c884d3193efd504df01337e5e6e24b310

GOOD-Devolucoes-x-Marketplaces-x-NFsBLING
7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/commit/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6

GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling
6ebd22181cc1c3fb02cf893e27600522b7affc6e
https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/commit/6ebd22181cc1c3fb02cf893e27600522b7affc6e

Os três commits correspondiam às respectivas main consultadas no GitHub. Os links de código abaixo apontam para essas versões. Os arquivos versionados estão intactos. Não criei commits, PRs ou deploys. As provas rodam em cópias temporárias. Sem leitura de dados ou execução de serviços da empresa em produção.

COMO OS DADOS CIRCULAM

• A posição do WMS guarda quantidades, embalagens e dimensões. A lista reserva e orienta a coleta. O bipe retira da posição, e a caixa do carrinho identifica o pedido até a conferência. O mesmo espaço físico atende GOOD e Girassol. Um saldo pertence a uma empresa, uma vaga ocupada deve valer para ambas.
• A NF identifica a devolução. O Devoluções compõe as quantidades por SKU, e o Mover consulta essa decisão na lista e na guarda. A regra documentada permite triar novamente com aviso. As falhas W01 a W03 não justificam criar uma trava por pacote. A correção tem de preservar a decisão da triagem, o depósito daquela nota e a quantidade recebida.
• A Expedição envia pacotes e bipes por caminhos independentes. O Mover usa a resposta de /info/expedido ao decidir se mantém o cancelado na fila. W04 mostra o que ocorre entre esses envios.
• O dashboard é gerado para GOOD, Girassol e AMBTotal a partir do mesmo modelo. No período recente combina conferidos e vendas ainda sem bipe. Quando precisa do histórico, usa o agregado e a lista paginada de vendas_historico. O período efetivo define o caminho. Nem todo mês usa sempre a mesma fonte. O Excel curto usa a lista filtrada em memória. O longo pede outras páginas ao servidor.
• O Plano de Compra consulta o saldo virtual total do Bling e recorre ao físico quando necessário. A contagem de posições do WMS não substitui esse saldo. A demanda, o saldo disponível e as compras em trânsito devem ser reconciliados sem descontar a mesma reserva duas vezes.

https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/empresas.js#L82-L91
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L161-L184
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/plano-compra-saldos.js#L45-L52
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/docs/TRIAGEM-DUPLICADA.md#L6-L15
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-triagem-devolucao.js#L143-L156
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/docs/NORTE-2026-12.md#L37-L42

O QUE PASSOU E O QUE FOI TESTADO

Mover · Node 22.24.0. Instalação em cópia limpa com npm ci --ignore-scripts --no-audit --no-fund. Verificação das sete dependências e inicialização real do servidor local com configuração fictícia. As nove consultas de status e controle retornaram o esperado. O package.json não define um script separado de build nem npm test. O comando de verificação do próprio CI é o ponto de referência.

• VERIFICA_PARALELO=6 VERIFICA_EXIGE_CONCLUSIVO=1 node scripts/verifica.js concluiu em 207 segundos com 935 de 935 roteiros aprovados. A primeira tentativa foi interrompida por restrição do ambiente ao abrir uma porta local. Reexecutei a bateria inteira com o servidor de teste local disponível. O contrato foi servido por HTTP em 127.0.0.1 a partir do checkout fixado de Devoluções. Os arquivos locais coincidiram byte a byte. A verificação não exerceu a credencial do ambiente remoto.
• Sintaxe válida em 1.870 arquivos JavaScript, três painéis e 80 blocos de script em 47 páginas HTML. Passaram as verificações de identidade, funcionalidades e arquivos espelhados por empresa. Dos 935 nomes, 158 incluem galpao ou wms, 12 incluem dash e 14 incluem historico. É uma referência para localizar os testes, sem equivalência a percentual de cobertura.
• Lint de identificadores indefinidos do projeto com ESLint 9.39.5 aprovado. O controle negativo de navegador em 26 arquivos também passou. O teste de previsão inclui datas de São Paulo, teto de 120 mil itens, base encurtada e produtos além dos primeiros 400. Esses critérios passaram. A falha D05 pertence à lista de vendas.
• Testes de mutação em 51 arquivos selecionados do Mover. O executor detectou 3.077 de 3.077 mudanças defeituosas previstas. Foram 2.994 por asserção e 83 por erro de execução do código alterado, categoria que o executor aceita e que oferece evidência menos específica. A primeira rodada teve limite de oito minutos para iniciar lotes. Detectou 1.692 e encerrou com pendência. A retomada executou exatamente as outras 1.385. Conferi as quantidades e o conteúdo por arquivo para evitar dupla contagem. São cenários que o projeto já esperava encontrar. Os testes novos deste parecer medem outros casos.
• O registro da execução de CI do Mover consultado no GitHub também indicou sucesso.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/actions/runs/53128188517
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/.github/workflows/verifica.yml#L65-L134
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/.github/workflows/verifica.yml#L140-L166
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/scripts/teste-previsao-janela.js#L100-L143
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/scripts/prova-mutacoes.js#L119-L142

Expedição · TESTES_PARALELOS=4 node test/roda-testes.js aprovou 51. Os seis testes de navegador foram pulados na primeira execução por falta do Playwright. Com a dependência instalada, RODA_TESTES_SO=navegador EXIGIR_NAVEGADOR=1 TESTES_PARALELOS=2 node test/roda-testes.js aprovou os seis e repetiu um teste do executor. Resultado consolidado de 57 testes distintos aprovados.

Devoluções · 13 testes direcionados aprovados, incluindo triagem dividida, depósito da NF, registro condicional, FULL, rotas e dois testes de navegador. A primeira tentativa de triagem dividida precisava de PostgreSQL. Repeti com o banco local disponível. Usei PostgreSQL 16.2 e PostgREST 14.5 descartáveis para validar a persistência. A suíte integral do repositório de Devoluções ficou fora da revisão.

Provas adicionais · 15 roteiros do pacote de revisão. São independentes das baterias oficiais. Quatorze sinalizaram divergências nas expectativas propostas e um coleta evidências do navegador. Os dois roteiros de navegador perfazem 21 cenários em Chromium 151.0.7922.173, sem exceções JavaScript da página. Doze cobrem ranking e Excel recente em larguras de 1.360 e 390 pixels. Nove cobrem a exportação do ano anterior e o cancelamento. Foram lidos os arquivos XML do Excel baixados, incluindo controles válidos e cenários de falha. O banco local, o servidor da Expedição e os dois roteiros de navegador usam dados fictícios. O Bling, as respostas comerciais e os limites do Supabase de vendas foram simulados.

Os nomes dos roteiros citados nas fichas estão no pacote de provas. Cada resultado deve ser confrontado com o critério de aceite da ficha. Os roteiros instrumentados que apenas imprimem os valores terminam com código 0 mesmo quando demonstram uma divergência.

WMS E INTEGRAÇÕES | 5 P1, 5 P2 E 1 MELHORIA

W01 · P1 · FULL manual pode mandar defeito para posição de venda
Provas em guarda.cjs e guarda-postgres.cjs. No Devoluções da GOOD, vinculei o card aprovado à nota de teste 501 e lancei manualmente o estoque FULL em DEFEITOS, com Bling simulado. O servidor respondeu 200 e persistiu a escolha em estoque_deposito. O campo que alimenta a triagem, nf_devolucao_deposito, ficou vazio. A API devolveu 1 boa e 0 com defeito. A validação real do Mover para o estoquista permitiu guardar em posição boa e recusou a de defeito. No controle, a nota 500 com 500:DEFEITOS no campo da NF foi tratada corretamente. A rota POST /guardar-posicao gravou 1 na posição de venda e 1 como guardado na nota 501 no ambiente descartável. Recusou a nota 500 com 409 e saldo zero.
O nome AMB no arquivo pode confundir na divisão do trabalho. A rota também é montada pelo servidor da GOOD. A regra de 31/12 manda considerar o depósito da NF para todos os cards daquela nota.
Aceite proposto — guardar uma decisão por empresa e ID da NF, inclusive no caminho FULL. Se algum card vinculado à mesma nota confirmar DEFEITOS, nenhuma peça dessa nota deve entrar como boa. Repetir para card compartilhado, troca de NF, reenvio e depósito geral. Evitar aproveitar o campo antigo de um card sem provar que ele se refere à NF atual.
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/lib/nf-devolucao-deposito.js#L4-L27
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/amb-devolucoes/public-AMB/painel-AMB.html#L2618-L2651
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/amb-devolucoes/lib-AMB/rotas-admin-AMB.js#L808-L822
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/server.js#L9186-L9192
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/lib/triagem-da-devolucao.js#L66-L94
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-triagem-devolucao.js#L164-L177

W02 · P1 · Confirmação de vínculo da nota pode ocultar falha na gravação do depósito
Provas em guarda.cjs e guarda-postgres.cjs. Na nota de teste 502, simulei falha apenas na segunda gravação com uma restrição temporária no banco descartável. O vínculo da NF permaneceu. A resposta trouxe HTTP 200, ok verdadeiro e deposito.gravado falso. A função de confirmação do painel aceitou o sucesso e o Mover permitiu guarda em posição boa. A rota de guarda do Mover gravou 1 na posição de venda no teste local. A função do painel foi exercitada separadamente. Essa falha foi induzida. Não há evidência de que ocorreu em produção.
O caminho de compatibilidade para notas antigas sem depósito é intencional. O problema é uma falha nova acabar indistinguível de uma nota antiga.
Aceite proposto — registrar o estado da decisão junto com o vínculo, exibir “NF vinculada, depósito pendente”, reconciliar a informação local sem gerar outra NF nem dar outra entrada. Se há dúvida de destino, segregar até confirmar. Testar erro, coluna ausente, nova tentativa, resposta perdida, decisão já salva igual e decisão conflitante. Conferir também o caminho alternativo da AMB.
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/amb-devolucoes/lib-AMB/rotas-admin-AMB.js#L2346-L2353
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/amb-devolucoes/app-AMB.js#L1291-L1305
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js#L59-L61
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js#L111-L114
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/amb-devolucoes/public-AMB/js-AMB/painel-gerar-nf.js#L639-L642
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/lib/triagem-da-devolucao.js#L125-L132

W03 · P1 · A tela pode saber que é defeito enquanto a validação individual ainda aceita como boa
Provas em guarda.cjs e guarda-postgres.cjs. A leitura individual guardou em cache uma peça aprovada. A consulta em lote já recebeu a nova decisão de defeito. Com o relógio avançado 1,5 s, a validação individual ainda permitiu posição boa. Aos 21 s, recusou. O cache padrão dura 20 s. Repeti com a nota 503 no banco local. Gravei o depósito de defeito depois da primeira consulta individual. GET /guardar-notas indicou 0 boas e 1 com defeito. POST /guardar-posicao retornou 200, gravou 1 na posição de venda e marcou a peça como guardada. O mesmo envio repetido manteve o saldo em 1. A ocorrência real exige uma revisão ou sincronização durante essa janela.
Aceite proposto — usar a consulta fresca na confirmação da guarda, descartar versões antigas e conferir novamente a quantidade já guardada antes de gravar. Se a decisão mudou, pedir nova confirmação sem baixar a pendência. Testar com dois operadores na mesma NF e um terceiro alterando a decisão. A atualização da tela deve invalidar o valor antigo.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-triagem-devolucao.js#L37
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-triagem-devolucao.js#L93-L118
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/rotas-galpao-entradas.js#L165-L209
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/rotas-galpao-entradas.js#L476
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/rotas-galpao-entradas.js#L523
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/rotas-galpao-entradas.js#L626-L650

W04 · P1 · Pacote retido no galpão aparece temporariamente como expedido
Provas em retido-servidor.cjs e retido.cjs. No servidor local da Expedição, o pacote 51 começou pendente. Sincronizei primeiro os bipes e o lote com zero entregas e 51 em retidos. Até chegar a atualização do pacote, /info/expedido devolveu lote fechado, coletado falso e retido falso. O Mover classificou como expedido. Após receber o pacote com problema, classificou como retido. Um pacote efetivamente coletado continuou expedido no controle.
Com o relógio de teste em 119 segundos após a primeira decisão, a consulta em cache do Mover ainda indicava expedido. A consulta fresca corrigiu para retido e limpou o valor antigo. A tela de cancelados exclui “expedido” do aviso. A ação de tratamento pede dado fresco, o que reduz a duração do risco nessa ação. A prova demonstra o erro de classificação. Ela não comprova despacho fiscal, postagem no Bling nem perda definitiva de um pacote.
Aceite proposto — conciliar a lista de retidos do lote e o pacote pelo mesmo ciclo. Enquanto houver conflito, conservar o aviso com estado pendente ou retido e impedir uma decisão automática. Inverter a ordem dos envios, interromper a rede entre eles, reenviar e comprovar que uma entrega posterior válida em outro ciclo continua funcionando.
https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/blob/6ebd22181cc1c3fb02cf893e27600522b7affc6e/public/09-fotos-problemas-finalizar.js#L391-L420
https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/blob/6ebd22181cc1c3fb02cf893e27600522b7affc6e/public/12-sync-init.js#L255-L277
https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/blob/6ebd22181cc1c3fb02cf893e27600522b7affc6e/server.js#L3479-L3485
https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/blob/6ebd22181cc1c3fb02cf893e27600522b7affc6e/server.js#L2933-L2937
https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/blob/6ebd22181cc1c3fb02cf893e27600522b7affc6e/AGENTS.md#L224-L230
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/expedicao-consulta.js#L53-L108
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/rota-cancelados-bling.js#L336-L347
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/rota-cancelados-bling.js#L159-L160

W05 · P1 · A lista de picking continua com a embalagem anterior depois da recontagem
Prova em provas.cjs. Uma pessoa contou 3 caixas de 10, outra abriu a lista e a terceira corrigiu a posição para 2 caixas de 15, mantendo o total em 30. Para pegar 10, a lista concluiu sem registrar abertura de caixa ou destino das 5 restantes. Para pegar 15 em outra rodada, pediu tratamento de uma caixa aberta de 10 da qual teriam saído 5, embora saísse uma master fechada de 15. O saldo numérico final foi 20 e 15, respectivamente. A divergência está na composição e na tarefa seguinte. Testei a master sem código individual.
Aceite proposto — conferir a versão da posição, a capacidade, as soltas e a identificação da caixa antes de debitar a lista. Em caso de conflito, manter o que já foi separado e recalcular só o restante. Uma retirada de 10 deve resultar em uma master de 15 e 5 soltas com destino conhecido. A retirada de 15 deve deixar uma master de 15 sem tarefa fictícia. Repetir com dois leitores e reenvio do mesmo bipe.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-separacao.js#L144-L147
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-separacao.js#L387-L388
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-separacao.js#L720-L740
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/rotas-galpao-separacao.js#L290-L301

W06 · P2 · A medida da caixa que ficou pode vir de outra posição
Prova em provas.cjs. Mesmo SKU em A com 2 caixas de 10, de 60 × 40 × 35 cm, e em B com 6 de 5, de 20 × 10 × 15 cm, contadas por último. Retirei 1 peça de A e movi as 9 remanescentes da caixa aberta para C. A caixa fechada que ficou em A manteve 10 unidades e passou a medir como B. O mapa informou 3 litros e nenhuma pendência, em vez dos 84 litros medidos. A diferença de 81 litros importa para o cálculo de espaço.
Aceite proposto — preservar a medida da caixa física durante a abertura e a movimentação das sobras. Na perda da medida, exigir conferência. Alterar a ordem das contagens em A e B deve manter o mesmo resultado. A última medida de catálogo serve como sugestão.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-estoque.js#L574-L580
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-estoque.js#L1002-L1004
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-catalogo.js#L320-L338
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/scripts/teste-galpao-caixa-medida.js#L51-L56

W07 · P2 · Mover soltas para uma posição com masters apaga a forma do estoque
Prova em provas.cjs. Movi 2 unidades de uma origem só de soltas para uma posição com 3 caixas de 10 do mesmo SKU. A operação respondeu sucesso e manteve o total de 32, sem a marca de master, a quantidade por caixa e a medida. O caminho de origem mista já contempla restrição dessa combinação.
Aceite proposto — aplicar a mesma regra a todas as origens. Pela regra atual de Mover, recusar antes de alterar o saldo e orientar o fluxo de guarda de soltas. Se o dono optar por permitir, exigir 3 caixas de 10 mais 2 soltas, com medida preservada e reenvio sem duplicação.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-estoque.js#L754-L762
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-estoque.js#L779
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-estoque.js#L809-L815
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-estoque.js#L833-L835
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/rotas-galpao-local.js#L2529
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/docs/NORTE-ESTOQUE-INTELIGENTE.md#L571-L575
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/docs/NORTE-ESTOQUE-INTELIGENTE.md#L677-L678

W08 · P2 · Indicador de ocupação desconsidera parte das peças soltas
Prova em ocupacao.cjs. Em 80 × 40 × 20 cm úteis cabem oito cubos de 20 cm ou 64 de 10 cm. Uma master de 8 peças e 8 soltas do mesmo SKU ocupam 16 dos 64 litros. O mapa contou 16 litros. O retrato mostrou 12,5% e classificou a posição como mal usada. Com a mesma geometria em duas linhas de SKUs diferentes, mostrou os 25% esperados. Sem a medida da peça também mostrou 12,5%, embora o mapa reconhecesse informação incompleta.
Aceite proposto — calcular a fração das caixas e das soltas em separado antes de somar. Tirar as posições incompletas do ranking de baixa ocupação ou sinalizar a estimativa como limite inferior. O cálculo de volume sozinho não garante encaixe ou capacidade de carga.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-palete.js#L190-L219
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-palete.js#L256-L297
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/rotas-galpao-local.js#L1847-L1856
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-catalogo.js#L320-L339

W09 · P2 · Histórico incompleto ainda permite carimbar “nunca saiu”
Prova condicional em parado.cjs. Em 01/01, forneci uma saída no dia 31/12 de 2 unidades do SKU, sem a posição. Houve aviso geral de uma linha ignorada, mas a base seguiu completa e o CSV marcou “nunca saiu” e 27 dias. Com a posição preenchida, o produto ficou fora dos parados. A prova simula um registro incompleto. É preciso medir se existem registros assim na empresa.
Aceite proposto — permitir atribuir ao SKU apenas fatos seguros. Marcar a linha ou o período como parcial onde a posição é desconhecida. A tela e o CSV precisam distinguir ausência de saída de ausência de dados antes de recomendar mudança de lugar.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-saidas.js#L63-L68
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/relatorio-saidas-galpao.js#L280-L289
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/relatorio-parado-galpao.js#L163-L164
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/relatorio-parado-galpao.js#L325
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/relatorio-parado-galpao.js#L424

W10 · P2 · Troca de produto descoberta depois de uma guarda parcial deixa a fila desatualizada
Prova em troca.cjs. A nota 33 contém A e B, mas chegaram A e Y. A primeira leitura de trocas falhou. Depois da guarda de A, três atualizações fizeram zero novas consultas para aquela nota. B permaneceu na lista sem alerta de revisão. Sem a guarda parcial, o controle mostrou A e Y. O bloqueio que evita reordenar itens já guardados é deliberado. O que falta é recuperar a pendência restante.
Aceite proposto — preservar os vínculos e as quantidades já guardadas, indicar a divergência na nota e reconciliar apenas o item pendente por uma identidade estável. Em caso ambíguo, revisão humana. Nunca substituir silenciosamente a posição do item A.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-entradas.js#L245-L275
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/scripts/teste-galpao-devolucao-trocada.js#L109-L113

O1 · MELHORIA · Usar melhor as duas caixas do carrinho sem perder prioridade
Prova em provas.cjs. Caixas de 50 × 25 × 10 e 30 × 30 × 20 cm. O pedido 101, de 24 × 24 × 9, cabe nas duas. O 102, de 48 × 8 × 6, só cabe na primeira. A heurística escolhe a primeira para o 101. O 102 espera com a segunda vazia. A função segue a ordem documentada. Para uma equipe de três pessoas, vale experimentar uma única troca antes de fechar a onda, desde que ambos continuem atendidos na ordem, sem mudar uma caixa já bipada ou reservada. Medir pedidos por viagem e tempo total até embalar.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-onda.js#L85-L103
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-onda.js#L125
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/docs/NORTE-WMS.md#L152-L156

DASHBOARD DE VENDAS, HISTÓRICO E COMPRAS | 6 P1 E 6 P2

D01 · P1 · O sinal da margem de um SKU muda conforme a visão
Provas em dashboard-periodos.cjs e navegador.py. Um pedido ML contém A e B a R$ 100 cada. Os custos são R$ 20 e R$ 90. Há R$ 30 de tarifa, R$ 20 de imposto e R$ 10 de frete. Sobra R$ 30 no pedido. No período curto, o Top Produtos distribuiu o resultado líquido proporcionalmente à receita e mostrou R$ 15 para cada SKU. O trecho do motor que prepara o histórico distribuiu as despesas comuns e abateu o custo próprio de cada um. A deu R$ 50 e B deu −R$ 20. Confirmei o ranking curto no navegador nas três empresas. O histórico foi calculado com o trecho do motor e entradas controladas, sem gravar banco externo.
O total do pedido fecha nas duas contas. A divergência de R$ 35 em B pode inverter a decisão sobre preço e reposição. O rateio curto está explícito no código. É uma inconsistência de critério entre duas visões com o mesmo nome.
Aceite proposto — usar uma única definição de margem por SKU, com o custo próprio vigente na data e as parcelas identificáveis atribuídas ao item. Distribuir somente o restante comum. Distribuir sobras de centavos de forma determinística. Conferir a soma com o pedido em cenários de desconto, devolução parcial, quantidade maior que 1 e frete já abatido no repasse. Se o critério aproximado continuar, identificá-lo na tela e no arquivo e excluí-lo das decisões de preço.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L1445-L1454
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/backfill-motor.js#L657-L679

D02 · P1 · O filtro “Lucro (1)” baixa duas vendas, incluindo uma devolvida
Provas em dashboard-export.cjs e navegador.py. Duas vendas de R$ 100, uma ativa e outra classificada “Devolvida” com marca de cancelamento. O contador indicou uma venda e o resumo mostrou R$ 31 de margem. Os seis arquivos reais baixados no Chromium, em três empresas e duas larguras, traziam duas linhas de R$ 31. Somar a coluna no Excel resulta em R$ 62. O painel já mascara o valor na exibição, mas a coleção usada na exportação preserva os números de origem.
Aceite proposto — usar os mesmos pedidos elegíveis para contador, filtro, resumo e arquivo. Em “Todos”, se for preciso mostrar uma venda cancelada para rastreio, manter o status e deixar os campos financeiros sem valor. Cobrir lucro, prejuízo, devolução parcial válida e cancelamento total separadamente.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-analise.js#L21-L38
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-analise.js#L154
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-analise.js#L168-L179
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-analise.js#L221
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-analise.js#L273
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-analise.js#L380

D03 · P1 · Histórico dá aparência de lucro calculado a itens sem custo
Prova em dashboard-abc.cjs. Exercitei a rota de histórico longo de cada empresa com dados simulados e o código de montagem da tabela e do Excel. Em três vendas de R$ 100, apenas uma tinha margem conhecida, de R$ 30. O SKU A apareceu com 15% mesmo faltando o custo de uma das duas vendas. B, sem qualquer margem calculável, apareceu com R$ 0 e 0%. O rodapé do ranking indicou 10% para o total. Só havia margem em 1 das 3 unidades. Há avisos gerais, mas o agregado por SKU descarta a cobertura e o painel a recompõe como se todas as unidades tivessem cálculo.
Aceite proposto — transmitir quantidade e receita cobertas por custo e margem, por SKU e canal. Sem nenhuma observação válida, exibir “sem dado”. Com cobertura parcial, informar “1 de 2” e esconder a taxa integral. Se mostrar uma taxa da parte conhecida, usar o mesmo universo no numerador e no denominador. Repetir na busca, no ranking, no rodapé e na planilha. Manter zero real quando a conta fecha em zero.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/historico.js#L996-L998
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/historico.js#L1133-L1134
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L1878-L1879
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L1940-L1944
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L1962-L1978
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L2341-L2348

D04 · P1 · O Excel do histórico pode ser entregue incompleto ou misturar canais
Provas em dashboard-export.cjs e navegador-historico.py. Para o ano de 2026 com 201 pedidos fictícios, duas páginas válidas deram 201 linhas. Com HTTP 502 e resposta de erro na segunda, o arquivo foi entregue com 200 e sem alerta. No Chromium usei o painel gerado, preparei o intervalo carregado e acionei o botão real. Li o arquivo entregue nas três empresas. As três repetiram o corte de 201 para 200. No teste da função também simulei 40.001 pedidos. O laço encerrou com 40.000, o máximo de 200 páginas de 200. Em outro caso troquei o canal durante a leitura. A primeira requisição foi para ML e a segunda para Shopee, porque o filtro é lido novamente a cada página.
Aceite proposto — congelar empresa, período, canal e demais filtros no início. Ao falhar uma página, tentar de novo com limite e impedir o download como completo se o erro persistir. Para volume excessivo, dividir com contagens explícitas e conciliar o total. Conferir unicidade de pedidos, integridade dos itens e identidade do período, além da quantidade de linhas.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L2185-L2214

D05 · P1 · Mesmo com HTTP 200, o servidor pode repetir ou perder pedaços do histórico
Prova em dashboard-paginas.cjs nas três empresas. A rota real consultou respostas simuladas do banco em três cenários independentes.
• Uma venda nova entrou no início da ordenação depois da página 1. A página 2 repetiu o último pedido anterior. Foram 201 linhas e 200 números distintos. O índice em cache pode durar dez minutos enquanto os dados das páginas mudam.
• Com 80.001 pedidos de um item, o índice sem busca informou 80.000, sem sinal de corte. O limite aqui é de linhas de itens. É independente do teto da previsão e do limite de exportação D04.
• Simulando um máximo de 1.000 linhas por resposta do banco, 200 pedidos com seis itens pediram 1.200 linhas. A página devolveu 167 pedidos, com quatro dos seis itens no último. A incidência desse terceiro caso depende do limite efetivo da instalação.
Aceite proposto — fixar a lista de identidades de pedido e a versão da leitura, buscar todos os itens de cada identidade em lotes paginados e validar a contagem esperada. Se a base mudar, refazer ou declarar incompleta. Ler uma linha adicional ou o total confiável para detectar o teto. Um identificador repetido nas páginas deve impedir a entrega silenciosa. Testar a rota com e sem busca e o cliente exportando em conjunto.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/historico.js#L111-L117
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/historico.js#L561-L562
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/historico.js#L591-L632
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/historico.js#L740-L745

D06 · P1 · O Plano de Compra confunde produtos após troca ou reaproveitamento do SKU
Prova em compra.cjs. Testei a rota de cálculo das três empresas com 180 unidades vendidas em 180 dias, necessidade de 30, saldo de 8 e 12 a caminho. O produto de ID 5 passou de ANTIGO para NOVO. Com vendas apenas do NOVO no período e compra aberta no ANTIGO com ID 5, o plano descontou zero em trânsito e sugeriu 22 em vez de 10. Na situação inversa, uma compra com o código NOVO mas ID 900 foi descontada do ID 5, sugerindo 10 em vez de 22. Com o mesmo ID e código, ou ambos os códigos no histórico do mesmo produto, os controles deram 10.
A soma a caminho usa o texto do código e o plano depende dos códigos da venda. O teste só pediu a sugestão. Nenhum pedido foi lançado no Bling.
Aceite proposto — usar empresa e ID confirmado do produto no Bling para reconciliar as compras. Aceitar códigos antigos apenas quando o vínculo for inequívoco. Em conflito, mostrar o item para conferência e suspender a sugestão correspondente. Testar recebimento parcial, renomeação, código reutilizado e IDs iguais em empresas diferentes. Revalidar antes de emitir o pedido.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/compras-a-caminho.js#L85-L110
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/fabrica-rotas-painel.js#L733
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/fabrica-rotas-painel.js#L789-L791
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/fabrica-rotas-painel.js#L835

D07 · P2 · A fonte muda às 21h de São Paulo para o mesmo filtro
Prova em dashboard-periodos.cjs. Em 01/12/2026, de 20h59min59s para 21h, o filtro de sete dias continuou entre 25/11 e 01/12. A decisão de consultar o histórico passou de falsa para verdadeira. O limite usa a data UTC. Um possível salto de valor depende do conteúdo das duas fontes, inclusive de D01 e D12.
Aceite proposto — calcular a janela em dias de São Paulo e explicar o uso do histórico quando faltar cobertura local. Testar 20h59, 21h, 23h59 e meia-noite na virada do dia, do mês e do ano.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L103-L104
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L633-L636
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L937
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L1677-L1681

D08 · P2 · A tarifa estimada do TikTok é identificada no Excel como Bling
Provas em dashboard-export.cjs e navegador.py. Na venda ativa, o valor informado pelo Bling fictício foi R$ 12. A regra vigente do TikTok calculou R$ 18 e prevaleceu. O Excel escreveu R$ 18 e “Bling”. A falha demonstrada é o rótulo. Para decidir se R$ 18 corresponde ao repasse seria necessário o financeiro real.
Aceite proposto — retornar o valor e a origem juntos na mesma decisão, incluindo a versão da regra estimada. Testar com e sem valor Bling e com uma tarifa real disponível.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-conta-do-pedido.js#L241-L244
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-conta-do-pedido.js#L278-L282
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-analise.js#L30-L36

D09 · P2 · Participação na margem mostra 3.000% e −3.000% quando o total é zero
Prova em dashboard-abc.cjs. As margens de A e B foram R$ 30 e −R$ 30. O total ficou corretamente em zero. A coluna de participação “% M.C.” usa 1 como divisor de reserva e produz esses dois percentuais. A margem própria de cada item continua calculável.
Aceite proposto — exibir participação indisponível com total zero, ausente ou inadequado. Preservar a margem individual e distinguir a participação na margem da taxa de margem sobre a receita.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L1908
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L1944

D10 · P2 · Cadastro divergente em cache pode alimentar sugestão de compra após erro de consulta
Prova condicional em compra.cjs. Criei uma entrada de cache incompatível, NOVO apontando para ID 900 com código OUTRO, e simulei HTTP 429 ao reler o cadastro. A leitura de saldo seguinte para o ID antigo retornou 21. O plano de NOVO sugeriu 9, com sem_saldo falso e um aviso geral de falha. Requer a divergência prévia no cache. A validação adicional ao lançar o pedido limita o impacto. Não foi comprovada emissão incorreta.
Aceite proposto — só reutilizar saldo com identidade confirmada para o SKU. Se o cadastro está em conflito, omitir o saldo e a sugestão daquele item e explicitar o motivo. Manter os demais produtos válidos.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/plano-compra-saldos.js#L105-L118
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/plano-compra-saldos.js#L130-L148
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/compras-lancar.js#L182

D11 · P2 · Cancelar o aviso do Excel pode deixar o botão travado
Provas em dashboard-export.cjs e navegador-historico.py. Com busca de texto no período longo, recusei baixar todo o canal. Nenhuma página foi pedida e o botão continuou desabilitado. A saída antecipada acontece depois de desabilitar e antes de restaurar os controles.
Aceite proposto — pedir confirmação antes de bloquear os botões e garantir restauração em sucesso, erro ou desistência. Cancelar e tentar de novo deve funcionar sem recarregar a página.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L2185-L2190
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L2210-L2214

D12 · P2 · Com frete ausente, a margem recente é provisória e a histórica fica em aberto
Prova em dashboard-periodos.cjs. No pedido de D01, retirei a informação do frete. A visão curta calculou R$ 40 no pedido e distribuiu R$ 20 por item. O motor histórico deixou as margens nulas. Há indicação de pendência na visão recente. O risco é comparar ou agregar os valores como se tivessem a mesma cobertura.
Aceite proposto — identificar o resultado provisório até o detalhe do SKU e a planilha. Separar o realizado de estimativas e pendências. Diferenciar ausência, frete zero confirmado e repasse que já descontou o frete. Nunca descontar duas vezes. Só uma conciliação externa poderia informar o valor real desse exemplo em uma venda da loja.
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-conta-do-pedido.js#L204
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-conta-do-pedido.js#L257
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard-conta-do-pedido.js#L273-L274
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/backfill-motor.js#L668-L676
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/docs/TARIFAS-MARKETPLACES.md#L17-L22

O QUE JÁ FUNCIONA E VALE PRESERVAR

• No WMS, a lista de 5 tirou 3 de um estoque de 20. Reenviar o mesmo bipe foi reconhecido como repetição. Tentar mais 3 por outro operador foi recusado e o saldo permaneceu 17. O reenvio de guarda nas provas W01 a W03 também manteve o saldo em 1. Decisão de destino e duplicação de movimento são problemas diferentes.
• Na prova de galpão compartilhado, a primeira empresa colocou uma peça na CAR-1-01. Sem conseguir comprovar a liberação da caixa, o módulo manteve a reserva. A segunda empresa recebeu essa informação e usou CAR-1-02. Os saldos ficaram separados, 14 e 20. O teste usou dois estoques locais e repassou as reservas entre eles. Convém manter a regra quando uma integração estiver indisponível.
• Na devolução com o depósito confirmado, a posição boa foi recusada com 409 e continuou zerada. A bateria existente também cobre notas divididas, SKUs repetidos e falta de resposta. O ponto a reforçar é a transição de uma decisão para outra, principalmente quando é o segundo sistema que grava por último.
• No dashboard, o atalho de ano anterior retornou de 01/01/2026 a 31/12/2026 quando o relógio estava em 01/01/2027. Os testes das três empresas mantiveram o filtro de empresa nas consultas simuladas do histórico. Quando todas as páginas tiveram sucesso, os três arquivos anuais de controle vieram com 201 pedidos.
• A verificação atual consegue detectar muitos defeitos conhecidos. Vale incluir casos que cruzam tela, servidor, banco e consumidor, sobretudo quando uma parte conclui e a seguinte falha. Uma bateria inteiramente verde ainda permite que duas telas usem definições diferentes do mesmo indicador.

https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/scripts/teste-galpao-guardar-obedece-triagem.js#L37-L52
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/scripts/teste-galpao-guardar-obedece-triagem.js#L77-L108
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/painel/dashboard.html#L932-L941

ORDEM DOS PRs E RESPONSABILIDADE DAS CONVERSAS

Minha recomendação é separar as frentes abaixo e reservar os arquivos no quadro do projeto. Cada mudança deve ter um teste que falha antes, passa depois e volta a falhar quando se reintroduz o defeito. Conferir também a revisão do último push e a bateria da integração antes de o dono fazer o merge.

1. Devoluções, W01 e W02. Corrigir a origem da decisão por NF e como as pendências são comunicadas. Testar primeiro o registro manual FULL, depois a falha de gravação, reenvio e o caso de dois cards da mesma NF. Planejar uma transição compatível com o consumidor atual. Separar o levantamento das notas antigas da correção de novas operações.
2. Mover, W03. Atualizar o leitor de triagem e validar no momento da guarda. Verificar a integração das duas aplicações antes de liberar o fluxo. Tratar W10 em PR separado no mesmo módulo, preservando as guardas antigas.
3. Expedição, W04. Corrigir primeiro a informação que /info/expedido fornece. Em seguida conferir no Mover o efeito sobre cancelados, aviso de saída e atualização do cache. Rodar a sequência com envio fora de ordem e duas estações.
4. WMS, W05 a W07. Começar pela recontagem entre lista e bipe. Em seguida preservar o estado e a medida da embalagem em cada movimentação. Fazer a conferência física com uma master conhecida de 15, uma aberta e um SKU em dois tamanhos. W08 e W09 entram depois em relatórios separados. O1 pode esperar.
5. Dashboard, D02, D04 e D11. Corrigir a seleção do arquivo curto e a interrupção segura do longo em PRs pequenos. D05 deve corrigir a paginação da origem. Até esse segundo ajuste, dois arquivos de mesmo tamanho ainda podem conter pedidos diferentes.
6. Dashboard e financeiro, D01, D03, D07, D08, D09 e D12. Definir a margem da linha uma vez e reaproveitar no ranking, histórico e Excel. Separar a mudança de regra dos ajustes de apresentação e de calendário. Fazer uma conciliação em modo de leitura antes de qualquer recálculo de períodos fechados.
7. Compras, D06 e D10. Esta conversa pode avançar em paralelo às anteriores. Antes da próxima compra por sugestão, revisar pedidos em trânsito de produtos renomeados ou com códigos reaproveitados. Manter a confirmação humana do pedido.

Os números 1 a 4 indicam a sequência para a operação física. As frentes 5 a 7 podem iniciar em paralelo, com uma conversa responsável por vez nos trechos compartilhados de dashboard.html, historico.js e das rotas. Uma alteração aprovada numa conversa precisa ser incorporada à base da próxima antes de validar a integração. Nenhuma dessas medidas exige um serviço novo.

https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/CLAUDE.md#L87-L111

CRITÉRIOS PARA UM PILOTO COM TRÊS ESTOQUISTAS

• Separação. Um conta e abre a onda, o segundo separa, o terceiro confere. Trocar os papéis na rodada seguinte. Durante a primeira, corrigir a embalagem, reenviar um bipe e interromper a conexão entre lote e pacote. A soma das peças nas posições, no carrinho e na expedição deve explicar cada unidade, descontando o que de fato saiu e incluindo o que chegou. Não contabilizar uma reserva como se fosse outra peça.
• Guarda. Manter uma área de espera identificada para recebidos sem destino confirmado. Registrar na mesma tarefa a empresa, NF, SKU, quantidade, condição, caixa ou palete, origem, destino e operador. Uma etiqueta de caixa identifica o volume. O EAN da unidade identifica o produto. Validar ambos quando houver master identificada, incluindo fracionamento e sobras.
• Cancelamento antes da coleta. Segregar o volume, retirar do lote com confirmação, conferir o estado fiscal com o responsável, abrir o pacote e conferir cada SKU. Registrar o retorno do que está vendável e separar defeito. Um pedido com postagem comprovada segue o fluxo de devolução. Evitar lançar nova entrada se o estoque no Bling já foi recomposto.
• Espaço. Priorizar a menor sobra entre posições elegíveis e usar o caminho como desempate. Só contar uma vaga liberada se ela realmente ficou vazia para as duas empresas. Para sugestão de guarda, considerar peso permitido, dimensões úteis, orientação, altura, estabilidade, ocupação e compatibilidade. Antes de mudar o arranjo de um palete, confirmar capacidade da estrutura e da carga com o responsável técnico.
• Medir por turno as divergências de saldo, caixas abertas sem destino, retidos em conflito, notas com depósito pendente, posições liberadas e tempo por onda. Para o dashboard, medir diferença entre tela e Excel, pedidos repetidos, cobertura de custo e parcela da margem com despesas reais. A meta de aceite para a amostra controlada é zero divergência sem explicação. Uma balança pode vir depois, quando peso de peça, caixa e tara forem confiáveis.

CONFIRMAÇÕES DE CAMPO, SEM ENVIAR CREDENCIAIS OU DADOS PESSOAIS

1. A migração do campo nf_devolucao_deposito foi aplicada em todas as tabelas usadas? Quantas notas novas têm lançamento FULL em DEFEITOS sem uma decisão correspondente à NF atual? Conferir vínculo e estoque físico antes de corrigir em lote.
2. O Mover em produção confirma a ligação com o Devoluções em cada empresa atendida? Existe uma compatibilidade documentada que aceita a escolha do operador quando essa ligação está ausente. A configuração do Render não foi verificada.
3. Quantos pacotes constam entre os retidos do lote com estado do pacote ainda divergente? Quanto tempo decorre entre os dois envios quando a rede oscila?
4. Qual é o limite de linhas por resposta em cada projeto Supabase? No ano de 2026, quais combinações de empresa e canal superam 40 mil pedidos, 80 mil itens ou o limite por página? A presença dos limites no código está comprovada. O volume real e os dias afetados dependem dos dados da loja.
5. Quantos pedidos de compra abertos usam um código antigo ou apontam para um ID diferente do cadastro atual? Há registros de saída sem posição e masters do mesmo SKU com tamanhos diferentes?
6. Quais períodos de cada canal foram conciliados com repasses e custos efetivos? O histórico do Magalu já consulta o cofre no código fixado. O aviso antigo do guia de tarifas ainda descreve essa leitura como pendente. O documento específico registra a rotina recente e a pendência do ano anterior à janela de acerto. Atualizar a documentação e verificar separadamente a cobertura por empresa antes de usar os períodos no fechamento. Nenhum dado real do cofre foi consultado.

https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/blob/7acb0fda60b3e7e4c5431eee7e90b8bfd06a22c6/sql/2026-12-31-nf-devolucao-deposito.sql#L1-L8
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/galpao-triagem-devolucao.js#L146-L156
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/docs/TARIFAS-MARKETPLACES.md#L24-L27
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/docs/MAGALU-COBRANCAS.md#L275-L293
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/blob/eb49b53c884d3193efd504df01337e5e6e24b310/lib/checkout/backfill-motor.js#L458-L465

LIMITES

O foco é a versão do WMS e do dashboard de vendas no Mover, com testes direcionados nos dois sistemas vizinhos. O trabalho não certifica fechamento fiscal, DRE, saldo real, precisão de cada tarifa, comportamento de leitores, impressoras, balança, resistência física de paletes ou desempenho no pico da operação. Os testes de navegador usaram o painel gerado pelo projeto e respostas fictícias interceptadas. A largura de 390 px simula uma tela estreita. Não houve teste em aparelho físico, operação real em marketplaces, auditoria de segurança ou acesso aos dados de produção. As provas mostram casos reproduzíveis e condições de falha. Não permitem afirmar que houve prejuízo, entrega indevida ou erro efetivo no estoque da empresa.


ANEXO 1 | PRs DAS VERSÕES ANALISADAS

Mover · PR #2689
https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2689

Devoluções · PR #763
https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/763

Expedição · PR #92
https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/92

ANEXO 2 | EVIDÊNCIAS DOS TESTES LOCAIS

Os trechos abaixo registram os testes da revisão de 01/01/2027. Os dados foram simulados. Os códigos 200 e 409 na guarda mostram, respectivamente, uma operação aceita e uma recusada. Os números 500 a 503 no campo nota são identificadores de notas fictícias.

W01 a W03 · Guarda de devoluções e reenvio
guarda-postgres.cjs
{"modo":"normal","http":200,"ok":true,"salvo":true,"campos":"500||500:DEFEITOS","itens":[{"sku":"SKU-QA","boas":0,"defeito":1,"indefinido":0,"sem_chegada":0}],"permiteBoa":false,"permiteDefeito":true}
{"nota":"500","modo":"normal","sugestao":{"boa":0,"defeito":1,"sobra":0},"httpGuardar":409,"triagem":true,"saldoPosicaoDeVenda":0,"guardado":0}
{"modo":"manual-FULL","http":200,"ok":true,"salvo":true,"campos":"501|DEFEITOS|","itens":[{"sku":"SKU-QA","boas":1,"defeito":0,"indefinido":0,"sem_chegada":0}],"permiteBoa":true,"permiteDefeito":false}
{"nota":"501","modo":"manual-FULL","sugestao":{"boa":1,"defeito":0,"sobra":0},"httpGuardar":200,"reenvio":true,"saldoPosicaoDeVenda":1,"guardado":1}
{"modo":"interrupcao","http":200,"ok":true,"salvo":false,"campos":"502||","itens":[{"sku":"SKU-QA","boas":1,"defeito":0,"indefinido":0,"sem_chegada":0}],"permiteBoa":true,"permiteDefeito":false}
{"nota":"502","modo":"interrupcao","sugestao":{"boa":1,"defeito":0,"sobra":0},"httpGuardar":200,"reenvio":true,"saldoPosicaoDeVenda":1,"guardado":1}
{"nota":"503","modo":"cache","sugestao":{"boa":0,"defeito":1,"sobra":0},"httpGuardar":200,"reenvio":true,"saldoPosicaoDeVenda":1,"guardado":1}

W04 · Sequência de sincronização da Expedição
retido-servidor.cjs
{"etapa":"antes","status":"pendente","retido":false,"fechado":null,"coletado":false,"estado":"nao_expedido"}
{"etapa":"lote com retido recebido, pacote ainda pendente","status":"pendente","retido":false,"fechado":true,"coletado":false,"estado":"expedido"}
{"etapa":"pacote recebido","status":"problema","retido":true,"fechado":true,"coletado":false,"estado":"retido"}
{"inicio":"expedido","lista119s":"expedido","fresca119s":"retido","apos":"retido"}

W05 a W07 e O1 · Embalagens, carrinhos e controles
provas.cjs
medida {"antes":{"qtd":20,"master":true,"por_caixa":10,"medida":{"l":60,"a":40,"p":35}},"depois":{"qtd":10,"master":true,"por_caixa":10,"medida":{"l":20,"a":10,"p":15}},"B":{"qtd":30,"master":true,"por_caixa":5,"medida":{"l":20,"a":10,"p":15}},"C":{"qtd":9},"volumeMapa":{"m3":0.003,"falta":false},"volumeCorreto":{"m3":0.084,"falta":false}}
mover {"antes":{"qtd":30,"master":true,"por_caixa":10,"medida":{"l":60,"a":40,"p":35}},"ok":true,"depois":{"qtd":32},"B":null}
recontagem {"qtd":10,"antes":{"qtd":30,"master":true,"por_caixa":15,"medida":{"l":20,"a":10,"p":15}},"ok":true,"depois":{"qtd":20},"estado":"concluida","abertas":0,"pegar":[{"endereco":"A-01-01-01","qtd":10,"por_caixa":10,"pegou":10,"falta":0,"quem_pegou":["E2"],"pegou_em":"2026-12-23T12:00:12.000Z","resta":0}]}
recontagem {"qtd":15,"antes":{"qtd":30,"master":true,"por_caixa":15,"medida":{"l":20,"a":10,"p":15}},"ok":true,"depois":{"qtd":15,"master":true,"por_caixa":15,"medida":{"l":20,"a":10,"p":15}},"estado":"aberta","abertas":1,"pegar":[{"endereco":"A-01-01-01","qtd":15,"por_caixa":10,"pegou":15,"falta":0,"quem_pegou":["E2"],"pegou_em":"2026-12-23T12:00:16.000Z","resta":0,"caixa_aberta":{"tirado":5,"por_caixa":10,"soltas":[]}}]}
onda {"compatibilidade":[[true,true],[true,false]],"esperam":1,"alocacao":[[["101","CAR-1-01"]]]}
controle {"reenvio":true,"terceiro":false,"saldo":17}
controle multiempresa {"sem_prova":true,"caixasReservadas":{"1":["CAR-1-01"]},"outraEmpresa":"CAR-1-02","saldos":[14,20]}
Cenários a melhorar: [
  'volume da master intacta',
  'master ao movimentar as soltas',
  'recontagem antes de bipar 10',
  'recontagem antes de bipar 15',
  'aproveitamento da onda (melhoria)'
]

W08 · Ocupação da posição
ocupacao.cjs
PASSOU só master {
  ocupacao: 0.125,
  esperado: 0.125,
  malUsada: 1,
  volume: [ { m3: 0.008, falta: false } ]
}
PASSOU só soltas {
  ocupacao: 0.125,
  esperado: 0.125,
  malUsada: 1,
  volume: [ { m3: 0.008, falta: false } ]
}
PASSOU duas linhas {
  ocupacao: 0.25,
  esperado: 0.25,
  malUsada: 0,
  volume: [ { m3: 0.008, falta: false }, { m3: 0.008, falta: false } ]
}
FALHOU mesma geometria, SKU único {
  ocupacao: 0.125,
  esperado: 0.25,
  malUsada: 1,
  volume: [ { m3: 0.016, falta: false } ]
}
FALHOU sem a medida da peça {
  ocupacao: 0.125,
  esperado: null,
  malUsada: 1,
  volume: [ { m3: 0.008, falta: true } ]
}

W09 · Efeito da linha incompleta
parado.cjs
{
  comPosicao: true,
  ignoradas: 0,
  completo: true,
  parados: 0,
  nunca: 0,
  dias: undefined,
  csv: null
}
{
  comPosicao: false,
  ignoradas: 1,
  completo: true,
  parados: 1,
  nunca: 1,
  dias: 27,
  csv: 'TESTE;TESTE;Girassol;8;1;16;27;sim;;08/12/26 09:00;A-01-01-01 (8)'
}

W10 · Recebimento divergente
troca.cjs
{
  parcial: false,
  consultas: 3,
  resultado: [ 'A', 'Y' ],
  pendencia: undefined
}
{
  parcial: true,
  consultas: 0,
  resultado: [ 'A', 'B' ],
  pendencia: undefined
}

D01, D07 e D12 · Margem e datas
dashboard-periodos.cjs
DIVERGÊNCIA D01
{
  frete: 10,
  margemPedidoCurto: 30,
  curto: [ [ 'A', 15 ], [ 'B', 15 ] ],
  longo: [ [ 'A', 50 ], [ 'B', -20 ] ]
}
DIVERGÊNCIA D12 - critério de margem fechada
{
  frete: null,
  margemPedidoCurto: 40,
  curto: [ [ 'A', 20 ], [ 'B', 20 ] ],
  longo: [ [ 'A', null ], [ 'B', null ] ]
}
20:59:59 { p: { de: '2026-11-25', ate: '2026-12-01' }, historico: false }
DIVERGÊNCIA D07
21:00:00 { p: { de: '2026-11-25', ate: '2026-12-01' }, historico: true }

D02, D04, D08 e D11 · Arquivos exportados
dashboard-export.cjs
Histórico controle {
  total: 201,
  chamadas: 2,
  linhasBaixadas: 201,
  alertas: [],
  botaoDesabilitado: false,
  canais: [ 'ml' ]
}
DIVERGÊNCIA D04 erro
Histórico erro {
  total: 201,
  chamadas: 2,
  linhasBaixadas: 200,
  alertas: [],
  botaoDesabilitado: false,
  canais: [ 'ml' ]
}
DIVERGÊNCIA D04 limite
Histórico limite {
  total: 40001,
  chamadas: 200,
  linhasBaixadas: 40000,
  alertas: [],
  botaoDesabilitado: false,
  canais: [ 'ml' ]
}
DIVERGÊNCIA D11
Histórico cancelar {
  total: 201,
  chamadas: 0,
  linhasBaixadas: undefined,
  alertas: [],
  botaoDesabilitado: true,
  canais: []
}
DIVERGÊNCIA D04 canal
Histórico troca {
  total: 201,
  chamadas: 2,
  linhasBaixadas: 201,
  alertas: [],
  botaoDesabilitado: false,
  canais: [ 'ml', 'shopee' ]
}
DIVERGÊNCIA D02
DIVERGÊNCIA D08
Curto {
  filtro: 'Lucro (1)',
  linhas: [
    {
      pedido: 'A',
      sit: 'Devolvida',
      NF: 100,
      tarifa: 18,
      fonte: 'Bling',
      mc: 31
    },
    {
      pedido: 'B',
      sit: 'bipada',
      NF: 100,
      tarifa: 18,
      fonte: 'Bling',
      mc: 31
    }
  ]
}

D03 e D09 · Ranking e cobertura
dashboard-abc.cjs
good 30 [
  { sku: 'A', desc: '', un: 2, fat: 200, cus: 40, mar: 30, curva: 'A' },
  { sku: 'B', desc: '', un: 1, fat: 100, cus: 0, mar: 0, curva: 'A' }
]
top-produtos [
  [
    1,   'A', '', 'A', 2,
    200, 40,  30, 15,  75
  ],
  [
    2,   'B', '', 'A', 1,
    100, 0,   0,  0,   ''
  ]
]
DIVERGÊNCIA D03 good
render #FotoProdutoCurvaUnid.FaturamentoCusto💎 Lucro BrutoM.C. %Retorno/custo% M.C.% fat.
1 📦 A A 2 R$200 R$40 R$30 15% 75% 100% 67%  
2 📦 B A 1 R$100 — R$0 0% — 0% 33%  
  TOTAL (2 SKUs)  3 R$300 R$40 R$30 10% —    

good 0 [
  { sku: 'A', desc: '', un: 1, fat: 100, cus: 40, mar: 30, curva: 'A' },
  {
    sku: 'B',
    desc: '',
    un: 1,
    fat: 100,
    cus: 100,
    mar: -30,
    curva: 'A'
  }
]
top-produtos [
  [
    1,   'A', '', 'A', 1,
    100, 40,  30, 30,  75
  ],
  [
    2,   'B', '',  'A',
    1,   100, 100, -30,
    -30, -30
  ]
]
DIVERGÊNCIA D09 good
render #FotoProdutoCurvaUnid.FaturamentoCusto💎 Lucro BrutoM.C. %Retorno/custo% M.C.% fat.
1 📦 A A 1 R$100 R$40 R$30 30% 75% 3000% 50%  
2 📦 B A 1 R$100 R$100 R$-30 -30% -30% -3000% 50%  
  TOTAL (2 SKUs)  2 R$200 R$140 R$0 0% 0%    

amb 30 [
  { sku: 'A', desc: '', un: 2, fat: 200, cus: 40, mar: 30, curva: 'A' },
  { sku: 'B', desc: '', un: 1, fat: 100, cus: 0, mar: 0, curva: 'A' }
]
top-produtos [
  [
    1,   'A', '', 'A', 2,
    200, 40,  30, 15,  75
  ],
  [
    2,   'B', '', 'A', 1,
    100, 0,   0,  0,   ''
  ]
]
DIVERGÊNCIA D03 amb
render #FotoProdutoCurvaUnid.FaturamentoCusto💎 Lucro BrutoM.C. %Retorno/custo% M.C.% fat.
1 📦 A A 2 R$200 R$40 R$30 15% 75% 100% 67%  
2 📦 B A 1 R$100 — R$0 0% — 0% 33%  
  TOTAL (2 SKUs)  3 R$300 R$40 R$30 10% —    

amb 0 [
  { sku: 'A', desc: '', un: 1, fat: 100, cus: 40, mar: 30, curva: 'A' },
  {
    sku: 'B',
    desc: '',
    un: 1,
    fat: 100,
    cus: 100,
    mar: -30,
    curva: 'A'
  }
]
top-produtos [
  [
    1,   'A', '', 'A', 1,
    100, 40,  30, 30,  75
  ],
  [
    2,   'B', '',  'A',
    1,   100, 100, -30,
    -30, -30
  ]
]
DIVERGÊNCIA D09 amb
render #FotoProdutoCurvaUnid.FaturamentoCusto💎 Lucro BrutoM.C. %Retorno/custo% M.C.% fat.
1 📦 A A 1 R$100 R$40 R$30 30% 75% 3000% 50%  
2 📦 B A 1 R$100 R$100 R$-30 -30% -30% -3000% 50%  
  TOTAL (2 SKUs)  2 R$200 R$140 R$0 0% 0%    

girassol 30 [
  { sku: 'A', desc: '', un: 2, fat: 200, cus: 40, mar: 30, curva: 'A' },
  { sku: 'B', desc: '', un: 1, fat: 100, cus: 0, mar: 0, curva: 'A' }
]
top-produtos [
  [
    1,   'A', '', 'A', 2,
    200, 40,  30, 15,  75
  ],
  [
    2,   'B', '', 'A', 1,
    100, 0,   0,  0,   ''
  ]
]
DIVERGÊNCIA D03 girassol
render #FotoProdutoCurvaUnid.FaturamentoCusto💎 Lucro BrutoM.C. %Retorno/custo% M.C.% fat.
1 📦 A A 2 R$200 R$40 R$30 15% 75% 100% 67%  
2 📦 B A 1 R$100 — R$0 0% — 0% 33%  
  TOTAL (2 SKUs)  3 R$300 R$40 R$30 10% —    

girassol 0 [
  { sku: 'A', desc: '', un: 1, fat: 100, cus: 40, mar: 30, curva: 'A' },
  {
    sku: 'B',
    desc: '',
    un: 1,
    fat: 100,
    cus: 100,
    mar: -30,
    curva: 'A'
  }
]
top-produtos [
  [
    1,   'A', '', 'A', 1,
    100, 40,  30, 30,  75
  ],
  [
    2,   'B', '',  'A',
    1,   100, 100, -30,
    -30, -30
  ]
]
DIVERGÊNCIA D09 girassol
render #FotoProdutoCurvaUnid.FaturamentoCusto💎 Lucro BrutoM.C. %Retorno/custo% M.C.% fat.
1 📦 A A 1 R$100 R$40 R$30 30% 75% 3000% 50%  
2 📦 B A 1 R$100 R$100 R$-30 -30% -30% -3000% 50%  
  TOTAL (2 SKUs)  2 R$200 R$140 R$0 0% 0%

D05 · Paginação do histórico
dashboard-paginas.cjs
good {
  pedidos: 201,
  linhasPorPedido: 1,
  informados: 201,
  p1: 200,
  itensUltimo: 1,
  truncado: undefined,
  ok: true
}
DIVERGÊNCIA D05 good 80001x1
good {
  pedidos: 80001,
  linhasPorPedido: 1,
  informados: 80000,
  p1: 200,
  itensUltimo: 1,
  truncado: undefined,
  ok: true
}
DIVERGÊNCIA D05 good 200x6
good {
  pedidos: 200,
  linhasPorPedido: 6,
  informados: 200,
  p1: 167,
  itensUltimo: 4,
  truncado: undefined,
  ok: true
}
DIVERGÊNCIA D05 good páginas
good novo pedido entre as duas páginas {
  ultimoPg1: '999800',
  primeiroPg2: '999800',
  itensDistintos: 200,
  totalAnunciado: 201
}
amb {
  pedidos: 201,
  linhasPorPedido: 1,
  informados: 201,
  p1: 200,
  itensUltimo: 1,
  truncado: undefined,
  ok: true
}
DIVERGÊNCIA D05 amb 80001x1
amb {
  pedidos: 80001,
  linhasPorPedido: 1,
  informados: 80000,
  p1: 200,
  itensUltimo: 1,
  truncado: undefined,
  ok: true
}
DIVERGÊNCIA D05 amb 200x6
amb {
  pedidos: 200,
  linhasPorPedido: 6,
  informados: 200,
  p1: 167,
  itensUltimo: 4,
  truncado: undefined,
  ok: true
}
DIVERGÊNCIA D05 amb páginas
amb novo pedido entre as duas páginas {
  ultimoPg1: '999800',
  primeiroPg2: '999800',
  itensDistintos: 200,
  totalAnunciado: 201
}
girassol {
  pedidos: 201,
  linhasPorPedido: 1,
  informados: 201,
  p1: 200,
  itensUltimo: 1,
  truncado: undefined,
  ok: true
}
DIVERGÊNCIA D05 girassol 80001x1
girassol {
  pedidos: 80001,
  linhasPorPedido: 1,
  informados: 80000,
  p1: 200,
  itensUltimo: 1,
  truncado: undefined,
  ok: true
}
DIVERGÊNCIA D05 girassol 200x6
girassol {
  pedidos: 200,
  linhasPorPedido: 6,
  informados: 200,
  p1: 167,
  itensUltimo: 4,
  truncado: undefined,
  ok: true
}
DIVERGÊNCIA D05 girassol páginas
girassol novo pedido entre as duas páginas {
  ultimoPg1: '999800',
  primeiroPg2: '999800',
  itensDistintos: 200,
  totalAnunciado: 201
}

D06 e D10 · Compras em trânsito e cadastro
compra.cjs
{"empresa":"good","codigoCompra":"NOVO","idCompra":5,"duasVendas":false,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":12,"comprar":10,"deve":10,"fora":0}
{"empresa":"good","codigoCompra":"ANTIGO","idCompra":5,"duasVendas":true,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":12,"comprar":10,"deve":10,"fora":0}
{"empresa":"good","codigoCompra":"ANTIGO","idCompra":5,"duasVendas":false,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":0,"comprar":22,"deve":10,"fora":1}
{"empresa":"good","codigoCompra":"NOVO","idCompra":900,"duasVendas":false,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":12,"comprar":10,"deve":22,"fora":0}
{"empresa":"good","sku":"NOVO","cache":"OUTRO","precisa":30,"saldo":21,"comprar":9,"sem_saldo":false,"saldos_com_falha":1}
{"empresa":"girassol","codigoCompra":"NOVO","idCompra":5,"duasVendas":false,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":12,"comprar":10,"deve":10,"fora":0}
{"empresa":"girassol","codigoCompra":"ANTIGO","idCompra":5,"duasVendas":true,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":12,"comprar":10,"deve":10,"fora":0}
{"empresa":"girassol","codigoCompra":"ANTIGO","idCompra":5,"duasVendas":false,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":0,"comprar":22,"deve":10,"fora":1}
{"empresa":"girassol","codigoCompra":"NOVO","idCompra":900,"duasVendas":false,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":12,"comprar":10,"deve":22,"fora":0}
{"empresa":"girassol","sku":"NOVO","cache":"OUTRO","precisa":30,"saldo":21,"comprar":9,"sem_saldo":false,"saldos_com_falha":1}
{"empresa":"amb","codigoCompra":"NOVO","idCompra":5,"duasVendas":false,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":12,"comprar":10,"deve":10,"fora":0}
{"empresa":"amb","codigoCompra":"ANTIGO","idCompra":5,"duasVendas":true,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":12,"comprar":10,"deve":10,"fora":0}
{"empresa":"amb","codigoCompra":"ANTIGO","idCompra":5,"duasVendas":false,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":0,"comprar":22,"deve":10,"fora":1}
{"empresa":"amb","codigoCompra":"NOVO","idCompra":900,"duasVendas":false,"aliases":["NOVO","ANTIGO"],"sku":"NOVO","un":180,"precisa":30,"saldo":8,"a_caminho":12,"comprar":10,"deve":22,"fora":0}
{"empresa":"amb","sku":"NOVO","cache":"OUTRO","precisa":30,"saldo":21,"comprar":9,"sem_saldo":false,"saldos_com_falha":1}

D04 e D11 · Downloads no navegador, em número de vendas por arquivo
navegador-historico.py
Chromium 151.0.7922.173
{"empresa": "good", "caso": "controle", "intervalo": {"de": "2026-01-01", "ate": "2026-12-31"}, "paginas": [1, 2], "excel": [201], "avisos": [], "desabilitado": false, "erros": []}
{"empresa": "good", "caso": "erro", "intervalo": {"de": "2026-01-01", "ate": "2026-12-31"}, "paginas": [1, 2], "excel": [200], "avisos": [], "desabilitado": false, "erros": []}
{"empresa": "good", "caso": "cancelar", "intervalo": {"de": "2026-01-01", "ate": "2026-12-31"}, "paginas": [], "excel": [], "avisos": ["confirm"], "desabilitado": true, "erros": []}
{"empresa": "girassol", "caso": "controle", "intervalo": {"de": "2026-01-01", "ate": "2026-12-31"}, "paginas": [1, 2], "excel": [201], "avisos": [], "desabilitado": false, "erros": []}
{"empresa": "girassol", "caso": "erro", "intervalo": {"de": "2026-01-01", "ate": "2026-12-31"}, "paginas": [1, 2], "excel": [200], "avisos": [], "desabilitado": false, "erros": []}
{"empresa": "girassol", "caso": "cancelar", "intervalo": {"de": "2026-01-01", "ate": "2026-12-31"}, "paginas": [], "excel": [], "avisos": ["confirm"], "desabilitado": true, "erros": []}
{"empresa": "ambtotal", "caso": "controle", "intervalo": {"de": "2026-01-01", "ate": "2026-12-31"}, "paginas": [1, 2], "excel": [201], "avisos": [], "desabilitado": false, "erros": []}
{"empresa": "ambtotal", "caso": "erro", "intervalo": {"de": "2026-01-01", "ate": "2026-12-31"}, "paginas": [1, 2], "excel": [200], "avisos": [], "desabilitado": false, "erros": []}
{"empresa": "ambtotal", "caso": "cancelar", "intervalo": {"de": "2026-01-01", "ate": "2026-12-31"}, "paginas": [], "excel": [], "avisos": ["confirm"], "desabilitado": true, "erros": []}

ANEXO 3 | ROTEIROS REUTILIZÁVEIS DO PACOTE DE PROVAS

As instruções seguintes servem para reproduzir os casos usando o ZIP que acompanha este TXT. Todas as fichas e os caminhos do código estão no próprio parecer acima.

AMBIENTE E REPRODUÇÃO | WMS E DASHBOARD

Copiar somente para uma área de teste privada. Os 15 roteiros foram escritos para esta revisão e usam dados fictícios. Nenhum requer credenciais reais. Não usar em diretório de implantação, com variáveis de produção ou com dados reais. Os casos que precisam gravar usam pastas de teste. Os cenários de banco e servidor rodam em computador que aceite conexões locais.

Preparação
1. Usar cópias descartáveis dos três repositórios nos SHAs indicados no parecer. Para os comandos abaixo, nomear as pastas irmãs src (Mover), dev (Devoluções), exp (Expedição) e provas (este pacote). Se usar outro nome, ajustar os caminhos. Entrar em src para rodar os roteiros. Manter a árvore de teste separada dos dados da empresa.
2. Node 22.24.0 e dependências instaladas pelo arquivo de lock em cada pasta com npm ci --ignore-scripts --no-audit --no-fund. Usar um ambiente limpo, sem arquivos locais de configuração, com diretórios temporários próprios e a saída de rede do processo de teste limitada ao computador local. O auxiliar scripts/fixtures/sem-rede.js do Mover foi carregado por NODE_OPTIONS=--require=/caminho/absoluto/src/scripts/fixtures/sem-rede.js nos testes Node. Terminar a preparação de dependências antes disso.
3. Para guarda-postgres.cjs, ter PostgreSQL 16 com pg_config, initdb, pg_ctl e psql, executado por usuário sem privilégios de root, e o PostgREST 14.5 que o auxiliar test/_postgrest-real.js confere. Deixar o binário oficial validado em postgrest-cache-v14.5/postgrest dentro da pasta apontada por VERIFICA_TMP_COMUM antes do teste offline. Banco, decisões de teste e permissões são temporários.
4. Para os dois roteiros Python, instalar Playwright para Python e o Chromium. A variável CHROMIUM aceita o caminho do executável. Valor padrão /usr/bin/chromium. Todas as solicitações da página passam pelo interceptador local. O código do painel é produzido pelo Node do PATH. Execute sem desativar os asserts do Python.

Comandos na raiz do Mover

node ../provas/guarda.cjs . ../dev
node ../provas/guarda-postgres.cjs . ../dev
node ../provas/retido.cjs . ../exp
node ../provas/retido-servidor.cjs . ../exp
node ../provas/provas.cjs --regressao
node ../provas/ocupacao.cjs
node ../provas/parado.cjs
node ../provas/troca.cjs
node ../provas/compra.cjs --regressao
node ../provas/dashboard-abc.cjs --regressao
node ../provas/dashboard-export.cjs --regressao
node ../provas/dashboard-paginas.cjs --regressao
node ../provas/dashboard-periodos.cjs --regressao
python ../provas/navegador.py
python ../provas/navegador-historico.py

Leitura dos resultados

Os 14 roteiros que acusaram divergências saem com código 1 na versão auditada. Esse código sozinho não comprova o achado. Conferir se o cenário chegou ao estado descrito, confrontando a saída com resultados/. O roteiro navegador.py é de observação, retorna 0, imprime o ranking, o filtro, o resumo e as linhas do Excel baixado. navegador-historico.py compara os casos na ordem controle, falha de página e cancelamento, para GOOD, Girassol e AMBTotal. A lista final repete [True, False, False] três vezes na versão auditada.

Com --regressao, o roteiro provas.cjs inclui também a oportunidade opcional O1. Tratar essa expectativa separadamente se for mantida a heurística atual de carrinhos. Alguns testes usam trechos lidos na hora nos arquivos de produção com delimitadores de texto e estruturas de coluna da versão fixada. Após refatoração, ajustar a captura e verificar que o novo teste atinge o mesmo fluxo. Em uma solução diferente da sugerida, reavaliar o critério de cada assert, em particular em D03, D05, D08, D12 e W10. Esses roteiros são provas para transformar em regressões nos PRs de conserto.

Mapa de reprodução

W01 W02 W03   guarda.cjs e guarda-postgres.cjs
W04           retido.cjs e retido-servidor.cjs
W05 W06 W07   provas.cjs, incluindo O1 e os controles de repetição e reserva
W08           ocupacao.cjs
W09           parado.cjs
W10           troca.cjs
D01 D07 D12   dashboard-periodos.cjs
D02 D04 D08 D11   dashboard-export.cjs
D03 D09       dashboard-abc.cjs
D05           dashboard-paginas.cjs
D06 D10       compra.cjs
D01 D02 D08   navegador.py
D04 D11       navegador-historico.py

Os testes existentes nos projetos são listados em resultados/. Para as mutações, mutacoes.txt informa os 51 arquivos originais selecionados. Rodar node scripts/prova-mutacoes.js NOME --paralelo=4, uma vez por nome de arquivo sem diretório e sem extensão .json. O executor já cria suas próprias cópias de trabalho. A cobertura se refere apenas a essa seleção.

O relatório inclui limitações e os links permanentes para as versões. O pacote contém apenas material de revisão e resultados sintéticos, sem cópia dos aplicativos, dos bancos reais ou de relatórios financeiros da empresa.
```
