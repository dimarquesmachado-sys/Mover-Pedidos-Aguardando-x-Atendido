'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* A MADRUGADA QUE FALHAVA TODA NOITE POR CAUSA DO MERCADO LIVRE (29/12/2026). Lido no resumo da madrugada das três empresas:
     · "devoluções do Mercado Livre: coleta incompleta … HTTP 429" — o ML pediu pra esperar, e a coleta tratava como leitura que falhou;
     · AMB: "canário: INDETERMINADO — não consegui conferir: ml" — 47 vendas Full em 3 dias pra um teto de 25 consultas, sem dizer o motivo.
   Aqui, com o código de produção e um ML de mentira:
     A. a espera (lib/ml-espera-429);  B. a coleta das devoluções;  C. o canário da empresa, com o que ele guarda no disco;
     D. a etapa da madrugada: o motivo no texto, e a janela da tarifa do TikTok. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const ESP = require('../lib/ml-espera-429');
let _fim = false; process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const resp = (corpo, st, cab) => ({ ok: (st || 200) < 400, status: st || 200, json: async () => corpo, text: async () => '', headers: { get: (n) => (cab || {})[n] || null } });
const CHEIO = (cab) => resp({}, 429, cab);

(async () => {
  /* ═══ A. a espera ═══ */
  const montar = (respostas, tetoMs) => { const dormiu = [], idas = [];
    const e = ESP.criar({ tetoMs, dorme: async (ms) => { dormiu.push(ms); }, fetch: async (u, op) => { idas.push([u, op]); const r = respostas.length > 1 ? respostas.shift() : respostas[0]; if (r instanceof Error) throw r; return r; } });
    return { e, dormiu, idas }; };
  let m = montar([CHEIO(), CHEIO(), resp({ a: 1 })]);
  assert.deepStrictEqual([(await m.e.get('u', { x: 1 })).status, m.dormiu, m.idas, m.e.esgotou()], [200, [2000, 6000], [['u', { x: 1 }], ['u', { x: 1 }], ['u', { x: 1 }]], false], 'espera e tenta de novo');
  await m.e.get('v'); assert.deepStrictEqual(m.dormiu, [2000, 6000, 800], 'depois das recusas o ritmo diminui');
  m = montar([CHEIO({ 'retry-after': '9' }), resp({})]); await m.e.get('u'); assert.deepStrictEqual(m.dormiu, [9000], 'o tempo é o que o ML pediu');
  m = montar([CHEIO({ 'retry-after': 'Wed, 21 Oct' }), resp({})]); await m.e.get('u'); assert.deepStrictEqual(m.dormiu, [2000], 'cabeçalho que não é número: o tempo de sempre');
  m = montar([CHEIO({ 'retry-after': '3600' })], 1e9); assert.deepStrictEqual([(await m.e.get('u')).status, m.dormiu, m.e.esgotou()], [429, [], true], 'uma hora não se espera aqui');
  m = montar([CHEIO()]); assert.deepStrictEqual([(await m.e.get('u')).status, m.idas.length, m.dormiu, m.e.esgotou()], [429, 4, [2000, 6000, 15000], false], 'três novas tentativas, e devolve o 429');
  m = montar([CHEIO()], 7000); await m.e.get('u'); assert.deepStrictEqual([m.dormiu, m.e.esgotou(), m.e.esperas()], [[2000], true, { recusas: 2, ms: 2000 }], 'o teto é da rodada');
  await m.e.get('u'); await m.e.get('u'); assert.ok(m.e.esperas().ms <= 7000, 'nem o ritmo passa do teto');
  m = montar([CHEIO(), resp({})], 2300); await m.e.get('u'); await m.e.get('u'); assert.deepStrictEqual([m.dormiu, m.idas.length], [[2000], 3], 'o ritmo que não cabe no teto não é dormido');
  m = montar([CHEIO()], 0); await m.e.get('u'); assert.deepStrictEqual([m.dormiu, m.idas.length], [[], 1], 'teto zero: não espera');
  for (const st of [200, 404, 500]) { m = montar([resp({}, st)]); assert.deepStrictEqual([(await m.e.get('u')).status, m.idas.length, m.dormiu], [st, 1, []], 'só o 429 é repetido'); }
  m = montar([new Error('rede')]); await assert.rejects(m.e.get('u'), /rede/); assert.strictEqual(m.idas.length, 1);
  { let n = 0; m = montar([CHEIO(), resp({})]); await m.e.get('u', () => ({ sinal: ++n })); assert.deepStrictEqual(m.idas.map((x) => x[1].sinal), [1, 2], 'o prazo nasce de novo em cada tentativa'); }

  /* ═══ B. a coleta das devoluções ═══ */
  const ML = require('../lib/ml-devolucoes'), AGORA = new Date().toISOString();
  const coleta = async (qtd, recusa, opts) => {
    let arq = null; const idas = {}, salvo = global.fetch, total = { n: 0 };
    global.fetch = async (url) => { const u = String(url).replace('https://api.mercadolibre.com', ''); idas[u] = (idas[u] || 0) + 1; total.n++;
      if (recusa(u, idas[u])) return CHEIO();
      if (u === '/users/me') return resp({ id: 7 });
      if (/claims\/search/.test(u)) return resp({ data: /status=closed/.test(u) && /offset=0/.test(u) ? Array.from({ length: qtd }, (_, i) => ({ id: 'C' + i, type: 'returns', resource_id: 'O' + i, status: 'closed', stage: 'claim', date_created: AGORA, last_updated: AGORA })) : [] });
      let x = /claims\/C(\d+)\/returns$/.exec(u); if (x) return resp({ status: 'delivered', status_money: 'refunded', subtype: 'return_total', orders: [{ order_id: 'O' + x[1], item_id: 'MLB1', return_quantity: 1, total_quantity: 1 }] });
      x = /^\/orders\/O(\d+)$/.exec(u); if (x) return resp({ id: 'O' + x[1], status: 'paid', order_items: [{ item: { id: 'MLB1', title: 'P', seller_sku: 'S' }, quantity: 1, unit_price: 10 }] });
      return resp({ amount: 0 }); };
    const t0 = Date.now();
    try { const r = await ML.coletarDevolucoesML({ CACHE_DIR: '/c', path, token: 't', readJson: (f, p) => p, writeJson: (f, v) => { arq = v; } }, 60, opts); return { r, arq, idas, total: total.n, ms: Date.now() - t0 }; } finally { global.fetch = salvo; } };
  let c = await coleta(6, (u, n) => /returns$/.test(u) && n <= 2, { esperar: true, lote: 400 });
  assert.deepStrictEqual([c.r.ok, c.r.erro, c.r.detalhados_agora, c.r.detalhes_falharam, c.arq.devolucoes.C3.valor_item, !!c.arq.ok_em], [true, null, 6, 0, 10, true], 'o 429 passageiro não é mais falha: ' + c.r.erro);
  for (const parte of [/^\/users\/me$/, /claims\/search.*status=opened/, /^\/orders\/O2$/]) { c = await coleta(3, (u, n) => parte.test(u) && n === 1, { esperar: true }); assert.deepStrictEqual([c.r.ok, c.r.detalhados_agora], [true, 3], String(parte)); }
  c = await coleta(3, (u, n) => /return-cost$/.test(u) && n === 1, { esperar: true }); assert.deepStrictEqual([c.r.ok, c.idas['/post-purchase/v1/claims/C0/charges/return-cost']], [true, 2], 'o custo do retorno também');
  /* o ML que não para de recusar: a coleta para, diz por quê, e o resto fica na fila (sem ser contado como falha) */
  c = await coleta(200, (u) => /returns$/.test(u), { esperar: true, lote: 400 });
  assert.ok(!c.r.ok && /pediu pra esperar \(HTTP 429\) além do tempo da coleta/.test(c.r.erro) && /HTTP 429\)? — ficam como estavam/.test(c.r.erro), c.r.erro);
  assert.ok(c.r.detalhes_falharam > 0 && c.r.detalhes_falharam < 30 && c.r.na_fila === 200 - c.r.detalhes_falharam && c.ms < 6 * 60000, JSON.stringify([c.r.detalhes_falharam, c.r.na_fila, c.ms]));
  assert.ok(!('detalhe_tentativas' in c.arq.devolucoes.C199), 'a que nem foi tentada não perde a vez');
  /* a rota aberta na mão espera bem menos: a página não pode cair */
  c = await coleta(200, (u) => /returns$/.test(u), {}); assert.ok(!c.r.ok && c.ms < 45000, 'a rota esperou ' + c.ms + ' ms');

  /* ═══ C. o canário da empresa ═══ */
  const { criarCanarioDaEmpresa } = require('../lib/checkout/canario-empresa');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'can-esp-')), ARQ = path.join(dir, '_canario_ml.json');
  const HA = (h) => new Date(Date.now() - h * 3600000).toISOString();
  /* `n` vendas: as `full` primeiras são Full (pacote próprio, sem pedido no Bling); as outras estão no Bling */
  const canario = (o) => { const idas = []; let i429 = 0;
    const fetch = async (url, op) => { const u = String(url).replace('https://api.mercadolibre.com', ''); idas.push(u);
      assert.ok(op && op.headers.Authorization === 'Bearer TK' && op.signal, 'sem o token ou sem o prazo');
      if (o.recusa && o.recusa(u, idas)) { i429++; return CHEIO(); }
      if (o.troca) { const t = o.troca(u); if (t) return t; }
      if (u === '/users/me') return resp({ id: 9 });
      if (/^\/orders\/search/.test(u)) { const off = Number(/offset=(\d+)/.exec(u)[1]), de = Date.parse(decodeURIComponent(/created\.from=([^&]+)/.exec(u)[1])), ate = Date.parse(decodeURIComponent(/created\.to=([^&]+)/.exec(u)[1]));
        const todas = Array.from({ length: o.n }, (_, k) => ({ id: 1000 + k, status: 'paid', date_created: HA(3 + k * (o.passoH || 1)) })).filter((v) => Date.parse(v.date_created) >= de && Date.parse(v.date_created) <= ate);
        return resp({ results: todas.slice(off, off + 50), paging: { total: todas.length } }); }
      let x = /^\/orders\/(\d+)$/.exec(u); if (x) return resp({ id: Number(x[1]), pack_id: 5000 + Number(x[1]), shipping: { id: 7000 + Number(x[1]) } });
      x = /^\/packs\/(\d+)$/.exec(u); if (x) return resp({ orders: [{ id: Number(x[1]) - 5000 }] });
      x = /^\/shipments\/(\d+)$/.exec(u); if (x) return resp({ logistic: { type: (o.tipo || (() => 'fulfillment'))(Number(x[1]) - 7000) } });
      throw new Error('caminho inesperado: ' + u); };
    const noBling = Array.from({ length: o.n - o.full }, (_, k) => ({ loja: { id: 10 }, numeroPedidoLoja: String(1000 + o.full + k) }));
    const can = criarCanarioDaEmpresa('ambtotal', { deps: () => ({ blingGet: async (u) => { const p = Number(/pagina=(\d+)/.exec(u)[1]); return { ok: true, status: 200, data: { data: noBling.slice((p - 1) * 100, p * 100) } }; }, LOJA_MKT: { 10: 'ml' }, irmasDoPack: () => null, CACHE_DIR: o.dir || dir, fetch }),
      mlTokenManager: () => ({ garantirTokenML: async () => 'TK' }), importarPedido: () => ({}) });
    return { can, idas, recusas: () => i429, soltas: () => idas.filter((u) => !/search|users/.test(u)) }; };
  /* o caso da AMB: 47 Full de 68 vendas em 3 dias — conferido por inteiro, na 1ª noite */
  let k = canario({ n: 68, full: 47 }), r = await k.can.conferir(3, ['ml']);
  assert.deepStrictEqual([r.nao_verificados, r.alertas, r.por_canal.ml.full_sem_pedido, r.por_canal.ml.faltando_no_bling, r.por_canal.ml.nao_confirmadas, /^✅/.test(r.veredito)], [[], [], 47, 0, undefined, true], JSON.stringify(r.por_canal.ml));
  assert.strictEqual(k.soltas().length, 47 * 3, 'uma ida pra venda, uma pro pacote e uma pro envio — a venda não é perguntada duas vezes');
  /* o servidor reiniciou (outra instância, a mesma pasta): o que o ML já disse não é perguntado de novo */
  k = canario({ n: 69, full: 48 }); r = await k.can.conferir(3, ['ml']);
  assert.deepStrictEqual([r.nao_verificados, r.por_canal.ml.full_sem_pedido, k.soltas().length], [[], 48, 3], 'depois do reinício, só a venda nova: ' + k.soltas().join(' '));
  const salvo = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
  assert.deepStrictEqual([Object.keys(salvo), Object.keys(salvo.tipos).length, salvo.tipos['1000'].tipo, salvo.tipos['1000'].ttl, salvo.pacotes['1000'].pack], [['pacotes', 'vendas_do_pacote', 'tipos'], 48, 'fulfillment', 40 * 86400000, '6000']);
  /* domingo, 30 dias: 400 Full */
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'can-dom-')); k = canario({ n: 420, full: 400, passoH: 1.6, dir: d }); r = await k.can.conferir(30, ['ml']); assert.deepStrictEqual([r.nao_verificados, r.por_canal.ml.full_sem_pedido], [[], 400]); fs.rmSync(d, { recursive: true, force: true }); }
  /* o que envelheceu, o que é erro e o arquivo estragado não valem */
  const novo = () => fs.mkdtempSync(path.join(os.tmpdir(), 'can-x-'));
  { const d = novo(), velho = { ts: Date.now() - 41 * 86400000, ttl: 40 * 86400000 }; fs.writeFileSync(path.join(d, '_canario_ml.json'), JSON.stringify({ pacotes: { 77: Object.assign({ pack: '5077' }, velho), 1000: Object.assign({ pack: '6000' }, velho) }, tipos: { 1000: Object.assign({ tipo: 'fulfillment' }, velho), 2: { tipo: 'x' }, 3: null } }));
    k = canario({ n: 2, full: 1, dir: d }); r = await k.can.conferir(3, ['ml']); assert.deepStrictEqual([k.soltas().length, r.nao_verificados], [3, []], 'com 41 dias, pergunta de novo'); const g = JSON.parse(fs.readFileSync(path.join(d, '_canario_ml.json'), 'utf8')); assert.deepStrictEqual([Object.keys(g.tipos), Object.keys(g.pacotes)], [['1000'], ['1000']], 'o velho sai do arquivo'); }
  { const d = novo(); fs.writeFileSync(path.join(d, '_canario_ml.json'), '{cortado'); k = canario({ n: 2, full: 1, dir: d }); r = await k.can.conferir(3, ['ml']); assert.deepStrictEqual([r.nao_verificados, k.soltas().length], [[], 3], 'arquivo estragado: pergunta tudo'); }
  { const d = novo(); k = canario({ n: 3, full: 3, dir: d, troca: (u) => (u === '/orders/1001' ? resp({}, 500) : u === '/shipments/8002' ? resp({}, 503) : null) }); r = await k.can.conferir(3, ['ml']);
    assert.deepStrictEqual([r.nao_verificados.includes('ml'), r.por_canal.ml.nao_confirmadas, r.por_canal.ml.por_que_nao_confirmadas, r.alertas], [true, 2, { 'HTTP 500': 1, 'HTTP 503': 1 }, []]);
    const g = JSON.parse(fs.readFileSync(path.join(d, '_canario_ml.json'), 'utf8')); assert.deepStrictEqual([Object.keys(g.pacotes), Object.keys(g.tipos)], [['1000', '1002'], ['1000']], 'o erro não vai pro disco'); }
  { const d = novo(); k = canario({ n: 2, full: 1, dir: d, tipo: () => 'self_service' }); r = await k.can.conferir(3, ['ml']); const g = JSON.parse(fs.readFileSync(path.join(d, '_canario_ml.json'), 'utf8')); assert.deepStrictEqual([r.por_canal.ml.faltando_no_bling, g.tipos['1000'].ttl, g.pacotes['1000'].ttl], [1, 26 * 3600000, 40 * 86400000], 'só o Full é pra sempre'); }
  /* o 429 no meio é esperado; a venda sem envio, a resposta torta e a rede fora dizem o motivo */
  { const d = novo(); let n = 0; k = canario({ n: 30, full: 20, dir: d, recusa: (u) => /shipments/.test(u) && ++n % 4 === 1 && n < 20 }); r = await k.can.conferir(3, ['ml']); assert.ok(k.recusas() >= 4); assert.deepStrictEqual([r.nao_verificados, r.por_canal.ml.full_sem_pedido], [[], 20]); }
  for (const [troca, motivo] of [[(u) => (u === '/orders/1000' ? resp({ id: 1000, pack_id: 6000 }) : null), 'a venda está sem envio no ML'], [(u) => (/shipments/.test(u) ? resp({ id: 1 }) : null), 'o ML não disse o tipo do envio'],
    [(u) => { if (/packs/.test(u)) throw new Error('caiu'); }, 'o ML não respondeu'], [(u) => (/packs/.test(u) ? resp({ orders: 'x' }) : null), 'resposta que não dá pra ler'], [(u) => (u === '/orders/1000' ? resp(null) : null), 'resposta que não dá pra ler'], [(u) => (/packs/.test(u) ? resp({}, 404) : null), 'HTTP 404']]) {
    k = canario({ n: 2, full: 1, dir: novo(), troca }); r = await k.can.conferir(3, ['ml']); assert.deepStrictEqual([r.por_canal.ml.por_que_nao_confirmadas, r.nao_verificados.includes('ml')], [{ [motivo]: 1 }, true], motivo); }
  /* (Codex #2479) a da madrugada e a aberta na tela ao mesmo tempo: o ML recusa por 20 segundos. A da tela desiste no prazo dela; a da madrugada
     espera o dela e fecha — e a recusa que a outra levou não fica como erro da venda */
  for (const telaAntes of [false, true]) { const t0 = Date.now(); k = canario({ n: 6, full: 4, dir: novo(), recusa: (u) => /shipments|packs/.test(u) && Date.now() - t0 < 20000 });
    const tela = () => k.can.conferir(3, ['ml'], { na_mao: true }).then((x) => ({ x, ms: Date.now() - t0 })), noite = () => k.can.conferir(3, ['ml']);
    const [a, b] = await Promise.all(telaAntes ? [tela(), noite()] : [noite(), tela()]), T = telaAntes ? a : b, N = telaAntes ? b : a;
    assert.ok(T.ms <= 30000 && T.x.nao_verificados.includes('ml') && T.x.por_canal.ml.por_que_nao_confirmadas['HTTP 429'] > 0, 'a da tela esperou ' + T.ms + ' ms: ' + JSON.stringify(T.x.por_canal.ml));
    assert.deepStrictEqual([N.nao_verificados, N.por_canal.ml.full_sem_pedido], [[], 4], 'a da madrugada: ' + JSON.stringify(N.por_canal.ml)); }
  /* o tempo da tela é um só pra conferência inteira, em qualquer das perguntas */
  for (const parte of [/shipments/, /packs/, /^\/orders\/\d/]) { const t0 = Date.now(); let recusando = true; k = canario({ n: 40, full: 30, dir: novo(), recusa: (u) => recusando && parte.test(u) }); r = await k.can.conferir(3, ['ml'], { na_mao: true });
    assert.ok(k.recusas() <= 6 && Date.now() - t0 < 40000 && r.por_canal.ml.por_que_nao_confirmadas['HTTP 429'] > 20, parte + ': ' + (Date.now() - t0) + ' ms ' + JSON.stringify(r.por_canal.ml.por_que_nao_confirmadas));
    recusando = false; r = await k.can.conferir(3, ['ml']); assert.deepStrictEqual([r.nao_verificados, r.por_canal.ml.full_sem_pedido], [[], 30], parte + ': logo depois, com o ML respondendo, a recusa de antes não vale'); }
  /* a lista das vendas também espera; a rota na mão tem um teto menor, e o que passou dele diz que passou */
  { let n = 0; k = canario({ n: 5, full: 0, dir: novo(), recusa: (u) => /search|users/.test(u) && ++n % 2 === 1 }); r = await k.can.conferir(3, ['ml']); assert.deepStrictEqual([r.nao_verificados, r.por_canal.ml.no_marketplace], [[], 5]); }
  { k = canario({ n: 68, full: 60, dir: novo() }); const rot = k.can.rotas({ PREFIXO: '/x', json: (q, st, corpo) => { q.b = corpo; }, validarSessao: () => ({ u: 'a' }), ehAdmin: () => true, lerChaveAdmin: () => '' }), q = {};
    await rot({ headers: {} }, q, new URL('http://h/x/canario-marketplaces?dias=3&canais=ml'), 'GET', '/x/canario-marketplaces');
    assert.ok(q.b.nao_verificados.includes('ml') && q.b.por_canal.ml.por_que_nao_confirmadas['passou do limite de consultas'] >= 10 && k.soltas().length <= 110, JSON.stringify(q.b.por_canal.ml)); }

  /* ═══ D. a etapa da madrugada ═══ */
  const NE = require('../lib/checkout/noturna-empresa'), janelas = [];
  const etapaDe = async (nome, extra) => { const lg = console.log, le = console.error; console.log = () => {}; console.error = () => {}; process.env.ADMIN_KEY = 'adm-n';
    try { const n = NE.criarNoturna(Object.assign({ empresa: 'amb', prefixo: '/e', backfillEstado: () => ({ rodando: false }), backfillVendas: async () => ({ ok: true }), varrerCancelados: async () => ({ ok: true }), VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false, json: (q, st, corpo) => { q.b = corpo; } }, extra));
      await n.rotinaNoturna('teste'); const q = {}; await n.rotas({ method: 'GET', headers: {} }, q, new URL('http://h/e/noturna-status?k=adm-n')); return (q.b.etapas || []).find((x) => nome.test(x.nome)); } finally { console.log = lg; console.error = le; } };
  let e = await etapaDe(/canário marketplace/, { conferirMarketplaces: async () => ({ ok: true, alertas: [], nao_verificados: ['ml', 'shopee'], por_canal: { shopee: { verificado: false, erro: 'Shopee não respondeu: x' }, tiktok: { verificado: false, sem_fonte: true }, ml: { faltando_no_bling: 0, no_marketplace: 68, nao_confirmadas: 22, por_que_nao_confirmadas: { 'passou do limite de consultas': 20, 'HTTP 500': 2 } } } }) });
  assert.deepStrictEqual([e.estado, e.detalhe], ['erro', 'INDETERMINADO — não consegui conferir: ml, shopee (o resto: shopee: não verificado (Shopee não respondeu: x) · tiktok: não verificado · ml: 0 de 68 · 22 sem confirmação (passou do limite de consultas: 20, HTTP 500: 2))']);
  e = await etapaDe(/canário marketplace/, { conferirMarketplaces: async () => ({ ok: true, alertas: [], nao_verificados: [], por_canal: { ml: { faltando_no_bling: 0, no_marketplace: 68 } } }) }); assert.deepStrictEqual([e.estado, e.detalhe], ['ok', 'ml: 0 de 68']);
  delete process.env.TIKTOK_FINANCEIRO_DIAS;
  e = await etapaDe(/completar tarifa do TikTok/, { coletarFinanceiroTikTok: async (d) => { janelas.push(d); return { ok: true, pedidos_novos: 0, guardados: 1 }; }, completarTarifaTikTok: async (d) => { janelas.push(d); return { ok: true, linhas_atualizadas: 0, pedidos_corrigidos: 0, tarifa_a_mais_reconhecida: 0, sem_financeiro_ainda: 0 }; } });
  assert.deepStrictEqual([e.nome, e.estado, janelas], ['completar tarifa do TikTok (120 dias)', 'ok', [120, 120]], 'a tarifa olha a mesma janela da coleta');

  fs.rmSync(dir, { recursive: true, force: true }); _fim = true;
  console.log('ok — a madrugada com o Mercado Livre: o 429 é esperado, a coleta das devoluções fecha, o canário confere as Full de uma vez e lembra delas depois do deploy, e a dúvida diz o motivo');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
