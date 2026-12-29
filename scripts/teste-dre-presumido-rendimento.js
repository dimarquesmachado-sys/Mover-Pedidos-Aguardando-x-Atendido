'use strict';
/* O RENDIMENTO DA APLICAÇÃO NO IRPJ E NA CSLL (29/12/2026 — lib/dre-presumido-mes, lib/dre-conta-imposto, lib/financas-rendimentos › guardarBase), com o código de produção. Valores e conta inventados.
   A: a base · B: o retido abate o IRPJ a pagar · C: o que vai pro arquivo · D: do extrato até o DRE, pelas rotas · E: a tela e a planilha */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), Zip = require('adm-zip');
const PM = require('../lib/dre-presumido-mes'), CI = require('../lib/dre-conta-imposto'), FE = require('../lib/dre-fechamento'), RD = require('../lib/financas-rendimentos'), DT = require('../lib/dre-tributos'), DC = require('../lib/dre-config');
const R = (x) => Math.round(x * 100), C = Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }] }), m27 = (i) => '2027-' + String(i).padStart(2, '0');
const rende = (o) => ({ ok: true, meses: Object.fromEntries(Object.entries(o).map(([i, [valor, retido]]) => [m27(i), { valor: R(valor), retido: R(retido || 0) }])) });
const lucro = (i, vendas, aplicacao, o) => PM.lucro(Object.assign({ mes: m27(i), hoje: '2029-01-05', regimeDe: (m) => DC.regimeDoMes(C, m), tributosDe: (m, visto) => DT.doMes(C, { revisao: 0, mudancas: [] }, m, visto), receitas: Object.fromEntries(vendas.map((v, k) => [m27(k + 1), R(v)])), aplicacao }, o));
const dois = (r) => { assert.ok(r.ok, r.motivo); return [r.irpj.mes, r.csll.mes]; }, V = [1000, 1000, 1000];

(async () => {
  /* ═══ A ═══ inteiro na base (15% e 9%), sem presunção, no mês em que rendeu, e só nele */
  const sem = dois(lucro(1, V)), mais = (i, a, irpj, csll) => assert.deepStrictEqual(dois(lucro(i, V, rende(a))), [sem[0] + R(irpj), sem[1] + R(csll)], i + ' ' + JSON.stringify(a));
  assert.deepStrictEqual(sem, [R(12), R(10.8)]); mais(1, { 1: [1000] }, 150, 90); mais(2, { 1: [1000] }, 0, 0); mais(2, { 1: [1000], 2: [500] }, 75, 45); mais(3, { 1: [1000], 2: [500], 3: [10] }, 1.5, 0.9); mais(1, { 2: [1000] }, 0, 0);
  /* o adicional de 10% é sobre a base inteira: R$ 60 mil no trimestre, com o rendimento junto */
  { const r = lucro(3, [0, 0, 0], rende({ 1: [100000] })); assert.deepStrictEqual([r.irpj.conta.base, r.irpj.conta.adicional, r.irpj.conta.total, r.csll.conta.total], [R(100000), R(4000), R(19000), R(9000)]); }
  /* a perda devolve o que os meses de antes provisionaram, e nunca abate a venda: na conta do trimestre ela para no zero */
  mais(2, { 1: [1000], 2: [-400] }, -60, -36); mais(2, { 1: [1000], 2: [-5000] }, -150, -90); mais(1, { 1: [-5000] }, 0, 0); mais(2, { 1: [-300], 2: [1000] }, 105, 63);
  { const r = lucro(3, V, rende({ 1: [1000, 7], 2: [-400], 3: [10, 1] })); assert.deepStrictEqual([r.aplicacao, r.irpj.conta.total, r.csll.conta.total], [{ valor: R(610), retido: R(8) }, sem[0] * 3 + R(91.5), sem[1] * 3 + R(54.9)]); assert.ok(r.avisos.some((t) => /rendeu no trimestre \(R\$ 610,00\).*maio e novembro/.test(t))); }
  { const r = lucro(3, V, rende({})); assert.strictEqual(r.aplicacao, null); assert.ok(!/aplicação/.test(r.avisos.join())); }
  /* o do trimestre passado não entra neste, nem o deste no que sobrou do limite */
  assert.deepStrictEqual(dois(lucro(4, [1000, 1000, 1000, 1000], rende({ 1: [1000] }))), sem);
  { const v = [1000000, 0, 0, 1500000, 0, 0], a = rende({ 1: [90000], 4: [90000] }); assert.deepStrictEqual([lucro(6, v, a).excedente, lucro(6, v, a).sobra_anterior], [0, R(250000)], 'o limite é das vendas'); }
  /* o acerto do ano é da presunção das vendas: o rendimento não muda a diferença, mas pode mudar o adicional — por isso vai junto */
  { const v = [1250000, 0, 0, 1500000, 0, 0, 1000000, 0, 0, 1000000, 0, 0], aj = (a) => lucro(12, v, a).ajustes.map((x) => [x.trimestre, x.irpj, x.csll]); assert.deepStrictEqual([aj(), aj(rende({ 4: [5000], 11: [900] }))], [[[2, R(-1000), R(-540)]], [[2, R(-1000), R(-540)]]]); }
  /* não li o arquivo: sem o número, nunca o número sem o rendimento */
  { const r = lucro(1, V, { ok: false, erro: 'x' }); assert.ok(!r.ok && /não li o rendimento/.test(r.motivo)); }

  /* ═══ B ═══ */
  const conta = (l, i, ap, extra) => CI.conta(Object.assign({ mes: m27(i), desde: '2027-01', modoDe: () => 'normal', apuradosDe: () => ap || {}, lancamentos: [], difalML: 0, lucro: l, venda: { itens: [], condicionais: [] } }, extra)), tri = lucro(3, V, rende({ 1: [1000, 100] })), T = tri.irpj.conta.total;
  { const c = conta(tri, 3); assert.deepStrictEqual([c.irpj.a_recolher, c.irpj.retido, c.irpj.falta, c.csll.retido, c.csll.falta], [T, R(100), T - R(100), 0, tri.csll.conta.total], 'só do IRPJ'); }
  { const c = conta(tri, 3, { irpj: { debito: T, recolher: T - R(100), obs: '', por: 'x' } }); assert.deepStrictEqual([c.irpj.retido, c.irpj.falta], [0, T - R(100)], 'o a recolher da contabilidade já vem depois do retido: não desconta duas vezes'); }
  { const c = conta(lucro(2, V, rende({ 1: [1000, 100] })), 2); assert.deepStrictEqual([c.irpj.retido, c.irpj.falta], [0, null], 'o trimestre aberto não tem guia'); }
  { const c = conta(tri, 3), pagos = Object.fromEntries(Object.keys(c).map((k) => [k, { pago: k === 'irpj' ? 1000 : 0, a_pagar_previsto: 0 }])); assert.strictEqual(FE.comPagos(c, pagos, 0).irpj.falta, T - R(100) - 1000, 'no mês fechado, também'); delete c.irpj.retido; assert.strictEqual(FE.comPagos(c, pagos, 0).irpj.falta, T - 1000, 'o fechamento de antes disto não tem o campo'); }

  /* ═══ C ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rende-ir-')), arq = RD.arquivo(dir), mes = (m, rendimento, imposto, cash) => ({ mes: m, patrimonio: { mes: m, inicial: 0, aportes: 0, final: 0, rendimento, imposto }, linhas: cash ? [{ dia: m + '-03', historico: 'Cashback', detalhe: '', doc: 's', valor: cash }] : [] }), btg = (meses, numero) => ({ conta: 'btg', numero: numero || '111', meses });
  const guarda = (contas, estados, o) => { o = Object.assign({ config: C, limpo: true, fechado: () => false }, o); const p = RD.planejar({ contas, config: o.config, lancamentos: [] }); for (const [k, e] of Object.entries(estados || {})) for (const id of [...p.estado.keys()]) if (id.includes(k)) p.estado.set(id, e); return RD.guardarBase(arq, contas, p, o.config, o.limpo, o.fechado); }, le = () => RD.lerBase(arq).meses;
  const DOIS = [btg([mes('2026-12', 900, -9, 5), mes('2027-01', 1000, -10, 30), mes('2027-02', -200, 0)])];
  assert.deepStrictEqual(RD.lerBase(arq), { ok: true, meses: {} }); assert.strictEqual(guarda(DOIS), true); assert.deepStrictEqual(le(), { '2027-01': { valor: 1030, retido: 10 }, '2027-02': { valor: -200, retido: 0 } }, 'o rendimento e o cashback; dezembro é Simples'); assert.strictEqual(guarda(DOIS), false, 'sem mudança não regrava');
  guarda([DOIS[0], btg([mes('2027-01', 50, -1)], '222')]); assert.deepStrictEqual(le()['2027-01'], { valor: 1080, retido: 11 }, 'duas contas somam');
  /* só conta o que está no DRE; o retido vai com o rendimento dele */
  for (const [e, v] of [['lancado', [1030, 10]], ['a-mao', [1030, 10]], ['mexido', [1030, 10]], ['apagado', [30, 0]], ['sem-categoria', [30, 0]]]) { guarda(DOIS, { '2027-01-rendimento': e }); assert.deepStrictEqual(le()['2027-01'], { valor: v[0], retido: v[1] }, e); }
  guarda(DOIS, {}, { fechado: (m) => m === '2027-01' }); assert.deepStrictEqual(le()['2027-01'], { valor: 0, retido: 0 }, 'o mês fechado não aceitou o ganho: não cobra o imposto dele'); guarda(DOIS, { '2027-01-rendimento': 'lancado' }, { fechado: () => true }); assert.deepStrictEqual(le()['2027-01'], { valor: 1000, retido: 10 }, 'o que já estava lançado quando fechou');
  guarda([btg([mes('2027-01', 0, -7)])]); assert.deepStrictEqual(le(), { '2027-01': { valor: 0, retido: 7 } }, 'só o imposto no mês');
  /* com extrato por ler, o mês que não se viu fica; lido tudo, o que saiu do Financeiro sai */
  guarda(DOIS); guarda([btg([mes('2027-02', 70, 0)])], {}, { limpo: false }); assert.deepStrictEqual(le(), { '2027-01': { valor: 1030, retido: 10 }, '2027-02': { valor: 70, retido: 0 } }); guarda([]); assert.deepStrictEqual(le(), {});
  for (const t of ['{', '{"v":1}', '{"v":1,"meses":[]}', '{"v":2,"meses":{}}', '{"v":1,"meses":{"2027-01":{"valor":"9","retido":0}}}', '{"v":1,"meses":{"2027-01":{"valor":9}}}', '{"v":1,"meses":{"2027-13":{"valor":9,"retido":0}}}']) { fs.writeFileSync(arq, t); assert.strictEqual(RD.lerBase(arq).ok, false, t); }
  assert.throws(() => guarda(DOIS, {}, { limpo: false }), /não abre/, 'estragado e sem ter lido tudo: não escreve por cima do que não sabe'); assert.strictEqual(guarda(DOIS), true); assert.strictEqual(le()['2027-01'].valor, 1030); fs.unlinkSync(arq);

  /* ═══ D ═══ */
  assert.ok(DC.salvar(DC.arquivo(dir), { revisao: 0, config: C }, 'chefe').ok); let rev = 0; for (const t of ['icms', 'difal', 'fcp', 'icms-st', 'ipi', 'cbs', 'ibs']) assert.ok(DT.gravar(DT.arquivo(dir), C, { revisao: rev++, acao: 'mudar', tributo: t, de: '2027-01', liga: false, motivo: 'teste' }, 'chefe').ok);
  const chamar = async (m, u) => { const q = new URL('http://x' + u).searchParams, de = q.get('de') || '', f = 100000; if (u.includes('historico')) return { status: 200, corpo: { ok: true, dias: { [de]: { fat: f, pedidos: 1 } }, aliquotas_usadas: { [de.slice(0, 7)]: { valor: 10 } }, totais: { faturamento: f, imposto: f * 0.1, custo: f * 0.3, frete: f * 0.05, margem: f * 0.4, pedidos: 3, fora_da_conta: { faturamento: 0, imposto: 0, custo: 0, frete: 0, pedidos: 0 }, financeiro: { linhas: 1, completo: true } } } };
    return { status: 200, corpo: { ok: true, categorias: { ads: 100 }, periodos_ok: Object.fromEntries([1, 2, 3, 4, 5].map((x) => [m27(x) + '-01', '2027-05-30T07:00:00Z'])) } }; };
  const T0 = Date.parse('2027-04-10T15:00:00Z'), rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, readBody: async (q) => q.corpo, validarSessao: (k) => k, lerChaveAdmin: () => null, marca: { LOGO: '/l', PREFIXO: '/g', NOME: 'X' }, souAdmin: (q) => q === 'chefe', CACHE_DIR: dir, ligado: true, semShopee: true, agora: () => T0, chamar });
  const pede = async (u, corpo) => { const res = { writeHead: (st) => { res.st = st; }, end: (b) => { res.fim = b; } }; await rota({ headers: { cookie: 'chefe', host: 'x' }, corpo }, res, new URL('http://x/g' + u), corpo ? 'POST' : 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.corpo)); return res.corpo || res.fim; }, dre = (m) => pede('/dre-mes-ler?mes=' + m);
  const antes = await dre('2027-03'); assert.ok(Number.isSafeInteger(antes.resultado.confirmado.lucro_liquido), antes.avisos.join()); let contas = [btg([mes('2027-03', R(8000), -R(300), R(20))])], n = 0;
  const log = console.log; console.log = () => {}; const gastos = require('../lib/checkout/rotas-dre-gastos').criar({ prefixo: '/g', json: () => {}, readBody: async () => null, CACHE_DIR: dir, trancado: () => null, agora: () => T0 + 1000 * n++, ver: async () => ({ contas, config: DC.ler(DC.arquivo(dir)).config, prova: new Map(), faltam: 0, limpo: true }) });
  assert.strictEqual((await gastos.lancar()).criados, 2, 'o rendimento e o cashback; o retido não é despesa'); console.log = log;
  const d = await dre('2027-03'), L = d.presumido.lucro;
  assert.deepStrictEqual([L.aplicacao, L.irpj.mes - antes.presumido.lucro.irpj.mes, L.csll.mes - antes.presumido.lucro.csll.mes], [{ valor: R(8020), retido: R(300) }, R(8020 * 0.15), R(8020 * 0.09)]);
  assert.strictEqual(d.resultado.confirmado.lucro_liquido - antes.resultado.confirmado.lucro_liquido, R(8020) - R(8020 * 0.24), 'o lucro sobe o que rendeu, já sem o imposto dele');
  assert.deepStrictEqual([d.presumido.conta.irpj.retido, d.presumido.conta.irpj.falta], [R(300), L.irpj.conta.total - R(300)]);

  /* ═══ E ═══ */
  const html = require('../lib/checkout/painel/dre').renderizar({ LOGO: '/l', PREFIXO: '/g', NOME: 'G' }), js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')), els = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', setAttribute() {}, append() {}, after() {} });
  const tela = new Function('document', 'window', 'location', 'history', 'fetch', js + '\nreturn { linhasDaConta };')({ getElementById: el, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] }, {}, { search: '', pathname: '/g/dre' }, { replaceState() {} }, async () => ({ ok: false, status: 500, json: async () => null }));
  { const l = tela.linhasDaConta(d, 'irpj'), de = (x) => l.find((y) => y.nome.startsWith(x)); assert.deepStrictEqual([de('O que a aplicação rendeu').v, de('Lucro presumido').nota], ['8.020,00', '8% da receita, mais o que a aplicação rendeu']); assert.ok(/o banco já reteve 300,00 na aplicação/.test(de('Pagamento').nota), de('Pagamento').nota); assert.ok(!/reteve/.test(tela.linhasDaConta(d, 'csll').map((x) => x.nota).join())); }
  assert.ok(!/aplicação/.test(JSON.stringify(tela.linhasDaConta(antes, 'irpj'))), 'sem aplicação, a conta é a de sempre');
  { const z = new Zip(await pede('/dre-exportar?mes=2027-03&anexos=0')), e = z.getEntries().find((x) => /\.xlsx$/.test(x.entryName)), x = e ? new Zip(e.getData()) : z; assert.strictEqual((x.getEntries().map((y) => y.getData().toString('utf8')).join('').match(/o que falta já desconta R\$ 300,00 que o banco reteve na aplicação/g) || []).length, 1); }
  /* o arquivo estragado tira o número, e volta quando ele volta */
  { const b = fs.readFileSync(arq); fs.writeFileSync(arq, '{'); const r = await dre('2027-03'); assert.ok(!r.presumido.lucro.ok && /rendimento das aplicações/.test(r.presumido.lucro.motivo) && r.resultado.confirmado.lucro_liquido === null); fs.writeFileSync(arq, b); }
  fs.rmSync(dir, { recursive: true, force: true }); console.log('✓ teste-dre-presumido-rendimento: o que a aplicação rendeu paga IRPJ e CSLL no mês dele, e o que o banco reteve desconta do IRPJ, uma vez só');
})().catch((e) => { console.error(e); process.exit(1); });
