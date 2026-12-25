'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-das.js — LER O PDF DA GUIA DO SIMPLES (DAS) QUE A CONTABILIDADE MANDA (25/12/2026 — D5 de docs/NORTE-DRE.md)

   O dono mandou os fechamentos do ano em PDF. A guia que a Receita gera ("Documento de Arrecadação do Simples Nacional") traz o mês, o valor e o número: não há por
   que digitar. Um arquivo pode ter várias guias, uma por folha (a contabilidade junta as complementares).

   SÓ VALE O QUE SE CONFERE: os impostos somados = os totais da guia = o valor do rodapé = o valor que está no código de barras. Qualquer diferença recusa a folha: número
   errado é pior que número ausente. Extrato, apuração e os outros relatórios não são a guia: contam em `outras`, sem erro.
   Só o texto das folhas (o PDF da Receita é texto simples); foto ou PDF escaneado não se lê.

     ler(conteudo) → Promise<{ ok:true, guias: [guia], outras, ruins: [{ folha, motivo }] } | { ok:false, erro }>
       guia: { cnpj (14 dígitos), mes 'AAAA-MM', vencimento, pagar_ate, numero (17 dígitos), complementar, principal, acrescimos (multa e juros), total } — em centavos
   ═══════════════════════════════════════════════════════════════════════════════ */
const { PDFDocument, PDFRawStream, decodePDFRawStream } = require('pdf-lib');
const MAX_FOLHAS = 60, MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const simples = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const latim = new TextDecoder('windows-1252');

/* os textos da folha, na ordem em que foram escritos: "(texto) Tj" ou "<hexa> Tj" */
function textosDe(doc, folha) {
  const c = folha.node.Contents(); if (!c) return [];
  const fluxos = (c instanceof PDFRawStream ? [c] : c.asArray().map((r) => doc.context.lookup(r))).filter((x) => x instanceof PDFRawStream);
  const cru = fluxos.map((x) => Buffer.from(decodePDFRawStream(x).decode()).toString('latin1')).join('\n'), solta = { n: '\n', r: '\r', t: '\t', b: '', f: '' };
  return [...cru.matchAll(/(?:\(((?:\\[\s\S]|[^\\)])*)\)|<([0-9A-Fa-f\s]*)>)\s*Tj/g)].map((m) => (m[1] !== undefined ? Buffer.from(m[1].replace(/\\([0-7]{1,3}|[\s\S])/g, (_, x) => (/^[0-7]/.test(x) ? String.fromCharCode(parseInt(x, 8) & 255) : x in solta ? solta[x] : x)), 'latin1') : Buffer.from(m[2].replace(/\s/g, ''), 'hex')))
    .map((b) => latim.decode(b).trim()).filter(Boolean);
}
const centavos = (t) => (/^(\d{1,3}(\.\d{3})*|\d+),\d\d$/.test(t) ? Number(t.replace(/[.,]/g, '')) : null);
const dia = (t) => { const m = /^(\d\d)\/(\d\d)\/(20\d\d)$/.exec(t || ''), d = m && m[3] + '-' + m[2] + '-' + m[1]; return d && !isNaN(Date.parse(d)) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d ? d : null; };

/* uma folha → { guia } | { ruim: motivo } | null (não é a guia) */
function guiaDa(t) {
  const s = t.map(simples), acha = (x) => s.indexOf(x);
  if (acha('documento de arrecadacao') < 0 || acha('pagar este documento ate') < 0) return null;
  const nao = (o) => ({ ruim: 'não achei ' + o });
  const cnpj = t.find((x) => /^\d\d\.\d{3}\.\d{3}\/\d{4}-\d\d$/.test(x)), numero = t.find((x) => /^\d\d\.\d\d\.\d{5}\.\d{7}-\d$/.test(x));
  const p = s.findIndex((x) => /^[a-z]+\/20\d\d$/.test(x) && MESES.includes(x.slice(0, -5))), pagar = dia(t[acha('pagar este documento ate') + 1]), vence = p < 0 ? null : dia(t[p + 1]);
  if (!cnpj) return nao('o CNPJ'); if (!numero) return nao('o número da guia'); if (p < 0) return nao('o mês'); if (!pagar || !vence) return nao('o vencimento');
  const mes = s[p].slice(-4) + '-' + String(MESES.indexOf(s[p].slice(0, -5)) + 1).padStart(2, '0');
  /* os valores que vêm logo depois de um texto: em cada imposto e nos totais, o 1º é o principal e o último é o total */
  const depois = (i) => { const v = []; for (let k = i + 1; k < t.length && centavos(t[k]) !== null; k++) v.push(centavos(t[k])); return v; };
  const impostos = s.map((x, i) => (/ - simples nacional$/.test(x) ? depois(i) : null)).filter(Boolean), tot = depois(acha('totais')), soma = (f) => impostos.reduce((a, v) => a + f(v), 0), fim = (v) => v[v.length - 1];
  if (acha('totais') < 0 || tot.length < 2 || !impostos.length || impostos.some((v) => v.length < 2)) return nao('os valores');
  const principal = tot[0], total = fim(tot), alto = centavos(t[acha('valor total do documento') + 1] || ''), pe = centavos(t[acha('valor:') + 1] || '');
  /* o código de barras: 4 blocos de 11 dígitos (+ o conferidor); o valor são os 11 dígitos depois dos 4 primeiros */
  const barras = [...new Set(t.filter((x) => /^\d{11} \d$/.test(x)).map((x) => x.slice(0, 11)))].join(''), doCodigo = barras.length === 44 ? Number(barras.slice(4, 15)) : null;
  if (!(principal > 0) || total < principal || soma((v) => v[0]) !== principal || soma(fim) !== total || alto !== total || pe !== total || doCodigo !== total) return { ruim: 'os valores da guia não fecham entre si' };
  return { guia: { cnpj: cnpj.replace(/\D/g, ''), mes, vencimento: vence, pagar_ate: pagar, numero: numero.replace(/\D/g, ''), complementar: s.some((x) => /^das complementar/.test(x)), principal, acrescimos: total - principal, total } };
}

async function ler(conteudo) {
  let doc, folhas; try { doc = await PDFDocument.load(conteudo, { updateMetadata: false }); folhas = doc.getPages(); } catch (e) { return { ok: false, erro: /encrypt/i.test(String(e && e.message)) ? 'o PDF está protegido por senha' : 'não consegui abrir o PDF' }; }
  if (folhas.length > MAX_FOLHAS) return { ok: false, erro: 'o PDF tem folhas demais (até ' + MAX_FOLHAS + ')' };
  const r = { ok: true, guias: [], outras: 0, ruins: [] };
  folhas.forEach((f, i) => {
    let x; try { x = guiaDa(textosDe(doc, f)); } catch (e) { x = { ruim: 'não consegui ler a folha' }; }
    if (!x) r.outras++; else if (x.ruim) r.ruins.push({ folha: i + 1, motivo: x.ruim }); else if (!r.guias.some((g) => g.numero === x.guia.numero)) r.guias.push(x.guia);
  });
  return r;
}
module.exports = { ler };
