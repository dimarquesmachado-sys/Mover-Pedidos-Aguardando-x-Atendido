'use strict';
/* 01/12 — O PDF DAS ETIQUETAS DO GALPÃO. O dono, de outro computador (sem a Zebra): "se eu quiser imprimir do meu, preciso
   do PDF. disponibiliza por favor essa opção".

   Este teste prova o ARQUIVO (lib/checkout/painel/pdf-etiquetas.js) com as etiquetas de verdade:
     A  a imagem empacotada (1 bit por ponto) e os erros de quem monta
     B  etiquetas de produção (placa de coluna, posição 10×15, 10×5, bandeja 4×2,5) → bits na orientação do rolo
        (E.bitsDoCanvas, o mesmo que vira ZPL) → PDF → aberto por DOIS leitores independentes (a pdf-lib e o leitor por
        tabela de objetos de scripts/_pdf-etiquetas-ler.js) → a imagem de cada página volta ponto a ponto e o leitor de
        código de barras lê o LOC- certo em cada uma
     C  cada página tem o tamanho da etiqueta no rolo; imagem comprimida e crua dão a mesma página
   As telas (🚀 Primeira impressão e 🗺️ Mapa) que usam isto são provadas em teste-galpao-primeira-impressao.js e
   teste-galpao-planta-tela.js. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { PDFDocument } = require('pdf-lib');
const PDF = require('../lib/checkout/painel/pdf-etiquetas');
const E = require('../lib/checkout/painel/etiqueta-endereco');
const P = require('../lib/galpao-planta');
const { lerPdf, desempacotar } = require('./_pdf-etiquetas-ler');

/* o canvas de mentira dos testes da etiqueta: só pinta retângulo (o texto não importa pro código de barras) */
function canvasFalso(W, H) {
  const px = new Uint8Array(W * H).fill(255);
  let fonte = 10;
  return {
    fillStyle: '#000', textAlign: 'left', textBaseline: 'alphabetic',
    set font(f) { const m = /(\d+)px/.exec(f); fonte = m ? Number(m[1]) : 10; }, get font() { return fonte + 'px x'; },
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, fillText() {},
    measureText(t) { return { width: String(t).length * fonte * 0.62 }; },
    fillRect(x, y, w, h) {
      const v = /^#(fff|ffffff)$/i.test(this.fillStyle) ? 255 : 0;
      for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(H, Math.floor(y + h)); yy++)
        for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(W, Math.floor(x + w)); xx++) px[yy * W + xx] = v;
    },
    getImageData(x, y, w, h) { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = px[i]; d[i * 4 + 3] = 255; } return { data: d }; },
  };
}
function leitor() {
  const { prepareZXingModule, readBarcodes } = require('zxing-wasm/reader');
  const base = path.dirname(require.resolve('zxing-wasm/reader'));
  const wasm = [path.join(base, 'zxing_reader.wasm'), path.join(base, '..', '..', 'reader', 'zxing_reader.wasm'), path.join(base, '..', 'reader', 'zxing_reader.wasm')].find((c) => fs.existsSync(c));
  const wb = fs.readFileSync(wasm);
  prepareZXingModule({ overrides: { wasmBinary: wb.buffer.slice(wb.byteOffset, wb.byteOffset + wb.byteLength) }, fireImmediately: true });
  return async (bits, W, H) => {
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) { const v = bits[i] ? 0 : 255; rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = 255; }
    const r = await readBarcodes({ data: rgba, width: W, height: H, colorSpace: 'srgb' }, { formats: ['Code128'], tryHarder: true, tryRotate: true, maxNumberOfSymbols: 16 });
    return r.map((x) => x.text).sort();
  };
}
const juntar = (f) => { const b = Buffer.concat(f.pedacos.map((p) => Buffer.from(p))); assert.strictEqual(b.length, f.tamanho, 'o tamanho dito é a soma dos pedaços'); return b; };

let terminou = false;
process.on('exit', (c) => { if (!c && !terminou) { console.error('✗ o teste acabou antes do fim (alguma espera nunca voltou)'); process.exitCode = 1; } });
(async () => {
  /* ═══ A ═══ empacotar: 1 bit por ponto, o primeiro no bit mais alto, cada linha fechando em byte */
  assert.deepStrictEqual(Array.from(PDF.empacotar(Uint8Array.from([1, 0, 0, 0, 0, 0, 0, 0, 0, 1, /* linha 2 */ 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]), 10, 2)), [0x80, 0x40, 0xFF, 0xC0]);
  assert.deepStrictEqual(Array.from(PDF.empacotar(Uint8Array.from([0, 1, 1, 0, 0, 0, 0, 1]), 8, 1)), [0x61]);
  assert.deepStrictEqual(Array.from(desempacotar(PDF.empacotar(Uint8Array.from([1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1]), 3, 4), 3, 4)), [1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1], 'empacota e volta');
  assert.throws(() => PDF.empacotar(new Uint8Array(9), 10, 1), /não tem 10 x 1 pontos/);
  assert.throws(() => PDF.empacotar(new Uint8Array(0), 0, 5), /tamanho da imagem inválido/);
  assert.throws(() => PDF.empacotar(new Uint8Array(3), 1.5, 2), /tamanho da imagem inválido/);
  assert.throws(() => PDF.empacotar(null, 2, 2), /não tem 2 x 2 pontos/);
  assert.strictEqual(PDF.textoHex('Rua Á'), '<FEFF005200750061002000C1>');
  /* montar recusa o que não fecha — nunca devolve um arquivo torto */
  const img = (W, H) => PDF.empacotar(new Uint8Array(W * H), W, H);
  assert.throws(() => PDF.montar([], 'x'), /nenhuma etiqueta/);
  assert.throws(() => PDF.montar(null, 'x'), /nenhuma etiqueta/);
  assert.throws(() => PDF.montar([{ larguraMm: 0, alturaMm: 25, W: 8, H: 2, dados: img(8, 2) }], 'x'), /etiqueta 1 sem tamanho/);
  assert.throws(() => PDF.montar([{ larguraMm: 40, alturaMm: 25, W: 8, H: 2, dados: img(8, 2) }, { larguraMm: 40, alturaMm: 25, W: 8, H: 2, dados: new Uint8Array(0) }], 'x'), /etiqueta 2 sem imagem/);
  assert.throws(() => PDF.montar([{ larguraMm: 40, alturaMm: 25, W: 8, H: 0, dados: img(8, 2) }], 'x'), /etiqueta 1 sem imagem/);
  assert.throws(() => PDF.montar([{ larguraMm: 40, alturaMm: 25, W: 16, H: 2, dados: img(8, 2) }], 'x'), /a imagem da etiqueta 1 não confere com o tamanho dela/);
  /* comprimida: o tamanho dos dados não é o da imagem — vale o que o navegador comprimiu */
  assert.doesNotThrow(() => PDF.montar([{ larguraMm: 40, alturaMm: 25, W: 16, H: 2, dados: zlib.deflateSync(Buffer.from(img(16, 2))), comprimida: true }], 'x'));

  /* ═══ B ═══ etiquetas de produção → PDF → de volta */
  const ler = leitor();
  const d06 = P.enderecosDosPredios(['D-06']).enderecos, g03 = P.enderecosDosPredios(['G-03']).enderecos;
  const placas = E.agruparPlacas(d06).placas;
  const casos = [
    ['placa', placas[0], [100, 150], [800, 1200], ['LOC-D060201', 'LOC-D060301', 'LOC-D060401']],              /* palete da esquerda, a 1ª etiqueta: os 3 de cima, no código curto */
    ['placa', placas[3], [100, 150], [800, 1200], ['LOC-D060102']],                                            /* palete da direita, a continuação: o que sobrou */
    ['10x15', d06.find((e) => e.codigo === 'D-06-04-01'), [100, 150], [800, 1200], ['LOC-D-06-04-01']],       /* a da viga: deitada, sai GIRADA no rolo */
    ['10x5', d06.find((e) => e.codigo === 'D-06-01-02'), [100, 50], [800, 400], ['LOC-D-06-01-02']],
    ['4x2.5', g03.find((e) => e.codigo === 'G-03-02-01'), [40, 25], [320, 200], ['LOC-G030201']],             /* a bandeja: o código curto */
  ];
  const paginas = [], originais = [];
  for (const [tam, item, mm, pontos] of casos) {
    const T = E.TAMANHOS[tam], ctx = canvasFalso(T.W, T.H);
    if (tam === 'placa') E.desenharPlaca(ctx, item); else E.desenhar(ctx, item, tam);
    const b = E.bitsDoCanvas(ctx, tam);
    assert.deepStrictEqual([b.W, b.H, b.bits.length], [pontos[0], pontos[1], pontos[0] * pontos[1]], tam + ': a imagem na orientação do rolo');
    assert.deepStrictEqual([b.W, b.H], [mm[0] * 8, mm[1] * 8], tam + ': 8 pontos por milímetro');
    /* é a MESMA imagem que vira ZPL (a Zebra e o PDF recebem igual) */
    assert.strictEqual(E.zplDoCanvas(ctx, tam), E.zplDeBits(b.bits, b.W, b.H), tam + ': o ZPL sai dos mesmos bits');
    const cru = PDF.empacotar(b.bits, b.W, b.H);
    originais.push({ bits: b.bits, cru });
    /* metade comprimida (como o navegador faz), metade crua (navegador sem CompressionStream) */
    paginas.push(paginas.length % 2 ? { larguraMm: mm[0], alturaMm: mm[1], W: b.W, H: b.H, dados: cru, comprimida: false }
      : { larguraMm: mm[0], alturaMm: mm[1], W: b.W, H: b.H, dados: new Uint8Array(zlib.deflateSync(Buffer.from(cru))), comprimida: true });
  }
  const arq = PDF.montar(paginas, 'Etiquetas do galpão · rua D · rolo 10×15 cm');
  assert.strictEqual(arq.paginas, 5);
  assert.ok(arq.pedacos.every((p) => p instanceof Uint8Array), 'os pedaços são bytes');
  const bytes = juntar(arq);
  /* leitor 1: a pdf-lib (um leitor de PDF de verdade) abre, conta as páginas e mede cada uma */
  const doc = await PDFDocument.load(bytes);
  assert.strictEqual(doc.getPageCount(), 5);
  assert.deepStrictEqual(doc.getPages().map((p) => { const s = p.getSize(); return [Math.round(s.width / 72 * 25.4), Math.round(s.height / 72 * 25.4)]; }), casos.map((c) => c[2]), 'cada página do tamanho da etiqueta no rolo');
  assert.strictEqual(doc.getTitle(), 'Etiquetas do galpão · rua D · rolo 10×15 cm');
  /* leitor 2: pela tabela de objetos — e a imagem de cada página, de volta, ponto a ponto */
  const lido = lerPdf(bytes);
  assert.strictEqual(lido.titulo, 'Etiquetas do galpão · rua D · rolo 10×15 cm');
  assert.deepStrictEqual(lido.paginas.map((p) => [p.larguraMm, p.alturaMm, p.W, p.H, p.comprimida]), casos.map((c, i) => [c[2][0], c[2][1], c[3][0], c[3][1], i % 2 === 0]));
  for (let i = 0; i < casos.length; i++) {
    const pg = lido.paginas[i];
    assert.ok(Buffer.from(originais[i].cru).equals(pg.dados), 'página ' + (i + 1) + ': a imagem do arquivo é a da etiqueta');
    const bits = desempacotar(pg.dados, pg.W, pg.H);
    assert.ok(Buffer.from(bits).equals(Buffer.from(originais[i].bits)), 'página ' + (i + 1) + ': ponto a ponto');
    assert.deepStrictEqual(await ler(bits, pg.W, pg.H), casos[i][4], 'página ' + (i + 1) + ' (' + casos[i][0] + '): o código de barras que o leitor lê');
  }
  /* a imagem comprimida ocupa bem menos (uma placa: 120 KB crua) */
  assert.ok(paginas[0].dados.length < 20000 && paginas[1].dados.length === 120000, 'comprimida ' + paginas[0].dados.length + ' · crua ' + paginas[1].dados.length);

  /* ═══ C ═══ o mesmo conteúdo, tudo comprimido e tudo cru: as mesmas páginas */
  const tudo = (comprimir) => lerPdf(juntar(PDF.montar(originais.map((o, i) => ({ larguraMm: casos[i][2][0], alturaMm: casos[i][2][1], W: casos[i][3][0], H: casos[i][3][1],
    dados: comprimir ? new Uint8Array(zlib.deflateSync(Buffer.from(o.cru))) : o.cru, comprimida: comprimir })), 't')));
  const a = tudo(true), c = tudo(false);
  assert.ok(a.paginas.every((p, i) => p.comprimida && p.dados.equals(c.paginas[i].dados) && !c.paginas[i].comprimida), 'comprimido e cru dão a mesma imagem');
  assert.ok(a.bytes < c.bytes / 5, 'e o comprimido é bem menor: ' + a.bytes + ' × ' + c.bytes);
  /* um arquivo grande (300 páginas): a tabela continua apontando certo (as posições passam de 6 dígitos) */
  const grande = lerPdf(juntar(PDF.montar(Array.from({ length: 300 }, (_, i) => ({ larguraMm: 100, alturaMm: 150, W: 800, H: 1200, dados: originais[i % 3].cru, comprimida: false })), 'grande')));
  assert.deepStrictEqual([grande.paginas.length, grande.paginas[299].dados.equals(Buffer.from(originais[2].cru)), grande.bytes > 30000000], [300, true, true]);

  terminou = true;
  console.log('ok — PDF das etiquetas do galpão: placa de coluna, posição 10×15 (girada como no rolo), 10×5 e bandeja 4×2,5 viram páginas do tamanho do rolo; a pdf-lib e o leitor por tabela abrem o arquivo, a imagem volta ponto a ponto e o zxing lê o LOC- de cada página');
})().catch((e) => { console.error(e); process.exit(1); });
