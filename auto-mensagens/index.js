'use strict';

/**
 * Módulo /auto-mensagens — Auto-mensagens pós-venda Mercado Livre
 *
 * Hoje: Girassol "A COMBINAR" → manda mensagem automática 1x por venda
 *
 * Env vars:
 *   AUTO_MSG_GIRASSOL_ML_CLIENT_ID
 *   AUTO_MSG_GIRASSOL_ML_CLIENT_SECRET
 *   AUTO_MSG_GIRASSOL_HABILITADO       = 'true' | 'false'
 *   AUTO_MSG_GIRASSOL_TEXTO_A_COMBINAR (max 350 chars)
 *   AUTO_MSG_GIRASSOL_SUPABASE_URL
 *   AUTO_MSG_GIRASSOL_SUPABASE_KEY     (service_role)
 *   AUTO_MSG_JANELA_MIN                (opcional, default 360 = 6h)
 *   AUTO_MSG_DATA_DIR                  (opcional, default /data/auto-mensagens)
 *
 * Rotas:
 *   GET  /auto-mensagens/health         → status do módulo
 *   GET  /auto-mensagens/setup          → URL de autorização ML
 *   GET  /auto-mensagens/oauth/callback → recebe code do ML e gera token
 *   POST /auto-mensagens/setup          → recebe { auth_code } e gera token
 *   POST /auto-mensagens/run/girassol   → roda fluxo manualmente
 *   GET  /auto-mensagens/stats          → últimas mensagens enviadas (Supabase)
 *
 * Cron:
 *   girassol-a-combinar: a cada 5 min (6h-23h)
 */

const tokenMgr = require('./mlTokenManager');
const { lerChaveAdmin } = require('../lib/http/chave-admin');   // 26/12/2026: /stats e /preview leem pedidos — exigem ADMIN_KEY, como as /run
const tracker  = require('./supabaseTracker');
const { rotinaACombinar, rotinaLerRespostas, forcarOrder, recuperarPendentes, recuperarFalsosProcessados, rotinaEscadaIndisponivel, rotinaChecarCanceladasML } = require('./fluxos');

// ── Helpers HTTP ──────────────────────────────────────────────────────
function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}
function html(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(body);
}
/* 26/12/2026 (check de segurança pedido pelo dono) — a leitura que mostra pedido (stats, preview) só com a ADMIN_KEY (header x-admin-key
   ou ?k=), como já era pras /run. Sem a chave, 404 — o mesmo "not found" das outras rotas de admin, que não entrega nem a existência. */
function semChaveAdmin(req, res, urlObj) {
  const K = process.env.ADMIN_KEY || '';
  if (K && lerChaveAdmin(req, urlObj) === K) return false;
  json(res, 404, { error: 'not found' });
  return true;
}

// ── Crons ─────────────────────────────────────────────────────────────
const crons = {
  girassolACombinar: '*/2 * * * *',          // a cada 2 min - envio msg auto
  girassolLerRespostas: '*/2 * * * *',       // a cada 2 min - le respostas dos clientes (Sessao 3)
  // de hora em hora - rede de seguranca: pesca pedidos A COMBINAR que escaparam da
  // janela de 30min do rotinaACombinar (msg inicial enviada na mao, robo fora do ar,
  // etc) e nunca entraram na tabela. Cria o registro lendo a conversa; o ciclo de
  // leitura (2min) processa em seguida. Intervalo/janela ajustaveis por env.
  girassolRecuperar: process.env.LIXAS_RECUPERAR_CRON || '0 * * * *',
  // de hora em hora (em :15, deslocado do outro) - REDE DE SEGURANCA: varre os
  // falsos-processados (vendas marcadas 'processado' SEM NF, claro/estruturado) e
  // emite sozinho. Garante que nada fique preso sem nota durante a viagem (China),
  // sem precisar rodar a recuperacao na mao. Checa NF real no Bling antes de emitir.
  girassolRecuperarSemNF: process.env.LIXAS_RECUPERAR_SEMNF_CRON || '15 * * * *',
  // a cada 30 min - ESCADA: pedidos travados em grao indisponivel que estao chegando
  // no prazo-limite de postagem real do ML -> troca pelo grao valido mais proximo +
  // monta + emite NF + avisa a cliente. Evita penalidade por atraso. So age PERTO do
  // prazo (deixa cliente/humano resolver antes). Margem/intervalo ajustaveis por env.
  girassolEscada: process.env.LIXAS_ESCADA_CRON || '*/30 * * * *',
  // SESSAO 8 — de hora em hora (em :40, deslocado do :00 do recuperar e do :15 do
  // recuperar-sem-nf, pra nao competirem por rate limit). Pergunta pro ML se as
  // vendas ainda vivas continuam pagas; as canceladas viram status
  // 'venda_cancelada' e saem de TODAS as outras rotinas sozinhas. Se a venda ja
  // tinha NF/pedido montado, grava alerta_pos_venda (faixa vermelha no painel).
  girassolChecarCanceladas: process.env.LIXAS_CANCELADAS_CRON || '40 * * * *'
};

// ── Rotas ─────────────────────────────────────────────────────────────
function routes(readBody) {
  return async function handle(req, res, urlObj) {
    const { method } = req;
    const p = urlObj.pathname;

    if (p !== '/auto-mensagens' && !p.startsWith('/auto-mensagens/')) return false;

    // Health
    if (method === 'GET' && p === '/auto-mensagens/health') {
      const t = tokenMgr.temTokens();
      json(res, 200, {
        ok: true,
        modulo: 'auto-mensagens',
        girassol: {
          habilitado: (process.env.AUTO_MSG_GIRASSOL_HABILITADO || 'false').toLowerCase() === 'true',
          ml_client_configurado: tokenMgr.configurado(),
          ml_tokens_ok: t,
          supabase_configurado: tracker.configurado(),
          texto_configurado: !!process.env.AUTO_MSG_GIRASSOL_TEXTO_A_COMBINAR,
          texto_tamanho: (process.env.AUTO_MSG_GIRASSOL_TEXTO_A_COMBINAR || '').length
        },
        ts: Date.now()
      });
      return true;
    }

    // OAuth - GET /setup → gera URL e mostra
    if (method === 'GET' && p === '/auto-mensagens/setup') {
      if (!tokenMgr.configurado()) {
        html(res, 400, '<h2>❌ Client ID/Secret não configurados nas env vars</h2>');
        return true;
      }
      const url = tokenMgr.gerarUrlAutorizacao();
      html(res, 200, `
        <html><body style="font-family:sans-serif;max-width:680px;margin:40px auto;padding:20px;">
        <h2>🔐 Autorização ML — Auto Mensagens Girassol</h2>
        <p>Clique no link abaixo (já logado na conta <b>MAGAZINEGIRASSOL</b>):</p>
        <p><a href="${url}" target="_blank" style="background:#2563eb;color:white;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block;">Autorizar app</a></p>
        <p>Após autorizar, o ML vai redirecionar pra esta página automaticamente — o token será salvo no servidor.</p>
        <hr>
        <p><small>Se não funcionar, copie a URL manualmente:</small></p>
        <code style="word-break:break-all;background:#f5f5f5;padding:8px;display:block;">${url}</code>
        </body></html>
      `);
      return true;
    }

    // OAuth - GET /oauth/callback (ML redireciona aqui após autorização)
    if (method === 'GET' && p === '/auto-mensagens/oauth/callback') {
      const code = urlObj.searchParams.get('code');
      if (!code) {
        html(res, 400, '<h2>❌ Código não encontrado na URL</h2>');
        return true;
      }
      try {
        const t = await tokenMgr.trocarCodigoPorToken(code);
        html(res, 200, `
          <html><body style="font-family:sans-serif;max-width:680px;margin:40px auto;padding:20px;">
          <h2>✅ Token ML obtido com sucesso!</h2>
          <p>Seller user_id: <code>${t.user_id}</code></p>
          <p>Você pode fechar esta aba.</p>
          <hr>
          <p>Próximos passos:</p>
          <ol>
            <li>Conferir status: <a href="/auto-mensagens/health">/auto-mensagens/health</a></li>
            <li>Testar manual: POST /auto-mensagens/run/girassol</li>
            <li>Ligar produção: alterar AUTO_MSG_GIRASSOL_HABILITADO=true no Render</li>
          </ol>
          </body></html>
        `);
      } catch (e) {
        html(res, 500, `<h2>❌ Erro: ${e.message}</h2>`);
      }
      return true;
    }

    // OAuth - POST /setup (alternativa via JSON)
    if (method === 'POST' && p === '/auto-mensagens/setup') {
      const body = await readBody(req);
      try {
        const t = await tokenMgr.trocarCodigoPorToken(body.auth_code);
        json(res, 200, { ok: true, user_id: t.user_id });
      } catch (e) {
        json(res, 400, { ok: false, erro: e.message });
      }
      return true;
    }

    // Run manual — dispara rotina imediata
    if (method === 'POST' && p === '/auto-mensagens/run/girassol') {
      rotinaACombinar()
        .then(r => console.log('[auto-mensagens] run manual:', JSON.stringify(r)))
        .catch(e => console.error('[auto-mensagens] run manual erro:', e.message));
      json(res, 202, { queued: 'rotinaACombinar Girassol' });
      return true;
    }

    // GET /run/girassol também aceito (pra testar pelo browser)
    if (method === 'GET' && p === '/auto-mensagens/run/girassol') {
      try {
        const r = await rotinaACombinar();
        json(res, 200, r);
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // GET/POST /run/ler-respostas → roda a leitura de respostas + IA + montagem
    // (a mesma coisa que o cron de 2min faz, mas sob demanda)
    if ((method === 'GET' || method === 'POST') && p === '/auto-mensagens/run/ler-respostas') {
      try {
        const r = await rotinaLerRespostas();
        json(res, 200, r);
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // GET/POST /run/recuperar → re-registra na tabela as vendas A COMBINAR dos
    // ultimos N dias (default 7) SEM reenviar mensagem. Recupera pendentes que
    // foram apagadas ou ficaram pra tras da janela de 30min. ?dias=N opcional.
    if ((method === 'GET' || method === 'POST') && p === '/auto-mensagens/run/recuperar') {
      try {
        const dias = Number(urlObj.searchParams.get('dias')) || 7;
        const r = await recuperarPendentes(dias);
        json(res, 200, r);
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // GET/POST /run/recuperar-sem-nf → CONSERTA os "falsos processados": vendas
    // marcadas na mao como 'processado' (botao ✓) que nunca foram montadas/emitidas
    // e seguem ABERTAS no Bling sem NF. Refaz montar + NF em cada uma, com trava de
    // seguranca (pula qualquer pedido ja concluido/cancelado no Bling). ?dias=N (30).
    if ((method === 'GET' || method === 'POST') && p === '/auto-mensagens/run/recuperar-sem-nf') {
      try {
        const dias = Number(urlObj.searchParams.get('dias')) || 30;
        const r = await recuperarFalsosProcessados({ dias });
        json(res, 200, r);
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // GET/POST /run/escada → roda a ESCADA agora (REAL): pedidos travados em grao
    // indisponivel que estao chegando no prazo -> troca + monta + emite + avisa.
    // ?margem=H (horas antes do prazo, default env/6) · ?dias=N (default 30).
    // GET/POST /run/canceladas  → SESSAO 8: pergunta pro ML quais vendas vivas
    // foram canceladas. Query opcional: ?dias=N &max=N &idadeMinHoras=N
    // &repescarHoras=0 (zera a trava de 6h e re-checa tudo agora).
    // Protegida pela trava central de ADMIN_KEY (o path tem /run/).
    if ((method === 'GET' || method === 'POST') && p === '/auto-mensagens/run/canceladas') {
      try {
        const q = (k) => urlObj.searchParams.has(k) ? Number(urlObj.searchParams.get(k)) : undefined;
        const r = await rotinaChecarCanceladasML({
          dias: q('dias'),
          max: q('max'),
          idadeMinHoras: q('idadeMinHoras'),
          repescarHoras: q('repescarHoras')
        });
        json(res, 200, r);
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    if ((method === 'GET' || method === 'POST') && p === '/auto-mensagens/run/escada') {
      try {
        const margemHoras = Number(urlObj.searchParams.get('margem')) || undefined;
        const dias = Number(urlObj.searchParams.get('dias')) || undefined;
        const r = await rotinaEscadaIndisponivel({ margemHoras, dias });
        json(res, 200, r);
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // DEBUG (seguro): GET /auto-mensagens/debug/escada → roda a escada em dryRun.
    // Calcula prazo + o que SERIA trocado/emitido, SEM montar/emitir/avisar nada.
    // ?margem=H pra simular com uma margem maior (ex.: ?margem=240 = 10 dias, pra
    // ver o que ela faria mesmo nos pedidos com prazo folgado). ?dias=N (default 30).
    if (method === 'GET' && p === '/auto-mensagens/debug/escada') {
      try {
        const margemHoras = Number(urlObj.searchParams.get('margem')) || undefined;
        const dias = Number(urlObj.searchParams.get('dias')) || undefined;
        const r = await rotinaEscadaIndisponivel({ dryRun: true, margemHoras, dias });
        json(res, 200, r);
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }


    // DEBUG (read-only): GET /auto-mensagens/debug/dry-emit/:orderId
    // Roda editarPedidoComGraos em dryRun (NAO salva) e devolve um raio-x
    // financeiro: itens/parcelas/desconto/frete ORIGINAL vs o que SERIA enviado.
    // Serve pra achar por que o code-22 (parcelas != total) ocorre num pedido.
    if (method === 'GET' && p.startsWith('/auto-mensagens/debug/dry-emit/')) {
      try {
        const orderId = p.replace('/auto-mensagens/debug/dry-emit/', '');
        const lcp = require('./lixasCombinarPendentes');
        const lixasService = require('../lixas-combinar/lixasService');
        const bp = require('../lixas-combinar/blingPedidos');

        const re = await lcp.buscar(orderId);
        if (!re || !re.ok || !re.data) { json(res, 404, { ok: false, erro: 'venda nao encontrada na tabela' }); return true; }
        const v = re.data;

        let pedido_estruturado = null;
        try { pedido_estruturado = v.ia_pedido_estruturado ? JSON.parse(v.ia_pedido_estruturado) : null; } catch (_) {}
        if (!Array.isArray(pedido_estruturado) || pedido_estruturado.length === 0) {
          json(res, 400, { ok: false, erro: 'sem ia_pedido_estruturado valido' }); return true;
        }

        const graosResult = await lixasService.getGraosDisponiveisPorSkuACombinar(v.sku_a_combinar);
        if (!graosResult || !graosResult.ok) { json(res, 400, { ok: false, erro: 'estoque indisponivel' }); return true; }

        const idBusca = v.pack_id || v.order_id;
        const dataVenda = v.data_venda ? String(v.data_venda).split('T')[0] : null;
        let dIni, dFim;
        if (dataVenda) {
          const d = new Date(dataVenda);
          const a = new Date(d); a.setDate(a.getDate() - 3);
          const b = new Date(d); b.setDate(b.getDate() + 3);
          dIni = a.toISOString().split('T')[0]; dFim = b.toISOString().split('T')[0];
        }
        const busca = await bp.buscarPedidoPorOrderId(idBusca, dIni, dFim);
        if (!busca || !busca.ok) { json(res, 404, { ok: false, erro: 'pedido nao achado no Bling', busca }); return true; }
        const detOrig = await bp.obterPedidoCompleto(busca.pedidoId);
        const orig = detOrig.ok ? detOrig.pedido : {};

        const dry = await bp.editarPedidoComGraos({
          orderId: idBusca,
          graosEscolhidos: pedido_estruturado,
          graosDisponiveis: graosResult.graos,
          unidadesPorPacote: graosResult.unidades_por_pacote,
          descricaoBase: graosResult.descricao,
          dataVenda,
          skuACombinar: v.sku_a_combinar || null,
          graosDaFamilia: graosResult.graos_todos,
          dryRun: true
        });

        const r2 = (n) => Number(Number(n || 0).toFixed(2));
        const somaParc = (arr) => r2((arr || []).reduce((s, x) => s + Number(x.valor || 0), 0));
        const somaItens = (arr) => r2((arr || []).reduce((s, it) => s + Number(it.valor || 0) * Number(it.quantidade || 0), 0));
        const body = dry && dry.preview_body ? dry.preview_body : {};

        const previtens = somaItens(body.itens);
        const prevDesc = r2(body.desconto?.valor || 0);
        const prevOutras = r2(body.outrasDespesas || 0);
        const prevFrete = r2(body.transporte?.frete || orig.transporte?.frete || 0);
        const totalCalcPreview = r2(previtens + prevFrete + prevOutras - prevDesc);
        const prevParcSoma = somaParc(body.parcelas);

        json(res, 200, {
          ok: true,
          order_id: orderId,
          situacao: orig.situacao?.id,
          original: {
            total: orig.total,
            desconto: orig.desconto,
            outrasDespesas: orig.outrasDespesas,
            frete: orig.transporte?.frete,
            itens: (orig.itens || []).map(it => ({ codigo: it.codigo, valor: it.valor, qtd: it.quantidade })),
            itens_soma: somaItens(orig.itens),
            parcelas: (orig.parcelas || []).map(x => x.valor),
            parcelas_soma: somaParc(orig.parcelas)
          },
          preview: {
            desconto: body.desconto,
            outrasDespesas: body.outrasDespesas,
            frete: body.transporte?.frete,
            itens: (body.itens || []).map(it => ({ codigo: it.codigo, valor: it.valor, qtd: it.quantidade })),
            itens_soma: previtens,
            parcelas: (body.parcelas || []).map(x => x.valor),
            parcelas_soma: prevParcSoma,
            total_calculado: totalCalcPreview,
            bate_parcelas_x_total: Math.abs(totalCalcPreview - prevParcSoma) < 0.01
          },
          rateio_ajuste: dry && dry.rateio ? dry.rateio.ajuste : null,
          dry_ok: !!(dry && dry.ok),
          dry_erro: (dry && dry.ok) ? null : dry
        });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // GET/POST /run/tudo → processa GERAL: primeiro registra vendas novas e
    // manda iniciais (rotinaACombinar), depois lê respostas + IA + monta pedido
    // (rotinaLerRespostas). Um clique pra rodar o ciclo completo agora.
    if ((method === 'GET' || method === 'POST') && p === '/auto-mensagens/run/tudo') {
      try {
        const r0 = await recuperarPendentes(7);   // recupera antigas/apagadas
        const r1 = await rotinaACombinar();        // registra novas + iniciais
        const r2 = await rotinaLerRespostas();     // le respostas + IA + monta
        json(res, 200, { ok: true, recuperar: r0, aCombinar: r1, lerRespostas: r2 });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // DEBUG (read-only): GET /auto-mensagens/debug/conversa/:orderId
    // Resolve o pack_id certo (pela tabela) e despeja a estrutura das mensagens do
    // ML, destacando message_date (campo real da data) vs date_created (que NAO
    // existe). Serve pra confirmar que o helper _tsMensagemML le a data certa.
    if (method === 'GET' && p.startsWith('/auto-mensagens/debug/conversa/')) {
      try {
        const orderId = p.replace('/auto-mensagens/debug/conversa/', '');
        const lcp = require('./lixasCombinarPendentes');
        const ml = require('./mlApi');
        const re = await lcp.buscar(orderId).catch(() => null);
        const v = (re && re.ok && re.data) ? re.data : null;
        const packId = (v && v.pack_id) ? v.pack_id : orderId;
        const conv = await ml.consultarConversa({ packId, orderId, markAsRead: false });
        if (!conv || !conv.ok) {
          json(res, 200, { ok: false, order_id: orderId, packId_usado: packId, pack_id_tabela: v ? v.pack_id : null, conv });
          return true;
        }
        const amostra = (conv.messages || []).slice(-6).map(m => ({
          from: String(m.from?.user_id || m.from_user_id || ''),
          text: String(m.text || m.message || '').slice(0, 35),
          message_date: m.message_date || null,       // <- campo real da data
          date_created_top: m.date_created || null,    // <- deve vir null (nao existe)
          keys: Object.keys(m)
        }));
        json(res, 200, {
          ok: true, order_id: orderId, packId_usado: packId, pack_id_tabela: v ? v.pack_id : null,
          totalCliente: conv.totalCliente, totalLoja: conv.totalLoja,
          ultima_resposta_em_tabela: v ? v.ultima_resposta_em : null,
          ia_processado_em_tabela: v ? v.ia_processado_em : null,
          ultimaCliente_message_date: conv.ultimaCliente ? (conv.ultimaCliente.message_date || null) : null,
          ultimaCliente_date_created_top: conv.ultimaCliente ? (conv.ultimaCliente.date_created || null) : null,
          amostra
        });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // DIAGNOSTICO (read-only): GET /auto-mensagens/debug/diag
    // Mostra os flags no RUNTIME + os pedidos presos em 'cliente_confirmou_pedido'
    // com os campos que a repesca checa. Nao altera/emite nada. Serve pra saber por
    // que os presos nao estao sendo emitidos: flag off? guarda falhando?
    if (method === 'GET' && p === '/auto-mensagens/debug/diag') {
      try {
        const lcp = require('./lixasCombinarPendentes');
        const rawAuto = process.env.LIXAS_AUTO_EMITIR_NF_HABILITADO;
        const flags = {
          AUTO_EMITIR_HABILITADO: String(rawAuto || 'false').toLowerCase() === 'true',
          raw_AUTO_EMITIR: JSON.stringify(rawAuto),
          LIMIAR_CONFIANCA_AUTO: Number(process.env.LIXAS_AUTO_CONFIANCA_MIN || 95),
          AUTO_MAX_POR_DIA: Number(process.env.LIXAS_AUTO_MAX_POR_DIA || 999)
        };

        // Contagem por TODOS os status (pra achar onde os presos realmente estao)
        const STATUSES = ['aguardando_resposta','cliente_respondeu','cliente_confirmou_pedido','aguardando_bling','precisa_atencao_humano','processado','cancelado'];
        const counts = {};
        for (const s of STATUSES) {
          try { const r = await lcp.listarPendentes({ dias: 14, status: s, limit: 100 }); counts[s] = (((r && r.data) || []).length); }
          catch (e) { counts[s] = `erro: ${e.message}`; }
        }

        // Lookup de um pedido especifico: /debug/diag?order=ID
        const orderQ = urlObj.searchParams.get('order');
        let pedido = null;
        if (orderQ) {
          try {
            const b = await lcp.buscar(orderQ);
            const v = (b && b.data) ? b.data : b;
            pedido = v ? {
              order_id: v.order_id, status: v.status,
              ia_categoria: v.ia_categoria, ia_confianca: v.ia_confianca,
              tem_estruturado: !!v.ia_pedido_estruturado,
              ia_msg_enviada: !!v.ia_msg_enviada,
              bling_editado_em: v.bling_editado_em || null,
              bling_pedido_id: v.bling_pedido_id || null,
              nf_emitida_em: v.nf_emitida_em || null,
              bling_erro: v.bling_erro || null, nf_erro: v.nf_erro || null,
              sku: v.sku_a_combinar || null,
              data_venda: v.data_venda || null,
              ultima_resposta_em: v.ultima_resposta_em || null,
              ia_processado_em: v.ia_processado_em || null
            } : { nao_encontrado: orderQ };
          } catch (e) { pedido = { erro: e.message }; }
        }

        json(res, 200, { ok: true, flags, counts_por_status: counts, pedido });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }
    // Mostra o prazo-limite de POSTAGEM real do ML (handling limit) pra travarmos
    // o nome exato do campo antes de construir a escada. Nao altera/envia/emite nada.
    if (method === 'GET' && p.startsWith('/auto-mensagens/debug/prazo/')) {
      const id = p.replace('/auto-mensagens/debug/prazo/', '');
      try {
        const ml = require('./mlApi');
        const r = await ml.getPrazoPostagem(id);
        json(res, 200, { ok: true, ...r });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message, stack: e.stack });
      }
      return true;
    }

    if (method === 'GET' && p.startsWith('/auto-mensagens/debug/consultar/')) {
      const id = p.replace('/auto-mensagens/debug/consultar/', '');
      try {
        const ml = require('./mlApi');
        // Testa consultarConversa com markAsRead=false (nao marca como lida)
        const r = await ml.consultarConversa({ packId: id, markAsRead: false });
        json(res, 200, {
          ok: true,
          id_entrada: id,
          resultado_consultarConversa: r,
          // Tambem mostra o sellerId pra ver se ta certo
          seller_id_atual: tokenMgr.getUserId()
        });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message, stack: e.stack });
      }
      return true;
    }

    // Debug: inspeciona status da conversação ML antes de enviar (sem enviar nada)
    if (method === 'GET' && p.startsWith('/auto-mensagens/debug/conversation/')) {
      const id = p.replace('/auto-mensagens/debug/conversation/', '');
      try {
        const token = await tokenMgr.garantirTokenML();
        const sellerId = tokenMgr.getUserId();

        const out = { id, seller_id_salvo: sellerId, tentativas: {} };

        // 1) Status da conversa /messages/packs/{id}/sellers/{seller_id}?mark_as_read=false
        const r1 = await fetch(
          `https://api.mercadolibre.com/messages/packs/${id}/sellers/${sellerId}?mark_as_read=false`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const txt1 = await r1.text();
        out.tentativas.conversa_status = {
          status: r1.status,
          body: txt1.slice(0, 1500)
        };

        // 2) Dados do seller atual (pra confirmar que o user_id está correto)
        const r2 = await fetch(
          `https://api.mercadolibre.com/users/me`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const txt2 = await r2.text();
        out.tentativas.users_me = {
          status: r2.status,
          body: txt2.slice(0, 800)
        };

        // 3) Detalhe do pack pra ver buyer e estado
        const r3 = await fetch(
          `https://api.mercadolibre.com/packs/${id}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const txt3 = await r3.text();
        out.tentativas.pack = {
          status: r3.status,
          body: txt3.slice(0, 800)
        };

        json(res, 200, out);
      } catch (e) {
        json(res, 500, { erro: e.message });
      }
      return true;
    }

    // Debug: tenta acessar um ID como pack E como order, retorna o que achar
    if (method === 'GET' && p.startsWith('/auto-mensagens/debug/lookup/')) {
      const id = p.replace('/auto-mensagens/debug/lookup/', '');
      const resultados = { id, tentativas: {} };

      // Tenta como pack
      try {
        const ml = require('./mlApi');
        const token = await tokenMgr.garantirTokenML();
        // 1) Como pack
        const r1 = await fetch(`https://api.mercadolibre.com/packs/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const txt1 = await r1.text();
        resultados.tentativas.pack = {
          status: r1.status,
          body: txt1.slice(0, 500)
        };

        // 2) Como order direto
        const r2 = await fetch(`https://api.mercadolibre.com/orders/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const txt2 = await r2.text();
        resultados.tentativas.order = {
          status: r2.status,
          body: txt2.slice(0, 500)
        };

        // 3) Buscar via /orders/search com pack_id
        const sellerId = tokenMgr.getUserId();
        const r3 = await fetch(
          `https://api.mercadolibre.com/orders/search?seller=${sellerId}&pack_id=${id}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const txt3 = await r3.text();
        resultados.tentativas.search_by_pack = {
          status: r3.status,
          body: txt3.slice(0, 800)
        };

        json(res, 200, resultados);
      } catch (e) {
        json(res, 500, { erro: e.message, parcial: resultados });
      }
      return true;
    }

    // Forçar envio de UMA venda específica (ignora janela de tempo)
    // GET ou POST /auto-mensagens/forcar/:orderId
    if ((method === 'GET' || method === 'POST') && p.startsWith('/auto-mensagens/forcar/')) {
      const orderId = p.replace('/auto-mensagens/forcar/', '');
      if (!orderId) {
        json(res, 400, { ok: false, erro: 'orderId obrigatorio' });
        return true;
      }
      try {
        const r = await forcarOrder(orderId);
        json(res, r.ok ? 200 : 400, r);
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // Debug: preview da mensagem que SERIA enviada (sem enviar nada)
    // GET /auto-mensagens/preview/:orderId  (aceita order_id OU pack_id)
    if (method === 'GET' && p.startsWith('/auto-mensagens/preview/')) {
      if (semChaveAdmin(req, res, urlObj)) return true;
      const idEntrada = p.replace('/auto-mensagens/preview/', '');
      try {
        const ml = require('./mlApi');
        // Resolver pack vs order (igual forcarOrder)
        let orderId = idEntrada;
        let detalhe = null;
        let packIdDescoberto = null;
        try {
          detalhe = await ml.getOrderDetalhe(idEntrada);
        } catch (e) {
          if (e.message.includes('404') || e.message.includes('order_not_found')) {
            const packInfo = await ml.getPackInfo(idEntrada);
            if (packInfo?.orders?.length > 0) {
              orderId = String(packInfo.orders[0].id);
              packIdDescoberto = idEntrada;
              detalhe = await ml.getOrderDetalhe(orderId);
            } else {
              json(res, 404, { ok: false, erro: 'pack sem orders dentro' });
              return true;
            }
          } else {
            json(res, 500, { ok: false, erro: e.message });
            return true;
          }
        }

        const temACombinar = ml.temVariacaoACombinar(detalhe);
        const skuInfo = ml.extrairSkuACombinar(detalhe);

        // Importa fluxos pra usar montarMensagemInteligente
        const fluxos = require('./fluxos');
        let textoFinal = null;
        // Truque: re-implementar so a parte de montar (nao expomos a funcao)
        // Em vez disso, vamos chamar via require do lixasService direto
        let lixasService = null;
        try { lixasService = require('../lixas-combinar/lixasService'); } catch {}

        const TEXTO_ENV = process.env.AUTO_MSG_GIRASSOL_TEXTO_A_COMBINAR || '';

        if (lixasService && skuInfo?.sku) {
          try {
            const r = await lixasService.getGraosDisponiveisPorSkuACombinar(skuInfo.sku);
            if (r.ok && r.graos && r.graos.length > 0) {
              const totalLixas = r.lixas_por_kit * (skuInfo.quantidade || 1);
              const unidades = r.unidades_por_pacote || 10;

              function gerarExemplo(total, unidades, graosArr) {
                if (graosArr.length === 0) return `Ex: ${total} do grão desejado.`;
                if (graosArr.length === 1) return `Ex: ${total} do grão ${graosArr[0]}.`;
                const grao1 = graosArr[0];
                const idx2 = Math.min(2, graosArr.length - 1);
                const grao2 = graosArr[idx2];
                const parte1 = Math.round(total * 0.3 / unidades) * unidades;
                const parte2 = total - parte1;
                return `Ex: ${parte1} do grão ${grao1}; ${parte2} do grão ${grao2}.`;
              }

              function montar(graosArr) {
                const graosStr = graosArr.join(', ');
                const exemplo = gerarExemplo(totalLixas, unidades, graosArr);
                return `Olá! Sua compra de ${totalLixas} lixas ${r.descricao}.\n\nGRÃOS DISPONÍVEIS: ${graosStr}\n\nResponda com QUANTIDADE + GRÃO. MÚLTIPLOS de ${unidades}. Total ${totalLixas} lixas.\n${exemplo}`;
              }

              let graosArr = r.graos.map(g => g.grao);
              let msg = montar(graosArr);

              if (msg.length > 350) {
                while (graosArr.length > 3 && msg.length > 350) {
                  graosArr.pop();
                  msg = montar(graosArr);
                }
                if (msg.length <= 350) {
                  graosArr[graosArr.length - 1] = graosArr[graosArr.length - 1] + ' ...';
                  msg = montar(graosArr);
                }
              }

              textoFinal = msg.length <= 350 ? msg : TEXTO_ENV;
            } else {
              textoFinal = TEXTO_ENV;
            }
          } catch (e) {
            textoFinal = TEXTO_ENV;
          }
        } else {
          textoFinal = TEXTO_ENV;
        }

        json(res, 200, {
          ok: true,
          id_entrada: idEntrada,
          tipo_id: packIdDescoberto ? 'pack' : 'order',
          order_id_real: orderId,
          tem_a_combinar: temACombinar,
          sku_detectado: skuInfo?.sku || null,
          quantidade: skuInfo?.quantidade || null,
          titulo_item: skuInfo?.titulo || null,
          mensagem_que_seria_enviada: textoFinal,
          mensagem_chars: textoFinal.length,
          eh_inteligente: lixasService && skuInfo?.sku ? 'tentou' : 'fallback'
        });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    // Stats (últimas mensagens enviadas, do Supabase)
    if (method === 'GET' && p === '/auto-mensagens/stats') {
      if (semChaveAdmin(req, res, urlObj)) return true;
      const s = await tracker.stats();
      json(res, 200, s);
      return true;
    }

    // Debug token (só pra inspeção)
    if (method === 'GET' && p === '/auto-mensagens/debug/token') {
      try {
        const tok = await tokenMgr.garantirTokenML();
        /* 17/12: devolvia os 20 primeiros caracteres do token ("só pra inspeção") — pedaço de credencial não sai na resposta.
           Fica o que o diagnóstico precisa: tem token, o tamanho e de qual usuário */
        json(res, 200, { ok: true, tem_token: !!tok, tamanho: String(tok || '').length, user_id: tokenMgr.getUserId() });
      } catch (e) {
        json(res, 500, { ok: false, erro: e.message });
      }
      return true;
    }

    return false;
  };
}

// ── Bootstrap ─────────────────────────────────────────────────────────
function bootstrap() {
  setTimeout(() => {
    const habilitado = (process.env.AUTO_MSG_GIRASSOL_HABILITADO || 'false').toLowerCase() === 'true';
    console.log(`[auto-mensagens] Pronto. Girassol habilitado=${habilitado}, client=${tokenMgr.configurado()}, tokens=${tokenMgr.temTokens()}, supabase=${tracker.configurado()}`);
    if (!tokenMgr.configurado()) console.warn('[auto-mensagens] ⚠️ AUTO_MSG_GIRASSOL_ML_CLIENT_ID/SECRET não configurados');
    if (!tracker.configurado()) console.warn('[auto-mensagens] ⚠️ Supabase não configurado');
    if (habilitado && !tokenMgr.temTokens()) console.warn('[auto-mensagens] ⚠️ HABILITADO=true mas SEM TOKEN ML — acesse /auto-mensagens/setup');
  }, 3000);
}

// ── Exporta ───────────────────────────────────────────────────────────
module.exports = {
  id: 'auto-mensagens',
  nome: 'Auto Mensagens ML',
  rotinas: {
    girassolACombinar: rotinaACombinar,
    girassolLerRespostas: rotinaLerRespostas,
    girassolRecuperar: () => recuperarPendentes(Number(process.env.LIXAS_RECUPERAR_DIAS) || 1),
    girassolRecuperarSemNF: () => recuperarFalsosProcessados({ dias: Number(process.env.LIXAS_RECUPERAR_SEMNF_DIAS) || 30 }),
    girassolEscada: () => rotinaEscadaIndisponivel(),
    girassolChecarCanceladas: () => rotinaChecarCanceladasML()
  },
  routes,
  crons,
  bootstrap
};
