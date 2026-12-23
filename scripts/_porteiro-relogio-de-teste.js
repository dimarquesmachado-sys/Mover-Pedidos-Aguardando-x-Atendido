'use strict';
/* 22/12 (Codex A085) — desde que a varredura do ML Full pede a vez ao porteiro do Bling como FUNDO (1 consulta a cada 2 s),
   os testes dela passariam a levar minutos de relógio de verdade — e dividiriam o arquivo de estado do porteiro com os
   outros testes da bateria (a pausa de um vazaria pro outro). Quem dá `require` nisto ANTES de carregar o ml-full ganha:
   o estado do porteiro numa pasta só dele e o relógio DO PORTEIRO andando sozinho (cada leitura avança 2,1 s). O ritmo do
   porteiro em si é provado em scripts/teste-ml-full-porteiro-fundo.js e nos testes do bling-ritmo. */
const fs = require('fs');
const os = require('os');
const path = require('path');
if (!process.env.BLING_RITMO_DIR) process.env.BLING_RITMO_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ritmo-teste-'));
const R = require('../bling-ritmo')._interno;
let t = Date.now();
R._agoraRef.fn = () => (t += 2100);
module.exports = { porteiro: R, ajustar(ms) { t = ms; } };
