'use strict';
/* 30/11 — as mensagens de status do checkout (o toast) saíram do rodapé. Pedido do dono: "essas msg no rodapé que vão
   falando o status… em amarelo, alguma cor que chame mais atenção, e no meio ou acima". Antes era um balão preto pequeno
   embaixo e, com uma janela aberta (z 100), ficava ATRÁS do escurecido dela (z 50). Prova, no painel servido pelas três
   empresas (o renderizado da peça única, com a marca de cada uma):
   (1) por cima da janela e da foto ampliada;
   (2) no alto do meio da tela (top, até a metade; nada de bottom);
   (3) fundo amarelo e letra escura com contraste alto, letra de 16 px ou mais, em negrito;
   (4) mensagem comprida quebra linha dentro da tela (max-width) em vez de vazar;
   (5) continua sem pegar clique — o botão que está embaixo segue tocável;
   (6) nenhuma outra regra (celular etc.) mexe no toast. */
const assert = require('assert');
const path = require('path');
const raiz = path.join(__dirname, '..');
const P = require('../lib/checkout/painel/painel-galpao');

function regra(html, sel) {
  const css = html.slice(html.indexOf('<style'), html.indexOf('</style>'));
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp('(^|[\\s}])' + esc + '\\{([^}]*)\\}'));
  assert.ok(m, 'não achei a regra ' + sel);
  const d = {};
  for (const par of m[2].split(';')) {
    const i = par.indexOf(':');
    if (i > 0) d[par.slice(0, i).trim()] = par.slice(i + 1).trim();
  }
  return d;
}
function rgb(hex) {
  const h = String(hex || '').replace('#', '');
  assert.ok(/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h), 'cor fora do formato #rgb/#rrggbb: ' + hex);
  const x = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
}
function hsl([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60; if (h < 0) h += 360;
  return { h, s, l };
}
function lum(c) { const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
function contraste(a, b) { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
  const mk = require(path.join(raiz, pasta, 'painel-marca.js'));
  const html = P.renderizar(mk);
  const t = regra(html, '.toast'), modal = regra(html, '.modal'), foto = regra(html, '.lightbox');
  /* (1) */
  assert.ok(Number(t['z-index']) > Number(modal['z-index']) && Number(t['z-index']) > Number(foto['z-index']),
    pasta + ': o aviso fica atrás da janela/foto (z ' + t['z-index'] + ' × ' + modal['z-index'] + '/' + foto['z-index'] + ')');
  /* (2) */
  assert.strictEqual(t.position, 'fixed', pasta + ': o aviso não está preso na tela');
  assert.ok(!('bottom' in t), pasta + ': o aviso voltou pro rodapé');
  const top = String(t.top || '');
  const mTop = top.match(/^(\d+(?:\.\d+)?)(vh|%|px)$/);
  assert.ok(mTop && (mTop[2] === 'px' ? Number(mTop[1]) <= 400 : Number(mTop[1]) <= 50), pasta + ': o aviso não está no alto/meio da tela (top: ' + top + ')');
  assert.ok(t.left === '50%' && /translateX\(-50%\)/.test(t.transform || ''), pasta + ': o aviso não está centralizado');
  /* (3) */
  const fundo = hsl(rgb(t.background));
  assert.ok(fundo.h >= 40 && fundo.h <= 60 && fundo.s >= 0.7 && fundo.l >= 0.45 && fundo.l <= 0.75, pasta + ': o fundo do aviso não é amarelo (' + t.background + ')');
  assert.ok(contraste(t.background, t.color) >= 7, pasta + ': letra do aviso com pouco contraste (' + t.color + ' sobre ' + t.background + ')');
  assert.ok(parseFloat(t['font-size']) >= 16 && /px$/.test(t['font-size'] || ''), pasta + ': letra do aviso pequena (' + t['font-size'] + ')');
  assert.ok(Number(t['font-weight']) >= 700, pasta + ': o aviso não está em negrito');
  /* (4) */
  assert.ok(/calc\(100vw\s*-\s*\d+px\)/.test(t['max-width'] || '') && t.width === 'max-content', pasta + ': mensagem comprida vaza da tela (max-width: ' + t['max-width'] + ')');
  /* (5) */
  assert.strictEqual(t['pointer-events'], 'none', pasta + ': o aviso passou a pegar clique (tampa o botão de baixo)');
  assert.ok(/\.toast\.show\{opacity:1\}/.test(html) && html.includes('<div class="toast" id="toast"></div>') && /function toast\(m, ms\)\{ const t=\$\('toast'\);/.test(html), pasta + ': o aviso não aparece mais');
  /* (6) */
  const css = html.slice(html.indexOf('<style'), html.indexOf('</style>'));
  assert.strictEqual((css.match(/\.toast\b/g) || []).length, 2, pasta + ': outra regra mexe no aviso (só .toast e .toast.show)');
}
console.log('ok — as mensagens de status nas três empresas: amarelas, letra grande e escura, no alto do meio da tela, por cima da janela e sem pegar clique');
