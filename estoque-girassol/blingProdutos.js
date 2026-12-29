'use strict';
/* Os produtos do Bling desta ferramenta: a peça única lib/indice-produtos-bling (28/12/2026; era o mesmo arquivo copiado em três pastas).
   Aqui só o que é dela: o login, e onde o índice fica guardado. O detalhe vale 10 minutos — estoque e localização mudam. */
module.exports = require('../lib/indice-produtos-bling').criar({
  nome: 'estoque-girassol',
  tokens: () => require('./tokenManager'),
  arquivo: process.env.ESTOQUE_GIRASSOL_INDICE_EAN_FILE || '/data/estoque-girassol/indice-ean.json',
  validadeMs: 10 * 60 * 1000,
});
