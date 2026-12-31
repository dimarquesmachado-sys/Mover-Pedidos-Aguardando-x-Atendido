'use strict';
/* 31/12/2026 — a VARIAÇÃO EXTRA, sem composição, do kit de um produto com variações (lib/drive-imagens-kit-extra). O dono, criando o kit de 100 lixas: "queria adicionar
   era a possibilidade de eu escolher adicionar 1 variação pra esse anúncio kit … A COMBINAR … variação sem componente" · "escolher em qual dos kit quero adicionar uma
   variação extra sem composição e o nome dela". As rotas de produção das três empresas e a tela de produção; só a rede do Bling é falsa. Marcador estável [KIT-EXTRA]. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const { montar, BOM } = require('./_kit-bling-falso'), E = require('../lib/drive-imagens-kit-extra'), KIT = require('../lib/drive-imagens-kit');
const calado = console.log; console.log = () => {}; const erroDe = console.error; console.error = () => {};
const url = (n) => 'https://lh3.googleusercontent.com/d/' + n, fora = (...n) => ({ imagens: { externas: n.map((x) => ({ link: url(x) })), internas: [] } });
const grava = (c) => (c.midia ? { midia: { imagens: { externas: c.midia.imagens.externa.filter((x) => x.link), internas: [] } } } : {});
const fotosDe = (p) => (((p.midia || {}).imagens || {}).externas || []).map((x) => x.link.split('/').pop());
/* o pacote de 10 lixas (o pai 300) com 3 grãos; `o.igual`: todos com o mesmo preço e o mesmo custo (o caso das lixas de verdade) */
const grao = (id, g, o) => ({ id, codigo: '10-LIXA-' + g, nome: 'Kit 10 Lixas Disco Grão:' + g, formato: 'S', situacao: 'A', preco: o.igual ? 7.89 : 7 + g / 100, unidade: 'UN', gtin: '7891234567895', pesoBruto: o.igual ? 0.2 : 0.2 + g / 1000, pesoLiquido: 0.2,
  dimensoes: { altura: 1, largura: 13, profundidade: 13, unidadeMedida: 1 }, tributacao: { ncm: '6805.20.00' }, marca: 'Vellcro', categoria: { id: 9 }, descricaoCurta: 'Lixa grão ' + g + '.', estrutura: { componentes: [] },
  variacao: { nome: 'GRÃO:' + g, ordem: 1, produtoPai: { id: 300 } }, midia: g === 40 ? fora('g40') : undefined });
function banco(o = {}) {
  const f = (o.graos || [40, 60, 100]).map((g, i) => grao(301 + i, g, o)), b = { 300: Object.assign({ id: 300, codigo: '10-LIXA', nome: 'Kit 10 Lixas Disco', formato: 'V', situacao: 'A', preco: 7.89, marca: '', categoria: { id: 7 }, descricaoCurta: 'Pacote 10-LIXA.',
    tributacao: { ncm: '6805.10.00' }, midia: fora('capa', 'medida'), variacoes: f.map((v) => ({ id: v.id, codigo: v.codigo, nome: v.nome, variacao: v.variacao })) }, o.pai) };
  for (const v of f) b[v.id] = v; return b;
}
const FORN = (o = {}) => [301, 302, 303].map((id, i) => ({ id: i + 1, produto: { id }, fornecedor: { id: 900 }, codigo: 'F' + id, precoCusto: o.igual ? 3 : 3 + i, precoCompra: 3, padrao: true }));
/* o Bling de mentira grava o pai; as variações do kit viram produtos dele, como no de verdade */
const abrirFilhas = (m, mexe) => { let id = 700; return (c) => ({ variacoes: (c.variacoes || []).map((v) => { const n = Object.assign({}, v, { id: id++ }); if (mexe) mexe(n); m().banco[n.id] = n; return { id: n.id, codigo: n.codigo, variacao: n.variacao }; }) }); };
const faz = (pasta, o = {}) => { let m; m = montar(pasta, Object.assign({ banco: banco(o), forn: FORN(o), deforma: abrirFilhas(() => m, o.mexe), torto: grava }, o.rede)); return m; };
const pedido = (k, extra, o) => Object.assign({ vezes: k.vezes, sku: k.sku, nome: k.nome, altura: k.altura, largura: k.largura, profundidade: k.profundidade, variacoes: k.variacoes.map((v) => ({ id: v.id, sku: v.sku, preco: v.preco, peso: v.peso })) }, extra === undefined ? {} : { extra }, o);
const X = (k, o) => Object.assign({ nome: k.extra.nome, sku: k.extra.sku, preco: k.extra.preco == null ? '80' : k.extra.preco, peso: k.extra.peso }, o);
/* o aviso ao robô das lixas (só na empresa dele) é do teste-imagens-kit-robo.js: aqui a extra é conferida sem ele */
const semRobo = (j) => { for (const k of (j && j.kits) || []) { if (k.extra) delete k.extra.robo; delete k.robo; } return j; };
const previa = async (m) => semRobo((await m.pedir('/api/kit-previa', { skuBase: '10-LIXA', vezes: [10] })).j), criar = async (m, q) => (await m.pedir('/api/kit-criar', { skuBase: '10-LIXA', kits: [q] })).j.resultados[0];

(async () => {
  /* ── as contas, sem rede ── */
  assert.deepStrictEqual([E.partes('GRÃO:40'), E.partes(' Grão : A COMBINAR '), E.partes('Cor:Azul;Tamanho:M'), E.partes('Cor:Azul;Verde'), E.partes('Azul'), E.partes(':40'), E.partes('Grão:'), E.partes('A:B:C'), E.partes(null)],
    [{ atributo: 'GRÃO', valor: '40' }, { atributo: 'Grão', valor: 'A COMBINAR' }, null, null, null, null, null, null, null]);
  assert.deepStrictEqual(E.caracteristica(['GRÃO:40', 'Grão:60']), { atributo: 'GRÃO' }, 'a mesma, com outra caixa');
  assert.deepStrictEqual([E.chave('GRÃO: 60') === E.chave('grão:60'), E.chave(' À  Combinar ') === E.chave('A COMBINAR'), E.chave('GRÃO:60') === E.chave('GRÃO:600')], [true, true, false], 'os nomes se comparam sem caixa, sem acento e sem o espaço depois dos dois-pontos');
  assert.match(E.caracteristica(['Cor:Azul;Tamanho:M']).erro, /uma característica só/); assert.match(E.caracteristica([]).erro, /uma característica só/); assert.match(E.caracteristica(['Cor:Azul', 'Tamanho:M']).erro, /todas a mesma característica/);
  assert.deepStrictEqual([E.nomeServe('  A   combinar ', 'GRÃO', ['GRÃO:40']), E.nomeServe('Sortido', 'GRÃO', []), E.nomeServe('40', 'Cor', ['GRÃO:40'])], [{ nome: 'A combinar' }, { nome: 'Sortido' }, { nome: '40' }]);
  for (const [n, pai, diz] of [['', [], /diga o nome/], [null, [], /diga o nome/], ['x'.repeat(41), [], /até 40 letras/], ['A:B', [], /dois-pontos/], ['A;B', [], /ponto e vírgula/], ['à combinar', ['GRÃO:40', 'grão: A COMBINAR'], /já tem a variação "à combinar"/], ['40', ['GRÃO:40'], /já tem a variação "40"/]]) assert.match(E.nomeServe(n, 'GRÃO', pai).erro, diz);
  assert.strictEqual(E.nomeServe('x'.repeat(40), 'GRÃO', []).nome.length, 40);
  /* 31/12 — "A COMBINAR" vira "-COMBINAR" no SKU, sem o "A-" (o dono: "pra economizar letras … pros novos kits, ao invés de vc montar -A-COMBINAR, vc monta assim:
     4x10-AE-8f-225mm-COMBINAR"). Só o "A" que é a palavra inteira antes de COMBINAR; os outros nomes saem como eram */
  assert.deepStrictEqual([E.skuSugerido('100x-LIXA', 'A COMBINAR'), E.skuSugerido('K', ' À  combinar / grão! '), E.skuSugerido('K', '***'), E.skuSugerido('K', '')], ['100x-LIXA-COMBINAR', 'K-COMBINAR-GRAO', '', '']);
  assert.deepStrictEqual(['A COMBINAR', 'a combinar', 'Grãos a combinar', 'A COMBINAR 2', 'COMBINAR', 'LIXA COMBINAR', 'NA COMBINAR', 'A COMBINARIA', 'A-B', 'Sortido'].map((n) => E.skuSugerido('4x10-AE-8f-225mm-PAI', n)),
    ['COMBINAR', 'COMBINAR', 'GRAOS-COMBINAR', 'COMBINAR-2', 'COMBINAR', 'LIXA-COMBINAR', 'NA-COMBINAR', 'A-COMBINARIA', 'A-B', 'SORTIDO'].map((f) => '4x10-AE-8f-225mm-' + f), 'o SKU da extra, nome por nome');
  /* e o SKU sugerido pra "A COMBINAR" é um que a trava da nota segura e que o robô aceita (o marcador de lib/fiscal/lixas-a-combinar) */
  { const M = require('../lib/fiscal/lixas-a-combinar').MARCADOR; for (const kit of ['4x10-AE-8f-225mm-PAI', '10x10-LIXA', 'K10G', '250x-ESPJ', 'X']) assert.ok(M.test(E.skuSugerido(kit, 'A COMBINAR')), kit); }
  /* 31/12 — o dono: "-PAI eu uso só no produto pai mesmo no Bling … As variações eu tiro o -PAI do final": a extra é uma variação. Só o do fim, e só quando sobra SKU antes */
  assert.deepStrictEqual(['20-AE-8F-180mm-PAI', '20-ae-8f-180mm-pai', '10-lisa-PAI-X', 'PAI', '-PAI', 'X-PAI-PAI', 'PAINEL-PAI2'].map((k) => E.skuSugerido(k, 'A COMBINAR')),
    ['20-AE-8F-180mm-COMBINAR', '20-ae-8f-180mm-COMBINAR', '10-lisa-PAI-X-COMBINAR', 'PAI-COMBINAR', '-PAI-COMBINAR', 'X-PAI-COMBINAR', 'PAINEL-PAI2-COMBINAR'], 'a extra sem o -PAI do kit');
  assert.strictEqual(E.skuSugerido('20-AE-PAI', '***'), '', 'sem nome que vire SKU, continua sem sugestão');
  { const a = { id: 900, nome: 'F', custo: 3 };
    assert.strictEqual(E.fornecedor([a, { id: '900', custo: 3 }]), a, 'todas com o mesmo fornecedor e o mesmo custo: é ele');
    assert.match(E.fornecedor([a, { id: 901, custo: 3 }]).motivo, /fornecedores diferentes/); assert.strictEqual(E.fornecedor([a, { id: 900, custo: 4.5 }]).motivo, 'as variações do produto pai têm custos diferentes (de R$ 3,00 a R$ 4,50)');
    assert.deepStrictEqual(E.fornecedor([a, { motivo: 'não li', naoLeu: true }]), { motivo: 'não li', naoLeu: true }); assert.deepStrictEqual(E.fornecedor([a, { motivo: 'sem custo' }]), { motivo: 'sem custo', naoLeu: false }); assert.ok(E.fornecedor([]).motivo && E.fornecedor([a, null]).motivo); }
  { const k = (ps, pesos) => ({ sku: '10x10-LIXA', variacoes: ps.map((preco, i) => ({ preco, peso: pesos[i] })) });
    const G = ['GRÃO:40', 'GRÃO:60'];
    assert.deepStrictEqual(E.sugerir(k([78.9, 78.9], [2, 2.4]), G, G), { pode: true, atributo: 'GRÃO', nome: 'A COMBINAR', sku: '10x10-LIXA-COMBINAR', preco: 78.9, peso: 2.4 }, 'o preço das outras; o peso da mais pesada');
    assert.deepStrictEqual([E.sugerir(k([78.9, 80], [null, null]), G, G).preco, E.sugerir(k([78.9, 80], [null, null]), G, G).peso, E.sugerir(k([null, null], [1, 1]), ['G:1', 'G:2'], ['G:1', 'G:2']).preco], [null, null, null], 'preços diferentes (ou sem preço): em branco, a pessoa diz');
    assert.deepStrictEqual(E.sugerir(k([1], [1]), ['GRÃO:40'], ['GRÃO:40', 'Grão: a combinar']), { pode: true, atributo: 'GRÃO', nome: '', sku: '', preco: 1, peso: 1 }, 'o pai já tem "A COMBINAR" (nem que inativa): a pessoa dá outro nome');
    assert.deepStrictEqual(E.sugerir(k([1], [1]), ['Cor:Azul;Tamanho:M'], ['Cor:Azul;Tamanho:M']), { pode: false, motivo: E.caracteristica(['Cor:Azul;Tamanho:M']).erro });
    for (const todos of [['GRÃO:40', ''], [], undefined]) { const x = E.sugerir(k([1], [1]), ['GRÃO:40'], todos); assert.deepStrictEqual([x.pode, /não consegui ler o nome de todas as variações do produto pai/.test(x.motivo)], [false, true], 'sem o nome de todas as do pai, a extra não é oferecida'); } }
  { const K = { componentesDe: (p) => (p.estrutura && p.estrutura.componentes) || [] }, pai = ['GRÃO:40', 'GRÃO:60'], s = { formato: 'S', estrutura: { componentes: [] } };
    assert.deepStrictEqual([E.ehExtra(K, s, 'GRÃO:A COMBINAR', pai), E.ehExtra(K, s, 'grão: 60', pai), E.ehExtra(K, s, '', pai), E.ehExtra(K, null, 'X:1', pai), E.ehExtra(K, { formato: 'E' }, 'GRÃO:A COMBINAR', pai), E.ehExtra(K, { formato: 'S', estrutura: { componentes: [{}] } }, 'GRÃO:A COMBINAR', pai)],
      [true, false, false, false, false, false], 'sem composição E com um nome que não é de variação do pai; a "Grão: 60" sem composição é defeito; sem o nome não se diz');
    assert.deepStrictEqual([E.ehExtra(K, s, 'GRÃO:A COMBINAR', ['GRÃO:40', '']), E.ehExtra(K, s, 'GRÃO:A COMBINAR', []), E.ehExtra(K, s, 'GRÃO:A COMBINAR', undefined)], [false, false, false], 'faltando o nome de alguma variação do pai, ninguém é dito extra (Codex #2613)'); }
  /* os nomes das variações do pai, resolvidos: o da lista; só o que ela não traz é lido no cadastro; o que não deu pra ler vem vazio */
  { const lidos = [], cad = { 2: { variacao: { nome: 'GRÃO:60' } }, 3: {} }, bling = { buscarProdutoPorId: async (id) => { lidos.push(id); if (id === 4) throw new Error('fora'); return cad[id] || null; } };
    assert.deepStrictEqual([await E.nomesDoPai(bling, { formato: 'V', variacoes: [{ id: 1, variacao: { nome: ' GRÃO:40 ' } }, { id: 2 }, { id: 3 }, { id: 4 }, null, { codigo: 'sem id' }] }), lidos], [['GRÃO:40', 'GRÃO:60', '', ''], [2, 3, 4]]);
    assert.deepStrictEqual(await E.nomesDoPai(bling, { formato: 'S' }), []); }

  for (const pasta of ['girassol-drive-imagens', 'good-drive-imagens', 'amb-drive-imagens']) {
    const T = pasta + ': ';
    /* ── a prévia diz o que a extra seria ── */
    let m = faz(pasta), p = await previa(m), k = p.kits[0];
    assert.deepStrictEqual([k.sku, k.variacoes.map((v) => v.sku), k.extra], ['10x10-LIXA', ['10x10-LIXA-40', '10x10-LIXA-60', '10x10-LIXA-100'], { pode: true, atributo: 'GRÃO', nome: 'A COMBINAR', sku: '10x10-LIXA-COMBINAR', preco: null, peso: 3, custo: null }], T + 'preços e custos diferentes: em branco');
    m = faz(pasta, { igual: true }); p = await previa(m); k = p.kits[0]; assert.deepStrictEqual(k.extra, { pode: true, atributo: 'GRÃO', nome: 'A COMBINAR', sku: '10x10-LIXA-COMBINAR', preco: 78.9, peso: 2, custo: 30 }, T + 'o preço e o custo das outras, quando são um só');
    assert.strictEqual(m.posts.length, 0, T + 'olhar não grava');

    /* ── sem pedir, nada muda: 3 variações, e a resposta de antes ── */
    let r = await criar(m, pedido(k)); assert.deepStrictEqual([r.ok, 'avisos' in r, m.posts[0].variacoes.length, m.gravou.length], [true, false, 3, 3], T + JSON.stringify(r));

    /* ── pedindo: nasce junto, por último, sem composição, com o cadastro das irmãs e a descrição do pai ── */
    m = faz(pasta, { igual: true }); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k)));
    assert.deepStrictEqual([r.ok, r.criado, r.faltas, r.avisos], [true, true, [], []], T + 'criada e conferida; o estoque nasce 0 e não é aviso (nas lixas é assim que fica) — ' + JSON.stringify(r));
    assert.strictEqual(m.posts.length, 1, T + 'um cadastro só, com tudo dentro'); const c = m.posts[0], x = c.variacoes[3];
    assert.deepStrictEqual([c.formato, c.codigo, c.variacoes.length, c.variacoes.slice(0, 3).map((v) => [v.formato, v.estrutura.componentes.length]), c.preco], ['V', '10x10-LIXA', 4, [['E', 1], ['E', 1], ['E', 1]], 78.9], T + 'as outras como sempre');
    assert.deepStrictEqual([x.formato, 'estrutura' in x, x.codigo, x.variacao, x.nome, x.preco, x.unidade, x.volumes, x.itensPorCaixa, x.tipo, x.situacao], ['S', false, '10x10-LIXA-COMBINAR', { nome: 'GRÃO:A COMBINAR', ordem: 4, produtoPai: { cloneInfo: false } }, 'Kit 100 Lixas Disco GRÃO:A COMBINAR', 78.9, 'KIT', 1, 1, 'P', 'A'], T + JSON.stringify(x));
    assert.deepStrictEqual([x.tributacao, x.marca, x.categoria, x.descricaoCurta, x.pesoBruto, x.dimensoes, 'gtin' in x], [{ ncm: '6805.20.00' }, 'Vellcro', { id: 9 }, 'Pacote 10x10-LIXA-COMBINAR.', 2, c.variacoes[0].dimensoes, false], T + 'o fiscal da 1ª variação, a descrição do pai (não a do grão 40), a caixa do kit, sem EAN');
    assert.ok(!('estoque' in x) && !/estoque|saldo|deposito/i.test(Object.keys(x).join(' ')) && m.posts.length === 1 && !m.gravou.some((g) => /estoque/i.test(JSON.stringify(g))), T + 'nada lança estoque nela: nasce 0 no Bling (o dono: "la no bling pro sku deixo o estoque zerado da variacao a combinar")');
    assert.deepStrictEqual(m.gravou.map((g) => [g[2].codigo, g[2].precoCusto, g[2].fornecedor.id]), [['10x10-LIXA-40', 30, 900], ['10x10-LIXA-60', 30, 900], ['10x10-LIXA-100', 30, 900], ['10x10-LIXA-COMBINAR', 30, 900]], T + 'o fornecedor das irmãs, quando é um só');
    /* de novo: já existe, nada é criado; e a prévia do kit que já existe diz a extra sem avisar */
    r = await criar(m, pedido(k, X(k))); assert.ok(r.jaExiste && m.posts.length === 1, T + JSON.stringify(r));
    r = (await previa(m)).kits[0]; assert.deepStrictEqual([r.jaExiste, r.naoAcerta, r.acertar, r.aviso, r.extras, r.produtos, 'extra' in r], [true, null, [], null, ['GRÃO:A COMBINAR'], 5, false], T + JSON.stringify(r));
    r = (await m.pedir('/api/kit-corrigir', { skuBase: '10-LIXA', sku: '10x10-LIXA', vezes: 10 })).j; assert.ok(r.ok && !r.mudou.length && r.aviso === null, T + JSON.stringify(r));

    /* ── as fotos: a extra não segura as do pai do kit, e leva as do produto pai ── */
    assert.strictEqual((await previa(m)).kits[0].semFotos, 5, T + 'o kit, as 3 e a extra, sem foto');
    r = (await m.pedir('/api/kit-fotos', { skuBase: '10-LIXA', sku: '10x10-LIXA', vezes: 10, desde: 0 })).j; assert.deepStrictEqual([r.total, r.itens.map((i) => [i.qual, i.copiadas || i.semFoto || i.erro])], [5, [['10x10-LIXA', 2], ['GRÃO:40', 1], ['GRÃO:60', 2], ['GRÃO:100', 2], ['GRÃO:A COMBINAR', 2]]], T + JSON.stringify(r));
    assert.deepStrictEqual(fotosDe(Object.values(m.banco).find((q) => q.codigo === '10x10-LIXA-COMBINAR')), ['capa', 'medida'], T + 'as do produto pai');
    assert.strictEqual((await previa(m)).kits[0].semFotos, 0, T + 'copiadas: ninguém mais sem foto');

    /* ── preços e custos diferentes: a pessoa diz o preço; sem fornecedor, e fica dito (não é falta) ── */
    m = faz(pasta); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k, { nome: 'Sortido', sku: 'SORT-100', preco: '70,5', ean: BOM })));
    assert.deepStrictEqual([r.ok, r.faltas, r.avisos.length, r.avisos[0]], [true, [], 1, 'A variação "Sortido" ficou sem fornecedor: as variações do produto pai têm custos diferentes (de R$ 3,00 a R$ 5,00).'], T + JSON.stringify(r));
    assert.deepStrictEqual([m.posts[0].variacoes[3].codigo, m.posts[0].variacoes[3].variacao.nome, m.posts[0].variacoes[3].preco, m.posts[0].variacoes[3].gtin, m.posts[0].preco, m.gravou.length], ['SORT-100', 'GRÃO:Sortido', 70.5, BOM, 70.5, 3], T + 'o nome e o SKU que a pessoa deu; o preço do kit é o menor de todas, a extra incluída');

    /* ── o que não serve, não cria ── */
    m = faz(pasta, { igual: true }); k = (await previa(m)).kits[0];
    for (const [q, diz] of [[X(k, { nome: '' }), /^diga o nome da variação extra$/], [X(k, { nome: 'A:B' }), /dois-pontos/], [X(k, { nome: '60' }), /já tem a variação "60"/], [X(k, { nome: ' 100 ' }), /já tem a variação "100"/], [X(k, { sku: '' }), /^A COMBINAR: SKU vazio/], [X(k, { sku: '10x10-LIXA-60' }), /não pode ter o SKU de outra variação: 10x10-LIXA-60/],
      [X(k, { sku: '10x10-lixa' }), /igual ao de uma variação/], [X(k, { sku: '10-LIXA' }), /^A COMBINAR: o SKU do kit não pode ser o do produto pai/], [X(k, { preco: '' }), /^A COMBINAR: falta o preço/], [X(k, { ean: '123' }), /^A COMBINAR: o código de barras não confere/],
      [X(k, { ean: '7891234567895' }), /^A COMBINAR: esse código de barras é o do 10-LIXA-40/], ['sim', /não dá pra entender/], [[1], /não dá pra entender/]]) { r = await criar(m, pedido(k, q)); assert.match(r.erro, diz, T + JSON.stringify(q)); }
    r = await criar(m, Object.assign(pedido(k, X(k, { ean: BOM })), { variacoes: k.variacoes.map((v, i) => ({ id: v.id, sku: v.sku, preco: v.preco, peso: v.peso, ean: i ? '' : BOM })) })); assert.match(r.erro, /duas variações com o mesmo código de barras/, T + 'o EAN de uma irmã');
    assert.strictEqual(m.posts.length, 0, T + 'nada foi ao Bling');
    /* o kit que não pode nascer porque o SKU de uma variação já é de outro produto: a prévia não oferece a extra */
    { const m2 = faz(pasta, { igual: true }); m2.banco[80] = { id: 80, codigo: '10x10-LIXA-60', formato: 'S' }; const k2 = (await previa(m2)).kits[0]; assert.deepStrictEqual([k2.jaExiste, /Já existe no Bling: 10x10-LIXA-60/.test(k2.naoAcerta), 'extra' in k2], [true, true, false], T + JSON.stringify(k2.extra)); }
    /* o SKU da extra já é de outro produto: nada nasce */
    m.banco[80] = { id: 80, codigo: '10x10-LIXA-COMBINAR', formato: 'S' }; r = await criar(m, pedido(k, X(k))); assert.ok(r.jaExiste && /10x10-LIXA-COMBINAR já existe no Bling — não criei nada/.test(r.erro) && !m.posts.length, T + JSON.stringify(r));
    /* o pai com duas características: a prévia diz que não entra, e o pedido forçado é recusado */
    m = faz(pasta, { igual: true, graos: [40, 60] }); for (const id of [301, 302]) { m.banco[id].variacao.nome += ';Cor:Azul'; } m.banco[300].variacoes.forEach((v) => { v.variacao = m.banco[v.id].variacao; });
    k = (await previa(m)).kits[0]; assert.deepStrictEqual([k.extra.pode, /uma característica só/.test(k.extra.motivo)], [false, true], T + JSON.stringify(k.extra));
    r = await criar(m, pedido(k, { nome: 'A COMBINAR', sku: 'X-1', preco: 10 })); assert.ok(/uma característica só/.test(r.erro) && !m.posts.length, T + JSON.stringify(r));
  }

  /* ── o Bling não fez o que foi pedido: é aviso de conferência, não sucesso ── */
  const com = async (mexe, o) => { const m = faz('girassol-drive-imagens', Object.assign({ igual: true, mexe }, o)), k = (await previa(m)).kits[0]; return [await criar(m, pedido(k, X(k))), m]; };
  let [r] = await com((n) => { if (/COMBINAR/.test(n.codigo)) n.estrutura = { componentes: [{ produto: { id: 301 }, quantidade: 10 }] }; }); assert.deepStrictEqual([r.criado, r.ok, r.faltas], [true, false, ['A COMBINAR: ficou com composição, e era pra ficar sem']]);
  [r] = await com((n) => { if (/COMBINAR/.test(n.codigo)) n.formato = 'E'; }); assert.deepStrictEqual(r.faltas, ['A COMBINAR: ficou com composição, e era pra ficar sem']);
  [r] = await com((n) => { if (/COMBINAR/.test(n.codigo)) n.variacao = { nome: 'GRÃO:COMBINAR' }; }); assert.deepStrictEqual(r.faltas, ['A COMBINAR: ficou com o nome "GRÃO:COMBINAR", e não "GRÃO:A COMBINAR"']);
  [r] = await com((n) => { if (/COMBINAR/.test(n.codigo)) n.preco = 70; }); assert.deepStrictEqual(r.faltas, ['A COMBINAR: o Bling gravou o preço R$ 70,00, e não R$ 78,90']);
  [r] = await com((n) => { if (/COMBINAR/.test(n.codigo)) n.unidade = 'UN'; }); assert.deepStrictEqual(r.faltas, ['A COMBINAR: unidade ficou UN, e não KIT']);
  [r] = await com((n) => { if (/COMBINAR/.test(n.codigo)) n.codigo = 'OUTRO'; }); assert.deepStrictEqual(r.faltas, ['A COMBINAR: não achei a 10x10-LIXA-COMBINAR no kit criado']);
  /* o Bling engoliu a extra: a conta das variações acusa */
  { let m; const f = abrirFilhas(() => m); m = montar('girassol-drive-imagens', { banco: banco({ igual: true }), forn: FORN({ igual: true }), deforma: (c) => f(Object.assign({}, c, { variacoes: c.variacoes.slice(0, 3) })) }); const k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k)));
    assert.deepStrictEqual([r.criado, r.ok, r.faltas], [true, false, ['ficou com 3 variações, e não 4', 'A COMBINAR: não achei a 10x10-LIXA-COMBINAR no kit criado']]); }
  /* o Bling devolveu vazio no lugar da extra */
  { const m = faz('girassol-drive-imagens', { igual: true, rede: { antes: (me, u) => (me === 'GET' && /\/produtos\/703$/.test(u.pathname) ? [200, { data: null }] : null) } }), k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k))); assert.deepStrictEqual([r.criado, r.ok, r.faltas], [true, false, ['A COMBINAR: o Bling não devolveu a variação']]); }
  /* o cadastro lido de cada variação não traz o nome dela (acontece no Bling de verdade): vale o da lista do kit — na conferência, na prévia do kit que já existe e nas fotos */
  { let m, id = 700; const d = (c) => ({ variacoes: c.variacoes.map((v) => { const n = Object.assign({}, v, { id: id++ }); delete n.variacao; m.banco[n.id] = n; return { id: n.id, codigo: n.codigo, variacao: v.variacao }; }) });
    m = montar('girassol-drive-imagens', { banco: banco({ igual: true }), forn: FORN({ igual: true }), deforma: d, torto: grava }); const k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k))); assert.deepStrictEqual([r.ok, r.faltas], [true, []], JSON.stringify(r));
    r = (await previa(m)).kits[0]; assert.deepStrictEqual([r.extras, r.aviso, r.produtos], [['GRÃO:A COMBINAR'], null, 5], JSON.stringify(r));
    r = (await m.pedir('/api/kit-fotos', { skuBase: '10-LIXA', sku: '10x10-LIXA', vezes: 10, desde: 0 })).j; assert.deepStrictEqual([r.itens[0].copiadas, r.itens[4].copiadas], [2, 2], JSON.stringify(r)); }
  /* não deu pra ler a extra de volta, ou o fornecedor dela não gravou: fica dito */
  { const m = faz('girassol-drive-imagens', { igual: true, rede: { antes: (me, u) => (me === 'GET' && /\/produtos\/703$/.test(u.pathname) ? [500, {}] : null) } }), k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k))); assert.ok(r.criado && !r.ok && r.faltas.length === 1 && /^A COMBINAR: não consegui conferir/.test(r.faltas[0]), JSON.stringify(r)); }
  { const m = faz('girassol-drive-imagens', { igual: true, rede: { antes: (me, u) => (me === 'GET' && u.pathname.includes('/fornecedores') && u.searchParams.get('idProduto') === '302' ? [500, {}] : null) } }), k = (await previa(m)).kits[0]; assert.strictEqual(k.extra.custo, null, 'não leu o fornecedor de uma: não há custo pra dizer');
    r = await criar(m, pedido(k, X(k))); assert.ok(r.criado && !r.ok && r.faltas.length === 1 && /^GRÃO:60: Sem fornecedor: não consegui ler/.test(r.faltas[0]) && /^A variação "A COMBINAR" ficou sem fornecedor: não consegui ler o fornecedor do 10-LIXA-60/.test(r.avisos[0]) && m.gravou.length === 2, JSON.stringify(r)); }

  /* ── no kit que já existe: a "Grão:60" SEM composição continua sendo defeito; a extra, não ── */
  { const [, m] = await com(); const f = Object.values(m.banco).find((q) => q.codigo === '10x10-LIXA-60'); f.estrutura = { componentes: [] }; f.formato = 'S';
    r = (await previa(m)).kits[0]; assert.deepStrictEqual([r.extras, /^GRÃO:60: não é 10 x uma variação ativa/.test(r.aviso), r.produtos], [['GRÃO:A COMBINAR'], true, 3], JSON.stringify(r));
    r = (await m.pedir('/api/kit-fotos', { skuBase: '10-LIXA', sku: '10x10-LIXA', vezes: 10, desde: 0 })).j; assert.match(r.itens[0].semFoto, /tem variação que não é 10 x uma do 10-LIXA \(GRÃO:60\)/, 'só a quebrada segura as fotos do pai do kit'); assert.strictEqual(r.itens[4].copiadas, 2); }

  /* ── Codex #2613: a LISTA do produto pai não traz o nome das variações (só o cadastro de cada uma traz). A extra continua extra, e a "GRÃO:60" que perdeu a composição
        continua sendo defeito — na prévia e nas fotos ── */
  { const m = faz('girassol-drive-imagens', { igual: true }); m.banco[300].variacoes = m.banco[300].variacoes.map((v) => ({ id: v.id, codigo: v.codigo }));
    let k = (await previa(m)).kits[0]; assert.deepStrictEqual([k.extra.pode, k.extra.nome], [true, 'A COMBINAR'], JSON.stringify(k.extra)); r = await criar(m, pedido(k, X(k))); assert.deepStrictEqual([r.ok, r.faltas], [true, []], JSON.stringify(r));
    r = (await previa(m)).kits[0]; assert.deepStrictEqual([r.extras, r.aviso, r.produtos], [['GRÃO:A COMBINAR'], null, 5], JSON.stringify(r));
    const f = Object.values(m.banco).find((q) => q.codigo === '10x10-LIXA-60'); f.estrutura = { componentes: [] }; f.formato = 'S';
    r = (await previa(m)).kits[0]; assert.deepStrictEqual([r.extras, /^GRÃO:60: não é 10 x uma variação ativa/.test(r.aviso), r.produtos], [['GRÃO:A COMBINAR'], true, 3], 'a que perdeu a composição não vira extra: ' + JSON.stringify(r));
    r = (await m.pedir('/api/kit-fotos', { skuBase: '10-LIXA', sku: '10x10-LIXA', vezes: 10, desde: 0 })).j; assert.deepStrictEqual([/tem variação que não é 10 x uma do 10-LIXA \(GRÃO:60\)/.test(r.itens[0].semFoto), /não é 10 x uma variação/.test(r.itens[2].semFoto), r.itens[4].copiadas], [true, true, 2], 'nas fotos também: ' + JSON.stringify(r.itens)); }
  /* a lista traz o nome e o cadastro de cada variação do pai não: vale o da lista */
  { const m = faz('girassol-drive-imagens', { igual: true }); for (const id of [301, 302, 303]) delete m.banco[id].variacao; const k = (await previa(m)).kits[0]; assert.deepStrictEqual([k.extra.pode, k.extra.nome, k.variacoes.map((v) => v.nome)], [true, 'A COMBINAR', ['GRÃO:40', 'GRÃO:60', 'GRÃO:100']], JSON.stringify(k.extra)); }
  /* o nome de uma variação do pai que não dá pra saber (inativa, sem nome na lista nem no cadastro): ninguém é dito extra, e a extra não é oferecida nem aceita */
  { const [, m] = await com(); m.banco[304] = { id: 304, codigo: '10-LIXA-220', formato: 'S', situacao: 'I', estrutura: { componentes: [] } }; m.banco[300].variacoes.push({ id: 304, codigo: '10-LIXA-220' });
    r = (await previa(m)).kits[0]; assert.deepStrictEqual([r.extras, /GRÃO:A COMBINAR: não é 10 x uma variação ativa/.test(r.aviso), r.produtos], [[], true, 3], JSON.stringify(r));
    r = (await m.pedir('/api/kit-fotos', { skuBase: '10-LIXA', sku: '10x10-LIXA', vezes: 10, desde: 0 })).j; assert.deepStrictEqual([/tem variação que não é 10 x uma do 10-LIXA \(GRÃO:A COMBINAR\)/.test(r.itens[0].semFoto), /não é 10 x uma variação/.test(r.itens[4].semFoto)], [true, true], JSON.stringify(r.itens));
    const k = (await m.pedir('/api/kit-previa', { skuBase: '10-LIXA', vezes: [2] })).j.kits[0]; assert.deepStrictEqual([k.extra.pode, /não consegui ler o nome de todas as variações do produto pai/.test(k.extra.motivo)], [false, true], JSON.stringify(k.extra));
    const antes = m.posts.length; r = await criar(m, pedido(k, { nome: 'A COMBINAR', sku: '20-LIXA-A-COMBINAR', preco: 15.78 })); assert.ok(/não consegui ler o nome de todas as variações do produto pai/.test(r.erro) && m.posts.length === antes, JSON.stringify(r)); }
  /* a variação INATIVA do pai que já se chama "A COMBINAR": a extra precisa de outro nome (senão seria lida, depois, como defeito) */
  { const m = faz('girassol-drive-imagens', { igual: true }); m.banco[304] = { id: 304, codigo: '10-LIXA-AC', formato: 'S', situacao: 'I', estrutura: { componentes: [] }, variacao: { nome: 'GRÃO: A Combinar' } }; m.banco[300].variacoes.push({ id: 304, codigo: '10-LIXA-AC', variacao: m.banco[304].variacao });
    const k = (await previa(m)).kits[0]; assert.deepStrictEqual([k.extra.pode, k.extra.nome, k.extra.sku, k.variacoes.length], [true, '', '', 3], JSON.stringify(k.extra));
    r = await criar(m, pedido(k, { nome: 'A COMBINAR', sku: 'X-AC', preco: 78.9 })); assert.ok(/já tem a variação "A COMBINAR"/.test(r.erro) && !m.posts.length, JSON.stringify(r));
    r = await criar(m, pedido(k, { nome: 'Sortido', sku: 'X-SORT', preco: 78.9 })); assert.ok(r.ok && m.posts[0].variacoes[3].variacao.nome === 'GRÃO:Sortido', JSON.stringify(r)); }

  /* ── a tela de produção: a linha da extra, o pedido, a pergunta e o resultado ── */
  const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'drive-imagens-kit-tela.html'), 'utf8'), tem = (re, o) => assert.ok(re.test(html), 'a tela: ' + o);
  { const fonte = /const skuDaExtra=[\s\S]*?\n(?=function extra\()/.exec(html)[0], sku = new Function(fonte + ';return skuDaExtra')();
    for (const [kit, n] of [['100x-LIXA', 'A COMBINAR'], ['K', ' À  combinar / grão! '], ['K', '***'], ['K', ''], ['10-AE-8f', 'Sortido 2'], ['20-AE-8F-180mm-PAI', 'A COMBINAR'], ['20-ae-pai', 'Sortido'], ['10-lisa-PAI-X', 'A COMBINAR'], ['-PAI', 'A COMBINAR'], ['PAI', 'A COMBINAR'], ['20-AE-PAI', '***']]) assert.strictEqual(sku(kit, n), E.skuSugerido(kit, n), 'o SKU que a tela sugere é o do servidor: ' + kit + ' + ' + n);
    assert.strictEqual(sku('4x10-AE-8f-225mm-PAI', 'A COMBINAR'), '4x10-AE-8f-225mm-COMBINAR', 'a tela também tira o -PAI do kit e o "A-" do COMBINAR');
    for (const n of ['a combinar', 'Grãos a combinar', 'A COMBINAR 2', 'COMBINAR', 'NA COMBINAR', 'A COMBINARIA', 'A-B']) assert.strictEqual(sku('4x10-AE-8f-225mm-PAI', n), E.skuSugerido('4x10-AE-8f-225mm-PAI', n), 'a tela e o servidor, com o nome ' + n);
    /* a função da tela, com uma página de mentira: desmarcada e escondida; marcada, aparece; o SKU acompanha o nome até a pessoa mexer nele */
    const fn = /function extra\(c,q,k\)\{[\s\S]*?\n(?=function el\()/.exec(html)[0], feitos = [];
    const el = (t, cl, tx) => { const e = { tag: t, className: cl || '', textContent: tx == null ? '' : tx, dataset: {}, value: '', hidden: false, filhos: [], append(...f) { e.filhos.push(...f); } }; feitos.push(e); return e; };
    const kitSku = { value: '10x10-LIXA' }, primeira = { value: '65,00' }, q = { filhos: [], append(...f) { q.filhos.push(...f); }, querySelector: () => primeira }, c = { querySelector: () => kitSku };
    const roda = (X2) => { feitos.length = 0; q.filhos.length = 0; new Function('el', 'valor', 'c', 'q', 'k', fonte + fn + ';extra(c,q,k)')(el, (k2, n) => (n === 'preco' && k2[n] != null ? k2[n].toFixed(2).replace('.', ',') : k2[n] == null ? '' : String(k2[n])), c, q, { extra: X2 }); return feitos; };
    assert.strictEqual(roda(undefined).length, 0, 'kit sem a opção: nada na tela'); let es = roda({ pode: false, motivo: 'não entra' }); assert.deepStrictEqual([es.length, es[0].textContent, q.filhos.length], [1, 'Variação extra: não entra.', 1]);
    es = roda({ pode: true, atributo: 'GRÃO', nome: 'A COMBINAR', sku: '10x10-LIXA-COMBINAR', preco: 78.9, peso: 2, custo: 30 }); const por = (a) => es.find((e) => e.dataset.x === a), marca = es.find((e) => e.dataset.extra), linha = es.find((e) => e.className === 'linha'), nota = es.find((e) => e.className === 'nota');
    assert.deepStrictEqual([marca.type, !!marca.checked, linha.hidden, nota.hidden, ['nome', 'sku', 'preco', 'peso', 'ean'].map((a) => por(a).value), por('preco').dataset.v, por('nome').maxLength], ['checkbox', false, true, true, ['A COMBINAR', '10x10-LIXA-COMBINAR', '78,90', '2', ''], 'preco', 40], 'desmarcada e escondida; o preço entra no "preço de todas"');
    assert.strictEqual(nota.textContent, 'Entra como "GRÃO: A COMBINAR" · custo R$ 30,00. Sem composição: no Bling o estoque dela nasce 0.');
    marca.checked = true; marca.onchange(); assert.deepStrictEqual([linha.hidden, nota.hidden], [false, false]);
    por('nome').value = 'Sortido'; por('nome').oninput(); assert.deepStrictEqual([por('sku').value, /"GRÃO: Sortido"/.test(nota.textContent)], ['10x10-LIXA-SORTIDO', true], 'o SKU acompanha o nome');
    por('sku').value = 'MEU-SKU'; por('nome').value = 'Outro'; por('nome').oninput(); assert.strictEqual(por('sku').value, 'MEU-SKU', 'o SKU que a pessoa escreveu não é trocado');
    let chamou = 0; por('preco').oninput = () => { chamou++; }; por('preco').value = '99'; marca.checked = false; marca.onchange(); assert.deepStrictEqual([linha.hidden, por('preco').value, chamou], [true, '65,00', 1], 'desmarcada, o preço dela volta a acompanhar as outras'); }
  tem(/\[hidden\]\{display:none!important\}/, 'o que está escondido some mesmo dentro de uma linha'); tem(/q\.append\(d\)\}\);extra\(c,q,k\);c\.append\(q\);if\(k\.variacoes\.length>1\)precoPraTodas\(c,q\)\}/, 'a linha da extra entra na lista das variações, antes do "preço de todas"');
  tem(/const ex=c\.querySelector\('\[data-extra\]'\);if\(ex&&ex\.checked\)\{o\.extra=\{\};c\.querySelectorAll\('\[data-x\]'\)\.forEach\(x=>o\.extra\[x\.dataset\.x\]=x\.value\.trim\(\)\)\}return o\}\);/, 'só vai no pedido quando está marcada');
  tem(/\(k\.extra\?' e a extra "'\+k\.extra\.nome\+'", sem composição':''\)/, 'a pergunta antes de criar diz a extra'); tem(/if\(x\.criado&&x\.avisos\)x\.avisos\.forEach\(t=>cs\[i\]\.append\(el\('div','av',t\)\)\);/, 'os avisos (o estoque) aparecem no kit criado');
  tem(/querySelectorAll\('\[data-c\],\[data-x\],\[data-extra\],\[data-v\],\[data-todas\],\[data-fotos\]'\)\.forEach\(e=>e\.disabled=true\)/, 'criado o kit, a extra trava junto'); tem(/const n=1\+\(kits\[i\]\.variacoes\|\|\[\]\)\.length\+\(kits\[i\]\.extra\?1:0\),/, 'a conta das fotos inclui a extra');
  tem(/else\{if\(k\.extras&&k\.extras\.length\)c\.append\(el\('div','nota','Variação extra, sem composição: '\+k\.extras\.join\(', '\)\+'\.'\)\);if\(k\.robo\)roboDoKit\(c,k\);acertar\(c,k\);/, 'o kit que já existe diz a extra (e, logo abaixo, o que o robô das lixas sabe dela)');
  /* 31/12 — no celular o SKU de cada variação aparece INTEIRO (o fim dele é o grão: "100-AE-8F-180mm-G150"). Com 412 px de tela o preço e o peso cabiam ao lado e deixavam o
     campo com 150 px. A largura mínima dele dá pro SKU, sem nunca tirar o preço do lado; a prova de verdade é no navegador (está no PR), aqui fica o que não pode se perder */
  tem(/const CAMPOS_VAR=\[\['sku','SKU','c8'\],\['preco','Preço R\$','c2'\],/, 'o SKU da variação usa a largura dele (c8), com o preço ao lado');
  { const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1], px = (re) => Number((re.exec(css) || [])[1]);
    const c8 = /\.c8\{flex:1;min-width:min\((\d+)px,calc\(100% - (\d+)px\)\)\}/.exec(css); assert.ok(c8, 'a tela: a largura mínima do SKU da variação');
    assert.ok(Number(c8[1]) >= 206, 'cabe um SKU de 20 letras (188 px de texto na fonte mais larga medida, mais a borda do campo)');
    assert.strictEqual(Number(c8[2]), px(/\.c2\{width:(\d+)px\}/) + px(/\.linha\{display:flex;gap:(\d+)px/), 'e nunca tira o preço do lado: o que fica pra ele é a largura dele mais o espaço entre os campos');
    assert.ok(px(/\.c7\{flex:2;min-width:min\((\d+)px,100%\)\}/) >= 272, 'o SKU da variação extra ("…-A-COMBINAR", 26 letras) também, sem passar da largura da tela'); }
  assert.ok(typeof KIT.criar === 'function');
  console.log = calado; console.error = erroDe; console.log('✓ variação extra, sem composição, no kit com variações: a pessoa escolhe o kit e o nome (vem "A COMBINAR"); nasce junto com as outras, conferida; no Bling o estoque dela nasce 0 e nada é lançado; no kit que já existe não é aviso e leva as fotos do produto pai'); process.exit(0);
})().catch((e) => { console.log = calado; console.error = erroDe; console.error(e); process.exit(1); });
