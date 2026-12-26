'use strict';
/* ⚡ OFERTA RELÂMPAGO DO ML (26/12/2026). O dono, na LGH-MLB1000: "Pq nao deixa ativar pelo nosso site?" — ela pede também as unidades reservadas. Código de produção e um ML de mentira.
   A: a conferência e o envio com as unidades · B: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const E = require('../lib/ml-promocoes-envio'), M = require('../lib/ml-promocoes-margem'), LA = require('../lib/ml-anuncios-leitura'), PR = require('../lib/ml-promocoes-leitura'), CF = require('../lib/agente-preco-config');
const dirs = [], readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } }, poe = (d, a, o) => { a = path.join(d, a); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, JSON.stringify(o)); };
const agora = Date.parse('2026-12-26T10:00:00-03:00'), IDS = ['MLB10001', 'MLB10002'], L0 = 'LGH-MLB1000', cent = (v) => Math.round(v * 100) / 100;
const an = (id) => ({ id, titulo: 'T ' + id, categoria: 'MLB1', tipo: 'gold_pro', logistica: 'cross_docking', frete_gratis: true, flex: false, foto: null, skus: ['A'], sem_sku: 0, preco: 200, preco_cheio: null });
const tarifa = (p) => ({ listing_type_id: 'gold_pro', sale_fee_amount: cent(p * 0.16), sale_fee_details: { percentage_fee: 16, fixed_fee: 0 } }), la = (id, o) => Object.assign({ id, status: 'candidate', price: 0, original_price: 220, suggested_discounted_price: 180, min_discounted_price: 100, max_discounted_price: 190, stock: { min: 3, max: 8 } }, o);
function pasta() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'promo-raio-')); dirs.push(d);
  poe(d, path.join(LA.PASTA, '2026-12-26.json'), { dia: '2026-12-26', lido_em: '2026-12-26T05:00:00Z', site: 'MLB', nivel: '5_green', anuncios: IDS.map(an), tarifas: { [LA.chaveTarifa(an('x'))]: tarifa(200) }, pesos: { A: { peso_g: 1000, vendas: 3, de_acordo: 3, tabela: 'comum' } }, nao_lidos: [] });
  poe(d, '_custos.json', { A: { custo: 60 } }); poe(d, '_config-fiscal.json', { aliquotas: { '2026-12': 10 } }); CF.gravarMinima(d, { empresa: 'ambtotal', pct: 5, rs: 1 });
  poe(d, path.join(PR.PASTA, '2026-12-26.json'), { dia: '2026-12-26', lido_em: '2026-12-26T05:30:00Z', promocoes: [{ id: L0, type: 'LIGHTNING', anuncios: IDS.map((id) => la(id)) }] }); return d;
}
/* o ML; `fica` = o preço em que ele deixa a oferta */
function ml(fica, st) { const est = new Map(IDS.map((id) => [id, la(id, st === undefined ? {} : { stock: st })])), escritas = []; return Object.assign(async (url, op) => { const u = new URL(url), id = u.pathname.split('/').pop();
  if (op.method === 'GET') return { status: 200, json: async () => (/listing_prices/.test(u.pathname) ? tarifa(+u.searchParams.get('price')) : { results: [...est.values()].map((x) => Object.assign({}, x)), paging: { total: est.size } }) };
  escritas.push([op.method, u.pathname + u.search, op.body ? JSON.parse(op.body) : null]); Object.assign(est.get(id), op.method === 'POST' ? { status: 'pending', price: fica || JSON.parse(op.body).deal_price } : { status: 'candidate', price: 0 }); return { status: 200, json: async () => ({}) }; }, { est, escritas }); }
const base = (d, f, o) => Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, garantirTokenML: async () => 'tk', fetch: f, dorme: async () => {}, pausaMs: 0, agora, env: {}, promo: L0 }, o);
const revisa = async (d, f, un) => { const r = await M.revisar(base(d, f, { itens: [Object.assign({ anuncio: 'MLB10001', preco: 180 }, un == null ? {} : { unidades: un })] })); return { i: r.itens[0], g: E.guardar({ empresa: 'ambtotal', CACHE_DIR: d, acao: 'entrar', r, agora }) }; };
const manda = async (d, f, revisao) => { const c = E.comecar(base(d, f, { revisao, quem: 'diego' })); assert.ok(c.ok, c.erro); await E._fim(c.envio); return E.andamento(c.envio).itens[0]; };
(async () => {
  /* ═══ A ═══ */
  assert.deepStrictEqual([M.lerPedido('MLB10001:180:5,MLB10002:9.9'), M.lerPedido('MLB10001:180:0'), M.lerPedido('MLB10001:180:1.5'), M.lerPedido('MLB10001:180:')], [[{ anuncio: 'MLB10001', preco: 180, unidades: 5 }, { anuncio: 'MLB10002', preco: 9.9 }], null, null, null]);
  let d = pasta(), f = ml(); const lista = () => E.comEnvios(M.listar(base(d, f)), d); assert.deepStrictEqual(lista().itens.map((x) => x.unidades), [{ min: 3, max: 8 }, { min: 3, max: 8 }]);
  for (const [un, diz, st] of [[null, /falta dizer quantas unidades/], [2, /pelo menos 3 unidades/], [9, /no máximo 8 unidades/], [5, /não disse quantas unidades/, null]]) { const w = await revisa(d, ml(0, st), un); assert.ok(diz.test(w.i.impede.join('; ')) && !w.g.pode, un + ': ' + w.i.impede); }
  let w = await revisa(d, f, 5); assert.deepStrictEqual([w.i.impede, w.g.pode, f.escritas.length], [[], true, 0]); let a = await manda(d, f, w.g.revisao); assert.deepStrictEqual([a.resultado, a.motivo], ['confirmado', 'vai entrar quando a promoção começar']);
  assert.deepStrictEqual(f.escritas, [['POST', '/seller-promotions/items/MLB10001?app_version=v2', { promotion_type: 'LIGHTNING', deal_price: 180, stock: 5 }]], 'preço, unidades e o tipo, sem o número da promoção');
  { const x = lista(); assert.deepStrictEqual([x.itens.find((y) => y.anuncio === 'MLB10001').situacao, x.envios[0].unidades, E.jaDeuCerto(d, 'LIGHTNING'), E.jaDeuCerto(d, 'DEAL')], ['vai', 5, true, false]); }
  { const R = await M.revisarSaida(base(d, f, { itens: ['MLB10001'] })); a = await manda(d, f, E.guardar({ empresa: 'ambtotal', CACHE_DIR: d, acao: 'sair', r: R, agora }).revisao); assert.deepStrictEqual([a.resultado, f.escritas[1]], ['confirmado', ['DELETE', '/seller-promotions/items/MLB10001?app_version=v2&promotion_type=LIGHTNING', null]]); }
  /* o ML mudou a faixa entre o clique e o envio: não vai */
  { const f2 = ml(), w2 = await revisa(d, f2, 5); f2.est.get('MLB10001').stock = { min: 6, max: 8 }; a = await manda(d, f2, w2.g.revisao); assert.ok(a.resultado === 'nao_enviado' && /pelo menos 6/.test(a.motivo) && !f2.escritas.length); }
  /* o ML baixou mais por conta dele: entrou, no preço de lá. Mais caro que o enviado não é "feito" */
  for (const [preco, espera] of [[170, 'confirmado'], [185, 'nao_confirmado']]) { const d2 = pasta(), f2 = ml(preco); a = await manda(d2, f2, (await revisa(d2, f2, 5)).g.revisao); assert.deepStrictEqual([a.resultado, a.preco], [espera, espera === 'confirmado' ? 170 : 180]); }

  /* ═══ B ═══ */
  const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/agentes.html'), 'utf8'))[1], el = {}, linha = {}, ouve = {}, pediu = []; d = pasta(); f = ml();
  const LI = Object.assign(lista(), { ok: true, envia: true, varios: true, preco_livre: true }); LI.promocao.tipo_nome = require('../lib/agentes-painel').TIPOS.LIGHTNING; LI.itens[1].skus = ['B'];
  const doc = { getElementById: (i) => el[i] || (el[i] = { value: '', innerHTML: '', addEventListener() {} }), querySelector: (q) => { const m = /data-linha="(.+)"/.exec(q); return m ? linha[m[1]] || (linha[m[1]] = {}) : null; }, querySelectorAll: () => [], addEventListener: (t, fn) => { (ouve[t] = ouve[t] || []).push(fn); } };
  const geral = require('../lib/agentes-painel').montar({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora, env: {}, dias: 30 });
  new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)(doc, { search: '', pathname: '/' }, {}, async (u, o) => { pediu.push(o.method + ' ' + u.replace(/^.*(?=\/agentes)/, '')); return { status: 200, json: async () => JSON.parse(JSON.stringify(/revisar/.test(u) ? { ok: false, erro: 'x' } : /agentes-promo\?/.test(u) ? LI : /fatura/.test(u) ? { ok: true, disponivel: false } : Object.assign({ ok: true }, geral))) }; }, () => 1, () => {});
  const folga = async () => { for (let i = 0; i < 8; i++) await new Promise((y) => setImmediate(y)); }, clica = async (o) => { for (const fn of ouve.click) fn({ target: { closest: (s) => (s === 'button' ? Object.assign({ dataset: {} }, o) : null) } }); await folga(); return el.vista.innerHTML; }, digita = (un, v) => { for (const fn of ouve.input) fn({ target: { dataset: { un }, value: v } }); }, revisoes = () => pediu.filter((x) => /revisar/.test(x)).map((x) => x.split('itens=')[1]);
  await folga(); await clica({ dataset: { aba: 'promocoes' } }); const h = await clica({ dataset: { promo: L0 } });
  assert.ok(/<b>Oferta relâmpago<\/b>/.test(h) && !h.includes('>LGH-MLB1000<') && /data-un="MLB10001" value="3"/.test(h) && /un\., de 3 a 8</.test(h) && />ATIVAR</.test(h) && /quando elas acabam a oferta acaba/.test(h), 'o campo já vem com o mínimo do ML');
  await clica({ dataset: { liga: 'MLB10001' } }); digita('MLB10001', '6'); await clica({ dataset: { liga: 'MLB10001' } }); assert.deepStrictEqual(revisoes(), ['MLB10001:180:3', 'MLB10001:180:6']);
  for (const ruim of ['', '2', '9', '4,5', 'x']) { digita('MLB10001', ruim); await clica({ dataset: { liga: 'MLB10001' } }); assert.ok(revisoes().length === 2 && /Escreva quantas unidades reservar, de 3 a 8\./.test(linha.MLB10001.innerHTML), ruim); }
  for (const x of dirs) fs.rmSync(x, { recursive: true, force: true }); console.log('ok — a oferta relâmpago: vai com as unidades que ele reservou, dentro da faixa do ML, e o preço que ficou é dito'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
