'use strict';
/* 12/12 — O VOLUME E O VALOR NO 🗺️ MAPA (o dono: "Faz tudo" — o volume ocupado, pelas medidas da tabela do Bling; quanto vale o que
   está parado, pelo preço de custo, só pro admin). Prova, com as peças de produção:
     A  lib/galpao-catalogo › porId: o volume de uma peça na unidade do Bling (Centímetro, Metros, Milímetro), a medida zerada, a que
        falta, a unidade que não conheço e a peça maior que um palete (a medida errada) — sem medida, nunca um número inventado; o
        custo (o 0,00 é sem custo; o número do .xls); feito uma vez por versão do arquivo;
     B  lib/checkout/painel/inventario-galpao: o índice leva o volume e o custo de uma peça (sem o campo, não se sabe); somarTabela;
        os textos (m³ com casas, nunca "0 m³"; R$; "sem medida", "sem custo", "+ ?" e "+ 2 produtos sem…"; NADA quando não se sabe —
        a tabela que não leu, o custo de quem não é admin); o prédio de frente (o resumo e cada posição) e o 📊 de cada empresa;
     B2 (13/12, o dono: "adicionar tb em cada predio o volume total e o custo das mercadorias nele de tro de cada quadrinho.
        Lembrando, custo só o admin consegue ver!" e "coloca embaixo um somatório total de tudo q está selecionado de prédios,
        volume, unidades skus, custo etc") A RUA: cada quadrinho com o 📦 volume e o 💰 custo do prédio (curtos, como o peso; por
        extenso no título), cada pedaço num <span> com o número junto da unidade dele (o espaço que não quebra — aqui `~`); a
        tela põe os pedaços lado a lado ou um embaixo do outro; e o TOTAL embaixo dos quadrinhos, com mais de um prédio — os SKUs diferentes
        (o mesmo produto em dois prédios conta uma vez), as unidades, o peso, o volume e o custo de tudo, com a posição que saiu
        da planta; quem não é admin (o custo não vem) fica sem o 💰 no quadrinho, no título e no total;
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
const MED = { l: 20, a: 30, p: 40 };   /* (16/12: e a medida da embalagem de uma peça em cm, pela unidade — a de paletizar o produto sem caixa mãe) */
assert.deepStrictEqual(r.porId, {
  1: { m3: 0.024, custo: 12.5, medida: MED }, 2: { m3: 0.024, custo: null, medida: MED }, 3: { m3: 0.024, custo: null, medida: MED }, 4: { m3: null, custo: 1234.56 },
  5: { m3: null, custo: 7 }, 6: { m3: null, custo: 7 }, 7: { m3: null, custo: 7 }, 8: { m3: 0.024, custo: 99.9, medida: MED }, 9: { m3: null, custo: null } },
  'cm, m e mm dão o mesmo volume e a mesma medida em cm; a medida zerada ou negativa, sem a unidade, a unidade que não conheço e a peça maior que um palete (20 × 32 × 36 "Metros"): sem medida (nem o volume, nem a medida); o custo 0,00 e o vazio: sem custo');
/* 16/12 — a medida de uma peça pelo código ou pelo ID (lib/galpao-catalogo › medidaDaPeca) */
assert.deepStrictEqual([CAT.medidaDaPeca(tmp, { codigo: 'MM' }), CAT.medidaDaPeca(tmp, { id: 1 }), CAT.medidaDaPeca(tmp, { id: '8' })], [MED, MED, MED]);
assert.notStrictEqual(CAT.medidaDaPeca(tmp, { id: 1 }), r.porId[1].medida, 'uma cópia (quem usa não mexe na guardada)');
for (const sem of [{ codigo: 'ZERO' }, { codigo: 'ERRADO' }, { codigo: 'NAO-EXISTE' }, { codigo: 'mm' }, { id: '99' }, {}, null]) assert.strictEqual(CAT.medidaDaPeca(tmp, sem), null, JSON.stringify(sem));
assert.strictEqual(CAT.medidaDaPeca(path.join(tmp, 'nada'), { codigo: 'MM' }), null, 'sem tabela: null');
assert.strictEqual(CAT.porId(tmp).porId, r.porId, 'feito uma vez por versão do arquivo');
CAT.importar(tmp, [CAB, ['1', 'CM', '10,00', '30,00', '40,00', 'Centímetro', '12,5']], { quando: Date.now() });
assert.strictEqual(CAT.porId(tmp).porId[1].m3, 0.012, 'o arquivo mudou: faz de novo');
assert.deepStrictEqual(CAT.medidaDaPeca(tmp, { codigo: 'CM' }), { l: 10, a: 30, p: 40 }, 'a medida também');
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
/* ═══ B2 — a RUA: o volume e o custo em cada quadrinho, e o total embaixo ═══ */
{ const A03 = { codigo: 'A-03', tipo: 'porta-palete', niveis: 2, aptos: 1 }, A04 = { codigo: 'A-04', tipo: 'porta-palete', niveis: 1, aptos: 1 };
  /* o A (o mesmo produto) também no A-03 — uma parte numa posição que SAIU da planta (o nível 05) —, e o E só lá; o A-04 vazio */
  const naRua = produtos.map((p) => (p.sku === 'A' ? Object.assign({}, p, { total: 14, locais: p.locais.concat([loc('A-03-01-01', 3), loc('A-03-05-01', 1)]) }) : p))
    .concat([{ sku: 'E', total: 2, locais: [loc('A-03-02-01', 2)], kg: 4, m3: 0.1, custo: 20 }]);
  const N = (s) => s.replace(/~/g, '\u00a0');   /* (o espaço que não quebra, escrito `~` pra dar pra ler) */
  const quadrinho = (html, cod) => { const i = html.indexOf('data-predio="' + cod + '"'); return html.slice(html.lastIndexOf('<button', i), html.indexOf('</button>', i) + 9); };
  const total = (html) => { const i = html.indexOf('<div class="pp-resumo" id="ruaTotal">'); return i < 0 ? null : html.slice(i + 37, html.indexOf('</div>', i)); };
  let rua = INV.vistaGrupo('Rua A', [A02, A03, A04], INV.indexar(naRua), {});
  assert.strictEqual(quadrinho(rua, 'A-02'), '<button type="button" class="rk-pos tem" data-acao="abrir-predio" data-predio="A-02" title="A-02 · ⚖️ 28 kg · 📦 1,74 m³ + 2 produtos sem medida · 💰 R$ 3.125 + 2 produtos sem custo"><b>A-02</b><small>' +
    N('<span>4~SKUs~· 18~un.</span><span>⚖️~28~kg</span><span>📦~1,74~m³ +~?</span><span>💰~R$~3.125 +~?</span></small></button>'), 'o quadrinho: o volume e o custo do prédio, curtos — e por extenso no título');
  assert.strictEqual(quadrinho(rua, 'A-03'), '<button type="button" class="rk-pos tem" data-acao="abrir-predio" data-predio="A-03" title="A-03 · ⚖️ 12 kg · 📦 0,3 m³ · 💰 R$ 90,00"><b>A-03</b><small>' +
    N('<span>2~SKUs~· 6~un.</span><span>⚖️~12~kg</span><span>📦~0,3~m³</span><span>💰~R$~90,00</span></small></button>'), 'com a posição que saiu da planta (o nível 05): 4 do A + 2 do E');
  assert.strictEqual(quadrinho(rua, 'A-04'), '<button type="button" class="rk-pos" data-acao="abrir-predio" data-predio="A-04"><b>A-04</b><small>vazio</small></button>', 'o prédio vazio: sem volume, sem custo, sem título');
  assert.strictEqual(total(rua), '<b>Total</b> — 3 prédios (2 com estoque) · 5 SKUs · 24 un. · ⚖️ 40 kg · 📦 2,04 m³ + 2 produtos sem medida · 💰 R$ 3.215 + 2 produtos sem custo',
    'o total da rua: o A está em dois prédios e conta UMA vez (5 SKUs, não 4 + 2); 18 + 6 un.; 28 + 12 kg; 1,74 + 0,296 m³; R$ 3.125 + 90');
  assert.ok(rua.indexOf('id="ruaTotal"') > rua.lastIndexOf('</button>') && rua.endsWith('</div>'), 'o total vem EMBAIXO dos quadrinhos');
  /* quem não é admin: o custo não vem do servidor — nada de 💰 no quadrinho, no título nem no total (o volume, sim) */
  rua = INV.vistaGrupo('Rua A', [A02, A03, A04], INV.indexar(naRua.map((p) => { const q = Object.assign({}, p); delete q.custo; return q; })), {});
  assert.ok(!/💰|R\$/.test(rua), 'o funcionário não vê custo em lugar nenhum da rua');
  assert.ok(quadrinho(rua, 'A-02').includes(N('title="A-02 · ⚖️ 28 kg · 📦 1,74 m³ + 2 produtos sem medida"><b>A-02</b><small><span>4~SKUs~· 18~un.</span><span>⚖️~28~kg</span><span>📦~1,74~m³ +~?</span></small>')));
  assert.strictEqual(total(rua), '<b>Total</b> — 3 prédios (2 com estoque) · 5 SKUs · 24 un. · ⚖️ 40 kg · 📦 2,04 m³ + 2 produtos sem medida');
  /* um produto sem o custo no meio (o da vizinha, que a borda tirou): o custo dali NÃO SE SABE — não aparece um valor a menos */
  rua = INV.vistaGrupo('Rua A', [A02, A03], INV.indexar(naRua.map((p) => { if (p.sku !== 'E') return p; const q = Object.assign({}, p); delete q.custo; return q; })), {});
  assert.ok(quadrinho(rua, 'A-02').includes(N('<span>💰~R$~3.125 +~?</span>')) && !/💰/.test(quadrinho(rua, 'A-03')) && !/💰/.test(total(rua)) && /📦 2,04 m³/.test(total(rua)), 'o prédio (e o total) com um item sem o dado do custo não dizem valor');
  /* sem a tabela do Bling (nem medida nem custo): só o de sempre — e o total com o peso */
  rua = INV.vistaGrupo('Rua A', [A02, A03], INV.indexar(naRua.map((p) => ({ sku: p.sku, total: p.total, locais: p.locais, kg: p.kg }))), {});
  assert.ok(!/📦|💰/.test(rua) && quadrinho(rua, 'A-03').includes(N(' title="A-03 · ⚖️ 12 kg"><b>A-03</b><small><span>2~SKUs~· 6~un.</span><span>⚖️~12~kg</span></small>')));
  /* sem peso nenhum também (os pesos não leram): o quadrinho só com os SKUs e as unidades, sem título — e o total sem o ⚖️ */
  rua = INV.vistaGrupo('Rua A', [A02, A03], INV.indexar(naRua.map((p) => ({ sku: p.sku, total: p.total, locais: p.locais }))), {});
  assert.ok(!/⚖️|title=/.test(rua) && quadrinho(rua, 'A-03').includes(N(' data-predio="A-03"><b>A-03</b><small><span>2~SKUs~· 6~un.</span></small>')));
  assert.strictEqual(total(rua), '<b>Total</b> — 2 prédios · 5 SKUs · 24 un.');
  rua = INV.vistaGrupo('Rua A', [A02, A03], INV.indexar(naRua.map((p) => ({ sku: p.sku, total: p.total, locais: p.locais, kg: p.kg }))), {});
  assert.strictEqual(total(rua), '<b>Total</b> — 2 prédios · 5 SKUs · 24 un. · ⚖️ 40 kg', 'todos com estoque: não diz "(N com estoque)"');
  /* um prédio só: o quadrinho já é o total — sem a linha; sem o índice (não carregou): sem total (não se sabe); tudo vazio: diz */
  assert.strictEqual(total(INV.vistaGrupo('A-02', [A02], INV.indexar(naRua), {})), null, 'um prédio só: sem a linha do total');
  assert.strictEqual(total(INV.vistaGrupo('Rua A', [A02, A03], null, { aviso: 'carregando…' })), null, 'sem o índice: sem total');
  assert.strictEqual(total(INV.vistaGrupo('Rua A', [A04, { codigo: 'A-06', tipo: 'porta-palete', niveis: 1, aptos: 1 }], INV.indexar(naRua), {})), '<b>Total</b> — 2 prédios (0 com estoque) · nada contado ainda');
  /* os números grandes do total com o ponto do milhar; e o peso por extenso (quantos produtos sem peso) */
  rua = INV.vistaGrupo('Rua A', [A02, A03], INV.indexar([{ sku: 'G1', total: 1500, locais: [loc('A-02-01-01', 1500)], kg: 2 }, { sku: 'G2', total: 3, locais: [loc('A-03-01-01', 3)], kg: 0 }]), {});
  assert.strictEqual(total(rua).replace(/\u00a0/g, ' '), '<b>Total</b> — 2 prédios · 2 SKUs · 1.503 un. · ⚖️ 3.000 kg + 1 produto sem peso');
  assert.ok(quadrinho(rua, 'A-03').includes(N(' title="A-03 · ⚖️ sem peso"><b>A-03</b><small><span>1~SKU~· 3~un.</span><span>⚖️~sem~peso</span></small>')));
  /* o peso CURTO no quadrinho (como o volume e o custo) e por extenso no título; o que tem de mais de mil unidades segue junto */
  rua = INV.vistaGrupo('Rua A', [A02, A04], INV.indexar([{ sku: 'G1', total: 1500, locais: [loc('A-02-01-01', 1500)], kg: 2 }, { sku: 'G2', total: 3, locais: [loc('A-02-01-02', 3)], kg: 0 }, { sku: 'G"<', total: 1, locais: [loc('A-02-02-01', 1)], kg: 0 }]), {});
  assert.ok(quadrinho(rua, 'A-02').includes(N(' title="A-02 · ⚖️ 3.000 kg + 2 produtos sem peso"><b>A-02</b><small><span>3~SKUs~· 1504~un.</span><span>⚖️~3.000~kg +~?</span></small>')), quadrinho(rua, 'A-02'));
  /* nenhum espaço comum sobra DENTRO de um pedaço, fora o de depois do "·" e o de antes do "+ ?" (onde ele pode quebrar) */
  { const pedacos = quadrinho(INV.vistaGrupo('Rua A', [A02, A03, A04], INV.indexar(naRua), {}), 'A-02').match(/<span>[^<]*<\/span>/g).map((x) => x.slice(6, -7));
    assert.deepStrictEqual(pedacos.map((x) => x.split(' ').length - 1), [1, 0, 1, 1], JSON.stringify(pedacos)); }
  /* a tela: os pedaços do quadrinho em linha, quebrando INTEIROS (um embaixo do outro quando não cabem), no meio — o CSS do <small> */
  const regra = /\.rk-pos small\{([^}]*)\}/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'localizacao.html'), 'utf8'));
  assert.ok(regra && /(^|;)display:flex(;|$)/.test(regra[1]) && /(^|;)flex-wrap:wrap(;|$)/.test(regra[1]) && /(^|;)justify-content:center(;|$)/.test(regra[1]) && /(^|;)gap:0 8px(;|$)/.test(regra[1]), 'o CSS dos pedaços do quadrinho: ' + (regra && regra[1]));
}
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
/* (24/12, 6g4e — D22) com peças soltas junto das caixas: 3 caixas de 10 pela 📏 + 12 soltas pela peça (não 4 caixas + 2) */
assert.deepStrictEqual([VP({ qtd: 42, master: true, por_caixa: 10, soltas: 12, medida: M40 }, 0.001), VP({ qtd: 42, master: true, por_caixa: 10, medida: M40 }, 0.001)], [{ m3: 0.12, falta: false }, { m3: 0.146, falta: false }]);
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

console.log('ok — o volume e o valor no 🗺️ Mapa: o volume de uma peça na unidade do Bling (a medida errada fica sem); o custo (o 0 é sem); o índice; a soma; os textos (nunca "0", nada quando não se sabe — a tabela que não leu, o custo de quem não é admin); o prédio, cada posição e o 📊 de cada empresa; a rua (cada quadrinho com o volume e o custo, e o total embaixo — o custo só de quem recebe); o volume do que está na posição (a caixa master pela 📏 dela, o solto pela peça)');
