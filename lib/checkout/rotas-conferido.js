'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ROTAS DE CONFERÊNCIA E CICLO — 5ª fatia do passo 4 (17/09/2026).

   As três últimas rotas de corpo idêntico: `conferido` (o estoquista termina o
   pedido e ele é arquivado), `run` e `sincronizar` (disparo manual do ciclo).

   O `conferido` chegou aqui idêntico por um caminho que vale registrar: ao medir
   esta fatia, a diferença entre as empresas era o `nf_id` que só a AMB e a
   Girassol gravavam — o link ↗ pra NF no Bling nunca aparecia na GOOD. Portada a
   capacidade (#488), o Codex achou que ela vinha com um furo junto: sem a guarda
   `!snapC.nf_anexada`, o campo grava o id da nota CANCELADA quando o admin anexa
   a NF à mão. As três ficaram com a guarda, e SÓ ENTÃO o corpo ficou igual.

   ⚠️ Este handler NÃO valida sessão: quem registra faz isso DEPOIS do portão do
   módulo (lição do #480, travada em teste).
   ──────────────────────────────────────────────────────────────────────────── */

function criar(cfg) {
  /* o SIT_VERIFICADO é o destino do pedido conferido, e ele DEPENDE DA EXPEDIÇÃO: com app de
     Expedição vai pra VERIFICADO e o app move pra DESPACHADOS depois; sem ela, vai direto pra
     DESPACHADOS. Por isso entra injetado, nunca lido de env aqui dentro — a lib não pode
     decidir o fluxo físico de uma empresa que ela não conhece.
     (A coerência entre a capacidade declarada e o valor da env é checada no boot por
     lib/checkout/conferir-expedicao.js.) */
  for (const n of ['prefixo', 'tag', 'json', 'readBody', 'readJson', 'writeJson', 'lerReservas',
                   'moverSituacao', 'arquivarFinalizado', 'sincronizarConferidos', 'rodarCiclo',
                   'CONFERIDOS_FILE', 'RESERVAS_FILE', 'CACHE_DIR', 'SIT_VERIFICADO',
                   'SYNC_ON', 'VERSAO']) {
    if (!cfg || cfg[n] == null) throw new Error('lib/checkout/rotas-conferido: falta ' + n);
  }
  const { prefixo, tag, json, readBody, readJson, writeJson, lerReservas, moverSituacao,
          arquivarFinalizado, sincronizarConferidos, rodarCiclo,
          CONFERIDOS_FILE, RESERVAS_FILE, CACHE_DIR, SIT_VERIFICADO, SYNC_ON, VERSAO } = cfg;
  /* 23/11 — O "↻ ATUALIZAR" DO PAINEL (o dono: "é meio lerdo o checkout. eu clico em atualizar tb, e nem sempre reflete o
     bling"). Duas coisas faziam o clique não trazer o pedido que acabou de ir pro ATENDIDO:
       · com um ciclo já rodando (o do relógio, de 10 em 10 min), o clique era DESCARTADO ("já em andamento — pulei") — e
         aquele ciclo tirou a foto do ATENDIDO antes do clique, então não traz o pedido novo;
       · o painel recarregava a lista 4 e 8 s depois, antes de qualquer ciclo terminar.
     Agora o pedido de ciclo nunca se perde: se há um rodando, roda OUTRO logo depois; e se chegou outro clique depois do
     começo do ciclo que acabou de rodar, roda mais um. Um laço só por processo (cliques juntos viram um ciclo só) e com
     teto. O painel espera um ciclo que tenha COMEÇADO depois do clique (ciclo_comecou_em na /lista). */
  const _cfgEspera = Number(cfg.esperaEntreTentativasMs) > 0 ? Number(cfg.esperaEntreTentativasMs) : 5000;
  /* Codex #971: o "force" (re-cacheia tudo) de um pedido que chega enquanto o laço já espera NÃO pode se perder — fica
     pendente e vai no PRÓXIMO ciclo que o laço rodar (e volta a ficar pendente se esse foi pulado) */
  const _cfgPrazoCiclo = Number(cfg.prazoCicloMs) > 0 ? Number(cfg.prazoCicloMs) : 16 * 60 * 1000;   /* > watchdog de 15 min do ciclo */
  /* Codex #971: o teto de tentativas era 60 × 5 s = 5 min — MENOS que os 15 min em que um ciclo do relógio pode legitimamente
     continuar rodando (até o watchdog dele). O pedido era abandonado antes disso. Agora o teto é de TEMPO e cobre o
     watchdog com folga: 20 min sem conseguir rodar (contados do último pedido atendido ou do começo do laço) */
  const _cfgHorizonte = Number(cfg.horizonteTentativasMs) > 0 ? Number(cfg.horizonteTentativasMs) : 20 * 60 * 1000;
  let _ultimoPedidoCiclo = 0, _lacoCiclo = false, _forcaPendente = false;
  function pedirCiclo(motivo, forcar, quando) {
    _ultimoPedidoCiclo = Math.max(_ultimoPedidoCiclo, Number(quando) || Date.now());
    if (forcar) _forcaPendente = true;
    if (_lacoCiclo) return false;   /* já há quem rode: ele vê este pedido (o marco subiu, e o force fica pendente) */
    _lacoCiclo = true;
    (async () => {
      try {
        let limite = Date.now() + _cfgHorizonte;
        while (Date.now() < limite) {
          const inicio = Date.now();
          const f = _forcaPendente; _forcaPendente = false;
          let r = null;
          /* Codex #971: o await tem PRAZO — um ciclo que nunca termina não pode prender a trava do laço (senão todo /run
             seguinte vira "aceito" e nada roda). Estourou: trata como pulado; a próxima tentativa cai no watchdog do ciclo. */
          let _tm = null;
          try {
            r = await Promise.race([
              Promise.resolve().then(() => rodarCiclo(f ? 'manual-force' : 'manual', f)),
              new Promise((ok) => { _tm = setTimeout(() => ok({ pulado: true, prazo: true }), _cfgPrazoCiclo); })
            ]);
          } catch (e) { r = null; } finally { clearTimeout(_tm); }
          if (r && r.pulado) { if (f) _forcaPendente = true; await new Promise((ok) => setTimeout(ok, _cfgEspera)); continue; }   /* outro ciclo rodando: espera e tenta (o force continua pendente) */
          if (_ultimoPedidoCiclo <= inicio) return;   /* nenhum pedido depois do começo deste ciclo: atendido (no mesmo ms ainda é antes da foto, que vem depois) */
          limite = Date.now() + _cfgHorizonte;   /* rodou um e há pedido novo: o prazo do próximo conta daqui */
        }
      } finally { _lacoCiclo = false; }
    })();
    return true;
  }
  /* opcional (default false): só AMB/GOOD têm o bloco Full→DESPACHADOS no ciclo; a Girassol não — lá o Full
     segue pro VERIFICADO na hora, pra Expedição pegar (Codex #702). */
  const FULL_VAI_DESPACHADOS = cfg.FULL_VAI_DESPACHADOS === true;
  const fullJaDespachado = typeof cfg.fullJaDespachado === 'function' ? cfg.fullJaDespachado : () => false;   // opcional (AMB/GOOD)
  /* 07/12 — opcional: a TRAVA DO WMS (lib/checkout/rotas-galpao-separacao › travaDaFinalizacao; só a empresa com o galpão
     ligado) — o pedido só é finalizado depois de separado pelas listas de separação (ou liberado pelo admin) */
  const travaDaFinalizacao = typeof cfg.travaDaFinalizacao === 'function' ? cfg.travaDaFinalizacao : null;
  const aposFinalizar = typeof cfg.aposFinalizar === 'function' ? cfg.aposFinalizar : null;   /* (02/01/2027, opcional: o que foi embora sem o bipe da separação pede recontagem) */
  const path = require('path');

  return async function handle(req, res, urlObj, method, validarSessao) {
    const p = urlObj.pathname;

    if (method === 'POST' && p === (prefixo + '/conferido')) {
      const body = await readBody(req);
      const id = String(body.id || '');
      /* (15/12, K1 A017: as recusas dizem ok:false — o painel só aceita ok:true como sucesso) */
      if (!id) { json(res, 400, { ok: false, erro: 'id obrigatório' }); return true; }
      if (!require('./id-pedido').idPedido(id)) { json(res, 400, { ok: false, erro: 'id de pedido inválido' }); return true; }   /* 15/11 (Codex P2-1): o id vira caminho (cache, arquivo) — só dígitos */
      const snapC = readJson(path.join(CACHE_DIR, String(id), 'pedido.json'), null);
      const conf = readJson(CONFERIDOS_FILE, {});
      if (conf[id]) {   // JÁ finalizado por alguém → não refaz, não reimprime, não re-sincroniza
        json(res, 200, { ok: false, ja_finalizado: true, por: conf[id].user || '', em: conf[id].conferido_em });
        return true;
      }
      /* 15/12 (K1, A020): a TELA ANTIGA não conclui pedido que já saiu da lista — sem o pedido no cache (o ciclo tirou: saiu do
         ATENDIDO, cancelou, foi despachado) não há o que conferir, e a finalização mandaria pro Bling um pedido que já está
         noutro lugar (e gravaria um registro sem itens). Vale com ou sem a trava do WMS (a AMB não tem). A exceção é a de
         sempre: o Full do ML que o ciclo já despachou (Codex #702) — esse segue o caminho dele, abaixo */
      if (!snapC && !(FULL_VAI_DESPACHADOS && fullJaDespachado(id))) {
        json(res, 409, { ok: false, fora_do_cache: true, erro: 'esse pedido não está mais na lista (saiu do ATENDIDO no Bling) — atualize a lista; nada foi feito' });
        return true;
      }
      /* 24/12 — SEM NOTA FISCAL NÃO SAI (o dono: "sem NF não deixa dar entrada não"): só o liberado pelo admin — lib/checkout/pedido-sem-nf */
      const semNf = require('./pedido-sem-nf'), sn = semNf.situacao(CACHE_DIR, id, snapC);
      if (sn && sn.bloqueado) { json(res, 409, { ok: false, sem_nf: true, erro: semNf.ERRO }); return true; }
      /* 07/12 — A TRAVA DO WMS: antes de gravar qualquer coisa. O Full do ML que o ciclo já despachou (o cache dele já se foi —
         Codex #702) também não é separado aqui. A trava que estoura não finaliza (nunca no escuro) */
      if (travaDaFinalizacao) {
        let tv;
        /* (14/12, R03) `caixas`: as caixas do 🛒 carrinho que o painel conferiu (bipou) — a trava confere se são as de agora */
        try { tv = travaDaFinalizacao({ id, visto_em: snapC ? snapC.visto_em : null, full_ml: !!(snapC && snapC.full_ml) || (FULL_VAI_DESPACHADOS && fullJaDespachado(id)), finalizados: Object.keys(conf),
          caixas: Array.isArray(body.caixas) ? body.caixas.slice(0, 20).map(String) : null }); }
        catch (e) { tv = { st: 503, ok: false, trava_wms: true, erro: 'a trava do WMS não respondeu (' + String((e && e.message) || e).slice(0, 120) + ') — o pedido não foi finalizado' }; }
        if (tv) { const corpo = Object.assign({}, tv); delete corpo.st; json(res, tv.st || 409, corpo); return true; }
      }
      const { atualizarConferido, novaGeracao, moverConferido } = require('./conferidos-atualizar');
      const geracao = novaGeracao();   /* 15/11 (Codex P1 nº 7): identifica ESTA finalização — reabrir + finalizar de novo gera outra */
      conf[id] = {
        user: String((req._admKey !== true && req._op) || body.user || ''),   /* 26/12: quem está logado (a sessão, posta pelo portão); o nome que a tela manda só vale sem sessão (a chave de admin) */
        conferido_em: new Date().toISOString(),
        geracao,
        sincronizado: false,
        sync_tentado: !!SYNC_ON,   /* 25/12 (Codex A022): a mudança no Bling vai sair daqui; se o resultado se perder (queda, reinício), o ciclo CONSULTA antes de reenviar */
        numero: snapC ? snapC.numero : (body.numero || null),
        cliente: snapC ? (snapC.cliente || '') : '',
        marketplace: snapC ? (snapC.marketplace || null) : null,
        flex: !!(snapC && snapC.flex),
        /* 16/12 (passo 6d do norte do estoque, Codex #1363): a venda Full do ML (o ML confirmou fulfillment) fica marcada no conferido —
           ela não saiu do nosso galpão, e o giro dos produtos (lib/galpao-giro) não conta como visita */
        full_ml: !!(snapC && snapC.full_ml),
        servico: snapC ? (snapC.servico || '') : '',
        nf_numero: (snapC && snapC.nf && snapC.nf.numero) || null,
        // 17/09 (Codex, achado no porte da GOOD): sem o `!snapC.nf_anexada` este campo
        // gravaria o id da nota CANCELADA quando o admin anexa a NF à mão — ciclo.js
        // (linha ~1021) documenta que `snap.nf.id` não é atualizado nesse fluxo.
        nf_id: (snapC && !snapC.nf_anexada && snapC.nf && snapC.nf.id) || null,   // ID interno da NF — link direto pro Bling
        nf_emissao: (snapC && snapC.nf && snapC.nf.dataEmissao) || null,   // b11: hora da NF já entra na bipagem (dashboard ordena por ela)
        valor: (snapC && snapC.total != null) ? Number(snapC.total) : null,   // faturamento (total do pedido)
        uf: (snapC && snapC.uf) || null,
        vprod_nf: (function(){ try {   // Σ itens da NOTA (fonte fiscal) → produtos EXATO; frete = valor − vprod_nf
          const ds = readJson(path.join(CACHE_DIR, String(id), 'nf-simp.json'), null);
          if (ds && Array.isArray(ds.itens) && ds.itens.length) { const s2 = ds.itens.reduce((a,i)=>a+(Number(i.valorTotal)||0),0); return isFinite(s2)&&s2>0 ? Math.round(s2*100)/100 : null; }
        } catch (e) {} return null; })(),
        municipio: (snapC && snapC.municipio) || null,
        numero_loja: (snapC && snapC.numero_loja) || null,
        venda_dia: (snapC && snapC.venda_dia) || null,
        taxa_mkt: (snapC && snapC.taxa_mkt) || null,
        frete_mkt: (snapC && snapC.frete_mkt) || null,
        itens: snapC ? (snapC.itens || []).map(it => ({ sku: it.sku || '', descricao: String(it.descricao || '').slice(0, 90), qtd: it.qtd || 1, valor_unit: (it.valor_unit != null ? it.valor_unit : null), valor_total: (it.valor_total != null ? it.valor_total : null) })) : []
      };
      if (sn && sn.liberado) conf[id].liberado_sem_nf = { por: sn.liberado.por, em: sn.liberado.em, motivo: sn.liberado.motivo };
      /* 15/11 (auditoria do Codex, P1 nº 6): a gravação na fila é a ÚNICA prova de que o pedido foi finalizado — se ela
         falha (disco cheio, só leitura), NADA mais acontece: nem arquivo, nem reserva solta, nem movimento no Bling, e o
         estoquista recebe erro, não "ok". Antes o `false` do writeJson era ignorado e o pedido seguia pro Bling sem registro. */
      if (writeJson(CONFERIDOS_FILE, conf) === false) {
        console.error(`[${tag}] conferido ${id}: NÃO consegui gravar a fila de finalizados — nada foi feito`);
        json(res, 503, { ok: false, erro: 'não consegui gravar a finalização (disco). Nada foi feito — tente de novo em alguns segundos.', nao_gravado: true });
        return true;
      }
      if (aposFinalizar) {
        let af; try { af = aposFinalizar({ id, snap: snapC, finalizados: Object.keys(conf) }); } catch (e) { af = { ok: false, erro: String((e && e.message) || e).slice(0, 160) }; }
        if (!af || !af.ok) console.warn(`[${tag}] conferido ${id}: não anotei a recontagem do que saiu sem separar (${(af && af.erro) || '?'})`);
      }
      arquivarFinalizado(id);                       // arquiva etiqueta + meta p/ reimprimir/reenviar depois (Parte A)
      { const rsvF = lerReservas(); if (rsvF[id]) { delete rsvF[id]; writeJson(RESERVAS_FILE, rsvF); } }   // finalizou → solta a reserva

      // ESPELHO EM TEMPO REAL: se o sync tá ligado e o Bling responde, move p/ VERIFICADO já.
      // Se o Bling estiver fora, fica na fila e o cron sincroniza quando ele voltar.
      let sincronizado = false, blingOffline = false;
      /* 16/10 (acerto do #701, apontado pelo Codex): venda Full do ML (full_ml — o ML confirmou fulfillment) tem
         destino DESPACHADOS, e quem move é o ciclo. Finalizar o card dela NÃO a leva pra VERIFICADO: o conferido
         fica registrado e o ciclo o encerra quando move o Full. */
      /* Codex #702: card aberto antes da classificação e finalizado DEPOIS de o ciclo despachar o Full — o cache e o manifesto
         já se foram (snapC nulo), mas o processo lembra do move; sem isso a ação velha do navegador devolveria o pedido pro VERIFICADO */
      const _jaDespachado = FULL_VAI_DESPACHADOS && fullJaDespachado(id);
      const _ehFullML = FULL_VAI_DESPACHADOS && (_jaDespachado || !!(snapC && snapC.full_ml));
      if (_jaDespachado) {
        atualizarConferido(readJson, writeJson, CONFERIDOS_FILE, id, (e) => { e.sincronizado = true; e.sincronizado_em = new Date().toISOString(); e.sync_resolvido = 'full-ml-despachado'; }, geracao);
      }
      if (_ehFullML) console.log(`[${tag}] conferido ${id} é venda FULL do ML — não vai pra ${SIT_VERIFICADO}; o ciclo leva pra DESPACHADOS`);
      if (SYNC_ON && !_ehFullML) {
        const r = await moverConferido({ readJson, arquivo: CONFERIDOS_FILE, id, geracao, situacao: SIT_VERIFICADO, moverSituacao });
        /* 01/11 (auditoria Codex F02): depois da espera do Bling, a mudança vai sobre a lista ATUAL e só neste pedido —
           regravar o `conf` lido antes da espera apagava o que outro pedido finalizou no meio.
           15/11 (Codex P1 nº 7): e só nesta GERAÇÃO — se reabriram e finalizaram de novo durante a espera, o resultado
           desta ida não marca a finalização nova. Quando a marca não pega (sumiu/outra geração/disco), fica dito. */
        if (r.ok) {
          const marcou = atualizarConferido(readJson, writeJson, CONFERIDOS_FILE, id, (e) => { e.sincronizado = true; e.sincronizado_em = new Date().toISOString(); delete e.sync_erro; }, geracao);
          sincronizado = marcou;
          if (marcou) console.log(`[${tag}] conferido ${id} → ${SIT_VERIFICADO} (espelho na hora) OK`);
          else console.warn(`[${tag}] conferido ${id} → ${SIT_VERIFICADO} no Bling, mas a fila mudou durante a espera (reaberto/refinalizado) ou não gravou — o ciclo reconcilia`);
        } else if (r.recusado) {
          /* (A021) a fila mudou antes do envio: reabriram, ou o ciclo já sincronizou esta mesma finalização */
          const e = (readJson(CONFERIDOS_FILE, {}) || {})[id];
          sincronizado = !!(e && e.sincronizado && String(e.geracao || '') === String(geracao));
          console.log(`[${tag}] conferido ${id}: a fila mudou durante a espera — a mudança no Bling não foi enviada`);
        } else {
          atualizarConferido(readJson, writeJson, CONFERIDOS_FILE, id, (e) => { e.sync_erro = String(r.status || 'err'); }, geracao);
          blingOffline = true;
          console.log(`[${tag}] conferido ${id} ficou na fila (bling ${r.status}) — sincroniza depois`);
        }
      }
      json(res, 200, { ok: true, id, sincronizado, bling_offline: blingOffline });
      return true;
    }
    /* 26/11 — /atualizar: o botão "↻ Atualizar" do painel do galpão. Ele chamava /run, que é ROTA CENTRAL DE ADMIN
       (lib/http/rotas-protegidas: caminho que termina em /run só passa com a chave de admin) — e o painel não manda chave:
       o porteiro central respondia 404 e nenhum ciclo era pedido. Até o #971 a tela ignorava a resposta (o botão "não
       fazia nada" calado); desde então ela confere e mostra "Falha ao pedir a atualização ao servidor". Esta rota é a
       do painel: passa pelo porteiro de SESSÃO da empresa (quem está logado no checkout, ou a chave de admin), só POST,
       e nunca força o re-cache (o force continua só no /run, com a chave). O pedido de ciclo é o mesmo do /run. */
    if (method === 'POST' && p === (prefixo + '/atualizar')) {
      const pedidoEm = Date.now();
      pedirCiclo('manual', false, pedidoEm);
      json(res, 200, { ok: true, mensagem: 'consultando o Bling agora', pedido_em: new Date(pedidoEm).toISOString() });
      return true;
    }
    if ((method === 'POST' || method === 'GET') && p === (prefixo + '/run')) {
      const forcar = /[?&]force=1\b/.test(urlObj.search || '');
      const pedidoEm = Date.now();
      pedirCiclo(forcar ? 'manual-force' : 'manual', forcar, pedidoEm);
      json(res, 200, { mensagem: `Ciclo${forcar ? ' (FORCE — re-cacheia tudo)' : ''} iniciado. Veja ${prefixo}/status.`, versao: VERSAO, pedido_em: new Date(pedidoEm).toISOString() });
      return true;
    }
    if ((method === 'POST' || method === 'GET') && p === (prefixo + '/sincronizar')) {
      const r = await sincronizarConferidos();
      json(res, 200, { ok: true, ...r });
      return true;
    }
    return false;
  };
}

module.exports = { criar };
