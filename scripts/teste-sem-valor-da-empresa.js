'use strict';
/* 26/12/2026 — o repositório é PÚBLICO: faturamento, imposto, margem e lucro das empresas não entram em documento nem em comentário. Na revisão de segurança do DRE, a
   tabela mês a mês da AMBTotal (receita, imposto e lucro) estava em docs/NORTE-DRE.md, e totais de fatura e de extrato em outros arquivos.
   A régua: valor de R$ 10 mil pra cima escrito com os centavos ("123.456,78") é número de verdade, não exemplo. O número da guia (07.20.…) também não entra.
   Precisa de um exemplo? Use valor redondo e sem centavos. Precisa do número de verdade? Ele sai na hora pelo conector. */
const assert = require('assert'), fs = require('fs'), path = require('path'), raiz = path.join(__dirname, '..');
/* a tela que usa um número inventado (a largura do card) e a que cita o limite da lei */
const INVENTADO = { 'lib/checkout/painel/dashboard.html': ['3.876.543,21'], 'lib/checkout/painel/dre-configuracao.html': ['1.250.000,00'] };
/* está no PR #2032 agora: a tabela dela sai quando ele entrar, e esta linha junto */
const FALTA = ['docs/NORTE-INDICADORES-ML.md'];
const VALOR = /(?<![\d.,])(?:\d{2,3}(?:\.\d{3})+|\d(?:\.\d{3}){2,}),\d{2}(?!\d)/g, GUIA = /(?<!\d)07\.20\.\d{5}\.\d{7}-\d/g;
const achados = (t, rel) => [...t.matchAll(VALOR), ...t.matchAll(GUIA)].map((m) => m[0]).filter((v) => !(INVENTADO[rel] || []).includes(v));
assert.deepStrictEqual(achados('receita 123.456,78, taxa 6,75, frete 1.794,15, limite R$ 1.250.000, DAS 07.20.26126.1234567-2, ano 3.876.543,21'), ['123.456,78', '3.876.543,21', '07.20.26126.1234567-2']);
const ruins = []; let lidos = 0;
(function anda(rel) {
  for (const e of fs.readdirSync(path.join(raiz, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!['node_modules', '.git', 'scripts', 'test'].includes(e.name)) anda(r); continue; }   /* (os testes usam números inventados) */
    if (!/\.(md|js|html|json|sql)$/.test(e.name)) continue;
    lidos++; if (FALTA.includes(r)) continue;
    for (const v of achados(fs.readFileSync(path.join(raiz, r), 'utf8'), r)) ruins.push(r + ': ' + v);
  }
})('');
assert.ok(lidos > 300, 'li só ' + lidos + ' arquivos');
assert.deepStrictEqual(ruins, [], 'valor real de empresa num repositório público (tire o número, ou use um exemplo redondo)');
console.log('✓ teste-sem-valor-da-empresa: nenhum faturamento, imposto ou lucro de verdade nos ' + lidos + ' arquivos');
