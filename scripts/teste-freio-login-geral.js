'use strict';
/* scripts/teste-freio-login-geral.js — TODO LOGIN DO SERVIÇO TEM LIMITE DE SENHAS ERRADAS (26/12/2026).
   O dono: "quem me garante q o mesmo erro de acesso não ta no dashboard, no checkout, no devolucoes etc?!". Com o código de PRODUÇÃO de
   cada módulo: nome de fora da lista não entra, seja qual for; a 6ª tentativa do mesmo aparelho é recusada sem conferir a senha (nem a
   certa entra); outro aparelho entra; nome inventado não conta. No Ponto: o e-mail é o exato (o * não acha ninguém) e a senha do gestor
   tem limite por aparelho, no login e nas rotas. E a varredura: login novo sem o limite derruba este teste. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'freio-login-'));
const LISTA = 'Diego:certa1,Lucas:certa2';
process.env.AMBIMG_USUARIOS = LISTA;   /* a lista da AMB é lida pela peça comum (lib/drive-imagens-acesso) */
Object.assign(process.env, { ADMIN_KEY: 'chave-de-teste-freio', ESTOQUE_USUARIOS: LISTA, ESTOQUE_GIRASSOL_USUARIOS: LISTA, LIXAS_COMBINAR_USUARIOS: LISTA, RESPOSTAS_USUARIOS: LISTA, FRAGIL_USUARIOS: LISTA,
  PONTO_DATA_DIR: TMP, PONTO_ADMIN_TOKEN: 'gestor-certo', PONTO_SESSION_SECRET: 's', PONTO_SUPABASE_URL: 'https://ponto.teste', PONTO_SUPABASE_SERVICE_KEY: 'k', DATA_DIR: TMP, CACHE_DIR: path.join(TMP, 'c') });
/* o banco do Ponto de mentira: como o de verdade, o * do ilike acha qualquer um */
const PESSOAS = [{ id: 7, nome: 'Zé', email: 'Ze@Galpao.local', ativo: true, senha_definida: true, senha_hash: null }];
{ const k = require.resolve('node-fetch');
  const f = async (url) => { const u = new URL(url), e = /^ilike\.(.*)$/.exec(u.searchParams.get('email') || ''), l = !/funcionarios/.test(u.pathname) || !e ? [] : PESSOAS.filter((p) => new RegExp('^' + e[1].replace(/[.]/g, '\\.').replace(/[*%]/g, '.*') + '$', 'i').test(p.email));
    return { ok: true, status: 200, json: async () => l, text: async () => JSON.stringify(l) }; };
  f.default = f; require.cache[k] = { id: k, filename: k, loaded: true, exports: f }; global.fetch = f; }

/* a varredura: todo arquivo do serviço que confere usuário e senha passa pelo limite */
{ const pastas = fs.readdirSync(raiz, { withFileTypes: true }).filter((d) => d.isDirectory() && !/^(node_modules|scripts|test|docs|public|toolbox-extensao|\..*)$/.test(d.name)).map((d) => d.name);
  let logins = 0;
  for (const p of pastas) { const arq = path.join(raiz, p, 'index.js'); if (!fs.existsSync(arq)) continue; const s = fs.readFileSync(arq, 'utf8');
    if (!/\.autenticar\(|FREIO_LOGIN\.entrar\(|conferirSenha\(b\.senha/.test(s)) continue;
    logins++;
    assert.ok(/FREIO_LOGIN\.(entrar|espera)\(req/.test(s) && !/auth\.autenticar\(/.test(s), p + '/index.js confere senha sem o limite (lib/http/freio-login)'); }
  assert.strictEqual(logins, 7, 'os logins conhecidos (os da fábrica lib/drive-imagens-empresa são provados abaixo, um a um)'); }

const HERDADOS = Object.getOwnPropertyNames(Object.prototype);
const MODULOS = [['estoque', '/estoque/api/login'], ['estoque', '/estoque/login'], ['estoque-girassol', '/estoque-girassol/api/login'], ['fragil', '/fragil/api/login'], ['lixas-combinar', '/lixas-combinar/login'], ['respostas-rapidas', '/respostas-rapidas/api/login'],
  ['amb-drive-imagens', '/amb-drive-imagens/login'], ['good-drive-imagens', '/good-drive-imagens/login'], ['girassol-drive-imagens', '/girassol-drive-imagens/login']];
const montados = {};
function pedir(pasta, caminho, corpo, ip, cab, metodo) {
  const h = montados[pasta] = montados[pasta] || require(path.join(raiz, pasta)).routes(async (req) => req._corpo || {});
  const res = { _s: 200, _b: '', writeHead(s) { this._s = s; }, setHeader() {}, write(b) { this._b += b; }, end(b) { this._b += String(b || ''); } };
  const req = { method: metodo || 'POST', url: caminho, headers: Object.assign({ 'cf-connecting-ip': ip }, cab || {}), _corpo: corpo, socket: {} };
  return Promise.resolve(h(req, res, new URL('http://x' + caminho))).then(() => { let j = {}; try { j = JSON.parse(res._b); } catch (e) { /* */ } return { st: res._s, j }; });
}
(async () => {
  for (const f of fs.readdirSync(raiz).filter((d) => /drive-imagens$/.test(d))) { const s = fs.readFileSync(path.join(raiz, f, 'auth.js'), 'utf8'), env = /process\.env\.([A-Z_]+USUARIOS)/.exec(s); if (env) process.env[env[1]] = LISTA; }
  process.env.GIRIMG_USUARIOS = process.env.GOODIMG_USUARIOS = LISTA;
  let volta = 0;
  for (const [pasta, rota] of MODULOS) {
    volta++;   /* (as duas rotas do estoque têm a mesma conta: outros aparelhos em cada volta) */
    const oi = (usuario, senha, ip) => pedir(pasta, rota, { usuario, senha }, volta + '.' + ip);
    let r = await oi('Diego', 'certa1', '1.1.1.1');
    assert.ok(r.st === 200 && r.j.ok && r.j.token, rota + ': a senha certa entra — ' + r.st + ' ' + JSON.stringify(r.j));
    for (const n of HERDADOS.concat(['fulano'])) for (const s of [String(({})[n]), '', 'undefined']) { r = await oi(n, s, '1.1.1.2'); assert.ok(r.st === 401 && !r.j.token, rota + ': ' + n + ' não está na lista'); }
    for (let i = 0; i < 5; i++) { r = await oi(i % 2 ? 'diego ' : 'Diego', 'errada' + i, '2.2.2.2'); assert.strictEqual(r.st, 401, rota + ': errada ' + i); }
    r = await oi('Diego', 'certa1', '2.2.2.2');
    assert.ok(r.st === 429 && !r.j.token && /muitas senhas erradas/.test(r.j.erro), rota + ': depois de 5 erradas nem a certa entra desse aparelho — ' + r.st);
    if (rota === '/estoque/login') assert.ok(/muitas senhas erradas/.test(r.j.mensagem), 'o app antigo lê `mensagem`');
    r = await oi('Diego', 'certa1', '3.3.3.3'); assert.ok(r.st === 200 && r.j.token, rota + ': outro aparelho entra');
    r = await oi('Lucas', 'certa2', '2.2.2.2'); assert.ok(r.st === 200 && r.j.token, rota + ': outra pessoa, no mesmo aparelho, entra');
  }
  /* ═══ o Ponto ═══ */
  { const c = require('crypto'), sal = 'ab12'; PESSOAS[0].senha_hash = sal + ':' + c.scryptSync('minha', sal, 32).toString('hex'); }
  const po = (email, senha, ip) => pedir('ponto', '/ponto/login', { email, senha }, ip);
  let r = await po('ZE@galpao.local ', 'minha', '1.1.1.1'); assert.ok(r.st === 200 && r.j.token, 'o Ponto: a senha certa entra — ' + JSON.stringify(r));
  for (const e of ['*', '%', 'z*', 'ze@galpao.loca*']) { r = await po(e, 'minha', '1.1.1.1'); assert.ok(r.st === 401 && !r.j.token && !r.j.nome, 'o Ponto: o e-mail ' + e + ' não é de ninguém'); }
  for (let i = 0; i < 5; i++) { r = await po('ze@galpao.local', 'x' + i, '2.2.2.2'); assert.strictEqual(r.st, 401); }
  r = await po('ze@galpao.local', 'minha', '2.2.2.2'); assert.ok(r.st === 429 && /muitas senhas/.test(r.j.erro) && !r.j.token, 'o Ponto: o limite');
  r = await po('ze@galpao.local', 'minha', '3.3.3.3'); assert.ok(r.j.token, 'o Ponto: de outro aparelho entra');
  const g = (token, ip) => pedir('ponto', '/ponto/admin/login', { token }, ip), rota = (token, ip) => pedir('ponto', '/ponto/admin/funcionarios', null, ip, { 'x-admin-token': token }, 'GET');
  assert.strictEqual((await g('gestor-certo', '4.4.4.4')).st, 200); assert.strictEqual((await rota('gestor-certo', '4.4.4.4')).st, 200);
  for (const t of ['', null, undefined, {}, ['gestor-certo'], true]) assert.strictEqual((await g(t, '4.4.4.5')).st, 401, 'token ' + JSON.stringify(t));
  for (let i = 0; i < 10; i++) assert.strictEqual((await (i % 2 ? g : rota)('chute' + i, '5.5.5.5')).st, 401);
  assert.strictEqual((await g('gestor-certo', '5.5.5.5')).st, 401, 'o gestor: 10 erradas do aparelho, nem o certo entra (no login)');
  assert.strictEqual((await rota('gestor-certo', '5.5.5.5')).st, 401, '…nem nas rotas');
  for (let k = 0; k < 40; k++) await g('chute' + k, '6.6.6.' + k);
  assert.strictEqual((await g('gestor-certo', '4.4.4.4')).st, 200, 'errar de propósito em outros lugares não tranca o gestor');
  _fim = true;
  console.log('ok — todo login do serviço tem limite de senhas erradas, e só entra quem está cadastrado (estoque, Frágil, lixas, respostas, imagens e ponto)');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
