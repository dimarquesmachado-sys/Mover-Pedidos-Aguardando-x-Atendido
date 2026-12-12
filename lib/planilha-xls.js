'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/planilha-xls.js — LER UMA PLANILHA .xls (Excel 97–2003, BIFF8) SEM BIBLIOTECA (12/12/2026)

   O dono: "Nao precisa fazer requisição api um de cada item. Baixa a planilha do bling q ja vem com peso" — e mandou a
   exportação de produtos do Bling (Cadastros › Produtos › Exportar, XLS): 9 arquivos de até 1.000 produtos. O repositório não
   tem leitor de planilha (o package.json não tem nenhum) e o formato é fixo e antigo, então a leitura é daqui, só o que o .xls
   precisa: o contêiner OLE (o "arquivo de arquivos" do Office) e os registros BIFF8 das células da 1ª aba.

   O QUE A EXPORTAÇÃO DO BLING TEM (medido nos 9 arquivos de 12/12): as células de texto pela tabela de textos (SST + CONTINUE
   → LABELSST), os números como NUMBER (o ID), vazios como BLANK. O resto que o Excel grava quando alguém abre e salva (RK,
   MULRK, LABEL, FORMULA com o resultado guardado, BOOLERR) também é lido — a mesma planilha re-salva continua valendo.
   A ARMADILHA: o contêiner da exportação do Bling tem setores que aparecem em mais de uma cadeia (o xlrd recusa sem
   `ignore_workbook_corruption`); aqui só se segue a cadeia do fluxo "Workbook", sem cobrar a consistência do resto.

   O QUE NÃO VIRA RESPOSTA: o arquivo que não é .xls (um .xlsx, um .csv, um .xls re-salvo em formato antigo, o protegido por
   senha, o cortado no meio) devolve { ok: false, erro } dizendo o quê — nunca uma planilha vazia.

   ler(buffer) → { ok: true, aba, linhas: [[valor|null, …], …] } | { ok: false, erro }
     a 1ª aba; valor: texto, número ou true/false; a célula vazia é null.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const ASSINATURA = 'd0cf11e0a1b11ae1';
const FIM_CADEIA = 0xFFFFFFFE, LIVRE = 0xFFFFFFFF;
const MAX_LINHAS = 65536, MAX_COLUNAS = 256;   /* (o teto do BIFF8) */

function erro(e) { return { ok: false, erro: e }; }

/* o contêiner OLE → o conteúdo do fluxo `nome` (Buffer) | { erro } */
function fluxo(buf, nomes) {
  if (buf.length < 512 || buf.slice(0, 8).toString('hex') !== ASSINATURA) {
    if (buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4B) return { erro: 'é um .xlsx (o Excel novo) — suba o .xls ou o .csv como veio do Bling' };
    return { erro: 'não é uma planilha .xls (o arquivo não começa como uma)' };
  }
  const tamSetor = 1 << buf.readUInt16LE(0x1E), tamMini = 1 << buf.readUInt16LE(0x20);
  if (tamSetor !== 512 && tamSetor !== 4096) return { erro: 'o .xls tem um tamanho de setor que não conheço (' + tamSetor + ')' };
  const nSetores = Math.ceil((buf.length - tamSetor) / tamSetor);   /* (o último pode vir incompleto) */
  const ofs = (s) => (s + 1) * tamSetor;
  const setorOk = (s) => s >= 0 && s < nSetores && ofs(s) < buf.length;
  const porSetor = tamSetor / 4;
  /* a lista dos setores da FAT: 109 no cabeçalho, o resto na corrente da DIFAT */
  const setoresFat = [];
  for (let i = 0; i < 109; i++) { const s = buf.readUInt32LE(0x4C + i * 4); if (s !== LIVRE && s !== FIM_CADEIA) setoresFat.push(s); }
  let dif = buf.readUInt32LE(0x44), nDif = buf.readUInt32LE(0x48), voltas = 0;
  while (nDif-- > 0 && dif !== FIM_CADEIA && dif !== LIVRE) {
    if (!setorOk(dif) || ++voltas > nSetores) return { erro: 'o .xls está cortado ou estragado (a tabela de setores)' };
    for (let i = 0; i < porSetor - 1; i++) { const s = buf.readUInt32LE(ofs(dif) + i * 4); if (s !== LIVRE && s !== FIM_CADEIA) setoresFat.push(s); }
    dif = buf.readUInt32LE(ofs(dif) + (porSetor - 1) * 4);
  }
  const fat = [];
  for (const s of setoresFat) {
    if (!setorOk(s)) return { erro: 'o .xls está cortado ou estragado (a tabela de setores)' };
    for (let i = 0; i < porSetor; i++) fat.push(buf.readUInt32LE(ofs(s) + i * 4));
  }
  /* uma cadeia → o conteúdo, até `tam` bytes (a volta na cadeia ou o setor fora do arquivo: estragado) */
  const cadeia = (ini, tam, tabela, ler, nMax) => {
    const partes = [], vistos = new Set(); let s = ini, total = 0;
    while (s !== FIM_CADEIA && (tam == null || total < tam)) {
      if (s === LIVRE || s >= tabela.length || vistos.has(s) || vistos.size >= nMax) return null;   /* (a cadeia que volta num setor dela: estragado) */
      vistos.add(s);
      const p = ler(s); if (!p) return null;
      partes.push(p); total += p.length; s = tabela[s];
    }
    const b = Buffer.concat(partes);
    return tam == null ? b : (b.length >= tam ? b.slice(0, tam) : null);
  };
  const lerSetor = (s) => (setorOk(s) ? buf.slice(ofs(s), Math.min(ofs(s) + tamSetor, buf.length)) : null);
  const dir = cadeia(buf.readUInt32LE(0x30), null, fat, lerSetor, nSetores);
  if (!dir) return { erro: 'o .xls está cortado ou estragado (a lista do que tem dentro)' };
  const entradas = [];
  for (let p = 0; p + 128 <= dir.length; p += 128) {
    const tamNome = dir.readUInt16LE(p + 0x40), tipo = dir[p + 0x42];
    if (!tipo || tamNome < 2 || tamNome > 64) continue;
    entradas.push({ nome: dir.slice(p, p + tamNome - 2).toString('utf16le'), tipo, ini: dir.readUInt32LE(p + 0x74), tam: dir.readUInt32LE(p + 0x78) });
  }
  const raiz = entradas.find((e) => e.tipo === 5);
  const alvo = entradas.find((e) => e.tipo === 2 && nomes.indexOf(e.nome) >= 0);
  if (!alvo) return { erro: 'o arquivo é do Office, mas não tem uma planilha dentro' };
  const corte = buf.readUInt32LE(0x38) || 4096;
  if (alvo.tam >= corte) {
    const b = cadeia(alvo.ini, alvo.tam, fat, lerSetor, nSetores);
    return b ? { b } : { erro: 'o .xls está cortado ou estragado (a planilha não está inteira)' };
  }
  /* o fluxo pequeno mora no "mini fluxo" (o da raiz), em pedaços de 64 bytes com a tabela própria */
  if (!raiz) return { erro: 'o .xls está cortado ou estragado (sem a raiz)' };
  const mini = cadeia(raiz.ini, raiz.tam, fat, lerSetor, nSetores);
  const tabMini = cadeia(buf.readUInt32LE(0x3C), null, fat, lerSetor, nSetores);
  if (!mini || !tabMini) return { erro: 'o .xls está cortado ou estragado (o mini fluxo)' };
  const minifat = [];
  for (let i = 0; i + 4 <= tabMini.length; i += 4) minifat.push(tabMini.readUInt32LE(i));
  const nMini = Math.floor(mini.length / tamMini);
  const b = cadeia(alvo.ini, alvo.tam, minifat, (s) => (s < nMini ? mini.slice(s * tamMini, (s + 1) * tamMini) : null), nMini);
  return b ? { b } : { erro: 'o .xls está cortado ou estragado (a planilha não está inteira)' };
}

/* o número RK do BIFF (30 bits: inteiro ou o começo de um double; ÷100 quando marcado) */
function rk(v) {
  let n;
  if (v & 2) n = v >> 2;
  else { const t = Buffer.alloc(8); t.writeUInt32LE((v & 0xFFFFFFFC) >>> 0, 4); n = t.readDoubleLE(0); }
  return v & 1 ? n / 100 : n;
}

/* o texto do BIFF8 (XLUnicodeString) a partir de `p`, com o tamanho de 2 bytes → { s, p } */
function textoEm(d, p) {
  const n = d.readUInt16LE(p), alto = d[p + 2] & 1;
  p += 3;
  const tam = n * (alto ? 2 : 1);
  if (p + tam > d.length) return null;
  return { s: alto ? d.slice(p, p + tam).toString('utf16le') : d.slice(p, p + tam).toString('latin1'), p: p + tam };
}

/* a tabela de textos (SST) — o registro e os CONTINUE depois dele. O texto que passa de um registro pro outro recomeça com
   um byte de opção (1 byte ou 2 por letra, de novo); o resto (os trechos de formatação) só continua. → [texto] | null */
function tabelaDeTextos(partes) {
  const d = Buffer.concat(partes), cortes = new Set();
  let acc = 0;
  for (const p of partes) { acc += p.length; cortes.add(acc); }
  const unicos = d.readUInt32LE(4);   /* (o 1º número é o total de células com texto; o 2º, quantos textos diferentes) */
  const proxCorte = (p) => { let c = Infinity; for (const x of cortes) if (x >= p && x < c) c = x; return c; };   /* (o texto cujas letras começam bem no corte: o CONTINUE abre com o byte de opção) */
  const textos = [];
  let p = 8;
  for (let i = 0; i < unicos; i++) {
    if (p + 3 > d.length) return null;
    const n = d.readUInt16LE(p), op = d[p + 2];
    p += 3;
    let alto = op & 1, runs = 0, ext = 0;
    if (op & 8) { runs = d.readUInt16LE(p); p += 2; }
    if (op & 4) { ext = d.readUInt32LE(p); p += 4; }
    let s = '', faltam = n;
    while (faltam > 0) {
      const ate = proxCorte(p), cabem = Math.floor((Math.min(ate, d.length) - p) / (alto ? 2 : 1));
      const vai = Math.min(faltam, cabem);
      if (vai > 0) { s += alto ? d.slice(p, p + vai * 2).toString('utf16le') : d.slice(p, p + vai).toString('latin1'); p += vai * (alto ? 2 : 1); faltam -= vai; }
      if (faltam > 0) {
        if (p !== ate || p >= d.length) return null;   /* (acabou sem o texto inteiro) */
        alto = d[p] & 1; p += 1;   /* o CONTINUE no meio do texto: o byte de opção de novo */
      }
    }
    p += runs * 4 + ext;
    textos.push(s);
  }
  return textos;
}

function ler(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) return erro('não veio arquivo nenhum');
  /* o arquivo torto que faz a leitura passar do fim de um pedaço (um registro curto demais) vira o erro dito, nunca um tombo */
  try { return lerXls(buf); } catch (e) { return erro('o .xls está cortado ou estragado (' + String((e && e.message) || e).slice(0, 80) + ')'); }
}

function lerXls(buf) {
  const f = fluxo(buf, ['Workbook', 'Book']);
  if (f.erro) return erro(f.erro);
  const w = f.b;
  /* os registros: [tipo, conteúdo, posição] */
  const regs = [];
  for (let p = 0; p + 4 <= w.length;) {
    const tipo = w.readUInt16LE(p), n = w.readUInt16LE(p + 2);
    if (p + 4 + n > w.length) break;
    regs.push([tipo, w.slice(p + 4, p + 4 + n), p]);
    p += 4 + n;
  }
  if (!regs.length || regs[0][0] !== 0x0809) return erro('a planilha é de um Excel antigo demais (antes do 97) — salve como "Pasta de Trabalho do Excel 97-2003" ou suba como veio do Bling');
  if (regs[0][1].readUInt16LE(0) !== 0x0600) return erro('a planilha é de um Excel antigo demais (antes do 97) — suba como veio do Bling');
  /* o começo do arquivo (o "livro"): a senha, as abas e a tabela de textos */
  let sst = null, aba = null;
  for (let i = 1; i < regs.length && regs[i][0] !== 0x000A; i++) {
    const [tipo, d] = regs[i];
    if (tipo === 0x002F) return erro('a planilha está protegida com senha — tire a senha (ou suba como veio do Bling)');
    if (tipo === 0x0085 && !aba && d[5] === 0) {   /* a 1ª aba que é de células (não gráfico nem macro) */
      const n = d[6], alto = d[7] & 1;
      aba = { inicio: d.readUInt32LE(0), nome: alto ? d.slice(8, 8 + n * 2).toString('utf16le') : d.slice(8, 8 + n).toString('latin1') };
    }
    if (tipo === 0x00FC) {
      const partes = [d];
      for (let j = i + 1; j < regs.length && regs[j][0] === 0x003C; j++) partes.push(regs[j][1]);
      sst = tabelaDeTextos(partes);
      if (!sst) return erro('o .xls está cortado ou estragado (a tabela de textos)');
    }
  }
  if (!aba) return erro('a planilha não tem nenhuma aba de células');
  let k = regs.findIndex((r) => r[2] === aba.inicio);
  if (k < 0 || regs[k][0] !== 0x0809) return erro('o .xls está cortado ou estragado (a aba não começa onde diz)');
  const linhas = [];
  const por = (l, c, v) => {
    if (l >= MAX_LINHAS || c >= MAX_COLUNAS) return;
    while (linhas.length <= l) linhas.push([]);
    const row = linhas[l];
    while (row.length < c) row.push(null);
    row[c] = v;
  };
  let semFim = true, tabelaFaltou = false;
  for (k = k + 1; k < regs.length; k++) {
    const [tipo, d] = regs[k];
    if (tipo === 0x000A) { semFim = false; break; }
    if (tipo === 0x00FD) {   /* LABELSST */
      const i = d.readUInt32LE(6);
      if (!sst || i >= sst.length) { tabelaFaltou = true; continue; }
      por(d.readUInt16LE(0), d.readUInt16LE(2), sst[i]);
    } else if (tipo === 0x0203) por(d.readUInt16LE(0), d.readUInt16LE(2), d.readDoubleLE(6));   /* NUMBER */
    else if (tipo === 0x027E) por(d.readUInt16LE(0), d.readUInt16LE(2), rk(d.readInt32LE(6)));   /* RK */
    else if (tipo === 0x00BD) {   /* MULRK: várias colunas seguidas */
      const l = d.readUInt16LE(0), c0 = d.readUInt16LE(2), qtd = (d.length - 6) / 6;
      for (let j = 0; j < qtd; j++) por(l, c0 + j, rk(d.readInt32LE(4 + j * 6 + 2)));
    } else if (tipo === 0x0204) {   /* LABEL (o texto na própria célula) */
      const t = textoEm(d, 6);
      if (t) por(d.readUInt16LE(0), d.readUInt16LE(2), t.s);
    } else if (tipo === 0x0205) {   /* BOOLERR: o erro (#N/D…) fica vazio */
      if (d[7] === 0) por(d.readUInt16LE(0), d.readUInt16LE(2), d[6] !== 0);
    } else if (tipo === 0x0006) {   /* FORMULA: o resultado guardado */
      const l = d.readUInt16LE(0), c = d.readUInt16LE(2);
      if (d.readUInt16LE(12) !== 0xFFFF) por(l, c, d.readDoubleLE(6));
      else if (d[6] === 0 && k + 1 < regs.length && regs[k + 1][0] === 0x0207) { const t = textoEm(regs[k + 1][1], 0); if (t) por(l, c, t.s); }
      else if (d[6] === 1) por(l, c, d[8] !== 0);
    }
  }
  if (semFim) return erro('o .xls está cortado (a aba não termina) — baixe de novo do Bling');
  if (tabelaFaltou) return erro('o .xls está cortado ou estragado (uma célula aponta pra um texto que não existe)');
  return { ok: true, aba: aba.nome, linhas };
}

module.exports = { ler };
