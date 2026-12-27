'use strict';
/* QUANTA MEMÓRIA O SERVIÇO TEM, E QUANDO CAIU POR FALTA DELA (27/12/2026 — lib/memoria-do-servico), com o código de produção.
   A: quando recomeça com mais memória · B: num processo de verdade · C: o uso, o pico e a queda · D: o index.js e o conector */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const M = require('../lib/memoria-do-servico'), RAIZ = path.join(__dirname, '..'), MB = 1048576;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mem-')); process.exitCode = 1;
(async () => {
  /* ═══ A ═══ */
  assert.deepStrictEqual(M.doPackage(RAIZ), ['--max-old-space-size=340', '--expose-gc'], 'os parâmetros são os do npm start');
  { const d = path.join(tmp, 'p'); fs.mkdirSync(d); assert.deepStrictEqual(M.doPackage(d), []); fs.writeFileSync(path.join(d, 'package.json'), '{"scripts":{"start":"npm run x && node index.js"}}'); assert.deepStrictEqual(M.doPackage(d), []); fs.writeFileSync(path.join(d, 'package.json'), '{"scripts":{"start":"X=1 node --expose-gc index.js"}}'); assert.deepStrictEqual(M.doPackage(d), [], 'só o comando que ele entende por inteiro'); }
  const viu = [], proc = (x) => Object.assign({ env: { RENDER: 'true', FOO: 'b' }, execArgv: [], argv: ['/n/node', '/app/index.js', 'z'], execPath: '/n/node', execve: (...a) => { viu.push(a); } }, x), r = (x, o) => M.rearrancar(Object.assign({ processo: proc(x), limite: 256 * MB, params: ['--max-old-space-size=340', '--expose-gc'] }, o));
  assert.strictEqual(r(), 'trocou'); assert.deepStrictEqual(viu, [['/n/node', ['/n/node', '--max-old-space-size=340', '--expose-gc', '/app/index.js', 'z'], { RENDER: 'true', FOO: 'b', MEMORIA_REARRANQUE: '1' }]]); viu.length = 0;
  assert.deepStrictEqual([r({ env: {} }), r({}, { params: [] }), r({ argv: ['/n/node'] }), r({ execArgv: ['--max-old-space-size=200'] }), r({ env: { RENDER: 'true', NODE_OPTIONS: '--max_old_space_size=200' } }), r({}, { limite: 1024 * MB }), r({}, { limite: 340 * MB }), r({ env: { RENDER: 'true', MEMORIA_REARRANQUE: '1' } }), r({ execve: undefined })],
    ['fora do Render', 'sem o que pedir', 'sem o que pedir', 'já veio com o teto dito', 'já veio com o teto dito', 'a máquina já dá 1024 MB', 'a máquina já dá 340 MB', 'já tentou uma vez', 'este Node não troca o processo']); assert.strictEqual(viu.length, 0);
  assert.strictEqual(r({ execArgv: ['--trace-warnings'] }), 'trocou'); assert.deepStrictEqual(viu.pop()[1].slice(1, 4), ['--trace-warnings', '--max-old-space-size=340', '--expose-gc']);
  assert.strictEqual(r({ execve: () => { throw new Error('não pode'); } }), 'não deu', 'sem conseguir trocar, o serviço sobe assim mesmo');

  /* ═══ B ═══ um programa que sobe com o teto baixo e recomeça sozinho, no mesmo número de processo */
  { const f = path.join(tmp, 'index.js'); fs.writeFileSync(f, "const M = require(" + JSON.stringify(path.join(RAIZ, 'lib', 'memoria-do-servico.js')) + "); console.log('pid ' + process.pid); M.rearrancar({ limite: process.env.MEMORIA_REARRANQUE ? undefined : 256 * 1048576 }); console.log(JSON.stringify([Math.round(require('v8').getHeapStatistics().heap_size_limit / 1048576), typeof global.gc, process.argv[2]]));");
    const env = Object.assign({}, process.env, { RENDER: 'true' }); delete env.MEMORIA_REARRANQUE; delete env.NODE_OPTIONS; const s = spawnSync(process.execPath, [f, 'a b'], { encoding: 'utf8', env, timeout: 30000 }); assert.strictEqual(s.status, 0, s.stderr);
    const l = s.stdout.trim().split('\n'), pids = l.filter((x) => /^pid /.test(x)), fim = JSON.parse(l[l.length - 1]); assert.strictEqual(pids.length, 2, s.stdout); assert.strictEqual(pids[0], pids[1]); assert.ok(fim[0] >= 340 && fim[0] < 420, String(fim[0])); assert.deepStrictEqual(fim.slice(1), ['function', 'a b']); assert.strictEqual(l.filter((x) => /recomeçando com/.test(x)).length, 1); }

  /* ═══ C ═══ */
  { const arquivo = path.join(tmp, 'm.json'); let t = Date.parse('2026-12-27T06:00:00Z'), usa = 100, rot = [], enc = null, tique = null, gravou = 0; const le = () => JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    const novo = (x) => M.criar(Object.assign({ arquivo, agora: () => t, uptime: 0, uso: () => ({ heapUsed: usa * MB, rss: (usa + 90) * MB }), limite: () => 256 * MB, rotinas: () => rot, encerramento: () => enc, relogio: (f) => { tique = f; return null; } }, x));
    const a = novo().iniciar(); assert.deepStrictEqual([a.estado().quedas, a.estado().pico.usada_mb, a.estado().desde_quando_se_anota], [[], 100, '2026-12-27T06:00:00.000Z'], 'sem anotação de antes, não se inventa queda');
    t += 15000; usa = 105; tique(); assert.strictEqual(le().agora.usada_mb, 100, 'mudou pouco: não grava a cada 15 s'); t += 1000; usa = 150; tique(); assert.strictEqual(le().agora.usada_mb, 150, 'subiu muito de uma vez: grava, mesmo longe do teto'); t += 14000; usa = 249; rot = ['girassol.noturna', 'good.noturna', 'girassol.noturna']; tique(); assert.deepStrictEqual([le().pico.usada_mb, le().pico.processo_mb, le().pico.rotinas], [249, 339, ['girassol.noturna', 'good.noturna']], 'subiu muito: grava na hora');
    t += 15000; usa = 200; tique(); assert.strictEqual(le().agora.usada_mb, 200, 'perto do teto, toda medida é gravada'); t += 60000; usa = 120; rot = []; tique(); assert.deepStrictEqual([le().agora.usada_mb, le().pico.usada_mb], [120, 249], 'o pico fica');
    /* caiu */
    t += 5000; usa = 80; const b = novo().iniciar(), q = b.estado().quedas; assert.strictEqual(q.length, 1); assert.deepStrictEqual([q[0].voltou_em, q[0].ultima_anotacao.usada_mb, q[0].pico.rotinas, q[0].limite_mb, q[0].no_ar_desde], ['2026-12-27T06:01:50.000Z', 120, ['girassol.noturna', 'good.noturna'], 256, '2026-12-27T06:00:00.000Z']); assert.strictEqual(b.estado().pico.usada_mb, 80, 'o pico é o deste processo');
    /* deploy: despediu-se. O registro de um encerramento anterior a ele não vale */
    enc = { inicio: '2026-12-27T06:01:55.000Z' }; t += 20000; assert.strictEqual(novo().iniciar().estado().quedas.length, 1, 'deploy não é queda'); t += 60000; assert.deepStrictEqual(novo().iniciar().estado().quedas.length, 2, 'o encerramento velho não despede o processo novo');
    enc = { inicio: 'x' }; for (let i = 0; i < 25; i++) { t += 60000; novo().iniciar(); } assert.strictEqual(le().quedas.length, 20); assert.strictEqual(le().quedas[0].voltou_em, new Date(t).toISOString(), 'da mais nova pra mais velha'); assert.strictEqual(le().desde_quando_se_anota, '2026-12-27T06:00:00.000Z');
    fs.writeFileSync(arquivo, '{estragado'); assert.deepStrictEqual(novo().iniciar().estado().quedas, []); fs.writeFileSync(arquivo, '{"quedas":"x"}'); assert.deepStrictEqual(novo().iniciar().estado().quedas, []);
    const semDisco = novo({ arquivo: path.join(tmp, 'nao', 'existe', '\0') }).iniciar(); assert.strictEqual(semDisco.estado().agora.usada_mb, 80, 'sem disco, segue medindo'); void gravou;
    { const quebra = novo({ uso: (() => { let n = 0; return () => { if (n++) throw new Error('x'); return { heapUsed: MB, rss: MB }; }; })() }); quebra.iniciar(); tique(); } }

  /* ═══ D ═══ */
  { const idx = fs.readFileSync(path.join(RAIZ, 'index.js'), 'utf8'); assert.ok(idx.indexOf("if (require.main === module) require('./lib/memoria-do-servico').rearrancar();") >= 0 && idx.indexOf('rearrancar()') < idx.indexOf("require('dns')"), 'é a primeira coisa do serviço'); assert.ok(/require\('\.\/lib\/memoria-do-servico'\)\.doServico\(\{ encerramento: \(\) => _encerramento\.ultimoEncerramento\(\) \}\)\.iniciar\(\);/.test(idx)); }
  { const S = require('../lib/conector-leitura-consultas').criarSaude, sem = (await S({ memoria: () => ({ estado: () => null }) })([])).memoria; assert.deepStrictEqual(sem, { disponivel: false, motivo: 'a memória não é anotada neste processo' });
    process.env.MEMORIA_FILE = path.join(tmp, 's.json'); M.doServico({ relogio: () => null }).iniciar(); const s = (await S({})([])).memoria; assert.ok(s.agora.usada_mb > 0 && s.limite_mb > 0 && Array.isArray(s.quedas) && /falta de memória/.test(s.leia)); }
  fs.rmSync(tmp, { recursive: true, force: true }); console.log('✓ o serviço sobe com a memória certa, anota o uso, e a queda fica registrada com o que rodava'); process.exit(0);
})().catch((e) => { console.error('✗ FALHOU:', e && e.stack || e); process.exit(1); });
