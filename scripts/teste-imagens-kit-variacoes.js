'use strict';
/* 28/12/2026 — o kit de um pai COM VARIAÇÕES (lib/drive-imagens-kit-variacoes). O dono: "Dentro desse kit, eu tenho q criar as variações, e transformar essas variações em
   componentes, e daí com as 10 unidades referenciando a 1 da variação lá do produto simples, do grão 40". As rotas e a tela de produção das três; só a rede do Bling é falsa. */
const assert = require('assert'), { montar, BOM } = require('./_kit-bling-falso'), V = require('../lib/drive-imagens-kit-variacoes');
const calado = console.log; console.log = () => {}; const erroDe = console.error; console.error = () => {};
const grao = (id, g, o) => Object.assign({ id, codigo: '1x-LIXA-' + g, nome: 'Lixa Disco Grão:' + g, formato: 'S', situacao: 'A', preco: 1.5 + g / 1000, unidade: 'UN', gtin: '7891234567895', pesoBruto: 0.01, pesoLiquido: 0.01,
  dimensoes: { altura: 0.5, largura: 12, profundidade: 12, unidadeMedida: 1 }, tributacao: { ncm: '6805.20.00' }, estrutura: { componentes: [] }, variacao: { nome: 'Grão:' + g, ordem: 1, produtoPai: { id: 300 } } }, o);
const banco = (o) => { const f = [grao(301, 40), grao(302, 60), grao(303, 100)]; const b = { 300: Object.assign({ id: 300, codigo: '1x-LIXA', nome: 'Lixa Disco', formato: 'V', situacao: 'A', preco: 1.5, marca: 'Girassol', categoria: { id: 9 }, tributacao: { ncm: '6805.20.00' }, variacoes: f.map((v) => ({ id: v.id, codigo: v.codigo, nome: v.nome, variacao: v.variacao })) }, o) }; for (const v of f) b[v.id] = v; return b; };
const FORN = () => [{ id: 1, produto: { id: 301 }, fornecedor: { id: 900 }, codigo: 'A', precoCusto: 0.4, precoCompra: 0.4, padrao: true }, { id: 2, produto: { id: 300 }, fornecedor: { id: 900 }, codigo: 'P', precoCusto: 0.5, precoCompra: 0.5, padrao: true }];
/* o Bling de mentira grava o pai; as variações do kit viram produtos dele, como no de verdade */
const abrirFilhas = (m) => { let id = 700; return (c) => ({ variacoes: (c.variacoes || []).map((v) => { const n = Object.assign({}, v, { id: id++ }); m().banco[n.id] = n; return { id: n.id, codigo: n.codigo, variacao: n.variacao }; }) }); };
const faz = (pasta, o = {}) => { let m; m = montar(pasta, Object.assign({ banco: banco(o.pai), forn: FORN(), deforma: abrirFilhas(() => m) }, o)); return m; };
const pedido = (k, o, vs) => Object.assign({ vezes: k.vezes, sku: k.sku, nome: k.nome, altura: k.altura, largura: k.largura, profundidade: k.profundidade, variacoes: vs || k.variacoes.map((v) => ({ id: v.id, sku: v.sku, preco: v.preco, peso: v.peso })) }, o);
(async () => {
  assert.strictEqual(V.tituloDaVariacao('x'.repeat(130), { variacao: { nome: 'Grão:40' } }).length, 120);
  for (const pasta of ['girassol-drive-imagens', 'good-drive-imagens', 'amb-drive-imagens']) {
    const T = pasta + ': '; let m = faz(pasta), r = (await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10, 250] })).j; const [k, g] = r.kits;
    assert.deepStrictEqual([k.sku, k.nome, r.base.variacoes], ['10x-LIXA', 'Kit 10 Lixa Disco', 3], T + JSON.stringify(r));
    assert.deepStrictEqual(k.variacoes.map((v) => [v.sku, v.nome, v.doPai, v.preco, v.peso, v.custo]), [['10x-LIXA-40', 'Grão:40', '1x-LIXA-40', 15.4, 0.1, 4], ['10x-LIXA-60', 'Grão:60', '1x-LIXA-60', 15.6, 0.1, 5], ['10x-LIXA-100', 'Grão:100', '1x-LIXA-100', 16, 0.1, 5]], T + 'cada variação com o preço, o peso e o custo dela; sem fornecedor próprio, o do pai');
    assert.deepStrictEqual([[k.altura, k.largura, k.profundidade], k.semCaixa, [g.altura, g.semCaixa]], [[5, 12, 12], false, [null, true]], T + 'empilhado; 250 dá 1,25 m: fica em branco'); assert.strictEqual(m.posts.length, 0);

    r = (await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [pedido(k)] })).j.resultados[0]; assert.ok(r.ok, T + JSON.stringify(r)); assert.strictEqual(m.posts.length, 1, 'um produto só, com as variações dentro');
    const p = m.posts[0]; assert.deepStrictEqual([p.formato, p.estrutura, p.codigo, p.unidade, p.variacoes.length], ['V', undefined, '10x-LIXA', 'KIT', 3]);
    assert.deepStrictEqual(p.variacoes.map((v) => [v.formato, v.codigo, v.estrutura.componentes.map((c) => [c.produto.id, c.quantidade]), v.variacao]), [40, 60, 100].map((gr, i) => ['E', '10x-LIXA-' + gr, [[301 + i, 10]], { nome: 'Grão:' + gr, ordem: i + 1, produtoPai: { cloneInfo: false } }]), T + '10 do grão 40, no grão 40');
    assert.strictEqual(p.variacoes[0].nome, 'Kit 10 Lixa Disco Grão:40'); assert.ok(!JSON.stringify(p).includes('7891234567895'), T + 'o EAN do pai nunca vai');
    assert.deepStrictEqual(m.gravou.map((x) => [x[2].codigo, x[2].precoCusto]), [['10x-LIXA-40', 4], ['10x-LIXA-60', 5], ['10x-LIXA-100', 5]], T + 'o fornecedor de cada uma');
    /* de novo: já existe, e nada é criado; a prévia também diz */
    r = (await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [pedido(k)] })).j.resultados[0]; assert.ok(r.jaExiste && m.posts.length === 1); r = (await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10] })).j.kits[0]; assert.ok(r.jaExiste && /10x-LIXA-60/.test(r.naoAcerta));
    assert.ok(/não corrijo/.test((await m.pedir('/api/kit-corrigir', { skuBase: '1x-LIXA', sku: '10x-LIXA', vezes: 10 })).j.erro));
    /* só uma variação já existe: nada é criado */
    m = faz(pasta); m.banco[80] = { id: 80, codigo: '10x-LIXA-60', formato: 'S' }; r = (await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [pedido(k)] })).j.resultados[0]; assert.ok(r.jaExiste && !m.posts.length, T + JSON.stringify(r));
    /* o que não serve, não cria */
    const L = (o) => k.variacoes.map((v, i) => Object.assign({ id: v.id, sku: v.sku, preco: v.preco, peso: v.peso }, i ? {} : o)); m = faz(pasta);
    for (const [q, diz] of [[pedido(k, {}, L({ sku: '10x-LIXA-60' })), /mesmo SKU/], [pedido(k, {}, L({ sku: '10x-LIXA' })), /igual ao de uma variação/], [pedido(k, {}, L({ id: 999 })), /mudaram no Bling/], [pedido(k, {}, L({ ean: '7891234567895' })), /Grão:40: esse código de barras é o do/], [pedido(k, {}, L({ ean: '123' })), /não confere/], [pedido(k, {}, L({ preco: '' })), /falta o preço/], [pedido(k, { variacoes: [] }), /pelo menos uma/], [pedido(k, {}, [L({})[0], Object.assign(L({})[0], { sku: 'OUTRO' })]), /duas vezes/], [pedido(k, {}, L({ ean: BOM }).map((v) => Object.assign(v, { ean: BOM }))), /mesmo código de barras/]]) assert.ok(diz.test((await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [q] })).j.resultados[0].erro), T + diz);
    assert.strictEqual(m.posts.length, 0); r = (await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [pedido(k, {}, L({ ean: BOM }))] })).j.resultados[0]; assert.ok(r.ok && m.posts[0].variacoes[0].gtin === BOM && !('gtin' in m.posts[0].variacoes[1]));
  }
  const cria = async (o, mexe) => { const m = faz('girassol-drive-imagens', o); if (mexe) mexe(m); const p = (await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10] })).j; if (p.erro) return [p, m]; return [(await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [pedido(p.kits[0])] })).j.resultados[0], m]; };
  /* recusado: nada criado; resposta perdida: não diz que não criou */
  let [r] = await cria({ recusa: true }); assert.ok(/recusou, e nada foi criado/.test(r.erro)); [r] = await cria({ perdidaSemCriar: true }); assert.ok(r.incerto && /não sei se foi criado/.test(r.erro)); [r] = await cria({ perdida: true }); assert.ok(r.ok, JSON.stringify(r));
  /* o Bling criou sem a composição, ou sem uma variação: é aviso, não sucesso */
  [r] = await cria({ deforma: () => ({ variacoes: [] }) }); assert.ok(r.criado && !r.ok && /ficou com 0 variações/.test(r.faltas[0]));
  { let m; const f = abrirFilhas(() => m), d = (c) => { const x = f(c); m.banco[x.variacoes[1].id].estrutura = { componentes: [] }; return x; }; m = faz('girassol-drive-imagens', { deforma: d }); const p = (await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10] })).j; r = (await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [pedido(p.kits[0])] })).j.resultados[0]; assert.ok(!r.ok && r.faltas.length === 1 && /^Grão:60: a composição não ficou 10 x 1x-LIXA-60/.test(r.faltas[0]), JSON.stringify(r)); }
  /* a variação inativa fica de fora; sem código, ou que já é kit, para e diz */
  let m2; [r, m2] = await cria({}, (m) => { m.banco[302].situacao = 'I'; }); assert.ok(r.ok && m2.posts[0].variacoes.length === 2); [r] = await cria({}, (m) => { m.banco[302].codigo = ''; }); assert.ok(/"Grão:60" está sem código/.test(r.erro)); [r] = await cria({}, (m) => { m.banco[302].formato = 'E'; }); assert.ok(/já é um kit/.test(r.erro));
  /* apareceu uma variação depois da prévia: não nasce kit incompleto (Codex #2410) */
  { const m = faz('girassol-drive-imagens'); m.banco[303].situacao = 'I'; const p = (await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10] })).j; m.banco[303].situacao = 'A'; r = (await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [pedido(p.kits[0])] })).j.resultados[0]; assert.ok(/mudaram no Bling \(agora são 3\)/.test(r.erro) && !m.posts.length, JSON.stringify(r)); }
  /* não conseguiu ler o fornecedor da variação: não é "não tem", e o do pai não entra no lugar */
  { const m = faz('girassol-drive-imagens', { antes: (me, u) => (me === 'GET' && u.pathname.includes('/fornecedores') && u.searchParams.get('idProduto') === '301' ? [500, {}] : null) }), p = (await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10] })).j; assert.ok(p.kits[0].variacoes[0].custo === null && p.kits[0].variacoes[1].custo === 5 && /não consegui ler o fornecedor do 1x-LIXA-40/.test(p.base.semFornecedor), JSON.stringify(p.base));
    r = (await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [pedido(p.kits[0])] })).j.resultados[0]; assert.ok(r.criado && !r.ok && r.faltas.length === 1 && /^Grão:40: Sem fornecedor: não consegui ler/.test(r.faltas[0]) && m.gravou.length === 2, JSON.stringify(r)); }
  /* medidas diferentes entre as variações: a caixa vai em branco */
  { const m = faz('girassol-drive-imagens'); m.banco[302].dimensoes.largura = 20; assert.strictEqual((await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10] })).j.kits[0].semCaixa, true); }

  { const m = faz('girassol-drive-imagens'); m.banco[302].dimensoes = { altura: 0.5, largura: 20, profundidade: 0, unidadeMedida: 1 }; assert.strictEqual((await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10] })).j.kits[0].semCaixa, true, 'medida pela metade'); m.banco[302].dimensoes = {}; assert.strictEqual((await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10] })).j.kits[0].altura, 5, 'sem medida nenhuma: vale a das outras'); }
  /* a variação tem fornecedor, e falta o custo (ou o padrão): o do pai não entra no lugar */
  for (const l of [[{ id: 8, produto: { id: 302 }, fornecedor: { id: 901 }, precoCusto: 0, padrao: true }], [{ id: 8, produto: { id: 302 }, fornecedor: { id: 901 }, precoCusto: 1 }, { id: 9, produto: { id: 302 }, fornecedor: { id: 902 }, precoCusto: 2 }]]) {
    const m = faz('girassol-drive-imagens', { forn: [...FORN(), ...l] }), p = (await m.pedir('/api/kit-previa', { skuBase: '1x-LIXA', vezes: [10] })).j; assert.ok(p.kits[0].variacoes[1].custo === null && /1x-LIXA-60/.test(p.base.semFornecedor), JSON.stringify(p.base));
    r = (await m.pedir('/api/kit-criar', { skuBase: '1x-LIXA', kits: [pedido(p.kits[0])] })).j.resultados[0]; assert.ok(!r.ok && r.faltas.length === 1 && /^Grão:60: Sem fornecedor/.test(r.faltas[0]) && m.gravou.length === 2, JSON.stringify(r)); }

  /* "1x" no começo do SKU troca o 1; medida e os outros SKUs, como antes */
  const K = require('../lib/drive-imagens-kit'), sku = (c, v) => K.sugerir({ codigo: c, nome: 'Esponja', preco: 1 }, [v])[0].sku; assert.deepStrictEqual([sku('1x-ESPJ-10x7x2,5', 250), sku('1x7CM', 2), sku('GAN', 2)], ['250x-ESPJ-10x7x2,5', '2x1x7CM', '2xGAN']);
  console.log = calado; console.log('✓ kit com variações: cada variação do kit é N da variação igual do pai; preço, peso, custo e EAN de cada uma; nada pela metade'); process.exit(0);
})().catch((e) => { console.error = erroDe; console.error(e); process.exit(1); });
