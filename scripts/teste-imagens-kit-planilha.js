'use strict';
/* 31/12/2026 — A PLANILHA DOS KITS, na tela Criar kits (lib/drive-imagens-kit-tela.html). O dono: "disponibiliza tb uma planilha q mostre os componentes e suas quantidades, e
   o sku pra edição, q eu consiga download e depois eu subindo, algo assim. Isso pq ajudaria pra casos em q forem dezenas de variacoes". Baixar monta o .xlsx com o que está na
   tela; subir PREENCHE a tela (quem cria é o botão de sempre). Aqui rodam as funções DA TELA de produção (tiradas do arquivo), com o leitor de planilha de produção
   (public/comum/terceiros/xlsx-0.18.5.js) e uma página de mentira. Marcador estável [KIT-PLANILHA]. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), html = fs.readFileSync(path.join(raiz, 'lib', 'drive-imagens-kit-tela.html'), 'utf8'), tem = (re, o) => assert.ok(re.test(html), 'a tela: ' + o);
const LIB = 'public/comum/terceiros/xlsx-0.18.5.js', X = require(path.join(raiz, LIB));
const fonte = /const PL_CAB=[\s\S]*?\n(?=const plLib=)/.exec(html)[0];
/* as funções da tela, com a página e os kits que o teste der */
const tela = (atual, document) => new Function('atual', 'document', fonte + ';return {PL_CAB,PL_SEM,PL_TEXTO,PL_EAN,roboLigado,plChave,plNum,plTxt,plId,plSku,plAcha,plFolha,plLinhas,plLer,plDaTela,plAplicar}')(atual, document);
const P = tela(null, { querySelectorAll: () => [] });

/* ── a página de mentira: só o que as funções procuram ── */
const campo = (v, o) => Object.assign({ value: v, disabled: false, mexeu: 0, oninput() { this.mexeu++; } }, o);
const achar = (mapa) => (sel) => { const m = /^\[data-([a-z]+)(?:=([a-z]+))?\]$/.exec(sel); if (!m) throw new Error('seletor que o teste não conhece: ' + sel); const v = mapa[m[1]]; return m[2] ? (v && v[m[2]]) || null : v || null; };
function cartao(i, o) {
  const vars = (o.vars || []).map((v) => { const f = { sku: campo(v.sku), preco: campo(v.preco), peso: campo(v.peso), ean: campo(v.ean || '') }; return { dataset: { var: String(v.id) }, f, querySelector: achar({ v: f }) }; });
  /* a extra: os campos dela e, na empresa do robô das lixas, a caixinha "avisar o robô" com o nome que ele usa (`robo`: o nome; `roboFora`: a caixinha desmarcada; `roboSome`: a linha
     dele escondida — o nome da extra não é "A COMBINAR") */
  const fx = o.extra ? { nome: campo(o.extra.nome), sku: campo(o.extra.sku), preco: campo(o.extra.preco), peso: campo(o.extra.peso), ean: campo('') } : null, fr = o.extra && o.extra.robo != null ? { descricao: campo(o.extra.robo) } : null;
  const cxRobo = fr ? { checked: !o.extra.roboFora, closest: (s) => { assert.strictEqual(s, '[hidden]'); return o.extra.roboSome ? {} : null; } } : null, divX = fx ? { f: fx, fr, querySelector: achar({ x: fx, r: fr, robo: cxRobo }) } : null;
  const c = { dataset: { i: String(i) }, sku: campo(o.sku, { oninput: undefined }), nome: campo(o.nome || 'Kit ' + o.sku), marca: { disabled: !!o.criado }, vars, divX, caixa: o.extra ? { checked: !!o.extra.marcada, closest: (s) => (s === '.var' ? divX : null) } : null };
  c.querySelector = (sel) => (sel === '[data-var]' ? vars[0] || null : sel === '[data-marca]' ? (o.semMarca ? null : c.marca) : sel === '[data-extra]' ? c.caixa : sel === '[data-c=sku]' ? c.sku : sel === '[data-c=nome]' ? c.nome : (() => { throw new Error('seletor que o teste não conhece: ' + sel); })());
  c.querySelectorAll = (sel) => (sel === '[data-var]' ? vars : (() => { throw new Error('seletor que o teste não conhece: ' + sel); })());
  return c;
}
const G = [40, 60, 100], V = (vezes) => G.map((g, j) => ({ id: 301 + j, nome: 'GRÃO:' + g, doPai: '10-LIXA-' + g, sku: vezes * 10 + '-LIXA-' + g, preco: '78,90', peso: '2' }));
/* a tela com o kit de 10 (com a extra marcada) e o de 2 (sem) do 10-LIXA */
function pagina(o = {}) {
  const kits = [{ vezes: 10, variacoes: V(10) }, { vezes: 2, variacoes: V(2) }].concat(o.maisKits || []);
  const cards = [cartao(0, Object.assign({ sku: '100-LIXA', vars: V(10), extra: Object.assign({ nome: 'A COMBINAR', sku: '100-LIXA-A-COMBINAR', preco: '78,90', peso: '2', marcada: o.extra !== false, robo: 'Lixa Folha 225x275mm' }, o.x0) }, o.c0)), cartao(1, Object.assign({ sku: '20-LIXA', vars: V(2), extra: { nome: 'A COMBINAR', sku: '20-LIXA-A-COMBINAR', preco: '15,78', peso: '0,4', marcada: false } }, o.c1))].concat(o.maisCards || []);
  const atual = { base: { sku: '10-LIXA' }, kits };
  return { cards, T: tela(atual, { querySelectorAll: (sel) => { assert.strictEqual(sel, '#lista .card'); return cards; } }) };
}
const ROBO = 'Lixa Folha 225x275mm';
const valores = (c) => [c.sku.value].concat(c.vars.map((v) => [v.f.sku.value, v.f.preco.value, v.f.peso.value, v.f.ean.value].join('|')));
/* a planilha de verdade: escreve o .xlsx e lê de volta, como o navegador faz */
const idaEVolta = (aoa) => { const ws = X.utils.aoa_to_sheet(aoa), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Kits'); const de = X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' }); return X.utils.sheet_to_json(de.Sheets[de.SheetNames[0]], { header: 1, raw: true, defval: '' }); };

/* ── as contas ── */
assert.deepStrictEqual(['78,90', '2', '0,4', '15.78', '', '  7  ', '1.234,56', 'abc', '10-80', null, undefined, '1e3'].map(P.plNum), [78.9, 2, 0.4, 15.78, '', 7, '1.234,56', 'abc', '10-80', '', '', '1e3'], 'da tela pra planilha: só o número simples vira número');
assert.deepStrictEqual([P.plTxt(78.9, 2), P.plTxt(80, 2), P.plTxt(0.4), P.plTxt(2), P.plTxt(0.1 + 0.2), P.plTxt(1.23456), P.plTxt(' 78,90 ', 2), P.plTxt(null), P.plTxt(undefined, 2), P.plTxt(NaN, 2)], ['78,90', '80,00', '0,4', '2', '0,3', '1,235', '78,90', '', '', 'NaN'], 'da planilha pra tela: o preço com 2 casas, o peso com até 3, e o texto como veio');
assert.deepStrictEqual([P.plId(7891234567895), P.plId(' 10-80 '), P.plId(10.5), P.plId(null), P.plId('007')], ['7891234567895', '10-80', '10.5', '', '007'], 'o SKU e o código de barras nunca ganham vírgula');
assert.deepStrictEqual([P.plChave(' Preço  R$ '), P.plChave('O que é'), P.plChave(null)], ['PRECO R$', 'O QUE E', '']);
/* o SKU se compara sem ligar pra caixa — mas o acento é parte dele (Codex #2626: "CAFE" e "CAFÉ" são dois) */
assert.deepStrictEqual([P.plSku(' cafe '), P.plSku('café'), P.plSku('CAFE') === P.plSku('CAFÉ'), P.plSku(null)], ['CAFE', 'CAFÉ', false, '']);
{ const l = [{ s: 'CAFE' }, { s: 'CAFÉ' }, { s: 'Mel' }, { s: 'MEL' }, { s: ' Sal ' }], de = (y) => y.s, a = (sku) => { const r = P.plAcha(l, sku, de); return r ? r.s : null; };
  assert.deepStrictEqual([a('CAFE'), a('CAFÉ'), a(' cafe '), a('café'), a('MEL'), a('Mel'), a('mel'), a('sal'), a('Sal'), a('acucar'), a(''), a(null)], ['CAFE', 'CAFÉ', 'CAFE', 'CAFÉ', 'MEL', 'Mel', null, ' Sal ', ' Sal ', null, null, null], 'o escrito igual ganha; sem ele, o único que só difere na caixa; dois que servem ("mel"), nenhum');
  assert.strictEqual(P.plAcha([{ s: 'A' }, { s: 'A' }], 'A', de), null, 'dois escritos iguais: não se escolhe pela ordem'); }

/* ── baixar: o que está na tela vira as linhas da planilha ── */
{ const { T } = pagina(), ks = T.plDaTela(), L = T.plLinhas(ks);
  assert.deepStrictEqual(ks.map((k) => [k.vezes, k.pai, k.sku, k.variacoes.length, k.extra && k.extra.sku]), [[10, '10-LIXA', '100-LIXA', 3, '100-LIXA-A-COMBINAR'], [2, '10-LIXA', '20-LIXA', 3, null]], 'os dois kits; a extra só onde está marcada');
  /* (31/12) mais duas colunas, pra editar na planilha também — o dono: "deixa campo tb pra título, e campo pra como o robô vai chamar o produto … pra poder editar na planilha tb" */
  assert.deepStrictEqual(L[0], ['Quantos do pai no kit', 'O que é', 'Variação', 'Componente (SKU no produto pai)', 'Quantidade', 'SKU', 'Preço R$', 'Peso kg', 'Código de barras (EAN)', 'Título do kit', 'Nome que o robô usa (A COMBINAR)']);
  assert.deepStrictEqual(L.slice(1), [[10, 'kit', '', '10-LIXA', '', '100-LIXA', '', '', '', 'Kit 100-LIXA', ''], [10, 'variação', 'GRÃO:40', '10-LIXA-40', 10, '100-LIXA-40', 78.9, 2, '', '', ''], [10, 'variação', 'GRÃO:60', '10-LIXA-60', 10, '100-LIXA-60', 78.9, 2, '', '', ''], [10, 'variação', 'GRÃO:100', '10-LIXA-100', 10, '100-LIXA-100', 78.9, 2, '', '', ''],
    [10, 'extra', 'A COMBINAR', '(sem composição)', '', '100-LIXA-A-COMBINAR', 78.9, 2, '', '', ROBO], [2, 'kit', '', '10-LIXA', '', '20-LIXA', '', '', '', 'Kit 20-LIXA', ''], [2, 'variação', 'GRÃO:40', '10-LIXA-40', 2, '20-LIXA-40', 78.9, 2, '', '', ''], [2, 'variação', 'GRÃO:60', '10-LIXA-60', 2, '20-LIXA-60', 78.9, 2, '', '', ''], [2, 'variação', 'GRÃO:100', '10-LIXA-100', 2, '20-LIXA-100', 78.9, 2, '', '', '']],
  'uma linha por kit (com o título dele), por variação (com o componente e a quantidade) e pela extra (com o nome que o robô usa)');
  /* o nome do robô só desce do kit que VAI avisar o robô: a caixinha dele marcada e a linha à vista (a mesma conta do "Criar no Bling") — senão a coluna fica vazia */
  for (const x0 of [{ roboFora: true }, { roboSome: true }, { robo: null }]) { const q = pagina({ x0 }); assert.deepStrictEqual([q.T.plDaTela()[0].extra.robo, q.T.plLinhas(q.T.plDaTela())[5][10]], [null, ''], JSON.stringify(x0)); }
  assert.deepStrictEqual([P.roboLigado({ querySelector: () => null }), P.roboLigado({ querySelector: () => ({ checked: true, closest: () => null }) }), P.roboLigado({ querySelector: () => ({ checked: false, closest: () => null }) }), P.roboLigado({ querySelector: () => ({ checked: true, closest: () => ({}) }) })], [false, true, false, false]);
  /* o que a pessoa já digitou na tela é o que desce */
  const p2 = pagina(); p2.cards[0].vars[1].f.sku.value = ' MEU-SKU '; p2.cards[0].vars[1].f.preco.value = 'oitenta'; p2.cards[0].vars[1].f.ean.value = '7891234567895'; p2.cards[0].sku.value = 'KIT-MEU';
  assert.deepStrictEqual([p2.T.plLinhas(p2.T.plDaTela())[3], p2.T.plLinhas(p2.T.plDaTela())[1][5]], [[10, 'variação', 'GRÃO:60', '10-LIXA-60', 10, 'MEU-SKU', 'oitenta', 2, '7891234567895', '', ''], 'KIT-MEU']);
  p2.cards[0].nome.value = ' 100 x Lixas Meu Título '; p2.cards[0].divX.fr.descricao.value = ' Lixa do meu jeito '; { const l2 = p2.T.plLinhas(p2.T.plDaTela()); assert.deepStrictEqual([l2[1][9], l2[5][10]], ['100 x Lixas Meu Título', 'Lixa do meu jeito'], 'o título e o nome do robô que estão na tela'); }
  /* só os kits NOVOS de produto com variações: o já criado, o cartão de erro e o kit simples ficam fora */
  assert.deepStrictEqual(pagina({ c0: { criado: true } }).T.plDaTela().map((k) => k.vezes), [2]); assert.deepStrictEqual(pagina({ c1: { semMarca: true } }).T.plDaTela().map((k) => k.vezes), [10]);
  assert.deepStrictEqual(pagina({ c1: { vars: [] } }).T.plDaTela().map((k) => k.vezes), [10]); assert.deepStrictEqual(P.plDaTela(), [], 'antes de "Ver os kits" não há o que baixar'); assert.deepStrictEqual(tela(null, { querySelectorAll: () => pagina().cards }).plDaTela(), [], 'nem com cartões velhos na página'); assert.deepStrictEqual(P.plLinhas([]), [P.PL_CAB]); }

/* ── a folha do Excel: as colunas de texto vão com o formato TEXTO, as vazias também — é o que impede o Excel de fazer de "10-12" uma data quando a pessoa edita (Codex #2626).
   (31/12) A do CÓDIGO DE BARRAS saiu do Texto: o dono foi usar =PROCV() nela e o Excel mostrou a fórmula escrita ("me trava as fórmulas" — célula Texto não calcula). Ela vai como
   número inteiro ("0": os 13 dígitos aparecem inteiros); o título e o nome do robô, sem formato (aceitam fórmula). Lido de volta do .xlsx de verdade ── */
{ const { T } = pagina(), L = T.plLinhas(T.plDaTela()), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, T.plFolha(X, L), 'Kits'); const de = X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer', cellNF: true }).Sheets.Kits, em = (r, c) => de[X.utils.encode_cell({ r, c })];
  assert.deepStrictEqual([T.PL_TEXTO, T.PL_EAN, L[0][T.PL_EAN]], [[1, 2, 3, 5], 8, 'Código de barras (EAN)'], 'Texto: o que é, a variação, o componente e o SKU; o código de barras, não');
  for (let i = 1; i < L.length; i++) { for (const c of [1, 2, 3, 5]) assert.ok(em(i, c) && em(i, c).z === '@', 'linha ' + (i + 1) + ', coluna ' + L[0][c] + ': formato Texto' + (L[i][c] === '' ? ' (mesmo vazia)' : ''));
    assert.ok(em(i, 8) && em(i, 8).z === '0', 'linha ' + (i + 1) + ': a célula do código de barras existe (mesmo vazia) e NÃO é Texto — a fórmula digitada ali calcula');
    for (const c of [0, 4, 6, 7, 9, 10]) assert.ok(!em(i, c) || em(i, c).z !== '@', 'linha ' + (i + 1) + ', coluna ' + L[0][c] + ': sem o formato Texto'); }
  assert.deepStrictEqual([em(2, 8).v, em(2, 8).t, em(2, 6).t, em(2, 6).v, T.plFolha(X, L)['!cols'].length, em(1, 9).v, em(5, 10).v], ['', 's', 'n', 78.9, 11, 'Kit 100-LIXA', ROBO]);
  /* o código de barras que a tela já tinha desce inteiro (texto: o zero da frente fica); o que o Excel calculou por fórmula (um número) sobe inteiro, sem vírgula nem "E+12" */
  const L2 = L.map((l) => l.slice()); L2[2][8] = '0789123456789'; const ws2 = T.plFolha(X, L2), wb2 = X.utils.book_new(); ws2[X.utils.encode_cell({ r: 3, c: 8 })] = { t: 'n', v: 7908840106407, f: 'PROCV(F4;Planilha1!A:B;2;0)', z: '0' }; X.utils.book_append_sheet(wb2, ws2, 'Kits');
  const lido = T.plLer(X.utils.sheet_to_json(X.read(X.write(wb2, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' }).Sheets.Kits, { header: 1, raw: true, defval: '' })); assert.deepStrictEqual([lido.linhas[1].ean, lido.linhas[2].ean], ['0789123456789', '7908840106407'], 'o texto como estava; o resultado da fórmula, os 13 dígitos'); }

/* ── a planilha de verdade, ida e volta: o SKU e o código de barras voltam como texto, sem virar data nem número ── */
{ const { T } = pagina(); const L = T.plLinhas(T.plDaTela()); L[2][5] = '10-12'; L[2][8] = '7891234567895'; L[3][5] = '01/02'; L[3][6] = 80; L[3][7] = 0.25; const volta = idaEVolta(L), r = T.plLer(volta);
  assert.deepStrictEqual([volta[2][5], volta[2][8], volta[3][5], typeof volta[2][6]], ['10-12', '7891234567895', '01/02', 'number']);
  assert.deepStrictEqual([r.ruins, r.linhas.length, r.linhas[0], r.linhas[1], r.linhas[2], r.linhas[4]], [[], 9, { n: 2, vezes: 10, tipo: 'kit', comp: '10-LIXA', sku: '100-LIXA', preco: '', peso: '', ean: '', nome: 'Kit 100-LIXA', robo: '' }, { n: 3, vezes: 10, tipo: 'var', comp: '10-LIXA-40', sku: '10-12', preco: '78,90', peso: '2', ean: '7891234567895', nome: '', robo: '' },
    { n: 4, vezes: 10, tipo: 'var', comp: '10-LIXA-60', sku: '01/02', preco: '80,00', peso: '0,25', ean: '', nome: '', robo: '' }, { n: 6, vezes: 10, tipo: 'extra', comp: '(sem composição)', sku: '100-LIXA-A-COMBINAR', preco: '78,90', peso: '2', ean: '', nome: '', robo: ROBO }]); }

/* ── ler: as colunas pelo nome, onde estiverem ── */
{ const CAB = P.PL_CAB, linha = [10, 'variação', 'GRÃO:40', '10-LIXA-40', 10, 'S-40', 80, 2, 7891234567895];
  /* linhas soltas em cima, colunas em outra ordem e uma coluna a mais */
  const ordem = [5, 0, 8, 3, 1, 6], mexida = [['Kits do 10-LIXA'], [], ordem.map((i) => CAB[i]).concat(['Obs']), ordem.map((i) => linha[i]).concat(['x']), [], ['', '', '', '', '', '']];
  assert.deepStrictEqual(P.plLer(mexida), { linhas: [{ n: 4, vezes: 10, tipo: 'var', comp: '10-LIXA-40', sku: 'S-40', preco: '80,00', ean: '7891234567895' }], ruins: [] }, 'sem a coluna do peso, a linha não traz peso (o campo não é mexido)');
  assert.deepStrictEqual(P.plLer([[' quantos do pai no kit ', 'O QUE É', 'componente', 'sku', 'preço', 'PESO', 'ean'], ['2', ' Variacao ', ' 10-lixa-40 ', ' s ', ' 9,90 ', '', '']]).linhas, [{ n: 2, vezes: 2, tipo: 'var', comp: '10-lixa-40', sku: 's', preco: '9,90', peso: '', ean: '' }], 'o nome da coluna sem ligar pra caixa, acento ou sobra; o texto do preço vai como a pessoa escreveu');
  /* o que não é a planilha dos kits */
  assert.strictEqual(P.plLer([CAB, [10, 'variação', '', '10-LIXA-40', 10, 10.5, 80, 2, '']]).linhas[0].sku, '10.5', 'o SKU que o Excel guardou como número não ganha vírgula');
  for (const [aoa, diz] of [[[[CAB[0], 'SKU'], [10, 'X']], /não parece a planilha dos kits/], [[], /não parece a planilha dos kits: não achei as colunas "Quantos do pai no kit", "O que é" e "Componente \(SKU no produto pai\)"/], [[['SKU', 'Preço'], ['A', 1]], /não parece a planilha dos kits/], [[CAB.slice(0, 5), [10, 'kit', '', '10-LIXA', '']], /não tem nenhuma das colunas que a tela lê \(SKU, Preço, Peso, Código de barras, Título do kit, Nome que o robô usa\)/],
    [Array.from({ length: 25 }, () => ['x']).concat([CAB, linha]), /não parece a planilha dos kits/]]) assert.match(P.plLer(aoa).erro, diz);
  /* a linha que não diz o que é, ou sem quantos do pai, é dita pelo número dela — e não entra */
  const r = P.plLer([CAB, linha, [10, 'kits', '', '10-LIXA', '', 'K'], ['', 'variação', '', '10-LIXA-60', '', 'S'], [1, 'variação', '', '10-LIXA-60', '', 'S'], [2.5, 'kit', '', '10-LIXA', '', 'K'], ['dez', 'kit', '', '10-LIXA', '', 'K'], [3, 'EXTRA', '', '', '', 'E']]);
  assert.deepStrictEqual([r.ruins, r.linhas.map((l) => [l.n, l.tipo, l.vezes])], [[3, 4, 5, 6, 7], [[2, 'var', 10], [8, 'extra', 3]]]); }

/* (31/12) a planilha só com o título, ou só com o nome do robô, também serve; e a planilha de ANTES (sem as duas colunas) continua lendo, sem mexer no título nem no nome do robô */
{ const CAB = P.PL_CAB, so = (cols, linha) => P.plLer([cols.map((i) => CAB[i]), linha]);
  assert.deepStrictEqual([so([0, 1, 3, 9], [10, 'kit', '10-LIXA', ' 100 x Lixas ']).linhas, so([0, 1, 3, 10], [10, 'extra', '', ' Lixa X ']).linhas], [[{ n: 2, vezes: 10, tipo: 'kit', comp: '10-LIXA', nome: '100 x Lixas' }], [{ n: 2, vezes: 10, tipo: 'extra', comp: '', robo: 'Lixa X' }]]);
  assert.deepStrictEqual(Object.keys(P.plLer([CAB.slice(0, 9), [10, 'kit', '', '10-LIXA', '', 'K', '', '', '']]).linhas[0]), ['n', 'vezes', 'tipo', 'comp', 'sku', 'preco', 'peso', 'ean'], 'a planilha de antes: sem `nome` nem `robo` na linha'); }

/* ── subir: a tela é preenchida pelo kit (quantos do pai) + o componente ── */
{ const { cards, T } = pagina(), CAB = P.PL_CAB;
  const r = T.plAplicar(T.plLer(idaEVolta([CAB, [10, 'kit', '', '10-lixa', '', 'KIT-100'], [10, 'variação', 'x', '10-lixa-60', 10, 'N-60', 81.5, 2.25, '7891234567895'], [10, 'variação', 'x', '10-LIXA-40', 10, 'N-40', '79,90', '', ''], [10, 'extra', '', '', '', 'N-EXTRA', 70, 2, ''],
    [2, 'variação', '', '10-LIXA-100', 2, 'D-100', 16, 0.4, '']])).linhas, []);
  assert.deepStrictEqual(valores(cards[0]), ['KIT-100', 'N-40|79,90||', 'N-60|81,50|2,25|7891234567895', '100-LIXA-100|78,90|2|'], 'pelo componente, não pela ordem das linhas; a célula vazia esvazia o campo; a variação que não veio fica como estava');
  assert.deepStrictEqual([cards[0].divX.f.sku.value, cards[0].divX.f.preco.value, cards[0].divX.f.nome.value, valores(cards[1])], ['N-EXTRA', '70,00', 'A COMBINAR', ['20-LIXA', '20-LIXA-40|78,90|2|', '20-LIXA-60|78,90|2|', 'D-100|16,00|0,4|']], 'a extra marcada é preenchida (o nome dela é da tela); o kit de 2 recebe só a linha dele');
  assert.deepStrictEqual([cards[0].vars[1].f.preco.mexeu, cards[0].vars[2].f.preco.mexeu, cards[0].divX.f.preco.mexeu], [1, 0, 1], 'o campo preenchido avisa a tela (é o que acerta o "preço de todas")');
  assert.deepStrictEqual(r, { kits: 1, vars: 4, av: ['3 variações da tela não estavam na planilha e ficaram como estavam'] });
  assert.deepStrictEqual([cards[0].nome.value, cards[0].divX.fr.descricao.value, cards[0].nome.mexeu], ['Kit 100-LIXA', ROBO, 0], 'a planilha sem as colunas do título e do nome do robô não mexe neles'); }
/* (31/12) o TÍTULO do kit e o NOME QUE O ROBÔ USA sobem da planilha: o título na linha do kit, o nome na linha da extra. Em branco, fica o da tela (não apaga) */
{ const { cards, T } = pagina(), L = T.plLinhas(T.plDaTela()); L[1][9] = ' 100 x Lixas Folha Seco 225x275mm '; L[5][10] = ' Lixa Folha a Seco 225x275mm '; L[6][9] = '';
  const r = T.plAplicar(T.plLer(idaEVolta(L)).linhas, []);
  assert.deepStrictEqual([cards[0].nome.value, cards[0].nome.mexeu, cards[0].divX.fr.descricao.value, cards[0].divX.fr.descricao.mexeu, cards[1].nome.value, cards[1].nome.mexeu, r], ['100 x Lixas Folha Seco 225x275mm', 1, 'Lixa Folha a Seco 225x275mm', 1, 'Kit 20-LIXA', 0, { kits: 2, vars: 7, av: [] }], 'o título em branco não apaga o da tela; o campo preenchido avisa a tela (é o que refaz o exemplo do robô)');
  /* o nome do robô da planilha pro kit que NÃO vai avisar o robô (a caixinha desmarcada, ou a extra com outro nome): não entra, e é dito — não some calado */
  for (const x0 of [{ roboFora: true }, { roboSome: true }]) { const q = pagina({ x0 }), r2 = q.T.plAplicar([{ n: 6, vezes: 10, tipo: 'extra', comp: '', sku: 'E', robo: 'Outro nome' }], []);
    assert.deepStrictEqual([q.cards[0].divX.fr.descricao.value, q.cards[0].divX.f.sku.value, r2.av[0]], [ROBO, 'E', 'o nome do robô do kit de 10 não entrou: esse kit não está marcado pra avisar o robô das lixas'], JSON.stringify(x0)); }
  /* a empresa sem o robô das lixas (a extra não tem a linha dele): o nome da planilha não entra, é dito, e nada quebra; em branco, nem aviso */
  { const q = pagina({ x0: { robo: null } }); assert.deepStrictEqual([q.T.plAplicar([{ n: 6, vezes: 10, tipo: 'extra', comp: '', sku: 'E', robo: 'N' }], []).av[0], q.T.plAplicar([{ n: 6, vezes: 10, tipo: 'extra', comp: '', sku: 'F', robo: '' }], []).av.filter((t) => /robô/.test(t))], ['o nome do robô do kit de 10 não entrou: esse kit não está marcado pra avisar o robô das lixas', []]); }
  /* o campo travado (kit já criado nesta tela) não recebe o título */
  { const q = pagina(); q.cards[0].nome.disabled = true; q.T.plAplicar([{ n: 2, vezes: 10, tipo: 'kit', comp: '10-LIXA', sku: 'K', nome: 'Novo' }], []); assert.strictEqual(q.cards[0].nome.value, 'Kit 100-LIXA'); } }
/* o que fica de fora é dito */
{ const { cards, T } = pagina({ extra: false }), antes = cards.map(valores);
  const r = T.plAplicar([{ n: 2, vezes: 5, tipo: 'var', comp: '10-LIXA-40', sku: 'X' }, { n: 3, vezes: 10, tipo: 'var', comp: 'OUTRO-40', sku: 'X' }, { n: 4, vezes: 10, tipo: 'var', comp: '', sku: 'X' }, { n: 5, vezes: 10, tipo: 'extra', comp: '', sku: 'E' }, { n: 6, vezes: 7, tipo: 'kit', comp: '10-LIXA', sku: 'K' }], [9, 12]);
  assert.deepStrictEqual([cards.map(valores), cards[0].divX.f.sku.value], [antes, '100-LIXA-A-COMBINAR'], 'nada disso é dos kits da tela: nada muda');
  assert.deepStrictEqual(r, { kits: 0, vars: 0, av: ['não há na tela kit novo de 5, 7 x 10-LIXA (essas linhas não entraram)', 'não é variação deste produto: OUTRO-40, linha 4', 'a variação extra do kit de 10 não está marcada na tela: marque e suba de novo', 'as linhas 9, 12 da planilha não dizem "kit", "variação" ou "extra", ou está sem quantos do pai', '6 variações da tela não estavam na planilha e ficaram como estavam'] });
  assert.deepStrictEqual(T.plAplicar([{ n: 2, vezes: 10, tipo: 'var', comp: '10-LIXA-40', sku: 'A' }, { n: 3, vezes: 10, tipo: 'var', comp: '10-LIXA-60', sku: 'B' }, { n: 4, vezes: 10, tipo: 'var', comp: '10-LIXA-100', sku: 'C' }, { n: 5, vezes: 2, tipo: 'var', comp: '10-LIXA-40', sku: 'D' }, { n: 6, vezes: 2, tipo: 'var', comp: '10-LIXA-60', sku: 'E' }], [7]).av,
    ['a linha 7 da planilha não diz "kit", "variação" ou "extra", ou está sem quantos do pai', '1 variação da tela não estava na planilha e ficou como estava']);
  const muitas = Array.from({ length: 7 }, (_, i) => ({ n: i + 2, vezes: 10, tipo: 'var', comp: 'Z-' + i, sku: 'X' })); assert.match(T.plAplicar(muitas, [1, 2, 3, 4, 5, 6, 7, 8, 9]).av.join(' | '), /não é variação deste produto: Z-0, Z-1, Z-2, Z-3, Z-4 e mais 2 \| as linhas 1, 2, 3, 4, 5, 6, 7, 8… da planilha/); }
/* dois componentes que só diferem no acento, e dois que só diferem na caixa: cada linha vai pro SEU (Codex #2626 — antes a ida e volta sem mexer em nada punha o "CAFÉ" no "CAFE") */
{ const vs = [{ id: 1, nome: 'Sabor:Cafe', doPai: 'CAFE', sku: '2-CAFE', preco: '1,00', peso: '1' }, { id: 2, nome: 'Sabor:Café', doPai: 'CAFÉ', sku: '2-CAFÉ', preco: '2,00', peso: '1' }, { id: 3, nome: 'Sabor:Mel', doPai: 'Mel', sku: '2-Mel', preco: '3,00', peso: '1' }, { id: 4, nome: 'Sabor:MEL', doPai: 'MEL', sku: '2-MEL', preco: '4,00', peso: '1' }];
  const monta = () => { const cards = [cartao(0, { sku: '2-X', vars: vs })]; return { cards, T: tela({ base: { sku: 'X' }, kits: [{ vezes: 2, variacoes: vs }] }, { querySelectorAll: () => cards }) }; };
  let p = monta(), antes = valores(p.cards[0]), r = p.T.plAplicar(p.T.plLer(idaEVolta(p.T.plLinhas(p.T.plDaTela()))).linhas, []);
  assert.deepStrictEqual([valores(p.cards[0]), r], [antes, { kits: 1, vars: 4, av: [] }], 'baixar e subir sem mexer em nada não muda nada');
  p = monta(); r = p.T.plAplicar([{ n: 2, vezes: 2, tipo: 'var', comp: 'CAFÉ', sku: 'ACENTO' }, { n: 3, vezes: 2, tipo: 'var', comp: 'cafe', sku: 'SEM' }, { n: 4, vezes: 2, tipo: 'var', comp: 'MEL', sku: 'GRANDE' }, { n: 5, vezes: 2, tipo: 'var', comp: 'mel', sku: 'QUAL?' }], []);
  assert.deepStrictEqual([p.cards[0].vars.map((v) => v.f.sku.value), r.vars, r.av], [['SEM', 'ACENTO', '2-Mel', 'GRANDE'], 3, ['não é variação deste produto: mel', '1 variação da tela não estava na planilha e ficou como estava']], 'o "mel" serve a dois: não entra em nenhum, e é dito'); }
/* a linha repetida (o mesmo kit, o mesmo componente ou a extra de novo): vale a primeira, e a outra é dita */
{ const { cards, T } = pagina();
  const r = T.plAplicar([{ n: 2, vezes: 10, tipo: 'kit', comp: '10-LIXA', sku: 'K1' }, { n: 3, vezes: 10, tipo: 'var', comp: '10-LIXA-40', sku: 'PRIMEIRA' }, { n: 4, vezes: 10, tipo: 'var', comp: '10-lixa-40', sku: 'SEGUNDA' }, { n: 5, vezes: 10, tipo: 'kit', comp: '10-LIXA', sku: 'K2' }, { n: 6, vezes: 10, tipo: 'extra', comp: '', sku: 'E1' }, { n: 7, vezes: 10, tipo: 'extra', comp: '', sku: 'E2' }, { n: 8, vezes: 2, tipo: 'var', comp: '10-LIXA-40', sku: 'OUTRO-KIT' }], []);
  assert.deepStrictEqual([cards[0].sku.value, cards[0].vars[0].f.sku.value, cards[0].divX.f.sku.value, cards[1].vars[0].f.sku.value, r.kits, r.vars], ['K1', 'PRIMEIRA', 'E1', 'OUTRO-KIT', 1, 3], 'o mesmo componente em OUTRO kit não é repetição');
  assert.strictEqual(r.av[0], 'as linhas 4, 5, 7 da planilha repetem um kit ou um componente que já tinha vindo: valeu a primeira'); assert.strictEqual(T.plAplicar([{ n: 2, vezes: 2, tipo: 'var', comp: '10-LIXA-40', sku: 'A' }, { n: 9, vezes: 2, tipo: 'var', comp: '10-LIXA-40', sku: 'B' }], []).av[0], 'a linha 9 da planilha repete um kit ou um componente que já tinha vindo: valeu a primeira'); }
/* o SKU que chegou como NÚMERO (o Excel pode ter tirado um zero da frente ou feito de "10-12" uma data): vai pro campo, e a tela pede pra conferir */
{ const { cards, T } = pagina(), lido = T.plLer([P.PL_CAB, [10, 'variação', '', '10-LIXA-40', 10, 46306, 80, 2, 7891234567895], [10, 'variação', '', '10-LIXA-60', 10, '46306', 80, 2, ''], [10, 'variação', '', 'NAO-EXISTE', 10, 123, 80, 2, ''], [2, 'kit', '', '10-LIXA', '', 2024, '', '', '']]);
  assert.deepStrictEqual(lido.linhas.map((l) => [l.sku, l.skuNum === true, 'skuNum' in l]), [['46306', true, true], ['46306', false, false], ['123', true, true], ['2024', true, true]], 'só o SKU: o código de barras numérico é o normal');
  const r = T.plAplicar(lido.linhas, []); assert.deepStrictEqual([cards[0].vars[0].f.sku.value, cards[1].sku.value, r.av.filter((t) => /como número/.test(t))], ['46306', '2024', ['o SKU das linhas 2, 5 veio como número: confira na tela se o Excel não mexeu nele']], 'a linha que não entrou não é citada');
  assert.deepStrictEqual(T.plAplicar([{ n: 7, vezes: 10, tipo: 'var', comp: '10-LIXA-40', sku: '5', skuNum: true }], []).av[0], 'o SKU da linha 7 veio como número: confira na tela se o Excel não mexeu nele'); }
/* a planilha de OUTRO produto não preenche nada, nem as linhas que por acaso casariam */
{ const { cards, T } = pagina(), antes = cards.map(valores);
  assert.deepStrictEqual(T.plAplicar([{ n: 2, vezes: 10, tipo: 'var', comp: '10-LIXA-40', sku: 'X' }, { n: 3, vezes: 10, tipo: 'kit', comp: '10-FURO', sku: 'K' }], []), { erro: 'esta planilha é do produto 10-FURO, e na tela está o 10-LIXA: nada foi preenchido' });
  assert.match(T.plAplicar([{ n: 2, vezes: 10, tipo: 'kit', comp: '', sku: 'K' }], []).erro, /é do produto \(sem SKU\)/); assert.match(T.plAplicar([{ n: 2, vezes: 10, tipo: 'kit', comp: '10-LIXÁ', sku: 'K' }], []).erro, /é do produto 10-LIXÁ, e na tela está o 10-LIXA/, 'o acento é parte do SKU'); assert.deepStrictEqual(cards.map(valores), antes); }
/* a coluna que não veio não mexe no campo; o campo travado (kit já criado nesta tela) não é mexido; o campo sem "oninput" não quebra */
{ const { cards, T } = pagina(); cards[0].vars[0].f.ean.value = '111'; cards[0].vars[1].f.sku.disabled = true;
  const r = T.plAplicar([{ n: 2, vezes: 10, tipo: 'var', comp: '10-LIXA-40', sku: 'SO-SKU' }, { n: 3, vezes: 10, tipo: 'var', comp: '10-LIXA-60', sku: 'TRAVADO', preco: '1,00' }, { n: 4, vezes: 10, tipo: 'kit', comp: '10-LIXA', sku: 'K' }], []);
  assert.deepStrictEqual([valores(cards[0]).slice(0, 3), r.kits, r.vars], [['K', 'SO-SKU|78,90|2|111', '100-LIXA-60|1,00|2|'], 1, 2]); }
/* o kit que já foi criado nesta tela não recebe a planilha */
{ const { cards, T } = pagina({ c0: { criado: true } }), antes = valores(cards[0]); const r = T.plAplicar([{ n: 2, vezes: 10, tipo: 'var', comp: '10-LIXA-40', sku: 'X' }], []);
  assert.deepStrictEqual([valores(cards[0]), r.vars, r.av[0]], [antes, 0, 'não há na tela kit novo de 10 x 10-LIXA (essas linhas não entraram)']); }

/* ── os fios da tela ── */
assert.ok(fs.existsSync(path.join(raiz, LIB)), 'o leitor de planilha que a tela carrega existe no repositório'); tem(/s\.src='\/comum\/terceiros\/xlsx-0\.18\.5\.js';/, 'o leitor de planilha é carregado só quando a pessoa pede a planilha');
tem(/<div class="card" id="plan" hidden><div class="linha"><button class="sec" id="plBaixar">⬇ Baixar planilha<\/button><button class="sec" id="plSubir">⬆ Subir planilha<\/button><input type="file" id="plArq" accept="\.xlsx,\.xls" hidden><\/div>/, 'os dois botões, pequenos, num cartão que nasce escondido');
tem(/<div class="nota" id="plNota">[^<]+<\/div><div class="estado" id="plDiz" aria-live="polite" hidden><\/div><\/div>/, 'a explicação, e o lugar do recado (escondido até haver um)'); tem(/\$\('plDiz'\)\.textContent=t\|\|'';\$\('plDiz'\)\.hidden=!t;\$\('plNota'\)\.hidden=!!t\};/, 'o recado toma o lugar da explicação: um ou outro');
tem(/\$\('plan'\)\.hidden=!atual\.kits\.some\(k=>!k\.erro&&!k\.jaExiste&&k\.variacoes\);plDiz\(''\)\}/, 'o cartão da planilha só aparece com kit novo de produto com variações na tela'); tem(/\$\('fim'\)\.hidden=\$\('plan'\)\.hidden=true;/, 'e some enquanto a tela lê o Bling');
tem(/\$\('fim'\)\.hidden=!document\.querySelector\('\[data-marca\]:not\(:disabled\)'\);\$\('plan'\)\.hidden=!plDaTela\(\)\.length;/, 'criados os kits, some se não sobrou kit novo');
tem(/for\(const b of \['ver','achar','criar','corrigirTodos','copiarJa','trocarJa','plBaixar','plSubir'\]\)\$\(b\)\.disabled=ocupado>0/, 'enquanto a tela grava, a planilha não baixa nem sobe');
tem(/const ks=plDaTela\(\);if\(!ks\.length\)return plDiz\('Não há kit novo com variações na tela\.','av'\);/, 'baixar sem kit na tela diz por quê'); tem(/const X=await plLib\(\),ws=plFolha\(X,plLinhas\(ks\)\),wb=X\.utils\.book_new\(\);/, 'a planilha é a das linhas da tela, com as colunas de texto no formato Texto');
tem(/<div class="nota" id="plNota">Pra muitas variações: baixe a planilha dos kits, troque no Excel o título do kit, o SKU, o preço, o peso, o código de barras e o nome que o robô usa, e suba de volta\. A tela é preenchida pra você conferir antes de criar\. Fórmula do Excel funciona em todas essas colunas, menos na do SKU \(ela é Texto, pra o Excel não trocar "10-12" por data\)\.<\/div>/, 'a explicação diz o que dá pra trocar e onde a fórmula funciona');
tem(/a\.kits\+\(a\.kits===1\?' kit preenchidos':' kits preenchidos'\)/, 'o recado conta os kits (o título também sobe, não só o SKU)'); tem(/X\.writeFile\(wb,'kits-'\+atual\.base\.sku\.replace\(\/\[\^A-Za-z0-9\._-\]\+\/g,'_'\)\+'\.xlsx'\)/, 'o arquivo leva o SKU do produto pai');
tem(/\$\('plSubir'\)\.onclick=\(\)=>\$\('plArq'\)\.click\(\);/, 'subir abre a escolha do arquivo'); tem(/const f=\$\('plArq'\)\.files\[0\];\$\('plArq'\)\.value='';if\(!f\)return;/, 'o mesmo arquivo pode ser subido de novo');
tem(/X\.read\(await f\.arrayBuffer\(\),\{type:'array'\}\),ws=wb\.Sheets\[wb\.SheetNames\[0\]\],r=plLer\(ws\?X\.utils\.sheet_to_json\(ws,\{header:1,raw:true,defval:''\}\):\[\]\);/, 'lê a 1ª aba, célula por célula, sem formatar');
tem(/if\(r\.erro\)return plDiz\('✖ '\+r\.erro,'err'\);const a=plAplicar\(r\.linhas,r\.ruins\);if\(a\.erro\)return plDiz\('✖ '\+a\.erro,'err'\);/, 'o erro da leitura e o da planilha de outro produto aparecem em vermelho');
tem(/fez&&!a\.av\.length\?'ok':'av'\)\}/, 'o que ficou de fora deixa o aviso amarelo, não verde'); tem(/'⚠ Nada da planilha é dos kits novos que estão na tela\.'/, 'a planilha que não preencheu nada é dita');
console.log('[KIT-PLANILHA] ok — a planilha dos kits: o que está na tela desce, e o que a pessoa editou sobe pro campo certo (pelo kit e pelo componente)');
