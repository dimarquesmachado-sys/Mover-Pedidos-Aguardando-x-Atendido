'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   lib/financas-foto.js — O QUE A LEITURA DE UMA FOTO PODE DIZER (29/12/2026)

   O dono, sobre as fotos do aviso de férias: "Pq o sistema nao lê foto? Faz conseguir ler ué." Quem lê a foto é o NAVEGADOR de quem está com a tela aberta (public/comum/leitor-de-foto):
   ela não sai pra nenhum serviço de fora e o servidor não gasta memória. Aqui chega só o texto, e a leitura de foto ERRA letra: um 8 vira 6. Por isso, antes de classificar, sai do texto
   o que não se confirma:
     · a linha digitável cujos dígitos conferidores não batem (dela saem o vencimento e o dono da conta);
     · a data que não existe, ou de um ano longe de hoje.
   Número errado é pior que número ausente: sem isso, o mês fica por dizer. O texto NÃO é guardado (tem nome, CPF e salário).

     limpar(texto, hoje 'AAAA-MM') → o texto, sem o que não se confirma
     legivel(texto, certeza) → a leitura presta? (a foto escura ou de longe devolve letra solta)
     nomeDeCelular(nome) → o nome foi dado pelo celular ("WhatsApp Image 2026-09-25 at…")? A data dele é a da foto, e não a do papel
   ───────────────────────────────────────────────────────────────────────────── */
const mod10 = (d) => { let s = 0, p = 2; for (let i = d.length - 1; i >= 0; i--) { const x = +d[i] * p; s += x > 9 ? x - 9 : x; p = 3 - p; } return (10 - (s % 10)) % 10; };
const soma11 = (d) => { let s = 0, p = 2; for (let i = d.length - 1; i >= 0; i--) { s += +d[i] * p; p = p === 9 ? 2 : p + 1; } return s % 11; };
/* boleto (47): um conferidor por campo, e um do código inteiro, que é o que cobre o vencimento e o valor */
function boletoConfere(d) {
  if (!/^\d{47}$/.test(d)) return false; const [a, b, c] = [d.slice(0, 9), d.slice(10, 20), d.slice(21, 31)];
  if (mod10(a) !== +d[9] || mod10(b) !== +d[20] || mod10(c) !== +d[31]) return false;
  const k = 11 - soma11(d.slice(0, 4) + d.slice(33) + a.slice(4) + b + c); return (k === 0 || k > 9 ? 1 : k) === +d[32];
}
/* guia e conta de consumo (48): quatro blocos, cada um com o seu; o 3º número diz a conta usada */
function contaConfere(d) {
  if (!/^8\d{47}$/.test(d)) return false; const dez = '67'.includes(d[2]); if (!dez && !'89'.includes(d[2])) return false;
  return d.match(/\d{12}/g).every((x) => { const b = x.slice(0, 11), r = soma11(b); return (dez ? mod10(b) : r < 2 ? 0 : 11 - r) === +x[11]; });
}
/* os moldes da linha digitável são os MESMOS que a classificação usa: o que ela aceitaria, aqui é conferido antes, venha como vier (quebrado em duas linhas, com tabulação — Codex #2463) */
function limpar(texto, hoje) {
  const ano = +String(hoje).slice(0, 4), { LINHAS } = require('./financas-arquivo'); let t = String(texto || '').slice(0, 40000).replace(/\s+/g, ' ');
  for (const molde of LINHAS) for (let antes = null; antes !== t;) { antes = t; t = t.replace(new RegExp(molde.source, 'g'), (x) => { const d = x.replace(/\D/g, ''); return boletoConfere(d) || contaConfere(d) ? x : ' … '; }); }
  /* o ano longe de hoje, esteja numa data, num "08/2062" ou num "agosto de 2062"; e o dia que não existe, escrito dos dois jeitos */
  const existe = (a, m, d) => { const x = new Date(Date.UTC(+a, +m - 1, +d)); return x.getUTCDate() === +d && x.getUTCMonth() === +m - 1; };
  return t.replace(/(?<!\d)20\d\d(?!\d)/g, (a) => (+a >= ano - 6 && +a <= ano + 1 ? a : '…'))
    .replace(/(?<!\d)(\d\d)[\/.-](\d\d)[\/.-](20\d\d)(?!\d)/g, (x, d, m, a) => (existe(a, m, d) ? x : '…'))
    .replace(/(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)/g, (x, a, m, d) => (existe(a, m, d) ? x : '…'))
    .trim();
}
const CERTEZA = 60, legivel = (texto, certeza) => Number.isFinite(certeza) && certeza >= CERTEZA && (String(texto).match(/[a-zà-ú]{3,}/gi) || []).length >= 8;
const nomeDeCelular = (nome) => /^\s*(whatsapp (image|imagem)|imagem do whatsapp|signal-|telegram|img[-_ ]?\d|image\d*\.|imagem\d*\.|pxl_|dsc|screenshot|captura de tela|photo[-_ ]?\d|foto[-_ ]?\d|\d{8}[-_]\d{6})/i.test(String(nome || ''));
module.exports = { limpar, legivel, nomeDeCelular, boletoConfere, contaConfere };
