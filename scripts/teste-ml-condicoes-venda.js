'use strict';
/* 01/01/2027 — AS CONDIÇÕES DE VENDA DE UM ANÚNCIO, com o código de produção. O dono, na tela do ML com a luminária "PERDENDO" e o "Preço para ganhar R$ 164": "Vc não consegue espelhar isso não pra dentro do nosso
   ap?" e "às vezes é briga com meu próprio anúncio no clássico x premium... não? tem q ver isso".
   A: a disputa do catálogo · B: os preços com o lucro, só lendo · C: a rota · D: o quadro na tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const CV = require('../lib/ml-condicoes-venda'), L = require('../lib/ml-anuncios-leitura'), PM = require('../lib/ml-promocoes-margem');
const agora = Date.parse('2027-01-01T12:00:00-03:00'), dia = '2027-01-01', dirs = [], readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } }, poe = (d, n, o) => { const a = path.join(d, n); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, JSON.stringify(o)); };
const A = 'MLB7848987456', B = 'MLB6585812106', C = 'MLB7916003840', FORA = 'MLB9999999999', tar = (p) => ({ listing_type_id: 'gold_pro', sale_fee_amount: Math.round(p * 16.5) / 100, sale_fee_details: { percentage_fee: 16.5, fixed_fee: 0 } });
const an = (id, sku, preco, o) => Object.assign({ id, titulo: 'Luminária <' + id + '>', foto: null, categoria: 'MLB1', tipo: 'gold_pro', logistica: 'cross_docking', frete_gratis: true, flex: true, skus: [sku], sem_sku: 0, estoque: 2535, preco, preco_cheio: null }, o);
function pasta(o) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cond-')); dirs.push(d); const anuncios = [an(A, '3933398010054', 177.9), an(B, '3933398010054', 177.9, { tipo: 'gold_special' }), an(C, 'FL', 137)], tarifas = {};
  for (const a of anuncios) for (const g of [undefined, 'self_service']) tarifas[L.chaveTarifa(a, g)] = tar(a.preco);
  poe(d, L.PASTA + '/' + dia + '.json', { dia, lido_em: new Date(agora - 3600000).toISOString(), site: 'MLB', nivel: '5_green', anuncios, tarifas, pesos: { 3933398010054: { peso_g: 2000, vendas: 3, de_acordo: 3, tabela: 'comum' }, FL: { peso_g: 2000, vendas: 3, de_acordo: 3, tabela: 'comum' } }, nao_lidos: [], atacado: { [A]: [{ min: 2, preco: 174.16, conferido: true }], [B]: [], [C]: [] }, recomendado: {} });
  poe(d, '_custos.json', Object.assign({ 3933398010054: { custo: 33.82 }, FL: { custo: 30 } }, o && o.custos)); poe(d, '_config-fiscal.json', { aliquotas: { '2027-01': 10 } }); return d;
}
const disp = (o) => Object.assign({ item_id: A, current_price: 177.9, currency_id: 'BRL', price_to_win: 164, status: 'competing', boosts: [{ id: 'fulfillment', status: 'opportunity', description: 'Envio Full' }, { id: 'free_installments', status: 'boosted', description: 'Parcelado' }], reason: [], winner: { item_id: FORA, price: 164, currency_id: 'BRL' } }, o);
/* o ML: só GET; `x.disputa` é a resposta do price_to_win, `x.st` o status dela; `x.semTarifa` a tarifa não vem */
function ml(x) { const pediu = []; const f = async (url, op) => { assert.strictEqual(op.method, 'GET', 'só lê'); assert.strictEqual(op.headers.Authorization, 'Bearer tk-secreto'); const u = new URL(url); pediu.push(u.pathname + u.search); if (/price_to_win/.test(url)) { if (x.cai) throw new Error('ECONNRESET'); return { status: x.st || 200, json: async () => x.disputa }; } assert.ok(/listing_prices/.test(url), url); return x.semTarifa ? { status: 500, json: async () => ({}) } : { status: 200, json: async () => tar(+u.searchParams.get('price')) }; }; return Object.assign(f, { pediu }); }
const op = (d, f, o) => Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, env: {}, anuncio: A, garantirTokenML: async () => 'tk-secreto', fetch: f, dorme: async () => {}, pausaMs: 0, agora }, o);

(async () => {
  /* ═══ A ═══ */
  const meus = new Map([an(A, 'x', 1), an(B, 'x', 1, { tipo: 'gold_special' })].map((a) => [a.id, a])), d1 = (o) => CV.disputaDe(disp(o), A, meus);
  assert.deepStrictEqual(d1(), { situacao: 'perdendo', preco_hoje: 177.9, preco_pra_ganhar: 164, quem: { meu: false, anuncio: FORA, tipo: null, preco: 164 }, faltam: ['Envio Full'], motivos: [] });
  assert.deepStrictEqual(d1({ winner: { item_id: B, price: 170 } }).quem, { meu: true, anuncio: B, tipo: 'Clássico', preco: 170 }, 'quem ganha é o outro anúncio da própria loja');
  assert.deepStrictEqual([d1({ winner: { item_id: A, price: 170 } }).quem, d1({ winner: null }).quem, d1({ winner: { item_id: 'x' } }).quem], [null, null, null]);
  for (const [s, diz] of [['winning', 'ganhando'], ['sharing_first_place', 'dividindo'], ['listed', 'nao_compete']]) assert.strictEqual(d1({ status: s }).situacao, diz);
  for (const ruim of [null, 'x', {}, disp({ status: 'novo' }), disp({ status: 'constructor' }), disp({ item_id: B }), disp({ currency_id: 'USD' })]) assert.strictEqual(CV.disputaDe(ruim, A, meus), null, 'o que não se entende não vira situação'); assert.strictEqual(d1({ price_to_win: null }).preco_pra_ganhar, null);

  /* ═══ B ═══ a mesma conta da aba Promoções, com a tarifa perguntada naquele preço */
  let d = pasta(), f = ml({ disputa: disp() }), r = await CV.ler(op(d, f)); const conta = (p) => PM.preparar({ empresa: 'ambtotal', CACHE_DIR: d, readJson, env: {}, agora }).conta(A, p);
  assert.deepStrictEqual(r.precos.map((x) => [x.qual, x.preco, x.ok, x.calculada]), [['hoje', 177.9, true, false], ['ganhar', 164, true, false]]); assert.strictEqual(r.precos[0].sobra, conta(177.9).sobra); assert.strictEqual(r.precos[1].tarifa, 27.06); assert.ok(r.precos[1].sobra < r.precos[0].sobra && r.precos[1].flex && r.precos[1].frete > 0);
  assert.deepStrictEqual([r.irmaos, r.sku, r.tipo, r.atacado.length], [[{ anuncio: B, tipo: 'Clássico', preco: 177.9 }], '3933398010054', 'Premium', 1]); assert.strictEqual(f.pediu.filter((x) => /price_to_win\?version=v2$/.test(x)).length, 1); assert.ok(f.pediu.every((x) => /price_to_win|price=164/.test(x)), 'a tarifa de hoje já está na leitura: ' + f.pediu);
  assert.ok(!fs.readFileSync(path.join(d, L.PASTA, dia + '.json'), 'utf8').includes('27.06'), 'não grava na foto');
  /* testar outro preço, em seguida: a disputa não é perguntada de novo; um minuto depois, é */
  f = ml({ disputa: disp({ status: 'winning' }) }); r = await CV.ler(op(d, f, { valor: 170 })); assert.deepStrictEqual([r.precos.map((x) => [x.qual, x.preco]), r.disputa.situacao, f.pediu.some((x) => /price_to_win/.test(x))], [[['hoje', 177.9], ['ganhar', 164], ['outro', 170]], 'perdendo', false]);
  r = await CV.ler(op(d, f, { agora: agora + CV.VALE_MS })); assert.deepStrictEqual([r.disputa.situacao, r.precos.map((x) => x.qual)], ['ganhando', ['hoje']], 'quem ganha não precisa de preço pra ganhar'); r = await CV.ler(op(d, f, { valor: 177.9 })); assert.strictEqual(r.precos.length, 1, 'o mesmo preço não se repete');
  /* o preço de agora não é o da leitura: vale o de agora, e o atacado, que é porcentagem dele, não se mostra */
  d = pasta(); r = await CV.ler(op(d, ml({ disputa: disp({ current_price: 170 }) }))); assert.deepStrictEqual([r.precos[0].preco, r.atacado], [170, null]);
  /* a tarifa que não veio: a conta é a aproximada, e diz; sem custo: falta, nunca zero */
  d = pasta(); r = await CV.ler(op(d, ml({ disputa: disp(), semTarifa: true }))); assert.deepStrictEqual(r.precos.map((x) => [x.ok, x.calculada]), [[true, false], [true, true]]);
  d = pasta({ custos: { 3933398010054: null } }); r = await CV.ler(op(d, ml({ disputa: disp() }))); assert.ok(r.precos.every((x) => !x.ok && x.falta.length && x.sobra === undefined));
  /* fora do catálogo ≠ não respondeu ≠ formato novo. A queda não fica guardada */
  for (const [x, diz] of [[{ st: 404 }, { lida: true, situacao: 'fora_do_catalogo' }], [{ st: 400 }, { lida: true, situacao: 'fora_do_catalogo' }], [{ st: 503 }, { lida: false, motivo: 'ele respondeu 503' }], [{ st: 403 }, { lida: false, motivo: 'ele respondeu 403' }], [{ cai: true }, { lida: false, motivo: 'ele não respondeu' }], [{ disputa: { status: 'zzz' } }, { lida: false, motivo: 'ele respondeu num formato que eu não conheço' }]]) { d = pasta(); r = await CV.ler(op(d, ml(x))); assert.deepStrictEqual([r.disputa, r.precos.map((y) => y.qual)], [diz, ['hoje']], JSON.stringify(x)); }
  d = pasta(); await CV.ler(op(d, ml({ st: 503 }))); r = await CV.ler(op(d, ml({ disputa: disp() }))); assert.strictEqual(r.disputa.situacao, 'perdendo');
  for (const [o, status] of [[{ empresa: 'good' }, 403], [{ anuncio: 'x' }, 400], [{ anuncio: FORA }, 404], [{ valor: -1 }, 400]]) await assert.rejects(CV.ler(op(d, ml({ disputa: disp() }), o)), (e) => e.status === status);

  /* ═══ C ═══ */
  const json = (z, s, o2) => { z.s = s; z.o = o2; z.fim && z.fim(); }, H = { host: 'h', 'sec-fetch-site': 'same-origin', origin: 'http://h' }, rotaDe = (dd, ff, emp) => require('../lib/checkout/rotas-condicoes-venda').criar({ prefixo: '/x', empresa: emp || 'ambtotal', json, ctx: { cacheDir: dd, garantirTokenML: async () => 'tk-secreto', fetch: ff, agora, dorme: async () => {}, pausaMs: 0 } });
  const chama = (rota, m, c, h, adm) => new Promise((fim) => { const z = { fim: () => fim(z) }; if (!rota({ method: m, headers: h || H }, z, new URL('http://h/x' + c), adm !== false)) fim({ s: 'passou' }); });
  { const dd = pasta(), ff = ml({ disputa: disp() }), rota = rotaDe(dd, ff), c = '/agentes-condicoes?anuncio=' + A;
    assert.deepStrictEqual([(await chama(rota, 'GET', c)).s, (await chama(rota, 'POST', c, H, false)).s, (await chama(rota, 'POST', c, { host: 'h', 'sec-fetch-site': 'cross-site', origin: 'http://mau' })).s, (await chama(rota, 'POST', c + '&valor=abc')).s, ff.pediu.length], ['passou', 404, 403, 400, 0]);
    const z = await chama(rota, 'POST', c + '&valor=170.50'); assert.deepStrictEqual([z.s, z.o.ok, z.o.precos.map((x) => x.preco)], [200, true, [177.9, 164, 170.5]]); assert.ok(!JSON.stringify(z.o).includes('tk-secreto')); assert.strictEqual((await chama(rotaDe(dd, ff, 'good'), 'POST', c)).s, 403); assert.strictEqual((await chama(rota, 'POST', '/agentes-condicoes?anuncio=' + FORA)).s, 404); }

  /* ═══ D ═══ */
  { const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1], nb = (h) => h.replace(/\u00a0/g, ' '), el = {}, ouve = {}, pediu = []; let resposta = null;
    const dd = pasta(), M = require('../lib/ml-anuncios-margem').montar({ empresa: 'ambtotal', CACHE_DIR: dd, readJson, agora, piso_pct: 20 });
    const doc = { getElementById: (i) => el[i] || (el[i] = { id: i, value: '', innerHTML: '', focus() {}, addEventListener() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener: (t, fn) => { (ouve[t] = ouve[t] || []).push(fn); }, activeElement: null };
    const api = new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js + '\nreturn { poe: () => { aba = "margem"; }, margem: (m) => { margem = m; } };')(doc, { search: '', pathname: '/' }, {}, async (u, o) => { const c = u.replace(/^.*(?=\/agentes)/, ''); pediu.push(o.method + ' ' + c); const j = /condicoes/.test(c) ? resposta : { ok: false }; return { status: j.ok ? 200 : 502, json: async () => JSON.parse(JSON.stringify(j)) }; }, () => 0, () => {});
    const folga = async () => { for (let i = 0; i < 12; i++) await new Promise((y) => setImmediate(y)); }, clica = async (o) => { for (const fn of ouve.click) fn({ target: { closest: () => Object.assign({ dataset: {} }, o) } }); await folga(); return nb(el.listaMargem.innerHTML); }; await folga(); api.margem(M); api.poe();
    const lugar = 'm ' + A + ' 3933398010054', abre = () => clica({ dataset: { cond: A, lugar } }), texto = (h) => h.split('id="condQuadro">')[1].split('<div class="barra">')[0].replace(/<\/t[dh]>/g, '|').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    resposta = Object.assign({ ok: true }, await CV.ler(op(dd, ml({ disputa: disp({ winner: { item_id: B, price: 170 } }) })))); let h = await abre(); assert.deepStrictEqual(pediu.filter((x) => /condicoes/.test(x)), ['POST /agentes-condicoes?anuncio=' + A]); assert.strictEqual((h.match(/id="condQuadro"/g) || []).length, 1, 'abre na linha tocada, e só nela');
    let t = texto(h); assert.ok(/Perdendo no catálogo pra um anúncio SEU: Clássico MLB6585812106 .*, a R\$ 170,00\. Baixar o preço deste é brigar com o seu próprio anúncio\./.test(t) && /Hoje\|/.test(t) && /Pra ganhar\| 164,00 tarifa 27,06 frete/.test(t) && /Pra ganhar, cada venda rende R\$ \d+,\d\d a menos/.test(t) && /Atacado no ar\|/.test(t) && /Seus outros anúncios deste produto: Clássico a R\$ 177,90/.test(t) && !/undefined|NaN|null/.test(t), t);
    assert.ok(/<span class="bom">\d/.test(h) && /data-cond="MLB7848987456"[^>]*aria-expanded="true"/.test(h));
    /* o preço que ele testa */
    for (const fn of ouve.input) fn({ target: { id: 'condValor', value: '1.170,5', dataset: {} } }); await clica({ id: 'condCalcular' }); assert.strictEqual(pediu[pediu.length - 1], 'POST /agentes-condicoes?anuncio=' + A + '&valor=1170.5'); for (const fn of ouve.input) fn({ target: { id: 'condValor', value: 'abc', dataset: {} } }); const n = pediu.length; h = await clica({ id: 'condCalcular' }); assert.ok(/Escreva um preço/.test(h) && pediu.length === n);
    /* o erro é dito, e o que já estava na tela fica; fechar; outro vendedor; não leu ≠ não disputa */
    for (const fn of ouve.input) fn({ target: { id: 'condValor', value: '170', dataset: {} } }); resposta = { ok: false, erro: 'não consegui montar agora' }; h = await clica({ id: 'condCalcular' }); assert.ok(/Não consegui montar agora\./.test(h) && /Pra ganhar/.test(h)); h = await clica({ id: 'condFechar' }); assert.ok(!/condQuadro/.test(h));
    const com = async (x) => { resposta = Object.assign({ ok: true }, await CV.ler(op(pasta(), ml(x)))); const z = texto(await abre()); await abre(); return z; };
    assert.ok(/Perdendo no catálogo pra outro vendedor, que está a R\$ 164,00\. O que ele diz que ajuda a ganhar: Envio Full\./.test(await com({ disputa: disp() }))); assert.ok(/Não consegui ler a disputa do catálogo agora: ele respondeu 503\./.test(await com({ st: 503 }))); assert.ok(/Este anúncio não disputa catálogo\./.test(await com({ st: 404 }))); assert.ok(/Ganhando no catálogo\./.test(await com({ disputa: disp({ status: 'winning' }) })));
    assert.ok(/O Mercado Livre não disse pra quem/.test(await com({ disputa: disp({ winner: null }) }))); assert.ok(/não pode ganhar.*O motivo que ele dá: reputação &lt;x\./.test(await com({ disputa: disp({ status: 'listed', reason: ['reputação <x'] }) }))); }

  for (const x of dirs) fs.rmSync(x, { recursive: true, force: true });
  console.log('ok — as condições de venda: quem ganha no catálogo (outro vendedor ou um anúncio da própria loja), o preço pra ganhar e o lucro em cada preço; só lê, e o que não sabe diz');
})().catch((e) => { console.error('FALHOU: ' + (e && e.stack || e)); process.exit(1); });
