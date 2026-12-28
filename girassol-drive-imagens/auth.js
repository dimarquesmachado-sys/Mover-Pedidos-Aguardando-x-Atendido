'use strict';
/* quem entra na tela de Imagens da Girassol: GIRIMG_USUARIOS, ou — sem ela — os administradores do checkout da Girassol (lib/drive-imagens-acesso) */
const DISCO = process.env.GIRIMG_DISCO || '/data/girassol-drive-imagens';
module.exports = Object.assign(require('../lib/drive-imagens-acesso').criar({ prefixo: 'GIRIMG', tag: 'GIRABKP', disco: DISCO }), { DISCO });
