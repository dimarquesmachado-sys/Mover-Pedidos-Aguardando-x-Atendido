'use strict';
require('./_relogio-que-adianta');
/* 01/01/2027 — NO LUCRO PRESUMIDO, O IMPOSTO É O DA VENDA, PELO ESTADO DO CLIENTE (lib/checkout/imposto-da-venda).

   O dono, no primeiro dia da Girassol fora do Simples: "o dashboard da girassol não é um a alíquota única agora, é lucro presumido. veja o DRE". O dashboard
   descontava 15% de toda venda. O que se prova, com o código de produção:
     A. a peça: o % de cada estado é o da conta do DRE, importado ou nacional; fora do Presumido não se mete; segue o que se edita no DRE; sem como calcular, diz;
     B. o histórico (o agregado, a lista e a busca): a mesma venda com o mesmo imposto e a mesma margem nas três leituras, dezembro com a alíquota do mês;
     C. a tela (dias recentes): o pedido e os cards com o MESMO número do histórico, nas três empresas; os textos; a ⚙️;
     D. quem grava: o backfill (Bling), a caça do Magalu e a reaplicação do imposto;
     E. a /config-fiscal: entrega os estados e não apaga as marcas de "apurada" do ano passado;
     G. o IPI: o da nota da venda, achada pelo número do pedido; sem a nota, a conta sai sem ele e diz;
     F. a venda de HOJE, ainda não bipada, guarda a sigla do estado: a que o Bling diz ou, antes da etiqueta, a do envio do Mercado Livre. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const RAIZ = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-venda-'));
Object.assign(process.env, { TIKTOK_CACHE_DIR: path.join(TMP, 'tk'), GIRABKP_CACHE_DIR: path.join(TMP, 'gir'), ADMIN_KEY: 'chave-teste' });
fs.mkdirSync(process.env.TIKTOK_CACHE_DIR); fs.mkdirSync(process.env.GIRABKP_CACHE_DIR);
let _fim = false; process.on('exit', (c) => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let responder = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '{}' });
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: (...a) => responder(...a) };

const I = require('../lib/checkout/imposto-da-venda'), DC = require('../lib/dre-config'), DT = require('../lib/dre-tributos'), DU = require('../lib/dre-uf'), { calcular } = require('../lib/dre-venda-imposto'), { UFS } = require('../lib/dre-ie');
const T = require('./_tela-empresa'), r2 = (v) => Math.round(v * 100) / 100, lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
let n = 0; const pasta = () => { const d = path.join(TMP, 'c' + (n++)); fs.mkdirSync(d); fs.writeFileSync(path.join(d, '_custos.json'), '{}'); return d; };
const regimes = (d, l) => { const c = DC.ler(DC.arquivo(d)), cfg = JSON.parse(JSON.stringify(c.config)); cfg.regimes = l; const r = DC.salvar(DC.arquivo(d), { revisao: c.revisao, config: cfg }, 'teste'); assert.ok(r.ok, r.erro); };
const PRESUMIDO = [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }];
const daGirassol = () => { const d = pasta(); regimes(d, PRESUMIDO); fs.writeFileSync(path.join(d, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 15 }, taxas: { ml: 14 } })); return d; };

/* as notas inventadas, do jeito que o Bling as escreve (o IPI e o pedido da venda) */
const N = require('../lib/dre-notas'), IV = require('../lib/dre-ipi-das-vendas'), EU = '11222333000181', dv = (c) => { let s = 0; for (let i = 42, p = 2; i >= 0; i--, p = p === 9 ? 2 : p + 1) s += +c[i] * p; const r = s % 11; return c + (r < 2 ? 0 : 11 - r); };
const chave = (num, dia, emit) => dv('35' + dia.slice(2, 4) + dia.slice(5, 7) + emit + '55001' + String(num).padStart(9, '0') + '112345678');
const nota = (num, pedido, o) => { const x = Object.assign({ dia: '2027-01-02', total: '100.00', ipi: '11.50', uf: 'SP', tp: 1, fin: 1, cfop: '5102', emit: EU, prot: '100', txt: pedido == null ? 'Nota de remessa' : 'Numero do Pedido: . ' + pedido + ' Total aproximado de tributos: R$ 10,00' }, o), k = chave(num, x.dia, x.emit);
  return { nome: 'n' + num, conteudo: Buffer.from('<nfeProc><NFe><infNFe Id="NFe' + k + '"><ide><serie>1</serie><nNF>' + num + '</nNF><dhEmi>' + x.dia + 'T10:00:00-03:00</dhEmi><tpNF>' + x.tp + '</tpNF><tpAmb>1</tpAmb><finNFe>' + x.fin + '</finNFe></ide><emit><CNPJ>' + x.emit + '</CNPJ></emit><dest><CNPJ>99888777000166</CNPJ><enderDest><UF>' + x.uf + '</UF></enderDest></dest><det nItem="1"><prod><cProd>A</cProd><xProd>x</xProd><CFOP>' + x.cfop + '</CFOP><qCom>1</qCom><vProd>' + x.total + '</vProd><indTot>1</indTot></prod><imposto></imposto></det><total><ICMSTot><vProd>' + x.total + '</vProd>' + (x.ipi === null ? '' : '<vIPI>' + x.ipi + '</vIPI>') + '<vNF>' + x.total + '</vNF></ICMSTot></total><infAdic><infCpl>' + x.txt + '</infCpl></infAdic></infNFe></NFe><protNFe><infProt><chNFe>' + k + '</chNFe><cStat>' + x.prot + '</cStat></infProt></protNFe></nfeProc>') }; };
const sobe = async (dir, ...l) => { const r = await N.importar(dir, '11222333', l); assert.deepStrictEqual([r.erro, r.recusados], [undefined, []]); return r; }, acha = (dir, p, dia) => IV.abrir(dir)(p, dia || '2027-01-02');

/* ═══ A. a peça ═══ */
{
  const d = daGirassol(), i = I.criar(d), tr = DT.doMes(DC.ler(DC.arquivo(d)).config, { revisao: 0, mudancas: [] }, '2027-01');
  for (const uf of UFS) for (const importado of [true, false]) { const e = DU.em({ mudancas: [] }, uf, '2027-01-10'), c = calcular({ preco: 1e8, uf, importado, ipi: null, tributos: tr, interna: e.interna, fcp: e.fcp });
    assert.ok(c.ok && Math.abs(i.da('2027-01-10', uf).pct - c.total / 1e6) < 1e-9, uf + (importado ? ' importado' : ' nacional') + ': o % tem que ser o da conta do DRE'); }
  assert.deepStrictEqual(i.da('2027-01-10', 'SP'), { uf: 'SP', pct: 20.993, partes: { icms: 18, fcp: 0, pis_cofins: 2.993, cbs_ibs: 0 } });
  assert.deepStrictEqual(i.da('2027-01-31', ' rj '), { uf: 'RJ', pct: 24.92, partes: { icms: 20, fcp: 2, pis_cofins: 2.92, cbs_ibs: 0 } });
  for (const uf of [null, undefined, '', 'XX', 'BRASIL']) assert.deepStrictEqual(i.da('2027-01-10', uf), { uf: null, pct: 20.993, partes: { icms: 18, fcp: 0, pis_cofins: 2.993, cbs_ibs: 0 } }, 'sem o estado: o de SP, e dito');
  assert.deepStrictEqual([i.da('2026-12-31', 'SP'), i.da('', 'SP'), i.da(null, 'SP'), i.da('2027-1-5', 'SP')], [null, null, null, null], 'o mês do Simples, e a venda sem dia, não são daqui');
  const mar = i.da('2027-03-05', 'SP'); assert.ok(mar.partes.pis_cofins === 0 && mar.partes.cbs_ibs > 7 && mar.pct > 25, 'em março, CBS e IBS no lugar do PIS e da Cofins');
  assert.deepStrictEqual([i.da('2027-03-10', 'MS').partes.icms, i.da('2027-03-11', 'MS').partes.icms], [17, 19], 'o estado que muda no meio do mês');
  assert.deepStrictEqual([i.da('2028-01-05', 'SP').pct, /CBS/.test(i.da('2028-01-05', 'SP').motivo)], [null, true], 'percentual que falta: sem número e com o motivo');
  const t = i.paraTela('2027-01-15'); assert.deepStrictEqual(t.map((x) => [x.de, x.regime, Object.keys(x.estados).length, x.estados.MS.icms]), [['2027-01-01', 'presumido', 27, 17], ['2027-03-01', 'presumido', 27, 17], ['2027-03-11', 'presumido', 27, 19]]);
  for (const uf of UFS) assert.deepStrictEqual(t[0].estados[uf], Object.assign({ pct: i.da('2027-01-01', uf).pct }, i.da('2027-01-01', uf).partes), 'a tela recebe o mesmo que o servidor usa');
  const t28 = i.paraTela('2028-02-01'); assert.deepStrictEqual([t28.length, t28[3].de, t28[3].estados, /CBS/.test(t28[3].motivo)], [4, '2028-01-01', null, true]);
  /* editou no DRE: vale, e o que estava guardado deixa de servir */
  const marca = i.marca; assert.ok(marca); let g = DT.gravar(DT.arquivo(d), DC.ler(DC.arquivo(d)).config, { revisao: 0, acao: 'mudar', tributo: 'icms', de: '2027-02', campos: { interna: 20 }, motivo: 'teste' }, 'x'); assert.ok(g.ok, g.erro);
  g = DU.gravar(DU.arquivo(d), { revisao: 0, uf: 'PR', de: '2027-02-10', interna: 25, fcp: 1, motivo: 'teste' }, 'x'); assert.ok(g.ok, g.erro);
  const j = I.criar(d); assert.notStrictEqual(j.marca, marca); assert.deepStrictEqual([j.da('2027-01-31', 'SP').partes.icms, j.da('2027-02-01', 'SP').partes.icms, j.da('2027-02-09', 'PR').partes.icms, j.da('2027-02-10', 'PR').partes.icms, j.da('2027-02-10', 'PR').partes.fcp], [18, 20, 19.5, 25, 1]);
  assert.deepStrictEqual(j.paraTela('2027-01-15').map((x) => x.de), ['2027-01-01', '2027-02-01', '2027-02-10', '2027-03-01', '2027-03-11']);
  /* um estado que não fecha não derruba os outros */
  g = DU.gravar(DU.arquivo(d), { revisao: 1, uf: 'AC', de: '2027-02-10', interna: 2, fcp: 0, motivo: 'teste' }, 'x'); assert.ok(g.ok, g.erro);
  const k = I.criar(d); assert.notStrictEqual(k.marca, j.marca, 'a segunda mudança no mesmo arquivo também conta'); assert.deepStrictEqual([k.da('2027-02-10', 'AC').pct, /AC/.test(k.da('2027-02-10', 'AC').motivo), k.da('2027-02-10', 'AM').partes.icms], [null, true, 20]);
  { const e = k.paraTela('2027-01-15').find((x) => x.de === '2027-02-10').estados; assert.deepStrictEqual([e.AC.pct, e.SP.pct > 20], [null, true]); }
  /* voltou pro Simples: a alíquota do mês de novo */
  regimes(d, PRESUMIDO.concat([{ regime: 'simples', de: '2027-06' }])); const v = I.criar(d); assert.deepStrictEqual([v.da('2027-06-01', 'SP'), v.paraTela('2027-07-01').pop()], [null, { de: '2027-06-01', regime: 'simples' }]);
  /* arquivo que não se lê: nunca a conta do Simples no lugar */
  for (const a of [DT.arquivo(d), DU.arquivo(d)]) { const antes = fs.readFileSync(a); fs.writeFileSync(a, '{'); const x = I.criar(d).da('2027-02-10', 'SP'); assert.ok(x.pct === null && /estragado/.test(x.motivo), JSON.stringify(x)); assert.ok(/estragado/.test(I.criar(d).paraTela('2027-02-10')[0].motivo)); fs.writeFileSync(a, antes); }
  fs.writeFileSync(DC.arquivo(d), '{'); { const x = I.criar(d); assert.ok(x.da('2026-10-10', 'SP').pct === null && /estragado/.test(x.da('2027-02-10', null).motivo) && x.paraTela('2027-01-01')[0].estados === null && x.marca); }
  /* a empresa que nunca esteve no Presumido */
  for (const l of [[], [{ regime: 'simples', de: '2026-01' }]]) { const s = pasta(); if (l.length) regimes(s, l); const x = I.criar(s); assert.deepStrictEqual([x.da('2027-01-10', 'RJ'), x.paraTela('2027-01-10'), x.marca], [null, null, '']); }
}

/* ═══ B. o histórico ═══ */
const { rotasHistorico } = require('../lib/checkout/historico');
let base = [];
const venda = (num, dia, uf, o) => Object.assign({ numero_pedido: String(num), numero_loja: 'L' + num, canal: 'ml', data_venda: dia, sku: 'A', descricao: 'Luminária', quantidade: 1, uf, valor_produto: 100, valor_nota: 100, custo: 30, comissao: 14, frete_vendedor: 6, imposto: 15, margem: 35, comissao_fonte: 'real', frete_fonte: 'real' }, o || {});
function historico(d, empresa) {
  const cache = {}, h = rotasHistorico({ empresa, modulo: 'teste', validarSessao: () => null, supaCfg: () => ({ url: 'http://supa.test', key: 'k' }), CACHE_DIR: d, CONFERIDOS_FILE: path.join(d, 'conf.json'), readJson: lerJson, writeJson: () => {}, ehAdmin: () => true,
    blingGet: async () => ({}), nfDoPedido: async () => null, detalhePedido: async () => null, sleep: async () => {}, PAUSA_MS: 0, json: (res, st, b) => { res.body = b; }, histCache: cache, DEFAULT_ALIQ_BK: {}, aoPublicarSkusSemCusto: () => {} });
  return async (rota, q) => { responder = async (u) => { const x = new URL(u).searchParams, o = Number(x.get('offset')) || 0, de = x.getAll('data_venda').map((v) => v.split('.')), pag = base.filter((l) => de.every(([op, v]) => (op === 'gte' ? l.data_venda >= v : op === 'lte' ? l.data_venda <= v : true))).slice(o, o + 1000); return { ok: true, status: 200, json: async () => pag, text: async () => JSON.stringify(pag) }; };
    const r = {}, url = '/teste/' + rota + '?k=chave-teste&' + q; await h({ method: 'GET', headers: {}, url }, r, new URL('http://x' + url)); assert.ok(r.body && r.body.ok, rota + ': ' + JSON.stringify(r.body).slice(0, 200)); return r.body; };
}
/* a tela de produção da empresa: o pedido (calcPL), os cards (MC), os textos e a ⚙️ */
function tela(emp, CFG, hoje) {
  const js = [...T.telaDaEmpresa(emp).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  const corte = (a, z, mais) => { const i = js.indexOf(a), f = js.indexOf(z, i + 1); assert.ok(i >= 0 && f > i, emp + ': não achei ' + a); return js.slice(i, f) + (mais || '') + '\n'; }, linha = (re) => { const m = re.exec(js); assert.ok(m, emp + ': ' + re); return m[0] + '\n'; };
  const fonte = linha(/^const DEFAULT_ALIQ = [^\n]+$/m) + corte('const _aliqHerdadas = new Set();', 'const DEFAULT_FLEX') + linha(/^const DEFAULT_FLEX = [^\n]+$/m) + linha(/^const flexDe = [^\n]+(?:\n[^\n]+)*?\n};$/m) + linha(/^const CANAIS_CFG = [^\n]+$/m) + linha(/^const canalKey = [^\n]+$/m) +
    corte('function freteDoPedido(h){', '/* 14/12 (o Diego:') + corte('function calcPL(h){', '\n/* de onde veio a tarifa do pedido') + corte('function trechoPresumido(dia){', '// ── 05/08 (d190)') + corte('const NM_MES = [', 'function herdadasPendentes') + corte('function mesesAno(){', 'function renderCfg(){') + corte('function renderCfg(){', '/* 19/12 — a ⚙️ diz como o MadeiraMadeira');
  const mc = corte('  const MC = (function(){', '\n  })();', '\n  })();');
  const g = { CFG, hojeSP: () => hoje, diaVenda: (h) => h.dia, tarifaEstimadaTikTok: () => null, _plMLFee: {}, SKUINFO: {}, nomeCanal: (k) => k, MOD: '/m', esc: (x) => String(x).replace(/</g, '&lt;'), N: (v) => String(v), dBR: (x) => x.split('-').reverse().join('/'), HIST: null, window: {}, notaMadeiraCfg: () => '', box: {} }; g.$ = () => g.box;
  const f = new Function('G', 'with (G) { ' + fonte + '\nreturn { calcPL, impostoDe, textoPresumido, regimeDoPeriodo, subtituloImposto, avisoPresumido, quadroPresumido, mesesAno, renderCfg, herdadas: _aliqHerdadas, cards: (TODOS) => { ' + mc + ' return MC; } }; }')(g);
  return Object.assign(f, { g });
}
const naTela = (l) => ({ numero: l.numero_pedido, dia: l.data_venda, marketplace: 'mercadolivre', valor: l.valor_nota, vprod_nf: l.valor_produto, tarifa_ml: l.comissao, frete_ml: l.frete_vendedor, uf: l.uf, itens: [{ sku: l.sku, qtd: 1, custo: l.custo, valor_total: l.valor_produto }] });

(async () => {
  const d = daGirassol(), ler = historico(d, 'girassol');
  base = [venda(1, '2026-12-31', 'RJ'), venda(2, '2027-01-02', 'SP'), venda(3, '2027-01-02', 'RJ'), venda(4, '2027-01-03', null), venda(5, '2027-01-03', 'PI', { margem: null, custo: 30 })];
  const pct = [15, 20.99, 24.92, 20.99, 25.33], mg = pct.map((p) => r2(50 - p)), soma = (l) => r2(l.reduce((a, v) => a + v, 0));
  const a = await ler('historico-longo', 'de=2026-12-31&ate=2027-01-31'), l = await ler('historico-linhas', 'de=2026-12-31&ate=2027-01-31'), b = await ler('buscar-lucro', 'q=L1');
  assert.deepStrictEqual([a.totais.imposto, a.totais.margem, a.totais.pedidos, a.totais.imposto_sem_o_estado, a.totais.pedidos_sem_imposto], [soma(pct), soma(mg), 5, 1, 0]);
  assert.deepStrictEqual(a.aliquotas_usadas, { '2026-12': { valor: 15, fonte: 'painel' }, '2027-01': { valor: null, fonte: 'presumido' } });
  assert.deepStrictEqual([a.canais.ml.imp, a.canais.ml.mar, a.dias['2027-01-02'].imp, a.dias['2026-12-31'].imp], [soma(pct), soma(mg), 45.91, 15]);
  for (const [oQue, ps, lucro] of [['a lista', l.pedidos, (p) => p.margem], ['a busca', b.pedidos, (p) => p.mc]]) for (let i = 0; i < 5; i++) { const p = ps.find((x) => x.numero === String(i + 1)); assert.deepStrictEqual([r2(p.imposto), r2(lucro(p))], [pct[i], mg[i]], oQue + ': a venda ' + (i + 1)); }
  /* o agregado guardado vale até alguém mudar o DRE (nas duas leituras que guardam) */
  base = base.slice(0, 2); assert.strictEqual((await ler('historico-longo', 'de=2026-12-31&ate=2027-01-31')).cache, true);
  const gr = DT.gravar(DT.arquivo(d), DC.ler(DC.arquivo(d)).config, { revisao: 0, acao: 'mudar', tributo: 'icms', de: '2027-01', campos: { interna: 20 }, motivo: 'teste' }, 'x'); assert.ok(gr.ok, gr.erro);
  const a2 = await ler('historico-longo', 'de=2026-12-31&ate=2027-01-31'), b2 = await ler('buscar-lucro', 'q=L1'); assert.deepStrictEqual([a2.cache, a2.totais.imposto, b2.cache, b2.pedidos.length], [undefined, r2(15 + 22.92), undefined, 2]);
  /* sem como calcular: fica o gravado, e o motivo vai junto */
  fs.writeFileSync(DT.arquivo(d), '{'); const a3 = await ler('historico-longo', 'de=2027-01-01&ate=2027-01-31'); assert.deepStrictEqual([a3.totais.imposto, a3.totais.margem, /estragado/.test(a3.aliquotas_usadas['2027-01'].motivo)], [15, 35, true]);
  /* a empresa no Simples: nada muda */
  for (const emp of ['amb', 'good']) { const s = pasta(); regimes(s, [{ regime: 'simples', de: '2026-01' }]); fs.writeFileSync(path.join(s, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-12': 15, '2027-01': 9 } })); base = [venda(1, '2026-12-31', 'RJ'), venda(2, '2027-01-02', 'RJ')];
    const x = await historico(s, emp)('historico-longo', 'de=2026-12-31&ate=2027-01-31'); assert.deepStrictEqual([x.totais.imposto, x.totais.imposto_sem_o_estado, x.aliquotas_usadas['2027-01']], [24, 0, { valor: 9, fonte: 'painel' }], emp); }

  /* ═══ C. a tela ═══ */
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    const c = daGirassol(), t = tela(emp, { aliquotas: { '2026-12': 15 }, taxas: { ml: 14 }, flex: {}, presumido: I.criar(c).paraTela('2027-01-15') }, '2027-01-15');
    base = [venda(1, '2026-12-31', 'RJ'), venda(2, '2027-01-02', 'SP'), venda(3, '2027-01-02', 'RJ'), venda(4, '2027-01-03', null)];
    const srv = await historico(c, 'girassol')('historico-longo', 'de=2026-12-31&ate=2027-01-31'), ps = base.map(naTela), cards = t.cards(ps);
    for (let i = 0; i < 4; i++) { const p = t.calcPL(ps[i]); assert.deepStrictEqual([r2(p.imposto), r2(p.mc)], [pct[i], mg[i]], emp + ': o pedido ' + (i + 1) + ' na tela'); }
    /* (a tela soma sem arredondar cada venda; o histórico arredonda a linha: até 1 centavo por venda) */
    assert.ok(Math.abs(cards.imp - srv.totais.imposto) < 0.04 && Math.abs(cards.mc - srv.totais.margem) < 0.04, emp + ': os cards têm que dar o mesmo que o histórico: ' + JSON.stringify([cards.imp, srv.totais.imposto, cards.mc, srv.totais.margem]));
    assert.deepStrictEqual([cards.semEstado, cards.pedImp, cards.semAliqMeses], [1, 4, []], emp);
    assert.strictEqual(t.herdadas.size, 0, emp + ': janeiro não herda a alíquota de dezembro');
    assert.match(t.textoPresumido(t.impostoDe('2027-01-02', 'RJ')), /^\(24,92% · RJ\) .*ICMS e DIFAL 20% · FCP 2% · PIS e Cofins 2,92%/); assert.match(t.textoPresumido(t.impostoDe('2027-01-02', '')), /ainda sem o estado: conta com o de SP/); assert.match(t.textoPresumido(t.impostoDe('2027-03-02', 'SP')), /CBS e IBS 7,79%/); assert.strictEqual(t.textoPresumido(t.impostoDe('2026-12-31', 'RJ')), '');
    assert.deepStrictEqual([['2026-12-01', '2026-12-31'], ['2026-12-17', '2027-01-15'], ['2027-01-01', '2027-01-15'], ['2026-01-01', '2026-12-31'], ['2027-01-15', '2027-04-15']].map(([x, y]) => t.regimeDoPeriodo(x, y)), ['simples', 'misto', 'presumido', 'simples', 'presumido']);
    assert.deepStrictEqual([t.subtituloImposto('2026-12-01', '2026-12-31', false, { imp: 15 }, 100), t.subtituloImposto('2027-01-01', '2027-01-15', false, { imp: 21.5 }, 100), t.subtituloImposto('2026-12-17', '2027-01-15', false, { imp: 18 }, 100)], ['Simples · 15% do faturamento', 'Lucro Presumido · 21,5% do faturamento', 'Simples e Lucro Presumido · 18% do faturamento']);
    t.g.HIST = srv; assert.strictEqual(t.subtituloImposto('2026-12-31', '2027-01-31', true, { imp: 0 }, 0), 'Simples e Lucro Presumido · ' + String(r2(srv.totais.imposto / srv.totais.faturamento * 100)).replace('.', ',') + '% do faturamento');
    assert.ok(/1 pedido ainda está sem o estado/.test(t.avisoPresumido('2026-12-31', '2027-01-31', true, {})) && /IRPJ e CSLL/.test(t.avisoPresumido('2027-01-01', '2027-01-15', false, cards)) && t.avisoPresumido('2026-12-01', '2026-12-31', false, cards) === '', emp);
    /* a ⚙️: no Presumido não há mês a digitar; o dezembro pendente continua com o campo dele */
    assert.deepStrictEqual(t.mesesAno(), []); t.renderCfg(); let h = t.g.box.innerHTML; assert.ok(/Lucro Presumido desde jan\/27/.test(h) && /de 20,03% a 25,81% da venda \(SP: 20,99%\)/.test(h) && (h.match(/<tr><td><b>[A-Z]{2}<\/b>/g) || []).length === 27 && /mudam em 01\/03\/2027/.test(h) && !/Alíquota do Simples por mês/.test(h) && !/data-aliq="2027/.test(h) && !/CBS e IBS<\/th>/.test(h), emp + ': ' + h.slice(0, 600));
    assert.ok(/data-aliq="2026-12"/.test(h) && /Salvar alíquotas/.test(h), emp + ': dezembro ainda é estimativa e tem que ter onde trocar');
    /* alíquota digitada num mês do Presumido não vale nem vira pendência */
    { const u = tela(emp, { aliquotas: { '2027-01': 22 }, taxas: { ml: 14 }, flex: {}, presumido: t.g.CFG.presumido }, '2027-02-15'); assert.strictEqual(r2(u.calcPL(ps[1]).imposto), 20.99); u.renderCfg(); assert.ok(!u.g.window._aliqEstimadas.includes('2027-01')); }
    /* sem como calcular: sem número e com o motivo, nunca a alíquota do Simples */
    { const u = tela(emp, { aliquotas: { '2026-12': 15 }, taxas: { ml: 14 }, flex: {}, presumido: [{ de: '2027-01-01', regime: 'presumido', estados: null, motivo: 'o arquivo <x> está estragado' }] }, '2027-01-15'), p = u.calcPL(ps[1]), m = u.cards(ps);
      assert.deepStrictEqual([p.imposto, p.mc, m.pedImp, m.impMotivo, m.semAliqMeses], [null, null, 1, ['o arquivo <x> está estragado'], []]); assert.match(u.avisoPresumido('2027-01-01', '2027-01-15', false, m), /Sem a conta: o arquivo &lt;x> está estragado/); u.renderCfg(); assert.match(u.g.box.innerHTML, /Sem a conta do imposto/); }
    /* voltou pro Simples: a alíquota do mês de novo */
    { const u = tela(emp, { aliquotas: { '2027-06': 9 }, taxas: { ml: 14 }, flex: {}, presumido: t.g.CFG.presumido.concat([{ de: '2027-06-01', regime: 'simples' }]) }, '2027-06-10'); assert.deepStrictEqual([u.impostoDe('2027-06-02', 'RJ'), u.impostoDe('2027-05-31', 'RJ').pres, u.regimeDoPeriodo('2027-05-01', '2027-06-10'), u.regimeDoPeriodo('2027-06-01', '2027-06-10'), u.mesesAno().length], [{ pct: 9, pres: false }, true, 'misto', 'simples', 7]); }
    /* no Simples, a tela de sempre */
    { const u = tela(emp, { aliquotas: { '2027-01': 9 }, taxas: { ml: 14 }, flex: {}, presumido: null }, '2027-01-15'); assert.strictEqual(r2(u.calcPL(ps[2]).imposto), 9); u.renderCfg(); h = u.g.box.innerHTML; assert.ok(u.mesesAno().length === 12 && /os 12 meses de 2027/.test(h) && /data-aliq="2027-12"/.test(h) && !/Presumido/.test(h)); }
  }
  /* o pedido aberto na 🔍 busca: o que veio do histórico, e o dos dias recentes */
  { const html = T.telaDaEmpresa('girassol'), i = html.indexOf('function abrirPLHist('), f = html.indexOf('\nfunction ', i + 10), card = {}; assert.ok(i > 0 && f > i);
    const abre = (data) => { new Function('window', '$', 'setaAberta', 'BRL', 'esc', 'CFG', 'aliqDe', require('./_imposto-da-tela') + html.slice(i, f) + '\nabrirPLHist("1");')({ _bhHist: { 1: { numero: '1', data, uf: 'RJ', canal: 'ml', itens: [], vprod: 100, vnota: 100, custo: 30, imposto: 24.92, comissao: 14, frete: 6, mc: 25.08 } } }, () => card, () => {}, String, String, { presumido: I.criar(g0).paraTela('2027-01-15') }, () => 15); return card.innerHTML; };
    const g0 = daGirassol(); assert.match(abre('2027-01-02'), /Imposto \(24,92% · RJ\)/); assert.match(abre('2026-12-31'), /Imposto \(−\)/); assert.match(html, /imp\.pres\?textoPresumido\(imp\)/); }
  assert.match(T.telaDaEmpresa('girassol'), /presumido: dc\.presumido\|\|null, ipi_das_vendas: dc\.ipi_das_vendas\|\|null \}/); assert.match(T.telaDaEmpresa('girassol'), /presumido:CFG\.presumido,ipi_das_vendas:CFG\.ipi_das_vendas\}/);

  /* ═══ G. o IPI, pela nota da venda (02/01/2027) — notas inventadas ═══ */
  {
    const e = daGirassol(), marca0 = I.criar(e).marca;
    assert.deepStrictEqual(I.criar(e).da('2027-01-02', 'SP', 2), { uf: 'SP', pct: 20.993, partes: { icms: 18, fcp: 0, pis_cofins: 2.993, cbs_ibs: 0 }, sem_nota: true }, 'sem a nota: a conta sem o IPI, e dito');
    await sobe(e, nota(1, 2), nota(2, 3, { ipi: '0.00', uf: 'RJ' }), nota(3, 4, { uf: 'RJ', total: '200.00', ipi: '23.00' }));
    /* R$ 100 com R$ 11,50 de IPI, em SP: ICMS 18 (incide sobre o IPI), PIS e Cofins 3,65% do que sobra sem IPI e ICMS (70,50 → 2,57325) */
    const i2 = I.criar(e); assert.deepStrictEqual(i2.da('2027-01-02', 'SP', 2), { uf: 'SP', pct: 32.07325, partes: { icms: 18, fcp: 0, pis_cofins: 2.57325, cbs_ibs: 0, ipi: 11.5 } });
    assert.deepStrictEqual(i2.da('2027-01-02', 'RJ', '3'), { uf: 'RJ', pct: 24.92, partes: { icms: 20, fcp: 2, pis_cofins: 2.92, cbs_ibs: 0 } }, 'nota sem IPI: o de sempre, e sem o aviso'); assert.deepStrictEqual([i2.da('2027-01-02', null, 4).uf, i2.da('2027-01-02', null, 4).partes.ipi], ['RJ', 11.5], 'sem o estado na venda, vale o da nota');
    assert.strictEqual('sem_nota' in i2.da('2027-01-02', 'SP'), false, 'quem não diz o pedido não pergunta pela nota'); assert.notStrictEqual(i2.marca, marca0, 'a nota que entra muda a marca: o agregado guardado não serve mais');
    /* de março em diante o IPI não se destaca: nem se procura a nota */
    await sobe(e, nota(4, 9, { dia: '2027-03-05' })); assert.deepStrictEqual([i2.da('2027-03-05', 'SP', 9).partes.ipi, 'sem_nota' in i2.da('2027-03-05', 'SP', 77), i2.da('2026-12-31', 'SP', 2)], [undefined, false, null]); assert.strictEqual(I.criar(e).marca, i2.marca, 'e a nota de março não muda a marca');
    /* que nota vale: a de venda, autorizada, nossa e normal; no mês da venda ou no seguinte; as duas do mesmo pedido somam; o que não se sabe não vira zero */
    const w = daGirassol(); await sobe(w, nota(1, 10, { tp: 0, fin: 4, cfop: '1202' }), nota(2, 11, { cfop: '5949' }), nota(3, 12, { fin: 2 }), nota(4, 13, { prot: '302' }), nota(5, 14, { ipi: null }), nota(6, null), nota(7, 15, { dia: '2027-02-01' }), nota(8, 16), nota(9, 16, { total: '50.00', ipi: '0.00' }), nota(10, 17), nota(11, 18, { total: '10.00', ipi: '10.00' }), nota(12, 19, { dia: '2027-03-01' }), nota(13, 20, { txt: 'Número do Pedido: 20' }), nota(14, 21, { txt: 'Pedido de compra 21' }));
    assert.deepStrictEqual([10, 11, 12, 13, 14, 18, 19, 21, 99, '', null, undefined, 'abc', '16x'].map((p) => acha(w, p)), Array(14).fill(null)); assert.deepStrictEqual([acha(w, 15), acha(w, 16), acha(w, 20).ipi, acha(w, 15, '2027-02-01').ipi, acha(w, 16, '2027-02-01'), acha(w, 16, 'x')], [{ ipi: 1150, nota: 10000, uf: 'SP' }, { ipi: 1150, nota: 15000, uf: 'SP' }, 1150, 1150, null, null]);
    const antes = IV.selo(w, '2027-01', '2027-02'); assert.ok(acha(w, 17)); await N.cancelar(w, [chave(10, '2027-01-02', EU)]); assert.strictEqual(acha(w, 17), null, 'a cancelada deixa de valer na hora'); assert.notStrictEqual(IV.selo(w, '2027-01', '2027-02'), antes);
    assert.ok(!fs.readdirSync(path.join(w, 'dre-notas')).some((f) => /Total aproximado|compra 21/.test(fs.readFileSync(path.join(w, 'dre-notas', f), 'utf8'))), 'do texto da nota só fica o número');
    { const q = daGirassol(); fs.mkdirSync(path.join(q, 'dre-notas', '2027-01.txt'), { recursive: true }); const cala = console.warn; console.warn = () => {}; try { assert.strictEqual(acha(q, 2), null); assert.ok(I.criar(q).da('2027-01-02', 'SP', 2).sem_nota); await sobe(q, nota(1, 2, { dia: '2027-02-01' })); assert.strictEqual(acha(q, 2), null, 'com o mês da venda ilegível, a nota do mês seguinte pode não ser a única: não se sabe'); } finally { console.warn = cala; } }
    /* o histórico: o agregado, a lista e a busca com o mesmo número; a venda de dois produtos divide o IPI pelo valor */
    const lerE = historico(e, 'girassol'); base = [venda(2, '2027-01-02', 'SP', { valor_produto: 60, valor_nota: 60, margem: 20 }), venda(2, '2027-01-02', 'SP', { sku: 'B', valor_produto: 40, valor_nota: 40, margem: 5 }), venda(3, '2027-01-02', 'RJ'), venda(8, '2027-01-03', 'SP')];
    const A = await lerE('historico-longo', 'de=2027-01-01&ate=2027-01-31'), L = await lerE('historico-linhas', 'de=2027-01-01&ate=2027-01-31'), B = await lerE('buscar-lucro', 'q=L2');
    assert.deepStrictEqual([A.totais.imposto, A.totais.imposto_sem_a_nota, A.totais.imposto_sem_o_estado], [r2(32.07 + 24.92 + 20.99), 1, 0]); const doDois = (l) => l.pedidos.find((p) => p.numero === '2'); assert.deepStrictEqual([r2(doDois(L).imposto), r2(doDois(L).margem), r2(doDois(B).imposto), r2(doDois(B).mc), doDois(B).imposto_com_ipi.ipi, 'imposto_com_ipi' in B.pedidos.find((p) => p.numero === '3')], [32.07, r2(55 - 32.07), 32.07, r2(55 - 32.07), 11.5, false]);
    await sobe(e, nota(5, 8, { dia: '2027-01-03' })); const A2 = await lerE('historico-longo', 'de=2027-01-01&ate=2027-01-31'); assert.deepStrictEqual([A2.cache, A2.totais.imposto, A2.totais.imposto_sem_a_nota], [undefined, r2(32.07 + 24.92 + 32.07), 0], 'entrou a nota: a conta muda na hora');
    /* a tela (dias recentes), nas três */
    const I3 = I.criar(e), ipis = I3.ipiParaTela('2027-01-15'); assert.deepStrictEqual([Object.keys(ipis).sort(), ipis[2], Object.keys(I3.ipiParaTela('2027-01-22')).sort(), I3.ipiParaTela('2027-01-24')], [['2', '3', '4', '8'], [{ de: '2027-01-01', uf: 'SP', pct: 32.07325, icms: 18, fcp: 0, pis_cofins: 2.57325, cbs_ibs: 0, ipi: 11.5 }], ['2', '3', '4', '8'], {}]); assert.strictEqual(ipis[3], 'RJ', 'sem IPI, a nota ainda diz o estado'); assert.strictEqual(I.criar(pasta()).ipiParaTela('2027-01-15'), null);
    /* (Codex, PR #2848) a regra é a do dia da VENDA: a de 28/02 com a nota de 01/03 tem IPI, a de 01/03 não; o estado que muda no meio vale pelo dia dela; e a venda sem o estado usa o da nota */
    { const q = daGirassol(); let m = DU.gravar(DU.arquivo(q), { revisao: 0, uf: 'PR', de: '2027-02-10', interna: 25, fcp: 1, motivo: 'teste' }, 'x'); assert.ok(m.ok, m.erro);
      await sobe(q, nota(1, 50, { dia: '2027-03-01' }), nota(2, 51, { dia: '2027-02-12', uf: 'PR' }), nota(3, 52, { dia: '2027-02-12', uf: 'RJ', ipi: '0.00' }), nota(4, 53, { dia: '2027-02-12', ipi: '0.00', uf: 'EX' }));
      const W = I.criar(q); for (const emp of ['girassol', 'good', 'ambtotal']) for (const [hoje, pedido, dia, uf] of [['2027-03-02', 50, '2027-02-28', 'SP'], ['2027-03-02', 50, '2027-03-01', 'SP'], ['2027-02-13', 51, '2027-02-09', 'PR'], ['2027-02-13', 51, '2027-02-11', 'PR'], ['2027-02-13', 52, '2027-02-11', null], ['2027-02-13', 52, '2027-02-11', 'SP'], ['2027-02-13', 53, '2027-02-11', null]]) {
        const t = tela(emp, { aliquotas: {}, taxas: {}, flex: {}, presumido: W.paraTela(hoje), ipi_das_vendas: W.ipiParaTela(hoje) }, hoje), naTela = t.impostoDe(dia, uf, pedido), srv = W.da(dia, uf, pedido); assert.deepStrictEqual([naTela.pct, naTela.uf, naTela.partes.ipi || 0], [srv.pct, srv.uf, srv.partes.ipi || 0], emp + ' ' + pedido + ' ' + dia + ' ' + uf); }
      assert.deepStrictEqual([W.da('2027-02-28', 'SP', 50).partes.ipi, W.da('2027-03-01', 'SP', 50).partes.ipi, W.ipiParaTela('2027-02-13')[51].map((x) => [x.de, x.icms]), W.da('2027-02-11', null, 52).uf], [11.5, undefined, [['2027-01-01', 19.5], ['2027-02-10', 25]], 'RJ']); }
    /* (Codex, PR #2848) a nota guardada antes de se ler o pedido: não conta como guardada, e a mesma nota de novo a troca — uma vez */
    { const q = daGirassol(), a = path.join(q, 'dre-notas', '2027-01.txt'); await sobe(q, nota(1, 60), nota(2, null)); const velho = fs.readFileSync(a, 'utf8').replace(/,?"pedido_bling":("60"|null)/g, ''); assert.ok(!/pedido_bling/.test(velho)); fs.writeFileSync(a, velho);
      assert.deepStrictEqual([acha(q, 60), N.autorizadas(q, '2027-01').size, N.doMes(q, '2027-01').notas], [null, 0, 2], 'no DRE ela vale como antes'); const r1 = await sobe(q, nota(1, 60), nota(2, null)), r2_ = await sobe(q, nota(1, 60), nota(2, null), nota(1, 60, { prot: '302' }));
      assert.deepStrictEqual([r1.novas, r1.trocadas, r2_.trocadas, r2_.repetidas, N.autorizadas(q, '2027-01').size, acha(q, 60).ipi, N.doMes(q, '2027-01').notas], [0, 2, 0, 3, 2, 1150, 2]); }
    for (const emp of ['girassol', 'good', 'ambtotal']) { const t = tela(emp, { aliquotas: {}, taxas: { ml: 14 }, flex: {}, presumido: I3.paraTela('2027-01-15'), ipi_das_vendas: ipis }, '2027-01-15'), um = venda(2, '2027-01-02', 'SP'), cards = t.cards([um, venda(3, '2027-01-02', 'RJ'), venda(8, '2027-01-03', 'SP')].map(naTela));
      assert.deepStrictEqual([r2(t.calcPL(naTela(um)).imposto), A2.totais.imposto], [32.07, 89.06], emp); assert.ok(Math.abs(cards.imp - A2.totais.imposto) < 0.03, emp + ': a tela e o histórico com o mesmo imposto (a tela soma sem arredondar cada venda)'); assert.match(t.textoPresumido(t.impostoDe('2027-01-02', 'SP', 2)), /32,07% · SP.*PIS e Cofins 2,57% · IPI 11,5%/); assert.ok(!/IPI/.test(t.textoPresumido(t.impostoDe('2027-01-02', 'RJ', 3))));
      assert.match(t.textoPresumido(t.impostoDe('2027-01-02', 'SP', 777, ipis[2][0])), /IPI 11,5%/, 'na busca do histórico, com o que veio na venda'); t.g.HIST = A; const aviso = t.avisoPresumido('2027-01-01', '2027-01-15', true, {}); assert.ok(/O IPI é o da nota de cada venda/.test(aviso) && /1 pedido ainda está sem a nota/.test(aviso), aviso); assert.ok(!/O IPI/.test(t.avisoPresumido('2027-03-15', '2027-03-20', false, cards)) && !/sem a nota/.test(t.avisoPresumido('2027-01-01', '2027-01-15', false, cards))); t.renderCfg(); assert.match(t.g.box.innerHTML, /O IPI é somado venda a venda, pela nota/); }
    assert.match(T.telaDaEmpresa('girassol'), /impostoDe\(String\(h\.data\|\|''\), h\.uf, h\.numero, h\.imposto_com_ipi\)/);
    /* quem grava: o backfill pergunta pelo número do pedido */
    const falhou = []; assert.deepStrictEqual([I.praGravar(e, '2027-01-31', (m) => falhou.push(m))('2027-01-02', 'SP', () => 15, 2), falhou], [32.07325, []]);
  }

  /* ═══ D. quem grava ═══ */
  const g = daGirassol(); await sobe(g, nota(1, 9004, { dia: '2027-01-04' }));   /* (02/01/2027: a venda 9004 tem IPI na nota) */
  {
    const pedidos = [{ id: 1, uf: 'RJ', dia: '2027-01-04' }, { id: 2, uf: null, dia: '2027-01-04' }, { id: 3, uf: 'RJ', dia: '2026-12-31' }, { id: 4, uf: 'SP', dia: '2027-01-04' }], gravadas = [];
    const blingGet = async (p) => { const ok = (data) => ({ ok: true, status: 200, data: { data } }); if (/^\/situacoes\/modulos$/.test(p)) return ok([{ id: 98310, nome: 'Vendas' }]); if (/^\/situacoes\/modulos\//.test(p)) return ok([{ id: 12, nome: 'Cancelado' }, { id: 9, nome: 'Atendido' }]);
      const cab = (x) => ({ id: x.id, numero: 9000 + x.id, numeroLoja: '20000111111111' + x.id, numeroPedidoLoja: '20000111111111' + x.id, data: x.dia, situacao: { id: 9 }, loja: { id: 206017293 } });
      if (/^\/pedidos\/vendas\?/.test(p)) return ok(/pagina=1(&|$)/.test(p) ? pedidos.map(cab) : []); const m = /^\/pedidos\/vendas\/(\d+)$/.exec(p), x = m && pedidos.find((y) => String(y.id) === m[1]);
      return x ? ok(Object.assign(cab(x), { itens: [{ codigo: 'A1', descricao: 'p', quantidade: 1, valor: 100 }], total: 100, taxas: { taxaComissao: 14, custoFrete: 6 }, contato: { endereco: { uf: x.uf } }, transporte: {} })) : ok([]); };
    fs.writeFileSync(path.join(g, '_custos.json'), JSON.stringify({ A1: { custo: 30 }, SK1: { custo: 20 } }));
    /* e uma venda que só o Mercado Livre tem: ainda sem o estado */
    responder = async (u) => { const j = /\/users\/me/.test(u) ? { id: 77 } : /\/orders\/search/.test(u) ? { results: [{ id: 555, status: 'paid', date_created: '2027-01-04T10:00:00.000-03:00', total_amount: 100, order_items: [{ quantity: 1, unit_price: 100, sale_fee: 14, item: { id: 'MLB1', title: 'p', seller_sku: 'A1' } }] }], paging: { total: 1 } } : null; return { ok: !!j, status: j ? 200 : 404, json: async () => j || {}, text: async () => JSON.stringify(j || {}) }; };
    const comum = require('../amb-checkout-offline/comum'), estado = { rodando: false, pagina: 0, pedidos: 0, itens: 0, gravados: 0, erros: 0, fase: 'parado', msg: '' }, _log = console.log; console.log = () => {};
    let trocou = 0, pediuAoBling = 0; const rodar = (cache, de) => require('../lib/checkout/backfill-rodar').backfillVendas(de || '2026-12-31', '2027-01-04', 'amb', { estadoBackfill: estado, blingGet: (...a) => { pediuAoBling++; return blingGet(...a); }, readJson: lerJson, CACHE_DIR: cache, supaReq: async (e, met, q, body) => { if (met === 'POST' && Array.isArray(body)) gravadas.push(...body); if (/rpc\/trocar_periodo_historico/.test(q) && body.p_esperadas >= 0) trocou++; return { ok: true, status: met === 'POST' ? 201 : 200, body: '[]' }; }, supaCount: async () => 4,
      DEFAULT_ALIQ_BK: { '2026-12': 15 }, aliqReserva: 14.1, custoVigenteEm: () => null, mapasBilling: async () => ({ com: {}, fre: {} }), garantirTokenML: async () => 'tk', escrowEmLote: async () => ({}), escrowDoPedido: async () => null, LOJA_MKT: { 206017293: 'ml' }, magaluFreteSkuLer: () => ({}), creditosFlex: async () => ({}),
      magaluLinhas: async () => ({ linhas: [], pedidos: 0, na_magalu: 0, parcial: false, erro: null }), cacaMagaluRodando: () => false, canarioRodando: () => false, reparoAtivo: () => false, ehFlex: comum.ehFlex, garantirSitCancel: async () => ({ ids: [12] }) });
    const r = await rodar(g); console.log = _log; assert.ok(trocou > 0 && r && r.ok !== false, JSON.stringify(r && { d: r.desfecho, m: r.msg }));
    assert.deepStrictEqual(['9001', '9002', '9003', '9004'].map((x) => { const y = gravadas.find((z) => String(z.numero_pedido) === x); return y && [y.imposto, y.uf]; }), [[24.92, 'RJ'], [20.99, null], [15, 'RJ'], [32.07, 'SP']], 'o backfill grava o imposto do estado, com o IPI da nota; em dezembro, o do mês');
    assert.strictEqual((gravadas.find((z) => z.numero_pedido === 'ML-555') || {}).imposto, 20.99, 'a venda direta do Mercado Livre');
    /* Codex #2699: a conta que não sai não vira alíquota do Simples por cima do imposto certo — nada é trocado. O arquivo estragado se vê antes de gastar o Bling; o estado sem percentual, na venda dele */
    const ruim = daGirassol(); fs.writeFileSync(DT.arquivo(ruim), '{'); trocou = pediuAoBling = gravadas.length = 0; console.log = () => {}; const x = await rodar(ruim); console.log = _log;
    assert.deepStrictEqual([x.ok, x.desfecho, x.rodando, trocou, gravadas.length, pediuAoBling], [false, 'erro', false, 0, 0, 0], JSON.stringify(x.msg)); assert.match(x.msg, /^ABORTADO: o imposto do Lucro Presumido não saiu \(.*estragado.*Configuração do DRE — nada foi apagado$/);
    const semRJ = daGirassol(); { const q = DU.gravar(DU.arquivo(semRJ), { revisao: 0, uf: 'RJ', de: '2027-01-01', interna: 2, fcp: 0, motivo: 'teste' }, 'x'); assert.ok(q.ok, q.erro); } console.log = () => {}; const y = await rodar(semRJ); console.log = _log;
    assert.deepStrictEqual([y.ok, y.desfecho, y.rodando, trocou, gravadas.length], [false, 'abortado', false, 0, 0], JSON.stringify(y.msg)); assert.match(y.msg, /não saiu \(.*RJ.*nada foi apagado$/);
  }
  { /* a caça do Magalu */
    const ped = (code, dia) => ({ code, id: code, purchased_at: dia + 'T15:00:00Z', status: 'approved', total: 100, itens: [{ sku: 'SK1', desc: 'a', qtd: 1, valor: 100 }] }), _log = console.log; process.env.PORT = '3999'; console.log = () => {};
    const c = require('../lib/checkout/magalu-caca').criarCacaMagalu({ empresa: 'girassol', magaluEmpresa: () => 'girassol', supaReq: async (e, met) => ({ ok: true, status: met === 'POST' ? 201 : 200, body: '[]' }), blingGet: async () => ({ ok: false }), readJson: lerJson, CACHE_DIR: g, DEFAULT_ALIQ_BK: () => ({}), magaluFreteSkuLer: () => ({}), reparoAtivo: () => false, histCache: () => ({}),
      fetch: async (u) => ({ status: 200, ok: true, json: async () => (/pedidos-do-dia/.test(u) ? { ok: true, pedidos: [ped('M-JAN', '2027-01-04'), ped('M-DEZ', '2026-12-30')], parcial: false } : null) }) });
    const r = await c.magaluLinhas('2026-12-30', '2027-01-04', 'girassol', new Set()); console.log = _log;
    assert.deepStrictEqual(['M-JAN', 'M-DEZ'].map((x) => r.linhas.find((l) => l.numero_loja === x).imposto), [20.99, 15]); assert.ok(!(r.meses_pela_reserva || []).includes('2027-01'), 'o Presumido não é "pela reserva"');
    { const antes = fs.readFileSync(DC.arquivo(g)); fs.writeFileSync(DT.arquivo(g), '{'); console.log = () => {}; const q = await c.magaluLinhas('2026-12-30', '2027-01-04', 'girassol', new Set()); console.log = _log; fs.rmSync(DT.arquivo(g)); assert.ok(antes.length); assert.match(q.erro || '', /imposto do Lucro Presumido não saiu: .*estragado/); assert.ok(!q.linhas.some((l) => l.data_venda > '2026-12-31'), 'sem a conta, a venda de janeiro não é gravada com a alíquota do Simples'); } }
  { /* a reaplicação */
    const linhas = [{ id: 1, data_venda: '2027-01-02', uf: 'RJ', valor_nota: 100, imposto: 15, margem: 35 }, { id: 2, data_venda: '2027-01-02', uf: null, valor_nota: 100, imposto: 15, margem: null }, { id: 3, data_venda: '2027-01-03', uf: 'SP', valor_nota: 100, imposto: 20.99, margem: 29.01 }, { id: 4, numero_pedido: '9004', data_venda: '2027-01-04', uf: 'SP', valor_nota: 100, imposto: 20.99, margem: 29.01 }], mudou = {}; let pediu = '';
    const original = global.fetch, _log = console.log; responder = async (u, o) => { if (o && o.method === 'PATCH') { mudou[/id=eq\.(\d+)/.exec(u)[1]] = JSON.parse(o.body); return { ok: true }; } pediu = u; const t = /data_venda=gte\.2027-01/.test(u) ? linhas : [{ id: 9, data_venda: '2026-12-10', uf: 'RJ', valor_nota: 100, imposto: 10, margem: 40 }]; return { ok: true, json: async () => t }; }; global.fetch = (...a) => responder(...a); console.log = () => {};
    const r = await require('../lib/imposto-cancelados').reaplicarImposto({ readJson: lerJson, path, CACHE_DIR: g, DEFAULT_ALIQ_BK: {}, histCache: {}, supaCfg: () => ({ url: 'http://supa.test', key: 'k' }) }, ['2027-01', '2026-12'], 'girassol-teste'); global.fetch = original; console.log = _log;
    assert.deepStrictEqual([mudou, r.atualizadas, r.erros], [{ 1: { imposto: 24.92, margem: 25.08 }, 2: { imposto: 20.99 }, 4: { imposto: 32.07, margem: 17.93 }, 9: { imposto: 15, margem: 35 } }, 4, 0], pediu); assert.match(pediu, /select=id,numero_pedido,data_venda,uf,valor_nota/); }

  /* ═══ E. a /config-fiscal ═══ */
  { const s = fs.readFileSync(path.join(RAIZ, 'lib/checkout/rotas-comuns.js'), 'utf8'), i = s.indexOf("    if ((method === 'GET' || method === 'POST') && p === PREFIXO + '/config-fiscal') {"), f = s.indexOf('    /* 08/11 (rotas comuns, passo 9b): /sku-info', i); assert.ok(i > 0 && f > i);
    const chama = async (metodo, corpo, disco) => { let resp = null; await new Function('PREFIXO', 'ALIQ_PADRAO', 'ALIQ_APURADOS', 'lerHistCache', 'validarSessao', 'lerChaveAdmin', 'ehAdmin', 'json', 'path', 'CACHE_DIR', 'readJson', 'writeJson', 'readBody', 'reaplicarImposto', 'console', 'require', 'return async (req, res, p, method, urlObj) => {\n' + s.slice(i, f) + '\n};')(
      '/x', {}, [], () => ({}), () => ({}), () => null, () => true, (r, c, b) => { resp = b; }, path, g, () => JSON.parse(JSON.stringify(disco.cfg)), (a, v) => { disco.cfg = v; }, async () => corpo, async () => {}, { log: () => {} }, (m) => require(path.join(RAIZ, 'lib/checkout', m)))({ headers: {} }, {}, '/x/config-fiscal', metodo, null); return resp; };
    const disco = { cfg: { aliquotas: { '2026-08': 14.9, '2026-11': 15, '2026-12': 15 }, taxas: {}, apuradas: ['2026-08', '2026-11'] } };
    const hoje = require('../lib/checkout/dia-venda-ml').diaSP(new Date().toISOString()); const veio = await chama('GET', null, disco); assert.deepStrictEqual([veio.presumido, veio.ipi_das_vendas], [I.criar(g).paraTela(hoje), I.criar(g).ipiParaTela(hoje)]); assert.ok(veio.ipi_das_vendas, 'a lista vem, mesmo vazia');
    await chama('POST', { aliquotas: { '2026-12': 15.1 }, apuradas: ['2026-12'] }, disco); assert.deepStrictEqual([disco.cfg.apuradas.slice().sort(), disco.cfg.aliquotas['2026-12']], [['2026-08', '2026-11', '2026-12'], 15.1], 'marcar dezembro não pode apagar as marcas dos outros meses do ano');
    await chama('POST', { aliquotas: { '2026-11': 15, '2026-12': 15.1 }, apuradas: ['2026-12'] }, disco); assert.deepStrictEqual(disco.cfg.apuradas.slice().sort(), ['2026-08', '2026-12'], 'o mês que o formulário mostrou e veio sem a marca perde a marca');
    await chama('POST', { aliquotas: {}, apuradas: [], taxas: { shopee: 20 } }, disco); assert.deepStrictEqual([disco.cfg.apuradas.slice().sort(), disco.cfg.taxas.shopee], [['2026-08', '2026-12'], 20], 'sem mês pra mostrar (o ano é todo do Presumido), salvar as taxas não apaga as marcas do ano passado (Codex #2699)'); }
  /* ═══ F. a venda de hoje ═══ */
  { const E = (x) => I.ufDoEnvio(x), P = (x) => I.ufDoPedido(x);
    assert.deepStrictEqual([E({ receiver_address: { state: { id: 'BR-RJ', name: 'Rio de Janeiro' } } }), E({ destination: { shipping_address: { state: { id: 'BR-PR' } } } }), E({ receiver_address: { state: { name: 'Bahia' } } }), E({}), E(null)], ['RJ', 'PR', null, null, null]);
    assert.deepStrictEqual([P({ transporte: { etiqueta: { uf: 'mg' } }, contato: { endereco: { uf: 'SP' } } }), P({ transporte: { endereco: { uf: 'BA' } } }), P({ contato: { endereco: { uf: 'SC' } } }), P({ contato: { endereco: { estado: 'GO' } } }), P({ cliente: { uf: 'PE' } }), P({ contato: { endereco: { uf: 'Brasil' } } }), P({}), P(null)], ['MG', 'BA', 'SC', 'GO', 'PE', null, null, null]);
    /* a pesca do ML: uma consulta que já existia, e só a sigla sai dela */
    const chamadas = []; responder = async (u) => { chamadas.push(u.replace('https://api.mercadolibre.com', '')); const j = /\/orders\//.test(u) ? { id: 1, status: 'paid', date_created: '2027-01-04T10:00:00.000-03:00', order_items: [{ quantity: 1, unit_price: 100, sale_fee: 14, item: { id: 'M' } }], shipping: { id: 77 } } : /\/shipments\/77$/.test(u) ? { logistic_type: 'cross_docking', receiver_address: { street_name: 'Rua Secreta', receiver_name: 'Fulano', state: { id: 'BR-RS' } }, shipping_option: {} } : null; return { ok: !!j, status: j ? 200 : 404, json: async () => j }; };
    const original = global.fetch; global.fetch = (...a) => responder(...a); const reg = await require('../lib/ml-pesca').pescarDadosML('2000019000000001', 'tk', async () => {}); global.fetch = original;
    assert.ok(reg && reg.uf === 'RS' && !/Secreta|Fulano/.test(JSON.stringify(reg)) && chamadas.filter((u) => /shipments\/77$/.test(u)).length === 1, JSON.stringify([reg, chamadas]));
    /* a coleta do dia, de produção */
    const disco = {}, dia = new Date().toISOString().slice(0, 10), _log = console.log, v = (id, n, loja) => ({ id, numero: id, numeroLoja: n, data: dia, total: 100, loja: { id: loja }, situacao: { id: 9 }, contato: { nome: 'x' } });
    const vs = require('../lib/checkout/vendas-dia').criarVendasSyncDaEmpresa('girassol', { mlTokenManager: () => ({ garantirTokenML: async () => 'tk' }), fetch: async () => ({ ok: false, status: 404, json: async () => null, text: async () => '' }), deps: () => ({ CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conf.json', LOJA_MKT: { 1: 'ml', 2: 'shopee' }, path, _vsy: {}, _inferCanal: () => 'outro', json: () => {}, _faseDireta: async () => {}, buscarDevolucoesML: async () => [], nfDoPedido: async () => null, magaluFreteProvisorio: async () => null, magaluFreteSkuGravar: () => {},
      readJson: (p, d0) => (p in disco ? JSON.parse(JSON.stringify(disco[p])) : d0), writeJson: (p, x) => { disco[p] = JSON.parse(JSON.stringify(x)); return true; },
      pescarDadosML: async (n) => ({ fee: 10, frete: 5, uf: n === '2000019000000001' ? 'RS' : 'AM', costs_ok: true, ship_ok: true }),
      blingGet: async (u) => { if (/^\/pedidos\/vendas\?/.test(u)) return { ok: true, data: { data: /pagina=1&/.test(u) ? [v(1, '2000019000000001', 1), v(2, '2000019000000002', 1), v(3, '27010ABC', 2)] : [] } }; const m = /^\/pedidos\/vendas\/(\d)$/.exec(u); return { ok: true, data: { data: m ? { id: +m[1], loja: { id: m[1] === '3' ? 2 : 1 }, itens: [{ codigo: 'A', quantidade: 1, valor: 100 }], taxas: {}, transporte: m[1] === '1' ? {} : { etiqueta: { uf: m[1] === '2' ? 'BA' : 'CE' } } } : [] } }; } }) });
    console.log = () => {}; await vs(); console.log = _log; const g1 = disco['/c/_vendas_dia.json']; assert.deepStrictEqual([1, 2, 3].map((i) => g1[i].uf), ['RS', 'BA', 'CE'], 'sem a etiqueta, o do envio do ML; com ela, o do Bling manda');
    /* bipada antes da etiqueta, a foto do pedido não tem o estado: a tela usa o da coleta do dia; o da foto manda quando existe (Codex #2699) */
    for (const emp of ['girassol', 'good', 'ambtotal']) { const h = T.telaDaEmpresa(emp), a = h.indexOf('function prepararVendas(){'), b = h.indexOf('\n/* 27/12 — A PEÇA EM GARANTIA', a); assert.ok(a > 0 && b > a);
      const d = [{ numero: 1, uf: null }, { numero: 2, uf: 'PR' }, { numero: 3 }]; new Function('DADOS', 'VENDAS', 'let SINT; const semTarifaRepetida = () => {};\n' + h.slice(a, b) + '\nprepararVendas();')(d, [{ numero: 1, uf: 'RJ' }, { numero: 2, uf: 'RJ' }, { numero: 3 }]); assert.deepStrictEqual(d.map((x) => x.uf || null), ['RJ', 'PR', null], emp); }
    assert.match(fs.readFileSync(path.join(RAIZ, 'lib/checkout/fabrica-rotas-painel.js'), 'utf8'), /ufDoPedido\(det\); if \(uf\) v\.uf = uf; \}[^\n]*\n\s*v\.det = 1; feitos\+\+;/); }

  _fim = true; console.log('ok — no Lucro Presumido cada venda desconta o imposto do estado do cliente, com a conta do DRE: histórico, lista, busca, cards e pedido com o mesmo número; o Simples segue com a alíquota do mês');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
