'use strict';
/* A CONTA-CORRENTE DE CADA IMPOSTO (24/12/2026 — P4b de docs/NORTE-DRE-PRESUMIDO.md), com o código de produção.
   A: débito − crédito − saldo, sem misturar imposto · B: o que se pode lançar, e quando · C: no resultado · D: a rota inteira · E: as telas */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const CI = require('../lib/dre-conta-imposto'), AP = require('../lib/dre-apurados'), DT = require('../lib/dre-tributos'), DC = require('../lib/dre-config'), DL = require('../lib/dre-lancamentos'), DR = require('../lib/dre-resultado');
const R = (x) => Math.round(x * 100), AGORA = Date.parse('2027-04-10T15:00:00Z'), ZERO = { revisao: 0, mudancas: [] };
const C = Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }] });
(async () => {
  /* ═══ A ═══ */
  const conta = (mes, deb, lanc, o) => { o = o || {}; const apur = (k) => Object.fromEntries(Object.entries(deb[k] || {}).map(([t, v]) => [t, Array.isArray(v) ? { debito: R(v[0]), recolher: R(v[1]) } : { debito: R(v), recolher: null }]));
    return CI.conta({ mes, desde: '2027-01', modoDe: (id, m) => DT.doMes(C, ZERO, m)[id].modo, apuradosDe: apur, venda: { itens: Object.entries(apur(mes)).map(([id, a]) => ({ id, centavos: a.debito })) }, lucro: o.lucro || null, difalML: o.ml === undefined ? 0 : o.ml,
      lancamentos: lanc.map(([c, m, v, s]) => ({ categoria: 'fiscal:' + c, mes: m, centavos: R(v), status: s || 'confirmado' })) }); };
  const so = (c, ...k) => k.map((x) => c[x]);
  /* T1 do pedido: 60 de crédito em SP, 40 de débito: sobram 20, e o DIFAL de 140 continua devido; o que o marketplace recolheu quita */
  let c = conta('2027-01', { '2027-01': { icms: 40, difal: 140 } }, [['credito-icms-compra', '2027-01', 60]], { ml: R(140) });
  assert.deepStrictEqual(so(c.icms, 'a_recolher', 'saldo_seguinte', 'falta'), [0, R(20), 0]); assert.deepStrictEqual(so(c.difal, 'a_recolher', 'pago_ml', 'falta', 'credito'), [R(140), R(140), 0, 0]);
  assert.strictEqual(conta('2027-01', { '2027-01': { icms: 40, difal: 140 } }, [['credito-icms-compra', '2027-01', 60]]).difal.falta, R(140));
  c = conta('2027-01', { '2027-01': { difal: 140 } }, [['guia-difal', '2027-01', 20]], { ml: null }).difal; assert.ok(c.a_recolher === R(140) && c.pago === R(20) && c.pago_ml === null && c.falta === null && /fatura do Mercado Livre/.test(c.motivo), 'a fatura que não veio não é zero');
  assert.deepStrictEqual(so(conta('2027-01', {}, [], { ml: null }).difal, 'a_recolher', 'falta'), [null, null]);
  /* o saldo anda: estoque de abertura de 1.000 abate janeiro e fevereiro, e o que falta em março é o resto */
  const D = { '2027-01': { icms: 400 }, '2027-02': { icms: 450 }, '2027-03': { icms: 300 } }, L = [['credito-icms-estoque', '2027-01', 1000], ['credito-icms-frete', '2027-03', 50], ['credito-icms-compra', '2027-03', 77, 'previsto'], ['guia-icms', '2027-03', 60], ['guia-icms', '2027-03', 30], ['guia-icms', '2027-03', 9, 'previsto'], ['guia-icms', '2027-02', 5]];
  assert.deepStrictEqual(['2027-01', '2027-02', '2027-03'].map((m) => so(conta(m, D, L).icms, 'saldo_anterior', 'a_recolher', 'saldo_seguinte')), [[0, 0, R(600)], [R(600), 0, R(150)], [R(150), R(100), 0]]);
  assert.deepStrictEqual(so(conta('2027-03', D, L).icms, 'credito', 'credito_a_conferir', 'pago', 'a_pagar_previsto', 'falta'), [R(50), R(77), R(90), R(9), R(10)], 'várias guias; o previsto não abate nem quita');
  assert.strictEqual(conta('2027-02', D, L).icms.falta, R(-5), 'pago a mais aparece');
  /* CBS não paga IBS */
  c = conta('2027-03', { '2027-03': { cbs: 104, ibs: 1 } }, [['credito-cbs-servico', '2027-03', 200]]); assert.deepStrictEqual([c.cbs.saldo_seguinte, c.ibs.a_recolher], [R(96), R(1)]);
  assert.strictEqual(conta('2027-02', { '2027-01': { icms: 400 }, '2027-02': { icms: 50 } }, [['credito-icms-compra', '2027-01', 100]]).icms.a_recolher, R(50), 'o que faltou em janeiro é dívida de janeiro, não de fevereiro');
  /* sem o débito de trás o saldo não se sabe; sem crédito, não importa */
  c = conta('2027-03', { '2027-03': { icms: 300 } }, [['credito-icms-estoque', '2027-01', 1000]]).icms; assert.deepStrictEqual(so(c, 'saldo_anterior', 'calculado', 'a_recolher', 'falta', 'saldo_seguinte'), [null, null, null, null, null]); assert.ok(/informe o ICMS próprio das vendas de 01\/2027/.test(c.motivo));
  assert.strictEqual(conta('2027-03', { '2027-03': { icms: 300 } }, []).icms.a_recolher, R(300)); assert.strictEqual(conta('2027-01', {}, []).icms.a_recolher, null);
  assert.strictEqual(conta('2027-05', { '2027-05': { ipi: 5 } }, [['credito-ipi-compra', '2027-03', 30]]).ipi.saldo_anterior, R(30), 'o mês em que o IPI é zero não trava o saldo');
  /* o informado manda, e a diferença fica à vista */
  c = conta('2027-01', { '2027-01': { icms: [400, 350] } }, [['credito-icms-compra', '2027-01', 100]]).icms; assert.deepStrictEqual(so(c, 'calculado', 'a_recolher', 'informado', 'falta'), [R(300), R(350), true, R(350)]);
  /* IRPJ: do trimestre, com as cotas pagas em qualquer mês dele */
  const lucro = { ok: true, estado: 'trimestre', irpj: { conta: { total: R(900) } }, csll: { conta: { total: R(500) }, apurado: { debito: R(510) } } };
  c = conta('2027-03', { '2027-T1': { csll: [510, 480] } }, [['guia-irpj', '2027-03', 300], ['guia-irpj', '2027-02', 300], ['guia-irpj', '2027-04', 300]], { lucro }); assert.deepStrictEqual([c.irpj.pago, c.irpj.falta, c.csll.a_recolher], [R(600), R(300), R(480)]);
  assert.strictEqual(conta('2027-02', {}, [], { lucro: { ok: true, estado: 'provisao' } }).irpj.a_recolher, null); assert.strictEqual(conta('2027-03', {}, [], { lucro: { ok: false, motivo: 'não li as vendas' } }).irpj.motivo, 'não li as vendas');

  /* duas linhas seguidas do Presumido são um período só; um Simples no meio recomeça */
  { const g = (...l) => l.map(([regime, de]) => ({ regime, de })); assert.deepStrictEqual([CI.desdeQuando(g(['simples', '2026-01'], ['presumido', '2027-01'], ['presumido', '2027-02']), '2027-03'), CI.desdeQuando(g(['presumido', '2027-01'], ['simples', '2027-04'], ['presumido', '2028-01']), '2028-02'), CI.desdeQuando(g(['presumido', '2027-01'], ['presumido', '2027-05']), '2027-02'), CI.desdeQuando(g(['simples', '2026-01']), '2026-02')], ['2027-01', '2028-01', '2027-01', null]); }

  /* ═══ B ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dre-ci-')), cache = path.join(dir, 'g'); fs.mkdirSync(cache); assert.ok(DC.salvar(DC.arquivo(cache), { revisao: 0, config: C }, 'chefe').ok);
  const vend = { '2027-01-05': 180000, '2027-02-05': 180000, '2027-03-05': 180000 };
  let semFatura = false;
  const chamar = async (m, u) => { if (semFatura && u.includes('ml-billing')) return { status: 500, corpo: { erro: 'caiu' } }; const q = new URL('http://x' + u).searchParams, dias = {}; let f = 0; for (const [d, v] of Object.entries(vend)) if (q.get('de') <= d && d <= q.get('ate')) { dias[d] = { fat: v }; f += v; }
    if (u.includes('historico')) return { status: 200, corpo: { ok: true, dias, aliquotas_usadas: {}, totais: { faturamento: f, imposto: f * 0.1, custo: f * 0.3, frete: f * 0.05, margem: f * 0.4, pedidos: 3, fora_da_conta: { faturamento: 0, imposto: 0, custo: 0, frete: 0, pedidos: 0 }, financeiro: { linhas: 1, completo: true } } } };
    return { status: 200, corpo: { ok: true, categorias: { ads: 100, imposto: 70 }, periodos_ok: Object.fromEntries(['01', '02', '03', '04', '05'].map((x) => ['2027-' + x + '-01', '2027-05-30T07:00:00Z'])) } }; };
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, readBody: async (q) => q.corpo, validarSessao: (k) => k, lerChaveAdmin: () => null, marca: { LOGO: '/l', PREFIXO: '/g', NOME: 'X' }, souAdmin: () => true, CACHE_DIR: cache, ligado: true, semShopee: true, agora: () => AGORA, chamar });
  const pede = async (m, p, corpo) => { const res = {}; await rota({ headers: { cookie: 'chefe', host: 'x' }, corpo }, res, new URL('http://x/g' + p), m); return [res.st, res.corpo]; };
  const log = console.log; console.log = () => {}; let n = 0;
  const lanca = (categoria, mes, v, o) => pede('POST', '/dre-lancamentos-gravar', Object.assign({ acao: 'criar', pedido: 'pedido-' + (++n), dados: Object.assign({ categoria, socio: null, fornecedor: '', descricao: 'x', centavos: R(v), mes, vencimento: null, status: 'confirmado', obs: '' }, o) }, o && o.mais));
  const nao = ([st, r], re, s) => assert.ok(st === (s || 400) && re.test(r.erro), JSON.stringify([st, r]));
  assert.ok(CI.FISCAIS.every((x) => !C.categorias.some((y) => y.id === x.id)) && new Set(CI.FISCAIS.map((x) => x.id)).size === 21);
  nao(await lanca('fiscal:guia-icms', '2026-12', 1), /12\/2026 o regime não é/); nao(await lanca('fiscal:credito-cbs-servico', '2027-02', 1), /só teste/); nao(await lanca('fiscal:guia-pis', '2027-03', 1), /não se aplica em 03\/2027/); nao(await lanca('fiscal:guia-icms', '2027-01', 1, { mais: { repete: true } }), /não se repetem/); nao(await lanca('fiscal:guia-inss', '2027-01', 1), /escolha a categoria/);
  nao(await lanca('impostos-e-taxas', '2027-01', 9, { descricao: 'GNRE DIFAL MG' }), /só dá baixa/, 409); assert.strictEqual((await lanca('impostos-e-taxas', '2026-11', 9, { descricao: 'GNRE DIFAL MG' }))[0], 200, 'no Simples não é regra'); assert.strictEqual((await lanca('impostos-e-taxas', '2027-01', 9, { descricao: 'DARF INSS folha' }))[0], 200);

  /* ═══ C ═══ */
  { const l = [['fiscal:credito-cbs-servico', 100, 'confirmado'], ['fiscal:credito-cbs-servico', 10, 'previsto'], ['fiscal:credito-icms-compra', 500, 'confirmado'], ['fiscal:guia-icms', 900, 'confirmado'], ['aluguel', 50, 'confirmado']].map(([categoria, v, status]) => ({ categoria, centavos: R(v), status }));
    const f = DR.fechar({ margem: R(1000), receita: R(5000), lancado: { lancamentos: l }, config: CI.comFiscais(C) });
    assert.deepStrictEqual([f.confirmado.lucro_operacional, f.com_previsto.lucro_operacional, f.creditos.length, f.creditos_fora.map((x) => x.confirmado), f.confirmado.despesas], [R(1050), R(1060), 1, [R(500)], R(50)], 'a guia não é despesa; o crédito da compra não soma'); }

  /* ═══ D ═══ */
  const mes = async (m) => (await pede('GET', '/dre-mes-ler?mes=' + m))[1], grava = async (tributo, competencia, debito) => { const d = await mes('2027-01'); assert.strictEqual((await pede('POST', '/dre-apurados-gravar', { revisao: d.presumido.revisao, tributo, competencia, debito }))[0], 200); };
  for (const [t, v] of [['icms', 20000], ['difal', 3000], ['fcp', 0], ['icms-st', 0], ['ipi', 0]]) await grava(t, '2027-01', R(v));
  const antes = (await mes('2027-01')).resultado.confirmado.lucro_liquido;
  assert.strictEqual((await lanca('fiscal:credito-icms-estoque', '2027-01', 25000, { descricao: 'estoque de 31/12' }))[0], 200); for (let i = 0; i < 2; i++) await lanca('fiscal:guia-difal', '2027-01', 1000);
  let d = await mes('2027-01'); assert.strictEqual(d.resultado.confirmado.lucro_liquido, antes, 'nem a guia nem o crédito do estoque mexem no lucro');
  assert.deepStrictEqual([d.presumido.conta.icms.saldo_seguinte, d.presumido.conta.difal.falta, d.presumido.conta.pis.falta], [R(5000), R(3000 - 2000 - 70), R(157000 * 0.0065)]);
  await lanca('fiscal:credito-icms-frete', '2027-01', 200); d = await mes('2027-01'); assert.strictEqual(d.resultado.confirmado.lucro_liquido, antes + R(200)); assert.strictEqual((await mes('2027-02')).presumido.conta.icms.saldo_anterior, R(5200));
  assert.strictEqual((await mes('2026-12')).presumido, undefined);
  const ls = (await pede('GET', '/dre-lancamentos-ler?mes=2027-01'))[1]; assert.ok(ls.presumido === true && ls.totais.guia.confirmado === R(2000) && ls.totais.credito.confirmado === R(25200) && ls.categorias.filter((x) => x.tributo).length === 21); assert.ok(!(await pede('GET', '/dre-config-ler'))[1].config.categorias.some((x) => x.tributo), 'a configuração não mostra as fixas');
  /* confirmar um previsto e anexar passam pela mesma regra */
  { const [, r] = await lanca('fiscal:guia-fcp', '2027-01', 5, { status: 'previsto' }); assert.strictEqual((await pede('POST', '/dre-lancamentos-gravar', { acao: 'status', id: r.lancamento.id, rev: r.lancamento.rev, status: 'confirmado' }))[0], 200); assert.strictEqual((await mes('2027-01')).presumido.conta.fcp.falta, R(-5)); }

  semFatura = true; d = await mes('2027-01'); semFatura = false; assert.deepStrictEqual([d.presumido.conta.difal.a_recolher, d.presumido.conta.difal.falta], [R(3000), null], 'pela rota');
  /* o IRPJ apurado e desligado depois: não há o que recolher */
  { d = await mes('2027-01'); assert.strictEqual((await pede('POST', '/dre-apurados-gravar', { revisao: d.presumido.revisao, tributo: 'irpj', competencia: '2027-T1', debito: 10000, recolher: 8000 }))[0], 200); assert.strictEqual((await mes('2027-03')).presumido.conta.irpj.falta, 8000);
    const arq = DT.arquivo(cache); assert.ok(DT.gravar(arq, DC.ler(DC.arquivo(cache)).config, { revisao: 0, acao: 'mudar', tributo: 'irpj', de: '2027-01', liga: false, motivo: 'x' }, 'c').ok); d = await mes('2027-03'); assert.deepStrictEqual([d.presumido.conta.irpj.a_recolher, d.presumido.conta.irpj.falta, d.presumido.lucro.irpj.mes], [0, 0, 0]); fs.unlinkSync(arq); }
  /* o ICMS desligado depois: o crédito dele não soma nem abate, e o lançamento continua lá pra corrigir */
  { const cfg = DC.ler(DC.arquivo(cache)).config, arq = DT.arquivo(cache); assert.ok(DT.gravar(arq, cfg, { revisao: 0, acao: 'mudar', tributo: 'icms', de: '2027-01', liga: false, motivo: 'x' }, 'c').ok); const x = await mes('2027-01'), y = await mes('2027-02');
    assert.deepStrictEqual([x.resultado.creditos, x.resultado.creditos_fora.length, x.presumido.conta.icms.credito, y.presumido.conta.icms.saldo_anterior], [[], 2, 0, 0]); assert.ok(x.resultado.creditos_fora.every((k) => /não se aplica em 01\/2027/.test(k.motivo))); fs.unlinkSync(arq); }

  /* ═══ E ═══ */
  const abre = (tela, search, fim) => { const html = require('../lib/checkout/painel/' + tela).renderizar({ LOGO: '/l', PREFIXO: '/g', NOME: 'G' }), els = {}, campos = { categoria: { value: '' }, repete: { checked: true }, descricao: { focus() {} } };
    const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', value: '', hidden: false, elements: Object.assign([], campos), setAttribute() {}, append() {}, prepend() {}, after() {} });
    return [new Function('document', 'window', 'location', 'history', 'fetch', html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')) + '\nreturn { ' + fim + ' };')({ getElementById: el, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] }, { addEventListener() {} }, { search, pathname: '/g' }, { replaceState() {} }, async (u, o) => { const [st, corpo] = await pede((o && o.method) || 'GET', u.slice(2), o && o.body && JSON.parse(o.body)); return { ok: st === 200, status: st, json: async () => corpo }; }), els, campos]; };
  const passa = async () => { for (let i = 0; i < 80; i++) await new Promise((k) => setImmediate(k)); };
  { const [T] = abre('dre', '', 'linhasDaConta, saldoDoImposto, linhasDoMes, foraDaSoma'); await passa(); d = await mes('2027-01');
    assert.strictEqual(T.saldoDoImposto(d, 'icms'), 'crédito 25.200,00 · a recolher 0,00 · sobram 5.200,00 pro mês seguinte'); assert.strictEqual(T.saldoDoImposto(d, 'difal'), 'a recolher 3.000,00 · o Mercado Livre já recolheu 70,00 · pago 2.000,00 · falta pagar 930,00'); assert.strictEqual(T.saldoDoImposto(d, 'icms-st'), ''); assert.ok(/pago 5,00 · a fatura/.test(T.saldoDoImposto({ presumido: { conta: { difal: { credito: 0, saldo_anterior: 0, credito_a_conferir: 0, a_recolher: 900, calculado: 900, pago: 500, pago_ml: null, falta: null, saldo_seguinte: 0, motivo: 'a fatura não veio' } } } }, 'difal')));
    assert.ok(T.linhasDaConta(d, 'venda').find((l) => l.nome === 'ICMS próprio').nota.includes('\ncrédito 25.200,00') && T.foraDaSoma(d).some((x) => /estoque de abertura/.test(x.nome) && x.v === R(25000)));
    let s = 0; for (const x of T.linhasDoMes(d, 'confirmado')) if (x.total) assert.strictEqual(x.v, s, x.nome); else s += x.v;
    assert.ok(T.linhasDaConta(await mes('2027-03'), 'irpj').some((l) => l.nome === 'Pagamento' && /falta pagar/.test(l.nota))); }
  { const [, els, campos] = abre('dre-lancamentos', '?mes=2027-01&novo=1', 'socioAparece'); await passa(); assert.ok(/Guia de ICMS DIFAL de vendas \(GNRE\)/.test(els.lado.innerHTML) && /Crédito de ICMS: compra e importação/.test(els.lado.innerHTML) && /Novo lançamento/.test(els.lado.innerHTML) && /Guias <b>2\.005,00/.test(els.totais.innerHTML), 'o link do DRE abre o formulário pronto');
    const [T2, e2, c2] = abre('dre-lancamentos', '?mes=2027-01&novo=1', 'socioAparece'); await passa(); c2.categoria.value = 'fiscal:credito-icms-compra'; T2.socioAparece(); assert.deepStrictEqual([e2['rot-mes'].textContent, c2.repete.checked], ['Mês do crédito', false]); assert.ok(campos); }
  DC.salvar(DC.arquivo(cache), { revisao: 1, config: Object.assign({}, DC.ler(DC.arquivo(cache)).config, { regimes: [{ regime: 'simples', de: '2026-01' }] }) }, 'chefe');
  { const x = await mes('2027-01'); assert.deepStrictEqual([x.resultado.confirmado.outras_receitas, x.resultado.creditos, x.resultado.creditos_fora.length], [0, [], 2], 'no Simples o crédito que ficou não vira lucro'); }
  { const r = await pede('GET', '/dre-lancamentos-ler?mes=2027-01'); assert.ok(r[0] === 200 && r[1].presumido === false && r[1].totais.guia.confirmado === R(2005), 'trocou o regime: o que já foi lançado continua lá'); const [, els] = abre('dre-lancamentos', '?mes=2027-02&novo=1', 'socioAparece'); await passa(); assert.ok(!/Guia de|Crédito de/.test(els.lado.innerHTML), 'quem está no Simples não vê as categorias'); }
  console.log = log; fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — a conta-corrente do imposto: crédito, saldo, guia e GNRE por imposto sem misturar, a guia não é despesa, e o crédito da compra não soma no lucro');
})().catch((e) => { console.error(e); process.exit(1); });
