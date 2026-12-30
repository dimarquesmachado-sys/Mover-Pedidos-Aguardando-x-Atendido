'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-repasse-tiktok.js — O QUE O TIKTOK DIZ QUE PAGOU × O QUE CAIU NO BANCO (29/12/2026 — F6 de docs/NORTE-FINANCAS.md)

   O dono: "pra verificar … se realmente tão pagando o q dizem pagar … hj a gente fica só na confiança". O TikTok não tem carteira: cada pagamento vai direto pra conta da loja, em Pix, e no
   extrato aparece como "BYTEDANCE". Aqui cada pagamento (lib/tiktok-pagamentos) procura o depósito dele: mesmo valor, do dia em que foi aberto até 5 dias depois de pago. Medido na
   AMBTotal em 29/12: 49 de 49, cada um num Pix só, do valor exato, no mesmo dia.

   EM QUE CONTA ELE PAGA: a API diz os 4 últimos dígitos (`final`). A conta é a do extrato onde já caiu um pagamento com esse final, ou a que tem o número que termina assim. Sem nenhuma das
   duas, não se diz que não caiu: falta o extrato DAQUELA conta (na Girassol, o Banco do Brasil de novembro estava guardado e os pagamentos não estavam nele). Pode ser banco ou carteira.

     conferir(pagamentos, contas, garante?, semLer?) → { pagamentos: [{ dia, valor, que, final, no?, faltam?, outra? }], soltos: [{ conta, dia, valor }], donas: Map final → [contas] }     do mais novo pro mais velho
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

function conferir(pagamentos, contas, garante = () => true, semLer = []) {
  const usaveis = contas.filter((c) => c.conta !== 'btg');   /* (a conta investimento não recebe Pix de venda) */
  const caiu = usaveis.flatMap((c) => c.meses.flatMap((m) => m.linhas.filter(doTikTok).map((x) => ({ c, dia: diaReal(x), valor: x.valor })))).sort((a, b) => a.dia.localeCompare(b.dia)), usado = new Set();
  const lista = pagamentos.filter((p) => p.valor > 0).map((p) => { const pago = p.situacao === 'PAID', aberto = diaDe(p.criado), dia = pago && p.pago_em ? diaDe(p.pago_em) : aberto; return { dia, valor: p.valor, que: pago ? null : p.situacao === 'FAILED' ? 'falhou' : 'andando', final: p.final || null, de: aberto < dia ? aberto : dia, ate: mais(dia, FOLGA) }; });
  /* cada depósito, na ordem dos dias, vai pro pagamento do mesmo valor que podia ser ele e que vence primeiro: assim se acha o maior número deles */
  const deCada = new Map(), donas = new Map(); for (const p of lista) if (p.que === null) { if (!deCada.has(p.valor)) deCada.set(p.valor, []); deCada.get(p.valor).push(p); }
  for (const b of caiu) { const p = (deCada.get(b.valor) || []).filter((x) => x.que === null && x.de <= b.dia && b.dia <= x.ate).sort((x, y) => x.ate.localeCompare(y.ate) || x.de.localeCompare(y.de))[0]; if (!p) continue;
    p.que = 'caiu'; p.no = { conta: b.c.conta, dia: b.dia }; usado.add(b); if (p.final) donas.set(p.final, (donas.get(p.final) || new Set()).add(b.c)); }
  for (const final of new Set(lista.map((p) => p.final).filter(Boolean))) donas.set(final, donas.has(final) ? [...donas.get(final)] : usaveis.filter((c) => terminaEm(c.numero, final)));
  for (const p of lista) if (p.que === null) {
    const suas = p.final ? donas.get(p.final) : bancosDe(contas); if (p.final && !suas.length) { p.que = 'espera'; p.faltam = []; p.outra = true; continue; }
    const faltam = semExtrato(suas, semLer, p.de, p.dia, p.final ? (d) => suas.some((c) => c.conta === d.conta && (!d.numero || c.numero === d.numero)) : undefined);
    if (!suas.length || faltam.length) { p.que = 'espera'; p.faltam = faltam; } else p.que = 'nao_caiu';
  }
  return { pagamentos: lista.sort((a, b) => b.dia.localeCompare(a.dia) || b.valor - a.valor).map((p) => { const x = Object.assign({}, p); delete x.de; delete x.ate; return x; }), soltos: caiu.filter((b) => !usado.has(b) && garante(mais(b.dia, -DEMORA), b.dia)).map((b) => ({ conta: b.c.conta, dia: b.dia, valor: b.valor })), donas };
}
const PAGOU = ['caiu', 'espera', 'nao_caiu'];
function porMes(l, ano) {
  const m = new Map(); for (const p of l) { if (p.dia.slice(0, 4) !== ano || !PAGOU.includes(p.que)) continue; const k = p.dia.slice(0, 7), x = m.get(k) || { mes: k, pago: 0, caiu: 0 }; x.pago += p.valor; if (p.que === 'caiu') x.caiu += p.valor; m.set(k, x); }
  return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}
function emQueConta(l, donas) {
  const m = new Map(); for (const p of l) { if (!p.final || !PAGOU.includes(p.que)) continue; const d = donas.get(p.final), x = m.get(p.final) || { final: p.final, conta: d && d.length ? d[0].conta : null, quantos: 0, valor: 0 }; x.quantos++; x.valor += p.valor; m.set(p.final, x); }
  return [...m.values()].sort((a, b) => b.quantos - a.quantos || a.final.localeCompare(b.final));
}
function resumo(t, contas, ano, semLer) {
  const garante = (de, ate) => !!t.desde && !!t.ate && de > diaDe(t.desde) && ate < diaDe(t.ate), r = conferir(t.pagamentos, contas, garante, semLer), doAno = (x) => x.dia.slice(0, 4) === ano, l = r.pagamentos.filter(doAno);
  return { ok: true, tem: t.tem, ano, desde: t.desde && diaDe(t.desde), ate: t.ate && new Date(t.ate).toISOString(), onde: emQueConta(l, r.donas), meses: porMes(r.pagamentos, ano), pagamentos: l, soltos: r.soltos.filter(doAno), sem_valor: t.pagamentos.filter((p) => p.valor === null).length };
}
module.exports = { conferir, porMes, resumo };
