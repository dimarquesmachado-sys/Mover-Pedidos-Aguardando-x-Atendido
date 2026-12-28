'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/financas-carteira-shopee.js — O DINHEIRO DA SHOPEE: O QUE ESTÁ NA CARTEIRA E O QUE CAIU NO BANCO (28/12/2026 — F6 de docs/NORTE-FINANCAS.md)

   O dono: "pra verificar … se realmente tão pagando o q dizem pagar … hj a gente fica só na confiança". A Shopee põe o dinheiro de cada venda na carteira dela, e ele só chega no banco
   quando alguém saca (ou no saque automático). No extrato do banco ela não se chama Shopee: é "MAREE INSTI…" ou "SHPP BRASIL", a instituição de pagamento dela (CNPJ 38.372.267).
   Por isso ninguém percebia o dinheiro parado. O que entrou e saiu da carteira já é guardado toda noite (lib/shopee-devolucoes › coletarCarteira); aqui ele vira saldo e saques conferidos.

     ler(CACHE_DIR) → { ok, tem, transacoes: [{ quando (ms), dia, tipo, valor (centavos, com sinal), depois }], desde, ate } | { ok: false, erro }
        desde/ate: o que a coleta garante que está inteiro (null: a coleta ainda não provou)
     saldo(transacoes) → { valor, em } | null     o saldo que a Shopee escreve depois do último lançamento, e SÓ se ele fecha com o de antes. Senão, não se sabe
     conferir(transacoes, contas) → { saques: [{ dia, valor, que, no?, faltam? }], soltos: [{ conta, dia, valor }] }     do mais novo pro mais velho. `que`:
        'caiu'      { no: { conta, dia } } achado no extrato: mesmo valor, até 5 dias depois
        'voltou'    o saque que a Shopee desfez (o dinheiro voltou pra carteira)
        'espera'    { faltam: ['2026-12'] } falta o extrato de algum banco naqueles dias (ou não há extrato de banco nenhum: [])
        'nao_caiu'  o extrato cobre os dias, e o dinheiro não está lá: é pra olhar
        soltos: o que a Shopee mandou pro banco e não tem saque na carteira
     porMes(transacoes, ano) → [{ mes, entrou, saiu, sacado }]     entrou: vendas liberadas; saiu: anúncio, ajuste e devolução; sacado: já sem o que voltou
     resumo(ler(…), contas, ano) → o que a tela mostra: tudo isso, e o último saque de todos os anos
   ═════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path'), { diaReal, faltaEm } = require('./financas-transferencias');
const CARTEIRAS = ['mercado-pago', 'magalu-pay'];   /* a Shopee paga em banco: o extrato das outras carteiras não prova nem desmente */
const FOLGA = 5, QUEM_PAGA = /(^|\D)0{0,3}38\.?372\.?267|\b(maree|shpp|shopee)\b/i;
const diaDe = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10), ehSaque = (t) => /^WITHDRAWAL/i.test(t.tipo), dias = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

function ler(CACHE_DIR) {
  let j; try { j = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, '_shopee_carteira.json'), 'utf8')); } catch (e) { return e && e.code === 'ENOENT' ? { ok: true, tem: false, transacoes: [], desde: null, ate: null } : { ok: false, erro: 'não li a carteira da Shopee guardada (' + ((e && e.code) || 'arquivo estragado') + ')' }; }
  const t = j && j.transacoes; if (!t || typeof t !== 'object' || Array.isArray(t)) return { ok: false, erro: 'a carteira da Shopee guardada está estragada' };
  const transacoes = Object.values(t).filter((x) => x && Number(x.quando) > 0 && Number.isFinite(Number(x.valor))).map((x) => ({ id: String(x.id || ''), quando: Number(x.quando) * 1000, dia: diaDe(Number(x.quando) * 1000), tipo: String(x.tipo || ''), valor: Math.round(Number(x.valor) * 100), depois: Number.isFinite(x.saldo_depois) ? Math.round(x.saldo_depois * 100) : null }))
    .sort((a, b) => a.quando - b.quando || a.id.length - b.id.length || (a.id < b.id ? -1 : 1));
  const data = (v) => (Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);
  return { ok: true, tem: transacoes.length > 0, transacoes, desde: data(j.ok_desde), ate: data(j.ok_ate || j.ok_em) };
}

/* o saldo no fim de um grupo (os lançamentos do mesmo segundo, que não têm ordem entre si): cada um sai de um saldo e chega noutro, e o fim é onde se chega uma vez a mais do que se sai.
   Faltando o saldo de um deles, voltando ao ponto de partida, ou com um pedaço solto do resto (faltou lançamento no meio), não se sabe qual é o último (Codex #2299) */
function fimDo(g) {
  if (g.some((x) => x.depois === null)) return null;
  const n = new Map(), anda = (v, q) => n.set(v, (n.get(v) || 0) + q); for (const x of g) { anda(x.depois, 1); anda(x.depois - x.valor, -1); }
  /* todos ligados num caminho só */
  const visto = new Set([g[0].depois]); for (let antes = 0; antes !== visto.size;) { antes = visto.size; for (const x of g) { const de = x.depois - x.valor; if (visto.has(de) || visto.has(x.depois)) { visto.add(de); visto.add(x.depois); } } }
  if (visto.size !== n.size) return null;
  const sobra = [...n].filter(([, q]) => q !== 0); return sobra.length === 2 && sobra.some(([, q]) => q === -1) && sobra.some(([, q]) => q === 1) ? sobra.find(([, q]) => q === 1)[0] : null;
}
/* o campo do saldo pode faltar, e a coleta de antes de 28/12 guardava isso como zero: zero sozinho não prova nada (Codex #2299). A conta parte do último saldo que não é zero e soma o
   que veio depois: tem que dar o que a Shopee escreve no último */
const ATRAS = 50;
function saldo(transacoes) {
  const g = []; for (const x of transacoes) if (x.valor !== 0) { const u = g[g.length - 1]; if (u && u[0].quando === x.quando) u.push(x); else g.push([x]); }
  const ult = g.length - 1, fim = ult > 0 ? fimDo(g[ult]) : null; if (fim === null) return null;
  for (let i = ult - 1, soma = g[ult].reduce((s, x) => s + x.valor, 0); i >= 0 && i >= ult - ATRAS; i--) { const de = fimDo(g[i]); if (de) return de + soma === fim ? { valor: fim, em: new Date(g[ult][0].quando).toISOString() } : null; soma += g[i].reduce((s, x) => s + x.valor, 0); }
  return null;
}

const daShopee = (x) => x.valor > 0 && !x.t && QUEM_PAGA.test(x.detalhe);
const bancosDe = (contas) => contas.filter((c) => !CARTEIRAS.includes(c.conta));
/* os saques `a` × os depósitos `b`, do mesmo valor e na ordem dos dias: o maior número de pares, e entre os jeitos possíveis, o de menor espera (Codex #2299: pegar o mais perto primeiro
   deixava um saque sem par, com o depósito dele sobrando) */
const melhor = (x, y) => (!x || y.n > x.n || (y.n === x.n && y.d < x.d) ? y : x);
function parear(a, b) {
  const m = Array.from({ length: a.length + 1 }, () => Array.from({ length: b.length + 1 }, () => ({ n: 0, d: 0, par: null })));
  for (let i = 1; i <= a.length; i++) for (let k = 1; k <= b.length; k++) { const d = dias(a[i - 1].dia, b[k - 1].dia), p = m[i - 1][k - 1]; let r = melhor(m[i - 1][k], m[i][k - 1]); if (d >= 0 && d <= FOLGA) r = melhor(r, { n: p.n + 1, d: p.d + d, par: [a[i - 1], b[k - 1], p] }); m[i][k] = r; }
  return m[a.length][b.length];
}
/* qual saque cada devolução desfez a Shopee não diz: é o que deixa o banco explicar mais saques e, dando no mesmo, o mais novo antes dela (Codex #2299) */
const MAX_JEITOS = 300;
function desfazer(a, voltas, b) {
  let bom = null, jeitos = 0;
  const tenta = (k, fora) => {
    if (jeitos >= MAX_JEITOS && bom) return;
    if (k === voltas.length) { jeitos++; const r = parear(a.filter((s) => !fora.has(s)), b); if (!bom || melhor(bom.r, r) === r) bom = { r, fora: new Set(fora) }; return; }
    const pode = a.filter((s) => !fora.has(s) && s.quando <= voltas[k]).reverse(); if (!pode.length) return tenta(k + 1, fora);
    for (const s of pode) { fora.add(s); tenta(k + 1, fora); fora.delete(s); }
  };
  tenta(0, new Set()); return bom;
}
function conferir(transacoes, contas) {
  const bancos = bancosDe(contas), caiu = bancos.flatMap((c) => c.meses.flatMap((m) => m.linhas.filter(daShopee).map((x) => ({ x, conta: c.conta, dia: diaReal(x) })))), usado = new Set();
  const mexe = transacoes.filter((t) => ehSaque(t) && t.valor), saques = mexe.filter((t) => t.valor < 0).map((t) => ({ dia: t.dia, quando: t.quando, valor: -t.valor, que: null }));
  for (const valor of new Set(saques.map((s) => s.valor))) {
    const b = caiu.filter((k) => k.x.valor === valor).sort((x, y) => x.dia.localeCompare(y.dia)), { r, fora } = desfazer(saques.filter((s) => s.valor === valor), mexe.filter((t) => t.valor === valor).map((t) => t.quando), b);
    for (const s of fora) s.que = 'voltou';
    for (let p = r; p.par; p = p.par[2]) { const [s, e] = p.par; usado.add(e); s.que = 'caiu'; s.no = { conta: e.conta, dia: e.dia }; }
  }
  for (const s of saques) if (s.que === null) { const faltam = [...new Set(bancos.map((c) => faltaEm(c, { x: { valor: -1 }, dia: s.dia })).filter(Boolean))].sort(); if (!bancos.length || faltam.length) { s.que = 'espera'; s.faltam = faltam; } else s.que = 'nao_caiu'; }
  for (const s of saques) delete s.quando;
  return { saques: saques.reverse(), soltos: caiu.filter((k) => !usado.has(k)).map((k) => ({ conta: k.conta, dia: k.dia, valor: k.x.valor })) };
}
function porMes(transacoes, ano) {
  const m = new Map();
  for (const t of transacoes) { if (t.dia.slice(0, 4) !== ano || !t.valor) continue; const k = t.dia.slice(0, 7), x = m.get(k) || { mes: k, entrou: 0, saiu: 0, sacado: 0 }; if (ehSaque(t)) x.sacado -= t.valor; else x[t.valor > 0 ? 'entrou' : 'saiu'] += t.valor; m.set(k, x); }
  return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}
/* tudo pra tela, do `ano` pedido. O saldo é o de agora, seja qual for o ano */
function resumo(c, contas, ano) {
  const { saques, soltos } = conferir(c.transacoes, contas);
  /* o depósito só é solto se a coleta garante os dias em que o saque dele podia estar (Codex #2299) */
  const deveria = (dia) => !!c.desde && !!c.ate && new Date(Date.parse(dia) - FOLGA * 864e5).toISOString().slice(0, 10) > diaDe(Date.parse(c.desde)) && dia < diaDe(Date.parse(c.ate));
  return { ok: true, tem: c.tem, ano, desde: c.desde && diaDe(Date.parse(c.desde)), ate: c.ate, saldo: saldo(c.transacoes), ultimo_saque: saques.find((s) => s.que !== 'voltou') || null, meses: porMes(c.transacoes, ano), saques: saques.filter((s) => s.dia.slice(0, 4) === ano),
    soltos: soltos.filter((s) => s.dia.slice(0, 4) === ano && deveria(s.dia)) };
}
module.exports = { ler, saldo, conferir, porMes, resumo };
