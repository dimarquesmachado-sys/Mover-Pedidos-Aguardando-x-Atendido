'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* scripts/teste-canal-oficial-substitui.js — O CANAL OFICIAL SUBSTITUI O INFERIDO (22/12/2026 — auditoria do Codex de 12/2026,
   A043: "O canal inferido pode prevalecer sobre a identificação oficial recebida depois").
   Sem a loja na listagem, o número do pedido com hífen virava Amazon; quando o detalhe chegava com a loja OFICIAL (o mapa de
   lojas do Bling da empresa), a correção só rodava se o canal estivesse vazio ou "outro". O código de produção:
   A. lib/checkout/inferir-canal › definirCanal — a regra, com a origem guardada (`canal_fonte`) e a limpeza do que o canal
      antigo gravou;
   B. a venda do dia (lib/checkout/vendas-dia, a peça das três empresas): o caso da ficha — listagem sem loja com "LOJA-42",
      depois o detalhe dizendo Magalu; um pedido genuíno da Amazon; o registro antigo que troca de canal;
   C. a rota /completar-detalhes (lib/checkout/fabrica-rotas-painel), nas três empresas. */
const assert = require('assert');
const path = require('path');
const { inferirCanal, definirCanal, CAMPOS_DO_CANAL } = require('../lib/checkout/inferir-canal');
const { criarVendasSyncDaEmpresa } = require('../lib/checkout/vendas-dia');
const { criarRotasPainel } = require('../lib/checkout/fabrica-rotas-painel');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const LOJAS = { 1: 'ml', 2: 'shopee', 3: 'magalu', 4: 'amazon' };

/* ═══ A — a regra ═══ */
{ const r = (v, of, nl, inf) => { const t = definirCanal(v, of, nl, inf); return [v.marketplace, v.canal_fonte, t]; };
  assert.deepStrictEqual(r({}, null, 'LOJA-42'), ['amazon', 'inferido', false], 'sem a loja: o formato do número (hífen → Amazon), marcado como INFERIDO');
  assert.deepStrictEqual(r({ marketplace: 'amazon', canal_fonte: 'inferido' }, 'magalu', 'LOJA-42'), ['magalu', 'loja', true], 'o caso da ficha: a loja oficial substitui o inferido');
  assert.deepStrictEqual(r({ marketplace: 'amazon' }, 'magalu', 'LOJA-42'), ['magalu', 'loja', true], 'o registro antigo (sem a origem) também é corrigido pelo oficial');
  assert.deepStrictEqual(r({ marketplace: 'amazon', canal_fonte: 'inferido' }, 'amazon', '702-1-2'), ['amazon', 'loja', false], 'o oficial que confirma: mesma venda, agora CONFIRMADA');
  assert.deepStrictEqual(r({ marketplace: 'outro' }, 'shopee', 'X1'), ['shopee', 'loja', false], '"outro" → oficial não é troca de canal');
  assert.deepStrictEqual(r({ marketplace: 'magalu', canal_fonte: 'loja' }, null, 'LOJA-42'), ['magalu', 'loja', false], 'sem a loja na resposta, o canal confirmado NÃO volta a ser inferido');
  assert.deepStrictEqual(r({ marketplace: 'ml', canal_fonte: 'inferido' }, undefined, 'LOJA-42'), ['ml', 'inferido', false], 'sem a loja, o que já tinha fica');
  assert.deepStrictEqual(r({ marketplace: 'outro', canal_fonte: 'inferido' }, '', '2000012345678901'), ['ml', 'inferido', false], '"outro" sem a loja: tenta o formato de novo');
  assert.deepStrictEqual(r({}, null, 'qualquer', () => 'tiktok'), ['tiktok', 'inferido', false], 'usa a inferência que a empresa passou');
  assert.deepStrictEqual([definirCanal(null, 'ml'), definirCanal('x', 'ml')], [false, false], 'o que não é registro não estoura');
  /* trocou de canal: o que as fases do canal ANTIGO gravaram sai; o resto fica */
  const v = { id: 1, numero: 9, total: 50, it: [{ sku: 'S' }], taxa_mkt: 5, frete_mkt: 3, venda_em: '2026-12-22T10:00', det: 1, marketplace: 'ml', outro_campo: 'fica' };
  for (const c of CAMPOS_DO_CANAL) v[c] = 7;
  assert.strictEqual(definirCanal(v, 'shopee', 'X'), true);
  assert.deepStrictEqual(v, { id: 1, numero: 9, total: 50, it: [{ sku: 'S' }], taxa_mkt: 5, frete_mkt: 3, venda_em: '2026-12-22T10:00', det: 1, marketplace: 'shopee', outro_campo: 'fica', canal_fonte: 'loja' },
    'na troca, as métricas do canal antigo saem (as fases do canal certo refazem) e o resto do registro fica');
  const w = { marketplace: 'ml', tarifa_ml: 9, ml_real: 2 };
  definirCanal(w, 'ml', 'X');
  assert.deepStrictEqual(w, { marketplace: 'ml', tarifa_ml: 9, ml_real: 2, canal_fonte: 'loja' }, 'sem troca, nada é apagado');
  assert.ok(['tarifa_ml', 'ml_real', 'frete_ml', 'tarifa_shopee_v2', 'escrow_final', 'mag_fin', 'renda_canal'].every((c) => CAMPOS_DO_CANAL.includes(c)), 'a lista cobre ML, Shopee, Magalu e a renda do canal');
  assert.strictEqual(inferirCanal('LOJA-42'), 'amazon', 'a inferência segue a mesma (hífen → Amazon)'); }

(async () => {
  /* ═══ B — a venda do dia (a peça), o caso da ficha ═══ */
  const hoje = new Date().toISOString().slice(0, 10);
  const disco = { '/c/conferidos.json': {}, '/c/_vendas_dia.json': {
    /* um registro antigo, do tempo sem a origem: estava como ML, com as métricas do ML; a loja diz Shopee */
    605: { id: 605, numero: 9605, numero_loja: '2000019000000605', marketplace: 'ml', data: hoje, total: 70, det: 1, it: [{ sku: 'K', qtd: 1 }], tarifa_ml: 9, frete_ml: 5, ml_real: 2, renda_canal: 40, taxa_mkt: 6 } } };
  let detalheNoAr = false;
  const LISTA = [
    { id: 601, numero: 9601, numeroLoja: 'LOJA-42', data: hoje, total: 100, situacao: { id: 6 }, contato: { nome: 'A' } },                       /* sem a loja: vira Amazon por inferência */
    { id: 602, numero: 9602, numeroLoja: '702-1111111-2222222', data: hoje, total: 90, situacao: { id: 6 }, contato: { nome: 'B' } },           /* Amazon de verdade, sem a loja na lista */
    { id: 603, numero: 9603, numeroLoja: 'XPTO9', data: hoje, total: 80, situacao: { id: 6 }, contato: { nome: 'C' } },                         /* nunca vem a loja */
    { id: 604, numero: 9604, numeroLoja: '2000019000000604', data: hoje, total: 60, loja: { id: 1 }, situacao: { id: 6 }, contato: { nome: 'D' } },   /* a loja já na lista */
    { id: 605, numero: 9605, numeroLoja: '2000019000000605', data: hoje, total: 70, loja: { id: 2 }, situacao: { id: 6 }, contato: { nome: 'E' } } ];
  const LOJA_DO_DETALHE = { 601: 3, 602: 4, 603: null, 604: 1 };
  const d = { CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conferidos.json', LOJA_MKT: LOJAS, path, _vsy: {}, _inferCanal: inferirCanal,
    readJson: (p, def) => (p in disco ? JSON.parse(JSON.stringify(disco[p])) : def), writeJson: (p, v) => { disco[p] = JSON.parse(JSON.stringify(v)); return true; },
    blingGet: async (u) => {
      if (/^\/pedidos\/vendas\?/.test(u)) return /pagina=1&/.test(u) ? { ok: true, data: { data: LISTA } } : { ok: true, data: { data: [] } };
      const m = /^\/pedidos\/vendas\/(\d+)$/.exec(u);
      if (m && detalheNoAr) { const id = Number(m[1]), lj = LOJA_DO_DETALHE[id];
        return { ok: true, data: { data: Object.assign({ id, itens: [{ codigo: 'SKU' + id, quantidade: 1, valor: 50, descricao: 'X' }], taxas: { taxaComissao: 16, custoFrete: 4 } }, lj ? { loja: { id: lj } } : {}) } }; }
      return { ok: false, status: 503, data: null }; },
    json: () => {}, _faseDireta: async () => {}, pescarDadosML: async () => null, buscarDevolucoesML: async () => [], nfDoPedido: async () => null, magaluFreteProvisorio: async () => null, magaluFreteSkuGravar: () => {} };
  const vs = criarVendasSyncDaEmpresa('girassol', { mlTokenManager: () => ({ garantirTokenML: async () => 'tk' }), deps: () => d, fetch: async () => ({ ok: false, status: 404, json: async () => null, text: async () => '' }) });
  const logReal = console.log; console.log = () => {};
  const canais = () => { const o = {}; for (const [k, v] of Object.entries(disco['/c/_vendas_dia.json'])) o[k] = [v.marketplace, v.canal_fonte]; return o; };
  try {
    await vs();   /* 1ª rodada: só a LISTAGEM responde (o detalhe está fora do ar) */
    assert.deepStrictEqual(canais(), { 601: ['amazon', 'inferido'], 602: ['amazon', 'inferido'], 603: ['shopee', 'inferido'], 604: ['ml', 'loja'], 605: ['shopee', 'loja'] },
      'antes do detalhe: sem a loja, o canal é o INFERIDO (e marcado assim); com a loja na lista, o oficial');
    let v605 = disco['/c/_vendas_dia.json']['605'];
    assert.deepStrictEqual([v605.tarifa_ml, v605.frete_ml, v605.ml_real, v605.renda_canal, v605.taxa_mkt, v605.it, v605.total], [undefined, undefined, undefined, undefined, 6, [{ sku: 'K', qtd: 1 }], 70],
      'o registro antigo que era "ML" e a loja diz Shopee: troca de canal e as métricas do ML saem (o resto fica)');
    assert.strictEqual(disco['/c/_vendas_dia.json']['601'].taxa_mkt, undefined, 'antes do detalhe, sem tarifa');
    detalheNoAr = true;
    await vs();   /* 2ª rodada: o detalhe chega com a loja oficial */
    assert.deepStrictEqual(canais(), { 601: ['magalu', 'loja'], 602: ['amazon', 'loja'], 603: ['shopee', 'inferido'], 604: ['ml', 'loja'], 605: ['shopee', 'loja'] },
      'depois do detalhe: LOJA-42 é do MAGALU (o oficial substituiu a inferência); a Amazon genuína segue Amazon, agora confirmada; a que nunca traz a loja segue inferida');
    const v601 = disco['/c/_vendas_dia.json']['601'];
    assert.deepStrictEqual([v601.taxa_mkt, v601.frete_mkt, v601.det, v601.it.length], [16, 4, 1, 1], 'e a tarifa/frete do detalhe ficam na venda já no canal certo');
    await vs();   /* 3ª rodada: a listagem (sem a loja) NÃO desfaz o canal confirmado */
    assert.deepStrictEqual(canais()['601'], ['magalu', 'loja'], 'a listagem seguinte, de novo sem a loja, não volta o pedido pra Amazon');
  } finally { console.log = logReal; }

  /* ═══ C — a rota /completar-detalhes, na fábrica de verdade, nas três ═══ */
  process.env.ADMIN_KEY = 'k';
  for (const [empresa, prefixo] of [['girassol', '/girassol-backup-offline'], ['amb', '/amb-checkout-offline'], ['good', '/good-checkout-offline']]) {
    const FV = path.join('/tmp/_canal_' + empresa, '_vendas_dia.json');
    const arq = { [FV]: {
      701: { id: 701, numero: 9701, numero_loja: 'LOJA-42', marketplace: 'amazon', canal_fonte: 'inferido', data: hoje, total: 100 },
      702: { id: 702, numero: 9702, numero_loja: '702-1111111-2222222', marketplace: 'amazon', data: hoje, total: 90 },
      703: { id: 703, numero: 9703, numero_loja: null, data: hoje, total: 80 } } };
    let resp = null;
    const pecas = { json: (res, code, body) => { resp = { code, body }; }, lerChaveAdmin: () => 'k', validarSessao: () => null, readJson: (a, pad) => (a in arq ? JSON.parse(JSON.stringify(arq[a])) : pad), writeJson: (a, v) => { arq[a] = JSON.parse(JSON.stringify(v)); },
      CACHE_DIR: '/tmp/_canal_' + empresa, fsx: require('fs'), pathx: path, ehAdmin: () => true, readBody: async () => ({}), estadoRotinas: { custo: {}, vendas: {} }, travaPesada: { quemEsta: () => null }, _urlStatus: () => '', _inferCanal: inferirCanal,
      LOJA_MKT: LOJAS, CONFERIDOS_FILE: '/tmp/_canal_c.json', primeiraImagem: () => null, supaCfg: () => null,
      blingGet: async (c) => { const id = Number(c.split('/').pop()); return { ok: true, data: { data: Object.assign({ id, numeroPedidoLoja: id === 703 ? 'ABC-9' : undefined, itens: [], taxas: {} }, id === 701 ? { loja: { id: 3 } } : id === 702 ? { loja: { id: 4 } } : {}) } }; } };
    const rot = criarRotasPainel({ empresa, prefixo, nomeEmpresa: empresa.toUpperCase(), pecas });
    const u = new URL('http://h' + prefixo + '/completar-detalhes?de=' + hoje + '&ate=' + hoje);
    const t = await rot({ method: 'GET', headers: {} }, {}, prefixo + '/completar-detalhes', 'GET', u);
    assert.deepStrictEqual([t, resp && resp.code, resp && resp.body && resp.body.feitos], [true, 200, 3], empresa + ': a rota completou os três: ' + JSON.stringify(resp));
    const g = arq[FV];
    assert.deepStrictEqual([[g[701].marketplace, g[701].canal_fonte], [g[702].marketplace, g[702].canal_fonte], [g[703].marketplace, g[703].canal_fonte]], [['magalu', 'loja'], ['amazon', 'loja'], ['amazon', 'inferido']],
      empresa + ': /completar-detalhes — o oficial do detalhe substitui o inferido; sem a loja, o formato do número (marcado inferido)');
  }

  _fim = true;
  console.log('ok — o canal oficial (a loja do Bling) substitui o inferido: a regra, a venda do dia (LOJA-42 → Magalu depois do detalhe; a Amazon genuína segue) e a rota /completar-detalhes nas três; a origem fica guardada e a troca limpa as métricas do canal antigo');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
