'use strict';
/* 29/12/2026 (Codex A343) — O TEXTO DA ESTEIRA INTEIRA PROS TESTES. O ct-esteira.js foi dividido (a planilha, a tela do Bling, o quadro na tela, a sincronização de
   preço, o resumo): teste que procura um trecho no fonte lê por aqui — a Esteira e, em seguida, as peças que saíram dela, cada uma inteira. */
const fs = require('fs'), path = require('path');
const T = path.join(__dirname, '..', 'toolbox-extensao');
const PECAS = ['ct-esteira-planilha.js', 'ct-esteira-bling.js', 'ct-esteira-janela.js', 'ct-esteira-sinc-preco.js', 'ct-esteira-resumo.js'];
const lerEsteira = () => ['ct-esteira.js'].concat(PECAS).map((f) => fs.readFileSync(path.join(T, f), 'utf8')).join('\n');
module.exports = { lerEsteira, PECAS };
