'use strict';
/* TOOLBOX 2.1.55 — O QUADRO DOS VÍNCULOS DA ESTEIRA (o dono, 28/12/2026: "tá mto esmagado esse texto e nem sei daonde é"; e, no mesmo print, a exportação do
   K5G recusada por falta de categoria com o quadro todo verde). Código de PRODUÇÃO: toolbox-extensao/ct-esteira-vinculos.js e a cola do ct-esteira.js,
   tirada do arquivo e rodada aqui. O quadro foi visto no Chromium em 250, 420 e 700 px — o roteiro está no PR. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const T = path.join(__dirname, '..', 'toolbox-extensao'), V = require(path.join(T, 'ct-esteira-vinculos.js')), src = fs.readFileSync(path.join(T, 'ct-esteira.js'), 'utf8');
const trecho = (ini, fim) => { const i = src.indexOf(ini); assert.ok(i >= 0, 'marcador sumiu: ' + ini); const j = src.indexOf(fim, i); assert.ok(j > i, 'marcador sumiu: ' + fim); return src.slice(i, j); };

(async () => {
  /* ═ as categorias do produto, como o Bling manda (lista de listas ou de objetos; a árvore inteira vem junto) ═ */
  const resp = { vinculosCategoriasLojas: [[{ idLoja: 2, idCategoria: 5, descricao: 'Ganchos', idCategoriaProdutoLoja: '77' }, { idLoja: 3, idCategoria: 6, descricao: 'Outra', idCategoriaProdutoLoja: '0' }], { a: { idLoja: '4', descricao: 'Painéis', idCategoriaProdutoLoja: 9 }, b: null }, { x: { idLoja: '5', idCategoriaProdutoLoja: 3 } }] };
  assert.deepStrictEqual(V.esteiraCategoriasDoProduto(resp), { 2: 'Ganchos', 4: 'Painéis' }); assert.deepStrictEqual(V.esteiraCategoriasDoProduto({ vinculosCategoriasLojas: [] }), {});
  assert.strictEqual(V.esteiraCategoriasDoProduto({}), null); assert.strictEqual(V.esteiraCategoriasDoProduto(null), null);
  const st = V.esteiraSituacaoDoVinculo; assert.deepStrictEqual([st(false, {}, '2'), st(true, {}, '2'), st(true, { 2: 'Ganchos' }, '2'), st(true, null, '2'), st(true, {}, null)], ['nao', 'sem_categoria', 'ok', 'ok', 'ok'], 'não deu pra ler não vira "sem categoria"');

  /* ═ a conferência antes de exportar, a de produção ═ */
  const LOJAS = [['Amazon', '5'], ['MAGALU', '4'], ['SHOPEE', '2'], ['TIKTOK', '3']], vinc = (idLoja, sku) => ({ idLoja, sku, id: '1', idProdutoLoja: '8' });
  const BLING = { 10: Object.assign({ nomeProduto: 'Kit 5 Ganchos', vinculosLojas: [vinc('2', 'K5G'), vinc('3', 'K5G'), vinc('4', 'K5G')] }, resp), 11: { nomeProduto: 'Kit 10', vinculosLojas: [vinc('2', 'K10G')] } };
  const ids = trecho('  function idLojaDoNome(nome) {', '  async function buscarVinculos('), pre = trecho('  async function preChecarVinculos(marcadas) {', '  function alternarSelecao(');
  const checar = new Function('cacheLojas', 'idsProdutosSelecionados', 'mapaComLimite', 'buscarVinculos', 'log', 'atualizarPill', 'esteiraCategoriasDoProduto', 'esteiraSituacaoDoVinculo', 'esteiraPedeCategoria', ids + pre + 'return preChecarVinculos;')(LOJAS.map(([texto, id]) => ({ texto, valor: id + ';x' })), () => ['10', '11'], async (l, n, f) => { const o = []; for (const x of l) o.push(await f(x)); return o; }, async (id) => BLING[id], () => {}, () => {}, V.esteiraCategoriasDoProduto, V.esteiraSituacaoDoVinculo, V.esteiraPedeCategoria);
  const check = await checar(['Amazon', 'MAGALU', 'SHOPEE', 'TIKTOK']);
  assert.deepStrictEqual(check.produtos.map((p) => [p.rotulo, p.tem, p.semCategoria]), [['K5G', { Amazon: false, MAGALU: true, SHOPEE: true, TIKTOK: true }, { Amazon: false, MAGALU: false, SHOPEE: false, TIKTOK: true }], ['K10G', { Amazon: false, MAGALU: false, SHOPEE: true, TIKTOK: false }, { Amazon: false, MAGALU: false, SHOPEE: false, TIKTOK: false }]]);
  assert.strictEqual(check.porMarketplace.TIKTOK.tem, 1, 'sem categoria continua contando como vinculado: quem decide exportar é a pessoa');
  assert.deepStrictEqual([V.esteiraSemCategoria(check, 'TIKTOK'), V.esteiraSemCategoria(check, 'SHOPEE'), V.esteiraSemCategoria(check, 'Amazon')], [['K5G'], [], []]);

  /* ═ 2.1.58: o ✔ é só do que o marketplace confirmou (o dono: "teria que ficar verde só se realmente a exportação foi concluída com sucesso") ═ */
  const por = (x) => Object.fromEntries(Object.entries(V.esteiraResultadoPorSku(Object.assign({ skusEnviados: ['A', 'B'], itensErro: [], sucesso: 0, erro: 0 }, x))).map(([k, v]) => [k, v.e])), it = (sku) => ({ sku, motivo: 'máximo 9 imagens' });
  assert.deepStrictEqual([por({ status: 'OK', sucesso: 2 }), por({ status: 'OK' }), por({ status: 'OK', sucesso: 1 }), por({ status: 'PARCIAL', sucesso: 1, erro: 1, itensErro: [it('B')] }), por({ status: 'PARCIAL', sucesso: 1, erro: 1, itensErro: [it('?')] }), por({ status: 'PARCIAL', sucesso: 1, erro: 1 }),
    por({ status: 'PARCIAL', sucesso: 1, erro: 2, itensErro: [it('B')] }), por({ status: 'ERRO', erro: 2, itensErro: [it('A'), it('B')] }), por({ status: 'ERRO', erro: 1 }), por({ status: 'ERRO', erro: 1, itensErro: [it('A')] }), por({ status: 'FALHA', detalhe: 'demorou' }), por({ status: 'OK', skusEnviados: undefined })],
  [{ A: 'foi', B: 'foi' }, { A: 'foi', B: 'foi' }, { A: 'nao_sei', B: 'nao_sei' }, { A: 'foi', B: 'erro' }, { A: 'nao_sei', B: 'nao_sei' }, { A: 'nao_sei', B: 'nao_sei' }, { A: 'nao_sei', B: 'erro' }, { A: 'erro', B: 'erro' }, { A: 'erro', B: 'erro' }, { A: 'erro', B: 'nao_sei' }, { A: 'nao_sei', B: 'nao_sei' }, {}], 'o que não se sabe de qual SKU era não ganha ✔');
  assert.strictEqual(V.esteiraResultadoPorSku({ status: 'ERRO', skusEnviados: ['A'], itensErro: [it('A')] }).A.motivo, 'máximo 9 imagens');
  /* o SKU inteiro, e não um pedaço de outro: senão a recusa do 2xE14 iria pro E14, e o 2xE14 sairia ✔ (Codex #2385) */
  { const S = ['E14-5W', '2xE14-5W', 'K5', 'K50', 'A.1'], de = (x) => V.esteiraSkuDoTexto(x, S); assert.deepStrictEqual([de('Kit 2(2xE14-5W) - máximo de 9 imagens'), de('SKU E14-5W sem estoque'), de('Lâmpada(E14-5W-AZUL) - x'), de('SKU K50 recusado'), de('Falhou o K5.'), de('A.12 x'), de('A.1: x'), de('K5 e K50'), de('nada'), de(null)], ['2xE14-5W', 'E14-5W', null, 'K50', 'K5', null, 'A.1', null, null, null]);
    const extrai = new Function('txt', 'esteiraSkuDoTexto', trecho('  var RX_ITEM_ERRO = ', '  async function exportarPara(') + 'return extrairItensErro;')((n) => n.t, V.esteiraSkuDoTexto), itens = extrai({ querySelectorAll: () => [{ t: 'Kit 2 Lâmpadas(2xE14-5W) - Erro : máximo de 9 imagens' }] }, '', [{ rotulo: 'E14-5W', nome: 'Lâmpada' }, { rotulo: '2xE14-5W', nome: 'Kit 2' }]);
    assert.deepStrictEqual(itens.map((x) => x.sku), ['2xE14-5W']); const e = V.esteiraResultadoPorSku({ status: 'PARCIAL', sucesso: 1, erro: 1, skusEnviados: ['E14-5W', '2xE14-5W'], itensErro: itens }); assert.deepStrictEqual([e['E14-5W'].e, e['2xE14-5W'].e], ['foi', 'erro']); }
  assert.deepStrictEqual(['MAGALU', 'Magazine Luiza', 'TIKTOK', 'SHOPEE'].map(V.esteiraPedeCategoria), [false, false, true, true], 'o Magalu não tem categoria');
  const quadro = () => check.produtos.map((p) => check.marcadas.map((mk) => V.esteiraSinalDaCelula(check, p, mk, true)[0]).join('')), frase = () => V.esteiraTextosDosVinculos(check, true).frase, leg = () => V.esteiraTextosDosVinculos(check, true).legenda.map((l) => l[0]).join('');
  assert.deepStrictEqual([quadro(), leg(), V.esteiraTextosDosVinculos(check, true).titulo, frase()], [['—○○⚠', '——○—'], '○⚠—', 'Exportando', '0 de 4 envios confirmados (2 SKUs em 4 marketplaces).'], 'antes de exportar nada está ✔');
  check.andou = { MAGALU: V.esteiraResultadoPorSku({ status: 'OK', sucesso: 1, skusEnviados: ['K5G'] }), SHOPEE: 'indo' }; assert.deepStrictEqual(quadro(), ['—✔⏳⚠', '——⏳—']);
  check.andou.SHOPEE = V.esteiraResultadoPorSku({ status: 'PARCIAL', sucesso: 1, erro: 1, skusEnviados: ['K5G', 'K10G'], itensErro: [it('K10G')] }); check.andou.TIKTOK = V.esteiraResultadoPorSku({ status: 'FALHA', detalhe: 'demorou', skusEnviados: ['K5G'] }); check.acabou = true;
  assert.deepStrictEqual([quadro(), leg(), frase(), V.esteiraTextosDosVinculos(check, true).titulo, V.esteiraSinalDaCelula(check, check.produtos[1], 'SHOPEE', true)[2]], [['—✔✔?', '——✖—'], '✔✖?—', '2 de 4 envios confirmados, 1 recusado, 1 sem resposta clara (2 SKUs em 4 marketplaces).', 'Resultado da exportação', 'SHOPEE: máximo 9 imagens']);
  assert.deepStrictEqual(por({ status: 'PARCIAL', sucesso: 1, erro: 1, itensErro: [it('B'), it('?')] }), { A: 'nao_sei', B: 'erro' });
  delete check.andou; delete check.acabou;
  /* a cola: o quadro muda a cada marketplace, e o que a pessoa fechou não abre de novo */
  { const m = { style: { display: 'block' } }, viu = [], anda = new Function('matrizEl', 'esteiraResultadoPorSku', 'mostrarMatriz', trecho('  function andouNaMatriz(', '  function avisarSemCategoria(') + 'return andouNaMatriz;')(m, V.esteiraResultadoPorSku, (c) => viu.push(JSON.stringify(c.andou))), c = {};
    anda(c, 'X', 'indo'); anda(c, 'X', { status: 'OK', skusEnviados: ['A'] }); m.style.display = 'none'; anda(c); anda({ falhou: true }, 'X', 'indo'); anda(null, 'X', 'indo'); assert.deepStrictEqual(viu, ['{"X":"indo"}', '{"X":{"A":{"e":"foi","motivo":""}}}']); }
  assert.ok(/andouNaMatriz\(check, nome, 'indo'\);\n\s*try \{/.test(src) && /r\.skusEnviados = skusEnviados;\n\s*andouNaMatriz\(check, nome, r\);/.test(src) && /andouNaMatriz\(check, nome, \{ status: 'FALHA', detalhe: msg, skusEnviados: skusEnviados \}\);/.test(src) && /check\.acabou = true;\n\s*andouNaMatriz\(check\);/.test(src));

  { Object.assign(BLING[11], { vinculosCategoriasLojas: [], vinculosLojas: [vinc('2', 'K10G'), vinc('4', 'K10G')] }); const x = await checar(['MAGALU', 'SHOPEE']); assert.deepStrictEqual(x.produtos[1].semCategoria, { MAGALU: false, SHOPEE: true }, 'o Magalu não leva o aviso de categoria'); }
  /* ═ os textos da conferência ═ */
  const t = V.esteiraTextosDosVinculos(check, false); assert.deepStrictEqual([t.titulo, t.frase, t.legenda.map((l) => l[0]), V.esteiraSinalDaCelula(check, check.produtos[0], 'TIKTOK', false)[0]], ['Quem tem vínculo no Bling', 'Só conferência, nada foi exportado: 2 SKUs em todos os 4 marketplaces.', ['sim', 'não', '⚠'], 'sim ⚠']);
  const um = { marcadas: ['SHOPEE'], produtos: [{ rotulo: 'A', tem: { SHOPEE: true }, semCategoria: {} }] }; assert.deepStrictEqual(V.esteiraTextosDosVinculos(um, false).legenda.map((l) => l[0]), ['sim', 'não'], 'a legenda só explica o que aparece');
  assert.strictEqual(V.esteiraAvisoSemCategoria('TIKTOK', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']), '[SEM CATEGORIA] TIKTOK: A, B, C, D, E, F e mais 2. O marketplace costuma recusar. Escolha a categoria na GRADE DE PREÇOS, salve e exporte de novo.');
  /* a recusa: as duas frases do print do dono; e a que não é de categoria */
  for (const r of ['Exportação com erro. Kit 5 Ganchos(K5G) - É obrigatório vincular o produto a uma Categoria Multiloja. Acessar o produto.', 'Atenção Ocorreu um erro durante a exportação de produtos. É obrigatório a vinculação de uma categoria. Cancelar']) assert.ok(/^Falta a categoria/.test(V.esteiraDicaDaRecusa(r)), r);
  for (const r of ['', null, 'Título com mais de 60 caracteres', 'Tempo esgotado']) assert.strictEqual(V.esteiraDicaDaRecusa(r), '');

  /* ═ o quadro: o título sozinho com o ✕, os botões embaixo, sem dividir a linha ═ */
  const doc = { createElement: (tag) => no(tag), createTextNode: (x) => ({ tag: '#', textContent: x, filhos: [] }) };
  function no(tag) { return { tag, style: {}, filhos: [], ouve: {}, _t: '', ownerDocument: doc, appendChild(f) { this.filhos.push(f); return f; }, addEventListener(n, f) { this.ouve[n] = f; }, set textContent(x) { this._t = x; this.filhos = []; }, get textContent() { return this._t + this.filhos.map((f) => f.textContent).join(''); } }; }
  const acha = (n, f) => (f(n) ? [n] : []).concat(...n.filhos.map((x) => acha(x, f)));
  const caixa = no('div'), fez = []; V.esteiraDesenharVinculos(caixa, check, { exportando: true, fechar: () => fez.push('fechar'), planilha: () => fez.push('planilha'), marcarSoComVinculo: () => fez.push('marcar') });
assert.strictEqual(caixa.style.display, 'block'); assert.deepStrictEqual(caixa.filhos.map((f) => f.textContent.slice(0, 40)), ['Exportando✕', '0 de 4 envios confirmados (2 SKUs em 4 m', 'SKUAmazonMAGALUSHOPEETIKTOKK5G—○○⚠K10G——', '○ ainda não foi⚠ ainda não foi, e está s', '✔ Marcar só com vínculo⬇ Planilha']);
  assert.ok(acha(caixa, (n) => n.tag === 'button').every((b) => /white-space:nowrap/.test(b.style.cssText) && /flex:0 0 auto/.test(b.style.cssText)) && /flex-wrap:wrap/.test(caixa.filhos[4].style.cssText), 'botão não quebra o texto dele nem espreme o vizinho');
  for (const b of acha(caixa, (n) => n.tag === 'button')) b.ouve.click(); assert.deepStrictEqual(fez, ['fechar', 'marcar', 'planilha']);
  assert.strictEqual(acha(caixa, (n) => n.textContent === '⚠' && n.tag === 'td')[0].title, 'K5G · TIKTOK: ainda não foi, e está sem categoria: o marketplace pode recusar');
  V.esteiraDesenharVinculos(caixa, um, { exportando: true, fechar() {}, planilha() {}, marcarSoComVinculo() {} }); assert.strictEqual(caixa.filhos.length, 5, 'redesenha por cima, não empilha');

  /* ═ a cola: marcar só com vínculo, os avisos no registro e a planilha ═ */
  const cola = trecho('  function mostrarMatriz(check, exportando) {', '  async function conferirVinculos() {'), logs = [], cbs = ['Amazon', 'MAGALU', 'MLivre'].map((x) => ({ checked: true, dataset: { texto: x } })); let recebeu = null, salvou = 0;
  const api = new Function('matrizEl', 'listaEl', 'esteiraDesenharVinculos', 'exportarPlanilha', 'salvarEscolhas', 'log', 'esteiraSemCategoria', 'esteiraAvisoSemCategoria', cola + 'return { mostrarMatriz, avisarSemCategoria };')(caixa, { querySelectorAll: () => cbs }, (c, k, o) => { recebeu = o; }, () => {}, () => { salvou++; }, (x, tipo) => logs.push([tipo, x]), V.esteiraSemCategoria, V.esteiraAvisoSemCategoria);
  api.mostrarMatriz({ falhou: true }, true); assert.strictEqual(recebeu, null); api.mostrarMatriz(check, true); assert.strictEqual(recebeu.exportando, true); recebeu.marcarSoComVinculo(); assert.deepStrictEqual([cbs.map((c) => c.checked), salvou], [[false, true, false], 1]); recebeu.fechar(); assert.strictEqual(caixa.style.display, 'none');
  logs.length = 0; api.avisarSemCategoria(check, ['SHOPEE', 'TIKTOK']); assert.deepStrictEqual(logs.map((l) => [l[0], l[1].slice(0, 27)]), [['aviso', '[SEM CATEGORIA] TIKTOK: K5G']]);
  assert.ok(/marcadas = manter;\n\s*avisarSemCategoria\(check, marcadas\);\n\s*\}\n\n(?:(?!exportarPara)[\s\S])*?log\('=== Iniciando: '/.test(src), 'o aviso sai antes de exportar, só das lojas que vão'); assert.ok(/com vinculo', tipo\);\n\s*\}\);\n\s*avisarSemCategoria\(check, marcadas\);/.test(src) && src.includes('mostrarMatriz(check, true);') && src.includes('mostrarMatriz(check, false);'));
  assert.ok(/var dica = esteiraDicaDaRecusa\(itensR\.map\(function \(it\) \{ return it\.motivo; \}\)\.join\(' '\) \+ ' ' \+ \(r\.detalheLimpo \|\| ''\)\);\n\s*if \(dica\) log\(/.test(src));
  assert.ok(src.includes("p.semCategoria && p.semCategoria[mk] ? 'SIM (sem categoria)' : 'SIM'"));
  const js = JSON.parse(fs.readFileSync(path.join(T, 'manifest.json'), 'utf8')).content_scripts.map((x) => x.js).find((l) => l.includes('ct-esteira.js')); assert.ok(js.indexOf('ct-esteira-vinculos.js') >= 0 && js.indexOf('ct-esteira-vinculos.js') < js.indexOf('ct-esteira.js'));
  console.log('ok — Toolbox 2.1.58: o ✔ do quadro só com a exportação confirmada; o quadro com título, frase e legenda que se entendem, os botões embaixo; e o SKU sem categoria avisado antes de exportar e na recusa');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
