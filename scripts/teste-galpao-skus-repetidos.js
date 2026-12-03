'use strict';
/* scripts/teste-galpao-skus-repetidos.js — O MESMO SKU (OU EAN) NAS DUAS EMPRESAS DO GALPÃO (02/12/2026)

   O dono: "eu só preciso da sua ajuda pra checar se tem SKU igual. se tiver, precisava já saber quais e de repente vejo de
   alterar o SKU da GOOD". Confere:
     A. a comparação (lib/checkout/rotas-galpao-skus-repetidos › comparar): SKU igual (sem diferença de caixa/espaço),
        com o EAN igual ou não; EAN igual com SKU diferente; produto sem EAN ("sku:…"); kit marcado; o resto fica de fora;
     B. a planilha: BOM, ; e o nome de cada empresa no cabeçalho, célula que viraria fórmula neutralizada;
     C. a rota: só GET, sessão, só admin, sem vizinha / catálogo dela fora / índice vazio ou ilegível = erro DITO (nunca
        "nenhum repetido"), a resposta e a planilha — com os catálogos de verdade (rotas-catalogo se apresenta à vizinha);
     D. a montagem (rotas-operacao: antes da aprovação, que responde 404 a todo /galpao-aprovar-…; a mesma regra de admin)
        e a tela (✅ Aprovar contagem: o botão chama a rota e a planilha é a mesma rota com formato=csv). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const RS = require('../lib/checkout/rotas-galpao-skus-repetidos');
const V = require('../lib/checkout/galpao-vizinha');
const CAT = require('../lib/checkout/rotas-catalogo');

(async () => {
  /* ═══ A — a comparação ═══ */
  const gira = {
    '7890000000011': { id: 1, sku: 'IGUAL-1', nome: 'Lixa igual' },                    /* mesmo SKU e mesmo EAN na GOOD */
    '7890000000028': { id: 2, sku: 'igual-2 ', nome: 'Disco (Girassol)' },             /* mesmo SKU (caixa/espaço), EAN diferente */
    '7890000000035': { id: 3, sku: 'GIRA-3', nome: 'Cola' },                           /* o EAN é de outro SKU na GOOD */
    'sku:SEM-EAN': { id: 4, sku: 'SEM-EAN', nome: 'Parafuso' },                        /* sem EAN nos dois */
    '7890000000059': { id: 5, sku: 'SO-GIRA', nome: 'Só na Girassol' },
    'sku:KIT-1': { id: 6, sku: 'KIT-1', nome: 'Kit', kit: true },
    'lixo': null, 'sem-sku': { id: 9, nome: 'sem código' },
  };
  const good = {
    '7890000000011': { id: 91, sku: 'IGUAL-1', nome: 'Lixa igual (GOOD)' },
    '7890000000042': { id: 92, sku: 'IGUAL-2', nome: 'Disco (GOOD)' },
    '7890000000035': { id: 93, sku: 'GOOD-3', nome: 'Cola da GOOD' },
    'sku:SEM-EAN': { id: 94, sku: 'sem-ean', nome: 'Parafuso (GOOD)' },
    '7890000000066': { id: 95, sku: 'SO-GOOD', nome: 'Só na GOOD' },
    'sku:KIT-1': { id: 96, sku: 'KIT-1', nome: 'Kit (GOOD)' },
  };
  const r = RS.comparar(gira, good);
  assert.deepStrictEqual(r.skus.map((s) => [s.sku, s.la.sku, s.mesmo_ean]), [['IGUAL-1', 'IGUAL-1', true], ['igual-2', 'IGUAL-2', false], ['KIT-1', 'KIT-1', false], ['SEM-EAN', 'sem-ean', false]],
    'o SKU igual nas duas (sem diferença de maiúscula e espaço), dizendo se o EAN também é o mesmo');
  assert.deepStrictEqual(r.skus[1].aqui, { sku: 'igual-2', nome: 'Disco (Girassol)', eans: ['7890000000028'], kit: false }, 'cada lado com o nome e o EAN dele');
  assert.deepStrictEqual([r.skus[2].aqui.kit, r.skus[2].la.kit], [true, false], 'o kit vem marcado do lado que é kit');
  assert.deepStrictEqual(r.eans.map((e) => [e.ean, e.aqui.sku, e.la.sku]), [['7890000000035', 'GIRA-3', 'GOOD-3']], 'o EAN igual com SKU diferente (o mesmo SKU com o mesmo EAN já está na lista de cima)');
  assert.deepStrictEqual([r.total_aqui, r.total_la], [6, 6], 'quantos produtos (por SKU) cada catálogo tem');
  assert.deepStrictEqual(RS.comparar(gira, {}), { skus: [], eans: [], total_aqui: 6, total_la: 0 }, 'catálogo vazio: nada repete (e a rota não deixa isso passar como resposta)');
  assert.deepStrictEqual(RS.comparar(null, undefined), { skus: [], eans: [], total_aqui: 0, total_la: 0 });

  /* ═══ B — a planilha ═══ */
  const planilha = RS.csv(RS.comparar(Object.assign({}, gira, { '7890000000073': { sku: 'FORM', nome: '=HYPERLINK("x")' } }), Object.assign({}, good, { 'sku:FORM': { sku: 'FORM', nome: 'a;b' } })), 'Girassol', 'GOOD');
  const lin = planilha.split('\r\n');
  assert.ok(planilha.startsWith('﻿') && lin[0] === '﻿tipo;código repetido;SKU Girassol;nome Girassol;EAN Girassol;SKU GOOD;nome GOOD;EAN GOOD;obs', 'BOM, ; e o nome das duas empresas no cabeçalho');
  assert.ok(lin.includes('SKU igual;IGUAL-1;IGUAL-1;Lixa igual;7890000000011;IGUAL-1;Lixa igual (GOOD);7890000000011;mesmo EAN'), 'a linha do SKU igual');
  assert.ok(lin.includes('SKU igual;KIT-1;KIT-1;Kit;;KIT-1;Kit (GOOD);;EAN diferente, kit na Girassol'), 'o kit dito na observação');
  assert.ok(lin.includes('EAN igual, SKU diferente;7890000000035;GIRA-3;Cola;7890000000035;GOOD-3;Cola da GOOD;7890000000035;'), 'a linha do EAN igual');
  assert.ok(lin.includes('SKU igual;FORM;FORM;"\'=HYPERLINK(""x"")";7890000000073;FORM;"a;b";;EAN diferente'), 'a célula que viraria fórmula começa com apóstrofo; ; e aspas vão entre aspas');

  /* ═══ C — a rota, com os catálogos de verdade se apresentando à vizinha ═══ */
  const json = (res, st, obj) => { res.st = st; res.obj = obj; };
  V._limpar();
  const montarCatalogo = (empresa, indice, fim) => CAT.criar({
    empresa, json, blingGet: async () => ({ ok: false }), ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => indice(), salvarNoIndiceEan: () => {},
    getPossiveisGtins: () => [], produtoDetalhe: async () => null, primeiraImagem: () => '', locCache: () => ({}), localizacaoDeProduto: () => '',
    indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({ fim }) });
  let idxGira = () => gira, idxGood = () => good;
  montarCatalogo('girassol', () => idxGira(), '2026-12-01T10:00:00.000Z');
  montarCatalogo('good', () => idxGood(), '2026-12-02T09:30:00.000Z');
  assert.strictEqual(typeof V.de('girassol').catalogo.indice, 'function', 'o catálogo da GOOD se apresenta com o índice');
  assert.deepStrictEqual([V.de('girassol').catalogo.indice(), V.de('girassol').catalogo.indiceEm(), V.de('good').catalogo.indiceEm()], [good, '2026-12-02T09:30:00.000Z', '2026-12-01T10:00:00.000Z'], 'o índice dela e quando foi indexado');

  let viz = () => V.de('girassol');
  const ctx = { prefixo: '/girassol-backup-offline', json, validarSessao: (c) => (c === 'adm' ? { nome: 'Diego' } : c === 'est' ? { nome: 'Ygor' } : null),
    souAdmin: (n) => n === 'Diego', lerIndiceEan: () => idxGira(), getIdxStatus: () => ({ fim: '2026-12-01T10:00:00.000Z' }), vizinha: () => viz(), nome: 'Girassol' };
  for (const n of ['prefixo', 'json', 'validarSessao', 'souAdmin', 'lerIndiceEan', 'vizinha', 'nome']) {
    const c = Object.assign({}, ctx); delete c[n];
    assert.throws(() => RS.criar(c), new RegExp('falta ' + n), 'sem ' + n + ' não monta');
  }
  const h = RS.criar(ctx);
  const pedir = async (caminho, cookie, metodo) => {
    const res = { writeHead(st, hd) { this.st = st; this.hd = hd; }, end(b) { this.corpo = b; } };
    const pegou = await h({ headers: cookie ? { cookie } : {} }, res, new URL('http://x' + caminho), metodo || 'GET');
    return Object.assign(res, { pegou });
  };
  const P = '/girassol-backup-offline/galpao-aprovar-skus-repetidos';
  for (const outro of ['/girassol-backup-offline/galpao-aprovar-lista', '/girassol-backup-offline/galpao-aprovar-skus-repetidosx', '/good-checkout-offline/galpao-aprovar-skus-repetidos']) {
    assert.strictEqual((await pedir(outro, 'adm')).pegou, false, outro + ': não é desta rota');
  }
  let x = await pedir(P, 'adm', 'POST');
  assert.deepStrictEqual([x.pegou, x.st], [true, 405], 'só GET');
  x = await pedir(P, null);
  assert.deepStrictEqual([x.st, x.obj.erro], [401, 'precisa estar logado']);
  x = await pedir(P, 'est');
  assert.deepStrictEqual([x.st, x.obj], [403, { ok: false, erro: 'só o admin confere os catálogos' }], 'o estoquista não vê');

  x = await pedir(P, 'adm');
  assert.strictEqual(x.st, 200);
  assert.deepStrictEqual([x.obj.ok, x.obj.empresa, x.obj.vizinha], [true, { nome: 'Girassol', produtos: 6, indice_em: '2026-12-01T10:00:00.000Z' }, { nome: 'GOOD', produtos: 6, indice_em: '2026-12-02T09:30:00.000Z' }], 'as duas empresas, quantos produtos e de quando é cada índice');
  assert.deepStrictEqual([x.obj.skus.map((s) => s.sku), x.obj.eans.map((e) => e.ean)], [['IGUAL-1', 'igual-2', 'KIT-1', 'SEM-EAN'], ['7890000000035']], 'as duas listas');
  x = await pedir(P + '?formato=csv', 'adm');
  assert.deepStrictEqual([x.st, x.hd['Content-Type'], x.hd['Content-Disposition'], x.hd['Cache-Control']], [200, 'text/csv; charset=utf-8', 'attachment; filename="skus-repetidos-Girassol-GOOD.csv"', 'no-store'], 'a planilha baixa');
  assert.strictEqual(x.corpo, RS.csv(RS.comparar(gira, good), 'Girassol', 'GOOD'), 'a planilha é a mesma conta da tela');

  /* o que NÃO é "nenhum repetido": sempre o erro dito */
  idxGood = () => ({});
  x = await pedir(P, 'adm');
  assert.deepStrictEqual(x.obj, { ok: false, erro: 'o índice do catálogo da GOOD está vazio — rode a indexação do catálogo dela antes (sem ele não dá pra dizer o que repete)' }, 'índice da vizinha vazio');
  x = await pedir(P + '?formato=csv', 'adm');
  assert.deepStrictEqual([x.st, x.obj && x.obj.ok, x.corpo], [200, false, undefined], 'nem a planilha sai vazia');
  idxGood = () => good; idxGira = () => ({});
  assert.strictEqual((await pedir(P, 'adm')).obj.erro, 'o índice do catálogo da Girassol está vazio — rode a indexação do catálogo dela antes (sem ele não dá pra dizer o que repete)', 'índice desta empresa vazio');
  idxGira = () => { throw new Error('arquivo ilegível'); };
  assert.deepStrictEqual((await pedir(P, 'adm')).obj, { ok: false, erro: 'não consegui ler o índice do catálogo da Girassol: arquivo ilegível' });
  idxGira = () => gira; idxGood = () => { throw new Error('disco'); };
  assert.deepStrictEqual((await pedir(P, 'adm')).obj, { ok: false, erro: 'não consegui ler o índice do catálogo da GOOD: disco' });
  idxGood = () => good;
  viz = () => ({ id: 'good', nome: 'GOOD', local: null, catalogo: { buscar: () => null } });
  assert.deepStrictEqual((await pedir(P, 'adm')).obj, { ok: false, erro: 'o catálogo da GOOD não está carregado neste servidor — tente de novo em instantes' }, 'catálogo antigo, sem o índice');
  viz = () => ({ id: 'good', nome: 'GOOD', local: null, catalogo: null });
  assert.strictEqual((await pedir(P, 'adm')).obj.erro, 'o catálogo da GOOD não está carregado neste servidor — tente de novo em instantes');
  viz = () => null;
  assert.deepStrictEqual((await pedir(P, 'adm')).obj, { ok: false, erro: 'a Girassol não divide o galpão com outra empresa — não tem com quem comparar' });
  viz = () => { throw new Error('ficha'); };
  assert.strictEqual((await pedir(P, 'adm')).obj.ok, false, 'a ficha que falha é "sem vizinha", nunca um estouro');
  V._limpar();

  /* ═══ D — a montagem e a tela ═══ */
  const ro = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(ro.includes('    if (await _rotasGalpaoSkusRepetidos(req, res, urlObj, method)) return true;\n    if (await _rotasGalpaoAprovar(req, res, urlObj, method)) return true;\n'),
    'a rota vem ANTES da aprovação (ela responde 404 a todo /galpao-aprovar-… que não é dela)');
  { const ka = require.resolve('../lib/checkout/rotas-galpao-skus-repetidos'), salvo = require.cache[ka];
    const recebeu = [];
    require.cache[ka] = { id: ka, filename: ka, loaded: true, exports: { criar: (cfg) => { recebeu.push(cfg); return async () => false; } } };
    delete require.cache[require.resolve('../lib/checkout/rotas-operacao')];
    const { criar, PECAS } = require('../lib/checkout/rotas-operacao');
    const Pc = {}; for (const n of PECAS) Pc[n] = () => {};
    Object.assign(Pc, { tag: 'T', marca: {}, PAUSA_MS: 7, CACHE_DIR: '/tmp/x', locCache: {}, MANIFEST_FILE: '/tmp/m', CONFERIDOS_FILE: '/tmp/c', statusValores: {}, statusDetalhes: {}, statusMlSync: {},
      ehAdmin: (n) => n === 'Diego', lerAdmins: () => ['diego'] });
    try { for (const emp of ['girassol', 'amb', 'good']) criar(emp, Pc); }
    finally { require.cache[ka] = salvo; delete require.cache[require.resolve('../lib/checkout/rotas-operacao')]; }
    assert.deepStrictEqual(recebeu.map((c) => [c.prefixo, c.nome, c.lerIndiceEan === Pc.lerIndiceEan, c.getIdxStatus === Pc.getIdxStatus, c.souAdmin('Diego'), c.souAdmin('Ygor'), c.vizinha() && c.vizinha().nome]),
      [['/girassol-backup-offline', 'Girassol', true, true, true, false, 'GOOD'], ['/good-checkout-offline', 'GOOD', true, true, true, false, 'Girassol']],
      'montada pra Girassol e GOOD (a AMB está com o WMS desligado), com o índice dela, a regra de admin da aprovação e a vizinha da ficha');
  }
  const tela = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/galpao-aprovar.html'), 'utf8');
  assert.ok(tela.includes('<button id="btRepetidos">Conferir os catálogos</button>') && tela.includes("$('btRepetidos').addEventListener('click', conferirRepetidos);"), 'o botão');
  assert.ok(tela.includes("const j = await api('/galpao-aprovar-skus-repetidos');") && tela.includes("$('lkRepetidos').href = MOD + '/galpao-aprovar-skus-repetidos?formato=csv';"), 'a tela e a planilha pela mesma rota');
  console.log('ok — SKU/EAN repetido nas duas empresas do galpão: a comparação, a planilha, a rota (admin, erros ditos, catálogos de verdade) e a montagem/tela');
})().catch((e) => { console.error(e); process.exit(1); });
