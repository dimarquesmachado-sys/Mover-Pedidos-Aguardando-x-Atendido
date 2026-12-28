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
const PASSO_PASTA = '<li>No Google Drive da empresa, ache a pasta onde ficam as pastinhas com o nome do SKU (se não tem, crie uma). Clique com o botão direito nela → <b>Compartilhar</b>, cole este e-mail, deixe como <b>Editor</b> e envie:'
  + '<div class="l"><code id="em" aria-live="polite">…</code> <button id="ce">Copiar o e-mail</button></div>Depois abra a pasta, copie o endereço lá de cima do navegador e cole aqui:<input id="mae" placeholder="https://drive.google.com/drive/folders/…" aria-label="Link da pasta das imagens"></li>';
/* `escolhePasta`: a empresa que ainda não tem a pasta no Render diz qual é aqui mesmo (28/12, a Girassol) */
function telaLigar({ pasta, sessao, empresa, escolhePasta }) {
  const gs = fs.readFileSync(path.join(__dirname, '..', 'docs', 'apps-script-fotos.gs'), 'utf8');
  return fs.readFileSync(path.join(__dirname, 'drive-imagens-ligar-tela.html'), 'utf8')
    .split('{{PASTA}}').join(pasta).split('{{SESSAO}}').join(sessao).split('{{EMPRESA}}').join(empresa)
    .replace('{{PASSO_PASTA}}', escolhePasta ? PASSO_PASTA : '')
    .replace('{{SCRIPT}}', () => JSON.stringify(gs).replace(/</g, '\\u003c'));
}

module.exports = { tela, telaLigar };
