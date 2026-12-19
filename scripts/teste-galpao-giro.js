'use strict';
/* 16/12 — 🔄 O GIRO E A CLASSE DE CADA PRODUTO ÚNICO (passo 6d do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pelas peças de produção: a conta dos
   pedidos conferidos (lib/galpao-giro › contar — os kits desmontados por lib/galpao-kits › explodir), a classe ABC por visitas, o
   fluxo e os que saem juntos (classificar — a afinidade, 6d3), a rodada sobre os arquivos de verdade da empresa (a contagem, a tabela do Bling), o que não lê, a etapa da
   madrugada (lib/checkout/noturna-empresa) e as três empresas. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-giro-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const GI = require('../lib/galpao-giro');
const GK = require('../lib/galpao-kits');
const GE = require('../lib/galpao-estoque');
const GCAT = require('../lib/galpao-catalogo');

const AG = Date.parse('2026-12-16T15:00:00Z');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-giro: terminou sem chegar ao fim'); process.exitCode = 1; } });

(async () => {
  /* ═══ p95 ═══ */
  assert.strictEqual(GI.p95([]), null);
  assert.strictEqual(GI.p95(null), null);
  assert.strictEqual(GI.p95([7]), 7);
  assert.strictEqual(GI.p95(Array.from({ length: 20 }, (_, k) => 20 - k)), 19, 'o 19º de 20 (⌈0,95 × 20⌉), na ordem');
  assert.strictEqual(GI.p95([1, 1, 1, 50]), 50);
  assert.strictEqual(GI.p95([3, NaN, 'x', 2]), 3, 'só os números');

  /* ═══ contar ═══ */
  const kits = { skus: { 'PROD-A': { kit: false }, 'COMP-X': { kit: false }, KIT1: { kit: true, comps: [{ sku: 'COMP-X', qtd: 2 }, { sku: 'PROD-A', qtd: 1 }] }, PAI: { pai: true } } };
  const conf = {
    c1: { conferido_em: '2026-12-16T13:00:00Z', itens: [{ sku: 'prod-a ', qtd: 3 }] },
    c2: { conferido_em: '2026-12-10T12:00:00Z', itens: [{ sku: 'KIT1', qtd: 2 }, { sku: 'PROD-A', qtd: 1 }] },   /* o mesmo produto por dois caminhos: 1 visita */
    c3: { conferido_em: '2026-11-17T03:30:00Z', itens: [{ sku: 'COMP-X' }] },   /* (00:30 de 17/11 em São Paulo: o 1º dia da janela; sem qtd = 1) */
    c4: { conferido_em: '2026-11-17T02:00:00Z', itens: [{ sku: 'PROD-A', qtd: 9 }] },   /* (23:00 de 16/11: fora) */
    c5: { conferido_em: '2026-12-01T12:00:00Z', itens: [{ sku: 'KNL', qtd: 1 }, { sku: 'PROD-A', qtd: 1 }] },   /* o kit não lido: fora da conta, dito */
    c6: { conferido_em: '2026-12-02T12:00:00Z', itens: [{ sku: 'PAI', qtd: 1 }] },   /* nenhum produto sabido: não é visita */
    c7: { conferido_em: '2026-12-03T12:00:00Z' }, c8: { conferido_em: 'ontem', itens: [{ sku: 'PROD-A', qtd: 1 }] }, c9: null,
    c10: { conferido_em: '2026-12-17T10:00:00Z', itens: [{ sku: 'PROD-A', qtd: 1 }] },   /* (amanhã: fora) */
    c11: { conferido_em: '2026-12-04T12:00:00Z', itens: [null, { sku: '' }, { sku: 'KNL', qtd: 2 }] },
    c12: { conferido_em: '2026-12-05T12:00:00Z', itens: [] },
    /* Codex #1363: a venda FULL do ML finalizada no checkout não saiu do nosso galpão — marcada (full_ml) ou encerrada como Full */
    c13: { conferido_em: '2026-12-06T12:00:00Z', full_ml: true, itens: [{ sku: 'PROD-A', qtd: 50 }] },
    c14: { conferido_em: '2026-12-07T12:00:00Z', sync_resolvido: 'full-ml-despachado', itens: [{ sku: 'PROD-A', qtd: 40 }] },
    c15: { conferido_em: '2026-12-08T12:00:00Z', full_ml: false, sync_resolvido: 'outro', itens: [{ sku: 'COMP-X', qtd: 1 }] },
  };
  const c = GI.contar(conf, kits, { agora: AG });
  assert.deepStrictEqual([c.de, c.ate, c.dias, c.dias_de_dado, c.pedidos, c.full], ['2026-11-17', '2026-12-16', 30, 30, 5, 2], 'a janela de 30 dias de São Paulo; os pedidos com algum produto sabido; o Full fora');
  assert.deepStrictEqual(c.produtos, { 'PROD-A': { visitas: 3, pecas: 7, pecas_visita: [3, 3, 1] }, 'COMP-X': { visitas: 3, pecas: 6, pecas_visita: [4, 1, 1] } }, 'as 90 peças do Full não entram');
  assert.deepStrictEqual(c.juntos, { 'COMP-X': { 'PROD-A': 1 } }, 'o par do kit desmontado; o kit não lido não forma par');
  assert.deepStrictEqual(c.nao_sabidos, { pedidos: 3, itens: 3, por_motivo: { nao_lido: 2, pai: 1 }, exemplos: [{ sku: 'KNL', motivo: 'nao_lido' }, { sku: 'PAI', motivo: 'pai' }] }, 'o que não se sabe: dito, sem repetir o exemplo');
  { const c2 = GI.contar(conf, kits, { agora: AG, dias: 7 });
    assert.deepStrictEqual([c2.de, c2.pedidos, c2.dias_de_dado, Object.keys(c2.produtos), c2.full], ['2026-12-10', 2, 7, ['PROD-A', 'COMP-X'], 0], 'outra janela (o Full de antes dela nem conta)'); }
  { const c3 = GI.contar({ x: { conferido_em: '2026-12-15T12:00:00Z', itens: [{ sku: 'PROD-A', qtd: 1 }] } }, kits, { agora: AG });
    assert.strictEqual(c3.dias_de_dado, 2, 'do 1º dia com conferido até hoje'); }
  assert.deepStrictEqual(GI.contar(null, kits, { agora: AG }), { de: '2026-11-17', ate: '2026-12-16', dias: 30, dias_de_dado: 0, pedidos: 0, full: 0, produtos: {}, juntos: {}, nao_sabidos: { pedidos: 0, itens: 0, por_motivo: {}, exemplos: [] } });
  { const muitos = {};
    for (let k = 0; k < 30; k++) muitos['p' + k] = { conferido_em: '2026-12-15T12:00:00Z', itens: [{ sku: 'NAO' + k, qtd: 1 }] };
    assert.strictEqual(GI.contar(muitos, kits, { agora: AG }).nao_sabidos.exemplos.length, 20, 'os exemplos têm teto'); }
  /* 6d3 — OS QUE SAEM JUNTOS: cada par uma vez por pedido, na ordem do código */
  { const kj = { skus: { A: { kit: false }, B: { kit: false }, C: { kit: false }, KAB: { kit: true, comps: [{ sku: 'B', qtd: 1 }, { sku: 'A', qtd: 1 }] } } };
    const cj = {
      o1: { conferido_em: '2026-12-10T12:00:00Z', itens: [{ sku: 'C', qtd: 1 }, { sku: 'A', qtd: 1 }, { sku: 'B', qtd: 1 }] },   /* 3 produtos: 3 pares */
      o2: { conferido_em: '2026-12-11T12:00:00Z', itens: [{ sku: 'B', qtd: 1 }, { sku: 'A', qtd: 2 }] },   /* o mesmo par em outra ordem: soma no mesmo lugar */
      o3: { conferido_em: '2026-12-12T12:00:00Z', itens: [{ sku: 'KAB', qtd: 1 }, { sku: 'A', qtd: 1 }] },   /* o kit desmontado + o mesmo produto: o par uma vez */
      o4: { conferido_em: '2026-12-13T12:00:00Z', itens: [{ sku: 'C', qtd: 5 }] },   /* sozinho: par nenhum */
      o5: { conferido_em: '2026-12-14T12:00:00Z', full_ml: true, itens: [{ sku: 'A', qtd: 1 }, { sku: 'B', qtd: 1 }] },   /* o Full: fora */
      o6: { conferido_em: '2026-12-14T12:00:00Z', itens: [{ sku: 'KNL', qtd: 1 }, { sku: 'C', qtd: 1 }, { sku: 'B', qtd: 1 }] },   /* o não sabido fora; o par sabido conta */
      o7: { conferido_em: '2026-11-01T12:00:00Z', itens: [{ sku: 'A', qtd: 1 }, { sku: 'C', qtd: 1 }] },   /* (fora da janela) */
    };
    assert.deepStrictEqual(GI.contar(cj, kj, { agora: AG }).juntos, { A: { B: 3, C: 1 }, B: { C: 2 } }); }

  /* ═══ classificar ═══ */
  { const prod = (v, pecas, pv) => ({ visitas: v, pecas, pecas_visita: pv });
    const cont = { de: '2026-11-17', ate: '2026-12-16', dias: 30, dias_de_dado: 30, pedidos: 100, nao_sabidos: { pedidos: 0, itens: 0, por_motivo: {}, exemplos: [] },
      produtos: { P6: prod(1, 1, [1]), P1: prod(70, 140, [1, 2, 3]), P3: prod(8, 8, [1]), P2: prod(15, 30, [2]), P5: prod(2, 2, [1]), P4: prod(4, 4, [1]) } };
    let r;
    const vol2 = (sku) => { if (sku === 'P3') throw new Error('x'); return ({ P1: { cm3: 1000, fonte: 'caixa' }, P4: { cm3: 0, fonte: 'peca' }, P5: { cm3: 250.4, fonte: 'peca' } })[sku] || null; };
    r = GI.classificar(cont, { volumeDe: vol2 });
    assert.deepStrictEqual(Object.keys(r.produtos).map((s) => [s, r.produtos[s].classe]), [['P1', 'A'], ['P2', 'A'], ['P3', 'B'], ['P4', 'B'], ['P5', 'C'], ['P6', 'C']],
      'A: os primeiros 80% das visitas (o que atravessa a linha ainda é A), B até 95%, C o resto');
    assert.deepStrictEqual([r.classes, r.visitas, r.com_classe, r.dias_de_dado, r.pedidos, r.full], [{ A: 2, B: 2, C: 2 }, 100, true, 30, 100, 0]);
    assert.deepStrictEqual(r.produtos.P1, { visitas: 70, visitas_dia: 2.333, pecas: 140, pecas_dia: 4.667, pecas_visita_p95: 3, classe: 'A', fluxo_cm3_dia: 4667, volume_peca_cm3: 1000, volume_fonte: 'caixa', afins: [] });
    assert.strictEqual(r.pares, 0, 'sem os pares contados: nenhum par');
    assert.deepStrictEqual([r.produtos.P2.fluxo_cm3_dia, r.produtos.P2.volume_peca_cm3, r.produtos.P2.volume_fonte], [null, null, null], 'sem o volume: sem fluxo (nunca zero)');
    assert.deepStrictEqual([r.produtos.P3.fluxo_cm3_dia, r.produtos.P4.fluxo_cm3_dia, r.produtos.P5.fluxo_cm3_dia, r.produtos.P5.volume_peca_cm3], [null, null, 17, 250], 'o que estoura ou é zero: sem fluxo');
    /* POUCO DADO: menos de 14 dias, ninguém tem classe */
    const r2 = GI.classificar(Object.assign({}, cont, { dias_de_dado: 13 }));
    assert.deepStrictEqual([r2.com_classe, r2.classes, Object.values(r2.produtos).every((p) => p.classe === null), r2.produtos.P1.visitas_dia], [false, { A: 0, B: 0, C: 0 }, true, 5.385]);
    assert.strictEqual(GI.classificar(Object.assign({}, cont, { dias_de_dado: 14 })).com_classe, true);
    const r3 = GI.classificar(Object.assign({}, cont, { dias_de_dado: 0, produtos: { X: prod(1, 1, [1]) } }));
    assert.deepStrictEqual([r3.produtos.X.visitas_dia, r3.produtos.X.pecas_dia, r3.produtos.X.classe], [null, null, null]);
    /* empate: pela ordem do SKU (a mesma toda noite) */
    const r4 = GI.classificar(Object.assign({}, cont, { produtos: { B: prod(5, 5, [1]), A: prod(5, 5, [1]) } }));
    assert.deepStrictEqual(Object.keys(r4.produtos), ['A', 'B']);
    assert.deepStrictEqual([GI.CORTE_A, GI.CORTE_B, GI.MIN_DIAS, GI.DIAS, GI.MIN_JUNTOS, GI.MAX_AFINS], [0.8, 0.95, 14, 30, 10, 10]); }

  /* ═══ 6d3 — a afinidade: os pedidos com os dois ÷ os pedidos com um ou o outro; só com 10 pedidos juntos (D15) ═══ */
  { const prod = (v) => ({ visitas: v, pecas: v, pecas_visita: [1] });
    const base = { de: '2026-11-17', ate: '2026-12-16', dias: 30, dias_de_dado: 30, pedidos: 300, nao_sabidos: { pedidos: 0, itens: 0, por_motivo: {}, exemplos: [] } };
    const r = GI.classificar(Object.assign({}, base, {
      produtos: { A: prod(20), B: prod(15), C: prod(12), D: prod(30), E: prod(40), F: prod(110) },
      juntos: { A: { B: 12, C: 9, D: 10, X: 50 }, B: { D: 10 }, C: { D: 11 }, D: { E: 10, F: 20 }, Z: 'x' } }));
    const af = (s) => r.produtos[s].afins.map((x) => [x.sku, x.afinidade, x.juntos]);
    assert.deepStrictEqual(af('A'), [['B', 0.522, 12], ['D', 0.25, 10]], 'A-B: 12 ÷ (20 + 15 − 12); o par com 9 pedidos juntos não conta; o do produto fora da conta também não');
    assert.deepStrictEqual(af('B'), [['A', 0.522, 12], ['D', 0.286, 10]], 'o par vale pros dois lados');
    assert.deepStrictEqual(af('C'), [['D', 0.355, 11]]);
    assert.deepStrictEqual(af('D'), [['C', 0.355, 11], ['B', 0.286, 10], ['A', 0.25, 10], ['F', 0.167, 20], ['E', 0.167, 10]], 'do mais forte ao mais fraco; empatado, o de mais pedidos juntos');
    assert.deepStrictEqual([af('E'), af('F')], [[['D', 0.167, 10]], [['D', 0.167, 20]]]);
    assert.strictEqual(r.pares, 6);
    /* o teto: os MAX_AFINS mais fortes */
    const ps = { H: prod(100) }, jh = { H: {} };
    for (let k = 1; k <= 12; k++) { const s = 'P' + String(k).padStart(2, '0'); ps[s] = prod(10 + k); jh.H[s] = 10; }
    const rh = GI.classificar(Object.assign({}, base, { produtos: ps, juntos: jh }));
    assert.deepStrictEqual(rh.produtos.H.afins.map((x) => x.sku), ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10'], 'os 10 mais fortes (o de menos visitas sozinho é o mais preso ao H)');
    assert.deepStrictEqual([rh.pares, rh.produtos.P12.afins.length], [12, 1], 'o par cortado do H continua no outro produto'); }

  /* ═══ a rodada da empresa, nos arquivos de verdade ═══ */
  const dir = path.join(tmp, 'girassol');
  fs.mkdirSync(dir, { recursive: true });
  const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const G = require('../lib/galpao-enderecos');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  assert.ok(est.definir({ endereco: 'A-02-01-01', sku: 'PROD-A', qtd: 6, master: true, por_caixa: 3, medida: { l: 30, a: 20, p: 10 }, quem: 'lucas', agora: AG }).ok);   /* 6000 cm³ ÷ 3 = 2000 por peça */
  /* (Codex #1363: o código na tabela em minúsculas — a chave do giro é em maiúsculas) */
  assert.ok(GCAT.importar(dir, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['77', 'comp-x', '10', '5', '4', 'Centímetro']], { quando: AG - 1000 }).ok);
  fs.writeFileSync(path.join(dir, GK.ARQUIVO), JSON.stringify(kits));
  fs.writeFileSync(path.join(dir, 'conferidos.json'), JSON.stringify(conf));
  const GG = GI.criar({ CACHE_DIR: dir, agora: () => AG });
  let r = await GG.rodar();
  assert.deepStrictEqual(r, { ok: true, de: '2026-11-17', ate: '2026-12-16', dias_de_dado: 30, com_classe: true, pedidos: 5, full: 2, visitas: 6, produtos: 2, classes: { A: 2, B: 0, C: 0 }, pares: 0,
    nao_sabidos: { pedidos: 3, itens: 3, por_motivo: { nao_lido: 2, pai: 1 } }, fim: new Date(AG).toISOString() });
  const g = GI.lerArquivo(dir).dados;
  assert.deepStrictEqual([g.versao, g.fonte, g.em, g.de, g.dias_de_dado], [1, 'conferidos', new Date(AG).toISOString(), '2026-11-17', 30]);
  assert.deepStrictEqual(g.produtos['PROD-A'], { visitas: 3, visitas_dia: 0.1, pecas: 7, pecas_dia: 0.233, pecas_visita_p95: 3, classe: 'A', fluxo_cm3_dia: 467, volume_peca_cm3: 2000, volume_fonte: 'caixa', afins: [] },
    'o volume pela caixa master contada (30×20×10 ÷ 3)');
  assert.deepStrictEqual([g.produtos['COMP-X'].volume_peca_cm3, g.produtos['COMP-X'].volume_fonte, g.produtos['COMP-X'].fluxo_cm3_dia], [200, 'peca', 40], 'o volume pela peça da tabela do Bling (10×5×4), achada sem olhar maiúsculas');
  assert.deepStrictEqual(g.nao_sabidos.exemplos, [{ sku: 'KNL', motivo: 'nao_lido' }, { sku: 'PAI', motivo: 'pai' }]);
  assert.deepStrictEqual(GG.estado(), { ok: true, ultima: r });
  assert.deepStrictEqual(GG.ler(), { ok: true, dados: g });
  assert.strictEqual(GI.texto(r), '5 pedido(s) conferido(s) de 2026-11-17 a 2026-12-16 (30 dia(s) de dado; 2 do Full fora): 2 produto(s), 6 visita(s) — A 2, B 0, C 0 · 0 par(es) que saem juntos (10+ pedidos) · 3 item(ns) de 3 pedido(s) sem dar pra desmontar (fora da conta)');
  assert.strictEqual(GI.texto(Object.assign({}, r, { full: 0, com_classe: false, nao_sabidos: { itens: 0, pedidos: 0 } })), '5 pedido(s) conferido(s) de 2026-11-17 a 2026-12-16 (30 dia(s) de dado): 2 produto(s), 6 visita(s) — sem classe ainda (menos de 14 dias de dado) · 0 par(es) que saem juntos (10+ pedidos)');
  assert.ok(!GI.texto(Object.assign({}, r, { pares: undefined })).includes('par(es)'), 'a rodada de antes (sem os pares): nada dito');
  /* o arquivo dos conferidos em outro lugar (CONFERIDOS_FILE) */
  { const outro = path.join(tmp, 'conf-outro.json');
    fs.writeFileSync(outro, JSON.stringify({ z: { conferido_em: '2026-12-16T12:00:00Z', itens: [{ sku: 'PROD-A', qtd: 1 }] } }));
    assert.strictEqual((await GI.criar({ CACHE_DIR: dir, CONFERIDOS_FILE: outro, agora: () => AG }).rodar()).pedidos, 1);
    /* 6d3: o kit vendido 10 vezes — os produtos dele saem juntos, gravados no giro */
    const dez = { z: { conferido_em: '2026-12-16T12:00:00Z', itens: [{ sku: 'PROD-A', qtd: 1 }] } };
    for (let k = 1; k <= 10; k++) dez['k' + k] = { conferido_em: '2026-12-' + String(k).padStart(2, '0') + 'T12:00:00Z', itens: [{ sku: 'KIT1', qtd: 1 }] };
    fs.writeFileSync(outro, JSON.stringify(dez));
    const ro = await GI.criar({ CACHE_DIR: dir, CONFERIDOS_FILE: outro, agora: () => AG }).rodar();
    assert.deepStrictEqual([ro.pedidos, ro.pares], [11, 1]);
    const go = GI.lerArquivo(dir).dados.produtos;
    assert.deepStrictEqual([go['PROD-A'].afins, go['COMP-X'].afins], [[{ sku: 'COMP-X', afinidade: 0.909, juntos: 10 }], [{ sku: 'PROD-A', afinidade: 0.909, juntos: 10 }]], '10 ÷ (11 + 10 − 10)');
    assert.ok(GI.texto(ro).includes(' · 1 par(es) que saem juntos (10+ pedidos)')); }
  /* O QUE NÃO LÊ: dito, e o giro de antes fica */
  { const antes = fs.readFileSync(path.join(dir, GI.ARQUIVO), 'utf8');
    const d2 = path.join(tmp, 'sem-conf'); fs.mkdirSync(d2, { recursive: true });
    assert.deepStrictEqual((({ ok, erro }) => [ok, erro])(await GI.criar({ CACHE_DIR: d2, agora: () => AG }).rodar()), [false, 'ainda não há pedido conferido nesta empresa']);
    fs.writeFileSync(path.join(d2, 'conferidos.json'), '{ quebrado');
    assert.strictEqual((await GI.criar({ CACHE_DIR: d2, agora: () => AG }).rodar()).erro, 'não consegui ler os pedidos conferidos');
    for (const ruim of ['[]', 'null', '7']) { fs.writeFileSync(path.join(d2, 'conferidos.json'), ruim); assert.strictEqual((await GI.criar({ CACHE_DIR: d2, agora: () => AG }).rodar()).erro, 'os pedidos conferidos estão num formato desconhecido', ruim); }
    fs.writeFileSync(path.join(d2, 'conferidos.json'), JSON.stringify(conf));
    fs.writeFileSync(path.join(d2, GK.ARQUIVO), '{ quebrado');
    assert.strictEqual((await GI.criar({ CACHE_DIR: d2, agora: () => AG }).rodar()).erro, 'o arquivo da composição dos kits está ilegível');
    assert.ok(!fs.existsSync(path.join(d2, GI.ARQUIVO)), 'nada gravado');
    fs.rmSync(path.join(d2, GK.ARQUIVO));
    const rr = await GI.criar({ CACHE_DIR: d2, agora: () => AG }).rodar();
    assert.deepStrictEqual([rr.ok, rr.pedidos, rr.nao_sabidos.itens], [true, 0, 9], 'sem a composição lida ainda: nada se sabe (tudo dito), nada inventado');
    /* o disco que não grava: { ok: false } (a madrugada não cai) */
    const EA = require('../lib/escrita-atomica'), orig = EA.gravarAtomico;
    delete require.cache[require.resolve('../lib/galpao-giro')];
    EA.gravarAtomico = () => { throw new Error('disco cheio'); };
    let rd;
    try { rd = await require('../lib/galpao-giro').criar({ CACHE_DIR: dir, agora: () => AG }).rodar(); }
    finally { EA.gravarAtomico = orig; delete require.cache[require.resolve('../lib/galpao-giro')]; }
    assert.deepStrictEqual([rd.ok, rd.erro, fs.readFileSync(path.join(dir, GI.ARQUIVO), 'utf8')], [false, 'disco cheio', antes]);
    /* o arquivo do giro */
    fs.writeFileSync(path.join(d2, GI.ARQUIVO), '{ quebrado');
    assert.strictEqual(GI.lerArquivo(d2).erro, 'o arquivo do giro está ilegível');
    fs.writeFileSync(path.join(d2, GI.ARQUIVO), JSON.stringify({ produtos: [] }));
    assert.strictEqual(GI.lerArquivo(d2).erro, 'o arquivo do giro está num formato desconhecido');
    fs.rmSync(path.join(d2, GI.ARQUIVO)); fs.mkdirSync(path.join(d2, GI.ARQUIVO));
    assert.ok(/^não deu pra ler o giro/.test(GI.lerArquivo(d2).erro));
    assert.deepStrictEqual(GI.lerArquivo(path.join(tmp, 'nada')), { ok: true, dados: null }); }
  assert.throws(() => GI.criar({}), /falta CACHE_DIR/);
  assert.throws(() => GI.criar(null), /falta CACHE_DIR/);
  assert.strictEqual(GI.texto(null), '✗ sem resposta');
  assert.strictEqual(GI.texto({ ok: false, erro: 'x' }), '✗ x');
  assert.strictEqual(GI.texto({ ok: false }), '✗ sem resposta');

  /* ═══ a etapa da madrugada ═══ */
  { const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna');
    assert.ok(NE.PECAS_NOTURNA.includes('giroGalpao'), 'a peça é obrigatória na madrugada');
    { const semPeca = pecasFalsas(); delete semPeca.giroGalpao; assert.throws(() => NE.criar({ empresa: 'girassol', pecas: semPeca }), /falta giroGalpao/); }
    let resultado = r;
    const chamou = [];
    const peca = { rodar: async () => { chamou.push('rodar'); return resultado; }, estado: () => ({ ok: true }) };
    const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
    const _l = console.log, _e = console.error; console.log = () => {}; console.error = () => {};
    const bloq = (m) => { const M = require(m); const o = { request: M.request, get: M.get }; M.request = () => { throw new Error('rede bloqueada'); }; M.get = M.request; return () => Object.assign(M, o); };
    const solta = [bloq('http'), bloq('https')];
    const n = NE.criar({ empresa: 'girassol', pecas: pecasFalsas({ giroGalpao: peca }) });
    const nA = NE.criar({ empresa: 'amb', pecas: pecasFalsas({ giroGalpao: peca }) });
    let n1, n2, n3, nAmb;
    try {
      n1 = await n.rotinaNoturna('teste');
      resultado = { ok: false, erro: 'ainda não há pedido conferido nesta empresa' };
      n2 = await n.rotinaNoturna('teste');
      resultado = null;
      n3 = await n.rotinaNoturna('teste');
      chamou.length = 0; resultado = r;
      nAmb = await nA.rotinaNoturna('teste');
    } finally { solta.forEach((f) => f()); console.log = _l; console.error = _e; global.setTimeout = _st; }
    const eta = (no) => no.etapas.find((x) => x.nome === 'o giro de cada produto');
    assert.deepStrictEqual(n1.etapas.map((x) => x.nome).slice(-7), ['o que já coube no galpão', 'a composição dos kits vendidos', 'o giro de cada produto', 'as 🔁 trocas de lugar da semana', 'o 📈 resultado do galpão (ontem)', 'pesos dos produtos do galpão', 'fotos do catálogo'], 'depois da composição dos kits (que ele usa)');
    assert.deepStrictEqual([eta(n1).estado, eta(n1).detalhe], ['ok', GI.texto(r)]);
    assert.deepStrictEqual([eta(n2).estado, eta(n2).detalhe], ['erro', '✗ ainda não há pedido conferido nesta empresa']);
    assert.deepStrictEqual([eta(n3).estado, eta(n3).detalhe], ['erro', '✗ sem resposta']);
    assert.deepStrictEqual([eta(nAmb).estado, eta(nAmb).detalhe, chamou], ['ok', 'o WMS está desligado pra esta empresa (a ficha) — sem giro', []]);
    assert.deepStrictEqual(n.contexto.giroGalpao.estado(), { ok: true }); }
  /* as três empresas montam a peça com o CACHE_DIR, os conferidos e (18/12, 6d4 — a temporada) a empresa delas */
  for (const [f, e] of [['girassol-backup-offline/gbo-app.js', 'girassol'], ['good-checkout-offline/index.js', 'good'], ['amb-checkout-offline/index.js', 'amb']]) {
    assert.ok(fs.readFileSync(path.join(raiz, f), 'utf8').includes("giroGalpao: require('../lib/galpao-giro').criar({ CACHE_DIR, CONFERIDOS_FILE, empresa: '" + e + "' }),"), f + ': a peça do giro não está montada (com a empresa)');
  }
  for (const f of ['girassol-backup-offline/base.js', 'good-checkout-offline/base.js', 'amb-checkout-offline/base.js']) {
    assert.ok(fs.readFileSync(path.join(raiz, f), 'utf8').includes("const CONFERIDOS_FILE = path.join(CACHE_DIR, 'conferidos.json');"), f + ': os conferidos da empresa');
  }

  _fim = true;
  console.log('ok — 🔄 o giro de cada produto único: as visitas e as peças dos pedidos conferidos (a janela de 30 dias de São Paulo, o kit desmontado, o mesmo produto por dois caminhos numa visita, o que não se sabe dito), o p95 da visita, a classe ABC por visitas (pouco dado: sem classe), o fluxo pelo volume da caixa master ou da peça (sem volume: sem fluxo), os que saem juntos (a afinidade, só com 10 pedidos juntos), o que não lê, a etapa da madrugada e as três empresas');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
