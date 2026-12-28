'use strict';
/* quem entra na tela de Imagens da AMBTotal: os administradores da AMBTotal (AMBBKP_ADMIN) e quem mais estiver em AMBIMG_USUARIOS (lib/drive-imagens-acesso).
   As sessões ficam ao lado dos tokens, onde sempre estiveram: ninguém precisa entrar de novo. */
const DISCO = require('path').dirname(process.env.AMBIMG_TOKEN_FILE || '/data/amb-drive-imagens/bling-tokens.json');
const acesso = require('../lib/drive-imagens-acesso').criar({ prefixo: 'AMBIMG', tag: 'AMBBKP', disco: DISCO });
module.exports = { ...acesso, DISCO, get totalUsuarios() { return acesso.listarUsuarios().length; } };
