'use strict';
/* scripts/teste-shopee-vendas-desfeitas.js — AS VENDAS DESFEITAS DA SHOPEE (31/12/2026, lib/shopee-vendas-desfeitas), com o código de produção e uma Shopee de mentira.
   O caso: mais de cem vendas devolvidas da AMBTotal seguiam no dashboard como venda cheia. Primeiro a prova, venda por venda; depois a conta (o dono: "Dashboard faz sair no dia então"). Números e pedidos inventados.
     A  o repasse de cada venda vira as contas dela, no centavo; o que é devolvida inteira, em parte, cancelada, sem repasse; nada de quem comprou é guardado;
     B  a primeira rodada lê o ano, continua de onde parou, e não diz que terminou se ficou venda pra trás; as seguintes leem só os últimos 75 dias;
     C  Shopee fora do ar: para, guarda o que leu, diz PARCIAL; a venda que não veio não vira normal; a que voltou ao normal sai da lista;
     E  a conta: a devolvida inteira e a cancelada saem do histórico da empresa no dia da venda, com a marca antes; a que voltou a valer volta; falha no meio não perde venda;
     F  o que o repasse não diz: a cancelada que vem com repasse normal, e a devolvida depois de paga (o dinheiro sai da carteira);
     D  ligada nas três empresas: a madrugada, o deploy, a rota (só com a chave) e a tela do conector. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const V = require('../lib/shopee-vendas-desfeitas');
const RAIZ = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desf-'));
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const AGORA = Date.parse('2026-12-31T23:00:00Z'), dia = (n) => new Date(AGORA - n * 86400000).toISOString().slice(0, 10);

/* o order_income de mentira, no formato que a Shopee manda (lido em 31/12): os produtos são só o que ficou com o comprador, e o repasse = produtos + frete do comprador − tarifa + frete − frete da volta */
const renda = (x) => { const o = Object.assign({ order_discounted_price: 100, net_commission_fee: 15, net_service_fee: 5, buyer_paid_shipping_fee: 0, final_shipping_fee: 0, seller_return_refund: 0 }, x);
  if (o.escrow_amount === undefined) o.escrow_amount = Math.round((o.order_discounted_price + o.buyer_paid_shipping_fee - o.net_commission_fee - o.net_service_fee - (o.shipping_seller_protection_fee_amount || 0) + (o.frete_nao_cobrado ? 0 : o.final_shipping_fee) - Math.abs(o.reverse_shipping_fee || 0)) * 100) / 100; delete o.frete_nao_cobrado; return o; };
/* a devolvida inteira: os produtos zerados, sem comissão */
const volta = (x) => renda(Object.assign({ order_discounted_price: 0, order_original_price: 100, net_commission_fee: 0, net_service_fee: 0, seller_return_refund: -100 }, x));

/* ═══ A ═══ */
{ const r = V.lerRepasse(renda({})); assert.deepStrictEqual(r, { produtos: 100, tarifa: 20, frete: 0, ads: 0, recebido: 80, devolvido: 0, sobra: 0 });
  assert.deepStrictEqual(V.lerRepasse(volta({ shipping_seller_protection_fee_amount: 0.49 })), { produtos: 0, tarifa: 0.49, frete: 0, ads: 0, recebido: -0.49, devolvido: 100, sobra: 0 }, 'a devolvida inteira: os produtos vêm zerados, e a conta fecha');
  const vv = (x) => { const q = V.lerRepasse(volta(x)); return [q.recebido, q.sobra]; };
  assert.deepStrictEqual([vv({ final_shipping_fee: -22.04, reverse_shipping_fee: 15 }), vv({ reverse_shipping_fee: 10 }), vv({ final_shipping_fee: -18.5, frete_nao_cobrado: true }), vv({ reverse_shipping_fee: 10, escrow_amount: -25 })], [[-37.04, 0], [-10, 0], [0, 0], [-25, 15]], 'o frete da ida e o da volta; o da ida que a Shopee informou e não cobrou; e a que não fecha aparece');
  assert.deepStrictEqual(V.lerRepasse(renda({ order_discounted_price: 70, seller_return_refund: -30, reverse_shipping_fee: 10 })), { produtos: 70, tarifa: 20, frete: 0, ads: 0, recebido: 40, devolvido: 30, sobra: 0 }, 'a parcial: os produtos já são só os que ficaram');
  assert.strictEqual(V.lerRepasse(null), null);
  const tipo = (situacao, x) => V.classificar({ situacao, repasse: x ? V.lerRepasse(renda(x)) : null });
  const tv = (situacao, x) => V.classificar({ situacao, repasse: V.lerRepasse(volta(x || {})) });
  assert.deepStrictEqual([tv('COMPLETED'), tv('COMPLETED', { seller_return_refund: 100 }), tv('COMPLETED', { reverse_shipping_fee: 10 }), tv(null), tv('COMPLETED', { escrow_amount: 30 }), tipo('COMPLETED', { order_discounted_price: 50, seller_return_refund: -50 }), tipo('COMPLETED', { seller_return_refund: -30 }), tipo('CANCELLED', null), tipo('CANCELLED', {}), tipo('IN_CANCEL', null), tipo('COMPLETED', null), tipo('COMPLETED', { escrow_amount: 50 })],
    ['desfeita', 'desfeita', 'desfeita', 'desfeita', 'nao_fecha', 'parcial', 'parcial', 'cancelada', 'cancelada', 'sem_repasse', 'sem_repasse', 'nao_fecha'], 'metade devolvida tem os produtos iguais ao devolvido, e é parcial; sem produto e com dinheiro pra loja, não dá pra dizer que voltou tudo');
  assert.deepStrictEqual([V.custoDe({ repasse: { recebido: -22.5 }, motoboy: 9 }), V.custoDe({ repasse: { recebido: 0 } }), V.custoDe({ repasse: null }), V.custoDe({ repasse: { recebido: 5 }, motoboy: 9 })], [31.5, 0, 0, 4], 'o que a loja perdeu: o que a Shopee cobrou e o motoboy');
  assert.deepStrictEqual([tipo(null, null), V.classificar(null), V.classificar({})], ['sem_resposta', 'sem_resposta', 'sem_resposta'], 'sem repasse e sem situação = ninguém disse nada dela');
  const n = V.numerosDe({ escrow_amount: 10.5, zero: 0, buyer_user_name: '5511988887777', buyer_user_id: 998877, texto: 'x', codigo_do_parcelamento: '40302010', seller_product_rebate: { amount: 3, nada: 0, commission_fee_offset: 2 }, buyer_info: { name_code: 7, total: 4 }, items: [{ a: 1 }], order_adjustment: [{ amount: -2.5, adjustment_reason: 'Correção de frete', order_sn: 'X' }, null], torto: NaN });
  assert.deepStrictEqual(n, { escrow_amount: 10.5, 'seller_product_rebate.amount': 3, 'seller_product_rebate.commission_fee_offset': 2, 'buyer_info.total': 4, ajustes: [{ valor: -2.5, motivo: 'Correção de frete' }] }, 'só número, nada de quem comprou');
  assert.deepStrictEqual([V.numerosDe(null), V.numerosDe({ a: 1 })], [{}, { a: 1 }]); }

/* ═══ a Shopee e o histórico de mentira ═══ */
function mundo(empresa, vendas, op) {
  const o = op || {}, pasta = fs.mkdtempSync(path.join(dir, empresa + '-')), pedidos = [], leituras = [], M = { pedidos, leituras, pasta, vendas, banco: [], escritas: [], marcas: [], cair: o.cair || (() => false), calar: new Set(o.calar || []), mudas: new Set(o.mudas || []), relogio: AGORA, motoboy: 9 };
  /* o banco: cada venda nova vira as linhas dela; o rótulo (`empresa`) só muda por PATCH */
  const postas = new Set(), por = () => { for (const v of M.vendas) if (!postas.has(v.sn)) { postas.add(v.sn); for (let i = 0; i < (v.linhas || 1); i++) M.banco.push({ id: M.banco.length + 1, empresa: v.rotulo || empresa, canal: 'shopee', numero_loja: v.sn, data_venda: v.dia, valor_nota: 50, custo: 20 }); } };
  const acha = (q) => { por(); const emp = /empresa=(?:in\.\(([^)]*)\)|eq\.([^&]*))/.exec(q), l = (emp[1] || emp[2]).split(',').map(decodeURIComponent), sns = /numero_loja=in\.\(([^)]*)\)/.exec(q), quais = sns && sns[1].split(','); assert.ok(l.every((e) => e === empresa || e.startsWith(empresa + '~')) && q.includes('canal=eq.shopee'), 'só esta empresa, só a Shopee: ' + q);
    return M.banco.filter((x) => l.includes(x.empresa) && (!quais || quais.includes(x.numero_loja))); };
  M.onde = () => { por(); const r = {}; for (const x of M.banco) (r[x.empresa] = r[x.empresa] || new Set()).add(x.numero_loja); return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, [...v].sort()])); };
  M.peca = V.criar({ empresa, CACHE_DIR: pasta, readJson, pausa: 0, agora: () => M.relogio, coletarAno: o.coletarAno, motoboy: () => M.motoboy,
    marcas: o.semMarcas ? undefined : { marcar: (l, t) => { if (M.marcaCai) throw new Error('disco cheio'); M.escritas.push(['marcar', [...l], t]); }, desmarcar: (l) => { if (M.desmarcaCai) throw new Error('disco cheio'); M.escritas.push(['desmarcar', [...l]]); }, limparCache: () => M.escritas.push(['cache']) },
    supaReq: async (e, metodo, q, corpo) => { assert.strictEqual(e, empresa); if (o.semHistorico) return { ok: false, status: 503 };
      if (metodo !== 'GET') { const l = acha(q); assert.ok(/numero_loja=in\./.test(q), 'nunca mexe na empresa inteira'); M.escritas.push([metodo, l.map((x) => x.numero_loja)]); if (M.escritaCai && M.escritaCai(metodo)) return { ok: false, status: 400, body: '{"code":"23514","message":"linha"}' };
        if (metodo === 'DELETE') { M.banco = M.banco.filter((x) => !l.includes(x)); return { ok: true, body: '' }; }
        assert.strictEqual(metodo, 'PATCH'); assert.deepStrictEqual(Object.keys(corpo), ['empresa']); for (const x of l) Object.assign(x, corpo); return { ok: true, body: JSON.stringify(l) }; }
      if (!/data_venda=gte/.test(q)) return { ok: true, body: JSON.stringify(acha(q)) };
      leituras.push(q); const de = /gte\.([\d-]+)/.exec(q)[1], ate = /lte\.([\d-]+)/.exec(q)[1], off = Number(/offset=(\d+)/.exec(q)[1]); const l = acha(q).filter((v) => v.data_venda >= de && v.data_venda <= ate).concat({ empresa, numero_loja: '', data_venda: de }, { empresa, numero_loja: '123', data_venda: de });
      return { ok: true, body: JSON.stringify(l.slice(off, off + 1000)) }; },
    pedirAoSync: async (oQue, p) => {
      const doDetalhe = oQue === 'shopee-raw', sns = doDetalhe ? /order_sn_list=([^&]*)/.exec(p.q)[1].split(',') : String(p.sns || p.order_sns).split(','); if (doDetalhe) assert.ok(p.caminho === '/api/v2/order/get_order_detail' && /response_optional_fields=order_status,shipping_carrier$/.test(p.q));
      pedidos.push([doDetalhe ? 'situacao' : oQue, sns]); if (M.cair(doDetalhe ? 'situacao' : oQue, sns, pedidos.filter((x) => x[0] === 'escrow-lote').length)) return { ok: false, status: 502 };
      const de = (sn) => M.vendas.find((v) => v.sn === sn);
      if (oQue === 'escrow-lote') { assert.ok(sns.length <= 50); return { ok: true, dados: { ok: true, resposta: { response: sns.filter((s) => !M.calar.has(s) && de(s).renda).map((s) => ({ escrow_detail: { order_sn: s, order_income: Object.assign({ buyer_user_name: 'fulana.' + s }, de(s).renda) } })) } } }; }
      assert.ok(sns.length <= (doDetalhe ? 50 : 20)); if (doDetalhe) return { ok: true, dados: { ok: true, resposta: { response: { order_list: sns.filter((s) => !M.mudas.has(s)).map((s) => ({ order_sn: s, order_status: de(s).situacao || 'COMPLETED', shipping_carrier: de(s).entrega || 'Shopee Xpress', buyer_user_id: 1 })) } } } };
      assert.strictEqual(oQue, 'margem-pedidos'); return { ok: true, dados: { ok: true, pedidos: sns.filter((s) => !M.mudas.has(s)).map((s) => ({ order_sn: s, order_status: de(s).situacao || 'COMPLETED', escrow: de(s).renda || null })) } };
    } });
  M.guardado = () => readJson(V.arquivo(pasta), null); return M;
}
const sn = (n) => '261' + String(100 + n).slice(-3) + 'ABC' + String(100000 + n).slice(1);
const normais = (n, base, d) => Array.from({ length: n }, (_, i) => ({ sn: sn(base + i), dia: dia(d), renda: renda({}) }));

(async () => {
  /* ═══ B ═══ */
  { let voltou = 0; const M = mundo('amb', [], { coletarAno: async () => { voltou++; return voltou === 1 ? { devolucoes: { pulou: 'o ano já foi lido' }, carteira: { novas: 7, desde: '2026-02-10T12:00:00.000Z', parou: 'recusou' } } : { devolucoes: { pulou: 'x' }, carteira: { pulou: 'y' } }; } });
    M.vendas = [...normais(60, 0, 300), { sn: 'A60101DEVOLVI', dia: dia(290), renda: renda({}) }, { sn: '260102INTEIRA', dia: dia(280), linhas: 3, renda: volta({ shipping_seller_protection_fee_amount: 0.49 }) },
      { sn: '260103PARCIAL', dia: dia(200), renda: renda({ seller_return_refund: -30 }) }, { sn: '260104CANCELA', dia: dia(100), situacao: 'CANCELLED' }, { sn: '260105SEMREPA', dia: dia(10), situacao: 'SHIPPED' }, { sn: '260106NOVINHA', dia: dia(0), renda: renda({}) }, { sn: '260099NAOFECH', dia: dia(150), renda: renda({ escrow_amount: 79.9 }) }];
    assert.strictEqual(M.peca.jaRodou(), false);
    const t = await M.peca.rodar();
    assert.strictEqual(t, '66 de 66 venda(s) da Shopee conferida(s) desde 26/11/2025 · guardadas: 1 cancelada(s) · 1 devolvida(s) inteira(s) · 1 devolvida(s) em parte · 1 sem repasse · 1 com a conta que não fecha · 2 saíram do faturamento e do lucro · carteira até 10/02/2026 (7 nova(s)), parou: recusou', t);
    assert.deepStrictEqual([voltou, M.peca.jaRodou()], [1, true]);
    const G = M.guardado(); assert.deepStrictEqual(Object.keys(G.vendas).sort(), ['260099NAOFECH', '260102INTEIRA', '260103PARCIAL', '260104CANCELA', '260105SEMREPA'], 'as normais não são guardadas');
    assert.deepStrictEqual([G.vendas['260102INTEIRA'].dia, G.vendas['260102INTEIRA'].situacao, G.vendas['260102INTEIRA'].repasse.recebido, G.vendas['260104CANCELA'].repasse, G.inteira, G.proximo], [dia(280), 'COMPLETED', -0.49, null, true, null]);
    assert.ok(!/fulana/.test(fs.readFileSync(V.arquivo(M.pasta), 'utf8')), 'o nome de quem comprou não vai pro disco');
    assert.deepStrictEqual(M.pedidos.map(([q, l]) => q + l.length), ['escrow-lote50', 'situacao50', 'escrow-lote16', 'situacao16', 'margem-pedidos2'], 'a situação de todas, de cinquenta em cinquenta, e o repasse de uma em uma só do que o lote não trouxe');
    /* as noites seguintes: a janela curta, e o que mudou nela */
    M.pedidos.length = 0; M.vendas.find((v) => v.sn === '260105SEMREPA').renda = renda({});
    M.vendas.find((v) => v.sn === '260106NOVINHA').renda = volta();
    const t2 = await M.peca.rodar(); assert.ok(/^6 de 6 venda\(s\).* · 4 mais antiga\(s\) perguntada\(s\) de novo/.test(t2), t2); assert.ok(voltou === 2 && !/carteira/.test(t2), 'perguntada toda rodada (quem decide se já leu é ela), e sem nada novo não se diz nada');
    assert.deepStrictEqual(Object.keys(M.guardado().vendas).sort(), ['260099NAOFECH', '260102INTEIRA', '260103PARCIAL', '260104CANCELA', '260106NOVINHA'], 'a que voltou ao normal sai; a velha fica; a que foi devolvida agora entra');
    /* a tela: a mais nova primeiro, com a devolução daquele pedido */
    fs.writeFileSync(path.join(M.pasta, '_shopee_devolucoes.json'), JSON.stringify({ devolucoes: { r1: { return_sn: 'r1', order_sn: '260103PARCIAL', status: 'ACCEPTED', refund_amount: 30, devolucao_parcial: true, criado_em: 1780000000, motivo_texto: 'texto do comprador', itens: [{ sku: 'X', qtd: 1, devolvido: 30, nome: 'n' }] }, r2: { return_sn: 'r2', order_sn: null } } }));
    const T = V.paraTela({ CACHE_DIR: M.pasta, readJson }); assert.deepStrictEqual(T.vendas.map((v) => [v.pedido, v.tipo, v.devolucoes.length]), [['260106NOVINHA', 'desfeita', 0], ['260104CANCELA', 'cancelada', 0], ['260099NAOFECH', 'nao_fecha', 0], ['260103PARCIAL', 'parcial', 1], ['260102INTEIRA', 'desfeita', 0]]);
    assert.deepStrictEqual(T.vendas[3].devolucoes[0], { situacao: 'ACCEPTED', valor: 30, parcial: true, ajustado: false, aberta_em: 1780000000, pecas: [{ sku: 'X', qtd: 1, devolvido: 30 }] }); assert.ok(T.inteira && !/incompleta/.test(T.leia) && !JSON.stringify(T).includes('texto do comprador'));
    assert.deepStrictEqual(T.resumo, { desfeita: 2, parcial: 1, cancelada: 1, nao_fecha: 1 }); }

  /* ═══ C ═══ */
  { /* cai no meio: guarda o que leu, não anda por cima do buraco e continua dali */
    const M = mundo('good', [...normais(50, 0, 90), ...normais(50, 200, 80), ...normais(50, 400, 70), { sn: '260107INTEIRA', dia: dia(60), renda: volta() }], { cair: (q, sns, n) => q === 'escrow-lote' && n === 2 });
    const t = await M.peca.rodar(); assert.ok(/^PARCIAL: 101 de 151 /.test(t) && /parei: a Shopee não respondeu os repasses \(502\)$/.test(t), t);
    assert.deepStrictEqual([M.peca.jaRodou(), M.guardado().proximo, M.guardado().ok_em], [false, dia(90), undefined], 'a marca fica antes do buraco'); assert.ok(M.guardado().vendas['260107INTEIRA'], 'o que leu depois do buraco vale');
    assert.ok(/AINDA NÃO TERMINOU/.test(V.paraTela({ CACHE_DIR: M.pasta, readJson }).leia));
    M.cair = () => false; M.pedidos.length = 0; const t2 = await M.peca.rodar(); assert.ok(/^151 de 151/.test(t2) && M.peca.jaRodou(), t2); }
  { /* fora do ar: três seguidas e para */
    const M = mundo('good', normais(50, 0, 90).concat(...[1, 2, 3, 4, 5].map((k) => normais(50, k * 100, 80))), { cair: () => true });
    const t = await M.peca.rodar(); assert.ok(/^PARCIAL: 0 de 300/.test(t), t); assert.strictEqual(M.pedidos.length, 3, 'não insiste'); assert.strictEqual(M.guardado().inteira, false); }
  { /* o reinício no meio: continua do dia em que parou, sem ler o ano de novo */
    const M = mundo('good', [300, 200, 90].flatMap((d, k) => normais(50, k * 100, d)), { cair: (q, s, n) => q === 'escrow-lote' && n > 2 }); await M.peca.rodar(); assert.strictEqual(M.guardado().proximo, dia(200));
    M.cair = () => false; const t = await M.peca.rodar(); assert.ok(/^100 de 100/.test(t) && M.peca.jaRodou(), t); assert.strictEqual(M.guardado().desde, dia(400), 'a lista vale desde o começo do ano, não de onde continuou'); }
  { /* a situação que não veio: não vira normal, e a lista não termina */
    const M = mundo('good', [{ sn: '260108SEMREPA', dia: dia(5) }], { cair: (q) => q === 'situacao' }); const t = await M.peca.rodar(); assert.ok(/^PARCIAL: 0 de 1 .*situação dos pedidos/.test(t), t); assert.strictEqual(M.peca.jaRodou(), false);
    /* o lote calou sobre a venda, e a pergunta dela mostrou que está normal */
    const N = mundo('good', [{ sn: '260109CALADAX', dia: dia(5), renda: renda({}) }, { sn: '260110CALADAX', dia: dia(5), renda: renda({}), situacao: 'CANCELLED' }], { calar: ['260109CALADAX', '260110CALADAX'] }); await N.peca.rodar(); assert.deepStrictEqual(Object.keys(N.guardado().vendas), ['260110CALADAX'], 'a cancelada fica, mesmo com o repasse normal'); }
  { /* a Shopee respondeu, e não disse nada da venda: não é "sem repasse", e ela é perguntada de novo mesmo sendo velha (Codex #2673) */
    const velha = '260113SUMIDAX', emAberto = '260114ABERTAX', M = mundo('good', [{ sn: velha, dia: dia(300) }, { sn: emAberto, dia: dia(290), situacao: 'SHIPPED' }, { sn: '260115CANCELA', dia: dia(280), situacao: 'CANCELLED' }, { sn: '260116REPASSE', dia: dia(270), renda: volta() }, ...normais(1, 0, 3)], { mudas: [velha, '260116REPASSE'] });
    const t = await M.peca.rodar(); assert.ok(/1 sem repasse · 1 sem resposta da Shopee/.test(t) && M.peca.jaRodou(), t); let G = M.guardado(); assert.deepStrictEqual([V.classificar(G.vendas[velha]), G.vendas[velha].tentativas, G.vendas['260115CANCELA'].tentativas], ['sem_resposta', 1, undefined]);
    assert.ok(/não dá pra afirmar nada dela/.test(V.paraTela({ CACHE_DIR: M.pasta, readJson }).leia));
    M.pedidos.length = 0; const t2 = await M.peca.rodar(); assert.ok(/ · 4 mais antiga\(s\) perguntada\(s\) de novo$/.test(t2), t2); assert.deepStrictEqual(M.pedidos[0][1], [velha, emAberto, '260115CANCELA', '260116REPASSE', sn(0)], 'as guardadas voltam, mesmo fora dos 75 dias'); assert.strictEqual(M.guardado().vendas[velha].tentativas, 2);
    M.mudas.clear(); M.vendas[0].renda = renda({}); M.vendas[1].situacao = 'CANCELLED'; await M.peca.rodar(); G = M.guardado(); assert.deepStrictEqual([G.vendas[velha], G.vendas[emAberto].situacao, G.vendas['260116REPASSE'].situacao, G.vendas['260116REPASSE'].tentativas], [undefined, 'CANCELLED', 'COMPLETED', undefined], 'quando ela responde, vale a resposta');
    M.pedidos.length = 0; await M.peca.rodar(); assert.deepStrictEqual(M.pedidos[0][1], [emAberto, '260115CANCELA', '260116REPASSE', sn(0)], 'a que voltou ao normal saiu da lista'); M.relogio += 131 * 86400000; M.pedidos.length = 0; await M.peca.rodar(); assert.deepStrictEqual(M.pedidos, [], 'depois de 400 dias, ninguém é perguntado mais'); M.relogio -= 131 * 86400000;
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

  /* ═══ E — a conta: o que foi desfeito sai do histórico da empresa, e volta se voltar a valer ═══ */
  { const M = mundo('amb', [{ sn: '261001DEVOLVE', dia: dia(40), linhas: 2, renda: volta({ reverse_shipping_fee: 10 }) }, { sn: '261002ENTREGA', dia: dia(30), renda: volta(), entrega: 'Shopee Entrega Direta' }, { sn: '261003CANCELA', dia: dia(20), situacao: 'CANCELLED', entrega: 'Shopee Entrega Direta' },
      { sn: '261004METADEX', dia: dia(20), renda: renda({ order_discounted_price: 50, seller_return_refund: -50 }) }, { sn: '261005ANDANDO', dia: dia(9), situacao: 'TO_RETURN', renda: volta() }, { sn: '261006NAOFECH', dia: dia(9), renda: renda({ escrow_amount: 70 }) }, { sn: '261007SEMREPA', dia: dia(9), situacao: 'SHIPPED' }, ...normais(3, 0, 5)]);
    const nc = (a, b) => { const x = V.naConta({ CACHE_DIR: M.pasta, readJson }, a, b); return [x.vendas.map((v) => [v.pedido, v.tipo, v.valor, v.custo]), [...x.pedidos]]; };
    assert.deepStrictEqual(nc(), [[], []]); const t = await M.peca.rodar(); assert.ok(/ · 3 saíram do faturamento e do lucro$/.test(t), t);
    const fica = [...normais(3, 0, 5).map((v) => v.sn), '261004METADEX', '261005ANDANDO', '261006NAOFECH', '261007SEMREPA'].sort();
    const fora = { amb: fica, 'amb~devolvida': ['261001DEVOLVE', '261002ENTREGA'], 'amb~cancelada': ['261003CANCELA'] }; assert.deepStrictEqual(M.onde(), fora, 'só a devolvida inteira e a cancelada, com o pedido terminado');
    assert.deepStrictEqual(M.escritas, [['marcar', ['261001DEVOLVE', '261002ENTREGA'], 'Devolvida na Shopee'], ['DELETE', []], ['PATCH', ['261001DEVOLVE', '261001DEVOLVE', '261002ENTREGA']], ['marcar', ['261003CANCELA'], 'Cancelado na Shopee'], ['DELETE', []], ['PATCH', ['261003CANCELA']], ['cache']], 'a marca vem antes de sair: um backfill no meio não a traz de volta');
    const conta = [['261001DEVOLVE', 'desfeita', 100, 10], ['261002ENTREGA', 'desfeita', 50, 9], ['261003CANCELA', 'cancelada', 50, 0]], custos = conta.map((c) => [c[0], c[3]]);
    assert.deepStrictEqual(nc(), [conta, custos], 'o valor das notas que saiu, e o que custou: o frete da volta; o motoboy que a loja pagou; a cancelada não saiu da loja');
    assert.deepStrictEqual(nc(dia(30), dia(30)), [[conta[1]], custos], 'o período é o da venda; a lista de pedidos, não');
    const na = V.paraTela({ CACHE_DIR: M.pasta, readJson }).vendas.find((v) => v.pedido === '261002ENTREGA'); assert.deepStrictEqual([na.fora, na.motoboy, na.entrega, na.custo, na.saiu], ['~devolvida', 9, 'Shopee Entrega Direta', 9, 50]);
    /* a noite seguinte: nada muda, e o cache não é limpo à toa */
    M.escritas.length = 0; const t2 = await M.peca.rodar(); assert.ok(!/saíram|voltaram/.test(t2), t2); assert.deepStrictEqual([M.onde(), M.escritas.map((e) => e[0]), nc()], [fora, ['marcar', 'marcar'], [conta, custos]]);
    /* o backfill trouxe a linha de volta: sai de novo, sem ficar duas vezes */
    M.banco.push({ id: 999, empresa: 'amb', canal: 'shopee', numero_loja: '261001DEVOLVE', data_venda: dia(40), valor_nota: 77 }); await M.peca.rodar(); assert.deepStrictEqual(M.onde(), fora); assert.deepStrictEqual(M.banco.filter((x) => x.numero_loja === '261001DEVOLVE').map((x) => x.valor_nota), [77], 'vale a cópia nova'); assert.strictEqual(nc()[0][0][2], 77);
    /* a Shopee não disse nada desta vez: fica onde está. A que virou parcial e a que voltou a valer, voltam */
    M.vendas[0].renda = renda({ order_discounted_price: 40, seller_return_refund: -60 }); M.vendas[1].renda = renda({}); M.calar.add('261003CANCELA'); M.mudas.add('261003CANCELA'); M.escritas.length = 0;
    const t3 = await M.peca.rodar(); assert.ok(/ · 2 voltaram pra conta$/.test(t3), t3); assert.deepStrictEqual(M.onde(), { amb: fica.concat('261001DEVOLVE', '261002ENTREGA').sort(), 'amb~cancelada': ['261003CANCELA'] });
    assert.deepStrictEqual(M.escritas.filter((e) => /marcar|cache/.test(e[0])), [['desmarcar', ['261001DEVOLVE', '261002ENTREGA']], ['marcar', ['261003CANCELA'], 'Cancelado na Shopee'], ['cache']]); assert.deepStrictEqual(nc(), [[conta[2]], [custos[2]]]);
    const G = M.guardado(); assert.deepStrictEqual([G.vendas['261002ENTREGA'], G.vendas['261001DEVOLVE'].fora, G.vendas['261001DEVOLVE'].saiu, V.classificar(G.vendas['261001DEVOLVE'])], [undefined, undefined, undefined, 'parcial']); }
  { /* da devolvida pra cancelada: muda de rótulo, sem passar pela conta */ const M = mundo('good', [{ sn: '261001MUDARIA', dia: dia(3), renda: volta() }]); await M.peca.rodar(); M.vendas[0].situacao = 'CANCELLED'; await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { 'good~cancelada': ['261001MUDARIA'] }); }
  { /* fora e sem situação: a resposta que não veio não traz ninguém de volta */ const M = mundo('good', [{ sn: '261001CALARIA', dia: dia(3), renda: volta() }]); await M.peca.rodar(); const G = M.guardado(); G.vendas['261001CALARIA'].situacao = null; fs.writeFileSync(V.arquivo(M.pasta), JSON.stringify(G)); M.mudas.add('261001CALARIA'); await M.peca.rodar();
    assert.deepStrictEqual(M.onde(), { 'good~devolvida': ['261001CALARIA'] }); }
  { /* não deu pra marcar: a venda não sai. Não deu pra mudar o banco: também não, e na próxima sai */
    const M = mundo('good', [{ sn: '261001DEVOLVE', dia: dia(3), renda: volta() }]); M.marcaCai = true; await assert.rejects(() => M.peca.rodar(), /disco cheio/); assert.deepStrictEqual([M.onde(), V.naConta({ CACHE_DIR: M.pasta, readJson }).vendas], [{ good: ['261001DEVOLVE'] }, []]);
    M.marcaCai = false; M.escritaCai = (m) => m === 'PATCH'; await assert.rejects(() => M.peca.rodar(), /o histórico não aceitou a mudança \(400 23514\)/); assert.deepStrictEqual([M.onde(), V.naConta({ CACHE_DIR: M.pasta, readJson }).vendas], [{ good: ['261001DEVOLVE'] }, []]);
    M.escritaCai = null; await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { 'good~devolvida': ['261001DEVOLVE'] });
    /* o arquivo se perdeu: quem manda é o rótulo do banco, e a que voltou a valer nesse meio volta */
    M.vendas.push({ sn: '261002VOLTOUX', dia: dia(200), rotulo: 'good~devolvida', renda: renda({}) }); fs.writeFileSync(V.arquivo(M.pasta), '{'); await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { good: ['261002VOLTOUX'], 'good~devolvida': ['261001DEVOLVE'] }); assert.deepStrictEqual(V.naConta({ CACHE_DIR: M.pasta, readJson }).vendas.map((v) => [v.pedido, v.valor]), [['261001DEVOLVE', 50]]); }
  { /* ganhou a marca, a saída não terminou, e a Shopee a mostrou normal: a marca sai (Codex #2676) */
    for (const nova of [renda({}), renda({ order_discounted_price: 50, seller_return_refund: -50 })]) { const M = mundo('good', [{ sn: '261001PENDENT', dia: dia(3), renda: volta() }]); M.escritaCai = (m) => m === 'PATCH'; await assert.rejects(() => M.peca.rodar(), /400/); const G = M.guardado().vendas['261001PENDENT']; assert.deepStrictEqual([G.marcada, G.fora, V.naConta({ CACHE_DIR: M.pasta, readJson }).pedidos.size], ['~devolvida', undefined, 0]);
      M.escritaCai = null; M.vendas[0].renda = nova; M.escritas.length = 0; await M.peca.rodar(); assert.deepStrictEqual(M.escritas, [['desmarcar', ['261001PENDENT']], ['cache']]); assert.deepStrictEqual(M.onde(), { good: ['261001PENDENT'] }); const D = M.guardado().vendas['261001PENDENT']; assert.ok(!D || (D.marcada === undefined && V.classificar(D) === 'parcial')); } }
  { /* a marca que nem chegou a ser gravada: fica escrito que ela pode ter sido, e sai do mesmo jeito */ const M = mundo('good', [{ sn: '261001PENDENT', dia: dia(3), renda: volta() }]); M.marcaCai = true; await assert.rejects(() => M.peca.rodar(), /disco cheio/); assert.strictEqual(M.guardado().vendas['261001PENDENT'].marcada, '~devolvida'); M.marcaCai = false; await M.peca.rodar(); const G = M.guardado().vendas['261001PENDENT']; assert.deepStrictEqual([G.fora, G.marcada], ['~devolvida', undefined]); }
  { /* a devolução desfeita meses depois: a que saiu é perguntada de novo, fora dos 75 dias (Codex #2676) */
    const M = mundo('good', [{ sn: '261001ANTIGAX', dia: dia(100), renda: volta() }]); await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { 'good~devolvida': ['261001ANTIGAX'] }); M.relogio += 86400000; M.vendas[0].renda = renda({}); const t = await M.peca.rodar(); assert.ok(/ · 1 voltaram pra conta/.test(t), t); assert.deepStrictEqual(M.onde(), { good: ['261001ANTIGAX'] }); }
  { /* caiu no segundo lote: o primeiro já saiu, e a tela não fica com o número velho */ const M = mundo('good', Array.from({ length: 60 }, (_, i) => ({ sn: sn(i), dia: dia(4), renda: volta() }))); let n = 0; M.escritaCai = (m) => m === 'PATCH' && ++n === 2; await assert.rejects(() => M.peca.rodar(), /400/); assert.deepStrictEqual([M.onde()['good~devolvida'].length, M.escritas.pop()], [50, ['cache']]); }
  { /* a volta que parou no meio: a linha já voltou e a marca não saiu. Na próxima, a marca sai (Codex #2676) */
    const M = mundo('good', [{ sn: '261001VOLTOUX', dia: dia(3), renda: volta() }]); await M.peca.rodar(); M.vendas[0].renda = renda({}); M.desmarcaCai = true; await assert.rejects(() => M.peca.rodar(), /disco cheio/); assert.deepStrictEqual(M.onde(), { good: ['261001VOLTOUX'] });
    M.desmarcaCai = false; M.escritas.length = 0; const t = await M.peca.rodar(); assert.ok(/ · 1 voltaram pra conta/.test(t), t); assert.deepStrictEqual([M.escritas, M.guardado().vendas, M.banco.length], [[['desmarcar', ['261001VOLTOUX']], ['cache']], {}, 1]); }
  { /* o repasse que não veio desta vez não zera o que a venda custou, nem o motoboy que mudou de preço depois (Codex #2676) */
    const M = mundo('good', [{ sn: '261001CALARIA', dia: dia(3), renda: volta({ reverse_shipping_fee: 10 }), entrega: 'Entrega Direta' }]); await M.peca.rodar(); const antes = M.guardado().vendas['261001CALARIA']; assert.strictEqual(V.custoDe(antes), 19); M.motoboy = 12; M.relogio += 86400000;
    M.calar.add('261001CALARIA'); M.vendas[0].renda = null; await M.peca.rodar(); assert.deepStrictEqual(M.guardado().vendas['261001CALARIA'], antes); assert.deepStrictEqual(M.onde(), { 'good~devolvida': ['261001CALARIA'] }); }
  { /* a carteira que não se lê, ou que sumiu, não traz de volta a devolvida depois de paga */
    const M = mundo('good', [{ sn: '261001PAGAXXX', dia: dia(3), renda: renda({}) }]), C = path.join(M.pasta, '_shopee_carteira.json'); fs.writeFileSync(C, JSON.stringify({ transacoes: { a: { tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -80, order_sn: '261001PAGAXXX' } } })); await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { 'good~devolvida': ['261001PAGAXXX'] });
    fs.writeFileSync(C, '{'); await assert.rejects(() => M.peca.rodar(), /não li _shopee_carteira/); fs.writeFileSync(C, JSON.stringify({ transacoes: {} })); await M.peca.rodar(); assert.deepStrictEqual([M.onde(), M.guardado().vendas['261001PAGAXXX'].estorno], [{ 'good~devolvida': ['261001PAGAXXX'] }, 80]);
    /* e o estorno que a Shopee desfez (crédito na carteira) traz */
    fs.writeFileSync(C, JSON.stringify({ transacoes: { a: { tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -80, order_sn: '261001PAGAXXX' }, b: { tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: 80, order_sn: '261001PAGAXXX' } } })); await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { good: ['261001PAGAXXX'] }); }
  { /* sem as marcas da empresa, só a prova */ const M = mundo('good', [{ sn: '261001DEVOLVE', dia: dia(3), renda: volta() }], { semMarcas: true }); await M.peca.rodar(); assert.deepStrictEqual([M.onde(), M.escritas], [{ good: ['261001DEVOLVE'] }, []]); }
  { /* o ano não terminou de ser lido: o que já se sabe vale */ const M = mundo('good', [{ sn: '261001DEVOLVE', dia: dia(300), renda: volta() }, ...normais(60, 0, 200)], { cair: (q, s, n) => q === 'escrow-lote' && n > 1 }); const t = await M.peca.rodar(); assert.ok(/^PARCIAL/.test(t) && / · 1 saíram do faturamento e do lucro · parei/.test(t), t); assert.deepStrictEqual(M.onde()['good~devolvida'], ['261001DEVOLVE']); }
  { /* duas ao mesmo tempo: a segunda não mexe */ const M = mundo('good', [{ sn: '261001DEVOLVE', dia: dia(3), renda: volta() }]); await M.peca.conferir(); const [x, y] = await Promise.all([M.peca.aplicar(), M.peca.aplicar()]); assert.deepStrictEqual([x, y], [{ sairam: 1, voltaram: 0 }, { ocupado: true }]); }
  { /* o lote calou e a pergunta de uma em uma não respondeu: não é "sem repasse" */ const M = mundo('good', [{ sn: '261001CALADAX', dia: dia(3), renda: renda({}) }], { calar: ['261001CALADAX'], cair: (q) => q === 'margem-pedidos' }); const t = await M.peca.rodar(); assert.ok(/^PARCIAL: 0 de 1 .*os repasses que faltavam \(502\)/.test(t), t); assert.deepStrictEqual(M.guardado().vendas, {}); }
  { /* mais de um lote de cinquenta */ const M = mundo('good', Array.from({ length: 120 }, (_, i) => ({ sn: sn(i), dia: dia(4), renda: volta() }))); const t = await M.peca.rodar(); assert.ok(/120 saíram/.test(t), t); assert.strictEqual(M.onde()['good~devolvida'].length, 120); assert.ok(M.escritas.filter((e) => e[0] === 'PATCH').every((e) => e[1].length <= 50)); }
  assert.deepStrictEqual([V.empresasDe('amb'), V.filtroDe(['amb']), V.comDevolvidas('amb'), V.situacaoDaLinha('amb', 'amb'), V.situacaoDaLinha('amb', 'amb~devolvida'), V.situacaoDaLinha('amb', 'amb~cancelada'), V.situacaoDaLinha('amb', 'good~devolvida')], [['amb', 'amb~devolvida', 'amb~cancelada'], 'eq.amb', 'in.(amb,amb~devolvida)', null, 'Devolvida na Shopee', 'Cancelado na Shopee', null]);

  /* ═══ F — o que o repasse sozinho não diz: a cancelada com repasse de mentira, e a devolvida depois de paga ═══ */
  { const v = (n, d, x) => Object.assign({ sn: '26100' + n, dia: dia(d), renda: renda({}) }, x), M = mundo('amb', [v('1CANCELA', 30, { situacao: 'CANCELLED' }), v('2CANCCOB', 30, { situacao: 'CANCELLED' }), v('3CANCPAG', 30, { situacao: 'CANCELLED' }), v('4CANCNEG', 30, { situacao: 'CANCELLED', renda: renda({ escrow_amount: -7 }) }),
      v('5TUDOXXX', 30), v('6TUDOFRE', 30, { entrega: 'Entrega Direta' }), v('7PARTEXX', 30), v('8RECEBID', 30), v('9PEDIDOC', 30), v('10ANDAND', 30, { situacao: 'TO_RETURN' }), v('11JANOREP', 30, { renda: volta({ reverse_shipping_fee: 10 }) }), v('12CANCELB', 30, { situacao: 'IN_CANCEL' }), v('13SEMSIT', 30), v('14SEMPRO', 30), ...normais(2, 0, 30)], { mudas: ['2610013SEMSIT'] });
    M.desde = Date.parse(dia(60)) / 1000; const dv = (k, sn, status, em) => ({ [k]: { return_sn: k, order_sn: sn, status, itens: [], criado_em: em || M.desde + 86400 } }), tx = (k, tipo, valor, x) => ({ [k]: Object.assign({ tipo, valor, quando: 1 }, x) }), RR = 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED';
    const carteira = (x) => fs.writeFileSync(path.join(M.pasta, '_shopee_carteira.json'), JSON.stringify({ ok_desde: new Date(M.desde * 1000).toISOString(), transacoes: Object.assign({}, tx('a', 'ESCROW_VERIFIED_MINUS', -3, { order_sn: '261002CANCCOB' }), tx('b', 'ADJUSTMENT_ADD', 20, { order_sn: '261003CANCPAG' }), tx('c', 'ESCROW_VERIFIED_ADD', 80, { order_sn: '261005TUDOXXX' }), tx('d', RR, -80, { refund_sn: 'R5' }), tx('e', RR, -95, { order_sn: '261006TUDOFRE' }), tx('f', RR, -30, { order_sn: '261007PARTEXX' }),
      tx('g', RR, -90, { order_sn: '2610011JANOREP' }), tx('h', 'SPM_DEDUCT', -300, {}), { i: null }, x) }));
    fs.writeFileSync(path.join(M.pasta, '_shopee_devolucoes.json'), JSON.stringify({ devolucoes: Object.assign(dv('R5', '261005TUDOXXX', 'ACCEPTED'), dv('R8', '261008RECEBID', 'ACCEPTED'), dv('R9', '261009PEDIDOC', 'CANCELLED'), dv('R14', '2610014SEMPRO', 'ACCEPTED', M.desde - 1)) })); carteira();
    for (const x of M.vendas) if (!/^26/.test(x.sn) || x.sn.length < 12) throw new Error('número torto no teste: ' + x.sn);
    const t = await M.peca.rodar(), G = M.guardado(), ver = (k) => { const f = G.vendas[M.vendas.find((y) => y.sn.includes(k)).sn]; return f && [V.classificar(f), V.custoDe(f), !!f.fora]; };
    assert.deepStrictEqual(['1CANCELA', '2CANCCOB', '3CANCPAG', '4CANCNEG'].map(ver), [['cancelada', 0, true], ['cancelada', 3, true], ['cancelada', -20, true], ['cancelada', 7, true]], 'a cancelada sai mesmo com o repasse normal, que é o que ela teria pago: vale o que passou pela carteira');
    assert.deepStrictEqual(['5TUDOXXX', '6TUDOFRE', '7PARTEXX'].map(ver), [['desfeita', 0, true], ['desfeita', 24, true], ['parcial', -50, false]], 'devolvida depois de paga: a Shopee tirou tudo (e o frete da volta, mais o motoboy); ou tirou uma parte, e a venda fica');
    assert.deepStrictEqual(['13SEMSIT', '8RECEBID', '9PEDIDOC', '10ANDAND', '12CANCELB', '11JANOREP'].map(ver), [['sem_resposta', -80, false], ['recebida', -80, false], undefined, ['em_andamento', -80, false], ['em_andamento', -80, false], ['desfeita', 10, true]], 'com devolução e paga assim mesmo é venda; devolução cancelada não é nada; a aberta espera; e a que já veio no repasse não soma o débito de novo');
    assert.ok(/4 cancelada\(s\) · 3 devolvida\(s\) inteira\(s\) · 1 devolvida\(s\) em parte · 1 com devolução que a loja recebeu assim mesmo · 1 com devolução de antes da carteira guardada · 2 com devolução ou cancelamento em andamento · 1 sem resposta da Shopee · 7 saíram/.test(t), t);
    assert.deepStrictEqual(ver('14SEMPRO'), ['sem_carteira', -80, false], 'a devolução é de antes da carteira guardada: não se diz que a loja recebeu'); assert.ok(/o débito pode ter existido/.test(V.paraTela({ CACHE_DIR: M.pasta, readJson }).leia));
    const T = V.paraTela({ CACHE_DIR: M.pasta, readJson }).vendas.find((x) => x.pedido === '261005TUDOXXX'); assert.deepStrictEqual([T.estorno, T.carteira_soma, T.carteira.length, T.custo], [80, 0, 2, 0], 'a soma da carteira dá o que ficou');
    /* meses depois a carteira debitou a que a loja tinha recebido: é perguntada de novo, mesmo fora dos 75 dias */
    M.relogio += 200 * 86400000; M.pedidos.length = 0; carteira(tx('z', RR, -80, { refund_sn: 'R8' })); const t2 = await M.peca.rodar(); assert.ok(/ · 13 mais antiga\(s\) perguntada\(s\) de novo · 1 saíram/.test(t2), t2); assert.deepStrictEqual(V.classificar(M.guardado().vendas['261008RECEBID']), 'desfeita'); }

  { /* a carteira do ano chegou depois: o ano é lido de novo, e a venda que parecia normal aparece */
    const M = mundo('good', [{ sn: '261001FEVEREI', dia: dia(300), renda: renda({}) }, { sn: '261002RECENTE', dia: dia(3), renda: volta() }]), C = path.join(M.pasta, '_shopee_carteira.json'), poe = (d, t) => fs.writeFileSync(C, JSON.stringify({ ok_desde: dia(d) + 'T00:00:00.000Z', transacoes: t || {} })); poe(100);
    await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { good: ['261001FEVEREI'], 'good~devolvida': ['261002RECENTE'] }); M.pedidos.length = 0; await M.peca.rodar(); assert.deepStrictEqual(M.pedidos[0][1], ['261002RECENTE'], 'a mesma carteira: só a janela');
    poe(380, { a: { tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -80, order_sn: '261001FEVEREI' } }); M.pedidos.length = 0; await M.peca.rodar(); assert.deepStrictEqual(M.pedidos[0][1], ['261001FEVEREI', '261002RECENTE']); assert.deepStrictEqual(M.onde(), { 'good~devolvida': ['261001FEVEREI', '261002RECENTE'] });
    M.pedidos.length = 0; await M.peca.rodar(); assert.strictEqual(M.guardado().inteira, true); }
  { /* da regra 2 pra 3: lê o ano de novo, e enquanto isso o que já saiu continua fora e com o custo */
    const M = mundo('good', [{ sn: '261001DEVOLVE', dia: dia(3), renda: volta({ reverse_shipping_fee: 10 }) }]); await M.peca.rodar(); const G = M.guardado(); fs.writeFileSync(V.arquivo(M.pasta), JSON.stringify(Object.assign(G, { regra: 2 }))); assert.strictEqual(M.peca.jaRodou(), false); assert.deepStrictEqual(V.naConta({ CACHE_DIR: M.pasta, readJson }).vendas.map((v) => v.custo), [10]); await M.peca.rodar(); assert.strictEqual(M.peca.jaRodou(), true); }
  { /* a Shopee pagou a loja pela devolvida: o dinheiro entra, e com ele o custo do produto que se perdeu. Uma compensação pequena só abate */
    const v = (n, x) => Object.assign({ sn: '26100' + n, dia: dia(3), renda: volta() }, x), M = mundo('amb', [v('1PERDIDO'), v('2PEQUENA'), v('3SERVICO'), v('4CANCELA', { situacao: 'CANCELLED', renda: null }), v('5DEPOISX', { renda: renda({}) }), v('6ABATIDA', { renda: renda({}) })]);
    fs.writeFileSync(path.join(M.pasta, '_shopee_carteira.json'), JSON.stringify({ transacoes: { a: { tipo: null, valor: 70, order_sn: '261001PERDIDO' }, b: { tipo: 'ADJUSTMENT_ADD', valor: 5, order_sn: '261002PEQUENA' }, c: { tipo: 'RETURN_COMPENSATION_SERVICE_ADD', valor: 70, order_sn: '261003SERVICO' }, d: { tipo: 'ESCROW_VERIFIED_ADD', valor: 80, order_sn: '261003SERVICO' }, e: { tipo: 'X_ADD', valor: 70, order_sn: '261004CANCELA' },
      f: { tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -80, order_sn: '261005DEPOISX' }, g: { tipo: 'X_ADD', valor: 60, order_sn: '261005DEPOISX' }, h: { tipo: 'ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', valor: -90, order_sn: '261006ABATIDA' }, i: { tipo: 'RETURN_COMPENSATION_SERVICE_ADD', valor: 10, order_sn: '261006ABATIDA' } } }));
    await M.peca.rodar(); const c = Object.fromEntries(V.naConta({ CACHE_DIR: M.pasta, readJson }).vendas.map((x) => [x.pedido.slice(5), [x.custo, x.compensou]])); assert.deepStrictEqual(c, { '1PERDIDO': [-50, 70], '2PEQUENA': [-5, 5], '3SERVICO': [-50, 70], '4CANCELA': [-70, 0], '5DEPOISX': [-40, 60], '6ABATIDA': [0, 0] }, 'produto de 20: 20 − 70; a pequena não traz o custo; a cancelada já vale o que passou pela carteira');
    fs.writeFileSync(path.join(M.pasta, '_shopee_carteira.json'), JSON.stringify({ transacoes: {} })); await M.peca.rodar(); assert.strictEqual(V.naConta({ CACHE_DIR: M.pasta, readJson }).pedidos.get('261001PERDIDO'), -50, 'o que já se provou não some');
    /* o custo do produto corrigido depois, com a venda já fora dos 75 dias (Codex #2682) */
    M.relogio += 100 * 86400000; for (const x of M.banco) if (x.numero_loja === '261001PERDIDO') { x.custo = 40; x.valor_nota = 55; } await M.peca.rodar(); const C2 = V.naConta({ CACHE_DIR: M.pasta, readJson }); assert.deepStrictEqual([C2.pedidos.get('261001PERDIDO'), C2.vendas.find((x) => x.pedido === '261001PERDIDO').valor, C2.pedidos.get('261003SERVICO')], [-30, 55, -50]); }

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
  console.log('✓ teste-shopee-vendas-desfeitas: o que foi devolvido, cancelado ou ficou sem repasse, venda por venda e no centavo, sem dado de quem comprou; e o que foi desfeito sai da conta, sem perder venda nenhuma');
})().catch((e) => { console.error(e); process.exit(1); });
