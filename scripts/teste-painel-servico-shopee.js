'use strict';
/* 11/12 — o "⚠️ serviço?" do checkout (pedido Shopee com o serviço de envio que o painel não conhece: conferir se é FLEX ou
   postagem). O dono, com o 7863 da AMB: na Shopee a venda está normal, "Pendente confirmação de postagem", rastreio SPX — e o
   Bling grava o serviço como "Expresso Aéreo" (lido na /lista dele). É postagem: sai do aviso. O nome novo de verdade continua
   avisando. Roda a função do painel renderizado (as três empresas usam a mesma peça). */
const assert = require('assert');
const P = require('../lib/checkout/painel/painel-galpao');

for (const emp of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
  const html = P.renderizar(require('../' + emp + '/painel-marca'));
  const ini = html.indexOf('const SHOPEE_SERVICOS_OK = ['), fim = html.indexOf('function filtrar(lista){', ini);
  assert.ok(ini >= 0 && fim > ini, emp + ': os marcadores do serviço Shopee existem e estão na ordem');
  const desconhecido = new Function(html.slice(ini, fim) + '\nreturn servicoDesconhecido;')();
  const v = (servico, marketplace) => desconhecido({ marketplace: marketplace || 'shopee', servico });
  assert.deepStrictEqual([v('Expresso Aéreo'), v('EXPRESSO AEREO'), v(' Expresso Aéreo ')], [false, false, false], emp + ': "Expresso Aéreo" é conhecido (com e sem acento)');
  assert.deepStrictEqual([v('Shopee Xpress'), v('Entrega Direta'), v('Retirada pelo Comprador')], [false, false, false], emp + ': os de antes seguem conhecidos');
  assert.deepStrictEqual([v('Rápido Shopee Novo'), v(''), v('Expresso Aéreo', 'ml')], [true, true, false], emp + ': o nome novo e o vazio avisam; fora da Shopee, nunca');
}
console.log('ok — ⚠️ serviço? do checkout: "Expresso Aéreo" (postagem SPX) é serviço Shopee conhecido; o nome novo de verdade e o vazio seguem avisando; nas três empresas');
