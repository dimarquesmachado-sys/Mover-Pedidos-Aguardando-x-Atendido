'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   🤖 OS AGENTES VENDEDORES — a TELA, peça única (25/12/2026). Modelo lib/checkout/painel/agentes.html
   com a MARCA da empresa (LOGO, PREFIXO, NOME); servida por lib/checkout/rotas-agentes (só admin). Os
   números chegam por /agentes-ler e /agentes-fatura.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('agentes: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'agentes.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('agentes: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
