'use strict';
/* 15/12/2026 — item F1 da onda 1 (conferência do Codex, fichas A051, A052, A053, A055 e A056): "o F2 só libera com
   etiqueta confirmada". Roda o F1/F2 DE PRODUÇÃO das duas implementações — a da lib (AMB, GOOD e as que vierem) e a da
   Girassol (girassol/fluxos.js) — com o Bling e o ML de mentira (um estado de pedidos que o PATCH muda de verdade):
     A051 — envio cancelado ou resposta vazia do ML NÃO é etiqueta: zero PATCH pro ATENDIDO;
     A052 — sem token do ML, sem leitura válida (erro qualquer) ou o pacote em 503 atrás do 404 da ordem: o F1 não tira o
            pedido do ATENDIDO; com buffered confirmado, tira (a regra de sempre);
     A053 — sem o detalhe atual, ou com o pedido cancelado / trocado de canal / trocado de venda durante a consulta ao
            ML: zero PATCH (relê imediatamente antes);
     A055 — o F2 só dá por movido o que o Bling mostra no ATENDIDO: aceito-e-não-aplicado e o desfeito voltam a ser
            tentados, com o teto diário por empresa;
     A056 — 40 pedidos de outro canal não ocupam o lote do F1; e o lote anda em rodízio (todos ganham vez). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');

process.env.CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fluxos-etq-'));   // a lista de adiados (f2-adiados) grava aqui
const _st = global.setTimeout;
global.setTimeout = (fn, ms, ...a) => _st(fn, ms === 1200 ? 0 : ms, ...a);   // o fôlego de 1,2 s antes de reler: sem esperar no teste
const _log = console.log, _warn = console.warn, _err = console.error;
const calar = () => { console.log = () => {}; console.warn = () => {}; console.error = () => {}; };
const falar = () => { console.log = _log; console.warn = _warn; console.error = _err; };

const ATENDIDO = 9, AGUARDANDO = 15, CANCELADO = 12, LOJA_ML = 1, OUTRA = 2, LOJA_ML2 = 3;   // a empresa pode ter duas lojas do ML

/* ── o cenário corrente: as peças de mentira delegam pra ele ─────────────────── */
let cen;
function novoCenario(c) {
  cen = Object.assign({ pedidos: {}, ml: { status: 'ready_to_ship', substatus: 'ready_to_print' }, mlToken: true, aplica: true,
    patches: [], detalhes: {}, mlConsultas: [], marcados: new Set() }, c);
  return cen;
}
const ped = (id, sit, extra) => Object.assign({ id, numero: 1000 + id, numeroLoja: 'V' + id, loja: { id: LOJA_ML }, situacao: { id: sit }, data: '2026-12-15' }, extra);
const clone = (o) => JSON.parse(JSON.stringify(o));
const blingApi = {
  SITUACAO_ATENDIDO: ATENDIDO, SITUACAO_AGUARDANDO: AGUARDANDO,
  getPeriodo: () => ({ inicial: 'a', final: 'b' }),
  getPedidosPorStatus: async (tk, sit) => (cen.lista ? cen.lista(sit) : Object.values(cen.pedidos).filter(p => p.situacao.id === sit).map(clone)),
  getPedidoDetalhe: async (tk, id) => {
    const k = (cen.detalhes[id] = (cen.detalhes[id] || 0) + 1);
    if (cen.detalhe) { const r = cen.detalhe(id, k); if (r !== undefined) return r; }
    return cen.pedidos[id] ? clone(cen.pedidos[id]) : null;
  },
  getCodigoRastreio: (p) => (p && p.transporte && p.transporte.codigoRastreamento) || '',
  isMercadoEnviosPorLoja: (p) => !!p && !!p.loja && (p.loja.id === LOJA_ML || p.loja.id === LOJA_ML2),
  alterarSituacao: async (tk, id, sit) => { cen.patches.push([id, sit]); if (cen.aplica && cen.pedidos[id]) cen.pedidos[id].situacao = { id: sit }; },
  gerarNFeDoPedido: async () => ({ ok: false, erro: 'não usado' }),
  jaProcessado: (f, id) => cen.marcados.has(f + ':' + id),
  marcarProcessado: (f, id) => { cen.marcados.add(f + ':' + id); },
  limparMemoriaAntiga: () => {},
};
const mlApi = {
  getShipmentInfo: async (tk, numeroLoja) => { cen.mlConsultas.push(numeroLoja); if (cen.mlErro) throw cen.mlErro; return 'S' + numeroLoja; },
  getShipmentSubstatus: async (tk, sid) => { const id = Number(String(sid).replace('SV', '')); if (cen.durante) cen.durante(id); const m = typeof cen.ml === 'function' ? cen.ml(id) : cen.ml; return { status: m.status, substatus: m.substatus }; },
};
const tokenManager = { garantirToken: async () => 'tk', renovarToken: async () => 'tk' };
const mlTokenManager = { garantirTokenML: async () => { if (!cen.mlToken) throw new Error('ML offline'); return 'tkML'; } };

/* ── as duas implementações ──────────────────────────────────────────────────── */
process.env.T_MAX_F1 = '40'; process.env.T_MAX_F2 = '60'; process.env.T_RMAX = '2'; process.env.T_RESPERA = '15';
process.env.MAX_PEDIDOS_F1 = '40'; process.env.MAX_PEDIDOS_F2 = '60'; process.env.F1_REMOVE_MAX = '2'; process.env.F1_REMOVE_ESPERA_MIN = '15';
const { criarFluxosPedidos } = require('../lib/fiscal/fluxos-pedidos');
function montarLib() {
  return criarFluxosPedidos({ rotulo: 'T', envMaxPedidosF1: 'T_MAX_F1', envMaxPedidosF2: 'T_MAX_F2', envF1RemoveMax: 'T_RMAX', envF1RemoveEsperaMin: 'T_RESPERA',
    pecas: { blingApi, mlApi, mlTokenManager, tokenManager } });
}
const G = (n) => require.resolve('../girassol/' + n);
function montarGirassol() {
  for (const [n, exp] of [['blingApi', blingApi], ['mlApi', mlApi], ['tokenManager', tokenManager], ['mlTokenManager', mlTokenManager], ['nfTokenManager', { garantirTokenNF: async () => 'nf' }]]) {
    require.cache[G(n)] = { id: G(n), filename: G(n), loaded: true, exports: exp };
  }
  delete require.cache[G('fluxos')];
  return require('../girassol/fluxos');
}
const IMPL = [['lib (AMB/GOOD)', montarLib], ['Girassol', montarGirassol]];
const F1 = (m) => m.rotinaExpediente(), F2 = (m) => m.rotinaManha();

let _fim = false;
process.on('beforeExit', () => { if (!_fim) { falar(); console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });
(async () => {
  /* 0) a classificação explícita (peça comum) */
  const etq = require('../lib/fiscal/fluxos-etiqueta');
  for (const [st, sub, esp] of [['ready_to_ship', 'ready_to_print', 'disponivel'], ['shipped', null, 'disponivel'], ['handling', null, 'disponivel'],
    ['ready_to_ship', 'invoice_pending', 'indisponivel'], ['pending', 'buffered', 'indisponivel'], ['handling', 'manufacturing', 'indisponivel'],
    ['cancelled', null, 'encerrado'], ['cancelled', 'buffered', 'encerrado'], [undefined, undefined, 'desconhecido'], ['pending', null, 'desconhecido'], ['algo_novo', 'x', 'desconhecido']]) {
    assert.strictEqual(etq.classificarEnvio(st, sub), esp, 'classificarEnvio(' + st + ', ' + sub + ')');
  }
  { const s = {}; const tem = etq.criarTemEtiquetaML({ rotulo: 'T', getShipmentInfo: async () => { throw new Error('ML busca pedido V1 erro 404: not_found'); }, getShipmentSubstatus: async () => ({}), log: { log() {}, warn() {} } });
    assert.strictEqual(await tem('tk', 'V1', s), false); assert.ok(s.indeterminado && s.estado === 'desconhecido', 'erro 404 na consulta tinha que ser desconhecido (A052): ' + JSON.stringify(s)); }
  { const l = Array.from({ length: 5 }, (_, i) => i), vistos = new Set();
    for (let c = 0; c < 10; c += 2) etq.loteRodizio(l, 2, c).forEach(x => vistos.add(x));
    assert.strictEqual(vistos.size, 5, 'o rodízio deixou alguém sem vez'); assert.deepStrictEqual(etq.loteRodizio([1, 2], 5, 7), [1, 2]); }

  /* ml-api (peça de produção): o 503 do pacote não pode virar o 404 da ordem (A052) */
  { let fase = 'pack503';
    require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (u) => {
      const st = /\/orders\//.test(u) ? 404 : (fase === 'pack503' ? 503 : 404);
      return { ok: false, status: st, text: async () => 'x', json: async () => ({}) }; } };
    delete require.cache[require.resolve('../lib/fiscal/ml-api')];
    const api = require('../lib/fiscal/ml-api').criarMlApi({ rotulo: 'T' });
    calar();
    await assert.rejects(api.getShipmentInfo('tk', 'P1'), /pack P1 erro 503/, 'o 503 do pacote sumiu atrás do 404 da ordem');
    fase = 'pack404';
    await assert.rejects(api.getShipmentInfo('tk', 'P1'), /pedido P1 erro 404/, 'pacote 404 confirma o 404 da ordem');
    falar(); }

  for (const [onde, montar] of IMPL) {
    calar();
    /* A051 — F2: envio cancelado e resposta vazia não liberam; etiqueta confirmada libera */
    for (const [nome, ml, esperado] of [['cancelado', { status: 'cancelled' }, 0], ['vazio', {}, 0], ['pending sem substatus', { status: 'pending' }, 0], ['pronto', { status: 'ready_to_ship', substatus: 'ready_to_print' }, 1]]) {
      novoCenario({ pedidos: { 1: ped(1, AGUARDANDO) }, ml });
      const m = montar(); await F2(m);
      assert.strictEqual(cen.patches.length, esperado, onde + ': F2 com envio ' + nome + ' fez ' + cen.patches.length + ' PATCH (esperado ' + esperado + ')');
      if (nome === 'cancelado') { const u = m.estadoFluxos().F2.ultimo; assert.ok(u.envioEncerrado === 1 && !u.comEtiqueta, onde + ': o cancelado contou como etiqueta: ' + JSON.stringify(u)); }
    }

    /* A052 — F1: sem token do ML, erro qualquer na consulta: não tira do ATENDIDO; buffered confirmado: tira */
    novoCenario({ pedidos: { 1: ped(1, ATENDIDO) }, mlToken: false, ml: { status: 'pending', substatus: 'buffered' } });
    await F1(montar());
    assert.strictEqual(cen.patches.length, 0, onde + ': F1 sem token do ML tirou o pedido do ATENDIDO');
    novoCenario({ pedidos: { 1: ped(1, ATENDIDO) }, mlErro: new Error('ML busca pack V1 erro 503: indisponivel') });
    await F1(montar());
    assert.strictEqual(cen.patches.length, 0, onde + ': F1 com o ML em erro tirou o pedido do ATENDIDO');
    novoCenario({ pedidos: { 1: ped(1, ATENDIDO) }, mlErro: new Error('ML busca pedido V1 erro 404: x') });
    { const m = montar(); await F1(m); const d1 = cen.detalhes[1]; await F1(m);
      assert.strictEqual(cen.patches.length, 0, onde + ': F1 com 404 do ML tirou o pedido do ATENDIDO');
      assert.strictEqual(cen.detalhes[1], d1, onde + ': etiqueta desconhecida tinha que esperar antes de reler o Bling (cota)'); }
    novoCenario({ pedidos: { 1: ped(1, ATENDIDO) }, ml: { status: 'pending', substatus: 'buffered' } });
    await F1(montar());
    assert.deepStrictEqual(cen.patches, [[1, AGUARDANDO]], onde + ': F1 com buffered confirmado não tirou do ATENDIDO (a regra de sempre)');

    /* A053 — sem o detalhe atual: zero PATCH (F1 e F2) */
    novoCenario({ pedidos: { 1: ped(1, ATENDIDO) }, ml: { status: 'pending', substatus: 'buffered' }, detalhe: (id, k) => { if (k === 1) throw new Error('500'); } });
    await F1(montar());
    assert.strictEqual(cen.patches.length, 0, onde + ': F1 decidiu com a lista quando o detalhe falhou');
    novoCenario({ pedidos: { 1: ped(1, AGUARDANDO) }, detalhe: (id, k) => { if (k === 1) throw new Error('500'); } });
    await F2(montar());
    assert.strictEqual(cen.patches.length, 0, onde + ': F2 decidiu com a lista quando o detalhe falhou');
    /* … e mudou durante a consulta ao ML: cancelado, outro canal, outra venda, ou a releitura falhou */
    for (const [nome, mudar, k2] of [['cancelado', p => { p.situacao = { id: CANCELADO }; }], ['outro canal', p => { p.loja = { id: OUTRA }; }],
      ['outra loja do ML', p => { p.loja = { id: LOJA_ML2 }; }], ['outra venda', p => { p.numeroLoja = 'OUTRA'; }],
      ['releitura falhou', null, () => { throw new Error('timeout'); }], ['releitura vazia', null, () => null]]) {
      for (const [fl, sit, ml] of [['F1', ATENDIDO, { status: 'pending', substatus: 'buffered' }], ['F2', AGUARDANDO, { status: 'ready_to_ship', substatus: 'ready_to_print' }]]) {
        novoCenario({ pedidos: { 1: ped(1, sit) }, ml, durante: (id) => { if (mudar) mudar(cen.pedidos[id]); },
          detalhe: k2 ? (id, k) => (k === 2 ? k2() : undefined) : undefined });
        await (fl === 'F1' ? F1 : F2)(montar());
        assert.strictEqual(cen.patches.length, 0, onde + ': ' + fl + ' moveu um pedido que, na releitura antes do PATCH, estava "' + nome + '"');
      }
    }

    /* A055 — F2: aceito e não aplicado é tentado de novo; o desfeito também; o teto (2 por dia no teste) segura */
    novoCenario({ pedidos: { 1: ped(1, AGUARDANDO) }, aplica: false });
    { const m = montar(); await F2(m); await F2(m);
      assert.strictEqual(cen.patches.length, 2, onde + ': o aceito-e-não-aplicado não foi tentado de novo (' + cen.patches.length + ' PATCH)');
      await F2(m);
      assert.strictEqual(cen.patches.length, 2, onde + ': passou do teto diário (' + cen.patches.length + ' PATCH)'); }
    novoCenario({ pedidos: { 1: ped(1, AGUARDANDO) } });
    { const m = montar(); await F2(m);
      assert.deepStrictEqual(cen.patches, [[1, ATENDIDO]]);
      cen.pedidos[1].situacao = { id: AGUARDANDO };   // o Bling desfez
      await F2(m);
      assert.strictEqual(cen.patches.length, 2, onde + ': o pedido que o Bling desfez não voltou a ser tentado');
      assert.strictEqual(m.estadoFluxos().F2.ultimo.desfeitos, 1, onde + ': o desfeito não foi contado'); }
    /* mudou legitimamente depois do PATCH: dá por encerrado, não insiste */
    novoCenario({ pedidos: { 1: ped(1, AGUARDANDO) }, aplica: false, detalhe: (id, k) => (k === 3 ? ped(1, CANCELADO) : undefined) });
    { const m = montar(); await F2(m); await F2(m);
      assert.strictEqual(cen.patches.length, 1, onde + ': insistiu num pedido que mudou de situação depois do PATCH'); }

    /* Codex #1336 — a releitura antes do PATCH demora além da trava (30 min): a rodada superada NÃO move; só a nova */
    for (const [fl, sit, ml, rodar] of [['F1', ATENDIDO, { status: 'pending', substatus: 'buffered' }, F1], ['F2', AGUARDANDO, { status: 'ready_to_ship', substatus: 'ready_to_print' }, F2]]) {
      const realNow = Date.now; let desloc = 0; Date.now = () => realNow() + desloc;
      try {
        let m, nova = null;
        novoCenario({ pedidos: { 1: ped(1, sit) }, ml, aplica: false,
          detalhe: (id, k) => { if (k === 2) { desloc += 31 * 60000; nova = rodar(m); } } });
        m = montar(); await rodar(m); await nova;
        assert.ok(nova, onde + ': o cenário não abriu a rodada nova');
        assert.strictEqual(cen.patches.length, 1, onde + ': ' + fl + ' — a rodada superada moveu depois da releitura (' + cen.patches.length + ' PATCH)');
      } finally { Date.now = realNow; }
    }
    /* Codex #1336 — a hora do nosso move no F2 não fica na memória pra sempre (vale 2 dias) */
    { const realNow = Date.now; let desloc = 0; Date.now = () => realNow() + desloc;
      try {
        novoCenario({ pedidos: { 1: ped(1, AGUARDANDO) } });
        const m = montar(); await F2(m);
        cen.pedidos[1].situacao = { id: AGUARDANDO }; desloc = 3 * 86400000;
        await F2(m);
        assert.strictEqual(m.estadoFluxos().F2.ultimo.desfeitos, 0, onde + ': a marca do move de 3 dias atrás ainda estava na memória');
      } finally { Date.now = realNow; } }

    /* A056 — F1: 40 pedidos de outro canal (mais novos) e 1 do ML (mais antigo): o do ML é visto */
    { const pedidos = { 1: ped(1, ATENDIDO, { data: '2026-12-01' }) };
      for (let id = 2; id <= 41; id++) pedidos[id] = ped(id, ATENDIDO, { loja: { id: OUTRA }, data: '2026-12-15' });
      novoCenario({ pedidos, ml: { status: 'pending', substatus: 'buffered' } });
      await F1(montar());
      assert.deepStrictEqual(cen.mlConsultas, ['V1'], onde + ': o pedido do ML ficou de fora do lote (outro canal ocupou as vagas): ' + JSON.stringify(cen.mlConsultas));
      assert.deepStrictEqual(cen.patches, [[1, AGUARDANDO]]); }
    /* … e o rodízio: 3 pedidos que persistem sem solução (o detalhe falha), teto 1 — em 3 rodadas, os 3 são vistos */
    { const antes = process.env.T_MAX_F1, antesG = process.env.MAX_PEDIDOS_F1; process.env.T_MAX_F1 = '1'; process.env.MAX_PEDIDOS_F1 = '1';
      novoCenario({ pedidos: { 1: ped(1, ATENDIDO), 2: ped(2, ATENDIDO), 3: ped(3, ATENDIDO) }, detalhe: () => null });
      const m = montar(); process.env.T_MAX_F1 = antes; process.env.MAX_PEDIDOS_F1 = antesG;
      await F1(m); await F1(m); await F1(m);
      assert.deepStrictEqual(Object.keys(cen.detalhes).sort(), ['1', '2', '3'], onde + ': o lote não anda em rodízio — vistos: ' + JSON.stringify(cen.detalhes)); }
    falar();
  }

  /* as duas implementações usam a peça comum (nada de cópia própria voltando) */
  for (const arq of ['lib/fiscal/fluxos-pedidos.js', 'girassol/fluxos.js']) {
    const s = fs.readFileSync(path.join(raiz, arq), 'utf8');
    assert.ok(/_etq\.criarTemEtiquetaML\(/.test(s) && /_etq\.relerParaMover\(/.test(s) && /_etq\.situacaoDepois\(/.test(s) && /_etq\.loteRodizio\(/.test(s), arq + ': não usa a peça comum lib/fiscal/fluxos-etiqueta.js');
    assert.ok(!/SEM_ETIQUETA_AINDA = \[/.test(s), arq + ': voltou uma lista própria de substatus');
  }
  fs.rmSync(process.env.CACHE_DIR, { recursive: true, force: true });
  _fim = true;
  console.log('ok — F1/F2: só etiqueta confirmada libera, leitura inválida não move, relê antes do PATCH, confere depois e o lote do F1 só com o Mercado Envios, em rodízio (lib e Girassol)');
})().catch(e => { falar(); console.error('FALHOU:', e && e.stack || e); process.exit(1); });
