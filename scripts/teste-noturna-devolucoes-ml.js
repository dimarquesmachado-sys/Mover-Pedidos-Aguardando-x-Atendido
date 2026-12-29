'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 13/12 — AS DEVOLUÇÕES DO MERCADO LIVRE ENTRARAM NA MADRUGADA (lib/checkout/noturna-empresa.js; Codex, revisão de 13/12, 6.1).

   A Shopee e o TikTok já tinham a etapa; a coleta do ML (/ml-devolucoes-coletar) só rodava quando alguém abria a URL — o
   painel envelhecia calado ("⚠️ última coleta com sucesso em…"), e o que estava guardado pela regra antiga do valor não
   tinha como ser refeito sozinho. "Tem que rodar sem minha ação."

   1) a madrugada inteira (a peça de produção, com as peças da empresa de mentira), lida pela rota que o dono abre
      (/noturna-status):
      · a etapa "devoluções do Mercado Livre (60 dias)" roda depois da varredura de cancelados e antes das devoluções da
        Shopee, pede 60 dias, e o texto dela é o da coleta (com o antes e o depois do que refez da regra antiga);
      · a coleta que volta com `erro` (ok: false) ou que lança (sem token) → etapa em ERRO, com o que leu e o motivo, e o
        resumo acusa — não vira "✅ todas as etapas concluídas";
      · (Codex #1284) a coleta DE VERDADE (lib/ml-devolucoes) com o ML devolvendo 500 em todo retorno: a etapa sai em ERRO,
        dizendo quantas devoluções ficaram sem o detalhe e a 1ª delas — antes saía como boa ("N detalhadas") e o
        "atualizado com sucesso" do painel andava;
      · a empresa sem a peça não ganha a etapa (nada muda pra quem monta a madrugada sem ela);
   2) pela peça montada (`criar`), as três empresas: a coleta usa o TOKEN do ML da empresa (do contrato) e o cache DELA — o
      mesmo arquivo que a rota do painel lê —, e pede 60 dias quando não dizem quantos. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
process.env.TIKTOK_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'noturna-devml-'));

let _chegouAoFim = false;
process.on('exit', (c) => { if (!_chegouAoFim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

(async () => {
  const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
  const _log = console.log, _err = console.error; console.log = () => {}; console.error = () => {};
  const falsos = {
    [require.resolve(path.join(raiz, 'tiktok-oauth', 'index.js'))]: { chamar: async () => ({ ok: true, http: 200, corpo: { code: 0, data: { return_orders: [] } } }), lerToken: () => ({ access_token: 'x' }) },
    [require.resolve(path.join(raiz, 'magalu-oauth', 'index.js'))]: { coletarCancelados: async (e) => ({ ok: true, vistos: 2, novos: 1, empresa: e }) },
  };
  const salvos = {};
  for (const [k, v] of Object.entries(falsos)) { salvos[k] = require.cache[k]; require.cache[k] = { id: k, filename: k, loaded: true, exports: v }; }
  const NE = require('../lib/checkout/noturna-empresa');

  const ETAPA = 'devoluções do Mercado Livre (60 dias)';
  const pedidos = [];
  async function madrugada(coletarDevolucoesML) {
    const ctx = Object.assign({
      empresa: 'amb', prefixo: '/emp-teste',
      mlBillingSync: async () => ({ ok: true, meses: 2 }), backfillVendas: async () => ({ ok: true }), backfillEstado: () => ({ rodando: false }),
      mlSyncFees: async () => ({ ok: 4, total: 4, falhas: 0 }), varrerCancelados: async () => ({ ok: true }), canarioCron: async () => undefined,
      podarExpedicao: async () => ({ apagados: 1, mb: 1 }),
      resgatarHistorico: async () => ({ ok: true, faltando: 0, candidatos: 5, resgatados: [], adiados: [] }),
      coletarDevolucoes: async () => ({ novas: 1, vistas: 2, guardadas: 3, erro: null }),
      coletarCarteira: async () => ({ novas: 0, vistas: 1, guardadas: 1, erro: null }),
      coletarAds: async () => ({ ok: true, dias_novos: 1, dias_vistos: 36 }),
      conferirMarketplaces: async () => ({ ok: true, por_canal: { ml: { verificado: true, faltando_no_bling: 0, no_marketplace: 2 } }, alertas: [] }),
      consertarDoCanario: async () => ({ tentou: 0 }), coletarFinanceiroTikTok: async () => ({ ok: true, pedidos_novos: 1, guardados: 161 }),
      completarTarifaTikTok: async () => ({ ok: true, linhas_atualizadas: 0, pedidos_corrigidos: 0, tarifa_a_mais_reconhecida: 0, sem_financeiro_ainda: 0 }), VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false,
      json: (res, c, b) => { res.c = c; res.b = b; },
    }, coletarDevolucoesML ? { coletarDevolucoesML } : {});
    process.env.ADMIN_KEY = 'adm-n';
    const n = NE.criarNoturna(ctx);
    await n.rotinaNoturna('teste');
    const res = { c: 0, b: null };
    assert.ok(await n.rotas({ method: 'GET', headers: {} }, res, new URL('http://h/emp-teste/noturna-status?k=adm-n')), 'a rota de status não respondeu');
    const st = res.b, nomes = (st.etapas || []).map((e) => e.nome);
    return { st, nomes, etapa: (nome) => (st.etapas || []).find((e) => e.nome === nome) };
  }

  try {
    /* ── 1) a etapa ── */
    const BOA = { ok: true, novas: 2, vistas: 9, detalhados_agora: 120, guardadas: 400, recalculo: { refeitas: 118, valor_antes: 12345.6, valor_depois: 8000, ficaram_sem_valor: 3 }, na_regra_antiga: 77, erro: null };
    let m = await madrugada(async (dias) => { pedidos.push(dias); return BOA; });
    assert.deepStrictEqual(pedidos, [60], 'a etapa pede 60 dias, uma vez');
    assert.deepStrictEqual([m.etapa(ETAPA).estado, m.etapa(ETAPA).detalhe], ['ok', '2 novas de 9 vistas · 120 detalhadas · 400 no total · 118 refeitas da regra antiga: R$ 12345,60 → R$ 8000,00 (3 sem valor) · 77 ainda na regra antiga']);
    const i = m.nomes.indexOf(ETAPA);
    assert.ok(i > m.nomes.indexOf('varredura de cancelados (45 dias)') && i < m.nomes.indexOf('devoluções da Shopee (45 dias)') && m.nomes.indexOf('varredura de cancelados (45 dias)') >= 0, 'fora do lugar: ' + m.nomes.join(' | '));
    assert.strictEqual(m.st.resumo, '✅ todas as etapas concluídas', 'sem erro, o resumo não pode acusar: ' + m.st.resumo);

    /* a coleta que volta com erro (o ML recusou: 403 de permissão) → ERRO, com o que leu e o motivo */
    m = await madrugada(async () => ({ ok: false, novas: 0, vistas: 0, detalhados_agora: 0, guardadas: 400, recalculo: { refeitas: 0 }, na_regra_antiga: 77, erro: 'HTTP 403 em claims/search' }));
    assert.deepStrictEqual([m.etapa(ETAPA).estado, m.etapa(ETAPA).detalhe], ['erro', 'coleta incompleta — 0 novas de 0 vistas · 0 detalhadas · 400 no total · 77 ainda na regra antiga | HTTP 403 em claims/search']);
    assert.ok(/1 etapa\(s\) com erro: devoluções do Mercado Livre \(60 dias\)/.test(m.st.resumo), 'o resumo não acusou: ' + m.st.resumo);
    /* a coleta que não respondeu nada, e a que lança (sem token do ML) */
    m = await madrugada(async () => null);
    assert.deepStrictEqual([m.etapa(ETAPA).estado, m.etapa(ETAPA).detalhe], ['erro', 'coleta incompleta — sem resposta | sem resposta']);
    m = await madrugada(async () => { throw new Error('sem token ML: refresh recusado'); });
    assert.deepStrictEqual([m.etapa(ETAPA).estado, m.etapa(ETAPA).detalhe], ['erro', 'sem token ML: refresh recusado']);
    assert.ok(m.etapa('devoluções da Shopee (45 dias)').estado === 'ok', 'a etapa seguinte tem que rodar mesmo com esta em erro');

    /* (Codex #1284) a coleta DE VERDADE, com o ML devolvendo 500 em TODO retorno: a busca funciona, o detalhe de nenhuma — a etapa
       não pode sair como boa, e o "atualizado com sucesso" que o painel mostra não pode andar */
    { const ML = require('../lib/ml-devolucoes');
      const guardado = { devolucoes: {}, atualizado: null, ok_em: '2026-12-01T03:00:00.000Z' };
      for (let i = 0; i < 3; i++) guardado.devolucoes['Q' + i] = { claim_id: 'Q' + i, order_id: 'OQ' + i, criado_em: new Date().toISOString(), status: 'closed' };
      let gravado = null;
      const _f = global.fetch;
      global.fetch = async (u) => (/users\/me$/.test(u) ? { ok: true, status: 200, json: async () => ({ id: 7 }) } : /claims\/search/.test(u) ? { ok: true, status: 200, json: async () => ({ data: [] }) }
        : /\/returns$/.test(u) ? { ok: false, status: 500, json: async () => ({}) } : { ok: false, status: 404, json: async () => ({}) });
      try { m = await madrugada((dias) => ML.coletarDevolucoesML({ CACHE_DIR: '/c', path, token: 't', readJson: () => JSON.parse(JSON.stringify(guardado)), writeJson: (f, v) => { gravado = v; } }, dias, { lote: 400 })); }
      finally { global.fetch = _f; }
      assert.deepStrictEqual([m.etapa(ETAPA).estado, m.etapa(ETAPA).detalhe], ['erro', 'coleta incompleta — 0 novas de 0 vistas · 0 detalhadas · 3 no total | 3 devoluções com a leitura do detalhe falhando (a 1ª: reclamação Q0 — o retorno: HTTP 500) — ficam como estavam; a próxima coleta tenta de novo']);
      assert.ok(/1 etapa\(s\) com erro: devoluções do Mercado Livre \(60 dias\)/.test(m.st.resumo), 'o resumo não acusou: ' + m.st.resumo);
      assert.deepStrictEqual([gravado.ok_em, Date.parse(gravado.atualizado) > 0, Object.values(gravado.devolucoes).map((d) => [d.detalhe_em, d.detalhe_tentativas])], ['2026-12-01T03:00:00.000Z', true, [[undefined, 1], [undefined, 1], [undefined, 1]]],
        'o "atualizado com sucesso" do painel fica no da última coleta boa; nenhuma é dada por detalhada'); }

    /* sem a peça: sem a etapa — e o resto igual */
    m = await madrugada(null);
    assert.deepStrictEqual([m.etapa(ETAPA), m.st.resumo], [undefined, '✅ todas as etapas concluídas']);

    /* ── 2) a peça montada: o token e o cache DA EMPRESA ── */
    const { pecasFalsas } = require('./_fonte-noturna');
    const pastas = { girassol: 'girassol', amb: 'ambtotal', good: 'good' };
    const salvoTok = {};
    for (const d of Object.values(pastas)) { const k = require.resolve(path.join(raiz, d, 'mlTokenManager')); salvoTok[k] = require.cache[k]; require.cache[k] = { id: k, filename: k, loaded: true, exports: { garantirTokenML: async () => 'token-' + d } }; }
    const _fetch = global.fetch;
    try {
      for (const [emp, pasta] of Object.entries(pastas)) {
        const idas = [], gravou = [];
        global.fetch = async (u, o) => { idas.push([String(u).replace('https://api.mercadolibre.com', ''), o && o.headers && o.headers.Authorization]); if (/users\/me$/.test(u)) return { ok: true, status: 200, json: async () => ({ id: 7 }) }; return { ok: true, status: 200, json: async () => ({ data: [] }) }; };
        const c = NE.criar({ empresa: emp, pecas: pecasFalsas({ CACHE_DIR: '/cache-da-' + emp, readJson: (f, p) => { gravou.push(['le', f]); return p; }, writeJson: (f) => { gravou.push(['grava', f]); } }) }).contexto;
        assert.strictEqual(typeof c.coletarDevolucoesML, 'function', emp + ': a madrugada montada não tem a coleta do ML');
        const r = await c.coletarDevolucoesML();
        assert.deepStrictEqual([r.ok, r.dias_pedidos, r.vistas], [true, 60, 0], emp + ': ' + JSON.stringify(r));
        assert.ok(idas.length >= 3 && idas.every((x) => x[1] === 'Bearer token-' + pasta), emp + ': a coleta não foi com o token do ML DA EMPRESA: ' + JSON.stringify(idas[0]));
        const arq = path.join('/cache-da-' + emp, '_ml_devolucoes.json');
        assert.deepStrictEqual(gravou, [['le', arq], ['grava', arq]], emp + ': não leu/gravou o arquivo do cache DA EMPRESA (o que a rota do painel lê)');
        assert.strictEqual((await c.coletarDevolucoesML(15)).dias_pedidos, 15, 'os dias pedidos valem');
        /* à noite cabe mais: a madrugada detalha até 400 por coleta (pela rota são 120) */
        const cheio = { devolucoes: {} }; for (let i = 0; i < 401; i++) cheio.devolucoes['L' + i] = { claim_id: 'L' + i, order_id: 'OL', criado_em: new Date().toISOString() };
        global.fetch = async (u) => (/users\/me$/.test(u) ? { ok: true, status: 200, json: async () => ({ id: 7 }) } : /claims\/search/.test(u) ? { ok: true, status: 200, json: async () => ({ data: [] }) } : { ok: false, status: 404, json: async () => ({}) });
        const c2 = NE.criar({ empresa: emp, pecas: pecasFalsas({ CACHE_DIR: '/cache-da-' + emp, readJson: () => JSON.parse(JSON.stringify(cheio)), writeJson: () => {} }) }).contexto;
        assert.strictEqual((await c2.coletarDevolucoesML()).detalhados_agora, 400, emp + ': a madrugada não pediu o lote maior');
        assert.deepStrictEqual((await Promise.all([c.coletarDevolucoesML(), c.coletarDevolucoesML()])).map((x) => x.ok), [true, true], emp + ': a madrugada espera a coleta que já está rodando (28/12, A116)');
      }
    } finally { global.fetch = _fetch; for (const [k, v] of Object.entries(salvoTok)) { if (v) require.cache[k] = v; else delete require.cache[k]; } }

    _chegouAoFim = true;
    console.log = _log; console.error = _err;
    console.log('ok — as devoluções do Mercado Livre na madrugada: a etapa roda no lugar dela, com 60 dias e o texto da coleta (o antes e o depois do que refez); a coleta com erro, sem resposta ou sem token vira ERRO e o resumo acusa — e a de verdade com o detalhe falhando (500 em todo retorno) também, dizendo quantas; sem a peça não há etapa; e a madrugada montada das três usa o token e o cache DA EMPRESA');
  } finally {
    console.log = _log; console.error = _err; global.setTimeout = _st;
    for (const [k, v] of Object.entries(salvos)) { if (v) require.cache[k] = v; else delete require.cache[k]; }
  }
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
