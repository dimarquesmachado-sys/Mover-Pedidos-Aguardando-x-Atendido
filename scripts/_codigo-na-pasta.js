'use strict';
/* 26/12/2026 — o código de ANTES (scripts/fixtures) rodando COMO SE estivesse na pasta da empresa, sem criar arquivo nela. Sete testes
   gravavam um `_…_teste.js` lá por alguns instantes, pro `require('./base')` dele achar o da empresa; com vários testes de cada vez,
   quem varresse a pasta naquele momento pegava o arquivo. O Node compila o texto com o caminho dito: os requires relativos, o
   __dirname e o cache dos vizinhos são os de lá. */
const Module = require('module'), path = require('path');
module.exports = function codigoNaPasta(arquivo, fonte) {
  const m = new Module(arquivo, null);
  m.filename = arquivo; m.paths = Module._nodeModulePaths(path.dirname(arquivo));
  m._compile(fonte, arquivo); m.loaded = true;
  return m.exports;
};
