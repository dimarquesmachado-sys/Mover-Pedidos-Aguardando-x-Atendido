'use strict';

const { garantirToken, renovarToken } = require('./tokenManager');
const { garantirTokenML } = require('./mlTokenManager');
const nfTokenManager = require('./nfTokenManager');   // fallback do gerar-nfe (403 = app comum sem o escopo de notas)
const {
  SITUACAO_ATENDIDO, SITUACAO_AGUARDANDO,
  getPeriodo,
  getPedidosPorStatus, getPedidoDetalhe,
  getCodigoRastreio, isMercadoEnviosPorLoja,
  alterarSituacao, gerarNFeDoPedido,
  jaProcessado, marcarProcessado, limparMemoriaAntiga
} = require('./blingApi');
const { getShipmentInfo, getShipmentSubstatus } = require('./mlApi');

const MAX_F1 = parseInt(process.env.MAX_PEDIDOS_F1 || '40');
const MAX_F2 = parseInt(process.env.MAX_PEDIDOS_F2 || '60');

/* 20/10: trava e estado do F1/F2 vêm da peça única lib/fiscal/trava-fluxos (a trava solta sozinha se uma rodada
   ficar presa; o estado de cada rodada sai em /diagnostico/fluxos) */
const _trava = require('../lib/fiscal/trava-fluxos').criarTravaFluxos('GIRASSOL');
const comGuard = _trava.comGuard;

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

// Verifica via API do ML se pedido tem etiqueta disponível
// Retorna true = tem etiqueta, false = buffered (sem etiqueta)
/* 17/10 — A NOTA QUANDO O ML PEDE. A emissão automática do Bling pode estar desligada (Girassol, out/2026: o dono vende
   com prazo de disponibilidade pra faturar no mês seguinte). Pedido do ML parado no AGUARDANDO com o envio em
   invoice_pending ("Pronta para emitir NF-e") e SEM nota no Bling: o sistema GERA a nota do pedido. É o clique do dono
   em "Já tenho os produtos" (o ML passa a pedir a nota) ou o dia da coleta programada chegando. A nota nasce pendente;
   o Corrigir-NFs transmite e o F3 manda pro ML; com a etiqueta, este F2 leva pro ATENDIDO.
     · espera EMITIR_NF_ESPERA_MIN (30) desde a 1ª vez que viu o ML pedindo — a emissão automática do Bling, se ligada,
       chega antes e aí não há o que fazer;
     · pedido das LIXAS A-COMBINAR fica de fora (o módulo das lixas emite depois de acertar o grão);
     · gerada (ou resposta ambígua), não tenta de novo por 6 h — o Bling mostra a nota no pedido nesse meio-tempo;
     · <EMPRESA>_EMITIR_NF_QUANDO_ML_PEDIR=0 desliga. */
const _mlPediuNF = new Map();   // id -> { desde, visto }
const _nfGeradaPorNos = new Map();
/* Codex #712: o estado não pode viver além do pedido (2 h sem ser visto no invoice_pending: a espera recomeça; "gerada" cai com a trava de 6 h). */
function _podarEstadoNF(agora) {
  for (const [k, v] of _mlPediuNF) if (agora - v.visto > 12 * 3600000) _mlPediuNF.delete(k);   /* 12 h: mais que uma volta inteira do rodízio do F2 (Codex #712) */
  for (const [k, t] of _nfGeradaPorNos) if (agora - t >= 6 * 3600000) _nfGeradaPorNos.delete(k);
}
/* Codex #712: 403 (app comum sem o escopo de notas) → repete com o token do app NF; só nele, que não é ambíguo. */
async function _gerarNFeComFallback(token, idPedido) {
  let r = await gerarNFeDoPedido(token, idPedido);
  if (r && !r.ok && r.status === 403 && nfTokenManager) {
    try { r = await gerarNFeDoPedido(await nfTokenManager.garantirTokenNF(), idPedido); }
    catch (e) { r = { ok: false, erro: 'token NF: ' + String((e && e.message) || e).slice(0, 160) }; }
  }
  return r;
}
async function _emitirNFQuandoMLPede(token, p, pDet) {
  if (String(process.env['GIRASSOL' + '_EMITIR_NF_QUANDO_ML_PEDIR'] || '1') === '0') return;
  const id = String(p.id), agora = Date.now();
  _podarEstadoNF(agora);
  /* Codex #712: o Bling pode mandar notaFiscal como { id } OU direto o id */
  const _nfRef = (pDet && pDet.notaFiscal != null) ? (typeof pDet.notaFiscal === 'object' ? pDet.notaFiscal.id : pDet.notaFiscal) : null;
  if (_nfRef && String(_nfRef) !== '0') { _mlPediuNF.delete(id); return; }   // já tem nota
  const itens = (pDet && pDet.itens) || [];
  if (require('../lib/fiscal/lixas-a-combinar').temLixaACombinar(itens) !== false) return;   /* Codex #712: catálogo das lixas é a fonte (marcador fora do prefixo, SKU sem marcador); não deu pra saber = não gera */
  const ger = _nfGeradaPorNos.get(id);
  if (ger && agora - ger < 6 * 3600000) return;
  const visto = _mlPediuNF.get(id);
  if (!visto) { _mlPediuNF.set(id, { desde: agora, visto: agora }); return; }
  visto.visto = agora;
  if (agora - visto.desde < Number(process.env.EMITIR_NF_ESPERA_MIN || 30) * 60000) return;
  let r = null;
  try { r = await _gerarNFeComFallback(token, p.id); }
  catch (e) { if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') throw e; r = { ok: false, erro: e.message }; }
  if (r && (r.ok || r.ambiguo)) { _nfGeradaPorNos.set(id, agora); _mlPediuNF.delete(id); }
  console.log(`[GIRASSOL F2] Pedido ${p.id} — o ML pediu a nota e o Bling não tinha: ` + (r && r.ok ? 'NF gerada' + (r.nfId ? ' (' + r.nfId + ')' : '') + ' — o Corrigir-NFs transmite' : (r && r.ambiguo ? 'resposta ambígua (confiro no próximo ciclo)' : 'falhou: ' + (r && r.erro))));
}

/* 15/12 (Codex A051/A052): a decisão "tem etiqueta?" vem da peça comum (lib/fiscal/fluxos-etiqueta.js), a mesma da lib
   (AMB/GOOD): true SÓ com etiqueta confirmada; envio cancelado é "encerrado"; resposta vazia ou erro de qualquer tipo é
   "desconhecido" (saida.indeterminado) — nem o F1 tira do galpão, nem o F2 libera. Os casos de 27/07 (invoice_pending) e
   17/10 (manufacturing, pedido 123875) seguem lá. */
const _etq = require('../lib/fiscal/fluxos-etiqueta');
const temEtiquetaML = _etq.criarTemEtiquetaML({ rotulo: 'GIRASSOL', getShipmentInfo, getShipmentSubstatus });

// ── Fluxo 1 — ATENDIDO → AGUARDANDO ────────────────────────────────────────────
// 30/07: memória do que MOVEMOS, pra detectar quando o Bling desfaz. Vive em memória:
// um deploy zera o mapa, mas as linhas já escritas no log do Render permanecem — e é o log
// que serve de prova.
const _movidosPorNos = new Map();

// ── 04/08: FREIO + RE-MOVE ────────────────────────────────────────────────────
// A Girassol já detectava o desfeito e já conferia se o PATCH pegou de verdade (bloco de
// 30/07 mais abaixo). Faltavam duas coisas:
//  (a) quando o Bling ACEITA e não aplica (ou não dá pra conferir), o pedido não é marcado
//      como feito — então o F1 reinsistia A CADA 3 MINUTOS, sem teto, o dia inteiro;
//  (b) quando o Bling DESFAZ um move já confirmado, o pedido voltava pra ATENDIDO mas o
//      `jaProcessado` daquele dia continuava valendo, então ele NÃO era movido de novo e
//      passava o resto do dia na fila do estoquista.
// Agora o desfeito DESTRAVA o pedido (move de novo, igual GOOD e AMBTotal) e toda tentativa
// passa por um freio — cada uma custa chamada no Bling (que já trabalha no teto do 429) e
// escreve uma ocorrência nova no histórico do pedido:
//   • espera F1_REMOVE_ESPERA_MIN minutos entre tentativas do MESMO pedido (padrão 15)
//   • no máximo F1_REMOVE_MAX tentativas por pedido por dia (padrão 8); depois desiste até
//     a virada, pra não ficar em ping-pong infinito com o Bling
const REMOVE_MAX       = parseInt(process.env.F1_REMOVE_MAX || '8');
const REMOVE_ESPERA_MS = parseInt(process.env.F1_REMOVE_ESPERA_MIN || '15') * 60000;
const _reMove = new Map();   // idPedido -> { dia, n, ultimo, destravado, revisarEm }
function _tentativas(id) {
  const hoje = new Date().toISOString().slice(0, 10);
  const r = _reMove.get(id);
  if (r && r.dia === hoje) return r;
  if (_reMove.size > 2000) { for (const [k, v] of _reMove) if (v.dia !== hoje) _reMove.delete(k); }
  const novo = { dia: hoje, n: 0, ultimo: 0, destravado: false, desistiu: false };
  _reMove.set(id, novo);
  return novo;
}

let _cursorF1 = 0;
async function _fluxo1(token) {
  const { inicial, final } = getPeriodo();
  const lista = await getPedidosPorStatus(token, SITUACAO_ATENDIDO, inicial, final);
  // 28/07: processa os MAIS RECENTES primeiro. Antes pegava os primeiros da lista (os mais
  // antigos) — se houvesse mais pedidos que o limite do lote, os do dia nunca eram avaliados.
  const _ord = lista.slice().sort((a, b) => {
    const da = String(a.data || ''), db = String(b.data || '');
    if (da !== db) return db.localeCompare(da);
    return Number(b.id || 0) - Number(a.id || 0);
  });
  /* 19/10 (Codex #712): pedido já resolvido hoje (processado, sem marca de "desfeito pelo Bling") vai pro FIM da fila —
     senão os MAX_F1 mais novos ocupavam o lote toda rodada e um mais antigo (ex.: venda adiada pelo ML) nunca era visto */
  /* 15/12 (Codex A056): só os do Mercado Envios entram no lote — antes o corte (MAX_F1) vinha ANTES de separar o canal e
     40 pedidos de outra loja ocupavam todas as vagas, toda rodada. E os pendentes andam em rodízio: aqui os resolvidos
     sem marca (Flex, rastreio, etiqueta) continuam pendentes, e com mais que o teto eles seguravam os de trás. */
  const _elegF1 = _ord.filter(p => isMercadoEnviosPorLoja(p));
  const _pendF1 = _elegF1.filter(p => !jaProcessado('F1', p.id) || _movidosPorNos.has(String(p.id)));
  const _feitosF1 = _elegF1.filter(p => jaProcessado('F1', p.id) && !_movidosPorNos.has(String(p.id)));
  const batch = _etq.loteRodizio(_pendF1, MAX_F1, _cursorF1).concat(_feitosF1).slice(0, MAX_F1);
  _cursorF1 += MAX_F1;
  console.log(`[F1] ${lista.length} encontrados (${_elegF1.length} do Mercado Envios) | processando ${batch.length}`);
  _trava.anotar('F1', { encontrados: lista.length, mercadoEnvios: _elegF1.length, processando: batch.length, cobertura: lista.cobertura || null });   /* (22/12, A057) a lista veio inteira ou só um pedaço? */
  let mlToken = null;
  try { mlToken = await garantirTokenML(); } catch (e) {
    _trava.anotar('F1', { semTokenML: String((e && e.message) || e).slice(0, 160) });
    console.warn('[F1] Sem token ML:', e.message);
  }
  let movidos = 0, pulados = 0, ignorados = 0;
  let naoAplicados = 0, desfeitos = 0;   // 30/07: Bling aceitou mas não aplicou / desfez depois
  const _vezF1 = [];   /* (22/12, A057) quem teve a vez nesta rodada — a faixa de páginas só anda quando todos os pendentes dela tiveram */
  for (const p of batch) {
    if (!_trava.vigente('F1')) { console.warn(`[F1] rodada superada (a trava foi liberada e outra assumiu) — parando sem mexer em mais pedidos`); break; }
    _vezF1.push(p.id);
    const _rm = _tentativas(p.id);
    // 30/07: se ESTE pedido já foi movido por nós e está de volta na lista de ATENDIDO,
    // alguém desfez. Registramos com os dois horários — é a prova pro ticket do Bling.
    {
      const marca = _movidosPorNos.get(String(p.id));
      if (marca) {
        const min = Math.round((Date.now() - marca.em) / 60000);
        console.error(`[F1] \u21a9\ufe0f DESFEITO PELO BLING — pedido ${p.id}` +
          (marca.numero ? ` (nº ${marca.numero})` : '') +
          `: nós movemos pra AGUARDANDO em ${new Date(marca.em).toISOString()} e ele está em ATENDIDO de novo ` +
          `${min} min depois (agora ${new Date().toISOString()}). Não foi a nossa API — provável mapeamento automático do ML no Bling.`);
        _movidosPorNos.delete(String(p.id));
        desfeitos++;
        // 04/08: o pedido tinha sido marcado como feito quando o move foi confirmado; como o
        // Bling desfez, destrava pra ele voltar a ser movido (o freio abaixo segura o ritmo).
        // Se já desistimos deste pedido hoje (teto batido), NÃO destrava — senão o desfeito
        // reabria o pedido a cada ciclo e o teto nunca valia.
        if (!_rm.desistiu) _rm.destravado = true;
      }
    }
    if (!_rm.destravado && jaProcessado('F1', p.id)) { pulados++; continue; }
    // Já tentamos este pedido hoje: espera o intervalo antes de insistir. Fica ANTES do
    // detalhe de propósito — evita gastar chamada do Bling à toa.
    if (_rm.n > 0 && (Date.now() - _rm.ultimo) < REMOVE_ESPERA_MS) { pulados++; continue; }
    /* 15/12 (Codex A052): etiqueta desconhecida — revê depois da espera, sem gastar o detalhe do Bling a cada 3 min */
    if (_rm.revisarEm && Date.now() < _rm.revisarEm) { pulados++; continue; }
    /* 15/12 (Codex A053): sem o detalhe ATUAL não decide — antes seguia com a situação da lista (minutos velha) */
    let pDetalhe = null;
    try {
      pDetalhe = await getPedidoDetalhe(token, p.id);
    } catch (e) {
      if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') throw e;
      console.error(`[F1] Erro detalhe ${p.id}:`, e.message);
    }
    if (!pDetalhe) { console.warn(`[F1] Pedido ${p.id}: sem o detalhe atual do Bling — não decido com a lista; vejo na próxima rodada`); ignorados++; continue; }
    const rastreio = getCodigoRastreio(pDetalhe);
    const isFlex = String(pDetalhe?.transporte?.volumes?.[0]?.servico || '').toUpperCase().includes('FLEX');
    console.log(`[F1] Pedido ${p.id} | loja=${p.loja?.id} | rastreio="${rastreio}" | flex=${isFlex}`);

    // PROTEÇÃO: só move se ainda estiver em ATENDIDO no detalhe atualizado
    // Defende contra pedidos que mudaram de situação entre a listagem e o detalhe
    if (pDetalhe?.situacao?.id !== SITUACAO_ATENDIDO) {
      console.log(`[F1] Pedido ${p.id} já não está em ATENDIDO (situação atual: ${pDetalhe?.situacao?.id}) — pulando`);
      ignorados++;
      continue;
    }

    if (isFlex) { ignorados++; continue; }
    if (rastreio !== '') { ignorados++; continue; }
    // Sem rastreio no Bling → confirma no ML
    const numeroLoja = pDetalhe?.numeroLoja || p?.numeroLoja;
    /* 15/12 (Codex A052): sem token do ML ou sem o número da venda, a etiqueta é DESCONHECIDA — antes o pedido ia pro
       AGUARDANDO sem prova nenhuma de que não tinha etiqueta (e podia estar pronto no galpão) */
    const _envF1 = {};
    const temEtiqueta = (mlToken && numeroLoja) ? await temEtiquetaML(mlToken, numeroLoja, _envF1) : (_envF1.indeterminado = true, false);
    if (_envF1.indeterminado) {
      _rm.revisarEm = Date.now() + REMOVE_ESPERA_MS;
      console.warn(`[F1] Pedido ${p.id}: ` + (!mlToken ? 'sem token do ML' : !numeroLoja ? 'sem o número da venda na loja' : 'o ML não deu leitura válida do envio') + ` — não sei se tem etiqueta, não movo; revejo em ${Math.round(REMOVE_ESPERA_MS / 60000)} min`);
      ignorados++; continue;
    }
    /* 17/10 (Codex #712): adiado pelo ML (aguardando estoque / coleta programada) entra na lista — o F2 o acompanha além da janela */
    if (!temEtiqueta && _adiados.adiado(_envF1.substatus) && !_adiados.registrar('girassol', p.id, { substatus: _envF1.substatus })) console.warn(`[F1] pedido ${p.id} adiado pelo ML, mas a lista de adiados não gravou (disco) — o F2 registra de novo na próxima rodada`);
    if (temEtiqueta) {
      console.log(`[F1] Pedido ${p.id} tem etiqueta no ML — não move`);
      ignorados++;
      continue;
    }
    // Sem etiqueta (confirmado pelo ML: ainda não liberada, ou envio encerrado) → move para AGUARDANDO
    if (!_trava.vigente('F1')) break;   /* Codex #722: rodada superada não move */
    /* 15/12 (Codex A053): relê IMEDIATAMENTE antes do PATCH — mesmo pedido, mesmo canal, mesma venda e ainda no ATENDIDO.
       A janela que sobra entre esta leitura e o PATCH é de milissegundos (o Bling não tem PATCH condicional). */
    { const r = await _etq.relerParaMover({ getPedidoDetalhe, isMercadoEnviosPorLoja }, token, pDetalhe, SITUACAO_ATENDIDO);
      if (!r.ok) { console.warn(`[F1] Pedido ${p.id}: não movo — ${r.motivo}`); ignorados++; continue; } }
    if (!_trava.vigente('F1')) break;   /* Codex #1336: a releitura pode demorar além da trava — rodada superada não move */
    try {
      await alterarSituacao(token, p.id, SITUACAO_AGUARDANDO);
      // 04/08: conta a tentativa (toda chamada custa API e escreve ocorrência no pedido)
      _rm.n++; _rm.ultimo = Date.now();
      if (_rm.n > 1) console.log(`[F1] Pedido ${p.id} — nova tentativa de mover pra AGUARDANDO | ${_rm.n}/${REMOVE_MAX} hoje`);
      // ── 30/07: CONFERE SE PEGOU ─────────────────────────────────────────────────────────────
      // Caso real (pedidos 117517 e 117610): o Bling ACEITA a chamada, registra a ocorrência
      // "Situação alterada via API v3", responde sucesso — e depois o pedido volta pra ATENDIDO
      // por uma ocorrência SEM DESCRIÇÃO (o mapeamento automático do ML). Antes a gente confiava
      // na resposta e marcava como resolvido, então a falha ficava invisível.
      // Agora: relemos o pedido, e só marcamos como feito se a situação REALMENTE mudou.
      await new Promise(r => setTimeout(r, 1200));   // fôlego pro Bling aplicar
      let conferiu = null;
      try {
        const pv = await getPedidoDetalhe(token, p.id);
        conferiu = pv && pv.situacao ? Number(pv.situacao.id) : null;
      } catch (e2) { console.warn(`[F1] não consegui reler ${p.id} p/ conferir: ${e2.message}`); }

      if (conferiu === SITUACAO_AGUARDANDO) {
        movidos++;
        marcarProcessado('F1', p.id);
        _movidosPorNos.set(String(p.id), { em: Date.now(), numero: p.numero || null });
      } else if (conferiu === null) {
        // não deu pra conferir: conta como movido (a chamada foi aceita) mas NÃO marca,
        // pra o próximo ciclo verificar de novo
        movidos++;
        console.warn(`[F1] Pedido ${p.id} — chamada aceita, mas não consegui CONFERIR. Não vou marcar como feito; o próximo ciclo revê.`);
      } else {
        naoAplicados++;
        console.error(`[F1] ⚠️ BLING ACEITOU MAS NÃO APLICOU — pedido ${p.id}` +
          (p.numero ? ` (nº ${p.numero})` : '') +
          `: pedi situação ${SITUACAO_AGUARDANDO} (AGUARDANDO) e ao reler ele está em ${conferiu}. ` +
          `Sem marcar como feito — o próximo ciclo tenta de novo. ` +
          `Registrado em ${new Date().toISOString()}`);
      }
      if (_rm.n >= REMOVE_MAX && !_rm.desistiu) {
        console.log(`[F1] Pedido ${p.id} — ${_rm.n} tentativas hoje, desistindo até a virada. ` +
          `Se persistir, é configuração do Bling (mapeamento da integração do ML), não do nosso lado`);
        _rm.desistiu = true;
        _rm.destravado = false;
        marcarProcessado('F1', p.id);
      }
    } catch (e) {
      if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') throw e;
      console.error(`[F1] Erro ao mover ${p.id}:`, e.message);
    }
  }
  /* (22/12, A057 · Codex #1460) só a rodada que chegou ao FIM avisa quem teve a vez: a que estoura no meio (token vencido) ou
     foi superada não conta — a mesma faixa de páginas volta e ninguém é pulado */
  if (lista.cobertura && _trava.vigente('F1')) lista.cobertura.rodadaFeita(_vezF1, _pendF1.map((x) => x.id));
  _trava.anotar('F1', { movidos, ignorados, pulados });
  console.log(`[F1] movidos=${movidos} | ignorados=${ignorados} | já processados=${pulados}` +
    (naoAplicados ? ` | \u26a0\ufe0f BLING N\u00c3O APLICOU=${naoAplicados}` : '') +
    (desfeitos ? ` | \u21a9\ufe0f DESFEITOS PELO BLING=${desfeitos}` : ''));
}

// ── Fluxo 2 — AGUARDANDO → ATENDIDO ────────────────────────────────────────────
const _adiados = require('../lib/fiscal/f2-adiados');   /* 17/10: pedidos adiados pelo ML (ver lib/fiscal/f2-adiados.js) */
let _cursorF2 = 0;
/* 15/12 (Codex A055): o F2 não marca mais "feito hoje" quando o PATCH responde — relê e só dá por movido o que o Bling
   mostra no ATENDIDO. Pedido que reaparece no AGUARDANDO volta a ser tentado (as rodadas do F2 são horas separadas), com
   o mesmo teto diário do F1 (F1_REMOVE_MAX); a hora do nosso move fica pra provar o desfeito no log. */
const _atendidosPorNos = new Map();   // id -> { em, numero }
const _tentF2 = new Map();            // id -> { dia, n }
function _tentativasF2(id) {
  const hoje = new Date().toISOString().slice(0, 10);
  const r = _tentF2.get(String(id));
  if (r && r.dia === hoje) return r;
  if (_tentF2.size > 2000) { for (const [k, v] of _tentF2) if (v.dia !== hoje) _tentF2.delete(k); }
  const novo = { dia: hoje, n: 0 };
  _tentF2.set(String(id), novo);
  return novo;
}
async function _fluxo2(token) {
  const { inicial, final } = getPeriodo();
  const _adiadosF2 = _adiados.podar('girassol');
  const lista = await getPedidosPorStatus(token, SITUACAO_AGUARDANDO, inicial, final);
  const _lista2 = lista;
  /* lote em rodízio: com mais pedidos que MAX_F2, cada rodada pega a próxima fatia (nenhum fica sempre de fora) */
  const _ini2 = _lista2.length > MAX_F2 ? (_cursorF2 % _lista2.length) : 0;
  const batch = _lista2.length > MAX_F2 ? _lista2.slice(_ini2, _ini2 + MAX_F2).concat(_lista2.slice(0, Math.max(0, _ini2 + MAX_F2 - _lista2.length))) : _lista2;
  _cursorF2 += MAX_F2;
  /* 19/10 (Codex #712): pedido ADIADO pelo ML que já saiu da janela de 15 dias não vem na lista (e a lista é paginada) —
     busca pelo id: no máximo a cada 30 min por pedido e até 20 por rodada. Só sai da lista de adiados quando o detalhe
     CONFIRMA que não está mais no AGUARDANDO (foi pro ATENDIDO, cancelou...) — nunca só porque o PATCH respondeu. */
  { const _naLista = new Set(lista.map(x => String(x && x.id)));
    let _extra = 0;
    /* Codex #712: fila pela hora marcada (quem nunca foi conferido primeiro, depois o mais atrasado) — sem isso, com
       mais de 40 adiados, os do fim do mapa nunca chegavam a vez */
    const _filaA = Object.entries(_adiadosF2).sort((a, b) => (Number(a[1] && a[1].proxima) || 0) - (Number(b[1] && b[1].proxima) || 0));
    for (const [idA, regA] of _filaA) {
      if (_extra >= 20) break;
      if (_naLista.has(idA)) continue;
      if (regA && regA.proxima && Date.now() < Number(regA.proxima)) continue;
      _extra++;
      let detA = null;
      try { detA = await getPedidoDetalhe(token, idA); }
      catch (e) { if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') throw e; detA = null; }
      /* 15/12 (Codex A075): sai da lista só com PROVA de que saiu do AGUARDANDO (situação com id válido e diferente);
         resposta incompleta (situação vazia/sem id) fica e volta em 30 min — e só entra no lote quem está provadamente no AGUARDANDO */
      if (_adiados.saiuDoAguardando(detA, SITUACAO_AGUARDANDO)) { _adiados.remover('girassol', idA); continue; }
      _adiados.agendar('girassol', idA, Date.now() + 30 * 60000);
      if (_adiados.noAguardando(detA, SITUACAO_AGUARDANDO)) batch.push(detA);
    } }
  console.log(`[F2] ${lista.length} encontrados | processando ${batch.length}`);
  _trava.anotar('F2', { encontrados: lista.length, processando: batch.length, cobertura: lista.cobertura || null });   /* (22/12, A057) */
  /* Codex #1336: a hora do nosso move só serve pra provar o desfeito — vale 2 dias (o pedido que seguiu pro despacho
     não volta pra lista e ficaria na memória pra sempre) */
  for (const [k, v] of _atendidosPorNos) if (Date.now() - v.em > 2 * 86400000) _atendidosPorNos.delete(k);
  let _naoME = 0, _comEtq = 0, _semEtq = 0, _desconhecido = 0, _flexN = 0, _rastN = 0;   /* comEtiqueta/semEtiqueta só contam resposta CONFIRMADA do ML (Codex #722) */
  let _encerradoN = 0, _semDetalhe = 0, _naoAplicadosF2 = 0, _desfeitosF2 = 0, _barradosF2 = 0;   /* 15/12 (Codex A051/A053/A055) */
  let mlToken = null;
  try { mlToken = await garantirTokenML(); } catch (e) {
    _trava.anotar('F2', { semTokenML: String((e && e.message) || e).slice(0, 160) });
    console.warn('[F2] Sem token ML:', e.message);
  }
  let movidos = 0;
  const _vezF2 = [];   /* (22/12, A057) idem no F2 */
  for (const p of batch) {
    if (!_trava.vigente('F2')) { console.warn(`[F2] rodada superada (a trava foi liberada e outra assumiu) — parando sem mexer em mais pedidos`); break; }
    _vezF2.push(p.id);
    { const marca = _atendidosPorNos.get(String(p.id));
      if (marca) {
        _atendidosPorNos.delete(String(p.id)); _desfeitosF2++;
        console.error(`[F2] \u21a9\ufe0f DESFEITO PELO BLING — pedido ${p.id}` + (marca.numero ? ` (nº ${marca.numero})` : '') +
          `: nós movemos pro ATENDIDO em ${new Date(marca.em).toISOString()} e ele está no AGUARDANDO de novo (agora ${new Date().toISOString()}).`);
      } }
    if (jaProcessado('F2', p.id)) { continue; }
    if (!isMercadoEnviosPorLoja(p)) { _naoME++; _trava.decidiu('F2', { id: p.id, numero: p.numero, loja: p.loja && p.loja.id, decisao: 'loja fora do Mercado Envios' }); continue; }
    let pDetalhe = p, detalheOk = false;   // Codex #712: sem o detalhe (nota, itens) não dá pra gerar nota com segurança
    try {
      const _det = await getPedidoDetalhe(token, p.id);
      if (_det) { pDetalhe = _det; detalheOk = true; }
    } catch (e) {
      if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') throw e;
      console.error(`[F2] Erro detalhe ${p.id}:`, e.message);
    }
    /* 15/12 (Codex A053): sem o detalhe ATUAL não decide — a situação da lista pode ter minutos (cancelado depois da listagem) */
    if (!detalheOk) { _semDetalhe++; _trava.decidiu('F2', { id: p.id, numero: p.numero, decisao: 'fica (sem o detalhe atual do Bling)' }); continue; }
    const rastreio = getCodigoRastreio(pDetalhe);
    const isFlex = String(pDetalhe?.transporte?.volumes?.[0]?.servico || '').toUpperCase().includes('FLEX');
    console.log(`[F2] Pedido ${p.id} | loja=${p.loja?.id} | rastreio="${rastreio}" | flex=${isFlex}`);

    // FIX BUG (27/06/2026): usar pDetalhe (atualizado) em vez de p (lista inicial, dado velho)
    // Antes era: if (p.situacao?.id !== SITUACAO_AGUARDANDO) continue;
    // O dado da lista pode ter minutos de defasagem, e o pedido pode ter sido CANCELADO no Bling
    if (pDetalhe?.situacao?.id !== SITUACAO_AGUARDANDO) {
      console.log(`[F2] Pedido ${p.id} já não está em AGUARDANDO (situação atual: ${pDetalhe?.situacao?.id}) — pulando`);
      continue;
    }

    let deveAtender = false;
    let _envF2Ult = null, _decisaoF2 = null;   /* o que o ML disse do envio (status/substatus) — vai pra amostra */
    if (isFlex) {
      deveAtender = true; _flexN++; _decisaoF2 = 'mover pro ATENDIDO (Flex, sem consulta ao ML)';
    } else if (rastreio !== '') {
      deveAtender = true; _rastN++; _decisaoF2 = 'mover pro ATENDIDO (já tem rastreio no Bling, sem consulta ao ML)';
    } else {
      // Sem rastreio → verifica no ML
      const numeroLoja = pDetalhe?.numeroLoja || p?.numeroLoja;
      if (mlToken && numeroLoja) {
        const _envF2 = {};
        _envF2Ult = _envF2;
        deveAtender = await temEtiquetaML(mlToken, numeroLoja, _envF2);
        if (_envF2.indeterminado) { _desconhecido++; _decisaoF2 = 'fica (o ML não deu leitura válida do envio — etiqueta desconhecida)'; }
        else if (deveAtender) { _comEtq++; _decisaoF2 = 'mover pro ATENDIDO (etiqueta confirmada no ML)'; }
        else if (_envF2.encerrado) { _encerradoN++; _decisaoF2 = 'fica (envio encerrado no ML: ' + _envF2.status + ')'; }
        else { _semEtq++; _decisaoF2 = 'fica (sem etiqueta no ML)'; }
        /* 17/10: o ML pede a nota e o Bling não tem — gera (ver _emitirNFQuandoMLPede) */
        if (!deveAtender && !_envF2.indeterminado && detalheOk && _trava.vigente('F2') && String(_envF2.substatus || '') === 'invoice_pending') await _emitirNFQuandoMLPede(token, p, pDetalhe);
        if (!deveAtender && _adiados.adiado(_envF2.substatus) && !_adiados.registrar('girassol', p.id, { substatus: _envF2.substatus })) console.warn(`[F2] pedido ${p.id} adiado pelo ML, mas a lista de adiados não gravou (disco) — tento de novo na próxima rodada`);
        if (deveAtender) console.log(`[F2] Pedido ${p.id} tem etiqueta no ML → move para ATENDIDO`);
      } else { _desconhecido++; _decisaoF2 = 'fica (sem token do ML ou sem número do pedido na loja — etiqueta desconhecida)'; }
    }
    _trava.decidiu('F2', { id: p.id, numero: p.numero, flex: isFlex, rastreio: !!rastreio, ml: (typeof _envF2Ult !== 'undefined' && _envF2Ult) || null, decisao: _decisaoF2 });
    if (!deveAtender) continue;

    // PROTEÇÃO EXTRA: re-checa situação IMEDIATAMENTE antes do PATCH
    // Defende contra mudanças que aconteceram durante o temEtiquetaML (que demora 1-2s)
    /* 15/12 (Codex A053): além da situação, o mesmo pedido, o mesmo canal e a mesma venda (peça comum com a lib). Leitura
       que falha = não move. A janela que sobra entre esta leitura e o PATCH é de milissegundos. */
    if (!_trava.vigente('F2')) break;   /* Codex #722: rodada superada não move */
    { const r = await _etq.relerParaMover({ getPedidoDetalhe, isMercadoEnviosPorLoja }, token, pDetalhe, SITUACAO_AGUARDANDO);
      if (!r.ok) { _barradosF2++; console.log(`[F2] ⚠️ Pedido ${p.id}: ABORTANDO move por segurança — ${r.motivo}`); continue; } }
    if (!_trava.vigente('F2')) break;   /* Codex #1336: a releitura pode demorar além da trava — rodada superada não move */

    const _t2 = _tentativasF2(p.id);
    try {
      await alterarSituacao(token, p.id, SITUACAO_ATENDIDO);
    } catch (e) {
      if (e.code === 401 || e.message === 'TOKEN_EXPIRADO') throw e;
      console.error(`[F2] Erro ao mover ${p.id}:`, e.message);
      continue;
    }
    _t2.n++;
    /* 15/12 (Codex A055): confere se pegou — o 200 do Bling é promessa, não fato */
    await new Promise(r => setTimeout(r, 1200));   // fôlego pro Bling aplicar
    const conf2 = await _etq.situacaoDepois(getPedidoDetalhe, token, p.id);
    if (conf2 === SITUACAO_ATENDIDO) {
      movidos++;
      _atendidosPorNos.set(String(p.id), { em: Date.now(), numero: p.numero || null });
    } else if (conf2 === null) {
      movidos++;   // a chamada foi aceita; sem marcar — a próxima rodada relê antes de qualquer PATCH
      console.warn(`[F2] Pedido ${p.id} — chamada aceita, mas não consegui CONFERIR. Não marco como feito; a próxima rodada revê.`);
    } else if (conf2 === SITUACAO_AGUARDANDO) {
      _naoAplicadosF2++;
      console.error(`[F2] ⚠️ BLING ACEITOU MAS NÃO APLICOU — pedido ${p.id}` + (p.numero ? ` (nº ${p.numero})` : '') +
        `: pedi ATENDIDO e ao reler ele continua no AGUARDANDO. Sem marcar como feito — a próxima rodada tenta de novo.`);
    } else {
      /* mudou legitimamente (cancelado, despachado...) entre o PATCH e a releitura: nada mais a fazer hoje */
      console.log(`[F2] Pedido ${p.id} — depois do PATCH está na situação ${conf2}; dou por encerrado hoje`);
      marcarProcessado('F2', p.id);
    }
    if (_t2.n >= REMOVE_MAX && !jaProcessado('F2', p.id)) {
      console.log(`[F2] Pedido ${p.id} — ${_t2.n} tentativas hoje, desistindo até a virada (teto ${REMOVE_MAX})`);
      marcarProcessado('F2', p.id);
    }
  }
  if (lista.cobertura && _trava.vigente('F2')) lista.cobertura.rodadaFeita(_vezF2, _lista2.map((x) => x.id));   /* (22/12, A057 · Codex #1460) no fim da rodada, como no F1 */
  _trava.anotar('F2', { movidos, foraDoMercadoEnvios: _naoME, comEtiqueta: _comEtq, semEtiqueta: _semEtq, etiquetaDesconhecida: _desconhecido, flex: _flexN, comRastreio: _rastN,
    envioEncerrado: _encerradoN, semDetalhe: _semDetalhe, barradosNaReleitura: _barradosF2, aceitosENaoAplicados: _naoAplicadosF2, desfeitos: _desfeitosF2 });
  console.log(`[F2] movidos=${movidos}` + (_naoAplicadosF2 ? ` | \u26a0\ufe0f ACEITOS E NÃO APLICADOS=${_naoAplicadosF2}` : '') + (_desfeitosF2 ? ` | \u21a9\ufe0f DESFEITOS PELO BLING=${_desfeitosF2}` : ''));
}

async function rotinaExpediente() {
  await comGuard('F1', () => comTokenRenewable(_fluxo1));
}

async function rotinaVirada() {
  console.log('[rotinas] === VIRADA ===');
  limparMemoriaAntiga();
  await comGuard('F2', () => comTokenRenewable(_fluxo2));
}

async function rotinaManha() {
  console.log('[rotinas] === MANHÃ ===');
  await comGuard('F2', () => comTokenRenewable(_fluxo2));
}

module.exports = { rotinaExpediente, rotinaVirada, rotinaManha, estadoFluxos: () => _trava.estado() };
