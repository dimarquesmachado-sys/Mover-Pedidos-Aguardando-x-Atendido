'use strict';
/* 31/12/2026 — a variação extra "A COMBINAR" de um kit AVISA O ROBÔ DAS LIXAS (lib/drive-imagens-kit-robo → lib/lixas-catalogo). O dono: "O passo 2 seria ja comunicar, se
   o a combinar for selecionado, pra que nosso robô IA saiba qual o produto pai origem, o estoque das variações dele" · "seria mto mais facil se eu criando os kits, marcar
   a variação extra A COMBINAR e o sistema ja saber que tal kit sku já é pra ativar o robô". As rotas de produção das três empresas, a tela de produção e o leitor de
   produção do robô (lixas-combinar/lixasService); só a rede do Bling e o arquivo em disco são de mentira. Marcador estável [KIT-ROBO]. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-robo-')), ARQ_TELA = path.join(dir, 'catalogo-da-tela.json'); process.env.LIXAS_CATALOGO_DA_TELA = ARQ_TELA;
const { montar } = require('./_kit-bling-falso'), R = require('../lib/drive-imagens-kit-robo'), CAT = require('../lib/lixas-catalogo'), SERVICO = require('../lixas-combinar/lixasService'), ML = require('../auto-mensagens/mlApi');
const calado = console.log; console.log = () => {}; const erroDe = console.error; console.error = () => {};
const noDisco = () => (fs.existsSync(ARQ_TELA) ? JSON.parse(fs.readFileSync(ARQ_TELA, 'utf8')).catalogo : null), zera = () => { fs.rmSync(ARQ_TELA, { force: true }); CAT.esquecer(); };
const doCodigo = JSON.parse(fs.readFileSync(CAT.ARQ, 'utf8')).catalogo;
const SO_ADMIN = 'só o administrador liga ou desliga o robô das lixas', GIR = 'girassol-drive-imagens';
/* o pacote de 10 lixas (o pai 300) com 3 grãos, todos com o mesmo preço e o mesmo custo (o caso das lixas de verdade) */
const grao = (id, g) => ({ id, codigo: '10-LIXA-' + g, nome: 'Kit 10 Lixas Disco Grão:' + g, formato: 'S', situacao: 'A', preco: 7.89, unidade: 'UN', gtin: '7891234567895', pesoBruto: 0.2, pesoLiquido: 0.2,
  dimensoes: { altura: 1, largura: 13, profundidade: 13, unidadeMedida: 1 }, tributacao: { ncm: '6805.20.00' }, marca: 'Vellcro', categoria: { id: 9 }, descricaoCurta: 'Lixa grão ' + g + '.', estrutura: { componentes: [] },
  variacao: { nome: 'GRÃO:' + g, ordem: 1, produtoPai: { id: 300 } } });
function banco(muda) {
  const f = [40, 60, 100].map((g, i) => grao(301 + i, g)), b = { 300: { id: 300, codigo: '10-LIXA', nome: 'Kit 10 Lixas Disco', formato: 'V', situacao: 'A', preco: 7.89, marca: '', categoria: { id: 7 }, descricaoCurta: 'Pacote 10-LIXA.', tributacao: { ncm: '6805.10.00' } } };
  for (const v of f) b[v.id] = v; if (muda) muda(b, f);
  b[300].variacoes = b[300].variacoes || f.map((v) => ({ id: v.id, codigo: v.codigo, nome: v.nome, variacao: v.variacao })); return b;
}
const FORN = () => [301, 302, 303].map((id, i) => ({ id: i + 1, produto: { id }, fornecedor: { id: 900 }, codigo: 'F' + id, precoCusto: 3, precoCompra: 3, padrao: true }));
/* o Bling de mentira grava o pai; as variações do kit viram produtos dele, como no de verdade. `o.mexe`: o que o Bling fez com cada uma; `o.some`: a que ele não gravou */
const abrirFilhas = (m, o) => { let id = 700; return (c) => ({ variacoes: (c.variacoes || []).filter((v) => !(o.some && o.some(v))).map((v) => { const n = Object.assign({}, v, { id: id++ }); if (o.mexe) o.mexe(n); m().banco[n.id] = n; return { id: n.id, codigo: n.codigo, variacao: n.variacao }; }) }); };
const faz = (pasta, o = {}) => { let m; const pedidos = { n: 0 }; m = montar(pasta, { banco: banco(o.muda), forn: FORN(), deforma: abrirFilhas(() => m, o), antes: (met, u, posts) => { pedidos.n++; return o.antes ? o.antes(met, u, posts) : null; } }); m.pedidos = pedidos; return m; };
const pedido = (k, extra, o) => Object.assign({ vezes: k.vezes, sku: k.sku, nome: k.nome, altura: k.altura, largura: k.largura, profundidade: k.profundidade, variacoes: k.variacoes.map((v) => ({ id: v.id, sku: v.sku, preco: v.preco, peso: v.peso })) }, extra === undefined ? {} : { extra }, o);
const X = (k, o) => Object.assign({ nome: k.extra.nome, sku: k.extra.sku, preco: k.extra.preco, peso: k.extra.peso }, o), ROBO = (o) => Object.assign({ porPacote: '10', descricao: '5 polegadas Lisa' }, o);
const previa = async (m, tok) => (await m.pedir('/api/kit-previa', { skuBase: '10-LIXA', vezes: [10] }, tok)).j, criar = async (m, q, tok) => (await m.pedir('/api/kit-criar', { skuBase: '10-LIXA', kits: [q] }, tok)).j.resultados[0];
const rota = async (m, c, tok) => (await m.pedir('/api/kit-robo', c, tok)).j, LIGAR = (o) => Object.assign({ skuBase: '10-LIXA', sku: '100xLIXA', vezes: 10, porPacote: '10', descricao: '5 polegadas Lisa', ligar: true }, o);
const SKU = '100xLIXA-COMBINAR', CONHECE = 'O robô das lixas conhece a ' + SKU + ': o cliente escolhe 100 lixas, de 10 em 10, entre os grãos do 10-LIXA.';

(async () => {
  assert.strictEqual(CAT.arquivoDaTela(), ARQ_TELA, 'o catálogo de mentira é o da pasta do teste: nada aqui escreve fora dela');
  /* ── as contas, sem rede ── */
  /* o nome que o robô reconhece: a MESMA regra dele na venda (auto-mensagens/mlApi › temVariacaoACombinar, pelo valor da variação) */
  for (const [nome, sim] of [['A COMBINAR', true], [' à   combinar ', true], ['a combinar (escolha)', true], ['GRÃOS A COMBINAR', true], ['COMBINAR', false], ['Sortido', false], ['A-COMBINAR', false], ['', false], [null, false]]) {
    assert.strictEqual(R.ehACombinar(nome), sim, 'nome ' + JSON.stringify(nome));
    /* o nome chega ao anúncio como a tela o grava: com os espaços juntados (drive-imagens-kit-extra › nomeServe) */
    const gravado = String(nome == null ? '' : nome).replace(/\s+/g, ' ').trim();
    assert.strictEqual(ML.temVariacaoACombinar({ order_items: [{ item: { title: 'Kit', seller_sku: 'X', variation_attributes: [{ value_name: gravado }] } }] }), sim, 'o robô, na venda, com o nome ' + JSON.stringify(gravado));
  }
  assert.deepStrictEqual([R.valorDe('GRÃO:A COMBINAR'), R.valorDe(' Grão : a combinar '), R.valorDe('A COMBINAR'), R.valorDe('Cor:Azul;Tamanho:M'), R.valorDe(null)], ['A COMBINAR', 'a combinar', '', '', '']);
  assert.deepStrictEqual([R.atende('girassol'), R.atende(' Girassol '), R.atende('good'), R.atende('ambtotal'), R.atende(''), R.atende(undefined)], [true, true, false, false, false, false]);
  /* quantas lixas vêm em cada unidade do pai: o título e o começo do SKU; um contra o outro, ou nenhum, é em branco */
  for (const [b, itens, quer] of [[{ nome: 'Kit 10 Lixas Disco', codigo: '10-LIXA' }, 10, 10], [{ nome: '10 X Lixas Disco Grão Liso 225mm', codigo: '10-lisa-225mm-PAI' }, 1, 10], [{ nome: 'Folha de Lixa', codigo: '1-folha-225x275mm-PAI' }, 1, 1], [{ nome: '10 x Lixas', codigo: 'LIXA' }, 1, 10],
    [{ nome: '100X Lixas', codigo: '100x-LIXA' }, 1, 100], [{ nome: 'Lixa Disco', codigo: 'LIXA-PAI' }, 1, null], [{ nome: 'Kit 10 Lixas', codigo: '5-lixa' }, 10, null], [{ nome: '10 X Lixas', codigo: '5-lixa' }, 1, null], [{ nome: '125mm Disco', codigo: '125mm-disco' }, 1, null], [{ nome: 'Kit 10 Lixas', codigo: 'LIXA' }, 10, 10], [{}, undefined, null], [null, 1, null]]) assert.strictEqual(R.sugerirPorPacote(b, itens), quer, JSON.stringify(b));
  /* como o robô chama o produto: o título sem a contagem e sem o grão, até 50 letras, em palavra inteira */
  for (const [t, quer] of [['100 X Lixas Disco Grão Liso 225mm 9 Polegadas Lixadeira Politriz KaQi GRÃO: 100', 'Disco Grão Liso 225mm 9 Polegadas Lixadeira'], ['Kit 10 Lixas Disco', 'Disco'], ['10 X Lixas Disco', 'Disco'], ['Kit 10 Lixas Disco GRÃO:40', 'Disco'], ['10 X Lixas Disco Liso Grão: 80', 'Disco Liso'], ['10 X Lixas Disco grãos : 40 e 60', 'Disco'], ['125mm Disco de Lixa', '125mm Disco de Lixa'], ['Pacote com 10 Folhas de Lixa d\'Água 225x275mm', 'd\'Água 225x275mm'],
    ['10x Lixas Anti-Empastamento 7 Polegadas 180mm 8 Furos Pluma GRÃOS:40', 'Anti-Empastamento 7 Polegadas 180mm 8 Furos Pluma'], ['Kit 5 Ganchos Metálicos', 'Kit 5 Ganchos Metálicos'], ['10 X Lixas ab', ''], ['x'.repeat(60), 'x'.repeat(50)], ['', ''], [null, '']]) { assert.strictEqual(R.sugerirDescricao(t), quer, String(t)); assert.ok(R.sugerirDescricao(t).length <= CAT.MAX_DESCRICAO); }
  /* os grãos, lidos como o robô lê (a lista do pai: o nome; sem número nele, o SKU) */
  { const v = (id, codigo, nome, var2) => ({ id, codigo, nome, variacao: var2 ? { nome: var2 } : undefined }), pai = (...l) => ({ formato: 'V', codigo: 'PAI', variacoes: l }), at = (...ids) => ids.map((id) => ({ id }));
    assert.deepStrictEqual(R.graosDoPai(pai(v(1, 'L-100', 'Lixa GRÃO:100'), v(2, 'L-40', 'Lixa GRÃO: 40'), v(3, 'L-SESSENTA', '', 'GRÃO:g60')), at(1, 2, 3)), { graos: ['40', '60', '100'] }, 'em ordem de número; sem nome na lista, o da variação');
    assert.deepStrictEqual(R.graosDoPai(pai(v(1, 'L-40', 'GRÃO:40'), v(2, 'L-240', 'GRÃO:240'), v(3, 'L-80', 'GRÃO:80')), at(1, 3)), { graos: ['40', '80'] }, 'o grão da inativa não entra na lista do que a tela mostra');
    assert.deepStrictEqual(R.graosDoPai(pai(v(1, 'L-80', 'Lixa fina'), v(2, 'L-40', 'Lixa GRÃO:40')), at('1', 2)), { graos: ['40', '80'] }, 'sem número no nome, o do SKU');
    assert.deepStrictEqual(R.graosDoPai(pai(v(1, 'L-40', 'Lixa 125mm GRÃO:40'), v(2, 'L-60', 'Lixa 125mm GRÃO:60'), v(9, 'L-VELHA', 'Lixa velha')), at(1, 2)), { graos: ['40', '60'] }, 'a inativa sem grão não atrapalha: o robô não a oferece');
    assert.strictEqual(R.graosDoPai(pai(v(1, 'L-AZUL', 'Lixa azul'), v(2, 'L-40', 'GRÃO:40')), at(1, 2)).erro, 'o robô não consegue ler o grão da variação L-AZUL do produto pai (ele procura o último número do nome ou do SKU dela)');
    assert.strictEqual(R.graosDoPai(pai(v(1, 'L-40', 'Lixa 125mm'), v(2, 'L-60', 'Lixa 125mm')), at(1, 2)).erro, 'o robô leria o mesmo grão (125) em duas variações do produto pai: L-40 e L-60', 'o nome que termina na medida: ele leria a medida, e a tela diz');
    assert.strictEqual(R.graosDoPai(pai(v(1, 'L-40-VELHA', 'GRÃO:40'), v(2, 'L-40', 'GRÃO:40')), at(2)).erro, 'o robô leria o mesmo grão (40) em duas variações do produto pai: L-40-VELHA (inativa) e L-40', 'a inativa com o mesmo grão conta: o robô lê todas e ficaria com a primeira');
    for (const [p, vs] of [[pai(v(1, 'L-40', 'GRÃO:40')), []], [pai(), at(1)], [{ formato: 'S' }, at(1)], [null, null], [pai(v(1, 'L-40', 'GRÃO:40')), undefined]]) assert.strictEqual(R.graosDoPai(p, vs).erro, 'não achei variação ativa na lista do produto pai'); }
  /* o estado de um kit que já existe, nos casos que a rede de mentira não monta */
  { zera(); const o = (perfil, conta) => ({ conta: conta || 'girassol', perfil: perfil || 'admin', base: banco()[300], vs: [{ id: 301 }, { id: 302 }, { id: 303 }], vezes: 10, itens: 10 });
    assert.deepStrictEqual([R.doKit(o(), []), R.doKit(o(), undefined), R.doKit(o(), [{ nome: 'GRÃO:Sortido', sku: 'S' }, { nome: 'GRÃO:A COMBINAR', sku: '' }, null]), R.doKit(o('admin', 'good'), [{ nome: 'GRÃO:A COMBINAR', sku: SKU }])], [null, null, null, null], 'sem extra "A COMBINAR", ou noutra empresa: nada');
    const dois = R.doKit(o(), [{ nome: 'GRÃO:A COMBINAR', sku: 'A1-A-COMBINAR' }, { nome: 'GRÃO:A COMBINAR 2', sku: 'A2-A-COMBINAR' }]);
    assert.deepStrictEqual([dois.estado, dois.sku, dois.podeLigar, dois.podeDesligar, dois.texto], ['nao_sei', null, false, false, 'Este kit tem mais de uma variação extra "A COMBINAR" (A1-A-COMBINAR, A2-A-COMBINAR): o robô das lixas não é ligado por aqui.']);
    assert.match(R.ligar(o(), [{ nome: 'GRÃO:A COMBINAR', sku: 'A1-A-COMBINAR' }, { nome: 'GRÃO:A COMBINAR 2', sku: 'A2-A-COMBINAR' }], ROBO(), 'diego').erro, /mais de uma variação extra "A COMBINAR"/);
    /* a extra sem o marcador no SKU (kit antigo, feito à mão): não liga por aqui, e diz o que falta */
    const sem = R.doKit(o(), [{ nome: 'GRÃO: A COMBINAR', sku: '100xLIXA-KIT97' }]); assert.deepStrictEqual([sem.estado, sem.podeLigar, /não tem "COMBINAR" no nome/.test(sem.motivo)], ['fora', false, true]);
    assert.match(R.ligar(o(), [{ nome: 'GRÃO:A COMBINAR', sku: '100xLIXA-KIT97' }], ROBO(), 'diego').erro, /não tem "COMBINAR" no nome/);
    /* 31/12 — a extra com o SKU terminado em "-COMBINAR", sem o "A-" (o dono: "pra economizar letras"): dá pra ligar, como a "-A-COMBINAR" */
    { const curto = R.doKit(o(), [{ nome: 'GRÃO: A COMBINAR', sku: '100-DISCO-SECO-COMBINAR' }]); assert.deepStrictEqual([curto.estado, curto.podeLigar, curto.motivo, curto.sku], ['fora', true, null, '100-DISCO-SECO-COMBINAR']); }
    for (const ruim of [null, 'sim', [], 7]) assert.match(R.ligar(o(), [{ nome: 'GRÃO:A COMBINAR', sku: SKU }], ruim, 'diego').erro, /não dá pra entender/);
    assert.strictEqual(noDisco(), null, 'nada disso gravou'); }

  /* ── as outras empresas não têm o robô: nada na prévia, e o pedido que o trouxer não cria nada ── */
  for (const pasta of ['good-drive-imagens', 'amb-drive-imagens']) {
    zera(); const m = faz(pasta), k = (await previa(m)).kits[0]; assert.deepStrictEqual([k.extra.pode, 'robo' in k.extra], [true, false], pasta + ': a extra é oferecida, sem o robô');
    let r = await criar(m, pedido(k, X(k, { preco: '80', robo: ROBO() }))); assert.deepStrictEqual([r.erro, m.posts.length, noDisco()], ['Robô das lixas: o robô das lixas não atende esta empresa', 0, null], pasta);
    r = await criar(m, pedido(k, X(k, { preco: '80' }))); assert.deepStrictEqual([r.ok, 'robo' in r, noDisco()], [true, false, null], pasta + ': a extra nasce como sempre');
    const k2 = (await previa(m)).kits[0]; assert.deepStrictEqual([k2.jaExiste, k2.extras, 'robo' in k2], [true, ['GRÃO:A COMBINAR'], false], pasta + ': e no kit que já existe também não aparece');
    assert.deepStrictEqual([await rota(m, LIGAR()), await rota(m, { extra: SKU, ligar: false })], [{ erro: 'o robô das lixas não atende esta empresa' }, { erro: 'o robô das lixas não atende esta empresa' }], pasta);
  }

  /* ── a Girassol: a prévia oferece, com o que deu pra adiantar ── */
  zera(); let m = faz(GIR), k = (await previa(m)).kits[0];
  assert.deepStrictEqual(k.extra.robo, { pode: true, porPacote: 10, descricao: 'Disco', graos: ['40', '60', '100'], max: 50 }, 'o admin: o que vem em cada unidade do pai, um nome pra conversa e os grãos que o robô vai ler');
  assert.deepStrictEqual((await previa(m, 'f')).kits[0].extra.robo, { pode: false, motivo: SO_ADMIN }, 'o funcionário cria a extra, mas não liga o robô');
  assert.deepStrictEqual([m.posts.length, noDisco()], [0, null], 'olhar não grava nada, nem no Bling nem no catálogo');

  /* o produto em que a extra não pode nascer (duas características): sem extra, não há o que oferecer do robô */
  { const m2 = faz(GIR, { muda: (b) => { for (const id of [301, 302, 303]) b[id].variacao = { nome: b[id].variacao.nome + ';TIPO:Lisa' }; } }), kk = (await previa(m2)).kits[0]; assert.deepStrictEqual([kk.extra.pode, 'robo' in kk.extra], [false, false]); }

  /* ── criando com o robô marcado: o kit nasce e o robô fica sabendo — o SKU, o pai, o total e de quantas em quantas ── */
  let r = await criar(m, pedido(k, X(k, { preco: '80', robo: ROBO() })));
  assert.deepStrictEqual([r.ok, r.criado, r.faltas, r.robo], [true, true, [], CONHECE], JSON.stringify(r)); assert.deepStrictEqual(Object.keys(r).sort(), ['avisos', 'criado', 'faltas', 'id', 'ok', 'robo', 'sku'], 'a resposta só tem o que a tela usa');
  { const e = noDisco()[SKU]; assert.deepStrictEqual([Object.keys(noDisco()), e.pai_10_lixas_codigo, e.lixas_por_kit, e.unidades_por_pacote, e.descricao, e.ativo, e.cadastrado_por], [[SKU], '10-LIXA', 100, 10, '5 polegadas Lisa', true, 'diego']);
    assert.deepStrictEqual(SERVICO.listarCatalogo()[SKU], e, 'o robô (lixas-combinar/lixasService) já enxerga o SKU, na hora');
    /* e a venda desse SKU é das que ele reconhece e sabe de qual SKU tratar */
    const venda = { order_items: [{ quantity: 1, item: { title: 'Kit 100 Lixas Disco', seller_sku: SKU, variation_attributes: [{ name: 'GRÃO', value_name: 'A COMBINAR' }] } }] };
    assert.deepStrictEqual([ML.temVariacaoACombinar(venda), ML.extrairSkuACombinar(venda).sku], [true, SKU]); }
  assert.deepStrictEqual([m.posts.length, m.posts[0].variacoes.length, m.posts[0].variacoes[3].codigo, /robo|porPacote/.test(JSON.stringify(m.posts[0]))], [1, 4, SKU, false], 'no Bling vai o kit de sempre: nada do robô entra no cadastro');

  /* ── 31/12 — o SKU da extra terminado em "-COMBINAR" (a pessoa tira o "A-" pra economizar letras): o kit nasce, o robô fica sabendo desse SKU, a venda dele é reconhecida,
     a trava da nota o segura, e no kit que já existe a tela mostra o robô ligado ── */
  { zera(); const mc = faz(GIR), kc = (await previa(mc)).kits[0], CURTO = '100xLIXA-SECO-COMBINAR', FISCAL = require('../lib/fiscal/lixas-a-combinar');
    const rc = await criar(mc, pedido(kc, X(kc, { sku: CURTO, preco: '80', robo: ROBO() })));
    assert.deepStrictEqual([rc.ok, rc.faltas, rc.robo, Object.keys(noDisco()), mc.posts[0].variacoes[3].codigo], [true, [], 'O robô das lixas conhece a ' + CURTO + ': o cliente escolhe 100 lixas, de 10 em 10, entre os grãos do 10-LIXA.', [CURTO], CURTO], JSON.stringify(rc));
    const venda = { order_items: [{ quantity: 1, item: { title: 'Kit 100 Lixas Disco', seller_sku: CURTO, variation_attributes: [{ name: 'GRÃO', value_name: 'A COMBINAR' }] } }] };
    assert.deepStrictEqual([ML.temVariacaoACombinar(venda), ML.extrairSkuACombinar(venda).sku, SERVICO.listarCatalogo()[CURTO].lixas_por_kit, FISCAL.temLixaACombinar([{ codigo: CURTO }])], [true, CURTO, 100, true]);
    const k2 = (await previa(mc)).kits[0]; assert.deepStrictEqual([k2.jaExiste, k2.robo.sku, k2.robo.estado, k2.robo.podeDesligar, k2.robo.motivo], [true, CURTO, 'ligado', true, null], JSON.stringify(k2.robo)); }

  /* ── sem marcar o robô (ou em branco), a extra nasce e o catálogo não muda ── */
  for (const extra of [{}, { robo: null }, { robo: undefined }]) { zera(); m = faz(GIR); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k, Object.assign({ preco: '80' }, extra)))); assert.deepStrictEqual([r.ok, 'robo' in r, noDisco()], [true, false, null], JSON.stringify(extra)); }

  /* ── o que não serve é dito ANTES de criar: nada no Bling, nada no catálogo ── */
  for (const [extra, diz, tok] of [[{ robo: ROBO({ porPacote: '' }) }, /^Robô das lixas: diga quantas lixas vêm em cada unidade do produto pai \(de 1 a 1000\)$/], [{ robo: ROBO({ porPacote: '0' }) }, /de 1 a 1000/], [{ robo: ROBO({ porPacote: 'dez' }) }, /de 1 a 1000/], [{ robo: ROBO({ porPacote: '1e2' }) }, /de 1 a 1000/],
    [{ robo: ROBO({ porPacote: '10,5' }) }, /de 1 a 1000/], [{ robo: ROBO({ porPacote: 1001 }) }, /de 1 a 1000/], [{ robo: {} }, /de 1 a 1000/], [{ robo: ROBO({ descricao: ' ' }) }, /^Robô das lixas: diga como o robô chama este produto na conversa com o cliente/], [{ robo: ROBO({ descricao: 'x'.repeat(51) }) }, /tem 51 letras: cabe até 50/],
    [{ robo: 'sim' }, /^o pedido de avisar o robô das lixas veio de um jeito que não dá pra entender$/], [{ robo: [] }, /não dá pra entender/], [{ robo: true }, /não dá pra entender/],
    [{ nome: 'Sortido', sku: '100xLIXA-SORTIDO-A-COMBINAR', robo: ROBO() }, /^o robô das lixas só reconhece a variação com "A COMBINAR" no nome \(esta se chama "Sortido"\)$/],
    [{ sku: '100xLIXA-SORTIDO', robo: ROBO() }, /^Robô das lixas: o SKU 100xLIXA-SORTIDO não tem "COMBINAR" no nome: é esse pedaço que segura a nota automática .* \(ex\.: 100xLIXA-SORTIDO-COMBINAR ou 100xLIXA-SORTIDO-A-COMBINAR\)$/],
    [{ sku: Object.keys(doCodigo).find((s) => CAT.MARCADOR.test(s)), robo: ROBO() }, /^Robô das lixas: o .* já está no catálogo dele, no código, com outros dados \(pai .*\)$/],
    [{ robo: ROBO() }, new RegExp('^Robô das lixas: ' + SO_ADMIN + '$'), 'f']]) {
    zera(); m = faz(GIR); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k, Object.assign({ preco: '80' }, extra))), tok);
    assert.match(String(r.erro), diz, JSON.stringify(extra)); assert.deepStrictEqual([r.criado, m.posts.length, noDisco()], [undefined, 0, null], 'nada criado: ' + JSON.stringify(extra));
  }
  /* o funcionário cria a extra sem o robô, como qualquer um */
  zera(); m = faz(GIR); k = (await previa(m, 'f')).kits[0]; r = await criar(m, pedido(k, X(k, { preco: '80' })), 'f'); assert.deepStrictEqual([r.ok, noDisco()], [true, null]);
  /* o catálogo que não dá pra ler: não cria o kit prometendo um aviso que não vai poder dar */
  zera(); fs.writeFileSync(ARQ_TELA, 'lixo'); CAT.esquecer(); m = faz(GIR); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k, { preco: '80', robo: ROBO() })));
  assert.match(r.erro, /^Robô das lixas: não consegui ler o catálogo dele \(o cadastro das lixas feito pela tela: o conteúdo não é um JSON\)$/); assert.deepStrictEqual([m.posts.length, fs.readFileSync(ARQ_TELA, 'utf8')], [0, 'lixo']);

  /* ── o pai que o robô não conseguiria ler: a tela diz antes, e o robô não é ligado (a extra, sozinha, continua podendo) ── */
  for (const [muda, diz] of [[(b) => { b[302].nome = 'Lixas Disco Média'; b[302].codigo = 'LIXA-MEDIA'; }, /^o robô não consegue ler o grão da variação LIXA-MEDIA do produto pai/],
    [(b) => { for (const id of [301, 302, 303]) b[id].nome = 'Lixa Disco 125mm'; }, /^o robô leria o mesmo grão \(125\) em duas variações do produto pai: 10-LIXA-40 e 10-LIXA-60$/]]) {
    zera(); m = faz(GIR, { muda }); k = (await previa(m)).kits[0]; assert.deepStrictEqual([k.extra.pode, k.extra.robo.pode], [true, false]); assert.match(k.extra.robo.motivo, diz);
    r = await criar(m, pedido(k, X(k, { preco: '80', robo: ROBO() }))); assert.match(r.erro, new RegExp('^Robô das lixas: ' + diz.source.slice(1))); assert.deepStrictEqual([m.posts.length, noDisco()], [0, null]);
    r = await criar(m, pedido(k, X(k, { preco: '80' }))); assert.strictEqual(r.ok, true, 'sem o robô, a extra nasce');
    /* e o kit que já existe diz por que não liga */
    const k2 = (await previa(m)).kits[0]; assert.deepStrictEqual([k2.robo.estado, k2.robo.podeLigar, k2.robo.graos], ['fora', false, null]); assert.match(k2.robo.motivo, diz); assert.match((await rota(m, LIGAR())).erro, diz);
  }

  /* ── o kit nasceu e o aviso NÃO deu: o kit fica criado, a tela diz, e o botão do kit que já existe resolve ── */
  zera(); m = faz(GIR, { antes: (met) => { if (met === 'POST') fs.writeFileSync(ARQ_TELA, 'estragou no meio'); return null; } }); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k, { preco: '80', robo: ROBO() })));
  assert.deepStrictEqual([r.criado, r.ok, 'robo' in r, 'erro' in r, m.posts.length], [true, false, false, false, 1], JSON.stringify(r));
  assert.deepStrictEqual(r.faltas, ['o robô das lixas NÃO foi avisado: o cadastro das lixas feito pela tela não pôde ser lido (o conteúdo não é um JSON): não gravei por cima dele. Aperte "Ver os kits": o kit que já existe tem o botão de ligar']);
  /* o Bling não gravou a variação extra: sem ela no kit, o robô não é avisado de um SKU que não existe */
  zera(); m = faz(GIR, { some: (v) => /COMBINAR/.test(v.codigo) }); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k, { preco: '80', robo: ROBO() })));
  assert.deepStrictEqual([r.criado, r.ok, 'robo' in r, noDisco()], [true, false, false, null]); assert.ok(r.faltas.includes('o robô das lixas NÃO foi avisado: não consegui confirmar a variação "A COMBINAR" no kit criado. Aperte "Ver os kits": o kit que já existe tem o botão de ligar'), JSON.stringify(r.faltas));
  /* o Bling gravou o SKU de outro jeito: o que vai pro robô é o que está no Bling (é o que chega na venda) */
  zera(); m = faz(GIR, { mexe: (n) => { if (/COMBINAR/.test(n.codigo)) n.codigo = n.codigo.toLowerCase(); } }); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k, { preco: '80', robo: ROBO() })));
  assert.deepStrictEqual([r.criado, Object.keys(noDisco()), /conhece a 100xlixa-combinar:/.test(r.robo)], [true, ['100xlixa-combinar'], true], JSON.stringify(r));

  /* ── o kit que JÁ existe: o que o robô sabe da "A COMBINAR" dele, ligar e desligar ── */
  zera(); m = faz(GIR); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k, { preco: '80' }))); assert.deepStrictEqual([r.ok, noDisco()], [true, null]);
  const FORA = { sku: SKU, estado: 'fora', texto: 'O robô das lixas ainda não conhece a ' + SKU + '.', porPacote: 10, descricao: 'Disco', graos: ['40', '60', '100'], podeLigar: true, podeDesligar: false, motivo: null, difere: false, max: 50 };
  let k2 = (await previa(m)).kits[0]; assert.deepStrictEqual([k2.jaExiste, k2.extras, k2.robo], [true, ['GRÃO:A COMBINAR'], FORA]);
  assert.deepStrictEqual((await previa(m, 'f')).kits[0].robo, Object.assign({}, FORA, { podeLigar: false, motivo: SO_ADMIN }), 'o funcionário vê, e não liga');
  /* quem não pode, e o que não serve: nada gravado */
  const gravado = [m.posts.length, m.gravou.length];
  for (const [c, diz, tok] of [[LIGAR(), new RegExp('^' + SO_ADMIN + '$'), 'f'], [LIGAR({ ligar: undefined }), /^diga se é pra ligar ou desligar o robô$/], [LIGAR({ ligar: 'sim' }), /ligar ou desligar/], [LIGAR({ ligar: 1 }), /ligar ou desligar/], [{}, /ligar ou desligar/],
    [LIGAR({ vezes: 1 }), /^diga quantos do 10-LIXA vão no kit$/], [LIGAR({ sku: ' ' }), /diga o SKU do kit/], [LIGAR({ skuBase: 'NAO-EXISTE' }), /não existe no Bling/], [LIGAR({ skuBase: '10-LIXA-40' }), /^o robô das lixas é pra kit de produto com variações$/], [LIGAR({ sku: 'OUTRO-KIT' }), /^o OUTRO-KIT não existe no Bling$/],
    [LIGAR({ vezes: 5 }), /^o 100xLIXA do Bling não é 5 x nenhuma variação do 10-LIXA: não mexo no robô por ele$/], [LIGAR({ porPacote: '' }), /^diga quantas lixas vêm em cada unidade do produto pai/], [LIGAR({ porPacote: '3,5' }), /de 1 a 1000/], [LIGAR({ descricao: '' }), /^diga como o robô chama este produto/], [LIGAR({ descricao: 'x'.repeat(51) }), /cabe até 50/],
    [{ extra: SKU, ligar: false }, new RegExp('^' + SO_ADMIN + '$'), 'f'], [{ ligar: false }, /^diga o SKU da variação "A COMBINAR"$/], [{ extra: ' ', ligar: false }, /diga o SKU da variação/], [{ extra: 7, ligar: false }, /diga o SKU da variação/], [{ extra: SKU, ligar: false }, new RegExp('^o ' + SKU + ' não está no catálogo do robô$')],
    [{ extra: Object.keys(doCodigo)[0], ligar: false }, /está no catálogo do robô pelo código: quem desliga é uma mudança no código/]]) { r = await rota(m, c, tok); assert.match(String(r.erro), diz, JSON.stringify(c)); assert.strictEqual('ok' in r, false); }
  assert.deepStrictEqual([noDisco(), m.posts.length, m.gravou.length], [null].concat(gravado));
  assert.strictEqual((await m.pedir('/api/kit-robo', LIGAR(), 'ninguem')).st, 401, 'sem sessão não entra');
  /* ligar: lê o kit no Bling (o SKU da variação vem de lá), grava no catálogo e devolve o estado novo — e NADA é gravado no Bling */
  r = await rota(m, LIGAR({ porPacote: ' 10 ', descricao: ' 5  polegadas Lisa ' }));
  const LIGADO = Object.assign({}, FORA, { estado: 'ligado', texto: CONHECE, descricao: '5 polegadas Lisa', podeLigar: false, podeDesligar: true });
  assert.deepStrictEqual(r, { ok: true, robo: LIGADO }); assert.deepStrictEqual([m.posts.length, m.gravou.length], gravado, 'ligar o robô não mexe no Bling');
  { const e = noDisco()[SKU]; assert.deepStrictEqual([e.pai_10_lixas_codigo, e.lixas_por_kit, e.unidades_por_pacote, e.descricao, e.ativo, e.cadastrado_por, SERVICO.listarCatalogo()[SKU]], ['10-LIXA', 100, 10, '5 polegadas Lisa', true, 'diego', e]); }
  assert.deepStrictEqual([(await previa(m)).kits[0].robo, (await previa(m, 'f')).kits[0].robo], [LIGADO, Object.assign({}, LIGADO, { podeDesligar: false })], 'a prévia mostra ligado; o funcionário vê, sem botão');
  /* desligar: sem o Bling (tem que funcionar com ele fora do ar e com o kit já apagado) */
  { const antes = m.pedidos.n; r = await rota(m, { extra: ' ' + SKU + ' ', ligar: false }); assert.deepStrictEqual([r, m.pedidos.n - antes, noDisco()[SKU].ativo, noDisco()[SKU].desligado_por], [{ ok: true, sku: SKU }, 0, false, 'diego']); }
  assert.deepStrictEqual(await SERVICO.getGraosDisponiveisPorSkuACombinar(SKU), { ok: false, erro: 'SKU "' + SKU + '" está marcado como inativo no catalogo' }, 'desligado, o robô não conversa por esse SKU');
  k2 = (await previa(m)).kits[0]; assert.deepStrictEqual(k2.robo, Object.assign({}, FORA, { estado: 'desligado', descricao: '5 polegadas Lisa', texto: 'O robô das lixas está DESLIGADO pra ' + SKU + ' (pai 10-LIXA, 100 lixas, de 10 em 10).' }), 'desligado: dá pra ligar de novo, com o que estava');
  r = await rota(m, LIGAR({ porPacote: '5', descricao: 'outro nome' })); assert.deepStrictEqual([r.ok, r.robo.estado, r.robo.texto, noDisco()[SKU].lixas_por_kit, noDisco()[SKU].unidades_por_pacote, noDisco()[SKU].ativo], [true, 'ligado', 'O robô das lixas conhece a ' + SKU + ': o cliente escolhe 50 lixas, de 5 em 5, entre os grãos do 10-LIXA.', 50, 5, true], 'ligar de novo religa, com o que a pessoa disse agora');
  /* o catálogo diz outra coisa do que este kit é: a tela mostra, e o admin acerta */
  CAT.registrar({ sku: SKU, pai: 'OUTRO-PAI', lixasPorKit: 100, porPacote: 10, descricao: 'velho' }, 'alguem'); k2 = (await previa(m)).kits[0];
  assert.deepStrictEqual([k2.robo.estado, k2.robo.difere, k2.robo.podeLigar, k2.robo.podeDesligar, k2.robo.porPacote, k2.robo.texto], ['ligado', true, true, true, 10, 'O robô das lixas conhece a ' + SKU + ': o cliente escolhe 100 lixas, de 10 em 10, entre os grãos do OUTRO-PAI. Isso não bate com este kit (10 x 10-LIXA).']);
  r = await rota(m, LIGAR()); assert.deepStrictEqual([r.robo.difere, r.robo.texto, noDisco()[SKU].pai_10_lixas_codigo], [false, CONHECE, '10-LIXA']);
  /* o mesmo pai, mas um total que não é deste kit (100 lixas de 5 em 5, num kit de 10 x o pai): difere, e o campo volta à sugestão */
  CAT.registrar({ sku: SKU, pai: '10-LIXA', lixasPorKit: 100, porPacote: 5, descricao: 'velho' }, 'alguem'); k2 = (await previa(m)).kits[0];
  assert.deepStrictEqual([k2.robo.difere, k2.robo.podeLigar, k2.robo.porPacote, k2.robo.descricao], [true, true, 10, 'velho']); r = await rota(m, LIGAR()); assert.deepStrictEqual([r.robo.difere, noDisco()[SKU].unidades_por_pacote], [false, 10]);
  /* o kit do Bling que não é N x as variações deste pai (alguém mexeu na composição): o robô não é oferecido nele */
  { const comp = Object.values(m.banco).filter((p) => p.variacao && p.estrutura && (p.estrutura.componentes || []).length === 1 && p.id >= 700), era = comp.map((p) => p.estrutura.componentes[0].quantidade);
    comp.forEach((p) => { p.estrutura.componentes[0].quantidade = 7; }); k2 = (await previa(m)).kits[0]; assert.deepStrictEqual([comp.length, k2.jaExiste, k2.extras, 'robo' in k2], [3, true, ['GRÃO:A COMBINAR'], false]);
    assert.match((await rota(m, LIGAR())).erro, /não é 10 x nenhuma variação do 10-LIXA/); comp.forEach((p, i) => { p.estrutura.componentes[0].quantidade = era[i]; }); assert.strictEqual((await previa(m)).kits[0].robo.estado, 'ligado'); }
  /* o catálogo que não dá pra ler: "não sei", sem botão */
  fs.writeFileSync(ARQ_TELA, 'lixo'); CAT.esquecer(); k2 = (await previa(m)).kits[0];
  assert.deepStrictEqual([k2.robo.estado, k2.robo.podeLigar, k2.robo.podeDesligar, k2.robo.texto], ['nao_sei', false, false, 'Não consegui ler o catálogo do robô das lixas agora (o cadastro das lixas feito pela tela: o conteúdo não é um JSON).']);
  assert.match((await rota(m, LIGAR())).erro, /não gravei por cima dele/); assert.match((await rota(m, { extra: SKU, ligar: false })).erro, /não gravei por cima dele/); assert.strictEqual(fs.readFileSync(ARQ_TELA, 'utf8'), 'lixo');
  /* o kit sem a extra: o robô não aparece, e ligar diz o que falta */
  zera(); m = faz(GIR); k = (await previa(m)).kits[0]; await criar(m, pedido(k)); k2 = (await previa(m)).kits[0]; assert.deepStrictEqual([k2.jaExiste, 'robo' in k2], [true, false]);
  assert.strictEqual((await rota(m, LIGAR())).erro, 'este kit não tem a variação extra "A COMBINAR" no Bling');
  /* a extra com outro nome: o robô não a reconheceria na venda, então não aparece */
  zera(); m = faz(GIR); k = (await previa(m)).kits[0]; await criar(m, pedido(k, X(k, { nome: 'Sortido', sku: '100xLIXA-SORTIDO', preco: '80' }))); k2 = (await previa(m)).kits[0]; assert.deepStrictEqual([k2.extras, 'robo' in k2], [['GRÃO:Sortido'], false]);
  /* a "A COMBINAR" que já está no catálogo pelo CÓDIGO, de outro pai: a tela diz, e por aqui não muda */
  { zera(); const doCod = Object.keys(doCodigo).find((s) => CAT.MARCADOR.test(s)); m = faz(GIR); k = (await previa(m)).kits[0]; r = await criar(m, pedido(k, X(k, { sku: doCod, preco: '80' }))); assert.strictEqual(r.ok, true, JSON.stringify(r));
    k2 = (await previa(m)).kits[0]; assert.deepStrictEqual([k2.robo.sku, k2.robo.estado, k2.robo.difere, k2.robo.podeLigar, k2.robo.podeDesligar, k2.robo.motivo], [doCod, 'ligado', true, false, false, 'o cadastro dele está no código: só muda lá']);
    assert.match((await rota(m, LIGAR())).erro, /já está no catálogo do robô, no código, com outros dados/); assert.strictEqual(noDisco(), null); }

  /* ── a tela de produção ── */
  const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'drive-imagens-kit-tela.html'), 'utf8'), tem = (re, o) => assert.ok(re.test(html), 'a tela: ' + o);
  { const fonte = /const ehAC=[\s\S]*?\n(?=function camposRobo\()/.exec(html)[0], f = new Function(fonte + ';return {ehAC,dizRobo,dizNome}')();
    for (const n of ['A COMBINAR', ' à   combinar ', 'a combinar (escolha)', 'COMBINAR', 'Sortido', 'A-COMBINAR', '']) assert.strictEqual(f.ehAC(n), R.ehACombinar(n), 'a tela e o servidor dizem o mesmo do nome ' + JSON.stringify(n));
    /* (31/12) o dono, sem saber o que pôr no campo ("os campos na tela confundem … para esse caso de agora, que o produto origem pai já nasce pacotinho de 5 lixas. Quando eu
       for criar o A COMBINAR de 10 lixas, qto eu coloco ali?"): a frase diz de qual produto é o número (o pacote da origem), quantos dele vão no kit e a conta */
    assert.deepStrictEqual([f.dizRobo(10, '10', ['40', '60'], '10-LIXA'), f.dizRobo(10, '1', [], '1-FOLHA'), f.dizRobo(10, '', ['40'], 'P'), f.dizRobo(10, '0', ['40'], 'P'), f.dizRobo(10, '1,5', ['40'], 'P'), f.dizRobo(10, '10', null, 'P')],
      ['O 10-LIXA é pacote de 10 lixas e este kit leva 10: o cliente escolhe 100 lixas, de 10 em 10, entre os grãos 40, 60 (os que tiverem estoque na hora).', 'O 1-FOLHA é 1 lixa e este kit leva 10: o cliente escolhe 10 lixas, de 1 em 1.', '', '', '', 'O P é pacote de 10 lixas e este kit leva 10: o cliente escolhe 100 lixas, de 10 em 10.']);
    assert.strictEqual(f.dizRobo(2, '5', ['600', '800', '1000', '1500', '2000'], '5x225x275-UMD-PAI'), 'O 5x225x275-UMD-PAI é pacote de 5 lixas e este kit leva 2: o cliente escolhe 10 lixas, de 5 em 5, entre os grãos 600, 800, 1000, 1500, 2000 (os que tiverem estoque na hora).', 'o kit da foto do dono');
    /* (31/12) ONDE o nome é usado, com um exemplo — o dono: "coloca um campo em algum lugar dizendo um exemplo do texto de como o robô vai usar, senão pode confundir mais tarde ou outra
       pessoa". É a descrição de cada linha do pedido no Bling depois da escolha ("<nome> GRÃO <grão>", lixas-combinar/blingPedidos); o grão do exemplo é o 1º que o kit tem */
    assert.deepStrictEqual([f.dizNome("Lixas Folhas D'Água 225x275mm", ['600', '800']), f.dizNome('Disco', []), f.dizNome('Disco', null), f.dizNome('', ['600']), f.dizNome('', null)],
      [' Exemplo: no pedido do Bling, cada grão escolhido vira uma linha "Lixas Folhas D\'Água 225x275mm GRÃO 600" (esse nome não aparece na mensagem pro cliente; não ponha a quantidade do kit nele).', ' Exemplo: no pedido do Bling, cada grão escolhido vira uma linha "Disco GRÃO 80" (esse nome não aparece na mensagem pro cliente; não ponha a quantidade do kit nele).',
        ' Exemplo: no pedido do Bling, cada grão escolhido vira uma linha "Disco GRÃO 80" (esse nome não aparece na mensagem pro cliente; não ponha a quantidade do kit nele).', ' Diga como o robô chama o produto: é o nome de cada linha do pedido no Bling (exemplo: "Lixa Folha 225x275mm GRÃO 600").', ' Diga como o robô chama o produto: é o nome de cada linha do pedido no Bling (exemplo: "Lixa Folha 225x275mm GRÃO 80").']);
    /* e o exemplo é o que o robô faz de verdade: a linha do pedido sai do mesmo jeito no código de produção dele */
    assert.ok(/descricao: descricaoBase \? `\$\{descricaoBase\} GRÃO \$\{g\.grao\}`/.test(fs.readFileSync(path.join(__dirname, '..', 'lixas-combinar', 'blingPedidos.js'), 'utf8')), 'o robô monta a linha do pedido como "<nome> GRÃO <grão>" (se isso mudar, o exemplo da tela muda junto)');
    /* as funções da tela, com uma página de mentira: a linha do robô só aparece com a extra marcada E "A COMBINAR" no nome; já vem marcada */
    const fn = /function camposRobo\([\s\S]*?\n(?=\/\* o kit que já existe e tem a "A COMBINAR")/.exec(html)[0], feitos = [];
    const el = (t, cl, tx) => { const e = { tag: t, className: cl || '', textContent: tx == null ? '' : tx, dataset: {}, value: '', hidden: false, filhos: [], append(...x) { e.filhos.push(...x); } }; feitos.push(e); return e; };
    const roda = (Rb, marcada, nome) => { feitos.length = 0; const m2 = { checked: marcada }, I = { nome: { value: nome } }; const rb = new Function('el', 'atual', 'X', 'k', 'I', 'm', fonte + fn + ';return roboNovo(X,k,I,m)')(el, { base: { sku: '10-LIXA' } }, { robo: Rb }, { vezes: 10 }, I, m2); return { rb, m2, I, por: (a) => feitos.find((e) => e.dataset.r === a), marca: feitos.find((e) => e.dataset.robo), nota: feitos.filter((e) => e.className === 'nota' || e.className === 'av').pop() }; };
    let t = roda(undefined, true, 'A COMBINAR'); t.rb.ve(); assert.deepStrictEqual([t.rb.w.hidden, t.rb.w.filhos.length, t.marca], [true, 0, undefined], 'empresa sem o robô: nada');
    t = roda({ pode: false, motivo: SO_ADMIN }, true, 'A COMBINAR'); t.rb.ve(); assert.deepStrictEqual([t.rb.w.hidden, t.marca, t.rb.w.filhos[0].textContent], [false, undefined, '🤖 O robô das lixas não vai ser avisado por aqui: ' + SO_ADMIN + '.']);
    t = roda({ pode: true, porPacote: 10, descricao: 'Disco', graos: ['40', '60'], max: 50 }, false, 'A COMBINAR'); assert.strictEqual(t.rb.w.hidden, true, 'nasce escondida'); t.rb.ve(); assert.strictEqual(t.rb.w.hidden, true, 'extra desmarcada: escondida');
    t.m2.checked = true; t.rb.ve(); assert.deepStrictEqual([t.rb.w.hidden, t.marca.type, t.marca.checked, t.por('porPacote').value, t.por('descricao').value, t.por('descricao').maxLength, t.nota.textContent, t.nota.className], [false, 'checkbox', true, '10', 'Disco', 50, 'O 10-LIXA é pacote de 10 lixas e este kit leva 10: o cliente escolhe 100 lixas, de 10 em 10, entre os grãos 40, 60 (os que tiverem estoque na hora). Exemplo: no pedido do Bling, cada grão escolhido vira uma linha "Disco GRÃO 40" (esse nome não aparece na mensagem pro cliente; não ponha a quantidade do kit nele).', 'nota']);
    /* mexeu no nome: o exemplo acompanha na hora; apagou: a tela pede o nome (e a conta das lixas continua lá) */
    t.por('descricao').value = ' Lixa Folha Seco '; t.por('descricao').oninput(); assert.match(t.nota.textContent, /de 10 em 10, entre os grãos 40, 60 \(os que tiverem estoque na hora\)\. Exemplo: no pedido do Bling, cada grão escolhido vira uma linha "Lixa Folha Seco GRÃO 40" /);
    t.por('descricao').value = ' '; t.por('descricao').oninput(); assert.match(t.nota.textContent, /^O 10-LIXA é pacote de 10 lixas .*\. Diga como o robô chama o produto: é o nome de cada linha do pedido no Bling \(exemplo: "Lixa Folha 225x275mm GRÃO 40"\)\.$/); t.por('descricao').value = 'Disco'; t.por('descricao').oninput();
    assert.deepStrictEqual(feitos.filter((e) => e.tag === 'label' && e.className !== 'fotos').map((e) => [e.className, e.textContent]), [['c1', 'Lixas em 1 pacote da origem'], ['c3', 'Como o robô chama o produto na conversa']], 'o campo diz de quê é o número: do pacote da origem (e na largura em que o rótulo cabe em 2 linhas, não em 3)');
    t.I.nome.value = 'Sortido'; t.rb.ve(); assert.strictEqual(t.rb.w.hidden, true, 'outro nome: o robô não a reconheceria, a linha some'); t.I.nome.value = 'a combinar'; t.rb.ve(); assert.strictEqual(t.rb.w.hidden, false);
    t.por('porPacote').value = ' '; t.por('porPacote').oninput(); assert.deepStrictEqual([t.nota.className, t.nota.textContent], ['av', 'Diga quantas lixas vêm em 1 pacote do 10-LIXA (não o total do kit).']); t.por('porPacote').value = '5'; t.por('porPacote').oninput(); assert.match(t.nota.textContent, /^O 10-LIXA é pacote de 5 lixas e este kit leva 10: o cliente escolhe 50 lixas, de 5 em 5/);
    const linha = feitos.find((e) => e.className === 'linha'); t.marca.checked = false; t.marca.onchange(); assert.deepStrictEqual([linha.hidden, t.nota.hidden], [true, true], 'desmarcado o robô, os campos dele somem');
    t = roda({ pode: true, porPacote: null, descricao: '', graos: ['40'], max: 50 }, true, 'A COMBINAR'); assert.deepStrictEqual([t.por('porPacote').value, t.nota.className], ['', 'av'], 'sem sugestão: em branco, e a tela pede'); }
  tem(/const rb=roboNovo\(X,k,I,m\);const antes=I\.nome\.oninput;I\.nome\.oninput=\(\)=>\{antes\(\);rb\.ve\(\)\};/, 'mudar o nome da extra mostra ou esconde a linha do robô');
  tem(/m\.onchange=\(\)=>\{f\.hidden=n\.hidden=!m\.checked;rb\.ve\(\);/, 'marcar a extra mostra a linha do robô'); tem(/d\.append\(l,f,n,rb\.w\);rb\.ve\(\);q\.append\(d\)\}/, 'a linha do robô fica dentro da linha da extra');
  tem(/cs\.forEach\(\(c,i\)=>\{const rb=c\.querySelector\('\[data-robo\]'\);if\(kits\[i\]\.extra&&rb&&rb\.checked&&!rb\.closest\('\[hidden\]'\)\)\{const o=\{\};c\.querySelectorAll\('\[data-r\]'\)\.forEach\(x=>o\[x\.dataset\.r\]=x\.value\.trim\(\)\);kits\[i\]\.extra\.robo=o\}\}\);/, 'o robô só vai no pedido com a extra marcada, a linha dele à vista e a caixinha marcada');
  tem(/\+\(k\.extra&&k\.extra\.robo\?' \(avisa o robô das lixas\)':''\)/, 'a pergunta antes de criar diz que o robô vai ser avisado'); tem(/if\(x\.criado&&x\.robo\)cs\[i\]\.append\(el\('div','ok','🤖 '\+x\.robo\)\);/, 'criado e avisado: a tela diz o que o robô ficou sabendo');
  tem(/cs\[i\]\.querySelectorAll\('\[data-robo\],\[data-r\]'\)\.forEach\(e=>e\.disabled=true\)/, 'criado o kit, a linha do robô trava junto');
  tem(/await api\('kit-robo',\{skuBase:atual\.base\.sku,sku:k\.sku,vezes:k\.vezes,porPacote:C\.P\.value\.trim\(\),descricao:C\.D\.value\.trim\(\),ligar:true\}\)/, 'ligar manda o kit, quantas lixas e o nome'); tem(/await api\('kit-robo',\{extra:R\.sku,ligar:false\}\)/, 'desligar manda só o SKU da variação');
  tem(/if\(k\.robo\)roboDoKit\(c,k\);acertar\(c,k\);/, 'o kit que já existe mostra o que o robô sabe da "A COMBINAR" dele');
  tem(/if\(R\.podeLigar\)\{/, 'o botão de ligar só quando o servidor diz que pode'); tem(/if\(R\.podeDesligar\)\{const b=el\('button','sec','Desligar o robô'\)/, 'desligar é um botão pequeno, e só quando pode');

  /* ── 31/12 — as lixas como o dono cadastra (os SKUs e os títulos são os da planilha de produtos dele): o título "10 x Lixas …", o pai "10-AE-8f-225mm-PAI", as variações
     "10-AE-8f-g100-225mm". O SKU do kit é TOTAL x CÓDIGO DO ITEM ("Pra daqui pra frente eu iria de total x código da lixa: 40xAE-8f-225mm-G100 e 20x225x275-SECO-G100. = ok
     vamos assim"), o -PAI fica só no pai do kit, cada variação leva o grão dela, e a extra sai sem o -PAI e termina em -COMBINAR, sem o "A-" ("pra economizar letras") —
     é ESSE SKU que o robô passa a conhecer e reconhece na venda, e que a trava da nota segura ── */
  { zera(); const PAI = '10-AE-8f-225mm-PAI', T = 'Lixas 9 Pol. 225mm Anti Empastamento 8 Furos Pluma Roto Orbital Parede Teto Politriz Polimento', GS = [40, 60, 100], FISCAL = require('../lib/fiscal/lixas-a-combinar');
    const muda = (b, f) => { Object.assign(b[300], { codigo: PAI, nome: '10 x ' + T, descricaoCurta: 'São 10 x Lixas. ' + PAI + '.' }); f.forEach((v, i) => Object.assign(v, { codigo: '10-AE-8f-g' + GS[i] + '-225mm', nome: '10 x ' + T + ' GRÃO:' + GS[i] })); };
    const m3 = faz(GIR, { muda }), ks = (await m3.pedir('/api/kit-previa', { skuBase: PAI, vezes: [4, 10] })).j.kits, vars = (n) => GS.map((g) => n + 'xAE-8f-225mm-G' + g);
    assert.deepStrictEqual(ks.map((x) => [x.sku, x.nome, x.variacoes.map((v) => v.sku), x.extra.nome, x.extra.sku, x.extra.robo.porPacote, x.extra.robo.graos]), [
      ['40xAE-8f-225mm-PAI', '40 x ' + T, vars(40), 'A COMBINAR', '40xAE-8f-225mm-COMBINAR', 10, ['40', '60', '100']],
      ['100xAE-8f-225mm-PAI', '100 x ' + T, vars(100), 'A COMBINAR', '100xAE-8f-225mm-COMBINAR', 10, ['40', '60', '100']]], 'a sugestão: total x código');
    assert.ok(ks.every((x) => [x.sku, x.extra.sku, ...x.variacoes.map((v) => v.sku)].every((c) => c.length <= 28)), 'e nenhum SKU passa das 28 letras que o dono usa de teto ("o ideal é não passar acho q de 28 caracteres")');
    /* "Deixa uns dizeres na tela do Criar Kits, informando o padrão ouro nosso d como tem q ser": os exemplos escritos na tela são os que a prévia de produção dá pra esta
       família (o kit, a variação com o grão no fim, a extra) — mudou a regra e não mudou o texto, este teste cai */
    { const padrao = ((/<details class="padrao">([\s\S]*?)<\/details>/.exec(html) || [])[1] || '').replace(/<[^>]+>/g, '');
      for (const c of ['(origem) → ' + ks[0].sku + ' (kit)', 'com o grão no fim → ' + ks[0].variacoes[2].sku + '.', 'termina em -COMBINAR → ' + ks[0].extra.sku + '.']) assert.ok(padrao.includes(c), 'o padrão escrito na tela mostra o que a tela sugere: ' + c); }
    /* a variação do kit: o SKU do KIT sem o -PAI + "-G" + o grão ("As variações eu tiro o -PAI do final", "sempre coloco G40, G60 ou G80 no SKU da variação") — o grão vai pro
       fim mesmo com o do pai no meio ("10-AE-8f-g100-225mm"). Só quando se sabe: o que não é UM grão em número, ou o kit que não termina em -PAI, segue o SKU da variação do pai */
    { const daVar = async (codigoPai, nomes) => { zera(); const mm = faz(GIR, { muda: (b, f) => { Object.assign(b[300], { codigo: codigoPai, nome: '10 x ' + T }); f.forEach((v, i) => { Object.assign(v, { codigo: '10-AE-8f-g' + GS[i] + '-225mm', nome: '10 x ' + T + ' ' + nomes[i], variacao: Object.assign({}, v.variacao, { nome: nomes[i] }) }); }); } });
        const r = (await mm.pedir('/api/kit-previa', { skuBase: codigoPai, vezes: [4] })).j; return r.kits ? r.kits[0].variacoes.map((v) => v.sku) : r; };
      assert.deepStrictEqual(await daVar(PAI, ['Grão: 40', 'GRAO:60', 'GRÃO : 100']), ['40xAE-8f-225mm-G40', '40xAE-8f-225mm-G60', '40xAE-8f-225mm-G100'], 'o nome do grão escrito de outro jeito');
      assert.deepStrictEqual(await daVar(PAI, ['GRÃO:P40', 'GRÃO:60 fina', 'COR:100']), ['40xAE-8f-g40-225mm', '40xAE-8f-g60-225mm', '40xAE-8f-g100-225mm'], 'o que não é um grão em número segue o SKU da variação do pai');
      assert.deepStrictEqual(await daVar(PAI, ['GRÃO:40;COR:Azul', 'GRÃO:60;COR:Azul', 'GRÃO:100;COR:Azul']), ['40xAE-8f-g40-225mm', '40xAE-8f-g60-225mm', '40xAE-8f-g100-225mm'], 'duas características: não é só o grão');
      assert.deepStrictEqual(await daVar('10-AE-8f-225mm', ['GRÃO:40', 'GRÃO:60', 'GRÃO:100']), ['40xAE-8f-g40-225mm', '40xAE-8f-g60-225mm', '40xAE-8f-g100-225mm'], 'o kit que não termina em -PAI: o SKU da variação do pai');
      assert.deepStrictEqual(await daVar('10-AE-8f-225mm-pai', ['GRÃO:40', 'GRÃO:60', 'GRÃO:100']), ['40xAE-8f-225mm-G40', '40xAE-8f-225mm-G60', '40xAE-8f-225mm-G100'], 'o -pai em minúsculas também sai');
      zera(); }
    const k3 = ks[0], S3 = '40xAE-8f-225mm-COMBINAR';
    const r3 = (await m3.pedir('/api/kit-criar', { skuBase: PAI, kits: [pedido(k3, X(k3, { preco: '134,90', robo: { porPacote: String(k3.extra.robo.porPacote), descricao: k3.extra.robo.descricao } }))] })).j.resultados[0], e3 = (noDisco() || {})[S3] || {}, p3 = m3.posts[0];
    assert.deepStrictEqual([r3.ok, r3.faltas, r3.robo], [true, [], 'O robô das lixas conhece a ' + S3 + ': o cliente escolhe 40 lixas, de 10 em 10, entre os grãos do ' + PAI + '.'], JSON.stringify(r3));
    assert.deepStrictEqual([Object.keys(noDisco()), e3.pai_10_lixas_codigo, e3.lixas_por_kit, e3.unidades_por_pacote, e3.descricao], [[S3], PAI, 40, 10, k3.extra.robo.descricao], 'o catálogo do robô com o SKU curto');
    assert.deepStrictEqual([p3.codigo, p3.nome, p3.variacoes.map((v) => v.codigo), p3.variacoes[3].variacao.nome, p3.descricaoCurta], ['40xAE-8f-225mm-PAI', '40 x ' + T, [...vars(40), S3], 'GRÃO:A COMBINAR', 'São 40 x Lixas. 40xAE-8f-225mm-PAI.'], 'o que vai pro Bling: o SKU encurta, o nome da variação continua "A COMBINAR"');
    const venda = { order_items: [{ quantity: 1, item: { title: '40 x ' + T, seller_sku: S3, variation_attributes: [{ name: 'GRÃO', value_name: 'A COMBINAR' }] } }] };
    assert.deepStrictEqual([ML.temVariacaoACombinar(venda), ML.extrairSkuACombinar(venda).sku, SERVICO.listarCatalogo()[S3].lixas_por_kit, CAT.motivoDoSku(S3), FISCAL.temLixaACombinar([{ codigo: S3 }])], [true, S3, 40, null, true], 'a venda desse SKU acorda o robô, e a trava da nota o segura pelo marcador');

    /* os kits que o dono JÁ TEM no Bling, feitos à mão antes disto (10x10-AE-8f-225mm-PAI, as variações 10x10-AE-8f-225mm-G100, a "A COMBINAR" 10x10-AE-8f-225mm-COMBINAR,
       sem o robô): a tela os reconhece pelo SKU da regra de antes e pela composição, e deixa ligar o robô neles */
    { zera(); const m5 = faz(GIR, { muda }), k5 = (await m5.pedir('/api/kit-previa', { skuBase: PAI, vezes: [10] })).j.kits[0], dele = pedido(k5, X(k5, { sku: '10x10-AE-8f-225mm-COMBINAR', preco: '337,90' }), { sku: '10x10-AE-8f-225mm-PAI' }); dele.variacoes.forEach((v, i) => { v.sku = '10x10-AE-8f-225mm-G' + GS[i]; });
      assert.strictEqual((await m5.pedir('/api/kit-criar', { skuBase: PAI, kits: [dele] })).j.resultados[0].ok, true);
      const ja = (await m5.pedir('/api/kit-previa', { skuBase: PAI, vezes: [10] })).j.kits[0], S5 = '10x10-AE-8f-225mm-COMBINAR'; assert.deepStrictEqual([ja.sku, ja.jaExiste, ja.naoAcerta, ja.extras, ja.robo.sku, ja.robo.estado, ja.robo.podeLigar, ja.robo.motivo, noDisco()], ['10x10-AE-8f-225mm-PAI', true, null, ['GRÃO:A COMBINAR'], S5, 'fora', true, null, null], JSON.stringify(ja.robo));
      const lig = (await m5.pedir('/api/kit-robo', { skuBase: PAI, sku: ja.sku, vezes: 10, porPacote: '10', descricao: '9 Pol. 225mm Anti Empastamento 8 Furos Pluma', ligar: true })).j; assert.deepStrictEqual([lig.ok, lig.robo.estado, Object.keys(noDisco()), noDisco()[S5].lixas_por_kit, noDisco()[S5].pai_10_lixas_codigo], [true, 'ligado', [S5], 100, PAI], JSON.stringify(lig));
      /* o kit de 2 dele saiu "20x10-AE-8f-225mm-PAI" (o total na frente do SKU inteiro do pai), com as variações 20x10-…-G100 e a extra 2x10-AE-8f-225mm-COMBINAR, e fica
         assim ("paciência, já tão lá … cadastrei eles desse jeito no GS1 Brasil pra pegar o EAN"): a tela o reconhece também, e não oferece criar outro kit de 2 */
      const k2 = (await m5.pedir('/api/kit-previa', { skuBase: PAI, vezes: [2] })).j.kits[0], de2 = pedido(k2, X(k2, { sku: '2x10-AE-8f-225mm-COMBINAR', preco: '67,90' }), { sku: '20x10-AE-8f-225mm-PAI' }); de2.variacoes.forEach((v, i) => { v.sku = '20x10-AE-8f-225mm-G' + GS[i]; });
      assert.deepStrictEqual([k2.sku, !!k2.jaExiste], ['20xAE-8f-225mm-PAI', false], 'antes de existir, o de 2 sai com o SKU de hoje');
      assert.strictEqual((await m5.pedir('/api/kit-criar', { skuBase: PAI, kits: [de2] })).j.resultados[0].ok, true);
      const ja2 = (await m5.pedir('/api/kit-previa', { skuBase: PAI, vezes: [2] })).j.kits[0]; assert.deepStrictEqual([ja2.sku, ja2.jaExiste, ja2.naoAcerta, ja2.robo.sku, ja2.robo.podeLigar], ['20x10-AE-8f-225mm-PAI', true, null, '2x10-AE-8f-225mm-COMBINAR', true], JSON.stringify(ja2.robo));
      /* e esse "20x10-…" (o kit de 2) não é o kit de 20 pacotes, que pela regra de antes de 31/12 teria o mesmo SKU: a composição não bate, a tela oferece criar o de 20 */
      const k20 = (await m5.pedir('/api/kit-previa', { skuBase: PAI, vezes: [20] })).j.kits[0]; assert.deepStrictEqual([k20.sku, !!k20.jaExiste, k20.variacoes[0].sku, k20.extra.sku], ['200xAE-8f-225mm-PAI', false, '200xAE-8f-225mm-G40', '200xAE-8f-225mm-COMBINAR'], JSON.stringify([k20.sku, k20.jaExiste, k20.naoAcerta])); }

    /* o kit que nasceu com o SKU que a tela sugeriu na manhã de 31/12 (40-…-PAI, a extra 40-…-A-COMBINAR): continua sendo "o que já existe", tratado pelo SKU dele */
    zera(); const ANTES = '40-AE-8f-225mm-PAI', ver = async (mm) => (await mm.pedir('/api/kit-previa', { skuBase: PAI, vezes: [4, 10] })).j.kits.map((x) => [x.sku, !!x.jaExiste, x.naoAcerta || null]);
    const m4 = faz(GIR, { muda }), k4 = (await m4.pedir('/api/kit-previa', { skuBase: PAI, vezes: [4] })).j.kits[0], velho = pedido(k4, X(k4, { sku: '40-AE-8f-225mm-A-COMBINAR', preco: '80' }), { sku: ANTES }); velho.variacoes.forEach((v, i) => { v.sku = '40-AE-8f-225mm-G' + GS[i]; });
    assert.strictEqual((await m4.pedir('/api/kit-criar', { skuBase: PAI, kits: [velho] })).j.resultados[0].ok, true, 'o kit com os SKUs de antes');
    assert.deepStrictEqual(await ver(m4), [[ANTES, true, null], ['100xAE-8f-225mm-PAI', false, null]], 'o kit de antes já existe; o de 10, que não existe, sai com o SKU de hoje');
    { const kk = (await m4.pedir('/api/kit-previa', { skuBase: PAI, vezes: [4] })).j.kits[0]; assert.deepStrictEqual([kk.extras, kk.robo.sku, kk.robo.podeLigar], [['GRÃO:A COMBINAR'], '40-AE-8f-225mm-A-COMBINAR', true], 'e o robô é ligado nele pelo SKU que ele tem');
      const lig = await m4.pedir('/api/kit-robo', { skuBase: PAI, sku: kk.sku, vezes: 4, porPacote: '10', descricao: '9 polegadas', ligar: true }); assert.deepStrictEqual([lig.j.ok, Object.keys(noDisco())], [true, ['40-AE-8f-225mm-A-COMBINAR']], JSON.stringify(lig.j)); }
    /* o SKU de antes num produto que não é este kit: não vale; achou e o Bling não devolveu o produto: não sabe, e não oferece criar outro */
    const outro = (b, f) => { muda(b, f); b[900] = { id: 900, codigo: ANTES, nome: 'Outra coisa', formato: 'S', situacao: 'A' }; };
    assert.deepStrictEqual((await ver(faz(GIR, { muda: outro })))[0], ['40xAE-8f-225mm-PAI', false, null], 'o SKU de antes num produto simples');
    assert.deepStrictEqual((await ver(faz(GIR, { muda: outro, antes: (met, u) => (met === 'GET' && /\/produtos\/900$/.test(u.pathname) ? [200, { data: null }] : null) })))[0], [ANTES, true, 'o Bling não devolveu o kit que já existe: aperte "Ver os kits" de novo'], 'achou o SKU de antes e não leu');

    /* a folha de lixa a seco (o pai 5-225x275-SECO-PAI, as variações 5x225x275-SECO-G100): 4 pacotes = 20x225x275-SECO-…, 20 pacotes = 100x…; nunca 4x5x… */
    zera(); const SECO = '5-225x275-SECO-PAI', TS = 'Lixas Folha 225x275mm Massa Parede Madeira Gesso Grão Multiuso';
    const mudaSeco = (b, f) => { Object.assign(b[300], { codigo: SECO, nome: '5 x ' + TS }); f.forEach((v, i) => Object.assign(v, { codigo: '5x225x275-SECO-G' + GS[i], nome: '5 x ' + TS + ' GRÃO:' + GS[i] })); };
    const m6 = faz(GIR, { muda: mudaSeco }), ss = (await m6.pedir('/api/kit-previa', { skuBase: SECO, vezes: [4, 20] })).j.kits;
    assert.deepStrictEqual(ss.map((x) => [x.sku, x.nome, x.variacoes.map((v) => v.sku), x.extra.sku, x.extra.robo.porPacote]), [
      ['20x225x275-SECO-PAI', '20 x ' + TS, GS.map((g) => '20x225x275-SECO-G' + g), '20x225x275-SECO-COMBINAR', 5],
      ['100x225x275-SECO-PAI', '100 x ' + TS, GS.map((g) => '100x225x275-SECO-G' + g), '100x225x275-SECO-COMBINAR', 5]], 'a folha a seco: total x código');
    const k6 = ss[1], r6 = (await m6.pedir('/api/kit-criar', { skuBase: SECO, kits: [pedido(k6, X(k6, { preco: '250', robo: { porPacote: '5', descricao: k6.extra.robo.descricao } }))] })).j.resultados[0], e6 = (noDisco() || {})['100x225x275-SECO-COMBINAR'] || {};
    assert.deepStrictEqual([r6.ok, e6.pai_10_lixas_codigo, e6.lixas_por_kit, e6.unidades_por_pacote, FISCAL.temLixaACombinar([{ codigo: '100x225x275-SECO-COMBINAR' }])], [true, SECO, 100, 5, true], JSON.stringify(r6)); }

  fs.rmSync(dir, { recursive: true, force: true }); console.log = calado; console.error = erroDe;
  console.log('[KIT-ROBO] ok — a variação "A COMBINAR" do kit avisa o robô das lixas: só na empresa dele, só o admin, conferido antes de criar e gravado depois');
  process.exit(0);
})().catch((e) => { console.log = calado; console.error = erroDe; console.error(e); process.exit(1); });
