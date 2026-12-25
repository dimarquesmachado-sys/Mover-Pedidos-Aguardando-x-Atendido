'use strict';
/* 25/12/2026 — O BACKUP NÃO SEGURA O SERVIDOR. O tar do /data rodava com spawnSync às 03:00:00: enquanto ele zipava, nada mais
   respondia, e o cron marcado pro mesmo segundo se perdia sem aviso (a vigia do ML Full ficou 22 noites sem começar, #1786).

   Com o módulo DE PRODUÇÃO e o GitHub de mentira. O `tar` é um roteiro posto na frente no PATH: chama o tar de verdade e
   demora/avisa/falha como o cenário pede — é o que dá pra repetir igual toda vez. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const vigia = setTimeout(() => { console.error('FALHOU: o teste travou — 60s'); process.exit(1); }, 60000);

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'data-vivo-'));
fs.writeFileSync(path.join(DATA, 'tokens.json'), '{"a":1}');
const BIN = fs.mkdtempSync(path.join(os.tmpdir(), 'bin-tar-'));
const TAR = execFileSync('sh', ['-c', 'command -v tar'], { encoding: 'utf8' }).trim();
fs.writeFileSync(path.join(BIN, 'tar'), '#!/bin/sh\n' + TAR + ' "$@" || exit $?\n[ -n "$T_DEMORA" ] && sleep "$T_DEMORA"\n[ -n "$T_DIZ" ] && printf "%b" "$T_DIZ" >&2\nexit ${T_SAI:-0}\n', { mode: 0o755 });
process.env.PATH = BIN + ':' + process.env.PATH;
const APELIDO = 'vivo' + process.pid;
Object.assign(process.env, { BACKUP_DATA_DIR: DATA, BACKUP_GITHUB_TOKEN: 'ghp_teste', BACKUP_GITHUB_REPO: 'dono/backup-teste', BACKUP_APELIDO: APELIDO, BACKUP_CHAVE: 'uma-senha-bem-comprida-de-teste-com-mais-de-32-chars', ADMIN_KEY: 'admin-do-teste' });
delete process.env.BACKUP_EXCLUIR;

let subidas = 0;
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (url, opts) => {
  const u = String(url), m = (opts && opts.method) || 'GET';
  const resp = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
  if (m === 'POST' && /uploads\.github\.com/.test(u)) { for await (const c of opts.body) void c; subidas++; return resp(201, { id: 1 }); }
  if (m === 'POST') return resp(201, { id: 77, assets: [] });
  if (/\/releases\/tags\//.test(u)) return resp(404, {});
  if (/per_page/.test(u)) return resp(200, []);
  if (m === 'GET') return resp(200, { private: true, visibility: 'private' });
  return resp(204, null);
} };
const mod = require('../backup-github/index.js');
const cenario = (o) => { for (const k of ['T_DEMORA', 'T_DIZ', 'T_SAI']) { if (o[k]) process.env[k] = o[k]; else delete process.env[k]; } subidas = 0; };
const rodar = (o) => { cenario(o); return mod._interno.rodarBackup('teste', 'completo'); };
const sobras = () => fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith(APELIDO + '-'));
const chamar = async (p) => { let codigo, corpo; await mod.routes()({ method: 'GET', headers: { 'x-admin-key': 'admin-do-teste' } }, { writeHead: (c) => { codigo = c; }, end: (b) => { corpo = JSON.parse(b); } }, new URL('http://x' + p)); return { codigo, corpo }; };

(async () => {
  const _log = console.log; console.log = () => {};
  let falhou = null;
  try {
    /* A. tar de 2 s: o processo continua vivo o tempo todo (o maior buraco entre dois tiques é curto) */
    let ultimoTique = Date.now(), maior = 0;
    const tique = setInterval(() => { const n = Date.now(); maior = Math.max(maior, n - ultimoTique); ultimoTique = n; }, 20);
    const correndo = rodar({ T_DEMORA: '2' });
    await new Promise((r) => setTimeout(r, 500));
    /* B. no meio dele: o health diz que está rodando, e outro pedido é recusado sem estragar o primeiro */
    assert.strictEqual((await chamar('/backup-github/health')).corpo.em_andamento, true, 'o health tinha que dizer que há backup em andamento');
    const segundo = await chamar('/backup-github/run');
    assert.ok(segundo.codigo === 409 && segundo.corpo.em_andamento === true && /já há um backup/.test(segundo.corpo.erro), 'o 2º pedido tinha que ser recusado: ' + JSON.stringify(segundo));
    const r = await correndo;
    clearInterval(tique); maior = Math.max(maior, Date.now() - ultimoTique);
    assert.ok(maior < 1200, 'o tar segurou o processo por ' + maior + ' ms');
    assert.ok(r.ok === true && subidas === 1 && r.mudaram_durante === 0, 'o 1º tinha que terminar bem: ' + JSON.stringify(r));
    assert.strictEqual((await chamar('/backup-github/health')).corpo.em_andamento, false, 'terminou: libera');

    /* C. arquivo que muda/some/encolhe durante a cópia: o tar sai com 1, o pacote vale, e a conta é dita */
    const avisos = 'tar: data/a.json: file changed as we read it\\ntar: data/b.json: File removed before we read it\\ntar: data/c.json: File shrank by 12 bytes; padding with zeros\\n';
    const c = await rodar({ T_SAI: '1', T_DIZ: avisos });
    assert.ok(c.ok === true && subidas === 1 && c.mudaram_durante === 3, 'arquivo que mudou não derruba o backup: ' + JSON.stringify(c));

    /* D. erro de verdade NÃO passa por aviso — nem misturado, nem com código 2, nem calado — e nada sobe nem sobra no tmp */
    for (const [nome, o] of [['misturado', { T_SAI: '1', T_DIZ: avisos + 'tar: data/x: Cannot open: Permission denied\\n' }], ['código 2 só com avisos', { T_SAI: '2', T_DIZ: avisos }], ['código 1 calado', { T_SAI: '1' }]]) {
      const d = await rodar(o);
      assert.ok(d.ok === false && /falha no tar/.test(d.erro) && subidas === 0, nome + ' tinha que falhar: ' + JSON.stringify(d));
      assert.deepStrictEqual(sobras(), [], nome + ': sobrou pacote no tmp');
    }
    /* E. a falha não deixa a trava presa */
    assert.strictEqual((await rodar({})).ok, true, 'depois da falha o próximo backup roda');
    assert.deepStrictEqual(sobras(), [], 'nada fica no tmp');
  } catch (e) { falhou = e; }
  console.log = _log; clearTimeout(vigia);
  for (const d of [DATA, BIN]) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* segue */ } }
  if (falhou) { console.error('FALHOU:', falhou.stack || falhou.message); process.exit(1); }
  console.log('ok — o backup roda sem segurar o servidor; um por vez; arquivo que muda na cópia é contado, erro de verdade continua sendo falha e não deixa sobra');
  process.exit(0);
})();
