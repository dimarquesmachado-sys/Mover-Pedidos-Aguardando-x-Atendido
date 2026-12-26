'use strict';
/* 25/12/2026 — O HISTÓRICO COM O QUE O MAGALU COBROU (itens 4, 5 e 6 de docs/MAGALU-COBRANCAS.md). O dono: "O ano todo, mesmo te dando acesso, API, e
   o dashboard tudo errado". Duas peças: lib/checkout/magalu-cobrado (quanto o Magalu cobra de um pedido: o cofre, senão a regra medida) e
   lib/checkout/magalu-historico-acerto (corrige no lugar as linhas gravadas e tira o pedido contado duas vezes). O que não pode: mudar o que não
   é do financeiro, mexer em cancelado ou devolvido, apagar linha do Bling, mudar sem guardar o antes, ou mudar de novo o que já está certo. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const COB = require('../lib/checkout/magalu-cobrado'), AC = require('../lib/checkout/magalu-historico-acerto'), { criarCofre } = require('../lib/magalu-financeiro-cofre');
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acerto-')), readJson = (a, d) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return d; } };
const N = (n) => '15500000000000' + String(n).padStart(2, '0');
const cofre = criarCofre({ pasta: dir });
const R = (n, o) => Object.assign({ codigo: N(n), fonte: 'relatorio', dia: '2026-11-10', liquidado: true, cancelado: false, venda: 100, servicos: 14.8, tarifa_fixa: 5, coparticipacao: 40.9, repasse: 1, devolucao: 0 }, o);
cofre.guardarVarios('girassol', [R(1), R(2, { venda: 39.9, servicos: 5.91, coparticipacao: 1.6 }), R(3, { liquidado: false, venda: 67.9, servicos: 10.05 }), R(4, { cancelado: true }), R(5, { devolucao: 100 }), R(6, { servicos: 29.6, tarifa_fixa: 10, venda: 200 }), R(7, { coparticipacao: 0 }), R(8, { venda: 1499.9, servicos: 221.99, tarifa_fixa: 5.5, coparticipacao: 84.9 }), R(9)]);

(async () => {
  /* 1) quanto o Magalu cobra */
  const cob = COB.criar({ empresa: 'girassol', CACHE_DIR: dir, readJson, cofre }), it = (valor, qtd) => ({ dia: '2026-11-10', itens: [{ sku: 'A', qtd: qtd || 1, valor }] });
  assert.deepStrictEqual(cob.doPedido(N(1), it(100)), { situacao: 'liquidado', comissao: 19.8, comissao_fonte: 'real', frete: 40.9, frete_fonte: 'real' });
  assert.deepStrictEqual(cob.doPedido('LU-' + N(7), it(100)), { situacao: 'liquidado', comissao: 19.8, comissao_fonte: 'real', frete: 0, frete_fonte: 'real' }, 'zero cobrado é zero real');
  assert.deepStrictEqual(cob.doPedido(N(3), it(67.9)), { situacao: 'previa', comissao: 15.05, comissao_fonte: 'real', frete: 2.72, frete_fonte: 'estimado' });
  assert.deepStrictEqual(cob.doPedido(N(99), it(60, 2)), { situacao: 'fora_do_cofre', comissao: 18.88, comissao_fonte: 'estimado', frete: 2.4, frete_fonte: 'estimado' }, 'fora do cofre: 14,8% de 60 + 2 × R$ 5, e 4% de frete');
  assert.deepStrictEqual([cob.doPedido(N(4), it(100)).situacao, cob.doPedido(N(5), it(100)).situacao, cob.doPedido(N(5), it(100)).comissao_fonte, cob.doPedido(null, it(100)).situacao], ['cancelado', 'devolucao', 'estimado', 'fora_do_cofre']);
  assert.deepStrictEqual([4, 5].map((n) => { const x = cob.doPedido(N(n), it(40)); return [x.frete, x.frete_fonte]; }), [[1.6, 'estimado'], [1.6, 'estimado']], 'o frete de cancelado e devolvido não é o cobrado de uma venda');
  assert.deepStrictEqual(COB.criar({ empresa: 'good', CACHE_DIR: dir, readJson, cofre }).doPedido(N(99), it(250)), { situacao: 'fora_do_cofre', comissao: null, comissao_fonte: null, frete: null, frete_fonte: null }, 'loja sem venda medida: não se sabe');
  { const quebrado = { ler: () => { throw new Error('não pôde ser lido'); }, registros: () => { throw new Error('x'); } }; const avisos = []; assert.throws(() => COB.criar({ empresa: 'amb', CACHE_DIR: dir, readJson, cofre: quebrado }).doPedido(N(1), it(100)), /não pôde ser lido/);
    const t = COB.criar({ empresa: 'amb', CACHE_DIR: dir, readJson, cofre: quebrado, tolerante: true, aviso: (m) => avisos.push(m) }); assert.deepStrictEqual([t.doPedido(N(1), it(40)).frete, t.doPedido(N(2), it(40)).comissao, avisos], [1.6, null, ['não pôde ser lido']], 'o backfill segue pela regra e avisa uma vez'); }

  /* 2) a divisão não perde centavo */
  assert.deepStrictEqual(AC.repartir(10, [{ valor_produto: 1 }, { valor_produto: 1 }, { valor_produto: 1 }]), [3.33, 3.33, 3.34]); assert.deepStrictEqual(AC.repartir(5, [{ valor_produto: 0 }, { valor_produto: 0 }]), [2.5, 2.5]);

  /* 3) o acerto, num banco de mentira que responde como o PostgREST */
  const L = (id, n, o) => Object.assign({ id, empresa: 'girassol', canal: 'magalu', numero_pedido: 'B' + id, numero_loja: N(n), data_venda: '2026-11-10', sku: 'S' + id, descricao: 'x', quantidade: 1, valor_produto: 100, valor_nota: 120, custo: 30, comissao: 14.8, frete_vendedor: 20, imposto: 10, margem: 25.2, uf: 'SP', comissao_fonte: 'real', frete_fonte: 'real' }, o);
  const semente = () => [L(1, 1), L(2, 2, { valor_produto: 39.9, comissao: 5.91, frete_vendedor: 0, frete_fonte: 'ausente', custo: null, margem: null }), L(3, 3, { valor_produto: 67.9, comissao: 10.05, frete_vendedor: 16.9 }), L(4, 4), L(5, 5),
    L(6, 6, { valor_produto: 150 }), L(7, 6, { valor_produto: 50 }), L(8, 7, { comissao: 19.8, frete_vendedor: 0, margem: 40.2 }),
    L(9, 8, { valor_produto: 1499.9, data_venda: '2026-11-22', custo: 500 }), L(10, 8, { numero_pedido: 'MG-' + N(8), valor_produto: 1424.91, data_venda: '2026-11-23', margem: 599.48 }), L(11, 50), L(12, 9, { data_venda: '2026-12-01' }), L(13, 77, { numero_loja: null }), L(14, 9, { canal: 'ml' })];
  const banco = (o) => { const x = Object.assign({ linhas: semente(), escritas: [], url: [] }, o); x.supaReq = async (emp, met, q, corpo) => { x.url.push(met + ' ' + q); const p = new URLSearchParams(q.split('?')[1]); assert.ok(emp === 'girassol' && p.get('empresa') === 'eq.girassol' && p.get('canal') === 'eq.magalu', 'sempre desta empresa e só do Magalu: ' + q);
      if (met === 'GET') { if (x.lerFalha) return { ok: false, status: 503 }; const dv = p.getAll('data_venda').map((s) => s.slice(4)); const l = x.linhas.filter((r) => r.canal === 'magalu' && r.data_venda >= dv[0] && r.data_venda <= dv[1]).sort((a, b) => a.id - b.id), off = Number(p.get('offset')); return { ok: true, status: 200, body: JSON.stringify(l.slice(off, off + 1000)) }; }
      const id = Number(p.get('id').slice(3)), i = x.linhas.findIndex((r) => r.id === id); assert.ok(id, 'escrita sem id'); x.escritas.push([met, id, corpo]);
      if (x.escreverFalha === id) return { ok: false, status: 500 }; if (met === 'DELETE') { assert.strictEqual(p.get('numero_pedido'), 'like.MG-*', 'só apaga linha da caça'); if (i >= 0) x.linhas.splice(i, 1); return { ok: true, status: 204, body: '' }; }
      if (i < 0 || x.sumiu === id) return { ok: true, status: 200, body: '[]' }; Object.assign(x.linhas[i], corpo); return { ok: true, status: 200, body: JSON.stringify([x.linhas[i]]) }; }; return x; };
  const roda = (b, p, o) => AC.criar(Object.assign({ empresa: 'girassol', supaReq: b.supaReq, CACHE_DIR: dir, readJson, cofre, pausa: 0 }, o)).acertar(Object.assign({ de: '2026-11-01', ate: '2026-11-30' }, p));
  const arq = path.join(dir, '_magalu-acerto-antes.jsonl');
  { const b = banco(), antes = JSON.stringify(b.linhas), r = await roda(b, { gravar: false }); assert.ok(JSON.stringify(b.linhas) === antes && !b.escritas.length && !fs.existsSync(arq), 'ver não grava nada');
    assert.deepStrictEqual([r.gravou, r.pedidos, r.liquidado, r.previa, r.cancelado, r.devolucao, r.fora_do_cofre, r.acertados, r.ja_certos, r.linhas_a_mudar, r.linhas_repetidas, r.repetidos], [false, 9, 5, 1, 1, 1, 1, 5, 1, 6, 1, { linhas: 1, venda: 1424.91, margem: 599.48 }], JSON.stringify(r));
    assert.deepStrictEqual(Object.keys(r.por_mes), ['2026-11']); assert.strictEqual(r.antes.comissao, 75.16); assert.deepStrictEqual(r.depois, r.por_mes['2026-11'].depois); assert.strictEqual(r.depois.comissao, Math.round((19.8 + 10.91 + 15.05 + 39.6 + 227.49) * 100) / 100); }
  { const b = banco(), r = await roda(b, { gravar: true }); const de = (id) => b.linhas.find((x) => x.id === id), so = (id) => { const x = de(id); return [x.comissao, x.comissao_fonte, x.frete_vendedor, x.frete_fonte, x.margem]; };
    assert.deepStrictEqual([r.mudadas, r.apagadas, r.sumiram, r.falhas], [6, 1, 0, 0]);
    assert.deepStrictEqual([so(1), so(2), so(3), so(6), so(7), so(9)], [[19.8, 'real', 40.9, 'real', -0.7], [10.91, 'real', 1.6, 'real', null], [15.05, 'real', 2.72, 'estimado', 10.13], [29.7, 'real', 30.68, 'real', 49.62], [9.9, 'real', 10.22, 'real', -10.12], [227.49, 'real', 84.9, 'real', 677.51]], 'à mão: 100 − 30 − 19,80 − 40,90 − 10 = −0,70');
    const s = semente(); for (const id of [4, 5, 8, 11, 12, 13, 14]) assert.deepStrictEqual(de(id), s.find((x) => x.id === id), id + ': cancelado, devolvido, já certo, fora do cofre, fora do período, sem número e outro canal ficam como estavam');
    for (const id of [1, 9]) { const a = s.find((x) => x.id === id), d = de(id); for (const k of Object.keys(a)) if (!['comissao', 'frete_vendedor', 'margem', 'comissao_fonte', 'frete_fonte'].includes(k)) assert.strictEqual(d[k], a[k], k); }
    assert.ok(!de(10) && de(9), 'sai a cópia da caça, fica a do Bling');
    const g = fs.readFileSync(arq, 'utf8').trim().split('\n').map((x) => JSON.parse(x)); assert.deepStrictEqual([g.length, g.filter((x) => x.acao === 'apagar').map((x) => x.antes.numero_pedido), g[0].antes.comissao, g[0].depois.comissao, g[0].empresa], [7, ['MG-' + N(8)], 14.8, 19.8, 'girassol']);
    b.escritas.length = 0; const r2 = await roda(b, { gravar: true }); assert.deepStrictEqual([r2.linhas_a_mudar, r2.linhas_repetidas, b.escritas.length, fs.readFileSync(arq, 'utf8').trim().split('\n').length], [0, 0, 0, 7], 'rodar de novo não faz nada'); }
  /* o par na borda do período: o do Bling é de 30/11 e a cópia de 01/12 */
  { const b = banco(); b.linhas = [L(1, 8, { data_venda: '2026-11-30', valor_produto: 1499.9 }), L(2, 8, { numero_pedido: 'MG-' + N(8), data_venda: '2026-12-01' })]; const r = await roda(b, { de: '2026-12-01', ate: '2026-12-31', gravar: true }); assert.deepStrictEqual([r.apagadas, r.mudadas, b.linhas.map((x) => x.id)], [1, 0, [1]]); }
  /* pedido que só a caça tem: corrige, não apaga */
  { const b = banco(); b.linhas = [L(1, 8, { data_venda: '2026-11-22', valor_produto: 0.1 }), L(2, 8, { numero_pedido: 'MG-' + N(8), valor_produto: 1424.91, data_venda: '2026-11-23' })]; const r = await roda(b, { gravar: true });
    assert.deepStrictEqual([r.apagadas, b.linhas.length, b.linhas[0].comissao], [0, 2, L(1, 8, { valor_produto: 0.1 }).comissao], 'a nota refeita a R$ 0,10 não apaga a venda da caça, nem recebe a taxa dela (Codex #1886)'); }
  { const b = banco(); b.linhas = [L(1, 1, { numero_pedido: 'MG-' + N(1) })]; const r = await roda(b, { gravar: true }); assert.deepStrictEqual([r.apagadas, r.mudadas, b.linhas.length], [0, 1, 1]); }
  /* (Codex #1877) o pedido gravado com o UUID do Magalu é o mesmo pedido: corrige o do Bling e tira a cópia; sem tradução, fica e aparece */
  { const U = '0f1e2d3c-aaaa-bbbb-cccc-000000000008', tres = () => [L(1, 1, { numero_loja: U, valor_produto: 1499.9, custo: 500, data_venda: '2026-11-22' }), L(2, 8, { numero_pedido: 'MG-' + N(8), data_venda: '2026-11-23' })], ped = [];
    let b = banco(); b.linhas = tres(); let r = await roda(b, { gravar: true }, { codigosDe: async (...a) => { ped.push(a); return { [U]: N(8) }; } }); assert.deepStrictEqual([r.mudadas, r.apagadas, r.sem_o_codigo, b.linhas.length, b.linhas[0].comissao, b.linhas[0].numero_loja, ped], [1, 1, 0, 1, 227.49, U, [['2026-10-29', '2026-12-03']]]);
    b = banco(); b.linhas = tres(); r = await roda(b, { gravar: true }, { codigosDe: async () => { throw new Error('fora do ar'); } }); assert.deepStrictEqual([r.apagadas, r.sem_o_codigo, b.linhas.length], [0, 1, 2]); assert.match(r.aviso, /fora do ar/);
    ped.length = 0; await roda(banco(), {}, { codigosDe: async (...a) => { ped.push(a); return {}; } }); assert.strictEqual(ped.length, 0, 'sem UUID não pergunta nada ao Magalu'); }
  /* (Codex #1877) margem nula com o imposto desconhecido continua nula; a que já existia é refeita */
  { const b = banco(); b.linhas = [L(1, 1, { imposto: 0, margem: null }), L(2, 7, { imposto: null, margem: null }), L(3, 9, { imposto: 0, margem: 35.2 }), L(4, 2, { imposto: 5, margem: null })]; await roda(b, { gravar: true }); assert.deepStrictEqual(b.linhas.map((x) => [x.comissao, x.margem]), [[19.8, null], [19.8, null], [19.8, 9.3], [10.91, 52.49]]); }
  /* as falhas */
  { const b = banco(); await assert.rejects(roda(b, { gravar: true }, { guardarAntes: () => { throw new Error('disco cheio'); } }), /disco cheio/); assert.strictEqual(b.escritas.length, 0, 'sem guardar o antes, não muda nada'); }
  { const b = banco({ lerFalha: true }); await assert.rejects(roda(b, { gravar: true }), /não li o histórico \(503\)/); assert.strictEqual(b.escritas.length, 0); }
  { const b = banco({ escreverFalha: 1, sumiu: 3 }), r = await roda(b, { gravar: true }); assert.deepStrictEqual([r.falhas, r.sumiram, r.mudadas], [1, 1, 4]); }
  for (const p of [{ de: '2026-11-31x' }, { de: null }, { de: '2026-12-01', ate: '2026-11-01' }]) await assert.rejects(roda(banco(), p), /período inválido/);
  { const b = banco(); b.linhas = Array.from({ length: 2300 }, (_, i) => L(i + 1, 1, { numero_loja: String(1550000000100000 + i) })); const r = await roda(b, {}); assert.deepStrictEqual([r.pedidos, b.url.length], [2300, 3], 'pagina até o fim'); }

  /* 4) pela caça: a rota, a trava e a madrugada — nas três empresas */
  { const { criarCacaMagalu } = require('../lib/checkout/magalu-caca'); const _log = console.log; const b = banco(), cache = { x: 1 }, urls = []; let reparo = false;
    const c = criarCacaMagalu({ empresa: 'girassol', supaReq: b.supaReq, blingGet: async () => ({ ok: false }), readJson, CACHE_DIR: dir, reparoAtivo: () => reparo, histCache: () => cache, fetch: async (u) => { urls.push(String(u)); return { status: 200, json: async () => ({ ok: true, pedidos: [{ id: 'uuid-1', code: N(1), status: 'approved', purchased_at: '2020-01-01' }] }) }; }, cofreMagalu: cofre, pausaAcerto: 0 });
    console.log = () => {}; try {
      const v = await c.cacaMagalu('2026-11-01', '2026-11-30', 'girassol', { acertar: 'ver' }); assert.ok(v.acerto.linhas_a_mudar === 6 && v.acerto.rodando === false && v.rodando === false && !b.escritas.length && cache.x === 1);
      const g = c.cacaMagalu('2026-11-01', '2026-11-30', 'girassol', { acertar: 'gravar' }); assert.strictEqual(c.estado().rodando, true, 'a trava da caça (o backfill espera por ela)'); assert.strictEqual((await c.cacaMagalu('2026-11-01', '2026-11-30', 'girassol')).rodando, true); const r = await g; assert.deepStrictEqual([r.acerto.mudadas, cache], [6, {}], 'o dashboard relê');
      b.linhas = [L(1, 1, { numero_loja: 'uuid-1' })]; urls.length = 0; assert.strictEqual((await c.cacaMagalu('2026-11-01', '2026-11-30', 'girassol', { acertar: 'ver' })).acerto.linhas_a_mudar, 1); assert.ok(urls.length === 1 && /pedidos-do-dia\?empresa=girassol&.*desde=2026-10-29&ate=2026-12-04/.test(urls[0]), 'a tradução vem da lista do Magalu');
      reparo = true; assert.match((await c.cacaMagalu('2026-11-01', '2026-11-30', 'girassol', { acertar: 'gravar' })).adiado, /reparo/); reparo = false;
      b.lerFalha = true; const f = await c.cacaMagalu('2026-11-01', '2026-11-30', 'girassol', { acertar: 'gravar' }); assert.ok(/não li/.test(f.acerto.erro) && f.rodando === false && f.acerto.rodando === false); b.lerFalha = false;
      process.env.ADMIN_KEY = 'x'; b.linhas = [L(1, 1, { data_venda: new Date().toISOString().slice(0, 10) })]; const n = await c.cacaMagaluProvisorios(); assert.deepStrictEqual([n.acerto.gravou, n.acerto.mudadas, b.linhas[0].comissao], [true, 1, 19.8], 'de madrugada, sozinho');
      assert.strictEqual((await c.cacaMagaluCron()).acerto.mudadas, 1, 'o último acerto continua à vista');
      /* 26/12: a madrugada alcança o ANO inteiro (e, em janeiro, os 60 dias que caem no ano passado) */
      const DR = Date; try { for (const [hoje, de] of [['2026-12-26', '2026-01-01'], ['2027-01-10', '2026-11-11']]) { global.Date = class extends DR { constructor(...a) { super(...(a.length ? a : [hoje + 'T06:00:00Z'])); } static now() { return DR.parse(hoje + 'T06:00:00Z'); } }; const x = (await c.cacaMagaluProvisorios()).acerto; assert.deepStrictEqual([x.de, x.ate, x.gravou], [de, hoje, true]); } } finally { global.Date = DR; } } finally { console.log = _log; } }
  { const fonte = fs.readFileSync(path.join(__dirname, '../lib/checkout/fabrica-rotas-painel.js'), 'utf8'), i = fonte.indexOf("p === (PREFIXO + '/magalu-caca')"), j = fonte.indexOf('caça da Magalu iniciada em background', i); assert.ok(i > 0 && j > i); const corpo = 'return (async () => {' + fonte.slice(fonte.lastIndexOf('    if (method', i), fonte.indexOf('\n    }\n', j) + 7) + '\nreturn false; })()';
    const chama = async (qs, chave, resposta) => { const out = {}, ped = []; const u = new URL('http://x/p/magalu-caca?' + qs); await new Function('method', 'p', 'PREFIXO', 'ehAdmin', 'supaReq', '_mgc', '_histCache', 'cacaMagalu', 'lerChaveAdmin', 'validarSessao', 'json', 'urlObj', 'EMPRESA', 'req', 'res', 'semPeca', corpo)('GET', '/p/magalu-caca', '/p', () => false, () => {}, { rodando: false }, {}, async (...a) => { ped.push(a); return resposta || { acerto: { linhas_a_mudar: 3 } }; }, () => chave, () => null, (r, s, o) => { out.s = s; out.o = o; }, u, 'girassol', { headers: {} }, {}, () => {}); return Object.assign(out, { ped }); };
    process.env.ADMIN_KEY = 'x'; const P = 'de=2026-01-01&ate=2026-11-30&acertar=';
    let r = await chama(P + 'ver', 'x'); assert.deepStrictEqual([r.s, r.o, r.ped], [200, { ok: true, acerto: { linhas_a_mudar: 3 } }, [['2026-01-01', '2026-11-30', 'girassol', { acertar: 'ver' }]]]); r = await chama(P + 'gravar', 'x'); assert.ok(r.o.ok && /status=1/.test(r.o.msg) && r.ped[0][3].acertar === 'gravar');
    assert.deepStrictEqual([(await chama(P + 'ver', 'errada')).s, (await chama(P + 'sim', 'x')).s, (await chama('de=2026-12-01&ate=2026-11-30&acertar=ver', 'x')).s], [404, 400, 400]); assert.deepStrictEqual((await chama(P + 'ver', 'x', { adiado: 'reparo' })).o, { ok: false, erro: 'reparo' }); assert.deepStrictEqual((await chama(P + 'ver', 'x', { acerto: { erro: 'não li' } })).o, { ok: false, erro: 'não li' }); }
  fs.rmSync(dir, { recursive: true, force: true });
  _fim = true; console.log('ok — o histórico do Magalu com o que ele cobrou: o cofre, senão a regra medida; o acerto corrige só comissão, frete e margem, tira a cópia do pedido contado duas vezes, guarda o antes e não repete');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
