'use strict';
/* scripts/teste-login-so-cadastrado.js — SÓ ENTRA (E CONTINUA) QUEM ESTÁ CADASTRADO NA EMPRESA (26/12/2026, a revisão geral do WMS).
   A. a peça (lib/checkout/operadores): a lista só tem o que está escrito na variável; nome de fora não existe, seja qual for; a senha
      vazia não entra; quem saiu da lista;
   B. o login e o portão REAIS das três: o cadastrado entra e usa; o de fora não ganha sessão; a sessão de quem saiu da lista cai na
      hora; a lista vazia não derruba quem está trabalhando; a chave do admin segue valendo. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'login-cadastrado-'));
process.env.ADMIN_KEY = 'chave-de-teste-login';
process.env.SESSOES_CELULAR_ARQUIVO = path.join(TMP, 'celulares.json');
process.env.TIKTOK_CACHE_DIR = path.join(TMP, 'tiktok');
const LISTA = 'Lucas:senha-l1, Dona Ana : com:dois-pontos ,SemSenha:,:x,solto';
for (const p of ['GIRABKP', 'AMBBKP', 'GOODBKP']) { process.env[p + '_OPERADORES'] = LISTA; process.env[p + '_ADMIN'] = 'Diego'; process.env[p + '_CACHE_DIR'] = path.join(TMP, p); }
{ const k = require.resolve('node-fetch'), d = () => Promise.reject(new Error('rede bloqueada no teste')); d.default = d; require.cache[k] = { id: k, filename: k, loaded: true, exports: d }; global.fetch = d; }

/* os nomes que todo objeto comum "tem" sem ninguém cadastrar */
const HERDADOS = Object.getOwnPropertyNames(Object.prototype);
const valorHerdado = (n) => { let v; try { v = ({})[n]; } catch (e) { v = null; } return String(v); };

/* ═══ A — a peça ═══ */
const O = require('../lib/checkout/operadores');
{ const l = O.lerLista(LISTA);
  assert.deepStrictEqual(Object.keys(l), ['Lucas', 'Dona Ana', 'SemSenha']);
  assert.strictEqual(l['Dona Ana'], 'com:dois-pontos', 'a senha pode ter dois-pontos');
  assert.ok(O.senhaConfere(l, 'Lucas', 'senha-l1') && !O.senhaConfere(l, 'Lucas', 'senha-l2') && !O.senhaConfere(l, 'lucas', 'senha-l1'));
  assert.ok(!O.senhaConfere(l, 'SemSenha', ''), 'cadastrado sem senha não entra com ela vazia');
  assert.ok(!O.senhaConfere(l, 'Lucas', undefined) && !O.senhaConfere(null, 'Lucas', 'x'));
  assert.ok(HERDADOS.length > 5);
  for (const n of HERDADOS) { assert.strictEqual(l[n], undefined, 'a lista não tem ' + n); assert.ok(!O.cadastrado(l, n) && !O.cadastrado({ Lucas: 'x' }, n) && !O.senhaConfere(l, n, valorHerdado(n)) && !O.senhaConfere({}, n, valorHerdado(n)) && !O.segueCadastrado(LISTA, n), n); }
  assert.ok(O.segueCadastrado(LISTA, 'Lucas') && !O.segueCadastrado(LISTA, 'Ygor') && O.segueCadastrado('', 'Ygor') && O.segueCadastrado(undefined, 'Ygor')); }

/* o portão tira do pedido SÓ a sessão */
{ const req = { method: 'GET', headers: { cookie: 'a=1; bkp_sess=x.y; b=2' } }, antes = process.env.AMBBKP_OPERADORES;
  const portao = require('../lib/checkout/portao-sessao').criar('amb', { validarSessao: (c) => (/bkp_sess=/.test(c) ? 'Saiu' : null), lerChaveAdmin: () => '', json: (r, st) => { r.st = st; } });
  const res = {}; assert.strictEqual(portao(req, res, '/amb-checkout-offline/sku-info', new URL('http://x/')), true);
  assert.deepStrictEqual([res.st, req.headers.cookie, req._op, process.env.AMBBKP_OPERADORES], [401, 'a=1; b=2', undefined, antes]); }

/* ═══ B — as três, de verdade ═══ */
const EMPRESAS = [['GIRABKP', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline'], ['AMBBKP', 'amb-checkout-offline/index.js', '/amb-checkout-offline'], ['GOODBKP', 'good-checkout-offline/index.js', '/good-checkout-offline']];
(async () => {
  for (const [tag, arq, P] of EMPRESAS) {
    const h = require(path.join(raiz, arq)).routes(async (req) => req._corpo || {});
    const pedir = async (method, caminho, o) => {
      const cab = {}, res = { _s: 200, _b: '', writeHead(s, c) { this._s = s; if (c) Object.assign(cab, c); }, setHeader(k, v) { cab[k.toLowerCase()] = v; }, write(b) { this._b += String(b || ''); }, end(b) { this._b += String(b || ''); } };
      await h({ method, url: P + caminho, headers: Object.assign({}, o && o.cookie ? { cookie: o.cookie } : {}, o && o.chave ? { 'x-admin-key': o.chave } : {}), _corpo: o && o.corpo }, res, new URL('http://x' + P + caminho));
      let j = null; try { j = JSON.parse(res._b); } catch (e) { /* */ }
      return { st: res._s, j, cab, cookie: cab['set-cookie'] ? [].concat(cab['set-cookie'])[0].split(';')[0] : null };
    };
    const entrar = (nome, senha) => pedir('POST', '/login', { corpo: { nome, senha } });
    const bom = await entrar('Lucas', 'senha-l1');
    assert.ok(bom.j.ok && bom.cookie, tag + ': o cadastrado entra');
    for (const n of HERDADOS.concat(['Fulano', 'SemSenha'])) for (const s of [valorHerdado(n), '', 'undefined']) {
      const r = await entrar(n, s);
      assert.ok(r.j && r.j.ok === false && !r.cookie, tag + ': ' + n + ' não está na lista (ou não tem senha) e não entra');
    }
    const passa = async (o) => (await pedir('GET', '/sku-info', o)).st !== 401;
    assert.ok(await passa({ cookie: bom.cookie }), tag + ': o cadastrado usa');
    process.env[tag + '_OPERADORES'] = 'Ygor:outra';
    assert.ok(!(await passa({ cookie: bom.cookie })), tag + ': saiu da lista da empresa, a sessão cai na hora');
    /* (Codex #1983) o admin que saiu da lista, com o nome ainda na variável dos admins: as rotas públicas que conferem a sessão sozinhas
       também não o conhecem mais */
    process.env[tag + '_OPERADORES'] = 'Diego:senha-d,Lucas:senha-l1';
    const adm = await entrar('Diego', 'senha-d'), dash = async () => { const r = await pedir('GET', '/dashboard', { cookie: 'antes=1; ' + adm.cookie + '; outro=2' }); return r.st; };
    assert.ok(adm.cookie && (await dash()) === 200, tag + ': o admin cadastrado abre o dashboard');
    const lote = async () => { const r = await pedir('GET', '/danfes-lote', { cookie: adm.cookie }); return r.st + ' ' + JSON.stringify(r.j) + ' ' + (r.cab.Location || r.cab.location || ''); };
    const lote1 = await lote();
    process.env[tag + '_OPERADORES'] = 'Ygor:outra';
    assert.notStrictEqual(await dash(), 200, tag + ': o admin que saiu da lista não abre mais o dashboard');
    assert.notStrictEqual(await lote(), lote1, tag + ': nem o lote de DANFEs');
    assert.ok(await passa({ cookie: bom.cookie, chave: process.env.ADMIN_KEY }), tag + ': a chave do admin segue valendo');
    process.env[tag + '_OPERADORES'] = '';
    assert.ok(await passa({ cookie: bom.cookie }), tag + ': a lista vazia não derruba quem está trabalhando');
    process.env[tag + '_OPERADORES'] = LISTA;
  }
  /* 26/12 — a sessão de uma empresa não vale na outra (a revisão de segurança dos agentes): o mesmo nome pode ser estoquista numa e admin na outra */
  { const SO = require('../lib/checkout/sessao-operador'), monta = (arq, P) => { const h = require(path.join(raiz, arq)).routes(async (req) => req._corpo || {}); return async (method, caminho, o) => { const cab = {}, res = { _s: 200, _b: '', writeHead(s, c) { this._s = s; if (c) Object.assign(cab, c); }, setHeader(k, v) { cab[k.toLowerCase()] = v; }, write(b) { this._b += String(b || ''); }, end(b) { this._b += String(b || ''); } };
      await h({ method, url: P + caminho, headers: o && o.cookie ? { cookie: o.cookie } : {}, _corpo: o && o.corpo }, res, new URL('http://x' + P + caminho)); return { st: res._s, cookie: cab['set-cookie'] ? [].concat(cab['set-cookie'])[0].split(';')[0] : null }; }; };
    for (const [tag] of EMPRESAS) { process.env[tag + '_OPERADORES'] = 'Lucas:s1,Diego:s2'; }
    const h = EMPRESAS.map(([, arq, P]) => monta(arq, P)), c = []; for (const f of h) c.push((await f('POST', '/login', { corpo: { nome: 'Diego', senha: 's2' } })).cookie);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const r = [(await h[j]('GET', '/sku-info', { cookie: c[i] })).st !== 401, (await h[j]('GET', '/dashboard', { cookie: c[i] })).st === 200, (await h[j]('GET', '/agentes', { cookie: c[i] })).st === 200]; assert.deepStrictEqual(r, [i === j, i === j, i === j], 'sessão da ' + EMPRESAS[i][0] + ' na ' + EMPRESAS[j][0]); }
    /* a de antes de 26/12 (não diz a empresa) vale até cair; e quem não manda a empresa segue como era */
    const antiga = 'bkp_sess=' + SO.assinarSessao('Lucas'), nova = 'bkp_sess=' + SO.assinarSessao('Lucas', undefined, null, 'AMBBKP'); assert.deepStrictEqual([SO.validarSessao(antiga, undefined, 'GOODBKP'), SO.validarSessao(nova, undefined, 'GOODBKP'), SO.validarSessao(nova, undefined, 'AMBBKP'), SO.validarSessao(nova)], ['Lucas', null, 'Lucas', 'Lucas']); }
  _fim = true;
  console.log('ok — só entra e só continua quem está cadastrado na lista da empresa, nas três');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
