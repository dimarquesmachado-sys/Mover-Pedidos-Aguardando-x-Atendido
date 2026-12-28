/* 27/12/2026 — o login da tela de Imagens que sobrevive ao deploy e os pedidos salvos (o dono: "entre primeiro na tela de Imagens … já logamos"; "tem como salvar
   uns prompt e a gte acessar depois?"). Pelas rotas de produção das duas empresas, em disco de verdade. Marcador estável [IMAGENS-LOGIN]. */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..');
const S = require('../lib/drive-imagens-sessoes');

function subir(pasta, EMP, disco, usuarios) {
  process.env[EMP + '_TOKEN_FILE'] = path.join(disco, 'bling-tokens.json'); process.env[EMP + '_USUARIOS'] = usuarios;
  for (const k of Object.keys(require.cache)) if (k.includes(path.join(raiz, pasta) + path.sep)) delete require.cache[k];
  const mod = require(path.join(raiz, pasta, 'index.js'));
  return async (method, rota, corpo, token) => { let st, b; await mod.routes(async () => corpo || {})({ method, headers: { 'x-session-token': token || '' }, socket: { remoteAddress: '1.1.1.1' } }, { writeHead: (c) => { st = c; }, end: (x) => { b = x; } }, new URL('http://x/' + pasta + rota)); return { st, j: JSON.parse(b) }; };
}
(async () => {
  for (const [pasta, EMP] of [['amb-drive-imagens', 'AMBIMG'], ['good-drive-imagens', 'GOODIMG']]) {
    const T = (t) => '[IMAGENS-LOGIN] ' + pasta + ': ' + t, disco = fs.mkdtempSync(path.join(os.tmpdir(), 'img-')), U = 'Diego:segredo1,Ana:segredo2';
    let p = subir(pasta, EMP, disco, U);
    assert.strictEqual((await p('POST', '/login', { usuario: 'diego', senha: 'errada' })).st, 401);
    const { token, perfil } = (await p('POST', '/login', { usuario: 'diego', senha: 'segredo1' })).j, ana = (await p('POST', '/login', { usuario: 'ana', senha: 'segredo2' })).j.token;
    assert.strictEqual(perfil, 'admin');
    const arq = path.join(disco, 'sessoes.json'), txt = fs.readFileSync(arq, 'utf8');
    assert.ok(!txt.includes(token) && !txt.includes('segredo') && (fs.statSync(arq).mode & 0o77) === 0, T('nem o código nem a senha no disco'));
    const dentro = async (t) => (await p('GET', '/api/pedidos', null, t)).st;
    p = subir(pasta, EMP, disco, U); assert.deepStrictEqual([await dentro(token), await dentro(ana), await dentro('x'), await dentro('')], [200, 200, 401, 401], T('o deploy não derruba'));
    p = subir(pasta, EMP, disco, 'Diego:novasenha'); assert.deepStrictEqual([await dentro(token), await dentro(ana)], [401, 401], T('trocou a senha ou saiu do Render: cai'));
    p = subir(pasta, EMP, disco, U); const t2 = (await p('POST', '/login', { usuario: 'Diego', senha: 'segredo1' })).j.token; await p('POST', '/logout', {}, t2); p = subir(pasta, EMP, disco, U); assert.strictEqual(await dentro(t2), 401, T('saiu, continua fora'));

    const t3 = (await p('POST', '/login', { usuario: 'Diego', senha: 'segredo1' })).j.token, ped = (r, c) => p(c ? 'POST' : 'GET', '/api/' + r, c, t3);
    assert.deepStrictEqual((await ped('pedidos')).j.pedidos, []);
    for (const [nome, texto] of [['Oficina', 'numa oficina'], ['', 'fundo   branco liso'], ['banheiro', 'num banheiro']]) assert.ok((await ped('pedidos-salvar', { nome, texto })).j.ok);
    let l = (await ped('pedidos')).j.pedidos; assert.deepStrictEqual(l.map((x) => x.nome), ['banheiro', 'fundo branco liso', 'Oficina'], T('A a Z'));
    let r = await ped('pedidos-salvar', { nome: 'OFICINA', texto: 'outra oficina' }); assert.ok(r.j.atualizou && r.j.pedidos.length === 3, T('mesmo nome atualiza'));
    for (const c of [{ texto: ' ' }, { texto: 'x'.repeat(200001) }]) assert.strictEqual((await ped('pedidos-salvar', c)).st, 400);
    /* 28/12: editar um já escrito, inclusive o nome, e prompt comprido */
    { const id = r.j.pedidos.find((x) => x.nome === 'banheiro').id, longo = 'linha um\n'.repeat(5000).trim();
      r = await ped('pedidos-salvar', { id, nome: 'Banheiro claro', texto: longo }); assert.ok(r.j.ok && r.j.pedidos.length === 3 && r.j.pedidos.find((x) => x.id === id).texto === longo && r.j.pedidos.find((x) => x.id === id).nome === 'Banheiro claro', T('edita o mesmo, com nome novo e as linhas dele'));
      r = await ped('pedidos-salvar', { id, nome: 'oficina', texto: 'x' }); assert.ok(r.st === 400 && /já existe/.test(r.j.erro) && (await ped('pedidos')).j.pedidos.find((x) => x.nome === 'Oficina').texto === 'outra oficina', T('não engole outro prompt'));
      r = await ped('pedidos-salvar', { id: 'apagado', nome: 'voltou', texto: 'x' }); assert.ok(r.j.ok && r.j.pedidos.length === 4, T('apagado por outra pessoa enquanto editava: não perde')); await ped('pedidos-apagar', { id: r.j.pedidos.find((x) => x.nome === 'voltou').id }); }
    p = subir(pasta, EMP, disco, U); l = (await ped('pedidos')).j.pedidos; assert.strictEqual(l.find((x) => x.nome === 'Oficina').texto, 'outra oficina', T('fica depois do deploy'));
    r = await ped('pedidos-apagar', { id: l[0].id }); assert.ok(r.j.ok && r.j.pedidos.length === 2); assert.strictEqual((await ped('pedidos-apagar', { id: l[0].id })).st, 400);
    fs.writeFileSync(path.join(disco, 'pedidos-fotos.json'), '{quebrado'); r = await ped('pedidos-salvar', { nome: 'n', texto: 't' });
    assert.ok(r.st === 500 && fs.readFileSync(path.join(disco, 'pedidos-fotos.json'), 'utf8') === '{quebrado', T('ilegível: não grava por cima'));
  }
  let agora = 1000; const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ses-')), 's.json'), c = () => S.criar({ arquivo: f, horas: 1, usuarios: () => [{ usuario: 'A', senha: 'b', perfil: 'admin' }], agora: () => agora });
  const viva = c(), t = viva.criarSessao('A'); assert.ok(c().validarSessao(t)); agora += 3600 * 1000 + 1; assert.strictEqual(viva.validarSessao(t), null, '[IMAGENS-LOGIN] vence no processo que segue no ar'); assert.strictEqual(c().validarSessao(t), null, '[IMAGENS-LOGIN] vence');
  console.log('[IMAGENS-LOGIN] ok — o login sobrevive ao deploy sem código nem senha no disco, e os pedidos salvos ficam'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
