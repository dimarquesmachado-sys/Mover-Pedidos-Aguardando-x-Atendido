'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/pdf-texto-inteiro.js — O TEXTO TODO DE UM PDF, OU O MOTIVO (27/12/2026)

   Pra saber de quem é e de que mês é um arquivo, um pedaço do texto basta (lib/financas-arquivo › textoDoPdf). Pra SOMAR um extrato, não: a página que ninguém leu some da conta
   calada, e o que sobrou até fecha (Codex #2174). Aqui a página é seguida comando por comando, como o PDF manda, e tudo o que ela escreve tem que ter sido entendido. O que não se
   entende para a leitura, com o motivo em palavras de gente.

   Letras aceitas: a comum (WinAnsiEncoding) e a própria com a tabela dela (Type0, Identity-H, ToUnicode). São as que os extratos do Banco do Brasil e do Magalu Pay usam. Qualquer
   outra poderia sair trocada: é recusada.

     textoInteiro(buf) → Promise<texto>     lança Error com `porque` (pra tela) quando não dá pra ler tudo; outro erro = o arquivo não abriu
   ═════════════════════════════════════════════════════════════════════ */
const MAX_PAGINAS = 300, falta = (porque) => Object.assign(new Error(porque), { porque }), DE = Symbol('começo de lista');
const ESCRITAS = new Set(['Tj', 'TJ', "'", '"']);

/* o desenho da página → { op, args } de cada comando que mexe com texto. args: { txt: bytes } (texto, em latin1), número, '/Nome' ou lista. O que está dentro de texto, comentário ou imagem não é comando */
function* comandos(s) {
  const separa = /[\s()<>[\]{}/%]/; let i = 0, args = [];
  while (i < s.length) {
    const c = s[i];
    if (c === '(') { const de = ++i; let fundo = 1; for (; i < s.length; i++) { if (s[i] === '\\') i++; else if (s[i] === '(') fundo++; else if (s[i] === ')' && !--fundo) break; } if (i >= s.length) throw falta('tem uma página com defeito'); args.push({ txt: semBarra(s.slice(de, i)) }); i++; }
    else if (c === '<' && s[i + 1] === '<') i += 2;
    else if (c === '<') { const f = s.indexOf('>', i); if (f < 0) throw falta('tem uma página com defeito'); const h = s.slice(i + 1, f).replace(/\s/g, ''); args.push({ txt: Buffer.from(h.length % 2 ? h + '0' : h, 'hex').toString('latin1') }); i = f + 1; }
    else if (c === '%') { while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++; }
    else if (c === '[') { args.push(DE); i++; }
    else if (c === ']') { const k = args.lastIndexOf(DE); if (k >= 0) args.push(args.splice(k).slice(1)); i++; }
    else if (c !== '/' && separa.test(c)) i++;
    else {
      let f = i + 1; while (f < s.length && !separa.test(s[f])) f++; const x = s.slice(i, f); i = f;
      if (c === '/') args.push(x); else if (/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(x)) args.push(Number(x));
      else { if (x === 'ID') { const fim = s.slice(i).search(/\sEI(?=\s|$)/); if (fim < 0) throw falta('tem uma página com defeito'); i += fim + 3; } else if (ESCRITAS.has(x) || x === 'Tf' || x === 'q' || x === 'Q' || x === 'gs') yield { op: x, args }; args = []; }
    }
  }
}
const CONTROLE = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
const semBarra = (t) => t.replace(/\\([0-7]{1,3}|\r\n|[\s\S])/g, (_, x) => (/^[0-7]/.test(x) ? String.fromCharCode(parseInt(x, 8) & 255) : /^[\r\n]/.test(x) ? '' : CONTROLE[x] || x));

async function textoInteiro(b) {
  const { PDFRawStream, PDFName, decodePDFRawStream } = require('pdf-lib'), { tabelaDaLetra } = require('./financas-arquivo'), N = (x) => PDFName.of(x);
  const doc = await require('./pdf-cifrado').carregar(b, { updateMetadata: false, throwOnInvalidObject: true }), paginas = doc.getPages(), abrir = (st) => Buffer.from(decodePDFRawStream(st).decode()).toString('latin1');
  if (paginas.length > MAX_PAGINAS) throw falta('tem mais de ' + MAX_PAGINAS + ' páginas: baixe um mês por vez');
  /* a letra → (bytes) → texto, ou null quando não dá pra confiar nela */
  const lidas = new Map(), letraDe = (ref) => {
    if (lidas.has(ref)) return lidas.get(ref); const f = doc.context.lookup(ref), u = f.lookup(N('ToUnicode')), tab = u instanceof PDFRawStream ? tabelaDaLetra(abrir(u)) : null, cod = String(f.lookup(N('Encoding'))), tipo = String(f.get(N('Subtype'))); let r = null;
    if (tipo === '/Type0') { if (cod === '/Identity-H' && tab) r = (t) => { let s = ''; for (let i = 0; i < t.length; i += 2) { const x = tab.get(t.charCodeAt(i) * 256 + t.charCodeAt(i + 1)); if (x === undefined) return null; s += x; } return s; }; }
    else if (tipo !== '/Type3' && cod === '/WinAnsiEncoding') r = (t) => (tab ? [...t].map((x) => { const y = tab.get(x.charCodeAt(0)); return y === undefined ? x : y; }).join('') : t);
    lidas.set(ref, r); return r;
  };
  /* o desenho guardado (Form) da página, e os de dentro dele: a leitura não entra neles, então não podem ter letra. O logotipo do banco é um, sem letra nenhuma */
  const comLetra = (rec, vistos) => { const x = rec && rec.lookup(N('XObject')); return !!x && x.entries().some(([, ref]) => { const f = doc.context.lookup(ref); if (vistos.has(f) || !(f instanceof PDFRawStream) || String(f.dict.get(N('Subtype'))) !== '/Form') return false; vistos.add(f); return [...comandos(abrir(f))].some((x2) => ESCRITAS.has(x2.op)) || comLetra(f.dict.lookup(N('Resources')), vistos); }); };
  let tudo = '';
  for (const [i, p] of paginas.entries()) {
    const nao = (como) => falta('a página ' + (i + 1) + ' ' + como), c = p.node.Contents(), rec = p.node.Resources(), fontes = rec && rec.lookup(N('Font')), por = new Map(fontes ? fontes.entries().map(([k, f]) => [String(k), f]) : []);
    /* a página pode vir em pedaços: valem emendados, com a letra que ficou do pedaço anterior */
    const desenho = !c ? '' : (c instanceof PDFRawStream ? [c] : c.asArray().map((r) => doc.context.lookup(r))).map(abrir).join('\n'); let t = '', letra = null; const pilha = [];
    for (const { op, args } of comandos(desenho)) {
      if (op === 'Tf') { const nome = args[args.length - 2]; letra = por.has(nome) ? letraDe(por.get(nome)) : null; continue; }
      if (op === 'q') { pilha.push(letra); continue; }
      if (op === 'Q') { if (pilha.length) letra = pilha.pop(); continue; }
      const a = args[args.length - 1];
      if (op === 'gs') { const g = rec && rec.lookup(N('ExtGState')), e = g && typeof a === 'string' && g.lookup(N(a.slice(1))); if (e && e.get(N('Font'))) letra = null; continue; }   /* (a letra também pode ser trocada por aqui: não se segue, então não se confia) */
      const partes = op === 'TJ' ? a : [a]; if (!Array.isArray(partes)) throw falta('tem uma página com defeito');
      for (const x of partes) {
        /* o número no meio da lista é o recuo entre as letras: passou de 200, é o espaço entre as palavras */
        if (typeof x === 'number') { if (x < -200) t += ' '; continue; }
        if (!x || typeof x.txt !== 'string') throw falta('tem uma página com defeito'); if (!x.txt) continue;
        const s = letra && letra(x.txt); if (typeof s !== 'string') throw nao('tem uma letra que não dá pra ler'); t += s;
      }
      t += ' ';
    }
    if (!t.trim()) throw nao('não tem texto que dê pra ler (é imagem?)');
    if (comLetra(rec, new Set())) throw nao('tem texto dentro de um desenho, que não dá pra ler');
    tudo += t;
  }
  return tudo.replace(/\s+/g, ' ');
}
module.exports = { textoInteiro, comandos, semBarra, MAX_PAGINAS };
