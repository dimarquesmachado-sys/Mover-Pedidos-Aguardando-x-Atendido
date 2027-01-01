'use strict';
/* 19/12/2026 — MADEIRA MADEIRA: A COMISSÃO É PELO GRUPO DO PRODUTO.
   O dono colou a tabela do Portal do MM (Termos › Comissões: Ferramentas 15%, Iluminação 17,6%, Móveis 19%… + R$ 5,00 por
   pedido do Madeira Envios) e disse: "é por produto. Luminárias caem no Iluminação. Tudo q é ferramentas, no grupo de
   ferramentas. É fácil. Só analisar os nossos itens e conseguirá saber o que é o que."
   Antes o painel usava UM % pro canal inteiro (17,6%, ou o da ⚙️): a lixa pagava como luminária e o móvel também.

   O QUE SE PROVA (as funções de PRODUÇÃO, recortadas da tela gerada de cada uma das três empresas):
   1. grupoMadeira — o nome do produto cai no grupo certo: palavra inteira (com plural, sem acento, sem maiúscula), o mais
      específico na frente ("luminária de mesa" é Iluminação; "mesa de serra", Ferramentas; "rack para TV", Móveis), e o que
      não casa com nada NÃO é adivinhado (null);
   2. taxaMadeiraDoPedido — a taxa do pedido é a média dos itens pesada pelo valor; o item sem grupo entra com o % do canal;
      o nome vem do pedido e, sem ele, do cadastro;
   3. o card do topo (MC) e a linha do pedido (calcPL) dão a MESMA margem com a comissão do grupo + R$ 5,00; o % da ⚙️ só
      vale pro produto sem grupo; a tarifa real e a do Bling continuam na frente; os outros canais não mudam;
   4. a ⚙️ mostra a regra e, dos pedidos na tela, o grupo de cada produto — os sem grupo primeiro, com o nome escapado. */
const assert = require('assert');
const T = require('./_tela-empresa');

const scriptDe = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
const recorte = (js, ini, fim, oQue) => { const a = js.indexOf(ini), b = js.indexOf(fim, a + 1); assert.ok(a >= 0 && b > a, 'não achei ' + oQue + ' na tela'); return js.slice(a, b); };
const linha = (js, re, oQue) => { const m = re.exec(js); assert.ok(m, 'não achei ' + oQue + ' na tela'); return m[0]; };
const r2 = (v) => Math.round(v * 100) / 100;

function provar(emp) {
  const js = scriptDe(T.telaDaEmpresa(emp));
  const CANAIS = [linha(js, /^const CANAIS_CFG = [^\n]+$/m, 'os canais'), linha(js, /^const canalKey = [^\n]+$/m, 'o canalKey')].join('\n');
  const MM = recorte(js, '/* ═══ MADEIRA MADEIRA — A COMISSÃO É POR GRUPO DO PRODUTO', '/* 15/12 (Codex A094/A095) — O FRETE DO PEDIDO', 'o bloco do MadeiraMadeira');
  const mm = (SKUINFO, _pedidosDaTela) => new Function('SKUINFO', '_pedidosDaTela', CANAIS + '\n' + MM + '\nreturn { MM_GRUPOS, grupoMadeira, taxaMadeiraDoPedido, madeiraNoPeriodo, nomesMudamMadeira, _mmPlural };')(SKUINFO || {}, _pedidosDaTela || []);
  const M = mm();
  const g = (nome) => { const x = M.grupoMadeira(nome); return x ? x.grupo + ' ' + x.pct : null; };

  /* ═══ 0. a tabela é a do Portal (a que o dono colou), grupo a grupo ═══ */
  assert.deepStrictEqual(M.MM_GRUPOS.map((x) => [x[0], x[1]]).sort(), [['Acabamentos de Construção', 17.6], ['Ar Condicionado', 14.5], ['Decoração', 19], ['Eletrodomésticos', 14.5], ['Eletroportáteis', 15],
    ['Estofados', 19], ['Ferragens', 17.6], ['Ferramentas', 15], ['Iluminação', 17.6], ['Materiais Básicos de Construção', 15], ['Moda Casa', 19], ['Móveis', 19], ['TV e Vídeo', 14.5], ['Áudio', 16]].sort(),
    emp + ': os 14 grupos e os % têm que ser os da tabela do Portal do MM');

  /* ═══ 1. grupoMadeira ═══ */
  const casos = [
    /* os exemplos do dono */
    ['Luminária Pendente Industrial Preta', 'Iluminação 17.6'], ['Kit 3 LUMINÁRIAS de Mesa Led', 'Iluminação 17.6'], ['Refletores Led 100w', 'Iluminação 17.6'], ['Lâmpadas Bulbo 9W', 'Iluminação 17.6'],
    ['Lixa Massa 225 Grão 120 c/ 50', 'Ferramentas 15'], ['Discos de Corte Inox 4.1/2', 'Ferramentas 15'], ['Disco Flap 115mm', 'Ferramentas 15'], ['Jogo de Chaves Allen 9 Peças', 'Ferramentas 15'],
    /* o mais específico na frente */
    ['Mesa de Serra Circular', 'Ferramentas 15'], ['Lavadora de Alta Pressão 1500W', 'Ferramentas 15'], ['Rack para TV 65 Polegadas', 'Móveis 19'], ['Painel para TV Ripado', 'Móveis 19'],
    ['Smart TV 50 4K', 'TV e Vídeo 14.5'], ['Vaso Sanitário com Caixa Acoplada', 'Acabamentos de Construção 17.6'], ['Fechadura Digital Biométrica', 'Acabamentos de Construção 17.6'], ['Fechadura Externa Inox', 'Ferragens 17.6'],
    ['Jogo de Cama Queen 4 Peças', 'Moda Casa 19'], ['Cama Box Casal', 'Móveis 19'],
    /* um de cada grupo que faltou */
    ['Banqueta Alta Infantil', 'Móveis 19'], ['Sofá 3 Lugares Retrátil', 'Estofados 19'], ['Espelho Redondo 60cm', 'Decoração 19'], ['Ar-Condicionado Split 12000', 'Ar Condicionado 14.5'],
    ['Liquidificador 1200W', 'Eletroportáteis 15'], ['Geladeira Frost Free', 'Eletrodomésticos 14.5'], ['Caixa de Som Bluetooth', 'Áudio 16'], ['Argamassa AC3 20kg', 'Materiais Básicos de Construção 15'],
    /* (Codex #1421) o plural do português: -ão → -ões/-ãos, -el/-al/-ol → -éis/-ais/-óis, -il → -is */
    ['Fogões 4 Bocas', 'Eletrodomésticos 14.5'], ['Colchões Casal', 'Estofados 19'], ['Painéis para TV', 'Móveis 19'], ['Lençóis com Elástico', 'Moda Casa 19'], ['Varais de Chão', 'Moda Casa 19'],
    ['Fechaduras Digitais', 'Acabamentos de Construção 17.6'], ['Mãos Francesas 30cm', 'Ferragens 17.6'], ['Televisões 32', 'TV e Vídeo 14.5'], ['Sifões Sanfonados', 'Acabamentos de Construção 17.6'], ['Formões 6 Peças', 'Ferramentas 15'],
    ['Balcões de Cozinha', 'Móveis 19'], ['Ares-Condicionados Portáteis', 'Ar Condicionado 14.5'], ['Discos de Corte', 'Ferramentas 15'],
    ['Edredons Casal', 'Moda Casa 19'], ['Caixas de Som Bluetooth', 'Áudio 16'], ['Cabos Flexíveis 2,5mm', 'Materiais Básicos de Construção 15'], ['Níveis a Laser', 'Ferramentas 15'], ['Liquidificadores 2L', 'Eletroportáteis 15'],
    ['Edredoms', null], ['Painels', null], ['Funils', null],   /* a palavra que troca o final no plural não casa com o "s" grudado: não é a palavra */
    /* …sem abrir a porta pro pedaço de palavra: a ligação fica como está, e o radical sozinho não casa */
    ['Paineira Ornamental', null], ['Fogo de Chão', null], ['Disco das Cortes', null],
    /* palavra INTEIRA: um pedaço de palavra não casa; e o que não se sabe não se adivinha */
    ['Discoteca Globo Giratório', null], ['Spotify Gift Card', null], ['Mesada Semanal', null], ['Serralheria Artística', null], ['Cabo de Vassoura', null], ['Produto XYZ-123', null],
    ['', null], [null, null], [undefined, null], ['   ', null],
  ];
  for (const [nome, esperado] of casos) assert.strictEqual(g(nome), esperado, emp + ': "' + nome + '" tinha que ser ' + esperado + ' (deu ' + g(nome) + ')');

  /* ═══ 2. taxaMadeiraDoPedido ═══ */
  const it = (sku, descricao, valor_total, qtd) => ({ sku, descricao, valor_total, qtd: qtd || 1 });
  let t = M.taxaMadeiraDoPedido({ itens: [it('L', 'Lixa Ferro', 100), it('U', 'Luminária Spot', 300)] }, 17.6);
  assert.deepStrictEqual([r2(t.pct), t.semGrupo, t.itens.map((x) => x.grupo)], [16.95, 0, ['Ferramentas', 'Iluminação']], emp + ': a média pesada pelo valor — (100×15 + 300×17,6) / 400 = 16,95');
  t = M.taxaMadeiraDoPedido({ itens: [it('L', 'Lixa Ferro', 100), it('X', 'Produto XYZ', 100)] }, 12);
  assert.deepStrictEqual([r2(t.pct), t.semGrupo, t.itens[1].grupo, t.itens[1].pct], [13.5, 1, null, 12], emp + ': o item sem grupo entra com o % do canal (12): (15 + 12) / 2 = 13,5');
  assert.deepStrictEqual([M.taxaMadeiraDoPedido({ itens: [] }, 17.6).pct, M.taxaMadeiraDoPedido({}, 9).pct, M.taxaMadeiraDoPedido(null, 9).pct], [17.6, 9, 9], emp + ': pedido sem itens: o % do canal');
  t = M.taxaMadeiraDoPedido({ itens: [{ sku: 'L', descricao: 'Lixa' }, { sku: 'S', descricao: 'Sofá' }] }, 17.6);
  assert.strictEqual(r2(t.pct), 17, emp + ': sem valor em item nenhum (pedido antigo): a média simples — (15 + 19) / 2');
  t = M.taxaMadeiraDoPedido({ itens: [{ sku: 'L', descricao: 'Lixa', valor: 10, qtd: 3 }, { sku: 'S', descricao: 'Sofá', valor_total: 30 }] }, 17.6);
  assert.strictEqual(r2(t.pct), 17, emp + ': sem o total do item, vale o unitário × a quantidade (10 × 3 = 30)');
  /* (Codex #1421) a regra do plural, palavra por palavra (a de PRODUÇÃO): o que casa e o que não casa */
  { const casa = (w, t) => new RegExp('^' + M._mmPlural(w) + '$').test(t);
    for (const [w, sim, nao] of [
      ['fogao', ['fogao', 'fogoes', 'fogaos'], ['foga', 'fogoe', 'fogaoes', 'fogaoss']], ['painel', ['painel', 'paineis'], ['painels', 'paine', 'paineles']], ['varal', ['varal', 'varais'], ['varals', 'vara']],
      ['lencol', ['lencol', 'lencois'], ['lencols']], ['funil', ['funil', 'funis', 'funeis'], ['funils', 'funi', 'funilis']], ['edredom', ['edredom', 'edredons'], ['edredoms', 'edredo']],
      ['lixa', ['lixa', 'lixas'], ['lix', 'lixass']], ['liquidificador', ['liquidificador', 'liquidificadores'], ['liquidificadoris']], ['grill', ['grill', 'grills'], ['grilis', 'gris']],
      ['de', ['de'], ['des', 'dees']], ['para', ['para'], ['paras']], ['a', ['a'], ['as']], ['com', ['com'], ['cons', 'coms']], ['da', ['da'], ['das']], ['do', ['do'], ['dos']], ['e', ['e'], ['es']], ['d', ['d'], ['ds']],
    ]) { for (const t of sim) assert.ok(casa(w, t), emp + ': "' + w + '" tinha que casar com "' + t + '"'); for (const t of nao) assert.ok(!casa(w, t), emp + ': "' + w + '" NÃO pode casar com "' + t + '"'); } }

  /* o nome: o do pedido (descrição, título ou nome); só o item que veio SEM nome usa o do cadastro */
  const comCad = mm({ K1: { nome: 'Luminária de Parede' }, K2: { nome: 'Lixa' } });
  assert.deepStrictEqual([comCad.taxaMadeiraDoPedido({ itens: [{ sku: 'K1', valor_total: 50 }] }, 10).pct, comCad.taxaMadeiraDoPedido({ itens: [{ sku: 'K2', descricao: 'Sofá Cama', valor_total: 50 }] }, 10).pct,
    comCad.taxaMadeiraDoPedido({ itens: [{ sku: 'K2', titulo: 'Sofá Cama', valor_total: 50 }] }, 10).pct, comCad.taxaMadeiraDoPedido({ itens: [{ sku: 'K2', nome: 'Sofá Cama', valor_total: 50 }] }, 10).pct,
    comCad.taxaMadeiraDoPedido({ itens: [{ sku: 'K9', valor_total: 50 }] }, 10).semGrupo], [17.6, 19, 19, 19, 1], emp + ': o nome vem do pedido (descrição, título, nome); sem nenhum, do cadastro; sem cadastro, fica sem grupo');

  /* ═══ 2b. (Codex #1421) O NOME QUE CHEGA DEPOIS: muda o grupo de um item do MM → a tela inteira tem que ser refeita ═══ */
  {
    const tela = [{ marketplace: 'madeira', itens: [{ sku: 'SEM-NOME', valor_total: 50 }, { sku: 'COM-NOME', descricao: 'Sofá', valor_total: 50 }, { sku: 'OUTRO', valor_total: 5 }] },
      { marketplace: 'shopee', itens: [{ sku: 'DA-SHOPEE', valor_total: 50 }] }];
    const cad = {};
    const X = mm(cad, tela);
    assert.strictEqual(X.nomesMudamMadeira(['SEM-NOME']), false, emp + ': o nome ainda não chegou: nada mudou');
    Object.assign(cad, { 'SEM-NOME': { nome: 'Lixa Ferro' }, 'COM-NOME': { nome: 'Lixa' }, OUTRO: { nome: 'Produto XYZ' }, 'DA-SHOPEE': { nome: 'Lixa' } });
    assert.deepStrictEqual([X.nomesMudamMadeira(['SEM-NOME']), X.nomesMudamMadeira(['COM-NOME']), X.nomesMudamMadeira(['OUTRO']), X.nomesMudamMadeira(['DA-SHOPEE']), X.nomesMudamMadeira(['NAO-ESTA-NA-TELA']), X.nomesMudamMadeira([]), X.nomesMudamMadeira(null), X.nomesMudamMadeira(['OUTRO', 'SEM-NOME'])],
      [true, false, false, false, false, false, false, true],
      emp + ': só muda quando o nome que chegou é de um item do MM SEM nome no pedido e cai num grupo (o que já tinha nome, o que não cai em grupo, o de outro canal e o que não está na tela: não)');
    /* quem busca os nomes (o garantirNomes de PRODUÇÃO, com a rede de mentira) refaz a TELA quando muda — e só a Análise quando não */
    const GN = recorte(js, 'async function garantirNomes(lista){', '\nfunction renderCardsVenda(lista){', 'o garantirNomes');
    const buscar = async (pedidos, resposta) => {
      const chamadas = [], cad2 = {};
      const f = new Function('SKUINFO', '_pedidosDaTela', 'MOD', 'fetch', 'render', 'renderAnalise', CANAIS + '\n' + MM + '\nlet _nomesBuscando = false, _nomesErro = null;\n' + GN + '\nreturn garantirNomes;')(cad2, pedidos, '/x',
        async () => ({ ok: true, status: 200, json: async () => resposta }), () => chamadas.push('render'), () => chamadas.push('renderAnalise'));
      await f(pedidos);
      return chamadas;
    };
    /* o carregador de nomes da Análise (o trecho de PRODUÇÃO de dentro do renderAnalise): idem */
    const AN = recorte(js, '  const faltam=[...new Set(pag.flatMap(', '  const T={tot:0,rp:0,imp:0,tar:0,cus:0,frv:0,cre:0,mc:0,mcN:0};', 'o carregador de nomes da Análise');
    const analise = (pedidos, respostas) => new Promise((ok) => {
      const chamadas = [], cad2 = {}; let n = 0;
      const fim = (qual) => () => { chamadas.push(qual); ok(chamadas); };
      new Function('pag', 'SKUINFO', '_pedidosDaTela', 'MOD', 'fetch', 'render', 'renderAnalise', 'console', CANAIS + '\n' + MM + '\nlet _anTried = {}, _anLoading = false;\n' + linha(js, /^let _anMudouMM = [^\n]+$/m, 'a marca do carregador') + '\n' + AN)(
        pedidos, cad2, pedidos, '/x', async () => ({ json: async () => respostas[n++] || { skus: {} } }), fim('render'), fim('renderAnalise'), { log() {} });
    });
    const muitos = { marketplace: 'madeira', itens: Array.from({ length: 12 }, (_, i) => ({ sku: 'S' + i, valor_total: 10 })) };
    return Promise.all([
      analise([tela[0]], [{ skus: { 'SEM-NOME': { nome: 'Lixa Ferro' } } }]).then((c) => assert.deepStrictEqual(c, ['render'], emp + ': Codex #1421 — o carregador da Análise refaz a TELA quando o nome que chegou muda o grupo de um item do MM')),
      analise([tela[0]], [{ skus: { 'SEM-NOME': { nome: 'Produto XYZ' } } }]).then((c) => assert.deepStrictEqual(c, ['renderAnalise'], emp + ': o carregador da Análise, quando nada muda de grupo: só a Análise, como era')),
      /* dois lotes de 8: o que mudou veio no PRIMEIRO, o segundo não muda nada — a marca não pode se perder no caminho */
      analise([muitos], [{ skus: { S0: { nome: 'Sofá 3 Lugares' } } }, { skus: { S9: { nome: 'Produto XYZ' } } }]).then((c) => assert.deepStrictEqual(c, ['render'], emp + ': mudou no 1º lote e não no 2º: a tela é refeita do mesmo jeito')),
      buscar(tela, { skus: { 'SEM-NOME': { nome: 'Lixa Ferro' } } }).then((c) => assert.deepStrictEqual(c, ['render'], emp + ': Codex #1421 — o nome que chegou pôs o item do MM num grupo: refaz a TELA (o topo acompanha), não só a Análise')),
      buscar(tela, { skus: { 'SEM-NOME': { nome: 'Produto XYZ' } } }).then((c) => assert.deepStrictEqual(c, ['renderAnalise'], emp + ': o nome que não muda grupo nenhum: só a Análise, como era')),
      buscar([tela[1]], { skus: { 'DA-SHOPEE': { nome: 'Lixa' } } }).then((c) => assert.deepStrictEqual(c, ['renderAnalise'], emp + ': nome de item de outro canal: só a Análise')),
    ]).then(() => resto());
  }
  function resto() {

  /* ═══ 3. o topo (MC) e o pedido (calcPL): a mesma margem, com a comissão do grupo + R$ 5,00 ═══ */
  {
    const pecas = [linha(js, /^const DEFAULT_FLEX = [^\n]+$/m, 'o DEFAULT_FLEX'), linha(js, /^const flexDe = [^\n]+(?:\n[^\n]+)*?\n};$/m, 'o flexDe'), CANAIS,
      recorte(js, 'function freteDoPedido(h){', '/* 14/12 (o Diego:', 'a decisão do frete'), MM].join('\n');
    const mcSrc = recorte(js, '  const MC = (function(){', '\n  })();', 'o cálculo dos cards (MC)') + '\n  })();';
    const plSrc = recorte(js, 'function calcPL(h){', '\n/* de onde veio a tarifa do pedido', 'o cálculo do pedido (calcPL)');
    const fonte = new Function('nomeCanal', recorte(js, 'function fonteDaTarifa(P){', '\nlet _bqTimer', 'a fonte da tarifa') + '\nreturn fonteDaTarifa;')((k) => k);
    const rodar = (h, taxas) => new Function('TODOS', 'SKUINFO', 'CFG', 'aliqDe', 'diaVenda', 'tarifaEstimadaTikTok', 'nomeCanal', '_plMLFee', 'h',
      require('./_imposto-da-tela') + pecas + '\n' + mcSrc + '\n' + plSrc + '\nconst p = calcPL(h); return { MC, p };')([h], {}, { taxas: taxas || {}, aliquotas: {}, flex: {} }, () => 10, () => '2026-12-01', () => null, (k) => k, {}, h);
    /* venda 100, imposto 10 (10%), custo 40 → margem = 50 − comissão − R$ 5 */
    const ped = (nome, extra) => Object.assign({ numero: 1, marketplace: 'madeira', valor: 100, vprod_nf: 100, itens: [{ sku: 'A', qtd: 1, custo: 40, valor_total: 100, descricao: nome }] }, extra || {});
    const bate = (oQue, h, taxas, margem, tarifa) => {
      const { MC, p } = rodar(h, taxas);
      assert.deepStrictEqual([r2(MC.mc), r2(p.mc), r2(p.tarifa)], [margem, margem, tarifa], emp + ': ' + oQue + ' — o topo e o pedido têm que dar R$ ' + margem + ' com tarifa R$ ' + tarifa + ' (topo ' + MC.mc + ', pedido ' + p.mc + ', tarifa ' + p.tarifa + ')');
      return p;
    };
    assert.strictEqual(rodar(ped('Lixa')).p.ck, 'madeira', emp + ': (o pedido do teste é mesmo do canal madeira)');
    bate('a LIXA paga 15% (Ferramentas) + R$ 5 — antes 17,6%', ped('Lixa Massa Grão 120'), {}, 30, 20);
    const lum = bate('a LUMINÁRIA paga 17,6% (Iluminação) + R$ 5', ped('Luminária Pendente'), {}, 27.4, 22.6);
    assert.deepStrictEqual([lum.mmTaxa.semGrupo, lum.mmTaxa.itens[0].grupo], [0, 'Iluminação'], emp + ': o pedido diz o grupo que usou');
    bate('o MÓVEL paga 19% + R$ 5', ped('Banqueta Alta'), {}, 26, 24);
    const sem = bate('o produto SEM grupo fica como era: 17,6% + R$ 5', ped('Produto XYZ'), {}, 27.4, 22.6);
    assert.strictEqual(sem.mmTaxa.semGrupo, 1, emp + ': e o pedido diz que tem 1 item sem grupo');
    bate('o produto sem grupo com o % da ⚙️ (12%) + R$ 5', ped('Produto XYZ'), { madeira: 12 }, 33, 17);
    bate('o % da ⚙️ NÃO passa por cima do grupo (a lixa segue 15%)', ped('Lixa'), { madeira: 12 }, 30, 20);
    bate('0 na ⚙️ = não configurado: o sem grupo usa o 17,6 de fábrica', ped('Produto XYZ'), { madeira: 0 }, 27.4, 22.6);
    bate('pedido com dois grupos: a média pesada (16,95%) + R$ 5', Object.assign(ped('x'), { valor: 400, vprod_nf: 400, itens: [{ sku: 'A', qtd: 1, custo: 40, valor_total: 100, descricao: 'Lixa' }, { sku: 'B', qtd: 1, custo: 120, valor_total: 300, descricao: 'Luminária' }] }), {}, r2(400 - 40 - 160 - 67.8 - 5), 72.8);
    /* o que continua na frente: a tarifa REAL e a comissão do Bling (que ganha os R$ 5 do Madeira Envios quando é só o percentual: 27/12) */
    bate('a tarifa REAL do canal continua mandando', ped('Lixa', { tarifa_ml: 11 }), {}, 39, 11);
    bate('a comissão importada pelo Bling continua mandando', ped('Lixa', { taxa_mkt: 13 }), {}, 37, 13);
    bate('a do Bling, só o percentual (17,6%): mais os R$ 5', ped('Lixa', { taxa_mkt: 17.6 }), {}, 27.4, 22.6);
    bate('a do Bling que já é o percentual da ⚙️: mais os R$ 5', ped('Lixa', { taxa_mkt: 12 }), { madeira: 12 }, 33, 17);
    bate('a do Bling que já traz os R$ 5 não ganha outros', ped('Lixa', { taxa_mkt: 22.6 }), {}, 27.4, 22.6);
    bate('nem a que é 15% + R$ 5 do grupo dela', ped('Lixa', { taxa_mkt: 20 }), {}, 30, 20);
    bate('17,6% que também é a tarifa inteira do grupo (15% + R$ 5): nada falta (Codex #2188)', Object.assign(ped('Lixa', { taxa_mkt: 33.85 }), { valor: 192.31, vprod_nf: 192.31, itens: [{ sku: 'A', qtd: 1, custo: 40, valor_total: 192.31, descricao: 'Lixa' }] }), {}, r2(192.31 * 0.9 - 40 - 33.85), 33.85);
    bate('a tarifa REAL igual a um percentual segue sem nada por cima', ped('Lixa', { tarifa_ml: 17.6 }), {}, 32.4, 17.6);
    assert.strictEqual(fonte(rodar(ped('Lixa', { taxa_mkt: 17.6 })).p), 'Bling + R$ 5,00 do Madeira Envios', emp + ': a planilha diz de onde veio');
    /* a planilha diz de onde veio a tarifa */
    assert.deepStrictEqual([fonte(lum), fonte(sem), fonte(rodar(ped('Lixa', { tarifa_ml: 11 })).p), fonte(rodar(ped('Lixa', { taxa_mkt: 13 })).p), fonte(rodar({ numero: 2, marketplace: 'shopee', valor: 100, vprod_nf: 100, itens: [{ sku: 'A', qtd: 1, custo: 40, valor_total: 100 }] }, { shopee: 20 }).p), fonte({})],
      ['tabela MM por grupo', 'tabela MM por grupo (1 item(ns) sem grupo: % do canal)', 'REAL (madeira)', 'Bling', '% configurada', ''], emp + ': a coluna "fonte da tarifa" da planilha');
    /* os outros canais não mudam: o nome do produto não interessa */
    bate('Shopee com % do canal: igual a antes', { numero: 2, marketplace: 'shopee', valor: 100, vprod_nf: 100, itens: [{ sku: 'A', qtd: 1, custo: 40, valor_total: 100, descricao: 'Lixa' }] }, { shopee: 20 }, 30, 20);
    assert.strictEqual(rodar({ numero: 2, marketplace: 'shopee', valor: 100, vprod_nf: 100, itens: [{ sku: 'A', qtd: 1, custo: 40, valor_total: 100, descricao: 'Lixa' }] }, { shopee: 20 }).p.mmTaxa, null, emp + ': fora do MM não há taxa por grupo');
  }

  /* ═══ 4. a ⚙️: a regra e o grupo de cada produto dos pedidos da tela ═══ */
  {
    const NOTA = recorte(js, 'function notaMadeiraCfg(){', '// 01/08 — acompanha o "reaplicar imposto"', 'a nota do MM na ⚙️');
    /* (Codex #1421) a nota lê os pedidos que o RENDER guardou: a variável do script e as duas linhas do render são as de
       PRODUÇÃO (antes a nota procurava o `TODOS`, que é de dentro do render — e a lista nunca aparecia; o teste punha um
       TODOS de mentira no mesmo escopo e escondia isso) */
    const GUARDA = linha(js, /^let _pedidosDaTela = [^\n]+$/m, 'a variável dos pedidos da tela');
    const NO_RENDER = recorte(js, '  const TODOS = PER.concat(AGD);', '  const MC = (function(){', 'as linhas do render que guardam os pedidos da tela');
    const nota = (pedidos, taxas) => new Function('PER', 'AGD', 'CFG', 'SKUINFO', linha(js, /^const esc = [^\n]+$/m, 'o esc') + '\n' + linha(js, /^const N = [^\n]+$/m, 'o N') + '\n' + CANAIS + '\n' + GUARDA + '\n' + MM + '\n' + NOTA
      + '\n(function(){\n' + NO_RENDER + '\n})();\nreturn notaMadeiraCfg();')(pedidos.slice(0, 1), pedidos.slice(1), { taxas: taxas || {} }, {});
    let h = nota([]);
    assert.ok(/MadeiraMadeira<\/b>: a comissão é pelo <b>grupo do produto<\/b>/.test(h) && /R\$ 5,00 por pedido/.test(h) && /sem grupo<\/b> \(17,6%\)/.test(h) && !/<table/.test(h) && !/<details/.test(h), emp + ': sem venda do MM na tela, só a regra (e o % de fábrica): ' + h);
    assert.ok(/sem grupo<\/b> \(12%\)/.test(nota([], { madeira: 12 })), emp + ': a regra diz o % da ⚙️ quando há');
    assert.ok(/sem grupo<\/b> \(17,6%\)/.test(nota([], { madeira: 0 })), emp + ': 0 na ⚙️ é "não configurado": o de fábrica');
    const peds = [
      { marketplace: 'madeira', itens: [{ sku: 'LX', descricao: 'Lixa Ferro', valor_total: 50, qtd: 5 }, { sku: 'ZZ', descricao: 'Trambolho <img src=x onerror=alert(1)>', valor_total: 90, qtd: 1 }] },
      { marketplace: 'madeira', itens: [{ sku: 'LX', descricao: 'Lixa Ferro', valor_total: 20, qtd: 2 }, { sku: 'LU', descricao: 'Luminária', valor_total: 300, qtd: 1 }] },
      { marketplace: 'shopee', itens: [{ sku: 'SH', descricao: 'Sofá da Shopee', valor_total: 999, qtd: 1 }] },
    ];
    h = nota(peds);
    assert.ok(/<b>2<\/b> produto\(s\) com grupo · <b class="warn">1 sem grupo<\/b>/.test(h), emp + ': a contagem dos produtos do MM na tela (o da Shopee não entra): ' + h);
    assert.ok(/<details[^>]* open>/.test(h), emp + ': com produto sem grupo, a lista já vem aberta');
    const linhas = [...h.matchAll(/<tr><td><span class="sku">([^<]*)<\/span><div class="desc"[^>]*>([^<]*)<\/div><\/td><td>([\s\S]*?)<\/td><td class="num">([^<]*)<\/td><td class="num">([^<]*)<\/td><\/tr>/g)].map((m) => [m[1], m[3].replace(/<[^>]+>/g, ''), m[4], m[5]]);
    assert.deepStrictEqual(linhas, [['ZZ', 'sem grupo', '17,6%', '1'], ['LU', 'Iluminação', '17,6%', '1'], ['LX', 'Ferramentas', '15%', '7']], emp + ': o sem grupo primeiro, depois por valor; o mesmo SKU somado (7 un); o da Shopee de fora');
    assert.ok(h.includes('Trambolho &lt;img src=x onerror=alert(1)&gt;') && !h.includes('<img'), emp + ': o nome do produto vai escapado');
    assert.ok(!/<details[^>]* open>/.test(nota([peds[1]])) && /<details/.test(nota([peds[1]])), emp + ': tudo com grupo: a lista vem fechada');
    /* …e a nota ENTRA na ⚙️, logo depois dos campos de tarifa por canal (o trecho de produção do renderCfg, com a nota de mentira) */
    const fimCfg = recorte(js, "'<div style=\"display:flex;gap:10px;flex-wrap:wrap\">'+ CANAIS_CFG.map(c=>", '\n}\n/* 19/12 — a ⚙️ diz como o MadeiraMadeira', 'o fim da ⚙️ (as tarifas por canal)').replace(/;\s*$/, '');
    const htmlCfg = new Function('CFG', 'NOMEC', 'notaMadeiraCfg', CANAIS + '\nreturn ' + fimCfg + ';')({ taxas: { madeira: 12 } }, new Proxy({}, { get: (_, k) => String(k) }), () => '<i>NOTA-MM</i>');
    assert.ok(/data-taxa="madeira" value="12"/.test(htmlCfg) && /<\/div><i>NOTA-MM<\/i>$/.test(htmlCfg), emp + ': a ⚙️ termina com os campos de tarifa e, logo abaixo, a nota do MM: ' + htmlCfg.slice(-160));
    /* os SEM grupo mostram o % que estão usando (o da ⚙️) */
    assert.ok(/<span class="sku">ZZ<\/span>[\s\S]*?<td class="num">12%<\/td>/.test(nota(peds, { madeira: 12 })), emp + ': o sem grupo mostra o % do canal que está usando');
  }
  }   /* (resto) */
}
(async () => { for (const emp of ['girassol', 'good', 'ambtotal']) await provar(emp); })().then(() => console.log('ok — MadeiraMadeira por grupo do produto (nas três): a tabela do Portal, o nome cai no grupo certo (palavra inteira, o mais específico na frente, sem adivinhar), a taxa do pedido é a média pesada dos itens, o topo e o pedido dão a mesma margem com o grupo + R$ 5, o % da ⚙️ só vale pro sem grupo, a tarifa real e a do Bling seguem na frente, a ⚙️ lista o grupo de cada produto dos pedidos da tela (os sem grupo primeiro), e o nome que chega depois refaz a tela quando muda o grupo')).catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
