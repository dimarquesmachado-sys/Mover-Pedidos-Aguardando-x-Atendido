/* 28/12/2026 — as fotos em DUAS pastas do Drive (o dono, na GOOD: "acho q tão indo pra 2 lugares … acho legal se der pra puxar da antiga sim").
   Os módulos de produção das três empresas; só o Google é falso. Marcador estável [IMAGENS-PASTAS]. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = (t) => '[IMAGENS-PASTAS] ' + t, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pst-')), FP = 'application/vnd.google-apps.folder';
const NOVA = 'novaNOVA0000', ANTIGA = 'antigaANTIGA0', G = { arq: {}, fora: null, leu: [] };
const falso = (n, exp) => { const f = require.resolve(n); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
falso('googleapis', { google: { auth: { GoogleAuth: function () {} }, drive: () => ({ permissions: { create: async () => {} }, files: {
  get: async ({ fileId }) => ({ data: Buffer.from('foto ' + fileId) }),
  list: async ({ q }) => { const pai = /^'([^']+)'/.exec(q)[1]; G.leu.push(pai); if (G.fora === pai || G.ruim === pai) throw new Error('File not found'); return { data: { files: Object.entries(G.arq).filter(([, a]) => a.pai === pai && (!/mimeType/.test(q) || a.mimeType === FP)).map(([id, a]) => ({ id, name: a.name, mimeType: a.mimeType })) } }; } } }) } });
const pasta = (id, name, pai, n) => { G.arq[id] = { name, pai, mimeType: FP }; for (let i = 1; i <= n; i++) G.arq[id + 'f' + i] = { name: i + '.jpg', pai: id, mimeType: 'image/jpeg' }; };
pasta('n1n1n1n1n1', 'SO-NOVA', NOVA, 2); pasta('n2n2n2n2n2', 'NAS-DUAS', NOVA, 3); pasta('n3n3n3n3n3', 'CAIU', NOVA, 0); pasta('n4n4n4n4n4', 'VAZIA', NOVA, 0);
pasta('n5n5n5n5n5', 'CORES', NOVA, 0); pasta('v5v5v5v5v5', 'CORES-AZUL', 'n5n5n5n5n5', 2); pasta('a5a5a5a5a5', 'CORES', ANTIGA, 7);
pasta('a1a1a1a1a1', 'SO-ANTIGA', ANTIGA, 4); pasta('a2a2a2a2a2', 'nas-duas', ANTIGA, 9); pasta('a3a3a3a3a3', 'CAIU', ANTIGA, 5); pasta('a4a4a4a4a4', 'VAZIA', ANTIGA, 0);
const script = []; globalThis.fetch = async (u, op) => { const c = JSON.parse(op.body); script.push(c); return { status: 200, text: async () => JSON.stringify({ ok: true, pastaId: 'criada00000' }) }; };
console.warn = () => {};

(async () => {
  for (const [p, E] of [['amb', 'AMBIMG'], ['good', 'GOODIMG'], ['girassol', 'GIRIMG']]) {
    Object.assign(process.env, { [E + '_GOOGLE_SA_JSON']: JSON.stringify({ client_email: 'r@x' }), [E + '_USUARIOS']: 'Diego:x', [E + '_TOKEN_FILE']: path.join(dir, p, 't.json'), [E + '_DISCO']: path.join(dir, p), [E + '_DRIVE_FOLDER_ID']: NOVA,
      [E + '_DRIVE_FOLDER_ID_ANTIGA']: 'https://drive.google.com/drive/folders/' + ANTIGA + '?ths=true', [E + '_DRIVE_SCRIPT_URL']: 'https://script.google.com/macros/s/A/exec', [E + '_DRIVE_SCRIPT_CHAVE']: 'senha-comprida-de-teste' });
    const nome = p + '-drive-imagens', mod = require('../' + nome), auth = require('../' + nome + '/auth');
    const pede = async (me, rota, corpo) => { const r = {}; await mod.routes(async () => corpo)({ method: me, headers: { 'x-session-token': auth.criarSessao('Diego') } }, { setHeader() {}, writeHead: (st) => { r.st = st; }, end: (b) => { r.b = String(b); } }, new URL('/' + nome + '/api/' + rota, 'http://x')); try { r.j = JSON.parse(r.b); } catch { r.j = {}; } return r; };
    const lista = async () => { const r = (await pede('GET', 'pastas')).j; return [r.pastas.map((x) => [x.sku, x.qtdImagens, !!x.antiga]), r.aviso]; };
    assert.deepStrictEqual(await lista(), [[['CAIU', 5, true], ['CORES', 0, false], ['NAS-DUAS', 3, false], ['SO-ANTIGA', 4, true], ['SO-NOVA', 2, false], ['VAZIA', 0, false]], undefined], T(p + ': cada SKU uma vez, a da principal na frente'));
    /* só os nomes, pra busca de SKU: uma leitura por pasta-mãe, sem abrir cada uma */
    G.leu.length = 0; const nm = (await pede('GET', 'pastas-nomes')).j; assert.deepStrictEqual([nm.pastas.map((x) => x.sku + (x.antiga ? '*' : '')).sort(), G.leu, nm.aviso], [['CAIU', 'CORES', 'NAS-DUAS', 'SO-ANTIGA*', 'SO-NOVA', 'VAZIA'], [NOVA, ANTIGA], undefined], T('os nomes'));
    G.fora = ANTIGA; { const x = (await pede('GET', 'pastas-nomes')).j; assert.ok(x.pastas.length === 5 && /pasta antiga/.test(x.aviso), T('a antiga fora')); } G.fora = NOVA; assert.strictEqual((await pede('GET', 'pastas-nomes')).st, 500); G.fora = null;
    /* puxar pra tela */
    let r = await pede('GET', 'pastinha?sku=so-antiga'); assert.deepStrictEqual([r.j.antiga, r.j.total], [true, 4]); assert.strictEqual((await pede('GET', 'pastinha-foto?sku=SO-ANTIGA&id=a1a1a1a1a1f2')).b, 'foto a1a1a1a1a1f2');
    r = await pede('GET', 'pastinha?sku=NAS-DUAS'); assert.deepStrictEqual([r.j.antiga, r.j.total], [undefined, 3]); assert.strictEqual((await pede('GET', 'pastinha-foto?sku=NAS-DUAS&id=a2a2a2a2a2f1')).st, 404, T('a da antiga não vale quando a principal tem'));
    assert.deepStrictEqual([(await pede('GET', 'pastinha?sku=CAIU')).j.total, (await pede('GET', 'pastinha?sku=NADA')).j.existe], [5, false], T('o envio que caiu não esconde a antiga'));
    /* Codex #2314: a principal só com variações vale na lista E na leitura; a pastinha que não deu pra ler não vira "zero fotos" */
    r = await pede('GET', 'pastinha?sku=CORES'); assert.deepStrictEqual([r.j.antiga, r.j.total], [undefined, 0], T('as variações da principal'));
    G.leu.length = 0; await lista(); assert.ok(!G.leu.includes('a2a2a2a2a2') && !G.leu.includes('a5a5a5a5a5'), T('o que a principal resolve não se lê de novo'));
    for (const [id, sku, daAntiga] of [['a3a3a3a3a3', 'CAIU', true], ['a1a1a1a1a1', 'SO-ANTIGA', true], ['n2n2n2n2n2', 'NAS-DUAS', false]]) { G.ruim = id; const [l, aviso] = await lista(); assert.ok(l.find((x) => x[0] === sku)[2] === daAntiga && aviso.includes(sku), T(JSON.stringify([sku, l, aviso]))); assert.strictEqual((await pede('GET', 'pastinha?sku=' + sku)).st, 502, T(sku + ': não saber não é não ter')); }
    G.ruim = null;
    /* salvar: sempre na principal */
    script.length = 0; r = await pede('POST', 'pastinha-comecar', { sku: 'SO-ANTIGA' }); assert.deepStrictEqual([r.j.pastaId, script.map((c) => [c.acao, c.mae])], ['criada00000', [['pasta', NOVA]]], T(p + ': nasce na principal'));
    r = await pede('POST', 'processar', { items: [{ sku: 'SO-ANTIGA', pastaId: 'a1a1a1a1a1' }] }); assert.strictEqual(r.j.resultados['SO-ANTIGA'].qtd, 4, T('da antiga também vai pro Bling'));
    /* a antiga fora do ar: a lista vem, dizendo; e o SKU que pode estar lá não vira "não tem" */
    G.fora = ANTIGA; const [l, aviso] = await lista(); assert.ok(l.length === 5 && /pasta antiga/.test(aviso), T(JSON.stringify([l, aviso]))); r = await pede('GET', 'pastinha?sku=SO-ANTIGA'); assert.ok(r.st === 502 && /pasta antiga/.test(r.j.erro)); assert.strictEqual((await pede('GET', 'pastinha?sku=SO-NOVA')).j.total, 2);
    G.fora = NOVA; assert.strictEqual((await pede('GET', 'pastas')).st, 500, T('a principal fora do ar é erro')); G.fora = null;
    /* sem a segunda, ou com a mesma nas duas: uma leitura só */
    for (const v of ['', NOVA, 'isto não é pasta']) { process.env[E + '_DRIVE_FOLDER_ID_ANTIGA'] = v; G.leu.length = 0; assert.strictEqual((await lista())[0].length, 5); assert.strictEqual(G.leu.filter((x) => x === NOVA || x === ANTIGA).length, 1, T('antiga = ' + v)); }
  }
  const env = require('../lib/drive-imagens-pastas'), d = { pastaMae: () => NOVA, pastaAntiga: () => ANTIGA, listarSubpastas: async (x) => [{ id: x === NOVA ? 'n' : 'a' }] }; assert.deepStrictEqual([await env.ehDaEmpresa(d, 'n'), await env.ehDaEmpresa(d, 'a'), await env.ehDaEmpresa(d, 'z')], [true, true, false], T('pasta de fora'));
  console.log('[IMAGENS-PASTAS] ok — lê as duas pastas, grava só na principal, e a antiga fora do ar é dita'); process.exit(0);
})().catch((e) => { console.error('FALHOU', e.stack); process.exit(1); });
