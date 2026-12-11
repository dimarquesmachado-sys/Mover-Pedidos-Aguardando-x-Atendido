'use strict';
/* 11/12 — O QUE JÁ FOI CONTADO, POR EMPRESA (lib/checkout/painel/inventario-galpao › resumoEmpresas — o resumo do 📊 Todo o
   estoque, só pro admin). O dono: "Dá pra saber qtos sku foram contados, unidades até agora, só da GOOD. E da outra empresa tb só
   Girassol?". Prova: os SKUs com peça e as peças de cada empresa, fora a área de defeito (o SKU só na área de defeito não entra); a
   desta tela primeiro; o número com o ponto do milhar; sem o galpão dividido, uma conta só; a vizinha que não carregou é dita (nunca um
   número a menos calado); a vizinha sem produto contado aparece com zero; sem o índice, nada. */
const assert = require('assert');
const INV = require('../lib/checkout/painel/inventario-galpao');
const R = INV.resumoEmpresas;
const P = (sku, locais, emp) => Object.assign({ sku, nome: sku, total: 0, locais }, emp ? { empresa: emp, empresa_nome: emp.toUpperCase() } : {});
const L = (endereco, qtd, defeito) => Object.assign({ endereco, qtd }, defeito ? { defeito: true } : {});
const IDX = INV.indexar([
  P('G1', [L('A-01-01-01', 9000), L('A-01-01-02', 830)]), P('G2', [L('A-01-02-01', 2), L('Z-01-01-01', 5, true)]), P('G3', [L('Z-01-01-02', 7, true)]),
  P('D1', [L('A-02-01-01', 12)], 'good'), P('D2', [L('A-02-01-02', 0)], 'good')]);
const CASA = { id: 'girassol', nome: 'Girassol' }, VIZ = { id: 'good', nome: 'GOOD' };
assert.strictEqual(R(IDX, CASA, VIZ), 'Girassol: 2 SKUs · 9.832 un. — GOOD: 1 SKU · 12 un.', 'as duas, a desta tela primeiro; fora a área de defeito; o milhar com ponto');
assert.strictEqual(R(INV.indexar([P('G1', [L('A-01-01-01', 3)]), P('G2', [L('A-01-01-02', 1000)])]), null, null), '2 SKUs · 1.003 un.', 'sem o galpão dividido: uma conta só, sem nome');
assert.strictEqual(R(INV.indexar([P('G1', [L('A-01-01-01', 3)])]), CASA, null), 'Girassol: 1 SKU · 3 un.', 'sem a vizinha');
assert.strictEqual(R(INV.indexar([P('G1', [L('A-01-01-01', 3)])]), CASA, VIZ), 'Girassol: 1 SKU · 3 un. — GOOD: 0 SKUs · 0 un.', 'a vizinha sem nada contado: zero, dito');
assert.strictEqual(R(INV.indexar([P('G1', [L('A-01-01-01', 3)])]), CASA, Object.assign({ erro: 'sem resposta' }, VIZ)), 'Girassol: 1 SKU · 3 un. — GOOD: não carregou', 'a vizinha que não carregou: dita');
assert.strictEqual(R(null, CASA, VIZ), '', 'sem o índice: nada');
assert.deepStrictEqual([R(IDX, CASA, VIZ, '\n'), R(INV.indexar([P('G1', [L('A-01-01-01', 3)])]), CASA, Object.assign({ erro: 'x' }, VIZ), '\n')], ['Girassol: 2 SKUs · 9.832 un.\nGOOD: 1 SKU · 12 un.', 'Girassol: 1 SKU · 3 un.\nGOOD: não carregou'], 'uma linha cada (a tela)');
console.log('ok — 📊 o resumo por empresa: os SKUs e as peças de cada uma, fora a área de defeito; a desta tela primeiro; o milhar; a vizinha zerada ou que não carregou, dita');
