'use strict';
/* A promoção que ainda vai começar e não paga, e o preço de quem está em promoção (28/12/2026; lib/vendedor-simulacao, lib/ml-promocoes-proposta).
   O caso: o K5G entrou no "Anittaço" (começa em 05/01) a R$ 17,30 com o custo de 1 gancho; o custo certo chegou depois, e ninguém avisou. E a proposta "Sair da promoção e subir o preço" tinha um botão
   que só subia, e a conferência recusava. O dono, em 27/12: "se 1 anúncio tá participando de alguma promoção campanha, e eu tento subir o preço dele, acaba não me deixando".
   A · a entrada marcada que não paga vira proposta de sair · B · o botão de quem sobe o preço em promoção · C · sair e mudar, de ponta a ponta, pela tela */
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
process.env.ML_USER_ID_AMB = '1';
const LA = require('../lib/ml-anuncios-leitura'), PR = require('../lib/ml-promocoes-leitura'), V = require('../lib/vendedor-simulacao'), X = require('../lib/ml-promocoes-proposta'), E = require('../lib/ml-preco-envio'), CF = require('../lib/agente-preco-config');
const agora = Date.parse('2026-12-28T10:00:00-03:00'), ID = 'MLB10001', DIA = '2026-12-28', dirs = [], cent = (v) => Math.round(v * 100) / 100, nb = (t) => String(t).replace(/\u00a0/g, ' ');
const poe = (d, n, o) => { const a = path.join(d, n); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, typeof o === 'string' ? o : JSON.stringify(o)); }, readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } };
const tarifa = (p, flex) => { const fixa = flex && p < 79 ? 6.65 : 0; return { listing_type_id: 'gold_special', sale_fee_amount: cent(p * 0.115 + fixa), sale_fee_details: { percentage_fee: 11.5, fixed_fee: fixa } }; };
const promo = (id, status, preco, o) => Object.assign({ id, type: 'DEAL', name: id === 'P-MLB1' ? 'Anittaço' : 'Outra', status: status === 'started' ? 'started' : 'pending', start_date: status === 'started' ? '2026-12-20T03:00:00Z' : '2027-01-05T03:00:00Z', finish_date: '2027-01-18T20:00:00Z', anuncios: [{ id: ID, status, price: preco, original_price: 24.9 }] }, o);
/* o K5G: R$ 6,33 de custo, no Clássico, com Flex */
function pasta(o) {
  const x = Object.assign({ preco: 24.9, custo: 6.33, flex: true, criado: '2025-01-01', promos: [promo('P-MLB1', 'pending', 17.3)], lidas: [17.3] }, o), d = fs.mkdtempSync(path.join(os.tmpdir(), 'preco-promo-')), t = {}; dirs.push(d);
  const a = { id: ID, titulo: 'Kit 5 Ganchos', categoria: 'MLB1', tipo: 'gold_special', logistica: 'cross_docking', frete_gratis: false, flex: x.flex, foto: null, skus: ['K5G'], sem_sku: 0, estoque: 460, preco: x.preco, preco_cheio: x.cheio || null, criado_em: x.criado };
  for (const p of [x.preco].concat(x.lidas)) for (const l of ['cross_docking', 'self_service']) t[LA.chaveTarifa(Object.assign({}, a, { preco: p }), l)] = tarifa(p, l === 'self_service');
  poe(d, path.join(LA.PASTA, DIA + '.json'), { dia: DIA, lido_em: '2026-12-28T10:00:00Z', site: 'MLB', nivel: '5_green', anuncios: [a], tarifas: t, pesos: { K5G: { peso_g: 200, vendas: 3, de_acordo: 3, tabela: 'comum' } }, nao_lidos: [] });
  poe(d, '_custos.json', { K5G: { custo: x.custo } }); poe(d, '_config-fiscal.json', { aliquotas: { '2026-12': 10 }, flex: { ml: 12 } }); CF.gravarMinima(d, { empresa: 'ambtotal', pct: 20, rs: 0 });
  poe(d, path.join(PR.PASTA, DIA + '.json'), { dia: DIA, lido_em: '2026-12-28T10:00:00Z', promocoes: x.promos }); return d;
}
const ctx = (d, o) => Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora }, o), pensa = (d) => V.pensar(ctx(d)).propostas.filter((p) => p.tipo !== 'atacado'), roda = (d) => { V.rodar(ctx(d)); return d; }, linha = (d) => V.paraTela(ctx(d)).propostas.find((p) => p.tipo !== 'atacado');
/* o Mercado Livre: o anúncio, as promoções dele e o que se escreveu */
function ml(o) {
  const x = Object.assign({ preco: 19.9, promos: { 'P-MLB1': 'pending' } }, o), escritas = [], est = { price: x.preco, promos: Object.assign({}, x.promos) };
  const f = async (url, op) => { const u = new URL(url), m = (op && op.method) || 'GET', r = (status, c) => ({ status, json: async () => JSON.parse(JSON.stringify(c)) }), item = (id) => ({ id, status: est.promos[id], price: 17.3, original_price: est.price });
    if (m === 'GET' && /listing_prices/.test(u.pathname)) return r(200, tarifa(+u.searchParams.get('price'), u.searchParams.get('logistic_type') === 'self_service'));
    if (m === 'GET' && /^\/seller-promotions\/promotions\//.test(u.pathname)) { const id = u.pathname.split('/')[3]; return r(200, { results: est.promos[id] ? [Object.assign(item(id), { id: ID })] : [], paging: { total: 1 } }); }
    if (m === 'GET' && u.pathname === '/seller-promotions/items/' + ID) return r(200, Object.keys(est.promos).map((id) => Object.assign(item(id), { type: 'DEAL', name: 'Anittaço' })));
    if (m === 'GET' && u.pathname === '/items/' + ID) return r(200, { id: ID, status: 'active', price: est.price, original_price: null, listing_type_id: 'gold_special', variations: [], tags: [], shipping: { mode: 'me2', free_shipping: false, local_pick_up: false } });
    escritas.push([m, u.pathname, m === 'DELETE' ? u.searchParams.get('promotion_id') : JSON.parse(op.body)]); const y = x.escreve && x.escreve(m, est); if (y) return r(y, { message: 'nope' });
    if (m === 'DELETE') est.promos[u.searchParams.get('promotion_id')] = 'candidate'; else est.price = JSON.parse(op.body).price; return r(200, {}); };
  return Object.assign(f, { escritas, est });
}

(async () => {
  /* ═══ A ═══ */
  let p = pensa(pasta())[0]; assert.deepStrictEqual([p.chave, p.para, p.nivel, p.fazer], ['sair_promo|' + ID + '|P-MLB1', null, 'ruim', 'Sair da promoção "Anittaço" antes que ela comece']);
  assert.ok(/^Hoje, a R\$ 24,90: .*\nNa promoção "Anittaço", a R\$ 17,30: .*lucro de R\$ [\d,]+ \([\d,]+%\), abaixo da mínima de 20%\. No Flex, de R\$ -[\d,]+ a R\$ -[\d,]+\.\nCada venda no Flex vai dar prejuízo\. A promoção começa em 05\/01 e acaba em 18\/01\.$/.test(nb(p.motivo)), p.motivo);
  const um = (o) => { const l = pensa(pasta(o)); return l.length ? [l[0].tipo, l[0].nivel] : null; }, PIOR = { flex: false, promos: [promo('P-MLB1', 'pending', 14)], lidas: [14] };
  assert.deepStrictEqual([um({ custo: 1.27, flex: false }), um({ custo: 3, flex: false }), um({ flex: false }), um(PIOR)], [null, null, ['sair_promo', 'atencao'], ['sair_promo', 'ruim']], 'paga: quieto; abaixo da mínima: atenção; prejuízo: ruim');
  assert.ok(/\nCada venda vai dar prejuízo\./.test(pensa(pasta(PIOR))[0].motivo));
  /* o anúncio novo pode ficar abaixo da mínima; no prejuízo, em qualquer entrega, não */
  { const N = { criado: '2026-12-20' }; assert.deepStrictEqual([um(Object.assign({ flex: false }, N)), um(N), um(Object.assign({}, PIOR, N))], [null, ['sair_promo', 'ruim'], ['sair_promo', 'ruim']]); }
  /* o Flex que não se sabe não é prejuízo: quem paga na Coleta fica quieto; e a tarifa desse preço é perguntada na próxima leitura */
  assert.deepStrictEqual([um({ custo: 1.27, lidas: [] }), um({ lidas: [] })], [null, ['sair_promo', 'atencao']]); assert.ok(/No Flex, ainda não dá pra saber/.test(pensa(pasta({ lidas: [] }))[0].motivo));
  /* o que paga na Coleta e perde no Flex: a tarifa se pergunta mesmo sem proposta nenhuma, e aí ela aparece (Codex #2351) */
  { const d = pasta({ custo: 3, lidas: [] }), foto = path.join(d, LA.PASTA, DIA + '.json'), f = readJson(foto), pediu = []; assert.deepStrictEqual([pensa(d), V.pensar(ctx(d)).conferir], [[], [{ anuncio: ID, para: 17.3 }]]);
    /* a chamada é a da leitura dos anúncios: o mesmo texto de lá, pra não testar uma cópia */
    const chama = /propostas: (\(\) => \{ const s = V\.pensar\(ctx\); [^}]*\})/.exec(fs.readFileSync(require.resolve('../lib/ml-anuncios-leitura'), 'utf8'))[1], propostas = new Function('V', 'ctx', 'return ' + chama)(V, ctx(d));
    await require('../lib/ml-tarifas-do-preco-novo').completar({ foto: f, gravar: () => poe(d, path.join(LA.PASTA, DIA + '.json'), f), propostas, garantirTokenML: async () => 't', dorme: async () => {}, fetch: async (u) => { const q = new URL(u).searchParams; pediu.push(q.get('price')); return { status: 200, json: async () => tarifa(+q.get('price'), q.get('logistic_type') === 'self_service') }; } });
    assert.deepStrictEqual([pediu, pensa(d).map((q) => [q.tipo, q.nivel])], [['17.3', '17.3'], [['sair_promo', 'ruim']]]); assert.ok(!('conferir' in V.rodar(ctx(d)))); }
  /* a de subir sem preço que pague, ou presa noutra promoção que não se tira por aqui, não tem botão: a de sair não some dentro dela (Codex #2351) */
  { const q = linha(roda(pasta({ custo: 15 }))); assert.deepStrictEqual([q.tipo, q.promo_fazer, q.depois], ['sair_promo', { acao: 'sair', preco: null }, ['rever o preço']]);
    const w = linha(roda(pasta({ preco: 19.9, promos: [promo('P-MLB1', 'pending', 17.3), promo('P-MLB2', 'pending', 17.3, { type: 'VOLUME' })] }))); assert.deepStrictEqual([w.tipo, w.promo, w.promo_fazer], ['sair_promo', 'P-MLB1', { acao: 'sair', preco: null }]); }
  /* a que já acabou não conta; na que já está valendo quem decide é o preço de hoje */
  assert.strictEqual(um({ promos: [promo('P-MLB1', 'started', 17.3)] }), null);
  assert.strictEqual(um({ promos: [promo('P-MLB1', 'pending', 17.3, { finish_date: '2026-12-20T20:00:00Z' })] }), null);

  /* ═══ B ═══ a proposta de subir já sai da promoção: não vira duas */
  const S = { preco: 19.9 }, subir = (o) => linha(roda(pasta(Object.assign({}, S, o)))); p = subir(); const PARA = p.depois_muda; assert.ok(PARA > 19.9);
  assert.deepStrictEqual([p.tipo, p.para, p.mudar, p.promo_fazer, p.sai_de, p.depois], ['subir_preco', PARA, null, { acao: 'sair', preco: null, promo: 'P-MLB1' }, [{ promo: 'P-MLB1', nome: 'Anittaço', vai: true, da: true }], []]); assert.ok(/o botão tira ele dela e em seguida muda o preço\. O Mercado Livre pode não deixar entrar de novo.*\nNa promoção "Anittaço", a R\$ 17,30: .*\nCada venda no Flex vai dar prejuízo\./.test(nb(p.motivo)) && p.nivel === 'ruim', p.motivo);
  const b = (o) => { const q = subir(o); return [q.tipo, q.mudar, q.promo_fazer ? q.promo_fazer.promo : null, q.depois_muda || null]; };
  assert.deepStrictEqual([b({ promos: [] }), b({ promos: [promo('P-MLB1', 'started', 19.9)] }), b({ promos: [promo('P-MLB1', 'pending', 17.3, { type: 'VOLUME' })] }), b({ promos: [promo('P-MLB1', 'pending', 17.3), promo('P-MLB2', 'pending', 17.3)] })],
    [['subir_preco', PARA, null, null], ['subir_preco', null, 'P-MLB1', null], ['subir_preco', null, null, null], ['subir_preco', null, 'P-MLB1', PARA]], 'fora: muda; valendo: só sai; a que não se tira por aqui: sem botão');
  { const d = roda(pasta(S)); V.responder(ctx(d, { chave: p.chave, de: 19.9, para: p.para, resposta: 'nao', quem: 'd' })); assert.deepStrictEqual([linha(d).promo_fazer, linha(d).mudar], [undefined, null], 'discordou: sem botão'); }
  for (const env of ['ML_PRECO_ENVIO', 'ML_PROMOCOES_ENVIO']) { process.env[env] = 'desligada'; const q = subir(); assert.deepStrictEqual([q.mudar, q.promo_fazer || null], [null, null], env); delete process.env[env]; }
  { const d = roda(pasta(S)); fs.mkdirSync(path.join(d, require('../lib/ml-promocoes-envio').PASTA, '2026-12.jsonl'), { recursive: true }); assert.deepStrictEqual([linha(d).mudar, linha(d).promo_fazer || null], [null, null], 'sem saber se saiu, não há botão'); }
  /* a que já valia: ao sair, o preço volta pro cheio, e o da proposta não serve mais */
  { const d = roda(pasta({ preco: 19.9, promos: [promo('P-MLB1', 'started', 19.9)] })), g = ml({ promos: { 'P-MLB1': 'started' } }), c = X.comecar(ctx(d, { chave: linha(d).chave, de: 19.9, acao: 'sair', preco: null, fetch: g, garantirTokenML: async () => 't', dorme: async () => {}, pausaMs: 0, quem: 'd' })); assert.ok(c.ok, c.erro); await X._fim(c.envio); const q = linha(d);
    assert.deepStrictEqual([q.mudanca.resultado, q.mudar, q.promo_fazer || null, g.escritas.length], ['saiu', null, null, 1]); assert.ok(/voltou pro cheio: clique em Ler agora/.test(q.mudanca.motivo) && /o preço volta pro cheio/.test(q.motivo)); }

  /* ═══ C ═══ pela tela: um clique */
  const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1];
  async function tela(d, g) {
    const el = {}, ouve = {}, posts = [], com = (o) => ctx(d, Object.assign({ fetch: g, garantirTokenML: async () => 't', dorme: async () => {}, pausaMs: 0, quem: 'd' }, o)), geral = require('../lib/agentes-painel').montar(ctx(d, { env: {}, dias: 30 }));
    const serve = async (rota, m) => { const u = new URL('http://h' + rota), v = (k) => u.searchParams.get(k); if (m === 'POST') posts.push(u.pathname + (v('acao') ? ' ' + v('acao') : '') + (v('preco') ? ' ' + v('preco') : ''));
      const M = /promo-proposta/.test(u.pathname) ? X : /preco-mudar/.test(u.pathname) ? E : null; if (M) { const c = M.comecar(com({ chave: v('chave'), de: +v('de'), acao: v('acao'), preco: v('preco') ? +v('preco') : null })); if (!c.ok) return { ok: false, erro: c.erro }; await M._fim(c.envio); return { ok: true, envio: c.envio }; }
      if (/preco-envio/.test(u.pathname)) return Object.assign({ ok: true }, E.andamento(v('envio')) || X.andamento(v('envio')), { simulacao: V.paraTela(ctx(d)) }); return /fatura/.test(rota) ? { ok: true, disponivel: false, motivo: 'x' } : Object.assign({ ok: true }, geral); };
    const doc = { getElementById: (i) => el[i] || (el[i] = { value: '', innerHTML: '', addEventListener() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener: (t, fn) => { (ouve[t] = ouve[t] || []).push(fn); } };
    new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)(doc, { search: '', pathname: '/' }, {}, async (u, o) => { const c = u.replace(/^.*(?=\/agentes)/, ''), j = JSON.parse(JSON.stringify(await serve(c, o.method))); return { status: j.ok ? 200 : 409, json: async () => j }; }, (fn) => { setImmediate(fn); return 1; }, () => {});
    const folga = async () => { for (let i = 0; i < 400; i++) await new Promise((y) => setImmediate(y)); }, clica = async (o) => { for (const fn of ouve.click) fn({ target: { closest: () => Object.assign({ dataset: {} }, o) } }); await folga(); return nb(el.listaP ? el.listaP.innerHTML : ''); };
    await folga(); await clica({ dataset: { aba: 'propostas' } }); return { h: nb(el.vista.innerHTML), clica, posts };
  }
  const rs = (v) => 'R\\$ ' + v.toFixed(2).replace('.', ','), CH = 'subir_preco|' + ID + '|', SAIU = '/agentes-promo-proposta sair', MUDOU = '/agentes-preco-mudar ' + PARA;
  { const d = roda(pasta(S)), g = ml(), t = await tela(d, g); assert.ok(new RegExp('data-mudar="subir_preco\\|MLB10001\\|">Sair da promoção e mudar pra ' + rs(PARA) + '<').test(t.h), t.h.slice(0, 3000)); const h = await t.clica({ dataset: { mudar: CH } });
    assert.deepStrictEqual([t.posts, g.escritas], [[SAIU, MUDOU], [['DELETE', '/seller-promotions/items/' + ID, 'P-MLB1'], ['PUT', '/items/' + ID, { price: PARA }]]], h); assert.ok(new RegExp('✓ No Mercado Livre a ' + rs(PARA)).test(h) && !/Sair da promoção e mudar/.test(h) && /Voltar pra R\$ 19,90/.test(h) && linha(d).resposta === 'sim', h); }
  /* em duas: sai das duas, e então muda */
  { const g = ml({ promos: { 'P-MLB1': 'pending', 'P-MLB2': 'pending' } }), t = await tela(roda(pasta({ preco: 19.9, promos: [promo('P-MLB1', 'pending', 17.3), promo('P-MLB2', 'pending', 17.3)] })), g); await t.clica({ dataset: { mudar: CH } }); assert.deepStrictEqual([t.posts, g.escritas.map((x) => x[0] + ' ' + (x[2].price || x[2]))], [[SAIU, SAIU, MUDOU], ['DELETE P-MLB1', 'DELETE P-MLB2', 'PUT ' + PARA]]); }
  /* não saiu: não tenta o preço. Saiu e o preço não foi: a linha diz, e o botão passa a ser só o do preço */
  { const g = ml({ escreve: (m) => (m === 'DELETE' ? 400 : 0) }), t = await tela(roda(pasta(S)), g), h = await t.clica({ dataset: { mudar: CH } }); assert.deepStrictEqual([t.posts, g.escritas.length], [[SAIU], 1]); assert.ok(/Não mudou: o Mercado Livre recusou \(400: nope\)/.test(h) && />Sair da promoção e mudar/.test(h), h); }
  { const d = roda(pasta(S)), g = ml({ escreve: (m) => (m === 'PUT' ? 400 : 0) }), t = await tela(d, g), h = await t.clica({ dataset: { mudar: CH } }); assert.deepStrictEqual([t.posts, linha(d).mudanca.resultado], [[SAIU, MUDOU], 'recusado']); assert.ok(/Não mudou: o Mercado Livre recusou \(400: nope\)/.test(h) && new RegExp('>Mudar no ML pra ' + rs(PARA)).test(h) && !/Sair da promoção e mudar/.test(h), h); }
  /* a proposta de sair antes de começar, pela tela */
  { const g = ml({ preco: 24.9 }), t = await tela(roda(pasta()), g); assert.ok(/>Sair da promoção no ML</.test(t.h)); const h = await t.clica({ dataset: { mudar: 'sair_promo|' + ID + '|P-MLB1' } }); assert.deepStrictEqual([t.posts, g.escritas.length], [[SAIU], 1]); assert.ok(/↩ Fora da promoção no Mercado Livre\./.test(h) && !/>Sair da promoção no ML</.test(h), h); }

  for (const x of dirs) fs.rmSync(x, { recursive: true, force: true });
  console.log('ok — a promoção marcada que não paga vira proposta de sair antes de começar; e quem sobe o preço em promoção sai dela e muda no mesmo clique, parando se não saiu');
})().catch((e) => { console.error('FALHOU: ' + (e && e.stack || e)); process.exit(1); });
