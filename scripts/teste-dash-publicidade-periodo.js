'use strict';
/* 01/01/2027 — A PUBLICIDADE DO PERÍODO E A DA FATURA, no dashboard das três empresas. O dono, com R$ 88,60 (ontem) em cima e R$ 3.146,68 e R$ 2.312,17 nas faturas embaixo: "pq os gastos de publicidade não batem?".
   Os números estavam certos: um é do período escolhido, os outros são do mês da fatura, do dia 13 ao dia 12. A tela não dizia. Executa as funções da tela. */
const assert = require('assert'), js = require('./_tela-empresa').lerTela('lib/checkout/painel/dashboard.html');
const corta = (de, ate) => { const a = js.indexOf(de), b = js.indexOf(ate, a); assert.ok(a >= 0 && b > a, 'não achei ' + de); return js.slice(a, b); };
const BRL = (v) => 'R$ ' + Number(v).toFixed(2).replace('.', ','), dBR = (s) => s.split('-').reverse().join('/'), txt = (h) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
(async () => {
  const el = {}, doc = { getElementById: (i) => (el[i] = el[i] || { innerHTML: '' }) };
  const desenha = new Function('document', 'BRL', 'dBR', corta('function desenharDespesasML(d){', '\n}\n') + '\n}\nreturn desenharDespesasML;')(doc, BRL, dBR), cards = (d) => { desenha(d); return txt(el.mlbCards.innerHTML); };
  let t = cards({ categorias: { ads: 88.6, full: 13.27 }, atualizado: '2027-01-01T23:31:05Z' }); assert.ok(/Publicidade \(Ads\) R\$ 88,60/.test(t) && /atualizado em 01\/01\/2027 · Publicidade do período escolhido, no dia em que o ML lançou na fatura: costuma ser o dia seguinte ao do anúncio/.test(t), t);
  t = cards({ categorias: { full: 13.27 }, atualizado: '2027-01-01T23:31:05Z' }); assert.ok(/atualizado em 01\/01\/2027 *$/.test(t), 'sem publicidade no período, não explica: ' + t); assert.ok(!/atualizado em/.test(cards({ categorias: { ads: 5 } })));
  const fatura = async (d) => { await new Function('document', 'BRL', 'MOD', 'fetch', corta('async function carregarFaturaCartao(){', '\nasync function carregarDespesasML(){') + '\nreturn carregarFaturaCartao;')(doc, BRL, '/x', async () => ({ json: async () => d }))(); return txt(el.mlFatura.innerHTML); };
  const f = (rotulo, de, ate, situacao, valor) => ({ rotulo, de, ate, debito: '2026-12-18', situacao, total: valor, composicao: [{ rotulo: 'Publicidade (Ads)', valor }] });
  t = await fatura({ ok: true, idade_horas: 2, faturas: [f('jan/2027', '2026-12-13', '2027-01-12', 'em andamento', 2312.17), f('dez/2026', '2026-11-13', '2026-12-12', 'debitada', 3146.68)] });
  assert.ok(/^ ?Daqui pra baixo é a fatura do mês inteiro \(do dia 13 ao dia 12\): não muda com o período escolhido lá no alto, então não é igual aos valores de cima\. .*dez\/2026.*R\$ 3146,68.*jan\/2027.*R\$ 2312,17/.test(t), t);
  assert.ok(!/Daqui pra baixo/.test(await fatura({ ok: true, faturas: [] })) && !/Daqui pra baixo/.test(await fatura(null)), 'sem fatura, sem a explicação');
  console.log('ok — o dashboard diz que a publicidade de cima é do período, e a da fatura é do mês dela');
})().catch((e) => { console.error(e); process.exit(1); });
