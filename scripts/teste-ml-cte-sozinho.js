'use strict';
/* O CT-e DO MERCADO LIVRE ENTRA SOZINHO NO DRE (30/12/2026), com o código de produção e um Mercado Livre de mentira que confere o pedido contra o schema que o
   dono colou (processo `cte`, versão 1: date_from, date_to, file_types, simple_folder — e mais nada).
   A: o pedido e o que sai no zip (lib/ml-lote-notas › baixarCte) · B: esperar, continuar e o que dá errado · C: ml-full › ctesDoPeriodo e a leitura de verdade
   (lib/dre-notas) · D: junto das notas, todo dia, sem nunca segurar a nota (lib/dre-notas-ml) · E: os meses antigos sozinhos, uma vez, e as datas que a pessoa quiser */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), Zip = require('adm-zip');
process.env.ML_FULL_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cte-full-'));
const L = require('../lib/ml-lote-notas'), M = require('../lib/dre-notas-ml'), N = require('../lib/dre-notas'), MF = require('../ml-full');
const dirs = [process.env.ML_FULL_DIR], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cte-')); dirs.push(d); return d; };
const T = (s) => Date.parse(s + '-03:00'), EU = '11222333000181', TRANSP = '99888777000166';
const R = (st, o, h) => ({ status: st, headers: { get: (k) => (h && h[k]) || null }, text: async () => (Buffer.isBuffer(o) ? o.toString() : JSON.stringify(o)), buffer: async () => (Buffer.isBuffer(o) ? o : Buffer.from(JSON.stringify(o))) });
const dv = (c) => { let s = 0; for (let i = 42, p = 2; i >= 0; i--, p = p === 9 ? 2 : p + 1) s += +c[i] * p; const r = s % 11; return c + (r < 2 ? 0 : 11 - r); };
const KC = (n) => dv('352612' + TRANSP + '57001' + String(n).padStart(9, '0') + '112345678');
/* o CT-e: o tomador é o remetente (toma 0) — `de` diz quem é o remetente */
const cte = (n, o) => { o = o || {}; const k = KC(n); return '<cteProc><CTe><infCte Id="CTe' + k + '"><ide><CFOP>6353</CFOP><serie>1</serie><nCT>' + n + '</nCT><dhEmi>' + (o.dia || '2026-12-24') + 'T08:00:00-03:00</dhEmi><tpAmb>1</tpAmb><tpCTe>0</tpCTe><UFIni>SP</UFIni><UFFim>BA</UFFim><toma3><toma>0</toma></toma3></ide><emit><CNPJ>' + TRANSP + '</CNPJ><enderEmit><UF>SP</UF></enderEmit></emit><rem><CNPJ>' + (o.de || EU) + '</CNPJ></rem><vPrest><vTPrest>' + (o.v || '30.50') + '</vTPrest></vPrest><imp><ICMS><ICMS00><CST>00</CST><vBC>30.50</vBC><pICMS>7.00</pICMS><vICMS>2.14</vICMS></ICMS00></ICMS></imp></infCte></CTe><protCTe><infProt><chCTe>' + k + '</chCTe><cStat>100</cStat></infProt></protCTe></cteProc>'; };
const cancela = (n) => { const k = KC(n); return '<procEventoCTe><eventoCTe><infEvento><chCTe>' + k + '</chCTe><tpEvento>110111</tpEvento><nSeqEvento>1</nSeqEvento><tpAmb>1</tpAmb><dhEvento>2026-12-25T09:00:00-03:00</dhEvento></infEvento></eventoCTe><retEventoCTe><infEvento><chCTe>' + k + '</chCTe><tpEvento>110111</tpEvento><nSeqEvento>1</nSeqEvento><tpAmb>1</tpAmb><cStat>135</cStat></infEvento></retEventoCTe></procEventoCTe>'; };
const zipa = (l) => { const z = new Zip(); for (const [nome, x] of l) z.addFile(nome, Buffer.from(x)); return z.toBuffer(); };
const nomes = (b) => new Zip(b).getEntries().map((e) => e.entryName).sort();
/* o pedido, como o ML aceita: nada a mais, nada a menos */
function conferePedido(p) {
  assert.deepStrictEqual(Object.keys(p).sort(), ['body', 'process_name', 'process_version']); assert.deepStrictEqual([p.process_name, p.process_version], ['cte', 1]);
  assert.deepStrictEqual(Object.keys(p.body).sort(), ['date_from', 'date_to', 'file_types', 'simple_folder'], 'o schema não aceita campo a mais');
  for (const k of ['date_from', 'date_to']) assert.ok(/^[0-9]{8}$/.test(p.body[k]), k); assert.ok(p.body.file_types.length >= 1 && p.body.file_types.every((x) => ['xml', 'pdf'].includes(x))); assert.ok(p.body.simple_folder === 'true' || p.body.simple_folder === 'false', 'é texto, não booleano');
}
function monta(o) {
  const x = Object.assign({ ms: T('2026-12-27T10:00:00'), dir: pasta(), zips: null, demora: 0, mais: null }, o), chamadas = [], corpos = [], ped = {}; let n = 0;
  const m = L.criar({ api: 'https://api.mercadolibre.com', dir: x.dir, agora: () => x.ms, dorme: async (ms) => { x.ms += ms; }, buscar: async (u, op) => {
    const q = u.replace('https://api.mercadolibre.com', ''); chamadas.push(op.method + ' ' + q.replace(/\?.*/, '')); if (x.erro) { const e = x.erro(op.method, q); if (e) return e; }
    if (op.method === 'POST') { const p = JSON.parse(op.body); conferePedido(p); corpos.push(p.body); const id = 'pedido-cte-' + (++n); ped[id] = x.ms; return R(201, { archive_id: id, status: 'PROCESSING' }); }
    const c = /^\/archives\/([^/?]+)(\/download)?\?process_name=cte&version=1/.exec(q); assert.ok(c, 'consulta com o processo e a versão do CT-e: ' + q); if (c[2]) return R(200, x.zips[Number(/zip_id=(\d+)/.exec(q)[1]) - 1]);
    if (x.ms - ped[c[1]] < x.demora) return R(200, { archive_id: c[1], status: 'PROCESSING' }); if (!x.zips) return R(200, Object.assign({ archive_id: c[1], status: 'EMPTY' }, x.mais)); return R(200, Object.assign({ archive_id: c[1], status: 'READY', zip_ids: x.zips.map((_, i) => i + 1) }, x.mais)); } });
  const baixar = (y) => m.baixarCte(Object.assign({ empresa: 'girassol', de: '20261224', ate: '20261225', token: 'tk', renovar: async () => null }, y));
  return { x, m, baixar, chamadas, corpos, disco: () => JSON.parse(fs.readFileSync(path.join(x.dir, 'ml-lote-pedidos.json'), 'utf8')) };
}
const log = console.log, warn = console.warn, quieto = (f) => { console.log = console.warn = () => {}; return Promise.resolve().then(f).finally(() => { console.log = log; console.warn = warn; }); };
(async () => { await quieto(async () => {
  /* ═══ A ═══ */
  { const t = monta({ zips: [zipa([['a/' + KC(1) + '-cte.xml', cte(1)], ['Canceladas/' + KC(2) + '-cte.xml', cte(2)], ['leia.txt', 'x'], ['eventos/ev.xml', cancela(3)]]), zipa([[KC(4) + '.xml', cte(4)]])] });
    const r = await t.baixar(); assert.strictEqual(r.parcial, null);
    assert.deepStrictEqual(nomes(r.buf), ['CT-e/1/Canceladas/' + KC(2) + '-cte.xml', 'CT-e/1/a/' + KC(1) + '-cte.xml', 'CT-e/1/eventos/ev.xml', 'CT-e/2/' + KC(4) + '.xml'], 'cada XML sai como veio, com a pasta');
    assert.deepStrictEqual(t.corpos, [{ date_from: '20261224', date_to: '20261225', file_types: ['xml'], simple_folder: 'true' }]); assert.deepStrictEqual(t.chamadas.filter((c) => /^POST/.test(c)).length, 1);
    const u = t.m.ultimoCte('girassol'); assert.deepStrictEqual([u.ctes, u.eventos, u.nao_abriram, u.parcial, u.de, u.ate], [3, 1, 0, null, '20261224', '20261225']); assert.ok(!/\d{44}/.test(JSON.stringify(u)) && u.como_veio['a/{chave}-cte.xml'] === 1, JSON.stringify(u.como_veio));
    assert.deepStrictEqual([t.m.ultimoCte('good'), t.m.ultimo('girassol')], [null, null], 'o das notas é outro'); assert.deepStrictEqual(t.disco().pedidos, {}, 'entregou: o pedido não fica'); }
  { const t = monta(); const r = await t.baixar(); assert.deepStrictEqual([r.parcial, nomes(r.buf), t.m.ultimoCte('girassol').ctes], [null, [], 0], 'período sem CT-e: zip vazio, e não erro'); }
  /* pediu CT-e e veio outra coisa, ou um arquivo corrompido: é dito */
  { const t = monta({ zips: [zipa([['x.xml', cte(1)], ['nf.xml', '<nfeProc><NFe><infNFe Id="NFe1"/></NFe></nfeProc>'], ['dentro.zip', 'PK']])] }); const r = await t.baixar(); assert.deepStrictEqual([nomes(r.buf).length, r.parcial], [1, '2 arquivos de CT-e do Mercado Livre não abriram']);
    const podre = zipa([['x.xml', cte(1)]]), i = podre.lastIndexOf(Buffer.from('PK\u0001\u0002')) + 16; podre.writeUInt32LE((podre.readUInt32LE(i) ^ 1) >>> 0, i); const u = monta({ zips: [podre] }), r2 = await u.baixar(); assert.deepStrictEqual([nomes(r2.buf), r2.parcial], [[], '1 arquivo de CT-e do Mercado Livre não abriu']); }
  { const t = monta({ zips: [zipa([['x.xml', cte(1)]])], mais: { partial: true } }); assert.strictEqual((await t.baixar()).parcial, 'o Mercado Livre mandou só uma parte dos CT-e deste período'); const u = monta({ mais: { partial: true } }); assert.ok(/só uma parte/.test((await u.baixar()).parcial), 'vazio pela metade não é vazio'); }
  /* ═══ B ═══ */
  { const t = monta({ zips: [zipa([['x.xml', cte(1)]])], demora: 40 * 60000 }); let r = await t.baixar({ prazoMs: 60000 }); assert.deepStrictEqual([r.ok, r.resultado], [false, 'transitorio_tente_de_novo']); assert.ok(/ainda está preparando/.test(r.detalhe)); const id = t.disco().pedidos['cte|girassol|20261224|20261225'].cte; assert.ok(id);
    t.x.ms += 45 * 60000; r = await t.baixar(); assert.ok(r.buf && t.chamadas.filter((c) => /^POST/.test(c)).length === 1, 'continua no MESMO pedido'); assert.deepStrictEqual(t.disco().pedidos, {}); }
  { const t = monta({ zips: [zipa([['x.xml', cte(1)]])], demora: 9e9 }); await t.baixar({ prazoMs: 60000 }); t.x.ms += 21 * 3600000; await t.baixar({ prazoMs: 60000 }); assert.strictEqual(t.chamadas.filter((c) => /^POST/.test(c)).length, 2, 'pedido velho demais: pede outro'); }
  /* o período que ainda não acabou: o pedido só serve enquanto o ML prepara (3 h) */
  { const t = monta({ ms: T('2026-12-25T10:00:00'), zips: [zipa([['x.xml', cte(1)]])], demora: 9e9 }); await t.baixar({ prazoMs: 60000 }); assert.strictEqual(t.disco().pedidos['cte|girassol|20261224|20261225'].fechado, false); t.x.ms += 4 * 3600000; await t.baixar({ prazoMs: 60000 }); assert.strictEqual(t.chamadas.filter((c) => /^POST/.test(c)).length, 2);
    const u = monta({ zips: [zipa([['x.xml', cte(1)]])], demora: 9e9 }); await u.baixar({ prazoMs: 60000 }); assert.strictEqual(u.disco().pedidos['cte|girassol|20261224|20261225'].fechado, true); u.x.ms += 2 * 3600000; await u.baixar({ prazoMs: 60000 }); assert.strictEqual(u.chamadas.filter((c) => /^POST/.test(c)).length, 1); }
  { const t = monta({ erro: (m) => (m === 'POST' ? R(403, { message: 'forbidden', error: 'x' }) : null) }); const r = await t.baixar(); assert.deepStrictEqual([r.ok, r.resultado, r.status_ml], [false, 'sem_permissao_403', 403]); assert.deepStrictEqual(t.disco().pedidos, {}, 'recusado: não guarda pedido');
    const u = monta({ erro: (m) => (m === 'POST' ? R(400, { message: 'date_to inválido' }) : null) }); assert.strictEqual((await u.baixar()).resultado, 'pedido_do_lote_400');
    const v = monta({ erro: () => R(429, Buffer.from(''), { 'retry-after': '900' }) }), r3 = await v.baixar(); assert.deepStrictEqual([r3.resultado, r3.retryAfterS], ['transitorio_tente_de_novo', 900]); }
  { const t = monta({ erro: (m, q) => (m === 'GET' && !/download/.test(q) ? R(200, { status: 'FAILED' }) : null) }); const r = await t.baixar(); assert.deepStrictEqual([r.resultado, t.disco().pedidos], ['lote_falhou', {}], 'falhou de vez: a próxima pede outro'); }
  for (const [de, ate] of [['20261301', '20261302'], ['2026-12-24', '20261225'], ['20261225', '20261224'], [undefined, '20261225']]) { const t = monta(); const r = await t.baixar({ de, ate }); assert.deepStrictEqual([r.ok, r.resultado, t.chamadas.length], [false, 'periodo_invalido', 0]); }
  /* ═══ C ═══ */
  const z = zipa([['x/' + KC(1) + '.xml', cte(1)], ['x/' + KC(2) + '.xml', cte(2, { v: '10.00' })], ['Canceladas/' + KC(3) + '.xml', cte(3)], ['x/outro.xml', cte(5, { de: '55666777000199' })], ['ev/c.xml', cancela(2)]]); const urls = []; let resp = null;
  MF._interno._trocarManagersMLParaTeste({ girassol: () => ({ garantirTokenML: async () => 'tk' }) });
  MF._interno._trocarFetchParaTeste(async (u, op) => { if (/users\/me/.test(u)) return { status: 200, text: async () => '{"id":7}' }; if (resp) return resp(u, op); urls.push((op && op.method) === 'POST' ? 'POST ' + op.body : u.replace('https://api.mercadolibre.com', ''));
    if ((op && op.method) === 'POST') { conferePedido(JSON.parse(op.body)); return R(201, { archive_id: 'arquivo-cte', status: 'PROCESSING' }); } return /\/download/.test(u) ? R(200, z) : R(200, { archive_id: 'arquivo-cte', status: 'READY', zip_ids: [1] }); });
  const b = await MF.ctesDoPeriodo('girassol', '20261224', '20261225'); assert.ok(b.ok && Buffer.isBuffer(b.buf) && b.parcial === null); assert.deepStrictEqual(JSON.parse(urls[0].slice(5)), { process_name: 'cte', process_version: 1, body: { date_from: '20261224', date_to: '20261225', file_types: ['xml'], simple_folder: 'true' } });
  assert.ok(urls.slice(1).every((u) => /process_name=cte&version=1/.test(u)), urls.join(' ')); assert.strictEqual(MF.ultimoLoteCte('girassol').ctes, 4);
  { const [a, c] = await Promise.all([MF.ctesDoPeriodo('girassol', '20261224', '20261225'), MF.notasDoPeriodo('girassol', '20261224', '20261225')]); assert.deepStrictEqual([a.ok, c.ok, c.passa], [true, false, true], 'uma leitura por conta: CT-e e notas não rodam juntos'); }
  for (const a of [['ninguem', '20261224', '20261225'], ['girassol', '20261225', '20261224']]) assert.strictEqual((await MF.ctesDoPeriodo(...a)).passa, false);
  resp = () => R(403, { message: 'forbidden' }); { const r = await MF.ctesDoPeriodo('girassol', '20261224', '20261225'); assert.deepStrictEqual([r.ok, r.passa, r.resultado], [false, false, 'sem_permissao_403']); } resp = null;
  /* a leitura de verdade: soma em Fretes contratados; o de outro tomador é recusado; o cancelado (pelo evento ou pela pasta) não soma */
  { const d = pasta(), im = await N.importar(d, '11222333', [{ nome: 'mercado-livre-cte.zip', conteudo: b.buf }]); assert.deepStrictEqual([im.novas, im.eventos, im.recusados_total, /contratado por outra empresa/.test(im.recusados[0].erro)], [3, 2, 1, true]);
    const m = N.doMes(d, '2026-12'), f = m.grupos.find((g) => g.id === 'frete'); assert.deepStrictEqual([m.notas, m.fora.canceladas, f.notas, f.valor, f.impostos.icms, f.nome], [1, 2, 1, 3050, 214, 'Fretes contratados']);
    const de = await N.importar(d, '11222333', [{ nome: 'mercado-livre-cte.zip', conteudo: b.buf }]); assert.deepStrictEqual([de.novas, de.eventos], [0, 0], 'repetir o dia não repete o CT-e'); }
  /* ═══ D ═══ */
  const SP = (t) => Date.parse(t + ':00-03:00'), BOM = { novas: 2, trocadas: 0, eventos: 1, recusados_total: 0, recusados: [] }, okN = () => ({ ok: true, buf: Buffer.from('PK') });
  function peca(o) {
    const x = Object.assign({ ms: SP('2027-01-01T10:00'), nf: okN, cte: okN, imp: (nome) => (nome === 'mercado-livre-cte.zip' ? Object.assign({}, BOM, { novas: 3, trocadas: 1 }) : BOM), dir: pasta(), feito: '2026-12-30' }, o), nfs = [], ctes = [], lidos = [];
    if (x.feito) fs.writeFileSync(path.join(x.dir, 'dre-notas-ml.json'), JSON.stringify({ feito_ate: x.feito }));
    const op = { empresa: 'x', dir: x.dir, raiz: () => '11222333', sozinho: () => x.sozinho !== false, desde: x.desde, agora: () => x.ms, dorme: async () => { if (x.naPausa) x.naPausa(); }, baixar: async (a, c) => { nfs.push(a.slice(5) + '>' + c.slice(5)); return x.nf(a, c); }, importar: async (dir, cnpj, arqs) => { lidos.push(arqs[0].nome); return x.imp(arqs[0].nome, arqs[0].conteudo, dir, cnpj); } };
    if (!x.semCte) op.baixarCte = async (a, c) => { ctes.push(a.slice(5) + '>' + c.slice(5)); return x.cte(a, c); };
    return { x, p: M.criar(op), nfs, ctes, lidos };
  }
  /* (de 24/12 a 31/12: quatro pedaços de 2 dias) */
  { const t = peca(); await t.p.passada(); const e = t.p.estado(); assert.deepStrictEqual(t.ctes, t.nfs, 'os CT-e dos mesmos dias das notas'); assert.deepStrictEqual([t.nfs.length, t.lidos.slice(0, 2), e.ultima.fretes, e.ultima.novas, e.faltam_cte, e.faltam, e.feito_ate, e.pedido], [4, ['mercado-livre.zip', 'mercado-livre-cte.zip'], 16, 8, {}, {}, '2026-12-31', null]); }
  /* quem passa só o `baixar` das notas fica sem CT-e, e não acusa falta do que não pede */
  { const t = peca({ semCte: true }); await t.p.passada(); const e = t.p.estado(); assert.deepStrictEqual([t.nfs.length, t.ctes.length, e.ultima.fretes, e.faltam_cte, t.lidos.includes('mercado-livre-cte.zip')], [4, 0, null, {}, false]); }
  /* a recusa (a conta sem permissão, o schema que mudou): não espera nem tenta 3 vezes, não segura a nota, e fica dito no dia */
  { const t = peca({ cte: () => ({ ok: false, passa: false, resultado: 'sem_permissao_403', detalhe: 'forbidden' }) }); await t.p.passada(); const e = t.p.estado();
    assert.deepStrictEqual([t.nfs.length, t.ctes.length, e.pedido, e.espera_ate, e.erro, e.faltam, e.feito_ate, Object.keys(e.faltam_cte).length, e.ultima.novas, e.ultima.fretes], [4, 4, null, null, null, {}, '2026-12-31', 8, 8, 0]); assert.ok(/sem_permissao_403/.test(e.faltam_cte['2026-12-24']));
    t.x.cte = okN; t.x.ms = SP('2027-01-02T06:00'); await t.p.passada(); assert.deepStrictEqual(Object.keys(t.p.estado().faltam_cte), ['2026-12-24'], 'veio na repassada dos 7 dias: deixa de faltar; o dia de antes segue dito'); t.p.pedir('2026-12', 'chefe'); while (t.p.estado().rodando) await new Promise((s) => setImmediate(s)); assert.deepStrictEqual(t.p.estado().faltam_cte, {}, 'o mês pedido na tela traz o resto'); }
  /* a falha que passa: espera, tenta 3 vezes SEM puxar as notas de novo, e aí anda */
  { let n = 0; const t = peca({ cte: () => (++n <= 3 ? { ok: false, passa: true, resultado: 'transitorio_tente_de_novo', detalhe: 'o Mercado Livre ainda está preparando o arquivo', retryAfterS: 3600 } : okN()) }); await t.p.passada(); let e = t.p.estado();
    assert.deepStrictEqual([t.nfs, t.ctes, e.pedido.de, e.erro, e.espera_ate, Object.keys(e.faltam_cte).length], [['12-24>12-25'], ['12-24>12-25'], '2026-12-24', 'CT-e: o Mercado Livre ainda está preparando o arquivo', t.x.ms + 3600000, 0]);
    t.x.ms += 3600001; await t.p.passada(); assert.deepStrictEqual([t.nfs.length, t.ctes.length, t.p.estado().pedido.de], [1, 2, '2026-12-24'], 'a 2ª tentativa é só do CT-e'); t.x.ms += 3600001; await t.p.passada(); e = t.p.estado();
    assert.deepStrictEqual([t.nfs.length, t.ctes.length, e.pedido.de, Object.keys(e.faltam_cte), e.faltam, e.espera_ate], [1, 3, '2026-12-26', ['2026-12-24', '2026-12-25'], {}, t.x.ms + 3600000], 'na 3ª desiste daquele pedaço, mas a espera que o ML pediu vale pro seguinte (Codex #2570)');
    assert.ok(/pediu pra esperar/.test(t.p.pedir('2026-12').erro)); t.x.ms += 3600001; await t.p.passada(); e = t.p.estado(); assert.deepStrictEqual([t.nfs.length, t.ctes.length, e.pedido, e.ultima.fretes, e.espera_ate], [4, 6, null, 12, null], 'passada a espera, os outros seguem'); }
  /* a espera pedida no ÚLTIMO pedaço: o pedido acaba, e nem o de amanhã nem o da tela começam antes da hora */
  { const t = peca({ cte: (a) => (a === '2026-12-30' ? { ok: false, passa: true, resultado: 'transitorio_tente_de_novo', retryAfterS: 100000 } : okN()) }); for (let i = 0; i < 3; i++) { await t.p.passada(); t.x.ms += 100001000; } t.x.ms -= 100001000; const fim = t.x.ms + 100000000;
    assert.deepStrictEqual([t.p.estado().pedido, t.nfs.length], [null, 4]); t.x.ms = fim - 60000; assert.ok(SP('2027-01-04T05:00') < t.x.ms); await t.p.passada(); assert.strictEqual(t.nfs.length, 4, 'antes da hora do ML, nada novo'); assert.strictEqual(t.p.pedir('2026-12').status, 409);
    t.x.ms = fim + 1000; await t.p.passada(); assert.ok(t.nfs.length > 4, 'depois, a rodada do dia começa'); }
  /* sem o ML pedir espera, desistir do CT-e não segura nada */
  { let n = 0; const t = peca({ cte: () => (++n <= 3 ? { ok: false, passa: true, resultado: 'erro', detalhe: 'caiu' } : okN()) }); for (let i = 0; i < 3; i++) { await t.p.passada(); t.x.ms += 1800001; } const e = t.p.estado(); assert.deepStrictEqual([e.pedido, e.espera_ate, t.nfs.length], [null, null, 4]); }
  /* a contagem das tentativas do CT-e não herda as da nota */
  { let nf = 0, ct = 0; const t = peca({ nf: () => (++nf <= 2 ? { ok: false, passa: false, resultado: 'pedido_do_lote_400', detalhe: 'x' } : okN()), cte: () => (++ct <= 2 ? { ok: false, passa: true, resultado: 'erro', detalhe: 'caiu' } : okN()) });
    for (let i = 0; i < 6; i++) { await t.p.passada(); t.x.ms += 1800001; } const e = t.p.estado(); assert.deepStrictEqual([e.pedido, e.faltam_cte, e.faltam], [null, {}, {}], JSON.stringify(e)); }
  /* pela metade, estragado, recusado pelo tomador, e o que estoura */
  { const t = peca({ cte: () => ({ ok: true, buf: Buffer.from('PK'), parcial: 'o Mercado Livre mandou só uma parte dos CT-e deste período' }) }); await t.p.passada(); const e = t.p.estado(); assert.deepStrictEqual([e.pedido, e.faltam, e.faltam_cte['2026-12-31'], t.lidos.filter((x) => /cte/.test(x)).length], [null, {}, 'o Mercado Livre mandou só uma parte dos CT-e deste período', 4], 'o que veio foi guardado'); }
  { const t = peca({ imp: (nome) => (nome === 'mercado-livre-cte.zip' ? Object.assign({}, BOM, { estrago: 'este zip não abriu' }) : BOM) }); await t.p.passada(); assert.ok(/CT-e do Mercado Livre veio estragado: este zip não abriu/.test(t.p.estado().faltam_cte['2026-12-24'])); assert.deepStrictEqual(t.p.estado().faltam, {}); }
  { const t = peca({ imp: (nome) => (nome === 'mercado-livre-cte.zip' ? { novas: 1, trocadas: 0, eventos: 0, recusados_total: 2, recusados: [{ nome: 'a', erro: 'o frete foi contratado por outra empresa: o crédito não é desta' }] } : BOM) }); await t.p.passada(); const e = t.p.estado();
    assert.deepStrictEqual([e.faltam_cte['2026-12-24'], e.ultima.fretes, e.ultima.recusadas, e.faltam], ['2 CT-e não entraram: o frete foi contratado por outra empresa: o crédito não é desta', 4, 0, {}], 'o CT-e recusado não conta nas notas recusadas'); }
  { const t = peca({ cte: () => { throw new Error('caiu'); } }); await t.p.passada(); assert.ok(/^CT-e: .*caiu/.test(t.p.estado().erro) && t.p.estado().pedido.de === '2026-12-24'); const u = peca({ imp: (nome) => (nome === 'mercado-livre-cte.zip' ? { erro: 'disco cheio', status: 500 } : BOM) }); await u.p.passada(); assert.strictEqual(u.p.estado().erro, 'CT-e: disco cheio'); }
  /* a nota recusada no dia continua dita, com o CT-e certo; e sem as notas o CT-e não é pedido nem parece conferido */
  { const t = peca({ imp: (nome) => (nome === 'mercado-livre-cte.zip' ? BOM : Object.assign({}, BOM, { recusados_total: 1, recusados: [{ nome: 'a', erro: 'e1' }] })) }); await t.p.passada(); const e = t.p.estado(); assert.deepStrictEqual([e.faltam['2026-12-24'], e.faltam_cte], ['1 nota não entrou: e1', {}]); }
  { const t = peca({ nf: () => ({ ok: false, passa: false, resultado: 'pedido_do_lote_400', detalhe: 'x' }) }); for (let i = 0; i < 14; i++) { await t.p.passada(); t.x.ms += 1800001; } const e = t.p.estado();
    assert.deepStrictEqual([t.ctes.length, e.pedido, e.faltam_cte['2026-12-24']], [0, null, 'as notas deste dia não vieram, e o CT-e não foi pedido']); assert.ok(/pedido_do_lote_400/.test(e.faltam['2026-12-24'])); }
  /* de ponta a ponta: o zip do ML de mentira, a leitura de verdade e o mês */
  { const t = peca({ cte: () => ({ ok: true, buf: b.buf, parcial: null }), nf: () => ({ ok: true, buf: zipa([]) }), imp: (nome, conteudo, dir, cnpj) => N.importar(dir, cnpj, [{ nome, conteudo }]) }); await t.p.passada(); const e = t.p.estado(), f = N.doMes(t.x.dir, '2026-12').grupos.find((g) => g.id === 'frete');
    assert.deepStrictEqual([f.notas, f.valor, e.ultima.fretes], [1, 3050, 3]); assert.ok(/1 CT-e não entrou: o frete foi contratado por outra empresa/.test(e.faltam_cte['2026-12-24'])); }
  /* ═══ E ═══ */
  const acabar = async (t) => { while (t.p.estado().rodando) await new Promise((s) => setImmediate(s)); };
  /* depois da rodada do dia, tudo desde janeiro de 2026 — uma vez */
  { const t = peca({ desde: '2026-01-01' }); assert.strictEqual(t.p.estado().antigos, '2026-01-01', 'ainda não começou: é dito'); await t.p.passada(); assert.deepStrictEqual([t.nfs.length, t.nfs[0], t.p.estado().antigos], [4, '12-24>12-25', '2026-01-01'], 'primeiro a rodada do dia');
    await t.p.passada(); const e = t.p.estado(); assert.deepStrictEqual([t.nfs[4], t.nfs[t.nfs.length - 1], t.nfs.length, t.ctes.length, e.antigos, e.pedido, e.feito_ate, e.ultima.de, e.ultima.ate], ['01-01>01-02', '12-31>12-31', 4 + 183, 4 + 183, null, null, '2026-12-31', '2026-01-01', '2026-12-31']);
    await t.p.passada(); t.x.ms = SP('2027-01-01T23:00'); await t.p.passada(); assert.strictEqual(t.nfs.length, 187, 'uma vez só'); }
  /* o ML só entrega 18 meses: começa no que ele ainda tem; quem não puxa sozinho, ou não tem `desde`, não busca antigo nenhum */
  { const t = peca({ desde: '2026-01-01', ms: SP('2028-03-10T10:00'), feito: '2028-03-09' }); await t.p.passada(); await t.p.passada(); assert.strictEqual(t.nfs.find((x) => /^10-01/.test(x)), '10-01>10-02'); assert.ok(!t.nfs.some((x) => /^0[1-9]-.*>0[1-9]/.test(x) && t.nfs.indexOf(x) < t.nfs.indexOf('10-01>10-02') && t.nfs.indexOf(x) > 3), t.nfs.slice(0, 8).join(' '));
    const u = peca({ desde: '2026-01-01', sozinho: false }); await u.p.passada(); await u.p.passada(); assert.deepStrictEqual([u.nfs.length, u.p.estado().antigos], [0, null]); const v = peca(); await v.p.passada(); await v.p.passada(); assert.deepStrictEqual([v.nfs.length, v.p.estado().antigos], [4, null]);
    assert.throws(() => M.criar({ empresa: 'x', dir: pasta(), raiz: () => '1', sozinho: () => true, desde: 'janeiro' }), /desde/); }
  /* o deploy no meio dos antigos: continua de onde parou, não de janeiro */
  { let n = 0; const t = peca({ desde: '2026-01-01', naPausa: () => { if (++n === 3 + 3) throw new Error('deploy'); } }); await t.p.passada(); await assert.rejects(t.p.passada()); const u = peca({ desde: '2026-01-01', dir: t.x.dir, feito: null }); await u.p.passada(); assert.strictEqual(u.nfs[0], '01-07>01-08'); assert.strictEqual(u.p.estado().antigos, null); }
  /* as datas que a pessoa quiser */
  { const t = peca({ feito: null, sozinho: false }); assert.deepStrictEqual(t.p.pedir({ de: '2026-12-10', ate: '2026-12-12' }, 'chefe'), { ok: true, de: '2026-12-10', ate: '2026-12-12' }); await acabar(t); assert.deepStrictEqual([t.nfs, t.ctes, t.p.estado().ultima.de, t.p.estado().ultima.ate], [['12-10>12-11', '12-12>12-12'], ['12-10>12-11', '12-12>12-12'], '2026-12-10', '2026-12-12']);
    assert.deepStrictEqual(t.p.pedir({ de: '2026-12-30', ate: '2027-02-15' }, 'chefe'), { ok: true, de: '2026-12-30', ate: '2026-12-31' }, 'vai até ontem'); await acabar(t); assert.strictEqual(t.p.pedir('2026-11', 'chefe').ate, '2026-11-30', 'o mês inteiro continua valendo'); await acabar(t);
    for (const [d, de, ate] of [[/início é depois/, '2026-12-12', '2026-12-10'], [/até ontem/, '2027-01-01', '2027-01-02'], [/18 meses.*01\/08\/2025/, '2025-07-31', '2025-08-02'], [/data inválida/, '2026-02-30', '2026-03-01'], [/data inválida/, '2026-12-01', undefined], [/data inválida/, '2026-12-1', '2026-12-02'], [/data inválida/, 20261201, '2026-12-02']]) { const r = t.p.pedir({ de, ate }, 'chefe'); assert.ok(r.status === 400 && d.test(r.erro), JSON.stringify(r)); }
    assert.strictEqual(t.p.pedir({ de: '2025-08-01', ate: '2025-08-01' }, 'chefe').ok, true, 'o 1º dia que o ML ainda tem'); await acabar(t); assert.strictEqual(t.p.pedir({}, 'chefe').status, 400); assert.strictEqual(t.p.pedir(null, 'chefe').status, 400); }
  /* o pedido da tela NO MEIO dos antigos passa na frente quando o pedaço acaba, e os antigos continuam depois de onde estavam */
  { let n = 0, r = null; const t = peca({ desde: '2026-01-01', feito: '2026-12-31', naPausa: () => { if (++n === 2) { assert.strictEqual(t.p.estado().so_antigos, true); r = t.p.pedir({ de: '2026-06-10', ate: '2026-06-11' }, 'chefe'); } } }); fs.writeFileSync(path.join(t.x.dir, 'dre-notas-ml.json'), JSON.stringify({ feito_ate: '2026-12-31', noite: '2027-01-01' }));
    await t.p.passada(); assert.deepStrictEqual(r, { ok: true, de: '2026-06-10', ate: '2026-06-11', depois: true }); assert.deepStrictEqual(t.nfs, ['01-01>01-02', '01-03>01-04', '06-10>06-11']); assert.strictEqual(t.p.estado().ultima.ate, '2026-06-11');
    assert.ok(!fs.existsSync(path.join(t.x.dir, 'dre-notas-ml-na-frente.json'))); await t.p.passada(); assert.deepStrictEqual([t.nfs[3], t.p.estado().antigos, t.nfs.length], ['01-05>01-06', null, 3 + 181], 'os antigos seguem de 05/01'); }
  /* o pedido guardado sobrevive ao deploy; e pedido da tela com a rodada do dia rodando continua sendo um por vez */
  { const d = pasta(); fs.writeFileSync(path.join(d, 'dre-notas-ml.json'), JSON.stringify({ feito_ate: '2026-12-31', noite: '2027-01-01', antigos: '2026-01-01', antigos_falta: '2026-12-20' })); fs.writeFileSync(path.join(d, 'dre-notas-ml-na-frente.json'), JSON.stringify({ de: '2026-03-01', ate: '2026-03-01', por: 'chefe' }));
    const t = peca({ desde: '2026-01-01', dir: d, feito: null }); await t.p.passada(); assert.deepStrictEqual([t.nfs, t.p.estado().antigos], [['03-01>03-01'], '2026-12-20']); await t.p.passada(); assert.strictEqual(t.nfs[1], '12-20>12-21');
    fs.writeFileSync(path.join(d, 'dre-notas-ml-na-frente.json'), '{"de":"x"}'); await t.p.passada(); assert.ok(!fs.existsSync(path.join(d, 'dre-notas-ml-na-frente.json')), 'o estragado some');
    let r = null, n = 0; const u = peca({ naPausa: () => { if (++n === 1) r = u.p.pedir({ de: '2026-06-10', ate: '2026-06-11' }, 'chefe'); } }); await u.p.passada(); assert.strictEqual(r.status, 409); assert.ok(!fs.existsSync(path.join(u.x.dir, 'dre-notas-ml-na-frente.json'))); }
  /* o pedido guardado não atropela o pedido da tela que veio depois dele: espera a vez */
  { const d = pasta(); fs.writeFileSync(path.join(d, 'dre-notas-ml.json'), JSON.stringify({ feito_ate: '2026-12-31', noite: '2027-01-01', pedido: { de: '2026-12-10', ate: '2026-12-10', inicio: '2026-12-10', novas: 0, cancelamentos: 0, recusadas: 0, porque: [], por: 'chefe' } })); fs.writeFileSync(path.join(d, 'dre-notas-ml-na-frente.json'), JSON.stringify({ de: '2026-03-01', ate: '2026-03-01', por: 'chefe' }));
    const t = peca({ dir: d, feito: null }); await t.p.passada(); assert.deepStrictEqual(t.nfs, ['12-10>12-10', '03-01>03-01']); }
  /* os antigos esperando o ML (não rodando): o pedido da tela entra na hora, e os antigos voltam depois */
  { let ruim = true; const t = peca({ desde: '2026-01-01', nf: () => (ruim ? { ok: false, passa: true, resultado: 'erro', detalhe: 'caiu' } : okN()) }); fs.writeFileSync(path.join(t.x.dir, 'dre-notas-ml.json'), JSON.stringify({ feito_ate: '2026-12-31', noite: '2027-01-01' })); await t.p.passada(); assert.strictEqual(t.p.estado().pedido.de, '2026-01-01'); ruim = false;
    assert.strictEqual(t.p.pedir({ de: '2026-06-10', ate: '2026-06-10' }, 'chefe').depois, undefined); await acabar(t); assert.deepStrictEqual([t.nfs[1], t.p.estado().antigos], ['06-10>06-10', '2026-01-01']); await t.p.passada(); assert.strictEqual(t.p.estado().antigos, null); }
}); dirs.forEach((x) => fs.rmSync(x, { recursive: true, force: true })); console.log('✓ CT-e do Mercado Livre sozinho: o pedido como o schema aceita, o zip, a espera, o que dá errado, a soma em Fretes contratados e a nota que nunca fica esperando'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
