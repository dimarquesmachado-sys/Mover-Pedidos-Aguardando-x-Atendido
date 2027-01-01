'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   CAIXA MASTER PENDENTE — a TELA, peça única (05/12/2026 — passo 3b do WMS, docs/NORTE-WMS.md). Modelo
   lib/checkout/painel/caixa-pendente.html com a MARCA do painel da empresa (LOGO, PREFIXO, NOME), como o Mapeamento e a
   separação; servida pela rota do Mapeamento (lib/checkout/rotas-galpao-local, GET /localizacao-caixas).
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null, _medida = null, _cabe = null;
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('caixa-pendente: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'caixa-pendente.html'), 'utf8');
  if (_medida == null) _medida = fs.readFileSync(path.join(__dirname, 'caixa-medida-galpao.js'), 'utf8');   /* 09/12 (v138) — 📏 a medida da caixa master */
  if (/<\/script|\{\{/i.test(_medida)) throw new Error('caixa-pendente: a medida da caixa tem <script> ou marcador');
  if (_cabe == null) _cabe = fs.readFileSync(path.join(__dirname, 'caixa-cabe-galpao.js'), 'utf8');   /* 01/01/2027 — 📦 o aviso das caixas que não caberiam */
  if (/<\/script|\{\{/i.test(_cabe)) throw new Error('caixa-pendente: o aviso da caixa que não cabe tem <script> ou marcador');
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área no <title> e em cima do nome da tela, com a versão do WMS */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'caixas', !!(opcoes && opcoes.admin), { sair: true }));
  html = html.split('/*{{CAIXA_MEDIDA_JS}}*/').join(_medida).split('/*{{CAIXA_CABE_JS}}*/').join(_cabe);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('caixa-pendente: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
