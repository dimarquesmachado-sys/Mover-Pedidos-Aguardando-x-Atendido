'use strict';
/* 01/12 — A ETIQUETA PEQUENA DA BANDEJA (4×2,5 cm, o rolo da etiqueta de produto). O dono: "pra bandeja das estantes, você
   pode deixar um formato tipo de etiqueta de produto". Em 4 cm, o LOC-A-03-02-01 com a barra de 2 pontos (a da etiqueta de
   produto, que o leitor do galpão já lê) não cabe: a pequena leva o código CURTO LOC-A030201, com os dígitos no conjunto C
   do Code 128 (2 por símbolo).
     A  o código de barras: decodificado com a tabela do Code 128 escrita aqui (não a do módulo) — texto, conjuntos e o
        dígito verificador; sem o `curto`, o mesmo de antes
     B  cabe: todo endereço da planta, com a barra de 2 pontos e a folga de 10 módulos dos dois lados, na largura útil
     C  a leitura: LOC-A030201 é o endereço A-03-02-01 (só com o LOC-); a ida e volta de todos os endereços da planta
     D  o desenho (canvas de mentira): as barras são as do código curto, o texto cabe, e o ZPL sai 320×200 sem girar */
const assert = require('assert');
const E = require('../lib/checkout/painel/etiqueta-endereco');
const G = require('../lib/galpao-enderecos');
const P = require('../lib/galpao-planta');

/* ═══ A ═══ a tabela do Code 128 (as larguras barra/espaço de cada valor, 0–106) e um decodificador independente */
const TABELA = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 ' +
  '113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 ' +
  '232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 ' +
  '211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 ' +
  '121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 ' +
  '114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232').split(' ');
function decodificar(mods) {
  const larguras = (m) => { const l = []; let i = 0; while (i < m.length) { let n = 1; while (m[i + n] === m[i]) n++; l.push(n); i += n; } return l.join(''); };
  assert.ok(mods.endsWith('1100011101011'), 'termina com a parada');
  const corpo = mods.slice(0, -13), vals = [];
  assert.strictEqual(corpo.length % 11, 0, 'símbolos de 11 módulos');
  for (let i = 0; i < corpo.length; i += 11) {
    const v = TABELA.indexOf(larguras(corpo.slice(i, i + 11)));
    assert.ok(v >= 0, 'símbolo desconhecido em ' + i);
    vals.push(v);
  }
  const chk = vals.pop();
  assert.strictEqual(vals.reduce((s, v, i) => s + v * (i || 1), 0) % 103, chk, 'dígito verificador');
  let conj = vals[0] === 105 ? 'C' : vals[0] === 104 ? 'B' : null, texto = '';
  assert.ok(conj, 'começa em B ou C');
  for (const v of vals.slice(1)) {
    if (v === 99) { conj = 'C'; continue; }
    if (v === 100) { conj = 'B'; continue; }
    texto += conj === 'C' ? String(v).padStart(2, '0') : String.fromCharCode(v + 32);
  }
  return { texto, vals };
}

let d = decodificar(E.code128('LOC-G030201', true));
assert.deepStrictEqual([d.texto, d.vals], ['LOC-G030201', [104, 44, 47, 35, 13, 39, 99, 3, 2, 1]], 'curto: LOC-G em B, CODE C, 03 02 01');
assert.strictEqual(E.code128('LOC-G030201', true).length, 134, 'curto: 134 módulos');
d = decodificar(E.code128('LOC-A-03-02-01'));
assert.deepStrictEqual([d.texto, d.vals[0], d.vals.includes(99), E.code128('LOC-A-03-02-01').length], ['LOC-A-03-02-01', 104, false, 189], 'sem o curto: o de antes, tudo em B');
assert.strictEqual(E.code128('LOC-A-03-02-01', true), E.code128('LOC-A-03-02-01'), 'curto sem dígitos no fim: igual');
for (const [t, b] of [['LOC-A12345', true], ['LOC-A12', false], ['123456', true], ['SKU-9', false]]) {
  d = decodificar(E.code128(t, true));
  assert.deepStrictEqual([d.texto, d.vals.includes(99) || d.vals[0] === 105], [t, b], 'curto: ' + t);
}
assert.throws(() => E.code128(''), /texto vazio/);

/* ═══ B ═══ cabe: a barra de 2 pontos, na área útil x 20…304 da etiqueta de 320, com 10 módulos (20 pontos) de folga */
assert.deepStrictEqual(E.TAMANHOS['4x2.5'], { W: 320, H: 200, girar: false });
const todos = P.ruas().flatMap((r) => r.impar.concat(r.par)).flatMap((p) => P.enderecosDosPredios([p.codigo]).enderecos);
assert.strictEqual(todos.length, 875, 'todos os endereços da planta');   /* (22/12: + o C-00, o palete no chão antes do C-01) */   /* 02/12: + o L-01, a bandeja no chão da rua L nova */
const MZ = ['MZ-01-01-01', 'MZ-03-01-01', 'MZ-02-01-01'];   /* (24/12) */
const naoCabem = todos.filter((e) => {
  const bw = E.code128(E.barrasCurto(e.codigo), true).length * 2, bx = 20 + Math.floor((284 - bw) / 2);
  return bw > 284 || bx < 20 || 320 - (bx + bw) < 20;
}).map((e) => e.codigo);
assert.deepStrictEqual(naoCabem, MZ, 'todo endereço da planta cabe na pequena — menos as paredes do mezanino (rua de duas letras: 10×15)');
/* rua de DUAS letras não cabe (Codex #1033): cabePequena diz que não, e o desenho recusa em vez de imprimir a barra cortada */
assert.deepStrictEqual([todos.every((e) => E.cabePequena(e.codigo) !== MZ.includes(e.codigo)), E.cabePequena('AB-12-03-04'), E.cabePequena('Z-99-99-99')], [true, false, true]);
assert.throws(() => E.desenhar({}, { codigo: 'AB-12-03-04', nivel: 3, apto: 4, tipo: 'estante', seta: 'cima' }, '4x2.5'), /AB-12-03-04 não cabe na etiqueta pequena \(4×2,5\): rua de duas letras — use a 10×5 ou a 10×15/);

/* ═══ C ═══ a leitura do código curto */
assert.strictEqual(E.barrasCurto('G-03-02-01'), 'LOC-G030201');
assert.deepStrictEqual(G.ler('LOC-G030201'), { rua: 'G', predio: 3, nivel: 2, apto: 1, codigo: 'G-03-02-01' });
assert.deepStrictEqual([G.ler(' loc-ab120304 ').codigo, G.ler('G030201'), G.ler('AB123456'), G.ler('LOC-G03020'), G.ler('LOC-G13020'), G.ler('LOC-G0302011'), G.ler('LOC-G030001'), G.ler('LOC-ABC030201')],
  ['AB-12-03-04', null, null, null, null, null, null, null], 'só com o LOC-, 2 dígitos em cada parte, nível 00 não');
assert.strictEqual(G.ler('LOC-C000101').codigo, 'C-00-01-01', '(22/12) o prédio 00 vale: o C-00, o palete no chão antes do C-01');
assert.deepStrictEqual(todos.filter((e) => (G.ler(E.barrasCurto(e.codigo)) || {}).codigo !== e.codigo).map((e) => e.codigo), [], 'ida e volta de todos');
assert.deepStrictEqual(G.buscar('LOC-G030201').ok, true, 'a busca da Localização aceita');

/* ═══ D ═══ o desenho num canvas de mentira (largura do texto = 0,6 × tamanho da letra por caractere) */
function canvas() {
  const c = { fonte: 16, retangulos: [], textos: [], fillStyle: '#000', textAlign: 'left', textBaseline: 'alphabetic' };
  Object.defineProperty(c, 'font', { get() { return 'bold ' + this.fonte + 'px x'; }, set(v) { this.fonte = Number(/(\d+)px/.exec(v)[1]); } });
  Object.assign(c, {
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {},
    fillRect(x, y, w, h) { c.retangulos.push({ x, y, w, h, cor: c.fillStyle }); },
    fillText(t, x, y) { c.textos.push({ t, x, y, px: c.fonte, alinha: c.textAlign }); },
    measureText(t) { return { width: String(t).length * c.fonte * 0.6 }; },
  });
  return c;
}
const ctx = canvas();
E.desenhar(ctx, { codigo: 'G-03-02-01', rua: 'G', predio: 3, nivel: 2, apto: 1, tipo: 'estante', seta: 'cima' }, '4x2.5');
const txt = ctx.textos.map((t) => t.t);
assert.deepStrictEqual(txt, ['G-03-02-01', 'ESTANTE · NÍVEL 02 · APTO 01', 'LOC-G030201'], 'o endereço, a legenda e o código escrito');
const [end, leg] = ctx.textos;
assert.ok(end.t.length * end.px * 0.6 <= 284 && end.px >= 40, 'o endereço o maior que cabe: ' + end.px + 'px');
assert.ok(leg.x + leg.t.length * leg.px * 0.6 <= 304, 'a legenda cabe');
const pretas = ctx.retangulos.filter((r) => r.cor === '#000' && r.y === 98);
const mods = E.code128('LOC-G030201', true), barrasEsperadas = [];
const bx = 20 + Math.floor((284 - mods.length * 2) / 2);
for (let i = 0; i < mods.length; i++) if (mods[i] === '1') barrasEsperadas.push(bx + i * 2);
assert.deepStrictEqual(pretas.map((r) => r.x), barrasEsperadas, 'as barras são as do código curto, 2 pontos cada');
assert.ok(pretas.every((r) => r.w === 2 && r.h === 78 && r.y + r.h <= 200));
/* o ZPL: 320 × 200, sem girar (o rolo da etiqueta de produto é ^PW320 ^LL200) */
const img = { data: new Uint8ClampedArray(320 * 200 * 4).fill(255) };
for (let x = 40; x < 48; x++) { const i = (5 * 320 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 0; }
const zpl = E.zplDoCanvas({ getImageData: () => img }, '4x2.5');
assert.ok(/^\^XA\^PW320\^LL200\^LH0,0\^FO0,0\^GFA,8000,8000,40,/.test(zpl) && zpl.endsWith('^FS^XZ'), zpl.slice(0, 60));
/* um porta-palete na pequena também sai (o formato é escolha da tela): a legenda diz PORTA-PALETE e a seta do chão desce */
const c2 = canvas();
E.desenhar(c2, { codigo: 'A-03-01-02', rua: 'A', predio: 3, nivel: 1, apto: 2, tipo: 'palete', seta: 'baixo' }, '4x2.5');
assert.strictEqual(c2.textos[1].t, 'PORTA-PALETE · NÍVEL 01 · APTO 02');

console.log('ok — etiqueta pequena da bandeja (4×2,5): código curto LOC-A030201 (Code 128 B→C, decodificado e com verificador), cabe em todo endereço da planta com a barra de 2 pontos, a leitura aceita só com LOC-, desenho e ZPL 320×200');
