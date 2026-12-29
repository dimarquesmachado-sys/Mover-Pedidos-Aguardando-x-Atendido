'use strict';
/* O QUE A APLICAÇÃO RENDEU, NO DRE (29/12/2026 — lib/financas-rendimentos, lib/checkout/rotas-dre-gastos e a tela), com o código de produção. Valores, conta e nomes inventados. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const R = require('../lib/financas-rendimentos'), G = require('../lib/financas-gastos'), DL = require('../lib/dre-lancamentos'), DC = require('../lib/dre-config');
const T0 = Date.parse('2026-12-29T12:00:00Z'), base = Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }] });
const ln = (dia, historico, valor) => ({ dia, historico, detalhe: '', doc: 'saldo 1', valor }), mes = (m, pat, linhas) => ({ mes: m, linhas: linhas || [], patrimonio: pat && Object.assign({ mes: m, inicial: 0, aportes: 0, final: 0 }, pat) });
const btg = (meses, numero = '111') => ({ conta: 'btg', numero, meses });
const TRES = () => btg([mes('2026-09', { rendimento: 100000, imposto: -500 }, [ln('2026-09-02', 'Cashback', 300), ln('2026-09-03', 'Cashback', 200), ln('2026-09-04', 'Taxa da carteira', -4000), ln('2026-09-05', 'TED recebida', 900000)]), mes('2026-10', { rendimento: -7000, imposto: 0 }), mes('2026-11', null, [ln('2026-11-03', 'Cashback', 50)])]);

(async () => {
  /* ═══ o que sai do extrato: o rendimento, o imposto e o cashback. A taxa e a TED não */
  assert.deepStrictEqual(R.itens([TRES(), { conta: 'banco-do-brasil', numero: '9', meses: [mes('2026-09', { rendimento: 5, imposto: 0 }, [ln('2026-09-02', 'Cashback', 5)])] }]).map((x) => [x.mes, x.que, x.valor]), [['2026-09', 'rendimento', 100000], ['2026-09', 'imposto', -500], ['2026-09', 'cashback', 500], ['2026-10', 'rendimento', -7000], ['2026-11', 'cashback', 50]]);
  assert.strictEqual(new Set(R.itens([TRES(), btg(TRES().meses, '222')]).map((x) => x.id)).size, 10, 'duas contas no mesmo banco: cada uma com o dela'); assert.ok(!JSON.stringify(R.itens([btg(TRES().meses, '987654')]).map((x) => x.id)).includes('987654'), 'o número da conta não vai no pedido');

  /* ═══ a rota: lança de verdade no DRE */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rende-')), arq = DL.arquivo(dir), log = console.log; console.log = () => {};
  let contas = [TRES()], config = base, limpo = true, fechados = [], n = 0;
  const rota = require('../lib/checkout/rotas-dre-gastos').criar({ prefixo: '/g', json: (res, st, j) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(j)); }, readBody: async (q) => q.corpo, CACHE_DIR: dir, trancado: (m) => (m.some((x) => fechados.includes(x)) ? { status: 409, erro: 'fechado' } : null), agora: () => T0 + 1000 * n++, ver: async () => ({ contas, config, prova: new Map(), faltam: 0, limpo }) });
  const todos = () => DL.ler(arq).dados.lancamentos, vivos = () => todos().filter((l) => !l.apagado).map((l) => [l.mes, l.descricao, l.categoria, l.centavos, l.status]).sort((a, b) => (a.join() < b.join() ? -1 : 1)), tela = async (ano = '2026') => { const res = {}; await rota({ headers: {} }, res, new URL('http://x/g/financas-gastos?ano=' + ano), 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.corpo)); return res.corpo.rendimentos.map((x) => [x.mes, x.estado]); };
  const SET = [['2026-09', 'Cashback', 'outras-receitas', 500, 'confirmado'], ['2026-09', 'Imposto sobre a aplicação', 'impostos-e-taxas', 500, 'confirmado'], ['2026-09', 'Rendimento da aplicação', 'outras-receitas', 100000, 'confirmado']], OUT = ['2026-10', 'Perda da aplicação', 'outras-despesas-operacionais', 7000, 'confirmado'], NOV = ['2026-11', 'Cashback', 'outras-receitas', 50, 'confirmado'];
  assert.deepStrictEqual(await tela(), [['2026-09', 'espera'], ['2026-10', 'espera']]); assert.strictEqual((await rota.lancar()).criados, 5); assert.deepStrictEqual(vivos(), [...SET, OUT, NOV]); assert.ok(todos().every((l) => l.sem_comprovante === true && /extrato do Banco BTG/.test(l.obs)), 'não cobra boleto do que não tem');
  assert.deepStrictEqual([(await rota.lancar()).criados, vivos().length, await tela(), await tela('2025')], [0, 5, [['2026-09', 'lancado'], ['2026-10', 'lancado']], []], 'rodar de novo não dobra');
  /* o que o DRE soma: a receita e a despesa do mês */
  { const t = DL.doMes(arq, config, '2026-09').totais; assert.ok(JSON.stringify(t).includes('100500'), JSON.stringify(t)); }
  /* o extrato novo diz outro valor: o lançamento acompanha */
  contas = [TRES()]; contas[0].meses[0].patrimonio.rendimento = 100001; assert.strictEqual((await rota.lancar()).mudados, 1); assert.ok(vivos().some((x) => x[3] === 100001)); contas = [TRES()]; await rota.lancar();
  /* o que a pessoa mudou ou apagou não é refeito */
  const acha = (d, m) => todos().find((l) => l.descricao === d && l.mes === m), age = (p) => { const r = DL.agir(arq, config, p, 'chefe', T0 + 1000 * n++); assert.ok(r.ok, r.erro); };
  { const l = acha('Rendimento da aplicação', '2026-09'); age({ acao: 'mudar', id: l.id, rev: l.rev, dados: Object.assign({}, l, { centavos: 90000 }) }); const k = acha('Perda da aplicação', '2026-10'); age({ acao: 'apagar', id: k.id, rev: k.rev }); }
  await rota.lancar(); assert.deepStrictEqual([await tela(), vivos().map((x) => x[3]).sort((a, b) => a - b)], [[['2026-09', 'mexido'], ['2026-10', 'apagado']], [50, 500, 500, 90000]]);
  /* o extrato saiu (foi pra outra empresa): o que o sistema pôs sai; o que a pessoa mudou fica. Com extrato por ler, nada sai */
  contas = []; limpo = false; assert.strictEqual((await rota.lancar()).tirados, 0); limpo = true; assert.strictEqual((await rota.lancar()).tirados, 3); assert.deepStrictEqual(vivos().map((x) => x[3]), [90000]);
  /* voltou: o que o sistema tirou volta, sem dobrar */
  contas = [TRES()]; await rota.lancar(); assert.deepStrictEqual([vivos().length, todos().length], [4, 5]);

  /* ═══ sem lançar */
  const plano = (c, extra, ct = [TRES()]) => { const p = R.planejar({ contas: ct, config: c, lancamentos: extra || [] }); return [p.criar.length, naOrdem(p, ct)]; }, naOrdem = (p, ct = [TRES()]) => R.itens(ct).map((x) => p.estado.get(x.id));
  assert.deepStrictEqual(plano(Object.assign({}, base, { regimes: [{ regime: 'presumido', de: '2026-01' }] })), [0, Array(5).fill('presumido')], 'no Lucro Presumido, a receita sem o IRPJ e a CSLL dela seria lucro de mentira'); assert.deepStrictEqual(plano(Object.assign({}, base, { regimes: [] })), [0, Array(5).fill('sem-regime')]);
  { const c = JSON.parse(JSON.stringify(base)); c.categorias.find((x) => x.id === 'outras-receitas').ativa = false; assert.deepStrictEqual(plano(c), [2, ['sem-categoria', 'espera', 'sem-categoria', 'espera', 'sem-categoria']]); }
  /* o regime virou outro depois de lançado: o que o sistema pôs sai */
  { const c = Object.assign({}, base, { regimes: [{ regime: 'presumido', de: '2026-01' }] }); assert.strictEqual(R.planejar({ contas: [TRES()], config: c, lancamentos: todos() }).apagar.length, 3); }
  /* já lançado à mão: o mesmo valor, no mês ou no do lado, em receita. A despesa de mesmo valor não é ele, e um lançamento não serve pra dois */
  const mao = (o) => Object.assign({ id: 'L9', pedido: 'x1', categoria: 'outras-receitas', centavos: 100000, mes: '2026-09', apagado: null, status: 'confirmado', historico: [] }, o), so = (o, ct) => plano(base, o, ct)[1][0];
  assert.deepStrictEqual([so([mao()]), so([mao({ mes: '2026-10' })]), so([mao({ mes: '2026-11' })]), so([mao({ categoria: 'aluguel' })]), so([mao({ apagado: { por: 'chefe' } })]), so([mao({ centavos: 100001 })]), so([mao({ pedido: 'bco-1' })])], ['a-mao', 'a-mao', 'espera', 'espera', 'espera', 'espera', 'espera']);
  { const dois = [btg([mes('2026-09', { rendimento: 100000, imposto: 0 })]), btg([mes('2026-09', { rendimento: 100000, imposto: 0 })], '222')]; assert.deepStrictEqual(plano(base, [mao()], dois), [1, ['a-mao', 'espera']]); }
  assert.deepStrictEqual(plano(base, [mao({ categoria: 'impostos-e-taxas', centavos: 500 })])[1], ['espera', 'a-mao', 'espera', 'espera', 'espera'], 'o imposto lançado à mão, na categoria dele');
  /* e o que ele pôs não é confundido com um gasto do extrato, de mesmo valor e nome */
  { const x = { grupos: [{ chave: 'BANCO BTG', nome: 'Banco BTG', linhas: [{ id: 'bco-1', conta: 'btg', dia: '2026-09-04', valor: 500 }] }], regras: { 'BANCO BTG': { nome: 'Banco BTG', vai: 'dre', categoria: 'impostos-e-taxas', socio: null, mes: 0, ciente: [] } }, config: base }, l = (pedido) => mao({ pedido, categoria: 'impostos-e-taxas', centavos: 500, fornecedor: 'Banco BTG', descricao: 'x', status: 'confirmado' }); assert.deepStrictEqual([G.planejar(Object.assign({ lancamentos: [l('rend-1')] }, x)).estado.get('bco-1'), G.planejar(Object.assign({ lancamentos: [l('m1')] }, x)).estado.get('bco-1')], ['espera', 'a-mao']); }
  /* dois meses seguidos com o mesmo valor, e só o segundo lançado à mão: ele é o do mês DELE (Codex #2477) */
  { const ct = [btg([mes('2026-09', { rendimento: 100000, imposto: 0 }), mes('2026-10', { rendimento: 100000, imposto: 0 })])], p = R.planejar({ contas: ct, config: base, lancamentos: [mao({ mes: '2026-10' })] }); assert.deepStrictEqual([naOrdem(p, ct), p.criar.map((x) => x.d.mes)], [['espera', 'a-mao'], ['2026-09']]); }
  /* o previsto que o extrato prova vira confirmado; o do mês do lado não é ele; o que alguém desmarcou fica como a pessoa deixou */
  { const p = (o) => { const r = R.planejar({ contas: [TRES()], config: base, lancamentos: [mao(Object.assign({ status: 'previsto' }, o))] }); return [r.confirmar.length, naOrdem(r)[0]]; }; assert.deepStrictEqual([p({}), p({ mes: '2026-10' }), p({ historico: [{ por: 'chefe', acao: 'mudou', antes: { status: 'confirmado' } }] })], [[1, 'a-mao'], [0, 'espera'], [0, 'a-mao']]); }
  /* de verdade, na rota: o rendimento e o imposto previstos à mão são confirmados e assim ficam, rodada após rodada; sem o extrato, voltam a previstos */
  { const d3 = fs.mkdtempSync(path.join(os.tmpdir(), 'rende3-')), a3 = DL.arquivo(d3); let ct = [btg([mes('2026-09', { rendimento: 100000, imposto: -500 })])], t = 0; const r3 = require('../lib/checkout/rotas-dre-gastos').criar({ prefixo: '/g', json: () => {}, readBody: async () => null, CACHE_DIR: d3, trancado: () => null, agora: () => T0 + 1000 * t++, ver: async () => ({ contas: ct, config: base, prova: new Map(), faltam: 0, limpo: true }) });
    for (const [categoria, centavos] of [['outras-receitas', 100000], ['impostos-e-taxas', 500]]) { const r = DL.agir(a3, base, { acao: 'criar', pedido: 'lancado-a-mao-' + centavos, dados: { categoria, socio: null, fornecedor: 'BTG', descricao: 'à mão', centavos, mes: '2026-09', vencimento: null, status: 'previsto', obs: '' } }, 'chefe', T0); assert.ok(r.ok, r.erro); }
    const st = () => DL.ler(a3).dados.lancamentos.map((l) => l.status), f = await r3.lancar(); assert.deepStrictEqual([f.confirmados, f.criados, st()], [2, 0, ['confirmado', 'confirmado']]); const g2 = await r3.lancar(); assert.deepStrictEqual([g2.confirmados, g2.mudados, st()], [0, 0, ['confirmado', 'confirmado']], 'não fica indo e voltando');
    ct = []; await r3.lancar(); assert.deepStrictEqual(st(), ['previsto', 'previsto']); ct = [btg([mes('2026-09', { rendimento: 100000, imposto: -500 })])]; await r3.lancar(); assert.deepStrictEqual(st(), ['confirmado', 'confirmado']); fs.rmSync(d3, { recursive: true, force: true }); }
  /* o mês fechado não é mexido, e a tela diz */
  { const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'rende2-')), res = {}; const r2 = require('../lib/checkout/rotas-dre-gastos').criar({ prefixo: '/g', json: (q, st, j) => { q.corpo = j; }, readBody: async () => null, CACHE_DIR: d2, trancado: (m) => (m.includes('2026-09') ? { status: 409, erro: 'fechado' } : null), agora: () => T0, ver: async () => ({ contas: [TRES()], config: base, prova: new Map(), faltam: 0, limpo: true }) });
    const f = await r2.lancar(); assert.deepStrictEqual([f.criados, f.fechados], [2, 3]); await r2({ headers: {} }, res, new URL('http://x/g/financas-gastos?ano=2026'), 'GET'); assert.deepStrictEqual(res.corpo.rendimentos.map((x) => x.estado), ['fechado', 'lancado']); fs.rmSync(d2, { recursive: true, force: true }); }

  /* ═══ a tela: cada estado tem a frase dele, e a conta é a certa */
  const html = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/financas.html'), 'utf8'), i = html.indexOf('const NO_DRE = {'), f = html.indexOf('function pintarMovimento(){', i); assert.ok(i > 0 && f > i);
  const frase = (estado, numero = '111', ano = '2026') => new Function('GT', 'J', 'mesBR', 'rs', html.slice(i, f) + ' return rendeu(' + JSON.stringify(mes('2026-09', { rendimento: 1, imposto: 0 })) + ', { conta: "btg", numero: "111" });')({ ano, rendimentos: [{ conta: 'btg', numero, mes: '2026-09', estado }] }, { ano: '2026' }, () => 'set/2026', String);
  for (const e of ['lancado', 'espera', 'a-mao', 'mexido', 'apagado', 'fechado', 'presumido', 'sem-regime', 'sem-categoria']) assert.ok(/DRE/.test(frase(e)) && !/undefined/.test(frase(e)), e); assert.ok(!/DRE/.test(frase('lancado', '222')) && !/DRE/.test(frase('lancado', '111', '2025')));
  console.log = log; fs.rmSync(dir, { recursive: true, force: true }); console.log('✓ teste-financas-rendimentos: o que a aplicação rendeu entra no DRE uma vez, no mês certo, e só quando o lucro não fica de mentira');
})().catch((e) => { console.error(e); process.exit(1); });
