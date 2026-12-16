'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   ETIQUETA VÁLIDA — o que conta como "etiqueta disponível" no checkout (16/12/2026, auditoria do Codex A041).

   O caso: no caminho da Amazon bastava o arquivo COMEÇAR com %PDF (um PDF de 17 bytes, cortado no download, virava etiqueta
   disponível); no Madeira, o PDF que não abria contava como 1 página e o cache não vazio era aceito; e o arquivo defeituoso no
   disco impedia o ciclo seguinte de baixar de novo. Aqui fica a régua única:
   · PDF: abre na biblioteca de PDF e tem pelo menos uma página;
   · ZPL: cada ^XA fecha com o seu ^XZ (arquivo cortado no meio perde o último ^XZ — e um volume sumiria calado);
   · o arquivo defeituoso sai do caminho (fica ao lado, com ".defeito-<hora>", pra diagnóstico) e o ciclo baixa de novo.
   ───────────────────────────────────────────────────────────────────────────── */

const fs = require('fs');

/* o PDF abre e tem página? → { ok, paginas } (nunca "1 página" por falta de leitura) */
async function pdfValido(buf) {
  if (!buf || !buf.length || buf.slice(0, 5).toString('latin1') !== '%PDF-') return { ok: false, paginas: 0, motivo: 'não é PDF' };
  try {
    const { PDFDocument } = require('pdf-lib');
    const n = (await PDFDocument.load(buf)).getPageCount();
    return n > 0 ? { ok: true, paginas: n } : { ok: false, paginas: 0, motivo: 'PDF sem página' };
  } catch (e) { return { ok: false, paginas: 0, motivo: 'PDF que não abre (cortado ou corrompido)' }; }
}

/* o ZPL está inteiro? → { ok, blocos } — cada ^XA tem o seu ^XZ depois (o logotipo/comando antes do 1º ^XA é aceito) */
function zplCompleto(txt) {
  const s = String(txt == null ? '' : txt);
  const abre = (s.match(/\^XA/g) || []).length;
  const blocos = (s.match(/\^XA[\s\S]*?\^XZ/g) || []).length;
  if (!abre) return { ok: false, blocos: 0, motivo: 'sem etiqueta (^XA) no arquivo' };
  if (blocos !== abre || s.lastIndexOf('^XZ') < s.lastIndexOf('^XA')) return { ok: false, blocos, motivo: 'ZPL cortado (etiqueta sem o ^XZ do fim)' };
  return { ok: true, blocos };
}

/* tira o arquivo defeituoso do caminho (o ciclo seguinte baixa de novo) e o guarda ao lado pra diagnóstico */
function separarDefeito(arquivo) {
  try { if (!fs.existsSync(arquivo)) return null; const dst = arquivo + '.defeito-' + Date.now(); fs.renameSync(arquivo, dst); return dst; }
  catch (e) { try { fs.unlinkSync(arquivo); } catch (e2) {} return null; }
}

module.exports = { pdfValido, zplCompleto, separarDefeito };
