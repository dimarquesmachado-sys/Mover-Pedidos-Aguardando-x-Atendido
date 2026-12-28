'use strict';
/* 28/12/2026 — a madrugada da AMBTotal chegou aos últimos 3 dias às 4h35, o minuto da caça da Magalu: "backfill ADIADO: caça da Magalu gravando agora". Não tentou de novo, e o
   27/12 ficou com 7 vendas no histórico. Com o código de produção: a caça de hora em hora cede enquanto a madrugada DAQUELA empresa roda, e o backfill e o resgate esperam a caça que
   já tinha começado (lib/checkout/noturna-fila, magalu-caca, backfill-rodar, backfill-empresa, noturna-empresa). */
const assert = require('assert'), path = require('path');
process.exitCode = 1;   /* promessa que não volta termina calada: só o fim diz que deu certo */
const st = global.setTimeout; let respiros = 0; global.setTimeout = (f, ms, ...a) => { if (ms === 5000) respiros++; return st(f, ms > 500 && ms < 60000 ? 0 : ms, ...a); };
const troca = (n, exp) => { const r = require.resolve(n); require.cache[r] = { id: r, filename: r, loaded: true, exports: exp }; };
/* o motor de mentira, com a mesma recusa do de verdade (a trava está em lib/checkout/backfill-motor) */
const rodou = []; troca('../lib/checkout/backfill-motor', { criar: () => async (de, ate, emp, ctx) => { rodou.push([emp, de, ate, ctx.cacaMagaluRodando()]); return ctx.cacaMagaluRodando() ? { ok: false, desfecho: 'adiado', msg: 'caça da Magalu gravando agora — backfill adiado' } : { ok: true, desfecho: 'ok' }; } });
const resg = []; troca('../lib/checkout/backfill-resgate', { resgatar: async (c) => { const vaga = c.reservar('x'); if (vaga) c.liberar(); resg.push([c.empresa, vaga]); return vaga ? { ok: true, faltando: 0, candidatos: 1, resgatados: [], adiados: [] } : { ok: false, erro: 'backfill em curso — não consegui reservar a vez' }; }, planoDaNoturna: () => ({ por: 'alteracao', rotulo: '3 dias' }) });
troca('../magalu-oauth', {}); global.fetch = async () => { throw new Error('sem rede no teste'); }; process.env.ADMIN_KEY = 'adm-do-teste'; process.env.TIKTOK_CACHE_DIR = require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'caca-'));
const NF = require('../lib/checkout/noturna-fila'), NE = require('../lib/checkout/noturna-empresa'), BE = require('../lib/checkout/backfill-empresa'), { criarCacaMagalu } = require('../lib/checkout/magalu-caca'), CFG = require('../lib/checkout/config-empresa').configCheckout, FUNDO = require('../lib/checkout/contexto-fundo');
const calado = console.log; const log = []; console.log = (...a) => log.push(a.join(' '));

const bf = (emp, estado) => BE.criar({ empresa: emp, pecas: { blingGet: async () => ({}), readJson: () => ({}), CACHE_DIR: '/tmp/x', DEFAULT_ALIQ_BK: {}, ehFlex: () => false, LOJA_MKT: {}, escrowEmLote: null, escrowDoPedido: null, magaluFreteSkuLer: null, custoEmpresa: {}, mlBilling: {}, cacaMagalu: { magaluLinhas: null, estado: () => estado }, canario: { rodando: false }, reparoAtivo: () => false } });
const caca = (emp, gravou) => criarCacaMagalu({ empresa: emp, magaluEmpresa: () => emp, supaReq: async (e, m, q) => { gravou.push(m + ' ' + e); return { ok: true, status: 200, body: '[]' }; }, blingGet: async () => ({ ok: false }), readJson: (a, d) => d, CACHE_DIR: '/tmp/x', DEFAULT_ALIQ_BK: () => ({}), magaluFreteSkuLer: () => ({}), reparoAtivo: () => false, histCache: () => ({}), fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, pedidos: [], parcial: false }) }) });

(async () => {
  for (const emp of ['girassol', 'good', 'amb']) {
    const outra = emp === 'amb' ? 'good' : 'amb', nome = CFG(emp).nomeEmpresa; rodou.length = 0; resg.length = 0; respiros = 0;
    /* a madrugada de produção, na fila de produção, com o nome que o contrato dá (não o id): a caça já rodando quando ela chega aos 3 dias, e acaba 3 respiros depois */
    const estado = { rodando: true }, b = bf(emp, estado), gravou = [], minha = caca(emp, gravou), alheia = []; let cedeu, daOutra;
    const n = NE.criarNoturna({ empresa: emp, prefixo: '/' + emp, madrugada: '45 3 * * *', fila: NF.FILA, nomeEmpresa: nome, agora: () => Date.parse('2026-12-28T07:35:00Z'), VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false, json: () => {},
      mlBillingSync: async () => { cedeu = await minha.cacaMagaluCron(); daOutra = await caca(outra, alheia).cacaMagaluCron(); (function solta(v) { if (v) st(() => solta(respiros < 3), 1); else estado.rodando = false; })(true); return { linhas: 1 }; },
      backfillEstado: () => ({ rodando: false }), backfillVendas: (de, ate) => b.backfillVendas(de, ate), resgatarHistorico: (p) => { estado.rodando = true; respiros = 0; (function solta(v) { if (v) st(() => solta(respiros < 2), 1); else estado.rodando = false; })(true); return b.resgatarHistorico(p); },
      mlSyncFees: async () => ({ nada: true }), varrerCancelados: async () => ({}), canarioCron: async () => {} });
    const r = await n.rotinaNoturna('cron'), et = (x) => r.etapas.find((e) => e.nome.startsWith(x));
    assert.deepStrictEqual([et('backfill dos').estado, et('resgate').estado, rodou.length, rodou[0][3], resg], ['ok', 'ok', 1, false, [[emp, true]]], emp + ': ' + JSON.stringify(r.etapas));
    assert.strictEqual(cedeu.adiado, 'a madrugada da empresa está rodando', emp); assert.deepStrictEqual([gravou, cedeu.rodando], [[], false], emp + ': a caça que cede não lê nem grava'); assert.ok(!daOutra.adiado && alheia.some((x) => x === 'GET ' + outra), emp + ': a caça de outra empresa segue');
    assert.strictEqual(NF.naMadrugadaDe(emp), false, emp + ': acabou'); const depois = await minha.cacaMagaluCron(); assert.ok(!depois.adiado && gravou.length, emp + ': na hora seguinte a caça roda');
    /* fora da madrugada, ninguém fica pendurado: responde "adiado" na hora, como antes */
    estado.rodando = true; respiros = 0; assert.strictEqual((await b.backfillVendas('2026-12-01', '2026-12-02')).desfecho, 'adiado'); assert.strictEqual((await b.resgatarHistorico({})).ok, false); assert.strictEqual(respiros, 0, emp);
    /* a madrugada de OUTRA empresa também não segura este */
    await NF.FILA.naVez(CFG(outra).nomeEmpresa, async () => { assert.strictEqual((await b.backfillVendas('2026-12-01', '2026-12-02')).desfecho, 'adiado'); }); assert.strictEqual(respiros, 0, emp);
  }
  /* a espera tem teto, para se o serviço está saindo, e a empresa também é achada pelo id */
  const f = NF.criar(), vez = (fn, q) => f.naVez(q || 'AMBTotal', fn), esp = []; const o = (x) => Object.assign({ fila: f, espera: async (ms) => { esp.push(ms); } }, x);
  assert.strictEqual(await vez(() => NF.esperarCaca('amb', () => true, o())), false); assert.deepStrictEqual([esp.length, esp[0], NF.CACA_TETO_MS], [120, 5000, 600000], '10 minutos'); esp.length = 0;
  let k = 0; assert.strictEqual(await vez(() => NF.esperarCaca('amb', () => k++ < 5, o()), 'amb'), true); assert.ok(esp.length >= 2 && esp.length < 6); esp.length = 0;
  { const antes = FUNDO.encerrando; FUNDO.encerrando = () => true; try { assert.strictEqual(await vez(() => NF.esperarCaca('amb', () => true, o())), false); assert.strictEqual(esp.length, 0, 'o serviço está saindo'); } finally { FUNDO.encerrando = antes; } }
  await vez(async () => { assert.deepStrictEqual([NF.naMadrugadaDe('amb', f), NF.naMadrugadaDe('good', f), NF.naMadrugadaDe('fora-do-contrato', f), NF.naMadrugadaDe('amb')], [true, false, false, false]); });
  /* a trava do motor de verdade continua lá: passou do teto, adia */
  assert.ok(require('fs').readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'backfill-motor.js'), 'utf8').includes("desfecho: 'adiado', msg: 'caça da Magalu gravando agora"));
  assert.ok(log.some((l) => l.includes('esperando a caça da Magalu acabar')) && log.some((l) => l.includes('fica pra próxima hora')));
  console.log = calado; console.log('✓ a caça da Magalu cede a vez à madrugada da empresa, e a madrugada espera a que já começou — nas três'); process.exit(0);
})().catch((e) => { console.log = calado; console.error(e); process.exit(1); });
