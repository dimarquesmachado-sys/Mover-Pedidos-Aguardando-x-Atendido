/* 27/12/2026 — a pastinha das 12 fotos no Drive (o dono: "já criar a pastinha no Drive, com o nome do SKU … subir as fotos 1, 2, 3... até 12 …
   poder clicar e enviar já pro Bling"). As rotas de produção das duas empresas conversando com o Apps Script de verdade
   (docs/apps-script-fotos.gs), com o Google Drive de mentira. Marcador estável [IMAGENS-PASTINHA]. */
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.join(__dirname, '..');
const P = require('../lib/drive-imagens-pastinha');
const SENHA = 'senha-comprida-de-teste-123', URLS = 'https://script.google.com/macros/s/ABC/exec';

/* o Drive: { id: { id, name, mimeType, pai, lixo } } */
function drive0() {
  const d = { mae0000000000: { id: 'mae0000000000', name: 'API IMAGENS', pasta: true }, fora00000000: { id: 'fora00000000', name: 'Contas', pasta: true, pai: 'raiz' },
    seg000000000: { id: 'seg000000000', name: 'segredo.jpg', mimeType: 'image/jpeg', pai: 'fora00000000' } };
  let n = 0; const novo = (o) => { const id = 'id' + String(++n).padStart(10, '0'); d[id] = Object.assign({ id }, o); return d[id]; };
  const it = (l) => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
  const filhos = (id, pasta) => Object.values(d).filter((x) => x.pai === id && !!x.pasta === pasta && !x.lixo);
  const arq = (x) => ({ getParents: () => it(d[x.pai] ? [pas(d[x.pai])] : []), moveTo: (p) => { if (x.dono === 'preso') throw new Error('Access denied: DriveApp'); if (falhar.mover && x.name === falhar.mover) throw new Error('quota'); x.pai = p.getId(); }, getDateCreated: () => new Date(x.criado || Date.now()), getId: () => x.id, getMimeType: () => x.mimeType, setTrashed: (v) => { if (x.dono) throw new Error('Access denied: DriveApp'); x.lixo = v; } });
  const pas = (x) => ({ getName: () => x.name, setTrashed: () => { x.lixo = true; }, isTrashed: () => !!x.lixo, getId: () => x.id, getFoldersByName: (nm) => it(filhos(x.id, true).filter((y) => y.name === nm).map(pas)), createFolder: (nm) => pas(novo({ name: nm, pasta: true, pai: x.id })),
    getParents: () => it(x.pai && d[x.pai] ? [pas(d[x.pai])] : []), getFiles: () => it(filhos(x.id, false).map(arq)), createFile: (b) => arq(novo({ name: b.nome, mimeType: b.tipo, bytes: b.bytes, pai: x.id })) });
  const falhar = {}, props = {};
  return { d, novo, filhos, falhar, PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) }, DriveApp: { createFolder: (nm) => pas(novo({ name: nm, pasta: true, pai: 'raiz' })), getFileById: (id) => { if (!d[id] || d[id].pasta) throw new Error('No item with the given ID'); return arq(d[id]); }, getFolderById: (id) => { if (!d[id] || !d[id].pasta) throw new Error('No item with the given ID'); return pas(d[id]); }, getRootFolder: () => ({ getName: () => 'x' }) } };
}
function appsScript(G, senha) {
  const cod = fs.readFileSync(path.join(raiz, 'docs', 'apps-script-fotos.gs'), 'utf8').replace(/const CHAVE = '[^']*'/, "const CHAVE = '" + senha + "'");
  const c = vm.createContext({ DriveApp: G.DriveApp, PropertiesService: G.PropertiesService, Logger: { log() {} }, LockService: { getScriptLock: () => ({ waitLock() { G.travas = (G.travas || 0) + 1; }, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: (t) => ({ setMimeType: () => t }) }, Utilities: { base64Decode: (b) => Buffer.from(b, 'base64'), newBlob: (bytes, tipo, nome) => ({ bytes, tipo, nome }) } });
  vm.runInContext(cod, c); return (corpo) => c.doPost({ postData: { contents: corpo } });
}
function montar(pasta, EMP, o = {}) {
  const dir = path.join(raiz, pasta), G = o.G || drive0(), chamadas = [];
  for (const n of ['auth', 'driveApi', 'index']) delete require.cache[require.resolve(path.join(dir, n + '.js'))];
  const falso = (n, exp) => { const f = path.join(dir, n + '.js'); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
  const disco = o.disco || fs.mkdtempSync(path.join(require('os').tmpdir(), 'past-')); process.env[EMP + '_TOKEN_FILE'] = path.join(disco, 'bling-tokens.json');
  falso('auth', { DISCO: disco, validarSessao: (t) => (t === 't' ? { usuario: 'diego', perfil: 'admin' } : t === 'f' ? { usuario: 'func', perfil: 'funcionario' } : null), SESSAO_HORAS: 1, listarUsuarios: () => [] });
  falso('driveApi', { estaConfigurado: () => true, pastaMae: () => 'mae0000000000', tornarPublico: async () => true, baixar: async (id) => G.d[id].bytes,
    listarSubpastas: async (id) => G.filhos(id, true), listarConteudoCompleto: async (id) => ({ imagens: G.filhos(id, false).filter((x) => /^image\//.test(x.mimeType)), subpastas: G.filhos(id, true) }) });
  process.env[EMP + '_DRIVE_SCRIPT_URL'] = 'url' in o ? o.url : URLS; process.env[EMP + '_DRIVE_SCRIPT_CHAVE'] = o.chave || SENHA;
  const roda = appsScript(G, o.senhaDoScript || SENHA);
  globalThis.fetch = async (u, op) => { chamadas.push([u, op.body]); if (o.falha && o.falha(JSON.parse(op.body), chamadas)) return { status: 500, text: async () => '<html>erro</html>' }; return { status: 200, text: async () => roda(op.body) }; };
  const mod = require(path.join(dir, 'index.js'));
  const pedir = async (method, rota, corpo, token = 't') => { let st, cab, b; await mod.routes(async () => corpo)({ method, headers: { 'x-session-token': token } }, { writeHead: (c, h) => { st = c; cab = h; }, end: (x) => { b = x; } }, new URL('http://x/' + pasta + '/api/' + rota)); let j = null; try { j = JSON.parse(b); } catch { /* imagem */ } return { st, j, b, cab }; };
  return { G, pedir, chamadas };
}
const JPG = (t) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('foto ' + t + ' .')]).toString('base64');

(async () => {
  const real = globalThis.fetch;
  assert.deepStrictEqual(P.posicoes([{ id: 'a', name: 'K10G-02.jpg' }, { id: 'b', name: '1.png' }, { id: 'c', name: 'capa.png' }, { id: 'd', name: '12.jpg' }, { id: 'e', name: '2.jpg' }]).map((x) => [x.i, x.id]), [[1, 'b'], [2, 'e'], [3, 'a'], [4, 'c'], [12, 'd']], '[IMAGENS-PASTINHA] posições');
  for (const [pasta, EMP] of [['amb-drive-imagens', 'AMBIMG'], ['good-drive-imagens', 'GOODIMG']]) {
    const T = (t) => '[IMAGENS-PASTINHA] ' + pasta + ': ' + t;
    let m = montar(pasta, EMP), r;
    for (const [me, ro] of [['GET', 'pastinha?sku=K10G'], ['GET', 'pastinha-foto?sku=K10G&id=x'], ['POST', 'pastinha-comecar'], ['POST', 'pastinha-foto'], ['POST', 'pastinha-terminar']]) assert.strictEqual((await m.pedir(me, ro, {}, 'z')).st, 401, T(ro + ' sem login'));
    r = await m.pedir('GET', 'pastinha?sku=K10G'); assert.ok(r.j.existe === false && r.j.podeGravar === true, T(JSON.stringify(r.j)));

    /* cria a pasta com o nome do SKU e sobe 1.jpg, 2.jpg … */
    const salvar = async (sku, n, tag) => { const c = await m.pedir('POST', 'pastinha-comecar', { sku }); const novas = []; for (let i = 1; i <= n; i++) { const f = await m.pedir('POST', 'pastinha-foto', { pastaId: c.j.pastaId, i, dados: JPG(tag + i) }); if (!f.j.ok) return f; novas.push(f.j.id); } return m.pedir('POST', 'pastinha-terminar', { pastaId: c.j.pastaId, novas }); };
    r = await salvar('K10G', 12, 'a'); assert.deepStrictEqual(r.j, { ok: true, antigas: 0 }, T(JSON.stringify(r.j)));
    assert.strictEqual(m.G.travas, 3, T('12 fotos: esperam a vez só a pasta, a 1ª foto (cria a espera) e o fim — ' + m.G.travas));
    const pastas = m.G.filhos('mae0000000000', true); assert.deepStrictEqual(pastas.map((x) => x.name), ['K10G'], T('uma pasta só'));
    const nomes = () => m.G.filhos(pastas[0].id, false).map((x) => x.name);
    assert.deepStrictEqual(nomes(), Array.from({ length: 12 }, (_, i) => (i + 1) + '.jpg'), T('os nomes'));
    assert.ok(!JSON.stringify(r.j).includes(SENHA) && m.chamadas.every(([u]) => u === URLS), T('a senha não volta pra tela'));

    /* de novo, com menos fotos: as antigas vão pra lixeira; o que não é imagem fica */
    m.G.novo({ name: 'ficha.pdf', mimeType: 'application/pdf', pai: pastas[0].id });
    r = await salvar('k10g', 3, 'b'); assert.deepStrictEqual(r.j, { ok: true, antigas: 12 }, T(JSON.stringify(r.j)));
    assert.deepStrictEqual(nomes(), ['ficha.pdf', '1.jpg', '2.jpg', '3.jpg'], T('trocou'));

    /* puxar de volta */
    r = await m.pedir('GET', 'pastinha?sku=k10g'); assert.deepStrictEqual([r.j.sku, r.j.total, r.j.fotos.map((x) => x.i)], ['K10G', 3, [1, 2, 3]], T(JSON.stringify(r.j)));
    const f = await m.pedir('GET', 'pastinha-foto?sku=K10G&id=' + r.j.fotos[1].id); assert.ok(f.st === 200 && f.cab['Content-Type'] === 'image/jpeg' && f.b.toString('latin1').includes('foto b2'), T('os bytes'));
    assert.strictEqual((await m.pedir('GET', 'pastinha-foto?sku=K10G&id=seg000000000')).st, 404, T('o id não abre arquivo de fora da pasta do SKU'));

    /* falhou no meio: as antigas continuam */
    const G = m.G; m = montar(pasta, EMP, { G, falha: (b, c) => b.acao === 'foto' && c.length > 2 });
    r = await salvar('K10G', 3, 'c'); assert.ok(r.st === 502 && /não respondeu como devia/.test(r.j.erro) && JSON.stringify(nomes()) === '["ficha.pdf","1.jpg","2.jpg","3.jpg"]', T('envio que caiu não deixa foto na pasta — ' + JSON.stringify([r.j, nomes()])));
    m = montar(pasta, EMP, { G }); const id = G.filhos('mae0000000000', true)[0].id;
    r = await m.pedir('POST', 'pastinha-terminar', { pastaId: id, novas: ['idinventado0'] }); assert.ok(r.j.erro && nomes().length === 4, T(JSON.stringify(r.j)));
    r = await m.pedir('POST', 'pastinha-terminar', { pastaId: id, novas: ['seg000000000'] }); assert.ok(/antigas foram mantidas/.test(r.j.erro) && G.d.seg000000000.pai === 'fora00000000' && nomes().length === 4, T('só entra foto que passou pela espera — ' + JSON.stringify(r.j)));
    G.falhar.mover = '3.jpg'; r = await salvar('K10G', 3, 'd'); G.falhar.mover = null; assert.ok(/antigas foram mantidas/.test(r.j.erro) && JSON.stringify(nomes()) === '["ficha.pdf","1.jpg","2.jpg","3.jpg"]', T('falhou ao mover: volta tudo — ' + JSON.stringify(nomes())));
    const fila = Object.values(G.d).find((x) => /enviando/.test(x.name)); assert.ok(fila.pai === 'raiz' && G.filhos(fila.id, false).length > 0, T('a espera fica fora das imagens'));
    for (const x of G.filhos(fila.id, false)) x.criado = Date.now() - 2 * 864e5;
    r = await salvar('K10G', 2, 'e'); assert.ok(r.j.ok && r.j.antigas === 3 && JSON.stringify(nomes()) === '["ficha.pdf","1.jpg","2.jpg"]' && !G.filhos(fila.id, false).length, T('e limpa a sobra — ' + JSON.stringify([r.j, nomes()])));

    /* a foto antiga é da conta de outra pessoa: sai pra espera; se nem isso der, a pasta fica como estava */
    G.filhos(id, false).find((x) => x.name === '2.jpg').dono = 'colega'; r = await salvar('K10G', 1, 'f'); assert.ok(r.j.ok && r.j.antigas === 2 && JSON.stringify(nomes()) === '["ficha.pdf","1.jpg"]', T('antiga de outra conta sai — ' + JSON.stringify([r.j, nomes()])));
    for (const x of G.filhos(fila.id, false)) x.criado = Date.now() - 2 * 864e5; r = await salvar('K10G', 2, 'g'); assert.ok(r.j.ok, T('a de outra conta parada na espera não atrapalha — ' + JSON.stringify(r.j)));
    G.filhos(id, false).find((x) => x.name === '2.jpg').dono = 'preso'; const eram = G.filhos(id, false).map((x) => x.id); r = await salvar('K10G', 3, 'h');
    assert.ok(/outra conta/.test(r.j.erro) && JSON.stringify(G.filhos(id, false).map((x) => x.id)) === JSON.stringify(eram), T('não deu pra tirar: volta tudo — ' + JSON.stringify([r.j, nomes()])));

    /* fora da pasta-mãe não grava nem apaga; pedido ruim nem chega no Google */
    r = await m.pedir('POST', 'pastinha-foto', { pastaId: 'fora00000000', i: 1, dados: JPG('x') }); assert.ok(/não é das imagens/.test(r.j.erro), T(JSON.stringify(r.j)));
    r = await m.pedir('POST', 'pastinha-terminar', { pastaId: 'fora00000000', novas: ['seg000000000'] }); assert.ok(/não é das imagens/.test(r.j.erro) && !G.d.seg000000000.lixo, T('não apaga fora'));
    const antes = m.chamadas.length;
    for (const [ro, b] of [['comecar', { sku: 'a/b' }], ['comecar', { sku: "a'b" }], ['comecar', {}], ['foto', { pastaId: id, i: 13, dados: JPG('x') }], ['foto', { pastaId: id, i: 1, dados: 'PHN2Zz4=' }], ['foto', { pastaId: '../x', i: 1, dados: JPG('x') }], ['terminar', { pastaId: id, novas: [] }]]) assert.strictEqual((await m.pedir('POST', 'pastinha-' + ro, b)).st, 400, T(ro + ' ' + JSON.stringify(b)));
    assert.strictEqual(m.chamadas.length, antes, T('nada foi pro Google'));

    /* sem autorizar, senha errada, endereço que não é do Google, duas pastas iguais */
    for (const o of [{ url: '' }, { url: 'https://golpe.com/exec' }, { chave: 'curta' }]) { m = montar(pasta, EMP, o); assert.ok((await m.pedir('GET', 'pastinha?sku=K1')).j.podeGravar === false, T('não pode gravar')); r = await m.pedir('POST', 'pastinha-comecar', { sku: 'K1' }); assert.ok(r.st === 409 && r.j.erro === 'falta-autorizar' && !m.chamadas.length, T(JSON.stringify([o, r.j]))); }
    m = montar(pasta, EMP, { senhaDoScript: 'outra-senha-comprida-999' }); r = await m.pedir('POST', 'pastinha-comecar', { sku: 'K1' }); assert.ok(/senha errada/.test(r.j.erro) && !m.G.filhos('mae0000000000', true).length, T(JSON.stringify(r.j)));
    m = montar(pasta, EMP, { senhaDoScript: 'TROQUE-POR-UMA-SENHA-COMPRIDA', chave: 'TROQUE-POR-UMA-SENHA-COMPRIDA' }); r = await m.pedir('POST', 'pastinha-comecar', { sku: 'K1' }); assert.ok(/troque a senha/.test(r.j.erro), T('a senha de exemplo não vale'));
    /* ligar pela tela: só o admin, só com o script respondendo, e vale depois do reinício, sem env */
    { const disco = fs.mkdtempSync(path.join(require('os').tmpdir(), 'liga-')), nova = 'f'.repeat(48);
      m = montar(pasta, EMP, { disco, url: '', senhaDoScript: nova });
      assert.strictEqual((await m.pedir('POST', 'pastinha-ligar', { url: URLS, chave: nova }, 'z')).st, 401); assert.strictEqual((await m.pedir('POST', 'pastinha-ligar', { url: URLS, chave: nova }, 'f')).st, 403, T('funcionário não liga'));
      for (const b of [{ url: 'https://golpe.com/exec', chave: nova }, { url: URLS, chave: 'x' }, {}]) assert.strictEqual((await m.pedir('POST', 'pastinha-ligar', b)).st, 400, T('ligar ' + JSON.stringify(b)));
      assert.strictEqual(m.chamadas.length, 0);
      r = await m.pedir('POST', 'pastinha-ligar', { url: URLS, chave: 'e'.repeat(48) }); assert.ok(/senha errada/.test(r.j.erro) && !fs.existsSync(path.join(disco, 'drive-script.json')), T('não ligou: nada guardado'));
      r = await m.pedir('POST', 'pastinha-ligar', { url: URLS, chave: nova }); assert.deepStrictEqual(r.j, { ok: true, pasta: 'API IMAGENS' }, T(JSON.stringify(r.j)));
      assert.ok(!m.G.filhos('mae0000000000', true).length && (fs.statSync(path.join(disco, 'drive-script.json')).mode & 0o77) === 0, T('o teste não deixa pasta; o arquivo é só do serviço'));
      m = montar(pasta, EMP, { disco, url: '', senhaDoScript: nova }); assert.ok((await m.pedir('GET', 'pastinha?sku=K1')).j.podeGravar && (await m.pedir('POST', 'pastinha-comecar', { sku: 'K1' })).j.ok, T('vale depois do reinício')); }
    m = montar(pasta, EMP); for (let i = 0; i < 2; i++) m.G.novo({ name: 'K1', pasta: true, pai: 'mae0000000000' }); r = await m.pedir('POST', 'pastinha-comecar', { sku: 'K1' }); assert.ok(/há 2 pastas/.test(r.j.erro), T(JSON.stringify(r.j)));
  }
  /* a peça sozinha também barra quem não é admin, sem depender do módulo que a chama */
  { let st; await P.criar({ drive: { pastaMae: () => 'mae0000000000' }, rotulo: 'x', arquivo: '/nao/existe', script: () => ({}), buscar: async () => { throw new Error('foi pro Google'); } }).rota({ metodo: 'POST', sub: 'pastinha-ligar', query: new URLSearchParams(), lerCorpo: async () => ({ url: URLS, chave: SENHA }), quem: 'f', perfil: 'funcionario', json: (r, c) => { st = c; }, res: null }); assert.strictEqual(st, 403, '[IMAGENS-PASTINHA] só o admin liga'); }
  globalThis.fetch = real;
  console.log('[IMAGENS-PASTINHA] ok — cria a pasta do SKU, 1 a 12, troca as antigas só no fim, puxa de volta e não sai da pasta-mãe, nas duas empresas');
  process.exit(0);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
