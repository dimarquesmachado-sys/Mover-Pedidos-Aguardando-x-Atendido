'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   LOCALIZAÇÃO — a TELA, peça única (30/11/2026). Modelo lib/checkout/painel/localizacao.html com a MARCA do painel da
   empresa (LOGO, PREFIXO, NOME), como a contagem e os endereços.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('localizacao: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'localizacao.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'localizacao', !!(opcoes && opcoes.admin)));
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('localizacao: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
