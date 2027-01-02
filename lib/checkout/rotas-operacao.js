'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   AS ROTAS DA OPERAÇÃO DO GALPÃO — UMA LIGAÇÃO PRAS TRÊS (14/11/2026)
   Fase 3, item 5 do plano multiloja (docs/plano-multiloja-passos.md): "o `routes` virar montagem" — 1º passo.

   As cinco peças de rota da operação já eram únicas (lib/checkout/rotas-*): a contagem de estoque, a separação, o
   backfill (detalhes / NF / valores), a NF anexada (com a sessão da Shopee e a pesca das tarifas do ML) e o conferido.
   O que cada empresa ainda escrevia À MÃO, dentro do `routes` dela, era a LIGAÇÃO: cinco blocos
   `require('../lib/checkout/rotas-x').criar({ … })` — ~90 linhas por arquivo, iguais nas três a menos de QUATRO textos
   (o prefixo da URL, a pasta, a env do depósito e o id da empresa) — e as cinco chamadas, na mesma ordem. Empresa nova
   teria que copiar isso tudo. Agora a ligação é esta peça:

     · o que é DA EMPRESA sai da configuração dela (lib/checkout/config-empresa), pela convenção que as três já seguem:
         prefixo da URL  = '/' + módulo            ('/amb-checkout-offline')
         pasta           = módulo                  ('amb-checkout-offline')
         env do depósito = <TAG>_DEPOSITO_GERAL    ('AMBBKP_DEPOSITO_GERAL')
         id da empresa   = a loja                  ('amb' · 'good' · 'girassol')
       empresa nova segue a convenção e não escreve nada disso;
     · as PEÇAS do arquivo da empresa (funções, caminhos, estados vivos) chegam em `P`, UMA lista, e cada peça de rota
       recebe EXATAMENTE as chaves que recebia do bloco escrito à mão — nem uma a mais (chave a mais pode ligar opção
       que a empresa não pediu), nem uma a menos;
     · a ORDEM das chamadas é a que as três tinham: contagem → separação → backfill → NF anexada → conferido.

   A PROVA (scripts/teste-rotas-operacao.js): os blocos de antes das três estão guardados em
   scripts/fixtures/rotas-operacao-antes-*.js.txt, tirados da main sem tocar no texto. O teste roda o bloco de antes e a
   ligação de hoje (o trecho VIVO do arquivo de cada empresa + esta peça) e exige que cada peça de rota receba a mesma
   coisa, chave por chave, e seja chamada na mesma ordem, com os mesmos argumentos.

   ⚠️ ESTADO VIVO — `statusValores`, `statusDetalhes` e `statusMlSync` são os objetos de progresso que as rotas leem e
   escrevem enquanto o backfill / a pesca rodam. Passam POR REFERÊNCIA (nunca copiar: a rota reportaria um progresso que
   não é o da rotina de verdade), e cada empresa passa os SEUS (dois backfills não dividem contador).

   ⚠️ A POSIÇÃO É PARTE DA SEGURANÇA (lição do #480): estas rotas não validam sessão sozinhas — quem monta chama o que
   esta peça devolve DEPOIS do portão de sessão do `routes`. Os testes das cinco peças travam isso.
   ───────────────────────────────────────────────────────────────────────────── */

/* tudo que o arquivo da empresa entrega. Faltou uma ⇒ o boot cai AQUI, dizendo o nome — antes, a peça esquecida era um
   identificador inexistente no arquivo (ReferenceError no boot); numa lista, viraria `undefined` calado e só estouraria
   na 1ª requisição daquela rota. */
const PECAS = [
  'readBody', 'tag', 'marca',
  'json', 'readJson', 'writeJson', 'ensureDir', 'sleep', 'PAUSA_MS', 'VERSAO', 'CACHE_DIR',
  'validarSessao', 'ehAdmin', 'lerAdmins', 'lerChaveAdmin',
  'blingGet', 'blingWrite', 'lerReservas', 'locCache', 'localizacaoDeProduto', 'salvarLoc',
  'montarSeparacao', 'montarSeparacaoPorPedido',
  'lerIndiceEan', 'getIdxStatus', 'produtoDetalhe', 'detalhePedido', 'backfillNFLocal',
  'mlSyncFees', 'shopeeKeepAlive', 'shopeeSessaoLer',
  'moverSituacao', 'arquivarFinalizado', 'sincronizarConferidos', 'rodarCiclo',
  'RESERVAS_FILE', 'LOC_LOG_FILE', 'CONFERIDOS_FILE', 'MANIFEST_FILE', 'SHOPEE_ENV_COOKIE',
  'SIT_VERIFICADO', 'SYNC_ON',
  'statusValores', 'statusDetalhes', 'statusMlSync',
  'fullJaDespachado', 'FULL_VAI_DESPACHADOS',
];

/* 24/12 — o CNPJ da empresa, de onde ele já está (o emitente da DANFE): o declarado (a env da empresa nova, o emitente-fallback da pasta
   das outras), senão o aprendido da 1ª nota (lib/checkout/emitente-descobrir). O DRE confere por ele se a nota é da empresa */
function _cnpjDaEmpresa(cfg, dir) { return (_emitenteDaEmpresa(cfg, dir) || {}).cnpj || null; }
function _emitenteDaEmpresa(cfg, dir) {
  let d = null; try { d = JSON.parse(process.env[cfg.prefixoEnv + 'EMITENTE'] || 'null'); } catch (e) { d = null; }
  if (!d || !d.cnpj) { try { d = require('../../' + cfg.modulo + '/emitente-fallback'); } catch (e) { d = null; } }
  if (!d || !d.cnpj) d = require('./emitente-descobrir').criar({ rotulo: cfg.id, arquivo: require('path').join(dir, 'emitente-descoberto.json') }).lerDescoberto();
  return d && d.cnpj ? d : null;
}

function criar(empresa, P, opts) {
  /* opts.registro: só pros testes simularem uma empresa NOVA (como em lib/checkout/config-empresa) */
  const cfg = require('./config-empresa').configCheckout(empresa, opts);
  for (const n of PECAS) {
    if (!P || P[n] === undefined) throw new Error('lib/checkout/rotas-operacao (' + cfg.id + '): falta a peça ' + n);
  }
  const prefixo = '/' + cfg.modulo;
  const {
    readBody, tag, marca,
    json, readJson, writeJson, ensureDir, sleep, PAUSA_MS, VERSAO, CACHE_DIR,
    validarSessao, ehAdmin, lerAdmins, lerChaveAdmin,
    blingGet, blingWrite, lerReservas, locCache, localizacaoDeProduto, salvarLoc,
    montarSeparacao, montarSeparacaoPorPedido,
    lerIndiceEan, getIdxStatus, produtoDetalhe, detalhePedido, backfillNFLocal,
    mlSyncFees, shopeeKeepAlive, shopeeSessaoLer,
    moverSituacao, arquivarFinalizado, sincronizarConferidos, rodarCiclo,
    RESERVAS_FILE, LOC_LOG_FILE, CONFERIDOS_FILE, MANIFEST_FILE, SHOPEE_ENV_COOKIE,
    SIT_VERIFICADO, SYNC_ON,
    fullJaDespachado, FULL_VAI_DESPACHADOS,
  } = P;

  const _rotasSeparacao = require('./rotas-separacao').criar({
    prefixo, tag, json, readBody, readJson, writeJson, blingGet, blingWrite, lerReservas,
    locCache, localizacaoDeProduto, salvarLoc, montarSeparacao, montarSeparacaoPorPedido,
    RESERVAS_FILE, LOC_LOG_FILE,
    wmsLigado: cfg.galpao !== false,   /* 04/12: com o WMS ligado, a localização é do Mapeamento (o /salvar-localizacao recusa) */
  });

  /* 22/09 — CONTAGEM DE ESTOQUE (registro interno). Pedido do dono: tela pro funcionário achar o produto por SKU, EAN
     ou parte do nome, ver nome completo e foto, e lançar o que contou. O funcionário informa e o dono aprova. */
  const _rotasContagem = require('./rotas-contagem').criar({
    prefixo, json, validarSessao, lerIndiceEan,
    /* pra a busca distinguir "índice vazio" de "catálogo nunca indexado" */
    getIdxStatus,
    CACHE_DIR, readJson, writeJson, readBody, blingGet,
    /* pra /contagem-saldo resolver a localização sob demanda, no foco do card (Codex #522 P2) */
    produtoDetalhe, localizacaoDeProduto, locCache,
    /* 24/09 — pra APLICAR a entrada no estoque do Bling: blingWrite faz o POST, ehAdmin decide quem pode.
       Codex #524 (P1): `ehAdmin` sozinho libera todo mundo quando a lista de admins da empresa está vazia — `lerAdmins`
       vai junto pra a rota poder EXIGIR admin configurado nesta escrita irreversível, em vez de herdar o
       "vazio = sem restrição" de rotas menos arriscadas. */
    blingWrite, ehAdmin, lerAdmins,
    /* Codex #526 (P2, r4): cada item lançado faz até 3 chamadas ao Bling seguidas (busca, cadastro, POST) — sem pausa
       ENTRE elas, só depois do item inteiro. A conta é limitada a ~3 req/s (o mesmo PAUSA_MS de 350ms do resto);
       espaçar as chamadas de dentro de um item evita fabricar os próprios 429 do lote. */
    PAUSA_MS, sleep,
    /* 27/10: a TELA da contagem é a peça única (lib/checkout/painel/contagem) com a marca do painel da empresa */
    marca,
    empresa: {
      pasta: cfg.modulo,
      /* o depósito é POR EMPRESA (o da GOOD é 4956031259; a rota /contagem-depositos lista os ids pra preencher a env).
         Sem a env, a entrada no Bling é RECUSADA em vez de chutar um depósito. */
      envDeposito: cfg.tag + '_DEPOSITO_GERAL',
    },
  });

  /* 01/12 — O WMS DO GALPÃO É POR CONFIGURAÇÃO DA EMPRESA (cfg.galpao, lib/checkout/config-empresa). O dono: "o estoque da
     ambtotal hoje não fica na good ou girassol. Precisa inutilizar pra lá o wms por hora. Mas ano que vem a ideia é
     estarem no mesmo galpão" e "pode deixar o wms lib multiempresa". Ligado (a convenção): as três peças de sempre —
     endereços, localização e aprovar contagem. Desligado: NENHUMA das três é montada (nada do galpão é lido nem gravado
     por esta empresa) — no lugar de cada uma entra a MESMA peça que responde "desligado" nos caminhos do WMS
     (lib/checkout/rotas-galpao-desligado). Religar é só a ficha da empresa: aqui não muda nada. */
  /* 27/12 — o conector de leitura nas telas do galpão que não gravam nada (lib/checkout/leitura-por-dentro): `_leitura.validarSessao` e `_leitura.souAdmin` vão só
     nas peças que ele lê; quem não é ele passa pelas de sempre */
  const _leitura = require('./leitura-por-dentro').criar({ prefixo, validarSessao, souAdmin: (nome) => _souAdminGalpao(nome) });
  const _galpaoDesligado = cfg.galpao ? null : require('./rotas-galpao-desligado').criar({ prefixo, json, validarSessao: _leitura.validarSessao, nome: cfg.nomeEmpresa });

  /* 30/11 — ENDEREÇOS DO GALPÃO E ETIQUETAS (1º passo da contagem de 01/12): o cadastro é um só pro galpão
     (lib/galpao-enderecos); a tela sai com a marca da empresa. */
  /* 30/11 — quem é ADMIN de verdade pra montar os atalhos das telas da contagem (o ✅ Aprovar só pra ele): a MESMA regra
     da aprovação — lista de admins configurada (vazia = ninguém) e o nome nela */
  const _souAdminGalpao = (nome) => typeof ehAdmin === 'function' && typeof lerAdmins === 'function' && (lerAdmins() || []).length > 0 && !!ehAdmin(String(nome || ''));
  /* 02/12 — a relação das localizações do Bling (a planilha, na peça da separação) é só do admin: a MESMA regra. Entra
     por fora do bloco de criação da peça (o que ela recebe ali é conferido chave por chave — teste-rotas-operacao) */
  _rotasSeparacao.souAdmin = _souAdminGalpao;
  /* 03/12 (Codex #1094): a área de defeito de um prédio só muda com ele vazio — o que esta empresa e a vizinha contaram nele */
  /* 03/12 — o nível que vira chapa junta o que esta empresa e a vizinha contaram nele (juntarPosicoes) */
  const _rotasEnderecos = _galpaoDesligado || require('./rotas-enderecos').criar({ prefixo, json, readBody, validarSessao: _leitura.validarSessao, marca, souAdmin: _souAdminGalpao,
    contadoNoPredio: (predio) => _rotasGalpaoLocal.contadoNoPredio(predio), juntarPosicoes: (o) => _rotasGalpaoLocal.juntarPosicoes(o),
    caixasAgora: (c) => _rotasGalpaoLocal.caixasAgora(c), empresaId: cfg.id,   /* (11/12, v153: a etiqueta da fila com o conteúdo de agora) */
    vizinha: () => require('./galpao-vizinha').de(cfg.id, opts) });

  /* 30/11 — LOCALIZAÇÃO: o que está contado em cada endereço (por empresa, na pasta de cache dela), De → Para e a fila
     de pedidos de cada produto. A trava de kit é a da contagem. */
  /* o id da situação AGUARDANDO é o mesmo que o F1 desta empresa usa: a env dela (config-empresa.descobrirIds), com o
     padrão que o código dela declara — sem nenhum dos dois, a tela mostra só o ATENDIDO e avisa que o aguardando faltou */
  const _di = cfg.descobrirIds || {};
  const _envAg = _di.envNomes && _di.envNomes.aguardando;
  const _sitAg = Number((_envAg && process.env[_envAg]) || (_envAg && _di.padroesEnv && _di.padroesEnv[_envAg]) || 0);
  const _rotasGalpaoLocal = _galpaoDesligado || require('./rotas-galpao-local').criar({
    prefixo, json, readBody, validarSessao: _leitura.validarSessao, marca, readJson, CACHE_DIR, MANIFEST_FILE, CONFERIDOS_FILE,
    ehKitNoBling: _rotasContagem.ehKitNoBling,
    blingGet, produtoDetalhe, sleep, PAUSA_MS, sitAguardando: _sitAg > 0 ? _sitAg : null,
    /* a localização do produto no Bling sobe pela MESMA gravação do /salvar-localizacao (log e cache incluídos) */
    salvarLocalizacao: _rotasSeparacao.salvarLocalizacao,
    /* 02/12 — a VIZINHA no galpão (lib/checkout/galpao-vizinha): o WMS desta empresa lê e lança também os produtos da
       empresa que divide o galpão com ela, na contagem DELA. Quem é a vizinha é da ficha (config-empresa.galpaoVizinha) */
    empresaId: cfg.id, vizinha: () => require('./galpao-vizinha').de(cfg.id, opts),
    empresaNome: cfg.nomeCurto,   /* 04/12: o nome no selo do produto daqui (com o galpão dividido) — o mesmo que a vizinha usa */
    /* a foto do saldo na hora da contagem é do MESMO depósito que a aprovação compara e lança */
    envDeposito: cfg.tag + '_DEPOSITO_GERAL',
    /* 03/12 — o card de lançar mostra também o saldo no depósito DEFEITOS (sem a env: o depósito do Bling com esse nome) */
    envDepositoDefeito: cfg.tag + '_DEPOSITO_DEFEITOS',
    /* 02/12 — a foto de quem foi contado sem ela: do índice do catálogo desta empresa (só leitura do arquivo) */
    lerIndiceEan,
    souAdmin: _leitura.souAdmin,
  });
  if (!_galpaoDesligado) require('./galpao-vizinha').registrar(cfg.id, 'local', { atender: _rotasGalpaoLocal.atender, contadoNoPredio: _rotasGalpaoLocal.contadoNoPredio, juntarPosicoes: _rotasGalpaoLocal.juntarPosicoes, caixasAgora: _rotasGalpaoLocal.caixasAgora, lancamentosDesde: _rotasGalpaoLocal.lancamentosDesde, trocasDaNoite: _rotasGalpaoLocal.trocasDaNoite, resultadoDaNoite: _rotasGalpaoLocal.resultadoDaNoite, resultadoGuardado: _rotasGalpaoLocal.resultadoGuardado, conferirPesoGuardar: _rotasGalpaoLocal.conferirPesoGuardar });   /* (19/12, 8b3b: a lista das 🔁 trocas, pela madrugada da empresa; 10e1: e o 📈 resultado de ontem; 10e3a: e o guardado, pros 📊 Relatórios da vizinha) */

  /* 05/12 — SEPARAR PELA POSIÇÃO (passos 1+2 do WMS, docs/NORTE-WMS.md): as listas de separação desta empresa, sobre a
     contagem dela, com os pedidos da separação de hoje; depois de cada peça tirada, a foto do Bling e a localização vêm da
     Localização (a mesma foto e a mesma fila de gravação do Mapeamento) */
  const _rotasGalpaoSeparacao = _galpaoDesligado || require('./rotas-galpao-separacao').criar({
    reativarVendas: () => _rotasGalpaoEntradas.reativar(),   /* (02/01/2027: a cancelada que voltou a valer depois de guardarem peça dela) */
    prefixo, json, readBody, validarSessao, CACHE_DIR, empresaId: cfg.id, montarSeparacaoPorPedido,
    depoisDaSeparacao: (o) => _rotasGalpaoLocal.depoisDaSeparacao(o), lerIndiceEan, locCache,
    /* 07/12 — o fora do WMS contado na posição pela separação: a contagem é a do 📍 Mapeamento (a mesma rota, sem a sessão de novo) */
    contarNaPosicao: (quem, corpo, posse) => _rotasGalpaoLocal.contarNaPosicao(quem, corpo, posse),
    CONFERIDOS_FILE,   /* (07/12: a trava do checkout — os finalizados saíram com as peças deles) */
    fullJaDespachado, FULL_VAI_DESPACHADOS,   /* (07/12, Codex #1173: o Full que o ciclo já despachou passa, como na finalização) */
    marca, souAdmin: _souAdminGalpao,   /* (05/12: a tela — a marca da empresa e o ✅ Aprovar nos atalhos só pra admin) */
    vizinha: () => require('./galpao-vizinha').de(cfg.id, opts),   /* (08/12, passo 7b: o 🛒 carrinho numa lista aberta dela) */
  });
  if (!_galpaoDesligado) require('./galpao-vizinha').registrar(cfg.id, 'separacao', { carrinhosEmUso: _rotasGalpaoSeparacao.carrinhosEmUso, liberarCaixas: _rotasGalpaoSeparacao.liberarCaixas });

  /* 07/12 — 🚚 A GUARDAR (passo 4 do WMS, docs/NORTE-WMS.md): as notas de entrada do Bling desta empresa e onde cada produto
     delas já está na contagem dela; (v119) o 📥 Guardar soma na posição — depois, a foto do Bling e, na posição nova pro
     produto, a localização no Bling vêm da Localização (como a da separação) */
  const _rotasGalpaoEntradas = _galpaoDesligado || require('./rotas-galpao-entradas').criar({
    prefixo, json, readBody, validarSessao, CACHE_DIR, blingGet, empresaId: cfg.id, lerIndiceEan, marca, souAdmin: _souAdminGalpao,
    /* (01/01/2027, a venda cancelada depois de separada) quem está na fila do checkout agora → [id] | null (não sei), e quem ele finalizou */
    CONFERIDOS_FILE, filaDoCheckout: () => _rotasGalpaoSeparacao.pedidosNaFila(),
    /* (22/12) o estoquista pede a remoção da nota: o e-mail pro admin (o mesmo pra todas as empresas) — lib/checkout/galpao-aviso-admin */
    avisarAdmin: (o) => require('./galpao-aviso-admin').criar({ tag: cfg.tag, email: typeof P.emailEmpresa === 'function' ? P.emailEmpresa : null }).avisar(o),
    ondeGuardar: (quem, sku, qtd) => _rotasGalpaoLocal.ondeGuardar(quem, sku, qtd),   /* (24/12, as 2 vias: o 💡 onde guardar, do que vai no caminho da separação) */
    depoisDaEntrada: (o) => _rotasGalpaoLocal.depoisDaSeparacao({ sku: o.sku, quem: o.quem, referencia: o.referencia, esvaziou: o.novaPosicao === true }),
  });

  /* 06/12 — 🔓 LOGINS ABERTOS NO CELULAR (só admin, a regra da aprovação): o admin libera o celular que ficou preso (o login no
     2º celular é recusado — lib/checkout/sessao-operador). Os celulares das empresas todas (o registro é um só) */
  const _rotasLoginsAbertos = _galpaoDesligado || require('./rotas-logins-abertos').criar({ prefixo, json, readBody, validarSessao, marca, souAdmin: _souAdminGalpao });

  /* 26/12 — QUEM MEXEU (só admin; a consulta `quem_entrou` do conector lê daqui): os nomes gravados nos registros desta empresa e quais não estão na
     lista de operadores. Todas as empresas, com o galpão ligado ou não */
  const _rotaQuemMexeu = require('./rotas-quem-mexeu').criar({ prefixo, json, CACHE_DIR, lerOperadores: () => require('./operadores').lerLista(process.env[cfg.tag + '_OPERADORES']), souAdmin: _souAdminGalpao, galpao: cfg.galpao !== false });

  /* 09/12 — ⚙️ CONFIGURAÇÕES DO WMS DESTA EMPRESA (só admin, a regra da aprovação): o 🛒 carrinho de picking ligado ou desligado.
     O arquivo é o da pasta de cache dela — o mesmo que a separação lê */
  const _rotasGalpaoConfiguracoes = _galpaoDesligado || require('./rotas-galpao-configuracoes').criar({ prefixo, json, readBody, validarSessao: _leitura.validarSessao, marca, souAdmin: _leitura.souAdmin, CACHE_DIR });

  /* 15/12 — 📏 MEDIDAS DO GALPÃO (passo 5 do WMS, docs/NORTE-WMS.md): a equipe preenche as medidas de cada prédio no mapa. As medidas são
     do GALPÃO (um arquivo só, como a planta — lib/galpao-medidas): as empresas do galpão leem e preenchem o mesmo; qualquer pessoa logada */
  const _rotasGalpaoMedidas = _galpaoDesligado || require('./rotas-galpao-medidas').criar({ prefixo, json, readBody, validarSessao: _leitura.validarSessao, marca, souAdmin: _leitura.souAdmin });

  /* 13/12 — 📊 RELATÓRIOS DO WMS (só admin, a regra da aprovação): a tela; o 1º relatório (o estoque do que for marcado) lê a
     planta e o estoque contado pelas rotas do 📍 Mapeamento; o 2º (o que mais sai) soma as separações do histórico desta empresa
     e da vizinha */
  const _rotasGalpaoRelatorios = _galpaoDesligado || require('./rotas-galpao-relatorios').criar({
    prefixo, json, validarSessao: _leitura.validarSessao, marca, souAdmin: _leitura.souAdmin, empresaId: cfg.id, empresaNome: cfg.nomeCurto, vizinha: () => require('./galpao-vizinha').de(cfg.id, opts),
    lancamentosDesde: (pedido) => _rotasGalpaoLocal.lancamentosDesde(pedido),
    resultadoGuardado: () => _rotasGalpaoLocal.resultadoGuardado(),   /* (19/12, 10e3a: o 📈 resultado guardado desta empresa) */
  });

  /* 30/11 — APROVAR A CONTAGEM (só admin explícito): contado × saldo físico do depósito da empresa (a mesma env da
     contagem), lança a diferença; bloqueia produto com pedido em aberto pela MESMA fila da Localização */
  const _rotasGalpaoAprovar = _galpaoDesligado || require('./rotas-galpao-aprovar').criar({
    prefixo, json, readBody, validarSessao, marca, CACHE_DIR, blingGet, blingWrite, ehAdmin, lerAdmins, PAUSA_MS, sleep,
    filaDe: _rotasGalpaoLocal.filaDe, envDeposito: cfg.tag + '_DEPOSITO_GERAL',
  });

  /* 02/12 — O MESMO SKU (OU EAN) NAS DUAS EMPRESAS DO GALPÃO (só admin explícito, a mesma regra da aprovação): compara o
     índice do catálogo desta empresa com o da vizinha (lib/checkout/galpao-vizinha) — a lista pra deixar cada SKU de uma
     empresa só antes da incorporação */
  const _rotasGalpaoSkusRepetidos = _galpaoDesligado || require('./rotas-galpao-skus-repetidos').criar({
    prefixo, json, validarSessao, souAdmin: _souAdminGalpao, lerIndiceEan, getIdxStatus, nome: cfg.nomeCurto,
    vizinha: () => require('./galpao-vizinha').de(cfg.id, opts),
  });

  /* 11/12 — 📋 AS TAREFAS DO ESTOQUISTA (passo 8 do WMS, docs/NORTE-WMS.md): a fila única desta empresa — as que o admin cria e as
     que o sistema gera da contagem e das listas DELA (lib/checkout/rotas-galpao-tarefas); criar e cancelar só o admin (a regra
     da aprovação) */
  const _rotasGalpaoTarefas = _galpaoDesligado || require('./rotas-galpao-tarefas').criar({ prefixo, json, readBody, validarSessao, CACHE_DIR, souAdmin: _souAdminGalpao,
    reposicao: (quem) => _rotasGalpaoLocal.reposicaoAgora(quem),   /* (18/12, 8b1d2b: a ⬇️ reposição vira tarefa — a conta da rota do Mapeamento) */
    juntar: (quem) => _rotasGalpaoLocal.juntarParaTarefas(quem),   /* (18/12, 8b2b2: o 🧩 juntar vira tarefa — a mesma conta, guardada por 2 minutos) */
    trocas: (quem) => _rotasGalpaoLocal.trocasParaTarefas(quem),   /* (19/12, 8b3c: as 🔁 trocas da semana, no estado de agora) */
    conferirCaixas: () => _rotasGalpaoLocal.conferirCaixasParaTarefas(),   /* (01/01/2027: 📦 as caixas fechadas que não caberiam na posição) */
    medir: () => _rotasGalpaoLocal.medirPecasParaTarefas(),   /* (01/01/2027: 📏 a peça solta com a medida da embalagem de envio) */
    ciclica: (quem, excluir) => _rotasGalpaoLocal.ciclicaParaTarefas(excluir) });   /* (19/12, 8b4b: as 🔢 contagens cíclicas) */

  /* 21/12 — 📦 O PRODUTO EM MAIS DE UM VOLUME: o admin marca quantos (lib/checkout/rotas-produto-volumes; docs/PRODUTO-VOLUMES.md).
     Fora do WMS: vale pras três empresas, com o galpão ligado ou não */
  const _rotasProdutoVolumes = require('./rotas-produto-volumes').criar({ prefixo, json, readBody, validarSessao, CACHE_DIR, souAdmin: _souAdminGalpao, empresa: cfg.id });
  /* 30/12 — 🚫 O PRODUTO COM PEÇA NO GALPÃO SEM CADASTRO NO BLING (só admin): quem descobre e avisa é lib/checkout/cadastro-excluido */
  if (!_galpaoDesligado) require('./cadastro-excluido').registrar(cfg.id, { blingGet, CACHE_DIR, fotoDe: (id) => { const i = lerIndiceEan() || {}, c = Object.keys(i).find((x) => i[x] && String(i[x].id) === id && i[x].img); return c ? i[c].img : null; }, telaUrl: process.env.RENDER_EXTERNAL_URL ? process.env.RENDER_EXTERNAL_URL.replace(/\/$/, '') + prefixo + '/sem-cadastro' : '',
    avisar: (o) => require('./galpao-aviso-admin').criar({ tag: cfg.tag, email: typeof P.emailEmpresa === 'function' ? P.emailEmpresa : null }).avisar(Object.assign({}, o, { assunto: o.assunto + ' — ' + cfg.nomeCurto })) });
  /* 31/12 — 📦 e o contado ANTES de virar pacote no Bling (lib/checkout/galpao-virou-pacote), na mesma tela: o admin passa a contagem pro produto do pacote */
  const _rotasSemCadastro = _galpaoDesligado || require('./rotas-sem-cadastro').criar({ prefixo, json, readBody, validarSessao: _leitura.validarSessao, marca, souAdmin: _leitura.souAdmin, CACHE_DIR, empresa: cfg.id,
    pacote: require('./galpao-virou-pacote').criar({ blingGet, CACHE_DIR, lerIndiceEan, envDeposito: cfg.tag + '_DEPOSITO_GERAL', PAUSA_MS, sleep }) });
  const _rotasPesoMedidaAdmin = _galpaoDesligado || require('./rotas-peso-medida-admin').criar({ prefixo, json, readBody, validarSessao: _leitura.validarSessao, marca, souAdmin: _leitura.souAdmin, CACHE_DIR, blingGet, blingWrite, lerIndiceEan });   /* (24/12: o admin confere e manda pro Bling) */
  const _rotasMedidaPeca = _galpaoDesligado || require('./rotas-galpao-medida-peca').criar({ prefixo, json, readBody, validarSessao, CACHE_DIR, empresa: cfg.id });   /* (01/01/2027: a equipe mede a peça solta; vale só no WMS) */
  const _rotasPesoMedida = require('./rotas-produto-peso-medida').criar({ prefixo, json, readBody, validarSessao, CACHE_DIR, empresa: cfg.id });   /* (24/12: o produto sem peso ou medida no Bling) */

  /* 23/12 — O DRE DA EMPRESA (docs/NORTE-DRE.md): só admin, a mesma regra; a empresa sem DRE (a ficha dela) responde 404. Fora do WMS */
  /* 23/12 — o botão ON/OFF do conector de leitura do Claude (só admin; a chave é uma pro serviço inteiro) */
  const _rotasConectorClaude = require('./rotas-conector-claude').criar({ prefixo, json, readBody, validarSessao, lerChaveAdmin, souAdmin: _souAdminGalpao });
  const _rotasDre = require('./rotas-dre').criar({ prefixo, json, readBody, validarSessao, lerChaveAdmin, marca, souAdmin: _souAdminGalpao, CACHE_DIR, ligado: cfg.dre, empresa: cfg.id, blingGet, cnpjDaEmpresa: () => _cnpjDaEmpresa(cfg, CACHE_DIR), id: cfg.id, razaoDaEmpresa: () => (_emitenteDaEmpresa(cfg, CACHE_DIR) || {}).razao || null,
    semShopee: require('../empresas/registro').carregar({ servico: 'mover-pedidos' }).temCapacidade(cfg.id, 'shopee') === false });   /* (o contrato diz se ela tem Shopee; sem saber, a falta de dado é falta) */

  /* 24/12 — 📸 O ESTOQUE DO DIA: a foto do estoque todo fim de dia (só admin). Fora do WMS: a empresa sem ele também tem a foto, sem as posições */
  const _rotasEstoqueFoto = require('./rotas-estoque-foto').criar({ prefixo, json, validarSessao, lerChaveAdmin, souAdmin: _souAdminGalpao, marca, CACHE_DIR, readJson, blingGet, lerIndiceEan, empresa: cfg.id, galpao: cfg.galpao !== false });

  /* 25/12 — 🤖 OS AGENTES VENDEDORES: o painel (só admin, só leitura do que a madrugada guardou). As três, com o WMS ou não */
  const _rotasAgentes = require('./rotas-agentes').criar({ prefixo, json, validarSessao, lerChaveAdmin, souAdmin: _souAdminGalpao, marca, CACHE_DIR, readJson, empresa: cfg.id });

  const _rotasBackfill = require('./rotas-backfill').criar({
    prefixo, json, readJson, writeJson, ehAdmin, lerChaveAdmin,
    detalhePedido, backfillNFLocal,
    /* a peça chama de `dorme`; nos arquivos das empresas é o `sleep` */
    dorme: sleep, CONFERIDOS_FILE,
    statusValores: P.statusValores, statusDetalhes: P.statusDetalhes,   /* a MESMA referência — não copiar */
  });

  const _rotasNfAnexar = require('./rotas-nf-anexar').criar({
    prefixo, empresaId: cfg.loja, json, readBody, readJson, writeJson, ensureDir, ehAdmin,
    lerChaveAdmin, mlSyncFees, shopeeKeepAlive, shopeeSessaoLer, CACHE_DIR, MANIFEST_FILE,
    SHOPEE_ENV_COOKIE, VERSAO, statusMlSync: P.statusMlSync,            /* a MESMA referência — não copiar */
  });

  /* 24/12 — 🧾 pedido sem nota não entra no checkout: o admin libera, com o motivo (lib/checkout/pedido-sem-nf). As três, com o WMS ou não */
  const _rotasSemNf = require('./pedido-sem-nf').criarRotas({ prefixo, json, readBody, validarSessao, CACHE_DIR, souAdmin: _souAdminGalpao });

  const _rotasConferido = require('./rotas-conferido').criar({
    prefixo, tag, json, readBody, readJson, writeJson, lerReservas, moverSituacao,
    arquivarFinalizado, sincronizarConferidos, rodarCiclo, CONFERIDOS_FILE, RESERVAS_FILE,
    CACHE_DIR, SIT_VERIFICADO, SYNC_ON, VERSAO,
    /* o Full conferido só vai pra DESPACHADOS onde o ciclo da empresa o leva pra lá (#701); com o destino 0 a opção sai
       false e ele segue pro VERIFICADO, pra Expedição (Codex #702). A opção e o bloco do ciclo andam JUNTOS — por isso
       quem decide é o arquivo da empresa (`!!require('./base').SIT_DESPACHADOS`), não esta peça. */
    fullJaDespachado,
    FULL_VAI_DESPACHADOS,
    /* 07/12 — A TRAVA DO WMS: com o galpão ligado, só finaliza o pedido separado pelas listas (ou liberado pelo admin) */
    travaDaFinalizacao: _galpaoDesligado ? null : (o) => _rotasGalpaoSeparacao.travaDaFinalizacao(o),
    aposFinalizar: _galpaoDesligado ? null : (o) => _rotasGalpaoSeparacao.aposFinalizar(o),
  });

  /* a ordem e os argumentos de cada chamada são os que as três tinham no `routes` */
  return async function rotasOperacao(req, res, urlObj, method) {
    _leitura.marcar(req, urlObj, method);   /* (27/12) */
    if (await _rotasContagem(req, res, urlObj, method)) return true;
    if (await _rotasProdutoVolumes(req, res, urlObj, method)) return true;   /* (21/12) */
    if (await _rotasSemNf(req, res, urlObj, method)) return true;   /* (24/12) */
    if (await _rotasPesoMedida(req, res, urlObj, method)) return true;
    if (await _rotasMedidaPeca(req, res, urlObj, method)) return true;
    if (await _rotasPesoMedidaAdmin(req, res, urlObj, method)) return true;
    if (await _rotasSemCadastro(req, res, urlObj, method)) return true;
    if (await _rotasDre(req, res, urlObj, method)) return true;   /* (23/12) */
    if (await _rotasEstoqueFoto(req, res, urlObj, method)) return true;   /* (24/12) */
    if (await _rotasAgentes(req, res, urlObj, method)) return true;   /* (25/12) */
    if (await _rotasConectorClaude(req, res, urlObj, method)) return true;   /* (23/12) */
    if (await _rotasEnderecos(req, res, urlObj, method)) return true;
    if (await _rotasGalpaoLocal(req, res, urlObj, method)) return true;
    if (await _rotasGalpaoSeparacao(req, res, urlObj, method)) return true;
    if (await _rotasGalpaoEntradas(req, res, urlObj, method)) return true;   /* (07/12) */
    if (await _rotasLoginsAbertos(req, res, urlObj, method)) return true;   /* (06/12) */
    if (await _rotaQuemMexeu(req, res, urlObj, method)) return true;   /* (26/12) */
    if (await _rotasGalpaoConfiguracoes(req, res, urlObj, method)) return true;   /* (09/12) */
    if (await _rotasGalpaoMedidas(req, res, urlObj, method)) return true;   /* (15/12) */
    if (await _rotasGalpaoRelatorios(req, res, urlObj, method)) return true;   /* (13/12) */
    if (await _rotasGalpaoTarefas(req, res, urlObj, method)) return true;   /* (11/12) */
    /* antes da aprovação: ela responde 404 a todo /galpao-aprovar-… que não é dela */
    if (await _rotasGalpaoSkusRepetidos(req, res, urlObj, method)) return true;
    if (await _rotasGalpaoAprovar(req, res, urlObj, method)) return true;
    if (await _rotasSeparacao(req, res, urlObj, method)) return true;
    if (await _rotasBackfill(req, res, urlObj, method, validarSessao)) return true;
    if (await _rotasNfAnexar(req, res, urlObj, method, validarSessao)) return true;
    if (await _rotasConferido(req, res, urlObj, method, validarSessao)) return true;
    return false;
  };
}

module.exports = { criar, PECAS };
