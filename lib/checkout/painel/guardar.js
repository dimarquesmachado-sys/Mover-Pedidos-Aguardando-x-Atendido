'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   🚚 A GUARDAR — a TELA, peça única (07/12/2026 — passo 4 do WMS, docs/NORTE-WMS.md). Modelo lib/checkout/painel/guardar.html
   com a MARCA do painel da empresa (LOGO, PREFIXO, NOME), como a separação pela posição; as rotas são as de
   lib/checkout/rotas-galpao-entradas.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('guardar: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'guardar.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área no <title> e em cima do nome da tela, com a versão do WMS */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'guardar', !!(opcoes && opcoes.admin), { sair: true }));
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('guardar: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
