'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-repasse-tiktok.js — O QUE O TIKTOK DIZ QUE PAGOU × O QUE CAIU NO BANCO (29/12/2026 — F6 de docs/NORTE-FINANCAS.md)

   O dono: "pra verificar … se realmente tão pagando o q dizem pagar … hj a gente fica só na confiança". O TikTok não tem carteira: cada pagamento vai direto pra conta da loja, em Pix, e no
   extrato aparece como "BYTEDANCE". Aqui cada pagamento (lib/tiktok-pagamentos) procura o depósito dele: mesmo valor, do dia em que foi aberto até 5 dias depois de pago. Medido na
   AMBTotal em 29/12: 49 de 49, cada um num Pix só, do valor exato, no mesmo dia.

   EM QUE CONTA ELE PAGA: a API diz os 4 últimos dígitos (`final`). A conta é a que tem o número que termina assim, ou a do extrato onde já caiu o que só podia ser desse final. Sem nenhuma das
   duas, não se diz que não caiu: falta o extrato DAQUELA conta (na Girassol, o Banco do Brasil de novembro estava guardado e os pagamentos não estavam nele). Pode ser banco ou carteira.

   COM QUE NOME ELE APARECE: na AMBTotal, BYTEDANCE. Na Girassol, PIPO BRASIL: medido em 29/12, 57 de 58 pagamentos, no valor exato e no mesmo dia (o outro, BYTEDANCE). Os dois nomes são dele.
   Pra um terceiro nome, que ainda não se conhece: o pagamento que sobra procura um depósito igual
   (valor e dias) de qualquer nome. O nome que casa com pelo menos 5 pagamentos, e em que quase todo depósito (80%) é um pagamento do TikTok, é o TikTok: conta como caiu, e a tela diz o nome.
   O que casa menos que isso é coincidência (um extrato tem centenas de valores): não conta, e vai só em `iguais`, sem o nome.

     conferir(pagamentos, contas, garante?, semLer?) → { pagamentos: [{ dia, valor, que, final, no?, faltam?, outra? }], iguais: [{ conta, tipo, quantos, depositos }], soltos: [{ conta, dia, valor }], donas: (final) → [contas] }     do mais novo pro mais velho
        'caiu'       { no: { conta, dia, nome? } } achado no extrato (`nome`: com que outro nome ele aparece)
        'espera'     { faltam: ['2026-12'] } falta o extrato da conta naqueles dias (ou não há extrato nenhum: [])
                     { faltam: [], outra: true } o TikTok paga numa conta (`final`) que não tem extrato aqui
        'nao_caiu'   o extrato da conta cobre os dias, e o dinheiro não está lá: é pra olhar
        'andando'    o TikTok ainda não terminou de pagar
        'falhou'     o próprio TikTok diz que o pagamento falhou: é pra olhar
        soltos: depósito do TikTok sem pagamento na lista lida, só nos dias que `garante(de, ate)` diz que a lista está inteira. A lista vai pelo dia em que o pagamento foi
        aberto, e ele cai dias depois: por isso os 15 de antes também têm que estar garantidos. Não há prazo que o TikTok garanta: não é prova de que o pagamento não existe, e a tela diz
        só que ele não está na lista que foi lida, e de quando ela começa (Codex #2521)
     porMes(conferidos, ano) → [{ mes, pago, caiu }]     em centavos, só o que o TikTok diz que pagou
     resumo(ler(…), contas, ano, semLer?) → o que a tela mostra, com `onde: [{ final, conta (null: sem extrato aqui), quantos, valor }]`: em que contas ele pagou no ano, e `nomes: [{ conta, nome, quantos }]`
   ═════════════════════════════════════════════════════════════════════ */
const { diaReal } = require('./financas-transferencias'), { bancosDe, extratosQueFaltam } = require('./financas-carteira-shopee');
const FOLGA = 5, DEMORA = 15, QUEM_PAGA = /\b(bytedance\b|pipo bras)/i;
const diaDe = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10), mais = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
/* o extrato tem que cobrir do dia em que o pagamento foi aberto até o fim da folga: aberto em 31/08 e pago em 01/09, o depósito pode estar em agosto (Codex #2521). Cada conta alcança 5 dias pra frente */
const semExtrato = (contas, semLer, de, dia, serve) => { const m = new Set(extratosQueFaltam(contas, semLer, dia, serve)); for (let d = de; d < dia; d = mais(d, FOLGA)) for (const x of extratosQueFaltam(contas, semLer, d, serve)) m.add(x); return [...m].sort(); };
const doTikTok = (x) => x.valor > 0 && !x.t && QUEM_PAGA.test(x.detalhe);
/* o que não é, com certeza, dinheiro de uma conta da empresa pra outra. O que entra na conta investimento ganha `t` sempre, até o que ficou sem par (Codex #2529) */
const deFora = (x) => !x.t || x.t.que === 'espera' || x.t.que === 'sozinho';
/* quem mandou, sem o dia, a hora e os números (documento, agência): "14/09 08:12 00011222333000144 FULANO S" → "FULANO S" */
const quemMandou = (x) => String(x.detalhe || '').replace(/\d[\d./:-]*/g, ' ').replace(/\s+/g, ' ').trim();
const TIPOS = [['Pix', /\bpix\b/i], ['TED', /\bted\b/i], ['transferência', /transf/i], ['depósito', /dep[óo]sito/i], ['liberação', /libera/i]], tipoDe = (h) => (TIPOS.find(([, r]) => r.test(h)) || ['outro'])[0];   /* (o texto do extrato pode ter nome de gente: não sai daqui) */
const MINIMO = 5, QUASE_TODOS = 0.8, COINCIDE = 3;
/* o maior número de pares depósito → pagamento. `podia(b)`: os pagamentos que o depósito podia ser, o preferido primeiro. O que já tem par cede quando pode ir pra outro */
function pares(depositos, podia) {
  const par = new Map(), casa = (b, vistos) => podia(b).some((p) => { if (vistos.has(p)) return false; vistos.add(p); if (par.has(p) && !casa(par.get(p), vistos)) return false; par.set(p, b); return true; });
  for (const b of depositos) casa(b, new Set()); return par;
}
/* "1-X / 11111-1": o número da conta termina em `final`, com o dígito verificador ou sem ele */
const terminaEm = (numero, final) => { const n = String(numero || '').split(' / ').pop(); return [n, n.replace(/-[\dX]$/, '')].some((x) => x.replace(/\D/g, '').endsWith(final)); };

/* de que final é cada conta, ANTES de casar pagamento com depósito: dois pagamentos do mesmo valor, em contas diferentes, trocariam de lugar e ensinariam errado (Codex #2526). Primeiro
   pelo número; a conta que não se reconhece assim, pelos depósitos que só podem ser de um final (o que tiver mais deles) */
function quemEDeQuem(contas, finais, caiu, candidatos) {
  const de = new Map(), peloNumero = new Set(); for (const c of contas) { const f = [...finais].filter((x) => terminaEm(c.numero, x)); if (f.length === 1) { de.set(c, f[0]); peloNumero.add(f[0]); } }
  /* a conta de um final só recebe os dele; e o final que tem conta reconhecida pelo número não cai noutra que diz ter outro número */
  const serve = (p, c) => !p.final || (de.has(c) ? de.get(c) === p.final : !(c.numero && peloNumero.has(p.final)));
  const aprende = (depositos, podia) => {
    const votos = new Map(); for (const b of depositos) { if (de.has(b.c)) continue; const f = new Set(podia(b).filter((p) => serve(p, b.c)).map((p) => p.final)); if (f.size !== 1 || f.has(null)) continue;
      if (!votos.has(b.c)) votos.set(b.c, new Map()); const v = votos.get(b.c), k = [...f][0]; v.set(k, (v.get(k) || 0) + 1); }
    for (const [c, v] of votos) { const [a, b] = [...v].sort((x, y) => y[1] - x[1]); if (!b || a[1] > b[1]) de.set(c, a[0]); }
  };
  aprende(caiu, candidatos); return { serve, aprende, contas: (f) => contas.filter((c) => de.get(c) === f) };
}

function conferir(pagamentos, contas, garante = () => true, semLer = []) {
  const recebe = (c) => c.conta !== 'btg', usaveis = contas.filter(recebe);   /* (a conta investimento não recebe Pix de venda) */
  const caiu = usaveis.flatMap((c) => c.meses.flatMap((m) => m.linhas.filter(doTikTok).map((x) => ({ c, dia: diaReal(x), valor: x.valor })))).sort((a, b) => a.dia.localeCompare(b.dia)), usado = new Set();
  const lista = pagamentos.filter((p) => p.valor > 0).map((p) => { const pago = p.situacao === 'PAID', aberto = diaDe(p.criado), dia = pago && p.pago_em ? diaDe(p.pago_em) : aberto; return { dia, valor: p.valor, que: pago ? null : p.situacao === 'FAILED' ? 'falhou' : 'andando', final: p.final || null, de: aberto < dia ? aberto : dia, ate: mais(dia, FOLGA) }; });
  /* cada depósito procura o pagamento do mesmo valor que podia ser ele: primeiro o que diz a conta, depois o que vence antes. Se já é de outro depósito, esse tenta passar pra outro
     pagamento: assim se acha o maior número de pares, mesmo com pagamento que só serve numa conta (Codex #2526) */
  const deCada = new Map(); for (const p of lista) if (p.que === null) { if (!deCada.has(p.valor)) deCada.set(p.valor, []); deCada.get(p.valor).push(p); }
  const podiaSer = (b) => (deCada.get(b.valor) || []).filter((x) => x.de <= b.dia && b.dia <= x.ate), final = quemEDeQuem(contas, new Set(lista.map((p) => p.final).filter(Boolean)), caiu, podiaSer);
  const livres = (b) => podiaSer(b).filter((x) => x.que === null && final.serve(x, b.c)).sort((x, y) => !x.final - !y.final || x.ate.localeCompare(y.ate) || x.de.localeCompare(y.de));
  for (const [p, b] of pares(caiu, livres)) { p.que = 'caiu'; p.no = { conta: b.c.conta, dia: b.dia }; usado.add(b); }
  /* o que sobrou, com outro nome: em qualquer conta, a de investimento também, cada conta por si (Codex #2529). O nome que mais casa primeiro */
  const nomes = new Map(); contas.forEach((c, i) => { for (const m of c.meses) for (const x of m.linhas) if (x.valor > 0 && deFora(x) && !doTikTok(x)) { const nome = quemMandou(x), k = i + '|' + x.historico + '|' + nome.toUpperCase(); if (!nomes.has(k)) nomes.set(k, { conta: c.conta, historico: x.historico, nome, l: [] }); nomes.get(k).l.push({ c, dia: diaReal(x), valor: x.valor }); } });
  /* a prova é só dos dias em que a lista do TikTok está inteira: os pares e os depósitos, contados no mesmo pedaço (Codex #2529) */
  const mede = (g) => Object.assign(g, { n: pares(g.dentro, livres).size }), iguais = [];
  for (const g of [...nomes.values()].map((g) => mede(Object.assign(g, { dentro: g.l.filter((b) => garante(mais(b.dia, -DEMORA), b.dia)) }))).filter((g) => g.n >= COINCIDE).sort((a, b) => b.n - a.n)) {
    mede(g); if (!(g.nome && g.n >= MINIMO && g.n >= g.dentro.length * QUASE_TODOS)) { if (g.n >= COINCIDE) iguais.push({ conta: g.conta, tipo: tipoDe(g.historico), quantos: g.n, depositos: g.dentro.length }); continue; }
    final.aprende(g.l, livres); for (const [p, b] of pares(g.l, livres)) { p.que = 'caiu'; p.no = { conta: g.conta, dia: b.dia, nome: g.nome }; }
  }
  for (const p of lista) if (p.que === null) {
    const suas = p.final ? final.contas(p.final) : usaveis;   /* (sem o final, qualquer conta em que ele podia cair, e um banco pelo menos: Codex #2526) */
    if (p.final && !suas.length) { p.que = 'espera'; p.faltam = []; p.outra = true; continue; }
    const faltam = semExtrato(suas, semLer, p.de, p.dia, p.final ? (d) => suas.some((c) => c.conta === d.conta && (!d.numero || c.numero === d.numero)) : recebe);
    if ((!p.final && !bancosDe(contas).length) || faltam.length) { p.que = 'espera'; p.faltam = faltam; } else p.que = 'nao_caiu';
  }
  return { pagamentos: lista.sort((a, b) => b.dia.localeCompare(a.dia) || b.valor - a.valor).map((p) => { const x = Object.assign({}, p); delete x.de; delete x.ate; return x; }), iguais, soltos: caiu.filter((b) => !usado.has(b) && garante(mais(b.dia, -DEMORA), b.dia)).map((b) => ({ conta: b.c.conta, dia: b.dia, valor: b.valor })), donas: final.contas };
}
const PAGOU = ['caiu', 'espera', 'nao_caiu'];
function porMes(l, ano) {
  const m = new Map(); for (const p of l) { if (p.dia.slice(0, 4) !== ano || !PAGOU.includes(p.que)) continue; const k = p.dia.slice(0, 7), x = m.get(k) || { mes: k, pago: 0, caiu: 0 }; x.pago += p.valor; if (p.que === 'caiu') x.caiu += p.valor; m.set(k, x); }
  return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}
function emQueConta(l, donas) {
  const m = new Map(); for (const p of l) { if (!p.final || !PAGOU.includes(p.que)) continue; const d = donas(p.final); if (!d.length && !p.outra) continue; const x = m.get(p.final) || { final: p.final, conta: d.length ? d[0].conta : null, quantos: 0, valor: 0 }; x.quantos++; x.valor += p.valor; m.set(p.final, x); }
  return [...m.values()].sort((a, b) => b.quantos - a.quantos || a.final.localeCompare(b.final));
}
function comQueNome(l) {
  const m = new Map(); for (const p of l) if (p.no && p.no.nome) { const k = p.no.conta + '|' + p.no.nome, x = m.get(k) || { conta: p.no.conta, nome: p.no.nome, quantos: 0 }; x.quantos++; m.set(k, x); }
  return [...m.values()].sort((a, b) => b.quantos - a.quantos || a.nome.localeCompare(b.nome));
}
function resumo(t, contas, ano, semLer) {
  const garante = (de, ate) => !!t.desde && !!t.ate && de > diaDe(t.desde) && ate < diaDe(t.ate), r = conferir(t.pagamentos, contas, garante, semLer), doAno = (x) => x.dia.slice(0, 4) === ano, l = r.pagamentos.filter(doAno);
  return { ok: true, tem: t.tem, ano, desde: t.desde && diaDe(t.desde), ate: t.ate && new Date(t.ate).toISOString(), onde: emQueConta(l, r.donas), nomes: comQueNome(l), iguais: r.iguais, meses: porMes(r.pagamentos, ano), pagamentos: l, soltos: r.soltos.filter(doAno), sem_valor: t.pagamentos.filter((p) => p.valor === null).length };
}
module.exports = { conferir, porMes, resumo };
