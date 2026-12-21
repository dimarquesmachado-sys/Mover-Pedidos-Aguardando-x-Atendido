'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   📊 RELATÓRIOS DO WMS — a TELA, peça única (13/12/2026). Modelo lib/checkout/painel/relatorios-galpao.html com a MARCA do painel
   da empresa (LOGO, PREFIXO, NOME), como as outras telas do WMS; servida por lib/checkout/rotas-galpao-relatorios (só admin).
   As peças que rodam no navegador entram INTEIRAS no lugar dos marcadores — o mesmo arquivo que os testes carregam no Node:
   o mapa do galpão (mapa-galpao.js, MAPA_JS), as contas do inventário (inventario-galpao.js, INVENTARIO_JS), o relatório de
   estoque (relatorio-estoque-galpao.js, RELATORIO_ESTOQUE_JS), o das saídas (relatorio-saidas-galpao.js, RELATORIO_SAIDAS_JS) e o do
   caminho do estoquista (relatorio-caminho-galpao.js, RELATORIO_CAMINHO_JS) e o do parado e do espaço (relatorio-parado-galpao.js,
   RELATORIO_PARADO_JS — 13/12, 10d), o 📏 espaço (relatorio-espaco-galpao.js, RELATORIO_ESPACO_JS — 16/12) e as 🏠 casas
   (relatorio-casas-galpao.js, RELATORIO_CASAS_JS — 17/12, passo 6f2c1 do norte do estoque) e o 📈 resultado
   (relatorio-resultado-galpao.js, RELATORIO_RESULTADO_JS — 20/12, passo 10e3b) e o ⚖️ peso (relatorio-peso-galpao.js,
   RELATORIO_PESO_JS — 21/12, passo 6h). `opcoes.casa`: { id, nome } da empresa da tela, com o
   galpão dividido (o produto sem carimbo é dela).
   13/12 — O MAPA NA PLANTA (relatorio-planta-galpao.js, RELATORIO_PLANTA_JS): o desenho do galpão (planta-galpao.html, o dos 🏷️
   Endereços e do 📍 Mapeamento) entra como FUNDO no {{PLANTA}} — sem os botões dele — e os retângulos dos prédios e das ruas vão
   em PLANTA_GEO, pra tela fazer os botões dela. O desenho que não dá pra ler estoura (a tela não sobe com o mapa pela metade).
   ───────────────────────────────────────────────────────────────────────────── */
const fs = require('fs');
const path = require('path');
const CAMPOS = ['LOGO', 'PREFIXO', 'NOME'];
const PECAS = [['/*{{MAPA_JS}}*/', 'mapa-galpao.js'], ['/*{{INVENTARIO_JS}}*/', 'inventario-galpao.js'], ['/*{{RELATORIO_ESTOQUE_JS}}*/', 'relatorio-estoque-galpao.js'],
  ['/*{{RELATORIO_SAIDAS_JS}}*/', 'relatorio-saidas-galpao.js'],   /* (13/12, 10b: o que mais sai — usa a peça do estoque: entra depois dela) */
  ['/*{{RELATORIO_CAMINHO_JS}}*/', 'relatorio-caminho-galpao.js'],   /* (13/12, 10c: o caminho do estoquista — usa as duas de antes) */
  ['/*{{RELATORIO_PLANTA_JS}}*/', 'relatorio-planta-galpao.js'],   /* (13/12: o mapa na planta do galpão — não usa nenhuma das outras) */
  ['/*{{RELATORIO_PARADO_JS}}*/', 'relatorio-parado-galpao.js'],   /* (13/12, 10d: o parado e o espaço — usa a do inventário, a do estoque e a das saídas) */
  ['/*{{RELATORIO_ESPACO_JS}}*/', 'relatorio-espaco-galpao.js'],   /* (16/12, passo 6c do norte do estoque: o 📏 espaço de cada posição — usa a do estoque) */
  ['/*{{RELATORIO_CASAS_JS}}*/', 'relatorio-casas-galpao.js'],   /* (17/12, passo 6f2c1: as 🏠 casas — usa a do estoque e a do inventário) */
  ['/*{{RELATORIO_RESULTADO_JS}}*/', 'relatorio-resultado-galpao.js'],   /* (20/12, passo 10e3b: o 📈 resultado — usa a do estoque) */
  ['/*{{RELATORIO_PESO_JS}}*/', 'relatorio-peso-galpao.js']];   /* (21/12, passo 6h: o ⚖️ peso contra os limites — usa a do inventário) */
let _modelo = null, _pecas = null, _planta = null;
function renderizar(marca, opcoes) {
  const m = marca || {};
  const faltam = CAMPOS.filter((k) => typeof m[k] !== 'string' || !m[k]);
  if (faltam.length) throw new Error('relatorios-galpao: a marca da empresa não tem ' + faltam.join(', '));
  if (_modelo == null) _modelo = fs.readFileSync(path.join(__dirname, 'relatorios-galpao.html'), 'utf8');
  if (_pecas == null) _pecas = PECAS.map(([marcador, arquivo]) => [marcador, fs.readFileSync(path.join(__dirname, arquivo), 'utf8')]);
  let html = _modelo;
  for (const k of CAMPOS) html = html.split('{{' + k + '}}').join(m[k]);
  html = require('./atalhos-galpao').porArea(html);
  html = html.split('{{ATALHOS}}').join(require('./atalhos-galpao').html(m.PREFIXO, 'relatorios', true, { sair: true }));   /* (só admin chega aqui) */
  const casa = opcoes && opcoes.casa && opcoes.casa.id && opcoes.casa.nome ? { id: String(opcoes.casa.id), nome: String(opcoes.casa.nome) } : null;
  html = html.split('/*{{CASA}}*/null').join(JSON.stringify(casa).replace(/</g, '\\u003c'));
  /* o desenho da planta: o fundo e os retângulos (lidos uma vez; o arquivo é gerado — scripts/gerar-planta-tela.js) */
  if (_planta == null) {
    const P = require('./relatorio-planta-galpao'), desenho = fs.readFileSync(path.join(__dirname, 'planta-galpao.html'), 'utf8');
    if (/<\/?script|\{\{/i.test(desenho)) throw new Error('relatorios-galpao: o desenho da planta tem <script> ou marcador');
    _planta = { fundo: P.fundo(desenho), geo: JSON.stringify(P.geometria(desenho)) };
  }
  for (const [marcador, valor] of [['{{PLANTA}}', _planta.fundo], ['/*{{PLANTA_GEO}}*/null', _planta.geo]]) {
    if (html.split(marcador).length !== 2) throw new Error('relatorios-galpao: o marcador ' + marcador + ' não está uma vez no modelo');
    html = html.replace(marcador, () => valor);
  }
  /* (as peças por último, e por função: o texto delas não é procurado pelos marcadores de cima, nem o `$` delas vira troca) */
  for (const [marcador, codigo] of _pecas) {
    if (html.split(marcador).length !== 2) throw new Error('relatorios-galpao: o marcador ' + marcador + ' não está uma vez no modelo');
    html = html.replace(marcador, () => codigo);
  }
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('relatorios-galpao: sobrou marcador sem valor');
  return html;
}
module.exports = { renderizar, CAMPOS, PECAS };
