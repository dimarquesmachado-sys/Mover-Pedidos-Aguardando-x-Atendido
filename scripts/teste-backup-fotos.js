'use strict';
/* 25/12/2026 — AS FOTOS DAS DEVOLUÇÕES FORA DO SUPABASE. Código DE PRODUÇÃO (a rota, o guardador, a cifra e o envio) com um GitHub de
   mentira que guarda os bytes: a foto só conta depois de voltar de lá e abrir igual; o que falha é dito e pode ser mandado de novo. */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { Readable } = require('stream');
const vigia = setTimeout(() => { console.error('FALHOU: o teste travou — 180s'); process.exit(1); }, 180000);

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'data-fotos-')), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tmp-fotos-')); process.env.TMPDIR = TMP;
const KEY = 'chave-de-leitura-do-teste-0123456789', SENHA = 'uma-senha-bem-comprida-de-teste-com-mais-de-32-chars';
Object.assign(process.env, { BACKUP_DATA_DIR: DATA, ADMIN_TOKEN_LEITURA_KEY: KEY, BACKUP_GITHUB_TOKEN: 'ghp_teste', BACKUP_GITHUB_REPO: 'dono/backup-teste', BACKUP_APELIDO: 'checkout', BACKUP_CHAVE: SENHA });
const gh = { privado: true, assets: new Map(), tags: [], estraga: false, sobe: 201 };
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (url, opts) => {
  const u = String(url), m = (opts && opts.method) || 'GET', resp = (s, b) => ({ status: s, ok: s < 300, json: async () => b });
  /* chamada já cancelada antes de sair: o node-fetch de verdade recusa na hora. Sem isto, na máquina ocupada (o prazo vence ainda na cifra) o teste ficava preso, e o código não (26/12) */
  const sinal = opts && opts.signal, parado = () => new Promise((_, no) => { const sai = () => no(new Error('aborted')); if (!sinal) return; if (sinal.aborted) sai(); else sinal.addEventListener('abort', sai); });
  if (sinal && sinal.aborted) return parado();
  if (m === 'POST' && /uploads\.github/.test(u)) { const p = []; for await (const c of opts.body) p.push(c); if (gh.para === 'sobe') return parado(); if (gh.sobe !== 201) return resp(gh.sobe, { message: 'recusado' }); const id = gh.assets.size + 1; gh.assets.set(id, { nome: decodeURIComponent(/name=([^&]+)/.exec(u)[1]), buf: Buffer.concat(p) }); return resp(201, { id }); }
  /* o GitHub que para de responder em cada passo: só solta quando a chamada é CANCELADA */
  const passo = m === 'POST' ? 'release' : /releases\/assets/.test(u) ? 'volta' : /releases\/tags/.test(u) ? 'tag' : 'repo';
  if (gh.para === passo) return parado();
  if (gh.para === 'corpo' && passo === 'volta') { const r = new Readable({ read() {} }); r.push(Buffer.alloc(10)); return Object.assign(resp(200), { body: r }); }
  const a = /\/releases\/assets\/(\d+)$/.exec(u); if (a) { const b = Buffer.from(gh.assets.get(+a[1]).buf); if (gh.estraga) b[b.length - 1500] ^= 1; return Object.assign(resp(200), { body: Readable.from([b]) }); }
  if (m === 'POST') { gh.tags.push(JSON.parse(opts.body).tag_name); return resp(201, { id: 7, assets: [] }); }
  if (/releases\/tags\//.test(u)) return resp(404, {});
  return resp(200, { private: gh.privado, visibility: gh.privado ? 'private' : 'public' });
} };
fs.mkdirSync(path.join(TMP, 'fotos-devolucoes-velha'));   /* a que um processo morto deixou */
const BD = require('../lib/backup-devolucoes'), BF = require('../lib/backup-fotos'), CIFRA = require('../lib/backup-cifra');
const json = (res, s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
const srv = http.createServer((q, r) => BD.tratar(q, r, new URL(q.url, 'http://x'), json));
const indice = path.join(DATA, 'backup-devolucoes', 'fotos.json'), sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  let falhou = null; const _log = console.log, _err = console.error; console.log = console.error = () => {};
  try {
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    const pedir = (metodo, p, corpo, h) => new Promise((ok, no) => {
      const r = http.request({ host: '127.0.0.1', port: srv.address().port, method: metodo, path: BD.ROTA + p, headers: Object.assign({ 'x-token-leitura': KEY }, h) }, (s) => { let t = ''; s.on('data', (d) => { t += d; }); s.on('end', () => ok({ s: s.statusCode, b: JSON.parse(t) })); }); r.on('error', no); r.end(corpo); });
    const foto = (c, b, h) => pedir('POST', '/fotos', b, Object.assign({ 'x-foto': Buffer.from(c).toString('base64url') }, h));
    const fechar = async () => { const r = await pedir('POST', '/fotos/fechar'); await BF.criar.fim; return r; }, tem = async () => (await pedir('GET', '/fotos')).b;
    const sobra = () => fs.readdirSync(TMP).filter((n) => n.startsWith(BF.PREFIXO));
    const A = crypto.randomBytes(5000), B = crypto.randomBytes(7000), C = 'ana maria/josé & cia+1.jpg';   /* nome antigo, de antes da limpeza dos nomes */

    /* A. a porta é a mesma: sem a chave nada entra nem é listado */
    assert.strictEqual((await foto('a.jpg', A, { 'x-token-leitura': 'x' })).s, 401); assert.strictEqual((await pedir('GET', '/fotos', null, { 'x-token-leitura': '' })).s, 401);
    assert.deepStrictEqual(await tem(), { ok: true, tenho: {}, guardando: false, erro: null }); assert.deepStrictEqual(sobra(), [], 'o resto do processo morto sai');
    for (const h of ['', '!!', Buffer.from('__proto__').toString('base64url'), Buffer.from([0xff, 0xfe]).toString('base64url')]) assert.strictEqual((await pedir('POST', '/fotos', A, { 'x-foto': h })).s, 400, h);
    assert.strictEqual((await foto('vazia.jpg', '')).s, 400); assert.strictEqual((await pedir('DELETE', '/fotos')).s, 405); assert.strictEqual((await pedir('POST', '/fotos/fechar')).b.vazio, true);
    assert.strictEqual((await foto('g.jpg', Buffer.alloc(31 * 1024 * 1024))).s, 413);

    /* B. duas fotos: recebidas ainda não contam; fechou, subiu cifrado, voltou e abriu — aí contam */
    let r = await foto('good/ana/1.jpg', A); assert.ok(r.s === 200 && r.b.sha === sha(A) && r.b.bytes === 5000);
    await foto(C, A); await foto(C, B);   /* mandada duas vezes: vale a última */
    assert.deepStrictEqual((await tem()).tenho, {}, 'recebida não é guardada');
    r = await pedir('POST', '/fotos/fechar'); assert.ok(r.b.guardando === true && r.b.fotos === 2);
    assert.strictEqual((await foto('good/ana/2.jpg', A)).s, 409, 'no meio do pacote não entra foto'); await BF.criar.fim;
    assert.deepStrictEqual(await tem(), { ok: true, tenho: { 'good/ana/1.jpg': 5000, [C]: 7000 }, guardando: false, erro: null }); assert.deepStrictEqual(sobra(), []);
    assert.ok(/^checkout-fotos-devolucoes-\d{4}-\d{2}$/.test(gh.tags[0]), gh.tags[0]);   /* fora do alcance da limpeza dos backups */
    const p1 = gh.assets.get(1); assert.ok(/\.tar\.enc$/.test(p1.nome) && !p1.buf.includes(A.subarray(0, 40)) && !p1.buf.includes('good/ana'), 'sobe cifrado');
    /* o que está lá volta de verdade, com o caminho de cada foto */
    fs.writeFileSync(path.join(DATA, 'x.enc'), p1.buf); await CIFRA.decifrarArquivo(path.join(DATA, 'x.enc'), SENHA, path.join(DATA, 'x.tar')); fs.mkdirSync(path.join(DATA, 'x')); execFileSync('tar', ['-xf', path.join(DATA, 'x.tar'), '-C', path.join(DATA, 'x')]);
    const dentro = JSON.parse(fs.readFileSync(path.join(DATA, 'x/fotos.json'), 'utf8')).fotos; assert.ok(fs.readFileSync(path.join(DATA, 'x', dentro[C].arquivo)).equals(B));

    /* C. o que deu errado não conta, é dito, e pode ir de novo */
    const falha = async (mexe, volta, re) => { await foto('good/ana/3.jpg', A); mexe(); await fechar(); volta(); const e = await tem(); assert.ok(re.test(e.erro) && !e.tenho['good/ana/3.jpg'], JSON.stringify(e)); assert.deepStrictEqual(sobra(), []); };
    await falha(() => { gh.estraga = true; }, () => { gh.estraga = false; }, /não decifrou/);
    await falha(() => { gh.sobe = 403; }, () => { gh.sobe = 201; }, /403/);
    const n = gh.assets.size; await falha(() => { gh.privado = false; }, () => { gh.privado = true; }, /NÃO é privado/); assert.strictEqual(gh.assets.size, n, 'repositório público: nada sobe');
    await falha(() => { process.env.BACKUP_CHAVE = ''; process.env.BACKUP_SEM_CIFRA = '1'; }, () => { process.env.BACKUP_CHAVE = SENHA; delete process.env.BACKUP_SEM_CIFRA; }, /BACKUP_CHAVE/);
    /* voltou aberto, mas com outra foto dentro */
    const outro = BF.criar({ indice: path.join(DATA, 'o.json'), guardar: async (arq) => { const d = fs.mkdtempSync(path.join(DATA, 'troca-')); execFileSync('tar', ['-xf', arq, '-C', d]); fs.writeFileSync(path.join(d, '1'), 'outra'); execFileSync('tar', ['-cf', path.join(DATA, 't.tar'), '-C', d, '.']); return { nome: 'x', voltar: async (x) => fs.copyFileSync(path.join(DATA, 't.tar'), x) }; } });
    await outro.tratar(Object.assign(Readable.from([A]), { method: 'POST', headers: { 'x-foto': Buffer.from('z.jpg').toString('base64url') } }), ''); await outro.tratar({ method: 'POST', headers: {}, resume() {} }, 'fechar'); await BF.criar.fim;
    assert.ok(/voltou diferente/.test(outro.estado().erro) && outro.estado().arquivos === 0);
    await foto('good/ana/3.jpg', A); await fechar(); let e = await tem(); assert.ok(e.erro === null && e.tenho['good/ana/3.jpg'] === 5000);

    /* dois pacotes no mesmo segundo: nomes diferentes, os dois ficam (Codex #1874); e o GitHub que não responde não prende a fila */
    const nomes = [], hora = new Date('2026-12-26T12:00:00Z'), par = BF.criar({ indice: path.join(DATA, 'p.json'), agora: () => hora, guardar: async (arq) => { const c = path.join(DATA, 'p' + nomes.length); fs.copyFileSync(arq, c); nomes.push(path.basename(arq)); return { nome: path.basename(arq), voltar: async (x) => fs.copyFileSync(c, x) }; } });
    const manda = async (c) => { await par.tratar(Object.assign(Readable.from([A]), { method: 'POST', headers: { 'x-foto': Buffer.from(c).toString('base64url') } }), ''); par.tratar({ method: 'POST', headers: {}, resume() {} }, 'fechar'); await BF.criar.fim; };
    await manda('1.jpg'); await manda('2.jpg'); assert.ok(nomes.length === 2 && nomes[0] !== nomes[1] && par.estado().arquivos === 2, JSON.stringify(nomes));
    /* em qualquer passo que o GitHub pare de responder: cancela, diz, solta a fila e não deixa foto aberta no disco (Codex #1874, 2ª) */
    const real = BF.criar({ indice: path.join(DATA, 'r.json'), prazo: 300, guardar: require('../backup-github').guardarPacote });
    for (const passo of ['repo', 'tag', 'release', 'sobe', 'volta', 'corpo']) {
      gh.para = passo; await real.tratar(Object.assign(Readable.from([A]), { method: 'POST', headers: { 'x-foto': Buffer.from('p.jpg').toString('base64url') } }), ''); real.tratar({ method: 'POST', headers: {}, resume() {} }, 'fechar');
      await Promise.race([BF.criar.fim, new Promise((_, no) => setTimeout(() => no(new Error('parou em "' + passo + '" e a fila ficou presa')), 30000).unref())]);
      const x = real.estado(); assert.ok(/não respondeu a tempo/.test(x.erro) && !x.guardando && x.arquivos === 0, passo + ' ' + JSON.stringify(x)); assert.deepStrictEqual(sobra(), [], passo + ': ficou foto aberta no disco');
    }
    gh.para = null;
    assert.ok(!/apagarAssetSeExiste/.test(String(require('../backup-github').guardarPacote)), 'o pacote novo nunca apaga um que já está lá');

    /* D. o conector diz quantas têm cópia; índice estragado é erro, nunca "não tenho nenhuma" */
    let s = (await require('../lib/conector-leitura-consultas').criarSaude({})([])).copia_do_devolucoes; assert.ok(s.fotos_guardadas.arquivos === 3 && s.fotos_guardadas.pacotes === 2, JSON.stringify(s));
    for (const ruim of ['{quebr', '{"fotos":{}}']) { fs.writeFileSync(indice, ruim); assert.strictEqual((await pedir('GET', '/fotos')).s, 500); await foto('q.jpg', A); await fechar(); assert.strictEqual(fs.readFileSync(indice, 'utf8'), ruim, 'o índice estragado não é apagado por cima'); }
    s = (await require('../lib/conector-leitura-consultas').criarSaude({})([])).copia_do_devolucoes; assert.strictEqual(s.fotos_guardadas.disponivel, false);
    fs.rmSync(indice); fs.mkdirSync(indice); assert.strictEqual((await pedir('GET', '/fotos')).s, 500, 'não deu pra ler o índice: erro, não lista vazia');
  } catch (x) { falhou = x; }
  console.log = _log; console.error = _err; clearTimeout(vigia); srv.close();
  for (const d of [DATA, TMP]) fs.rmSync(d, { recursive: true, force: true });
  if (falhou) { console.error('FALHOU:', falhou.stack || falhou.message); process.exit(1); }
  console.log('ok — cada foto de devolução vai uma vez, cifrada, pro GitHub privado, e só conta depois de voltar e abrir igual; o que falha é dito e vai de novo');
  process.exit(0);
})();
