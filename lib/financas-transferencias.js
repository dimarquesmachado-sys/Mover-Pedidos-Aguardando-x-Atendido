'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-transferencias.js — O DINHEIRO QUE FOI DE UMA CONTA SUA PRA OUTRA (27/12/2026 — F4 de docs/NORTE-FINANCAS.md)

   O dono: "pra verificar … se realmente tão pagando o q dizem pagar … hj a gente fica só na confiança de q o dinheiro de uma venda cai mesmo pra gente". O marketplace paga na carteira
   (Mercado Pago, Magalu Pay), e de lá o dinheiro vai por Pix pro banco. Somar os extratos conta esse dinheiro duas vezes; e se um Pix saiu e não caiu, ninguém vê. Aqui a saída de uma
   conta é casada com a entrada na outra, uma a uma: mesmo valor, no mesmo dia (medido: nos 64 casos reais, todos). O banco lança no dia útil seguinte o Pix do fim de semana, mas escreve
   o dia verdadeiro na descrição ("29/11 19:31"): é ele que vale. Um dia de folga, pro Pix da meia-noite.

   Cada lançamento que é de uma conta própria pra outra ganha `t`:
     { que: 'entre', conta, dia }        casou: a outra ponta
     { que: 'voltou', dia }              o Pix que saiu e foi devolvido, ou que caiu e foi mandado de volta, na mesma conta (as duas linhas)
     { que: 'aplicacao' }                virou cota de fundo no BTG, ou voltou dela: continua seu
     { que: 'reserva' }                  guardado no Cofrinho do Mercado Pago, ou tirado de lá: continua seu
     { que: 'espera', contas: [], meses: [] }   não tem par, e falta o extrato de outra conta naquele dia (ou nos dias em que o banco ainda podia lançar): não se sabe
     { que: 'sozinho' }                  não tem par em nenhuma conta com extrato daquele dia: é pra olhar
   O que não tem `t` é dinheiro de fora: entrou ou saiu de verdade.
   (30/12) O extrato do Mercado Pago que vem pela API não diz pra quem foi o Pix (`sem_dono`, lib/financas-mp-api). Ele só casa com quem diz: o depósito, noutra conta, de valor igual e que tem o
   nome da empresa. Os que dizem dos dois lados casam primeiro. Sem par, e com todos os extratos ali, foi pra fora (fica sem `t`); faltando extrato, `espera`.

     casar(contas, eu) → contas          `contas` como lib/financas-movimento › juntar devolve; eu: { raiz: os 8 primeiros do CNPJ | null, nomes: [] }. Marca as linhas ali mesmo
     todas(contas) → [{ mes, entrou, saiu, faltam: ['mercado-pago'], linhas }]     o caixa de todas as contas juntas, só com o que é de fora
     faltaEm(conta, { x: { valor }, dia }) → 'AAAA-MM' | null     o mês do extrato que falta pra dizer que o que saiu naquele dia não caiu nesta conta
     porOlhar(contas, ano?) → { casadas: quantas chegaram, sozinhos: [{ conta, dia, valor }], esperam: [{ conta, mes, quantos, valor }] }
   ═════════════════════════════════════════════════════════════════════ */
const { aplicado } = require('./financas-btg');
const liso = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/* 11.222.333/0001-44 e 111.222.333-44 viram só os números: o extrato escreve dos dois jeitos (Codex #2191) */
const semPonto = (t) => String(t == null ? '' : t).replace(/(\d{2,3})\.(\d{3})\.(\d{3})(?:\/(\d{4}))?-(\d{2})(?!\d)/g, (_, a, b, c, d, e) => a + b + c + (d || '') + e);
const diasEntre = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5, linhasDe = (c) => c.meses.flatMap((m) => m.linhas);
/* o dia verdadeiro: o banco escreve "29/11 19:31" na frente de quem mandou. Em janeiro, um "31/12" é do ano anterior */
function diaReal(x) { const m = /^(\d\d)\/(\d\d) \d\d:\d\d(?: |$)/.exec(x.detalhe); if (!m) return x.dia; const d = (x.dia.slice(0, 4) - (m[2] > x.dia.slice(5, 7) ? 1 : 0)) + '-' + m[2] + '-' + m[1]; return diasEntre(d, x.dia) <= 10 ? d : x.dia; }

/* a conta tem extrato daquele dia? O mês com buraco não garante nada */
const cobre = (c, dia) => c.meses.some((m) => m.mes === dia.slice(0, 7) && !m.avisos.some((a) => /^(falta o extrato|os extratos deste mês)/.test(a)) && (!m.de || m.de <= dia) && (!m.ate || dia <= m.ate));

/* o banco lança o Pix do fim de semana, ou do feriado, dias depois: a saída só é "sozinha" se o extrato de lá alcança esses dias */
const ESPERA_BANCO = 5, somaDias = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const faltaEm = (c, p) => { for (let k = 0; k <= (p.x.valor < 0 ? ESPERA_BANCO : 0); k++) { const d = somaDias(p.dia, k); if (!cobre(c, d)) return d.slice(0, 7); } return null; };
function casar(contas, eu) {
  const raiz = eu && eu.raiz ? new RegExp('(^|[^0-9])0{0,3}' + eu.raiz) : null, nomes = ((eu && eu.nomes) || []).map(liso).filter((n) => n.length >= 5);
  /* quem diz que é transferência é o TIPO do lançamento, e não a descrição: "Liberação de dinheiro, Venda com Pix" é venda, e "Tar DOC/TED" é tarifa (Codex #2191) */
  const manda = (x) => /^(pix|ted|doc|transf|devolu[çc][ãa]o de pix)/i.test(x.historico);
  /* a entrada diz quem mandou, e a saída, quem recebeu. Trazendo CPF ou CNPJ, com ou sem pontuação, é ele que decide: um cliente pode ter o nome parecido */
  const minha = (x) => { const d = semPonto(x.detalhe); return raiz && (/\d{11}/.test(d) || raiz.test(d)) ? raiz.test(d) : nomes.some((n) => (' ' + liso(d) + ' ').includes(' ' + n + ' ')); };
  /* só entra aqui o que diz que é da empresa: as DUAS pontas têm que dizer. O de um cliente com o mesmo valor, no mesmo dia, não casa com nada */
  const pontas = [];
  for (const c of contas) for (const x of linhasDe(c)) {
    delete x.t;
    if (/^dinheiro (reservado|retirado)$/i.test(x.historico)) { x.t = { que: 'reserva' }; continue; }
    if (c.conta === 'btg' && aplicado(x)) { x.t = { que: 'aplicacao' }; continue; }
    /* a conta investimento só recebe da própria empresa, e só devolve pra ela: ali não é preciso o nome dizer (o banco escreve um nome antigo). A outra ponta, no banco, diz */
    if (x.valor && manda(x) && (c.conta === 'btg' || x.sem_dono || minha(x))) pontas.push({ c, x, talvez: !!x.sem_dono, dia: diaReal(x), devolve: /devolu[çc][ãa]o|devolvid[oa]/i.test(x.historico + ' ' + x.detalhe) });
  }
  const livres = new Map(), chave = (p) => Math.abs(p.x.valor); for (const p of pontas) { if (!livres.has(chave(p))) livres.set(chave(p), []); livres.get(chave(p)).push(p); }
  const junta = (serve, marca) => { for (const l of livres.values()) for (const s of l) if (s.x.valor < 0 && !s.x.t) { const e = l.find((p) => p.x.valor > 0 && !p.x.t && serve(s, p)); if (e) marca(s, e); } };
  /* a outra ponta: noutra conta. Devolução só casa com devolução (o Pix que o banco mandou de volta sai de lá e entra na carteira) */
  const entre = (folga, talvez) => junta((s, e) => e.c !== s.c && (s.talvez || e.talvez) === talvez && e.devolve === s.devolve && diasEntre(s.dia, e.dia) === folga, (s, e) => { s.x.t = { que: 'entre', conta: e.c.conta, dia: e.dia }; e.x.t = { que: 'entre', conta: s.c.conta, dia: s.dia }; });
  /* o Pix devolvido, na mesma conta: a devolução vem depois do que ela desfaz, seja saída que voltou, seja entrada que foi mandada de volta */
  const voltou = (folga, talvez) => junta((s, e) => e.c === s.c && (s.talvez || e.talvez) === talvez && e.devolve !== s.devolve && diasEntre(s.dia, e.dia) === folga && (e.devolve ? e.dia >= s.dia : s.dia >= e.dia), (s, e) => { s.x.t = { que: 'voltou', dia: e.dia }; e.x.t = { que: 'voltou', dia: s.dia }; });
  /* do mais certo pro menos: a outra conta no mesmo dia; o que voltou, do mesmo dia pra trás; e o Pix da virada do dia. Assim a devolução de hoje não desfaz a saída de anteontem, que caiu no banco (Codex #2191) */
  /* e tudo isso primeiro com quem diz o nome: a saída sem nome só fica com o que sobrou (Codex #2537) */
  for (const talvez of [false, true]) { entre(0, talvez); for (const folga of [0, 1, 2, 3]) voltou(folga, talvez); entre(1, talvez); }
  for (const p of pontas) if (!p.x.t) { const falta = contas.filter((c) => c !== p.c).map((c) => ({ conta: c.conta, mes: faltaEm(c, p) })).filter((f) => f.mes); p.x.t = falta.length || contas.length < 2 ? { que: 'espera', contas: falta.map((f) => f.conta), meses: falta.map((f) => f.mes) } : { que: 'sozinho' }; if (p.talvez && p.x.t.que === 'sozinho') delete p.x.t; }
  return contas;
}
const fimDoMes = (m) => m + '-' + String(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate()).padStart(2, '0');
/* `faltam`: a conta sem extrato no mês, ou com o mês pela metade: a soma daquele mês não é a do mês todo */
function todas(contas) {
  const meses = [...new Set(contas.flatMap((c) => c.meses.map((m) => m.mes)))].sort();
  return meses.map((mes) => {
    const linhas = contas.flatMap((c) => c.meses.filter((m) => m.mes === mes).flatMap((m) => m.linhas.filter((x) => !x.t).map((x) => Object.assign({ conta: c.conta }, x)))).sort((a, b) => a.dia.localeCompare(b.dia)), soma = (s) => linhas.filter((x) => x.valor * s > 0).reduce((n, x) => n + x.valor, 0);
    return { mes, entrou: soma(1), saiu: soma(-1), faltam: [...new Set(contas.filter((c) => !cobre(c, mes + '-01') || !cobre(c, fimDoMes(mes))).map((c) => c.conta))], linhas };
  });
}
/* o que falta conferir, do que saiu ou caiu no `ano` (sem ele, tudo). Quem manda é o ano da TRANSFERÊNCIA: a de 29/12 espera o extrato de janeiro, e é no ano dela que ela aparece (Codex #2191) */
function porOlhar(contas, ano) {
  const sozinhos = [], esperam = new Map(); let casadas = 0;
  for (const c of contas) for (const x of linhasDe(c)) {
    const dia = x.t && diaReal(x); if (!x.t || (ano && dia.slice(0, 4) !== ano)) continue;
    if (x.t.que === 'entre' && x.valor < 0) casadas++;
    if (x.t.que === 'sozinho') sozinhos.push({ conta: c.conta, dia, valor: x.valor });
    if (x.t.que === 'espera') for (const [i, conta] of x.t.contas.entries()) { const mes = x.t.meses[i], k = conta + mes, e = esperam.get(k) || { conta, mes, quantos: 0, valor: 0 }; e.quantos++; e.valor += Math.abs(x.valor); esperam.set(k, e); }
  }
  return { casadas, sozinhos: sozinhos.sort((a, b) => b.dia.localeCompare(a.dia)), esperam: [...esperam.values()].sort((a, b) => b.mes.localeCompare(a.mes) || a.conta.localeCompare(b.conta)) };
}
module.exports = { casar, todas, porOlhar, diaReal, faltaEm };
