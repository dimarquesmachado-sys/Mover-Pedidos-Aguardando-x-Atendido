'use strict';
/* 26/12/2026 — A FORMA DE ENTREGA DO PEDIDO DO MAGALU, E O FRETE PREVISTO POR ELA (o dono, 25/12: "O que falta no previsto: a MODALIDADE DE ENTREGA").
   O pedido na API do Magalu diz se é Agência, Full ou Vapt; a lista que a venda do dia já lê é guardada por lib/magalu-entrega, e o previsto passa a usá-la.
   Aqui: a peça; a conta, com os valores que o Magalu cobrou (só valores, pedidos inventados); a rota de produção que guarda; e quem calcula o previsto fora
   da leitura do histórico (a venda do dia, o backfill/acerto e a caça). Os três leitores do histórico: scripts/teste-magalu-frete-previsto.js. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { EventEmitter } = require('events');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mag-entrega-')); process.env.MAGALU_DATA_DIR = dir; process.env.ADMIN_KEY = 'chave-do-teste-magalu';
const E = require('../lib/magalu-entrega'), M = require('../lib/magalu-cobrancas'), R = require('../lib/checkout/magalu-frete-pacote');
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const AG = 'Agência Magalu', FULL = 'Magalu Entregas - Fulfillment', ID = '0b9f7c1e-0000-4000-8000-00000000000', arquivo = (e) => path.join(dir, 'entregas', e + '.json');
const envio = (t) => ({ shipping: { provider: { extras: { shipping_type: t } } } }), ped = (code, t, o) => Object.assign({ code, id: ID + code.slice(-1), purchased_at: new Date().toISOString(), deliveries: [].concat(t).map(envio) }, o);
const rj = (a, d) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return d; } }, wj = (a, x) => { fs.writeFileSync(a, JSON.stringify(x)); return true; };

(async () => {
  /* 1) o que o pedido diz */
  assert.deepStrictEqual([AG, FULL, ' VAPT ', ['VAPT', 'VAPT']].map((t) => E.tipoDoPedido(ped('1500000000000001', t))), [AG, FULL, 'VAPT', 'VAPT']);
  assert.deepStrictEqual([['VAPT', AG], '', null, 'Rua das Flores, 12', 'fulana@exemplo.com', 'x'.repeat(60)].map((t) => E.tipoDoPedido(ped('1500000000000001', t))).concat([E.tipoDoPedido(null), E.tipoDoPedido({}), E.tipoDoPedido({ deliveries: [null] })]), Array(9).fill(null), 'entregas diferentes, sem o campo ou texto que não é um rótulo: não se sabe');

  /* 2) guardar e ler */
  assert.strictEqual(E.tipoDe('amb', '1500000000000001'), null, 'sem nada guardado');
  assert.deepStrictEqual(E.anotar('amb', [ped('1500000000000001', 'VAPT'), ped('LU-1500000000000002', FULL), ped('1500000000000003', AG), ped('1500000000000004', ''), { code: 'x' }, null]), { novos: 3 });
  assert.deepStrictEqual(['1500000000000001', 'LU-1500000000000001', ID + '2', (ID + '3').toUpperCase(), '1500000000000004', '', null, 'lixo'].map((n) => E.tipoDe('amb', n)), ['VAPT', 'VAPT', FULL, AG, null, null, null, null], 'pelo número ou pelo id do pedido');
  assert.deepStrictEqual([E.tipoDe('good', '1500000000000001'), E.tipoDe('../amb', '1500000000000001')], [null, null], 'cada empresa tem o seu');
  assert.deepStrictEqual(Object.keys(rj(arquivo('amb')).pedidos['1500000000000001']).sort(), ['dia', 'id', 't'], 'só o número, o id, o dia e a forma de entrega');
  { const antes = fs.statSync(arquivo('amb')).mtimeMs; assert.deepStrictEqual(E.anotar('amb', [ped('1500000000000001', 'VAPT', { purchased_at: rj(arquivo('amb')).pedidos['1500000000000001'].dia + 'T10:00:00Z' })]), { novos: 0 }); assert.strictEqual(fs.statSync(arquivo('amb')).mtimeMs, antes, 'nada novo: não regrava'); }
  assert.strictEqual(E.anotar('amb', [ped('1500000000000003', 'VAPT')]).novos, 1); assert.deepStrictEqual([E.tipoDe('amb', '1500000000000003'), E.tipoDe('amb', '1500000000000001')], ['VAPT', 'VAPT'], 'mudou a entrega: vale a nova, e os outros ficam');
  E.anotar('amb', [ped('1500000000000009', 'VAPT', { purchased_at: '2025-01-10T10:00:00Z' })]); assert.deepStrictEqual([E.tipoDe('amb', '1500000000000009'), E.tipoDe('amb', '1500000000000001')], [null, 'VAPT'], 'o de mais de 400 dias sai');
  /* o disco que falha não vira arquivo vazio; o estragado recomeça */
  for (const f of ['statSync', 'readFileSync']) { const era = fs[f], cru = fs.readFileSync(arquivo('amb'), 'utf8'), t = new Date(Date.now() + 5000); fs.utimesSync(arquivo('amb'), t, t);   /* mudou de hora: relê */
    fs[f] = function (a, ...r) { if (String(a) === arquivo('amb')) throw Object.assign(new Error('EIO'), { code: 'EIO' }); return era.call(this, a, ...r); };
    try { assert.throws(() => E.anotar('amb', [ped('1500000000000005', 'VAPT')]), /EIO/, f); assert.strictEqual(E.tipoDe('amb', '1500000000000001'), null); } finally { fs[f] = era; }
    assert.strictEqual(fs.readFileSync(arquivo('amb'), 'utf8'), cru, f + ': o disco falhou e o guardado foi trocado'); }
  fs.mkdirSync(arquivo('girassol')); assert.throws(() => E.anotar('girassol', [ped('1500000000000001', 'VAPT')])); assert.strictEqual(E.tipoDe('girassol', '1500000000000001'), null, 'sem conseguir ler, não se sabe — e não derruba a tela'); fs.rmdirSync(arquivo('girassol'));
  { const c = console.error; console.error = () => {}; try { fs.writeFileSync(arquivo('girassol'), '{"pedidos":'); assert.strictEqual(E.tipoDe('girassol', '1500000000000001'), null); assert.strictEqual(E.anotar('girassol', [ped('1500000000000001', 'VAPT')]).novos, 1); } finally { console.error = c; } assert.strictEqual(E.tipoDe('girassol', '1500000000000001'), 'VAPT'); }

  /* 3) a conta, com o que o Magalu cobrou de setembro a dezembro */
  const linha = (preco, cheio, entrega, nivel) => { const r = M.coparticipacaoDaLinha({ precoUnitario: preco, unidades: 1, dia: '2026-11-20', entrega, cheio, nivel: nivel || 'sem' }); return r.ok ? r.valor : r.motivo; };
  assert.deepStrictEqual([linha(139.9, 50.9, FULL), linha(149.9, 77.9, FULL), linha(177.9, 98.9, FULL), linha(139.9, 50.9, FULL, '50'), linha(25, null, FULL), linha(139.9, 50.9, AG), linha(139.9, 50.9, AG, '50')], [12.73, 19.48, 24.73, 12.73, 0.75, 50.9, 25.45], 'o Full não tem nível; a Agência tem');
  assert.deepStrictEqual([linha(139.9, 50.9, 'VAPT'), linha(237.9, null, ' vapt '), linha(39.8, null, 'VAPT'), linha(139.9, 50.9, 'VAPT Envio Próprio')], [0, 0, 0, 50.9], 'o VAPT não paga em preço nenhum, nem precisa da medida; o antigo Envio Próprio pagava a tabela');
  const caixa = { dim: { largura: 1, altura: 1, profundidade: 52396, unidadeMedida: 1 }, peso: 7.3 }, V = (sku, qtd, valor) => ({ sku, qtd, valor });
  const conta = (entrega, itens, o) => R.previstoPelaRegra(Object.assign({ dia: '2026-12-10', itens, entrega, bancoDe: () => null, medidaDe: (s) => (s === 'PERNA' ? caixa : null), nivelDoDia: () => 'sem' }, o));
  assert.deepStrictEqual(['VAPT', FULL, AG, null, undefined, ''].map((e) => conta(e, [V('PERNA', 1, 250)]).valor), [0, 25.47, 84.9, 84.9, 84.9, 84.9], 'sem saber a entrega, conta como Agência');
  assert.deepStrictEqual(conta('VAPT', [V('SEM-MEDIDA', 2, 500), V('L', 1, 40)]), { ok: true, valor: 0, sku: 'SEM-MEDIDA', via: 'vapt' }, 'o zero do Vapt é resposta, mesmo sem a medida'); assert.strictEqual(conta('VAPT', []).ok, false);
  assert.deepStrictEqual(R.mediaSeNaoDer({ dia: '2026-12-10', itens: [V('X', 1, 250)], entrega: 'VAPT', bancoDe: () => ({ media: 33 }), medidaDe: () => null, nivelDoDia: () => 'sem' }), { valor: 0, sku: 'X', via: 'vapt' }, 'a média do banco não entra no Vapt');
  /* a faixa aprendida de um pedido do Full (25% da tabela) serve pra Agência, e a do Full não é lida como nível de despacho */
  const real = (un1) => conta(AG, [V('A', 1, 150)], { bancoDe: () => ({ media: 9, un1 }) });
  assert.deepStrictEqual([real({ valor: 12.73, dia: '2026-12-01', preco: 139.9, entrega: FULL }).valor, real({ valor: 50.9, dia: '2026-12-01', preco: 139.9, entrega: AG }).valor, real({ valor: 50.9, dia: '2026-12-01', preco: 139.9 }).valor, real({ valor: 12.73, dia: '2026-12-01', preco: 139.9 }).motivo], [50.9, 50.9, 50.9, 'sem_a_medida']);
  for (const [col, preco] of [['de_79_a_199', 150], ['acima_de_199', 250]]) M.TABELA_OFICIAL[col].forEach((cheio, i) => assert.strictEqual(R.faixaDoReal({ valor: linha(preco, cheio, FULL), dia: '2026-11-20', preco, entrega: FULL }), i, 'o frete do Full diz uma faixa só: ' + cheio));

  /* 4) a venda do dia, com a peça de produção: o previsto e o que ela aprende */
  { const p = require('../lib/checkout/magalu-frete').criar({ empresa: 'amb', CACHE_DIR: dir, readJson: rj, writeJson: wj, registrosMagalu: () => [], blingGet: async () => ({ ok: true, data: { data: { dimensoes: caixa.dim, pesoBruto: 7.3 } } }), resolverProdutoPorSku: async () => ({ produto: { id: 9 } }) });
    E.anotar('amb', [ped('1500000000000003', AG)]);
    const v = (n, vt) => p.magaluFreteProvisorio({ numero_loja: n, data: '2026-12-10', it: [{ sku: 'PM1', qtd: 1, vt: vt || 250 }] });
    assert.deepStrictEqual([await v('1500000000000001'), await v('1500000000000001', 40), await v('1500000000000002'), await v('1500000000000003'), await v('1500000000000008')], [0, 0, 25.47, 84.9, 84.9]);
    p.magaluFreteSkuGravar('K', 12.73, { dia: '2026-12-01', qtd: 1, valor: 139.9, numero: '1500000000000002' }); p.magaluFreteSkuGravar('Q', 50.9, { dia: '2026-12-01', qtd: 1, valor: 139.9, numero: '1500000000000008' });
    const b = rj(path.join(dir, '_magalu_frete_sku.json')); assert.deepStrictEqual([b.K.un1, b.Q.un1], [{ valor: 12.73, dia: '2026-12-01', preco: 139.9, entrega: FULL }, { valor: 50.9, dia: '2026-12-01', preco: 139.9 }], 'o que se aprende diz a entrega');
    /* 5) o backfill e o acerto do histórico (lib/checkout/magalu-cobrado): as medidas são as guardadas no disco */
    await p.magaluMedidaSku('PM1', { bling: 0, max: 1 });
    const c = require('../lib/checkout/magalu-cobrado').criar({ empresa: 'amb', CACHE_DIR: dir, readJson: rj }), d = (n) => { const x = c.doPedido(n, { dia: '2026-12-10', itens: [V('PM1', 1, 250)] }); return [x.situacao, x.frete, x.frete_fonte]; };
    assert.deepStrictEqual([d('1500000000000001'), d('LU-1500000000000002'), d('1500000000000008')], [['fora_do_cofre', 0, 'estimado'], ['fora_do_cofre', 25.47, 'estimado'], ['fora_do_cofre', 84.9, 'estimado']]); }

  /* 6) a caça: a venda que ainda não fechou entra com o previsto da entrega dela */
  { const lista = ['1500000000000001', '1500000000000002', '1500000000000008'].map((code) => ({ code, id: 'u' + code, purchased_at: '2026-12-10T13:00:00Z', status: 'approved', total: 250, itens: [{ sku: 'PM1', desc: 'a', qtd: 1, valor: 250 }] }));
    const responde = (b) => ({ status: 200, ok: true, json: async () => b }), caca = require('../lib/checkout/magalu-caca').criarCacaMagalu({ empresa: 'amb', magaluEmpresa: () => 'amb', supaReq: async () => ({ ok: true, status: 200, body: '[]' }), blingGet: async () => ({ ok: false }), readJson: rj, CACHE_DIR: dir,
      DEFAULT_ALIQ_BK: () => ({ '2026-12': 5 }), magaluFreteSkuLer: () => ({}), reparoAtivo: () => false, histCache: () => ({}), aliqReserva: 14, fetch: async (u) => responde(/pedidos-do-dia/.test(u) ? { ok: true, pedidos: lista, parcial: false } : /financeiro-lote/.test(u) ? { ok: true, pedidos: {} } : null) });
    const r = await caca.magaluLinhas('2026-12-10', '2026-12-10', 'amb', new Set()); assert.deepStrictEqual(r.linhas.map((l) => [l.numero_loja, l.frete_vendedor, l.frete_fonte]), [['1500000000000001', 0, 'estimado'], ['1500000000000002', 25.47, 'estimado'], ['1500000000000008', 84.9, 'estimado']]); }

  /* 7) a rota de produção da lista de pedidos guarda a entrega de TODOS os lidos, os de fora da janela também; e a falha do disco não derruba a lista */
  { const magalu = require('../magalu-oauth'), _f = global.fetch;
    const chamar = (caminho) => new Promise((ok, erro) => { const req = new EventEmitter(); req.method = 'GET'; req.headers = {}; req.url = caminho; const res = { setHeader() {}, writeHead(s) { this.st = s; }, end(b) { ok({ st: this.st, j: JSON.parse(String(b || 'null')) }); } }; magalu.tratar(req, res, new URL('http://x' + caminho)).then((t) => { if (!t) erro(new Error('ninguém respondeu')); }, erro); });
    fs.writeFileSync(path.join(dir, 'good.json'), JSON.stringify({ refresh_token: 'r', access_token: 't', access_exp: Date.now() + 3600000 }));
    const velho = new Date(Date.now() - 60 * 86400000).toISOString(), corpo = { results: [ped('1500000000000011', 'VAPT'), ped('1500000000000012', FULL, { purchased_at: velho })] };
    global.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => corpo, text: async () => JSON.stringify(corpo) });
    try { const rota = '/magalu/pedidos-do-dia?empresa=good&k=chave-do-teste-magalu'; let r = await chamar(rota);
      assert.deepStrictEqual([r.st, r.j.ok, r.j.pedidos.map((p) => p.code), E.tipoDe('good', '1500000000000011'), E.tipoDe('good', '1500000000000012')], [200, true, ['1500000000000011'], 'VAPT', FULL]);
      fs.rmSync(arquivo('good')); fs.mkdirSync(arquivo('good')); const c = console.error; let disse = ''; console.error = (x) => { disse += x; }; try { r = await chamar(rota); } finally { console.error = c; }
      assert.ok(r.st === 200 && r.j.ok === true && r.j.pedidos.length === 1 && /não guardei a forma de entrega/.test(disse), 'o disco derrubou a lista de pedidos');
    } finally { global.fetch = _f; } }
  fs.rmSync(dir, { recursive: true, force: true });
  _fim = true; console.log('ok — o frete previsto do Magalu pela forma de entrega: Vapt zero, Full 25% ou 30% da tabela, Agência (ou sem saber) como antes, na venda do dia, no backfill e na caça; a lista de pedidos guarda o que o Magalu disse');
  process.exit(0);   /* o módulo do Magalu agenda o cron das NFs ao carregar */
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
