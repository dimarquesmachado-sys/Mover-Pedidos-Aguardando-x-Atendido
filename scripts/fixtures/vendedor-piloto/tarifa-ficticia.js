'use strict';
/* Tarifa, frete e imposto FICTÍCIOS do Vendedor Piloto (13/12/2026) — usados pelo teste e pela rodada de demonstração.
   13% de tarifa + R$ 6,75 abaixo de R$ 79; frete R$ 18 a partir de R$ 79; imposto 6%. A margem é a peça de produção
   (lib/agente-preco-margem.js), medida NO preço pedido. Nada disso é a tabela real do Mercado Livre. */
const MG = require('../../../lib/agente-preco-margem');

function medirMargem(ficha, preco) {
  const tarifa = Math.round((preco * 0.13 + (preco < 79 ? 6.75 : 0)) * 100) / 100;
  return MG.margemUnitaria({ preco, custo: ficha.custo_un, tarifa: { valor: tarifa, preco_ref: preco, fonte: 'ficticia' },
    frete: { valor: preco >= 79 ? 18 : 0, preco_ref: preco, fonte: 'ficticia' }, aliquota: { valor: 6, fonte: 'painel' }, folga_imposto_pp: 0 });
}

module.exports = { medirMargem };
