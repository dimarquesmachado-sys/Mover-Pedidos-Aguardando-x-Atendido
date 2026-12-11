'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   🔖 CAIXAS COM CÓDIGO — a TELA, peça única (10/12/2026 — WMS v144, a 2ª parte do LPN). Modelo
   lib/checkout/painel/caixa-codigo.html com a MARCA do painel da empresa (LOGO, PREFIXO, NOME), como a 🗃️ Caixa master
   pendente; servida pela rota do Mapeamento (lib/checkout/rotas-galpao-local, GET /localizacao-caixa-codigo). Entram inteiras as
   peças de sempre: a 📏 medida da caixa (caixa-medida-galpao.js), o EAN do Bling (ean-bling-galpao.js), a câmera do celular
   (camera-galpao.js) e o som do bipe (som-bipe.js).
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
const PECAS = [['CAIXA_MEDIDA_JS', 'caixa-medida-galpao.js'], ['EAN_BLING_JS', 'ean-bling-galpao.js'], ['CAMERA_JS', 'camera-galpao.js'], ['SOM_JS', 'som-bipe.js']];
let _modelo = null;
const _pecas = {};
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('caixa-codigo: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'caixa-codigo.html'), 'utf8');
  for (const [k, arq] of PECAS) {
    if (_pecas[k] == null) _pecas[k] = fs.readFileSync(path.join(__dirname, arq), 'utf8');
    if (/<\/script|\{\{/i.test(_pecas[k])) throw new Error('caixa-codigo: ' + arq + ' tem <script> ou marcador');
  }
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área no <title> e em cima do nome da tela, com a versão do WMS */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'codigos', !!(opcoes && opcoes.admin), { sair: true }));
  for (const [k] of PECAS) html = html.split('/*{{' + k + '}}*/').join(_pecas[k]);
  html = html.split('/*{{ADMIN}}*/false').join(opcoes && opcoes.admin ? 'true' : 'false');   /* (v148: o 🗑️ apagar caixa é do admin — a rota confere de novo) */
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('caixa-codigo: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
