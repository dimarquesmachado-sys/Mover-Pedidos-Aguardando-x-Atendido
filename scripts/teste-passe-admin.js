'use strict';
/* scripts/teste-passe-admin.js — O LOGIN ÚNICO DO ADMIN (27/12/2026) — lib/http/passe-admin e lib/checkout/passe-rotas.
   O dono: "muito cuidado com as permissões … Admin acessa tudo, funcionários são limitados". Num servidor http de verdade, com as rotas e o
   portão de sessão de produção: quem ganha passe, quem entra com ele, e tudo o que tem que cair no login de sempre. */
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const LISTAS = { GIRABKP_OPERADORES: 'Diego:a,Lucas:b,Bia:c', GIRABKP_ADMIN: 'Diego,Bia,Fantasma', GOODBKP_OPERADORES: 'diego:d,Lucas:e,Bia:f', GOODBKP_ADMIN: 'Diego,Lucas',
  AMBBKP_OPERADORES: 'Diego:,Angelica:g', AMBBKP_ADMIN: 'Diego,Angelica', SESSION_SECRET_WMS: 'segredo-da-sessao-do-teste', ADMIN_KEY: 'chave-de-admin-do-teste' };
Object.assign(process.env, LISTAS); delete process.env.LOGIN_UNICO_CHAVE;
const Passe = require('../lib/http/passe-admin'), Sessao = require('../lib/checkout/sessao-operador'), { criar } = require('../lib/checkout/passe-rotas');
const CHAVE = 'uma-chave-comprida-so-do-teste-0001', MOVER = Passe.sistema('mover-good').host, DEV = Passe.sistema('devolucoes-good').host;

(async () => {
  let t = Date.parse('2026-12-27T15:00:00Z'), chave = CHAVE; const avisos = [];
  const passes = Passe.criar({ agora: () => t, chave: () => chave }), log = { log: (x) => avisos.push(x), warn: (x) => avisos.push(x) };
  const tratar = criar({ passes, log });
  const srv = http.createServer(async (req, res) => { if (!(await tratar(req, res, new URL(req.url, 'http://x')))) { res.writeHead(404); res.end('fora'); } });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const sess = (nome, tag) => ({ cookie: 'bkp_sess=' + Sessao.assinarSessao(nome, undefined, null, tag) });
  const ida = (pre, para, headers) => fetch(base + pre + '/entrar-em?para=' + encodeURIComponent(para), { headers: headers || {}, redirect: 'manual' });
  const passeDe = async (r) => { const h = await r.text(); const m = /name="passe" value="([^"]+)"/.exec(h), a = /action="([^"]+)"/.exec(h); return m && { passe: m[1], action: a[1].replace(/&#(\d+);/g, (x, n) => String.fromCharCode(n)) }; };
  const entrega = async (pre, passe) => { const r = await fetch(base + pre + '/passe', { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ passe }) });
    const ck = r.headers.get('set-cookie'); return { st: r.status, loc: r.headers.get('location'), ck }; };
  const G = '/girassol-backup-offline', O = '/good-checkout-offline', A = '/amb-checkout-offline', DASH = MOVER + O + '/dashboard';

  /* 1. o admin da Girassol abre o dashboard da GOOD: o passe vai por POST, nunca no endereço, e a sessão que abre é a de lá */
  { const r = await ida(G, DASH + '?aba=1&k=segredo', sess('Diego', 'GIRABKP')); assert.strictEqual(r.status, 200);
    assert.ok(/form-action https:\/\/mover/.test(r.headers.get('content-security-policy')) && r.headers.get('cache-control') === 'no-store' && r.headers.get('x-frame-options') === 'DENY');
    const p = await passeDe(r); assert.strictEqual(p.action, MOVER + O + '/passe');
    const e = await entrega(O, p.passe); assert.strictEqual(e.st, 303); assert.strictEqual(e.loc, O + '/dashboard?aba=1', 'a tela pedida, sem a chave de admin no endereço');
    assert.ok(/Path=\/good-checkout-offline; HttpOnly; SameSite=Lax/.test(e.ck), e.ck);
    const ck = e.ck.split(';')[0];
    assert.strictEqual(Sessao.validarSessao(ck, undefined, 'GOODBKP'), 'diego', 'o nome como está escrito na lista da GOOD');
    assert.strictEqual(Sessao.validarSessao(ck, undefined, 'GIRABKP'), null, 'a sessão é só da GOOD');
    assert.strictEqual((await entrega(O, p.passe)).ck, null, 'o mesmo passe não entra duas vezes'); }
  /* 2. quem NÃO ganha passe: cai no endereço normal, onde está o login de sempre */
  for (const [quem, h] of [['o funcionário', sess('Lucas', 'GIRABKP')], ['quem não entrou', {}], ['a sessão de outra empresa', sess('Diego', 'GOODBKP')], ['quem está em admin e não na lista', sess('Fantasma', 'GIRABKP')],
    ['a chave de admin', { 'x-admin-key': LISTAS.ADMIN_KEY }], ['cookie inventado', { cookie: 'bkp_sess=abc.def' }]]) {
    const r = await ida(G, DASH, h); assert.strictEqual(r.status, 302, quem + ': sem passe'); assert.strictEqual(r.headers.get('location'), DASH); }
  /* 3. admin num lugar não vira nada no outro: quem decide é a lista do destino */
  { const de = async (nome, tag, pre, alvo, dest) => entrega(dest, (await passeDe(await ida(pre, alvo, sess(nome, tag)))).passe);
    const bia = await de('Bia', 'GIRABKP', G, DASH, O); assert.strictEqual(bia.ck, null, 'Bia é admin na Girassol e funcionária na GOOD: o passe não abre nem como funcionária'); assert.strictEqual(bia.loc, O + '/dashboard');
    const ang = await de('Angelica', 'AMBBKP', A, DASH, O); assert.strictEqual(ang.ck, null, 'Angelica não existe na GOOD');
    const semSenha = await de('Diego', 'GIRABKP', G, MOVER + A + '/dre', A); assert.strictEqual(semSenha.ck, null, 'sem senha na lista da AMB: não entra ali, nem com passe');
    assert.ok(avisos.some((x) => /não é admin aqui/.test(x))); }
  { process.env.GOODBKP_OPERADORES = 'Diego:a,diego:b'; const p = passes.emitir({ de: 'mover-girassol', para: 'mover-good', nome: 'Diego', ir: '/' }); assert.strictEqual((await entrega(O, p)).ck, null, 'dois "diego" na lista: na dúvida, o login'); process.env.GOODBKP_OPERADORES = LISTAS.GOODBKP_OPERADORES; }
  /* 4. o passe: pra um sistema, 60 s, do mesmo dia, com a assinatura certa */
  { const novo = (x) => passes.emitir(Object.assign({ de: 'mover-girassol', para: 'mover-good', nome: 'Diego', ir: O + '/painel' }, x));
    const conf = (p, para) => passes.conferir(p, para || 'mover-good').motivo;
    assert.strictEqual(conf(novo(), 'mover-ambtotal'), 'passe de outro sistema');
    let p = novo(); t += 61000; assert.strictEqual(conf(p), 'passe vencido'); p = novo(); t -= 31000; assert.strictEqual(conf(p), 'passe vencido', 'do futuro'); 
    t = Date.parse('2026-12-28T02:59:50Z'); p = novo(); t += 20000; assert.strictEqual(conf(p), 'passe de ontem', 'a meia-noite de Brasília vale pro passe'); 
    p = novo(); const [c, a] = p.split('.'), d = JSON.parse(Buffer.from(c, 'base64url')); d.n = 'Lucas'; const mexido = Buffer.from(JSON.stringify(d)).toString('base64url') + '.' + a;
    assert.ok(/assinatura/.test(conf(mexido))); assert.ok(/assinatura/.test(Passe.criar({ agora: () => t, chave: () => 'outra-chave-comprida-do-teste-02' }).conferir(p, 'mover-good').motivo));
    for (const lixo of [undefined, '', 'a', 'a.b.c', '.', 'x'.repeat(5000), {}]) assert.strictEqual(passes.conferir(lixo, 'mover-good').ok, false);
    assert.strictEqual(passes.conferir(p, 'mover-good').ok, true, 'e o certo entra'); assert.strictEqual(conf(p), 'passe já usado');
    assert.strictEqual(novo({ para: 'mover-girassol' }), null); assert.strictEqual(novo({ nome: ' ' }), null); assert.strictEqual(novo({ para: 'x' }), null); }
  /* 5. ninguém é mandado pra fora dos nossos endereços */
  for (const fora of ['https://mal.com/', '//mal.com', 'javascript:alert(1)', MOVER + '.mal.com' + O, 'https://x@' + MOVER.slice(8) + O, 'http://' + MOVER.slice(8) + O, MOVER + '/ponto/admin.html', '', MOVER + '/good-checkout-offline-x/']) {
    const r = await ida(G, fora, sess('Diego', 'GIRABKP')); assert.strictEqual(r.status, 302); assert.strictEqual(r.headers.get('location'), G + '/painel', fora); }
  { const bom = Passe.sistema('devolucoes-good'); for (const x of ['//mal.com/', 'https://mal.com', '/\\mal.com', '/passe', '/amb/../entrar-em']) { const c = Passe.caminhoLimpo(bom, x); assert.strictEqual(new URL(c, bom.host).origin, bom.host); assert.ok(!/passe|entrar-em/.test(c), x + ' → ' + c); }
    assert.strictEqual(Passe.caminhoLimpo(bom, '/..//mal.com/x'), '/'); assert.strictEqual(Passe.destinoDe(DEV + '/amb/painel').s.id, 'devolucoes-ambtotal'); assert.strictEqual(Passe.destinoDe(DEV + '/ambar').s.id, 'devolucoes-good'); }
  /* 6. sem a variável (ou curta) é tudo como antes */
  for (const k of ['', 'curta']) { chave = k; const r = await ida(G, DASH, sess('Diego', 'GIRABKP')); assert.strictEqual(r.status, 302); assert.strictEqual(r.headers.get('location'), DASH); assert.strictEqual((await entrega(O, 'a.b')).ck, null); }
  chave = CHAVE;
  assert.strictEqual((await fetch(base + O + '/passe', { redirect: 'manual' })).status, 303); assert.strictEqual((await fetch(base + G + '/entrar-em', { method: 'POST' })).status, 405);
  assert.strictEqual((await fetch(base + G + '/painel')).status, 404, 'o resto não é dele');
  { const r = await fetch(base + O + '/passe', { method: 'POST', redirect: 'manual', body: 'passe=' + 'x'.repeat(20000) }); assert.strictEqual(r.status, 303); assert.strictEqual(r.headers.get('set-cookie'), null); }
  assert.ok(!avisos.some((x) => x.includes(CHAVE)), 'a chave não vai pro log');
  /* 7. todo sistema do checkout das empresas do contrato está na lista, e o index.js chama a peça antes dos módulos */
  { const { configCheckout } = require('../lib/checkout/config-empresa'), ids = Object.keys(require('../contrato-empresas.json').empresas || {});
    for (const id of ids) assert.ok(Passe.SISTEMAS.some((s) => s.id === 'mover-' + configCheckout(id).id && s.prefixo === '/' + configCheckout(id).modulo), 'empresa sem linha em SISTEMAS: ' + id);
    const src = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8'), a = src.indexOf('if (await passeAdmin(req, res, urlObj)) return;'); assert.ok(a > 0 && a < src.indexOf("if (path.startsWith('/comum/'))")); }
  srv.close(); console.log('passe-admin: ok');
})().catch((e) => { console.error(e); process.exit(1); });
