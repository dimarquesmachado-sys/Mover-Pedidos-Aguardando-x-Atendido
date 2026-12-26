# Otimização do GitHub Actions — o plano, os aceites e as medições

> Pedido do dono em 25/12/2026: *"Quero que documente o plano de otimização, os critérios de aceite, as medições anteriores e
> posteriores e as economias reais de cada etapa, para que possamos acompanhar a evolução sem perder o contexto entre conversas."*
> Quem retomar esta frente lê AQUI primeiro. Origem: a auditoria do Claude de 25/12 e a segunda avaliação, independente, do Codex.
> O estado e a economia real mudam aqui, no PR da etapa seguinte.

Legenda: ⬜ a fazer · 🔄 PR aberto · ✅ na main · 👤 decisão ou ação do dono

## O que o dono decidiu (25/12/2026)

- Continuar no GitHub Actions hospedado pelo GitHub. Sem servidor próprio, computador 24 h ou outra plataforma.
- O robô `auto-merge-codex.yml` fica desligado no começo: a conversa responsável pelo PR trata os apontamentos do Codex.
- Ficam inteiros: a revisão automática do Codex, os testes (segurança, integridade, regressão) e o merge só do dono, à mão.
- **Meta futura**: até US$ 20 por mês além da franquia do GitHub Pro (US$ 18). Por enquanto o orçamento adicional segue em US$ 0.
- Ninguém mexe ainda em: plano, faturamento, configurações das contas, visibilidade dos repositórios, Render e Supabase.
- *"Não enfraqueça nenhum teste apenas para atingir economia."*
- Branch em dia na hora do merge — sem atualizar todos os PRs abertos a cada merge.

## Antes: 25/11 a 25/12/2026

Jobs medidos pela API, cada um arredondado pra cima no minuto, a US$ 0,006 (Linux padrão). Os repositórios são públicos: nada disto
foi cobrado; é o que custaria se fossem privados. Conferência: a conta de dezembro deu US$ 226,05 e o painel do GitHub, US$ 225,46.

| Workflow | Jobs | Mediana | Minutos | US$ |
|---|---|---|---|---|
| Mover `verifica` (PR) | 1.516 | 7min17 | 12.903 | 77,42 |
| Mover `verifica` (depois do merge) | 679 | 7min22 | 5.888 | 35,33 |
| Mover `auto-merge-codex` | 571 | 18min11 | 9.921 | 59,53 |
| Mover `orfaos` | 2.186 | 24 s | 2.198 | 13,19 |
| Mover `destrava-pr` | 2.195 | 4 s | 2.197 | 13,18 |
| Mover `ai-pr-checks` | 1.507 | 36 s | 1.510 | 9,06 |
| Mover `mutacoes` | 4 | 114 min | 398 | 2,39 |
| Mover `claude` | 0 (cerca de 3.000 disparos, todos pulados) | — | 0 | 0 |
| Devoluções `ai-pr-checks` | 142 | 20min14 | 2.889 | 17,33 |
| Devoluções `auto-merge-codex` | 46 | 16min16 | 702 | 4,21 |
| Devoluções `destrava-pr` | 206 | 6 s | 206 | 1,24 |
| Expedição `testes` | 71 | 8min31 | 659 | 3,95 |
| Expedição `auto-merge-codex` | 70 | 14 s | 364 | 2,18 |
| Expedição `destrava-pr` | 110 | 3 s | 110 | 0,66 |
| **Total** | **9.303** | | **39.945** | **239,67** |

- O volume muda muito: no ritmo de 15 a 25/12 o mês daria US$ 369; no de 22 a 25/12, US$ 653. Por isso o depois se compara também
  por **PR** (686 PRs do Mover no período, US$ 0,31 cada, 2,2 rodadas de CI por PR), não só pelo total do mês.
- `verifica` ficou vermelho 38 vezes. Nove foram HTTP 503 ao baixar o contrato do Devoluções; dez voltaram a verde no mesmo commit.
- Dos 679 merges, 444 deixaram na main a mesma árvore testada no PR; em 235 a main tinha andado. O Codex conferiu o caso do #1851:
  703 testes antes do merge, 707 depois. **A verificação depois do merge fica.**
- Pela API, a main não tem check obrigatório nos quatro repositórios (`required_status_checks` vazio). Sem check obrigatório, a regra
  de branch em dia não é imposta pelo GitHub: é a pendência 👤 P2-11 do `docs/NORTE-2026-11.md`.

### Como medir de novo

1. `GET /repos/{dono}/{repo}/actions/runs?created=INICIO..FIM&per_page=100`, em janelas de até meio dia (a busca para em 1.000).
2. Pra cada `head_sha` com execução não pulada: `GET /repos/{dono}/{repo}/commits/{sha}/check-runs?filter=all&per_page=100` (paginado),
   só os do app `github-actions`; o número da execução está no `details_url`.
3. Minutos do job = `ceil((completed_at − started_at) / 60)`, no mínimo 1. Job pulado não conta. Reexecução conta.
4. Dizer o período, o número de PRs e o preço do runner. Sem dado não é zero.

## As etapas (um PR por etapa, nesta ordem)

A economia esperada é a de cada etapa sozinha, sobre os 30 dias acima — elas se sobrepõem, não somar.

| # | Etapa | Repositório | Esperada (US$/mês) | Real | Estado |
|---|---|---|---|---|---|
| 1 | Retirar `destrava-pr.yml` e `claude.yml` | Mover | 13,18 | — | ✅ #1872 |
| 2 | Desligar o robô `auto-merge-codex.yml` | Mover | 59,53 | — | ✅ #1878 |
| 3 | Paridade do contrato entre repositórios privados | Mover | 0 (bloqueia a privatização) | — | 🔄 parte 1 ✅ #1939 (tenta de novo no 503); parte 2, a credencial: Codex aprovou com ajustes em 26/12, workflow em PR; falta 👤 configurar no GitHub antes do merge |
| 4 | Testes sensíveis a tempo, porta, arquivo e processo filho | Mover | menos rodadas repetidas | — | ✅ #1884 (portas), #1895 (relógio), #1898 (processo filho) |
| 5 | `VERIFICA_PARALELO=6` só no CI | Mover | parte dos 57 das etapas 5 e 6 | — | ✅ #1929 |
| 6 | Sintaxe num processo só | Mover | parte dos 57 das etapas 5 e 6 | — | ✅ #1933 |
| 7 | Um job por PR | Mover | 17 | — | ✅ #1948 |
| 8 | Esperas reais viram relógio simulado | Mover | medir | — | ✅ #1973 |
| 9 | Piloto do `ubuntu-slim` | Mover | nenhuma | 0 | ❌ reprovado: sai mais caro e reprova à toa |
| 10 | Bateria em paralelo; robô desligado | Devoluções | 11 | — | ✅ Devoluções #734, #735, #736 |
| 11 | Retirar o `destrava-pr`; robô desligado; bateria em paralelo | Expedição | 2,50 | — | ✅ Expedição #80, #81 |
| 12 | `mutacoes` em paralelo, com prazo | Mover | nenhuma: é pra terminar | — | ✅ |
| 13 | Reaproveitar o resultado depois do merge | Mover | até 27 hoje, menos depois da 9 | — | ⬜ só com nova avaliação do Codex |

### Aceite de cada etapa

**1. Retirar `destrava-pr.yml` e `claude.yml`.** O `destrava-pr` terminava verde sem funcionar: no push da main o log diz
`fatal: not a git repository` (sem checkout e sem `GH_REPO`), e a consulta que falha podia deixar resolver conversa sem prova. O
`claude.yml` só respondia a `@claude`, que ninguém usa: a última execução com sucesso foi em 22/08/2026.
Aceite: nenhum código, teste ou documento depende dos dois; `verifica`, `orfaos` e `ai-pr-checks` seguem rodando no PR e o Codex segue
revisando; depois do merge, nenhuma execução nova dos dois em PR ou push. Quem resolve conversa é a conversa do PR, depois da
revisão do último push (já é a regra do `CLAUDE.md`).

**2. Desligar o robô.** Em 30 dias, 466 das 571 execuções no Mover terminaram sem commit (7.798 min); 105 commitaram.
Aceite: comentário do Codex não inicia mais job; o Codex segue revisando a cada push; dá pra religar revertendo o PR.

**3. Paridade do contrato.** Hoje `scripts/teste-contrato-paridade-remota.js` baixa o arquivo sem credencial: privado, vira 404 e todo
PR do Mover fica vermelho. Aceite: credencial só de leitura e só do necessário, fora do alcance dos scripts do PR; idêntico passa,
divergente falha; falha de autenticação ou de rede nunca vira verde. **Tem que estar na main antes de privatizar.**

*Parte 1 (#1939):* só o INCONCLUSIVO (5xx, 429, rede, tempo, corpo cortado) tenta de novo, 3, 10 e 20 s depois; sem conferir, continua
vermelho. DIVERGENTE e AUSENTE valem na hora. Motivo: em 26/12 o 503 reprovou duas rodadas com todos os testes verdes (a da main às
01:59Z e a do PR #1940 às 02:15Z), as duas antes de ela entrar.

*Parte 2 — a credencial (parecer do Codex de 26/12: aprovado com ajustes).* 🔄
- Workflow próprio, `paridade-contrato.yml`: em cada PR (`pull_request_target`), em cada push na main e uma vez por dia. Roda **o código da
  main**, nunca o do PR; o contrato do PR é lido pela API, como dado, **no último commit do PR** (neste evento o `GITHUB_SHA` é o da main:
  usá-lo compararia a main com ela mesma). `scripts/paridade-contrato-ci.js` confere e diz os dois commits comparados.
- Credencial: token só de leitura (Contents) e só do Devoluções, no environment `paridade-contrato`, liberado só pra `main`, entregue só ao
  passo que lê. O environment **não** prende o segredo a um workflow: outro que rode na main poderia pedi-lo. Por isso o teste reprova se
  outro workflow o citar, e mudança em `.github/workflows/` pede leitura atenta.
- Vermelho na hora: 401, 403 sem permissão, 404, 410, redirecionamento, corpo vazio ou torto, tamanho ou identificador do Git que não bate,
  divergência de um byte (inclusive fim de linha), credencial ausente. Tenta de novo (3, 10 e 20 s, no máximo 2 min): 5xx, 429, 403 por
  limite, rede, demora, corpo cortado; sem conferir, vermelho. Os dois lados são validados antes de comparar: dois defeitos iguais não passam.
- O Devoluções pode mudar o contrato sozinho, com o PR do Mover já verde. Quem pega: o push na main (a cada merge) e a rodada diária.
  Fica de fora o intervalo entre um e outro.

*Ordem de entrada:*
1. 👤 **Antes do merge**: environment, token e a liberação do evento (abaixo). Sem isso, todo PR do Mover ganha um vermelho.
2. O workflow entra e **convive** com a verificação antiga, que segue no `verifica.js`.
3. Prova em PRs de verdade (que não vão pra main): divergente fica vermelho; push novo é avaliado de novo; o verde velho não vale pro commit
   novo; o push na main confere. A falta da credencial está provada no teste.
4. 👤 `paridade-contrato` vira verificação obrigatória na proteção da main; prova de que a divergência impede o merge.
5. Só então a consulta antiga sai do `verifica.js`, e a máquina sem credencial passa a dizer INCONCLUSIVA. Cai junto o defeito que o Codex
   achou nela: um 401 seguido de 200 ainda pode dar verde. O teste do contrato com o registro local continua sempre obrigatório.

*O que o dono faz na tela do GitHub (o valor do token nunca passa por conversa nem repositório):*
- Token *fine-grained*: dono `dimarquesmachado-sys`; *Only select repositories* → só o Devoluções; *Contents: Read-only* (o *Metadata* vem
  junto); mais nada; 90 dias.
- No Mover, *Settings → Environments*: `paridade-contrato`; *Deployment branches and tags* → *Selected branches and tags* → só `main` (não usar
  *Protected branches only*); segredo `PARIDADE_DEVOLUCOES_TOKEN`.
- No Mover, *Settings → Actions → Policies*: política nova, **só pro arquivo** `.github/workflows/paridade-contrato.yml`, permitindo os eventos
  `pull_request_target`, `push` e `schedule`. ⚠️ A lista é do que é PERMITIDO: evento fora dela é bloqueado. Uma política do repositório inteiro
  só com `pull_request_target` pararia o `verifica` e a prova da semana. Desde 02/12/2026 o GitHub bloqueia esse evento em repositório público
  sem política própria; em repositório privado o bloqueio não existe.

*Renovação:* responsável, o dono. O GitHub informa o vencimento a cada consulta: faltando menos de 15 dias, os PRs avisam e a rodada diária
fica vermelha. Trocar = gerar outro token igual, substituir o segredo no environment, ver uma rodada verde e revogar o velho.
Vencimento atual: a preencher quando o token existir.

*Antes de privatizar, conferir um a um:* a credencial do Render em cada um dos quatro serviços; o Codex e as conversas do Claude nos quatro
privados; o quadro (`scripts/quadro.js` lê os PRs dos quatro e escreve issues no Mover). Privatizar um repositório de cada vez.

**4. Testes sensíveis.** Começar pelos que ficaram vermelhos mais de uma vez no período: `galpao-separacao`, `ml-devolucoes-por-item`,
`situacao-chave-toolbox`, `encerramento-entrega`, `nf-travada-ja-foi`, `respostas-boot-sem-disco`, `checkout-atualizar-rota`,
`chat-analise-nas-tres`, `portao-sessao`, `rotas-operacao-respondem`, `auth-caminhos-reais`. Procurar portas coincidentes, arquivo
compartilhado, prazo curto e processo filho que fica vivo. Aceite: a causa dita em cada um e a mutação dele ainda pega.

- **Parte 1 — portas.** Sete testes sorteavam a porta, seis deles entre 39000 e 40900 (dentro da faixa que o Linux dá sozinho, 32768 a
  60999). O log do CI mostra `EADDRINUSE` no `respostas-boot-sem-disco`. Agora a porta vem de `scripts/_porta-de-teste.js` e o
  `scripts/teste-porta-de-teste.js` acusa quem voltar a sortear.
- **Parte 2 — relógio.** Reproduzidos de propósito, um a um: `ml-devolucoes-por-item` caía quando duas coletas ficavam no mesmo milissegundo
  (o rodízio é pela hora); `nf-travada-ja-foi` e `encerramento-entrega`, com um engasgo de 450 ms na máquina. Os prazos passaram ao relógio
  simulado e são conferidos exatos (antes, "menos que tanto"). O código de produção não mudou.
- **Parte 3 — processo filho.** Dos 34 testes que abrem outro processo, nenhum deixa um vivo ao terminar; o furo era o teste parado nos 2 min
  (ou a bateria interrompida), que deixava o servidor rodando. Agora sai tudo o que o teste abriu, em qualquer nível, pela marca do ambiente.
- **Descartado:** os arquivos fixos em `/tmp` citados por mais de um teste nunca chegam a ser gravados.
- `auth-caminhos-reais`, `chat-analise-nas-tres`, `portao-sessao` e `rotas-operacao-respondem` só caíram juntos, em dois pushes seguidos de
  04/12, à 0h23 de Brasília: era a virada do dia na sessão, já consertada em 04/12 (`scripts/teste-sessao-a-qualquer-hora.js`).

**5. Paralelismo só no CI.** O padrão local continua 2 e os testes desse comportamento não mudam. Medido em máquina local de 2
núcleos (701 testes): 430 s com 2, 246 s com 4, 196 a 200 s com 6, 179 s com 8. Aceite: tudo o que a versão descobre é executado (o
número acompanha a versão, não é fixo), dez rodadas seguidas verdes no CI e nenhum processo filho sobrando.
Antes de abrir o PR: dez rodadas seguidas com 6, em máquina local de 2 núcleos, todas verdes, 719 de 719 testes, 175 a 190 s cada. O
`verifica.js` agora diz "executados: N de N" e falha se não rodar tudo o que achou. As dez do CI se contam depois do merge.
Primeira no CI (o próprio #1929): o job levou 3min20, 721 de 721 testes; antes a mediana era 7min17.
As dez do CI: treze seguidas verdes, de 26/12 02:21Z a 02:41Z. Antes delas houve dois vermelhos com seis de cada vez (01:59Z e 02:15Z), os
dois só pelo HTTP 503 do contrato, com 722 de 722 e 725 de 725 testes executados e nenhum teste vermelho.

**6. Sintaxe num processo só.** Separada da 5. Aceite: o mesmo veredito do `node --check` em CommonJS, módulos ES, hashbang e arquivos
inválidos, provado por teste.
Como ficou: `scripts/_sintaxe-js.js` compila cada arquivo como o Node compila um CommonJS, e isso só **aprova**. O que não compila, o que está
em pasta `"type": "module"` e qualquer dúvida vão pro `node --check` de verdade: quem reprova continua sendo ele, com o erro dele. Medido:
1.449 arquivos em 0,7 s (eram 26 s no CI). O `scripts/teste-sintaxe-js.js` compara os dois em 123 casos e em 80 arquivos estragados.
*Visto no caminho, sem mudar nada:* num `.js` sem `type`, o próprio `node --check` aprova um arquivo quebrado se ele tiver `import` ou
`export` (`import fs from 'fs'; const a=;`). Não há arquivo assim no repositório hoje: os 1.449 compilam como CommonJS.

**7. Um job por PR.** Aceite: seguem todas as verificações de hoje — dependências, sintaxe, JavaScript dos painéis, órfãos e a prova
deles, boot real, rotas de status, controles negativos de autenticação, bateria e `VERIFICA_EXIGE_CONCLUSIVO=1`; um erro plantado de cada
tipo é pego; limite de tempo; cancela rodada velha só em PR, nunca na main. `scripts/teste-paridade-vereditos.js` e
`scripts/teste-encerramento-entrega.js` leem os workflows.
Como ficou: `verifica.yml` tem os passos dos três na ordem dependências, boot real, bateria e órfãos. Saíram só as repetições: checkout, Node
e instalação de cada job, e a sintaxe e o JavaScript dos painéis, que o `ai-safety` refazia e são as partes 1 e 2 do `verifica.js`. O boot é o
mesmo código. Cada verificação roda mesmo com a anterior vermelha. O eslint entra por último: traz pacotes que poderiam esconder uma
dependência que falta. Depois do merge, a main passa a ter também o boot real, que só rodava no PR.
Erros plantados, um de cada tipo, rodando os passos do workflow numa cópia do repositório: sintaxe quebrada, JavaScript do painel quebrado,
teste vermelho, identificador órfão, regra dos órfãos afrouxada, servidor que morre ao subir, porteiros abertos (toda chamada como se tivesse a
chave) e dependência fora do lock — todos reprovam, cada um no seu passo. `scripts/teste-ci-um-job.js` trava o conteúdo do job (13 mutações).
Medido em 17 rodadas de PR de 26/12, antes: 6 minutos cobrados em 16 delas e 10 numa, em que o `verifica` levou 7min40. O job único deve ficar
perto de 4 minutos, com parte das rodadas em 5: a economia é de 1 a 2 minutos por rodada, a confirmar no CI.
Primeira no CI (o próprio #1948): 3min16, 4 minutos cobrados, 728 de 728 testes.

**8. Relógio simulado.** Dos 858 s somados da bateria, 213 s eram processamento; o resto, espera. Aceite: a mutação de cada teste
mexido ainda pega.
Como ficou: medidos um a um, os testes somavam 888 s, dos quais 211 s de processamento. Quase toda a espera era a pausa do ritmo do Bling, a
nova tentativa ou o prazo, contra respostas simuladas que chegam na hora. O `scripts/_relogio-que-adianta.js`, no primeiro `require` de 59
testes, pula a espera quando não há nada de verdade em andamento (arquivo, rede, outro processo, passo imediato); com algo em andamento vale
o relógio de verdade. O teste continua vendo o tempo passar no `Date`, e prazo que some ou muda de ordem continua reprovando. O código de
produção não mudou. `RELOGIO_DE_VERDADE=1` roda o mesmo teste esperando de verdade.
Provas: (1) os 59 dão a mesma saída nos dois relógios, com 573 s a menos de espera somada; (2) 3.760 estragos no código, um de cada vez (3.342
das fixtures e 418 sorteados nas linhas que cada teste executa, com peso nas de prazo): nenhum que o relógio de verdade pega passou no que
adianta. Em 2 dos sorteados, que multiplicam a espera por 50, o relógio de verdade não terminou em 150 s e não deu veredito; (3) a peça tem
teste próprio e 15 mutações.
Ficaram como estavam os testes que sobem servidor ou outro processo de verdade: ali a espera não é do relógio.
No CI: o #1973 levou 111 s, e as duas primeiras rodadas da main, 141 e 103 s (antes, de 185 a 234 s): 2 a 3 minutos cobrados no lugar de 4.

**9. Piloto do `ubuntu-slim`.** Tem 1 núcleo, 5 GB e corte em 15 min. Roda ao lado do padrão em 20 PRs. Aceite: o mesmo veredito nos 20 e
P95 abaixo de 10 min; senão, fica no padrão.
**Reprovado na primeira rodada** (#1979, fechado sem ir pra main), no mesmo commit em que o padrão deu verde em 102 s: 9min36 e quatro testes
vermelhos por falta de máquina (`backup-destino-cifra`, `backup-fotos`, `backup-prova`, `galpao-carrinho-colocar`). São 10 minutos a US$ 0,002
(US$ 0,020) contra 2 a US$ 0,006 (US$ 0,012). Só voltaria a valer se a bateria pesasse bem menos de processador.

**10 e 11. Devoluções e Expedição.** Só o que se provou no Mover, com reserva no quadro com `--repo`.
Devoluções (#734): no CI, de 21min51 pra 5min26 e 5min31, 390 de 390 testes. O Codex achou lá um teste que escrevia no repositório enquanto
outro podia ler. A mesma varredura no Mover achou sete, criando um arquivo na pasta de uma empresa por instantes. Nos dois repositórios a
bateria agora trata o repositório como só leitura (`scripts/_repo-so-leitura.js`): teste que escrever nele reprova, com o nome do arquivo. O robô `auto-merge-codex.yml` desses
dois também é desligado, depois da etapa 2, num PR próprio em cada um.

Expedição (#81): no CI, de 11 min pra 2min22, 45 de 45 testes; a trava de só leitura vai junto. O `destrava-pr` de lá (122 execuções no
período) não operava, pelo mesmo motivo do que saiu do Mover: o passo não sabia o repositório.

**12. `mutacoes`.** Nas quatro rodadas do período: duas falharam e duas bateram nos 120 min. Aceite: termina dentro do limite e diz o
que falhou.
Como ficou: eram 18.698 provas, uma de cada vez em ordem alfabética, e a rodada morria no corte antes de chegar à metade. Agora os lotes (até
40 provas) se dividem por um processo por núcleo, cada um com a cópia da árvore e a pasta temporária dele. Aos 100 min não começa lote novo, e
o que faltou é dito pelo nome e reprova. As que escaparam vêm juntas no fim. O relatório em paralelo é igual ao de uma por vez.
**A primeira rodada completa (26/12, run 51936652940):** 18.698 de 18.698 em 62 min, 4 processos; 18.689 pegas, nenhuma sem rodar, desatualizada
ou não conclusiva. Nove escaparam: duas já resolvidas no #2018, sete no #2063 (só teste; uma delas era um estrago que tirava só uma de duas
proteções seguidas). Atenção: no repositório privado são 2 núcleos, e a mesma rodada levaria perto do dobro, acima do prazo de 100 min. O que não
couber será dito pelo nome e reprova; antes de privatizar, dividir a rodada em duas semanas ou rever o prazo.

**13. Reaproveitar depois do merge.** Fica por último, por decisão do dono: mesmo com a árvore idêntica há dependência externa que muda (o
contrato na main do Devoluções). Precisa de nova avaliação do Codex antes de começar.

## A conta com as etapas 1 a 11 (26/12/2026) — projeção, não medição

O mesmo volume de rodadas de 25/11 a 24/12, com o tempo que cada uma leva hoje. A medição de verdade vem depois de sete dias.

| Rodada | Quantas no período | Minutos hoje | Minutos no mês |
|---|---|---|---|
| Mover `verifica` (1.346 em PR, 631 na main) | 1.977 | 2,66 (média de 35 rodadas: 13 de 2, 21 de 3, 1 de 4) | 5.253 |
| Devoluções `ai-safety` | 139 | 6 | 834 |
| Devoluções `destrava-pr` | 211 | 1 | 211 |
| Expedição `testes` | 71 | 3 | 213 |
| Mover `mutacoes` | 4 | 100 | 400 |
| **Total** | | | **6.911 = US$ 41,47** |

A etapa 3 soma o `paridade-contrato`: 1.977 rodadas mais 30 diárias, 1 minuto cada no `ubuntu-slim` (US$ 0,002) = **US$ 4,01**; total, US$ 45,48.
No `ubuntu-latest` seriam US$ 12,04. É o preço de manter a credencial longe dos scripts dos PRs.

Antes, no período medido: 39.945 min, US$ 239,67. No repositório privado o runner tem 2 núcleos, e não 4: com 4, 8 e 4 min por rodada no Mover,
no Devoluções e na Expedição, o total iria a US$ 59,73 (US$ 63,74 com a etapa 3). A franquia do Pro mais a meta de US$ 20 somam US$ 38. O que sobra é quase todo volume do
Mover: 66 rodadas por dia. A etapa 13 mexe em 631 delas.

## Depois

Cada etapa na main ganha uma linha aqui, com pelo menos sete dias medidos.

| Etapa | PR | Na main em | Período medido | PRs no período | Minutos | US$ | US$ por PR | Economia real |
|---|---|---|---|---|---|---|---|---|
| 1 | #1872 | 25/12/2026, 18:28 | a medir | — | — | — | — | — |
| 2 | #1878 | 25/12/2026, 18:28 | a medir (junto da 1: entraram com 15 s de diferença) | — | — | — | — | — |
| 5 a 8 | #1929, #1933, #1948, #1973 | 25 e 26/12/2026 | a medir | — | — | — | — | — |
| 10 e 11 | Devoluções #734; Expedição #81 | 26/12/2026 | a medir | — | — | — | — | — |
