'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   F3 — NF-e → MERCADO LIVRE, código único das três empresas (14/09/2026).

   Era o passo 2.4 do plano, que ficou pela metade: a CAPACIDADE (o envio nativo do
   Bling como 1ª tentativa no reenvio manual) já tinha sido portada no PR #414, mas
   a peça continuava triplicada. Medida hoje: AMB e GOOD são idênticas, e a Girassol
   difere só em nome de env e rótulo.

   O que fica por empresa, porque é operação e não regra: os tetos (quantas NFs por
   rodada, quantos dias de janela, quantas checagens de pendência antes de desistir).
   Empresa que emite mais precisa de teto diferente — igualar seria decidir o ritmo
   de uma pela outra.
   ──────────────────────────────────────────────────────────────────────────── */

function criarFluxoNFeML(cfg) {
  for (const nome of ['rotulo', 'pecas', 'envMaxNfeMl', 'envNfJanelaDias', 'envF3MaxChecagens']) {
    if (!cfg || cfg[nome] == null) throw new Error('lib/fiscal/nfe-ml-fluxo: falta ' + nome);
  }
  for (const p of ['blingApi', 'mlApi', 'mlTokenManager', 'tokenManager']) {
    if (!cfg.pecas || !cfg.pecas[p]) throw new Error('lib/fiscal/nfe-ml-fluxo: falta a peça ' + p);
  }
  const { rotulo } = cfg;

  /**
   * F3 — Envio automático de NF-e (dados fiscais) Bling → Mercado Livre. (AMBTotal)
   *
   * 1. Lista NF-e AUTORIZADAS (situacao=5) dos ÚLTIMOS DIAS no Bling.
   *    >>> Usa JANELA PRÓPRIA E CURTA (AMB_NF_JANELA_DIAS, padrão 5 dias) <<<
   *    Motivo: uma NF que o Bling não enviou ao ML é sempre RECENTE. Olhar a
   *    janela longa do F1/F2 (15-20 dias) enchia a lista de centenas de NFs
   *    antigas (já resolvidas) e estourava o limite MAX_NFE — as NFs novas
   *    (que precisam de envio) ficavam fora do lote e nunca eram processadas.
   * 2. Para cada NF da loja ML (loja.id em ME_LOJA_IDS) ainda não processada:
   *      - pega o detalhe (numeroPedidoLoja + link do XML);
   *      - envia para o ML SOMENTE se o shipment estiver "invoice_pending";
   *      - se o ML já tiver os dados, pula sem erro.
   * 3. Marca como processada para não reenviar.
   *
   * IMPORTANTE (fix jun/2026): quando o ML responde "não é invoice_pending",
   * NÃO marcamos a NF como processada de primeira. Vendas cross-docking/agência
   * ficam um tempo em estados anteriores (ex: buffered) e só DEPOIS viram
   * invoice_pending — se marcássemos logo, o F3 nunca mais tentaria e a venda
   * ficava eternamente "pendente de dados fiscais" no ML. Agora damos até
   * MAX_CHECAGENS_PENDENCIA tentativas (~3h de ciclos de 10min) antes de
   * desistir e marcar como ok (caso em que os dados já foram preenchidos por
   * outra via). Estado em memória — zera no restart, sem problema.
   *
   * Trava de segurança: só NF com situacao=5 E com link de XML é enviada.
   */

  const { garantirToken, renovarToken } = cfg.pecas.tokenManager;
  const { garantirTokenML } = cfg.pecas.mlTokenManager;
  const {
  getNFesAutorizadas,
  getNFeDetalhe,
  ME_LOJA_IDS,
  jaProcessado,
  marcarProcessado,
  mensagemCanalFaltando,
  enviarNFeParaLojaVirtual
  } = cfg.pecas.blingApi;
  const { enviarNFeParaML } = cfg.pecas.mlApi;
  /* 04/09 — NFs que o ML recusa por erro PERMANENTE (CEP importado errado pelo Bling, doc
   inválido) não podem ser retransmitidas para sempre: nos logs de hoje a mesma NF apareceu
   de 04:22 a 08:31 batendo no ML a cada 10 min, e ninguém ficava sabendo. Agora registra e
   para; o checkout mostra a lista pra intervenção manual (cancelar, reemitir, subir XML). */
  const _travadas = require('../nf-travadas');
  /* 17/10: notas que o ML está segurando (coleta programada / aguardando estoque) — ver lib/fiscal/f3-aguardando-ml.js */
  const _aguarda = require('./f3-aguardando-ml');
  const _EMPRESA_AG = String(rotulo || '').toLowerCase();
  const AGUARDA_INTERVALO_MS = 6 * 3600000;          // reconfere a cada 6 h (o ML segura por dias/semanas)
  const AGUARDA_ERRO_MS = 30 * 60000;                 // erro passageiro: tenta de novo em 30 min
  const AGUARDA_MAX_DIAS = 60;                        // desiste (e loga) depois de 60 dias
  const _enviadasDaLista = new Set();   /* Codex #707: enviadas pela lista neste processo — não reenvia se a gravação falhou */
  /* 17/10 (Codex #707): a lista de travadas que o CHECKOUT mostra fica no cache da empresa — a fachada informa onde */
  const _CACHE_TRAV = cfg.dirTravadas || process.env.CACHE_DIR || '/data';

  const MAX_NFE = parseInt(process.env[cfg.envMaxNfeMl] || '60');

  // Janela PRÓPRIA do F3 — curta, porque NF travada no ML é sempre recente.
  // Não usa o getPeriodo() do blingApi (que é a janela longa do F1/F2).
  const NF_JANELA_DIAS = parseInt(process.env[cfg.envNfJanelaDias] || '5');

  // Quantas vezes re-checar uma NF cujo shipment "não está invoice_pending"
  // antes de desistir e marcar como processada. 18 ciclos de 10min ≈ 3h.
  const MAX_CHECAGENS_PENDENCIA = parseInt(process.env[cfg.envF3MaxChecagens] || '18');

  // Estados de envio em que o ML NUNCA mais vai pedir NF (já despachado, entregue
  // ou cancelado). Caindo num desses, não adianta re-checar MAX_CHECAGENS_PENDENCIA
  // vezes: marca como resolvido de primeira. Com janela de 30 dias a maioria das
  // NFs da fila está exatamente aqui — era o maior gasto de chamada de API.
  const ESTADOS_FINAIS = ['shipped', 'delivered', 'not_delivered', 'cancelled'];

  // nfeId -> nº de checagens "sem pendência" (em memória)
  const _semPendenciaCount = new Map();

  /* 15/12 (Codex A073): leitura IMPRODUTIVA espera a vez. A nota que não deu pra mandar por um motivo que não muda em
     minutos (o detalhe falhou ou veio vazio, ainda não autorizada, sem XML, sem o pedido do ML) ficava no lote e voltava a
     cada 10 min — com 60 dessas, a 61ª nunca era lida. Ela fica de fora por ESPERA_IMPRODUTIVA_MS; a de outro canal (a
     loja do detalhe prova) sai do dia de vez (marcada, como as outras resolvidas). Em memória: um restart só reabre a vez.
     15/12 (Codex A076): a nota cujo envio ficou SEM RESPOSTA (o ML pode ter recebido) fica em DÚVIDA por DUVIDA_MS — só
     ela; as outras seguem. A próxima tentativa relê o envio antes (enviarNFeParaML): se o ML já tem a nota, não reenvia. */
  const ESPERA_IMPRODUTIVA_MS = 30 * 60000;
  const DUVIDA_MS = 3 * 3600000;
  const _esperarAte = new Map();   // nfeId -> { ate, motivo }
  const _esperar = (id, ms, motivo) => _esperarAte.set(String(id), { ate: Date.now() + ms, motivo: String(motivo || '').slice(0, 120) });
  const _esperando = (id) => { const e = _esperarAte.get(String(id)); if (!e) return false; if (Date.now() >= e.ate) { _esperarAte.delete(String(id)); return false; } return true; };
  /* a cada rodada, uma parte do lote vai pras MAIS ANTIGAS pendentes (prioridade das novas, mas as antigas têm vez) */
  /* Codex #1348: a reserva cabe DENTRO do teto (teto 0 = nada; teto 1 = só a mais nova) — nunca passa do que a empresa configurou */
  const LIMITE_LOTE = (Number.isFinite(MAX_NFE) && MAX_NFE > 0) ? MAX_NFE : 0;
  const RESERVA_ANTIGAS = Math.min(Math.max(1, Math.min(10, Math.floor(LIMITE_LOTE / 6))), Math.max(0, LIMITE_LOTE - 1));

  /* 15/12 (Codex A072): A NOTA PODE IR PRO ML? Uma regra só, pra janela e pro reenvio manual. A lista vem filtrada por
     autorizada, mas a situação que vale é a do DETALHE (a nota pode ter sido cancelada entre a lista e o detalhe), e ter XML
     não prova nada (o Bling gera XML local até em nota pendente ou rejeitada — nf-fluxos.retryNFManual). Só a AUTORIZADA (5),
     com XML e (na janela, que manda direto pro ML) com o pedido do ML vai. → null (pode) | { motivo, definitivo }
     definitivo = cancelada (2) ou denegada (9): nunca vai; o resto (pendente, rejeitada, sem situação) pode mudar. */
  /* Codex #1348: autorizada é 5, 6 (DANFE emitido) e 7 (registrada) — a mesma régua do conserto da NF
     (lib/checkout/rota-nf-conserto: SIT e o envio ao ML). A situação pode vir como número ou como { valor } */
  const SIT_AUTORIZADAS = [5, 6, 7];
  function _situacao(nf) {
    const bruto = nf && nf.situacao && typeof nf.situacao === 'object' ? nf.situacao.valor : nf && nf.situacao;
    return (bruto == null || bruto === '') ? NaN : Number(bruto);
  }
  function motivoParaNaoEntregar(nf, exigePedido) {
    if (!nf) return { motivo: 'sem o detalhe da nota', definitivo: false };
    const sit = _situacao(nf);
    if (sit === 2) return { motivo: 'nota CANCELADA (situação 2)', definitivo: true };
    if (sit === 9) return { motivo: 'nota DENEGADA (situação 9)', definitivo: true };
    if (!SIT_AUTORIZADAS.includes(sit)) return { motivo: 'nota não autorizada no detalhe (situação ' + (Number.isFinite(sit) ? sit : 'ausente') + ')', definitivo: false };
    if (!nf.xml) return { motivo: 'nota sem XML', definitivo: false };
    if (exigePedido && !nf.numeroPedidoLoja) return { motivo: 'nota sem o número do pedido do ML', definitivo: false };
    return null;
  }

  /* 15/12 (Codex A076): a TRAVA e o ESTADO do F3 pela peça do F1/F2 (lib/fiscal/trava-fluxos): rodada presa há mais de
     FLUXOS_TRAVA_MAX_MIN libera a trava (a velha não manda mais nada — `vigente`) e a última rodada sai no /diagnostico/fluxos */
  const _trava = require('./trava-fluxos').criarTravaFluxos(rotulo);
  /* e um PRAZO por nota, por cima dos prazos de cada chamada (Bling 30 s por tentativa, ML 20/60 s): o que ficar pendurado
     abaixo deles (a fila do porteiro, uma chamada nova sem prazo) não prende a rodada — a nota sai com erro e as outras
     seguem. No envio, estourar o prazo é DÚVIDA (o ML pode ter recebido), nunca "manda de novo". F3_PRAZO_NF_MS (5 min). */
  function _comPrazo(p, oque, ambiguo, aoEstourar) {
    const ms = Number(process.env.F3_PRAZO_NF_MS || 300000);
    let t;
    const limite = new Promise((_, rej) => { t = setTimeout(() => { if (typeof aoEstourar === 'function') aoEstourar(); rej(Object.assign(new Error(oque + ': sem resposta em ' + Math.round(ms / 1000) + ' s'), { prazo: true, ambiguo: !!ambiguo })); }, ms); });
    return Promise.race([p, limite]).finally(() => clearTimeout(t));
  }
  const _vigente = () => _trava.vigente('F3');
  /* Codex #1348: o ENVIO de uma nota, com a conferência no ÚLTIMO momento — logo antes do POST (dentro do cliente do ML): a
     rodada ainda é a vigente e o prazo da nota não estourou. As leituras antes do POST (o envio, o XML) levam tempo; sem isto
     a chamada que a rodada já abandonou ainda podia mandar a nota que a rodada nova mandou. */
  function _enviarComConferencia(token, pedido, nf, oque) {
    const ctl = { desistiu: false };
    return _comPrazo(enviarNFeParaML(token, pedido, nf, { podeEnviar: () => !ctl.desistiu && _vigente() }), oque, true, () => { ctl.desistiu = true; });
  }

  /* 28/12 (auditoria do Codex A061): o ML ACEITOU uma nota. Um lugar só pras três entregas (a janela, a lista de espera e o reenvio à mão): se ela é a
     substituta de uma recusada, o registro do conserto anota o aceite (a antiga entra na lista de cancelar ou devolver), e só então o aviso dela sai */
  function _aceita(pedidoML, nfeId) {
    try {
      const n = _travadas.resolverPorPedido(_CACHE_TRAV, pedidoML, nfeId);
      if (n) console.log(`[${rotulo} F3-NFeML] pedido ML ${pedidoML}: ${n} NF travada(s) antiga(s) resolvida(s) -- a nota nova foi aceita`);
    } catch (e) { /* a lista de avisos não leu: o aviso fica, e o aceite já foi gravado antes dela */ }
  }

  function getPeriodoNF() {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const fim = new Date(hoje);
  const ini = new Date(hoje);
  ini.setDate(ini.getDate() - (NF_JANELA_DIAS - 1));
  const fmt = d => d.toISOString().split('T')[0];
  return { inicial: fmt(ini), final: fmt(fim) };
  }


  async function comTokenRenewable(fn) {
  try {
    return await fn(await garantirToken());
  } catch (e) {
    if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') {
      const token = await renovarToken();
      return await fn(token);
    }
    throw e;
  }
  }

  async function _fluxoNFeML(tokenBling) {
    /* Codex #485 (P1): o guarda estava só no isMercadoEnviosPorLoja, e o F3 lê a lista
       EXPORTADA direto — com ME_LOJA_IDS vazio, o `includes` lá embaixo devolve false pra
       tudo e o F3 ignora TODA NF em silêncio. É o bug do id herdado voltando por outra porta,
       e com uma cara pior: o relatório diria "0 NFs enviadas", que parece dia fraco e não
       configuração faltando. Conferido UMA vez, aqui, em vez de a cada NF.
       16/09 (P2 do Codex): a mensagem tinha um molde de rota genérico que não existe e não
       dizia a env que falta — bypassava o mapa _EMPRESA_POR_ROTULO que o guarda do F1
       (isMercadoEnviosPorLoja) já usa. mensagemCanalFaltando() vem do próprio blingApi e traz
       a rota real e o nome da env; os dois guardas agora falam a mesma coisa. */
    if (!Array.isArray(ME_LOJA_IDS) || !ME_LOJA_IDS.length) {
      throw new Error(mensagemCanalFaltando());
    }

  const { inicial, final } = getPeriodoNF();
  const lista = await getNFesAutorizadas(tokenBling, inicial, final);

  // A lista vem da MAIS ANTIGA para a mais NOVA. Uma NF que o Bling não enviou
  // ao ML é SEMPRE recente. Por isso: (1) descartamos as já resolvidas hoje e
  // (2) priorizamos as MAIS NOVAS antes de cortar em MAX_NFE.
  // Antes era lista.slice(0, MAX_NFE) = as 60 mais ANTIGAS (já resolvidas);
  // as recentes ficavam fora do lote e o F3 automático nunca as pegava — só
  // funcionava o disparo manual por NF (/run/nfe-ml/:id).
  const _naEspera = _aguarda.ler(_EMPRESA_AG);   /* Codex #707: nota da lista de espera é da lista — fora ANTES do corte do lote */
  const pendentes = lista
    .filter(nf => !jaProcessado('F3', nf.id) && !_naEspera[String(nf.id)] && !_esperando(nf.id))   /* Codex A073: a improdutiva espera a vez */
    .sort((a, b) => Number(b.id) - Number(a.id)); // id maior = mais recente
  /* Codex A073: as mais novas primeiro, e as RESERVA_ANTIGAS mais antigas pendentes no fim do lote (a vez delas) */
  const batch = pendentes.length <= LIMITE_LOTE ? pendentes
    : (RESERVA_ANTIGAS > 0 ? pendentes.slice(0, LIMITE_LOTE - RESERVA_ANTIGAS).concat(pendentes.slice(-RESERVA_ANTIGAS)) : pendentes.slice(0, LIMITE_LOTE));

  console.log(`[${rotulo} F3-NFeML] janela ${NF_JANELA_DIAS}d (${inicial}→${final}) | ${lista.length} autorizadas | ${pendentes.length} pendentes | processando ${batch.length} (mais recentes)`);

  let mlToken = null;
  try {
    mlToken = await garantirTokenML();
  } catch (e) {
    console.warn(`[${rotulo} F3-NFeML] Sem token ML:`, e.message, '— abortando rodada');
    return;
  }

  let enviadas = 0, puladas = 0, ignoradas = 0, semPendencia = 0, erros = 0;

  let duvidas = 0;
  const _vezF3 = [];   /* (22/12, A057) as notas que tiveram a vez nesta rodada */
  for (const nfResumo of batch) {
    if (!_vigente()) { console.warn(`[${rotulo} F3-NFeML] rodada superada (a trava foi liberada) — parando antes de mandar mais nada`); return; }
    const nfeId = nfResumo.id;
    _vezF3.push(nfeId);
    if (jaProcessado('F3', nfeId)) { puladas++; continue; }
    if (_naEspera[String(nfeId)]) { puladas++; continue; }

    let nf = null;
    try {
      nf = await _comPrazo(getNFeDetalhe(tokenBling, nfeId), 'detalhe da NF ' + nfeId);
    } catch (e) {
      if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') throw e;
      console.error(`[${rotulo} F3-NFeML] Erro ao buscar detalhe NF ${nfeId}:`, e.message);
      _esperar(nfeId, ESPERA_IMPRODUTIVA_MS, 'detalhe falhou');   /* Codex A073 */
      erros++;
      continue;
    }
    if (!nf) { _esperar(nfeId, ESPERA_IMPRODUTIVA_MS, 'detalhe vazio'); ignoradas++; continue; }

    /* Codex A073: a loja do DETALHE prova que a nota é de outro canal — sai do dia (não volta a ocupar o lote). Sem a loja
       no detalhe não há prova: espera a vez */
    const lojaId = nf?.loja?.id;
    if (lojaId == null || lojaId === '') { _esperar(nfeId, ESPERA_IMPRODUTIVA_MS, 'detalhe sem a loja'); ignoradas++; continue; }
    if (!ME_LOJA_IDS.includes(lojaId)) { marcarProcessado('F3', nfeId); ignoradas++; continue; }

    /* Codex A072: a situação do DETALHE, o XML e o pedido do ML — cancelada/denegada sai do dia; o resto espera a vez */
    const _barra = motivoParaNaoEntregar(nf, true);
    if (_barra) {
      console.warn(`[${rotulo} F3-NFeML] NF ${nfeId} (nº ${nf.numero}) não vai pro ML: ${_barra.motivo}`);
      if (_barra.definitivo) marcarProcessado('F3', nfeId); else _esperar(nfeId, ESPERA_IMPRODUTIVA_MS, _barra.motivo);
      ignoradas++;
      continue;
    }
    const numeroPedidoLoja = nf.numeroPedidoLoja;
    /* Codex #1348: a trava pode ter sido liberada ENQUANTO o detalhe era lido — a rodada superada não manda (a nova manda) */
    if (!_vigente()) { console.warn(`[${rotulo} F3-NFeML] rodada superada (a trava foi liberada) — parando antes de mandar a NF ${nf.numero}`); return; }

    try {
      await _enviarComConferencia(mlToken, numeroPedidoLoja, nf, 'envio da NF ' + nfeId + ' ao ML');
      console.log(`[${rotulo} F3-NFeML] ✅ NF ${nf.numero} (pedido ML ${numeroPedidoLoja}) enviada`);
      enviadas++;
      marcarProcessado('F3', nfeId);
      /* 04/11: o ML aceitou uma nota deste pedido -- a NF travada antiga dele (cancelada e reemitida pelo dono) sai da
         lista que o checkout mostra; antes o aviso ficava pra sempre */
      _aceita(numeroPedidoLoja, nfeId);
      _semPendenciaCount.delete(nfeId);
    } catch (e) {
      const msg = e.message || '';
      if (e.cancelado) {
        /* Codex #1348: a rodada foi superada no meio do envio — nada foi enviado; a rodada vigente cuida da nota */
        console.warn(`[${rotulo} F3-NFeML] NF ${nf.numero} — ${msg}`); return;
      }
      if (e.ambiguo) {
        /* Codex A076: sem resposta do ML (ou 5xx) — ele pode ter recebido. Só ESTA nota espera DUVIDA_MS; a próxima tentativa
           relê o envio antes de mandar */
        _esperar(nfeId, DUVIDA_MS, 'dúvida: ' + msg);
        console.warn(`[${rotulo} F3-NFeML] NF ${nf.numero} (pedido ML ${numeroPedidoLoja}) — ${msg}. Fica em dúvida por ${DUVIDA_MS / 3600000} h (as outras seguem); a próxima tentativa confere o envio antes`);
        duvidas++; erros++;
      } else if (msg.includes('não é invoice_pending') || msg.includes('invoice_pending')) {
        // Shipment não está aguardando NF AGORA — mas pode estar a caminho
        // (cross-docking fica em buffered antes de virar invoice_pending).
        // Re-checa nos próximos ciclos até MAX_CHECAGENS_PENDENCIA.
        if (_aguarda.mlSegurando(e.mlStatus, e.mlSubstatus)) {
          /* 17/10: o ML está SEGURANDO o envio (programado ou aguardando estoque) — vai pedir a nota daqui a
             dias/semanas, fora desta janela e muito depois das ~3 h de checagens. Vai pra lista durável, que
             reconfere a cada 6 h até o ML pedir; aqui na janela ela sai (senão batia no ML a cada 10 min). */
          const _gravou = _aguarda.registrar(_EMPRESA_AG, nfeId, { numero: nf.numero, pedido_ml: String(numeroPedidoLoja), status: e.mlStatus || null, substatus: e.mlSubstatus || null, proxima: Date.now() + AGUARDA_INTERVALO_MS, origem: 'f3' });
          if (_gravou) {
            console.log(`[${rotulo} F3-NFeML] NF ${nf.numero} (pedido ML ${numeroPedidoLoja}) — o ML está segurando o envio (${e.mlStatus}/${e.mlSubstatus}); fica na lista de espera e é enviada quando o ML pedir`);
            marcarProcessado('F3', nfeId);
            _semPendenciaCount.delete(nfeId);
          } else {
            /* Codex #707: a lista não gravou (disco) — NÃO marca como processada: a janela tenta de novo na próxima rodada */
            console.warn(`[${rotulo} F3-NFeML] NF ${nf.numero} — não consegui gravar a lista de espera; fica na janela pra próxima rodada`);
          }
        } else if (ESTADOS_FINAIS.includes(String(e.mlStatus || ''))) {
          // Envio já terminou: o ML não vai mais pedir NF pra esse pedido.
          console.log(`[${rotulo} F3-NFeML] NF ${nf.numero} (pedido ML ${numeroPedidoLoja}) — envio já em "${e.mlStatus}", não pede mais NF — marcando como ok`);
          marcarProcessado('F3', nfeId);
          _semPendenciaCount.delete(nfeId);
        } else {
          const tent = (_semPendenciaCount.get(nfeId) || 0) + 1;
          _semPendenciaCount.set(nfeId, tent);
          if (tent >= MAX_CHECAGENS_PENDENCIA) {
            console.log(`[${rotulo} F3-NFeML] NF ${nf.numero} (pedido ML ${numeroPedidoLoja}) — sem pendência após ${tent} checagens, marcando como ok`);
            marcarProcessado('F3', nfeId);
            _semPendenciaCount.delete(nfeId);
          } else {
            console.log(`[${rotulo} F3-NFeML] NF ${nf.numero} (pedido ML ${numeroPedidoLoja}) — ML não está pendente (checagem ${tent}/${MAX_CHECAGENS_PENDENCIA}), re-checa no próximo ciclo`);
          }
        }
        semPendencia++;
      } else {
        const _perm = _travadas.registrar(_CACHE_TRAV, { nfeId, numero: nf.numero, pedidoML: numeroPedidoLoja, shipment: nf.shipment || null, erro: msg });
        if (_perm.permanente && _perm.gravou !== false) {   /* acerto do #707: só larga a nota se o registro que o checkout mostra foi gravado */
          /* erro que só mão humana resolve: marca processada pra não tentar de novo e
             fica na lista de travadas, que o checkout mostra */
          marcarProcessado('F3', nfeId);
          console.error(`[${rotulo} F3-NFeML] NF ${nf.numero} (pedido ML ${numeroPedidoLoja}) TRAVADA — ${_perm.registro.motivo}. Parei de tentar; resolva no Bling e ela sai da lista.`);
        } else {
          console.error(`[${rotulo} F3-NFeML] Erro ao enviar NF ${nf.numero} (pedido ML ${numeroPedidoLoja}):`, msg);
        }
        erros++;
      }
    }
  }

  /* 17/10 — A LISTA DE ESPERA: notas cujo envio o ML estava segurando. Reconfere cada uma no seu horário (fora da
     janela de dias): o ML pediu a nota → envia; envio terminou/cancelou ou a nota sumiu → sai da lista; ainda
     segurando → volta em 6 h; erro passageiro → 30 min; erro permanente → vai pra lista de travadas (checkout). */
  let agEnviadas = 0, agEsperando = 0;
  { const ag = _aguarda.ler(_EMPRESA_AG); const agora = Date.now();
    const mud = { remover: [], atualizar: {} };          // aplicadas no fim sobre o arquivo RELIDO (Codex #707)
    const tirar = (id) => mud.remover.push(String(id));
    const ajustar = (id, campos) => { mud.atualizar[String(id)] = Object.assign(mud.atualizar[String(id)] || {}, campos); };
    for (const id of Object.keys(ag)) {
      const reg = ag[id] || {};
      if (_enviadasDaLista.has(String(id))) { tirar(id); continue; }   // já enviada (a gravação anterior falhou) — não manda de novo
      /* Codex #1348: a nota em DÚVIDA (envio sem resposta) espera em memória também — se o arquivo não gravar a hora
         nova, ela não volta na rodada seguinte */
      if (_esperando(id)) { agEsperando++; continue; }
      if (agora - (Date.parse(reg.desde) || agora) > AGUARDA_MAX_DIAS * 86400000) {
        console.warn(`[${rotulo} F3-NFeML] NF ${reg.numero || id} — ${AGUARDA_MAX_DIAS} dias na espera sem o ML pedir; saiu da lista (confira a venda ${reg.pedido_ml || ''} no ML)`);
        tirar(id); continue;
      }
      if (reg.proxima && agora < Number(reg.proxima)) { agEsperando++; continue; }
      let nfA = null;
      try { nfA = await _comPrazo(getNFeDetalhe(tokenBling, id), 'detalhe da NF ' + id); }
      catch (e) {
        if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') { _aguarda.aplicar(_EMPRESA_AG, mud); throw e; }
        /* 404 é definitivo (a nota não existe mais no Bling) — sai da lista em vez de voltar a cada 30 min */
        if (/HTTP 404\b/.test(String(e.message || ''))) { tirar(id); continue; }
        ajustar(id, { proxima: agora + AGUARDA_ERRO_MS }); continue;
      }
      /* Codex #707: o número do pedido do ML vem da nota OU do registro (a ponte do checkout guarda o pedido confirmado) */
      /* 15/12 (Codex A075): detalhe VAZIO (HTTP 200 sem a nota) não prova que ela sumiu — fica e volta em 30 min (só o 404,
         acima, e a cancelada/denegada, abaixo, tiram; os 60 dias de espera seguem como teto) */
      if (!nfA) { ajustar(id, { proxima: agora + AGUARDA_ERRO_MS, sem_detalhe: (Number(reg.sem_detalhe) || 0) + 1 }); continue; }
      const pedidoA = String(nfA.numeroPedidoLoja || reg.pedido_ml || '');
      if (!pedidoA || _situacao(nfA) === 2 || _situacao(nfA) === 9) {   // sem pedido em lugar nenhum, cancelada (2) ou denegada (9)
        tirar(id); continue;
      }
      /* Codex #707: a nota diz que é de OUTRO pedido do que o registrado — não manda (era um casamento errado) */
      if (nfA.numeroPedidoLoja && reg.pedido_ml && String(nfA.numeroPedidoLoja) !== String(reg.pedido_ml)) { tirar(id); continue; }
      /* Codex #707: só nota AUTORIZADA (5) vai pro ML — a mesma regra da janela. Pendente/rejeitada: espera (você pode
         autorizar depois) */
      if (!SIT_AUTORIZADAS.includes(_situacao(nfA))) { ajustar(id, { proxima: agora + AGUARDA_INTERVALO_MS, situacao_nf: nfA.situacao }); agEsperando++; continue; }   /* Codex #1348: 5, 6 e 7 */
      if (!nfA.xml) { ajustar(id, { proxima: agora + AGUARDA_ERRO_MS }); continue; }   /* Codex #707: autorizada sem XML ainda — tenta de novo, não descarta */
      if (!_vigente()) { _aguarda.aplicar(_EMPRESA_AG, mud); return; }   /* Codex A076: rodada superada não manda mais nada */
      try {
        await _enviarComConferencia(mlToken, pedidoA, nfA, 'envio da NF ' + id + ' ao ML');
        console.log(`[${rotulo} F3-NFeML] ✅ NF ${nfA.numero} (pedido ML ${pedidoA}) enviada — o ML liberou o envio que estava segurando`);
        _enviadasDaLista.add(String(id)); marcarProcessado('F3', id);   // Codex #707: a janela não manda de novo
        tirar(id); agEnviadas++; enviadas++;
        /* 04/11: aceita pelo ML -- a NF travada antiga do mesmo pedido sai da lista do checkout */
        _aceita(pedidoA, id);
      } catch (e) {
        const msgA = e.message || '';
        if (e.cancelado) { _aguarda.aplicar(_EMPRESA_AG, mud); return; }   /* Codex #1348: rodada superada antes do POST — nada enviado */
        if (e.ambiguo) {
          /* Codex A076: sem resposta — o ML pode ter recebido. Volta só depois de DUVIDA_MS, relendo o envio antes */
          ajustar(id, { proxima: agora + DUVIDA_MS, duvida: msgA.slice(0, 160) }); _esperar(id, DUVIDA_MS, 'dúvida: ' + msgA); duvidas++; erros++;
        } else if (msgA.includes('invoice_pending')) {
          if (ESTADOS_FINAIS.includes(String(e.mlStatus || ''))) tirar(id);
          else if (_aguarda.mlSegurando(e.mlStatus, e.mlSubstatus)) { ajustar(id, { proxima: agora + AGUARDA_INTERVALO_MS, status: e.mlStatus || null, substatus: e.mlSubstatus || null }); agEsperando++; }
          else {
            /* saiu do "segurando" mas ainda não pede a nota: confere mais algumas vezes em intervalo curto e desiste */
            const n = (Number(reg.fora_do_segurando) || 0) + 1;
            if (n >= MAX_CHECAGENS_PENDENCIA) tirar(id); else ajustar(id, { fora_do_segurando: n, proxima: agora + AGUARDA_ERRO_MS });
          }
        } else {
          const _permA = _travadas.registrar(_CACHE_TRAV, { nfeId: id, numero: nfA.numero, pedidoML: pedidoA, shipment: nfA.shipment || null, erro: msgA });
          /* acerto do #707: só sai da lista se o registro de travada foi GRAVADO (é ele que o operador vê no checkout) */
          if (_permA.permanente && _permA.gravou !== false) { tirar(id); console.error(`[${rotulo} F3-NFeML] NF ${nfA.numero} (pedido ML ${pedidoA}) TRAVADA — ${_permA.registro.motivo}`); }
          else {
            if (_permA.permanente) console.error(`[${rotulo} F3-NFeML] NF ${nfA.numero} (pedido ML ${pedidoA}) TRAVADA, mas não consegui gravar a lista de travadas — fica na lista de espera e tento de novo`);
            ajustar(id, { proxima: agora + AGUARDA_ERRO_MS });
          }
          erros++;
        }
      }
    }
    if ((mud.remover.length || Object.keys(mud.atualizar).length) && !_aguarda.aplicar(_EMPRESA_AG, mud)) {
      /* Codex #707: não gravou (disco) — a transição NÃO está feita; o que foi enviado fica lembrado em memória
         (_enviadasDaLista + processada) pra não ir de novo, e a próxima rodada tenta gravar outra vez */
      console.warn(`[${rotulo} F3-NFeML] não consegui gravar a lista de espera — a próxima rodada tenta de novo`);
    }
  }

  console.log(
    `[${rotulo} F3-NFeML] enviadas=${enviadas} | sem-pendência=${semPendencia} | ignoradas=${ignoradas} ` +
    `| já-processadas=${puladas} | erros=${erros} | dúvidas=${duvidas} | lista-de-espera: ${agEnviadas} enviada(s), ${agEsperando} aguardando o ML`
  );
  /* (22/12, A057 · Codex #1460) a rodada chegou ao FIM: avisa QUAIS notas tiveram a vez. O F3 não gira (pega sempre as mais novas
     e as mais antigas pendentes), então a faixa de páginas só anda quando nenhuma pendente dela ficou sem ter tido a vez —
     rodada abortada (sem token, superada) não avisa */
  if (lista.cobertura) lista.cobertura.rodadaFeita(_vezF3, pendentes.map((x) => x.id));
  _trava.anotar('F3', { cobertura: lista.cobertura || null, autorizadas: lista.length, pendentes: pendentes.length, lote: batch.length, enviadas, semPendencia, ignoradas, puladas, erros, duvidas, esperaEnviadas: agEnviadas, esperaAguardando: agEsperando });
  }

  async function rotinaNFeML() {
    /* 15/12 (Codex A076): a trava da peça — "já em execução" pula; presa há mais de 30 min libera (a velha para antes de mandar) */
    return _trava.comGuard('F3', () => comTokenRenewable(_fluxoNFeML));
  }
  /* o estado do F3 pro /diagnostico/fluxos: a última rodada (contagens, erro, duração), as notas esperando a vez ou em
     dúvida e a saúde do arquivo da lista de espera */
  function estadoNFeML() {
    const e = _trava.estado().F3 || {};
    const agora = Date.now(), esperando = [];
    for (const [id, v] of _esperarAte) if (v.ate > agora) esperando.push({ nfe: id, motivo: v.motivo, ate: new Date(v.ate).toISOString() });
    return Object.assign(e, { esperando_a_vez: esperando.slice(0, 60), esperando_total: esperando.length, lista_de_espera: _aguarda.saude(_EMPRESA_AG) });
  }

  /* Codex #707: nota enviada por outro caminho (reenvio manual) sai da lista de espera — senão a lista mandaria de novo */
  function _tirarDaEspera(nfeId) {
    _enviadasDaLista.add(String(nfeId));   /* Codex #707: mesmo se a gravação falhar, a lista não manda de novo neste processo */
    try { _aguarda.aplicar(_EMPRESA_AG, { remover: [String(nfeId)] }); } catch (e) {}
  }
  async function enviarNFeUnica(nfeId) {
  return comTokenRenewable(async (tokenBling) => {
    const nf = await getNFeDetalhe(tokenBling, nfeId);
    if (!nf) throw new Error(`NF ${nfeId} não encontrada`);
    /* 15/12 (Codex A072): a MESMA regra da janela — ter XML não prova que a nota está autorizada (o Bling gera XML até em
       pendente e rejeitada); cancelada, denegada, pendente ou sem situação não vai pro ML, nem pelo envio nativo */
    { const _b = motivoParaNaoEntregar(nf, false);
      if (_b) throw new Error(`NF ${nfeId} (nº ${nf.numero}) não vai pro ML: ${_b.motivo}`); }
    /* 13/09 — PORTE DA GIRASSOL (decisão do dono: "uma tem, agora ambas têm"). 1ª tentativa:
       envio NATIVO do Bling → marketplace. O Bling é integrador oficial do ML e faz o
       handshake fiscal que o push cru de XML não faz. Isto aqui é o REENVIO MANUAL, ou seja,
       o caso em que o automático já falhou — antes, esta empresa só repetia o mesmo push que
       não tinha funcionado. O push direto continua como reserva. */
    try {
      const result = await enviarNFeParaLojaVirtual(tokenBling, nfeId);
      marcarProcessado('F3', nfeId);
      _semPendenciaCount.delete(nfeId);
      _tirarDaEspera(nfeId);
      return { ok: true, via: 'bling-loja-virtual', nfeId, numero: nf.numero, result };
    } catch (eBling) {
      if (eBling.code === 401 || eBling.message === 'TOKEN_EXPIRADO') throw eBling;
      console.warn(`[${rotulo} F3-NFeML] envio nativo Bling falhou NF ${nfeId}: ${eBling.message} — tentando push direto no ML`);

      if (!nf.numeroPedidoLoja) {
        throw new Error(`Bling enviar-loja-virtual falhou (${eBling.message}) e NF sem numeroPedidoLoja pro fallback`);
      }
      const mlToken = await garantirTokenML();
      try {
        const result = await enviarNFeParaML(mlToken, nf.numeroPedidoLoja, nf);
        marcarProcessado('F3', nfeId);
        _aceita(nf.numeroPedidoLoja, nfeId);
        _semPendenciaCount.delete(nfeId);
        _tirarDaEspera(nfeId);
        return { ok: true, via: 'ml-direto (bling falhou)', nfeId, numero: nf.numero, numeroPedidoLoja: nf.numeroPedidoLoja, result };
      } catch (eML) {
        /* Codex #1348: o push direto ficou SEM RESPOSTA (ou 5xx) — o ML pode ter recebido. A mesma dúvida da rotina: a nota
           espera DUVIDA_MS na memória comum, senão a rodada automática seguinte mandaria de novo */
        if (eML && eML.ambiguo) {
          _esperar(nfeId, DUVIDA_MS, 'dúvida (reenvio manual): ' + (eML.message || ''));
          throw Object.assign(new Error(`Bling: [${eBling.message}] | ML: [${eML.message}] — o ML pode ter recebido; a rotina só tenta de novo daqui a ${DUVIDA_MS / 3600000} h, conferindo o envio antes`), { ambiguo: true });
        }
        throw new Error(`Ambos falharam — Bling: [${eBling.message}] | ML: [${eML.message}]`);
      }
    }
  });
  }

  return { rotinaNFeML, enviarNFeUnica, estadoNFeML, motivoParaNaoEntregar };

}

module.exports = { criarFluxoNFeML };
