'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   ENDEREÇOS DO GALPÃO — a TELA, peça única (30/11/2026). Modelo lib/checkout/painel/enderecos.html com a MARCA do painel
   da empresa (LOGO, PREFIXO, NOME), como a contagem. O desenho da etiqueta (etiqueta-endereco.js) entra INTEIRO no lugar
   do marcador ETIQUETA_JS, o do mapa do galpão (mapa-galpao.js, 01/12) no lugar do MAPA_JS e o que escreve o PDF das
   etiquetas (pdf-etiquetas.js, 01/12) no lugar do PDF_JS: o mesmo arquivo que os testes carregam no Node é o que o
   navegador roda. O desenho da planta clicável (planta-galpao.html, gerado por
   scripts/gerar-planta-tela.js) entra no lugar de PLANTA.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null, _etiqueta = null, _mapa = null, _planta = null, _pdf = null;
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('enderecos: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'enderecos.html'), 'utf8');
  if (_etiqueta == null) _etiqueta = fs.readFileSync(path.join(__dirname, 'etiqueta-endereco.js'), 'utf8');
  if (_mapa == null) _mapa = fs.readFileSync(path.join(__dirname, 'mapa-galpao.js'), 'utf8');
  if (_planta == null) _planta = fs.readFileSync(path.join(__dirname, 'planta-galpao.html'), 'utf8');
  if (_pdf == null) _pdf = fs.readFileSync(path.join(__dirname, 'pdf-etiquetas.js'), 'utf8');
  if (/<\/script/i.test(_etiqueta)) throw new Error('enderecos: o desenho da etiqueta fecharia o <script> da tela');
  if (/<\/script/i.test(_mapa)) throw new Error('enderecos: o mapa do galpão fecharia o <script> da tela');
  if (/<\/script/i.test(_pdf)) throw new Error('enderecos: o PDF das etiquetas fecharia o <script> da tela');
  if (/<\/?script|\{\{/i.test(_planta)) throw new Error('enderecos: o desenho da planta tem <script> ou marcador');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = html.split('{{PLANTA}}').join(require('./mapa-galpao').esticavel(_planta));   /* o desenho do galpão (01/12), gerado por scripts/gerar-planta-tela.js; pode esticar pros lados (--ex) */
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área (01/12 (8)): no <title> e em cima do nome da tela — com a versão do WMS embaixo (02/12) */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'enderecos', !!(opcoes && opcoes.admin), { instrucoes: true }));   /* 02/12: o 📖 Instruções na barra, como no Mapeamento */
  html = html.split('/*{{ETIQUETA_JS}}*/').join(_etiqueta);   /* o marcador fica num comentário: o modelo é JS válido pro detector de órfãos */
  html = html.split('/*{{MAPA_JS}}*/').join(_mapa);
  html = html.split('/*{{PDF_JS}}*/').join(_pdf);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('enderecos: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
