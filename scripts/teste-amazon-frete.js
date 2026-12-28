'use strict';
/* O FRETE DA AMAZON NO HISTÓRICO (27/12/2026 — lib/checkout/amazon-frete), com o código de produção e um banco de mentira.
   A: a conta de cada venda · B: as vendas gravadas (sem frete, com o do comprador, sem medida) · C: o Bling, as falhas e rodar de novo · D: o motor nas três · E: depois do deploy e a madrugada */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'); process.env.GIRABKP_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gir-')); process.env.TIKTOK_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-'));
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '{}' }) };
const A = require('../lib/checkout/amazon-frete');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'amzf-')); dirs.push(d); return d; }, lerJson = (f, pad) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return pad; } };
const M = (l, a, p, peso, u) => ({ dim: { largura: l, altura: a, profundidade: p, unidadeMedida: u === undefined ? 1 : u }, peso }), LEVE = M(10, 10, 10, 0.3), GRANDE = M(30, 30, 30, 1);   /* 0,32 kg · 27.000 cm³ = 4,5 kg cúbicos → 4,52 */
const MED = { 'LUM-1': LEVE, 'CX-1': GRANDE, 'TOR-1': M(100, 100, 100, 5), 'SO-PESO': { dim: {}, peso: 1 }, 'SO-CAIXA': M(10, 10, 10, 0), POL: M(10, 10, 10, 1, 2) };
const N = '701-1111111-2222222';

/* ═══ A ═══ */
{ const P = (itens, numero, dia) => A.previsto({ dia: dia || '2026-05-10', numero: numero || N, itens: itens.map(([sku, qtd, valor]) => ({ sku, qtd, valor })), medidaDe: (s) => MED[s] || null }), v = (...a) => { const r = P(...a); return r.ok ? r.valor : r.motivo; };
  assert.deepStrictEqual([v([['X', 1, 29.9]]), v([['X', 1, 34.9]]), v([['X', 1, 78.99]]), v([['X', 3, 104.7]]), v([['X', 2, 100]])], [4.5, 6.5, 6.75, 19.5, 13.5], 'abaixo de R$ 79: valor fixo por unidade, sem peso; o preço é o da unidade');
  assert.deepStrictEqual([v([['X-FBA', 1, 34.9]]), v([['X', 1, 34.9]], N + '_PxYz1'), v([['x-fba', 1, 60]])], [5.85, 5.85, 6.05], 'FBA: pelo SKU ou pelo final do número do pedido');
  assert.deepStrictEqual([v([['LUM-1', 1, 100]]), v([['LUM-1', 1, 79]]), v([['CX-1', 1, 100]]), v([['LUM-1', 1, 250]]), v([['LUM-1', 2, 200]])], [15, 12.85, 19.9, 20.95, 30], 'de R$ 79 pra cima: o maior entre o peso e a caixa');
  assert.deepStrictEqual([v([['LUM-1-FBA', 1, 100]]), v([['LUM-1', 1, 100]], N + '_N1')], [13.45, 13.45], 'o SKU do FBA usa a medida do mesmo produto');
  assert.deepStrictEqual([P([['NADA', 1, 100], ['OUTRO-FBA', 1, 90], ['LUM-1', 1, 100]]), v([['SO-PESO', 1, 100]]), v([['SO-CAIXA', 1, 100]]), v([['POL', 1, 100]])], [{ ok: false, motivo: 'sem_medida', sem_medida: ['NADA', 'OUTRO-FBA'] }, 'sem_medida', 'sem_medida', 'sem_medida'], 'faltou a medida: não se adivinha');
  assert.deepStrictEqual([v([['TOR-1', 1, 100]]), v([['LUM-1', 1, 100]], N, '2025-07-31'), v([['LUM-1', 1, 100]], N, '2025-08-01'), v([]), v([['X', 0, 10]]), v([['X', 1, 0]]), v([['X', 1, null]])], ['acima_do_limite', 'sem_regra_nesse_dia', 15, 'sem_itens', 'sem_o_preco', 'sem_o_preco', 'sem_o_preco']);
  assert.deepStrictEqual(P([['LUM-1', 1, 100], ['X', 2, 60]]), { ok: true, valor: 28, partes: [15, 13], medidos: ['LUM-1'] }, 'cada item com o frete dele'); MED['LUM-1-FBA'] = { dim: LEVE.dim, peso: 0 }; assert.deepStrictEqual([v([['LUM-1-FBA', 1, 100]]), P([['LUM-1-FBA', 1, 100]]).medidos], [13.45, ['LUM-1']], 'o cadastro do -FBA sem peso: vale o do produto (Codex #2185)'); delete MED['LUM-1-FBA']; assert.strictEqual(A.previsto({ dia: '2026-05-10', itens: [{ sku: 'A', qtd: 1, valor: 100 }] }).motivo, 'sem_medida'); }

let id = 0; const linha = (n, o) => Object.assign({ id: ++id, empresa: 'good', canal: 'amazon', numero_pedido: '7' + n, numero_loja: '701-' + String(n).padStart(7, '0') + '-2222222', data_venda: '2026-05-10', sku: 'X', quantidade: 1, valor_produto: 50, valor_nota: 50, custo: 10, comissao: 6, frete_vendedor: null, imposto: 7, margem: null, comissao_fonte: 'real', frete_fonte: 'ausente' }, o);
function banco(linhas) {
  const b = { linhas, idas: [], quebra: null };
  b.supaReq = async (emp, met, q, corpo) => { b.idas.push(met + ' ' + q); const p = new URL('http://h/' + q).searchParams; if (b.quebra) { const e = b.quebra(met, q); if (e) return e; } assert.strictEqual(p.get('empresa'), 'eq.' + emp); assert.strictEqual(p.get('canal'), 'eq.amazon');
    let l = b.linhas.filter((x) => x.empresa === emp && x.canal === 'amazon'); for (const d of p.getAll('data_venda')) l = l.filter((x) => (d.startsWith('gte.') ? x.data_venda >= d.slice(4) : x.data_venda <= d.slice(4))); if (p.get('id')) l = l.filter((x) => 'eq.' + x.id === p.get('id'));
    if (met === 'PATCH') { assert.ok(p.get('id')); l.forEach((x) => Object.assign(x, corpo)); return { ok: true, status: 200, body: JSON.stringify(l) }; }
    const of = Number(p.get('offset')); return { ok: true, status: 200, body: JSON.stringify(l.sort((a, c) => a.id - c.id).slice(of, of + Number(p.get('limit'))).map((x) => Object.assign({}, x))) }; };
  return b;
}
function monta(linhas, o) {
  const x = Object.assign({ dir: pasta(), empresa: 'good', disco: { 'lum-1': Object.assign({ em: '2026-12-20T00:00:00Z' }, LEVE), FALTA: { miss: true } }, extra: {} }, o), b = banco(linhas); fs.writeFileSync(path.join(x.dir, '_magalu_dim_sku_v2.json'), JSON.stringify(x.disco));
  const p = A.criar(Object.assign({ empresa: x.empresa, CACHE_DIR: x.dir, supaReq: b.supaReq, readJson: lerJson, pausa: 0, agora: () => Date.parse('2026-12-27T10:00:00-03:00') }, x.extra));
  return { p, b, dir: x.dir, de: (n) => b.linhas.filter((l) => l.numero_pedido === '7' + n) };
}
const ANO = { de: '2026-01-01', ate: '2026-12-27', gravar: true }, f3 = (l) => [l.frete_vendedor, l.frete_fonte, l.margem], patches = (b) => b.idas.filter((q) => /^PATCH/.test(q)).length;

(async () => {
  /* ═══ B ═══ */
  { const t = monta([linha(1), linha(2, { valor_nota: 71.12, frete_vendedor: 21.12, frete_fonte: 'real', margem: 5.88 }), linha(3, { sku: 'LUM-1', valor_produto: 100, valor_nota: 100 }), linha(4, { sku: 'FALTA', valor_produto: 100, valor_nota: 130, frete_vendedor: 30, frete_fonte: 'real', margem: 47 }),
      linha(5, { sku: 'LUM-1', valor_produto: 100, valor_nota: 100 }), linha(5, { quantidade: 2, valor_produto: 60, custo: null }), linha(6, { frete_vendedor: 4.4, frete_fonte: 'real', margem: 22.6 }), linha(7, { frete_vendedor: 0, frete_fonte: 'real', margem: 27 }),
      linha(8, { numero_loja: '701-1-1_NaB', sku: 'X-FBA' }), linha(9, { comissao: null }), linha(10, { data_venda: '2025-12-31' }), linha(11, { canal: 'ml' }), linha(12, { empresa: 'amb' }),
      linha(13, { valor_produto: 0.1, valor_nota: 0.1, comissao: 0, frete_vendedor: 0, comissao_fonte: 'real', frete_fonte: 'real', margem: -9.9 })]);
    /* sem gravar: só diz */
    const s = await t.p.acertar(Object.assign({}, ANO, { gravar: false })); assert.deepStrictEqual([s.linhas_a_mudar, s.mudadas, patches(t.b), fs.existsSync(path.join(t.dir, '_amazon-frete-antes.jsonl'))], [8, 0, 0, false]);
    const r = await t.p.acertar(ANO);
    assert.deepStrictEqual(f3(t.de(1)[0]), [6.75, 'estimado', 20.25]); assert.deepStrictEqual(f3(t.de(2)[0]), [6.75, 'estimado', 20.25], 'o frete do comprador deixa de ser custo'); assert.deepStrictEqual(f3(t.de(3)[0]), [15, 'estimado', 62]);
    assert.deepStrictEqual(f3(t.de(4)[0]), [null, 'ausente', null], 'era o do comprador e não se sabe o certo: fora da conta, não o número errado'); assert.deepStrictEqual(t.de(5).map(f3), [[15, 'estimado', 62], [13, 'estimado', null]], 'cada item com o dele; sem custo, sem margem');
    assert.deepStrictEqual([f3(t.de(6)[0]), f3(t.de(7)[0]), f3(t.de(13)[0])], [[4.4, 'real', 22.6], [0, 'real', 27], [0, 'real', -9.9]], 'o frete real que não é o do comprador, e a peça em garantia, ficam'); assert.deepStrictEqual([f3(t.de(8)[0]), f3(t.de(9)[0])], [[6.05, 'estimado', 20.95], [6.75, 'estimado', null]]);
    assert.deepStrictEqual([10, 11, 12].map((n) => t.de(n)[0].frete_fonte), ['ausente', 'ausente', 'ausente']);
    assert.deepStrictEqual([r.vendas, r.com_frete, r.era_do_comprador, r.sem_saber, r.falta_medida, r.mudadas, r.voltaram_pra_conta, r.lucro_antes, r.lucro_depois], [7, 6, 2, { sem_medida: 1 }, ['FALTA'], 8, 4, 52.88, 185.45]);
    const antes = fs.readFileSync(path.join(t.dir, '_amazon-frete-antes.jsonl'), 'utf8').trim().split('\n').map(JSON.parse); assert.strictEqual(antes.length, 8); assert.ok(antes.some((x) => x.empresa === 'good' && x.antes.frete_vendedor === 21.12 && x.depois.frete_vendedor === 6.75));
    /* de novo: nada a fazer */
    const n = patches(t.b), r2 = await t.p.acertar(ANO); assert.deepStrictEqual([patches(t.b), r2.linhas_a_mudar, r2.com_frete], [n, 0, 6]); }

  /* ═══ C ═══ */
  { /* a medida que falta vem do cadastro; o SKU -FBA sem medida usa o do produto; o Bling fora do ar ou o teto param a busca e a próxima continua */
    const pediu = [], bling = (resp) => async (s, orc) => { pediu.push(s); assert.ok(orc.max > 0 && orc.ate > Date.now()); const m = resp(s); if (m && typeof m !== 'string') { const f = path.join(dir, '_magalu_dim_sku_v2.json'), j = lerJson(f, {}); j[s] = Object.assign({ em: '2026-12-27T00:00:00Z' }, m); fs.writeFileSync(f, JSON.stringify(j)); } return m; }; const dir = pasta();
    const V = () => [linha(1, { sku: 'A', valor_produto: 100 }), linha(2, { sku: 'B-FBA', valor_produto: 100 }), linha(3, { sku: 'C', valor_produto: 100 }), linha(4, { sku: 'A', valor_produto: 90 })];
    let t = monta(V(), { dir, disco: {}, extra: { medidaSku: bling((s) => (s === 'A' || s === 'B' ? LEVE : null)) } }); let r = await t.p.acertar(Object.assign({}, ANO, { gravar: false })); assert.strictEqual(pediu.length, 0, 'só olhando, não gasta o Bling');
    r = await t.p.acertar(ANO); assert.deepStrictEqual(pediu, ['A', 'B-FBA', 'B', 'C']); assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor, t.de(3)[0].frete_vendedor, t.de(4)[0].frete_vendedor], [15, 13.45, null, 12.85]); assert.deepStrictEqual([r.falta_medida, r.parou], [['C'], undefined]);
    /* o -FBA que o Bling tem sem peso: busca o do produto. A medida que venceu é buscada de novo, depois das que faltam, e o frete acompanha (Codex #2185) */
    { const d2 = pasta(), f = path.join(d2, '_magalu_dim_sku_v2.json'), de = { 'B-FBA': { dim: LEVE.dim, peso: 0 }, B: LEVE, A: GRANDE }; pediu.length = 0; t = monta(V(), { dir: d2, disco: { A: Object.assign({ em: '2026-12-13T12:59:00Z' }, LEVE), C: Object.assign({ em: '2026-12-13T13:01:00Z' }, LEVE) }, extra: { medidaSku: async (s) => { pediu.push(s); const j = lerJson(f, {}); j[s] = Object.assign({ em: '2026-12-27T00:00:00Z' }, de[s]); fs.writeFileSync(f, JSON.stringify(j)); return de[s] || null; } } });
      await t.p.acertar(ANO); assert.deepStrictEqual([pediu, t.de(1)[0].frete_vendedor, t.de(2)[0].frete_vendedor, t.de(3)[0].frete_vendedor], [['B-FBA', 'B', 'A'], 19.9, 13.45, 15]); pediu.length = 0; await t.p.acertar(ANO); assert.deepStrictEqual(pediu, [], 'em dia: não gasta o Bling');
      { const j = lerJson(f, {}); j.A.em = '2026-12-01T00:00:00Z'; fs.writeFileSync(f, JSON.stringify(j)); await t.p.acertar(ANO); assert.deepStrictEqual(pediu, ['A'], 'nada falta e uma venceu: busca só ela');
        /* o produto saiu do Bling: a medida que venceu some do disco, e o frete já calculado fica; a venda que nunca teve o frete segue fora */
        j.C = { miss: true, em: '2026-12-27T00:00:00Z' }; j.A.em = '2026-12-01T00:00:00Z'; fs.writeFileSync(f, JSON.stringify(j)); de.A = null; t.b.linhas.push(linha(9, { sku: 'C', valor_produto: 100 })); const x = await t.p.acertar(ANO);
        assert.deepStrictEqual([t.de(1)[0].frete_vendedor, t.de(3)[0].frete_vendedor, t.de(3)[0].frete_fonte, t.de(9)[0].frete_vendedor, x.sem_saber, x.mudadas], [19.9, 15, 'estimado', null, { sem_medida: 1 }, 0]); } }
    { pediu.length = 0; t = monta(V(), { dir: pasta(), disco: {}, extra: { medidaSku: async (s) => { pediu.push(s); return s === 'A' ? null : '__orcamento__'; } } }); const x = await t.p.rodar(); assert.ok(/^PARCIAL: .*o teto de consultas/.test(x), x); assert.deepStrictEqual(pediu, ['A', 'B-FBA']); assert.ok(!t.p.jaRodou(), 'a próxima continua'); }
    /* um produto que o Bling não responde não segura os outros (e a rodada não vale como feita); cinco seguidos, é o Bling fora: para */
    { const N = (n) => Array.from({ length: n }, (_, k) => linha(k + 1, { sku: 'N' + (k + 1), valor_produto: 100 })), d2 = pasta(), f = path.join(d2, '_magalu_dim_sku_v2.json'), mudo = new Set(['N1', 'N2', 'N3', 'N4', 'N6', 'N7']); let orcs = new Set(); pediu.length = 0;
      t = monta(N(8), { dir: d2, disco: {}, extra: { medidaSku: async (s, orc) => { pediu.push(s); orcs.add(orc); if (mudo.has(s)) return '__transitorio__'; const j = lerJson(f, {}); j[s] = LEVE; fs.writeFileSync(f, JSON.stringify(j)); return LEVE; } } });
      let x = await t.p.rodar(); assert.strictEqual(pediu.length, 8); assert.ok(/ 2 com o frete da tabela .* · 6 produto\(s\) sem resposta do Bling$/.test(x), x); assert.ok(!t.p.jaRodou(), 'a madrugada tenta de novo'); assert.strictEqual(orcs.size, 1); assert.ok([...orcs][0].por_consulta_ms >= 30000, 'o prazo de rotina de fundo, não o da tela');
      pediu.length = 0; t = monta(N(8), { dir: pasta(), disco: {}, extra: { medidaSku: async (s) => { pediu.push(s); return '__transitorio__'; } } }); x = await t.p.rodar(); assert.strictEqual(pediu.length, 5); assert.ok(/^PARCIAL: .*parou: o Bling não respondeu/.test(x), x); }
    /* a 1ª rodada no ar (27/12): de fundo o Bling dá uma consulta a cada 2 s, o produto gasta duas, e o prazo de 4 s da tela desistia no 1º. As peças de produção (a medida, o
       produto pelo SKU e esta), com o relógio 100 vezes mais rápido */
    { const d2 = pasta(), deVerdade = global.setTimeout, pausas = []; global.setTimeout = (fn, ms, ...a) => { pausas.push(ms); return deVerdade(fn, ms / 100, ...a); };
      try { const M = require('../lib/checkout/magalu-frete').criar({ empresa: 'good', CACHE_DIR: d2, readJson: lerJson, writeJson: (a, j) => { fs.writeFileSync(a, JSON.stringify(j)); return true; }, resolverProdutoPorSku: require('../lib/checkout/produto-ativo').resolverProdutoPorSku,
          blingGet: async (q) => { await new Promise((r) => setTimeout(r, 2500)); const cod = /codigo=([^&]+)/.exec(q); return { ok: true, status: 200, data: { data: cod ? [{ id: 'id' + cod[1], codigo: cod[1], situacao: 'A' }] : { dimensoes: LEVE.dim, pesoBruto: LEVE.peso } } }; } });
        t = monta([1, 2, 3, 4].map((n) => linha(n, { sku: 'P' + n, valor_produto: 100 })), { dir: d2, disco: {}, extra: { medidaSku: M.magaluMedidaSku } }); const x = await t.p.rodar();
        assert.ok(/ 4 com o frete da tabela /.test(x) && t.p.jaRodou(), x); assert.deepStrictEqual([1, 2, 3, 4].map((n) => t.de(n)[0].frete_vendedor), [15, 15, 15, 15]);
        pausas.length = 0; assert.strictEqual(await M.magaluMedidaSku('TELA', { bling: 0, max: 5 }), '__transitorio__', 'a tela continua com o prazo dela'); assert.ok(pausas.includes(4000)); assert.strictEqual(await M.magaluMedidaSku('TELA'), '__transitorio__');
      } finally { global.setTimeout = deVerdade; } }
    /* sem guardar o antes, nada muda; banco fora do ar não é "nada a fazer"; linha não gravada é dita */
    t = monta([linha(1)], { extra: { guardarAntes: () => { throw new Error('disco'); } } }); await assert.rejects(t.p.acertar(ANO), /disco/); assert.strictEqual(patches(t.b), 0);
    t = monta([linha(1)]); t.b.quebra = () => ({ ok: false, status: 503, body: '' }); await assert.rejects(t.p.rodar(), /não li o histórico \(503\)/);
    t = monta([linha(1)]); t.b.quebra = (m) => (m === 'PATCH' ? { ok: false, status: 500, body: '' } : null); await assert.rejects(t.p.rodar(), /1 linha\(s\) não gravada/); assert.ok(!t.p.jaRodou()); t.b.quebra = (m) => (m === 'PATCH' ? { ok: true, status: 200, body: '[]' } : null); assert.strictEqual((await t.p.acertar(ANO)).sumiram, 1);
    /* parou no meio do pedido (uma linha gravou, a outra não): a rodada seguinte termina, mesmo quando a que falta é a do item barato, com R$ 0,00 do rateio (Codex #2185) */
    for (const [v2, f2] of [[50, 10], [0.02, 0]]) { const c = { frete_fonte: 'real', margem: 1 }; t = monta([linha(1, Object.assign({ valor_nota: 60, frete_vendedor: 10 }, c)), linha(1, Object.assign({ valor_produto: v2, valor_nota: v2 + f2, frete_vendedor: f2 }, c))]);
      let n = 0; t.b.quebra = (m) => (m === 'PATCH' && ++n === 2 ? { ok: false, status: 500, body: '' } : null); assert.strictEqual((await t.p.acertar(ANO)).falhas, 1); assert.deepStrictEqual(t.de(1).map((l) => l.frete_fonte), ['estimado', 'real']);
      t.b.quebra = null; const x = await t.p.acertar(ANO); assert.deepStrictEqual([x.mudadas, x.era_do_comprador], [1, 1]); assert.deepStrictEqual(t.de(1).map((l) => [l.frete_vendedor, l.frete_fonte]), [[6.75, 'estimado'], [v2 === 50 ? 6.75 : 4.5, 'estimado']]); }
    /* metade "real" que não é o do comprador (a API da Amazon, um dia): não é daqui */
    t = monta([linha(1, { frete_vendedor: 6.75, frete_fonte: 'estimado' }), linha(1, { valor_nota: 60, frete_vendedor: 4.4, frete_fonte: 'real' })]); assert.strictEqual((await t.p.acertar(ANO)).vendas, 0);
    t = monta([linha(1), linha(2, { sku: 'FALTA', valor_produto: 100 })]); const [a, b] = await Promise.all([t.p.rodar(), t.p.rodar()]); assert.strictEqual(b, 'PULADO: já está rodando nesta empresa'); assert.strictEqual(a, '2 venda(s) da Amazon · 1 com o frete da tabela · 1 linha(s) acertada(s) · 1 de volta à conta · lucro R$ 0,00 → R$ 20,25 · 1 sem peso e medida no Bling (FALTA)'); assert.ok(t.p.jaRodou());
    await assert.rejects(t.p.acertar({ de: 'x', ate: '2026-01-01' }), /período inválido/); assert.throws(() => A.criar({ empresa: 'good' }), /falta CACHE_DIR/); }

  /* ═══ D — o motor de produção, nas três ═══ */
  { const LJ = 206017293, X = (n, sku, valor, frete, nl) => ({ id: n, numero: 9000 + n, nl: nl || '701-' + n + '-22', sku, valor, frete }), pedidos = [X(1, 'X', 50, 0), X(2, 'X', 50, 21.12), X(3, 'lum-1', 100, 0), X(4, 'NADA', 100, 30), X(5, 'X-FBA', 50, 0), X(6, 'X', 50, 0, '701-6-22_P1'), X(7, 'X', 30, 0)];
    const blingGet = async (p) => {
      if (/^\/situacoes\/modulos$/.test(p)) return { ok: true, status: 200, data: { data: [{ id: 98310, nome: 'Vendas' }] } }; if (/^\/situacoes\/modulos\/98310$/.test(p)) return { ok: true, status: 200, data: { data: [{ id: 12, nome: 'Cancelado' }, { id: 9, nome: 'Atendido' }] } };
      if (/^\/pedidos\/vendas\?/.test(p)) return { ok: true, status: 200, data: { data: /pagina=1(&|$)/.test(p) ? pedidos.map((x) => ({ id: x.id, numero: x.numero, numeroLoja: x.nl, data: '2026-10-05', situacao: { id: 9 }, loja: { id: LJ } })) : [] } };
      const m = /^\/pedidos\/vendas\/(\d+)$/.exec(p); if (!m) return { ok: true, status: 200, data: { data: [] } }; const x = pedidos.find((y) => String(y.id) === m[1]);
      return { ok: true, status: 200, data: { data: { id: x.id, numero: x.numero, numeroPedidoLoja: x.nl, numeroLoja: x.nl, data: '2026-10-05', situacao: { id: 9 }, loja: { id: LJ }, itens: [{ codigo: x.sku, quantidade: 1, valor: x.valor, descricao: 'p' }].concat(x.id === 7 ? [{ codigo: 'NADA', quantidade: 1, valor: 60, descricao: 'q' }] : []), total: x.valor + x.frete + (x.id === 7 ? 60 : 0), taxas: { taxaComissao: 6, custoFrete: x.frete }, contato: { endereco: { uf: 'SP' } }, transporte: {} } } }; };
    const MOTOR = require('../lib/checkout/backfill-rodar'), log = console.log;
    for (const [empresa, comum] of [['girassol', 'girassol-backup-offline'], ['good', 'good-checkout-offline'], ['amb', 'amb-checkout-offline']]) {
      const dir = pasta(), gravadas = []; fs.writeFileSync(path.join(dir, '_custos.json'), JSON.stringify({ X: { custo: 10 }, 'lum-1': { custo: 10 }, NADA: { custo: 10 }, 'X-FBA': { custo: 10 } })); fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-10': 10 } })); fs.writeFileSync(path.join(dir, '_magalu_dim_sku_v2.json'), JSON.stringify({ 'LUM-1': LEVE }));
      const ctx = { estadoBackfill: { rodando: false, erros: 0 }, blingGet, readJson: lerJson, CACHE_DIR: dir, supaCount: async () => 3, DEFAULT_ALIQ_BK: { '2026-10': 10 }, aliqReserva: 10, custoVigenteEm: () => null, supaReq: async (e, met, q, body) => { if (met === 'POST' && Array.isArray(body)) gravadas.push(...body); return { ok: true, status: 200, body: '[]' }; },
        mapasBilling: async () => ({ com: {}, fre: {} }), garantirTokenML: async () => null, escrowEmLote: async () => ({}), escrowDoPedido: async () => null, LOJA_MKT: { [LJ]: 'amazon' }, magaluFreteSkuLer: () => ({}), creditosFlex: async () => ({}), magaluLinhas: async () => ({ linhas: [], pedidos: 0, na_magalu: 0, parcial: false, erro: null }), cacaMagaluRodando: () => false, canarioRodando: () => false, reparoAtivo: () => false, ehFlex: require('../' + comum + '/comum').ehFlex, garantirSitCancel: async () => ({ ids: [12] }) };
      console.log = () => {}; let r; try { r = await MOTOR.backfillVendas('2026-10-05', '2026-10-05', empresa, ctx); } finally { console.log = log; } assert.ok(r && r.ok !== false && r.desfecho !== 'abortado', empresa + ': ' + JSON.stringify(r && { d: r.desfecho, m: r.msg }));
      const g = (n) => { const l = gravadas.find((x) => x.numero_pedido === String(9000 + n)); return [l.canal, l.frete_vendedor, l.frete_fonte, l.margem]; };
      assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map(g), [['amazon', 6.75, 'estimado', 22.25], ['amazon', 6.75, 'estimado', 20.14], ['amazon', 15, 'estimado', 59], ['amazon', null, 'ausente', null], ['amazon', 6.05, 'estimado', 22.95], ['amazon', 6.05, 'estimado', 22.95]], empresa); assert.deepStrictEqual(gravadas.filter((x) => x.numero_pedido === '9007').map((x) => [x.sku, x.frete_vendedor]), [['X', 6.5], ['NADA', 6.75]], 'cada item com o frete dele, não pelo valor (Codex #2185)'); } }

  /* ═══ E ═══ */
  { A._limpar(); const F = require('../lib/checkout/contexto-fundo'), fundo = [], log = console.log, t1 = monta([linha(1)], { extra: { medidaSku: async () => null } }), t2 = monta([linha(2, { empresa: 'girassol', sku: 'Z', valor_produto: 100 })], { empresa: 'girassol', disco: {}, extra: { medidaSku: async () => { fundo.push(F.emCurso().map((x) => x.servico).join()); return null; } } }), t3 = monta([linha(3, { empresa: 'amb' })], { empresa: 'amb' }); t3.b.quebra = () => ({ ok: false, status: 500 });
    console.log = () => {}; let r1, r2; try { for (const t of [t3, t1, t2]) A.registrar(t.p); r1 = await A.depoisDoDeploy(); r2 = await A.depoisDoDeploy(); } finally { console.log = log; } assert.ok(/^erro: /.test(r1.amb) && /1 com o frete da tabela/.test(r1.good) && /sem peso e medida no Bling \(Z\)/.test(r1.girassol), JSON.stringify(r1)); assert.deepStrictEqual([Object.keys(r2), fundo], [['amb'], ['girassol.amazon']], 'como rotina de fundo; só a que não fechou volta'); A._limpar();
    const NT = fs.readFileSync(path.join(raiz, 'lib/checkout/noturna-empresa.js'), 'utf8'); assert.ok(NT.indexOf("etapa('frete da Amazon'") > NT.indexOf("etapa('backfill dos últimos 3 dias'")); assert.ok(typeof require('../lib/checkout/magalu-frete').criar({ CACHE_DIR: dirs[0], readJson: lerJson, writeJson: () => true, blingGet: async () => null, resolverProdutoPorSku: async () => null }).magaluMedidaSku === 'function'); }
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  console.log('✓ o frete da Amazon no histórico: a tabela (DBA e FBA, por preço, peso e medida), o frete do comprador não é custo, o que não se sabe fica fora, e o motor igual nas três');
  process.exit(0);
})().catch((e) => { console.error((e && e.stack) || e); process.exit(1); });
