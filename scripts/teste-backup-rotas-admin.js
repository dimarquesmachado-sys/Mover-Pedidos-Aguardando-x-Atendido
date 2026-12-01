'use strict';
/* 01/12 — VARREDURA DE SEGURANÇA: o cabeçalho do backup-github diz "todas com ?k=ADMIN_KEY", mas a trava central do
   index.js só cobre o /run. O /health, o /testar e o /listar respondiam a QUALQUER UM — nome do repo de backup, pasta,
   agenda, situação da cifra e a lista dos arquivos. Roda o MÓDULO REAL (sem token do GitHub: nada sai pra rede):
     A. sem a chave, com chave errada ou com a env ADMIN_KEY ausente: 404, e o corpo não traz nada do backup;
     B. com a ADMIN_KEY (header ou ?k=): as três respondem como antes;
     C. a raiz /backup-github (só a dica, sem dado) continua aberta. */
const assert = require('assert');

delete process.env.BACKUP_GITHUB_TOKEN;
process.env.BACKUP_GITHUB_REPO = 'dono/repo-secreto-do-backup';
const mod = require('../backup-github');
const h = mod.routes(async () => ({}));

async function chama(p, headers) {
  let status = 0, corpo = '';
  const res = { writeHead(c) { status = c; }, end(b) { corpo = String(b || ''); } };
  const tratou = await h({ method: 'GET', headers: headers || {} }, res, new URL('http://x' + p));
  return { tratou, status, corpo };
}
const ROTAS = ['/backup-github/health', '/backup-github/testar', '/backup-github/listar'];

(async () => {
  /* A — env ausente: nem com chave nenhuma abre */
  delete process.env.ADMIN_KEY;
  for (const r of ROTAS) {
    for (const [rot, hd, q] of [['sem chave', {}, ''], ['?k= vazio', {}, '?k='], ['header qualquer', { 'x-admin-key': 'qualquer' }, '']]) {
      const x = await chama(r + q, hd);
      assert.strictEqual(x.status, 404, 'ADMIN_KEY ausente, ' + rot + ': ' + r + ' tem que dar 404 (deu ' + x.status + ')');
      assert.ok(!x.corpo.includes('repo-secreto-do-backup'), 'o 404 não pode trazer o nome do repo: ' + r);
    }
  }
  /* A — env configurada, chave errada ou ausente */
  process.env.ADMIN_KEY = 'admin-certa';
  for (const r of ROTAS) {
    assert.strictEqual((await chama(r)).status, 404, 'sem chave: ' + r);
    assert.strictEqual((await chama(r + '?k=errada')).status, 404, 'chave errada na URL: ' + r);
    assert.strictEqual((await chama(r, { 'x-admin-key': 'errada' })).status, 404, 'chave errada no header: ' + r);
  }
  /* B — com a chave certa, responde como antes */
  const hs = await chama('/backup-github/health', { 'x-admin-key': 'admin-certa' });
  assert.strictEqual(hs.status, 200, 'health com a chave no header');
  const j = JSON.parse(hs.corpo);
  assert.ok(j.modulo === 'backup-github' && j.repo === 'dono/repo-secreto-do-backup' && 'cifra' in j && 'destino' in j, 'health traz o de sempre: ' + hs.corpo.slice(0, 120));
  assert.strictEqual((await chama('/backup-github/health?k=admin-certa')).status, 200, 'health com ?k= (URL salva antiga)');
  const t = await chama('/backup-github/testar', { authorization: 'Bearer admin-certa' });
  assert.ok(t.status === 200 && /BACKUP_GITHUB_TOKEN não configurado/.test(t.corpo), 'testar com Bearer responde como antes: ' + t.corpo);
  const l = await chama('/backup-github/listar?k=admin-certa');
  assert.ok(l.status === 200 && /não configurado/.test(l.corpo), 'listar com a chave responde como antes: ' + l.corpo);
  /* C — a raiz continua aberta e sem dado */
  const raiz = await chama('/backup-github');
  assert.ok(raiz.status === 200 && /dica/.test(raiz.corpo) && !raiz.corpo.includes('repo-secreto'), 'a raiz continua só com a dica');

  console.log('ok — backup-github: health/testar/listar só com a ADMIN_KEY (sem a env, 404); com a chave respondem como antes');
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
