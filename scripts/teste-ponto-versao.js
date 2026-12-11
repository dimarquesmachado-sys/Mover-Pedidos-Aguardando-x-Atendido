'use strict';
/* 11/12/2026 — A VERSÃO DO PONTO É AUTOMÁTICA (lib/versao-automatica, o padrão do repositório). Eram dois números escritos à mão:
   o back ("back v01/12 b7", em ponto/index.js) e o front ("front v15/11-seg1", seis vezes nas duas telas). Prova, com o MÓDULO REAL
   (o Supabase de mentira) atrás de um servidor HTTP de verdade:
     1) /ponto/versao → "back dd/mm hh:mm": a hora do arquivo mais novo do servidor do ponto (ponto/*.js);
     2) as duas telas saem com "front dd/mm hh:mm" (a hora da tela mais nova de public/ponto) no lugar do marcador — nas três vezes de
        cada uma (o texto inicial, a resposta do back e o "sem resposta") — e sem marcador sobrando;
     3) o favicon sai byte a byte (o que não é tela não passa pela troca);
     4) no disco, as telas têm o marcador e nenhum número escrito à mão. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const raiz = path.join(__dirname, '..');
const VA = require('../lib/versao-automatica');

/* Supabase de mentira: nenhuma destas rotas lê o banco */
{ const k = require.resolve('node-fetch'); require.cache[k] = { id: k, filename: k, loaded: true, exports: async () => { throw new Error('sem rede no teste'); } }; }
process.env.PONTO_SUPABASE_URL = 'https://ponto.supabase.teste';
process.env.PONTO_SUPABASE_SERVICE_KEY = 'k';
process.env.PONTO_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-versao-'));

const maisNova = (pasta, regra) => Math.max(...fs.readdirSync(path.join(raiz, pasta)).filter((f) => regra.test(f)).map((f) => fs.statSync(path.join(raiz, pasta, f)).mtimeMs));
const BACK = 'back ' + VA.textoDa(maisNova('ponto', /\.js$/));
const FRONT = 'front ' + VA.textoDa(maisNova('public/ponto', /\.html$/));
assert.ok(/^back \d\d\/\d\d \d\d:\d\d$/.test(BACK) && /^front \d\d\/\d\d \d\d:\d\d$/.test(FRONT));

/* 4) no disco */
for (const [tela, nome] of [['index.html', 'Ponto'], ['admin.html', 'Painel de Ponto']]) {
  const s = fs.readFileSync(path.join(raiz, 'public', 'ponto', tela), 'utf8');
  assert.strictEqual(s.split(nome + ' {{VERSAO_FRONT}} · ').length, 4, tela + ': o marcador da versão da tela (as três vezes)');
  assert.ok(!/front v\d|v15\/11-seg1/.test(s), tela + ': sobrou versão escrita à mão');
}
assert.ok(!/VERSAO_BACK\s*=\s*'[^']*';/.test(fs.readFileSync(path.join(raiz, 'ponto', 'index.js'), 'utf8')), 'sobrou a versão do back escrita à mão');

const ponto = require(path.join(raiz, 'ponto', 'index.js'));
const handle = ponto.routes(async () => ({}));
const srv = http.createServer((req, res) => {
  Promise.resolve(handle(req, res, new URL('http://x' + req.url))).then((t) => { if (!t) { res.writeHead(404); res.end('fora'); } })
    .catch((e) => { res.writeHead(599); res.end(String(e && e.message)); });
});
const pegar = (porta, caminho) => new Promise((ok, erro) => {
  http.get({ host: '127.0.0.1', port: porta, path: caminho }, (r) => { const b = []; r.on('data', (c) => b.push(c)); r.on('end', () => ok({ s: r.statusCode, h: r.headers, b: Buffer.concat(b) })); }).on('error', erro);
});
srv.listen(0, '127.0.0.1', async () => {
  const porta = srv.address().port;
  try {
    /* 1) o back */
    const v = await pegar(porta, '/ponto/versao');
    assert.strictEqual(v.s, 200);
    assert.deepStrictEqual(JSON.parse(String(v.b)), { versao: BACK }, 'a versão do back é a hora do servidor do ponto');
    /* 2) as telas */
    for (const [caminho, nome] of [['/ponto/', 'Ponto'], ['/ponto', 'Ponto'], ['/ponto/admin', 'Painel de Ponto'], ['/ponto/admin.html', 'Painel de Ponto']]) {
      const r = await pegar(porta, caminho);
      const h = String(r.b);
      assert.ok(r.s === 200 && /^text\/html/.test(r.h['content-type']), caminho + ': a tela não saiu: ' + r.s);
      assert.strictEqual(h.split(nome + ' ' + FRONT + ' · ').length, 4, caminho + ': a versão da tela não entrou (as três vezes)');
      assert.ok(!h.includes('{{VERSAO_FRONT}}'), caminho + ': sobrou o marcador');
    }
    /* 3) o favicon, byte a byte */
    const f = await pegar(porta, '/ponto/favicon.png');
    assert.ok(f.s === 200 && f.b.equals(fs.readFileSync(path.join(raiz, 'public', 'ponto', 'favicon.png'))) && f.h['content-type'] === 'image/png', 'o favicon mudou');
    console.log('ok — versão automática do ponto: o back é a hora do servidor do ponto, a tela sai com a hora dela (as duas telas, as três vezes), o favicon byte a byte, e nenhum número escrito à mão');
    srv.close(); process.exit(0);
  } catch (e) { console.error('FALHOU:', e.stack || e.message); srv.close(); process.exit(1); }
});
