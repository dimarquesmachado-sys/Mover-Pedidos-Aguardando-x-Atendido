'use strict';
/* A MADRUGADA DE UMA EMPRESA DE CADA VEZ, E A QUE O REINÍCIO CORTOU CONTINUA (27/12/2026 — lib/checkout/noturna-fila e noturna-empresa), com o código de produção.
   O log de 27/12, 04:02:37: "JavaScript heap out of memory", com as três no passo mais pesado. A: a fila · B: quando continuar · C: a segunda espera · D: a cortada continua de onde
   parou · E: a que não começou, o erro solto · F: as três montadas usam a mesma fila, e o serviço chama a retomada */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const NF = require('../lib/checkout/noturna-fila'), NE = require('../lib/checkout/noturna-empresa');
const vez = () => new Promise((r) => setImmediate(r)), voltas = async (n) => { for (let i = 0; i < n; i++) await vez(); };
process.exitCode = 1;   /* promessa que não volta termina o processo calada: só o fim do teste diz que deu certo */
let respiros = 0; const st = global.setTimeout; global.setTimeout = (f, ms, ...a) => { const r = ms > 1000 && ms < 60000; if (r) respiros++; return st(f, r ? 0 : ms, ...a); };   /* os respiros entre as etapas */
process.env.ADMIN_KEY = 'adm-teste-de-madrugada';
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nf-')); dirs.push(d); return d; };
process.env.TIKTOK_CACHE_DIR = pasta();   /* 29/12: sem a conexão do TikTok que outro teste tenha deixado em /data: a etapa dos pagamentos não vai à rede */
const preso = () => { let solta; const p = new Promise((r) => { solta = r; }); return { p, solta }; };
const logo = (p) => Promise.race([p, new Promise((r) => st(() => r('não veio'), 1500))]);
/* 27/12/2026 é domingo; a hora é a de São Paulo */
const sp = (hhmm, dia) => Date.parse((dia || '2026-12-27') + 'T' + hhmm + ':00-03:00');

(async () => {
  /* ═══ A ═══ */
  { const f = NF.criar(), a = preso(), ordem = []; const p1 = f.naVez('girassol', async () => { ordem.push('g'); await a.p; ordem.push('g fim'); return 1; }), p2 = f.naVez('amb', async () => { ordem.push('a'); throw new Error('quebrou'); }), p3 = f.naVez('good', () => { ordem.push('go'); return 3; });
    p2.catch(() => {}); await voltas(5); assert.deepStrictEqual([ordem.slice(), f.quemEsta(), f.esperando()], [['g'], 'girassol', ['amb', 'good']]);
    a.solta(); assert.strictEqual(await p1, 1); await assert.rejects(p2, /quebrou/); assert.strictEqual(await logo(p3), 3, 'a que deu erro segurou as outras'); await voltas(3); assert.deepStrictEqual([ordem, f.quemEsta(), f.esperando()], [['g', 'g fim', 'a', 'go'], null, []], 'uma de cada vez, na ordem; a que deu erro não segura as outras'); }
  { let toca; const relogios = [], f = NF.criar({ tetoMs: 5, relogio: (fn) => { relogios.push(fn); return null; } }), a = preso(), foi = []; const p1 = f.naVez('girassol', () => a.p); f.naVez('amb', () => { foi.push('amb'); return preso().p; }); f.naVez('good', () => { foi.push('good'); });
    await voltas(3); assert.deepStrictEqual(foi, []); toca = relogios[0]; toca(); await voltas(3); assert.deepStrictEqual([foi, f.quemEsta()], [['amb'], 'amb'], 'a que travou não segura as outras pra sempre');
    a.solta(); await p1; await voltas(3); assert.deepStrictEqual([foi, f.quemEsta()], [['amb'], 'amb'], 'a travada que acaba depois não tira a vez de quem está rodando'); }

  /* cada uma segue com o nome dela (o contexto de fundo), mesmo chamada de dentro da que acabou; e o serviço que está saindo não começa outra */
  { const FU = require('../lib/checkout/contexto-fundo'), f = NF.criar(), a = preso(), nomes = [], anota = () => nomes.push((FU.contexto.getStore() || {}).servico); const p1 = FU.emFundo('girassol.noturna', () => f.naVez('girassol', async () => { await a.p; anota(); })), p2 = FU.emFundo('amb.noturna', () => f.naVez('amb', async () => { await vez(); anota(); })); await voltas(3); a.solta(); await p1; await p2; assert.deepStrictEqual(nomes, ['girassol.noturna', 'amb.noturna']); }
  { let saindo = false; const f = NF.criar({ encerrando: () => saindo }), a = preso(), foi = []; const p1 = f.naVez('girassol', () => a.p); f.naVez('amb', () => foi.push('amb')); await voltas(3); saindo = true; a.solta(); await p1; await voltas(5); assert.deepStrictEqual([foi, f.esperando()], [[], ['amb']]); }

  /* ═══ B ═══ */
  const p = (u, agora, h) => NF.pendente(u, h === undefined ? '03:45' : h, agora), u = (ini, x) => Object.assign({ inicio: new Date(ini).toISOString(), etapas: [] }, x), cort = { interrompida: true };
  assert.deepStrictEqual([p(u(sp('03:45'), cort), sp('04:08')), p(u(sp('03:45'), cort), sp('05:44')), p(u(sp('03:45'), cort), sp('05:45')), p(u(sp('03:45'), cort), sp('14:00')), p(u(sp('03:45')), sp('04:08')), p(u(sp('03:45'), { interrompida: true, retomadas: 2 }), sp('04:08')), p(u(sp('03:45'), { interrompida: true, retomadas: 3 }), sp('04:08'))],
    ['retomada', 'retomada', null, null, null, 'retomada', null], 'cortada nesta noite, só de madrugada, e no máximo 3 vezes');
  assert.deepStrictEqual([p(u(sp('03:45', '2026-12-26')), sp('03:50')), p(u(sp('03:45', '2026-12-26'), cort), sp('03:50')), p(u(sp('03:45', '2026-12-26'), cort), sp('03:44')), p(u(sp('15:00', '2026-12-26')), sp('04:00')), p(u(sp('01:10')), sp('04:00')), p(null, sp('04:00')), p({ etapas: [] }, sp('04:00')), p(u(sp('03:45', '2026-12-26')), sp('04:00'), 'cron 1 2 3'), p(u(sp('03:45', '2026-12-26')), sp('04:00'), null)],
    ['perdida', 'perdida', null, 'perdida', 'perdida', null, null, null, null], 'a de hoje que não começou; sem madrugada guardada, ou sem horário, não se inventa');

  /* ═══ C e D ═══ */
  const monta = (emp, dir, x) => { const o = x || {}, log = o.log || [];
    const n = NE.criarNoturna({ empresa: emp, prefixo: '/' + emp, cacheDir: dir, madrugada: o.cron || '45 3 * * *', fila: o.fila, agora: o.agora || (() => sp('04:00')), VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false, json: (r, c, b) => { r.c = c; r.b = b; },
      mlBillingSync: async () => { log.push('billing'); return { linhas: 1 }; }, backfillEstado: () => ({ rodando: false }), backfillVendas: async () => { log.push('backfill'); if (o.noBackfill) await o.noBackfill(); return { ok: true }; },
      mlSyncFees: async () => { log.push('pesca'); return { nada: true }; }, varrerCancelados: async () => { log.push('cancelados'); return {}; }, canarioCron: async () => { log.push('integrações'); } });
    n.status = async () => { const r = {}; await n.rotas({ method: 'GET', headers: { 'x-admin-key': process.env.ADMIN_KEY } }, r, new URL('http://x/' + emp + '/noturna-status')); return r.b; }; n.log = log; return n; };
  { const fila = NF.criar(), a = preso(), g = monta('girassol', pasta(), { fila, noBackfill: () => a.p }), dA = pasta(), am = monta('amb', dA, { fila });
    const pg = g.rotinaNoturna('cron'); await voltas(30); const pa = am.rotinaNoturna('cron'); await voltas(30);
    { const s = await am.status(); assert.deepStrictEqual([s.rodando, s.etapas.length, s.resumo, am.log.length], [true, 0, 'esperando a madrugada de girassol terminar', 0], 'a segunda espera, e a tela diz por quê'); }
    { const r = await am.rotinaNoturna('cron'); assert.strictEqual(r.rodando, true); assert.deepStrictEqual(fila.esperando(), ['amb'], 'o segundo disparo não entra de novo na fila'); }
    /* o serviço que cai com ela esperando: volta do começo */
    { const arq = path.join(dA, '_noturna_ultima.json'), j = JSON.parse(fs.readFileSync(arq, 'utf8')), d2 = pasta(); j.inicio = new Date(sp('03:45')).toISOString(); fs.writeFileSync(path.join(d2, '_noturna_ultima.json'), JSON.stringify(j)); const n2 = monta('amb', d2); assert.strictEqual(n2.retomar(sp('04:08')), 'retomada'); for (let i = 0; i < 5000 && (await n2.status()).rodando; i++) await new Promise((r) => st(r, 2)); assert.deepStrictEqual([n2.log[0], n2.log.includes('integrações'), (await n2.status()).cortes], ['billing', true, {}]); }
    a.solta(); await pg; for (let i = 0; i < 400 && !am.log.length; i++) await vez(); assert.deepStrictEqual([(await am.status()).rodando, (await am.status()).resumo], [true, ''], 'começou: não diz mais que espera'); const ra = await pa; assert.ok(ra.rodando === false && am.log.includes('integrações') && !/esperando/.test(ra.resumo), JSON.stringify(ra.resumo)); assert.strictEqual(fila.quemEsta(), null); }

  const cortar = async (dir, x, minuto) => { const n = monta('good', dir, x); if (x.disparo) n.rotinaNoturna('cron'); else assert.strictEqual(n.retomar(minuto), 'retomada'); for (let i = 0; i < 400 && !n.log.includes(x.ate); i++) await new Promise((r) => st(r, 2)); await voltas(5); return n; };
  { const dir = pasta(), arq = path.join(dir, '_noturna_ultima.json'), le = () => JSON.parse(fs.readFileSync(arq, 'utf8')), nunca = () => new Promise(() => {}); let fundoDe = null;
    const n1 = await cortar(dir, { disparo: true, ate: 'backfill', noBackfill: nunca }); assert.deepStrictEqual(n1.log, ['billing', 'backfill']);
    { const j = le(); j.inicio = new Date(sp('03:45')).toISOString(); fs.writeFileSync(arq, JSON.stringify(j)); assert.strictEqual(j.rodando, true); }
    /* o serviço que está saindo não começa a retomada, e nada muda no que está guardado */
    { const FU = require('../lib/checkout/contexto-fundo'), emF = FU.emFundo, antes = fs.readFileSync(arq, 'utf8'), s = monta('good', dir); FU.emFundo = () => ({ ok: false, adiado: true }); try { assert.strictEqual(s.retomar(sp('04:08')), null); } finally { FU.emFundo = emF; } assert.deepStrictEqual([fs.readFileSync(arq, 'utf8'), (await s.status()).interrompida], [antes, true]); }
    /* fora da hora, e antes de alguém chamar, só está interrompida */
    { const s = monta('good', dir); assert.strictEqual(s.retomar(sp('09:00')), null); assert.ok((await s.status()).interrompida); }
    respiros = 0; const n2 = await cortar(dir, { ate: 'backfill', noBackfill: () => { fundoDe = (require('../lib/checkout/contexto-fundo').contexto.getStore() || {}).servico; return nunca(); } }, sp('04:08')); assert.strictEqual(fundoDe, 'good.noturna', 'rotina de fundo, com o nome dela'); assert.strictEqual(respiros, 0, 'as que já rodaram não esperam nem o respiro entre elas'); assert.deepStrictEqual(n2.log, ['backfill'], 'o que já tinha rodado não roda de novo; a cortada tenta mais uma vez');
    { const s = await n2.status(); assert.deepStrictEqual([s.rodando, s.retomadas, s.cortes, s.inicio], [true, 1, { 'backfill dos últimos 3 dias': 1 }, new Date(sp('03:45')).toISOString()]); assert.ok(/continuando de onde parou/.test(s.resumo) && /backfill dos últimos 3 dias/.test(s.resumo)); assert.strictEqual(n2.retomar(sp('04:09')), null, 'já está rodando'); }
    /* caiu de novo na mesma etapa: ela é deixada pra próxima noite, e o resto roda */
    const n3 = monta('good', dir); assert.strictEqual(n3.retomar(sp('04:20')), 'retomada'); for (let i = 0; i < 400 && (await n3.status()).rodando; i++) await new Promise((r) => st(r, 2));
    const s = await n3.status(), bf = s.etapas.filter((e) => /backfill/.test(e.nome)); assert.ok(!n3.log.includes('backfill') && !n3.log.includes('billing') && n3.log.includes('integrações'), n3.log.join());
    assert.deepStrictEqual([bf.length, bf[0].estado, /caiu 2 vezes/.test(bf[0].detalhe), s.retomadas, s.etapas.filter((e) => /^billing/.test(e.nome)).length], [1, 'erro', true, 2, 1]); assert.ok(/com erro: .*backfill dos últimos 3 dias/.test(s.resumo) && s.fim, s.resumo);
    assert.strictEqual(monta('good', dir).retomar(sp('04:40')), null, 'terminou: não há o que retomar');
    /* a noite seguinte começa limpa, também no mesmo processo que retomou */
    n3.log.length = 0; await n3.rotinaNoturna('cron'); assert.deepStrictEqual(n3.log.slice(0, 2), ['billing', 'backfill']);
    const n4 = monta('good', dir), r4 = await n4.rotinaNoturna('cron'); assert.deepStrictEqual([n4.log.slice(0, 2), r4.cortes, r4.retomadas], [['billing', 'backfill'], undefined, undefined]); }

  /* (Codex #2163) a vez que chega com a operação começando: a noite normal e a retomada não começam; a do admin, sim; e quem não esperou não é barrado */
  assert.deepStrictEqual(['05:44', '05:45', '12:00', '18:04', '18:05', '23:50', '00:10'].map((h) => NF.naOperacao(sp(h))), [false, true, true, true, false, false, false]);
  for (const [disparo, hora, espera, roda] of [['cron', '05:50', true, false], ['cron', '05:40', true, true], ['manual', '05:50', true, true], ['cron', '05:50', false, true]]) {
    const fila = NF.criar(), a = preso(), n = monta('amb', pasta(), { fila, agora: () => sp(hora) }), p0 = espera ? fila.naVez('Magazine Girassol', () => a.p) : null; await voltas(2); const pn = n.rotinaNoturna(disparo); await voltas(3); a.solta(); await p0; const r = await pn;
    assert.deepStrictEqual([n.log.includes('billing'), r.rodando, /^⚠️ não rodou — a vez dela chegou depois das 5h45/.test(r.resumo), !!r.interrompida], [roda, false, !roda, false], disparo + ' ' + hora); assert.strictEqual(fila.quemEsta(), null);
  }
  { const dir = pasta(), arq = path.join(dir, '_noturna_ultima.json'); fs.writeFileSync(arq, JSON.stringify({ rodando: true, inicio: new Date(sp('03:45')).toISOString(), disparo: 'manual', etapas: [{ nome: 'billing do ML', estado: 'ok', detalhe: '1', ms: 1 }, { nome: 'backfill dos últimos 3 dias', estado: 'rodando', detalhe: '', ms: 0 }] }));
    const fila = NF.criar(), a = preso(), n = monta('amb', dir, { fila, agora: () => sp('05:46') }), p0 = fila.naVez('Magazine Girassol', () => a.p); await voltas(2); assert.strictEqual(n.retomar(sp('05:00')), 'retomada'); a.solta(); await p0; for (let i = 0; i < 50 && (await n.status()).rodando; i++) await vez(); const s = await n.status(), g = JSON.parse(fs.readFileSync(arq, 'utf8'));
    assert.deepStrictEqual([n.log.length, s.rodando, s.interrompida, s.etapas.map((e) => e.nome), g.rodando, g.interrompida], [0, false, true, ['billing do ML'], false, true]); assert.ok(/interrompida pelo reinício do serviço — a vez dela chegou depois das 5h45/.test(s.resumo)); assert.strictEqual(monta('amb', dir).retomar(sp('05:50')), null); }

  /* ═══ E ═══ */
  { const dir = pasta(), n = monta('amb', dir, { noBackfill: () => new Promise(() => {}) }); n.rotinaNoturna('manual'); await voltas(10); const arq = path.join(dir, '_noturna_ultima.json'); assert.ok(JSON.parse(fs.readFileSync(arq, 'utf8')).rodando); const amanha = Date.parse(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10) + 'T04:00:00-03:00'); assert.strictEqual(n.retomar(amanha), null, 'com uma rodando, nada começa'); }
  { const dir = pasta(); fs.writeFileSync(path.join(dir, '_noturna_ultima.json'), JSON.stringify({ rodando: false, inicio: new Date(sp('03:45', '2026-12-26')).toISOString(), etapas: [] })); const n = monta('amb', dir); assert.strictEqual(n.retomar(sp('03:52')), 'perdida'); for (let i = 0; i < 400 && (await n.status()).rodando; i++) await new Promise((r) => st(r, 2));
    const s = await n.status(); assert.ok(n.log[0] === 'billing' && s.disparo === 'o horário passou com o serviço reiniciando' && !s.retomadas); }
  { /* erro fora das etapas (o plano do resgate): a próxima noite não pode achar que esta ainda roda */
    const n = NE.criarNoturna({ empresa: 'amb', prefixo: '/amb', VERSAO: 'v', mlBillingSync: async () => ({ linhas: 1 }), backfillVendas: async () => ({ ok: true }), get resgatarHistorico() { return async () => ({}); }, validarSessao: () => null, ehAdmin: () => false, json: () => {} });
    const RG = require('../lib/checkout/backfill-resgate'), antes = RG.planoDaNoturna; RG.planoDaNoturna = () => { throw new Error('plano quebrado'); }; try { await assert.rejects(n.rotinaNoturna('cron'), /plano quebrado/); } finally { RG.planoDaNoturna = antes; }
    const r = await n.rotinaNoturna('cron'); assert.ok(r.fim && r.rodando === false && !/parou no meio/.test(r.resumo)); }

  /* ═══ F ═══ */
  { NF._limpar(); const pecas = require('./_fonte-noturna').pecasFalsas, dG = pasta(), ns = ['good', 'girassol', 'amb'].map((e) => NE.criar({ empresa: e, pecas: Object.assign(pecas({}), e === 'girassol' ? {} : {}) }));
    assert.ok(ns.every((n) => n.contexto.fila === NF.FILA && typeof n.retomar === 'function' && /^0[34]:\d\d$/.test(n.horario)), 'as três na mesma fila'); void dG;
    const viu = []; for (const n of ns) n.retomar = (agora) => { viu.push([n.empresa, agora]); if (n.empresa === 'girassol') throw new Error('x'); return n.empresa === 'good' ? 'retomada' : null; };
    assert.deepStrictEqual([NF.depoisDoBoot(77), viu.map((x) => x[0]), viu[0][1]], [{ girassol: null, amb: null, good: 'retomada' }, ['girassol', 'amb', 'good'], 77], 'na ordem do horário, e o erro de uma não cala as outras'); NF._limpar(); }
  assert.ok(/agendas\.depoisDe\('madrugada\.retomada', 5 \* 60000, _retomarNoturnas, \{ unref: true \}\); agendas\.aCada\('madrugada\.retomada', 10 \* 60000, _retomarNoturnas, \{ unref: true \}\);/.test(fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8')), 'o serviço chama a retomada depois de subir');
  dirs.forEach((x) => fs.rmSync(x, { recursive: true, force: true }));
  console.log('✓ a madrugada roda uma empresa de cada vez, e a que o reinício cortou continua de onde parou'); process.exit(0);
})().catch((e) => { console.error('✗ FALHOU:', e && e.stack || e); process.exit(1); });
