'use strict';
/* /amb-drive-imagens — as imagens da AMBTotal: Drive → Bling, 🖼️ Fotos IA e kits. Só a ficha dela; o código é lib/drive-imagens-empresa (28/12/2026, Codex A338: antes era uma
   cópia inteira do módulo). O Bling é o app próprio das imagens dela (AMBIMG_BLING_*), e a pasta das imagens é a do Render (AMBIMG_DRIVE_FOLDER_ID). */
const auth = require('./auth'), E = { pasta: 'amb-drive-imagens', prefixo: 'AMBIMG', empresa: 'AMBTotal' };
module.exports = require('../lib/drive-imagens-empresa').criar({
  ...E, sessao: 'ambimg_token', conta: 'ambtotal', disco: auth.DISCO, auth, escolhePasta: false, icone: 'icone.png', marca: 'marca.png', logo: 'logo-moldura.png', grupoCanva: 'das-tres',
  app: require('../lib/drive-imagens-app-bling').criar({ ...E, minuto: '27 3 * * *', tokenManager: require('./tokenManager') }), partes: { drive: require('./driveApi') },
});
