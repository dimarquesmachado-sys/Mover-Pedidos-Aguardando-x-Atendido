'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   F1/F2 — AS REGRAS QUE DECIDEM MOVER UM PEDIDO (15/12/2026), as mesmas pras três empresas.

   Veio da conferência do Codex (fichas A051, A052, A053, A055 e A056 — item F1 da onda 1: "o F2 só libera com etiqueta
   confirmada"). O F1/F2 da lib (AMB, GOOD e as que vierem) e o da Girassol (girassol/fluxos.js, estratégia de retentativa
   própria) decidiam cada um com a sua cópia, e as duas cópias tinham os mesmos buracos:
     · A051 — depois de tirar os substatus "sem etiqueta", QUALQUER outro envio contava como etiqueta pronta: envio
       CANCELADO no ML e resposta vazia (HTTP 200 sem status) levavam o pedido pro ATENDIDO, e o diagnóstico dizia
       "etiqueta confirmada". Agora a classificação é explícita — disponível, indisponível, encerrado e desconhecido — e só
       a evidência positiva (um status de envio com etiqueta) libera o F2.
     · A052 — sem resposta do ML (sem token, sem o número da venda, ou um erro que não fosse 429/5xx) o F1 tratava como
       "sem etiqueta" e TIRAVA do galpão um pedido que podia estar pronto. No carrinho (pack), o 404 da ordem escondia o
       429/503 do pacote. Agora qualquer consulta sem leitura válida é "desconhecido": o pedido fica onde está e é
       revisto depois (o ml-api devolve o erro do pacote, não o 404 da ordem).
     · A053 — se o detalhe do Bling falhava, o fluxo seguia com a situação da LISTA (minutos velha): um pedido cancelado
       depois da listagem podia ser movido. Agora o detalhe é obrigatório e, imediatamente antes do PATCH, o pedido é
       RELIDO e tem que ser o mesmo pedido, no mesmo canal, com a mesma venda e ainda na situação de origem.
       A janela que sobra (entre essa leitura e o PATCH) é de milissegundos: o Bling não tem PATCH condicional.
     · A056 — o lote do F1 era cortado (40) ANTES de separar os pedidos do Mercado Envios: 40 pedidos de outro canal
       ocupavam todas as vagas, toda rodada. Agora só os do Mercado Envios entram, e o lote anda em rodízio.
     · A055 (no F2 de cada arquivo) — o F2 marcava "feito hoje" assim que o PATCH respondia; agora relê e só dá por
       movido o que o Bling mostra no ATENDIDO.
   ──────────────────────────────────────────────────────────────────────────── */

/* substatus em que o ML AINDA não liberou a etiqueta (28/07: invoice_pending responde NOT_PRINTABLE_STATUS) */
const SEM_ETIQUETA_AINDA = ['invoice_pending', 'buffered', 'ready_to_print_pending', 'regenerating'];
/* status do envio que a operação sempre tratou como "a etiqueta existe" (mantidos: mudar o tratamento deles é outra
   decisão, sem caso que a peça). Fora desta lista e sem substatus conhecido = desconhecido, nunca "tem etiqueta". */
const COM_ETIQUETA = ['ready_to_ship', 'handling', 'shipped', 'delivered', 'not_delivered'];
const ENCERRADO = ['cancelled'];

/* 'disponivel' | 'indisponivel' | 'encerrado' | 'desconhecido' */
function classificarEnvio(status, substatus) {
  const st = String(status || ''), sub = String(substatus || '');
  if (ENCERRADO.includes(st)) return 'encerrado';
  /* 17/10 — venda com prazo de disponibilidade (manufacturing, em pending OU handling): sem etiqueta até o vendedor
     clicar "Já estou com o produto" */
  if (/manufacturing/i.test(sub)) return 'indisponivel';
  if (SEM_ETIQUETA_AINDA.includes(sub)) return 'indisponivel';
  if (COM_ETIQUETA.includes(st)) return 'disponivel';
  return 'desconhecido';
}

/* temEtiquetaML(mlToken, numeroLoja, saida) → true SÓ com etiqueta confirmada. `saida` recebe status, substatus, estado,
   encerrado e indeterminado (= desconhecido: o F1 não tira do galpão e o F2 não libera). Erro na consulta, de qualquer
   tipo, é desconhecido — não é "sem etiqueta". */
function criarTemEtiquetaML({ rotulo, getShipmentInfo, getShipmentSubstatus, log }) {
  const lg = log || console;
  return async function temEtiquetaML(mlToken, numeroLoja, saida) {
    const s = saida || {};
    try {
      const shipmentId = await getShipmentInfo(mlToken, numeroLoja);
      const { status, substatus } = await getShipmentSubstatus(mlToken, shipmentId);
      s.status = status; s.substatus = substatus;
      s.estado = classificarEnvio(status, substatus);
      lg.log(`[${rotulo} ML] numeroLoja=${numeroLoja} shipment=${shipmentId} status=${status} substatus=${substatus} → ${s.estado}`);
    } catch (e) {
      s.estado = 'desconhecido';
      lg.warn(`[${rotulo} ML] Erro ao consultar ${numeroLoja}: ${e && e.message} — etiqueta DESCONHECIDA (o pedido fica onde está)`);
    }
    s.indeterminado = s.estado === 'desconhecido';
    s.encerrado = s.estado === 'encerrado';
    return s.estado === 'disponivel';
  };
}

/* O pedido relido imediatamente antes do PATCH ainda é o que foi decidido? Devolve null (pode mover) ou o motivo de não
   mover. `decidido` é o detalhe usado na decisão (o número da venda consultado no ML sai dele). */
function motivoParaNaoMover(fresco, decidido, situacaoOrigem, isMercadoEnviosPorLoja) {
  if (!fresco) return 'sem leitura atual do pedido no Bling';
  if (String(fresco.id) !== String(decidido.id)) return 'a leitura veio de outro pedido (' + fresco.id + ')';
  if (!fresco.situacao || Number(fresco.situacao.id) !== Number(situacaoOrigem)) return 'mudou de situação (agora ' + (fresco.situacao && fresco.situacao.id) + ')';
  const lojaD = decidido.loja && decidido.loja.id, lojaF = fresco.loja && fresco.loja.id;
  if (lojaD != null && String(lojaF) !== String(lojaD)) return 'mudou de canal (loja ' + lojaD + ' → ' + lojaF + ')';
  if (!isMercadoEnviosPorLoja(fresco)) return 'não é mais do Mercado Envios';
  if (decidido.numeroLoja && String(fresco.numeroLoja || '') !== String(decidido.numeroLoja)) return 'mudou o número da venda na loja';
  return null;
}

/* relê e confere. { ok: true } ou { ok: false, motivo }. Token vencido sobe (quem chama renova). */
async function relerParaMover({ getPedidoDetalhe, isMercadoEnviosPorLoja }, token, decidido, situacaoOrigem) {
  let fresco = null;
  try { fresco = await getPedidoDetalhe(token, decidido.id); }
  catch (e) {
    if (e && (e.code === 401 || e.message === 'TOKEN_EXPIRADO')) throw e;
    return { ok: false, motivo: 'não consegui reler o pedido (' + String((e && e.message) || e).slice(0, 120) + ')' };
  }
  const motivo = motivoParaNaoMover(fresco, decidido, situacaoOrigem, isMercadoEnviosPorLoja);
  return motivo ? { ok: false, motivo } : { ok: true };
}

/* A situação depois do PATCH (número), ou null se não deu pra ler (o PATCH já foi: nenhum erro aqui pode subir e
   refazer a rodada — "não deu pra conferir" fica pra próxima). */
async function situacaoDepois(getPedidoDetalhe, token, id, log) {
  try {
    const pv = await getPedidoDetalhe(token, id);
    return pv && pv.situacao ? Number(pv.situacao.id) : null;
  } catch (e) {
    (log || console).warn(`não consegui reler ${id} p/ conferir: ${e && e.message}`);
    return null;
  }
}

/* Lote em rodízio: com mais itens que o teto, cada rodada pega a próxima fatia (com a lista estável, todos ganham vez). */
function loteRodizio(lista, max, cursor) {
  if (lista.length <= max) return lista.slice();
  const ini = (Number(cursor) || 0) % lista.length;
  return lista.slice(ini, ini + max).concat(lista.slice(0, Math.max(0, ini + max - lista.length)));
}

module.exports = { classificarEnvio, criarTemEtiquetaML, motivoParaNaoMover, relerParaMover, situacaoDepois, loteRodizio, SEM_ETIQUETA_AINDA, COM_ETIQUETA };
