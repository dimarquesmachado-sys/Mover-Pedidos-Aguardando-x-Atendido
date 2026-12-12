'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/planilha-csv.js — LER UMA PLANILHA .csv SEM BIBLIOTECA (12/12/2026)

   O dono, subindo os pesos: "Pq nao ta deixando eu subir os csv?" … "Olha o modelo csv de mil em mil q o bling libera.
   Preciso subir … 10" — e contou que o Bling limita a exportação em .xls e não limita a em .csv. A ⚙️ Configurações só lia o
   .xls (lib/planilha-xls); o .csv entra por aqui, na mesma forma de resposta, e o resto (galpao-pesos › daPlanilha) é o mesmo.

   O QUE O .csv DO BLING TEM (medido no arquivo do dono de 12/12, 259 produtos): UTF-8 com o BOM na frente, `;` entre as
   colunas, todo valor entre aspas, linhas com CRLF, número com vírgula ("3,100"), o código com um TAB no fim ("252\t") e
   texto com quebra de linha dentro das aspas (as Observações) — uma linha do arquivo não é um produto. Também vale o .csv que
   alguém abriu e salvou no Excel: sem aspas, e em Windows-1252 em vez de UTF-8 (o separador é o que mais aparece no
   cabeçalho: `;`, `,` ou TAB).

   O ARQUIVO GRANDE (o dono, 12/12: "deixa eu subir arquivo grande se precisar" — o cadastro inteiro num .csv só): a leitura é
   pelos BYTES do arquivo, sem montar o texto inteiro, e só a célula que fica vira texto. Dá pra ler assim porque o que separa
   (as aspas, o `;`, a `,`, o TAB, o CR e o LF) é um byte só, que nunca aparece dentro de uma letra de UTF-8 nem do
   Windows-1252. Com `colunas` (a rota dos pesos passa as 4 que usa), as linhas antes do cabeçalho não ficam e, dele em diante,
   só as colunas pedidas viram texto — o arquivo de dezenas de MB segura na memória só o que importa.
   (Codex #1265: a 1ª versão montava cada célula letra por letra — um .csv de 14 MB segurava ~420 MiB, acima do heap de 340 MiB
   do serviço.)

   O QUE NÃO VIRA RESPOSTA: o arquivo que não é texto (um binário qualquer), o que acaba no meio de umas aspas (cortado) e o de
   células demais devolvem { ok: false, erro } dizendo o quê — nunca uma planilha vazia.

   pareceCsv(buffer) → true quando não é o .xls (o contêiner OLE) nem o .xlsx (um zip): a rota decide qual leitor usa.
   ler(buffer, { colunas }?) → { ok: true, separador, linhas: [[texto|null, …], …] } | { ok: false, erro }
     o vazio é null (como no .xls); o resto é texto, como está no arquivo (o número com vírgula é a galpao-pesos que lê).
     colunas(linha) → [índices] | null: chamada em cada linha até devolver os índices (é o cabeçalho); as de antes não ficam,
     e ele e as seguintes vêm só com aquelas colunas, naquela ordem (o índice que não existe na linha vem null).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const { isUtf8 } = require('buffer');

const OLE = 'd0cf11e0a1b11ae1';
const ASPA = 0x22, CR = 0x0D, LF = 0x0A;
const MAX_CELULAS = 1500000;   /* as que ficam (os ~9.000 produtos de uma empresa × 59 colunas do Bling ≈ 530 mil; com
                                  `colunas`, 4 por produto) — 50 MB de `;;;;` seriam 50 milhões de células */

function erro(e) { return { ok: false, erro: e }; }

function pareceCsv(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) return false;
  if (buf.length >= 8 && buf.slice(0, 8).toString('hex') === OLE) return false;
  return !(buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4B);
}

/* o texto de um pedaço do arquivo: UTF-8; o arquivo que não é UTF-8 válido é o Windows-1252 do Excel */
function decodificador(buf) {
  if (isUtf8(buf)) return (a, b) => buf.toString('utf8', a, b);
  let d = null;
  try { d = new TextDecoder('windows-1252'); } catch (e) { /* (o Node sem ICU: o latin1, igual nas letras com acento) */ }
  return d ? (a, b) => d.decode(buf.subarray(a, b)) : (a, b) => buf.toString('latin1', a, b);
}

/* o separador: o byte que mais aparece na 1ª linha, fora das aspas */
function separadorDe(buf, i) {
  const conta = { 59: 0, 44: 0, 9: 0 };   /* (; , TAB) */
  let aspas = false;
  for (; i < buf.length; i++) {
    const c = buf[i];
    if (c === ASPA) aspas = !aspas;
    else if (!aspas && (c === LF || c === CR)) break;
    else if (!aspas && c in conta) conta[c]++;
  }
  return Object.keys(conta).map(Number).reduce((a, k) => (conta[k] > conta[a] ? k : a), 59);
}

function ler(buf, op) {
  if (!Buffer.isBuffer(buf) || !buf.length) return erro('não veio arquivo nenhum');
  if (buf.indexOf(0) >= 0) return erro('não é uma planilha .xls nem .csv (o arquivo não é texto)');
  const colunas = op && typeof op.colunas === 'function' ? op.colunas : null;
  const dec = decodificador(buf), n = buf.length;
  let i = n >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF ? 3 : 0;   /* (o BOM do UTF-8) */
  const SEP = separadorDe(buf, i);
  const demais = () => erro('o .csv tem células demais (mais de ' + MAX_CELULAS + ') — é a exportação de produtos do Bling?');
  /* até o separador ou a quebra de linha */
  const fimDe = (k) => { while (k < n) { const c = buf[k]; if (c === SEP || c === CR || c === LF) break; k++; } return k; };
  /* as células da linha, 4 números cada: [início, fim, entre aspas?, fim do que veio depois das aspas] — texto só da que fica */
  const reg = [];
  const cel = (c) => {
    const a = reg[c * 4], b = reg[c * 4 + 1];
    let v = dec(a, b);
    if (reg[c * 4 + 2]) {   /* ("" entre aspas é uma aspa; o que vem depois de fechar as aspas, até o separador, é texto) */
      if (v.indexOf('""') >= 0) v = v.replace(/""/g, '"');
      if (reg[c * 4 + 3] > b + 1) v += dec(b + 1, reg[c * 4 + 3]);
    }
    return v === '' ? null : v;
  };
  const linhas = [];
  let celulas = 0, proj = null;
  const fechaLinha = () => {
    const nc = reg.length / 4;
    let l;
    if (proj) l = proj.map((k) => (k >= 0 && k < nc ? cel(k) : null));
    else {
      l = [];
      for (let c = 0; c < nc; c++) l.push(cel(c));
      if (colunas) {   /* (antes do cabeçalho a linha não fica; o cabeçalho fica só com as colunas pedidas) */
        const p = colunas(l);
        if (!Array.isArray(p)) { reg.length = 0; return true; }
        proj = p.map((k) => (Number.isInteger(k) && k >= 0 ? k : -1));   /* (o índice torto vem null) */
        l = proj.map((k) => (k >= 0 && k < l.length ? l[k] : null));
      }
    }
    reg.length = 0;
    linhas.push(l);
    celulas += l.length;
    return celulas <= MAX_CELULAS;
  };
  while (i < n) {
    if (buf[i] === ASPA) {
      /* entre aspas: até a aspa que não é dobrada; a quebra de linha fica no texto */
      let k = i + 1;
      for (;;) {
        k = buf.indexOf(ASPA, k);
        if (k < 0) return erro('o .csv acaba no meio de um texto entre aspas — o arquivo veio cortado? Baixe de novo do Bling');
        if (buf[k + 1] === ASPA) { k += 2; continue; }
        break;
      }
      const fim = fimDe(k + 1);
      reg.push(i + 1, k, 1, fim);
      i = fim;
    } else {
      const fim = fimDe(i);   /* (sem aspas: a aspa no meio é texto) */
      reg.push(i, fim, 0, 0);
      i = fim;
    }
    if (reg.length > 4 * MAX_CELULAS) return demais();   /* (uma linha só com milhões de células) */
    if (i >= n) break;
    if (buf[i] === SEP) {
      i++;
      if (i >= n) reg.push(i, i, 0, 0);   /* (o separador no fim do arquivo: uma célula vazia) */
      continue;
    }
    if (buf[i] === CR && buf[i + 1] === LF) i++;
    i++;
    if (!fechaLinha()) return demais();
  }
  if (reg.length && !fechaLinha()) return demais();
  return { ok: true, separador: String.fromCharCode(SEP), linhas };
}

module.exports = { ler, pareceCsv, MAX_CELULAS };
