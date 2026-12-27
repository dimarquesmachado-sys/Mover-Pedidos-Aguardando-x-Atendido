'use strict';
/* 📣 O ADS DE CADA ANÚNCIO, E O QUE SOBRA DEPOIS DE PAGAR ELE (25/12/2026), com o código de produção.
   A: o mapa (um anúncio por chamada, só os novos, o que não casa para a rodada, a recusa é uma só) · B: a conta · C: o painel e a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const A = require('../lib/ads-por-anuncio'), C = require('../lib/ads-coleta'), P = require('../lib/agentes-painel'), LA = require('../lib/ml-anuncios-leitura');
let semGasto = null;
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ads-anuncio-')); dirs.push(d); return d; };
const poe = (d, a, o) => { a = path.join(d, a); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, JSON.stringify(o)); };
const readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } };
const agora = Date.parse('2026-12-25T10:00:00-03:00'), DIA_MS = 864e5;
const anuncios = (d, ids) => poe(d, path.join(LA.PASTA, '2026-12-24.json'), { dia: '2026-12-24', lido_em: '2026-12-24T05:00:00Z', nivel: '5_green', anuncios: ids.map((id) => ({ id, titulo: 'T ' + id, skus: [id.slice(3)], sem_sku: 0, preco: 100, tipo: 'gold_pro' })), tarifas: {}, pesos: {}, nao_lidos: [] });
/* o ML de mentira: o grupo de cada anúncio, pela regra dada */
function ml(regra) {
  const vistos = [], f = async (url, op) => { const u = new URL(url); assert.strictEqual(op.method, 'GET');
    if (u.pathname === '/advertising/advertisers') return { status: 200, json: async () => ({ advertisers: [{ advertiser_id: 5, site_id: 'MLB' }] }) };
    const id = u.searchParams.get('filters[item_ids]'); vistos.push(id); const g = regra(id);
    return { status: Array.isArray(g) ? 200 : g, json: async () => (Array.isArray(g) ? { paging: { total: g.length, offset: 0, limit: 50 }, results: g } : { message: 'x' }) }; };
  f.vistos = vistos; return f;
}
const base = (d, f, o) => Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, garantirTokenML: async () => 'tk-secreto', fetch: f, dorme: async () => {}, agora }, o);
const item = (id, g) => [{ id: g, ad_group_type: 'ITEM', ad_group_external_id: id }], familia = (g) => [{ id: g, ad_group_type: 'FAMILY', ad_group_external_id: '999' }];

(async () => {
  /* ═══ A ═══ */
  let d = pasta(); anuncios(d, ['MLB1', 'MLB2', 'MLB3', 'MLB4']);
  const regra = (id) => ({ MLB1: item('MLB1', 11), MLB2: familia(20), MLB3: familia(20), MLB4: [] }[id]);
  let f = ml(regra), r = await A.mapear(base(d, f));
  assert.deepStrictEqual([r, f.vistos], [{ perguntados: 4, com_ads: 3, faltam: 0, falhou: null }, ['MLB1', 'MLB2', 'MLB3', 'MLB4']], 'um anúncio por chamada');
  const guardado = fs.readFileSync(path.join(d, A.ARQ), 'utf8'); assert.ok(!guardado.includes('tk-secreto'));
  assert.deepStrictEqual(JSON.parse(guardado).itens.MLB4, { em: new Date(agora).toISOString(), titulo: 'T MLB4', grupos: [], atuais: [] });
  assert.deepStrictEqual([A.texto(r), A.texto(await A.mapear(base(d, f))), f.vistos.length], ['4 anúncio(s) perguntado(s), 3 em Ads', 'nenhum anúncio novo', 4], 'já perguntado não vai de novo');
  /* depois de uma semana: pergunta de novo, e o grupo antigo fica (os dias lidos são dele) */
  f = ml((id) => (id === 'MLB1' ? item('MLB1', 12) : [])); await A.mapear(base(d, f, { agora: agora + 6 * DIA_MS })); assert.strictEqual(f.vistos.length, 0);
  await A.mapear(base(d, f, { agora: agora + 7 * DIA_MS })); assert.deepStrictEqual([f.vistos.length, readJson(path.join(d, A.ARQ)).itens.MLB1.grupos, readJson(path.join(d, A.ARQ)).itens.MLB2.grupos], [4, ['11', '12'], ['20']]);
  /* e onde ele está AGORA é outra coisa (Codex #2182): o que mudou de grupo, e o que saiu do Ads */
  assert.deepStrictEqual(['MLB1', 'MLB2'].map((q) => readJson(path.join(d, A.ARQ)).itens[q].atuais), [['12'], []]);
  /* parou no meio: o que veio fica, a recusa vale pra todas as leituras de Ads, e depois continua */
  d = pasta(); anuncios(d, ['MLB1', 'MLB2', 'MLB3', 'MLB4']); f = ml((id) => (id === 'MLB3' ? 429 : regra(id))); r = await A.mapear(base(d, f));
  assert.deepStrictEqual([r.perguntados, r.faltam, /429/.test(r.falhou), f.vistos.length, Object.keys(readJson(path.join(d, A.ARQ)).itens)], [2, 2, true, 3, ['MLB1', 'MLB2']]);
  assert.throws(() => A.texto(r), /depois de 2 anúncio\(s\); faltam 2/); assert.ok(C.recusaRecente(d, agora));
  r = await A.mapear(base(d, f, { agora: agora + 14 * 60000 })); assert.deepStrictEqual([r.recusado, f.vistos.length, /^PULADO/.test(A.texto(r))], [true, 3, true]);
  f = ml(regra); r = await A.mapear(base(d, f, { agora: agora + 15 * 60000 })); assert.deepStrictEqual([r.perguntados, f.vistos], [2, ['MLB3', 'MLB4']]);
  /* 404 é "não está em Ads"; o que não casa não vira mapa */
  d = pasta(); anuncios(d, ['MLB1']); assert.deepStrictEqual(await A.mapear(base(d, ml(() => 404))), { perguntados: 1, com_ads: 0, faltam: 0, falhou: null });
  for (const g of [item('MLB777', 1), Array.from({ length: 6 }, (_, i) => familia(i + 1)[0]), [{ ad_group_type: 'FAMILY' }]]) { const v = pasta(); anuncios(v, ['MLB1']); r = await A.mapear(base(v, ml(() => g))); assert.ok(r.falhou && r.perguntados === 0 && !fs.existsSync(path.join(v, A.ARQ)), JSON.stringify(g).slice(0, 80)); }
  await assert.rejects(A.mapear(base(d, f, { empresa: 'good' })), /não está liberada/);
  { const v = pasta(); f = ml(regra); assert.deepStrictEqual([(await A.mapear(base(v, f))).perguntados, f.vistos.length], [0, 0], 'sem a leitura dos anúncios não há o que perguntar'); }
  { const v = pasta(); anuncios(v, ['MLB1', 'MLB4']); f = ml(regra); const p = A.mapear(base(v, f)); assert.deepStrictEqual([A.rodando(v), (await A.mapear(base(v, f))).rodando], [true, true]); await p; assert.deepStrictEqual([A.rodando(v), f.vistos.length], [false, 2]); }

  /* o teto conta todas as chamadas: a do anunciante e as páginas */
  { const v = pasta(), ids = Array.from({ length: 160 }, (_, i) => 'MLB' + (1000 + i)); anuncios(v, ids); let n = 0; const fe = ml(() => []), conta = async (u, op) => { n++; return fe(u, op); };
    r = await A.mapear(base(v, conta)); assert.deepStrictEqual([n, r.perguntados, r.faltam, r.falhou, C.recusaRecente(v, agora)], [150, 149, 11, null, null]);
    r = await A.mapear(base(v, conta)); assert.deepStrictEqual([n, r.perguntados, r.faltam], [162, 11, 0]);
    const w = pasta(); anuncios(w, ['MLB1']); n = 0; const semFim = async (u, op) => { n++; const q = new URL(u).searchParams; return q.get('filters[item_ids]') ? { status: 200, json: async () => ({ paging: { total: 9999 }, results: familia(20) }) } : fe(u, op); };
    r = await A.mapear(base(w, semFim)); assert.ok(n <= 150 && r.falhou && r.perguntados === 0, n + ' ' + r.falhou); }

  /* ═══ B ═══ */
  assert.deepStrictEqual(A.sobraDe([{ ok: true, sobra: 10 }]), { de: 10, ate: 10 });
  assert.deepStrictEqual(A.sobraDe([{ ok: true, sobra: 10, flex: { ok: true, de: -1, ate: 2 } }, { ok: true, sobra: 12, flex: { ok: true, de: 15, ate: null } }]), { de: -1, ate: 15 });
  assert.deepStrictEqual([A.sobraDe([{ ok: false, falta: ['outra entrega além do Flex'], logistica: 'Flex', flex: { ok: true, de: 3, ate: 6 } }]), /Flex/.test(A.sobraDe([{ ok: false, falta: ['y'], logistica: 'Flex', flex: { ok: false, falta: ['x'] } }]).falta)], [{ de: 3, ate: 6 }, true], 'só Flex: vale a conta do Flex');
  assert.deepStrictEqual([A.sobraDe([{ ok: true, sobra: 10 }, { ok: false, falta: ['o custo'] }]).falta, /Flex/.test(A.sobraDe([{ ok: true, sobra: 10, flex: { ok: false, falta: ['x'] } }]).falta), /não está ativo/.test(A.sobraDe([]).falta)], ['o custo', true, true]);
  const s = (o) => A.situacao(Object.assign({ gasto: 30, unidades: 2, outras: 0, depois_de: 1, depois_ate: 2 }, o)).nivel;
  assert.deepStrictEqual([s({}), s({ depois_de: -1 }), s({ depois_de: -2, depois_ate: -1 }), s({ depois_de: -2, depois_ate: -1, outras: 50 }), s({ unidades: 0 }), s({ unidades: 0, gasto: 19 }), s({ unidades: 0, outras: 9 }), s({ gasto: 0 }), s({ unidades: null }), s({ falta: 'x' })],
    ['bom', 'atencao', 'ruim', 'atencao', 'ruim', 'nd', 'atencao', 'nd', 'nd', 'nd']);
  d = pasta(); anuncios(d, ['MLB1', 'MLB2', 'MLB3', 'MLB4', 'MLB5']);
  poe(d, A.ARQ, { itens: { MLB1: { em: new Date(agora).toISOString(), titulo: 'a', grupos: ['11', '12'] }, MLB2: { em: 'x', titulo: 'b', grupos: ['20'] }, MLB3: { em: 'x', grupos: ['20'] }, MLB4: { em: 'x', grupos: ['40'] }, MLB9: { em: 'x', titulo: 'saiu', grupos: ['20', '90'] } } });
  const g = (id, cost, un, dir, ind) => ({ campanha: '1', ad_group_id: id, metricas: { cost, clicks: 2, direct_units_quantity: un, direct_amount: dir, indirect_amount: ind } });
  const dia = (n, grupos) => poe(d, path.join(C.PASTA, n + '.json'), { dia: n, campanhas: [], grupos });
  dia('2026-12-20', [g('11', 10.1, 1, 100, 0), g('20', 30, 2, 200, 40), g('77', 5, 1, 50, 5), g('90', 8, 1, 60, 0), g('78', 0, 0, 0, 0)]);
  dia('2026-12-21', [g('12', 5.2, 1, 100, 0), g('20', 30, 1, 100, 0), g('40', 25, null, 0, 0)]); dia('2026-12-10', [g('11', 999, 0, 0, 0)]);
  poe(d, path.join(C.PASTA, 'parciais.json'), { dias: {} }); poe(d, path.join(C.PASTA, '2026-12-22.tentativa.json'), {});
  const linhas = [{ anuncio: 'MLB1', titulo: 'Um', sku: 'S1', tipo: 'Premium', ok: true, sobra: 20, flex: { ok: true, de: 5, ate: null } }, { anuncio: 'MLB2', titulo: 'Dois', ok: true, sobra: 15 }, { anuncio: 'MLB3', titulo: 'Três', ok: true, sobra: 25 }, { anuncio: 'MLB4', ok: true, sobra: 1 }];
  let m = A.montar({ CACHE_DIR: d, de: '2026-12-17', ate: '2026-12-23', linhas, agora }); const q = (id) => m.lista.find((x) => x.anuncios.some((y) => y.anuncio === id));
  assert.deepStrictEqual([m.dias, m.ultimo, m.fora, m.perguntar, m.lista.map((x) => x.anuncios.map((y) => y.anuncio).join('+'))], [2, '2026-12-21', { grupos: 1, gasto: 5, vendas: 55 }, 4, ['MLB2+MLB3+MLB9', 'MLB4', 'MLB1', 'MLB9']]);
  assert.deepStrictEqual([q('MLB1').gasto, q('MLB1').unidades, q('MLB1').depois_de, q('MLB1').depois_ate, q('MLB1').situacao.nivel], [15.3, 2, -5.3, 24.7, 'atencao'], 'mudou de grupo no meio: uma linha só');
  assert.deepStrictEqual([q('MLB2').gasto, q('MLB2').outras, q('MLB2').depois_de, q('MLB2').depois_ate, q('MLB2').anuncios[2].titulo], [60, 40, -15, 15, 'saiu'], 'o do grupo que saiu do ar não trava a conta');
  { const w = pasta(); poe(w, A.ARQ, { itens: { MLB1: { em: 'x', grupos: ['11'] } } }); poe(w, path.join(C.PASTA, '2026-12-20.json'), { dia: '2026-12-20', campanhas: [], grupos: [g('11', null, 2, 100, 0)] }); const y = A.montar({ CACHE_DIR: w, de: '2026-12-20', ate: '2026-12-20', linhas, agora }).lista[0]; semGasto = y;
    assert.deepStrictEqual([y.gasto, y.antes_de, y.antes_ate, y.depois_de, y.situacao.nivel], [null, 10, 40, undefined, 'nd'], 'sem o gasto, o antes ainda sai'); }
  assert.deepStrictEqual([q('MLB4').unidades, q('MLB4').depois_de, q('MLB4').situacao.nivel], [null, undefined, 'nd'], 'o que o ML não mandou não vira zero');
  assert.deepStrictEqual([/não está ativo/.test(m.lista[3].falta), m.lista[3].depois_de], [true, undefined]);
  assert.deepStrictEqual(A.montar({ CACHE_DIR: pasta(), de: '2026-12-17', ate: '2026-12-23', linhas: [], agora }), { dias: 0, ultimo: null, lista: [], fora: null, perguntar: 0, tem_anuncios: false, lendo: false });

  /* ═══ C ═══ */
  dia('2026-12-22', [g('40', 25, 0, 0, 0)]); poe(d, path.join(C.PASTA, '2026-12-21.json'), { dia: '2026-12-21', campanhas: [], grupos: [g('40', 25, 0, 0, 0)] });
  const v = P.montar({ empresa: 'ambtotal', CACHE_DIR: d, readJson, agora, env: {}, dias: 7 });
  assert.ok(v.ads.por_anuncio.lista.length === 4 && v.atencoes.some((a) => a.nivel === 'ruim' && /^1 anúncio não paga o próprio Ads: R\$ 50,00/.test(a.texto)), JSON.stringify(v.atencoes)); assert.strictEqual(v.margem.linhas, undefined);
  assert.strictEqual(P.montar({ empresa: 'good', CACHE_DIR: d, readJson, agora, env: {}, dias: 7 }).ads.por_anuncio.perguntar, 0, 'onde não pode ler, não oferece');
  { const js = /<script>\n'use strict';([\s\S]*)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1]; new vm.Script(js);
    const el = {}, doc = { getElementById: (i) => el[i] || (el[i] = { addEventListener() {} }), querySelectorAll: () => [], addEventListener() {} }, espera = [];
    const api = new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js + '\nreturn { ver: (x) => { r = x; return porAnuncio(); }, acompanhar };')(doc, { search: '', pathname: '/' }, {}, () => new Promise(() => {}), (fn) => { espera.push(fn); }, () => {});
    const tela = (o) => api.ver({ ads: { autorizada: true, dias: 7, por_anuncio: Object.assign({}, m, o) } });
    let h = tela({ perguntar: 3 }); assert.ok(/R\$\u00a0-5,30 a R\$\u00a024,70/.test(h) && /3 anúncios no mesmo grupo/.test(h) && /R\$\u00a040,00 de outros produtos/.test(h) && /Sem anúncio identificado: R\$\u00a05,00/.test(h) && /id="lerFaltam">Identificar 3 anúncios/.test(h) && !/NaN|undefined|null/.test(h), h);
    assert.ok(!/lerFaltam/.test(tela({ perguntar: 0 })) && /não está ativo\.<\/div>/.test(tela({ perguntar: 0 })) && /aba Margem/.test(tela({ tem_anuncios: false }))); assert.strictEqual(tela({ dias: 0 }), '');
    h = tela({ lendo: true }); assert.ok(/Identificando/.test(h) && !/lerFaltam/.test(h)); api.acompanhar(); assert.strictEqual(espera.length, 1, 'acompanha até acabar'); tela({}); api.acompanhar(); assert.strictEqual(espera.length, 1); 
    h = tela({ lista: [semGasto, q('MLB4')] }); assert.ok(/R\$\u00a010,00 a R\$\u00a040,00/.test(h) && !/NaN|undefined/.test(h), h);
    assert.ok(!/<img src=x/.test(tela({ lista: [Object.assign({}, m.lista[0], { anuncios: [{ anuncio: 'MLB1', titulo: '<img src=x onerror=1>' }] })] }))); }
  { const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'noturna-empresa.js'), 'utf8'), i = src.indexOf("leituraRealAutorizada(EMP)) {\n      await etapa('Product Ads"), j = src.indexOf("etapa('Product Ads do Mercado Livre (o grupo de cada anúncio)'"); assert.ok(i > 0 && j > i && j - i < 2500, 'a etapa fica dentro da guarda da autorização'); }
  console.log('ok — o Ads de cada anúncio: o grupo é perguntado um anúncio por vez e só os novos, a conta usa a sobra de cada anúncio (nunca média), e o gasto sem dono aparece à parte');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exitCode = 1; }).finally(() => { for (const x of dirs) fs.rmSync(x, { recursive: true, force: true }); });
