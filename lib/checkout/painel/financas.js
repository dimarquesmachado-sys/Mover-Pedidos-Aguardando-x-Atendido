'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O FINANCEIRO DA EMPRESA — a TELA do arquivo, peça única (25/12/2026, F1). Modelo lib/checkout/painel/financas.html
   com a MARCA da empresa (LOGO, PREFIXO, NOME); servida por lib/checkout/rotas-dre (só admin). Os
   dados chegam por /financas-ler.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const { aplicar } = require('../../versao-arquivo');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('financas: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'financas.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('financas: sobrou marcador sem valor');
  return aplicar(html);   /* (a versão do leitor de foto: lib/versao-arquivo) */
}
module.exports = { renderizar, CAMPOS };
