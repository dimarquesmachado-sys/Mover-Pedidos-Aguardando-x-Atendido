'use strict';
/* scripts/teste-mm-mapa-integro.js — O MAPA DAS ETIQUETAS DO MADEIRA (25/12/2026 — auditoria do Codex A038 e A039). A rota /sync DE
   PRODUÇÃO (lib/checkout/mm-etiquetas), GOOD e Girassol; a API do Madeira de mentira (responde quando o teste manda); disco de verdade.
     A  (A038) duas sincronizações juntas, C e D, com A e B no mapa: ficam os quatro, nas duas ordens de conclusão
     B  o mesmo pedido nas duas: vale o lote da lista que chegou por último, em qualquer ordem; a NF já descoberta fica
     C  (A039) o disco recusa a gravação: 503, não confirma nem o ZPL, o mapa anterior fica; o reenvio entra
     D  (A039) o mapa existe e não dá pra ler: 503, o arquivo fica intacto; o disco volta: soma
     E  conteúdo estragado: a cópia fica guardada ao lado e o sync recomeça; sem conseguir guardar: 503
     F  a primeira vez (sem arquivo, sem pasta): cria */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path'), https = require('https');
const { EventEmitter } = require('events');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const _st = setTimeout; global.setTimeout = (f, ms, ...a) => _st(f, Math.min(ms || 0, 3), ...a);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mmint-'));
const espera = {};   /* order_id → promessa que segura a API do Madeira */
https.request = function (url, opts, cb) {
  const id = decodeURIComponent(/id\/([^/]+)$/.exec(url)[1]), req = new EventEmitter();
  req.end = async () => { await espera[id]; const r = new EventEmitter(); r.statusCode = 200; r.headers = {}; cb(r); setImmediate(() => { r.emit('data', Buffer.from(JSON.stringify({ data: { pedido_mm: 'mm' + id, faturamento: [{ numero: '9' + id.charCodeAt(0) }] } }))); r.emit('end'); }); };
  return req;
};
const ZPL = '^XA^PW812^FO48,210^A0N,24,24^FD1^FS^XZ';
const lote = (b, o, x) => Object.assign({ batch: b, status: 2, orders: [].concat(o).map((q) => ({ order_id: q })) }, x || {});
const _err = console.error;

(async () => {
  console.error = () => {};
  for (const emp of ['good', 'girassol']) {
    const E = emp.toUpperCase(), F = path.join(dir, emp, 'mapa.json');
    process.env[E + '_MM_DATA'] = F; process.env[E + '_MM_SYNC_KEY'] = 'k'; process.env[E + '_MM_TOKEN'] = 't';
    const mm = require('../lib/checkout/mm-etiquetas').criarMmEtiquetas(emp), h = mm.routes();
    const chamar = (metodo, rota, corpo) => new Promise((ok) => {
      const req = new EventEmitter(); req.method = metodo; req.headers = { 'x-mm-key': 'k' };
      const res = { writeHead(c) { this.c = c; }, end(b) { ok({ c: this.c, j: JSON.parse(b) }); } };
      h(req, res, new URL('http://x/' + emp + '-mm-etiquetas/' + rota));
      setImmediate(() => { if (corpo) req.emit('data', Buffer.from(JSON.stringify(corpo))); req.emit('end'); });
    });
    const sync = (...lotes) => chamar('POST', 'sync', { lotes });
    const disco = () => JSON.parse(fs.readFileSync(F, 'utf8')), pedidos = () => Object.keys(disco().byOrder).sort().join('');
    const segurar = (id) => { let s; espera[id] = new Promise((r) => { s = r; }); return s; };

    /* ═══ F ═══ */
    let r = await sync(lote('LA', 'A'), lote('LB', 'B'));
    assert.deepStrictEqual([r.c, r.j.ok, r.j.novos, r.j.total_no_mapa, pedidos()], [200, true, 2, 2, 'AB'], emp + ': a primeira vez cria: ' + JSON.stringify(r.j));

    /* ═══ A ═══ */
    for (const ordem of [['C', 'D'], ['D', 'C']]) {
      const base = disco(); for (const k of ['C', 'D']) { delete base.byOrder[k]; delete base.byBatch['L' + k]; } fs.writeFileSync(F, JSON.stringify(base));
      const solta = { C: segurar('C'), D: segurar('D') };
      const p = { C: sync(lote('LC', 'C')), D: sync(lote('LD', 'D')) };
      await new Promise((ok) => _st(ok, 5));
      solta[ordem[0]](); const r1 = await p[ordem[0]]; solta[ordem[1]](); const r2 = await p[ordem[1]];
      assert.deepStrictEqual([pedidos(), r1.j.total_no_mapa, r2.j.total_no_mapa, r1.j.novos, r2.j.novos], ['ABCD', 3, 4, 1, 1], '⚠️ ' + emp + ' (' + ordem + '): os quatro ficam');
      assert.deepStrictEqual([Object.keys(disco().byBatch).sort(), mm.acharLotePorPedido('mmC').batch], [['LA', 'LB', 'LC', 'LD'], 'LC'], emp + ': os lotes também');
    }

    /* ═══ B ═══ */
    for (const primeiroTermina of ['velha', 'nova']) {
      const m = disco(); delete m.byOrder.X; delete m.byBatch.V; delete m.byBatch.N; fs.writeFileSync(F, JSON.stringify(m));
      const soltaV = segurar('Y'); espera.X = null;
      const velha = sync(lote('LY', 'Y'), lote('V', 'X'));   /* chegou antes, presa no Y */
      await new Promise((ok) => _st(ok, 5));
      let nova;
      if (primeiroTermina === 'nova') { nova = await sync(lote('N', 'X')); soltaV(); await velha; }
      else { soltaV(); await velha; nova = await sync(lote('N', 'X')); }
      assert.deepStrictEqual([mm.acharLotePorPedido('X').batch, mm.pedidosDoLote('V'), disco().byOrder.X.pedido_mm], ['N', ['X'], 'mmX'], '⚠️ ' + emp + ': vale a lista que chegou por último (terminou antes: ' + primeiroTermina + ')');
      const z = disco(); delete z.byOrder.Y; delete z.byBatch.LY; fs.writeFileSync(F, JSON.stringify(z));
    }

    /* ═══ C ═══ */
    const antes = fs.readFileSync(F, 'utf8'), _open = fs.openSync;
    fs.openSync = (a, ...x) => { if (String(a).startsWith(F + '.tmp')) { const e = new Error('ENOSPC'); e.code = 'ENOSPC'; throw e; } return _open(a, ...x); };
    try { r = await sync(lote('LG', 'G', { zpl: ZPL })); } finally { fs.openSync = _open; }
    assert.deepStrictEqual([r.c, r.j.ok, r.j.motivo, r.j.novos, r.j.zpl_guardados, fs.readFileSync(F, 'utf8') === antes], [503, false, 'gravacao', undefined, undefined, true], '⚠️ ' + emp + ': o disco recusou: não confirma, e o mapa anterior fica: ' + JSON.stringify(r.j));
    r = await sync(lote('LG', 'G', { zpl: ZPL }));
    assert.deepStrictEqual([r.c, r.j.novos, r.j.zpl_guardados, !!disco().byOrder.G], [200, 1, ['LG'], true], emp + ': o reenvio entra');

    /* ═══ D ═══ */
    const cheio = fs.readFileSync(F, 'utf8'), _read = fs.readFileSync;
    fs.readFileSync = (a, ...x) => { if (a === F) { const e = new Error('EIO'); e.code = 'EIO'; throw e; } return _read(a, ...x); };
    let saude;
    try { r = await sync(lote('LH', 'H')); saude = await chamar('GET', 'health'); } finally { fs.readFileSync = _read; }
    assert.deepStrictEqual([r.c, r.j.motivo, saude.j.mapa, fs.readFileSync(F, 'utf8') === cheio], [503, 'leitura', 'ilegivel', true], '⚠️ ' + emp + ': não deu pra ler: não grava por cima: ' + JSON.stringify(r.j));
    const n = Object.keys(JSON.parse(cheio).byOrder).length; r = await sync(lote('LH', 'H'));
    assert.deepStrictEqual([r.c, r.j.total_no_mapa], [200, n + 1], emp + ': o disco voltou: soma');

    /* ═══ E ═══ */
    const copias = () => fs.readdirSync(path.dirname(F)).filter((x) => x.includes('.estragado-'));
    for (const lixo of ['{"byOrder":{"A":', '', '[]', '{"byOrder":[]}']) {
      for (const c of copias()) fs.unlinkSync(path.join(path.dirname(F), c));
      fs.writeFileSync(F, lixo); r = await sync(lote('LA', 'A'));
      assert.deepStrictEqual([r.c, pedidos(), copias().length, fs.readFileSync(path.join(path.dirname(F), copias()[0]), 'utf8')], [200, 'A', 1, lixo], '⚠️ ' + emp + ': estragado (' + lixo + '): guarda a cópia e recomeça');
    }
    fs.writeFileSync(F, 'lixo'); const _ren = fs.renameSync; fs.renameSync = () => { throw new Error('EPERM'); };
    try { r = await sync(lote('LA', 'A')); } finally { fs.renameSync = _ren; }
    assert.deepStrictEqual([r.c, r.j.motivo, fs.readFileSync(F, 'utf8')], [503, 'estragado', 'lixo'], '⚠️ ' + emp + ': sem guardar a cópia, não apaga');
  }
  fs.rmSync(dir, { recursive: true, force: true });
  console.error = _err; _fim = true;
  console.log('ok — mapa do Madeira: sincronizações juntas não perdem lote, a lista mais nova vale, e só confirma o que gravou (disco recusando, ilegível ou estragado: nada do que havia se perde)');
  process.exit(0);
})().catch((e) => { console.error = _err; console.error('FALHOU:', e); process.exit(1); });
