'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   ⬇️ REPOSIÇÃO — a TELA, peça única (18/12/2026 — passo 8b1d2 do docs/NORTE-ESTOQUE-INTELIGENTE.md). Modelo
   lib/checkout/painel/repor.html com a MARCA do painel da empresa (LOGO, PREFIXO, NOME), como a 🗃️ Caixa master pendente; servida
   pela rota do Mapeamento (lib/checkout/rotas-galpao-local, GET /localizacao-repor — o POST do mesmo caminho é o fazer). Entra
   inteiro o som do bipe (som-bipe.js).
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null, _som = null;
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('repor: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'repor.html'), 'utf8');
  if (_som == null) _som = fs.readFileSync(path.join(__dirname, 'som-bipe.js'), 'utf8');
  if (/<\/script|\{\{/i.test(_som)) throw new Error('repor: o som do bipe tem <script> ou marcador');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área no <title> e em cima do nome da tela, com a versão do WMS */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'repor', !!(opcoes && opcoes.admin), { sair: true }));
  html = html.split('/*{{SOM_JS}}*/').join(_som);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('repor: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
