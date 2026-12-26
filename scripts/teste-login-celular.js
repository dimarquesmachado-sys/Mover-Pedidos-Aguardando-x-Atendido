'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* scripts/teste-login-celular.js — O LOGIN ÚNICO NO CELULAR (06/12/2026)

   O dono: "Outra coisa q nao pode sao 2 logins d mm usuario em celular. Pois cada um tem o seu. Tem como evitar?" — e,
   escolhendo: 1 celular + 1 computador por usuário; o login no 2º celular é RECUSADO enquanto o 1º estiver aberto; os admins
   ficam livres. O que ficou preso, o admin libera (🔓 Logins abertos). Com o código de PRODUÇÃO:
     A. a peça (lib/checkout/sessao-operador): o registro — abrir, recusar o 2º celular, o mesmo celular de novo, a sessão que
        já caiu (as 14 h e a meia-noite) não tranca, Sair, liberar, a sessão do celular conferida no registro, o cookie de
        antes, o arquivo (relido; o que não lê começa vazio); o aparelho e o celular pelo navegador;
     B. a rota POST /login de verdade das TRÊS empresas: o celular entra e ganha o cookie do aparelho; o 2º celular é recusado
        (com a hora e o que fazer); o mesmo celular entra de novo; o computador não conta; o admin é livre; a mesma pessoa
        em duas empresas; o Sair (POST /logout) solta;
     C. as rotas do 🔓 Logins abertos (lib/checkout/rotas-logins-abertos): só admin; a lista das empresas todas; liberar (o
        celular de antes cai); o que já não estava aberto; a tela, com o menu do WMS (o item só pra admin, só no celular);
     D. o ⎋ Sair do painel também sai no servidor (o celular solta). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'login-celular-'));
process.env.SESSOES_CELULAR_ARQUIVO = path.join(tmp, 'sessoes-celular.json');   /* (antes de a peça carregar: nunca o /data) */
process.env.ADMIN_KEY = process.env.ADMIN_KEY || 'chave-teste-celular';
const SO = require('../lib/checkout/sessao-operador');
const T = (iso) => Date.parse(iso);
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A — a peça ═══ */
  assert.ok(SO.ehCelular(ANDROID) && SO.ehCelular(IPHONE) && !SO.ehCelular(PC) && !SO.ehCelular(''), 'o celular pelo navegador');
  assert.strictEqual(SO.chaveDoCelular('/g', ' Lucas '), '/g|lucas');
  { const a = SO.novoAparelho(), b = SO.novoAparelho();
    assert.ok(a !== b && /^[A-Za-z0-9_-]{16,64}$/.test(a), 'o aparelho: sorteado');
    assert.strictEqual(SO.aparelhoDe('x=1; bkp_aparelho=' + a + '; y=2'), a);
    assert.deepStrictEqual([SO.aparelhoDe('bkp_aparelho=curto'), SO.aparelhoDe('bkp_aparelho=' + a + '"'), SO.aparelhoDe('')], [null, null, null], 'o que não é um aparelho: nada');
    assert.strictEqual(SO.cookieDoAparelho(a, '/g', true), 'bkp_aparelho=' + a + '; Path=/g; HttpOnly; SameSite=Lax; Secure; Max-Age=34560000'); }
  assert.deepStrictEqual([SO.horaEmBrasilia('2026-12-06T11:05:00Z'), SO.horaEmBrasilia('x')], ['08:05', '?']);
  const manha = T('2026-12-06T08:00:00-03:00');
  let r = SO.abrirCelular({ chave: '/g|lucas', aparelho: 'APARELHO-DO-LUCAS-1', ua: ANDROID, empresa: 'Girassol', agora: manha });
  assert.ok(r.ok && typeof r.s === 'string' && r.s.length >= 12, 'o 1º celular abre');
  const cel1 = 'bkp_sess=' + SO.assinarSessao('lucas', manha, { k: '/g|lucas', s: r.s });
  assert.strictEqual(SO.validarSessao(cel1, manha + 60000), 'lucas', 'a sessão do celular vale');
  assert.deepStrictEqual(SO.abrirCelular({ chave: '/g|lucas', aparelho: 'OUTRO-CELULAR-0001', agora: manha + 3600000 }), { ok: false, desde: '2026-12-06T11:00:00.000Z' }, 'o 2º celular: recusado, com desde quando o 1º está aberto');
  assert.strictEqual(SO.validarSessao(cel1, manha + 3600001), 'lucas', 'e o 1º continua');
  /* o mesmo celular de novo (perdeu a sessão, outra aba): entra — a sessão de antes dele sai */
  r = SO.abrirCelular({ chave: '/g|lucas', aparelho: 'APARELHO-DO-LUCAS-1', ua: ANDROID, empresa: 'Girassol', agora: manha + 7200000 });
  const cel1b = 'bkp_sess=' + SO.assinarSessao('lucas', manha + 7200000, { k: '/g|lucas', s: r.s });
  assert.deepStrictEqual([r.ok, SO.validarSessao(cel1b, manha + 7200001), SO.validarSessao(cel1, manha + 7200001)], [true, 'lucas', null], 'o mesmo celular entra; a sessão velha dele não vale mais');
  /* a lista */
  assert.deepStrictEqual(SO.celularesAbertos(manha + 7200002), [{ chave: '/g|lucas', empresa: 'Girassol', nome: 'lucas', desde: '2026-12-06T13:00:00.000Z', ua: ANDROID }]);
  /* a sessão que já caiu não tranca: à meia-noite, e 14 h depois */
  assert.strictEqual(SO.abrirCelular({ chave: '/g|lucas', aparelho: 'OUTRO-CELULAR-0001', agora: T('2026-12-06T23:59:00-03:00') }).ok, false, 'até a meia-noite: o outro não entra');
  r = SO.abrirCelular({ chave: '/g|lucas', aparelho: 'OUTRO-CELULAR-0001', agora: T('2026-12-07T00:00:30-03:00') });
  assert.deepStrictEqual([r.ok, SO.celularesAbertos(T('2026-12-07T00:00:31-03:00')).map((c) => c.chave)], [true, ['/g|lucas']], 'passou da meia-noite: o outro entra (o de ontem caiu)');
  assert.deepStrictEqual(SO.celularesAbertos(T('2026-12-07T14:00:31-03:00')), [], 'a lista: só o que ainda vale (o que caiu não aparece, mesmo antes de alguém entrar e limpar)');
  assert.deepStrictEqual([SO.sessaoAberta('2026-12-07T06:00:00-03:00', T('2026-12-07T19:59:00-03:00')), SO.sessaoAberta('2026-12-07T06:00:00-03:00', T('2026-12-07T20:00:01-03:00')), SO.sessaoAberta('x', T('2026-12-07T08:00:00-03:00'))],
    [true, false, false], 'as 14 h');
  assert.deepStrictEqual([SO.sessaoAberta('2026-12-06T23:00:00-03:00', T('2026-12-06T23:59:00-03:00')), SO.sessaoAberta('2026-12-06T23:00:00-03:00', T('2026-12-07T00:00:30-03:00'))],
    [true, false], 'e a meia-noite: a de 1 h atrás, de ontem, caiu');
  /* o registro limpa o que caiu quando alguém entra */
  const dia7 = T('2026-12-07T09:00:00-03:00');
  r = SO.abrirCelular({ chave: '/g|ana', aparelho: 'APARELHO-DA-ANA-01', agora: dia7 });
  assert.ok(r.ok);
  assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(process.env.SESSOES_CELULAR_ARQUIVO, 'utf8'))).sort(), ['/g|ana', '/g|lucas'], 'no arquivo (o disco, não a memória)');
  r = SO.abrirCelular({ chave: '/g|ana', aparelho: 'APARELHO-DA-ANA-01', agora: T('2026-12-08T08:00:00-03:00') });
  assert.deepStrictEqual(Object.keys(JSON.parse(fs.readFileSync(process.env.SESSOES_CELULAR_ARQUIVO, 'utf8'))), ['/g|ana'], 'o do lucas, que caiu ontem, saiu');
  /* Sair: só a sessão que está no registro; liberar */
  const t8 = T('2026-12-08T08:00:00-03:00'), ana = 'bkp_sess=' + SO.assinarSessao('ana', t8, { k: '/g|ana', s: r.s });
  assert.deepStrictEqual([SO.fecharCelular('bkp_sess=lixo', t8 + 1), SO.fecharCelular('', t8 + 1)], [{ soltou: false }, { soltou: false }]);
  /* a sessão com a assinatura errada (a chave e a sessão certas, copiadas): não sai nada */
  { const [pl0, sig0] = ana.slice('bkp_sess='.length).split('.');
    assert.deepStrictEqual([SO.fecharCelular('bkp_sess=' + pl0 + '.' + (sig0[0] === 'A' ? 'B' : 'A') + sig0.slice(1), t8 + 500), SO.celularesAbertos(t8 + 500).length], [{ soltou: false }, 1], 'forjada: o registro fica'); }
  assert.deepStrictEqual([SO.fecharCelular(ana, t8 + 1000), SO.validarSessao(ana, t8 + 2000), SO.celularesAbertos(t8 + 2000)], [{ soltou: true }, null, []], 'Sair: sai do registro e a sessão cai');
  assert.deepStrictEqual(SO.fecharCelular(ana, t8 + 3000), { soltou: false }, 'de novo: nada');
  r = SO.abrirCelular({ chave: '/g|ana', aparelho: 'APARELHO-DA-ANA-02', agora: t8 + 4000 });
  const ana2 = 'bkp_sess=' + SO.assinarSessao('ana', t8 + 4000, { k: '/g|ana', s: r.s });
  assert.deepStrictEqual([r.ok, SO.liberarCelular('/g|ana'), SO.validarSessao(ana2, t8 + 5000), SO.liberarCelular('/g|ana'), SO.liberarCelular('/g|ninguem')], [true, true, null, false, false], 'liberar: a sessão daquele celular cai');
  /* o cookie de ANTES (sem k/s) e o do computador: não passam pelo registro */
  assert.strictEqual(SO.validarSessao('bkp_sess=' + SO.assinarSessao('lucas', t8), t8 + 1), 'lucas', 'sem k/s: vale como sempre');
  assert.strictEqual(SO.validarSessao('bkp_sess=' + SO.assinarSessao('lucas', t8, { k: '/g|lucas' }), t8 + 1), 'lucas', 'k sem s: a sessão nem leva (é o cookie de sempre)');
  /* o arquivo: relido de novo (como depois de reiniciar o servidor); o que não lê começa vazio (ninguém trancado) */
  r = SO.abrirCelular({ chave: '/g|beto', aparelho: 'APARELHO-DO-BETO-1', agora: t8 + 6000 });
  const beto = 'bkp_sess=' + SO.assinarSessao('beto', t8 + 6000, { k: '/g|beto', s: r.s });
  SO.usarArquivoDoRegistro(process.env.SESSOES_CELULAR_ARQUIVO);   /* (relê do disco) */
  assert.deepStrictEqual([SO.validarSessao(beto, t8 + 7000), SO.abrirCelular({ chave: '/g|beto', aparelho: 'OUTRO-CELULAR-0002', agora: t8 + 8000 }).ok], ['beto', false], 'reiniciou: o registro continua');
  const ruim = path.join(tmp, 'ruim.json');
  fs.writeFileSync(ruim, '{ quebrado');
  SO.usarArquivoDoRegistro(ruim);
  assert.deepStrictEqual([SO.celularesAbertos(t8), SO.abrirCelular({ chave: '/g|beto', aparelho: 'OUTRO-CELULAR-0002', agora: t8 + 9000 }).ok], [[], true], 'o arquivo que não lê: começa vazio');
  assert.ok(JSON.parse(fs.readFileSync(ruim, 'utf8'))['/g|beto'], 'e o próximo login regrava');
  /* o registro que não grava: o celular não entra (não fica uma sessão que o registro não conhece) */
  SO.usarArquivoDoRegistro(path.join(tmp, 'nao-existe', 'pasta', 'x.json'));
  assert.deepStrictEqual(SO.abrirCelular({ chave: '/g|carla', aparelho: 'APARELHO-DA-CARLA', agora: t8 }), { ok: false, erro: 'não consegui registrar o celular — tente de novo' });
  assert.deepStrictEqual(SO.celularesAbertos(t8), [], 'e não ficou na memória');
  /* (Codex #1163) o registro que não grava não muda NADA — nem na memória: o mesmo celular entrando de novo não perde a sessão de
     antes; o Sair diz que não soltou (e a sessão fica, pra tentar de novo); o liberar não solta */
  { const arq = path.join(tmp, 'trava.json');
    SO.usarArquivoDoRegistro(arq);
    const d1 = SO.abrirCelular({ chave: '/g|dora', aparelho: 'APARELHO-DA-DORA-01', agora: t8 }), dora = 'bkp_sess=' + SO.assinarSessao('dora', t8, { k: '/g|dora', s: d1.s });
    fs.mkdirSync(arq + '.tmp');   /* (daqui em diante o arquivo não grava) */
    assert.deepStrictEqual([SO.abrirCelular({ chave: '/g|dora', aparelho: 'APARELHO-DA-DORA-01', agora: t8 + 1000 }), SO.validarSessao(dora, t8 + 1001), SO.celularesAbertos(t8 + 1001).map((c) => c.desde)],
      [{ ok: false, erro: 'não consegui registrar o celular — tente de novo' }, 'dora', ['2026-12-08T11:00:00.000Z']], 'o mesmo celular, sem gravar: a sessão de antes continua');
    assert.deepStrictEqual([SO.fecharCelular(dora, t8 + 2000), SO.validarSessao(dora, t8 + 2001)], [{ erro: 'não consegui soltar este celular — tente sair de novo' }, 'dora'], 'o Sair que não grava: diz, e o celular continua');
    assert.deepStrictEqual([SO.liberarCelular('/g|dora'), SO.validarSessao(dora, t8 + 3001)], [false, 'dora'], 'o liberar que não grava: não solta');
    SO.usarArquivoDoRegistro(arq);   /* (relido do disco: o mesmo da memória) */
    assert.strictEqual(SO.validarSessao(dora, t8 + 4000), 'dora', 'o disco e a memória iguais');
    fs.rmdirSync(arq + '.tmp');
    assert.deepStrictEqual([SO.fecharCelular(dora, t8 + 5000), SO.validarSessao(dora, t8 + 5001)], [{ soltou: true }, null], 'gravando de novo: solta'); }
  SO.usarArquivoDoRegistro(process.env.SESSOES_CELULAR_ARQUIVO);
  fs.writeFileSync(process.env.SESSOES_CELULAR_ARQUIVO, '{}'); SO.usarArquivoDoRegistro(process.env.SESSOES_CELULAR_ARQUIVO);

  /* ═══ B — a rota de verdade das três ═══ */
  const EMPRESAS = [['girassol', 'girassol-backup-offline/gbo-app.js', '/girassol-backup-offline', 'GIRABKP'],
    ['amb', 'amb-checkout-offline/index.js', '/amb-checkout-offline', 'AMBBKP'],
    ['good', 'good-checkout-offline/index.js', '/good-checkout-offline', 'GOODBKP']];
  for (const [, , , tag] of EMPRESAS) { process.env[tag + '_OPERADORES'] = 'Lucas:senha-lucas-1,Ygor:senha-ygor-2,Chefe:senha-chefe-3'; process.env[tag + '_ADMIN'] = 'Chefe'; }
  async function pedir(h, P, rota, corpo, headers) {
    const req = { method: 'POST', url: P + rota, headers: Object.assign({ 'content-type': 'application/json' }, headers || {}), _corpo: corpo };
    const cab = {};
    const res = { _s: 200, _b: '', writeHead(s, h2) { this._s = s; if (h2) Object.assign(cab, h2); }, setHeader(k, v) { cab[k.toLowerCase()] = v; }, write(b) { this._b += String(b || ''); }, end(b) { this._b += String(b || ''); } };
    await h(req, res, new URL('http://x' + P + rota));
    let j = null; try { j = JSON.parse(res._b); } catch (e) { /* */ }
    const ck = [].concat(cab['set-cookie'] || []);
    const valor = (nome) => { const c = ck.find((x) => x.indexOf(nome + '=') === 0); return c ? c.slice(nome.length + 1).split(';')[0] : null; };
    return { j, st: res._s, cookies: ck, sess: valor('bkp_sess'), aparelho: valor('bkp_aparelho') };
  }
  const hs = {};
  for (const [emp, arq, P] of EMPRESAS) {
    const h = hs[emp] = require(path.join(raiz, arq)).routes(async (req) => req._corpo || {});
    const entrar = (nome, ua, aparelho, ip) => pedir(h, P, '/login', { nome, senha: 'senha-' + nome.toLowerCase() + '-' + ({ lucas: 1, ygor: 2, chefe: 3 })[nome.toLowerCase()] },
      Object.assign({ 'user-agent': ua, 'cf-connecting-ip': ip || '177.1.1.' + emp.length }, aparelho ? { cookie: 'bkp_aparelho=' + aparelho } : {}));
    /* o celular entra: a sessão com o registro e o cookie do aparelho */
    let a = await entrar('Lucas', ANDROID);
    assert.ok(a.j && a.j.ok === true && a.sess && a.aparelho && a.cookies.length === 2 && a.cookies[1] === SO.cookieDoAparelho(a.aparelho, P, false), emp + ': o celular entra, e ganha o cookie do aparelho: ' + JSON.stringify(a));
    assert.strictEqual(SO.validarSessao('bkp_sess=' + a.sess), 'Lucas');
    const pl = JSON.parse(Buffer.from(a.sess.split('.')[0], 'base64url').toString());
    assert.deepStrictEqual([pl.k, typeof pl.s], [P + '|lucas', 'string'], emp + ': a sessão leva a chave do registro');
    const lucas1 = a;
    /* o 2º celular: recusado, com a hora e o que fazer; sem a sessão e sem o cookie do aparelho (Codex #1163: o recusado não troca o
       cookie de quem entrou — os dois toques no Entrar) */
    let b = await entrar('Lucas', IPHONE);
    assert.ok(b.j && b.j.ok === false && b.j.outro_celular === true && /^Lucas já está aberto em outro celular \(desde as \d\d:\d\d\) — saia nele \(🚪 Sair\), ou peça pro admin liberar em 🔓 Logins abertos$/.test(b.j.erro) &&
      b.cookies.length === 0, emp + ': o 2º celular é recusado: ' + JSON.stringify(b));
    /* o mesmo celular de novo (com o cookie do aparelho): entra */
    a = await entrar('Lucas', ANDROID, lucas1.aparelho);
    assert.ok(a.j.ok === true && a.sess && !a.aparelho && a.cookies.length === 1, emp + ': o mesmo celular entra (o aparelho ele já tem)');
    assert.strictEqual(SO.validarSessao('bkp_sess=' + lucas1.sess), null, emp + ': a sessão de antes dele não vale mais');
    /* o computador não conta: entra, sem o registro */
    const pc = await entrar('Lucas', PC);
    assert.ok(pc.j.ok === true && pc.cookies.length === 1 && !JSON.parse(Buffer.from(pc.sess.split('.')[0], 'base64url').toString()).k, emp + ': o computador entra (1 celular + 1 computador)');
    /* o admin é livre: dois celulares */
    const c1 = await entrar('Chefe', ANDROID), c2 = await entrar('Chefe', IPHONE);
    assert.ok(c1.j.ok === true && c2.j.ok === true && !JSON.parse(Buffer.from(c2.sess.split('.')[0], 'base64url').toString()).k, emp + ': o admin entra nos dois celulares');
    /* senha errada no 2º celular: o erro da senha (o registro nem é olhado) */
    const err = await pedir(h, P, '/login', { nome: 'Lucas', senha: 'errada' }, { 'user-agent': IPHONE, 'cf-connecting-ip': '177.9.9.' + emp.length });
    assert.deepStrictEqual(err.j, { ok: false, erro: 'nome ou senha inválidos' });
    /* o Sair do celular solta: o 2º celular entra (e ganha o cookie dele) */
    const sai = await pedir(h, P, '/logout', {}, { cookie: 'bkp_sess=' + a.sess, 'user-agent': ANDROID });
    assert.ok(sai.j && sai.j.ok === true, emp + ': saiu');
    b = await entrar('Lucas', IPHONE);
    assert.ok(b.j.ok === true && b.sess && b.aparelho, emp + ': depois do Sair, o outro celular entra');
    hs[emp + 'Lucas'] = b;
  }
  /* (Codex #1163) DOIS TOQUES NO ENTRAR, sem o cookie do aparelho: os dois sorteiam um aparelho — um entra, o outro é recusado SEM cookie
     nenhum (não troca o do que entrou); e o celular, com o cookie do que entrou, entra de novo depois */
  { const P = EMPRESAS[0][2], h = hs.girassol, ygor = (ap) => pedir(h, P, '/login', { nome: 'Ygor', senha: 'senha-ygor-2' }, Object.assign({ 'user-agent': ANDROID, 'cf-connecting-ip': '177.7.7.7' }, ap ? { cookie: 'bkp_aparelho=' + ap } : {}));
    const [y1, y2] = await Promise.all([ygor(), ygor()]);
    const entrou = [y1, y2].filter((y) => y.j.ok === true), recusado = [y1, y2].filter((y) => y.j.ok === false);
    assert.deepStrictEqual([entrou.length, recusado.length, !!entrou[0].aparelho, recusado[0].cookies.length], [1, 1, true, 0], 'um entra (com o cookie do aparelho), o outro recusado sem cookie');
    const y3 = await ygor(entrou[0].aparelho);
    assert.ok(y3.j.ok === true && y3.sess, 'o mesmo celular entra de novo (o cookie dele é o do registro)');
    /* o Sair que não grava (o disco cheio): 500, sem apagar a sessão — o celular continua aberto, e dá pra sair de novo */
    const arq = process.env.SESSOES_CELULAR_ARQUIVO;
    fs.mkdirSync(arq + '.tmp');
    const s1 = await pedir(h, P, '/logout', {}, { cookie: 'bkp_sess=' + y3.sess, 'user-agent': ANDROID });
    assert.deepStrictEqual([s1.st, s1.j, s1.cookies, SO.validarSessao('bkp_sess=' + y3.sess)], [500, { ok: false, erro: 'não consegui soltar este celular — tente sair de novo' }, [], 'Ygor'], 'não soltou: diz, e a sessão fica');
    fs.rmdirSync(arq + '.tmp');
    const s2 = await pedir(h, P, '/logout', {}, { cookie: 'bkp_sess=' + y3.sess, 'user-agent': ANDROID });
    assert.deepStrictEqual([s2.st, s2.j, s2.cookies.length, SO.validarSessao('bkp_sess=' + y3.sess)], [200, { ok: true }, 1, null], 'de novo, gravando: soltou'); }
  /* a mesma pessoa em duas empresas: um celular em cada (a chave é da empresa) */
  assert.deepStrictEqual(SO.celularesAbertos().filter((c) => c.nome === 'lucas').map((c) => c.empresa + ':' + c.chave).sort(),
    ['AMB:/amb-checkout-offline|lucas', 'GOOD:/good-checkout-offline|lucas', 'Girassol:/girassol-backup-offline|lucas'], 'um em cada empresa, com o nome dela');

  /* ═══ C — as rotas do 🔓 Logins abertos ═══ */
  const RL = require('../lib/checkout/rotas-logins-abertos');
  const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
  assert.throws(() => RL.criar({ prefixo: '/g' }), /rotas-logins-abertos: falta json/);
  const rl = RL.criar({ prefixo: marca.PREFIXO, json: (res, st, o) => { res.st = st; res.corpo = o; }, readBody: async (req) => req._corpo, validarSessao: (c) => ({ 'bkp_sess=chefe': 'Chefe', 'bkp_sess=lucas': 'Lucas' })[c] || null,
    marca, souAdmin: (n) => n === 'Chefe' });
  const chamar = async (metodo, rota, cookie, corpo) => {
    const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.html = b; } };
    const atendeu = await rl({ method: metodo, headers: { cookie }, _corpo: corpo }, res, new URL('http://x' + marca.PREFIXO + rota), metodo);
    return Object.assign(res, { atendeu });
  };
  assert.strictEqual((await chamar('GET', '/logins', 'bkp_sess=chefe')).atendeu, false, 'outra rota: não é com ela');
  assert.deepStrictEqual([(await chamar('GET', '/logins-abertos-lista', '')).st, (await chamar('GET', '/logins-abertos-lista', 'bkp_sess=lucas')).st, (await chamar('GET', '/logins-abertos-lista', 'bkp_sess=lucas')).corpo],
    [401, 403, { ok: false, erro: 'só admin' }], 'sem sessão: 401; quem não é admin: 403');
  let x = await chamar('GET', '/logins-abertos-lista', 'bkp_sess=chefe');
  assert.deepStrictEqual([x.st, x.corpo.ok, x.corpo.celulares.map((c) => c.chave).sort()], [200, true, ['/amb-checkout-offline|lucas', '/girassol-backup-offline|lucas', '/good-checkout-offline|lucas']], 'a lista: as empresas todas (os admins não)');
  /* liberar: o celular de antes cai; o que já não estava aberto: 404 */
  x = await chamar('POST', '/logins-liberar', 'bkp_sess=chefe', { chave: '/good-checkout-offline|lucas' });
  assert.deepStrictEqual([x.st, x.corpo, SO.validarSessao('bkp_sess=' + hs.goodLucas.sess)], [200, { ok: true }, null], 'liberado: a sessão daquele celular cai');
  x = await chamar('POST', '/logins-liberar', 'bkp_sess=chefe', { chave: '/good-checkout-offline|lucas' });
  assert.deepStrictEqual([x.st, x.corpo], [404, { ok: false, erro: 'esse celular já não estava aberto' }]);
  assert.deepStrictEqual([(await chamar('POST', '/logins-liberar', 'bkp_sess=lucas', { chave: '/girassol-backup-offline|lucas' })).st, SO.validarSessao('bkp_sess=' + hs.girassolLucas.sess)], [403, 'Lucas'], 'quem não é admin não libera');
  assert.strictEqual((await chamar('DELETE', '/logins-liberar', 'bkp_sess=chefe')).st, 405);
  /* a tela: a marca, o título, o menu do WMS com ela acesa; os nomes vão escapados na tela (esc) */
  x = await chamar('GET', '/logins-abertos', 'bkp_sess=chefe');
  assert.ok(x.st === 200 && x.h['Cache-Control'] === 'no-store' && x.html.includes('<h1>🔓 Logins abertos</h1>') && x.html.includes("const MOD = '" + marca.PREFIXO + "';") && !/\{\{[A-Z_]+\}\}/.test(x.html) &&
    x.html.includes('<span aria-current="page">🔓 Logins abertos</span>') && x.html.includes('data-acao="sair"') && x.html.includes("<div class=\"nome\">' + esc(c.nome)"), 'a tela');
  assert.strictEqual((await chamar('GET', '/logins-abertos', 'bkp_sess=lucas')).st, 403);
  /* o item no menu: só pra admin (21/12: na barra larga, o ícone — o mesmo menu no celular e no notebook) */
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    assert.deepStrictEqual(A.TELAS.find((t) => t[0] === 'logins'), ['logins', '🔓 Logins abertos', '/logins-abertos', 'admin']);   /* (21/12: o mesmo menu no celular e no notebook — na barra larga, o ícone) */
    const mapaAdm = A.html(marca.PREFIXO, 'localizacao', true), mapa = A.html(marca.PREFIXO, 'localizacao', false);
    assert.ok(mapaAdm.includes('<a href="' + marca.PREFIXO + '/logins-abertos">🔓 Logins abertos</a>') && !mapa.includes('/logins-abertos'), 'o admin vê; o estoquista não');
    assert.ok(mapaAdm.slice(mapaAdm.indexOf('<nav'), mapaAdm.indexOf('</nav>')).includes('<a href="' + marca.PREFIXO + '/logins-abertos">🔓 Logins abertos</a></div></details>'), '(21/12: o mesmo menu no celular e no notebook; 22/12: com o nome) na barra larga de outra tela: no grupo 🔐 Admin');
    assert.strictEqual(require('../lib/checkout/portao-sessao').PAGINAS_COM_ENTRAR['/logins-abertos'], '🔓 Logins abertos', 'a sessão que caiu abre a tela de entrar'); }
  /* a tela rodando: a lista e o Liberar */
  { const vm = require('vm');
    const html = x.html, script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
    const els = {}, pedidos = [];
    const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '' });
    let ouvClique = null, lista = [{ chave: '/g|lucas', empresa: 'Girassol', nome: 'Lucas <b>', desde: '2026-12-06T11:05:00Z', ua: ANDROID }];
    const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; } }, location: { reload() {} }, localStorage: { removeItem() {} }, setTimeout, console, JSON, Date, String, Array, Object, Error, encodeURIComponent,
      fetch: async (u, op) => { pedidos.push([u, op && op.body ? JSON.parse(op.body) : null]); const corpo = /lista$/.test(u) ? { ok: true, celulares: lista } : { ok: true }; return { ok: true, status: 200, json: async () => corpo }; } };
    vm.createContext(caixa); vm.runInContext(script, caixa);
    const folga = async () => { for (let i = 0; i < 10; i++) await new Promise((r2) => setImmediate(r2)); };
    await folga();
    assert.ok(el('lista').innerHTML.includes('<div class="nome">Lucas &lt;b&gt;</div><div class="sub">Girassol · entrou às 08:05 · Android</div>') && el('lista').innerHTML.includes('data-acao="liberar" data-chave="/g|lucas"'), el('lista').innerHTML);
    lista = [];
    ouvClique({ target: { closest: () => ({ dataset: { acao: 'liberar', chave: '/g|lucas' }, disabled: false }) } });
    await folga();
    assert.deepStrictEqual(pedidos.slice(1).map((p) => [p[0], p[1]]), [[marca.PREFIXO + '/logins-liberar', { chave: '/g|lucas' }], [marca.PREFIXO + '/logins-abertos-lista', null]]);
    assert.deepStrictEqual([el('msg').textContent, el('lista').innerHTML], ['✓ Lucas <b> liberado — já pode entrar em outro celular (o de antes sai na próxima coisa que fizer)', '<div class="vazio">Nenhum celular com login aberto agora.</div>']); }

  /* ═══ D — o ⎋ Sair do painel também sai no servidor (o celular solta); o que não soltou (Codex #1163), avisa ═══ */
  { const painel = require('../lib/checkout/painel/painel-galpao').renderizar(marca);
    const i = painel.indexOf('function sair(){'), f = painel.indexOf('\n', i);
    assert.ok(i > 0 && f > i, 'o ⎋ Sair do painel');
    const rodar = async (resposta) => {
      const ev = [];
      const sair = new Function('fetch', 'toast', 'localStorage', 'opIn', '$', 'checarLogin', painel.slice(i, f) + '\nreturn sair;')(
        async (u, o) => { ev.push('fetch ' + u + ' ' + o.method); if (resposta === 'sem-rede') throw new Error('x'); return resposta; }, (m, ms) => ev.push('toast ' + m + ' ' + ms),
        { removeItem: (k) => ev.push('apaga ' + k) }, { removeAttribute() {} }, () => ({ style: {} }), () => ev.push('entrar'));
      sair(); for (let k = 0; k < 10; k++) await new Promise((r2) => setImmediate(r2)); return ev;
    };
    assert.deepStrictEqual(await rodar({ ok: true, status: 200 }), ['fetch ' + marca.PREFIXO + '/logout POST', 'apaga gbkp_logado', 'entrar'], 'saiu: sem aviso');
    assert.deepStrictEqual(await rodar({ ok: false, status: 401 }), ['fetch ' + marca.PREFIXO + '/logout POST', 'apaga gbkp_logado', 'entrar'], 'a sessão já tinha caído: sem aviso');
    assert.deepStrictEqual((await rodar({ ok: false, status: 500 })).filter((e) => /^toast/.test(e)), ['toast ⚠️ Não soltou este celular no servidor — entre e saia de novo (ou o admin libera em 🔓 Logins abertos) 6000'], 'não soltou: avisa');
    assert.deepStrictEqual((await rodar('sem-rede')).filter((e) => /^toast/.test(e)), [], 'sem rede: segue (como antes)'); }

  _fim = true;
  console.log('ok — o login único no celular: 1 celular + 1 computador por usuário, o 2º celular recusado (o mesmo celular entra de novo, o que caiu não tranca), admin livre, nas três empresas; o Sair e o 🔓 Logins abertos (só admin) liberam');
})().catch((e) => { console.error(e); process.exit(1); });
