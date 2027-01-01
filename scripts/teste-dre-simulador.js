'use strict';
/* AS VENDAS DE 90 DIAS COM O IMPOSTO DO LUCRO PRESUMIDO (01/01/2027 — P8 de docs/NORTE-DRE-PRESUMIDO.md), com o código de produção de ponta a ponta: o histórico (Supabase
   simulado) soma, a rota do DRE pede e a tela mostra. Números inventados. A venda de R$ 100 em SP, custo 40, tarifa 12, imposto de 10: deixou 38. Com o imposto de janeiro
   (18% + 3,65% sobre os 82 = R$ 20,99) deixa 27,01; com o de março (T3 do pedido do dono: sobram 74,208 de cada 100, imposto de R$ 25,79) deixa 22,21. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-')); process.env.TIKTOK_CACHE_DIR = TMP; process.env.ADMIN_KEY = 'chave-teste'; process.on('exit', () => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* já foi */ } });
let base = [], pedidosAoBanco = [], falha = false;
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (u) => { const q = new URL(u).searchParams, o = Number(q.get('offset')) || 0; pedidosAoBanco.push(q.getAll('data_venda').join()); if (falha) return { ok: false, status: 500, json: async () => ({}), text: async () => 'x' }; const p = base.slice(o, o + 1000); return { ok: true, status: 200, json: async () => p, text: async () => JSON.stringify(p) }; } };
const { rotasHistorico } = require('../lib/checkout/historico'), DC = require('../lib/dre-config'), DT = require('../lib/dre-tributos'), UF = require('../lib/dre-uf'), SI = require('../lib/dre-simulador');
const lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
let n = 0; const venda = (o) => Object.assign({ numero_pedido: String(++n), numero_loja: 'L' + n, canal: 'ml', data_venda: '2026-12-10', sku: 'A', descricao: 'Martelo', quantidade: 1, uf: 'SP', valor_produto: 100, valor_nota: 100, custo: 40, comissao: 12, frete_vendedor: 0, imposto: 10, margem: 38, comissao_fonte: 'real', frete_fonte: 'real' }, o || {});
const CFG = Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }] });
function loja(config, hoje) {
  const d = fs.mkdtempSync(path.join(TMP, 'c-')); fs.writeFileSync(path.join(d, '_custos.json'), '{}'); fs.writeFileSync(path.join(d, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-10': 10, '2026-11': 10, '2026-12': 10 } }));
  if (config) { const s = DC.salvar(DC.arquivo(d), { revisao: 0, config }, 'chefe'); assert.ok(s.ok, s.erro); }
  const h = rotasHistorico({ empresa: 'girassol', modulo: 'g', validarSessao: () => null, supaCfg: () => ({ url: 'http://supa.test', key: 'k' }), CACHE_DIR: d, CONFERIDOS_FILE: path.join(d, 'x.json'), readJson: lerJson, writeJson: () => {}, ehAdmin: () => true, blingGet: async () => ({}), nfDoPedido: async () => null, detalhePedido: async () => null, sleep: async () => {}, PAUSA_MS: 0, json: (res, st, b) => { res.corpo = b; res.status = st; }, histCache: {}, DEFAULT_ALIQ_BK: {}, aoPublicarSkusSemCusto: () => { throw new Error('a simulação é só leitura'); } });
  const chamadas = [], chamar = async (m, u) => { chamadas.push(u); const r = {}; await h({ method: m, headers: { 'x-admin-key': 'chave-teste' }, url: u }, r, new URL('http://x' + u)); return JSON.parse(JSON.stringify(r)); };
  const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, c) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(c)); }, readBody: async () => ({}), validarSessao: (c) => c, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }, souAdmin: (q) => q === 'chefe', CACHE_DIR: d, ligado: true, cnpjDaEmpresa: () => '11222333000181', chamar, agora: () => Date.parse((hoje || '2027-01-01') + 'T15:00:00Z') });
  const pede = async (u, quem) => { const res = { writeHead: (st) => { res.st = st; }, end: (b) => { res.fim = b; }, setHeader: () => {} }; await rota({ headers: { cookie: quem || 'chefe', host: 'x' } }, res, new URL('http://x/g' + u), 'GET'); return res; };
  return { d, chamar, chamadas, pede };
}
const acha = (l, id) => l.find((x) => x.id === id);

(async () => {
  /* ═══ 1. a conta, pelo histórico de verdade ═══ */
  base = [venda(), venda({ sku: 'B', descricao: 'Escada', custo: 70, margem: 8, uf: 'BA', canal: 'shopee' }), venda({ uf: null }), venda({ sku: 'C', custo: null, margem: null }), venda({ data_venda: '2027-01-01', imposto: 20.99, margem: 27.01 })];
  const L = loja(CFG, '2027-01-02'); let r = await L.pede('/dre-simulador-ler'), c = r.corpo; assert.strictEqual(r.st, 200, JSON.stringify(c));
  assert.deepStrictEqual([c.ano, c.de, c.ate, c.periodos.map((p) => [p.de, p.ate]), c.cortado, c.sem_estado, c.fora, c.estimado], [2027, '2026-10-04', '2027-01-01', [['2027-01', '2027-02'], ['2027-03', '2027-12']], false, 1, { pedidos: 1, faturamento: 100 }, false]);
  assert.strictEqual(L.chamadas[0], '/g/historico-longo?de=2026-10-04&ate=2027-01-01&so_leitura=1&simular=2027-02-28,2027-12-31', '90 dias até ontem, com o imposto do último dia de cada período');
  /* o produto A: 38 + 38 + 27,01 → três vendas de R$ 100 em SP (uma sem o estado: usa o de SP) */
  assert.deepStrictEqual(acha(c.skus, 'A'), { id: 'A', desc: 'Martelo', mar: 103.01, un: 3, fat: 300, sim: [81.03, 66.63] }); assert.ok(!acha(c.skus, 'C'), 'sem custo, sem margem: fora das duas contas');
  /* o B, na BA (20,5%): jan 79,5 − 3,65% = 76,598 → 18 − 23,402; março: 79,5 ÷ 1,105 = 71,946 → 18 − 28,054 */
  assert.deepStrictEqual(acha(c.skus, 'B'), { id: 'B', desc: 'Escada', mar: 8, un: 1, fat: 100, sim: [-5.4, -10.05] }); assert.deepStrictEqual(acha(c.canais, 'shopee').sim, [-5.4, -10.05]); assert.deepStrictEqual(c.ufs.map((x) => [x.id, x.fat]), [['SP', 200], ['BA', 100], ['—', 100]]);
  assert.deepStrictEqual([c.total.fat, c.total.mar, c.total.sim], [400, 111.01, [75.63, 56.58]]); for (const g of ['canais', 'ufs', 'skus']) for (const i of [0, 1]) assert.ok(Math.abs(c[g].reduce((s, x) => s + x.sim[i], 0) - c.total.sim[i]) < 0.03, g + ' soma o total');
  assert.deepStrictEqual(c.periodos.map((p) => p.lucro), [[2.28, 3.08], [2.28, 3.08]], 'IRPJ e CSLL: 8% × 15% + 12% × 9%; com o adicional, mais 0,8%');
  /* o dashboard não muda, não recebe a simulação e não usa a resposta guardada dela (nem ela a dele) */
  const dash = (await L.chamar('GET', '/g/historico-longo?de=2026-10-04&ate=2027-01-01&so_leitura=1')).corpo; assert.ok(!('simulacao' in dash) && !dash.cache); assert.deepStrictEqual([dash.totais.margem, dash.totais.faturamento], [111.01, 500]); assert.ok((await L.chamar('GET', L.chamadas[0])).corpo.cache, 'a 2ª leitura sai do guardado');
  for (const q of ['x', '2027-02-28,', '2027-2-28', '2027-02-28;2027-12-31', Array(13).fill('2027-02-28').join(',')]) assert.strictEqual((await L.chamar('GET', '/g/historico-longo?de=2026-10-04&ate=2027-01-01&simular=' + q)).status, 400, q);
  /* a venda que já teve o imposto de janeiro não muda de margem com ele, por mais que sejam (Codex #2783) */
  { base = Array.from({ length: 300 }, () => venda({ data_venda: '2027-01-01', imposto: 20.99, margem: 0, custo: 67.01 })); const x = (await loja(CFG, '2027-01-02').pede('/dre-simulador-ler')).corpo; assert.deepStrictEqual([x.total.mar, x.total.sim], [0, [0, -1440]]); for (const g of [x.skus[0], x.canais[0], x.ufs[0]]) assert.deepStrictEqual(g.sim, [0, -1440]); }

  /* ═══ 2. os acertos do histórico valem pra simulação: a tarifa do TikTok (que vem do extrato) e o frete previsto ═══ */
  { base = [venda({ canal: 'tiktok', numero_loja: 'TK1' })]; fs.writeFileSync(path.join(TMP, '_tiktok_financeiro_girassol.json'), JSON.stringify({ pedidos: { TK1: { receita: 100, tarifa_total: -20, repasse: 80 } } }));
    const T = loja(CFG), x = (await T.pede('/dre-simulador-ler')).corpo, d = (await T.chamar('GET', '/g/historico-longo?de=2026-10-03&ate=2026-12-31&so_leitura=1')).corpo; assert.strictEqual(x.total.mar, d.totais.margem); assert.ok(d.totais.margem < 38, 'o extrato mudou a margem (' + d.totais.margem + ')'); const q = (v) => Math.round((d.totais.margem + 10 - v) * 100) / 100; for (const g of [x.total, x.skus[0], x.canais[0], x.ufs[0]]) assert.deepStrictEqual([g.mar, g.sim], [d.totais.margem, [q(20.99), q(25.79)]]); }
  /* a da Magalu sem o frete gravado: a margem dela só nasce no fim da leitura, com o frete previsto — e aí entra na simulação; sem previsão, fica fora das duas */
  for (const previsto of [true, false]) {
    base = [venda({ canal: 'magalu', sku: 'M1', frete_vendedor: null, frete_fonte: 'ausente', margem: null }), venda()]; const M = loja(CFG); if (previsto) fs.writeFileSync(path.join(M.d, '_magalu_frete_sku.json'), JSON.stringify({ M1: { soma: 20, n: 1, media: 20 } }));
    const x = (await M.pede('/dre-simulador-ler')).corpo, d = (await M.chamar('GET', '/g/historico-longo?de=2026-10-03&ate=2026-12-31&so_leitura=1')).corpo, m = acha(x.canais, 'magalu'); assert.strictEqual(x.total.mar, d.totais.margem); assert.strictEqual(x.total.un, previsto ? 2 : 1);
    if (!previsto) { assert.ok(!m); assert.strictEqual(x.fora.pedidos, 1); continue; } assert.ok(d.canais.magalu.fre > 0); assert.strictEqual(m.mar, d.canais.magalu.mar); const q = (v) => Math.round((m.mar + 10 - v) * 100) / 100; for (const g of [m, acha(x.skus, 'M1')]) assert.deepStrictEqual(g.sim, [q(20.99), q(25.79)]);
  }

  /* ═══ 3. a peça sozinha ═══ */
  { const p = SI.criar({ dias: ['2027-02-28'], imposto: () => ({ pct: 20 }) }), a = p.linha({ sku: 'A', canal: 'ml', uf: 'SP', q: 2, vp: 90, vn: 100, im: 10 }); p.linha({ sku: 'Z', canal: 'ml', uf: 'SP', q: 1, vp: 50, vn: 50, im: 5 }); p.entrou(a, false); const e = { total: 30, canais: [{ id: 'ml', mar: 30 }, { id: 'vazio', mar: 0 }], ufs: [{ id: 'SP', mar: 30 }], skus: [{ id: 'A', mar: null }, { id: 'Z', mar: 7 }] }, s = p.resultado(e);
    assert.deepStrictEqual([s.total, s.canais.map((x) => x.id), s.skus], [{ id: '', mar: 30, un: 2, fat: 100, sim: [20] }, ['ml'], []], 'a que não entrou não conta; o produto sem margem não vem'); p.entrou(a, true); assert.deepStrictEqual(p.resultado(Object.assign(e, { skus: [{ id: 'A', mar: 30 }] })).skus[0], { id: 'A', mar: 30, un: 2, fat: 90, sim: [20] }, 'no produto, o valor dos produtos, como no dashboard'); }
  for (const [volta, diz] of [[{ pct: null, motivo: 'falta o percentual: CBS' }, /falta o percentual: CBS/], [null, /em 02\/2027 a empresa não está no Lucro Presumido/]]) { const p = SI.criar({ dias: ['2027-02-28'], imposto: () => volta }); p.entrou(p.linha({ sku: 'A', canal: 'ml', uf: 'SP', q: 1, vp: 1, vn: 1, im: 0 }), true); assert.match(p.resultado({ total: 0, canais: [], ufs: [], skus: [] }).erro, diz); }
  assert.strictEqual(SI.montar({ corpo: { totais: {} }, periodos: [] }).ok, false); assert.strictEqual(SI.montar({ corpo: null, periodos: [] }).ok, false); assert.match(SI.montar({ corpo: { totais: {}, simulacao: { erro: 'z' } }, periodos: [] }).erro, /não saiu: z/);

  /* ═══ 4. quem pode, e o que não dá pra calcular é dito ═══ */
  assert.strictEqual((await L.pede('/dre-simulador-ler', 'zé')).st, 404);
  { const S = loja(Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }] })), x = await S.pede('/dre-simulador-ler'); assert.deepStrictEqual([x.st, x.corpo.periodos, S.chamadas.length], [200, [], 0], 'no Simples nem se lê o histórico'); }
  { falha = true; const x = await loja(CFG).pede('/dre-simulador-ler'); falha = false; assert.strictEqual(x.st, 502); assert.match(x.corpo.erro, /não li as vendas/); }
  { const F = loja(CFG), t = DT.ler(DT.arquivo(F.d)); assert.ok(t.ok); fs.writeFileSync(UF.arquivo(F.d), '{'); base = [venda()]; const x = await F.pede('/dre-simulador-ler'); assert.strictEqual(x.st, 502); assert.match(x.corpo.erro, /o imposto não saiu/); }

  /* ═══ 5. a tela ═══ */
  const html = require('../lib/checkout/painel/dre-venda').renderizar({ LOGO: '/l', PREFIXO: '/g', NOME: 'G' });
  const abre = async (loja_) => {
    const els = {}, ouve = {}, el = (id) => els[id] || (els[id] = { id, textContent: '', innerHTML: '', className: '', value: { preco: '100,00', importado: '1', ordem: 'perde' }[id] || '', hidden: /id="(vendas|filtros|vista)"/.test('id="' + id + '"'), checked: false, style: {}, setAttribute() {} });
    const botoes = [...html.matchAll(/<button type="button" data-(modo|por)="(\w+)" aria-pressed="(\w+)"/g)].map((m) => ({ dataset: { [m[1]]: m[2] }, ap: m[3], setAttribute(k, v) { this.ap = v; } }));
    new Function('document', 'window', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>')))({ getElementById: el, addEventListener: (t, f) => (ouve[t] = ouve[t] || []).push(f), querySelectorAll: (s) => { const m = /data-(\w+)\]/.exec(s); return m ? botoes.filter((b) => m[1] in b.dataset) : []; } }, {}, { search: '', pathname: '/g' }, { replaceState() {} }, async (u) => { const x = await loja_.pede(u.slice(2)); return { ok: x.st === 200, status: x.st, json: async () => x.corpo }; }, (f) => { f(); return 1; }, () => {});
    const espera = async () => { for (let i = 0; i < 200; i++) await new Promise((k) => setImmediate(k)); }; await espera();
    return { els, botoes, toca: async (dataset) => { for (const f of ouve.click) f({ target: { closest: (s) => (Object.keys(dataset).some((k) => s.includes('data-' + k)) ? { dataset } : null) } }); await espera(); }, digita: async () => { for (const f of ouve.input) f({}); await espera(); } };
  };
  base = [venda(), venda({ sku: 'B<i>', descricao: 'Escada <b>', custo: 70, margem: 8, uf: 'BA', canal: 'shopee' }), venda({ sku: 'D', descricao: 'Alicate', custo: 20, margem: 58 }), venda({ sku: 'E', descricao: 'Prego', custo: 95, margem: -17 }), venda({ sku: 'C', custo: null, margem: null, uf: null })];
  const t = await abre(loja(CFG)); assert.strictEqual(t.els.vista.hidden, false); assert.ok(!t.els.tabela, 'abre em Uma venda, sem ler o histórico');
  await t.toca({ modo: 'vendas' }); let tab = t.els.tabela.innerHTML; assert.deepStrictEqual([t.els.vista.hidden, t.els.barra.hidden, t.els.filtros.hidden, t.els.vendas.hidden, t.els.msg.textContent], [true, true, false, false, '']);
  assert.match(tab, /<span class="un">Vendeu<\/span><span class="n">Como foi<\/span><span class="n">Com jan–fev<\/span><span class="n">Com mar–dez<\/span>/); assert.match(tab, /Todas as vendas<\/span><span class="un">R\$ 400<\/span><span class="n"><span class="">21,8%<\/span><small>R\$ 87<\/small>/);
  assert.match(tab, /B&lt;i&gt;<small>Escada &lt;b&gt;<\/small><\/span><span class="un">R\$ 100<\/span><span class="n"><span class="">8,0%<\/span><small>R\$ 8<\/small><\/span><span class="n"><span class="pior">−5,4%<\/span><small>−R\$ 5<\/small>/); assert.ok(!/<i>|<b>/.test(tab)); assert.match(t.els['virou-t'].textContent, /Viram prejuízo \(1\)/, 'o E já dava prejuízo: não conta');
  const ordem = () => [...t.els.tabela.innerHTML.matchAll(/class="nome">([^<]+)/g)].map((m) => m[1]).slice(1); assert.strictEqual(ordem()[0], 'B&lt;i&gt;', 'quem perde mais, primeiro');
  for (const [o, l] of [['az', ['A', 'B&lt;i&gt;', 'D', 'E']], ['menor', ['E', 'B&lt;i&gt;', 'A', 'D']]]) { t.els.ordem.value = o; await t.digita(); assert.deepStrictEqual(ordem(), l, o); }
  t.els.busca.value = 'alic'; await t.digita(); assert.deepStrictEqual(ordem(), ['D'], 'acha pelo nome'); t.els.busca.value = 'zzz'; await t.digita(); assert.match(t.els.tabela.innerHTML, /Nenhum produto assim/); t.els.busca.value = ''; t.els.virou.checked = true; await t.digita(); assert.deepStrictEqual(ordem(), ['B&lt;i&gt;']);
  await t.toca({ por: 'canais' }); assert.deepStrictEqual([ordem().sort(), t.els.busca.hidden], [['Mercado Livre', 'Shopee'], true], 'por canal, o filtro de produto não esconde nada'); await t.toca({ por: 'ufs' }); assert.deepStrictEqual(ordem().sort(), ['BA', 'SP']);
  const av = t.els.avisos.textContent; for (const re of [/03\/10\/2026 a 31\/12\/2026/, /IRPJ e a CSLL \(2,28% a 3,08% da venda\)/, /INSS da folha/, /crédito da compra/, /Fora da conta: 1 pedido \(R\$ 100\) sem custo ou sem tarifa/, /1 pedido sem o estado do cliente usa o imposto de SP/]) assert.match(av, re);
  await t.toca({ modo: 'uma' }); assert.deepStrictEqual([t.els.vendas.hidden, t.els.vista.hidden, t.els.barra.hidden, t.els.filtros.hidden], [true, false, false, true]);
  { base = Array.from({ length: 70 }, (_, i) => venda({ sku: 'S' + i })); const m = await abre(loja(CFG)); await m.toca({ modo: 'vendas' }); assert.match(m.els.tabela.innerHTML, /Mostrar mais \(10\)/); await m.toca({ mais: '1' }); assert.ok(!/Mostrar mais/.test(m.els.tabela.innerHTML)); }
  { base = []; const m = await abre(loja(CFG)); await m.toca({ modo: 'vendas' }); assert.match(m.els.msg.textContent, /Nenhuma venda com margem/); falha = true; const f = await abre(loja(CFG)); await f.toca({ modo: 'vendas' }); falha = false; assert.match(f.els.msg.textContent, /Não calculou: não li as vendas/); const s = await abre(loja()); await s.toca({ modo: 'vendas' }); assert.match(s.els.msg.textContent, /não tem esse regime/); }
  console.log('ok — as vendas de 90 dias com o imposto de cada período: a conta pelo histórico, os acertos dele, a rota e a tela');
})().catch((e) => { console.error(e); process.exit(1); });
