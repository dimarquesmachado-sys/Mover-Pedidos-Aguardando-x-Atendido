'use strict';
/* 14/11 — A MADRUGADA NÃO DIZ "✅ TUDO CONCLUÍDO" QUANDO UMA COLETA VOLTOU COM ERRO (lib/checkout/noturna-empresa.js).

   Pego na madrugada real de 14/11, no status que o dono colou (Girassol e AMB):
     "devoluções da Shopee (45 dias)": estado "ok", detalhe "0 novas de 0 vistas · 171 no total | janela … pagina 0: sem resposta"
   e o resumo da AMB: "✅ todas as etapas concluídas". Os coletores da Shopee (lib/shopee-devolucoes.js) não lançam — devolvem
   `erro` quando uma janela fica sem resposta —, e a etapa colava o erro no fim do texto e seguia como OK.
   E, na AMB: "poda do bucket de expedição (45 dias)": "undefined arquivos, undefined MB liberados" (lá a poda só responde
   `{ pulado: … }`, porque o bucket é podado na madrugada da Girassol).

   Aqui a madrugada inteira roda (a peça de produção, com as peças da empresa de mentira) e o resultado é lido pela MESMA
   rota que o dono abre (/noturna-status):
   · coleta de devoluções OU de carteira com `erro` → etapa em ERRO, com a contagem do que leu e o motivo, e o resumo acusa;
   · sem `erro` → etapa OK, o texto de sempre, e o resumo é "✅ todas as etapas concluídas" (controle: não reprova à toa);
   · poda que responde `{ pulado }` → diz que não roda nesta empresa e por quê, sem "undefined", e NÃO vira alerta
     (é permanente e de propósito — aviso que acende toda noite ensina a ignorar aviso);
   · poda de verdade ({ apagados, mb }) → o texto de sempre. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
/* A coleta de devoluções do TikTok (uma das etapas da madrugada) grava em TIKTOK_CACHE_DIR, que por padrão é /data — pasta
   que existe no servidor, mas não na máquina de testes do GitHub (lá a etapa falhava por não conseguir gravar, e o controle
   "sem erro nenhum" deste teste caía: pego na 1ª subida). O teste usa uma pasta temporária SUA, sem depender do ambiente. */
process.env.TIKTOK_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'noturna-coleta-'));

(async () => {
  const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
  const _log = console.log, _err = console.error; console.log = () => {}; console.error = () => {};
  /* o TikTok e a Magalu de mentira (sem rede), como em scripts/teste-noturna-empresa-peca.js */
  const falsos = {
    [require.resolve(path.join(raiz, 'tiktok-oauth', 'index.js'))]: { chamar: async () => ({ ok: true, http: 200, corpo: { code: 0, data: { return_orders: [] } } }), lerToken: () => ({ access_token: 'x' }) },
    [require.resolve(path.join(raiz, 'magalu-oauth', 'index.js'))]: { coletarCancelados: async (e) => ({ ok: true, vistos: 2, novos: 1, empresa: e }) },
  };
  const salvos = {};
  for (const [k, v] of Object.entries(falsos)) { salvos[k] = require.cache[k]; require.cache[k] = { id: k, filename: k, loaded: true, exports: v }; }
  const { criarNoturna } = require('../lib/checkout/noturna-empresa');

  const SEM_RESPOSTA = 'janela 1793342635-1794638575 pagina 0: sem resposta';
  async function madrugada(o) {
    o = o || {};
    const ctx = {
      empresa: o.empresa || 'amb', prefixo: '/emp-teste',
      mlBillingSync: async () => ({ ok: true, meses: 2 }), backfillVendas: async () => ({ ok: true }), backfillEstado: () => ({ rodando: false }),
      mlSyncFees: async () => ('pesca' in o ? o.pesca : { ok: 4, total: 4, falhas: 0 }), varrerCancelados: async () => ({ ok: true }), canarioCron: async () => undefined,
      podarExpedicao: async () => ('poda' in o ? o.poda : { apagados: 110, mb: 14.4 }),
      resgatarHistorico: async () => ({ ok: true, faltando: 0, candidatos: 5, resgatados: [], adiados: [] }),
      coletarDevolucoes: async () => (o.devolucoes || { novas: 1, vistas: 2, guardadas: 3, erro: null }),
      coletarCarteira: async (d) => (typeof o.carteira === 'function' ? o.carteira(d) : o.carteira || { novas: 0, vistas: 1, guardadas: 1, erro: null }),
      coletarAds: async () => ({ ok: true, dias_novos: 1, dias_vistos: 36 }),
      conferirMarketplaces: async () => ({ ok: true, por_canal: { ml: { verificado: true, faltando_no_bling: 0, no_marketplace: 2 } }, alertas: [] }),
      consertarDoCanario: async () => ({ tentou: 0 }), coletarFinanceiroTikTok: async () => ({ ok: true, pedidos_novos: 1, guardados: 161 }),
      completarTarifaTikTok: async () => ({ ok: true, linhas_atualizadas: 0, pedidos_corrigidos: 0, tarifa_a_mais_reconhecida: 0, sem_financeiro_ainda: 0 }), VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false,
      json: (res, c, b) => { res.c = c; res.b = b; },
    };
    process.env.ADMIN_KEY = 'adm-n';
    const n = criarNoturna(ctx);
    await n.rotinaNoturna('teste');
    const res = { c: 0, b: null };
    assert.ok(await n.rotas({ method: 'GET', headers: {} }, res, new URL('http://h/emp-teste/noturna-status?k=adm-n')), 'a rota de status não respondeu');
    const st = res.b;
    return { st, etapa: (nome) => (st.etapas || []).find((e) => e.nome === nome) };
  }
  const DEV = 'devoluções da Shopee (45 dias)', CAR = 'carteira da Shopee (30 dias)', PODA = 'poda do bucket de expedição (45 dias)', PESCA = 'pesca de tarifas do ML (60 dias)';

  try {
    /* controle — tudo certo: as três etapas OK, com o texto de sempre, e o resumo sem alerta */
    let m = await madrugada();
    assert.ok(m.st.etapas.length >= 10, 'a madrugada não rodou as etapas: ' + JSON.stringify(m.st).slice(0, 200));
    assert.deepStrictEqual([m.etapa(DEV).estado, m.etapa(DEV).detalhe], ['ok', '1 novas de 2 vistas · 3 no total']);
    assert.deepStrictEqual([m.etapa(CAR).estado, m.etapa(CAR).detalhe], ['ok', '0 novas de 1 vistas · 1 no total']);
    assert.deepStrictEqual([m.etapa(PODA).estado, m.etapa(PODA).detalhe], ['ok', '110 arquivos, 14.4 MB liberados']);
    assert.strictEqual(m.st.resumo, '✅ todas as etapas concluídas', 'sem erro nenhum, o resumo não pode acusar: ' + m.st.resumo);

    /* o caso real de 14/11: devoluções sem resposta → ERRO, com a contagem e o motivo, e o resumo acusa */
    m = await madrugada({ devolucoes: { janelas: 3, novas: 0, vistas: 0, guardadas: 171, erro: SEM_RESPOSTA } });
    let e = m.etapa(DEV);
    assert.strictEqual(e.estado, 'erro', 'coleta de devoluções que voltou com erro não pode sair como ok: ' + JSON.stringify(e));
    assert.ok(e.detalhe.includes('0 novas de 0 vistas · 171 no total') && e.detalhe.includes(SEM_RESPOSTA), 'o erro tem que levar a contagem e o motivo: ' + e.detalhe);
    assert.ok(/^⚠️ /.test(m.st.resumo) && m.st.resumo.includes('1 etapa(s) com erro: ' + DEV) && !/todas as etapas conclu/.test(m.st.resumo), 'o resumo tem que acusar a coleta que falhou: ' + m.st.resumo);
    assert.strictEqual(m.etapa(CAR).estado, 'ok', 'a carteira, que veio boa, segue ok');
    /* a madrugada não para na etapa que falhou: as seguintes rodam */
    assert.ok(m.st.etapas.findIndex((x) => x.nome === CAR) > m.st.etapas.findIndex((x) => x.nome === DEV) && m.st.rodando === false && m.st.fim, 'a madrugada tem que seguir depois da etapa em erro');

    /* a carteira com erro (mesmo coletor, mesmo padrão) */
    m = await madrugada({ carteira: { janelas: 2, novas: 3, vistas: 40, guardadas: 1915, erro: 'janela 1 pagina 2: sem resposta' } });
    e = m.etapa(CAR);
    assert.ok(e.estado === 'erro' && e.detalhe.includes('3 novas de 40 vistas · 1915 no total') && e.detalhe.includes('pagina 2: sem resposta'), 'carteira com erro tem que acusar, com o que leu: ' + JSON.stringify(e));
    assert.ok(m.st.resumo.includes('1 etapa(s) com erro: ' + CAR), m.st.resumo);
    /* 28/12 (F6 do Financeiro) — a coleta ainda não garante os 6 meses: pergunta os 180 dias, até vir. O histórico que não veio é dito, mas os 30 dias estão certos: a etapa não reprova */
    { const ha = (d) => new Date(Date.now() - d * 86400000).toISOString(), veio = { novas: 1, vistas: 2, guardadas: 3, erro: null }, roda = async (desde, h) => { const pediu = [], x = await madrugada({ carteira: async (d) => { pediu.push(d); return d === 30 ? Object.assign({ desde }, veio) : h(); } }); return [pediu, x.etapa(CAR).estado, x.etapa(CAR).detalhe, /^✅/.test(x.st.resumo)]; };
      assert.deepStrictEqual(await roda(ha(30), async () => veio), [[30, 180], 'ok', '1 novas de 2 vistas · 3 no total · histórico de 180 dias lido', true]); assert.deepStrictEqual(await roda(ha(180), async () => veio), [[30], 'ok', '1 novas de 2 vistas · 3 no total', true]); assert.deepStrictEqual((await roda(ha(60), async () => veio))[0], [30, 180], 'os 30 dias de cada noite não valem pelo histórico que falhou'); assert.deepStrictEqual((await roda(null, async () => veio))[0], [30]);
      assert.deepStrictEqual(await roda(ha(30), async () => Object.assign({}, veio, { erro: 'velho demais' })), [[30, 180], 'ok', '1 novas de 2 vistas · 3 no total · histórico: velho demais', true]); assert.deepStrictEqual((await roda(ha(30), async () => { throw new Error('caiu'); })).slice(1, 3), ['ok', '1 novas de 2 vistas · 3 no total · histórico: caiu']); }
    /* as duas juntas: as duas no resumo */
    m = await madrugada({ devolucoes: { novas: 0, vistas: 0, guardadas: 36, erro: SEM_RESPOSTA }, carteira: { novas: 0, vistas: 0, guardadas: 9, erro: 'x' } });
    assert.ok(m.st.resumo.includes('2 etapa(s) com erro: ') && m.st.resumo.includes(DEV) && m.st.resumo.includes(CAR), m.st.resumo);

    /* a poda da AMB ({ pulado }): diz o que é, sem "undefined", e não vira alerta */
    m = await madrugada({ poda: { ok: true, pulado: 'poda do bucket roda na noturna da Girassol' } });
    e = m.etapa(PODA);
    assert.ok(e.estado === 'ok' && e.detalhe === 'não roda nesta empresa — poda do bucket roda na noturna da Girassol' && !/undefined/.test(e.detalhe), 'a poda que não roda aqui tem que dizer isso: ' + JSON.stringify(e));
    assert.strictEqual(m.st.resumo, '✅ todas as etapas concluídas', 'poda que não roda nesta empresa é permanente e de propósito: não é alerta (' + m.st.resumo + ')');
    /* nenhuma etapa da madrugada pode mostrar "undefined" pro dono */
    for (const x of m.st.etapas) assert.ok(!/undefined/.test(String(x.detalhe)), 'etapa mostrando "undefined": ' + JSON.stringify(x));

    /* 26/12 (Codex A160/A161) — a poda que falhou acusa: sem ela o depósito enche e a foto nova da Expedição para de subir */
    for (const [poda, texto] of [[{ apagados: 0, mb: 0, candidatos: 110, teto: false, erro: 'DELETE HTTP 500' }, '0 arquivos, 0 MB liberados (eram 110 pra apagar) | DELETE HTTP 500'], [{ apagados: 0, mb: 0, candidatos: 0, teto: false, erro: 'listagem HTTP 401' }, '0 arquivos, 0 MB liberados | listagem HTTP 401'], [undefined, 'a poda não respondeu']]) {
      m = await madrugada({ poda }); e = m.etapa(PODA);
      assert.deepStrictEqual([e.estado, e.detalhe, m.st.resumo], ['erro', texto, '⚠️ 1 etapa(s) com erro: ' + PODA]);
    }
    m = await madrugada({ poda: { apagados: 3000, mb: 300, candidatos: 3000, teto: true, erro: null } });
    assert.deepStrictEqual([m.etapa(PODA).estado, m.etapa(PODA).detalhe, m.st.resumo], ['ok', '3000 arquivos, 300 MB liberados · chegou no máximo da noite, o resto sai na próxima', '✅ todas as etapas concluídas']);

    /* a pesca de tarifas: o que ela devolveu (lib/checkout/ml-sync-fees) → [estado, detalhe, resumo] */
    const T = '✅ todas as etapas concluídas', E = '⚠️ 1 etapa(s) com erro: ' + PESCA, R = '✅ todas as etapas rodaram · 1 etapa(s) com ressalva: ' + PESCA;
    for (const [pesca, estado, detalhe, resumo] of [
      [{ ok: 4, total: 4, falhas: 0, erros: {} }, 'ok', '4 pescados de 4, 0 falhas', T],
      [{ ok: true, nada: true }, 'ok', 'nada a pescar', T],
      [{ rodando: false, feitos: 10, total: 10, ok: 0, falhas: 10, erros: { 429: 7, exc: 3 } }, 'erro', 'nenhuma tarifa veio — 0 pescados de 10, 10 falhas · HTTP 429: 7, sem conexão: 3', E],   // o caso do Codex
      [{ rodando: false, feitos: 0, total: 30, ok: 0, falhas: 0, erros: {} }, 'erro', 'a pesca parou antes do fim (sem acesso ao Mercado Livre?) — 0 pescados de 30, 0 falhas', E],   // sem o token
      [{ rodando: false, feitos: 3, total: 3, ok: 0, falhas: 3, erros: { 404: 3 } }, 'erro', 'nenhuma tarifa veio — 0 pescados de 3, 3 falhas · 3 não existe(m) no Mercado Livre', E],
      [{ rodando: false, feitos: 60, total: 60, ok: 57, falhas: 3, erros: { 404: 1, 500: 2 } }, 'parcial', 'PARCIAL: 57 pescados de 60, 3 falhas · 1 não existe(m) no Mercado Livre · HTTP 500: 2', R],
      [{ rodando: false, feitos: 60, total: 60, ok: 59, falhas: 1, erros: { 404: 1 } }, 'ok', '59 pescados de 60, 1 falhas · 1 não existe(m) no Mercado Livre', T],   // o mesmo pedido, por 60 noites: não acende
      [{ rodando: false, feitos: 2, total: 2, ok: 1, falhas: 1, erros: { ilegivel: 1 } }, 'parcial', 'PARCIAL: 1 pescados de 2, 1 falhas · resposta ilegível: 1', R],
      [{ rodando: true, feitos: 5, total: 60, ok: 5, falhas: 0, erros: {} }, 'pulado', 'PULADO: já tem uma pesca de tarifas em andamento (5 de 60)', '⚠️ 1 etapa(s) pulada(s): ' + PESCA],
      [undefined, 'erro', 'a pesca de tarifas não respondeu', E],
    ]) { m = await madrugada({ pesca }); e = m.etapa(PESCA); assert.deepStrictEqual([e.estado, e.detalhe, m.st.resumo], [estado, detalhe, resumo]); }
    /* a ressalva junto de um erro: os dois no resumo */
    m = await madrugada({ pesca: { feitos: 2, total: 2, ok: 1, falhas: 1, erros: { 500: 1 } }, poda: { apagados: 0, mb: 0, candidatos: 1, erro: 'x' } });
    assert.strictEqual(m.st.resumo, '⚠️ 1 etapa(s) com erro: ' + PODA + ' · 1 etapa(s) com ressalva: ' + PESCA);

    /* e a madrugada montada pela peça (17/11, montarCheckout passo 12) entrega exatamente esse formato pra quem não poda (a AMB
       e a GOOD: o bucket é um só) e a poda de verdade pra quem poda (a Girassol) — se mudar lá, este teste avisa */
    const _FN = require('./_fonte-noturna'), NE = require('../lib/checkout/noturna-empresa');
    assert.deepStrictEqual(await NE.criar({ empresa: 'amb', pecas: _FN.pecasFalsas({ podarExpedicao: null }) }).contexto.podarExpedicao(45, 3000),
      { ok: true, pulado: 'poda do bucket roda na noturna da Girassol' }, 'a madrugada mudou o que entrega como poda de quem não poda — conferir o texto da etapa');
    const podas = [];
    assert.deepStrictEqual(await NE.criar({ empresa: 'girassol', pecas: _FN.pecasFalsas({ podarExpedicao: async (...a) => { podas.push(a); return { apagados: 1, mb: 2 }; } }) }).contexto.podarExpedicao(45, 3000),
      { apagados: 1, mb: 2 }, 'a madrugada de quem poda não roda a poda dela');
    assert.deepStrictEqual(podas, [[45, 3000]], 'a poda de quem poda não recebe a janela e a pausa');
    for (const emp of ['amb', 'good']) assert.ok(_FN.montagem(emp).includes('    podarExpedicao: null,'), emp + ': passou a podar o bucket (é um só — quem poda é a Girassol)');
    assert.ok(_FN.montagem('girassol').includes('    get podarExpedicao() { return podarExpedicao; },'), 'a Girassol parou de podar o bucket');
  } finally {
    global.setTimeout = _st; console.log = _log; console.error = _err;
    for (const [k, v] of Object.entries(salvos)) { if (v) require.cache[k] = v; else delete require.cache[k]; }
  }
  console.log('ok — madrugada: coleta da Shopee que volta com erro vira etapa em ERRO (com a contagem e o motivo) e entra no resumo; a poda que não roda na empresa diz isso, sem "undefined"; a poda e a pesca de tarifas que falharam acusam, e a pesca pela metade é ressalva');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
