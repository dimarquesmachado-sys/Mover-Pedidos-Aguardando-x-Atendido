/* 01/01/2027 — as fotos da Girassol pelo app do Bling só das imagens (lib/drive-imagens-token-bling + lib/drive-imagens-app-bling). O do Estoque não tem a permissão "Salvar imagens dos
   Produtos": o Bling aceitava a foto (200) e não gravava. Aqui o Bling de mentira faz igual. O módulo de produção inteiro; só a rede é falsa. Marcador estável [IMAGENS-APP-GIRASSOL]. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = (t) => '[IMAGENS-APP-GIRASSOL] ' + t, disco = fs.mkdtempSync(path.join(os.tmpdir(), 'girapp-')), ARQ = path.join(disco, 'bling-tokens.json'), VOLTA = 'https://mover-pedidos-aguardando-x-atendido.onrender.com/girassol-drive-imagens/oauth/callback';
for (const k of Object.keys(process.env)) if (/^(GIRIMG|AMBIMG|GOODIMG|GIRABKP)_/.test(k)) delete process.env[k];
Object.assign(process.env, { GIRIMG_DISCO: disco, GIRABKP_OPERADORES: 'Diego:s1', GIRABKP_ADMIN: 'Diego', BLING_RITMO_DIR: disco, IMAGENS_BLING_PAUSA_MS: '1' });
const falso = (n, exp) => { const f = require.resolve(n); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
const est = { renovou: 0, acesso: 'estoque' };
falso('../estoque-girassol/tokenManager', { lerTokens: () => ({ access_token: est.acesso, refresh_token: 're' }), garantirToken: async () => est.acesso, renovarToken: async () => { est.renovou++; est.acesso = 'estoque'; return 'estoque'; } });
falso('../lib/fiscal/porteiro-fiscal.js', { criarPorteiroFiscal: () => ({ chamar: (f) => f() }) });
const B = { vale: '', refresh: '', n: 0, oauth: [], resposta: null, com: [], p: { id: 7, codigo: 'K1', nome: 'K1', formato: 'S', midia: { imagens: { externas: [] } } } };
const resp = (st, c) => ({ ok: st < 300, status: st, headers: { get: () => null }, text: async () => (typeof c === 'string' ? c : JSON.stringify(c)) });
falso('node-fetch', async (url, op) => {
  const u = new URL(url); assert.strictEqual(u.origin, 'https://api.bling.com.br');
  if (u.pathname.endsWith('/oauth/token')) {
    const c = Object.fromEntries(new URLSearchParams(op.body)); B.oauth.push(c);
    assert.deepStrictEqual([op.headers.Authorization, op.headers['enable-jwt']], ['Basic ' + Buffer.from('id-gir:seg-gir').toString('base64'), '1']);
    if (B.resposta) return B.resposta(op);
    if (c.grant_type === 'refresh_token' ? c.refresh_token !== B.refresh : c.code !== 'bom') return resp(400, { error: 'invalid_grant', refresh_token: 'VAZOU' });
    B.n++; B.vale = 'a' + B.n; B.refresh = 'r' + B.n; return resp(200, { access_token: B.vale, refresh_token: B.refresh });
  }
  const quem = op.headers.Authorization.replace('Bearer ', ''); if (quem !== 'estoque' && quem !== B.vale) return resp(401, {});
  if (u.pathname.endsWith('/produtos')) return resp(200, { data: [B.p] });
  if (op.method === 'PATCH') { B.com.push(quem); if (quem !== 'estoque') { const im = JSON.parse(op.body).midia.imagens; B.p.midia.imagens.externas = (im.externa || im.imagensURL).filter((f) => f.link); } return resp(200, { data: { id: 7, warnings: [] } }); }
  return resp(200, { data: B.p });
});
const mod = require('../girassol-drive-imagens');
const pede = async (method, rota, corpo, token) => { const r = { cab: {}, setHeader() {}, writeHead(st) { r.st = st; }, end(b) { r.b = String(b || ''); } };
  await mod.routes(async () => corpo)({ method, headers: { 'x-session-token': token || '' }, socket: { remoteAddress: '1.1.1.1' } }, r, new URL('/girassol-drive-imagens' + rota, 'http://x')); try { r.j = JSON.parse(r.b); } catch { r.j = {}; } return r; };
const disk = () => { const j = JSON.parse(fs.readFileSync(ARQ, 'utf8')); return [j.access_token, j.refresh_token]; };
(async () => {
  const D = (await pede('POST', '/login', { usuario: 'Diego', senha: 's1' })).j.token, manda = async (u) => (await pede('POST', '/api/enviar-bling', { items: [{ sku: 'K1', urls: [u] }] }, D)).j.resultados.K1, liga = async () => (await pede('GET', '/api/status', null, D)).j.bling;
  /* ═ antes de autorizar: o do Estoque segura a tela, e a foto que não entra é dita ═ */
  assert.deepStrictEqual([mod.crons, Object.keys(mod.rotinas), await liga()], [{ renovarTokenBling: '37 3 * * *' }, ['renovarTokenBling'], true]);
  let r = await manda('u1'); assert.ok(/não|ficou com 0 foto/.test(r.erro) && B.com.every((q) => q === 'estoque') && B.com.length, T('sem o app, vai pelo do Estoque ' + JSON.stringify(r)));
  est.acesso = 'vencido'; await manda('u1'); assert.strictEqual(est.renovou, 1, T('o do Estoque vencido renova pelo Estoque')); await mod.rotinas.renovarTokenBling(); assert.strictEqual(B.oauth.length, 0, T('sem o app, a madrugada pula'));
  r = await pede('GET', '/setup'); assert.ok(r.st === 500 && r.b.includes('GIRIMG_BLING_CLIENT_ID'));
  process.env.GIRIMG_BLING_CLIENT_ID = ' id-gir '; r = await pede('GET', '/oauth/callback?code=bom'); assert.ok(r.st === 500 && /GIRIMG_BLING_CLIENT_SECRET não configurados/.test(r.b) && !B.oauth.length, T('só metade das chaves')); assert.strictEqual((await pede('GET', '/health')).j.bling.configurado, false);
  process.env.GIRIMG_BLING_CLIENT_SECRET = 'seg-gir';
  r = await pede('GET', '/setup'); assert.ok(r.st === 200 && /client_id=id-gir&/.test(r.b) && r.b.includes(encodeURIComponent(VOLTA)) && r.b.includes('Magazine Girassol') && !/seg-gir/.test(r.b), T('a página de autorizar'));
  /* ═ autorização que falha não muda nada nem mostra credencial ═ */
  for (const [f, frase] of [[null, /recusou a autorização \(400\)/], [() => resp(200, '<html>'), /recusou a autorização \(200\)/], [() => resp(200, {}), /recusou/], [() => resp(500, { access_token: 'X', refresh_token: 'Y' }), /\(500\)/], [() => resp(200, { access_token: 'SO-ESSE' }), /sem refresh_token/]]) {
    B.resposta = f; r = await pede('GET', '/oauth/callback?code=ruim'); assert.ok(r.st === 500 && frase.test(r.b) && !/VAZOU|SO-ESSE|seg-gir/.test(r.b) && !fs.existsSync(ARQ), T(r.b)); }
  B.resposta = null; B.com.length = 0; await manda('u1'); assert.ok(B.com.every((q) => q === 'estoque'), T('não autorizou: segue no do Estoque'));
  /* ═ autorizado: a foto entra, e pelo app dela ═ */
  r = await pede('GET', '/oauth/callback?code=bom'); assert.strictEqual(r.st, 200, T(r.b)); assert.deepStrictEqual([disk(), B.oauth[B.oauth.length - 1].redirect_uri, fs.statSync(ARQ).mode & 0o77], [['a1', 'r1'], VOLTA, 0]);
  B.com.length = 0; r = await manda('u2'); assert.deepStrictEqual([r.ok, B.com, B.p.midia.imagens.externas], [true, ['a1'], [{ link: 'u2' }]], T('a foto entrou pelo app das imagens'));
  r = await pede('GET', '/health'); assert.ok(r.j.bling.configurado && r.j.bling.tokens_ok && r.j.bling.refresh_ok && !/"a1"|"r1"|seg-gir/.test(r.b));
  /* ═ acesso vencido, madrugada, e o app fora do ar: nunca volta pro do Estoque ═ */
  B.vale = 'outro'; r = await manda('u3'); assert.deepStrictEqual([r.ok, disk(), est.renovou], [true, ['a2', 'r2'], 1], T('vencido: renova o dela'));
  await mod.rotinas.renovarTokenBling(); assert.deepStrictEqual(disk(), ['a3', 'r3'], T('a madrugada renova'));
  B.resposta = () => resp(200, { access_token: 'a4' }); B.vale = 'a4'; await mod.rotinas.renovarTokenBling(); assert.deepStrictEqual(disk(), ['a4', 'r3'], T('renovou sem refresh novo: fica o antigo'));
  B.resposta = () => resp(503, {}); B.vale = 'outro'; B.com.length = 0; r = await manda('u4'); assert.ok(r.erro && !B.com.length && est.renovou === 1 && disk()[1] === 'r3', T('o app falhou: diz o erro, sem voltar pro do Estoque'));
  fs.writeFileSync(ARQ, JSON.stringify({ refresh_token: 'r3' })); B.resposta = null; B.refresh = 'r3'; assert.strictEqual(await liga(), true); r = await manda('u4'); assert.ok(/falta autorizar/.test(r.erro) && !B.com.length, T('só o refresh no disco ainda é do app ' + JSON.stringify(r)));
  for (const estragado of ['{', '{}', '']) { const f = console.error; console.error = () => {}; fs.writeFileSync(ARQ, estragado); r = await manda('u5'); console.error = f; assert.ok(/falta autorizar/.test(r.erro) && !B.com.length, T('arquivo estragado: pede pra autorizar, sem voltar pro do Estoque ' + JSON.stringify(r))); }
  /* ═ arquivo estragado não derruba; Bling mudo tem prazo ═ */
  const novo = (o) => require('../lib/drive-imagens-token-bling').criar(Object.assign({ pasta: 'p', prefixo: 'GIRIMG', disco }, o));
  const fala = console.error; console.error = () => {}; fs.writeFileSync(ARQ, '{'); { let lido = 'derrubou'; try { lido = novo().lerTokens(); } catch { /* fica derrubou */ } console.error = fala; assert.deepStrictEqual(lido, {}, T('arquivo estragado não derruba')); } await assert.rejects(novo().garantirAccessToken(), /falta autorizar o Bling em \/p\/setup/); fs.writeFileSync(ARQ, '{}'); await assert.rejects(novo().refreshTokens(), /falta autorizar/);
  B.resposta = (op) => ({ ok: true, status: 200, text: () => new Promise((_, n) => op.signal.addEventListener('abort', () => n(new Error('abortado')))) }); assert.match(await Promise.race([novo({ prazoMs: 20 }).trocarCodePorTokens('bom').then(() => 'passou', (e) => e.message), new Promise((ok) => setTimeout(ok, 3000, 'pendurou'))]), /não respondeu à autorização/, T('o Bling mudo tem prazo'));
  B.resposta = () => { throw new Error('ECONNRESET'); }; await assert.rejects(novo().trocarCodePorTokens('bom'), /ECONNRESET/);
  console.log('[IMAGENS-APP-GIRASSOL] ok — até autorizar vale o do Estoque; autorizado, a foto entra pelo app das imagens e não volta mais'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.stack); process.exit(1); });
