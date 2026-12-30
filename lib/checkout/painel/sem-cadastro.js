'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   🚫 SEM CADASTRO NO BLING — a TELA do admin, peça única (30/12/2026). Modelo lib/checkout/painel/sem-cadastro.html com a MARCA do painel da
   empresa (LOGO, PREFIXO, NOME), como as outras telas do WMS; servida por lib/checkout/rotas-sem-cadastro (só admin).
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('sem-cadastro: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'sem-cadastro.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'sem-cadastro', true, { sair: true }));   /* (só admin chega aqui) */
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('sem-cadastro: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
