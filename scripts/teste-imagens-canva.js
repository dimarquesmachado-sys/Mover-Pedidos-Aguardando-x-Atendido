'use strict';
/* 28/12/2026 — o "Do Canva" da tela Criar fotos (o dono: "algo mais facil e rapido" que exportar; "qual, ou quais … Se 1, ou se 12 fotos"; "aonde ela vai ser colada?").
   As rotas de produção das três empresas contra um Canva de mentira que cobra o que o de verdade cobra (PKCE, refresh de uso único). Marcador estável [IMAGENS-CANVA]. */
const assert = require('assert'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cnv-')), T = (t) => '[IMAGENS-CANVA] ' + t;
process.env.GIRIMG_DISCO = path.join(dir, 'GIR');
for (const e of ['AMB', 'GOOD', 'GIR']) { fs.mkdirSync(path.join(dir, e)); process.env[e + 'IMG_TOKEN_FILE'] = path.join(dir, e, 't.json'); process.env[e + 'IMG_USUARIOS'] = 'Diego:x,Lucas:z'; }
delete process.env.RENDER_EXTERNAL_URL; for (const k of ['', 'AMBIMG_', 'GOODIMG_', 'GIRIMG_']) for (const n of ['ID', 'SECRET']) delete process.env[k + 'CANVA_CLIENT_' + n];

const PNG = (n) => Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, n]);
const C = { n: 0, chamadas: [], refresh: null, acesso: null, desafio: null, modo: {}, exportou: null };
const resp = (st, j) => ({ ok: st < 400, status: st, text: async () => JSON.stringify(j) });
global.fetch = async (url, op = {}) => {
  const u = new URL(url); C.chamadas.push((op.method || 'GET') + ' ' + u.pathname + u.search);
  if (u.hostname === 'export-download.canva.com') { assert.ok(!op.headers, T('o endereço de download não leva o token')); return { ok: true, status: 200, arrayBuffer: async () => (C.modo.foto || PNG(Number(u.pathname.slice(1)))) }; }
  assert.strictEqual(u.origin, 'https://api.canva.com');
  if (u.pathname === '/rest/v1/oauth/token') {
    assert.strictEqual(op.headers.Authorization, 'Basic ' + Buffer.from('app:segredo').toString('base64')); const f = new URLSearchParams(op.body);
    if (C.modo.token) return C.modo.token();
    if (f.get('grant_type') === 'authorization_code') { if (f.get('code') !== 'cod' || crypto.createHash('sha256').update(f.get('code_verifier')).digest('base64url') !== C.desafio) return resp(400, { error: 'invalid_grant' }); }
    else if (f.get('refresh_token') !== C.refresh) return resp(400, { error: 'invalid_grant' });
    await new Promise((r) => setTimeout(r, 5)); C.n++; C.refresh = 'ref' + C.n; C.acesso = 'ace' + C.n; return resp(200, { access_token: C.acesso, refresh_token: C.refresh, expires_in: 14400 });
  }
  if (op.headers.Authorization !== 'Bearer ' + C.acesso) return resp(401, { code: 'invalid_access_token' });
  const rota = u.pathname.replace('/rest/v1', '');
  if (C.modo.api) { const r = C.modo.api(rota); if (r) return r; }
  if (rota === '/designs') { C.busca = u.searchParams; return resp(200, { items: [{ id: 'DAprojeto1', title: 'K10G', page_count: 14, updated_at: 5, thumbnail: { url: 'https://document-export.canva.com/x' } }, { id: 'DAprojeto2', thumbnail: { url: 'https://golpe.com/x' } }] }); }
  if (rota === '/designs/DAprojeto1') return resp(200, { design: { id: 'DAprojeto1', title: 'K10G', page_count: 14 } });
  if (rota === '/designs/DAprojeto1/pages') return resp(200, { items: [1, 2, 3].map((n) => ({ page_number: n, thumbnail: { url: 'https://document-export.canva.com/' + n } })) });
  if (rota === '/exports') { C.exportou = JSON.parse(op.body); C.vezes = 0; return resp(200, { job: { id: 'trabalho1', status: 'in_progress' } }); }
  if (rota === '/exports/trabalho1') return resp(200, { job: C.vezes++ ? { id: 'trabalho1', status: 'success', urls: C.exportou.format.pages.map((n) => 'https://export-download.canva.com/' + n) } : { id: 'trabalho1', status: 'in_progress' } });
  return resp(404, { code: 'design_not_found' });
};

(async () => {
  for (const [pasta, E, nome] of [['amb-drive-imagens', 'AMB', 'AMBTotal'], ['good-drive-imagens', 'GOOD', 'GOOD Import'], ['girassol-drive-imagens', 'GIR', 'Magazine Girassol']]) {
    for (const n of ['ID', 'SECRET']) delete process.env['CANVA_CLIENT_' + n]; Object.assign(C, { refresh: null, acesso: null, modo: {} });
    const mod = require('../' + pasta + '/index.js'), auth = require('../' + pasta + '/auth'), disco = path.join(dir, E, 'canva.json'), tk = auth.criarSessao('Diego', 'admin');
    const ir = async (me, rota, corpo, token = tk) => { const r = { cab: {}, setHeader(k, v) { r.cab[k] = v; }, writeHead: (st, c) => { r.st = st; Object.assign(r.cab, c); }, end: (b) => { r.b = b; } };
      await mod.routes(async () => corpo)({ method: me, headers: { 'x-session-token': token } }, r, new URL('/' + pasta + rota, 'http://x')); try { r.j = JSON.parse(r.b); } catch { r.j = {}; } return r; };
    /* sem as chaves, sem ligar, sem ser admin */
    assert.deepStrictEqual((await ir('GET', '/api/canva')).j, { temApp: false, ligado: false }); assert.strictEqual((await ir('POST', '/api/canva-conectar', {})).st, 409);
    process.env.CANVA_CLIENT_ID = 'app'; process.env.CANVA_CLIENT_SECRET = 'segredo';
    let r = await ir('GET', '/api/canva-projetos'); assert.deepStrictEqual([r.st, r.j.erro], [409, 'falta-canva'], T(pasta + ' ainda não ligado'));
    for (const [me, x] of [['GET', 'canva'], ['POST', 'canva-conectar'], ['GET', 'canva-projetos'], ['POST', 'canva-exportar'], ['GET', 'canva-foto?job=trabalho1&i=0']]) assert.strictEqual((await ir(me, '/api/' + x, {}, auth.criarSessao('Lucas', 'funcionario'))).st, 403, T('funcionário em ' + x));
    /* a página e a autorização: só leitura, com desafio, e a volta desta empresa */
    r = await ir('GET', '/fotos-canva'); const volta = 'https://mover-pedidos-aguardando-x-atendido.onrender.com/' + pasta + '/canva/callback';
    assert.ok(r.st === 200 && r.b.includes(volta) && r.b.includes(nome) && !r.b.includes('{{') && !r.b.includes('segredo'), T(pasta + ' página')); new Function(/<script>([\s\S]*)<\/script>/.exec(r.b)[1]);
    const autoriza = async () => { const u = new URL((await ir('POST', '/api/canva-conectar', {})).j.url); C.desafio = u.searchParams.get('code_challenge'); return u; };
    let u = await autoriza(); assert.deepStrictEqual([u.origin + u.pathname, u.searchParams.get('scope'), u.searchParams.get('redirect_uri'), u.searchParams.get('code_challenge_method'), u.searchParams.get('client_id')], ['https://www.canva.com/api/oauth/authorize', 'design:meta:read design:content:read', volta, 'S256', 'app'], T(pasta + ' ' + u));
    const st = u.searchParams.get('state'), chega = (q) => ir('GET', '/canva/callback?' + q);
    r = await chega('code=cod&state=inventado'); assert.ok(/venceu ou já foi usado/.test(r.b) && !fs.existsSync(disco), T('volta que não nasceu aqui'));
    r = await chega('error=access_denied&state=' + (await autoriza()).searchParams.get('state')); assert.ok(/não autorizou/.test(r.b));
    C.desafio = u.searchParams.get('code_challenge'); r = await chega('code=cod&state=' + st); assert.ok(/✔ Canva ligado/.test(r.b) && r.cab['Referrer-Policy'] === 'no-referrer' && (fs.statSync(disco).mode & 0o777) === 0o600, T(pasta + ' ' + r.b.slice(-300)));
    r = await chega('code=cod&state=' + st); assert.ok(/já foi usado/.test(r.b), T('a mesma volta não vale duas vezes'));
    assert.deepStrictEqual((await ir('GET', '/api/canva')).j, { temApp: true, ligado: true });
    /* projetos e páginas */
    r = await ir('GET', '/api/canva-projetos?q=K10G&ordem=recentes'); assert.deepStrictEqual(r.j.projetos, [{ id: 'DAprojeto1', titulo: 'K10G', capa: 'https://document-export.canva.com/x', paginas: 14, em: 5000 }, { id: 'DAprojeto2', titulo: 'Sem título', capa: '', paginas: null, em: 0 }]); assert.deepStrictEqual([C.busca.get('query'), C.busca.get('sort_by')], ['K10G', 'modified_descending']);
    r = await ir('GET', '/api/canva-paginas?d=DAprojeto1'); assert.deepStrictEqual([r.j.total, r.j.paginas.length, r.j.paginas[2]], [14, 3, { n: 3, capa: 'https://document-export.canva.com/3' }]);
    C.modo.api = (x) => /pages$/.test(x) && resp(400, {}); r = await ir('GET', '/api/canva-paginas?d=DAprojeto1'); assert.deepStrictEqual([r.j.paginas.length, r.j.paginas[13]], [14, { n: 14, capa: '' }], T('sem as miniaturas, os números')); C.modo = {};
    r = await ir('GET', '/api/canva-paginas?d=DAoutro000'); assert.ok(r.st === 404 && /não achei esse projeto/.test(r.j.erro)); assert.strictEqual((await ir('GET', '/api/canva-paginas?d=../x')).st, 400);
    /* exportar só as escolhidas, na ordem das páginas */
    for (const l of [[], [0], [1, 1], Array.from({ length: 13 }, (_, i) => i + 1), ['1']]) assert.strictEqual((await ir('POST', '/api/canva-exportar', { d: 'DAprojeto1', paginas: l })).st, 400, T('páginas ' + JSON.stringify(l)));
    r = await ir('POST', '/api/canva-exportar', { d: 'DAprojeto1', paginas: [10, 7] }); assert.deepStrictEqual([r.j.job, C.exportou], ['trabalho1', { design_id: 'DAprojeto1', format: { type: 'png', pages: [7, 10] } }]);
    assert.deepStrictEqual((await ir('GET', '/api/canva-job?job=trabalho1')).j, { pronto: false, n: 0 }); assert.deepStrictEqual((await ir('GET', '/api/canva-job?job=trabalho1')).j, { pronto: true, n: 2 });
    r = await ir('GET', '/api/canva-foto?job=trabalho1&i=1'); assert.ok(r.st === 200 && r.cab['Content-Type'] === 'image/png' && r.b[8] === 10, T('a 2ª foto é a página 10')); assert.strictEqual((await ir('GET', '/api/canva-foto?job=trabalho1&i=2')).st, 404);
    C.modo.foto = Buffer.from('<html>erro do site</html>'); assert.strictEqual((await ir('GET', '/api/canva-foto?job=trabalho1&i=0')).st, 502, T('não é foto')); C.modo = {};
    /* o acesso venceu: 12 pedidos juntos renovam UMA vez (o refresh é de uso único), e o novo fica no disco */
    C.acesso = 'trocado'; let antes = C.n; let l = await Promise.all(Array.from({ length: 12 }, () => ir('GET', '/api/canva-projetos'))); assert.ok(l.every((x) => x.st === 200) && C.n === antes + 1 && JSON.parse(fs.readFileSync(disco)).refresh === C.refresh, T('uma renovação só: ' + (C.n - antes)));
    /* o Canva fora do ar na renovação não desliga; a recusa certa desliga; e o que o processo antigo renovou no deploy vale */
    C.acesso = 'x'; C.modo.token = () => resp(503, {}); r = await ir('GET', '/api/canva-projetos'); assert.ok(r.st === 502 && r.j.erro !== 'falta-canva' && (await ir('GET', '/api/canva')).j.ligado, T('fora do ar não desliga')); C.modo = {};
    C.modo.token = () => { C.modo = {}; C.acesso = 'do-outro'; fs.writeFileSync(disco, JSON.stringify({ acesso: 'do-outro', refresh: 'ref-outro', vence: Date.now() + 9e6 })); return resp(400, { error: 'invalid_grant' }); }; assert.strictEqual((await ir('GET', '/api/canva-projetos')).st, 200, T('o outro processo já renovou'));
    C.acesso = 'y'; r = await ir('GET', '/api/canva-projetos'); assert.deepStrictEqual([r.j.erro, (await ir('GET', '/api/canva')).j], ['falta-canva', { temApp: true, ligado: false }], T('autorização cancelada'));
    assert.ok(!C.chamadas.some((x) => /segredo|ace\d|ref\d/.test(x)), T('nada de senha em endereço'));
  }
  /* 28/12, o dono: "Uso o canva, o mesmo pra girassol, good e amb" — ligou na AMB, vale nas três, e quem renova é só a ligação da AMB */
  { Object.assign(C, { acesso: 'ace', refresh: 'ref', modo: {} }); const arq = (e) => path.join(dir, e, 'canva.json'), pede = async (pasta, rota) => { const r = {}; await require('../' + pasta + '/index.js').routes(async () => ({}))({ method: 'GET', headers: { 'x-session-token': require('../' + pasta + '/auth').criarSessao('Diego') } }, { setHeader() {}, writeHead: (st) => { r.st = st; }, end: (b) => { r.j = JSON.parse(b); } }, new URL('/' + pasta + '/api/' + rota, 'http://x')); return r; };
    const AM = 'amb-drive-imagens', GO = 'good-drive-imagens', GI = 'girassol-drive-imagens', liga = (e, acesso, refresh) => fs.writeFileSync(arq(e), JSON.stringify({ acesso, refresh, vence: Date.now() + 9e6 }));
    assert.strictEqual((await pede(GI, 'canva')).j.ligado, false); liga('AMB', 'ace', 'ref');
    assert.deepStrictEqual([(await pede(AM, 'canva')).j, (await pede(GO, 'canva')).j, (await pede(GI, 'canva')).j], [{ temApp: true, ligado: true }, { temApp: true, ligado: true, de: 'AMBTotal' }, { temApp: true, ligado: true, de: 'AMBTotal' }], T('ligado nas três'));
    C.acesso = 'venceu'; const antes = C.n, l = await Promise.all([AM, GO, GI, GO, GI].map((p) => pede(p, 'canva-projetos'))); assert.ok(l.every((x) => x.st === 200) && C.n === antes + 1 && JSON.parse(fs.readFileSync(arq('AMB'))).refresh === C.refresh && !/ref/.test(fs.readFileSync(arq('GOOD'), 'utf8') + fs.readFileSync(arq('GIR'), 'utf8')), T('as três juntas renovam uma vez só, no arquivo da AMB'));
    liga('GOOD', C.acesso, C.refresh); assert.ok(!('de' in (await pede(GO, 'canva')).j), T('ligou a dela: usa a dela')); fs.writeFileSync(arq('GOOD'), '{}');
    const so = require('../lib/drive-imagens-canva').daEmpresa({ pasta: 'nova-drive-imagens', prefixo: 'NOVAIMG', disco: path.join(dir, 'nova'), empresa: 'Nova' }); let nova; await so.rota({ metodo: 'GET', sub: 'canva', query: new URLSearchParams(), json: (r, st, b) => { nova = b; }, res: {} }); assert.strictEqual(nova.ligado, false, T('empresa de fora do grupo não usa a conta das três'));
    C.modo.token = () => resp(400, { error: 'invalid_grant' }); C.acesso = 'z'; assert.strictEqual((await pede(GI, 'canva-projetos')).j.erro, 'falta-canva'); assert.strictEqual((await pede(AM, 'canva')).j.ligado, false, T('cancelou no Canva: desliga nas três')); C.modo = {}; }
  /* onde cada página entra: por padrão no quadro vazio */
  const js = fs.readFileSync(path.join(raiz, 'lib', 'drive-imagens-fotos-tela.html'), 'utf8'), a = js.indexOf('function lugaresCanva('), onde = new Function(js.slice(a, js.indexOf('async function paginasCanva(')) + 'return lugaresCanva')();
  assert.deepStrictEqual(onde([3, 7], 'vazios', [1, 2, 4], 1), { 3: 3, 7: 5 }, T('vazios')); assert.deepStrictEqual(onde([9], 'vazios', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 6), { 9: 6 }, T('cheio: a selecionada'));
  assert.deepStrictEqual(onde([2, 5, 14], 'mesmo', [1, 2], 1), { 2: 2, 5: 5, 14: 3 }, T('mesmo número; a 14 vai pro vazio')); assert.strictEqual(new Set(Object.values(onde(Array.from({ length: 12 }, (_, i) => i + 5), 'mesmo', [1], 1))).size, 12, T('12 páginas, 12 posições'));
  console.log('[IMAGENS-CANVA] ok — liga, renova uma vez só, traz só as páginas escolhidas, e por padrão não pisa em foto'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
