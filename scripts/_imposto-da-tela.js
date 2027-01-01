'use strict';
/* 01/01/2027 — apoio dos testes que RODAM a conta da tela de vendas (calcPL, o MC dos cards, a busca): as funções de PRODUÇÃO do imposto de uma venda
   (lib/checkout/painel/dashboard-configuracoes.js › trechoPresumido, impostoDe, pctBR, textoPresumido), como texto, pra pôr antes do pedaço recortado. */
const s = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'checkout', 'painel', 'dashboard-configuracoes.js'), 'utf8');
const i = s.indexOf('function trechoPresumido(dia){'), f = s.indexOf('/* o regime do período na tela:', i);
if (i < 0 || f < i) throw new Error('_imposto-da-tela: não achei as funções do imposto na tela');
module.exports = s.slice(i, f) + '\n';
