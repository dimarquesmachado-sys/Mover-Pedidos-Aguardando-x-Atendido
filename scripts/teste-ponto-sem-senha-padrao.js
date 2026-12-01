'use strict';
/* 01/12 — VARREDURA DE SEGURANÇA: sem PONTO_ADMIN_TOKEN no Render, o painel admin do ponto abria com a senha padrão que
   estava escrita em ponto/index.js — código público no GitHub. E a assinatura das sessões caía nessa mesma senha: dava
   pra FORJAR a sessão de qualquer funcionário. Roda o MÓDULO REAL (com o Supabase de mentira) em dois processos, porque
   as envs são lidas quando o módulo carrega:
     A. SEM a env: o admin recusa a senha antiga, o token vazio e a falta de token (login e rota); a sessão forjada com a
        senha antiga ou com segredo vazio não entra;
     B. COM a env (e sem PONTO_SESSION_SECRET, como hoje): o admin entra com a senha certa e recusa a antiga; a sessão
        assinada com a senha do admin continua valendo (ninguém é deslogado no deploy) e a forjada com a antiga não. */
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const SENHA_ANTIGA = 'troque-este-token';   /* a que estava escrita no código */

if (!process.env.PONTO_TESTE_MODO) {
  for (const modo of ['sem', 'com']) {
    const env = Object.assign({}, process.env, { PONTO_TESTE_MODO: modo });
    delete env.PONTO_ADMIN_TOKEN; delete env.PONTO_SESSION_SECRET; delete env.PONTO_FOTO_SEED;
    if (modo === 'com') env.PONTO_ADMIN_TOKEN = 'admin-configurado';
    const r = spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', timeout: 60000 });
    process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
    if (r.status !== 0) { console.error('FALHOU no modo ' + modo); process.exit(1); }
  }
  console.log('OK — ponto sem senha padrão: sem a env o admin fica fechado e sessão forjada não entra');
  process.exit(0);
}

/* ── filho: Supabase de mentira (só o que estas rotas leem) ── */
const db = { funcionarios: [{ id: 7, nome: 'Fulano', email: 'f@galpao.local', ativo: true, senha_definida: true, senha_hash: 'hash-da-senha' }], batidas: [] };
const resp = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
async function sbFake(url) {
  const u = new URL(url); const tabela = u.pathname.replace('/rest/v1/', '');
  let rows = (db[tabela] || []).slice();
  for (const [k, v] of u.searchParams.entries()) { const m = /^eq\.(.*)$/.exec(v); if (m && k !== 'select') rows = rows.filter((r) => String(r[k]) === m[1]); }
  return resp(200, rows);
}
{ const k = require.resolve('node-fetch'); require.cache[k] = { id: k, filename: k, loaded: true, exports: sbFake }; }
process.env.PONTO_SUPABASE_URL = 'https://ponto.supabase.teste';
process.env.PONTO_SUPABASE_SERVICE_KEY = 'k';
process.env.PONTO_DATA_DIR = require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'ponto-senha-'));

const ponto = require(path.join(__dirname, '..', 'ponto', 'index.js'));
const handle = ponto.routes(async (req) => req._corpo || {});
async function pedir(metodo, caminho, corpo, headers) {
  const res = { _s: 0, _b: '', writeHead(s) { this._s = s; }, setHeader() {}, end(b) { this._b = String(b == null ? '' : b); } };
  await handle({ method: metodo, url: caminho, headers: Object.assign({}, headers || {}), socket: { remoteAddress: '10.0.0.9' }, _corpo: corpo }, res, new URL('http://x' + caminho));
  return res._s;
}
/* sessão do funcionário 7 assinada com o segredo que o atacante supõe */
function forjar(segredo) {
  const v = crypto.createHash('sha256').update('hash-da-senha').digest('hex').slice(0, 12);
  const p = '7.' + (Date.now() + 3600e3) + '.' + v;
  return Buffer.from(p).toString('base64') + '.' + crypto.createHmac('sha256', segredo).update(p).digest('hex');
}

(async () => {
  const modo = process.env.PONTO_TESTE_MODO;
  /* nos dois modos: a senha antiga, o vazio e a falta de senha não abrem o admin */
  assert.strictEqual(await pedir('POST', '/ponto/admin/login', { token: SENHA_ANTIGA }), 401, modo + ': login com a senha antiga do código');
  assert.strictEqual(await pedir('POST', '/ponto/admin/login', { token: '' }), 401, modo + ': login com senha vazia');
  assert.strictEqual(await pedir('POST', '/ponto/admin/login', {}), 401, modo + ': login sem senha');
  assert.strictEqual(await pedir('GET', '/ponto/admin/funcionarios', null, { 'x-admin-token': SENHA_ANTIGA }), 401, modo + ': rota admin com a senha antiga');
  assert.strictEqual(await pedir('GET', '/ponto/admin/funcionarios', null, { 'x-admin-token': '' }), 401, modo + ': rota admin com token vazio');
  assert.strictEqual(await pedir('GET', '/ponto/admin/funcionarios', null, {}), 401, modo + ': rota admin sem token');
  /* sessão forjada com segredo conhecido não entra */
  assert.strictEqual(await pedir('POST', '/ponto/minhas-batidas', { token: forjar(SENHA_ANTIGA) }), 401, modo + ': sessão forjada com a senha antiga');
  assert.strictEqual(await pedir('POST', '/ponto/minhas-batidas', { token: forjar('') }), 401, modo + ': sessão forjada com segredo vazio');

  if (modo === 'com') {
    assert.strictEqual(await pedir('POST', '/ponto/admin/login', { token: 'admin-configurado' }), 200, 'com a env: login do admin com a senha certa');
    assert.strictEqual(await pedir('GET', '/ponto/admin/funcionarios', null, { 'x-admin-token': 'admin-configurado' }), 200, 'com a env: rota admin com a senha certa');
    assert.strictEqual(await pedir('POST', '/ponto/minhas-batidas', { token: forjar('admin-configurado') }), 200,
      'com a env e sem PONTO_SESSION_SECRET: a sessão assinada como antes continua valendo (ninguém é deslogado)');
  }
  console.log('  ok modo ' + modo);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
