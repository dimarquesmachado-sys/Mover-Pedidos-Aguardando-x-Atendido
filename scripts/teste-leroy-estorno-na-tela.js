'use strict';
/* 28/12/2026 — A VENDA QUE A LEROY ESTORNOU, NA BUSCA DE PEDIDO DO DASHBOARD (as três empresas).
   O histórico guarda junto, na `comissao`, o que a Leroy ficou da venda: a comissão e o dinheiro que ela devolveu ao cliente (lib/checkout/mirakl-extrato). Na conta aberta as duas coisas
   saem separadas, senão a tela diria "tarifa de 108%". Rota de produção (lib/checkout/historico) com o banco simulado, e a função da tela gerada de cada empresa. Pedidos inventados. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'leroy-est-')); process.env.ADMIN_KEY = 'chave-teste'; process.env.TIKTOK_CACHE_DIR = TMP; process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* já foi */ } });
let base = [];
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (u) => { const o = Number(new URL(u).searchParams.get('offset')) || 0, p = base.slice(o, o + 1000); return { ok: true, status: 200, json: async () => p, text: async () => JSON.stringify(p) }; } };
const { rotasHistorico } = require('../lib/checkout/historico'), M = require('../lib/checkout/mirakl-extrato'), T = require('./_tela-empresa');
const lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const venda = (o) => Object.assign({ numero_pedido: '1', numero_loja: 'E1-A', canal: 'leroy', data_venda: '2026-06-30', sku: 'LUSTRE', descricao: 'Lustre', quantidade: 1, uf: 'SP', valor_produto: 327.9, valor_nota: 352.82, custo: 161.2, comissao: 352.82, frete_vendedor: -5.82, imposto: 53.17, margem: -233.47, comissao_fonte: 'real', frete_fonte: 'estimado' }, o);
async function busca(empresa, q) {
  const cache = fs.mkdtempSync(path.join(TMP, empresa + '-')); fs.writeFileSync(path.join(cache, '_custos.json'), '{}'); fs.writeFileSync(path.join(cache, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-06': 15.07 } }));
  const h = rotasHistorico({ empresa, modulo: 'teste', validarSessao: () => null, supaCfg: () => ({ url: 'http://supa.test', key: 'k' }), CACHE_DIR: cache, CONFERIDOS_FILE: path.join(cache, 'conf.json'), readJson: lerJson, writeJson: () => {}, ehAdmin: () => true, blingGet: async () => ({}), nfDoPedido: async () => null, detalhePedido: async () => null, sleep: async () => {}, PAUSA_MS: 0,
    json: (res, st, b) => { res.body = b; }, histCache: {}, DEFAULT_ALIQ_BK: {}, aoPublicarSkusSemCusto: () => {} });
  const r = {}, url = '/teste/buscar-lucro?k=chave-teste&q=' + q; await h({ method: 'GET', headers: {}, url }, r, new URL('http://x' + url)); assert.ok(r.body && r.body.ok, JSON.stringify(r.body)); return JSON.parse(JSON.stringify(r.body.pedidos));
}
const dinheiro = (v) => 'R$ ' + Number(v).toFixed(2);
function conta(empresa, pedido) {
  const html = T.telaDaEmpresa(empresa === 'amb' ? 'ambtotal' : empresa), i = html.indexOf('function abrirPLHist(num){'), f = html.indexOf('async function abrirPL(id){', i); assert.ok(i > 0 && f > i, 'a conta aberta existe na tela da ' + empresa);
  const card = {}; new Function('window', '$', 'setaAberta', 'BRL', 'esc', 'const CFG = {}, aliqDe = () => 10;' + require('./_imposto-da-tela') + html.slice(i, f) + '\nabrirPLHist("1");')({ _bhHist: { 1: pedido } }, () => card, () => {}, dinheiro, (x) => String(x == null ? '' : x).replace(/</g, '&lt;'));
  return (card.innerHTML.match(/<tr>[\s\S]*?<\/tr>/g) || []).map((l) => l.replace(/<\/td><td[^>]*>/, ' = ').replace(/<[^>]+>/g, ''));
}
/* quem a busca mostra saindo da conta da tela (calcPL) e quem sai do histórico — a _bqRender de produção, com o resto da tela de mentira */
function quem(empresa, daTela, doHistorico) {
  const html = T.telaDaEmpresa(empresa === 'amb' ? 'ambtotal' : empresa), i = html.indexOf('function _bqRender(q, hits, hh, erroH){'), f = html.indexOf('function abrirPLHist(num){', i); assert.ok(i > 0 && f > i);
  const contas = [], win = {}, el = {}, fixo = { q: 'x', hits: daTela, hh: doHistorico, $: () => el, window: win, calcPL: (h) => { contas.push(h.id); return {}; }, SKUINFO: {}, abrirPL: () => {}, abrirPLHist: () => {} };
  const G = new Proxy(fixo, { has: (o, k) => typeof k === 'string' && !(k in globalThis) || k in o, get: (o, k) => (k in o ? o[k] : k === Symbol.unscopables ? undefined : () => '') });
  new Function('G', 'with (G) { ' + html.slice(i, f) + '\n_bqRender(q, hits, hh); }')(G); return { tela: contas, historico: Object.keys(win._bhHist) };
}
(async () => {
  for (const emp of ['girassol', 'good', 'amb']) {
    M._limpar(); M.registrar({ empresa: emp, guardado: () => ({ portais: { leroy: { pedidos: {} } }, estornadas: { 'E1-A': { portal: 'Leroy', estorno: 352.82, ficou: 352.82 } } }) });
    base = [venda()]; const [e] = await busca(emp, 'E1-A'); assert.deepStrictEqual([e.estornado, e.mc], [{ portal: 'Leroy', estorno: 352.82, ficou: 352.82 }, -233.47], emp);
    /* a venda recente também está na tela, com a conta de antes do estorno: na busca vale a do histórico, uma linha só; a sem estorno continua saindo da tela (Codex #2315) */
    const daTela = { id: 9, numero: '1', numero_loja: 'E1-A', marketplace: 'leroy', itens: [{ sku: 'LUSTRE', qtd: 1 }] }, outra = Object.assign({}, daTela, { id: 8, numero: '2', numero_loja: 'X-A' });
    assert.deepStrictEqual(quem(emp, [daTela, outra], [e]), { tela: [8], historico: ['1'] }); assert.deepStrictEqual(quem(emp, [daTela, outra], [Object.assign({}, e, { estornado: undefined })]), { tela: [9, 8], historico: [] }); assert.deepStrictEqual(quem(emp, [daTela], null), { tela: [9], historico: [] });
    assert.deepStrictEqual(quem(emp, [Object.assign({}, daTela, { numero_loja: 'OUTRA' })], [e]).tela, [9], 'o mesmo número com outra venda não é ela');
    let l = conta(emp, e); assert.ok(l.includes('🏪 Tarifa (−) = R$ 0.00') && l.includes('↩️ Leroy devolveu ao cliente (−) = R$ 352.82') && l.includes('💎 M.C. = R$ -233.47'), emp + ': ' + l.join(' | '));
    /* a comissão que ela cobrou de volta à parte continua sendo tarifa */
    l = conta(emp, Object.assign({}, e, { comissao: 129.2, estornado: { portal: 'Leroy', estorno: 109.49 } })); assert.ok(l.includes('🏪 Tarifa (−) = R$ 19.71'), l.join(' | '));
    base = [venda({ numero_loja: 'E2-A', comissao: 63.51, margem: 55.84 })]; const [s] = await busca(emp, 'E2-A'); assert.ok(!('estornado' in s), emp + ': a venda sem estorno não ganha o aviso'); l = conta(emp, s); assert.ok(l.includes('🏪 Tarifa (−) = R$ 63.51') && !l.some((x) => /devolveu ao cliente/.test(x)));
    /* refeita pelo Bling, com a comissão pura, até a próxima leitura do extrato: a tela não separa o que não está lá dentro */
    base = [venda({ comissao: 63.51, margem: 55.84 })]; const [r] = await busca(emp, 'E1-A'); assert.ok(!('estornado' in r), emp + ': refeita agora');
    base = [venda({ numero_loja: 'E2-A' })]; M._limpar(); const [n] = await busca(emp, 'E2-A'); assert.ok(!('estornado' in n), 'a empresa sem a Leroy');
  }
  console.log('✓ a venda que a Leroy estornou: na conta aberta, a tarifa e o que foi devolvido ao cliente saem separados — nas três');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
