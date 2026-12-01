'use strict';
/* Leitor INDEPENDENTE do PDF das etiquetas, só pros testes (01/12): não usa lib/checkout/painel/pdf-etiquetas.js — abre o
   arquivo pela tabela de objetos (xref), como um leitor de PDF faz, e devolve cada página com a imagem de volta em pontos.
   Se o arquivo estiver torto (posição errada na tabela, tamanho que não bate), ele reclama. */
const assert = require('assert');
const zlib = require('zlib');

function lerPdf(entrada) {
  const b = Buffer.from(entrada), txt = b.toString('latin1');
  assert.ok(txt.startsWith('%PDF-1.4\n'), 'não começa como PDF');
  assert.ok(b[9] === 0x25 && [10, 11, 12, 13].every((i) => b[i] > 127), 'falta a linha que marca o arquivo como binário');
  assert.ok(/\n%%EOF\n$/.test(txt), 'não termina com %%EOF');
  const ini = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(txt)[1]);
  assert.strictEqual(txt.slice(ini, ini + 5), 'xref\n', 'o startxref não aponta pra tabela');
  const cab = /^xref\n0 (\d+)\n/.exec(txt.slice(ini)), total = Number(cab[1]), pos = [];
  for (let n = 0; n < total; n++) {
    const linha = txt.slice(ini + cab[0].length + n * 20, ini + cab[0].length + (n + 1) * 20);
    assert.ok(/^\d{10} \d{5} [nf] \n$/.test(linha), 'linha da tabela fora do formato: ' + JSON.stringify(linha));
    pos[n] = Number(linha.slice(0, 10));
    if (n) assert.ok(txt.startsWith(n + ' 0 obj\n', pos[n]), 'a tabela aponta o objeto ' + n + ' pro lugar errado');
  }
  const trailer = txt.slice(ini + cab[0].length + total * 20);
  assert.ok(new RegExp('^trailer\\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\\n').test(trailer), 'trailer: ' + trailer.slice(0, 80));
  const corpo = (n) => { const fim = txt.indexOf('\nendobj\n', pos[n]); return txt.slice(pos[n] + (n + ' 0 obj\n').length, fim); };
  assert.strictEqual(corpo(1), '<< /Type /Catalog /Pages 2 0 R >>');
  const pg = /^<< \/Type \/Pages \/Count (\d+) \/Kids \[([^\]]*)\] >>$/.exec(corpo(2));
  assert.ok(pg, 'árvore de páginas: ' + corpo(2).slice(0, 80));
  const filhas = pg[2].split(' 0 R').map((x) => x.trim()).filter(Boolean).map(Number);
  assert.strictEqual(filhas.length, Number(pg[1]), '/Count não bate com as páginas');
  const titulo = /\/Title <FEFF([0-9A-F]*)>/.exec(corpo(3));
  const paginas = filhas.map((n) => {
    const p = /^<< \/Type \/Page \/Parent 2 0 R \/MediaBox \[0 0 ([\d.]+) ([\d.]+)\] \/Resources << \/XObject << \/Im (\d+) 0 R >> >> \/Contents (\d+) 0 R >>$/.exec(corpo(n));
    assert.ok(p, 'página ' + n + ': ' + corpo(n).slice(0, 120));
    const c = /^<< \/Length (\d+) >>\nstream\n([\s\S]*)\nendstream$/.exec(corpo(Number(p[4])));
    assert.ok(c && c[2].length === Number(c[1]), 'o desenho da página ' + n);
    assert.strictEqual(c[2], 'q ' + p[1] + ' 0 0 ' + p[2] + ' 0 0 cm /Im Do Q', 'a imagem tem que cobrir a página inteira');
    const io = Number(p[3]), cabImg = /^(\d+) 0 obj\n<< \/Type \/XObject \/Subtype \/Image \/Width (\d+) \/Height (\d+) \/ColorSpace \/DeviceGray \/BitsPerComponent 1 \/Decode \[1 0\]( \/Filter \/FlateDecode)? \/Length (\d+) >>\nstream\n/.exec(txt.slice(pos[io], pos[io] + 300));
    assert.ok(cabImg && Number(cabImg[1]) === io, 'imagem da página ' + n + ': ' + txt.slice(pos[io], pos[io] + 120));
    const W = Number(cabImg[2]), H = Number(cabImg[3]), tam = Number(cabImg[5]), d0 = pos[io] + cabImg[0].length;
    assert.strictEqual(txt.slice(d0 + tam, d0 + tam + 18), '\nendstream\nendobj\n', 'o /Length da imagem não bate');
    const cru = b.subarray(d0, d0 + tam), dados = cabImg[4] ? zlib.inflateSync(cru) : Buffer.from(cru);
    assert.strictEqual(dados.length, Math.ceil(W / 8) * H, 'a imagem não tem o tamanho que diz ter');
    return { larguraMm: Math.round(Number(p[1]) / 72 * 25.4 * 10) / 10, alturaMm: Math.round(Number(p[2]) / 72 * 25.4 * 10) / 10, W, H, comprimida: !!cabImg[4], dados };
  });
  return { paginas, titulo: titulo ? Buffer.from(titulo[1], 'hex').swap16().toString('utf16le') : null, bytes: b.length };
}
/* a imagem empacotada (1 bit por ponto, 1 = preto) → um ponto por posição */
function desempacotar(dados, W, H) {
  const porLinha = Math.ceil(W / 8), bits = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) bits[y * W + x] = (dados[y * porLinha + (x >> 3)] >> (7 - (x & 7))) & 1;
  return bits;
}
module.exports = { lerPdf, desempacotar };
