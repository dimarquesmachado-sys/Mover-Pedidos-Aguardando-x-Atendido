'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   📏 MEDIDAS DO GALPÃO — a TELA, peça única (15/12/2026). Modelo lib/checkout/painel/medidas-galpao.html com a MARCA do painel da
   empresa (LOGO, PREFIXO, NOME), como as outras telas do WMS; servida por lib/checkout/rotas-galpao-medidas (qualquer pessoa logada:
   quem mede é a equipe). O mapa é o MESMO dos 📊 Relatórios — o desenho da planta (planta-galpao.html) como fundo e um botão por
   prédio por cima (relatorio-planta-galpao.js, RELATORIO_PLANTA_JS) — e o das ruas em fileiras dos 🏷️ Endereços (mapa-galpao.js,
   MAPA_JS): as peças entram INTEIRAS no lugar dos marcadores, o mesmo arquivo que os testes carregam no Node.
   `opcoes.admin`: quem pediu a página é admin (os itens só de admin entram no menu) — quem decide é a rota, pela sessão.
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
const PECAS = [['/*{{MAPA_JS}}*/', 'mapa-galpao.js'], ['/*{{RELATORIO_PLANTA_JS}}*/', 'relatorio-planta-galpao.js']];
let _modelo = null, _pecas = null, _planta = null;
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('medidas-galpao: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'medidas-galpao.html'), 'utf8');
  if (_pecas == null) _pecas = PECAS.map(([marcador, arquivo]) => [marcador, fs.readFileSync(path.join(__dirname, arquivo), 'utf8')]);
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'medidas', !!(opcoes && opcoes.admin), { sair: true }));
  /* o desenho da planta: o fundo e os retângulos (lidos uma vez; o arquivo é gerado — scripts/gerar-planta-tela.js) */
  if (_planta == null) {
    const P = require('./relatorio-planta-galpao'), desenho = fs.readFileSync(path.join(__dirname, 'planta-galpao.html'), 'utf8');
    if (/<\/?script|\{\{/i.test(desenho)) throw new Error('medidas-galpao: o desenho da planta tem <script> ou marcador');
    _planta = { fundo: P.fundo(desenho), geo: JSON.stringify(P.geometria(desenho)) };
  }
  for (const [marcador, valor] of [['{{PLANTA}}', _planta.fundo], ['/*{{PLANTA_GEO}}*/null', _planta.geo]]) {
    if (html.split(marcador).length !== 2) throw new Error('medidas-galpao: o marcador ' + marcador + ' não está uma vez no modelo');
    html = html.replace(marcador, () => valor);
  }
  /* (as peças por último, e por função: o texto delas não é procurado pelos marcadores de cima, nem o `$` delas vira troca) */
  for (const [marcador, codigo] of _pecas) {
    if (html.split(marcador).length !== 2) throw new Error('medidas-galpao: o marcador ' + marcador + ' não está uma vez no modelo');
    html = html.replace(marcador, () => codigo);
  }
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('medidas-galpao: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS, PECAS };
