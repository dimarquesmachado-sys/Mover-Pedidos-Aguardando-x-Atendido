'use strict';
/* 12/12 — O RESUMO DA POSIÇÃO NUMA LINHA SÓ (o dono, com o print do A-08: "Faz caber lado a lado, nao deixa embaixo"). Prova, com
   a peça de produção (lib/checkout/painel/inventario-galpao › caberResumo) e um DOM de mentira em que a largura do texto cresce
   com a letra:
     - o chip que já cabe fica como está (a letra da tela);
     - o que não cabe: a letra diminui de meio em meio ponto até os SKUs e as unidades ficarem lado a lado — só o dele;
     - o que não cabe nem com a menor (8 px): volta à letra dele, em duas linhas (como antes);
     - de novo (a janela mudou): começa da letra da tela, não da que ficou;
     - a tela chama depois de pôr o prédio na página (localizacao.html › desenharPredio). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const INV = require('../lib/checkout/painel/inventario-galpao');

/* um chip: dois pedaços; o 2º desce pra linha de baixo quando o texto (largura por ponto de letra × a letra) passa do vão */
const chip = (largura, porPonto) => {
  const ch = { style: { fontSize: '' }, base: 11, mudou: [] };
  const letra = () => (ch.style.fontSize ? parseFloat(ch.style.fontSize) : ch.base);
  const a = { offsetTop: 0 }, b = { get offsetTop() { return letra() * porPonto > largura ? 15 : 0; } };
  ch.children = [a, b];
  return ch;
};
const raizCom = (chips) => ({ querySelectorAll: (s) => { assert.strictEqual(s, '.pp-pos .chip'); return chips; } });
global.getComputedStyle = (el) => ({ fontSize: el.base + 'px' });
try {
  const cabe = chip(120, 10), aperta = chip(120, 13), nemAssim = chip(120, 16), sozinho = { style: { fontSize: '' }, base: 11, children: [{ offsetTop: 0 }] };
  INV.caberResumo(raizCom([cabe, aperta, nemAssim, sozinho]));
  assert.deepStrictEqual([cabe.style.fontSize, aperta.style.fontSize, nemAssim.style.fontSize, sozinho.style.fontSize], ['', '9px', '', ''],
    'o que cabe fica; o que não cabe diminui até caber (13 × 9 = 117 ≤ 120); o que nem com 8 px cabe volta à letra dele (duas linhas)');
  /* a janela cresceu: começa da letra da tela de novo (não fica pequena à toa) */
  const larga = chip(120, 13); larga.style.fontSize = '9px';
  INV.caberResumo(raizCom([larga]));
  assert.strictEqual(larga.style.fontSize, '9px', 'refeito do começo: o mesmo resultado');
  const folgada = chip(200, 13); folgada.style.fontSize = '8.5px';
  INV.caberResumo(raizCom([folgada]));
  assert.strictEqual(folgada.style.fontSize, '', 'com espaço, volta à letra da tela');
  /* sem a raiz, ou sem chip: nada */
  INV.caberResumo(null); INV.caberResumo({});
} finally { delete global.getComputedStyle; }

/* a tela chama depois de pôr o prédio na página (e a peça vai no HTML dela) */
const HTML = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'localizacao.html'), 'utf8');
const i = HTML.indexOf('function desenharPredio(){'), j = HTML.indexOf('\n}\n', i);
assert.ok(i >= 0 && j > i, 'desenharPredio existe');
const corpo = HTML.slice(i, j);
assert.ok(corpo.indexOf("$('predio').hidden = false; INV.caberResumo($('predio'));") > corpo.indexOf("$('predio').innerHTML = v.predio;"), 'desenharPredio: depois de pôr o prédio na página (e à vista)');

console.log('ok — o resumo da posição numa linha só: o chip que não cabe diminui a letra até caber (só o dele); abaixo de 8 px, duas linhas como antes; refeito do começo quando a janela muda; a tela chama depois de desenhar o prédio');
