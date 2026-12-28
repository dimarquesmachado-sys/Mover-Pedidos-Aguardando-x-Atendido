'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-btg.js — A CONTA INVESTIMENTO DO BTG, LIDA POR DENTRO (28/12/2026 — F2 de docs/NORTE-FINANCAS.md)

   O dono: "É mais quase sempre conta investimento o BTG", e mandou três meses. O arquivo é a impressão das telas do site e, no fim, o extrato da conta. Dele saem duas coisas:

   · O MOVIMENTO, em dois desenhos: o PDF do banco ("Movimentação - Conta Investimento", do primeiro pro último, com o saldo depois de cada linha e SEM dizer se entrou ou saiu: quem diz é a
     diferença do saldo, que tem que ser o valor da linha, no centavo) e a tela "Conta e extrato" (do último pro primeiro, com Débito e Crédito).
   · O MÊS DO PATRIMÔNIO, do quadrinho que aparece com o mouse em cima do mês, na aba Evolução Patrimonial: quanto tinha, o rendimento, o que foi posto ou tirado, o imposto e quanto ficou.
     Só vale se a conta fecha. É o único lugar com o rendimento em reais: na conta ele não passa, fica dentro dos fundos.

   As telas vêm com cada letra separada ("R e n d i m e n t o s"), e sem o espaço entre as palavras: lê-se sem espaço nenhum.

     ehBtg(texto) → true/false
     ler(texto, { provar }) → { conta: 'btg', numero, de, ate, inicial, final, linhas, fecha, porque, patrimonio }     (`provar` e o formato: lib/financas-movimento)
     patrimonioDe(texto) → { mes, inicial, rendimento, aportes, imposto, final } | null     em centavos; rendimento, aportes e imposto com sinal
     aplicado(linha) → true/false     a compra e o resgate de cota: o dinheiro mudou de lugar, continua da empresa
   ═════════════════════════════════════════════════════════════════════ */
const CENT = '\\d{1,3}(?:\\.\\d{3})*,\\d{2}', SINAL = '([-−–]?)', cents = (s, v) => Number(v.replace(/\D/g, '')) * (s ? -1 : 1);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const br = (d) => d.split('/').reverse().join('-'), junto = (t) => String(t).normalize('NFC').replace(/ﬁ/g, 'fi').replace(/\s+/g, ''), fimDoMes = (m) => m + '-' + String(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate()).padStart(2, '0');

const doBanco = (t) => /movimenta[çc][ãa]o ?- ?conta investimento/i.test(t), daTela = (j) => /Resumodoper[ií]odo/i.test(j) && /Lan[çc]amentoDescri[çc][ãa]oMovimenta[çc][ãa]oSaldo/i.test(j);
function ehBtg(texto) { const t = String(texto || ''), j = junto(t); return /btgpactual/i.test(j) && (doBanco(t) || daTela(j) || patrimonioDe(t) !== null); }

function patrimonioDe(texto) {
  const D = '(\\d\\d/\\d\\d/\\d{4})', V = SINAL + 'R\\$(' + CENT + ')', achou = new Map();
  for (const m of junto(texto).matchAll(new RegExp('Patrim[ôo]nioem' + D + V + 'Rendimentos' + V + 'Aportes/Retiradas' + V + 'Impostos' + V + 'Patrim[ôo]nioem' + D + V, 'gi'))) {
    const de = br(m[1]), ate = br(m[10]), mes = de.slice(0, 7), p = { mes, inicial: cents(m[2], m[3]), rendimento: cents(m[4], m[5]), aportes: cents(m[6], m[7]), imposto: cents(m[8], m[9]), final: cents(m[11], m[12]) };
    if (de !== mes + '-01' || ate !== fimDoMes(mes) || p.inicial + p.rendimento + p.aportes + p.imposto !== p.final) return null;
    achou.set(JSON.stringify(p), p);
  }
  return achou.size === 1 ? [...achou.values()][0] : null;   /* (dois meses no mesmo arquivo: não se sabe de qual ele é) */
}

/* o nome do lançamento, igual nos dois desenhos: um corta a descrição, o outro perde os espaços. A taxa da gestora fica sem o nome dela, pra ser a mesma nos dois */
const NOMES = [[/^\d*\s*-?\s*aquisi[çc][ãa]o\s*de\s*cotas\s*no\s*fundo\s*-?\s*/i, 'Aplicação em cotas'], [/^resgate\s*de\s*cotas\s*no\s*fundo\s*-?\s*/i, 'Resgate de cotas'], [/^taxa\s*de\s*carteira.*$/i, 'Taxa da carteira'], [/^cashback.*$/i, 'Cashback'], [/^ted\s*recebida\s*-?\s*/i, 'TED recebida'], [/^ted\s*enviada\s*-?\s*/i, 'TED enviada'], [/^dep[óo]sito\s*em\s*c\/c\s*via\s*reserva\s*-?\s*/i, 'TED recebida']];
function nomeia(d) { const s = d.replace(/\s*-?\s*$/, '').trim(), n = NOMES.find(([r]) => r.test(s)); return n ? { historico: n[1], detalhe: s.replace(n[0], '').trim() } : { historico: s || 'sem descrição', detalhe: '' }; }
const aplicado = (x) => /^(aplica[çc]|aquisi[çc]|resgate|compra|venda)/i.test(x.historico);
/* `doc`: o saldo depois do lançamento. O banco não dá número a ele, e a descrição muda de um desenho pro outro: é o que faz o mesmo lançamento, em dois arquivos, ser um só */
const item = (dia, d, valor, saldo) => Object.assign({ dia, doc: 'saldo ' + saldo, valor, saldo }, nomeia(d));
const semProva = (r, porque) => (r.fecha ? Object.assign(r, { fecha: false, porque }) : r);

function doPdf(t, { provar }) {
  const p = /per[ií]odo de (\d\d\/\d\d\/\d{4}) a (\d\d\/\d\d\/\d{4})/i.exec(t), n = /conta investimento: (\d{4,})/i.exec(t); if (!p || !n) return null;
  const base = { conta: 'btg', numero: n[1].replace(/^0+(?=\d)/, ''), de: br(p[1]), ate: br(p[2]) }, corpo = t.slice(t.search(/movimenta[çc][ãa]o ?- ?conta investimento/i));
  const ini = new RegExp('saldo inicial (-?)(' + CENT + ')', 'i').exec(corpo), fim = new RegExp('total de cr[ée]ditos (' + CENT + ') (' + CENT + ') total de d[ée]bitos (-?)(' + CENT + ') saldo final', 'i').exec(corpo);
  if (!ini || !fim) return Object.assign(provar(base, [], null, null), { porque: 'não achei o saldo do começo ou o do fim' });
  const inicial = cents(ini[1], ini[2]), meio = corpo.slice(ini.index + ini[0].length, fim.index).replace(/( \d\d\/\d\d\/\d{4}){0,2} ?$/, ''), itens = []; let s = inicial, resto = 0, sobrou = null;
  for (const m of meio.matchAll(new RegExp(' ?(\\d\\d/\\d\\d/\\d{4}) (.+?) (-?)(' + CENT + ') (' + CENT + ')(?= |$)', 'g'))) {
    const dia = br(m[1]), saldo = cents(m[3], m[4]), v = cents('', m[5]); if (m.index !== resto || /\d\d\/\d\d\/\d{4}|\d,\d\d(?!\d)/.test(m[2])) sobrou = sobrou || dia; resto = m.index + m[0].length;
    /* entrou ou saiu: quem diz é o saldo. A prova (saldo de antes + valor = saldo de depois) é a do `provar` */
    itens.push(item(dia, m[2], saldo < s ? -v : v, saldo)); s = saldo;
  }
  if (meio.slice(resto).trim()) sobrou = sobrou || base.ate;
  const r = provar(base, itens, inicial, cents(fim[3], fim[4])), soma = (k) => r.linhas.reduce((a, x) => a + (x.valor * k > 0 ? Math.abs(x.valor) : 0), 0), dito = [cents('', fim[1]), cents('', fim[2])];
  if (sobrou) return semProva(r, 'não entendi um lançamento de ' + sobrou.split('-').reverse().join('/'));
  return dito[0] === soma(-1) && dito[1] === soma(1) ? r : semProva(r, 'o total de entradas ou o de saídas não bate com os lançamentos');
}
function daPagina(j, patrimonio, { provar }) {
  /* a tela não escreve o ano nem o período: é o mês do quadro do patrimônio, que vem no mesmo arquivo */
  const conta = new Map(); for (const m of j.matchAll(/(?<![\d.,/])(0\d{7,9})(?![\d.,/])/g)) conta.set(m[1], (conta.get(m[1]) || 0) + 1); const n = [...conta].sort((a, b) => b[1] - a[1]), numero = n.length && n[0][1] > 1 && (!n[1] || n[1][1] < n[0][1]) ? n[0][0].replace(/^0+/, '') : null;
  const mes = patrimonio && patrimonio.mes, base = { conta: 'btg', numero, de: mes ? mes + '-01' : null, ate: mes ? fimDoMes(mes) : null }, vazio = (porque) => Object.assign({}, base, { inicial: null, final: null, linhas: [], fecha: false, porque });
  if (!numero) return vazio('não achei o número da conta'); if (!mes) return vazio('esta tela não diz de que mês é: imprima junto a aba Evolução Patrimonial, com o mouse em cima do mês, ou baixe o extrato em PDF');
  const V = SINAL + 'R\\$(' + CENT + ')', topo = new RegExp('Saldoinicial' + V + 'Saldofinal' + V).exec(j); if (!topo) return vazio('não achei o saldo do começo ou o do fim');
  let t = j.slice(j.search(/Lan[çc]amentoDescri[çc][ãa]oMovimenta[çc][ãa]oSaldo/i)).replace(/^Lan[çc]amentoDescri[çc][ãa]oMovimenta[çc][ãa]oSaldo/i, ''), dia = null; const itens = [];
  for (;;) {
    const d = /^(\d\d)\/(\p{L}+?)(?=D[ée]bito|Cr[ée]dito)/u.exec(t); if (d) { const k = MESES.indexOf(d[2].toLowerCase()); if (k + 1 !== +mes.slice(5)) return vazio('tem lançamento de outro mês: filtre só o mês do quadro do patrimônio'); dia = mes + '-' + d[1]; t = t.slice(d[0].length); }
    const m = dia && new RegExp('^(D[ée]bito|Cr[ée]dito)(.*?)' + V + V).exec(t); if (!m) break;
    itens.unshift(item(dia, m[2], cents(/^D/.test(m[1]), m[4]), cents(m[5], m[6]))); t = t.slice(m[0].length);
  }
  /* depois do último lançamento só pode vir o menu e o rodapé da página: um que não se entendeu, e que se anule com outro, não mexe no saldo e sumiria calado (Codex #2334) */
  const resto = t.split(/Todososdireitos/i)[0], r = provar(base, itens, cents(topo[1], topo[2]), cents(topo[3], topo[4]));
  return /^[^\p{L}\p{N}]*(Contaeextrato|©|$)/u.test(resto) && !/R\$|D[ée]bito|Cr[ée]dito/.test(resto) ? r : semProva(r, 'não entendi um lançamento' + (dia ? ', depois do dia ' + dia.split('-').reverse().join('/') : ''));
}
function ler(texto, o) {
  const t = String(texto).replace(/\s+/g, ' '), j = junto(t), patrimonio = patrimonioDe(t), r = doBanco(t) ? doPdf(t, o) : daTela(j) ? daPagina(j, patrimonio, o) : null;
  if (!r) return patrimonio ? { conta: 'btg', numero: null, de: patrimonio.mes + '-01', ate: fimDoMes(patrimonio.mes), inicial: null, final: null, linhas: [], fecha: false, porque: 'veio o patrimônio, mas não o extrato da conta investimento' } : null;
  if (patrimonio && r.de && patrimonio.mes >= r.de.slice(0, 7) && patrimonio.mes <= r.ate.slice(0, 7)) r.patrimonio = patrimonio;
  return r;
}
module.exports = { ehBtg, ler, patrimonioDe, aplicado };
