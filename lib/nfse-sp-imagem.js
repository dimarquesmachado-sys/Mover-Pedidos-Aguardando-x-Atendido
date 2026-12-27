'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/nfse-sp-imagem.js — A NOTA DE SERVIÇO DA PREFEITURA DE SÃO PAULO, QUE VEM COMO IMAGEM (27/12/2026)

   O dono, ao subir as notas da Magalu no Financeiro: "adicionei no financeiro mas deu erro de quem é, data etc, mta dificuldade". A nota de Serviços de Tecnologia
   (é a maior: R$ 910,14 em setembro) sai da prefeitura de São Paulo, e o PDF dela não tem uma letra sequer: é uma imagem só. Mas é sempre a MESMA imagem (1016×1406,
   preto no branco, sem borrão), com cada letra desenhada igual e no mesmo lugar. Então dá pra ler sem adivinhar: cada desenho é comparado, ponto por ponto, com o molde.

   Só o que interessa: os dois CNPJs, o período escrito na descrição e o valor. Desenho que não é de nenhum molde vira '?', e o que depende dele fica null: nunca se chuta.

     ler(pdf: Buffer) → Promise<{ prestador, tomador, tecnologia, de, ate, valor, marca } | null>
        prestador, tomador: os 8 primeiros números do CNPJ ('47960950', o que diz de que empresa é), ou null · tecnologia: a descrição começa com "SERVICO DE TECNOLOGIA" · de, ate: 'AAAA-MM-DD' ou null
        valor: em reais, ou null (não leu, ou a conta "serviço − desconto = total" não fecha) · marca: a mesma nota baixada duas vezes tem a mesma marca
   ═════════════════════════════════════════════════════════════════════ */
const crypto = require('crypto');
const LARGURA = 1016, ALTURA = 1406;
const LINHA_1 = 514, PASSO = 19, ALTO = 18, LINHAS = 24;   /* a descrição: uma linha a cada 19 pontos, da 1ª até o fim do quadro */
const PRESTADOR = 186, TOMADOR = 357;                       /* onde começa a linha do CNPJ de cada um */
/* os moldes: o desenho (a altura dele na linha, a largura e os pontos) → a letra. Tirados das notas de agosto e de setembro de 2026 da Girassol */
const DESCRICAO = Object.freeze({ '465818b13c': '0', cd4bfa6e1b: '1', '53e43f9c25': '2', '73a42fab52': '3', '69ef205280': '4', '7703888b1b': '5', '2983e10e4b': '6', fb13322f61: '7', '75b759d0d3': '8', '4197e9f2c5': '9',
  f3f887d49f: '.', f0bb609e6c: '/', '27280def56': 'a', '06466cbcf5': '$' });   /* ('$' é o "R$": as duas letras encostam, e são um desenho só) */
/* (o CNPJ é em negrito: a barra encosta no zero que vem depois dela, e os dois são um desenho só) */
const NEGRITO = Object.freeze({ '3578f31235': '0', cd8aa43f05: '1', '618fcdb4f8': '2', '93dd92fa2e': '3', '7f5a7e6fc1': '4', e04c250f1e: '5', '1005e52457': '6', '8fed428b18': '7', '109ffe828c': '8', '68cefefc8a': '9', '5eaac39050': '.',
  '841d77a72e': '/0' });
const TITULO_TECNOLOGIA = '0807ec1010';

const sha = (x) => crypto.createHash('sha1').update(x).digest('hex');
/* os desenhos de uma faixa, separados pelos vãos em branco → [{ x, chave }] */
function desenhos(tinta, y0, alto, x0, x1) {
  const saida = []; let ini = -1;
  const temTinta = (x) => { for (let y = y0; y < y0 + alto; y++) if (tinta(x, y)) return true; return false; };
  for (let x = x0; x <= x1; x++) {
    const t = x < x1 && temTinta(x); if (t && ini < 0) ini = x;
    if (t || ini < 0) continue;
    let p = ''; for (let y = y0; y < y0 + alto; y++) { for (let k = ini; k < x; k++) p += tinta(k, y) ? '1' : '0'; p += '/'; }
    saida.push({ x: ini, chave: sha(p).slice(0, 10) }); ini = -1;
  }
  return saida;
}
const escreve = (l, moldes) => l.map((d) => moldes[d.chave] || '?').join('');
const CNPJ = /(\d{2})\.(\d{3})\.(\d{3})\/0/;

async function imagemDe(pdf) {
  const { PDFDocument, PDFRawStream, PDFName, decodePDFRawStream } = require('pdf-lib');
  const doc = await PDFDocument.load(pdf, { updateMetadata: false, throwOnInvalidObject: false }); if (doc.getPageCount() !== 1) return null;
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream)) continue;
    const e = (k) => String(o.dict.get(PDFName.of(k)) || '');
    if (e('Subtype') !== '/Image' || e('Width') !== String(LARGURA) || e('Height') !== String(ALTURA) || e('ColorSpace') !== '/DeviceRGB' || e('BitsPerComponent') !== '8' || e('Filter') !== '/FlateDecode' || e('DecodeParms')) continue;
    const b = decodePDFRawStream(o).decode(); return b.length >= LARGURA * ALTURA * 3 ? b : null;
  }
  return null;
}
async function ler(pdf) {
  const b = await imagemDe(pdf); if (!b) return null;
  const tinta = (x, y) => b[(y * LARGURA + x) * 3] < 128;
  const raiz = (y) => (CNPJ.exec(escreve(desenhos(tinta, y, 12, 110, 345), NEGRITO)) || []).slice(1).join('') || null;
  const linhas = []; for (let i = 0; i < LINHAS; i++) linhas.push(desenhos(tinta, LINHA_1 + PASSO * i, ALTO, 12, 1003));
  const textos = linhas.map((l) => escreve(l, DESCRICAO)), dia = (d) => d.slice(6) + '-' + d.slice(3, 5) + '-' + d.slice(0, 2);
  const p = /(\d\d\/\d\d\/\d{4})a(\d\d\/\d\d\/\d{4})/.exec(textos.join(''));
  /* toda linha com "R$" tem que dar o valor INTEIRO, do cifrão ao fim: um número com um desenho que não se leu no meio não vira o pedaço que sobrou (Codex #2154). E a última linha
     escrita é a do total: sem ela, o que se leu é outra coisa */
  const escritas = textos.filter(Boolean), comValor = escritas.filter((t) => t.includes('$')).map((t) => /\$(\d+)\.(\d\d)$/.exec(t)), valores = comValor.every(Boolean) && /\$/.test(escritas[escritas.length - 1] || '') ? comValor.map((m) => +m[1] * 100 + +m[2]) : [];
  /* serviço, desconto e total, nesta ordem; sem desconto são dois iguais, ou um só */
  const n = valores.length, fecha = n === 1 || (n === 2 && valores[0] === valores[1]) || (n === 3 && valores[0] - valores[1] === valores[2]);
  return { prestador: raiz(PRESTADOR), tomador: raiz(TOMADOR), tecnologia: sha(linhas[0].filter((d) => d.x < 240).map((d) => d.chave).join()).slice(0, 10) === TITULO_TECNOLOGIA,
    de: p ? dia(p[1]) : null, ate: p ? dia(p[2]) : null, valor: fecha ? valores[n - 1] / 100 : null, marca: sha(b) };
}
module.exports = { ler, _desenhos: desenhos, _imagemDe: imagemDe };
