'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   scripts/gerar-planta-tela.js — a PLANTA DO GALPÃO (o desenho) vira a planta clicável da tela de 🏷️ Endereços (01/12/2026)

   O dono: "não tinha como colar mesmo a planta e o estoquista clicar em cima da posição?". A planta é o desenho
   "Planta de endereçamento do galpão" (o que a equipe recebeu). Este gerador lê o HTML exportado do desenho e escreve
   lib/checkout/painel/planta-galpao.html: o desenho do galpão (sem título e sem legenda) + um botão transparente em cima
   de cada prédio (data-predio) e de cada nome de rua (data-grupo="X:todos" — a rua inteira).

     node scripts/gerar-planta-tela.js docs/planta-galpao-desenho.html

   02/12 — o desenho mora no repositório: docs/planta-galpao-desenho.html (antes só existia fora dele). Mudou o galpão →
   mude o desenho lá e gere de novo; scripts/teste-gerar-planta-tela.js acusa se um ficar diferente do outro.

   Mudou o galpão? Muda o desenho, lib/galpao-planta.js (os níveis e apartamentos) e roda isto de novo.

   01/12 — O TEMA ESCURO (o dono escolheu a opção 3, "contorno"): o desenho é claro (é o que a equipe imprime); na tela ele
   sai no tema da página — prédios só com a borda, letras claras, as ruas numa linha verde viva, as estantes em roxo, a
   expedição em azul-petróleo (o amarelo fica só pra seleção do clique) e o que é FORA do estoque (estacionamento,
   portões, insumos, banheiro) listrado de "bloqueado". As cores trocam aqui, depois de achar os prédios.
   scripts/teste-galpao-planta.js confere que cada prédio da planta tem UM botão no desenho e vice-versa.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const MOLDURA = { x: 48, y: 128, w: 1146, h: 947 };   /* 03/12: a lateral direita sem sobra (era 1184) */
/* cor do desenho → cor na tela (escura). O que é fora do estoque e o texto dos nomes das ruas são tratados antes */
const TEMA = {
  '#DFE7EF': 'transparent', '#8DA2B6': '#5b7bb3', '#1D2B3A': '#e8ecf5', '#3E5368': '#8d9ab8', '#FFFFFF': '#0f1528', '#15232F': '#e8ecf5',
  '#E2F1EA': 'transparent', '#17624A': '#3ddc84',
  '#E5D9F0': 'transparent', '#A98BC6': '#9b7be0', '#4E3470': '#cbb6f2', '#F2ECF8': 'transparent', '#CDB8E0': '#6d55a0', '#5D3F80': '#9b7be0',
  '#EEF1F4': 'transparent', '#B9C3CD': '#33405e', '#3E4D5C': '#6f7d9c',
  '#F8E7C9': 'transparent', '#D8A65A': '#4fb3c8', '#6E460C': '#7fd3e6',
  '#8FA0B0': '#273149',
};
const FORA = 'background: transparent repeating-linear-gradient(135deg, rgba(141,154,184,.15) 0 6px, transparent 6px 13px); border: 1.5px dashed #33405e';
function escurecer(html) {
  let h = html
    .replace(/background: #EEF1F4; border: 1\.5px solid #B9C3CD/g, FORA)                                                       /* fora do estoque */
    .replace(/(background: #(?:17624A|5D3F80);[^"]*color: )#FFFFFF/gi, '$1#0b1020');                                            /* nome da rua: letra escura no verde/roxo vivo */
  h = h.replace(/#[0-9A-Fa-f]{6}\b/g, (c) => TEMA[c.toUpperCase()] || c);
  const sobrou = Object.keys(TEMA).filter((c) => h.toUpperCase().indexOf(c) >= 0 && TEMA[c] !== c);
  if (sobrou.length) throw new Error('cor do desenho sem tema: ' + sobrou.join(', '));
  const nova = [...new Set((h.match(/#[0-9A-Fa-f]{6}\b/g) || []).map((c) => c.toUpperCase()))].filter((c) => !Object.values(TEMA).map((v) => v.toUpperCase()).concat(['#0F1528', '#0B1020', '#33405E']).includes(c));
  if (nova.length) throw new Error('o desenho tem cor que o tema não conhece: ' + nova.join(', '));
  return h;
}   /* o retângulo do galpão no desenho (o resto é título e legenda) */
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
  corpo.forEach((l, i) => {
    const m = rx.exec(l.trim()); if (!m) return;
    caixas.push({ x: +m[1], y: +m[2], w: +m[3], h: +m[4], estilo: m[5], texto: m[6].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), linha: i });
  });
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
  /* 02/12 — o RÓTULO de cada prédio (a caixa com "N níveis"): ganha data-rotulo="<prédio>", pra tela reescrever os níveis e
     os paletes com os da planta de agora (o dono muda a planta pelo painel — lib/galpao-planta-ajustes). É a caixa do
     código; no selo avulso (E-02, F-01), a da estrutura, que é onde o "PP · N níveis" está escrito */
  const NIV = /\d+ (níveis|nível|nív)\b/;
  for (const [cod, r] of predios) {
    const comCod = caixas.find((c) => c.texto.split(' ').indexOf(cod) >= 0 && c !== r);
    const alvo = NIV.test(r.texto) ? r : comCod && NIV.test(comCod.texto) ? comCod : null;
    if (!alvo) throw new Error('o prédio ' + cod + ' não tem o "N níveis" escrito no desenho');
    if (/ data-rotulo="/.test(corpo[alvo.linha])) throw new Error('duas caixas de prédio no mesmo rótulo: ' + cod);
    corpo[alvo.linha] = corpo[alvo.linha].replace('">', '" data-rotulo="' + cod + '">');
  }

  const ordem = [...predios.keys()].sort((a, b) => a.localeCompare(b, 'pt', { numeric: true }));
  const bt = (r) => 'left: ' + r.x + 'px; top: ' + r.y + 'px; width: ' + r.w + 'px; height: ' + r.h + 'px';
  const saida = [
    '<!-- lib/checkout/painel/planta-galpao.html — GERADO por scripts/gerar-planta-tela.js a partir do desenho "Planta de',
    '     endereçamento do galpão" (não edite à mão: mude o desenho e gere de novo). O desenho do galpão como a equipe recebeu',
    '     + um botão por prédio (data-predio) e por nome de rua (data-grupo = a rua inteira). -->',
    '<div class="pl-desenho" style="width: 1587px; height: 1123px; font-family: \'Inter\', system-ui, sans-serif; color: #e8ecf5" data-moldura="' + [MOLDURA.x, MOLDURA.y, MOLDURA.w, MOLDURA.h].join(' ') + '">',
    ...escurecer(corpo.join('\n')).split('\n'),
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
module.exports = { gerar, MOLDURA, TEMA };
