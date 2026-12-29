'use strict';
/* 29/12/2026 (revisão geral do WMS) — O ARQUIVO EXISTE? COM "NÃO SEI" SEPARADO DE "NÃO".
   O `fs.existsSync` responde `false` pra QUALQUER erro do disco (o disco que falhou, sem permissão, arquivos abertos demais) — não só pro
   arquivo que não existe. Nos cadastros do galpão isso virava "ainda não tem nada", e a gravação seguinte trocava a contagem inteira por
   um arquivo novo. Aqui: existe → true; não existe → false
   (nem o arquivo, ou o caminho passa por um arquivo que não é pasta: gravar ali falha e diz); o disco não respondeu → LANÇA, e quem lê trata como ilegível (não grava por cima). */
const fs = require('fs');
module.exports = function arquivoExiste(arquivo) {
  try { fs.statSync(arquivo); return true; }
  catch (e) { if (e && (e.code === 'ENOENT' || e.code === 'ENOTDIR')) return false; throw e; }
};
