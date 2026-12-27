'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/pdf-cifrado.js — O PDF QUE ABRE SEM SENHA, MAS VEM CIFRADO (27/12/2026)

   O extrato e a carta de saldo do Mercado Pago são assim: qualquer leitor abre, porque a senha é vazia (só trava imprimir em alta e editar), mas o conteúdo está embaralhado. O pdf-lib não
   abre. Aqui a chave é feita com a senha vazia, como manda o padrão do PDF (ISO 32000, 7.6), e conferida antes de usar. Se tiver senha de verdade, não se tenta nada: diz que tem senha.
   Só o embaralho antigo (RC4, V1 e V2, revisões 2 e 3), que é o deles.

     carregar(buf, opcoes) → Promise<PDFDocument>     já aberto; o PDF comum passa direto. Lança Error com `porque` quando tem senha ou outro embaralho
   ═════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto');
const falta = (porque) => Object.assign(new Error(porque), { porque }), md5 = (...p) => p.reduce((h, x) => h.update(x), crypto.createHash('md5')).digest();
/* o que o padrão põe no lugar da senha vazia */
const VAZIA = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex');
function rc4(chave, dados) {
  const s = new Uint8Array(256), fora = Buffer.allocUnsafe(dados.length); for (let i = 0; i < 256; i++) s[i] = i;
  for (let i = 0, j = 0; i < 256; i++) { j = (j + s[i] + chave[i % chave.length]) & 255; const t = s[i]; s[i] = s[j]; s[j] = t; }
  for (let k = 0, i = 0, j = 0; k < dados.length; k++) { i = (i + 1) & 255; j = (j + s[i]) & 255; const t = s[i]; s[i] = s[j]; s[j] = t; fora[k] = dados[k] ^ s[(s[i] + s[j]) & 255]; }
  return fora;
}
/* a chave do arquivo com a senha vazia, ou null quando a senha não é vazia (o /U não confere) */
function chaveDe({ r, bytes, o, u, p, id }) {
  const P = Buffer.alloc(4); P.writeInt32LE(p | 0); let k = md5(VAZIA, o.subarray(0, 32), P, id); if (r >= 3) for (let i = 0; i < 50; i++) k = md5(k.subarray(0, bytes)); k = k.subarray(0, bytes);
  let v; if (r === 2) v = rc4(k, VAZIA); else { v = md5(VAZIA, id); for (let i = 0; i < 20; i++) v = rc4(Buffer.from(k.map((x) => x ^ i)), v); }
  const n = r === 2 ? 32 : 16; return u.length >= n && v.subarray(0, n).equals(u.subarray(0, n)) ? k : null;
}
async function carregar(b, opcoes) {
  const { PDFDocument, PDFName, PDFRawStream, PDFNumber } = require('pdf-lib'), doc = await PDFDocument.load(b, Object.assign({}, opcoes, { ignoreEncryption: true })), c = doc.context;
  if (!c.trailerInfo.Encrypt) return doc;
  const N = (x) => PDFName.of(x), e = c.lookup(c.trailerInfo.Encrypt), num = (k, d) => { const x = e.lookup(N(k)); return x instanceof PDFNumber ? x.asNumber() : d; }, bytes = (x) => (x && x.asBytes ? Buffer.from(x.asBytes()) : null), ids = c.lookup(c.trailerInfo.ID);
  const v = num('V', 0), r = num('R', 0), o = bytes(e.lookup(N('O'))), u = bytes(e.lookup(N('U'))), id = bytes(ids && ids.lookup && ids.lookup(0)) || Buffer.alloc(0);
  if (String(e.lookup(N('Filter'))) !== '/Standard' || !(v === 1 || v === 2) || !(r === 2 || r === 3) || !o || !u) throw falta('está protegido de um jeito que não dá pra ler');
  const chave = chaveDe({ r, bytes: v === 1 ? 5 : num('Length', 40) / 8, o, u, p: num('P', 0), id }); if (!chave) throw falta('está protegido por senha');
  for (const [ref, x] of c.enumerateIndirectObjects()) {
    if (!(x instanceof PDFRawStream) || String(x.dict.get(N('Type'))) === '/XRef') continue;
    const n = ref.objectNumber, g = ref.generationNumber; x.contents = new Uint8Array(rc4(md5(chave, Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255, g & 255, (g >> 8) & 255])).subarray(0, Math.min(chave.length + 5, 16)), x.contents));
  }
  return doc;
}
module.exports = { carregar, rc4, chaveDe };
