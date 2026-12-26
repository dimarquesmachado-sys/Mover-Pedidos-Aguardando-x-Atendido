'use strict';
/* 🏷️ QUANTO SOBRA NO PREÇO DA PROMOÇÃO, E A REVISÃO ANTES DE ENTRAR (25/12/2026), com o código de produção.
   A: a tarifa no preço novo · B: a lista e a conta · C: a revisão ao vivo (só GET, o que impede) · D: as rotas · E: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const M = require('../lib/ml-promocoes-margem'), LA = require('../lib/ml-anuncios-leitura'), PR = require('../lib/ml-promocoes-leitura'), MA = require('../lib/ml-anuncios-margem'), CF = require('../lib/agente-preco-config');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'promo-margem-')); dirs.push(d); return d; };
const poe = (d, a, o) => { a = path.join(d, a); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, JSON.stringify(o)); };
const readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } };
const agora = Date.parse('2026-12-25T22:00:00-03:00'), cent = (v) => Math.round(v * 100) / 100;
const an = (id, sku, preco, o) => Object.assign({ id, titulo: 'T ' + sku, categoria: 'MLB1', tipo: 'gold_pro', logistica: 'cross_docking', frete_gratis: preco >= 79, flex: false, foto: null, skus: [sku], sem_sku: 0, preco, preco_cheio: null }, o);
const tarifa = (p, pct, fixo) => ({ listing_type_id: 'gold_pro', sale_fee_amount: cent(p * pct / 100 + fixo), sale_fee_details: { percentage_fee: pct, fixed_fee: fixo } });
const ADS = [an('MLB10001', 'A', 200, { flex: true }), an('MLB10002', 'B', 100), an('MLB10003', 'C', 50), an('MLB10004', 'SEMCUSTO', 100), an('MLB10005', 'A', 200, { skus: ['A', 'CARO'] })];
function montada() {
  const d = pasta(), t = {}; for (const a of ADS) { t[LA.chaveTarifa(a)] = tarifa(a.preco, 16, 0); t[LA.chaveTarifa(a, 'self_service')] = tarifa(a.preco, 16, a.preco < 79 ? 6.65 : 0); }
  poe(d, path.join(LA.PASTA, '2026-12-25.json'), { dia: '2026-12-25', lido_em: '2026-12-25T05:00:00Z', site: 'MLB', nivel: '5_green', anuncios: ADS, tarifas: t, pesos: Object.fromEntries(['A', 'B', 'C', 'SEMCUSTO', 'CARO'].map((k) => [k, { peso_g: 1000, vendas: 3, de_acordo: 3, tabela: 'comum' }])), nao_lidos: [] });
  poe(d, '_custos.json', { A: { custo: 60 }, B: { custo: 40 }, C: { custo: 20 }, CARO: { custo: 90 } }); poe(d, '_config-fiscal.json', { aliquotas: { '2026-12': 10 }, flex: { ml: 12 } });
  const c = (id, o) => Object.assign({ id, status: 'candidate', original_price: 220 }, o);
  poe(d, path.join(PR.PASTA, '2026-12-25.json'), { dia: '2026-12-25', promocoes: [
    { id: 'P-MLB1', type: 'DEAL', name: 'Férias', status: 'started', finish_date: '2027-01-11T02:00:00Z', anuncios: [c('MLB10001', { suggested_discounted_price: 180, min_discounted_price: 100, max_discounted_price: 190 }), c('MLB10002', { suggested_discounted_price: 90, max_discounted_price: 95 }), c('MLB10003', { suggested_discounted_price: 45 }), c('MLB10004', { suggested_discounted_price: 90 }), c('MLB10005', { suggested_discounted_price: 180 }), c('MLB19999', { suggested_discounted_price: 90 }), { id: 'MLB10002X', status: 'candidate' }] },
    { id: 'P-MLB2', type: 'SMART', name: 'Do ML', status: 'started', anuncios: [c('MLB10001', { price: 170, meli_percentage: 5 }), { id: 'MLB10002', status: 'started', price: 95, original_price: 100 }, c('MLB10003', {})] }] });
  return d;
}
const base = (d, o) => Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora, env: {} }, o);
/* o ML de mentira, só GET */
function ml(o) { const x = o || {}, vistos = [], f = async (url, op) => { assert.strictEqual(op.method, 'GET', 'a revisão só lê'); const u = new URL(url); vistos.push(u.pathname + u.search);
  if (/\/seller-promotions\/promotions\//.test(u.pathname)) { if (x.promo) return x.promo(u); const p = readJson(path.join(x.d, PR.PASTA, '2026-12-25.json')).promocoes.find((q) => u.pathname.includes('/' + q.id + '/')); return { status: 200, json: async () => ({ results: p.anuncios.map((q) => Object.assign({}, q, (x.muda || {})[q.id])), paging: { total: p.anuncios.length } }) }; }
  if (/listing_prices/.test(u.pathname)) { const p = +u.searchParams.get('price'); return { status: x.tarifa || 200, json: async () => tarifa(p, 17, u.searchParams.get('logistic_type') === 'self_service' && p < 79 ? 6.65 : 0) }; }
  return { status: 404, json: async () => ({}) }; }; f.vistos = vistos; return f; }
const rev = (d, f, promo, itens, o) => M.revisar(base(d, Object.assign({ promo, itens, garantirTokenML: async () => 'tk-secreto', fetch: f, dorme: async () => {} }, o)));

(async () => {
  /* ═══ A ═══ */
  const t = (r, de, para) => { const x = M.tarifaNoPreco(r, de, para); return x && x.sale_fee_amount; };
  assert.deepStrictEqual([t(tarifa(200, 16, 0), 200, 180), t(tarifa(50, 16, 0), 50, 45), t(tarifa(50, 16, 6.65), 50, 45), t(tarifa(100, 16, 0), 100, 78.99), t(tarifa(50, 16, 0), 50, 79), t(null, 1, 2), t({ sale_fee_amount: 5 }, 100, 90), t(Object.assign(tarifa(100, 16.5, 0), { sale_fee_amount: 20 }), 100, 90), t(Object.assign(tarifa(100, 16.5, 0), { sale_fee_amount: 16.52 }), 100, 90), t(Object.assign(tarifa(100, 16.5, 6.65), { sale_fee_amount: 16.5 }), 100, 90)], [28.8, 7.2, null, null, null, null, null, null, 14.85, null], 'com parte fixa, ou atravessando os R$ 79, não se sabe');

  /* ═══ B ═══ */
  const d = montada(); let L = M.listar(base(d, { promo: 'P-MLB1' })); const q = (id) => L.itens.find((x) => x.anuncio === id);
  assert.deepStrictEqual([L.promocao, L.dia, L.itens.length], [{ id: 'P-MLB1', tipo: 'DEAL', nome: 'Férias', situacao: 'started', ate: '2027-01-10' }, '2026-12-25', 6]);
  /* a mesma conta da aba Margem, num anúncio que já custasse isso */
  const igual = MA.linhas({ foto: { nivel: '5_green', pesos: { A: { peso_g: 1000, vendas: 3, de_acordo: 3, tabela: 'comum' } }, tarifas: { [LA.chaveTarifa(an('x', 'A', 180))]: tarifa(180, 16, 0), [LA.chaveTarifa(an('x', 'A', 180), 'self_service')]: tarifa(180, 16, 0) }, anuncios: [an('MLB10001', 'A', 180, { flex: true })] }, custo: () => 60, aliquota: { valor: 10, fonte: 'painel' }, motoboy: 12 })[0];
  assert.ok(igual.ok && q('MLB10001').conta.ok, JSON.stringify([igual, q('MLB10001')])); assert.deepStrictEqual([q('MLB10001').conta.sobra, q('MLB10001').conta.partes, q('MLB10001').conta.flex.de], [igual.sobra, igual.partes, igual.flex.de]);
  assert.deepStrictEqual([q('MLB10001').preco, q('MLB10001').preco_hoje, q('MLB10001').min, q('MLB10001').max, q('MLB10001').livre, q('MLB10001').situacao], [180, 200, 100, 190, true, 'pode']);
  assert.strictEqual(q('MLB10005').conta.sobra, cent(igual.sobra - 30), 'variações de custo diferente: vale a que sobra menos');
  assert.deepStrictEqual([/custo/.test(q('MLB10004').conta.falta.join()), /aba Margem/.test(q('MLB19999').conta.falta.join())], [true, true], JSON.stringify(q('MLB10004').conta));
  L = M.listar(base(d, { promo: 'P-MLB2' })); assert.deepStrictEqual([q('MLB10001').preco, q('MLB10001').livre, q('MLB10001').min, q('MLB10001').ml_paga_pct, q('MLB10002').situacao, q('MLB10002').preco, q('MLB10003').preco, q('MLB10003').conta.ok], [170, false, null, 5, 'dentro', 95, null, false], 'o preço da promoção do ML não se escolhe');
  assert.strictEqual(M.listar(base(d, { promo: 'P-X' })), null); assert.strictEqual(M.listar(base(pasta(), { promo: 'P-MLB1' })), null);
  assert.strictEqual(M.contaNoPreco(base(d, { anuncio: 'MLB10002', preco: 40 })).ok, false, 'atravessou os R$ 79: sem a tarifa não há conta');
  assert.deepStrictEqual([M.lerPedido('MLB10001:180.5,MLB10002:90'), M.lerPedido(''), M.lerPedido('MLB10001:0'), M.lerPedido('MLB10001:1,MLB10001:2'), M.lerPedido('MLB10001:1e3'), M.lerPedido('MLA10001:10'), M.lerPedido(Array.from({ length: 31 }, (_, i) => 'MLB' + (10000 + i) + ':10').join())], [[{ anuncio: 'MLB10001', preco: 180.5 }, { anuncio: 'MLB10002', preco: 90 }], null, null, null, null, null, null]);

  /* ═══ C ═══ */
  let f = ml({ d }), r = await rev(d, f, 'P-MLB1', [{ anuncio: 'MLB10001', preco: 180 }]);
  assert.deepStrictEqual([r.itens[0].impede, r.itens[0].conta.partes.tarifa, f.vistos.length, r.consultas], [['falta você preencher a margem mínima, na aba Margem'], 30.6, 3, 3], 'a tarifa é a do ML neste preço (17%), e a do Flex também é perguntada'); assert.ok(!JSON.stringify(r).includes('tk-secreto'));
  CF.gravarMinima(d, { empresa: 'ambtotal', pct: 5, rs: 1 });
  f = ml({ d, muda: { MLB10002: { status: 'started' }, MLB19999: { status: 'xx' } } }); r = await rev(d, f, 'P-MLB1', [['MLB10001', 180], ['MLB10002', 90], ['MLB10004', 90], ['MLB19999', 90], ['MLB18888', 90]].map(([anuncio, preco]) => ({ anuncio, preco }))); const im = (id) => r.itens.find((x) => x.anuncio === id).impede.join(' | ');
  assert.deepStrictEqual([im('MLB10001'), /já está dentro/.test(im('MLB10002')), /sem conta: falta .*custo/.test(im('MLB10004')), /não deixa entrar agora/.test(im('MLB19999')), /não está mais nesta promoção/.test(im('MLB18888'))], ['', true, true, true, true]);
  const um = async (preco, o) => (await rev(d, ml(Object.assign({ d }, o)), 'P-MLB1', [{ anuncio: 'MLB10001', preco }])).itens[0];
  assert.ok(/abaixo de R\$ 100,00/.test((await um(99)).impede.join()) && /acima de R\$ 190,00/.test((await um(195)).impede.join()) && /não é desconto/.test((await um(220)).impede.join()) && /dá prejuízo/.test((await um(100)).impede.join()));
  CF.gravarMinima(d, { empresa: 'ambtotal', pct: 60, rs: 1 }); assert.ok(/abaixo da sua margem mínima/.test((await um(180)).impede.join())); CF.gravarMinima(d, { empresa: 'ambtotal', pct: 5, rs: 1 });
  r = await rev(d, ml({ d }), 'P-MLB2', [{ anuncio: 'MLB10001', preco: 169 }]); assert.ok(/é o ML que manda: R\$ 170,00/.test(r.itens[0].impede.join()) && /o ML paga 5% do desconto, fora desta conta/.test(r.itens[0].avisos.join()));
  /* abaixo de R$ 79 a revisão tem a tarifa que a lista não tinha */
  assert.strictEqual((await rev(d, ml({ d, muda: { MLB10002: {} } }), 'P-MLB1', [{ anuncio: 'MLB10002', preco: 70 }])).itens[0].conta.ok, true);
  await assert.rejects(rev(d, ml({ d, tarifa: 429 }), 'P-MLB1', [{ anuncio: 'MLB10001', preco: 180 }]), /respondeu 429/); await assert.rejects(rev(d, ml({ d, promo: () => ({ status: 200, json: async () => ({}) }) }), 'P-MLB1', [{ anuncio: 'MLB10001', preco: 180 }]), /não mandou os anúncios/);
  { let k = 0; const g = ml({ d, promo: () => { k++; return { status: 200, json: async () => ({ results: k === 1 ? [{ id: 'MLB55555', status: 'candidate' }] : [{ id: 'MLB10001', status: 'candidate', original_price: 220 }], paging: { searchAfter: 'p' + k } }) }; } }); r = await rev(d, g, 'P-MLB1', [{ anuncio: 'MLB10001', preco: 180 }]); assert.deepStrictEqual([r.itens[0].impede, k], [[], 2], 'o anúncio na 2ª página');
    /* acabou antes do total, ou repetiu a página: não se sabe */
    for (const [pag, res] of [[{ total: 2 }, ['MLB55555']], [{ total: 9, searchAfter: 'p' }, ['MLB55555']], [{ searchAfter: 'z' }, ['MLB55555']], [{ total: 3 }, []]]) { let z = 0; await assert.rejects(rev(d, ml({ d, promo: () => ({ status: 200, json: async () => ({ results: res.map((id) => ({ id, status: 'candidate' })), paging: Object.assign({}, pag, pag.searchAfter ? { searchAfter: 'p' + z++ } : {}) }) }) }), 'P-MLB1', [{ anuncio: 'MLB10001', preco: 180 }]), /mandou só \d/, JSON.stringify(pag)); }
    r = await rev(d, ml({ d, promo: () => ({ status: 200, json: async () => ({ results: [{ id: 'MLB55555' }], paging: { total: 1 } }) }) }), 'P-MLB1', [{ anuncio: 'MLB10001', preco: 180 }]); assert.ok(/não está mais/.test(r.itens[0].impede.join()), 'viu a lista inteira: aí sim');
    k = 0; const h = ml({ d, promo: () => { k++; return { status: 200, json: async () => ({ results: [{ id: 'MLB' + (50000 + k) }], paging: { searchAfter: 'p' + k } }) }; } }); await assert.rejects(rev(d, h, 'P-MLB1', [{ anuncio: 'MLB10001', preco: 180 }]), /passou de 80 consultas/); }
  await assert.rejects(rev(d, ml({ d }), 'P-X', [{ anuncio: 'MLB10001', preco: 1 }]), /não está na última leitura/); await assert.rejects(rev(d, ml({ d }), 'P-MLB1', [{ anuncio: 'MLB10001', preco: 1 }], { empresa: 'good' }), /não está liberada/);

  /* ═══ D ═══ */
  process.env.ADMIN_KEY = 'adm-pr'; const resp = {}, rota = require('../lib/checkout/rotas-agentes').criar({ prefixo: '/x', marca: { LOGO: '', PREFIXO: '/x', NOME: 'AMB' }, CACHE_DIR: d, readJson, empresa: 'ambtotal', agora: () => agora, json: (a, s, o) => { resp.s = s; resp.o = o; }, validarSessao: (c) => (c ? { nome: c } : null), souAdmin: (n) => n === 'diego', lerChaveAdmin: () => '' });
  const pega = async (c, quem) => { await rota({ headers: { cookie: quem || 'diego' } }, {}, new URL('http://x/x' + c), 'GET'); return [resp.s, resp.o]; };
  assert.deepStrictEqual([(await pega('/agentes-promo?id=P-MLB1', 'lucas'))[0], (await pega('/agentes-promo-conta?anuncio=MLB10001&preco=180', 'lucas'))[0], (await pega('/agentes-promo?id=P-X'))[0], (await pega('/agentes-promo?id=../x'))[0], (await pega('/agentes-promo-conta?anuncio=MLB10001&preco=abc'))[0], (await pega('/agentes-promo?id=P-MLB1'))[1].itens.length, (await pega('/agentes-promo-conta?anuncio=MLB10001&preco=180'))[1].conta.sobra], [404, 404, 400, 400, 400, 6, igual.sobra]);
  { let solta; const espera = new Promise((s) => { solta = s; }), fe = ml({ d }), lento = async (u, op) => { await espera; return fe(u, op); }, N = require('../lib/checkout/noturna-empresa'), cria = (o) => N.criarNoturna(Object.assign({ empresa: 'amb', prefixo: '/x', cacheDir: d, fetch: lento, garantirTokenML: async () => 'tk-secreto', VERSAO: 'v', validarSessao: (c) => (c ? { nome: c } : null), ehAdmin: (s) => s.nome === 'diego', json: (a, s, o2) => { a.s = s; a.o = o2; } }, o)), nn = cria();
    const posta = async (n2, qs, h) => { const a = {}; await n2.rotas({ method: 'POST', headers: Object.assign({ host: 'h', 'sec-fetch-site': 'same-origin', origin: 'http://h', cookie: 'diego' }, h) }, a, new URL('http://h/x/agentes-promo-revisar?' + qs)); return a; }, ate = async (a) => { for (let i = 0; i < 200 && !a.s; i++) await new Promise((y) => setTimeout(y, 25)); return a; }, bom = 'promo=P-MLB1&itens=MLB10001:180';
    assert.deepStrictEqual([(await posta(nn, bom, { cookie: 'lucas' })).s, (await posta(nn, bom, { 'sec-fetch-site': 'cross-site', origin: 'http://mau' })).s, (await posta(nn, 'promo=P-MLB1&itens=')).s, (await posta(nn, 'promo=../&itens=MLB10001:180')).s, (await posta(cria({ garantirTokenML: undefined }), bom)).s, fe.vistos.length], [404, 403, 400, 400, 503, 0]);
    const a = await posta(nn, bom), b = await posta(nn, bom); assert.strictEqual(b.s, 409, 'uma revisão por vez'); solta(); await ate(a); assert.ok(a.s === 200 && a.o.itens.length === 1 && !JSON.stringify(a.o).includes('tk-secreto'), JSON.stringify(a)); assert.strictEqual((await ate(await posta(nn, bom))).s, 200); }

  /* leitura dos anúncios com mais de 3 dias não autoriza entrar em promoção (o SKU, a entrega e o peso saem dela) */
  { const v3 = async (dias) => (await M.revisar(Object.assign(base(d, { promo: 'P-MLB1', itens: [{ anuncio: 'MLB10001', preco: 180 }] }), { garantirTokenML: async () => 'tk', fetch: ml({ d }), dorme: async () => {}, pausaMs: 0, agora: Date.parse(require('../lib/ml-anuncios-leitura').estado(d).foto.lido_em) + dias * 864e5 }))).itens[0].impede.join(); assert.ok(!/antiga/.test(await v3(3)) && /leitura dos anúncios é antiga \(\d\d\/\d\d\): clique em Ler agora/.test(await v3(3.1))); }

  /* ═══ E ═══ */
  { const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1], el = {}, pediu = [], ouve = {}, linha = {}; let falha = null;
    const doc = { getElementById: (i) => el[i] || (el[i] = { value: '', innerHTML: '', addEventListener() {} }), querySelector: (s) => { const m = /data-linha="(.+)"/.exec(s); return m ? linha[m[1]] || (linha[m[1]] = {}) : null; }, querySelectorAll: () => [], addEventListener: (t2, fn) => { (ouve[t2] = ouve[t2] || []).push(fn); } };
    const LI = Object.assign(M.listar(base(d, { promo: 'P-MLB1' })), { envia: true, varios: true }), geral = require('../lib/agentes-painel').montar({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora, env: {}, dias: 30 }), RV = await rev(d, ml({ d }), 'P-MLB1', [{ anuncio: 'MLB10001', preco: 180 }, { anuncio: 'MLB10004', preco: 90 }]);
    const api = new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js + '\nreturn { lerPreco, estado: () => promo };')(doc, { search: '', pathname: '/' }, {}, async (u, o) => { const c = u.replace(/^.*(?=\/agentes)/, ''); pediu.push(o.method + ' ' + c); const j = /revisar/.test(c) ? (falha ? { ok: false, erro: falha } : Object.assign({ ok: true }, RV)) : /promo-conta/.test(c) ? { ok: true, conta: { ok: true, sobra: 1.5, sobra_pct: 2, situacao: 'abaixo', flex: null } } : /agentes-promo/.test(c) ? Object.assign({ ok: true }, LI) : /fatura/.test(c) ? { ok: true, disponivel: false, motivo: 'x' } : Object.assign({ ok: true }, geral); return { status: 200, json: async () => JSON.parse(JSON.stringify(j)) }; }, () => 1, () => {});
    const folga = async () => { for (let i = 0; i < 8; i++) await new Promise((y) => setImmediate(y)); }, clica = async (o) => { for (const fn of ouve.click) fn({ target: { closest: () => Object.assign({ dataset: {} }, o) } }); await folga(); return el.vista.innerHTML; }, muda = async (dataset, o) => { for (const fn of ouve.change) fn({ target: Object.assign({ dataset }, o) }); await folga(); };
    assert.deepStrictEqual(['129,90', 'R$ 1.299,90', '1299.9', '0', 'abc', '', '12,345', '1.299'].map(api.lerPreco), [129.9, 1299.9, 1299.9, null, null, null, null, 1299]);
    await folga(); let h = await clica({ dataset: { aba: 'promocoes' } }); assert.ok(/data-promo="P-MLB1"/.test(h)); h = await clica({ dataset: { promo: 'P-MLB1' } });
    assert.ok(/Férias/.test(h) && /data-preco="MLB10001" value="180,00"/.test(h) && /limite do ML: <span class="junto">mínimo R\$\u00a0100,00<\/span>, <span class="junto">máximo R\$\u00a0190,00</.test(h) && !/id="ativarMarcados"/.test(h) && !/NaN|undefined/.test(h), h.slice(0, 1500));
    h = await clica({ id: 'marcarBons' }); assert.deepStrictEqual([...api.estado().marcados].sort(), LI.itens.filter((x) => x.conta.ok && x.conta.situacao === 'ok').map((x) => x.anuncio).sort()); assert.ok(api.estado().marcados.size >= 1 && !api.estado().marcados.has('MLB10004') && /id="ativarMarcados"/.test(h));
    await clica({ id: 'desmarcar' }); await muda({ marca: 'MLB10001' }, { checked: true }); await muda({ preco: 'MLB10001' }, { value: '175,5' }); assert.ok(pediu.includes('GET /agentes-promo-conta?anuncio=MLB10001&preco=175.5') && /abaixo da mínima/.test(el.listaPromo.innerHTML) && /value="175,50"/.test(el.listaPromo.innerHTML), el.listaPromo.innerHTML);
    /* digitou de novo antes de a conta chegar: vale o novo, e o campo não volta */
    { for (const fn of ouve.change) fn({ target: { dataset: { preco: 'MLB10001' }, value: '175' } }); for (const fn of ouve.input) fn({ target: { dataset: { preco: 'MLB10001' }, value: '170' } }); linha.MLB10001.innerHTML = 'INTACTA'; await folga(); assert.deepStrictEqual([linha.MLB10001.innerHTML, api.estado().precos.get('MLB10001').preco], ['INTACTA', 170]); }
    await muda({ preco: 'MLB10001' }, { value: 'x' }); const antes = pediu.length; await clica({ dataset: { liga: 'MLB10001' } }); assert.ok(/Escreva um preço válido/.test(linha.MLB10001.innerHTML) && pediu.length === antes, 'sem preço, nada é pedido'); await muda({ preco: 'MLB10001' }, { value: '180' });
    falha = 'sem resposta'; await clica({ dataset: { liga: 'MLB10001' } }); assert.ok(/Nada foi enviado: sem resposta\./.test(linha.MLB10001.innerHTML) && />ATIVAR</.test(linha.MLB10001.innerHTML)); falha = null;
    /* a conferência com um que pode e um que não: o motivo na linha do que não pode; sem a liberação do servidor, nada vai */
    await muda({ marca: 'MLB10004' }, { checked: true }); await muda({ marca: 'MLB10001' }, { checked: true }); pediu.length = 0; await clica({ id: 'ativarMarcados' }); assert.ok(pediu.some((c) => /^POST .*revisar\?promo=P-MLB1&itens=(MLB10001:180,MLB10004|MLB10004:[\d.]+,MLB10001:180)/.test(c)) && /Não ativou: sem conta/.test(linha.MLB10004.innerHTML) && /Nada foi enviado/.test(linha.MLB10001.innerHTML) && !/NaN|undefined/.test(linha.MLB10001.innerHTML + linha.MLB10004.innerHTML), pediu.join());
    h = await clica({ id: 'fecharPromo' }); assert.ok(/Promoções abertas/.test(h));
    /* o tipo que ainda não é enviado por aqui não ganha botão */
    LI.envia = false; h = await clica({ dataset: { promo: 'P-MLB1' } }); assert.ok(!/data-liga|class="marca" data/.test(h) && /ainda não é ativado por aqui/.test(h));
    assert.deepStrictEqual(pediu.filter((c) => c.startsWith('POST') && !/revisar/.test(c)), [], 'sem a conferência liberar, nada vai'); }
  console.log('ok — quanto sobra no preço da promoção: a mesma conta da aba Margem com o preço trocado, a tarifa que não se sabe vira falta, a revisão confere ao vivo e só lê, e a tela diz que nada foi enviado');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
process.on('exit', () => { for (const x of dirs) fs.rmSync(x, { recursive: true, force: true }); });
