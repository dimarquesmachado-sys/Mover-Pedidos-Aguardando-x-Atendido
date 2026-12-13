'use strict';
/* 13/12 — AS DEVOLUÇÕES DO MERCADO LIVRE VALEM POR ITEM (lib/ml-devolucoes.js; Codex, revisão de 13/12, 6.1).

   O parecer: "o coletor do Mover usa o 1º item da compra × a quantidade comprada (comprou 3 × R$ 100, voltou 1: o Mover soma
   R$ 300 e o Devoluções, R$ 100; voltou a B de R$ 100 e ele atribui R$ 10 à A) — corrigir por pedido, item, variação e
   quantidade devolvida, e recalcular o que já está guardado, comparando antes e depois".

   O código de produção (coletarDevolucoesML e resumoDevolucoesML) com o Mercado Livre DE MENTIRA (o `fetch`), o arquivo na
   memória do teste:
   A. O DETALHE: cada linha do retorno casa com o item DO PEDIDO pelo anúncio e pela variação, e vale preço unitário ×
      quantidade DEVOLVIDA — os dois casos do parecer, a variação, o retorno de dois itens (soma), a quantidade que falta (só
      vale quando comprou uma), a que passa da comprada (não passa), e o que não casa: SEM VALOR, nunca o 1º item;
   B. A LEITURA QUE FALHA (o retorno ou o pedido em 5xx, a rede, o corpo que não dá pra ler) não carimba o detalhe: o registro fica como estava e a coleta
      seguinte tenta de novo — quem falhou menos vai na frente; o 404 do retorno é "sem devolução" e o 404 do pedido é sem
      valor (repetir não muda);
   C. O QUE ESTAVA GUARDADO PELA REGRA ANTIGA é refeito sozinho, guardando o valor de antes — e a coleta soma o antes e o
      depois; o `refazer` refaz o da regra nova sem contar como recálculo;
   D. O RESUMO: o total é a soma do que entrou por SKU (a lista de 30 + os demais, somados); o item sem valor fica fora e a
      devolução é contada (`sem_valor`); o que ainda está pela regra antiga segue com o valor de antes e é contado
      (`na_regra_antiga`); o histórico só é perguntado do que precisa; o item com valor e sem SKU entra numa linha própria;
   E. o texto da coleta pro resumo da madrugada. */
const assert = require('assert');
const path = require('path');
const ML = require('../lib/ml-devolucoes');

let _chegouAoFim = false;
process.on('exit', (c) => { if (!_chegouAoFim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });

const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);   /* (as pausas entre as chamadas ao ML) */
const AGORA = new Date().toISOString();
const HOJE = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);   /* (o dia de Brasília) */
const ok = (corpo) => ({ ok: true, status: 200, json: async () => corpo });
const nao = (status) => ({ ok: false, status, json: async () => ({}), text: async () => '' });
const item = (mlb, preco, qtd, sku, variacao) => ({ item: Object.assign({ id: mlb, title: 'Produto ' + sku, seller_sku: sku }, variacao === undefined ? {} : { variation_id: variacao }), quantity: qtd, unit_price: preco });
const pedido = (id, itens, extra) => Object.assign({ id, status: 'paid', order_items: itens }, extra);
const linha = (order, mlb, devolvida, comprada, variacao) => Object.assign({ order_id: order, item_id: mlb }, devolvida == null ? {} : { return_quantity: devolvida }, comprada == null ? {} : { total_quantity: comprada }, variacao === undefined ? {} : { variation_id: variacao });
const retorno = (linhas, extra) => Object.assign({ status: 'delivered', status_money: 'refunded', subtype: 'return_partial', orders: linhas }, extra);
const reclamacao = (id, order, extra) => Object.assign({ id, type: 'returns', resource_id: order, status: 'closed', stage: 'claim', reason_id: 'PDD9939', date_created: AGORA, last_updated: AGORA }, extra);

/* o Mercado Livre de mentira: `m` = { reclamacoes: [...], retornos: { <claim>: corpo | <status> | 'rede' | 'ilegivel' }, pedidos: { <id>: idem } }
   ('ilegivel' = 200 com um corpo que não dá pra ler; 'torto' = 200 com um JSON que não é o objeto esperado) */
function mundo(m, guardado) {
  const arquivo = { v: guardado ? JSON.parse(JSON.stringify(guardado)) : null };
  const idas = [];
  const responde = (x) => { if (x === 'rede') throw new Error('rede fora'); if (x === 'ilegivel') return { ok: true, status: 200, json: async () => { throw new Error('corpo cortado'); } };
    if (x === 'torto') return ok('em manutenção');
    if (typeof x === 'number') return nao(x); return x === undefined ? nao(404) : ok(x); };
  const oML = async (url, opc) => {
    const u = String(url).replace('https://api.mercadolibre.com', '');
    idas.push(u);
    assert.strictEqual(opc && opc.headers && opc.headers.Authorization, 'Bearer token-do-teste', 'a chamada foi sem o token: ' + u);
    if (u === '/users/me') return ok({ id: 777 });
    if (u.indexOf('/post-purchase/v1/claims/search') === 0) { const st = /status=(\w+)/.exec(u)[1], off = Number(/offset=(\d+)/.exec(u)[1]); return ok({ data: off === 0 ? (m.reclamacoes || []).filter((c) => c.status === st) : [] }); }
    let x = /^\/post-purchase\/v2\/claims\/([^/]+)\/returns$/.exec(u);
    if (x) return responde((m.retornos || {})[x[1]]);
    x = /^\/orders\/([^/]+)$/.exec(u);
    if (x) return responde((m.pedidos || {})[x[1]]);
    x = /^\/post-purchase\/v1\/claims\/([^/]+)\/charges\/return-cost$/.exec(u);
    if (x) return ok({ amount: (m.custos || {})[x[1]] || 0 });
    return nao(404);
  };
  global.fetch = oML;
  const ctx = { CACHE_DIR: '/cache-do-teste', path, token: 'token-do-teste',
    readJson: (f, padrao) => { assert.strictEqual(f, path.join('/cache-do-teste', '_ml_devolucoes.json')); return arquivo.v ? JSON.parse(JSON.stringify(arquivo.v)) : padrao; },
    writeJson: (f, v) => { arquivo.v = JSON.parse(JSON.stringify(v)); } };
  return { ctx, idas, m, dev: (id) => arquivo.v.devolucoes[String(id)], arquivo, usar: () => { global.fetch = oML; } };   /* (`usar`: o ML deste mundo volta a ser o que responde) */
}
const resumoDe = (w, extra) => ML.resumoDevolucoesML(Object.assign({}, w.ctx, extra || {}), HOJE, HOJE);

(async () => {
  /* ═══ A — O DETALHE POR ITEM ═══ */
  let w = mundo({
    reclamacoes: [reclamacao('C1', 'O1'), reclamacao('C2', 'O2'), reclamacao('C3', 'O3'), reclamacao('C4', 'O4'), reclamacao('C5', 'O5'), reclamacao('C6', 'O6'), reclamacao('C6b', 'O6b'),
      reclamacao('C7', 'O7'), reclamacao('C11', 'O11'), reclamacao('C12', 'O12'), reclamacao('C13', 'O13'), reclamacao('C14', 'O14'), reclamacao('C15', 'O15'), reclamacao('C16', 'O16', { status: 'opened' }),
      { id: 'M1', type: 'mediations', resource_id: 'O1', status: 'closed', date_created: AGORA }],   /* (reclamação que não é devolução: fica de fora) */
    retornos: {
      C1: retorno([linha('O1', 'MLB1', 1, 3)]),                                        /* o caso 1 do parecer: comprou 3 × R$ 100, voltou 1 */
      C2: retorno([linha('O2', 'MLB-B', 1, 1)]),                                       /* o caso 2: comprou A (R$ 10) e B (R$ 100), voltou a B */
      C3: retorno([linha('O3', 'MLB-V', 1, 1, 22)]),                                   /* a variação que voltou é a 22 (a 11 vem antes no pedido) */
      C4: retorno([linha('O4', 'MLB-X', 2, 2), linha('O4', 'MLB-Y', 1, 1)], { subtype: 'return_total' }),   /* voltaram os dois itens */
      C5: retorno([linha('O5', 'MLB-OUTRO', 1, 1)]),                                   /* a linha não casa com nenhum item do pedido */
      C6: retorno([linha('O6', 'MLB-Q', null, 3)]),                                    /* sem a quantidade devolvida, de 3 compradas: não sei quanto voltou */
      C6b: retorno([linha('O6b', 'MLB-R', null, null)]),                               /* sem quantidade nenhuma, mas o pedido é de UMA: voltou uma */
      /* C7: sem retorno (404) */
      C11: retorno([linha('O11', 'MLB-T', 5, 2)]),                                     /* "voltaram 5" de 2 compradas: não volta mais do que comprou */
      C12: retorno([linha('O12', 'MLB-V', 1, 1, 99)]),                                 /* variação que o pedido não tem: não casa */
      C13: retorno([linha('O13', 'MLB-S', 1, 2, 5)]),                                  /* o pedido não diz a variação do item (um só do anúncio): casa */
      C14: retorno([]),                                                                /* o retorno veio sem as linhas, e o pedido tem DOIS itens: não sei qual */
      C15: retorno([{ order_id: 'O15b', item_id: 'MLB-Z', return_quantity: 1, total_quantity: 1 }]),   /* a linha aponta OUTRO pedido (carrinho): lê esse pedido */
      C16: retorno([linha('O16', 'MLB-W', 1, 1)], { status_money: 'retained' }),
    },
    pedidos: {
      O1: pedido('O1', [item('MLB1', 100, 3, 'SKU-A')], { pack_id: 9001 }),
      O2: pedido('O2', [item('MLB-A', 10, 1, 'SKU-A2'), item('MLB-B', 100, 1, 'SKU-B')]),
      O3: pedido('O3', [item('MLB-V', 50, 2, 'V-11', 11), item('MLB-V', 70, 1, 'V-22', 22)]),
      O4: pedido('O4', [item('MLB-X', 20, 2, 'SKU-X'), item('MLB-Y', 30, 1, 'SKU-Y')]),
      O5: pedido('O5', [item('MLB-K', 40, 1, 'SKU-K')]),
      O6: pedido('O6', [item('MLB-Q', 15, 3, 'SKU-Q')]),
      O6b: pedido('O6b', [item('MLB-R', 15, 1, 'SKU-R')]),
      O7: pedido('O7', [item('MLB-7', 99, 1, 'SKU-7')]),
      O11: pedido('O11', [item('MLB-T', 10, 2, 'SKU-T')]),
      O12: pedido('O12', [item('MLB-V', 50, 1, 'V-11', 11)]),
      O13: pedido('O13', [item('MLB-S', 25, 2, 'SKU-S')]),
      O14: pedido('O14', [item('MLB-M', 5, 1, 'SKU-M'), item('MLB-N', 6, 1, 'SKU-N')]),
      O15: pedido('O15', [item('MLB-O', 7, 1, 'SKU-O')]), O15b: pedido('O15b', [item('MLB-Z', 33, 1, 'SKU-Z')]),
      O16: pedido('O16', [Object.assign(item('MLB-W', 12, 1, null), { item: { id: 'MLB-W', title: 'Sem SKU' } })]),
    },
    custos: { C1: 34.08, C4: 5 },
  });
  let r = await ML.coletarDevolucoesML(w.ctx, 60);
  assert.deepStrictEqual([r.ok, r.vistas, r.novas, r.detalhados_agora, r.guardadas, r.na_regra_antiga, r.sem_detalhe, r.recalculo], [true, 14, 14, 14, 14, 0, 0, { refeitas: 0, valor_antes: 0, valor_depois: 0, ficaram_sem_valor: 0 }], JSON.stringify(r));
  assert.strictEqual(w.arquivo.v.devolucoes.M1, undefined, 'a mediação (não é devolução) não entra');
  const it = (id) => w.dev(id).itens.map((x) => [x.sku, x.qtd_devolvida, x.qtd_comprada, x.preco_unitario, x.valor]);
  const soma = (id) => { const d = w.dev(id); return [d.regra, d.sku, d.qtd_devolvida, d.valor_item]; };
  /* os dois casos do parecer */
  assert.deepStrictEqual([it('C1'), soma('C1')], [[['SKU-A', 1, 3, 100, 100]], [2, 'SKU-A', 1, 100]], 'comprou 3 × R$ 100, voltou 1: vale R$ 100 (antes: R$ 300)');
  assert.deepStrictEqual([it('C2'), soma('C2')], [[['SKU-B', 1, 1, 100, 100]], [2, 'SKU-B', 1, 100]], 'voltou a B de R$ 100: é a B (antes: R$ 10 na A, o 1º item do pedido)');
  assert.deepStrictEqual([it('C3'), w.dev('C3').itens[0].variacao_id], [[['V-22', 1, 1, 70, 70]], '22'], 'a variação que voltou, não a 1ª do anúncio');
  assert.deepStrictEqual([it('C4'), soma('C4')], [[['SKU-X', 2, 2, 20, 40], ['SKU-Y', 1, 1, 30, 30]], [2, 'SKU-X', 3, 70]], 'dois itens voltaram: os dois, e o valor é a soma');
  assert.deepStrictEqual([it('C5'), soma('C5')], [[[null, 1, 1, null, null]], [2, null, 1, null]], 'a linha que não casa com o pedido fica SEM valor — nunca o 1º item');
  assert.deepStrictEqual([it('C6'), soma('C6')], [[['SKU-Q', null, 3, 15, null]], [2, 'SKU-Q', null, null]], 'sem a quantidade devolvida (de 3): não sei o valor');
  assert.deepStrictEqual([it('C6b'), soma('C6b')], [[['SKU-R', 1, 1, 15, 15]], [2, 'SKU-R', 1, 15]], 'sem a quantidade, mas comprou UMA: voltou uma');
  assert.deepStrictEqual([w.dev('C7').sem_retorno, w.dev('C7').itens, w.dev('C7').regra], [true, [], 2], 'o 404 do retorno é resposta: reclamação sem devolução');
  assert.deepStrictEqual(it('C11'), [['SKU-T', 2, 2, 10, 20]], 'não volta mais do que comprou');
  assert.deepStrictEqual(it('C12'), [[null, 1, 1, null, null]], 'a variação que o pedido não tem não casa (seria outro produto do mesmo anúncio)');
  assert.deepStrictEqual(it('C13'), [['SKU-S', 1, 2, 25, 25]], 'o pedido não diz a variação, e o anúncio só tem um item nele: casa');
  assert.deepStrictEqual(it('C14'), [[null, null, null, null, null]], 'o retorno sem as linhas, num pedido de dois itens: não sei qual voltou');
  assert.deepStrictEqual([it('C15'), w.dev('C15').itens[0].order_id, w.idas.filter((u) => u === '/orders/O15b').length], [[['SKU-Z', 1, 1, 33, 33]], 'O15b', 1], 'a linha de outro pedido (carrinho): o item vem do pedido DELA');
  assert.deepStrictEqual([it('C16'), w.dev('C16').dinheiro], [[[null, 1, 1, 12, 12]], 'retained'], 'o item sem SKU no anúncio tem valor');
  assert.deepStrictEqual([w.dev('C1').pack_id, w.dev('C1').status_pedido, w.dev('C1').custo_retorno, w.dev('C1').status_retorno, w.dev('C4').tipo_retorno], ['9001', 'paid', 34.08, 'delivered', 'return_total'], 'o que já vinha continua vindo');
  /* de novo: nada a detalhar (o que tem o detalhe da regra nova não é relido) */
  let n = w.idas.length;
  r = await ML.coletarDevolucoesML(w.ctx, 60);
  assert.deepStrictEqual([r.detalhados_agora, w.idas.slice(n).filter((u) => /returns$|^\/orders\//.test(u)).length], [0, 0], 'a 2ª coleta não relê o que já está detalhado');

  /* ═══ D (com o que a coleta gravou) — O RESUMO: o total é a soma por SKU; o sem valor fica fora, e é contado ═══ */
  let s = await resumoDe(w);
  const porSku = (x) => x.por_sku.map((k) => [k.sku, k.qtd, k.valor]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  assert.deepStrictEqual(porSku(s), [[ML.SEM_SKU, 1, 12], ['SKU-A', 1, 100], ['SKU-B', 1, 100], ['SKU-Q', 0, 0], ['SKU-R', 1, 15], ['SKU-S', 1, 25], ['SKU-T', 2, 20], ['SKU-X', 2, 40], ['SKU-Y', 1, 30], ['SKU-Z', 1, 33], ['V-22', 1, 70]].sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    'cada item no SKU DELE, com o que voltou; o item com valor e sem SKU tem a linha dele');
  assert.deepStrictEqual([s.quantidade, s.valor_devolvido, s.sem_valor, s.na_regra_antiga, s.reclamacoes_sem_devolucao, s.ainda_com_dinheiro_retido, s.custo_retorno_informado, s.demais_skus],
    [13, 445, 4, 0, 1, 1, 39.08, { skus: 0, qtd: 0, valor: 0 }], 'o total (antes: R$ 300 só no 1º caso); 4 devoluções com item sem valor (C5, C6, C12, C14)');
  assert.strictEqual(s.valor_devolvido, Math.round(s.por_sku.reduce((a, k) => a + k.valor, 0) * 100) / 100, 'o total é a soma do detalhamento');
  assert.deepStrictEqual(['SKU-A', 'SKU-X', 'SKU-Y'].map((k) => s.por_sku.find((x) => x.sku === k).custo_retorno), [34.08, 5, 0], 'o custo de retorno é da DEVOLUÇÃO: fica no SKU do 1º item dela, uma vez');

  /* ═══ B — A LEITURA QUE FALHA NÃO CARIMBA ═══ */
  for (const [como, onde] of [[500, 'retornos'], ['rede', 'retornos'], ['ilegivel', 'retornos'], ['torto', 'retornos'], [503, 'pedidos'], ['rede', 'pedidos'], ['ilegivel', 'pedidos'], ['torto', 'pedidos']]) {
    const m = { reclamacoes: [reclamacao('F1', 'OF1')], retornos: { F1: retorno([linha('OF1', 'MLB-F', 1, 1)]) }, pedidos: { OF1: pedido('OF1', [item('MLB-F', 80, 1, 'SKU-F')]) } };
    m[onde][onde === 'retornos' ? 'F1' : 'OF1'] = como;
    w = mundo(m);
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.detalhados_agora, r.sem_detalhe, w.dev('F1').detalhe_em, w.dev('F1').regra, w.dev('F1').itens, w.dev('F1').detalhe_tentativas], [1, 1, undefined, undefined, undefined, 1],
      como + ' em ' + onde + ': o detalhe NÃO é dado por feito (antes: carimbava, e a devolução ficava com valor zero pra sempre)');
    // (Codex 13/12) a falha chega ao resultado; sendo a única tentada, a coleta não é ok (o ok_em não avança)
    assert.deepStrictEqual([r.detalhes_falharam, r.ok, /FALHARAM/.test(ML.textoDaColeta(r))], [1, false, true], como + ' em ' + onde + ': a falha do detalhe chega ao resultado da coleta');
    s = await resumoDe(w);
    assert.deepStrictEqual([s.quantidade, s.valor_devolvido, s.na_regra_antiga, s.sem_valor], [1, 0, 1, 0], 'enquanto não detalha, a tela sabe que essa está sem o detalhe novo');
    /* a coleta seguinte tenta de novo — e agora o ML respondeu */
    w.m.retornos.F1 = retorno([linha('OF1', 'MLB-F', 1, 1)]); w.m.pedidos.OF1 = pedido('OF1', [item('MLB-F', 80, 1, 'SKU-F')]);
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.detalhados_agora, r.sem_detalhe, w.dev('F1').regra, w.dev('F1').valor_item, w.dev('F1').detalhe_tentativas], [1, 0, 2, 80, undefined], 'tentou de novo e detalhou');
  }
  /* o pedido que não existe mais (404): repetir não muda — detalha, sem valor */
  w = mundo({ reclamacoes: [reclamacao('F2', 'OF2')], retornos: { F2: retorno([linha('OF2', 'MLB-F', 1, 1)]) }, pedidos: {} });
  r = await ML.coletarDevolucoesML(w.ctx, 60);
  assert.deepStrictEqual([w.dev('F2').regra, w.dev('F2').valor_item, w.dev('F2').itens.map((x) => [x.item_id, x.valor]), r.sem_detalhe], [2, null, [['MLB-F', null]], 0]);
  /* quem falhou menos vai na frente: com mais de 120 na fila, a que já falhou 2 vezes espera — não toma a vez das outras */
  { const guard = { devolucoes: {}, atualizado: null, ok_em: null };
    guard.devolucoes.VELHA = { claim_id: 'VELHA', order_id: 'OV', criado_em: AGORA, detalhe_tentativas: 2 };
    for (let i = 0; i < 120; i++) guard.devolucoes['N' + i] = { claim_id: 'N' + i, order_id: 'ON', criado_em: AGORA };
    w = mundo({ reclamacoes: [], retornos: {}, pedidos: {} }, guard);
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.detalhados_agora, r.sem_detalhe, w.idas.filter((u) => u.indexOf('/claims/VELHA/') >= 0).length, w.dev('N119').sem_retorno], [120, 1, 0, true], 'as 120 que nunca falharam primeiro; a que já falhou fica pra próxima');
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.detalhados_agora, r.sem_detalhe, w.dev('VELHA').sem_retorno], [1, 0, true], 'e na próxima ela vai'); }

  /* quantas por coleta: 120 pela rota; a madrugada pede mais (`lote`), até o teto de 400 */
  { const guard = { devolucoes: {}, atualizado: null, ok_em: null };
    for (let i = 0; i < 410; i++) guard.devolucoes['L' + i] = { claim_id: 'L' + i, order_id: 'OL', criado_em: AGORA };   /* (5 + 400 + as 5 que sobram) */
    w = mundo({ reclamacoes: [], retornos: {}, pedidos: {} }, guard);
    assert.deepStrictEqual([(await ML.coletarDevolucoesML(w.ctx, 60, { lote: 5 })).detalhados_agora, (await ML.coletarDevolucoesML(w.ctx, 60, { lote: 9999 })).detalhados_agora, (await ML.coletarDevolucoesML(w.ctx, 60, { lote: 'x' })).sem_detalhe], [5, 400, 0], 'o lote pedido vale, até 400; o que não é número cai nos 120 de sempre'); }

  /* (Codex 13/12) o depois do antes/depois soma cada item COM valor — a devolução com um item sem valor não vira zero */
  { const g = { devolucoes: { M1: { claim_id: 'M1', order_id: 'O1', status: 'closed', criado_em: AGORA, detalhe_em: '2026-10-01T00:00:00.000Z', sku: 'SKU-A', valor_item: 100, status_retorno: 'delivered' } }, atualizado: AGORA, ok_em: AGORA };
    w = mundo({ reclamacoes: [], retornos: { M1: retorno([linha('O1', 'MLB1', 1, 3), linha('O5', 'MLB-OUTRO', 1, 1)]) },
      pedidos: { O1: pedido('O1', [item('MLB1', 50, 3, 'SKU-A')]), O5: pedido('O5', [item('MLB-K', 40, 1, 'SKU-K')]) } }, g);
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([w.dev('M1').valor_item, r.recalculo], [null, { refeitas: 1, valor_antes: 100, valor_depois: 50, ficaram_sem_valor: 1 }], 'um item com valor (R$ 50) e outro sem: o depois é R$ 50, como o painel — não R$ 0'); }

  /* ═══ C — O QUE ESTAVA GUARDADO PELA REGRA ANTIGA É REFEITO, COM O ANTES E O DEPOIS ═══ */
  const antigo = (id, order, sku, valor, extra) => Object.assign({ claim_id: id, order_id: order, status: 'closed', motivo: 'PDD9939', criado_em: AGORA, detalhe_em: '2026-10-01T00:00:00.000Z', sku, nome: 'x', preco_unitario: 100, valor_item: valor, qtd_devolvida: 1, qtd_comprada: 3, status_retorno: 'delivered' }, extra);
  w = mundo({ reclamacoes: [],
    retornos: { A1: retorno([linha('O1', 'MLB1', 1, 3)]), A2: retorno([linha('O2', 'MLB-B', 1, 1)]), A3: retorno([linha('O5', 'MLB-OUTRO', 1, 1)]), N1: retorno([linha('O1', 'MLB1', 2, 3)]),
      A6: retorno([linha('O1', 'MLB1', 1, 3)], { status: 'expired' }) },   /* (a A6 expirou: o ML devolveu o dinheiro — nunca entrou no total) */
    pedidos: { O1: pedido('O1', [item('MLB1', 100, 3, 'SKU-A')]), O2: pedido('O2', [item('MLB-A', 10, 1, 'SKU-A2'), item('MLB-B', 100, 1, 'SKU-B')]), O5: pedido('O5', [item('MLB-K', 40, 1, 'SKU-K')]) } },
    { devolucoes: { A1: antigo('A1', 'O1', 'SKU-A', 300), A2: antigo('A2', 'O2', 'SKU-A2', 10), A3: antigo('A3', 'O5', 'SKU-K', 40), A4: antigo('A4', 'O9', 'SKU-9', 999, { sem_retorno: true }),
      A6: antigo('A6', 'O1', 'SKU-A', 300, { status_retorno: 'expired' }),
      N1: { claim_id: 'N1', order_id: 'O1', criado_em: AGORA, status: 'closed', regra: 2, detalhe_em: 'x', itens: [{ sku: 'SKU-A', qtd_devolvida: 1, qtd_comprada: 3, preco_unitario: 100, valor: 100 }], sku: 'SKU-A', valor_item: 100 } }, atualizado: AGORA, ok_em: AGORA });
  /* antes da coleta: o resumo segue com o valor de antes — e CONTA os que estão pela regra antiga (a tela avisa) */
  s = await resumoDe(w);
  assert.deepStrictEqual([s.quantidade, s.valor_devolvido, s.na_regra_antiga, s.sem_valor, s.nao_concretizadas, porSku(s)], [4, 450, 3, 0, 1, [['SKU-A', 2, 400], ['SKU-A2', 1, 10], ['SKU-K', 1, 40]]], 'a conta de antes continua até refazer (300 + 10 + 40) + a nova (100)');
  r = await ML.coletarDevolucoesML(w.ctx, 60);
  assert.deepStrictEqual([r.detalhados_agora, r.recalculo, r.na_regra_antiga, r.sem_detalhe], [5, { refeitas: 5, valor_antes: 350, valor_depois: 200, ficaram_sem_valor: 1 }, 0, 0],
    'refez as 5 da regra antiga (a nova não é relida); o antes e o depois são do que ENTRA no total do painel — R$ 350 → R$ 200, uma sem valor —: a sem devolução (R$ 999 guardados) e a expirada (R$ 300) nunca entraram');
  assert.deepStrictEqual([['A1', 'A2', 'A3'].map((id) => [w.dev(id).regra, w.dev(id).sku, w.dev(id).valor_antes, w.dev(id).valor_item]), w.dev('A4').sem_retorno, w.dev('A4').valor_antes, w.dev('A6').valor_antes, w.dev('A6').valor_item, w.dev('N1').valor_antes],
    [[[2, 'SKU-A', 300, 100], [2, 'SKU-B', 10, 100], [2, null, 40, null]], true, 999, 300, 100, undefined], 'o valor de antes fica guardado em cada uma; a que não casou perdeu o valor errado (R$ 40 do 1º item)');
  s = await resumoDe(w);
  assert.deepStrictEqual([s.quantidade, s.valor_devolvido, s.na_regra_antiga, s.sem_valor, porSku(s)], [4, 300, 0, 1, [['SKU-A', 2, 200], ['SKU-B', 1, 100]]], 'depois: R$ 300 no lugar de R$ 450');
  /* a da regra antiga cuja leitura FALHA fica como estava — com o valor de antes, ainda contada na regra antiga — até a coleta seguinte */
  { const w2 = mundo({ reclamacoes: [], retornos: { A5: 500 }, pedidos: { O1: pedido('O1', [item('MLB1', 100, 3, 'SKU-A')]) } }, { devolucoes: { A5: antigo('A5', 'O1', 'SKU-A', 300) }, atualizado: AGORA, ok_em: AGORA });
    let r2 = await ML.coletarDevolucoesML(w2.ctx, 60);
    assert.deepStrictEqual([r2.recalculo.refeitas, r2.na_regra_antiga, r2.sem_detalhe, w2.dev('A5').regra, w2.dev('A5').valor_item, w2.dev('A5').valor_antes, w2.dev('A5').detalhe_tentativas], [0, 1, 1, undefined, 300, undefined, 1], 'a leitura falhou: nada é trocado, e a coleta diz que falta uma');
    const s2 = await resumoDe(w2);
    assert.deepStrictEqual([s2.valor_devolvido, s2.na_regra_antiga], [300, 1]);
    w2.m.retornos.A5 = retorno([linha('O1', 'MLB1', 1, 3)]);
    r2 = await ML.coletarDevolucoesML(w2.ctx, 60);
    assert.deepStrictEqual([r2.recalculo, r2.na_regra_antiga, w2.dev('A5').valor_antes, w2.dev('A5').valor_item], [{ refeitas: 1, valor_antes: 300, valor_depois: 100, ficaram_sem_valor: 0 }, 0, 300, 100]);
    w.usar(); }
  /* a coleta seguinte não refaz de novo, e o valor de antes não é trocado */
  r = await ML.coletarDevolucoesML(w.ctx, 60);
  assert.deepStrictEqual([r.detalhados_agora, r.recalculo.refeitas, w.dev('A1').valor_antes], [0, 0, 300]);
  /* `refazer`: relê as da regra nova também (o ML mudou a resposta) — sem contar como recálculo da regra antiga */
  r = await ML.coletarDevolucoesML(w.ctx, 60, { refazer: true });
  assert.deepStrictEqual([r.reprocessados, r.detalhados_agora, r.recalculo.refeitas, w.dev('N1').valor_item, w.dev('N1').refazer, w.dev('A1').valor_antes, r.sem_detalhe], [6, 6, 0, 200, undefined, 300, 0], 'o refazer releu (a N1 agora devolveu 2: R$ 200)');

  /* ═══ D — O RESUMO: mais de 30 SKUs (os demais vão SOMADOS), o histórico só do que precisa, o que não é do período ═══ */
  { const dev = {};
    for (let i = 1; i <= 34; i++) dev['S' + i] = { claim_id: 'S' + i, order_id: 'OS' + i, criado_em: AGORA, status: 'closed', regra: 2, detalhe_em: 'x', itens: [{ sku: 'SKU-' + String(i).padStart(2, '0'), qtd_devolvida: 40 - i, valor: i }] };
    dev.H1 = { claim_id: 'H1', order_id: 'OH1', criado_em: AGORA, status: 'closed' };                       /* sem detalhe nenhum: o histórico responde por ela */
    dev.H2 = { claim_id: 'H2', order_id: 'OH2', criado_em: AGORA, status: 'closed', detalhe_em: 'x', sku: 'SKU-H2', valor_item: 7, qtd_devolvida: 1 };   /* regra antiga, com SKU: não precisa do histórico */
    dev.FORA = { claim_id: 'FORA', order_id: 'OFORA', criado_em: '2020-01-01T12:00:00.000Z', status: 'closed' };   /* de outro período */
    dev.VAZIA = { claim_id: 'VAZIA', order_id: 'OVZ', criado_em: AGORA, status: 'closed', regra: 2, detalhe_em: 'x' };   /* (um registro da regra nova sem os itens: sem valor — dito, não zero calado) */
    dev.EXP = { claim_id: 'EXP', order_id: 'OEXP', criado_em: AGORA, status: 'closed', regra: 2, detalhe_em: 'x', status_retorno: 'expired', itens: [{ sku: 'SKU-EXP', qtd_devolvida: 1, valor: 999 }] };
    w = mundo({}, { devolucoes: dev, atualizado: AGORA, ok_em: AGORA });
    let pediu = null;
    s = await resumoDe(w, { buscarNoHistorico: async (ids) => { pediu = ids; return { OH1: { sku: 'SKU-H1', nome: 'do histórico', valor: 50 } }; } });
    assert.deepStrictEqual(pediu, ['OH1'], 'o histórico só do que é do período e ainda não tem o SKU do pedido (antes: de todas as guardadas, a cada abertura)');
    const lista = s.por_sku.reduce((a, k) => a + k.valor, 0), total = (34 * 35) / 2 + 50 + 7;
    assert.deepStrictEqual([s.por_sku.length, s.demais_skus, s.valor_devolvido, Math.round((lista + s.demais_skus.valor) * 100) / 100, s.quantidade, s.na_regra_antiga, s.nao_concretizadas, s.sem_valor],
      [30, { skus: 6, qtd: 6 + 7 + 8 + 9 + 1 + 1, valor: 31 + 32 + 33 + 34 + 50 + 7 }, total, total, 37, 2, 1, 1], 'a lista de 30 + os demais somados = o total (antes: o corte sumia com o resto sem dizer)'); }

  /* o item com SKU e quantidade, mas SEM valor (o pedido veio sem o preço): as unidades entram na linha do SKU (é fato), o valor não —
     e a devolução conta como sem valor */
  { w = mundo({}, { devolucoes: { U1: { claim_id: 'U1', order_id: 'OU', criado_em: AGORA, status: 'closed', regra: 2, detalhe_em: 'x', itens: [{ sku: 'SKU-U', qtd_devolvida: 2, valor: null }, { sku: 'SKU-W', qtd_devolvida: 1, valor: 9 }] } }, atualizado: AGORA, ok_em: AGORA });
    s = await resumoDe(w);
    assert.deepStrictEqual([porSku(s), s.valor_devolvido, s.sem_valor, s.quantidade], [[['SKU-U', 2, 0], ['SKU-W', 1, 9]], 9, 1, 1]); }

  /* ═══ E — o texto pro resumo da madrugada ═══ */
  assert.strictEqual(ML.textoDaColeta({ novas: 2, vistas: 9, detalhados_agora: 5, guardadas: 40, recalculo: { refeitas: 0 }, na_regra_antiga: 0 }), '2 novas de 9 vistas · 5 detalhadas · 40 no total');
  assert.strictEqual(ML.textoDaColeta({ novas: 0, vistas: 9, detalhados_agora: 120, guardadas: 400, recalculo: { refeitas: 118, valor_antes: 12345.6, valor_depois: 8000, ficaram_sem_valor: 3 }, na_regra_antiga: 77 }),
    '0 novas de 9 vistas · 120 detalhadas · 400 no total · 118 refeitas da regra antiga: R$ 12345,60 → R$ 8000,00 (3 sem valor) · 77 ainda na regra antiga');
  assert.strictEqual(ML.textoDaColeta(null), 'sem resposta');

  _chegouAoFim = true;
  console.log('ok — devoluções do ML por item: o item que voltou (anúncio e variação) × a quantidade DEVOLVIDA, nunca o 1º item × a comprada; o que não casa fica sem valor (e é contado); a leitura que falha não carimba e é tentada de novo, sem tomar a vez das novas; o guardado pela regra antiga é refeito com o antes e o depois; o total é a soma do detalhamento (a lista + os demais)');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
