'use strict';
/* ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
   LOCALIZAÇÃO — a TELA, peça única (30/11/2026). Modelo lib/checkout/painel/localizacao.html com a MARCA do painel da
   empresa (LOGO, PREFIXO, NOME), como a contagem e os endereços. 01/12 — o inventário: entram INTEIROS o mapa
   (mapa-galpao.js, no MAPA_JS), as peças do inventário (inventario-galpao.js, no INVENTARIO_JS) e o desenho da planta
   (planta-galpao.html, no PLANTA) — os mesmos arquivos que os testes carregam e que os Endereços usam.
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const codigoBarras = fs.readFileSync(path.join(__dirname, 'etiqueta-endereco.js'), 'utf8');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
let _modelo = null, _mapa = null, _inv = null, _planta = null, _camera = null, _som = null, _ean = null, _medida = null, _etq = null, _semEan = null, _pendente = null, _ocup = null, _oque = null, _peso = null, _medPeca = null, _acertar = null, _cabe = null;
/* `opcoes.admin`: quem pediu a página é admin (o ✅ Aprovar entra nos atalhos) — quem decide é a rota, pela sessão */
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('localizacao: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = require('./tela-em-pecas').ler(path.join(__dirname, 'localizacao.html'));   /* 29/12 (Codex A343): com o estilo, que mora em localizacao-estilo.css */
  if (_mapa == null) _mapa = fs.readFileSync(path.join(__dirname, 'mapa-galpao.js'), 'utf8');
  if (_inv == null) _inv = fs.readFileSync(path.join(__dirname, 'inventario-galpao.js'), 'utf8');
  if (_planta == null) _planta = fs.readFileSync(path.join(__dirname, 'planta-galpao.html'), 'utf8');
  if (_camera == null) _camera = fs.readFileSync(path.join(__dirname, 'camera-galpao.js'), 'utf8');   /* 03/12 — a câmera do celular como leitor */
  if (/<\/script/i.test(_mapa)) throw new Error('localizacao: o mapa do galpão fecharia o <script> da tela');
  if (/<\/script/i.test(_inv)) throw new Error('localizacao: o inventário fecharia o <script> da tela');
  if (/<\/script/i.test(_camera)) throw new Error('localizacao: a câmera fecharia o <script> da tela');
  if (_som == null) _som = fs.readFileSync(path.join(__dirname, 'som-bipe.js'), 'utf8');   /* 06/12 — o som do bipe lido / com erro */
  if (/<\/script|\{\{/i.test(_som)) throw new Error('localizacao: o som do bipe tem <script> ou marcador');
  if (/<\/?script|\{\{/i.test(_planta)) throw new Error('localizacao: o desenho da planta tem <script> ou marcador');
  if (_ean == null) _ean = fs.readFileSync(path.join(__dirname, 'ean-bling-galpao.js'), 'utf8');   /* 07/12 (v120) — o código bipado tem que ser o que a expedição aceita */
  if (/<\/script|\{\{/i.test(_ean)) throw new Error('localizacao: o EAN do Bling tem <script> ou marcador');
  if (_medida == null) _medida = fs.readFileSync(path.join(__dirname, 'caixa-medida-galpao.js'), 'utf8');   /* 09/12 (v138) — 📏 a medida da caixa master */
  if (/<\/script|\{\{/i.test(_medida)) throw new Error('localizacao: a medida da caixa tem <script> ou marcador');
  if (_etq == null) _etq = fs.readFileSync(path.join(__dirname, 'etiquetar-caixas-galpao.js'), 'utf8');   /* 11/12 (v153) — 🏷️ etiquetar as caixas master */
  if (/<\/script|\{\{/i.test(_etq)) throw new Error('localizacao: o etiquetar tem <script> ou marcador');
  if (_semEan == null) _semEan = fs.readFileSync(path.join(__dirname, 'sem-etiqueta-ean-galpao.js'), 'utf8');   /* 11/12 (v155) — 🏷️ as peças sem etiqueta EAN */
  if (/<\/script|\{\{/i.test(_semEan)) throw new Error('localizacao: o sem etiqueta EAN tem <script> ou marcador');
  if (_pendente == null) _pendente = fs.readFileSync(path.join(__dirname, 'cadastro-pendente-galpao.js'), 'utf8');   /* 11/12 (Codex, revisão de 11/12) — 🔖 o cadastro de caixa que ficou sem resposta */
  if (/<\/script|\{\{/i.test(_pendente)) throw new Error('localizacao: o cadastro pendente tem <script> ou marcador');
  if (_ocup == null) _ocup = fs.readFileSync(path.join(__dirname, 'ocupacao-mapa-galpao.js'), 'utf8');   /* 11/12 — 🥛 / 🎨 quanto cada prédio está cheio no 🗺️ Mapa */
  if (/<\/script|\{\{/i.test(_ocup)) throw new Error('localizacao: a ocupação do mapa tem <script> ou marcador');
  if (_oque == null) _oque = fs.readFileSync(path.join(__dirname, 'soltas-mover-galpao.js'), 'utf8');   /* 23/12 (6g4) — 📦+🧩 o que vai no ➡️ Mover da posição com caixas fechadas e soltas */
  if (/<\/script|\{\{/i.test(_oque)) throw new Error('localizacao: o "o que vai" do Mover tem <script> ou marcador');
  if (_peso == null) _peso = fs.readFileSync(path.join(__dirname, 'peso-medida-galpao.js'), 'utf8');   /* 24/12 — ⚖️📏 o produto sem peso ou sem medida no Bling */
  if (/<\/script|\{\{/i.test(_peso)) throw new Error('localizacao: o peso e a medida do produto têm <script> ou marcador');
  if (_medPeca == null) _medPeca = fs.readFileSync(path.join(__dirname, 'medida-peca-galpao.js'), 'utf8');   /* 01/01/2027 — 📏 a peça solta medida pela equipe */
  if (/<\/script|\{\{/i.test(_medPeca)) throw new Error('localizacao: a medida da peça tem <script> ou marcador');
  if (_acertar == null) _acertar = fs.readFileSync(path.join(__dirname, 'acertar-caixas-galpao.js'), 'utf8');   /* 01/01/2027 — 📦 quantas caixas são de verdade */
  if (/<\/script|\{\{/i.test(_acertar)) throw new Error('localizacao: o acerto das caixas tem <script> ou marcador');
  if (_cabe == null) _cabe = fs.readFileSync(path.join(__dirname, 'caixa-cabe-galpao.js'), 'utf8');   /* 01/01/2027 — 📦 o aviso das caixas que não caberiam, antes de lançar */
  if (/<\/script|\{\{/i.test(_cabe)) throw new Error('localizacao: o aviso da caixa que não cabe tem <script> ou marcador');
  let html = require('./painel-galpao').incluirImpressao(_modelo);
  html = html.replace('/*{{BARRAS_JS}}*/', () => codigoBarras);
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = html.split('{{PLANTA}}').join(require('./mapa-galpao').esticavel(_planta));   /* o desenho pode esticar pros lados (--ex) */
  html = require('./atalhos-galpao').porArea(html);   /* o nome da área (01/12 (8)): no <title> e em cima do nome da tela — com a versão do WMS embaixo (02/12) */
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'localizacao', !!(opcoes && opcoes.admin), { instrucoes: true, desfazer: true, sair: true }));   /* 03/12: o ↩️ Desfazer lançamento no "opções"; 04/12: o 🚪 Sair */
  /* 04/12 — de quem é a tela, pro selo do produto daqui (só com o galpão dividido com a vizinha; sem: null). JSON com o
     "<" escapado (não fecha o <script>) */
  const casa = opcoes && opcoes.casa && opcoes.casa.id && opcoes.casa.nome ? { id: String(opcoes.casa.id), nome: String(opcoes.casa.nome) } : null;
  html = html.split('/*{{CASA}}*/null').join(JSON.stringify(casa).replace(/</g, '\\u003c'));
  html = html.split('/*{{ADMIN}}*/false').join(opcoes && opcoes.admin ? 'true' : 'false');   /* 11/12 — o resumo por empresa do 📊 Todo o estoque, só pro admin */
  /* 04/12 — a versão do WMS desta página (o Mapeamento se atualiza sozinho quando a do servidor muda) */
  html = html.split("/*{{WMS_VERSAO}}*/''").join(JSON.stringify(require('./atalhos-galpao').versaoId()));
  html = html.split('/*{{MAPA_JS}}*/').join(_mapa).split('/*{{INVENTARIO_JS}}*/').join(_inv).split('/*{{CAMERA_JS}}*/').join(_camera).split('/*{{SOM_JS}}*/').join(_som).split('/*{{EAN_BLING_JS}}*/').join(_ean).split('/*{{CAIXA_MEDIDA_JS}}*/').join(_medida).split('/*{{ETIQUETAR_JS}}*/').join(_etq).split('/*{{PENDENTE_JS}}*/').join(_pendente).split('/*{{SEM_EAN_JS}}*/').join(_semEan);
  html = html.split('/*{{OCUPACAO_JS}}*/').join(_ocup).split('/*{{SOLTAS_MOVER_JS}}*/').join(_oque).split('/*{{PESO_MEDIDA_JS}}*/').join(_peso).split('/*{{MEDIDA_PECA_JS}}*/').join(_medPeca).split('/*{{ACERTAR_CAIXAS_JS}}*/').join(_acertar).split('/*{{CAIXA_CABE_JS}}*/').join(_cabe);
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('localizacao: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS };
