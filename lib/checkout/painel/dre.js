'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   O DRE — a TELA, peça única (23/12/2026, docs/NORTE-DRE.md, D7). Modelo lib/checkout/painel/dre.html
   com a MARCA da empresa (LOGO, PREFIXO, NOME); servida por lib/checkout/rotas-dre (só admin). Os
   números chegam por /dre-mes-ler.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const { paraTela } = require('../../dre-linhas');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('dre: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'dre.html'), 'utf8');
  let html = _modelo.split('/*LINHAS*/').join(paraTela());   /* (as linhas do mês: as mesmas da planilha) */
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('dre: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
