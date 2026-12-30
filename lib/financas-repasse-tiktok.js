'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-repasse-tiktok.js — O QUE O TIKTOK DIZ QUE PAGOU × O QUE CAIU NO BANCO (29/12/2026 — F6 de docs/NORTE-FINANCAS.md)

   O dono: "pra verificar … se realmente tão pagando o q dizem pagar … hj a gente fica só na confiança". O TikTok não tem carteira: cada pagamento vai direto pra conta da loja, em Pix, e no
   extrato aparece como "BYTEDANCE". Aqui cada pagamento (lib/tiktok-pagamentos) procura o depósito dele: mesmo valor, do dia em que foi aberto até 5 dias depois de pago. Medido na
   AMBTotal em 29/12: 49 de 49, cada um num Pix só, do valor exato, no mesmo dia.

   EM QUE CONTA ELE PAGA: a API diz os 4 últimos dígitos (`final`). A conta é a que tem o número que termina assim, ou a do extrato onde já caiu o que só podia ser desse final. Sem nenhuma das
   duas, não se diz que não caiu: falta o extrato DAQUELA conta (na Girassol, o Banco do Brasil de novembro estava guardado e os pagamentos não estavam nele). Pode ser banco ou carteira.

     conferir(pagamentos, contas, garante?, semLer?) → { pagamentos: [{ dia, valor, que, final, no?, faltam?, outra? }], soltos: [{ conta, dia, valor }], donas: (final) → [contas] }     do mais novo pro mais velho
        'caiu'       { no: { conta, dia } } achado no extrato
        'espera'     { faltam: ['2026-12'] } falta o extrato da conta naqueles dias (ou não há extrato nenhum: [])
                     { faltam: [], outra: true } o TikTok paga numa conta (`final`) que não tem extrato aqui
        'nao_caiu'   o extrato da conta cobre os dias, e o dinheiro não está lá: é pra olhar
        'andando'    o TikTok ainda não terminou de pagar
        'falhou'     o próprio TikTok diz que o pagamento falhou: é pra olhar
        soltos: depósito do TikTok sem pagamento na lista lida, só nos dias que `garante(de, ate)` diz que a lista está inteira. A lista vai pelo dia em que o pagamento foi
        aberto, e ele cai dias depois: por isso os 15 de antes também têm que estar garantidos. Não há prazo que o TikTok garanta: não é prova de que o pagamento não existe, e a tela diz
        só que ele não está na lista que foi lida, e de quando ela começa (Codex #2521)
     porMes(conferidos, ano) → [{ mes, pago, caiu }]     em centavos, só o que o TikTok diz que pagou
     resumo(ler(…), contas, ano, semLer?) → o que a tela mostra, com `onde: [{ final, conta (null: sem extrato aqui), quantos, valor }]`: em que contas ele pagou no ano
   ═════════════════════════════════════════════════════════════════════ */
const { diaReal } = require('./financas-transferencias'), { bancosDe, extratosQueFaltam } = require('./financas-carteira-shopee');
const FOLGA = 5, DEMORA = 15, QUEM_PAGA = /\bbytedance\b/i;
const diaDe = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10), mais = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
/* o extrato tem que cobrir do dia em que o pagamento foi aberto até o fim da folga: aberto em 31/08 e pago em 01/09, o depósito pode estar em agosto (Codex #2521). Cada conta alcança 5 dias pra frente */
const semExtrato = (contas, semLer, de, dia, serve) => { const m = new Set(extratosQueFaltam(contas, semLer, dia, serve)); for (let d = de; d < dia; d = mais(d, FOLGA)) for (const x of extratosQueFaltam(contas, semLer, d, serve)) m.add(x); return [...m].sort(); };
const doTikTok = (x) => x.valor > 0 && !x.t && QUEM_PAGA.test(x.detalhe);
/* "1-X / 11111-1": o número da conta termina em `final`, com o dígito verificador ou sem ele */
const terminaEm = (numero, final) => { const n = String(numero || '').split(' / ').pop(); return [n, n.replace(/-[\dX]$/, '')].some((x) => x.replace(/\D/g, '').endsWith(final)); };

/* de que final é cada conta, ANTES de casar pagamento com depósito: dois pagamentos do mesmo valor, em contas diferentes, trocariam de lugar e ensinariam errado (Codex #2526). Primeiro
   pelo número; a conta que não se reconhece assim, pelos depósitos que só podem ser de um final (o que tiver mais deles) */
function quemEDeQuem(contas, finais, caiu, candidatos) {
  const de = new Map(), peloNumero = new Set(); for (const c of contas) { const f = [...finais].filter((x) => terminaEm(c.numero, x)); if (f.length === 1) { de.set(c, f[0]); peloNumero.add(f[0]); } }
  /* a conta de um final só recebe os dele; e o final que tem conta reconhecida pelo número não cai noutra que diz ter outro número */
  const serve = (p, c) => !p.final || (de.has(c) ? de.get(c) === p.final : !(c.numero && peloNumero.has(p.final)));
  const votos = new Map(); for (const b of caiu) { if (de.has(b.c)) continue; const f = new Set(candidatos(b).filter((p) => serve(p, b.c)).map((p) => p.final)); if (f.size !== 1 || f.has(null)) continue;
    if (!votos.has(b.c)) votos.set(b.c, new Map()); const v = votos.get(b.c), k = [...f][0]; v.set(k, (v.get(k) || 0) + 1); }
  for (const [c, v] of votos) { const [a, b] = [...v].sort((x, y) => y[1] - x[1]); if (!b || a[1] > b[1]) de.set(c, a[0]); }
  return { serve, contas: (f) => contas.filter((c) => de.get(c) === f) };
}

function conferir(pagamentos, contas, garante = () => true, semLer = []) {
  const recebe = (c) => c.conta !== 'btg', usaveis = contas.filter(recebe);   /* (a conta investimento não recebe Pix de venda) */
  const caiu = usaveis.flatMap((c) => c.meses.flatMap((m) => m.linhas.filter(doTikTok).map((x) => ({ c, dia: diaReal(x), valor: x.valor })))).sort((a, b) => a.dia.localeCompare(b.dia)), usado = new Set();
  const lista = pagamentos.filter((p) => p.valor > 0).map((p) => { const pago = p.situacao === 'PAID', aberto = diaDe(p.criado), dia = pago && p.pago_em ? diaDe(p.pago_em) : aberto; return { dia, valor: p.valor, que: pago ? null : p.situacao === 'FAILED' ? 'falhou' : 'andando', final: p.final || null, de: aberto < dia ? aberto : dia, ate: mais(dia, FOLGA) }; });
  /* cada depósito procura o pagamento do mesmo valor que podia ser ele: primeiro o que diz a conta, depois o que vence antes. Se já é de outro depósito, esse tenta passar pra outro
     pagamento: assim se acha o maior número de pares, mesmo com pagamento que só serve numa conta (Codex #2526) */
  const deCada = new Map(); for (const p of lista) if (p.que === null) { if (!deCada.has(p.valor)) deCada.set(p.valor, []); deCada.get(p.valor).push(p); }
  const podiaSer = (b) => (deCada.get(b.valor) || []).filter((x) => x.de <= b.dia && b.dia <= x.ate), final = quemEDeQuem(usaveis, new Set(lista.map((p) => p.final).filter(Boolean)), caiu, podiaSer);
  const par = new Map(), casa = (b, vistos) => podiaSer(b).filter((x) => final.serve(x, b.c)).sort((x, y) => !x.final - !y.final || x.ate.localeCompare(y.ate) || x.de.localeCompare(y.de)).some((p) => {
    if (vistos.has(p)) return false; vistos.add(p); if (par.has(p) && !casa(par.get(p), vistos)) return false; par.set(p, b); return true; });
  for (const b of caiu) casa(b, new Set());
  for (const [p, b] of par) { p.que = 'caiu'; p.no = { conta: b.c.conta, dia: b.dia }; usado.add(b); }
  for (const p of lista) if (p.que === null) {
    const suas = p.final ? final.contas(p.final) : usaveis;   /* (sem o final, qualquer conta em que ele podia cair, e um banco pelo menos: Codex #2526) */
    if (p.final && !suas.length) { p.que = 'espera'; p.faltam = []; p.outra = true; continue; }
    const faltam = semExtrato(suas, semLer, p.de, p.dia, p.final ? (d) => suas.some((c) => c.conta === d.conta && (!d.numero || c.numero === d.numero)) : recebe);
    if ((!p.final && !bancosDe(contas).length) || faltam.length) { p.que = 'espera'; p.faltam = faltam; } else p.que = 'nao_caiu';
  }
  return { pagamentos: lista.sort((a, b) => b.dia.localeCompare(a.dia) || b.valor - a.valor).map((p) => { const x = Object.assign({}, p); delete x.de; delete x.ate; return x; }), soltos: caiu.filter((b) => !usado.has(b) && garante(mais(b.dia, -DEMORA), b.dia)).map((b) => ({ conta: b.c.conta, dia: b.dia, valor: b.valor })), donas: final.contas };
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
function resumo(t, contas, ano, semLer) {
  const garante = (de, ate) => !!t.desde && !!t.ate && de > diaDe(t.desde) && ate < diaDe(t.ate), r = conferir(t.pagamentos, contas, garante, semLer), doAno = (x) => x.dia.slice(0, 4) === ano, l = r.pagamentos.filter(doAno);
  return { ok: true, tem: t.tem, ano, desde: t.desde && diaDe(t.desde), ate: t.ate && new Date(t.ate).toISOString(), onde: emQueConta(l, r.donas), meses: porMes(r.pagamentos, ano), pagamentos: l, soltos: r.soltos.filter(doAno), sem_valor: t.pagamentos.filter((p) => p.valor === null).length };
}
module.exports = { conferir, porMes, resumo };
