'use strict';
/* 23/12/2026 — OS ANEXOS DO DRE (docs/NORTE-DRE.md, D3): lib/dre-anexos, a lista no lançamento (lib/dre-lancamentos) e as rotas, com o
   código de produção num servidor http de verdade.
     A  o tipo sai do conteúdo; o nome de fora é só texto (nunca caminho);
     B  enviar, baixar byte a byte, tirar (a lista e o arquivo); a ocorrência do que se repete vira lançamento ao receber o anexo;
     C  recusado não deixa rastro: outro tipo, grande demais (dito antes ou descoberto no meio), envio interrompido, rev velha, 11º anexo,
        outro site, dados ruins; a rota comum não inventa anexo;
     D  a lista que não grava leva o arquivo junto; o arquivo que não grava não entra na lista; o arquivo do D2 (sem anexos) continua lendo;
     E  só admin: o estoquista não envia nem baixa; o lançamento apagado guarda os anexos dele. */
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const DA = require('../lib/dre-anexos');
const DL = require('../lib/dre-lancamentos');
const { json, readBody } = require('../lib/http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drea-'));
const pasta = path.join(dir, 'dre-anexos');
const vigia = setTimeout(() => { console.error('FALHOU: o teste travou'); process.exit(1); }, 60000);
const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from([0, 255, 10, 13, 128]), Buffer.alloc(200, 7)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
const noDisco = () => (fs.existsSync(pasta) ? fs.readdirSync(pasta).sort() : []);

(async () => {
  /* ═══ A ═══ */
  assert.deepStrictEqual([PDF, Buffer.concat([Buffer.from('lixo\n'), PDF]), PNG, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]), Buffer.from('RIFF1234WEBPVP8 ')].map(DA.extensaoDe), ['pdf', 'pdf', 'png', 'jpg', 'webp']);
  assert.deepStrictEqual([Buffer.from('<html><script>alert(1)</script></html>'), Buffer.from('PK\u0003\u0004 uma planilha qualquer'), Buffer.from('<svg xmlns="x"></svg>'), Buffer.from('%PDF'), Buffer.alloc(0), 'texto', Buffer.concat([Buffer.alloc(2000, 32), PDF])].map(DA.extensaoDe), Array(7).fill(null));
  assert.deepStrictEqual(['../../etc/passwd', 'C:\\x\\Boleto dez.PDF', 'nota.pdf.html', '', null, '...', 'a\u202egpj.exe', 'x'.repeat(300) + '.pdf', 'Comprovante – São João (2ª via).jpeg'].map((x) => DA.nomeLimpo(x, 'pdf')),
    ['passwd.pdf', 'Boleto dez.pdf', 'nota.pdf.pdf', 'anexo.pdf', 'anexo.pdf', 'anexo.pdf', 'a gpj.pdf', 'x'.repeat(80) + '.pdf', 'Comprovante – São João (2ª via).pdf']);
  for (const [id, ext] of [['../A1', 'pdf'], ['A1/../../x', 'pdf'], ['A0', 'pdf'], ['L1', 'pdf'], ['A1', 'exe'], ['A1', 'toString']]) assert.throws(() => DA.caminho(dir, id, ext), /anexo inválido/);

  /* o servidor: as rotas de produção com o http de verdade */
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', marca: { LOGO: 'data:,', PREFIXO: '/g', NOME: 'G' }, CACHE_DIR: dir, ligado: true, agora: () => Date.parse('2026-12-23T12:00:00Z'), json, readBody, validarSessao: (c) => c || null, souAdmin: (n) => n === 'chefe', lerChaveAdmin: () => '' });
  const srv = http.createServer((req, res) => { rota(req, res, new URL(req.url, 'http://x'), req.method).catch((e) => { console.error(e); res.writeHead(500); res.end(); }); });
  await new Promise((s) => srv.listen(0, '127.0.0.1', s));
  const porta = srv.address().port;
  const pedir = (method, p, corpo, headers) => new Promise((ok) => {
    const r = http.request({ host: '127.0.0.1', port: porta, path: '/g' + p, method, headers: Object.assign({ cookie: 'chefe' }, headers) }, (res) => { const b = []; res.on('data', (c) => b.push(c)); res.on('end', () => { const buf = Buffer.concat(b); let j = null; try { j = JSON.parse(buf.toString()); } catch (e) { /* arquivo */ } ok({ st: res.statusCode, h: res.headers, buf, j }); }); });
    r.on('error', (e) => ok({ st: 0, erro: e.code }));
    if (corpo) r.write(corpo); r.end();
  });
  const gravar = (c) => pedir('POST', '/dre-lancamentos-gravar', JSON.stringify(c));
  const dados = (o) => Object.assign({ categoria: 'aluguel', socio: null, fornecedor: '', descricao: 'Aluguel', centavos: 1000, mes: '2026-12', vencimento: null, status: 'previsto', obs: '' }, o);
  const enviar = (l, corpo, o, headers) => pedir('POST', '/dre-anexo-enviar', corpo, Object.assign({ 'x-dre-anexo': encodeURIComponent(JSON.stringify(Object.assign({ id: l.id, rev: l.rev, tipo: 'nf', nome: 'NF são 12.pdf' }, o))) }, headers));
  const log = console.log, avisos = console.warn, logs = []; console.log = (t) => logs.push(String(t)); console.warn = (t) => logs.push(String(t));
  try {
    /* ═══ B ═══ */
    let l = (await gravar({ acao: 'criar', pedido: 'anexos-01', dados: dados(), repete: true })).j.lancamento;
    let r = await enviar(l, PDF); assert.strictEqual(r.st, 200, r.buf.toString());
    l = r.j.lancamento;
    assert.deepStrictEqual(l.anexos, [{ id: 'A1', nome: 'NF são 12.pdf', tipo: 'nf', ext: 'pdf', bytes: PDF.length, em: '2026-12-23T12:00:00.000Z', por: 'chefe' }]);
    assert.ok(l.rev === 2 && l.historico[1].acao === 'anexou' && l.historico[1].anexo === 'NF são 12.pdf');
    r = await enviar(l, PNG, { tipo: 'comprovante', nome: 'engano.pdf' }); l = r.j.lancamento; assert.strictEqual(l.anexos[1].nome, 'engano.png', 'a extensão é a do conteúdo');
    assert.deepStrictEqual(noDisco(), ['A1.pdf', 'A2.png']);
    r = await pedir('GET', '/dre-anexo?id=' + l.id + '&anexo=A1');
    assert.ok(r.st === 200 && r.buf.equals(PDF), 'byte a byte');
    assert.deepStrictEqual([r.h['content-type'], r.h['x-content-type-options'], r.h['cache-control'], r.h['content-disposition']], ['application/pdf', 'nosniff', 'private, no-store', "inline; filename=\"A1.pdf\"; filename*=UTF-8''NF%20s%C3%A3o%2012.pdf"]);
    r = await gravar({ acao: 'desanexar', id: l.id, rev: l.rev, anexo: 'A2' }); l = r.j.lancamento;
    assert.ok(r.st === 200 && l.anexos.length === 1 && l.historico[3].anexo === 'engano.png'); assert.deepStrictEqual(noDisco(), ['A1.pdf']);
    assert.strictEqual((await pedir('GET', '/dre-anexo?id=' + l.id + '&anexo=A2')).st, 404);
    assert.strictEqual((await gravar({ acao: 'desanexar', id: l.id, rev: l.rev, anexo: 'A2' })).st, 409);
    r = await enviar({ id: 'R1@2027-01', rev: 0 }, PNG); assert.ok(r.st === 200 && /^L\d+$/.test(r.j.lancamento.id) && r.j.lancamento.ocorre === '2027-01' && r.j.lancamento.status === 'previsto');
    assert.strictEqual(DL.ler(DL.arquivo(dir)).dados.lancamentos.length, 2);
    assert.strictEqual(r.j.lancamento.anexos[0].id, 'A3', 'o número do que foi tirado não volta');

    /* ═══ C ═══ */
    const antes = fs.readFileSync(DL.arquivo(dir), 'utf8'), disco = noDisco();
    const nao = async (p, st, re) => { const x = await p; assert.strictEqual(x.st, st, JSON.stringify(x.j)); assert.ok(re.test(x.j.erro), x.j.erro); };
    await nao(enviar(l, Buffer.from('<html>oi</html>')), 415, /só PDF ou imagem/);
    await nao(enviar(l, null), 415, /só PDF/);
    await nao(enviar({ id: l.id, rev: 1 }, PDF), 409, /outra pessoa/); await nao(enviar({ id: 'L99', rev: 1 }, PDF), 404, /não encontrado/);
    await nao(enviar(l, PDF, { tipo: 'toString' }), 400, /diga o que é/);
    await nao(enviar(l, PDF, {}, { origin: 'https://outro.site' }), 403, /outra origem/);
    await nao(pedir('POST', '/dre-anexo-enviar', PDF), 400, /faltam os dados/); await nao(pedir('POST', '/dre-anexo-enviar', PDF, { 'x-dre-anexo': '%' }), 400, /faltam os dados/);
    await nao(gravar({ acao: 'anexar', id: l.id, rev: l.rev, anexo: { nome: 'x', tipo: 'nf', ext: 'pdf', bytes: 9 } }), 400, /ação desconhecida/);
    { const x = await enviar(l, null, {}, { 'content-length': String(DA.MAX_BYTES + 1) }); assert.ok(x.st === 413 && x.h.connection === 'close' && /passa de 10 MB/.test(x.j.erro), 'dito grande: recusa sem ler'); }
    /* sem dizer o tamanho (chunked): descobre no meio */
    { const { EventEmitter } = require('events'); const q = Object.assign(new EventEmitter(), { headers: {} }); const p = DA.receber(q, 10); q.emit('data', Buffer.alloc(8)); q.emit('data', Buffer.alloc(8)); q.emit('end');
      await assert.rejects(p, (e) => e.status === 413);
      const q2 = Object.assign(new EventEmitter(), { headers: {} }); const p2 = DA.receber(q2, 10); q2.emit('data', Buffer.alloc(8)); q2.emit('end'); q2.emit('close'); assert.strictEqual((await p2).length, 8);
      const q3 = Object.assign(new EventEmitter(), { headers: {} }); const p3 = DA.receber(q3, 10); q3.emit('data', Buffer.alloc(8)); q3.emit('close'); await assert.rejects(p3, /interrompido/); }
    /* a conexão cai no meio de um PDF: nada entra */
    await new Promise((s) => { const c = net.connect(porta, '127.0.0.1', () => { c.write('POST /g/dre-anexo-enviar HTTP/1.1\r\nHost: x\r\nCookie: chefe\r\nx-dre-anexo: ' + encodeURIComponent(JSON.stringify({ id: l.id, rev: l.rev, tipo: 'nf', nome: 'x' })) + '\r\nContent-Length: 5000\r\n\r\n%PDF-1.7 pela metade'); setTimeout(() => { c.destroy(); setTimeout(s, 150); }, 100); }); c.on('error', () => {}); });
    assert.strictEqual(fs.readFileSync(DL.arquivo(dir), 'utf8'), antes, 'recusado não grava'); assert.deepStrictEqual(noDisco(), disco, 'nem deixa arquivo');

    /* ═══ D ═══ */
    { const rename = fs.renameSync, falhar = (re) => { fs.renameSync = (de, para) => { if (re.test(para)) { const e = new Error('cheio'); e.code = 'ENOSPC'; throw e; } return rename(de, para); }; };
      try { falhar(/dre-lancamentos\.json$/); await nao(enviar(l, PDF), 500, /não gravou o lançamento \(ENOSPC\)/); falhar(/dre-anexos/); await nao(enviar(l, PDF), 500, /não guardou o anexo \(ENOSPC\)/); } finally { fs.renameSync = rename; }
      assert.strictEqual(fs.readFileSync(DL.arquivo(dir), 'utf8'), antes); assert.deepStrictEqual(noDisco(), disco, 'a lista não gravou: o arquivo saiu junto'); }
    for (let i = l.anexos.length; i < DA.MAX_POR_LANCAMENTO; i++) l = (await enviar(l, PNG)).j.lancamento;
    await nao(enviar(l, PNG), 400, /já tem 10 anexos/);
    { const v = path.join(dir, 'velho'); fs.mkdirSync(v); const x = JSON.parse(antes); delete x.seqA; for (const y of x.lancamentos) delete y.anexos; fs.writeFileSync(DL.arquivo(v), JSON.stringify(x));
      const y = DL.ler(DL.arquivo(v)); assert.ok(y.ok && y.dados.seqA === 0 && y.dados.lancamentos.every((z) => Array.isArray(z.anexos) && !z.anexos.length), 'o arquivo gravado antes dos anexos continua lendo');
      const ruim = JSON.parse(antes); ruim.lancamentos[0].anexos[0].ext = 'exe'; fs.writeFileSync(DL.arquivo(v), JSON.stringify(ruim)); assert.strictEqual(DL.ler(DL.arquivo(v)).ok, false); }

    /* ═══ E ═══ */
    for (const quem of ['estoquista', '']) {
      const e = await enviar(l, PDF, {}, { cookie: quem }), b = await pedir('GET', '/dre-anexo?id=' + l.id + '&anexo=A1', null, { cookie: quem });
      assert.deepStrictEqual([e.st, e.j, b.st, b.j], [404, { error: 'not found' }, 404, { error: 'not found' }]);
    }
    r = await gravar({ acao: 'apagar', id: l.id, rev: l.rev }); assert.strictEqual(r.st, 200);
    assert.strictEqual((await pedir('GET', '/dre-anexo?id=' + l.id + '&anexo=A1')).st, 200, 'apagado: o anexo continua com ele');
    await nao(enviar(r.j.lancamento, PDF), 409, /está apagado/);
    r = await gravar({ acao: 'restaurar', id: l.id, rev: r.j.lancamento.rev }); assert.strictEqual(r.j.lancamento.anexos.length, 10);
    fs.unlinkSync(path.join(pasta, 'A1.pdf')); await nao(pedir('GET', '/dre-anexo?id=' + l.id + '&anexo=A1'), 500, /não abriu \(ENOENT\)/);
    assert.ok(logs.every((t) => !/NF são|engano|Aluguel/.test(t)), 'o log não leva nome de arquivo nem texto');
  } finally { console.log = log; console.warn = avisos; srv.close(); if (srv.closeAllConnections) srv.closeAllConnections(); }
  clearTimeout(vigia);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — os anexos do DRE: o tipo pelo conteúdo, 10 MB, byte a byte, recusado não deixa rastro, nada fica sem dono, só admin');
})().catch((e) => { console.error(e); process.exit(1); });
