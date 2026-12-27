'use strict';
/* 27/12/2026 — A TÁTICA CONFORME O PERFIL DO ANÚNCIO, com o código de produção (o dono: "Aumentar preco em anuncio q ng vê é meio ruim … conforme cada perfil").
   A: o perfil · B: o clique e a venda do Ads da própria loja · C: quem vai pro Ads · D: as propostas do Vendedor Piloto · E: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const F = require('../lib/ml-perfil-anuncio'), V = require('../lib/vendedor-simulacao'), LA = require('../lib/ml-anuncios-leitura'), PR = require('../lib/ml-promocoes-leitura'), AC = require('../lib/ads-coleta'), D = require('../lib/ml-diario');
const agora = Date.parse('2026-12-27T10:00:00-03:00'), dirs = [], poe = (d, a, o) => { const x = path.join(d, a); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.writeFileSync(x, JSON.stringify(o)); };
const readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } }, dia = (n) => new Date(agora - n * 864e5).toISOString().slice(0, 10), id = (n) => 'MLB1000' + n;

/* A */
{ const p = (criado_em, visitas, un, dias) => { const x = F.perfilDe({ criado_em, hoje: '2026-12-27', t: visitas === undefined ? null : { dias: dias || 30, visitas, visitas_dia: visitas == null ? null : visitas / (dias || 30), un } }); return x && [x.id, x.diz]; };
  assert.deepStrictEqual([p('2026-12-23', 3, 1), p('2026-12-27'), p('2026-12-14', 500, 20), p('2026-12-13', 500, 20), p(undefined, 9, 0), p('2025-01-01', 29, 3), p('2025-01-01', 30, 0), p('2025-01-01', 100, 0), p('2025-01-01', 205, 1)],
    [['novo', 'anúncio novo: 4 dias no ar'], ['novo', 'anúncio novo: entrou hoje'], ['novo', 'anúncio novo: 13 dias no ar'], ['vende', '500 visitas em 30 dias, 20 vendas'], ['escondido', 'quase ninguém vê: 9 visitas em 30 dias'], ['escondido', 'quase ninguém vê: 29 visitas em 30 dias'], ['vende', '30 visitas em 30 dias'], ['nao_vende', 'é visto e não vende: 100 visitas em 30 dias'], ['vende', '205 visitas em 30 dias, 1 venda']]);
  assert.deepStrictEqual([p('2025-01-01'), p('2025-01-01', null, 3), p('2025-01-01', 2, 0, 13), p('2027-01-05', undefined), p('xx')], [null, null, null, null, null], 'sem os dias de visita, ou com poucos, não se sabe'); }
/* a data em que o anúncio nasceu entra na foto; sem ela, o campo nem existe */
{ const b = { id: 'MLB10001', title: 'x', category_id: 'MLB1', listing_type_id: 'gold_special', shipping: {}, available_quantity: 1 }; assert.ok(LA.CAMPOS.includes('date_created'));
  assert.deepStrictEqual([LA.anuncioDe(Object.assign({ date_created: '2026-12-24T01:30:00.000Z' }, b)).criado_em, 'criado_em' in LA.anuncioDe(b), 'criado_em' in LA.anuncioDe(Object.assign({ date_created: 'x' }, b))], ['2026-12-23', false, false], 'no dia de São Paulo'); }

/* B) os números de verdade da AMBTotal (26/11 a 25/12): no carrinho, 1 venda a cada 66 cliques; na lâmpada, a cada 4 */
const G = (n, gasto, cliques, unidades) => ({ anuncios: [{ anuncio: id(n) }], gasto, cliques, unidades }), CAT = new Map([[id(1), { id: id(1), categoria: 'CARRO' }], [id(2), { id: id(2), categoria: 'LAMP' }], [id(3), { id: id(3), categoria: 'LAMP' }], [id(4), { id: id(4), categoria: 'LUM' }]]);
const LISTA = [G(1, 589.26, 526, 8), G(2, 38.17, 66, 15), G(3, 22.75, 44, 13), G(4, 0.4, 1, 0)];
{ const r = (c, l) => F.referencia(l || LISTA, CAT, c); assert.deepStrictEqual([r('CARRO'), r('LAMP')], [{ clique: 589.26 / 526, por_venda: 65.75, onde: 'categoria' }, { clique: 60.92 / 110, por_venda: 110 / 28, onde: 'categoria' }]); assert.deepStrictEqual([r('LUM').onde, r(null).onde, r('LUM', [G(4, 1, 5, 1)]), r('LUM', [])], ['conta', 'conta', null, null], 'com poucos cliques na categoria, a conta inteira; com poucos em tudo, não se sabe');
  assert.deepStrictEqual([r('CARRO', [G(1, 40, 50, 0)]).por_venda, r('CARRO', LISTA.concat(G(1, null, 9, 1))).clique], [null, 589.26 / 526], 'clicaram e não vendeu: sem conta; o grupo com número faltando não entra'); }

/* C */
{ const a = (n, sku, categoria, estoque) => ({ id: id(n), skus: [sku], categoria, estoque: estoque == null ? 50 : estoque }), anuncios = [a(1, 'CM5', 'CARRO'), a(2, '2X', 'LAMP'), a(3, '1X', 'LAMP'), a(5, '8X', 'LAMP'), a(6, '8x ', 'LAMP'), a(7, '9X', 'LAMP'), a(8, 'CM6', 'CARRO'), a(9, '7X', 'LAMP')];
  const esc = (candidatos, o) => F.escolherAds(Object.assign({ candidatos, anuncios, perfis: new Map(), lista: LISTA, noAds: (q) => [id(1), id(2), id(3)].includes(q) }, o)), ids = (r) => r.escolhidos.map((x) => x.id), c = (n, sobra) => ({ id: id(n), sobra });
  const r = esc([c(5, 13.78), c(6, 21), c(7, 17.13), c(8, 53.21), c(9, 8.3)]);
  assert.deepStrictEqual(r, { escolhidos: [{ id: id(6), clique: 0.55, por_venda: 4, aguenta: 37, onde: 'categoria' }, { id: id(7), clique: 0.55, por_venda: 4, aguenta: 30, onde: 'categoria' }, { id: id(9), clique: 0.55, por_venda: 4, aguenta: 14, onde: 'categoria' }], esperam: 0, ja_no_ads: 0 }, 'um por produto (o que sobra mais); o carrinho não aguenta os 66 cliques');
  assert.deepStrictEqual([50, 54].map((v) => ids(esc([c(9, v)], { lista: [G(2, 54, 1000, 1)] }))), [[], [id(9)]], '1.000 cliques a 5,4 centavos custam R$ 54, não R$ 50');
  assert.deepStrictEqual([ids(esc([c(8, 75)])), ids(esc([c(9, 0)])), ids(esc([c(9, undefined)])), ids(esc([c(9, -3)]))], [[id(8)], [], [], []]);
  { const m = anuncios.concat(a(4, '6X', 'LAMP')), q = esc([c(4, 11), c(6, 21), c(7, 17), c(9, 13)], { anuncios: m }); assert.deepStrictEqual([ids(q), q.esperam], [[id(6), id(7), id(9)], 1], 'três por rodada'); }
  assert.deepStrictEqual([ids(esc([c(9, 13)], { anuncios: [a(9, '7X', 'LAMP', 9)].concat(anuncios.slice(0, 3)) })), ids(esc([c(9, 13)], { anuncios: [a(9, '7X', 'LAMP', null)].map((x) => Object.assign(x, { estoque: null })).concat(anuncios.slice(0, 3)) }))], [[], []], 'com pouco estoque, ou sem saber, não');
  /* o produto que já é visto e vende por outro anúncio não precisa; o irmão que também é escondido não atrapalha; o irmão que já está no Ads, sim */
  const irmao = (visitas_dia, un) => ids(esc([c(5, 13)], { perfis: new Map([[id(6), { visitas_dia, un }]]) })); assert.deepStrictEqual([irmao(3, 14), irmao(0.2, 1), irmao(3, 0), irmao(null, 4)], [[], [id(5)], [id(5)], [id(5)]]);
  assert.deepStrictEqual([ids(esc([c(5, 13)], { noAds: (q) => q === id(6) })), esc([c(5, 13)], { noAds: () => true }).ja_no_ads, ids(esc([c(5, 13)], { lista: [] }))], [[], 1, []]); }

/* D) o mundo: 1 = novo abaixo da mínima (o CM6) · 2 = escondido abaixo da mínima (o kit 8) · 3 = visto, vende, abaixo da mínima · 4 = escondido, no prejuízo · 5 = visto e não vende, no lucro · 6 = novo no lucro */
const an = (n, preco, o) => Object.assign({ id: id(n), titulo: 'Produto ' + n, categoria: 'MLB1', tipo: 'gold_special', logistica: 'cross_docking', frete_gratis: preco >= 79, flex: false, foto: null, skus: ['S' + n], sem_sku: 0, estoque: 50, preco, preco_cheio: preco + 1, criado_em: '2025-01-01' }, o);
const it = (n, status, price, o) => Object.assign({ id: id(n), status, price, original_price: 200 }, o), PROMO = (l, o) => [Object.assign({ id: 'P-MLB1', type: 'SMART', name: 'Verão', status: 'started', finish_date: '2027-01-11T02:00:00Z', anuncios: l }, o)];
function mundo(o) {
  const x = Object.assign({ anuncios: [an(1, 200, { criado_em: '2026-12-23' }), an(2, 200), an(3, 200), an(4, 200), an(5, 200), an(6, 200, { criado_em: '2026-12-20' }), an(9, 200)], custo: { S1: 115, S2: 115, S3: 115, S4: 150, S5: 80, S6: 80, S9: 80 }, visitas: { 1: 0, 2: 0, 3: 12, 4: 0, 5: 4, 6: 1, 9: 20 }, vendas: { 3: 1, 9: 2 }, promos: [], ads: 30, mapa: [1, 2, 3, 4, 5, 6, 9] }, o), d = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-')), t = {}; dirs.push(d);
  for (const a of x.anuncios) for (const l of [undefined, 'self_service']) for (const preco of [a.preco, ...LA.BORDAS]) t[LA.chaveTarifa(Object.assign({}, a, { preco }), l)] = { listing_type_id: 'gold_special', sale_fee_amount: preco / 10, sale_fee_details: { percentage_fee: 10, fixed_fee: 0 } };
  poe(d, path.join(LA.PASTA, dia(0) + '.json'), { dia: dia(0), lido_em: dia(0) + 'T08:00:00Z', site: 'MLB', nivel: '5_green', anuncios: x.anuncios, tarifas: t, pesos: Object.fromEntries(x.anuncios.flatMap((a) => a.skus).map((s) => [s, { peso_g: 1000, vendas: 3, de_acordo: 3, tabela: 'comum' }])), fretes: {}, ultimas: Object.fromEntries(x.anuncios.map((a) => [a.skus[0], dia(1)])), nao_lidos: [] });
  poe(d, path.join(PR.PASTA, dia(0) + '.json'), { dia: dia(0), lido_em: dia(0) + 'T08:00:00Z', promocoes: x.promos });
  const vis = {}; for (const n of Object.keys(x.visitas)) { vis[id(n)] = { ate: dia(1), dias: {} }; for (let i = 1; i <= 60; i++) vis[id(n)].dias[dia(i)] = x.visitas[n]; }
  if (!x.semDiario) { poe(d, path.join(D.PASTA, 'visitas.json'), { itens: vis }); for (let i = 1; i <= 60; i++) poe(d, path.join(D.PASTA, 'vendas', dia(i) + '.json'), { dia: dia(i), vendas: Object.entries(x.vendas).map(([n, q]) => ({ i: id(n), q, p: 200, o: 'x' })) }); }
  for (let i = 0; i < x.ads; i++) poe(d, path.join(AC.PASTA, dia(2 + i) + '.json'), { dia: dia(2 + i), campanhas: [], grupos: [{ campanha: '1', ad_group_id: 'g9', metricas: { cost: 5, clicks: 10, direct_units_quantity: 1, direct_amount: 200, indirect_amount: 0 } }] });
  poe(d, path.join(AC.PASTA, 'mapa-grupos.json'), { itens: Object.fromEntries(x.mapa.map((n) => [id(n), { em: new Date(agora).toISOString(), grupos: n === 9 ? ['g9'] : (x.grupos || {})[n] || [] }])) });
  poe(d, '_custos.json', Object.fromEntries(Object.entries(x.custo).map(([k, v]) => [k, { custo: v }]))); poe(d, '_config-fiscal.json', { aliquotas: { '2026-12': 10 }, flex: { ml: 12 } }); require('../lib/agente-preco-config').gravarMinima(d, { empresa: 'ambtotal', pct: 20, rs: 0 }); return d;
}
const pensar = (o) => V.pensar({ empresa: 'ambtotal', CACHE_DIR: mundo(o), readJson, agora }), de = (s, n) => { const p = s.propostas.find((x) => x.anuncio === id(n)); return p ? [p.tipo, p.para] : null; }, mot = (s, n) => s.propostas.find((x) => x.anuncio === id(n)).motivo.replace(/\u00a0/g, ' ');
(async () => {
  /* sem promoção: o novo e o escondido vão pro Ads, e não sobem o preço; quem é visto sobe; quem dá prejuízo a cada venda sobe mesmo escondido */
  let s = pensar(); assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map((n) => (de(s, n) || [null])[0]), ['por_ads', 'por_ads', 'subir_preco', 'subir_preco', null, 'por_ads'], JSON.stringify(s.propostas.map((p) => [p.anuncio, p.tipo])));
  assert.ok(s.avisos.some((a) => /^2 anúncios estão abaixo da mínima, mas são novos ou quase ninguém vê: não proponho subir/.test(a)), s.avisos.join('\n')); assert.deepStrictEqual(s.propostas.find((p) => p.anuncio === id(1)).perfil, { id: 'novo', diz: 'anúncio novo: 4 dias no ar' });
  assert.ok(/^Nos seus anúncios desta categoria, em 30 dias de Ads, o clique custou R\$ 0,50 e saiu 1 venda a cada 10 cliques\. Aqui sobram R\$ [\d,]+ por venda: o Ads se paga se vender 1 a cada \d+ cliques ou menos\. A margem de hoje \([\d,]+%\) está abaixo da mínima de 20%: o preço se revê depois que ele for visto\. Comece com verba pequena/.test(mot(s, 2)), mot(s, 2)); assert.ok(!/A margem de hoje/.test(mot(s, 6)));
  /* a Coleta dá lucro e o Flex perde muito: não é hora de proteger o preço */
  { const c = (motoboy) => { const w = mundo({ anuncios: [an(2, 200, { flex: true }), an(9, 200)] }); poe(w, '_config-fiscal.json', { aliquotas: { '2026-12': 10 }, flex: { ml: motoboy } }); return de(V.pensar({ empresa: 'ambtotal', CACHE_DIR: w, readJson, agora }), 2)[0]; }; assert.deepStrictEqual([c(12), c(150)], ['por_ads', 'subir_preco']); }
  /* já esteve no Ads e saiu: pode voltar; quem saiu porque não se pagava, não; o mapa de antes, sem o "agora", vale como estava */
  { const q = (x, dias, un) => { const w = mundo(), arq = path.join(AC.PASTA, 'mapa-grupos.json'), m = readJson(path.join(w, arq)); Object.assign(m.itens[id(2)], x); poe(w, arq, m); if (dias) for (let i = dias; i < 30; i++) { const a = path.join(AC.PASTA, dia(2 + i) + '.json'), f = readJson(path.join(w, a)); f.grupos.push({ campanha: '1', ad_group_id: 'g2', metricas: { cost: 2, clicks: 2, direct_units_quantity: un, direct_amount: un * 200, indirect_amount: 0 } }); poe(w, a, f); } return (de(V.pensar({ empresa: 'ambtotal', CACHE_DIR: w, readJson, agora }), 2) || [null])[0]; };
    assert.deepStrictEqual([q({ grupos: ['g2'], atuais: [] }), q({ grupos: ['g2'], atuais: ['g2'] }), q({ grupos: ['g2'] }), q({ grupos: ['g2'], atuais: [] }, 10, 1), q({ grupos: ['g2'], atuais: [] }, 10, 0), q({ grupos: ['g2'], atuais: [] }, 1, 1)], ['por_ads', null, null, 'por_ads', null, null]); }
  /* sem os dias de visita, nada muda: vale a regra de antes */
  { const q = pensar({ semDiario: true, anuncios: [an(2, 200)] }); assert.strictEqual(de(q, 2)[0], 'subir_preco'); assert.strictEqual(q.propostas[0].perfil, null); }
  /* o Ads sem dias lidos, o anúncio que o mapa não perguntou, e o que já está num grupo: não manda pôr */
  assert.deepStrictEqual([de(pensar({ ads: 5 }), 2), de(pensar({ mapa: [9] }), 2)], [null, null]); { const q = pensar({ grupos: { 2: ['g2'] } }); assert.strictEqual(de(q, 2), null); assert.ok(q.avisos.some((a) => /^1 anúncio já está no Ads e mesmo assim quase ninguém vê/.test(a))); }
  { const q = pensar({ anuncios: [an(9, 200)].concat([1, 2, 4, 5].map((n) => an(n, 200))), custo: { S1: 80, S2: 80, S4: 80, S5: 80, S9: 80 }, visitas: { 1: 0, 2: 0, 4: 0, 5: 0, 9: 20 } }); assert.strictEqual(q.propostas.length, 3); assert.ok(q.avisos.some((a) => /^Mais 1 anúncio que quase ninguém vê espera a vez no Ads: são 3 por rodada/.test(a))); }

  /* o novo com convite: entra, mesmo abaixo da mínima, dizendo; no prejuízo, não. O escondido só entra na que paga a mínima, e o Ads vem antes */
  s = pensar({ promos: PROMO([it(1, 'candidate', 190), it(2, 'candidate', 190), it(6, 'candidate', 190)]) }); assert.deepStrictEqual([de(s, 1), de(s, 2)[0], de(s, 6)], [['entrar_promo', 190], 'por_ads', ['entrar_promo', 190]]);
  assert.ok(/^A promoção é pra ele ser visto e começar a vender\. Na oferta, lucro de R\$ [\d,]+ \([\d,]+%\), abaixo da mínima de 20%, só enquanto é novo; hoje, lucro de R\$ [\d,]+ \([\d,]+%\), também abaixo da mínima de 20%\..* Acaba em 10\/01\.$/.test(mot(s, 1)), mot(s, 1)); assert.ok(!/abaixo da mínima/.test(mot(s, 6)), mot(s, 6));
  assert.strictEqual(de(pensar({ promos: PROMO([it(1, 'candidate', 150)]) }), 1)[0], 'por_ads', 'a oferta que dá prejuízo não serve nem no lançamento'); assert.strictEqual(de(pensar({ promos: PROMO([it(1, 'pending', 190)]) }), 1)[0], 'por_ads', 'já vai entrar numa');
  /* o preço livre: pelo maior preço que o ML aceita, não pelo sugerido */
  { const q = pensar({ promos: PROMO([it(6, 'candidate', 0, { suggested_discounted_price: 150, min_discounted_price: 100, max_discounted_price: 190 })], { type: 'DEAL' }) }); assert.deepStrictEqual(de(q, 6), ['entrar_promo', 190], JSON.stringify(q.propostas)); }
  /* no Flex: a oferta do novo não pode dar prejuízo na entrega perto */
  { const q = (motoboy) => { const c = mundo({ anuncios: [an(6, 200, { criado_em: '2026-12-20', flex: true })], promos: PROMO([it(6, 'candidate', 190)]) }); poe(c, '_config-fiscal.json', { aliquotas: { '2026-12': 10 }, flex: { ml: motoboy } }); return (de(V.pensar({ empresa: 'ambtotal', CACHE_DIR: c, readJson, agora }), 6) || [null])[0]; }; assert.deepStrictEqual([q(12), q(76), q(150)], ['entrar_promo', null, null], 'a R$ 76 o Flex ainda dá lucro hoje, e perde na oferta'); }
  /* o escondido sem Ads possível cai na promoção que paga a mínima; e o ML pagando metade do desconto passa na frente do Ads */
  { const promos = PROMO([it(2, 'candidate', 180)]), base = { anuncios: [an(2, 200), an(9, 200)], custo: { S2: 60, S9: 80 } }; assert.deepStrictEqual([de(pensar(Object.assign({ promos }, base)), 2)[0], de(pensar(Object.assign({ promos, ads: 3 }, base)), 2), de(pensar(Object.assign({ promos: PROMO([it(2, 'candidate', 180, { meli_percentage: 6 })]) }, base)), 2)], ['por_ads', ['entrar_promo', 180], ['entrar_promo', 180]]);
    assert.strictEqual(de(pensar({ promos: PROMO([it(2, 'candidate', 190)]), ads: 3 }), 2), null, 'o escondido não entra abaixo da mínima'); }
  /* na promoção abaixo da mínima: o novo não é mandado sair; o que é visto, sim */
  { const promos = PROMO([it(1, 'started', 200), it(3, 'started', 200)]), l = [an(1, 200, { criado_em: '2026-12-23', preco_cheio: 260 }), an(3, 200, { preco_cheio: 260 }), an(9, 200)], q = pensar({ anuncios: l, promos }); assert.deepStrictEqual([de(q, 1)[0], de(q, 3)], ['por_ads', ['sair_promo', 260]]); }
  /* baixar o preço e lucrar mais continua valendo pra quem ninguém vê */
  { const q = pensar({ anuncios: [an(2, 82.9, { preco_cheio: null }), an(9, 200)], custo: { S2: 30, S9: 80 } }); assert.strictEqual(de(q, 2)[0], 'baixar_preco', JSON.stringify(q.propostas)); }
  /* visto e sem venda: entra na promoção que paga a mínima */
  { const q = pensar({ promos: PROMO([it(5, 'candidate', 180)]) }); assert.deepStrictEqual(de(q, 5), ['entrar_promo', 180]); assert.ok(/^Tem visita e não vendeu, com 50 em estoque\. Na oferta/.test(mot(q, 5)), mot(q, 5)); }

  /* a sugestão dele no Ads é só o texto */
  { const c = mundo(), q = V.rodar({ empresa: 'ambtotal', CACHE_DIR: c, readJson, agora }), p = q.propostas.find((x) => x.tipo === 'por_ads'), r = (o) => V.responder(Object.assign({ empresa: 'ambtotal', CACHE_DIR: c, readJson, agora, chave: p.chave, de: p.de, para: p.para, resposta: 'outro' }, o)); assert.throws(() => r({ valor: '100' }), /só o texto/); assert.strictEqual(r({ nota: 'com 10 reais por dia' }).propostas.find((x) => x.chave === p.chave).resposta, 'outro'); }

  /* E) a tela */
  { const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1], el = {}, ouve = {}, doc = { getElementById: (i) => el[i] || (el[i] = { id: i, value: '', innerHTML: '', focus() {}, addEventListener() {} }), querySelectorAll: () => [], addEventListener: (t, f) => { (ouve[t] = ouve[t] || []).push(f); } };
    const api = new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js + '\nreturn { lista: vListaP, ver: (x) => { r = x; }, tipos: PROPOSTA };')(doc, { search: '', pathname: '/' }, {}, async () => ({ status: 200, json: async () => ({ ok: false }) }), () => 0, () => {}); for (let i = 0; i < 6; i++) await new Promise((y) => setImmediate(y));
    const p = s.propostas.find((x) => x.tipo === 'por_ads'); api.ver({ simulacao: { propostas: [Object.assign({ resposta: null }, p)] } }); assert.ok(/<b>Quase ninguém vê: 0 visitas em 30 dias\.<\/b> Nos seus anúncios/.test(api.lista()), api.lista()); for (const t of V.TIPOS) assert.ok(api.tipos[t], 'o filtro da tela não conhece ' + t);
    for (const f of ouve.click) f({ target: { closest: () => ({ dataset: { opina: 'outro', chave: p.chave, de: String(p.de), para: '' } }) } }); assert.ok(/id="sugNota"/.test(api.lista()) && !/id="sugValor"/.test(api.lista())); }
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  console.log('ok — a tática conforme o perfil: o novo ganha promoção, o escondido ganha Ads com a conta da categoria, e nenhum dos dois sobe de preço');
})().catch((e) => { console.error(e); process.exit(1); });
