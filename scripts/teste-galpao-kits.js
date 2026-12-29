'use strict';
/* 16/12 — 🧩 A COMPOSIÇÃO DOS KITS VENDIDOS (passo 6d do docs/NORTE-ESTOQUE-INTELIGENTE.md). O dono: "Kit é virtual no bling. Nao conta
   como produto mesmo, tanto q na Nf lança os produtos únicos qdo vende". Pelas peças de produção: a leitura das vendas (lib/galpao-vendas
   › lerVendas, com um fetch de mentira no lugar do Supabase), o que cada SKU vendido é (lib/galpao-kits: o contado no galpão, o kit do
   checkout pela tabela do Bling, e o Bling — com o teto, a parada, a validade e o que não lê), o desmontar (explodir), a etapa da
   madrugada (lib/checkout/noturna-empresa) e as três empresas. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-kits-'));
const V = require('../lib/galpao-vendas');
const K = require('../lib/galpao-kits');
const H = require('../lib/checkout/historico');
const GCAT = require('../lib/galpao-catalogo');

const AG = Date.parse('2026-12-16T15:00:00Z');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-kits: terminou sem chegar ao fim'); process.exitCode = 1; } });

(async () => {
  /* ═══ lerVendas ═══ */
  { const pedidos = [];
    const pag = (n, base) => Array.from({ length: n }, (_, k) => ({ sku: 'S' + (base + k) }));
    const resp = (st, corpo) => ({ ok: st >= 200 && st < 300, status: st, json: async () => (corpo instanceof Error ? (() => { throw corpo; })() : corpo) });
    let paginas = [resp(200, pag(1000, 0)), resp(200, pag(3, 1000))];
    const fetchF = async (url, opts) => { pedidos.push([url, opts.headers.apikey, opts.headers.Authorization, !!opts.signal]); return paginas.shift(); };
    const cfg = (e) => (e === 'girassol' ? { url: 'https://supa.exemplo/', key: 'chave-x' } : {});
    const r = await V.lerVendas({ empresa: 'girassol', agora: AG, fetch: fetchF, cfg });
    const jan = H.janelaDaPrevisao(AG, 90);
    assert.deepStrictEqual([r.ok, r.de, r.ate, r.linhas.length, r.paginas, r.linhas[1002].sku], [true, jan.de, jan.hoje, 1003, 2, 'S1002']);
    assert.strictEqual(pedidos[0][0], 'https://supa.exemplo/rest/v1/vendas_historico?empresa=eq.girassol&data_venda=gte.' + jan.de + '&data_venda=lte.' + jan.hoje + '&select=sku&order=id.asc&limit=1000&offset=0');
    assert.ok(pedidos[1][0].endsWith('&offset=1000'), 'a 2ª página');
    assert.deepStrictEqual(pedidos[0].slice(1), ['chave-x', 'Bearer chave-x', true], 'a chave e o prazo (o sinal)');
    assert.strictEqual(jan.de, '2026-09-18', '90 dias terminando hoje (16/12) no dia de São Paulo');
    /* as colunas pedidas e os dias */
    pedidos.length = 0; paginas = [resp(200, [])];
    const r2 = await V.lerVendas({ empresa: 'girassol', agora: AG, fetch: fetchF, cfg, campos: ['sku', 'quantidade', 'numero_pedido', 'data_venda'], dias: 30 });
    assert.deepStrictEqual([r2.ok, r2.linhas, r2.de], [true, [], H.janelaDaPrevisao(AG, 30).de]);
    assert.ok(pedidos[0][0].includes('&select=sku,quantidade,numero_pedido,data_venda&'));
    /* o que não lê: INCOMPLETA, nunca a lista pela metade */
    paginas = [resp(200, pag(1000, 0)), resp(503, null)];
    const r3 = await V.lerVendas({ empresa: 'girassol', agora: AG, fetch: fetchF, cfg });
    assert.deepStrictEqual([r3.ok, /INCOMPLETA/.test(r3.erro), /HTTP 503 na página 2/.test(r3.erro), 'linhas' in r3], [false, true, true, false], r3.erro);
    paginas = [resp(200, { nao: 'lista' })];
    assert.ok(/formato inesperado/.test((await V.lerVendas({ empresa: 'girassol', agora: AG, fetch: fetchF, cfg })).erro));
    paginas = [resp(200, new Error('corpo quebrado'))];
    assert.ok(/ilegível/.test((await V.lerVendas({ empresa: 'girassol', agora: AG, fetch: fetchF, cfg })).erro));
    { const caiu = async () => { throw new Error('sem rede'); };
      assert.deepStrictEqual(await V.lerVendas({ empresa: 'girassol', agora: AG, fetch: caiu, cfg }), { ok: false, erro: 'sem rede' }); }
    paginas = [resp(200, pag(1000, 0)), resp(200, pag(1000, 0)), resp(200, pag(1, 0))];
    const r4 = await V.lerVendas({ empresa: 'girassol', agora: AG, fetch: fetchF, cfg, maxPaginas: 2 });
    assert.deepStrictEqual([r4.ok, /passou de 2 páginas/.test(r4.erro)], [false, true], 'o teto de páginas: incompleta (dita)');
    assert.deepStrictEqual(await V.lerVendas({ empresa: 'good', agora: AG, fetch: fetchF, cfg }), { ok: false, erro: 'o histórico de vendas da empresa não está configurado (SUPABASE_URL_VENDAS_GOOD)' });
    assert.deepStrictEqual(await V.lerVendas({ agora: AG, fetch: fetchF, cfg }), { ok: false, erro: 'falta a empresa' });
    assert.deepStrictEqual(await V.lerVendas({ empresa: 'girassol', fetch: fetchF, cfg, campos: ['sku;drop'] }), { ok: false, erro: 'coluna inválida' });
    assert.deepStrictEqual(await V.lerVendas(null), { ok: false, erro: 'falta a empresa' });
    /* sem `cfg`: o da empresa (lib/supabase › cfg — as envs) */
    { const antes = [process.env.SUPABASE_URL_VENDAS_TESTEKIT, process.env.SUPABASE_KEY_VENDAS_TESTEKIT];
      delete process.env.SUPABASE_URL_VENDAS_TESTEKIT;
      assert.deepStrictEqual(await V.lerVendas({ empresa: 'testekit', fetch: fetchF }), { ok: false, erro: 'o histórico de vendas da empresa não está configurado (SUPABASE_URL_VENDAS_TESTEKIT)' });
      process.env.SUPABASE_URL_VENDAS_TESTEKIT = 'https://outro.exemplo'; process.env.SUPABASE_KEY_VENDAS_TESTEKIT = 'k2';
      paginas = [resp(200, [{ sku: 'A' }])]; pedidos.length = 0;
      assert.deepStrictEqual((await V.lerVendas({ empresa: 'testekit', agora: AG, fetch: fetchF })).linhas, [{ sku: 'A' }]);
      assert.ok(pedidos[0][0].startsWith('https://outro.exemplo/rest/v1/vendas_historico?empresa=eq.testekit&'));
      if (antes[0] === undefined) delete process.env.SUPABASE_URL_VENDAS_TESTEKIT; else process.env.SUPABASE_URL_VENDAS_TESTEKIT = antes[0];
      if (antes[1] === undefined) delete process.env.SUPABASE_KEY_VENDAS_TESTEKIT; else process.env.SUPABASE_KEY_VENDAS_TESTEKIT = antes[1]; } }

  /* ═══ componentesDe e explodir ═══ */
  assert.deepStrictEqual(K.componentesDe({ estrutura: { componentes: [1] } }), [1]);
  assert.deepStrictEqual(K.componentesDe({ estrutura: { itens: [2] } }), [2]);
  assert.deepStrictEqual(K.componentesDe({ composicao: [3] }), [3]);
  assert.deepStrictEqual(K.componentesDe({ componentes: [4] }), [4]);
  assert.deepStrictEqual(K.componentesDe({ estrutura: { componentes: 'x' } }), []);
  assert.deepStrictEqual(K.componentesDe(null), []);
  { const g = { skus: { 'PROD-A': { kit: false }, 'COMP-X': { kit: false }, KIT1: { kit: true, comps: [{ sku: 'comp-x', qtd: 2 }, { sku: 'PROD-A', qtd: 1 }] }, KITE: { kit: true, comps: [], sem_composicao: true },
      KITRUIM: { kit: true, comps: [{ sku: 'X', qtd: 0 }] }, PAI: { pai: true }, SUMIU: { nao_achado: true }, ESTRANHO: {}, LIXO: 'x',
      /* Codex #1361: o kit com outro kit dentro — 4 de fora × 2 de dentro × 3 do produto = 24 */
      FORA: { kit: true, comps: [{ sku: 'DENTRO', qtd: 2 }] }, DENTRO: { kit: true, comps: [{ sku: 'PROD-A', qtd: 3 }] },
      MISTO: { kit: true, comps: [{ sku: 'KIT1', qtd: 1 }, { sku: 'PROD-A', qtd: 1 }] },
      COM_NAO_LIDO: { kit: true, comps: [{ sku: 'PROD-A', qtd: 1 }, { sku: 'NINGUEM', qtd: 1 }] }, COM_PAI: { kit: true, comps: [{ sku: 'PAI', qtd: 1 }] },
      COM_SUMIU: { kit: true, comps: [{ sku: 'SUMIU', qtd: 1 }] }, COM_KITE: { kit: true, comps: [{ sku: 'KITE', qtd: 1 }] },
      CIRC_A: { kit: true, comps: [{ sku: 'CIRC_B', qtd: 1 }] }, CIRC_B: { kit: true, comps: [{ sku: 'CIRC_A', qtd: 1 }] },
      N1: { kit: true, comps: [{ sku: 'N2', qtd: 1 }] }, N2: { kit: true, comps: [{ sku: 'N3', qtd: 1 }] }, N3: { kit: true, comps: [{ sku: 'N4', qtd: 1 }] }, N4: { kit: true, comps: [{ sku: 'N5', qtd: 1 }] },
      N5: { kit: true, comps: [{ sku: 'N6', qtd: 1 }] }, N6: { kit: true, comps: [{ sku: 'PROD-A', qtd: 1 }] }, M2: { kit: true, comps: [{ sku: 'N3', qtd: 1 }] } } };
    assert.deepStrictEqual(K.explodir(g, ' prod-a ', 3), { sabido: true, itens: [{ sku: 'PROD-A', qtd: 3 }] }, 'o produto único: ele mesmo');
    assert.deepStrictEqual(K.explodir(g, 'kit1', 2), { sabido: true, itens: [{ sku: 'COMP-X', qtd: 4 }, { sku: 'PROD-A', qtd: 2 }] }, 'o kit: os produtos dele × a quantidade');
    assert.deepStrictEqual(K.explodir(g, 'FORA', 4), { sabido: true, itens: [{ sku: 'PROD-A', qtd: 24 }] }, 'o kit de dentro desce até o produto único (24, não 8 kits)');
    assert.deepStrictEqual(K.explodir(g, 'MISTO', 2), { sabido: true, itens: [{ sku: 'COMP-X', qtd: 4 }, { sku: 'PROD-A', qtd: 4 }] }, 'o mesmo produto por dois caminhos: somado');
    assert.deepStrictEqual(K.explodir(g, 'M2', 1), { sabido: true, itens: [{ sku: 'PROD-A', qtd: 1 }] }, '5 níveis: ainda desce');
    for (const [sku, motivo] of [['KITE', 'sem_composicao'], ['KITRUIM', 'sem_composicao'], ['PAI', 'pai'], ['SUMIU', 'nao_achado'], ['NUNCA', 'nao_lido'], ['ESTRANHO', 'sem_composicao'], ['LIXO', 'nao_lido'], ['', 'nao_lido'],
      ['COM_NAO_LIDO', 'componente_nao_lido'], ['COM_PAI', 'componente_pai'], ['COM_SUMIU', 'componente_nao_achado'], ['COM_KITE', 'componente_sem_composicao'], ['CIRC_A', 'kit_em_circulo'], ['N1', 'kit_em_circulo']]) {
      assert.deepStrictEqual(K.explodir(g, sku, 1), { sabido: false, motivo }, sku + ': não sei (nunca zero calado nem pela metade)');
    }
    assert.strictEqual(K.MAX_NIVEIS, 5);
    for (const q of [0, -1, 'x', null]) assert.deepStrictEqual(K.explodir(g, 'PROD-A', q), { sabido: false, motivo: 'sem_quantidade' });
    assert.deepStrictEqual(K.explodir(null, 'PROD-A', 1), { sabido: false, motivo: 'nao_lido' });
    assert.deepStrictEqual(K.explodir({ skus: [] }, 'PROD-A', 1), { sabido: false, motivo: 'nao_lido' }); }

  /* ═══ a rodada da empresa ═══ */
  const dir = path.join(tmp, 'girassol');
  fs.mkdirSync(dir, { recursive: true });
  /* o checkout guardou o kit 500, o 502, e o 501 com componente sem SKU (não vale); a tabela do Bling: 500 = KIT-CHECKOUT, 600 = COMP-Y,
     501 = KIT-RUIM, 502 = KIT-MINUSC */
  fs.writeFileSync(path.join(dir, 'kit-estrutura.json'), JSON.stringify({ _schema: 5, kits: { 500: [{ sku: 'comp-x', qtd: 2, ean: '789' }, { sku: 'PROD-A', qtd: 1 }], 501: [{ sku: '', qtd: 1 }], 502: [{ sku: 'COMP-Y', qtd: 1 }],
    503: [{ sku: 'Comp-Xy', qtd: 1 }] } }));
  assert.ok(GCAT.importar(dir, [['ID', 'Código', 'Descrição'], ['500', 'KIT-CHECKOUT', 'Kit'], ['600', 'COMP-Y', 'Comp Y'], ['501', 'KIT-RUIM', 'Kit ruim'], ['502', 'KIT-MINUSC', 'Kit'], ['503', 'KIT-CASO', 'Kit'], ['505', 'KIT-TROCADO', 'Kit'], ['507', 'KIT-404', 'Kit']], { quando: AG - 1000 }).ok);
  let vendas = { ok: true, de: '2026-09-18', ate: '2026-12-16', linhas: [{ sku: 'PROD-A' }, { sku: 'prod-a' }, { sku: 'KIT-CHECKOUT' }, { sku: 'Kit-Bling' }, { sku: 'SIMPLES-1' }, { sku: 'PAI-1' },
    { sku: 'KITE-1' }, { sku: 'SUMIU' }, { sku: 'Apagado' }, { sku: 'KIT-RUIM' }, { sku: 'kit-minusc' }, { sku: 'KIT-DUPLO' }, { sku: 'KIT-FORA' }, { sku: 'KIT-CASO' }, { sku: 'KIT-TROCADO' }, { sku: 'KIT-404' }, { sku: '' }, { sku: null }, {}] };
  const estoque = { resumo: () => ({ ok: true, produtos: [{ chave: 'PROD-A', id: '11', total: 3 }, { chave: 'COMP-X', id: null, total: 0 }].filter((p) => p.total > 0 || p.chave === 'PROD-A') }) };
  const L = (c) => '/produtos?codigo=' + encodeURIComponent(c) + '&limite=10&criterio=5';
  const lista = (...ps) => ({ ok: true, status: 200, data: { data: ps } });
  const det = (p) => ({ ok: true, status: 200, data: { data: p } });
  /* (29/12: como o Bling de verdade, cada produto da busca vem com o código dele — aqui, o buscado, quando a resposta não diz outro) */
  const doBling = (M, rota) => { const r = rota in M ? M[rota] : lista(), c = /^\/produtos\?codigo=([^&]+)/.exec(rota);
    return c && r.ok && r.data && Array.isArray(r.data.data) ? Object.assign({}, r, { data: { data: r.data.data.map((p) => Object.assign({ codigo: decodeURIComponent(c[1]) }, p)) } }) : r; };
  const B = {
    /* Codex #1361: o código com DOIS cadastros — o inativo na caixa como veio, o ativo em maiúsculas: vale o ativo */
    [L('Kit-Bling')]: lista({ id: 699, situacao: 'I' }), [L('KIT-BLING')]: lista({ id: 700, situacao: 'A' }),
    '/produtos/700': det({ id: 700, codigo: 'KIT-BLING', formato: 'S', estrutura: { componentes: [{ produto: { id: 600 }, quantidade: 3 }, { produto: { id: 11 }, quantidade: 1 }, { produto: { id: 800 }, quantidade: 2 }, { produto: { id: 801, codigo: 'comp-w' } }] } }),
    '/produtos/800': det({ id: 800, codigo: 'comp-z' }),
    '/produtos/801': det({ id: 801, codigo: 'comp-w', formato: 'S' }),
    '/produtos/600': det({ id: 600, codigo: 'COMP-Y', formato: 'S' }),
    [L('COMP-X')]: lista({ id: 610, situacao: 'A' }), '/produtos/610': det({ id: 610, codigo: 'COMP-X', formato: 'S' }),
    /* o excluído na mesma lista do ativo: nunca o excluído */
    [L('SIMPLES-1')]: lista({ id: 690, situacao: 'E' }, { id: 701, situacao: 'A' }), '/produtos/701': det({ id: 701, formato: 'S' }),
    [L('PAI-1')]: lista({ id: 702, situacao: 'A' }), '/produtos/702': det({ id: 702, formato: 'V' }),
    [L('KITE-1')]: lista({ id: 703, situacao: 'A' }), '/produtos/703': det({ id: 703, formato: 'e' }),
    [L('SUMIU')]: lista(), [L('sumiu')]: lista(),
    [L('Apagado')]: lista({ id: 704, situacao: 'A' }), '/produtos/704': { ok: false, status: 404 },
    '/produtos/501': det({ id: 501, codigo: 'KIT-RUIM', estrutura: { componentes: [{ produto: { id: 11 }, quantidade: 4 }] } }),
    /* Codex #1361: o ID da TABELA conferido pelo código do detalhe — o 505 hoje é outro kit (o KIT-TROCADO passou pro 506); o 507 não
       existe mais (o KIT-404 está no 508): os dois são buscados pelo código */
    '/produtos/505': det({ id: 505, codigo: 'OUTRO-KIT', estrutura: { componentes: [{ produto: { id: 11 }, quantidade: 9 }] } }),
    [L('KIT-TROCADO')]: lista({ id: 506, situacao: 'A' }), '/produtos/506': det({ id: 506, codigo: 'KIT-TROCADO', formato: 'S' }),
    '/produtos/507': { ok: false, status: 404 },
    [L('KIT-404')]: lista({ id: 508, situacao: 'A' }), '/produtos/508': det({ id: 508, codigo: 'KIT-404', formato: 'S' }),
    /* os kits do checkout, como estão no Bling (relidos quando o guardado do checkout vence) */
    '/produtos/500': det({ id: 500, codigo: 'KIT-CHECKOUT', estrutura: { componentes: [{ produto: { id: 610, codigo: 'comp-x' }, quantidade: 2 }, { produto: { id: 11 }, quantidade: 1 }] } }),
    '/produtos/502': det({ id: 502, codigo: 'KIT-MINUSC', estrutura: { componentes: [{ produto: { id: 600 }, quantidade: 1 }] } }),
    '/produtos/503': det({ id: 503, codigo: 'KIT-CASO', estrutura: { componentes: [{ produto: { id: 630, codigo: 'Comp-Xy' }, quantidade: 1 }] } }),
    [L('KIT-DUPLO')]: lista({ id: 710, situacao: 'A' }), '/produtos/710': det({ id: 710, estrutura: { componentes: [{ produto: { id: 700, codigo: 'Kit-Bling' }, quantidade: 2 }] } }),
    [L('KIT-FORA')]: lista({ id: 711, situacao: 'A' }), '/produtos/711': det({ id: 711, estrutura: { componentes: [{ produto: { id: 720, codigo: 'KIT-DENTRO' }, quantidade: 2 }] } }),
    '/produtos/720': det({ id: 720, codigo: 'KIT-DENTRO', estrutura: { componentes: [{ produto: { id: 11 }, quantidade: 3 }] } }),
    /* Codex #1361: o componente do checkout com o código em caixa mista — buscado como está escrito */
    [L('Comp-Xy')]: lista({ id: 630, situacao: 'A' }), '/produtos/630': det({ id: 630, codigo: 'Comp-Xy', formato: 'S' }),
  };
  let chamadas = [], dormiu = 0, agoraT = AG;
  const blingGet = async (rota) => { chamadas.push(rota); return doBling(B, rota); };
  const opc = (extra) => Object.assign({ CACHE_DIR: dir, blingGet, empresa: 'girassol', estoque, lerVendidos: async () => vendas, agora: () => agoraT, dorme: async () => { dormiu++; }, pausaMs: 0 }, extra || {});
  const KG = K.criar(opc());
  let r = await KG.rodar();
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.deepStrictEqual([r.vendidos, r.componentes, r.do_galpao, r.do_checkout, r.guardados, r.lidos, r.kits, r.simples, r.pais, r.nao_achados, r.sem_composicao, r.faltam, r.parou],
    [15, 6, 1, 3, 0, 17, 5, 8, 1, 2, 1, 0, undefined], 'PROD-A contado, os 3 kits do checkout sem Bling; o resto e os 6 componentes de kit que ninguém vendeu sozinhos (COMP-X/Y/Z/W, Comp-Xy e o KIT-DENTRO) no Bling');
  assert.deepStrictEqual(chamadas.filter((c) => /odigo=(comp-x|COMP-X|Comp-Xy|COMP-XY|comp-xy)&/.test(c)), [L('comp-x'), L('COMP-X'), L('Comp-Xy')], 'o componente do checkout: buscado como o checkout guardou (comp-x, Comp-Xy) antes das maiúsculas');
  assert.ok(!chamadas.some((c) => /PROD-A|KIT-CHECKOUT|KIT-MINUSC|codigo=KIT-RUIM|\/produtos\/(500|502|11)$/.test(c)), 'o contado, o kit do checkout e o ID da tabela não chamam o Bling: ' + chamadas.join(' '));
  assert.deepStrictEqual(chamadas.filter((c) => /odigo=(Kit-Bling|KIT-BLING|kit-bling)/.test(c)), [L('Kit-Bling'), L('KIT-BLING')], 'como veio primeiro; o ativo achado em maiúsculas pára a busca');
  assert.ok(chamadas.includes('/produtos/700') && !chamadas.includes('/produtos/699') && chamadas.includes('/produtos/701') && !chamadas.includes('/produtos/690'), 'o ativo, nunca o inativo nem o excluído');
  assert.deepStrictEqual(chamadas.filter((c) => /SUMIU|sumiu/.test(c)), [L('SUMIU'), L('sumiu')], 'o não achado: as caixas do código');
  assert.strictEqual(r.chamadas, chamadas.length);
  assert.strictEqual(r.chamadas, 35);
  assert.deepStrictEqual(chamadas.filter((c) => /50[5-8]|KIT-TROCADO|KIT-404/.test(c)), ['/produtos/507', L('KIT-404'), '/produtos/508', '/produtos/505', L('KIT-TROCADO'), '/produtos/506'],
    'o ID da tabela que não existe mais, ou é de outro código hoje: buscado pelo código');
  assert.strictEqual(dormiu, chamadas.length - 1, 'a pausa entre as chamadas (o porteiro)');
  const g1 = K.lerArquivo(dir).dados;
  const sem = (e) => { const x = Object.assign({}, e); delete x.em; return x; };
  assert.deepStrictEqual(sem(g1.skus['PROD-A']), { kit: false, fonte: 'galpao' });
  assert.deepStrictEqual(sem(g1.skus['KIT-CHECKOUT']), { id: '500', kit: true, comps: [{ sku: 'COMP-X', qtd: 2 }, { sku: 'PROD-A', qtd: 1 }], fonte: 'checkout' });
  assert.deepStrictEqual(sem(g1.skus['KIT-MINUSC']), { id: '502', kit: true, comps: [{ sku: 'COMP-Y', qtd: 1 }], fonte: 'checkout' }, 'kit-minusc: pelo código em maiúsculas na tabela');
  assert.deepStrictEqual(sem(g1.skus['KIT-BLING']), { id: '700', kit: true, comps: [{ sku: 'COMP-Y', qtd: 3, id: '600' }, { sku: 'PROD-A', qtd: 1, id: '11' }, { sku: 'COMP-Z', qtd: 2, id: '800' }, { sku: 'COMP-W', qtd: 1, id: '801' }], fonte: 'bling' },
    'os componentes: o do Bling (600 e 800 — nunca o código da tabela), o contado (11) e o que veio com o código (801, quantidade 1 quando não vem)');
  assert.deepStrictEqual(sem(g1.skus['SIMPLES-1']), { id: '701', kit: false, fonte: 'bling' });
  assert.deepStrictEqual(sem(g1.skus['PAI-1']), { id: '702', pai: true, fonte: 'bling' });
  assert.deepStrictEqual(sem(g1.skus['KITE-1']), { id: '703', kit: true, comps: [], sem_composicao: true, fonte: 'bling' }, 'formato E sem a composição: não dá pra desmontar');
  assert.deepStrictEqual(sem(g1.skus.SUMIU), { nao_achado: true, fonte: 'bling' });
  assert.deepStrictEqual(sem(g1.skus.APAGADO), { id: '704', nao_achado: true, fonte: 'bling' }, 'o 404 do detalhe: não achado');
  assert.deepStrictEqual([sem(g1.skus['KIT-TROCADO']), sem(g1.skus['KIT-404'])], [{ id: '506', kit: false, fonte: 'bling' }, { id: '508', kit: false, fonte: 'bling' }], 'nunca a composição do cadastro que a tabela velha apontava');
  assert.deepStrictEqual(sem(g1.skus['KIT-RUIM']), { id: '501', kit: true, comps: [{ sku: 'PROD-A', qtd: 4, id: '11' }], fonte: 'bling' }, 'o kit do checkout com componente sem SKU: relido no Bling, pelo ID da tabela');
  for (const c of ['COMP-X', 'COMP-Y', 'COMP-Z', 'COMP-W']) assert.strictEqual(g1.skus[c].kit, false, c + ': o componente também é sabido');
  assert.deepStrictEqual(sem(g1.skus['KIT-DENTRO']), { id: '720', kit: true, comps: [{ sku: 'PROD-A', qtd: 3, id: '11' }], fonte: 'bling' }, 'o kit de dentro, que ninguém vendeu sozinho, também é lido');
  assert.strictEqual(g1.skus['PROD-A'].em, new Date(AG).toISOString());
  assert.deepStrictEqual(K.explodir(g1, 'Kit-Bling', 2).itens, [{ sku: 'COMP-Y', qtd: 6 }, { sku: 'PROD-A', qtd: 2 }, { sku: 'COMP-Z', qtd: 4 }, { sku: 'COMP-W', qtd: 2 }]);
  assert.deepStrictEqual(K.explodir(g1, 'KIT-DUPLO', 1).itens, [{ sku: 'COMP-Y', qtd: 6 }, { sku: 'PROD-A', qtd: 2 }, { sku: 'COMP-Z', qtd: 4 }, { sku: 'COMP-W', qtd: 2 }], 'o kit de kits');
  assert.deepStrictEqual(K.explodir(g1, 'KIT-FORA', 4).itens, [{ sku: 'PROD-A', qtd: 24 }]);
  assert.deepStrictEqual(K.explodir(g1, 'KIT-CHECKOUT', 1).itens, [{ sku: 'COMP-X', qtd: 2 }, { sku: 'PROD-A', qtd: 1 }]);
  assert.deepStrictEqual(KG.estado(), { ok: true, rodando: false, ultima: r });
  assert.deepStrictEqual(KG.ler(), { ok: true, dados: g1 });
  assert.strictEqual(K.texto(r), '15 SKU(s) vendido(s) de 2026-09-18 a 2026-12-16 e 6 componente(s) de kit: 1 contado(s) no galpão, 3 kit(s) do checkout, 0 já lido(s); do Bling, 17 lido(s) (5 kit(s), 8 único(s), 1 pai(s) de variação, 2 não achado(s), 1 kit(s) sem a composição) em 35 chamada(s)');
  assert.deepStrictEqual(K.explodir(g1, 'KIT-CASO', 3).itens, [{ sku: 'COMP-XY', qtd: 3 }]);
  /* A 2ª NOITE: tudo guardado e dentro da validade — nenhuma chamada, o arquivo não é regravado */
  { chamadas = []; const antes = fs.readFileSync(path.join(dir, K.ARQUIVO), 'utf8'), mt = fs.statSync(path.join(dir, K.ARQUIVO)).mtimeMs;
    agoraT = AG + 86400000;
    r = await KG.rodar();
    assert.deepStrictEqual([r.ok, r.guardados, r.lidos, r.chamadas, chamadas.length, r.do_galpao, r.do_checkout, r.componentes], [true, 20, 0, 0, 0, 1, 0, 6]);
    assert.deepStrictEqual([fs.readFileSync(path.join(dir, K.ARQUIVO), 'utf8'), fs.statSync(path.join(dir, K.ARQUIVO)).mtimeMs], [antes, mt], 'sem novidade: não regrava'); }
  /* o lido no Bling que passou a ser CONTADO vira do galpão */
  { const est2 = { resumo: () => ({ ok: true, produtos: [{ chave: 'PROD-A', id: '11', total: 3 }, { chave: 'SIMPLES-1', id: '701', total: 1 }] }) };
    r = await K.criar(opc({ estoque: est2 })).rodar();
    assert.deepStrictEqual([r.do_galpao, sem(K.lerArquivo(dir).dados.skus['SIMPLES-1'])], [2, { kit: false, fonte: 'galpao' }]); }
  /* O KIT DO CHECKOUT vale uma semana (o ID dele veio da tabela): no 8º dia é conferido no Bling — só ele; o resto segue guardado */
  { agoraT = AG + (K.VALIDADE_CHECKOUT_DIAS + 1) * 86400000; chamadas = [];
    r = await K.criar(opc()).rodar();
    assert.deepStrictEqual([r.ok, r.do_checkout, r.lidos, chamadas.sort()], [true, 0, 3, ['/produtos/500', '/produtos/502', '/produtos/503', '/produtos/600']], '(o 600 do 502 vem só com o ID: o código dele, do detalhe)');
    assert.deepStrictEqual(sem(K.lerArquivo(dir).dados.skus['KIT-CHECKOUT']), { id: '500', kit: true, comps: [{ sku: 'COMP-X', qtd: 2, id: '610' }, { sku: 'PROD-A', qtd: 1, id: '11' }], fonte: 'bling' });
    assert.strictEqual(K.VALIDADE_CHECKOUT_DIAS, 7); }
  /* VALIDADE: passados 30 dias, tudo é relido — o nunca lido primeiro; e o kit do CHECKOUT também é relido no Bling (Codex #1361: a
     composição guardada pelo checkout não prova que ainda vale) — e não volta a ser o do checkout na noite seguinte */
  { agoraT = AG + (K.VALIDADE_CHECKOUT_DIAS + 1 + K.VALIDADE_DIAS + 1) * 86400000; chamadas = [];
    vendas = Object.assign({}, vendas, { linhas: vendas.linhas.concat([{ sku: 'NOVO-1' }]) });
    B[L('NOVO-1')] = lista({ id: 705, situacao: 'A' });
    B['/produtos/705'] = det({ id: 705 });
    B['/produtos/500'] = det({ id: 500, codigo: 'KIT-CHECKOUT', estrutura: { componentes: [{ produto: { id: 11 }, quantidade: 5 }] } });   /* (o kit mudou no Bling) */
    r = await K.criar(opc({ maxPorNoite: 3 })).rodar();
    assert.deepStrictEqual([r.ok, r.chamadas, r.lidos, chamadas.slice(0, 2), r.parou], [true, 3, 1, [L('NOVO-1'), '/produtos/705'], undefined], 'o nunca lido primeiro; o TETO não é erro');
    assert.ok(r.faltam >= 10, 'faltam os vencidos: ' + r.faltam);
    assert.ok(/ · faltam \d+$/.test(K.texto(r)), K.texto(r));
    assert.deepStrictEqual(sem(K.lerArquivo(dir).dados.skus['NOVO-1']), { id: '705', kit: false, fonte: 'bling' });
    r = await K.criar(opc()).rodar();
    assert.deepStrictEqual([r.ok, r.faltam, r.parou, r.do_checkout], [true, 0, undefined, 0]);
    assert.deepStrictEqual(sem(K.lerArquivo(dir).dados.skus['KIT-CHECKOUT']), { id: '500', kit: true, comps: [{ sku: 'PROD-A', qtd: 5, id: '11' }], fonte: 'bling' }, 'o kit do checkout vencido: relido no Bling pelo ID da tabela (a composição nova)');
    const emRelido = K.lerArquivo(dir).dados.skus['PAI-1'].em;
    assert.strictEqual(emRelido, new Date(agoraT).toISOString(), 'o relido sem mudança ganha a hora nova (Codex #1361: senão fica vencido e é relido toda noite)');
    agoraT += 86400000; chamadas = [];
    r = await K.criar(opc()).rodar();
    assert.deepStrictEqual([r.do_checkout, sem(K.lerArquivo(dir).dados.skus['KIT-CHECKOUT']).fonte, r.chamadas, chamadas.length], [0, 'bling', 0, 0], 'e não volta a ser o do checkout; e na noite seguinte ninguém é relido'); }
  /* O BLING QUE PÁRA: o lido fica, a parada é dita (a etapa vira erro) */
  { const dirP = path.join(tmp, 'para'); fs.mkdirSync(dirP, { recursive: true });
    const BP = Object.assign({}, B, { [L('PAI-1')]: { ok: false, status: 429 } });
    const vendasP = { ok: true, linhas: [{ sku: 'SIMPLES-1' }, { sku: 'PAI-1' }, { sku: 'KITE-1' }] };
    const rp = await K.criar({ CACHE_DIR: dirP, blingGet: async (rota) => (doBling(BP, rota)), empresa: 'girassol', estoque, lerVendidos: async () => vendasP, agora: () => AG, dorme: async () => {} }).rodar();
    assert.deepStrictEqual([rp.ok, rp.lidos, rp.faltam, rp.parou], [true, 1, 2, 'o Bling não respondeu a busca do código PAI-1 (uma das buscas falhou (PAI-1)) — o resto fica pra próxima noite'], 'uma caixa do código que falha: não conclui (pode ser a do ativo)');
    assert.deepStrictEqual(Object.keys(K.lerArquivo(dirP).dados.skus), ['KITE-1'], 'o lido antes da parada ficou (a fila vai em ordem: KITE-1, PAI-1, SIMPLES-1)');
    assert.ok(K.texto(rp).endsWith(' · ⚠️ o Bling não respondeu a busca do código PAI-1 (uma das buscas falhou (PAI-1)) — o resto fica pra próxima noite'));
    for (const [nome, troca, erro] of [
      ['o detalhe com 500', { '/produtos/701': { ok: false, status: 500 } }, 'o Bling não respondeu o produto SIMPLES-1 (HTTP 500)'],
      ['o detalhe sem o produto', { '/produtos/701': { ok: true, status: 200, data: {} } }, 'o Bling não respondeu o produto SIMPLES-1 (HTTP 200)'],
      ['o detalhe que vem lista', { '/produtos/701': { ok: true, status: 200, data: { data: [] } } }, 'o Bling não respondeu o produto SIMPLES-1 (HTTP 200)'],
      ['o cadastro sem ID', { [L('SIMPLES-1')]: lista({ situacao: 'A' }) }, 'o Bling achou o código SIMPLES-1 sem o ID do cadastro'],
      ['o Bling que estoura', { [L('SIMPLES-1')]: null }, 'o Bling não respondeu a busca do código SIMPLES-1 (uma das buscas falhou (SIMPLES-1))'],
      ['o inativo com uma caixa do código que falhou', { [L('SIMPLES-1')]: lista({ id: 701, situacao: 'I' }), [L('simples-1')]: { ok: false, status: 429 } }, 'o Bling não respondeu a busca do código SIMPLES-1 (uma das buscas falhou (simples-1))'],
      ['a página cheia sem ativo', { [L('SIMPLES-1')]: lista(...Array.from({ length: 10 }, () => ({ id: 1, situacao: 'E' }))) }, 'o Bling não respondeu a busca do código SIMPLES-1 (página cheia (10 resultados para SIMPLES-1): pode haver cadastro fora dela)']]) {
      const d2 = path.join(tmp, 'p-' + nome.replace(/\W+/g, '-')); fs.mkdirSync(d2, { recursive: true });
      const BB = Object.assign({}, B, troca);
      const bg = async (rota) => { if (rota in troca && troca[rota] === null) throw new Error('caiu'); return doBling(BB, rota); };
      const rr = await K.criar({ CACHE_DIR: d2, blingGet: bg, empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'SIMPLES-1' }] }), agora: () => AG, dorme: async () => {} }).rodar();
      assert.deepStrictEqual([rr.ok, rr.lidos, rr.parou], [true, 0, erro + ' — o resto fica pra próxima noite'], nome);
    }
    /* a página cheia COM o ativo: vale o ativo (só o inativo com a busca pela metade é que não conclui) */
    { const d2 = path.join(tmp, 'cheia-ativo'); fs.mkdirSync(d2, { recursive: true });
      const BB = Object.assign({}, B, { [L('SIMPLES-1')]: lista({ id: 701, situacao: 'A' }, ...Array.from({ length: 9 }, () => ({ id: 1, situacao: 'E' }))) });
      const rr = await K.criar({ CACHE_DIR: d2, blingGet: async (rota) => (doBling(BB, rota)), empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'SIMPLES-1' }] }), agora: () => AG, dorme: async () => {} }).rodar();
      assert.deepStrictEqual([rr.parou, sem(K.lerArquivo(d2).dados.skus['SIMPLES-1'])], [undefined, { id: '701', kit: false, fonte: 'bling' }]); }
    /* todos os cadastros EXCLUÍDOS (a busca viu todos): não achado — nunca o excluído */
    { const d2 = path.join(tmp, 'excluidos'); fs.mkdirSync(d2, { recursive: true });
      const BB = Object.assign({}, B, { [L('SIMPLES-1')]: lista({ id: 690, situacao: 'E' }) });
      const rr = await K.criar({ CACHE_DIR: d2, blingGet: async (rota) => (doBling(BB, rota)), empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'SIMPLES-1' }] }), agora: () => AG, dorme: async () => {} }).rodar();
      assert.deepStrictEqual([rr.nao_achados, sem(K.lerArquivo(d2).dados.skus['SIMPLES-1'])], [1, { nao_achado: true, fonte: 'bling' }]); }
    /* o componente que não se resolve: o kit inteiro fica pra próxima (nunca o kit pela metade) */
    for (const [nome, comp, troca, erro] of [
      ['o detalhe do componente com 500', { produto: { id: 900 }, quantidade: 1 }, { '/produtos/900': { ok: false, status: 500 } }, 'o Bling não respondeu o componente 900 do kit KIT-X'],
      ['o componente sem código no Bling', { produto: { id: 901 } }, { '/produtos/901': det({ id: 901 }) }, 'o componente 901 do kit KIT-X veio sem código'],
      ['o detalhe do componente que vem lista', { produto: { id: 902 } }, { '/produtos/902': { ok: true, status: 200, data: { data: [] } } }, 'o Bling não respondeu o componente 902 do kit KIT-X'],
      ['o componente sem id', { quantidade: 2 }, {}, 'o componente ? do kit KIT-X veio sem código']]) {
      const d3 = path.join(tmp, 'c-' + nome.replace(/\W+/g, '-')); fs.mkdirSync(d3, { recursive: true });
      const BB = Object.assign({ [L('KIT-X')]: lista({ id: 899, situacao: 'A' }), '/produtos/899': det({ estrutura: { componentes: [{ produto: { id: 11 }, quantidade: 1 }, comp] } }) }, troca);
      const rr = await K.criar({ CACHE_DIR: d3, blingGet: async (rota) => (doBling(BB, rota)), empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'KIT-X' }] }), agora: () => AG, dorme: async () => {} }).rodar();
      assert.deepStrictEqual([rr.lidos, rr.parou, K.lerArquivo(d3).dados.skus['KIT-X']], [0, erro + ' — o resto fica pra próxima noite', undefined], nome);
    }
    /* o teto no meio do kit (o componente que pediria mais uma chamada): o kit fica pra próxima, sem parada */
    { const d4 = path.join(tmp, 'teto-kit'); fs.mkdirSync(d4, { recursive: true });
      const rr = await K.criar({ CACHE_DIR: d4, blingGet, empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'Kit-Bling' }] }), agora: () => AG, dorme: async () => {}, maxPorNoite: 3 }).rodar();
      assert.deepStrictEqual([rr.ok, rr.chamadas, rr.lidos, rr.faltam, rr.parou, K.lerArquivo(d4).dados.skus['KIT-BLING']], [true, 3, 0, 1, undefined, undefined], 'as 2 buscas e o detalhe; o componente 800 já não cabe');
      const rr1 = await K.criar({ CACHE_DIR: d4, blingGet, empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'Kit-Bling' }] }), agora: () => AG, dorme: async () => {}, maxPorNoite: 2 }).rodar();
      assert.deepStrictEqual([rr1.chamadas, rr1.lidos, rr1.faltam, rr1.parou], [2, 0, 1, undefined], 'o teto no detalhe: fica pra próxima');
      const rr2 = await K.criar({ CACHE_DIR: d4, blingGet, empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'SUMIU' }] }), agora: () => AG, dorme: async () => {}, maxPorNoite: 1 }).rodar();
      assert.deepStrictEqual([rr2.chamadas, rr2.lidos, rr2.faltam, rr2.parou, K.lerArquivo(d4).dados.skus.SUMIU], [1, 0, 1, undefined, undefined], 'o teto entre as caixas do código: fica pra próxima (não vira "não achado")'); } }
  /* a busca pelo código, depois da tabela velha, é a última palavra: o detalhe dela sem o código não volta pra tabela (nem fica rodando) */
  { const d7 = path.join(tmp, 'semcod'); fs.mkdirSync(d7, { recursive: true });
    assert.ok(GCAT.importar(d7, [['ID', 'Código', 'Descrição'], ['509', 'KIT-SEMCOD', 'Kit']], { quando: AG - 1000 }).ok);
    const BB = { '/produtos/509': { ok: false, status: 404 }, [L('KIT-SEMCOD')]: lista({ id: 510, situacao: 'A' }), '/produtos/510': det({ id: 510, formato: 'S' }) };
    const ch = [];
    const rr = await K.criar({ CACHE_DIR: d7, blingGet: async (rota) => { ch.push(rota); return doBling(BB, rota); }, empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'KIT-SEMCOD' }] }), agora: () => AG, dorme: async () => {}, maxPorNoite: 20 }).rodar();
    assert.deepStrictEqual([rr.lidos, rr.chamadas, ch, sem(K.lerArquivo(d7).dados.skus['KIT-SEMCOD'])], [1, 3, ['/produtos/509', L('KIT-SEMCOD'), '/produtos/510'], { id: '510', kit: false, fonte: 'bling' }]); }
  /* o componente que vem só com o ID no kit: o código dele é o do detalhe no Bling (a tabela de produtos pode ter o código antigo), e o
     ID que o próprio Bling deu vale (não se busca pelo código) */
  { const d8 = path.join(tmp, 'compvelho'); fs.mkdirSync(d8, { recursive: true });
    assert.ok(GCAT.importar(d8, [['ID', 'Código', 'Descrição'], ['640', 'COMP-VELHO', 'Comp']], { quando: AG - 1000 }).ok);
    const BB = { [L('KIT-CV')]: lista({ id: 650, situacao: 'A' }), '/produtos/650': det({ id: 650, codigo: 'KIT-CV', estrutura: { componentes: [{ produto: { id: 640 }, quantidade: 2 }] } }),
      '/produtos/640': det({ id: 640, codigo: 'COMP-NOVO', formato: 'S' }) };
    const ch = [];
    const rr = await K.criar({ CACHE_DIR: d8, blingGet: async (rota) => { ch.push(rota); return doBling(BB, rota); }, empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'KIT-CV' }] }), agora: () => AG, dorme: async () => {} }).rodar();
    assert.deepStrictEqual([rr.lidos, ch, sem(K.lerArquivo(d8).dados.skus['COMP-NOVO']), K.lerArquivo(d8).dados.skus['COMP-VELHO']], [2, [L('KIT-CV'), '/produtos/650', '/produtos/640', '/produtos/640'], { id: '640', kit: false, fonte: 'bling' }, undefined],
      'Codex #1361: o código de hoje é o do detalhe (COMP-NOVO), nunca o da planilha velha (COMP-VELHO)');
    assert.deepStrictEqual(K.explodir(K.lerArquivo(d8).dados, 'KIT-CV', 3), { sabido: true, itens: [{ sku: 'COMP-NOVO', qtd: 6 }] }); }
  /* 29/12 — O BLING DEVOLVE OUTROS PRODUTOS (não filtrou por este código): a composição de outro nunca é guardada, o código fica pra próxima
     noite e os de trás são lidos; muitos seguidos (é o Bling que não filtra): a noite para e diz */
  { const pagina = lista(...Array.from({ length: 10 }, (_, i) => ({ id: 900 + i, situacao: 'A', codigo: 'OUTRO-' + i })));
    const cena = async (nome, skus, M) => { const d = path.join(tmp, nome); fs.mkdirSync(d, { recursive: true }); const ch = [];
      const rr = await K.criar({ CACHE_DIR: d, blingGet: async (rota) => { ch.push(rota); return doBling(M, rota); }, empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: skus.map((sku) => ({ sku })) }), agora: () => AG, dorme: async () => {} }).rodar();
      return { r: rr, ch, g: K.lerArquivo(d).dados.skus }; };
    const M = { '/produtos/900': det({ id: 900, codigo: 'OUTRO-0', estrutura: { componentes: [{ produto: { id: 11 }, quantidade: 9 }] } }), [L('Z-BOM')]: lista({ id: 660, situacao: 'A' }), '/produtos/660': det({ id: 660, codigo: 'Z-BOM', formato: 'S' }) };
    for (const c of ['A-RUIM', 'a-ruim']) M[L(c)] = pagina;
    let x = await cena('outros', ['A-RUIM', 'Z-BOM'], M);
    assert.deepStrictEqual([x.r.ok, x.r.parou, x.r.sem_certeza, x.r.nao_achados, x.r.lidos, x.r.faltam, Object.keys(x.g), x.ch], [true, undefined, 1, 0, 1, 1, ['Z-BOM'], [L('A-RUIM'), L('a-ruim'), L('Z-BOM'), '/produtos/660']], 'o de trás é lido; o detalhe do outro produto nem é aberto');
    assert.ok(/ · faltam 1 · 1 código\(s\) em que o Bling respondeu com outro produto \(de novo na próxima noite\)$/.test(K.texto(x.r)), K.texto(x.r));
    /* a busca que caiu no meio não é "outro produto": o ativo podia estar nela — a noite para, como sempre */
    x = await cena('outros-e-queda', ['A-RUIM', 'Z-BOM'], Object.assign({}, M, { [L('a-ruim')]: { ok: false, status: 429 } }));
    assert.deepStrictEqual([x.r.sem_certeza, x.r.lidos, /não respondeu a busca do código A-RUIM/.test(x.r.parou)], [0, 0, true]);
    /* todos assim: para no limite de seguidos; um que lê (ou que o Bling diz que não existe) no meio recomeça a conta */
    const N = K.MAX_OUTROS_SEGUIDOS, nome = (i) => 'R' + String(100 + i), todos = (n, tira) => { const m = {}; for (let i = 0; i < n; i++) if (i !== tira) for (const c of [nome(i), nome(i).toLowerCase()]) m[L(c)] = pagina; return m; };
    x = await cena('so-outros', Array.from({ length: N + 5 }, (_, i) => nome(i)), todos(N + 5));
    assert.deepStrictEqual([N, x.r.sem_certeza, x.ch.length, /o Bling devolveu outros produtos para R119, nenhum com este código/.test(x.r.parou), Object.keys(x.g)], [20, N - 1, 2 * N, true, []]);
    x = await cena('outros-com-um-no-meio', Array.from({ length: N + 5 }, (_, i) => nome(i)), todos(N + 5, 10));
    assert.deepStrictEqual([x.r.parou, x.r.sem_certeza, x.r.nao_achados], [undefined, N + 4, 1], 'o que não existe (lista vazia) recomeça a conta');
    x = await cena('outros-com-um-lido', Array.from({ length: N + 5 }, (_, i) => nome(i)), Object.assign(todos(N + 5, 10), { [L(nome(10))]: lista({ id: 660, situacao: 'A' }), '/produtos/660': det({ id: 660, codigo: nome(10), formato: 'S' }) }));
    assert.deepStrictEqual([x.r.parou, x.r.sem_certeza, x.r.lidos], [undefined, N + 4, 1], 'e o que foi lido também');
    /* (Codex, #2496) e o que foi lido pelo ID que já se sabia (a tabela de produtos), sem busca: 21 ruins, um bom entre cada dois */
    { const d = path.join(tmp, 'outros-com-id'); fs.mkdirSync(d, { recursive: true }); const bom = (i) => nome(i) + '-B', n = N + 1, mm = todos(n);
      assert.ok(GCAT.importar(d, [['ID', 'Código', 'Descrição']].concat(Array.from({ length: n }, (_, i) => [String(5000 + i), bom(i), 'Bom'])), { quando: AG - 1000 }).ok);
      for (let i = 0; i < n; i++) mm['/produtos/' + (5000 + i)] = det({ id: 5000 + i, codigo: bom(i), formato: 'S' });
      x = await cena('outros-com-id', [].concat(...Array.from({ length: n }, (_, i) => [nome(i), bom(i)])), mm);
      assert.deepStrictEqual([x.r.parou, x.r.sem_certeza, x.r.lidos, x.ch.filter((c) => /codigo=.*-B/i.test(c))], [undefined, n, n, []]); } }
  /* O QUE NÃO LÊ não vira "nada é kit" */
  { const d5 = path.join(tmp, 'nao-le'); fs.mkdirSync(d5, { recursive: true });
    const base5 = { CACHE_DIR: d5, blingGet, empresa: 'girassol', estoque, agora: () => AG, dorme: async () => {} };
    assert.deepStrictEqual((({ ok, erro }) => [ok, erro])(await K.criar(Object.assign({}, base5, { lerVendidos: async () => ({ ok: false, erro: 'leitura do histórico INCOMPLETA: x' }) })).rodar()), [false, 'leitura do histórico INCOMPLETA: x']);
    assert.strictEqual((await K.criar(Object.assign({}, base5, { lerVendidos: async () => null })).rodar()).erro, 'não consegui ler o histórico de vendas');
    assert.strictEqual((await K.criar(Object.assign({}, base5, { lerVendidos: async () => { throw new Error('caiu'); } })).rodar()).erro, 'caiu');
    assert.strictEqual((await K.criar(Object.assign({}, base5, { lerVendidos: async () => vendas, estoque: { resumo: () => ({ ok: false, erro: 'não consegui ler a contagem do galpão' }) } })).rodar()).erro, 'não consegui ler a contagem do galpão');
    assert.strictEqual((await K.criar(Object.assign({}, base5, { lerVendidos: async () => vendas, estoque: { resumo: () => null } })).rodar()).erro, 'não consegui ler a contagem do galpão');
    fs.writeFileSync(path.join(d5, K.ARQUIVO), '{ quebrado');
    const rq = await K.criar(Object.assign({}, base5, { lerVendidos: async () => vendas })).rodar();
    assert.deepStrictEqual([rq.ok, rq.erro, fs.readFileSync(path.join(d5, K.ARQUIVO), 'utf8')], [false, 'o arquivo da composição dos kits está ilegível', '{ quebrado'], 'o ilegível não é regravado');
    fs.writeFileSync(path.join(d5, K.ARQUIVO), JSON.stringify({ skus: [] }));
    assert.strictEqual(K.lerArquivo(d5).erro, 'o arquivo da composição dos kits está num formato desconhecido');
    fs.writeFileSync(path.join(d5, K.ARQUIVO), 'null');
    assert.strictEqual(K.lerArquivo(d5).erro, 'o arquivo da composição dos kits está num formato desconhecido');
    fs.rmSync(path.join(d5, K.ARQUIVO)); fs.mkdirSync(path.join(d5, K.ARQUIVO));
    assert.ok(/^não deu pra ler a composição dos kits/.test(K.lerArquivo(d5).erro));
    assert.deepStrictEqual(K.lerArquivo(path.join(tmp, 'nao-existe')), { ok: true, dados: { skus: {} } }); }
  /* DUAS RODADAS JUNTAS: a 2ª não roda */
  { const d6 = path.join(tmp, 'juntas'); fs.mkdirSync(d6, { recursive: true });
    let solta; const espera = new Promise((ok) => { solta = ok; });
    const kg = K.criar({ CACHE_DIR: d6, blingGet: async (rota) => { await espera; return doBling(B, rota); }, empresa: 'girassol', estoque, lerVendidos: async () => ({ ok: true, linhas: [{ sku: 'SIMPLES-1' }] }), agora: () => AG, dorme: async () => {} });
    const p1 = kg.rodar();
    await new Promise((ok) => setImmediate(ok));
    const r2 = await Promise.race([kg.rodar(), new Promise((ok) => setTimeout(() => ok('a 2ª ficou esperando'), 300))]);
    assert.deepStrictEqual(r2, { ok: false, erro: 'já está rodando' });
    assert.strictEqual(kg.estado().rodando, true);
    solta(); assert.strictEqual((await p1).lidos, 1);
    assert.strictEqual(kg.estado().rodando, false); }
  /* o teto de chamadas por noite padrão e as faltas na montagem */
  assert.strictEqual(K.MAX_POR_NOITE, 1500);
  for (const ruim of [null, {}, { CACHE_DIR: dir, empresa: 'x' }, { CACHE_DIR: dir, blingGet }, { blingGet, empresa: 'x' }]) assert.throws(() => K.criar(ruim), /falta CACHE_DIR, blingGet ou empresa/);
  assert.strictEqual(K.texto(null), '✗ sem resposta');
  assert.strictEqual(K.texto({ ok: false, erro: 'x' }), '✗ x');
  assert.strictEqual(K.texto({ ok: false }), '✗ sem resposta');

  /* ═══ a etapa da madrugada ═══ */
  { const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna');
    assert.ok(NE.PECAS_NOTURNA.includes('kitsGalpao'), 'a peça é obrigatória na madrugada');
    { const semPeca = pecasFalsas(); delete semPeca.kitsGalpao; assert.throws(() => NE.criar({ empresa: 'girassol', pecas: semPeca }), /falta kitsGalpao/); }
    const OK = { ok: true, de: '2026-09-18', ate: '2026-12-16', vendidos: 3, do_galpao: 1, do_checkout: 1, guardados: 0, chamadas: 2, lidos: 1, kits: 0, simples: 1, pais: 0, nao_achados: 0, sem_composicao: 0, faltam: 0 };
    let resultado = OK;
    const chamou = [];
    const peca = { rodar: async () => { chamou.push('rodar'); return resultado; }, estado: () => ({ ok: true, rodando: false }) };
    const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
    const _l = console.log, _e = console.error; console.log = () => {}; console.error = () => {};
    const bloq = (m) => { const M = require(m); const o = { request: M.request, get: M.get }; M.request = () => { throw new Error('rede bloqueada'); }; M.get = M.request; return () => Object.assign(M, o); };
    const solta = [bloq('http'), bloq('https')];
    const n = NE.criar({ empresa: 'girassol', pecas: pecasFalsas({ kitsGalpao: peca }) });
    const nA = NE.criar({ empresa: 'amb', pecas: pecasFalsas({ kitsGalpao: peca }) });
    let n1, n2, n3, n4, nAmb;
    try {
      n1 = await n.rotinaNoturna('teste');
      resultado = Object.assign({}, OK, { parou: 'o Bling não respondeu o código X (HTTP 429) — o resto fica pra próxima noite' });
      n2 = await n.rotinaNoturna('teste');
      resultado = { ok: false, erro: 'leitura do histórico INCOMPLETA: x' };
      n3 = await n.rotinaNoturna('teste');
      resultado = null;
      n4 = await n.rotinaNoturna('teste');
      chamou.length = 0; resultado = OK;
      nAmb = await nA.rotinaNoturna('teste');
    } finally { solta.forEach((f) => f()); console.log = _l; console.error = _e; global.setTimeout = _st; }
    const eta = (no) => no.etapas.find((x) => x.nome === 'a composição dos kits vendidos');
    const nomes = n1.etapas.map((x) => x.nome);
    assert.deepStrictEqual(nomes.slice(-7), ['o que já coube no galpão', 'a composição dos kits vendidos', 'o giro de cada produto', 'as 🔁 trocas de lugar da semana', 'o 📈 resultado do galpão (ontem)', 'pesos dos produtos do galpão', 'fotos do catálogo'], nomes.join(' | '));
    assert.deepStrictEqual([eta(n1).estado, eta(n1).detalhe], ['ok', K.texto(OK)]);
    assert.deepStrictEqual([eta(n2).estado, eta(n2).detalhe], ['erro', K.texto(Object.assign({}, OK, { parou: 'o Bling não respondeu o código X (HTTP 429) — o resto fica pra próxima noite' }))], 'o Bling que parou: erro (o lido ficou)');
    assert.deepStrictEqual([eta(n3).estado, eta(n3).detalhe], ['erro', '✗ leitura do histórico INCOMPLETA: x']);
    assert.deepStrictEqual([eta(n4).estado, eta(n4).detalhe], ['erro', '✗ sem resposta']);
    assert.deepStrictEqual([eta(nAmb).estado, eta(nAmb).detalhe, chamou], ['ok', 'o WMS está desligado pra esta empresa (a ficha) — nada a desmontar', []], 'a AMB (o WMS desligado): não gasta cota, e não é "pulada"');
    assert.deepStrictEqual([n.contexto.galpao, nA.contexto.galpao, n.contexto.kitsGalpao.estado()], [true, false, { ok: true, rodando: false }]); }
  /* as três empresas montam a peça com o Bling, o CACHE_DIR e o nome do histórico delas */
  for (const [f, emp] of [['girassol-backup-offline/gbo-app.js', 'girassol'], ['good-checkout-offline/index.js', 'good'], ['amb-checkout-offline/index.js', 'amb']]) {
    const src = fs.readFileSync(path.join(raiz, f), 'utf8');
    assert.ok(src.includes("kitsGalpao: require('../lib/galpao-kits').criar({ CACHE_DIR, blingGet, empresa: '" + emp + "' }),"), f + ': a peça dos kits não está montada');
  }
  for (const [f, emp] of [['girassol-backup-offline/historico.js', 'girassol'], ['good-checkout-offline/historico-good.js', 'good'], ['amb-checkout-offline/amb-historico.js', 'amb']]) {
    assert.ok(new RegExp("empresa: '" + emp + "',").test(fs.readFileSync(path.join(raiz, f), 'utf8')), f + ': o nome da empresa no histórico de vendas é o mesmo');
  }

  _fim = true;
  console.log('ok — 🧩 a composição dos kits vendidos: as vendas dos 90 dias do histórico (as páginas, a janela de São Paulo, o que não lê é incompleto, o teto), o que cada SKU vendido é (o contado no galpão e o kit do checkout sem o Bling; o resto no Bling: o código como veio, o detalhe, os componentes pela tabela, pela contagem ou pelo Bling), o desmontar, a validade, o teto e a parada (o lido fica), o que não lê, duas rodadas juntas, a etapa da madrugada (a AMB sem WMS não gasta cota) e as três empresas');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
