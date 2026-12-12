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

   O QUE NÃO VIRA RESPOSTA: o arquivo que não é texto (um binário qualquer) ou que acaba no meio de umas aspas (cortado) devolve
   { ok: false, erro } dizendo o quê — nunca uma planilha vazia.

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
function separadorDe(t) {
  const conta = { ';': 0, ',': 0, '\t': 0 };
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '"') aspas = !aspas;
    else if (!aspas && (c === '\n' || c === '\r')) break;
    else if (!aspas && c in conta) conta[c]++;
  }
  return Object.keys(conta).reduce((a, b) => (conta[b] > conta[a] ? b : a), ';');
}

function ler(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) return erro('não veio arquivo nenhum');
  const t = texto(buf);
  if (t.indexOf('\u0000') >= 0) return erro('não é uma planilha .xls nem .csv (o arquivo não é texto)');
  const sep = separadorDe(t);
  const linhas = [];
  let linha = [], valor = '', aspas = false, inicio = true;
  const fecha = () => { linha.push(valor === '' ? null : valor); valor = ''; inicio = true; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c !== '"') valor += c;
      else if (t[i + 1] === '"') { valor += '"'; i++; }   /* ("" dentro das aspas é uma aspa) */
      else aspas = false;
    } else if (c === '"' && inicio) { aspas = true; inicio = false; }
    else if (c === sep) fecha();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fecha(); linhas.push(linha); linha = [];
    } else { valor += c; inicio = false; }
  }
  if (aspas) return erro('o .csv acaba no meio de um texto entre aspas — o arquivo veio cortado? Baixe de novo do Bling');
  if (!inicio || valor !== '' || linha.length) { fecha(); linhas.push(linha); }
  return { ok: true, separador: sep, linhas };
}

module.exports = { ler, pareceCsv };
