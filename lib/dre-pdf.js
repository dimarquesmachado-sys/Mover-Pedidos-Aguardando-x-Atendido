'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-pdf.js — O MÊS DO DRE EM PDF, pra ler, imprimir ou mandar (25/12/2026 — D8 de docs/NORTE-DRE.md)

   Vai no mesmo .zip da planilha (lib/dre-exportar) e DESENHA as tabelas dela: nenhum número é calculado nem escolhido aqui, então o PDF, a planilha e a tela
   dizem a mesma coisa. "sem dado" sai escrito. Texto comprido quebra a linha e tabela comprida continua na outra folha, com o cabeçalho de novo: nada some. O valor que não cabe na
   coluna diminui a letra: nunca encosta no do lado (Codex #1769).
   As letras são as que todo leitor de PDF já tem: o que não existe nelas (emoji, outro alfabeto) vira "?" — nunca derruba o arquivo.

     montar({ empresa, mes: 'MM/AAAA', situacao, rodape, dre: { linhas }, impostos?: { linhas }, avisos: [texto] }) → Promise<Buffer>
       dre.linhas: [nome, confirmado, com o previsto, observação?] — nome com "= " na frente é linha de total; tudo vazio é um respiro
       impostos.linhas: as 11 colunas da aba Impostos
   ═══════════════════════════════════════════════════════════════════════════════ */
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const L = 595.28, A = 841.89, M = 40, CHAO = 52, UTIL = L - 2 * M;
const PRETO = rgb(0.1, 0.1, 0.12), CINZA = rgb(0.42, 0.44, 0.48), FUNDO = rgb(0.93, 0.945, 0.965), RISCO = rgb(0.82, 0.84, 0.87), VERMELHO = rgb(0.72, 0.11, 0.11);
const numero = (v) => (typeof v === 'number' ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(v == null ? '' : v));

async function montar(o) {
  const doc = await PDFDocument.create(), normal = await doc.embedFont(StandardFonts.Helvetica), forte = await doc.embedFont(StandardFonts.HelveticaBold), tem = new Set(normal.getCharacterSet());
  doc.setTitle('DRE ' + o.mes + ' - ' + o.empresa); doc.setLanguage('pt-BR');
  const limpo = (t) => Array.from(String(t == null ? '' : t).normalize('NFC').replace(/[\s\u00a0\u202f]+/g, ' ').replace(/\u2212/g, '-').replace(/\u2192/g, '->').replace(/\ufe0f/g, '').trim()).map((c) => (tem.has(c.codePointAt(0)) ? c : '?')).join('');
  /* quebra em linhas que cabem; palavra maior que a coluna é partida */
  const quebra = (t, f, tam, larg) => {
    const linhas = []; let l = '';
    for (let p of limpo(t).split(' ')) {
      if (l && f.widthOfTextAtSize(l + ' ' + p, tam) <= larg) { l += ' ' + p; continue; }
      if (l) { linhas.push(l); l = ''; }
      while (f.widthOfTextAtSize(p, tam) > larg) { let n = p.length - 1; while (n > 1 && f.widthOfTextAtSize(p.slice(0, n), tam) > larg) n--; linhas.push(p.slice(0, n)); p = p.slice(n); }
      l = p;
    }
    return l ? linhas.concat(l) : linhas;
  };
  let pg, y;
  const folha = () => { pg = doc.addPage([L, A]); y = A - M; };
  const poe = (t, x, yy, tam, f, cor) => pg.drawText(t, { x, y: yy, size: tam, font: f, color: cor || PRETO });
  const direita = (t, x, yy, tam, f, cor) => poe(t, x - f.widthOfTextAtSize(t, tam), yy, tam, f, cor);
  const titulo = (t, depois) => { if (y - 24 - depois < CHAO) folha(); else y -= 18; poe(limpo(t), M, y - 11, 11, forte); y -= 19; };

  /* colunas: [título, largura]; a 1ª é o nome (à esquerda), as outras são dinheiro (à direita). linha: { total?, celulas, obs? } */
  const tabela = (colunas, linhas, tam) => {
    const alto = tam + 3.4, fim = colunas.reduce((s, c) => { s.push((s.length ? s[s.length - 1] : M) + c[1]); return s; }, []);
    const cabeca = () => {
      const t = colunas.map((c) => quebra(c[0], forte, tam - 0.5, c[1] - 8)), n = Math.max(...t.map((x) => x.length)), h = n * alto + 5;
      pg.drawRectangle({ x: M, y: y - h, width: UTIL, height: h, color: FUNDO });
      t.forEach((ls, i) => ls.forEach((s, k) => { const yy = y - tam - 2 - k * alto; if (i) direita(s, fim[i] - 4, yy, tam - 0.5, forte, CINZA); else poe(s, M + 4, yy, tam - 0.5, forte, CINZA); }));
      y -= h;
    };
    cabeca();
    for (const l of linhas) {
      const f = l.total ? forte : normal, nome = quebra(l.celulas[0], f, tam, colunas[0][1] - 8), obs = quebra(l.obs, normal, tam - 1, UTIL - 16);
      if (!nome.length && !obs.length) { y -= 6; continue; }
      const h = nome.length * alto + obs.length * (alto - 1) + 4;
      if (y - h < CHAO) { folha(); cabeca(); }
      if (l.total) pg.drawRectangle({ x: M, y: y - h, width: UTIL, height: h, color: FUNDO });
      nome.forEach((s, k) => poe(s, M + 4, y - tam - 1 - k * alto, tam, f));
      l.celulas.slice(1).forEach((v, i) => { const s = limpo(numero(v)), cabe = Math.min(tam, tam * (colunas[i + 1][1] - 8) / (f.widthOfTextAtSize(s, tam) || 1)); direita(s, fim[i + 1] - 4, y - tam - 1, cabe, f, typeof v === 'number' ? (v < 0 && l.total ? VERMELHO : PRETO) : CINZA); });
      obs.forEach((s, k) => poe(s, M + 12, y - tam - 1 - nome.length * alto - k * (alto - 1) + 1, tam - 1, normal, CINZA));
      y -= h; pg.drawLine({ start: { x: M, y }, end: { x: L - M, y }, thickness: 0.4, color: RISCO });
    }
  };

  folha();
  for (const s of quebra(o.empresa, forte, 15, UTIL)) { poe(s, M, y - 14, 15, forte); y -= 19; }
  for (const s of quebra('DRE de ' + o.mes + ' · ' + o.situacao, normal, 9.5, UTIL)) { poe(s, M, y - 9, 9.5, normal, CINZA); y -= 13; }
  y -= 7;
  tabela([['Em reais', UTIL - 220], ['Confirmado', 105], ['Com o previsto', 115]], o.dre.linhas.map((l) => { const total = String(l[0]).startsWith('= '); return { total, celulas: [total ? l[0].slice(2) : l[0], l[1], l[2]], obs: l[3] }; }), 9);
  if (o.impostos) {
    titulo('Impostos', 60);
    /* o mês e "de onde vem" descem pra observação: a folha não tem largura pras 11 colunas */
    tabela([['Em reais', UTIL - 385], ['Imposto do mês', 55], ['Crédito', 55], ['Saldo de antes', 55], ['A recolher', 55], ['Pago', 55], ['Pago pelo Mercado Livre', 55], ['Falta pagar', 55]],
      o.impostos.linhas.map((l) => ({ celulas: [l[0], l[2], l[4], l[5], l[6], l[7], l[8], l[9]], obs: [l[3], l[10]].filter(Boolean).join(' · ') })), 8);
  }
  if (o.avisos.length) {
    titulo('Avisos', 14);
    for (const a of o.avisos) for (const [k, s] of quebra(a, normal, 8.5, UTIL - 14).entries()) { if (y - 12 < CHAO) folha(); if (!k) poe('•', M + 3, y - 9, 8.5, normal, CINZA); poe(s, M + 12, y - 9, 8.5, normal); y -= 12; }
  }
  const todas = doc.getPages();
  todas.forEach((p, i) => { pg = p; const n = 'folha ' + (i + 1) + ' de ' + todas.length; poe(quebra(o.rodape, normal, 7.5, UTIL - 80)[0] || '', M, 28, 7.5, normal, CINZA); direita(n, L - M, 28, 7.5, normal, CINZA); });
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}
module.exports = { montar };
