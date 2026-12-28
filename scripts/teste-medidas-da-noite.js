'use strict';
/* 27/12/2026 — O PESO E A MEDIDA DOS PRODUTOS DO MAGALU, DE MADRUGADA (lib/checkout/medidas-da-noite). Na GOOD, 61 das 127 vendas de maio do Magalu estavam fora do lucro: a de
   R$ 79 pra cima precisa do peso e da medida, e só a tela buscava, 8 produtos por vez.
   A: quais produtos (e o que não precisa) · B: as peças de produção, com o ritmo de fundo do Bling · C: sem resposta, teto, falhas · D: a madrugada e depois do deploy */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'), N = require('../lib/checkout/medidas-da-noite'), F = require('../lib/checkout/contexto-fundo');
const lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'med-')); dirs.push(d); return d; };
const L = (sku, o) => Object.assign({ sku, quantidade: 1, valor_produto: 100, frete_vendedor: null, frete_fonte: 'ausente' }, o);
const MED = { dim: { largura: 20, altura: 20, profundidade: 20, unidadeMedida: 1 }, peso: 1 };
function monta(linhas, extra) {
  const dir = (extra && extra.dir) || pasta(), idas = [], pediu = [], orcs = new Set();
  const p = N.criar(Object.assign({ empresa: 'good', CACHE_DIR: dir, readJson: lerJson, agora: () => Date.parse('2026-12-27T10:00:00-03:00'),
    supaReq: async (emp, met, q) => { idas.push(q); const u = new URL('http://h/' + q).searchParams; assert.deepStrictEqual([met, emp, u.get('empresa'), u.get('canal'), u.get('data_venda')], ['GET', (extra && extra.empresa) || 'good', 'eq.' + emp, 'eq.magalu', 'gte.2025-11-22']);
      const de = Number(u.get('offset')); return { ok: true, status: 200, body: JSON.stringify(linhas.slice(de, de + Number(u.get('limit')))) }; },
    medidaSku: async (s, orc) => { pediu.push(s); orcs.add(orc); return MED; } }, extra));
  return { p, idas, pediu, orcs, dir };
}
(async () => {
  /* ═══ A — quais ═══ */
  { const t = monta([L('B'), L('a'), L('A'), L('A', { quantidade: 2, valor_produto: 158 }), L('BARATO', { valor_produto: 78.99 }), L('DOIS', { quantidade: 2, valor_produto: 150 }), L('REAL', { frete_vendedor: 0, frete_fonte: 'real' }), L('COM', { frete_vendedor: 12, frete_fonte: 'estimado' }),
      L(''), L(null), L('ZERO', { quantidade: 0 }), L('SEMQTD', { quantidade: null }), L('VELHO'), L('NO79', { valor_produto: '79.00' })], { resolver: (s) => (s === 'VELHO' ? 'NOVO' : s) });
    const x = await t.p.rodar(); assert.deepStrictEqual(t.pediu, ['a', 'B', 'NO79', 'NOVO'], 'de R$ 79 a unidade pra cima, sem frete gravado, uma vez cada (sem ligar pra maiúscula), do mais vendido pro menos, com o SKU de hoje');
    assert.strictEqual(x, '4 produto(s) do Magalu de R$ 79 pra cima · 4 com peso e medida · 0 buscado(s) no Bling agora'); assert.ok(t.p.jaRodou()); assert.strictEqual(t.orcs.size, 1); assert.ok([...t.orcs][0].por_consulta_ms >= 30000 && [...t.orcs][0].max >= 100); }
  /* página a página */
  { const t = monta(Array.from({ length: 1001 }, (_, i) => L(i < 1000 ? 'X' : 'ULTIMO'))); await t.p.rodar(); assert.deepStrictEqual([t.idas.length, t.pediu], [2, ['X', 'ULTIMO']]); }

  /* ═══ B — as peças de produção (a medida e o produto pelo SKU), de fundo: o Bling a cada 2,5 s, com o relógio 100 vezes mais rápido; a 2ª rodada sai do disco ═══ */
  { const dir = pasta(), deVerdade = global.setTimeout; let bling = 0; global.setTimeout = (fn, ms, ...a) => deVerdade(fn, ms / 100, ...a);
    try { const M = require('../lib/checkout/magalu-frete').criar({ empresa: 'good', CACHE_DIR: dir, readJson: lerJson, writeJson: (a, j) => { fs.writeFileSync(a, JSON.stringify(j)); return true; }, resolverProdutoPorSku: require('../lib/checkout/produto-ativo').resolverProdutoPorSku,
        blingGet: async (q) => { bling++; await new Promise((r) => setTimeout(r, 2500)); const cod = /codigo=([^&]+)/.exec(q); if (cod) return { ok: true, status: 200, data: { data: /^sumiu$/i.test(cod[1]) ? [] : [{ id: 'id' + cod[1], codigo: cod[1], situacao: 'A' }] } }; return { ok: true, status: 200, data: { data: { dimensoes: MED.dim, pesoBruto: 1 } } }; } });
      const linhas = [L('P1'), L('P2'), L('P3'), L('SUMIU')], t = monta(linhas, { dir, medidaSku: M.magaluMedidaSku }), x = await t.p.rodar();
      assert.strictEqual(x, '4 produto(s) do Magalu de R$ 79 pra cima · 3 com peso e medida · 4 buscado(s) no Bling agora · 1 sem medida no cadastro do Bling (SUMIU)'); assert.ok(t.p.jaRodou(), 'produto sem medida no Bling não prende a rodada');
      const R = require('../lib/checkout/magalu-frete-pacote'), disco = lerJson(path.join(dir, '_magalu_dim_sku_v2.json'), {}); assert.ok(R.previstoPelaRegra({ dia: '2026-12-10', itens: [{ sku: 'P1', qtd: 1, valor: 100 }], bancoDe: () => null, medidaDe: (s) => disco[s], nivelDoDia: () => 'sem' }).ok, 'a tela já calcula');
      const antes = bling; assert.ok(/ 0 buscado\(s\) no Bling agora/.test(await t.p.rodar())); assert.strictEqual(bling, antes, 'em dia: não gasta o Bling');
    } finally { global.setTimeout = deVerdade; } }

  /* ═══ C — sem resposta, teto, falhas ═══ */
  { const oito = Array.from({ length: 8 }, (_, i) => L('M' + (i + 1))), mudo = new Set(['M1', 'M2', 'M3', 'M4', 'M6', 'M7']); let n = 0;
    let t = monta(oito, { medidaSku: async (s) => { n++; return mudo.has(s) ? '__transitorio__' : MED; } }), x = await t.p.rodar(); assert.strictEqual(n, 8, 'um que não responde não segura os outros'); assert.ok(/^PARCIAL: 8 produto.* · 2 com peso e medida .* · 6 sem resposta do Bling$/.test(x), x); assert.ok(!t.p.jaRodou());
    n = 0; t = monta(oito, { medidaSku: async () => { n++; return '__transitorio__'; } }); x = await t.p.rodar(); assert.strictEqual(n, 5); assert.ok(/^PARCIAL: .*parou: o Bling não respondeu/.test(x), x); assert.ok(!t.p.jaRodou());
    n = 0; t = monta(oito, { medidaSku: async () => (++n === 3 ? '__orcamento__' : MED) }); x = await t.p.rodar(); assert.strictEqual(n, 3); assert.ok(/^PARCIAL: .*2 com peso e medida .*parou: o teto de consultas/.test(x), x); assert.ok(!t.p.jaRodou(), 'a próxima continua');
    for (const r of [null, { ok: false, status: 503, body: '' }, { ok: true, status: 200, body: 'x' }, { ok: true, status: 200, body: '{}' }]) { t = monta([], { supaReq: async () => r }); await assert.rejects(t.p.rodar(), /não li o histórico/); assert.ok(!t.p.jaRodou()); await assert.rejects(t.p.rodar(), /não li o histórico/, 'a trava sai com o erro'); }
    t = monta(oito); const [a, b] = await Promise.all([t.p.rodar(), t.p.rodar()]); assert.ok(/^8 produto/.test(a)); assert.strictEqual(b, 'PULADO: já está rodando nesta empresa');
    t = monta([]); assert.strictEqual(await t.p.rodar(), '0 produto(s) do Magalu de R$ 79 pra cima · 0 com peso e medida · 0 buscado(s) no Bling agora'); assert.throws(() => N.criar({ empresa: 'good' }), /falta CACHE_DIR/); }

  /* ═══ D — depois do deploy (uma empresa depois da outra, de fundo; a que falha não segura; só volta a que não fechou) e a madrugada ═══ */
  { N._limpar(); const fundo = [], log = console.log, ver = { medidaSku: async () => { fundo.push(F.emCurso().map((x) => x.servico).join()); return MED; } };
    for (const t of [monta([], { empresa: 'amb', supaReq: async () => null }), monta([L('A')], ver), monta([L('B')], Object.assign({ empresa: 'girassol' }, ver))]) N.registrar(t.p);
    console.log = () => {}; let r1, r2; try { r1 = await N.depoisDoDeploy(); r2 = await N.depoisDoDeploy(); } finally { console.log = log; } N._limpar();
    assert.ok(/^erro: /.test(r1.amb)); assert.deepStrictEqual([fundo, Object.keys(r1), Object.keys(r2)], [['good.medidas', 'girassol.medidas'], ['amb', 'good', 'girassol'], ['amb']]);
    const NT = fs.readFileSync(path.join(raiz, 'lib/checkout/noturna-empresa.js'), 'utf8'), i = NT.indexOf("await etapa('peso e medida dos produtos do Magalu', () => ctx.medidasDaNoite.rodar());"); assert.ok(i > NT.indexOf("await etapa('frete da Amazon'"), 'a etapa da madrugada, depois da Amazon'); }
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  console.log('✓ o peso e a medida dos produtos do Magalu: os que a conta usa, do mais vendido pro menos, no ritmo de fundo do Bling; o que não responde não segura os outros');
})().catch((e) => { console.error(e); process.exit(1); });
