'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   AS NOTAS DO DRE — a TELA, peça única (24/12/2026, P5a). Modelo lib/checkout/painel/dre-notas.html
   com a MARCA da empresa (LOGO, PREFIXO, NOME); servida por lib/checkout/rotas-dre (só admin). Os
   números chegam por /dre-notas-ler.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('dre-notas: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'dre-notas.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('dre-notas: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
