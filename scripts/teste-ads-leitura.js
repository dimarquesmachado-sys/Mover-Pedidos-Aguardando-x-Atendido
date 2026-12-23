'use strict';
/* Teste do cliente de LEITURA do Product Ads (lib/ads-leitura.js, 15/12/2026) — Etapa 3 da revisão consolidada do ChatGPT
   (14/12): só o transporte SIMULADO existe, só as rotas vigentes (campanhas e Ad Groups, api-version 2; o anunciante na 1, 22/12), a família
   desligada nunca é montada, a paginação não devolve lista incompleta como completa, e "não sei" nunca vira zero. */

const assert = require('assert');
const L = require('../lib/ads-leitura');

const AGORA = Date.parse('2026-12-15T15:00:00Z');
const D = { date_from: '2026-12-01', date_to: '2026-12-14' };
/* o transporte simulado: responde por um mapa (pedaço da URL → resposta) e guarda o que recebeu */
function simulado(mapa) {
  const vistos = [];
  const fn = async (req) => {
    vistos.push(req);
    for (const [pedaco, resp] of mapa) if (req.url.includes(pedaco)) return typeof resp === 'function' ? resp(req) : resp;
    return { status: 500, body: { message: 'sem resposta simulada pra ' + req.url } };
  };
  fn.vistos = vistos;
  return fn;
}
const cli = (t, m) => L.criar(Object.assign({ empresa: 'gira', site: 'MLB', advertiser_id: '123', modo: 'simulado', transporte: t, agora: AGORA }, m || {}));
const erro = async (p, codigo) => { try { await p; } catch (e) { assert.strictEqual(e.codigo, codigo, e.message); return e; } assert.fail('devia falhar com ' + codigo); };

(async () => {
  /* 1. a trava: modo desconhecido nada cria; o REAL só nas empresas autorizadas (23/12: Girassol e AMBTotal) e com a chave geral ligada */
  for (const modo of [undefined, 'producao', 'SIMULADO', 'REAL']) assert.throws(() => cli(simulado([]), { modo }), /modo desconhecido/);
  assert.strictEqual(cli(simulado([]), { modo: 'real' }).empresa, 'girassol');
  assert.strictEqual(cli(simulado([]), { modo: 'real', empresa: 'amb' }).empresa, 'ambtotal');
  for (const empresa of ['good', 'gimpo']) assert.throws(() => cli(simulado([]), { modo: 'real', empresa }), /leitura REAL não autorizada/);
  assert.deepStrictEqual(L.LEITURA_REAL_AUTORIZADA, ['girassol', 'ambtotal'], 'empresa nova só com a autorização dela no documento');
  process.env.ADS_LEITURA_REAL = 'desligada';
  try { assert.throws(() => cli(simulado([]), { modo: 'real' }), /desligada/); } finally { delete process.env.ADS_LEITURA_REAL; }
  assert.throws(() => cli(simulado([]), { empresa: 'xpto' }), /fora do cadastro/);
  assert.throws(() => cli(null), /sem o transporte/);
  assert.throws(() => cli(simulado([]), { site: 'BR' }), /site inválido/);
  assert.strictEqual(cli(simulado([])).empresa, 'girassol');

  /* 2. campanhas: a rota vigente, api-version 2, métricas, paginação até o total */
  {
    const pag = (offset) => offset === 0
      ? { status: 200, body: { paging: { total: 3, offset: 0, limit: 50 }, results: [{ id: 1, name: 'A', status: 'active', budget: 25, metrics: { cost: 10, clicks: 50, direct_units_quantity: 2, direct_amount: 200 } }, { id: 2, name: 'B', status: 'paused', budget: 10, metrics: {} }] } }
      : { status: 200, body: { paging: { total: 3, offset: 2, limit: 50 }, results: [{ id: 3, budget: 5 }] } };
    const t = simulado([['campaigns/search', (r) => pag(Number(new URL(r.url).searchParams.get('offset')))]]);
    const c = cli(t);
    const lista = await c.campanhas(D);
    assert.deepStrictEqual(lista.map((x) => x.id), [1, 2, 3]);
    const u = new URL(t.vistos[0].url);
    assert.strictEqual(u.pathname, '/advertising/MLB/advertisers/123/product_ads/campaigns/search');
    assert.deepStrictEqual([t.vistos[0].metodo, t.vistos[0].cabecalhos['api-version'], u.searchParams.get('date_from'), u.searchParams.get('limit'), t.vistos[1].url.includes('offset=2')], ['GET', '2', '2026-12-01', '50', true]);
    assert.ok(u.searchParams.get('metrics').split(',').every((m) => L.METRICAS.includes(m)));
    assert.deepStrictEqual(c.chamadas().map((x) => x.rota), ['campanhas', 'campanhas'], 'o volume de chamadas é contado');
    /* o que não veio fica null — nunca zero */
    assert.deepStrictEqual(L.linhaDaCampanha(lista[0]), { campanha: '1', nome: 'A', status: 'active', orcamento_dia: 25, roas_alvo: null, ads: 10, cliques: 50, unidades_ads: 2, receita_ads: 200, unidades_organicas: null, receita_organica: null });
    assert.deepStrictEqual([L.linhaDaCampanha(lista[1]).ads, L.linhaDaCampanha(lista[2]).cliques], [null, null]);
  }
  /* 3. paginação que não fecha: nunca devolve lista incompleta como completa */
  await erro(cli(simulado([['campaigns/search', { status: 200, body: { paging: { total: 5 }, results: [] } }]])).campanhas(D), 'NAO_SEI');
  await erro(cli(simulado([['campaigns/search', { status: 200, body: { results: [{ id: 1 }] } }]])).campanhas(D), 'NAO_SEI');
  await erro(cli(simulado([['campaigns/search', { status: 200, body: { paging: { total: 1000000 }, results: [{ id: 1 }] } }]])).campanhas(D), 'NAO_SEI');

  /* 4. os erros: conclusivo × "não sei" */
  const comResp = (resp) => cli(simulado([['campaigns/search', resp]])).campanhas(D);
  await erro(comResp({ status: 404, body: { message: 'No permissions found for user_id' } }), 'SEM_PRODUTO_ADS');
  await erro(comResp({ status: 403, body: {} }), 'SEM_PERMISSAO');
  await erro(comResp({ status: 401, body: {} }), 'SEM_PERMISSAO');
  await erro(comResp({ status: 404, body: { message: 'campaign not found' } }), 'NAO_ENCONTRADO');
  for (const st of [429, 500, 503]) await erro(comResp({ status: st, body: {} }), 'NAO_SEI');
  await erro(comResp({ status: 200, body: 'texto' }), 'NAO_SEI');
  await erro(cli(simulado([['/ad_groups/5', { status: 200, body: 'texto' }]])).adGroup('5', D), 'NAO_SEI');
  await erro(cli(async () => { throw new Error('ECONNRESET'); }).campanhas(D), 'NAO_SEI');

  /* 5. datas e métricas */
  for (const p of [{ date_from: '2026-12-10', date_to: '2026-12-01' }, { date_from: '2026-12-01', date_to: '2026-12-16' }, { date_from: '2026-09-01', date_to: '2026-12-01' },
    { date_from: '01/12/2026', date_to: '2026-12-14' }, { date_from: '2026-11-31', date_to: '2026-12-14' }, { date_from: '2026-12-01', date_to: '2026-02-30' }, {}]) await erro(cli(simulado([])).campanhas(p), 'PARAMETRO_INVALIDO');
  /* a beira da janela de 90 dias entra */
  await cli(simulado([['campaigns/search', { status: 200, body: { paging: { total: 0 }, results: [] } }]])).campanhas({ date_from: '2026-09-16', date_to: '2026-12-15' });
  await erro(cli(simulado([])).campanhas(Object.assign({ metricas: ['clicks', 'lucro'] }, D)), 'PARAMETRO_INVALIDO');

  /* 6. Ad Groups: busca por itens (filters[item_ids]), detalhe (métricas em maiúsculas), da campanha e os anúncios do grupo */
  {
    const t = simulado([
      ['ad_groups/search', { status: 200, body: { paging: { total: 2 }, results: [{ id: 77, ad_group_type: 'ITEM', ad_group_external_id: 'MLB1', campaign_id: 1, status: 'ACTIVE', metrics: { cost: 3, clicks: 9 } }, { id: 78, ad_group_type: 'FAMILY', ad_group_external_id: 'FAM9', campaign_id: 1 }] } }],
      ['/ad_groups/77/ads', { status: 200, body: { results: [] } }],
      ['/ad_groups/77', { status: 200, body: { id: 77 } }],
      ['/ad_groups/metrics', { status: 200, body: { results: [] } }],
    ]);
    const c = cli(t);
    const gs = await c.adGroupsPorItens(['MLB1', 'MLB2']);
    assert.ok(t.vistos[0].url.includes('/advertising/MLB/advertisers/123/product_ads/ad_groups/search?filters[item_ids]=MLB1,MLB2'), t.vistos[0].url);
    assert.deepStrictEqual(gs.map(L.linhaDoAdGroup).map((g) => [g.ad_group_id, g.tipo, g.anuncio, g.ads]), [['77', 'ITEM', 'MLB1', 3], ['78', 'FAMILY', null, null]]);
    await c.adGroup('77', D);
    assert.ok(/\/advertising\/MLB\/product_ads\/ad_groups\/77\?.*metrics=CLICKS,PRINTS/.test(t.vistos[1].url), t.vistos[1].url);
    await c.adGroupsDaCampanha('1', D);
    assert.ok(t.vistos[2].url.includes('/advertising/MLB/product_ads/campaigns/1/ad_groups/metrics?') && t.vistos[2].url.includes('metrics=clicks,'), t.vistos[2].url);
    await c.anunciosDoAdGroup('77', D);
    assert.ok(t.vistos[3].url.includes('/advertising/MLB/product_ads/ad_groups/77/ads?'), t.vistos[3].url);
    await erro(c.adGroupsPorItens([]), 'PARAMETRO_INVALIDO');
    await erro(c.adGroupsPorItens(['MLB1&x=1']), 'PARAMETRO_INVALIDO');
    /* id com barra (tentar montar outro caminho) é recusado antes de qualquer chamada */
    const antes = t.vistos.length;
    await erro(c.adGroup('77/../../marketplace/advertising/MLB/product_ads/ads/search', D), 'PARAMETRO_INVALIDO');
    await erro(c.anunciosDoAdGroup('', D), 'PARAMETRO_INVALIDO');
    assert.strictEqual(t.vistos.length, antes, 'nada saiu');
    await erro(cli(t, { advertiser_id: 'abc' }).campanhas(D), 'PARAMETRO_INVALIDO');
  }
  /* 7. o anunciante (22/12, conferido na documentação): Api-Version 1, o do site da empresa; nenhum, mais de um ou id
     fora do formato nunca vira "escolhi um"; uma rota A_CONFIRMAR não sai; e nenhuma rota do catálogo cai na lista negra */
  {
    const resp = (lista) => [['/advertising/advertisers', { status: 200, body: { advertisers: lista } }]];
    const t = simulado(resp([{ advertiser_id: 555, site_id: 'MLB', advertiser_name: 'Loja', account_name: 'MLB - X' }, { advertiser_id: 9, site_id: 'MLA' }]));
    const a = await cli(t, { advertiser_id: undefined }).anunciante();
    assert.deepStrictEqual(a, { advertiser_id: '555', site_id: 'MLB', nome: 'Loja' });
    const u = new URL(t.vistos[0].url);
    assert.deepStrictEqual([u.pathname, u.searchParams.get('product_id'), t.vistos[0].cabecalhos['api-version'], t.vistos[0].metodo], ['/advertising/advertisers', 'PADS', '1', 'GET']);
    await erro(cli(simulado(resp([{ advertiser_id: 9, site_id: 'MLA' }]))).anunciante(), 'NAO_ENCONTRADO');
    await erro(cli(simulado(resp([]))).anunciante(), 'NAO_ENCONTRADO');
    await erro(cli(simulado(resp([{ advertiser_id: 1, site_id: 'MLB' }, { advertiser_id: 2, site_id: 'MLB' }]))).anunciante(), 'AMBIGUO');
    for (const id of [0, 'abc', null, '12/3']) await erro(cli(simulado(resp([{ advertiser_id: id, site_id: 'MLB' }]))).anunciante(), 'NAO_SEI');
    await erro(cli(simulado([['/advertising/advertisers', { status: 200, body: {} }]])).anunciante(), 'NAO_SEI');
    await erro(cli(simulado([['/advertising/advertisers', { status: 404, body: { message: 'No permissions found for user_id' } }]])).anunciante(), 'SEM_PRODUTO_ADS');
    /* as outras rotas seguem na 2 */
    assert.ok(Object.entries(L.ROTAS).every(([n, r]) => (n === 'anunciante') === (r.versao_api === '1')));
    /* uma rota marcada A_CONFIRMAR não sai */
    const t2 = simulado(resp([{ advertiser_id: 555, site_id: 'MLB' }]));
    L.ROTAS.anunciante.estado = 'A_CONFIRMAR';
    try { await erro(cli(t2).anunciante(), 'ROTA_A_CONFIRMAR'); } finally { L.ROTAS.anunciante.estado = 'VIGENTE'; }
    assert.strictEqual(t2.vistos.length, 0, 'a rota a confirmar não sai');
    for (const [nome, r] of Object.entries(L.ROTAS)) assert.ok(!L.LISTA_NEGRA.some((re) => re.test(r.caminho)), nome);
    for (const morta of ['/marketplace/advertising/MLB/product_ads/campaigns', '/advertising/product_ads/ads/search', '/advertising/product_ads/campaigns/9/ads/metrics',
      '/advertising/advertisers/1/product_ads/items', '/advertising/product_ads_2/campaigns/9/metrics']) assert.ok(L.LISTA_NEGRA.some((re) => re.test(morta)), morta);
    /* e se alguém puser uma rota desligada no catálogo, a montagem recusa */
    L.ROTAS._teste = { caminho: '/marketplace/advertising/{site}/product_ads/campaigns', estado: 'VIGENTE' };
    try { assert.throws(() => L.montarUrl('_teste', { site: 'MLB' }), (e) => e.codigo === 'ROTA_DESLIGADA'); } finally { delete L.ROTAS._teste; }
    assert.ok(L.montarUrl('campanhas', { site: 'MLB', advertiser: '1' }).endsWith('/advertising/MLB/advertisers/1/product_ads/campaigns/search'));
  }
  console.log('ok — leitura de Product Ads: simulado, e real só na empresa autorizada; só rotas vigentes (campanhas e Ad Groups, api-version 2), lista negra, paginação sem lista incompleta, erros conclusivos × não sei, janela de 90 dias, métricas da documentação e null nunca vira zero');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
