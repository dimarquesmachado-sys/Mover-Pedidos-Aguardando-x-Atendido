'use strict';
/* 25/12/2026 — A CÓPIA DAS TABELAS DO DEVOLUÇÕES FORA DO SUPABASE. O código DE PRODUÇÃO (lib/backup-devolucoes) atrás de um servidor HTTP
   de verdade: o que chega inteiro é guardado; o que falta, chega mexido ou com linha a menos NÃO vira cópia; sem a chave não entra nada. */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const vigia = setTimeout(() => { console.error('FALHOU: o teste travou — 60s'); process.exit(1); }, 60000);

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'data-dev-')), KEY = 'chave-de-leitura-do-teste-0123456789';
process.env.BACKUP_DATA_DIR = DATA; process.env.ADMIN_TOKEN_LEITURA_KEY = KEY;
const BD = require('../lib/backup-devolucoes');
const RAIZ = path.join(DATA, BD.PASTA), sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
let opcoes = {};
const json = (res, s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
const srv = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); Promise.resolve(BD.tratar(req, res, u, json, opcoes)).then((t) => { if (!t) json(res, 404, { fora: true }); }); });

(async () => {
  let falhou = null;
  try {
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    const pedir = (metodo, p, corpo, h) => new Promise((ok, no) => {
      const r = http.request({ host: '127.0.0.1', port: srv.address().port, method: metodo, path: p, headers: Object.assign({ 'x-token-leitura': KEY }, h) }, (s) => { let t = ''; s.on('data', (d) => { t += d; }); s.on('end', () => ok({ s: s.statusCode, b: JSON.parse(t) })); });
      r.on('error', no); r.end(corpo);
    });
    const TAB = { 'good/devolucoes': '{"id":1,"nome":"SEGREDO"}\n{"id":2}\n', 'good/recados': '', 'ambtotal/devolucoes_amb': '{"id":9}\n' };
    const montar = (c, mudar) => {
      const gz = {}, m = { manifesto: { carimbo: c, erros: [], empresas: {} }, arquivos: {}, fotos: { arquivos: 12, mb: 3.4, publico: true, nome: 'vaza' } };
      for (const k of Object.keys(TAB)) { const [e, t] = k.split('/'), b = zlib.gzipSync(TAB[k]); gz[k + '.jsonl.gz'] = b; (m.manifesto.empresas[e] = m.manifesto.empresas[e] || {})[t] = { linhas: TAB[k].split('\n').length - 1 }; m.arquivos[k + '.jsonl.gz'] = { bytes: b.length, sha: sha(b) }; }
      if (mudar) mudar(gz, m); return { gz, m };
    };
    const entregar = async (c, mudar) => { const { gz, m } = montar(c, mudar); for (const k of Object.keys(gz)) { const r = await pedir('POST', BD.ROTA + '/' + c + '/' + k, gz[k]); assert.strictEqual(r.s, 200, JSON.stringify(r)); } return pedir('POST', BD.ROTA + '/' + c + '/manifesto.json', JSON.stringify(m)); };
    const st = async () => (await pedir('GET', BD.ROTA)).b;

    /* A. a porta: sem chave, chave errada, chave na URL, sem a env — nada é gravado */
    const cam = BD.ROTA + '/2026-12-25T06-30-00/good/devolucoes.jsonl.gz';
    assert.strictEqual((await pedir('POST', cam, 'x', { 'x-token-leitura': '' })).s, 401);
    assert.strictEqual((await pedir('POST', cam, 'x', { 'x-token-leitura': KEY + '1' })).s, 401);
    assert.strictEqual((await pedir('GET', BD.ROTA, null, { 'x-token-leitura': 'x' })).s, 401);
    assert.strictEqual((await pedir('POST', cam + '?k=' + KEY, 'x')).s, 400);
    delete process.env.ADMIN_TOKEN_LEITURA_KEY; assert.strictEqual((await pedir('POST', cam, 'x', { 'x-token-leitura': '' })).s, 503); process.env.ADMIN_TOKEN_LEITURA_KEY = KEY;
    assert.ok(!fs.existsSync(RAIZ), 'quem não tem a chave não grava nada');
    /* o caminho: nada de sair da pasta, nem nome estranho */
    for (const ruim of ['/x/good/a.jsonl.gz', '/2026-12-25T06-30-00/good/a.js', '/2026-12-25T06-30-00/..%2f..%2fx.jsonl.gz', '/2026-12-25T06-30-00/good/b/a.jsonl.gz', '/2026-12-25T06-30-00', '/2026-12-25T06-30-00/recebida.json']) assert.strictEqual((await pedir('POST', BD.ROTA + ruim, 'x')).s, 400, ruim);
    assert.strictEqual((await pedir('DELETE', BD.ROTA)).s, 405); assert.strictEqual((await pedir('GET', cam)).s, 405, 'o conteúdo não sai por aqui');
    assert.strictEqual((await pedir('GET', BD.ROTA + 'x')).s, 404);
    assert.deepStrictEqual(await st(), { ok: true, ultima: null, copia_de: null, guardadas: 0, recebida_em: null, tabelas: null, linhas: null, mb: null, fotos: null });

    /* B. a cópia inteira é guardada; das fotos só número e sim/não */
    let r = await entregar('2026-12-25T06-30-00'); assert.ok(r.s === 200 && r.b.guardada === '2026-12-25T06-30-00', JSON.stringify(r));
    let e = await st(); assert.ok(e.ultima === '2026-12-25T06-30-00' && e.copia_de === '2026-12-25T06:30:00Z' && e.tabelas === 3 && e.linhas === 3 && e.recebida_em, JSON.stringify(e));
    assert.deepStrictEqual(e.fotos, { arquivos: 12, mb: 3.4, publico: true }); assert.ok(!JSON.stringify(e).includes('SEGREDO'));
    assert.strictEqual(zlib.gunzipSync(fs.readFileSync(path.join(RAIZ, e.ultima, 'good/devolucoes.jsonl.gz'))).toString(), TAB['good/devolucoes']);
    /* de novo a mesma, ou uma mais velha: já tenho, nada muda */
    for (const c of ['2026-12-25T06-30-00', '2026-12-20T06-30-00']) assert.strictEqual((await pedir('POST', BD.ROTA + '/' + c + '/good/devolucoes.jsonl.gz', 'lixo')).b.ja_tenho, true);
    assert.strictEqual((await st()).guardadas, 1);

    /* C. o que não está inteiro não vira cópia, e a resposta diz qual tabela */
    const c2 = '2026-12-26T06-30-00', recusa = async (mudar, re) => { const x = await entregar(c2, mudar); assert.ok(x.s === 422 && re.test(x.b.erro), JSON.stringify(x)); assert.strictEqual((await st()).ultima, '2026-12-25T06-30-00', 'a cópia ruim não pode virar a última'); fs.rmSync(path.join(RAIZ, 'recebendo'), { recursive: true, force: true }); };
    await recusa((gz) => { delete gz['good/recados.jsonl.gz']; }, /good\/recados.*não chegou/);
    await recusa((gz) => { gz['good/devolucoes.jsonl.gz'] = gz['good/devolucoes.jsonl.gz'].subarray(0, 20); }, /good\/devolucoes.*não abre/);
    await recusa((gz) => { gz['good/devolucoes.jsonl.gz'] = zlib.gzipSync('{"id":7}\n{"id":8}\n'); }, /good\/devolucoes.*diferente/);
    await recusa((gz, m) => { m.manifesto.empresas.good.devolucoes.linhas = 3; }, /tem 2 linha.*diz 3/);
    await recusa((gz, m) => { delete m.arquivos['ambtotal/devolucoes_amb.jsonl.gz']; }, /ambtotal\/devolucoes_amb/);
    await recusa((gz, m) => { m.manifesto.erros = [{ empresa: 'good' }]; }, /completa/);
    await recusa((gz, m) => { m.manifesto.empresas = {}; }, /tabela nenhuma/);
    let x = await pedir('POST', BD.ROTA + '/' + c2 + '/manifesto.json', '{quebrado'); assert.ok(x.s === 422 && /não abre/.test(x.b.erro));
    x = await pedir('POST', BD.ROTA + '/' + c2 + '/manifesto.json', Buffer.alloc(1100 * 1024, 32)); assert.strictEqual(x.s, 413);
    assert.ok(!fs.readdirSync(path.join(RAIZ, 'recebendo', c2)).some((n) => /parte$/.test(n)), 'o que passou do teto não deixa pedaço');

    /* D. sem espaço no disco: recusa antes de gravar (o /data é o disco da operação) */
    opcoes = { livre: async () => 400 * 1024 * 1024 }; x = await pedir('POST', BD.ROTA + '/' + c2 + '/good/devolucoes.jsonl.gz', 'x'); assert.ok(x.s === 507 && /espaço/.test(x.b.erro)); opcoes = {};

    /* E. guarda as 3 mais novas; a entrega parada no meio sai quando chega a seguinte */
    await pedir('POST', BD.ROTA + '/' + c2 + '/good/devolucoes.jsonl.gz', 'pela metade');
    for (const d of ['27', '28', '29']) { r = await entregar('2026-12-' + d + 'T06-30-00'); assert.strictEqual(r.s, 200, JSON.stringify(r)); }
    assert.deepStrictEqual(fs.readdirSync(RAIZ).filter((n) => n !== 'recebendo').sort(), ['2026-12-27T06-30-00', '2026-12-28T06-30-00', '2026-12-29T06-30-00']);
    assert.deepStrictEqual(fs.readdirSync(path.join(RAIZ, 'recebendo')), []);

    /* F. a prova de restauração abre as cópias que voltaram */
    const erros = []; let p = await BD.conferirGuardadas(RAIZ, (t) => erros.push(t));
    assert.deepStrictEqual([p, erros], [{ copias: 3, ultima: '2026-12-29T06-30-00', tabelas: 3, linhas: 3 }, []]);
    fs.writeFileSync(path.join(RAIZ, '2026-12-28T06-30-00/ambtotal/devolucoes_amb.jsonl.gz'), 'estragado');
    await BD.conferirGuardadas(RAIZ, (t) => erros.push(t)); assert.ok(erros.length === 1 && /2026-12-28.*devolucoes_amb/.test(erros[0]), JSON.stringify(erros));

    /* G. o conector mostra o estado; e o servidor de verdade tem a rota ligada */
    const s = (await require('../lib/conector-leitura-consultas').criarSaude({})([])).copia_do_devolucoes;
    assert.ok(s.ultima === '2026-12-29T06-30-00' && s.fotos.publico === true && s.leia, JSON.stringify(s));
    const idx = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
    assert.ok(/path === '\/interno\/backup-devolucoes' \|\| path\.startsWith\('\/interno\/backup-devolucoes\/'\)\) \{\s*return require\('\.\/lib\/backup-devolucoes'\)\.tratar\(req, res, urlObj, json\);/.test(idx));
  } catch (err) { falhou = err; }
  clearTimeout(vigia); srv.close(); fs.rmSync(DATA, { recursive: true, force: true });
  if (falhou) { console.error('FALHOU:', falhou.stack || falhou.message); process.exit(1); }
  console.log('ok — a cópia do Devoluções só é guardada inteira e conferida, só com a chave no header; guarda as 3 mais novas, não enche o disco e a prova de restauração abre cada tabela');
  process.exit(0);
})();
