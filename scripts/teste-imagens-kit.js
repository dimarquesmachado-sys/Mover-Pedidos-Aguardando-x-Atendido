/* 27/12/2026 — criar no Bling os kits de um produto base (o dono: "K10G … composição, sendo a estrutura 2 unidades do K5G",
   "Como é kit 2, pelo dobro"). Roda as rotas de produção das duas empresas; só a rede do Bling é falsa.
   Marcador estável [IMAGENS-KIT]. */
const assert = require('assert');
const path = require('path');
const raiz = path.join(__dirname, '..');
const K = require('../lib/drive-imagens-kit');

const BOM = '7890000000017';
const K5G = { id: 50, codigo: 'K5G', nome: 'Kit 5 Ganchos Metálicos p/ Painel K5G', formato: 'S', situacao: 'A', preco: 19.9, unidade: 'UN', marca: 'AMB',
  gtin: '7891234567895', gtinEmbalagem: '7891234567895', pesoBruto: 0.15, pesoLiquido: 0.14, dimensoes: { altura: 3, largura: 10, profundidade: 12, unidadeMedida: 1 },
  descricaoCurta: 'São 5 ganchos de 5,5 cm. K5G. Quantidade de ganchos: 5 unidades.', categoria: { id: 9 }, linhaProduto: { id: 0 },
  tributacao: { origem: 1, ncm: '7326.90.90', cest: '', gtin: '7891234567895', grupoProduto: { id: 0 } }, estrutura: { componentes: [] },
  midia: { imagens: { externas: [{ link: 'x' }] } } };

function montar(pasta, o = {}) {
  const dir = path.join(raiz, pasta);
  for (const n of ['tokenManager', 'auth', 'blingProdutos', 'imagensService', 'driveApi', 'index']) delete require.cache[require.resolve(path.join(dir, n + '.js'))];
  const banco = Object.assign({ 50: K5G }, o.banco); const posts = []; let prox = 100;
  const falso = (n, exp) => { const f = path.join(dir, n + '.js'); require.cache[f] = { id: f, filename: f, loaded: true, exports: exp }; };
  falso('auth', { validarSessao: (t) => (t === 't' ? { usuario: 'diego', perfil: 'admin' } : null), SESSAO_HORAS: 1, listarUsuarios: () => [] });
  falso('tokenManager', { getStatus: () => ({}), fetchComRetry: async (url, op) => {
    const u = new URL(url); const m = (op && op.method) || 'GET';
    const resp = (st, c) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(c) });
    if (o.antes) { const r = o.antes(m, u, posts); if (r) return resp(r[0], r[1]); }
    if (m === 'PATCH') { const id = u.pathname.split('/').pop(), c = JSON.parse(op.body); posts.push(c); if (!o.naoGrava) Object.assign(banco[id], c, o.torto ? o.torto(c) : {}); return resp(200, { data: { id } }); }
    if (m === 'POST') {
      const c = JSON.parse(op.body); posts.push(c);
      if (o.recusa) return resp(400, { error: 'campo inválido' });
      if (!o.perdidaSemCriar) { const id = prox++; banco[id] = Object.assign({}, c, { id }, o.deforma ? o.deforma(c) : {}); if (!o.perdida) return resp(201, { data: { id } }); }
      throw new Error('socket hang up');
    }
    if (/\/produtos$/.test(u.pathname)) { const q = u.searchParams.get('codigo').toUpperCase(); return resp(200, { data: Object.values(banco).filter((p) => p.codigo.toUpperCase() === q) }); }
    return resp(200, { data: banco[u.pathname.split('/').pop()] || null });
  } });
  const mod = require(path.join(dir, 'index.js'));
  const pedir = async (rota, corpo, token = 't', method = 'POST') => {
    let st, txt = ''; const res = { writeHead: (c) => { st = c; }, end: (b) => { txt += b || ''; } };
    await mod.routes(async () => corpo)({ method, headers: { 'x-session-token': token } }, res, new URL('http://x/' + pasta + rota));
    let j = null; try { j = JSON.parse(txt); } catch { /* html */ } return { st, j, txt };
  };
  return { pedir, posts, banco };
}
const kit = (o) => Object.assign({ vezes: 2, sku: 'K10G', nome: 'Kit 10 Ganchos K10G', preco: '39,80', peso: '0,3', altura: '6', largura: '10', profundidade: '12' }, o);

(async () => {
  assert.deepStrictEqual([K.precoKit(15.92, 2), K.precoKit(19.9, 3), K.precoKit('0,1', 3), K.precoKit(0, 2)], [31.84, 59.7, 0.3, null], '[IMAGENS-KIT] o preço do pai × quantos vão, exato');
  /* quantos itens o pai traz sai do título; na dúvida, 1 */
  assert.deepStrictEqual(['Kit 5 Ganchos p/ Painel', 'Jogo com 12 Lixas', 'Kit 12 Volts Farol', 'Gancho 5 Furos', 'Kit 1 Farol', ''].map(K.itensDoPai), [5, 12, 1, 1, 1, 1], '[IMAGENS-KIT] itens do pai');
  const q = K.trocarQuantidade;
  assert.deepStrictEqual([q('Quantidade de ganchos: 5 unidades.', 5, 10), q('<p>Quantidade:</b> 5</p> 5,5 cm e 5 cm', 5, 10), q('Contém 5 peças; 15 peças; 5 unidos', 5, 10), q('Quantidade: 1 unidade. Garantia: 1 ano', 1, 3), q('Quantidade: 50', 5, 10)],
    ['Quantidade de ganchos: 10 unidades.', '<p>Quantidade:</b> 10</p> 5,5 cm e 5 cm', 'Contém 10 peças; 15 peças; 5 unidos', 'Quantidade: 3 unidades. Garantia: 1 ano', 'Quantidade: 50'], '[IMAGENS-KIT] a quantidade na descrição');
  assert.deepStrictEqual([K.empilhar({ altura: 4, largura: 10, profundidade: 4 }, 2), K.empilhar({ altura: 10, largura: 3, profundidade: 5 }, 5), K.empilhar({ altura: 4, largura: null, profundidade: 4 }, 2)],
    [{ altura: 8, largura: 10, profundidade: 4 }, { altura: 10, largura: 15, profundidade: 5 }, { altura: 4, largura: null, profundidade: 4 }], '[IMAGENS-KIT] empilhado');
  const sug = (codigo, nome, v) => { const x = K.sugerir({ codigo, nome, preco: 10 }, [v])[0]; return [x.sku, x.nome]; };
  assert.deepStrictEqual(sug('K5G', 'Kit 5 Ganchos K5G', 5), ['K25G', 'Kit 25 Ganchos K25G'], '[IMAGENS-KIT] 5 x K5G');
  assert.deepStrictEqual(sug('E27-9W', 'Lâmpada 9 Watts 1 Metro', 2), ['2xE27-9W', 'Kit 2 Lâmpada 9 Watts 1 Metro'], '[IMAGENS-KIT] produto comum: a medida não muda');
  assert.deepStrictEqual(sug('GAN', 'Kit 5 Ganchos', 2), ['2xGAN', 'Kit 10 Ganchos'], '[IMAGENS-KIT] SKU sem a quantidade');

  for (const pasta of ['amb-drive-imagens', 'good-drive-imagens']) {
    const T = '[IMAGENS-KIT] ' + pasta + ': ';
    let m = montar(pasta, { banco: { 60: { id: 60, codigo: 'K15G', formato: 'E' } } });
    assert.strictEqual((await m.pedir('/api/kit-previa', {}, 'outro')).st, 401, T + 'sem login não entra');
    assert.strictEqual((await m.pedir('/api/kit-criar', {}, 'outro')).st, 401, T + 'sem login não cria');
    const tela = await m.pedir('/kits', null, '', 'GET');
    assert.ok(!/pe[çc]as/i.test(tela.txt), T + 'a tela não fala em peças');
    assert.ok(tela.st === 200 && tela.txt.includes(pasta) && !tela.txt.includes('{{'), T + 'a tela abre preenchida');

    let r = await m.pedir('/api/kit-previa', { skuBase: 'k5g', vezes: [2, 2.5, 3, 1] });
    const [a, b, c, d] = r.j.kits;
    assert.ok(a.sku === 'K10G' && a.vezes === 2 && a.preco === 39.8 && a.peso === 0.3 && !a.jaExiste, T + JSON.stringify(a));
    assert.strictEqual(a.nome, 'Kit 10 Ganchos Metálicos p/ Painel K10G', T + 'o título');
    assert.ok(/não serve/.test(b.erro) && /não serve/.test(d.erro), T + 'meio produto e 1 só não são kit');
    assert.strictEqual(c.jaExiste, true, T + 'avisa o que já existe');
    assert.strictEqual(m.posts.length, 0, T + 'a prévia não grava');

    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit(), kit({ vezes: 3, sku: 'K15G' })] });
    assert.ok(r.j.resultados[0].ok, T + 'criado e conferido — ' + JSON.stringify(r.j));
    assert.ok(r.j.resultados[1].jaExiste && m.posts.length === 1, T + 'o que existe não é criado de novo');
    const p = m.posts[0];
    assert.ok(p.formato === 'E' && p.estrutura.componentes.length === 1 && p.estrutura.componentes[0].quantidade === 2 && p.estrutura.componentes[0].produto.id === 50, T + '2 x K5G');
    assert.ok(!JSON.stringify(p).includes('7891234567895'), T + 'o EAN do base nunca vai');
    assert.deepStrictEqual(p.tributacao, { origem: 1, ncm: '7326.90.90' }, T + 'impostos do base');
    assert.ok(p.categoria.id === 9 && !p.linhaProduto && !p.midia, T + 'categoria sim; linha vazia e fotos não');
    assert.strictEqual(p.descricaoCurta, 'São 10 ganchos de 5,5 cm. K10G. Quantidade de ganchos: 10 unidades.', T + 'troca a quantidade, não a medida');
    assert.ok(p.preco === 39.8 && p.pesoBruto === 0.3 && p.pesoLiquido === 0.28 && p.dimensoes.altura === 6, T + 'os números confirmados');

    assert.ok(p.unidade === 'KIT' && p.volumes === 1 && p.itensPorCaixa === 1 && !('gtin' in p) && !p.fornecedor, T + 'KIT, 1 volume, 1 por caixa, sem EAN');
    assert.deepStrictEqual([a.altura, a.largura, a.profundidade], [6, 10, 12], T + 'a menor medida dobra');

    /* o EAN digitado: vai nos dois campos; errado ou igual ao do pai, não cria */
    m = montar(pasta); r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit({ ean: BOM }), kit({ sku: 'K1', ean: '7890000000018' }), kit({ sku: 'K2', ean: '7891234567895' }), kit({ sku: 'K3', ean: '123' })] });
    assert.deepStrictEqual(m.posts.map((x) => [x.codigo, x.gtin, x.gtinEmbalagem]), [['K10G', BOM, BOM]], T + JSON.stringify(r.j));

    /* o K10G que já tinha saído errado: a tela mostra o que falta e acerta SÓ isso */
    const velho = () => ({ id: 70, codigo: 'K10G', nome: 'Meu título', formato: 'E', preco: 31.84, unidade: 'UN.', volumes: 1, itensPorCaixa: 0, gtin: '', dimensoes: { altura: 3, largura: 10, profundidade: 12, unidadeMedida: 1 },
      descricaoCurta: '<b>Quantidade de ganchos:</b> 5 unidades. Mede 5,5cm', estrutura: { tipoEstoque: 'V', lancamentoEstoque: 'P', componentes: [{ produto: { id: 50 }, quantidade: 2 }] } });
    m = montar(pasta, { banco: { 70: velho() } }); r = await m.pedir('/api/kit-previa', { skuBase: 'K5G', vezes: [2] });
    assert.deepStrictEqual(r.j.kits[0].acertar, ['Unidade: UN. → KIT', 'Itens por caixa: 0 → 1', 'Altura: 3 → 6 cm', 'Descrição: a quantidade que ficou 5 passa pra 10'], T + JSON.stringify(r.j.kits[0]));
    assert.strictEqual(m.posts.length, 0, T + 'olhar não grava');
    r = await m.pedir('/api/kit-corrigir', { skuBase: 'K5G', sku: 'K10G', vezes: 2 });
    assert.ok(r.j.ok && r.j.mudou.length === 4, T + JSON.stringify(r.j));
    assert.deepStrictEqual(Object.keys(m.posts[0]).sort(), ['descricaoCurta', 'dimensoes', 'estrutura', 'itensPorCaixa', 'unidade'], T + 'só o que difere (o título dele fica)');
    assert.deepStrictEqual([m.banco[70].descricaoCurta, m.banco[70].nome, m.posts[0].estrutura.componentes], ['<b>Quantidade de ganchos:</b> 10 unidades. Mede 5,5cm', 'Meu título', [{ componente: { id: 50 }, quantidade: 2 }]], T + 'o resto igual');
    r = await m.pedir('/api/kit-corrigir', { skuBase: 'K5G', sku: 'K10G', vezes: 2 }); assert.ok(r.j.ok && m.posts.length === 1, T + 'de novo: nada a fazer, a altura não dobra outra vez');
    m = montar(pasta, { banco: { 70: Object.assign(velho(), { dimensoes: { altura: 9, largura: 9, profundidade: 9, unidadeMedida: 1 } }) } }); r = await m.pedir('/api/kit-corrigir', { skuBase: 'K5G', sku: 'K10G', vezes: 2 }); assert.ok(!m.posts[0].dimensoes, T + 'medida que ele já pôs não muda');
    m = montar(pasta, { banco: { 70: velho() }, naoGrava: true }); r = await m.pedir('/api/kit-corrigir', { skuBase: 'K5G', sku: 'K10G', vezes: 2 }); assert.ok(!r.j.ok && r.j.resta.length === 4, T + 'o Bling não gravou: diz o que falta');
    for (const torto of [{ dimensoes: { altura: 0, largura: 0, profundidade: 0 } }, { dimensoes: undefined }, { dimensoes: { altura: 6, largura: 9, profundidade: 12 } }, { unidade: 'UN' }, { itensPorCaixa: 0 }, { descricaoCurta: '' }]) {
      m = montar(pasta, { banco: { 70: velho() }, torto: () => torto }); r = await m.pedir('/api/kit-corrigir', { skuBase: 'K5G', sku: 'K10G', vezes: 2 }); assert.ok(r.j.ok === false && r.j.resta.length, T + 'gravou outra coisa: ' + JSON.stringify([torto, r.j]));
    }
    m = montar(pasta, { deforma: () => ({ itensPorCaixa: 0 }) }); r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] }); assert.deepStrictEqual(r.j.resultados[0].faltas, ['itens por caixa ficou 0, e não 1'], T + JSON.stringify(r.j));
    m = montar(pasta, { banco: { 70: Object.assign(velho(), { estrutura: { componentes: [{ produto: { id: 99 }, quantidade: 2 }] } }) } }); r = await m.pedir('/api/kit-corrigir', { skuBase: 'K5G', sku: 'K10G', vezes: 2 }); assert.ok(/não mexo nele/.test(r.j.erro) && !m.posts.length, T + 'produto que não é o kit deste pai');

    /* base que não serve */
    m = montar(pasta, { banco: { 50: Object.assign({}, K5G, { formato: 'E' }) } });
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] });
    assert.ok(r.st === 400 && /já é um kit/.test(r.j.erro) && !m.posts.length, T + 'nunca kit de kit');

    m = montar(pasta, { banco: { 50: Object.assign({}, K5G, { estrutura: { componentes: [{ produto: { id: 1 }, quantidade: 5 }] } }) } });
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] });
    assert.ok(r.st === 400 && /já é um kit/.test(r.j.erro) && !m.posts.length, T + 'simples COM componentes também é kit');

    /* a medida: a tela mostra e grava em cm */
    for (const [u, esp] of [[0, null], [1, 6], [2, null], [undefined, 6]]) {
      m = montar(pasta, { banco: { 50: Object.assign({}, K5G, { dimensoes: { altura: 3, largura: 10, profundidade: 12, unidadeMedida: u } }) } });
      r = await m.pedir('/api/kit-previa', { skuBase: 'K5G', vezes: [2] });
      assert.strictEqual(r.j.kits[0].altura, esp, T + 'unidade ' + u + ' em cm');
      await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] });
      assert.strictEqual(m.posts[0].dimensoes.unidadeMedida, 1, T + 'grava em cm');
    }

    /* o servidor confere sozinho o que a tela mandar */
    m = montar(pasta);
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit({ vezes: 1 }), kit({ vezes: undefined, pecas: 10 }), kit({ sku: 'K5G' }), kit({ preco: '' }), kit({ nome: '' }), kit({ sku: 'K 10' })] });
    assert.ok(r.j.resultados.every((x) => x.erro) && !m.posts.length, T + 'pedido ruim não vira produto — ' + JSON.stringify(r.j));

    /* o Bling recusou */
    m = montar(pasta, { recusa: true });
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] });
    assert.ok(/recusou/.test(r.j.resultados[0].erro) && !r.j.resultados[0].incerto, T + JSON.stringify(r.j));

    /* a resposta se perdeu, mas criou */
    m = montar(pasta, { perdida: true });
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] });
    assert.ok(r.j.resultados[0].ok && m.posts.length === 1, T + 'achou o que criou, sem repetir — ' + JSON.stringify(r.j));

    /* a resposta se perdeu e não dá pra saber */
    m = montar(pasta, { perdidaSemCriar: true });
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] });
    assert.ok(r.j.resultados[0].incerto && m.posts.length === 1, T + 'incerto é dito como incerto');
    m = montar(pasta, { perdida: true, antes: (me, u, posts) => (posts.length && me === 'GET' ? [500, {}] : null) });
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] });
    assert.ok(r.j.resultados[0].incerto && /não sei se foi criado/.test(r.j.resultados[0].erro), T + JSON.stringify(r.j));

    /* criou sem a composição: é aviso, não sucesso */
    m = montar(pasta, { deforma: () => ({ estrutura: { componentes: [] } }) });
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] });
    assert.ok(!r.j.resultados[0].ok && r.j.resultados[0].criado && /composição/.test(r.j.resultados[0].faltas.join()), T + JSON.stringify(r.j));

    /* o caso do K10G: mandou 31,90 e o Bling gravou 2 x o do pai */
    m = montar(pasta, { deforma: () => ({ preco: 39.8 }) });
    r = await m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit({ preco: '39,90' })] });
    assert.deepStrictEqual(r.j.resultados[0].faltas, ['o Bling gravou o preço R$ 39,80, que é 2 x o preço do K5G, e não R$ 39,90'], T + 'o preço que ficou');

    /* dois cliques juntos */
    m = montar(pasta);
    const dois = await Promise.all([1, 2].map(() => m.pedir('/api/kit-criar', { skuBase: 'K5G', kits: [kit()] })));
    assert.strictEqual(m.posts.length, 1, T + 'dois cliques = um produto — ' + JSON.stringify(dois.map((x) => x.j)));
  }
  /* a tela: o SKU e o título vão como estão (só número ganha vírgula) — o trecho que preenche os campos, executado */
  const html = require('fs').readFileSync(path.join(raiz, 'lib/drive-imagens-kit-tela.html'), 'utf8');
  const expr = /x\.value=([^;]+);/.exec(html)[1];
  const valor = new Function('n', 'k', 'br', 'return ' + expr);
  const br = (v) => (v == null ? '' : String(v).replace('.', ','));
  assert.deepStrictEqual(['sku', 'nome', 'preco', 'peso'].map((n) => valor(n, { sku: 'A.10', nome: 'Fio 1.5', preco: 39.9, peso: 0.3 }, br)), ['A.10', 'Fio 1.5', '39,90', '0,3'], '[IMAGENS-KIT] os campos da tela');

  console.log('[IMAGENS-KIT] ok — composição, preço, EAN, repetição e resposta perdida, nas duas empresas');
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
