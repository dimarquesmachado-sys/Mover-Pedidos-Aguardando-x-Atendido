'use strict';
/* scripts/teste-galpao-setas-faixa.js — O ▲ ⌂ ▼ NÃO FICA EM CIMA DE BOTÃO NO CELULAR (03/12/2026)

   O dono, com o print do card da posição no celular (o 🗑️ Deletar do produto embaixo do ▲ ⌂ ▼ do canto): "o botão deletar
   está conflitando com os de subir, descer e o home ali do lado direito no canto inferior. Isso aí é perigoso, porque o
   estoquista vai mexer, vai querer subir ou descer e de repente vai apertar para deletar".

   No celular a coluna ▲ ⌂ ▼ ficou mais fina e mais alta, na beirada: ela cobre só a FAIXA DA DIREITA QUE NÃO SE TOCA — os
   16 px do body mais a borda e o recuo do card. Tudo o que se toca está dentro dos cards, então nada passa por baixo dela
   (conferido num Chromium de celular, 320 a 412 px, rolando a página inteira em todas as abas e na posição aberta). E a
   tela não muda de largura: nenhum texto muda de linha. A conta sai do CSS de PRODUÇÃO (lib/checkout/painel/localizacao.html):
   1. a coluna cabe na faixa que não se toca, com folga;
   2. o 🗑️ Deletar de cada produto da posição (o mais pra direita dos botões, junto com a quantidade e a 🏷️) fica longe dela;
   3. o botão continua um alvo de toque: fino, mas alto;
   4. a tela não estreitou (o body do celular sem recuo próprio à direita);
   5. no notebook nada muda (a coluna de 30 px a 4 px da beirada). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const fonte = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/localizacao.html'), 'utf8');
const css = fonte.slice(fonte.indexOf('<style>'), fonte.indexOf('</style>'));
assert.ok(css.length > 1000, 'não achei o estilo da tela');

/* os blocos @media (max-width:600px){ … } (o celular), na ordem do arquivo, e as regras soltas (as que valem sempre) */
const celular = [];
let foraDoCelular = '';
{ let i = 0;
  for (;;) {
    const k = css.indexOf('@media (max-width:600px){', i);
    if (k < 0) { foraDoCelular += css.slice(i); break; }
    foraDoCelular += css.slice(i, k);
    let n = 0, j = k + '@media (max-width:600px)'.length;
    for (; j < css.length; j++) { if (css[j] === '{') n++; else if (css[j] === '}') { n--; if (n === 0) break; } }
    celular.push(css.slice(k + '@media (max-width:600px){'.length, j));
    i = j + 1;
  }
}
assert.ok(celular.length >= 3, 'esperava os blocos do celular (achei ' + celular.length + ')');
foraDoCelular = foraDoCelular.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');   /* sem os outros @media (notebook, impressão…) */

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\#>]/g, '\\$&');
/* as declarações da ÚLTIMA regra com aquele seletor exato (a que vale, na cascata) — o seletor no começo da regra (depois
   da quebra de linha ou do `}` da regra anterior), nunca o fim de outro ("#detalhe .carta" não é ".carta") */
function regra(trecho, sel) {
  const re = new RegExp('(?:^|[}\\n])[ \\t]*' + esc(sel) + '\\{([^}]*)\\}', 'g');
  let m, ult = null;
  while ((m = re.exec(trecho))) ult = m[1];
  return ult;
}
function noCelular(sel) { let r = null; for (const b of celular) { const x = regra(b, sel); if (x != null) r = x; } return r; }
/* o valor em px de uma propriedade (a última dela na regra); sem a medida: NaN — a conta não pode virar 0 calada */
function px(decl, prop) {
  if (decl == null) return NaN;
  const re = new RegExp('(?:^|;)\\s*' + prop + ':\\s*(-?\\d+(?:\\.\\d+)?)px', 'g');
  let m, v = NaN;
  while ((m = re.exec(decl))) v = Number(m[1]);
  return v;
}
const ou = (a, b) => (Number.isFinite(a) ? a : b);
/* `padding:0 16px 72px` → o lado direito; `padding:12px` → os quatro */
function ladoDireito(decl, prop) {
  const so = px(decl, prop + '-right');
  if (Number.isFinite(so)) return so;
  const m = decl && new RegExp('(?:^|;)\\s*' + prop + ':\\s*([^;]+)').exec(decl);
  if (!m) return NaN;
  const v = m[1].trim().split(/\s+/).map((x) => (/^-?\d+(\.\d+)?px$/.test(x) ? Number.parseFloat(x) : (x === '0' ? 0 : NaN)));
  return v.length === 1 ? v[0] : v[1];
}
function bordaDireita(decl) { return ou(px(decl, 'border-right'), px(decl, 'border')); }

const nav = noCelular('#navCards'), navBt = noCelular('#navCards button');
assert.ok(nav && navBt, 'no celular a coluna e o botão dela têm regra');
const colunaOcupa = px(nav, 'right') + px(navBt, 'width');   /* da beirada da tela até o lado de dentro da coluna */

/* a faixa da direita que não se toca: o body (o do celular, se tiver, senão o de sempre) + a borda e o recuo do card */
const corpoCel = noCelular('body'), corpo = regra(foraDoCelular, 'body');
const body = ou(ladoDireito(corpoCel, 'padding'), ladoDireito(corpo, 'padding'));
const cartaCel = noCelular('.carta'), cartaBase = regra(foraDoCelular, '.carta');
const moldura = body + bordaDireita(cartaBase) + ou(ladoDireito(cartaCel, 'padding'), ladoDireito(cartaBase, 'padding'));
for (const [k, v] of Object.entries({ colunaOcupa, body, moldura })) assert.ok(Number.isFinite(v), 'não achei a medida ' + k + ' no estilo');

/* ── 1. a coluna cabe na faixa que não se toca, com 2 px de folga ── */
assert.ok(colunaOcupa + 2 <= moldura, 'no celular o ▲ ⌂ ▼ fica em cima do que se toca: a coluna ocupa ' + colunaOcupa + ' px da beirada e o que se toca começa a ' + moldura + ' px');

/* ── 2. o 🗑️ Deletar do produto (com a quantidade e a 🏷️, o mais pra direita) a 12 px ou mais da coluna ── */
{ const ja = regra(foraDoCelular, '.ja-esta'), itemBase = regra(foraDoCelular, '.item.com-formas,.item.com-formas:first-of-type');
  const itemCel = noCelular('.ja-esta>.item.com-formas'), itemPad = ou(px(itemCel, 'padding-right'), ladoDireito(regra(foraDoCelular, '.ja-esta>.item.com-formas'), 'padding'));
  const deletar = moldura + bordaDireita(ja) + bordaDireita(itemBase) + itemPad;
  assert.ok(Number.isFinite(deletar), 'não achei as medidas do quadro do produto');
  assert.ok(deletar - colunaOcupa >= 12, 'o 🗑️ Deletar do produto ficou colado no ▲ ⌂ ▼: ' + (deletar - colunaOcupa) + ' px entre eles'); }

/* ── 3. o botão: fino, mas alto — um alvo de toque ── */
assert.ok(px(navBt, 'width') >= 26 && px(navBt, 'height') >= 40, 'o ▲ ⌂ ▼ no celular ficou pequeno demais pro dedo: ' + px(navBt, 'width') + '×' + px(navBt, 'height'));

/* ── 4. a tela não estreitou: o body do celular sem recuo próprio, e o card com o recuo de sempre ── */
assert.strictEqual(corpoCel, null, 'o body do celular ganhou regra própria — a tela muda de largura (e textos mudam de linha)');
assert.strictEqual(ladoDireito(cartaCel, 'padding'), 12, 'o recuo do card no celular mudou');

/* ── 5. no notebook nada muda ── */
assert.ok(/(?:^|[}\s])body\{[^}]*padding:0 16px 72px\}/.test(foraDoCelular), 'no notebook o body tem os 16 px de sempre');
assert.ok(px(regra(foraDoCelular, '#navCards'), 'right') === 4 && px(regra(foraDoCelular, '#navCards button'), 'width') === 30, 'no notebook a coluna é a de sempre (4 + 30)');

console.log('ok — no celular o ▲ ⌂ ▼ ocupa ' + colunaOcupa + ' px da beirada e o que se toca começa a ' + moldura + ' px: nada passa por baixo dele, e a tela não mudou de largura');
