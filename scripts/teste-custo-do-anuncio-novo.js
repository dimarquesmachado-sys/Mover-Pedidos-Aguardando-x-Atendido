'use strict';
/* 30/12/2026 — O ANÚNCIO NOVO GANHA O CUSTO ANTES DA 1ª VENDA (lib/checkout/custo-sync). O K10G (2 × K5G) foi anunciado no Mercado Livre com o custo no Bling, e a aba Margem dizia "falta o custo do
   produto": a sincronização só perguntava pelo que já tinha vendido. A peça de produção, com um Bling de mentira. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { criar } = require('../lib/checkout/custo-sync'), L = require('../lib/ml-anuncios-leitura'), COMP = require('../lib/custo-composicao');
const dirs = [], ler = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } };
async function roda(o) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'custo-novo-')); dirs.push(d); const poe = (n, x) => { const a = path.join(d, n); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, typeof x === 'string' ? x : JSON.stringify(x)); };
  poe('_custos.json', o.custos || {}); poe('_conferidos.json', { p1: { itens: (o.vendidos || []).map((sku) => ({ sku })) } }); if (o.anuncios) poe(L.PASTA + '/2026-12-30.json', o.quebrada || { dia: '2026-12-30', anuncios: o.anuncios.map((skus, i) => ({ id: 'MLB' + i, skus })), tarifas: {}, pesos: {} });
  const pediu = [], falhas = [], produtos = { K10G: { id: 10, codigo: 'K10G', preco: 42.9, estrutura: { componentes: [{ produto: { id: 5, codigo: 'K5G' }, quantidade: 2 }] } }, K5G: { id: 5, codigo: 'K5G', preco: 24.9, fornecedor: { precoCusto: 6.33 } } }, G = { empresa: 'amb', CACHE_DIR: d, CONFERIDOS_FILE: path.join(d, '_conferidos.json'),
    _anotarFalhaCusto: (s) => falhas.push(s), _cst: { rodando: false }, _custoComp: COMP, _histCache: {}, _limparSkuInfo() {}, readJson: ler, writeJson: (a, x) => fs.writeFileSync(a, JSON.stringify(x)), registrarCustoVigente() {}, resolverDeParaSku: (s) => (o.depara || {})[s] || null, supaCfg: () => ({}), travaPesada: { renovar() {} },
    resolverProdutoPorSku: async (s) => { pediu.push(s); return { produto: produtos[s] || null }; }, blingGet: async (u) => { const p = Object.values(produtos).find((x) => u === '/produtos/' + x.id); return p ? { ok: true, data: { data: p } } : { ok: true, data: { data: [] } }; } };
  const st = global.setTimeout; global.setTimeout = (f, ms, ...a) => st(f, 0, ...a); try { await criar(G)(false); } finally { global.setTimeout = st; } return { pediu, falhas, custos: ler(path.join(d, '_custos.json'), {}) };
}
const DE_HOJE = { id: 5, custo: 6.33, ts: Date.now() };
(async () => {
  try {
    let r = await roda({ anuncios: [['K5G'], ['K10G'], ['K10G']], vendidos: ['K5G'], custos: { K5G: DE_HOJE } }); assert.deepStrictEqual([r.pediu, r.custos.K10G.custo, r.falhas], [['K10G'], 12.66, []], 'só o que falta, uma vez, e o kit pela composição');
    /* com variações, cada SKU; o vazio não vira pergunta */
    r = await roda({ anuncios: [['K10G', 'K5G'], [], ['', null, '  ']] }); assert.deepStrictEqual(r.pediu.sort(), ['K10G', 'K5G']);
    /* o mesmo SKU em outra caixa já está na fila (o das vendas manda) */
    r = await roda({ anuncios: [['k5g']], vendidos: ['K5G'] }); assert.deepStrictEqual(r.pediu, ['K5G']);
    /* o SKU antigo no anúncio segue o de-para, como o das vendas */
    r = await roda({ anuncios: [['VELHO']], depara: { VELHO: 'K5G' } }); assert.deepStrictEqual([r.pediu, r.custos.VELHO], [['K5G'], undefined]);
    /* sem foto, ou com ela estragada: a fila das vendas segue */
    for (const o of [{}, { anuncios: [['K10G']], quebrada: '{"dia":' }, { anuncios: [], quebrada: { anuncios: [null], tarifas: {}, pesos: {} } }]) { r = await roda(Object.assign({ vendidos: ['K5G'] }, o)); assert.deepStrictEqual(r.pediu, ['K5G']); }
  } finally { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); }
  console.log('ok — o anúncio novo do Mercado Livre entra na fila do custo antes da 1ª venda, uma vez só, e a fila das vendas não muda');
})().catch((e) => { console.error('FALHOU: ' + (e && e.stack || e)); process.exit(1); });
