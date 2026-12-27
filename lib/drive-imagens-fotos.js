'use strict';
/* lib/drive-imagens-fotos.js — a tela de criar as 12 fotos de um produto (amb-drive-imagens e good-drive-imagens): o GPT e o Gemini
   em janelas ao lado, e a pastinha com as 12 posições. O dono, 27/12/2026: "a gente já assina os planos aqui do GPT e do Gemini".
   A foto é montada no navegador (tamanho, logo, clarear) e baixada numerada; nada passa pelo servidor. */
const fs = require('fs');
const path = require('path');

/** A tela. `logo`: o endereço do logo da empresa, ou '' (a pessoa escolhe na tela). */
function tela({ pasta, empresa, logo }) {
  return fs.readFileSync(path.join(__dirname, 'drive-imagens-fotos-tela.html'), 'utf8')
    .split('{{PASTA}}').join(pasta).split('{{EMPRESA}}').join(empresa).split('{{LOGO}}').join(logo || '');
}

module.exports = { tela };
