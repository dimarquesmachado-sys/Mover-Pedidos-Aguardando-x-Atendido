'use strict';
/* /girassol-drive-imagens — as imagens da Girassol: Drive → Bling, 🖼️ Fotos IA e kits. Só a ficha dela; o código é lib/drive-imagens-empresa (28/12/2026, o dono: "faz o da
   Girassol então funcionar"). O Bling é o acesso do Estoque da Girassol, que já grava em produto e é conferido todo dia pelo canário (lib/canario-tokens). */
const auth = require('./auth');
module.exports = require('../lib/drive-imagens-empresa').criar({
  pasta: 'girassol-drive-imagens', prefixo: 'GIRIMG', empresa: 'Magazine Girassol', sessao: 'girimg_token', conta: 'girassol', disco: auth.DISCO, auth,
  tokens: require('../estoque-girassol/tokenManager'), religar: 'autorize de novo o Estoque da Girassol no Bling', reservasGoogle: ['AMBIMG', 'GOODIMG'], icone: 'icone.png', grupoCanva: 'das-tres',
});
