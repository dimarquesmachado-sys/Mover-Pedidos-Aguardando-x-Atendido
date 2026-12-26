'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 04/12 — CAÇA DA MAGALU: IMPOSTO DESCONHECIDO NÃO VIRA ZERO (auditoria do Codex, achado F04 — era o PR #790, de 01/11, que
   ficou pra trás da main; refeito em cima dela). Mês sem alíquota no painel NEM na tabela de fábrica caía em ZERO: a venda
   da Magalu entrava com imposto R$ 0 e a margem inflada — na caça E no backfill, que monta as vendas da Magalu pela mesma
   função (magaluLinhas). Agora é a regra do backfill (lib/checkout/backfill-motor › _ALIQ_RESERVA): painel → tabela de
   fábrica → a alíquota de RESERVA da empresa (a AMB 14,1; sem declarar, 15), dita em `imposto_pela_reserva` (quantas
   linhas) e `meses_pela_reserva`. Prova com a peça de produção e a Magalu/Supabase de mentira:
   A. venda de R$ 100 com painel (6,5%), com tabela (5%) e sem nenhum dos dois — a reserva da empresa, contada, e a margem
      desconta o imposto;
   B. reserva inválida derruba na montagem (não vira zero escondido);
   C. a caça mostra o imposto estimado no estado (o painel e o /backfill-status leem dali), e a rodada seguinte sem estimativa
      não herda o aviso da anterior;
   D. cada empresa entrega à caça a MESMA reserva do backfill dela.
   O backfill levando a estimativa pro `do_magalu`: scripts/teste-magalu-caca-tres.js. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const { criarCacaMagalu } = require('../lib/checkout/magalu-caca');

function caca(aliqReserva, painel) {
  const pedidos = [
    { code: 'M-OUT', id: 'u1', purchased_at: '2026-10-20T10:00:00Z', status: 'approved', total: 100, itens: [{ sku: 'SK1', desc: 'a', qtd: 1, valor: 100 }] },
    { code: 'M-SET', id: 'u2', purchased_at: '2026-09-20T10:00:00Z', status: 'approved', total: 100, itens: [{ sku: 'SK1', desc: 'a', qtd: 1, valor: 100 }] },
    { code: 'M-AGO', id: 'u3', purchased_at: '2026-08-20T10:00:00Z', status: 'approved', total: 100, itens: [{ sku: 'SK1', desc: 'a', qtd: 1, valor: 100 }] },
    /* (Codex #1132) um pedido de DOIS itens no mês da reserva: são duas linhas do histórico — a conta é de linhas, não de pedidos */
    { code: 'M-AGO2', id: 'u4', purchased_at: '2026-08-21T10:00:00Z', status: 'approved', total: 100, itens: [{ sku: 'SK1', desc: 'a', qtd: 1, valor: 60 }, { sku: 'SK1', desc: 'b', qtd: 1, valor: 40 }] },
  ];
  const fetch = async (url) => {
    const r = (b) => ({ status: 200, ok: true, json: async () => b });
    if (/pedidos-do-dia/.test(url)) return r({ ok: true, pedidos, parcial: false });
    /* (o financeiro de cada venda: comissão R$ 16 e frete R$ 10 — a margem fecha e mostra o imposto) */
    if (/financeiro-lote/.test(url)) return r({ ok: true, pedidos: { 'M-OUT': { comissao: 16, coparticipacao: 10, frete_liquidado: true }, 'M-SET': { comissao: 16, coparticipacao: 10, frete_liquidado: true }, 'M-AGO': { comissao: 16, coparticipacao: 10, frete_liquidado: true }, 'M-AGO2': { comissao: 16, coparticipacao: 10, frete_liquidado: true } } });
    return r(null);
  };
  const readJson = (arq, d) => {
    if (/_config-fiscal\.json$/.test(arq)) return { aliquotas: painel || { '2026-10': 6.5 }, taxas: { magalu: 16 } };   /* outubro no painel */
    if (/_custos\.json$/.test(arq)) return { SK1: { custo: 20 } };
    return d;
  };
  const o = { empresa: 'good', magaluEmpresa: () => 'good', supaReq: async (e, met) => ({ ok: true, status: met === 'POST' ? 201 : 200, body: '[]' }), blingGet: async () => ({ ok: false }),
    readJson, CACHE_DIR: '/tmp/x', DEFAULT_ALIQ_BK: () => ({ '2026-09': 5 }), magaluFreteSkuLer: () => ({}), reparoAtivo: () => false, histCache: () => ({}), fetch };
  if (aliqReserva !== undefined) o.aliqReserva = aliqReserva;
  return criarCacaMagalu(o);
}

let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  process.env.ADMIN_KEY = 'adm'; process.env.PORT = '3999';
  const _log = console.log, _warn = console.warn; console.log = () => {}; console.warn = () => {};
  try {
    /* A — o imposto de cada mês */
    for (const [reserva, esperado] of [[undefined, 15], [14.1, 14.1]]) {
      const r = await caca(reserva).magaluLinhas('2026-08-01', '2026-10-31', 'good', new Set());
      const linha = (cod) => { const l = r.linhas.find((x) => x.numero_loja === cod); assert.ok(l, 'a venda ' + cod + ' não virou linha'); return l; };
      assert.strictEqual(Number(linha('M-OUT').imposto), 6.5, 'outubro: a alíquota do painel (6,5%)');
      assert.strictEqual(Number(linha('M-SET').imposto), 5, 'setembro: a alíquota da tabela de fábrica (5%)');
      assert.strictEqual(Number(linha('M-AGO').imposto), esperado, 'agosto, sem painel nem tabela: a RESERVA da empresa (' + esperado + '%), nunca zero — veio ' + linha('M-AGO').imposto);
      const ago2 = r.linhas.filter((x) => x.numero_loja === 'M-AGO2');
      assert.deepStrictEqual(ago2.map((x) => Number(x.imposto)), [Math.round(60 * esperado) / 100, Math.round(40 * esperado) / 100], 'o pedido de dois itens: a reserva nas duas linhas');
      assert.deepStrictEqual([r.imposto_pela_reserva, r.meses_pela_reserva], [3, ['2026-08']], 'conta as LINHAS (M-AGO 1 + M-AGO2 2) e diz QUAL mês usou a reserva');
      assert.deepStrictEqual([linha('M-OUT').margem, linha('M-AGO').margem], [100 - 20 - 16 - 10 - 6.5, Math.round((100 - 20 - 16 - 10 - esperado) * 100) / 100], 'a margem do mês da reserva desconta o imposto como a dos outros');
    }
    { const r = await caca(undefined, { '2026-08': 7, '2026-10': 6.5 }).magaluLinhas('2026-08-01', '2026-10-31', 'good', new Set());
      assert.deepStrictEqual([r.imposto_pela_reserva, r.meses_pela_reserva, Number(r.linhas.find((x) => x.numero_loja === 'M-AGO').imposto)], [undefined, undefined, 7], 'com todos os meses conhecidos, nada é estimado'); }

    /* B — reserva inválida derruba na montagem */
    for (const ruim of ['x', 0, -1]) assert.throws(() => caca(ruim), /aliqReserva inválida/, 'reserva ' + JSON.stringify(ruim) + ' tinha que derrubar');

    /* C — o estado da caça */
    { const pc = caca(14.1);
      await pc.cacaMagalu('2026-08-01', '2026-10-31', 'good');
      const e = pc.estado();
      assert.ok(!e.erro && e.inseridos === 4, 'a caça não rodou: ' + JSON.stringify(e));
      assert.deepStrictEqual([e.imposto_pela_reserva, e.meses_pela_reserva], [3, ['2026-08']], 'o estado não mostra o imposto estimado: ' + JSON.stringify(e)); }
    { const pc = caca(14.1);
      await pc.cacaMagalu('2026-08-01', '2026-10-31', 'good');
      const pc2 = pc;   /* a mesma peça, rodada de novo num período só com mês conhecido */
      await pc2.cacaMagalu('2026-10-01', '2026-10-31', 'good');
      const e = pc2.estado();
      assert.ok(!e.erro && e.de === '2026-10-01' && !('imposto_pela_reserva' in e) && !('meses_pela_reserva' in e), 'a rodada sem estimativa herdou o aviso da anterior: ' + JSON.stringify(e)); }
  } finally { console.log = _log; console.warn = _warn; }

  /* D — cada empresa: a reserva da caça é a do backfill dela (a do backfill: lib/checkout/backfill-empresa → backfill-motor, 15
     quando não declara) */
  const _BE = require('./_backfill-empresa');
  const reservaEm = (bloco) => { const m = /\n  aliqReserva: ([0-9.]+),/.exec(bloco); return m ? Number(m[1]) : 15; };
  const blocoCaca = (src, v) => {
    const i = src.indexOf('const ' + v + " = require('../lib/checkout/magalu-caca').criarCacaMagalu({"), j = src.indexOf('\n});', i);
    assert.ok(i >= 0 && j > i, v + ': a montagem da caça não foi achada');
    return src.slice(i, j);
  };
  const vistas = {};
  for (const [nome, arq, v] of [['Girassol', 'girassol-backup-offline/gbo-app.js', '_cacaMgGir'], ['GOOD', 'good-checkout-offline/index.js', '_cacaMgGood'], ['AMB', 'amb-checkout-offline/index.js', '_cacaMgAmb']]) {
    const src = fs.readFileSync(path.join(raiz, arq), 'utf8'), bf = _BE.montagem(src);
    assert.ok(bf, nome + ': a montagem do backfill não foi achada');
    vistas[nome] = [reservaEm(blocoCaca(src, v)), reservaEm(bf)];
    assert.strictEqual(vistas[nome][0], vistas[nome][1], nome + ': a caça usa uma reserva (' + vistas[nome][0] + ') e o backfill outra (' + vistas[nome][1] + ')');
  }
  assert.deepStrictEqual(vistas, { Girassol: [15, 15], GOOD: [15, 15], AMB: [14.1, 14.1] }, 'as reservas de cada empresa');
  _fim = true;
  console.log('ok — caça da Magalu: mês sem alíquota usa a reserva da empresa (15, ou 14,1 na AMB — a mesma do backfill dela), contada e mostrada no estado; painel e tabela continuam valendo; reserva inválida derruba');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
