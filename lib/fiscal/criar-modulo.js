'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   FÁBRICA DE MÓDULO FISCAL — as três empresas (14/09/2026).

   Passo que a auditoria do Codex chama de P1: hoje uma loja nova precisa de pasta
   e `require` manual, então o registro sabe da empresa mas o serviço não monta
   nada pra ela. Esta fábrica é o outro lado — ela produz o módulo inteiro
   (rotinas, rotas e crons) a partir de configuração e das peças injetadas.

   O que era por empresa e virou parâmetro: o prefixo HTTP (/amb, /good, '' na
   Girassol), o rótulo das mensagens e os minutos do cron do F3 — escalonados de
   propósito (0, 2 e 4) pra as três não competirem pela cota do Bling.

   O que continua vindo de fora, por injeção: os fluxos, os gerenciadores de token
   e o cliente do Bling daquela empresa. A fábrica não conhece CNPJ nenhum.

   ⚠️ Ainda NÃO é onboarding declarativo: as peças injetadas vivem na pasta da
   empresa. O passo seguinte é essas peças também nascerem do registro — mas com
   esta fábrica, o que sobra na pasta é fiação, não regra.
   ──────────────────────────────────────────────────────────────────────────── */

function criarModuloFiscal(cfg) {
  for (const nome of ['id', 'nome', 'prefixo', 'rotulo', 'pecas', 'crons']) {
    if (!cfg || cfg[nome] == null) throw new Error('lib/fiscal/criar-modulo: falta ' + nome);
  }
  const { id, nome, prefixo, rotulo, crons } = cfg;
  /* 12/11 — a VIGIA das notas em "Consultar situação" (lib/fiscal/situacao-vigia): a memória e o aviso no checkout do admin
     quando a consulta automática não destrava. Só existe quando a empresa informa a pasta dos avisos (`dirTravadas`, a
     mesma do aviso de NF travada do checkout) e expõe a listagem; montada na 1ª vez que alguém precisa. */
  let _vigiaSit = null;
  const vigiaSituacao = () => {
    if (_vigiaSit) return _vigiaSit;
    if (cfg.vigiaSituacao === false) return null;   /* 22/12 (Codex A080): desligada de propósito por quem montou a empresa */
    if (!cfg.dirTravadas || typeof cfg.pecas.getNFsSituacaoConsulta !== 'function') return null;
    _vigiaSit = require('./situacao-vigia').criar({ dirTravadas: cfg.dirTravadas,
      listar: async () => cfg.pecas.getNFsSituacaoConsulta(await cfg.pecas.garantirTokenNF()),
      /* Codex #856: sumir da lista "da janela" não prova que destravou — a nota é conferida no dia de emissão dela */
      confirmar: typeof cfg.pecas.nfEstaEmConsulta === 'function'
        ? async (idNF, dataEmissao) => cfg.pecas.nfEstaEmConsulta(await cfg.pecas.garantirTokenNF(), idNF, dataEmissao) : undefined,
      /* 22/12 (Codex A078): a nota que a vigia conhece SEM a data de emissão é perguntada pelo detalhe dela */
      situacaoDaNota: typeof cfg.pecas.getNFDetalhe === 'function'
        ? async (idNF) => { const d = await cfg.pecas.getNFDetalhe(await cfg.pecas.garantirTokenNF(), idNF); return d ? { situacao: d.situacao, dataEmissao: d.dataEmissao || null } : null; } : undefined });
    return _vigiaSit;
  };
  const {
    rotinaExpediente, rotinaVirada, rotinaManha, estadoFluxos,   /* 20/10: opcional — /diagnostico/fluxos (Codex #722) */
    corrigirNFsPendentes, retryNFManual, getEstadoRetrySEFAZ,
    garantirToken, gerarTokenInicial,
    gerarTokenInicialNF, garantirTokenNF,
    garantirTokenML, trocarCodigoPorToken, gerarUrlAutorizacao,
    getPedidoDetalhe,
    rotinaNFeML, enviarNFeUnica,
    estadoNFeML,   /* 15/12 (Codex A076): opcional — a última rodada do F3 entra no /diagnostico/fluxos */
    /* 30/09 — a rota /robo/nfs-consultar-situacao fazia `require('./nfBlingApi')` de dentro de
       lib/fiscal/, onde esse arquivo NÃO existe: cada empresa tem o seu na própria pasta. A
       rota quebrava com "Cannot find module" nas TRÊS — o dono topou com isso ao diagnosticar
       uma NF parada, e o erro estava no ar desde que o módulo virou fábrica.
       OPCIONAL de propósito: se a empresa não passar, a rota responde dizendo isso em vez de
       estourar — uma empresa nova sem este robô não pode derrubar a rota. */
    getNFsSituacaoConsulta,
    /* 30/09 — e MAIS TRÊS rotas de debug tinham o mesmo require relativo quebrado
       (/debug/nf-corrigir/, /debug/sintegra/, /debug/cep/). Eu só tinha visto a que o dono
       topou; o teste novo varreu o arquivo e achou as outras. Todas opcionais: empresa que
       não passar a peça recebe recusa explicada, não um "Cannot find module". */
    getNFDetalhe, getIEPorCNPJ, getCidadePorCEP,
  } = cfg.pecas;

  /* o teste pegou o furo: validar só o que EXISTE deixa passar `pecas: {}` — a empresa
     nasceria com rotinas undefined e a falha apareceria no primeiro cron, em produção, de
     madrugada. A lista é explícita pra peça faltando derrubar aqui, no boot. */
  const PECAS_OBRIGATORIAS = [
    'rotinaExpediente', 'rotinaVirada', 'rotinaManha',
    'corrigirNFsPendentes', 'retryNFManual', 'getEstadoRetrySEFAZ',
    'garantirToken', 'gerarTokenInicial',
    'gerarTokenInicialNF', 'garantirTokenNF',
    'garantirTokenML', 'trocarCodigoPorToken', 'gerarUrlAutorizacao',
    'getPedidoDetalhe', 'rotinaNFeML', 'enviarNFeUnica',
  ];
  const faltando = PECAS_OBRIGATORIAS.filter(p => typeof cfg.pecas[p] !== 'function');
  if (faltando.length) {
    throw new Error('lib/fiscal/criar-modulo: ' + id + ' está sem a(s) peça(s): ' + faltando.join(', '));
  }

  /* 24/11: cada código de autorização vai ao Bling uma vez só — um registro por app (o dos pedidos e o das NFs) */
  const { criarCodigoUmaVez } = require('./oauth-codigo-uma-vez');
  const _umaVezBling = criarCodigoUmaVez({ trocar: (c) => gerarTokenInicial(c) });
  const _umaVezNF = criarCodigoUmaVez({ trocar: (c) => gerarTokenInicialNF(c) });

  function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
  }
  function html(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(body);
  }

  /**
   * Registra as rotas HTTP do módulo AMBTotal sob o prefixo /amb
   */
  function routes(readBody) {
  return async function handle(req, res, urlObj) {
    const { method } = req;
    const p = urlObj.pathname;

    // ─── Setup OAuth Bling (Mover-Pedidos) ─────────────────────────
    /* 24/11 — o CÓDIGO vai ao Bling UMA vez (lib/fiscal/oauth-codigo-uma-vez): a página do callback ficava com o código
       no endereço e o reenviava a cada carga (aba recarregada no celular, botão voltar) — e código usado duas vezes faz
       o Bling revogar o token recém-criado. Agora: código repetido devolve o resultado da primeira troca sem chamar o
       Bling; e o sucesso REDIRECIONA pra um endereço sem código (`?feito=recibo`), que pode recarregar à vontade. */
    if (p === (prefixo + '/setup') && method === 'POST') {
      const body = await readBody(req);
      if (!body || !body.auth_code) { json(res, 400, { ok: false, error: 'auth_code obrigatório' }); return true; }
      const r = await _umaVezBling.tratar(body.auth_code);
      if (r.ok) json(res, 200, { ok: true, message: `${rotulo}: Tokens Bling gerados ✓` });
      else json(res, 400, { ok: false, error: r.erro });
      return true;
    }
    if (p === (prefixo + '/callback') && method === 'GET') {
      const feito = urlObj.searchParams.get('feito');
      if (feito != null) {
        if (_umaVezBling.recibo(feito)) html(res, 200, `<h2>✅ ${rotulo}: Token Bling obtido. Pode fechar.</h2>`);
        else html(res, 200, `<h2>${rotulo}: nenhuma autorização recente nesta página.</h2><p>Se precisar autorizar, abra de novo o link de convite do aplicativo no Bling.</p>`);
        return true;
      }
      const code = urlObj.searchParams.get('code');
      if (!code) { html(res, 400, `<h2>❌ ${rotulo}: Código não encontrado</h2>`); return true; }
      const r = await _umaVezBling.tratar(code);
      if (r.ok) { res.writeHead(302, { Location: prefixo + '/callback?feito=' + r.recibo, 'Cache-Control': 'no-store' }); res.end(); }
      else html(res, 500, `<h2>❌ ${rotulo} Erro: ${require('../http/sem-segredos').semSegredos(r.erro)}</h2><p>Este código não é enviado de novo ao Bling. Pra tentar outra vez, abra de novo o link de convite do aplicativo.</p>`);
      return true;
    }

    // ─── Setup OAuth Bling NF (Corrigir-NFs) ───────────────────────
    if (p === (prefixo + '/setup-nf') && method === 'POST') {
      const body = await readBody(req);
      if (!body || !body.auth_code) { json(res, 400, { ok: false, error: 'auth_code obrigatório' }); return true; }
      const r = await _umaVezNF.tratar(body.auth_code);   /* 24/11: o código vai ao Bling uma vez só (como no /setup) */
      if (r.ok) json(res, 200, { ok: true, message: `${rotulo}: Tokens Bling NF gerados ✓` });
      else json(res, 400, { ok: false, error: r.erro });
      return true;
    }
    if (p === (prefixo + '/callback-nf') && method === 'GET') {
      const feito = urlObj.searchParams.get('feito');
      if (feito != null) {
        if (_umaVezNF.recibo(feito)) html(res, 200, `<h2>✅ ${rotulo}: Token Bling NF obtido. Pode fechar.</h2>`);
        else html(res, 200, `<h2>${rotulo} NF: nenhuma autorização recente nesta página.</h2><p>Se precisar autorizar, abra de novo o link de convite do aplicativo no Bling.</p>`);
        return true;
      }
      const code = urlObj.searchParams.get('code');
      if (!code) { html(res, 400, `<h2>❌ ${rotulo} NF: Código não encontrado</h2>`); return true; }
      const r = await _umaVezNF.tratar(code);
      if (r.ok) { res.writeHead(302, { Location: prefixo + '/callback-nf?feito=' + r.recibo, 'Cache-Control': 'no-store' }); res.end(); }
      else html(res, 500, `<h2>❌ ${rotulo} NF Erro: ${require('../http/sem-segredos').semSegredos(r.erro)}</h2><p>Este código não é enviado de novo ao Bling. Pra tentar outra vez, abra de novo o link de convite do aplicativo.</p>`);   /* 01/11 (Codex F13): a tela nunca mostra pedaço de credencial */
      return true;
    }

    // ─── Setup OAuth ML ────────────────────────────────────────────
    if (p === (prefixo + '/setup-ml') && method === 'GET') {
      try {
        const authUrl = gerarUrlAutorizacao();
        res.writeHead(302, { Location: authUrl });
        res.end();
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }
    if (p === (prefixo + '/callback-ml') && method === 'GET') {
      const code = urlObj.searchParams.get('code');
      if (!code) { html(res, 400, `<h2>❌ ${rotulo} ML: Código não encontrado</h2>`); return true; }
      try {
        await trocarCodigoPorToken(code);
        html(res, 200, `<h2>✅ ${rotulo}: Token ML obtido. Pode fechar.</h2>`);
      } catch (e) { html(res, 500, `<h2>❌ ${rotulo} ML Erro: ${e.message}</h2>`); }
      return true;
    }

    /* 30/09 — O QUE O RESOLVEDOR DEVOLVE PRA UM CEP, ponta a ponta.
       Nasceu de uma NF da Girassol parada porque o cliente escreveu "Sem Peixe" e o nome
       oficial é "Sem-Peixe" (MG). Acrescentei a correção, a NF continuou parada, e eu não
       tinha como saber POR QUÊ: a sandbox não alcança o ViaCEP, e sem ver o que ele devolve
       pra aquele CEP não dá pra dizer se o problema é a fonte, a correção ou outra coisa.
       Mostra: o que CADA fonte responde, o que a correção de nome faz com isso, e se há
       fallback pro CEP. Só leitura, só admin — e responde num clique no navegador. */
    if (method === 'GET' && p === (prefixo + '/debug/cep')) {
      /* a chave vem da querystring: este arquivo não tem o `lerChaveAdmin` do checkout — eu
         copiei de lá sem conferir e o eslint pegou. Aceita o header também, porque é o jeito
         seguro quando a URL for parar num log. */
      const kC = String(urlObj.searchParams.get('k') || req.headers['x-admin-key'] || '');
      if (!(process.env.ADMIN_KEY && kC === process.env.ADMIN_KEY)) { json(res, 404, { error: 'not found' }); return true; }
      const cepPedido = String(urlObj.searchParams.get('cep') || '').replace(/\D/g, '');
      if (cepPedido.length !== 8) { json(res, 200, { ok: false, erro: 'informe ?cep= com 8 dígitos' }); return true; }
      (async () => {
        try {
          const { getCidadePorCEP, FONTES } = require('../cepResolver');
          const { aplicarCorrecaoCidade, fallbackPorCEP } = require('../correcoesCidades');

          /* o resultado FINAL, que é o que a NF usa */
          const final = await getCidadePorCEP(cepPedido, '[debug/cep]');

          /* e cada fonte isolada: é isto que diz se o nome vem diferente do esperado */
          const porFonte = [];
          for (const f of FONTES) {
            try {
              /* Codex #543 (P1): a promessa precisa resolver em TODOS os finais. Eu tratava só
                 `data`/`end` da resposta e o `timeout` do pedido — se a fonte aceita a conexão
                 e CORTA a resposta no meio, o socket já fechou, o timeout não dispara mais, e
                 a promessa nunca resolve: a rota de diagnóstico trava.
                 `resolveu` garante uma resolução só, e `aborted`/`close`/`error` da RESPOSTA
                 fecham o caso. Teto de tempo próprio por cima de tudo, que é o que impede
                 depender do comportamento de cada fonte. */
              const r = await new Promise((ok) => {
                let resolveu = false;
                const fim = (v) => { if (!resolveu) { resolveu = true; ok(v); } };
                const teto = setTimeout(() => fim(null), 6000);
                const req2 = require('https').get(f.url(cepPedido), { timeout: 5000 }, (r2) => {
                  let b2 = '';
                  r2.on('data', (c) => { b2 += c; });
                  r2.on('end', () => { clearTimeout(teto); try { fim(f.parse(JSON.parse(b2))); } catch (e) { fim(null); } });
                  /* fonte que fecha a resposta no meio ("Premature close", caso do BrasilAPI v2):
                     'end' nunca vem e o timeout do request não dispara, então sem isto a promise
                     ficaria pendente e a rota nunca responderia. (O caso concreto é do
                     claude[bot]; o teto de tempo acima é a minha rede de segurança pra quando
                     NENHUM evento vier — nenhuma das duas sozinha cobre as duas situações.) */
                  r2.on('aborted', () => { clearTimeout(teto); fim(null); });
                  r2.on('close', () => { clearTimeout(teto); fim(null); });
                  r2.on('error', () => { clearTimeout(teto); fim(null); });
                });
                req2.on('timeout', () => { req2.destroy(); clearTimeout(teto); fim(null); });
                req2.on('error', () => { clearTimeout(teto); fim(null); });
              });
              porFonte.push({ fonte: f.nome || String(f.url(cepPedido)).split('/')[2], bruto: r,
                              apos_correcao: r && r.municipio ? aplicarCorrecaoCidade(r.municipio, r.uf) : null });
            } catch (e) { porFonte.push({ fonte: '?', erro: String(e.message || e) }); }
          }

          json(res, 200, {
            ok: true, cep: cepPedido,
            resultado_final: final,
            por_fonte: porFonte,
            fallback_por_cep: fallbackPorCEP(cepPedido),
            leia: 'resultado_final e o que a NF usa. Se `bruto` de alguma fonte traz um nome ' +
                  'diferente do oficial e `apos_correcao` NAO corrige, falta a entrada em ' +
                  'CORRECOES_CIDADE. Se nenhuma fonte responde, use FALLBACK_POR_CEP.',
          });
        } catch (e) {
          json(res, 200, { ok: false, erro: String(e.message || e) });
        }
      })();
      return true;
    }

    // ─── Runs manuais ──────────────────────────────────────────────
    if (method === 'POST') {
      if (p === (prefixo + '/run/expedicao')) {
        rotinaExpediente().catch(console.error);
        json(res, 202, { queued: `${rotulo} rotinaExpediente` });
        return true;
      }
      if (p === (prefixo + '/run/virada')) {
        rotinaVirada().catch(console.error);
        json(res, 202, { queued: `${rotulo} rotinaVirada` });
        return true;
      }
      if (p === (prefixo + '/run/manha')) {
        rotinaManha().catch(console.error);
        json(res, 202, { queued: `${rotulo} rotinaManha` });
        return true;
      }
      if (p === (prefixo + '/run/corrigir-nfs')) {
        corrigirNFsPendentes().catch(console.error);
        json(res, 202, { queued: `${rotulo} corrigirNFsPendentes` });
        return true;
      }
      if (p === (prefixo + '/run/nfe-ml')) {
        rotinaNFeML().catch(console.error);
        json(res, 202, { queued: `${rotulo} rotinaNFeML` });
        return true;
      }
      // Envio manual de UMA NF específica: POST /amb/run/nfe-ml/:idNfe
      if (p.startsWith((prefixo + '/run/nfe-ml/'))) {
        const idNfe = p.split('/').pop();
        try {
          const resultado = await enviarNFeUnica(idNfe);
          json(res, 200, resultado);
        } catch (e) { json(res, 500, { ok: false, error: e.message }); }
        return true;
      }
      // Retry manual de UMA NF rejeitada por SEFAZ: POST /amb/run/retry-nf/:id
      if (p.startsWith((prefixo + '/run/retry-nf/'))) {
        const idNF = p.split('/').pop();
        if (!idNF || !/^\d+$/.test(idNF)) { json(res, 400, { ok: false, erro: 'ID da NF inválido' }); return true; }
        try {
          const r = await retryNFManual(idNF);
          json(res, r.ok ? 200 : 400, r);
        } catch (e) {
          json(res, 500, { ok: false, erro: e.message });
        }
        return true;
      }
    }

    // ─── Debug ─────────────────────────────────────────────────────
    if (method === 'GET' && p === (prefixo + '/debug/retry-sefaz')) {
      json(res, 200, getEstadoRetrySEFAZ());
      return true;
    }

    // Robô local: lista NFs em "Consultar situação" (sit=0) pra validar via UI interna
    if (method === 'GET' && p === (prefixo + '/robo/nfs-consultar-situacao')) {
      if (typeof getNFsSituacaoConsulta !== 'function') {
        json(res, 200, { ok: false, erro: 'esta empresa não expõe getNFsSituacaoConsulta ao módulo fiscal' });
        return true;
      }
      try {
        const token = await garantirTokenNF();
        const nfs = await getNFsSituacaoConsulta(token);
        /* 12/11: quem pediu a lista (Toolbox, robô) acabou de trazer a verdade do Bling — a vigia aproveita (sem outra chamada) */
        try { const _vg = vigiaSituacao(); if (_vg) _vg.reconciliar(nfs).catch((eV) => console.error('[' + rotulo + '] vigia consultar-situacao:', eV.message)); } catch (eV) { console.error('[' + rotulo + '] vigia consultar-situacao:', eV.message); }   /* em fundo: não segura a resposta */
        json(res, 200, {
          empresa: id,   /* estava chumbado como 'ambtotal' na fábrica das três */
          total: nfs.length,
          nfs: nfs.map(n => ({ id: n.id, numero: n.numero, dataEmissao: n.dataEmissao }))
        });
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }

    /* 12/11 — O RESULTADO da consulta automática (a Toolbox devolve o que a SEFAZ respondeu pra cada nota). A vigia guarda e,
       se não destravou, põe o aviso no checkout do admin na hora. Chave de admin ou da Toolbox (porteiro central). */
    if (method === 'POST' && p === (prefixo + '/robo/nfs-consultar-situacao/resultado')) {
      const _vg = vigiaSituacao();
      if (!_vg) { json(res, 200, { ok: false, erro: 'esta empresa não tem a vigia do Consultar situação ligada' }); return true; }
      let corpoR = null;
      try { corpoR = await readBody(req); if (typeof corpoR === 'string') corpoR = JSON.parse(corpoR || '{}'); } catch (eB) { json(res, 400, { ok: false, erro: 'corpo inválido' }); return true; }
      if (!corpoR || !Array.isArray(corpoR.resultados)) { json(res, 400, { ok: false, erro: 'faltou resultados[]' }); return true; }
      try { const rr = _vg.receberResultados(corpoR.resultados, corpoR.origem); json(res, 200, { ok: true, recebidos: rr.recebidos }); }
      catch (eR) { json(res, 500, { ok: false, erro: String(eR.message || eR).slice(0, 200) }); }
      return true;
    }

    /* 13/11 — as rotas de TESTE do "Consultar situação" (/robo/nf-reenvio-teste e /robo/nf-filtro-data) saíram: cumpriram o
       papel. O que elas mediram no Bling de verdade, pra ninguém refazer a pergunta:
       · reenviar pela API (POST /nfe/{id}/enviar) uma nota em "Consultar situação" é RECUSADO — HTTP 400, "somente notas…
         pendentes ou rejeitadas podem ser emitidas". Destravar pelo servidor, por API, não existe: o caminho é a Toolbox
         dentro do Bling aberto (toolbox-extensao/ct-situacao.js) + o aviso do checkout (lib/fiscal/situacao-vigia.js);
       · no filtro por data das notas, uma data SEM HORA é completada com a hora do momento da consulta: "inicial = hoje"
         só devolve o que for emitido dali em diante (nada), e "final = hoje" devolve as notas de hoje até agora. Por isso
         as buscas começam dias atrás, e a busca de uma nota pela data dela vai com folga (lib/fiscal/nf-bling-api.js). */

    /* 17/12 — O TOKEN NÃO SAI MAIS NA RESPOSTA. Estas três rotas devolviam o token de acesso INTEIRO (`{ token }`) —
       "debug manual de OAuth", atrás da ADMIN_KEY. O dono: "Jamais pode entregar a admin key ou outras senhas." Agora
       dizem se HÁ token (a renovação roda igual, que é o que o diagnóstico precisa saber), o tamanho e a `versao` — a
       mesma impressão digital do /interno/token: dá pra conferir se dois lugares têm o MESMO token sem mostrar nenhum. */
    const _semOToken = (token) => ({ ok: true, tem_token: !!token, tamanho: String(token || '').length,
      versao: token ? require('crypto').createHash('sha1').update(String(token)).digest('hex').slice(0, 10) : null });
    if (method === 'GET' && p === (prefixo + '/debug/token')) {
      try {
        const token = await garantirToken();
        json(res, 200, _semOToken(token));
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }
    if (method === 'GET' && p === (prefixo + '/debug/token-nf')) {
      try {
        const token = await garantirTokenNF();
        json(res, 200, _semOToken(token));
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }
    if (method === 'GET' && p === (prefixo + '/debug/token-ml')) {
      try {
        const token = await garantirTokenML();
        json(res, 200, _semOToken(token));
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }
    if (method === 'GET' && p.startsWith((prefixo + '/debug/pedido/'))) {
      const idPedido = p.split('/').pop();
      try {
        const token = await garantirToken();
        const detalhe = await getPedidoDetalhe(token, idPedido);
        json(res, 200, detalhe);
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }
    // Envio único de NF-e → ML (debug/manual via GET — pode abrir no navegador)
    if (method === 'GET' && p.startsWith((prefixo + '/debug/enviar-nfe/'))) {
      const nfeId = p.split('/').pop();
      try {
        const resultado = await enviarNFeUnica(nfeId);
        json(res, 200, resultado);
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }
    if (method === 'GET' && p.startsWith((prefixo + '/debug/nf-corrigir/'))) {
      const idNF = p.split('/').pop();
      try {
        if (typeof getNFDetalhe !== 'function') { json(res, 200, { ok: false, erro: 'esta empresa não expõe getNFDetalhe ao módulo fiscal' }); return true; }
        const token = await garantirTokenNF();
        const detalhe = await getNFDetalhe(token, idNF);
        json(res, 200, detalhe);
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }
    // Debug SintegraWS: GET /amb/debug/sintegra/:cnpj/:uf
    // Debug CNPJá (fonte 2 de IE): GET /amb/debug/cnpja/:cnpj/:uf
    if (method === 'GET' && p.startsWith((prefixo + '/debug/cnpja/'))) {
      const partes = p.split('/');
      const cnpj = partes[4];
      const uf = partes[5];
      if (!cnpj || !uf) { json(res, 400, { ok: false, erro: 'Uso: /amb/debug/cnpja/:cnpj/:uf' }); return true; }
      try {
        const resp = await fetch(`https://open.cnpja.com/office/${String(cnpj).replace(/\D/g,'')}`, { headers: { 'Accept': 'application/json' } });
        const data = resp.ok ? await resp.json() : null;
        const regs = (data && Array.isArray(data.registrations)) ? data.registrations : [];
        json(res, 200, { cnpj, uf, httpStatus: resp.status, registrations: regs });
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }
    if (method === 'GET' && p.startsWith((prefixo + '/debug/sintegra/'))) {
      const partes = p.split('/');
      const cnpj = partes[4];
      const uf = partes[5];
      if (!cnpj || !uf) {
        json(res, 400, { ok: false, erro: 'Uso: /amb/debug/sintegra/:cnpj/:uf' });
        return true;
      }
      try {
        if (typeof getIEPorCNPJ !== 'function') { json(res, 200, { ok: false, erro: 'esta empresa não expõe getIEPorCNPJ ao módulo fiscal' }); return true; }
        const resultado = await getIEPorCNPJ(cnpj, uf);
        json(res, 200, {
          cnpj, uf, resultado,
          observacao: resultado
            ? `IE encontrada: "${resultado.ie}" (contribuinte=${resultado.contribuinte})`
            : 'IE não encontrada — SintegraWS pode ter falhado ou retornou vazio. Veja os logs do servidor.'
        });
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }
    // Debug CEP (paridade com Girassol): GET /amb/debug/cep/:cep
    if (method === 'GET' && p.startsWith((prefixo + '/debug/cep/'))) {
      const cep = p.split('/').pop();
      try {
        if (typeof getCidadePorCEP !== 'function') { json(res, 200, { ok: false, erro: 'esta empresa não expõe getCidadePorCEP ao módulo fiscal' }); return true; }
        const resultado = await getCidadePorCEP(cep);
        json(res, 200, {
          cep, resultado,
          observacao: resultado
            ? 'Este é o que seria gravado na NF (municipio + uf)'
            : 'CEP inválido ou nenhuma fonte retornou dados'
        });
      } catch (e) { json(res, 500, { error: e.message }); }
      return true;
    }

    return false;
  };
  }


  /* 12/11: junto da correção de 5 em 5 min, a vigia do "Consultar situação" confere a lista (ela mesma se limita a uma
     conferência a cada 15 min) — é o que faz o aviso do checkout aparecer mesmo sem nenhuma Toolbox rodando. Falha da
     vigia não derruba a rotina. */
  const corrigirNFsComVigia = async (...a) => {
    const r = await corrigirNFsPendentes(...a);
    try { const _vg = vigiaSituacao(); if (_vg) await _vg.vigiarSeDevido(); } catch (eV) { console.error('[' + rotulo + '] vigia consultar-situacao:', eV.message); }
    return r;
  };
  /* 15/12 (Codex A076): o /diagnostico/fluxos mostra o F3 junto do F1/F2 (a última rodada, as notas esperando a vez ou em
     dúvida, a saúde da lista de espera) */
  const _estadoFluxos = (typeof estadoFluxos === 'function' || typeof estadoNFeML === 'function') ? () => {
    const b = typeof estadoFluxos === 'function' ? (estadoFluxos() || {}) : {};
    if (typeof estadoNFeML === 'function') { try { b.F3 = estadoNFeML(); } catch (e) { b.F3 = { erro: String((e && e.message) || e).slice(0, 160) }; } }
    return b;
  } : undefined;
  /* 19/12 (Codex, #1404): o `prefixo` real da rota sai junto — o painel /embarque monta os links de autorização com ele */
  return { id, nome, prefixo, rotinas: {
    rotinaExpediente, rotinaVirada, rotinaManha, estadoFluxos: _estadoFluxos,
    corrigirNFs: corrigirNFsComVigia,
    nfeMl: rotinaNFeML,
  }, routes, crons };
}

module.exports = { criarModuloFiscal };
