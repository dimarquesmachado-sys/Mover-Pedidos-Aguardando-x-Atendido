'use strict';

/**
 * Escada de reengajamento + trava de prazo — lixas A COMBINAR.
 *
 * Extraído de fluxos.js (modularização). Roda via cron (index.js chama
 * fluxos.rotinaEscadaIndisponivel, que reexporta esta função).
 *
 * Pra cada pedido travado em grão INDISPONÍVEL ainda sem NF: avisa a cliente
 * (escada de até MAX_AVISOS nudges) e, na hora do corte da coleta do dia,
 * troca pelo grão mais próximo + emite a NF.
 *
 * É autocontida: faz os requires pesados (lcp, blingPedidos, substituicao,
 * prazoPostagem, lixasService) lazy lá dentro. Do escopo do módulo usa só
 * ml, tracker e a flag AUTO_EMITIR_HABILITADO (reproduzidos abaixo).
 */

const ml = require('./mlApi');
const tracker = require('./supabaseTracker');
const { mandarUmaVez } = require('./avisoUmaVez');

// a escada EMITE NF -> respeita o mesmo portao da auto-emissao (mesma leitura do fluxos.js)
const AUTO_EMITIR_HABILITADO = (process.env.LIXAS_AUTO_EMITIR_NF_HABILITADO || 'false').toLowerCase() === 'true';

async function rotinaEscadaIndisponivel(opts = {}) {
  const dryRun = !!opts.dryRun;
  // CORTE = a hora da COLETA do dia (não "X h antes do prazo do ML"). A escada acha a
  // última coleta que ainda cumpre o prazo do ML e faz a troca+NF um pouco antes dela
  // (folga de preparo). Os avisos à cliente se espalham até esse corte. Coletas em SP:
  // seg–sex no CORTE_SEMANA_HORA, sáb no CORTE_SABADO_HORA, domingo sem coleta.
  const CORTE_SEMANA_HORA = Number(process.env.LIXAS_ESCADA_CORTE_SEMANA_HORA) || 12;  // seg–sex (meio-dia)
  const CORTE_SABADO_HORA = Number(process.env.LIXAS_ESCADA_CORTE_SABADO_HORA) || 9;   // sábado (9h)
  const COLETA_LEAD_MIN   = Number(process.env.LIXAS_ESCADA_COLETA_LEAD_MIN) || 60;    // folga de preparo antes da coleta (min)
  const TZ_OFFSET_H       = Number(process.env.LIXAS_ESCADA_TZ_OFFSET ?? -3);          // fuso SP
  const MARGEM_EXTRA_H    = Number(process.env.LIXAS_ESCADA_MARGEM_EXTRA_HORAS) || 0;  // colchão extra antes do corte (opcional)
  const MAX_AVISOS        = Number(process.env.LIXAS_ESCADA_MAX_AVISOS) || 3;
  const INTERVALO_MAX     = Number(process.env.LIXAS_ESCADA_AVISO_INTERVALO_HORAS) || 24;     // teto entre avisos (prazo longo)
  const INTERVALO_MIN     = Number(process.env.LIXAS_ESCADA_AVISO_INTERVALO_MIN_HORAS) || 1;  // piso entre avisos (prazo curto)
  const DIAS              = Number(opts.dias ?? process.env.LIXAS_ESCADA_DIAS) || 30;
  // ?margem=H (debug): troca quando faltam <= H horas pro corte (preview). Sem isso, usa MARGEM_EXTRA_H.
  const limiarCorteH = (opts.margemHoras != null && Number(opts.margemHoras) > 0) ? Number(opts.margemHoras) : MARGEM_EXTRA_H;
  const corteCfg = { corteSemanaHora: CORTE_SEMANA_HORA, corteSabadoHora: CORTE_SABADO_HORA, leadMin: COLETA_LEAD_MIN, tzOffsetH: TZ_OFFSET_H };

  const stats = { dryRun, corte_semana_hora: CORTE_SEMANA_HORA, corte_sabado_hora: CORTE_SABADO_HORA, limiar_corte_h: limiarCorteH, verificados: 0, avisados: 0, aguardando_prazo: 0, substituidos: 0, erros: 0, pulados: 0, lista: [] };
  if (!tracker.configurado()) { stats.desligada = 'supabase_nao_configurado'; return stats; }

  const ESCADA_HABILITADA = (process.env.LIXAS_ESCADA_HABILITADO || 'true').toLowerCase() === 'true';
  if (!ESCADA_HABILITADA) { stats.desligada = 'LIXAS_ESCADA_HABILITADO=false'; return stats; }
  // a escada EMITE NF -> respeita o mesmo portao da auto-emissao
  if (!AUTO_EMITIR_HABILITADO) { stats.desligada = 'AUTO_EMITIR_HABILITADO=false'; return stats; }

  const lcp = require('./lixasCombinarPendentes');
  const lixasService = require('../lixas-combinar/lixasService');
  const bp = require('../lixas-combinar/blingPedidos');
  const sub = require('../lixas-combinar/substituicao');
  const prazoMod = require('./prazoPostagem');

  // candidatos: travados no erro de INDISPONIVEL, ainda sem NF.
  // Busca em DOIS status: precisa_atencao_humano (acabou de travar, ainda nao avisado)
  // E aguardando_resposta (a escada ja avisou -> esperando a cliente escolher; o
  // lerRespostas trata a resposta dela, a escada so reforca o aviso e trava no prazo).
  // As listas INTEIRAS (Codex A180): so as 100 mais novas deixava de fora a mais velha, a que esta perto do corte. A
  // leitura que parou no meio e dita — "nao li" nao e "nao tem"; o que deu pra ler segue.
  const [listaHumano, listaAguard] = await Promise.all([
    lcp.listarTodas({ dias: DIAS, status: 'precisa_atencao_humano' }),
    lcp.listarTodas({ dias: DIAS, status: 'aguardando_resposta' })
  ]);
  const paradas = [listaHumano, listaAguard].filter(l => !l.completa).map(l => l.erro);
  if (paradas.length) {
    stats.leitura_incompleta = paradas; stats.erros++;
    console.error(`[escada] 🚨 nao vi todas as vendas travadas: ${paradas.join(' · ')} — as que faltaram ficam pra proxima rodada`);
  }
  const _vistos = new Set();
  const candidatos = [];
  for (const v of [
    ...listaHumano.data,
    ...listaAguard.data
  ]) {
    if (!/indispon/i.test(String(v.bling_erro || '')) || v.nf_emitida_em) continue;
    // Conclusao manual = NF emitida POR FORA do painel: editar e emitir aqui criaria
    // uma SEGUNDA nota. E venda cancelada (ou em quarentena) nao se monta.
    if (v.processado_manual_em) continue;
    // Etiqueta ja gerada: a escada edita e emite DIRETO (nao passa pelo
    // processarAutoEmissao), entao a Guarda 1.6 nao a protege — precisa da guarda aqui.
    if (v.ml_etiqueta_em) continue;
    if (v.venda_cancelada_em || v.status === 'venda_cancelada' || v.status === 'cancelada_quarentena' || v.status === 'cancelado') continue;
    const k = String(v.order_id);
    if (_vistos.has(k)) continue;
    _vistos.add(k);
    candidatos.push(v);
  }

  for (const v of candidatos) {
    const orderId = v.order_id;
    stats.verificados++;
    try {
      // 1. pedido estruturado (contem o grao indisponivel)
      let pedidoEstruturado = null;
      try { pedidoEstruturado = JSON.parse(v.ia_pedido_estruturado || 'null'); } catch (_) {}
      if (!Array.isArray(pedidoEstruturado) || pedidoEstruturado.length === 0) {
        stats.pulados++; stats.lista.push({ order_id: orderId, acao: 'pulado', motivo: 'sem_pedido_estruturado' }); continue;
      }

      // 2. graos disponiveis no Bling
      const graosResult = await lixasService.getGraosDisponiveisPorSkuACombinar(v.sku_a_combinar);
      if (!graosResult.ok || !Array.isArray(graosResult.graos) || graosResult.graos.length === 0) {
        stats.pulados++; stats.lista.push({ order_id: orderId, acao: 'pulado', motivo: 'sem_graos_bling' }); continue;
      }

      // 3. PRAZO de postagem real (via shipment do ML)
      let prazo = null;
      // infoEnvio no escopo do loop: o resumo do shipment lido aqui e reusado mais
      // abaixo, antes de escrever no Bling (evita uma segunda chamada ao ML).
      let infoEnvio = null;
      try {
        const info = await ml.getPrazoPostagem(orderId);
        infoEnvio = info;
        // O getPrazoPostagem ja traz o status do PEDIDO ao vivo. Sem olhar isso, o ramo
        // do lembrete (que roda antes do corte) manda "escolha os graos" pra quem
        // acabou de cancelar — os marcadores do snapshot so mudam no poll horario.
        const _stVivo = String((info && (info.order_status || info.status)) || '').toLowerCase();
        if (['cancelled', 'invalid'].includes(_stVivo)) {
          try {
            await lcp.atualizarVenda(orderId, {
              status: 'venda_cancelada', ml_status: _stVivo,
              ml_status_atualizado_em: new Date().toISOString(),
              venda_cancelada_em: new Date().toISOString()
            }, { somenteSe: lcp.semReservaAtiva() });
          } catch (_) {}
          console.warn(`[escada] order ${orderId} CANCELADA no ML — nao mando lembrete nem escalono`);
          stats.pulados++; stats.lista.push({ order_id: orderId, acao: 'pulado', motivo: 'cancelada_no_ml' });
          continue;
        }
        prazo = prazoMod.calcularPrazoPostagem(info && info.shipment_bruto ? info.shipment_bruto : {});
      } catch (e) {
        stats.pulados++; stats.lista.push({ order_id: orderId, acao: 'pulado', motivo: 'sem_prazo: ' + e.message }); continue;
      }
      if (!prazo || !prazo.ok || !prazo.prazo_postagem) {
        stats.pulados++; stats.lista.push({ order_id: orderId, acao: 'pulado', motivo: 'prazo_indeterminado' }); continue;
      }
      const horas = (new Date(prazo.prazo_postagem).getTime() - Date.now()) / 3600e3;

      // CORTE de coleta deste pedido: a última coleta (seg–sáb) que ainda cumpre o
      // prazo do ML, menos a folga de preparo. É QUANDO a troca+NF tem que estar pronta.
      const corte = prazoMod.calcularCorteColeta(prazo.prazo_postagem, corteCfg);
      if (!corte.ok) {
        stats.pulados++;
        stats.lista.push({ order_id: orderId, acao: 'pulado', motivo: 'corte_indeterminado: ' + (corte.motivo || ''), prazo_ml: prazo.prazo_postagem });
        continue;
      }
      const corteMs = new Date(corte.corte_iso).getTime();
      const horasAteCorte = (corteMs - Date.now()) / 3600e3;   // tempo até ter que trocar (negativo = já passou)
      // janela pra espalhar os avisos: da venda até o corte de coleta
      let janelaH = v.data_venda ? (corteMs - new Date(v.data_venda).getTime()) / 3600e3 : horasAteCorte;
      if (!Number.isFinite(janelaH) || janelaH <= 0) janelaH = Math.max(horasAteCorte, 1);
      const INTERVALO = Math.min(INTERVALO_MAX, Math.max(INTERVALO_MIN, janelaH / MAX_AVISOS));
      const _reg = { corte: corte.corte_iso, coleta: corte.coleta_iso, dia_coleta: corte.dia_coleta, faltam_corte_h: Math.round(horasAteCorte * 10) / 10, intervalo_h: Math.round(INTERVALO * 10) / 10 };

      // 4. ainda NÃO chegou no corte de coleta -> REENGAJA a cliente (escada de avisos)
      //    antes de trocar. Dá a chance dela escolher; só troca sozinha no corte.
      if (horasAteCorte > limiarCorteH) {
        // sem as colunas de controle (escada_avisado_em/escada_avisos) NAO avisa — sem
        // dedup viraria spam. Degrada pro v1 (so trava no prazo) e sinaliza pro Diego.
        const temColunasEscada = (v.escada_avisos !== undefined) || (v.escada_avisado_em !== undefined);
        if (!temColunasEscada) {
          stats.faltam_colunas_escada = true;
          stats.aguardando_prazo++;
          stats.lista.push({ order_id: orderId, acao: 'aguardando', motivo: 'colunas_escada_ausentes_so_trava', horas_ate_prazo: Math.round(horas * 10) / 10 });
          continue;
        }

        const avisos = Number(v.escada_avisos) || 0;
        // respeita TANTO o ultimo aviso da escada QUANTO o ultimo da IA (lerRespostas),
        // pra nunca mandar duas mensagens "escolha um grao" coladas.
        const ultimoAvisoTs = Math.max(
          v.escada_avisado_em ? new Date(v.escada_avisado_em).getTime() : 0,
          v.ia_processado_em  ? new Date(v.ia_processado_em).getTime()  : 0
        );
        const horasDesdeAviso = ultimoAvisoTs ? (Date.now() - ultimoAvisoTs) / 3600e3 : Infinity;
        const podeAvisar = avisos < MAX_AVISOS && horasDesdeAviso >= INTERVALO;

        if (!podeAvisar) {
          stats.aguardando_prazo++;
          stats.lista.push({ order_id: orderId, acao: 'aguardando', avisos, horas_ate_prazo: Math.round(horas * 10) / 10, ..._reg, prazo: prazo.prazo_postagem });
          continue;
        }

        // monta o aviso escalonado (nivel = avisos+1) com graos indisponiveis + sugestoes
        const indispo = sub.graosIndisponiveisDoPedido(pedidoEstruturado, graosResult.graos_todos)
          .map(x => ({ grao: x.grao, sugestoes: sub.sugerirGraosProximos(x.grao, graosResult.graos, 2) }));
        const nivel = avisos + 1;
        const msg = sub.montarMsgReengajamento(indispo, nivel);
        if (!msg) {  // estoque do grao voltou -> nada a avisar; deixa o prazo decidir
          stats.aguardando_prazo++;
          stats.lista.push({ order_id: orderId, acao: 'aguardando', motivo: 'sem_grao_indisponivel_agora', horas_ate_prazo: Math.round(horas * 10) / 10 });
          continue;
        }

        if (dryRun) {
          stats.avisados++;
          stats.lista.push({ order_id: orderId, acao: 'avisaria', nivel, horas_ate_prazo: Math.round(horas * 10) / 10, ..._reg, indisponiveis: indispo, msg });
          continue;
        }

        // RESERVA O NIVEL ANTES DE MANDAR (Codex A179): o aviso saia e depois se gravava "avisei"; a gravacao que falhava
        // fazia a proxima rodada repetir o mesmo aviso. Agora grava primeiro, so se o nivel ainda e o que eu li (outra
        // rodada pode ter passado na frente) e a venda ainda esta viva. Sem a reserva, nao manda.
        const reservadoEm = new Date().toISOString();
        const eraAvisos = v.escada_avisos == null ? null : avisos, eraEm = v.escada_avisado_em || null;
        const res = await lcp.atualizarVenda(orderId, { escada_avisos: nivel, escada_avisado_em: reservadoEm }, {
          somenteSe: `escada_avisos=${eraAvisos === null ? 'is.null' : `eq.${eraAvisos}`}&venda_cancelada_em=is.null&nf_emitida_em=is.null&ml_etiqueta_em=is.null&processado_manual_em=is.null`
        });
        if (!res || !res.ok || res.bloqueada || (Array.isArray(res.data) && res.data.length !== 1)) {
          stats.erros++;
          stats.lista.push({ order_id: orderId, acao: 'erro', motivo: res && res.bloqueada ? 'a_venda_mudou' : 'nao_reservei_o_aviso', nivel });
          console.warn(`[escada] order ${orderId} nao reservei o aviso nivel ${nivel} — nao mando`);
          continue;
        }

        const r = await mandarUmaVez({ ml, packId: v.pack_id, orderId, texto: msg, assinatura: msg.slice(0, msg.indexOf(':') + 1), desde: eraEm ? new Date(eraEm).getTime() : 0 });
        if (!r.ok) {
          // nada saiu (ou nao se sabe): devolve o nivel, e a proxima rodada comeca lendo a conversa. Se a devolucao
          // falhar, o cliente fica com um aviso a menos — nunca com um repetido
          const volta = await lcp.atualizarVenda(orderId, { escada_avisos: eraAvisos, escada_avisado_em: eraEm }, { somenteSe: `escada_avisos=eq.${nivel}&escada_avisado_em=eq.${encodeURIComponent(reservadoEm)}` });
          if (!volta || !volta.ok) console.warn(`[escada] order ${orderId} nao devolvi o nivel ${nivel}: fica um aviso a menos`);
          stats.erros++;
          stats.lista.push({ order_id: orderId, acao: 'erro', motivo: r.incerto ? 'aviso_incerto' : 'falha_envio_aviso', nivel, detalhe: String(r.erro || '').slice(0, 160) });
          continue;
        }

        // aviso OK -> passa pra aguardando_resposta (lerRespostas trata a escolha da cliente). O nivel ja esta gravado:
        // se esta escrita falhar, o aviso nao se repete
        const upd = await lcp.atualizarVenda(orderId, { status: 'aguardando_resposta', escada_avisado_em: new Date().toISOString() });
        if (!upd || !upd.ok) console.warn(`[escada] order ${orderId} aviso enviado, mas nao gravei o status (o nivel ${nivel} ja estava gravado)`);
        stats.avisados++;
        stats.lista.push({ order_id: orderId, acao: 'avisado', nivel, horas_ate_prazo: Math.round(horas * 10) / 10 });
        console.log(`[escada] order ${orderId} aviso nivel ${nivel} enviado (grãos ${indispo.map(i => i.grao).join(',')}), faltavam ${Math.round(horas)}h`);
        continue;
      }

      // 5. PRAZO CHEGANDO -> resolve por substituicao (total = soma do pedido do cliente)
      const totalLixas = pedidoEstruturado.reduce((s, g) => s + Number(g.quantidade || 0), 0);
      // O total esperado e o que foi COMPRADO, nao a soma da propria escolha (Codex A172)
      const kits = await ml.kitsComprados(orderId, v.sku_a_combinar);
      if (kits === null) {
        stats.aguardando_prazo++; stats.lista.push({ order_id: orderId, acao: 'aguardando', motivo: 'quantidade_nao_lida', ..._reg });
        continue;
      }
      const comprado = Number(graosResult.lixas_por_kit) * kits;
      if (totalLixas !== comprado) {
        if (!dryRun) await lcp.atualizarVenda(orderId, { status: 'precisa_atencao_humano', bling_erro: `escada: a escolha soma ${totalLixas} lixas e foram compradas ${comprado} (${kits} kit${kits > 1 ? 's' : ''}) — completar e montar na mao` });
        stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'soma_diverge', soma: totalLixas, comprado });
        continue;
      }
      const resolvido = sub.resolverPedidoComSubstituicao(
        pedidoEstruturado, graosResult.graos_todos, totalLixas, graosResult.unidades_por_pacote || 10
      );
      // O Bling nao mostrou o saldo de que a troca depende: espera a proxima passada (Codex A168). O bling_erro fica como
      // esta — e o "indisponivel" dele que traz a venda de volta pra ca.
      if (resolvido.erro === 'saldo_nao_lido') {
        stats.aguardando_prazo++; stats.lista.push({ order_id: orderId, acao: 'aguardando', motivo: 'saldo_nao_lido', detalhe: resolvido.detalhe, ..._reg });
        console.warn(`[escada] order ${orderId} ${resolvido.detalhe}`);
        continue;
      }
      if (!resolvido.ok || !Array.isArray(resolvido.pedidoFinal) || resolvido.pedidoFinal.length === 0) {
        if (!dryRun) await lcp.atualizarVenda(orderId, { bling_erro: `escada: nao resolvi por substituicao (${resolvido.erro || 'total nao fecha'})`.slice(0, 500) });
        stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'substituicao_nao_resolveu', detalhe: resolvido.erro || resolvido.avisos });
        continue;
      }

      // dryRun: so reporta o que FARIA
      if (dryRun) {
        // Preview NAO reserva nada, entao nao mexe em _libEsc (que so e declarado
        // abaixo — tocar aqui dava ReferenceError por TDZ em toda simulacao).
        stats.substituidos++;
        stats.lista.push({ order_id: orderId, acao: 'substituiria', horas_ate_prazo: Math.round(horas * 10) / 10, ..._reg, trocas: resolvido.trocas, pedido_final: resolvido.pedidoFinal });
        continue;
      }

      // 6. MONTA no Bling (preserva cupom/desconto)
      const idBuscaBling = v.pack_id || orderId;
      const dataVenda = v.data_venda ? String(v.data_venda).split('T')[0] : null;
      // RESERVA ANTES DA EDICAO: editarPedidoComGraos ja reescreve os itens no Bling.
      // Reservar so antes do gerarNFe impedia a nota, mas o pedido de uma venda
      // etiquetada/postada/cancelada ja teria sido alterado — e isso nao se desfaz.
      // try/finally apos a reserva: promessa rejeitada do editarPedidoComGraos ou do
      // gerarNFe pulava pro catch do loop sem liberar, travando a venda por ate 10 min.
      // RESERVA + CHECAGENS AO VIVO. O try/finally precisa englobar TAMBEM a edicao e a
      // emissao (mais abaixo) — fechar antes liberaria o lease justo durante as duas
      // operacoes que ele existe pra proteger, e mataria o escopo do resEsc.
      // PREFLIGHT do envio ANTES de reservar: a reserva recusa qualquer linha com
      // ml_envio_indeterminado_em, e so o poll horario limpava essa marca — entao uma
      // falha transiente do ML travava a escada (que e sensivel a prazo de coleta) ate
      // a proxima varredura. Uma leitura boa aqui limpa a marca e destrava.
      // A releitura POS-reserva continua existindo, pra fechar a corrida da etiqueta.
      try {
        const _pre = await ml.getEnvioResumo(String(orderId));
        if (_pre && _pre.ok) {
          const _campos = {};
          if (v.ml_envio_indeterminado_em) _campos.ml_envio_indeterminado_em = null;
          if (_pre.temEtiqueta) {
            _campos.ml_etiqueta_em = new Date().toISOString();
            _campos.ml_shipment_status = _pre.status || null;
            _campos.ml_shipment_substatus = _pre.substatus || null;
          }
          if (Object.keys(_campos).length) await lcp.atualizarVenda(orderId, _campos);
          if (_pre.temEtiqueta) {
            console.warn(`[escada] order ${orderId} etiqueta JA gerada (${_pre.status}) — nao reservo`);
            stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'etiqueta_ja_gerada' });
            continue;
          }
        }
      } catch (e) {
        console.warn(`[escada] order ${orderId} preflight de envio falhou (segue pra reserva): ${e.message}`);
      }

      const resEsc = await lcp.reservarEmissao(orderId);
      if (!resEsc.ok) {
        console.warn(`[escada] order ${orderId} nao reservei (${resEsc.motivo}) — nao edito nem emito`);
        stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: `reserva_${resEsc.motivo}` });
        continue;
      }
      let _libEsc = false;
      try {
        // ENVIO AO VIVO — relido AGORA, nao o snapshot do passo 3. Entre aquela leitura
        // e este ponto passam a resolucao de graos e a reserva; uma etiqueta que ficou
        // imprimivel nesse intervalo passaria batida e a escada reescreveria e faturaria
        // um pedido ja etiquetado. O getEnvioResumo ja aplica toda a regra de etiqueta
        // (substatus nao-imprimiveis, postado, e cancelado COM evidencia de impressao).
        let _envLive = null;
        try { _envLive = await ml.getEnvioResumo(String(orderId)); }
        catch (e) { _envLive = { ok: false, erro: e.message }; }
        if (!_envLive || !_envLive.ok) {
          console.warn(`[escada] order ${orderId} envio indeterminado (${(_envLive && _envLive.erro) || 'sem resposta'}) — nao edito nem emito`);
          try { await lcp.atualizarVenda(orderId, { ml_envio_indeterminado_em: new Date().toISOString() }); } catch (_) {}
          stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'envio_indeterminado' });
          continue;
        }
        const _sr = { status: _envLive.status, substatus: _envLive.substatus };
        const _temEtiq = !!_envLive.temEtiqueta;

        let stEsc = null;
        try { stEsc = await ml.getOrderStatusResumo(String(orderId)); }
        catch (e) {
          console.warn(`[escada] order ${orderId} excecao checando status ML — nao emito: ${e.message}`);
          stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'status_ml_excecao' });
          continue;
        }
        if (!stEsc || !stEsc.ok) {
          console.warn(`[escada] order ${orderId} status ML indeterminado — nao emito`);
          stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'status_ml_indeterminado' });
          continue;
        }

        if (stEsc.cancelada) {
          const campos = {
            status: 'venda_cancelada', ml_status: stEsc.status,
            ml_status_atualizado_em: new Date().toISOString(),
            venda_cancelada_em: new Date().toISOString(),
            nf_emitindo_em: null, nf_emitindo_por: null
          };
          if (_temEtiq) {
            campos.ml_etiqueta_em = new Date().toISOString();
            campos.ml_shipment_status = (_sr && _sr.status) || null;
            campos.alerta_pos_venda = (
              `CANCELADA NO ML com etiqueta ja gerada (${(_sr && _sr.status) || '?'}). NAO DESPACHAR. ` +
              `Conferir devolucao/estorno no ML e a NF/pedido no Bling.`
            ).slice(0, 500);
          }
          const _updC = await lcp.atualizarVenda(orderId, campos, lcp.fecharLease(resEsc.token));
          _libEsc = !!(_updC && _updC.ok && (!Array.isArray(_updC.data) || _updC.data.length === 1));
          if (!_libEsc) console.error(`[escada] order ${orderId} 🚨 cancelada no ML mas NAO gravei`);
          console.warn(`[escada] order ${orderId} CANCELADA no ML — abortando antes de editar`);
          stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'cancelada_no_ml' });
          continue;
        }

        if (_temEtiq) {
          const _uE = await lcp.atualizarVenda(orderId, {
            ml_etiqueta_em: new Date().toISOString(),
            ml_shipment_status: (_sr && _sr.status) || null,
            ml_shipment_substatus: (_sr && _sr.substatus) || null,
            nf_emitindo_em: null, nf_emitindo_por: null
          }, lcp.fecharLease(resEsc.token));
          // So declara o lease fechado se a escrita REALMENTE aconteceu: senao o
          // finally pula a liberacao e a reserva fica ativa por ate 10 min sem
          // ninguem trabalhando — com a etiqueta detectada nao registrada.
          _libEsc = !!(_uE && _uE.ok && (!Array.isArray(_uE.data) || _uE.data.length === 1));
          if (!_libEsc) console.error(`[escada] order ${orderId} 🚨 etiqueta detectada mas NAO gravei — libero o lease`);
          console.warn(`[escada] order ${orderId} etiqueta JA gerada (${(_sr && _sr.status) || '?'}) — nao edito nem emito`);
          stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'etiqueta_ja_gerada' });
          continue;
        }


        // RENOVA a posse antes do passo irreversivel: as leituras ao ML e as chamadas ao
        // Bling podem passar do lease, e ai outro worker reservaria a mesma venda.
        if (!(await lcp.renovarEmissao(orderId, resEsc.token))) {
          console.warn(`[escada] order ${orderId} perdi a posse do lease — nao edito`);
          stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'lease_perdido' });
          continue;
        }
      const edit = await bp.editarPedidoComGraos({
        orderId: idBuscaBling, graosEscolhidos: resolvido.pedidoFinal, graosDisponiveis: graosResult.graos,
        unidadesPorPacote: graosResult.unidades_por_pacote, descricaoBase: graosResult.descricao,
        dataVenda, skuACombinar: v.sku_a_combinar || null, graosDaFamilia: graosResult.graos_todos, dryRun: false
      });
      if (!edit.ok) {
        await lcp.atualizarVenda(orderId, { bling_erro: `escada edit ${edit.etapa || ''}: ${edit.erro || ''}`.slice(0, 500) });
        await lcp.liberarEmissao(orderId, resEsc.token);
        stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'edit_falhou', etapa: edit.etapa }); continue;
      }
      await lcp.atualizarVenda(orderId, {
        bling_pedido_id: String(edit.pedidoId), bling_editado_em: new Date().toISOString(),
        ia_pedido_estruturado: JSON.stringify(resolvido.pedidoFinal), bling_erro: null
      });

      // 7. EMITE a NF (idempotente: se o pedido ja tem nota, o gerarNFe devolve ela). So fecha com a nota identificada
      if (!(await lcp.renovarEmissao(orderId, resEsc.token))) {
        console.warn(`[escada] order ${orderId} perdi a posse do lease — nao emito`);
        stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'lease_perdido' });
        continue;
      }
      // 8. AVISA a cliente da troca (best-effort, nao reverte se falhar). Vale tambem com a nota PENDENTE (Codex #2355): o pedido ja
      // foi trocado e gravado, a escada nao pega esta venda de novo, e quem fecha depois (revisarAtencaoHumana) nao sabe da troca
      const avisarTroca = async () => {
        try {
          const texto = sub.montarMsgSubstituicao(resolvido.trocas, resolvido.pedidoFinal, totalLixas);
          if (!texto) return false;
          return (await mandarUmaVez({ ml, packId: v.pack_id, orderId, texto, naDuvidaManda: true })).ok;   // (Codex A179) so tem esta chance: sem ler a conversa, manda
        } catch (e) {
          console.warn(`[escada] order ${orderId} aviso ao cliente falhou (o pedido ja foi trocado): ${e.message}`);
          return false;
        }
      };
      const nf = await bp.gerarNFe(edit.pedidoId);
      if (!nf.ok) {
        const _pNf = await lcp.atualizarVenda(orderId, { status: 'precisa_atencao_humano', nf_emitindo_em: null, nf_emitindo_por: null, nf_erro: `${nf.status || ''}: ${nf.erro || JSON.stringify(nf.detalhe || {}).slice(0, 200)}`.slice(0, 500) }, lcp.fecharLease(resEsc.token));
        // so avisa com o estado gravado: nenhuma linha gravada pode ser venda cancelada no meio (Codex #2355, 2a rodada)
        const _gravouNf = !!(_pNf && _pNf.ok && !(Array.isArray(_pNf.data) && _pNf.data.length !== 1));
        stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: nf.pendente ? 'nf_pendente' : 'nf_falhou', pedidoId: edit.pedidoId, ...(nf.pendente && _gravouNf ? { aviso_cliente: await avisarTroca() } : {}) }); continue;
      }
      // sucesso terminal fecha o lease na propria escrita
      const _persistE = await lcp.atualizarVenda(orderId, {
        nf_emitida_em: new Date().toISOString(), nf_id: nf.nfeId || null, nf_numero: nf.numero || null,
        nf_serie: nf.serie || null, nf_chave: nf.chave || null, nf_erro: null,
        nf_emitindo_em: null, nf_emitindo_por: null, status: 'processado'
      }, lcp.fecharLease(resEsc.token));
      // NF ja saiu. Sem registro, o painel pode oferecer Recuperar NF de novo depois que
      // o lease vencer — entao nao conta como sucesso nem avisa a cliente sobre um
      // estado que nao ficou gravado.
      if (!_persistE.ok || (Array.isArray(_persistE.data) && _persistE.data.length !== 1)) {
        console.error(`[escada] order ${orderId} 🚨 NF ${nf.numero || '?'} EMITIDA mas NAO gravada`);
        stats.erros++;
        stats.lista.push({ order_id: orderId, acao: 'erro', motivo: 'nf_emitida_sem_registro', nf: nf.numero || null });
        continue;
      }

      const avisoEnviado = await avisarTroca();

      stats.substituidos++;
      stats.lista.push({
        order_id: orderId, acao: 'substituido', horas_ate_prazo: Math.round(horas * 10) / 10,
        trocas: resolvido.trocas, pedido_final: resolvido.pedidoFinal,
        nf: nf.numero || 'ja_existia', aviso_cliente: avisoEnviado
      });
      console.log(`[escada] ✅ order ${orderId} substituido (${(resolvido.trocas || []).map(t => t.de + '→' + t.para).join(', ')}), NF ${nf.numero || 'ja existia'}, aviso=${avisoEnviado}, faltavam ${Math.round(horas * 10) / 10}h`);
      } finally {
        // Libera SO se nenhum desfecho ja fechou o lease na propria escrita.
        if (!_libEsc) await lcp.liberarEmissao(orderId, resEsc && resEsc.token);
      }
    } catch (e) {
      stats.erros++; stats.lista.push({ order_id: orderId, acao: 'erro', motivo: e.message });
      console.error(`[escada] order ${orderId} erro: ${e.message}`);
    }
  }

  if (stats.verificados > 0 || paradas.length) {
    console.log(`[escada]${dryRun ? ' (dryRun)' : ''} verificados=${stats.verificados} ${dryRun ? 'avisaria' : 'avisados'}=${stats.avisados} aguardando=${stats.aguardando_prazo} ${dryRun ? 'substituiria' : 'substituidos'}=${stats.substituidos} erros=${stats.erros} pulados=${stats.pulados}`);
  }
  return stats;
}

module.exports = { rotinaEscadaIndisponivel };
