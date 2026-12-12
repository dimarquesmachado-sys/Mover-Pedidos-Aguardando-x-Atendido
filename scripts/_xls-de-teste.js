'use strict';
/* 12/12 — MONTAR UM .xls NO TESTE, registro por registro (o que o Excel grava), dentro do contêiner OLE — pros testes de
   lib/planilha-xls (scripts/teste-planilha-xls.js) e da planilha de pesos (scripts/teste-galpao-pesos.js). Não é peça de
   produção: só monta o arquivo que o leitor de produção lê. */
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const i32 = (n) => { const b = Buffer.alloc(4); b.writeInt32LE(n); return b; };
const f64 = (n) => { const b = Buffer.alloc(8); b.writeDoubleLE(n); return b; };
const reg = (tipo, d) => Buffer.concat([u16(tipo), u16(d.length), d]);
const BOF = (tipo, ver) => reg(0x0809, Buffer.concat([u16(ver || 0x0600), u16(tipo), Buffer.alloc(12)]));
const EOF = reg(0x000A, Buffer.alloc(0));
const cel = (l, c) => Buffer.concat([u16(l), u16(c), u16(15)]);
const NUMBER = (l, c, v) => reg(0x0203, Buffer.concat([cel(l, c), f64(v)]));
const LABELSST = (l, c, i) => reg(0x00FD, Buffer.concat([cel(l, c), u32(i)]));
const RKint = (n) => ((n << 2) | 2) >>> 0;
const RKdbl = (v, cem) => { const b = f64(v); return (b.readUInt32LE(4) & 0xFFFFFFFC) | (cem ? 1 : 0); };
const RK = (l, c, rkv) => reg(0x027E, Buffer.concat([cel(l, c), u32(rkv)]));
const MULRK = (l, c0, rks) => reg(0x00BD, Buffer.concat([u16(l), u16(c0), ...rks.map((v) => Buffer.concat([u16(15), u32(v)])), u16(c0 + rks.length - 1)]));
const xlstr = (s, alto) => Buffer.concat([u16(s.length), Buffer.from([alto ? 1 : 0]), Buffer.from(s, alto ? 'utf16le' : 'latin1')]);
const LABEL = (l, c, s, alto) => reg(0x0204, Buffer.concat([cel(l, c), xlstr(s, alto)]));
const FORMULAnum = (l, c, v) => reg(0x0006, Buffer.concat([cel(l, c), f64(v), u16(0), u32(0), u16(0)]));
const FORMULAesp = (l, c, tipo, val) => reg(0x0006, Buffer.concat([cel(l, c), Buffer.from([tipo, 0, val || 0, 0, 0, 0, 0xFF, 0xFF]), u16(0), u32(0), u16(0)]));
const STRING = (s) => reg(0x0207, xlstr(s, false));
const BOOLERR = (l, c, v, erro) => reg(0x0205, Buffer.concat([cel(l, c), Buffer.from([v, erro ? 1 : 0])]));
const sstStr = (s, op) => Buffer.concat([u16(s.length), Buffer.from([op || 0]), Buffer.from(s, (op || 0) & 1 ? 'utf16le' : 'latin1')]);
/* o livro: as abas [{ nome, tipo (0 células, 2 gráfico), regs }], a tabela de textos já em registros, e o que mais vai no começo */
function livro(o) {
  const abas = o.abas, glob0 = [BOF(0x0005)].concat(o.antes || []);
  const bs = (ofs, a) => reg(0x0085, Buffer.concat([u32(ofs), Buffer.from([0, a.tipo || 0, a.nome.length, 0]), Buffer.from(a.nome, 'latin1')]));
  const tamGlob = Buffer.concat(glob0).length + abas.reduce((t, a) => t + bs(0, a).length, 0) + Buffer.concat(o.sst || []).length + EOF.length;
  const corpos = abas.map((a) => Buffer.concat([BOF(a.tipo === 2 ? 0x0020 : 0x0010)].concat(a.regs, a.semFim ? [] : [EOF])));
  const ofs = []; let acc = tamGlob;
  for (const c of corpos) { ofs.push(acc); acc += c.length; }
  return Buffer.concat(glob0.concat(abas.map((a, i) => bs(o.ofs && o.ofs[i] != null ? o.ofs[i] : ofs[i], a)), o.sst || [], [EOF], corpos));
}
/* o contêiner OLE (setor de 512): os fluxos pequenos (< 4096) no mini fluxo; a FAT em quantos setores precisar (a DIFAT depois
   de 109); `volta`: a cadeia do fluxo aponta pra ela mesma */
function ole(fluxos, op) {
  op = op || {};
  const FIM = 0xFFFFFFFE, LIVRE = 0xFFFFFFFF, FATSECT = 0xFFFFFFFD, DIFSECT = 0xFFFFFFFC;
  const setores = [], fat = [];   /* fat[s] = o próximo */
  const novo = (b) => { const s = setores.length; const t = Buffer.alloc(512); b.copy(t); setores.push(t); fat.push(FIM); return s; };
  const corrente = (b) => { if (!b.length) return FIM; let ini = null, ant = null; for (let p = 0; p < b.length; p += 512) { const s = novo(b.slice(p, p + 512)); if (ini == null) ini = s; else fat[ant] = s; ant = s; } return ini; };
  const entradas = [];
  let mini = Buffer.alloc(0); const minifat = [];
  for (const [nome, dados] of Object.entries(fluxos)) {
    if (dados.length >= 4096) { entradas.push({ nome, tipo: 2, ini: corrente(dados), tam: dados.length }); continue; }
    const ini = mini.length / 64, n = Math.ceil(dados.length / 64) || 1;
    for (let i = 0; i < n; i++) minifat.push(i + 1 < n ? ini + i + 1 : FIM);
    const pad = Buffer.alloc(n * 64); dados.copy(pad); mini = Buffer.concat([mini, pad]);
    entradas.push({ nome, tipo: 2, ini, tam: dados.length });
  }
  const iniMini = corrente(mini), iniMiniFat = corrente(Buffer.concat(minifat.map(u32)));
  const ent = (e) => { const b = Buffer.alloc(128); const n = Buffer.from(e.nome + '\0', 'utf16le'); n.copy(b); b.writeUInt16LE(n.length, 0x40); b[0x42] = e.tipo; b.writeUInt32LE(LIVRE, 0x44); b.writeUInt32LE(LIVRE, 0x48); b.writeUInt32LE(e.tipo === 5 ? 1 : LIVRE, 0x4C); b.writeUInt32LE(e.ini >>> 0, 0x74); b.writeUInt32LE(e.tam, 0x78); return b; };
  const dir = Buffer.concat([ent({ nome: 'Root Entry', tipo: 5, ini: iniMini, tam: mini.length })].concat(entradas.map(ent)));
  const iniDir = corrente(dir);
  if (op.volta) { const e = entradas.find((x) => x.nome === op.volta); fat[e.ini] = e.ini; }
  /* a FAT: quantos setores (ela e a DIFAT também ocupam setores) */
  let nFat = 1, nDif = 0;
  for (;;) { const total = setores.length + nFat + nDif; const nf = Math.ceil(total / 128), nd = nf > 109 ? Math.ceil((nf - 109) / 127) : 0; if (nf === nFat && nd === nDif) break; nFat = nf; nDif = nd; }
  const sFat = [], sDif = [];
  for (let i = 0; i < nFat; i++) { sFat.push(novo(Buffer.alloc(0))); fat[sFat[i]] = FATSECT; }
  for (let i = 0; i < nDif; i++) { sDif.push(novo(Buffer.alloc(0))); fat[sDif[i]] = DIFSECT; }
  while (fat.length < nFat * 128) fat.push(LIVRE);
  sFat.forEach((s, i) => { for (let j = 0; j < 128; j++) setores[s].writeUInt32LE(fat[i * 128 + j] >>> 0, j * 4); });
  const resto = sFat.slice(109);
  sDif.forEach((s, i) => { for (let j = 0; j < 127; j++) setores[s].writeUInt32LE(resto[i * 127 + j] != null ? resto[i * 127 + j] : LIVRE, j * 4); setores[s].writeUInt32LE(i + 1 < sDif.length ? sDif[i + 1] : FIM, 127 * 4); });
  const h = Buffer.alloc(512);
  Buffer.from('d0cf11e0a1b11ae1', 'hex').copy(h); h.writeUInt16LE(0x3E, 0x18); h.writeUInt16LE(3, 0x1A); h.writeUInt16LE(0xFFFE, 0x1C);
  h.writeUInt16LE(9, 0x1E); h.writeUInt16LE(6, 0x20); h.writeUInt32LE(nFat, 0x2C); h.writeUInt32LE(iniDir, 0x30); h.writeUInt32LE(4096, 0x38);
  h.writeUInt32LE(iniMiniFat >>> 0, 0x3C); h.writeUInt32LE(minifat.length ? Math.ceil(minifat.length / 128) : 0, 0x40);
  h.writeUInt32LE(sDif.length ? sDif[0] : FIM, 0x44); h.writeUInt32LE(nDif, 0x48);
  for (let i = 0; i < 109; i++) h.writeUInt32LE(i < sFat.length ? sFat[i] : LIVRE, 0x4C + i * 4);
  return Buffer.concat([h].concat(setores));
}
const planilha = (o, op) => ole({ Workbook: livro(o) }, op);

module.exports = { u16, u32, i32, f64, reg, BOF, EOF, NUMBER, LABELSST, RKint, RKdbl, RK, MULRK, LABEL, FORMULAnum, FORMULAesp, STRING, BOOLERR, sstStr, livro, ole, planilha };
