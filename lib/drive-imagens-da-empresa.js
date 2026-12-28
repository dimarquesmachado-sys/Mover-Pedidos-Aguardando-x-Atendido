'use strict';
/* lib/drive-imagens-da-empresa.js — o acesso ao Bling do módulo de imagens de cada empresa (28/12/2026), pra quem está fora dele: a Esteira (fotos do TikTok) e o conector.
   Convenção: a pasta é <id>-drive-imagens; a AMBTotal é a exceção histórica. Empresa sem o módulo → null. */
const fs = require('fs'), path = require('path');
const EXCECAO = { ambtotal: 'amb' };
function pastaDe(empresa) {
  const id = String(empresa || '').toLowerCase(); if (!/^[a-z0-9]{2,30}$/.test(id)) return null;
  const pasta = (EXCECAO[id] || id) + '-drive-imagens'; return fs.existsSync(path.join(__dirname, '..', pasta, 'index.js')) ? pasta : null;
}
/** @returns {any} o cliente do Bling (lib/drive-imagens-bling) da empresa, ou null */
const blingDe = (empresa) => { const p = pastaDe(empresa); return p ? require('../' + p).bling || null : null; };
module.exports = { pastaDe, blingDe };
