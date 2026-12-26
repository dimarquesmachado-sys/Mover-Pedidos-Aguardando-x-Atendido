'use strict';
/* 26/12/2026 — o relógio que adianta (scripts/_relogio-que-adianta.js) pula a espera SEM mudar o que o teste vê: a ordem dos prazos, a hora
   que passou, o que foi cancelado; e não pula nada com alguma coisa de verdade em andamento. Se ele mentir, 59 testes mentem junto. */
const assert = require('assert'), fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process'), util = require('util');
const real = { st: setTimeout, agora: Date.now, Date };
const R = require('./_relogio-que-adianta');
if (!R.ligado) { assert.ok(setTimeout === real.st && Date === real.Date); console.log('ok — RELOGIO_DE_VERDADE=1: nada foi trocado'); process.exit(0); }
const t0 = real.agora.call(real.Date), passou = () => real.agora.call(real.Date) - t0;
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
real.st(() => { console.error('FALHOU: 30 s de verdade e o teste não acabou — a hora parou de adiantar'); process.exit(1); }, 30000).unref();
let fim = false; process.on('exit', (c) => { if (!fim && !c) { console.error('FALHOU: o teste não chegou ao fim (uma espera se perdeu)'); process.exitCode = 1; } });
(async () => {
  /* a hora pula, e quem esperou vê o tempo passar, no Date.now e no new Date() */
  { const a = Date.now(), d = new Date(); await espera(3600000); const g = Date.now() - a;
    assert.ok(g >= 3600000 && g < 3601000, 'esperou uma hora e viu ' + g + ' ms'); assert.ok(new Date() - d >= 3600000); assert.ok(R.adiantado() >= 3599000); assert.ok(passou() < 2000, 'uma hora levou ' + passou() + ' ms de verdade'); }
  /* a ordem é a dos prazos; no empate, a de quem pediu primeiro; prazo inválido é 1 ms, como no Node */
  { const o = []; setTimeout(() => o.push('c'), 300); setTimeout(() => o.push('a'), 100); setTimeout(() => o.push('b'), 200); setTimeout(() => o.push('b2'), 200); setTimeout(() => o.push('0'), 'x'); setTimeout((x, y) => o.push(x + y), 250, 'b', 3); await espera(400);
    assert.deepStrictEqual(o, ['0', 'a', 'b', 'b2', 'b3', 'c']); }
  /* o prazo que vence antes ganha do trabalho que demora, e perde do que é mais rápido */
  assert.strictEqual(await Promise.race([espera(500).then(() => 'trabalho'), espera(400).then(() => 'prazo')]), 'prazo');
  assert.strictEqual(await Promise.race([espera(300).then(() => 'trabalho'), espera(400).then(() => 'prazo')]), 'trabalho');
  /* cancelar, repetir, refresh, hasRef, e cancelar um timer de verdade */
  { let n = 0, x = 0; const h = setTimeout(() => x++, 50); clearTimeout(h); clearTimeout(undefined); const i = setInterval(() => { if (++n === 3) clearInterval(i); }, 1000); const a = Date.now(); await espera(10000); assert.deepStrictEqual([x, n], [0, 3]); assert.ok(Date.now() - a >= 10000);
    let v = 0; const r = setTimeout(() => { v = Date.now(); }, 100); const b = Date.now(); await espera(80); r.refresh(); await espera(200); assert.ok(v - b >= 180, 'o refresh recomeça a contagem: ' + (v - b)); assert.strictEqual(r.hasRef(), true);
    let y = 0; const q = real.st(() => y++, 5); clearTimeout(q); await new Promise((ok) => real.st(ok, 25)); assert.strictEqual(y, 0, 'o timer de verdade também se cancela'); }
  assert.strictEqual(await util.promisify(setTimeout)(5000, 'v'), 'v');
  assert.throws(() => setTimeout('x', 1), TypeError);
  /* passos imediatos na fila: a hora não pula na frente deles */
  { let venceu = false; const h = setTimeout(() => { venceu = true; }, 60000); for (let i = 0; i < 300; i++) await new Promise((ok) => setImmediate(ok)); assert.strictEqual(venceu, false, 'a hora pulou com trabalho na fila'); clearTimeout(h); }
  /* arquivo, rede e outro processo em andamento: o prazo longo não vence antes da resposta de verdade */
  { const ganha = async (p, nome) => { let h; const r = await Promise.race([p.then(() => 'resposta'), new Promise((ok) => { h = setTimeout(() => ok('prazo'), 20000); })]); clearTimeout(h); assert.strictEqual(r, 'resposta', nome + ': o prazo adiantou na frente da resposta de verdade'); };
    await ganha((async () => { for (let i = 0; i < 60; i++) await fs.promises.readFile(__filename); })(), 'arquivo');
    const s = http.createServer((q, r) => real.st(() => r.end('oi'), 120)); await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
    await ganha(new Promise((ok, no) => http.get({ port: s.address().port, host: '127.0.0.1', agent: false }, (r) => { r.resume(); r.on('end', ok); }).on('error', no)), 'rede');
    await new Promise((ok) => s.close(ok));
    await ganha(new Promise((ok) => cp.execFile(process.execPath, ['-e', 'setTimeout(()=>{},150)'], ok)), 'outro processo');
    /* e depois de esperar algo de verdade ele volta a adiantar */
    const a = passou(); await espera(600000); assert.ok(passou() - a < 1000, 'depois de uma resposta de verdade a hora voltou a andar devagar'); }
  /* unref: não faz a hora pular, nem segura o processo; com outro timer segurando, dispara na vez dele */
  { const r = cp.spawnSync(process.execPath, ['-e', "require(" + JSON.stringify(path.join(__dirname, '_relogio-que-adianta.js')) + "); setTimeout(() => console.log('NAO'), 5000).unref(); console.log('fim');"], { encoding: 'utf8', timeout: 4000 });
    assert.deepStrictEqual([r.status, r.stdout], [0, 'fim\n'], 'o timer com unref segurou o processo ou fez a hora pular');
    let u = 0; setTimeout(() => u++, 1000).unref(); await espera(2000); assert.strictEqual(u, 1); }
  /* o Date continua um Date */
  { const d = new Date(2026, 11, 26); assert.ok(d instanceof Date && fs.statSync(__filename).mtime instanceof Date && new real.Date() instanceof Date); assert.strictEqual(new Date(5).getTime(), 5); assert.strictEqual(new Date('2026-12-26T00:00:00Z').toISOString(), '2026-12-26T00:00:00.000Z'); assert.strictEqual(typeof Date(), 'string'); assert.strictEqual(Date.UTC(1970, 0, 1), 0); class E extends Date { x() { return 1; } } assert.ok(new E().x() === 1 && new E() instanceof Date); }
  /* o teste que põe o Date.now dele: vale o dele, e a hora daqui não se confunde */
  { const antes = Date.now; Date.now = () => antes() + 7; assert.ok(Date.now() - antes() >= 6); await espera(1000); Date.now = antes; assert.strictEqual(Date.now, antes); }
  /* o erro dentro do timer derruba o processo, como sempre */
  { const r = cp.spawnSync(process.execPath, ['-e', "require(" + JSON.stringify(path.join(__dirname, '_relogio-que-adianta.js')) + "); setTimeout(() => { throw new Error('estourou'); }, 9000); setTimeout(() => {}, 90000);"], { encoding: 'utf8', timeout: 4000 }); assert.ok(r.status === 1 && /estourou/.test(r.stderr), 'o erro no timer sumiu'); }
  /* RELOGIO_DE_VERDADE=1 desliga: a mesma espera leva o tempo dela */
  { const a = passou(); cp.spawnSync(process.execPath, ['-e', "require(" + JSON.stringify(path.join(__dirname, '_relogio-que-adianta.js')) + "); setTimeout(() => {}, 400);"], { env: Object.assign({}, process.env, { RELOGIO_DE_VERDADE: '1' }) }); assert.ok(passou() - a >= 400, 'RELOGIO_DE_VERDADE=1 não desligou'); }
  /* quem usa, usa antes de carregar o que vai testar (senão o módulo guarda o relógio de verdade) */
  for (const f of fs.readdirSync(__dirname).filter((x) => /^teste-.*\.js$/.test(x) && x !== path.basename(__filename))) { const s = fs.readFileSync(path.join(__dirname, f), 'utf8'), i = s.indexOf("require('./_relogio-que-adianta')"); if (i < 0) continue;
    assert.ok(!/\brequire\(/.test(s.slice(0, i).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')), f + ': o relógio que adianta tem que ser o primeiro require'); }
  assert.ok(!/RELOGIO_DE_VERDADE|relogio-que-adianta/.test(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')), 'só nos testes');
  fim = true; console.log('ok — o relógio que adianta: pula a espera com a hora e a ordem certas; não pula com arquivo, rede, processo ou passo imediato em andamento, nem por timer com unref; RELOGIO_DE_VERDADE=1 desliga');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
