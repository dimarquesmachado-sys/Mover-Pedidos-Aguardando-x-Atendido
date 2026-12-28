'use strict';
/* 26/12/2026 — o arquivo que vem de fora é lido sem pôr o servidor em risco (lib/leitor-isolado, lib/financas-arquivo, as rotas do Financeiro e da DAS). O dono: "faz um
   check do DRE completo … se alguém consegue atacar de fora". Os ataques daqui são os que travavam ou enchiam a memória antes, contra o código de produção. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { Readable } = require('stream');
const { PDFDocument, PDFName } = require('pdf-lib');
const L = require('../lib/leitor-isolado'), F = require('../lib/financas-arquivo');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leitor-'));
const modulo = path.join(dir, 'm.js');
fs.writeFileSync(modulo, `let n = 0; module.exports = { f: async (p) => { n++; if (p.a === 'trava') for (;;) {} if (p.a === 'erro') throw new Error('segredo'); if (p.a === 'sai') process.exit(1); if (p.a === 'enche') { const g = []; for (let i = 0; i < 60; i++) { g.push(Buffer.alloc(8e6, 1)); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10); } }
  if (p.a === 'lixo') { const g = []; for (;;) g.push({ x: [1, 2, 3] }); } return { n, buffer: Buffer.isBuffer(p.b), t: p.b ? p.b.toString() : null, env: Object.keys(process.env).length }; }, b: (x) => Buffer.isBuffer(x) };`);
async function pdf(conteudo) { const d = await PDFDocument.create(), p = d.addPage([100, 100]); p.node.set(PDFName.of('Contents'), d.context.register(d.context.flateStream(conteudo))); return Buffer.from(await d.save()); }

(async () => {
  /* ═══ A — a peça ═══ */
  process.env.SEGREDO_DO_TESTE = 'x';
  /* (o que nunca responde vira um valor, pro teste dizer o que faltou em vez de ficar parado) */
  const criar = (o) => { const f = L.criar(o); return (p) => Promise.race([f(p), new Promise((k) => { setTimeout(() => k('não respondeu'), 9000).unref(); })]); };
  let ler = criar({ modulo, funcao: 'f', prazoMs: 1500, memoriaMB: 120 });
  assert.deepStrictEqual(await ler({ b: Buffer.from('olá') }), { ok: true, r: { n: 1, buffer: true, t: 'olá', env: 0 } }, 'o Buffer chega Buffer, e as chaves do servidor não vão junto');
  assert.strictEqual((await ler({ b: Buffer.from('x') })).r.n, 2, 'a mesma linha serve pro próximo');
  /* o que trava: o prazo encerra, e o servidor respondeu o tempo todo */
  { let batidas = 0; const bate = setInterval(() => { batidas++; }, 20), t = Date.now(); const p = ler({ a: 'trava' }), q = ler({ b: Buffer.from('depois') });
    assert.deepStrictEqual(await p, { ok: false, motivo: 'prazo' }); clearInterval(bate); assert.ok(Date.now() - t < 4000, 'encerrou no prazo'); assert.ok(batidas > 30, 'o servidor não parou: ' + batidas);
    assert.deepStrictEqual([(await q).r.t, (await q).r.n], ['depois', 1], 'o que estava na fila é lido, numa linha nova'); }
  assert.deepStrictEqual(await ler({ a: 'erro' }), { ok: false, motivo: 'erro' }, 'o erro não conta o que tinha no arquivo');
  assert.deepStrictEqual(await ler({ a: 'sai' }), { ok: false, motivo: 'erro' });
  ler = criar({ modulo, funcao: 'f', prazoMs: 20000, memoriaMB: 120 });
  assert.deepStrictEqual(await ler({ a: 'enche' }), { ok: false, motivo: 'memoria' }, 'a memória de fora do V8 (Buffer)');
  assert.deepStrictEqual(await ler({ a: 'lixo' }), { ok: false, motivo: 'memoria' }, 'a memória do V8');
  assert.strictEqual((await ler({ b: Buffer.from('vivo') })).r.t, 'vivo');
  /* (Codex #2042) a fila tem fim: quem passa dele sai na hora, sem segurar o arquivo, e os que couberam são lidos */
  { const f = criar({ modulo, funcao: 'f', prazoMs: 1200, filaMax: 2 }), t = Date.now(), ps = [f({ a: 'trava' }), f({ b: Buffer.from('1') }), f({ b: Buffer.from('2') })], fora = await f({ b: Buffer.from('3') });
    assert.deepStrictEqual([fora, Date.now() - t < 500], [{ ok: false, motivo: 'ocupado' }, true]); assert.deepStrictEqual((await Promise.all(ps)).map((x) => x.motivo || x.r.t), ['prazo', '1', '2']); assert.strictEqual((await f({ b: Buffer.from('4') })).r.t, '4', 'esvaziou: volta a aceitar'); }
  { let m = 100; const f = criar({ modulo, funcao: 'f', memoriaMB: 180, tetoMB: 470, memoria: () => m * 1048576 }), p = f({ a: 'trava' }); setTimeout(() => { m = 290; }, 60); assert.deepStrictEqual(await p, { ok: false, motivo: 'memoria' }, 'cresceu demais, mesmo longe do total'); }
  /* o total do processo também conta: com ele já no limite, a leitura nem segue */
  { let m = 400; const f = criar({ modulo, funcao: 'f', memoriaMB: 180, tetoMB: 470, memoria: () => m * 1048576 }), p = f({ a: 'trava' }); setTimeout(() => { m = 471; }, 60); assert.deepStrictEqual(await p, { ok: false, motivo: 'memoria' }); }
  /* (28/12) o servidor já cheio não é culpa do arquivo: limpa primeiro, e se não couber diz "depois" (os 8 papéis do dono, com o servidor em 459 MB) */
  { const cheio = { ok: false, motivo: 'ocupado', cheio: true }; let m = 459, n = 0, desce = 459; const f = criar({ modulo, funcao: 'f', tetoMB: 470, folgaMB: 50, memoria: () => m * 1048576, limpar: async () => { n++; m = desce; } });
    assert.deepStrictEqual([await f({ b: Buffer.from('x') }), n], [cheio, 1], 'limpou e não coube'); desce = 300; assert.deepStrictEqual([(await f({ b: Buffer.from('y') })).r.t, n], ['y', 2], 'limpou e coube: lê na hora');
    m = 420; assert.deepStrictEqual([(await f({ b: Buffer.from('z') })).r.t, n], ['z', 2], 'com folga, nada de limpeza'); }
  /* a limpeza de verdade: uma por minuto, por mais leitores que haja */
  { let n = 0; const antes = global.gc; global.gc = () => { n++; }; const um = () => criar({ modulo, funcao: 'f', memoria: () => 459 * 1048576 })({}); await um(); await um(); global.gc = antes; assert.strictEqual(n, 1); }
  assert.deepStrictEqual(await L.criar({ modulo, funcao: 'b' })(Buffer.from('x')), { ok: true, r: true }, 'o Buffer sozinho também');

  /* ═══ B — o PDF de 1 KB que dobrava o tempo a cada letra (30 = mais de um minuto) lê na hora, e o texto certo continua saindo ═══ */
  { const t = Date.now(), r = await F.preparar({ nome: 'boleto.pdf', conteudo: await pdf('[' + '(a)'.repeat(40)) }); assert.ok(r.ok && Date.now() - t < 1500, 'demorou ' + (Date.now() - t) + ' ms'); }
  { const r = await F.preparar({ nome: 'x.pdf', conteudo: await pdf('BT /F1 9 Tf [(Extrato de con)-20(ta \\(novo\\) )]TJ [(Periodo: 11/)-300(2026)] TJ (Periodo do extrato: 11/2026) Tj ET') }); assert.deepStrictEqual([r.de, r.ate, r.tipo], ['2026-11', '2026-11', 'extrato'], 'o TJ com recuo e parêntese escapado'); }

  /* ═══ C — as rotas de verdade ═══ */
  const cache = path.join(dir, 'g'); fs.mkdirSync(cache);
  const avisos = []; console.warn = (t) => avisos.push(String(t)); const log = console.log; console.log = () => {};
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, c) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(c)); }, readBody: async (q) => q.corpo, validarSessao: (c) => c, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' },
    souAdmin: (q) => q === 'chefe', CACHE_DIR: cache, ligado: true, cnpjDaEmpresa: () => '11222333000181', agora: () => Date.parse('2026-12-26T12:00:00Z') });
  const sobe = async (u, h, b) => { const req = Object.assign(Readable.from([b]), { headers: Object.assign({ cookie: 'chefe', host: 'x' }, h) }), res = { setHeader() {}, writeHead(s) { res.st = s; }, end() {} }; await rota(req, res, new URL('http://x/g' + u), 'POST'); return res; };
  const cab = (nome) => ({ 'x-financas': encodeURIComponent(JSON.stringify({ nome })) });
  /* 330 KB que viram 330 MB. (Montada noutro processo: aqui a memória de montar ficaria, e o teste mediria o servidor cheio, e não o arquivo) */
  const arqBomba = path.join(dir, 'bomba.pdf'); require('child_process').execFileSync(process.execPath, ['-e', `const { PDFDocument, PDFName } = require('pdf-lib'); (async () => { const d = await PDFDocument.create(), p = d.addPage([100, 100]); p.node.set(PDFName.of('Contents'), d.context.register(d.context.flateStream(' '.repeat(330 * 1048576)))); require('fs').writeFileSync(${JSON.stringify(arqBomba)}, await d.save()); })()`], { cwd: path.join(__dirname, '..') });
  const bomba = fs.readFileSync(arqBomba);
  let batidas = 0, pior = 0, ultima = Date.now(); const bate = setInterval(() => { pior = Math.max(pior, Date.now() - ultima); ultima = Date.now(); batidas++; }, 20);
  await new Promise((k) => setTimeout(k, 60)); pior = 0; ultima = Date.now();
  const r = await sobe('/financas-enviar', cab('DAS 11-2026.pdf'), bomba); clearInterval(bate);
  assert.deepStrictEqual([r.st, r.corpo.arquivos[0].situacao, r.corpo.arquivos[0].de, r.corpo.arquivos[0].tipo], [200, 'guardado', '2026-11', 'guia'], 'o arquivo pesado entra pelo nome: nada se perde');
  assert.ok(/não consegui ler este arquivo por dentro/.test(r.corpo.arquivos[0].avisos[0]), 'e diz que não foi lido por dentro'); assert.ok(avisos.some((a) => /memoria|prazo/.test(a)), avisos.join());
  assert.ok(pior < 1000, 'o servidor ficou ' + pior + ' ms sem responder');
  { const c = require('../lib/dre-config'), s = c.salvar(c.arquivo(cache), { revisao: 0, config: Object.assign(c.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }] }) }, 'chefe'); assert.ok(s.ok, s.erro);
    const x = await sobe('/dre-das-enviar', { 'x-dre-das': encodeURIComponent('{"nome":"DAS.pdf","pago":false}') }, bomba); assert.deepStrictEqual([x.st, /não consegui ler este PDF/.test(x.corpo.erro)], [422, true], JSON.stringify(x.corpo)); }
  /* o que estava guardado sem dono e não dá pra ler: fica como está, e as tentativas têm fim */
  { const n = []; const doc = F.lista(cache).docs[0], ind = path.join(cache, 'financas', 'indice.json'), j = JSON.parse(fs.readFileSync(ind, 'utf8')); Object.assign(j.docs[0], { origem: 'outro', tipo: 'outro', nome: 'cod.pdf' }); fs.writeFileSync(ind, JSON.stringify(j));
    const prep = async (p) => { n.push(p.nome); return F.preparar(Object.assign({ semLer: true }, p)); }; for (let i = 0; i < 12; i++) await F.reler(cache, 1, prep); const x = F.lista(cache).docs[0]; assert.deepStrictEqual([n.length, x.id, x.tentou, F.quantosPorLer(cache)], [8, doc.id, 8, 0], '27/12: a leitura que não aconteceu é tentada de novo, e para na 8ª'); }
  /* ocupado não é ilegível: tenta na próxima vez */
  { const ind = path.join(cache, 'financas', 'indice.json'), j = JSON.parse(fs.readFileSync(ind, 'utf8')); delete j.docs[0].leitura; delete j.docs[0].tentou; fs.writeFileSync(ind, JSON.stringify(j)); await F.reler(cache, 1, async () => ({ ok: false, ocupado: true })); assert.strictEqual(F.lista(cache).docs[0].leitura, undefined); }
  /* duas telas abertas juntas leem uma vez só; duas guias juntas: a segunda espera, antes de o arquivo dela entrar na memória */
  { const antes = F.reler; let n = 0; F.reler = async () => { n++; await new Promise((k) => setTimeout(k, 50)); return 0; }; const abre = async () => { const res = {}; await rota({ headers: { cookie: 'chefe', host: 'x' } }, res, new URL('http://x/g/financas-ler'), 'GET'); return res.st; };
    assert.deepStrictEqual([await Promise.all([abre(), abre(), abre()]), n], [[200, 200, 200], 1]); await abre(); F.reler = antes; assert.strictEqual(n, 2, 'a próxima vez relê'); }
  { const h = { 'x-dre-das': encodeURIComponent('{"nome":"DAS.pdf","pago":false}') }, g = await pdf('(oi) Tj'), [x, y] = await Promise.all([sobe('/dre-das-enviar', h, g), sobe('/dre-das-enviar', h, g)]); assert.deepStrictEqual([x.st === 409, y.st, /espere terminar/.test(y.corpo.erro)], [false, 409, true]); assert.notStrictEqual((await sobe('/dre-das-enviar', h, g)).st, 409, 'terminou: a próxima entra'); }
  console.log = log; fs.rmSync(dir, { recursive: true, force: true });
  console.log('✓ teste-leitor-isolado: o arquivo montado pra travar ou encher a memória não derruba o servidor, e nada do que foi mandado se perde');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
