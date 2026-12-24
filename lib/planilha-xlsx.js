'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   lib/planilha-xlsx.js — ESCREVE uma planilha .xlsx (24/12/2026). Pura, sem rede; o zip é do adm-zip (já no projeto).
   Por que não .csv: o Excel lê o EAN do .csv como número (7,89E+12) e o SKU "00123" perde os zeros. Aqui o texto vai como TEXTO —
   também o título que começa com "=", que nunca vira fórmula — e o número como número.

   gerar([{ nome, colunas: [{ titulo, largura?, casas? }], linhas: [[valor…]] }]) → Buffer
     valor: número (casas: 0, 2 ou 6 — o formato da coluna), texto, ou null/undefined (a célula fica VAZIA: sem dado não é zero).
   ───────────────────────────────────────────────────────────────────────────── */
const AdmZip = require('adm-zip');

/* o que o XML 1.0 não aceita (os de controle e o par substituto solto) sai; o resto é escapado */
function xml(v) {
  return String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])/g, '').replace(/(^|[^\ud800-\udbff])[\udc00-\udfff]/g, '$1')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function letra(i) { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; }
const ESTILO = { 0: 2, 2: 3, 6: 4 };
function celula(v, ref, casas) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') return Number.isFinite(v) ? '<c r="' + ref + '" s="' + (ESTILO[casas] || 0) + '"><v>' + v + '</v></c>' : '';
  return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xml(String(v).slice(0, 32000)) + '</t></is></c>';
}
function aba(a) {
  const partes = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
    a.colunas.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.largura || 14) + '" customWidth="1"/>').join('') + '</cols><sheetData><row r="1">' +
    a.colunas.map((c, i) => '<c r="' + letra(i) + '1" s="1" t="inlineStr"><is><t>' + xml(c.titulo) + '</t></is></c>').join('') + '</row>'];
  a.linhas.forEach((l, j) => partes.push('<row r="' + (j + 2) + '">' + l.map((v, i) => celula(v, letra(i) + (j + 2), a.colunas[i] && a.colunas[i].casas)).join('') + '</row>'));
  partes.push('</sheetData>' + (a.linhas.length ? '<autoFilter ref="A1:' + letra(a.colunas.length - 1) + (a.linhas.length + 1) + '"/>' : '') + '</worksheet>');
  return partes.join('');
}
function gerar(abas) {
  const z = new AdmZip(), p = (n, t) => z.addFile(n, Buffer.from(t, 'utf8')), cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  p('[Content_Types].xml', cab + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    abas.map((a, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>');
  p('_rels/.rels', cab + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  p('xl/workbook.xml', cab + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
    abas.map((a, i) => '<sheet name="' + xml(a.nome) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>');
  p('xl/_rels/workbook.xml.rels', cab + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    abas.map((a, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
    '<Relationship Id="rId' + (abas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  p('xl/styles.xml', cab + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.000000"/></numFmts>' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  abas.forEach((a, i) => p('xl/worksheets/sheet' + (i + 1) + '.xml', aba(a)));
  return z.toBuffer();
}
module.exports = { gerar };
