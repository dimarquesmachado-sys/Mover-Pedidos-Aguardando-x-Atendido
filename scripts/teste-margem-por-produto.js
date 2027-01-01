'use strict';
/* 01/01/2027 — GPT GD01, GD03 e GD12 (docs/AUDITORIA-GPT-2027-01.md, D01, D03 e D12): a margem de um PRODUTO tem uma definição só. O período curto dividia o LUCRO do pedido pelo valor (o que dá prejuízo
   aparecia com lucro); no longo, a venda sem margem entrava como zero (lucro R$ 0 e 0% em produto sem custo); e a venda sem o frete entrava no produto sem dizer que é provisória.
   Roda o código de PRODUÇÃO: o rateio que grava o histórico (backfill-motor), a rota do período longo, a tela gerada de cada empresa (TOP Produtos, total e Excel) e o chat/conector. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), T = require('./_tela-empresa');
let linhas = []; const lido = (r) => ({ ok: true, status: 200, json: async () => r, text: async () => JSON.stringify(r) });
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async () => { const r = linhas; linhas = []; return lido(r); } };
process.env.ADMIN_KEY = 'chave-teste';
const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'lib/checkout', f), 'utf8'), copia = (x) => JSON.parse(JSON.stringify(x)), cent = (x) => Math.round(x * 100) / 100;
const trecho = (h, de, ate) => { const a = h.indexOf(de), b = h.indexOf(ate, a); assert.ok(a >= 0 && b > a, 'não achei ' + de); return h.slice(a, b); };

/* ── a tela: o laço das vendas do período, a lista, a ordem, a tabela e o Excel ── */
const DIA = '2026-12-10', AGORA = new Date(DIA + 'T15:00:00-03:00').getTime();
class Relogio extends Date { constructor(...a) { super(...(a.length ? a : [AGORA])); } static now() { return AGORA; } }
function tela(emp, vendas, o) {
  o = o || {}; const html = T.telaDaEmpresa(emp), els = {}, el = (id) => (els[id] = els[id] || { id, innerHTML: '', value: '', style: {} }), sai = {};
  const amb = { PER: vendas, SINT: [], HIST: o.hist || null, usaHist: !!o.hist, CFG: { taxas: {}, aliquotas: { '2026-11': 10, '2026-12': 10 }, flex: {} }, DEFAULT_ALIQ: {}, SKUINFO: o.skuinfo || {}, _plMLFee: {}, FOTOS: {}, _topProds: null, sortProd: o.ordem || { col: 'fat', dir: -1 }, _qT: null, _buscaTop: null, Date: Relogio, Math, JSON, Number, String, Object, Array, Set, isFinite, encodeURIComponent, console,
    N: (x) => String(x), BRL: (v) => 'R$ ' + Number(v).toFixed(2), esc: (x) => String(x == null ? '' : x), seta: () => '', casaBusca: () => true, notaDaBuscaTop: () => ({ topo: '', vazio: '' }), cmpNull: (a, b, d) => (a == null ? 1 : 0) - (b == null ? 1 : 0) || (a - b) * (d === -1 ? -1 : 1), spDate: () => DIA, hojeSP: () => DIA, diaVenda: (h) => h.venda_dia || DIA, canalKey: (k) => k, selAtiva: () => false,
    document: { getElementById: el }, $: el, baixarPlanilha: (nome, cab, l) => { sai.cab = copia(cab); sai.linhas = copia(l); } };
  vm.createContext(amb); const peca = (n) => { const s = ler('painel/' + n); assert.ok(html.includes(s.slice(0, 500)), emp + ': a tela não traz a peça ' + n); return s; };
  vm.runInContext(trecho(html, 'const _aliqHerdadas', 'const NOME_CANAL') + trecho(html, 'const flexDe = ', '\n};') + '\n};\n' + require('./_imposto-da-tela') + peca('dashboard-conta-do-pedido.js') + peca('dashboard-margem-produto.js') + trecho(html, 'function parteDaMargem(mc, total){', '\n}') + '\n}\n'
    + 'const de = "2026-12-01", ate = "2026-12-31";\n' + trecho(html, 'let fat=0, comValor=0', '  const ticket = comValor') + '\nconst _porProd = porProd;\n' + trecho(html, '  const _todosProds = usaHist', '  // 📸 busca as fotos que faltam').replace('porProd)', '_porProd)'), amb);
  const prods = {}; for (const p of vm.runInContext('_topProds', amb)) prods[p.sku] = p; vm.runInContext('baixarTopProdutos()', amb);
  return { prods, sai, html: els.tProd.innerHTML, amb, linhaDe: (k) => els.tProd.innerHTML.split('<tr').find((x) => x.includes(k === 'TOTAL' ? '>TOTAL ' : 'class="sku">' + k + '<')), pendente: (h) => { amb._h = h; return vm.runInContext('fretePendente(_h, calcPL(_h))', amb); } };
}
/* ── o rateio que grava o histórico, com a mesma venda ── */
function gravado(itens, frete) {
  const motor = trecho(ler('backfill-motor.js'), 'const numPed = String(det.numero', 'if(buffer.length >= 200) await flush()');
  const db = { itens, _fonteFin: require('../lib/checkout/fonte-financeira'), _D: { custoVigenteEm: (s) => itens.find((i) => i.sku === s).custo }, _fa: null, _backfill: { itens: 0 }, det: { numero: 1 }, somaProd: 200, total: 200, frete: frete || 0, freFonte: frete ? 'billing' : 'zero', comFonte: 'billing', comissao: 30, imposto: 20, canal: 'ml', custos: {}, nl: '1', dataV: DIA, jaNoBling: new Set(), _freBling: {}, buffer: [], empresa: 'x', ufPed: 'SP', Number, String, Math, Object, console };
  vm.runInNewContext(motor, db); return db.buffer;
}
const it = (sku, v, custo, qtd) => ({ sku, qtd: qtd || 1, vt: v, valor_total: v, custo, desc: sku }), venda = (itens, o) => Object.assign({ numero: 1, id: 1, marketplace: 'ml', venda_dia: DIA, valor: itens.reduce((a, i) => a + (i.valor_total || 0), 0), tarifa_ml: 30, frete_ml: 10, uf: 'SP', itens }, o);

(async () => {
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    /* GD01 — o caso do laudo: A (custo 20) e B (custo 90), R$ 100 cada; 30 de tarifa, 20 de imposto, 10 de frete */
    const AB = [it('A', 100, 20), it('B', 100, 90)], t = tela(emp, [venda(AB)]), g = gravado(AB, 10);
    assert.deepStrictEqual([t.prods.A.mc, t.prods.B.mc], [50, -20], emp); assert.deepStrictEqual(copia(g.map((l) => l.margem)), [50, -20]); assert.match(t.linhaDe('B'), /class="bad">R\$ -20\.00/); assert.match(t.linhaDe('B'), /class="bad">-20%/);
    /* quantidade, valores e custos diferentes; estorno, desconto e repasse: soma = o lucro do pedido, e cada um com o custo dele */
    for (const v of [venda([it('A', 90, 10, 3), it('B', 210, 80, 2), it('C', 0.01, 1)], { credito_ml: 7.77 }), venda([it('A', 90, 10, 3), it('B', 210, 80)], { valor: 250 }), venda([it('A', 90, 10), it('B', 210, 80)], { marketplace: 'shopee', tarifa_ml: 50, renda_canal: 233.33, escrow_final: 1, frete_ml: null })]) {
      const x = tela(emp, [v]); x.amb._h = v; const P = vm.runInContext('calcPL(_h)', x.amb), ps = Object.values(x.prods); assert.ok(P.mc != null); assert.ok(Math.abs(ps.reduce((a, p) => a + p.mc, 0) - P.mc) < 1e-9, emp + ': a soma dos produtos não é o lucro do pedido');
      const q = v.itens.reduce((a, i) => a + i.valor_total, 0); for (const i of v.itens) assert.ok(Math.abs(x.prods[i.sku].mc - ((P.mc + P.custo) * i.valor_total / q - i.custo * i.qtd)) < 1e-9); }
    /* sem como dividir: ninguém leva número; um produto só não precisa do valor dele; tudo a R$ 0 vai pela quantidade; o custo que só a tela sabe */
    { const x = tela(emp, [venda([it('A', 100, 20), it('B', null, 30)])]); assert.ok(x.prods.A.mc == null && x.prods.B.mc == null); assert.match(x.linhaDe('A'), /falta o custo, a tarifa, o imposto ou o frete/); }
    { const x = tela(emp, [venda([it('A', null, 20)], { valor: 100, vprod_nf: 100 })]); assert.deepStrictEqual([x.prods.A.mc, x.prods.A.fatM], [30, 100]); }
    { const x = tela(emp, [venda([it('A', 0, 1, 3), it('B', 0, 2)], { valor: 0, vprod_nf: 0, tarifa_ml: 4, frete_ml: 4 })]); assert.deepStrictEqual([x.prods.A.mc, x.prods.B.mc], [-9, -4]); assert.ok(!/NaN|Infinity/.test(x.html)); }
    { const x = tela(emp, [venda([it('A', 100, null), it('B', 100, 90)])], { skuinfo: { A: { custo: 20 } } }); assert.deepStrictEqual([x.prods.A.mc, x.prods.B.mc], [50, -20]); }

    /* GD03 na tela do período curto: custo em 1 de 2 vendas. A taxa é a da venda que tem a conta */
    { const x = tela(emp, [venda([it('A', 100, 30)], { tarifa_ml: 20 }), venda([it('A', 100, null)], { numero: 2 }), venda([it('B', 100, null)], { numero: 3 })]), l = x.linhaDe('A'), b = x.linhaDe('B'), tot = x.linhaDe('TOTAL');
      assert.deepStrictEqual([x.prods.A.mc, x.prods.A.qtdM, x.prods.A.fatM, x.prods.A.custoM], [30, 1, 100, 30]); assert.match(l, />30%</); assert.match(l, />100%</); assert.match(l, /1\/2 un\. c\/ margem/); assert.match(l, /1\/2 un\. c\/ custo/); assert.match(l, /a conta é só de 1 das 2 unidades/);
      assert.ok(!/R\$ 0\.00|>0%/.test(b), emp + ': produto sem custo com zero: ' + b); assert.match(b, /sem custo cadastrado/); assert.match(tot, />30%</); assert.match(tot, /1\/3 un\. c\/ margem/);
      const col = (n) => x.sai.cab.indexOf(n), L = (s) => x.sai.linhas.find((z) => z[1] === s); assert.ok(x.sai.cab.length === 14 && x.sai.linhas.every((z) => z.length === 14));
      assert.deepStrictEqual(['Custo', 'Margem (M.C.)', 'Margem %', 'Retorno sobre custo %', 'Unidades com margem', 'Faturamento dessas unidades', 'Unidades sem o frete ainda', 'Margem delas (sem o frete)'].map((n) => L('A')[col(n)]), [30, 30, 30, 100, 1, 100, 0, '']); assert.deepStrictEqual(L('B').slice(6), ['', '', '', '', 0, 0, 0, '']); }
    /* a venda tem custo e ainda não tem a tarifa: o retorno também é só o das que têm a conta */
    { const x = tela(emp, [venda([it('A', 100, 30)], { tarifa_ml: 20 }), venda([it('A', 100, 30)], { numero: 2, tarifa_ml: null })]), l = x.linhaDe('A'); assert.deepStrictEqual([x.prods.A.custo, x.prods.A.qtdC, x.prods.A.custoM, x.prods.A.qtdM], [60, 2, 30, 1]); assert.match(l, />100%</); assert.ok(!/un\. c\/ custo/.test(l)); assert.strictEqual(x.sai.linhas[0][9], 100); }
    /* zero de verdade continua zero */
    { const x = tela(emp, [venda([it('A', 100, 50)])]); assert.strictEqual(x.prods.A.mc, 0); assert.match(x.linhaDe('A'), /R\$ 0\.00/); assert.match(x.linhaDe('A'), />0%</); assert.ok(!/class="cvg/.test(x.linhaDe('A'))); }

    /* GD12 — sem o frete do vendedor: o histórico não dá margem; a tela dá o lucro provisório e diz de quantas unidades e quanto */
    { const x = tela(emp, [venda(AB, { frete_ml: null }), venda([it('A', 100, 20)], { numero: 2 })]), l = x.linhaDe('A'); assert.ok(gravado(AB, null).every((z) => z.margem === null)); assert.deepStrictEqual([x.prods.A.qtdF, x.prods.A.mcF, x.prods.A.qtdM], [1, 55, 2]); assert.match(l, /⏳ 1 un\. sem o frete/); assert.match(l, /R\$ 55\.00/); assert.match(x.linhaDe('TOTAL'), /⏳ 2 un\. sem o frete/); const A = x.sai.linhas.find((z) => z[1] === 'A'); assert.deepStrictEqual(A.slice(-2), [1, 55]); }
    const x = tela(emp, [venda(AB)]), pend = (o) => x.pendente(venda(AB, Object.assign({ frete_ml: null }, o)));
    assert.strictEqual(pend({}), true); assert.strictEqual(pend({ frete_ml: 10 }), false); for (const [o, oque] of [[{ ml_costs_v3: 1 }, 'bipada: o ML respondeu e não cobrou'], [{ ml_real: 2 }, 'não bipada: o ML respondeu'], [{ escrow_final: 1 }, 'repasse da Shopee fechado'], [{ _cancelado: true }, 'cancelada'], [{ venda_dia: '2026-11-29' }, 'mais de 10 dias'], [{ tarifa_ml: null }, 'sem lucro calculado']]) assert.strictEqual(pend(o), false, emp + ': ' + oque);
    assert.strictEqual(pend({ ml_real: 1 }), true, 'a leitura pela metade do ML não prova o zero'); assert.strictEqual(pend({ venda_dia: '2026-12-01' }), true); assert.strictEqual(pend({ venda_dia: '', data: '' }), false);
    assert.ok(/ml_real:v\.ml_real/.test(T.telaDaEmpresa(emp)), 'a venda não bipada leva pra tela se o ML já respondeu'); assert.strictEqual(T.telaDaEmpresa(emp).split('_frPend=fretePendente(h,P)').length - 1, 2, 'a Análise usa a mesma regra (a tabela e a busca)');
  }

  /* ── GD03 — o período longo ── */
  let resp; const novo = () => require('../good-checkout-offline/historico-good').rotasHistorico({ validarSessao: () => null, supaCfg: () => ({ url: 'https://supa.test', key: 'k' }), histCache: {}, CACHE_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'mgp-')), json: (res, st, o) => { resp = o; } });
  const L = (ped, sku, o) => Object.assign({ numero_pedido: ped, numero_loja: 'L' + ped, canal: 'ml', data_venda: '2026-10-05', sku, descricao: sku, quantidade: 1, valor_produto: 100, valor_nota: 100, custo: 30, comissao: 20, frete_vendedor: 10, imposto: 10, margem: 30, uf: 'SP', comissao_fonte: 'real', frete_fonte: 'real' }, o);
  const longo = async (ls, q) => { linhas = copia(ls); await novo()({ method: 'GET', headers: {} }, {}, new URL('http://x/good-checkout-offline/historico-longo?k=chave-teste&de=2026-10-01&ate=2026-10-13' + (q || ''))); assert.ok(resp && resp.ok, JSON.stringify(resp).slice(0, 200)); return resp; };
  const semCusto = { custo: null, margem: null }, caso = [L('1', 'A'), L('2', 'A', semCusto), L('3', 'B', semCusto), L('4', 'Z', { custo: 60, margem: 0 }), L('5', 'F', { frete_vendedor: null, margem: null, frete_fonte: 'ausente' })], d = await longo(caso), s = Object.fromEntries(d.skus.map((x) => [x.sku, x])), so = (x, cs) => cs.map((c) => x[c]), CS = ['un', 'fat', 'cus', 'un_c', 'mar', 'un_m', 'fat_m', 'cus_m'];
  assert.deepStrictEqual(so(s.A, CS), [2, 200, 30, 1, 30, 1, 100, 30]); assert.deepStrictEqual(so(s.B, CS), [1, 100, 0, 0, null, 0, 0, 0]); assert.deepStrictEqual(so(s.Z, CS), [1, 100, 60, 1, 0, 1, 100, 60]); assert.deepStrictEqual(so(s.F, CS), [1, 100, 30, 1, null, 0, 0, 0], 'frete que falta: sem margem, como na tela diz "sem o frete"');
  assert.deepStrictEqual([d.totais.margem, d.totais.un_sem_custo, d.totais.un_sem_custo_na_margem, d.canais.ml.mar, d.canais.ml.un_m, d.canais.ml.fat_m, d.canais.ml.un], [30, 2, 0, 30, 2, 200, 5]); assert.deepStrictEqual(d.skus.map((x) => x.sku).slice(-2).sort(), ['B', 'F'], 'quem não tem margem vai pro fim');
  /* a margem antiga, gravada sem o custo: fica no total (que avisa) e não no produto */
  { const v = await longo([L('1', 'A', { custo: null, margem: 60 }), L('2', 'C')]); assert.deepStrictEqual(so(v.skus.find((x) => x.sku === 'A'), CS), [1, 100, 0, 0, null, 0, 0, 0]); assert.deepStrictEqual([v.totais.margem, v.totais.un_sem_custo_na_margem], [90, 1]); }
  /* a Magalu que esperava o frete e a tarifa do TikTok entram no produto na mesma medida do total, e só em quem tem margem */
  { const mg = (ped, sku, o) => L(ped, sku, Object.assign({ canal: 'magalu', valor_produto: 50, valor_nota: 50, comissao: 5, imposto: 5, frete_vendedor: null, frete_fonte: 'ausente', margem: null }, o)), tk = (ped, sku, o) => L(ped, sku, Object.assign({ canal: 'tiktok', comissao: 12, frete_vendedor: 0, margem: 48 }, o));
    const v = await longo([mg('1', 'M'), mg('2', 'M2', { margem: 10 }), mg('3', 'M3', { custo: null, margem: 40 }), tk('4', 'T'), tk('5', 'T2', { custo: null, margem: 78 })]), m = Object.fromEntries(v.skus.map((x) => [x.sku, x]));
    assert.strictEqual(v.totais.fretes_previstos, 3, 'R$ 50: 4% de frete previsto, sem perguntar nada a ninguém'); assert.deepStrictEqual(so(m.M, CS), [1, 50, 30, 1, 8, 1, 50, 30]); assert.deepStrictEqual(so(m.M2, CS), [1, 50, 30, 1, 8, 1, 50, 30]); assert.deepStrictEqual([v.canais.magalu.un_m, v.canais.magalu.fat_m, v.canais.magalu.mar], [3, 150, 54]);
    assert.deepStrictEqual([m.M3.mar, m.M3.un_m, m.T2.mar, m.T2.un_m], [null, 0, null, 0]); assert.strictEqual(v.totais.tiktok_tarifa_estimada, 2); const tarifa = cent(48 - m.T.mar); assert.ok(tarifa > 0 && m.T.un_m === 1, 'a tarifa do TikTok chega no produto'); assert.strictEqual(v.totais.un_sem_custo_na_margem, 2);
    assert.strictEqual(v.totais.margem, cent(8 + 8 + 38 + m.T.mar + 78 - tarifa), 'o total não muda: é a soma de tudo que tem margem'); }
  /* a lista que não cabe toda: quem não tem margem não toma a vez na ordem da margem */
  { const S = require('../lib/checkout/margem-por-sku'), mk = (i, mar) => Object.assign(S.novo('s' + i), { mar, fat: 10, un: 1, fat_m: mar == null ? 0 : 10, cus_m: mar == null ? 0 : 5 }), ps = [mk(1, null), mk(2, -5), mk(3, null), mk(4, 7), mk(5, 0)], nomes = (v, n) => S.topo(ps, v, n).map((p) => p.sku);
    assert.deepStrictEqual(nomes((p) => p.mar, 9), ['s4', 's5', 's2']); assert.deepStrictEqual(nomes(S.taxa, 1), ['s4']); assert.deepStrictEqual(nomes(S.retorno, 2), ['s4', 's5']); assert.strictEqual(S.taxa(ps[3]), 0.7); assert.strictEqual(S.retorno(ps[3]), 1.4); assert.strictEqual(S.taxa(ps[0]), null); }

  /* na tela: o mesmo desenho do período curto, com a cobertura que veio */
  for (const emp of ['girassol', 'ambtotal']) { const t = tela(emp, [], { hist: d, ordem: { col: 'mc', dir: 1 } }), a = t.linhaDe('A'), b = t.linhaDe('B'); assert.match(a, /1\/2 un\. c\/ margem/); assert.match(a, />30%</); assert.ok(!/R\$ 0\.00|>0%/.test(b), b); assert.match(t.linhaDe('Z'), />0%</); assert.match(t.linhaDe('TOTAL'), />15%</, '30 de lucro em 200 das vendas que têm a conta'); assert.match(t.linhaDe('TOTAL'), /2\/5 un\. c\/ margem/);
    assert.deepStrictEqual(t.sai.linhas.find((z) => z[1] === 'B').slice(6, 10), ['', '', '', '']); const ordem = (o) => { const h = tela(emp, [], { hist: d, ordem: o }).html; return ['Z', 'A', 'B', 'F'].map((k) => [k, h.indexOf('class="sku">' + k + '<')]).sort((x, y) => x[1] - y[1]).map((x) => x[0]); };
    assert.deepStrictEqual(ordem({ col: 'mcpct', dir: -1 }).slice(0, 2), ['A', 'Z']); assert.deepStrictEqual(ordem({ col: 'mcpct', dir: 1 }).slice(0, 2), ['Z', 'A']); assert.deepStrictEqual(ordem({ col: 'mcusto', dir: -1 }).slice(0, 2), ['A', 'Z']); assert.strictEqual(ordem({ col: 'custo', dir: 1 })[3], 'B'); }

  /* ── o chat e o conector ── */
  const C = require('../lib/checkout/chat-analise'), antes = await longo([L('1', 'A'), L('2', 'Z', { custo: 60, margem: 0 })]), F = C.criarFerramentas({ hoje: '2026-12-10', consultarHistorico: async (de) => (de === '2026-10-01' ? d : antes) }).F, P = { de: '2026-10-01', ate: '2026-10-13' };
  const rk = await F.ranking_itens(Object.assign({ criterio: 'maior_margem_pct' }, P)), i = Object.fromEntries(rk.itens.map((x) => [x.sku, x]));
  assert.deepStrictEqual([i.A.margem, i.A.margem_pct_sobre_faturamento, i.A.custo], [30, 30, 30]); assert.match(i.A.margem_cobre, /^1 de 2 unidades/); assert.deepStrictEqual([i.B.margem, i.B.margem_pct_sobre_faturamento, i.B.custo], [null, null, null]); assert.match(i.B.margem_cobre, /NÃO é margem zero/); assert.deepStrictEqual([i.Z.margem, i.Z.margem_cobre], [0, undefined]);
  for (const [cr, p] of [['maior_margem', ['A', 'Z']], ['menor_margem', ['Z', 'A']], ['maior_margem_pct', ['A', 'Z']], ['menor_margem_pct', ['Z', 'A']]]) assert.deepStrictEqual((await F.ranking_itens(Object.assign({ criterio: cr }, P))).itens.map((x) => x.sku).slice(0, 2), p, cr);
  assert.ok(rk.avisos.some((a) => /2 unidade\(s\).*FORA do total de margem, que é PARCIAL/.test(a)) && !rk.avisos.some((a) => /sem custo.*SUPERESTIMADA/.test(a)), JSON.stringify(rk.avisos));
  const rs = await F.resumo_periodo(P); assert.deepStrictEqual([rs.por_canal[0].margem, rs.por_canal[0].margem_pct_sobre_faturamento], [30, 15]); assert.match(rs.por_canal[0].margem_cobre, /^2 de 5/);
  const cp = await F.comparar_periodos({ antes_de: '2026-09-01', antes_ate: '2026-09-13', depois_de: P.de, depois_ate: P.ate, top: 30 }), todos = cp.itens_que_mais_cairam.concat(cp.itens_que_mais_subiram), de = (k) => todos.find((x) => x.sku === k).margem;
  assert.deepStrictEqual([de('A').antes, de('A').depois, de('A').diferenca], [30, 30, 0]); assert.match(de('A').margem_cobre, /^depois: 1 de 2/); assert.deepStrictEqual([de('B').antes, de('B').depois, de('B').diferenca, de('B').diferenca_pct], [0, null, null, null]); assert.ok(!cp.itens_que_mais_cairam.length); assert.strictEqual(cp.por_canal_da_maior_queda_pra_maior_alta[0].margem.diferenca, 0);
  /* o mesmo SKU escrito de dois jeitos: a cobertura soma junto */
  { const v = await longo([L('1', 'PM1'), L('2', 'pm1'), L('3', ' pm1', semCusto)]), e = (await C.criarFerramentas({ hoje: '2026-12-10', consultarHistorico: async () => v }).F.buscar_item(Object.assign({ texto: 'pm1' }, P))).itens; assert.deepStrictEqual([e.length, e[0].unidades, e[0].margem, e[0].margem_pct_sobre_faturamento], [1, 3, 60, 30]); assert.match(e[0].margem_cobre, /^2 de 3/); }
  assert.strictEqual(cent(0.1 + 0.2), 0.3);
  console.log('ok — a margem de cada produto: o custo dele em qualquer período, com quantas vendas ela cobre; sem conta é "—", e sem o frete é provisória e diz'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e.stack); process.exit(1); });
