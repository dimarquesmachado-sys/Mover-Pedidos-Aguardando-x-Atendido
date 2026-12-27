'use strict';
/* 26/12 (auditoria do Codex) — A SHOPEE GRAVA SÓ O QUE É DA EMPRESA, E NO DIA DE BRASÍLIA.
   A102: `/shopee/coletar-ads?loja=outra` buscava o consumo de anúncios da outra loja e gravava no arquivo desta, por dia: o ROAS e o ACOS saíam da loja
         errada. Aqui há um serviço da Shopee de mentira com duas lojas, R$ 20 numa e R$ 90 na outra, no mesmo dia, e as rotas de produção.
   A103: o débito das 21h às 23h59 é do dia (do mês, do ano) em que caiu no Brasil. O resumo foi consertado no #1464 (22/12); aqui, a virada do ano no resumo e
         na conciliação. */
const assert = require('assert'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const { criarShopeeDaEmpresa } = require('../lib/checkout/shopee-empresa');
const GASTO = { girassol: 20, amb: 90 }, DIA = '2026-12-20', pedidas = [];
const readJson = (a, d) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return d; } }, writeJson = (a, v) => fs.writeFileSync(a, JSON.stringify(v));
const seg = (iso) => Date.parse(iso) / 1000;

(async () => {
  const srv = http.createServer((req, res) => {
    const loja = req.url.split('/')[1]; pedidas.push(loja); res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, resposta: { response: [{ date: '20-12-2026', expense: GASTO[loja], impression: 1, clicks: 1 }] } }));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const montar = (loja) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shploja-')); let ultima = null;
    const base = { json: (res, status, corpo) => { ultima = { status, corpo }; }, ehAdmin: () => true, CONFERIDOS_FILE: path.join(dir, 'c.json'), CACHE_DIR: dir, readJson, writeJson };
    const m = criarShopeeDaEmpresa({ base, prefixo: '/x', shopee: () => ({ url: 'http://127.0.0.1:' + srv.address().port, key: 'chave-de-teste-0000', loja }) }), rota = m.rotasShopee({ validarSessao: () => ({ usuario: 'adm', papel: 'admin' }) });
    return { dir, m, abrir: async (q) => { const u = new URL('http://t/x/shopee/coletar-ads?dias=5' + q); assert.strictEqual(await rota({ method: 'GET', headers: {} }, {}, u), true); return ultima; },
      gasto: () => (((readJson(path.join(dir, '_shopee_ads.json'), {}).dias || {})[DIA] || {}).gasto) };
  };
  try {
    const g = montar('girassol'), a = montar('amb');
    let r = await g.abrir(''); assert.ok(r.status === 200 && r.corpo.ok === true && g.gasto() === 20, 'a coleta da própria loja não gravou: ' + JSON.stringify(r));
    r = await a.abrir(''); assert.ok(r.status === 200 && a.gasto() === 90);
    /* a outra loja: recusada antes de perguntar, e o histórico desta conserva o valor */
    for (const [e, outra, valor] of [[g, 'amb', 20], [a, 'girassol', 90]]) {
      pedidas.length = 0; r = await e.abrir('&loja=' + outra);
      assert.ok(r.status === 400 && r.corpo.ok === false && /loja/.test(r.corpo.erro), 'a coleta com a loja de outra empresa não foi recusada: ' + JSON.stringify(r));
      assert.deepStrictEqual([e.gasto(), pedidas], [valor, []], 'o consumo da outra loja entrou no histórico desta');
    }
    /* e a peça da coleta não aceita outra loja nem se alguém passar uma */
    const ctx = { CACHE_DIR: g.dir, readJson, writeJson, path, pedirAoSync: g.m.pedirAoSync };
    pedidas.length = 0; await require('../lib/shopee-ads').coletarAds(ctx, 5, 'amb');
    assert.deepStrictEqual([g.gasto(), pedidas], [20, ['girassol']], 'a coleta perguntou à loja que veio por fora');

    /* A103: R$ 10 às 22h de 31/12, e as bordas do dia */
    const mov = (valor, quando, order_sn) => ({ tipo: valor > 0 ? 'ESCROW_VERIFIED_ADD' : 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor, quando: seg(quando), order_sn });
    writeJson(path.join(g.dir, '_shopee_carteira.json'), { ok_em: '2027-01-05T00:00:00Z', atualizado: '2027-01-05T00:00:00Z', transacoes: {
      a: mov(-1, '2026-12-31T20:59:00-03:00'), b: mov(-2, '2026-12-31T21:00:00-03:00'), c: mov(-10, '2026-12-31T22:00:00-03:00'), d: mov(-4, '2026-12-31T23:59:59-03:00'), e: mov(-100, '2027-01-01T00:00:00-03:00'),
      p1: mov(50, '2026-12-31T23:30:00-03:00', 'P1'), p2: mov(70, '2027-01-01T00:00:00-03:00', 'P2') } });
    const bolso = (de, ate) => g.m.resumoShopee(de, ate).carteira.sai_do_bolso;
    assert.deepStrictEqual([bolso('2026-12-31', '2026-12-31'), bolso('2027-01-01', '2027-01-01'), bolso('2026-12-01', '2026-12-31'), bolso('2026-12-31', '2027-01-01')], [17, 100, 17, 117], 'o débito da noite de 31/12 mudou de dia');
    const conc = (dia) => require('../lib/shopee-conciliar').conciliar({ readJson, ARQ_CAR: () => path.join(g.dir, '_shopee_carteira.json'), escrowEmLote: async (l) => Object.fromEntries(l.map((sn) => [sn, { escrow: sn === 'P1' ? 50 : 70 }])) }, dia, dia);
    const c1 = await conc('2026-12-31'), c2 = await conc('2027-01-01');
    assert.deepStrictEqual([c1.creditado_no_periodo, c1.pedidos_no_periodo, c2.creditado_no_periodo, c2.pedidos_no_periodo], [50, 1, 70, 1], 'a conciliação corta o dia noutro horário');
  } finally { srv.close(); }
  console.log('ok — Shopee: a coleta de anúncios grava só a loja da empresa, e o débito da noite de 31/12 fica em dezembro (resumo e conciliação)');
})().catch((e) => { console.error(e); process.exit(1); });
