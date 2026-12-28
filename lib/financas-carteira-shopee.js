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

/* o campo do saldo pode faltar, e a coleta guarda isso como zero: por isso só vale o que se prova. Vários lançamentos no mesmo segundo: a ordem entre eles não se sabe, e o que vale é o
   que saiu do grupo de antes, mais a soma deste */
function saldo(transacoes) {
  const mexe = transacoes.filter((x) => x.valor !== 0), ult = mexe[mexe.length - 1]; if (!ult) return null;
  const grupo = mexe.filter((x) => x.quando === ult.quando), antes = mexe.filter((x) => x.quando < ult.quando), a = antes[antes.length - 1]; if (!a) return null;
  const soma = grupo.reduce((s, x) => s + x.valor, 0), tem = new Set(grupo.map((x) => x.depois)), serve = [...new Set(antes.filter((x) => x.quando === a.quando && x.depois !== null).map((x) => x.depois + soma))].filter((v) => tem.has(v));
  return serve.length === 1 ? { valor: serve[0], em: new Date(ult.quando).toISOString() } : null;
}

const daShopee = (x) => x.valor > 0 && !x.t && QUEM_PAGA.test(x.detalhe);
const bancosDe = (contas) => contas.filter((c) => !CARTEIRAS.includes(c.conta));
function conferir(transacoes, contas) {
  const saques = [], bancos = bancosDe(contas), caiu = bancos.flatMap((c) => c.meses.flatMap((m) => m.linhas.filter(daShopee).map((x) => ({ x, conta: c.conta, dia: diaReal(x) })))), usado = new Set();
  for (const t of transacoes) if (ehSaque(t) && t.valor) {
    if (t.valor < 0) { saques.push({ dia: t.dia, valor: -t.valor, que: null }); continue; }
    const s = saques.filter((k) => k.que === null && k.valor === t.valor).pop(); if (s) s.que = 'voltou';
  }
  /* o mais perto primeiro: dois saques iguais na mesma semana não trocam de par */
  for (let folga = 0; folga <= FOLGA; folga++) for (const s of saques) if (s.que === null) { const e = caiu.find((k) => !usado.has(k) && k.x.valor === s.valor && dias(s.dia, k.dia) === folga); if (e) { usado.add(e); s.que = 'caiu'; s.no = { conta: e.conta, dia: e.dia }; } }
  for (const s of saques) if (s.que === null) { const faltam = [...new Set(bancos.map((c) => faltaEm(c, { x: { valor: -1 }, dia: s.dia })).filter(Boolean))].sort(); if (!bancos.length || faltam.length) { s.que = 'espera'; s.faltam = faltam; } else s.que = 'nao_caiu'; }
  return { saques: saques.reverse(), soltos: caiu.filter((k) => !usado.has(k)).map((k) => ({ conta: k.conta, dia: k.dia, valor: k.x.valor })) };
}
function porMes(transacoes, ano) {
  const m = new Map();
  for (const t of transacoes) { if (t.dia.slice(0, 4) !== ano || !t.valor) continue; const k = t.dia.slice(0, 7), x = m.get(k) || { mes: k, entrou: 0, saiu: 0, sacado: 0 }; if (ehSaque(t)) x.sacado -= t.valor; else x[t.valor > 0 ? 'entrou' : 'saiu'] += t.valor; m.set(k, x); }
  return [...m.values()].sort((a, b) => a.mes.localeCompare(b.mes));
}
/* tudo pra tela, do `ano` pedido. O saldo é o de agora, seja qual for o ano */
function resumo(c, contas, ano) {
  const { saques, soltos } = conferir(c.transacoes, contas), primeiro = c.transacoes.length ? c.transacoes[0].dia : null;
  return { ok: true, tem: c.tem, ano, desde: c.desde && diaDe(Date.parse(c.desde)), ate: c.ate, saldo: saldo(c.transacoes), ultimo_saque: saques.find((s) => s.que !== 'voltou') || null, meses: porMes(c.transacoes, ano), saques: saques.filter((s) => s.dia.slice(0, 4) === ano),
    soltos: soltos.filter((s) => s.dia.slice(0, 4) === ano && primeiro && s.dia >= primeiro) };
}
module.exports = { ler, saldo, conferir, porMes, resumo };
