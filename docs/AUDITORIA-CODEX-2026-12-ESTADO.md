# Auditoria do Codex de dezembro/2026 — o ESTADO de cada ficha

> **Pra que serve** (o dono, 23/12/2026: "sempre q uma conversa … atualiza algo, faz registro em algum lugar do q foi feito? Assim outra
> conversa consegue ler, saber o q foi feito e ajustado?"). As fichas estão em [`AUDITORIA-CODEX-2026-12.md`](AUDITORIA-CODEX-2026-12.md)
> (A001–A354, quatro repositórios) e a conferência de 15/12 em [`AUDITORIA-CODEX-2026-12-CONFERENCIA.md`](AUDITORIA-CODEX-2026-12-CONFERENCIA.md).
> Este arquivo diz **qual PR tratou cada ficha** — é o que uma conversa nova lê antes de escolher a próxima.

## Como ler e como manter

- **"Tratada por"** = PR **mergeado** cujo título ou branch cita a ficha (`A123`). É o registro de que alguém mexeu — o que exatamente
  mudou e o que ficou de fora está no texto do PR. Ficha com PR pode ter ficado **parcial**: leia o PR antes de dar por encerrada.
- **Antes de começar uma ficha**: olhe a linha dela aqui **e** os PRs abertos dos quatro repositórios (outra conversa pode estar nela agora).
- **Começou, RESERVE — pelo quadro das conversas** (`node scripts/quadro.js ver` e `pegar`, no Mover-Pedidos; a regra está no
  `CLAUDE.md`, "O quadro das conversas"). Ele mostra o que cada conversa está fazendo nos quatro repositórios e acusa a colisão
  sozinho. (A reserva por PR em rascunho `[EM ANDAMENTO]`, que este arquivo descrevia na manhã de 23/12, foi trocada por ele.)
- **Ao fechar uma ficha**: o PR leva o número dela no título (`Codex A123: …`) e a linha dela aqui é atualizada — no mesmo PR quando ele é
  do Mover; num PR de documentação logo em seguida quando é de outro repositório.
- **"Sem PR ainda" não é prova de que ninguém mexeu**: um PR antigo pode ter tratado a ficha sem citar o número no título. A coluna
  **"Sinal no código"** marca a ficha que um comentário do código ou de um teste cita (`rg A123` no repositório) — confira antes de começar.
- Fotografia tirada em **23/12/2026** pelos PRs mergeados desde 14/12 nos quatro repositórios. **148 de 354 fichas** têm PR; **206 não têm** (25 delas citadas no código).
- **Conferido de novo em 25/12/2026** (item 21 da auditoria de 25/12): 30 fichas que estavam como "sem PR" já tinham PR mergeado — a fotografia só
  lia a ficha escrita por extenso no título, e perdia o intervalo ("A181–A188"), a ficha com letra minúscula na branch e a citada só no texto do PR. Cada
  uma foi conferida contra o texto do PR antes de mudar de lista. (Os totais de hoje estão nos títulos das duas listas.)

## Sem PR ainda — 9 fichas

| Ficha | Prioridade | Repositório | O que é | Sinal no código |
|---|---|---|---|---|
| A042 | P2 | Mover | Dois PDFs no ZIP resultam em apenas um documento |  |
| A191 | P2 | Mover | A busca por código de barras devolve produto vencido até após um 404 |  |
| A192 | P2 | Mover | Recarregar o índice multiplica as consultas periódicas ao Bling |  |
| A193 | P2 | Mover | Uma resposta atrasada pode recolocar no índice o produto da conta anterior |  |
| A194 | P2 | Mover | Uma página inválida pode eliminar parte do índice persistente |  |
| A236 | P2 | Expedição e Mover | Uma empresa nova exige adaptar o app de coleta e o destino das fotos |  |
| A326 | P2 | Mover | A Toolbox aceita dados de devolução sem comprovar a NF original |  |
| A343 | P2 | Mover | Três arquivos excedem a referência de três mil linhas do Mover |  |
| A344 | P3 | Mover | Duas funções da esteira não têm outra ocorrência pelo nome |  |

## Tratadas — 345 fichas

| Ficha | Prioridade | Repositório | O que é | Tratada por (mergeado em) |
|---|---|---|---|---|
| A001 | P1 | Mover | Uma devolução entra no estoque bom antes de comprovar a chegada e a triagem (R02) | [Mover #1488](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1488) (23/12) |
| A002 | P1 | Mover | O recibo da guarda não chega a outro aparelho que já tinha a nota aberta (R01) | [Mover #1778](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1778) (25/12) |
| A003 | P1 | Mover | O detalhe incompleto de uma nota vira uma leitura definitiva | [Mover #1778](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1778) (25/12) |
| A004 | P2 | Mover | A nota recebe “Tudo guardado” com produto sem identificação | [Mover #1440](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1440) (21/12) |
| A005 | P1 | Mover | Uma falha de leitura no clique ainda permite cadastrar a mesma master duas vezes (R05) | [Mover #1781](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1781) (25/12) |
| A006 | P2 | Mover | Juntar masters de capacidades diferentes remove a tarefa de medir (R06) | [Mover #1441](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1441) (21/12) |
| A007 | P2 | Mover | Cadastro e contagem confirmam gravações que desaparecem na releitura | [Mover #1442](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1442) (21/12) |
| A008 | P1 | Mover | A busca por EAN pode direcionar a baixa a outro produto | [Mover #1418](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1418) (19/12) |
| A009 | P1 | Mover | Um pedido atendido ilegível desaparece da proteção da aprovação | [Mover #1798](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1798) (25/12) |
| A010 | P1 | Mover | Uma peça colocada na caixa do pedido A libera o pedido B (R03) | [Mover #1801](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1801) (25/12) |
| A011 | P1 | Mover | A troca de caixa ainda permite contar e imprimir antes da reconferência (R03) | [Mover #1804](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1804) (25/12) |
| A012 | P2 | Mover | Uma dispensa antiga segue valendo se o conteúdo do pedido mudar | [Mover #1444](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1444) (22/12) |
| A013 | P2 | Mover | Falha ao gravar uma liberação pode interromper a separação de toda a empresa | [Mover #1446](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1446) (22/12) |
| A014 | P1 | Mover | A tela mostra o pedido B e a Zebra recebe a etiqueta de A | [Mover #1331](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1331) (15/12) |
| A015 | P1 | Mover | A pergunta depois da impressão pode finalizar o pedido seguinte | [Mover #1331](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1331) (15/12) |
| A016 | P1 | Mover | Ao sair de uma tela antiga, um operador libera a reserva que outro acabou de assumir | [Mover #1331](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1331) (15/12) |
| A017 | P1 | Mover | O painel pode anunciar finalização com uma resposta de erro | [Mover #1331](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1331) (15/12) |
| A018 | P2 | Mover | A contagem de finalizados do dia muda às 21h de Brasília | [Mover #1450](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1450) (22/12) |
| A019 | P1 | Mover | Uma página malformada apaga a etiqueta anexada na AMB ou GOOD | [Mover #1825](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1825) (25/12) |
| A020 | P1 | Mover | Uma tela antiga consegue concluir um pedido que já saiu do cache | [Mover #1331](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1331) (15/12) |
| A021 | P1 | Mover | Uma repetição do PATCH sobrevive à reabertura | [Mover #1838](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1838) (25/12) |
| A022 | P1 | Mover | Duas sincronizações enviam a mesma mudança de situação | [Mover #1838](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1838) (25/12) |
| A023 | P1 | Mover | O resumo confirma sincronização mesmo quando o disco recusou o registro | [Mover #1838](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1838) (25/12) |
| A024 | P2 | Mover | Uma tentativa sem resposta conclusiva pode encerrar a fila como pedido excluído | [Mover #1451](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1451) (22/12) |
| A025 | P2 | Mover | O corte do histórico de uma empresa muda quantos dias de estoque a outra tem (R21) | [Mover #1758](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1758) (25/12) |
| A026 | P2 | Mover | A fronteira de sete dias muda conforme o arredondamento (R22) | [Mover #1758](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1758) (25/12) |
| A027 | P2 | Mover | A cobertura muda à meia-noite mesmo sem atualizar o relatório (R23) | [Mover #1758](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1758) (25/12) |
| A028 | P2 | Mover | Atualizar Estoque preserva histórico anterior à última separação (R23) | [Mover #1758](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1758) (25/12) |
| A029 | P2 | Mover | A data de contagem do endereço vem de outra rua (R24) | [Mover #1770](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1770) (25/12) |
| A030 | P2 | Mover | A soma dos volumes do CSV por produto pode dar zero (R25) | [Mover #1770](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1770) (25/12) |
| A031 | P2 | Mover | Uma onda física mista aparece como duas listas (R26) | [Mover #1770](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1770) (25/12) |
| A032 | P2 | Mover | Empresa omitida na resposta vira zero e um aviso de outra empresa acompanha o filtro (R27) | [Mover #1758](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1758) (25/12) |
| A033 | P1 | Mover | Sem identificação da empresa ausente, ainda é possível declarar estoque parado (R20 e R27) | [Mover #1758](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1758) (25/12) |
| A034 | P2 | Mover | Um histórico sem data de corte legível pode ser tratado como completo (R28) | [Mover #1758](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1758) (25/12) |
| A035 | P2 | Mover | Separação sem endereço some antes da contagem de rejeições (R29) | [Mover #1758](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1758) (25/12) |
| A036 | P1 | Mover | O lote com mais de um pedido entrega a mesma folha de etiquetas a todos | [Mover #1362](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1362) (16/12) — parcial: lote com vários pedidos vai pra conferência; separar sozinho espera um exemplo real |
| A037 | P1 | Mover | Buscar pelo número de NF pode escolher um pedido diferente de mesmo número | [Mover #1362](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1362) (16/12) |
| A038 | P1 | Mover | Duas sincronizações do Madeira perdem um lote confirmado | [Mover #1859](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1859) (25/12) |
| A039 | P1 | Mover | O recebimento do mapa confirma até a gravação recusada | [Mover #1859](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1859) (25/12) |
| A040 | P2 | Mover | Falha de uma conta do Madeira suspende outra se o lote tem o mesmo número | [Mover #1453](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1453) (22/12) |
| A041 | P1 | Mover | Um arquivo parcial fica marcado como etiqueta disponível | [Mover #1362](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1362) (16/12) |
| A043 | P2 | Mover | O canal inferido pode prevalecer sobre a identificação oficial recebida depois | [Mover #1454](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1454) (22/12) |
| A044 | P1 | Mover | Um carrinho ausente pode gerar dois pedidos completos no Bling | [Mover #1883](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1883) (25/12) |
| A045 | P1 | Mover | A reimportação pode baixar o produto errado | [Mover #1871](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1871) (25/12) |
| A046 | P1 | Mover | Uma falha na leitura de outra ordem permite criar metade do carrinho | [Mover #1871](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1871) (25/12) |
| A047 | P1 | Mover | A recuperação escolhe o primeiro contato mesmo sem confirmar o documento | [Mover #1871](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1871) (25/12) |
| A048 | P1 | Mover | O importador pede o formato novo de envio e perde o endereço que chegou | [Mover #1871](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1871) (25/12) |
| A049 | P1 | Mover | A última conferência antes de criar pode recortar uma venda antiga ou aceitar uma página inválida | [Mover #1883](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1883) (25/12) |
| A050 | P2 | Mover | O canário aceita páginas incompletas como fim das vendas | [Mover #1457](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1457) (22/12) |
| A051 | P1 | Mover | O F2 trata envio cancelado ou vazio como etiqueta confirmada | [Mover #1336](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1336) (15/12) |
| A052 | P1 | Mover | Sem resposta sobre o envio, o F1 pode retirar do galpão um pedido pronto | [Mover #1336](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1336) (15/12) |
| A053 | P1 | Mover | O resumo antigo do Bling pode substituir a confirmação de situação | [Mover #1336](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1336) (15/12) |
| A054 | P1 | Mover | Uma resposta perdida pode repetir o PATCH sobre um pedido já alterado | [Mover #1912](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1912) (25/12) |
| A055 | P1 | Mover | O F2 dá o movimento por concluído antes de conferir se foi aplicado | [Mover #1336](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1336) (15/12) |
| A056 | P1 | Mover | Quarenta pedidos de outros canais podem ocupar todo o F1 repetidamente | [Mover #1336](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1336) (15/12) |
| A057 | P2 | Mover | O teto de páginas corta pedidos antes do rodízio | [Mover #1460](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1460) (22/12) |
| A058 | P1 | Mover | A geração de NF aceita pedido com itens desconhecidos | [Mover #1912](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1912) (25/12) |
| A059 | P1 | Mover | Reiniciar o processo apaga a espera de seis horas de uma geração ambígua | [Mover #1912](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1912) (25/12) |
| A060 | P1 | Mover | O cron transmite até o rascunho de teste que a tela bloqueia | [Mover #1916](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1916) (25/12) |
| A061 | P1 | Mover | O F3 pode apagar o aviso da recusada sem criar a tarefa para cancelar a nota original | [Mover #2361](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2361) (28/12) |
| A062 | P1 | Mover | A conferência antes de emitir deixa passar itens e total desconhecidos | [Mover #1916](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1916) (25/12) |
| A063 | P1 | Mover | O número informado para o conserto pode substituir o pedido existente da nota | [Mover #1916](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1916) (25/12) |
| A064 | P1 | Mover | A correção de estado grava a inscrição estadual da UF anterior | [Mover #1931](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1931) (25/12) |
| A065 | P1 | Mover | Corrigir um endereço também substitui intermediador e esvazia parcelas | [Mover #1931](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1931) (25/12) |
| A066 | P1 | Mover | Inscrição desabilitada é promovida a contribuinte ativo | [Mover #1931](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1931) (25/12) |
| A067 | P2 | Mover | Pane na consulta de inscrição vira ausência em cache por um dia | [Mover #1467](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1467) (22/12) |
| A068 | P1 | Mover | A proteção de venda Full já confirmada se perde no reinício | [Mover #1963](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1963) (25/12) |
| A069 | P1 | Mover | Resposta vazia do ML libera nota com prazo de fabricação confirmado | [Mover #1963](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1963) (25/12) |
| A070 | P1 | Mover | Reenvio manual da SEFAZ aceita nota em consulta e situação desconhecida | [Mover #1963](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1963) (25/12) |
| A071 | P1 | Mover | A tentativa manual e o cron podem transmitir a mesma nota em sequência | [Mover #1963](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1963) (25/12) |
| A072 | P1 | Mover | O F3 tenta entregar XML de nota cancelada | [Mover #1348](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1348) (16/12) |
| A073 | P1 | Mover | O F3 lê as mesmas sessenta notas e deixa a próxima sem envio | [Mover #1348](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1348) (16/12) |
| A074 | P1 | Mover | Falha de leitura apaga as filas de vendas e notas adiadas | [Mover #1348](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1348) (16/12) |
| A075 | P1 | Mover | Detalhe incompleto retira da espera uma venda que saiu da janela | [Mover #1348](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1348) (16/12) |
| A076 | P1 | Mover | Uma conexão pendurada pode interromper os envios do F3 até o próximo deploy | [Mover #1348](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1348) (16/12) |
| A077 | P2 | Mover | O prazo da correção de NF termina antes do corpo de erro | [Mover #1469](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1469) (22/12) |
| A078 | P2 | Mover | A vigia pode baixar um alerta de consulta sem resposta válida | [Mover #1471](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1471) (22/12) |
| A079 | P2 | Mover | O arquivo das notas travadas ainda pode perder alertas e informar resolução falsa | [Mover #1483](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1483) (22/12) |
| A080 | P2 | Mover | A empresa montada pelo contrato não recebe fila de recusas isolada nem a vigia | [Mover #1485](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1485) (22/12) |
| A081 | P1 | Mover | Uma linha nula no Bling basta para oferecer uma NF Full como ausente | [Mover #2110](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2110) (26/12) |
| A082 | P1 | Mover | O ML Full pode fechar o período mesmo com XML inválido ou cancelada ainda no ZIP | [Mover #2110](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2110) (26/12) |
| A083 | P1 | Mover | A marca de cancelada ainda válida no Bling pode se perder na gravação | [Mover #2110](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2110) (26/12) |
| A084 | P2 | Mover | O teto das notas salvas pode impedir para sempre a revisão das canceladas antigas | [Mover #1486](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1486) (23/12) |
| A085 | P2 | Mover | A varredura Full e o importador de pedidos usam cota fora do porteiro | [Mover #1489](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1489) (23/12) |
| A086 | P2 | Mover | O ML Full ainda exige código para uma nova empresa | [Mover #1491](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1491) (23/12) |
| A087 | P1 | Mover | A Magalu pode marcar como boa uma rodada com ZIP quebrado | [Mover #2111](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2111) (26/12) |
| A088 | P1 | Mover | O recibo de importação da Magalu pode confirmar um lote diferente do enviado | [Mover #2111](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2111) (26/12) |
| A089 | P2 | Mover | Falha ao salvar as importações da Magalu ainda devolve sucesso | [Mover #1495](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1495) (23/12) |
| A090 | P2 | Mover | Um download lento de uma empresa pode parar a rotina Magalu de todas | [Mover #1499](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1499) (23/12) |
| A091 | P2 | Mover | O limite diário de tentativas do F1 muda às 21h de São Paulo | [Mover #1644](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1644) (23/12) |
| A092 | P1 | Mover | Voltar ao mesmo período tira as despesas do ML e da Shopee do lucro | [Mover #1345](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1345) (16/12) |
| A093 | P1 | Mover | Indisponibilidade financeira aparece como despesa zero no total | [Mover #1345](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1345) (15/12) |
| A094 | P1 | Mover | Frete da Magalu entra no pedido e some do total | [Mover #1345](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1345) (15/12) |
| A095 | P1 | Mover | O frete já pago no repasse da Shopee pode sair duas vezes | [Mover #1345](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1345) (15/12) |
| A096 | P2 | Mover | Repasse conhecido sem comissão destacada fica fora do topo | [Mover #1345](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1345) (16/12) |
| A097 | P1 | Mover | TikTok mostra duas margens para a mesma venda | [Mover #1346](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1346) (16/12) |
| A098 | P2 | Mover | Atualização da tarifa do TikTok pode criar margem sem imposto | [Mover #2416](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2416) (28/12) |
| A099 | P2 | Mover | TikTok conta pedido corrigido mesmo se nenhuma linha foi gravada | [Mover #2416](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2416) (28/12) |
| A100 | P2 | Mover | Itens do TikTok podem ser pulados ou repetidos na virada de página | [Mover #2416](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2416) (28/12) |
| A101 | P1 | Mover e Shopee | O coletor de devoluções pede um formato e o serviço envia outro | [Mover #1327](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1327) (15/12) |
| A102 | P1 | Mover | A Shopee pode gravar o consumo de anúncios de uma loja no histórico de outra | [Mover #2105](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2105) (26/12) |
| A103 | P1 | Mover | Débito noturno da Shopee muda de mês e de ano no painel | [Mover #1464](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1464) (22/12) |
| A104 | P2 | Mover e Shopee | A coleta deixa 59 segundos sem consulta entre janelas | [Mover #1327](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1327) (15/12) |
| A105 | P2 | Mover | O limite de páginas da Shopee vira confirmação de cobertura | [Mover #1327](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1327) (15/12) |
| A106 | P2 | Mover | Uma devolução cancelada absorve parte do custo de outra | [Mover #2420](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2420) (28/12) |
| A107 | P2 | Mover | Resposta incompleta apaga gasto de Shopee Ads já conhecido | [Mover #2420](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2420) (28/12) |
| A108 | P2 | Mover | Ads pagos no repasse ficam limitados a uma semana | [Mover #2420](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2420) (28/12) |
| A109 | P2 | Mover | R13 ainda deixa retorno em trânsito com estado antigo | [Mover #2422](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2422) (28/12) |
| A110 | P2 | Mover | R14 atribui preço de outra variação à devolução | [Mover #2422](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2422) (28/12) |
| A111 | P2 | Mover | R15 transforma quantidade desconhecida em zero no ranking | [Mover #2422](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2422) (28/12) |
| A112 | P2 | Mover | R15 associa a soma de itens diferentes ao primeiro SKU em “maiores” | [Mover #2422](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2422) (28/12) |
| A113 | P2 | Mover | R15 impede recarregar o período depois de uma coleta | [Mover #2422](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2422) (28/12) |
| A114 | P1 | Mover | Resposta vazia do ML pode apagar a retenção e interromper a revisão | [Mover #1501](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1501) (23/12) |
| A115 | P2 | Mover | O último segundo da data final aparece só em parte | [Mover #2422](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2422) (28/12) |
| A116 | P2 | Mover | A coleta manual pode sobrescrever o trabalho da madrugada | [Mover #2422](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2422) (28/12) |
| A117 | P1 | Mover | O Plano de Compra pode enviar o produto errado ao Bling | [Mover #2097](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2097) (26/12) |
| A118 | P1 | Mover | Reinício esquece que o pedido de compra já foi criado | [Mover #2097](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2097) (26/12) |
| A119 | P1 | Mover | Trinta dias de vendas viram 31 no Plano de Compra | [Mover #2100](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2100) (26/12) |
| A120 | P1 | Mover | Risco de ruptura e margem unitária aparecem zerados sem margem conhecida | [Mover #2100](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2100) (26/12) |
| A121 | P2 | Mover | O único produto vendido some das curvas A e A+B | [Mover #2434](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2434) (29/12) |
| A122 | P2 | Mover | Pedido em trânsito sem situação ou quantidade desaparece da soma | [Mover #2434](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2434) (29/12) |
| A123 | P2 | Mover | Pedido repetido entre páginas dobra o que está a caminho | [Mover #2434](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2434) (29/12) |
| A124 | P2 | Mover | Dois SKUs que representam o mesmo produto podem consumir o mesmo saldo | [Mover #2434](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2434) (29/12) |
| A125 | P2 | Mover | Página lenta do histórico pode manter o Plano de Compra travado | [Mover #2434](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2434) (29/12) |
| A126 | P2 | Mover | O cartão mensal extrapola faturamento de histórico cortado | [Mover #2434](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2434) (29/12) |
| A127 | P1 | Mover | A compra pode ser criada por valor diferente do conferido | [Mover #2097](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2097) (26/12) |
| A128 | P2 | Mover | Reposição do histórico durante o cálculo pode duplicar a demanda | [Mover #2434](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2434) (29/12) |
| A129 | P2 | Mover | A empresa do plano pode divergir da empresa da reserva | [Mover #1317](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1317) (15/12) |
| A130 | P2 | Mover | Uma liberação atrasada cancela a revisão mais recente da rodada | [Mover #2436](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2436) (29/12) |
| A131 | P2 | Mover | Cortes propostos já financiam outras campanhas | [Mover #1317](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1317) (15/12) |
| A132 | P2 | Mover | A decisão informa ausência de expansão mesmo com aumento reservado | [Mover #2436](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2436) (29/12) |
| A133 | P2 | Mover | Uma proposta incompleta faz a carteira passar com exposição indefinida | [Mover #2436](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2436) (29/12) |
| A134 | P2 | Mover | Consumos e orçamentos de fora podem contradizer os totais da empresa | [Mover #2436](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2436) (29/12) |
| A135 | P2 | Mover | O livro aceita itens incompatíveis com o valor reservado | [Mover #2436](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2436) (29/12) |
| A136 | P2 | Mover | A atribuição de Ads deixa menos unidades do que pedidos nas vendas restantes | [Mover #2436](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2436) (29/12) |
| A137 | P2 | Mover | Data inexistente autoriza verba de lançamento | [Mover #2436](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2436) (29/12) |
| A138 | P2 | Mover | O cartão pode recomendar manter uma campanha cujo orçamento final caiu a zero | [Mover #1318](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1318) (15/12) |
| A139 | P2 | Mover | O limite de Ads pode reduzir o piso comercial da empresa | [Mover #2437](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2437) (29/12) |
| A140 | P2 | Mover | A verba de produto novo ignora o teste que já está em andamento | [Mover #2437](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2437) (29/12) |
| A141 | P2 | Mover | A empresa da ficha pode ser substituída pela empresa da rodada | [Mover #2437](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2437) (29/12) |
| A142 | P2 | Mover | Falha de margem em um produto interrompe o restante da carteira | [Mover #2437](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2437) (29/12) |
| A143 | P2 | Mover | A promoção pode recomendar um preço superior ao vigente e apresentar perda negativa | [Mover #2437](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2437) (29/12) |
| A144 | P2 | Mover | Um anúncio pausado recebe recomendação de participar de promoção | [Mover #1318](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1318) (15/12) |
| A145 | P2 | Mover | A gaiola de preço aceita margem sem valores | [Mover #2437](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2437) (29/12) |
| A146 | P2 | Mover | O diário considera legíveis mudanças sem data e pode subestimar o teto diário | [Mover #2437](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2437) (29/12) |
| A147 | P3 | Mover | Arredondar a variação antes da comparação deixa passar um centavo acima do teto | [Mover #2437](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2437) (29/12) |
| A148 | P2 | Mover | Fotos e pesos disparados à mão ficam fora da cota de fundo | [Mover #2442](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2442) (29/12) |
| A149 | P2 | Mover | A permissão pode vencer antes do envio ao Bling | [Mover #2442](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2442) (29/12) |
| A150 | P2 | Mover | Erros do fundo levam a primeira falha da operação direto à espera máxima | [Mover #2442](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2442) (29/12) |
| A151 | P2 | Mover | Uma data válida de nova tentativa vira espera curta | [Mover #2442](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2442) (29/12) |
| A152 | P2 | Mover | Falha ao salvar uma pausa fica invisível até o reinício | [Mover #2442](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2442) (29/12) |
| A153 | P3 | Mover | A consulta de cota mistura dois dias na virada | [Mover #2442](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2442) (29/12) |
| A154 | P1 | Mover | O deploy pode sair com uma operação HTTP ainda aberta | [Mover #2101](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2101) (26/12) |
| A155 | P2 | Mover | Parte das agendas pode disparar durante a parada | [Mover #2446](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2446) (29/12) |
| A156 | P1 | Mover | A retomada automática do Full pula a AMB ativa | [Mover #1404](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1404) (19/12) |
| A157 | P1 | Mover | Cancelar a retomada pode devolver sucesso e deixar a série pronta para recomeçar | [Mover #2101](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2101) (26/12) |
| A158 | P1 | Mover | A purga apaga uma etiqueta sem conseguir determinar a idade | [Mover #1829](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1829) (25/12) |
| A159 | P2 | Mover | A conferência pode perder a cópia destinada a reimpressão | [Mover #2446](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2446) (29/12) |
| A160 | P2 | Mover | A poda anuncia espaço liberado mesmo quando a remoção inteira falha | [Mover #1954](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1954) (26/12) |
| A161 | P2 | Mover | A madrugada pode concluir todas as etapas apesar das falhas informadas | [Mover #1954](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1954) (26/12) |
| A162 | P2 | Mover | O histórico da última noite pode desaparecer no reinício | [Mover #2446](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2446) (29/12) |
| A163 | P1 | Mover | A entrega de um pacote pode virar contestação pelo estorno de outro | [Mover #2373](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2373) (28/12) |
| A164 | P1 | Mover | Resposta ilegível confirma 120 dias sem cancelamentos | [Mover #1862](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1862) (25/12) |
| A165 | P1 | Mover | Erro temporário na leitura pode apagar o histórico de cancelamentos | [Mover #2092](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2092) (26/12) |
| A166 | P1 | Mover | Duas coletas de cancelados podem apagar o resultado uma da outra | [Mover #2092](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2092) (26/12) |
| A167 | P1 | Mover | Uma consulta de cancelamentos pendurada paralisa outras lojas e pode bloquear a próxima madrugada | [Mover #2092](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2092) (26/12) |
| A168 | P1 | Mover | Uma falha de leitura do saldo pode trocar o grão do cliente | [Mover #2338](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2338) (28/12) |
| A169 | P1 | Mover | Uma busca parcial pode fornecer produtos de outra família | [Mover #2338](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2338) (28/12) |
| A170 | P1 | Mover | A edição ignora pedidos duplicados do mesmo pacote | [Mover #2332](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2332) (28/12) |
| A171 | P1 | Mover | Repetir uma edição pode substituir um item já definido | [Mover #2332](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2332) (28/12) |
| A172 | P1 | Mover | A quantidade comprada pode virar um kit quando o ML falha | [Mover #2338](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2338) (28/12) |
| A173 | P2 | Mover | Linhas repetidas reutilizam o mesmo saldo de lixas | [Mover #2423](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2423) (28/12) |
| A174 | P1 | Mover | Ajuste de centavos muda o valor de um desconto percentual | [Mover #2332](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2332) (28/12) |
| A175 | P2 | Mover | O ajuste de parcelas aceita valor negativo | [Mover #2423](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2423) (28/12) |
| A176 | P1 | Mover | Uma diferença de um centavo passa pela conferência do carrinho | [Mover #2332](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2332) (28/12) |
| A177 | P1 | Mover | Falha ao conferir a edição dispara uma segunda escrita no pedido | [Mover #2332](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2332) (28/12) |
| A178 | P1 | Mover | NF sem identificação encerra a venda como processada | [Mover #2355](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2355) (28/12) |
| A179 | P2 | Mover | Uma falha de persistência permite repetir o mesmo aviso ao cliente | [Mover #2423](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2423) (28/12) |
| A180 | P2 | Mover | A escada deixa de ver a venda mais antiga após cem registros | [Mover #2423](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2423) (28/12) |
| A181 | P1 | Mover | Uma entrada repetida pode registrar a saída para almoço | [Mover #1351](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1351) (16/12) |
| A182 | P2 | Mover | O servidor repete inserções de ponto após resposta perdida | [Mover #1351](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1351) (16/12) |
| A183 | P1 | Mover | Sinalização incompleta oculta a batida sem criar solicitação | [Mover #1351](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1351) (16/12) |
| A184 | P1 | Mover | A aprovação pode ser encerrada sem aplicar a correção | [Mover #1351](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1351) (16/12) |
| A185 | P1 | Mover | Uma jornada parcial é debitada e marcada como completa | [Mover #1351](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1351) (16/12) |
| A186 | P1 | Mover | A troca de abono apaga o anterior antes de validar o novo | [Mover #1351](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1351) (16/12) |
| A187 | P1 | Mover | A ordem de leitura de abonos pode mudar o feriado trabalhado | [Mover #1351](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1351) (16/12) |
| A188 | P1 | Mover | Falha na edição diária pode perder o horário original | [Mover #1351](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1351) (16/12) |
| A189 | P1 | Mover | Editar a escala atual recalcula meses anteriores | [Mover #2112](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2112) (26/12) |
| A190 | P2 | Mover | O relatório mensal não detecta corte de linhas pelo banco | [Mover #2448](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2448) (29/12) |
| A195 | P1 | Expedição e Mover | R07 parcial. Um bipe novo ainda aberto libera o despacho da coleta recusada | [Expedição #44](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/44) (15/12) · [Mover #1344](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1344) (16/12) |
| A196 | P1 | Expedição | Dois aparelhos fecham o mesmo bipe em dois lotes | [Expedição #92](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/92) (28/12) |
| A197 | P1 | Expedição | Cancelar uma bipagem deixa uma janela de até um ciclo de sincronização | [Expedição #57](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/57) (19/12) |
| A198 | P1 | Expedição | R08. Lote recusado por cancelamento volta a despachar | [Expedição #45](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/45) (16/12) |
| A199 | P1 | Expedição | R09. A restauração deixa de avisar do cancelado retirado da lista | [Expedição #45](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/45) (15/12) |
| A200 | P1 | Expedição e Mover | R10. O pacote com problema sai do aviso fiscal | [Mover #1344](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1344) (16/12) |
| A201 | P2 | Expedição e Mover | R11. O lote de ontem decide a situação de hoje | [Expedição #45](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/45) (16/12) · [Mover #1344](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1344) (16/12) |
| A202 | P1 | Expedição | Uma entrega concluída volta a despachar se o pedido reabrir no mesmo dia | [Expedição #44](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/44) (15/12) |
| A203 | P2 | Expedição | R12. O aparelho antigo ainda apaga o novo bipe do mesmo minuto | [Expedição #56](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/56) (19/12) |
| A204 | P1 | Expedição | Reiniciar a tela perde o problema e manda o pacote retido para despacho | [Expedição #43](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/43) (15/12) |
| A205 | P1 | Expedição | Um trecho de rastreio ou de DANFE confirma o pedido errado | [Expedição #46](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/46) (16/12) |
| A206 | P1 | Expedição | O app cria códigos de bipe a partir de qualquer número longo do transporte | [Expedição #46](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/46) (16/12) |
| A207 | P1 | Expedição | Uma venda com dois volumes segue para despacho com um único bipe | [Expedição #46](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/46) (16/12) |
| A208 | P1 | Expedição | A leitura adiada entra em outra coleta | [Expedição #47](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/47) (16/12) |
| A209 | P1 | Expedição | A restauração substitui a lista de bipes feita logo após reabrir | [Expedição #47](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/47) (16/12) |
| A210 | P1 | Expedição | O X do cartão descarta a coleta sem o aviso usado na troca de cartão | [Expedição #47](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/47) (16/12) |
| A211 | P1 | Expedição | Na virada de dia a tela registra entrega sem pedido para despachar | [Expedição #47](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/47) (16/12) |
| A212 | P2 | Expedição | A escolha manual do Magalu pode deixar o pacote sem bipe e sem foto | [Expedição #66](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/66) (20/12) |
| A213 | P2 | Expedição | Interromper as fotos do veículo bloqueia a próxima coleta | [Expedição #67](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/67) (21/12) |
| A214 | P2 | Expedição | “Todos coletados” inclui pacotes com problema | [Expedição #68](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/68) (21/12) |
| A215 | P1 | Expedição | O servidor confirma pacotes e bipes que o disco rejeitou | [Expedição #58](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/58) (19/12) |
| A216 | P1 | Expedição | Um erro ao ler as retiradas desativa a proteção contra cópia antiga | [Expedição #59](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/59) (19/12) |
| A217 | P1 | Expedição | Recuperar uma versão anterior da fila pode reativar o despacho invalidado | [Expedição #44](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/44) (15/12) |
| A218 | P1 | Expedição | O aparelho dá por confiável uma resposta HTTP de erro | [Expedição #47](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/47) (16/12) |
| A219 | P1 | Expedição | Um download atrasado troca o estado mais recente e herda a hora dele | [Expedição #60](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/60) (19/12) |
| A220 | P1 | Expedição | O fechamento sem rede confirma a entrega antes de guardar o despacho | [Expedição #48](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/48) (16/12) |
| A221 | P1 | Expedição | Fotos obrigatórias não sobrevivem ao recarregamento antes do envio | [Expedição #50](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/50) (16/12) |
| A222 | P1 | Expedição | A segunda foto da mesma etiqueta pode substituir a primeira | [Expedição #50](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/50) (16/12) |
| A223 | P2 | Expedição | Uma queda prolongada do Supabase aumenta a memória do servidor sem limite de fotos | [Expedição #69](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/69) (21/12) |
| A224 | P1 | Expedição | A migração em massa muda pedidos sem validar a coleta | [Expedição #61](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/61) (19/12) |
| A225 | P2 | Expedição | A migração pula a página que mudou de posição e anuncia conclusão | [Expedição #61](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/61) (19/12) — a migração foi aposentada |
| A226 | P1 | Expedição | A busca por cartão aceita pedido fora de Verificado e para antes de atualizar a tela | [Expedição #62](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/62) (19/12) |
| A227 | P1 | Expedição | Resposta sem dados vira lista vazia confirmada e remove pendentes | [Expedição #63](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/63) (19/12) |
| A228 | P1 | Expedição | Lista realmente vazia conserva os IDs da busca anterior | [Expedição #64](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/64) (20/12) |
| A229 | P1 | Expedição | Um aparelho atrasado consegue remover um pacote que outro já coletou | [Expedição #44](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/44) (15/12) |
| A230 | P1 | Expedição | Dados antigos de NF e rastreio substituem a atualização do pedido | [Expedição #65](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/65) (20/12) |
| A231 | P2 | Expedição | Uma falha na consulta da NF pode ser guardada por duas horas como ausência | [Expedição #70](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/70) (21/12) |
| A232 | P2 | Expedição | Uma resposta de outro pedido pode liberar a mudança de situação | [Expedição #71](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/71) (21/12) |
| A233 | P2 | Expedição | Cada aparelho repete consultas de detalhes já carregados na hora do galpão | [Expedição #72](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/72) (21/12) |
| A234 | P2 | Expedição | O histórico coloca um bipe aberto dentro de um lote vazio | [Expedição #73](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/73) (21/12) |
| A235 | P2 | Expedição | O backup operacional perde os pedidos que acabaram de sair da lista | [Expedição #74](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/74) (21/12) |
| A237 | P1 | Mover e Shopee | A confirmação de um lote pode dar baixa nas notas do lote seguinte | [Shopee #38](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/38) (16/12) |
| A238 | P1 | Shopee | Busca curta substitui notas ainda pendentes | [Shopee #38](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/38) (16/12) |
| A239 | P1 | Mover e Shopee | Falha no disco é confirmada como importação registrada | [Shopee #38](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/38) (16/12) |
| A240 | P1 | Shopee | Um ZIP ilegível vira zero notas para a extensão | [Shopee #38](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/38) (16/12) |
| A241 | P1 | Shopee | A loja recebe XML de outro emitente no lote de saída | [Shopee #54](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/54) (28/12) |
| A242 | P2 | Shopee | Dois XMLs de mesmo nome viram um só no pacote | [Shopee #59](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/59) (28/12) |
| A243 | P2 | Shopee | O limite de cinco mil registros recria pendências antigas | [Shopee #59](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/59) (28/12) |
| A244 | P2 | Mover e Shopee | O lote pode ultrapassar o limite que a extensão aceita | [Shopee #59](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/59) (28/12) |
| A245 | P1 | Shopee | A instrução de recuperação manda desligar um campo obrigatório desde outubro | [Shopee #54](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/54) (28/12) |
| A246 | P1 | Mover e Shopee | Falhas de geração, consulta ou download aparecem como rodada limpa | [Shopee #38](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/38) (16/12) |
| A247 | P1 | Shopee | Raio-X declara que a nota está fora do Bling sem receber uma lista | [Shopee #54](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/54) (28/12) |
| A248 | P2 | Shopee | A consulta por pedido esconde a segunda nota vinculada | [Shopee #60](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/60) (28/12) |
| A249 | P2 | Shopee | Falha de leitura pode apagar o histórico de vínculos ao gravar uma nota nova | [Shopee #60](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/60) (28/12) |
| A250 | P1 | Mover e Shopee | Resposta desconhecida do importador libera a baixa do ZIP inteiro | [Shopee #57](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/57) (28/12) · [Mover #2396](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2396) (28/12) |
| A251 | P1 | Mover e Shopee | Nova loja Full herda a loja e a unidade da AMB na extensão | [Mover #2396](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2396) (28/12) |
| A252 | P1 | Shopee | HTTP 503 pode registrar sucesso no envio da nota e na organização do envio | [Shopee #37](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/37) (15/12) |
| A253 | P1 | Shopee | A checagem de prontidão libera o envio quando a consulta falha | [Shopee #37](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/37) (15/12) |
| A254 | P1 | Shopee | Cancelamento durante a validação da NF vira sucesso ou libera organização | [Shopee #37](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/37) (15/12) |
| A255 | P1 | Shopee | Só o primeiro pacote decide a conclusão e recebe etiqueta | [Shopee #40](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/40) (17/12) |
| A256 | P1 | Shopee | A NF de um pedido Full com vínculo no Bling segue o fluxo de envio próprio | [Shopee #56](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/56) (28/12) |
| A257 | P1 | Shopee | Texto de duplicidade é aceito como prova de que a nota certa está no pedido | [Shopee #56](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/56) (28/12) |
| A258 | P1 | Shopee e Mover | Mesmo número de loja em dois pedidos do Bling seleciona o primeiro sem conferência | [Shopee #41](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/41) (17/12) |
| A259 | P1 | Shopee | XML divergente dos dados da NF é encaminhado à Shopee | [Shopee #56](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/56) (28/12) |
| A260 | P2 | Shopee | Etiqueta interrompida é entregue ao checkout como documento válido | [Shopee #39](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/39) (16/12) |
| A261 | P2 | Shopee | Busca do Bling interrompida no teto vira pedido inexistente | [Shopee #64](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/64) (28/12) |
| A262 | P2 | Shopee | Pedido antigo que se torna pronto sai da recuperação automática | [Shopee #64](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/64) (28/12) |
| A263 | P2 | Shopee | Observação do vendedor pode ser substituída se o campo faltar no detalhe | [Shopee #63](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/63) (28/12) |
| A264 | P1 | Shopee e Mover | A margem pode receber o repasse de outra venda | [Shopee #43](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/43) (18/12) |
| A265 | P1 | Shopee e Mover | Lista incompleta de vendas chega como completa, com valores inventados | [Mover #1382](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1382) (17/12) · [Shopee #44](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/44) (18/12) |
| A266 | P1 | Shopee e Mover | Varredura de cancelados pode encerrar sem cobrir a janela | [Mover #1384](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1384) (18/12) · [Shopee #45](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/45) (18/12) |
| A267 | P1 | Shopee e Devoluções | Consulta recusada vira pedido inexistente ou retorno ainda em trânsito | [Shopee #49](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/49) (23/12) · [Devoluções #712](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/712) (23/12) |
| A268 | P1 | Shopee | Um índice parcial substitui o índice de rastreio válido | [Shopee #55](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/55) (28/12) |
| A269 | P2 | Shopee | Índice de insucesso usa outra data e outro teto para os mesmos cancelamentos | [Shopee #63](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/63) (28/12) |
| A270 | P2 | Shopee | Consulta curta serve de resposta para pesquisa de 120 dias | [Shopee #63](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/63) (28/12) |
| A271 | P2 | Shopee | A consulta individual ignora a segunda página e a lista coletiva também pode ser cortada | [Shopee #63](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/63) (28/12) |
| A272 | P1 | Shopee | O detalhe ignora a devolução escolhida quando a venda tem mais de uma | [Shopee #53](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/53) (28/12) |
| A273 | P1 | Shopee | Falha de entrega pode virar a data física de chegada ao estoque | [Shopee #53](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/53) (28/12) |
| A274 | P2 | Shopee e Mover | A devolução seleciona o SKU pai mesmo com variação identificada | [Shopee #63](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/63) (28/12) |
| A275 | P1 | Shopee | Uma loja lenta segura o cron e as operações manuais das três | [Shopee #58](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/58) (28/12) |
| A276 | P2 | Shopee | O ciclo sem acesso aos pedidos prontos declara zero erros | [Shopee #61](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/61) (28/12) |
| A277 | P1 | Shopee | A espera local permite rajadas e ignora o prazo do Bling | [Shopee #58](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/58) (28/12) |
| A278 | P2 | Shopee | A deduplicação do Supabase ignora a empresa | [Shopee #61](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/61) (28/12) |
| A279 | P2 | Shopee | Reinício perde a fila de correção de notas já postadas | [Shopee #65](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/65) (28/12) |
| A280 | P2 | Shopee | Escritas podem ser repetidas automaticamente após perda de resposta | [Shopee #42](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/42) (17/12) |
| A281 | P2 | Shopee | Duas rotinas podem renovar a mesma conta em paralelo e perder continuidade | [Shopee #61](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/61) (28/12) |
| A282 | P2 | Shopee | O teste da rota de devoluções pode passar com a rota real quebrada | [Shopee #62](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/62) (28/12) |
| A283 | P2 | Shopee | Os testes do aviso de CNPJ exercitam cópias da decisão | [Shopee #62](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/62) (28/12) |
| A284 | P2 | Shopee | O verificador pode aprovar sem executar o analisador de variáveis | [Shopee #62](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/62) (28/12) |
| A285 | P2 | Shopee | O modo de testes ainda inicia a atualização de rastreios | [Shopee #62](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/62) (28/12) |
| A286 | P1 | Devoluções | A quantidade corrigida pelo administrador é ignorada ao recuperar uma peça | [Devoluções #672](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/672) (17/12) |
| A287 | P1 | Devoluções | Uma falha incerta repete a entrada de estoque como se fosse limite de cota | [Devoluções #672](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/672) (16/12) |
| A288 | P1 | Devoluções | Falha na busca de SKU numérico desvia a recuperação para outro produto | [Devoluções #672](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/672) (17/12) |
| A289 | P1 | Devoluções | Duas solicitações para a mesma recuperação podem gerar duas entradas | [Devoluções #673](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/673) (17/12) |
| A290 | P1 | Devoluções | Recuperar parte de uma ficha encerra todas as unidades dela | [Devoluções #695](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/695) (22/12) |
| A291 | P1 | Devoluções | O conserto pode terminar sem registrar de onde veio a peça | [Devoluções #694](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/694) (22/12) |
| A292 | P1 | Devoluções | A consulta de doadores nunca preenche o bloco de conserto na AMB e na Girassol | [Devoluções #692](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/692) (22/12) |
| A293 | P2 | Devoluções | Uma consulta atrasada pode substituir o doador do pacote atual | [Devoluções #693](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/693) (22/12) |
| A294 | P1 | Devoluções | O FULL pode vincular automaticamente uma NF cujo XML indica outra venda | [Devoluções #696](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/696) (22/12) |
| A295 | P1 | Devoluções | Busca FULL incompleta ainda aceita candidata fraca ou declara ausência | [Devoluções #696](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/696) (22/12) |
| A296 | P1 | Devoluções | O gerador perde a chave da venda no recurso à busca por número | [Devoluções #697](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/697) (22/12) |
| A297 | P1 | Devoluções | A mesma NF pode comandar dois lançamentos de estoque em cartões irmãos | [Devoluções #699](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/699) (22/12) |
| A298 | P1 | Devoluções | Registro tardio pode apagar um vínculo mais recente ou confirmar um cartão ausente | [Devoluções #698](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/698) (22/12) |
| A299 | P2 | Devoluções | A esteira declara o cartão concluído quando o servidor recusou a baixa | [Devoluções #714](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/714) (23/12) |
| A300 | P2 | Devoluções | A busca de reparo da GOOD descarta a nota que o próprio cliente encontrou | [Devoluções #715](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/715) (23/12) |
| A301 | P1 | Devoluções | Uma caixa dividida é anunciada como duas caixas recebidas | [Devoluções #683](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/683) (19/12) |
| A302 | P1 | Devoluções | Dois produtos com defeito viram uma ficha e uma etiqueta do primeiro SKU | [Devoluções #676](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/676) (17/12) |
| A303 | P1 | Devoluções | Concluir na AMB e Girassol faz o defeito desaparecer da consulta e do indicador | [Devoluções #685](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/685) (19/12) |
| A304 | P1 | Devoluções | A resposta perdida pode duplicar a divisão ou confirmar uma divisão diferente | [Devoluções #700](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/700) (22/12) |
| A305 | P1 | Devoluções | A disponibilidade da divisão chega depois do envio | [Devoluções #701](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/701) (22/12) |
| A306 | P1 | Devoluções | A aprovação sem bipagem pode liberar a NF inteira com recebimento desconhecido | [Devoluções #702](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/702) (22/12) |
| A307 | P1 | Devoluções | Um EAN compartilhado aceita o primeiro SKU da nota | [Devoluções #677](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/677) (17/12) |
| A308 | P1 | Devoluções | O contrato de guarda ainda não permite reconciliar quatro destinos e quantidade recebida | [Devoluções #707](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/707) (23/12) · [Mover #1488](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1488) (23/12) |
| A309 | P1 | Devoluções | O painel da fábrica mostra fila vazia quando o Supabase falha | [Devoluções #675](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/675) (17/12) |
| A310 | P1 | Devoluções | Pendências antigas desaparecem da fila fiscal e do vínculo automático | [Devoluções #703](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/703) (22/12) · [Devoluções #704](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/704) (22/12) |
| A311 | P2 | Devoluções | A GOOD pode contar uma caixa capturada por outra empresa | [Devoluções #716](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/716) (23/12) |
| A312 | P1 | Devoluções | O relatório reclassifica uma devolução com defeito ao filtrar por aprovadas | [Devoluções #705](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/705) (22/12) |
| A313 | P1 | Devoluções | Filtro por produto perde o segundo SKU e a planilha atribui o total ao primeiro | [Devoluções #706](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/706) (23/12) |
| A314 | P2 | Devoluções | Um novo registro entre páginas repete quantidade e valor | [Devoluções #717](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/717) (23/12) |
| A315 | P2 | Devoluções | Devolução de canal desconhecido entra na conta do Mercado Livre | [Devoluções #718](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/718) (23/12) |
| A316 | P2 | Devoluções | A planilha pode exibir dia diferente do intervalo de São Paulo | [Devoluções #719](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/719) (23/12) |
| A317 | P1 | Devoluções | Estorno sem retorno aumenta a contagem de peças aprovadas | [Devoluções #708](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/708) (23/12) |
| A318 | P2 | Devoluções | O vigia de FULL no navegador não reconhece os botões que procura | [Devoluções #720](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/720) (23/12) |
| A319 | P2 | Devoluções | A divergência de uma nota com vários produtos aponta sempre para a primeira linha esperada | [Devoluções #721](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/721) (23/12) |
| A320 | P1 | Devoluções | A ficha da GOOD usa identificadores incompatíveis com as tabelas de apoio | [Devoluções #710](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/710) (23/12) |
| A321 | P1 | Devoluções | O registro de estorno sem retorno da GOOD omite um campo obrigatório | [Devoluções #709](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/709) (23/12) |
| A322 | P2 | Devoluções e Mover | A quarta empresa ainda exige editar dois códigos e conferir contratos manualmente | [Devoluções #723](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/723) (24/12), [Devoluções #728](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/728) (24/12) — a ficha do Devoluções sai do contrato; a entrada da Toolbox, de `node scripts/empresa.js toolbox` ([#1737](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1737), 24/12); as Respostas Rápidas e o Frágil atendem a empresa pelo contrato (25/12) |
| A323 | P2 | Devoluções | Os testes de paridade aceitam contratos incompatíveis entre a GOOD e a fábrica | [Devoluções #722](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/722) (23/12) |
| A324 | P1 | Mover e Devoluções | A Toolbox remove um registro pendente mesmo quando a empresa informa falha | [Mover #1500](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1500) (23/12) |
| A325 | P1 | Mover | A fila da extensão descarta vínculos fiscais ainda pendentes | [Devoluções #711](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/711) (23/12) · [Mover #1500](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1500) (23/12) |
| A327 | P2 | Devoluções | Atualizar a lista durante a consulta repete a leitura de uma retirada já resolvida | [Devoluções #684](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/684) (19/12) |
| A328 | P1 | Mover e Devoluções | O cadastro em preparação pode impedir a próxima inicialização do Mover | [Devoluções #681](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/681) (19/12) · [Mover #1402](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1402) (19/12) |
| A329 | P2 | Devoluções e Mover | O gerador aceita como nova empresa um apelido reservado por outra | [Devoluções #681](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/681) (19/12) |
| A330 | P2 | Mover | A coleta diária de cancelados pode pular a empresa recém-montada ou repetir AMB | [Mover #1404](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1404) (19/12) |
| A331 | P2 | Mover | A capacidade de checkout declara um caminho que o embarque fiscal não instala | [Mover #1410](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1410) (19/12) |
| A332 | P2 | Mover | O painel exige um segundo cadastro mesmo com capacidades no contrato | [Mover #1406](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1406) (19/12) |
| A333 | P2 | Mover e Devoluções | O embarque do histórico exige pasta de integração e canal inaplicável | [Mover #1408](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1408) (19/12) |
| A334 | P3 | Mover | Duas empresas adicionais recebem o mesmo minuto de emissão | [Mover #1405](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1405) (19/12) |
| A335 | P2 | Mover | O painel fiscal de embarque mostra sempre as três empresas históricas | [Mover #1404](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1404) (19/12) |
| A336 | P2 | Shopee | Habilitar Full na loja Shopee ainda pode deixá-la fora da coleta | [Shopee #48](https://github.com/dimarquesmachado-sys/ambtotal-shopee-nf-sync-x-bling/pull/48) (19/12) |
| A337 | P2 | Expedição | Uma segunda Expedição exigiria separar mapas, filas e leituras | [Expedição #55](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/55) (19/12) |
| A338 | P2 | Mover | A sincronização de imagens repete o processamento para AMB e GOOD | [Mover #1405](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/1405) (19/12), [Mover #2367](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2367) (28/12: a GOOD pelo módulo único), [Mover #2372](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2372) (28/12: a AMB) |
| A339 | P3 | Devoluções | A verificação contra cópias ainda tolera pares que já desapareceram | [Devoluções #682](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/682) (19/12) |
| A340 | P2 | Mover | O teste das 600 listas oscila com a carga da máquina | [Mover #2414](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2414) (28/12) |
| A341 | P2 | Mover | O executor perde o motivo da falha | [Mover #2414](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2414) (28/12) |
| A342 | P2 | Mover | O verificador central não compila todos os scripts de tela na etapa de HTML | [Mover #2414](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2414) (28/12) |
| A345 | P3 | Mover | O lint da ferramenta de rotas deixa uma supressão sem efeito | [Mover #2414](https://github.com/dimarquesmachado-sys/Mover-Pedidos-Aguardando-x-Atendido/pull/2414) (28/12) |
| A346 | P2 | Expedição | O teste espera em dez segundos uma retirada que o código deixa para a próxima rodada | [Expedição #53](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/53) (19/12) |
| A347 | P2 | Expedição | O teste em dois navegadores leva um pacote de um cenário ao seguinte | [Expedição #53](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/53) (18/12) |
| A348 | P3 | Expedição | O exercício em navegador depende de uma ferramenta que a instalação comum não traz | [Expedição #53](https://github.com/dimarquesmachado-sys/GIRASSOL-Checkout-Coleta-Transportadora-Status-Bling/pull/53) (19/12) |
| A349 | P2 | Devoluções | Um teste de cruzamento continua verde quando o servidor omite NFs em trânsito | [Devoluções #724](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/724) (24/12) |
| A350 | P2 | Devoluções | A classificação dos motivos continua duplicada entre GOOD e a fábrica | [Devoluções #725](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/725) (24/12) |
| A351 | P2 | Devoluções | O verificador das telas usa lista fixa e só reconhece uma forma de script | [Devoluções #726](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/726) (24/12) |
| A352 | P2 | Devoluções | Um teste sem término pode impedir todo o restante da verificação | [Devoluções #726](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/726) (24/12) |
| A353 | P2 | Devoluções | A GOOD ainda concentra 9.665 linhas de servidor em um arquivo | [Devoluções #724](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/724) (24/12), [Devoluções #725](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/725) (24/12) — **parcial**: saíram do `server.js` dois cálculos puros (o cruzamento da espreita e o motivo da devolução); o resto é a H-08 do roteiro do Devoluções, junto da fusão |
| A354 | P2 | Mover e Devoluções | Os documentos ainda permitem identificar duas tarefas pelo mesmo código (R31) | [Devoluções #727](https://github.com/dimarquesmachado-sys/GOOD-Devolucoes-x-Marketplaces-x-NFsBLING/pull/727) (24/12) |
