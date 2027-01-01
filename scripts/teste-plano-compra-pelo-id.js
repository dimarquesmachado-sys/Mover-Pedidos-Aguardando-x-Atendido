'use strict';
/* scripts/teste-plano-compra-pelo-id.js — 01/01/2027 — O PLANO DE COMPRA CASA O QUE ESTÁ A CAMINHO PELO PRODUTO, NÃO PELO TEXTO DO CÓDIGO (auditoria
   do GPT, GD06). O produto 5 trocou de ANTIGO pra NOVO; precisa de 30, tem 8 e vêm 12: faltam 10.
     A  a peça (lib/checkout/compras-a-caminho › itensACaminho e doProduto);
     B  a rota /plano-compra de produção, nas três empresas: comprou no código antigo; no novo; recebeu parte; o código reaproveitado por outro
        produto que se sabe qual é (não desconta) e por um cadastro que não se sabe (não sugere, pede pra conferir); o item do pedido sem o id; o
        mesmo id em empresas diferentes não se mistura;
     C  a tela e a planilha dizem o que conferir. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.exitCode = 1;
let _fim = false;
process.on('exit', () => { if (!_fim) { console.error('✗ teste-plano-compra-pelo-id: terminou sem chegar ao fim'); process.exitCode = 1; } });
const MP = require('../lib/checkout/plano-compra-mesmo-produto');
const AC = require('../lib/checkout/compras-a-caminho'), PP = require('../lib/checkout/plano-compra-periodo');
const { criarRotasPainel } = require('../lib/checkout/fabrica-rotas-painel'), { scriptDoPlano } = require('../lib/checkout/painel-plano-compra');
const I = (id, codigo, quantidade, nf) => ({ quantidade, produto: Object.assign({}, id === undefined ? {} : { id }, codigo === undefined ? {} : { codigo }), notaFiscal: { id: 0, quantidade: nf || 0 } });
const PD = (numero, itens, valor, prev) => ({ id: numero, numero, dataPrevista: prev === undefined ? '2027-03-10' : prev, situacao: { id: 28, valor: valor || 0 }, itens });

(async () => {
  /* ═══ A ═══ */
  const itens = AC.itensACaminho([PD(1, [I(5, ' ANTIGO ', 12, 2), I(0, 'NOVO', 3), I('7', 'X', 4), I(5, undefined, 1), I(5, 'NOVO', 2, 2)]), PD(2, [I(900, 'NOVO', 9)], 3, ''), PD(3, [I(5, 'NOVO', 99)], 1), null]);
  assert.deepStrictEqual(itens.map((x) => [x.id, x.codigo, x.qtd, x.numero]), [['5', 'ANTIGO', 10, 1], [null, 'NOVO', 3, 1], ['7', 'X', 4, 1], ['5', '', 1, 1], ['900', 'NOVO', 9, 2]], 'A — o que falta chegar, um a um (o já recebido e o pedido atendido, não)');
  const de = (o) => { const r = AC.doProduto({ itens }, Object.assign({ hoje: '2027-01-01' }, o)); return [r.ac && r.ac.qtd, r.conferir, r.usados.length]; };
  assert.deepStrictEqual(de({ id: 5, codigos: ['NOVO', 'ANTIGO'] }), [14, { qtd: 9, pedidos: [2] }, 4], 'o id dele (com qualquer código, e sem código), e o sem id pelo código; o outro cadastro: conferir');
  assert.deepStrictEqual(de({ id: 5, codigos: ['NOVO'], donoDe: (id) => (id === '900' ? 'OUTRO' : undefined) }), [14, null, 3], 'sabendo de quem é o outro id: é do outro');
  assert.deepStrictEqual(de({ id: 8, codigos: ['Z'] }), [null, null, 0]);
  assert.deepStrictEqual(de({ id: null, codigos: ['NOVO'] }), [12, null, 2], 'sem o id do produto, vale o código, como antes');
  /* (Codex #2745) o código que era dele e ninguém confirmou: o item sem id não é descontado nem ignorado */
  assert.deepStrictEqual([de({ id: 5, codigos: ['ANTIGO'], duvida: ['NOVO', 'ANTIGO'] }), de({ id: 5, codigos: ['ANTIGO'], duvida: ['NOVO'], donoDe: (id) => (id === '900' ? 'OUTRO' : undefined) }), de({ id: null, codigos: ['Z'], duvida: ['NOVO'] })],
    [[11, { qtd: 12, pedidos: [1, 2] }, 4], [11, { qtd: 3, pedidos: [1] }, 3], [null, null, 0]]);
  { const t = 1e12, H = 3600000, cache = { NOVO: { id: 5, cod: 'NOVO', ts_cad: t - 20 * 24 * H }, F1: { id: null, foi: 5, ts: t - 11 * H }, F2: { id: null, foi: 5, ts: t - 13 * H }, S1: { id: 5, cod: 'S1', ts_cad: t - 2 * H }, S2: { id: 5, cod: 'S2', ts_cad: t - 48 * H },
      S3: { id: 5, cod: 'S3', ts_cad: t - 48 * H, conferido: t - H }, S4: { id: 5, cod: 'S4', ts_cad: t, a_conferir: true }, W: { id: 6, cod: 'W', ts_cad: t },
      V: { id: 5, cod: 'V', ts_cad: t - 31 * 24 * H }, V2: { id: 5, cod: 'V2', ts_cad: t - 31 * 24 * H, conferido: t - H }, E: { id: null, era: 5, ts: t, a_conferir: true }, E2: { id: null, era: 5, ts: t }, C: { id: 5, cod: 'OUTRO', ts_cad: t }, N: { id: null, ts: t }, Z: null };
    assert.deepStrictEqual([MP.codigosPraCompra('NOVO', cache, t), MP.codigosPraCompra('SEM', cache, t)], [{ certos: ['F1', 'S1', 'S3'], duvida: ['F2', 'S2', 'S4', 'V', 'V2', 'E', 'E2', 'C'] }, { certos: [], duvida: [] }]); }
  assert.deepStrictEqual([AC.doProduto({}, { id: 5, codigos: [] }).ac, AC.doProduto(null, { id: 5 }).ac, AC.itensACaminho(null)], [null, null, []]);
  { const r = AC.doProduto({ itens: AC.itensACaminho([PD(4, [I(5, 'A', 1)], 0, '2026-12-01'), PD(5, [I(5, 'B', 2)], 0, '')]) }, { id: '5', codigos: ['A'], hoje: '2027-01-01' });
    assert.deepStrictEqual(r.ac, { qtd: 3, chega: '2026-12-01', atrasado: true, sem_data: true, pedidos: [4, 5] }, 'a data, o atraso e os pedidos, pela mesma soma de sempre'); }

  /* ═══ B ═══ */
  const antes = global.fetch, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plano-id-'));
  try {
    for (const [empresa, prefixo] of [['girassol', '/girassol-backup-offline'], ['good', '/good-checkout-offline'], ['amb', '/amb-checkout-offline']]) {
      const cena = async (compras, o) => {
        const t = Date.now(), cfg = o || {}, cache = Object.assign({ ANTIGO: { id: null, foi: 5, ts_cad: t, ts: t, saldo: null }, NOVO: { id: 5, cod: 'NOVO', nome: 'Novo', img: 'x', ts_cad: t, ts: t, saldo: 8 } }, cfg.cache || {});
        const linhas = [['NOVO', 180]].concat(cfg.vendas || []).map(([sku, quantidade], i) => ({ id: i + 1, sku, quantidade, data_venda: PP.diaSP(t - (60 + i) * 86400000), valor_produto: quantidade * 10, margem: quantidade }));
        global.fetch = async (url) => ({ ok: true, status: 200, json: async () => (new URL(url).pathname.endsWith('_trocas') ? [] : linhas) });
        const ok = (data) => ({ ok: true, status: 200, data: { data } }); let resp;
        const pecas = { json: (_, code, body) => { resp = { code, body }; }, lerChaveAdmin: () => null, validarSessao: () => ({ usuario: 'x' }), ehAdmin: () => true, readJson: (a, p) => (a.endsWith('_prod_compra.json') ? cache : p), writeJson: () => {}, CACHE_DIR: tmp, fsx: fs, pathx: path,
          readBody: async () => ({}), estadoRotinas: { custo: {}, vendas: {} }, travaPesada: { quemEsta: () => null }, _urlStatus: () => '', _inferCanal: () => 'outro', LOJA_MKT: {}, CONFERIDOS_FILE: path.join(tmp, 'c.json'), primeiraImagem: () => 'x', supaCfg: () => ({ url: 'https://simulado.invalid/', key: 'z' }), skuEanCache: () => ({}),
          blingGet: async (c) => { if (c.includes('/pedidos/compras?')) return ok(compras); if (c.startsWith('/pedidos/compras/')) return ok(compras.find((p) => String(p.id) === c.split('/').pop())); throw new Error('chamada imprevista: ' + c); } };
        const u = new URL('http://x' + prefixo + '/plano-compra?caminho=novo&lead=0&cob=1&curva=todas&base=180');
        await criarRotasPainel({ empresa, prefixo, nomeEmpresa: empresa, pecas })({ method: 'GET', headers: {} }, {}, u.pathname, 'GET', u);
        assert.strictEqual(resp.code, 200, JSON.stringify(resp.body).slice(0, 300)); return resp.body; };
      const ver = (r, sku) => { const i = r.itens.find((x) => x.sku === (sku || 'NOVO')); return [i.precisa, i.saldo, i.a_caminho, i.comprar, i.a_caminho_conferir]; };
      let r = await cena([PD(10, [I(5, 'ANTIGO', 12)])]);
      assert.deepStrictEqual([ver(r), r.a_caminho.skus_fora_do_plano], [[30, 8, 12, 10, undefined], 0], '⚠️ GD06 — ' + empresa + ': a compra no código antigo é do produto (antes: 22)');
      assert.deepStrictEqual(ver(await cena([PD(10, [I(5, 'NOVO', 12)])])), [30, 8, 12, 10, undefined]);
      assert.deepStrictEqual(ver(await cena([PD(10, [I(5, 'ANTIGO', 20, 8)])])), [30, 8, 12, 10, undefined], empresa + ': recebeu 8 de 20, vêm 12');
      assert.deepStrictEqual(ver(await cena([PD(10, [I(0, 'ANTIGO', 5), I(0, 'NOVO', 7)])])), [30, 8, 12, 10, undefined], empresa + ': o item sem o id vale pelo código (o de hoje e o antigo)');
      r = await cena([PD(10, [I(5, undefined, 12)])]); assert.deepStrictEqual([ver(r), r.a_caminho.itens_sem_codigo], [[30, 8, 12, 10, undefined], 0], empresa + ': o item sem código, mas com o id, é dele');
      /* (Codex #2745) o código antigo lido há 48 h (sem venda no período, ninguém o relê): a compra SEM o id pode já ser de outro produto */
      const velho = { ANTIGO: { id: null, foi: 5, ts_cad: Date.now() - 48 * 3600000, ts: Date.now() - 48 * 3600000, saldo: null } };
      assert.deepStrictEqual(ver(await cena([PD(10, [I(0, 'ANTIGO', 12)])], { cache: velho })), [30, 8, 0, null, { qtd: 12, pedidos: [10] }], '⚠️ ' + empresa + ': não desconta (daria 10) nem ignora (daria 22): confira');
      const vencido = { ANTIGO: { id: 5, cod: 'ANTIGO', nome: 'A', img: 'x', ts_cad: Date.now() - 31 * 86400000, ts: 0, saldo: 8 } };
      assert.deepStrictEqual(ver(await cena([PD(10, [I(0, 'ANTIGO', 12)])], { cache: vencido })), [30, 8, 0, null, { qtd: 12, pedidos: [10] }], '⚠️ ' + empresa + ': o guardado vencido há 31 dias também não some');
      assert.deepStrictEqual(ver(await cena([PD(10, [I(5, 'ANTIGO', 12)])], { cache: velho })), [30, 8, 12, 10, undefined], empresa + ': com o id, é dele, por mais velho que seja o código');
      /* o SKU reaproveitado: o pedido é de outro cadastro */
      r = await cena([PD(10, [I(900, 'NOVO', 12)])]);
      assert.deepStrictEqual([ver(r), r.a_caminho.skus_a_conferir, r.totais.skus_a_comprar, r.itens[0].investir], [[30, 8, 0, null, { qtd: 12, pedidos: [10] }], 1, 0, null], '⚠️ GD06 — ' + empresa + ': o mesmo SKU em outro cadastro: não chuta (antes: descontava, 10)');
      const t = Date.now(), OUTRO = { OUTRO: { id: 900, cod: 'OUTRO', nome: 'Outro', img: 'x', ts_cad: t, ts: t, saldo: 0 } };
      r = await cena([PD(10, [I(900, 'NOVO', 12)])], { cache: OUTRO, vendas: [['OUTRO', 180]] });
      assert.deepStrictEqual([ver(r), ver(r, 'OUTRO')], [[30, 8, 0, 22, undefined], [30, 0, 12, 18, undefined]], empresa + ': sabendo que o 900 é o OUTRO de hoje, a compra é dele');
      r = await cena([PD(10, [I(900, 'NOVO', 12)])], { cache: OUTRO });
      assert.deepStrictEqual([ver(r), r.a_caminho.skus_fora_do_plano, r.a_caminho.skus_a_conferir], [[30, 8, 0, 22, undefined], 1, undefined], empresa + ': e sem venda dele no período, fica fora do plano');
      /* o que se sabe que vem e o que é dúvida, juntos */
      assert.deepStrictEqual(ver(await cena([PD(10, [I(5, 'NOVO', 4)]), PD(11, [I(900, 'NOVO', 3)]), PD(12, [I(901, 'ANTIGO', 2)])])), [30, 8, 4, null, { qtd: 5, pedidos: [11, 12] }]); }
  } finally { global.fetch = antes; fs.rmSync(tmp, { recursive: true, force: true }); }

  /* ═══ C ═══ */
  { const els = {}, novo = (id) => ({ id, innerHTML: '', textContent: '', value: '', disabled: false, style: {}, _ev: {}, addEventListener(e, f) { this._ev[e] = f; }, click() { return this._ev.click && this._ev.click(); } });
    els.planoCompraAqui = novo('planoCompraAqui');
    const base = { nome: 'N', curva: 'A', un: 10, md: 1, saldo: 5, acaba_em: 200, precisa: 30, custo_un: 2, mc_un: 1, risco: 0, a_caminho: 0, chega: null, a_caminho_pedidos: [], vai_faltar: false, sem_saldo: false };
    const itensT = [Object.assign({}, base, { sku: 'NOVO', comprar: null, investir: null, a_caminho_conferir: { qtd: 12, pedidos: ['10"><b>', 11] } }), Object.assign({}, base, { sku: 'CERTO', comprar: 3, investir: 6 })];
    let texto = '';
    new Function('document', 'window', 'fetch', 'URL', 'Blob', 'setTimeout', scriptDoPlano('/emp'))({ getElementById: (id) => els[id] || (els[id] = novo(id)), createElement: () => ({ click() {} }) }, {}, async () => ({ json: async () => ({ ok: true, lead: 1, cob: 1, horizonte_dias: 30, skus: 2, totais: { investir: 6, risco: 0, skus_a_comprar: 1 }, itens: itensT, a_caminho: { ok: true, pedidos: 2, skus_a_conferir: 1 } }) }),
      { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }, function (p) { texto = p.join(''); }, (f) => setImmediate(f));
    els.pcCalc.click(); for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
    const tab = els.pcTab.innerHTML, info = els.pcInfo.textContent;
    assert.ok(tab.includes('⚠️ confira: 12 un. no pedido 10&quot;&gt;&lt;b&gt;, 11</div>') && !tab.includes('"><b>,'), 'C — a célula diz o que conferir (e o texto de fora não vira código)');
    assert.strictEqual(tab.split('Confira no Bling se é este produto; até lá, sem sugestão de compra').length - 1, 2, 'na célula e no "comprar" (—)');
    assert.ok(/investir no mínimo .*\(1 com compra pra conferir, fora da soma\)/.test(info) && /1 produto\(s\) com pedido de compra no mesmo SKU, sem confirmar que é o mesmo cadastro do Bling: sem sugestão até você conferir/.test(info) && !/sem custo/.test(info), info); }
  _fim = true; process.exitCode = 0;
  console.log('ok — 🛒 o Plano de Compra casa o a caminho pelo ID do produto: o SKU trocado desconta, o reaproveitado por outro não, e o que não se sabe pede pra conferir em vez de sugerir');
})().catch((e) => { console.error('FALHOU:', e); process.exitCode = 1; });
