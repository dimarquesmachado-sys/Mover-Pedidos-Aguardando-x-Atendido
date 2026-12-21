'use strict';
/* scripts/teste-galpao-estoque-ordem.js — O 📦 TODO O ESTOQUE ORDENADO E RECORTADO (20/12/2026 — o dono: "um filtro, menu, pra
   mostrar produto com mais qtdade, produto com maior valor em R$, do menor pro maior, do maior pro menor, A a Z e vice versa, A a Z
   por prédios, R$ por prédio pra eu ver o q tem de maior e menor valor em 1 específico prédio").
   A peça de PRODUÇÃO (lib/checkout/painel/inventario-galpao.js › tudoHtml, opcoesRecorte, temCusto) e a tela (localizacao.html):
     1. as seis ordens; o empate cai em A → Z;
     2. o recorte por rua e por prédio: a quantidade, os lugares e o valor são só os de lá; quem não tem nada lá sai;
     3. o valor = unidades × custo; sem custo NUNCA é R$ 0 — vai pro fim nos dois sentidos e diz "sem custo";
     4. sem custo na tela (quem não é admin): nada de R$ na lista;
     5. as opções do recorte: só as ruas e os prédios com algo contado, na ordem do galpão;
     6. a tela liga os dois menus na mesma linha do filtro. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const INV = require('../lib/checkout/painel/inventario-galpao.js');

const prod = (sku, nome, locais, extra) => Object.assign({ sku, nome, ean: null, locais: locais.map(([endereco, qtd]) => ({ endereco, qtd })) }, extra || {});
const comCusto = [
  prod('S1', 'Bucha', [['A-02-01-01', 10], ['B-04-02-01', 5]], { custo: 2 }),        /* tudo: 15 un, R$ 30 · A-02: 10, R$ 20 · B: 5, R$ 10 */
  prod('S2', 'Arruela', [['A-02-03-01', 100]], { custo: 0.5 }),                        /* 100 un, R$ 50 */
  prod('S3', 'Disco', [['A-03-01-01', 3], ['A-02-01-02', 0]], { custo: 100 }),         /* 3 un, R$ 300 (o 0 em A-02 não conta) */
  prod('S4', 'Cola', [['B-04-01-01', 40], ['A-02-02-01', 1]], { custo: 0 }),           /* 41 un, sem custo */
  prod('S5', 'Escova', [['A-12-01-01', 15]], { custo: 1 }),                             /* 15 un, R$ 15 */
];
const ix = INV.indexar(comCusto);
const ordem = (o, onde, filtro) => [...INV.tudoHtml(ix, filtro || '', 300, { ordem: o, onde }).html.matchAll(/SKU (S\d)/g)].map((m) => m[1]);
const qtds = (o, onde) => [...INV.tudoHtml(ix, '', 300, { ordem: o, onde }).html.matchAll(/<span class="rk-qtd">(\d+)/g)].map((m) => Number(m[1]));
const valores = (o, onde) => [...INV.tudoHtml(ix, '', 300, { ordem: o, onde }).html.matchAll(/<span class="rk-rs">([^<]*)<\/span>/g)].map((m) => m[1]);

/* ═══ 1 — as seis ordens ═══ */
assert.deepStrictEqual(ordem('az'), ['S2', 'S1', 'S4', 'S3', 'S5'], 'A → Z (Arruela, Bucha, Cola, Disco, Escova)');
assert.deepStrictEqual(ordem(undefined), ordem('az'), 'sem ordem: A → Z, como sempre foi');
assert.deepStrictEqual(ordem('nada'), ordem('az'), 'ordem desconhecida: A → Z');
assert.deepStrictEqual(ordem('za'), ['S5', 'S3', 'S4', 'S1', 'S2'], 'Z → A');
assert.deepStrictEqual([ordem('qtd-'), qtds('qtd-')], [['S2', 'S4', 'S1', 'S5', 'S3'], [100, 41, 15, 15, 3]], 'mais unidades primeiro (o empate 15 × 15: Bucha antes de Escova, A → Z)');
assert.deepStrictEqual([ordem('qtd+'), qtds('qtd+')], [['S3', 'S1', 'S5', 'S4', 'S2'], [3, 15, 15, 41, 100]], 'menos unidades primeiro');
/* ═══ 3 — o valor; sem custo no fim nos dois sentidos ═══ */
assert.deepStrictEqual([ordem('rs-'), valores('rs-')], [['S3', 'S2', 'S1', 'S5', 'S4'], ['💰 R$ 300', '💰 R$ 50,00', '💰 R$ 30,00', '💰 R$ 15,00', 'sem custo']], 'maior valor primeiro — a Cola (sem custo) no fim, dita "sem custo", nunca R$ 0');
assert.deepStrictEqual(ordem('rs+'), ['S5', 'S1', 'S2', 'S3', 'S4'], 'menor valor primeiro — e a sem custo continua no FIM (não é o menor valor)');
let r = INV.tudoHtml(ix, '', 300, { ordem: 'rs-' });
assert.deepStrictEqual([r.porValor, r.semCusto], [true, 1], 'a tela sabe quantos ficaram sem custo');
assert.deepStrictEqual(INV.tudoHtml(ix, '', 300, { ordem: 'az' }).porValor, false);
/* ═══ 2 — o recorte ═══ */
assert.deepStrictEqual([ordem('az', 'A-02'), qtds('az', 'A-02')], [['S2', 'S1', 'S4'], [100, 10, 1]], 'prédio A-02: só os produtos com algo LÁ, com a quantidade de lá (o Disco tem 0 lá: fora)');
assert.deepStrictEqual(ordem('rs-', 'A-02'), ['S2', 'S1', 'S4'], 'R$ no prédio A-02: Arruela R$ 50 > Bucha R$ 20 (o valor do prédio, não do galpão) > Cola sem custo');
assert.deepStrictEqual(valores('rs-', 'A-02'), ['💰 R$ 50,00', '💰 R$ 20,00', 'sem custo'], 'o valor é o das unidades do prédio');
let h = INV.tudoHtml(ix, '', 300, { onde: 'A-02' }).html;
assert.ok(h.includes('data-end="A-02-01-01"') && !h.includes('data-end="B-04-02-01"'), 'os lugares mostrados são só os do prédio');
assert.deepStrictEqual([ordem('qtd-', 'A'), qtds('qtd-', 'A')], [['S2', 'S5', 'S1', 'S3', 'S4'], [100, 15, 10, 3, 1]], 'a rua A inteira (A-02, A-03, A-12) — e não a rua B');
assert.deepStrictEqual(ordem('az', 'a-02'), ordem('az', 'A-02'), 'minúscula vale');
{ const ixF = INV.indexar([prod('S7', 'Fora', [['AVARIAS', 4]]), prod('S8', 'Dentro', [['A-02-01-01', 2]])]);
  assert.deepStrictEqual([...INV.tudoHtml(ixF, '', 300, { onde: 'A' }).html.matchAll(/SKU (S\d)/g)].map((m) => m[1]), ['S8'], 'o lugar que não é posição de prédio (ex.: área fora da planta) não entra no recorte de uma rua'); }
assert.deepStrictEqual(ordem('az', 'A-1'), [], 'prédio que não existe: nada (não "o galpão todo")');
assert.ok(INV.tudoHtml(ix, '', 300, { onde: 'C' }).html.includes('Nada contado em C.'), 'a tela diz que não há nada ali');
assert.ok(INV.tudoHtml(ix, 'zzz', 300, { onde: 'A-02' }).html.includes('Nada contado com "zzz" em A-02.'));
assert.deepStrictEqual(ordem('az', 'A-02', 'bucha'), ['S1'], 'o filtro e o recorte juntos');
assert.deepStrictEqual(INV.tudoHtml(ix, '', 300, { onde: 'A-02' }).total, 3, 'o total é o do recorte');
assert.deepStrictEqual(INV.tudoHtml(ix, '', 1, { onde: 'A-02' }).totalRecorte, '111 un. · 💰 R$ 70,00 + ?', 'o total do prédio: as unidades e o valor de TODOS (não só os mostrados), e a Cola sem custo dita "+ ?", não somada como zero');
assert.deepStrictEqual(INV.tudoHtml(ix, '', 300, { onde: 'B' }).totalRecorte, '45 un. · 💰 R$ 10,00 + ?', 'a rua B');
assert.deepStrictEqual(INV.tudoHtml(ix, '', 300, { onde: 'A-03' }).totalRecorte, '3 un. · 💰 R$ 300', 'sem nenhum sem custo: sem o "+ ?"');
assert.deepStrictEqual(INV.tudoHtml(ix, '', 300, {}).totalRecorte, '', 'no galpão todo não (o resumo por empresa já diz)');
assert.deepStrictEqual(INV.tudoHtml(ix, 'cola', 300, { onde: 'B' }).totalRecorte, '40 un. · 💰 sem custo', 'só sem custo: "sem custo", nunca R$ 0');
assert.strictEqual(qtds('az', '')[1], 15, 'o galpão todo: a soma de todos os lugares, como antes');
/* ═══ 4 — sem custo na tela (quem não é admin): nada de R$ ═══ */
const ixSem = INV.indexar(comCusto.map((p) => { const q = Object.assign({}, p); delete q.custo; return q; }));
assert.strictEqual(INV.temCusto(ixSem), false);
assert.strictEqual(INV.temCusto(ix), true);
assert.ok(!/rk-rs|R\$|sem custo/.test(INV.tudoHtml(ixSem, '', 300, { ordem: 'rs-' }).html), 'sem o custo, a lista não mostra valor (nem "sem custo")');
assert.deepStrictEqual(INV.tudoHtml(ixSem, '', 300, { onde: 'A-02' }).totalRecorte, '111 un.', 'sem o custo, o total do recorte não fala de R$');
assert.deepStrictEqual(INV.tudoHtml(ixSem, '', 300, { ordem: 'rs-' }).semCusto, 0);
/* ═══ 5 — as opções do recorte ═══ */
const op = INV.opcoesRecorte(ix, 'A-02');
assert.deepStrictEqual([...op.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]), ['', 'A', 'A-02', 'A-03', 'A-12', 'B', 'B-04'], 'as ruas e os prédios com algo contado, em ordem (A-12 depois de A-03, não por texto)');
assert.ok(/<option value="A-02" selected>Prédio A-02<\/option>/.test(op) && /<optgroup label="Rua A"><option value="A"[^>]*>Rua A inteira/.test(op), 'o escolhido fica marcado');
assert.ok(INV.opcoesRecorte(null, '').startsWith('<option value="" selected>Galpão todo</option>'), 'sem o índice: só o galpão todo');
const ix2 = INV.indexar([prod('S9', 'X', [['AA-01-01-01', 1], ['B-02-01-01', 1], ['Z-01-01-01', 1]])]);
assert.deepStrictEqual([...INV.opcoesRecorte(ix2, '').matchAll(/<option value="([A-Z]+)"/g)].map((m) => m[1]), ['B', 'Z', 'AA'], 'rua de duas letras depois das de uma');
/* ═══ 6 — a tela ═══ */
const tela = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'localizacao.html'), 'utf8');
assert.ok(/<div class="linha tudo-ctl"><input id="fTudo"[^>]*>\s*<select id="oTudo"[\s\S]*?<select id="pTudo"/.test(tela), 'os dois menus na linha do filtro');
assert.ok(tela.includes("INV.tudoHtml(indice, $('fTudo').value, 300, { ordem: oT.value, onde: pT.value })"), 'a tela passa a ordem e o recorte');
assert.ok(tela.includes("(pT.value ? ' em ' + pT.value + (r.totalRecorte ? ' · ' + r.totalRecorte : '') : '')"), 'a tela mostra o total do recorte');
assert.ok(tela.includes("$('oTudo').addEventListener('change', desenharTudo); $('pTudo').addEventListener('change', desenharTudo);"), 'mudar o menu redesenha');
assert.ok(/oT\.querySelectorAll\('option\[data-rs\]'\)\.forEach\(\(o\) => \{ o\.hidden = !comRs; o\.disabled = !comRs; \}\)/.test(tela), 'sem custo, a ordem por R$ some do menu');
/* ═══ 7 — 20/12 (2), o dono: "Faz barrinha de menu invés de selecionar no desktop" — a função de PRODUÇÃO, tirada da tela ═══ */
{ const vm = require('vm');
  const ini = tela.indexOf('function barrinhasTudo(oT, pT){'), fim = tela.indexOf('\n}\n', ini) + 3;
  assert.ok(ini > 0 && fim > ini, 'a função das barrinhas existe');
  const opcao = (value, textContent, extra) => Object.assign({ value, textContent, hidden: false, disabled: false }, extra || {});
  const barra = { innerHTML: '', hidden: true };
  const ctx = { $: (id) => (id === 'barTudo' ? barra : null), INV };
  vm.createContext(ctx); vm.runInContext(tela.slice(ini, fim), ctx);
  const oT = { value: 'rs-', options: [opcao('az', 'A → Z'), opcao('za', 'Z → A'), opcao('rs-', 'Maior valor R$', { hidden: true, disabled: true })] };
  const pT = { value: 'B-02', options: [opcao('', 'Galpão todo'), opcao('A', 'Rua A inteira'), opcao('A-02', 'Prédio A-02'), opcao('B', 'Rua B inteira'), opcao('B-02', 'Prédio B-02'), opcao('B-04', 'Prédio B-04')] };
  ctx.barrinhasTudo(oT, pT);
  const bts = [...barra.innerHTML.matchAll(/data-tudo="(\w)" data-v="([^"]*)" aria-pressed="(\w+)">([^<]*)</g)].map((m) => m[1] + ':' + m[2] + (m[3] === 'true' ? '*' : '') + ':' + m[4]);
  assert.deepStrictEqual(bts, ['o:az:A → Z', 'o:za:Z → A', 'p::Galpão todo', 'p:A:Rua A', 'p:B*:Rua B', 'p:B-02*:B-02', 'p:B-04:B-04'],
    'as barrinhas: a ordem (sem a escondida — o R$ sem custo), o galpão e as ruas (a rua do prédio escolhido acesa), e os prédios DA RUA escolhida');
  assert.strictEqual(barra.hidden, false);
  pT.value = ''; ctx.barrinhasTudo(oT, pT);
  assert.ok(!/bt-rot">Prédio/.test(barra.innerHTML) && /data-v="" aria-pressed="true">Galpão todo/.test(barra.innerHTML), 'no galpão todo: sem a linha dos prédios, e o "Galpão todo" aceso');
  assert.ok(/@media screen and \(min-width:901px\)\{ \.tudo-ctl select\{display:none\} \.bar-tudo:not\(\[hidden\]\)\{display:flex\} \}/.test(tela) && /\.bar-tudo\{display:none;/.test(tela), 'no notebook as barrinhas no lugar dos menus; no celular, os menus');
  assert.ok(tela.includes("sel.value = x.dataset.tudo === 'p' && x.getAttribute('aria-pressed') === 'true' && x.dataset.v.indexOf('-') > 0 ? x.dataset.v.split('-')[0] : x.dataset.v;"), 'tocar de novo no prédio volta pra rua');
  assert.ok(tela.includes("  barrinhasTudo(oT, pT);"), 'o desenho monta as barrinhas'); }
console.log('ok — 📦 Todo o estoque: A→Z, Z→A, unidades e R$ nos dois sentidos, por rua e por prédio (o valor e a quantidade do recorte); sem custo nunca é R$ 0 — vai pro fim; sem custo na tela, sem R$');
