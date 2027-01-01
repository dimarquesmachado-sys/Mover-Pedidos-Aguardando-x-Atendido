'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 23/12/2026 — O DRE DO MÊS, DA RECEITA À MARGEM (lib/dre-mes, D4 de docs/NORTE-DRE.md), com o código de produção.
     A  a margem é a do dashboard, ao centavo, e a cascata fecha linha a linha; as despesas do ML são as que a tela soma;
     B  um dinheiro, uma linha: consumo de Ads, recarga no repasse e crédito do ML ficam fora da soma; débito novo da Shopee não some;
     C  a fonte que falta (caiu, sem o mês, pela metade, cortada) deixa a margem SEM número; o canal que a loja não usa não é falta;
     D  a rota: só admin, o mês de São Paulo, mês futuro; os caminhos pedidos; E  o pedido por dentro: chave só no cabeçalho, prazo, fora do ar. */
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const DM = require('../lib/dre-mes');
const { chamar } = require('../lib/http/chamar-por-dentro');
const c = (x) => JSON.parse(JSON.stringify(x));
const vendas = () => ({ status: 200, corpo: { ok: true, truncado: false, aliquotas_usadas: { '2026-11': { valor: 9.8, fonte: 'painel' }, '2026-12': { valor: 9.8, fonte: 'painel' } }, dias: { '2026-11-01': { pedidos: 1 }, '2026-11-30': { pedidos: 1 } }, canais: { ml: { pedidos: 5 }, shopee: { pedidos: 3 } }, totais: { faturamento: 1000.1, imposto: 100.03, custo: 300.07, frete: 50.11, comissao: 150, margem: 380.4, pedidos: 9, un_sem_custo: 0, pedidos_sem_imposto: 0,
  fora_da_conta: { faturamento: 20.2, imposto: 2.02, custo: 6.06, frete: 1.01, linhas: 1, pedidos: 1 }, financeiro: { linhas: 9, completo: true, pedidos_nao_reais: 0 } } } });
const ml = () => ({ status: 200, corpo: { ok: true, atualizado: 'x', periodo_primeiro: null, periodos_ok: { '2026-11-01': '2026-11-20T07:00:00Z', '2026-12-01': '2026-12-23T07:00:00Z' }, categorias: { comissao: 99, frete: 10, credito: -7.7, ads: 28.47, full: 5.88, devolucao: 2, assinatura: 99, imposto: 0.23 } } });
const shopee = () => ({ status: 200, corpo: { ok: true, atualizado: { carteira: 'x' }, carteira_cobre: { de: '2026-03-01', ate: '2026-12-22' }, ads: { gasto: 75.83 }, carteira: { sai_do_bolso: 61.5, ads_pago_no_repasse: 12, por_tipo: { A: 1 }, custo_por_tipo: { SPM_DEDUCT: 30, ADS_TOPUP: 10, ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED: 15, FBS_FEE: 4, TIPO_NOVO: 2.5 } } } });
const guia = (pagas, previstas) => ({ ok: true, pagas: pagas || [], previstas: previstas || 0 });
const monta = (x) => DM.montar(Object.assign({ mes: '2026-11', hoje: '2026-12-23', regime: { ok: true, regime: 'simples' }, guias: guia(), vendas: vendas(), ml: ml(), shopee: shopee() }, x));
const linha = (r, id) => { const l = r.linhas.find((y) => y.id === id); return l ? l.centavos : undefined; };

(async () => {
  /* ═══ A ═══ */
  const tela = require('./_tela-empresa').lerTela('lib/checkout/painel/dashboard.html').match(/const soma = ((?:\(c\.\w+\|\|0\)\+?)+);/)[1].match(/c\.(\w+)/g).map((x) => x.slice(2));
  assert.deepStrictEqual(DM.DO_ML.map((x) => x[0]).sort(), tela.sort(), 'as despesas do ML do DRE são as do dashboard');
  let r = monta();
  const noDashboard = Math.round((380.4 - (28.47 + 5.88 + 2 + 99 + 0.23) - 61.5) * 100);
  assert.strictEqual(r.margem_contribuicao, noDashboard, 'a margem é a do card Lucro Bruto');
  assert.strictEqual(r.margem_pedidos, 38040);
  assert.strictEqual(r.linhas.reduce((s, l) => s + l.sinal * l.centavos, 0), r.margem_contribuicao, 'a cascata fecha ao centavo');
  assert.deepStrictEqual([linha(r, 'receita_bruta'), linha(r, 'fora_da_conta'), linha(r, 'impostos'), linha(r, 'custo_mercadoria'), linha(r, 'fretes'), linha(r, 'tarifas')], [100010, 2020, 9801, 29401, 4910, 100010 - 2020 - 9801 - 29401 - 4910 - 38040]);
  assert.strictEqual(r.margem_pct, Math.round(noDashboard / 100010 * 10000) / 100);
  assert.ok(r.completa === false && r.avisos.some((a) => /1 pedido\(s\) ainda sem custo/.test(a)), 'venda fora da margem: diz, e não é completa');
  { const x = vendas(); x.corpo.totais.fora_da_conta = { faturamento: 0, imposto: 0, custo: 0, frete: 0, pedidos: 0 }; const y = monta({ vendas: x }); assert.ok(y.completa === true && linha(y, 'fora_da_conta') === undefined && y.avisos.length === 0, JSON.stringify(y.avisos));
    x.corpo.totais.financeiro.completo = false; assert.strictEqual(monta({ vendas: x }).completa, false); }

  /* ═══ B ═══ */
  assert.deepStrictEqual(['shopee_ads', 'shopee_devolucao', 'shopee_full', 'shopee_outros'].map((k) => linha(r, k)), [4000, 1500, 400, 250], 'a soma é o que saiu da carteira, com o tipo novo em outros');
  assert.deepStrictEqual(r.informativo.map((x) => [x.id, x.centavos]), [['ml_credito', 770], ['shopee_ads_consumo', 7583], ['shopee_ads_repasse', 1200]]);
  /* 28/12 (Codex A108): até onde se sabe do Ads do repasse; e o mês sem dado não aparece */
  { const nome = (o) => { const x = shopee(); Object.assign(x.corpo.carteira, o); const i = monta({ shopee: x }).informativo.find((y) => y.id === 'shopee_ads_repasse'); return i ? i.nome.replace('Ads da Shopee: recarga tirada do repasse', '') : null; }, P = 'ads_pago_no_repasse_parcial', D = 'ads_pago_no_repasse_desde', A = 'ads_pago_no_repasse_ate';
    assert.deepStrictEqual([nome({ [P]: false, [D]: '2026-10-01', [A]: '2026-12-23' }), nome({ [P]: true, [D]: '2026-11-14', [A]: '2026-12-23' }), nome({ [P]: true, [D]: '2026-10-01', [A]: '2026-11-20' }), nome({ [P]: true, [D]: null, [A]: null }), nome({ ads_pago_no_repasse: null, [P]: true }), nome({ [P]: true, [D]: '2026-10-01', [A]: '2026-12-23', ads_pago_no_repasse_sem_leitura: 3 })], ['', ' (só desde 14/11/2026)', ' (só até 20/11/2026)', ' (parcial)', null, ' (faltam 3 pedido(s))']); }
  { const x = ml(); x.corpo.categorias.outros = 9; assert.ok(monta({ ml: x }).avisos.some((a) => /não reconhece.*NÃO está na margem/.test(a))); }

  /* ═══ C ═══ */
  const semNumero = (x, re) => { const y = monta(x); assert.strictEqual(y.margem_contribuicao, null); assert.strictEqual(y.margem_pct, null); assert.strictEqual(y.completa, false); assert.ok(re.test(y.avisos[0]), y.avisos[0]); return y; };
  r = semNumero({ ml: { status: 500, corpo: { erro: 'disco' } } }, /fatura do Mercado Livre \(disco\)/); assert.ok(linha(r, 'ml_ads') === null && r.margem_pedidos === 38040, 'a linha fica sem número, não zero; a margem dos pedidos continua');
  semNumero({ ml: { status: 0, corpo: null } }, /sem resposta/); semNumero({ ml: undefined }, /sem resposta/);
  { const x = ml(); x.corpo.categorias = {}; x.corpo.periodos_ok = {}; semNumero({ ml: x }, /não está inteira/); }
  { const x = vendas(); x.corpo.truncado = true; semNumero({ vendas: x }, /cortada/); const y = vendas(); y.corpo.totais.margem = null; semNumero({ vendas: y }, /incompletos/); const z = vendas(); delete z.corpo.totais.fora_da_conta; semNumero({ vendas: z }, /incompletos/); }
  { const x = shopee(); x.corpo.carteira = { sai_do_bolso: 0, por_tipo: {}, custo_por_tipo: {} }; const q = monta({ shopee: x }); assert.ok(q.margem_contribuicao === 38040 - 13558 && q.fontes.shopee.estado === 'ok', 'a coleta leu o mês inteiro e não houve débito: é zero de verdade'); x.corpo.carteira_cobre = null; semNumero({ shopee: x }, /coleta inteira/); const y = shopee(); y.corpo.carteira_cobre.de = '2026-11-20'; semNumero({ shopee: y }, /a partir de 2026-11-20/); const z = shopee(); delete z.corpo.carteira.custo_por_tipo; semNumero({ shopee: z }, /incompleta/); }
  /* Codex #1581: a coleta que parou no meio do mês, a que nunca deu certo, e o dia sem movimento (que não é dia sem coleta) */
  { const p = (per, mais) => { const x = ml(); x.corpo.periodos_ok = per; return Object.assign(x, mais ? { corpo: Object.assign(x.corpo, mais) } : {}); }, bom = '2026-12-23T07:00:00Z', cedo = '2026-11-25T07:00:00Z';
    semNumero({ ml: p({ '2026-12-01': bom }) }, /não está inteira/); semNumero({ ml: p({ '2026-11-01': bom }) }, /não está inteira/);   /* só um dos dois períodos do mês; a rodada boa de OUTROS períodos não prova */
    semNumero({ ml: p({ '2026-11-01': bom, '2026-12-01': cedo }) }, /não está inteira/);   /* lido antes de o mês acabar */
    semNumero({ ml: p({ '2026-08-01': bom, '2026-09-01': bom }) }, /não está inteira/);
    assert.ok(monta({ ml: p({ '2026-12-01': bom }, { periodo_primeiro: '2026-12-01' }) }).margem_contribuicao !== null, 'a conta só tem fatura a partir de dezembro: não há período de novembro a ler');
    const z0 = p({ '2026-11-01': bom, '2026-12-01': bom }, { categorias: {} }); assert.strictEqual(monta({ ml: z0 }).margem_contribuicao, 38040 - 6150, 'fatura lida inteira e vazia é zero de verdade');
    const s = shopee(); s.corpo.carteira_cobre = null; semNumero({ shopee: s }, /coleta inteira/); const z = shopee(); z.corpo.carteira_cobre.ate = '2026-11-15'; semNumero({ shopee: z }, /inteira até 2026-11-15/);
    const s5 = shopee(); s5.corpo.carteira_cobre.de = '2026-11-02'; semNumero({ shopee: s5 }, /a partir de 2026-11-02/);   /* mesmo sem venda no dia 1º: pode ter recarga ou estorno de venda antiga */
    semNumero({ ml: p({ '2026-11-01': '2026-11-05T07:00:00Z', '2026-12-01': bom }) }, /não está inteira/);   /* o período de novembro lido antes de fechar no dia 12 */
    assert.ok(monta({ ml: p({ '2026-11-01': '2026-11-13T07:00:00Z', '2026-12-01': '2026-12-01T07:00:00Z' }) }).margem_contribuicao !== null, 'os dois lidos logo depois de responder pelo pedaço deles');
    assert.ok(monta({ mes: '2026-12', ml: p({ '2026-12-01': '2026-12-05T07:00:00Z', '2027-01-01': bom }) }).avisos.some((t) => /lida só até 2026-12-04/.test(t)), 'no mês em andamento, o buraco do meio é dito');
    const q = shopee(); q.corpo.carteira_cobre.ate = '2026-12-18'; assert.ok(monta({ mes: '2026-12', shopee: q }).avisos.some((t) => /inteira só até 2026-12-18/.test(t)), 'no mês em andamento, avisa'); }
  /* sem venda no canal não é sem cobrança: a falta de coleta continua falta. Só o contrato sem Shopee tira a linha */
  { const v = vendas(); v.corpo.canais = { magalu: { pedidos: 5 } }; const s = shopee(); s.corpo.carteira = { sai_do_bolso: 0, por_tipo: {}, custo_por_tipo: {} }; s.corpo.carteira_cobre = null; semNumero({ vendas: v, shopee: s }, /coleta inteira/);
    const m0 = ml(); m0.corpo.categorias = {}; m0.corpo.periodos_ok = {}; semNumero({ vendas: v, ml: m0 }, /não está inteira/);
    const y = monta({ semShopee: true, shopee: { status: 404, corpo: null } }); assert.ok(y.fontes.shopee.estado === 'nao_se_aplica' && y.margem_contribuicao === 38040 - 13558 && !y.linhas.some((l) => l.grupo === 'shopee'));
    const reg = require('../lib/empresas/registro').carregar({ servico: 'mover-pedidos' }); for (const e of ['amb', 'girassol']) assert.strictEqual(reg.temCapacidade(e, 'shopee'), true, e + ' tem Shopee no contrato'); }
  assert.ok(monta({ mes: '2026-12' }).em_andamento && monta({ mes: '2026-12' }).completa === false);

  /* Codex #1581: sem o regime do mês, sem a alíquota, ou no Presumido (D5): nem imposto nem margem — e a receita, o custo e o frete continuam */
  for (const [x, re] of [[{ regime: { ok: false, configure: true, erro: 'configure o regime tributário de 11/2026' } }, /imposto \(configure o regime/], [{ regime: undefined }, /configure/], [{ regime: { ok: true, regime: 'presumido' } }, /Presumido/]]) {
    const y = semNumero(x, re); assert.ok(linha(y, 'impostos') === null && y.margem_pedidos === null && linha(y, 'custo_mercadoria') === 29401 && linha(y, 'tarifas') === 15838); }
  { const x = vendas(); x.corpo.aliquotas_usadas['2026-11'] = { valor: null, fonte: 'padrao' }; assert.strictEqual(semNumero({ vendas: x }, /alíquota do Simples/).fontes.imposto.estado, 'configure'); }
  /* ═══ D5: a guia do Simples paga entra NO LUGAR do estimado ═══ */
  { const e = monta(), p = { id: 'L1', centavos: 12000, anexos: 1 }, y = monta({ guias: guia([p]) });
    assert.deepStrictEqual([e.imposto.estado, e.imposto.estimado, e.imposto.apurado, e.margem_dashboard], ['estimado', 9801, null, noDashboard]);
    assert.deepStrictEqual(y.imposto, { estado: 'apurado', estimado: 9801, apurado: 12000, diferenca: 2199, aliquota: 9.8, efetiva_pct: 12, guias: 1, guias_sem_anexo: 0 });
    assert.deepStrictEqual([linha(y, 'impostos'), y.margem_pedidos, y.margem_contribuicao, y.margem_dashboard, linha(y, 'tarifas')], [12000, 38040 - 2199, noDashboard - 2199, noDashboard, linha(e, 'tarifas')], 'troca, não soma; a diferença não vaza pra tarifa');
    assert.strictEqual(y.linhas.reduce((s, l) => s + l.sinal * l.centavos, 0), y.margem_contribuicao, 'a cascata continua fechando');
    assert.ok(y.avisos.some((t) => /cobra o mês inteiro/.test(t)) && !y.avisos.some((t) => /sem anexo|elas somam/.test(t)));
    const m = monta({ guias: guia([{ id: 'L1', centavos: 5000, anexos: 0 }, p]) }); assert.ok(linha(m, 'impostos') === 17000 && m.avisos.some((t) => /2 guias.*elas somam/.test(t)) && m.avisos.some((t) => /1 guia\(s\) do imposto sem anexo/.test(t)));
    const b = monta({ guias: guia([{ id: 'L1', centavos: 5000, anexos: 1 }]) }); assert.strictEqual(b.margem_contribuicao, noDashboard + 4801, 'guia menor que o estimado: a margem sobe');
    const v = monta({ guias: guia([], 1) }); assert.ok(v.imposto.estado === 'estimado' && v.margem_contribuicao === noDashboard && v.avisos.some((t) => /prevista/.test(t)));
    semNumero({ guias: { ok: false, erro: 'estragado' } }, /imposto \(estragado\)/); semNumero({ guias: undefined }, /não li as guias/);
    const q = semNumero({ regime: { ok: true, regime: 'presumido' }, guias: guia([p]) }, /Presumido/); assert.ok(q.imposto === null && q.margem_dashboard === null && linha(q, 'impostos') === null && q.avisos.some((t) => /DAS.*não entrou/.test(t))); }
  /* a coleta da carteira: `ok_desde`/`ok_em` só na rodada boa; emenda sem buraco */
  { const { coletarCarteira } = require('../lib/shopee-devolucoes'); let arq = {}; const ctx = { ARQ_CAR: () => 'c', readJson: () => c(arq), writeJson: (f, d) => { arq = c(d); } }, dia = 86400000, agora = Date.now();
    const boa = async () => ({ dados: { resposta: { response: { transaction_list: [] } } } }), ruim = async () => null, faz = (n) => Math.round((agora - Date.parse(arq.ok_desde)) / dia);
    arq = { transacoes: { a: { quando: (agora - 90 * dia) / 1000 } }, ok_em: new Date(agora - dia).toISOString() }; await coletarCarteira(ctx, 10, boa); assert.strictEqual(faz(), 10, 'o arquivo de antes da marca não prova cobertura: a transação velha pode ser de rodada que falhou');
    arq.ok_desde = new Date(agora - 90 * dia).toISOString(); await coletarCarteira(ctx, 10, boa); assert.strictEqual(faz(), 90, 'com a marca, emenda');
    { const real = Date.now; let h = Date.parse('2026-12-01T02:59:30Z'); Date.now = () => h; try { await coletarCarteira(ctx, 10, async () => { h += 60000; return boa(); }); } finally { Date.now = real; } assert.strictEqual(arq.ok_ate, '2026-12-01T02:59:30.000Z', 'atravessou a meia-noite: vale até onde perguntou (Codex #1581)'); delete arq.ok_ate; arq.ok_em = new Date(agora - dia).toISOString(); }
    const guardado = arq.ok_em; await coletarCarteira(ctx, 1, ruim); assert.strictEqual(arq.ok_em, guardado, 'a que falhou não anda a marca');
    arq.ok_em = arq.ok_ate = new Date(agora - 40 * dia).toISOString(); await coletarCarteira(ctx, 10, boa); assert.strictEqual(faz(), 10, 'ficou um mês sem coletar: a cobertura recomeça'); }

  /* ═══ D ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dremes-')), pedidos = [];
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, readBody: async () => ({}), validarSessao: (k) => k, lerChaveAdmin: () => null, marca: { LOGO: '/l', PREFIXO: '/g', NOME: 'X' }, souAdmin: (n) => n === 'chefe', CACHE_DIR: dir, ligado: true,
    agora: () => Date.parse('2027-01-01T01:00:00Z'), chamar: async (m, u) => { pedidos.push(m + ' ' + u); return u.includes('historico') ? vendas() : u.includes('ml-billing') ? ml() : u.includes('tiktok') ? { status: 200, corpo: { ok: true, custo_total: 12.34 } } : shopee(); } });
  const pede = async (q, quem) => { const res = {}; await rota({ headers: { cookie: quem } }, res, new URL('http://x/g/dre-mes-ler' + q), 'GET'); return res; };
  assert.strictEqual((await pede('?mes=2026-11', 'zé')).st, 404); assert.strictEqual(pedidos.length, 0, 'quem não é admin nem dispara a leitura');
  { const y = await pede('?mes=2026-11', 'chefe'); assert.ok(y.st === 200 && y.corpo.margem_contribuicao === null && /configure o regime/.test(y.corpo.avisos[0]), 'empresa sem a 1ª configuração: diz configure'); pedidos.length = 0; }
  { const DC = require('../lib/dre-config'), arqC = DC.arquivo(dir), k = DC.ler(arqC); k.config.regimes = [{ regime: 'simples', de: '2026-01' }]; assert.ok(DC.salvar(arqC, { revisao: 0, config: k.config }, 'chefe').ok); }
  let x = await pede('', 'chefe'); assert.deepStrictEqual([x.st, x.corpo.mes, x.corpo.em_andamento, x.corpo.margem_contribuicao, x.corpo.margem_dashboard], [200, '2026-12', true, noDashboard, noDashboard - 1234], 'ainda é dezembro em São Paulo; e o dashboard também desconta o que as devoluções do TikTok custaram');
  { const DL = require('../lib/dre-lancamentos'), DC = require('../lib/dre-config'), r2 = DL.agir(DL.arquivo(dir), DC.ler(DC.arquivo(dir)).config, { acao: 'criar', pedido: 'guia-da-rota', dados: { categoria: 'simples-nacional-das', descricao: 'DAS', centavos: 12000, mes: '2026-11', vencimento: '2026-12-20', status: 'confirmado' } }, 'chefe', Date.parse('2027-01-01T01:00:00Z')); assert.ok(r2.ok, r2.erro);
    const y = await pede('?mes=2026-11', 'chefe'); assert.deepStrictEqual([y.corpo.imposto.apurado, y.corpo.margem_contribuicao], [12000, noDashboard - 2199], 'a rota leva a guia lançada'); pedidos.splice(4); }
  assert.deepStrictEqual(pedidos, ['GET /g/historico-longo?de=2026-12-01&ate=2026-12-31&so_leitura=1&devolvidas=dentro', 'GET /g/ml-billing-resumo?de=2026-12-01&ate=2026-12-31', 'GET /g/shopee/resumo?de=2026-12-01&ate=2026-12-31&devolvidas=dentro', 'GET /g/tiktok-custo-devolucoes?de=2026-12-01&ate=2026-12-31']);
  for (const m of ['2027-01', '2026-13', 'x', '']) { x = await pede('?mes=' + m, 'chefe'); assert.strictEqual(x.st, 400, m); }
  assert.strictEqual(pedidos.length, 4);
  fs.rmSync(dir, { recursive: true, force: true });

  /* ═══ E ═══ */
  const vistos = [], s = http.createServer((req, res) => { vistos.push([req.url, req.headers['x-admin-key']]); if (req.url === '/pinga') { res.writeHead(200); const i = setInterval(() => res.write(' '), 20); res.on('close', () => clearInterval(i)); return; } res.end('{"ok":true}'); });
  await new Promise((k) => s.listen(0, '127.0.0.1', k));
  const antes = [process.env.PORT, process.env.ADMIN_KEY]; process.env.PORT = String(s.address().port); process.env.ADMIN_KEY = 'segredo-x';
  assert.deepStrictEqual(await chamar('GET', '/a?b=1', null, 2000), { status: 200, corpo: { ok: true } }); assert.deepStrictEqual(vistos[0], ['/a?b=1', 'segredo-x'], 'a chave só no cabeçalho');
  const lento = await Promise.race([chamar('GET', '/pinga', null, 200), new Promise((k) => setTimeout(() => k('preso'), 1500))]); assert.strictEqual(lento.status, 0, 'quem pinga pra sempre também cai no prazo');
  delete process.env.ADMIN_KEY; assert.strictEqual((await chamar('GET', '/a')).status, 0);
  process.env.ADMIN_KEY = 'segredo-x'; s.closeAllConnections(); await new Promise((k) => s.close(k)); assert.strictEqual((await chamar('GET', '/a', null, 1000)).status, 0, 'fora do ar não rejeita');
  for (const [i, k] of ['PORT', 'ADMIN_KEY'].entries()) if (antes[i] === undefined) delete process.env[k]; else process.env[k] = antes[i];
  console.log('ok — o DRE do mês: a margem é a do dashboard, a cascata fecha ao centavo, um dinheiro numa linha só, e a fonte que falta deixa a margem sem número');
})().catch((e) => { console.error(e); process.exit(1); });
