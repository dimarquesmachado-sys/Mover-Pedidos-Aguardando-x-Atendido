'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   A 1ª CONFIGURAÇÃO DO DRE — a TELA, peça única (23/12/2026, docs/NORTE-DRE.md, D1). Modelo lib/checkout/painel/dre-configuracao.html
   com a MARCA da empresa (LOGO, PREFIXO, NOME); servida por lib/checkout/rotas-dre (só admin). As opções (regimes, bases, tipos)
   vêm de lib/dre-config: a tela não tem lista própria.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const DC = require('../../dre-config');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null;
function renderizar(marca) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('dre-configuracao: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'dre-configuracao.html'), 'utf8');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = html.split('{{OPCOES}}').join(JSON.stringify({ regimes: DC.REGIMES, bases: DC.BASES, periodos: DC.PERIODOS, tipos: DC.TIPOS, sugeridas: DC.padrao().categorias.filter((c) => c.tipo !== 'retirada').map((c) => ({ nome: c.nome, tipo: c.tipo })) }).replace(/[\\'<]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')));   /* (dentro de um texto com aspas simples: o modelo, sem montar, também é JS válido) */
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('dre-configuracao: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
