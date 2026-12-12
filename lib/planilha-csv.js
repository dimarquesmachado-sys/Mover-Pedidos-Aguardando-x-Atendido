'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/planilha-csv.js — LER UMA PLANILHA .csv SEM BIBLIOTECA (12/12/2026)

   O dono, subindo os pesos: "Pq nao ta deixando eu subir os csv?" … "Olha o modelo csv de mil em mil q o bling libera.
   Preciso subir … 10" — e contou que o Bling limita a exportação em .xls e não limita a em .csv. A ⚙️ Configurações só lia o
   .xls (lib/planilha-xls); o .csv entra por aqui, na mesma forma de resposta, e o resto (galpao-pesos › daPlanilha) é o mesmo.

   O QUE O .csv DO BLING TEM (medido no arquivo do dono de 12/12, 1.000 produtos): UTF-8 com o BOM na frente, `;` entre as
   colunas, todo valor entre aspas, linhas com CRLF, número com vírgula ("3,100"), o código com um TAB no fim ("252\t") e
   texto com quebra de linha dentro das aspas (as Observações) — uma linha do arquivo não é um produto. Também vale o .csv que
   alguém abriu e salvou no Excel: sem aspas, e em Windows-1252 em vez de UTF-8 (o separador é o que mais aparece no
   cabeçalho: `;`, `,` ou TAB).

   O QUE NÃO VIRA RESPOSTA: o arquivo que não é texto (um binário qualquer), o que acaba no meio de umas aspas (cortado) e o de
   células demais devolvem { ok: false, erro } dizendo o quê — nunca uma planilha vazia.

   pareceCsv(buffer) → true quando não é o .xls (o contêiner OLE) nem o .xlsx (um zip): a rota decide qual leitor usa.
   ler(buffer) → { ok: true, separador, linhas: [[texto|null, …], …] } | { ok: false, erro }
     o vazio é null (como no .xls); o resto é texto, como está no arquivo (o número com vírgula é a galpao-pesos que lê).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const OLE = 'd0cf11e0a1b11ae1';

function erro(e) { return { ok: false, erro: e }; }

function pareceCsv(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) return false;
  if (buf.length >= 8 && buf.slice(0, 8).toString('hex') === OLE) return false;
  return !(buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4B);
}

/* o texto: UTF-8 (o TextDecoder já tira o BOM da frente); o que não é UTF-8 válido é o Windows-1252 do Excel */
function texto(b) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { /* (não é UTF-8) */ }
  try { return new TextDecoder('windows-1252').decode(b); } catch (e) { return b.toString('latin1'); }
}

/* o separador: o que mais aparece na 1ª linha, fora das aspas */
const ASPA = 34, CR = 13, LF = 10;
function separadorDe(t) {
  const conta = { 59: 0, 44: 0, 9: 0 };   /* (; , TAB) */
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c === ASPA) aspas = !aspas;
    else if (!aspas && (c === LF || c === CR)) break;
    else if (!aspas && c in conta) conta[c]++;
  }
  return String.fromCharCode(Object.keys(conta).map(Number).reduce((a, k) => (conta[k] > conta[a] ? k : a), 59));
}

/* A CÉLULA É CORTADA DO TEXTO (slice), NUNCA MONTADA LETRA POR LETRA (Codex #1265: o `valor += c` deixava uma corrente de
   pedaços por letra — um .csv de 14 MB de 1.000 produtos com Observações longas segurava ~420 MiB, acima do heap de 340 MiB do
   serviço; cortado, segura ~o tamanho do texto). E um teto de células: 16 MB de `;;;;` seriam 16 milhões de células. */
const MAX_CELULAS = 1500000;   /* (os ~9.000 produtos de uma empresa × 59 colunas do Bling ≈ 530 mil) */

function ler(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) return erro('não veio arquivo nenhum');
  const t = texto(buf);
  if (t.indexOf('\u0000') >= 0) return erro('não é uma planilha .xls nem .csv (o arquivo não é texto)');
  const sep = separadorDe(t), SEP = sep.charCodeAt(0), n = t.length;
  /* até o separador ou a quebra de linha */
  const fimDe = (i) => { let k = i; for (let c = t.charCodeAt(k); k < n && c !== SEP && c !== CR && c !== LF; c = t.charCodeAt(++k)); return k; };
  const demais = () => erro('o .csv tem células demais (mais de ' + MAX_CELULAS + ') — é a exportação de produtos do Bling?');
  const linhas = [];
  let linha = [], i = 0, celulas = 0;
  while (i < n) {
    let valor;
    if (t.charCodeAt(i) === ASPA) {
      /* entre aspas: até a aspa que não é dobrada ("" é uma aspa); a quebra de linha fica no texto */
      const partes = [];
      let ini = i + 1;
      for (;;) {
        const k = t.indexOf('"', ini);
        if (k < 0) return erro('o .csv acaba no meio de um texto entre aspas — o arquivo veio cortado? Baixe de novo do Bling');
        if (t.charCodeAt(k + 1) === ASPA) { partes.push(t.slice(ini, k + 1)); ini = k + 2; continue; }
        partes.push(t.slice(ini, k)); i = k + 1; break;
      }
      const fim = fimDe(i);   /* (o que vier depois de fechar as aspas, até o separador, é texto) */
      if (fim > i) partes.push(t.slice(i, fim));
      valor = partes.length === 1 ? partes[0] : partes.join('');
      i = fim;
    } else {
      const fim = fimDe(i);   /* (sem aspas: a aspa no meio é texto) */
      valor = t.slice(i, fim); i = fim;
    }
    linha.push(valor === '' ? null : valor);
    if (++celulas > MAX_CELULAS) return demais();
    if (i >= n) break;
    if (t.charCodeAt(i) === SEP) {
      i++;
      if (i >= n) { linha.push(null); if (++celulas > MAX_CELULAS) return demais(); }   /* (o separador no fim do arquivo: uma célula vazia) */
      continue;
    }
    if (t.charCodeAt(i) === CR && t.charCodeAt(i + 1) === LF) i++;
    i++; linhas.push(linha); linha = [];
  }
  if (linha.length) linhas.push(linha);
  return { ok: true, separador: sep, linhas };
}

module.exports = { ler, pareceCsv, MAX_CELULAS };
