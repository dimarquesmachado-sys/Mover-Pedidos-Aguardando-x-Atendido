'use strict';
/* 25/12/2026 — O FRETE PREVISTO DO MAGALU PELA REGRA OFICIAL (itens 6 e 8 de docs/MAGALU-COBRANCAS.md). Antes: tabela velha, 50% de desconto fixo e
   frete de tabela até em item barato. A regra é uma só (lib/checkout/magalu-frete-pacote) pros quatro lugares: a venda do dia, a leitura do
   histórico, o backfill e a caça. Aqui: a conta, à mão; o nível do mês; o que falta não vira zero; e a peça de produção de cada lugar. */
require('./_relogio-parado').em('2026-12-28T12:00:00-03:00');   /* 29/12: a cena tem data escrita, e o código olha o relógio — sem isto o teste vence sozinho */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const R = require('../lib/checkout/magalu-frete-pacote'), M = require('../lib/magalu-cobrancas');
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const caixa = (l, a, p, kg) => ({ dim: { largura: l, altura: a, profundidade: p, unidadeMedida: 1 }, peso: kg });
const PERNA = { dim: { largura: 1, altura: 1, profundidade: 52396, unidadeMedida: 1 }, peso: 7.3 };   /* cubada 8,75 kg, como a perna mecânica */
const V = (sku, qtd, valor) => ({ sku, qtd, valor });
const conta = (dia, itens, o) => R.previstoPelaRegra(Object.assign({ dia, itens, bancoDe: () => null, medidaDe: () => null, nivelDoDia: () => 'sem' }, o));
const val = (...a) => { const r = conta(...a); return r.ok ? r.valor : r.motivo; };

(async () => {
  /* 1) a conta */
  assert.deepStrictEqual([val('2026-12-10', [V('L', 1, 40)]), val('2026-12-10', [V('L', 3, 120)]), val('2026-06-30', [V('L', 1, 40)]), val('2026-07-01', [V('L', 1, 78.99)])], [1.6, 4.8, 0, 3.16], 'item abaixo de R$ 79: 4% da linha (zero até junho), pelo preço da UNIDADE');
  const m = { medidaDe: (s) => (s === 'PERNA' ? PERNA : s === 'X' ? caixa(20, 20, 20, 1) : null) };
  assert.deepStrictEqual([val('2026-12-10', [V('PERNA', 1, 250)], m), val('2026-12-10', [V('PERNA', 2, 500)], m), val('2026-12-10', [V('PERNA', 1, 150)], m), val('2026-06-10', [V('PERNA', 1, 250)], m)], [84.9, 145.9, 77.9, 77.9], 'a perna mecânica: 84,90; duas sobem de faixa (145,90); até R$ 199 e antes de julho, a outra coluna');
  assert.strictEqual(val('2026-12-10', [V('PERNA', 1, 250)], Object.assign({ nivelDoDia: (d) => (d === '2026-12-10' ? '50' : 'sem') }, m)), 42.45, 'o nível é o do dia da venda');
  assert.strictEqual(val('2026-12-10', [V('L', 1, 40), V('Y', 1, 250)], { medidaDe: () => caixa(20, 20, 20, 4), nivelDoDia: () => '50' }), 29.05, 'o exemplo do documento: 1,60 + 27,45');
  assert.strictEqual(conta('2026-12-10', [V('L', 1, 40), V('PERNA', 1, 250)], m).sku, 'PERNA'); assert.strictEqual(conta('2026-12-10', [V('PERNA', 1, 250), V('L', 1, 40)], m).valor, 86.5, 'a ordem dos itens não muda');

  /* 2) a faixa pelo último frete REAL de uma unidade (a balança do Magalu) vence o cadastro; ambígua ou de duas unidades, não */
  const real = (un1, nivel) => ({ bancoDe: () => ({ media: 999, un1 }), nivelDoDia: (d) => (typeof nivel === 'function' ? nivel(d) : nivel || 'sem'), medidaDe: () => caixa(20, 20, 20, 1) });
  assert.strictEqual(val('2026-12-10', [V('A', 1, 150)], real({ valor: 98.9, dia: '2026-11-05', preco: 150 })), 98.9);
  assert.strictEqual(val('2026-12-10', [V('A', 1, 250)], real({ valor: 49.45, dia: '2026-10-05', preco: 150 }, (d) => (d.slice(0, 7) === '2026-10' ? '50' : 'sem'))), 106.9, 'pago com 50% em outubro a R$ 150; em dezembro, sem desconto e na coluna de cima');
  assert.strictEqual(val('2026-12-10', [V('A', 2, 300)], real({ valor: 98.9, dia: '2026-11-05', preco: 150 })), M.valorCheioPorPeso({ preco: 150, pesoKg: 2.672, dia: '2026-12-10' }), 'duas unidades: a faixa de uma não serve, vale a medida × 2');
  for (const un1 of [null, { valor: 12.34, dia: '2026-11-05', preco: 150 }, { valor: 98.9, dia: null, preco: 150 }, { valor: 1.6, dia: '2026-11-05', preco: 40 }]) assert.strictEqual(R.faixaDoReal(un1), -1, JSON.stringify(un1));
  for (const col of ['de_79_a_199', 'acima_de_199']) { const v = M.TABELA_OFICIAL[col].flatMap((c) => Object.values(M.NIVEIS).map((f) => Math.round(c * 100 * f + 1e-6))); assert.strictEqual(new Set(v).size, v.length, col + ': um valor cobrado diria duas faixas'); }

  /* 3) o que não se sabe não vira número */
  assert.deepStrictEqual(conta('2026-12-10', [V('A', 1, 150), V('B', 1, 90), V('L', 1, 10)]), { ok: false, motivo: 'sem_a_medida', sem_medida: ['A', 'B'] });
  for (const [d, i] of [[null, [V('A', 1, 10)]], ['2026-12-10', []], ['2026-12-10', [V('A', 1, 0)]], ['2026-12-10', [V('A', 1.5, 10)]], ['2026-12-10', [V('', 1, 100)]]]) assert.ok(!conta(d, i).ok && !conta(d, i).sem_medida.length);
  assert.deepStrictEqual([R.faixaDaMedida({ dim: { largura: 1, altura: 1, profundidade: 1, unidadeMedida: 0 }, peso: 1 }, 1), R.faixaDaMedida({ dim: { largura: 0, altura: 1, profundidade: 1 }, peso: 1 }, 1), R.faixaDaMedida(null, 1)], [-1, -1, -1]);
  const md = (itens, banco) => R.mediaSeNaoDer({ dia: '2026-12-10', itens, bancoDe: (s) => banco[s] || null, medidaDe: () => null, nivelDoDia: () => 'sem' });
  assert.deepStrictEqual([md([V('A', 1, 150)], { A: { media: 33 } }), md([V('L', 1, 40)], { L: { media: 33 } }), md([V('A', 1, 150)], {})], [{ valor: 33, sku: 'A', via: 'media' }, { valor: 1.6, sku: 'L', via: 'regra' }, null], 'a média só quando a regra não dá; sem nada, nada');

  /* 4) o nível do mês da venda, medido nas vendas */
  { const reg = (dia, c, o) => Object.assign({ dia, liquidado: true, cancelado: false, venda: 100, servicos: 14.8, tarifa_fixa: 5, coparticipacao: c }, o); let lidas = 0;
    const regs = [reg('2026-06-20', 30.68), reg('2026-06-21', 30.68), reg('2026-10-28', 20.45), reg('2026-11-20', 40.9)]; const salvo = { nivel_desconto: '50' };
    const n = R.nivelDaLoja({ empresa: 'girassol', CACHE_DIR: '/x', readJson: (a, d) => (/_config-frete-magalu/.test(a) ? salvo : d), registros: (e) => { lidas++; assert.strictEqual(e, 'girassol'); return regs; } });
    assert.deepStrictEqual(['2026-06-02', '2026-10-01', '2026-11-02', '2026-12-09'].map((d) => n.noDia(d)), [{ nivel: '25', fonte: 'medido', mes: '2026-06' }, { nivel: '50', fonte: 'medido', mes: '2026-10' }, { nivel: 'sem', fonte: 'medido', mes: '2026-11' }, { nivel: 'sem', fonte: 'medido', mes: '2026-11' }], 'o mês inteiro conta, mesmo a venda sendo do dia 1º');
    assert.deepStrictEqual([n.noDia('2026-01-10'), lidas], [{ nivel: '50', fonte: 'config', mes: null }, 1]);
    const sem = R.nivelDaLoja({ empresa: 'x', CACHE_DIR: '/x', readJson: (a, d) => d, registros: () => { throw new Error('cofre ilegível'); } }); assert.deepStrictEqual(sem.noDia('2026-12-10'), { nivel: 'sem', fonte: 'nao_sei', mes: null }, 'sem saber, sem desconto: não promete margem'); }

  /* 5) a venda do dia, com a peça de produção */
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mfp2-')); const rj = (a, d) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return d; } }, wj = (a, x) => { fs.writeFileSync(a, JSON.stringify(x)); return true; }; let bling = 0, cai = false;
    const p = require('../lib/checkout/magalu-frete').criar({ empresa: 'girassol', CACHE_DIR: dir, readJson: rj, writeJson: wj, registrosMagalu: () => [],
      blingGet: async () => { bling++; return cai ? { ok: false, status: 429 } : { ok: true, data: { data: { dimensoes: PERNA.dim, pesoBruto: 7.3 } } }; }, resolverProdutoPorSku: async (s) => (s === 'NADA' ? { produto: null } : { produto: { id: 9 } }) });
    const v = (it, data) => p.magaluFreteProvisorio({ data: data || '2026-12-10', it: it.map(([sku, qtd, vt]) => ({ sku, qtd, vt })) });
    assert.deepStrictEqual([await v([['L', 1, 40]]), bling], [1.6, 0], 'item barato não consulta o Bling'); assert.deepStrictEqual([await v([['PM1', 1, 250]]), bling], [84.9, 1]); assert.strictEqual(await v([['NADA', 1, 250]]), null, 'sem medida nem média: ausente, não zero');
    cai = true; assert.strictEqual(await v([['OUTRO', 1, 250]]), null); assert.strictEqual(await p.magaluFreteProvisorio({ data: '2026-12-10', it: [] }), null);
    /* aprende a faixa só do pedido de uma unidade de R$ 79 pra cima, e não troca pelo mais velho */
    p.magaluFreteSkuGravar('OUTRO', 106.9, { dia: '2026-11-20', qtd: 1, valor: 250 }); p.magaluFreteSkuGravar('OUTRO', 38.9, { dia: '2026-10-20', qtd: 1, valor: 250 }); p.magaluFreteSkuGravar('OUTRO', 145.9, { dia: '2026-12-01', qtd: 2, valor: 500 }); p.magaluFreteSkuGravar('OUTRO', 1.6, { dia: '2026-12-01', qtd: 1, valor: 40 }); p.magaluFreteSkuGravar('OUTRO', 50, null);
    assert.deepStrictEqual(rj(path.join(dir, '_magalu_frete_sku.json')).OUTRO.un1, { valor: 106.9, dia: '2026-11-20', preco: 250 }); assert.strictEqual(await v([['OUTRO', 1, 250]]), 106.9);
    assert.ok(/magaluFreteSkuGravar\(it0\.sku, freteCopart, v\.it\.length === 1 \? \{ dia: v\.data, qtd: Number\(it0\.qtd\), valor: Number\(it0\.vt\), numero: v\.numero_loja \} : null\)/.test(fs.readFileSync(path.join(__dirname, '../lib/checkout/vendas-dia.js'), 'utf8')));
    assert.ok(/magalu-frete'\)\.criar\(\{\n    empresa,/.test(fs.readFileSync(path.join(__dirname, '../lib/checkout/vendas-dia-empresa.js'), 'utf8')), 'o nível é o da empresa');
    /* a medida pra leitura do histórico: a do disco não gasta o Bling; o orçamento devolve o marcador */
    cai = false; bling = 0; const orc = { bling: 0, max: 1 }; const md1 = await p.magaluMedidaSku('PM1', orc); assert.ok(md1.dim.profundidade === 52396 && orc.bling === 1); assert.ok((await p.magaluMedidaSku('pm1', { bling: 0, max: 0 })).dim, 'do disco, em qualquer caixa'); assert.strictEqual(await p.magaluMedidaSku('NOVO', orc), '__orcamento__'); assert.strictEqual(await p.magaluMedidaSku('NADA', { bling: 0, max: 5 }), null);
    /* 6) o backfill e a caça: só o que está no disco */
    const d = R.previstoDoDisco({ empresa: 'amb', CACHE_DIR: dir, readJson: rj, registros: () => [] }); assert.deepStrictEqual([d('2026-12-10', [V('pm1', 1, 250)]), d('2026-12-10', [V('L', 1, 40)]), d('2026-12-10', [V('SEM', 1, 250)]), d('2026-05-10', [V('L', 1, 40)])], [{ valor: 84.9, sku: 'pm1', via: 'regra' }, { valor: 1.6, sku: 'L', via: 'regra' }, null, { valor: 0, sku: 'L', via: 'regra' }]);
    fs.rmSync(dir, { recursive: true, force: true }); }
  /* 7) os três leitores do histórico, com a rota de produção: o card do período, a lista e a busca dão o MESMO frete e a mesma margem */
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mfp3-')); let linhas = [], pedidas = [], medida = async () => caixa(20, 20, 20, 4), resp = null; const cache = {};
    require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (u) => { const off = Number(new URL(u).searchParams.get('offset') || 0); return { ok: true, status: 200, headers: { get: () => null }, json: async () => (off ? [] : linhas), text: async () => JSON.stringify(off ? [] : linhas) }; } };
    process.env.ADMIN_KEY = 'chave-do-teste';
    const h = require('../good-checkout-offline/historico-good').rotasHistorico({ validarSessao: () => null, supaCfg: () => ({ url: 'https://supa.test', key: 'k' }), histCache: cache, CACHE_DIR: dir, json: (r, s, o) => { resp = o; }, registrosMagalu: (e) => { assert.strictEqual(e, 'good'); return Array.from({ length: 2 }, () => ({ dia: '2026-10-03', liquidado: true, venda: 100, servicos: 16, tarifa_fixa: 5, coparticipacao: 20.45 })); },
      magaluMedidaSku: async (s) => { pedidas.push(s); return medida(s); } });
    const chama = async (rota, qs, mantem) => { if (!mantem) for (const k of Object.keys(cache)) delete cache[k]; resp = null; await h({ method: 'GET', headers: {} }, {}, new URL('http://x/good-checkout-offline/' + rota + '?k=chave-do-teste&' + qs)); assert.ok(resp && resp.ok, rota + ': ' + JSON.stringify(resp).slice(0, 200)); return resp; };
    const L = (n, sku, q, vp, o) => Object.assign({ numero_pedido: n, numero_loja: 'L' + n, canal: 'magalu', data_venda: '2026-10-05', sku, descricao: 'p', quantidade: q, valor_produto: vp, valor_nota: vp, custo: 10, comissao: 5, frete_vendedor: null, imposto: 5, margem: null, uf: 'SP', comissao_fonte: 'real', frete_fonte: 'ausente' }, o);
    const tres = async () => { const a = await chama('historico-longo', 'de=2026-10-01&ate=2026-10-31'), b = await chama('historico-linhas', 'de=2026-10-01&ate=2026-10-31&off=0&lim=100'), c = await chama('buscar-lucro', 'q=L1'); const lb = b.pedidos || b.itens || b.linhas || b.vendas; const som = (x, k) => Math.round(x.reduce((s, y) => s + (Number(y[k]) || 0), 0) * 100) / 100;
      return { frete: [a.totais.frete, som(lb, 'frete'), som(c.pedidos, 'frete')].map((x) => Math.round(x * 100) / 100), margem: [a.totais.margem, som(lb, 'margem'), som(c.pedidos, 'mc')].map((x) => Math.round(x * 100) / 100) }; };
    linhas = [L('1', 'LIXA', 1, 40), L('1', 'CARO', 1, 250)];   /* o exemplo do documento, em outubro (50%): 1,60 + 27,45 */
    let r = await tres(); assert.deepStrictEqual(r, { frete: [29.05, 29.05, 29.05], margem: [220.95, 220.95, 220.95] }, JSON.stringify(r)); assert.ok(pedidas.every((s) => s === 'CARO'), 'a medida só do item de R$ 79 pra cima');
    linhas = [L('1', 'LIXA', 2, 40), L('2', 'LIXA', 1, 40)]; pedidas = []; r = await tres(); assert.deepStrictEqual([r.frete.slice(0, 2), pedidas], [[3.2, 3.2], []], 'um frete por pedido: ' + JSON.stringify(r));
    /* o zero que o Magalu confirmou (fonte real) é o frete: nada de previsão por cima; o zero sem confirmação ganha */
    linhas = [L('1', 'LIXA', 1, 40, { frete_vendedor: 0, frete_fonte: 'real', margem: 20 })]; r = await tres(); assert.deepStrictEqual(r, { frete: [0, 0, 0], margem: [20, 20, 20] }, JSON.stringify(r));
    linhas = [L('1', 'LIXA', 1, 40, { frete_vendedor: 0, frete_fonte: 'ausente', margem: 20 })]; r = await tres(); assert.deepStrictEqual(r, { frete: [1.6, 1.6, 1.6], margem: [18.4, 18.4, 18.4] }, JSON.stringify(r));
    /* o de-para e a caixa do SKU; a falha do Bling não congela a resposta parcial */
    fs.writeFileSync(path.join(dir, '_sku-depara.json'), JSON.stringify({ VELHO: { para: 'NOVO' } })); linhas = [L('1', 'velho', 1, 250)]; pedidas = []; r = await tres(); assert.deepStrictEqual([r.frete, pedidas[0]], [[27.45, 27.45, 27.45], 'NOVO']);
    medida = async () => '__transitorio__'; linhas = [L('1', 'CARO', 1, 250)]; for (const k of Object.keys(cache)) delete cache[k]; await chama('buscar-lucro', 'q=L1'); assert.strictEqual(Object.keys(cache).length, 0, 'parcial não vai pro cache'); assert.strictEqual((await tres()).frete[0], 0);
    medida = async () => caixa(20, 20, 20, 4); await chama('buscar-lucro', 'q=L1'); assert.strictEqual(Object.keys(cache).length, 1);
    /* 26/12: a forma de entrega que o Magalu disse (lib/magalu-entrega) vale igual nos três: o Vapt não paga, o Full paga 25% do cheio (54,90 no item de 4 kg a R$ 250: 30%) */
    { const antes = process.env.MAGALU_DATA_DIR; process.env.MAGALU_DATA_DIR = dir; const E = require('../lib/magalu-entrega'), ped = (code, t) => ({ code, purchased_at: '2026-10-05T10:00:00Z', deliveries: [{ shipping: { provider: { extras: { shipping_type: t } } } }] });
      try { E.anotar('good', [ped('1500000000000071', 'VAPT'), ped('1500000000000072', 'Magalu Entregas - Fulfillment'), ped('1500000000000073', 'Agência Magalu')]);
        const um = async (loja, o) => { linhas = [L('1', 'LIXA', 1, 40, Object.assign({ numero_loja: loja }, o)), L('1', 'CARO', 1, 250, Object.assign({ numero_loja: loja }, o))]; const x = await tres(); return [x.frete, x.margem]; };
        assert.deepStrictEqual(await um('1500000000000071'), [[0, 0, 0], [250, 250, 250]], 'o Vapt'); assert.deepStrictEqual(await um('1500000000000072'), [[17.67, 17.67, 17.67], [232.33, 232.33, 232.33]], 'o Full: 3% de 40 + 30% de 54,90');
        assert.deepStrictEqual([await um('1500000000000073'), await um('1500000000000079')], [[[29.05, 29.05, 29.05], [220.95, 220.95, 220.95]], [[29.05, 29.05, 29.05], [220.95, 220.95, 220.95]]], 'a Agência, e o pedido que o Magalu não disse');
      } finally { if (antes === undefined) delete process.env.MAGALU_DATA_DIR; else process.env.MAGALU_DATA_DIR = antes; } }
    fs.rmSync(dir, { recursive: true, force: true }); }
  _fim = true; console.log('ok — o frete previsto do Magalu pela regra oficial: 4% abaixo de R$ 79, a tabela × o nível do mês da venda dali pra cima, a média só no último caso, e ausente quando não se sabe');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
