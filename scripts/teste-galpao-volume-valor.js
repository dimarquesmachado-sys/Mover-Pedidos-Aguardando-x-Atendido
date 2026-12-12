'use strict';
/* 12/12 — O VOLUME E O VALOR NO 🗺️ MAPA (o dono: "Faz tudo" — o volume ocupado, pelas medidas da tabela do Bling; quanto vale o que
   está parado, pelo preço de custo, só pro admin). Prova, com as peças de produção:
     A  lib/galpao-catalogo › porId: o volume de uma peça na unidade do Bling (Centímetro, Metros, Milímetro), a medida zerada, a que
        falta, a unidade que não conheço e a peça maior que um palete (a medida errada) — sem medida, nunca um número inventado; o
        custo (o 0,00 é sem custo; o número do .xls); feito uma vez por versão do arquivo;
     B  lib/checkout/painel/inventario-galpao: o índice leva o volume e o custo de uma peça (sem o campo, não se sabe); somarTabela;
        os textos (m³ com casas, nunca "0 m³"; R$; "sem medida", "sem custo", "+ ?" e "+ 2 produtos sem…"; NADA quando não se sabe —
        a tabela que não leu, o custo de quem não é admin); o prédio de frente (o resumo e cada posição) e o 📊 de cada empresa;
     C  (o dono: "Mapa de volume é o q tiver na posicao, seja caixa master ou produto unitario") lib/galpao-catalogo › volumeNaPosicao:
        a caixa master pela 📏 dela (as cheias) e o resto solto pela peça; as caixas com código, cada uma pela dela; o que não se
        sabe é "falta" (nunca um número a menos calado); a 📏 errada vale como sem; lib/galpao-estoque › resumo(…, { caixas: true })
        leva a caixa de cada lugar (sem ele, como sempre); o índice e a soma do mapa usam o volume do lugar. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const CAT = require('../lib/galpao-catalogo');
const INV = require('../lib/checkout/painel/inventario-galpao');
const GE = require('../lib/galpao-estoque');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-vv-'));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } });

/* ═══ A — o volume e o custo de uma peça ═══ */
const CAB = ['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida', 'Preço de custo'];
assert.strictEqual(CAT.importar(tmp, [CAB,
  ['1', 'CM', '20,00', '30,00', '40,00', 'Centímetro', '12,5000000000'],
  ['2', 'M', '0,2', '0,3', '0,4', 'Metros', '0,0000000000'],
  ['3', 'MM', '200', '300', '400', 'milímetro', ''],
  ['4', 'ZERO', '20,00', '0,00', '40,00', 'Centímetro', '1.234,56'],
  ['5', 'SEMUN', '20', '30', '40', '', '7'],
  ['6', 'POLEGADA', '20', '30', '40', 'Polegada', '7'],
  ['7', 'ERRADO', '20,00', '32,00', '36,00', 'Metros', '7'],
  [8, 'XLS', 20, 30, 40, 'Centímetro', 99.9],
  ['9', 'NEGATIVO', '-20', '-30', '40', 'Centímetro', '-5']], { quando: Date.now() - 1000 }).ok, true);
let r = CAT.porId(tmp);
assert.deepStrictEqual(r.porId, {
  1: { m3: 0.024, custo: 12.5 }, 2: { m3: 0.024, custo: null }, 3: { m3: 0.024, custo: null }, 4: { m3: null, custo: 1234.56 },
  5: { m3: null, custo: 7 }, 6: { m3: null, custo: 7 }, 7: { m3: null, custo: 7 }, 8: { m3: 0.024, custo: 99.9 }, 9: { m3: null, custo: null } },
  'cm, m e mm dão o mesmo volume; a medida zerada ou negativa, sem a unidade, a unidade que não conheço e a peça maior que um palete (20 × 32 × 36 "Metros"): sem medida; o custo 0,00 e o vazio: sem custo');
assert.strictEqual(CAT.porId(tmp).porId, r.porId, 'feito uma vez por versão do arquivo');
CAT.importar(tmp, [CAB, ['1', 'CM', '10,00', '30,00', '40,00', 'Centímetro', '12,5']], { quando: Date.now() });
assert.strictEqual(CAT.porId(tmp).porId[1].m3, 0.012, 'o arquivo mudou: faz de novo');
const semCol = path.join(tmp, 'sem-colunas');
CAT.importar(semCol, [['ID', 'Código'], ['1', 'A']], { quando: Date.now() });
assert.deepStrictEqual(CAT.porId(semCol).porId, { 1: { m3: null, custo: null } }, 'a tabela sem as colunas: sem medida, sem custo');
assert.deepStrictEqual(CAT.porId(path.join(tmp, 'nada')), { ok: true, porId: {} }, 'sem tabela: nenhum');
const torto = path.join(tmp, 'torto'); fs.mkdirSync(torto); fs.writeFileSync(path.join(torto, CAT.ARQUIVO), '{');
assert.deepStrictEqual(CAT.porId(torto), { ok: false, erro: 'não consegui ler a tabela guardada' });

/* ═══ B — o mapa ═══ */
const loc = (endereco, qtd) => ({ endereco, qtd });
const produtos = [
  { sku: 'A', total: 10, locais: [loc('A-02-01-01', 10)], kg: 1, m3: 0.024, custo: 12.5 },
  { sku: 'B', total: 4, locais: [loc('A-02-01-01', 2), loc('A-02-02-01', 2)], kg: 2, m3: null, custo: null },
  { sku: 'C', total: 3, locais: [loc('A-02-02-01', 3)], kg: 3, m3: 0.5, custo: 1000 },
  { sku: 'D', total: 1, locais: [loc('A-02-01-02', 1)], kg: 1, m3: 0, custo: 0 },
];
let ix = INV.indexar(produtos);
const it = (end, sku) => ix.porEnd[end].find((x) => x.sku === sku);
assert.deepStrictEqual([it('A-02-01-01', 'A').m3, it('A-02-01-01', 'A').custo, it('A-02-01-01', 'B').m3, it('A-02-01-02', 'D').m3, it('A-02-01-02', 'D').custo], [0.024, 12.5, null, null, null], 'o índice: o de uma peça; o 0 é "sem" (null)');
assert.ok(!('m3' in INV.indexar([{ sku: 'X', locais: [loc('A-02-01-01', 1)] }]).porEnd['A-02-01-01'][0]), 'sem o campo: não se sabe');
const s1 = INV.somarTabela(ix, ['A-02-01-01']);
assert.deepStrictEqual(s1, { unidades: 12, m3: 0.24, semMedida: 1, semDadoM: 0, valor: 125, semCusto: 1, semDadoV: 0 }, 'a soma: quantidade × o de uma peça; o sem, contado uma vez');
assert.deepStrictEqual(INV.somarTabela(ix, ['A-02-01-01', 'A-02-02-01']).semMedida, 1, 'o mesmo produto sem medida em duas posições conta uma vez');
assert.deepStrictEqual([INV.m3Texto(0.24), INV.m3Texto(0.004), INV.m3Texto(12.345), INV.m3Texto(123.4), INV.m3Texto(0), INV.m3Texto(null)], ['0,24 m³', '< 0,01 m³', '12,3 m³', '123 m³', '', ''], 'o m³ pra ler: nunca "0 m³"');
assert.deepStrictEqual([INV.reais(12.5), INV.reais(1234.56), INV.reais(123456.7), INV.reais(0)].map((x) => x.replace(/ /g, ' ')), ['R$ 12,50', 'R$ 1.235', 'R$ 123.457', ''], 'o valor em reais');
assert.deepStrictEqual([INV.volTexto(s1), INV.volTexto(s1, true), INV.valorTexto(s1), INV.valorTexto(s1, true)], ['0,24 m³ + ?', '0,24 m³ + 1 produto sem medida', 'R$ 125 + ?', 'R$ 125 + 1 produto sem custo'], 'com algum sem: "+ ?" (curto) e quantos (longo)');
const s2 = INV.somarTabela(ix, ['A-02-01-02']);
assert.deepStrictEqual([INV.volTexto(s2), INV.valorTexto(s2), INV.tabelaTexto(s2)], ['sem medida', 'sem custo', ' · 📦 sem medida · 💰 sem custo'], 'nenhum tem');
assert.deepStrictEqual([INV.volTexto(INV.somarTabela(ix, ['A-09-01-01'])), INV.tabelaTexto(INV.somarTabela(ix, []))], ['', ''], 'nada contado: nada');
const s3 = INV.somarTabela(ix, ['A-02-02-01']);
assert.strictEqual(INV.tabelaTexto(s3, true), ' · 📦 1,5 m³ + 1 produto sem medida · 💰 R$ 3.000 + 1 produto sem custo');
/* o funcionário: o custo não vem — o valor não aparece (o volume, sim) */
const semCusto = produtos.map((p) => { const q = Object.assign({}, p); delete q.custo; return q; });
ix = INV.indexar(semCusto);
assert.deepStrictEqual([INV.valorTexto(INV.somarTabela(ix, ['A-02-01-01'])), INV.tabelaTexto(INV.somarTabela(ix, ['A-02-02-01']))], ['', ' · 📦 1,5 m³ + ?'], 'quem não é admin: sem valor nenhum');
/* um item sem o dado (a tabela de uma das empresas não leu): o volume dali não se sabe */
ix = INV.indexar(produtos.concat([{ sku: 'V', empresa: 'good', empresa_nome: 'GOOD', total: 1, locais: [loc('A-02-01-01', 1)], kg: 1 }]));
assert.deepStrictEqual(INV.tabelaTexto(INV.somarTabela(ix, ['A-02-01-01'])), '', 'um sem o dado: não diz nada (nunca um número a menos calado)');
/* o prédio de frente: o resumo do prédio e cada posição */
ix = INV.indexar(produtos);
const A02 = { codigo: 'A-02', tipo: 'porta-palete', niveis: 2, aptos: 2 };
const h = INV.vistaPredio(A02, ix, {});
assert.ok(h.includes(' · 📦 1,74 m³ + 2 produtos sem medida · 💰 R$ 3.125 + 2 produtos sem custo</div>'), 'o resumo do prédio: ' + (/pp-resumo">([^<]*)/.exec(h) || [])[1]);
assert.ok(h.includes('aria-label="A-02-01-01 · ') && /aria-label="A-02-01-01 [^"]* · 📦 0,24 m³ \+ 1 produto sem medida · 💰 R\$ 125 \+ 1 produto sem custo"/.test(h), 'cada posição diz o dela');
assert.ok(/title="A-02-02-01 · 📦 1,5 m³ \+ 1 produto sem medida · 💰 R\$ 3\.000 \+ 1 produto sem custo"/.test(h), 'e no título (o notebook mostra ao passar)');
assert.ok(!/📦 [^<"]*m³|💰/.test(INV.vistaPredio(A02, INV.indexar(produtos.map((p) => ({ sku: p.sku, total: p.total, locais: p.locais, kg: p.kg }))), {})), 'sem a tabela: o prédio não diz volume nem valor');
/* o 📊 de cada empresa: o galpão todo */
const res = INV.resumoEmpresas(INV.indexar(produtos.concat([{ sku: 'G', empresa: 'good', empresa_nome: 'GOOD', total: 2, locais: [loc('A-03-01-01', 2)], kg: 1, m3: 0.1, custo: 50 }])), { id: 'girassol', nome: 'Girassol' }, { id: 'good', nome: 'GOOD' });
assert.strictEqual(res.replace(/ /g, ' '), 'Girassol: 4 SKUs · 18 un. · 📦 1,74 m³ + ? · 💰 R$ 3.125 + ? — GOOD: 1 SKU · 2 un. · 📦 0,2 m³ · 💰 R$ 100', 'o galpão todo, de cada empresa');
assert.strictEqual(INV.resumoEmpresas(INV.indexar(semCusto), { id: 'girassol', nome: 'Girassol' }, null), 'Girassol: 4 SKUs · 18 un. · 📦 1,74 m³ + ?', 'quem não é admin: só o volume');
assert.strictEqual(INV.resumoEmpresas(INV.indexar([produtos[0], { sku: 'V', total: 1, locais: [loc('A-02-01-01', 1)], kg: 1 }]), { id: 'girassol', nome: 'Girassol' }, null), 'Girassol: 2 SKUs · 11 un.', 'um produto sem o dado: a empresa não diz volume nem valor');

/* ═══ C — o volume do que está na posição: a caixa master pela 📏 dela ═══ */
const VP = CAT.volumeNaPosicao, M40 = { l: 40, a: 30, p: 30 };   /* (0,036 m³) */
assert.deepStrictEqual([VP({ qtd: 10 }, 0.024), VP({ qtd: 10 }, null), VP({ qtd: 10 }, 0)], [{ m3: 0.24, falta: false }, { m3: 0, falta: true }, { m3: 0, falta: true }], 'solto: quantas × a peça; sem a peça, falta');
assert.deepStrictEqual(VP({ qtd: 375, master: true, por_caixa: 25, medida: M40 }, null), { m3: 0.54, falta: false }, 'a caixa master: 15 caixas × 40 × 30 × 30 cm — sem precisar da peça');
assert.deepStrictEqual([VP({ qtd: 380, master: true, por_caixa: 25, medida: M40 }, 0.001), VP({ qtd: 380, master: true, por_caixa: 25, medida: M40 }, null)], [{ m3: 0.545, falta: false }, { m3: 0.54, falta: true }], 'as 15 cheias pela 📏; as 5 de fora, pela peça (sem ela: falta)');
assert.deepStrictEqual([VP({ qtd: 10, master: true, por_caixa: 5 }, 0.024), VP({ qtd: 10, master: true, medida: M40 }, 0.024), VP({ qtd: 10, master: true, por_caixa: 5, medida: { l: 500, a: 500, p: 500 } }, 0.024), VP({ qtd: 10, master: false, por_caixa: 5, medida: M40 }, 0.024)],
  [{ m3: 0.24, falta: false }, { m3: 0.24, falta: false }, { m3: 0.24, falta: false }, { m3: 0.24, falta: false }], 'sem a 📏, sem as peças por caixa, a 📏 errada (125 m³) ou não é caixa master: pela peça');
assert.deepStrictEqual(VP({ qtd: 30, master: true, caixas: [{ pecas: 12, medida: { l: 50, a: 40, p: 30 } }, { pecas: 12, medida: null }, { pecas: 6, medida: { l: 20, a: 20, p: 20 } }] }, 0.002), { m3: 0.092, falta: false }, 'as caixas com código: cada uma pela 📏 dela (0,06 + 0,008); a sem 📏, pelas peças (12 × 0,002)');
assert.deepStrictEqual([VP({ qtd: 20, caixas: [{ pecas: 12, medida: M40 }] }, 0.001), VP({ qtd: 20, caixas: [{ pecas: 12, medida: M40 }] }, null), VP({ qtd: 20, caixas: [{ pecas: null, medida: M40 }] }, 0.001), VP({ qtd: 20, caixas: [{ pecas: null, medida: null }] }, 0.001)],
  [{ m3: 0.044, falta: false }, { m3: 0.036, falta: true }, { m3: 0.036, falta: false }, { m3: 0, falta: true }], 'as 8 de fora das caixas, pela peça; a caixa sem as peças: o resto não se sabe; sem 📏 e sem as peças: falta');
/* lib/galpao-estoque › resumo(…, { caixas: true }): a caixa de cada lugar (as com código, com as peças e a 📏 de cada uma) */
{ const arq = path.join(tmp, 'estoque', 'galpao-estoque.json'); fs.mkdirSync(path.dirname(arq), { recursive: true });
  const e = GE.criar({ arquivo: arq });
  assert.ok(e.definir({ endereco: 'A-02-01-01', sku: 'KP30', qtd: 375, quem: 'Adriano', produto: { id: '7', nome: 'Kit' }, master: true, por_caixa: 25, medida: M40 }).ok);
  assert.ok(e.definir({ endereco: 'A-02-02-01', sku: 'SOLTO', qtd: 4, quem: 'Adriano', produto: { id: '8', nome: 'Solto' } }).ok);
  assert.ok(e.definir({ endereco: 'A-02-03-01', sku: 'COD', qtd: 30, quem: 'Adriano', produto: { id: '9', nome: 'Com código' } }).ok);
  const d = JSON.parse(fs.readFileSync(arq, 'utf8'));   /* (as 📦 caixas com código, como o cadastro delas deixa) */
  Object.assign(d.itens['A-02-03-01'].COD, { master: true, lpn: ['CXM-000001', 'CXM-000002'] });
  d.lpn = { 'CXM-000001': { sku: 'COD', pecas: 12, medida: { l: 50, a: 40, p: 30 } }, 'CXM-000002': { sku: 'COD', pecas: 18 } };
  fs.writeFileSync(arq, JSON.stringify(d));
  const lugar = (rr, sku) => rr.produtos.find((x) => x.sku === sku).locais[0];
  const com = e.resumo(undefined, { caixas: true }), sem = e.resumo();
  assert.deepStrictEqual([lugar(com, 'KP30').master, lugar(com, 'KP30').por_caixa, lugar(com, 'KP30').medida, 'master' in lugar(com, 'SOLTO'), lugar(com, 'COD').caixas],
    [true, 25, M40, false, [{ pecas: 12, medida: { l: 50, a: 40, p: 30 } }, { pecas: 18, medida: null }]], 'com { caixas: true }: a caixa master e as com código (as peças e a 📏 de cada uma)');
  assert.ok(['KP30', 'SOLTO', 'COD'].every((k) => Object.keys(lugar(sem, k)).join(',') === 'endereco,qtd,contado_em,contado_por'), 'sem: como sempre foi');
  assert.deepStrictEqual([VP(lugar(com, 'KP30'), null), VP(lugar(com, 'COD'), 0.001)], [{ m3: 0.54, falta: false }, { m3: 0.078, falta: false }], 'o volume dos lugares de verdade'); }
/* o mapa: o índice leva o volume do lugar; a soma usa ele (o que falta conta como "sem medida") */
{ const pr = [
    { sku: 'KP30', total: 375, m3: null, custo: 10, locais: [{ endereco: 'A-02-01-01', qtd: 375, volume: { m3: 0.54, falta: false } }] },
    { sku: 'MEIO', total: 380, m3: null, custo: 10, locais: [{ endereco: 'A-02-01-01', qtd: 380, volume: { m3: 0.54, falta: true } }] },
    { sku: 'SOLTO', total: 4, m3: 0.024, custo: 1, locais: [{ endereco: 'A-02-01-02', qtd: 4, volume: { m3: 0.096, falta: false } }] }];
  const ixv = INV.indexar(pr);
  assert.deepStrictEqual(ixv.porEnd['A-02-01-01'].map((x) => x.volume), [{ m3: 0.54, falta: false }, { m3: 0.54, falta: true }], 'o índice leva o volume do lugar');
  const sv = INV.somarTabela(ixv, ['A-02-01-01', 'A-02-01-02']);
  assert.deepStrictEqual([Math.round(sv.m3 * 1e6) / 1e6, sv.semMedida, sv.semDadoM, INV.volTexto(sv, true)], [1.176, 1, 0, '1,18 m³ + 1 produto sem medida'], 'a soma: o volume de cada lugar (não quantas × a peça); o que falta, "sem medida"');
  assert.strictEqual(INV.somarTabela(INV.indexar([pr[0]]), ['A-02-01-01']).m3, 0.54, 'a caixa master medida, sem a peça na tabela: o volume se sabe');
  /* (Codex #1272) o 📊 de cada empresa também: o volume de cada lugar (fora a área de defeito), não quantas × a peça */
  const comDef = pr.concat([{ sku: 'DEF', total: 12, m3: 0.005, custo: 1, locais: [{ endereco: 'A-02-02-01', qtd: 10, defeito: true, volume: { m3: 5, falta: false } }, { endereco: 'A-02-02-02', qtd: 2, volume: { m3: 0.01, falta: false } }] }]);
  assert.strictEqual(INV.resumoEmpresas(INV.indexar(comDef), { id: 'girassol', nome: 'Girassol' }, null).replace(/ /g, ' '), 'Girassol: 4 SKUs · 761 un. · 📦 1,19 m³ + ? · 💰 R$ 7.556',
    'o 📊: a caixa master pela 📏 (0,54 sem a peça na tabela), o que falta "+ ?", a área de defeito fora');
  assert.strictEqual(INV.resumoEmpresas(INV.indexar([pr[0]]), { id: 'girassol', nome: 'Girassol' }, null).replace(/ /g, ' '), 'Girassol: 1 SKU · 375 un. · 📦 0,54 m³ · 💰 R$ 3.750', 'o produto só em caixa master medida: o 📊 diz o volume (não "sem medida")'); }

console.log('ok — o volume e o valor no 🗺️ Mapa: o volume de uma peça na unidade do Bling (a medida errada fica sem); o custo (o 0 é sem); o índice; a soma; os textos (nunca "0", nada quando não se sabe — a tabela que não leu, o custo de quem não é admin); o prédio, cada posição e o 📊 de cada empresa; o volume do que está na posição (a caixa master pela 📏 dela, o solto pela peça)');
