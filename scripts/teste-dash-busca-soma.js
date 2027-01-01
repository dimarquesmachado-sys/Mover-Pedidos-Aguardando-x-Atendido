'use strict';
/* 12/12 — O Σ DO 🔍 BUSCAR PEDIDO E LUCRO (o dono, com o card do CM5 na tela: "coloca uma linha no final, somando os totais do q
   tem no card … assim consigo saber a MC total, qtdade vendida, etc."). Prova, com a função DE PRODUÇÃO recortada do
   lib/checkout/painel/dashboard.html (_bqSoma, e o cel/nz do _bqRender):
     - a soma das linhas: pedidos, unidades, Venda NF, R$ produtos, custo, imposto, tarifa, frete, estorno e M.C.;
     - a CANCELADA fica fora (como no Σ da Análise);
     - a que ainda não tem margem conta no "x/y"; o MC% é sobre os produtos dos pedidos COM margem;
     - o custo que falta (pedido sem custo, sem os itens ainda, ou o do histórico parcial) marca ⚠ (soma parcial);
     - o do histórico (📚) entra pelos agregados do buscar-lucro;
     - sem linha nenhuma: nada; e o _bqRender põe a linha no fim da tabela. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const HTML = require('./_tela-empresa').lerTela('lib/checkout/painel/dashboard.html');
const i = HTML.indexOf('function _bqSoma('), j = HTML.indexOf(' function _bqRender(q, hits, hh, erroH){', i);
assert.ok(i >= 0 && j > i, 'os marcadores do _bqSoma existem e estão na ordem');
const fonte = HTML.slice(i, j);
/* o cel e o nz do _bqRender (os mesmos que as linhas do card usam) */
const r0 = HTML.indexOf('function _bqRender(q, hits, hh, erroH){'), r1 = HTML.indexOf('\nfunction ', r0 + 10);
const corpo = HTML.slice(r0, r1);
const lCel = corpo.split('\n').find((l) => /^\s*const cel=\(v,cls\)=>/.test(l)), lNz = corpo.split('\n').find((l) => /^\s*const nz=v=>/.test(l));
assert.ok(lCel && lNz, 'o cel e o nz do card existem');
/* a linha fica no fim da tabela do card */
assert.ok(corpo.includes("}).join('')+_bqSoma(loc, extra, cel, nz)+'</table></div>'+"), 'o _bqRender põe o Σ no fim da tabela');

const N = (x) => String(x);
const BRL = (v) => 'R$' + Number(v).toFixed(2);
const P = {};   /* o calcPL de cada pedido local (o de produção é testado com a Análise; aqui o Σ soma o que ele dá) */
const calcPL = (h) => P[h.id];
const fabrica = new Function('calcPL', 'N', 'BRL', lCel + '\n' + lNz + '\n' + fonte + '\nreturn { _bqSoma, cel, nz };');
const { _bqSoma, cel, nz } = fabrica(calcPL, N, BRL);
const soma = (loc, extra) => _bqSoma(loc, extra, cel, nz);
const celulas = (html) => (html.match(/<td[^>]*>([\s\S]*?)<\/td>/g) || []).map((t) => t.replace(/<[^>]+>/g, '').trim());

/* os pedidos do card do CM5 (os números do print do dono) */
P.a = { tot: 389.73, rp: 377.9, custo: 157.04, custoOk: true, imposto: 38.97, tarifa: 78.91, frV: 0, credito: null, mc: 95.42 };
P.b = { tot: 608.62, rp: 608.62, custo: 314.08, custoOk: true, imposto: 60.86, tarifa: 66.94, frV: 91.95, credito: null, mc: 74.79 };
P.c = { tot: 321.21, rp: 321.21, custo: null, custoOk: false, imposto: 32.12, tarifa: 35.33, frV: 65.85, credito: null, mc: null };   /* sem custo: sem margem */
P.x = { tot: 999, rp: 999, custo: 1, custoOk: true, imposto: 1, tarifa: 1, frV: 1, credito: null, mc: 500 };   /* o cancelado */
const it = (q) => ({ itens: [{ sku: 'CM5', qtd: q }] });
const loc = [Object.assign({ id: 'a' }, it(1)), Object.assign({ id: 'b' }, it(2)), Object.assign({ id: 'x', _cancelado: true }, it(3))];
const extra = [{ numero: '5912', itens: [{ sku: 'CM5', qtd: 1 }], vnota: 299.9, vprod: 299.9, custo: 157.04, imposto: 27.09, comissao: 33.87, frete: 49.35, credito: null, mc: 32.55 }];

let h = soma(loc, extra);
let c = celulas(h);
assert.strictEqual(c.length, 11, 'a linha: o rótulo (5 colunas), as unidades e as 9 do dinheiro');
assert.deepStrictEqual(c, ['Σ do card 3 pedido(s) · cancelado fora', '4', 'R$1298.25', 'R$1286.42', 'R$628.16', 'R$126.92', 'R$179.72', 'R$141.30', 'R$0.00', 'R$202.76', '16%'],
  'a soma das três (o cancelado fora): unidades 1 + 2 + 1; a M.C. 95,42 + 74,79 + 32,55; o MC% sobre os produtos dos três');
assert.ok(!/⚠/.test(h) && !/\(\d+\/\d+\)/.test(h), 'todos com custo e margem: sem ⚠ e sem o x/y');

/* 31/12: a devolvida na Shopee que saiu da conta aparece na busca e fica fora da soma */
c = celulas(soma([loc[0]], [Object.assign({}, extra[0], { cancelado: 1, situacao_mkt: 'Devolvida na Shopee' })])); assert.deepStrictEqual([c[0], c[1], c[9]], ['Σ do card 1 pedido(s) · devolvido ou cancelado fora', '1', 'R$95.42']);

/* um sem custo (sem margem), um ainda sem os itens e um do histórico com o custo parcial */
const loc2 = loc.concat([Object.assign({ id: 'c' }, it(1)), { id: 's', sintetico: true, itens: [], valor: 100 }]);
const extra2 = extra.concat([{ numero: '5000', itens: [{ qtd: 1 }], vnota: 50, vprod: 50, custo: 10, sem_custo: true, imposto: 5, comissao: 5, frete: 5, mc: 25 }]);
h = soma(loc2, extra2);
c = celulas(h);
assert.deepStrictEqual([c[0], c[1], c[2], c[4], c[9], c[10]], ['Σ do card 6 pedido(s) · cancelado fora', '6', 'R$1769.46', 'R$638.16 ⚠', 'R$227.76', '17% (4/6)'],
  'a Venda NF de todos (o sem itens pelo total do Bling); o custo PARCIAL com ⚠; a M.C. dos 4 com margem, o MC% sobre os produtos deles e o 4/6');
assert.ok(/title="4 de 6 pedido\(s\) com margem"/.test(h) && /soma PARCIAL dos custos conhecidos/.test(h), 'os balões dizem');
  /* cada caso do custo parcial, sozinho: o pedido sem custo; o do histórico com o custo parcial; o do histórico sem custo */
  assert.deepStrictEqual([celulas(soma([Object.assign({ id: 'c' }, it(1))], []))[4], celulas(soma([], [extra2[1]]))[4], celulas(soma([], [Object.assign({}, extra[0], { custo: null })]))[4]],
    ['R$0.00 ⚠', 'R$10.00 ⚠', 'R$0.00 ⚠'], 'o custo que falta marca ⚠ em qualquer um');
/* margem negativa: em vermelho */
P.n = { tot: 100, rp: 100, custo: 150, custoOk: true, imposto: 10, tarifa: 10, frV: 10, credito: 5, mc: -75 };
h = soma([Object.assign({ id: 'n' }, it(1))], []);
assert.ok(/<span class="bad">R\$-75\.00<\/span>/.test(h) && /class="num bad"[^>]*>-75%/.test(h) && celulas(h)[8] === 'R$5.00', 'a M.C. negativa em vermelho; o estorno somado');
/* nada no card (ou só o cancelado): nenhuma linha */
assert.deepStrictEqual([soma([], []), soma([Object.assign({ id: 'x', _cancelado: true }, it(1))], [])], ['', ''], 'sem linha: sem Σ');

console.log('ok — o Σ do 🔍 Buscar Pedido e Lucro: pedidos, unidades e o dinheiro somados (o cancelado fora; o sem margem no x/y; o custo parcial com ⚠; o do histórico pelos agregados); nada sem linha; no fim da tabela');
