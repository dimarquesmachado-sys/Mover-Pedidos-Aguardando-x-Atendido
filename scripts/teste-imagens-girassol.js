/* 28/12/2026 — as imagens da Girassol, pelo módulo único (lib/drive-imagens-empresa). O dono: "faz o da Girassol então funcionar".
   O módulo de produção inteiro; só a rede é falsa (o Bling, o Google Drive e o Apps Script). Marcador estável [IMAGENS-GIRASSOL]. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'), T = (t) => '[IMAGENS-GIRASSOL] ' + t, disco = fs.mkdtempSync(path.join(os.tmpdir(), 'gir-'));
for (const k of Object.keys(process.env)) if (/^(GIRIMG|AMBIMG|GOODIMG|GIRABKP)_/.test(k)) delete process.env[k];
Object.assign(process.env, { GIRIMG_DISCO: disco, GIRABKP_OPERADORES: 'Diego:segredo1,Lucas:segredo2,Semsenha:', GIRABKP_ADMIN: 'diego,semsenha', AMBIMG_USUARIOS: 'Intruso:x', BLING_RITMO_DIR: disco, IMAGENS_BLING_PAUSA_MS: '1' });
const falso = (n, exp) => { const f = require.resolve(n); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };

/* o acesso do Estoque da Girassol */
const tk = { access: 'velho', renovou: 0 };
falso('../estoque-girassol/tokenManager', { lerTokens: () => ({ access_token: tk.access, refresh_token: 'r' }), garantirToken: async () => tk.access, renovarToken: async () => { tk.renovou++; tk.access = 'novo'; return 'novo'; } });
/* o Bling */
const B = { banco: {}, visto: [], vale: 'novo', antes: null };
const resp = (st, c) => ({ ok: st < 300, status: st, headers: { get: () => null }, text: async () => JSON.stringify(c) });
falso('node-fetch', async (url, op) => {
  const u = new URL(url), id = u.pathname.split('/').pop(); B.visto.push(op.method + ' ' + u.pathname.replace('/Api/v3', ''));
  assert.strictEqual(u.origin, 'https://api.bling.com.br'); const x = B.antes && B.antes(op, id); if (x) return x;
  if (op.headers.Authorization !== 'Bearer ' + B.vale) return resp(401, {});
  if (id === 'produtos') return resp(200, { data: Object.values(B.banco).filter((p) => p.codigo && p.codigo.startsWith(u.searchParams.get('codigo'))) });
  const p = B.banco[id]; if (!p) return resp(404, {});
  /* como o Bling de verdade: pelo "externa" cada posição troca a que estava lá (o link vazio tira); pelo "imagensURL", o campo oficial, fica a lista mandada. `comExterna` e
     `comOficial`: o que ESTE produto grava de cada campo (o kit de variações do dono aceitava o "externa" e não gravava nada); `diz`: o que vem junto do 200 */
  if (op.method === 'PATCH') { const c = JSON.parse(op.body), im = c.midia.imagens, campo = Object.keys(im)[0]; p.patch = c; (p.patches = p.patches || []).push(campo);
    if (campo === 'imagensURL') p.midia.imagens.externas = (p.comOficial || ((l) => l))(im.imagensURL).filter((f) => f.link);
    else { const e = p.midia.imagens.externas; (p.comExterna || ((l) => l))(im.externa).forEach((f, i) => { e[i] = f; }); p.midia.imagens.externas = e.filter((f) => f.link); }
    return resp(200, p.diz || {}); }
  return resp(200, { data: JSON.parse(JSON.stringify(p)) });
});
const prod = (id, codigo, o) => { B.banco[id] = Object.assign({ id, codigo, nome: codigo, formato: 'S', midia: { imagens: { externas: [], internas: [] } } }, o); };
/* o Google Drive: a conta só vê o que foi compartilhado com ela */
const FP = 'application/vnd.google-apps.folder', MAE = '1MaeDaGirassol_-x', G = { arq: {}, publicos: [], q: [] };
const nao = () => Object.assign(new Error('File not found'), { code: 404 });
falso('googleapis', { google: { auth: { GoogleAuth: function (o) { G.cred = o.credentials; } }, drive: () => ({ permissions: { create: async ({ fileId, requestBody }) => { assert.deepStrictEqual(requestBody, { role: 'reader', type: 'anyone' }); G.publicos.push(fileId); } }, files: {
  get: async ({ fileId, alt }) => { const a = G.arq[fileId]; if (!a || a.escondido) throw nao(); return alt ? { data: Buffer.from('foto') } : { data: { id: fileId, name: a.name, mimeType: a.mimeType, trashed: !!a.lixo, capabilities: { canEdit: a.edita !== false } } }; },
  list: async ({ q, pageToken }) => { const pai = /^'([^']+)' in parents/.exec(q)[1]; G.q.push(pai); if (!G.arq[pai] || G.arq[pai].escondido) throw nao(); const l = Object.entries(G.arq).filter(([, a]) => a.pai === pai && (!/mimeType/.test(q) || a.mimeType === FP)).map(([id, a]) => ({ id, name: a.name, mimeType: a.mimeType })), i = Number(pageToken || 0);
    return { data: { files: l.slice(i, i + 2), nextPageToken: l.length > i + 2 ? String(i + 2) : undefined } }; } } }) } });
const pasta = (id, name, pai, o) => { G.arq[id] = Object.assign({ name, pai, mimeType: FP }, o); }, foto = (id, name, pai) => { G.arq[id] = { name, pai, mimeType: 'image/jpeg' }; };

let script_ = null; globalThis.fetch = (...a) => script_(...a);
const mod = require('../girassol-drive-imagens'), auth = require('../girassol-drive-imagens/auth');
const pede = async (method, rota, corpo, token) => { const r = { cab: {}, setHeader(k, v) { r.cab[k] = v; }, writeHead(st, c) { r.st = st; Object.assign(r.cab, c); }, end(b) { r.b = String(b || ''); } };
  r.tratou = await mod.routes(async () => corpo)({ method, headers: { 'x-session-token': token || '' }, socket: { remoteAddress: '1.1.1.1' } }, r, new URL('/girassol-drive-imagens' + rota, 'http://x')); try { r.j = JSON.parse(r.b); } catch { r.j = {}; } return r; };

(async () => {
  /* ═ quem entra: sem lista própria, só o administrador do checkout dela ═ */
  let r = await pede('POST', '/login', { usuario: 'diego', senha: 'segredo1' }); assert.ok(r.st === 200 && r.j.perfil === 'admin' && r.j.usuario === 'Diego', T(r.b)); const t = r.j.token;
  for (const [usuario, senha, q] of [['Lucas', 'segredo2', 'o funcionário'], ['Semsenha', '', 'admin sem senha'], ['Intruso', 'x', 'a lista da outra empresa'], ['Diego', 'errada', 'senha errada'], ['toString', '', 'nome herdado']]) assert.strictEqual((await pede('POST', '/login', { usuario, senha })).st, 401, T('não entra: ' + q));
  for (const rota of ['status', 'pastas', 'pastinha?sku=K1', 'canva', 'pedidos']) assert.strictEqual((await pede('GET', '/api/' + rota)).st, 401, T(rota + ' sem login'));
  process.env.GIRABKP_ADMIN = 'Outro'; assert.strictEqual((await pede('GET', '/api/status', null, t)).st, 401, T('deixou de ser admin no checkout: a sessão cai')); process.env.GIRABKP_ADMIN = 'Diego';
  assert.strictEqual((await pede('GET', '/api/status', null, (await pede('POST', '/login', { usuario: 'Diego', senha: 'segredo1' })).j.token)).st, 200); const D = (await pede('POST', '/login', { usuario: 'Diego', senha: 'segredo1' })).j.token;
  process.env.GIRIMG_USUARIOS = 'Ana:a1,Beto:b1,Caio:c1:admin'; assert.deepStrictEqual(auth.listarUsuarios().map((u) => u.usuario + ' ' + u.perfil), ['Ana admin', 'Beto funcionario', 'Caio admin', 'Diego admin'], T('a lista própria diz quem MAIS entra; o admin da empresa entra sempre'));
  const beto = (await pede('POST', '/login', { usuario: 'beto', senha: 'b1' })).j.token; assert.deepStrictEqual([(await pede('GET', '/api/status', null, beto)).j.conta, (await pede('POST', '/api/pastinha-ligar', {}, beto)).st, (await pede('GET', '/api/pedidos', null, beto)).st], [null, 403, 403], T('o funcionário não usa a tela Criar fotos')); delete process.env.GIRIMG_USUARIOS;

  /* ═ as páginas ═ */
  for (const x of ['/', '/fotos', '/kits', '/fotos-drive', '/fotos-canva']) { r = await pede('GET', x); assert.ok(r.st === 200 && r.b.includes('Magazine Girassol') && !/\{\{[A-Z]|AMBTotal|GOOD Import|goodimg|ambimg/.test(r.b), T('a página ' + x + ' ' + (/\{\{[A-Z]+|AMBTotal|GOOD Import/.exec(r.b) || ''))); for (const m of r.b.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]); }
  assert.ok(!(await pede('GET', '/x/../../package.json')).tratou && !(await pede('GET', '/nada.png')).tratou);

  /* ═ ligar o Drive, com a pasta dita na página ═ */
  r = await pede('GET', '/api/status', null, D); assert.deepStrictEqual([r.j.bling, r.j.drive, r.j.conta], [true, false, null], T('sem a conta do Google'));
  process.env.GOODIMG_GOOGLE_SA_JSON = JSON.stringify({ client_email: 'robo@x.iam', private_key: 'CHAVE-SECRETA' }); r = await pede('GET', '/api/status', null, D); assert.deepStrictEqual([r.j.drive, r.j.conta, /CHAVE-SECRETA/.test(r.b)], [false, 'robo@x.iam', false], T('a conta que as outras já usam, só o e-mail'));
  assert.ok(/falta dizer qual é a pasta/.test((await pede('GET', '/api/pastas', null, D)).j.erro));
  const URLS = 'https://script.google.com/macros/s/ABC/exec', chave = 'f'.repeat(48), script = []; script_ = async (u, op) => { const c = JSON.parse(op.body); script.push(c); return { status: 200, text: async () => JSON.stringify(c.acao === 'teste' ? { ok: true, pasta: 'FOTOS' } : { ok: true, pastaId: 'nova000000000' }) }; };
  const liga = (p) => pede('POST', '/api/pastinha-ligar', { url: URLS, chave, pasta: p }, D), LINK = 'https://drive.google.com/drive/folders/' + MAE + '?ths=true', arq = path.join(disco, 'drive-script.json');
  for (const [p, frase, antes] of [['', /cole o link/], ['https://golpe.com/drive/folders/' + MAE, /cole o link/], ['https://drive.google.com/file/d/' + MAE + '/view', /cole o link/], [LINK, /ainda não está compartilhada com robo@x\.iam/], [LINK, /mude robo@x\.iam pra Editor/, () => pasta(MAE, 'FOTOS', null, { edita: false })], [LINK, /não é de uma pasta/, () => { G.arq[MAE].mimeType = 'image/png'; }]]) { if (antes) antes(); r = await liga(p); assert.ok(r.st === 400 && frase.test(r.j.erro) && !script.length && !fs.existsSync(arq), T(p + ' → ' + r.b)); }
  pasta(MAE, 'FOTOS', null); r = await liga(LINK); assert.deepStrictEqual([r.j, script[0].mae], [{ ok: true, pasta: 'FOTOS' }, MAE], T(r.b)); assert.strictEqual(fs.statSync(arq).mode & 0o77, 0);
  r = await pede('GET', '/api/status', null, D); assert.deepStrictEqual([r.j.drive, r.j.pastaMae], [true, MAE], T('ligado, sem mexer no Render'));
  r = await liga(''); assert.ok(r.j.ok && script[1].mae === MAE, T('trocar só o script mantém a pasta'));
  await pede('POST', '/api/pastinha-comecar', { sku: 'K1' }, D); assert.deepStrictEqual([script[2].acao, script[2].mae], ['pasta', MAE], T('a pastinha nasce dentro dela'));

  /* ═ do Drive pro Bling ═ */
  pasta('pk10g000000', 'K10G', MAE); pasta('pcam0000000', 'CAMISA', MAE); pasta('pvazia00000', 'VAZIA', MAE); pasta('alheia00000', 'K10G', 'outra');
  for (let i = 13; i >= 1; i--) foto('fk' + i, i + '.jpg', 'pk10g000000'); foto('c1', '1.jpg', 'pcam0000000'); pasta('sp000000000', 'CAMISA-P', 'pcam0000000'); foto('p2', '2.jpg', 'sp000000000'); foto('p1', '1.jpg', 'sp000000000'); foto('fora', '1.jpg', 'alheia00000');
  r = await pede('GET', '/api/pastas', null, D); assert.deepStrictEqual(r.j.pastas.map((p) => [p.sku, p.qtdImagens, p.qtdSubpastas]), [['CAMISA', 1, 1], ['K10G', 13, 0], ['VAZIA', 0, 0]], T('todas as páginas do Drive'));
  const envia = async (...items) => (await pede('POST', '/api/processar-e-enviar', { items }, D)).j.resultados;
  r = await envia({ sku: 'K10G', pastaId: 'alheia00000' }); assert.ok(/não está na pasta das imagens/.test(r.K10G.erro) && !G.publicos.length, T('pasta de fora não vira pública'));
  const velhas = Array.from({ length: 14 }, (_, i) => ({ link: 'velha' + i }));
  prod(7, 'K10G', { formato: 'E', estrutura: { tipoEstoque: 'V', componentes: [{ produto: { id: 50 }, quantidade: 2 }] }, midia: { imagens: { externas: velhas, internas: [{}] } } }); prod(5, 'K10G-AZUL');
  r = (await envia({ sku: 'K10G', pastaId: 'pk10g000000' })).K10G; assert.ok(r.envio.ok && r.envio.idProduto === 7 && r.envio.qtdConfirmadas === 12 && r.envio.qtdInternasMantidas === 1, T(JSON.stringify(r)));
  assert.deepStrictEqual(B.banco[7].midia.imagens.externas.map((x) => x.link), Array.from({ length: 12 }, (_, i) => 'https://lh3.googleusercontent.com/d/fk' + (i + 1)), T('na ordem, as 12 primeiras, e as velhas saem'));
  assert.deepStrictEqual(B.banco[7].patch.estrutura.componentes, [{ componente: { id: 50 }, quantidade: 2 }], T('o kit guarda a composição')); assert.ok(!G.publicos.includes('fk13') && !B.banco[5].patch && tk.renovou === 1, T('acesso vencido renova uma vez'));
  prod(20, 'CAMISA', { formato: 'V', variacoes: [{ id: 21, codigo: '' }, { id: 22, codigo: 'CAMISA-M' }] }); prod(21, 'CAMISA-P'); prod(22, 'CAMISA-M');
  r = (await envia({ sku: 'CAMISA', pastaId: 'pcam0000000' })).CAMISA.envio; assert.deepStrictEqual([r.variacoes['CAMISA-P'].fonte, r.variacoes['CAMISA-M'].fonte, B.banco[21].midia.imagens.externas.length, B.banco[22].midia.imagens.externas.length], ['subpasta-propria', 'replicado-pai', 2, 1], T(JSON.stringify(r)));
  r = await envia({ sku: 'VAZIA', pastaId: 'pvazia00000' }); assert.ok(/sem imagens/.test(r.VAZIA.erro), T(JSON.stringify(r)));
  delete B.banco[7]; r = (await pede('POST', '/api/enviar-bling', { items: [{ sku: 'K10G', urls: ['u'] }] }, D)).j.resultados.K10G; assert.ok(/tem "K10G-AZUL"/.test(r.erro) && !B.banco[5].patch, T('só o SKU igual'));
  /* o Bling aceitou e não gravou; fora do ar; outro processo já renovou */
  const manda = async () => (await pede('POST', '/api/enviar-bling', { items: [{ sku: 'CAMISA-P', urls: ['u1', 'u2', 'u3'] }] }, D)).j.resultados['CAMISA-P'];
  B.antes = (op) => op.method === 'PATCH' && resp(200, {}); assert.match((await manda()).erro, /^o Bling aceitou, mas ficou com 2 foto\(s\) em vez de 3 \(e não disse por quê\)$/);
  /* (31/12) o que o Bling respondeu junto do 200 vai pra tela: os avisos dele; sem aviso reconhecido, a resposta como veio; só com o id, nada — nunca um palpite */
  B.antes = (op) => op.method === 'PATCH' && resp(200, { data: { id: 21, warnings: [{ message: 'A imagem 1 não pôde ser salva' }, { mensagem: 'nem a 2' }, ' ', null] } }); assert.match((await manda()).erro, /em vez de 3 — o Bling respondeu: A imagem 1 não pôde ser salva; nem a 2$/);
  { const D2 = require('../lib/drive-imagens-bling').oQueDisse;
    assert.deepStrictEqual([D2(null), D2('ok'), D2({}), D2({ data: { id: 5 } }), D2({ data: null }), D2({ data: { id: 5, warnings: [] } })], ['', '', '', '', '', '{"id":5,"warnings":[]}'], 'sem nada a dizer; a lista de avisos vazia vai como veio');
    assert.deepStrictEqual([D2({ data: { id: 5, warnings: ['a', 'b'] } }), D2({ warnings: 'solto' }), D2({ data: { alertas: [{ descricao: 'd' }] } }), D2({ data: { avisos: [{ outro: 1 }] } }), D2({ error: { description: 'recusei' } })], ['a; b', 'solto', 'd', '{"outro":1}', 'recusei']);
    assert.deepStrictEqual([D2({ data: { id: 5, variations: { saved: [1] } } }), D2({ _raw: '<html>' }), D2({ data: { warnings: ['w'.repeat(500)] } }).length, D2({ data: { x: 'y'.repeat(500) } }).length], ['{"id":5,"variations":{"saved":[1]}}', '{"_raw":"<html>"}', 400, 300], 'sem aviso reconhecido, a resposta crua e curta'); }
  B.antes = () => resp(503, {}); assert.match((await manda()).erro, /fora do ar/); B.antes = () => resp(400, { error: 'x' }); assert.match((await manda()).erro, /400/); B.antes = null;
  /* (31/12) o campo oficial da API, quando o Bling aceita o "externa" e não grava (o kit de variações do dono: "não tá conseguindo copiar as imagens, pq será?"): aqui, pela
     rota da tela e com o módulo de verdade; os casos, um por um, estão no teste-imagens-campo-oficial (sem o porteiro, que põe cada chamada na fila da conta) */
  { prod(70, 'KV70', { comExterna: () => [] }); const ditos = [], fala = console.log; console.log = (...a) => ditos.push(a.join(' '));
    try { r = (await pede('POST', '/api/enviar-bling', { items: [{ sku: 'KV70', urls: ['u1', 'u2'] }] }, D)).j.resultados.KV70; } finally { console.log = fala; }
    assert.deepStrictEqual([r.ok, r.qtdEnviadas, r.qtdConfirmadas, B.banco[70].patches, B.banco[70].midia.imagens.externas, ditos.filter((t) => /campo oficial/.test(t))], [true, 2, 2, ['externa', 'imagensURL'], [{ link: 'u1' }, { link: 'u2' }], ['[girassol-drive-imagens] fotos do produto 70: o Bling aceitou o "externa" e não gravou; entraram pelo campo oficial (imagensURL)']], T(JSON.stringify(r))); }
  let n = 0; B.antes = () => (n++ < 1 ? resp(401, {}) : null); assert.ok((await manda()).ok && tk.renovou === 2); n = 0; B.vale = 'doutro'; B.antes = (op) => { if (op.headers.Authorization !== 'Bearer doutro') { tk.access = 'doutro'; } return null; }; tk.access = 'x'; assert.ok((await manda()).ok && tk.renovou === 2, T('o Estoque já tinha renovado: usa o dele, sem gastar outra renovação')); B.antes = null;
  /* a tela Criar kits usa o mesmo acesso */
  r = await pede('POST', '/api/kit-previa', { skuBase: 'CAMISA-P', vezes: [2] }, D); assert.ok(r.st === 200 && r.j.base, T('kits ' + r.b));
  assert.strictEqual(JSON.stringify(G.q).includes('alheia'), false, T('nunca leu fora da pasta'));
  console.log('[IMAGENS-GIRASSOL] ok — só o admin entra, a pasta é ligada pela página, e as fotos vão pro SKU certo pelo acesso que a Girassol já tem'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.stack); process.exit(1); });
