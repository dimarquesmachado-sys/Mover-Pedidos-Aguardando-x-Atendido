'use strict';
/* scripts/teste-galpao-card-outros-locais.js — OS OUTROS LUGARES DO PRODUTO NO CARD DA POSIÇÃO (03/12/2026)

   O dono, com o print do card de uma posição: "tem como tb mostrar pequeno ali depois de Bling Defeitos, os outros locais e
   qtdades de um item no galpão, caso ele tb esteja em outra posição? E o Total armazenado. Assim, se eu tiver com um produto
   numa posição, eu consigo no card ver onde tem mais dele e o total em estoque contado". Confere:
     A. inventario-galpao › outrosLocais: do índice da tela, sem a posição do card (a quantidade dela é a do card), em ordem,
        da mesma dona (o mesmo SKU da vizinha é outro produto), a área de defeito; sem índice, nada (null);
     B. inventario-galpao › outrosLocaisHtml: o texto pequeno, cada lugar com o toque de abrir, "e mais N", o total;
     C. a tela: o lugar no card (depois do Bling DEFEITOS), a pintura no lugar (pintarOutrosLocais, a função de verdade) e
        quando ela some — o índice recarregando depois de um lançamento, ou sem índice. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const INV = require('../lib/checkout/painel/inventario-galpao');
const fonte = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/localizacao.html'), 'utf8');

const prod = (sku, locais, empresa) => Object.assign({ sku, nome: 'P ' + sku, total: locais.reduce((s, l) => s + l.qtd, 0), locais }, empresa ? { empresa, empresa_nome: 'GOOD' } : {});
const indice = INV.indexar([
  prod('KJDD-L-197-GOLD', [{ endereco: 'J-18-03-02', qtd: 46 }, { endereco: 'D-01-02-01', qtd: 5 }, { endereco: 'A-02-01-01', qtd: 40 }, { endereco: 'J-13-01-01', qtd: 3, defeito: true }, { endereco: 'B-01-01-01', qtd: 0 }]),
  prod('KJDD-L-197-GOLD', [{ endereco: 'C-01-01-01', qtd: 9 }], 'good'),
  prod('SO-AQUI', [{ endereco: 'J-18-03-02', qtd: 2 }]),
]);

/* ═══ A ═══ */
assert.strictEqual(INV.outrosLocais(null, { sku: 'X', qtd: 1 }, 'A-01-01-01'), null, 'sem o índice: nada (nunca um total chutado)');
assert.strictEqual(INV.outrosLocais(indice, null, 'A-01-01-01'), null);
let r = INV.outrosLocais(indice, { sku: 'kjdd-l-197-gold', qtd: 46 }, 'J-18-03-02');
assert.deepStrictEqual(r, { outros: [{ endereco: 'A-02-01-01', qtd: 40, defeito: false }, { endereco: 'D-01-02-01', qtd: 5, defeito: false }, { endereco: 'J-13-01-01', qtd: 3, defeito: true }], total: 94, emDefeito: 3 },
  'os outros lugares em ordem (sem o do card e sem o zerado), o total com o do card, o que está na área de defeito');
r = INV.outrosLocais(indice, { sku: 'KJDD-L-197-GOLD', qtd: 50 }, 'J-18-03-02');
assert.strictEqual(r.total, 98, 'a quantidade desta posição é a do card (a de agora), não a do índice');
r = INV.outrosLocais(indice, { sku: 'KJDD-L-197-GOLD', qtd: 9, empresa: 'good' }, 'C-01-01-01');
assert.deepStrictEqual(r, { outros: [], total: 9, emDefeito: 0 }, 'o mesmo SKU da vizinha é outro produto');
r = INV.outrosLocais(indice, { sku: 'KJDD-L-197-GOLD', qtd: 3 }, 'J-13-01-01', true);
assert.deepStrictEqual([r.total, r.emDefeito, r.outros.map((o) => o.endereco)], [94, 3, ['A-02-01-01', 'D-01-02-01', 'J-18-03-02']], 'o card na área de defeito: a dele entra no "em defeito"');
assert.deepStrictEqual(INV.outrosLocais(indice, { sku: 'NOVO', qtd: 4 }, 'A-01-01-01'), { outros: [], total: 4, emDefeito: 0 }, 'o produto que o índice ainda não tem: só aqui');
assert.deepStrictEqual(INV.outrosLocais(indice, { sku: 'SO-AQUI', qtd: 2 }, 'J-18-03-02').outros, [], 'só nesta posição');

/* ═══ B ═══ */
assert.deepStrictEqual([INV.outrosLocaisHtml(null), INV.outrosLocaisHtml({ outros: [], total: 2, emDefeito: 0 })], ['', ''], 'sem outro lugar, nada (o total seria o próprio número do card)');
const lug = (e, q, d) => '<span class="outro-lugar"><button type="button" class="lugar" data-acao="abrir" data-end="' + e + '" title="abrir ' + e + '">' + (d ? '🛠️ ' : '') + e + '</button> (' + q + ')</span>';
assert.strictEqual(INV.outrosLocaisHtml(INV.outrosLocais(indice, { sku: 'KJDD-L-197-GOLD', qtd: 46 }, 'J-18-03-02')),
  '&nbsp;· Também em: ' + lug('A-02-01-01', 40) + ', ' + lug('D-01-02-01', 5) + ', ' + lug('J-13-01-01', 3, true) + ' · <span class="outro-lugar">Total no galpão: <b>94</b></span> (3 em defeito)');
const muitos = { outros: ['A-01-01-01', 'A-01-01-02', 'A-01-02-01', 'A-01-02-02', 'A-01-03-01', 'A-01-03-02'].map((e) => ({ endereco: e, qtd: 1, defeito: false })), total: 7, emDefeito: 0 };
const h = INV.outrosLocaisHtml(muitos);
assert.strictEqual(INV.MAX_OUTROS, 4);
assert.ok(h.includes(lug('A-01-02-02', 1) + ' e mais 2 · <span class="outro-lugar">Total no galpão: <b>7</b></span>') && !h.includes('A-01-03-01'), 'até 4 lugares; o resto em "e mais N" (o total conta todos)');
assert.ok(!INV.outrosLocaisHtml({ outros: [{ endereco: '<x>', qtd: '<1>', defeito: false }], total: '<2>', emDefeito: 0 }).includes('<x>'), 'escapado');

/* ═══ C — a tela ═══ */
/* o lugar no card: depois do Bling DEFEITOS, dentro da linha dos códigos */
assert.ok(fonte.includes("Bling DEFEITOS:<b id=\"pd' + i + '\">…</b></span></span>' +\n      /* 03/12 — os outros lugares do produto no galpão e o total contado (pintarOutrosLocais) */\n      '<span id=\"pol' + i + '\" class=\"outros-locais\" hidden></span></div>' +"), 'o lugar da linha');
assert.ok(/\n  saldosDaPosicao\(\);\n  pintarOutrosLocais\(\);[^\n]*\n  desenharDesfAqui\(\);/.test(fonte), 'pintada ao desenhar a posição');
/* o índice recarregando some com a linha (antes do pedido) e volta com ele — nas duas saídas (carregou / não carregou) */
/* (04/12: o recarregar de DEPOIS DE UM LANÇAMENTO — sem `modo`; o de um toque não esconde, e só pinta de novo se mudou) */
const ct = fonte.slice(fonte.indexOf('async function carregarTudo(modo){'), fonte.indexOf('\n}\n', fonte.indexOf('async function carregarTudo(modo){')));
assert.ok(/const vez = \+\+vezTudo;\n  if \(!modo\) \{ vezLancou = vez; tudoEmVoo = true; pintarOutrosLocais\(\); \}\n  let mudou = true;\n  try \{/.test(ct), 'recarregando: some antes do pedido');
assert.ok(/\n  \}\n  const esperava = tudoEmVoo;\n  tudoEmVoo = false;\n  if \(!mudou && !esperava\) return;[^\n]*\n  pintarOutrosLocais\(\);\n  marcar\(\);/.test(ct), 'carregou (ou não): pinta de novo');
/* a função de verdade, com a página de mentira */
const ini = fonte.indexOf('let tudoEmVoo = false;'), fim = fonte.indexOf('/* o que está contado — de novo a cada lançamento', ini);
assert.ok(ini > 0 && fim > ini);
const els = {};
const el = (id) => els[id] || (els[id] = { id, innerHTML: 'velho', hidden: false });
const pagina = (estado) => new Function('INV', '$', 'estado', 'let atual = estado.atual, indice = estado.indice;\n' + fonte.slice(ini, fim) +
  '\nreturn { pintar: () => { atual = estado.atual; indice = estado.indice; tudoEmVoo = estado.emVoo; pintarOutrosLocais(); } };')(INV, el, estado);
const estado = { atual: { endereco: { codigo: 'J-18-03-02' }, itens: [{ sku: 'KJDD-L-197-GOLD', qtd: 46 }, { sku: 'SO-AQUI', qtd: 2 }], defeito: false }, indice, emVoo: false };
const pg = pagina(estado);
pg.pintar();
assert.deepStrictEqual([els.pol0.hidden, els.pol0.innerHTML.includes('Total no galpão: <b>94</b>'), els.pol1.hidden, els.pol1.innerHTML], [false, true, true, ''], 'pintada; o que só está aqui fica sem a linha');
estado.emVoo = true; pg.pintar();
assert.deepStrictEqual([els.pol0.hidden, els.pol0.innerHTML], [true, ''], 'recarregando o índice (depois de um lançamento): some');
estado.emVoo = false; estado.indice = null; pg.pintar();
assert.deepStrictEqual([els.pol0.hidden, els.pol0.innerHTML], [true, ''], 'sem o índice: some');
estado.indice = indice; estado.atual = { endereco: { codigo: 'J-13-01-01' }, itens: [{ sku: 'KJDD-L-197-GOLD', qtd: 3 }], defeito: true }; pg.pintar();
assert.ok(els.pol0.innerHTML.includes('(3 em defeito)') && els.pol0.innerHTML.includes('J-18-03-02'), 'a posição da área de defeito');
estado.atual = null;
assert.doesNotThrow(() => pg.pintar(), 'sem posição aberta: nada');
els.pol5 = undefined; estado.atual = { endereco: { codigo: 'J-18-03-02' }, itens: [{}, {}, {}, {}, {}, { sku: 'X', qtd: 1 }], defeito: false };
assert.doesNotThrow(() => pg.pintar(), 'sem o lugar na página: pula');
/* o estilo: pequeno, cada lugar inteiro, o toque */
assert.ok(fonte.includes('\n  .outro-lugar{white-space:nowrap} ') && fonte.includes('.outro-lugar .lugar{display:inline;'), 'o estilo');

console.log('ok — o card da posição mostra, pequeno, os outros lugares de cada produto no galpão (com toque pra abrir) e o total contado; some enquanto o estoque contado recarrega e sem ele');
