'use strict';
/* 01/01/2027 — O IMPOSTO DE UMA VENDA QUE AINDA NÃO ACONTECEU (lib/checkout/imposto-medio). O dono: "o dashboard da girassol não é um a alíquota única agora, é lucro presumido. veja o DRE".
   As calculadoras de preço, a margem por anúncio, as promoções e o atacado não sabem o estado do cliente: usam a média dos estados pra onde a loja vende; no Flex, o de SP.
     A. a alíquota de agora: Simples como sempre; no Presumido, a média com o peso de cada estado — conferida com a conta do DRE;
     B. a medida: 90 dias do histórico, sem as vendas Flex; o que não se lê não apaga a medida boa;
     C. as contas do Flex (ML, Shopee, Magalu, e o atacado) usam o de SP, e as outras a média;
     D. a rota da Esteira, a aba Margem e o conector dizem de onde saiu. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-medio-')); process.env.ROTINAS_DEPLOY_FILE = path.join(TMP, 'rotinas.json');
let _fim = false; process.on('exit', (c) => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const M = require('../lib/checkout/imposto-medio'), I = require('../lib/checkout/imposto-da-venda'), DC = require('../lib/dre-config'), DT = require('../lib/dre-tributos'), DU = require('../lib/dre-uf');
const LIVRO = require('../lib/checkout/flex-repasse-livro'), MG = require('../lib/agente-preco-margem'), lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const AGORA = Date.parse('2027-01-15T15:00:00Z'), r3 = (v) => Math.round(v * 1000) / 1000;
let n = 0; const pasta = () => { const d = path.join(TMP, 'c' + (n++)); fs.mkdirSync(d); return d; };
const regimes = (d, l) => { const c = DC.ler(DC.arquivo(d)), cfg = JSON.parse(JSON.stringify(c.config)); cfg.regimes = l; const r = DC.salvar(DC.arquivo(d), { revisao: c.revisao, config: cfg }, 'teste'); assert.ok(r.ok, r.erro); };
const girassol = () => { const d = pasta(); regimes(d, [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }]); fs.writeFileSync(path.join(d, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 15 } })); return d; };
const medir = (d, estados, x) => fs.writeFileSync(M.arquivo(d), JSON.stringify(Object.assign({ em: '2027-01-15T06:00:00Z', de: '2026-10-17', ate: '2027-01-14', pedidos: 400, estados }, x)));

(async () => {
  /* ═══ A. a alíquota de agora ═══ */
  { const s = pasta(); fs.writeFileSync(path.join(s, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 15, '2026-11': 14 } }));
    assert.deepStrictEqual([M.deAgora(s, Date.parse('2026-12-10T12:00:00Z')), M.deAgora(s, AGORA)], [{ valor: 15, fonte: 'painel', mes: '2026-12' }, { valor: 15, fonte: 'painel', mes: '2026-12' }], 'no Simples, a do mês; sem ela, a do último lançado');
    assert.deepStrictEqual([M.deAgora(s, Date.parse('2028-01-10T12:00:00Z')), M.emPalavras(M.deAgora(s, AGORA)), M.emPalavras(null)], [{ valor: null, fonte: 'padrao', mes: null }, null, null]); }
  const d = girassol(), imp = (uf) => I.criar(d).da('2027-01-15', uf).pct;
  /* antes da primeira medida: o de SP, e dito */
  { const a = M.deAgora(d, AGORA); assert.deepStrictEqual([a.valor, a.fonte, a.mes, a.no_flex, a.base], [20.993, 'presumido', '2027-01', 20.993, null]); assert.match(M.emPalavras(a), /ainda sem a média dos estados.*o imposto de SP, 21%$/); }
  /* até 31/12 a empresa é do Simples, mesmo com a medida guardada */
  medir(d, { SP: 500000, RJ: 300000, MA: 200000 }); assert.deepStrictEqual(M.deAgora(d, Date.parse('2027-01-01T02:59:00Z')), { valor: 15, fonte: 'painel', mes: '2026-12' }, '23h59 de 31/12 em Brasília');
  { const a = M.deAgora(d, AGORA), conta = imp('SP') * 0.5 + imp('RJ') * 0.3 + imp('MA') * 0.2;
    assert.deepStrictEqual(a, { valor: r3(conta), fonte: 'presumido', mes: '2027-01', no_flex: 20.993, menor: { uf: 'SP', pct: 20.993 }, maior: { uf: 'MA', pct: r3(imp('MA')) }, base: { de: '2026-10-17', ate: '2027-01-14', pedidos: 400 } });
    assert.ok(a.valor > a.menor.pct && a.valor < a.maior.pct); assert.strictEqual(M.emPalavras(a), 'Lucro Presumido: o imposto é a média dos estados pra onde a loja vendeu em 90 dias, 23,1% (de 21% em SP a 25,8% em MA); no Flex, o de SP, 21%');
    /* em março o imposto muda (CBS e IBS no lugar de PIS e Cofins), com a mesma medida */
    assert.notStrictEqual(M.deAgora(d, Date.parse('2027-03-20T12:00:00Z')).valor, a.valor); }
  medir(d, { SP: 100 }); assert.ok(!/\(de /.test(M.emPalavras(M.deAgora(d, AGORA))), 'um estado só: sem "de … a …"');
  /* a medida que não presta não vira número */
  for (const [estados, x] of [[{ RJ: 100 }, { pedidos: 29 }], [{ RJ: 0 }], [{ RJ: -5, SP: 10 }], [{}], [null]]) { medir(d, estados, x); assert.strictEqual(M.deAgora(d, AGORA).base, null, JSON.stringify([estados, x])); }
  fs.writeFileSync(M.arquivo(d), '{'); assert.strictEqual(M.deAgora(d, AGORA).base, null);
  /* a configuração que não dá a conta: sem número, com o motivo — nunca a alíquota do Simples */
  { const q = girassol(); medir(q, { SP: 50, AC: 50 }); const g = DU.gravar(DU.arquivo(q), { revisao: 0, uf: 'AC', de: '2027-01-01', interna: 2, fcp: 0, motivo: 'teste' }, 'x'); assert.ok(g.ok, g.erro);
    const a = M.deAgora(q, AGORA); assert.ok(a.valor === null && a.fonte === 'presumido' && /AC/.test(a.motivo) && /^Sem a conta do imposto do Lucro Presumido: /.test(M.emPalavras(a)), JSON.stringify(a));
    fs.writeFileSync(DT.arquivo(q), '{'); const b = M.deAgora(q, AGORA); assert.ok(b.valor === null && /estragado/.test(b.motivo)); }

  /* ═══ B. a medida ═══ */
  const L = (i, uf, v, o) => Object.assign({ numero_pedido: String(i), numero_loja: 'L' + i, canal: 'shopee', uf, valor_nota: v }, o);
  const peca = (dir, linhas, o) => { const pediu = []; return { pediu, p: M.criar(Object.assign({ empresa: 'girassol', CACHE_DIR: dir, agora: () => AGORA, supaReq: async (e, met, q) => { pediu.push([e, met, q]); const off = +/offset=(\d+)/.exec(q)[1]; return { ok: true, status: 200, body: JSON.stringify(linhas.slice(off, off + 1000)) }; } }, o)) }; };
  { const g = girassol(); LIVRO.anotar(g, [{ venda: '2000000000000900', dia: '2026-12-20', estado: 'final' }, { venda: '2000000000000901', dia: '2027-01-10', estado: 'final', loja: '2000000000000777' }]);
    const linhas = []; for (let i = 0; i < 1005; i++) linhas.push(L(i, i % 2 ? 'RJ' : 'SP', 10));
    linhas.push(L('a', 'sp ', 30), L('a', 'SP', 20), L('b', null, 99), L('c', 'XX', 99), L('d', 'MG', 0), L('e', 'MG', null), L('f', 'MG', -4), L('flex1', 'SP', 5000, { canal: 'ml', numero_loja: '2000000000000900 ' }), L('flex2', 'SP', 5000, { canal: 'ml', numero_loja: '2000000000000777' }), L('ml3', 'BA', 70, { canal: 'ml', numero_loja: '2000000000000555' }));
    const { p, pediu } = peca(g, linhas); assert.deepStrictEqual([p.precisa(), p.jaRodou()], [true, false]); const t = await p.rodar(), j = lerJson(M.arquivo(g));
    assert.deepStrictEqual([j.de, j.ate, j.pedidos, j.estados], ['2026-10-17', '2027-01-14', 1007, { SP: 503 * 1000 + 5000, RJ: 502 * 1000, BA: 7000 }], '90 dias até ontem; o Flex do Mercado Livre, a venda sem estado e a sem valor ficam fora');
    assert.strictEqual(pediu.length, 2); assert.ok(pediu.every(([e, met, q]) => e === 'girassol' && met === 'GET' && /^vendas_historico\?empresa=eq\.girassol&data_venda=gte\.2026-10-17&data_venda=lte\.2027-01-14&select=numero_pedido,numero_loja,canal,uf,valor_nota&order=id\.asc&limit=1000&offset=\d+$/.test(q)), pediu[0][2]);
    assert.match(t, /^1007 pedido\(s\) de 3 estado\(s\) · a média do imposto é 2\d,\d+% · 2 do Flex fora da média · 2 sem o estado$/); assert.strictEqual(p.jaRodou(), true);
    /* o histórico que não responde, ou quase vazio, não apaga a medida boa */
    await assert.rejects(peca(g, [], { supaReq: async () => ({ ok: false, status: 500 }) }).p.rodar(), /não li o histórico \(500\)/); assert.match(await peca(g, linhas.slice(0, 29)).p.rodar(), /^PARCIAL: só 29 pedido\(s\)/); assert.deepStrictEqual(lerJson(M.arquivo(g)), j);
    /* as outras empresas não medem nada; a que entra no Presumido no mês que vem, sim */
    { const s = pasta(), q = peca(s, linhas); assert.deepStrictEqual([q.p.precisa(), q.p.jaRodou(), /^PULADO/.test(await q.p.rodar()), q.pediu.length, fs.existsSync(M.arquivo(s))], [false, true, true, 0, false]); }
    { const s = girassol(), q = peca(s, linhas, { agora: () => Date.parse('2026-12-10T12:00:00Z') }), z = peca(s, linhas, { agora: () => Date.parse('2026-11-10T12:00:00Z') }); assert.deepStrictEqual([q.p.precisa(), z.p.precisa()], [true, false]); assert.match(await q.p.rodar(), /^1009 pedido\(s\) de 3 estado\(s\) · 2 sem o estado$/); }
    /* depois do deploy, e de madrugada */
    M._limpar(); const dois = girassol(); M.registrar(peca(dois, linhas).p); M.registrar(peca(pasta(), linhas, { empresa: 'good' }).p); const _log = console.log; console.log = () => {}; const f = await M.depoisDoDeploy(), f2 = await M.depoisDoDeploy(); console.log = _log; M._limpar(); assert.deepStrictEqual([Object.keys(f), Object.keys(f2)], [['girassol'], []]);
    const NT = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/noturna-empresa.js'), 'utf8'), onde = (x) => { const i = NT.indexOf(x); assert.ok(i > 0, x); return i; };
    assert.ok(onde("if (ctx && ctx.impostoMedio && ctx.impostoMedio.precisa()) {\n      await etapa('vendas por estado (imposto médio)', () => ctx.impostoMedio.rodar());") > onde("await etapa('backfill dos últimos 3 dias'")); onde("impostoMedio: P.CACHE_DIR ? ((M) => M.registrar(M.criar({ empresa, CACHE_DIR: P.CACHE_DIR,");
    assert.match(fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8'), /require\('\.\/lib\/checkout\/imposto-medio'\)\.depoisDoDeploy\(\)/); }

  /* ═══ C. as contas: o Flex com o de SP, o resto com a média ═══ */
  medir(d, { SP: 500000, RJ: 300000, MA: 200000 }); const al = M.deAgora(d, AGORA), simples = { valor: 15, fonte: 'painel' }, FX = require('../lib/margem-no-flex'), MLM = require('../lib/ml-margem-no-preco'), AT = require('../lib/ml-margem-atacado');
  const noImp = (v, p) => Math.round(p * v) / 100, resp = { sale_fee_amount: 11.5, sale_fee_details: { percentage_fee: 11.5, fixed_fee: 0 }, listing_type_id: 'gold_special' };
  { const parcelas = { tarifa: { valor: 12, preco_ref: 100, fonte: 'x' }, frete: { valor: 5, preco_ref: 100, fonte: 'x' }, folga_imposto_pp: 0 }, u = MG.margemUnitaria(Object.assign({ preco: 100, custo: 30, aliquota: al }, parcelas));
    assert.deepStrictEqual([u.ok, u.componentes.imposto, u.componentes.fonte_aliquota], [true, noImp(al.valor, 100), 'presumido']); assert.ok(MG.margemUnitaria(Object.assign({ preco: 100, custo: 30, aliquota: { valor: null, fonte: 'presumido' } }, parcelas)).falta.includes('aliquota_do_mes')); }
  assert.deepStrictEqual([MG.doFlex(simples), MG.doFlex(null), MG.doFlex(al).valor, al.valor === 20.993], [simples, null, 20.993, false]);
  const e = { preco: 100, custo: 30, motoboy: 12, tipo: 'gold_special', resposta: resp, pesoG: 800, frete_gratis: true };
  assert.deepStrictEqual([FX.naShopee(Object.assign({ aliquota: al }, e), 20).imposto, FX.naShopee(Object.assign({ aliquota: simples }, e), 20).imposto], [[20.99], [15]]);
  assert.deepStrictEqual([FX.noMagalu(Object.assign({ aliquota: al }, e), 20).imposto, FX.noMagalu(Object.assign({ aliquota: simples }, e), 20).imposto], [[20.99], [15]]);
  { const a = MLM.margemNoFlex(Object.assign({ aliquota: al }, e)), b = MLM.margemNoFlex(Object.assign({ aliquota: simples }, e)); assert.ok(a.ok && b.ok, JSON.stringify([a, b])); assert.deepStrictEqual([a.imposto, b.imposto], [[20.99], [15]]);
    /* abaixo de R$ 79 o frete que o comprador paga entra na nota, e o imposto dele também é o de SP */
    const c = MLM.margemNoFlex(Object.assign({ aliquota: al }, e, { preco: 50, frete_gratis: false, resposta: { sale_fee_amount: 5.75, sale_fee_details: { percentage_fee: 11.5, fixed_fee: 0 }, listing_type_id: 'gold_special' } })); assert.ok(c.ok, JSON.stringify(c));
    assert.deepStrictEqual(c.imposto, c.repasse.map((r) => Math.round(Math.round(50 * 20.993) + Math.round(r * 20.993)) / 100)); }
  { const x = { quantidade: 2, preco: 100, custo: 30, tipo: 'gold_special', resposta: resp, pesoG: [800, 800], motoboy: 12, frete_gratis: true }, a = AT.margemNoAtacadoFlex(Object.assign({ aliquota: al }, x)), b = AT.margemNoAtacadoFlex(Object.assign({ aliquota: simples }, x)); assert.ok(a.ok && b.ok, JSON.stringify([a.falta, b.falta])); assert.deepStrictEqual([a.componentes.imposto, b.componentes.imposto], [41.99, 30]); assert.strictEqual(AT.margemNoAtacadoFlex().ok, false); }

  /* ═══ D. quem mostra ═══ */
  { const ANUNCIOS = require('../lib/ml-anuncios-margem'); assert.strictEqual(ANUNCIOS.aliquotaDeAgora, M.deAgora, 'a aba Margem, as promoções e o atacado usam a mesma');
    const ROTA = require('../lib/checkout/rotas-margem-produto').criar({ EMPRESA: 'girassol', PREFIXO: '/x', json: (res, st, corpo) => { res.corpo = corpo; }, lerChaveAdmin: () => 'k', validarSessao: () => null, agora: () => AGORA,
      deps: () => ({ CACHE_DIR: d, garantirTokenML: async () => 't', custoVigenteEm: () => 30, ehAdmin: () => true, fetch: async () => ({ ok: false, status: 500, json: async () => null }), readJson: lerJson, comCustosManuais: (m) => m }) });
    process.env.ADMIN_KEY = 'k'; const res = {}, u = new URL('http://x/x/margem-do-produto?sku=A&shopee=100'); await ROTA({ headers: { 'x-admin-key': 'k' } }, res, u.pathname, 'GET', u);
    assert.deepStrictEqual(res.corpo.aliquota, { valor: al.valor, fonte: 'presumido', mes: '2027-01', aviso: M.emPalavras(al), no_flex: 20.993 }); assert.deepStrictEqual([res.corpo.canais.shopee.componentes.imposto, res.corpo.canais.shopee.flex.imposto], [noImp(al.valor, 100), [20.99]], JSON.stringify(res.corpo.canais.shopee)); }
  { const ANUNCIOS = require('../lib/ml-anuncios-margem'), L2 = require('../lib/ml-anuncios-leitura'), foto = (dir) => { fs.mkdirSync(path.join(dir, L2.PASTA), { recursive: true }); fs.writeFileSync(path.join(dir, L2.PASTA, '2027-01-15.json'), JSON.stringify({ dia: '2027-01-15', lido_em: '2027-01-15T08:00:00Z', anuncios: [], tarifas: {}, pesos: {}, fretes: {}, nao_lidos: [] })); return ANUNCIOS.montar({ empresa: 'girassol', CACHE_DIR: dir, readJson: lerJson, agora: AGORA }).aliquota; };
    assert.deepStrictEqual(foto(d), { valor: al.valor, mes: '2027-01', de_outro_mes: false, presumido: M.emPalavras(al) }); const s = pasta(); fs.writeFileSync(path.join(s, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 8 } })); assert.deepStrictEqual(foto(s), { valor: 8, mes: '2026-12', de_outro_mes: true }); }
  { /* a aba Margem dos agentes: a frase de produção */
    const h = fs.readFileSync(path.join(__dirname, '..', 'lib/checkout/painel/agentes.html'), 'utf8'), i = h.indexOf("  if (M.aliquota.presumido) h +="), f = h.indexOf('\n', i); assert.ok(i > 0);
    const diz = (a) => new Function('M', 'esc', 'pct', "let h = '';\n" + h.slice(i, f) + '\nreturn h;')({ aliquota: a }, (x) => String(x).replace(/</g, '&lt;'), (x) => x + '%');
    assert.deepStrictEqual([diz({ valor: 23, presumido: 'Lucro <b>' }), diz({ valor: null, presumido: 'Sem a conta' }), diz({ valor: 15 })], ['<p class="nota">Lucro &lt;b>.</p>', '<p class="nota alerta">Sem a conta.</p>', '']); assert.match(diz({ valor: null }), /Sem a alíquota do imposto lançada/); assert.match(diz({ valor: 15, de_outro_mes: true, mes: '2026-12' }), /ainda não foi lançado: a conta usa o de 12\/2026/); }
  _fim = true; console.log('ok — sem saber o estado do cliente, as calculadoras usam a média dos estados pra onde a loja vende (o Flex, o de SP), e dizem isso; no Simples, a alíquota do mês como sempre');
})().catch((e) => { console.error('FALHOU:', e); process.exitCode = 1; });
