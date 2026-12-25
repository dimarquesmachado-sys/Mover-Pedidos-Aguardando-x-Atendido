'use strict';
/* Teste da leitura REAL de Product Ads de cada dia (lib/ads-coleta.js, 23/12/2026) — o dono autorizou só na Girassol, com a
   condição "Só nao podemos ferir as normas do mlivre": só GET na API oficial com o token da empresa, uma rodada por dia,
   teto de chamadas, para no primeiro erro sem gravar foto pela metade, nada de token no arquivo, 13 meses de retenção. */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('../lib/ads-coleta');

const AGORA = Date.parse('2026-12-23T12:00:00Z');
const DIA = '2026-12-21';                       /* D-2 em São Paulo */
const TOKEN = 'TOKEN-SECRETO-DO-TESTE-123';

function pasta() { return fs.mkdtempSync(path.join(os.tmpdir(), 'ads-coleta-')); }
/* o fetch falso: responde por um mapa (pedaço da URL → corpo ou { status, body }) e guarda o que recebeu */
function ml(mapa) {
  const vistos = [];
  const f = async (url, opt) => {
    vistos.push({ url, opt });
    for (const [pedaco, r] of mapa) if (url.includes(pedaco)) {
      const resp = typeof r === 'function' ? await r(url) : r;
      const st = resp && resp.status ? resp.status : 200;
      const corpo = resp && resp.status ? resp.body : resp;
      return { status: st, json: async () => corpo };
    }
    return { status: 500, json: async () => ({ message: 'sem resposta pra ' + url }) };
  };
  f.vistos = vistos;
  return f;
}
const ANUNCIANTE = ['/advertising/advertisers', { advertisers: [{ advertiser_id: 777, site_id: 'MLB', advertiser_name: 'Girassol' }] }];
const CAMPANHAS = ['campaigns/search', { paging: { total: 2, offset: 0, limit: 50 }, results: [
  { id: 11, name: 'Luminárias', status: 'active', budget: 55, metrics: { cost: 10.5, clicks: 30, direct_amount: 200 } },
  { id: 12, name: 'Ferramentas', status: 'active', budget: 25, metrics: { clicks: 3 } }] }];
const GRUPOS = ['/ad_groups/metrics', (url) => ({ date: DIA, results: [{ ad_group_id: url.includes('/campaigns/11/') ? 901 : 902, metrics: { cost: 1, prints: 50 } }] })];
const base = (m) => Object.assign({ empresa: 'gira', garantirTokenML: async () => TOKEN, agora: AGORA, dorme: async () => {} }, m || {});
/* uma espera que nunca volta faria o Node sair calado (sem nada pendente) e o teste "passar": só vale se chegou ao fim */
let chegouAoFim = false;
process.on('exit', (cod) => { if (!cod && !chegouAoFim) { console.error('FALHOU: o teste não chegou ao fim (alguma espera pendurou)'); process.exitCode = 1; } });
const erro = async (p, re) => { try { await p; } catch (e) { assert.ok(re.test((e.codigo || '') + ' ' + e.message), e.message); return e; } assert.fail('devia falhar: ' + re); };

(async () => {
  /* 1. só a empresa autorizada; nada sai pra outra (nem com a chave geral desligada) */
  {
    const f = ml([ANUNCIANTE]);
    /* a própria coleta recusa (além do cliente) */
    for (const empresa of ['good', 'gimpo']) await erro(C.coletarDia(base({ empresa, CACHE_DIR: pasta(), fetch: f })), /ads-coleta: leitura real de Ads não autorizada/);
    process.env.ADS_LEITURA_REAL = 'desligada';
    try { await erro(C.coletarDia(base({ CACHE_DIR: pasta(), fetch: f })), /não autorizada/); } finally { delete process.env.ADS_LEITURA_REAL; }
    assert.strictEqual(f.vistos.length, 0, 'nenhuma chamada saiu');
  }
  /* 2. o dia inteiro: anunciante (Api-Version 1) → campanhas → grupos de cada campanha; a foto de D-2 gravada, sem token */
  const dir = pasta();
  {
    const f = ml([ANUNCIANTE, CAMPANHAS, GRUPOS]);
    const pausas = [];
    const foto = await C.coletarDia(base({ CACHE_DIR: dir, fetch: f, dorme: async (ms) => { pausas.push([ms, f.vistos.length]); } }));
    assert.strictEqual(foto.dia, DIA);
    /* o ritmo (Codex #1507): uma pausa ANTES de cada chamada depois da 1ª — no transporte, paginação incluída */
    assert.deepStrictEqual(pausas, [[400, 1], [400, 2], [400, 3]]);
    assert.deepStrictEqual(f.vistos.map((v) => v.opt.method), ['GET', 'GET', 'GET', 'GET']);
    assert.ok(f.vistos.every((v) => v.url.startsWith('https://api.mercadolibre.com/') && v.opt.headers.Authorization === 'Bearer ' + TOKEN));
    assert.deepStrictEqual(f.vistos.map((v) => v.opt.headers['api-version']), ['1', '2', '2', '2']);
    assert.ok(f.vistos[1].url.includes('/advertising/MLB/advertisers/777/product_ads/campaigns/search') && f.vistos[1].url.includes('date_from=' + DIA + '&date_to=' + DIA), f.vistos[1].url);
    assert.ok(f.vistos[2].url.includes('/advertising/MLB/product_ads/campaigns/11/ad_groups/metrics'), f.vistos[2].url);
    assert.strictEqual(foto.chamadas, 4);
    const arq = path.join(dir, C.PASTA, DIA + '.json');
    const txt = fs.readFileSync(arq, 'utf8');
    assert.ok(!txt.includes(TOKEN), 'o token nunca vai pro arquivo');
    const lida = JSON.parse(txt);
    assert.deepStrictEqual([lida.advertiser_id, lida.campanhas.map((c) => c.campanha), lida.grupos.map((g) => [g.campanha, g.ad_group_id])], ['777', ['11', '12'], [['11', '901'], ['12', '902']]]);
    /* o que não veio fica null — nunca zero */
    assert.deepStrictEqual([lida.campanhas[0].metricas.cost, lida.campanhas[1].metricas.cost, lida.campanhas[1].metricas.clicks, lida.grupos[0].metricas.clicks], [10.5, null, 3, null]);
    assert.ok(!fs.existsSync(arq + '.tmp'));
  }
  /* 3. uma rodada por dia: a foto já gravada não é lida de novo */
  {
    const f = ml([ANUNCIANTE, CAMPANHAS, GRUPOS]);
    assert.deepStrictEqual(await C.coletarDia(base({ CACHE_DIR: dir, fetch: f })), { dia: DIA, pulado: true });
    assert.strictEqual(f.vistos.length, 0);
    assert.ok(/já gravada/.test(await C.fotoDaMadrugada(base({ CACHE_DIR: dir, fetch: f }))));
  }
  /* 3a. (23/12) o formato REAL: uma lista por dia, [{ date, results }] — lê só a entrada do dia pedido; lista vazia = nenhum grupo */
  {
    const d = pasta();
    const lista = ['/ad_groups/metrics', (url) => [{ date: '2026-12-20', results: [{ ad_group_id: 1, metrics: { cost: 99 } }] }, { date: DIA, results: [{ ad_group_id: url.includes('/campaigns/11/') ? 901 : 902, metrics: { cost: 3.5 } }] }]];
    const foto = await C.coletarDia(base({ CACHE_DIR: d, fetch: ml([ANUNCIANTE, CAMPANHAS, lista]) }));
    assert.deepStrictEqual(foto.grupos.map((g) => [g.ad_group_id, g.metricas.cost]), [['901', 3.5], ['902', 3.5]]);
    const f2 = await C.coletarDia(base({ CACHE_DIR: pasta(), fetch: ml([ANUNCIANTE, CAMPANHAS, ['/ad_groups/metrics', []]]) }));
    assert.deepStrictEqual(f2.grupos, []);
  }
  /* 3b. a AMBTotal (autorizada em 23/12) lê do mesmo jeito, na pasta dela e com a marca dela na foto */
  {
    const d = pasta();
    const foto = await C.coletarDia(base({ empresa: 'amb', CACHE_DIR: d, fetch: ml([ANUNCIANTE, CAMPANHAS, GRUPOS]) }));
    assert.strictEqual(foto.empresa, 'ambtotal');
    assert.ok(fs.existsSync(path.join(d, C.PASTA, DIA + '.json')));
  }
  /* 4. erro no meio (429, 5xx, results faltando, grupo sem id, anunciante sem Product Ads): para e NÃO grava foto pela metade;
        e a tentativa do dia fica anotada: rodar de novo no mesmo dia não vai ao ML, e a falha segue aparecendo (Codex #1507) */
  for (const [caso, grupos, re] of [
    ['429', ['/ad_groups/metrics', { status: 429, body: {} }], /NAO_SEI/],
    ['500', ['/ad_groups/metrics', { status: 500, body: {} }], /NAO_SEI/],
    ['sem results', ['/ad_groups/metrics', { date: DIA, paging: { total: 0 } }], /NAO_SEI.*sem a lista results — o ML mandou os campos date,paging$/],
    ['lista sem o dia', ['/ad_groups/metrics', [{ ad_group_id: 1, metrics: { cost: 2 } }]], /sem o dia 2026-12-21 — o ML mandou uma lista de 1 item\(ns\) com os campos ad_group_id,metrics$/],
    ['lista com o dia repetido', ['/ad_groups/metrics', [{ date: DIA, results: [] }, { date: DIA, results: [] }]], /dia 2026-12-21 repetido/],
    ['lista do dia sem results', ['/ad_groups/metrics', [{ date: DIA }]], /sem a lista results/],
    ['objeto de outro dia', ['/ad_groups/metrics', { date: '2026-12-20', results: [] }], /de outro dia \(2026-12-20\)/],
    ['objeto vazio', ['/ad_groups/metrics', {}], /o ML mandou um objeto vazio$/],
    ['grupo sem id', ['/ad_groups/metrics', { results: [{ metrics: {} }] }], /NAO_SEI.*ad_group_id/],
  ]) {
    const d = pasta();
    const f = ml([ANUNCIANTE, CAMPANHAS, grupos]);
    await erro(C.coletarDia(base({ CACHE_DIR: d, fetch: f })), re);
    assert.ok(!fs.existsSync(path.join(d, C.PASTA, DIA + '.json')), caso + ': foto pela metade gravada');
    assert.strictEqual(f.vistos.length, 3, caso + ': insistiu depois do erro');
    const tent = JSON.parse(fs.readFileSync(path.join(d, C.PASTA, DIA + '.tentativa.json'), 'utf8'));
    assert.ok(/NAO_SEI/.test(tent.erro), caso + ': a falha não ficou anotada');
    const f2 = ml([ANUNCIANTE, CAMPANHAS, GRUPOS]);
    assert.strictEqual((await C.coletarDia(base({ CACHE_DIR: d, fetch: f2 }))).falhou, tent.erro);
    await erro(C.fotoDaMadrugada(base({ CACHE_DIR: d, fetch: f2 })), /já falhou.*só amanhã/);
    assert.strictEqual(f2.vistos.length, 0, caso + ': uma segunda rodada no mesmo dia foi ao ML');
  }
  /* a tentativa é anotada ANTES da 1ª chamada: um reinício no meio (anotação sem erro e sem foto) também não refaz o dia */
  {
    const d = pasta();
    const p = path.join(d, C.PASTA);
    let anotadaAntes = null;
    const f = ml([ANUNCIANTE, CAMPANHAS, GRUPOS]);
    const espia = async (url, opt) => { if (anotadaAntes === null) anotadaAntes = fs.existsSync(path.join(p, DIA + '.tentativa.json')); return f(url, opt); };
    await C.coletarDia(base({ CACHE_DIR: d, fetch: espia }));
    assert.strictEqual(anotadaAntes, true, 'a 1ª chamada saiu antes de anotar a tentativa');
    const d2 = pasta();
    fs.mkdirSync(path.join(d2, C.PASTA), { recursive: true });
    fs.writeFileSync(path.join(d2, C.PASTA, DIA + '.tentativa.json'), JSON.stringify({ dia: DIA, erro: null }));
    const f3 = ml([ANUNCIANTE, CAMPANHAS, GRUPOS]);
    await erro(C.fotoDaMadrugada(base({ CACHE_DIR: d2, fetch: f3 })), /já falhou \(a tentativa de hoje não terminou\)/);
    assert.strictEqual(f3.vistos.length, 0);
  }
  {
    await erro(C.fotoDaMadrugada(base({ CACHE_DIR: pasta(), fetch: ml([['/advertising/advertisers', { status: 404, body: { message: 'No permissions found for user_id' } }]]) })), /SEM_PRODUTO_ADS/);
    await erro(C.fotoDaMadrugada(base({ CACHE_DIR: pasta(), fetch: ml([ANUNCIANTE, ['campaigns/search', { results: [{ id: 'x1' }], paging: { total: 1 } }]]) })), /campanha sem id/);
    await erro(C.coletarDia(base({ CACHE_DIR: pasta(), garantirTokenML: async () => { throw new Error('token não configurado'); }, fetch: ml([ANUNCIANTE]) })), /NAO_SEI/);
  }
  /* 4b. (Codex #1545) dia inexistente ou fora da janela: recusa ANTES de anotar a tentativa e sem ir ao ML */
  for (const dia of ['2026-11-31', '2026-02-30', '2020-01-01', '2026-12-24']) {
    const d = pasta();
    const f = ml([ANUNCIANTE, CAMPANHAS, GRUPOS]);
    await erro(C.coletarDia(base({ CACHE_DIR: d, fetch: f, dia })), /PARAMETRO_INVALIDO/);
    assert.strictEqual(f.vistos.length, 0, dia + ': foi ao ML');
    assert.ok(!fs.existsSync(path.join(d, C.PASTA, dia + '.tentativa.json')), dia + ': gastou a tentativa');
  }
  /* 5. teto de chamadas: conta com campanhas demais para antes de passar do teto */
  {
    const muitas = Array.from({ length: 120 }, (_, i) => ({ id: 1000 + i, metrics: {} }));
    const f = ml([ANUNCIANTE, ['campaigns/search', (url) => { const off = Number(new URL(url).searchParams.get('offset')); return { paging: { total: 120 }, results: muitas.slice(off, off + 50) }; }], ['/ad_groups/metrics', { results: [] }]]);
    const d = pasta();
    await erro(C.coletarDia(base({ CACHE_DIR: d, fetch: f })), /mais de 80 chamadas/);
    assert.ok(f.vistos.length <= C.TETO_CHAMADAS, f.vistos.length);
    assert.ok(!fs.existsSync(path.join(d, C.PASTA, DIA + '.json')));
  }
  /* 6. o transporte: só GET, só a API do ML, prazo por chamada (estouro vira "não sei", não pendura) */
  {
    const t = C.transporteML({ garantirTokenML: async () => TOKEN, fetch: ml([]) });
    await assert.rejects(t({ metodo: 'POST', url: 'https://api.mercadolibre.com/x' }), /só GET/);
    await assert.rejects(t({ metodo: 'GET', url: 'https://outro.com/advertising/advertisers' }), /fora da API/);
    const mudo = C.transporteML({ garantirTokenML: async () => TOKEN, fetch: () => new Promise(() => {}), prazoMs: 50 });
    const r = await mudo({ metodo: 'GET', url: 'https://api.mercadolibre.com/advertising/advertisers' });
    assert.strictEqual(r.status, null);
    const semToken = C.transporteML({ garantirTokenML: async () => null, fetch: ml([]) });
    assert.strictEqual((await semToken({ metodo: 'GET', url: 'https://api.mercadolibre.com/x' })).status, 401);
    assert.throws(() => C.transporteML({ fetch: ml([]) }), /sem o token/);
  }
  /* 7. retenção: só as fotos com mais de 13 meses (396 dias: o corte é 22/11/2025) saem; arquivo de outro nome fica */
  {
    const d = pasta();
    const p = path.join(d, C.PASTA);
    fs.mkdirSync(p, { recursive: true });
    for (const f of ['2025-11-01.json', '2025-11-01.tentativa.json', '2025-11-21.json', '2025-11-22.json', '2026-06-01.json', 'leia-me.txt', '0-notas.txt']) fs.writeFileSync(path.join(p, f), '{}');
    const foto = await C.coletarDia(base({ CACHE_DIR: d, fetch: ml([ANUNCIANTE, CAMPANHAS, GRUPOS]) }));
    assert.strictEqual(foto.podadas, 3);
    assert.deepStrictEqual(fs.readdirSync(p).sort(), ['0-notas.txt', '2025-11-22.json', '2026-06-01.json', DIA + '.json', DIA + '.tentativa.json', 'leia-me.txt']);
  }
  /* 7b. o estado mostra a tentativa de início mais NOVO (não a do dia mais novo) */
  {
    const d = pasta();
    const p = path.join(d, C.PASTA);
    fs.mkdirSync(p, { recursive: true });
    fs.writeFileSync(path.join(p, '2026-12-21.tentativa.json'), JSON.stringify({ dia: '2026-12-21', inicio: '2026-12-23T14:28:40Z', erro: 'velho' }));
    fs.writeFileSync(path.join(p, '2026-12-20.tentativa.json'), JSON.stringify({ dia: '2026-12-20', inicio: '2026-12-23T15:37:52Z', erro: 'novo' }));
    assert.deepStrictEqual(C.estado(d).tentativa, { dia: '2026-12-20', inicio: '2026-12-23T15:37:52Z', erro: 'novo' });
  }
  /* 7c. (23/12) um PERÍODO: dia a dia do mais antigo pro mais novo, pula o já lido sem chamar o ML, para no 1º erro;
         período inválido nada chama; e o estado resume cada dia guardado (sem dado não vira zero) */
  {
    /* o ML falso devolve as métricas do dia pedido (o formato real: a data da entrada é a do pedido) */
    const GRUPOS_DIA = ['/ad_groups/metrics', (url) => ({ date: new URL(url).searchParams.get('date_from'), results: [{ ad_group_id: url.includes('/campaigns/11/') ? 901 : 902, metrics: { cost: 1, prints: 50 } }] })];
    const d = pasta();
    let f = ml([ANUNCIANTE, CAMPANHAS, GRUPOS_DIA]);
    await C.coletarDia(base({ CACHE_DIR: d, fetch: f, dia: '2026-12-19' }));
    f = ml([ANUNCIANTE, CAMPANHAS, GRUPOS_DIA]);
    const pausas = [];
    const r = await C.lerPeriodo(base({ CACHE_DIR: d, fetch: f, de: '2026-12-18', ate: '2026-12-20', dorme: async (ms) => { pausas.push(ms); } }));
    assert.deepStrictEqual([r.lidos, r.ja_tinha, r.falhou, r.nao_lidos], [['2026-12-18', '2026-12-20'], ['2026-12-19'], null, []]);
    assert.strictEqual(f.vistos.length, 8, 'o dia já lido foi ao ML');
    assert.ok(f.vistos[1].url.includes('date_from=2026-12-18') && f.vistos[5].url.includes('date_from=2026-12-20'));
    assert.ok(pausas.length >= 2, 'sem pausa entre os dias');
    assert.ok(/^2 dia\(s\) lido\(s\), 1 já lido/.test(C.textoPeriodo(r)));
    const e = C.estado(d);
    assert.deepStrictEqual(e.por_dia.map((x) => [x.dia, x.campanhas, x.gasto, x.cliques]), [['2026-12-18', 2, null, 33], ['2026-12-19', 2, null, 33], ['2026-12-20', 2, null, 33]]);
    /* para no 1º erro: o resto do período não é lido */
    const d2 = pasta();
    let n = 0;
    const f2 = ml([ANUNCIANTE, ['campaigns/search', () => (++n === 2 ? { status: 500, body: {} } : CAMPANHAS[1])], GRUPOS_DIA]);
    const r2 = await C.lerPeriodo(base({ CACHE_DIR: d2, fetch: f2, de: '2026-12-17', ate: '2026-12-20' }));
    assert.deepStrictEqual([r2.lidos, r2.falhou && r2.falhou.dia, r2.nao_lidos], [['2026-12-17'], '2026-12-18', ['2026-12-19', '2026-12-20']]);
    assert.ok(/PAROU em 2026-12-18 .* 2 dia\(s\) não lido/.test(C.textoPeriodo(r2)), C.textoPeriodo(r2));
    /* período inválido: nada vai ao ML */
    const f3 = ml([ANUNCIANTE]);
    for (const [de, ate] of [['2026-12-20', '2026-12-18'], ['2026-11-31', '2026-12-01'], ['2020-01-01', '2026-12-01'], ['2026-12-20', '2026-12-30']]) await erro(C.lerPeriodo(base({ CACHE_DIR: pasta(), fetch: f3, de, ate })), /PARAMETRO_INVALIDO/);
    assert.strictEqual(f3.vistos.length, 0);
  }
  /* 7d. (23/12) refazer, só quando pedido: o dia SEM foto com a tentativa falhada (ou cortada) é lido de novo; o dia com
         foto nunca; e sem o pedido continua uma tentativa por dia */
  {
    const d = pasta();
    const tent = path.join(d, C.PASTA, '2026-12-18.tentativa.json');
    fs.mkdirSync(path.dirname(tent), { recursive: true });
    fs.writeFileSync(tent, JSON.stringify({ dia: '2026-12-18', inicio: '2026-12-23T16:27:42.541Z', erro: null }));
    let f = ml([ANUNCIANTE, CAMPANHAS, GRUPOS]);
    const r0 = await C.coletarDia(base({ CACHE_DIR: d, fetch: f, dia: '2026-12-18' }));
    assert.ok(r0.pulado && r0.falhou && f.vistos.length === 0, 'sem o pedido, refez');
    f = ml([ANUNCIANTE, CAMPANHAS, ['/ad_groups/metrics', (url) => ({ date: '2026-12-18', results: [{ ad_group_id: url.includes('/campaigns/11/') ? 901 : 902, metrics: { cost: 1 } }] })]]);
    const r1 = await C.coletarDia(base({ CACHE_DIR: d, fetch: f, dia: '2026-12-18', refazer: true }));
    assert.ok(!r1.pulado && r1.dia === '2026-12-18' && f.vistos.length > 0, JSON.stringify(r1));
    const f2 = ml([ANUNCIANTE]);
    assert.deepStrictEqual(await C.coletarDia(base({ CACHE_DIR: d, fetch: f2, dia: '2026-12-18', refazer: true })), { dia: '2026-12-18', pulado: true });
    assert.strictEqual(f2.vistos.length, 0, 'refez o dia que já tinha foto');
    /* (Codex #1591) com a leitura do dia rodando, o refazer não começa outra nem apaga a anotação de quem lê */
    let solta;
    const trava = new Promise((r) => { solta = r; });
    const lento = ml([['/advertising/advertisers', async () => { await trava; return ANUNCIANTE[1]; }], CAMPANHAS, ['/ad_groups/metrics', (url) => ({ date: '2026-12-17', results: [{ ad_group_id: url.includes('/campaigns/11/') ? 901 : 902, metrics: { cost: 1 } }] })]]);
    const primeira = C.coletarDia(base({ CACHE_DIR: d, fetch: lento, dia: '2026-12-17' }));
    await new Promise((r) => setTimeout(r, 20));
    const f3 = ml([ANUNCIANTE]);
    await erro(C.coletarDia(base({ CACHE_DIR: d, fetch: f3, dia: '2026-12-17', refazer: true })), /EM_ANDAMENTO/);
    assert.ok(fs.existsSync(path.join(d, C.PASTA, '2026-12-17.tentativa.json')) && f3.vistos.length === 0, 'apagou a anotação de quem está lendo');
    solta();
    assert.ok(!(await primeira).pulado);
  }
  /* 8. o resumo da madrugada: gasto que não veio não vira zero (sem o total); com todos, o total */
  {
    const t1 = await C.fotoDaMadrugada(base({ CACHE_DIR: pasta(), fetch: ml([ANUNCIANTE, CAMPANHAS, GRUPOS]) }));
    assert.ok(/2 campanha\(s\), 2 grupo\(s\) · gasto sem dado em 1 campanha\(s\) · 4 chamada\(s\)/.test(t1), t1);
    const t2 = await C.fotoDaMadrugada(base({ CACHE_DIR: pasta(), fetch: ml([ANUNCIANTE, ['campaigns/search', { paging: { total: 1 }, results: [{ id: 11, metrics: { cost: 12.3 } }] }], GRUPOS]) }));
    assert.ok(/gasto R\$ 12\.30/.test(t2), t2);
  }
  /* 9. a madrugada só cria a etapa na empresa autorizada (a guarda está no código da noturna) */
  {
    const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'noturna-empresa.js'), 'utf8');
    assert.ok(/typeof ctx\.garantirTokenML === 'function' && require\('\.\.\/ads-leitura'\)\.leituraRealAutorizada\(EMP\)\) \{\s*await etapa\('Product Ads do Mercado Livre/.test(src), 'a etapa sem a guarda da autorização');
  }
  /* 10. (25/12) os dias que faltam: do mais antigo pro mais novo, o que falhou por último, para no 1º erro, uma rodada por vez */
  {
    const d = pasta(), poeF = (dia, o) => { fs.mkdirSync(path.join(d, C.PASTA), { recursive: true }); fs.writeFileSync(path.join(d, C.PASTA, dia + (o || '') + '.json'), '{}'); };
    const todos = C.diasQueFaltam(d, AGORA);
    assert.deepStrictEqual([todos.length, todos[0], todos[todos.length - 1]], [88, '2026-09-24', '2026-12-20'], 'os 90 dias do ML, menos o de anteontem (é o da madrugada)');
    for (const x of todos.slice(4)) poeF(x); poeF('2026-09-24', '.tentativa');
    assert.deepStrictEqual(C.diasQueFaltam(d, AGORA), ['2026-09-25', '2026-09-26', '2026-09-27', '2026-09-24']);
    const grupos = ['/ad_groups/metrics', { results: [{ ad_group_id: 901, metrics: { cost: 1 } }] }], uma = ['campaigns/search', { paging: { total: 1 }, results: [{ id: 11, metrics: { cost: 1 } }] }];
    const pausas = [], f = ml([ANUNCIANTE, uma, grupos]), op = base({ CACHE_DIR: d, fetch: f, dorme: async (ms) => { pausas.push(ms); } });
    const p = C.completar(Object.assign({ max: 2 }, op));
    assert.deepStrictEqual([await C.completar(op), C.completando(d)], [{ rodando: true }, { feitos: 0, total: 2 }], 'duas rodadas ao mesmo tempo');
    assert.deepStrictEqual([await p, C.completando(d), C.diasQueFaltam(d, AGORA)], [{ lidos: 2, faltam: 2, falhou: null }, null, ['2026-09-27', '2026-09-24']]);
    assert.strictEqual(pausas.length, 5, 'uma pausa antes de cada chamada, e entre um dia e outro');
    const cai = ml([ANUNCIANTE, ['campaigns/search', { status: 429, body: {} }]]), r = await C.completar(base({ CACHE_DIR: d, fetch: cai }));
    assert.deepStrictEqual([r.lidos, r.faltam, r.falhou.dia, cai.vistos.length, C.completando(d)], [0, 2, '2026-09-27', 2, null], 'para no 1º erro');
    assert.deepStrictEqual([C.recusa(d).dia, Date.parse(C.recusa(d).em), !!C.recusa(d).erro], ['2026-09-27', AGORA, true]);
    /* a recusa é uma só: o que falta, o parcial e a madrugada esperam juntos */
    const nada = ml([]), logo = (m) => base({ CACHE_DIR: d, fetch: nada, agora: AGORA + m * 60000 }), pulou = await C.completar(logo(14));
    assert.deepStrictEqual([pulou.recusado, pulou.lidos, /^PULADO: .*faltam 2/.test(C.textoCompletar(pulou))], [true, 0, true]); await erro(C.lerParciais(logo(14)), /depois das 09:15/); assert.strictEqual(nada.vistos.length, 0);
    assert.throws(() => C.textoCompletar(r), /parou no dia 2026-09-27/);
    const fim = await C.completar(base({ CACHE_DIR: d, agora: AGORA + 15 * 60000, fetch: ml([ANUNCIANTE, uma, grupos]) }));
    assert.deepStrictEqual([fim.lidos, fim.faltam, C.textoCompletar(await C.completar(base({ CACHE_DIR: d, fetch: ml([]) })))], [2, 0, 'nenhum dia faltando'], 'o que tinha falhado é tentado de novo'); assert.strictEqual(C.recusa(d), null, 'deu certo: a recusa some');
    { const d2 = pasta(), dia429 = ml([ANUNCIANTE, ['campaigns/search', { status: 429, body: {} }]]); await erro(C.coletarDia(base({ CACHE_DIR: d2, fetch: dia429 })), /429/); const n = dia429.vistos.length;
      assert.deepStrictEqual([(await C.completar(base({ CACHE_DIR: d2, fetch: dia429 }))).recusado, dia429.vistos.length], [true, n], 'a leitura do dia recusada segura a dos dias que faltam, na mesma madrugada');
      const d5 = pasta(), t0 = Date.now(), r5 = await C.lerPeriodo({ empresa: 'gira', garantirTokenML: async () => TOKEN, dorme: async () => {}, CACHE_DIR: d5, de: new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10), ate: new Date(Date.now() - 4 * 864e5).toISOString().slice(0, 10), fetch: ml([['/advertising/advertisers', async () => { await new Promise((y) => setTimeout(y, 60)); return { status: 429, body: {} }; }]]) }); assert.ok(r5.falhou && Date.parse(C.recusa(d5).em) >= t0 + 50, 'a hora é a da recusa, não a do começo da rodada'); }
  }
  /* 11. (25/12) hoje e ontem, parciais: só as campanhas, à parte da foto do dia, no máximo de 15 em 15 minutos */
  {
    const d = pasta(), f = ml([ANUNCIANTE, CAMPANHAS]), op = base({ CACHE_DIR: d, fetch: f });
    assert.deepStrictEqual(await Promise.all([C.lerParciais(op), C.lerParciais(op)]), [{ lido: true }, { lido: true }]);
    assert.strictEqual(f.vistos.length, 3, 'dois pedidos juntos, uma leitura só');
    const g = C.lerParciaisGuardados(d);
    assert.deepStrictEqual([Object.keys(g), g['2026-12-23'].campanhas[0].metricas.cost, g['2026-12-23'].campanhas[1].metricas.cost], [['2026-12-22', '2026-12-23'], 10.5, null]);
    assert.deepStrictEqual(fs.readdirSync(path.join(d, C.PASTA)), ['parciais.json'], 'o parcial nunca vira a foto do dia');
    assert.ok(!fs.readFileSync(path.join(d, C.PASTA, 'parciais.json'), 'utf8').includes(TOKEN));
    assert.deepStrictEqual([await C.lerParciais(Object.assign({}, op, { agora: AGORA + 14 * 60000 })), f.vistos.length], [{ lido: false }, 3]);
    await C.lerParciais(Object.assign({}, op, { agora: AGORA + 16 * 60000 })); assert.strictEqual(f.vistos.length, 6);
    await erro(C.lerParciais(base({ empresa: 'good', CACHE_DIR: pasta(), fetch: f })), /não está liberada/); assert.strictEqual(f.vistos.length, 6);
    /* a que falhou também espera os 15 minutos (Codex #1892) e não apaga a de antes */
    const antes = C.lerParciaisGuardados(d), T = AGORA + 864e5, cai = ml([ANUNCIANTE, ['campaigns/search', { status: 429, body: {} }]]), opc = (t, x) => base({ CACHE_DIR: d, agora: t, fetch: x || cai });
    await erro(C.lerParciais(opc(T)), /429|NAO_SEI/); const n429 = cai.vistos.length;
    for (const m of [0, 1, 14]) await erro(C.lerParciais(opc(T + m * 60000)), /depois das 09:15/);
    assert.deepStrictEqual([cai.vistos.length, C.lerParciaisGuardados(d)], [n429, antes]);
    assert.deepStrictEqual([await C.lerParciais(opc(T + 15 * 60000, f)), await C.lerParciais(opc(T + 16 * 60000, f)), f.vistos.length], [{ lido: true }, { lido: false }, 9], 'passou o tempo: tenta; deu certo: a falha some');
    { /* e a leitura do dia também espera, sem gastar a tentativa dela (Codex #1892) */
      const d6 = pasta(), f6 = ml([ANUNCIANTE, ['campaigns/search', { status: 429, body: {} }]]), o6 = (m, x) => base({ CACHE_DIR: d6, agora: AGORA + m * 60000, fetch: x || f6 }); await erro(C.lerParciais(o6(0)), /429/); const n6 = f6.vistos.length;
      assert.ok(/^PULADO: .*há menos de 15 minutos/.test(await C.fotoDaMadrugada(o6(1)))); await erro(C.coletarDia(Object.assign(o6(1), { refazer: true })), /EM_ESPERA/);
      const p6 = await C.lerPeriodo(Object.assign(o6(1), { de: '2026-12-18', ate: '2026-12-19' })); assert.deepStrictEqual([p6.lidos, p6.falhou.dia, f6.vistos.length, fs.readdirSync(path.join(d6, C.PASTA))], [[], '2026-12-18', n6, ['recusa.json']]);
      assert.ok(/^2026-12-21: 2 campanha/.test(await C.fotoDaMadrugada(o6(15, ml([ANUNCIANTE, CAMPANHAS, GRUPOS]))))); }
    const vz = pasta(); await erro(C.lerParciais(base({ CACHE_DIR: vz, fetch: cai })), /./); await erro(C.lerParciais(base({ CACHE_DIR: vz, fetch: cai })), /depois das/); assert.deepStrictEqual(C.lerParciaisGuardados(vz), {});
  }
  chegouAoFim = true;
  console.log('ok — leitura real de Product Ads: só a empresa autorizada, só GET na API oficial com o token dela, D-2, uma tentativa por dia (anotada antes), pausa entre todas as chamadas, teto de chamadas, para no erro sem foto pela metade, sem token no arquivo, 13 meses e null nunca vira zero');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
