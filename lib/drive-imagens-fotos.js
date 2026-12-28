'use strict';
/* lib/drive-imagens-fotos.js — a tela de criar as 12 fotos de um produto (amb-drive-imagens e good-drive-imagens): o GPT e o Gemini
   em janelas ao lado, e a pastinha com as 12 posições. O dono, 27/12/2026: "a gente já assina os planos aqui do GPT e do Gemini".
   A foto é montada no navegador (tamanho, logo, clarear) e guardada nele por SKU; pro Drive e pro Bling ela vai
   pelas rotas do lib/drive-imagens-pastinha.js. */
const fs = require('fs');
const path = require('path');
const versaoArquivo = require('./versao-arquivo');

/** A tela. `logo`: o endereço do logo da empresa, ou '' (a pessoa escolhe na tela). */
function tela({ pasta, sessao, empresa, logo }) {
  return versaoArquivo.aplicar(fs.readFileSync(path.join(__dirname, 'drive-imagens-fotos-tela.html'), 'utf8'))
    .split('{{PASTA}}').join(pasta).split('{{SESSAO}}').join(sessao).split('{{EMPRESA}}').join(empresa).split('{{LOGO}}').join(logo || '');
}

/** A página que liga o Google Drive (uma vez por empresa): o script, com um lugar marcado pra senha que nasce no navegador. */
function telaLigar({ pasta, sessao, empresa }) {
  const gs = fs.readFileSync(path.join(__dirname, '..', 'docs', 'apps-script-fotos.gs'), 'utf8');
  return fs.readFileSync(path.join(__dirname, 'drive-imagens-ligar-tela.html'), 'utf8')
    .split('{{PASTA}}').join(pasta).split('{{SESSAO}}').join(sessao).split('{{EMPRESA}}').join(empresa)
    .replace('{{SCRIPT}}', () => JSON.stringify(gs).replace(/</g, '\\u003c'));
}

module.exports = { tela, telaLigar };
