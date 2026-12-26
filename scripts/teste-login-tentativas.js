'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* scripts/teste-login-tentativas.js — O LOGIN COM LIMITE DE SENHAS ERRADAS (04/12/2026)

   O dono: "O login, ta 100% seguro anti ataque haver?". Os nomes dos operadores são públicos (/operadores) e não havia limite
   de tentativas: dava pra chutar senha num nome sem parar. Aqui, com o código de PRODUÇÃO:
     A. a peça lib/checkout/login-tentativas (relógio de mentira): 5 erradas do mesmo aparelho no mesmo nome → 15 min sem
        tentar ali; outro aparelho continua; 20 de qualquer lugar no mesmo nome → o nome inteiro 15 min; acertar zera;
        passou o tempo, volta; registro de muito aparelho não derruba o bloqueio de quem ataca;
     B. de onde vem o IP (o que o Cloudflare do Render põe — quem pede não forja);
     C. a rota POST /login de verdade das TRÊS empresas: o 6º chute do mesmo aparelho é recusado sem nem conferir a senha
        (nem a certa entra), o estoquista de outro aparelho entra, nome inventado não conta, acertar zera, o cookie só
        vai por https (Secure) quando a conexão é https;
     D. a chave da sessão: SESSION_SECRET_WMS na frente, ADMIN_KEY senão, e nada escrito no código (sem as duas, uma
        sorteada); o nome antigo, SESSION_SECRET sozinho, não vale mais. */
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');

const raiz = path.join(__dirname, '..');
process.env.ADMIN_KEY = process.env.ADMIN_KEY || 'chave-teste-login';
const L = require('../lib/checkout/login-tentativas');

let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A. a peça ═══ */
  { let t = 1e12;
    const x = L.criar({ agora: () => t });
    for (let i = 0; i < 4; i++) { assert.deepStrictEqual(x.pode('/g', '1.1.1.1', 'Lucas'), { ok: true }, 'a ' + (i + 1) + 'ª pode'); x.errou('/g', '1.1.1.1', 'Lucas'); }
    assert.deepStrictEqual(x.pode('/g', '1.1.1.1', 'Lucas'), { ok: true }, 'a 5ª ainda pode');
    x.errou('/g', '1.1.1.1', 'Lucas');
    assert.deepStrictEqual(x.pode('/g', '1.1.1.1', 'Lucas'), { ok: false, espera_s: 900 }, 'depois de 5 erradas: 15 min');
    assert.deepStrictEqual(x.pode('/g', '1.1.1.1', ' LUCAS '), { ok: false, espera_s: 900 }, 'o nome com outra caixa ou espaço é o mesmo');
    assert.deepStrictEqual(x.pode('/g', '2.2.2.2', 'Lucas'), { ok: true }, 'outro aparelho continua entrando');
    assert.deepStrictEqual(x.pode('/g', '1.1.1.1', 'Ygor'), { ok: true }, 'outro nome no mesmo aparelho continua');
    assert.deepStrictEqual(x.pode('/a', '1.1.1.1', 'Lucas'), { ok: true }, 'outra empresa continua');
    t += 10 * 60 * 1000;
    assert.deepStrictEqual(x.pode('/g', '1.1.1.1', 'Lucas'), { ok: false, espera_s: 300 }, 'faltando 5 min');
    t += 5 * 60 * 1000;
    assert.deepStrictEqual(x.pode('/g', '1.1.1.1', 'Lucas'), { ok: true }, 'passou o tempo: volta');
    /* as erradas fora da janela de 15 min não somam */
    for (let i = 0; i < 4; i++) x.errou('/g', '3.3.3.3', 'Ana');
    t += 16 * 60 * 1000;
    x.errou('/g', '3.3.3.3', 'Ana');
    assert.deepStrictEqual(x.pode('/g', '3.3.3.3', 'Ana'), { ok: true }, 'as 4 de antes saíram da janela');
    /* acertar zera o aparelho e o nome */
    for (let i = 0; i < 4; i++) x.errou('/g', '4.4.4.4', 'Bia');
    x.acertou('/g', '4.4.4.4', 'Bia');
    for (let i = 0; i < 4; i++) x.errou('/g', '4.4.4.4', 'Bia');
    assert.deepStrictEqual(x.pode('/g', '4.4.4.4', 'Bia'), { ok: true }, 'acertou: a conta recomeça');
    /* o nome, de qualquer lugar: 20 erradas (4 por aparelho, em 5 aparelhos) → o nome inteiro */
    for (let a = 0; a < 5; a++) for (let i = 0; i < 4; i++) x.errou('/g', '9.9.9.' + a, 'Diego');
    assert.deepStrictEqual(x.pode('/g', '8.8.8.8', 'Diego'), { ok: false, espera_s: 900 }, 'quem troca de rede a cada tentativa também para');
    assert.deepStrictEqual(x.pode('/g', '8.8.8.8', 'Bia'), { ok: true }, 'só aquele nome');
    /* muito registro: o bloqueio de quem ataca não sai pra dar lugar */
    const y = L.criar({ agora: () => t });
    for (let i = 0; i < 5; i++) y.errou('/g', '6.6.6.6', 'Alvo');
    for (let i = 0; i < 6000; i++) y.errou('/g', '10.0.' + Math.floor(i / 250) + '.' + (i % 250), 'Alvo2');
    assert.strictEqual(y.pode('/g', '6.6.6.6', 'Alvo').ok, false, 'o bloqueio continua depois de 6000 registros');
    assert.ok(y._tamanho() <= 5001, 'a memória tem teto: ' + y._tamanho());
    assert.strictEqual(L.textoEspera(900), 'espere 15 min'); assert.strictEqual(L.textoEspera(61), 'espere 2 min'); assert.strictEqual(L.textoEspera(40), 'espere 40 s');
  }

  /* ═══ B. o IP ═══ */
  assert.strictEqual(L.ipDe({ headers: { 'cf-connecting-ip': '200.1.1.1', 'x-forwarded-for': '6.6.6.6, 104.22.0.1' } }), '200.1.1.1', 'o do Cloudflare na frente (o X-Forwarded-For quem pede forja)');
  assert.strictEqual(L.ipDe({ headers: { 'true-client-ip': '200.1.1.2', 'x-forwarded-for': '6.6.6.6' } }), '200.1.1.2');
  assert.strictEqual(L.ipDe({ headers: { 'x-forwarded-for': '201.0.0.1, 104.22.0.1' } }), '201.0.0.1', 'sem o do Cloudflare: o 1º do X-Forwarded-For');
  assert.strictEqual(L.ipDe({ headers: {}, socket: { remoteAddress: '::1' } }), '::1');
  assert.strictEqual(L.ipDe({}), '?');

  /* ═══ C. a rota de verdade das três ═══ */
  const EMPRESAS = [['girassol', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline', 'GIRABKP_OPERADORES'],
    ['amb', 'amb-checkout-offline/index.js', '/amb-checkout-offline', 'AMBBKP_OPERADORES'],
    ['good', 'good-checkout-offline/index.js', '/good-checkout-offline', 'GOODBKP_OPERADORES']];
  for (const [, , , env] of EMPRESAS) process.env[env] = 'Lucas:senha-lucas-1,Ygor:senha-ygor-2';
  async function entrar(h, P, corpo, headers) {
    const req = { method: 'POST', url: P + '/login', headers: Object.assign({ 'content-type': 'application/json' }, headers || {}), _corpo: corpo };
    const cab = {};
    const res = { _s: 200, _b: '', writeHead(s, h2) { this._s = s; if (h2) Object.assign(cab, h2); }, setHeader(k, v) { cab[k.toLowerCase()] = v; }, write(b) { this._b += String(b || ''); }, end(b) { this._b += String(b || ''); } };
    await h(req, res, new URL('http://x' + P + '/login'));
    let j = null; try { j = JSON.parse(res._b); } catch (e) { /* */ }
    return { j, cookie: cab['set-cookie'] || null };
  }
  { const comuns = require('fs').readFileSync(path.join(raiz, 'lib/checkout/rotas-comuns.js'), 'utf8');
    const pecaOp = require('fs').readFileSync(path.join(raiz, 'lib/checkout/operadores.js'), 'utf8');   /* (26/12: a conferência é da peça única) */
    assert.ok(comuns.includes('if (Operadores.senhaConfere(ops, nome, senha)) {') && pecaOp.includes('return crypto.timingSafeEqual(hash(lista[nome]), hash(senha));') && !/String\(ops\[nome\]\) === senha/.test(comuns),
      'a senha conferida em tempo constante (o tempo da resposta não diz quantas letras acertou)'); }
  for (const [emp, arq, P] of EMPRESAS) {
    const h = require(path.join(raiz, arq)).routes(async (req) => req._corpo || {});   /* (o readBody do servidor: o corpo do pedido) */
    const robo = { 'cf-connecting-ip': '45.1.1.' + emp.length };
    let r = await entrar(h, P, { nome: 'Lucas', senha: 'senha-lucas-1' }, { 'cf-connecting-ip': '177.0.0.1', 'x-forwarded-proto': 'https' });
    assert.ok(r.j && r.j.ok === true && /; HttpOnly; SameSite=Lax; Secure; Max-Age=\d+$/.test(r.cookie), emp + ': a senha certa entra, e por https o cookie é Secure: ' + JSON.stringify(r));
    r = await entrar(h, P, { nome: 'Lucas', senha: 'senha-lucas-1' }, { 'cf-connecting-ip': '177.0.0.1' });
    assert.ok(r.j.ok === true && !/Secure/.test(r.cookie), emp + ': sem https (teste local) o cookie vai sem o Secure');
    for (let i = 0; i < 5; i++) {
      r = await entrar(h, P, { nome: 'Lucas', senha: 'chute-' + i }, robo);
      assert.deepStrictEqual(r.j, { ok: false, erro: 'nome ou senha inválidos' }, emp + ': o ' + (i + 1) + 'º chute é só senha errada');
    }
    r = await entrar(h, P, { nome: 'Lucas', senha: 'senha-lucas-1' }, robo);
    assert.ok(r.j.ok === false && r.j.bloqueado === true && r.j.espera_s === 900 && r.j.erro === 'muitas senhas erradas seguidas — espere 15 min e tente de novo' && !r.cookie,
      emp + ': o 6º do mesmo aparelho é recusado sem conferir a senha (nem a certa entra): ' + JSON.stringify(r.j));
    r = await entrar(h, P, { nome: 'Lucas', senha: 'senha-lucas-1' }, { 'cf-connecting-ip': '177.0.0.9' });
    assert.ok(r.j.ok === true && r.cookie, emp + ': o Lucas, do aparelho dele, entra');
    r = await entrar(h, P, { nome: 'Ygor', senha: 'senha-ygor-2' }, robo);
    assert.ok(r.j.ok === true, emp + ': outro nome no aparelho bloqueado entra (o bloqueio é do par aparelho + nome)');
    for (let i = 0; i < 8; i++) await entrar(h, P, { nome: 'Fulano', senha: 'x' }, { 'cf-connecting-ip': '45.9.9.9' });
    r = await entrar(h, P, { nome: 'Fulano', senha: 'x' }, { 'cf-connecting-ip': '45.9.9.9' });
    assert.deepStrictEqual(r.j, { ok: false, erro: 'nome ou senha inválidos' }, emp + ': nome que não existe não conta (e não ocupa memória)');
    for (let i = 0; i < 4; i++) await entrar(h, P, { nome: 'Ygor', senha: 'errei' }, { 'cf-connecting-ip': '177.5.5.5' });
    await entrar(h, P, { nome: 'Ygor', senha: 'senha-ygor-2' }, { 'cf-connecting-ip': '177.5.5.5' });
    for (let i = 0; i < 4; i++) await entrar(h, P, { nome: 'Ygor', senha: 'errei' }, { 'cf-connecting-ip': '177.5.5.5' });
    r = await entrar(h, P, { nome: 'Ygor', senha: 'senha-ygor-2' }, { 'cf-connecting-ip': '177.5.5.5' });
    assert.ok(r.j.ok === true, emp + ': acertar zera a conta (4 erradas, entra, mais 4 erradas: ainda entra)');
  }

  /* ═══ D. a chave da sessão ═══ */
  const chave = (env) => {
    const r = spawnSync(process.execPath, ['-e', 'process.stdout.write(require(' + JSON.stringify(path.join(raiz, 'lib/checkout/sessao-operador')) + ').SESS_SECRET)'], { encoding: 'utf8', env: Object.assign({ PATH: process.env.PATH }, env) });
    return { chave: r.stdout, aviso: r.stderr };
  };
  assert.strictEqual(chave({ SESSION_SECRET_WMS: 's1', ADMIN_KEY: 'a1' }).chave, 's1', 'a SESSION_SECRET_WMS na frente (a sessão separada da ADMIN_KEY dos links)');
  assert.strictEqual(chave({ SESSION_SECRET: 'velha', ADMIN_KEY: 'a1' }).chave, 'a1', 'o nome antigo, SESSION_SECRET sozinho, não vale mais (o dono: "Muda pra session_secret_wms")');
  { const so = chave({ SESSION_SECRET: 'velha' }).chave; assert.ok(/^[0-9a-f]{64}$/.test(so), 'só com o nome antigo: chave sorteada, não a velha'); }
  assert.strictEqual(chave({ ADMIN_KEY: 'a1' }).chave, 'a1', 'sem ela, a ADMIN_KEY (como sempre)');
  { const a = chave({}), b = chave({});
    assert.ok(/^[0-9a-f]{64}$/.test(a.chave) && a.chave !== b.chave && /sem SESSION_SECRET_WMS nem ADMIN_KEY/.test(a.aviso), 'sem as duas: uma chave sorteada a cada vez que sobe, com aviso no log');
    const fonte = require('fs').readFileSync(path.join(raiz, 'lib/checkout/sessao-operador.js'), 'utf8');
    assert.ok(!/'bkp-sess-2026'/.test(fonte), 'nenhuma chave escrita no código'); }
  /* a assinatura conferida em tempo constante: a certa vale, a errada e a do mesmo tamanho com letra acentuada (outro
     tamanho em bytes) são recusadas — sem estourar */
  { const SO = require('../lib/checkout/sessao-operador');
    const v = SO.assinarSessao('Lucas'), [pl, sig] = v.split('.');
    assert.strictEqual(SO.validarSessao('bkp_sess=' + v), 'Lucas', 'a assinatura certa vale');
    assert.strictEqual(SO.validarSessao('bkp_sess=' + pl + '.' + (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1)), null, 'uma letra trocada: recusada');
    let r; assert.doesNotThrow(() => { r = SO.validarSessao('bkp_sess=' + pl + '.é' + sig.slice(1)); }, 'letra acentuada não estoura');
    assert.strictEqual(r, null, 'e é recusada');
    assert.strictEqual(SO.validarSessao('bkp_sess=' + pl + '.' + sig.slice(1)), null, 'assinatura mais curta: recusada'); }

  _fim = true;
  console.log('ok — login com limite de senhas erradas (aparelho + nome, e o nome de qualquer lugar), nas três empresas; cookie Secure por https; a chave da sessão sem reserva escrita');
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
