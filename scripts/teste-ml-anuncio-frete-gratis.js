'use strict';
/* 30/12/2026 — O FRETE GRÁTIS ABAIXO DE R$ 79 É ESCOLHA DA LOJA (Toolbox 2.1.72), com o código de produção.
   O dono, lendo "frete grátis só a partir de R$ 79" na tela de anunciar: "e como vc sabe se é frete grátis ou não? pq da pra escolher qdo abaixo de 79 reais, se o frete é pago pelo
   vendedor ou se sem frete grátis, paga pelo comprador" · "pode ser q usemos. é bom deixar, se existe essa possibilidade, deixa a gente escolher".
   O que se prova aqui:
     · o servidor diz quanto a loja paga de envio por venda com e sem o frete grátis (lib/ml-anuncio-novo › custoDoEnvio e a rota) — os dois valores quando a categoria pode ser das
       "especiais" do Mercado Livre, e erro dito quando não dá pra saber (nunca um número pela metade);
     · a tela (toolbox-extensao/ct-esteira-ml-novo.js) guarda a escolha, só a leva no pedido e na planilha quando ela vale (preço abaixo de R$ 79), e diz o custo como ele é;
     · o lucro da grade (lib/margem-do-produto) usa, em cada tipo, o frete do anúncio DAQUELE tipo.
   O cadastro em si (o corpo que vai ao Bling e a conferência no Mercado Livre) está em scripts/teste-ml-anuncio-bling.js. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const T = path.join(__dirname, '..', 'toolbox-extensao'), M = require(path.join(T, 'ct-esteira-ml-novo.js')), BG = require(path.join(T, 'bg-margem.js')), N = require('../lib/ml-anuncio-novo'), ROTA = require('../lib/checkout/rotas-ml-anuncios-preco'), MARGEM = require('../lib/margem-do-produto');
/* o teste que para no meio (uma espera que nunca volta esvazia a fila e o node sai com 0) tem que ficar VERMELHO */
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

const F = (...l) => ({ imagens: { externas: l.map((link) => ({ link })), internas: [] } }), PROD = {
  1: { id: 1, codigo: 'LIXA-PAI', nome: 'Lixas', formato: 'V', situacao: 'A', descricaoCurta: 'boa', marca: 'Girassol', gtin: '', pesoBruto: 0.39, dimensoes: { largura: 22.5, altura: 22.5, profundidade: 1, unidadeMedida: 1 }, midia: F('https://f/pai'), variacoes: [{ id: 11 }, { id: 12 }] },
  11: { id: 11, codigo: 'LIXA-G40', situacao: 'A', gtin: '789', midia: F('https://f/40'), variacao: { nome: 'GRÃO:40' } }, 12: { id: 12, codigo: 'LIXA-G120', situacao: 'A', gtin: '', midia: F('https://f/120'), variacao: { nome: 'GRÃO:120' } },
  /* o K10G do dono: 200 g, Clássico a R$ 42,90 e Premium a R$ 44,90 */
  2: { id: 2, codigo: 'K10G', nome: 'Kit 10 Ganchos', formato: 'S', descricaoCurta: 'd', marca: 'AMBTotal', gtin: '789', pesoLiquido: 0.2, dimensoes: { largura: 10, altura: 8, profundidade: 4 }, midia: F('https://f/1') } };
const bling = { buscarProdutoPorId: async (id) => PROD[id] };
const AT = (id, name, tags, x) => Object.assign({ id, name, tags: tags || {}, value_type: 'string' }, x);
const CATS = { MLB270364: { id: 'MLB270364', name: 'Ganchos', path_from_root: [{ name: 'Indústria' }, { name: 'Expositores' }, { name: 'Ganchos' }], children_categories: [], settings: { max_title_length: 60, max_pictures_per_item: 12, listing_allowed: true } } };
const ATRIB = [AT('BRAND', 'Marca', { required: true }), AT('GRITS_NUMBER', 'Grão', { allow_variations: true }), AT('GTIN', 'EAN'), AT('EMPTY_GTIN_REASON', 'Motivo', {})];
const pedirCat = async (u) => { if (/attributes$/.test(u)) return ATRIB; const c = CATS[u.split('/').pop()]; if (!c) throw new Error('o Mercado Livre respondeu 404'); return c; };
const eu = (nivel) => async (u) => { assert.strictEqual(u, '/users/me'); return nivel === undefined ? { id: 1 } : { id: 1, seller_reputation: { level_id: nivel } }; };
const fmt = (n) => n.toFixed(2).replace('.', ',');

(async () => {
  /* ═══ 1. O SERVIDOR DIZ QUANTO A LOJA PAGA DE ENVIO, COM E SEM O FRETE GRÁTIS ═══ */
  {
    /* o K10G (200 g), reputação verde. Os números são os da tabela oficial do Custo dos Envios (docs/ML-COBRANCAS.md): R$ 6,85 de R$ 19 a R$ 48,99; R$ 8,15 de R$ 49 a R$ 78,99; com o
       frete grátis ligado, a coluna de R$ 79 a R$ 99,99: R$ 12,95 — e R$ 19,43 nas categorias "especiais". De R$ 79 pra cima os dois são iguais (lá ele é obrigatório) */
    let r = await N.custoDoEnvio(eu('5_green'), { pesoG: 200, precos: [42.9, 44.9, 42.9, 60, 12, 89.9] });
    assert.deepStrictEqual(r, { peso_g: 200, reputacao: 'verde', avisos: [], linhas: [{ preco: 42.9, sem: 6.85, com: 12.95, com_especial: 19.43 }, { preco: 44.9, sem: 6.85, com: 12.95, com_especial: 19.43 }, { preco: 60, sem: 8.15, com: 12.95, com_especial: 19.43 },
      { preco: 12, sem: 5.65, com: 12.95, com_especial: 19.43 }, { preco: 89.9, sem: 12.95, com: 12.95, sem_especial: 19.43, com_especial: 19.43 }] }, 'o preço repetido vem uma vez; a tabela especial só aparece onde dá outro valor');
    /* a reputação escolhe a tabela; e quando a comum e a especial dão o mesmo, vem um valor só */
    r = await N.custoDoEnvio(eu('3_yellow'), { pesoG: 200, precos: [44.9] }); assert.deepStrictEqual([r.reputacao, r.linhas], ['amarela', [{ preco: 44.9, sem: 7.83, com: 15.54, com_especial: 22.02 }]]);
    r = await N.custoDoEnvio(eu('2_orange'), { pesoG: 200, precos: [44.9] }); assert.deepStrictEqual([r.reputacao, r.linhas], ['laranja', [{ preco: 44.9, sem: 9.79, com: 25.9 }]], 'na laranja as duas tabelas dão o mesmo: um valor só');
    r = await N.custoDoEnvio(eu('4_light_green'), { pesoG: 200, precos: [44.9] }); assert.deepStrictEqual([r.reputacao, r.linhas[0].com, r.avisos.length, /verde-claro lida como verde/.test(r.avisos[0])], ['verde', 12.95, 1, true], 'o que foi leitura, e não página, vai dito (uma vez)');
    /* o peso manda: a mesma faixa de preço, embalagem de 3,5 kg */
    r = await N.custoDoEnvio(eu('5_green'), { pesoG: 3500, precos: [44.9] }); assert.deepStrictEqual(r.linhas, [{ preco: 44.9, sem: 8.75, com: 17.85, com_especial: 26.78 }]);
    /* o que não dá pra saber é erro DITO — nunca a tabela verde por falta de resposta */
    for (const [n, re] of [[undefined, /não disse a reputação da conta/], ['', /não disse a reputação/], ['sem_reputacao', /não disse a reputação/], ['9_roxo', /não disse a reputação/], ['toString', /não disse a reputação/]]) await assert.rejects(N.custoDoEnvio(eu(n), { pesoG: 200, precos: [44.9] }), re, String(n));
    await assert.rejects(N.custoDoEnvio(async () => null, { pesoG: 200, precos: [44.9] }), /reputação/); await assert.rejects(N.custoDoEnvio(async () => { throw new Error('o Mercado Livre respondeu 500'); }, { pesoG: 200, precos: [44.9] }), /respondeu 500/);
    let perguntou = 0; const conta = async (u) => { perguntou++; return eu('5_green')(u); };
    for (const o of [null, {}, { precos: [44.9] }, { pesoG: 0, precos: [44.9] }, { pesoG: '200g', precos: [44.9] }, { pesoG: 1e6, precos: [44.9] }]) await assert.rejects(N.custoDoEnvio(conta, o), /falta o peso da embalagem/);
    for (const precos of [undefined, [], 'torto', [0], [-1], ['44.9'], [NaN], [1e6], [44.9, null], Array.from({ length: 31 }, (_, i) => 10 + i)]) await assert.rejects(N.custoDoEnvio(conta, { pesoG: 200, precos }), /mande de 1 a 30 preços/, JSON.stringify(precos));
    assert.strictEqual(perguntou, 0, 'pedido torto não vai ao Mercado Livre'); assert.strictEqual((await N.custoDoEnvio(conta, { pesoG: 200, precos: Array.from({ length: 30 }, (_, i) => 10 + i) })).linhas.length, 30);
  }

  /* ═══ 2. A ROTA (só o admin, só leitura) ═══ */
  {
    process.env.ADMIN_KEY = 'chave-de-mentira'; let nivel = '5_green', ml = true; const idas = [];
    const rota = ROTA.criar({ EMPRESA: 'amb', PREFIXO: '/a', json: (z, s, c) => { z.s = s; z.c = c; }, lerChaveAdmin: (r) => r.headers.k, validarSessao: () => null, bling: () => bling,
      deps: () => (ml ? { garantirTokenML: async () => 't', pausaMs: 0, dorme: async () => {}, fetch: async (u, o) => { idas.push([(o && o.method) || 'GET', u.replace(/^https:\/\/[^/]+/, '')]); const c = await eu(nivel)('/users/me'); return { ok: true, status: 200, headers: { get: () => null }, json: async () => c, text: async () => JSON.stringify(c) }; } } : {}) });
    const vai = async (x, k = 'chave-de-mentira', m = 'GET') => { const z = {}; assert.strictEqual(await rota({ headers: { k } }, z, '/a/ml-anuncio-novo', m, new URL('http://x/?' + x)), true); return z; };
    let z = await vai('frete=200&precos=42.9,44.9'); assert.deepStrictEqual([z.s, z.c], [200, { ok: true, empresa: 'amb', frete: { peso_g: 200, reputacao: 'verde', avisos: [], linhas: [{ preco: 42.9, sem: 6.85, com: 12.95, com_especial: 19.43 }, { preco: 44.9, sem: 6.85, com: 12.95, com_especial: 19.43 }] } }]);
    assert.deepStrictEqual(idas, [['GET', '/users/me']], 'só pergunta a reputação, e só lê'); assert.strictEqual((await vai('frete=200&precos=45')).c.frete.linhas[0].preco, 45);
    /* o pedido torto é recusado antes de ir a qualquer lugar */
    idas.length = 0; for (const x of ['frete=200', 'frete=200&precos=', 'frete=abc&precos=44.9', 'frete=0200000&precos=44.9', 'frete=200&precos=44.999', 'frete=200&precos=44,9,x', 'frete=200&precos=-1', 'frete=200&precos=' + Array.from({ length: 31 }, (_, i) => 10 + i).join(','), 'frete=200&precos=44.9&produto=2', 'precos=44.9'])
      assert.deepStrictEqual([(await vai(x)).s, idas.length], [400, 0], x);
    assert.ok(/peso em gramas e de 1 a 30 preços/.test((await vai('frete=200')).c.erro)); assert.deepStrictEqual([(await vai('frete=200&precos=44.9', 'outra')).s, (await vai('frete=200&precos=44.9', undefined, 'POST')).s], [404, 405]);
    assert.strictEqual((await vai('frete=0&precos=44.9')).c.erro, 'falta o peso da embalagem');
    /* o que o Mercado Livre não disse vira erro dito, com 200 (a tela mostra o motivo) — nunca um custo */
    nivel = undefined; z = await vai('frete=200&precos=44.9'); assert.deepStrictEqual([z.s, z.c.ok, /não disse a reputação da conta/.test(z.c.erro), z.c.frete], [200, false, true, undefined]);
    ml = false; z = await vai('frete=200&precos=44.9'); assert.deepStrictEqual([z.s, z.c.ok, z.c.erro], [200, false, 'esta empresa está sem o acesso ao Mercado Livre']);
  }

  /* ═══ 3. O FUNDO DA EXTENSÃO LEVA A PERGUNTA ═══ */
  {
    const f = [], amb = { ler: async () => ({ tb_empresa: 'amb', sceKey: 'CH' }), ficha: () => ({ checkout: 'amb-checkout-offline' }), fetch: async (u) => { f.push(u.split('offline')[1]); return { ok: true, status: 200, json: async () => ({ ok: true }) }; } };
    for (const m of [{ frete: 200, precos: [42.9, 44.90000152, 60] }, { frete: 390, precos: [50] }]) assert.strictEqual((await BG.tbAnuncioNovoPedir(m, amb)).ok, true);
    assert.deepStrictEqual(f, ['/ml-anuncio-novo?frete=200&precos=42.9,44.9,60', '/ml-anuncio-novo?frete=390&precos=50'], 'o preço da grade (44,90000152) vai como 44.9');
    f.length = 0; for (const m of [{ frete: 200 }, { frete: 200, precos: [] }, { frete: 200, precos: 'x' }, { frete: 0, precos: [44.9] }, { frete: 200.5, precos: [44.9] }, { frete: '200;x', precos: [44.9] }, { frete: 1e6, precos: [44.9] }, { frete: 200, precos: [0] }, { frete: 200, precos: ['44.9'] }, { frete: 200, precos: [44.9, NaN] }, { frete: 200, precos: Array.from({ length: 31 }, (_, i) => 10 + i) }])
      assert.deepStrictEqual(await BG.tbAnuncioNovoPedir(m, amb), { ok: false, motivo: 'pedido inválido' }, JSON.stringify(m));
    assert.deepStrictEqual(f, [], 'pedido torto não sai do navegador');
  }

  /* ═══ 4. A TELA ═══ */
  const k10g = await N.fichaDoProduto(bling, 2), lixa = await N.fichaDoProduto(bling, 1), cat = await N.fichaDaCategoria(pedirCat, 'MLB270364');
  const novo = (prod, ml) => { const linha = { idp: String(prod.id), sku: prod.sku, ml: Object.assign({ precoC: 42.9, precoP: 44.9, an: [] }, ml) }, it = M.esteiraPorCategoria(M.esteiraItemNovo(linha, JSON.parse(JSON.stringify(prod))), cat); it.linha = linha; it.titulos = { c: 'Kit 10 Ganchos', p: '10 Ganchos' }; return it; };
  const CUSTO = { peso: 200, reputacao: 'verde', linhas: { 42.9: { sem: 6.85, com: 12.95, com_especial: 19.43 }, 44.9: { sem: 6.85, com: 12.95, com_especial: 19.43 }, 60: { sem: 8.15, com: 12.95 } } };
  {
    /* nasce desligado, nos dois tipos */
    let it = novo(k10g); assert.deepStrictEqual([it.rapido, M.esteiraPodeFreteGratis(it, 'c'), M.esteiraFreteGratisLigado(it, 'c'), M.esteiraFreteGratisLigado(it, 'p')], [{ c: false, p: false }, true, false, false]);
    /* o pedido de quem não ligou é o MESMO de antes (sem o campo): o rascunho que já existe não passa a parecer mudado */
    const antes = M.esteiraPedidoNovo(it, 'c', '77'); assert.ok(!('frete_gratis' in antes) && antes.preco === 42.9, JSON.stringify(antes));
    it.rapido.c = true; const depois = M.esteiraPedidoNovo(it, 'c', '77'); assert.deepStrictEqual([depois.frete_gratis, Object.assign({}, depois, { frete_gratis: undefined }), 'frete_gratis' in M.esteiraPedidoNovo(it, 'p', '77')], [true, Object.assign({}, antes, { frete_gratis: undefined }), false], 'ligou no Clássico: só o pedido do Clássico leva, e nada mais muda nele');
    assert.notStrictEqual(JSON.stringify(depois), JSON.stringify(antes), 'e quem compara o rascunho com a tela vê que mudou');
    /* a escolha só vale abaixo de R$ 79: marcada num preço que depois subiu, não muda nada (de R$ 79 pra cima o Mercado Livre já obriga) */
    for (const [preco, pode] of [[78.99, true], [79, false], [129.9, false], [18.5, true]]) { it.precos.c = preco; assert.deepStrictEqual([M.esteiraPodeFreteGratis(it, 'c'), M.esteiraFreteGratisLigado(it, 'c'), M.esteiraPedidoNovo(it, 'c', '77').frete_gratis === true], [pode, pode, pode], String(preco)); }
    it.precos.c = null; assert.deepStrictEqual([M.esteiraPodeFreteGratis(it, 'c'), M.esteiraFreteGratisLigado(it, 'c')], [false, false], 'sem preço não há o que escolher');
    for (const torto of [undefined, null, {}, { c: 'sim' }, { c: 1 }]) { it = novo(k10g); it.rapido = torto; assert.strictEqual(M.esteiraFreteGratisLigado(it, 'c'), false, JSON.stringify(torto)); assert.ok(!('frete_gratis' in M.esteiraPedidoNovo(it, 'c', '77'))); }
    /* com variações: vale o preço de cada uma que vai. Uma abaixo de R$ 79 já dá a escolha; ligada, vale pro anúncio inteiro */
    it = novo(lixa, { precoC: 90, precoP: 90 }); it.eixo['GRÃO'] = 'GRITS_NUMBER'; assert.strictEqual(M.esteiraPodeFreteGratis(it, 'c'), false); it.vars['LIXA-G120'].c = 70; assert.deepStrictEqual([M.esteiraPodeFreteGratis(it, 'c'), M.esteiraPodeFreteGratis(it, 'p')], [true, false]);
    it.rapido = { c: true, p: true }; assert.deepStrictEqual([M.esteiraPedidoNovo(it, 'c', '77').frete_gratis, 'frete_gratis' in M.esteiraPedidoNovo(it, 'p', '77')], [true, false]); it.vars['LIXA-G120'].vai = false; assert.strictEqual(M.esteiraFreteGratisLigado(it, 'c'), false, 'a variação barata saiu: sobrou só a de R$ 90, e a escolha não vale mais');
  }
  {
    /* SALVAR E CONTINUAR: a escolha volta; e o que está salvo de quem não usa fica igual ao de antes (sem o campo) */
    let it = novo(k10g); const sem = M.esteiraGuardar(it); assert.ok(!('rapido' in sem)); it.rapido.p = true; const com = M.esteiraGuardar(it); assert.deepStrictEqual([com.rapido, Object.assign({}, com, { rapido: undefined })], [{ c: false, p: true }, Object.assign({}, sem, { rapido: undefined })]);
    const volta = (g) => M.esteiraVoltar(novo(k10g), JSON.parse(JSON.stringify(g))).rapido; assert.deepStrictEqual([volta(com), volta(sem)], [{ c: false, p: true }, { c: false, p: false }]);
    for (const torto of ['sim', 1, null, [], { c: 'true', p: 1 }, { c: true, p: 'x' }]) assert.deepStrictEqual(volta(Object.assign({}, sem, { rapido: torto })), { c: !!torto && torto.c === true, p: false }, 'o que veio salvo e não é sim/não não liga nada: ' + JSON.stringify(torto));
    it.rapido = { c: true, p: true }; assert.deepStrictEqual(M.esteiraGuardar(it).rapido, { c: true, p: true }); it.rapido = undefined; assert.ok(!('rapido' in M.esteiraGuardar(it)), 'o item de antes da 2.1.72, ainda na memória da página, não quebra o salvar');
  }
  {
    /* A PLANILHA DE RESERVA segue a escolha: "S" no tipo em que a loja ligou */
    const it = novo(k10g), coluna = (t) => { const a = M.esteiraAbasNovo([it], t, '77')[0], i = a.linhas[0].indexOf('Frete grátis'); assert.ok(i > 0); return a.linhas.slice(2).map((l) => l[i]); };
    assert.deepStrictEqual([coluna('c'), coluna('p')], [['N'], ['N']]); it.rapido.c = true; assert.deepStrictEqual([coluna('c'), coluna('p')], [['S'], ['N']]); it.precos.p = 79; assert.deepStrictEqual(coluna('p'), ['S'], 'de R$ 79 pra cima, como sempre');
    const lx = novo(lixa, { precoC: 90, precoP: 90 }); lx.eixo['GRÃO'] = 'GRITS_NUMBER'; lx.vars['LIXA-G120'].c = 70; const col = () => { const a = M.esteiraAbasNovo([lx], 'c', '77')[0], i = a.linhas[0].indexOf('Frete grátis'); return a.linhas.slice(2).map((l) => l[i]); };
    assert.deepStrictEqual(col(), ['N', 'S', 'N'], 'sem a escolha: o pai só leva se todas custam R$ 79 ou mais'); lx.rapido.c = true; assert.deepStrictEqual(col(), ['S', 'S', 'S'], 'com a escolha, vale pro anúncio inteiro');
  }
  {
    /* O QUE PERGUNTAR AO SERVIDOR: o peso e os preços abaixo de R$ 79 dos tipos MARCADOS, sem repetir, em ordem */
    let it = novo(k10g); assert.deepStrictEqual(M.esteiraPedidoDoFrete(it), { peso: 200, precos: [42.9, 44.9] }); it.vai.p = false; assert.deepStrictEqual(M.esteiraPedidoDoFrete(it), { peso: 200, precos: [42.9] }); it.vai = { c: true, p: true }; it.precos = { c: 44.9, p: 44.9 }; assert.deepStrictEqual(M.esteiraPedidoDoFrete(it).precos, [44.9]);
    it.precos = { c: 89, p: 44.90000152 }; assert.deepStrictEqual(M.esteiraPedidoDoFrete(it), { peso: 200, precos: [44.9] }, 'o de R$ 79 pra cima não tem o que perguntar; o preço da grade vai arredondado ao centavo'); it.precos = { c: 89, p: 79 }; assert.strictEqual(M.esteiraPedidoDoFrete(it), null);
    it.precos = { c: 42.9, p: 44.9 }; it.vai = { c: false, p: false }; assert.strictEqual(M.esteiraPedidoDoFrete(it), null, 'nenhum tipo marcado: nada a perguntar'); it.vai.c = true; it.medidas.peso_g = null; assert.strictEqual(M.esteiraPedidoDoFrete(it), null, 'sem o peso não há conta'); assert.strictEqual(M.esteiraPedidoDoFrete(null), null); assert.strictEqual(M.esteiraPedidoDoFrete({ lendo: true }), null);
    const lx = novo(lixa, { precoC: 90, precoP: 60 }); lx.vars['LIXA-G120'].c = 70; assert.deepStrictEqual(M.esteiraPedidoDoFrete(lx), { peso: 390, precos: [60, 70] });
    lx.prod.variacoes = Array.from({ length: 31 }, (_, i) => ({ sku: 'V' + i, opcoes: [{ nome: 'GRÃO', valor: String(i) }], fotos: { links: [], dentro: 0 }, gtin: '' })); lx.vars = {}; lx.prod.variacoes.forEach((v, i) => { lx.vars[v.sku] = { vai: true, c: 20 + i, p: null }; }); assert.deepStrictEqual(M.esteiraPedidoDoFrete(lx), { muitos: true }, 'mais de 30 preços diferentes: não pergunta (e a tela diz por quê)');
    lx.vars.V30.vai = false; lx.vai.p = false; assert.strictEqual(M.esteiraPedidoDoFrete(lx).precos.length, 30);
  }
  {
    /* A RESPOSTA DO SERVIDOR → o que a tela guarda. Resposta sem TODOS os preços pedidos, ou de outro peso, não serve: o número que falta não é tomado pelo de outro preço */
    const q = { peso: 200, precos: [42.9, 60] }, linhas = [{ preco: 42.9, sem: 6.85, com: 12.95, com_especial: 19.43 }, { preco: 60, sem: 8.15, com: 12.95 }], R = (frete) => ({ ok: true, dados: { ok: true, frete } });
    assert.deepStrictEqual(M.esteiraCustoDoFrete(R({ peso_g: 200, reputacao: 'verde', linhas, avisos: [] }), q), { peso: 200, reputacao: 'verde', linhas: { 42.9: { sem: 6.85, com: 12.95, com_especial: 19.43 }, 60: { sem: 8.15, com: 12.95 } } });
    for (const [r, erro] of [[null, 'o servidor não respondeu'], [{ ok: false, motivo: 'o Mercado Livre não disse a reputação da conta' }, 'o Mercado Livre não disse a reputação da conta'], [{ ok: true, dados: {} }, 'o servidor não respondeu'], [R({ peso_g: 200, linhas: 'x' }), 'o servidor não respondeu'],
      [R({ peso_g: 200, linhas: [linhas[0]] }), 'a resposta do servidor não trouxe todos os preços'], [R({ peso_g: 390, linhas }), 'a resposta do servidor não trouxe todos os preços'], [R({ peso_g: 200, linhas: [linhas[0], { preco: 60, sem: 8.15 }] }), 'a resposta do servidor não trouxe todos os preços'],
      [R({ peso_g: 200, linhas: [linhas[0], { preco: 60, sem: '8,15', com: 12.95 }] }), 'a resposta do servidor não trouxe todos os preços'], [R({ peso_g: 200, linhas: [linhas[0], null, { preco: 60, sem: 0, com: 12.95 }] }), 'a resposta do servidor não trouxe todos os preços']])
      assert.deepStrictEqual(M.esteiraCustoDoFrete(r, q), { erro }, JSON.stringify(r));
    assert.deepStrictEqual(M.esteiraCustoDoFrete(R({ peso_g: 200, reputacao: 7, linhas: linhas.concat({ preco: 60, sem: 8.15, com: 12.95, com_especial: 'x', sem_especial: -1 }) }), q).linhas[60], { sem: 8.15, com: 12.95 }, 'o valor torto da tabela especial não entra');
    assert.strictEqual(M.esteiraCustoDoFrete({ ok: false, motivo: 'x'.repeat(500) }, q).erro.length, 160);
  }
  {
    /* O QUE A TELA DIZ de cada tipo. O K10G: os dois números do servidor, e o da tabela especial junto (antes da 1ª venda não se sabe em qual a categoria cai) */
    let it = novo(k10g), d = M.esteiraFreteDoTipo(it, 'c', CUSTO, fmt);
    assert.deepStrictEqual([d.escolhe, d.ligado, d.texto, d.duvida], [true, false, 'com ele a loja paga R$ 12,95 (ou R$ 19,43, se a categoria for das que o Mercado Livre cobra mais caro) de envio por venda; sem ele, R$ 6,85', undefined]);
    assert.ok(/embalagem de 200 g, reputação verde\. Abaixo de R\$ 79 o frete grátis é escolha da loja; de R\$ 79 pra cima é obrigatório\. No Flex a conta é outra/.test(d.dica), d.dica);
    it.rapido.c = true; assert.deepStrictEqual([M.esteiraFreteDoTipo(it, 'c', CUSTO, fmt).ligado, M.esteiraFreteDoTipo(it, 'c', CUSTO, fmt).texto, M.esteiraFreteDoTipo(it, 'p', CUSTO, fmt).ligado], [true, d.texto, false], 'ligado ou não, os dois números ficam à vista');
    /* sem a tabela especial na resposta, um número só */
    it.precos.c = 60; assert.strictEqual(M.esteiraFreteDoTipo(it, 'c', CUSTO, fmt).texto, 'com ele a loja paga R$ 12,95 de envio por venda; sem ele, R$ 8,15');
    /* de R$ 79 pra cima não há escolha; sem preço não há nada a dizer */
    it.precos.c = 79; assert.deepStrictEqual(M.esteiraFreteDoTipo(it, 'c', CUSTO, fmt), { escolhe: false, ligado: true, texto: 'de R$ 79 pra cima o Mercado Livre obriga: já vai ligado' }); it.precos.c = null; assert.deepStrictEqual(M.esteiraFreteDoTipo(it, 'c', CUSTO, fmt), { escolhe: false, ligado: false, texto: '' });
    /* o que não se sabe é DITO — a opção continua lá (a escolha é da loja), mas nenhum número aparece */
    it = novo(k10g); for (const [custo, texto, duvida] of [[null, 'calculando quanto a loja paga de envio...'], [{ lendo: true }, 'calculando quanto a loja paga de envio...'], [{ erro: 'o Mercado Livre não disse a reputação da conta' }, 'não consegui calcular quanto a loja paga de envio (o Mercado Livre não disse a reputação da conta)', true],
      [Object.assign({}, CUSTO, { peso: 390 }), 'calculando quanto a loja paga de envio...'], [Object.assign({}, CUSTO, { linhas: { 44.9: CUSTO.linhas[44.9] } }), 'calculando quanto a loja paga de envio...'], [{ peso: 200 }, 'calculando quanto a loja paga de envio...']]) {
      const x = M.esteiraFreteDoTipo(it, 'c', custo, fmt); assert.deepStrictEqual([x.escolhe, x.texto, x.duvida, /R\$ \d/.test(x.texto)], [true, texto, duvida, false], JSON.stringify(custo)); }
    it.medidas.peso_g = null; assert.strictEqual(M.esteiraFreteDoTipo(it, 'c', CUSTO, fmt).texto, 'informe o peso da embalagem pra ver quanto a loja paga de envio');
    /* com variações em faixas diferentes: "de … a …", nunca a média; e só as que vão, abaixo de R$ 79 */
    const lx = novo(lixa, { precoC: 42.9, precoP: 90 }); lx.vars['LIXA-G120'].c = 60; const C2 = Object.assign({}, CUSTO, { peso: 390 });
    assert.strictEqual(M.esteiraFreteDoTipo(lx, 'c', C2, fmt).texto, 'com ele a loja paga R$ 12,95 (ou de R$ 12,95 a R$ 19,43, se a categoria for das que o Mercado Livre cobra mais caro) de envio por venda; sem ele, de R$ 6,85 a R$ 8,15');
    lx.vars['LIXA-G40'].c = 90; assert.strictEqual(M.esteiraFreteDoTipo(lx, 'c', C2, fmt).texto, 'com ele a loja paga R$ 12,95 de envio por venda; sem ele, R$ 8,15', 'a de R$ 90 não entra na conta: lá o frete grátis já é obrigatório');
    assert.strictEqual(M.esteiraFreteDoTipo(lx, 'p', C2, fmt).escolhe, false);
  }
  {
    /* perguntar o custo: quando a pergunta muda; e de novo quando a mesma deu erro há meio minuto ou mais — a rede ou o Mercado Livre fora do ar por um instante não fica na tela pra sempre */
    const q = { peso: 200, precos: [42.9] }, ch = JSON.stringify(q), P0 = 1e9, de = (it, quando, qq, c) => M.esteiraFretePergunta(it, qq === undefined ? q : qq, c === undefined ? ch : c, quando);
    assert.strictEqual(de({}, P0), 'nova', 'a 1ª vez'); assert.strictEqual(de({ freteChave: ch, frete: { lendo: true }, freteEm: P0 }, P0 + 9e5), '', 'a que ainda não respondeu não é refeita');
    assert.strictEqual(de({ freteChave: ch, frete: { peso: 200, reputacao: 'verde', linhas: {} }, freteEm: P0 }, P0 + 9e5), '', 'a que respondeu certo não é refeita');
    assert.strictEqual(de({ freteChave: ch, frete: { erro: 'o servidor não respondeu' }, freteEm: P0 }, P0 + 29999), '', 'o erro de agora há pouco espera');
    assert.strictEqual(de({ freteChave: ch, frete: { erro: 'o servidor não respondeu' }, freteEm: P0 }, P0 + 30000), 'denovo', 'meio minuto depois, a próxima mexida pergunta de novo');
    assert.strictEqual(de({ freteChave: ch, frete: { erro: 'x' } }, P0), 'denovo', 'sem a hora guardada, pergunta');
    assert.strictEqual(de({ freteChave: '{"muitos":true}', frete: { erro: 'são muitos preços diferentes abaixo de R$ 79' }, freteEm: P0 }, P0 + 9e5, { muitos: true }, '{"muitos":true}'), '', '"são muitos preços" não é falha de leitura: perguntar de novo não muda nada');
    assert.strictEqual(de({ freteChave: '', frete: null, freteEm: P0 }, P0 + 9e5, null, ''), '', 'sem o que perguntar'); assert.strictEqual(de({ freteChave: ch, frete: { erro: 'x' }, freteEm: P0 }, P0 + 1, { peso: 300, precos: [42.9] }, '{"peso":300,"precos":[42.9]}'), 'nova', 'mudou o peso: pergunta já, mesmo com o erro de agora há pouco');
  }
  {
    /* a janela: a opção fica numa linha só dela, some o texto fixo de antes, e o custo é perguntado ao servidor (aqui não há tabela nem conta) */
    const js = fs.readFileSync(path.join(T, 'ct-esteira-ml-novo.js'), 'utf8'), ver = (re, nome) => assert.ok(re.test(js), nome);
    assert.ok(!/frete gr\\u00e1tis s\\u00f3 a partir de R\$ 79/.test(js), 'a frase que dizia a regra fixa saiu da tela'); ver(/sem retirada em m\\u00e3os<\/span><\/div><div class="n-l" data-fr><\/div>'/, 'a linha do frete grátis fica logo abaixo da embalagem');
    ver(/noBling\(id, 'c'\); noBling\(id, 'p'\); resto\(id\); freteLinha\(id\); rodape\(\);/, 'a linha é refeita junto com a situação do produto');
    ver(/else if \(q === 'rapido'\) \{ if \(!it\.rapido\) it\.rapido = \{ c: false, p: false \}; it\.rapido\[t\] = x\.checked; \}[^\n]*\n[^\n]*\n\s+situacao\(c\.dataset\.i\); tocou\(c\.dataset\.i\);\n/, 'marcar a opção muda o item, refaz a linha e fica por salvar');
    ver(/if \(c\._h !== h\) \{ var a = d\.activeElement, foco = a && a\.dataset && c\.contains\(a\) \? a\.dataset\.t : ''; c\._h = h; c\.innerHTML = h; var op = foco \? c\.querySelector\('\[data-c="rapido"\]\[data-t="' \+ foco \+ '"\]'\) : null; if \(op\) op\.focus\(\); \}/, 'a linha só é refeita quando muda, e o cursor volta pra opção em que estava');
    ver(/<input type="checkbox" data-c="rapido" data-t="' \+ x\.t \+ '"' \+ \(x\.ligado \? ' checked' : ''\) \+ '>no ' \+ x\.nome \+ '<\/label>'/, 'uma opção por tipo');
    ver(/TIPOS\.filter\(function \(t\) \{ return it\.vai\[t\[0\]\]; \}\)\.map\(function \(t\) \{ var x = esteiraFreteDoTipo\(it, t\[0\], it\.frete, amb\.fmt\);/, 'só os tipos marcados');
    ver(/r = await amb\.pedir\(\{ frete: q\.peso, precos: q\.precos \}\); \} catch \(x\) \{ r = null; \}\s+if \(itens\[id\] !== it \|\| it\.freteChave !== chave\) return; it\.frete = esteiraCustoDoFrete\(r, q\); it\.freteEm = Date\.now\(\); if \(naTelaFrete\) naTelaFrete\(id\);\s+\}, FRETE_EM\);/, 'a resposta de uma pergunta que já não é a de agora não vale; a que vale refaz só a linha do frete, na janela que está na tela');
    ver(/como = esteiraFretePergunta\(it, q, chave, Date\.now\(\)\); if \(!como\) return;\s+it\.freteChave = chave; clearTimeout\(it\.freteRel\); it\.freteEm = Date\.now\(\);\s+if \(como === 'nova'\) it\.frete = !q \? null : q\.muitos \? \{ erro: 's\\u00e3o muitos pre\\u00e7os diferentes abaixo de R\$ 79' \} : \{ lendo: true \}; if \(!q \|\| q\.muitos\) return;/, 'pergunta uma vez por mudança ("calculando" enquanto não chega); tentando de novo, o erro fica na tela e a hora da tentativa é guardada');
    ver(/naTelaFrete = freteLinha; naTela = redesenha; naTelaSalvo = estado;/, 'a janela aberta é quem refaz a linha'); ver(/a === 'fechar'\) \{ saindo\(\); naTela = null; naTelaSalvo = null; tela\.remove\(\); naTelaFrete = null; \}/, 'fechada, ninguém refaz');
    ver(/if \(!itens\[l\.idp\]\.rapido\) itens\[l\.idp\]\.rapido = \{ c: false, p: false \}; itens\[l\.idp\]\.linha = l;/, 'o item que já estava na memória da página ganha o campo');
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(T, 'manifest.json'), 'utf8')).version, '2.1.72');
  }

  /* ═══ 5. O LUCRO DA GRADE: em cada tipo, o frete do anúncio DAQUELE tipo ═══ */
  {
    const mlFalso = (anuncios) => async (caminho) => {
      if (caminho === '/users/me') return { corpo: { id: 123456, site_id: 'MLB', seller_reputation: { level_id: '5_green' } } };
      let m = /^\/users\/123456\/items\/search\?(seller_sku|sku)=([^&]+)&limit=10$/.exec(caminho); if (m) return { corpo: { results: m[1] === 'seller_sku' ? anuncios.map((a) => a.id) : [], paging: { total: m[1] === 'seller_sku' ? anuncios.length : 0 } } };
      m = /^\/items\/bulk\?ids=([^&]+)&/.exec(caminho); if (m) return { corpo: m[1].split(',').map((id) => { const a = anuncios.find((x) => x.id === id); return { status_code: 200, body: { id, status: a.status || 'active', price: a.preco, category_id: 'MLB1234', listing_type_id: a.tipo, shipping: Object.assign({ logistic_type: 'cross_docking' }, a.gratis === undefined ? {} : { free_shipping: a.gratis }) } }; }) };
      m = /^\/sites\/MLB\/listing_prices\?price=([\d.]+)&listing_type_id=(gold_special|gold_pro)&/.exec(caminho); if (m) return { corpo: [{ listing_type_id: m[2], sale_fee_amount: 5, sale_fee_details: { percentage_fee: null, fixed_fee: null } }] };
      throw new Error('o teste não esperava este pedido ao ML: ' + caminho);
    };
    const conta = async (anuncios, preco = 44.9) => (await MARGEM.criar({ pedirML: mlFalso(anuncios) }).doProduto({ sku: 'K10G', custo: 10, pesoG: 200, aliquota: { valor: 8, fonte: 'painel' }, dia: '2026-12-30', precos: { ml: preco } })).canais.ml, frete = (m) => [m.classico.componentes.frete, m.premium.componentes.frete];
    const C = (gratis, x) => Object.assign({ id: 'MLB1000000001', preco: 42.9, tipo: 'gold_special', gratis }, x), P = (gratis, x) => Object.assign({ id: 'MLB1000000002', preco: 44.9, tipo: 'gold_pro', gratis }, x);
    /* o caso do dono, se ligar só no Premium: o Clássico paga o envio comum (R$ 6,85) e o Premium o do frete grátis (R$ 12,95) — antes os dois saíam pelo anúncio de referência */
    let m = await conta([C(false), P(true)]); assert.deepStrictEqual([m.ok, m.anuncio_de_referencia, frete(m)], [true, 'MLB1000000001', [6.85, 12.95]], 'cada tipo com o frete do anúncio dele');
    assert.strictEqual(Math.round((m.classico.mc - m.premium.mc) * 100), 610, 'com a mesma tarifa, a diferença do lucro é a do envio: R$ 6,10');
    m = await conta([C(true), P(false)]); assert.deepStrictEqual(frete(m), [12.95, 6.85]); m = await conta([C(false), P(false)]); assert.deepStrictEqual(frete(m), [6.85, 6.85]); m = await conta([C(true), P(true)]); assert.deepStrictEqual(frete(m), [12.95, 12.95]);
    /* tipo sem anúncio: vale o de referência, como sempre */
    m = await conta([P(true)]); assert.deepStrictEqual(frete(m), [12.95, 12.95]); m = await conta([C(false)]); assert.deepStrictEqual(frete(m), [6.85, 6.85]);
    /* dois do mesmo tipo, um com e um sem: a conta é a do envio mais caro, e isso vai dito (nunca a média) */
    m = await conta([C(false), C(true, { id: 'MLB1000000003' }), P(false)]); assert.deepStrictEqual([frete(m), m.avisos.filter((a) => /com e sem o frete grátis rápido/.test(a))], [[12.95, 6.85], ['há anúncio Clássico deste SKU com e sem o frete grátis rápido: a conta do Clássico é com ele (o envio mais caro)']]);
    /* o anúncio do tipo que hoje custa R$ 79 ou mais tem frete grátis por obrigação: não diz nada da escolha abaixo de R$ 79 (vale o de referência); e o que o Mercado Livre não disse não é "sem" */
    m = await conta([C(false), P(true, { preco: 99 })]); assert.deepStrictEqual(frete(m), [6.85, 6.85]); m = await conta([P(true), C(undefined)]); assert.deepStrictEqual([m.anuncio_de_referencia, frete(m)], ['MLB1000000002', [12.95, 12.95]], 'o Clássico cujo frete o Mercado Livre não disse segue o de referência');
    /* simulando R$ 44,90 num SKU cujo anúncio de referência custa R$ 99: o aviso diz DE QUEM é a conta com o envio comum. O Clássico, que tem anúncio próprio abaixo de R$ 79 com o
       frete grátis ligado, sai com ele — e o aviso não diz o contrário */
    const comum = (m) => m.avisos.filter((a) => /^abaixo de R\$ 79 o frete grátis rápido é opcional/.test(a));
    m = await conta([P(true, { preco: 99 }), C(true)]); assert.deepStrictEqual([m.anuncio_de_referencia, frete(m), comum(m)], ['MLB1000000002', [12.95, 6.85], ['abaixo de R$ 79 o frete grátis rápido é opcional: a conta do Premium é com o envio comum (se for oferecer frete grátis, o envio é o da coluna de R$ 79)']]);
    m = await conta([P(true, { preco: 99 })]); assert.deepStrictEqual([frete(m), comum(m)], [[6.85, 6.85], ['abaixo de R$ 79 o frete grátis rápido é opcional: a conta é com o envio comum (se for oferecer frete grátis, o envio é o da coluna de R$ 79)']], 'nenhum dos dois com anúncio abaixo de R$ 79: o aviso de sempre');
    m = await conta([P(true, { preco: 99 }), C(true), P(true, { id: 'MLB1000000004', preco: 50 })]); assert.deepStrictEqual([frete(m), comum(m)], [[12.95, 12.95], []], 'os dois tipos com o frete grátis ligado abaixo de R$ 79: não há conta com o envio comum pra avisar');
    m = await conta([P(true, { preco: 99 }), C(true)], 89); assert.deepStrictEqual(comum(m), [], 'de R$ 79 pra cima não há o que avisar'); m = await conta([C(false), P(true)]); assert.deepStrictEqual(comum(m), [], 'o anúncio de referência abaixo de R$ 79 já diz a escolha dele: não é simulação, não há o que avisar');
    /* o caminho de volta (precoPelaMargem, "a quanto vender pra dar X%"): a PREVISÃO usa o frete do mesmo tipo que a conta confirmada. Com o frete grátis só no Clássico (o de
       referência), a previsão do Premium saía pelo envio do Clássico e o preço vinha mais alto que o necessário — R$ 48,90 onde R$ 35,90 já dava os 30% (Codex #2610).
       O menor preço que dá o lucro pedido é conferido contra a conta feita preço a preço, nos dois tipos, em toda combinação */
    {
      const comTarifa = (anuncios, pct) => async (caminho) => { const t = /^\/sites\/MLB\/listing_prices\?price=([\d.]+)&listing_type_id=(gold_special|gold_pro)&/.exec(caminho); return t ? { corpo: [{ listing_type_id: t[2], sale_fee_amount: Math.round(Number(t[1]) * pct) / 100, sale_fee_details: { percentage_fee: pct, fixed_fee: 0 } }] } : mlFalso(anuncios)(caminho); };
      const base = { sku: 'K10G', custo: 10, pesoG: 200, aliquota: { valor: 8, fonte: 'painel' }, dia: '2026-12-30' }, PRECO = require('../lib/preco-pela-margem'); let casos = 0;
      for (const anuncios of [[C(true), P(false)], [C(false), P(true)], [P(true), C(false)], [C(true), P(true)], [C(false), P(false)], [P(true, { preco: 99 }), C(true)]]) for (const alvo of [20, 30, 40]) {
        const calc = MARGEM.criar({ pedirML: comTarifa(anuncios, 15) }), r = (await calc.precoPelaMargem(Object.assign({ alvo, em: 'pct', canais: ['ml'] }, base))).canais.ml;
        for (const nome of ['classico', 'premium']) {
          let menor = null; for (let q = PRECO.finalNoventa(base.custo); menor == null && q < 400; q = Math.round((q + 1) * 100) / 100) if ((await calc.doProduto(Object.assign({ precos: { ml: q } }, base))).canais.ml[nome].mc_pct >= alvo) menor = q;
          assert.ok(menor != null, 'o teste achou o menor preço'); assert.strictEqual(r[nome].ok ? r[nome].preco_por : null, menor, nome + ' a ' + alvo + '% com ' + JSON.stringify(anuncios.map((a) => [a.tipo, a.preco, a.gratis]))); casos++;
        }
      }
      assert.strictEqual(casos, 36);
      const r = (await MARGEM.criar({ pedirML: comTarifa([C(true), P(false)], 15) }).precoPelaMargem(Object.assign({ alvo: 30, em: 'pct', canais: ['ml'] }, base))).canais.ml;
      assert.deepStrictEqual([r.premium.preco_por, r.premium.mc_pct >= 30 && r.premium.mc_pct < 31, r.classico.preco_por > r.premium.preco_por], [35.9, true, true], 'o caso do Codex: o Premium (sem frete grátis) a R$ 35,90; o Clássico (com) precisa de mais');
    }
    /* o Flex acompanha o tipo: sem o frete grátis, o frete que o comprador paga entra na nota e o imposto pega nele; com ele, não (lib/ml-margem-no-preco › margemNoFlex) */
    const comFlex = async (anuncios) => (await MARGEM.criar({ pedirML: mlFalso(anuncios) }).doProduto({ sku: 'K10G', custo: 10, pesoG: 200, aliquota: { valor: 8, fonte: 'painel' }, dia: '2026-12-30', precos: { ml: 44.9 }, motoboy: { ml: 12 } })).canais.ml;
    const [a, b] = [await comFlex([C(false), P(true)]), await comFlex([C(false), P(false)])]; assert.ok(a.classico.flex.ok && a.premium.flex.ok && b.premium.flex.ok, JSON.stringify([a.classico.flex, a.premium.flex]));
    assert.deepStrictEqual([a.classico.flex.imposto, a.classico.flex.mc, a.premium.flex.imposto[0] < b.premium.flex.imposto[0], a.premium.flex.mc[0] > b.premium.flex.mc[0]], [b.classico.flex.imposto, b.classico.flex.mc, true, true], 'no Flex, o Premium com frete grátis não paga imposto sobre o frete do comprador; o Clássico, que não tem, segue igual');
  }

  _fim = true;
  console.log('✓ frete grátis abaixo de R$ 79: a loja escolhe por tipo (desligado por padrão); a tela mostra o que ela paga de envio com e sem (R$ 12,95 × R$ 6,85 no K10G; os dois valores quando a categoria pode ser das especiais), o pedido e a planilha só levam a escolha quando ela vale, e o lucro da grade usa o frete do anúncio de cada tipo');
})().catch((e) => { console.error(e); process.exit(1); });
