'use strict';
/* 28/12/2026 — o 🖼️ Fotos IA da barra dos sistemas, com o login do checkout (o dono: "só pra admin … aproveitar o login mesmo sem ter q fazer login e senha d novo").
   lib/drive-imagens-entrada com as sessões e as listas de produção: quem entra direto, quem cai no login, e o funcionário barrado nas rotas da tela.
   Marcador estável [FOTOS-IA]. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fia-'));
Object.assign(process.env, { SESSION_SECRET_WMS: 'segredo-da-sessao-do-teste', GIRABKP_OPERADORES: 'Diego:a,Lucas:c', GIRIMG_USUARIOS: 'Diego:x,Lucas:z', GIRIMG_DISCO: path.join(dir, 'gi'), GIRABKP_ADMIN: 'Diego',
  AMBBKP_OPERADORES: 'Diego:a,Bia:b,Lucas:c,Ana:e', AMBBKP_ADMIN: 'Diego,Bia', GOODBKP_OPERADORES: 'diego:d,Lucas:e', GOODBKP_ADMIN: 'diego',
  AMBIMG_USUARIOS: 'Diego:x,Bia:y,Ana:w:admin,Lucas:v', GOODIMG_USUARIOS: 'Diego:x,Lucas:z', AMBIMG_TOKEN_FILE: path.join(dir, 'a', 't.json'), GOODIMG_TOKEN_FILE: path.join(dir, 'g', 't.json') });
fs.mkdirSync(path.join(dir, 'a')); fs.mkdirSync(path.join(dir, 'g'));
const Sessao = require('../lib/checkout/sessao-operador'), T = (t) => '[FOTOS-IA] ' + t;
const avisos = [], tratar = require('../lib/drive-imagens-entrada').criar({ log: { log: (x) => avisos.push(x), warn: (x) => avisos.push(x) } });
const resposta = () => { const r = { cab: {}, corpo: '' }; return Object.assign(r, { writeHead: (st, c) => { r.st = st; r.cab = c || {}; }, end: (b) => { r.corpo = String(b || ''); } }); };
const ir = async (rota, nome, tag, method = 'GET') => { const r = resposta(); r.tratou = await tratar({ method, headers: nome ? { cookie: 'bkp_sess=' + Sessao.assinarSessao(nome, undefined, null, tag) } : {} }, r, new URL(rota, 'http://x')); return r; };
const guardou = (r) => (/localStorage\.setItem\("([^"]+)","([^"]+)"\)/.exec(r.corpo) || []).slice(1);

(async () => {
  for (const [pre, tag, pasta, chave, nome] of [['/amb-checkout-offline', 'AMBBKP', 'amb-drive-imagens', 'ambimg_token', 'Diego'], ['/good-checkout-offline', 'GOODBKP', 'good-drive-imagens', 'goodimg_token', 'diego'], ['/girassol-backup-offline', 'GIRABKP', 'girassol-drive-imagens', 'girimg_token', 'Diego']]) {
    const auth = require('../' + pasta + '/auth');
    /* o admin: abre a tela com a sessão dela, sem senha */
    let r = await ir(pre + '/fotos-ia', nome, tag); const [k, token] = guardou(r);
    assert.ok(r.st === 200 && k === chave && r.corpo.includes('location.replace("/' + pasta + '/fotos")') && r.cab['Cache-Control'] === 'no-store', T(pasta + ' ' + r.corpo));
    const s = auth.validarSessao(token); assert.ok(s && s.usuario === 'Diego' && s.perfil === 'admin', T('a sessão vale na tela de Imagens — ' + JSON.stringify(s)));
    const nonce = /script-src 'nonce-([^']+)'/.exec(r.cab['Content-Security-Policy'])[1]; assert.ok(r.corpo.includes('nonce="' + nonce + '"'), T('o script tem a licença da página'));
    /* quem não é admin aqui, quem não entrou, a sessão de outra empresa: a tela com o login de sempre, sem sessão nenhuma */
    for (const [quem, q] of [['funcionário', [pre + '/fotos-ia', 'Lucas', tag]], ['sem login', [pre + '/fotos-ia']], ['outra empresa', [pre + '/fotos-ia', 'Diego', tag === 'GIRABKP' ? 'AMBBKP' : 'GIRABKP']]]) {
      r = await ir(...q); assert.ok(r.st === 302 && r.cab.Location === '/' + pasta + '/fotos' && !guardou(r).length, T(pasta + ' ' + quem + ' ' + JSON.stringify([r.st, r.cab]))); }
    /* 28/12: o 📁 Imagens da barra — a mesma entrada, a outra tela; e só essas duas */
    r = await ir(pre + '/fotos-ia?ir=imagens', nome, tag); assert.ok(r.corpo.includes('location.replace("/' + pasta + '/")') && auth.validarSessao(guardou(r)[1]), T(pasta + ' imagens')); assert.strictEqual((await ir(pre + '/fotos-ia?ir=imagens', 'Lucas', tag)).cab.Location, '/' + pasta + '/');
    assert.ok((await ir(pre + '/fotos-ia?ir=//golpe.com', nome, tag)).corpo.includes('location.replace("/' + pasta + '/fotos")'));
    assert.strictEqual((await ir(pre + '/fotos-ia', nome, tag, 'POST')).st, 405);
    /* o funcionário da tela de Imagens não usa as rotas da tela Criar fotos */
    const mod = require('../' + pasta + '/index.js'), func = auth.listarUsuarios().find((u) => u.perfil !== 'admin').usuario;
    for (const [me, sub] of [['GET', 'pedidos'], ['POST', 'pedidos-salvar'], ['GET', 'pastinha?sku=K1'], ['POST', 'pastinha-comecar'], ['POST', 'pastinha-ligar']]) {
      const pede = async (quem) => { const x = resposta(); await mod.routes(async () => ({}))({ method: me, headers: { 'x-session-token': auth.criarSessao(quem) } }, x, new URL('/' + pasta + '/api/' + sub, 'http://x')); return x.st; };
      assert.strictEqual(await pede(func), 403, T(pasta + ' funcionário em ' + sub)); assert.notStrictEqual(await pede('Diego'), 403, T(pasta + ' admin em ' + sub)); }
  }
  /* admin da empresa e sem ":admin" na lista das imagens: é admin aqui também (o dono, 28/12: "já tá, não era pra ter aparecido a msg d erro") */
  const b = await ir('/amb-checkout-offline/fotos-ia', 'Bia', 'AMBBKP'); assert.ok(b.st === 200 && require('../amb-drive-imagens/auth').validarSessao(guardou(b)[1]).perfil === 'admin' && !avisos.some((x) => /não na lista das imagens/.test(x)), T('Bia ' + b.st));
  /* e a barra só entrega sessão a quem a lista do destino diz que é admin, seja qual for a lista */
  { const so = require('../lib/drive-imagens-entrada').criar({ log: { log() {}, warn() {} }, auth: () => ({ listarUsuarios: () => [{ usuario: 'Bia', perfil: 'funcionario' }], criarSessao: () => 'nao-podia' }) }), r = resposta();
    await so({ method: 'GET', headers: { cookie: 'bkp_sess=' + Sessao.assinarSessao('Bia', undefined, null, 'AMBBKP') } }, r, new URL('/amb-checkout-offline/fotos-ia', 'http://x')); assert.ok(r.st === 302 && !guardou(r).length, T('funcionária no destino')); }
  const an = await ir('/amb-checkout-offline/fotos-ia', 'Ana', 'AMBBKP'); assert.ok(an.st === 302 && !guardou(an).length, T('admin nas imagens e funcionária no checkout: login de sempre'));
  /* nenhum outro caminho é dela */
  for (const rota of ['/amb-checkout-offline/painel', '/amb-checkout-offline/fotos-ia/x']) assert.strictEqual((await ir(rota, 'Diego', 'GIRABKP')).tratou, false, T(rota));
  console.log('[FOTOS-IA] ok — o admin entra direto, o resto cai no login, e o funcionário não usa a tela'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
