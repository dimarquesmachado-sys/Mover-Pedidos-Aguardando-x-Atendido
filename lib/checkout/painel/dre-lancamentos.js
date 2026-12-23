'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   OS LANÇAMENTOS DO DRE — a TELA, peça única (23/12/2026, docs/NORTE-DRE.md, D2). Modelo lib/checkout/painel/dre-lancamentos.html
   com a MARCA da empresa (LOGO, PREFIXO, NOME); servida por lib/checkout/rotas-dre (só admin). As
   categorias e os sócios chegam com os dados (/dre-lancamentos-ler).
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('dre-lancamentos: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'dre-lancamentos.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('dre-lancamentos: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
