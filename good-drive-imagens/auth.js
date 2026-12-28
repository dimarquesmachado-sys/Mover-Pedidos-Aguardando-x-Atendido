'use strict';
/* quem entra na tela de Imagens da GOOD: GOODIMG_USUARIOS, ou — sem ela — os administradores do checkout da GOOD (lib/drive-imagens-acesso) */
const DISCO = require('path').dirname(process.env.GOODIMG_TOKEN_FILE || '/data/good-drive-imagens/bling-tokens.json');
module.exports = Object.assign(require('../lib/drive-imagens-acesso').criar({ prefixo: 'GOODIMG', tag: 'GOODBKP', disco: DISCO }), { DISCO });
