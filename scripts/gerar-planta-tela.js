'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   scripts/gerar-planta-tela.js — a PLANTA DO GALPÃO (o desenho) vira a planta clicável da tela de 🏷️ Endereços (01/12/2026)

   O dono: "não tinha como colar mesmo a planta e o estoquista clicar em cima da posição?". A planta é o desenho
   "Planta de endereçamento do galpão" (o que a equipe recebeu). Este gerador lê o HTML exportado do desenho e escreve
   lib/checkout/painel/planta-galpao.html: o desenho do galpão (sem título e sem legenda) + um botão transparente em cima
   de cada prédio (data-predio) e de cada nome de rua (data-grupo="X:todos" — a rua inteira).

     node scripts/gerar-planta-tela.js <planta-exportada.html>

   Mudou o galpão? Muda o desenho, lib/galpao-planta.js (os níveis e apartamentos) e roda isto de novo.
   scripts/teste-galpao-planta.js confere que cada prédio da planta tem UM botão no desenho e vice-versa.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const MOLDURA = { x: 48, y: 128, w: 1184, h: 947 };   /* o retângulo do galpão no desenho (o resto é título e legenda) */
const DESTINO = path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'planta-galpao.html');

function gerar(fonte) {
  const linhas = fonte.split('\n');
  const ini = linhas.findIndex((l) => /^<div style="position: relative; width: 1587px; height: 1123px;/.test(l));
  const fim = linhas.findIndex((l) => l.trim() === '</x-dc>');
  if (ini < 0 || fim < ini) throw new Error('não achei o desenho (a moldura de 1587×1123) no arquivo');
  let corpo = linhas.slice(ini + 1, fim);
  while (corpo.length && corpo[corpo.length - 1].trim() !== '</div>') corpo.pop();
  corpo.pop();   /* o fecha da moldura */
  const iLegenda = corpo.findIndex((l) => l.trim() === '<!-- legenda -->');
  if (iLegenda < 0) throw new Error('não achei a legenda pra cortar');
  corpo = corpo.slice(0, iLegenda)
    .filter((l) => !/^<h1 |^<p |^<!--/.test(l.trim()))
    .filter((l) => !/left: 1371px; top: 46px;/.test(l))   /* o selo "ESQUEMA SEM ESCALA" */
    .filter((l) => l.trim());

  const rx = /^<div style="position: absolute; left: (-?\d+)px; top: (-?\d+)px; width: (\d+)px; height: (\d+)px;([^"]*)">(.*)<\/div>$/;
  const caixas = [];
  for (const l of corpo) {
    const m = rx.exec(l.trim()); if (!m) continue;
    caixas.push({ x: +m[1], y: +m[2], w: +m[3], h: +m[4], estilo: m[5], texto: m[6].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() });
  }
  const dentro = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  /* cada prédio: a caixa com o código; o selo sozinho (o 1º prédio de um porta-palete avulso, como o E-02 e o F-01)
     vale pela estrutura que o contém */
  const predios = new Map();
  for (const c of caixas) {
    const cods = [...c.texto.matchAll(/\b([A-Z]{1,2})-(\d{2})\b/g)].map((x) => x[0]);
    if (!cods.length) continue;
    if (cods.length > 1) throw new Error('mais de um código numa caixa: ' + cods.join(', '));
    let r = c;
    if (c.texto === cods[0]) {
      const casa = caixas.filter((o) => o !== c && /background: #DFE7EF/.test(o.estilo) && dentro(c, o)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
      if (!casa) throw new Error('o selo ' + cods[0] + ' não está dentro de nenhuma estrutura');
      r = casa;
    }
    if (predios.has(cods[0])) throw new Error('prédio repetido no desenho: ' + cods[0]);
    predios.set(cods[0], r);
  }
  const ruas = caixas.filter((c) => /^RUA [A-Z]{1,2}$/.test(c.texto) && /background: #(17624A|5D3F80)/.test(c.estilo));

  const ordem = [...predios.keys()].sort((a, b) => a.localeCompare(b, 'pt', { numeric: true }));
  const bt = (r) => 'left: ' + r.x + 'px; top: ' + r.y + 'px; width: ' + r.w + 'px; height: ' + r.h + 'px';
  const saida = [
    '<!-- lib/checkout/painel/planta-galpao.html — GERADO por scripts/gerar-planta-tela.js a partir do desenho "Planta de',
    '     endereçamento do galpão" (não edite à mão: mude o desenho e gere de novo). O desenho do galpão como a equipe recebeu',
    '     + um botão por prédio (data-predio) e por nome de rua (data-grupo = a rua inteira). -->',
    '<div class="pl-desenho" style="width: 1587px; height: 1123px; font-family: \'Inter\', system-ui, sans-serif; color: #15232F" data-moldura="' + [MOLDURA.x, MOLDURA.y, MOLDURA.w, MOLDURA.h].join(' ') + '">',
    ...corpo,
    ...ordem.map((c) => '<button type="button" class="pl" data-predio="' + c + '" aria-label="' + c + '" aria-pressed="false" style="' + bt(predios.get(c)) + '"></button>'),
    ...ruas.map((r) => { const rua = r.texto.slice(4); return '<button type="button" class="pl-rua" data-grupo="' + rua + ':todos" aria-label="rua ' + rua + ' inteira" title="rua ' + rua + ' inteira" style="' + bt(r) + '"></button>'; }),
    '</div>',
    '',
  ].join('\n');
  if (/<\/?script|\{\{/i.test(saida)) throw new Error('o desenho tem <script> ou marcador {{…}}');
  return { html: saida, predios: ordem.length, ruas: ruas.length };
}

if (require.main === module) {
  const arq = process.argv[2];
  if (!arq) { console.error('uso: node scripts/gerar-planta-tela.js <planta-exportada.html>'); process.exit(2); }
  const r = gerar(fs.readFileSync(arq, 'utf8'));
  fs.writeFileSync(DESTINO, r.html);
  console.log('planta-galpao.html: ' + r.predios + ' prédios, ' + r.ruas + ' ruas clicáveis');
}
module.exports = { gerar, MOLDURA };
