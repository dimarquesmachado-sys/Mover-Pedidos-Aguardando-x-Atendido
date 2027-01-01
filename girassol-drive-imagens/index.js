'use strict';
/* /girassol-drive-imagens — as imagens da Girassol: Drive → Bling, 🖼️ Fotos IA e kits. Só a ficha dela; o código é lib/drive-imagens-empresa (28/12/2026, o dono: "faz o da
   Girassol então funcionar"). O Bling (01/01/2027) é um app só das imagens dela (GIRIMG_BLING_*), como na GOOD e na AMBTotal: o do Estoque, usado até aqui, não tem a permissão "Salvar
   imagens dos Produtos", e o Bling aceitava a foto sem gravar. O do Estoque só vale até esse app ser autorizado, em /girassol-drive-imagens/setup. */
const auth = require('./auth'), E = { pasta: 'girassol-drive-imagens', prefixo: 'GIRIMG', empresa: 'Magazine Girassol' };
module.exports = require('../lib/drive-imagens-empresa').criar({
  ...E, sessao: 'girimg_token', conta: 'girassol', disco: auth.DISCO, auth,
  app: require('../lib/drive-imagens-app-bling').criar({ ...E, minuto: '37 3 * * *', tokenManager: require('../lib/drive-imagens-token-bling').criar({ ...E, disco: auth.DISCO }), enquanto: require('../estoque-girassol/tokenManager') }),
  reservasGoogle: ['AMBIMG', 'GOODIMG'], icone: 'icone.png', grupoCanva: 'das-tres',
});
