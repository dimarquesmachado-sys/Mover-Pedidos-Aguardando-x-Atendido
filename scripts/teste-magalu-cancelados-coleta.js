'use strict';
require('./_relogio-que-adianta');   /* os prazos sem ficar parado (docs/OTIMIZACAO-ACTIONS.md, etapa 8) */
/* 26/12/2026 — A COLETA DOS CANCELADOS DO MAGALU (lib/magalu-cancelados-coleta): as fichas A165, A166 e A167 da auditoria do Codex. Com a peça de produção,
   uma pasta de verdade e um Magalu de mentira:
     A165  o erro de leitura não apaga o histórico guardado; o arquivo estragado é separado, não perdido, e o ano volta a faltar;
     A166  duas coletas ao mesmo tempo na mesma empresa: nenhuma apaga o que a outra viu;
     A167  a consulta, o corpo e o login pendurados têm prazo, e uma empresa parada não segura a outra.
   (o que já existia — o ano, a lista truncada, a resposta sem a lista — está em scripts/teste-cancelados-magalu.js) */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const COL = require('../lib/magalu-cancelados-coleta'), pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'mgcol-'));
process.on('exit', () => fs.rmSync(pasta, { recursive: true, force: true }));
let fim = false; process.on('beforeExit', () => { if (!fim) { console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });
const COD = (n) => '1500000000' + String(n).padStart(6, '0'), arq = (e) => path.join(pasta, 'cancelados-' + e + '.json');
const ped = (n, o) => Object.assign({ code: COD(n), status: 'cancelled', approved_at: 'x', deliveries: [{ status: 'cancelled', seller: { name: 'loja' } }] }, o), nunca = () => new Promise(() => {});
const guarda = (e, o) => fs.writeFileSync(arq(e), JSON.stringify(Object.assign({ pedidos: { [COD(900)]: { code: COD(900), status: 'cancelled', de_antes: true } }, ok_em: '2026-01-02T03:04:05.000Z', varreu_dias: 365, ano_em: '2026-01-02T03:04:05.000Z' }, o)));
const disco = (e) => JSON.parse(fs.readFileSync(arq(e), 'utf8')), tem = (e) => Object.keys(disco(e).pedidos).map((c) => Number(c.slice(-6))).sort((a, b) => a - b);
/* responde(status, offset, n) → a lista | uma promessa | { http } */
const montar = (responde, extra) => { const m = { idas: [], tokens: [] }; let n = 0;
  m.c = COL.criar(Object.assign({ pasta: () => pasta, token: async (e) => { m.tokens.push(e); return 'tok-' + e; }, fetch: async (u, o) => { const q = new URL(u).searchParams, eu = n++; m.idas.push([o.headers.Authorization, q.get('status'), Number(q.get('_offset')), q.get('updated_at__gte'), !!o.signal]);
    const r = await responde(q.get('status'), Number(q.get('_offset')), eu, o.headers.Authorization.slice(11)); return r && r.http ? { ok: false, status: r.http, json: nunca } : { ok: true, status: 200, json: async () => (typeof r === 'function' ? r() : { results: r }) }; } }, extra)); return m; };
const cala = async (f) => { const e = console.error, l = []; console.error = (x) => l.push(String(x)); try { await f(); } finally { console.error = e; } return l; };

(async () => {
  /* ═══ A165 ═══ */
  let m = montar(() => [ped(1)]);
  { const de = fs.readFileSync; guarda('amb'); const antes = de(arq('amb'), 'utf8');
    fs.readFileSync = (p, ...x) => { if (p === arq('amb')) { const e = new Error('EIO: i/o error, read'); e.code = 'EIO'; throw e; } return de(p, ...x); };
    let r; try { r = await m.c.coletar('amb', 120, 'loja'); assert.deepStrictEqual([m.c.faltaOAno('amb'), m.c.ler('amb').estado], [true, 'sem_leitura']); } finally { fs.readFileSync = de; }
    assert.deepStrictEqual([r.ok, r.empresa, r.dias, r.vistos, r.guardados, m.idas.length], [false, 'amb', 120, 0, null, 0]); assert.ok(/não consegui ler os cancelados já guardados \(EIO\): não mexi neles/.test(r.erro), r.erro);
    assert.strictEqual(fs.readFileSync(arq('amb'), 'utf8'), antes, 'o histórico fica como estava');
    r = await m.c.coletar('amb', 120, 'loja'); assert.deepStrictEqual([r.ok, r.novos, r.guardados, tem('amb')], [true, 1, 2, [1, 900]], 'o disco voltou: soma ao que já havia'); assert.strictEqual(m.c.faltaOAno('amb'), false); }
  for (const lixo of ['{"pedidos":{"15', '[]', 'null', '{"pedidos":[]}', '{}', '']) { fs.writeFileSync(arq('good'), lixo); let r; const l = await cala(async () => { r = await m.c.coletar('good', 120, 'loja'); });
    const lado = fs.readdirSync(pasta).filter((f) => f.startsWith('cancelados-good.json.ilegivel-')); assert.deepStrictEqual([r.ok, tem('good'), lado.length, l.length], [true, [1], 1, 1], lixo); assert.strictEqual(fs.readFileSync(path.join(pasta, lado[0]), 'utf8'), lixo, 'o estragado fica guardado'); fs.unlinkSync(path.join(pasta, lado[0]));
    assert.strictEqual(m.c.faltaOAno('good'), true, 'sem a marca do ano, a coleta de amanhã refaz o ano'); fs.writeFileSync(arq('good'), '{'); assert.strictEqual(m.c.faltaOAno('good'), true); }
  { const de = fs.renameSync; fs.writeFileSync(arq('good'), '{'); fs.renameSync = () => { throw new Error('EROFS'); }; m.idas.length = 0; let r; try { r = await m.c.coletar('good', 120, 'loja'); } finally { fs.renameSync = de; } assert.deepStrictEqual([r.ok, m.idas.length, fs.readFileSync(arq('good'), 'utf8')], [false, 0, '{'], 'não separou: não mexe'); fs.unlinkSync(arq('good')); }
  { fs.unlinkSync(arq('amb')); const r = await m.c.coletar('amb', 120, 'loja'); assert.deepStrictEqual([r.ok, tem('amb'), m.c.faltaOAno('amb')], [true, [1], true], 'a 1ª vez, sem arquivo'); }

  /* ═══ A166 ═══ a 1ª demora; a 2ª, pedida no meio, espera e soma */
  { guarda('girassol'); let solta; const trava = new Promise((s) => { solta = s; }), marcas = [];
    m = montar(async (st, off, n) => { marcas.push(n); if (n === 0) { await trava; return [ped(1)]; } return n === 1 ? [] : [ped(2)]; });
    const a = m.c.coletar('girassol', 365, 'loja'), b = m.c.coletar('girassol', 120, 'loja'); await new Promise((s) => setImmediate(s)); assert.deepStrictEqual(marcas, [0], 'a 2ª não começou');
    const c = montar(() => [ped(5)]); /* outra empresa, mesma peça: não espera */ let outra = null; m.c.coletar('amb', 120, 'loja').then((r) => { outra = r; }); await new Promise((s) => setTimeout(s, 600)); assert.ok(outra && outra.ok, 'a fila é de cada empresa'); assert.ok(c);
    solta(); const [ra, rb] = await Promise.all([a, b]); assert.deepStrictEqual([ra.ok, rb.ok, tem('girassol'), disco('girassol').varreu_dias], [true, true, [1, 2, 900], 120], 'as duas somam, e o histórico fica'); assert.ok(disco('girassol').ano_em > '2026-06', 'o ano que a 1ª fechou não se perde na 2ª'); }
  { let n = 0; m = montar(() => { if (n++ === 0) throw new Error('caiu'); return [ped(3)]; }); const r = await Promise.all([m.c.coletar('girassol', 120, 'loja'), m.c.coletar('girassol', 120, 'loja')]); assert.deepStrictEqual(r.map((x) => x.ok), [false, true], 'a que falhou não trava a seguinte'); }
  { let n = 0; m = montar(() => [ped(4)], { token: async () => { if (n++ === 0) throw new Error('empresa não conectada'); return 'tok-x'; } }); const r = await Promise.allSettled([m.c.coletar('girassol', 120, 'loja'), m.c.coletar('girassol', 120, 'loja')]); assert.deepStrictEqual(r.map((x) => x.status), ['rejected', 'fulfilled'], 'a que não conseguiu nem o login também não trava'); }
  { const at = require('../lib/escrita-atomica'), de = at.gravarAtomico; at.gravarAtomico = () => { throw new Error('ENOSPC'); }; m = montar(() => [ped(6)]); let r; try { r = await m.c.coletar('girassol', 120, 'loja'); } finally { at.gravarAtomico = de; } assert.ok(!r.ok && /não deu pra gravar o cache: ENOSPC/.test(r.erro)); assert.ok(!tem('girassol').includes(6)); }

  /* ═══ A167 ═══ */
  const cheia = (de) => Array.from({ length: 50 }, (_, i) => ped(de + i));
  for (const [rot, resp, diz] of [['a consulta', () => nunca(), /não respondeu em 30 s/], ['o corpo', () => () => nunca(), /não respondeu em 30 s/]]) { guarda('girassol'); let vez = 0; m = montar((st, off) => (vez++ === 0 ? cheia(100) : resp(st, off))); const t = Date.now(), r = await m.c.coletar('girassol', 120, 'loja'), levou = Date.now() - t;
    assert.ok(r.ok === false && diz.test(r.erro) && levou >= 30000 && levou < 40000, rot + ': ' + JSON.stringify([r, levou])); assert.deepStrictEqual([r.vistos, r.guardados, disco('girassol').ok_em], [50, 51, '2026-01-02T03:04:05.000Z'], rot + ': guarda o que viu, e a última boa continua sendo a de antes'); assert.ok(m.idas.every((x) => x[4]), 'o pedido leva o sinal que o desliga'); }
  { let preso = true; m = montar(() => [ped(1)], { token: async () => (preso ? nunca() : 'tok-x') }); await assert.rejects(m.c.coletar('girassol', 120, 'loja'), /o login do Magalu não respondeu em 30 s/); preso = false; assert.ok((await m.c.coletar('girassol', 120, 'loja')).ok, 'o login pendurado não trava a próxima'); }
  { guarda('girassol'); let vez = 0; m = montar((st, off) => new Promise((s) => setTimeout(() => s(cheia(off + 100 * ++vez)), 29000))); const t = Date.now(), r = await m.c.coletar('girassol', 365, 'loja'), min = (Date.now() - t) / 60000; assert.ok(r.ok === false && /passou de 10 min e parou na página \d+/.test(r.erro) && min >= 10 && min < 11, JSON.stringify([r, min])); assert.ok(r.guardados > 500 && disco('girassol').ano_em === '2026-01-02T03:04:05.000Z', 'guarda o que viu, sem dizer que fez o ano'); }

  /* ═══ o que ela pede e o que devolve ═══ */
  fs.unlinkSync(arq('amb')); m = montar((st, off) => (st === 'cancelled' ? (off === 0 ? cheia(1) : [ped(60), ped(61, { deliveries: [{ status: 'cancelled', seller: { name: 'OUTRA' } }] }), ped(62, { status: 'delivered', deliveries: [{ status: 'delivered' }] }), null]) : []));
  let r = await m.c.coletar('amb', 30, ' LOJA '); assert.deepStrictEqual([r.ok, r.dias, r.paginas, r.vistos, r.novos, r.de_outra_loja, r.truncou, r.guardados, r.erro], [true, 30, 2, 54, 51, 1, false, 51, null]);
  assert.deepStrictEqual(m.idas.map((x) => x.slice(0, 3)), [['Bearer tok-amb', 'cancelled', 0], ['Bearer tok-amb', 'cancelled', 50], ['Bearer tok-amb', 'canceled', 0]]); assert.ok(Math.abs((Date.now() - Date.parse(m.idas[0][3])) / 864e5 - 30) < 0.1);
  m = montar(() => ({ http: 422 })); r = await m.c.coletar('amb', 120, 'loja'); assert.ok(!r.ok && /recusou a consulta nos dois status/.test(r.erro)); m = montar(() => ({ http: 503 })); r = await m.c.coletar('amb', 120, 'loja'); assert.deepStrictEqual([r.ok, r.erro, m.idas.length], [false, 'HTTP 503', 1]);

  /* a rota que mostra os cancelados: o arquivo que não abre não é "nenhum cancelado" */
  { process.env.MAGALU_DATA_DIR = pasta; process.env.MAGALU_NF_DIR = path.join(pasta, 'nf'); const mag = require('../magalu-oauth'); const pede = async () => { let o; await mag.tratar({ method: 'GET', headers: {}, on() {} }, { setHeader() {}, writeHead() {}, end(b) { o = JSON.parse(b); } }, new URL('http://x/magalu/cancelados?empresa=amb')); return o; };
    r = await pede(); assert.deepStrictEqual([r.ok, r.guardados], [true, 51]); fs.writeFileSync(arq('amb'), '{'); r = await pede(); assert.ok(r.ok === false && /não é "nenhum cancelado"/.test(r.erro)); fs.unlinkSync(arq('amb')); r = await pede(); assert.deepStrictEqual([r.ok, r.guardados, r.coleta_ok_em], [true, 0, null]);
    await assert.rejects(mag.coletarCancelados('xyz', 1), /empresa inválida/);
    /* o vendedor é o mesmo em toda porta: sem dizer nenhum (a noturna, a rota manual), vale o da empresa */
    const F = global.fetch; try { for (const [e, nome] of [['girassol', 'magazinegirassol'], ['good', 'goodimport-magazine'], ['amb', 'ambtotal']]) { fs.rmSync(arq(e), { force: true }); fs.writeFileSync(path.join(pasta, e + '.json'), JSON.stringify({ refresh_token: 'r', access_token: 'a', access_exp: Date.now() + 36e5 }));
      const de = (n, quem) => ped(n, { deliveries: [{ status: 'cancelled', seller: { name: quem } }] }); global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ results: [de(1, nome), de(2, 'de-outro')] }) });
      r = await mag.coletarCancelados(e, 120); assert.deepStrictEqual([r.ok, tem(e), r.de_outra_loja], [true, [1], 2], e); r = await mag.coletarCancelados(e, 120, { seller: 'de-outro' }); assert.deepStrictEqual(tem(e), [1, 2], e + ': o vendedor dito na rota vale'); } } finally { global.fetch = F; } }
  { let fora = 3; const roda = () => require('../lib/coletas-diarias').rodar({ empresas: ['amb'], magalu: () => ({ coletarCancelados: async () => ({ ok: true, vistos: 9, de_outra_loja: fora }) }), sellerMagalu: () => 'x', dias: 120 }); assert.strictEqual((await roda()).empresas.amb.magalu, '9 visto(s), 3 de outra loja'); fora = 0; assert.strictEqual((await roda()).empresas.amb.magalu, '9 visto(s)'); }
  fim = true; console.log('ok — cancelados do Magalu: o erro de leitura não apaga o histórico, duas coletas juntas somam, e a consulta pendurada tem prazo'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e)); process.exit(1); });
