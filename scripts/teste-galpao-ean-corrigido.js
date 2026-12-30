'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   O EAN CORRIGIDO NO BLING (30/12/2026) — o dono: "ajustei no bling agora pq o preto o correto ean é 7898680302698. deu algum erro no WMS?"
   O KJDD-E-060 preto e o dourado estavam com o mesmo EAN no Bling. Corrigido o do preto, bipar o dourado no 📍 Mapeamento ainda abria o preto (os guardados do sistema
   diziam que o EAN era dele), e o card do preto mostrava o EAN errado. Aqui: a rota /buscar-produto, o lib/checkout/produtos e a contagem de PRODUÇÃO, com o Bling falso.
   ═══════════════════════════════════════════════════════════════════════════════ */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const DOURADO = '7898680302681', PRETO = '7898680302698';

function montar(opc) {
  const o = opc || {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ean-corrigido-')), IDX = path.join(dir, 'idx.json');
  const readJson = (f, v) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return v; } }, writeJson = (f, x) => fs.writeFileSync(f, JSON.stringify(x));
  const lerIndiceEan = () => readJson(IDX, {});
  const CAT = { 1: { id: 1, codigo: 'L060-GOLD', nome: 'Lustre 060 dourado', gtin: DOURADO, situacao: 'A', formato: 'S' }, 2: { id: 2, codigo: 'L060-PRETO', nome: 'Lustre 060 preto', gtin: DOURADO, situacao: 'A', formato: 'S' } };
  const chamadas = []; let fora = false;
  const blingGet = async (u) => {
    chamadas.push(u);
    if (fora) return { ok: false, status: 503 };
    const det = u.match(/^\/produtos\/(\d+)$/);
    if (det) return CAT[det[1]] ? { ok: true, data: { data: JSON.parse(JSON.stringify(CAT[det[1]])) } } : { ok: false, status: 404 };
    const q = new URLSearchParams(u.split('?')[1] || ''), linha = (p) => ({ id: p.id, codigo: p.codigo });
    if (q.has('codigo')) return { ok: true, data: { data: Object.values(CAT).filter((p) => p.codigo === q.get('codigo')).map(linha) } };
    if (q.has('gtins[]') && !o.semFiltro) return { ok: true, data: { data: Object.values(CAT).filter((p) => p.gtin === q.get('gtins[]')).map(linha) } };
    return { ok: true, data: { data: Object.values(CAT).map(linha) } };
  };
  const P = require('../lib/checkout/produtos').criar({ tag: 'T', base: { blingGet, sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan, writeJson, readJson, EAN_INDEX_FILE: IDX, CACHE_DIR: dir } });
  let saiu = null;
  const h = require('../lib/checkout/rotas-catalogo').criar(Object.assign({}, P, { prefixo: '/x', json: (r, s, c) => { saiu = c; }, blingGet, ehAdmin: () => true, skuEanCache: () => o.cache || {}, lerIndiceEan, locCache: () => ({}),
    indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}), CACHE_DIR: dir }));
  const bipar = async (q, mais) => { saiu = null; chamadas.length = 0; await h({ headers: {} }, {}, { pathname: '/x/buscar-produto', searchParams: new URLSearchParams('q=' + q + (mais || '')) }, 'GET'); return saiu; };
  const E = require('../lib/galpao-estoque').criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  return { h, saiu: () => saiu, dir, CAT, P, E, bipar, chamadas, lerIndiceEan, writeJson, IDX, cair: (v) => { fora = v; } };
}
const sku = (r) => (r && r.produto ? r.produto.sku : (r && r.erro) || null);

(async () => {
  /* 1. o caso do dono, pelos dois guardados: o índice (o último bipado foi o preto) e o cache de EAN dos pedidos */
  for (const [nome, cache] of [['só o índice', {}], ['o cache dos pedidos, com os dois', { 'L060-PRETO': DOURADO, 'L060-GOLD': DOURADO }], ['o cache dos pedidos, só o preto', { 'L060-PRETO': DOURADO }]]) {
    const g = montar({ cache });
    await g.bipar('L060-GOLD'); await g.bipar('L060-PRETO');
    assert.strictEqual(g.lerIndiceEan()[DOURADO].sku, 'L060-PRETO', nome + ': (o cenário) o índice diz que o EAN é do preto');
    g.CAT[2].gtin = PRETO; g.P.limparProdCache();   /* o dono corrigiu no Bling; o ciclo passou */
    let r = await g.bipar(DOURADO);
    assert.deepStrictEqual([sku(r), r.produto.ean_bling], ['L060-GOLD', DOURADO], nome + ': bipou o dourado, abre o dourado');
    assert.strictEqual(g.lerIndiceEan()[DOURADO].sku, 'L060-GOLD', nome + ': e o índice aprende');
    r = await g.bipar(PRETO);
    assert.deepStrictEqual([sku(r), r.produto.ean_bling], ['L060-PRETO', PRETO], nome + ': o EAN novo abre o preto');
    r = await g.bipar(DOURADO); assert.strictEqual(sku(r), 'L060-GOLD', nome + ': e o dourado segue dele');
    assert.ok(g.lerIndiceEan() && Object.values(g.lerIndiceEan()).some((x) => x.sku === 'L060-PRETO'), nome + ': o preto segue na busca por nome');
  }
  console.log('ok  o EAN corrigido no Bling: cada código abre o produto que o tem agora');

  /* 2. so_indice=1 (o Devoluções) também não responde o velho quando outro tem o EAN */
  { const g = montar(); await g.bipar('L060-GOLD'); await g.bipar('L060-PRETO'); g.CAT[2].gtin = PRETO; g.P.limparProdCache();
    assert.strictEqual(sku(await g.bipar(DOURADO, '&so_indice=1')), 'L060-GOLD', 'so_indice'); }

  /* 3. ninguém mais tem o EAN: a etiqueta antiga colada na caixa segue achando o produto (a tela avisa que o código não confere) */
  for (const semFiltro of [false, true]) { const g = montar({ semFiltro }); g.CAT[1].gtin = '7890000000011'; await g.bipar('L060-PRETO'); g.CAT[2].gtin = PRETO; g.P.limparProdCache();
    const r = await g.bipar(DOURADO);
    assert.deepStrictEqual([sku(r), r.produto.ean_bling], ['L060-PRETO', PRETO], 'a etiqueta antiga');
    /* e o Bling fora do ar no meio: responde o que tem, sem travar */
    await g.P.produtoDetalhe(2); g.cair(true); assert.strictEqual(sku(await g.bipar(DOURADO)), 'L060-PRETO', 'o Bling fora do ar: o que está na memória');
    g.cair(false); }

  /* 4. o caminho de sempre não ficou mais caro: o EAN que confere é uma leitura só, e nenhuma na 2ª vez */
  { const g = montar(); g.CAT[2].gtin = PRETO; await g.bipar('L060-GOLD'); g.P.limparProdCache();
    await g.bipar(DOURADO); assert.deepStrictEqual(g.chamadas, ['/produtos/1'], 'confere: só o detalhe dele');
    await g.bipar(DOURADO); assert.deepStrictEqual(g.chamadas, [], 'e na memória, nada'); }

  /* 5. o detalhe na memória é de antes do EAN entrar no cadastro: lê de novo antes de dizer que não é dele */
  { const g = montar(); await g.P.produtoDetalhe(2); g.writeJson(g.IDX, { [PRETO]: { sku: 'L060-PRETO', nome: 'Lustre 060 preto', id: 2, ean: PRETO, kit: false, img: '' } }); g.CAT[2].gtin = PRETO;
    const r = await g.bipar(PRETO); assert.deepStrictEqual([sku(r), r.produto.ean_bling], ['L060-PRETO', PRETO], 'o EAN de agora');
    assert.ok(!g.chamadas.some((u) => u.includes('gtins')), 'sem procurar outro: era dele mesmo'); }
  console.log('ok  a etiqueta antiga, o Bling fora do ar, o custo e a memória');

  /* 6. a contagem do galpão mostra o EAN de agora em todas as posições e no "contado zero", sem lançar nada */
  { const g = montar(), prod = (id, nome) => ({ id, nome, ean: DOURADO });
    g.E.definir({ endereco: 'D-06-02-02-01', sku: 'L060-PRETO', qtd: 4, quem: 'T', produto: prod('2', 'preto') }); g.E.definir({ endereco: 'C-03-03-02-01', sku: 'L060-PRETO', qtd: 11, quem: 'T', produto: prod('2', 'preto') });
    g.E.definir({ endereco: 'C-13-02-01-01', sku: 'L060-GOLD', qtd: 100, quem: 'T', produto: prod('1', 'dourado') });
    const de = (s) => g.E.resumo().produtos.find((p) => p.sku === s), eans = () => { const d = JSON.parse(fs.readFileSync(path.join(g.dir, 'galpao-estoque.json'), 'utf8')); return Object.values(d.itens).flatMap((c) => Object.values(c)).map((x) => x.sku + ':' + x.ean + ':' + x.qtd).sort(); };
    assert.strictEqual(de('L060-PRETO').total, 15, 'o cenário');
    g.CAT[2].gtin = PRETO;
    await g.bipar('L060-PRETO', '&sku=1&fresco=1');   /* o que o 🏷️ Etiqueta do card pede */
    assert.deepStrictEqual(eans(), ['L060-GOLD:' + DOURADO + ':100', 'L060-PRETO:' + PRETO + ':11', 'L060-PRETO:' + PRETO + ':4'].sort(), 'as duas do preto; o dourado e as quantidades, iguais');
    const m0 = fs.statSync(path.join(g.dir, 'galpao-estoque.json')).mtimeMs; await new Promise((ok) => setTimeout(ok, 15));
    assert.deepStrictEqual(g.E.eanDoBling('2', PRETO), { ok: true, mudou: 0 }); assert.strictEqual(fs.statSync(path.join(g.dir, 'galpao-estoque.json')).mtimeMs, m0, 'igual: não regrava');
    for (const [i, e] of [['2', ''], ['2', 'SEM GTIN'], ['2', '123'], ['', PRETO], [null, PRETO], ['2', null]]) assert.deepStrictEqual(g.E.eanDoBling(i, e), { ok: true, mudou: 0 }, 'não é EAN ou não é id: ' + i + ' ' + e);
    /* o contado zero */
    g.E.definir({ endereco: 'D-06-02-02-01', sku: 'L060-PRETO', qtd: 0, quem: 'T' }); g.E.definir({ endereco: 'C-03-03-02-01', sku: 'L060-PRETO', qtd: 0, quem: 'T' });
    assert.ok(g.E.eanDoBling('2', DOURADO).mudou >= 1, 'o zerado'); assert.strictEqual(de('L060-PRETO').ean, DOURADO);
    /* o produto que o admin está lançando no Bling agora fica pra próxima */
    assert.strictEqual(g.E.travar('L060-GOLD'), true); assert.strictEqual(g.E.eanDoBling('1', '7890000000011').mudou, 0, 'travado'); g.E.soltar('L060-GOLD');
    assert.ok(g.E.eanDoBling('1', '7890000000011').mudou >= 1, 'solto'); }
  /* (Codex #2566) o ↩️ Desfazer de antes da correção volta a quantidade, nunca o EAN velho — com e sem o EAN do Bling no lançamento, e no "contado zero" */
  for (const ean_bling of [DOURADO, undefined]) {
    let id = null; const g = montar(), conta = (endereco, qtd) => { const r = g.E.definir({ endereco, sku: 'L060-PRETO', qtd, quem: 'Lucas', produto: { id: '2', nome: 'preto', ean: DOURADO, ean_bling } }); assert.ok(r.ok, JSON.stringify(r)); id = r.referencia.id; };
    const agora = () => { const x = g.E.resumo().produtos.find((y) => y.sku === 'L060-PRETO'); return [x.total, x.ean]; };
    conta('D-06-02-02-01', 4); conta('D-06-02-02-01', 5); assert.ok(g.E.eanDoBling('2', PRETO).ok);
    assert.deepStrictEqual(g.E.eanDoBling('2', PRETO), { ok: true, mudou: 0 }, 'não fica regravando');
    { const r = g.E.desfazer({ quem: 'Lucas', id }); assert.ok(r.ok, JSON.stringify(r)); } assert.deepStrictEqual(agora(), [4, PRETO], 'a quantidade volta, o EAN fica');
    conta('D-06-02-02-01', 0); conta('C-03-03-02-01', 7); assert.ok(g.E.eanDoBling('2', PRETO).ok);
    { const r = g.E.desfazer({ quem: 'Lucas', id }); assert.ok(r.ok, JSON.stringify(r)); } assert.deepStrictEqual(agora(), [0, PRETO], 'o contado zero volta com o EAN de agora');
  }
  /* 7. (30/12, o KJDD-E-076-GOLD) o EAN antigo é o MENOR dos dois, e vinha na frente: a busca por nome e a foto do estoque mostravam o antigo depois da correção */
  { const VELHO = '7898680302803', NOVO = '7898680307983', g = montar(), porNome = async () => { await g.h({ headers: {} }, {}, { pathname: '/x/buscar-produto-nome', searchParams: new URLSearchParams('q=pendente') }, 'GET'); return g.saiu().itens.map((x) => [x.sku, x.ean]); };
    const foto = () => require('../lib/checkout/rotas-estoque-foto').eansDoIndice(g.lerIndiceEan())('p076');
    g.CAT[2] = { id: 2, codigo: 'P076', nome: 'Pendente 076', gtin: VELHO, situacao: 'A', formato: 'S' }; await g.bipar('P076'); assert.deepStrictEqual([await porNome(), foto()], [[['P076', VELHO]], VELHO]);
    g.CAT[2].gtin = NOVO; g.P.limparProdCache(); await g.bipar('P076');
    assert.deepStrictEqual([await porNome(), foto()], [[['P076', NOVO]], NOVO], 'o EAN de agora'); assert.strictEqual(sku(await g.bipar(VELHO)), 'P076', 'a etiqueta antiga segue achando');
    /* o cadastro refeito (outro id, o mesmo SKU): o EAN do excluído também é antigo */
    const idx = g.lerIndiceEan(); idx['7890000000001'] = { sku: 'P076', nome: 'Pendente 076 de antes', id: 77, ean: '7890000000001', kit: false, img: '' }; g.writeJson(g.IDX, idx); await g.bipar('P076');
    assert.deepStrictEqual([await porNome(), foto()], [[['P076', NOVO]], NOVO], 'o do cadastro excluído');
    /* o EAN que voltou ao cadastro deixa de ser antigo; e o produto que ficou sem EAN não mostra o antigo */
    g.CAT[2].gtin = VELHO; g.P.limparProdCache(); await g.bipar('P076'); assert.deepStrictEqual([await porNome(), foto(), g.lerIndiceEan()[VELHO].velho, g.lerIndiceEan()[NOVO].velho], [[['P076', VELHO]], VELHO, undefined, true], 'voltou');
    g.CAT[2].gtin = ''; g.P.limparProdCache(); await g.bipar('P076'); assert.deepStrictEqual([await porNome(), foto()], [[['P076', '']], null], 'sem EAN'); }
  console.log('ok  quem mostra o EAN mostra o de agora');
  /* a contagem que não lê não impede o bipe */
  { const g = montar(), w = console.warn, ditos = []; fs.writeFileSync(path.join(g.dir, 'galpao-estoque.json'), '{quebrado'); console.warn = (m) => ditos.push(String(m));
    const r = await g.bipar('L060-GOLD'); console.warn = w;
    assert.strictEqual(sku(r), 'L060-GOLD', 'o bipe responde'); assert.ok(ditos.some((m) => /EAN na contagem do galpão/.test(m)), 'e o log diz'); }
  console.log('ok  a contagem do galpão mostra o EAN de agora');
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
