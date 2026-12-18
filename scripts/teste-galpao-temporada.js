'use strict';
/* 18/12 — 📅 A TEMPORADA: O MESMO PERÍODO DO ANO PASSADO (passo 6d4 do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pelas peças de produção: a
   janela (lib/galpao-temporada › janela), a leitura de um período do passado e do 1º dia do histórico (lib/galpao-vendas › lerVendas
   com `de`/`ate`, lerInicio — com um fetch de mentira no lugar do Supabase), as visitas do ano passado (contar), a classe do ano passado
   só de quem ainda tem estoque (calcular), a classe que vale (aplicar), os vendidos que o kit desmonta (lerVendidos) e a etapa do giro
   da madrugada nos arquivos de verdade da empresa (lib/galpao-giro com a empresa: a temporada que sobe a classe, o ano passado que não
   está inteiro e o que não lê — nunca derrubando o giro dos conferidos). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-temporada-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const GT = require('../lib/galpao-temporada');
const V = require('../lib/galpao-vendas');
const GI = require('../lib/galpao-giro');
const GK = require('../lib/galpao-kits');
const GE = require('../lib/galpao-estoque');

const AG = Date.parse('2026-12-18T15:00:00Z');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-temporada: terminou sem chegar ao fim'); process.exitCode = 1; } });

(async () => {
  /* ═══ janela ═══ */
  assert.deepStrictEqual(GT.janela(AG), { hoje: '2026-12-18', de: '2025-12-18', ate: '2026-01-16', dias: 30 }, 'os próximos 30 dias, um ano antes');
  assert.deepStrictEqual(GT.janela(Date.parse('2026-12-19T02:00:00Z')).hoje, '2026-12-18', 'o dia de São Paulo (23:00 de 18/12)');
  assert.deepStrictEqual(GT.janela(Date.parse('2028-02-29T15:00:00Z')), { hoje: '2028-02-29', de: '2027-02-28', ate: '2027-03-29', dias: 30 }, 'o 29/02 vira 28/02');
  assert.deepStrictEqual(GT.janela(AG, 7), { hoje: '2026-12-18', de: '2025-12-18', ate: '2025-12-24', dias: 7 });
  assert.strictEqual(GT.DIAS_TEMPORADA, 30);

  /* ═══ lerVendas (um período do passado) e lerInicio ═══ */
  { const pedidos = [];
    const resp = (st, corpo) => ({ ok: st >= 200 && st < 300, status: st, json: async () => corpo });
    let fila = [];
    const fetchF = async (url, opts) => { pedidos.push([url, opts.headers.apikey, !!opts.signal]); return fila.shift(); };
    const cfg = (e) => (e === 'girassol' ? { url: 'https://supa.exemplo/', key: 'chave-x' } : {});
    fila = [resp(200, [{ numero_pedido: '1', sku: 'A', quantidade: 2 }])];
    const r = await V.lerVendas({ empresa: 'girassol', de: '2025-12-18', ate: '2026-01-16', campos: ['numero_pedido', 'sku', 'quantidade'], fetch: fetchF, cfg });
    assert.deepStrictEqual([r.ok, r.de, r.ate, r.linhas.length], [true, '2025-12-18', '2026-01-16', 1]);
    assert.strictEqual(pedidos[0][0], 'https://supa.exemplo/rest/v1/vendas_historico?empresa=eq.girassol&data_venda=gte.2025-12-18&data_venda=lte.2026-01-16&select=numero_pedido,sku,quantidade&order=id.asc&limit=1000&offset=0');
    for (const [de, ate] of [['2026-01-16', '2025-12-18'], ['2025-13-01', '2026-01-16'], ['2025-02-30', '2025-03-01'], ['2024-01-01', '2025-01-02'], ['2025-12-18', undefined], [undefined, '2025-12-18'], ['18/12/2025', '2026-01-16']]) {
      const x = await V.lerVendas({ empresa: 'girassol', de, ate, fetch: fetchF, cfg });
      assert.deepStrictEqual([x.ok, /^período inválido/.test(x.erro)], [false, true], de + ' a ' + ate);
    }
    assert.strictEqual((await V.lerVendas({ empresa: 'girassol', de: '2025-01-01', ate: '2026-01-01', fetch: async () => resp(200, []), cfg })).ok, true, 'um ano inteiro (366 dias) ainda vale');
    fila = [resp(200, Array.from({ length: 1000 }, () => ({ sku: 'A' })))];
    assert.ok(/passou de 1 páginas .* de 2025-12-18 a 2026-01-16/.test((await V.lerVendas({ empresa: 'girassol', de: '2025-12-18', ate: '2026-01-16', fetch: fetchF, cfg, maxPaginas: 1 })).erro), 'o teto diz o período');
    /* o 1º dia do histórico */
    pedidos.length = 0; fila = [resp(200, [{ data_venda: '2026-01-01' }])];
    assert.deepStrictEqual(await V.lerInicio({ empresa: 'girassol', fetch: fetchF, cfg }), { ok: true, inicio: '2026-01-01' });
    assert.deepStrictEqual(pedidos[0], ['https://supa.exemplo/rest/v1/vendas_historico?empresa=eq.girassol&data_venda=not.is.null&select=data_venda&order=data_venda.asc&limit=1&offset=0', 'chave-x', true], 'uma linha, a mais antiga');
    fila = [resp(200, [{ data_venda: '2026-01-02T03:00:00+00:00' }])];
    assert.deepStrictEqual(await V.lerInicio({ empresa: 'girassol', fetch: fetchF, cfg }), { ok: true, inicio: '2026-01-02' }, 'a data com hora');
    fila = [resp(200, [])];
    assert.deepStrictEqual(await V.lerInicio({ empresa: 'girassol', fetch: fetchF, cfg }), { ok: true, inicio: null }, 'o histórico vazio');
    fila = [resp(200, [{ data_venda: 'ontem' }])];
    assert.deepStrictEqual(await V.lerInicio({ empresa: 'girassol', fetch: fetchF, cfg }), { ok: false, erro: 'o 1º dia do histórico veio num formato inesperado' });
    fila = [resp(500, null)];
    assert.ok(/INCOMPLETA.*HTTP 500/.test((await V.lerInicio({ empresa: 'girassol', fetch: fetchF, cfg })).erro));
    assert.deepStrictEqual(await V.lerInicio({ empresa: 'girassol', fetch: async () => { throw new Error('sem rede'); }, cfg }), { ok: false, erro: 'sem rede' });
    assert.deepStrictEqual(await V.lerInicio({ empresa: 'good', fetch: fetchF, cfg }), { ok: false, erro: 'o histórico de vendas da empresa não está configurado (SUPABASE_URL_VENDAS_GOOD)' });
    assert.deepStrictEqual(await V.lerInicio({}), { ok: false, erro: 'falta a empresa' }); }

  /* ═══ contar ═══ */
  const kits = { skus: { 'PROD-A': { kit: false }, 'COMP-X': { kit: false }, SAZ: { kit: false }, KIT1: { kit: true, comps: [{ sku: 'COMP-X', qtd: 2 }, { sku: 'PROD-A', qtd: 1 }] }, PAI: { pai: true } } };
  { const c = GT.contar([
    { numero_pedido: '10', sku: 'prod-a ', quantidade: 3 }, { numero_pedido: '10', sku: 'KIT1', quantidade: 1 },   /* o PROD-A por dois caminhos: 1 visita, 4 peças */
    { numero_pedido: '11', sku: 'COMP-X' },                                                                         /* sem quantidade: 1 */
    { numero_pedido: 12, sku: 'KNL', quantidade: 1 }, { numero_pedido: 12, sku: 'SAZ', quantidade: 2 },              /* o kit não lido: fora, dito */
    { numero_pedido: '13', sku: 'PAI', quantidade: 1 },                                                              /* nenhum sabido: não é visita */
    { sku: 'SAZ', quantidade: 5 }, { numero_pedido: ' ', sku: 'SAZ', quantidade: 5 },                                /* sem o pedido: fora, contado */
    null, { numero_pedido: '14', sku: '' }], kits);
    assert.deepStrictEqual(c, { pedidos: 3, produtos: { 'PROD-A': { visitas: 1, pecas: 4, pecas_visita: [4] }, 'COMP-X': { visitas: 2, pecas: 3, pecas_visita: [2, 1] }, SAZ: { visitas: 1, pecas: 2, pecas_visita: [2] } },
      sem_pedido: 2, nao_sabidos: { pedidos: 2, itens: 2, por_motivo: { nao_lido: 1, pai: 1 }, exemplos: [{ sku: 'KNL', motivo: 'nao_lido' }, { sku: 'PAI', motivo: 'pai' }] } }); }
  assert.deepStrictEqual(GT.contar(null, kits), { pedidos: 0, produtos: {}, sem_pedido: 0, nao_sabidos: { pedidos: 0, itens: 0, por_motivo: {}, exemplos: [] } });

  /* ═══ calcular ═══ */
  const JAN = GT.janela(AG);
  /* o ano passado: SAZ em 30 pedidos e PROD-A em 5 (os A: começam antes dos 80%), VELHO em 3 (o B — vendeu, mas não tem estoque), COMP-X em 2 (o C) */
  const linhasAP = [];
  for (let k = 0; k < 30; k++) linhasAP.push({ numero_pedido: 'S' + k, sku: 'SAZ', quantidade: k === 0 ? 10 : 2 });
  for (let k = 0; k < 5; k++) linhasAP.push({ numero_pedido: 'P' + k, sku: 'PROD-A', quantidade: 1 });
  for (let k = 0; k < 2; k++) linhasAP.push({ numero_pedido: 'C' + k, sku: 'COMP-X', quantidade: 1 });
  for (let k = 0; k < 3; k++) linhasAP.push({ numero_pedido: 'V' + k, sku: 'VELHO', quantidade: 1 });
  const kits2 = { skus: Object.assign({}, kits.skus, { VELHO: { kit: false }, 'PROD-B': { kit: false } }) };
  { const r = GT.calcular({ linhas: linhasAP, kits: kits2, inicio: '2025-12-01', janela: JAN, comEstoque: new Set(['SAZ', 'PROD-A', 'COMP-X']), volumeDe: (s) => (s === 'SAZ' ? { cm3: 100, fonte: 'caixa' } : null) });
    assert.deepStrictEqual([r.ok, r.de, r.ate, r.inicio, r.pedidos, r.classes, r.sem_estoque, r.sem_pedido], [true, '2025-12-18', '2026-01-16', '2025-12-01', 40, { A: 2, B: 1, C: 1 }, 1, 0]);
    assert.deepStrictEqual(r.produtos, {
      SAZ: { classe: 'A', visitas_dia: 1, pecas_dia: 2.267, pecas_visita_p95: 2, fluxo_cm3_dia: 227, volume_peca_cm3: 100, volume_fonte: 'caixa' },
      'PROD-A': { classe: 'A', visitas_dia: 0.167, pecas_dia: 0.167, pecas_visita_p95: 1, fluxo_cm3_dia: null, volume_peca_cm3: null, volume_fonte: null } },
    'o A e o B do ano passado, com os números por dia (30 dias); o C fica fora; o VELHO (sem estoque) fica fora e é contado'); }
  assert.deepStrictEqual(GT.calcular({ linhas: linhasAP, kits: kits2, inicio: '2026-01-01', janela: JAN, comEstoque: new Set(['SAZ']) }),
    { ok: true, de: '2025-12-18', ate: '2026-01-16', inicio: '2026-01-01', sem_ano_passado: true, motivo: 'o histórico de vendas começa em 2026-01-01: o mesmo período do ano passado (de 2025-12-18 a 2026-01-16) não está inteiro nele' },
    'o ano passado pela metade: não calcula (o número pela metade diria que vende menos)');
  assert.deepStrictEqual(GT.calcular({ inicio: null, janela: JAN }), { ok: true, de: '2025-12-18', ate: '2026-01-16', inicio: null, sem_ano_passado: true, motivo: 'o histórico de vendas da empresa está vazio' });
  assert.strictEqual(GT.calcular({ linhas: linhasAP, kits: kits2, inicio: '2025-12-18', janela: JAN, comEstoque: new Set(['SAZ']) }).sem_ano_passado, undefined, 'começa no 1º dia da janela: inteiro');
  assert.deepStrictEqual(Object.keys(GT.calcular({ linhas: linhasAP, kits: kits2, inicio: '2025-01-01', janela: JAN }).produtos), [], 'sem a lista de quem tem estoque: ninguém');

  /* ═══ aplicar ═══ */
  { const giro = {
      'PROD-A': { visitas: 3, pecas: 7, visitas_dia: 0.1, pecas_dia: 0.5, pecas_visita_p95: 3, classe: 'C', fluxo_cm3_dia: 1000, volume_peca_cm3: 2000, volume_fonte: 'caixa', afins: [{ sku: 'X', afinidade: 0.5, juntos: 10 }] },
      'COMP-X': { visitas: 30, pecas: 60, visitas_dia: 1, pecas_dia: 2, pecas_visita_p95: 2, classe: 'A', fluxo_cm3_dia: 400, volume_peca_cm3: 200, volume_fonte: 'peca', afins: [] },
      SEMC: { visitas: 1, pecas: 1, visitas_dia: 0.5, pecas_dia: 0.03, pecas_visita_p95: 1, classe: null, fluxo_cm3_dia: null, volume_peca_cm3: null, volume_fonte: null, afins: [] } };
    const antes = JSON.stringify(giro);
    const t = { produtos: {
      'PROD-A': { classe: 'A', visitas_dia: 0.9, pecas_dia: 0.4, pecas_visita_p95: 5, fluxo_cm3_dia: 300, volume_peca_cm3: 50, volume_fonte: 'peca' },
      'COMP-X': { classe: 'B', visitas_dia: 3, pecas_dia: 9, pecas_visita_p95: 9, fluxo_cm3_dia: 9000, volume_peca_cm3: 200, volume_fonte: 'peca' },
      SEMC: { classe: 'B', visitas_dia: 0.2, pecas_dia: 0.3, pecas_visita_p95: 2, fluxo_cm3_dia: null, volume_peca_cm3: null, volume_fonte: null },
      SAZ: { classe: 'A', visitas_dia: 1, pecas_dia: 2.267, pecas_visita_p95: 2, fluxo_cm3_dia: 227, volume_peca_cm3: 100, volume_fonte: 'caixa' },
      RUIM: { classe: 'C', visitas_dia: 5, pecas_dia: 5 }, NADA: null } };
    const a = GT.aplicar(giro, t);
    assert.strictEqual(JSON.stringify(giro), antes, 'não mexe no que recebe');
    assert.strictEqual(a.elevados, 3);
    assert.deepStrictEqual(a.produtos['PROD-A'], { visitas: 3, pecas: 7, visitas_dia: 0.9, pecas_dia: 0.5, pecas_visita_p95: 5, classe: 'A', fluxo_cm3_dia: 1000, volume_peca_cm3: 2000, volume_fonte: 'caixa',
      afins: [{ sku: 'X', afinidade: 0.5, juntos: 10 }], temporada: { classe: 'A', classe_hoje: 'C', visitas_dia: 0.9, pecas_dia: 0.4 } }, 'o C que era A no ano passado: A, com o maior de cada número (o volume do giro)');
    assert.strictEqual(a.produtos['COMP-X'], giro['COMP-X'], 'hoje já é melhor (A): fica como está');
    assert.deepStrictEqual([a.produtos.SEMC.classe, a.produtos.SEMC.temporada.classe_hoje, a.produtos.SEMC.pecas_visita_p95, a.produtos.SEMC.visitas_dia, a.produtos.SEMC.pecas_dia], ['B', null, 2, 0.5, 0.3],
      'o sem classe (pouco dado) sobe pra B; o maior de cada número (as visitas de hoje, as peças do ano passado)');
    assert.deepStrictEqual(a.produtos.SAZ, { visitas: null, pecas: null, afins: [], classe: 'A', visitas_dia: 1, pecas_dia: 2.267, pecas_visita_p95: 2, fluxo_cm3_dia: 227, volume_peca_cm3: 100, volume_fonte: 'caixa',
      temporada: { classe: 'A', classe_hoje: null, visitas_dia: 1, pecas_dia: 2.267 } }, 'o que não saiu nos conferidos entra só com o ano passado (as contagens de hoje: sem dado, nunca zero)');
    assert.strictEqual('RUIM' in a.produtos, false, 'o C do ano passado não muda nada');
    assert.deepStrictEqual(GT.aplicar(null, null), { produtos: {}, elevados: 0 });
    assert.strictEqual(GT.aplicar({ Q: { classe: 'B' } }, { produtos: { Q: { classe: 'B' } } }).elevados, 0, 'a mesma classe: fica'); }

  /* ═══ lerVendidos (o que o kit desmonta) ═══ */
  { const pedidos = [];
    let resp90 = { ok: true, de: '2026-09-20', ate: '2026-12-18', linhas: [{ sku: 'A' }] }, respT = { ok: true, de: '2025-12-18', ate: '2026-01-16', linhas: [{ sku: 'SAZ' }] };
    const ler = async (a) => { pedidos.push(a); return a.de ? respT : resp90; };
    let r = await GT.lerVendidos({ empresa: 'good', agora: AG, ler });
    assert.deepStrictEqual(pedidos, [{ empresa: 'good', agora: AG }, { empresa: 'good', de: '2025-12-18', ate: '2026-01-16' }]);
    assert.deepStrictEqual(r, { ok: true, de: '2026-09-20', ate: '2026-12-18', linhas: [{ sku: 'A' }, { sku: 'SAZ' }], temporada: { de: '2025-12-18', ate: '2026-01-16' } });
    respT = { ok: false, erro: 'caiu' };
    r = await GT.lerVendidos({ empresa: 'good', agora: AG, ler });
    assert.deepStrictEqual(r, { ok: true, de: '2026-09-20', ate: '2026-12-18', linhas: [{ sku: 'A' }], temporada_erro: 'caiu' }, 'o ano passado que não lê não derruba os 90 dias');
    respT = null;
    assert.strictEqual((await GT.lerVendidos({ empresa: 'good', agora: AG, ler })).temporada_erro, 'sem resposta');
    resp90 = { ok: false, erro: 'sem rede' }; pedidos.length = 0;
    assert.deepStrictEqual(await GT.lerVendidos({ empresa: 'good', agora: AG, ler }), { ok: false, erro: 'sem rede' });
    assert.strictEqual(pedidos.length, 1, 'os 90 dias que não leem: nem tenta o ano passado'); }

  /* ═══ a etapa do giro com a temporada, nos arquivos de verdade ═══ */
  const dir = path.join(tmp, 'girassol');
  fs.mkdirSync(dir, { recursive: true });
  const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const G = require('../lib/galpao-enderecos');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, nivelDe: 1, nivelAte: 1, aptos: 2 }).enderecos, 'x');
  assert.ok(est.definir({ endereco: 'A-02-01-01', sku: 'PROD-A', qtd: 6, master: true, por_caixa: 3, medida: { l: 30, a: 20, p: 10 }, quem: 'lucas', agora: AG }).ok);
  assert.ok(est.definir({ endereco: 'A-02-01-02', sku: 'SAZ', qtd: 4, quem: 'lucas', agora: AG }).ok);
  assert.ok(est.definir({ endereco: 'A-02-01-02', sku: 'COMP-X', qtd: 4, quem: 'lucas', agora: AG }).ok);
  fs.writeFileSync(path.join(dir, GK.ARQUIVO), JSON.stringify(kits2));
  /* os conferidos de hoje: o COMP-X e o PROD-B são os A (12 e 7 pedidos), o PROD-A o C (1 de 20) */
  const conf = {};
  for (let k = 1; k <= 12; k++) conf['c' + k] = { conferido_em: '2026-12-' + String(k).padStart(2, '0') + 'T12:00:00Z', itens: [{ sku: 'COMP-X', qtd: 1 }] };
  conf.p1 = { conferido_em: '2026-11-20T12:00:00Z', itens: [{ sku: 'PROD-A', qtd: 1 }] };
  for (let k = 1; k <= 7; k++) conf['q' + k] = { conferido_em: '2026-12-1' + k + 'T12:00:00Z', itens: [{ sku: 'PROD-B', qtd: 1 }] };
  fs.writeFileSync(path.join(dir, 'conferidos.json'), JSON.stringify(conf));
  const chamadas = [];
  let inicio = { ok: true, inicio: '2025-06-01' }, vendas = { ok: true, linhas: linhasAP };
  const lerInicio = async (a) => { chamadas.push(['inicio', a]); if (inicio === 'ESTOURA') throw new Error('caiu'); return inicio; };
  const lerVendas = async (a) => { chamadas.push(['vendas', a]); return vendas; };
  let defeitos = new Set();
  const giro = () => GI.criar({ CACHE_DIR: dir, agora: () => AG, empresa: 'girassol', lerInicio, lerVendas, ehDefeito: (e) => defeitos.has(e) });
  let r = await giro().rodar();
  assert.deepStrictEqual(chamadas, [['inicio', { empresa: 'girassol' }], ['vendas', { empresa: 'girassol', de: '2025-12-18', ate: '2026-01-16', campos: ['numero_pedido', 'sku', 'quantidade'] }]]);
  assert.deepStrictEqual([r.ok, r.classes, r.temporada], [true, { A: 2, B: 0, C: 1 }, { de: '2025-12-18', ate: '2026-01-16', inicio: '2025-06-01', pedidos: 40, produtos: 2, elevados: 2, sem_estoque: 1, sem_pedido: 0,
    nao_sabidos: { pedidos: 0, itens: 0 } }], 'a classe dos conferidos fica no resumo; a temporada sobe o PROD-A (C → A) e o SAZ (não saiu hoje → A); o COMP-X (C no ano passado) e o VELHO (sem estoque) ficam');
  let gd = GI.lerArquivo(dir).dados;
  assert.deepStrictEqual([gd.produtos['COMP-X'].classe, gd.produtos['PROD-A'].classe, gd.produtos['PROD-A'].temporada, gd.produtos.SAZ.classe, gd.produtos.SAZ.temporada.classe_hoje, gd.produtos['PROD-B'].classe],
    ['A', 'A', { classe: 'A', classe_hoje: 'C', visitas_dia: 0.167, pecas_dia: 0.167 }, 'A', null, 'A'], 'o arquivo do giro já tem a classe que vale');
  assert.deepStrictEqual(gd.temporada, r.temporada, 'o resumo da temporada vai no arquivo');
  assert.strictEqual(gd.produtos.SAZ.fluxo_cm3_dia, null, 'sem o volume da peça: sem fluxo');
  assert.ok(GI.texto(r).endsWith(' · temporada (2025-12-18 a 2026-01-16): 40 pedido(s) no ano passado, 2 produto(s) A/B com estoque, 2 sobe(m) de classe (1 sem estoque, fora)'), GI.texto(r));
  /* o estoque só na área de defeito não é estoque */
  defeitos = new Set(['A-02-01-02']);
  r = await giro().rodar();
  assert.deepStrictEqual([r.temporada.elevados, r.temporada.sem_estoque, GI.lerArquivo(dir).dados.produtos.SAZ], [1, 2, undefined], 'o SAZ contado só na área de defeito: sem estoque');
  defeitos = new Set(['QUEBRA']);
  /* o ano passado que não está inteiro no histórico: nem lê as vendas; o giro dos conferidos fica como é */
  inicio = { ok: true, inicio: '2026-01-01' }; chamadas.length = 0;
  r = await giro().rodar();
  assert.deepStrictEqual([chamadas.map((c) => c[0]), r.classes, r.temporada], [['inicio'], { A: 2, B: 0, C: 1 }, { de: '2025-12-18', ate: '2026-01-16', inicio: '2026-01-01', sem_ano_passado: true,
    motivo: 'o histórico de vendas começa em 2026-01-01: o mesmo período do ano passado (de 2025-12-18 a 2026-01-16) não está inteiro nele' }]);
  gd = GI.lerArquivo(dir).dados;
  assert.deepStrictEqual([gd.produtos['PROD-A'].classe, 'temporada' in gd.produtos['PROD-A'], 'SAZ' in gd.produtos], ['C', false, false], 'sem o ano passado: a classe dos conferidos');
  assert.ok(/ · temporada \(2025-12-18 a 2026-01-16\): ainda sem o ano passado — o histórico de vendas começa em 2026-01-01/.test(GI.texto(r)));
  inicio = { ok: true, inicio: null };
  assert.strictEqual((await giro().rodar()).temporada.motivo, 'o histórico de vendas da empresa está vazio');
  /* o que não lê: dito — o giro dos conferidos sai igual */
  for (const [ini, vd, erro] of [[{ ok: false, erro: 'sem rede' }, null, 'sem rede'], ['ESTOURA', null, 'caiu'], [{ ok: true, inicio: '2025-01-01' }, { ok: false, erro: 'INCOMPLETA' }, 'INCOMPLETA'],
    [{ ok: true, inicio: '2025-01-01' }, { ok: true }, 'sem resposta'], [null, null, 'sem resposta']]) {
    inicio = ini; vendas = vd;
    r = await giro().rodar();
    assert.deepStrictEqual([r.ok, r.classes, r.temporada], [true, { A: 2, B: 0, C: 1 }, { de: '2025-12-18', ate: '2026-01-16', erro }], erro);
    assert.strictEqual(GI.lerArquivo(dir).dados.produtos['PROD-A'].classe, 'C');
    assert.ok(GI.texto(r).endsWith(' · ⚠️ a temporada (2025-12-18 a 2026-01-16) não leu: ' + erro), GI.texto(r));
  }
  /* a contagem que não lê: a temporada não sabe quem tem estoque (dito) */
  inicio = { ok: true, inicio: '2025-06-01' }; vendas = { ok: true, linhas: linhasAP };
  { const r2 = await GI.criar({ CACHE_DIR: dir, agora: () => AG, empresa: 'girassol', lerInicio, lerVendas, estoque: { resumo: () => ({ ok: false, erro: 'x' }), caixasDe: () => ({ ok: true, caixas: {} }) } }).rodar();
    assert.deepStrictEqual(r2.temporada, { de: '2025-12-18', ate: '2026-01-16', erro: 'não consegui ler a contagem do galpão (quem ainda tem estoque)' }); }
  /* (o Codex, #1397) o produto que no ano passado só saiu DENTRO de um kit: o volume dele vem da caixa master medida (o fluxo, a casa) */
  { const d3 = path.join(tmp, 'good');
    fs.mkdirSync(d3, { recursive: true });
    const e3 = GE.criar({ arquivo: path.join(d3, 'galpao-estoque.json') });
    assert.ok(e3.definir({ endereco: 'A-02-01-01', sku: 'CAIXA-Z', qtd: 8, master: true, por_caixa: 2, medida: { l: 10, a: 10, p: 10 }, quem: 'lucas', agora: AG }).ok);   /* 1000 cm³ ÷ 2 = 500 */
    fs.writeFileSync(path.join(d3, GK.ARQUIVO), JSON.stringify({ skus: { 'CAIXA-Z': { kit: false }, KITZ: { kit: true, comps: [{ sku: 'CAIXA-Z', qtd: 1 }] }, OUTRO: { kit: false } } }));
    const c3 = {};
    for (let k = 1; k <= 14; k++) c3['o' + k] = { conferido_em: '2026-12-' + String(k).padStart(2, '0') + 'T12:00:00Z', itens: [{ sku: 'OUTRO', qtd: 1 }] };
    fs.writeFileSync(path.join(d3, 'conferidos.json'), JSON.stringify(c3));
    const lz = Array.from({ length: 20 }, (_, k) => ({ numero_pedido: 'Z' + k, sku: 'KITZ', quantidade: 1 }));
    const r3 = await GI.criar({ CACHE_DIR: d3, agora: () => AG, empresa: 'good', lerInicio: async () => ({ ok: true, inicio: '2025-01-01' }), lerVendas: async () => ({ ok: true, linhas: lz }), ehDefeito: () => false }).rodar();
    const z = GI.lerArquivo(d3).dados.produtos['CAIXA-Z'];
    assert.deepStrictEqual([r3.temporada.elevados, z.classe, z.pecas_dia, z.volume_peca_cm3, z.volume_fonte, z.fluxo_cm3_dia], [1, 'A', 0.667, 500, 'caixa', 333], 'a caixa master medida dá o volume do que saiu no kit'); }
  /* sem a empresa: sem temporada (nem a linha) */
  chamadas.length = 0;
  r = await GI.criar({ CACHE_DIR: dir, agora: () => AG, lerInicio, lerVendas }).rodar();
  assert.deepStrictEqual([chamadas.length, 'temporada' in r, 'temporada' in GI.lerArquivo(dir).dados, /temporada/.test(GI.texto(r))], [0, false, false, false]);

  /* ═══ o kit: os vendidos da temporada entram na desmontagem (a peça de produção, sem o fetch) ═══ */
  { const antes = V.lerVendas;
    const pedidos = [];
    V.lerVendas = async (a) => { pedidos.push(a); return a.de ? { ok: true, de: a.de, ate: a.ate, linhas: [{ sku: 'SAZ' }] } : { ok: true, de: '2026-09-20', ate: '2026-12-18', linhas: [{ sku: 'PROD-A' }] }; };
    try {
      const K = GK.criar({ CACHE_DIR: dir, empresa: 'girassol', blingGet: async () => { throw new Error('não devia chamar o Bling'); }, agora: () => AG, dorme: async () => {}, estoque: est });
      const rk = await K.rodar();
      assert.deepStrictEqual([rk.ok, rk.vendidos, rk.temporada, pedidos.map((p) => p.de || '90')], [true, 2, { de: '2025-12-18', ate: '2026-01-16' }, ['90', '2025-12-18']], JSON.stringify(rk));
      assert.ok(GK.texto(rk).endsWith(' · com os vendidos de 2025-12-18 a 2026-01-16 (a temporada)'), GK.texto(rk));
      V.lerVendas = async (a) => (a.de ? { ok: false, erro: 'caiu' } : { ok: true, de: '2026-09-20', ate: '2026-12-18', linhas: [{ sku: 'PROD-A' }] });
      const rk2 = await K.rodar();
      assert.deepStrictEqual([rk2.ok, rk2.vendidos, rk2.temporada_erro], [true, 1, 'caiu']);
      assert.ok(GK.texto(rk2).endsWith(' · ⚠️ os vendidos do ano passado (a temporada) não leram: caiu'), GK.texto(rk2));
    } finally { V.lerVendas = antes; } }

  _fim = true;
  console.log('ok — 📅 a temporada (6d4): o mesmo período do ano passado (os próximos 30 dias, um ano antes), lido do histórico de vendas só quando ele está inteiro; as visitas e a classe do ano passado só de quem ainda tem estoque (fora a área de defeito); a classe que vale no giro (o maior de cada número, marcada); o kit da temporada desmontado; o que não lê, dito, sem derrubar o giro');
})().catch((e) => { console.error(e); process.exit(1); });
