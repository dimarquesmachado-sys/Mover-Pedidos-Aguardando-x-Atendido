'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   🚚 A GUARDAR — a TELA, peça única (07/12/2026 — passo 4 do WMS, docs/NORTE-WMS.md). Modelo lib/checkout/painel/guardar.html
   com a MARCA do painel da empresa (LOGO, PREFIXO, NOME), como a separação pela posição; as rotas são as de
   lib/checkout/rotas-galpao-entradas. (v119) A câmera do celular como leitor e o som do bipe são os da separação
   (camera-galpao.js e som-bipe.js, inteiros no lugar do CAMERA_JS e do SOM_JS).
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null, _camera = null, _som = null, _peso = null;
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('guardar: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'guardar.html'), 'utf8');
  if (_camera == null) _camera = fs.readFileSync(path.join(__dirname, 'camera-galpao.js'), 'utf8');
  if (/<\/script/i.test(_camera)) throw new Error('guardar: a câmera fecharia o <script> da tela');
  if (_som == null) _som = fs.readFileSync(path.join(__dirname, 'som-bipe.js'), 'utf8');
  if (/<\/script|\{\{/i.test(_som)) throw new Error('guardar: o som do bipe tem <script> ou marcador');
  if (_peso == null) _peso = fs.readFileSync(path.join(__dirname, 'peso-medida-galpao.js'), 'utf8');   /* 24/12 — ⚖️📏 o produto sem peso ou sem medida no Bling */
  if (/<\/script|\{\{/i.test(_peso)) throw new Error('guardar: o peso e a medida do produto têm <script> ou marcador');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área no <title> e em cima do nome da tela, com a versão do WMS */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'guardar', !!(opcoes && opcoes.admin), { sair: true }));
  html = html.split('/*{{CAMERA_JS}}*/').join(_camera).split('/*{{SOM_JS}}*/').join(_som).split('/*{{PESO_MEDIDA_JS}}*/').join(_peso);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('guardar: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
