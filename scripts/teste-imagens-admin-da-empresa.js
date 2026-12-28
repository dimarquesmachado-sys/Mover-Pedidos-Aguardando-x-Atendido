'use strict';
/* 28/12/2026 — O ADMIN DA EMPRESA É ADMIN NA TELA DE FOTOS. A Angélica é admin da AMBTotal (AMBBKP_ADMIN = Diego,Angelica), entrou na tela de Imagens com a
   senha certa, clicou em "Copiar de outro SKU" e leu "a tela Criar fotos é só do administrador": lá valia só a lista das imagens, e nela o nome dela vinha sem o
   ":admin". O dono: "já tá, não era pra ter aparecido a msg d erro". A lista (lib/drive-imagens-acesso) e o módulo de produção da AMBTotal.
   Marcador estável [IMAGENS-ADMIN]. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = (t) => '[IMAGENS-ADMIN] ' + t, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iadm-'));
for (const k of Object.keys(process.env)) if (/^(GIRIMG|AMBIMG|GOODIMG|GIRABKP|AMBBKP|GOODBKP)_/.test(k)) delete process.env[k];
Object.assign(process.env, { AMBIMG_TOKEN_FILE: path.join(dir, 'amb', 't.json'), AMBBKP_OPERADORES: 'Diego:d1,Angelica:a-do-checkout,Guardalog:g1', AMBBKP_ADMIN: 'Diego,Angelica', AMBIMG_USUARIOS: 'Diego:d2,Angelica:a-das-fotos,Bia:b2' });
fs.mkdirSync(path.join(dir, 'amb'));
const Acesso = require('../lib/drive-imagens-acesso'), { adminDaqui } = require('../lib/checkout/passe-rotas');
let n = 0;
/* quem entra e como, com estas listas; `X`: uma empresa inventada, pra provar que vale pra qualquer uma */
const lista = (env) => { for (const k of ['XIMG_USUARIOS', 'XBKP_OPERADORES', 'XBKP_ADMIN']) delete process.env[k]; Object.assign(process.env, env); return Acesso.criar({ prefixo: 'XIMG', tag: 'XBKP', disco: path.join(dir, 'x' + (++n)) }); };
const como = (env) => lista(env).listarUsuarios().map((u) => u.usuario + ' ' + u.perfil).join(', ');

(async () => {
  /* ═ 1. o caso dela, no módulo de produção da AMBTotal ═ */
  const mod = require('../amb-drive-imagens'), auth = require('../amb-drive-imagens/auth');
  const pede = async (method, rota, corpo, token) => { const r = { setHeader() {}, writeHead(st) { r.st = st; }, end(b) { r.b = String(b || ''); } };
    await mod.routes(async () => corpo)({ method, headers: { 'x-session-token': token || '' }, socket: { remoteAddress: '1.1.1.' + (++n) } }, r, new URL('/amb-drive-imagens' + rota, 'http://x')); try { r.j = JSON.parse(r.b); } catch { r.j = {}; } return r; };
  const entra = (usuario, senha) => pede('POST', '/login', { usuario, senha });
  let r = await entra('angelica', 'a-das-fotos'); assert.deepStrictEqual([r.st, r.j.usuario, r.j.perfil], [200, 'Angelica', 'admin'], T(r.b)); const ang = r.j.token;
  for (const x of ['fotoskit?de=K5G', 'pedidos', 'canva']) { r = await pede('GET', '/api/' + x, null, ang); assert.ok(r.st !== 403 && r.st !== 401 && !/só do administrador/.test(r.b), T(x + ' ' + r.st + ' ' + r.b)); }
  r = await entra('Bia', 'b2'); assert.strictEqual(r.j.perfil, 'funcionario'); r = await pede('GET', '/api/fotoskit?de=K5G', null, r.j.token); assert.ok(r.st === 403 && /só do administrador/.test(r.j.erro), T('a funcionária segue barrada'));
  /* a senha é a da lista das fotos; quem é só operador do checkout não entra */
  for (const [u, s, q] of [['Angelica', 'a-do-checkout', 'a senha do checkout, quando há a das fotos'], ['Guardalog', 'g1', 'o operador que não é admin'], ['Angelica', '', 'sem senha']]) assert.strictEqual((await entra(u, s)).st, 401, T('não entra: ' + q));
  assert.strictEqual((await pede('GET', '/health')).j.usuariosCadastrados, 3, T('health'));
  /* deixou de ser admin da empresa: a sessão aberta perde na hora; voltou, volta */
  process.env.AMBBKP_ADMIN = 'Diego'; assert.strictEqual((await pede('GET', '/api/pedidos', null, ang)).st, 403, T('saiu da lista de admin')); process.env.AMBBKP_ADMIN = 'Diego,Angelica'; assert.notStrictEqual((await pede('GET', '/api/pedidos', null, ang)).st, 403);
  /* a sessão fica no mesmo arquivo de antes, ao lado dos tokens: ninguém precisa entrar de novo depois deste deploy */
  assert.ok(fs.existsSync(path.join(dir, 'amb', 'sessoes.json')), T('sessoes.json')); assert.strictEqual(auth.DISCO, path.join(dir, 'amb'));

  /* ═ 2. a regra, em qualquer empresa ═ */
  const B = { XBKP_OPERADORES: 'Diego:d,Ana:a,Lucas:l', XBKP_ADMIN: 'diego, ANA' };
  assert.strictEqual(como(Object.assign({ XIMG_USUARIOS: 'Diego:1,Ana:2,Lucas:3' }, B)), 'Diego admin, Ana admin, Lucas funcionario');
  assert.strictEqual(como(Object.assign({ XIMG_USUARIOS: 'Diego:1,ana:2:func,Lucas:3:admin' }, B)), 'Diego admin, ana admin, Lucas admin', T('"Admin acessa tudo": o :func não vale pra quem é admin da empresa'));
  assert.strictEqual(como(Object.assign({ XIMG_USUARIOS: 'Rui:1,Lucas:3' }, B)), 'Rui admin, Lucas funcionario, Diego admin, Ana admin', T('o admin que não está na lista das fotos também entra'));
  assert.strictEqual(como(B), 'Diego admin, Ana admin', T('sem lista das fotos, só os admins'));
  { const a = lista(Object.assign({ XIMG_USUARIOS: 'Rui:1' }, B)); assert.deepStrictEqual([a.autenticar('ana', 'a').ok, a.autenticar('ana', '1').ok, a.autenticar('Lucas', 'l').ok], [true, false, false], T('quem não está na lista das fotos entra com a senha do checkout')); }
  /* admin escrito na variável, mas que não é operador com senha: não existe */
  assert.strictEqual(como({ XIMG_USUARIOS: 'Rui:1,Bia:2,Zeca:3', XBKP_OPERADORES: 'Rui:r,Bia:', XBKP_ADMIN: 'Bia,Zeca,Fulano' }), 'Rui admin, Bia funcionario, Zeca funcionario');
  /* "Ana" e "ana" podem ser duas pessoas: nenhuma ganha nada */
  assert.strictEqual(como(Object.assign({ XIMG_USUARIOS: 'Rui:1,Ana:2,ana:3' }, B)), 'Rui admin, Ana funcionario, ana funcionario, Diego admin');
  /* sem nada configurado, ninguém entra */
  assert.strictEqual(como({}), ''); assert.strictEqual(lista({ XIMG_USUARIOS: ' , ' }).autenticar('', '').ok, false);
  /* e o contrário não vale: admin das fotos não é admin da empresa */
  lista({ XIMG_USUARIOS: 'Lucas:3:admin', XBKP_OPERADORES: 'Diego:d,Lucas:l', XBKP_ADMIN: 'Diego' }); assert.strictEqual(adminDaqui('XBKP', 'Lucas'), null, T('admin das fotos não abre o checkout'));

  fs.rmSync(dir, { recursive: true, force: true });
  console.log('[IMAGENS-ADMIN] ok — quem é admin da empresa é admin na tela de fotos, a funcionária segue barrada, e o contrário não vale'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
