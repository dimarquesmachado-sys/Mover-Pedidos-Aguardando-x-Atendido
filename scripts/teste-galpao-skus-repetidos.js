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
  /* Codex #1093 (3ª): dois produtos da mesma empresa com o mesmo EAN (um ficou pela chave do SKU) — cada um entra na
     comparação do EAN, de cada lado; o par do mesmo SKU não (está na lista dos SKUs) */
  const r3 = RS.comparar({ '7890000000011': { id: 1, sku: 'COMUM', nome: 'Comum' }, 'sku:SO-GIRA': { id: 2, sku: 'SO-GIRA', nome: 'Só na Girassol', ean: '7890000000011' } },
    { '7890000000011': { id: 9, sku: 'COMUM', nome: 'Comum (GOOD)' }, 'sku:OUTRO-GOOD': { id: 8, sku: 'OUTRO-GOOD', nome: 'Outro da GOOD', ean: '7890000000011' } });
  assert.deepStrictEqual(r3.eans.map((e) => [e.ean, e.aqui.sku, e.la.sku]),
    [['7890000000011', 'COMUM', 'OUTRO-GOOD'], ['7890000000011', 'SO-GIRA', 'COMUM'], ['7890000000011', 'SO-GIRA', 'OUTRO-GOOD']], 'o caso do Codex: o SO-GIRA contra o COMUM da GOOD aparece (e os outros pares de SKU diferente)');
  assert.deepStrictEqual([r3.skus.map((s) => s.sku), r3.skus[0].mesmo_ean], [['COMUM'], true], 'o COMUM nas duas fica na lista dos SKUs');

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
    indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({ fim, todos_os_skus: completo[empresa] }) });
  const completo = { girassol: true, good: true };
  let idxGira = () => gira, idxGood = () => good;
  montarCatalogo('girassol', () => idxGira(), '2026-12-01T10:00:00.000Z');
  montarCatalogo('good', () => idxGood(), '2026-12-02T09:30:00.000Z');
  assert.strictEqual(typeof V.de('girassol').catalogo.indice, 'function', 'o catálogo da GOOD se apresenta com o índice');
  assert.deepStrictEqual([V.de('girassol').catalogo.indice(), V.de('girassol').catalogo.indiceEm(), V.de('good').catalogo.indiceEm()], [good, '2026-12-02T09:30:00.000Z', '2026-12-01T10:00:00.000Z'], 'o índice dela e quando foi indexado');

  let viz = () => V.de('girassol');
  const ctx = { prefixo: '/girassol-backup-offline', json, validarSessao: (c) => (c === 'adm' ? { nome: 'Diego' } : c === 'est' ? { nome: 'Ygor' } : null),
    souAdmin: (n) => n === 'Diego', lerIndiceEan: () => idxGira(), getIdxStatus: () => ({ fim: '2026-12-01T10:00:00.000Z', todos_os_skus: completo.girassol }), vizinha: () => viz(), nome: 'Girassol' };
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
  assert.deepStrictEqual([x.obj.incompleto, x.obj.aviso], [[], null], 'os dois índices com todo produto: sem aviso');
  /* Codex #1093 — o índice feito antes de a indexação guardar todo produto: a lista vem, com o aviso de quem está velho */
  completo.good = false;
  x = await pedir(P, 'adm');
  assert.deepStrictEqual([x.obj.ok, x.obj.skus.length, x.obj.incompleto, x.obj.aviso], [true, 4, ['GOOD'],
    'o índice do catálogo da GOOD é de antes desta conferência: produto que divide o EAN com outro da mesma empresa pode faltar — rode a indexação do catálogo de novo'], 'o índice velho da vizinha');
  completo.girassol = false;
  x = await pedir(P + '?formato=csv', 'adm');
  assert.ok(x.corpo.split('\r\n')[1] === 'AVISO;;;;;;;;o índice do catálogo da Girassol e da GOOD é de antes desta conferência: produto que divide o EAN com outro da mesma empresa pode faltar — rode a indexação do catálogo de novo', 'a planilha avisa também');
  completo.girassol = true; completo.good = true;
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
  /* ═══ E — Codex #1093: a indexação de produção (recortada do ciclo, com um Bling de mentira) guarda TODO produto ═══
     Dois produtos da MESMA empresa com o mesmo EAN: o EAN fica com o mais novo (o bipe, como sempre) e o outro fica pela
     chave do SKU dele, com o EAN como dado — some da busca, nunca mais; e o status diz que o índice é completo */
  { const src = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'ciclo-empresa.js'), 'utf8');
    const fn = /  async function indexarCatalogoCompleto\(opcoes\) \{[\s\S]*?\n  \}\n/.exec(src);
    assert.ok(fn, 'não achei a indexação do catálogo');
    const rodar = async (paginas, falha, statusAntes, falhaGravar, fonteCaixa) => {   /* (fonteCaixa: o código da caixa por outra fonte — o DUN, quando a API entregar) */
      const m = {}; if (statusAntes) m.st = JSON.stringify(statusAntes);
      const deps = { blingGet: async (u) => { const pg = Number(/pagina=(\d+)/.exec(u)[1]); return falha === pg ? { ok: false, status: 400 } : { ok: true, data: { data: paginas[pg - 1] || [] } }; },
        produtoDetalhe: async () => null, sleep: async () => {}, ENV: 'T', o: { produtos: {} },
        getPossiveisGtins: (p) => [].concat(p.gtin || [], p.gtinEmbalagem || []), primeiraImagem: () => null, localizacaoDeProduto: () => '',
        codigosDaEmbalagem: fonteCaixa || ((p) => require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false }), lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x' } }).codigosDaEmbalagem(p)),
        readJson: (a, pd) => (a in m ? JSON.parse(m[a]) : pd), writeJson: (a, d) => { if (falhaGravar && a === 'idx') return false; m[a] = JSON.stringify(d); return true; },
        EAN_INDEX_FILE: 'idx', EAN_INDEX_STATUS_FILE: 'st', LOC_LOG_FILE: 'loc', require, console: { warn() {}, log() {} } };
      const nomes = Object.keys(deps);
      const f = new Function(...nomes, 'let idxStatus = { rodando: false, todos_os_skus: ' + !!(statusAntes && statusAntes.todos_os_skus) + ' };\n' + fn[0] + '\nreturn { indexar: indexarCatalogoCompleto, st: () => idxStatus };')(...nomes.map((n) => deps[n]));
      await f.indexar({});
      return { idx: m.idx ? JSON.parse(m.idx) : null, st: JSON.parse(m.st), mem: f.st() };
    };
    const pgs = [[{ id: 1, codigo: 'DUPLICADO', nome: 'Primeiro', gtin: '7890000000011' }, { id: 2, codigo: 'OUTRO', nome: 'Segundo', gtin: '7890000000011' },
      { id: 3, codigo: 'DOIS-EAN', nome: 'Dois EAN', gtin: ['7890000000028', '7890000000035'] }, { id: 4, codigo: 'TIRA-UM', nome: 'Tira um', gtin: '7890000000035' }]];
    let r = await rodar(pgs);
    assert.deepStrictEqual(r.idx['7890000000011'].sku, 'OUTRO', 'o EAN fica com o mais novo, como sempre (o bipe não muda)');
    assert.deepStrictEqual(r.idx['sku:DUPLICADO'], { sku: 'DUPLICADO', nome: 'Primeiro', id: 1, kit: false, img: '', ean: '7890000000011' }, 'o de antes fica pela chave do SKU, com o EAN como dado');
    assert.ok(!('sku:DOIS-EAN' in r.idx) && r.idx['7890000000028'].sku === 'DOIS-EAN' && r.idx['7890000000035'].sku === 'TIRA-UM', 'quem ainda tem outro EAN não ganha chave a mais');
    assert.deepStrictEqual([r.st.todos_os_skus, r.mem.todos_os_skus], [true, true], 'a varredura que terminou marca o índice como completo');
    const rc = RS.comparar(r.idx, { 'sku:DUPLICADO': { sku: 'DUPLICADO', nome: 'Da GOOD' } });
    assert.deepStrictEqual([rc.skus.map((s) => s.sku), rc.skus[0].aqui.eans], [['DUPLICADO'], ['7890000000011']], 'o caso do Codex: o SKU repetido aparece, com o EAN dele');
    /* Codex #1093 (2ª): o mesmo código no gtin e no gtinEmbalagem (vem duas vezes) é UMA chave — o produto deslocado não some */
    r = await rodar([[{ id: 1, codigo: 'DUPLICADO', nome: 'Primeiro', gtin: ['7890000000011', '7890000000011'] }, { id: 2, codigo: 'OUTRO', nome: 'Segundo', gtin: '7890000000011' }]]);
    assert.deepStrictEqual([r.idx['7890000000011'].sku, !!r.idx['sku:DUPLICADO']], ['OUTRO', true], 'o código repetido no mesmo produto conta uma vez só');
    /* Codex #1093 (4ª): o produto com DOIS EANs que perde um deles pra outro produto continua ligado a ele (`eans` em cada
       chave dele) — a conferência acha o A da Girassol contra o B da GOOD no código que o B tomou */
    r = await rodar([[{ id: 1, codigo: 'A', nome: 'Com dois', gtin: ['7890000000011', '7890000000028'] }, { id: 2, codigo: 'B', nome: 'Tomou um', gtin: '7890000000011' }]]);
    assert.deepStrictEqual([r.idx['7890000000011'].sku, r.idx['7890000000028'].eans, 'eans' in r.idx['7890000000011'], !!r.idx['sku:A']], ['B', ['7890000000011', '7890000000028'], false, false], 'o A segue com os dois códigos na chave que sobrou (o B, com um só, sem a lista)');
    const r4 = RS.comparar(r.idx, { '7890000000011': { sku: 'B', nome: 'B da GOOD' } });
    assert.deepStrictEqual([r4.eans.map((e) => [e.ean, e.aqui.sku, e.la.sku]), r4.skus.map((s) => s.sku)], [[['7890000000011', 'A', 'B']], ['B']], 'o caso do Codex: o A contra o B da GOOD no 7890000000011');
    /* (4ª): a gravação do índice que falha deixa o de antes — e a marca de completo NÃO vem */
    r = await rodar(pgs, null, { fim: 'x', todos_os_skus: false }, true);
    assert.deepStrictEqual([r.idx, r.st.todos_os_skus, r.mem.todos_os_skus, r.mem.erro], [null, false, false, 'não consegui gravar o índice novo — o de antes continua'], 'não gravou: sem a marca, com o motivo');
    r = await rodar(pgs, 1, { fim: 'x', todos_os_skus: false });
    assert.deepStrictEqual([r.idx, r.st.todos_os_skus], [null, false], 'abortou: o índice de antes fica, e a marca dele também');
    r = await rodar(pgs, 1, { fim: 'x', todos_os_skus: true });
    assert.strictEqual(r.st.todos_os_skus, true, 'abortou depois de um completo: continua completo (o índice em disco é aquele)');
    /* (06/12) o código da 📦 caixa leva a marca `emb` (na separação pela posição, conta a caixa inteira); o mesmo código também
       na peça (cadastro trocado) não: na dúvida, é peça.
       10/12 — o `gtinEmbalagem` da API é o "GTIN/EAN tributário" do Bling (o dono trocou só ele e a API devolveu o novo nele):
       código da PEÇA pro imposto, não da caixa — sem a marca (um bipe dele era a caixa inteira na separação) */
    const CXS = [[{ id: 5, codigo: 'CX', nome: 'Com caixa', gtin: '7890000000066', gtinEmbalagem: '17890000000063' }, { id: 6, codigo: 'IGUAL', nome: 'Igual', gtin: '7890000000073', gtinEmbalagem: '7890000000073' }]];
    r = await rodar(CXS);
    assert.deepStrictEqual(['emb' in r.idx['17890000000063'], 'emb' in r.idx['7890000000066'], r.idx['17890000000063'].sku, 'emb' in r.idx['7890000000073']], [false, false, 'CX', false], 'o tributário é peça');
    /* a marca continua pronta pra fonte do código da caixa (o DUN, quando a API entregar): o que a fonte disser é marcado */
    r = await rodar(CXS, 0, null, false, (p) => new Set(p.codigo === 'CX' ? ['17890000000063'] : []));
    assert.deepStrictEqual([r.idx['17890000000063'].emb, 'emb' in r.idx['7890000000066'], r.idx['17890000000063'].sku, 'emb' in r.idx['7890000000073']], [true, false, 'CX', false], 'com a fonte: a marca'); }
  /* … e a gravação de um produto achado na busca (lib/checkout/produtos › salvarNoIndiceEan) segue a mesma regra: o EAN
     vai pro produto achado, e o que o tinha (sem outra chave) fica pela do SKU dele */
  { let idx = { '7890000000011': { sku: 'VELHO', nome: 'Velho', id: 1, kit: false, img: '', ean: '7890000000011' }, '7890000000028': { sku: 'COM-DOIS', nome: 'Com dois', id: 3, kit: false, img: '', ean: '7890000000028' },
      '7890000000035': { sku: 'COM-DOIS', nome: 'Com dois', id: 3, kit: false, img: '', ean: '7890000000035' } };
    const Pr = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false }),
      lerIndiceEan: () => JSON.parse(JSON.stringify(idx)), writeJson: (a, d) => { idx = d; }, EAN_INDEX_FILE: 'idx' } });
    Pr.salvarNoIndiceEan({ id: 2, codigo: 'NOVO', nome: 'Novo', gtin: '7890000000011' });
    assert.ok(!('eans' in idx['7890000000011']), 'um EAN só: sem a lista');
    assert.deepStrictEqual([idx['7890000000011'].sku, idx['sku:VELHO'] && idx['sku:VELHO'].ean], ['NOVO', '7890000000011'], 'o achado fica com o EAN; o de antes, pela chave do SKU');
    Pr.salvarNoIndiceEan({ id: 4, codigo: 'OUTRO', nome: 'Outro', gtin: '7890000000035' });
    assert.ok(idx['7890000000035'].sku === 'OUTRO' && !('sku:COM-DOIS' in idx), 'quem ainda tem outro EAN não ganha chave a mais');
    /* (4ª): o produto com dois códigos de barras leva os dois em cada chave dele (a regra da indexação completa) */
    Pr.salvarNoIndiceEan({ id: 7, codigo: 'MULTI', nome: 'Multi', gtin: '7890000000042', gtinEmbalagem: '7890000000059' });
    assert.deepStrictEqual([idx['7890000000042'].eans, idx['7890000000059'].eans, idx['7890000000059'].ean], [['7890000000042', '7890000000059'], ['7890000000042', '7890000000059'], '7890000000059']);
    /* (06/12) o código da caixa com a marca `emb`. 10/12 — o `gtinEmbalagem` (o GTIN tributário do Bling) é código da PEÇA: sem a
       marca; e nenhum campo do produto dá, hoje, o código da caixa (o DUN a API não entregou) */
    assert.deepStrictEqual(['emb' in idx['7890000000059'], 'emb' in idx['7890000000042']], [false, false], 'o tributário não é a caixa');
    assert.deepStrictEqual([Pr.codigosDaEmbalagem({ gtin: '7890000000042', gtinEmbalagem: '7890000000059' }).size, Pr.codigosDaEmbalagem({ gtin_embalagem: '17890000000063' }).size,
      Pr.codigosDaEmbalagem({ gtin: '7890000000042', duns: [{ codigo: '17890000000063', quantidade: 10 }] }).size, Pr.codigosDaEmbalagem(null).size], [0, 0, 0, 0], 'nenhum código é da caixa');
    /* Codex #1093 (2ª): o MESMO produto (mesmo id) com o SKU trocado no Bling — o que o dono vai fazer na GOOD — não deixa o velho */
    idx = { '7890000000097': { sku: 'VELHO-SKU', nome: 'Renomear', id: 9, kit: false, img: '', ean: '7890000000097' } };
    Pr.salvarNoIndiceEan({ id: 9, codigo: 'NOVO-SKU', nome: 'Renomear', gtin: '7890000000097' });
    assert.deepStrictEqual([idx['7890000000097'].sku, Object.keys(idx)], ['NOVO-SKU', ['7890000000097']], 'renomeado: só o SKU novo'); }

  console.log('ok — SKU/EAN repetido nas duas empresas do galpão: a comparação, a planilha, a rota (admin, erros ditos, catálogos de verdade) e a montagem/tela');
})().catch((e) => { console.error(e); process.exit(1); });
