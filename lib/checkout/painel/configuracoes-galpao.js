'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   ⚙️ CONFIGURAÇÕES DO WMS — a TELA, peça única (09/12/2026). Modelo lib/checkout/painel/configuracoes-galpao.html com a MARCA do
   painel da empresa (LOGO, PREFIXO, NOME), como as outras telas do WMS; servida por lib/checkout/rotas-galpao-configuracoes
   (só admin).
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('configuracoes-galpao: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'configuracoes-galpao.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'configuracoes', true, { sair: true }));   /* (só admin chega aqui) */
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('configuracoes-galpao: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
