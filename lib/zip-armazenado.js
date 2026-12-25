'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   ZIP SEM COMPRESSÃO, GERADO UM ARQUIVO POR VEZ (25/12/2026 — Codex #1796, P1). O download do Financeiro montava o zip inteiro na memória
   (AdmZip guarda cada original, comprime e ainda junta tudo): 8 arquivos de 24 MiB já chegavam a ~654 MiB de pico num container de 512 MB.
   PDF e imagem já vêm comprimidos, então aqui é só guardar (método 0): cada arquivo vira cabeçalho + bytes, escritos na resposta e soltos
   antes do próximo; no fim sai o diretório central. A memória é um arquivo (até 25 MB) + o índice, não a soma.
     const z = criar(); res.write(z.entrada('pasta/a.pdf', buf)); … res.end(z.fim());
   Sem zip64: cada arquivo e o total têm que ficar abaixo de 4 GB (o chamador limita em 300 MB). Nome em UTF-8 (bit 11).
   ───────────────────────────────────────────────────────────────────────────── */
const zlib = require('zlib');
const DATA_DOS = (1 << 5) | 1;   /* 01/01/1980 */
function criar() {
  const indice = []; let posicao = 0;
  function entrada(nome, conteudo) {
    const n = Buffer.from(String(nome), 'utf8'), crc = zlib.crc32(conteudo) >>> 0, h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8); h.writeUInt16LE(0, 10); h.writeUInt16LE(DATA_DOS, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(conteudo.length, 18); h.writeUInt32LE(conteudo.length, 22); h.writeUInt16LE(n.length, 26); h.writeUInt16LE(0, 28);
    indice.push({ n, crc, tam: conteudo.length, onde: posicao }); posicao += 30 + n.length + conteudo.length;
    return Buffer.concat([h, n, conteudo]);
  }
  function fim() {
    const partes = []; let tamanho = 0;
    for (const e of indice) {
      const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10); c.writeUInt16LE(0, 12); c.writeUInt16LE(DATA_DOS, 14);
      c.writeUInt32LE(e.crc, 16); c.writeUInt32LE(e.tam, 20); c.writeUInt32LE(e.tam, 24); c.writeUInt16LE(e.n.length, 28); c.writeUInt32LE(e.onde, 42);
      partes.push(c, e.n); tamanho += 46 + e.n.length;
    }
    const f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(indice.length, 8); f.writeUInt16LE(indice.length, 10); f.writeUInt32LE(tamanho, 12); f.writeUInt32LE(posicao, 16);
    partes.push(f); return Buffer.concat(partes);
  }
  return { entrada, fim };
}
module.exports = { criar };
