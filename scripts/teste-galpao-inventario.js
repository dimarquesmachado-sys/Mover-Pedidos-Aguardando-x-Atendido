'use strict';
/* 01/12 — O INVENTÁRIO NA 📍 LOCALIZAÇÃO. O dono: "o funcionário vai abrir a planta de endereço, vai clicar no A-02, e
   consegue ver os níveis, os apartamentos ou tudo… não deixando as outras opções também (bipagem, listagem, mapa)" e
   "bipar ou digitar um SKU, ver quantas tem no estoque total, quantas em cada localização… acender no mapa, ficar
   amarelo… e manejar um de-para desse produto, com aquelas quantidades ou outra, e escolher um lugar X que ele possa
   escolher ou bipar".
     A  as peças puras (lib/checkout/painel/inventario-galpao.js): índice, o prédio de frente, listas, escolher, ler
     B  a TELA de verdade (o script que a rota entrega, com o mapa e o inventário injetados) numa caixa com DOM de mentira:
        o submenu, a planta marcada, tocar no prédio/nível, digitar prédio/rua, o produto aceso com a planta descendo pro
        resultado, o De → Para (bipando ou escolhendo), o escolher, o todo o estoque, lembrar o modo, resposta atrasada */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const INV = require('../lib/checkout/painel/inventario-galpao');
const P = require('../lib/galpao-planta');

/* ═══ A ═══ */
const PRODUTOS = [
  { sku: 'LIXA-80', nome: 'Lixa 80', ean: '789001', img: null, total: 14, locais: [{ endereco: 'A-02-03-01', qtd: 10, contado_em: '2026-12-01T10:00:00Z', contado_por: 'joao' }, { endereco: 'A-03-01-02', qtd: 4 }] },
  { sku: 'DISCO-115', nome: 'Disco de corte 115mm inox', ean: null, total: 11, locais: [{ endereco: 'A-02-01-02', qtd: 7 }, { endereco: 'G-03-02-01', qtd: 3 }, { endereco: 'A-02-05-02', qtd: 1 }] },
  { sku: 'ARRUELA', nome: 'Arruela <b>', total: 2, locais: [{ endereco: 'A-02-03-01', qtd: 2 }, { endereco: 'A-02-04-01', qtd: 0 }] },
];
const ix = INV.indexar(PRODUTOS);
assert.deepStrictEqual([INV.predioDe('A-02-03-01'), INV.predioDe('AB-12-01-09'), INV.predioDe('A-02'), INV.predioDe(null)], ['A-02', 'AB-12', null, null]);
assert.deepStrictEqual(ix.porEnd['A-02-03-01'].map((x) => x.sku + '=' + x.qtd), ['ARRUELA=2', 'LIXA-80=10'], 'na posição, por nome');
assert.strictEqual(ix.porEnd['A-02-04-01'], undefined, 'quantidade 0 não é lugar');
assert.deepStrictEqual(ix.porPredio, { 'A-02': { skus: 3, unidades: 20, posicoes: 3 }, 'A-03': { skus: 1, unidades: 4, posicoes: 1 }, 'G-03': { skus: 1, unidades: 3, posicoes: 1 } });
assert.deepStrictEqual(ix.produtos.map((p) => p.sku), ['ARRUELA', 'DISCO-115', 'LIXA-80'], 'todo o estoque por nome');
assert.deepStrictEqual(INV.indexar(null), { produtos: [], porEnd: {}, porPredio: {} });
const A02 = P.predio('A-02'), G03 = P.predio('G-03');
assert.deepStrictEqual(INV.posicoesDe(G03), ['G-03-01-01', 'G-03-02-01', 'G-03-03-01', 'G-03-04-01', 'G-03-05-01']);
assert.deepStrictEqual(INV.somar(ix, INV.posicoesDe(A02)), { skus: 3, unidades: 20, posicoes: 3, kg: 0, semPeso: 0, semDado: 4 }, 'o mesmo SKU em duas posições do prédio conta uma vez (12/12: e o peso — aqui sem o dado, scripts/teste-galpao-peso-mapa.js)');
/* ═══ o PRÉDIO DE FRENTE, DESENHADO COMO A ESTRUTURA (01/12 — o dono: "tá meio feinha o layout […] será que dava pra fazer
   tipo a imagem gráfica, desenho de um porta-palete mesmo", e aprovando o modelo: "ao invés de viga cinza, faz viga
   laranja […] moldura amareladinha quando seleciona um apartamento […] se for prédio de 1 apartamento só, aí só ajustar
   […] a estante […] as caixas mais ajustadas próximas das colunas") ═══ */
const vaos = (x) => [...x.matchAll(/<button type="button" class="(pp-pos[^"]*)" data-acao="abrir" data-end="([^"]+)" title="([^"]+)" aria-label="([^"]+)">(.*?)<\/button>/g)].map((m) => ({ classe: m[1], end: m[2], title: m[3], rotulo: m[4], dentro: m[5] }));
const vigas = (x) => [...x.matchAll(/<div class="pp-viga">(.*?)<\/div>/g)].map((m) => [...m[1].matchAll(/<span class="pp-etqs">(.*?)<\/span>/g)].map((e) => [...e[1].matchAll(/<button type="button" class="(etq[^"]*)" data-acao="abrir" data-end="([^"]+)">([^<]+)<\/button>/g)].map((b) => { assert.strictEqual(b[3].slice(2), b[2], 'a etiqueta mostra o endereço que ela abre'); return (b[1] === 'etq aberta' ? '*' : '') + b[3]; })));
let h = INV.vistaPredio(A02, ix, {});
/* NÍVEL 06 em cima … NÍVEL 01 embaixo, por extenso ("N01 tá estranho, escreve NÍVEL 01"); o título do card no alto */
assert.deepStrictEqual([...h.matchAll(/<button type="button" class="rk-nivel" data-acao="nivel" data-nivel="(\d+)" aria-pressed="false">([^<]+)</g)].map((m) => m[1] + '=' + m[2]), ['6=NÍVEL 06', '5=NÍVEL 05', '4=NÍVEL 04', '3=NÍVEL 03', '2=NÍVEL 02', '1=NÍVEL 01'], 'o nível de cima em cima, por extenso');
/* 02/12 (2) — 1ª linha: o título e o código (as setas entram aqui quando há vizinhos); 2ª: o botão de ver TODOS os produtos; a descrição desce pra baixo do desenho.
   02/12 (3) — com o prédio inteiro à vista, sem o "Prédio inteiro" (o dono: "nem botão é… insignificante pra estar ali") */
assert.ok(h.indexOf('<div class="pp-topo"><span class="carta-tit">🏢 Prédio — visto de frente</span><span class="cod">A-02</span></div><div class="pp-botoes"><button type="button" class="pp-ver" data-acao="lista" aria-expanded="false">▸ Ver TODOS os produtos do prédio<small>3 SKUs · 20 un.</small></button></div><div class="pp-duas palete" style="--aptos:2"><div class="pp-lado"><div class="pp">') === 0, h.slice(0, 400));
assert.ok(h.includes('<div class="pp-chao">chão</div></div></div><div class="pp-resumo">porta-palete · 6 níveis × 2 apartamentos · 3 SKUs · 20 un.</div><div class="legenda">') && !/class="tipo"|rk-acoes|toque num nível/.test(h), 'a descrição do prédio embaixo do desenho; a dica saiu do card');
assert.ok(!/>N0\d</.test(h) && !/apto \d/.test(h), 'nada de N01 nem de "apto 01"');
/* o nome de cada apartamento em cima do vão dele, com o lado ("apartamento 01 (esquerda), e apartamento 02 (direita)") */
assert.strictEqual((h.match(/<div class="pp-linha"><span class="pp-n-vazio"><\/span><div class="pp-aptos"><span>apartamento 01 \(esquerda\)<\/span><span>apartamento 02 \(direita\)<\/span><\/div><\/div><div class="pp-estrutura">/g) || []).length, 1);
/* um VÃO por posição: de cima pra baixo, o apartamento 01 à esquerda; o rótulo (pra quem não vê o desenho) diz o endereço
   inteiro, o apartamento e o que tem */
let v = vaos(h);
assert.deepStrictEqual([v.length, v.slice(0, 4).map((x) => x.end), v.every((x) => x.title === x.end)], [12, ['A-02-06-01', 'A-02-06-02', 'A-02-05-01', 'A-02-05-02'], true]);
assert.deepStrictEqual(v.filter((x) => /-0[16]-/.test(x.end)).map((x) => x.rotulo), ['A-02-06-01 · apartamento 01 (esquerda) · vazio', 'A-02-06-02 · apartamento 02 (direita) · vazio', 'A-02-01-01 · apartamento 01 (esquerda) · vazio', 'A-02-01-02 · apartamento 02 (direita) · 1 SKU · 7 un.']);
/* onde tem coisa contada: o resumo e as caixas em cima do palete; onde não tem: o vão tracejado "vazio" */
assert.deepStrictEqual(v.filter((x) => x.classe !== 'pp-pos').map((x) => x.classe + ' ' + x.end), ['pp-pos tem A-02-05-02', 'pp-pos tem A-02-03-01', 'pp-pos tem A-02-01-02']);
/* (12/12, o dono: "faz caber a informação de SKUs e unidades") o resumo em dois pedaços — no vão estreito, as unidades descem pra 2ª linha */
const CH = (sk, u) => '<span class="pp-sel"><span class="chip"><span>' + sk + '</span><span>' + u + '</span></span></span>';
const CX = (linhas) => '<span class="cx">' + linhas.map((q) => '<span class="cx-l">' + '<i></i>'.repeat(q) + '</span>').join('') + '</span><span class="plt"></span>';
assert.deepStrictEqual(v.filter((x) => x.classe === 'pp-pos tem').map((x) => x.dentro), [CH('1 SKU', '1 un.') + CX([1]), CH('2 SKUs', '12 un.') + CX([2, 2]), CH('1 SKU', '7 un.') + CX([1, 2])]);
assert.ok(v.filter((x) => x.classe === 'pp-pos').every((x) => x.dentro === '<span class="vz">vazio</span>'));
/* as VIGAS com a etiqueta de cada posição, como no galpão: uma embaixo de cada nível do 02 pra cima; na 1ª viga (a do
   nível 02) a ▼ do chão e a ▲ do 02, lado a lado, em cada apartamento. Cada posição tem a etiqueta dela, uma vez só */
let vg = vigas(h);
assert.deepStrictEqual(vg.map((x) => x.map((e) => e.join(' ')).join(' | ')), ['▲ A-02-06-01 | ▲ A-02-06-02', '▲ A-02-05-01 | ▲ A-02-05-02', '▲ A-02-04-01 | ▲ A-02-04-02', '▲ A-02-03-01 | ▲ A-02-03-02', '▼ A-02-01-01 ▲ A-02-02-01 | ▼ A-02-01-02 ▲ A-02-02-02']);
assert.deepStrictEqual(vg.flat(2).map((e) => e.slice(2)).sort(), INV.posicoesDe(A02).slice().sort(), 'cada posição, uma etiqueta');
/* a ordem do desenho: nível, a viga dele, o próximo nível…; o chão fecha */
assert.deepStrictEqual([...h.matchAll(/data-nivel="(\d)"|class="(pp-viga|pp-chao)"/g)].map((m) => m[1] || m[2]).join(' '), '6 pp-viga 5 pp-viga 4 pp-viga 3 pp-viga 2 pp-viga 1 pp-chao');
assert.ok(h.includes('</div><div class="pp-linha"><span class="pp-n-vazio"></span><div class="pp-chao">chão</div></div></div><div class="pp-resumo">porta-palete · 6 níveis × 2 apartamentos · 3 SKUs · 20 un.</div><div class="legenda"><i class="l-tem"></i>tem coisa contada<i class="l-vz"></i>vazio<i class="l-ab"></i>posição aberta</div></div><div class="pp-lista">'));
/* A LISTA RECOLHIDA ("ao invés de já listar tudo que tem no prédio, faz um botão pra expandir […] assim fica menos coisa
   aparecendo"): fechada, só o botão com o resumo; aberta, o título e cada posição no SEU quadro, com o Abrir em destaque */
/* 02/12 — o botão de ver/esconder fica no ALTO do card (.pp-topo: "1 linha com tudo"); recolhida, o lado da lista fica vazio */
assert.ok(h.endsWith('<div class="pp-lista"></div></div>') && (h.match(/class="pp-ver"/g) || []).length === 1 && h.indexOf('class="pp-ver"') < h.indexOf('class="pp-duas'), h.slice(-260));
assert.ok(!h.includes('pp-inteiro') && !/Tudo no prédio|rk-pos-lista|Arruela/.test(h), 'recolhida: nada da lista na tela');
h = INV.vistaPredio(A02, ix, { lista: true });
assert.ok(h.includes('<button type="button" class="pp-ver" data-acao="lista" aria-expanded="true">▾ Esconder os produtos do prédio<small>3 SKUs · 20 un.</small></button></div><div class="pp-duas') && h.includes('<div class="pp-lista"><div class="rk-titulo">Tudo no prédio A-02</div><div class="rk-pos-lista">'));
assert.ok(h.includes('Arruela &lt;b&gt;') && !h.includes('<b>Arruela'), 'escapado');
assert.deepStrictEqual([...h.matchAll(/<div class="rk-pos-lista"><div class="rk-pos-cab"><b>([^<]+)<\/b><span class="quem">([^<]+)<\/span><button type="button" class="principal" data-acao="abrir" data-end="([^"]+)">Abrir \(contar \/ mover\)<\/button><\/div>/g)].map((m) => m.slice(1).join('|')),
  ['A-02-05-02|1 SKU · 1 un.|A-02-05-02', 'A-02-03-01|2 SKUs · 12 un.|A-02-03-01', 'A-02-01-02|1 SKU · 7 un.|A-02-01-02'], 'a lista de cima pra baixo, só o que tem; cada posição no seu quadro, com o Abrir em destaque');
assert.deepStrictEqual(vaos(h).map((x) => x.end + x.classe), v.map((x) => x.end + x.classe), 'abrir a lista não muda o desenho');
/* o nível em foco: o botão dele apertado, e a lista (e o resumo do botão) só dele */
h = INV.vistaPredio(A02, ix, { foco: 1, aberta: 'A-02-01-02', lista: true });
assert.ok(h.includes('data-nivel="1" aria-pressed="true"') && h.includes('<div class="pp-botoes"><button type="button" class="pp-inteiro" data-acao="predio">◂ Prédio inteiro</button><button type="button" class="pp-ver" data-acao="lista"') && h.includes('aria-expanded="true">▾ Esconder os produtos do nível 01<small>1 SKU · 7 un.</small></button></div><div class="pp-duas') && h.includes('<div class="pp-lista"><div class="rk-titulo">Nível 01 do A-02</div>'));
assert.deepStrictEqual([...h.matchAll(/rk-pos-cab"><b>([^<]+)</g)].map((m) => m[1]), ['A-02-01-02'], 'o nível em foco: só ele');
/* a posição ABERTA: a moldura amarela no vão e na etiqueta dela — e só nela */
assert.deepStrictEqual([vaos(h).filter((x) => / aberta/.test(x.classe)).map((x) => x.classe + ' ' + x.end), vigas(h).flat(2).filter((e) => e[0] === '*')], [['pp-pos tem aberta A-02-01-02'], ['*▼ A-02-01-02']]);
assert.deepStrictEqual([vaos(INV.vistaPredio(A02, ix, { aberta: 'A-02-06-01' })).filter((x) => / aberta/.test(x.classe)).map((x) => x.classe + ' ' + x.end), vigas(INV.vistaPredio(A02, ix, { aberta: 'A-02-06-01' })).flat(2).filter((e) => e[0] === '*')], [['pp-pos aberta A-02-06-01'], ['*▲ A-02-06-01']]);
h = INV.vistaPredio(A02, ix, { foco: 1 });
assert.ok(h.includes('aria-expanded="false">▸ Ver os produtos do nível 01<small>1 SKU · 7 un.</small></button></div><div class="pp-duas') && h.endsWith('<div class="pp-lista"></div></div>') && !h.includes('Nível 01 do A-02'), 'em foco e recolhida: só o botão, com o resumo do nível');
h = INV.vistaPredio(A02, ix, { foco: 2, lista: true });
assert.ok(h.includes('▾ Esconder os produtos do nível 02<small>nada contado</small></button></div><div class="pp-duas') && h.endsWith('<div class="pp-lista"><div class="rk-titulo">Nível 02 do A-02</div><div class="msg">Nada contado aqui ainda.</div></div></div>'), h.slice(-200));
/* quantas caixas no desenho: 1 · 2 a 4 · 5 a 11 · 12 ou mais (é desenho, não conta). No porta-palete, empilhadas no palete */
const SEIS = { codigo: 'X-01', tipo: 'palete', niveis: 6, aptos: 1 }, ixSeis = INV.indexar([{ sku: 'K', nome: 'K', locais: [1, 2, 4, 5, 11, 12].map((q, i) => ({ endereco: 'X-01-0' + (i + 1) + '-01', qtd: q })) }]);
assert.deepStrictEqual(vaos(INV.vistaPredio(SEIS, ixSeis, {})).reverse().map((x) => x.dentro.replace(/^<span class="pp-sel">.*?(?=<span class="cx">)/, '')), [CX([1]), CX([2]), CX([2]), CX([1, 2]), CX([1, 2]), CX([2, 2])]);
/* 02/12 — POSIÇÃO QUE SAIU DA PLANTA (o dono, no galpão: "mudamos o estoque aqui. B-04 tem q tirar o nível 7"): o B-04
   agora tem 6 níveis; o que ficou contado no nível 07 não some do card — vem o aviso, com o botão de abrir cada posição */
{ const B04 = P.predio('B-04'), ixB = INV.indexar([
    { sku: 'S1', nome: 'S1', locais: [{ endereco: 'B-04-07-02', qtd: 3 }, { endereco: 'B-04-01-01', qtd: 2 }, { endereco: 'B-02-07-01', qtd: 9 }] },
    { sku: 'S2', nome: 'S2', locais: [{ endereco: 'B-04-07-01', qtd: 4 }, { endereco: 'B-04-07-02', qtd: 1 }, { endereco: 'B-04-08-01', qtd: 0 }] }]);
  assert.strictEqual(B04.niveis, 6, 'o B-04 tem 6 níveis');
  const hb = INV.vistaPredio(B04, ixB, {});
  assert.ok(!hb.includes('NÍVEL 07') && hb.includes('NÍVEL 06'), 'o desenho para no nível 06');
  const fora = [...hb.matchAll(/<div class="pp-fora" role="alert">([^<]+)<div>(.*?)<\/div><\/div>/g)];
  assert.deepStrictEqual(fora.map((m) => [m[1], [...m[2].matchAll(/<button type="button" class="etq" data-acao="abrir" data-end="([^"]+)">([^<]+)<\/button>/g)].map((b) => b[1] + '=' + b[2])]),
    [['⚠️ Tem produto contado em posição que não existe mais neste prédio — abra e mova pro lugar certo:', ['B-04-07-01=B-04-07-01 · 4 un.', 'B-04-07-02=B-04-07-02 · 4 un.']]],
    'as duas posições do nível 07, em ordem, com o total de cada (os dois SKUs somados); a do B-02 e a de quantidade 0 não entram');
  assert.ok(hb.indexOf('class="pp-fora"') < hb.indexOf('<div class="pp-duas'), 'o aviso vem antes do desenho');
  assert.ok(!INV.vistaPredio(B04, INV.indexar([{ sku: 'S1', locais: [{ endereco: 'B-04-06-02', qtd: 3 }] }]), {}).includes('pp-fora'), 'tudo dentro da planta: sem aviso');
  assert.ok(!INV.vistaPredio(B04, null, {}).includes('pp-fora'), 'sem o índice: sem aviso (não sabe)');
  const dv = INV.vistaPredio(B04, ixB, { separado: true });
  assert.ok(dv.predio.includes('B-04-07-01 · 4 un.'), 'no card separado também');
  /* o J-02 virou 1 palete só: o que ficou no apartamento 02 também avisa */
  const hj = INV.vistaPredio(P.predio('J-02'), INV.indexar([{ sku: 'J', nome: 'J', locais: [{ endereco: 'J-02-02-02', qtd: 5 }, { endereco: 'J-02-02-01', qtd: 1 }] }]), {});
  assert.ok(hj.includes('data-end="J-02-02-02">J-02-02-02 · 5 un.</button>') && !hj.includes('data-end="J-02-02-01">J-02-02-01 ·'), 'J-02: o apartamento 02 que saiu'); }
/* PRÉDIO DE 1 APARTAMENTO: um vão só, sem a linha dos nomes; a 1ª viga com a ▼ e a ▲ */
h = INV.vistaPredio(P.predio('D-01'), INV.indexar([]), {});
assert.ok(h.includes('<div class="pp-duas palete" style="--aptos:1">') && !h.includes('pp-aptos') && !/esquerda|direita/.test(h));
assert.deepStrictEqual([vaos(h).length, vaos(h)[0].rotulo, vigas(h).map((x) => x.map((e) => e.join(' ')).join(' | '))], [5, 'D-01-05-01 · apartamento 01 · vazio', ['▲ D-01-05-01', '▲ D-01-04-01', '▲ D-01-03-01', '▼ D-01-01-01 ▲ D-01-02-01']]);
/* a ESTANTE: uma bandeja (viga) embaixo de CADA nível, o 01 também, cada uma com a etiqueta dela (sem ▼); as caixas
   enfileiradas a partir da coluna, em 4 lugares de coluna a coluna, sem palete */
h = INV.vistaPredio(G03, INV.indexar([]), { lista: true });
assert.ok(h.includes('estante · 5 níveis × 1 apartamento · nada contado ainda') && h.includes('<div class="pp-duas estante" style="--aptos:1">') && !h.includes('pp-aptos') && !/esquerda|direita|▼/.test(h), 'estante: um por nível, sem lado');
assert.deepStrictEqual([vaos(h).map((x) => x.rotulo + '|' + x.dentro)[0], vigas(h).map((x) => x.map((e) => e.join(' ')).join(' | '))], ['G-03-05-01 · apartamento 01 · vazio|<span class="vz">vazio</span>', ['▲ G-03-05-01', '▲ G-03-04-01', '▲ G-03-03-01', '▲ G-03-02-01', '▲ G-03-01-01']]);
assert.deepStrictEqual([...h.matchAll(/data-nivel="(\d)"|class="(pp-viga|pp-chao)"/g)].map((m) => m[1] || m[2]).join(' '), '5 pp-viga 4 pp-viga 3 pp-viga 2 pp-viga 1 pp-viga pp-chao');
assert.ok(h.includes('▾ Esconder os produtos do prédio<small>nada contado</small></button></div><div class="pp-duas') && h.endsWith('<div class="pp-lista"><div class="rk-titulo">Tudo no prédio G-03</div><div class="msg">Nada contado aqui ainda.</div></div></div>'));
const EST = { codigo: 'Y-01', tipo: 'estante', niveis: 6, aptos: 1 }, ixEst = INV.indexar([{ sku: 'K', nome: 'K', locais: [1, 2, 4, 5, 11, 12].map((q, i) => ({ endereco: 'Y-01-0' + (i + 1) + '-01', qtd: q })) }]);
const BJ = (n) => '<span class="cx">' + '<i></i>'.repeat(n) + '<i class="v"></i>'.repeat(4 - n) + '</span>';
assert.deepStrictEqual(vaos(INV.vistaPredio(EST, ixEst, {})).reverse().map((x) => x.dentro.replace(/^<span class="pp-sel">.*?(?=<span class="cx">)/, '')), [BJ(1), BJ(2), BJ(2), BJ(3), BJ(3), BJ(4)], 'estante: as caixas a partir da coluna da esquerda, sem palete');
/* o lado só onde dá pra afirmar: porta-palete de 2 paletes. Um palete só, estante, 3 paletes, sem o prédio (a planta não chegou): só o apartamento */
assert.deepStrictEqual([INV.nomeApto(A02, 1), INV.nomeApto(A02, 2), INV.nomeApto(P.predio('D-01'), 1), INV.nomeApto(G03, 1), INV.nomeApto({ tipo: 'palete', aptos: 3 }, 1), INV.nomeApto({ tipo: 'palete', aptos: 3 }, 3), INV.nomeApto({ tipo: 'estante', aptos: 2 }, 2), INV.nomeApto(null, 7), INV.nomeApto(A02, '2')],
  ['apartamento 01 (esquerda)', 'apartamento 02 (direita)', 'apartamento 01', 'apartamento 01', 'apartamento 01', 'apartamento 03', 'apartamento 02', 'apartamento 07', 'apartamento 02 (direita)']);
assert.deepStrictEqual([P.predio('D-01').tipo, P.predio('D-01').aptos], ['palete', 1], 'o teste precisa de um porta-palete de um palete só');
/* as setinhas do canto: pra onde a tela vai (os topos fora de ordem não atrapalham) */
assert.deepStrictEqual([INV.alvoCard([290, 890, 1390], 0, 1, 3000), INV.alvoCard([290, 890, 1390], 290, 1, 3000), INV.alvoCard([290, 890, 1390], 292, 1, 3000), INV.alvoCard([290, 890, 1390], 1390, 1, 3000), INV.alvoCard([], 50, 1, 3000)],
  [290, 890, 890, 3000, 3000], '▼: o próximo card abaixo de onde a tela está; depois do último, o fim da página');
assert.deepStrictEqual([INV.alvoCard([290, 890, 1390], 1390, -1, 3000), INV.alvoCard([290, 890, 1390], 1000, -1, 3000), INV.alvoCard([290, 890, 1390], 892, -1, 3000), INV.alvoCard([290, 890, 1390], 290, -1, 3000), INV.alvoCard([], 500, -1, 3000)],
  [890, 890, 290, 0, 0], '▲: o card de cima; antes do primeiro, o alto da página');
assert.deepStrictEqual([INV.alvoCard([1390, 290, 890], 300, 1, 3000), INV.alvoCard([1390, 290, 890], 1000, -1, 3000), INV.alvoCard([-40, 290], 100, -1, 3000), INV.alvoCard(null, 0, 1, undefined)], [890, 890, 0, 0], 'fora de ordem, topo negativo e sem nada');
h = INV.vistaGrupo('Rua A', [A02, P.predio('A-04')], ix);
assert.ok(h.indexOf('<div class="carta-tit">🛣️ Prédios da rua</div><div class="cab"><span class="cod">Rua A</span>') === 0, 'o título do card da rua');
assert.ok(h.includes('data-predio="A-02"><b>A-02</b><small><span>3\u00a0SKUs\u00a0· 20\u00a0un.</span></small>') && h.includes('data-predio="A-04"><b>A-04</b><small>vazio</small>') && /class="rk-pos tem" data-acao="abrir-predio" data-predio="A-02"/.test(h));
/* sem o índice (não chegou / não carregou): desconhecido, nunca "vazio" nem "nada contado" — Codex #1034. E não há o que
   expandir: no lugar do botão da lista vai a linha dizendo por quê (com a lista pedida ou não) */
h = INV.vistaPredio(A02, null, {});
assert.ok(!/class="vz">vazio|nada contado|Nada contado|pp-ver|class="pp-pos tem|class="chip"/i.test(h) && h.includes('6 níveis × 2 apartamentos · …</div><div class="legenda">') && (h.match(/<span class="vz">…<\/span>/g) || []).length === 12 && h.endsWith('<div class="pp-lista"><div class="msg">carregando o estoque contado…</div></div></div>'), h.slice(-300));
assert.deepStrictEqual([vaos(h)[0].rotulo, INV.vistaPredio(A02, null, { lista: true, foco: 3 }).slice(-90)], ['A-02-06-01 · apartamento 01 (esquerda) · …', h.slice(-90)]);
h = INV.vistaPredio(A02, null, { aviso: 'não carregou <x>' });
assert.ok(h.includes('<div class="msg">não carregou &lt;x&gt;</div>'), 'o aviso, escapado');
h = INV.vistaGrupo('Rua A', [A02, P.predio('A-04')], null, { aviso: 'carregando o estoque contado…' });
assert.ok(!/vazio|class="rk-pos tem"/.test(h) && (h.match(/<small>…<\/small>/g) || []).length === 2 && h.includes('<div class="msg">carregando o estoque contado…</div>'));
/* todo o estoque: cada palavra tem que aparecer; teto */
let t = INV.tudoHtml(ix, 'disco 115');
assert.deepStrictEqual([t.total, t.mostrados, [...t.html.matchAll(/data-end="([^"]+)"/g)].map((m) => m[1])], [1, 1, ['A-02-01-02', 'G-03-02-01', 'A-02-05-02']]);
assert.strictEqual((INV.tudoHtml(ix, '', 2).html.match(/class="rk-item"/g) || []).length, 2, 'o teto vale no desenho');
assert.deepStrictEqual([INV.tudoHtml(ix, '').total, INV.tudoHtml(ix, '789001').total, INV.tudoHtml(ix, 'x y').total, INV.tudoHtml(ix, '', 2).mostrados], [3, 1, 0, 2]);
assert.ok(INV.tudoHtml(ix, 'zzz').html.includes('Nada contado com "zzz".') && INV.tudoHtml(null, '').html.includes('Nada contado ainda.'));
assert.ok(!/data-end="A-02-04-01"/.test(INV.tudoHtml(ix, 'arruela').html), 'lugar com 0 não aparece');
/* escolher */
const op = INV.opcoesPredios(P.ruas());
assert.deepStrictEqual([(op.match(/<optgroup/g) || []).length, (op.match(/<option value="[A-Z]/g) || []).length], [14, 137]);   /* (24/12: + a MZ, o mezanino) */   /* (22/12: + o C-00, o palete no chão antes do C-01) */   /* 02/12: a rua N (a M de antes) e o L-01 */
assert.ok(op.indexOf('value="A-01"') < op.indexOf('value="A-02"'), 'na ordem do prédio');
const pp = INV.opcoesPosicoes(A02);
assert.deepStrictEqual([(pp.match(/<option/g) || []).length, /^<option value="P">A-02 · prédio inteiro/.test(pp), pp.indexOf('value="N:1"') < pp.indexOf('value="N:2"') && pp.indexOf('value="N:2"') < pp.indexOf('value="N:6"'), pp.includes('value="A-02-06-02"')], [1 + 6 + 12, true, true, true]);
/* 01/12 — o dono: "faz começar do nível 1, e não do 5": a lista vai do nível 01 pra cima */
assert.deepStrictEqual([...pp.matchAll(/<optgroup label="Nível (\d\d)">/g)].map((m) => m[1]), ['01', '02', '03', '04', '05', '06']);
assert.ok(pp.indexOf('value="A-02-01-01"') < pp.indexOf('value="A-02-01-02"') && pp.indexOf('value="A-02-01-02"') < pp.indexOf('value="A-02-02-01"'), 'dentro do nível, o apartamento 01 primeiro');
assert.ok(INV.opcoesPosicoes(null).includes('escolha o prédio primeiro'));
/* o campo de cima: prédio e rua só se existem na planta */
assert.deepStrictEqual([INV.interpretar('a-2', P.ruas()), INV.interpretar(' G ', P.ruas()), INV.interpretar('Z-99', P.ruas()), INV.interpretar('I', P.ruas()), INV.interpretar('LIXA-80', P.ruas()), INV.interpretar('', P.ruas()), INV.interpretar('A-02', null)],
  [{ tipo: 'predio', codigo: 'A-02' }, { tipo: 'rua', rua: 'G' }, null, null, null, null, null]);

/* ═══ 01/12 (10) — O LANÇAMENTO EM PALAVRAS (a barra do ↩️ Desfazer e a caixa que pergunta) e AS LINHAS DO 🕘 HISTÓRICO. O
   dono: "é legal também criar um histórico, por quem lançou, quando, hora, qual item, quantidade, o que tinha antes, onde,
   e quanto ficou daquela alteração" ═══ */
{ const C = { id: 'c', tipo: 'contagem', quando: 'Q1', quem: 'joao', sku: 'PM-1', nome: 'Perna <b>', celulas: [{ endereco: 'D-03-04-01', antes: 5, depois: 7 }] };
  const AP = Object.assign({}, C, { quando: 'Q2', quem: 'ana & cia', celulas: [{ endereco: 'D-03-04-01', antes: 5, depois: 0 }] });   /* a contagem que deixa 0 é o deletar */
  const MV = Object.assign({}, C, { tipo: 'mover', quando: 'Q3', qtd: 2, celulas: [{ endereco: 'D-03-04-01', antes: 5, depois: 3 }, { endereco: 'D-01-02-01', antes: 0, depois: 2 }] });
  assert.deepStrictEqual([INV.fraseLancamento(C), INV.fraseLancamento(AP), INV.fraseLancamento(MV)],
    ['✏️ Contagem Total de PM-1 em D-03-04-01: 5 → 7', '🗑️ PM-1 apagado de D-03-04-01 (tinha 5)', '➡️ Mover 2 de PM-1: D-03-04-01 → D-01-02-01']);
  /* o que desfazer devolve: cada posição que o lançamento mexeu volta a ter o que tinha */
  assert.deepStrictEqual([INV.voltaLancamento(C), INV.voltaLancamento(AP), INV.voltaLancamento(MV), INV.voltaLancamento({})],
    ['D-03-04-01 volta a ter 5', 'D-03-04-01 volta a ter 5', 'D-03-04-01 volta a ter 5 · D-01-02-01 volta a ter 0', '']);
  const fmt = { quando: (x) => (x ? '[' + x + ']' : '') };
  const linha = (l, o) => INV.historicoHtml([l], o === undefined ? fmt : o);
  /* 02/12 — DUAS LINHAS (o dono: "✏️ Contagem Total. 01/12, 19:37 por Diego. D-01-05-01 tinha 1 → ficou 2 +1 — a 1ª linha toda
     podia estar assim" e, embaixo, o produto com "SKU PM1, aqui adiciona também o EAN, 🏷️ Imprimir etiqueta"; "é possível
     trazer a imagem também?"). 1ª: o que fez · quando · por quem · cada posição com o que tinha → quanto ficou e a diferença;
     2ª: a foto pequena, o nome, SKU e EAN, a etiqueta. Sem o estoque contado (opc.produto), o quadro da foto fica vazio */
  const prod2 = (ean) => '<div class="hi-prod"><div class="foto vazia mini"></div><span class="hi-nome">Perna &lt;b&gt; <span class="ids"><span class="id">SKU PM-1</span>' + (ean ? ' <span class="id">· EAN ' + ean + '</span>' : '') + '</span></span>' + INV.botaoEtiqueta({ sku: 'PM-1', nome: C.nome, ean: ean || '' }) + '</div></div>';
  assert.strictEqual(linha(C), '<div class="hi-linha t-contagem"><div class="hi-cab"><span class="hi-tipo">✏️ Contagem Total</span><span class="hi-quando">[Q1]</span><span class="hi-quem">por joao</span>' +
    '<span class="hi-cel"><b class="cod">D-03-04-01</b> tinha <b>5</b> → ficou <b>7</b> <span class="hi-dif mais">+2</span></span></div>' + prod2());
  /* o deletar (com o nome dele e a cor dele); quem lançou escapado */
  assert.strictEqual(linha(AP), '<div class="hi-linha t-apagar"><div class="hi-cab"><span class="hi-tipo">🗑️ Não está aqui (deletar)</span><span class="hi-quando">[Q2]</span><span class="hi-quem">por ana &amp; cia</span>' +
    '<span class="hi-cel"><b class="cod">D-03-04-01</b> tinha <b>5</b> → ficou <b>0</b> <span class="hi-dif menos">−5</span></span></div>' + prod2());
  /* o mover: quantas, de onde saiu e onde entrou — cada posição com o que tinha e quanto ficou, na mesma 1ª linha */
  assert.strictEqual(linha(MV), '<div class="hi-linha t-mover"><div class="hi-cab"><span class="hi-tipo">➡️ Mover 2 un.</span><span class="hi-quando">[Q3]</span><span class="hi-quem">por joao</span>' +
    '<span class="hi-cel"><span class="quem">saiu de</span> <b class="cod">D-03-04-01</b> tinha <b>5</b> → ficou <b>3</b> <span class="hi-dif menos">−2</span></span>' +
    '<span class="hi-cel"><span class="quem">entrou em</span> <b class="cod">D-01-02-01</b> tinha <b>0</b> → ficou <b>2</b> <span class="hi-dif mais">+2</span></span></div>' + prod2());
  /* a FOTO e o EAN vêm do estoque contado (opc.produto, pelo SKU da linha); o EAN que a linha já tiver vale; a etiqueta leva o EAN */
  { const pedidos = [], o2 = { quando: fmt.quando, produto: (sku) => { pedidos.push(sku); return { img: 'https://x.com/p.jpg', ean: '7890001' }; } };
    const h = linha(C, o2);
    assert.ok(h.includes('<div class="hi-prod"><div class="foto mini" style="background-image:url(&quot;https://x.com/p.jpg&quot;)"></div><span class="hi-nome">Perna &lt;b&gt; <span class="ids"><span class="id">SKU PM-1</span> <span class="id">· EAN 7890001</span></span></span>' + INV.botaoEtiqueta({ sku: 'PM-1', nome: C.nome, ean: '7890001' }) + '</div></div>'), h);
    assert.deepStrictEqual(pedidos, ['PM-1']);
    assert.ok(linha(Object.assign({}, C, { ean: '111' }), o2).includes('<span class="id">SKU PM-1</span> <span class="id">· EAN 111</span></span>') && linha(C, { produto: () => null }).endsWith(prod2()) && linha(C, { produto: 'x' }).endsWith(prod2())); }
  /* o desfazer diz O QUE desfez (e de quando): a contagem, o mover, e o deletar (a contagem que tinha deixado 0) */
  const DF = (tipo, cels) => Object.assign({}, C, { tipo: 'desfazer', quando: 'Q4', desfez: { id: 'x', tipo, quando: 'Q1' }, celulas: cels });
  const tit = (h) => /<span class="hi-tipo">([^<]*)<\/span>/.exec(h)[1];
  assert.deepStrictEqual([tit(linha(DF('contagem', [{ endereco: 'D-03-04-01', antes: 7, depois: 5 }]))), tit(linha(DF('contagem', [{ endereco: 'D-03-04-01', antes: 0, depois: 5 }]))), tit(linha(DF('mover', [{ endereco: 'D-03-04-01', antes: 3, depois: 5 }, { endereco: 'D-01-02-01', antes: 2, depois: 0 }]))),
    tit(linha(DF('contagem', [{ endereco: 'D-03-04-01', antes: 7, depois: 5 }]), {}))],
    ['↩️ Desfez uma contagem de [Q1]', '↩️ Desfez um deletar de [Q1]', '↩️ Desfez um mover de [Q1]', '↩️ Desfez uma contagem de Q1']);
  { const h = linha(DF('mover', [{ endereco: 'D-03-04-01', antes: 3, depois: 5 }, { endereco: 'D-01-02-01', antes: 2, depois: 0 }]));
    assert.ok(h.indexOf('<div class="hi-linha t-desfazer">') === 0 && !/saiu de|entrou em/.test(h) && h.includes('<b class="cod">D-03-04-01</b> tinha <b>3</b> → ficou <b>5</b> <span class="hi-dif mais">+2</span>') && h.includes('<b class="cod">D-01-02-01</b> tinha <b>2</b> → ficou <b>0</b> <span class="hi-dif menos">−2</span>'), h); }
  /* contagem que deu o mesmo número: "=" (nem mais, nem menos); produto sem nome: o SKU; sem quem: "—" */
  assert.ok(linha(Object.assign({}, C, { nome: null, quem: null, celulas: [{ endereco: 'A-01-01-01', antes: 4, depois: 4 }] })).includes('<span class="hi-tipo">✏️ Contagem Total</span><span class="hi-quando">[Q1]</span><span class="hi-quem">por —</span><span class="hi-cel"><b class="cod">A-01-01-01</b> tinha <b>4</b> → ficou <b>4</b> <span class="hi-dif">=</span></span></div><div class="hi-prod"><div class="foto vazia mini"></div><span class="hi-nome">PM-1 <span class="ids"><span class="id">SKU PM-1</span></span></span>' + INV.botaoEtiqueta({ sku: C.sku }) + '</div></div>'));
  /* o lançamento de ANTES do histórico ("antigo"): o mover não tinha os números das posições — a linha não inventa */
  { const h = linha(Object.assign({}, MV, { antigo: true, nome: null, celulas: [{ endereco: 'A-01-01-01', antes: null, depois: null }, { endereco: 'B-02-01-01', antes: null, depois: null }] }));
    assert.ok(h.indexOf('<div class="hi-linha t-mover antigo">') === 0 && h.includes('<span class="hi-cel"><span class="quem">saiu de</span> <b class="cod">A-01-01-01</b></span><span class="hi-cel"><span class="quem">entrou em</span> <b class="cod">B-02-01-01</b></span></div><div class="hi-prod">') && !/tinha|ficou|hi-dif/.test(h), h); }
  /* várias linhas, na ordem em que vieram (a mais nova em cima é o servidor quem manda); nada = nada */
  assert.deepStrictEqual([INV.historicoHtml([MV, C, AP], fmt).match(/t-(mover|contagem|apagar)"/g), INV.historicoHtml([], fmt), INV.historicoHtml(null)], [['t-mover"', 't-contagem"', 't-apagar"'], '', '']);
}

/* ═══ B ═══ a tela */
const tela = require('../lib/checkout/painel/localizacao');
const HTML = tela.renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
const BLOCOS = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

class El {
  constructor(id) { this.id = id; this._html = ''; this.textContent = ''; this.value = ''; this.hidden = false; this.disabled = false; this.dataset = {}; this.style = { setProperty(k, v) { this[k] = v; } }; this.attrs = {}; this.ouvintes = {}; this.filhos = {}; this.parentNode = null; this.clientWidth = 0; this.classes = new Set(); this.title = ''; this.className = ''; }
  set innerHTML(v) { if (this.aoTrocar) this.aoTrocar(); this._html = String(v); this.filhos = {}; }
  get innerHTML() { return this._html; }
  get classList() { const c = this.classes; return { toggle: (k, s) => (s ? c.add(k) : c.delete(k)), contains: (k) => c.has(k), add: (k) => c.add(k), remove: (k) => c.delete(k) }; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(tp, f) { this.ouvintes[tp] = f; }
  appendChild(c) { c.parentNode = this; c.depoisDe = null; return c; }
  after(c) { c.parentNode = this.parentNode || this; c.depoisDe = this; }
  contains(x) { return !!(x && x.dentroDe === this); }
  closest() { return this.fileira || null; }   /* (a fileira do ☰ Mapa em que a célula está, quando o roteiro diz) */
  querySelector(sel) { return this.filhos[sel] || (this.filhos[sel] = new El(sel)); }
  focus(o) { this.focos = (this.focos || 0) + 1; this.focoOpc = o; } select() { this.selecoes = (this.selecoes || 0) + 1; }
  blur() { this.borroes = (this.borroes || 0) + 1; if (this.ouvintes.blur) this.ouvintes.blur(); }
  getBoundingClientRect() { return { top: (this.topoNaPagina || 0) - (this.janela ? this.janela.pageYOffset || 0 : 0) }; }   /* o topo na JANELA, como o navegador */
  scrollIntoView(o) { this.rolou = (this.rolou || 0) + 1; this.rolouOpc = o; }
  remove() { this.removido = (this.removido || 0) + 1; }
  getClientRects() { return this.hidden ? [] : [{}]; }   /* (04/12: escondido = sem caixas na tela, como no navegador) */
}

function montar(o) {
  const opc = o || {}, els = {}, pedidos = [], guardado = Object.assign({}, opc.guardado);
  const el = (id) => els[id] || (els[id] = new El(id));
  /* (o estilo de cada botão vai junto, como no navegador: as setas do card andam pelo desenho — 03/12) */
  const plBotoes = [...HTML.matchAll(/<button type="button" class="pl" data-predio="([^"]+)"[^>]*?style="([^"]*)"/g)].map((m) => { const b = new El('pl'); b.dataset.predio = m[1]; b.attrs.style = m[2]; return b; });
  const paineis = ['planta', 'mapa', 'escolher', 'tudo', 'historico'].map((n) => { const p = new El('painel-' + n); p.dataset.painel = n; return p; });
  const modos = ['bipar', 'planta', 'mapa', 'escolher', 'tudo', 'historico'].map((n) => { const b = new El('modo-' + n); b.dataset.modo = n; return b; });
  const desenho = new El('desenho'); desenho.dataset.moldura = /data-moldura="([^"]+)"/.exec(HTML)[1];
  desenho.style = { setProperty(k, v) { this[k] = v; } };   /* as variáveis --ex/--ey ficam no style, como no navegador */
  const celulas = () => [...el('mapa').innerHTML.matchAll(/data-predio="([^"]+)" aria-pressed/g)].map((m) => { const k = 'cel-' + m[1]; if (!els[k]) { els[k] = new El(k); els[k].dataset.predio = m[1]; } return els[k]; });
  el('plantaRolagem').parentNode = el('casaPlanta'); el('plantaRolagem').clientWidth = opc.largura || 946; el('planta').topoNaPagina = opc.topoPlanta || 0;
  const ouvDoc = {}, ouvJan = {};
  const document = {
    getElementById: el, addEventListener: (tp, f) => { ouvDoc[tp] = f; },
    querySelector: (sel) => (sel === '#planta .pl-desenho' ? desenho : sel === '[data-painel="planta"]' ? paineis[0] : null),
    querySelectorAll: (sel) => (sel === '#planta .pl' ? plBotoes : sel === '#planta .pl, #mapa .cel' ? plBotoes.concat(celulas()) : sel === '#mapa .cel' ? celulas() : sel === '[data-painel]' ? paineis : sel === '.modos [data-modo]' ? modos : sel === '.carta' ? cartas() : /\.forma\.ct:not\(\[hidden\]\)/.test(sel) ? pelaMetade(sel) : []),
    documentElement: { scrollHeight: opc.altura || 0, style: { setProperty() {} } },   /* 04/12: a folga da barra grudada (sem barra aqui: 0) */
  };
  /* 04/12 — o que deixa a tela ocupada pra versão nova (telaOcupada): o produto escolhido pra lançar (o card de lançar, de
     verdade, à vista com a posição) e os quadros abertos — opc.quadros = [à vista?, …]: um quadro de Contagem/Mover, o "Mover
     daqui", a câmera; o escondido (aberto numa parte que a tela escondeu) não tem caixas na tela, como no navegador */
  const naTela = (sim2) => ({ getClientRects: () => (sim2 ? [{}] : []) });
  const pelaMetade = (sel) => [].concat(sel.includes('#escolha .lancar-prod') && el('escolha').innerHTML.includes('<div class="lancar-prod">') ? [naTela(!el('local').hidden)] : [],
    (opc.quadros || []).map(naTela));
  /* os cards da página (opc.cartas = [{ topo, escondido }], o topo na PÁGINA): o navegador devolve o topo na janela */
  const cartas = () => (opc.cartas || []).map((c) => ({ offsetParent: c.escondido ? null : {}, getBoundingClientRect: () => ({ top: c.topo - janela.pageYOffset }) }));
  const resposta = (st, obj) => ({ ok: st >= 200 && st < 300, status: st, json: async () => obj });
  const rotas = Object.assign({
    '/enderecos-planta': () => ({ ok: true, ruas: P.ruas() }),
    '/localizacao-tudo': () => ({ ok: true, produtos: PRODUTOS }),
  }, opc.rotas);
  const fetch = async (u, op2) => {
    const url = String(u), caminho = url.replace(/^\/[a-z-]+/, '').replace(/\?.*/, '');
    const pedido = { url, caminho, corpo: op2 && op2.body ? JSON.parse(op2.body) : null };
    pedidos.push(pedido);
    if (opc.segurar && opc.segurar(pedido)) await new Promise((r) => { pedido.soltar = r; });
    const f = rotas[caminho];
    const corpo = f ? f(pedido) : { ok: false, erro: 'sem rota ' + caminho };
    return resposta(corpo && corpo._st ? corpo._st : 200, corpo);   /* (`_st`: o status HTTP da resposta — 200 se não diz) */
  };
  const janela = { MapaGalpao: require('../lib/checkout/painel/mapa-galpao'), InventarioGalpao: INV, innerWidth: opc.janela || 1280, innerHeight: opc.alturaJanela, addEventListener: (tp, f) => { const ant = ouvJan[tp]; ouvJan[tp] = ant ? (...a) => { ant(...a); return f(...a); } : f; },   /* (04/12: mais de um ouvinte do mesmo evento — o resize do mapa e o da barra grudada — rodam todos, como no navegador) */
    pageYOffset: 0, rolagens: [], scrollTo(o) { this.rolagens.push(o); }, location: { search: opc.busca || '' } };
  /* os relógios da tela (setTimeout) não andam sozinhos: `tique()` dispara os que estão marcados, como se o tempo tivesse passado */
  const relogios = [];
  const tique = async () => { const agora = relogios.filter((r) => r.vivo); for (const r of agora) { r.vivo = false; await r.f(); } };
  /* 04/12 — a versão nova do Mapeamento (verVersao): o relógio de cada minuto (`intervalos`), o armazenamento da aba (opc.sessao:
     um objeto; 'bloqueado' faz o navegador recusar) e as recargas da página (`recargas`) */
  const intervalos = [], recargas = [], sessao = opc.sessao === 'bloqueado' ? null : Object.assign({}, opc.sessao);
  el('avisoVersao').hidden = true;   /* (como na página: o aviso nasce escondido) */
  const sessionStorage = { getItem: (k) => { if (!sessao) throw new Error('bloqueado'); return k in sessao ? sessao[k] : null; },
    setItem: (k, v) => { if (!sessao) throw new Error('bloqueado'); sessao[k] = String(v); }, removeItem: (k) => { if (!sessao) throw new Error('bloqueado'); delete sessao[k]; } };
  const caixa = { document, fetch, window: janela, localStorage: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } }, console,
    setTimeout: (f, ms) => { relogios.push({ f, ms, vivo: true }); return relogios.length; }, clearTimeout: (n) => { if (relogios[n - 1]) relogios[n - 1].vivo = false; },
    setInterval: (f, ms) => { intervalos.push({ f, ms }); return intervalos.length; }, sessionStorage, location: { reload: () => { recargas.push(1); } } };
  vm.createContext(caixa);
  for (const b of BLOCOS.filter((x) => !x.includes("const MOD = '"))) vm.runInContext(b, caixa);
  janela.MapaGalpao = caixa.MapaGalpao || janela.MapaGalpao; janela.InventarioGalpao = caixa.InventarioGalpao || INV;
  let principal = BLOCOS.find((x) => x.includes("const MOD = '"));
  if (opc.admin) { const nao = 'const ADMIN_TELA = false;'; assert.ok(principal.includes(nao), 'o admin da tela'); principal = principal.replace(nao, 'const ADMIN_TELA = true;'); }   /* (11/12: a página do admin) */
  if (opc.casa) { const sem = 'const CASA_TELA = INV.casa(null);'; assert.ok(principal.includes(sem), 'a casa da tela'); principal = principal.replace(sem, 'const CASA_TELA = INV.casa(' + JSON.stringify(opc.casa) + ');'); }   /* (07/12: a tela do galpão dividido) */
  vm.runInContext(principal, caixa);
  /* um clique no documento (os botões montados em HTML: data-acao / data-modo) */
  /* 01/12 (9) — apagar e mover PERGUNTAM antes (a caixa por cima da tela). Nos roteiros que são sobre o que acontece DEPOIS
     de mandar, quem está usando a tela toca no "Sim": `sim()` faz isso (e devolve a promessa do envio). opc.perguntas =
     'manual' deixa a caixa aberta, pros roteiros que são sobre ela */
  const caixaAberta = () => !!el('caixaTxt').innerHTML;
  const sim = () => (caixaAberta() ? el('caixaSim').ouvintes.click() : undefined);
  const clicar = (dados, extra) => {
    const r = ouvDoc.click({ target: { closest: (sel) => (sel === 'button[data-modo]' ? (dados.modo ? { dataset: { modo: dados.modo } } : null) : (dados.modo ? null : Object.assign({ dataset: dados, closest: () => null }, extra))) } });
    if (opc.perguntas !== 'manual' && ['salvarm', 'salvar-mp', 'tirar'].includes(dados.acao)) sim();
    return r;
  };
  return { caixa, el, pedidos, guardado, plBotoes, paineis, modos, clicar, celulas, ouvJan, ouvDoc, janela, sim, caixaAberta, relogios, tique, intervalos, recargas, sessao };
}
/* um toque na planta ou no ☰ Mapa: o botão tocado (dados = o dataset dele) e a fileira em que ele está (no ☰ Mapa) */
const toque = (dados, extra) => { const b = Object.assign({ dataset: dados, disabled: false, closest: () => (extra && extra.fileira) || null }, extra); return { target: { closest: (sel) => (sel === 'button' ? b : null) } }; };
const folga = async () => { for (let i = 0; i < 15; i++) await new Promise((r) => setImmediate(r)); };
/* o que o card do prédio está mostrando: o prédio, o nível em foco (ou null), o texto do botão da lista e o título dela
   (null = recolhida) */
/* (02/12 (5): a lista do prédio mora no quadro dela — #listaPredio —, na lateral na tela larga; o card e a lista são lidos juntos) */
const vista = (x) => { const g = x.el('predio').innerHTML + (x.el('listaPredio').hidden ? '' : x.el('listaPredio').innerHTML), um = (re) => (re.exec(g) || [])[1] || null;
  return [um(/<span class="cod">([^<]+)</), um(/data-nivel="(\d+)" aria-pressed="true"/), um(/class="pp-ver" data-acao="lista" aria-expanded="[a-z]+">([^<]+)</), um(/<div class="rk-titulo">([^<]+)</)]; };

/* um await que nunca volta deixaria o node sair com 0 sem rodar o resto: sair sem chegar ao fim é falha */
let terminou = false;
process.on('exit', (c) => { if (!c && !terminou) { console.error('✗ o teste parou no meio (promessa sem resposta)'); process.exitCode = 1; } });
(async () => {
  /* 02/12 — o clique usa o produto da linha, a impressora de produto e as cópias pedidas. */
  {
    /* 07/12 (WMS v120) — o EAN da etiqueta é o do Bling NA HORA (o do botão pode ter ficado velho); sem confirmar, não imprime */
    let blingEtq = (p) => { const sku = decodeURIComponent((/[?&]q=([^&]+)/.exec(p.url) || [])[1] || ''); return { ok: true, produto: { sku, nome: 'Produto', ean: 'X', ean_bling: sku === 'ABC-2' ? '7891234567895' : '' } }; };
    const x = montar({ guardado: { gbkp_printer_etq: 'Pequena', gbkp_printer: 'Postagem' }, rotas: { '/buscar-produto': (p) => blingEtq(p) } });
    await folga();
    const envios = [], qz = {
      api: { setPromiseType() {}, setSha256Type() {} }, websocket: { isActive: () => true },
      configs: { create: nome => nome }, print: async (nome, itens) => envios.push({ nome, zpl: itens[0].data }),
    };
    Object.assign(x.caixa, { qz, navigator: { userAgent: 'Desktop' }, prompt: () => '2', clearTimeout() {}, setTimeout() {} });
    x.janela.qz = qz;
    x.clicar({ acao: 'etiqueta', sku: 'ABC-2', ean: '0789123456789', nome: 'Produto 2' }); await folga();
    assert.strictEqual(envios.length, 1);
    assert.strictEqual(envios[0].nome, 'Pequena');
    assert.ok(envios[0].zpl.includes('^FD7891234567895^FS') && !envios[0].zpl.includes('0789123456789') && envios[0].zpl.includes('^PQ2,'), 'o EAN do Bling, não o do botão');
    assert.ok(x.pedidos.some((p) => p.caminho === '/buscar-produto' && /[?&]sku=1&fresco=1&q=ABC-2$/.test(p.url)), 'conferiu no Bling: só pelo SKU, com o detalhe de agora (Codex #1181)');
    for (const ruim of [() => ({ ok: true, produto: { sku: 'OUTRO', ean_bling: '7891234567895' } }), () => ({ ok: false, erro: 'nada encontrado' })]) {
      blingEtq = ruim; x.clicar({ acao: 'etiqueta', sku: 'ABC-2', ean: '0789123456789', nome: 'Produto 2' }); await folga();
      assert.strictEqual(envios.length, 1, 'sem o Bling confirmar: não imprime (nem o EAN velho)');
    }
    blingEtq = (p) => { const sku = decodeURIComponent((/[?&]q=([^&]+)/.exec(p.url) || [])[1] || ''); return { ok: true, produto: { sku, nome: 'Produto', ean: 'X', ean_bling: '' } }; };
    x.caixa.prompt = () => null;
    x.clicar({ acao: 'etiqueta', sku: 'ABC-3', ean: '', nome: 'Produto 3' }); await folga();
    assert.strictEqual(envios.length, 1, 'cancelou: nenhuma etiqueta extra');
    const n = INV.botaoEtiqueta({ nome: 'A " e <', sku: 'ABC-3' });
    assert.ok(n.includes('data-nome="A &quot; e &lt;"') && !INV.botaoEtiqueta({}));
    /* 10/12 (WMS v139) — o PRODUTO PAI não tem etiqueta (o dono: "precisa bloquear a impressão de etiqueta de produto PAI"): sem o
       botão; e o botão de uma linha velha (o Bling diz AGORA que é pai) não imprime — nem pela Zebra, nem pela peça da etiqueta */
    assert.strictEqual(INV.botaoEtiqueta({ sku: 'JZDW-5', nome: 'Pai', pai: true }), '', 'o pai: sem o botão da etiqueta');
    const blingSemPai = blingEtq;
    blingEtq = (p) => ({ ok: true, produto: { sku: decodeURIComponent((/[?&]q=([^&]+)/.exec(p.url) || [])[1] || ''), nome: 'Pai', ean_bling: '', pai: true } });
    x.caixa.prompt = () => '1';
    x.clicar({ acao: 'etiqueta', sku: 'JZDW-5', ean: '', nome: 'Pai' }); await folga();
    assert.deepStrictEqual([envios.length, x.el('avisoEtiqueta').textContent], [1, 'Falha ao imprimir: JZDW-5 é PRODUTO PAI (grade) — a etiqueta é a da variação'], 'o pai: não imprime, e diz por quê');
    await x.caixa.imprimirEtiquetaProduto({ sku: 'JZDW-5', nome: 'Pai', pai: true }, 1);
    assert.deepStrictEqual([envios.length, x.el('avisoEtiqueta').textContent], [1, '⛔ JZDW-5 é PRODUTO PAI (grade) — a etiqueta é a da variação'], 'a peça da etiqueta também recusa o pai (o 🔎 do painel)');
    assert.deepStrictEqual(INV.gradeDoPai({ sku: 'X' }), null, 'não é pai');
    assert.deepStrictEqual(INV.gradeDoPai({ sku: 'P', pai: true, empresa: 'good', empresa_nome: 'GOOD', grade_total: 40, grade: [{ sku: 'P-A' }, null, { nome: 'sem sku' }, { sku: 'P-B', pai: true }] }),
      { aviso: '⛔ P É PRODUTO PAI — NÃO PODE TER LANÇAMENTO nem etiqueta. Toque na variação (1 de 40):', grade: [{ sku: 'P-A', empresa: 'good', empresa_nome: 'GOOD', grade_de: 'P', grade_tipo: 'pai' }], skus: 'P-A',
        ondeEsta: '⛔ P É PRODUTO PAI (grade) — o estoque e a etiqueta são das variações: P-A' },
      'os filhos com a dona do pai (o que não tem SKU, ou também é pai, não é opção) e a conta quando veio uma parte');
    /* 10/12 (WMS v141) — o KIT, do mesmo jeito (o dono: "Mas nunca 1 kit no WMS"): sem o botão, o botão velho não imprime, e o aviso
       diz quantos de cada produto vão no kit. (A peça da etiqueta do painel continua imprimindo kit: o pacote montado pode precisar) */
    assert.strictEqual(INV.botaoEtiqueta({ sku: 'KIT-100', nome: 'Kit', kit: true }), '', 'o kit: sem o botão da etiqueta');
    blingEtq = (p) => ({ ok: true, produto: { sku: decodeURIComponent((/[?&]q=([^&]+)/.exec(p.url) || [])[1] || ''), nome: 'Kit', ean_bling: '7890000000101', kit: true } });
    { const antes = envios.length;
      x.clicar({ acao: 'etiqueta', sku: 'KIT-100', ean: '', nome: 'Kit' }); await folga();
      assert.deepStrictEqual([envios.length - antes, x.el('avisoEtiqueta').textContent], [0, 'Falha ao imprimir: KIT-100 é KIT — a etiqueta é a dos produtos dele'], 'o kit: não imprime, e diz por quê'); }
    assert.deepStrictEqual(INV.gradeDoPai({ sku: 'KIT-100', kit: true, grade_total: 2, grade: [{ sku: '10-G40', qtd_no_kit: 10 }, { sku: 'LAMP', qtd_no_kit: 1 }, { sku: 'K2', kit: true }] }),
      { aviso: '⛔ KIT-100 É KIT — NÃO PODE TER LANÇAMENTO nem etiqueta. No kit: 10× 10-G40, 1× LAMP. Toque no produto:', grade: [{ sku: '10-G40', qtd_no_kit: 10, grade_de: 'KIT-100', grade_tipo: 'kit' }, { sku: 'LAMP', qtd_no_kit: 1, grade_de: 'KIT-100', grade_tipo: 'kit' }],
        skus: '10-G40, LAMP', ondeEsta: '⛔ KIT-100 É KIT — o estoque e a etiqueta são dos produtos dele: 10× 10-G40, 1× LAMP' }, 'o kit: os produtos dele com quantos vão no kit (o que também é kit, não)');
    /* 28/12 — o kit que conta em pacotes: um produto só, com a quantidade dita */
    { const g = (o) => ({ sku: '10-PA', nome: '10 Panos', ean: '1', ean_bling: '2', img: 'https://x/kit.jpg', kit: true, empresa: 'good', empresa_nome: 'GOOD', grade_total: 1, grade: [Object.assign({ sku: '1x-PA', qtd_no_kit: 10 }, o)] });
      assert.deepStrictEqual(INV.kitDeUm(g()), { sku: '1x-PA', qtd_no_kit: 10, empresa: 'good', empresa_nome: 'GOOD', grade_de: '10-PA', grade_tipo: 'kit', pacote: { sku: '10-PA', nome: '10 Panos', ean: '1', ean_bling: '2', img: 'https://x/kit.jpg', pecas: 10 } });
      assert.deepStrictEqual([g({ qtd_no_kit_nao_dita: true }), g({ qtd_no_kit: 2.5 }), g({ kit: true }), Object.assign(g(), { grade_total: 2 }), Object.assign(g(), { kit: false, pai: true }), { sku: 'X' }, null].map(INV.kitDeUm), [null, null, null, null, null, null, null], 'na dúvida, segue no toque');
      assert.ok(INV.confirmaDoKit(INV.kitDeUm(g()), 1).html.startsWith('<p><b>1 kit × 10 = 10 peças</b></p><p>O item a ser cadastrado é')); assert.ok(INV.confirmaDoKit(INV.kitDeUm(g()), 5).html.startsWith('<p><b>5 kits × 10 = 50 peças</b></p>'));
      /* 31/12 — O KIT BIPADO NA CARA (o dono, com o EAN do pacote de 100 lixas que abria o produto de 5 sem dizer que era kit: "vc vai confundir o estoquista … Tem q ser mais similar
         ao checkout offline qdo tem kit. pra ficar fácil do estoquista bater o olho, e saber que aquele determinado EAN é do kit"): a faixa do kit, com a etiqueta KIT, a foto, o nome,
         o SKU e o EAN DELE (o do Bling, que é o que se bipa), e de que ele é feito */
      const k = INV.kitDeUm(g());
      assert.strictEqual(INV.faixaDoKit(k), '<div class="kit-bipado"><div class="kb-kit"><div class="foto" style="background-image:url(&quot;https://x/kit.jpg&quot;)"></div><div class="kb-txt"><span class="ktag">KIT</span>10 Panos<div class="ids">SKU 10-PA · <span class="ean-cod">EAN 2</span></div></div></div>' +
        '<div class="kb-de">1 kit = <b>10 × 1x-PA</b>: o estoque fica nele (abaixo), em peças.</div></div>');
      const semEanBling = INV.kitDeUm(Object.assign(g(), { ean_bling: undefined, img: undefined })), semNada = INV.kitDeUm(Object.assign(g(), { ean: '', ean_bling: '', nome: '' }));
      assert.ok(INV.faixaDoKit(semEanBling).includes('SKU 10-PA · <span class="ean-cod">EAN 1</span>') && INV.faixaDoKit(semEanBling).includes('<div class="foto vazia"></div>'), 'sem o EAN do Bling, o da etiqueta; sem foto, o quadro vazio');
      assert.ok(INV.faixaDoKit(semNada).includes('<span class="ktag">KIT</span>10-PA<div class="ids">SKU 10-PA</div>'), 'sem nome, o SKU; sem EAN, só o SKU');
      assert.ok(INV.faixaDoKit(INV.kitDeUm(Object.assign(g(), { sku: '<b>K', nome: '<i>N' }))).includes('<span class="ktag">KIT</span>&lt;i&gt;N<div class="ids">SKU &lt;b&gt;K'), 'o nome e o SKU do kit vão escapados');
      assert.deepStrictEqual([INV.faixaDoKit({ sku: '1x-PA' }), INV.faixaDoKit(null), INV.faixaDoKit(Object.assign({}, k, { pacote: undefined }))], ['', '', ''], 'o produto comum (e o kit contado em peças) não tem faixa');
      assert.ok(!/data-sku=|data-acao=/.test(INV.faixaDoKit(k)), 'a faixa não tem botão nem etiqueta do kit: o kit não se etiqueta nem se lança');
      /* a conta do que o estoquista digitou, à vista antes de lançar */
      assert.deepStrictEqual([INV.contaDoKit(k, '5'), INV.contaDoKit(k, ' 1 '), INV.contaDoKit(k, '0'), INV.contaDoKit(k, ''), INV.contaDoKit(k, '5x'), INV.contaDoKit(k, '7890000000500'), INV.contaDoKit(k, null), INV.contaDoKit({ sku: 'X' }, '5'), INV.contaDoKit(null, '5')],
        ['5 kits × 10 = 50 peças do 1x-PA', '1 kit × 10 = 10 peças do 1x-PA', '0 kits × 10 = 0 peças do 1x-PA', '', '', '', '', '', ''], 'só com número (o código bipado que ainda está no campo não é conta)'); }
    /* o OK do produto do kit, na hora de lançar (o dono: "o item a ser cadastrado é o X, SKU tal, EAN tal. e nao o KIT") — só o que
       veio de um kit; o filho de um pai e o produto comum lançam como sempre */
    assert.deepStrictEqual(INV.confirmaDoKit({ sku: '10-G40', nome: '10 lixas <40>', ean: '111', ean_bling: '7890000000118', grade_de: 'KIT-100', grade_tipo: 'kit' }),
      { tipo: 'atencao', titulo: '📦 Confere o produto', sim: '✅ OK, é este', html: '<p>O item a ser cadastrado é <b>10 lixas &lt;40&gt;</b> — SKU <b>10-G40</b>, EAN <b>7890000000118</b>. <b>Não o kit KIT-100.</b></p>' }, 'o OK do produto do kit (o EAN do Bling)');
    assert.ok(/SKU <b>L<\/b>\. <b>Não o kit K\.<\/b>/.test(INV.confirmaDoKit({ sku: 'L', grade_de: 'K', grade_tipo: 'kit' }).html), 'sem EAN: sem o EAN');
    assert.deepStrictEqual([INV.confirmaDoKit({ sku: 'P-A', grade_de: 'P', grade_tipo: 'pai' }), INV.confirmaDoKit({ sku: 'X' }), INV.confirmaDoKit(null)], [null, null, null], 'o filho do pai e o comum: sem o OK');
    assert.deepStrictEqual(INV.gradeDoPai({ sku: 'KIT-E', kit: true, grade: [] }).aviso, '⛔ KIT-E É KIT — NÃO PODE TER LANÇAMENTO nem etiqueta. Digite o SKU de um produto do kit.', 'o kit sem produto legível');
    blingEtq = blingSemPai;
    x.caixa.navigator.userAgent = 'Android'; x.janela.EtiquetaEndereco = x.caixa.EtiquetaEndereco;
    const corpo = new El('body'); x.caixa.document.body = corpo;
    let impresso = 0; x.janela.print = () => { impresso++; };
    x.clicar({ acao: 'etiqueta', sku: 'ABC-3', ean: '', nome: 'Produto 3' }); await folga();
    const folha = x.el('folhaEtiqueta').innerHTML;
    assert.ok(impresso === 1 && envios.length === 1 && folha.includes('<svg') && folha.includes('<span>ABC-3</span>'), 'celular imprime o SKU quando falta EAN');
    assert.ok(corpo.classes.has('imprimindo'));
    x.ouvJan.afterprint(); assert.ok(!corpo.classes.has('imprimindo'));
  }
  /* 10/12 (WMS v142) — a impressora da etiqueta de produto DESTE computador (o dono: "Tinha q ver de conseguir escolher a impressora
     pro WMS"; a de 4×2,5 "não saiu" — sem a pequena escolhida, o produto caía na Zebra das grandes). O 🖨️ do alto diz qual é e troca;
     sem ela escolhida, imprimir PERGUNTA antes, e cancelar não imprime em nenhuma */
  {
    const x = montar({ guardado: { gbkp_printer: 'Postagem' }, rotas: { '/buscar-produto': () => ({ ok: true, produto: { sku: 'ABC-2', nome: 'Produto 2', ean_bling: '7891234567895' } }) } });
    await folga();
    const imp = () => [x.el('btImpEtq').classes.has('on'), x.el('btImpEtq').title];
    assert.deepStrictEqual(imp(), [false, 'Nenhuma impressora escolhida pra etiqueta de produto (4×2,5 cm) neste computador — toque pra escolher'], 'nenhuma escolhida: o 🖨️ diz (a bolinha vermelha)');
    const envios = [], perguntas = [], qz = {
      api: { setPromiseType() {}, setSha256Type() {} }, websocket: { isActive: () => true }, printers: { find: async () => ['Postagem', 'ZDesigner ZD230', 'PDF'] },
      configs: { create: nome => nome }, print: async (nome, itens) => envios.push({ nome, zpl: itens[0].data }),
    };
    let respostas = [null];   /* cancela a escolha */
    Object.assign(x.caixa, { qz, navigator: { userAgent: 'Desktop' }, prompt: (t) => { perguntas.push(t); return respostas.shift(); }, clearTimeout() {}, setTimeout() {} });
    x.janela.qz = qz;
    const etiqueta = async () => { x.clicar({ acao: 'etiqueta', sku: 'ABC-2', ean: '', nome: 'Produto 2' }); await folga(); };
    await etiqueta();
    assert.deepStrictEqual([envios.length, perguntas.length, /ETIQUETA de produto/.test(perguntas[0]), x.guardado.gbkp_printer_etq, x.el('avisoEtiqueta').textContent],
      [0, 1, true, undefined, 'Falha ao imprimir: a impressora da etiqueta pequena (4×2,5 cm) não foi escolhida neste computador — é no 🖨️ lá em cima'], 'sem a pequena: pergunta; cancelou: não imprime (nem na Zebra das grandes)');
    respostas = ['2', '1'];   /* a ZD230; 1 cópia */
    await etiqueta();
    assert.deepStrictEqual([envios.map((e) => e.nome), x.guardado.gbkp_printer_etq, imp(), x.el('avisoEtiqueta').textContent],
      [['ZDesigner ZD230'], 'ZDesigner ZD230', [true, 'A etiqueta de produto (4×2,5 cm) sai em ZDesigner ZD230 — toque pra trocar'], '🏷️ 1x enviada(s) → ZDesigner ZD230'], 'escolheu: guarda, o 🖨️ diz qual, e imprime nela');
    respostas = ['1'];
    await etiqueta();
    assert.deepStrictEqual([envios.map((e) => e.nome), perguntas.length], [['ZDesigner ZD230', 'ZDesigner ZD230'], 4], 'já escolhida: só as cópias (não pergunta a impressora de novo)');
    respostas = ['3'];
    x.clicar({ acao: 'impressora' }); await folga();
    assert.deepStrictEqual([x.guardado.gbkp_printer_etq, imp()], ['PDF', [true, 'A etiqueta de produto (4×2,5 cm) sai em PDF — toque pra trocar']], 'o 🖨️ troca a impressora e diz qual');
    /* o NÚMERO embaixo das barras (o dono: "um pouco maior… e levemente mais espaçado horizontalmente"): o EAN 20 de altura × 24 de
       largura (era 17×17); as barras não encostam nele (4 pontos de folga, como antes) e ele não desce além de onde ia (o fim da
       etiqueta: 200 pontos); o SKU (produto sem EAN) fica no tamanho de antes */
    const zpl = envios[0].zpl, barras = /\^FO\d+,(\d+)\^BY2,2\^BCN,(\d+),/.exec(zpl), num = /\^FO20,(\d+)\^A0N,(\d+),(\d+)\^FB284,1,0,C\^FD7891234567895\^FS/.exec(zpl);
    assert.ok(barras && num, 'as barras e o número do EAN na etiqueta');
    assert.deepStrictEqual([+num[2], +num[3]], [20, 24], 'o EAN maior e mais largo');
    assert.ok(+barras[1] + +barras[2] + 4 <= +num[1] && +num[1] + +num[2] <= 189, 'as barras não encostam no número, e ele cabe na etiqueta (' + barras[1] + '+' + barras[2] + ' → ' + num[1] + '+' + num[2] + ')');
    assert.ok(x.caixa.montarZplEtiqueta({ nome: 'P', sku: 'ABC-3' }, 1).includes('^A0N,17,17^FB284,1,0,C^FDABC-3^FS'), 'sem EAN: o SKU embaixo, como era');
  }
  const t1 = montar();
  const { caixa: w, el, plBotoes, paineis, modos, clicar } = t1;
  await folga();
  const bp = (c) => plBotoes.find((b) => b.dataset.predio === c);
  /* abre na planta (tela larga), com o campo de bipar sempre */
  assert.deepStrictEqual(paineis.map((p) => p.dataset.painel + ':' + p.hidden), ['planta:false', 'mapa:true', 'escolher:true', 'tudo:true', 'historico:true']);
  assert.deepStrictEqual(modos.filter((b) => b.attrs['aria-selected'] === 'true').map((b) => b.dataset.modo), ['planta']);
  assert.deepStrictEqual(plBotoes.filter((b) => b.classes.has('tem')).map((b) => b.dataset.predio).sort(), ['A-02', 'A-03', 'G-03'], 'a planta marca o que tem contado');
  assert.deepStrictEqual([bp('A-02').title, bp('A-02').disabled, plBotoes.filter((b) => b.attrs['aria-pressed'] === 'true').length], ['A-02: 6 níveis × 2 apartamentos — 📦 3 de 12 posições com estoque (25% · bastante espaço)', false, 0]);   /* (11/12: o título diz quanto o prédio está cheio) */
  assert.ok(t1.celulas().filter((c) => c.classes.has('tem')).length === 3, 'o mapa em lista também');
  assert.ok(el('sPredio').innerHTML.includes('value="A-02"') && el('sPos').innerHTML.includes('escolha o prédio primeiro'));
  assert.ok(/^scale\(0\.82\d*\) translate\(-48px,-128px\)$/.test(el('desenho') && w.document.querySelector('#planta .pl-desenho').style.transform), 'a planta encolhida na largura');
  /* tocar no prédio da planta → o prédio de frente; no nível → só ele (de novo → o prédio inteiro) */
  el('planta').ouvintes.click(toque({ predio: 'A-02' }, { disabled: false }));
  assert.ok(!el('predio').hidden && bp('A-02').attrs['aria-pressed'] === 'true');
  assert.strictEqual(el('detalhe').style['--aptos'], '2', 'a coluna do prédio (tela larga) sabe quantos apartamentos o desenho tem');
  /* 01/12 — a lista do que tem no prédio nasce RECOLHIDA ("faz um botão pra expandir […] assim fica menos coisa aparecendo") */
  assert.deepStrictEqual(vista(t1), ['A-02', null, '▸ Ver TODOS os produtos do prédio', null]);
  /* o botão abre e fecha (e o foco fica nele, sem a tela pular) */
  clicar({ acao: 'lista' });
  assert.deepStrictEqual([vista(t1), el('predio').querySelector('.pp-ver').focos, el('predio').querySelector('.pp-ver').focoOpc.preventScroll], [['A-02', null, '▾ Esconder os produtos do prédio', 'Tudo no prédio A-02'], 1, true]);
  clicar({ acao: 'lista' });
  assert.deepStrictEqual([vista(t1), el('predio').querySelector('.pp-ver').focos], [['A-02', null, '▸ Ver TODOS os produtos do prédio', null], 1]);
  /* 02/12 (3) — o dono: "quando clico em ver todos os produtos, tem que descer automaticamente pro card Tudo no Prédio". A lista
     que abre FORA da tela (no celular, embaixo do desenho; ou a tela já passou dela) → a tela desce até ela. Já à vista (no
     notebook ela abre do lado do prédio) → fica. Fechar não mexe na tela */
  { const lp = el('listaPredio'), jan = t1.janela, alt0 = jan.innerHeight, rol = () => lp.rolou || 0, a0 = rol();
    jan.innerHeight = 700;
    for (const [topo, desce, oque] of [[1400, 1, 'embaixo do desenho'], [581, 1, 'aparecendo só a pontinha'], [580, 0, 'com espaço pra ver o começo'], [200, 0, 'do lado do prédio'], [-50, 1, 'a tela já passou dela']]) {
      lp.topoNaPagina = topo; const a = rol();
      clicar({ acao: 'lista' });
      assert.deepStrictEqual([rol() - a, desce ? JSON.stringify(lp.rolouOpc) : null], [desce, desce ? '{"block":"start","behavior":"smooth"}' : null], 'a lista ' + oque);   /* (o objeto vem do contexto da página)*/
      clicar({ acao: 'lista' });
      assert.strictEqual(rol() - a, desce, oque + ': fechar não rola');
    }
    assert.strictEqual(rol() - a0, 3);
    jan.innerHeight = alt0; delete lp.topoNaPagina; }
  /* tocar num NÍVEL é pedir pra ver o que tem nele: o foco e a lista dele, aberta; de novo → o prédio inteiro (a lista fica) */
  clicar({ acao: 'nivel', nivel: '3' });
  assert.deepStrictEqual(vista(t1), ['A-02', '3', '▾ Esconder os produtos do nível 03', 'Nível 03 do A-02']);
  clicar({ acao: 'nivel', nivel: '3' });
  assert.deepStrictEqual(vista(t1), ['A-02', null, '▾ Esconder os produtos do prédio', 'Tudo no prédio A-02'], 'tocar de novo no nível volta pro prédio inteiro');
  clicar({ acao: 'lista' }); clicar({ acao: 'nivel', nivel: '2' });
  assert.deepStrictEqual(vista(t1), ['A-02', '2', '▾ Esconder os produtos do nível 02', 'Nível 02 do A-02'], 'recolhida + nível: abre de novo');
  clicar({ acao: 'lista' });
  assert.deepStrictEqual(vista(t1), ['A-02', '2', '▸ Ver os produtos do nível 02', null], 'dá pra recolher com o nível em foco');
  clicar({ acao: 'lista' }); clicar({ acao: 'predio' });
  assert.deepStrictEqual(vista(t1), ['A-02', null, '▾ Esconder os produtos do prédio', 'Tudo no prédio A-02']);
  /* outro prédio: recolhida de novo; e voltar pro primeiro não traz ela aberta */
  el('planta').ouvintes.click(toque({ predio: 'A-03' }, { disabled: false }));
  assert.deepStrictEqual(vista(t1), ['A-03', null, '▸ Ver TODOS os produtos do prédio', null]);
  el('planta').ouvintes.click(toque({ predio: 'A-02' }, { disabled: false }));
  assert.deepStrictEqual(vista(t1), ['A-02', null, '▸ Ver TODOS os produtos do prédio', null]);
  el('planta').ouvintes.click(toque({ predio: 'A-04' }, { disabled: true }));
  /* (o prédio ABERTO — o código no cabeçalho do card; o HTML do card também tem os vizinhos, então "tem A-02 nele" não diz qual é) */
  assert.strictEqual(vista(t1)[0], 'A-02', 'prédio travado não abre');
  /* o nome da rua / um lado no mapa → os prédios dela, acesos */
  el('mapa').ouvintes.click(toque({ grupo: 'E:impar' }));
  assert.ok(el('predio').innerHTML.includes('Rua E · esquerda (ímpares)') && el('predio').innerHTML.includes('data-predio="E-03"'));
  assert.deepStrictEqual(plBotoes.filter((b) => b.attrs['aria-pressed'] === 'true').map((b) => b.dataset.predio).sort(), ['E-01', 'E-03']);
  /* abrir uma posição pelo prédio: o prédio fica em cima, com ela marcada */
  t1.pedidos.length = 0;
  const rotasVer = (cod) => () => ({ ok: true, endereco: { codigo: cod, tipo: 'palete', nivel: 1, apto: 2 }, itens: [{ sku: 'DISCO-115', qtd: 7, fila: {} }] });
  /* (a rota de ver responde pelo código pedido) */
  const t2 = montar({ rotas: { '/localizacao-ver': (p) => rotasVer(decodeURIComponent(p.url.split('codigo=')[1]).replace(/^LOC-/, ''))() } });
  await folga();
  t2.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
  assert.ok(!t2.el('local').hidden && !t2.el('predio').hidden && /class="pp-pos tem aberta" data-acao="abrir" data-end="A-02-01-02"/.test(t2.el('predio').innerHTML) && /class="etq aberta" data-acao="abrir" data-end="A-02-01-02">▼ A-02-01-02</.test(t2.el('predio').innerHTML), 'a posição aberta, o prédio em cima — a moldura no vão e na etiqueta dela');
  assert.deepStrictEqual(vista(t2), ['A-02', null, '▸ Ver TODOS os produtos do prédio', null], 'abriu a posição: a lista do prédio recolhida');
  /* o filtro de nível não passa pra outro prédio, nem pra uma posição de outro nível (Codex #1034) — e a lista aberta
     também não passa pra outro prédio */
  t2.caixa.abrirPredio('A-02'); t2.clicar({ acao: 'nivel', nivel: '6' });
  assert.deepStrictEqual(vista(t2), ['A-02', '6', '▾ Esconder os produtos do nível 06', 'Nível 06 do A-02']);
  t2.clicar({ acao: 'abrir', end: 'G-03-02-01' }); await folga();
  assert.deepStrictEqual(vista(t2), ['G-03', null, '▸ Ver TODOS os produtos do prédio', null], 'outro prédio: o prédio inteiro, a lista recolhida');
  t2.caixa.abrirPredio('A-02'); t2.clicar({ acao: 'nivel', nivel: '1' });
  t2.clicar({ acao: 'abrir', end: 'G-03-01-01' }); await folga();
  assert.deepStrictEqual(vista(t2), ['G-03', null, '▸ Ver TODOS os produtos do prédio', null], 'outro prédio, mesmo número de nível: o prédio inteiro');
  t2.caixa.abrirPredio('A-02'); t2.clicar({ acao: 'nivel', nivel: '1' });
  t2.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
  /* 03/12 — o dono: "não deixa os dois aparecerem juntos. ▸ Ver TODOS os produtos do prédio + 📦 Apartamento — produtos desta
     posição … Ou um ou outro só": abrir a posição recolhe a lista (o filtro do nível fica, se a posição é dele) */
  assert.deepStrictEqual(vista(t2), ['A-02', '1', '▸ Ver os produtos do nível 01', null], 'a posição é do nível filtrado, no mesmo prédio: o filtro fica, a lista recolhe (um ou outro)');
  t2.clicar({ acao: 'nivel', nivel: '3' });
  t2.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
  assert.deepStrictEqual(vista(t2), ['A-02', null, '▸ Ver TODOS os produtos do prédio', null], 'posição de outro nível do MESMO prédio: o prédio inteiro, e a lista recolhida (um ou outro)');
  /* 03/12 — e o contrário: abrir a lista (ou um nível, que abre a lista dele) fecha a posição aberta */
  t2.clicar({ acao: 'lista' });
  assert.deepStrictEqual([t2.el('local').hidden, t2.el('local').innerHTML, vista(t2)[2]], [true, '', '▾ Esconder os produtos do prédio'], 'abriu a lista: a posição fecha');
  t2.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
  assert.deepStrictEqual([t2.el('local').hidden, vista(t2)[2]], [false, '▸ Ver TODOS os produtos do prédio'], 'abriu a posição: a lista recolhe');
  t2.clicar({ acao: 'nivel', nivel: '1' });
  assert.deepStrictEqual([t2.el('local').hidden, vista(t2)[2]], [true, '▾ Esconder os produtos do nível 01'], 'tocou num nível (abre a lista dele): a posição fecha');
  t2.clicar({ acao: 'lista' });
  assert.deepStrictEqual([t2.el('local').hidden, vista(t2)[2]], [true, '▸ Ver os produtos do nível 01'], 'recolher a lista não reabre a posição');
  /* o mesmo prédio aberto de novo (pela planta, pela lista, digitando): recolhida outra vez */
  t2.caixa.abrirPredio('A-02');
  assert.deepStrictEqual(vista(t2), ['A-02', null, '▸ Ver TODOS os produtos do prédio', null]);
  /* digitar prédio e rua no campo; o resto é produto */
  t2.el('fIr').value = 'a-3'; await t2.caixa.ir();
  assert.ok(t2.el('predio').innerHTML.includes('<span class="cod">A-03</span>') && t2.el('local').hidden);
  t2.el('fIr').value = 'g'; await t2.caixa.ir();
  assert.ok(t2.el('predio').innerHTML.includes('<span class="cod">Rua G</span>'));
  t2.pedidos.length = 0; t2.el('fIr').value = 'I'; t2.caixa.ir(); await folga();
  assert.ok(t2.pedidos.some((p) => p.caminho === '/buscar-produto'), '"I" não é rua (a planta não tem I): vira busca de produto');

  /* o PRODUTO: os lugares com Mover daqui; a planta acende onde ele está; fora do modo planta, ela desce pro resultado */
  const rotasProduto = {
    '/buscar-produto': () => ({ ok: true, produto: { sku: 'LIXA-80', nome: 'Lixa 80', ean: '789001' } }),
    '/localizacao-produto': () => ({ ok: true, sku: 'LIXA-80', total: 14, locais: PRODUTOS[0].locais, fila: {} }),
    '/contagem-saldo': () => ({ ok: true, saldo: 9 }),
    '/localizacao-mover': (p) => ({ ok: true, de: { endereco: p.corpo.de }, para: { endereco: p.corpo.para }, bling: { ok: true, localizacao: 'x' } }),
  };
  const t3 = montar({ rotas: rotasProduto });
  await folga();
  const prod = t3.el('produto'), rol = t3.el('plantaRolagem');
  let dentroNaTroca = 0;
  prod.aoTrocar = () => { if (rol.parentNode === t3.el('plantaProduto')) dentroNaTroca++; };
  t3.el('fIr').value = 'LIXA-80'; t3.caixa.ir(); await folga();
  assert.deepStrictEqual([...prod.innerHTML.matchAll(/class="lugar" data-l="(\d)"><span class="cod">([^<]+)<\/span><span class="q">(\d+)/g)].map((m) => m[2] + '=' + m[3]), ['A-02-03-01=10', 'A-03-01-02=4']);
  assert.deepStrictEqual(t3.plBotoes.filter((b) => b.attrs['aria-pressed'] === 'true').map((b) => b.dataset.predio).sort(), ['A-02', 'A-03'], 'acende onde ele está');
  assert.strictEqual(rol.parentNode, t3.el('casaPlanta'), 'no modo planta, a planta fica no lugar dela (já está à vista)');
  t3.clicar({ modo: 'bipar' });
  assert.strictEqual(rol.parentNode, t3.el('plantaProduto'), 'fora do modo planta, a planta desce pro resultado');
  assert.strictEqual(t3.el('plantaNovos').parentNode, t3.el('plantaProduto'), 'Codex #1088: a fila dos prédios acrescentados pelo painel vai junto (o acrescentado acende e abre ali)');
  t3.el('fIr').value = 'LIXA-80'; t3.caixa.ir(); await folga();
  assert.strictEqual(dentroNaTroca, 0, 'a planta sai do resultado ANTES de ele ser trocado (senão ia junto)');
  assert.strictEqual(rol.parentNode, t3.el('plantaProduto'));
  t3.clicar({ modo: 'planta' });
  assert.strictEqual(rol.parentNode, t3.el('casaPlanta'), 'o modo planta leva ela de volta');
  assert.strictEqual(t3.el('plantaNovos').parentNode, t3.el('casaPlanta'), 'e a fila dos acrescentados volta junto');
  /* De → Para do lugar 1 (A-03-01-02, 4): escolhendo na lista */
  t3.clicar({ acao: 'mover-prod', l: '1' });
  const sub = prod.querySelector('.lugar[data-l="1"] .sub');
  /* 01/12 (5) — o dono: "tira o número que já vem pré configurado puxando a quantidade total […] deixa a pessoa digitar":
     o campo nasce VAZIO; mandar sem digitar não move nada. 05/12 — "Nova Localização (bipar ou digitar), escreve só isso …
     Quantidade total a ser movida: e pronto, cabendo tudo numa única linha": os rótulos só com isso */
  assert.ok(sub.innerHTML.includes('<label class="quem">Quantidade total a ser movida:<br><input class="q" inputmode="numeric" autocomplete="off" placeholder="digite"></label>') && sub.querySelector('.q').value === '', 'o Quantas vazio');
  assert.ok(sub.innerHTML.includes('<label class="quem">Nova localização (bipar ou digitar)<br><input class="para" '), 'o destino do Mover daqui se chama Nova localização (01/12 (12); 05/12 só "bipar ou digitar")');
  sub.querySelector('.para').value = 'G-03-04-01'; t3.pedidos.length = 0;
  await t3.caixa.salvarMoverProduto(1);
  assert.ok(/digite a quantidade que vai mover \(1 a 4\)/.test(sub.querySelector('[data-m]').textContent) && !t3.pedidos.length, 'sem digitar a quantidade: não manda');
  sub.querySelector('.para').value = '';
  sub.querySelector('.sp').ouvintes.change({ target: { value: 'G-03' } });
  assert.ok(sub.querySelector('.spos').innerHTML.includes('value="G-03-05-01"') && sub.querySelector('.spos').innerHTML.indexOf('G-03-01-01') < sub.querySelector('.spos').innerHTML.indexOf('G-03-05-01'), 'o destino também do nível 01 pra cima');
  sub.querySelector('.spos').ouvintes.change({ target: { value: 'G-03-04-01' } });
  assert.strictEqual(sub.querySelector('.para').value, 'G-03-04-01', 'escolher preenche o destino');
  /* 01/12 (5) — a mesma lista do Mover da posição: leva pro "Quantas" com o número selecionado; aqui não há prédio já
     escolhido; e a posição de ORIGEM (A-03-01-02) não aparece entre os destinos do prédio dela */
  assert.deepStrictEqual([sub.querySelector('.q').focos, sub.querySelector('.q').selecoes, sub.querySelector('.sp').value], [1, 1, '']);
  assert.ok(sub.innerHTML.includes('<label class="quem escolha">ou escolha na lista<br><select class="sp" aria-label="Prédio de destino">'));
  sub.querySelector('.sp').ouvintes.change({ target: { value: 'A-03' } });
  assert.ok(sub.querySelector('.spos').innerHTML.includes('value="A-03-01-01"') && sub.querySelector('.spos').innerHTML.includes('value="A-03-02-02"') && !sub.querySelector('.spos').innerHTML.includes('value="A-03-01-02"'), 'a origem fora da lista');
  sub.querySelector('.q').value = '5'; t3.pedidos.length = 0;
  sub.querySelector('[data-m]').textContent = '';   /* (o aviso de antes — do "sem digitar" — não pode passar por este) */
  await t3.caixa.salvarMoverProduto(1);
  /* (o Mover pergunta antes de mandar: "nada foi mandado" não basta — a caixa também não pode ter aberto) */
  assert.ok(/digite a quantidade que vai mover \(1 a 4\)/.test(sub.querySelector('[data-m]').textContent) && !t3.pedidos.length && !t3.caixaAberta(), 'mais do que tem lá: não manda nem pergunta');
  sub.querySelector('.para').value = 'XYZ'; sub.querySelector('.q').value = '3';
  await t3.caixa.salvarMoverProduto(1);
  assert.ok(/posição de destino/.test(sub.querySelector('[data-m]').textContent) && !t3.pedidos.length, 'destino que não é posição: não manda');
  sub.querySelector('.para').value = 'LOC-G030401';
  /* (01/12 (9): o Mover pergunta antes — o estoquista toca no "Sim"; dois toques seguidos continuam sendo UM movimento) */
  const ma = (t3.caixa.salvarMoverProduto(1), t3.sim()), mb = (t3.caixa.salvarMoverProduto(1), t3.sim());
  await Promise.all([ma, mb]); await folga();
  assert.strictEqual(t3.pedidos.filter((p) => p.caminho === '/localizacao-mover').length, 1, 'dois cliques, um movimento');
  const mov = t3.pedidos.find((p) => p.caminho === '/localizacao-mover');
  assert.ok(/^[a-z0-9]{16,}$/.test(mov.corpo.envio), 'o movimento leva o envio dele: ' + mov.corpo.envio);
  assert.deepStrictEqual(Object.assign({}, mov.corpo, { envio: undefined }), { de: 'A-03-01-02', para: 'LOC-G030401', sku: 'LIXA-80', qtd: 3, envio: undefined }, 'bipou a etiqueta pequena: o servidor lê');
  /* 05/12 — O MOVER NÃO SE REPETE (achado da revisão do GPT): a resposta se perdeu (a rede caiu) e a pessoa manda de novo — o
     MESMO envio (o servidor reconhece e não move outra vez); deu certo, o próximo movimento igual leva outro envio */
  { let vez = 0; const vistos = [];
    const t4 = montar({ rotas: Object.assign({}, rotasProduto, { '/localizacao-mover': (p) => { vistos.push(p.corpo.envio); if (++vez === 1) throw new Error('Failed to fetch'); return rotasProduto['/localizacao-mover'](p); } }) });
    await folga(); t4.clicar({ modo: 'bipar' }); t4.el('fIr').value = 'LIXA-80'; t4.caixa.ir(); await folga();
    const preencher = () => { t4.clicar({ acao: 'mover-prod', l: '0' }); const s4 = t4.el('produto').querySelector('.lugar[data-l="0"] .sub'); s4.querySelector('.para').value = 'g-03-04-01'; s4.querySelector('.q').value = '2'; return s4; };
    let s4 = preencher();
    t4.caixa.salvarMoverProduto(0); await t4.sim(); await folga();
    assert.deepStrictEqual([s4.querySelector('[data-m]').textContent, vistos.length], ['⚠️ sem resposta do servidor — confira a internet do celular e tente de novo', 1], 'a 1ª ficou sem resposta (a tela pede pra tentar de novo)');
    s4.querySelector('.para').value = 'LOC-G030401';   /* (o mesmo destino, pela etiqueta pequena — Codex #1135) */
    t4.caixa.salvarMoverProduto(0); await t4.sim(); await folga();
    assert.ok(/^✅ 2 de LIXA-80/.test(t4.el('msgIr').textContent), t4.el('msgIr').textContent);
    assert.deepStrictEqual([vistos.length, vistos[1] === vistos[0]], [2, true], 'mandou de novo: o MESMO envio');
    s4 = preencher();
    t4.caixa.salvarMoverProduto(0); await t4.sim(); await folga();
    assert.deepStrictEqual([vistos.length, vistos[2] !== vistos[1], /^[a-z0-9]{16,}$/.test(vistos[2])], [3, true, true], 'deu certo: o próximo movimento igual é outro envio');
    /* outro movimento (outra quantidade) não aproveita o envio de um que falhou */
    vez = 0;
    const t5v = [];
    const t5 = montar({ rotas: Object.assign({}, rotasProduto, { '/localizacao-mover': (p) => { t5v.push(p.corpo.envio); throw new Error('Failed to fetch'); } }) });
    await folga(); t5.clicar({ modo: 'bipar' }); t5.el('fIr').value = 'LIXA-80'; t5.caixa.ir(); await folga();
    t5.clicar({ acao: 'mover-prod', l: '0' }); const s5 = t5.el('produto').querySelector('.lugar[data-l="0"] .sub');
    s5.querySelector('.para').value = 'G-03-04-01'; s5.querySelector('.q').value = '2';
    t5.caixa.salvarMoverProduto(0); await t5.sim(); await folga();
    s5.querySelector('.q').value = '1';
    t5.caixa.salvarMoverProduto(0); await t5.sim(); await folga();
    assert.deepStrictEqual([t5v.length, t5v[0] !== t5v[1]], [2, true], 'mudou a quantidade: é outro movimento');
    /* 23/12 (6g4 — D22) — o "Mover daqui" do lugar com 📦 CAIXAS FECHADAS E SOLTAS do produto: o quadro pergunta O QUE VAI (lib/checkout/
       painel/soltas-mover-galpao); sem escolher não manda; o pedido leva a `forma`; caixas e soltas (a mesma quantidade) não são o mesmo
       movimento — o envio de um que falhou não serve pro outro; "tudo" vai com a quantidade do lugar e sem `forma`; a recusa de quem
       mudou (`tem`) busca o produto de novo */
    { const mistos = [{ endereco: 'A-03-01-01', qtd: 42, master: true, por_caixa: 10, soltas: 12 }, { endereco: 'A-03-01-02', qtd: 4 }];
      const t6v = []; let falha = true, recusa = null, buscas = 0;
      const t6 = montar({ rotas: Object.assign({}, rotasProduto, { '/localizacao-produto': () => { buscas++; return { ok: true, sku: 'LIXA-80', total: 46, locais: mistos, fila: {} }; },
        '/localizacao-mover': (p) => { t6v.push(p.corpo); if (recusa) return Object.assign({ _st: 400 }, recusa); if (falha) throw new Error('Failed to fetch'); return rotasProduto['/localizacao-mover'](p); } }) });
      await folga(); t6.clicar({ modo: 'bipar' }); t6.el('fIr').value = 'LIXA-80'; t6.caixa.ir(); await folga();
      const abrir = (l) => { t6.clicar({ acao: 'mover-prod', l: String(l) }); return t6.el('produto').querySelector('.lugar[data-l="' + l + '"] .sub'); };
      let s6 = abrir(1);
      assert.ok(!s6.innerHTML.includes('class="oque"'), 'o lugar de sempre: sem o "O que vai"');
      s6 = abrir(0);
      assert.ok(s6.innerHTML.includes('<label class="quem oque-mover"><span>O que vai:</span><select class="oque"') && s6.innerHTML.includes('<option value="caixas">📦 caixas (3 de 10)</option><option value="soltas">🧩 soltas (12)</option><option value="tudo">tudo (42)</option>') &&
        s6.innerHTML.indexOf('class="oque"') < s6.innerHTML.indexOf('class="q"'), 'o lugar misto: o "O que vai" antes da quantidade');
      s6.querySelector('.para').value = 'G-03-04-01'; s6.querySelector('.q').value = '10';
      await t6.caixa.salvarMoverProduto(0);
      assert.ok(/escolha o que vai: 📦 caixas fechadas, 🧩 soltas ou tudo \(aqui são 3 caixas de 10 e 12 soltas\)/.test(s6.querySelector('[data-m]').textContent) && !t6v.length && !t6.caixaAberta(), 'sem escolher: não pergunta nem manda — ' + s6.querySelector('[data-m]').textContent);
      /* dez SOLTAS: falha (sem resposta); depois a CAIXA de dez — outro movimento, outro envio */
      s6.querySelector('.oque').value = 'soltas';
      t6.caixa.salvarMoverProduto(0); await t6.sim(); await folga();
      s6.querySelector('.oque').value = 'caixas';
      t6.caixa.salvarMoverProduto(0); await t6.sim(); await folga();
      assert.deepStrictEqual([t6v.map((c) => [c.de, c.qtd, c.forma]), t6v[0].envio !== t6v[1].envio], [[['A-03-01-01', 10, 'soltas'], ['A-03-01-01', 10, 'caixas']], true], 'a forma vai no pedido; caixas e soltas não usam o mesmo envio');
      /* tudo: a quantidade do lugar (o campo vazio), sem a forma */
      falha = false; t6v.length = 0; s6.querySelector('.oque').value = 'tudo'; s6.querySelector('.q').value = '';
      t6.caixa.salvarMoverProduto(0); await t6.sim(); await folga();
      assert.deepStrictEqual([t6v.map((c) => [c.qtd, 'forma' in c]), /^✅ 42 de LIXA-80 \(tudo: 📦 3 caixas de 10 e 🧩 12 soltas\)/.test(t6.el('msgIr').textContent)], [[[42, false]], true], t6.el('msgIr').textContent);
      /* a recusa de quem mudou: o produto de novo, com o aviso */
      s6 = abrir(1); s6.querySelector('.para').value = 'G-03-04-01'; s6.querySelector('.q').value = '2'; t6v.length = 0;
      recusa = { ok: false, erro: 'em A-03-01-02 este produto está em 1 📦 caixa(s) fechada(s) de 2 e 2 solta(s) — diga o que vai: caixas fechadas ou soltas (ou mova tudo)', tem: { caixas: 1, por_caixa: 2, soltas: 2 } };
      const b0 = buscas;
      t6.caixa.salvarMoverProduto(1); await t6.sim(); await folga();
      assert.deepStrictEqual([t6v.length, buscas - b0, /^⚠️ LIXA-80: em A-03-01-02 este produto está em 1 📦 caixa/.test(t6.el('msgIr').textContent)], [1, 1, true], 'a recusa com `tem`: o produto de novo — ' + t6.el('msgIr').textContent); }
    /* (Codex #1135) a posição como o servidor lê: a etiqueta pequena, o código com ou sem zero e o LOC- são a mesma posição */
    assert.deepStrictEqual(['LOC-G030401', 'loc-g-3-4-1', ' G-3-04-1 ', 'g-03-04-01', 'LOC-AB120305', 'xyz 9'].map((x) => t5.caixa.posicaoCanonica(x)),
      ['G-03-04-01', 'G-03-04-01', 'G-03-04-01', 'G-03-04-01', 'AB-12-03-05', 'XYZ 9']);
    /* (Codex #1135) o mesmo SKU de OUTRA dona (a busca trouxe o da GOOD, depois o da Girassol): o mesmo movimento é outro movimento */
    let daGood = true; const t6v = [];
    const t6 = montar({ rotas: Object.assign({}, rotasProduto, {
      '/buscar-produto': () => ({ ok: true, produto: Object.assign({ sku: 'LIXA-80', nome: 'Lixa 80', ean: '789001' }, daGood ? { empresa: 'good', empresa_nome: 'GOOD' } : {}) }),
      '/localizacao-mover': (p) => { t6v.push(p.corpo); throw new Error('Failed to fetch'); } }) });
    await folga(); t6.clicar({ modo: 'bipar' });
    const moverP = async () => { t6.el('fIr').value = 'LIXA-80'; t6.caixa.ir(); await folga(); t6.clicar({ acao: 'mover-prod', l: '0' });
      const s6 = t6.el('produto').querySelector('.lugar[data-l="0"] .sub'); s6.querySelector('.para').value = 'G-03-04-01'; s6.querySelector('.q').value = '2';
      t6.caixa.salvarMoverProduto(0); await t6.sim(); await folga(); };
    await moverP(); daGood = false; await moverP();
    assert.deepStrictEqual([t6v.length, t6v[0].empresa, t6v[1].empresa, t6v[0].envio !== t6v[1].envio], [2, 'good', undefined, true], 'o mesmo SKU de outra dona: outro movimento'); }
  assert.ok(/^✅ 3 de LIXA-80: A-03-01-02 → LOC-G030401/.test(t3.el('msgIr').textContent));
  assert.ok(t3.pedidos.filter((p) => p.caminho === '/localizacao-produto').length && t3.pedidos.some((p) => p.caminho === '/localizacao-tudo'), 'o produto e o inventário de novo');

  /* moveu, mas o produto não recarregou: as quantidades velhas saem da tela com o formulário — mandar de novo não move de
     novo; o inventário recarrega mesmo assim (Codex #1034) */
  let np = 0;
  const t3b = montar({ rotas: Object.assign({}, rotasProduto, { '/localizacao-produto': (p) => (++np === 1 ? rotasProduto['/localizacao-produto'](p) : { ok: false, erro: 'caiu a rede' }) }) });
  await folga();
  t3b.clicar({ modo: 'bipar' });
  t3b.el('fIr').value = 'LIXA-80'; t3b.caixa.ir(); await folga();
  t3b.clicar({ acao: 'mover-prod', l: '0' });
  const sub0 = t3b.el('produto').querySelector('.lugar[data-l="0"] .sub');
  sub0.querySelector('.para').value = 'G-03-04-01'; sub0.querySelector('.q').value = '2';
  const tudoAntes = t3b.pedidos.filter((p) => p.caminho === '/localizacao-tudo').length;
  t3b.caixa.salvarMoverProduto(0); await t3b.sim(); await folga();
  assert.ok(/^✅ 2 de LIXA-80: A-02-03-01 → G-03-04-01 · ⚠️ não consegui atualizar as quantidades \(caiu a rede\)/.test(t3b.el('msgIr').textContent), t3b.el('msgIr').textContent);
  assert.deepStrictEqual([t3b.el('produto').hidden, t3b.el('produto').innerHTML, t3b.el('plantaRolagem').parentNode === t3b.el('casaPlanta'), t3b.plBotoes.filter((b) => b.attrs['aria-pressed'] === 'true').length],
    [true, '', true, 0], 'os números velhos saíram; a planta voltou pro lugar dela, apagada');
  await t3b.caixa.salvarMoverProduto(0); await folga();
  assert.strictEqual(t3b.pedidos.filter((p) => p.caminho === '/localizacao-mover').length, 1, 'mandar de novo não move de novo');
  assert.ok(t3b.pedidos.filter((p) => p.caminho === '/localizacao-tudo').length > tudoAntes, 'o inventário recarrega mesmo assim');

  /* ═══ a VEZ DA TELA (Codex #1034): o que termina depois que o estoquista saiu daquela tela não quebra, não puxa ele de
     volta, e a gravação recarrega o inventário e avisa em cima ═══ */
  const verCod = (p) => ({ ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 2 }, itens: [{ sku: 'DISCO-115', qtd: 7, fila: {} }] });
  const caminhosDesde = (t, n) => t.pedidos.slice(n).map((p) => p.caminho);
  { /* contei gravando; abriu o G-03 no meio */
    const t = montar({ segurar: (p) => p.caminho === '/localizacao-definir', rotas: { '/localizacao-ver': verCod, '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    t.el('local').querySelector('.item[data-i="0"] .sub').querySelector('.qmasterN').checked = true; t.el('local').querySelector('.item[data-i="0"] .sub').querySelector('.qc').value = '5';
    const g = t.caixa.gravarContei(0); await folga();
    t.caixa.abrirPredio('G-03');
    const n0 = t.pedidos.length;
    t.pedidos.find((p) => p.caminho === '/localizacao-definir').soltar(); await g; await folga();
    assert.deepStrictEqual([t.el('msgIr').textContent, t.el('msgIr').className, caminhosDesde(t, n0).includes('/localizacao-ver'), caminhosDesde(t, n0).includes('/localizacao-tudo'), t.el('predio').innerHTML.includes('<span class="cod">G-03</span>')],
      ['✅ DISCO-115: 5 em A-02-01-02', 'msg ok', false, true, true], 'gravou longe: avisa em cima, inventário de novo, fica no G-03'); }
  { /* e quando a gravação FALHA depois que ele saiu: o erro em cima, dizendo de qual posição */
    const t = montar({ segurar: (p) => p.caminho === '/localizacao-definir', rotas: { '/localizacao-ver': verCod, '/localizacao-definir': () => ({ ok: false, erro: 'Bling fora' }) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    t.el('local').querySelector('.item[data-i="0"] .sub').querySelector('.qmasterN').checked = true; t.el('local').querySelector('.item[data-i="0"] .sub').querySelector('.qc').value = '5';
    const g = t.caixa.gravarContei(0); await folga();
    t.caixa.abrirPredio('G-03');
    t.pedidos.find((p) => p.caminho === '/localizacao-definir').soltar(); await g; await folga();
    assert.deepStrictEqual([t.el('msgIr').textContent, t.el('msgIr').className], ['⚠️ A-02-01-02: Bling fora', 'msg erro']); }
  { /* duas posições bipadas em seguida: a resposta da 1ª chegando por último não volta pra ela */
    const t = montar({ segurar: (p) => p.caminho === '/localizacao-ver', rotas: { '/localizacao-ver': verCod } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); t.clicar({ acao: 'abrir', end: 'G-03-02-01' }); await folga();
    const [a, b] = t.pedidos.filter((p) => p.caminho === '/localizacao-ver');
    b.soltar(); await folga(); a.soltar(); await folga();
    assert.ok(t.el('local').innerHTML.includes('<span class="cod">G-03-02-01</span>') && t.el('predio').innerHTML.includes('<span class="cod">G-03</span>'), 'a resposta velha não puxa de volta'); }
  { /* Codex #1095: tocou numa posição e, antes da resposta, na lista de TODOS os produtos do prédio (ou num nível) — a posição
       que chega depois não abre por cima da lista (um ou outro: vale o último toque) */
    for (const toque of [{ acao: 'lista' }, { acao: 'nivel', nivel: '1' }]) {
      const t = montar({ segurar: (p) => p.caminho === '/localizacao-ver', rotas: { '/localizacao-ver': verCod } }); await folga();
      t.caixa.abrirPredio('A-02'); t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
      t.clicar(toque);
      t.pedidos.filter((p) => p.caminho === '/localizacao-ver').pop().soltar(); await folga();
      assert.deepStrictEqual([t.el('local').innerHTML, /^▾ Esconder os produtos d/.test(vista(t)[2])], ['', true], JSON.stringify(toque) + ': a posição que chegou depois não fecha a lista'); } }
  { /* buscou um produto pra lançar na A-02-01-02 e bipou a G-03-02-01 antes da resposta: o produto não aparece pra lançar na G-03 */
    const t = montar({ segurar: (p) => p.caminho === '/buscar-produto', rotas: { '/localizacao-ver': verCod, '/buscar-produto': () => ({ ok: true, produto: { sku: 'LIXA-80', nome: 'Lixa 80' } }), '/contagem-saldo': () => ({ ok: true, saldo: 1 }) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    t.el('fAdd').value = 'LIXA-80'; const bp = t.caixa.buscarProduto(); await folga();
    t.clicar({ acao: 'abrir', end: 'G-03-02-01' }); await folga();
    t.pedidos.find((p) => p.caminho === '/buscar-produto').soltar(); await bp; await folga();
    /* (03/12: o card de lançar é reconhecido pelo campo da quantidade — o rótulo mudou de "Quantidade" pra "Qtd." no #1096 e
       a conferência antiga passava por qualquer coisa) */
    assert.ok(!t.el('escolha').innerHTML.includes('id="fQtd"') && t.el('local').innerHTML.includes('<span class="cod">G-03-02-01</span>'), 'a busca velha não vira lançamento na posição nova'); }
  { /* buscou um produto e tocou no A-03 antes da resposta: o produto não aparece por cima */
    const t = montar({ segurar: (p) => p.caminho === '/localizacao-produto', rotas: rotasProduto }); await folga();
    t.el('fIr').value = 'LIXA-80'; const indo = t.caixa.ir(); await folga();
    t.caixa.abrirPredio('A-03');
    t.pedidos.find((p) => p.caminho === '/localizacao-produto').soltar(); await indo; await folga();
    assert.ok(t.el('produto').innerHTML === '' && t.el('predio').innerHTML.includes('<span class="cod">A-03</span>'), 'o produto velho não aparece'); }
  { /* De → Para do produto; tocou numa rua antes de o servidor responder: avisa em cima, não volta pro produto */
    const t = montar({ segurar: (p) => p.caminho === '/localizacao-mover', rotas: rotasProduto }); await folga();
    t.el('fIr').value = 'LIXA-80'; await t.caixa.ir(); await folga();
    t.clicar({ acao: 'mover-prod', l: '1' });
    const sb = t.el('produto').querySelector('.lugar[data-l="1"] .sub'); sb.querySelector('.para').value = 'G-03-04-01'; sb.querySelector('.q').value = '3';
    t.caixa.salvarMoverProduto(1); const mv = t.sim(); await folga();
    t.el('mapa').ouvintes.click(toque({ grupo: 'G:todos' }));
    const n0 = t.pedidos.length;
    t.pedidos.find((p) => p.caminho === '/localizacao-mover').soltar(); await mv; await folga();
    assert.deepStrictEqual([t.el('msgIr').textContent, caminhosDesde(t, n0).includes('/localizacao-produto'), caminhosDesde(t, n0).includes('/localizacao-tudo'), t.el('predio').innerHTML.includes('<span class="cod">Rua G</span>')],
      ['✅ 3 de LIXA-80: A-03-01-02 → G-03-04-01', false, true, true]); }
  { /* … e se ele sai enquanto o PRODUTO recarrega depois do movimento: avisa o movimento, sem apagar a tela nova */
    let np2 = 0;
    const t = montar({ segurar: (p) => p.caminho === '/localizacao-produto' && np2 >= 1, rotas: Object.assign({}, rotasProduto, { '/localizacao-produto': (p) => { np2++; return rotasProduto['/localizacao-produto'](p); } }) }); await folga();
    t.el('fIr').value = 'LIXA-80'; await t.caixa.ir(); await folga();
    t.clicar({ acao: 'mover-prod', l: '1' });
    const sb = t.el('produto').querySelector('.lugar[data-l="1"] .sub'); sb.querySelector('.para').value = 'G-03-04-01'; sb.querySelector('.q').value = '3';
    t.caixa.salvarMoverProduto(1); const mv = t.sim(); await folga();
    t.caixa.abrirPredio('A-03');
    t.pedidos.filter((p) => p.caminho === '/localizacao-produto')[1].soltar(); await mv; await folga();
    assert.deepStrictEqual([t.el('msgIr').textContent, t.el('predio').innerHTML.includes('<span class="cod">A-03</span>')], ['✅ 3 de LIXA-80: A-03-01-02 → G-03-04-01', true]); }

  { /* digitou "a-2" antes de a planta chegar e bipou a G-03-02-01 em seguida: a planta chegando não troca a posição pelo prédio digitado antes */
    const t = montar({ segurar: (p) => p.caminho === '/enderecos-planta', rotas: { '/localizacao-ver': verCod } }); await folga();
    t.el('fIr').value = 'a-2'; const indo = t.caixa.ir(); await folga();
    t.clicar({ acao: 'abrir', end: 'G-03-02-01' }); await folga();
    t.pedidos.find((p) => p.caminho === '/enderecos-planta').soltar(); await indo; await folga();
    assert.ok(!t.el('local').hidden && t.el('local').innerHTML.includes('<span class="cod">G-03-02-01</span>') && t.el('predio').innerHTML.includes('<span class="cod">G-03</span>'), 'fica a posição bipada por último, com o prédio dela'); }
  { /* contei gravando na A-02-01-02; foi pra G-03-02-01 e mandou outro contei antes de o 1º voltar: o 2º NÃO foi — avisa (não some calado); depois vai */
    const t = montar({ segurar: (p) => p.caminho === '/localizacao-definir' && p.corpo.codigo === 'A-02-01-02', rotas: { '/localizacao-ver': verCod, '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    t.el('local').querySelector('.item[data-i="0"] .sub').querySelector('.qmasterN').checked = true; t.el('local').querySelector('.item[data-i="0"] .sub').querySelector('.qc').value = '5';
    const g1 = t.caixa.gravarContei(0); await folga();
    const g1b = t.caixa.gravarContei(0); await g1b;
    assert.strictEqual(t.el('msgIr').textContent, '', 'Enter de novo na MESMA tela: calado, como sempre');
    t.clicar({ acao: 'abrir', end: 'G-03-02-01' }); await folga();
    t.el('local').querySelector('.item[data-i="0"] .sub').querySelector('.qmasterN').checked = true; t.el('local').querySelector('.item[data-i="0"] .sub').querySelector('.qc').value = '9';
    await t.caixa.gravarContei(0);
    assert.deepStrictEqual([t.pedidos.filter((p) => p.caminho === '/localizacao-definir').length, /^⏳ ainda gravando o lançamento anterior — este NÃO foi/.test(t.el('msgIr').textContent)], [1, true]);
    t.pedidos.find((p) => p.caminho === '/localizacao-definir').soltar(); await g1; await folga();
    assert.strictEqual(t.el('msgIr').textContent, '✅ DISCO-115: 5 em A-02-01-02');
    await t.caixa.gravarContei(0); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-definir').map((p) => p.corpo.codigo + '=' + p.corpo.qtd), ['A-02-01-02=5', 'G-03-02-01=9'], 'mandou de novo: foi'); }
  { /* "Tentar de novo" do Bling voltando DEPOIS de outro lançamento mostrar o Bling dele: fica o mais novo */
    const t = montar({ segurar: (p) => p.caminho === '/localizacao-bling', rotas: { '/localizacao-bling': () => ({ ok: true, bling: { ok: true, localizacao: 'VELHA' } }) } }); await folga();
    const r1 = t.caixa.resubir('SKU-A'); await folga();
    t.caixa.mostrarBling('SKU-B', { ok: true, localizacao: 'G-03-02-01' });
    t.pedidos.find((p) => p.caminho === '/localizacao-bling').soltar(); await r1; await folga();
    assert.strictEqual(t.el('bling').textContent, '✅ Bling: SKU-B → G-03-02-01');
    const r2 = t.caixa.resubir('SKU-A'); await folga();
    t.pedidos.filter((p) => p.caminho === '/localizacao-bling')[1].soltar(); await r2; await folga();
    assert.strictEqual(t.el('bling').textContent, '✅ Bling: SKU-A → VELHA', 'sem nada mais novo: mostra o resultado'); }
  /* ═══ 01/12 — pedidos do dono, do celular ═══ */
  { /* "se eu clico de novo nela, faz des-selecionar; hoje ela fica selecionada infinita": tocar de novo FECHA */
    const t = montar({ rotas: { '/localizacao-ver': verCod } }); await folga();
    const acesos = () => t.plBotoes.filter((b) => b.attrs['aria-pressed'] === 'true').map((b) => b.dataset.predio).sort();
    t.el('planta').ouvintes.click(toque({ predio: 'A-02' }));
    assert.deepStrictEqual([t.el('predio').hidden, acesos()], [false, ['A-02']]);
    t.el('planta').ouvintes.click(toque({ predio: 'A-02' }));
    assert.deepStrictEqual([t.el('predio').hidden, t.el('predio').innerHTML, acesos()], [true, '', []], 'tocou de novo: fechou e apagou');
    t.el('planta').ouvintes.click(toque({ predio: 'A-03' })); t.el('planta').ouvintes.click(toque({ predio: 'A-02' }));
    assert.ok(!t.el('predio').hidden && t.el('predio').innerHTML.includes('<span class="cod">A-02</span>'), 'tocar em OUTRO prédio troca, não fecha');
    /* com uma posição aberta dentro dele: fecha os dois */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.ok(!t.el('local').hidden && acesos().join() === 'A-02');
    t.el('planta').ouvintes.click(toque({ predio: 'A-02' }));
    assert.deepStrictEqual([t.el('predio').hidden, t.el('local').hidden, t.el('local').innerHTML, acesos()], [true, true, '', []], 'fecha o prédio e a posição');
    /* a rua: de novo fecha; outro lado troca; a rua digitada no campo também fecha no toque */
    t.el('mapa').ouvintes.click(toque({ grupo: 'G:todos' })); assert.ok(acesos().length > 1 && !t.el('predio').hidden);
    t.el('mapa').ouvintes.click(toque({ grupo: 'G:todos' })); assert.deepStrictEqual([t.el('predio').hidden, acesos()], [true, []], 'a rua de novo: fecha');
    t.el('mapa').ouvintes.click(toque({ grupo: 'G:todos' })); t.el('mapa').ouvintes.click(toque({ grupo: 'G:impar' }));
    assert.ok(!t.el('predio').hidden && t.el('predio').innerHTML.includes('Rua G · esquerda (ímpares)'), 'outro lado da rua troca, não fecha');
    t.el('mapa').ouvintes.click(toque({ predio: 'G-03' })); t.el('mapa').ouvintes.click(toque({ grupo: 'G:impar' }));
    assert.ok(!t.el('predio').hidden && t.el('predio').innerHTML.includes('Rua G · esquerda (ímpares)'), 'da rua pro prédio e de volta pra rua: abre a rua');
    t.el('fIr').value = 'g'; await t.caixa.ir(); assert.ok(t.el('predio').innerHTML.includes('<span class="cod">Rua G</span>'));
    t.el('planta').ouvintes.click(toque({ grupo: 'G:todos' })); assert.strictEqual(t.el('predio').hidden, true, 'a rua aberta pelo campo fecha no toque no nome dela'); }
  { /* "seria legal clicar e já ver o card expandindo logo abaixo de onde cliquei, sem ter que descer tudo": no ☰ Mapa o
       card (prédio + posição) vai pra baixo da fileira tocada; fora do mapa volta pro lugar de sempre */
    const t = montar({ rotas: { '/localizacao-ver': verCod } }); await folga();
    const det = t.el('detalhe'), casa = t.el('casaDetalhe'), fA = new El('lado A ímpar'), fG = new El('cabeçalho da rua G');
    const emCasa = () => det.parentNode === casa && !det.depoisDe;
    assert.ok(emCasa(), 'nasce no lugar de sempre');
    t.clicar({ modo: 'mapa' });
    t.el('mapa').ouvintes.click(toque({ predio: 'A-03' }, { fileira: fA }));
    assert.ok(det.depoisDe === fA && det.rolou === 1 && t.el('predio').innerHTML.includes('<span class="cod">A-03</span>'), 'embaixo da fileira tocada, à vista');
    /* a posição aberta pelo card continua ali (pra contar e mover sem descer a tela) */
    t.clicar({ acao: 'abrir', end: 'A-03-01-02' }, { dentroDe: det }); await folga();
    assert.ok(det.depoisDe === fA && !t.el('local').hidden && t.el('local').innerHTML.includes('A-03-01-02'));
    /* um botão do card (que está DENTRO do mapa) não é um toque no mapa */
    t.el('mapa').ouvintes.click(toque({ predio: 'A-05' }, { dentroDe: det, fileira: fG }));
    assert.ok(det.depoisDe === fA && t.el('predio').innerHTML.includes('<span class="cod">A-03</span>'), 'clique dentro do card não troca de prédio');
    /* outra fileira: o card vai pra lá; abrir um prédio pela lista da rua (dentro do card) fica lá */
    t.el('mapa').ouvintes.click(toque({ grupo: 'G:todos' }, { fileira: fG }));
    assert.ok(det.depoisDe === fG && t.el('predio').innerHTML.includes('<span class="cod">Rua G</span>'));
    t.clicar({ acao: 'abrir-predio', predio: 'G-03' }, { dentroDe: det });
    assert.ok(det.depoisDe === fG && t.el('predio').innerHTML.includes('<span class="cod">G-03</span>'));
    /* sair do ☰ Mapa: volta pro lugar de sempre (senão sumia junto com o painel) */
    t.clicar({ modo: 'planta' }); assert.ok(emCasa() && !t.el('predio').hidden, 'trocou de modo: o card volta');
    const noMapa = () => { t.clicar({ modo: 'mapa' }); t.el('mapa').ouvintes.click(toque({ predio: 'A-05' }, { fileira: fA })); assert.ok(det.depoisDe === fA); };
    noMapa(); t.el('fIr').value = 'a-2'; await t.caixa.ir(); assert.ok(emCasa() && t.el('predio').innerHTML.includes('<span class="cod">A-02</span>'), 'bipado/digitado: no lugar de sempre');
    noMapa(); t.el('sPredio').value = 'G-03'; t.el('sPredio').ouvintes.change(); assert.ok(emCasa(), 'escolhido na lista de prédios');
    noMapa(); t.el('sPredio').value = 'G-03'; t.el('sPos').value = 'N:2'; t.el('sPos').ouvintes.change(); assert.ok(emCasa(), 'escolhido na lista de posições');
    noMapa(); t.clicar({ acao: 'abrir', end: 'G-03-02-01' }); await folga(); assert.ok(emCasa(), 'aberto pelo "todo o estoque" / pelo produto (fora do card)');
    noMapa(); t.clicar({ acao: 'abrir-predio', predio: 'G-03' }); assert.ok(emCasa(), 'prédio aberto de fora do card');
    noMapa(); const r0 = det.rolou, p0 = t.el('predio').rolou || 0; t.el('planta').ouvintes.click(toque({ predio: 'A-07' }));
    assert.ok(emCasa() && det.rolou === r0 && t.el('predio').rolou === p0 + 1 && t.el('predio').rolouOpc.block === 'start', 'tocado na planta: embaixo dela, e a tela desce pro card do prédio');
    noMapa(); t.el('mapa').ouvintes.click(toque({ predio: 'A-05' }, { fileira: fA })); assert.ok(emCasa() && t.el('predio').hidden, 'fechou (tocou de novo): o card volta vazio'); }
  { /* 01/12 (6) — o dono, no notebook: "tenta fazer a planta caber na tela. sem precisar rolar pra baixo. tem como? e
       deixar ela mais larga também". Na tela larga a planta cabe no que SOBRA da 1ª tela (a janela menos onde ela começa
       na página e a folga do fim): achata o que precisar (até 87%, com as letras do tamanho de sempre), o resto encolhe
       tudo junto, e ela estica pros lados (até 160%) na largura que sobra. A tela dele: janela de 2194 × 1173, a planta
       começando a 308 da página, 2128 de largura no card */
    const t = montar({ janela: 2194, alturaJanela: 1173, largura: 2128, topoPlanta: 308, guardado: { localizacao_modo: 'planta' } }); await folga();
    const des = t.caixa.document.querySelector('#planta .pl-desenho'), livre = 1173 - 308 - 64, k = livre / 947 / 0.87;
    const tam = () => [des.style['--ex'], des.style['--ey'], des.style.transform, t.el('planta').style.width, t.el('planta').style.height];
    assert.deepStrictEqual(tam(), ['1.6', '0.87', 'scale(' + k + ') translate(' + (-48 * 1.6) + 'px,' + (-128 * 0.87) + 'px)', Math.round(1146 * 1.6 * k) + 'px', livre + 'px'], 'cabe na altura que sobra; mais larga');
    assert.ok(k > 0.97 && k < 0.98 && Math.round(1146 * 1.6 * k) > 1146 * 1.5, 'as letras quase do tamanho natural; bem mais larga que os 1146 de antes');
    assert.deepStrictEqual([t.el('zoomMenos').disabled, t.el('zoomMais').disabled, t.el('zoomInteira').attrs['aria-pressed']], [true, false, 'true'], '"ver inteira" é isso: − não tem mais pra onde ir');
    /* a página rolada não muda a conta (o topo é o da PÁGINA, não o da janela) */
    t.janela.pageYOffset = 200; t.el('planta').janela = t.janela; t.ouvJan.resize();
    assert.strictEqual(t.el('planta').style.height, livre + 'px', 'rolar não muda o tamanho');
    t.janela.pageYOffset = 0;
    /* + aumenta tudo junto a partir dali (o que estica vai diminuindo, até a planta ocupar a largura e rolar de lado) */
    t.clicar({ acao: 'zoom', zoom: 'mais' });
    const k2 = Math.round(k * 1.25 * 100) / 100;
    assert.deepStrictEqual(tam(), [String(2128 / 1146 / k2), '0.87', 'scale(' + k2 + ') translate(' + (-48 * (2128 / 1146 / k2)) + 'px,' + (-128 * 0.87) + 'px)', '2128px', Math.round(947 * 0.87 * k2) + 'px'], 'zoom: a largura do card, mais alta que a tela');
    t.clicar({ acao: 'zoom', zoom: 'menos' });
    assert.deepStrictEqual([tam()[4], t.guardado.galpao_planta_zoom], [livre + 'px', undefined], '− volta pro "cabe na tela" (14/12: o zoom do Mapeamento não é guardado no navegador)');
    /* 14/12 — o zoom guardado (o de antes, ou o da tela de Endereços) não vale aqui: abre com o galpão inteiro */
    const au = montar({ janela: 2194, alturaJanela: 1173, largura: 2128, topoPlanta: 308, guardado: { localizacao_modo: 'planta', galpao_planta_zoom: '1.6' } }); await folga();
    assert.deepStrictEqual([au.el('planta').style.height, au.el('zoomInteira').attrs['aria-pressed']], [livre + 'px', 'true'], 'o zoom guardado não vale: cabe na tela');
    /* janela folgada (mais alta que a planta): nada achata, e ela CRESCE além do tamanho natural (até 160%) */
    const gr = montar({ janela: 3840, alturaJanela: 2000, largura: 3700, topoPlanta: 308, guardado: { localizacao_modo: 'planta' } }); await folga();
    const dg = gr.caixa.document.querySelector('#planta .pl-desenho');
    assert.deepStrictEqual([dg.style['--ey'], dg.style['--ex'], dg.style.transform, gr.el('planta').style.height], ['1', '1.6', 'scale(1.6) translate(' + (-48 * 1.6) + 'px,-128px)', Math.round(947 * 1.6) + 'px']);
    /* notebook pequeno (1366 × 650): embaixo do título não dá pra caber legível — ela ganha UMA TELA inteira (a pessoa
       rola até a planta e vê o galpão todo) */
    const nb = montar({ janela: 1366, alturaJanela: 650, largura: 1300, topoPlanta: 308, guardado: { localizacao_modo: 'planta' } }); await folga();
    assert.deepStrictEqual([nb.el('planta').style.height, nb.el('planta').style.width, nb.caixa.document.querySelector('#planta .pl-desenho').style['--ey']], [(650 - 64) + 'px', '1300px', '0.87']);
    /* janela baixinha (não cabe nem numa tela, legível) e tela estreita (celular, tablet em pé): como era — só a largura */
    const bx = montar({ janela: 1366, alturaJanela: 480, largura: 1300, topoPlanta: 308, guardado: { localizacao_modo: 'planta' } }); await folga();
    assert.deepStrictEqual([bx.el('planta').style.height, bx.caixa.document.querySelector('#planta .pl-desenho').style['--ey'], bx.caixa.document.querySelector('#planta .pl-desenho').style['--ex']], ['947px', '1', String(1300 / 1146)]);
    const ce = montar({ janela: 899, alturaJanela: 1173, largura: 860, topoPlanta: 308, guardado: { localizacao_modo: 'planta' } }); await folga();
    assert.deepStrictEqual([ce.el('planta').style.height, ce.caixa.document.querySelector('#planta .pl-desenho').style['--ey'], ce.caixa.document.querySelector('#planta .pl-desenho').style.transform], [Math.round(947 * 860 / 1146) + 'px', '1', 'scale(' + (860 / 1146) + ') translate(-48px,-128px)']); }
  { /* "faz um jeito de eu conseguir dar um zoom out na planta e ver o mapa todo; hoje só deixa dar zoom in" — e (14/12) "faz o mapa
       começar como se estivesse clicado [n]o botão amarelo, pois tá vindo abrindo com um leve zoom": abre com o galpão inteiro */
    const t = montar({ largura: 360 }); await folga();
    const des = t.caixa.document.querySelector('#planta .pl-desenho'), escala = () => Number(/^scale\(([\d.]+)\)/.exec(des.style.transform)[1]);
    assert.deepStrictEqual([escala(), t.el('planta').style.width, t.el('zoomMenos').disabled, t.el('zoomMais').disabled, t.el('zoomInteira').attrs['aria-pressed']], [360 / 1146, '360px', true, false, 'true'],
      'celular: abre com o galpão inteiro na largura da tela (o ⤢ aceso), sem o leve zoom de 55%');
    for (let i = 0; i < 3; i++) t.clicar({ acao: 'zoom', zoom: 'mais' });
    t.clicar({ acao: 'zoom', zoom: 'inteira' });
    assert.deepStrictEqual([escala(), t.el('planta').style.width, t.el('zoomMenos').disabled, t.el('zoomInteira').attrs['aria-pressed'], t.guardado.galpao_planta_zoom], [360 / 1146, '360px', true, 'true', undefined], 'três + e o ⤢: volta direto pro galpão inteiro (e nada é guardado)');
    t.el('plantaRolagem').clientWidth = 720; t.ouvJan.resize();
    assert.strictEqual(escala(), 720 / 1146, '"inteira" acompanha a largura (celular deitado)');
    t.el('plantaRolagem').clientWidth = 360; t.ouvJan.resize();
    t.clicar({ acao: 'zoom', zoom: 'mais' });
    assert.deepStrictEqual([escala(), t.guardado.galpao_planta_zoom, t.el('zoomInteira').attrs['aria-pressed'], t.el('zoomMenos').disabled], [0.39, undefined, 'false', false]);
    t.clicar({ acao: 'zoom', zoom: 'menos' });
    assert.deepStrictEqual([escala(), t.el('zoomInteira').attrs['aria-pressed']], [360 / 1146, 'true'], 'voltou pra largura da tela');
    for (let i = 0; i < 12; i++) t.clicar({ acao: 'zoom', zoom: 'mais' });
    assert.deepStrictEqual([escala(), t.el('zoomMais').disabled, t.el('planta').style.width], [1.6, true, Math.round(1146 * 1.6) + 'px'], 'teto de 160%');
    t.clicar({ acao: 'zoom', zoom: 'menos' }); assert.deepStrictEqual([escala(), t.el('zoomMais').disabled], [1.28, false]);
    assert.deepStrictEqual([des.style['--ex'], des.style['--ey']], ['1', '1'], 'no celular a planta não estica nem achata');
    /* 14/12 — o zoom guardado no navegador (o de antes desta mudança, ou o da tela de Endereços — a mesma chave) NÃO vale aqui:
       qualquer que seja, abre com o galpão inteiro; e a pinça não guarda */
    for (const g of ['inteira', '0.44', '1.6', 'lixo']) {
      const tz = montar({ largura: 360, guardado: { galpao_planta_zoom: g } }); await folga();
      assert.ok(/^scale\(0\.314/.test(tz.caixa.document.querySelector('#planta .pl-desenho').style.transform) && tz.el('zoomInteira').attrs['aria-pressed'] === 'true', 'guardado ' + g + ': abre inteira');
      assert.strictEqual(tz.guardado.galpao_planta_zoom, g, 'e o guardado (o da tela de Endereços) fica como estava');
    } }
  /* 22/12 — O PRÉDIO CHEIO PELA MEDIDA (o dono: "como vc sabe q tá cheio? vc analisou posição por posição e comparou tamanho das
     caixas com o tamanho do vão …?"): a tela pede a ocupação de cada posição (GET /localizacao-ocupacao) e o prédio do mapa passa a
     dizer a média pelas medidas — a posição com estoque e sem a conta vale cheia, e é dita; a que não veio (null, erro): como era */
  { const t = montar({ guardado: { localizacao_modo: 'planta' }, rotas: { '/localizacao-ocupacao': () => ({ ok: true, posicoes: { 'A-02-03-01': 40, 'A-02-01-02': 20 } }) } }); await folga();
    const a02 = t.plBotoes.find((b) => b.dataset.predio === 'A-02');
    assert.ok(t.pedidos.some((q) => q.caminho === '/localizacao-ocupacao'), 'a tela pede a ocupação por medida');
    assert.deepStrictEqual([a02.style['--ocup'], [...a02.classes].filter((k) => /^oc/.test(k)), a02.title.replace(/ — ⚖️.*$/, '')], ['13%', ['oc1'], 'A-02: 6 níveis × 2 apartamentos — 📦 13% cheio pelas medidas (bastante espaço) · 3 de 12 posições com estoque · 1 sem medida (conta como cheia)'],
      '(40 + 20 + 100 da sem medida) ÷ 12 = 13%');
    for (const resp of [() => ({ ok: true, posicoes: null, erro: 'as medidas das posições não leram' }), () => { throw new Error('caiu'); }]) {
      const t2 = montar({ guardado: { localizacao_modo: 'planta' }, rotas: { '/localizacao-ocupacao': resp } }); await folga();
      const b = t2.plBotoes.find((x) => x.dataset.predio === 'A-02');
      assert.deepStrictEqual([b.style['--ocup'], b.title.replace(/ — ⚖️.*$/, '')], ['25%', 'A-02: 6 níveis × 2 apartamentos — 📦 3 de 12 posições com estoque (25% · bastante espaço)'], 'sem a conta por medida: como era'); }
    /* (Codex #1494) PEDIR DE NOVO não depende de o estoque ter mudado: a que não veio volta a ser pedida (depois de 15 s, não a cada
       toque); a que veio, depois de 1 min (a medida do vão muda sem o estoque mudar); o estoque que mudou, na hora; e o estoque que
       não carrega leva a ocupação junto (a resposta velha que chega depois não vale) */
    { let resp = () => { throw new Error('caiu'); }, produtos = PRODUTOS, tudoCai = false, agora = 1000000;
      const t3 = montar({ guardado: { localizacao_modo: 'planta' }, rotas: { '/localizacao-ocupacao': () => resp(), '/localizacao-tudo': () => { if (tudoCai) throw new Error('fora'); return { ok: true, produtos }; } } });
      require('vm').runInContext('Date.now = () => __agora()', Object.assign(t3.caixa, { __agora: () => agora }));
      await folga();
      const a02 = () => t3.plBotoes.find((x) => x.dataset.predio === 'A-02'), n = () => t3.pedidos.filter((q) => q.caminho === '/localizacao-ocupacao').length;
      const volta = async (ms) => { agora += ms; t3.caixa.carregarTudo('toque'); await folga(); };
      const n0 = n();
      assert.ok(n0 >= 1 && a02().style['--ocup'] === '25%', 'a 1ª não veio: como era');
      resp = () => ({ ok: true, posicoes: { 'A-02-03-01': 40, 'A-02-01-02': 20, 'A-02-05-02': 0 } });
      await volta(14000); assert.deepStrictEqual([n() - n0, a02().style['--ocup']], [0, '25%'], '14 s depois, o toque NÃO pede de novo');
      await volta(2000); assert.deepStrictEqual([n() - n0, a02().style['--ocup']], [1, '5%'], '16 s: pede de novo, e o prédio passa pra medida — com o estoque igual');
      resp = () => ({ ok: true, posicoes: { 'A-02-03-01': 100, 'A-02-01-02': 100, 'A-02-05-02': 100 } });   /* (a medida do vão mudou; o estoque não) */
      await volta(59000); assert.deepStrictEqual([n() - n0, a02().style['--ocup']], [1, '5%'], 'dentro de 1 min: não pede');
      await volta(2000); assert.deepStrictEqual([n() - n0, a02().style['--ocup']], [2, '25%'], 'passou 1 min: pede, e a medida nova aparece');
      produtos = PRODUTOS.concat([{ sku: 'NOVO', nome: 'Novo', total: 1, locais: [{ endereco: 'A-02-06-01', qtd: 1 }] }]);
      resp = () => ({ ok: true, posicoes: { 'A-02-03-01': 100, 'A-02-01-02': 100, 'A-02-05-02': 100, 'A-02-06-01': 50 } });
      await volta(1000); assert.deepStrictEqual([n() - n0, a02().style['--ocup']], [3, '29%'], 'o estoque mudou: pede na hora (350 ÷ 12 = 29%)');
      /* o estoque que não carrega: a ocupação sai junto — e a resposta dela que chega DEPOIS não volta a valer */
      let solta; resp = () => new Promise((ok) => { solta = () => ok({ ok: true, posicoes: { 'A-02-03-01': 1 } }); });
      await volta(61000); assert.strictEqual(n() - n0, 4, 'pediu (está no ar)');
      tudoCai = true; t3.caixa.carregarTudo(); await folga();
      solta(); await folga();
      tudoCai = false; resp = () => new Promise(() => {});   /* (a ocupação nova ainda não respondeu) */
      await volta(1000);
      assert.deepStrictEqual([a02().style['--ocup'], /pelas medidas/.test(a02().title)], ['33%', false], 'o estoque voltou e a ocupação não: como era (4 de 12), sem a medida velha'); } }
  /* 23/12 — O % CHEIO DE CADA POSIÇÃO NO PRÉDIO VISTO DE FRENTE (o dono: "dizer na tela se a posição ta 55% cheia 100% cheia, 80% … Na
     planta no mapa, mostra isso, mas quando abre um predio nao … Pra dar uma noção só pro estoquista no visual"). A peça de produção
     (INV.vistaPredio) com a ocupação por medida: o selo "🧱 N%" e o fundo até essa altura, na faixa do mapa; com estoque e sem a
     conta, "📏 medir" (nunca um número); a vazia, nada; sem a ocupação (não chegou), como era */
  { const A02 = { codigo: 'A-02', niveis: 6, aptos: 2, tipo: 'palete' }, ind = INV.indexar(PRODUTOS), fx = require('../lib/checkout/painel/ocupacao-mapa-galpao.js').faixa;
    const pos = (h, c) => { const m = h.match(new RegExp('<button type="button" class="pp-pos[^>]*data-end="' + c + '"[\\s\\S]*?</button>')); assert.ok(m, 'a posição ' + c + ' está no desenho'); return m[0]; };
    const antes = INV.vistaPredio(A02, ind, { separado: true }).predio;
    assert.ok(!antes.includes('pp-oc') && !antes.includes(' med') && !antes.includes('--ocp') && !antes.includes('🧱'), 'sem a ocupação: como era');
    const h = INV.vistaPredio(A02, ind, { ocupacao: { 'A-02-03-01': 55.4, 'A-02-01-02': 130, 'A-02-06-02': 40 }, faixa: fx, separado: true }).predio;
    let b = pos(h, 'A-02-03-01');
    assert.ok(/class="pp-pos tem med f2" style="--ocp:55%"/.test(b) && b.includes('<span class="pp-oc f2">🧱 55%</span>') && b.includes('🧱 55% cheia'), 'a de 55%: o selo, o fundo a 55% e a faixa "metade" — e o leitor de tela diz: ' + b);
    b = pos(h, 'A-02-01-02');
    assert.ok(/class="pp-pos tem med f4" style="--ocp:100%"/.test(b) && b.includes('<span class="pp-oc f4">🧱 130%</span>'), 'a que passa de 100: o número é dito, o fundo para em 100%: ' + b);
    b = pos(h, 'A-02-05-02');
    assert.ok(/class="pp-pos tem"/.test(b) && !b.includes('--ocp') && b.includes('<span class="pp-oc sm">📏 medir</span>') && b.includes('📏 sem medida do vão ou da caixa') && !/🧱 \d/.test(b), 'com estoque e sem a conta: "medir", nunca um número: ' + b);
    b = pos(h, 'A-02-06-02');
    assert.ok(!b.includes('pp-oc') && !b.includes(' med') && b.includes('vazio'), 'a vazia (mesmo com medida velha no mapa): nada: ' + b);
    assert.ok(h.includes('<div class="legenda">🧱 quanto a posição está cheia (pela medida) · 📏 medir: falta a medida do vão ou da caixa</div><div class="legenda"><i class="l-tem">') && !antes.includes('quanto a posição está cheia'), 'a legenda explica, só quando há o que explicar');
    for (const ruim of [null, 'x', NaN, -1]) assert.ok(pos(INV.vistaPredio(A02, ind, { ocupacao: { 'A-02-03-01': ruim }, faixa: fx, separado: true }).predio, 'A-02-03-01').includes('📏 medir'), 'o valor que não é número (' + ruim + '): medir');
    assert.ok(pos(INV.vistaPredio(A02, ind, { ocupacao: { 'A-02-03-01': 0 }, faixa: fx, separado: true }).predio, 'A-02-03-01').includes('class="pp-pos tem med f0" style="--ocp:0%"'), '0%: é número (quase nada)');
    assert.ok(pos(INV.vistaPredio(A02, ind, { ocupacao: { 'A-02-03-01': 70 }, separado: true }).predio, 'A-02-03-01').includes('class="pp-pos tem med" style="--ocp:70%"'), 'sem a régua das faixas: o número, sem cor');
    /* (Codex #1510) no prédio ENXUTO do notebook a posição é baixa (40 / 34 px — a altura que faz o prédio caber na janela, e que não muda):
       o selo vai pro canto de cima, à direita, e o resumo encolhe pra dar lugar; no vão estreito fica só o resumo e a cor do fundo.
       (conferido no navegador: A-02, 6 níveis, 1280×720 — o selo não encosta no resumo e a posição continua com 38 px) */
    assert.ok(HTML.includes('.pp-pos{container-type:inline-size} .pp-pos .pp-oc{top:5px;bottom:auto;left:auto;right:4px;transform:none;max-width:none;padding:0 6px;font-size:11px} .pp-pos:has(.pp-oc) .pp-sel{right:70px}')
      && HTML.includes('@container (max-width:170px){ .pp-oc{display:none} .pp-sel{right:6px !important} }')
      && HTML.includes('.pp-duas.palete{--alt:clamp(40px,') && HTML.includes('.pp-duas.estante{--alt:clamp(34px,'), 'o selo no canto no notebook, e as alturas do prédio enxuto como eram');
    /* NA TELA: o prédio aberto recebe a ocupação que a tela pediu — e é redesenhado quando a DELE chega ou muda (não a cada resposta igual) */
    let resp = () => ({ ok: true, posicoes: { 'A-02-03-01': 55 } }), agora = 5000000;
    const t = montar({ guardado: { localizacao_modo: 'planta' }, rotas: { '/localizacao-ocupacao': () => resp() } });
    require('vm').runInContext('Date.now = () => __agora()', Object.assign(t.caixa, { __agora: () => agora }));
    await folga();
    t.caixa.abrirPredio('A-02'); await folga();
    let hp = t.el('predio').innerHTML;
    assert.ok(hp.includes('<span class="pp-oc f2">🧱 55%</span>') && hp.includes('📏 medir'), 'o prédio aberto na tela: o % da posição e o "medir" das outras: ' + hp.slice(0, 200));
    let desenhos = 0; const real = t.caixa.desenharPredio; t.caixa.desenharPredio = function () { desenhos++; return real.apply(this, arguments); };
    require('vm').runInContext('desenharPredio = __dp', Object.assign(t.caixa, { __dp: t.caixa.desenharPredio }));
    await t.caixa.carregarOcupacao(); await folga();
    assert.strictEqual(desenhos, 0, 'a mesma ocupação de novo: o prédio NÃO é redesenhado');
    resp = () => ({ ok: true, posicoes: { 'A-02-03-01': 90, 'B-01-01-01': 5 } });
    await t.caixa.carregarOcupacao(); await folga();
    assert.ok(desenhos === 1 && t.el('predio').innerHTML.includes('<span class="pp-oc f4">🧱 90%</span>'), 'mudou a dele: redesenha com o número novo');
    resp = () => ({ ok: true, posicoes: { 'A-02-03-01': 90, 'B-01-01-01': 99 } });
    await t.caixa.carregarOcupacao(); await folga();
    assert.strictEqual(desenhos, 1, 'mudou só a de OUTRO prédio: este não é redesenhado');
    resp = () => ({ ok: true, posicoes: { 'B-01-01-01': 99 } });
    await t.caixa.carregarOcupacao(); await folga();
    assert.ok(desenhos === 2 && !t.el('predio').innerHTML.includes('🧱 9') && t.el('predio').innerHTML.includes('📏 medir'), 'a dele saiu da conta (a medida foi apagada): todas viram "medir"');
    resp = () => ({ ok: true, posicoes: null });
    await t.caixa.carregarOcupacao(); await folga();
    assert.ok(desenhos === 3 && !t.el('predio').innerHTML.includes('pp-oc') && !t.el('predio').innerHTML.includes('quanto a posição está cheia'), 'a ocupação deixou de vir: o prédio volta ao de antes (nem número velho, nem "medir")'); }
  /* 11/12 — 🥛 / 🎨 QUANTO CADA PRÉDIO ESTÁ CHEIO (ocupacao-mapa-galpao): a planta e o ☰ Mapa pintados com o estoque contado (as
     posições com estoque ÷ as do prédio); a barra do modo em cima do mapa; o toque troca e fica lembrado; aberto de novo, o lembrado */
  { const t = montar({ guardado: { localizacao_modo: 'planta' } }); await folga();
    const bt = (c) => t.plBotoes.find((b) => b.dataset.predio === c), a02 = bt('A-02'), a03 = bt('A-03'), b01 = bt('B-01');
    assert.deepStrictEqual([a02.style['--ocup'], [...a02.classes].filter((k) => /^oc|^tem$/.test(k)).sort(), a02.title], ['25%', ['oc1', 'tem'], 'A-02: 6 níveis × 2 apartamentos — 📦 3 de 12 posições com estoque (25% · bastante espaço)'],
      'o A-02: 3 das 12 posições com estoque — a água em 25%, e o título diz');
    assert.deepStrictEqual([a03.style['--ocup'], a03.classes.has('oc1'), b01.style['--ocup'], b01.classes.has('oc0'), b01.classes.has('tem')], [a03.style['--ocup'], true, '0%', true, false], 'o que tem pouco e o vazio');
    assert.ok(/^\d+%$/.test(a03.style['--ocup']) && a03.style['--ocup'] !== '0%', a03.style['--ocup']);
    const cel = t.celulas().find((c) => c.dataset.predio === 'A-02');
    assert.deepStrictEqual([cel.style['--ocup'], cel.classes.has('oc1')], ['25%', true], 'o ☰ Mapa também');
    assert.ok(HTML.includes('<div class="oc-barra"><span class="oc-modo" role="group" aria-label="Como pintar quanto cada prédio está cheio"><button type="button" id="ocup-copo" data-acao="modo-ocup" data-modo-ocup="copo" aria-pressed="true">🥛 Copo d\'água</button><button type="button" id="ocup-cores" data-acao="modo-ocup" data-modo-ocup="cores" aria-pressed="false">🎨 Cores</button></span><span id="ocupLegenda" class="oc-leg"></span></div><div id="casaPlanta"><div id="plantaRolagem"'),
      'a barra do modo em cima do mapa (fora da casa: a moldura do zoom fica a mesma)');
    assert.deepStrictEqual([t.el('planta').classes.has('ocup-cores'), t.el('ocup-copo').attrs['aria-pressed'], t.el('ocupLegenda').innerHTML.includes('</i>¼</span>'), 'galpao_mapa_ocupacao' in t.guardado], [false, 'true', true, false], 'ao abrir: o copo (sem gravar)');
    t.clicar({ acao: 'modo-ocup', modoOcup: 'cores' });
    assert.deepStrictEqual([['planta', 'mapa', 'plantaNovos'].map((id) => t.el(id).classes.has('ocup-cores')), t.el('ocup-cores').attrs['aria-pressed'], t.el('ocup-copo').attrs['aria-pressed'], t.guardado.galpao_mapa_ocupacao, t.el('ocupLegenda').innerHTML.includes('</i>defeito</span>')],
      [[true, true, true], 'true', 'false', 'cores', true], '🎨 Cores: na planta, no ☰ Mapa e nos acrescentados; lembrado');
    const t2 = montar({ guardado: { localizacao_modo: 'planta', galpao_mapa_ocupacao: 'cores' } }); await folga();
    assert.deepStrictEqual([t2.el('planta').classes.has('ocup-cores'), t2.el('ocup-cores').attrs['aria-pressed']], [true, 'true'], 'aberto de novo: as cores');
    /* (Codex #1254) o estoque contado que não carregou: a planta não diz "0 posições com estoque" — não se sabe */
    const t3 = montar({ guardado: { localizacao_modo: 'planta' }, rotas: { '/localizacao-tudo': () => ({ _st: 500, ok: false, erro: 'o servidor caiu' }) } }); await folga();
    const a3 = t3.plBotoes.find((b) => b.dataset.predio === 'A-02');
    assert.deepStrictEqual([a3.title, a3.style['--ocup'], [...a3.classes].filter((k) => /^oc\d$/.test(k))], ['A-02: 6 níveis × 2 apartamentos', '', []], 'não carregou: sem a ocupação (nem "vazio")');
    /* e sem o estoque da OUTRA empresa do galpão (o aviso diz que o mapa está só com o desta): a ocupação também não se sabe — o verde de "tem" fica */
    const t4 = montar({ guardado: { localizacao_modo: 'planta' }, rotas: { '/localizacao-tudo': () => ({ ok: true, produtos: PRODUTOS, vizinha: { id: 'good', nome: 'GOOD', erro: 'caiu' } }) } }); await folga();
    const a4 = t4.plBotoes.find((b) => b.dataset.predio === 'A-02');
    assert.deepStrictEqual([a4.classes.has('tem'), a4.title, a4.style['--ocup']], [true, 'A-02: 6 níveis × 2 apartamentos', ''], 'sem a vizinha: tem coisa (verde), mas quanto está cheio não se sabe');
    /* 12/12 — com o PESO de cada produto (lib/galpao-pesos, pela /localizacao-tudo): o ⚖️ do prédio no título (scripts/teste-galpao-peso-mapa.js prova a conta) */
    const t5 = montar({ guardado: { localizacao_modo: 'planta' }, rotas: { '/localizacao-tudo': () => ({ ok: true, produtos: PRODUTOS.map((p) => Object.assign({}, p, { kg: 2 })) }) } }); await folga();
    const a5 = t5.plBotoes.find((b) => b.dataset.predio === 'A-02');
    assert.ok(/^A-02: 6 níveis × 2 apartamentos — 📦 3 de 12 posições com estoque \(25% · bastante espaço\) — ⚖️ [\d.,]+ kg$/.test(a5.title), a5.title);
    /* (Codex #1254) no 🎨 Cores, o aberto / o produto buscado continua à vista no ☰ Mapa e nos acrescentados (o azul passa por cima das cores) */
    assert.ok(HTML.includes(' #mapa.ocup-cores .cel[aria-pressed="true"],#mapa.ocup-cores .cel.tem[aria-pressed="true"]{background:#5bd1ff;border-color:#5bd1ff;color:#06222e;box-shadow:none}') &&
      HTML.includes(' #plantaNovos.ocup-cores .pl-novo[aria-pressed="true"]{background:rgba(91,209,255,.22);border:3px solid #5bd1ff;') &&
      HTML.indexOf('#mapa.ocup-cores .cel.tem[aria-pressed="true"]') > HTML.indexOf('#mapa.ocup-cores .cel.tem.oc4'), 'a seleção vem depois das cores (e com o #mapa / #plantaNovos, passa por cima)');
    /* (Codex #1254) o copo d'água também nos prédios acrescentados pelo painel (fora do desenho) — com a seleção depois, por cima */
    { const r = '.pl-novos button.tem{border-color:#3ddc84;background:linear-gradient(to top,rgba(61,220,132,.55) 0 var(--ocup,100%),rgba(61,220,132,.07) var(--ocup,100%) 100%)}';
      assert.ok(HTML.includes(r) && HTML.indexOf('.pl-novos button[aria-pressed="true"]{') > HTML.indexOf(r), 'o copo nos acrescentados'); } }
  /* a faixa do zoom anda com a planta (dentro da rolagem, parada quando rola de lado) e a lista de Escolher/destino começa do 01 */
  assert.ok(/<div id="plantaRolagem" class="pl-rolagem"><div class="pl-zoom"[^>]*>(?:<button type="button" id="zoom(?:Menos|Mais|Inteira)" data-acao="zoom" data-zoom="(?:menos|mais|inteira)"[^>]*>[^<]+<\/button>){3}<\/div><div id="planta"/.test(HTML) &&
    HTML.includes('.pl-zoom{position:sticky;left:0;'), 'os 3 botões do zoom, dentro da rolagem');
  assert.ok(/<div id="casaDetalhe"><div id="detalhe">\s*<div id="predio" class="carta" hidden><\/div>\s*<!--[^>]*-->\s*<div id="listaPredio" class="carta" hidden><\/div>\s*<div id="local" class="carta" hidden><\/div>\s*<\/div><\/div>/.test(HTML), 'o prédio, a lista dele e a posição andam juntos');

  /* a planta chega DEPOIS (Codex #1034): a posição aberta antes ganha o prédio dela; o "a-3" digitado antes espera a
     planta (não vira busca de produto) */
  { const t = montar({ segurar: (p) => p.caminho === '/enderecos-planta', rotas: { '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'A-02-01-02', tipo: 'palete', nivel: 1, apto: 2 }, itens: [] }) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.deepStrictEqual([t.el('local').hidden, t.el('predio').hidden], [false, true], 'sem a planta: a posição, sem o prédio');
    t.pedidos.find((p) => p.caminho === '/enderecos-planta').soltar(); await folga();
    assert.ok(!t.el('predio').hidden && /class="pp-pos tem aberta" data-acao="abrir" data-end="A-02-01-02"/.test(t.el('predio').innerHTML), 'chegou: o prédio, com a posição marcada'); }
  { const t = montar({ segurar: (p) => p.caminho === '/enderecos-planta' }); await folga();
    t.el('fIr').value = 'a-3'; const indo = t.caixa.ir(); await folga();
    assert.ok(!t.pedidos.some((p) => p.caminho === '/buscar-produto') && !t.el('predio').innerHTML.includes('A-03'), 'esperando a planta: não buscou produto');
    t.pedidos.find((p) => p.caminho === '/enderecos-planta').soltar(); await indo; await folga();
    assert.ok(!t.el('predio').hidden && t.el('predio').innerHTML.includes('<span class="cod">A-03</span>') && !t.pedidos.some((p) => p.caminho === '/buscar-produto'), 'chegou: o prédio digitado'); }
  /* a rua aberta ANTES de o estoque contado chegar: "…" (não "vazio") e redesenha quando ele chega (Codex #1034) */
  { const t = montar({ segurar: (p) => p.caminho === '/localizacao-tudo' }); await folga();
    t.el('mapa').ouvintes.click(toque({ grupo: 'G:todos' }));
    assert.ok(!/vazio/.test(t.el('predio').innerHTML) && t.el('predio').innerHTML.includes('carregando o estoque contado…'), 'antes: desconhecido');
    t.el('mapa').ouvintes.click(toque({ grupo: 'A:todos' }));
    assert.ok(t.el('predio').innerHTML.includes('<span class="cod">Rua A</span>'), 'outra rua: ela');
    t.el('mapa').ouvintes.click(toque({ grupo: 'G:todos' }));
    assert.ok(t.el('predio').innerHTML.includes('<span class="cod">Rua G</span>'), 'a rua tocada por último');
    t.pedidos.find((p) => p.caminho === '/localizacao-tudo').soltar(); await folga();
    assert.ok(t.el('predio').innerHTML.includes('data-predio="G-03"><b>G-03</b><small><span>1\u00a0SKU\u00a0· 3\u00a0un.</span></small>') && t.el('predio').innerHTML.includes('<small>vazio</small>') && !t.el('predio').innerHTML.includes('carregando'), 'chegou: a rua redesenhada'); }
  /* o estoque contado não carregou: o prédio aberto diz isso (não "vazio"), com Tentar de novo; o todo o estoque também */
  { let n = 0;
    const t = montar({ rotas: { '/localizacao-tudo': () => (++n === 1 ? { ok: false, erro: 'caiu' } : { ok: true, produtos: PRODUTOS }) } }); await folga();
    t.caixa.abrirPredio('A-02');
    const h0 = t.el('predio').innerHTML, av = t.el('avisoTudo');
    assert.ok(!/class="vz">vazio|nada contado|Nada contado|pp-ver/i.test(h0) && (h0.match(/<span class="vz">…<\/span>/g) || []).length === 12 && !t.el('listaPredio').hidden && t.el('listaPredio').innerHTML.startsWith('<div class="pp-lista"><div class="msg">sem o estoque contado (não carregou)') && !h0.includes('pp-lista'), h0.slice(-300));
    assert.ok(!av.hidden && av.innerHTML.startsWith('⚠️ o estoque contado não carregou (caiu)') && av.innerHTML.includes('<button type="button" data-acao="recarregar-tudo">Tentar de novo</button>'), 'o aviso à vista, em qualquer modo');
    t.clicar({ modo: 'tudo' });
    assert.deepStrictEqual([t.el('tudo').innerHTML, t.el('resumoTudo').textContent], ['', '']);
    t.clicar({ acao: 'recarregar-tudo' });
    assert.ok(av.hidden && t.el('listaPredio').innerHTML.includes('carregando o estoque contado…'), 'tentando: carregando');
    await folga();
    assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 20 un.') && av.hidden && av.innerHTML === '' && t.el('resumoTudo').textContent === '3 produtos contados', 'Tentar de novo: os números'); }
  /* recarregar depois de gravar e falhar: os números de antes saem (podem ser de antes do movimento) */
  { let n = 0;   /* (o 1º pedido é o da abertura da página, o 2º o do toque no prédio — 04/12 —, o 3º o de depois de gravar) */
    const t = montar({ rotas: { '/localizacao-tudo': () => (++n === 3 ? { ok: false, erro: 'caiu' } : { ok: true, produtos: PRODUTOS }) } }); await folga();
    t.caixa.abrirPredio('A-02');
    assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 20 un.'));
    await t.caixa.carregarTudo();
    assert.ok(!t.el('predio').innerHTML.includes('20 un.') && t.el('listaPredio').innerHTML.includes('sem o estoque contado') && !t.el('avisoTudo').hidden && t.plBotoes.filter((b) => b.classes.has('tem')).length === 0, 'sem números velhos');
    await t.caixa.carregarTudo();   /* voltou (outro lançamento recarregou): o aviso sai */
    assert.ok(t.el('avisoTudo').hidden && t.el('predio').innerHTML.includes('3 SKUs · 20 un.'), 'voltou: os números, sem o aviso'); }

  /* 📋 escolher: prédio → nível → posição */
  const t4 = montar({ rotas: { '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'G-03-02-01', tipo: 'estante', nivel: 2 }, itens: [] }) } });
  await folga();
  /* a posição vazia também tem a barra (a conta zerada) e, embaixo dela, dentro da caixa azul, o "nenhum produto" */
  t4.clicar({ acao: 'abrir', end: 'G-03-02-01' }, { dentroDe: t4.el('detalhe') }); await folga();
  { const hv = t4.el('local').innerHTML, ib = hv.indexOf('<div class="ja-esta"><div class="na-posicao"><span class="np-tit">📦 Já está nesta posição</span><span class="np-n">0 produtos · 0 un.</span></div>');
    assert.ok(ib > hv.indexOf('<div id="escolha"></div></div>') && hv.indexOf('<div class="msg">Nenhum produto nesta posição.</div></div>') > ib && hv.endsWith('<div class="msg">Nenhum produto nesta posição.</div></div>'), hv.slice(0, 900));
    assert.ok(hv.includes('<span class="cod">G-03-02-01</span><span class="tipo">Estante · Prateleira 02</span>'), 'a estante: Prateleira com 2 dígitos'); }
  t4.el('sPredio').value = 'G-03'; t4.el('sPredio').ouvintes.change();
  assert.ok(t4.el('sPos').innerHTML.includes('value="N:5"') && t4.el('predio').innerHTML.includes('<span class="cod">G-03</span>'));
  assert.deepStrictEqual(vista(t4), ['G-03', null, '▸ Ver TODOS os produtos do prédio', null]);
  /* escolher "nível 02 inteiro" é pedir pra ver o que tem nele: a lista dele já aberta; "prédio inteiro": recolhida */
  t4.el('sPos').value = 'N:2'; t4.el('sPos').ouvintes.change();
  assert.deepStrictEqual(vista(t4), ['G-03', '2', '▾ Esconder os produtos do nível 02', 'Nível 02 do G-03']);
  t4.el('sPos').value = 'P'; t4.el('sPos').ouvintes.change();
  assert.deepStrictEqual(vista(t4), ['G-03', null, '▸ Ver TODOS os produtos do prédio', null]);
  t4.pedidos.length = 0; t4.el('sPos').value = 'G-03-02-01'; t4.el('sPos').ouvintes.change(); await folga();
  assert.ok(t4.pedidos.some((p) => p.url.includes('/localizacao-ver?codigo=G-03-02-01')) && !t4.el('local').hidden);
  /* 📦 todo o estoque, com filtro (03/12: a aba escolhida não é mais guardada — a tela abre sempre no 🗺️ Mapa) */
  t4.clicar({ modo: 'tudo' });
  assert.deepStrictEqual([t4.el('resumoTudo').textContent, t4.guardado.localizacao_modo, t4.paineis.find((p) => p.dataset.painel === 'tudo').hidden], ['3 produtos contados', undefined, false]);
  t4.el('fTudo').value = 'disco 115'; t4.el('fTudo').ouvintes.input();
  assert.ok(t4.el('resumoTudo').textContent === '1 produto contado' && t4.el('tudo').innerHTML.includes('data-end="G-03-02-01"'));
  /* 03/12 — o dono: "Por enquanto, Mapa deixa como sendo a página inicial mesmo. se alguem vem do checkout ou do devoluções,
     pra cair em Mapeamento de Estoque - Mapa": a aba de antes (a guardada de quem já usava) não vale, e no celular também */
  const t5 = montar({ guardado: { localizacao_modo: 'mapa' } }); await folga();
  assert.deepStrictEqual(t5.paineis.filter((p) => !p.hidden).map((p) => p.dataset.painel), ['planta'], 'a aba guardada de antes não vale: o Mapa');
  const t6 = montar({ janela: 390, largura: 358 }); await folga();
  assert.deepStrictEqual([t6.paineis.filter((p) => !p.hidden).map((p) => p.dataset.painel), t6.modos.find((b) => b.attrs['aria-selected'] === 'true').dataset.modo], [['planta'], 'planta'], 'celular: o Mapa também');
  /* a ordem das abas: o 🗺️ Mapa antes do 🔎 Bipar (o dono: "deixa Mapa antes de Bipar, nessa tela") */
  assert.deepStrictEqual((HTML.match(/role="tab" data-modo="[a-z]+"/g) || []).slice(0, 2), ['role="tab" data-modo="planta"', 'role="tab" data-modo="bipar"'], 'o Mapa antes do Bipar');
  const t7 = montar({ guardado: { localizacao_modo: 'xpto' } }); await folga();
  assert.strictEqual(t7.modos.find((b) => b.attrs['aria-selected'] === 'true').dataset.modo, 'planta', 'guardado estranho: o padrão da tela');
  t7.caixa.verModo('xpto');
  /* 01/12 (12) — o dono: "quando eu bater Bipar, leva o cursor dentro da barrinha de pesquisa, mas sem abrir o teclado
     numérico do celular": o toque na aba 🔎 Bipar põe o foco no campo de bipar (as outras abas não mexem no foco) — e o
     campo é o que não chama o teclado no foco posto pela tela (inputmode="none" até a pessoa tocar nele) */
  { const f0 = t7.el('fIr').focos || 0;
    t7.clicar({ modo: 'planta' }); t7.clicar({ modo: 'tudo' });
    assert.strictEqual(t7.el('fIr').focos || 0, f0, 'outra aba: o foco fica onde está');
    t7.clicar({ modo: 'bipar' });
    assert.deepStrictEqual([t7.el('fIr').focos, t7.modos.find((b) => b.attrs['aria-selected'] === 'true').dataset.modo, t7.el('fIr').attrs.inputmode], [f0 + 1, 'bipar', 'none'], 'Bipar: o foco no campo, sem teclado'); }
  /* 01/12 (8) — quem chega pelo botão "🏭 Gestão de Estoque (WMS)" cai na 🗺️ Planta (o dono, com o print dela: "tem que cair
     a URL nessa página"): o link traz ?aba=planta, que passa na frente da aba guardada e do padrão do celular; aba que não
     existe não muda nada */
  /* 11/12 (passo 8) — a 📋 tarefa do checkout abre a posição dela: ?pos= (a etiqueta ou o código, depois da planta); torto, nada */
  { const vers = (x) => x.pedidos.filter((q) => q.caminho === '/localizacao-ver').map((q) => decodeURIComponent((/codigo=([^&]+)/.exec(q.url) || [])[1] || ''));
    let x = montar({ busca: '?aba=planta&pos=A-02-01-02' }); await folga();
    assert.deepStrictEqual(vers(x), ['A-02-01-02'], '?pos=: abre a posição');
    x = montar({ busca: '?pos=' + encodeURIComponent('LOC-77') + '&x=1' }); await folga();
    assert.deepStrictEqual(vers(x), ['LOC-77'], 'a etiqueta (antes de outro parâmetro)');
    for (const b of ['?pos=', '?pos=%E0%A4%A', '?pos=%20%20', '?xpos=A-02-01-02', '']) { x = montar({ busca: b }); await folga(); assert.deepStrictEqual(vers(x), [], 'torto ou ausente: nada (' + b + ')'); } }
  { const aba = async (opc) => { const x = montar(opc); await folga(); return [x.modos.find((b) => b.attrs['aria-selected'] === 'true').dataset.modo, x.paineis.filter((p) => !p.hidden).map((p) => p.dataset.painel).join()]; };
    assert.deepStrictEqual(await aba({ busca: '?aba=mapa', guardado: { localizacao_modo: 'planta' } }), ['mapa', 'mapa'], '?aba= diz a aba');
    assert.deepStrictEqual(await aba({ busca: '?aba=planta', janela: 390, largura: 358 }), ['planta', 'planta'], '?aba=planta no celular');
    assert.deepStrictEqual(await aba({ busca: '?aba=tudo' }), ['tudo', 'tudo'], 'qualquer aba pelo ?aba=');
    assert.deepStrictEqual(await aba({ busca: '?x=1&aba=mapa', guardado: { localizacao_modo: 'tudo' } }), ['mapa', 'mapa'], 'depois de outro parâmetro');
    assert.deepStrictEqual(await aba({ busca: '?aba=escolher&x=1' }), ['escolher', 'escolher'], 'antes de outro parâmetro');
    assert.deepStrictEqual(await aba({ busca: '?aba=xpto', guardado: { localizacao_modo: 'mapa' } }), ['planta', 'planta'], 'aba desconhecida: o Mapa');
    assert.deepStrictEqual(await aba({ busca: '?aba=tudos' }), ['planta', 'planta'], 'nome parecido não é a aba');
    assert.deepStrictEqual(await aba({ busca: '?outraaba=tudo' }), ['planta', 'planta'], 'parâmetro de outro nome não é a aba');
    assert.deepStrictEqual(await aba({ busca: '?aba=', janela: 390, largura: 358 }), ['planta', 'planta'], 'aba vazia: o Mapa');
    assert.deepStrictEqual(await aba({ busca: '', guardado: { localizacao_modo: 'escolher' } }), ['planta', 'planta'], '03/12 — sem ?aba=: SEMPRE o Mapa, a aba de antes não é lembrada');
    /* e trocar de aba não guarda nada (a próxima entrada é no Mapa de novo) */
    const g = montar({}); await folga(); g.clicar({ modo: 'tudo' }); g.clicar({ modo: 'bipar' });
    assert.deepStrictEqual([g.guardado.localizacao_modo, g.modos.find((b) => b.attrs['aria-selected'] === 'true').dataset.modo], [undefined, 'bipar'], 'a aba escolhida não é guardada'); }
  assert.strictEqual(t7.modos.find((b) => b.attrs['aria-selected'] === 'true').dataset.modo, 'bipar', 'modo desconhecido: só o campo');
  /* o inventário recarregado: a resposta velha não passa por cima da nova */
  let n = 0;
  const t8 = montar({ segurar: (p) => p.caminho === '/localizacao-tudo', rotas: { '/localizacao-tudo': () => (++n === 1 ? { ok: true, produtos: PRODUTOS } : n === 2 ? { ok: true, produtos: [] } : { ok: true, produtos: PRODUTOS.slice(0, 1) }) } });
  await folga();
  const primeira = t8.pedidos.find((p) => p.caminho === '/localizacao-tudo');
  t8.caixa.carregarTudo(); await folga();
  const segunda = t8.pedidos.filter((p) => p.caminho === '/localizacao-tudo')[1];
  segunda.soltar(); await folga();   /* a nova (2ª resposta: n=1 → PRODUTOS) */
  primeira.soltar(); await folga();  /* a velha chega depois (n=2 → vazio) */
  assert.deepStrictEqual(t8.plBotoes.filter((b) => b.classes.has('tem')).map((b) => b.dataset.predio).sort(), ['A-02', 'A-03', 'G-03'], 'a velha (vazia) não apagou a nova');
  /* e a velha que FALHOU depois da nova também não apaga os números (Codex #1034: falhar zera o índice — só a vez atual) */
  let n9 = 0;
  const t9 = montar({ segurar: (p) => p.caminho === '/localizacao-tudo', rotas: { '/localizacao-tudo': () => (++n9 === 1 ? { ok: true, produtos: PRODUTOS } : { ok: false, erro: 'velha' }) } });
  await folga();
  const v1 = t9.pedidos.find((p) => p.caminho === '/localizacao-tudo');
  t9.caixa.carregarTudo(); await folga();
  t9.pedidos.filter((p) => p.caminho === '/localizacao-tudo')[1].soltar(); await folga();
  v1.soltar(); await folga();
  assert.deepStrictEqual([t9.plBotoes.filter((b) => b.classes.has('tem')).length, t9.el('resumoTudo').textContent, t9.el('avisoTudo').hidden], [3, '3 produtos contados', true], 'a falha velha não apagou a nova');

  /* a montagem: o mapa, o inventário e a planta entram INTEIROS; um "</script" num deles fecharia a página no meio */
  { const fs = require('fs'), caminho = require.resolve('../lib/checkout/painel/localizacao'), marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
    assert.ok(HTML.includes(fs.readFileSync(path.join(raiz, 'lib/checkout/painel/inventario-galpao.js'), 'utf8')) && HTML.includes(fs.readFileSync(path.join(raiz, 'lib/checkout/painel/mapa-galpao.js'), 'utf8')) &&
      HTML.includes(require('../lib/checkout/painel/mapa-galpao').esticavel(fs.readFileSync(path.join(raiz, 'lib/checkout/painel/planta-galpao.html'), 'utf8'))), 'os arquivos de produção inteiros (a planta, na versão que estica — 01/12 (6))');
    /* a planta que vai pra tela NÃO tem mais posição nem tamanho fixos em px (senão não estica nem achata) */
    { const des = /<div class="pl-desenho"[\s\S]*?<\/button>\n<\/div>/.exec(HTML)[0];
      assert.ok(!/[\s;"](left|width|top|height): -?\d/.test(des) && des.includes('data-predio="A-20" aria-label="A-20" aria-pressed="false" style="left: calc(var(--ex, 1) * 234px); top: calc(var(--ey, 1) * 151px); width: calc(var(--ex, 1) * 57px); height: calc(var(--ey, 1) * 56px)"'), 'o desenho da tela estica (--ex) e achata (--ey)'   /* 02/12: o A-20 com a largura de todo prédio de 2 paletes */); }
    assert.ok(HTML.includes('.pl-quadro{position:relative;overflow:hidden;border-radius:10px;background:#0b1020;margin:0 auto}') && HTML.includes('.pl-desenho button.pl.tem{background:linear-gradient(to top,rgba(61,220,132,.55) 0 var(--ocup,100%),rgba(61,220,132,.07) var(--ocup,100%) 100%);border-color:#3ddc84}') && HTML.includes(fs.readFileSync(path.join(raiz, 'lib/checkout/painel/ocupacao-mapa-galpao.js'), 'utf8')) &&   /* (11/12: o verde é o copo d'água — sobe até a ocupação) */
      /\.pl-desenho button\.pl\[aria-pressed="true"\]\{background:rgba\(255,200,0,\.42\);border:3px solid #FFD60A;\s*box-shadow:[^}]*0 0 16px rgba\(255,214,10,\.8\)\}/.test(HTML), 'Localização: planta escura, verde e amarelo vivo');
    for (const pasta of ['amb-checkout-offline', 'good-checkout-offline']) assert.ok(tela.renderizar(require(path.join(raiz, pasta, 'painel-marca.js'))).includes('raiz.InventarioGalpao = api'), pasta);
    for (const [qual, erro] of [['mapa-galpao.js', /o mapa do galpão fecharia/], ['inventario-galpao.js', /o inventário fecharia/], ['planta-galpao.html', /o desenho da planta tem <script>/]]) {
      const ler = fs.readFileSync;
      delete require.cache[caminho];
      fs.readFileSync = function (f, ...resto) { const x = ler.call(fs, f, ...resto); return path.basename(String(f)) === qual ? x + '\n/* </script> */' : x; };
      try { assert.throws(() => require(caminho).renderizar(marca), erro, qual); }
      finally { fs.readFileSync = ler; delete require.cache[caminho]; }
    }
  }

  /* ═══ 05/12 — O CÓDIGO NAS DUAS EMPRESAS (o dono: "perguntar se é da good ou girassol é simples e ao mesmo tempo genial
     forma de resolver"): o servidor manda `ambas` e a tela PERGUNTA de quem é a peça — no lançar da posição e no "onde está"
     do campo de cima —, nunca escolhe pelo login; a escolhida segue (e o recarregar depois de mover volta nela sem perguntar) ═══ */
  { const GOODC = { empresa: 'good', empresa_nome: 'GOOD' };
    const AMBAS = [{ sku: '422', nome: 'Base Glee', ean: '7898964351701' }, Object.assign({ sku: '801-B', nome: 'Base Gimpo', ean: '7898964351701' }, GOODC)];
    const t = montar({ rotas: { '/localizacao-ver': verCod, '/buscar-produto': () => ({ ok: true, produto: AMBAS[0], ambas: AMBAS }),
      '/localizacao-produto': (p) => ({ ok: true, sku: /sku=801-B/.test(p.url) ? '801-B' : '422', total: 3, locais: [{ endereco: 'A-02-01-02', qtd: 3 }], fila: {} }),
      '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }),
      '/localizacao-mover': (p) => ({ ok: true, de: { endereco: p.corpo.de }, para: { endereco: p.corpo.para }, bling: { ok: true, localizacao: 'x' } }) } }); await folga();
    const n = (c) => t.pedidos.filter((p) => p.caminho === c).length;
    /* no lançar da posição: a pergunta com as duas (o selo de cada uma); tocada a da GOOD, é ela que vai pro card e pro lançamento */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    t.el('fAdd').value = '7898964351701'; await t.caixa.buscarProduto(); await folga();
    const esc1 = t.el('escolha').innerHTML;
    assert.deepStrictEqual([t.el('msgAdd').textContent, (esc1.match(/data-acao="escolher" data-r="\d"/g) || []).length, /data-emp="good"/.test(esc1), esc1.includes('<b>Base Glee</b>') && esc1.includes('<b>Base Gimpo</b>')],
      ['⚠️ "7898964351701" está nas DUAS empresas — toque na de quem é a peça:', 2, true, true], esc1.slice(0, 400));
    t.clicar({ acao: 'escolher', r: '1' }); await folga();
    assert.ok(t.el('escolha').innerHTML.includes('<div class="nome">Base Gimpo</div>'), 'a escolhida no card');
    t.el('fMasterN').checked = true; t.el('fQtd').value = '2'; await t.caixa.lancar(); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-definir').map((p) => [p.corpo.sku, p.corpo.empresa]), [['801-B', 'good']], 'lança na dona escolhida');
    /* no "onde está" (o campo de cima): a pergunta no lugar do produto — nada de produto antes de escolher */
    const prodAntes = n('/localizacao-produto');
    t.clicar({ modo: 'bipar' }); t.el('fIr').value = '7898964351701'; await t.caixa.ir(); await folga();
    const pr = t.el('produto').innerHTML, busca0 = n('/buscar-produto');
    const urlsProd = () => t.pedidos.filter((p) => p.caminho === '/localizacao-produto').slice(prodAntes).map((p) => p.url.replace(/^\/[a-z-]+/, ''));
    assert.deepStrictEqual([pr.startsWith('<div class="msg erro">⚠️ "7898964351701" está nas DUAS empresas — toque na de quem é a peça:</div>'), (pr.match(/data-acao="dona-produto" data-r="\d"/g) || []).length, t.el('produto').hidden, urlsProd()],
      [true, 2, false, []], pr.slice(0, 300));
    /* tocada a da Girassol: o onde-está dela (sem perguntar de novo, sem a dona no pedido) */
    t.clicar({ acao: 'dona-produto', r: '0' }); await folga(); await folga();
    assert.deepStrictEqual([n('/buscar-produto') - busca0, urlsProd(), /Base Glee/.test(t.el('produto').innerHTML)], [0, ['/localizacao-produto?sku=422'], true]);
    /* moveu daqui: recarrega o MESMO (a Girassol), sem perguntar de novo */
    t.clicar({ acao: 'mover-prod', l: '0' });
    { const sb = t.el('produto').querySelector('.lugar[data-l="0"] .sub'); sb.querySelector('.para').value = 'G-03-04-01'; sb.querySelector('.q').value = '1'; }
    await t.caixa.salvarMoverProduto(0); await t.sim(); await folga(); await folga();
    assert.deepStrictEqual([n('/localizacao-mover'), n('/buscar-produto') - busca0, urlsProd()], [1, 0, ['/localizacao-produto?sku=422', '/localizacao-produto?sku=422']], 'recarregou a escolhida'); }

  /* ═══ 07/12 (WMS v120) — O CÓDIGO BIPADO TEM QUE SER O QUE A EXPEDIÇÃO ACEITA (o dono: "Tinha q ter uma tela de erro. O EAN
     tem q conversar la com o Bling"): o caso do KJDD-E-076-GOLD da GOOD — o código novo achou o produto, o Bling dele ainda
     tinha o velho. A tela de erro (o bipado, o do Bling) e nada escolhido; o OK volta pro campo; o EAN do Bling no bipe da
     quantidade; o código que só está na vizinha com o mesmo SKU aqui; o `ambas` com a errada (scripts/teste-wms-ean-bling.js:
     a busca e a conferência) ═══ */
  { const NOVO = '7898680307983', VELHO = '7898680302803';
    const KJ = { sku: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', ean: '7890000000059', ean_bling: VELHO, caixa: ['17898680302800'], pm_falta: [] };   /* (o `ean` de sempre é o 1º código do Bling, que pode não ser o que a expedição lê) */
    let resp = { ok: true, produto: KJ };
    const t = montar({ rotas: { '/localizacao-ver': verCod, '/buscar-produto': (p) => (typeof resp === 'function' ? resp(p) : resp), '/contagem-saldo': () => ({ ok: true, saldo: 1 }) } }); await folga();
    const buscas = () => t.pedidos.filter((p) => p.caminho === '/buscar-produto').map((p) => p.url.replace(/^[^?]*\?/, ''));
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    const focos0 = t.el('fAdd').focos || 0, borroes0 = t.el('fAdd').borroes || 0;
    t.caixa.document.activeElement = t.el('fAdd');
    t.el('fAdd').value = NOVO; await t.caixa.buscarProduto(); await folga();
    assert.ok((t.el('fAdd').borroes || 0) > borroes0, 'o próximo bipe não vai pro campo por trás da tela');
    t.caixa.document.activeElement = null;
    const q = t.el('eanErro');
    assert.deepStrictEqual([q.hidden, /Você bipou <b class="ean-cod">7898680307983<\/b>, mas esse não é o EAN do <b>KJDD-E-076-GOLD<\/b> no Bling — lá está <b class="ean-cod">7898680302803<\/b>\./.test(q.innerHTML),
      t.el('msgAdd').textContent, t.el('escolha').innerHTML.includes('lancar-prod')], [false, true, '⛔ 7898680307983 não é o EAN do KJDD-E-076-GOLD no Bling — nada foi lançado', false], q.innerHTML.slice(0, 300));
    assert.deepStrictEqual(buscas().slice(-2), ['vizinha=1&q=' + NOVO, 'vizinha=1&fresco=1&q=' + NOVO], 'antes do erro, perguntou de novo com o detalhe de agora (Codex #1181)');
    q.querySelector('.ean-ok').ouvintes.click();
    assert.deepStrictEqual([q.hidden, (t.el('fAdd').focos || 0) > focos0], [true, true], 'o OK fecha e volta pro campo');
    /* corrigiu no Bling e bipou de novo: o servidor ainda tinha o detalhe de antes, o de agora confere — escolhe */
    resp = (p) => ({ ok: true, produto: /fresco=1/.test(p.url) ? Object.assign({}, KJ, { ean_bling: NOVO }) : KJ });
    t.el('fAdd').value = NOVO; await t.caixa.buscarProduto(); await folga();
    assert.ok(t.el('escolha').innerHTML.includes('<div class="nome">Luminária Gold</div>') && q.hidden && vm.runInContext('escolhido', t.caixa).ean_bling === NOVO, 'corrigido no Bling: o de agora, escolhido');
    t.clicar({ acao: 'cancelar' }); resp = { ok: true, produto: KJ };
    /* o que confere de primeira: uma pergunta só */
    const nb = buscas().length; t.el('fAdd').value = VELHO; await t.caixa.buscarProduto(); await folga(); t.clicar({ acao: 'cancelar' });
    assert.deepStrictEqual(buscas().slice(nb), ['vizinha=1&q=' + VELHO], 'conferiu: sem a segunda pergunta');
    /* o EAN do Bling: escolhe; no campo da quantidade, o bipe dele soma — o código novo (que o Bling não tem) não */
    t.el('fAdd').value = VELHO; await t.caixa.buscarProduto(); await folga();
    assert.ok(t.el('escolha').innerHTML.includes('<div class="nome">Luminária Gold</div>') && t.el('eanErro').hidden, 'o EAN do Bling: o produto');
    t.el('fQtd').value = VELHO; t.clicar({ acao: 'lancar' }); await folga();
    assert.deepStrictEqual([t.el('fQtd').value, /^\+1 → 1/.test(t.el('msgQtd').textContent)], ['1', true], t.el('msgQtd').textContent);
    t.el('fQtd').value = '1' + NOVO; t.clicar({ acao: 'lancar' }); await folga();
    assert.ok(/esse código de barras não é deste produto/.test(t.el('msgQtd').textContent), t.el('msgQtd').textContent);
    /* (o SKU e o código da caixa também acham — o que a separação aceita) */
    for (const cod of ['kjdd-e-076-gold', '17898680302800']) {
      t.clicar({ acao: 'cancelar' }); t.el('fAdd').value = cod; await t.caixa.buscarProduto(); await folga();
      assert.ok(t.el('escolha').innerHTML.includes('<div class="nome">Luminária Gold</div>') && t.el('eanErro').hidden, cod);
    }
    /* o produto sem o EAN do Bling na resposta (o de antes): segue como sempre */
    t.clicar({ acao: 'cancelar' }); resp = { ok: true, produto: { sku: 'OUTRO', nome: 'Outro', ean: NOVO } };
    t.el('fAdd').value = NOVO; await t.caixa.buscarProduto(); await folga();
    assert.ok(t.el('escolha').innerHTML.includes('<div class="nome">Outro</div>') && t.el('eanErro').hidden, 'sem como conferir: o de antes');
    /* só na vizinha, com o MESMO SKU aqui (outro EAN no Bling daqui): a tela de erro com as duas */
    t.clicar({ acao: 'cancelar' });
    resp = { ok: true, produto: Object.assign({}, KJ, { ean: NOVO, ean_bling: NOVO, caixa: [], empresa: 'girassol', empresa_nome: 'Girassol' }), mesmo_sku_aqui: KJ };
    t.el('fAdd').value = NOVO; await t.caixa.buscarProduto(); await folga();
    assert.ok(!q.hidden && q.innerHTML.includes('<p>Esse código é do KJDD-E-076-GOLD na <b>Girassol</b>.</p>') && q.innerHTML.includes('lá está <b class="ean-cod">7898680302803</b>') && !t.el('escolha').innerHTML.includes('lancar-prod'), q.innerHTML.slice(0, 400));
    q.querySelector('.ean-ok').ouvintes.click();
    /* o código nas DUAS (`ambas`): tocada a que o código não é o EAN do Bling, o erro; a outra, escolhe */
    resp = { ok: true, produto: Object.assign({}, KJ, { ean_bling: NOVO }), ambas: [Object.assign({}, KJ, { ean_bling: NOVO }), Object.assign({}, KJ, { nome: 'Gold da GOOD', empresa: 'good', empresa_nome: 'GOOD' })] };
    t.el('fAdd').value = NOVO; await t.caixa.buscarProduto(); await folga();
    t.clicar({ acao: 'escolher', r: '1' }); await folga();
    assert.ok(!q.hidden && /mas esse não é o EAN do <b>KJDD-E-076-GOLD<\/b> no Bling da GOOD/.test(q.innerHTML) && !t.el('escolha').innerHTML.includes('lancar-prod'), 'a da GOOD: o erro');
    q.querySelector('.ean-ok').ouvintes.click();
    assert.deepStrictEqual(buscas().slice(-1), ['vizinha=1&fresco=1&q=' + NOVO + '&empresa=good'], 'antes do erro, perguntou à GOOD o de agora');
    t.clicar({ acao: 'escolher', r: '0' }); await folga();
    assert.ok(t.el('escolha').innerHTML.includes('<div class="nome">Luminária Gold</div>') && q.hidden, 'a outra: escolhe');
    /* a opção que veio só do ÍNDICE (sem o EAN do Bling — Codex #1181): pergunta à empresa dela e confere com o de agora */
    const doIndice = { id: 7, sku: 'KJDD-E-076-GOLD', nome: 'Gold da GOOD', ean: NOVO, estoque: null, localizacao: '', img: '', empresa: 'good', empresa_nome: 'GOOD' };
    const listaAmbas = { ok: true, produto: Object.assign({}, KJ, { ean_bling: NOVO }), ambas: [Object.assign({}, KJ, { ean_bling: NOVO }), doIndice] };
    resp = (p) => (/empresa=good/.test(p.url) ? { ok: true, produto: Object.assign({}, KJ, { nome: 'Gold da GOOD (Bling)', empresa: 'good', empresa_nome: 'GOOD' }) } : listaAmbas);
    t.clicar({ acao: 'cancelar' }); t.el('fAdd').value = NOVO; await t.caixa.buscarProduto(); await folga();
    t.clicar({ acao: 'escolher', r: '1' }); await folga();
    assert.ok(!q.hidden && /mas esse não é o EAN do <b>KJDD-E-076-GOLD<\/b> no Bling da GOOD — lá está <b class="ean-cod">7898680302803<\/b>/.test(q.innerHTML) && !t.el('escolha').innerHTML.includes('lancar-prod'), 'a do índice: o Bling dela não tem o código — o erro');
    q.querySelector('.ean-ok').ouvintes.click();
    resp = (p) => (/empresa=good/.test(p.url) ? { ok: true, produto: Object.assign({}, KJ, { nome: 'Gold da GOOD (Bling)', ean_bling: NOVO, empresa: 'good', empresa_nome: 'GOOD' }) } : listaAmbas);
    t.clicar({ acao: 'escolher', r: '1' }); await folga();
    assert.ok(t.el('escolha').innerHTML.includes('<div class="nome">Gold da GOOD (Bling)</div>') && q.hidden && vm.runInContext('escolhido', t.caixa).empresa === 'good', 'a do índice, conferida no Bling dela: o produto de agora');
    /* a resposta que é de OUTRO produto (outro SKU ou outra dona) não vale: confere com a da lista */
    for (const outro of [{ sku: 'OUTRO', empresa: 'good', ean_bling: NOVO, caixa: [] }, Object.assign({}, KJ, { ean_bling: NOVO })]) {
      resp = (p) => (/empresa=good/.test(p.url) ? { ok: true, produto: outro } : listaAmbas);
      t.clicar({ acao: 'cancelar' }); t.el('fAdd').value = NOVO; await t.caixa.buscarProduto(); await folga();
      t.clicar({ acao: 'escolher', r: '1' }); await folga();
      assert.ok(t.el('escolha').innerHTML.includes('<div class="nome">Gold da GOOD</div>') && vm.runInContext('escolhido', t.caixa) === doIndice, 'outro produto na resposta: fica o da lista (' + outro.sku + ')');
    }
    /* sem resposta: confere com o que tem (o do índice, sem como saber: escolhe, como antes) */
    resp = (p) => (/empresa=good/.test(p.url) ? null : listaAmbas);
    t.clicar({ acao: 'cancelar' }); t.el('fAdd').value = NOVO; await t.caixa.buscarProduto(); await folga();
    t.clicar({ acao: 'escolher', r: '1' }); await folga();
    assert.ok(vm.runInContext('escolhido', t.caixa) === doIndice && q.hidden, 'sem resposta: o da lista');
    /* a DAQUI que veio só do índice: pergunta a esta empresa — a tela do galpão dividido sabe quem ela é; sem a casa, não há
       a quem perguntar (escolhe, como antes) */
    const daquiIdx = { id: 8, sku: 'KJDD-E-076-GOLD', nome: 'Gold daqui (índice)', ean: NOVO, estoque: null, localizacao: '', img: '', pm_falta: [] };
    const listaDaqui = { ok: true, produto: daquiIdx, ambas: [daquiIdx, Object.assign({}, KJ, { ean_bling: NOVO, empresa: 'good', empresa_nome: 'GOOD' })] };
    resp = listaDaqui; t.clicar({ acao: 'cancelar' }); t.el('fAdd').value = NOVO; await t.caixa.buscarProduto(); await folga();
    const nd = buscas().length; t.clicar({ acao: 'escolher', r: '0' }); await folga();
    assert.ok(buscas().length === nd && vm.runInContext('escolhido', t.caixa) === daquiIdx, 'sem a casa: escolhe o do índice, como antes');
    let fimTc = null, listaTc = listaDaqui;
    const tc = montar({ casa: { id: 'girassol', nome: 'Girassol' }, rotas: { '/localizacao-ver': verCod, '/buscar-produto': (p) => (/empresa=girassol/.test(p.url) ? (fimTc ? fimTc() : { ok: true, produto: KJ }) : listaTc) } }); await folga();
    tc.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: tc.el('detalhe') }); await folga();
    tc.el('fAdd').value = NOVO; await tc.caixa.buscarProduto(); await folga();
    tc.clicar({ acao: 'escolher', r: '0' }); await folga();
    assert.ok(tc.pedidos.some((p) => /\/buscar-produto\?vizinha=1&fresco=1&q=7898680307983&empresa=girassol$/.test(p.url)) && !tc.el('eanErro').hidden &&
      /no Bling da Girassol — lá está <b class="ean-cod">7898680302803<\/b>/.test(tc.el('eanErro').innerHTML), 'com a casa: pergunta a esta empresa — o Bling daqui não tem o código, o erro');
    tc.el('eanErro').querySelector('.ean-ok').ouvintes.click();
    /* bipou OUTRO produto enquanto a resposta não vinha (Codex #1181): a resposta de antes não escolhe por cima da busca nova */
    let novaBusca = null;
    fimTc = () => { tc.el('fAdd').value = 'LIXA-80'; novaBusca = tc.caixa.buscarProduto(); return { ok: true, produto: Object.assign({}, KJ, { ean_bling: NOVO }) }; };
    tc.clicar({ acao: 'escolher', r: '0' }); await folga(); await novaBusca; await folga();
    assert.ok(tc.el('eanErro').hidden && !tc.el('escolha').innerHTML.includes('lancar-prod') && vm.runInContext('escolhido', tc.caixa) === null, 'bipou de novo: a resposta velha não escolhe');
    /* tocou noutra opção enquanto a 1ª resposta não vinha: vale o último toque */
    const certa = Object.assign({}, KJ, { nome: 'Gold da GOOD conferido', ean_bling: NOVO, empresa: 'good', empresa_nome: 'GOOD' });
    const doisToques = { ok: true, produto: daquiIdx, ambas: [daquiIdx, certa] };
    listaTc = doisToques; fimTc = null;
    tc.el('fAdd').value = NOVO; await tc.caixa.buscarProduto(); await folga();
    fimTc = () => { fimTc = null; tc.clicar({ acao: 'escolher', r: '1' }); return { ok: true, produto: Object.assign({}, KJ, { ean_bling: NOVO }) }; };
    tc.clicar({ acao: 'escolher', r: '0' }); await folga();
    assert.ok(vm.runInContext('escolhido', tc.caixa) === certa && tc.el('escolha').innerHTML.includes('<div class="nome">Gold da GOOD conferido</div>'), 'o último toque vale, não a resposta atrasada do 1º');
    /* tocou Cancelar enquanto a resposta não vinha: nada escolhido */
    tc.clicar({ acao: 'cancelar' }); tc.el('fAdd').value = NOVO; await tc.caixa.buscarProduto(); await folga();
    fimTc = () => { fimTc = null; tc.clicar({ acao: 'cancelar' }); return { ok: true, produto: Object.assign({}, KJ, { ean_bling: NOVO }) }; };
    tc.clicar({ acao: 'escolher', r: '0' }); await folga();
    assert.ok(vm.runInContext('escolhido', tc.caixa) === null && !tc.el('escolha').innerHTML.includes('lancar-prod'), 'cancelou: a resposta não escolhe');
    t.clicar({ acao: 'cancelar' }); }

  /* ═══ 01/12 — MAIS RÁPIDO E MAIS LARGO. O dono: "pra ficar mais rápido, o card já vir com possibilidade de mover e contei,
     já virem aberto […] quando eu bipo uma localização ou seleciono uma localização no mapa, faz a telinha descer já pro
     card embaixo que mostra o prédio. e coloca um título no card […] o último card que edita os produtos no apartamento,
     coloca um título nele também […] onde está o texto Não está aqui adiciona (deletar) […] a tela tá muito enxuta no
     notebook, dá pra crescer, alargar mais […] aquele botãozinho igual tem no dashboard pra subir home […] além de uma
     setinha pra cima pra subir 1 card, e setinha pra baixo pra descer 1 card" ═══ */
  const itemDe = (i) => ({ closest: (sel) => (sel === '.item[data-i]' ? { dataset: { i: String(i) } } : null) });
  const tecla = (t, classe, i, key) => { let parou = 0; t.el('local').ouvintes.keydown({ key: key || 'Enter', preventDefault() { parou++; },
    target: { classList: { contains: (k) => k === classe }, closest: (sel) => (sel === '.item[data-i]' && i != null ? { dataset: { i: String(i) } } : null) } }); if (classe === 'qm') t.sim(); return parou; };
  const subDe = (t, i) => t.el('local').querySelector('.item[data-i="' + i + '"] .sub');
  /* ═══ 07/12 (WMS v121) — O EAN DO BLING DE AGORA: o lançamento leva o EAN do Bling (`produto.ean_bling` — vale em todas as
     posições: scripts/teste-wms-ean-bling.js, parte C); e o "Contei" de um produto que a posição guarda com o EAN de antes
     aceita o que o Bling diz agora (o dono: o "Contei" aceita o código que o Bling disser) ═══ */
  { const NOVO = '7898680307983', VELHO = '7898680302803';
    const verKJ = (p) => ({ ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 2 },
      itens: [{ sku: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', ean: VELHO, qtd: 4, fila: {} }, { sku: 'GOOD-9', nome: 'Da GOOD', ean: '7890000000028', qtd: 1, fila: {}, empresa: 'good', empresa_nome: 'GOOD' }] });
    let bling = (p) => ({ ok: true, produto: { sku: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', ean: NOVO, ean_bling: NOVO, caixa: [] } });
    const t = montar({ rotas: { '/localizacao-ver': verKJ, '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }), '/buscar-produto': (p) => bling(p) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    const perguntas = () => t.pedidos.filter((p) => p.caminho === '/buscar-produto').map((p) => p.url.replace(/^[^?]*\?/, ''));
    const corpos = () => t.pedidos.filter((p) => p.caminho === '/localizacao-definir').map((p) => p.corpo);
    const qc = () => subDe(t, 0).querySelector('.qc'), mc = () => subDe(t, 0).querySelector('[data-mc]').textContent;
    t.clicar({ acao: 'abrirc' }, itemDe(0));
    /* o código novo (o Bling já tem, a posição guarda o velho): pergunta ao Bling, só pelo SKU, com o de agora — e soma */
    qc().value = NOVO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([perguntas(), qc().value, /^\+1 → 1/.test(mc())], [['vizinha=1&sku=1&fresco=1&q=KJDD-E-076-GOLD'], '1', true], mc());
    /* o próximo bipe já sabe: não pergunta de novo */
    qc().value = '1' + NOVO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([perguntas().length, qc().value], [1, '2'], 'uma pergunta por produto');
    /* o velho (que o Bling não tem mais) agora não confere */
    qc().value = '2' + VELHO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.ok(/esse código de barras não é deste produto/.test(mc()) && perguntas().length === 1, mc());
    /* lançou: vai o EAN do Bling de agora (vale em todas as posições do produto) */
    subDe(t, 0).querySelector('.qmasterN').checked = true; qc().value = '5'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual(Object.assign({}, corpos().slice(-1)[0], { codigo: undefined }), { codigo: undefined, sku: 'KJDD-E-076-GOLD', qtd: 5, master: false, produto: { ean_bling: NOVO } }, 'o Contei leva o EAN de agora');
    /* o Bling diz OUTRO EAN: não confere (e não pergunta de novo) */
    t.clicar({ acao: 'abrirc' }, itemDe(0));
    bling = () => ({ ok: true, produto: { sku: 'KJDD-E-076-GOLD', nome: 'Luminária Gold', ean_bling: '7890000000035', caixa: [] } });
    qc().value = NOVO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.ok(/esse código de barras não é deste produto — confira/.test(mc()) && qc().value === '' && perguntas().length === 2, mc());
    /* sem resposta do Bling (ou a resposta de OUTRO produto, ou de outra dona): não dá pra saber — não soma, diz, e o próximo bipe pergunta de novo */
    for (const ruim of [() => { throw new Error('fora'); }, () => ({ ok: true, produto: { sku: 'OUTRO', ean_bling: NOVO } }), () => ({ ok: true, produto: { sku: 'KJDD-E-076-GOLD', ean_bling: NOVO, empresa: 'good' } }), () => ({ ok: true, produto: { sku: 'KJDD-E-076-GOLD' } })]) {
      t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga(); t.clicar({ acao: 'abrirc' }, itemDe(0));
      bling = ruim; const n = perguntas().length;
      qc().value = NOVO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
      assert.ok(/não deu pra conferir no Bling agora/.test(mc()) && qc().value === '' && perguntas().length === n + 1, mc());
      bling = () => ({ ok: true, produto: { sku: 'KJDD-E-076-GOLD', ean_bling: NOVO, caixa: [] } });
      qc().value = NOVO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
      assert.ok(/^\+1 → 1/.test(mc()) && perguntas().length === n + 2, 'o próximo bipe pergunta de novo: ' + mc());
    }
    /* o bipe que chega enquanto a pergunta não voltou: não pergunta outra vez */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga(); t.clicar({ acao: 'abrirc' }, itemDe(0));
    let solta = null; bling = () => new Promise((ok) => { solta = () => ok({ ok: true, produto: { sku: 'KJDD-E-076-GOLD', ean_bling: NOVO, caixa: [] } }); });
    const n2 = perguntas().length;
    qc().value = NOVO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.strictEqual(mc(), 'conferindo o código no Bling…');
    t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.strictEqual(perguntas().length, n2 + 1, 'enquanto pergunta, o Enter de novo não pergunta outra vez');
    solta(); await folga();
    assert.ok(/^\+1 → 1/.test(mc()), mc());
    /* (Codex #1184) o campo que mudou enquanto o Bling respondia (digitaram a quantidade): a resposta não soma, não lança e não
       apaga o que foi digitado — só o "conferindo" sai */
    for (const resposta of [{ ok: true, produto: { sku: 'KJDD-E-076-GOLD', ean_bling: NOVO, caixa: [] } }, null]) {
      t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga(); t.clicar({ acao: 'abrirc' }, itemDe(0));
      bling = () => new Promise((ok) => { solta = () => ok(resposta); });
      const nd = corpos().length;
      qc().value = NOVO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
      subDe(t, 0).querySelector('.qmasterN').checked = true; qc().value = '5'; solta(); await folga();
      assert.deepStrictEqual([qc().value, corpos().length, mc()], ['5', nd, ''], 'o 5 digitado fica (resposta ' + (resposta ? 'boa' : 'ruim') + ')');
    }
    /* a resposta que chega com a tela já em outra posição: não escreve */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga(); t.clicar({ acao: 'abrirc' }, itemDe(0));
    const sub0 = subDe(t, 0);
    qc().value = NOVO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-01' }, { dentroDe: t.el('detalhe') }); await folga();
    solta(); await folga();
    assert.strictEqual(sub0.querySelector('[data-mc]').textContent, 'conferindo o código no Bling…', 'outra posição: a resposta velha não soma');
    /* o produto da OUTRA empresa: pergunta à dona dele */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga(); t.clicar({ acao: 'abrirc' }, itemDe(1));
    bling = () => ({ ok: true, produto: { sku: 'GOOD-9', ean_bling: '7890000000042', caixa: [], empresa: 'good', empresa_nome: 'GOOD' } });
    subDe(t, 1).querySelector('.qc').value = '7890000000042'; t.clicar({ acao: 'salvarq' }, itemDe(1)); await folga();
    assert.deepStrictEqual([perguntas().slice(-1)[0], /^\+1 → 1/.test(subDe(t, 1).querySelector('[data-mc]').textContent)], ['vizinha=1&sku=1&fresco=1&q=GOOD-9&empresa=good', true]);
    /* o código que a posição já guarda: soma sem perguntar (como sempre) */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga(); t.clicar({ acao: 'abrirc' }, itemDe(0));
    const n3 = perguntas().length;
    qc().value = VELHO; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([perguntas().length, /^\+1 → 1/.test(mc())], [n3, true]);
    subDe(t, 0).querySelector('.qmasterN').checked = true; qc().value = '3'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.ok(!('produto' in corpos().slice(-1)[0]), 'sem saber o EAN do Bling, o Contei não leva produto (como antes)');
    /* o LANÇAR (o produto da busca): leva o EAN do Bling; o produto sem ele (o de antes), não */
    for (const [prod, esperado] of [[{ sku: 'LIXA-80', nome: 'Lixa', ean: '7890000000059', ean_bling: '7890000000066', caixa: [] }, { nome: 'Lixa', ean: '7890000000059', ean_bling: '7890000000066' }],
      [{ sku: 'LIXA-80', nome: 'Lixa', ean: '7890000000059' }, { nome: 'Lixa', ean: '7890000000059' }], [{ sku: 'LIXA-80', nome: 'Lixa', ean: '', ean_bling: '', caixa: [] }, { nome: 'Lixa', ean: '' }]]) {
      bling = () => ({ ok: true, produto: prod });
      t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
      t.el('fAdd').value = 'LIXA-80'; await t.caixa.buscarProduto(); await folga();
      t.el('fMasterN').checked = true; t.el('fQtd').value = '2'; t.clicar({ acao: 'lancar' }); await folga();
      const c = corpos().slice(-1)[0];
      assert.deepStrictEqual([c.sku, JSON.parse(JSON.stringify(c.produto))], ['LIXA-80', esperado], JSON.stringify(c));
    } }
  /* 23/12 (6g4b — D22, o dono: "pede pra colocar junto sim, é melhor") — AS SOLTAS JUNTO DAS CAIXAS FECHADAS, na contagem: o campo
     "🧩 soltas junto" na ✏️ Contagem Total e no card de lançar (lib/checkout/painel/soltas-mover-galpao); a quantidade continua o TOTAL da
     posição e as caixas são o total menos as soltas; o pedido leva `soltas` só com o Sim e só quando tem; o selo da posição diz as duas */
  { const verS = (p) => ({ ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 2 },
      itens: [{ sku: 'DISCO-115', qtd: 32, fila: {}, master: true, por_caixa: 10, soltas: 2, medida: { l: 40, a: 30, p: 20 }, contado_em: '2026-12-23T10:00:00.000Z', contado_por: 'Adriano' }, { sku: 'LIXA-80', qtd: 2, fila: {}, contado_em: '2026-12-23T10:00:00.000Z', contado_por: 'Adriano' }] });
    const t = montar({ rotas: { '/localizacao-ver': verS, '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }),
      '/buscar-produto': () => ({ ok: true, produto: { sku: 'DISCO-115', nome: 'Disco', ean: '789' } }),
      '/localizacao-produto': () => ({ ok: true, sku: 'DISCO-115', total: 32, locais: [{ endereco: 'A-02-01-02', qtd: 32, master: true, por_caixa: 10, soltas: 2 }], fila: {}, por_caixa: 10, medida_caixa: { l: 40, a: 30, p: 20 } }) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    assert.ok(t.el('local').innerHTML.includes('<span class="tag-master" title="caixa master fechada">📦 caixa master de 10</span><span class="tag-master" title="peças soltas junto das caixas fechadas">🧩 2 soltas</span>'), 'o selo das soltas do lado do da caixa master');
    const corpos = () => t.pedidos.filter((p) => p.caminho === '/localizacao-definir').map((p) => p.corpo);
    /* a ✏️ Contagem Total: as soltas que a posição já tem vêm no campo; na que não é mista, vazio */
    t.clicar({ acao: 'abrirc' }, itemDe(0)); t.clicar({ acao: 'abrirc' }, itemDe(1));
    assert.deepStrictEqual([subDe(t, 0).querySelector('.qsol').value, subDe(t, 1).querySelector('.qsol').value], ['2', ''], 'as soltas da posição já vêm no campo');
    const s0 = subDe(t, 0), m0 = () => s0.querySelector('[data-mc]').textContent;
    s0.querySelector('.qmaster').checked = true; s0.querySelector('.qmaster').ouvintes.change(); await folga();
    /* a conta: (total − soltas) tem que fechar em caixas */
    s0.querySelector('.qc').value = '33'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([corpos().length, /^⚠️ 31 peças não fecham caixas de 10 \(3 caixa\(s\) e 1 a mais\)/.test(m0())], [0, true], '33 − 2 soltas = 31: não fecha — ' + m0());
    for (const [v, re] of [['x', /"soltas junto": digite só o número/], ['40', /são 40 soltas em 33 peças — confira/], ['33', /as 33 peças estão todas soltas: não é 📦 caixa master fechada — responda Não/]]) {
      s0.querySelector('.qsol').value = v; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
      assert.deepStrictEqual([corpos().length, re.test(m0())], [0, true], 'soltas ' + v + ': ' + m0());
    }
    s0.querySelector('.qsol').value = '3'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual(corpos().map((c) => [c.sku, c.qtd, c.master, c.por_caixa, c.soltas]), [['DISCO-115', 33, true, 10, 3]], 'a Contagem Total leva o total e as soltas');
    assert.ok(/✅ DISCO-115: 33 em A-02-01-02 \(📦 caixa master fechada — 3 caixas de 10 \+ 🧩 3 soltas\)/.test(t.el('msgAdd').textContent), t.el('msgAdd').textContent);
    /* sem soltas (campo vazio): o pedido NÃO leva `soltas` — a contagem de sempre */
    t.clicar({ acao: 'abrirc' }, itemDe(0)); await folga();
    { const s1 = subDe(t, 0); s1.querySelector('.qmaster').checked = true; s1.querySelector('.qsol').value = ''; s1.querySelector('.qc').value = '30'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga(); }
    assert.deepStrictEqual([corpos().slice(-1).map((c) => [c.qtd, c.master, c.por_caixa, 'soltas' in c])[0], /\(📦 caixa master fechada — 3 caixas de 10\)/.test(t.el('msgAdd').textContent)], [[30, true, 10, false], true], 'vazio: sem o campo no pedido');
    /* com o Não, as soltas do campo não vão (não é caixa master) */
    t.clicar({ acao: 'abrirc' }, itemDe(0)); await folga();
    { const s2 = subDe(t, 0); s2.querySelector('.qmaster').checked = false; s2.querySelector('.qmasterN').checked = true; s2.querySelector('.qsol').value = '2'; s2.querySelector('.qc').value = '7'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga(); }
    assert.deepStrictEqual(corpos().slice(-1).map((c) => [c.qtd, c.master, 'soltas' in c, 'por_caixa' in c])[0], [7, false, false, false], 'o Não: sem soltas');
    /* o card de lançar */
    t.el('fAdd').value = 'DISCO-115'; await t.caixa.buscarProduto(); await folga();
    assert.ok(t.el('escolha').innerHTML.includes('> peças por caixa</label><label class="por-caixa sol-junto" title="peças deste produto que estão SOLTAS aqui, junto das caixas fechadas (vazio: nenhuma)"><input class="qsol" id="fSoltas" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0"> 🧩 soltas junto</label>'), 'o campo das soltas logo depois das peças por caixa');
    t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    { const antes = corpos().length;
      t.el('fPorCaixa').value = '10'; t.el('fSoltas').value = '40'; t.el('fQtd').value = '22'; await t.caixa.lancar(); await folga();
      assert.deepStrictEqual([corpos().length - antes, /são 40 soltas em 22 peças — confira/.test(t.el('msgQtd').textContent)], [0, true], 'o card de lançar: as soltas que não valem não vão — ' + t.el('msgQtd').textContent); }
    t.el('fPorCaixa').value = '10'; t.el('fSoltas').value = '2'; t.el('fQtd').value = '22'; await t.caixa.lancar(); await folga();
    assert.deepStrictEqual(corpos().slice(-1).map((c) => [c.sku, c.qtd, c.master, c.por_caixa, c.soltas])[0], ['DISCO-115', 22, true, 10, 2], 'o card de lançar leva as soltas');
    assert.ok(/✅ DISCO-115: 22 em A-02-01-02 \(📦 caixa master fechada — 2 caixas de 10 \+ 🧩 2 soltas\)/.test(t.el('msgAdd').textContent), t.el('msgAdd').textContent);
    assert.ok(HTML.includes(".por-caixa[hidden]~.sol-junto{display:none}"), 'as soltas somem junto com o "peças por caixa" (sem o Sim)'); }
  /* 05/12 — 📦 CAIXA MASTER FECHADA (o dono: "coloca opção caixa master fechada"): a marcação no lançamento — na ✏️ Contagem
     Total e no card de lançar, já marcada quando o que está contado ali é master —, vai no pedido só marcada e com peça; o
     selo na posição e no produto */
  { const verM = (p) => ({ ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 2 },
      itens: [{ sku: 'DISCO-115', qtd: 6, fila: {}, master: true, por_caixa: 3, medida: { l: 40, a: 30, p: 20 }, contado_em: '2026-12-05T10:00:00.000Z', contado_por: 'Adriano' }, { sku: 'LIXA-80', qtd: 2, fila: {}, contado_em: '2026-12-05T10:00:00.000Z', contado_por: 'Adriano' }] });
    const t = montar({ rotas: { '/localizacao-ver': verM, '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }),
      '/buscar-produto': () => ({ ok: true, produto: { sku: 'DISCO-115', nome: 'Disco', ean: '789' } }),
      '/localizacao-produto': (p) => (/LIXA/.test(p.url) ? { ok: true, sku: 'LIXA-80', total: 2, locais: [{ endereco: 'A-02-01-02', qtd: 2 }], fila: {}, por_caixa: 4, medida_caixa: { l: 25.5, a: 12, p: 8 } }
        : { ok: true, sku: 'DISCO-115', total: 8, locais: [{ endereco: 'A-02-01-02', qtd: 6, master: true, por_caixa: 3 }, { endereco: 'B-01-01-01', qtd: 2 }], fila: {}, por_caixa: 3 }) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    const h = t.el('local').innerHTML;
    assert.ok(h.includes('por Adriano<span class="tag-master" title="caixa master fechada">📦 caixa master de 3</span><span class="tag-master" title="a medida da caixa master">📏 40 × 30 × 20 cm</span></div>') && (h.match(/tag-master/g) || []).length === 2, 'o selo na posição, só no que é master (com as peças por caixa e, 09/12, a 📏 da caixa num selo dela)');
    assert.ok(HTML.includes('.master-marca input[type=radio]{width:20px;height:20px;margin:0;padding:0;flex:none;') && HTML.indexOf('.master-marca input[type=radio]') > HTML.indexOf('.forma input{width:150px}'), 'o Sim e o Não não viram campo (a regra vem depois das de input)');
    assert.ok(HTML.includes('  .forma .master-marca{order:1;flex:1 1 100%;margin-top:0}') && HTML.includes('    .forma .master-marca{order:0;flex:1 1 100%} .forma .master-marca label{flex:none}'), 'no computador, a linha de baixo (o Salvar do lado do campo); no celular, a linha dela antes do Salvar');
    const corpos = () => t.pedidos.filter((p) => p.caminho === '/localizacao-definir').map((p) => p.corpo);
    t.clicar({ acao: 'abrirc' }, itemDe(0));
    t.clicar({ acao: 'abrirc' }, itemDe(1));
    const PC = '<label class="por-caixa" title="quantas peças vêm em cada caixa master" hidden><input class="qpc" inputmode="numeric" autocomplete="off" maxlength="4"> peças por caixa</label><label class="por-caixa sol-junto" title="peças deste produto que estão SOLTAS aqui, junto das caixas fechadas (vazio: nenhuma)"><input class="qsol" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0"> 🧩 soltas junto</label>';
    const PERG = (nome, resp, ids) => '<div class="master-marca" role="radiogroup" title="TUDO o que está aqui deste produto está em caixa master fechada?">📦 Caixa master fechada?' +
      '<label><input type="radio" name="' + nome + '"' + (ids ? ' id="' + ids[0] + '"' : ' class="qmaster"') + (resp === true ? ' checked' : '') + '> Sim</label>' +
      '<label><input type="radio" name="' + nome + '"' + (ids ? ' id="' + ids[1] + '"' : ' class="qmasterN"') + (resp === false ? ' checked' : '') + '> Não</label></div>';
    const MED = (id) => '<div class="med-caixa"' + (id ? ' id="' + id + '"' : '') + ' title="a medida da caixa master, em cm" hidden>📏 caixa em cm <span class="cx-tres"><input class="cx-l" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="larg." aria-label="largura (cm)"> × ' +
      '<input class="cx-a" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="alt." aria-label="altura (cm)"> × <input class="cx-p" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="prof." aria-label="profundidade (cm)"></span></div>';
    const medDe = (bloco) => ['l', 'a', 'p'].map((c) => bloco.querySelector('.cx-' + c).value);
    const pora = (bloco, v) => ['l', 'a', 'p'].forEach((c, i) => { bloco.querySelector('.cx-' + c).value = v[i]; });
    assert.deepStrictEqual([subDe(t, 0).querySelector('.ct').innerHTML.includes(PERG('qmr0', true) + PC + MED()), subDe(t, 1).querySelector('.ct').innerHTML.includes(PERG('qmr1') + PC + MED())], [true, true],
      '(passo 3b) a pergunta Sim/Não: já respondida "Sim" onde o contado é master, sem resposta onde não foi respondida; as peças por caixa logo depois');
    { const nao = vm.runInContext("perguntaMaster('qmr5', false)", t.caixa);
      assert.ok(nao.includes('<input type="radio" name="qmr5" class="qmasterN" checked> Não') && !nao.includes('class="qmaster" checked'), '(passo 3b) o Não de antes já vem marcado'); }
    /* 05/12 (passo 3b) — quantas peças em cada caixa: a desta posição já vem; o total fecha em caixas inteiras; sem ela, não vai */
    assert.deepStrictEqual([subDe(t, 0).querySelector('.qpc').value, subDe(t, 1).querySelector('.qpc').value], ['3', ''], 'a desta posição já vem preenchida');
    /* 09/12 (v138) — 📏 a medida da caixa desta posição também (com vírgula); a mostra/esconde junto das peças por caixa */
    assert.deepStrictEqual([medDe(subDe(t, 0).querySelector('.med-caixa')), subDe(t, 1).querySelector('.med-caixa').hidden], [['40', '30', '20'], true], 'a da posição; escondida sem o Sim');
    subDe(t, 0).querySelector('.qmaster').checked = true; subDe(t, 0).querySelector('.qmaster').ouvintes.change(); await folga();
    assert.deepStrictEqual([subDe(t, 0).querySelector('.por-caixa').hidden, subDe(t, 0).querySelector('.med-caixa').hidden], [false, false], 'com o Sim, aparece junto das peças por caixa');
    const nDef = () => corpos().length;
    subDe(t, 0).querySelector('.qmaster').checked = true; subDe(t, 0).querySelector('.qc').value = '7'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([nDef(), subDe(t, 0).querySelector('[data-mc]').textContent], [0, '⚠️ 7 peças não fecham caixas de 3 (2 caixa(s) e 1 a mais) — confira; se sobram soltas junto das caixas, ponha em \"🧩 soltas junto\"; ou conte sem a marca'], 'não fecha em caixas: não vai');
    subDe(t, 0).querySelector('.qpc').value = ''; subDe(t, 0).querySelector('.qc').value = '6'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([nDef(), subDe(t, 0).querySelector('[data-mc]').textContent], [0, '⚠️ quantas peças vêm em cada caixa master? (de 2 a 9999)'], 'sem as peças por caixa: não vai');
    subDe(t, 0).querySelector('.qpc').value = '1'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([nDef(), subDe(t, 0).querySelector('[data-mc]').textContent], [0, '⚠️ quantas peças vêm em cada caixa master? (de 2 a 9999)'], 'caixa de 1 não é caixa');
    subDe(t, 0).querySelector('.qpc').value = '3'; pora(subDe(t, 0).querySelector('.med-caixa'), ['40', '', '20']); t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([nDef(), subDe(t, 0).querySelector('[data-mc]').textContent, subDe(t, 0).querySelector('.med-caixa').querySelector('.cx-a').focos],
      [0, '⚠️ a medida da 📦 caixa master: altura em cm (largura × altura × profundidade, de 0,1 a 500)', 1], '(09/12) sem a 📏: não vai, e o foco no campo que falta');
    pora(subDe(t, 0).querySelector('.med-caixa'), ['40', '30,5', '0']); t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([nDef(), subDe(t, 0).querySelector('[data-mc]').textContent], [0, '⚠️ a medida da 📦 caixa master: profundidade em cm (largura × altura × profundidade, de 0,1 a 500)'], 'a 📏 zero não vale');
    pora(subDe(t, 0).querySelector('.med-caixa'), ['40', '30,5', '20']); t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    subDe(t, 1).querySelector('.qc').value = '3'; t.clicar({ acao: 'salvarq' }, itemDe(1)); await folga();
    assert.deepStrictEqual([nDef(), subDe(t, 1).querySelector('[data-mc]').textContent], [1, '⚠️ responda: está em 📦 caixa master fechada? (Sim ou Não)'], '(passo 3b) sem responder: não vai');
    subDe(t, 1).querySelector('.qmasterN').checked = true; t.clicar({ acao: 'salvarq' }, itemDe(1)); await folga();
    /* marcar a caixinha mostra o campo e traz a última conhecida do produto (o quadro aberto de novo: a posição recarregou) */
    t.clicar({ acao: 'abrirc' }, itemDe(1));
    assert.strictEqual(subDe(t, 1).querySelector('.por-caixa').hidden, true, 'desmarcada: o campo fica escondido');
    subDe(t, 1).querySelector('.qmasterN').checked = true; subDe(t, 1).querySelector('.qmasterN').ouvintes.change(); await folga();
    assert.strictEqual(subDe(t, 1).querySelector('.por-caixa').hidden, true, 'o Não: o campo continua escondido');
    subDe(t, 1).querySelector('.qmasterN').checked = false; subDe(t, 1).querySelector('.qmaster').checked = true; subDe(t, 1).querySelector('.qmaster').ouvintes.change(); await folga();
    assert.deepStrictEqual([subDe(t, 1).querySelector('.por-caixa').hidden, subDe(t, 1).querySelector('.qpc').value, t.pedidos.some((p) => p.url.includes('/localizacao-produto?sku=LIXA-80'))], [false, '4', true], 'a última conhecida do produto');
    assert.deepStrictEqual([subDe(t, 1).querySelector('.med-caixa').hidden, medDe(subDe(t, 1).querySelector('.med-caixa'))], [false, ['25,5', '12', '8']], '(09/12) e a 📏 da última conhecida (com vírgula)');
    subDe(t, 1).querySelector('.qc').value = '8'; t.clicar({ acao: 'salvarq' }, itemDe(1)); await folga();
    subDe(t, 0).querySelector('.qmaster').checked = true; subDe(t, 0).querySelector('.qc').value = '0'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual(corpos(), [{ codigo: 'A-02-01-02', sku: 'DISCO-115', qtd: 6, master: true, por_caixa: 3, medida: { l: 40, a: 30.5, p: 20 } }, { codigo: 'A-02-01-02', sku: 'LIXA-80', qtd: 3, master: false },
      { codigo: 'A-02-01-02', sku: 'LIXA-80', qtd: 8, master: true, por_caixa: 4, medida: { l: 25.5, a: 12, p: 8 } }, { codigo: 'A-02-01-02', sku: 'DISCO-115', qtd: 0 }], 'o Sim vai com as peças por caixa e a 📏; o Não vai como resposta; o 0 (não tem nada) nunca leva');
    /* o card de lançar: já marcada quando o que está contado aqui é master; marcada vai, desmarcada não */
    t.caixa.escolher({ sku: 'DISCO-115', nome: 'Disco', ean: '789' }); await folga();
    assert.ok(t.el('escolha').innerHTML.includes(PERG('fMasterR', true, ['fMaster', 'fMasterN']) + '<label class="por-caixa" id="fPorCaixaR" title="quantas peças vêm em cada caixa master" hidden><input class="qpc" id="fPorCaixa" inputmode="numeric" autocomplete="off" maxlength="4"> peças por caixa</label><label class="por-caixa sol-junto" title="peças deste produto que estão SOLTAS aqui, junto das caixas fechadas (vazio: nenhuma)"><input class="qsol" id="fSoltas" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0"> 🧩 soltas junto</label>' + MED('fMedCaixa') + '<div class="master-marca sem-ean" title="as peças deste produto, aqui, estão SEM a etiqueta do código de barras (EAN) — fica uma tarefa pra etiquetar depois"><label><input type="checkbox" id="fSemEan"> 🏷️ Sem etiqueta EAN</label></div>' + '<div class="cx-dif" id="cxDifR" hidden><button type="button" data-acao="cxnova">🔖 Caixa de tamanho diferente? Cadastrar com código</button></div></div><div id="cxNova"></div>'), t.el('escolha').innerHTML.slice(-900));
    assert.deepStrictEqual([t.el('fPorCaixa').value, medDe(t.el('fMedCaixa'))], ['3', ['40', '30', '20']], 'a desta posição já vem preenchida (e a 📏 dela)');
    t.el('fMaster').checked = true; t.el('fQtd').value = '4'; await t.caixa.lancar(); await folga();
    assert.deepStrictEqual([corpos().length, t.el('msgQtd').textContent], [4, '⚠️ 4 peças não fecham caixas de 3 (1 caixa(s) e 1 a mais) — confira; se sobram soltas junto das caixas, ponha em \"🧩 soltas junto\"; ou conte sem a marca'], 'não fecha em caixas: não vai');
    t.el('fMedCaixa').querySelector('.cx-l').value = ''; t.el('fQtd').value = '6'; await t.caixa.lancar(); await folga();
    assert.deepStrictEqual([corpos().length, t.el('msgQtd').textContent, t.el('fMedCaixa').querySelector('.cx-l').focos], [4, '⚠️ a medida da 📦 caixa master: largura em cm (largura × altura × profundidade, de 0,1 a 500)', 1], '(09/12) sem a 📏: não vai');
    t.el('fMedCaixa').querySelector('.cx-l').value = '40'; await t.caixa.lancar(); await folga();
    t.caixa.escolher({ sku: 'LIXA-80', nome: 'Lixa' }); await folga();
    assert.ok(t.el('escolha').innerHTML.includes(PERG('fMasterR', undefined, ['fMaster', 'fMasterN'])));
    t.el('fMaster').checked = false; t.el('fMasterN').checked = false; t.el('fQtd').value = '5'; await t.caixa.lancar(); await folga();
    assert.deepStrictEqual([corpos().length, t.el('msgQtd').textContent], [5, '⚠️ responda: está em 📦 caixa master fechada? (Sim ou Não)'], '(passo 3b) sem responder: não vai');
    t.el('fMasterN').checked = true; t.el('fMasterN').ouvintes.change(); await folga();
    assert.strictEqual(t.el('msgQtd').textContent, '', 'respondeu: o aviso sai');
    await t.caixa.lancar(); await folga();
    t.caixa.escolher({ sku: 'LIXA-80', nome: 'Lixa' }); await folga();
    pora(t.el('fMedCaixa'), ['', '', '']);   /* (o card é o mesmo elemento: a 📏 do produto de antes sai — a tela monta um card novo) */
    assert.deepStrictEqual([t.el('fPorCaixaR').hidden, t.el('fPorCaixa').value, t.el('fMedCaixa').hidden], [true, '', true], 'desmarcada: escondido e vazio');
    t.el('fMasterN').checked = false; t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    assert.deepStrictEqual([t.el('fPorCaixaR').hidden, t.el('fPorCaixa').value, t.el('fMedCaixa').hidden, medDe(t.el('fMedCaixa'))], [false, '4', false, ['25,5', '12', '8']], 'marcar traz a última conhecida do produto (e a 📏 dela)');
    t.el('fPorCaixa').value = '5'; t.el('fMedCaixa').querySelector('.cx-p').value = '9'; t.el('fQtd').value = '10'; await t.caixa.lancar(); await folga();   /* (a caixa deste lote é outra: a pessoa muda — as peças e a 📏) */
    t.caixa.escolher({ sku: 'DISCO-115', nome: 'Disco', ean: '789' }); await folga();
    t.el('fMaster').checked = true; t.el('fQtd').value = '0'; await t.caixa.lancar(); await folga();
    assert.deepStrictEqual(corpos().slice(4).map((c) => [c.sku, c.qtd, c.master, c.por_caixa, c.medida]), [['DISCO-115', 6, true, 3, { l: 40, a: 30, p: 20 }], ['LIXA-80', 5, false, undefined, undefined], ['LIXA-80', 10, true, 5, { l: 25.5, a: 12, p: 9 }], ['DISCO-115', 0, undefined, undefined, undefined]], 'o Sim leva a 📏; o Não vai como resposta; o 0 (não tem nada) nunca leva');
    /* (passo 3b) o 0 ("não tem nada aqui") não pergunta: vai sem resposta */
    t.caixa.escolher({ sku: 'LIXA-80', nome: 'Lixa' }); await folga();
    t.el('fMaster').checked = false; t.el('fMasterN').checked = false; t.el('fQtd').value = '0'; await t.caixa.lancar(); await folga();
    assert.deepStrictEqual(corpos().pop(), { codigo: 'A-02-01-02', sku: 'LIXA-80', qtd: 0, produto: { nome: 'Lixa' } }, 'o card de lançar: o 0 não pergunta');
    t.clicar({ acao: 'abrirc' }, itemDe(1));
    subDe(t, 1).querySelector('.qmaster').checked = false; subDe(t, 1).querySelector('.qmasterN').checked = false; subDe(t, 1).querySelector('.qc').value = '0'; t.clicar({ acao: 'salvarq' }, itemDe(1)); await folga();
    assert.deepStrictEqual(corpos().pop(), { codigo: 'A-02-01-02', sku: 'LIXA-80', qtd: 0 }, 'a Contagem Total: o 0 não pergunta');
    /* o produto: o selo no lugar que é master */
    t.clicar({ modo: 'bipar' }); t.el('fIr').value = 'DISCO-115'; await t.caixa.ir(); await folga();
    const hp = t.el('produto').innerHTML;
    assert.ok(hp.includes('<span class="cod">A-02-01-02<span class="tag-master" title="caixa master fechada">📦 master de 3</span></span>') && hp.includes('<span class="cod">B-01-01-01</span>'), hp.slice(0, 900)); }

  /* 11/12 (WMS v154) — O "SIM" DA CONTAGEM JÁ ETIQUETA AS CAIXAS (lib/checkout/painel/etiquetar-caixas-galpao › aposContar, na página de
     verdade): a contagem grava, as caixas ganham código na mesma ação (o pedido do 🏷️ Etiquetar), a mensagem diz e o ↩️ Desfazer fica o da
     etiquetagem — na ✏️ Contagem Total e no card de lançar; na área de defeito, não */
  { let defeito = false;
    const Q = '2026-12-11T15:00:00.000Z', MD = { l: 40, a: 30, p: 20 };
    const t = montar({ rotas: {
      '/localizacao-ver': (p) => ({ ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 2 }, defeito,
        itens: [{ sku: 'DISCO-115', qtd: 6, fila: {}, master: true, por_caixa: 3, medida: MD, contado_em: Q, contado_por: 'Adriano' }] }),
      '/localizacao-definir': (p) => ({ ok: true, bling: { ok: true, localizacao: 'x' }, item: { endereco: p.corpo.codigo, sku: 'DISCO-115', nome: 'Disco', ean: '789', qtd: p.corpo.qtd, master: true, por_caixa: p.corpo.por_caixa, medida: p.corpo.medida },
        lancamento: { id: 'c1', tipo: 'contagem', quando: Q, quem: 'Adriano', sku: 'DISCO-115', celulas: [{ endereco: p.corpo.codigo, antes: 6, depois: p.corpo.qtd }] } }),
      '/localizacao-caixa-nova': (p) => ({ ok: true, nova: 'CXM-000010', novas: ['CXM-000010', 'CXM-000011'],
        lancamento: { id: 'e1', tipo: 'etiquetar', quando: Q, quem: 'Adriano', sku: 'DISCO-115', qtd: 2, cxm: 'CXM-000010', celulas: [{ endereco: p.corpo.codigo, antes: 6, depois: 6 }] } }),
      '/buscar-produto': () => ({ ok: true, produto: { sku: 'DISCO-115', nome: 'Disco', ean: '789' } }),
      '/localizacao-produto': () => ({ ok: true, sku: 'DISCO-115', total: 6, locais: [{ endereco: 'A-02-01-02', qtd: 6, master: true, por_caixa: 3 }], fila: {}, por_caixa: 3, medida_caixa: MD }) } }); await folga();
    const caminhos = () => t.pedidos.map((p) => p.caminho).filter((c) => /definir|caixa-nova/.test(c));
    const MSG = '✅ DISCO-115: 6 em A-02-01-02 (📦 caixa master fechada — 2 caixas de 3) · 🏷️ 2 etiquetas (CXM-000010 a CXM-000011) na fila 🖨️ do notebook (🏷️ Endereços › 📦 Caixas master)';
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    t.clicar({ acao: 'abrirc' }, itemDe(0));
    subDe(t, 0).querySelector('.qmaster').checked = true; subDe(t, 0).querySelector('.qc').value = '6'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    const cx = t.pedidos.find((p) => p.caminho === '/localizacao-caixa-nova');
    assert.ok(cx, 'as caixas ganham código: ' + caminhos().join(', '));
    assert.deepStrictEqual([caminhos(), cx.corpo.codigo, cx.corpo.quantas, cx.corpo.conteudo, cx.corpo.converter, /^et/.test(cx.corpo.pedido), t.el('msgAdd').textContent],
      [['/localizacao-definir', '/localizacao-caixa-nova'], 'A-02-01-02', 0, { sku: 'DISCO-115', pecas: 3, medida: MD }, { caixas: 2, pecas: 3, medida: MD }, true, MSG], '✏️ Contagem Total: grava, etiqueta e diz');
    const dl = t.el('desfLista').innerHTML;
    assert.ok(dl.includes('🏷️ Etiquetou 2 caixa(s) master de DISCO-115 em A-02-01-02') && (dl.match(/data-acao="desfazer-um"/g) || []).length === 1, '↩️ Desfazer: o da etiquetagem no lugar do da contagem — ' + dl);
    t.caixa.escolher({ sku: 'DISCO-115', nome: 'Disco', ean: '789' }); await folga();
    t.el('fMaster').checked = true; t.el('fQtd').value = '6'; await t.caixa.lancar(); await folga();
    assert.deepStrictEqual([caminhos().length, t.el('msgAdd').textContent], [4, MSG], 'o card de lançar também');
    defeito = true; t.clicar({ acao: 'abrir', end: 'A-02-01-03' }, { dentroDe: t.el('detalhe') }); await folga();
    t.clicar({ acao: 'abrirc' }, itemDe(0));
    subDe(t, 0).querySelector('.qmaster').checked = true; subDe(t, 0).querySelector('.qc').value = '6'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([caminhos().slice(4), t.el('msgAdd').textContent], [['/localizacao-definir'], '✅ DISCO-115: 6 em A-02-01-03 (📦 caixa master fechada — 2 caixas de 3)'], 'na área de defeito: só a contagem'); }

  /* 10/12 (WMS v149) — 🔖 A CAIXA DE TAMANHO DIFERENTE, CADASTRADA NO CARD DE LANÇAR (o dono: "tem q dar um jeito de ser nessa tela aí pra
     cadastrar a nova caixa e já conseguir imprimir"): com o Sim, o 🔖 aparece; o quadro pede as peças, a 📏 e a posição (esta — a não ser
     que aqui tenha o produto SEM código: aí avisa e pede outra); o código nasce no servidor e a etiqueta vai pra fila do notebook */
  { let defeitoDe = () => false;   /* (a área de defeito, por posição: a aberta e a da caixa podem ser diferentes) */
    let verAtrasa = null;   /* (14/12) { n }: a (n+1)ª leitura da posição demora até verAtrasa.solta() */
    const verV = (p) => { if (verAtrasa && verAtrasa.n-- === 0) return new Promise((r) => { verAtrasa.solta = () => r(verV0(p)); }); return verV0(p); };
    const verV0 = (p) => { const c = decodeURIComponent((/codigo=([^&]+)/.exec(p.url) || [])[1] || 'A-02-01-02').toUpperCase();
      return c === 'A-02-01-02' ? { ok: true, endereco: { codigo: 'A-02-01-02', tipo: 'palete', nivel: 1, apto: 2 }, defeito: defeitoDe(c), itens: [{ sku: 'DISCO-115', qtd: 6, fila: {}, master: true, por_caixa: 3 }] }
        : c === 'C-01-01-01' ? { ok: true, endereco: { codigo: c, tipo: 'palete', nivel: 1, apto: 1 }, defeito: defeitoDe(c), itens: [{ sku: 'PREGO-S', qtd: 5, fila: {}, master: false }] }   /* (v151: as soltas, sem caixa master) */
        : { ok: true, endereco: { codigo: c, tipo: 'palete', nivel: 1, apto: 1 }, defeito: defeitoDe(c), itens: [] }; };
    let saldo = 100, respNova = null, respPed = null;
    const t = montar({ rotas: { '/localizacao-ver': verV, '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }),
      '/localizacao-caixa-pedido': (p) => (respPed ? respPed(p) : { ok: false, erro: 'sem rota /localizacao-caixa-pedido' }),
      '/localizacao-caixa-nova': (p) => (respNova ? respNova(p) : { ok: true, nova: 'CXM-000051', item: { qtd: 12 }, caixa: { codigo: 'CXM-000051', endereco: p.corpo.codigo }, bling: { ok: true, localizacao: 'x' } }),
      '/localizacao-saldo': () => ({ ok: true, geral: { saldo } }),
      '/localizacao-produto': () => ({ ok: true, locais: [{ endereco: 'A-02-01-02', qtd: 6 }, { endereco: 'Z-01-01-01', qtd: 50, defeito: true }] }) }, perguntas: 'manual' }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    const novas = () => t.pedidos.filter((p) => p.caminho === '/localizacao-caixa-nova').map((p) => p.corpo);
    const escolhe = async (prod) => { t.el('cxNova').innerHTML = ''; t.caixa.escolher(prod); await folga(); };   /* (o card novo: o quadro dela nasce vazio, como no navegador) */
    const LIXA = { sku: 'LIXA-80', nome: 'Lixa 80', ean: '789001', img: null, id: 5 };
    const pora = (bloco, v) => ['l', 'a', 'p'].forEach((c, i) => { bloco.querySelector('.cx-' + c).value = v[i]; });
    await escolhe(LIXA);
    assert.strictEqual(t.el('cxDifR').hidden, true, 'sem o Sim, sem o 🔖');
    t.el('fMasterN').checked = false; t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    assert.strictEqual(t.el('cxDifR').hidden, false, 'com o Sim, o 🔖 aparece');
    t.el('fMaster').checked = false; t.el('fMasterN').checked = true; t.el('fMasterN').ouvintes.change(); await folga();
    assert.strictEqual(t.el('cxDifR').hidden, true, 'o Não esconde');
    t.el('fMasterN').checked = false; t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    t.clicar({ acao: 'cxnova' }); await folga();
    const q = t.el('cxNova').innerHTML;
    assert.ok(q.includes('🔖 Caixa de tamanho diferente — ganha um código (CXM-…) e a etiqueta sai no notebook') && !q.includes('sem código') && q.includes('id="fNovaPos" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="bipe a posição" value="A-02-01-02"') &&
      q.includes('data-acao="cxnova-ok">🔖 Cadastrar e mandar imprimir</button>') && q.includes('<div class="med-caixa" id="fNovaMed" title="a medida da caixa master, em cm">') && t.el('cxDifR').hidden && t.el('fNovaPecas').focos >= 1, 'o quadro, com esta posição: ' + q);
    t.el('fNovaPos').value = 'A-02-01-02'; t.el('fNovaQtd').value = '1';   /* (o value="…" do HTML, como no navegador) */
    for (const [pc, med, msgEsp] of [['', ['10', '39', '29,5'], '⚠️ quantas peças tem dentro da caixa? (de 2 a 9999)'], ['1', ['10', '39', '29,5'], '⚠️ quantas peças tem dentro da caixa? (de 2 a 9999)'],
      ['12', ['10', '', '29,5'], '⚠️ a medida da 📦 caixa master: altura em cm (largura × altura × profundidade, de 0,1 a 500)']]) {
      t.el('fNovaPecas').value = pc; pora(t.el('fNovaMed'), med);
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.deepStrictEqual([novas().length, t.el('msgNova').textContent], [0, msgEsp], 'não vai: ' + msgEsp);
    }
    pora(t.el('fNovaMed'), ['10', '39', '29,5']); t.el('fNovaPos').value = '';
    t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([novas().length, t.el('msgNova').textContent], [0, '⚠️ bipe a posição onde a caixa vai ficar'], 'sem a posição');
    t.el('fNovaPos').value = 'a-02-01-02';
    t.el('fNovaPos').ouvintes.keydown({ key: 'Enter', preventDefault() {} }); await folga();   /* (o leitor manda o Enter) */
    const pid = novas()[0] && novas()[0].pedido;
    assert.ok(/^cx[a-z0-9]{8,}$/.test(pid || ''), '(Codex #1225) o envio leva o identificador do quadro: ' + pid);
    assert.deepStrictEqual(novas(), [{ codigo: 'A-02-01-02', pedido: pid, conteudo: { sku: 'LIXA-80', pecas: 12, medida: { l: 10, a: 39, p: 29.5 } }, produto: { nome: 'Lixa 80', ean: '789001', img: null, id: 5 } }], 'cadastrou: o produto do card, as peças, a 📏 e a posição');
    assert.strictEqual(t.el('msgAdd').textContent, '✅ CXM-000051 cadastrada em A-02-01-02: 12 peças de LIXA-80 — a etiqueta foi pra fila 🖨️ do notebook (🏷️ Endereços › 📦 Caixas master)', 'a resposta diz o código e onde a etiqueta está');
    /* (Codex #1225) a resposta que se perdeu: o mesmo quadro manda o MESMO envio; o servidor devolve a caixa que já nasceu */
    respNova = (p) => ({ ok: true, nova: 'CXM-000051', repetido: true, caixa: { codigo: 'CXM-000051', endereco: p.corpo.codigo, pecas: 12 } });
    await escolhe(LIXA); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    t.clicar({ acao: 'cxnova' }); await folga();
    t.el('fNovaPecas').value = '12'; pora(t.el('fNovaMed'), ['10', '39', '29,5']); t.el('fNovaPos').value = 'A-02-01-02';
    respNova = () => ({ ok: false, em_andamento: true, nova: 'CXM-000052', erro: 'CXM-000052 (deste cadastro) ainda está sendo gravada — confira em instantes' });
    t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.strictEqual(t.el('msgNova').textContent, '⚠️ CXM-000052 (deste cadastro) ainda está sendo gravada — confira em instantes', 'ainda gravando: não diz "nada foi cadastrado"');
    respNova = (p) => ({ ok: true, nova: 'CXM-000052', repetido: true, caixa: { codigo: 'CXM-000052', endereco: p.corpo.codigo, pecas: 12 } });
    t.clicar({ acao: 'cxnova-ok' }); await folga();
    const dois = novas().slice(-2);
    assert.ok(dois[0].pedido === dois[1].pedido && dois[0].pedido !== pid, 'as tentativas do mesmo quadro: o mesmo envio; o quadro novo: outro');
    assert.strictEqual(t.el('msgAdd').textContent, '✅ CXM-000052 já estava cadastrada (o envio de antes chegou) em A-02-01-02: 12 peças de LIXA-80 — a etiqueta foi pra fila 🖨️ do notebook (🏷️ Endereços › 📦 Caixas master)', 'a de antes: diz');
    /* (Codex, revisão de 11/12, item 1) a resposta que NÃO chegou: não é "nada foi cadastrado"; FECHAR e abrir o quadro de novo usa o
       MESMO envio (era outro — e outra caixa: 12 viravam 24), e a tela pergunta ao servidor antes (cadastro-pendente-galpao.js) */
    { const abreQuadro = async () => { await escolhe(LIXA); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga(); t.clicar({ acao: 'cxnova' }); await folga();
        t.el('fNovaPecas').value = '12'; pora(t.el('fNovaMed'), ['10', '39', '29,5']); t.el('fNovaPos').value = 'A-02-01-02'; };
      await abreQuadro();
      respNova = () => { throw new Error('a rede caiu'); };
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      const perdido = novas().slice(-1)[0].pedido, txt = t.el('msgNova').textContent;
      assert.ok(!/nada foi cadastrado/.test(txt) && /pode ter sido gravada: NÃO cadastre outra/.test(txt), 'sem resposta: não diz que nada foi cadastrado — ' + txt);
      const consultas = () => t.pedidos.filter((p) => p.caminho === '/localizacao-caixa-pedido').map((p) => p.url);
      await abreQuadro();   /* (fechou — o card novo — e abriu de novo) */
      assert.ok(consultas().some((u) => u.endsWith('?pedido=' + perdido)) && /ficou sem resposta e não deu pra conferir/.test(t.el('msgNova').textContent), 'abriu de novo: pergunta ao servidor antes — ' + t.el('msgNova').textContent);
      respNova = (p) => ({ ok: true, nova: 'CXM-000053', repetido: true, caixa: { codigo: 'CXM-000053', endereco: p.corpo.codigo, pecas: 12 } });
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.strictEqual(novas().slice(-1)[0].pedido, perdido, 'o quadro aberto de novo manda o MESMO envio (o servidor devolve a caixa que já nasceu)');
      await abreQuadro();
      respNova = (p) => ({ ok: true, nova: 'CXM-000054', caixa: { codigo: 'CXM-000054', endereco: p.corpo.codigo, pecas: 12 } });
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.ok(novas().slice(-1)[0].pedido !== perdido, 'confirmado o de antes: o próximo quadro é outra caixa (de propósito)');
      /* (Codex #1244) o ERRO DO SERVIDOR (5xx: não leu o recibo) ao mandar de novo: não sabe se o de antes gravou — "pode ter sido gravada",
         e o envio fica (o quadro aberto de novo manda o MESMO; antes, era "nada foi cadastrado" e o próximo virava outra caixa) */
      await abreQuadro();
      respNova = () => ({ _st: 500, ok: false, erro: 'não consegui ler o cadastro das caixas master' });
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      const p5 = novas().slice(-1)[0].pedido;
      assert.ok(/pode ter sido gravada: NÃO cadastre outra/.test(t.el('msgNova').textContent) && !/nada foi cadastrado/.test(t.el('msgNova').textContent), t.el('msgNova').textContent);
      await abreQuadro();
      respNova = (p) => ({ ok: true, nova: 'CXM-000057', repetido: true, caixa: { codigo: 'CXM-000057', endereco: p.corpo.codigo, pecas: 12 } });
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.strictEqual(novas().slice(-1)[0].pedido, p5, 'o 5xx: o quadro aberto de novo manda o MESMO envio');
      /* (Codex #1244) gravou, mas a etiqueta NÃO entrou na fila: diz, e o envio fica guardado — abrir o quadro de novo confere o MESMO (e o
         servidor tenta a fila de novo); Cadastrar manda o mesmo */
      await abreQuadro();
      respNova = (p) => ({ ok: true, nova: 'CXM-000056', fila_erro: 'CXM-000056: disco cheio', caixa: { codigo: 'CXM-000056', endereco: p.corpo.codigo, pecas: 12 } });
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      const semFila = novas().slice(-1)[0].pedido;
      assert.ok(/NÃO entrou na fila do notebook \(CXM-000056: disco cheio\): avise o admin \(abrir o 🔖 de novo tenta outra vez\)/.test(t.el('msgAdd').textContent), t.el('msgAdd').textContent);
      await abreQuadro();
      assert.ok(consultas().some((u) => u.endsWith('?pedido=' + semFila)), 'a fila que deu erro: abrir de novo confere o MESMO envio');
      respNova = (p) => ({ ok: true, nova: 'CXM-000056', repetido: true, caixa: { codigo: 'CXM-000056', endereco: p.corpo.codigo, pecas: 12 } });
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.strictEqual(novas().slice(-1)[0].pedido, semFila, 'Cadastrar: o mesmo envio (não vira outra caixa)');
      const nC = consultas().length; await abreQuadro();
      assert.strictEqual(consultas().length, nC, 'resolvido: o envio saiu (abrir de novo não consulta)');
      /* (13/12, Codex — revisão de 13/12, §7 item 1: "Armazenamento indisponível, resposta perdida e recarga juntos voltaram a produzir
         12 → 24 […] suspender o envio e avisar") O APARELHO QUE NÃO CONSEGUE GUARDAR O ENVIO NÃO MANDA: o armazenamento do navegador recusa
         (cheio) → Cadastrar NÃO chama o servidor e diz por quê (antes: mandava só com o envio na memória da tela; a resposta perdida e a
         tela recarregada, o cadastro seguinte virava outra caixa). Voltou a gravar: o mesmo quadro manda */
      { const gravaDeVerdade = t.caixa.localStorage.setItem, n0 = novas().length;
        await abreQuadro();
        t.caixa.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
        t.clicar({ acao: 'cxnova-ok' }); await folga();
        assert.deepStrictEqual([novas().length - n0, t.el('msgNova').textContent], [0, '⚠️ NADA foi enviado — este aparelho não conseguiu ler ou guardar o envio (armazenamento do navegador cheio ou bloqueado), e sem isso a caixa poderia ser cadastrada em dobro. Feche as outras abas e tente de novo, ou use outro aparelho.'],
          'sem conseguir guardar: nada vai pro servidor, e a tela diz');
        t.caixa.localStorage.setItem = gravaDeVerdade;
        respNova = (p) => ({ ok: true, nova: 'CXM-000058', caixa: { codigo: 'CXM-000058', endereco: p.corpo.codigo, pecas: 12 } });
        t.clicar({ acao: 'cxnova-ok' }); await folga();
        assert.deepStrictEqual([novas().length - n0, /^✅ CXM-000058 cadastrada em A-02-01-02/.test(t.el('msgAdd').textContent)], [1, true], 'voltou a gravar: o mesmo quadro manda — ' + t.el('msgAdd').textContent); }
      /* (Codex #1244) o quadro aberto na C-01-01-01 manda a caixa pra A-02-01-02 (o destino bipado) e a resposta se perde: abrir o produto
         na A-02-01-02 (o destino) acha o envio — o MESMO, perguntando antes (a chave é o produto, não a posição aberta) */
      t.clicar({ acao: 'abrir', end: 'C-01-01-01' }, { dentroDe: t.el('detalhe') }); await folga();
      await abreQuadro();
      respNova = () => { throw new Error('a rede caiu'); };
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      const pB = novas().slice(-1)[0];
      assert.deepStrictEqual([pB.codigo, vm.runInContext('atual && atual.endereco.codigo', t.caixa)], ['A-02-01-02', 'C-01-01-01'], 'aberto na C, a caixa vai pra A-02-01-02');
      t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
      await abreQuadro();
      assert.ok(consultas().some((u) => u.endsWith('?pedido=' + pB.pedido)), 'aberto no destino: pergunta pelo envio de antes');
      respNova = (p) => ({ ok: true, nova: 'CXM-000058', repetido: true, caixa: { codigo: 'CXM-000058', endereco: p.corpo.codigo, pecas: 12 } });
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.strictEqual(novas().slice(-1)[0].pedido, pB.pedido, 'o MESMO envio — não vira outra caixa');
      /* 14/12 (revisão do Codex de 14/12, R05: "CXM-000001 de 12 gravada, resposta perdida, armazenamento ilegível só na abertura da tela:
         a tela cria CXM-000002 — saldo 24. Também com duas abas abertas antes do 1º envio") NA HORA DE ENVIAR, O APARELHO É LIDO DE NOVO:
         o envio guardado deste produto que o quadro não conhecia não é trocado pelo dele — a tela confere e espera o Cadastrar de novo */
      { const modT = vm.runInContext('MOD', t.caixa), ls = t.caixa.localStorage, M12 = { l: 10, a: 39, p: 29.5 };
        const poe = (pid, pecas) => ls.setItem('cxm_pendentes', JSON.stringify([{ pedido: pid, chave: 'LIXA-80|', v: 2, mod: modT, rotulo: 'LIXA-80 em A-02-01-02', em: Date.now(), campos: { pecas: pecas || 12, quantas: 1, pos: 'A-02-01-02', medida: M12 } }]));
        let estadoR = 'feito'; respPed = () => ({ ok: true, estado: estadoR, nova: 'CXM-000061', novas: ['CXM-000061'] });
        /* DUAS ABAS abertas antes do 1º envio: a outra mandou o dela (gravado); esta manda depois */
        ls.setItem('cxm_pendentes', '[]');
        await abreQuadro();
        const doQuadro = vm.runInContext('pedidoNova', t.caixa);
        poe('cxoutraaba01');
        const n0 = novas().length;
        /* 25/12 (Codex A005) a leitura do aparelho falha NESTE toque: nada vai, a tela avisa, e o envio da outra aba não é trocado */
        { const g0 = ls.getItem; ls.getItem = () => { throw new Error('ilegível'); };
          t.clicar({ acao: 'cxnova-ok' }); await folga(); await folga(); ls.getItem = g0;
          assert.deepStrictEqual([novas().length - n0, /NADA foi enviado/.test(t.el('msgNova').textContent), JSON.parse(ls.getItem('cxm_pendentes')).map((x) => x.pedido)], [0, true, ['cxoutraaba01']], '⚠️ não leu: não manda no escuro — ' + t.el('msgNova').textContent); }
        t.clicar({ acao: 'cxnova-ok' }); await folga(); await folga();
        const depois = vm.runInContext('pedidoNova', t.caixa);
        assert.deepStrictEqual([novas().length - n0, consultas().some((u) => u.endsWith('?pedido=cxoutraaba01')), /foi gravado: CXM-000061\. Se esta é OUTRA caixa igual, cadastre\./.test(t.el('msgNova').textContent), depois !== doQuadro && depois !== 'cxoutraaba01'],
          [0, true, true, true], 'a outra aba já cadastrou: nada vai, a tela diz qual caixa já foi — ' + t.el('msgNova').textContent);
        respNova = (pq) => ({ ok: true, nova: 'CXM-000062', caixa: { codigo: 'CXM-000062', endereco: pq.corpo.codigo, pecas: 12 } });
        t.clicar({ acao: 'cxnova-ok' }); await folga();
        assert.deepStrictEqual([novas().length - n0, novas().slice(-1)[0].pedido], [1, depois], 'o Cadastrar de novo, de propósito: OUTRA caixa (duas caixas de verdade dão 24)');
        /* a TELA RECARREGADA que abre o quadro sem conseguir ler o aparelho (só naquela hora): o envio de antes ficou sem resposta */
        poe('cxilegivel01', 6); estadoR = 'nenhum';   /* (o de antes era de 6 peças; o quadro de agora diz 12) */   /* (a memória desta tela não tem ele — como a recarregada) */
        const gi = ls.getItem; ls.getItem = () => { throw new Error('ilegível'); };
        await abreQuadro();
        ls.getItem = gi;
        const n1 = novas().length;
        t.clicar({ acao: 'cxnova-ok' }); await folga(); await folga();
        assert.deepStrictEqual([novas().length - n1, consultas().some((u) => u.endsWith('?pedido=cxilegivel01')), vm.runInContext('pedidoNova', t.caixa), /não chegou ao servidor \(ou ainda está chegando\)/.test(t.el('msgNova').textContent)],
          [0, true, 'cxilegivel01', true], 'o de antes, sem resposta: nada vai agora — o quadro passa a ser ele — ' + t.el('msgNova').textContent);
        assert.strictEqual(t.el('fNovaPecas').value, '6', 'o quadro como era o de antes (6 peças)');
        respNova = (pq) => ({ ok: true, nova: 'CXM-000063', repetido: true, caixa: { codigo: 'CXM-000063', endereco: pq.corpo.codigo, pecas: 12 } });
        t.clicar({ acao: 'cxnova-ok' }); await folga();
        assert.deepStrictEqual([novas().length - n1, novas().slice(-1)[0].pedido, novas().slice(-1)[0].conteudo.pecas], [1, 'cxilegivel01', 6], 'o Cadastrar de novo: o MESMO envio, como era (o servidor devolve a caixa que já nasceu — não vira outra)');
        /* 14/12 (Codex no #1311: "a saved six-piece request and a current twelve-piece form send twelve pieces under the saved ID when clicked
           again before the lookup resolves") A CONFERÊNCIA DEMORA: até a resposta, o Cadastrar espera — na hora de enviar e na abertura */
        let solta = null; respPed = () => new Promise((r) => { solta = () => r({ ok: true, estado: 'nenhum' }); });
        for (const [nome, naAbertura] of [['cxlento0001', false], ['cxlento0002', true]]) {
          if (naAbertura) poe(nome, 6); else ls.setItem('cxm_pendentes', '[]');
          await abreQuadro();   /* (o quadro de agora: 12 peças) */
          if (!naAbertura) { poe(nome, 6); t.clicar({ acao: 'cxnova-ok' }); await folga(); }   /* (a outra aba guardou o dela: o 1º toque começa a conferir) */
          const n2 = novas().length;
          t.clicar({ acao: 'cxnova-ok' }); await folga(); t.clicar({ acao: 'cxnova-ok' }); await folga();
          assert.deepStrictEqual([novas().length - n2, vm.runInContext('pedidoNova', t.caixa), /ainda conferindo o cadastro de antes/.test(t.el('msgNova').textContent)], [0, nome, true],
            (naAbertura ? 'na abertura' : 'na hora de enviar') + ': no meio da conferência nada vai (o quadro de 12 com o pedido das 6) — ' + t.el('msgNova').textContent);
          solta(); await folga(); await folga();
          assert.deepStrictEqual([t.el('fNovaPecas').value, /não chegou ao servidor/.test(t.el('msgNova').textContent)], ['6', true], 'a resposta chegou: o quadro como era o de antes');
          respNova = (pq) => ({ ok: true, nova: 'CXM-000064', repetido: true, caixa: { codigo: 'CXM-000064', endereco: pq.corpo.codigo, pecas: 6 } });
          t.clicar({ acao: 'cxnova-ok' }); await folga();
          assert.deepStrictEqual([novas().length - n2, novas().slice(-1)[0].pedido, novas().slice(-1)[0].conteudo.pecas], [1, nome, 6], 'depois da resposta: o MESMO envio, como era');
        }
        /* (Codex no #1311, 2ª revisão) DOIS TOQUES ANTES da conferência começar: o 1º confere e o quadro volta a ser o de antes (6); o 2º, cuja
           leitura da posição demorou, tinha lido os campos de agora (12) — não vai com o pedido de antes */
        respPed = () => ({ ok: true, estado: 'nenhum' });
        ls.setItem('cxm_pendentes', '[]'); await abreQuadro(); poe('cxdoistoq01', 6);
        const n3 = novas().length; verAtrasa = { n: 1 };
        t.clicar({ acao: 'cxnova-ok' }); t.clicar({ acao: 'cxnova-ok' }); await folga(); await folga(); await folga();
        assert.deepStrictEqual([t.el('fNovaPecas').value, vm.runInContext('pedidoNova', t.caixa)], ['6', 'cxdoistoq01'], 'o 1º toque conferiu: o quadro como era o de antes');
        verAtrasa.solta(); await folga(); await folga();
        assert.deepStrictEqual([novas().length - n3, /o quadro mudou enquanto este toque esperava/.test(t.el('msgNova').textContent)], [0, true],
          'o 2º toque, com os campos de antes da conferência, não vai (12 peças com o pedido das 6) — ' + t.el('msgNova').textContent);
        verAtrasa = null; respNova = (pq) => ({ ok: true, nova: 'CXM-000065', repetido: true, caixa: { codigo: 'CXM-000065', endereco: pq.corpo.codigo, pecas: 6 } });
        t.clicar({ acao: 'cxnova-ok' }); await folga();
        assert.deepStrictEqual([novas().length - n3, novas().slice(-1)[0].pedido, novas().slice(-1)[0].conteudo.pecas], [1, 'cxdoistoq01', 6], 'o Cadastrar de novo: o MESMO envio, como era');
        respPed = null; }
    }
    /* (Codex, revisão de 11/12) a tela que ABRE confere os envios guardados neste aparelho e diz o que foi feito */
    { const modTela = /const MOD = '([^']*)'/.exec(BLOCOS.find((x) => x.includes("const MOD = '")))[1];
      /* (Codex #1244) o desta tela (o `mod` dela) é conferido; o da outra tela do mesmo endereço, não (nem consultado) */
      const pend = JSON.stringify([{ pedido: 'cxload00001', chave: 'LIXA-80|', mod: modTela, rotulo: 'LIXA-80 em A-02-01-02', em: Date.now() },
        { pedido: 'cxoutra0001', chave: 'LIXA-80|', mod: '/outra-empresa', rotulo: 'LIXA-80 (outra tela)', em: Date.now() }]);
      const pedidos2 = [];
      const t2 = montar({ guardado: { cxm_pendentes: pend }, rotas: { '/localizacao-caixa-pedido': (pq) => { pedidos2.push(pq.url); return { ok: true, estado: 'feito', nova: 'CXM-000055', novas: ['CXM-000055'] }; } } }); await folga(); await folga();
      assert.ok(/o cadastro que tinha ficado sem resposta foi gravado: CXM-000055 — LIXA-80 em A-02-01-02/.test(t2.el('msgIr').textContent), 'a tela abriu: ' + t2.el('msgIr').textContent);
      assert.ok(pedidos2.length === 1 && /pedido=cxload00001/.test(pedidos2[0]), 'só o desta tela: ' + JSON.stringify(pedidos2));
      /* (Codex #1247) o envio retomado traz as caixas sem código de OUTRA posição (B): no quadro aberto na A, os campos das daqui ficam com
         as daqui (as de lá vão sozinhas, pelo converter guardado) */
      const pend3 = JSON.stringify([{ pedido: 'cxlaconv001', chave: 'DISCO-115|', v: 2, mod: modTela, rotulo: 'DISCO-115 em B-01-01-01', em: Date.now(),
        campos: { pecas: 4, quantas: 1, pos: 'B-01-01-01', medida: { l: 20, a: 20, p: 20 }, converter: { caixas: 5, pecas: 9, medida: { l: 9, a: 9, p: 9 } } } }]);
      const t3 = montar({ guardado: { cxm_pendentes: pend3 }, rotas: { '/localizacao-ver': verV, '/localizacao-caixa-pedido': () => ({ ok: true, estado: 'pendente', nova: 'CXM-000080' }) } }); await folga(); await folga();
      t3.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t3.el('detalhe') }); await folga();
      t3.caixa.escolher({ sku: 'DISCO-115', nome: 'Disco', ean: '789' }); await folga();
      t3.el('fMaster').checked = true; t3.el('fMaster').ouvintes.change(); await folga();
      t3.clicar({ acao: 'cxnova' }); await folga(); await folga();
      assert.deepStrictEqual([/ficou pela metade/.test(t3.el('msgNova').textContent), t3.el('fNovaPos').value, t3.el('fNovaPecas').value, t3.el('cxNova').innerHTML.includes('fConvN'), t3.el('fConvN').value, t3.el('fConvP').value],
        [true, 'B-01-01-01', '4', true, '', ''], 'os campos das daqui ficam com as daqui: ' + t3.el('msgNova').textContent);
      /* (Codex #1247, acerto) a conferência é da ABERTURA do quadro, não da chave do produto (igual em duas posições): o quadro aberto na
         A pergunta e a resposta demora; aberto o mesmo produto na C, a dela chega antes (feito: um envio novo) — a resposta atrasada da A
         (pendente) não mexe no quadro da C (não volta o envio de antes, nem os campos dele) */
      const pend4 = JSON.stringify([{ pedido: 'cxlento0001', chave: 'LIXA-80|', v: 2, mod: modTela, rotulo: 'LIXA-80 em A-02-01-02', em: Date.now(),
        campos: { pecas: 12, quantas: 1, pos: 'A-02-01-02', medida: { l: 10, a: 39, p: 29.5 } } }]);
      let segurar = false, estado4 = 'feito';
      const t4 = montar({ guardado: { cxm_pendentes: pend4 }, segurar: (p) => { if (segurar && p.caminho === '/localizacao-caixa-pedido') { segurar = false; return true; } return false; },
        rotas: { '/localizacao-ver': verV, '/localizacao-caixa-pedido': () => ({ ok: true, estado: estado4, nova: 'CXM-000090', novas: ['CXM-000090'] }) } });
      estado4 = 'pendente'; await folga(); await folga();   /* (a tela abriu: a conferência de todos diz "pela metade" e o envio fica) */
      const abre4 = async (end) => { t4.clicar({ acao: 'abrir', end }, { dentroDe: t4.el('detalhe') }); await folga();
        t4.caixa.escolher({ sku: 'LIXA-80', nome: 'Lixa 80', ean: '789001', img: null, id: 5 }); await folga();
        t4.el('fMaster').checked = true; t4.el('fMaster').ouvintes.change(); await folga(); t4.clicar({ acao: 'cxnova' }); await folga(); await folga(); };
      segurar = true; await abre4('A-02-01-02');
      const lenta = t4.pedidos.filter((p) => p.caminho === '/localizacao-caixa-pedido').slice(-1)[0];
      assert.ok(lenta && typeof lenta.soltar === 'function', 'a conferência da A ficou segurada');
      estado4 = 'feito'; await abre4('C-01-01-01');
      const novo = vm.runInContext('pedidoNova', t4.caixa);
      assert.ok(novo !== 'cxlento0001' && /foi gravado: CXM-000090/.test(t4.el('msgNova').textContent) && t4.el('fNovaPos').value !== 'A-02-01-02', 'na C: feito — um envio novo: ' + t4.el('msgNova').textContent);
      estado4 = 'pendente'; lenta.soltar(); await folga(); await folga();
      assert.deepStrictEqual([vm.runInContext('pedidoNova', t4.caixa), /foi gravado: CXM-000090/.test(t4.el('msgNova').textContent), t4.el('fNovaPos').value !== 'A-02-01-02'], [novo, true, true],
        'a resposta atrasada da A não mexe no quadro da C: ' + t4.el('msgNova').textContent); }
    respNova = null;
    /* (v151) o produto aqui em CAIXA MASTER sem código (DISCO-115: 6, de 3 em 3): elas ganham código junto — o quadro confere quantas,
       as peças e a medida (já preenchido), e a caixa fica AQUI (o dono: "se to com a posição aberta é pq a caixa tá la") */
    await escolhe({ sku: 'DISCO-115', nome: 'Disco', ean: '789' });
    t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    pora(t.el('fMedCaixa'), ['30', '20', '10']);   /* (a 📏 do card: a posição não tem a delas) */
    t.clicar({ acao: 'cxnova' }); await folga();
    assert.deepStrictEqual(['l', 'a', 'p'].map((c) => t.el('fConvMed').querySelector('.cx-' + c).value), ['30', '20', '10'], 'a medida das daqui já vem (a do card)');
    { const h = t.el('cxNova').innerHTML;
      assert.ok(h.includes('<div class="msg alerta">Aqui já tem <b>6</b> deste produto em caixa master <b>sem código</b>. Pra esta caixa ficar aqui, elas ganham código também (uma etiqueta pra cada): confira.</div>') &&
        h.includes('<input id="fConvN" class="pecas" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Quantas caixas já estão aqui" value="2"><span>caixas</span><span class="junto">de<input id="fConvP" class="pecas" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Peças em cada uma delas" value="3"><span>peças</span></span>') &&
        h.includes('<div class="med-caixa" id="fConvMed" title="a medida da caixa master, em cm">') && h.includes('<div class="cx-nova-tit">E a caixa nova:</div>') &&
        h.includes('<input id="fNovaQtd" class="pecas" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Quantas caixas assim" value="1"><span>caixa(s) assim</span>') &&
        h.includes('placeholder="bipe a posição" value="A-02-01-02"') && !h.includes('bipe abaixo onde ela vai ficar'), 'o quadro das daqui, com esta posição: ' + h); }
    t.el('fConvN').value = '2'; t.el('fConvP').value = '3'; t.el('fNovaQtd').value = '1'; t.el('fNovaPos').value = 'A-02-01-02';
    t.el('fNovaPecas').value = '4'; pora(t.el('fNovaMed'), ['20', '20', '20']);
    const nC = novas().length;
    pora(t.el('fConvMed'), ['30', '', '10']); t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([novas().length, t.el('msgNova').textContent], [nC, '⚠️ a medida das caixas que já estão aqui: altura em cm (largura × altura × profundidade, de 0,1 a 500)'], 'a medida das daqui: pede');
    pora(t.el('fConvMed'), ['30', '20', '10']);
    for (const [n, pc, esp] of [['3', '3', '⚠️ 3 caixas de 3 dão 9, e aqui tem 6 contadas — confira as caixas (ou conte a posição de novo antes)'], ['', '3', '⚠️ as caixas que já estão aqui: quantas, e quantas peças em cada'], ['2', '1', '⚠️ as caixas que já estão aqui: quantas, e quantas peças em cada']]) {
      t.el('fConvN').value = n; t.el('fConvP').value = pc; t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.deepStrictEqual([novas().length, t.el('msgNova').textContent], [nC, esp], 'não vai: ' + esp); }
    t.el('fConvN').value = '2'; t.el('fConvP').value = '3';
    for (const [qv, esp] of [['0', '⚠️ quantas caixas assim? (de 1 a 50)'], ['51', '⚠️ quantas caixas assim? (de 1 a 50)'], ['x', '⚠️ quantas caixas assim? (de 1 a 50)']]) {
      t.el('msgNova').textContent = ''; t.el('fNovaQtd').value = qv; t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.deepStrictEqual([novas().length, t.el('msgNova').textContent], [nC, esp], 'quantas: ' + qv); }
    /* a caixa nova igual às daqui (as mesmas peças; a medida em outra ordem, até 2 cm): é a padrão — sem código, lança no Sim */
    t.el('fNovaQtd').value = '1'; t.el('fNovaPecas').value = '3'; pora(t.el('fNovaMed'), ['11', '29', '21']);
    t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([novas().length, t.el('msgNova').textContent], [nC, '⚠️ essa é a caixa padrão do produto (3 peças, 11 × 29 × 21 cm) — não precisa de código: lance no "Caixa master fechada? Sim", junto com as outras'], 'a padrão não ganha código');
    pora(t.el('fMedCaixa'), ['50', '50', '50']); t.el('msgNova').textContent = ''; t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([novas().length, t.el('msgNova').textContent.slice(0, 38)], [nC, '⚠️ essa é a caixa padrão do produto (3'], 'igual às daqui (mesmo com outra 📏 no card): também é a padrão');
    pora(t.el('fNovaMed'), ['11', '29', '17']); t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.strictEqual(novas().length, nC + 1, 'a 3 cm de diferença numa medida: é outra caixa');
    /* o certo: as 2 daqui ganham código junto, com as 2 novas iguais */
    respNova = (q) => ({ ok: true, nova: 'CXM-000061', novas: ['CXM-000061', 'CXM-000062', 'CXM-000063', 'CXM-000064'], caixa: { codigo: 'CXM-000061', endereco: q.corpo.codigo }, bling: { ok: true, localizacao: 'x' } });
    await escolhe({ sku: 'DISCO-115', nome: 'Disco', ean: '789' }); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    t.clicar({ acao: 'cxnova' }); await folga();
    t.el('fConvN').value = '2'; t.el('fConvP').value = '3'; pora(t.el('fConvMed'), ['30', '20', '10']); t.el('fNovaQtd').value = '2'; t.el('fNovaPos').value = 'A-02-01-02';
    t.el('fNovaPecas').value = '4'; pora(t.el('fNovaMed'), ['20', '20', '20']);
    t.clicar({ acao: 'cxnova-ok' }); await folga();
    { const u = novas().slice(-1)[0];
      assert.deepStrictEqual([u.codigo, u.conteudo, u.quantas, u.converter], ['A-02-01-02', { sku: 'DISCO-115', pecas: 4, medida: { l: 20, a: 20, p: 20 } }, 2, { caixas: 2, pecas: 3, medida: { l: 30, a: 20, p: 10 } }], 'vai: as novas e as daqui'); }
    assert.strictEqual(t.el('msgAdd').textContent, '✅ 4 caixas (CXM-000061 a CXM-000064) cadastradas em A-02-01-02: a posição agora é contada pelas caixas — as etiquetas foram pra fila 🖨️ do notebook (🏷️ Endereços › 📦 Caixas master)', 'diz as caixas e as etiquetas');
    /* o servidor recusou (a conta das daqui não fecha com a de lá): o motivo dele, e a posição fica (é esta) */
    respNova = () => ({ ok: false, sem_codigo: { qtd: 7, endereco: 'A-02-01-02' }, erro: 'A-02-01-02 tem 7 peça(s) deste produto contadas sem código, e as caixas de lá somam 6 — confira as caixas (ou conte a posição de novo antes)' });
    await escolhe({ sku: 'DISCO-115', nome: 'Disco', ean: '789' }); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    t.clicar({ acao: 'cxnova' }); await folga();
    t.el('fConvN').value = '2'; t.el('fConvP').value = '3'; pora(t.el('fConvMed'), ['30', '20', '10']); t.el('fNovaQtd').value = '1'; t.el('fNovaPos').value = 'A-02-01-02';
    t.el('fNovaPecas').value = '4'; pora(t.el('fNovaMed'), ['20', '20', '20']); t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([t.el('msgNova').textContent, t.el('fNovaPos').value, 'quantas' in novas().slice(-1)[0]], ['⚠️ A-02-01-02 tem 7 peça(s) deste produto contadas sem código, e as caixas de lá somam 6 — confira as caixas (ou conte a posição de novo antes) (nada foi cadastrado)', 'A-02-01-02', false], 'o motivo do servidor; 1 caixa: sem o quantas');
    /* em OUTRA posição: as daqui ficam como estão (o converter não vai) */
    respNova = null; t.el('fNovaPos').value = 'B-01-01-01'; t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.ok(!('converter' in novas().slice(-1)[0]) && novas().slice(-1)[0].codigo === 'B-01-01-01', 'em outra posição, sem converter');
    /* (Codex #1247) o cadastro COM as daqui (converter) que o servidor deixou pela metade (reservou os 3 códigos e caiu): aberto o produto em
       OUTRA posição, o quadro volta como era (o destino, as peças) e Cadastrar manda as de lá junto — o MESMO corpo (sem elas, a conta dos
       códigos reservados não fecha: 409, e o envio se perdia) */
    { const DISCO = { sku: 'DISCO-115', nome: 'Disco', ean: '789' };
      await escolhe(DISCO); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
      t.clicar({ acao: 'cxnova' }); await folga();
      t.el('fConvN').value = '2'; t.el('fConvP').value = '3'; pora(t.el('fConvMed'), ['30', '20', '10']); t.el('fNovaQtd').value = '1'; t.el('fNovaPos').value = 'A-02-01-02';
      t.el('fNovaPecas').value = '4'; pora(t.el('fNovaMed'), ['20', '20', '20']);
      respNova = () => { throw new Error('a rede caiu'); };
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      const meio = novas().slice(-1)[0];
      assert.deepStrictEqual(meio.converter, { caixas: 2, pecas: 3, medida: { l: 30, a: 20, p: 10 } }, 'foi com as daqui');
      t.clicar({ acao: 'abrir', end: 'C-01-01-01' }, { dentroDe: t.el('detalhe') }); await folga();
      respPed = (q) => (q.url.endsWith('?pedido=' + meio.pedido) ? { ok: true, estado: 'pendente', nova: 'CXM-000070', novas: ['CXM-000070', 'CXM-000071', 'CXM-000072'] } : { ok: false, erro: 'outro envio' });
      await escolhe(DISCO); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
      t.clicar({ acao: 'cxnova' }); await folga(); await folga();
      assert.deepStrictEqual([vm.runInContext('atual.endereco.codigo', t.caixa), t.el('fNovaPos').value, t.el('fNovaPecas').value, t.el('cxNova').innerHTML.includes('fConvN'),
        /^⚠️ o cadastro de antes \(DISCO-115 em A-02-01-02, com as 2 caixas sem código de lá\) ficou pela metade/.test(t.el('msgNova').textContent)],
        ['C-01-01-01', 'A-02-01-02', '4', false, true], 'aberto na C: o quadro como era — ' + t.el('msgNova').textContent);
      respNova = (q) => ({ ok: true, nova: 'CXM-000070', novas: ['CXM-000070', 'CXM-000071', 'CXM-000072'], caixa: { codigo: 'CXM-000070', endereco: q.corpo.codigo }, bling: { ok: true, localizacao: 'x' } });
      t.clicar({ acao: 'cxnova-ok' }); await folga();
      const u = novas().slice(-1)[0];
      assert.deepStrictEqual([u.pedido, u.codigo, u.conteudo, u.converter], [meio.pedido, 'A-02-01-02', meio.conteudo, meio.converter], 'o MESMO corpo: com as de lá');
      assert.ok(/^✅ 3 caixas \(CXM-000070 a CXM-000072\) cadastradas em A-02-01-02/.test(t.el('msgAdd').textContent), t.el('msgAdd').textContent);
      respPed = null; respNova = null;
      t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga(); }
    /* peças SOLTAS sem código (não é caixa master): não viram caixa — avisa e pede outra posição (as duas não se misturam) */
    t.clicar({ acao: 'abrir', end: 'C-01-01-01' }, { dentroDe: t.el('detalhe') }); await folga();
    await escolhe({ sku: 'PREGO-S', nome: 'Prego solto', ean: '790' });
    t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    t.clicar({ acao: 'cxnova' }); await folga();
    assert.ok(t.el('cxNova').innerHTML.includes('Aqui já tem <b>5</b> deste produto sem código, e a caixa com código fica numa posição só das com código: bipe abaixo onde ela vai ficar.') &&
      t.el('cxNova').innerHTML.includes('placeholder="bipe a posição" value=""') && !t.el('cxNova').innerHTML.includes('fConvN'), 'o aviso, e a posição vazia: ' + t.el('cxNova').innerHTML);
    /* o servidor recusou pelo sem código: a mensagem diz o que fazer, e a posição volta vazia */
    respNova = () => ({ ok: false, sem_codigo: { qtd: 5, endereco: 'C-01-01-01' }, erro: 'C-01-01-01 tem 5 peça(s) deste produto contadas sem código — confirme que ali ficam só as caixas com código' });
    t.el('fNovaPecas').value = '4'; pora(t.el('fNovaMed'), ['20', '20', '20']); t.el('fNovaPos').value = 'C-01-01-01'; t.el('fNovaQtd').value = '1';
    t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([t.el('msgNova').textContent, t.el('fNovaPos').value, 'converter' in novas().slice(-1)[0]], ['⚠️ C-01-01-01 tem 5 deste produto sem código — a caixa com código fica em outra posição: bipe onde ela vai ficar (nada foi cadastrado)', '', false], 'recusado: diz, e pede a posição de novo');
    respNova = () => ({ ok: false, erro: 'KIT1 é kit — o estoque é dos componentes: conte C1, C2' });
    t.el('fNovaPos').value = 'B-01-01-01'; t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.strictEqual(t.el('msgNova').textContent, '⚠️ KIT1 é kit — o estoque é dos componentes: conte C1, C2 (nada foi cadastrado)', 'outro erro do servidor: como veio');
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    respNova = null;
    /* mais do que o Bling GERAL: pergunta antes; o Sim manda o acima (o total do produto fora da área de defeito + as peças da caixa) */
    saldo = 8; const n0 = novas().length;   /* (outro produto: o saldo lido do Bling vale 2 minutos por produto) */
    await escolhe({ sku: 'ARRUELA', nome: 'Arruela' }); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    t.clicar({ acao: 'cxnova' }); await folga();
    t.el('fNovaPecas').value = '4'; pora(t.el('fNovaMed'), ['20', '20', '20']); t.el('fNovaPos').value = 'B-01-01-01'; t.el('fNovaQtd').value = '2';   /* (v151: 2 caixas assim — as peças somam) */
    t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.ok(t.caixaAberta() && t.el('caixaTxt').innerHTML.includes('Você está lançando <b>8</b> em <b>B-01-01-01</b> e o WMS já tem <b>6</b> em outras posições: fica com <b>14</b> — <b>6 a mais</b> que o Bling.') && novas().length === n0, 'pergunta antes: ' + t.el('caixaTxt').innerHTML);
    await t.sim(); await folga();
    assert.deepStrictEqual([novas().slice(-1)[0].acima, novas().slice(-1)[0].quantas], [{ bling: 8, total: 14 }, 2], 'confirmou: o acima vai junto');
    t.el('fNovaQtd').value = '1';
    /* (Codex #1225) a conta é a da posição DA CAIXA: no destino da área de defeito não pergunta (mesmo com a aberta no estoque bom) */
    defeitoDe = (c) => c === 'Z-01-01-01';
    await escolhe({ sku: 'PREGO', nome: 'Prego' }); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    t.clicar({ acao: 'cxnova' }); await folga();
    t.el('fNovaPecas').value = '4'; pora(t.el('fNovaMed'), ['20', '20', '20']); t.el('fNovaPos').value = 'Z-01-01-01';
    const n1 = novas().length; t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.ok(!t.caixaAberta() && novas().length === n1 + 1 && !('acima' in novas().slice(-1)[0]), 'destino na área de defeito: não pergunta');
    /* a aberta na área de defeito e o destino no estoque bom: pergunta (antes, a da aberta decidia e não perguntava) */
    defeitoDe = (c) => c === 'A-02-01-02';
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    await escolhe({ sku: 'PORCA', nome: 'Porca' }); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    t.clicar({ acao: 'cxnova' }); await folga();
    t.el('fNovaPecas').value = '4'; pora(t.el('fNovaMed'), ['20', '20', '20']); t.el('fNovaPos').value = 'B-01-01-01';
    const n2 = novas().length; t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.ok(t.caixaAberta() && t.el('caixaTxt').innerHTML.includes('Mais do que') === false && t.el('caixaTxt').innerHTML.includes('Você está lançando <b>4</b> em <b>B-01-01-01</b>') && novas().length === n2, 'destino no estoque bom: pergunta, mesmo com a aberta na área de defeito');
    await t.sim(); await folga();
    /* 24/12 (o Codex, #1687) — o produto sem peso no Bling: quem diz se pede é a posição DA CAIXA, não a aberta */
    for (const [aberta, destino, vai] of [['A-02-01-02', 'B-01-01-01', 0], ['A-02-01-02', 'Z-01-01-01', 1]]) {
      defeitoDe = (c) => (vai ? c === 'Z-01-01-01' : c === 'A-02-01-02');
      t.clicar({ acao: 'abrir', end: aberta }, { dentroDe: t.el('detalhe') }); await folga();
      await escolhe({ sku: 'RUELA', nome: 'Ruela', pm_falta: ['kg'] }); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
      t.clicar({ acao: 'cxnova' }); await folga();
      t.el('fNovaPecas').value = '4'; pora(t.el('fNovaMed'), ['20', '20', '20']); t.el('fNovaPos').value = destino; saldo = 1000;
      const n3 = novas().length; t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.deepStrictEqual([novas().length - n3, /informe o peso e a medida/.test(t.el('msgNova').textContent)], [vai, !vai], (vai ? 'a caixa vai pra área de defeito: não pede' : 'aberta na área de defeito, a caixa vai pro estoque bom: pede') + ' — ' + t.el('msgNova').textContent);
    }
    defeitoDe = () => false;
    /* o Cancelar fecha o quadro e o 🔖 volta */
    await escolhe(LIXA); t.el('fMaster').checked = true; t.el('fMaster').ouvintes.change(); await folga();
    t.clicar({ acao: 'cxnova' }); await folga(); t.clicar({ acao: 'cxnova-nao' }); await folga();
    assert.deepStrictEqual([t.el('cxNova').innerHTML, t.el('cxDifR').hidden], ['', false], 'cancelou: o quadro some, o 🔖 volta'); }

  /* 11/12 (WMS v151) — CADASTROU A DIFERENTE PRIMEIRO: a posição já é contada pelas caixas com código, e a caixa padrão lançada no "Caixa
     master fechada? Sim" é recusada pelo servidor (`com_codigo`) — o quadro do 🔖 abre ali mesmo, já com as peças, a 📏 e quantas caixas
     NOVAS (Codex #1230: o lançado é o TOTAL da posição — "SUBSTITUI" —, então as novas são o que passa das que já têm código), pra elas
     ganharem código também. Só com o Sim (peças soltas não viram caixa) e só pro mesmo produto, da mesma empresa */
  { let itensK = [{ sku: 'DISCO-115', qtd: 12, fila: {}, lpn: ['CXM-000070'] }], segura = false;
    const outras = { 'B-01-01-01': [{ sku: 'DISCO-115', qtd: 12, fila: {}, lpn: ['CXM-000080'] }], 'C-01-01-01': [] };   /* (a posição da caixa pode ser outra) */
    const verK = (p) => { const c = decodeURIComponent((/codigo=([^&]+)/.exec(p.url) || [])[1] || 'A-02-01-02').toUpperCase();
      return { ok: true, endereco: { codigo: c, tipo: 'palete', nivel: 1, apto: 2 }, defeito: false, itens: outras[c] || itensK }; };
    let def = () => ({ ok: false, com_codigo: true, na_posicao: 12, erro: 'A-02-01-02 tem 1 caixa(s) com código deste produto (CXM-000070) — conte pelas caixas, no 🔖 Caixas com código (ou 0, se não tem mais nada dele aqui)' });
    const t = montar({ rotas: { '/localizacao-ver': verK, '/localizacao-definir': () => def(),
      '/localizacao-caixa-nova': (p) => ({ ok: true, nova: 'CXM-000071', novas: ['CXM-000071', 'CXM-000072'], caixa: { codigo: 'CXM-000071', endereco: p.corpo.codigo }, bling: { ok: true, localizacao: 'x' } }),
      '/localizacao-saldo': () => ({ ok: true, geral: { saldo: 1000 } }), '/localizacao-produto': () => ({ ok: true, locais: [] }) },
      segurar: (q) => segura && q.caminho === '/localizacao-definir' }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    const pora = (bloco, v) => ['l', 'a', 'p'].forEach((c, i) => { bloco.querySelector('.cx-' + c).value = v[i]; });
    const medDe = (bloco) => ['l', 'a', 'p'].map((c) => bloco.querySelector('.cx-' + c).value);
    const novas = () => t.pedidos.filter((p) => p.caminho === '/localizacao-caixa-nova').map((p) => p.corpo);
    const DISCO = { sku: 'DISCO-115', nome: 'Disco', ean: '789' };
    const lanca = async (prod, sim, qtd) => { t.el('cxNova').innerHTML = ''; t.el('msgQtd').textContent = ''; t.caixa.escolher(prod); await folga();
      t.el('fMaster').checked = sim; t.el('fMasterN').checked = !sim; t.el('fPorCaixa').value = '12'; pora(t.el('fMedCaixa'), ['30', '20', '10']); t.el('fQtd').value = qtd;
      t.el('fNovaPecas').focos = 0; t.el('fNovaQtd').focos = 0; return t.caixa.lancar(); };
    await lanca(DISCO, true, '36'); await folga();
    { const h = t.el('cxNova').innerHTML;
      assert.ok(h.includes('🔖 Caixas com código — cada uma ganha um código (CXM-…) e a etiqueta sai no notebook') &&
        h.includes('<div class="msg alerta">Aqui este produto é contado pelas <b>caixas com código</b> (já tem <b>12</b> nelas): estas também ganham código, uma etiqueta pra cada. Você lançou <b>36</b> no total: faltam <b>2</b> caixa(s) de 12 — confira e cadastre.</div>') &&
        h.includes('placeholder="bipe a posição" value="A-02-01-02"') && !h.includes('fConvN'), 'recusado com_codigo: o quadro abre, com esta posição: ' + h);
      assert.deepStrictEqual([t.el('fNovaPecas').value, medDe(t.el('fNovaMed')), t.el('fNovaQtd').value, t.el('fNovaPecas').focos, t.el('fNovaQtd').focos, t.el('msgQtd').textContent],
        ['12', ['30', '20', '10'], '2', 1, 0, ''], 'já preenchido: as peças, a 📏 e as caixas NOVAS ((36 − 12) ÷ 12) — sem o erro no card'); }
    /* (Codex #1230) a caixa bipada pra OUTRA posição, que não é contada pelas caixas com código: lá a padrão não ganha código */
    t.el('fNovaPos').value = 'C-01-01-01'; t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([novas().length, t.el('msgNova').textContent.startsWith('⚠️ essa é a caixa padrão do produto (12 peças')], [0, true], 'outra posição sem as caixas com código: a padrão de lá, não');
    /* o total não fecha com caixas novas inteiras (ou não passa das que já têm código; ou o servidor não disse quantas): o quadro pede quantas chegaram */
    for (const [na, qtd, ja] of [[10, '24', ' (já tem <b>10</b> nelas)'], [12, '12', ' (já tem <b>12</b> nelas)'], [undefined, '24', '']]) {
      def = () => Object.assign({ ok: false, com_codigo: true, erro: 'x' }, na == null ? {} : { na_posicao: na });
      await lanca(DISCO, true, qtd); await folga();
      assert.ok(t.el('cxNova').innerHTML.includes('<div class="msg alerta">Aqui este produto é contado pelas <b>caixas com código</b>' + ja + ': estas também ganham código, uma etiqueta pra cada. Você lançou <b>' + qtd + '</b> no total: diga quantas caixas <b>novas</b> chegaram.</div>'), qtd + ': ' + t.el('cxNova').innerHTML);
      assert.deepStrictEqual([t.el('fNovaQtd').value, t.el('fNovaQtd').focos, t.el('fNovaPecas').value], ['', 1, '12'], qtd + ': quantas, em branco e com o foco');
      const n = novas().length; t.el('fNovaPos').value = 'A-02-01-02'; t.clicar({ acao: 'cxnova-ok' }); await folga();
      assert.deepStrictEqual([novas().length, t.el('msgNova').textContent], [n, '⚠️ quantas caixas assim? (de 1 a 50)'], qtd + ': sem dizer quantas, não vai');
    }
    /* (Codex #1231) o caso do dono: a diferente (10, com código) + a padrão (12) = 22, que não fecha em caixas de 12 — vai pro servidor
       (não para no "não fecham caixas") e o 🔖 abre com 1 caixa nova; onde o produto NÃO é contado pelas caixas, as caixas inteiras valem */
    itensK = [{ sku: 'DISCO-115', qtd: 10, fila: {}, lpn: ['CXM-000070'] }]; t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    def = () => ({ ok: false, com_codigo: true, na_posicao: 10, erro: 'x' });
    { const nD = t.pedidos.filter((q) => q.caminho === '/localizacao-definir').length; await lanca(DISCO, true, '22'); await folga();
      assert.deepStrictEqual([t.pedidos.filter((q) => q.caminho === '/localizacao-definir').length - nD, t.el('fNovaQtd').value, t.el('cxNova').innerHTML.includes('Você lançou <b>22</b> no total: faltam <b>1</b> caixa(s) de 12')],
        [1, '1', true], '10 + 12 = 22: o 🔖 abre com 1 caixa nova — ' + t.el('msgQtd').textContent); }
    itensK = [{ sku: 'DISCO-115', qtd: 24, fila: {} }]; t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    { const nD = t.pedidos.filter((q) => q.caminho === '/localizacao-definir').length; await lanca(DISCO, true, '22'); await folga();
      assert.deepStrictEqual([t.pedidos.filter((q) => q.caminho === '/localizacao-definir').length - nD, t.el('cxNova').innerHTML, t.el('msgQtd').textContent.startsWith('⚠️ 22 peças não fecham caixas de 12')], [0, '', true], 'sem as caixas com código: as caixas inteiras valem'); }
    itensK = [{ sku: 'DISCO-115', qtd: 12, fila: {}, lpn: ['CXM-000070'] }]; t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    def = () => ({ ok: false, com_codigo: true, na_posicao: 12, erro: 'A-02-01-02 tem 1 caixa(s) com código deste produto (CXM-000070) — conte pelas caixas, no 🔖 Caixas com código (ou 0, se não tem mais nada dele aqui)' });
    await lanca(DISCO, true, '36'); await folga();
    /* cadastrar: igual à padrão, mas aqui é contado pelas caixas com código — vai (não é recusada como "a caixa padrão") */
    t.el('fNovaPos').value = 'A-02-01-02'; t.clicar({ acao: 'cxnova-ok' }); await folga();
    { const u = novas().slice(-1)[0] || {};
      assert.deepStrictEqual([novas().length, u.codigo, u.conteudo, u.quantas], [1, 'A-02-01-02', { sku: 'DISCO-115', pecas: 12, medida: { l: 30, a: 20, p: 10 } }, 2], 'vai: as 2 caixas iguais, com código: ' + t.el('msgNova').textContent); }
    /* a tela não sabia das caixas com código (outra pessoa cadastrou): o servidor disse — o quadro também não recusa como "a padrão" */
    itensK = []; t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    def = () => ({ ok: false, com_codigo: true, na_posicao: 12, erro: 'x' });
    await lanca(DISCO, true, '24'); await folga();
    assert.deepStrictEqual([t.el('fNovaQtd').value, t.el('cxNova').innerHTML.includes('Aqui este produto é contado pelas <b>caixas com código</b>')], ['1', true], 'a tela sem as caixas: o quadro abre do mesmo jeito');
    t.el('fNovaPos').value = 'A-02-01-02'; t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([novas().length, (novas().slice(-1)[0] || {}).quantas], [2, undefined], 'vai (1 caixa): o servidor é quem disse que aqui é contado pelas caixas — ' + t.el('msgNova').textContent);
    /* o 🔖 aberto pelo botão (não pela recusa), na mesma tela sem as caixas: a padrão continua recusada */
    t.el('cxNova').innerHTML = ''; t.caixa.escolher(DISCO); await folga(); t.el('fMaster').checked = true; t.el('fPorCaixa').value = '12'; pora(t.el('fMedCaixa'), ['30', '20', '10']);
    t.clicar({ acao: 'cxnova' }); await folga();
    t.el('fNovaPecas').value = '12'; pora(t.el('fNovaMed'), ['10', '30', '20']); t.el('fNovaQtd').value = '1'; t.el('fNovaPos').value = 'A-02-01-02';
    t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([novas().length, t.el('msgNova').textContent], [2, '⚠️ essa é a caixa padrão do produto (12 peças, 10 × 30 × 20 cm) — não precisa de código: lance no "Caixa master fechada? Sim", junto com as outras'], 'pelo botão: a padrão não ganha código');
    /* (Codex #1230) a conta é a da posição DA CAIXA: bipou outra, contada pelas caixas com código — a padrão vai (com código) */
    t.el('fNovaPos').value = 'B-01-01-01'; t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([novas().length, (novas().slice(-1)[0] || {}).codigo], [3, 'B-01-01-01'], 'a da caixa contada pelas caixas: vai — ' + t.el('msgNova').textContent);
    itensK = [{ sku: 'DISCO-115', qtd: 10, fila: {}, lpn: ['CXM-000070'] }]; t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    /* o 🔖 aberto pelo botão onde a tela já sabe das caixas com código: a padrão também ganha código (aqui é contado pelas caixas) */
    t.el('cxNova').innerHTML = ''; t.caixa.escolher(DISCO); await folga(); t.el('fMaster').checked = true; t.el('fPorCaixa').value = '12'; pora(t.el('fMedCaixa'), ['30', '20', '10']);
    t.clicar({ acao: 'cxnova' }); await folga();
    t.el('fNovaPecas').value = '12'; pora(t.el('fNovaMed'), ['10', '30', '20']); t.el('fNovaQtd').value = '1'; t.el('fNovaPos').value = 'A-02-01-02';
    t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.strictEqual(novas().length, 4, 'pelo botão, com as caixas com código aqui: a padrão vai — ' + t.el('msgNova').textContent);
    /* e aqui contada pelas caixas, mas a caixa vai pra outra que não é: a padrão de lá não ganha código */
    t.el('cxNova').innerHTML = ''; t.caixa.escolher(DISCO); await folga(); t.el('fMaster').checked = true; t.el('fPorCaixa').value = '12'; pora(t.el('fMedCaixa'), ['30', '20', '10']);
    t.clicar({ acao: 'cxnova' }); await folga();
    t.el('fNovaPecas').value = '12'; pora(t.el('fNovaMed'), ['10', '30', '20']); t.el('fNovaQtd').value = '1';
    t.el('msgNova').textContent = ''; t.el('fNovaPos').value = 'C-01-01-01'; t.clicar({ acao: 'cxnova-ok' }); await folga();
    assert.deepStrictEqual([novas().length, t.el('msgNova').textContent.startsWith('⚠️ essa é a caixa padrão do produto (12 peças')], [4, true], 'a da caixa sem as caixas com código: a padrão não ganha código');
    /* com o Não (peças soltas): não vira caixa — o motivo do servidor, no card */
    def = () => ({ ok: false, com_codigo: true, na_posicao: 12, erro: 'A-02-01-02 tem 1 caixa(s) com código deste produto (CXM-000070) — conte pelas caixas, no 🔖 Caixas com código (ou 0, se não tem mais nada dele aqui)' });
    await lanca(DISCO, false, '24'); await folga();
    assert.deepStrictEqual([t.el('cxNova').innerHTML, t.el('msgQtd').textContent], ['', '⚠️ A-02-01-02 tem 1 caixa(s) com código deste produto (CXM-000070) — conte pelas caixas, no 🔖 Caixas com código (ou 0, se não tem mais nada dele aqui)'], 'o Não: o erro, sem o quadro');
    /* outra recusa (não a das caixas com código): o erro de sempre */
    def = () => ({ ok: false, erro: 'outra coisa' });
    await lanca(DISCO, true, '24'); await folga();
    assert.deepStrictEqual([t.el('cxNova').innerHTML, t.el('msgQtd').textContent], ['', '⚠️ outra coisa'], 'outra recusa: o erro, sem o quadro');
    /* trocou de produto enquanto o servidor respondia: o quadro não abre com os números do outro */
    def = () => ({ ok: false, com_codigo: true, erro: 'A-02-01-02 tem 1 caixa(s) com código deste produto (CXM-000070) — conte pelas caixas' });
    segura = true; const pl = lanca(DISCO, true, '24'); await folga();
    const preso = t.pedidos.filter((q) => q.caminho === '/localizacao-definir').slice(-1)[0];
    segura = false; t.caixa.escolher({ sku: 'LIXA-80', nome: 'Lixa 80', ean: '789001' }); await folga();
    preso.soltar(); await pl; await folga();
    assert.deepStrictEqual([t.el('cxNova').innerHTML, t.el('msgQtd').textContent], ['', '⚠️ A-02-01-02 tem 1 caixa(s) com código deste produto (CXM-000070) — conte pelas caixas'], 'outro produto no card: só o erro');
    /* (Codex #1230) o MESMO SKU da outra empresa no card: também não (a caixa iria pra outra empresa com os números desta) */
    segura = true; const plE = lanca(DISCO, true, '24'); await folga();
    const presoE = t.pedidos.filter((q) => q.caminho === '/localizacao-definir').slice(-1)[0];
    segura = false; t.caixa.escolher(Object.assign({ empresa: 'good' }, DISCO)); await folga();
    presoE.soltar(); await plE; await folga();
    assert.deepStrictEqual([t.el('cxNova').innerHTML, t.el('msgQtd').textContent], ['', '⚠️ A-02-01-02 tem 1 caixa(s) com código deste produto (CXM-000070) — conte pelas caixas'], 'o mesmo SKU da outra empresa: só o erro');
    /* saiu da posição enquanto o servidor respondia: o quadro não abre na outra — o erro vai em cima, dizendo de onde era */
    segura = true; const pl2 = lanca(DISCO, true, '24'); await folga();
    const preso2 = t.pedidos.filter((q) => q.caminho === '/localizacao-definir').slice(-1)[0];
    segura = false; t.caixa.abrirPredio('G-03'); await folga(); t.el('cxNova').innerHTML = '';   /* (o prédio: a posição fecha, o produto do card fica) */
    preso2.soltar(); await pl2; await folga();
    assert.deepStrictEqual([t.el('cxNova').innerHTML, t.el('msgIr').textContent], ['', '⚠️ A-02-01-02: A-02-01-02 tem 1 caixa(s) com código deste produto (CXM-000070) — conte pelas caixas'], 'saiu da tela: só o erro, em cima'); }

  { /* a posição aberta: o título, o nível com 2 dígitos, o apartamento por extenso com o lado, e o Contei e o Mover JÁ na tela */
    const t = montar({ rotas: { '/localizacao-ver': verCod, '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }),
      '/localizacao-mover': (p) => ({ ok: true, de: { endereco: p.corpo.de }, para: { endereco: p.corpo.para }, bling: { ok: true, localizacao: 'x' } }) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    const h2 = t.el('local').innerHTML;
    /* 03/12 — o card mais enxuto (o desenho do dono): numa linha o 📦, a posição com o tipo, o nível e o Apto embaixo ("ao
       invés de escrever Apartamento, dá pra escrever Apto"), e o campo de buscar com o Buscar */
    assert.ok(h2.indexOf('<div class="pos-topo"><span class="pos-ico" aria-hidden="true">📦</span><div class="pos-id"><span class="cod">A-02-01-02</span><span class="tipo">Porta-palete · Nível 01 · Apto 02 (direita)</span></div>' +
      '<div class="linha pos-busca"><input id="fAdd" class="grande" placeholder="Bipe o produto (EAN/SKU) ou digite parte do nome" autocomplete="off" aria-label="Produto pra lançar nesta posição"><button class="principal" data-acao="buscar">Buscar</button></div></div>') === 0, h2.slice(0, 260));
    assert.ok(!/Apartamento|apartamento/.test(h2) && !h2.includes('carta-tit'), 'sem o título comprido e sem "apartamento" no card');
    /* 02/12 — o dono: "faz uma barra de separação mais evidente, entre a barrinha de busca pesquisa, e o q mostra de produtos
       da posição. senão parece q o q foi buscado já é o produto dentro da posição": o campo, a mensagem e o produto achado
       ficam DENTRO da caixa de lançar; a barra 📦 Já está nesta posição (com a conta) vem depois dela e antes do 1º produto */
    { const zona = '<div class="zona-lancar"><div class="zona-tit"><span>➕ Lançar produto nesta posição</span><span id="nAdd" class="zona-n"></span></div><div id="msgAdd" class="msg"></div><div id="desfAqui" class="desf-aqui" hidden></div><div id="escolha"></div></div>';
      const barra = '<div class="ja-esta"><div class="na-posicao"><span class="np-tit">📦 Já está nesta posição</span><span class="np-n">1 produto · 7 un.</span></div>';
      const iz = h2.indexOf(zona), ib = h2.indexOf(barra), ii = h2.indexOf('<div class="item com-formas" data-i="0">');
      assert.ok(iz > 0 && ib === iz + zona.length && ii > ib && h2.endsWith('</div></div>') && h2.split('class="zona-lancar"').length === 2 && h2.split('class="na-posicao"').length === 2, 'a caixa de lançar, depois a caixa azul com a barra e os produtos DENTRO dela: ' + h2.slice(0, 900));
      assert.ok(HTML.includes('  .zona-lancar{margin-top:12px;border:1px solid var(--borda-caixa);') && HTML.includes('  .ja-esta{margin-top:14px;border:1px solid rgba(76,155,232,.5);border-left:4px solid var(--ja-esta);') &&
        HTML.includes('  .na-posicao{display:flex;align-items:baseline;justify-content:space-between;') && HTML.includes('--borda-caixa:#2b3754; --ja-esta:#4c9be8;'), 'a caixa de lançar e a azul do que já está, com a contagem à direita do título'); }
    /* 01/12 (6) — o dono: "coloca Contagem Total. Vai ficar mais fácil pros estoquistas entenderem ao invés de contei" —
       o nome na tela (o que ele faz não muda: o número lançado SUBSTITUI o que estava contado ali) */
    /* 04/12 — o dono: "o botão de contagem Total, pra reduzir, deixa só mesmo como 'Total'": o botão diz "✏️ Total" (o nome
       inteiro no título e no leitor de tela); o quadro que ele abre continua "✏️ Contagem Total" */
    assert.ok(h2.includes('data-acao="abrirc" title="Contagem Total" aria-label="Contagem Total">✏️ Total</button>') && HTML.includes("f.innerHTML = '<b>✏️ Contagem Total</b>") && !/Contei/.test(h2), 'o botão "Total"; o quadro da contagem se chama Contagem Total');
    /* 01/12 (12) — o dono: "eu tinha falado pra deixar aberto o espaço de contagem total, mas melhor fazer botão menor que
       se expande… quando tiver paletes, posições com muitos itens, vai ficar muito longo": o toque (no botão, ou no número
       do produto — a mesma ação) MONTA o quadro no lugar do botão, com o foco no campo; Fechar desmonta e devolve o foco */
    { const sc = subDe(t, 0);
      t.clicar({ acao: 'abrirc' }, itemDe(0));
      /* 02/12 — o dono, com o print: "melhora o texto, e ele tá muito baixo, encostando no box abaixo. E deixa levemente maior o
         texto. Quantidade aqui (substitui os 2) — ao invés disso, coloque ESTOQUE TOTAL NESTA POSIÇÃO": o rótulo novo, e os
         rótulos dos quadros (contagem e mover) um pouco maiores (13, eram 12) e com 5 pontos de folga até a caixa */
      assert.ok(HTML.includes('\n  .forma label.quem{font-size:13px;line-height:1.3}\n  .forma label.quem input,.forma label.quem select{margin-top:5px}\n') && HTML.indexOf('  .forma label.quem{font-size:13px') > HTML.indexOf('  .quem{font-size:12px;') && !/Quantidade aqui|substitui os/.test(HTML));
      assert.strictEqual(sc.querySelector('.ct').innerHTML, '<b>✏️ Contagem Total</b><label class="quem">ESTOQUE TOTAL NESTA POSIÇÃO<br><input class="qc" inputmode="numeric" autocomplete="off" placeholder="bipe ou digite"></label>' +
        '<div class="master-marca" role="radiogroup" title="TUDO o que está aqui deste produto está em caixa master fechada?">📦 Caixa master fechada?<label><input type="radio" name="qmr0" class="qmaster"> Sim</label><label><input type="radio" name="qmr0" class="qmasterN"> Não</label></div>' +   /* (05/12; passo 3b: Sim ou Não) */
        '<label class="por-caixa" title="quantas peças vêm em cada caixa master" hidden><input class="qpc" inputmode="numeric" autocomplete="off" maxlength="4"> peças por caixa</label><label class="por-caixa sol-junto" title="peças deste produto que estão SOLTAS aqui, junto das caixas fechadas (vazio: nenhuma)"><input class="qsol" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0"> 🧩 soltas junto</label>' +   /* (05/12, passo 3b) */
        '<div class="med-caixa" title="a medida da caixa master, em cm" hidden>📏 caixa em cm <span class="cx-tres"><input class="cx-l" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="larg." aria-label="largura (cm)"> × ' +   /* (09/12, v138: a 📏 da caixa) */
        '<input class="cx-a" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="alt." aria-label="altura (cm)"> × <input class="cx-p" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="prof." aria-label="profundidade (cm)"></span></div>' +
        '<div class="master-marca sem-ean" title="as peças deste produto, aqui, estão SEM a etiqueta do código de barras (EAN) — fica uma tarefa pra etiquetar depois"><label><input type="checkbox" class="qsemean"> 🏷️ Sem etiqueta EAN</label></div>' +   /* (11/12, v155) */
        '<button class="principal" data-acao="salvarq">Salvar</button><button data-acao="fecharc">Fechar</button><div class="msg" data-mc></div>');
      assert.deepStrictEqual([sc.querySelector('.ct').hidden, sc.querySelector('.bt-contar').hidden, sc.querySelector('.qc').focos, sc.querySelector('.bt-mover').hidden], [false, true, 1, false], 'aberta: o quadro no lugar do botão, o foco no campo; o Mover continua botão');
      /* um de cada vez por produto: abrir o Mover fecha a Contagem Total, e o contrário */
      t.clicar({ acao: 'abrirm' }, itemDe(0));
      assert.deepStrictEqual([sc.querySelector('.ct').innerHTML, sc.querySelector('.ct').hidden, sc.querySelector('.bt-contar').hidden, sc.querySelector('.mv').hidden, sc.querySelector('.bt-mover').hidden], ['', true, false, false, true], 'abriu o Mover: a Contagem Total fecha');
      t.clicar({ acao: 'abrirc' }, itemDe(0));
      assert.deepStrictEqual([sc.querySelector('.mv').innerHTML, sc.querySelector('.mv').hidden, sc.querySelector('.bt-mover').hidden, sc.querySelector('.ct').hidden, sc.querySelector('.bt-contar').hidden], ['', true, false, false, true], 'abriu a Contagem Total: o Mover fecha');
      t.clicar({ acao: 'fecharc' }, itemDe(0));
      assert.deepStrictEqual([sc.querySelector('.ct').innerHTML, sc.querySelector('.ct').hidden, sc.querySelector('.bt-contar').hidden, sc.querySelector('.bt-contar').focos], ['', true, false, 1], 'Fechar: o quadro some, o botão volta com o foco'); }
    /* 01/12 (5) — o dono: "deixa um dos campos contagem e o mover, sempre um aberto e outro fechado. tipo o contei sempre
       aberto. se a pessoa quiser o mover, ela clica e digita a quantidade e local": o Mover nasce FECHADO — um botão, e o
       quadro dele vazio e escondido, logo depois do Contei */
    /* 02/12 — o nome inteiro fica no title (no notebook ele é cortado em 2 linhas; passando o mouse aparece todo) */
    assert.ok(/<div class="info"><div class="lado-qtd">(?:(?!<div class="nome")[\s\S])*<\/div><div class="nome" title="([^"<]+)">\1<\/div><div class="ids">SKU DISCO-115/.test(h2), 'o nome do produto com o title: ' + h2.slice(h2.indexOf('<div class="info">'), h2.indexOf('<div class="info">') + 160));
    /* 01/12 (12) — os TRÊS são botões pequenos numa linha (a Contagem Total também nasce fechada) e a quantidade é um botão, sem o "aqui" */
    assert.ok(h2.includes('<div class="sub formas"><button class="bt-contar" data-acao="abrirc" title="Contagem Total" aria-label="Contagem Total">✏️ Total</button><button class="bt-mover" data-acao="abrirm">➡️ Mover</button>' +
      '<button class="perigo bt-tirar" data-acao="tirar" title="Não está aqui (deletar)">🗑️ Deletar</button><div class="forma ct" hidden></div><div class="forma mv" hidden></div><div class="forma hi" hidden></div></div></div>'), 'os três botões, e os formulários fechados (04/12: e o quadro do 🕘 Histórico)');
    assert.ok(!/class="(para|qm|sp|spos|qc)"|data-acao="(salvarm|fecharm|salvarq|fecharc|contei|mover)"|data-mc|data-mm/.test(h2), 'fechado: nenhum campo do Mover nem da Contagem Total na tela');
    /* …e, embaixo dela, a 🏷️ etiqueta do produto (02/12): na coluna da direita, pra linha dos botões não crescer */
    /* 03/12 — "o nome Diego caiu pra linha debaixo, mas cabia em cima": a coluna da quantidade é a PRIMEIRA coisa do texto do
       produto — à direita (float), e o texto que passa da altura dela corre por baixo, na largura toda. Na tela larga ela some
       na grade (display:contents) e cada peça vai pra coluna dela, como antes */
    { const i0 = h2.indexOf('<div class="lado-qtd">'), lado = h2.slice(i0, h2.indexOf('<div class="nome"', i0));
      assert.ok(h2.indexOf('<div class="info"><div class="lado-qtd">') === i0 - '<div class="info">'.length, 'a coluna da quantidade no começo do texto do produto');
      const flutua = HTML.indexOf('\n  .info>.lado-qtd{float:right;margin:0 0 4px 10px}\n'), grade = HTML.indexOf('    .item.com-formas .info,.item.com-formas .formas,.item.com-formas .lado-qtd{display:contents}\n');
      assert.ok(flutua > 0 && grade > flutua, 'à direita, com o texto por baixo — e na tela larga a grade de sempre por cima');

      assert.ok(i0 > 0 && lado.indexOf('<div class="lado-qtd"><button class="qtd" data-acao="abrirc" title="Contagem Total: trocar a quantidade" aria-label="7 un. — abrir a Contagem Total">7</button><button type="button" class="etq-produto" data-acao="etiqueta" data-sku="DISCO-115"') === 0 && /🏷️ Imprimir etiqueta<\/button><button type="button" class="bt-hist" data-acao="historico"[^>]*>🕘 Histórico<\/button><\/div>$/.test(lado) && !/<small>aqui<\/small>/.test(h2), 'a quantidade é um botão que abre a Contagem Total, sem o "aqui"; a etiqueta embaixo dela (04/12: e o 🕘 Histórico depois dela): ' + lado);
      assert.strictEqual((h2.match(/data-acao="etiqueta"/g) || []).length, 1, 'uma etiqueta por produto');
      assert.ok(HTML.includes("  .lado-qtd{flex:none;display:flex;flex-direction:column;align-items:stretch;gap:5px}\n  .lado-qtd .etq-produto{margin:0;padding:3px 8px;min-height:0;justify-content:center;font-size:0}\n  .lado-qtd .etq-produto::before{content:'🏷️ Etiqueta';font-size:12px}\n"), 'a etiqueta curta na coluna da direita'); }
    /* aberta de DENTRO do card do prédio, sem saber onde os cards estão: a tela fica onde está; o foco vai pro campo de bipar
       o produto, do jeito de sempre */
    assert.deepStrictEqual([t.el('predio').rolou || 0, t.el('local').rolou || 0, t.el('fAdd').focos, t.el('fAdd').focoOpc], [0, 0, 1, undefined]);
    /* Enter no Contei grava (um ouvinte só, no card); o clique em Salvar também. (Cada gravação redesenha a posição: os
       campos são pegos de novo a cada passo, como no navegador) */
    const s0 = () => subDe(t, 0);
    s0().querySelector('.qmasterN').checked = true; s0().querySelector('.qc').value = '5'; assert.strictEqual(tecla(t, 'qc', 0), 1); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-definir').map((p) => p.corpo), [{ codigo: 'A-02-01-02', sku: 'DISCO-115', qtd: 5, master: false }]);
    s0().querySelector('.qmasterN').checked = true; s0().querySelector('.qc').value = '6'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-definir').map((p) => p.corpo.qtd), [5, 6]);
    /* campo vazio: avisa no aviso DO Contei, não grava; o do Mover fica quieto */
    s0().querySelector('.qc').value = ''; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.deepStrictEqual([t.pedidos.filter((p) => p.caminho === '/localizacao-definir').length, s0().querySelector('[data-mc]').className, /digite só o número/.test(s0().querySelector('[data-mc]').textContent), s0().querySelector('[data-mm]').textContent], [2, 'msg erro', true, '']);
    /* ── o toque em ➡️ Mover ABRE o formulário no lugar do botão: Para, a lista (prédio → posição), Quantas (VAZIO: "não
       faça vir já puxando um número"), Mover e Fechar; o foco vai pro "Para" (é onde o leitor bipa) ── */
    const abrirM = () => { t.clicar({ acao: 'abrirm' }, itemDe(0)); return s0(); };
    let s = abrirM();
    const fm = s.querySelector('.mv').innerHTML;
    assert.ok(/^<b>➡️ Mover<\/b><label class="quem">Nova localização \(bipar ou digitar\)<br><input class="para" [^>]*placeholder="ex\.: A-04-01-02"><\/label><label class="quem escolha">ou escolha na lista<br><select class="sp" aria-label="Prédio de destino"><option value="">— escolha o prédio —<\/option><optgroup label="Rua A">/.test(fm), fm.slice(0, 400));
    assert.ok(/<\/select> <select class="spos" aria-label="Posição de destino"><option value="">— posição —<\/option><\/select><\/label><label class="quem qtd-mover"><span>Quantidade total a ser movida:<\/span><input class="qm" inputmode="numeric" autocomplete="off" placeholder="digite"><\/label><button class="principal" data-acao="salvarm">Mover<\/button><button data-acao="fecharm">Fechar<\/button><div class="msg" data-mm><\/div>$/.test(fm), fm.slice(-420));
    assert.deepStrictEqual([s.querySelector('.mv').hidden, s.querySelector('.bt-mover').hidden, s.querySelector('.para').focos, s.querySelector('.qm').focos || 0], [false, true, 1, 0], 'aberto: o quadro aparece, o botão some, o foco no Para');
    /* a lista já vem no prédio em que a pessoa está, SEM a própria posição (mover pra ela mesma não existe) */
    const opcoes = (x) => [...x.querySelector('.spos').innerHTML.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map((m) => m[1]);
    const a02 = P.ruas().find((r) => r.rua === 'A').par.find((p) => p.codigo === 'A-02');
    assert.strictEqual(s.querySelector('.sp').value, 'A-02');
    assert.deepStrictEqual([opcoes(s).slice(0, 3), opcoes(s).includes('A-02-01-02'), opcoes(s).length], [['', 'A-02-01-01', 'A-02-02-01'], false, a02.niveis * a02.aptos]);
    /* outro prédio: as posições dele, do nível 01 pra cima; prédio nenhum: só o "— posição —" */
    s.querySelector('.sp').ouvintes.change({ target: { value: 'G-03' } });
    assert.deepStrictEqual([opcoes(s).slice(0, 2), opcoes(s).indexOf('G-03-01-01') < opcoes(s).indexOf('G-03-05-01')], [['', 'G-03-01-01'], true]);
    s.querySelector('.sp').ouvintes.change({ target: { value: '' } }); assert.deepStrictEqual(opcoes(s), ['']);
    s.querySelector('.sp').ouvintes.change({ target: { value: 'G-03' } });
    /* escolher a posição escreve ela no "Para" e leva pro "Quantas", selecionado (digitar troca o número); o "— posição —" não mexe */
    s.querySelector('.spos').ouvintes.change({ target: { value: '' } });
    assert.deepStrictEqual([s.querySelector('.para').value, s.querySelector('.qm').focos || 0], ['', 0]);
    s.querySelector('.spos').ouvintes.change({ target: { value: 'G-03-02-01' } });
    assert.deepStrictEqual([s.querySelector('.para').value, s.querySelector('.qm').focos, s.querySelector('.qm').selecoes], ['G-03-02-01', 1, 1]);
    /* o Quantas nasce vazio: Enter (ou Mover) sem digitar avisa e NÃO move; mais do que tem lá (7), também não */
    assert.strictEqual(s.querySelector('.qm').value, '');
    assert.strictEqual(tecla(t, 'qm', 0), 1); await folga();
    assert.deepStrictEqual([t.pedidos.filter((p) => p.caminho === '/localizacao-mover').length, s.querySelector('[data-mm]').textContent, s.querySelector('[data-mm]').className], [0, '⚠️ digite a quantidade que vai mover (1 a 7)', 'msg erro']);
    for (const ruim of ['0', '8', 'dois']) { s.querySelector('.qm').value = ruim; t.clicar({ acao: 'salvarm' }, itemDe(0)); await folga(); }
    assert.strictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-mover').length, 0, 'quantidade fora de 1 a 7: não manda');
    /* …e move: Enter no "Quantas" (o clique em Mover também). Gravou, a posição redesenha — o Mover volta FECHADO */
    s.querySelector('.qm').value = '3';
    assert.strictEqual(tecla(t, 'qm', 0), 1); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-mover').map((p) => Object.assign({}, p.corpo, { envio: /^[a-z0-9]{16,}$/.test(p.corpo.envio) })), [{ de: 'A-02-01-02', para: 'G-03-02-01', sku: 'DISCO-115', qtd: 3, envio: true }]);   /* (05/12: com o envio do movimento) */
    assert.ok(t.el('local').innerHTML.includes('<div class="forma mv" hidden></div>') && !/class="para"/.test(t.el('local').innerHTML), 'depois de mover, o Mover fechado de novo');
    /* bipando: Enter no "Para" pula pro "Quantas" (pra digitar); o clique em Mover move a quantidade digitada (7 = tudo) */
    s = abrirM();
    s.querySelector('.para').value = 'G-03-01-01';
    assert.strictEqual(tecla(t, 'para', 0), 1);
    assert.deepStrictEqual([s.querySelector('.qm').focos, s.querySelector('.qm').selecoes, s.querySelector('.qm').value, t.pedidos.filter((p) => p.caminho === '/localizacao-mover').length], [1, 1, '', 1]);
    s.querySelector('.qm').value = '2';
    t.clicar({ acao: 'salvarm' }, itemDe(0)); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-mover').map((p) => p.corpo.para + '=' + p.corpo.qtd), ['G-03-02-01=3', 'G-03-01-01=2']);
    /* destino que não é posição: o aviso é o DO Mover (e diz os três jeitos); o Contei fica quieto */
    s = abrirM();
    s.querySelector('.para').value = 'ali'; s.querySelector('.qm').value = '1'; t.clicar({ acao: 'salvarm' }, itemDe(0)); await folga();
    assert.deepStrictEqual([t.pedidos.filter((p) => p.caminho === '/localizacao-mover').length, /bipe, digite ou escolha a posição de destino/.test(s.querySelector('[data-mm]').textContent), s.querySelector('[data-mc]').textContent], [2, true, '']);
    /* Fechar: o quadro esvazia e some, o botão volta — com o foco nele; abrir de novo monta tudo outra vez */
    t.clicar({ acao: 'fecharm' }, itemDe(0));
    assert.deepStrictEqual([s.querySelector('.mv').innerHTML, s.querySelector('.mv').hidden, s.querySelector('.bt-mover').hidden, s.querySelector('.bt-mover').focos], ['', true, false, 1]);
    s = abrirM();
    assert.ok(s.querySelector('.mv').innerHTML.includes('<input class="qm"') && s.querySelector('.mv').hidden === false && s.querySelector('.bt-mover').hidden === true);
    /* outra tecla, ou Enter fora de um produto (o campo de bipar, o de lançar), não é com este ouvinte; produto que não existe não quebra */
    const n0 = t.pedidos.length;
    subDe(t, 9).querySelector('.qmasterN').checked = true; subDe(t, 9).querySelector('.qc').value = '4'; subDe(t, 9).querySelector('.para').value = 'G-03-02-01'; subDe(t, 9).querySelector('.qm').value = '1';
    assert.deepStrictEqual([tecla(t, 'qc', 0, 'a'), tecla(t, 'qc', null), tecla(t, 'outro', 0), tecla(t, 'qc', 9), tecla(t, 'para', 9), tecla(t, 'qm', 9)], [0, 0, 0, 0, 0, 0]); await folga();
    assert.strictEqual(t.pedidos.length, n0, 'nada foi mandado');
    /* prédio que a planta não tem (posição cadastrada fora do desenho): o Mover abre com a lista sem prédio escolhido */
    t.clicar({ acao: 'abrir', end: 'Z-09-01-01' }, { dentroDe: t.el('detalhe') }); await folga();
    const sz = abrirM();
    assert.deepStrictEqual([sz.querySelector('.sp').value, sz.querySelector('.spos').innerHTML, sz.querySelector('.mv').hidden], ['', '', false]); }
  { /* 03/12 — o dono, com o print do celular: "Qdo eu clico numa posição, ele desce automaticamente, legal, mas o card abaixo
       q abre ta na metade" (o foco no campo puxava a tela só até ele aparecer). Tocado o quadrado do apartamento: com o card da
       posição EMBAIXO do prédio (celular), a tela desce até o card da posição ficar no alto, e o foco não puxa ela de volta;
       com ele AO LADO (tela larga), fica como era. E o EAN do produto numa peça só (nunca "789869394016" / "0") */
    const t = montar({ rotas: { '/localizacao-ver': (p) => ({ ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 2 }, itens: [{ sku: 'LAMINA-13', ean: '7898693940160', qtd: 200, fila: {} }] }) } }); await folga();
    const pr = t.el('predio'), lc = t.el('local'), caixa = (top, bottom) => () => ({ top, bottom, height: bottom - top, left: 0, right: 300 });
    pr.getBoundingClientRect = caixa(-400, 300); lc.getBoundingClientRect = caixa(310, 900);
    t.clicar({ acao: 'abrir', end: 'D-03-04-02' }, { dentroDe: t.el('detalhe') }); await folga();
    assert.deepStrictEqual([lc.rolou, lc.rolouOpc && lc.rolouOpc.block, lc.rolouOpc && lc.rolouOpc.behavior, pr.rolou || 0, t.el('fAdd').focoOpc && t.el('fAdd').focoOpc.preventScroll],
      [1, 'start', 'smooth', 0, true], 'embaixo do prédio: o card da posição vai pro alto da tela');
    assert.ok(/<div class="ids">SKU LAMINA-13 · <span class="ean-cod">EAN 7898693940160<\/span>&nbsp;· /.test(lc.innerHTML) && HTML.includes('\n  .ean-cod{white-space:nowrap}\n'), 'o EAN numa peça só');
    /* ao lado do prédio (a posição começa antes de o prédio terminar): nada rola, o foco do jeito de sempre */
    lc.getBoundingClientRect = caixa(-400, 200);
    t.clicar({ acao: 'abrir', end: 'D-03-04-01' }, { dentroDe: t.el('detalhe') }); await folga();
    assert.deepStrictEqual([lc.rolou, pr.rolou || 0, t.el('fAdd').focoOpc], [1, 0, undefined], 'ao lado do prédio: a tela fica onde está');
    /* sem o card do prédio na tela (a planta não carregou): nada a comparar, fica como era */
    lc.getBoundingClientRect = caixa(310, 900); pr.hidden = true; pr.getBoundingClientRect = caixa(0, 0);
    t.clicar({ acao: 'abrir', end: 'D-03-04-02' }, { dentroDe: t.el('detalhe') }); await folga();
    assert.strictEqual(lc.rolou, 1, 'sem o prédio, a posição não rola sozinha'); }
  { /* a tela DESCE pro card do prédio: bipou/digitou a posição, o prédio, a rua; escolheu na lista; abriu de fora do card */
    const t = montar({ rotas: { '/localizacao-ver': (p) => verCod({ url: p.url.replace('LOC-', '') }) } }); await folga();
    const pr = t.el('predio'), rol = () => pr.rolou || 0;
    let antes = rol();
    const desceu = (oque) => { assert.ok(rol() === antes + 1 && pr.rolouOpc.block === 'start' && pr.rolouOpc.behavior === 'smooth', oque + ': a tela desce pro card do prédio (' + antes + ' → ' + rol() + ')'); antes = rol(); };
    const ficou = (oque) => { assert.strictEqual(rol(), antes, oque + ': a tela fica onde está'); };
    t.el('fIr').value = 'LOC-A-02-01-02'; await t.caixa.ir(); await folga(); desceu('bipou a etiqueta da posição');
    assert.strictEqual(t.el('fAdd').focoOpc && t.el('fAdd').focoOpc.preventScroll, true, 'o foco no campo do produto não puxa a tela de volta pra ele');
    t.el('fAdd').value = 'G-03-02-01'; await t.caixa.buscarProduto(); await folga(); desceu('bipou outra posição no campo do produto');
    t.clicar({ acao: 'abrir', end: 'G-03-01-01' }, { dentroDe: t.el('detalhe') }); await folga(); ficou('o quadrado do apartamento, dentro do card');
    assert.strictEqual(t.el('fAdd').focoOpc, undefined);
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga(); desceu('aberta pelo todo o estoque / pelos lugares de um produto');
    t.el('fIr').value = 'a-3'; await t.caixa.ir(); desceu('digitou o prédio');
    t.el('fIr').value = 'g'; await t.caixa.ir(); desceu('digitou a rua');
    t.clicar({ acao: 'abrir-predio', predio: 'G-03' }, { dentroDe: t.el('detalhe') }); ficou('o prédio aberto pela lista da rua, dentro do card');
    t.clicar({ acao: 'abrir-predio', predio: 'G-05' }); desceu('o prédio aberto de fora do card');
    t.el('planta').ouvintes.click(toque({ predio: 'A-07' })); desceu('tocou no prédio na planta');
    t.el('planta').ouvintes.click(toque({ grupo: 'G:todos' })); desceu('tocou no nome da rua na planta');
    t.el('sPredio').value = 'G-03'; t.el('sPredio').ouvintes.change(); desceu('escolheu o prédio na lista');
    t.el('sPos').value = 'P'; t.el('sPos').ouvintes.change(); desceu('escolheu "prédio inteiro"');
    t.el('sPos').value = 'N:2'; t.el('sPos').ouvintes.change(); desceu('escolheu o nível');
    t.el('sPos').value = 'G-03-02-01'; t.el('sPos').ouvintes.change(); await folga(); desceu('escolheu a posição');
    /* no ☰ Mapa o card abre embaixo da fileira tocada: só o bastante pra aparecer (como antes), sem levar o prédio pro alto */
    const det = t.el('detalhe'), d0 = det.rolou || 0;
    t.clicar({ modo: 'mapa' }); t.el('mapa').ouvintes.click(toque({ predio: 'A-05' }, { fileira: new El('fileira') }));
    assert.deepStrictEqual([det.rolou, det.rolouOpc.block], [d0 + 1, 'nearest']); ficou('tocou no ☰ Mapa');
    /* tocar de novo fecha: nada pra onde descer */
    t.clicar({ modo: 'planta' }); t.el('planta').ouvintes.click(toque({ predio: 'A-05' })); assert.ok(pr.hidden); ficou('fechou o prédio');
    /* o produto buscado não é posição nem prédio: não desce */
    t.el('fIr').value = 'LIXA-80'; await t.caixa.ir(); await folga(); ficou('buscou um produto'); }
  { /* a planta não carregou: não há prédio pra desenhar — a tela desce pro card da POSIÇÃO */
    const t = montar({ rotas: { '/enderecos-planta': () => ({ ok: false, erro: 'fora' }), '/localizacao-ver': verCod } }); await folga();
    t.el('fIr').value = 'A-02-01-02'; await t.caixa.ir(); await folga();
    assert.deepStrictEqual([t.el('predio').hidden, t.el('predio').rolou || 0, t.el('local').rolou, t.el('local').rolouOpc.block], [true, 0, 1, 'start']);
    /* e sem a planta o apartamento vai sem o lado (não dá pra afirmar) */
    assert.ok(t.el('local').innerHTML.includes('<span class="tipo">Porta-palete · Nível 01 · Apto 02</span>'), t.el('local').innerHTML.slice(0, 300)); }
  { /* ▲ ⌂ ▼ no canto, como no dashboard: pulam pro começo do card anterior/seguinte À VISTA; ⌂ volta pro alto */
    const t = montar({ altura: 3000, cartas: [{ topo: 300 }, { topo: 900, escondido: true }, { topo: 1400 }] }); await folga();
    const j = t.janela, vai = (nav, de) => { j.pageYOffset = de; j.rolagens.length = 0; t.clicar({ acao: 'nav', nav: String(nav) }); return j.rolagens.map((r) => r.top + ':' + r.behavior).join(); };
    assert.deepStrictEqual([vai(1, 0), vai(1, 290), vai(1, 1390), vai(-1, 1390), vai(-1, 290), vai(-1, 0), vai(0, 1390)],
      ['290:smooth', '1390:smooth', '3000:smooth', '290:smooth', '0:smooth', '0:smooth', '0:smooth'], 'o card escondido não conta; 10 pontos de respiro acima do card');
    /* o ⌂ apagado enquanto a tela já está no alto */
    const topo = t.el('navTopo');
    assert.deepStrictEqual([topo.style.opacity, topo.style.pointerEvents], ['.35', 'none'], 'nasce apagado (a tela abre no alto)');
    j.pageYOffset = 500; t.ouvJan.scroll(); assert.deepStrictEqual([topo.style.opacity, topo.style.pointerEvents], ['', '']);
    j.pageYOffset = 119; t.ouvJan.scroll(); assert.deepStrictEqual([topo.style.opacity, topo.style.pointerEvents], ['.35', 'none']); }
  { /* o que está escrito na página: os três botões do canto, a largura nova e a grade do prédio sem o teto de 640 */
    assert.ok(/<div id="navCards" role="group" aria-label="Pular entre os cards">\s*<button type="button" data-acao="nav" data-nav="-1"[^>]*>▲<\/button>\s*<button type="button" id="navTopo" class="topo" data-acao="nav" data-nav="0"[^>]*>⌂<\/button>\s*<button type="button" data-acao="nav" data-nav="1"[^>]*>▼<\/button>\s*<\/div>/.test(HTML), 'os botões do canto');
    /* 01/12 — o dono: "dá pra deixar mais pro lado ainda a borda […] mais uns 3cm pra esquerda e direita. pq vc faz tão
       pequeno?": o conteúdo não tem mais teto de largura nem a folga de 64px — vai até a borda, com os 16px do body; e a
       coluna ▲ ⌂ ▼ fica na beirada, estreita, pra cobrir só a margem de dentro dos cards */
    assert.ok(HTML.includes('.wrap{margin:0 auto}') && !/\.wrap\{[^}]*max-width/.test(HTML) && !HTML.includes('padding-left:64px') && /body\{[^}]*padding:0 16px 72px\}/.test(HTML), 'a tela vai até a borda da janela');
    assert.ok(/#navCards\{position:fixed;right:4px;bottom:16px;/.test(HTML) && /#navCards button\{width:30px;height:34px;/.test(HTML), 'a coluna de botões na beirada: 4 + 30 = 34 pontos, dentro dos 16 do body + 17 da margem do card');
    /* "inverte a busca com os menus, porque os menus de planta mapa são referentes ao que tá embaixo, ao mapa, e a
       paradinha de busca tinha que tá em cima": o campo de bipar, depois o submenu, depois o que o submenu mostra */
    { const iBusca = HTML.indexOf('<div class="carta" id="cartaBusca">'), iCampo = HTML.indexOf('<input id="fIr"'), iModos = HTML.indexOf('<div class="modos" role="tablist"'), iPlanta = HTML.indexOf('<div class="carta" data-painel="planta"');
      assert.ok(iBusca > 0 && iBusca < iCampo && iCampo < iModos && iModos < iPlanta, 'a ordem: busca → submenu → planta/mapa: ' + [iBusca, iCampo, iModos, iPlanta]);
      /* 01/12 (6) — "e centraliza os menus submenus": o submenu no meio da tela */
      assert.ok(HTML.includes('.modos{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:0}'), 'o submenu centralizado'); }
    /* a ajuda do fim da tela fala o mesmo nome do quadro: Contagem Total (não mais "Contei") */
    assert.ok(HTML.includes('<li><b>✏️ Contagem Total</b> — troca a quantidade daquela posição pelo número lançado (<b>não soma</b>).</li>') && !/>✏️ Contei</.test(HTML), 'a ajuda com o nome novo');
    /* 01/12 (9) — o dono: "as instruções embaixo no final, melhora por favor. E transforma num botão barrinha clicável que
       abre as instruções. Instruções de Operação, algo assim": uma barrinha FECHADA ao abrir a tela (<details> sem o
       `open`), com o nome pedido; dentro, em passos e em tópicos — contar, os três botões de cada produto (o deletar
       dizendo que apaga TUDO), o que vale saber */
    { const ini = HTML.indexOf('<details class="carta dica instr" id="instrucoes">'), fim = HTML.indexOf('</details>', ini), ins = HTML.slice(ini, fim);
      assert.ok(ini > 0 && fim > ini && HTML.split('id="instrucoes"').length === 2 && !/<details[^>]*\bopen\b/.test(ins), 'as instruções numa barrinha fechada, uma vez');
      assert.ok(ins.includes('<summary><span>📖 Instruções de Operação</span><small>toque pra fechar</small><b aria-hidden="true">✕</b></summary>'), 'a barrinha com o nome pedido');
      assert.deepStrictEqual([...ins.matchAll(/<h3>([^<]+)<\/h3>/g)].map((m) => m[1]), ['Contar uma posição', 'Os botões de cada produto', 'Errou? Quer conferir?', 'Vale saber'], 'as quatro partes');
      const passos = ins.slice(ins.indexOf('<ol>'), ins.indexOf('</ol>'));
      assert.deepStrictEqual([(passos.match(/<li>/g) || []).length, /Bipe a etiqueta da <b>posição<\/b>/.test(passos), /Bipe o <b>produto<\/b>/.test(passos), /<b>quanto tem NAQUELA posição<\/b>/.test(passos), /Repita pra cada produto/.test(passos)], [4, true, true, true, true], 'contar em 4 passos, na ordem');
      assert.ok(passos.indexOf('posição</b>') < passos.indexOf('produto</b>') && passos.indexOf('produto</b>') < passos.indexOf('NAQUELA'));
      for (const frase of ['<li><b>➡️ Mover</b> — leva de uma posição pra outra', '<li><b>🗑️ Deletar</b> (não está aqui) — apaga <b>toda</b> a quantidade daquele produto naquela posição.</li>', 'O total do galpão é a <b>soma</b> dos lugares', 'lance <b>0</b> — fica como "contado zero"',
        '<b>🛒 em pedidos</b> = unidades vendidas e ainda não despachadas: <b>atendido</b>', '<b>aguardando</b> (pedido sem etiqueta ainda', '<b>◀</b> e <b>▶</b> vão pro vizinho do mesmo lado da rua e <b>⇄</b> pro que fica em frente']) assert.ok(ins.includes(frase), 'as instruções sem: ' + frase);
      assert.ok(!HTML.includes('<b>Como contar:</b>') && HTML.indexOf('id="instrucoes"') > HTML.indexOf('id="produto"') && HTML.indexOf('id="instrucoes"') < HTML.indexOf('id="navCards"'), 'no fim da tela, no lugar da ajuda antiga');
      assert.ok(HTML.includes('.instr>summary{display:flex;align-items:center;gap:10px;min-height:50px;') && HTML.includes('.instr>summary::-webkit-details-marker{display:none}') && HTML.includes('.instr[open]>summary>b{transform:rotate(180deg);margin-left:auto}'), 'a barrinha com cara de botão (alta, sem o triângulo do navegador, a seta vira aberta)'); }
    /* 01/12 (9) — "quando quero esconder, fica só branco, deixa melhor visível o botão": aberta, o botão cheio de amarelo */
    assert.ok(HTML.includes('.pp-ver[aria-expanded="true"]{background:var(--girassol);border-color:var(--girassol);color:#1a1406}') && HTML.includes('.pp-ver[aria-expanded="true"] small{color:#3d2f0b}') && !HTML.includes('.pp-ver[aria-expanded="true"]{border-color:var(--campo-borda)'), 'o "Esconder" à vista');
    /* 01/12 (9) — a caixa de confirmação: por cima de tudo; a de apagar, VERMELHA ("algum vermelho diferente na tela") */
    assert.ok(/<div id="caixa" class="caixa" hidden>\s*<div class="caixa-quadro" role="alertdialog" aria-modal="true" aria-labelledby="caixaTit" aria-describedby="caixaTxt">\s*<div id="caixaTit" class="caixa-tit"><\/div>\s*<div id="caixaTxt" class="caixa-txt"><\/div>\s*<div class="caixa-acoes"><button type="button" id="caixaNao">Cancelar<\/button><button type="button" id="caixaSim"><\/button><\/div>/.test(HTML), 'a caixa na página, escondida, com o Cancelar antes do Sim');
    { const fundo = /\.caixa\.perigo \.caixa-quadro\{background:(#[0-9a-f]{6});border-color:(#[0-9a-f]{6});/.exec(HTML), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      assert.ok(fundo, 'a caixa de apagar sem a cor dela');
      const [r, g, b] = rgb(fundo[1]), [br, bg, bb] = rgb(fundo[2]);
      assert.ok(r >= 50 && r > 3 * g && r > 3 * b && br > 200 && bg < 130 && bb < 130, 'a caixa de apagar não é vermelha: fundo ' + fundo[1] + ' borda ' + fundo[2]);
      assert.ok(HTML.includes('.caixa{position:fixed;inset:0;z-index:200;') && Number(/#navCards\{[^}]*z-index:(\d+)/.exec(HTML)[1]) < 200, 'por cima de tudo (inclusive dos botões ▲⌂▼)');
      assert.ok(HTML.includes('.caixa.perigo #caixaSim{background:#e5484d;') && HTML.includes('.caixa-acoes button{min-height:48px;') && HTML.includes('@media (max-width:600px){ .caixa-acoes button{flex:1 1 100%} }'), 'o Sim do apagar vermelho; os botões altos; no celular um embaixo do outro'); }
    /* 01/12 — O PRÉDIO DESENHADO. "ao invés de viga cinza, faz viga laranja": a cor da viga do porta-palete é LARANJA (o
       tom, medido na cor escrita na página) e é ela que pinta a viga; a estante tem a dela (aço claro) */
    { const viga = /\n  \.pp\{[^}]*--cor-viga:(#[0-9a-f]{6});/.exec(HTML)[1], [r, g, b] = [1, 3, 5].map((i) => parseInt(viga.slice(i, i + 2), 16));
      const tom = 60 * (((g - b) / (r - Math.min(g, b))) % 6);   /* vale pra r como o maior canal */
      assert.ok(r > g && g > b && tom >= 18 && tom <= 40 && r - b >= 150, 'a viga não é laranja: ' + viga + ' (tom ' + Math.round(tom) + '°)');
      assert.ok(HTML.includes('.pp-viga::before{content:"";position:absolute;z-index:-1;top:0;bottom:0;left:calc(var(--poste) - 8px);right:calc(var(--poste) - 8px);border-radius:4px;background:var(--cor-viga);'), 'a viga pintada com a cor da viga, de poste a poste');
      assert.ok(/\n  \.estante \.pp\{--cor-poste:#9aa4b2;--cor-posteE:#6b7686;--cor-viga:#c8cfd8;/.test(HTML), 'a estante com as cores dela'); }
    /* "achei legal, clicar, ficar a moldura amareladinha quando seleciona um apartamento": no vão e na etiqueta */
    assert.ok(HTML.includes('.pp-pos.aberta{border-color:#FFD60A;border-style:solid;background:rgba(255,214,10,.12);box-shadow:0 0 14px rgba(255,214,10,.45)}') && HTML.includes('button.etq.aberta{box-shadow:0 0 0 1.5px #111,0 0 0 4.5px #FFD60A,'), 'a moldura amarela da posição aberta');
    assert.ok(HTML.includes('.pp-pos{position:relative;margin:0 8px;padding:0;height:var(--alt);border-radius:8px 8px 0 0;border:2px dashed #3d4b6e;border-bottom:0;background:transparent;') && HTML.includes('.pp-pos.tem{border:2px solid transparent;border-bottom:0;'), 'vazio tracejado; com coisa, sem o tracejado');
    /* o desenho ENCOLHE com a tela (nada de largura fixa): a coluna dos níveis é fixa, o resto divide o que sobra; a largura
       máxima sai das medidas (um apartamento = --vao1) */
    assert.ok(HTML.includes('.pp-duas{--n:96px;--poste:22px;--vao1:250px;--alt:104px;--larg:calc(var(--n) + 10px + 2*var(--poste) + var(--aptos)*var(--vao1));') && HTML.includes('.pp-lado{flex:0 1 var(--larg);min-width:0} .pp-lista{flex:1 1 320px;min-width:0}') &&
      HTML.includes('.rk-nivel,.pp-n-vazio{flex:none;width:var(--n)}') && HTML.includes('.pp-aptos,.pp-vao,.pp-viga,.pp-chao{flex:1 1 0;min-width:0}') && HTML.includes('.pp-vao{display:grid;grid-template-columns:repeat(var(--aptos),minmax(0,1fr));padding:8px var(--poste) 0}'), 'o desenho na medida da tela; a lista ao lado quando cabe');
    assert.ok(HTML.includes('.pp-estrutura::before{left:calc(var(--n) + 10px)} .pp-estrutura::after{right:0}'), 'os dois postes: depois da coluna dos níveis e na ponta');
    /* a estante: "as caixas mais ajustadas próximas das colunas" — os 4 lugares dividem a bandeja de coluna a coluna, o
       vão quase encosta nos montantes, e não há palete */
    assert.ok(HTML.includes('.pp-duas.estante{--poste:12px;--vao1:230px;--alt:64px}') && HTML.includes('.estante .pp-pos{margin:0 2px;') && HTML.includes('.estante .cx{flex-direction:row;gap:3px;width:100%;padding:0 3px}') &&
      HTML.includes('.estante .cx i{flex:1 1 0;width:auto;height:24px;') && HTML.includes('.estante .cx i.v{visibility:hidden}'), 'estante: as caixas de coluna a coluna');
    /* o resumo ("12 SKUs · 1234 un.") não sai do vão dele — e CABE (12/12, o dono: "faz caber a informação de SKUs e unidades"): os
       dois pedaços quebram de linha no vão estreito, o "·" de quem começa a linha fica fora do recorte, e o ⚖️ vem embaixo */
    assert.ok(HTML.includes('.pp-pos .pp-sel{position:absolute;z-index:1;top:6px;left:6px;right:6px;display:flex;flex-direction:column;align-items:flex-start;gap:3px}') &&
      HTML.includes('.pp-pos .chip{max-width:100%;display:flex;flex-wrap:wrap;column-gap:.8em;overflow:hidden;padding:0 9px 0 0;border-left:9px solid var(--confere);') &&
      HTML.includes('.pp-pos .chip span{position:relative} .pp-pos .chip span::before{content:"·";position:absolute;left:-.8em;width:.8em;text-align:center}') &&
      HTML.includes('.pp-pos .pp-sel{top:4px;left:3px;right:3px;gap:2px} .pp-pos .chip{column-gap:.55em;padding:0 5px 0 0;border-left-width:5px;font-size:11px} .pp-pos .chip span::before{left:-.55em;width:.55em}'), 'o resumo dentro do vão, em duas linhas quando não cabe numa');
    /* na viga estreita (celular) as duas etiquetas da 1ª viga empilham com a ▲ em cima da ▼ */
    assert.ok(HTML.includes('.pp-etqs{display:flex;gap:6px;justify-content:center;flex-wrap:wrap-reverse;min-width:0}'));
    /* a lista: o botão de expandir se VÊ (contorno amarelo); cada posição no SEU quadro ("talvez uma linha contornando") */
    assert.ok(HTML.includes('.pp-ver{display:flex;align-items:center;gap:10px;width:100%;padding:11px 14px;text-align:left;font-size:15px;border-color:var(--girassol);color:var(--girassol);background:transparent}'), 'o botão de ver a lista com contorno');
    assert.ok(HTML.includes('.rk-pos-lista{margin-top:10px;padding:10px 12px;border:1px solid var(--campo-borda);border-radius:10px;background:var(--carta2)}') && HTML.includes('.rk-pos-lista .rk-item{margin-top:8px;padding-top:8px;border-top:1px solid var(--linha)}'), 'cada posição da lista no seu quadro');
    { const cel = HTML.slice(HTML.indexOf('    .pp-duas{--n:60px;')), fim = cel.indexOf('\n  }\n');
      assert.ok(cel.indexOf('.pp-duas{--n:60px;--poste:14px;--alt:84px} .pp-duas.estante{--poste:9px;--alt:56px}') === 4 && cel.indexOf('.pp-linha{gap:6px} .pp-estrutura::before{left:calc(var(--n) + 6px)}') < fim && cel.indexOf('.cx i{width:36px;height:22px}') < fim && cel.indexOf('.cx i{width:36px;height:22px}') > 0, 'celular: as medidas menores'); }
    assert.ok(HTML.includes('#predio,#local{scroll-margin-top:8px}') && HTML.includes('.carta-tit{'));
    /* 01/12 (5) — o ➡️ Mover fechado é um botão que se VÊ (contorno amarelo, não a linha fina dos cards); no celular os
       botões de fora dos quadros e os dois seletores da lista ocupam a largura toda */
    assert.ok(HTML.includes('.formas>button{align-self:center;padding:6px 11px;font-size:13px}') && HTML.includes('.formas>button.bt-mover,.formas>button.bt-contar{border-color:var(--girassol);color:var(--girassol);background:transparent}'), 'o botão do Mover com contorno');
    assert.ok(HTML.includes('.forma button:not(.principal){border-color:var(--campo-borda)}'), 'o Fechar com borda que se vê');
    assert.ok(HTML.includes('  button.qtd{flex:none;align-self:stretch;min-width:52px;padding:4px 10px;font-size:24px;font-weight:800;line-height:1.15;text-align:center;border-radius:10px;border-color:var(--campo-borda)}\n') && !/\.qtd small/.test(HTML), 'a quantidade com cara de botão, sem o "aqui"');
    assert.ok(HTML.includes('  .formas>.forma{flex-basis:100%}\n'), 'o quadro aberto (Contagem Total ou Mover) ocupa a linha inteira, embaixo dos botões');
    { const cel = HTML.slice(HTML.indexOf('.forma{flex:1 1 100%}'));
      assert.ok(cel.indexOf('.forma label.escolha{flex:1 1 100%} .forma select{width:100%;max-width:none;margin-top:6px}') > 0 && cel.indexOf('.formas>button{flex:1 1 100%}') > 0 && cel.indexOf('.formas>button{flex:1 1 100%}') < cel.indexOf('}\n  }'), 'celular: a lista e os botões na largura toda'); }
    assert.ok(/· build l69 \(/.test(HTML)); }
  /* ═══ 01/12 (9) — ANDAR ENTRE OS PRÉDIOS. O dono, no card do prédio: "cria um botão nesse card dos prédios de andar,
     movimentar, como se quisesse avançar nos próximos prédios ou voltar" e "à medida que avança ou vai pra trás nos
     prédios, no botão, muda também ali no mapa" ═══ */
  { const ruas = P.ruas(), todos = ruas.flatMap((r) => r.impar.concat(r.par)), porCod = Object.fromEntries(todos.map((p) => [p.codigo, p]));
    let pontas = 0, semFrente = 0;
    for (const p of todos) {
      const v = INV.vizinhos(ruas, p.codigo);
      assert.deepStrictEqual(Object.keys(v), ['anterior', 'proximo', 'frente'], p.codigo);
      /* o anterior e o próximo: da MESMA rua e do MESMO lado, os mais perto (nenhum prédio daquele lado no meio), e a ida e a volta batem */
      for (const [k, sinal, volta] of [['anterior', -1, 'proximo'], ['proximo', 1, 'anterior']]) {
        const q = v[k] && porCod[v[k]];
        const doLado = todos.filter((x) => x.rua === p.rua && x.lado === p.lado && (x.predio - p.predio) * sinal > 0).sort((x, y) => (x.predio - y.predio) * sinal);
        assert.strictEqual(v[k], doLado.length ? doLado[0].codigo : null, p.codigo + ' ' + k + ': o mais perto do mesmo lado (ou nenhum, na ponta)');
        if (q) assert.strictEqual(INV.vizinhos(ruas, q.codigo)[volta], p.codigo, p.codigo + ' → ' + q.codigo + ': a volta não traz de volta');
        else pontas++;
      }
      /* em frente: da mesma rua, do OUTRO lado, o par dele (01↔02, 03↔04…) — e de lá, em frente é ele */
      const par = p.predio % 2 ? p.predio + 1 : p.predio - 1, f = todos.find((x) => x.rua === p.rua && x.predio === par) || null;
      assert.strictEqual(v.frente, f ? f.codigo : null, p.codigo + ': em frente');
      if (f) assert.ok(f.lado !== p.lado && INV.vizinhos(ruas, f.codigo).frente === p.codigo, p.codigo + ' ↔ ' + f.codigo);
      else semFrente++;
    }
    assert.ok(pontas >= 2 * ruas.length && semFrente > 0, 'toda rua tem ponta, e tem prédio sem ninguém em frente (K, F…): ' + pontas + ' / ' + semFrente);
    assert.deepStrictEqual([INV.vizinhos(ruas, 'D-01'), INV.vizinhos(ruas, 'D-04'), INV.vizinhos(ruas, 'A-20'), INV.vizinhos(ruas, 'F-01'), INV.vizinhos(ruas, 'K-03')],
      [{ anterior: null, proximo: 'D-03', frente: 'D-02' }, { anterior: 'D-02', proximo: 'D-06', frente: 'D-03' }, { anterior: 'A-18', proximo: null, frente: null }, { anterior: null, proximo: null, frente: null }, { anterior: 'K-01', proximo: 'K-05', frente: null }]);
    for (const [r, c] of [[ruas, 'Z-99'], [ruas, ''], [null, 'A-01'], [[], 'A-01']]) assert.deepStrictEqual(INV.vizinhos(r, c), { anterior: null, proximo: null, frente: null }, 'prédio que a planta não tem / sem a planta');
    /* a planta fora de ordem não muda os vizinhos */
    { const baguncada = JSON.parse(JSON.stringify(ruas)).map((r) => Object.assign(r, { impar: r.impar.slice().reverse(), par: r.par.slice().reverse() }));
      for (const c of ['D-01', 'D-04', 'A-17', 'B-02']) assert.deepStrictEqual(INV.vizinhos(baguncada, c), INV.vizinhos(ruas, c), c + ': a ordem em que a planta chega não muda os vizinhos'); }
    /* 03/12 — AS SETAS NA DIREÇÃO DO MAPA (o dono: "estou no prédio D-20, olhando o mapa, indo pra esquerda, eu vou pro D-22.
       já se eu for pra direita eu chego no prédio D-18 … se eu estiver no J-03 … a setinha da esquerda me leve pro J-05. já a
       setinha da direita me leve pro J-01"): pelo desenho da planta da tela (o canto de cada botão), ◀ o vizinho à esquerda na
       tela (na rua em pé, o de cima) e ▶ o da direita (o de baixo) */
    { const pg = require('fs').readFileSync(path.join(raiz, 'lib/checkout/painel/planta-galpao.html'), 'utf8'), pos = {};
      for (const m of pg.matchAll(/data-predio="([^"]+)"[^>]*style="left: (\d+)px; top: (\d+)px/g)) pos[m[1]] = { x: +m[2], y: +m[3] };
      const lados = (c) => { const r = INV.ladosNaTela(INV.vizinhos(ruas, c), c, pos); return [r.esquerda, r.frente, r.direita]; };
      assert.deepStrictEqual([lados('D-20'), lados('D-22'), lados('D-02'), lados('D-01')], [['D-22', 'D-19', 'D-18'], [null, 'D-21', 'D-20'], ['D-04', 'D-01', null], ['D-03', 'D-02', null]], 'rua deitada, o número crescendo pra esquerda (a D): ◀ o número maior');
      assert.deepStrictEqual([lados('J-03'), lados('J-01'), lados('J-15'), lados('J-02')], [['J-05', 'J-04', 'J-01'], ['J-03', 'J-02', null], [null, 'J-16', 'J-13'], ['J-04', 'J-01', null]], 'rua em pé, o número crescendo pra cima (a J): ◀ o de cima');
      assert.deepStrictEqual([lados('E-01'), lados('E-03'), lados('K-03')], [[null, 'E-02', 'E-03'], ['E-01', 'E-04' in pos ? 'E-04' : null, null], ['K-01', null, 'K-05']], 'em pé, crescendo pra baixo (E, K): ◀ o de cima, que é o número menor');
      assert.deepStrictEqual([lados('G-03'), lados('H-06'), lados('L-03')], [['G-01', 'G-04', 'G-05'], ['H-04', 'H-05', 'H-08'], ['L-05', 'M-04' in pos && null, 'L-01']], 'deitada crescendo pra direita (G, H): ◀ o menor; a L cresce pra esquerda: ◀ o maior');
      /* sem o desenho (o prédio que o painel acrescentou não está nele; a tela sem a planta): a ordem dos números */
      assert.deepStrictEqual(INV.ladosNaTela({ anterior: 'D-18', proximo: 'D-22', frente: 'D-19' }, 'D-20', {}), { esquerda: 'D-18', direita: 'D-22', frente: 'D-19' });
      assert.deepStrictEqual(INV.ladosNaTela({ anterior: 'K-05', proximo: 'K-09', frente: null }, 'K-07', pos), { esquerda: 'K-05', direita: 'K-09', frente: null }, 'o prédio fora do desenho');
      assert.deepStrictEqual(INV.ladosNaTela(null, 'D-20', pos), { esquerda: null, direita: null, frente: null }); }
    /* os botões no card: sempre os TRÊS, nesta ordem (◀ · em frente · ▶); o que não existe fica apagado (sem destino); cada um
       diz pra onde vai. Quem desenha sem o lado da tela (só os vizinhos) cai na ordem dos números */
    const andar = (v) => { const h = INV.vistaPredio(P.predio('D-03'), null, { vizinhos: v }), i = h.indexOf('<div class="pp-andar"'); return i < 0 ? null : h.slice(i, h.indexOf('</div>', i) + 6); };
    const ESQ = 'Vizinho do mesmo lado, à esquerda no mapa (na rua em pé, o de cima)', DIR = 'Vizinho do mesmo lado, à direita no mapa (na rua em pé, o de baixo)';
    assert.strictEqual(andar({ esquerda: 'D-05', direita: 'D-01', frente: 'D-04' }), '<div class="pp-andar" role="group" aria-label="Andar entre os prédios">' +
      '<button type="button" data-acao="andar" data-andar="esquerda" data-predio="D-05" aria-label="' + ESQ + ': D-05"><b aria-hidden="true">◀</b><span>D-05</span></button>' +
      '<button type="button" data-acao="andar" data-andar="frente" data-predio="D-04" aria-label="Prédio em frente, do outro lado do corredor: D-04"><b aria-hidden="true">⇄</b><span>D-04 <small>em frente</small></span></button>' +
      '<button type="button" data-acao="andar" data-andar="direita" data-predio="D-01" aria-label="' + DIR + ': D-01"><span>D-01</span><b aria-hidden="true">▶</b></button></div>');
    assert.strictEqual(andar({ anterior: 'D-01', proximo: 'D-05', frente: 'D-04' }), andar({ esquerda: 'D-01', direita: 'D-05', frente: 'D-04' }), 'só os vizinhos: a ordem dos números');
    assert.strictEqual(andar({ esquerda: null, direita: null, frente: null }), '<div class="pp-andar" role="group" aria-label="Andar entre os prédios">' +
      '<button type="button" data-acao="andar" data-andar="esquerda" disabled aria-label="Não tem prédio deste lado, à esquerda no mapa"><b aria-hidden="true">◀</b><span>—</span></button>' +
      '<button type="button" data-acao="andar" data-andar="frente" disabled aria-label="Não tem prédio em frente a este"><b aria-hidden="true">⇄</b><span>— <small>em frente</small></span></button>' +
      '<button type="button" data-acao="andar" data-andar="direita" disabled aria-label="Não tem prédio deste lado, à direita no mapa"><span>—</span><b aria-hidden="true">▶</b></button></div>');
    assert.ok(andar({ esquerda: 'A"<', direita: null, frente: null }).includes('data-predio="A&quot;&lt;" aria-label="' + ESQ + ': A&quot;&lt;"><b aria-hidden="true">◀</b><span>A&quot;&lt;</span>'), 'o código vai escapado');
    assert.strictEqual(andar(undefined), null, 'sem os vizinhos (quem desenha não disse), sem os botões');
    { const h = INV.vistaPredio(P.predio('D-03'), null, { vizinhos: INV.vizinhos(ruas, 'D-03') });
      assert.ok(h.indexOf('class="cab"') < h.indexOf('class="pp-andar"') && h.indexOf('class="pp-andar"') < h.indexOf('class="pp-duas'), 'os botões de andar no alto do card: depois do nome do prédio, antes do desenho'); }
    assert.ok(HTML.includes('.pp-andar{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:10px 0 2px}') && HTML.includes('.pp-andar button{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;') && HTML.includes('.pp-andar button:disabled{opacity:.35;cursor:default}'), 'três botões do mesmo tamanho, altos pro dedo; o que não existe, apagado');

    /* a tela: o card do prédio aberto traz os vizinhos DELE; tocar anda — o card, a planta e o ☰ Mapa mudam juntos */
    const t = montar({ rotas: Object.assign({}, rotasProduto, { '/localizacao-ver': (p) => ({ ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 1 }, itens: [] }) }) }); await folga();
    const aceso = () => [t.plBotoes.filter((b) => b.attrs['aria-pressed'] === 'true').map((b) => b.dataset.predio).join(), t.celulas().filter((c) => c.attrs['aria-pressed'] === 'true').map((c) => c.dataset.predio).join()];
    const botoes = () => [...t.el('predio').innerHTML.matchAll(/data-andar="(\w+)"(?: data-predio="([^"]+)"| disabled)/g)].map((m) => m[1] + '=' + (m[2] || '—')).join(' ');
    const focoEm = (sentido) => t.el('predio').querySelector('.pp-andar [data-andar="' + sentido + '"]:not([disabled])');
    t.caixa.abrirPredio('D-01');
    assert.deepStrictEqual([vista(t)[0], botoes(), aceso()], ['D-01', 'esquerda=D-03 frente=D-02 direita=—', ['D-01', 'D-01']], 'o D-01 aberto: os vizinhos dele nos botões, na direção do mapa (o D-03 fica à esquerda dele)');
    /* uma posição aberta no D-01: andar fecha ela (é de outro prédio) */
    t.clicar({ acao: 'abrir', end: 'D-01-02-01' }, { dentroDe: t.el('detalhe') }); await folga();
    assert.strictEqual(t.el('local').hidden, false);
    t.clicar({ acao: 'andar', predio: 'D-03', andar: 'esquerda' });
    assert.deepStrictEqual([vista(t)[0], botoes(), aceso(), t.el('local').hidden], ['D-03', 'esquerda=D-05 frente=D-04 direita=D-01', ['D-03', 'D-03'], true], '◀: o D-03 no card, aceso na planta e no ☰ Mapa; a posição do D-01 fechou');
    assert.deepStrictEqual([focoEm('esquerda').focos, (focoEm('esquerda').focoOpc || {}).preventScroll, focoEm('direita').focos || 0, t.el('predio').rolou || 0], [1, true, 0, 0], 'o foco volta pro botão do MESMO sentido (sem medida do card, a tela não rola)');
    t.clicar({ acao: 'andar', predio: 'D-04', andar: 'frente' });
    assert.deepStrictEqual([vista(t)[0], botoes(), aceso(), focoEm('frente').focos], ['D-04', 'esquerda=D-06 frente=D-03 direita=D-02', ['D-04', 'D-04'], 1], 'em frente');
    t.clicar({ acao: 'andar', predio: 'D-02', andar: 'direita' });
    assert.deepStrictEqual([vista(t)[0], botoes(), aceso()], ['D-02', 'esquerda=D-04 frente=D-01 direita=—', ['D-02', 'D-02']], '▶, até a ponta');
    /* na ponta o botão daquele sentido está apagado (o querySelector de verdade não acha um "não apagado"): o foco vai pro
       primeiro botão de andar que existe */
    { const pr = t.el('predio'), qs = pr.querySelector.bind(pr);
      pr.querySelector = (sel) => (sel === '.pp-andar [data-andar="direita"]:not([disabled])' ? null : qs(sel));
      t.clicar({ acao: 'andar', predio: 'D-01', andar: 'direita' });
      assert.deepStrictEqual([vista(t)[0], botoes(), qs('.pp-andar button:not([disabled])').focos], ['D-01', 'esquerda=D-03 frente=D-02 direita=—', 1], 'sem botão naquele sentido: o foco no primeiro que existe');
      pr.querySelector = qs; }
    /* prédio que a planta não tem (botão forjado): nada muda */
    t.clicar({ acao: 'andar', predio: 'Z-99', andar: 'esquerda' });
    assert.deepStrictEqual([vista(t)[0], aceso()], ['D-01', ['D-01', 'D-01']], 'prédio que não existe: fica onde está');
    /* 03/12 — andando, a tela desce até o card do prédio novo aparecer INTEIRO (o dono: "se eu clico pra ir pro J-11, que é um
       prédio maior, faz a tela descer e mostrar todo prédio do J-11 … pra eu não ter q ficar fazendo scroll down"): cabe na
       janela → a beirada de baixo; não cabe (ou o começo ficou em cima) → o começo; já inteiro → não rola. E não segura mais a
       altura do card de antes */
    const det = t.el('detalhe'), card = t.el('predio'), jan = t.janela;
    const andarCom = (r, alt) => { card.getBoundingClientRect = () => r; jan.innerHeight = alt; const a = card.rolou || 0; t.clicar({ acao: 'andar', predio: 'D-03', andar: 'esquerda' }); return [(card.rolou || 0) - a, (card.rolou || 0) > a ? JSON.stringify(card.rolouOpc) : null]; };   /* (o objeto vem do contexto da página: comparo o texto) */
    t.caixa.abrirPredio('D-01');
    assert.deepStrictEqual(andarCom({ top: 300, height: 700 }, 800), [1, '{"block":"end","behavior":"smooth"}'], 'o card novo passa da janela embaixo: a tela desce até a beirada de baixo');
    t.caixa.abrirPredio('D-01');
    assert.deepStrictEqual(andarCom({ top: 100, height: 600 }, 800), [0, null], 'já inteiro na tela: não rola');
    t.caixa.abrirPredio('D-01');
    assert.deepStrictEqual(andarCom({ top: 200, height: 900 }, 800), [1, '{"block":"start","behavior":"smooth"}'], 'maior que a janela: o começo do card');
    t.caixa.abrirPredio('D-01');
    assert.deepStrictEqual(andarCom({ top: -50, height: 400 }, 800), [1, '{"block":"start","behavior":"smooth"}'], 'o começo ficou pra cima: o começo');
    t.caixa.abrirPredio('D-01');
    assert.deepStrictEqual([andarCom({ top: 300, height: 0 }, 800), andarCom({ top: 300, height: 700 }, 0)], [[0, null], [0, null]], 'sem medida (card ou janela): não rola');
    assert.strictEqual(det.style.minHeight || '', '', 'andar não segura mais a altura do card de antes');
    /* no ☰ Mapa o card fica embaixo da fileira tocada: andando, ele vai pra baixo da fileira do prédio NOVO */
    t.clicar({ modo: 'mapa' });
    const fila1 = new El('fila-D-impar'), fila2 = new El('fila-D-par');
    t.el('mapa').ouvintes.click(toque({ predio: 'D-01' }, { fileira: fila1 }));
    assert.deepStrictEqual([det.depoisDe, vista(t)[0]], [fila1, 'D-01'], 'tocou no ☰ Mapa: o card embaixo da fileira');
    t.celulas().find((c) => c.dataset.predio === 'D-02').fileira = fila2;
    t.clicar({ acao: 'andar', predio: 'D-02', andar: 'frente' });
    assert.deepStrictEqual([det.depoisDe, vista(t)[0], aceso()], [fila2, 'D-02', ['D-02', 'D-02']], 'andou: o card foi pra baixo da fileira do D-02');
    /* fora do ☰ Mapa (o card no lugar de sempre), andar não tira ele de lá — nem pra um prédio cuja fileira se conhece (o D-02) */
    t.clicar({ modo: 'planta' });
    assert.strictEqual(det.parentNode, t.el('casaDetalhe'));
    t.clicar({ acao: 'andar', predio: 'D-01', andar: 'frente' }); t.clicar({ acao: 'andar', predio: 'D-02', andar: 'frente' });
    assert.deepStrictEqual([det.parentNode, det.depoisDe, vista(t)[0]], [t.el('casaDetalhe'), null, 'D-02']); }

  /* ═══ 01/12 (9) — o ➡️ MOVER PERGUNTA ANTES (o dono: "mesma ideia pro deletar do mover produto"): a caixa diz de onde, pra
     onde, quantas e quanto fica; levando tudo, que a origem fica sem o produto. Nos dois Mover da tela ═══ */
  { const verCod2 = (p) => ({ ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 2 }, itens: [{ sku: 'DISCO-115', nome: 'Disco <115>', qtd: 7, fila: {} }] });
    const t = montar({ perguntas: 'manual', rotas: Object.assign({}, rotasProduto, { '/localizacao-ver': verCod2 }) }); await folga();
    const movs = () => t.pedidos.filter((p) => p.caminho === '/localizacao-mover').map((p) => { const c = Object.assign({}, p.corpo); assert.ok(/^[a-z0-9]{16,}$/.test(c.envio), 'o envio: ' + c.envio); delete c.envio; return c; });   /* (05/12: o envio, conferido à parte) */
    const cx = () => [t.el('caixa').hidden, t.el('caixa').className, t.el('caixaTit').textContent, t.el('caixaSim').textContent];
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    t.el('caixa').hidden = true;   /* (como na página: a caixa nasce escondida) */
    const pedir = (para, q) => { t.clicar({ acao: 'abrirm' }, itemDe(0)); const s = subDe(t, 0); s.querySelector('.para').value = para; s.querySelector('.qm').value = q; t.clicar({ acao: 'salvarm' }, itemDe(0)); return s; };
    /* o botão 🗑️ do produto abre a caixa VERMELHA (o clique nele — o roteiro inteiro do apagar está em scripts/teste-galpao-localizacao.js) */
    t.clicar({ acao: 'tirar' }, itemDe(0));
    assert.deepStrictEqual([cx(), t.pedidos.filter((p) => p.caminho === '/localizacao-definir').length, t.el('caixaNao').focos], [[false, 'caixa perigo', '🗑️ Apagar TUDO deste produto nesta posição?', '🗑️ Sim, apagar as 7 un.'], 0, 1], 'o toque no 🗑️: a caixa de apagar, nada apagado');
    t.el('caixaNao').ouvintes.click(); t.el('caixaNao').focos = 0;
    assert.strictEqual(cx()[0], true);
    pedir('g-03-02-01', '3');
    assert.deepStrictEqual([cx(), movs(), t.el('caixaNao').focos, t.el('caixaSim').focos || 0], [[false, 'caixa atencao', '➡️ Mover este produto?', '➡️ Sim, mover 3'], [], 1, 0], 'pediu pra mover: a caixa pergunta, nada foi mandado, o foco no Cancelar');
    assert.ok(t.el('caixaTxt').innerHTML.includes('<span>Disco &lt;115&gt;<span class="ids">SKU DISCO-115</span></span></div><p>Vai tirar <b>3 un.</b> de <b>A-02-01-02</b> (ficam 4) e pôr em <b>G-03-02-01</b>.</p>') && !/SEM este produto/.test(t.el('caixaTxt').innerHTML), t.el('caixaTxt').innerHTML);
    t.el('caixaNao').ouvintes.click(); await folga();
    assert.deepStrictEqual([cx()[0], movs(), t.el('caixaTxt').innerHTML], [true, [], ''], 'Cancelar: nada movido');
    pedir('G-03-02-01', '6');
    assert.ok(/\(fica 1\) e pôr em/.test(t.el('caixaTxt').innerHTML) && !/SEM este produto/.test(t.el('caixaTxt').innerHTML), 'sobra uma: no singular');
    t.el('caixa').ouvintes.keydown({ key: 'Escape', preventDefault() {} });
    pedir('G-03-02-01', '7');
    assert.ok(/<p>Vai tirar <b>7 un\.<\/b> de <b>A-02-01-02<\/b> \(não fica nenhuma\) e pôr em <b>G-03-02-01<\/b>\.<\/p><p><b>⚠️ A-02-01-02 fica SEM este produto\.<\/b><\/p>$/.test(t.el('caixaTxt').innerHTML), 'levando TUDO, a caixa avisa: ' + t.el('caixaTxt').innerHTML);
    await t.el('caixaSim').ouvintes.click(); await folga();
    assert.deepStrictEqual([cx()[0], movs()], [true, [{ de: 'A-02-01-02', para: 'G-03-02-01', sku: 'DISCO-115', qtd: 7 }]], 'o "Sim" move o que a caixa mostrou');
    /* Enter no "Quantas" também pergunta (não move direto) */
    t.clicar({ acao: 'abrirm' }, itemDe(0)); subDe(t, 0).querySelector('.para').value = 'G-03-01-01'; subDe(t, 0).querySelector('.qm').value = '2';
    t.el('local').ouvintes.keydown({ key: 'Enter', preventDefault() {}, target: { classList: { contains: (k) => k === 'qm' }, closest: (sel) => (sel === '.item[data-i]' ? { dataset: { i: '0' } } : null) } }); await folga();
    assert.deepStrictEqual([cx()[0], movs().length], [false, 1], 'Enter no Quantas: a caixa, sem mover');
    /* a tela mudou com a caixa aberta: o "Sim" não move o que não está mais à vista */
    t.caixa.abrirPredio('A-03'); await t.el('caixaSim').ouvintes.click(); await folga();
    assert.strictEqual(movs().length, 1, 'a tela mudou com a caixa aberta: não move');
    /* o "Mover daqui" do produto: a mesma pergunta, com o produto buscado */
    t.el('fIr').value = 'LIXA-80'; await t.caixa.ir(); await folga();
    t.clicar({ acao: 'mover-prod', l: '1' });
    const sb = t.el('produto').querySelector('.lugar[data-l="1"] .sub'); sb.querySelector('.para').value = 'G-03-04-01'; sb.querySelector('.q').value = '4';
    t.clicar({ acao: 'salvar-mp', l: '1' });
    assert.deepStrictEqual([cx(), movs().length], [[false, 'caixa atencao', '➡️ Mover este produto?', '➡️ Sim, mover 4'], 1]);
    assert.ok(t.el('caixaTxt').innerHTML.includes('<span>Lixa 80<span class="ids">SKU LIXA-80</span></span></div><p>Vai tirar <b>4 un.</b> de <b>A-03-01-02</b> (não fica nenhuma) e pôr em <b>G-03-04-01</b>.</p><p><b>⚠️ A-03-01-02 fica SEM este produto.</b></p>'), t.el('caixaTxt').innerHTML);
    /* (a tela mudou com a caixa aberta — abriu um prédio —: o "Sim" não move; de volta no produto, pede de novo e vai) */
    t.caixa.abrirPredio('A-02'); await t.el('caixaSim').ouvintes.click(); await folga();
    assert.strictEqual(movs().length, 1, 'Mover daqui: a tela mudou com a caixa aberta, não move');
    t.el('fIr').value = 'LIXA-80'; await t.caixa.ir(); await folga();
    t.clicar({ acao: 'mover-prod', l: '1' });
    { const sb2 = t.el('produto').querySelector('.lugar[data-l="1"] .sub'); sb2.querySelector('.para').value = 'G-03-04-01'; sb2.querySelector('.q').value = '4'; }   /* (o produto foi redesenhado: os campos são outros) */
    t.clicar({ acao: 'salvar-mp', l: '1' });
    await t.el('caixaSim').ouvintes.click(); await folga();
    assert.deepStrictEqual(movs()[1], { de: 'A-03-01-02', para: 'G-03-04-01', sku: 'LIXA-80', qtd: 4 });
    /* e o "Para" do Mover daqui também não chama o teclado do celular */
    t.clicar({ acao: 'mover-prod', l: '0' });
    assert.deepStrictEqual([t.el('produto').querySelector('.lugar[data-l="0"] .sub').querySelector('.para').attrs.inputmode, t.el('produto').querySelector('.lugar[data-l="0"] .sub').querySelector('.q').attrs.inputmode], ['none', undefined]); }

  /* ═══ 01/12 (9) — CELULAR sem o teclado no foco que a tela põe: a busca de cima ao abrir, o bipar-produto da posição ═══ */
  { const t = montar({ rotas: { '/localizacao-ver': verCod } }); await folga();
    const fIr = t.el('fIr');
    assert.deepStrictEqual([fIr.attrs.inputmode, fIr.focos, fIr.dataset.semTeclado], ['none', 1, '1'], 'ao abrir: o foco na busca, sem chamar o teclado');
    fIr.ouvintes.pointerdown();
    assert.deepStrictEqual([fIr.attrs.inputmode, fIr.borroes || 0], ['text', 0], 'a pessoa tocou: pede o teclado');
    fIr.ouvintes.blur();
    assert.strictEqual(fIr.attrs.inputmode, 'none');
    t.caixa.document.activeElement = fIr; fIr.ouvintes.pointerdown();
    assert.deepStrictEqual([fIr.attrs.inputmode, fIr.borroes, fIr.focos], ['text', 1, 2], 'o campo já com o foco da tela: solta, pede o teclado e pega de novo');
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    assert.deepStrictEqual([t.el('fAdd').attrs.inputmode, t.el('fAdd').focos], ['none', 1], 'posição aberta: o foco no bipar o produto, sem teclado');
    /* a posição redesenha a cada lançamento: o campo não ganha um segundo par de ouvintes */
    const ouvinte = t.el('fAdd').ouvintes.pointerdown;
    t.clicar({ acao: 'abrir', end: 'A-02-01-01' }, { dentroDe: t.el('detalhe') }); await folga();
    assert.strictEqual(t.el('fAdd').ouvintes.pointerdown, ouvinte, 'o mesmo campo não é ligado duas vezes'); }

  /* ═══ 01/12 (10) — ↩️ DESFAZER E 🕘 HISTÓRICO NA TELA. O dono: "cria um botão de Desfazer, caso eles quiserem desfazer último
     lançamento" e "é legal também criar um histórico, por quem lançou, quando, hora, qual item, quantidade, o que tinha
     antes, onde, e quanto ficou daquela alteração". (O servidor: scripts/teste-galpao-desfazer.js) ═══ */
  { const lanc = (id, o) => Object.assign({ id, tipo: 'contagem', quando: '2026-12-01T13:00:00.000Z', quem: 'joao', sku: 'DISCO-115', nome: 'Disco <115>', celulas: [{ endereco: 'A-02-01-02', antes: 7, depois: 5 }] }, o);
    const BL = { ok: true, localizacao: 'x' };
    const srv = { n: 0, ultimo: null, semHist: false, hist: () => ({ ok: true, linhas: [], mais: false }),
      desfazer: () => ({ ok: true, sku: 'DISCO-115', bling: BL, lancamento: lanc('D' + (++srv.n), Object.assign({ tipo: 'desfazer' }, srv.semHist ? { sem_historico: true } : {})) }) };
    const sh = () => (srv.semHist ? { sem_historico: true } : {});
    const rotas = () => Object.assign({}, rotasProduto, { '/localizacao-ver': verCod,
      '/localizacao-definir': (p) => ({ ok: true, bling: BL, lancamento: lanc('C' + (++srv.n), Object.assign({ celulas: [{ endereco: p.corpo.codigo, antes: 7, depois: p.corpo.qtd }] }, sh())) }),
      '/localizacao-mover': (p) => ({ ok: true, de: { endereco: p.corpo.de }, para: { endereco: p.corpo.para }, bling: BL,
        lancamento: lanc('M' + (++srv.n), Object.assign({ tipo: 'mover', qtd: p.corpo.qtd, celulas: [{ endereco: p.corpo.de, antes: 7, depois: 7 - p.corpo.qtd }, { endereco: p.corpo.para, antes: 0, depois: p.corpo.qtd }] }, sh())) }),
      '/localizacao-desfazer': (p) => (p.corpo ? srv.desfazer(p) : srv.ultimo === 'fora' ? { ok: false, erro: 'fora do ar' } : { ok: true, ultimo: srv.ultimo }),
      '/localizacao-historico': (p) => srv.hist(p) });
    /* 03/12 — o ↩️ não fica mais preso no canto de todas as telas (o dono: "Esse desfazer contagem total em todas as telas nao
       ta legal. Acho q era legal ficar só um botaozinho na tela ali enquanto ta na posição. Saiu dali ja some o botão. Ou deixa
       um submenu dele pra acessar via dropdown q permita entrar e ver a última e outros lançamentos, desfazer tb"): o
       botãozinho da POSIÇÃO ABERTA, embaixo do campo do produto (`aqui`), e o quadro do "opções" com a lista (`naLista`) */
    const aqui = (t) => (t.el('desfAqui').hidden ? null : t.el('desfAqui').innerHTML);
    const botaoAqui = (frase) => '<button type="button" data-acao="desfazer-aqui" aria-label="Desfazer: ' + frase + '">↩️ Desfazer</button><span>' + frase + '</span>';
    const aviso = (t) => (t.el('desfAviso').hidden ? null : t.el('desfAviso').className + '|' + t.el('desfAviso').textContent);
    const naLista = (t) => [...t.el('desfLista').innerHTML.matchAll(/<div class="ul-item"><span>([^<]+?)(?: <small>|<\/span>)/g)].map((m) => m[1]);
    const NADA = '<p class="msg">Nenhum lançamento seu pra desfazer agora.</p>';
    const posts = (t, c) => t.pedidos.filter((p) => p.caminho === c && p.corpo).map((p) => p.corpo), gets = (t, c) => t.pedidos.filter((p) => p.caminho === c && !p.corpo).length;

    /* ao abrir a tela: pergunta ao servidor os lançamentos de QUEM ESTÁ LOGADO — sem nenhum, a lista vazia e nada na tela */
    let t = montar({ perguntas: 'manual', rotas: rotas() }); await folga();
    const Q = t.caixa.quando('2026-12-01T13:00:00.000Z');
    assert.ok(/^01\/12,? 10:00$/.test(Q), 'a hora de Brasília: ' + Q);
    assert.deepStrictEqual([gets(t, '/localizacao-desfazer'), posts(t, '/localizacao-desfazer'), t.el('desfLista').innerHTML, aqui(t), aviso(t)], [1, [], NADA, null, null]);
    /* o último pode ser de ontem, ou de outra aba: a lista já nasce com ele — e nenhum botão na tela enquanto a posição dele não
       está aberta (ele fica no "opções") */
    srv.ultimo = lanc('S1', { celulas: [{ endereco: 'A-02-01-02', antes: 3, depois: 4 }] });
    t = montar({ perguntas: 'manual', rotas: rotas() }); await folga();
    assert.deepStrictEqual([naLista(t), aqui(t)], [['✏️ Contagem Total de DISCO-115 em A-02-01-02: 3 → 4'], null]);
    /* o servidor não respondeu ao abrir: a lista vazia (o próximo lançamento traz o dele) */
    srv.ultimo = 'fora'; { const tf = montar({ perguntas: 'manual', rotas: rotas() }); await folga(); assert.deepStrictEqual([tf.el('desfLista').innerHTML, aqui(tf)], [NADA, null]); }
    srv.ultimo = null;

    /* abriu a posição desse lançamento: o botãozinho aparece embaixo do campo do produto */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    assert.strictEqual(aqui(t), botaoAqui('✏️ Contagem Total de DISCO-115 em A-02-01-02: 3 → 4'));
    /* LANÇOU (os lançamentos da tela): o botão passa a ser o lançamento que a RESPOSTA trouxe, sem perguntar de novo */
    t.el('caixa').hidden = true;   /* (como na página: a caixa nasce escondida) */
    const s0 = () => subDe(t, 0);
    s0().querySelector('.qmasterN').checked = true; s0().querySelector('.qc').value = '5'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();   /* ✏️ Contagem Total */
    assert.deepStrictEqual([aqui(t), t.el('msgAdd').textContent, gets(t, '/localizacao-desfazer')], [botaoAqui('✏️ Contagem Total de DISCO-115 em A-02-01-02: 7 → 5'), '✅ DISCO-115: 5 em A-02-01-02', 1]);
    await t.caixa.definir('DISCO-115', 3, { nome: 'Disco' }, 'msgQtd'); await folga();   /* o produto novo na posição (bipou, a quantidade, lançar) */
    assert.strictEqual(aqui(t), botaoAqui('✏️ Contagem Total de DISCO-115 em A-02-01-02: 7 → 3'));
    t.clicar({ acao: 'abrirm' }, itemDe(0)); s0().querySelector('.para').value = 'G-03-02-01'; s0().querySelector('.qm').value = '2'; t.clicar({ acao: 'salvarm' }, itemDe(0)); await t.sim(); await folga();   /* ➡️ Mover */
    assert.deepStrictEqual([aqui(t), t.el('msgAdd').textContent], [botaoAqui('➡️ Mover 2 de DISCO-115: A-02-01-02 → G-03-02-01'), '✅ 2 de DISCO-115: A-02-01-02 → G-03-02-01']);
    t.clicar({ acao: 'tirar' }, itemDe(0)); await t.sim(); await folga();   /* 🗑️ Não está aqui (deletar) */
    assert.deepStrictEqual([aqui(t), t.el('msgAdd').textContent], [botaoAqui('🗑️ DISCO-115 apagado de A-02-01-02 (tinha 7)'), '✅ DISCO-115 tirado de A-02-01-02']);
    /* (o mesmo produto lançado de novo: o lançamento velho dele não se desfaz mais — a lista fica só com o novo) */
    assert.deepStrictEqual(naLista(t), ['🗑️ DISCO-115 apagado de A-02-01-02 (tinha 7)']);
    /* a caixa de apagar diz que dá pra voltar atrás */
    t.clicar({ acao: 'tirar' }, itemDe(0));
    assert.ok(t.el('caixaTxt').innerHTML.includes('Apagou sem querer? Dá pra voltar atrás em seguida, no ↩️ Desfazer.</p>'), t.el('caixaTxt').innerHTML);
    t.el('caixaNao').ouvintes.click();

    /* O BOTÃO pergunta antes (a caixa amarela, o foco no Cancelar): qual lançamento, de quando, e o que volta */
    s0().querySelector('.qmasterN').checked = true; s0().querySelector('.qc').value = '5'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    const idC = 'C' + srv.n; t.el('caixaNao').focos = 0;
    t.clicar({ acao: 'desfazer-aqui' });
    assert.deepStrictEqual([t.el('caixa').hidden, t.el('caixa').className, t.el('caixaTit').textContent, t.el('caixaSim').textContent, t.el('caixaTxt').innerHTML, posts(t, '/localizacao-desfazer'), t.el('caixaNao').focos],
      [false, 'caixa atencao', '↩️ Desfazer o seu último lançamento?', '↩️ Sim, desfazer', '<p><b>✏️ Contagem Total de DISCO-115 em A-02-01-02: 7 → 5</b> <span class="quem">(' + Q + ')</span></p><p>Desfazendo: <b>A-02-01-02 volta a ter 7</b>.</p>', [], 1]);
    t.el('caixaNao').ouvintes.click(); await folga();
    assert.deepStrictEqual([posts(t, '/localizacao-desfazer'), aqui(t)], [[], botaoAqui('✏️ Contagem Total de DISCO-115 em A-02-01-02: 7 → 5')], 'Cancelar: nada desfeito, o botão segue');
    /* o "Sim": manda o id DAQUELE lançamento; desfez → a posição mostra de novo, com o "↩️ Desfeito" embaixo do campo (e no
       quadro), o botão sai (não tem mais o que desfazer ali) e o campo de bipar fica pronto SEM a tela pular pra ele */
    { const f0 = t.el('fAdd').focos, v0 = gets(t, '/localizacao-ver'), tu0 = gets(t, '/localizacao-tudo');
      t.clicar({ acao: 'desfazer-aqui' }); await t.sim(); await folga();
      assert.deepStrictEqual([posts(t, '/localizacao-desfazer'), aviso(t), aqui(t), t.el('msgAdd').textContent, t.el('msgAdd').className, gets(t, '/localizacao-ver') - v0, gets(t, '/localizacao-tudo') - tu0, t.el('fAdd').focos - f0, t.el('fAdd').focoOpc && t.el('fAdd').focoOpc.preventScroll, gets(t, '/localizacao-desfazer')],
        [[{ id: idC }], 'msg ok|↩️ Desfeito — A-02-01-02 volta a ter 7', null, '↩️ Desfeito — A-02-01-02 volta a ter 7', 'msg ok', 1, 1, 1, true, 2]); }   /* (Codex #1087: desfeito, a lista vem de novo do servidor — o 2º GET) */
    /* (nos outros lançamentos o foco vai pro campo do jeito de sempre — só o desfazer não puxa a tela) */
    s0().querySelector('.qmasterN').checked = true; s0().querySelector('.qc').value = '6'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.strictEqual(t.el('fAdd').focoOpc, undefined);
    assert.deepStrictEqual([aqui(t), aviso(t)], [botaoAqui('✏️ Contagem Total de DISCO-115 em A-02-01-02: 7 → 6'), null], 'o lançamento seguinte tira o aviso do quadro');
    /* desfeito o último dali, sem mais nada pra desfazer: o botão some; o toque perdido não abre a caixa nem manda nada */
    t.clicar({ acao: 'desfazer-aqui' }); await t.sim(); await folga();
    assert.strictEqual(aqui(t), null);
    { const n0 = t.pedidos.length; t.clicar({ acao: 'desfazer-aqui' }); await folga();
      assert.deepStrictEqual([t.caixaAberta(), t.pedidos.length - n0], [false, 0]); }

    /* NÃO DESFEZ (outro lançamento no produto, a aprovação do admin): diz por quê embaixo do campo (e no quadro) e confere com o
       servidor o que ainda dá pra desfazer; a posição não é recarregada */
    s0().querySelector('.qmasterN').checked = true; s0().querySelector('.qc').value = '4'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    { const idC2 = 'C' + srv.n, bom = srv.desfazer, v0 = gets(t, '/localizacao-ver'), g0 = gets(t, '/localizacao-desfazer');
      srv.desfazer = () => ({ ok: false, nada: true, erro: 'não tem lançamento seu pra desfazer' });
      srv.ultimo = lanc('S9', { sku: 'LIXA-80', celulas: [{ endereco: 'A-03-01-02', antes: 4, depois: 0 }] });
      t.clicar({ acao: 'desfazer-aqui' }); await t.sim(); await folga();
      const NAO = '⚠️ Não desfez: não tem lançamento seu pra desfazer';
      assert.deepStrictEqual([posts(t, '/localizacao-desfazer').slice(-1), aviso(t), naLista(t), aqui(t), gets(t, '/localizacao-desfazer') - g0, gets(t, '/localizacao-ver') - v0, t.el('msgAdd').textContent, t.el('msgAdd').className],
        [[{ id: idC2 }], 'msg erro|' + NAO, ['🗑️ LIXA-80 apagado de A-03-01-02 (tinha 4)'], null, 1, 0, NAO, 'msg erro']);
      /* e se nem a conferência respondeu: o aviso fica e a lista sai (pelo quadro: o da lista é de outra posição) */
      srv.ultimo = 'fora';
      t.clicar({ acao: 'desfazer-um', i: '0' }); await t.sim(); await folga();
      assert.deepStrictEqual([posts(t, '/localizacao-desfazer').slice(-1), aviso(t), t.el('desfLista').innerHTML], [[{ id: 'S9' }], 'msg erro|' + NAO, NADA]);
      srv.desfazer = bom; srv.ultimo = null; }

    /* o lançamento VALEU mas a linha do histórico não gravou: o "✅" avisa; no desfazer também */
    srv.semHist = true;
    s0().querySelector('.qmasterN').checked = true; s0().querySelector('.qc').value = '2'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    assert.strictEqual(t.el('msgAdd').textContent, '✅ DISCO-115: 2 em A-02-01-02 · ⚠️ gravou, mas o 🕘 Histórico não registrou este lançamento');
    t.clicar({ acao: 'desfazer-aqui' }); await t.sim(); await folga();
    assert.deepStrictEqual([aviso(t), t.el('msgAdd').textContent], ['msg ok|↩️ Desfeito — A-02-01-02 volta a ter 7 · ⚠️ desfez, mas o 🕘 Histórico não registrou', '↩️ Desfeito — A-02-01-02 volta a ter 7 · ⚠️ desfez, mas o 🕘 Histórico não registrou']);
    srv.semHist = false;

    /* o "Mover daqui" do PRODUTO buscado também traz o lançamento (no produto não tem botão na tela: o ↩️ fica no "opções");
       desfazer pelo quadro com o produto na tela busca ele de novo */
    t.el('fIr').value = 'LIXA-80'; await t.caixa.ir(); await folga();
    t.clicar({ acao: 'mover-prod', l: '1' });
    { const sb = t.el('produto').querySelector('.lugar[data-l="1"] .sub'); sb.querySelector('.para').value = 'G-03-04-01'; sb.querySelector('.q').value = '4'; }
    t.clicar({ acao: 'salvar-mp', l: '1' }); await t.sim(); await folga();
    assert.deepStrictEqual([naLista(t)[0], aqui(t)], ['➡️ Mover 4 de DISCO-115: A-03-01-02 → G-03-04-01', null]);
    { const b0 = gets(t, '/buscar-produto'), v0 = gets(t, '/localizacao-ver');
      t.clicar({ acao: 'desfazer-um', i: '0' }); await t.sim(); await folga();
      assert.deepStrictEqual([gets(t, '/buscar-produto') - b0, gets(t, '/localizacao-ver') - v0, t.el('msgIr').textContent, t.el('msgIr').className, aviso(t)],
        [1, 0, '↩️ Desfeito — A-03-01-02 volta a ter 7 · G-03-04-01 volta a ter 0', 'msg ok', 'msg ok|↩️ Desfeito — A-03-01-02 volta a ter 7 · G-03-04-01 volta a ter 0']); }
    /* sem posição nem produto na tela (o último veio do servidor ao abrir): desfaz pelo quadro, diz em cima e atualiza o inventário */
    srv.ultimo = lanc('S2');
    { const tv = montar({ perguntas: 'manual', rotas: rotas() }); await folga(); srv.ultimo = null;
      const tu0 = gets(tv, '/localizacao-tudo');
      tv.clicar({ acao: 'desfazer-um', i: '0' }); await tv.sim(); await folga();
      assert.deepStrictEqual([posts(tv, '/localizacao-desfazer'), tv.el('msgIr').textContent, gets(tv, '/localizacao-tudo') - tu0, gets(tv, '/localizacao-ver'), aviso(tv)], [[{ id: 'S2' }], '↩️ Desfeito — A-02-01-02 volta a ter 7', 1, 0, 'msg ok|↩️ Desfeito — A-02-01-02 volta a ter 7']); }

    /* ── 🕘 HISTÓRICO: a aba busca no servidor (100 por vez, o mais novo em cima) e desenha as linhas ── */
    const H1 = lanc('H1'), H2 = lanc('H2', { tipo: 'mover', qtd: 2, celulas: [{ endereco: 'A-02-01-02', antes: 7, depois: 5 }, { endereco: 'G-03-02-01', antes: 0, depois: 2 }] }), H3 = lanc('H3', { quem: 'ana' }), H4 = lanc('H4', { quem: 'bia' });
    const urls = (x) => x.pedidos.filter((p) => p.caminho === '/localizacao-historico').map((p) => p.url.replace(/^\/[a-z-]+\/localizacao-historico/, ''));
    const hist = (x) => [x.el('hist').innerHTML, x.el('resumoHist').textContent, x.el('resumoHist').className, x.el('btHistMais').hidden];
    const desenho = (l) => INV.historicoHtml(l, { quando: t.caixa.quando });
    t = montar({ perguntas: 'manual', rotas: rotas() }); await folga();
    assert.deepStrictEqual(urls(t), [], 'fora da aba, o histórico não é pedido');
    srv.hist = () => ({ ok: true, linhas: [H2, H1], mais: true });
    t.clicar({ modo: 'historico' }); await folga();
    assert.deepStrictEqual([urls(t), t.paineis.filter((p) => !p.hidden).map((p) => p.dataset.painel), t.modos.filter((b) => b.attrs['aria-selected'] === 'true').map((b) => b.dataset.modo), t.guardado.localizacao_modo],
      [['?limite=100&pular=0'], ['historico'], ['historico'], undefined]);
    assert.deepStrictEqual(hist(t), [desenho([H2, H1]), '2 lançamentos — os mais novos; tem mais antigos', 'msg', false]);
    assert.ok(t.el('hist').innerHTML.includes('<span class="hi-tipo">➡️ Mover 2 un.</span><span class="hi-quando">' + Q + '</span><span class="hi-quem">por joao</span>') && /Disco &lt;115&gt; <span class="ids"><span class="id">SKU DISCO-115<\/span>( <span class="id">· EAN \d+<\/span>)?<\/span>/.test(t.el('hist').innerHTML), 'a data na hora de Brasília, o nome escapado');
    /* "Carregar mais antigos": pede a partir de onde parou e ACRESCENTA */
    srv.hist = () => ({ ok: true, linhas: [H3], mais: false });
    await t.el('btHistMais').ouvintes.click(); await folga();
    assert.deepStrictEqual([urls(t).slice(-1), hist(t)], [['?limite=100&pular=2'], [desenho([H2, H1, H3]), '3 lançamentos', 'msg', true]]);
    /* o filtro (o botão e o Enter): quem procura é o servidor, do zero */
    srv.hist = () => ({ ok: true, linhas: [H4], mais: false });
    t.el('fHist').value = '  disco joão '; await t.el('btHist').ouvintes.click(); await folga();
    assert.deepStrictEqual([urls(t).slice(-1), hist(t)], [['?limite=100&pular=0&q=disco%20jo%C3%A3o'], [desenho([H4]), '1 lançamento', 'msg', true]]);
    srv.hist = () => ({ ok: true, linhas: [], mais: false });
    t.el('fHist').ouvintes.keydown({ key: 'a' }); await folga();
    assert.strictEqual(urls(t).length, 3, 'só o Enter filtra');
    t.el('fHist').value = 'zzz'; t.el('fHist').ouvintes.keydown({ key: 'Enter' }); await folga();
    assert.deepStrictEqual([urls(t).slice(-1), hist(t)], [['?limite=100&pular=0&q=zzz'], ['', 'Nenhum lançamento com "zzz".', 'msg', true]]);
    t.el('fHist').value = ''; await t.el('btHist').ouvintes.click(); await folga();
    assert.deepStrictEqual(hist(t), ['', 'Nenhum lançamento ainda.', 'msg', true]);
    /* o servidor não leu: a tela diz (não mostra "nenhum lançamento"). Nas MAIS ANTIGAS, o que já está na tela continua
       valendo e o botão fica pra tentar de novo; numa busca DO COMEÇO, o que estava na tela era de outra busca — sai */
    srv.hist = () => ({ ok: true, linhas: [H1], mais: true }); await t.el('btHist').ouvintes.click(); await folga();
    srv.hist = () => ({ ok: false, erro: 'não consegui ler o histórico do galpão' }); await t.el('btHistMais').ouvintes.click(); await folga();
    assert.deepStrictEqual(hist(t), [desenho([H1]), '⚠️ não consegui ler o histórico do galpão', 'msg erro', false]);
    srv.hist = () => ({ ok: true, linhas: [H3], mais: false }); await t.el('btHistMais').ouvintes.click(); await folga();
    assert.deepStrictEqual([urls(t).slice(-1), hist(t)], [['?limite=100&pular=1'], [desenho([H1, H3]), '2 lançamentos', 'msg', true]], 'tentou de novo e veio: acrescenta de onde parou');
    srv.hist = () => ({ ok: false, erro: 'não consegui ler o histórico do galpão' }); t.el('fHist').value = 'lixa'; await t.el('btHist').ouvintes.click(); await folga();
    assert.deepStrictEqual(hist(t), ['', '⚠️ não consegui ler o histórico do galpão', 'msg erro', true], 'filtro novo que não veio: as linhas do filtro velho saem');
    /* Codex #1059 — o filtro que VALE fica guardado: digitar no campo sem filtrar não muda o "Carregar mais antigos" (senão
       pedia as linhas de outro filtro a partir de onde o primeiro parou, misturando as duas e pulando as primeiras) nem o
       recarregar depois de um lançamento */
    srv.hist = () => ({ ok: true, linhas: [H2, H1], mais: true });
    t.el('fHist').value = 'disco'; await t.el('btHist').ouvintes.click(); await folga();
    t.el('fHist').value = 'outro sku';   /* (digitou, não filtrou) */
    srv.hist = () => ({ ok: true, linhas: [H3], mais: false }); await t.el('btHistMais').ouvintes.click(); await folga();
    assert.deepStrictEqual([urls(t).slice(-1), hist(t)], [['?limite=100&pular=2&q=disco'], [desenho([H2, H1, H3]), '3 lançamentos', 'msg', true]]);
    /* do começo, o "Carregar mais antigos" da lista velha some na hora (não dá pra pedir mais da lista que está saindo) */
    { let segura = true; const tb = montar({ perguntas: 'manual', rotas: rotas(), segurar: (p) => p.caminho === '/localizacao-historico' && segura }); await folga();
      srv.hist = () => ({ ok: true, linhas: [H2, H1], mais: true }); segura = false;
      tb.clicar({ modo: 'historico' }); await folga();
      assert.strictEqual(tb.el('btHistMais').hidden, false);
      segura = true; tb.el('fHist').value = 'pm1'; tb.el('btHist').ouvintes.click(); await folga();
      assert.deepStrictEqual([tb.el('btHistMais').hidden, tb.el('resumoHist').textContent], [true, 'carregando…']);
      segura = false; tb.pedidos.filter((p) => p.soltar).forEach((p) => p.soltar()); await folga(); }
    t.el('fHist').value = '';
    srv.hist = () => ({ ok: true, linhas: [], mais: false }); await t.el('btHist').ouvintes.click(); await folga();
    /* lançou (ou desfez) com o histórico ABERTO: ele busca de novo, do zero — a linha nova aparece em cima */
    srv.hist = () => ({ ok: true, linhas: [H2, H1], mais: false });
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    { const n0 = urls(t).length;
      subDe(t, 0).querySelector('.qmasterN').checked = true; subDe(t, 0).querySelector('.qc').value = '5'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
      assert.deepStrictEqual([urls(t).slice(n0), hist(t)[1]], [['?limite=100&pular=0'], '2 lançamentos']);
      t.clicar({ acao: 'desfazer-aqui' }); await t.sim(); await folga();
      assert.deepStrictEqual(urls(t).slice(n0), ['?limite=100&pular=0', '?limite=100&pular=0'], 'o desfazer também');
      /* noutra aba, lançar não pede o histórico */
      t.clicar({ modo: 'bipar' }); await folga();
      subDe(t, 0).querySelector('.qmasterN').checked = true; subDe(t, 0).querySelector('.qc').value = '5'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
      assert.strictEqual(urls(t).length, n0 + 2); }
    /* (o recarregar depois de um lançamento usa o filtro que vale, não o que está digitado e não foi aplicado) */
    { t.el('fHist').value = 'pm1'; await t.el('btHist').ouvintes.click(); await folga(); t.el('fHist').value = 'digitado';
      t.clicar({ modo: 'historico' }); await folga(); t.el('fHist').value = 'digitado de novo';
      const n0 = urls(t).length; subDe(t, 0).querySelector('.qmasterN').checked = true; subDe(t, 0).querySelector('.qc').value = '6'; t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
      assert.deepStrictEqual(urls(t).slice(n0), ['?limite=100&pular=0&q=digitado'], 'lançou: recarrega com o filtro que vale (o da aba aberta), não o que está digitado');
      t.el('fHist').value = ''; await t.el('btHist').ouvintes.click(); await folga(); }
    /* a resposta ATRASADA de um filtro anterior não troca o que o filtro novo já mostrou */
    { let segura = true;
      const ta = montar({ perguntas: 'manual', rotas: rotas(), segurar: (p) => p.caminho === '/localizacao-historico' && segura }); await folga();
      srv.hist = (p) => (/q=velho/.test(p.url) ? { ok: true, linhas: [H3], mais: true } : { ok: true, linhas: [H4], mais: false });
      ta.el('fHist').value = 'velho'; ta.clicar({ modo: 'historico' }); await folga();
      const presa = ta.pedidos.find((p) => p.caminho === '/localizacao-historico');
      assert.deepStrictEqual([typeof presa.soltar, ta.el('resumoHist').textContent], ['function', 'carregando…']);
      segura = false; ta.el('fHist').value = 'novo'; await ta.el('btHist').ouvintes.click(); await folga();
      assert.deepStrictEqual(hist(ta), [INV.historicoHtml([H4], { quando: ta.caixa.quando }), '1 lançamento', 'msg', true]);
      presa.soltar(); await folga();
      assert.deepStrictEqual(hist(ta), [INV.historicoHtml([H4], { quando: ta.caixa.quando }), '1 lançamento', 'msg', true], 'a resposta velha chegou depois: fica o filtro novo'); }
    /* Codex #1059 — a pergunta do abrir a tela ("qual o último lançamento seu?") que chega DEPOIS de um lançamento não troca
       a barra: o lançamento já pôs nela o que vale (vazio: o botão sumiria; um lançamento velho: desfazer o errado) */
    for (const velho of [null, lanc('VELHO', { celulas: [{ endereco: 'A-02-01-02', antes: 1, depois: 2 }] })]) {
      let segura = true; srv.ultimo = velho;
      const tr = montar({ perguntas: 'manual', rotas: rotas(), segurar: (p) => p.caminho === '/localizacao-desfazer' && !p.corpo && segura }); await folga();
      const presa = tr.pedidos.find((p) => p.caminho === '/localizacao-desfazer' && !p.corpo);
      assert.ok(presa && presa.soltar, 'a pergunta do abrir a tela está no ar');
      tr.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: tr.el('detalhe') }); await folga();
      subDe(tr, 0).querySelector('.qmasterN').checked = true; subDe(tr, 0).querySelector('.qc').value = '4'; tr.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
      const agora = [naLista(tr), aqui(tr)];
      assert.deepStrictEqual(agora, [['✏️ Contagem Total de DISCO-115 em A-02-01-02: 7 → 4'], botaoAqui('✏️ Contagem Total de DISCO-115 em A-02-01-02: 7 → 4')]);
      segura = false; presa.soltar(); await folga();
      assert.deepStrictEqual([naLista(tr), aqui(tr)], agora, 'a resposta velha (' + (velho ? 'outro lançamento' : 'nenhum') + ') chegou depois: fica o lançamento novo');
    }
    srv.ultimo = null;
    /* (e sem lançamento no meio, a resposta do abrir a tela vale normalmente) */
    { let segura = true; srv.ultimo = lanc('S7');
      const tr = montar({ perguntas: 'manual', rotas: rotas(), segurar: (p) => p.caminho === '/localizacao-desfazer' && !p.corpo && segura }); await folga();
      assert.strictEqual(tr.el('desfLista').innerHTML, '', '(a resposta ainda não chegou: nada na lista)');
      segura = false; tr.pedidos.find((p) => p.soltar).soltar(); await folga();
      assert.deepStrictEqual(naLista(tr), ['✏️ Contagem Total de DISCO-115 em A-02-01-02: 7 → 5']); srv.ultimo = null; }
    /* o endereço ?aba=historico abre nela — já buscando (03/12: a aba guardada de antes não abre mais: a tela abre no Mapa) */
    { const tl = montar({ rotas: rotas(), guardado: { localizacao_modo: 'historico' } }); await folga();
      assert.deepStrictEqual([urls(tl), tl.paineis.filter((p) => !p.hidden).map((p) => p.dataset.painel)], [[], ['planta']]);
      const tb = montar({ rotas: rotas(), busca: '?aba=historico', guardado: { localizacao_modo: 'planta' } }); await folga();
      assert.deepStrictEqual([urls(tb), tb.paineis.filter((p) => !p.hidden).map((p) => p.dataset.painel)], [['?limite=100&pular=0'], ['historico']]); }
    /* 02/12 — A LISTA DO ↩️ DESFAZER (o dono: "e se deletar mais de 1 item, tinha q pensar como mostrar, se abre uma
       listinha e a pessoa escolhe qual desfazer"): o servidor dá a lista; o ▴ +N abre ela em cima da barra, cada um com o
       ↩️ dele; escolher um pergunta antes e desfaz AQUELE (o id e a dona dele); desfeito, sai da lista e os outros ficam */
    { const A = lanc('X3', { sku: 'PM1', celulas: [{ endereco: 'D-01-04-01', antes: 1, depois: 0 }] }),
        B = lanc('X2', { sku: 'GLOBO', quando: '2026-12-01T12:59:00.000Z', celulas: [{ endereco: 'D-03-04-01', antes: 2, depois: 0 }] }),
        C = lanc('X1', { sku: 'LIXA', quando: '2026-12-01T12:58:00.000Z', empresa: 'good', empresa_nome: 'GOOD', celulas: [{ endereco: 'A-02-01-02', antes: 5, depois: 0 }] });
      /* o servidor: a lista que ele dá (as 10 mais novas das duas empresas) e, de fora dela, as mais velhas — desfeito um, a
         próxima de fora entra (Codex #1087) */
      const D = lanc('X0', { sku: 'DISCO', quando: '2026-12-01T12:57:00.000Z', celulas: [{ endereco: 'G-03-02-01', antes: 3, depois: 0 }] });
      const resp = { ultimo: A, lista: [A, B, C], fora: [D], recusa: null, semResposta: false };
      const rl = Object.assign(rotas(), { '/localizacao-desfazer': (p) => {
        if (!p.corpo) return resp.semResposta ? { ok: false, erro: 'fora do ar' } : { ok: true, ultimo: resp.ultimo, lista: resp.lista };
        if (resp.recusa) return { ok: false, mudou: true, erro: resp.recusa };
        resp.lista = resp.lista.filter((x) => x.id !== p.corpo.id).concat(resp.fora.splice(0, 1)); resp.ultimo = resp.lista[0] || null;
        return { ok: true, sku: 'GLOBO', bling: BL, lancamento: lanc('D' + (++srv.n), { tipo: 'desfazer' }) }; } });
      const tl = montar({ perguntas: 'manual', rotas: rl }); tl.el('caixa').hidden = true; await folga();
      const Q2 = tl.caixa.quando(B.quando), Q3 = tl.caixa.quando(C.quando);
      assert.deepStrictEqual([naLista(tl), !!tl.el('painelDesfazer').open], [['🗑️ PM1 apagado de D-01-04-01 (tinha 1)', '🗑️ GLOBO apagado de D-03-04-01 (tinha 2)', INV.fraseLancamento(C)], false], 'a lista já vem ao abrir a tela; o quadro fechado');
      /* o "opções › ↩️ Desfazer lançamento" abre o quadro — e pergunta de novo ao servidor (a lista de agora) */
      { const g0 = gets(tl, '/localizacao-desfazer'); tl.clicar({ acao: 'painel-desfazer' }); await folga();
        assert.deepStrictEqual([tl.el('painelDesfazer').open, gets(tl, '/localizacao-desfazer') - g0], [true, 1], 'o quadro abre com a lista de agora'); }
      assert.strictEqual(tl.el('desfLista').innerHTML, '<div class="ul-tit">Seus lançamentos que ainda dá pra desfazer — o mais novo em cima</div>' +
        '<div class="ul-item"><span>🗑️ PM1 apagado de D-01-04-01 (tinha 1) <small>· ' + Q + '</small></span><button type="button" data-acao="desfazer-um" data-i="0">↩️ Desfazer</button></div>' +
        '<div class="ul-item"><span>🗑️ GLOBO apagado de D-03-04-01 (tinha 2) <small>· ' + Q2 + '</small></span><button type="button" data-acao="desfazer-um" data-i="1">↩️ Desfazer</button></div>' +
        '<div class="ul-item"><span>' + INV.fraseLancamento(C) + ' <small>· ' + Q3 + '</small></span><button type="button" data-acao="desfazer-um" data-i="2">↩️ Desfazer</button></div>');
      /* escolheu o do MEIO: a caixa pergunta por ele (não "o seu último"); Cancelar não manda nada */
      tl.clicar({ acao: 'desfazer-um', i: '1' });
      assert.deepStrictEqual([tl.el('caixa').hidden, tl.el('caixaTit').textContent, /GLOBO apagado de D-03-04-01/.test(tl.el('caixaTxt').innerHTML), posts(tl, '/localizacao-desfazer')], [false, '↩️ Desfazer este lançamento?', true, []]);
      tl.el('caixaNao').ouvintes.click(); await folga();
      assert.deepStrictEqual(posts(tl, '/localizacao-desfazer'), []);
      /* o Sim: desfaz AQUELE (o id e — do da GOOD — a dona); ele sai da lista; e a lista vem de novo do servidor, com o aviso do
         desfeito — o DISCO, que estava de fora das 10, entra (Codex #1087) */
      { const g0 = gets(tl, '/localizacao-desfazer');
        tl.clicar({ acao: 'desfazer-um', i: '1' }); await tl.sim(); await folga();
        assert.deepStrictEqual([posts(tl, '/localizacao-desfazer'), aviso(tl), naLista(tl), gets(tl, '/localizacao-desfazer') - g0],
          [[{ id: 'X2' }], 'msg ok|↩️ Desfeito — D-03-04-01 volta a ter 2', ['🗑️ PM1 apagado de D-01-04-01 (tinha 1)', INV.fraseLancamento(C), '🗑️ DISCO apagado de G-03-02-01 (tinha 3)'], 1]); }
      tl.clicar({ acao: 'desfazer-um', i: '1' }); await tl.sim(); await folga();
      assert.deepStrictEqual([posts(tl, '/localizacao-desfazer').slice(-1), naLista(tl).length], [[{ id: 'X1', empresa: 'good' }], 2], 'o da GOOD vai com a dona');
      /* desfez e a conferência não respondeu: a lista fica com o que sobrou (não some) */
      resp.semResposta = true;
      tl.clicar({ acao: 'desfazer-um', i: '1' }); await tl.sim(); await folga();
      assert.deepStrictEqual([posts(tl, '/localizacao-desfazer').slice(-1), naLista(tl), aviso(tl)],
        [[{ id: 'X0' }], ['🗑️ PM1 apagado de D-01-04-01 (tinha 1)'], 'msg ok|↩️ Desfeito — G-03-02-01 volta a ter 3'], 'sobrou um');
      /* fechou e abriu de novo o quadro, ainda sem resposta do servidor: a lista que a tela tem, sem o aviso de antes */
      tl.clicar({ acao: 'painel-desfazer' }); tl.clicar({ acao: 'painel-desfazer' }); await folga();
      assert.deepStrictEqual([tl.el('painelDesfazer').open, aviso(tl), naLista(tl)], [true, null, ['🗑️ PM1 apagado de D-01-04-01 (tinha 1)']], 'reaberto: sem o aviso velho');
      resp.semResposta = false;
      /* lançou aqui: o novo entra em cima, e o que era do MESMO produto sai da lista (aquele não se desfaz mais) */
      tl.caixa.mostrarUltimo(lanc('N1', { sku: 'GLOBO', celulas: [{ endereco: 'D-03-04-01', antes: 2, depois: 3 }] }));
      assert.strictEqual(naLista(tl).length, 2);
      tl.caixa.mostrarUltimo(lanc('N2', { sku: 'pm1', celulas: [{ endereco: 'D-01-04-01', antes: 0, depois: 4 }] }));
      assert.deepStrictEqual(naLista(tl), ['✏️ Contagem Total de pm1 em D-01-04-01: 0 → 4', '✏️ Contagem Total de GLOBO em D-03-04-01: 2 → 3'], 'o PM1 lançado de novo: o apagado dele saiu (o mesmo produto, sem diferença de maiúsculas)');
      /* o toque de novo no "opções" fecha o quadro; o servidor recusa um da lista (outro lançou no produto): diz por quê e a
         lista vem de novo dele */
      tl.clicar({ acao: 'painel-desfazer' });
      assert.strictEqual(tl.el('painelDesfazer').open, false);
      resp.ultimo = A; resp.lista = [A]; resp.recusa = 'esse lançamento já não dá pra desfazer';
      tl.caixa.mostrarUltimo(A, null, null, [A, B]); tl.clicar({ acao: 'desfazer-um', i: '1' }); await tl.sim(); await folga();
      assert.deepStrictEqual([aviso(tl), naLista(tl), tl.el('msgIr').textContent], ['msg erro|⚠️ Não desfez: esse lançamento já não dá pra desfazer', ['🗑️ PM1 apagado de D-01-04-01 (tinha 1)'], '⚠️ Não desfez: esse lançamento já não dá pra desfazer'], 'a lista do servidor (só o A); o aviso também em cima (sem posição aberta)'); }
    /* a página: a aba e o painel do histórico com o filtro; o quadro ↩️ Desfazer lançamento (como o das 📖 Instruções: fechado,
       por cima da tela) e o botão dele no "opções" — nada mais preso no canto da tela */
    assert.ok(HTML.includes('<button type="button" role="tab" data-modo="historico" aria-selected="false"><i aria-hidden="true">🕘</i> Histórico</button>\n  </div>') && HTML.includes('<div class="carta" data-painel="historico" hidden>\n    <div class="linha"><input id="fHist" class="grande" placeholder="Filtrar: produto, SKU, posição ou quem lançou" autocomplete="off"><button type="button" id="btHist">Filtrar</button></div>'), 'a aba e o filtro');
    assert.ok(HTML.includes('<details class="carta dica instr" id="painelDesfazer">\n    <summary><span>↩️ Desfazer lançamento</span><small>toque pra fechar</small><b aria-hidden="true">✕</b></summary>\n    <div class="instr-corpo">\n      <p id="desfAviso" class="msg" role="status" hidden></p>\n      <div id="desfLista"></div>\n      <p class="desf-rodape">Tudo fica registrado no 🕘 Histórico: quem lançou, quem desfez e quando.</p>\n    </div>\n  </details>'), 'o quadro, fechado ao abrir a tela');
    assert.ok(!HTML.includes('id="ultimo"') && !/\.ultimo\{position:fixed/.test(HTML) && !HTML.includes('body:has(#ultimo'), 'o botão preso no canto da tela saiu');
    { const ATL = require('../lib/checkout/painel/atalhos-galpao'), marcaG = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
      assert.strictEqual(ATL.BOTAO_DESFAZER, '<button type="button" data-acao="painel-desfazer" aria-controls="painelDesfazer" aria-expanded="false">↩️ Desfazer lançamento</button>');
      assert.ok(HTML.split('<em>Esta tela</em>' + ATL.BOTAO_DESFAZER + '<button type="button" class="m-estreito" data-acao="instrucoes"').length === 2 && HTML.split(ATL.BOTAO_DESFAZER + ATL.BOTAO_INSTRUCOES).length === 2, '(22/12, o menu em grupos) no notebook dentro do "Mais ▾" (Esta tela); na lista do celular, logo antes das Instruções');
      assert.ok(!require('../lib/checkout/painel/enderecos').renderizar(marcaG).includes('painel-desfazer'), 'só no Mapeamento (os Endereços não lançam)'); }
    /* o botãozinho da posição: embaixo do "✅ …" do campo do produto, discreto */
    assert.ok(HTML.includes('  .desf-aqui{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:12.5px;color:var(--calmo)}\n  .desf-aqui button{flex:none;padding:4px 10px;font-size:13px;border-color:var(--girassol);color:var(--girassol);background:transparent}\n'), 'o botãozinho');
    /* o quadro e as 📖 Instruções no mesmo lugar: abrir um fecha o outro; o Esc fecha os dois */
    { const tq = montar({ rotas: rotas() }); await folga();
      tq.clicar({ acao: 'instrucoes' }); assert.strictEqual(tq.el('instrucoes').open, true);
      tq.clicar({ acao: 'painel-desfazer' }); await folga();
      assert.deepStrictEqual([tq.el('painelDesfazer').open, tq.el('instrucoes').open], [true, false], 'abriu o desfazer: as instruções fecham');
      tq.clicar({ acao: 'instrucoes' });
      assert.deepStrictEqual([tq.el('painelDesfazer').open, tq.el('instrucoes').open], [false, true], 'abriu as instruções: o desfazer fecha');
      tq.clicar({ acao: 'painel-desfazer' }); await folga();
      tq.ouvDoc.keydown({ key: 'Escape' });
      assert.deepStrictEqual([tq.el('painelDesfazer').open, tq.el('instrucoes').open], [false, false], 'o Esc fecha');
      /* no celular, o toque no item do "opções" fecha a lista de opções (o quadro fica à vista) */
      const menu = { open: true }; tq.clicar({ acao: 'painel-desfazer' }, { closest: (sel) => (sel === 'details.atalhos-cel' ? menu : null) }); await folga();
      assert.deepStrictEqual([tq.el('painelDesfazer').open, menu.open], [true, false]); }
    assert.deepStrictEqual([INV.rotuloDesfazer({ tipo: 'contagem', celulas: [{ antes: 4, depois: 0 }] }), INV.rotuloDesfazer({ tipo: 'contagem', celulas: [{ antes: 4, depois: 2 }] }), INV.rotuloDesfazer({ tipo: 'mover', celulas: [{}, {}] })],
      ['↩️ Desfazer\nExclusão de Estoque', '↩️ Desfazer\nContagem Total', '↩️ Desfazer\nMovimentação']);
    /* 02/12 — A VIZINHA NO GALPÃO NA TELA (o servidor: scripts/teste-galpao-vizinha.js). A posição tem o MESMO SKU das duas
       empresas: o da Girassol (sem carimbo) e o da GOOD. Cada pedido leva a dona do produto DAQUELA linha — e só ela */
    { const GOODC = { empresa: 'good', empresa_nome: 'GOOD' };
      const itV = () => [{ sku: 'DISCO-115', nome: 'Disco', qtd: 7, fila: {}, contado_em: '2026-12-03T03:24:00.000Z', contado_por: 'Diego' }, Object.assign({ sku: 'DISCO-115', nome: 'Disco da GOOD', qtd: 4, fila: {} }, GOODC)];
      const carimbo = (p) => (p.corpo.empresa ? GOODC : {});
      const rv = Object.assign({}, rotas(), {
        '/localizacao-ver': (p) => ({ ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 2 }, itens: itV(), vizinha: srv.vizErro ? { id: 'good', nome: 'GOOD', erro: srv.vizErro } : { id: 'good', nome: 'GOOD' } }),
        '/localizacao-definir': (p) => Object.assign({ ok: true, bling: srv.blingRuim ? { ok: false, erro: 'caiu' } : BL, lancamento: Object.assign(lanc('V' + (++srv.n), { celulas: [{ endereco: p.corpo.codigo, antes: 4, depois: p.corpo.qtd }] }), carimbo(p)) }, carimbo(p)),
        '/localizacao-mover': (p) => { if (srv.moverCai) { srv.moverCai = 0; throw new Error('Failed to fetch'); } return Object.assign({ ok: true, de: { endereco: p.corpo.de }, para: { endereco: p.corpo.para }, bling: BL, lancamento: Object.assign(lanc('V' + (++srv.n), { tipo: 'mover', qtd: p.corpo.qtd, celulas: [{ endereco: p.corpo.de, antes: 4, depois: 4 - p.corpo.qtd }, { endereco: p.corpo.para, antes: 0, depois: p.corpo.qtd }] }), carimbo(p)) }, carimbo(p)); },
        '/localizacao-desfazer': (p) => (p.corpo ? Object.assign({ ok: true, sku: 'DISCO-115', bling: BL, lancamento: lanc('V' + (++srv.n), { tipo: 'desfazer' }) }, carimbo(p)) : { ok: true, ultimo: null }),
        '/localizacao-bling': (p) => Object.assign({ ok: true, bling: BL }, carimbo(p)),
        /* 03/12 — o saldo no Bling por depósito: o da GOOD (empresa=good) tem o DEFEITO; a Girassol, não */
        '/localizacao-saldo': (p) => (/empresa=good/.test(p.url) ? { ok: true, sku: 'DISCO-115', geral: { nome: 'GERAL', saldo: 31 }, defeito: { nome: 'DEFEITOS', saldo: 2 } }
          : { ok: true, sku: 'DISCO-115', geral: { nome: 'GERAL', saldo: 184 }, defeito: null }),
        '/localizacao-saldos': (p) => ({ ok: true, saldos: { 'DISCO-115': /empresa=good/.test(p.url) ? { geral: { nome: 'GERAL', saldo: 31 }, defeito: { nome: 'DEFEITOS', saldo: 2 } }
          : { geral: { nome: 'GERAL', saldo: 184 }, defeito: null } } }),
        '/buscar-produto': () => ({ ok: true, produto: null }),
        '/buscar-produto-nome': () => ({ ok: true, itens: [{ sku: 'DISCO-115', nome: 'Disco' }, Object.assign({ sku: 'DISCO-115', nome: 'Disco da GOOD' }, GOODC)] }),
        /* 03/12 — o estoque contado das duas: o Disco da Girassol também no B-02-01-01; o da GOOD só aqui */
        '/localizacao-tudo': () => ({ ok: true, produtos: [{ sku: 'DISCO-115', nome: 'Disco', total: 10, locais: [{ endereco: 'A-02-01-02', qtd: 7 }, { endereco: 'B-02-01-01', qtd: 3 }] },
          Object.assign({ sku: 'DISCO-115', nome: 'Disco da GOOD', total: 4, locais: [{ endereco: 'A-02-01-02', qtd: 4 }] }, GOODC)] }) });
      const tv = montar({ rotas: rv }); await folga();
      tv.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: tv.el('detalhe') }); await folga(); tv.el('caixa').hidden = true;
      const linhas = tv.el('local').innerHTML.split('<div class="item com-formas"').slice(1);
      /* (04/12: o selo embaixo da foto — a linha do SKU sem ele) */
      assert.deepStrictEqual(linhas.map((h) => [(/^ data-i="\d+"><div class="col-foto"><div class="foto[^>]*><\/div>(<span class="selo-emp" data-emp="good" title="produto da GOOD">GOOD<\/span>)<\/div><div class="info">/.exec(h) || [])[1] || '', /<div class="ids">SKU DISCO-115/.test(h)]),
        [['', true], ['<span class="selo-emp" data-emp="good" title="produto da GOOD">GOOD</span>', true]], 'só a linha da GOOD leva o selo (embaixo da foto)');
      /* 03/12 — o saldo no Bling de CADA produto da posição (o dono: "aqui q me referi a também mostrar o estoque do Bling"): um
         pedido por dona (o da GOOD, no Bling dela), o GERAL em verde e o DEFEITOS em vermelho — a parte do DEFEITOS fica escondida
         onde a empresa não tem o depósito; e "contado dia … h" (o dono: "consegue colocar o h de hora? e a palavra dia") */
      { const sal = tv.pedidos.filter((p) => p.caminho === '/localizacao-saldos').map((p) => p.url.replace(/^\/[a-z-]+\/localizacao-saldos/, ''));
        assert.deepStrictEqual(sal.sort(), ['?endereco=A-02-01-02', '?endereco=A-02-01-02&empresa=good'], 'um pedido por dona');
        assert.deepStrictEqual([0, 1].map((i) => [tv.el('pg' + i).textContent, tv.el('pdl' + i).hidden, tv.el('pd' + i).textContent]), [['184', true, ''], ['31', false, '2']], 'cada linha com o saldo do Bling da dona dela');
        assert.ok(linhas[0].includes('SKU DISCO-115&nbsp;· <span class="dep-bling dep-geral" title="o saldo no depósito GERAL do Bling">Bling GERAL:<b id="pg0">…</b></span><span id="pdl0" hidden>&nbsp;· <span class="dep-bling dep-defeito" title="o saldo no depósito DEFEITOS do Bling">Bling DEFEITOS:<b id="pd0">…</b></span></span><span id="pol0" class="outros-locais" hidden></span></div>') &&
          linhas[1].includes('<b id="pg1">…</b>') && linhas[0].includes('<div class="quem">contado dia 03/12, 00:24h por Diego</div>'), linhas[0]);
        /* 03/12 — os outros lugares de cada produto no card (o estoque contado das duas, cada produto com a dona dele) */
        assert.deepStrictEqual([tv.el('pol0').hidden, tv.el('pol1').hidden, tv.el('pol1').innerHTML], [false, true, ''], 'o Disco da Girassol tem outro lugar; o da GOOD, não');
        assert.ok(tv.el('pol0').innerHTML.includes('data-end="B-02-01-01" title="abrir B-02-01-01">B-02-01-01</button> (3)</span> · <span class="outro-lugar">Total no galpão: <b>10</b></span>'), tv.el('pol0').innerHTML);
        /* a resposta de uma posição que já saiu da tela não escreve na de agora */
        const ts = montar({ rotas: rv, segurar: (p) => p.caminho === '/localizacao-saldos' }); await folga();
        ts.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: ts.el('detalhe') }); await folga(); ts.el('caixa').hidden = true;
        const velhos = ts.pedidos.filter((p) => p.caminho === '/localizacao-saldos');
        ts.clicar({ acao: 'abrir', end: 'A-02-01-03' }, { dentroDe: ts.el('detalhe') }); await folga(); ts.el('caixa').hidden = true;
        const novos = ts.pedidos.filter((p) => p.caminho === '/localizacao-saldos' && velhos.indexOf(p) < 0);
        assert.deepStrictEqual([velhos.length, novos.length, novos.every((p) => /endereco=A-02-01-03/.test(p.url))], [2, 2, true]);
        velhos.forEach((p) => p.soltar()); await folga();
        assert.deepStrictEqual([ts.el('pg0').textContent, ts.el('pg1').textContent], ['', ''], 'a resposta velha não escreveu');
        novos.forEach((p) => p.soltar()); await folga();
        assert.deepStrictEqual([ts.el('pg0').textContent, ts.el('pg1').textContent, ts.el('pd1').textContent], ['184', '31', '2'], 'a de agora, sim'); }
      const corpos = (c) => posts(tv, c);
      /* ✏️ Contagem Total na linha da Girassol: sem dona; na da GOOD: com ela — e a faixa do Bling diz de qual Bling é */
      subDe(tv, 0).querySelector('.qmasterN').checked = true; subDe(tv, 0).querySelector('.qc').value = '6'; tv.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
      assert.deepStrictEqual([corpos('/localizacao-definir').pop(), tv.el('bling').textContent], [{ codigo: 'A-02-01-02', sku: 'DISCO-115', qtd: 6, master: false }, '✅ Bling: DISCO-115 → x']);
      subDe(tv, 1).querySelector('.qmasterN').checked = true; subDe(tv, 1).querySelector('.qc').value = '9'; tv.clicar({ acao: 'salvarq' }, itemDe(1)); await folga();
      assert.deepStrictEqual([corpos('/localizacao-definir').pop(), tv.el('bling').textContent], [{ codigo: 'A-02-01-02', sku: 'DISCO-115', qtd: 9, master: false, empresa: 'good' }, '✅ Bling da GOOD: DISCO-115 → x']);
      /* o ↩️ Desfazer desse lançamento volta pra dona dele */
      tv.clicar({ acao: 'desfazer-aqui' }); await tv.sim(); await folga();
      assert.deepStrictEqual(corpos('/localizacao-desfazer').pop(), { id: 'V' + (srv.n - 1), empresa: 'good' });
      /* ➡️ Mover e 🗑️ Deletar da linha da GOOD */
      /* (Codex #1135) a posição tem o MESMO produto das duas: o movimento da GOOD que ficou sem resposta e o mesmo movimento da
         Girassol são DOIS movimentos (dois envios); a GOOD mandada de novo é o mesmo */
      const moverLinha = async (i) => { tv.clicar({ acao: 'abrirm' }, itemDe(i)); subDe(tv, i).querySelector('.para').value = 'G-03-02-01'; subDe(tv, i).querySelector('.qm').value = '2'; tv.clicar({ acao: 'salvarm' }, itemDe(i)); await tv.sim(); await folga(); return corpos('/localizacao-mover').pop(); };
      srv.moverCai = 1;
      const g1 = await moverLinha(1), r0 = await moverLinha(0);
      { const mv = await moverLinha(1);   /* (05/12: o envio vai junto pra dona — é ela quem reconhece a repetição) */
        assert.deepStrictEqual([g1.empresa, r0.empresa, r0.envio !== g1.envio, mv.envio === g1.envio], ['good', undefined, true, true], 'a mesma posição, o mesmo produto, duas donas: dois movimentos');
        assert.ok(/^[a-z0-9]{16,}$/.test(mv.envio), mv.envio);
        assert.deepStrictEqual(Object.assign({}, mv, { envio: undefined }), { de: 'A-02-01-02', para: 'G-03-02-01', sku: 'DISCO-115', qtd: 2, empresa: 'good', envio: undefined }); }
      assert.ok(tv.caixa.htmlProdutoCaixa(Object.assign({ sku: 'DISCO-115' }, GOODC)).includes('<span class="ids"><span class="selo-emp" data-emp="good" title="produto da GOOD">GOOD</span> SKU DISCO-115</span>') && tv.caixa.htmlProdutoCaixa({ sku: 'DISCO-115' }).includes('<span class="ids">SKU DISCO-115</span>'), 'a caixa que pergunta diz de quem é');
      tv.clicar({ acao: 'tirar' }, itemDe(1)); await tv.sim(); await folga();
      assert.deepStrictEqual(corpos('/localizacao-definir').pop(), { codigo: 'A-02-01-02', sku: 'DISCO-115', qtd: 0, empresa: 'good' });
      tv.clicar({ acao: 'tirar' }, itemDe(0)); await tv.sim(); await folga();
      assert.deepStrictEqual(corpos('/localizacao-definir').pop(), { codigo: 'A-02-01-02', sku: 'DISCO-115', qtd: 0 }, 'a linha da Girassol continua sem dona');
      /* o produto NOVO que a busca trouxe da vizinha: lança com a dona; o "já contado AQUI" é o da linha DELA (4), não o da Girassol (7) */
      /* 03/12 — o produto achado numa linha só (o desenho do dono): a foto, o nome, os códigos com o saldo no Bling POR DEPÓSITO
         (o GERAL em verde, o DEFEITO em vermelho) e a 🏷️ etiqueta; à direita a quantidade, o Lançar e o Cancelar. O pedido do
         saldo leva a dona: o da GOOD é lido no Bling DELA */
      const ultSaldo = () => tv.pedidos.filter((p) => p.caminho === '/localizacao-saldo').pop().url.replace(/^\/[a-z-]+/, '');
      tv.caixa.escolher(Object.assign({ sku: 'DISCO-115', nome: 'Disco da GOOD', ean: '7890000000028', estoque: 31 }, GOODC)); await folga();
      assert.ok(/já contado AQUI: <b>4<\/b>/.test(tv.el('escolha').innerHTML) && tv.el('escolha').innerHTML.includes('<span class="selo-emp" data-emp="good" title="produto da GOOD">GOOD</span> SKU DISCO-115 · <span class="ean-cod">EAN 7890000000028</span> · ' +
        '<span class="dep-bling dep-geral" title="o saldo no depósito GERAL do Bling">Bling GERAL:<b id="saldoGeral">…</b></span><span class="dep-bling dep-defeito" id="linhaDefeito" title="o saldo no depósito DEFEITOS do Bling" hidden> · Bling DEFEITOS:<b id="saldoDefeito">…</b></span><button type="button" class="etq-produto"'), tv.el('escolha').innerHTML);
      assert.ok(tv.el('escolha').innerHTML.startsWith('<div class="lancar-prod"><div class="foto vazia"></div><div class="info"><div class="nome">Disco da GOOD</div>') &&
        tv.el('escolha').innerHTML.endsWith('<div class="lancar-acao"><label class="quem">Qtd. nesta posição<input id="fQtd" inputmode="numeric" autocomplete="off" placeholder="bipe ou digite" title="Bipe cada unidade do produto (cada bipe soma 1) ou digite a quantidade e Enter"></label><button class="principal" data-acao="lancar">Lançar</button><button data-acao="cancelar">Cancelar</button></div><div id="msgQtd" class="msg"></div></div>'), 'a quantidade, o Lançar e o Cancelar na linha do produto');
      /* 03/12 — o dono: "arruma o texto Qtd. nesta posição … tá mto pequeno e grudado na caixinha embaixo"; "botões meio longe,
         parecendo q tão desalinhado, o botão imprimir mto grudado ao número vermelho"; e o "bipe ou digite" que não cabia (a dica
         inteira no title do campo, acima): o rótulo maior e afastado do campo, o campo e os botões da MESMA altura, a 🏷️ longe do
         número */
      for (const r of ['.lancar-prod .ids .etq-produto{margin:0 0 0 16px;vertical-align:middle}', '.lancar-acao label.quem{white-space:nowrap;font-size:14px;line-height:1.2;color:var(--texto)}',
        '.lancar-acao input{display:block;margin-top:7px;width:118px;height:46px;box-sizing:border-box;font-size:20px;font-weight:700}', '.lancar-acao input::placeholder{font-size:14px;font-weight:500}',
        '.lancar-acao button{height:46px;box-sizing:border-box;padding:0 18px;font-size:16px}']) assert.ok(HTML.includes(r), 'o card de lançar, falta: ' + r);
      assert.ok(tv.el('escolha').innerHTML.includes('o número que você lançar SUBSTITUI</div><div class="master-marca" role="radiogroup" title="TUDO o que está aqui deste produto está em caixa master fechada?">📦 Caixa master fechada?<label><input type="radio" name="fMasterR" id="fMaster"> Sim</label><label><input type="radio" name="fMasterR" id="fMasterN"> Não</label></div><label class="por-caixa" id="fPorCaixaR" title="quantas peças vêm em cada caixa master" hidden><input class="qpc" id="fPorCaixa" inputmode="numeric" autocomplete="off" maxlength="4"> peças por caixa</label><label class="por-caixa sol-junto" title="peças deste produto que estão SOLTAS aqui, junto das caixas fechadas (vazio: nenhuma)"><input class="qsol" id="fSoltas" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0"> 🧩 soltas junto</label><div class="med-caixa" id="fMedCaixa" title="a medida da caixa master, em cm" hidden>📏 caixa em cm <span class="cx-tres"><input class="cx-l" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="larg." aria-label="largura (cm)"> × <input class="cx-a" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="alt." aria-label="altura (cm)"> × <input class="cx-p" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="prof." aria-label="profundidade (cm)"></span></div><div class="master-marca sem-ean" title="as peças deste produto, aqui, estão SEM a etiqueta do código de barras (EAN) — fica uma tarefa pra etiquetar depois"><label><input type="checkbox" id="fSemEan"> 🏷️ Sem etiqueta EAN</label></div><div class="cx-dif" id="cxDifR" hidden><button type="button" data-acao="cxnova">🔖 Caixa de tamanho diferente? Cadastrar com código</button></div></div><div id="cxNova"></div><div class="lancar-acao">'), 'a quantidade é da MESMA caixa do produto (fecha só o nome, os códigos e a 📦 marcação — 05/12 — e a 📏 da caixa — 09/12 — e o 🔖 da caixa de tamanho diferente — v149 — antes dela)');
      assert.deepStrictEqual([ultSaldo(), tv.el('saldoGeral').textContent, tv.el('linhaDefeito').hidden, tv.el('saldoDefeito').textContent], ['/localizacao-saldo?sku=DISCO-115&empresa=good', '31', false, '2'], 'o da GOOD, no Bling dela, com o DEFEITO');
      tv.caixa.escolher({ sku: 'DISCO-115', nome: 'Disco' }); await folga();
      assert.ok(/já contado AQUI: <b>7<\/b>/.test(tv.el('escolha').innerHTML) && !/Bling agora|Bling da |saldoEscolhido/.test(tv.el('escolha').innerHTML));
      assert.deepStrictEqual([ultSaldo(), tv.el('saldoGeral').textContent, tv.el('linhaDefeito').hidden], ['/localizacao-saldo?sku=DISCO-115', '184', true], 'o da Girassol (sem o depósito DEFEITO: a parte dele não aparece)');
      assert.ok(HTML.includes('  .dep-geral b{color:var(--confere)} .dep-defeito b{color:var(--difere)}\n') && HTML.includes('  .lancar-prod{display:flex;align-items:center;flex-wrap:wrap;') && HTML.includes('  .lancar-acao{flex:none;display:flex;align-items:flex-end;gap:10px}'), 'o GERAL verde, o DEFEITO vermelho; o produto e a quantidade na mesma linha');
      /* a busca com vários: o tanto à direita do título da caixa ("29 resultados" no desenho); escolhido um, o "toque no
         produto" sai e o tanto fica */
      tv.el('fAdd').value = 'disco'; tv.clicar({ acao: 'buscar' }); await folga();
      assert.deepStrictEqual([tv.el('nAdd').textContent, tv.el('msgAdd').textContent], ['2 resultados', 'toque no produto:']);
      tv.clicar({ acao: 'escolher', r: '1' }); await folga();
      assert.deepStrictEqual([tv.el('nAdd').textContent, tv.el('msgAdd').textContent, /<div class="nome">Disco da GOOD<\/div>/.test(tv.el('escolha').innerHTML), ultSaldo()], ['2 resultados', '', true, '/localizacao-saldo?sku=DISCO-115&empresa=good']);
      tv.el('fAdd').value = 'disco'; tv.clicar({ acao: 'buscar' }); assert.strictEqual(tv.el('nAdd').textContent, '', 'buscando de novo: o tanto da busca velha sai'); await folga();
      await tv.caixa.definir('DISCO-115', 3, Object.assign({ nome: 'Disco da GOOD', ean: '7890000000028', img: '', id: 91 }, GOODC), 'msgQtd'); await folga();
      assert.deepStrictEqual(corpos('/localizacao-definir').pop(), { codigo: 'A-02-01-02', sku: 'DISCO-115', qtd: 3, produto: { nome: 'Disco da GOOD', ean: '7890000000028', img: '', id: 91 }, empresa: 'good' });
      /* o Bling da vizinha não subiu: o "Tentar de novo" volta pra ELA */
      srv.blingRuim = true; subDe(tv, 1).querySelector('.qmasterN').checked = true; subDe(tv, 1).querySelector('.qc').value = '8'; tv.clicar({ acao: 'salvarq' }, itemDe(1)); await folga(); srv.blingRuim = false;
      assert.ok(/⚠️ Bling da GOOD: a localização de DISCO-115 NÃO subiu \(caiu\) <button data-acao="resubir" data-sku="DISCO-115" data-empresa="good" data-empresa-nome="GOOD">/.test(tv.el('bling').innerHTML), tv.el('bling').innerHTML);
      tv.clicar({ acao: 'resubir', sku: 'DISCO-115', empresa: 'good', empresaNome: 'GOOD' }); await folga();
      assert.deepStrictEqual([corpos('/localizacao-bling').pop(), tv.el('bling').textContent], [{ sku: 'DISCO-115', empresa: 'good' }, '✅ Bling da GOOD: DISCO-115 → x']);
      tv.clicar({ acao: 'resubir', sku: 'DISCO-115', empresa: '' }); await folga();
      assert.deepStrictEqual([corpos('/localizacao-bling').pop(), tv.el('bling').textContent], [{ sku: 'DISCO-115' }, '✅ Bling: DISCO-115 → x']);
      /* a vizinha fora do ar: a posição avisa que pode ter mais (e sem erro, sem aviso) */
      assert.ok(!tv.el('local').innerHTML.includes('não consegui ler os produtos da'));
      srv.vizErro = 'o WMS da GOOD não está no ar'; tv.clicar({ acao: 'abrir', end: 'A-02-01-01' }, { dentroDe: tv.el('detalhe') }); await folga(); srv.vizErro = null;
      assert.ok(tv.el('local').innerHTML.includes('<div class="msg erro">⚠️ não consegui ler os produtos da GOOD (o WMS da GOOD não está no ar) — pode ter mais coisa contada aqui</div>'));
      /* o "todo o estoque" sem a contagem da vizinha: avisa em cima (com Tentar de novo) — e o que é daqui continua no mapa */
      { const tt = montar({ rotas: Object.assign({}, rv, { '/localizacao-tudo': () => ({ ok: true, produtos: [{ sku: 'DISCO-115', nome: 'Disco', locais: [{ endereco: 'A-02-01-02', qtd: 7 }] }], vizinha: srv.tudoErro ? { id: 'good', nome: 'GOOD', erro: srv.tudoErro } : { id: 'good', nome: 'GOOD' } }) }) });
        await folga(); assert.deepStrictEqual([tt.el('avisoTudo').hidden, tt.el('avisoTudo').innerHTML], [true, ''], 'a vizinha respondeu: sem aviso');
        srv.tudoErro = 'o WMS da GOOD não está no ar'; tt.clicar({ acao: 'recarregar-tudo' }); await folga(); srv.tudoErro = null;
        assert.deepStrictEqual([tt.el('avisoTudo').hidden, tt.el('avisoTudo').innerHTML], [false, '⚠️ o estoque contado da GOOD não carregou (o WMS da GOOD não está no ar) — o mapa e os prédios estão só com o desta empresa <button type="button" data-acao="recarregar-tudo">Tentar de novo</button>']);
        tt.clicar({ acao: 'recarregar-tudo' }); await folga();
        assert.strictEqual(tt.el('avisoTudo').hidden, true, 'voltou: o aviso sai'); }
      /* o mesmo id nas duas empresas: dois lançamentos (desfazer o de uma não tira o da outra da lista) */
      assert.notStrictEqual(vm.runInContext("idLanc({ id: 'IGUAL' })", tv.caixa), vm.runInContext("idLanc({ id: 'IGUAL', empresa: 'good' })", tv.caixa), 'mesmo id, outra dona: é outro lançamento'); }
    /* 03/12 — "Saiu dali ja some o botão": o botãozinho é da POSIÇÃO — outra posição aberta, ele some; de volta na posição do
       lançamento, ele volta. O mover mexe em duas: aparece nas duas. Nada é desfeito nem mandado só por abrir */
    { srv.ultimo = lanc('X1', { celulas: [{ endereco: 'A-02-01-02', antes: 3, depois: 0 }] }); const tx = montar({ perguntas: 'manual', rotas: rotas() }); await folga(); srv.ultimo = null;
      const n0 = posts(tx, '/localizacao-desfazer').length;
      tx.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: tx.el('detalhe') }); await folga();
      assert.strictEqual(aqui(tx), botaoAqui('🗑️ DISCO-115 apagado de A-02-01-02 (tinha 3)'));
      tx.clicar({ acao: 'abrir', end: 'A-02-01-01' }, { dentroDe: tx.el('detalhe') }); await folga();
      assert.strictEqual(aqui(tx), null, 'outra posição: sem o botão');
      tx.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: tx.el('detalhe') }); await folga();
      assert.strictEqual(aqui(tx), botaoAqui('🗑️ DISCO-115 apagado de A-02-01-02 (tinha 3)'), 'voltou: o botão volta');
      const mv = '➡️ Mover 2 de LIXA-80: A-03-01-02 → G-03-02-01';
      tx.caixa.mostrarUltimo(lanc('M9', { tipo: 'mover', sku: 'LIXA-80', qtd: 2, celulas: [{ endereco: 'A-03-01-02', antes: 7, depois: 5 }, { endereco: 'G-03-02-01', antes: 0, depois: 2 }] }));
      assert.strictEqual(aqui(tx), botaoAqui('🗑️ DISCO-115 apagado de A-02-01-02 (tinha 3)'), 'um lançamento em outro lugar: o daqui continua');
      for (const pos of ['A-03-01-02', 'G-03-02-01']) { tx.clicar({ acao: 'abrir', end: pos }, { dentroDe: tx.el('detalhe') }); await folga(); assert.strictEqual(aqui(tx), botaoAqui(mv), 'o mover nas duas: ' + pos); }
      assert.strictEqual(posts(tx, '/localizacao-desfazer').length - n0, 0, 'nada desfeito'); }
    /* 03/12 — o SKU e o EAN da linha do histórico: um bloco CADA (o SKU não quebra no hífen: desce inteiro) e a linha toda
       quebra entre eles — antes ela não quebrava e, no celular, com SKU comprido, a tela inteira rolava de lado */
    { const ids = /\.hi-prod \.ids\{([^}]*)\}/.exec(HTML), id = /\.hi-prod \.ids \.id\{([^}]*)\}/.exec(HTML);
      assert.ok(ids && /display:inline-block/.test(ids[1]) && /max-width:100%/.test(ids[1]) && !/nowrap/.test(ids[1]), 'a linha do SKU e do EAN quebra (e não passa da largura): ' + (ids && ids[1]));
      assert.ok(id && /display:inline-block/.test(id[1]) && /max-width:100%/.test(id[1]) && /overflow-wrap:anywhere/.test(id[1]), 'cada código desce inteiro; só o que sozinho não cabe quebra: ' + (id && id[1])); }
    /* as instruções ensinam os dois */
    { const ins = HTML.slice(HTML.indexOf('id="instrucoes"'), HTML.indexOf('</details>', HTML.indexOf('id="instrucoes"')));
      for (const frase of ['<li><b>↩️ Desfazer</b> — desfaz um lançamento <b>seu</b> (contagem, mover ou deletar): a posição volta a ter o que tinha. Na posição aberta, o botão <b>↩️ Desfazer</b> embaixo do campo do produto desfaz o seu último ali; no <b>opções › ↩️ Desfazer lançamento</b> ficam todos os seus que ainda dá pra desfazer.', 'Tudo fica no 🕘 Histórico: quem lançou e quem desfez.</li>', 'Só enquanto ninguém lançou mais nada naquele produto e o admin não aprovou — depois disso, a correção é um lançamento novo.',
        '<li><b>🕘 Histórico</b> — todo lançamento: quem fez, o dia e a hora, o produto, a posição, o que tinha e quanto ficou.</li>']) assert.ok(ins.includes(frase), 'as instruções sem: ' + frase); }
  }

  /* ═══ 01/12 (11) — CELULAR MAIS ENXUTO. O dono, com os prints do celular: "botões muito grandes têm que ser menores,
     senão ocupa muito espaço do layout do celular. Toda essa área de cima encurta, deixa menor pra caber em menos
     espaço" e "faz esse monte de 2 horizontais de botões caber numa linha só (bipar, planta…)". Só até 600 px: no
     notebook nada muda (o roteiro no navegador mede o celular e compara as fotos do notebook de antes e de depois).
     O título numa linha, nas três telas: scripts/teste-galpao-enderecos.js ═══ */
  { /* as abas: o ícone à parte do nome (no celular ele vai em cima); o "Todo o estoque" com o nome curto do celular */
    const a0 = HTML.indexOf('<div class="modos" role="tablist"'), abas = HTML.slice(a0, HTML.indexOf('\n  </div>', a0));
    assert.deepStrictEqual([...abas.matchAll(/<button type="button" role="tab" data-modo="([a-z]+)" aria-selected="false"><i aria-hidden="true">([^<]+)<\/i> (.*?)<\/button>/g)].map((m) => [m[1], m[2], m[3]]), [
      ['planta', '🗺️', 'Mapa'], ['bipar', '🔎', 'Bipar'], ['mapa', '☰', 'Locais'], ['escolher', '📋', 'Lista'],   /* 01/12 (12) — o dono: "em Planta, muda nome pra Mapa. Em mapa, muda nome pra Locais. Onde falei Listagem, muda pra Lista" */
      ['tudo', '📦', '<span class="so-largo">Todo o estoque</span><span class="so-cel">Estoque</span>'], ['historico', '🕘', 'Histórico']]);
    assert.strictEqual((abas.match(/<button /g) || []).length, 6, 'as seis abas, nenhuma de fora');
    assert.ok(HTML.includes('<li>Bipe a etiqueta da <b>posição</b> (ou a placa da coluna) — ou toque nela no 🗺️ Mapa.</li>') && !/🗺️ Planta|☰ Mapa<|📋 (Escolher|Listagem)/.test(HTML.slice(HTML.indexOf('<body>'), HTML.indexOf('<script>', HTML.indexOf('<body>')))), 'as instruções e a tela falam das abas pelo nome novo');
    assert.ok(HTML.includes('.modos i{font-style:normal} .modos .so-cel{display:none}') && HTML.indexOf('.modos i{font-style:normal}') > HTML.indexOf('.modos button{padding:8px 13px;'), 'no notebook: o ícone sem itálico e só o nome comprido');
    const i0 = HTML.indexOf('/* 01/12 (11) — CELULAR MAIS ENXUTO.'), cel = HTML.slice(i0, HTML.indexOf('</style>', i0));
    assert.ok(i0 > 0 && /^\/\*[\s\S]*?\*\/\n  @media \(max-width:600px\)\{\n/.test(cel) && /\n  \}\n$/.test(cel), 'o bloco do celular, até 600 px, por último no estilo');
    for (const r of ['.carta{padding:12px;margin:10px 0}', '#cartaBusca .linha{flex-wrap:nowrap;gap:8px}', '.linha input.grande{min-width:0;font-size:16px;padding:9px 11px}', '#btIr{padding:9px 14px}',
      '.modos{flex-wrap:nowrap;gap:4px}', '.modos button{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 2px;font-size:11px;line-height:1.15;border-radius:8px}',
      '.modos i{font-size:16px;line-height:1.15}', '.modos .so-largo{display:none} .modos .so-cel{display:inline}', '.pl-zoom button{min-width:38px;min-height:32px;padding:4px 10px;font-size:13px}',
      '.carta-tit{font-size:11px;margin:0 0 4px}', '.pp-andar{gap:6px;margin:8px 0 0}',
      '.pp-andar button{min-height:36px;padding:3px 4px;gap:5px;font-size:14px}', '.pp-andar button b{font-size:12px} .pp-andar button span{line-height:1.05} .pp-andar button small{font-size:10px}',
      '.rk-acoes{flex-wrap:nowrap;gap:8px;margin:8px 0}', '.rk-acoes button{flex:none;padding:6px 10px;font-size:13px}', '.rk-acoes .quem{min-width:0;font-size:11px;line-height:1.25}',
      /* 01/12 (12) — o dono: "porta palete nível escreve ao lado do código da posição. Pode ficar em 2 linhas ao lado, mas
         não maior que o código" e "diminui a letra do título do produto. Tenta deixar mais encaixado no tamanho da imagem,
         porque se for um palete com 20 itens ficará bem bagunçado" (o roteiro no navegador mede: a descrição do lado do
         código e mais baixa que ele, o texto do produto da altura da foto, os três botões numa linha) */
      '.cab{flex-wrap:nowrap;align-items:center;gap:0 6px} .cab .cod{flex:none;font-size:21px;letter-spacing:0;white-space:nowrap}',
      '.cab .tipo{flex:1 1 0;min-width:0;font-size:10px;line-height:1.15;text-wrap:balance}',
      '.item{gap:9px;padding:9px 0}',
      '.item .nome{font-size:12.5px;line-height:1.2;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}',
      '.info .ids,.info .quem{word-break:normal;overflow-wrap:anywhere}',   /* (03/12: quebram — o saldo do Bling e o "por quem" à vista) */
      '.info .ids{font-size:11px;line-height:1.25} .info .quem{font-size:10.5px;line-height:1.25}',
      '.item .qtd{font-size:20px;min-width:44px;padding:4px 8px}', ".lado-qtd .etq-produto::before{content:'🏷️';font-size:15px}",
      '.formas{gap:6px} .formas>button{flex:1 1 auto;padding:6px 6px;font-size:12.5px;white-space:nowrap}']) {
      assert.ok(cel.includes('\n    ' + r + '\n'), 'o celular sem: ' + r);
    }
    /* depois de cada regra que ele muda (no CSS, a que vem depois ganha) */
    for (const base of ['.carta{background:', '.linha input.grande{flex:1;', 'button{font:inherit;', '.modos{display:flex;', '.modos button{padding:8px 13px;', '.pl-zoom button{min-width:44px;', '.carta-tit{font-size:12px;',
      '.cab{display:flex;', '.cab .cod{font-size:26px;', '.pp-andar{display:grid;', '.pp-andar button{display:flex;', '.pp-andar button small{font-size:11px;', '.rk-acoes{display:flex;', '.quem{font-size:12px;', '.item{display:flex;', '.nome{font-weight:600;', '.ids{font-size:13px;', 'button.qtd{flex:none;', '.formas{gap:8px}', '.formas>button{align-self:center;']) {
      assert.ok(HTML.indexOf(base) >= 0 && HTML.indexOf(base) < i0, 'o celular antes de ' + base + ' (ela ganharia)');
    }
  }

  /* ═══ 02/12 — SEM EXAGERO DE ESPAÇO (o padrão das telas). O dono, do notebook: "deixa tudo na mesma linha, centralizado na
     altura… e coloca a setinha ali também. E o botão de mostrar tudo do prédio também, 1 linha com tudo. Você gasta espaço
     demais", "faz um botão, não faz essa barra gigante", "coloca as imagens nesses produtos, foto pequenininha. Coloca uma
     separação entre os produtos", "quando eu seleciono um nível, você podia abrir ao lado e não embaixo" e "os botões em
     cada produto não precisam ficar embaixo gastando mais 1 linha" (o roteiro no navegador mede as três larguras) ═══ */
  { /* o alto do card do prédio — 02/12 (2), o dono vendo a prévia: "arruma o botão pra Ver TODOS Produtos do Prédio. E se precisar
       faz mais 1 linha… o texto porta-palete 5 níveis… você deixa lá embaixo do porta-palete todo… e nesse buraco você coloca
       os botõezinhos de avançar entre os prédios". 1ª linha (.pp-topo): o título, o código e as setas; 2ª (.pp-botoes): o
       "Prédio inteiro" e o botão da lista; depois o desenho; a descrição (.pp-resumo) embaixo dele */
    const h = INV.vistaPredio(P.predio('D-03'), INV.indexar([]), { vizinhos: { anterior: 'D-01', proximo: 'D-05', frente: 'D-04' } });
    const i = (s) => h.indexOf(s), topo = h.slice(0, i('<div class="pp-botoes">')), botoes = h.slice(i('<div class="pp-botoes">'), i('<div class="pp-duas'));
    assert.ok(/^<div class="pp-topo"><span class="carta-tit">🏢 Prédio — visto de frente<\/span><span class="cod">D-03<\/span><div class="pp-andar"[^>]*>.*<\/div><\/div>$/.test(topo) && !/pp-ver|pp-inteiro|níveis/.test(topo), topo);
    assert.strictEqual(botoes, '<div class="pp-botoes"><button type="button" class="pp-ver" data-acao="lista" aria-expanded="false">▸ Ver TODOS os produtos do prédio<small>nada contado</small></button></div>');
    assert.deepStrictEqual([(h.match(/class="pp-ver"/g) || []).length, (h.match(/class="pp-andar"/g) || []).length, (h.match(/class="pp-inteiro"/g) || []).length, (h.match(/class="pp-resumo"/g) || []).length, (h.match(/class="cab"|class="tipo"|rk-acoes/g) || []).length], [1, 1, 0, 1, 0]);
    assert.ok(i('<div class="pp-resumo">porta-palete · 4 níveis × 2 apartamentos · nada contado ainda</div><div class="legenda">') > i('class="pp-chao"'), 'a descrição do prédio embaixo do desenho, em cima da legenda');
    /* 02/12 (3) — com um NÍVEL em foco o "◂ Prédio inteiro" aparece (é o botão de voltar), do lado do de ver os produtos do nível */
    const hN = INV.vistaPredio(P.predio('D-03'), INV.indexar([]), { foco: 2 });
    assert.ok(hN.includes('<div class="pp-botoes"><button type="button" class="pp-inteiro" data-acao="predio">◂ Prédio inteiro</button><button type="button" class="pp-ver" data-acao="lista" aria-expanded="false">▸ Ver os produtos do nível 02<small>'));
    /* sem os vizinhos (o desenho sozinho) e sem o índice: o alto do card só com o que tem — sem botão nenhum, nem a linha deles */
    const semV = INV.vistaPredio(P.predio('D-03'), null, {});
    assert.ok(/^<div class="pp-topo"><span class="carta-tit">[^<]+<\/span><span class="cod">D-03<\/span><\/div><div class="pp-duas/.test(semV) && !/pp-ver|pp-andar|pp-botoes|pp-inteiro/.test(semV));
    /* …e sem o índice com um nível em foco: só o de voltar */
    assert.ok(INV.vistaPredio(P.predio('D-03'), null, { foco: 1 }).includes('</div><div class="pp-botoes"><button type="button" class="pp-inteiro" data-acao="predio">◂ Prédio inteiro</button></div><div class="pp-duas'));
    /* a FOTO: só http/https vira imagem; a classe extra entra; o resto é o quadro vazio */
    assert.deepStrictEqual([INV.foto('https://x.com/a.jpg'), INV.foto('http://x/a "b".jpg', 'mini'), INV.foto('javascript:alert(1)'), INV.foto(''), INV.foto(null, 'mini'), INV.foto('//x/a.jpg')],
      ['<div class="foto" style="background-image:url(&quot;https://x.com/a.jpg&quot;)"></div>', '<div class="foto mini" style="background-image:url(&quot;http://x/a %22b%22.jpg&quot;)"></div>',
        '<div class="foto vazia"></div>', '<div class="foto vazia"></div>', '<div class="foto vazia mini"></div>', '<div class="foto vazia"></div>']);
    /* a lista do prédio: a foto pequena · o nome com SKU/EAN · a quantidade com a etiqueta EMBAIXO dela (03/12 — o dono:
       "Coloca a etiqueta debaixo do número e o numero um pouco maior. Assim sobra mais espaco pro texto") */
    const li = INV.listaItens(INV.indexar([{ sku: 'PM-1', nome: 'Perna', ean: '789', img: 'https://x.com/p.jpg', total: 3, locais: [{ endereco: 'D-03-04-01', qtd: 3 }] }, { sku: 'SEM', nome: 'Sem foto', total: 1, locais: [{ endereco: 'D-03-04-01', qtd: 1 }] }]), ['D-03-04-01']);
    assert.ok(li.includes('<div class="rk-item"><div class="foto mini" style="background-image:url(&quot;https://x.com/p.jpg&quot;)"></div><span class="rk-nome">Perna<span class="ids">SKU PM-1 · <span class="ean-cod">EAN 789</span></span></span>' +
      '<span class="rk-lado"><span class="rk-qtd">3</span>' + INV.botaoEtiqueta({ sku: 'PM-1', ean: '789', nome: 'Perna' }) + '</span></div>'), li);
    { const b0 = HTML.indexOf('  /* 02/12 — SEM EXAGERO DE ESPAÇO'), b1 = HTML.indexOf('  /* 01/12 (11) — CELULAR MAIS ENXUTO.'), bloco = HTML.slice(b0, b1), cel = HTML.slice(b1, HTML.indexOf('</style>', b1));
      /* numa coluna (o número em cima, a etiqueta embaixo, centrada), o número maior que o 18 px de antes no celular (o
         .rk-qtd sozinho é o do 📦 Estoque, que fica como era); e o SKU/EAN quebra entre as palavras, nunca no meio do número */
      for (const r of ['.rk-lado{flex:none;display:flex;flex-direction:column;align-items:stretch;gap:4px}', '.rk-lado .rk-qtd{min-width:0;font-size:22px;line-height:1.1;text-align:center}',
        '.rk-lado .etq-produto{justify-content:center}', '.rk-nome .ids{word-break:normal;overflow-wrap:anywhere}']) assert.ok(bloco.includes('\n  ' + r + '\n'), 'a lista do prédio, falta: ' + r);
      assert.ok(cel.includes('\n    .rk-nome .ids{font-size:12px}\n'), 'no celular o SKU/EAN um pouco menor (cabe numa linha em 360 px)');
      /* o cabeçalho de cada posição numa linha: o código e o "N SKUs · N un." empilhados à esquerda, o Abrir à direita */
      assert.ok(cel.includes('\n    .rk-pos-cab{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 10px;align-items:center}\n    .rk-pos-cab b{grid-column:1;grid-row:1;white-space:nowrap} .rk-pos-cab .quem{grid-column:1;grid-row:2;white-space:nowrap}\n    .rk-pos-cab button{grid-column:2;grid-row:1/3;justify-self:end;margin-left:0;padding:7px 10px;font-size:13.5px;line-height:1.2}\n'), 'o cabeçalho da posição numa linha só'); }
    assert.ok(li.includes('<div class="rk-item"><div class="foto vazia mini"></div><span class="rk-nome">Sem foto<span class="ids">SKU SEM</span></span>'), 'sem foto: o quadro vazio guarda o lugar (os nomes ficam alinhados)');
    /* a tela usa a MESMA foto (a peça do inventário) */
    assert.ok(HTML.includes("function foto(url, cls){ return INV.foto(url, cls); }") && !HTML.includes('const ok = /^https?'), 'a tela não tem uma segunda regra de foto');
    /* o estilo: um bloco só, DEPOIS das regras de cada peça e ANTES do bloco do celular */
    const b0 = HTML.indexOf('  /* 02/12 — SEM EXAGERO DE ESPAÇO'), b1 = HTML.indexOf('  /* 01/12 (11) — CELULAR MAIS ENXUTO.'), bloco = HTML.slice(b0, b1);
    assert.ok(b0 > 0 && b1 > b0, 'o bloco existe, antes do do celular');
    for (const r of ['.pp-topo{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px}', '.pp-topo .cab{align-items:center}', '.pp-andar{display:flex;gap:6px;margin:0}',
      '.pp-andar button{min-height:0;padding:5px 10px;gap:6px;font-size:13px}', '.pp-andar button b{font-size:11px}', '.pp-andar button span{flex-direction:row;align-items:baseline;gap:5px}',
      '.pp-ver{display:inline-flex;width:auto;margin-left:auto;padding:6px 11px;gap:8px;font-size:13px;white-space:nowrap}', '.pp-ver small{margin-left:0;font-size:12px}',
      '.rk-acoes{margin:8px 0} .rk-acoes button{padding:6px 10px;font-size:13px}', '.foto.mini{width:40px;height:40px;border-radius:6px}',
      '.rk-pos-lista .rk-item{align-items:center;border-top:1px solid #3b4868}', '.rk-item .etq-produto{flex:none;margin:0;padding:3px 8px;min-height:0;font-size:0}',
      ".rk-item .etq-produto::before{content:'🏷️ Etiqueta';font-size:12px}",
      '.item.com-formas,.item.com-formas:first-of-type{margin-top:8px;padding:8px 10px;border:1px solid #3b4868;border-radius:10px;background:rgba(255,255,255,.025)}']) {
      assert.ok(bloco.includes('\n  ' + r + '\n'), 'sem exagero, falta: ' + r);
    }
    /* só na tela larga: os botões do produto na linha dele (o quadro aberto continua embaixo) e a posição AO LADO do prédio */
    const m0 = bloco.indexOf('  @media (min-width:901px){\n'), largo = bloco.slice(m0);
    assert.ok(m0 > 0 && /\n  \}\n$/.test(largo), 'o trecho da tela larga fecha o bloco');
    /* 02/12 (2) — o produto numa grade: a foto · o nome e os códigos · na linha do "contado…" os botões ✏️ ➡️ 🏷️ · à direita a
       quantidade com o 🗑️ embaixo; o quadro aberto na largura toda. As abas e o campo de bipar na mesma linha, o campo com a
       metade do tamanho ("diminui ela pela metade") */
    const m1 = largo.indexOf('  @media (min-width:1200px){\n'), tela = largo.slice(0, m1), lado = largo.slice(m1);
    assert.ok(m1 > 0 && /\n  \}\n$/.test(tela), 'o trecho do prédio ao lado (1200 px) vem depois, num bloco dele');
    for (const r of ['.busca-abas{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin:6px 0}', '.busca-abas .modos{order:1;justify-content:flex-start} .busca-abas .modos [data-modo="bipar"]{order:1}',
      '.busca-abas #cartaBusca{order:2;flex:1 1 470px;max-width:760px;min-width:300px;margin:0;padding:0;border:0;background:transparent}',
      '#cartaBusca .linha{flex-wrap:nowrap;gap:6px} #cartaBusca input.grande{min-width:0;padding:7px 11px;font-size:15px} #btIr{padding:7px 14px}',
      '.item.com-formas{display:grid;grid-template-columns:56px minmax(0,auto) auto auto auto auto minmax(0,1fr) auto;gap:3px 8px;align-items:center}',
      '.item.com-formas .info,.item.com-formas .formas,.item.com-formas .lado-qtd{display:contents}', '.item.com-formas .foto{grid-column:1;grid-row:1/4;align-self:start;width:56px;height:56px}',
      '.item.com-formas .nome{grid-column:2/8;grid-row:1;min-width:0;font-size:14px;line-height:1.25;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}',
      '.item.com-formas .info .ids{grid-column:2/8;grid-row:2;min-width:0;word-break:normal;overflow-wrap:anywhere}',
      '.item.com-formas .info .quem{grid-column:2;grid-row:3;min-width:0;word-break:normal;overflow-wrap:anywhere}',
      '.item.com-formas .formas>button,.item.com-formas .lado-qtd .etq-produto,.item.com-formas .lado-qtd .bt-hist{grid-row:3;padding:4px 9px;font-size:12px;white-space:nowrap}',
      '.item.com-formas .bt-contar{grid-column:3} .item.com-formas .bt-mover{grid-column:4}', '.item.com-formas .lado-qtd .etq-produto{grid-column:5;min-height:0;font-size:0}',
      '.item.com-formas button.qtd{grid-column:8;grid-row:1/3;justify-self:stretch}', '.item.com-formas .formas>.bt-tirar{grid-column:8}',
      '.item.com-formas .fila{grid-column:2/9;grid-row:4;justify-self:start}', '.item.com-formas .formas>.forma{grid-column:1/9;grid-row:5}']) {
      assert.ok(tela.includes('\n    ' + r + '\n'), 'tela larga, falta: ' + r);
    }
    /* o prédio À ESQUERDA, numa coluna do tamanho do desenho (sem "espaço morto" do lado), e a posição ao lado; sem posição
       aberta, o lugar dela diz o que fazer */
    for (const r of ['#detalhe:has(#predio:not([hidden]) .pp-duas){display:grid;grid-template-columns:minmax(0,min(46%,max(620px,calc(190px + var(--aptos,1)*250px)))) minmax(0,1fr);gap:0 14px;align-items:start}',
      '#detalhe:has(#predio:not([hidden]) .pp-duas) .pp-lado{flex:1 1 100%}',
      /* 02/12 (5) — o prédio PARADO na esquerda (sticky) e, na direita, a posição em cima e a lista do prédio embaixo; o vão
         encolhe com a altura da janela pra o prédio caber nela; o aviso do "toque num apartamento" só com a direita vazia */
      '#detalhe:has(#predio:not([hidden]) .pp-duas) #predio{grid-column:1;grid-row:1 / span 3;position:sticky;top:calc(var(--alt-barra,0px) + 8px)}',
      '#detalhe:has(#predio:not([hidden]) .pp-duas) #local{grid-column:2;grid-row:1}', '#detalhe:has(#predio:not([hidden]) .pp-duas) #listaPredio{grid-column:2;grid-row:2}',
      '#detalhe:has(#predio:not([hidden]) .pp-duas) .pp-duas.palete{--alt:clamp(40px,calc((100vh - 210px - var(--alt-barra,0px)) / var(--niveis,5) - 50px),104px)}',
      '#detalhe:has(#predio:not([hidden]) .pp-duas) .pp-duas.estante{--alt:clamp(34px,calc((100vh - 210px - var(--alt-barra,0px)) / var(--niveis,5) - 40px),64px)}',
      "#detalhe:has(#predio:not([hidden]) .pp-duas):has(#local[hidden]):has(#listaPredio[hidden])::after{grid-column:2;grid-row:1;content:'👈 Toque num apartamento do prédio: a posição abre aqui, com os produtos dela.';align-self:start;margin-top:8px;padding:14px 16px;border:1px dashed var(--linha);border-radius:12px;font-size:14px;color:var(--calmo)}"]) {
      assert.ok(lado.includes('\n    ' + r + '\n'), 'prédio ao lado, falta: ' + r);
    }
    /* o card do prédio (qualquer tela): as setas à direita na linha do título, a linha dos botões, a descrição embaixo */
    for (const r of ['.pp-topo{gap:4px 10px} .pp-topo .carta-tit{margin:0}', '.pp-topo .cod{font-size:24px;font-weight:800;letter-spacing:.5px;line-height:1.1}', '.pp-topo .pp-andar{margin-left:auto}',
      '.pp-botoes{display:flex;align-items:center;flex-wrap:wrap;gap:6px 8px;margin:8px 0}', '.pp-inteiro{flex:none;padding:6px 10px;font-size:13px;white-space:nowrap}', '.pp-botoes .pp-ver{margin-left:0}', '.pp-resumo{margin-top:8px;font-size:13px;color:var(--calmo)}', '.pp-lado .legenda{margin-top:4px}']) {
      assert.ok(bloco.includes('\n  ' + r + '\n') && bloco.indexOf('\n  ' + r + '\n') > bloco.indexOf('\n  .pp-topo{display:flex;'), 'o card do prédio, falta: ' + r);
    }
    /* 02/12 (4) — "tá cortando o texto dentro da caixa de pesquisa, aumenta o tamanho… de modo que dê pra ler tudo que está
       dentro": a caixa cresce com a sobra da linha (flex 1) até 760 px — o roteiro no navegador mede a frase inteira cabendo
       a partir de 1366 px. Continua com teto (não volta a ser a barra da tela toda) */
    assert.ok(/\.busca-abas #cartaBusca\{order:2;flex:1 1 470px;max-width:760px;/.test(tela) && !/\.busca-abas #cartaBusca\{[^}]*flex:0 /.test(HTML));
    /* a marcação: o campo e as abas dentro do .busca-abas (no celular nada muda: o campo em cima, as abas embaixo) */
    assert.ok(/<div class="busca-abas">\s*<!--[^]*?-->\s*<div class="carta" id="cartaBusca">[^]*?<\/div>\s*<\/div>\s*<!--[^]*?-->\s*<div class="modos" role="tablist"[^]*?<\/div>\s*<\/div>\s*<div class="carta" data-painel="planta" hidden>/.test(HTML), 'o .busca-abas embrulha o campo e as abas');
    assert.ok(!/busca-abas/.test(HTML.slice(b1, HTML.indexOf('</style>', b1))), 'no celular o .busca-abas não tem regra');
    /* 10/12 (v142) — o 🖨️ da etiqueta ao lado do título, só na tela larga (o celular imprime pelo aparelho) */
    assert.ok(/<span class="empresa">[^<]*<\/span><button type="button" id="btImpEtq" data-acao="impressora">🖨️ Impressora<i aria-hidden="true"><\/i><\/button>/.test(HTML) && /\n  #folhaEtiqueta\{display:none\} #btImpEtq\{display:none\} @media \(min-width:901px\)\{ #btImpEtq\{display:inline-flex;/.test(HTML), 'o 🖨️ da etiqueta: no título, escondido no celular, à vista na tela larga');
    /* 02/12 (6) — "tenta dispor esses 3 botões mais alinhados centrais, ao invés de embaixo": com o QUADRO da posição largo (900 px
       ou mais — container query no #local), os três botões ficam no meio da altura do produto, antes da quantidade; o 🗑️
       continua embaixo da quantidade; quadro estreito fica como estava (o roteiro no navegador mede os dois) */
    { const c0 = tela.indexOf('\n    #local{container-type:inline-size}\n    @container (min-width:900px){\n'), c1 = tela.indexOf('\n    }\n', c0), cq = tela.slice(c0, c1);
      assert.ok(c0 > 0 && c1 > c0 && c0 > tela.indexOf('.item.com-formas .formas>.forma{grid-column:1/9;grid-row:5}'), 'o trecho do quadro largo vem depois do desenho de base do produto');
      for (const r of ['.item.com-formas{grid-template-columns:56px minmax(0,1fr) auto auto auto auto minmax(16px,.5fr) auto;column-gap:14px}', '.item.com-formas .info .ids{grid-column:2}',
        /* 04/12 — "o título em branco do produto, está sendo quebrado e indo pruma 2a linha, mas tem espaço de montão": o nome é
           a 1ª linha, da foto até a quantidade (colunas 2 a 7, por cima dos botões e da folga), e os botões descem pro meio das
           linhas de baixo (2 a 4) — na mesma coluna, alinhados de um produto pro outro (o roteiro no navegador mede o nome numa
           linha e os botões no mesmo x) */
        '.item.com-formas .nome{grid-column:2/8;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
        '.item.com-formas .formas>button,.item.com-formas .lado-qtd .etq-produto,.item.com-formas .lado-qtd .bt-hist{grid-row:2/4;align-self:center;padding:6px 11px;font-size:13px}', '.item.com-formas .lado-qtd .etq-produto{font-size:0}',
        '.item.com-formas .lado-qtd .etq-produto::before{font-size:13px}', '.item.com-formas button.qtd{grid-column:8}',
        '.item.com-formas .formas>.bt-tirar{grid-column:8;grid-row:3;align-self:auto;padding:4px 9px;font-size:12px}', '.item.com-formas .fila{grid-column:2/9}', '.item.com-formas .formas>.forma{grid-column:1/9}']) {
        assert.ok((cq + '\n').includes('\n      ' + r + '\n'), 'quadro largo, falta: ' + r);
      }
      /* (o nome não volta pra coluna estreita, nem os botões pra linha dele) */
      assert.ok(!/\.item\.com-formas \.nome[,{][^}]*grid-column:2[;}]/.test(cq) && !/grid-row:1\/4;align-self:center/.test(cq), 'quadro largo: o nome na coluna estreita ou os botões na linha do nome') }
    /* 02/12 (5) — A LISTA DO PRÉDIO NA LATERAL. O dono: "todos produtos do prédio abrem lateral, não mais embaixo. Pra desktop…
       pra celular vai rolar pra baixo então tanto faz". vistaPredio com `separado` devolve o card SEM a lista e o miolo dela;
       a tela põe no #listaPredio (entre o prédio e a posição: no celular fica embaixo do prédio, como sempre) */
    { const p3 = P.predio('D-03'), ix = INV.indexar([{ sku: 'PM-1', nome: 'Perna', total: 3, locais: [{ endereco: 'D-03-04-01', qtd: 3 }] }]);
      const junto = INV.vistaPredio(p3, ix, { lista: true }), sep = INV.vistaPredio(p3, ix, { lista: true, separado: true }), fechada = INV.vistaPredio(p3, ix, { separado: true }), semIx = INV.vistaPredio(p3, null, { separado: true });
      assert.deepStrictEqual(Object.keys(sep), ['predio', 'lista']);
      assert.strictEqual(sep.predio.slice(0, -6) + '<div class="pp-lista">' + sep.lista + '</div></div>', junto, 'separado = o mesmo card e a mesma lista, em duas partes');
      assert.ok(junto.endsWith('</div></div>') && sep.predio.endsWith('</div></div>') && !sep.predio.includes('pp-lista') && sep.lista.startsWith('<div class="rk-titulo">Tudo no prédio D-03</div><div class="rk-pos-lista">'));
      assert.deepStrictEqual([fechada.lista, semIx.lista.startsWith('<div class="msg">'), typeof INV.vistaPredio(p3, ix, { separado: 'sim' })], ['', true, 'string'], 'recolhida = vazio; sem o índice, o aviso; só `true` separa');
      assert.ok(HTML.includes("vizinhos: INV.ladosNaTela(INV.vizinhos(planta, p.codigo), p.codigo, posPlanta()), separado: true }, avisoTudo()));\n  $('predio').innerHTML = v.predio;\n  listaDoPredio(v.lista);\n  $('detalhe').style.setProperty('--niveis', String(p.niveis));"));
      const tl = montar(); await folga(); tl.caixa.abrirPredio('A-02');
      assert.deepStrictEqual([tl.el('listaPredio').hidden, tl.el('listaPredio').innerHTML, tl.el('predio').innerHTML.includes('pp-lista'), tl.el('detalhe').style['--niveis']], [true, '', false, '6'], 'aberto o prédio: a lista recolhida, o quadro dela some');
      tl.clicar({ acao: 'lista' });
      assert.ok(!tl.el('listaPredio').hidden && tl.el('listaPredio').innerHTML.startsWith('<div class="pp-lista"><div class="rk-titulo">Tudo no prédio A-02</div>') && !tl.el('predio').innerHTML.includes('rk-titulo'), 'a lista abre no quadro DELA, fora do card do prédio');
      tl.clicar({ acao: 'lista' }); assert.deepStrictEqual([tl.el('listaPredio').hidden, tl.el('listaPredio').innerHTML], [true, '']);
      tl.clicar({ acao: 'lista' }); tl.el('mapa').ouvintes.click(toque({ grupo: 'G:todos' }));
      assert.deepStrictEqual([tl.el('listaPredio').hidden, tl.el('listaPredio').innerHTML], [true, ''], 'abriu a rua: a lista do prédio de antes não fica na tela'); }
    /* a dica que saiu do card foi pras 📖 Instruções; a coluna do prédio recebe o número de apartamentos do prédio aberto */
    assert.ok(HTML.includes('<li><b>No desenho do prédio:</b> toque num <b>nível</b> pra ver só ele; num <b>apartamento</b> pra contar, adicionar ou mover; <b>Prédio inteiro</b> volta a mostrar tudo.</li>'));
    assert.ok(HTML.includes("  $('detalhe').style.setProperty('--aptos', String(p.aptos));"));
    for (const base of ['.pp-ver{display:flex;', '.pp-andar{display:grid;', '.pp-andar button{display:flex;', '.pp-andar button span{display:flex;flex-direction:column;', '.rk-pos-lista .rk-item{margin-top:8px;', '.item{display:flex;', '.item:first-of-type{border-top:0}', '.formas{flex-basis:100%;', '.lado-qtd{flex:none;', '.etq-produto,.resultados .etq-produto{', '.foto{width:72px;', '.rk-acoes{display:flex;']) {
      assert.ok(HTML.indexOf(base) >= 0 && HTML.indexOf(base) < b0, 'o bloco sem exagero antes de ' + base + ' (ela ganharia)');
    }
    /* 02/12 — NOME DE CLASSE NÃO SE REPETE. O #1064 criou um `.lado` (a coluna da quantidade do produto) quando a aba ☰ Locais
       já tinha o `.lado` dela (a fileira de prédios de cada lado da rua): as duas regras se somaram e a Locais saiu
       desalinhada no notebook (o dono, com o print: "tem palavras à esquerda, depois tem coisa centralizado. Tá maior caos").
       A coluna do produto virou `.lado-qtd`, e nenhuma classe pode ganhar duas regras soltas no estilo de base da tela
       (a única que tem — .formas, o mesmo quadro — está aqui de propósito) */
    { const base = HTML.slice(HTML.indexOf('<style>'), b0), vezes = {};
      for (const l of base.split('\n')) if (/^  [^ @/]/.test(l)) for (const m of l.matchAll(/(?:^  |\} )(\.[a-z][\w-]*)\{/g)) vezes[m[1]] = (vezes[m[1]] || 0) + 1;
      assert.deepStrictEqual(Object.keys(vezes).filter((k) => vezes[k] > 1), ['.formas'], 'classe com duas regras soltas no estilo de base');
      assert.ok(vezes['.lado'] === 1 && vezes['.lado-qtd'] === 1 && HTML.includes('  .lado{display:flex;align-items:center;gap:8px;min-width:0}\n'), 'a fileira da Locais com a regra dela, sozinha');
      assert.ok(!/'<div class="lado">/.test(HTML.slice(HTML.indexOf('function desenharLocal'), HTML.indexOf('function buscarProduto'))), 'o produto da posição não usa a classe da fileira da Locais'); }
    /* e no celular: as setas numa linha delas (três do mesmo tamanho, o "em frente" embaixo do código), o botão da lista sem empurrar pra direita */
    const cel = HTML.slice(b1, HTML.indexOf('</style>', b1));
    assert.ok(cel.includes('\n    .pp-topo{gap:6px 8px} .pp-topo .pp-andar{flex:1 1 100%} .pp-andar button{flex:1 1 0} .pp-andar button span{flex-direction:column;align-items:center;gap:0}\n    .pp-ver{margin-left:0}\n    .pp-topo .cod{font-size:21px;letter-spacing:0} .pp-botoes{flex-wrap:nowrap;align-items:stretch;margin:6px 0} .pp-botoes .pp-inteiro{max-width:88px;white-space:normal;line-height:1.2} .pp-botoes .pp-ver{flex:1 1 0;min-width:0;flex-wrap:wrap;row-gap:2px;white-space:normal} .pp-resumo{font-size:11.5px;margin-top:6px}\n'), 'o alto do card do prédio no celular: o "◂ Prédio inteiro" e o da lista LADO A LADO (o dono: "coloca lado a lado que salva espaço")');
    assert.ok(cel.includes("\n    .rk-pos-lista{padding:8px} .rk-item{gap:7px} .rk-nome{font-size:13px;line-height:1.25} .rk-item .etq-produto::before{content:'🏷️';font-size:15px} .rk-qtd{min-width:26px;font-size:18px}\n"), 'a lista do prédio no celular: o nome com espaço (o roteiro mede)');
    assert.ok(cel.includes('\n    .item.com-formas,.item.com-formas:first-of-type{margin-top:6px;padding:6px 7px} .item.com-formas .formas{gap:4px} .item.com-formas .formas>button{padding:6px 3px;font-size:12px}\n'), 'no celular estreito os três botões do produto continuam numa linha (o roteiro mede a 360 px)');
  }

  /* ═══ 02/12 (2) — MAIS DO "SEM EXAGERO": o zoom no canto do mapa, o histórico em duas linhas (com a foto e o EAN do estoque
     contado) e as 📖 Instruções abrindo pelo botão da barra de cima ═══ */
  { const b0 = HTML.indexOf('  /* 02/12 — SEM EXAGERO DE ESPAÇO'), b1 = HTML.indexOf('  /* 01/12 (11) — CELULAR MAIS ENXUTO.'), bloco = HTML.slice(b0, b1), cel = HTML.slice(b1, HTML.indexOf('</style>', b1));
    for (const r of ['#casaPlanta,#plantaProduto{position:relative}', '.pl-zoom{position:absolute;left:auto;right:10px;bottom:18px;z-index:6;flex-direction:column;gap:4px;width:auto;margin:0}',
      '.pl-zoom button{width:34px;min-width:0;height:32px;min-height:0;padding:0;font-size:16px;line-height:1;background:rgba(15,21,40,.92);box-shadow:0 2px 8px rgba(0,0,0,.45)}',
      '.hi-linha{margin-top:6px;padding:7px 10px}', '.hi-cab{align-items:center;gap:4px 10px;font-size:13.5px}', '.hi-cab .hi-tipo{margin-left:0;order:-1} .hi-cab .hi-quem{font-weight:600}',
      '.hi-cab .hi-cel{margin-top:0;font-size:13.5px;color:var(--texto)}', '.hi-prod{display:flex;align-items:center;gap:8px;margin-top:5px;font-weight:600;font-size:14px}',
      '.hi-prod .foto.mini{width:32px;height:32px}', '.hi-prod .hi-nome{min-width:0}', '.hi-prod .etq-produto{flex:none;margin:0;padding:3px 8px;min-height:0;font-size:12px}',
      '.instr:not([open]){display:none}',
      '.instr[open]{position:fixed;top:64px;right:16px;z-index:80;width:min(560px,calc(100vw - 32px));max-height:calc(100vh - 84px);overflow:auto;margin:0;box-shadow:0 18px 44px rgba(0,0,0,.6);border-color:var(--girassol)}',
      '.instr>summary small{display:none} .instr[open]>summary{position:sticky;top:0;background:var(--carta);z-index:1}']) {
      assert.ok(bloco.includes('\n  ' + r + '\n'), 'sem exagero (2), falta: ' + r);
    }
    for (const base of ['.pl-zoom{position:sticky;left:0;', '.pl-zoom button{min-width:44px;', '.hi-linha{margin-top:8px;', '.hi-cab{display:flex;', '.hi-cab .hi-quando{', '.hi-prod{margin-top:4px;', '.hi-cel{margin-top:3px;', '.instr{padding:0}', '.instr>summary small{margin-left:auto;']) {
      assert.ok(HTML.indexOf(base) >= 0 && HTML.indexOf(base) < b0, 'o bloco sem exagero antes de ' + base);
    }
    assert.ok(cel.includes("\n    .hi-cab,.hi-cab .hi-cel{font-size:12.5px} .hi-prod{gap:6px;font-size:13px;line-height:1.25} .hi-prod .etq-produto{padding:3px 7px;font-size:0}\n    .hi-prod .etq-produto::before{content:'🏷️';font-size:15px}\n") &&
      cel.includes('\n    .instr[open]{top:56px;right:8px;width:calc(100vw - 16px);max-height:calc(100vh - 72px)}\n'), 'o histórico e as instruções no celular');
    /* Codex #1069: o zoom é preso na moldura de ONDE o mapa está — e o mapa tem duas casas (plantaEm leva a área que rola,
       com os botões dentro, pra uma ou pra outra). Toda casa do plantaEm tem que ser moldura */
    { const pe = HTML.slice(HTML.indexOf('function plantaEm(onde){'), HTML.indexOf('function ajustarPlanta(){'));
      const casas = [...pe.matchAll(/\b(\w+) = \$\('(\w+)'\)/g)].filter((m) => new RegExp('\\? ' + m[1] + ' :|: ' + m[1] + ';').test(pe)).map((m) => '#' + m[2]).sort();
      assert.deepStrictEqual(casas, ['#casaPlanta', '#plantaProduto'], 'as casas do mapa no plantaEm');
      assert.ok(bloco.includes('\n  ' + casas.join(',') + '{position:relative}\n') && HTML.includes('<div id="plantaProduto"></div>') && HTML.includes('<div id="casaPlanta"><div id="plantaRolagem" class="pl-rolagem"><div class="pl-zoom"'), 'cada casa do mapa é a moldura dos botões do zoom'); }
    /* o zoom: os três botões, o "ver inteira" só com o ícone (o nome dele no aria-label e no title), ainda DENTRO da área que rola */
    assert.ok(HTML.includes('<div id="plantaRolagem" class="pl-rolagem"><div class="pl-zoom" role="group" aria-label="Zoom da planta"><button type="button" id="zoomMenos" data-acao="zoom" data-zoom="menos" aria-label="Diminuir a planta" title="Diminuir">−</button>' +
      '<button type="button" id="zoomMais" data-acao="zoom" data-zoom="mais" aria-label="Aumentar a planta" title="Aumentar">+</button><button type="button" id="zoomInteira" data-acao="zoom" data-zoom="inteira" aria-pressed="false" aria-label="Ver o mapa inteiro" title="Ver inteira">⤢</button></div><div id="planta" class="pl-quadro">'));
    /* as 📖 Instruções: o botão é o último da barra de cima e da lista do celular (04/12: antes só do 🚪 Sair); o quadro nasce
       fechado; o toque abre e fecha, fecha a lista do celular, e os botões dizem se está aberto; Esc fecha (menos com a caixa de
       confirmação na frente) */
    const A = require('../lib/checkout/painel/atalhos-galpao');
    /* (22/12 — o menu em grupos) três botões das instruções: o da lista do celular, o do Mais ▾ (notebook comum) e o da barra (janela larga) */
    assert.ok(HTML.split('data-acao="instrucoes" aria-controls="instrucoes"').length === 4 && HTML.split(A.BOTAO_INSTRUCOES).length === 2 && HTML.includes(A.BOTAO_INSTRUCOES.replace('<button type="button" ', '<button type="button" class="m-largo" ') + '<i aria-hidden="true"></i><button type="button" data-acao="sair" data-rotulo="1440"') &&
      HTML.includes(A.BOTAO_INSTRUCOES + '<button type="button" data-acao="sair" data-rotulo="1440"'), 'o botão das instruções por último (antes do Sair), na barra e na lista do celular');
    const t = montar(); await folga();
    const ins = t.el('instrucoes'), menu = { open: true };
    assert.ok(!ins.open && typeof ins.ouvintes.toggle === 'function');
    t.clicar({ acao: 'instrucoes' }); assert.strictEqual(ins.open, true, 'o toque abre');
    t.clicar({ acao: 'instrucoes' }, { closest: (s) => (s === 'details.atalhos-cel' ? menu : null) });
    assert.deepStrictEqual([ins.open, menu.open], [false, false], 'o toque de novo fecha; vindo da lista do celular, a lista fecha');
    t.clicar({ acao: 'instrucoes' }); t.ouvDoc.keydown({ key: 'a' }); assert.strictEqual(ins.open, true);
    t.ouvDoc.keydown({ key: 'Escape' }); assert.strictEqual(ins.open, false, 'Esc fecha');
    /* o 🕘 Histórico da tela leva a foto e o EAN do estoque contado (pelo SKU, sem diferença de maiúsculas) */
    const th = montar({ rotas: { '/localizacao-tudo': () => ({ ok: true, produtos: [{ sku: 'Lixa-80', nome: 'Lixa 80', ean: '789001', total: 1, locais: [{ endereco: 'A-02-03-01', qtd: 1 }] }] }),
      '/localizacao-historico': () => ({ ok: true, linhas: [{ id: 'h1', tipo: 'contagem', quando: '2026-12-01T22:37:00Z', quem: 'Diego', sku: 'lixa-80', nome: 'Lixa 80', celulas: [{ endereco: 'A-02-03-01', antes: 1, depois: 2 }] }], mais: false }) } }); await folga();
    th.clicar({ modo: 'historico' }); await folga();
    assert.ok(/<span class="hi-tipo">✏️ Contagem Total<\/span><span class="hi-quando">01\/12, 19:37<\/span><span class="hi-quem">por Diego<\/span><span class="hi-cel"><b class="cod">A-02-03-01<\/b> tinha <b>1<\/b> → ficou <b>2<\/b> <span class="hi-dif mais">\+1<\/span><\/span><\/div>/.test(th.el('hist').innerHTML) &&
      th.el('hist').innerHTML.includes('<span class="hi-nome">Lixa 80 <span class="ids"><span class="id">SKU lixa-80</span> <span class="id">· EAN 789001</span></span></span>') && th.el('hist').innerHTML.includes('data-ean="789001"'), th.el('hist').innerHTML);
  }

  /* 02/12 — os prédios que o admin ACRESCENTOU pelo painel (lib/galpao-planta-ajustes) não estão no desenho: vão numa fila
     embaixo dele, com o data-predio — tocar abre o card do prédio como no desenho; a cor de "tem coisa contada" e o aceso
     do aberto valem pra eles também */
  { const comNovo = P.ruas(); comNovo.find((x) => x.rua === 'B').impar.push({ codigo: 'B-21', rua: 'B', predio: 21, lado: 'impar', tipo: 'palete', niveis: 4, aptos: 2, posicoes: 8, novo: true });
    const t = montar({ rotas: { '/enderecos-planta': () => ({ ok: true, ruas: comNovo }), '/localizacao-tudo': () => ({ ok: true, produtos: [{ sku: 'N', nome: 'N', locais: [{ endereco: 'B-21-02-01', qtd: 3 }] }] }) } });
    await folga();
    assert.strictEqual(t.el('plantaNovos').innerHTML, require('../lib/checkout/painel/mapa-galpao').novosHtml(comNovo, []));
    assert.ok(t.el('plantaNovos').innerHTML.includes('<button type="button" class="pl-novo" data-predio="B-21"'));
    t.el('plantaNovos').ouvintes.click(toque({ predio: 'B-21' })); await folga();
    assert.deepStrictEqual([t.el('predio').hidden, vista(t)[0]], [false, 'B-21'], 'tocar na fila abre o card do prédio novo');
    assert.ok(/NÍVEL 04/.test(t.el('predio').innerHTML) && !/NÍVEL 05/.test(t.el('predio').innerHTML), 'com as medidas da planta mudada'); }

  /* ═══ 03/12 — O "EM PEDIDOS" SE COMPLETA SOZINHO. O dono, com o print do aviso antigo ("os pedidos no AGUARDANDO ainda estão
     chegando do Bling — bipe de novo daqui a pouco pra ver completo"): "isso nao faz sentido. Fala pra bipar de novo depois.
     Pq aparece isso?". Depois de uma atualização do sistema o AGUARDANDO é relido do Bling aos poucos; o aviso não pede nada
     e a tela mesma pergunta de novo a cada 30 s, trocando SÓ o "em pedidos" (o que a pessoa digita fica) ═══ */
  { let completo = false, falha = false, perguntas = 0;
    const filaDisco = () => (completo ? { atendido: 1, aguardando: 3, pedidos: 2 } : { atendido: 1, aguardando: 1, pedidos: 1, aguardando_incompleto: true });
    const ver = (p) => { perguntas++; if (falha) return { ok: false, erro: 'caiu' };
      return { ok: true, endereco: { codigo: decodeURIComponent(p.url.split('codigo=')[1]), tipo: 'palete', nivel: 1, apto: 2 },
        /* (a 2ª pergunta em diante devolve os produtos em outra ordem: cada um é achado pela dona + SKU, não pela posição na lista) */
        itens: [{ sku: 'LIXA-80', qtd: 2, fila: { atendido: 0, aguardando: 0, pedidos: 0 } }, { sku: 'DISCO-115', qtd: 7, fila: filaDisco() }][perguntas > 1 ? 'reverse' : 'slice']() }; };
    const t = montar({ rotas: { '/localizacao-ver': ver } }); await folga();
    const vivos = () => t.relogios.filter((r) => r.vivo);
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    const loc = t.el('local'), h = loc.innerHTML;
    assert.ok(h.includes('<div class="quem aviso-ag">⏳ conferindo no Bling os pedidos em AGUARDANDO — o "em pedidos" se atualiza sozinho</div>') && !/bipe de novo|bipar de novo/.test(h), 'o aviso não pede nada: ' + h.slice(h.indexOf('aviso'), h.indexOf('aviso') + 160));
    assert.ok(h.includes('<span class="fila" id="fila0" hidden></span>') && h.includes('<span class="fila" id="fila1">🛒 em pedidos: 2 (1 atendido · 1 aguardando — 1 pedido) · ainda conferindo o aguardando no Bling, pode ter mais</span>'), 'cada "em pedidos" com o lugar dele (vazio, escondido)');
    assert.deepStrictEqual(vivos().map((r) => r.ms), [30000], 'a tela pergunta de novo em 30 s');
    /* 30 s depois, ainda incompleto: troca só o texto (a posição não é redesenhada) e marca a próxima */
    const p0 = perguntas; loc.innerHTML = h + '<!-- o que a pessoa está digitando -->';
    await t.tique(); await folga();
    assert.deepStrictEqual([perguntas - p0, loc.innerHTML.endsWith('<!-- o que a pessoa está digitando -->'), loc.filhos['.aviso-ag'].removido || 0, vivos().length], [1, true, 0, 1], 'incompleto: só pergunta de novo');
    /* completou: o "em pedidos" novo no lugar, o aviso sai, para de perguntar */
    completo = true; await t.tique(); await folga();
    assert.deepStrictEqual([t.el('fila1').textContent, t.el('fila1').hidden, t.el('fila0').hidden, loc.filhos['.aviso-ag'].removido, vivos().length, loc.innerHTML.endsWith('<!-- o que a pessoa está digitando -->')],
      ['🛒 em pedidos: 4 (1 atendido · 3 aguardando — 2 pedidos)', false, true, 1, 0, true], 'completou: o número certo, sem o aviso, sem perguntar mais');
    /* saiu da posição antes dos 30 s: não pergunta mais por ela */
    completo = false; t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.strictEqual(vivos().length, 1);
    t.clicar({ acao: 'abrir-predio', predio: 'G-03' });
    const p1 = perguntas; await t.tique(); await folga();
    assert.strictEqual(perguntas, p1, 'saiu da tela: não pergunta');
    /* nunca completa (o Bling fora, a rede caindo): 20 vezes, e o aviso diz que pode faltar — sem pedir nada */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    falha = true;
    for (let i = 0; i < 25 && vivos().length; i++) { await t.tique(); await folga(); }
    assert.deepStrictEqual([perguntas - p1 - 1, vivos().length, loc.filhos['.aviso-ag'].textContent], [20, 0, '⚠️ não deu pra conferir todos os pedidos em AGUARDANDO no Bling — o "em pedidos" pode estar faltando algum'], 'desistiu depois de 20');
    /* redesenhada completa na mesma tela (depois de um lançamento): o relógio de antes sai */
    falha = false; completo = false; t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.strictEqual(vivos().length, 1);
    vm.runInContext("atual.itens.forEach((x) => { x.fila = { atendido: 1, aguardando: 3, pedidos: 2 }; }); desenharLocal();", t.caixa);
    assert.strictEqual(vivos().length, 0, 'redesenhada completa: não pergunta mais');
    /* a posição saiu da tela sem a vez mudar (não recarregou depois de um lançamento): a próxima pergunta para por aí */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    vm.runInContext('atual = null;', t.caixa); await t.tique(); await folga();
    assert.strictEqual(vivos().length, 0, 'sem a posição: não pergunta mais');
    /* sem nada incompleto: nem aviso nem relógio */
    falha = false; completo = true; t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.ok(!t.el('local').innerHTML.includes('aviso-ag') && vivos().length === 0, 'completo: nada'); }
  /* o mesmo no produto buscado: o "em pedidos" dele e o aviso dele */
  { let completo = false;
    const rp = Object.assign({}, rotasProduto, { '/localizacao-produto': () => ({ ok: true, sku: 'LIXA-80', total: 14, locais: PRODUTOS[0].locais,
      fila: completo ? { atendido: 2, aguardando: 1, pedidos: 2 } : { atendido: 2, aguardando: 0, pedidos: 1, aguardando_incompleto: true } }) });
    const t = montar({ rotas: rp }); await folga();
    t.el('fIr').value = 'LIXA-80'; t.caixa.ir(); await folga();
    const pr = t.el('produto');
    assert.ok(pr.innerHTML.includes('<span class="fila" id="filaProd">🛒 em pedidos: 2 (2 atendido — 1 pedido) · ainda conferindo o aguardando no Bling, pode ter mais</span><div class="quem aviso-ag">⏳ conferindo no Bling'), pr.innerHTML.slice(0, 600));
    assert.strictEqual(t.relogios.filter((r) => r.vivo).length, 1);
    /* (escondido o produto sem a vez mudar: para) */
    pr.hidden = true; await t.tique(); await folga();
    assert.strictEqual(t.relogios.filter((r) => r.vivo).length, 0, 'sem o produto: não pergunta mais');
    pr.hidden = false; t.el('fIr').value = 'LIXA-80'; t.caixa.ir(); await folga();
    const n1 = t.pedidos.filter((p) => p.caminho === '/localizacao-produto').length;
    completo = true; await t.tique(); await folga();
    assert.deepStrictEqual([t.pedidos.filter((p) => p.caminho === '/localizacao-produto').length - n1, t.pedidos[t.pedidos.length - 1].url.includes('/localizacao-produto?sku=LIXA-80'), t.el('filaProd').textContent, pr.filhos['.aviso-ag'].removido, t.relogios.filter((r) => r.vivo).length],
      [1, true, '🛒 em pedidos: 3 (2 atendido · 1 aguardando — 2 pedidos)', 1, 0], 'o produto: completou sozinho'); }

  /* ═══ 04/12 — O MAPEAMENTO SE ATUALIZA SOZINHO (o dono: "qdo a gte atualiza aqui, os funcionários tem q sair e entrar d novo pra
     atualizar a versão não? Ou tem alguma forma de desligar eles na hora? Senão eles vão ficar em versão antiga") ═══
     A página pergunta a versão do WMS no ar a cada minuto (com a tela à vista) e quando volta a ficar à vista; diferente da dela:
     livre → recarrega (uma vez por versão) e a posição aberta abre de novo; ocupada → o aviso; sem resposta → nada */
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    const minha = A.versaoId(), nova = A.versaoId() === 'abcdef123456' ? 'abcdef654321' : 'abcdef123456';
    assert.ok(/^[0-9a-f]{12}$/.test(minha) && HTML.includes('const WMS_VERSAO = ' + JSON.stringify(minha) + ';'), 'a página leva a versão dela (a marca — 11/12: automática): ' + minha);
    const comVersao = (v, extra) => montar(Object.assign({ rotas: { '/localizacao-versao': () => ({ ok: true, versao: v }) } }, extra || {}));
    const perguntar = async (t) => { await t.intervalos[0].f(); await folga(); };
    /* o relógio: um minuto, só com a tela à vista; e a volta à vista pergunta na hora */
    { const t = comVersao(minha); await folga();
      /* (04/12: o outro relógio da página é o do 👤 quem mais está na posição — vigiarPresenca) */
      assert.deepStrictEqual([t.intervalos.filter((x) => x.ms === 60000).length, t.intervalos[0].ms, t.pedidos.filter((p) => p.caminho === '/localizacao-versao').length], [1, 60000, 0], 'um relógio de um minuto; ao abrir não pergunta (a página acabou de vir)');
      await perguntar(t);
      assert.deepStrictEqual([t.pedidos.filter((p) => p.caminho === '/localizacao-versao').length, t.recargas.length, t.el('avisoVersao').hidden], [1, 0, true], 'a mesma versão: nada muda');
      t.caixa.document.visibilityState = 'hidden'; await perguntar(t);
      assert.strictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-versao').length, 1, 'com a tela escondida (celular bloqueado) não pergunta');
      t.caixa.document.visibilityState = 'visible'; t.ouvDoc.visibilitychange(); await folga();
      assert.strictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-versao').length, 2, 'voltou a ficar à vista: pergunta na hora'); }
    /* versão nova, tela livre: recarrega, lembrando a versão e a posição aberta */
    { const t = comVersao(nova, { rotas: { '/localizacao-versao': () => ({ ok: true, versao: nova }), '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'A-02-01-01', tipo: 'palete', nivel: 1, apto: 1 }, itens: [] }) } }); await folga();
      t.clicar({ acao: 'abrir', end: 'A-02-01-01' }); await folga();
      await perguntar(t);
      assert.deepStrictEqual([t.recargas.length, t.sessao.wms_recarregou_para, t.sessao.wms_reabrir], [1, nova, 'A-02-01-01'], 'versão nova com a tela livre: recarrega, e a posição aberta fica lembrada');
      await perguntar(t);
      assert.deepStrictEqual([t.recargas.length, t.el('avisoVersao').hidden, t.el('avisoVersaoTxt').textContent], [1, false, '🔄 Saiu versão nova do Mapeamento e ela não carregou sozinha — puxe a tela pra baixo (ou aperte F5)'],
        'recarregou e voltou a velha: não recarrega de novo — o aviso'); }
    /* a página que abre depois de se atualizar: a posição abre de novo, uma vez */
    { const t = comVersao(minha, { sessao: { wms_reabrir: 'A-02-01-01', wms_recarregou_para: minha }, rotas: { '/localizacao-versao': () => ({ ok: true, versao: minha }), '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'A-02-01-01', tipo: 'palete', nivel: 1, apto: 1 }, itens: [] }) } }); await folga();
      assert.deepStrictEqual([t.pedidos.filter((p) => p.caminho === '/localizacao-ver').map((p) => p.url.replace(/^\/[a-z-]+/, '')), 'wms_reabrir' in t.sessao], [['/localizacao-ver?codigo=A-02-01-01'], false], 'a posição que estava aberta abre de novo (e o lembrete sai)'); }
    { const t = comVersao(minha, { sessao: { wms_reabrir: '<img src=x>' } }); await folga();
      assert.strictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-ver').length, 0, 'o lembrete que não é posição não abre nada'); }
    /* ocupada: não recarrega — o aviso; o "Atualizar agora" recarrega na hora */
    for (const [nome, extra, antes] of [['um quadro de Contagem ou Mover aberto', { quadros: [true] }, null], ['a caixa de confirmação aberta', { perguntas: 'manual' }, 'caixa'], ['algo digitado num campo', {}, 'digitado']]) {
      const t = comVersao(nova, extra); await folga();
      if (antes === 'caixa') { t.caixa.perguntar({ tipo: 'atencao', titulo: 'x', html: 'x', sim: 'Sim', feito: () => {} }); }
      if (antes === 'digitado') { const c = t.el('qtdDigitada'); c.tagName = 'INPUT'; c.value = '12'; t.caixa.document.activeElement = c; }
      await perguntar(t);
      assert.deepStrictEqual([t.recargas.length, t.el('avisoVersao').hidden, t.el('avisoVersaoTxt').textContent], [0, false, '🔄 Saiu versão nova do Mapeamento — ela entra sozinha quando a tela ficar livre'], nome + ': não recarrega, avisa');
      t.clicar({ acao: 'atualizar-versao' }); await folga();
      assert.strictEqual(t.recargas.length, 1, nome + ': o "Atualizar agora" recarrega');
    }
    /* Codex #1125 — o que ficou pela metade numa parte que a tela ESCONDEU (o quadro aberto numa posição de onde a pessoa
       saiu; o campo dentro dela) não segura: senão a tela nunca ficava livre */
    for (const [nome, extra, antes] of [['um quadro aberto numa parte que a tela escondeu', { quadros: [false, false] }, null], ['um campo com algo digitado numa parte escondida', {}, 'escondido']]) {
      const t = comVersao(nova, extra); await folga();
      if (antes === 'escondido') { const c = t.el('qtdEscondida'); c.tagName = 'INPUT'; c.value = '12'; c.hidden = true; t.caixa.document.activeElement = c; }
      await perguntar(t);
      assert.strictEqual(t.recargas.length, 1, nome + ': não segura — recarrega');
    }
    /* Codex #1125 — um envio no ar (o apagar: a caixa JÁ fechou e a resposta ainda não chegou): ocupada; a resposta chegou, livre */
    { const t = montar({ segurar: (p) => p.caminho === '/localizacao-definir', rotas: { '/localizacao-versao': () => ({ ok: true, versao: nova }), '/localizacao-ver': verCod, '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }) } }); await folga();
      t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
      t.clicar({ acao: 'tirar' }, itemDe(0)); await folga();
      const envio = t.pedidos.find((p) => p.caminho === '/localizacao-definir');
      assert.ok(envio && envio.soltar && !t.caixaAberta(), 'o apagar foi mandado e a caixa fechou');
      await perguntar(t);
      assert.deepStrictEqual([t.recargas.length, t.el('avisoVersao').hidden], [0, false], 'o apagar no ar: não recarrega por cima da resposta — avisa');
      envio.soltar(); await folga(); await folga();
      await perguntar(t);
      assert.strictEqual(t.recargas.length, 1, 'a resposta chegou: a tela livre — recarrega'); }
    /* o produto escolhido pra lançar (o card com a quantidade a digitar): ocupada; o Cancelar, livre */
    { const t = montar({ rotas: { '/localizacao-versao': () => ({ ok: true, versao: nova }), '/localizacao-ver': verCod, '/buscar-produto': () => ({ ok: true, produto: { sku: 'LIXA-80', nome: 'Lixa 80' } }), '/contagem-saldo': () => ({ ok: true, saldo: 1 }) } }); await folga();
      t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
      t.el('fAdd').value = 'LIXA-80'; await t.caixa.buscarProduto(); await folga();
      assert.ok(t.el('escolha').innerHTML.includes('id="fQtd"'), 'o card de lançar na tela');
      await perguntar(t);
      assert.deepStrictEqual([t.recargas.length, t.el('avisoVersao').hidden], [0, false], 'o produto escolhido pra lançar: não recarrega — avisa');
      t.clicar({ acao: 'cancelar' }); await perguntar(t);
      assert.strictEqual(t.recargas.length, 1, 'cancelou: a tela livre — recarrega'); }
    /* o campo de bipar de cima guarda o último bipe: ele não deixa a tela ocupada */
    { const t = comVersao(nova); await folga(); t.el('fIr').tagName = 'INPUT'; t.el('fIr').value = 'LIXA-80'; t.caixa.document.activeElement = t.el('fIr');
      await perguntar(t); assert.strictEqual(t.recargas.length, 1, 'o bipe guardado no campo de cima não segura a versão'); }
    /* sem o armazenamento da aba: não recarrega sozinha (não saberia que já tentou) — o aviso pra recarregar */
    { const t = comVersao(nova, { sessao: 'bloqueado' }); await folga(); await perguntar(t);
      assert.deepStrictEqual([t.recargas.length, t.el('avisoVersaoTxt').textContent], [0, '🔄 Saiu versão nova do Mapeamento — puxe a tela pra baixo (ou aperte F5) pra atualizar'], 'sem o armazenamento: só o aviso'); }
    /* sem resposta, erro ou a sessão caída: nada muda (e não recarrega por cima do que a pessoa digita) */
    for (const [nome, rota] of [['sem resposta', () => { throw new TypeError('Failed to fetch'); }], ['resposta sem versão', () => ({ ok: true })]]) {
      const t = montar({ rotas: { '/localizacao-versao': rota } }); await folga(); await perguntar(t);
      assert.deepStrictEqual([t.recargas.length, t.el('avisoVersao').hidden], [0, true], nome + ': nada muda'); }
    { const t = comVersao(minha); await folga();
      t.caixa.fetch = async () => ({ ok: false, status: 401, json: async () => ({ ok: false, erro: 'Sessão necessária. Faça login.' }) });
      await perguntar(t); await t.tique();
      assert.strictEqual(t.recargas.length, 0, 'a sessão caída: esta pergunta não recarrega (quem leva pra tela de entrar é a próxima ação)'); }
    /* a versão que volta a ser a da página (desfizeram a subida): o aviso sai */
    { let v = nova; const t = montar({ rotas: { '/localizacao-versao': () => ({ ok: true, versao: v }) }, quadros: [true] }); await folga(); await perguntar(t);
      assert.strictEqual(t.el('avisoVersao').hidden, false); v = minha; await perguntar(t);
      assert.strictEqual(t.el('avisoVersao').hidden, true, 'a versão voltou a ser a da página: o aviso sai'); }
    /* o aviso na página e o estilo */
    assert.ok(HTML.includes('<div id="avisoVersao" role="status" hidden><span id="avisoVersaoTxt"></span><button type="button" data-acao="atualizar-versao">🔄 Atualizar agora</button></div>') &&
      HTML.includes('  #avisoVersao[hidden]{display:none}\n'), 'o aviso no alto (escondido quando não há)'); }

  /* ═══ 04/12 — O ESTOQUE CONTADO A CADA TOQUE (o dono: "eu conseguir abrir aqui no meu celular selecionar tipo A-02, e ver o
     q tem no porta paletes de forma atualizada. Pq se o estoquista subiu algo 1 minuto atrás, já tem q refletir aqui pra mim
     … na pesquisa no clique, já atualizar, sem eu ter q dar refresh"). O estoquista lança noutro celular (o servidor muda): o
     toque traz, sem recarregar a página ═══ */
  { const comDisco = (n) => PRODUTOS.map((p) => (p.sku !== 'DISCO-115' ? p : Object.assign({}, p, { total: n + 4, locais: [{ endereco: 'A-02-01-02', qtd: n }, { endereco: 'G-03-02-01', qtd: 3 }, { endereco: 'A-02-05-02', qtd: 1 }] })));
    const tudos = (t) => t.pedidos.filter((p) => p.caminho === '/localizacao-tudo').length;
    /* cada pedido leva o estoque do servidor NA HORA em que foi feito (p.estoque), pra soltar fora de ordem */
    const mundo = (extra) => { const m = { estoque: PRODUTOS, segura: false, falha: false };
      m.t = montar(Object.assign({ segurar: (p) => { p.estoque = m.estoque; p.falha = m.falha; return m.segura && p.caminho === '/localizacao-tudo'; },
        rotas: Object.assign({}, rotasProduto, { '/localizacao-tudo': (p) => (p.falha ? { ok: false, erro: 'caiu' } : { ok: true, produtos: p.estoque }), '/localizacao-ver': verCod }) }, extra || {}));
      return m; };
    const presos = (t) => t.pedidos.filter((p) => p.caminho === '/localizacao-tudo' && p.soltar && !p.solto);
    const soltar = async (p) => { p.solto = true; p.soltar(); await folga(); };
    /* o prédio: desenha na hora com o que tinha; a resposta nova corrige */
    { const m = mundo(), t = m.t; await folga();
      t.caixa.abrirPredio('A-02'); await folga();
      assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 20 un.'), 'o A-02 de antes');
      m.estoque = comDisco(12); const n0 = tudos(t);
      t.caixa.abrirPredio('A-02');
      assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 20 un.'), 'o toque desenha na hora, com o que tinha');
      await folga();
      assert.deepStrictEqual([tudos(t) - n0, t.el('predio').innerHTML.includes('3 SKUs · 25 un.'), t.plBotoes.find((b) => b.dataset.predio === 'A-02').classes.has('tem')], [1, true, true], 'a resposta chegou: o A-02 com o lançamento do outro celular');
      /* nada mudou no servidor: pede, mas não redesenha (sem piscar; o foco fica onde estava) */
      let trocas = 0; t.el('predio').aoTrocar = () => { trocas++; };
      t.caixa.abrirPredio('A-02'); const tr0 = trocas; await folga();
      assert.deepStrictEqual([tr0, trocas], [1, 1], 'a mesma coisa: o card não é redesenhado de novo');
      /* cada toque que mostra o estoque contado pede o de agora: a rua, a posição, o produto e as abas do estoque */
      const pede = async (nome, fazer, quantos) => { const n = tudos(t); await fazer(); await folga(); assert.strictEqual(tudos(t) - n, quantos, nome); };
      await pede('a rua', () => t.el('mapa').ouvintes.click(toque({ grupo: 'A:todos' })), 1);
      await pede('a posição', () => t.clicar({ acao: 'abrir', end: 'A-02-01-02' }), 1);
      await pede('o produto', () => { t.el('fIr').value = 'LIXA-80'; return t.caixa.ir(); }, 1);
      for (const md of ['planta', 'mapa', 'escolher', 'tudo']) await pede('a aba ' + md, () => t.clicar({ modo: md }), 1);
      for (const md of ['bipar', 'historico']) await pede('a aba ' + md + ' não mostra o estoque contado: não pede', () => t.clicar({ modo: md }), 0);
      await pede('o ◀ ▶ (andar pro prédio vizinho)', () => t.caixa.andarPredio('A-03', 'frente'), 1); }
    /* fora de ordem: a resposta de um toque que chega antes da do seguinte já entra; a mais velha que chega depois, não */
    { const m = mundo(), t = m.t; await folga(); t.caixa.abrirPredio('A-02'); await folga();
      m.segura = true;
      m.estoque = comDisco(12); t.caixa.abrirPredio('A-02');
      m.estoque = comDisco(30); t.caixa.abrirPredio('A-02');
      const [p1, p2] = presos(t);
      await soltar(p1);
      assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 25 un.'), 'a do 1º toque chegou primeiro: já entra (não espera a outra)');
      await soltar(p2);
      assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 43 un.'), 'a do 2º toque: a mais nova');
      m.estoque = comDisco(12); t.caixa.abrirPredio('A-02'); m.estoque = comDisco(50); t.caixa.abrirPredio('A-02');
      const [q1, q2] = presos(t);
      await soltar(q2); await soltar(q1);
      assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 63 un.'), 'a mais velha chegou depois: não passa por cima da nova');
      /* o erro de um toque com outro mais novo no ar não tira os números (o mais novo ainda pode dar certo) */
      m.falha = true; t.caixa.abrirPredio('A-02'); m.falha = false; m.estoque = comDisco(12); t.caixa.abrirPredio('A-02');
      const [r1, r2] = presos(t);
      await soltar(r1);
      assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 63 un.') && t.el('avisoTudo').hidden, 'o 1º falhou com o 2º no ar: os números ficam, sem o aviso');
      await soltar(r2);
      assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 25 un.') && t.el('avisoTudo').hidden, 'o 2º chegou: o de agora'); }
    /* um lançamento DESTA página: a resposta de um toque pedida ANTES dele não entra (é de antes do lançamento); os "outros
       locais" da posição ficam escondidos até a de depois do lançamento chegar */
    { const m = mundo(), t = m.t; await folga(); t.caixa.abrirPredio('A-02'); await folga();
      m.segura = true;
      m.estoque = comDisco(12); t.caixa.abrirPredio('A-02');
      m.estoque = comDisco(30); t.caixa.carregarTudo();   /* (o recarregar de depois de um lançamento) */
      const [p1, p2] = presos(t);
      await soltar(p1);
      assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 20 un.') && !t.el('predio').innerHTML.includes('25 un.'), 'a do toque de antes do lançamento: não entra');
      await soltar(p2);
      assert.ok(t.el('predio').innerHTML.includes('3 SKUs · 43 un.'), 'a de depois do lançamento: entra'); }
    /* o toque que não carregou: como sempre, os números saem e fica o aviso com o Tentar de novo (nunca o número velho) */
    { let falha = false; const t = montar({ rotas: { '/localizacao-tudo': () => (falha ? { ok: false, erro: 'caiu' } : { ok: true, produtos: PRODUTOS }) } }); await folga();
      t.caixa.abrirPredio('A-02'); await folga(); falha = true;
      t.caixa.abrirPredio('A-02'); await folga();
      assert.ok(!t.el('predio').innerHTML.includes('20 un.') && !t.el('avisoTudo').hidden && t.el('avisoTudo').innerHTML.startsWith('⚠️ o estoque contado não carregou (caiu)'), 'não carregou: sem os números, com o aviso'); }
    /* a tela que volta a ficar à vista (desbloqueou o celular) pede o de agora — direto, sem o api(): sem rede ou com a sessão
       caída fica como estava (não recarrega a página por cima do que a pessoa faz; a próxima ação dela é que leva pra entrar) */
    { const m = mundo(), t = m.t; await folga(); t.caixa.abrirPredio('A-02'); await folga();
      m.estoque = comDisco(12); const n0 = tudos(t);
      t.caixa.document.visibilityState = 'visible'; t.ouvDoc.visibilitychange(); await folga();
      assert.deepStrictEqual([tudos(t) - n0, t.el('predio').innerHTML.includes('3 SKUs · 25 un.')], [1, true], 'voltou à vista: o A-02 de agora');
      const fetchBom = t.caixa.fetch;
      t.caixa.fetch = async () => ({ ok: false, status: 401, json: async () => ({ ok: false, erro: 'Sessão necessária. Faça login.' }) });
      t.ouvDoc.visibilitychange(); await folga(); await t.tique(); await folga();
      assert.deepStrictEqual([t.recargas.length, t.el('predio').innerHTML.includes('3 SKUs · 25 un.'), t.el('avisoTudo').hidden], [0, true, true], 'a sessão caída: fica como estava, sem recarregar a página');
      t.caixa.fetch = async () => { throw new TypeError('Failed to fetch'); };
      t.ouvDoc.visibilitychange(); await folga();
      assert.deepStrictEqual([t.el('predio').innerHTML.includes('3 SKUs · 25 un.'), t.el('avisoTudo').hidden], [true, true], 'sem rede: fica como estava');
      /* com o recarregar de um lançamento no ar, a resposta dele já vem: não pede outro */
      t.caixa.fetch = fetchBom; m.segura = true; t.caixa.carregarTudo(); const n1 = tudos(t);
      t.ouvDoc.visibilitychange(); await folga();
      assert.strictEqual(tudos(t) - n1, 0, 'o lançamento recarregando: não pede de novo'); } }

  /* ═══ 04/12 — 👤 QUEM MAIS ESTÁ NESTA POSIÇÃO (o dono: "igual no checkout offline, se já tem 1 funcionário fazendo um
     pedido, aparece quem tá fazendo, quem tá nele. Tipo se o Lucas for contar o A-01-01-01 e tiver com a posição aberta, e o
     Adriano depois for tb contar essa posição, mostra pro Adriano q o Lucas tá lá"). A rota e a memória: scripts/teste-galpao-
     localizacao.js e scripts/teste-galpao-presenca.js ═══ */
  { const avisos = (t) => t.pedidos.filter((p) => p.caminho === '/localizacao-presenca').map((p) => p.corpo);
    const relogioPres = (t) => t.intervalos.find((x) => x.ms === 15000);
    let outros = [];
    const t = montar({ rotas: Object.assign({}, rotasProduto, { '/localizacao-ver': verCod, '/localizacao-presenca': (p) => (p.corpo.sair ? { ok: true } : { ok: true, codigo: p.corpo.codigo, outros }) }) }); await folga();
    const linha = () => [t.el('local').innerHTML.includes('<div id="quemMais" class="quem-mais" role="status" hidden></div>'), t.el('quemMais').hidden, t.el('quemMais').innerHTML];
    assert.ok(relogioPres(t), 'o relógio da presença (15 s)');
    /* abriu a posição: avisa; ninguém mais, a linha escondida */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.deepStrictEqual([avisos(t), linha()], [[{ codigo: 'A-02-01-02' }], [true, true, '']], 'abriu: avisou; sozinho, sem a linha');
    /* o Lucas também está lá (o próximo aviso traz): a linha no alto do card */
    outros = [{ quem: 'Lucas', ha_min: 0 }];
    for (let i = 0; i < 2; i++) await relogioPres(t).f();
    await folga();
    assert.strictEqual(avisos(t).length, 1, 'os 2 primeiros tiques (30 s) não avisam de novo');
    await relogioPres(t).f(); await folga();
    assert.deepStrictEqual([avisos(t).length, t.el('quemMais').hidden, t.el('quemMais').innerHTML], [2, false, '👤 <b>Lucas</b> está nesta posição agora'], 'o 3º tique (45 s) reavisa: o Lucas');
    /* abriu há uns minutos; dois; o nome escapado */
    outros = [{ quem: 'Lucas', ha_min: 3 }];
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.strictEqual(t.el('quemMais').innerHTML, '👤 <b>Lucas</b> está nesta posição agora (abriu há 3 min)');
    outros = [{ quem: 'Lucas', ha_min: 3 }, { quem: 'Adriano', ha_min: 0 }, { quem: '<i>Bia</i>', ha_min: 0 }];
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.strictEqual(t.el('quemMais').innerHTML, '👤 <b>Lucas</b>, <b>Adriano</b> e <b>&lt;i&gt;Bia&lt;/i&gt;</b> estão nesta posição agora', 'três, com o nome escapado');
    /* o card redesenhado (depois de um lançamento) continua com a linha — o navegador troca o card inteiro: a linha nasce
       vazia e escondida, como na marcação */
    outros = [{ quem: 'Lucas', ha_min: 0 }];
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    t.el('local').aoTrocar = () => { t.el('quemMais').innerHTML = ''; t.el('quemMais').hidden = true; };
    t.caixa.desenharLocal();
    t.el('local').aoTrocar = null;
    assert.deepStrictEqual([t.el('quemMais').hidden, t.el('quemMais').innerHTML], [false, '👤 <b>Lucas</b> está nesta posição agora'], 'redesenhou: a linha continua');
    /* outra posição: avisa a nova (o servidor tira da anterior); a resposta velha não pinta a nova */
    const n0 = avisos(t).length;
    t.clicar({ acao: 'abrir', end: 'A-02-03-01' }); await folga();
    assert.deepStrictEqual(avisos(t).slice(n0), [{ codigo: 'A-02-03-01' }], 'outra posição: avisa a nova');
    /* com o celular bloqueado: não avisa */
    t.caixa.document.visibilityState = 'hidden'; const n1 = avisos(t).length;
    for (let i = 0; i < 6; i++) await relogioPres(t).f();
    await folga();
    assert.strictEqual(avisos(t).length, n1, 'com a tela escondida: não avisa');
    /* voltou à vista: avisa na hora */
    t.caixa.document.visibilityState = 'visible'; t.ouvDoc.visibilitychange(); await folga();
    assert.deepStrictEqual(avisos(t).slice(n1), [{ codigo: 'A-02-03-01' }], 'voltou à vista: avisa na hora');
    /* saiu da posição (foi pro prédio): avisa NA HORA que saiu (04/12 — antes, no próximo tique), e só uma vez */
    const n2 = avisos(t).length; t.caixa.abrirPredio('A-02'); await folga();
    assert.deepStrictEqual(avisos(t).slice(n2), [{ sair: true }], 'saiu da posição: avisa na hora');
    await relogioPres(t).f(); await relogioPres(t).f(); await folga();
    assert.deepStrictEqual(avisos(t).slice(n2), [{ sair: true }], 'e só uma vez');
    /* a rua, o produto e o fechar também avisam na hora */
    for (const [nome, sair] of [['a rua', () => t.el('mapa').ouvintes.click(toque({ grupo: 'A:todos' }))], ['o produto', () => { t.el('fIr').value = 'LIXA-80'; return t.caixa.ir(); }], ['fechar', () => t.caixa.fecharVista()]]) {
      t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga(); const k = avisos(t).length;
      await sair(); await folga();
      assert.deepStrictEqual(avisos(t).slice(k)[0], { sair: true }, nome + ': avisa na hora que saiu');
    }
    /* o celular bloqueado (outro app): sai na hora; desbloqueou, avisa de novo */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga(); const k2 = avisos(t).length;
    t.caixa.document.visibilityState = 'hidden'; t.ouvDoc.visibilitychange(); await folga();
    assert.deepStrictEqual(avisos(t).slice(k2), [{ sair: true }], 'bloqueou: saiu na hora');
    t.caixa.document.visibilityState = 'visible'; t.ouvDoc.visibilitychange(); await folga();
    assert.deepStrictEqual(avisos(t).slice(k2), [{ sair: true }, { codigo: 'A-02-01-02' }], 'desbloqueou: está de novo na posição');
    /* fechou a página: avisa na hora (abriu outra posição antes) */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga(); const n3 = avisos(t).length;
    t.ouvJan.pagehide(); await folga();
    assert.deepStrictEqual(avisos(t).slice(n3), [{ sair: true }], 'fechou a página: avisa que saiu');
    /* a posição que sai da tela por outro caminho (abrir a lista de todos os produtos fecha a posição — fecharPosicao): o
       relógio da presença avisa que saiu */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga(); const n4 = avisos(t).length;
    t.caixa.fecharPosicao(); await relogioPres(t).f(); await folga();
    assert.deepStrictEqual(avisos(t).slice(n4), [{ sair: true }], 'a posição saiu da tela por outro caminho: o relógio avisa que saiu');
  }
  /* a resposta que chega DEPOIS de a pessoa sair da posição não pinta nada; sem rede ou com a sessão caída: a linha fica como
     estava e nada recarrega a página */
  { let segura = false, outros = [{ quem: 'Lucas', ha_min: 0 }];
    const t = montar({ segurar: (p) => segura && p.caminho === '/localizacao-presenca', rotas: { '/localizacao-ver': verCod, '/localizacao-presenca': (p) => (p.corpo.sair ? { ok: true } : { ok: true, outros }) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.strictEqual(t.el('quemMais').innerHTML, '👤 <b>Lucas</b> está nesta posição agora');
    segura = true;
    t.clicar({ acao: 'abrir', end: 'A-02-03-01' }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    const [p1, p2] = t.pedidos.filter((p) => p.caminho === '/localizacao-presenca' && p.soltar);
    outros = [{ quem: 'Adriano', ha_min: 0 }]; p1.soltar(); await folga();
    assert.deepStrictEqual([t.el('quemMais').hidden, t.el('quemMais').innerHTML], [true, ''], 'a resposta da posição de antes não pinta a de agora');
    outros = [{ quem: 'Bia', ha_min: 0 }]; p2.soltar(); await folga();
    assert.strictEqual(t.el('quemMais').innerHTML, '👤 <b>Bia</b> está nesta posição agora', 'a da posição de agora, sim');
    /* na MESMA posição: o reaviso de antes que chega depois do aviso mais novo não passa por cima dele */
    await t.intervalos.find((x) => x.ms === 15000).f();   /* (com mais alguém na posição, cada tique avisa — 04/12 (2)) */
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    const [q1, q2] = t.pedidos.filter((p) => p.caminho === '/localizacao-presenca' && p.soltar && p !== p1 && p !== p2);
    outros = [{ quem: 'Bia', ha_min: 1 }]; q2.soltar(); await folga();
    outros = [{ quem: 'Adriano', ha_min: 0 }]; q1.soltar(); await folga();
    assert.strictEqual(t.el('quemMais').innerHTML, '👤 <b>Bia</b> está nesta posição agora (abriu há 1 min)', 'a resposta mais velha não passa por cima da nova');
    segura = false;
    /* o reaviso (45 s) com a sessão caída ou sem rede: a linha fica, e nada recarrega a página por cima */
    const relogioPres = t.intervalos.find((x) => x.ms === 15000);
    for (const f of [async () => ({ ok: false, status: 401, json: async () => ({ ok: false, erro: 'Sessão necessária. Faça login.' }) }), async () => { throw new TypeError('Failed to fetch'); }]) {
      t.caixa.fetch = f;
      for (let i = 0; i < 3; i++) await relogioPres.f();
      await folga(); await t.tique(); await folga();
      assert.deepStrictEqual([t.recargas.length, t.el('quemMais').innerHTML], [0, '👤 <b>Bia</b> está nesta posição agora (abriu há 1 min)'], 'sem resposta boa: a linha fica, nada recarrega');
    } }

  /* ═══ 04/12 (2) — A POSIÇÃO QUE ESTÁ COM OUTRA PESSOA (o dono: "aparecer pro Adriano um quadro, caso quiser lançar, retire
     Lucas da posição, Confirma? Aí ele bate OK, o Lucas é desprendido da posição. O lucas recebe o aviso q saiu foi chutado da
     posção pelo Adriano"; o Mover pela busca do produto e o ↩️ Desfazer perguntam também). As regras no servidor:
     scripts/teste-galpao-presenca.js e scripts/teste-galpao-localizacao.js ═══ */
  { const est = { pres: { outros: [{ quem: 'Lucas', ha_min: 0 }], dono: false, dono_quem: 'Lucas', tirado_por: null } }, defs = [], movs = [], desfs = [];
    const recusa = (cod) => ({ ok: false, ocupada: [{ codigo: cod, quem: 'Lucas' }], erro: cod + ' está com Lucas — pra lançar, tire ele da posição (nada foi gravado)' });
    const t = montar({ perguntas: 'manual', rotas: Object.assign({}, rotasProduto, { '/localizacao-ver': verCod,
      '/localizacao-presenca': (p) => (p.corpo.sair ? { ok: true } : Object.assign({ ok: true, codigo: p.corpo.codigo }, est.pres)),
      '/localizacao-definir': (p) => { defs.push(p.corpo); return p.corpo.tirar ? { ok: true, bling: { ok: true, localizacao: 'x' } } : recusa(p.corpo.codigo); },
      '/localizacao-desfazer': (p) => { if (!p.corpo) return { ok: true, ultimo: null, lista: [] }; desfs.push(p.corpo); return p.corpo.tirar ? { ok: true, desfeito: true, sku: 'DISCO-115', locais: [], bling: { ok: true, localizacao: 'x' } } : recusa('A-02-01-02'); },
      '/localizacao-mover': (p) => { movs.push(p.corpo); return p.corpo.tirar ? { ok: true, de: { endereco: p.corpo.de, qtd: 1 }, para: { endereco: p.corpo.para, qtd: 1 }, bling: { ok: true, localizacao: 'x' } } : recusa(p.corpo.para); } }) }); await folga();
    t.el('caixa').hidden = true;
    const cx = () => [t.caixaAberta(), t.el('caixaTit').textContent, t.el('caixaSim').textContent];
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    assert.deepStrictEqual([t.el('quemMais').hidden, t.el('quemMais').innerHTML], [false, '👤 <b>Lucas</b> está com esta posição. Pra lançar, tire-o.'], 'o Adriano vê que ela é do Lucas');
    /* a ✏️ Contagem Total: o servidor recusa → a caixa pergunta; Cancelar = nada gravado, dito no formulário */
    const sb = () => t.el('local').querySelector('.item[data-i="0"] .sub');
    sb().querySelector('.qmasterN').checked = true; sb().querySelector('.qc').value = '5';
    let g = t.caixa.gravarContei(0); await folga();
    assert.deepStrictEqual([defs.length, cx()], [1, [true, '👤 A-02-01-02 está com Lucas', '👤 Sim, tirar Lucas']], 'recusado: a caixa pergunta se tira o Lucas');
    assert.ok(t.el('caixaTxt').innerHTML === '<p>Pra lançar, você tira <b>Lucas</b> da posição — ele recebe um aviso. <b>Confirma?</b></p>', t.el('caixaTxt').innerHTML);
    t.el('caixaNao').ouvintes.click(); await folga();   /* (antes de esperar o envio: o Cancelar tem que encerrar ele) */
    assert.deepStrictEqual([defs.length, sb().querySelector('[data-mc]').textContent], [1, '⚠️ nada foi gravado — A-02-01-02 continua com Lucas'], 'Cancelar: nada gravado (não mandou de novo)');
    await g;
    /* Sim: manda de novo, tirando AQUELE Lucas; a linha 👤 pede de novo (a posição agora é do Adriano) */
    const p0 = t.pedidos.filter((p) => p.caminho === '/localizacao-presenca').length;
    sb().querySelector('.qmasterN').checked = true; sb().querySelector('.qc').value = '5';
    g = t.caixa.gravarContei(0); await folga();
    est.pres = { outros: [{ quem: 'Lucas', ha_min: 0 }], dono: true, dono_quem: null, tirado_por: null };
    t.el('caixaSim').ouvintes.click(); await g; await folga();
    assert.deepStrictEqual([defs.length, defs[2].tirar, defs[2].qtd], [3, [{ codigo: 'A-02-01-02', quem: 'Lucas' }], 5], 'Sim: mandou de novo, tirando o Lucas');
    assert.ok(t.pedidos.filter((p) => p.caminho === '/localizacao-presenca').length > p0 && t.el('quemMais').innerHTML === '👤 <b>Lucas</b> está nesta posição agora', 'a linha de agora: a posição é do Adriano, o Lucas só olhando');
    /* o Mover pela busca do produto (o destino com o Lucas) pergunta também */
    est.pres = { outros: [], dono: true, dono_quem: null, tirado_por: null };
    t.el('fIr').value = 'LIXA-80'; await t.caixa.ir(); await folga();
    t.clicar({ acao: 'mover-prod', l: '0' });
    const s0 = t.el('produto').querySelector('.lugar[data-l="0"] .sub');
    s0.querySelector('.para').value = 'G-03-04-01'; s0.querySelector('.q').value = '1';
    t.clicar({ acao: 'salvar-mp', l: '0' });
    assert.deepStrictEqual([movs.length, cx()[1]], [0, '➡️ Mover este produto?'], 'o Mover da busca pergunta antes, como sempre');
    const mv = t.el('caixaSim').ouvintes.click(); await folga();
    assert.deepStrictEqual([movs.length, cx()[1]], [1, '👤 G-03-04-01 está com Lucas'], 'o Mover da busca: o destino com o Lucas pergunta');
    t.el('caixaSim').ouvintes.click(); await mv; await folga();
    assert.deepStrictEqual([movs.length, movs[1].tirar, movs[1].para], [2, [{ codigo: 'G-03-04-01', quem: 'Lucas' }], 'G-03-04-01'], 'confirmou: moveu tirando o Lucas');
    /* os outros lançamentos da posição perguntam do mesmo jeito: 🗑️ Deletar, ➡️ Mover, ➕ Lançar e o ↩️ Desfazer */
    const tirando = async (nome, rota, fazer, antes) => {
      const lista = rota === '/localizacao-mover' ? movs : rota === '/localizacao-desfazer' ? desfs : defs, n = lista.length;
      const fim = fazer(); await folga();
      if (antes) { assert.strictEqual(cx()[1], antes, nome + ': a pergunta de sempre antes'); t.el('caixaSim').ouvintes.click(); await folga(); }
      assert.deepStrictEqual([lista.length - n, cx()[0], /^👤 .* está com Lucas$/.test(cx()[1])], [1, true, true], nome + ': recusado, a caixa pergunta se tira o Lucas');
      t.el('caixaSim').ouvintes.click(); await fim; await folga();
      assert.deepStrictEqual([lista.length - n, lista[lista.length - 1].tirar && lista[lista.length - 1].tirar[0].quem], [2, 'Lucas'], nome + ': confirmou, mandou de novo tirando o Lucas');
    };
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    await tirando('o 🗑️ Deletar', '/localizacao-definir', () => t.clicar({ acao: 'tirar' }, itemDe(0)), '🗑️ Apagar TUDO deste produto nesta posição?');
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    await tirando('o ➡️ Mover da posição', '/localizacao-mover', () => { t.clicar({ acao: 'abrirm' }, itemDe(0)); const s1 = subDe(t, 0); s1.querySelector('.para').value = 'G-03-02-01'; s1.querySelector('.qm').value = '1'; return t.clicar({ acao: 'salvarm' }, itemDe(0)) || Promise.resolve(); }, '➡️ Mover este produto?');
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    t.el('fAdd').value = 'LIXA-80'; await t.caixa.buscarProduto(); await folga();
    await tirando('o ➕ Lançar', '/localizacao-definir', () => { t.el('fMasterN').checked = true; t.el('fQtd').value = '2'; return t.caixa.lancar(); });
    await tirando('o ↩️ Desfazer', '/localizacao-desfazer', () => t.caixa.desfazer({ id: 'L9', tipo: 'contagem', sku: 'DISCO-115', celulas: [{ endereco: 'A-02-01-02', antes: 7, depois: 5 }] })); }
  /* o Lucas: o aviso de quem tirou ele, os números de agora (sem mexer no que ele faz) e o tique a cada 15 s */
  { const est = { pres: { outros: [], dono: true, dono_quem: null, tirado_por: null } };
    let qtd = 7;
    const t = montar({ rotas: { '/localizacao-ver': (p) => ({ ok: true, endereco: { codigo: 'A-02-01-02', tipo: 'palete', nivel: 1, apto: 2 }, itens: [{ sku: 'DISCO-115', qtd, fila: {} }] }),
      '/localizacao-presenca': (p) => (p.corpo.sair ? { ok: true } : Object.assign({ ok: true, codigo: p.corpo.codigo }, est.pres)) } }); await folga();
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    const tique = async () => { await t.intervalos.find((x) => x.ms === 15000).f(); await folga(); };
    const avisos = () => t.pedidos.filter((p) => p.caminho === '/localizacao-presenca').length;
    let n = avisos(); await tique();
    assert.strictEqual(avisos(), n, 'sozinho e dono: o tique (15 s) não avisa');
    /* o Adriano tirou ele e lançou (12): o aviso, e a posição de agora */
    est.pres = { outros: [{ quem: 'Adriano', ha_min: 0 }], dono: false, dono_quem: 'Adriano', tirado_por: 'Adriano' }; qtd = 12;
    for (let i = 0; i < 3; i++) await tique();
    assert.deepStrictEqual([t.el('quemMais').hidden, t.el('quemMais').innerHTML], [false, '🚪 <b>Adriano</b> o tirou da posição. Pra lançar, tire-o.'], 'o aviso de quem tirou');
    assert.ok(t.el('local').innerHTML.includes('<span class="np-n">1 produto · 12 un.</span>'), 'os números de agora (12)');
    /* o aviso fica enquanto a posição não volta (o servidor só manda uma vez); com outra pessoa, o tique avisa sempre */
    est.pres = { outros: [{ quem: 'Adriano', ha_min: 0 }], dono: false, dono_quem: 'Adriano', tirado_por: null };
    n = avisos(); await tique();
    assert.deepStrictEqual([avisos() - n, t.el('quemMais').innerHTML], [1, '🚪 <b>Adriano</b> o tirou da posição. Pra lançar, tire-o.'], 'a cada tique, e o aviso fica');
    /* quem tirou ele já saiu e outra pessoa pegou: diz as duas coisas, curto */
    est.pres = { outros: [{ quem: 'Bia', ha_min: 0 }], dono: false, dono_quem: 'Bia', tirado_por: null };
    await tique();
    assert.strictEqual(t.el('quemMais').innerHTML, '🚪 <b>Adriano</b> o tirou da posição. Agora <b>Bia</b> está com ela. Pra lançar, tire-o.', 'tirado pelo Adriano, agora com a Bia');
    /* o Adriano saiu: a posição volta pro Lucas, a linha some */
    est.pres = { outros: [], dono: true, dono_quem: null, tirado_por: null };
    await tique();
    assert.deepStrictEqual([t.el('quemMais').hidden, t.el('quemMais').innerHTML], [true, ''], 'voltou pra ele: sem a linha');
    /* mexeram pelo Mover da busca (sem estar na posição): ele continua dono, e sabe quem lançou */
    est.pres = { outros: [], dono: true, dono_quem: null, tirado_por: 'Bia' }; qtd = 3;
    for (let i = 0; i < 3; i++) await tique();
    assert.deepStrictEqual([t.el('quemMais').innerHTML, t.el('local').innerHTML.includes('<span class="np-n">1 produto · 3 un.</span>')], ['🚪 <b>Bia</b> lançou aqui. Os números foram atualizados.', true], 'mexeram de fora: o aviso e os números de agora');
    /* no meio de uma Contagem Total (o quadro aberto): o aviso aparece, mas os números não se redesenham por cima */
    est.pres = { outros: [{ quem: 'Adriano', ha_min: 0 }], dono: false, dono_quem: 'Adriano', tirado_por: 'Adriano' }; qtd = 99;
    const vers = t.pedidos.filter((p) => p.caminho === '/localizacao-ver').length;
    const ocupadoAntes = t.caixa.document.querySelectorAll;
    t.caixa.document.querySelectorAll = ((orig) => (sel) => (/\.forma\.ct:not\(\[hidden\]\)/.test(sel) ? [{ getClientRects: () => [{}] }] : orig(sel)))(t.caixa.document.querySelectorAll);
    for (let i = 0; i < 3; i++) await tique();
    assert.deepStrictEqual([t.el('quemMais').innerHTML.startsWith('🚪 <b>Adriano</b> o tirou'), t.pedidos.filter((p) => p.caminho === '/localizacao-ver').length - vers], [true, 0], 'ocupado: só o aviso');
    /* Codex #1130 — o servidor avisa uma vez: a atualização fica pendente e acontece quando a tela fica livre (o quadro
       fechou) — mesmo bloqueando e desbloqueando o celular no meio */
    est.pres = { outros: [{ quem: 'Adriano', ha_min: 0 }], dono: false, dono_quem: 'Adriano', tirado_por: null };
    await tique();
    assert.strictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-ver').length - vers, 0, 'ainda ocupado: continua pendente');
    t.caixa.document.visibilityState = 'hidden'; t.ouvDoc.visibilitychange(); await folga();
    t.caixa.document.visibilityState = 'visible'; t.ouvDoc.visibilitychange(); await folga();
    t.caixa.document.querySelectorAll = ocupadoAntes;   /* fechou o quadro */
    await tique();
    assert.deepStrictEqual([t.pedidos.filter((p) => p.caminho === '/localizacao-ver').length - vers, t.el('local').innerHTML.includes('<span class="np-n">1 produto · 99 un.</span>')], [1, true], 'a tela livre: atualizou (os números de agora)');
    await tique(); await tique();
    assert.strictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-ver').length - vers, 1, 'e só uma vez'); }
  /* Codex #1130 — ficou ocupada ENQUANTO a posição vinha do servidor: não redesenha por cima, e fica pendente */
  { const est = { pres: { outros: [{ quem: 'Adriano', ha_min: 0 }], dono: false, dono_quem: 'Adriano', tirado_por: null } };
    let qtd = 7, segura = false, ocupado = false;
    /* (cada pedido da posição leva o número do servidor NA HORA em que foi feito — p.qtd) */
    const t = montar({ segurar: (p) => { p.qtd = qtd; return segura && p.caminho === '/localizacao-ver'; }, rotas: { '/localizacao-ver': (p) => ({ ok: true, endereco: { codigo: 'A-02-01-02', tipo: 'palete', nivel: 1, apto: 2 }, itens: [{ sku: 'DISCO-115', qtd: p.qtd, fila: {} }] }),
      '/localizacao-presenca': (p) => (p.corpo.sair ? { ok: true } : Object.assign({ ok: true, codigo: p.corpo.codigo }, est.pres)) } }); await folga();
    t.caixa.document.querySelectorAll = ((orig) => (sel) => (ocupado && /\.forma\.ct:not\(\[hidden\]\)/.test(sel) ? [{ getClientRects: () => [{}] }] : orig(sel)))(t.caixa.document.querySelectorAll);
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }); await folga();
    const tique = async () => { await t.intervalos.find((x) => x.ms === 15000).f(); await folga(); };
    const vers = () => t.pedidos.filter((p) => p.caminho === '/localizacao-ver');
    est.pres = Object.assign({}, est.pres, { tirado_por: 'Adriano' }); qtd = 40; segura = true;
    await tique();
    const preso = vers().pop();
    assert.ok(preso && preso.soltar, 'foi buscar a posição de agora');
    ocupado = true; preso.soltar(); await folga();
    assert.ok(!t.el('local').innerHTML.includes('40 un.'), 'ficou ocupada enquanto vinha: não redesenhou por cima');
    est.pres = Object.assign({}, est.pres, { tirado_por: null }); segura = false; ocupado = false;
    await tique();
    assert.ok(t.el('local').innerHTML.includes('<span class="np-n">1 produto · 40 un.</span>'), 'livre: atualizou');
    /* sozinho e com a posição (mexeram pelo Mover da busca): o aviso vem a cada 45 s, mas a pendente tenta a cada tique (15 s) */
    est.pres = { outros: [], dono: true, dono_quem: null, tirado_por: 'Bia' }; qtd = 55; ocupado = true;
    await tique();   /* (o aviso de quem mexeu chega com a tela ocupada: fica pendente) */
    est.pres = { outros: [], dono: true, dono_quem: null, tirado_por: null }; ocupado = false;
    const n0 = vers().length;
    await tique();
    assert.deepStrictEqual([vers().length - n0, t.el('local').innerHTML.includes('<span class="np-n">1 produto · 55 un.</span>')], [1, true], 'sozinho: o próximo tique (15 s) já atualiza');
    /* Codex #1130 (2) — quem só está olhando (a vez é do Lucas) fica sabendo DEPOIS que o Lucas gravou (`mudou_por`): os números
       de agora, sem mudar a linha */
    est.pres = { outros: [], dono: true, dono_quem: null, tirado_por: null }; await t.caixa.avisarPresenca(); await folga();   /* (um aviso sem novidade: o "Bia lançou aqui" sai) */
    est.pres = { outros: [{ quem: 'Lucas', ha_min: 0 }], dono: false, dono_quem: 'Lucas', tirado_por: null, mudou_por: 'Lucas' }; qtd = 77;
    const n1 = vers().length;
    await t.caixa.avisarPresenca(); await folga();   /* (o próximo aviso — sozinho, ele vem no 3º tique) */
    assert.deepStrictEqual([vers().length - n1, t.el('local').innerHTML.includes('<span class="np-n">1 produto · 77 un.</span>'), t.el('quemMais').innerHTML], [1, true, '👤 <b>Lucas</b> está com esta posição. Pra lançar, tire-o.'], 'o Lucas gravou: quem olha vê os números de agora');
    /* Codex #1130 (3) — outro aviso chega com a atualização ainda no ar: quando ela volta (com os números de antes), busca de
       novo, já — o servidor não manda o aviso outra vez */
    est.pres = { outros: [{ quem: 'Lucas', ha_min: 0 }], dono: false, dono_quem: 'Lucas', tirado_por: null, mudou_por: 'Lucas' }; qtd = 80; segura = true;
    await t.caixa.avisarPresenca(); await folga();
    const a1 = vers().pop();
    assert.ok(a1 && a1.soltar, 'a 1ª atualização no ar');
    qtd = 81; segura = false;
    await t.caixa.avisarPresenca(); await folga();   /* (o 2º aviso: a 1ª ainda não voltou — não começa outra) */
    const n2 = vers().length;
    a1.soltar(); await folga(); await folga();   /* (a 1ª volta com o número de quando foi pedida: 80) */
    assert.deepStrictEqual([vers().length - n2 >= 1, t.el('local').innerHTML.includes('<span class="np-n">1 produto · 81 un.</span>')], [true, true], 'buscou de novo: os números do 2º aviso');
    /* a resposta de aviso que chega ATRASADA (outra mais nova já passou) ainda traz o aviso dela — que o servidor não manda de novo */
    let presSegura = true; const presos = [];
    const fetchBom = t.caixa.fetch;
    t.caixa.fetch = async (u, o) => (/localizacao-presenca/.test(String(u)) && presSegura ? new Promise((ok) => presos.push(() => fetchBom(u, o).then(ok))) : fetchBom(u, o));
    est.pres = { outros: [{ quem: 'Lucas', ha_min: 0 }], dono: false, dono_quem: 'Lucas', tirado_por: null, mudou_por: null };
    const v1 = t.caixa.avisarPresenca(); await folga();   /* (o aviso que vai chegar atrasado) */
    presSegura = false;
    await t.caixa.avisarPresenca(); await folga();   /* (um mais novo passa na frente, sem novidade) */
    est.pres = { outros: [{ quem: 'Lucas', ha_min: 0 }], dono: false, dono_quem: 'Lucas', tirado_por: null, mudou_por: 'Lucas' };   /* (o servidor respondeu o velho com o "mudou") */
    const vAntes = vers().length;
    presos[0](); await v1; await folga();
    assert.strictEqual(vers().length - vAntes, 1, 'o aviso que chegou atrasado também atualiza');
    /* Codex #1130 (4) — escondida (celular bloqueado), a tela saiu da posição e não recebeu os avisos de quem lançou: voltando,
       a posição pede os números de agora (ocupada, fica pendente); e sem o api() — a sessão caída não recarrega a página */
    t.caixa.fetch = fetchBom;
    est.pres = { outros: [], dono: true, dono_quem: null, tirado_por: null, mudou_por: null }; qtd = 90;
    const vis = async (v) => { t.caixa.document.visibilityState = v; t.ouvDoc.visibilitychange(); await folga(); };
    await vis('hidden'); let nv = vers().length; await vis('visible');
    assert.deepStrictEqual([vers().length - nv, t.el('local').innerHTML.includes('<span class="np-n">1 produto · 90 un.</span>')], [1, true], 'voltou à vista: os números de agora');
    qtd = 91; ocupado = true;
    await vis('hidden'); nv = vers().length; await vis('visible');
    assert.strictEqual(vers().length - nv, 0, 'voltou com o quadro aberto: fica pendente');
    ocupado = false; await tique();
    assert.deepStrictEqual([vers().length - nv, t.el('local').innerHTML.includes('<span class="np-n">1 produto · 91 un.</span>')], [1, true], 'o quadro fechou: atualizou');
    let pediu401 = 0;
    t.caixa.fetch = async (u, o) => (/localizacao-ver/.test(String(u)) ? (pediu401++, { ok: false, status: 401, json: async () => ({ ok: false, erro: 'Sessão necessária. Faça login.' }) }) : fetchBom(u, o));
    await vis('hidden'); await vis('visible'); await tique(); await t.tique(); await folga();
    assert.deepStrictEqual([pediu401 > 0, t.recargas.length], [true, 0], 'a sessão caída: pediu a posição, e não recarrega a página');
    t.caixa.fetch = fetchBom;
    t.caixa.fetch = fetchBom; }

  /* 11/12 (WMS v155) — 🏷️ SEM ETIQUETA EAN NA CONTAGEM (lib/checkout/painel/sem-etiqueta-ean-galpao.js, na página de verdade): o check nos
     dois quadros leva `sem_ean` (marcado: true; desmarcado: false); a marca aparece no produto e o ✅ Etiquetei manda o pedido */
  { const Q = '2026-12-11T15:00:00.000Z';
    const t = montar({ rotas: {
      '/localizacao-ver': () => ({ ok: true, endereco: { codigo: 'A-02-01-02', tipo: 'palete', nivel: 1, apto: 2 },
        itens: [{ sku: 'LIXA-80', nome: 'Lixa', qtd: 3, fila: {}, master: false, contado_em: Q, contado_por: 'Adriano', sem_ean: { em: Q, por: 'Adriano' } }] }),
      '/localizacao-definir': () => ({ ok: true, bling: { ok: true, localizacao: 'x' } }),
      '/localizacao-ean-ok': () => ({ ok: true, item: {} }),
      '/localizacao-produto': () => ({ ok: true, sku: 'LIXA-80', total: 3, locais: [{ endereco: 'A-02-01-02', qtd: 3 }], fila: {} }) } }); await folga();
    const semEan = () => t.pedidos.filter((p) => p.caminho === '/localizacao-definir').map((p) => p.corpo.sem_ean);
    t.clicar({ acao: 'abrir', end: 'A-02-01-02' }, { dentroDe: t.el('detalhe') }); await folga();
    const h = t.el('local').innerHTML;
    assert.ok(h.includes('<div class="ean-aviso" role="status"><span>🏷️ <b>Sem etiqueta EAN</b> desde ') && h.includes('data-acao="ean-ok">✅ Etiquetei</button>'), 'a marca no produto');
    for (const marcado of [true, false]) {
      t.clicar({ acao: 'abrirc' }, itemDe(0));
      subDe(t, 0).querySelector('.qmasterN').checked = true; subDe(t, 0).querySelector('.qsemean').checked = marcado; subDe(t, 0).querySelector('.qc').value = '3';
      t.clicar({ acao: 'salvarq' }, itemDe(0)); await folga();
    }
    t.caixa.escolher({ sku: 'LIXA-80', nome: 'Lixa' }); await folga();
    t.el('fMasterN').checked = true; t.el('fSemEan').checked = true; t.el('fQtd').value = '3'; await t.caixa.lancar(); await folga();
    assert.deepStrictEqual(semEan(), [true, false, true], 'o check vai na contagem — marcado, desmarcado — nos dois quadros');
    t.clicar({ acao: 'ean-ok' }, itemDe(0)); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.caminho === '/localizacao-ean-ok').map((p) => p.corpo), [{ codigo: 'A-02-01-02', sku: 'LIXA-80', desde: Q, contado_em: Q }], '✅ Etiquetei (com a marca e o item que a tela viu)'); }
  /* 11/12 — O RESUMO POR EMPRESA no 📊 Todo o estoque, SÓ PRO ADMIN (o dono: "Deixa esse número de sku, quantos itens já
     contados, pra admin só ver"): os SKUs e as peças de cada empresa, fora a área de defeito; quem não é admin não vê */
  { const prods = { ok: true, vizinha: { id: 'good', nome: 'GOOD' }, produtos: [
      { sku: 'G1', nome: 'A', total: 30, locais: [{ endereco: 'A-02-01-01', qtd: 20 }, { endereco: 'Z-01-01-01', qtd: 10, defeito: true }] },
      { sku: 'G2', nome: 'B', total: 4, locais: [{ endereco: 'Z-01-01-02', qtd: 4, defeito: true }] },
      { sku: 'D1', nome: 'C', total: 1500, empresa: 'good', empresa_nome: 'GOOD', locais: [{ endereco: 'A-02-01-02', qtd: 1500 }] }] };
    for (const [admin, fim] of [[true, '\n📊 Contado (fora a área de defeito):\nGirassol: 1 SKU · 20 un.\nGOOD: 1 SKU · 1.500 un.'], [false, '']]) {
      const t = montar({ admin, casa: { id: 'girassol', nome: 'Girassol' }, rotas: { '/localizacao-tudo': () => prods } }); await folga();
      t.clicar({ modo: 'tudo' }); await folga();
      assert.strictEqual(t.el('resumoTudo').textContent, '3 produtos contados' + fim, admin ? 'o admin vê' : 'quem não é admin, não');
    }
    assert.ok(HTML.includes('#resumoTudo{white-space:pre-line}') && HTML.includes('const ADMIN_TELA = false;') && require('../lib/checkout/painel/localizacao').renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), { admin: true }).includes('const ADMIN_TELA = true;'), 'a rota diz quem é admin'); }

  terminou = true;
  console.log('ok — inventário na Localização: índice e prédio de frente (NÍVEL por extenso, de cima pra baixo, o endereço inteiro e o apartamento com o lado), listas e leitura; a tela: submenu, planta marcada, tocar no prédio/nível/rua, digitar prédio/rua, o produto aceso com a planta no resultado, De → Para escolhendo ou bipando, escolher, todo o estoque, lembrar o modo, resposta atrasada');
})().catch((e) => { console.error(e); process.exit(1); });
