'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* scripts/teste-canario-pagina-incompleta.js — PÁGINA INCOMPLETA NÃO É O FIM DAS VENDAS (22/12/2026 — auditoria do Codex de
   12/2026, A050: "O canário aceita páginas incompletas como fim das vendas").
   O canário compara as vendas do marketplace com o Bling. Uma página que não diz onde as vendas acabam (a Shopee com "tem mais"
   e sem cursor; o TikTok com sucesso e sem a coleção; o ML sem o total, ou com página vazia antes do total) encerrava a coleta
   como se fosse o fim — a venda da parte omitida nunca era cobrada, o resultado saía "limpo" e baixava o alerta anterior.
   O código de produção: os adaptadores (lib/checkout/canario-empresa › listarNoMarketplace), o comparador
   (lib/canario-marketplace › conferir) e o registro da pendência (lib/canario-conserto › consertar). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { criarCanarioDaEmpresa } = require('../lib/checkout/canario-empresa');
const { conferir } = require('../lib/canario-marketplace');
const CC = require('../lib/canario-conserto');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const DE = 1760000000, ATE = 1760086400;
const resp = (corpo, st) => ({ ok: (st || 200) === 200, status: st || 200, json: async () => corpo });

(async () => {
  const salvo = process.env.SHOPEE_SYNC_KEY; process.env.SHOPEE_SYNC_KEY = 'k';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'can-inc-'));
  /* o canário da Girassol com Shopee, TikTok e ML de mentira; cada teste diz o que cada página responde */
  const montar = (o) => criarCanarioDaEmpresa('girassol', { deps: () => ({ blingGet: async () => ({ ok: true, data: { data: [] } }), LOJA_MKT: { 1: 'ml', 2: 'shopee', 3: 'tiktok' }, irmasDoPack: async () => [], CACHE_DIR: dir,
    pedirAoSync: async (op, a) => ({ ok: true, dados: { resposta: Object.assign({ response: o.shopee(a.q) }, o.junto) } }),
    fetch: async (u) => (/users\/me/.test(u) ? resp({ id: 9 }) : resp(o.ml(Number((/offset=(\d+)/.exec(u) || [])[1] || 0)))) }),
    mlTokenManager: () => ({ garantirTokenML: async () => 'TK' }), importarPedido: () => ({}),
    tiktokOAuth: () => ({ lerToken: () => ({ access_token: 'x' }), chamar: async (p, q) => ({ ok: true, corpo: { code: 0, data: o.tiktok(q.page_token || '') } }) }) });
  const SH = (n) => ({ order_sn: 'SN' + n, order_status: 'READY_TO_SHIP' }), TK = (n) => ({ id: 'T' + n, status: 'AWAITING_SHIPMENT' });
  const ML = (n) => ({ id: 2000000000000000 + n, status: 'paid', date_created: new Date((DE + 100) * 1000).toISOString() });
  const BOM = { shopee: () => ({ order_list: [SH(1)], more: false }), tiktok: () => ({ orders: [TK(1)], next_page_token: '' }), ml: () => ({ results: [ML(1)], paging: { total: 1 } }) };
  const de = (canal, parte) => montar(Object.assign({}, BOM, parte)).listarNoMarketplace(canal, DE, ATE);
  const inc = (r, re, nome) => assert.ok(r && r.incompleto === true && re.test(r.motivo), nome + ': tinha que ser coleta INCOMPLETA: ' + JSON.stringify(r));

  /* ═══ controle: a leitura conclusiva segue devolvendo a lista ═══ */
  assert.deepStrictEqual(await de('shopee', {}), ['SN1'], 'Shopee: a página boa');
  assert.deepStrictEqual(await de('tiktok', {}), ['T1'], 'TikTok: a página boa');
  assert.deepStrictEqual((await de('ml', {})).map((x) => x.id), ['2000000000000001'], 'ML: a página boa');
  /* vazio CONCLUSIVO continua sendo vazio (não vira "incompleto" à toa) */
  assert.deepStrictEqual(await de('shopee', { shopee: () => ({ order_list: [], more: false }) }), [], 'Shopee sem pedidos, dito: vazio');
  assert.deepStrictEqual(await de('shopee', { shopee: () => ({ more: false }) }), [], 'Shopee sem a lista e sem "mais": vazio');
  assert.deepStrictEqual(await de('tiktok', { tiktok: () => ({ orders: [], next_page_token: '' }) }), [], 'TikTok com a lista vazia: vazio');
  assert.deepStrictEqual(await de('tiktok', { tiktok: () => ({ total_count: 0 }) }), [], 'TikTok sem a coleção mas dizendo total 0: vazio');
  assert.deepStrictEqual(await de('ml', { ml: () => ({ results: [], paging: { total: 0 } }) }), [], 'ML com total 0: vazio');
  /* a paginação inteira continua indo até o fim */
  assert.deepStrictEqual(await de('shopee', { shopee: (q) => (/cursor=/.test(q) ? { order_list: [SH(2)], more: false } : { order_list: [SH(1)], more: true, next_cursor: 'c2' }) }), ['SN1', 'SN2'], 'Shopee: duas páginas');
  assert.deepStrictEqual(await de('tiktok', { tiktok: (pt) => (pt ? { orders: [TK(2)], next_page_token: '' } : { orders: [TK(1)], next_page_token: 'p2' }) }), ['T1', 'T2'], 'TikTok: duas páginas');
  assert.deepStrictEqual((await de('ml', { ml: (off) => ({ results: off === 0 ? Array.from({ length: 50 }, (_, i) => ML(i + 1)) : [ML(51)], paging: { total: 51 } }) })).length, 51, 'ML: duas páginas');

  /* ═══ o caso da ficha, por adaptador: a venda faltante está na parte OMITIDA ═══ */
  inc(await de('shopee', { shopee: () => ({ order_list: [SH(1)], more: true }) }), /mais pedidos e não mandou o cursor/, 'Shopee: "tem mais" sem cursor');
  inc(await de('shopee', { shopee: () => ({ order_list: [SH(1)], more: true, next_cursor: '' }) }), /não mandou o cursor/, 'Shopee: "tem mais" com cursor vazio');
  inc(await de('shopee', { shopee: () => ({ order_list: { a: 1 }, more: false }) }), /não é lista/, 'Shopee: a lista que não é lista');
  /* (29/12) no pico das campanhas a Shopee manda a lista atrasada, ou só o aviso */
  const AVISO = 'Search result might be outdated. Query v2.order.get_shipment_list for more up-to-date information', V = /pode estar atrasada/;
  inc(await de('shopee', { shopee: () => ({ order_list: [], more: false }), junto: { warning: AVISO } }), V, 'Shopee: vazia com o aviso não é "nenhuma venda"');
  inc(await de('shopee', { junto: { warning: AVISO } }), V, 'Shopee: a lista atrasada');
  inc(await de('shopee', { shopee: () => undefined, junto: { warning: AVISO } }), V, 'Shopee: só o aviso');
  inc(await de('shopee', { shopee: () => ({ order_list: [SH(1)], more: false, warning: AVISO }) }), V, 'Shopee: o aviso dentro da resposta');
  for (const warning of ['', null, [], 'The field x is deprecated']) assert.deepStrictEqual(await de('shopee', { junto: { warning } }), ['SN1'], 'Shopee: outro aviso não muda nada');
  inc(await de('tiktok', { tiktok: () => ({}) }), /sem a lista de pedidos/, 'TikTok: sucesso sem a coleção e sem o total');
  inc(await de('tiktok', { tiktok: () => ({ total_count: 3 }) }), /sem a lista de pedidos \(e diz que há 3\)/, 'TikTok: sem a coleção e total 3');
  inc(await de('tiktok', { tiktok: () => ({ orders: 'x', next_page_token: '' }) }), /sem a lista/, 'TikTok: a coleção que não é lista');
  inc(await de('tiktok', { tiktok: (pt) => (pt ? {} : { orders: [TK(1)], next_page_token: 'p2' }) }), /sem a lista/, 'TikTok: a 2ª página sem a coleção');
  inc(await de('ml', { ml: () => ({ results: [ML(1)] }) }), /sem o total/, 'ML: sem o paging');
  inc(await de('ml', { ml: () => ({ results: [ML(1)], paging: {} }) }), /sem o total/, 'ML: paging sem o total');
  inc(await de('ml', { ml: () => ({ results: [ML(1)], paging: { total: 'muitos' } }) }), /sem o total/, 'ML: total ilegível');
  inc(await de('ml', { ml: () => ({ paging: { total: 5 } }) }), /sem a lista/, 'ML: sem a lista da página');
  inc(await de('ml', { ml: () => ({ results: [], paging: { total: 5 } }) }), /página vazia antes de chegar ao total \(0 de 5\)/, 'ML: página vazia com total 5');
  inc(await de('ml', { ml: (off) => ({ results: off === 0 ? Array.from({ length: 50 }, (_, i) => ML(i + 1)) : [], paging: { total: 80 } }) }), /página vazia antes de chegar ao total \(50 de 80\)/, 'ML: a 2ª página vazia antes do total');

  /* ═══ no comparador: canal de coleta incompleta fica NÃO VERIFICADO — nunca "limpo" ═══ */
  const can = montar(Object.assign({}, BOM, { shopee: () => ({ order_list: [SH(1)], more: true }) }));
  const res = await conferir({ empresa: 'girassol', listarNoBling: async () => ({ shopee: new Set(['SN1']), tiktok: new Set(['T1']), ml: new Set(['2000000000000001']) }), listarNoMarketplace: can.listarNoMarketplace }, 1, ['shopee', 'tiktok']);
  assert.deepStrictEqual([res.ok, res.nao_verificados, res.por_canal.shopee.verificado, /TRUNCADA \(a Shopee avisou que há mais pedidos/.test(res.por_canal.shopee.erro), (res.alertas || []).length],
    [true, ['shopee'], false, true, 0], 'a Shopee incompleta: não verificada (e sem alerta inventado): ' + JSON.stringify(res.por_canal.shopee));
  /* ... e a pendência anterior PERMANECE: o conserto não grava "resolvido" em cima de leitura inconclusiva */
  const dirC = fs.mkdtempSync(path.join(os.tmpdir(), 'can-inc-c-'));
  fs.writeFileSync(path.join(dirC, '_canario_conserto.json'), JSON.stringify([{ em: '2026-12-21T05:00:00.000Z', tentou: 0, criados: [], pulados: [], erros: [], nao_automatico: [{ canal: 'shopee', faltando: 28, motivo: 'grave' }] }]));
  assert.ok(CC.pendencia(CC.historico(dirC, 1)[0]), 'o cenário tem uma pendência anterior');
  await CC.consertar(res, { cacheDir: dirC });
  const h = CC.historico(dirC, 5);
  assert.ok(CC.pendencia(h[0]) && !h.some((x) => x.resolvido), 'com a Shopee de coleta incompleta, o aviso anterior NÃO é baixado: ' + JSON.stringify(h));
  /* controle: a leitura conclusiva e limpa baixa */
  const limpo = await conferir({ empresa: 'girassol', listarNoBling: async () => ({ shopee: new Set(['SN1']), tiktok: new Set(['T1']) }), listarNoMarketplace: montar(BOM).listarNoMarketplace }, 1, ['shopee', 'tiktok']);
  assert.deepStrictEqual([limpo.nao_verificados, (limpo.alertas || []).length], [[], 0], 'controle: tudo lido e batendo');
  await CC.consertar(limpo, { cacheDir: dirC });
  assert.ok(CC.historico(dirC, 1)[0].resolvido === true, 'controle: a leitura conclusiva e limpa baixa a pendência');

  if (salvo === undefined) delete process.env.SHOPEE_SYNC_KEY; else process.env.SHOPEE_SYNC_KEY = salvo;
  for (const d of [dir, dirC]) fs.rmSync(d, { recursive: true, force: true });
  _fim = true;
  console.log('ok — canário: página incompleta (Shopee "tem mais" sem cursor, TikTok sem a coleção, ML sem o total ou vazia antes do total) é coleta INCOMPLETA — o canal fica não verificado e a pendência anterior permanece; o vazio conclusivo segue vazio');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
