'use strict';
// 13/10 — rotinas AGENDADAS (noturna, backfill de NF...) pedem a vez ao porteiro como FUNDO; chamada da tela nao muda.
const fs = require('fs'); const os = require('os'); const path = require('path');
let falhas = 0;
const ok = (c, o) => { if (!c) falhas++; console.log((c ? 'ok  ' : 'FALHA ') + o); };
process.env.BLING_RITMO_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rap-'));
const P = require('../bling-ritmo.js')._interno;
let agora = Date.parse('2026-10-13T08:00:00Z'); P._agoraRef.fn = () => agora;
const chamadas = [];
global.fetch = async (url) => { chamadas.push(url); return { ok: true, status: 200, text: async () => '{"data":[]}', headers: { get: () => '' } }; };   // a lib usa o fetch global
const fab = require('../lib/checkout/base-funcoes.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rap2-'));
const f = (n) => path.join(tmp, n);
const mk = (conta) => fab.criar({ tag: 'T', envOperadores: 'X', envAdmin: 'Y', BLING_BASE: 'https://bling', garantirToken: async () => 'tk', PAUSA_MS: 0, sleep: async () => {},
  MANIFEST_FILE: f('m.json'), SKU_EAN_FILE: f('s.json'), LOC_FILE: f('l.json'), EAN_INDEX_FILE: f('e.json'), RESERVAS_FILE: f('r.json'), RESGATES_FILE: f('g.json'), RESERVA_TTL_MS: 1000, CONFERIDOS_FILE: f('c.json'), contaPorteiro: conta });
(async () => {
  const fnG = mk('girassol');
  await fnG.blingGet('/nfe?pagina=1');   // TELA (sem contexto de fundo)
  const est0 = P.estado('girassol');
  ok(chamadas.length === 1 && !(est0.por_servico && est0.por_servico['girassol-backup-offline.backfillnf']), '⚠️ chamada da TELA nao pede vez ao porteiro (operacao segue igual)');
  const { AsyncLocalStorage } = require('async_hooks');
  const ctx = require('../lib/checkout/contexto-fundo.js').contexto;
  await ctx.run({ fundo: true, servico: 'girassol-backup-offline.backfillNF' }, () => fnG.blingGet('/nfe?pagina=2'));
  const est = P.estado('girassol');
  ok(est.por_servico['girassol-backup-offline.backfillnf'] && est.por_servico['girassol-backup-offline.backfillnf'].permitidas === 1, '⚠️ dentro da rotina agendada a chamada PEDE A VEZ ao porteiro, com o nome da rotina');
  const fnSem = mk(null);
  await ctx.run({ fundo: true, servico: 'x.y' }, () => fnSem.blingGet('/a'));
  ok(!P.estado('girassol').por_servico['x.y'], '  checkout sem contaPorteiro: nada muda');
  // Codex #672: a FICHA vai junto — o sucesso dentro da rotina zera o degrau (antes so descia pelo tempo)
  for (let i = 0; i < 3; i++) P.aviso429('girassol', '', 'fundo', 'outro');
  agora += 400 * 1000;   // passa a pausa (o degrau continua alto)
  const deg0 = P.estado('girassol').degrau;
  await ctx.run({ fundo: true, servico: 'girassol-backup-offline.noturna' }, () => fnG.blingGet('/x'));
  ok(deg0 > 0 && P.estado('girassol').degrau === 0, '⚠️ sucesso com a ficha da permissao ZERA o degrau (' + deg0 + ' -> ' + P.estado('girassol').degrau + ')');
  // Codex #672: o signal de quem chama corta a espera pelo porteiro
  for (let i = 0; i < 3; i++) P.aviso429('girassol', '', 'fundo', 'outro');   // pausa de fundo valendo
  const ac = new AbortController(); ac.abort();
  const antes = chamadas.length;
  const rAb = await ctx.run({ fundo: true, servico: 'girassol-backup-offline.backupcache' }, () => fnG.blingGet('/y', 3, ac.signal));
  ok(rAb && rAb.erro === 'abortado' && chamadas.length === antes, '  chamada cancelada (signal) nao fica presa esperando o porteiro');
  // Codex #672: negativa EXPLICITA do porteiro por mais de 10 min (cota de fundo do dia esgotada) NAO libera a chamada
  const DN = Date.now; let falso = DN(); Date.now = () => (falso += 11 * 60 * 1000);   // o relogio da espera passa de 10 min
  for (let i = 0; i < 6; i++) P.aviso429('girassol', '', 'fundo', 'outro');
  const antes2 = chamadas.length;
  const rNeg = await ctx.run({ fundo: true, servico: 'girassol-backup-offline.backfillnf' }, () => fnG.blingGet('/z'));
  Date.now = DN;
  ok(rNeg && rNeg.status === 429 && rNeg.limite === true && chamadas.length === antes2, '⚠️ porteiro negando por 10 min: a chamada NAO sai — volta o 429 de limite real (Codex #672)');
  const ag = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'agendador.js'), 'utf8');
  ok(/const _st = \(fn, ms\) => \(st \|\| setTimeout\)\(_emFundo\(fn\), ms\);/.test(ag) && /comoFundo\(String\(empresa\) \+ '\.agendador', fn\)/.test(ag), '⚠️ o trabalho do agendador dos checkouts tambem roda como FUNDO (Codex #672)');
  // Codex #672: o signal que dispara DURANTE a pausa do porteiro corta a espera na fatia seguinte (nao nos 30 s)
  for (let i = 0; i < 6; i++) P.aviso429('girassol', '', 'fundo', 'outro');
  const ac2 = new AbortController(); let fatias = 0;
  const fnFatia = fab.criar({ tag: 'T', envOperadores: 'X', envAdmin: 'Y', BLING_BASE: 'https://bling', garantirToken: async () => 'tk', PAUSA_MS: 0,
    sleep: async () => { fatias++; if (fatias === 2) ac2.abort(); },
    MANIFEST_FILE: f('m.json'), SKU_EAN_FILE: f('s.json'), LOC_FILE: f('l.json'), EAN_INDEX_FILE: f('e.json'), RESERVAS_FILE: f('r.json'), RESGATES_FILE: f('g.json'), RESERVA_TTL_MS: 1000, CONFERIDOS_FILE: f('c.json'), contaPorteiro: 'girassol' });
  const rF = await ctx.run({ fundo: true, servico: 'girassol-backup-offline.backupcache' }, () => fnFatia.blingGet('/w', 3, ac2.signal));
  ok(rF && rF.erro === 'abortado' && fatias <= 3, '  o cancelamento no meio da pausa do porteiro e visto na fatia seguinte (' + fatias + ' fatias de 1 s)');
  const gb = fs.readFileSync(path.join(__dirname, '..', 'good-checkout-offline', 'index.js'), 'utf8');
  /* 16/11 (montarCheckout, passo 7): o bootstrap da GOOD é o agendador das três — os temporizadores dele rodam como FUNDO */
  const agS = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'agendador.js'), 'utf8');
  ok(gb.includes("const bootstrap = require('../lib/checkout/agendador').criarAgendador({") && !/function bootstrap\(/.test(gb) && /const _emFundo = \(fn\) => require\('\.\/contexto-fundo'\)\.comoFundo\(String\(empresa\) \+ '\.agendador', fn\);/.test(agS) && /const _st = \(fn, ms\) => \(st \|\| setTimeout\)\(_emFundo\(fn\), ms\);/.test(agS), '⚠️ os temporizadores do bootstrap da GOOD tambem rodam como FUNDO (Codex #672)');
  const idx = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
  ok(/emFundo\(String\(empresa\.id \|\| empresa\.nome \|\| 'mp'\) \+ '\.' \+ label, \(\) => fn\(\)\)/.test(idx), '⚠️ o agendador roda cada rotina no contexto de FUNDO');
  for (const [arq, c] of [['girassol-backup-offline/base.js', 'girassol'], ['amb-checkout-offline/base.js', 'ambtotal'], ['good-checkout-offline/base.js', 'good']]) {
    ok(new RegExp("contaPorteiro: '" + c + "'").test(fs.readFileSync(path.join(__dirname, '..', arq), 'utf8')), '  ' + arq + ' liga o porteiro na conta ' + c);
  }
  console.log('');
  console.log(falhas === 0 ? '=== TODOS OS CASOS PASSARAM' : '=== ' + falhas + ' FALHA(S)');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.log('FALHA (excecao):', e && e.stack); process.exit(1); });
