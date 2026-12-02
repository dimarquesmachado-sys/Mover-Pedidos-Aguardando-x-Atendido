'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   APROVAR A CONTAGEM — a TELA, peça única (30/11/2026). Modelo lib/checkout/painel/galpao-aprovar.html com a MARCA do painel da
   empresa (LOGO, PREFIXO, NOME), como a Localização.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
/* a tela da aprovação só é servida pra admin: os atalhos dela levam o ✅ Aprovar */
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('galpao-aprovar: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'galpao-aprovar.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área (01/12 (8)): no <title> e em cima do nome da tela — com a versão do WMS embaixo (02/12) */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'galpao-aprovar', true));
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('galpao-aprovar: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
