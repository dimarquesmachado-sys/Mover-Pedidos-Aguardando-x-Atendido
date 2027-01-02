'use strict';
/* 13/11 (plano multiloja, Fase 3 item 5 — os arquivos de entrada só compondo) — O MOTOR DO HISTÓRICO DE VENDAS, PEÇA.

   O `backfillVendas(de, ate, empresa, ctx)` — a rotina que percorre os pedidos de um período no Bling, cruza com os
   marketplaces (tarifa real do ML, escrow da Shopee, caça da Magalu, TikTok…) e grava o histórico de vendas da empresa no
   banco — já era UM só pras três: a AMB e a GOOD o chamam com o contexto delas (`ctx`). Mas morava dentro do arquivo da
   Girassol (790 linhas de `girassol-backup-offline/gbo-app.js`), e uma empresa nova teria que "passar pela Girassol" pra
   montar o próprio histórico.

   Aqui ele é o MESMO corpo, byte a byte (scripts/teste-backfill-motor-peca.js compara com o de antes). O que o corpo usava
   do arquivo da Girassol — os PADRÕES que valem quando quem chama não traz `ctx` — chega por quem monta (`criar(G)`), lido
   a cada rodada: nada de valor guardado da montagem, e a ordem em que o arquivo da empresa declara as coisas não importa.
   Como o corpo mudou de PASTA, os módulos que ele carrega por caminho relativo passaram a ser os vizinhos daqui
   (`./backfill-deps`, `./troca-periodo-historico`…), e o token do ML padrão — que era um `require` do gerente de token
   da Girassol escrito dentro do corpo — virou peça entregue por quem monta (`garantirTokenML`).
   Quem chama COM `ctx` (AMB, GOOD) continua mandando no que é dele, exatamente como antes. */
const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');

const _fonteFin = require('./fonte-financeira');   /* 16/11 (P1-4): comissao_fonte/frete_fonte de cada linha gravada */
const PECAS = ['CACHE_DIR', 'DEFAULT_ALIQ_BK', 'LOJA_MKT', 'SHOPEE_TODOS', '_cacaMgGir', '_canario', '_estadoBackfill', '_feeMLLeve', '_inferCanal', '_mapasBilling', '_mlBilling', '_reiniciarEstadoBackfill', '_reparoAtivo', 'blingGet', 'contasDoEscrow', 'custoVigenteEm', 'ehFlex', 'escrowDoPedido', 'escrowEmLote', 'garantirSitCancel', 'garantirTokenML', 'magaluFreteSkuLer', 'readJson', 'servicoDoPedido', 'supaCount', 'supaReq'];

function criar(G) {
  if (!G) throw new Error('lib/checkout/backfill-motor: falta o que é da empresa');
  for (const n of PECAS) if (!(n in G)) throw new Error('lib/checkout/backfill-motor: falta ' + n);
  return async function backfillVendas(de, ate, empresa, ctx){
    const { CACHE_DIR, DEFAULT_ALIQ_BK, LOJA_MKT, SHOPEE_TODOS, _cacaMgGir, _canario, _estadoBackfill, _feeMLLeve, _inferCanal, _mapasBilling, _mlBilling, _reiniciarEstadoBackfill, _reparoAtivo, blingGet, contasDoEscrow, custoVigenteEm, ehFlex, escrowDoPedido, escrowEmLote, garantirSitCancel, magaluFreteSkuLer, readJson, servicoDoPedido, supaCount, supaReq } = G;
  const _backfill = _estadoBackfill(empresa, ctx);   /* 29/10 (3a/3b-2): o andamento DESTA empresa (o da Girassol é o `_backfill` do arquivo; a AMB traz o dela) */
  let _arqEstoqueAtual = null;   /* 03/09: caminho do temporário, visível na limpeza do fim */
  let _spoolFalhou = null;       /* Codex #325: falha de gravação do temporário é fatal */
  const _limparSpool = () => { try { if (_arqEstoqueAtual) fs.unlinkSync(_arqEstoqueAtual); } catch (e) {} };
  const _ctx = ctx || null;
  const _blingGet  = _ctx && _ctx.blingGet  ? _ctx.blingGet  : blingGet;
  const _readJson  = _ctx && _ctx.readJson  ? _ctx.readJson  : readJson;
  const _CACHE_DIR = _ctx && _ctx.CACHE_DIR ? _ctx.CACHE_DIR : CACHE_DIR;
  const _supaReq   = _ctx && _ctx.supaReq   ? _ctx.supaReq   : supaReq;
  /* Codex #499 (P1): a tabela de alíquotas era a DESTE módulo, fixa. Rodando pra outra empresa
     (a GOOD chama esta função com o contexto dela), o backfill aplicava as alíquotas da
     GIRASSOL nos pedidos da GOOD — imposto de outra empresa, gravado no histórico, sem erro
     nenhum. Segue o mesmo padrão das outras peças do ctx: usa a de quem chamou, cai na daqui
     só quando ninguém passou. */
  const _ALIQ_BK   = _ctx && _ctx.DEFAULT_ALIQ_BK ? _ctx.DEFAULT_ALIQ_BK : DEFAULT_ALIQ_BK;
  /* 14/10 (parecer do Codex, 6.1): as dependencias FINANCEIRAS tambem vem do contexto. Antes a GOOD
     rodava esta funcao e gravava, como empresa='good', custo/comissao/frete tirados das fontes da
     GIRASSOL (linha do tempo de custo, billing ML, token ML, escrow Shopee, loja->canal, frete
     Magalu). Regra em lib/checkout/backfill-deps.js: empresa que nao e a Girassol e nao traz a
     dependencia fica SEM ela, e vale o que o Bling dela trouxe. */
  const _D = require('./backfill-deps').resolverDepsBackfill(empresa, _ctx, {
    custoVigenteEm, mapasBilling: _mapasBilling,
    garantirTokenML: () => G.garantirTokenML(),
    escrowEmLote, escrowDoPedido, LOJA_MKT,
    magaluFreteSkuLer: (typeof magaluFreteSkuLer === 'function') ? magaluFreteSkuLer : null,
    supaCount, creditosFlex: (de2, ate2) => _mlBilling.aplicarCreditosFlexNaFila(de2, ate2),
    magaluLinhas: (d1, d2, e2, j2) => _cacaMgGir.magaluLinhas(d1, d2, e2, j2) }, 'girassol');
  /* O guarda mora AQUI, não em cada rota: a noturna e o /backfill-ano chamam esta função direto.
     Mesmo lugar da trava do canário logo abaixo, pelo mesmo motivo. */
  /* 29/10 (3b-2): o reparo de SKU e o canário que travam são os DA EMPRESA — quem chama com contexto diz os dela (a GOOD não
     tem reparo; a AMB tem o dela); sem contexto, os da Girassol */
  if (_ctx ? (typeof _ctx.reparoAtivo === 'function' && _ctx.reparoAtivo()) : _reparoAtivo) {
    console.log('[BACKFILL] adiado: reparo de SKU em andamento (mexe nas mesmas linhas)');
    return Object.assign({}, _backfill, { desfecho: 'adiado', ok: false, adiado: 'reparo de SKU em andamento' });
  }
  // Codex (#105): a noturna chama esta função DIRETO, sem passar pelas rotas — então a trava
  // do canário precisa morar aqui dentro, senão o backfill agendado dispara enquanto o
  // canário consulta o Bling e recria a disputa de cota que este PR existe pra evitar.
  /* 23/10 (Codex #731): quem chama com ctx (a GOOD) traz o canário DELE — este módulo só conhece o da Girassol */
  if (_ctx ? (typeof _ctx.canarioRodando === 'function' && _ctx.canarioRodando()) : _canario.rodando) {
    console.log('[BACKFILL] adiado: o canário está conferindo o Bling (desde ' + _canario.desde + ')');
    return { ok: false, desfecho: 'adiado', msg: 'canário conferindo o Bling agora — backfill adiado' };
  }
  /* 29/10: a caça da Magalu (agora nas três) apaga e grava linhas da Magalu no histórico da empresa — o backfill não começa
     com ela rodando (a AMB já travava, pela vaga dela). A Girassol olha a dela; quem chama com contexto diz a sua. */
  if ((_ctx && typeof _ctx.cacaMagaluRodando === 'function') ? _ctx.cacaMagaluRodando() : (!_ctx && _cacaMgGir.estado().rodando)) {
    console.log('[BACKFILL] adiado: a caça da Magalu está gravando no histórico');
    return { ok: false, desfecho: 'adiado', msg: 'caça da Magalu gravando agora — backfill adiado' };
  }
  if(_backfill.rodando) return Object.assign({}, _backfill, { desfecho: 'ja_rodando', ok: false,
    msg: 'ja existe um backfill em andamento (' + (_backfill.empresa || '?') + ' ' + (_backfill.de || '') + '->' + (_backfill.ate || '') + ')' });
  _reiniciarEstadoBackfill(_backfill, { rodando:true, empresa, de, ate, pagina:0, pedidos:0, itens:0, gravados:0, erros:0, fase:'preparando', inicio:new Date().toISOString(), fim:null, msg:'' });
  /* 23/10: o banco tem a TROCA SEGURA (tabela de rascunho + função)? Pergunta ANTES de gastar o Bling — o ano da GOOD
     queimou 5 fatias de cota e parou no fim de cada uma por falta do script no Supabase dela. Não preparado é conclusivo:
     aborta já, com a mesma mensagem, e o plano (lib/backfill-fatiado) pausa sozinho. "Não sei" (rede/5xx) segue. */
  try {
    const _pp = await require('./troca-periodo-historico').bancoPreparado({ empresa: empresa, supaReq: _supaReq });
    if (_pp && _pp.nao_preparado) {
      _backfill.fase = 'abortado'; _backfill.erros++; _backfill.msg = _pp.msg;
      _backfill.rodando = false; _backfill.fim = new Date().toISOString();
      console.log('[BACKFILL] ' + _pp.msg);
      return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false, transitorio: false, nao_preparado: true });
    }
  } catch (e) { /* não sei: segue — a troca no fim confere de novo */ }
  let _sc = { ids: [] };   /* 14/10 (6.1): situacoes de cancelamento DESTA empresa (cache por empresa) */
  /* 29/10 (Codex #770): quem chama com contexto diz o resolver DELA (a AMB tem o cache e o env AMBBKP_SIT_CANCELADO próprios) */
  try { _sc = await ((_ctx && typeof _ctx.garantirSitCancel === 'function') ? _ctx.garantirSitCancel(async p2 => await _blingGet(p2)) : garantirSitCancel(async p2 => await _blingGet(p2), empresa)); } catch (e) {}
  const jaNoBling = new Set();   // 02/08: números de venda que o Bling JÁ trouxe — impede duplicar quando o ML entrar depois   // 01/08: IDs de cancelamento p/ o filtro abaixo
  const _freBling = {};          /* Codex #878 (4º): o frete que o pedido do BLING levou nesta rodada, pelo número da loja — a irmã que veio direto do ML não paga o mesmo envio de novo */
  /* Codex #391 (2ª leitura, P1): tombstone da varredura de cancelados (lib/imposto-cancelados)
     — pedidos que a SHOPEE já cancelou e o Bling, por ser espelho, pode não ter acompanhado.
     Sem consultar isso aqui, o backfill reconstrói o período só pela situação do Bling e traz
     de volta a venda fantasma (faturamento + imposto), inclusive fora da janela de 45 dias
     que a varredura cobre. */
  const canceladosMkt = new Set(Object.keys(_readJson(path.join(_CACHE_DIR, '_cancelados_shopee.json'), {})));
  const dorme = ms => new Promise(r=>setTimeout(r,ms));
  try {
    const custos = _readJson(path.join(_CACHE_DIR,'_custos.json'), {});
    const cfg = _readJson(path.join(_CACHE_DIR,'_config-fiscal.json'), {aliquotas:{}});
    // cascata da comissao: mapa do faturamento oficial (de graca, ja esta no disco) + token do ML
    const { com: comBill, fre: freBill } = _D.mapasBilling ? await _D.mapasBilling() : { com: {}, fre: {} };
    // 05/08: o token do ML vale ~6h e a rodada do ano leva ~6h — pegar UMA vez no começo
    // fazia o fim da varredura rodar com token vencido e o _feeMLLeve devolver 0 CALADO.
    // Agora renova a cada 2h (o garantirTokenML já cuida do refresh de verdade).
    let tkFee = null, tkFeeEm = 0;
    const tokenFee = async () => {
      if (tkFee && (Date.now() - tkFeeEm) < 2 * 3600 * 1000) return tkFee;
      try { if (!_D.garantirTokenML) return null; tkFee = await _D.garantirTokenML(); tkFeeEm = Date.now(); }
      catch (e) { console.log('[BACKFILL] token do ML indisponível: ' + e.message); }
      return tkFee;
    };
    await tokenFee();
    _backfill.comissao = { bling: 0, billing: 0, sale_fee: 0, zero: 0, billing_no_mapa: Object.keys(comBill).length, token_ml: tkFee ? 'ok' : 'sem token' };
    _backfill.frete = { bling: 0, billing: 0, escrow: 0, zero: 0, billing_no_mapa: Object.keys(freBill).length };
    // ── TIKTOK (15/08): tarifa REAL do marketplace, medida e conferida ─────────────
    // O TikTok era o último canal grande sem conferência: a tarifa vinha do Bling e
    // ninguém sabia se batia. Medido em julho/2026 na Girassol: o Bling dava R$ 4.752
    // e a tarifa real é **R$ 11.286 (27,5%)** — R$ 6.534 de custo invisível, inflando a
    // margem do canal. A conta do TikTok é `R$ 2,00 fixo + 12%`, e boa parte do que falta
    // é COMISSÃO DE AFILIADO (creators), que não chega ao Bling.
    // O arquivo é populado por /tiktok/financeiro-coletar (lib/tiktok-financeiro.js).
    const _tkArq = require('path').join(process.env.TIKTOK_CACHE_DIR || '/data', '_tiktok_financeiro_' + empresa + '.json');   /* 14/10 (6.1): o arquivo da EMPRESA, nao o da Girassol */
    let _tkPedidos = {};
    try { _tkPedidos = (JSON.parse(require('fs').readFileSync(_tkArq, 'utf8')) || {}).pedidos || {}; } catch (e) { _tkPedidos = {}; }
    /* 25/12: o que o ML repassa pelo envio no Flex, do extrato do Mercado Pago (lib/checkout/flex-repasse-mp) */
    const _repasseFlex = require('./flex-repasse-mp').criar({ empresa, CACHE_DIR: _CACHE_DIR, de, ate, fetch: _ctx && _ctx.fetchMP });
    _backfill.flex_ml = _repasseFlex.estado;
    /* 27/12: o frete que o ML já disse, venda por venda, quando a fatura não tinha a linha (lib/checkout/ml-frete-que-faltava) */
    const _freteMl = require('./ml-frete-que-faltava').doLivro(_CACHE_DIR, de, ate, 10);
    const _freteAmz = require('./amazon-frete').doDisco({ CACHE_DIR: _CACHE_DIR, readJson: _readJson });   /* 27/12: o que a Amazon cobra pelo envio, pela tabela */
    _backfill.tiktok = { pedidos_no_arquivo: Object.keys(_tkPedidos).length, usados: 0, sem_dado: 0,
      tarifa_que_o_bling_dava: 0, tarifa_somada: 0, frete_liquido_visto: 0 };
    _backfill.shopee = { escrow_fechou: 0, escrow_com_sobra: 0, escrow_sem_resposta: 0, escrow_erro: 0,
                         sem_repasse_por_dia: {},   /* 27/10: os dias com pedido da Shopee SEM repasse — a madrugada refaz (lib/checkout/repasse-pendente) */
                         comissao_somada: 0, comissao_que_o_bling_dava: 0, frete_liquido_visto: 0,
                         modo: SHOPEE_TODOS ? 'todos os pedidos' : 'so quando o Bling nao trouxe taxa' };
    /* 29/10 (3b): a alíquota de RESERVA (mês sem apurada nem tabela) é da empresa — a AMB usava 14,1; sem dizer, 15 (a da Girassol) */
  const _ALIQ_RESERVA = (_ctx && _ctx.aliqReserva != null && isFinite(Number(_ctx.aliqReserva))) ? Number(_ctx.aliqReserva) : 15;
  const aliqBk = mes => ((cfg.aliquotas && Number(cfg.aliquotas[mes]) > 0) ? Number(cfg.aliquotas[mes]) : (_ALIQ_BK[mes]!=null?_ALIQ_BK[mes]:_ALIQ_RESERVA));   // salvo <= 0 não é configuração: cai no padrão
  const pctDaVenda = require('./imposto-da-venda').praGravar(_CACHE_DIR, ate, (m) => { _spoolFalhou = m; }); if (_spoolFalhou) throw new Error('ABORTADO: ' + _spoolFalhou + ' — nada foi apagado');   /* 01/01/2027: no Lucro Presumido, o % do estado do cliente; nos outros meses, a alíquota do mês. Sem a conta, a rodada não troca o período (a trava do temporário, lá embaixo; Codex #2699) */
    // 11/08 (herdado da AMB, achado pelo Codex): NADA é apagado antes da coleta terminar.
    // A versão antiga deletava o período aqui e gravava página a página — uma queda do Bling
    // no meio deixava o histórico MEIO VAZIO. Foi exatamente o que aconteceu em 03/08 e
    // sumiu com 5.813 pedidos. Agora a varredura ACUMULA tudo; o DELETE + gravação só
    // acontecem no fim, com a coleta completa em mãos. Falhou no meio? Aborta sem apagar.
    _backfill.fase = 'varrendo';
    let buffer = [];
    /* 03/09 — ESTOQUE EM DISCO, NÃO EM MEMÓRIA. Três quedas do serviço hoje (status 134 =
       heap do Node estourou), sempre ~2h30 depois do backfill da Girassol começar: um mês
       dela são ~2.300 pedidos com detalhe, itens, custo e tarifa, tudo acumulado num array
       até a gravação do fim. E como é o mesmo processo, derrubava checkout, dashboard, tudo.
       O desenho "acumula tudo, grava no fim" fica — ele existe por um motivo bom (03/08: o
       DELETE no começo + falha no meio perdeu 5.813 pedidos) e a guarda dos 60% precisa do
       total antes de apagar. O que muda é ONDE acumula: cada flush escreve as linhas num
       arquivo JSONL temporário; no fim, conta, confere a guarda, apaga o período e regrava
       lendo o arquivo em lotes de 200. RAM constante, segurança igual. */
    /* Codex #325: rodada que MORREU (queda do processo) não passa por nenhum return — o
       spool dela fica. Varre e apaga os órfãos antes de começar, pra não acumular no cache. */
    try { for (const f of fs.readdirSync(_CACHE_DIR)) if (/^_backfill_estoque_/.test(f)) { try { fs.unlinkSync(path.join(_CACHE_DIR, f)); } catch (e) {} } } catch (e) {}
    const arqEstoque = _arqEstoqueAtual = path.join(_CACHE_DIR, '_backfill_estoque_' + empresa + '_' + de + '.jsonl');
    try { fs.mkdirSync(_CACHE_DIR, { recursive: true }); fs.writeFileSync(arqEstoque, ''); } catch (e) {}
    let coletados = 0;
    const flush = async () => {
      if(!buffer.length) return;
      /* Codex #325: se o append falhar (disco cheio), NÃO pode ser engolido pelo catch de
         marketplace e seguir pro DELETE com o spool incompleto. Marca fatal e aborta. */
      try { fs.appendFileSync(arqEstoque, buffer.map(it => JSON.stringify(it)).join('\n') + '\n'); }
      catch (e) { _spoolFalhou = 'não deu pra gravar o temporário em disco: ' + String(e.message || e).slice(0, 120); throw e; }
      coletados += buffer.length;
      _backfill.coletados = coletados;
      buffer = [];
    };
    /* lê o arquivo em lotes, sem carregar tudo de uma vez */
    /* Codex #325: ler em STREAM, linha a linha — a versão anterior fazia readFileSync do
       arquivo inteiro numa string, então o pico de memória continuava crescendo com o mês, e
       o PR existe justamente pra parar o status 134. Também VALIDA cada linha: uma linha
       truncada (disco cheio, queda no meio do append) é erro declarado, não JSON.parse
       explodindo depois do DELETE. */
    const lerLotes = async function* (tamanho) {
      const rlmod = require('readline');
      const rl = rlmod.createInterface({ input: fs.createReadStream(arqEstoque, { encoding: 'utf8' }), crlfDelay: Infinity });
      let lote = [], n = 0;
      for await (const linha of rl) {
        if (!linha) continue;
        n++;
        let obj;
        try { obj = JSON.parse(linha); } catch (e) { throw new Error('spool corrompido na linha ' + n + ' — nada foi apagado'); }
        lote.push(obj);
        if (lote.length >= tamanho) { yield lote; lote = []; }
      }
      if (lote.length) yield lote;
    };
    /* Codex #325: conferir o spool INTEIRO antes de apagar o período — se uma linha estiver
       truncada, descobrir depois do DELETE deixaria o mês vazio. */
    const validarSpool = async () => {
      let n = 0;
      for await (const lote of lerLotes(500)) n += lote.length;
      return n;
    };
    let foraDoPeriodo = 0;
    /* 14/11 — O DIA DA VENDA DO MERCADO LIVRE É O DE BRASÍLIA (o caso e a regra estão em lib/checkout/dia-venda-ml.js). O ML
       diz, de uma vez, a hora real das vendas da janela; a lista do Bling começa UM DIA ANTES, porque a venda da primeira
       hora do dia aparece nele com a data da véspera. Sem a lista do ML (sem token, ML fora do ar) ninguém muda de dia:
       vale a data do Bling, como sempre — e a borda da janela continua protegida pela consulta à base. */
    const _dvml = require('./dia-venda-ml');
    const _deLista = _dvml.diaAnterior(de);
    const _diasML = await _dvml.mapaDosDias({ fetch, token: await tokenFee(), de, ate, dorme });
    _backfill.dia_ml = { vendas_lidas_no_ml: _diasML.lidas, lista_completa: _diasML.completo, mudaram_de_dia: 0, ficaram_onde_estavam: 0 };
    if (_diasML.motivo) _backfill.dia_ml.sem_lista_porque = _diasML.motivo;
    let _bordaFalhou = null;       /* não deu pra conferir a borda da janela na base — ou a lista das vendas diretas do ML veio pela metade: fatal, como o temporário em disco */
    let _mlDiretasNoMeio = false;  /* Codex #878 (3º): do vendedor achado no ML em diante, qualquer queda do bloco das vendas diretas deixa a lista pela metade (a última coisa que o bloco faz é gravá-las) */
    let _cobradoMg = null, _codigosMg = null;   /* o que o Magalu cobrou: o cofre, o banco, as medidas e o nível são lidos 1× por rodada */
    let _fonteMagaluFalhou = null;  /* 15/11 (Codex P1 nº 3): a caça da Magalu falhou ou veio pela metade — a troca do período apagaria as vendas que SÓ ela tem */
    for(let pg=1; pg<=500; pg++){
      _backfill.pagina = pg;
      // 03/08 — A RODADA DA MADRUGADA PAROU NA PÁGINA 48 e "concluiu" como se tivesse acabado:
      // uma falha do Bling (429/instabilidade) devolvia lista vazia e o break entendia como fim.
      // Como o DELETE já tinha apagado o período, 5.813 pedidos sumiram do histórico.
      // AGORA: a MESMA página é tentada até 6x com esperas crescentes; se esgotar, a rodada vira
      // ERRO EXPLÍCITO (fase='erro') em vez de fingir sucesso — aí é só rodar de novo.
      let lista = null;
      /* 03/09 — RATE LIMIT DO BLING: a rodada do ano da Girassol abortou em janeiro depois de
         2h30 (página 25, 6 falhas seguidas, 30 pedidos sem detalhe). Não era bug: a Girassol
         tem ~2.300 pedidos/mês e depois de horas batendo na API o Bling passa a recusar (429).
         As 6 tentativas somavam ~3 min de espera — pouco pra um limite que dura mais. Agora
         429 tem tratamento próprio: espera LONGA (2, 4, 8 min) e só desiste se o Bling não
         voltar mesmo. Outras falhas (5xx, rede) mantêm as esperas curtas de antes. */
      let esperas429 = 0, ultimoStatusLista = null;
      for (let tent = 1; tent <= 6; tent++) {
        const r = await _blingGet('/pedidos/vendas?dataInicial='+_deLista+'&dataFinal='+ate+'&pagina='+pg+'&limite=100');
        if (r && r.ok) { lista = (r.data && r.data.data) || []; break; }
        ultimoStatusLista = r && r.status;
        /* 23/09 (retomada do #324): só espera 2/4/8 min quando é limite REAL do Bling. Antes
           bastava o status 429, que a função também devolvia pra rede caída — e aí uma queda
           de rede custava ~14 min por página sem ajudar. `limite` vem do blingGet; resposta
           sem o campo (chamador antigo) mantém o comportamento de antes. */
        const ehLimite = r && (r.status === 429) && (r.limite !== false);
        if (ehLimite && esperas429 < 3) {
          esperas429++;
          const esperaL = [120, 240, 480][esperas429 - 1] * 1000;
          console.log('[BACKFILL] página ' + pg + ': rate limit do Bling — aguardando ' + (esperaL/60000) + ' min (' + esperas429 + '/3)');
          _backfill.msg = 'página ' + pg + ': limite do Bling, aguardando ' + (esperaL/60000) + ' min (' + esperas429 + '/3)';
          await dorme(esperaL);
          tent--;   // a espera longa não gasta uma das 6 tentativas normais
          continue;
        }
        const espera = [5, 10, 20, 40, 60, 60][tent - 1] * 1000;
        console.log('[BACKFILL] página ' + pg + ' falhou (HTTP ' + (r && r.status) + ') — tentativa ' + tent + '/6, aguardando ' + (espera/1000) + 's');
        _backfill.msg = 'página ' + pg + ': tentativa ' + tent + '/6 após HTTP ' + (r && r.status);
        await dorme(espera);
      }
      if (lista === null) {
        _backfill.fase = 'erro';
        _backfill.msg = 'a página ' + pg + ' falhou 6 vezes seguidas — rodada ABORTADA e NADA foi apagado: o histórico antigo do período continua inteiro. Rode de novo mais tarde.';
        console.log('[BACKFILL] ✗ abortado na página ' + pg + ' — histórico do período ficou incompleto, rode de novo');
        _backfill.rodando = false; _backfill.fim = new Date().toISOString();
        /* `transitorio`: só as duas saídas por Bling limitado/instável (esta e a do detalhe, abaixo)
           melhoram com o tempo. As outras 'abortado' (sanidade <60%, spool, disco) são
           determinísticas — esperar não conserta, e quem retenta sozinho (GOOD) usa esta marca. */
        /* Codex #548: só é passageiro se o último status for limite/rede (429, 0) ou 5xx; 400/403/404
           e afins são determinísticos e esperar não resolve */
        /* 408 entra junto (acréscimo meu sobre a versão do claude[bot]): Request Timeout é
           espera estourada, não recusa — melhora com o tempo igual ao 429 e aos 5xx. Sem ele,
           um mês que só demorou demais seria dado como determinístico e nunca retentado. */
        const _transLista = ultimoStatusLista == null || ultimoStatusLista === 429 || ultimoStatusLista === 408 || ultimoStatusLista === 0 || ultimoStatusLista >= 500;
        _limparSpool(); return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false, transitorio: _transLista });
      }
      if(!lista.length) break;
      // ── b122 (06/08): ESCROW EM LOTE, POR PÁGINA ────────────────────────────────
      // Antes era 1 chamada por pedido de Shopee: no ano dá ~6 mil chamadas e umas 2h a
      // mais na rodada. A LISTAGEM do Bling já traz o numeroLoja, então dá pra pedir o
      // escrow de até 50 de uma vez ANTES do laço e depois só consultar o mapa.
      // Como reconheço a Shopee sem ter o detalhe ainda: o order_sn dela é alfanumérico
      // (260806KAS5H5JM) — ML, TikTok e Magalu são só dígitos, e Amazon tem hífen.
      // Se algum não for Shopee a API não devolve nada e o pedido cai no caminho antigo,
      // de um em um. Nada quebra; no pior caso fica lento como era.
      let escrowPg = {};
      // Codex (#686): sem provedor de escrow (GOOD) nao ha o que consultar nem esperar —
      // nada de 'escrow_sem_resposta' falso nem dorme 160/400 ms sem chamada.
      const _temEscrow = !!(_D.escrowEmLote || _D.escrowDoPedido);
      try {
        const snsPg = lista.filter(x => x && String(x.data || '').slice(0, 10) !== _deLista).map(x => String((x && x.numeroLoja) || '').trim())
          .filter(sn => sn && sn.length >= 10 && sn.length <= 20 && /^[0-9A-Za-z]+$/.test(sn) && !/^\d+$/.test(sn));
        for (let i = 0; _D.escrowEmLote && i < snsPg.length; i += 50) {
          const parte = await _D.escrowEmLote(snsPg.slice(i, i + 50));
          Object.assign(escrowPg, parte || {});
          if (snsPg.length > 50) await dorme(400);
        }
        if (Object.keys(escrowPg).length && _backfill.shopee) {
          _backfill.shopee.pelo_lote = (_backfill.shopee.pelo_lote || 0) + Object.keys(escrowPg).length;
        }
      } catch (e) { console.log('[BACKFILL] escrow em lote falhou nesta página (segue 1-a-1): ' + e.message); }
      /* 14/11: as vendas do ML desta página que ENCOSTAM NA BORDA da janela — onde a base já as tem. Só o ML muda de dia;
         os outros canais nem são consultados (`null`) e seguem pela data do Bling, como sempre. */
      const _vendaML = (x) => {
        const nlx = String((x && x.numeroLoja) || '').trim(), realx = _diasML.diaDe(nlx);
        if (!realx && ((_D.LOJA_MKT || {})[String((x && x.loja && x.loja.id) || '')] || _inferCanal(nlx || null)) !== 'ml') return null;
        return { antigo: String((x && x.data) || '').slice(0, 10), real: realx, numero: String(x.numero != null ? x.numero : x.id), lojas: [nlx].concat(_diasML.idsDe(nlx)) };
      };
      const _copiasPg = await _dvml.copiasNaBase({ supaReq: _supaReq, empresa, de, ate, vendas: lista.filter(x => x && x.id != null).map(_vendaML).filter(Boolean) });
      if (!_copiasPg.ok) {
        _backfill.fase = 'erro';
        _backfill.msg = 'não consegui conferir na base as vendas da borda da janela (' + _copiasPg.erro + ') — rodada ABORTADA e NADA foi apagado: o histórico antigo do período continua inteiro. Rode de novo mais tarde.';
        console.log('[BACKFILL] ✗ abortado na página ' + pg + ' — ' + _backfill.msg);
        _backfill.rodando = false; _backfill.fim = new Date().toISOString();
        _limparSpool(); return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false, transitorio: true });
      }
      for(const p of lista){
        if(!p || p.id==null) continue;
        const dtP = String(p.data||'').slice(0,10);
        // 03/08 — REGISTRA A VENDA AQUI, ANTES de qualquer descarte. O laço pula pedido em 4
        // casos (fora do período, cancelado, sem detalhe, sem itens) e nenhum deles chegava ao
        // jaNoBling. Resultado: pedido CANCELADO no Bling era pulado, o ML ainda o dava como
        // "paid", e a parte do marketplace o trazia de volta — desfazendo a limpeza de cancelados.
        // Agora basta o Bling CONHECER a venda pra que o ML não a acrescente.
        const nl0 = String((p && p.numeroLoja) || '').trim();
        if (nl0) jaNoBling.add(nl0);
        if(dtP && (dtP < _deLista || dtP > ate)){ foraDoPeriodo++; continue; }   // TRAVA: só o período pedido (caso o filtro do Bling falhe)
        /* 14/11: a véspera está na lista de propósito (acima) — dela só entra a venda do ML que, na hora de Brasília, é
           do período. Pra venda do ML quem decide o dia é a peça (`_dec`); pros outros canais é a data do Bling, como sempre. */
        const _vP = _vendaML(p);
        const _cP = _vP ? _copiasPg.de(_vP) : null;
        const _dec = _vP ? _dvml.decidir({ antigo: _vP.antigo, real: _vP.real, de, ate, copias: _cP && _cP.inteiras, pedacos: _cP && _cP.pedacos })
                         : { incluir: !dtP || dtP >= de, dia: null, pelo_bling: true };
        if (!_dec.incluir) { if (_vP && _vP.real) _backfill.dia_ml.ficaram_onde_estavam++; continue; }
        if (!_dec.pelo_bling && _dec.dia !== dtP) _backfill.dia_ml.mudaram_de_dia++;
        if (_dec.em_dois_dias) _backfill.dia_ml.carrinho_em_dois_dias = (_backfill.dia_ml.carrinho_em_dois_dias || 0) + 1;   /* parte do carrinho segue dobrada até o dia vizinho ser refeito */
        // 01/08 — CONSERTADO: o teste antigo era /cancel/i em situacao.valor, mas o Bling manda
        // valor NUMÉRICO (0/1) e não manda nome na listagem — nunca dava true, e cancelado entrava
        // no histórico somando faturamento e lucro. Agora compara com os IDs descobertos no Bling.
        if (_sc.ids.length && _sc.ids.indexOf(Number(p.situacao && p.situacao.id)) >= 0) { _backfill.cancelados = (_backfill.cancelados||0) + 1; continue; }
        // Codex #391 (2ª leitura, P1): o Bling é espelho — se a Shopee já cancelou e o Bling
        // não acompanhou, a checagem acima não pega. O tombstone gravado pela varredura de
        // cancelados (marcarCanceladoMkt) é a segunda checagem, pela fonte da verdade.
        if (nl0 && require('./cancelados-empresa').cancelouNoMarketplace(canceladosMkt, nl0, (_D.LOJA_MKT || {})[String((p.loja && p.loja.id) || '')])) { _backfill.cancelados = (_backfill.cancelados||0) + 1; continue; }
        _backfill.pedidos++;
        // ── 05/08: RETRY NO DETALHE (o buraco que faltava) ────────────────────────────
        // A LISTAGEM já era tentada 6x desde o b104, mas o DETALHE de cada pedido era uma
        // tentativa só: um 429 ou 504 do Bling e o pedido era PULADO CALADO (erros++ e segue),
        // ficando de fora do histórico numa rodada que termina "concluido". Numa varredura do
        // ano são ~20 mil detalhes a 2,3 req/s durante 6h — dava pra perder dezenas assim.
        // (Foi o que produziu o `erros: 1` da rodada de 10/02.)
        /* 23/09 (retomada do #324 — esta é a parte GRAVE): a listagem ganhou 2/4/8 MINUTOS no
           limite do Bling, mas o detalhe seguia com 3/8/20/40 SEGUNDOS. Se o limite pegasse
           aqui, as 4 tentativas queimavam em ~71s, o pedido virava `sem_detalhe` — e a rodada
           SEGUIA até o DELETE, substituindo o histórico antigo por um novo COM BURACOS.
           Foram 30 assim em janeiro; numa rodada do ano seriam centenas.
           Agora o limite REAL aqui espera igual à listagem, e a varredura continua inteira. */
        let det=null;
        let esperas429det = 0;
        for (let td = 1; td <= 4; td++) {
          let _rdet = null;
          try { const rd = await _blingGet('/pedidos/vendas/'+p.id); _rdet = rd; det = (rd&&rd.ok&&rd.data&&rd.data.data)||null; } catch(e){}
          if (det) break;
          if (_rdet && _rdet.status === 429 && _rdet.limite !== false && esperas429det < 3) {
            esperas429det++;
            const espL = [120, 240, 480][esperas429det - 1] * 1000;
            console.log('[BACKFILL] detalhe do pedido ' + p.id + ': limite do Bling — aguardando ' + (espL/60000) + ' min');
            _backfill.msg = 'detalhe do pedido ' + p.id + ': limite do Bling, aguardando ' + (espL/60000) + ' min';
            await dorme(espL);
            td--;   // a espera longa não gasta uma das 4 tentativas normais
            continue;
          }
          const espD = [3, 8, 20, 40][td - 1] * 1000;
          console.log('[BACKFILL] detalhe do pedido ' + p.id + ' falhou — tentativa ' + td + '/4, aguardando ' + (espD/1000) + 's');
          _backfill.msg = 'detalhe do pedido ' + p.id + ': tentativa ' + td + '/4';
          await dorme(espD);
        }
        await dorme(430);   // rate limit do Bling (~2,3 req/s)
        if(!det){
          // Codex #516 (P1): esgotar as 3 esperas longas E AINDA ASSIM continuar 429/limite
          // é o Bling seguindo limitado por mais de ~14 min — não um pedido isolado com
          // problema. Deixar a rodada seguir até o DELETE reproduziria o BURACO que este PR
          // existe pra evitar. Aborta como a listagem já faz: nada é apagado, roda de novo.
          if (esperas429det >= 3) {
            _backfill.fase = 'erro';
            _backfill.msg = 'detalhe do pedido ' + p.id + ': limite do Bling persistente (>14 min) — rodada ABORTADA e NADA foi apagado: o histórico antigo do período continua inteiro. Rode de novo mais tarde.';
            console.log('[BACKFILL] ✗ abortado no detalhe do pedido ' + p.id + ' — limite do Bling persistente, histórico do período ficou incompleto, rode de novo');
            _backfill.rodando = false; _backfill.fim = new Date().toISOString();
            _limparSpool(); return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false, transitorio: true });
          }
          _backfill.erros++;
          if (!_backfill.sem_detalhe) _backfill.sem_detalhe = [];
          if (_backfill.sem_detalhe.length < 30) _backfill.sem_detalhe.push(p.id);   // quais pedidos ficaram de fora
          console.log('[BACKFILL] ✗ pedido ' + p.id + ' ficou SEM DETALHE depois de 4 tentativas — fora do histórico');
          continue;
        }
        const itens = (det.itens||[]).map(i=>({ sku:((i.codigo||(i.produto&&i.produto.codigo)||'')+'').trim()||null, desc:((i.descricao||(i.produto&&i.produto.nome)||'')+'').slice(0,180), qtd:Number(i.quantidade||1), vt: Math.round(Number(i.valor||0)*Number(i.quantidade||1)*100)/100 }));
        if(!itens.length) continue;
        const somaProd = itens.reduce((s,i)=>s+i.vt,0) || 1;
        // 01/08 — pedido com det.total ZERADO no Bling (visto no 100705, Shopee 28/02: a NF existe
        // e vale 29,90, mas o total do PEDIDO veio 0). Como o imposto é % sobre esse total, ele saía
        // zero e o pedido aparecia eternamente como "sem alíquota". Nesses casos usamos a soma dos
        // ITENS, que é o valor real da venda. Re-rodar o backfill não resolvia: relia o mesmo zero.
        let total = Number(det.total)||0;
        if (!(total > 0)) {
          const somaItens = itens.reduce((s2,i2)=>s2+(Number(i2.vt)||0),0);
          if (somaItens > 0) { total = Math.round(somaItens*100)/100;
            console.log('[BACKFILL] pedido '+(det.numero||det.id)+': total do Bling veio 0 — usando a soma dos itens ('+total+')'); }
        }
        let comissao = Number((det.taxas&&det.taxas.taxaComissao)||0);
        let frete = Number((det.taxas&&det.taxas.custoFrete)||0);
        const dataV = (!_dec.pelo_bling && _dec.dia) ? _dec.dia : ((String(det.dataEmissao||det.data||p.data||'').slice(0,10)) || null);   /* 14/11: do ML, o dia de Brasília */
        const ljId = String((det.loja&&det.loja.id)||(p.loja&&p.loja.id)||'');
        const nl = det.numeroPedidoLoja || p.numeroLoja || null;
        /* 22/10: a OLIST vem da configuração da empresa (lib/checkout/config-empresa) — só a Girassol e a GOOD venderam
           por ela (encerrou); a AMB e empresa nova não têm, e o "ORD" no começo do número deixa de valer pra elas */
        const _olistCfg = require('./config-empresa').configCheckout(empresa || 'girassol').olist;
        const ehOlist = !!_olistCfg && ((_olistCfg.lojaBling && ljId === _olistCfg.lojaBling) || /^ORD/i.test(String(nl||'')));   // OLIST: loja dela no Bling + nº começa com "ORD"
        const canal = ehOlist ? 'olist' : ((_D.LOJA_MKT || {})[ljId] || _inferCanal(nl));
        /* 29/10 (3b, vinha da AMB): o diagnóstico da UF — quantos pedidos saíram com e sem estado, e o 1º sem, com as chaves
           que o Bling mandou (foi assim que se achou o transporte.etiqueta.uf que só existe depois da etiqueta) */
        if (!_backfill.uf) _backfill.uf = { com: 0, sem: 0, exemplo_sem: null };
        // 17/08 — a UF passa a ser gravada no histórico. O card "Vendas por Estado" era o
        // último que lia SÓ o cache do checkout (~6 dias): em Mês/Ano mostrava um pedaço do
        // período como se fosse o todo. A UF já vinha no pedido do Bling; só não era guardada.
        // ⚠️ precisa da coluna: alter table vendas_historico add column if not exists uf text;
        const ufPed = (function(){
          // 17/08 — MEDIDO: `transporte.etiqueta.uf` só existe depois que a etiqueta é gerada,
          // e o backfill varre TODOS os pedidos (inclusive os de hoje, ainda sem etiqueta) —
          // por isso os 26 pedidos do primeiro teste vieram sem estado. O endereço de entrega
          // e o do cliente já estão no mesmo detalhe: servem de reserva, nessa ordem.
          const t = det.transporte || {};
          const cand = (t.etiqueta && t.etiqueta.uf)
            || (t.endereco && t.endereco.uf)
            || (det.contato && det.contato.endereco && (det.contato.endereco.uf || det.contato.endereco.estado))
            || (det.cliente && det.cliente.uf) || '';
          // duas letras não bastam: "Brasil" viraria "BR". Só passa sigla de estado de verdade.
          const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
          const s = String(cand || '').trim().toUpperCase().slice(0, 2);
          const achou = UFS.indexOf(s) >= 0 ? s : null;
          if (achou) _backfill.uf.com++;
          else {
            _backfill.uf.sem++;
            if (!_backfill.uf.exemplo_sem) {
              _backfill.uf.exemplo_sem = {
                pedido: det.numero || det.id || null,
                tem_transporte: !!det.transporte,
                chaves_transporte: det.transporte ? Object.keys(det.transporte) : null,
                tem_etiqueta: !!(det.transporte && det.transporte.etiqueta),
                chaves_etiqueta: (det.transporte && det.transporte.etiqueta) ? Object.keys(det.transporte.etiqueta) : null,
                valor_bruto: String((t.etiqueta && t.etiqueta.uf) || '') || null
              };
            }
          }
          return achou;
        })();
        const imposto = total * pctDaVenda(dataV, ufPed, aliqBk, det.numero!=null?det.numero:p.numero)/100;
        // ── CASCATA (04/08): billing → sale_fee → o zero do Bling ──────────────────────
        let comFonte = (comissao > 0) ? 'bling' : 'zero';
        /* 25/12/2026 — MAGALU: o que o Magalu COBROU (o cofre), e não a taxa e o frete do Bling; sem o pedido lá, a regra medida nas vendas da loja
           (lib/checkout/magalu-cobrado). O do Bling só fica quando não há nenhum dos dois, e aí é estimado. */
        let _cobMg = null;
        if (canal === 'magalu') {
          if (!_cobradoMg) _cobradoMg = require('./magalu-cobrado').criar({ empresa, CACHE_DIR: _CACHE_DIR, readJson: _readJson, lerBanco: _D.magaluFreteSkuLer, cofre: _ctx && _ctx.cofreMagalu, tolerante: true, aviso: (m) => { _backfill.msg_cofre_magalu = m; console.log('[BACKFILL] Magalu: ' + m + ' — comissão e frete saem da regra (estimados)'); } });
          /* (Codex #1877) o Bling às vezes grava o UUID do Magalu: traduz pro código, perguntando ao Magalu uma vez por rodada e só se aparecer */
          let codMg = nl;
          if (nl && !require('./magalu-cobrado').temCodigo(nl)) {
            if (!_codigosMg) {
              try { _codigosMg = await require('./magalu-cobrado').codigosDoPeriodo({ fetch, de, ate, magaluEmpresa: (() => { const c = require('./config-empresa').configCheckout(empresa); return c.ler(c.vendasDia.magEmpresa) || empresa; })() }); }
              catch (e) { _codigosMg = {}; _backfill.msg_codigos_magalu = String((e && e.message) || e).slice(0, 160); }
            }
            codMg = _codigosMg[String(nl).trim()] || nl;
          }
          _cobMg = _cobradoMg.doPedido(codMg, { dia: dataV, itens: itens.map((it) => ({ sku: it.sku, qtd: it.qtd, valor: it.vt })) });
          if (_cobMg.comissao != null) { comissao = _cobMg.comissao; }
          if (comissao > 0) comFonte = 'magalu_taxa';
          if (_cobMg.comissao_fonte === 'real') comFonte = 'magalu_financeiro';
        }
        let freteShopee = null;
        /* 04/09 — BILLING ANTES DO BLING (decisão do dono). Até aqui o billing só entrava
           quando a comissão estava zerada, então em abril/2026, com o Bling tendo trazido
           1.909 comissões, só 3 pedidos usaram o valor real: o resto ficou na ESTIMATIVA.
           O billing é o que o ML COBROU de fato — mesma régua que já usamos na Shopee (escrow)
           e no TikTok (extrato), onde o marketplace manda e o Bling é o palpite. Sem dado no
           billing, a cascata segue igual: sale_fee e depois o que o Bling deu. */
        if (canal === 'ml' && nl) {
          const cB = Number(comBill[String(nl).trim()] || 0);
          if (cB > 0) { comissao = cB; comFonte = 'billing'; }
          else if (!comissao || comissao <= 0) {
            const tkAgora = await tokenFee();
            const f = tkAgora ? await _feeMLLeve(nl, tkAgora) : 0;
            if (f > 0) { comissao = f; comFonte = 'sale_fee'; await dorme(120); }
          }
        }
        // ── CASCATA DA SHOPEE (06/08) — a identidade validada em 100 de 100 pedidos ────
        // Ao contrario do ML, aqui NAO existe billing de periodo: o escrow ja vem por
        // pedido e fechado. A conta, conferida ao centavo:
        //   tarifa = net_commission_fee + net_service_fee + seller_product_rebate
        //          + order_ams_commission_fee (afiliado) + campaign_fee + processamento
        //   frete do vendedor = max(0, -final_shipping_fee)   (negativo = custo dele)
        // O escrow vem do servico que e dono do token (nao duplicamos credencial).
        let freteTiktok = null;   // frete do vendedor pelo TikTok (null = canal não é TikTok / sem dado)
        // ── CASCATA DO TIKTOK (15/08) — mesma lógica da Shopee: o marketplace manda ────
        // A identidade `receita − tarifa + frete = repasse` fechou em 100% dos pedidos de
        // julho (902 de 902). Diferente da Shopee, aqui NÃO se paga chamada por pedido: o
        // financeiro já foi coletado por extrato e está no arquivo, então é só consultar.
        // Só age quando existe dado daquele pedido — sem dado, mantém o que o Bling deu.
        if (canal === 'tiktok' && nl) {
          const tk = _tkPedidos[String(nl).trim()];
          if (tk && Number(tk.tarifa) > 0) {
            _backfill.tiktok.tarifa_que_o_bling_dava = Math.round((_backfill.tiktok.tarifa_que_o_bling_dava + Number(comissao || 0)) * 100) / 100;
            _backfill.tiktok.tarifa_somada = Math.round((_backfill.tiktok.tarifa_somada + Number(tk.tarifa)) * 100) / 100;
            _backfill.tiktok.frete_liquido_visto = Math.round((_backfill.tiktok.frete_liquido_visto + Number(tk.frete_liquido || 0)) * 100) / 100;
            _backfill.tiktok.usados++;
            comissao = Number(tk.tarifa);
            comFonte = 'tiktok';
            // frete: no TikTok o líquido já vem pronto (negativo = custo da loja). Positivo
            // significa que sobrou dinheiro de frete — nesse caso o custo é ZERO, nunca negativo.
            // ⚠️ `freFonte` só nasce mais abaixo — usar aqui quebraria o backfill inteiro
            // (TDZ, que o `node --check` NÃO pega). Guarda a decisão e aplica lá.
            // Codex (#106): frete líquido POSITIVO é dinheiro que sobrou pra loja. Zerar
            // jogava o crédito fora e subestimava a margem — a Shopee já grava o líquido
            // podendo ficar negativo. Aqui igual: crédito entra como frete negativo.
            const fLiq = Number(tk.frete_liquido || 0);
            freteTiktok = Math.round(-fLiq * 100) / 100;
          } else { _backfill.tiktok.sem_dado++; }
        }
        let shopFonte = null;
        if (_temEscrow && canal === 'shopee' && nl && (SHOPEE_TODOS || !comissao || comissao <= 0)) {
          try {
            let cEsc = escrowPg[String(nl).trim()] || null;   // já veio no lote da página?
            if (!cEsc) {
              const rEsc = _D.escrowDoPedido ? await _D.escrowDoPedido(nl) : null;
              cEsc = (rEsc && rEsc.ok && rEsc.dados) ? contasDoEscrow(rEsc.dados.resposta) : null;
            }
            if (cEsc && cEsc.tarifa > 0) {
              // quanto o escrow acrescenta em cima do que o Bling dava — a medida do buraco
              _backfill.shopee.comissao_que_o_bling_dava = Math.round((_backfill.shopee.comissao_que_o_bling_dava + Number(comissao || 0)) * 100) / 100;
              _backfill.shopee.comissao_somada = Math.round((_backfill.shopee.comissao_somada + cEsc.tarifa) * 100) / 100;
              comissao = cEsc.tarifa;
              comFonte = 'escrow';
              shopFonte = (Math.abs(cEsc.sobra) <= 0.02) ? 'escrow_fechou' : 'escrow_com_sobra';
              // ── 09/08: AS DUAS PONTAS DO FRETE DA SHOPEE, finalmente ────────────────
              // No b120 eu deixei o frete de fora de proposito, porque sobrescrever com o
              // liquido do escrow fazia o pedido FLEX perder o motoboy. A regra que faltava:
              //   frete do vendedor = MOTOBOY (so no flex, vem da config) + LIQUIDO do escrow
              // O liquido ja vem com o sinal certo do `contasDoEscrow`: positivo = saiu do
              // bolso, negativo = sobrou dinheiro de frete pra loja (subsidio da Shopee).
              // Caso real que provou a regra — 260805JQ6X1DUT: motoboy 9,00 e liquido -8,00.
              // O certo e 1,00. Antes do b120 dava -8,00 (errado) e no b120 ficou 9,00 (tambem
              // errado, ignorava o subsidio). Agora fecha.
              // Nunca fica negativo: se o subsidio for maior que o motoboy, o frete e ZERO e
              // o que sobrou ja esta na receita do pedido (o escrow paga isso por dentro).
              const _liqSh = Number(cEsc.frete_liquido_vendedor || 0) || 0;
              _backfill.shopee.frete_liquido_visto = Math.round(((_backfill.shopee.frete_liquido_visto || 0) + _liqSh) * 100) / 100;
              let _motoboy = 0;
              try {
                /* Codex #770: o classificador Flex é o da empresa (SHOPEE_LOGISTICA_FLEX_EMPRESAS vale por empresa) */
                if (((_ctx && typeof _ctx.ehFlex === 'function') ? _ctx.ehFlex : ehFlex)(servicoDoPedido(det))) {
                  const _cfgSh = _readJson(path.join(_CACHE_DIR, '_config-fiscal.json'), {});
                  const _fx = (_cfgSh && _cfgSh.flex) || {};
                  // P1 do Codex (09/08): eu caía pra ZERO quando a config nunca foi salva,
                  // mas o dashboard usa DEFAULT_FLEX = { ml:12, shopee:9, outros:9 }. Na Girassol
                  // não mordia (a config existe — o contador mostrou 8.442 de motoboy no ano),
                  // mas MORDERIA no porte pra AMB e GOOD, que nascem com config vazia: todo
                  // pedido Flex entraria com motoboy 0 e margem inflada. Agora o padrão é o mesmo.
                  const _v = (_fx.shopee != null) ? Number(_fx.shopee)
                           : ((_fx.geral != null) ? Number(_fx.geral) : 9);   // 9 = DEFAULT_FLEX.shopee
                  if (isFinite(_v) && _v > 0) _motoboy = _v;
                }
              } catch (e) {}
              // P2 do Codex (09/08): o `Math.max(0, ...)` jogava fora o que sobrava quando o
              // subsídio da Shopee era MAIOR que o motoboy. Eu tinha escrito que "o excedente já
              // está na receita" — ESTAVA ERRADO: a margem parte do valor dos PRODUTOS, e o frete
              // do comprador não entra em lugar nenhum. Medido no ano: R$ 224 descartados
              // (motoboy 8.442 − líquido 7.529 = 912,86 algébrico, mas gravou 1.136,86).
              // Agora o frete pode ficar NEGATIVO — é um crédito, e o dashboard subtrai frete da
              // margem, então crédito aumenta a margem, que é o certo. Conferido que nenhum ponto
              // do índice nem do dashboard assume frete >= 0.
              freteShopee = Math.round((_motoboy + _liqSh) * 100) / 100;
              if (_backfill.shopee) {
                _backfill.shopee.frete_motoboy_somado = Math.round(((_backfill.shopee.frete_motoboy_somado || 0) + _motoboy) * 100) / 100;
                _backfill.shopee.frete_gravado = Math.round(((_backfill.shopee.frete_gravado || 0) + freteShopee) * 100) / 100;
              }
            } else shopFonte = 'escrow_sem_resposta';
          } catch (e) { shopFonte = 'escrow_erro'; }
          if (_backfill.shopee) _backfill.shopee[shopFonte] = (_backfill.shopee[shopFonte] || 0) + 1;
          if (_backfill.shopee && (shopFonte === 'escrow_sem_resposta' || shopFonte === 'escrow_erro') && dtP) {
            _backfill.shopee.sem_repasse_por_dia[dtP] = (_backfill.shopee.sem_repasse_por_dia[dtP] || 0) + 1;
          }
          if (!escrowPg[String(nl).trim()] && _D.escrowDoPedido) await dorme(160);   // só espera quando foi de um em um
        }
        if (_backfill.comissao) _backfill.comissao[comFonte] = (_backfill.comissao[comFonte] || 0) + 1;
        // ── CASCATA DO FRETE (05/08): mesmo remedio, mesmo buraco ──────────────────────
        // A auditoria mostrou o tamanho: o frete que o ML debitou em jan-jul era bem maior que o do
        // nosso historico, e em JANEIRO quase todo ele faltava.
        // O billing tem o frete por numero de venda; o Bling so as vezes traz.
        // (FLEX nao entra por aqui: o ML nao cobra frete nesses, quem paga o motoboy e a loja.)
        // o frete que o escrow apurou manda no da Shopee — e o liquido real do pedido
        if (freteShopee != null) { frete = freteShopee; }
        // TikTok entra ANTES do Bling na escolha do frete (é o dado do próprio marketplace)
        if (freteTiktok != null) frete = freteTiktok;
        let freFonte = (freteShopee != null) ? 'escrow' : (freteTiktok != null ? 'tiktok' : ((frete > 0) ? 'bling' : (canal === 'tiktok' && nl && _backfill.tiktok.pedidos_no_arquivo && !_tkPedidos[String(nl).trim()] && require('../tiktok-completar').esperaExtrato(dataV) ? 'tiktok_previsto' : 'zero')));   /* 01/01/2027: esperando o extrato — frete previsto em zero, estimado (lib/tiktok-completar) */
        /* 04/09: mesma inversão da comissão — o frete cobrado no faturamento do ML vale mais
           que o previsto do Bling. O escrow da Shopee e o extrato do TikTok já tinham essa
           precedência; o ML estava atrás. */
        if (canal === 'ml' && nl) {
          const fB = Number(freBill[String(nl).trim()] || 0);
          if (fB > 0) { frete = fB; freFonte = 'billing'; }
          /* 27/12: sem frete não é "não sei" quando alguém já disse: a fatura cobrou o envio e o comprador pagou inteiro (zero de verdade), ou o ML
             respondeu o custo do envio desta venda. O envio é um só: outro pedido do Bling com a mesma venda não paga de novo */
          else if (freFonte === 'zero') {
            const _k = String(nl).trim(), _s = _freteMl.get(_k);
            if (Object.prototype.hasOwnProperty.call(freBill, _k)) freFonte = 'billing';
            else if (_s && !_s.flex && typeof _s.frete === 'number' && (_s.de !== 'outra_linha' || _freBling[_k] > 0)) { frete = _freBling[_k] > 0 || require('./ml-frete-que-faltava').pagoNaIrma(_s, freBill) ? 0 : _s.frete; freFonte = 'envio'; }
          }
        }
        /* ═══ 23/12 — O MOTOBOY DO FLEX DO MERCADO LIVRE ENTRA NO FRETE ═══════════════════════
           Medido na AMBTotal (01–21/12, contra o Jodda, pedido a pedido): TODA venda Flex do ML (51 de 51 casadas)
           estava com o frete AUSENTE e a margem FORA do total — as "88 vendas sem comissão ou frete" do dono eram
           elas. O ML não cobra frete no Flex (não há linha na fatura) e o Bling traz zero: a fonte caía em 'zero'
           → ausente → margem nula. Só que o custo existe e é conhecido — o dono, 23/12: "a gente paga 12 reais por
           entrega pro motoqueiro q faz mercadolivre". É a MESMA regra que o dashboard já usa nas vendas do dia
           (`freteDoPedido` em painel/dashboard-conta-do-pedido.js: frete real do ML > motoboy do Flex > frete do Bling) e que o
           Flex da Shopee já tem aqui em cima: o motoboy da ⚙️ (`flex.ml`; padrão 12, o DEFAULT_FLEX do dashboard).
           O frete que o Bling importa num Flex é o do COMPRADOR, não custo da loja — por isso o motoboy passa na
           frente dele; o frete que o ML COBROU (fatura) continua mandando. O que o ML repassa pelo envio abate o
           motoboy (25/12, lib/checkout/flex-repasse-mp). Fonte 'flex_motoboy' = ESTIMADO: falta saber o que o ML repassou. */
        if (canal === 'ml' && freFonte !== 'billing' && freFonte !== 'envio') {
          let _ehFlexMl = false;
          try { _ehFlexMl = !!((_ctx && typeof _ctx.ehFlex === 'function') ? _ctx.ehFlex : ehFlex)(servicoDoPedido(det)); } catch (e) { _ehFlexMl = false; }
          if (!_ehFlexMl && nl) _ehFlexMl = (_freteMl.get(String(nl).trim()) || {}).flex === true;   /* 27/12: o ML disse que o envio é Flex */
          if (_ehFlexMl) {
            const _FX = require('./flex-repasse-mp'); let _cfgFx = null;
            try { _cfgFx = _readJson(path.join(_CACHE_DIR, '_config-fiscal.json'), {}); } catch (e) { _cfgFx = null; }
            const _mbMl = ((_freteMl.get(String(nl || '').trim()) || {}).motoboy ?? _FX.motoboyDe(_cfgFx));   // config nunca salva não pode virar motoboy zero: 12
            /* motoboy ZERO na ⚙️ é decisão do dono (a loja não paga entrega): frete zero CONFIRMADO pela regra, não ausente */
            /* 25/12: menos o que o ML repassou pelo envio (pode sobrar: vira crédito, como no Flex da Shopee); não sei quanto = motoboy inteiro.
               27/12: o frete que o comprador pagou já diz o repasse; sabido o repasse, a conta está fechada (flex_repasse = real) */
            if (_mbMl >= 0) {
              const _rep = await _repasseFlex.daVenda(nl, { dia: dataV, motoboy: _mbMl, comprador: _FX.doComprador(total, somaProd) });
              frete = Math.round((_mbMl - (_rep || 0)) * 100) / 100; freFonte = _rep == null ? 'flex_motoboy' : 'flex_repasse';
            }
          }
        }
        if (_backfill.frete) _backfill.frete[freFonte] = (_backfill.frete[freFonte] || 0) + 1;
        if(ehOlist && (!comissao || comissao<=0)) { comissao = Math.round(somaProd * _olistCfg.taxaPct / 100 * 100)/100; comFonte = 'olist'; }   /* 16/11 (P1-4): estimado */   // OLIST: a taxa da empresa (Girassol/GOOD ~22%, do Jodda) — o Bling não guarda
        if(ehOlist && (!frete || frete<=0)) { frete = _olistCfg.freteReais; freFonte = 'olist'; }   /* 16/11 (P1-4): estimado */   // OLIST: motoboy da empresa (R$12, o dono) — o Bling não tem o frete de envio dela
        /* 20/08 (o dono: "tem que ser a mais próxima do real, e chegando os fechamentos por API, tem que ser a real real") e 25/12/2026: o frete do
           Magalu é o cobrado (o cofre) ou o previsto pela regra; o do Bling, que às vezes é o do comprador, só sem os dois */
        if (_cobMg) {
          if (_cobMg.frete != null) frete = _cobMg.frete;
          if (_cobMg.frete != null || frete > 0) freFonte = 'previsto';
          if (_cobMg.frete_fonte === 'real') freFonte = 'magalu_financeiro';
        }
        /* 27/12: na Amazon, o frete que o Bling traz é o do comprador, nunca o custo da loja: vale a tabela dela (DBA/FBA) ou não se sabe */
        const _fa = canal === 'amazon' ? _freteAmz({ dia: dataV, numero: nl, itens: itens.map((x) => ({ sku: x.sku, qtd: x.qtd, valor: x.vt })) }) : null; if (_fa) { frete = _fa.ok ? _fa.valor : 0; freFonte = _fa.ok ? 'previsto' : 'zero'; }
        const numPed = String(det.numero!=null?det.numero:(p.numero!=null?p.numero:p.id));
        for(const it of itens){
          const frac = it.vt/somaProd;
          /* ═══ 21/08 — O CUSTO É O QUE VALIA NA DATA DA VENDA ═══════════════════════════
             Sem isto, um backfill rodado hoje carimba o custo de HOJE sobre venda de janeiro — e
             o Mês anterior passa a mostrar um lucro que nunca existiu. A linha do tempo responde
             quanto valia naquele dia; sem faixa que cubra a data (produto novo, ou período
             anterior ao primeiro registro), cai no custo atual, como sempre foi. */
          let cU = null;
          try { cU = _D.custoVigenteEm ? _D.custoVigenteEm(it.sku, String(dataV || '').slice(0, 10)) : null; } catch (e) { cU = null; }
          if (cU == null) cU = (custos[it.sku] && custos[it.sku].custo != null) ? Number(custos[it.sku].custo) : null;
          const custoItem = cU!=null ? Math.round(cU*it.qtd*100)/100 : null;
          /* 16/11 (P1-4): parcela AUSENTE (ninguém sabe: nem plataforma, nem regra) vai NULA, não zero — o leitor (lib/checkout/
             historico) já trata nulo como "despesa ausente" e deixa a margem fora do total, em vez de somá-la inflada. A fonte
             gravada ao lado diz o porquê. Venda fora de marketplace (`outro`) não tem tarifa: o zero do Bling ali é o valor. */
          const _cfL = _fonteFin.fonteComissao(canal === 'outro' && comFonte === 'zero' ? 'sem_marketplace' : comFonte);
          const _ffL = _fonteFin.fonteFrete(canal === 'outro' && freFonte === 'zero' ? 'sem_marketplace' : freFonte);
          const comItem = _cfL === _fonteFin.AUSENTE ? null : Math.round(comissao*frac*100)/100;
          const freteItem = _ffL === _fonteFin.AUSENTE ? null : (_fa && _fa.ok) ? _fa.partes[itens.indexOf(it)] : Math.round(frete*frac*100)/100;
          const impItem = Math.round(imposto*frac*100)/100;
          const margem = (custoItem!=null && comItem!=null && freteItem!=null) ? Math.round((it.vt - custoItem - comItem - freteItem - impItem)*100)/100 : null;
          if (nl) jaNoBling.add(String(nl).trim());   // 02/08: marca que o Bling já tem esta venda
          if (nl) _freBling[String(nl).trim()] = (_freBling[String(nl).trim()] || 0) + (freteItem || 0);
        buffer.push({ empresa, numero_pedido:numPed, numero_loja:nl, canal, data_venda:dataV, sku:it.sku, descricao:it.desc, quantidade:it.qtd, valor_produto:it.vt, valor_nota:Math.round(total*frac*100)/100, custo:custoItem, comissao:comItem, frete_vendedor:freteItem, imposto:impItem, margem, uf: ufPed,
          comissao_fonte: _cfL, frete_fonte: _ffL });   /* 16/11 (P1-4): de onde veio cada parcela — real | estimado | ausente */
          _backfill.itens++;
        }
        if(buffer.length >= 200) await flush();
      }
      if(lista.length < 100) break;
      await dorme(300);
    }
    await flush();

    // ═══════════════════════════════════════════════════════════════════════════════════════
    // 02/08 - O MARKETPLACE E A FONTE. Decisao do Diego: "se a venda ocorreu no dia, tem que
    // aparecer no dia". O Bling e ESPELHO — ele nao inventa valor, so replica o que o canal
    // manda — e demora a receber venda de envio agendado, Fulfillment ou pagamento em analise.
    // Entao, DEPOIS de varrer o Bling, perguntamos ao ML quais vendas existem no periodo e
    // acrescentamos as que o Bling ainda nao tem.
    // POR QUE AQUI DENTRO e nao numa rotina separada: o backfill APAGA o periodo antes de
    // regravar. Rotina de fora seria apagada na proxima rodada, ou geraria DUAS linhas pra
    // mesma venda (uma do ML, outra do Bling) e o faturamento dobraria. Escritor unico resolve.
    // Quando o Bling receber a venda, ela passa a vir da varredura normal e esta parte a ignora.
    try {
      /* 29/10 (3b): as vendas DIRETO do ML valem pra qualquer empresa com o token do ML DELA (era só a Girassol aqui; a AMB
         tinha o mesmo bloco, com o dela; a GOOD não tinha) — o token vem pela regra das dependências (a Girassol cai no
         dela; sem token, pula) */
      if (_D.garantirTokenML) {
        const tk = await _D.garantirTokenML();
        const HML = { headers: { Authorization: 'Bearer ' + tk } };
        const rme = await fetch('https://api.mercadolibre.com/users/me', HML);
        const me = rme.ok ? await rme.json().catch(() => null) : null;
        const seller = me && me.id;
        if (seller) {
          const cfgF = _readJson(path.join(_CACHE_DIR, '_config-fiscal.json'), { aliquotas: {} });
          const aliqDe = m => { const a = cfgF.aliquotas && cfgF.aliquotas[m];
            /* Codex (P1): este leitor (backfill só-ML) tinha ficado de fora do meu conserto e ainda
               aceitava o 0 legado do bug do campo em branco — então um backfill com pedidos pagos do
               ML que ainda não estão no Bling gravaria essas linhas com imposto ZERO e margem
               inflada, no mesmo período em que as demais usam o padrão novo. Mesma regra dos outros. */
            if (a != null && isFinite(Number(a)) && Number(a) > 0) return Number(a);
            /* Codex #769 (P1): mês sem apurada nem tabela caía em ZERO (imposto zero, margem inflada) — a MESMA regra das
               vendas do Bling: a tabela da empresa e, sem ela, a RESERVA da empresa */
            return aliqBk(m); };
          const custos = _readJson(path.join(_CACHE_DIR, '_custos.json'), {});
          const cUn = sk => { const c = custos[String(sk || '').trim()]; return (c && c.custo != null && isFinite(Number(c.custo))) ? Number(c.custo) : null; };
          // comissao REAL do faturamento do ML, quando ja existir pra essa venda
          const bill = _readJson(path.join(_CACHE_DIR, '_ml_billing.json'), { tarifas: {} });
          /* 05/08: parcelamento é custo DA VENDA (doc do ML), entra junto. 23/12: menos o que o COMPRADOR paga — o acréscimo do
             parcelamento e a parte dele no envio (a regra única: lib/ml-billing-mapa › novoSomador) */
          const _somaBill = require('../ml-billing-mapa').novoSomador({ comPack: false });
          for (const t of Object.values(bill.tarifas || {})) { if (t && t.o) _somaBill.soma(t); }
          const { com: comDe, fre: freDe } = _somaBill.fecha();
          // 03/08 \u2014 o /orders/search do ML tem TETO de 1.000 resultados (offset+limit). Junho teve
          // mais de 2.000 vendas, entao varrer o mes inteiro de uma vez PERDERIA o excedente em
          // silencio. Solucao: quebrar o periodo em JANELAS DE 5 DIAS e varrer cada uma.
          const diasJan = [];
          { const d1 = new Date(de + 'T12:00:00'), d2 = new Date(ate + 'T12:00:00');
            for (let c = new Date(d1); c <= d2; c.setDate(c.getDate() + 5)) {
              const ini = new Date(c), fim = new Date(c); fim.setDate(fim.getDate() + 4);
              if (fim > d2) fim.setTime(d2.getTime());
              diasJan.push([ini.toISOString().slice(0,10), fim.toISOString().slice(0,10)]);
            } }
          let addLinhas = 0, addVendas = 0, janelasCheias = 0;
          const _fontesML = { comissao: {}, frete: {} };   /* 14/11: de onde saíram a comissão e o frete de cada venda direta */
          const _vdml = require('./venda-direta-ml');
          _mlDiretasNoMeio = true;
          const _pendML = [];   /* as vendas diretas da RODADA, já decididas — gravadas depois de TODAS as janelas lidas (Codex #878) */
          const _enviosBling = {};   /* envio → frete que a irmã do Bling já levou */
          for (const [jDe, jAte] of diasJan) {
          const base = 'https://api.mercadolibre.com/orders/search?seller=' + seller +
                       '&order.date_created.from=' + encodeURIComponent(jDe + 'T00:00:00.000-03:00') +
                       '&order.date_created.to=' + encodeURIComponent(_dvml.fimDaJanelaML(jAte, ate)) +   /* 14/11: a última vai até 00:59 do dia seguinte */
                       '&sort=date_asc&limit=50';
          let totalML = Infinity;
          for (let off = 0; off < 1000 && off < totalML; off += 50) {
            /* Codex #878 (3º): a lista tem que vir INTEIRA — janela não lida aborta a rodada (as vendas diretas dela sumiriam na troca) */
            const _pg = await _vdml.paginaDeVendas({ fetch, url: base + '&offset=' + off, opts: HML, dorme });   /* (o token é o `tk` pego agora, no começo deste bloco — não o guardado da tarifa, que pode estar vencido: Codex #878, 4º) */
            if (!_pg.ok) { _bordaFalhou = 'a lista das vendas diretas do Mercado Livre veio pela metade (janela ' + jDe + ' a ' + jAte + ', a partir da venda ' + off + ': ' + _pg.falha + ')'; throw new Error(_bordaFalhou); }
            const d = _pg.d;
            const arr = d.results;
            /* 14/11: o dia é o de BRASÍLIA, e a borda da janela é conferida na base (lib/checkout/dia-venda-ml.js). Antes, o dia
               era o texto do ML (relógio 1 h atrás): a venda da primeira hora do 1º dia da janela era descartada aqui. */
            const _direta = (o3) => ({ antigo: String(o3.date_created || '').slice(0, 10), real: _dvml.diaSP(o3.date_created), numero: 'ML-' + o3.id, lojas: [String(o3.id), o3.pack_id ? String(o3.pack_id) : null] });
            const _copiasML = await _dvml.copiasNaBase({ supaReq: _supaReq, empresa, de, ate,
              vendas: arr.filter(o3 => o3 && o3.id != null && String(o3.status || '') === 'paid' && !jaNoBling.has(String(o3.id)) && !(o3.pack_id && jaNoBling.has(String(o3.pack_id)))).map(_direta) });
            if (!_copiasML.ok) { _bordaFalhou = 'não consegui conferir na base as vendas diretas do Mercado Livre da borda da janela (' + _copiasML.erro + ')'; throw new Error(_bordaFalhou); }
            for (const o2 of arr) {
              if (String(o2.status || '') !== 'paid') continue;                 // cancelada nao entra
              const oid = String(o2.id), pk = o2.pack_id ? String(o2.pack_id) : null;
              if (jaNoBling.has(oid) || (pk && jaNoBling.has(pk))) { _vdml.anotarEnvioNoBling(_enviosBling, o2, (_freBling[oid] || 0) + ((pk && _freBling[pk]) || 0)); continue; }     // o Bling ja tem
              const _vD = _direta(o2);
              const _cD = _copiasML.de(_vD);
              const _decD = _dvml.decidir({ antigo: _vD.antigo, real: _vD.real, de, ate, copias: _cD && _cD.inteiras });
              if (!_decD.incluir || !_decD.dia) continue;   /* sem data nenhuma: fora, como sempre foi */
              const dv = _decD.dia;
              const _mg = _vdml.vendaMagra(o2), itens2 = _mg.order_items;   /* só o que a gravação usa (a rodada do ano junta milhares) */
              const somaML = itens2.reduce((a, x) => a + (Number(x.unit_price) || 0) * (Number(x.quantity) || 1), 0);
              _pendML.push({ o2: _mg, oid, pk, dv, itens2, somaML });
            }
            const tt = Number(d && d.paging && d.paging.total);
            totalML = isFinite(tt) ? tt : 0;
            if (totalML > 1000) janelasCheias++;   // avisa se ainda assim estourou o teto
            if (arr.length < 50) break;
            await dorme(300);
          }
          await dorme(250);
          }
          /* 14/11: sem a fatura do ML (ela chega aos pedaços, dias depois), a comissão é a tarifa da própria venda e o frete é
             o custo do envio perguntado ao ML — decidido POR ENVIO, com todas as janelas lidas (lib/checkout/venda-direta-ml.js;
             Codex #878). "Não sei" continua zero, como era — e é contado. */
          {
            const _oFr = { freteDaFatura: (oidF) => freDe[oidF], freteNoBling: (envio) => _enviosBling[envio], ml: { fetch, opts: HML, dorme, noBling: (idB) => jaNoBling.has(idB) }, pescar: (idML) => require('../ml-pesca').pescarDadosML(idML, tk, dorme) };
            await _vdml.decidirFretes(_pendML, _oFr);
            require('./ml-frete-que-faltava').naVendaDireta(_pendML, _freteMl, require('./flex-repasse-mp').motoboyDe(cfg), freDe);   /* 27/12: o que o ML já disse vale mais que "a fatura não cobrou" */
            _fontesML.carrinhos_sem_resposta = (_oFr.carrinhosSemResposta || []).length;
            for (const { o2, oid, pk, dv, itens2, somaML, fr } of _pendML) {
              const totOrd = Number(o2.total_amount) || somaML;
              const aq = pctDaVenda(dv, null, aliqDe);
              const _cm = _vdml.comissaoDaVenda(o2, comDe[oid]);
              _fontesML.comissao[_cm.comFonte] = (_fontesML.comissao[_cm.comFonte] || 0) + 1;
              _fontesML.frete[fr.freFonte] = (_fontesML.frete[fr.freFonte] || 0) + 1;
              const comTot = _cm.comissao;
              const freTot = fr.frete != null ? fr.frete : 0;
              for (const x of itens2) {
                const q2 = Number(x.quantity) || 1;
                const vt = Math.round((Number(x.unit_price) || 0) * q2 * 100) / 100;
                const frac2 = somaML > 0 ? (vt / somaML) : (1 / Math.max(1, itens2.length));
                const sku2 = (x.item && (x.item.seller_sku || x.item.seller_custom_field)) || null;
                /* Codex #769 (P2): o custo é o do DIA DA VENDA (a faixa de custo da empresa), como no caminho do Bling — sem
                   faixa que cubra a data, cai no custo atual. Senão a margem da venda muda quando ela chegar pelo Bling. */
                let cu2 = null;
                try { cu2 = (_D.custoVigenteEm && sku2) ? _D.custoVigenteEm(sku2, dv) : null; } catch (e) { cu2 = null; }
                if (cu2 == null) cu2 = cUn(sku2);
                const custo2 = cu2 != null ? Math.round(cu2 * q2 * 100) / 100 : null;
                const vnota2 = Math.round(totOrd * frac2 * 100) / 100;
                const imp2 = Math.round(vnota2 * aq / 100 * 100) / 100;
                /* 16/11 (P1-4): comissão/frete que o ML não disse (`nao_sei`) vão NULOS com a fonte 'ausente' — não zero (a margem
                   ficaria inflada com cara de fechada); o leitor deixa a margem fora do total até a fatura ou o envio chegarem */
                const _cf2 = _fonteFin.fonteComissao(_cm.comFonte), _ff2 = _fonteFin.fonteFrete(fr.freFonte);
                const com2 = (_cf2 === _fonteFin.AUSENTE || comTot == null) ? null : Math.round(comTot * frac2 * 100) / 100;
                const fre2 = (_ff2 === _fonteFin.AUSENTE || fr.frete == null) ? null : Math.round(freTot * frac2 * 100) / 100;
                const mg2 = (custo2 != null && com2 != null && fre2 != null) ? Math.round((vt - custo2 - com2 - fre2 - imp2) * 100) / 100 : null;
                buffer.push({ empresa, numero_pedido: 'ML-' + oid, numero_loja: (pk || oid), canal: 'ml',
                  data_venda: dv, sku: sku2, descricao: (x.item && String(x.item.title || '').slice(0, 120)) || null,
                  quantidade: q2, valor_produto: vt, valor_nota: vnota2, custo: custo2,
                  comissao: com2, frete_vendedor: fre2, imposto: imp2, margem: mg2,
                  comissao_fonte: _cf2, frete_fonte: _ff2 });   /* 16/11 (P1-4) */
                addLinhas++; _backfill.itens++;
              }
              addVendas++;
              if (buffer.length >= 200) await flush();
            }
          }
          await flush();
          _backfill.do_marketplace = { vendas: addVendas, linhas: addLinhas, janelas: diasJan.length, comissao: _fontesML.comissao, frete: _fontesML.frete, carrinhos_sem_resposta: _fontesML.carrinhos_sem_resposta || 0 };
          if (janelasCheias) _backfill.do_marketplace.aviso = janelasCheias + ' janela(s) passaram de 1.000 vendas \u2014 pode ter ficado venda de fora';
          if (addVendas) console.log('[BACKFILL] + ' + addVendas + ' venda(s) vieram DIRETO do Mercado Livre (o Bling ainda nao tinha)');
        }
      }
    } catch (e) { _backfill.msg_ml = String(e.message || e).slice(0, 160); console.log('[BACKFILL] ML: ' + (e.message || e));
      if (_mlDiretasNoMeio && !_bordaFalhou) _bordaFalhou = 'a leitura das vendas diretas do Mercado Livre parou no meio (' + _backfill.msg_ml + ')'; }

    /* 29/10 (vinha só da AMB — Codex PR#25 P1): a MAGALU também entra na reconstrução. O backfill apaga o período e regrava
       do zero; se a caça de hora em hora fosse o único escritor das vendas que o Bling não tem, um backfill apagaria tudo o
       que ela recuperou e o buraco voltaria. Aqui é o MESMO escritor (a caça DA EMPRESA, pela dependência `magaluLinhas`):
       as linhas da Magalu entram no temporário antes da gravação final, junto com Bling e ML. Empresa sem caça: pula. */
    try {
      if (_D.magaluLinhas) {
        const jaBl = new Set();
        /* Codex #325 r2: lerLotes é async generator — 'for await' (o 'for...of' síncrono lançava e o backfill seguia sem a Magalu) */
        for await (const lote of lerLotes(500)) for (const l of lote) if (l && l.canal === 'magalu' && l.numero_loja) jaBl.add(String(l.numero_loja));
        const resMg = await _D.magaluLinhas(de, ate, empresa, jaBl);
        /* 15/11 (auditoria do Codex, P1 nº 3): a Magalu é FONTE do período — as vendas que o Bling não tem vêm só dela. Antes,
           erro ou lista pela metade só virava `msg_magalu` e a troca seguia: o período era regravado SEM essas vendas e a
           rodada terminava ok:true. Agora erro, lista truncada/parcial ou exceção na caça ABORTAM antes do DELETE (como a
           borda do ML): nada é apagado, e a rodada diz por quê. */
        if (!resMg || resMg.erro) { _backfill.msg_magalu = (resMg && resMg.erro) || 'a caça da Magalu não respondeu'; _fonteMagaluFalhou = 'a caça da Magalu falhou (' + _backfill.msg_magalu + ')'; }
        else if (resMg.parcial) { _backfill.msg_magalu = 'lista da Magalu incompleta (parcial/truncada)'; _backfill.do_magalu = { vendas: resMg.pedidos, linhas: (resMg.linhas || []).length, parcial: true, na_magalu: resMg.na_magalu }; _fonteMagaluFalhou = 'a lista de vendas da Magalu veio pela metade (parcial/truncada) — um período menor pode caber'; }
        else {
          /* Codex #325 r2: o append da Magalu passa pelo MESMO caminho fatal do flush — se falhar, marca _spoolFalhou e o
             portão antes do DELETE aborta (antes o catch engolia e o mês era regravado sem essas vendas) */
          if (resMg.linhas.length) {
            try { fs.appendFileSync(arqEstoque, resMg.linhas.map(l => JSON.stringify(l)).join('\n') + '\n'); }
            catch (e) { _spoolFalhou = 'não deu pra gravar as vendas do Magalu no temporário: ' + String(e.message || e).slice(0, 120); throw e; }
            coletados += resMg.linhas.length; _backfill.itens += resMg.linhas.length;
          }
          _backfill.do_magalu = { vendas: resMg.pedidos, linhas: resMg.linhas.length, parcial: resMg.parcial, na_magalu: resMg.na_magalu,
            imposto_pela_reserva: resMg.imposto_pela_reserva || 0, meses_pela_reserva: resMg.meses_pela_reserva || [] };   /* 04/12 (Codex F04): o imposto estimado pela reserva */
          if (_backfill.do_marketplace) _backfill.do_marketplace.magalu_incluida = true;
          if (resMg.pedidos) console.log('[BACKFILL] + ' + resMg.pedidos + ' venda(s) vieram DIRETO da Magalu (o Bling ainda nao tinha)');
        }
      }
    } catch (e) { _backfill.msg_magalu = String(e.message || e).slice(0, 160); console.log('[BACKFILL] Magalu: ' + (e.message || e)); if (!_fonteMagaluFalhou && !_spoolFalhou) _fonteMagaluFalhou = 'a caça da Magalu quebrou (' + _backfill.msg_magalu + ')'; }

    // coleta completa — só AGORA o período antigo dá lugar ao novo
    _backfill.fase = 'gravando';
    /* 15/11 (Codex #898): as fontes que SABIDAMENTE vieram incompletas respondem ANTES da guarda de sanidade — senão uma coleta
       sem a Magalu (ou sem a borda do ML) cairia na guarda dos 60% como "coleta pequena" e sairia SEM `transitorio`, e o
       fatiado (lib/backfill-fatiado) a trataria como erro fixo, fora das repetições automáticas. */
    /* 15/11 (Codex P1 nº 3): fonte Magalu falha ou incompleta — não troca (as vendas que só ela tem sumiriam do período) */
    if (_fonteMagaluFalhou) {
      _backfill.fase = 'abortado'; _backfill.erros++; _backfill.msg = 'ABORTADO: ' + _fonteMagaluFalhou + ' — nada foi apagado. Rode de novo mais tarde.';
      _backfill.rodando = false; _backfill.fim = new Date().toISOString();
      console.log('[BACKFILL] ⚠️ ' + _backfill.msg);
      _limparSpool(); return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false, transitorio: true, fonte_incompleta: 'magalu' });
    }
    /* 14/11: sem conferir a borda, gravar o período poderia dobrar ou sumir com venda do ML — não troca */
    if (_bordaFalhou) {
      _backfill.fase = 'abortado'; _backfill.erros++; _backfill.msg = 'ABORTADO: ' + _bordaFalhou + ' — nada foi apagado. Rode de novo mais tarde.';
      _backfill.rodando = false; _backfill.fim = new Date().toISOString();
      _limparSpool(); return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false, transitorio: true });
    }
    // ⚠️ 14/08 — GUARDA DE SANIDADE. Este DELETE apaga o período INTEIRO e a gravação vem
    // depois: se a rodada morrer no meio (deploy reinicia o serviço e mata rotina de fundo),
    // o período fica com o que deu tempo de gravar. Foi o que aconteceu com JULHO da Girassol:
    // o backfill do ano de 09/08 terminou com 24.909 itens e a conferência de 14/08 achou
    // 22.782, com julho — o ÚLTIMO mês varrido — em 1.182 linhas de ~4.000.
    // Agora: se o que coletei é MUITO menor do que já existe gravado, não apago nada e paro.
    // Melhor um backfill que falha avisando do que um que apaga e não repõe.
    try {
      if (!_D.supaCount) throw new Error('sem contador do Supabase desta empresa');
      const jaTinha = await _D.supaCount(empresa, 'data_venda=gte.' + de + '&data_venda=lte.' + ate);
      const vouGravar = coletados;
      _backfill.ja_tinha = jaTinha; _backfill.vou_gravar = vouGravar;
      if (jaTinha > 50 && vouGravar < jaTinha * 0.6) {
        _backfill.fase = 'abortado';
        _backfill.erros++;
        _backfill.msg = 'ABORTADO por segurança: o período tem ' + jaTinha + ' linha(s) gravadas e a coleta trouxe só ' +
                        vouGravar + ' (menos de 60%). Nada foi apagado. Rode de novo — se repetir, a coleta é que está incompleta.';
        console.log('[BACKFILL] ⚠️ ' + _backfill.msg);
        _backfill.rodando = false; _backfill.fim = new Date().toISOString();
        _limparSpool(); return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false });   /* trava de sanidade: dados novos < 60% do guardado — NADA foi apagado */
      }
    } catch (e) { console.log('[BACKFILL] guarda de sanidade não pôde conferir: ' + (e.message || e)); }
    /* Codex #325: dois portões ANTES de apagar — o spool gravou tudo? e está íntegro? Um
       'não' em qualquer um aborta com o período intacto. */
    if (_spoolFalhou) {
      _backfill.fase = 'abortado'; _backfill.erros++; _backfill.msg = 'ABORTADO: ' + _spoolFalhou + ' — nada foi apagado';
      _backfill.rodando = false; _backfill.fim = new Date().toISOString();
      _limparSpool(); return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false });
    }
    try {
      const nSpool = await validarSpool();
      if (nSpool !== coletados) throw new Error('spool tem ' + nSpool + ' linha(s) mas foram coletadas ' + coletados);
    } catch (e) {
      _backfill.fase = 'abortado'; _backfill.erros++; _backfill.msg = 'ABORTADO: temporário em disco inválido (' + String(e.message || e).slice(0, 120) + ') — nada foi apagado';
      _backfill.rodando = false; _backfill.fim = new Date().toISOString();
      _limparSpool(); return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false });
    }
    /* 14/10 (parecer do Codex, 6.3) - TROCA SEGURA DO PERIODO. Antes: DELETE do periodo e depois os
       lotes direto no historico — DELETE recusado ja abortava (#684), mas com o DELETE aceito, um lote que
       falhava (ou um reinicio no meio) deixava o periodo SEM as linhas antigas e so com parte das novas,
       e a rodada terminava 'com_erros' com ok:true. A tabela nao tem chave unica por venda: nada no
       banco segurava. Agora a versao nova vai pro RASCUNHO e uma funcao do banco troca o periodo inteiro
       de uma vez (lib/checkout/troca-periodo-historico.js + sql/historico-troca-segura.sql): ou troca
       tudo, ou o historico fica exatamente como estava. Sem o script rodado no banco, ABORTA (nunca cai
       no jeito antigo). */
    _repasseFlex.anunciar();   /* 27/12: o livro do Flex sabe destas vendas antes da troca — caindo no meio, a madrugada confere (lib/checkout/flex-repasse-mp) */
    const _tr = await require('./troca-periodo-historico').trocarPeriodoHistorico({
      empresa, de, ate, supaReq: _supaReq, lerLotes, esperadas: coletados, dorme });
    if (!_tr.ok) {
      _backfill.fase = 'abortado'; _backfill.erros++; _backfill.msg = _tr.msg;
      _backfill.rodando = false; _backfill.fim = new Date().toISOString();
      _limparSpool();
      return Object.assign({}, _backfill, { desfecho: 'abortado', ok: false, transitorio: !!_tr.transitorio,
        incerto: !!_tr.incerto, nao_preparado: !!_tr.nao_preparado });
    }
    _backfill.gravados = _tr.gravadas;
    _backfill.troca = { apagadas: _tr.apagadas == null ? null : _tr.apagadas, inseridas: _tr.inseridas == null ? null : _tr.inseridas,
      confirmado_por: _tr.confirmado_por || 'resposta da troca' };
    _backfill.fora = foraDoPeriodo;
    // 17/08: rodada com linha perdida NÃO é "concluido" — antes o status dizia concluído com
    // 112 erros no meio e o histórico ficava incompleto sem ninguém perceber.
    _backfill.fase = _backfill.erros ? 'concluido_com_erros' : 'concluido';
    /* 27/10: com a troca feita, os dias da Shopee sem repasse ficam anotados pra madrugada refazer; os completos saem da lista */
    try { require('./repasse-pendente').anotarRodada(_CACHE_DIR, de, ate, (_backfill.shopee && _backfill.shopee.sem_repasse_por_dia) || {}, { completo: !_backfill.erros });   /* Codex #755: com erros, só ACRESCENTA — não limpa */ } catch (e) { console.error('[BACKFILL] repasse pendente:', e.message); }
    _repasseFlex.guardar(!_backfill.erros);   /* 25/12: o motoboy, o repasse, o estorno e o líquido de cada venda Flex, e o que ainda é provisório (lib/checkout/flex-repasse-livro) */
  } catch(e){ _backfill.fase='erro'; _backfill.msg = String(e.message||e); }
  _backfill.rodando = false; _backfill.fim = new Date().toISOString();
  _limparSpool();   /* 03/09: temporário em disco some ao terminar */
  /* 19/10 (Codex #720): a troca grava as linhas SEM credito_ml — redistribui os créditos do Flex no período (o que a AMB já
     fazia depois do backfill dela). Só com a troca feita; em segundo plano, como na AMB. */
  if ((_backfill.fase === 'concluido' || _backfill.fase === 'concluido_com_erros') && typeof _D.creditosFlex === 'function') {
    try { const _rc = _D.creditosFlex(de, ate); if (_rc && typeof _rc.catch === 'function') _rc.catch(() => {}); } catch (e) {}
  }
  /* fim normal: 'erro' quando o catch pegou excecao, 'com_erros' quando gravou mas houve
     falhas de item, 'ok' quando fechou limpo. */
  return Object.assign({}, _backfill, {
    /* 31/08: 'abortado' é fase própria (trava de sanidade) e precisa contar como falha —
       era a SEXTA saída, que eu não tinha visto na primeira análise. */
    desfecho: (_backfill.fase === 'erro') ? 'erro' : (_backfill.fase === 'abortado') ? 'abortado' : (_backfill.erros ? 'com_erros' : 'ok'),
    ok: _backfill.fase !== 'erro' && _backfill.fase !== 'abortado',
  });
};
}

module.exports = { criar, PECAS };
