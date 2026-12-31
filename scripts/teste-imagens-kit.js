/* 27/12/2026 — criar no Bling os kits de um produto base (o dono: "K10G … composição, sendo a estrutura 2 unidades do K5G",
   "Como é kit 2, pelo dobro"). Roda as rotas de produção das duas empresas; só a rede do Bling é falsa.
   Marcador estável [IMAGENS-KIT]. */
const assert = require('assert');
const path = require('path');
const raiz = path.join(__dirname, '..');
const K = require('../lib/drive-imagens-kit');

const { BOM, K5G, montar, kit } = require('./_kit-bling-falso');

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
  /* 31/12 — as lixas da Girassol: o título COMEÇA pela contagem ("10 X Lixas …"). Só no começo do título; medida não é contagem; o pai de 1 unidade fica como era */
  assert.deepStrictEqual(['10 X Lixas Disco 180mm', '20x Discos Flap', ' 10 X Lixas', '1 X Lixa D´água', '10 X 20 cm Chapa', '12 X Volts Farol', 'Lixa 10 X Disco', '10 Lixas Disco', '10 X de Lixa', '12345 X Lixas'].map(K.itensDoPai),
    [10, 20, 10, 1, 1, 1, 1, 1, 1, 1], '[IMAGENS-KIT] o título que começa pela contagem');
  { const T = 'Lixas 9 Pol. 225mm Anti Empastamento 8 Furos Pluma', F = 'Lixas Folha 225x275mm Massa Parede Madeira Gesso';
    /* O SKU do kit é TOTAL x CÓDIGO DO ITEM — o dono, depois de ver os três jeitos (40-…, 4x10-…, 40x…): "Pra daqui pra frente eu iria de total x código da lixa:
       40xAE-8f-225mm-G100 e 20x225x275-SECO-G100. = ok vamos assim". Os SKUs são os da planilha de produtos dele (31/12). O título diz o mesmo total: "40 x Lixas" */
    assert.deepStrictEqual(sug('10-AE-8f-225mm-PAI', '10 x ' + T, 4), ['40xAE-8f-225mm-PAI', '40 x ' + T], '[IMAGENS-KIT] 4 x o pacote de 10 lixas');
    assert.deepStrictEqual(sug('10-AE-8f-225mm-PAI', '10 x ' + T, 10), ['100xAE-8f-225mm-PAI', '100 x ' + T], '[IMAGENS-KIT] 10 x o pacote de 10 lixas');
    assert.deepStrictEqual(['10-AE-8f-g100-225mm', '10-AE-8f-225mm-G100', '10_LX', '10.LX'].map((c) => sug(c, '10 x ' + T, 4)[0]), ['40xAE-8f-g100-225mm', '40xAE-8f-225mm-G100', '40xLX', '40xLX'], '[IMAGENS-KIT] a variação: o total, o x e o resto do SKU dela, com o grão');
    /* o pai que já é "contagem x código" troca só o número (nunca 2x5x…); o X maiúsculo fica como está */
    assert.deepStrictEqual(sug('5-225x275-SECO-PAI', '5 x ' + F, 4), ['20x225x275-SECO-PAI', '20 x ' + F], '[IMAGENS-KIT] 4 x o pacote de 5 folhas');
    assert.deepStrictEqual([['5x225x275-SECO-G100', 2], ['5x225x275-SECO-G100', 4], ['5x225x275-SECO-G100', 20], ['5X225x275-SECO-G100', 4]].map(([c, v]) => sug(c, '5 x ' + F, v)[0]), ['10x225x275-SECO-G100', '20x225x275-SECO-G100', '100x225x275-SECO-G100', '20X225x275-SECO-G100'], '[IMAGENS-KIT] 5x… vira 10x…, 20x…, 100x…');
    assert.deepStrictEqual(sug('10-LIXA', 'Kit 10 Lixas Disco', 10), ['100xLIXA', 'Kit 100 Lixas Disco'], '[IMAGENS-KIT] vale também quando o título diz "Kit 10 Lixas"');
    /* a contagem que aparece de novo no SKU (10 furos, 10x10) não atrapalha: só a da frente é a contagem */
    /* o ponto só separa a contagem quando vem letra depois: o de um número quebrado ("10.5mm") não é separador — o SKU não perde o ponto (fica como já era antes de 31/12) */
    assert.deepStrictEqual(['10.5mm-CABO', '10.LX'].map((c) => sug(c, '10 x Cabos', 4)[0]), ['40.5mm-CABO', '40xLX'], '[IMAGENS-KIT] o ponto de um número quebrado não some');
    assert.deepStrictEqual(['10-AE-10F-180mm-PAI', '10_LX-10', '10.LX-10', '10x-LX-10', '10X-LX-10', '10x10-CHAPA', '10x-LIXA'].map((c) => sug(c, '10 x ' + T, 2)[0]), ['20xAE-10F-180mm-PAI', '20xLX-10', '20xLX-10', '20x-LX-10', '20X-LX-10', '20x10-CHAPA', '20x-LIXA'], '[IMAGENS-KIT] só o número da frente');
    /* o que NÃO começa pela contagem segue a regra de sempre: a contagem uma vez só, em outro lugar, troca ali (K5G → K20G); sem ela, quantos vão x o SKU do pai. E o
       separador solto ("10--AE") não vira "20x-AE" */
    assert.deepStrictEqual(['100-lisa-PAI', 'AE-8F-PAI', 'LIXA-10-PAI', '10--AE', '10-'].map((c) => sug(c, '10 x ' + T, 2)[0]), ['2x100-lisa-PAI', '2xAE-8F-PAI', 'LIXA-20-PAI', '20--AE', '20-'], '[IMAGENS-KIT] o que não começa pela contagem');
    assert.deepStrictEqual([sug('K5G', 'Kit 5 Ganchos K5G', 4)[0], sug('K5G', 'Kit 5 Ganchos K5G', 5)[0]], ['K20G', 'K25G'], '[IMAGENS-KIT] os ganchos: o número de dentro do nome é o total');
    assert.deepStrictEqual(sug('10-AE-8f-225mm-PAI', 'Lixas sem contagem no título', 4), ['4x10-AE-8f-225mm-PAI', 'Kit 4 Lixas sem contagem no título'], '[IMAGENS-KIT] sem a contagem no título não dá pra saber que o 10 é contagem: quantos vão x o SKU');
    assert.deepStrictEqual(sug('1-folha-225x275mm-PAI', '1 X Lixa D´água 225x275mm', 100), ['100x1-folha-225x275mm-PAI', 'Kit 100 1 X Lixa D´água 225x275mm'], '[IMAGENS-KIT] o pai de 1 unidade: como era');
    assert.deepStrictEqual(sug('10-XIC', 'Kit 10 Xícaras de Café', 2), ['20xXIC', 'Kit 20 Xícaras de Café'], '[IMAGENS-KIT] a palavra que começa com X não é o "X" da contagem');
    /* a descrição acompanha: "10 X Lixas" e "10x lixas" trocam; a medida e o que conta outra coisa, não */
    const c = K.montarCorpo({ id: 1, codigo: '10-AE-PAI', nome: '10 X Lixas Disco', descricaoCurta: 'São 10 X Lixas (10x lixas) de 10 mm e 10 furos. 10-AE-PAI', descricaoComplementar: '' }, { vezes: 2, sku: '20xAE-PAI', nome: 'n', preco: 1 });
    assert.strictEqual(c.descricaoCurta, 'São 20 X Lixas (20x lixas) de 10 mm e 10 furos. 20xAE-PAI', '[IMAGENS-KIT] a contagem na descrição'); }
  /* os SKUs que as regras de ANTES sugeriam pro mesmo kit, quando são outros (pra tela continuar reconhecendo o kit que nasceu com um deles): a de 31/12 de manhã trocava o
     número e deixava o hífen (40-AE-…); a de antes de 31/12 não lia "10 x Lixas" no título (4x10-AE-…: é como estão os kits que o dono já tem no Bling) */
  assert.deepStrictEqual([['10-AE-8f-225mm-PAI', '10 x Lixas 9 Pol.', 4], ['LIXA-10-PAI', '10 X Lixas Disco', 2], ['10-AE-10F-PAI', 'Kit 10 Lixas Disco', 2], ['10-LIXA', 'Kit 10 Lixas', 10], ['10x-LX', '10 X Lixas', 2], ['10x-LX-10', '10 X Lixas', 2], ['10X-LX-10', '10 X Lixas', 2], ['10_LX-10', '10 X Lixas', 2], ['10x10-CHAPA', '10 X Chapas', 2], ['5x225x275-SECO-G100', '5 x Lixas Folha', 4],
    ['K5G', 'Kit 5 Ganchos K5G', 2], ['AE-PAI', '10 X Lixas Disco', 2], ['1x-ESPJ', 'Espelho', 250], ['E27', 'Lâmpada', 3]].map(([codigo, nome, v]) => K.skusDeAntes({ codigo, nome }, v)),
    [['40-AE-8f-225mm-PAI', '4x10-AE-8f-225mm-PAI', '40x10-AE-8f-225mm-PAI'], ['2xLIXA-10-PAI'], ['20-AE-10F-PAI', '2x10-AE-10F-PAI', '20x10-AE-10F-PAI'], ['100-LIXA', '100x10-LIXA'], ['2x10x-LX'], ['2x10x-LX-10'], ['2x10X-LX-10'], ['20_LX-10', '2x10_LX-10', '20x10_LX-10'], ['2x10x10-CHAPA'], ['4x5x225x275-SECO-G100'], [], [], [], []], '[IMAGENS-KIT] os SKUs de antes, só os que são outros, o mais novo primeiro');
  /* o "digitado": o TOTAL na frente do SKU inteiro do pai — o kit de 2 do dono está no Bling como 20x10-AE-8f-225mm-PAI, e fica ("esses q já subi no Bling, paciência, já tão
     lá, ficam assim mm, até pq cadastrei eles desse jeito no GS1 Brasil pra pegar o EAN") */
  assert.deepStrictEqual(K.skusDeAntes({ codigo: '10-AE-8f-225mm-PAI', nome: '10 x Lixas 9 Pol.' }, 2), ['20-AE-8f-225mm-PAI', '2x10-AE-8f-225mm-PAI', '20x10-AE-8f-225mm-PAI'], '[IMAGENS-KIT] o kit de 2 que já está no Bling');

  for (const pasta of ['amb-drive-imagens', 'good-drive-imagens']) {
    const T = '[IMAGENS-KIT] ' + pasta + ': ';
    let m = montar(pasta, { banco: { 60: { id: 60, codigo: 'K15G', formato: 'E' } } });
    assert.strictEqual((await m.pedir('/api/kit-previa', {}, 'outro')).st, 401, T + 'sem login não entra');
    assert.strictEqual((await m.pedir('/api/kit-criar', {}, 'outro')).st, 401, T + 'sem login não cria');
    const tela = await m.pedir('/kits', null, '', 'GET');
    assert.ok(!/pe[çc]as/i.test(tela.txt), T + 'a tela não fala em peças');
    assert.ok(tela.st === 200 && tela.txt.includes(pasta) && !tela.txt.includes('{{'), T + 'a tela abre preenchida');
    /* 31/12 — o dono: "Deixa uns dizeres na tela do Criar Kits, informando o padrão ouro nosso d como tem q ser". O padrão fica escrito (uma linha à vista, o resto abre quando
       a pessoa toca), e os exemplos do texto são os que a regra de produção dá: se a regra mudar e o texto não, este teste cai */
    { const padrao = (/<details class="padrao">([\s\S]*?)<\/details>/.exec(tela.txt) || [])[1] || '', limpo = padrao.replace(/<[^>]+>/g, ''), X = require('../lib/drive-imagens-kit-extra');
      assert.match(padrao, /<summary>📏 Padrão ouro do SKU: <b>TOTAL x código do item<\/b> — ex\.: <span>40xAE-8f-225mm-G100<\/span><\/summary>/, T + 'o padrão do SKU, numa linha, à vista');
      const kitDe4 = sug('10-AE-8f-225mm-PAI', '10 x Lixas 9 Pol. 225mm', 4);
      for (const [oQue, texto] of [['o kit', kitDe4[0]], ['a variação', 'com o grão no fim → ' + sug('10-AE-8f-225mm-G100', '10 x Lixas 9 Pol. 225mm', 4)[0] + '.'], ['a extra', X.skuSugerido(kitDe4[0], X.PADRAO)], ['o título', kitDe4[1].slice(0, 10)], ['os ganchos', 'K5G x 4 = ' + sug('K5G', 'Kit 5 Ganchos K5G', 4)[0]], ['o nome da extra', X.PADRAO], ['o pai', '10-AE-8f-225mm-PAI (origem)'], ['o teto', 'Até 28 letras no SKU']]) assert.ok(limpo.includes(texto), T + 'o padrão escrito na tela diz ' + oQue + ' como a regra faz: ' + texto);
      assert.deepStrictEqual([kitDe4[0], X.skuSugerido(kitDe4[0], X.PADRAO)], ['40xAE-8f-225mm-PAI', '40xAE-8f-225mm-COMBINAR']);
      assert.ok(/nada de 4x10-… nem de 2x5x…/.test(limpo) && /composição no Bling/.test(limpo), T + 'e diz o que NÃO é o padrão, e onde fica a conta dos pacotes');
      assert.match(tela.txt, /\.padrao span,\.padrao b\{white-space:nowrap\}/, T + 'o SKU de exemplo não quebra no meio no celular'); assert.ok((padrao.match(/<span>/g) || []).length >= 7, T + 'e cada SKU de exemplo está inteiro num pedaço só'); }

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

    /* 31/12 — a sugestão mudou no mesmo dia ("10 X Lixas" + 10-LX: antes 2x10-LX, de manhã 20-LX, agora 20xLX), e o kit que nasceu com um SKU de antes continua sendo "o
       que já existe": a tela trata dele por esse SKU, não oferece criar outro igual. Só quando é mesmo 2 x o pai; achou o SKU e não leu o produto, não sabe — e diz */
    { const LX = { id: 80, codigo: '10-LX', nome: '10 X Lixas Folha', formato: 'S', situacao: 'A', preco: 5, unidade: 'UN', pesoBruto: 0.1, pesoLiquido: 0.1, dimensoes: { altura: 1, largura: 10, profundidade: 10, unidadeMedida: 1 }, tributacao: {}, estrutura: { componentes: [] } };
      const feito = (codigo, id, deQuem, qt) => ({ id, codigo, nome: 'Kit', formato: 'E', situacao: 'A', unidade: 'KIT', volumes: 1, itensPorCaixa: 1, dimensoes: { altura: 2, largura: 10, profundidade: 10, unidadeMedida: 1 }, estrutura: { componentes: [{ produto: { id: deQuem }, quantidade: qt }] } });
      const ve = async (banco, antes, sku) => { const cods = []; const mm = montar(pasta, { banco: Object.assign({ 80: LX }, banco), antes: (met, u) => { if (met === 'GET' && u.searchParams.get('codigo')) cods.push(u.searchParams.get('codigo')); return antes ? antes(met, u) : null; } });
        const k = (await mm.pedir('/api/kit-previa', { skuBase: sku || '10-LX', vezes: [2] })).j.kits[0]; return [k.sku, !!k.jaExiste, k.naoAcerta || null, cods.slice(1)]; };
      const TODOS = ['20xLX', '20-LX', '2x10-LX', '20x10-LX'];
      assert.deepStrictEqual(await ve({}), ['20xLX', false, null, TODOS], T + 'kit novo: o SKU de hoje (e olha se existe com os de antes)');
      assert.deepStrictEqual(await ve({ 81: feito('20-LX', 81, 80, 2) }), ['20-LX', true, null, ['20xLX', '20-LX']], T + 'o kit que nasceu com o SKU da manhã já existe (e para de procurar)');
      assert.deepStrictEqual(await ve({ 81: feito('2x10-LX', 81, 80, 2) }), ['2x10-LX', true, null, ['20xLX', '20-LX', '2x10-LX']], T + 'o kit que nasceu com o SKU de antes de 31/12 já existe');
      assert.deepStrictEqual(await ve({ 81: feito('20-LX', 81, 50, 2), 82: feito('2x10-LX', 82, 80, 2) }), ['2x10-LX', true, null, ['20xLX', '20-LX', '2x10-LX']], T + 'o 1º SKU de antes é de outro produto: segue pro seguinte, que é o kit');
      assert.deepStrictEqual(await ve({ 81: feito('20x10-LX', 81, 80, 2) }), ['20x10-LX', true, null, TODOS], T + 'o kit digitado com o total na frente do SKU do pai (20x10-…) já existe');
      assert.deepStrictEqual(await ve({ 81: feito('20-LX', 81, 50, 2) }), ['20xLX', false, null, TODOS], T + 'o SKU de antes num produto que não é 2 x este pai: não é o kit');
      assert.deepStrictEqual(await ve({ 81: feito('20-LX', 81, 80, 3) }), ['20xLX', false, null, TODOS], T + 'nem o que leva outra quantidade');
      assert.deepStrictEqual(await ve({ 81: feito('20-LX', 81, 80, 2), 82: feito('20xLX', 82, 80, 2) }), ['20xLX', true, null, ['20xLX']], T + 'existindo o de hoje, é ele (e nem procura os de antes)');
      assert.deepStrictEqual(await ve({ 81: feito('20-LX', 81, 80, 2) }, (met, u) => (met === 'GET' && /\/produtos\/81$/.test(u.pathname) ? [200, { data: null }] : null)),
        ['20-LX', true, 'não consegui ler no Bling o 20-LX, que pode ser este kit: aperte "Ver os kits" de novo', ['20xLX', '20-LX']], T + 'achou o SKU de antes e não leu o produto: não sabe, e não oferece criar outro');
      /* e o pai sem a contagem na frente do SKU: de antes de 31/12, quando a tela não lia "10 X Lixas" no título (o SKU saía 2xSKU) */
      assert.deepStrictEqual(await ve({ 85: Object.assign({}, LX, { id: 85, codigo: 'LX-10' }), 86: feito('2xLX-10', 86, 85, 2) }, null, 'LX-10'), ['2xLX-10', true, null, ['LX-20', '2xLX-10']], T + 'o kit com o SKU da regra de antes de 31/12');
      assert.deepStrictEqual((await ve({}, null, 'K5G')).slice(0, 2).concat([(await ve({}, null, 'K5G'))[3]]), ['K10G', false, ['K10G']], T + 'onde a sugestão não mudou, nenhuma consulta a mais ao Bling'); }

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
  const expr = /const valor=\(k,n\)=>([^;]+);/.exec(html)[1]; assert.ok(html.includes('x.value=valor(k,n);'));
  const valor = new Function('n', 'k', 'br', 'return ' + expr);
  const br = (v) => (v == null ? '' : String(v).replace('.', ','));
  assert.deepStrictEqual(['sku', 'nome', 'preco', 'peso'].map((n) => valor(n, { sku: 'A.10', nome: 'Fio 1.5', preco: 39.9, peso: 0.3 }, br)), ['A.10', 'Fio 1.5', '39,90', '0,3'], '[IMAGENS-KIT] os campos da tela');

  console.log('[IMAGENS-KIT] ok — composição, preço, EAN, repetição e resposta perdida, nas duas empresas');
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
