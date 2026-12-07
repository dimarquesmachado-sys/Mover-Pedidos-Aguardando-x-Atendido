'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   🔓 LOGINS ABERTOS — a TELA, peça única (06/12/2026). Modelo lib/checkout/painel/logins-abertos.html com a MARCA do painel da
   empresa (LOGO, PREFIXO, NOME), como as outras telas do WMS; servida por lib/checkout/rotas-logins-abertos (só admin).
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('logins-abertos: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'logins-abertos.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'logins', true, { sair: true }));   /* (só admin chega aqui) */
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('logins-abertos: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
