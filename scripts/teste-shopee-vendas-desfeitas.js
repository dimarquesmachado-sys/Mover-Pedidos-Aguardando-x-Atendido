'use strict';
/* scripts/teste-shopee-vendas-desfeitas.js — AS VENDAS DESFEITAS DA SHOPEE (31/12/2026, lib/shopee-vendas-desfeitas), com o código de produção e uma Shopee de mentira.
   O caso: mais de cem vendas devolvidas da AMBTotal seguiam no dashboard como venda cheia. Esta peça é a prova, venda por venda; números e pedidos inventados.
     A  o repasse de cada venda vira as contas dela, no centavo; o que é devolvida inteira, em parte, cancelada, sem repasse; nada de quem comprou é guardado;
     B  a primeira rodada lê o ano, continua de onde parou, e não diz que terminou se ficou venda pra trás; as seguintes leem só os últimos 75 dias;
     C  Shopee fora do ar: para, guarda o que leu, diz PARCIAL; a venda que não veio não vira normal; a que voltou ao normal sai da lista;
     D  ligada nas três empresas: a madrugada, o deploy, a rota (só com a chave) e a tela do conector. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const V = require('../lib/shopee-vendas-desfeitas');
const RAIZ = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desf-'));
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const AGORA = Date.parse('2026-12-31T23:00:00Z'), dia = (n) => new Date(AGORA - n * 86400000).toISOString().slice(0, 10);

/* o order_income de mentira: a conta dele fecha pela regra de lib/shopee-escrow (produtos + frete do comprador − tarifa + frete − devolução = repasse) */
const renda = (x) => { const o = Object.assign({ order_discounted_price: 100, net_commission_fee: 15, net_service_fee: 5, buyer_paid_shipping_fee: 0, final_shipping_fee: 0, seller_return_refund: 0 }, x);
  if (o.escrow_amount === undefined) o.escrow_amount = Math.round((o.order_discounted_price + o.buyer_paid_shipping_fee - o.net_commission_fee - o.net_service_fee - (o.shipping_seller_protection_fee_amount || 0) + o.final_shipping_fee - Math.abs(o.seller_return_refund)) * 100) / 100; return o; };

/* ═══ A ═══ */
{ const r = V.lerRepasse(renda({})); assert.deepStrictEqual(r, { produtos: 100, tarifa: 20, frete: 0, ads: 0, recebido: 80, devolvido: 0, sobra: 0 });
  const d = V.lerRepasse(renda({ net_commission_fee: 0, net_service_fee: 0, shipping_seller_protection_fee_amount: 0.49, seller_return_refund: -100 }));
  assert.deepStrictEqual(d, { produtos: 100, tarifa: 0.49, frete: 0, ads: 0, recebido: -0.49, devolvido: 100, sobra: 0 }, 'a devolução entra na conta, e ela fecha');
  assert.strictEqual(V.lerRepasse(null), null);
  const tipo = (situacao, x) => V.classificar({ situacao, repasse: x ? V.lerRepasse(renda(x)) : null });
  assert.deepStrictEqual([tipo('COMPLETED', { seller_return_refund: -100 }), tipo('COMPLETED', { seller_return_refund: 100 }), tipo('COMPLETED', { seller_return_refund: -99.98 }), tipo('COMPLETED', { seller_return_refund: -99.97 }), tipo('COMPLETED', { seller_return_refund: -30 }), tipo('CANCELLED', null), tipo('CANCELLED', {}), tipo('IN_CANCEL', null), tipo('COMPLETED', null), tipo('COMPLETED', { escrow_amount: 50 }), tipo(null, { seller_return_refund: -100 })],
    ['desfeita', 'desfeita', 'desfeita', 'parcial', 'parcial', 'cancelada', 'cancelada', 'sem_repasse', 'sem_repasse', 'nao_fecha', 'desfeita']);
  assert.deepStrictEqual([tipo(null, null), V.classificar(null), V.classificar({})], ['sem_resposta', 'sem_resposta', 'sem_resposta'], 'sem repasse e sem situação = ninguém disse nada dela');
  assert.strictEqual(V.classificar({ situacao: 'COMPLETED', repasse: { produtos: 0, devolvido: 5 } }), 'parcial', 'sem o valor dos produtos não dá pra dizer que voltou tudo');
  const n = V.numerosDe({ escrow_amount: 10.5, zero: 0, buyer_user_name: '5511988887777', buyer_user_id: 998877, texto: 'x', codigo_do_parcelamento: '40302010', seller_product_rebate: { amount: 3, nada: 0, commission_fee_offset: 2 }, buyer_info: { name_code: 7, total: 4 }, items: [{ a: 1 }], order_adjustment: [{ amount: -2.5, adjustment_reason: 'Correção de frete', order_sn: 'X' }, null], torto: NaN });
  assert.deepStrictEqual(n, { escrow_amount: 10.5, 'seller_product_rebate.amount': 3, 'seller_product_rebate.commission_fee_offset': 2, 'buyer_info.total': 4, ajustes: [{ valor: -2.5, motivo: 'Correção de frete' }] }, 'só número, nada de quem comprou');
  assert.deepStrictEqual([V.numerosDe(null), V.numerosDe({ a: 1 })], [{}, { a: 1 }]); }

/* ═══ a Shopee e o histórico de mentira ═══ */
function mundo(empresa, vendas, op) {
  const o = op || {}, pasta = fs.mkdtempSync(path.join(dir, empresa + '-')), pedidos = [], leituras = [], M = { pedidos, leituras, pasta, vendas, cair: o.cair || (() => false), calar: new Set(o.calar || []), mudas: new Set(o.mudas || []), relogio: AGORA };
  M.peca = V.criar({ empresa, CACHE_DIR: pasta, readJson, pausa: 0, agora: () => M.relogio, coletarDevolucoes: o.coletarDevolucoes,
    supaReq: async (e, metodo, q) => { leituras.push(q); assert.strictEqual(metodo, 'GET'); assert.ok(q.includes('empresa=eq.' + empresa) && q.includes('canal=eq.shopee')); if (o.semHistorico) return { ok: false, status: 503 };
      const de = /gte\.([\d-]+)/.exec(q)[1], ate = /lte\.([\d-]+)/.exec(q)[1], off = Number(/offset=(\d+)/.exec(q)[1]); const l = M.vendas.filter((v) => v.dia >= de && v.dia <= ate).flatMap((v) => Array.from({ length: v.linhas || 1 }, () => ({ numero_loja: v.sn, data_venda: v.dia }))).concat({ numero_loja: '', data_venda: de }, { numero_loja: '123', data_venda: de });
      return { ok: true, body: JSON.stringify(l.slice(off, off + 1000)) }; },
    pedirAoSync: async (oQue, p) => {
      const sns = String(p.sns || p.order_sns).split(','); pedidos.push([oQue, sns]); if (M.cair(oQue, sns, pedidos.length)) return { ok: false, status: 502 };
      const de = (sn) => M.vendas.find((v) => v.sn === sn);
      if (oQue === 'escrow-lote') { assert.ok(sns.length <= 50); return { ok: true, dados: { ok: true, resposta: { response: sns.filter((s) => !M.calar.has(s) && de(s).renda).map((s) => ({ escrow_detail: { order_sn: s, order_income: Object.assign({ buyer_user_name: 'fulana.' + s }, de(s).renda) } })) } } }; }
      assert.strictEqual(oQue, 'margem-pedidos'); assert.ok(sns.length <= 20); return { ok: true, dados: { ok: true, pedidos: sns.filter((s) => !M.mudas.has(s)).map((s) => ({ order_sn: s, order_status: de(s).situacao || 'COMPLETED', escrow: de(s).renda || null })) } };
    } });
  M.guardado = () => readJson(V.arquivo(pasta), null); return M;
}
const sn = (n) => '261' + String(100 + n).slice(-3) + 'ABC' + String(100000 + n).slice(1);
const normais = (n, base, d) => Array.from({ length: n }, (_, i) => ({ sn: sn(base + i), dia: dia(d), renda: renda({}) }));

(async () => {
  /* ═══ B ═══ */
  { let voltou = null; const M = mundo('amb', [], { coletarDevolucoes: async (d) => { voltou = d; } });
    M.vendas = [...normais(60, 0, 300), { sn: 'A60101DEVOLVI', dia: dia(290), renda: renda({}) }, { sn: '260102INTEIRA', dia: dia(280), linhas: 3, renda: renda({ net_commission_fee: 0, net_service_fee: 0, shipping_seller_protection_fee_amount: 0.49, seller_return_refund: -100 }) },
      { sn: '260103PARCIAL', dia: dia(200), renda: renda({ seller_return_refund: -30 }) }, { sn: '260104CANCELA', dia: dia(100), situacao: 'CANCELLED' }, { sn: '260105SEMREPA', dia: dia(10), situacao: 'SHIPPED' }, { sn: '260106NOVINHA', dia: dia(0), renda: renda({}) }, { sn: '260099NAOFECH', dia: dia(150), renda: renda({ escrow_amount: 79.9 }) }];
    assert.strictEqual(M.peca.jaRodou(), false);
    const t = await M.peca.rodar();
    assert.strictEqual(t, '66 de 66 venda(s) da Shopee conferida(s) desde 26/11/2025 · guardadas: 1 cancelada(s) · 1 devolvida(s) inteira(s) · 1 devolvida(s) em parte · 1 sem repasse · 1 com a conta que não fecha', t);
    assert.deepStrictEqual([voltou, M.peca.jaRodou()], [180, true]);
    const G = M.guardado(); assert.deepStrictEqual(Object.keys(G.vendas).sort(), ['260099NAOFECH', '260102INTEIRA', '260103PARCIAL', '260104CANCELA', '260105SEMREPA'], 'as normais não são guardadas');
    assert.deepStrictEqual([G.vendas['260102INTEIRA'].dia, G.vendas['260102INTEIRA'].situacao, G.vendas['260102INTEIRA'].repasse.recebido, G.vendas['260104CANCELA'].repasse, G.inteira, G.proximo], [dia(280), 'COMPLETED', -0.49, null, true, null]);
    assert.ok(!/fulana/.test(fs.readFileSync(V.arquivo(M.pasta), 'utf8')), 'o nome de quem comprou não vai pro disco');
    assert.deepStrictEqual(M.pedidos.map(([q, l]) => q + l.length), ['escrow-lote50', 'escrow-lote16', 'margem-pedidos5'], 'a situação só das suspeitas');
    /* as noites seguintes: a janela curta, e o que mudou nela */
    M.pedidos.length = 0; M.vendas.find((v) => v.sn === '260105SEMREPA').renda = renda({}); voltou = null;
    M.vendas.find((v) => v.sn === '260106NOVINHA').renda = renda({ seller_return_refund: -100 });
    const t2 = await M.peca.rodar(); assert.ok(/^2 de 2 venda\(s\)/.test(t2), t2); assert.strictEqual(voltou, null, 'as devoluções antigas só na primeira');
    assert.deepStrictEqual(Object.keys(M.guardado().vendas).sort(), ['260099NAOFECH', '260102INTEIRA', '260103PARCIAL', '260104CANCELA', '260106NOVINHA'], 'a que voltou ao normal sai; a velha fica; a que foi devolvida agora entra');
    /* a tela: a mais nova primeiro, com a devolução daquele pedido */
    fs.writeFileSync(path.join(M.pasta, '_shopee_devolucoes.json'), JSON.stringify({ devolucoes: { r1: { return_sn: 'r1', order_sn: '260103PARCIAL', status: 'ACCEPTED', refund_amount: 30, devolucao_parcial: true, criado_em: 1780000000, motivo_texto: 'texto do comprador', itens: [{ sku: 'X', qtd: 1, devolvido: 30, nome: 'n' }] }, r2: { return_sn: 'r2', order_sn: null } } }));
    const T = V.paraTela({ CACHE_DIR: M.pasta, readJson }); assert.deepStrictEqual(T.vendas.map((v) => [v.pedido, v.tipo, v.devolucoes.length]), [['260106NOVINHA', 'desfeita', 0], ['260104CANCELA', 'cancelada', 0], ['260099NAOFECH', 'nao_fecha', 0], ['260103PARCIAL', 'parcial', 1], ['260102INTEIRA', 'desfeita', 0]]);
    assert.deepStrictEqual(T.vendas[3].devolucoes[0], { situacao: 'ACCEPTED', valor: 30, parcial: true, ajustado: false, aberta_em: 1780000000, pecas: [{ sku: 'X', qtd: 1, devolvido: 30 }] }); assert.ok(T.inteira && !/incompleta/.test(T.leia) && !JSON.stringify(T).includes('texto do comprador'));
    assert.deepStrictEqual(T.resumo, { desfeita: 2, parcial: 1, cancelada: 1, nao_fecha: 1 }); }

  /* ═══ C ═══ */
  { /* cai no meio: guarda o que leu, não anda por cima do buraco e continua dali */
    const M = mundo('good', [...normais(50, 0, 90), ...normais(50, 200, 80), ...normais(50, 400, 70), { sn: '260107INTEIRA', dia: dia(60), renda: renda({ seller_return_refund: -100 }) }], { cair: (q, sns, n) => n === 2 });
    const t = await M.peca.rodar(); assert.ok(/^PARCIAL: 101 de 151 /.test(t) && /parei: a Shopee não respondeu os repasses \(502\)$/.test(t), t);
    assert.deepStrictEqual([M.peca.jaRodou(), M.guardado().proximo, M.guardado().ok_em], [false, dia(90), undefined], 'a marca fica antes do buraco'); assert.ok(M.guardado().vendas['260107INTEIRA'], 'o que leu depois do buraco vale');
    assert.ok(/AINDA NÃO TERMINOU/.test(V.paraTela({ CACHE_DIR: M.pasta, readJson }).leia));
    M.cair = () => false; M.pedidos.length = 0; const t2 = await M.peca.rodar(); assert.ok(/^151 de 151/.test(t2) && M.peca.jaRodou(), t2); }
  { /* fora do ar: três seguidas e para */
    const M = mundo('good', normais(50, 0, 90).concat(...[1, 2, 3, 4, 5].map((k) => normais(50, k * 100, 80))), { cair: () => true });
    const t = await M.peca.rodar(); assert.ok(/^PARCIAL: 0 de 300/.test(t), t); assert.strictEqual(M.pedidos.length, 3, 'não insiste'); assert.strictEqual(M.guardado().inteira, false); }
  { /* o reinício no meio: continua do dia em que parou, sem ler o ano de novo */
    const M = mundo('good', [300, 200, 90].flatMap((d, k) => normais(50, k * 100, d)), { cair: (q, s, n) => n > 2 }); await M.peca.rodar(); assert.strictEqual(M.guardado().proximo, dia(200));
    M.cair = () => false; const t = await M.peca.rodar(); assert.ok(/^100 de 100/.test(t) && M.peca.jaRodou(), t); assert.strictEqual(M.guardado().desde, dia(400), 'a lista vale desde o começo do ano, não de onde continuou'); }
  { /* a situação que não veio: não vira normal, e a lista não termina */
    const M = mundo('good', [{ sn: '260108SEMREPA', dia: dia(5) }], { cair: (q) => q === 'margem-pedidos' }); const t = await M.peca.rodar(); assert.ok(/^PARCIAL: 0 de 1 .*situação dos pedidos/.test(t), t); assert.strictEqual(M.peca.jaRodou(), false);
    /* o lote calou sobre a venda, e a pergunta dela mostrou que está normal */
    const N = mundo('good', [{ sn: '260109CALADAX', dia: dia(5), renda: renda({}) }, { sn: '260110CALADAX', dia: dia(5), renda: renda({}), situacao: 'CANCELLED' }], { calar: ['260109CALADAX', '260110CALADAX'] }); await N.peca.rodar(); assert.deepStrictEqual(Object.keys(N.guardado().vendas), ['260110CALADAX'], 'a cancelada fica, mesmo com o repasse normal'); }
  { /* a Shopee respondeu, e não disse nada da venda: não é "sem repasse", e ela é perguntada de novo mesmo sendo velha (Codex #2673) */
    const velha = '260113SUMIDAX', emAberto = '260114ABERTAX', M = mundo('good', [{ sn: velha, dia: dia(300) }, { sn: emAberto, dia: dia(290), situacao: 'SHIPPED' }, { sn: '260115CANCELA', dia: dia(280), situacao: 'CANCELLED' }, { sn: '260116REPASSE', dia: dia(270), renda: renda({ seller_return_refund: -100 }) }, ...normais(1, 0, 3)], { mudas: [velha, '260116REPASSE'] });
    const t = await M.peca.rodar(); assert.ok(/1 sem repasse · 1 sem resposta da Shopee/.test(t) && M.peca.jaRodou(), t); let G = M.guardado(); assert.deepStrictEqual([V.classificar(G.vendas[velha]), G.vendas[velha].tentativas, G.vendas['260115CANCELA'].tentativas], ['sem_resposta', 1, undefined]);
    assert.ok(/não dá pra afirmar nada dela/.test(V.paraTela({ CACHE_DIR: M.pasta, readJson }).leia));
    M.pedidos.length = 0; const t2 = await M.peca.rodar(); assert.ok(/ · 3 antiga\(s\) em aberto perguntada\(s\) de novo$/.test(t2), t2); assert.deepStrictEqual(M.pedidos[0][1], [velha, emAberto, '260116REPASSE', sn(0)], 'as em aberto voltam; a cancelada, não'); assert.strictEqual(M.guardado().vendas[velha].tentativas, 2);
    M.mudas.clear(); M.vendas[0].renda = renda({}); M.vendas[1].situacao = 'CANCELLED'; await M.peca.rodar(); G = M.guardado(); assert.deepStrictEqual([G.vendas[velha], G.vendas[emAberto].situacao, G.vendas['260116REPASSE'].situacao, G.vendas['260116REPASSE'].tentativas], [undefined, 'CANCELLED', 'COMPLETED', undefined], 'quando ela responde, vale a resposta');
    M.pedidos.length = 0; await M.peca.rodar(); assert.deepStrictEqual(M.pedidos[0][1], [sn(0)], 'terminadas, não voltam mais');
    /* e não pergunta pra sempre */
    const N = mundo('good', [{ sn: velha, dia: dia(300) }], { mudas: [velha] }); for (let i = 0; i < 31; i++) await N.peca.rodar(); N.pedidos.length = 0; await N.peca.rodar(); assert.deepStrictEqual([N.pedidos.length, V.classificar(N.guardado().vendas[velha])], [0, 'sem_resposta']); }
  { /* a em aberto não puxa pra trás a marca de onde a primeira rodada continua */
    const somem = Array.from({ length: 60 }, (_, k) => sn(700 + k)), M = mundo('good', [...somem.map((x) => ({ sn: x, dia: dia(300) })), ...[290, 280, 270, 260].flatMap((d, k) => normais(50, k * 100, d))], { mudas: somem, cair: (q, s) => s.includes(sn(200)) });
    await M.peca.rodar(); const antes = M.guardado().proximo; assert.strictEqual(antes, dia(280));
    M.cair = (q, s) => !somem.includes(s[0]) || s.includes(sn(100)); await M.peca.rodar(); assert.strictEqual(M.guardado().proximo, antes); }
  { const M = mundo('good', [], { semHistorico: true }); await assert.rejects(() => M.peca.rodar(), /não li o histórico \(503\)/); assert.strictEqual(M.guardado(), null); }
  { /* o tempo acabou: PARCIAL, e continua do dia em que parou */
    const M = mundo('amb', [...normais(50, 0, 90), ...normais(50, 200, 80)]); const real = Date.now; let passou = 0; Date.now = () => real() + (M.pedidos.length ? passou : 0); passou = 26 * 60000;
    let r; try { r = await M.peca.conferir(); } finally { Date.now = real; } assert.deepStrictEqual([r.conferidas, r.parou, M.guardado().proximo, M.peca.jaRodou()], [50, 'o tempo desta rodada acabou', dia(90), false]); }
  { /* duas ao mesmo tempo */ const M = mundo('amb', normais(2, 0, 5)); const [a, b] = await Promise.all([M.peca.rodar(), M.peca.rodar()]); assert.ok(/^2 de 2/.test(a) && /^PULADO/.test(b), a + ' | ' + b); }
  { /* arquivo de outra regra, ou estragado: lê o ano de novo */ const M = mundo('amb', normais(1, 0, 5)); await M.peca.rodar(); for (const torto of ['{', JSON.stringify(Object.assign(M.guardado(), { regra: 0 })), 'null']) { fs.writeFileSync(V.arquivo(M.pasta), torto); assert.strictEqual(M.peca.jaRodou(), false); } await M.peca.rodar(); assert.strictEqual(M.peca.jaRodou(), true); }
  { /* mais de mil linhas no histórico */ const M = mundo('amb', [{ sn: '260111MUITASL', dia: dia(3), linhas: 1500, renda: renda({}) }, { sn: '260112MUITASL', dia: dia(2), renda: renda({}) }]); const r = await M.peca.conferir(); assert.deepStrictEqual([r.vendas, M.leituras.length], [2, 2]); }

  /* ═══ D ═══ */
  process.env.ROTINAS_DEPLOY_FILE = path.join(dir, 'rotinas.json'); V._limpar();
  { const M = mundo('amb', normais(1, 0, 5)), N = mundo('good', normais(1, 0, 5), { semHistorico: true }); V.registrar(M.peca); V.registrar(N.peca); const f = await V.depoisDoDeploy(); assert.ok(/^1 de 1/.test(f.amb) && /^erro: não li o histórico/.test(f.good)); assert.deepStrictEqual(Object.keys(await V.depoisDoDeploy()), ['good'], 'a que terminou não volta'); V._limpar(); }
  const fonte = (a) => fs.readFileSync(path.join(RAIZ, a), 'utf8');
  assert.ok(/agendas\.depoisDe\('depois-do-deploy\.vendas-desfeitas-da-shopee', 2 \* 60000, \(\) => require\('\.\/lib\/shopee-vendas-desfeitas'\)\.depoisDoDeploy\(\)/.test(fonte('index.js')));
  assert.ok(/await etapa\('vendas desfeitas da Shopee', \(\) => ctx\.desfeitasShopee\.rodar\(\)\)/.test(fonte('lib/checkout/noturna-empresa.js')));
  { /* a rota, com o handler de produção de cada empresa: só com a chave, e só o que está guardado */
    const antes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'chave-do-teste-desfeitas'; const pasta = fs.mkdtempSync(path.join(dir, 'rota-')); let rede = 0;
    const S = require('../lib/checkout/shopee-empresa').criarShopeeDaEmpresa({ base: { json: (res, st, c) => { res.st = st; res.c = c; }, ehAdmin: () => false, CONFERIDOS_FILE: path.join(pasta, 'c.json'), CACHE_DIR: pasta, readJson, writeJson: () => { throw new Error('gravou'); } }, prefixo: '/x', shopee: () => ({ url: 'http://nada', key: 'k', loja: 'good' }), fetch: async () => { rede++; throw new Error('foi à rede'); } });
    const h = S.rotasShopee({ validarSessao: () => null }), pede = async (cab) => { const res = {}; assert.strictEqual(await h({ method: 'GET', headers: cab }, res, new URL('http://x/x/shopee/vendas-desfeitas')), true); return res; };
    assert.strictEqual((await pede({})).st, 404); const r = await pede({ 'x-admin-key': 'chave-do-teste-desfeitas' }); assert.deepStrictEqual([r.st, r.c.ok, r.c.inteira, r.c.vendas, rede], [200, true, false, [], 0]);
    if (antes === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = antes; }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('✓ teste-shopee-vendas-desfeitas: o que foi devolvido, cancelado ou ficou sem repasse, venda por venda e no centavo, sem dado de quem comprou e sem mudar número nenhum');
})().catch((e) => { console.error(e); process.exit(1); });
