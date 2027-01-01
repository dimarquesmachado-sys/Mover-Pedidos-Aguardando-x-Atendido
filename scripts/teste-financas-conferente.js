'use strict';
/* O QUE FALTA NO MÊS, PELAS VENDAS (30/12/2026 — lib/financas-conferente e lib/checkout/rotas-financas-conferente), com o código de produção. O dono: "analisar mes a mes e passar a
   falar se algo falta ou nao". A: a conta · B: a rota, com o arquivo e as notas no disco e as vendas falsas · C: a tela compila. Tudo inventado. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const C = require('../lib/financas-conferente'), R = require('../lib/checkout/rotas-financas-conferente'), DC = require('../lib/dre-config');

(async () => {
  /* ═══ A ═══ */
  const doc = (origem, tipo, de, mais) => Object.assign({ id: 'F1', origem, tipo, de, ate: de, tirado: null }, mais);
  const ver = (o) => C.conferir(Object.assign({ ano: '2026', hoje: '2026-12-30', regimeDe: () => 'simples' }, o));
  const so = (r, mes) => r.meses.find((m) => m.mes === mes).itens.map((i) => i.id + ':' + i.situacao);
  let r = ver({ vendas: { '2026-10': { ml: 5, shopee: 0, tiktok: 2, outro: 9 }, '2026-11': { ml: 3, magalu: 1 } }, fretes: { '2026-10': 0, '2026-11': 4 },
    docs: [doc('tiktok', 'nfs', '2026-10'), doc('mercado-livre', 'nf', '2026-11'), doc('magalu', 'relatorio', '2026-11')] });
  assert.strictEqual(ver({ vendas: { '2026-11': { ml: 3 } }, fretes: { '2026-11': 1 }, docs: [doc('mercado-livre', 'fatura', '2026-11')] }).faltam, 1, 'a fatura não é a nota (Codex #2543)');
  assert.deepStrictEqual([so(r, '2026-10'), so(r, '2026-11'), r.faltam, r.meses.length], [['ml-tarifas:falta', 'ml-cte:falta', 'tiktok-tarifas:tem'], ['ml-tarifas:tem', 'ml-cte:ver', 'magalu-notas:falta'], 3, 11], 'só o canal que vendeu, e só o tipo que serve');
  assert.deepStrictEqual(r.nao_sei, ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'], 'mês sem as vendas lidas não é mês sem falta');
  assert.deepStrictEqual(r.meses[9].itens[0], { id: 'ml-tarifas', nome: 'Mercado Livre: nota das tarifas', canal: 'ml', pedidos: 5, situacao: 'falta', quantos: 0, onde: C.DOCUMENTOS[0].onde, peso: 'comprovante' });
  /* o arquivo tirado, o de outra empresa e o de outro mês não contam; o que cobre vários meses conta em todos */
  const v = { '2026-10': { ml: 1 }, '2026-11': { ml: 1 } }, f = { '2026-10': 1, '2026-11': 1 };
  assert.deepStrictEqual([[doc('mercado-livre', 'nfs', '2026-10', { tirado: { em: 'x' } })], [doc('mercado-livre', 'nfs', '2026-10', { outra: { id: 'x' } })], [doc('mercado-livre', 'nfs', '2026-09')], [doc('mercado-livre', 'nfs', '2026-10', { ate: '2026-11' })], [doc('mercado-livre', 'nfs', null)]]
    .map((docs) => ver({ vendas: v, fretes: f, docs }).faltam), [2, 2, 2, 0, 2]);
  /* as notas do mês que não se leram: o CT-e sai "não sei" e o mês é dito (Codex #2543), sem contar como falta; o CT-e lido não diz de quem é: "ver", nunca "tem" */
  r = ver({ vendas: v, fretes: { '2026-10': null, '2026-11': 0 }, docs: [doc('mercado-livre', 'nfs', '2026-10', { ate: '2026-11' })] });
  assert.deepStrictEqual([so(r, '2026-10'), so(r, '2026-11'), r.sem_conferir, r.faltam, r.meses[9].itens[1].quantos], [['ml-tarifas:tem', 'ml-cte:nao_sei'], ['ml-tarifas:tem', 'ml-cte:falta'], ['2026-10'], 1, null]);
  assert.deepStrictEqual([ver({ vendas: v, docs: [] }).sem_conferir, ver({ vendas: v, fretes: f, docs: [] }).sem_conferir, so(ver({ vendas: v, fretes: f, docs: [] }), '2026-10')], [['2026-10', '2026-11'], [], ['ml-tarifas:falta', 'ml-cte:ver']]);
  /* o mês de agora não entra; o que acabou há pouco sai "cedo" e não conta */
  r = ver({ hoje: '2026-12-10', vendas: { '2026-11': { ml: 1 }, '2026-12': { ml: 1 } }, fretes: {}, docs: [] });
  assert.deepStrictEqual([r.meses.length, r.meses[10].cedo, so(r, '2026-11'), r.faltam], [11, true, ['ml-tarifas:falta', 'ml-cte:nao_sei'], 0]);
  assert.deepStrictEqual([ver({ hoje: '2026-12-11', vendas: { '2026-11': { ml: 1 } }, docs: [] }).faltam, ver({ hoje: '2026-01-20', vendas: {}, docs: [] }).meses.length, ver({ ano: '2025', hoje: '2026-01-05', vendas: { '2025-12': { ml: 1 } }, docs: [] }).meses[11].cedo], [1, 0, true]);
  /* o peso é o do regime daquele mês */
  r = C.conferir({ ano: '2027', hoje: '2027-04-20', vendas: { '2027-02': { ml: 1 }, '2027-03': { ml: 1 } }, docs: [], regimeDe: (m) => (m >= '2027-03' ? 'presumido' : null) });
  assert.deepStrictEqual([r.meses[1].itens[0].peso, r.meses[2].itens[0].peso], [null, 'credito']);
  assert.throws(() => C.conferir({ ano: '26', hoje: '2026-12-30' }));
  /* todo documento cobrado diz de onde se sabe que ele existe e onde pegar */
  for (const d of C.DOCUMENTOS) assert.ok(d.fonte && d.onde && d.nome && (d.guarda === 'fretes' || (d.guarda.origem && d.guarda.tipos.length)), d.id);

  /* ═══ B ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'falta-'));
  fs.mkdirSync(path.join(dir, 'financas')); fs.writeFileSync(path.join(dir, 'financas', 'indice.json'), JSON.stringify({ v: 1, seq: 1, docs: [Object.assign(doc('shopee', 'nfs', '2026-11'), { rev: 1, nome: 'n.pdf', ext: 'pdf', bytes: 1, sha: 'a', geral: false, obs: '', em: '2026-12-01T00:00:00Z', por: 'x', avisos: [] })] }));
  fs.mkdirSync(path.join(dir, 'dre-notas')); fs.writeFileSync(path.join(dir, 'dre-notas', '2026-11.txt'), ['K1', 'autorizada', JSON.stringify({ chave: 'K1', tipo: 'cte', papel: 'frete', situacao: 'autorizada', valor: 1, imposto: {} })].join('\t') + '\n');
  fs.writeFileSync(DC.arquivo(dir), JSON.stringify(Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }] })));
  const idas = []; let resposta = (mes) => ({ status: 200, corpo: { ok: true, canais: mes === '2026-11' ? { ml: { pedidos: 7 }, shopee: { pedidos: 2 } } : {} } });
  const chamar = async (m, c) => { idas.push(c); return resposta(c.slice(c.indexOf('de=') + 3, c.indexOf('de=') + 10)); };
  const rotas = R.criar({ prefixo: '/x', CACHE_DIR: dir, agora: () => Date.parse('2026-12-30T12:00:00Z'), chamar, json: (res, st, j) => { res.st = st; res.j = j; } });
  const pedir = async (q, metodo) => { const res = {}, u = new URL('http://x/x/financas-falta' + (q || '')); const foi = await rotas({}, res, u, metodo || 'GET'); return Object.assign(res, { foi }); };
  r = await pedir('?ano=2026');
  assert.deepStrictEqual([r.st, r.j.ok, r.j.faltam, so(r.j, '2026-11'), so(r.j, '2026-10'), r.j.nao_sei, idas.length, idas[10]], [200, true, 1, ['ml-tarifas:falta', 'ml-cte:ver', 'shopee-taxas:tem'], [], [], 11, '/x/historico-longo?de=2026-11-01&ate=2026-11-30&so_leitura=1&devolvidas=dentro'], JSON.stringify(r.j));
  assert.ok(!JSON.stringify(r.j).includes('faturamento'), 'nenhum valor em dinheiro');
  /* a resposta cortada, a que falhou e a sem canal não são "não vendeu" */
  for (const ruim of [{ status: 200, corpo: { ok: true, truncado: true, canais: { ml: { pedidos: 1 } } } }, { status: 502, corpo: { ok: false } }, { status: 200, corpo: { ok: true } }, { status: 200, corpo: { ok: true, canais: { ml: {} } } }, { status: 0, corpo: null }]) {
    resposta = () => ruim; r = await pedir('?ano=2026'); assert.deepStrictEqual([r.j.nao_sei.length, r.j.faltam], [11, 0], JSON.stringify(ruim));
  }
  resposta = () => { throw new Error('caiu'); }; r = await pedir('?ano=2026'); assert.strictEqual(r.j.nao_sei.length, 11);
  assert.deepStrictEqual([(await pedir('?ano=2027')).st, (await pedir('?ano=x')).st, (await pedir('', 'POST')).foi, (await rotas({}, {}, new URL('http://x/x/outra'), 'GET'))], [400, 400, false, false]);
  /* as notas do mês que não se leem: o CT-e daquele mês fica sem conferir */
  resposta = (mes) => ({ status: 200, corpo: { ok: true, canais: mes === '2026-11' ? { ml: { pedidos: 7 } } : {} } }); fs.writeFileSync(path.join(dir, 'dre-notas', '2026-11.txt'), 'K1\tautorizada\t{estragado\n');
  r = await pedir('?ano=2026'); assert.deepStrictEqual([so(r.j, '2026-11'), r.j.sem_conferir, r.j.faltam], [['ml-tarifas:falta', 'ml-cte:nao_sei'], ['2026-11'], 1]);
  /* o arquivo do Financeiro que não lê: erro, e não "falta tudo" */
  fs.writeFileSync(path.join(dir, 'financas', 'indice.json'), '{'); r = await pedir('?ano=2026'); assert.deepStrictEqual([r.st >= 500, r.j.ok], [true, false]);
  fs.rmSync(dir, { recursive: true, force: true });

  /* ═══ C ═══ */
  const tela = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'financas.html'), 'utf8');
  /* a tela de verdade, com o mês que acabou agora e sem nota: não diz que tem (Codex #2543) */
  { const fn = tela.match(/function pintarFalta\(\)\{[\s\S]*?\n\}\n/)[0], el = { hidden: true, innerHTML: '' };
    const pinta = (FT) => { new Function('FT', '$', 'esc', 'mesBR', fn + 'pintarFalta();')(FT, () => el, (s) => String(s), (m) => m); return el.innerHTML; };
    const item = { id: 'tiktok-tarifas', nome: 'TikTok', pedidos: 1, situacao: 'falta', quantos: 0, onde: 'x', peso: null };
    const cedo = pinta({ ano: '2026', faltam: 0, nao_sei: [], sem_conferir: [], meses: [{ mes: '2026-12', cedo: true, itens: [item] }] }), bom = pinta({ ano: '2026', faltam: 0, nao_sei: [], sem_conferir: [], meses: [{ mes: '2026-12', cedo: false, itens: [Object.assign({}, item, { situacao: 'tem' })] }] });
    assert.deepStrictEqual([/tem nota guardada/.test(cedo), /2026-12 ainda no prazo/.test(cedo), /tem nota guardada/.test(bom)], [false, true, true]); }
  assert.ok(tela.includes('FT.sem_conferir') && tela.includes("i.situacao === 'ver'"));
  assert.ok(tela.includes('id="falta"') && tela.includes("api('/financas-falta?ano='") && /oQueFalta\(v\)/.test(tela));
  console.log('teste-financas-conferente: tudo certo');
})().catch((e) => { console.error(e); process.exit(1); });
