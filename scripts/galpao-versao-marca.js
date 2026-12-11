'use strict';
/* A IMPRESSÃO DIGITAL DOS ARQUIVOS DO WMS — `node scripts/galpao-versao-marca.js` mostra a marca dos arquivos como estão (a versão
   é automática desde 11/12/2026: lib/galpao-versao › lib/versao-automatica; nada pra subir à mão). */
module.exports = require('../lib/galpao-versao');
if (require.main === module) console.log(module.exports.marca());
