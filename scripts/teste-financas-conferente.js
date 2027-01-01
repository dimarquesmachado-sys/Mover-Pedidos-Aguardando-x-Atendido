'use strict';
/* O QUE FALTA NO MÊS, PELAS VENDAS (30/12/2026 — lib/financas-conferente e lib/checkout/rotas-financas-conferente), com o código de produção. O dono: "analisar mes a mes e passar a
   falar se algo falta ou nao". A: a conta · B: a rota, com o arquivo e as notas no disco e as vendas falsas · C: a tela compila. Tudo inventado. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const C = require('../lib/financas-conferente'), R = require('../lib/checkout/rotas-financas-conferente'), DC = require('../lib/dre-config'), ML = require('../lib/dre-notas-ml');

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

  /* ═══ A2 (01/01/2027) — o CT-e que o sistema buscou no Mercado Livre é dele: a tela dizia, em 11 meses, "ainda não sabe dizer se são do Mercado Livre" ═══ */
  const cte = (fretes_ml, fretes) => { const x = ver({ vendas: { '2026-11': { ml: 3 } }, fretes: fretes || { '2026-11': 4 }, fretes_ml, docs: [doc('mercado-livre', 'nfs', '2026-11')] }); return [so(x, '2026-11')[1], x.meses[10].itens[1].dias, x.faltam]; };
  assert.deepStrictEqual([cte({ '2026-11': { veio: true, dias: 0, tem: true } }), cte({ '2026-11': { veio: false, dias: 0, tem: false } }), cte({ '2026-11': null }), cte(undefined), cte({ '2026-10': { veio: true, dias: 0, tem: true } })],
    [['ml-cte:tem', undefined, 0], ['ml-cte:ver', undefined, 0], ['ml-cte:ver', undefined, 0], ['ml-cte:ver', undefined, 0], ['ml-cte:ver', undefined, 0]], 'só o mês que veio inteiro do ML vira "tem"');
  /* o dia que veio pela metade manda mais que o "veio"; o mês sem CT-e nenhum segue falta; o que não se leu segue "não sei"; "veio" que não é true não vale */
  assert.deepStrictEqual([cte({ '2026-11': { veio: true, dias: 2, tem: true } }), cte({ '2026-11': { veio: false, dias: 1, tem: false } }), cte({ '2026-11': { veio: true, dias: 0, tem: true } }, { '2026-11': 0 }), cte({ '2026-11': { veio: true, dias: 3, tem: true } }, { '2026-11': 0 }), cte({ '2026-11': { veio: true, dias: 0, tem: true } }, { '2026-11': null }), cte({ '2026-11': { veio: 1, dias: 0, tem: true } }), cte({ '2026-11': { veio: true, dias: 'x', tem: true } })],
    [['ml-cte:ver', 2, 0], ['ml-cte:ver', 1, 0], ['ml-cte:falta', undefined, 1], ['ml-cte:falta', undefined, 1], ['ml-cte:nao_sei', undefined, 0], ['ml-cte:ver', undefined, 0], ['ml-cte:tem', undefined, 0]]);
  /* a conta de lib/dre-notas-ml: o mês veio se os antigos passaram por ele, a rodada do dia passou do fim dele e nenhum dia ficou faltando */
  const g = (m) => Object.assign({ faltam_cte: {}, antigos: '2026-01-01', antigos_v: 2, antigos_falta: null, feito_ate: '2026-12-31', pedido: null, cte_do_ml: { '2026-10': true, '2026-11': true } }, m), q = (e, mes, desde, hoje) => { const x = ML.cteDoMes(e, mes, desde === undefined ? '2026-01-01' : desde, hoje || '2027-01-01'); return (x.veio ? 'veio' : 'nao') + x.dias; };
  /* (Codex #2705) `tem` é a anotação de que o ML entregou CT-e do mês: o download que termina vazio não prova que os CT-e guardados são dele; e os antigos puxados antes da anotação não valem */
  assert.deepStrictEqual([ML.cteDoMes(g(), '2026-11', '2026-01-01', '2027-01-01'), ML.cteDoMes(g(), '2026-09', '2026-01-01', '2027-01-01'), ML.cteDoMes(g({ cte_do_ml: { '2026-11': 1 } }), '2026-11', '2026-01-01', '2027-01-01'), ML.cteDoMes(g({ cte_do_ml: null }), '2026-11', '2026-01-01', '2027-01-01'), ML.cteDoMes(g({ antigos_v: 1 }), '2026-11', '2026-01-01', '2027-01-01'), ML.cteDoMes(g({ antigos_v: undefined }), '2026-11', '2026-01-01', '2027-01-01')],
    [{ veio: true, dias: 0, tem: true }, { veio: true, dias: 0, tem: false }, { veio: true, dias: 0, tem: false }, { veio: true, dias: 0, tem: false }, { veio: false, dias: 0, tem: true }, { veio: false, dias: 0, tem: true }]);
  assert.deepStrictEqual([cte({ '2026-11': { veio: true, dias: 0, tem: false } }), cte({ '2026-11': { veio: true, dias: 0 } }), cte({ '2026-11': { veio: true, dias: 0, tem: 1 } }), cte({ '2026-11': { veio: false, dias: 0, tem: true } })].map((x) => x[0]), ['ml-cte:ver', 'ml-cte:ver', 'ml-cte:ver', 'ml-cte:ver'], 'sem a prova de que o ML entregou, ou sem o mês inteiro pedido, não é "tem"');
  assert.deepStrictEqual([q(g(), '2026-11'), q(g(), '2026-01'), q(g(), '2026-12'), q(g(), '2027-01'), q(g(), '2025-12')], ['veio0', 'veio0', 'veio0', 'nao0', 'nao0'], 'o mês que ainda não acabou de ser pedido e o de antes do começo não vieram');
  assert.deepStrictEqual([q(g({ faltam_cte: { '2026-11-30': 'x', '2026-11-01': 'x', '2026-12-01': 'x', '2026-10-31': 'x' } }), '2026-11'), q(g({ faltam_cte: { '2026-12-01': 'x' } }), '2026-11'), q(g({ faltam_cte: { '2026-02-28': 'x' } }), '2026-02'), q(g({ faltam_cte: { '2026-03-01': 'x' } }), '2026-02')], ['nao2', 'veio0', 'nao1', 'veio0'], 'só os dias do próprio mês');
  assert.deepStrictEqual([q(g({ antigos_falta: '2026-11-15' }), '2026-11'), q(g({ antigos_falta: '2026-11-15' }), '2026-10'), q(g({ antigos_falta: '2026-11-30' }), '2026-11'), q(g({ antigos_falta: '2026-12-01' }), '2026-11'), q(g({ antigos: null }), '2026-11'), q(g({ antigos: '2026-06-01' }), '2026-11'), q(g(), '2026-11', null)], ['nao0', 'veio0', 'nao0', 'veio0', 'nao0', 'nao0', 'nao0'], 'os antigos ainda no meio do mês, ou de outro começo');
  assert.deepStrictEqual([q(g({ feito_ate: '2026-11-29' }), '2026-11'), q(g({ feito_ate: '2026-11-30' }), '2026-11'), q(g({ feito_ate: null }), '2026-11'), q(g({ pedido: { de: '2026-11-30', ate: '2026-12-05' } }), '2026-11'), q(g({ pedido: { de: '2026-10-01', ate: '2026-11-01' } }), '2026-11'), q(g({ pedido: { de: '2026-12-01', ate: '2026-12-05' } }), '2026-11'), q(g({ pedido: { de: '2026-10-01', ate: '2026-10-31' } }), '2026-11')], ['nao0', 'veio0', 'nao0', 'nao0', 'nao0', 'veio0', 'veio0'], 'a rodada do dia ainda não passou, ou um pedido mexe no mês');
  /* o começo dos antigos é o que o ML ainda entregava: pelo dia de hoje, nunca antes disso (17 meses) */
  assert.deepStrictEqual([q(g({ feito_ate: '2027-12-31' }), '2026-01', '2026-01-01', '2027-07-15'), q(g({ feito_ate: '2027-12-31' }), '2026-02', '2026-01-01', '2027-07-15'), q(g({ feito_ate: '2027-12-31' }), '2026-01', '2026-01-01', '2027-06-30')], ['nao0', 'veio0', 'veio0']);
  assert.deepStrictEqual([ML.cteDoMes(null, '2026-11', '2026-01-01', '2027-01-01'), ML.cteDoMes(g(), '2026-13', '2026-01-01', '2027-01-01'), ML.cteDoMes(g(), '2026-11', '2026-01-01', 'x'), ML.cteDoMes(g({ faltam_cte: null }), '2026-11', '2026-01-01', '2027-01-01')], [{ veio: false, dias: 0, tem: false }, { veio: false, dias: 0, tem: false }, { veio: false, dias: 0, tem: false }, { veio: true, dias: 0, tem: true }]);
  /* a peça de verdade, lendo o arquivo dela: sem puxar sozinha, ou sem o CT-e ligado, ninguém pediu o mês inteiro */
  { const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'cteml-')); fs.writeFileSync(path.join(d2, 'dre-notas-ml.json'), JSON.stringify(g({ faltam_cte: { '2026-02-06': 'x' } })));
    const peca = (extra) => { ML._limpar(); return ML.criar(Object.assign({ empresa: 'girassol', dir: d2, raiz: () => d2, sozinho: () => true, desde: '2026-01-01', agora: () => Date.parse('2027-01-01T12:00:00Z'), baixar: async () => ({}), baixarCte: async () => ({}) }, extra)); };
    assert.deepStrictEqual([peca().cteDoMes('2026-11'), peca().cteDoMes('2026-02'), peca({ sozinho: () => false }).cteDoMes('2026-11'), peca({ baixarCte: null }).cteDoMes('2026-11'), peca({ desde: '2026-03-01' }).cteDoMes('2026-11')], [{ veio: true, dias: 0, tem: true }, { veio: false, dias: 1, tem: false }, { veio: false, dias: 0, tem: false }, { veio: false, dias: 0, tem: false }, { veio: false, dias: 0, tem: true }]);
    ML._limpar(); fs.rmSync(d2, { recursive: true, force: true }); }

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
  /* (01/01/2027) a rota pergunta ao buscador do Mercado Livre, mês a mês; a resposta que falha ou não é um objeto é "não sei" */
  { const perguntados = []; let diz = (mes) => (mes === '2026-11' ? { veio: true, dias: 0, tem: true } : { veio: false, dias: 0, tem: false });
    const r2 = R.criar({ prefixo: '/x', CACHE_DIR: dir, agora: () => Date.parse('2026-12-30T12:00:00Z'), chamar, json: (res, st, j) => { res.st = st; res.j = j; }, cteDoMes: (mes) => { perguntados.push(mes); return diz(mes); } });
    const p2 = async () => { const res = {}; await r2({}, res, new URL('http://x/x/financas-falta?ano=2026'), 'GET'); return res.j; };
    let j2 = await p2(); assert.deepStrictEqual([so(j2, '2026-11'), perguntados.length, perguntados[10]], [['ml-tarifas:falta', 'ml-cte:tem', 'shopee-taxas:tem'], 11, '2026-11']);
    diz = () => ({ veio: true, dias: 4, tem: true }); j2 = await p2(); assert.deepStrictEqual([so(j2, '2026-11')[1], j2.meses[10].itens[1].dias], ['ml-cte:ver', 4]);
    for (const ruim of [() => { throw new Error('caiu'); }, () => null, () => 'veio', () => [true]]) { diz = ruim; assert.strictEqual(so(await p2(), '2026-11')[1], 'ml-cte:ver'); }
    assert.strictEqual(so((await (async () => { const res = {}; await R.criar({ prefixo: '/x', CACHE_DIR: dir, agora: () => Date.parse('2026-12-30T12:00:00Z'), chamar, json: (a, st, j) => { a.j = j; }, cteDoMes: 'sim' })({}, res, new URL('http://x/x/financas-falta?ano=2026'), 'GET'); return res; })()).j, '2026-11')[1], 'ml-cte:ver'); }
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
  /* (01/01/2027) o CT-e "ver": com os dias que vieram pela metade, diz quantos e onde puxar de novo; sem eles, a frase de antes; o "tem" não aparece */
  { const fn = tela.match(/function pintarFalta\(\)\{[\s\S]*?\n\}\n/)[0], el = { hidden: true, innerHTML: '' };
    const pinta = (itens) => { new Function('FT', '$', 'esc', 'mesBR', fn + 'pintarFalta();')({ ano: '2026', faltam: 0, nao_sei: [], sem_conferir: [], meses: [{ mes: '2026-02', cedo: false, itens }] }, () => el, (s) => String(s), (m) => m); return el.innerHTML; };
    const c = { id: 'ml-cte', nome: 'CT-e', pedidos: 9, situacao: 'ver', quantos: 30, onde: 'painel', peso: null }, parte = pinta([Object.assign({ dias: 2 }, c)]), um = pinta([Object.assign({ dias: 1 }, c, { quantos: 1 })]), velho = pinta([c]), tem = pinta([Object.assign({}, c, { situacao: 'tem' })]);
    assert.deepStrictEqual([/Em 2 dias deste mês o Mercado Livre mandou só uma parte dos CT-e \(há 30 lidos\)\. Pra buscar de novo: DRE › Notas › ⬇ Puxar do ML/.test(parte), /ainda não sabe dizer/.test(parte), /Em 1 dia deste mês .*\(há 1 lido\)/.test(um), /ainda não sabe dizer se são do Mercado Livre/.test(velho), /CT-e<\/b>/.test(tem)], [true, false, true, true, false]); }
  assert.ok(tela.includes('FT.sem_conferir') && tela.includes("i.situacao === 'ver'"));
  assert.ok(tela.includes('id="falta"') && tela.includes("api('/financas-falta?ano='") && /oQueFalta\(v\)/.test(tela));
  /* ═══ D (01/01/2027) — a ligação de verdade: as rotas do DRE inteiras, com o arquivo do buscador do Mercado Livre no disco ═══ */
  { const d3 = fs.mkdtempSync(path.join(os.tmpdir(), 'falta-dre-')); ML._limpar();
    { const s = DC.salvar(DC.arquivo(d3), { revisao: 0, config: Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }] }) }, 'chefe'); assert.ok(s.ok, s.erro); }   /* (com mês no Presumido, a empresa puxa sozinha) */
    fs.writeFileSync(path.join(d3, 'dre-notas-ml.json'), JSON.stringify(g({ faltam_cte: { '2026-10-07': 'x' } })));
    fs.mkdirSync(path.join(d3, 'dre-notas')); for (const m of ['2026-10', '2026-11']) fs.writeFileSync(path.join(d3, 'dre-notas', m + '.txt'), ['K1', 'autorizada', JSON.stringify({ chave: 'K1', tipo: 'cte', papel: 'frete', situacao: 'autorizada', valor: 1, imposto: {} })].join('\t') + '\n');
    const monta = (extra) => require('../lib/checkout/rotas-dre').criar(Object.assign({ prefixo: '/g', json: (res, st, c) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(c)); }, readBody: async () => null, validarSessao: (c) => c, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }, souAdmin: (x) => x === 'chefe', CACHE_DIR: d3, ligado: true, empresa: 'girassol', atendeML: () => true, cnpjDaEmpresa: () => '11222333000181', agora: () => Date.parse('2027-01-20T12:00:00Z'),
      chamar: async (m, c) => ({ status: 200, corpo: { ok: true, canais: /de=2026-1[01]-/.test(c) ? { ml: { pedidos: 3 } } : {} } }) }, extra));
    const vai = async (rota) => { const res = { writeHead: (st) => { res.st = st; }, end: () => {}, setHeader: () => {} }; await rota({ headers: { cookie: 'chefe', host: 'x' } }, res, new URL('http://x/g/financas-falta?ano=2026'), 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.corpo)); return res.corpo; };
    const com = await vai(monta()); assert.deepStrictEqual([so(com, '2026-11')[1], so(com, '2026-10')[1], com.meses[9].itens[1].dias], ['ml-cte:tem', 'ml-cte:ver', 1], 'o CT-e do mês que veio do ML é "tem"; o do mês com dia pela metade diz quantos');
    ML._limpar(); assert.strictEqual(so(await vai(monta({ atendeML: () => false })), '2026-11')[1], 'ml-cte:ver', 'empresa sem Mercado Livre: como antes');
    ML._limpar(); fs.rmSync(d3, { recursive: true, force: true }); }
  console.log('teste-financas-conferente: tudo certo');
})().catch((e) => { console.error(e); process.exit(1); });
