'use strict';
/* 02/01/2027 — O MOTOBOY DA VENDA AINDA NÃO BIPADA (caso real: Girassol, 270101DX9QTCTP, Shopee Entrega Direta). A Shopee deposita uma ajuda de frete e a loja paga o motoboy.
   A lista do dia somava a ajuda (que vem no repasse) e não descontava o motoboy: o lucro saía maior que o do histórico. Prova, com o código de produção:
   1) a venda do dia guarda a entrega do pedido, pelo classificador do checkout (da empresa); a que já estava guardada sem ela é acertada, sem gastar cota quando o checkout tem a foto do
      pedido; 2) a linha da tela sai com o motoboy, o serviço do ML continua mandando no ML, e a conta fecha com a do histórico. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../lib/checkout/comum'), { criarVendasSyncDaEmpresa } = require('../lib/checkout/vendas-dia'), raiz = path.join(__dirname, '..');
const hoje = new Date().toISOString().slice(0, 10);

async function dia(emp, pedidos, disco, rodadas) {
  const d0 = Object.assign({ }, disco), bling = [], pasta = '/c/' + emp, le = (p, x) => (p in d0 ? JSON.parse(JSON.stringify(d0[p])) : x);
  const deps = { CACHE_DIR: pasta, CONFERIDOS_FILE: pasta + '/conferidos.json', LOJA_MKT: { 1: 'ml', 2: 'shopee', 3: 'magalu' }, path, _vsy: {}, _inferCanal: () => 'outro', readJson: le, writeJson: (p, v) => { d0[p] = JSON.parse(JSON.stringify(v)); return true; },
    json: () => {}, _faseDireta: async () => {}, pescarDadosML: async () => null, buscarDevolucoesML: async () => [], nfDoPedido: async () => null, magaluFreteProvisorio: async () => null, magaluFreteSkuGravar: () => {},
    blingGet: async (u) => { if (/^\/pedidos\/vendas\?/.test(u)) return { ok: true, data: { data: /pagina=1&/.test(u) ? pedidos.map((p) => ({ id: p.id, numero: p.id + 1000, numeroLoja: 'N' + p.id, data: hoje, total: 50, loja: { id: p.loja || 2 }, situacao: { id: 6 } })) : [] } };
      const id = Number(u.split('/').pop()), p = pedidos.find((x) => x.id === id); bling.push(id); if (!p || p.caiu) return { ok: false, status: 429, data: null };
      return { ok: true, data: { data: { id, loja: { id: p.loja || 2 }, itens: [{ codigo: 'S', quantidade: 1, valor: 50 }], transporte: p.transporte } } }; } };
  const antes = global.setTimeout; global.setTimeout = (f, ms, ...a) => antes(f, 0, ...a);
  try { const vs = criarVendasSyncDaEmpresa(emp, { mlTokenManager: () => ({ garantirTokenML: async () => null }), deps: () => deps, fetch: async () => ({ ok: false, status: 404, json: async () => null, text: async () => '' }) }); for (let i = 0; i < (rodadas || 1); i++) await vs(); } finally { global.setTimeout = antes; }
  const v = d0[pasta + '/_vendas_dia.json']; return { v, bling, e: (id) => v[id] && [v[id].servico, v[id].flex] };
}
const vol = (servico) => ({ volumes: [{ servico }] });

(async () => {
  /* ═══ 1. o classificador é o do checkout, por empresa ═══ */
  const salvo = process.env.SHOPEE_LOGISTICA_FLEX_EMPRESAS; process.env.SHOPEE_LOGISTICA_FLEX_EMPRESAS = 'good';
  for (const [dir, s, r] of [['/x/girassol', 'Shopee Entrega Direta', true], ['/x/girassol', 'Logistica Shopee', false], ['/x/good/', 'LOGISTICA SHOPEE', true], ['/x/amb', 'Mercado Envios Flex', true], ['/x/amb', 'Vapt', true], ['/x/amb', 'Shopee Xpress', false], ['/x/amb', '', false], ['/x/amb', null, false], ['', 'Entrega Local', true]]) assert.strictEqual(C.flexDaEmpresa(dir)(s), r, dir + ' ' + s);
  { const base = Object.assign({}, require('../girassol-backup-offline/base'), { CACHE_DIR: '/x/good' }); assert.strictEqual(C.criar({ tag: 'T', base }).ehFlex('Logistica Shopee'), true, 'o checkout usa o mesmo'); }

  /* ═══ 2. a venda do dia guarda a entrega ═══ */
  const g = await dia('girassol', [{ id: 1, transporte: vol('Shopee Entrega Direta') }, { id: 2, transporte: vol('Shopee Xpress') }, { id: 3, transporte: { servico: 'Entrega Direta' } }, { id: 4, transporte: vol('Logistica Shopee') }, { id: 5 }, { id: 6, caiu: true }], {}, 2);
  assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map(g.e), [['Shopee Entrega Direta', 1], ['Shopee Xpress', 0], ['Entrega Direta', 1], ['Logistica Shopee', 0], ['', 0], [undefined, undefined]]);
  assert.deepStrictEqual(g.bling, [6, 5, 4, 3, 2, 1, 6], 'cada pedido é lido uma vez; só o que não respondeu volta');
  assert.deepStrictEqual((await dia('good', [{ id: 1, transporte: vol('Logistica Shopee') }], {})).e(1), ['Logistica Shopee', 1], 'na GOOD a Logística Shopee é motoboy');
  /* a que já estava guardada (antes disto) é acertada: pela foto do checkout sem ir ao Bling, ou relendo uma vez */
  const velha = (id, x) => Object.assign({ id, numero: id + 1000, numero_loja: 'N' + id, data: hoje, marketplace: 'shopee', det: 1, it: [], total: 50 }, x);
  const a = await dia('amb', [{ id: 1 }, { id: 2, transporte: vol('Shopee Entrega Direta') }, { id: 3, transporte: vol('Shopee Entrega Direta') }, { id: 4 }, { id: 5 }], { '/c/amb/_vendas_dia.json': { 1: velha(1), 2: velha(2), 3: velha(3), 4: velha(4, { servico: '', flex: 0 }), 5: velha(5, { servico: 'Vapt', flex: 1 }) },
    '/c/amb/1/pedido.json': { servico: 'Shopee Entrega Direta' }, '/c/amb/4/pedido.json': { servico: 'Shopee Entrega Direta' }, '/c/amb/5/pedido.json': { servico: 'Outro' }, '/c/amb/conferidos.json': { 3: { numero: 1003 } } }, 2);
  assert.deepStrictEqual([1, 2, 3, 4, 5].map(a.e), [['Shopee Entrega Direta', 1], ['Shopee Entrega Direta', 1], [undefined, undefined], ['Shopee Entrega Direta', 1], ['Vapt', 1]], 'foto do checkout; releitura; a bipada não precisa; a que veio vazia se acerta pela foto; a já sabida não muda');
  assert.deepStrictEqual(a.bling, [2], 'só a que o checkout não tem vai ao Bling, uma vez');
  if (salvo === undefined) delete process.env.SHOPEE_LOGISTICA_FLEX_EMPRESAS; else process.env.SHOPEE_LOGISTICA_FLEX_EMPRESAS = salvo;

  /* ═══ 3. a linha da tela, e a conta ═══ */
  const html = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/dashboard.html'), 'utf8'), i = html.indexOf("const _FORA_DA_LINHA = ["), j = html.indexOf('\n  }));', i); assert.ok(i > 0 && j > i);
  const linhas = (VENDAS) => new Function('VENDAS', '_nums', '_nljs', 'let SINT;\n' + html.slice(i, j) + '\n  }));\nreturn SINT;')(VENDAS, new Set(), new Set());
  const base = { id: 1, numero: 7, numero_loja: 'N', data: '2026-12-10', total: 90, it: [{ sku: 'S', qtd: 2, vt: 100, custo: 20 }], taxa_mkt: null };
  const L = linhas([Object.assign({}, base, { marketplace: 'shopee', servico: 'Shopee Entrega Direta', flex: 1 }), Object.assign({}, base, { marketplace: 'shopee', flex: 0 }), Object.assign({}, base, { marketplace: 'shopee' }),
    Object.assign({}, base, { marketplace: 'ml', logistica_ml: 'self_service', flex: 0 }), Object.assign({}, base, { marketplace: 'ml', logistica_ml: 'cross_docking', flex: 1 }), Object.assign({}, base, { marketplace: 'ml', flex: 1 })]);
  assert.deepStrictEqual(L.map((x) => x.flex), [1, 0, 0, 1, 0, 1], 'fora do ML, a entrega do pedido; no ML, o que o ML diz (sem ele dizer, a do pedido)');
  const { tela } = require('./_analise-na-tela');
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    /* produtos 100, nota 90 (a Shopee bancou 10), tarifa 30, ajuda de frete 8 → repasse 78; imposto 10% de 90 = 9; custo 40; motoboy 9 */
    const venda = Object.assign({}, L[0], { valor: 90, vprod_nf: null, renda_canal: 78, tarifa_ml: 30, flex: 1 }), t = tela(emp, [venda]), P = t.conta(venda), Q = t.conta(Object.assign({}, venda, { flex: 0 }));
    assert.deepStrictEqual([P.frV, P.frFonte, Math.round(P.mc * 100) / 100], [9, 'flex', 20], emp + ': repasse 78 − imposto 9 − custo 40 − motoboy 9'); assert.strictEqual(Math.round(Q.mc * 100) / 100, 29, 'sem saber da entrega, R$ 9 a mais');
    assert.strictEqual(Math.round(P.mc * 100) / 100, 100 - 9 - 40 - 30 - (9 - 8), 'a mesma conta do histórico: produtos − imposto − custo − tarifa − (motoboy − ajuda)');
  }
  console.log('ok — a venda ainda não bipada desconta o motoboy da Entrega Direta: a lista do dia dá o mesmo lucro do histórico');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
