'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   SEPARAR PELA POSIÇÃO — a TELA, peça única (05/12/2026 — passos 1+2 do WMS, parte (b2), docs/NORTE-WMS.md). Modelo
   lib/checkout/painel/separar.html com a MARCA do painel da empresa (LOGO, PREFIXO, NOME), como o Mapeamento e a aprovação;
   a câmera do celular como leitor é a do Mapeamento (camera-galpao.js, inteira no lugar do CAMERA_JS).
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null, _camera = null, _som = null;
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('separar: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'separar.html'), 'utf8');
  if (_camera == null) _camera = fs.readFileSync(path.join(__dirname, 'camera-galpao.js'), 'utf8');
  if (/<\/script/i.test(_camera)) throw new Error('separar: a câmera fecharia o <script> da tela');
  if (_som == null) _som = fs.readFileSync(path.join(__dirname, 'som-bipe.js'), 'utf8');   /* 06/12 — o som do bipe lido / com erro */
  if (/<\/script|\{\{/i.test(_som)) throw new Error('separar: o som do bipe tem <script> ou marcador');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área no <title> e em cima do nome da tela, com a versão do WMS */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'separar', !!(opcoes && opcoes.admin), { sair: true }));
  html = html.split('/*{{CAMERA_JS}}*/').join(_camera).split('/*{{SOM_JS}}*/').join(_som);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('separar: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
