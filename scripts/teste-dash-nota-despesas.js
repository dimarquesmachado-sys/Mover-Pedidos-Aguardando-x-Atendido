'use strict';
/* 22/12 — a nota embaixo da Análise ("M.C. por pedido − despesas = Lucro Bruto") diz DE ONDE vêm as despesas.
   O caso (AMBTotal, 21/12): a nota dizia "despesas do ML no período R$ 475,44" com R$ 147,04 do ML e R$ 328,40 da
   Shopee somados — o dono procurou a diferença toda no ML ("da onde tão vindo os outros descontos"). Executa a função
   da tela (a mesma das três empresas). */
const assert = require('assert'), fs = require('fs'), path = require('path');
const js = require('./_tela-empresa').lerTela('lib/checkout/painel/dashboard.html');
const a = js.indexOf('function notaBateCard(mcPed, filtrado){'), b = js.indexOf('function toggleCobertura(){', a);
assert.ok(a >= 0 && b > a, 'não achei a nota (notaBateCard) na tela');
const BRL = (v) => 'R$ ' + Number(v).toFixed(2).replace('.', ',');
const nota = (ml, shp, mc, filtrado, tk) => new Function('despesasMLper', 'despesasSHPper', 'despesasTKper', 'BRL', js.slice(a, b) + '\nreturn notaBateCard;')(() => ml, () => shp, () => tk || 0, BRL)(mc, filtrado);

let t = nota(147.04, 328.40, 940.62, false);
assert.ok(t.includes('despesas do período <b>R$ 475,44</b> (ML R$ 147,04 + Shopee R$ 328,40) = <b>R$ 465,18</b>'), 'o caso do dono: o total, de quem é cada parte, e o lucro: ' + t);
assert.ok(!/despesas do ML no período/.test(t), 'com Shopee na conta, a nota não chama tudo de ML');
assert.ok(t.includes('débitos na carteira da Shopee'), 'e a explicação cita a carteira da Shopee');
t = nota(147.04, 0, 940.62, false);
assert.ok(t.includes('despesas do ML no período <b>R$ 147,04</b> = <b>R$ 793,58</b>') && !t.includes('(ML'), 'só ML: como era: ' + t);
t = nota(0, 328.40, 940.62, false);
assert.ok(t.includes('despesas da Shopee no período <b>R$ 328,40</b> = <b>R$ 612,22</b>'), 'só Shopee: diz Shopee: ' + t);
assert.deepStrictEqual([nota(0, 0, 940.62, false), nota(10, 5, 940.62, true), nota(10, 5, null, false)], ['', '', ''], 'sem despesa, com filtro ou sem a margem: a nota some (como antes)');
/* 01/01/2027: o que as devoluções do TikTok custaram também sai do lucro */
t = nota(100, 50, 940, false, 10.5);
assert.ok(t.includes('despesas do período <b>R$ 160,50</b> (ML R$ 100,00 + Shopee R$ 50,00 + TikTok R$ 10,50) = <b>R$ 779,50</b>'), t);
assert.ok(nota(0, 0, 940, false, 10.5).includes('despesas do TikTok no período <b>R$ 10,50</b> = <b>R$ 929,50</b>'));
assert.ok(nota(100, 0, 940, false, -4).includes('despesas do período <b>R$ 96,00</b> (ML R$ 100,00 + TikTok R$ -4,00) = <b>R$ 844,00</b>'), 'o TikTok pagou mais do que as devoluções custaram');
console.log('ok — a nota do Lucro Bruto diz quanto das despesas é do ML e quanto é da Shopee');
