'use strict';
/* /good-drive-imagens — as imagens da GOOD: Drive → Bling, 🖼️ Fotos IA e kits. Só a ficha dela; o código é lib/drive-imagens-empresa (28/12/2026, Codex A338: antes era uma cópia
   inteira do módulo). O Bling é o app próprio das imagens dela (GOODIMG_BLING_*), e a pasta das imagens é a do Render (GOODIMG_DRIVE_FOLDER_ID e, só pra ler, _ANTIGA). */
const auth = require('./auth'), E = { pasta: 'good-drive-imagens', prefixo: 'GOODIMG', empresa: 'GOOD Import' };
module.exports = require('../lib/drive-imagens-empresa').criar({
  ...E, sessao: 'goodimg_token', conta: 'good', disco: auth.DISCO, auth, escolhePasta: false, icone: 'icone.png', marca: 'marca.png', grupoCanva: 'das-tres',
  app: require('../lib/drive-imagens-app-bling').criar({ ...E, minuto: '17 3 * * *', tokenManager: require('./tokenManager') }), partes: { drive: require('./driveApi') },
});
