'use strict';
/* 26/12/2026 — O DEPLOY ESPERA A OPERAÇÃO ABERTA (Codex A154, lib/encerramento). O serviço fechava a porta e saía em 0 ms: o lançamento, a nota ou a
   gravação que estava no meio perdia a resposta e o registro, e o diagnóstico dizia "tudo drenado". Com a peça de produção:
     A  a espera: o pedido aberto e a rotina de fundo dividem o mesmo prazo; o que não terminou sai no registro (sem o que veio no endereço); a conexão
        que segura a porta sem pedido não prende o deploy;
     B  a porta (criarPorta): o pedido só sai da conta quando o tratador termina E a resposta fecha; o registro não leva dado;
     C  num servidor de verdade: a resposta em andamento chega inteira, a conexão parada é fechada, e o index.js usa a peça. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), EventEmitter = require('events');
const E = require('../lib/encerramento'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enc2-')), ARQ = path.join(dir, 'u.json'); process.env.ENCERRAMENTO_FILE = ARQ;
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
let fim = false; process.on('beforeExit', () => { if (!fim) { console.error('FALHOU: o teste terminou sem chegar ao fim'); process.exitCode = 1; } });
const logs = [], ini = Date.parse('2026-12-26T15:00:00Z');
/* o relógio simulado: `ao(passou)` roda a cada passo */
const montar = (o) => { let t = ini, passos = 0; const m = { saidas: [], fecha: null, ociosas: 0, fundo: [], abertas: [], passou: () => t - ini };
  m.enc = E.criar(Object.assign({ log: (x) => logs.push(x), sair: (c) => m.saidas.push(c), prazoMs: 20000, passoMs: 250, agora: () => t, esperar: async (ms) => { if (++passos > 5000) throw new Error('a espera não acaba'); t += ms; if (o.ao) o.ao(t - ini, m); },
    fundo: { emCurso: () => m.fundo.slice(), marcarEncerrando() {}, encerrando: () => true }, porta: { abertas: () => m.abertas.slice() }, server: { close(cb) { m.fecha = cb; if (o.fechaJa) cb(); }, closeIdleConnections() { m.ociosas++; } } }, o.dep)); return m; };
const ped = (rota) => ({ metodo: 'POST', rota, desde: new Date(ini).toISOString(), segundos: 7 }), noArq = () => JSON.parse(fs.readFileSync(ARQ, 'utf8'));

(async () => {
  /* ═══ A ═══ o pedido termina em 5 s: espera por ele, e sai */
  let m = montar({ fechaJa: true, ao: (p, x) => { if (p >= 5000) x.abertas = []; } }); m.abertas = [ped('/a/compras-pedido')]; let r = await m.enc.encerrar('SIGTERM');
  assert.deepStrictEqual([r.esperou_ms, r.requisicoes_no_sinal, r.requisicoes_cortadas, m.saidas], [5000, 1, [], [0]]); assert.ok(logs.some((l) => /0 rotina\(s\) de fundo e 1 pedido\(s\) em curso/.test(l)) && logs.some((l) => /tudo drenado em 5000 ms/.test(l)));
  /* não termina: sai no prazo e diz qual ficou */
  logs.length = 0; m = montar({ fechaJa: true }); m.abertas = [ped('/a/compras-pedido')]; r = await m.enc.encerrar('SIGTERM'); assert.deepStrictEqual([r.esperou_ms, r.requisicoes_cortadas, r.cortadas, m.saidas], [20000, [{ metodo: 'POST', rota: '/a/compras-pedido', aberta_ha_s: 7 }], [], [0]]);
  assert.deepStrictEqual(noArq().requisicoes_cortadas, r.requisicoes_cortadas, 'está no arquivo, pro próximo boot mostrar'); assert.ok(logs.some((l) => /1 pedido\(s\) em aberto: POST \/a\/compras-pedido \(há 7 s\) — confira se a operação valeu/.test(l)) && !logs.some((l) => /tudo drenado/.test(l)), 'não diz que drenou');
  /* a rotina e o pedido dividem o mesmo prazo: um acaba aos 3 s, o outro aos 9 s */
  m = montar({ fechaJa: true, ao: (p, x) => { if (p >= 3000) x.abertas = []; if (p >= 9000) x.fundo = []; } }); m.abertas = [ped('/x')]; m.fundo = [{ servico: 'amb.ciclo', desde: 'd', segundos: 1 }]; r = await m.enc.encerrar('SIGTERM'); assert.deepStrictEqual([r.esperou_ms, r.terminaram_a_tempo], [9000, ['amb.ciclo']]);
  /* sem nada em curso e a porta fechada: sai na hora */
  m = montar({ fechaJa: true }); r = await m.enc.encerrar('SIGTERM'); assert.strictEqual(r.esperou_ms, 0);
  /* a porta demora a fechar (conexão parada): fecha as paradas a cada passo; fechou, sai */
  m = montar({ ao: (p, x) => { if (p >= 750) x.fecha(); } }); r = await m.enc.encerrar('SIGTERM'); assert.deepStrictEqual([r.esperou_ms, m.ociosas], [750, 3]);
  /* não fecha nunca: 3 s, não os 20 — contados desde o fim do último pedido */
  m = montar({}); r = await m.enc.encerrar('SIGTERM'); assert.deepStrictEqual([r.esperou_ms, r.requisicoes_cortadas, m.saidas, E.PORTA_MS], [3000, [], [0], 3000]);
  m = montar({ ao: (p, x) => { x.abertas = p === 2000 || p < 1000 ? [ped('/x')] : []; } }); m.abertas = [ped('/x')]; r = await m.enc.encerrar('SIGTERM'); assert.strictEqual(r.esperou_ms, 2250 + 3000, 'chegou outro pedido no meio: a conta da porta recomeça');
  /* servidor que não sabe fechar as paradas, ou cujo close estoura: não derruba o encerramento */
  for (const server of [undefined, {}, { close() { throw new Error('x'); } }, { close(cb) { cb(); } }]) { m = montar({ dep: { server } }); r = await m.enc.encerrar('SIGTERM'); assert.strictEqual(r.esperou_ms, 0); }
  m = montar({ dep: { server: { close() {} } } }); assert.strictEqual((await m.enc.encerrar('SIGTERM')).esperou_ms, 3000);
  m = montar({ fechaJa: true, dep: { porta: undefined } }); r = await m.enc.encerrar('SIGTERM'); assert.deepStrictEqual([r.requisicoes_no_sinal, r.requisicoes_cortadas], [0, []]);
  /* o 2º sinal no meio da espera: o registro diz o pedido que ficou aberto */
  { let solta; m = montar({ fechaJa: true, dep: { esperar: () => new Promise((s) => { solta = s; }) } }); m.abertas = [ped('/y')]; const p = m.enc.encerrar('SIGTERM'); const f = await m.enc.encerrar('SIGINT'); assert.deepStrictEqual([f.saiu_forcado, f.requisicoes_cortadas.map((x) => x.rota), m.saidas], [true, ['/y'], [0]]); m.abertas = []; solta(); await p; }
  assert.strictEqual(montar({}).enc.diagnostico().pedidos_em_aberto, 0); m = montar({}); m.abertas = [ped('/z')]; assert.strictEqual(m.enc.diagnostico().pedidos_em_aberto, 1);

  /* ═══ B ═══ a porta */
  let t = ini; const P = E.criarPorta({ agora: () => t }), res = () => new EventEmitter(); const vira = () => new Promise((s) => setImmediate(s));
  let soltaH; const a = res(), dev = P.vigia(() => new Promise((s) => { soltaH = s; }))({ method: 'POST', url: '/girassol/compras-pedido?k=SEGREDO' }, a); t += 4000;
  assert.deepStrictEqual(P.abertas(), [{ metodo: 'POST', rota: '/girassol/compras-pedido', desde: '2026-12-26T15:00:00.000Z', segundos: 4 }]);
  a.emit('close'); await vira(); assert.strictEqual(P.abertas().length, 1, 'quem pediu desistiu, mas a operação continua: ainda está em aberto'); soltaH('v'); assert.strictEqual(await dev, 'v', 'devolve o que o tratador devolve'); await vira(); assert.strictEqual(P.abertas().length, 0);
  const b = res(); P.vigia(async () => 1)({ method: 'GET', url: '/x' }, b); await vira(); assert.strictEqual(P.abertas().length, 1, 'o tratador acabou, a resposta ainda está saindo'); b.emit('close'); b.emit('close'); assert.strictEqual(P.abertas().length, 0);
  const c = res(); await assert.rejects(P.vigia(async () => { throw new Error('q'); })({ method: 'GET', url: '/x' }, c), /q/); c.emit('close'); await vira(); const d = res(); assert.throws(() => P.vigia(() => { throw new Error('z'); })({ method: 'GET', url: '/x' }, d), /z/); d.emit('close'); assert.strictEqual(P.abertas().length, 0, 'tratador que estoura não fica na conta');
  assert.deepStrictEqual(['/', '', undefined, '/a/b/c/d?x=1', '/a/pedido/1500000000123456', '/a/fulano%40mail', '/a/' + 'k'.repeat(41), '/a/v3#t', 'http://x/y'].map(E.rotaSemDado), ['/', '/', '/', '/a/b/c/…', '/a/pedido/…', '/a/…', '/a/…', '/a/v3', '/http:/x/y']);

  /* ═══ C ═══ um servidor de verdade: a resposta em andamento chega inteira antes da saída */
  { const porta = E.criarPorta(); let entrou; const chegou = new Promise((s) => { entrou = s; }); const srv = http.createServer(porta.vigia(async (req, rs) => { if (req.url === '/rapida') return rs.end('ok'); entrou(); await new Promise((s) => setTimeout(s, 150)); rs.end('feito'); }));
    await new Promise((s) => srv.listen(0, s)); const url = 'http://127.0.0.1:' + srv.address().port, ag = new http.Agent({ keepAlive: true }), pega = (u) => new Promise((ok, nao) => http.get(url + u, { agent: ag }, (x) => { let q = ''; x.on('data', (y) => { q += y; }); x.on('end', () => ok(q)); }).on('error', nao));
    assert.strictEqual(await pega('/rapida'), 'ok');   /* deixa uma conexão parada, viva */
    let corpo = null; const lenta = pega('/lenta').then((x) => { corpo = x; }); await chegou; const saiu = []; const enc = E.criar({ server: srv, porta, fundo: { emCurso: () => [], marcarEncerrando() {}, encerrando: () => true }, log() {}, sair: () => saiu.push(corpo), passoMs: 10, prazoMs: 5000 });
    r = await enc.encerrar('SIGTERM'); await lenta; assert.deepStrictEqual([corpo, r.requisicoes_no_sinal, r.requisicoes_cortadas], ['feito', 1, []]); assert.ok(r.esperou_ms >= 100 && r.esperou_ms < 3000, 'esperou a resposta, e a conexão parada não segurou: ' + r.esperou_ms); assert.ok(!srv.listening); ag.destroy(); }
  const idx = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8'); assert.ok(/http\.createServer\(_porta\.vigia\(/.test(idx) && /\.criar\(\{ server, porta: _porta \}\)/.test(idx), 'o index.js usa a porta no servidor e no encerramento');
  fim = true; console.log('ok — o encerramento espera o pedido aberto e a rotina no mesmo prazo, diz o que cortou, e a conexão parada não prende o deploy'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && (e.stack || e)); process.exit(1); });
