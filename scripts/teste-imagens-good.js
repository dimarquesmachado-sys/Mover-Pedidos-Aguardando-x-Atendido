/* 28/12/2026 — as imagens da GOOD e da AMBTotal pelo módulo único (lib/drive-imagens-empresa), cada uma com o app do Bling só dela (lib/drive-imagens-app-bling). O dono: "quero q sirva pra good,
   girassol e amb". O módulo de produção inteiro, com o tokenManager de verdade; só a rede é falsa (o Bling e o Google Drive). Marcador estável [IMAGENS-GOOD]. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
/* a GOOD e, no fim, a AMBTotal num processo à parte (node teste-imagens-good.js amb) */
const AMB = process.argv[2] === 'amb', P = AMB ? 'AMBIMG' : 'GOODIMG', CHK = AMB ? 'AMBBKP' : 'GOODBKP', DIR = AMB ? 'amb-drive-imagens' : 'good-drive-imagens', NOME = AMB ? 'AMBTotal' : 'GOOD Import', MINUTO = AMB ? '27 3 * * *' : '17 3 * * *';
const T = (t) => '[IMAGENS-GOOD] ' + DIR + ': ' + t, disco = fs.mkdtempSync(path.join(os.tmpdir(), 'good-')), ARQ = path.join(disco, 'bling-tokens.json');
for (const k of Object.keys(process.env)) if (/^(GIRIMG|AMBIMG|GOODIMG|GOODBKP|AMBBKP)_/.test(k)) delete process.env[k];
Object.assign(process.env, { [P + '_TOKEN_FILE']: ARQ, [P + '_USUARIOS']: 'Diego:d1,Beto:b1', [P + '_DRIVE_FOLDER_ID']: 'mae0000000000', [P + '_DRIVE_FOLDER_ID_ANTIGA']: 'ant0000000000',
  [P + '_GOOGLE_SA_JSON']: JSON.stringify({ client_email: 'robo@x.iam', private_key: 'CHAVE-SECRETA' }), BLING_RITMO_DIR: disco, IMAGENS_BLING_PAUSA_MS: '1' });
const falso = (n, exp) => { const f = require.resolve(n); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };

/* o Bling: cada refresh serve UMA vez, como o de verdade */
const B = { vale: 'a1', refresh: 'r1', oauth: [], n: 1, fora: false, banco: { 7: { id: 7, codigo: 'K10G', nome: 'Kit 10', formato: 'S', midia: { imagens: { externas: [{ link: 'velha' }, { link: 'velha2' }] } } } }, voo: 0, pico: 0 };
const resp = (st, c) => ({ ok: st < 300, status: st, headers: { get: () => null }, text: async () => JSON.stringify(c) });
falso('node-fetch', async (url, op) => {
  const u = new URL(url); assert.strictEqual(u.origin, 'https://api.bling.com.br');
  if (u.pathname.endsWith('/oauth/token')) {
    const c = new URLSearchParams(op.body); B.oauth.push(c.get('grant_type')); assert.strictEqual(op.headers.Authorization, 'Basic ' + Buffer.from('id-good:seg-good').toString('base64'));
    await new Promise((r) => setTimeout(r, 15));
    if (B.fora || (c.get('grant_type') === 'refresh_token' ? c.get('refresh_token') !== B.refresh : c.get('code') !== 'bom')) return resp(400, { error: '<b>invalid_grant</b>' });
    B.n++; B.vale = 'a' + B.n; B.refresh = 'r' + B.n; return resp(200, { access_token: B.vale, refresh_token: B.refresh });
  }
  B.voo++; B.pico = Math.max(B.pico, B.voo); await new Promise((r) => setTimeout(r, 5)); B.voo--;
  if (op.headers.Authorization !== 'Bearer ' + B.vale) return resp(401, {});
  const id = u.pathname.split('/').pop();
  if (id === 'produtos') return u.searchParams.get('codigo') === 'CAIU' ? resp(500, { erro: 'simulado' }) : resp(200, { data: Object.values(B.banco).filter((p) => p.codigo === u.searchParams.get('codigo')) });
  const p = B.banco[id]; if (op.method === 'PATCH') { p.midia.imagens.externas = JSON.parse(op.body).midia.imagens.externa.filter((f) => f.link); return resp(200, {}); }
  return resp(200, { data: p });
});
falso('../lib/fiscal/porteiro-fiscal.js', { criarPorteiroFiscal: (conta) => { assert.strictEqual(require('../bling-ritmo')._interno.contaCanonica(conta), AMB ? 'ambtotal' : 'good', T('a cota é a dela')); return { chamar: (f) => f() }; } });
/* o Google Drive: a pasta nova e a antiga (só leitura) */
const FP = 'application/vnd.google-apps.folder', G = { mae0000000000: { name: 'FOTOS_SKU', mimeType: FP }, ant0000000000: { name: 'ANTIGA', mimeType: FP }, nova0000000: { name: 'K10G', pai: 'mae0000000000', mimeType: FP }, velha000000: { name: 'V1', pai: 'ant0000000000', mimeType: FP },
  alheia00000: { name: 'K10G', pai: 'outra', mimeType: FP }, f2: { name: '2.jpg', pai: 'nova0000000', mimeType: 'image/jpeg' }, f1: { name: '1.jpg', pai: 'nova0000000', mimeType: 'image/jpeg' }, v1: { name: '1.jpg', pai: 'velha000000', mimeType: 'image/jpeg' } }, publicos = [];
falso('googleapis', { google: { auth: { GoogleAuth: function () {} }, drive: () => ({ permissions: { create: async ({ fileId }) => { publicos.push(fileId); } }, files: {
  get: async ({ fileId }) => { const a = G[fileId]; if (!a) throw Object.assign(new Error('File not found'), { code: 404 }); return { data: Object.assign({ id: fileId, parents: a.pai ? [a.pai] : [], trashed: false, capabilities: { canEdit: true } }, a) }; },
  list: async ({ q }) => { const pai = /^'([^']+)' in parents/.exec(q)[1]; return { data: { files: Object.entries(G).filter(([, a]) => a.pai === pai && (!/mimeType/.test(q) || a.mimeType === FP)).map(([id, a]) => ({ id, name: a.name, mimeType: a.mimeType })) } }; } } }) } });

const mod = require('../' + DIR);
const pede = async (method, rota, corpo, token) => { const r = { cab: {}, on() { return r; }, once() { return r; }, emit() {}, setHeader(k, v) { r.cab[k] = v; }, writeHead(st, c) { r.st = st; Object.assign(r.cab, c); }, write() { return true; }, end(b) { r.b = String(b || ''); } };
  r.tratou = await mod.routes(async () => corpo)({ method, headers: { 'x-session-token': token || '' }, socket: { remoteAddress: '1.1.1.1' } }, r, new URL('/' + DIR + rota, 'http://x')); try { r.j = JSON.parse(r.b); } catch { r.j = {}; } return r; };
const disk = () => { const j = JSON.parse(fs.readFileSync(ARQ, 'utf8')); return [j.access_token, j.refresh_token]; };

(async () => {
  assert.deepStrictEqual([mod.id, mod.crons, Object.keys(mod.rotinas)], [DIR, { renovarTokenBling: MINUTO }, ['renovarTokenBling']], T('a rotina da madrugada, no minuto de sempre'));

  /* ═ autorizar o Bling ═ */
  let r = await pede('GET', '/setup'); assert.ok(r.st === 500 && r.b.includes(P + '_BLING_CLIENT_ID'), T('sem o app no Render, diz o que falta'));
  await mod.rotinas.renovarTokenBling(); assert.strictEqual(B.oauth.length, 0, T('sem o app, a rotina pula'));
  Object.assign(process.env, { [P + '_BLING_CLIENT_ID']: 'id-good', [P + '_BLING_CLIENT_SECRET']: 'seg-good' });
  r = await pede('GET', '/setup'); assert.ok(r.st === 200 && /client_id=id-good/.test(r.b) && r.b.includes(encodeURIComponent('/' + DIR + '/oauth/callback')) && r.b.includes(NOME) && !/seg-good/.test(r.b), T('a página de autorizar'));
  await mod.rotinas.renovarTokenBling(); assert.strictEqual(B.oauth.length, 0, T('sem autorizar ainda, a rotina pula'));
  assert.strictEqual((await pede('GET', '/oauth/callback')).st, 400);
  r = await pede('GET', '/oauth/callback?code=ruim'); assert.ok(r.st === 500 && /&lt;b&gt;/.test(r.b) && !/<b>invalid/.test(r.b), T('o erro do Bling não vira página')); assert.ok(!fs.existsSync(ARQ));
  r = await pede('GET', '/oauth/callback?code=bom'); assert.ok(r.st === 200 && /autorizado/.test(r.b)); assert.deepStrictEqual(disk(), ['a2', 'r2'], T('guardou'));

  /* ═ quem entra: a lista dela, como antes; sem a lista, os administradores do checkout da GOOD ═ */
  const entra = async (usuario, senha) => (await pede('POST', '/login', { usuario, senha })).j; let D = await entra('diego', 'd1'); const beto = await entra('Beto', 'b1');
  assert.deepStrictEqual([D.perfil, beto.perfil, (await entra('Diego', 'x')).ok], ['admin', 'funcionario', false], T('o 1º é admin')); D = D.token;
  r = await pede('GET', '/api/status', null, beto.token); assert.deepStrictEqual([r.st, r.j.bling, r.j.drive, r.j.conta, r.j.usuario], [200, true, true, null, 'Beto'], T('o funcionário usa a tela de Imagens'));
  for (const x of ['pastinha?sku=K1', 'pedidos', 'canva', 'fotoskit?de=a&para=b']) assert.deepStrictEqual([(await pede('GET', '/api/' + x, null, beto.token)).st, (await pede('GET', '/api/' + x)).st], [403, 401], T(x + ' é só do admin'));
  assert.strictEqual((await pede('GET', '/api/fotoskit?de=a&para=b', null, D)).st, 200, T('o admin usa'));

  /* ═ as páginas ═ */
  for (const x of ['/', '/fotos', '/kits', '/fotos-drive', '/fotos-canva']) { r = await pede('GET', x); assert.ok(r.st === 200 && r.b.includes(NOME) && r.b.includes(P.toLowerCase() + '_token') && !(AMB ? /\{\{[A-Z]|GOOD Import|Magazine Girassol|girimg|goodimg/ : /\{\{[A-Z]|AMBTotal|Magazine Girassol|girimg|ambimg/).test(r.b), T('a página ' + x)); for (const m of r.b.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]); }
  r = await pede('GET', '/'); assert.ok(r.b.includes('/' + DIR + '/marca.png') && r.b.includes('/' + DIR + '/icone.png') && r.b.includes('href="/' + DIR + '/setup"'), T('a marca dela e o caminho pra autorizar'));
  for (const x of ['icone.png', 'marca.png'].concat(AMB ? ['logo-moldura.png'] : [])) { r = await pede('GET', '/' + x); assert.ok(r.st === 200 && r.cab['Content-Type'] === 'image/png', T(x)); }
  r = await pede('GET', '/health'); assert.ok(r.j.bling.tokens_ok && r.j.bling.refresh_ok && r.j.usuariosCadastrados === 2 && !/a2|r2|seg-good|CHAVE/.test(r.b), T('a saúde não mostra token'));

  /* ═ cinco SKUs de uma vez com o acesso vencido: UMA renovação (o refresh do Bling serve uma vez só) ═ */
  B.vale = 'vencido'; B.oauth.length = 0; const seis = ['K10G', 'S2', 'S3', 'S4', 'S5', 'CAIU'];
  r = (await pede('POST', '/api/verificar-bling', { skus: seis }, beto.token)).j.resultados;
  assert.deepStrictEqual([Object.keys(r), r.K10G.id, r.S5.encontrado, /500/.test(r.CAIU.erro), B.oauth.length, B.pico], [seis, 7, false, true, 1, 5], T('uma renovação só, de cinco em cinco: ' + JSON.stringify([B.oauth, B.pico])));
  assert.deepStrictEqual(disk(), [B.vale, B.refresh]);
  /* a da madrugada junto com a do 401 também é uma só; e a que falha não trava a seguinte */
  B.vale = 'vencido'; B.oauth.length = 0; await Promise.all([mod.rotinas.renovarTokenBling(), pede('POST', '/api/verificar-bling', { skus: ['K10G'] }, D)]); assert.strictEqual(B.oauth.length, 1, T('a rotina e a tela dividem a renovação'));
  B.fora = true; await mod.rotinas.renovarTokenBling(); B.fora = false; const antes = disk(); await mod.rotinas.renovarTokenBling(); assert.ok(disk()[1] !== antes[1] && disk()[1] === B.refresh, T('falhou uma vez, a próxima renova'));

  /* ═ do Drive pro Bling, da pasta nova e da antiga ═ */
  r = await pede('GET', '/api/pastas', null, D); assert.deepStrictEqual(r.j.pastas.map((p) => p.sku).sort(), ['K10G', 'V1'], T(r.b));
  r = (await pede('POST', '/api/processar-e-enviar', { items: [{ sku: 'K10G', pastaId: 'nova0000000' }] }, D)).j.resultados.K10G; assert.ok(r.envio.ok && r.envio.qtdConfirmadas === 2, T(JSON.stringify(r)));
  assert.deepStrictEqual([B.banco[7].midia.imagens.externas.map((x) => x.link.split('/').pop()), publicos.sort()], [['f1', 'f2'], ['f1', 'f2']], T('na ordem, e as antigas saem'));
  r = (await pede('POST', '/api/processar', { items: [{ sku: 'V1', pastaId: 'velha000000' }, { sku: 'K10G', pastaId: 'alheia00000' }] }, D)).j.resultados; assert.ok(r.V1.qtd === 1 && /não está na pasta das imagens/.test(r.K10G.erro), T('a antiga vale, a de fora não: ' + JSON.stringify(r)));
  r = await pede('GET', '/api/debug-produto/K10G', null, D); assert.deepStrictEqual([r.j.encontrado, r.j.produtoCompleto.id, (await pede('GET', '/api/debug-produto/NADA', null, D)).j.encontrado, (await pede('GET', '/api/debug-produto/K10G')).st], [true, 7, false, 401], T('o cadastro do produto'));

  /* sem a lista própria */
  delete process.env[P + '_USUARIOS']; Object.assign(process.env, { [CHK + '_OPERADORES']: 'Diego:s1,Lucas:s2', [CHK + '_ADMIN']: 'Diego' });
  assert.deepStrictEqual([(await entra('Diego', 's1')).perfil, (await entra('Lucas', 's2')).ok, (await pede('GET', '/api/status', null, beto.token)).st], ['admin', false, 401], T('sem a lista, só o administrador do checkout'));
  if (!AMB) { const f = require('child_process').spawnSync(process.execPath, [__filename, 'amb'], { encoding: 'utf8', timeout: 60000 }); assert.strictEqual(f.status, 0, f.stdout.slice(-300) + f.stderr); }
  console.log('[IMAGENS-GOOD] ok — autorizar, uma renovação por vez, quem entra, as páginas e do Drive pro Bling, com o app do Bling dela'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.stack.split('\n').slice(0, 12).join('\n')); process.exit(1); });
