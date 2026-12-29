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
      (Codex #1284) E A COLETA DIZ: `ok: false`, o `erro` com quantas e a 1ª (a reclamação e o motivo), `detalhes_falharam`,
      `detalhados_agora` só do que detalhou, e o `ok_em` (o "atualizado com sucesso" do painel) parado; a que só espera a vez
      pelo teto do lote NÃO é falha (`na_fila`); a busca com um corpo que não dá pra ler, ou que bate no teto de 2.000 sem ver o
      fim da janela, também não sai como boa; o 404 do retorno numa devolução que JÁ TINHA retorno guardado não apaga o
      guardado; o custo de retorno que não deu pra ler não vira zero por cima do que estava guardado;
   C. O QUE ESTAVA GUARDADO PELA REGRA ANTIGA é refeito sozinho, guardando o valor de antes — e a coleta soma o antes e o
      depois; o `refazer` refaz o da regra nova sem contar como recálculo;
      (Codex #1284) o antes e o depois são pela conta do RESUMO: a devolução de dois itens (um com valor, um sem) soma o que
      tem valor; a que não entrava (sem devolução) e passou a entrar, e a que entrava e não entra mais (cancelada), contam do
      lado certo — a diferença da coleta é a diferença do total do painel; a que tinha o valor vindo do histórico de vendas
      fica fora da comparação, e é contada;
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
  /* (`m.busca(estado, offset)` — opcional: a página da busca (uma lista), ou um modo/status como os de cima; undefined = a de sempre;
     `m.custos[<claim>]`: o valor, ou 'rede' | 'ilegivel' | 'torto' | { http: 500 } | { corpo: {...} }) */
  const custo = (c) => (c && typeof c === 'object' ? (c.http ? nao(c.http) : ok(c.corpo)) : typeof c === 'string' ? responde(c) : ok({ amount: c || 0 }));
  const oML = async (url, opc) => {
    const u = String(url).replace('https://api.mercadolibre.com', '');
    idas.push(u);
    assert.strictEqual(opc && opc.headers && opc.headers.Authorization, 'Bearer token-do-teste', 'a chamada foi sem o token: ' + u);
    if (u === '/users/me') return ok({ id: 777 });
    if (u.indexOf('/post-purchase/v1/claims/search') === 0) { const st = /status=(\w+)/.exec(u)[1], off = Number(/offset=(\d+)/.exec(u)[1]);
      const pg = typeof m.busca === 'function' ? m.busca(st, off) : undefined;
      if (pg !== undefined) return Array.isArray(pg) ? ok({ data: pg }) : responde(pg);
      return ok({ data: off === 0 ? (m.reclamacoes || []).filter((c) => c.status === st) : [] }); }
    let x = /^\/post-purchase\/v2\/claims\/([^/]+)\/returns$/.exec(u);
    if (x) return responde((m.retornos || {})[x[1]]);
    x = /^\/orders\/([^/]+)$/.exec(u);
    if (x) return responde((m.pedidos || {})[x[1]]);
    x = /^\/post-purchase\/v1\/claims\/([^/]+)\/charges\/return-cost$/.exec(u);
    if (x) return custo((m.custos || {})[x[1]]);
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
  assert.deepStrictEqual([r.ok, r.erro, r.vistas, r.novas, r.detalhados_agora, r.detalhes_falharam, r.na_fila, r.guardadas, r.na_regra_antiga, r.sem_detalhe, r.recalculo],
    [true, null, 14, 14, 14, 0, 0, 14, 0, 0, { refeitas: 0, valor_antes: 0, valor_depois: 0, ficaram_sem_valor: 0, sem_comparacao: 0 }], JSON.stringify(r));
  assert.ok(Date.parse(w.arquivo.v.ok_em) > 0 && w.arquivo.v.ok_em === w.arquivo.v.atualizado, 'a coleta boa carimba o "atualizado com sucesso"');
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
  /* de novo: o que tem o detalhe da regra nova não é relido — menos o que está EM ABERTO (14/12, R13: o C16, reclamação aberta com
     o dinheiro retido — o desfecho só se sabe relendo) */
  let n = w.idas.length;
  r = await ML.coletarDevolucoesML(w.ctx, 60);
  assert.deepStrictEqual([r.detalhados_agora, w.idas.slice(n).filter((u) => /returns$|^\/orders\//.test(u)), r.sem_detalhe, r.na_fila], [1, ['/post-purchase/v2/claims/C16/returns', '/orders/O16'], 0, 0],
    'a 2ª coleta relê só a que está em aberto (e ela não conta como "sem detalhe")');

  /* ═══ D (com o que a coleta gravou) — O RESUMO: o total é a soma por SKU; o sem valor fica fora, e é contado ═══ */
  let s = await resumoDe(w);
  const porSku = (x) => x.por_sku.map((k) => [k.sku, k.qtd, k.valor]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  assert.deepStrictEqual(porSku(s), [[ML.SEM_SKU, 1, 12], ['SKU-A', 1, 100], ['SKU-B', 1, 100], ['SKU-Q', null, null], ['SKU-R', 1, 15], ['SKU-S', 1, 25], ['SKU-T', 2, 20], ['SKU-X', 2, 40], ['SKU-Y', 1, 30], ['SKU-Z', 1, 33], ['V-22', 1, 70]].sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    'cada item no SKU DELE, com o que voltou; o item com valor e sem SKU tem a linha dele');
  assert.deepStrictEqual([s.quantidade, s.valor_devolvido, s.sem_valor, s.na_regra_antiga, s.reclamacoes_sem_devolucao, s.ainda_com_dinheiro_retido, s.custo_retorno_informado, s.demais_skus],
    [13, 445, 4, 0, 1, 1, 39.08, { skus: 0, qtd: 0, valor: 0, sem_qtd: 0, sem_valor: 0 }], 'o total (antes: R$ 300 só no 1º caso); 4 devoluções com item sem valor (C5, C6, C12, C14)');
  assert.strictEqual(s.valor_devolvido, Math.round(s.por_sku.reduce((a, k) => a + k.valor, 0) * 100) / 100, 'o total é a soma do detalhamento');
  assert.deepStrictEqual(['SKU-A', 'SKU-X', 'SKU-Y'].map((k) => s.por_sku.find((x) => x.sku === k).custo_retorno), [34.08, 2.85, 2.15], 'o custo de retorno é da DEVOLUÇÃO: dividido entre os itens dela (28/12, A112), e soma uma vez');
  /* o centavo que sobra da divisão não vira custo NEGATIVO no item sem valor (R$ 10,01 entre 50, 50 e "não sei" dava −0,01 no último) */
  w = mundo({ reclamacoes: [reclamacao('N1', 'ON')], retornos: { N1: retorno([linha('ON', 'MLB-NA', 1, 1), linha('ON', 'MLB-NB', 1, 1), linha('ON', 'MLB-NC', null, 3)]) },
    pedidos: { ON: pedido('ON', [item('MLB-NA', 50, 1, 'N-A'), item('MLB-NB', 50, 1, 'N-B'), item('MLB-NC', 9, 3, 'N-C')]) }, custos: { N1: 10.01 } });
  await ML.coletarDevolucoesML(w.ctx, 60); s = await resumoDe(w);
  assert.deepStrictEqual([['N-A', 'N-B', 'N-C'].map((k) => s.por_sku.find((x) => x.sku === k).custo_retorno), s.custo_retorno_informado], [[5, 5.01, 0], 10.01], 'nenhum item com custo de retorno negativo, e a soma fecha');

  /* ═══ B — A LEITURA QUE FALHA NÃO CARIMBA ═══ */
  for (const [como, onde] of [[500, 'retornos'], ['rede', 'retornos'], ['ilegivel', 'retornos'], ['torto', 'retornos'], [503, 'pedidos'], ['rede', 'pedidos'], ['ilegivel', 'pedidos'], ['torto', 'pedidos']]) {
    const m = { reclamacoes: [reclamacao('F1', 'OF1')], retornos: { F1: retorno([linha('OF1', 'MLB-F', 1, 1)]) }, pedidos: { OF1: pedido('OF1', [item('MLB-F', 80, 1, 'SKU-F')]) } };
    m[onde][onde === 'retornos' ? 'F1' : 'OF1'] = como;
    w = mundo(m);
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([w.dev('F1').detalhe_em, w.dev('F1').regra, w.dev('F1').itens, w.dev('F1').detalhe_tentativas, r.sem_detalhe], [undefined, undefined, undefined, 1, 1],
      como + ' em ' + onde + ': o detalhe NÃO é dado por feito (antes: carimbava, e a devolução ficava com valor zero pra sempre)');
    /* (Codex #1284) e a coleta DIZ — não sai como boa, não conta a tentativa como detalhe e não zera o aviso de desatualizado do painel */
    assert.deepStrictEqual([r.ok, r.detalhados_agora, r.detalhes_falharam, r.na_fila, w.arquivo.v.ok_em, Date.parse(w.arquivo.v.atualizado) > 0], [false, 0, 1, 0, null, true], como + ' em ' + onde + ': ' + JSON.stringify(r));
    assert.strictEqual(r.erro, '1 devolução com a leitura do detalhe falhando (a 1ª: reclamação F1 — ' + (onde === 'retornos' ? 'o retorno' : 'o pedido OF1') + ': ' +
      (typeof como === 'number' ? 'HTTP ' + como : como === 'rede' ? 'rede fora' : 'resposta que não dá pra ler') + ') — ficam como estavam; a próxima coleta tenta de novo');
    s = await resumoDe(w);
    assert.deepStrictEqual([s.quantidade, s.valor_devolvido, s.na_regra_antiga, s.sem_valor], [1, 0, 1, 0], 'enquanto não detalha, a tela sabe que essa está sem o detalhe novo');
    /* a coleta seguinte tenta de novo — e agora o ML respondeu */
    w.m.retornos.F1 = retorno([linha('OF1', 'MLB-F', 1, 1)]); w.m.pedidos.OF1 = pedido('OF1', [item('MLB-F', 80, 1, 'SKU-F')]);
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.detalhados_agora, r.sem_detalhe, w.dev('F1').regra, w.dev('F1').valor_item, w.dev('F1').detalhe_tentativas], [1, 0, 2, 80, undefined], 'tentou de novo e detalhou');
    assert.deepStrictEqual([r.ok, r.erro, r.detalhes_falharam, w.arquivo.v.ok_em === w.arquivo.v.atualizado], [true, null, 0, true], 'e aí a coleta sai como boa');
  }
  /* (Codex #1284) duas falhando e uma boa na mesma coleta: conta as duas, diz a 1ª, detalha a boa; com a busca falhando também, os dois erros */
  { const m = { reclamacoes: [reclamacao('F1', 'OF1'), reclamacao('F3', 'OF3'), reclamacao('F4', 'OF4')],
      retornos: { F1: 500, F3: retorno([linha('OF3', 'MLB-F', 1, 1)]), F4: retorno([linha('OF4', 'MLB-F', 1, 1)]) },
      pedidos: { OF1: 503, OF3: 'rede', OF4: pedido('OF4', [item('MLB-F', 80, 1, 'SKU-F')]) } };   /* (na F1 falham as DUAS leituras: a coleta diz a 1ª — o retorno) */
    w = mundo(m, { devolucoes: {}, atualizado: '2026-12-01T03:00:00.000Z', ok_em: '2026-12-01T03:00:00.000Z' });
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.ok, r.detalhados_agora, r.detalhes_falharam, r.sem_detalhe, r.na_fila, w.dev('F4').valor_item, w.arquivo.v.ok_em, w.arquivo.v.atualizado !== '2026-12-01T03:00:00.000Z'], [false, 1, 2, 2, 0, 80, '2026-12-01T03:00:00.000Z', true],
      'o "atualizado com sucesso" fica no da última coleta BOA: ' + JSON.stringify(r));
    assert.strictEqual(r.erro, '2 devoluções com a leitura do detalhe falhando (a 1ª: reclamação F1 — o retorno: HTTP 500) — ficam como estavam; a próxima coleta tenta de novo');
    m.busca = (st) => (st === 'opened' ? 503 : undefined);
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.strictEqual(r.erro, 'claims/search opened: HTTP 503 | 2 devoluções com a leitura do detalhe falhando (a 1ª: reclamação F1 — o retorno: HTTP 500) — ficam como estavam; a próxima coleta tenta de novo'); }
  /* (Codex #1284) o 404 do retorno numa devolução que JÁ TINHA o retorno guardado não apaga o guardado: é leitura que falhou */
  { w = mundo({ reclamacoes: [], retornos: {}, pedidos: { O1: pedido('O1', [item('MLB1', 100, 3, 'SKU-A')]) } },
      { devolucoes: { T1: { claim_id: 'T1', order_id: 'O1', criado_em: AGORA, status: 'closed', detalhe_em: '2026-10-01T00:00:00.000Z', sku: 'SKU-A', valor_item: 300, qtd_devolvida: 1, status_retorno: 'delivered' },   /* regra antiga, tinha retorno */
        T2: { claim_id: 'T2', order_id: 'O1', criado_em: AGORA, status: 'closed', regra: 2, detalhe_em: 'x', refazer: true, itens: [{ sku: 'SKU-A', qtd_devolvida: 1, valor: 100 }], sku: 'SKU-A', valor_item: 100 } }, atualizado: AGORA, ok_em: '2026-12-01T03:00:00.000Z' });   /* regra nova, pedida pra refazer */
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.ok, r.detalhados_agora, r.detalhes_falharam, r.recalculo.refeitas, r.na_regra_antiga], [false, 0, 2, 0, 1], JSON.stringify(r));
    assert.ok(/^2 devoluções com a leitura do detalhe falhando \(a 1ª: reclamação T1 — o ML respondeu 404 pro retorno de uma devolução que já tinha o retorno guardado\)/.test(r.erro), r.erro);
    assert.deepStrictEqual([w.dev('T1').sem_retorno, w.dev('T1').regra, w.dev('T1').valor_item, w.dev('T1').valor_antes, w.dev('T1').detalhe_tentativas], [undefined, undefined, 300, undefined, 1], 'a da regra antiga fica como estava');
    assert.deepStrictEqual([w.dev('T2').sem_retorno, w.dev('T2').itens.length, w.dev('T2').valor_item, w.dev('T2').refazer, w.dev('T2').detalhe_em], [undefined, 1, 100, true, 'x'], 'a da regra nova também: os itens ficam');
    s = await resumoDe(w);
    assert.deepStrictEqual([s.quantidade, s.valor_devolvido, s.reclamacoes_sem_devolucao], [2, 400, 0], 'nenhuma saiu do total como "sem devolução"'); }
  /* (Codex #1284) o custo de retorno que não deu pra ler não segura o detalhe — e não vira zero por cima do que estava guardado */
  for (const [como, fica] of [['ilegivel', 34.08], ['torto', 34.08], ['rede', 34.08], [{ http: 500 }, 34.08], [{ corpo: {} }, 34.08], [{ corpo: { amount: 'x' } }, 34.08], [0, 0], [12.5, 12.5]]) {
    w = mundo({ reclamacoes: [], retornos: { K1: retorno([linha('O1', 'MLB1', 1, 3)]) }, pedidos: { O1: pedido('O1', [item('MLB1', 100, 3, 'SKU-A')]) }, custos: { K1: como } },
      { devolucoes: { K1: { claim_id: 'K1', order_id: 'O1', criado_em: AGORA, status: 'closed', detalhe_em: '2026-10-01T00:00:00.000Z', sku: 'SKU-A', valor_item: 300, custo_retorno: 34.08, status_retorno: 'delivered' } }, atualizado: AGORA, ok_em: AGORA });
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.ok, r.detalhados_agora, w.dev('K1').regra, w.dev('K1').valor_item, w.dev('K1').custo_retorno], [true, 1, 2, 100, fica], 'o custo com ' + JSON.stringify(como));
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
    r = await ML.coletarDevolucoesML(w.ctx, 60, { lote: 5 });
    assert.deepStrictEqual([r.ok, r.erro, r.detalhados_agora, r.detalhes_falharam, r.sem_detalhe, r.na_fila, typeof w.arquivo.v.ok_em], [true, null, 5, 0, 405, 405, 'string'], '(Codex #1284) a que só espera a vez pelo teto do lote NÃO é falha: a coleta sai como boa');
    assert.deepStrictEqual([(await ML.coletarDevolucoesML(w.ctx, 60, { lote: 9999 })).detalhados_agora, (await ML.coletarDevolucoesML(w.ctx, 60, { lote: 'x' })).sem_detalhe], [400, 0], 'o lote pedido vale, até 400; o que não é número cai nos 120 de sempre'); }

  /* ═══ B2 — A BUSCA que não dá pra ler, ou que bate no teto sem ver o fim da janela, não sai como boa (Codex #1284) ═══ */
  for (const como of ['ilegivel', 'torto']) {
    w = mundo({ reclamacoes: [reclamacao('G1', 'OG1')], retornos: {}, pedidos: {}, busca: (st, off) => (st === 'opened' && off === 0 ? como : undefined) }, { devolucoes: {}, atualizado: null, ok_em: '2026-12-01T03:00:00.000Z' });
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.ok, r.erro, r.vistas, w.arquivo.v.ok_em], [false, 'claims/search opened: resposta que não dá pra ler', 1, '2026-12-01T03:00:00.000Z'], 'o 200 com um corpo ' + como + ' não é "acabaram as reclamações" (as fechadas seguem sendo lidas)');
  }
  /* 23/12 (auditoria do Codex de 14/12, A114) — o objeto SEM a lista (`data`) NÃO é "nenhuma": o ML sempre manda a lista, nem que
     vazia. Antes a coleta saía boa com zero vistas (e esta mesma linha do teste dizia que era pra ser assim) */
  w = mundo({ reclamacoes: [reclamacao('G2', 'OG2')], retornos: {}, pedidos: {}, busca: (st, off) => (st === 'opened' && off === 0 ? {} : undefined) }, { devolucoes: {}, atualizado: null, ok_em: '2026-12-01T03:00:00.000Z' });
  r = await ML.coletarDevolucoesML(w.ctx, 60);
  assert.deepStrictEqual([r.ok, r.erro, r.vistas, w.arquivo.v.ok_em], [false, 'claims/search opened: resposta sem a lista de reclamações', 1, '2026-12-01T03:00:00.000Z'],
    '[A114] o 200 com objeto vazio na busca reprova a coleta e o "atualizado com sucesso" não anda (as fechadas seguem sendo lidas)');
  w = mundo({ reclamacoes: [], retornos: {}, pedidos: {}, busca: () => [] });
  r = await ML.coletarDevolucoesML(w.ctx, 60);
  assert.deepStrictEqual([r.ok, r.erro, r.vistas], [true, null, 0], '(a lista VAZIA continua sendo "nenhuma": coleta boa)');
  { const pagina = (st, off, n, velha) => Array.from({ length: n }, (_, i) => reclamacao('P' + off + '_' + i, 'OP', velha && i === n - 1 ? { date_created: '2020-01-01T00:00:00.000Z' } : {}));
    /* 40 páginas cheias de fechadas (2.000) e a janela não acabou: tem mais, e não foi visto */
    w = mundo({ retornos: {}, pedidos: {}, busca: (st, off) => (st === 'closed' ? pagina(st, off, 50) : []) });
    r = await ML.coletarDevolucoesML(w.ctx, 60, { lote: 1 });
    assert.deepStrictEqual([r.ok, r.erro, r.vistas, w.idas.filter((u) => /status=closed/.test(u)).length, w.arquivo.v.ok_em], [false, 'claims/search closed: passou de 2000 reclamações na janela — o fim dela não foi visto', 2000, 40, null]);
    /* as mesmas 2.000, mas a última já é de antes da janela: viu o fim — boa */
    w = mundo({ retornos: {}, pedidos: {}, busca: (st, off) => (st === 'closed' ? pagina(st, off, 50, off === 1950) : []) });
    r = await ML.coletarDevolucoesML(w.ctx, 60, { lote: 1 });
    assert.deepStrictEqual([r.ok, r.erro, r.vistas], [true, null, 1999]);
    /* 39 páginas cheias e a 40ª com 49: acabou antes do teto — boa */
    w = mundo({ retornos: {}, pedidos: {}, busca: (st, off) => (st === 'closed' ? pagina(st, off, off === 1950 ? 49 : 50) : []) });
    r = await ML.coletarDevolucoesML(w.ctx, 60, { lote: 1 });
    assert.deepStrictEqual([r.ok, r.erro, r.vistas], [true, null, 1999]); }

  /* (Codex 13/12) o depois do antes/depois soma cada item COM valor — a devolução com um item sem valor não vira zero */
  { const g = { devolucoes: { M1: { claim_id: 'M1', order_id: 'O1', status: 'closed', criado_em: AGORA, detalhe_em: '2026-10-01T00:00:00.000Z', sku: 'SKU-A', valor_item: 100, status_retorno: 'delivered' } }, atualizado: AGORA, ok_em: AGORA };
    w = mundo({ reclamacoes: [], retornos: { M1: retorno([linha('O1', 'MLB1', 1, 3), linha('O5', 'MLB-OUTRO', 1, 1)]) },
      pedidos: { O1: pedido('O1', [item('MLB1', 50, 3, 'SKU-A')]), O5: pedido('O5', [item('MLB-K', 40, 1, 'SKU-K')]) } }, g);
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([w.dev('M1').valor_item, r.recalculo], [null, { refeitas: 1, valor_antes: 100, valor_depois: 50, ficaram_sem_valor: 1, sem_comparacao: 0 }], 'um item com valor (R$ 50) e outro sem: o depois é R$ 50, como o painel — não R$ 0'); }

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
  assert.deepStrictEqual([r.detalhados_agora, r.recalculo, r.na_regra_antiga, r.sem_detalhe], [5, { refeitas: 5, valor_antes: 350, valor_depois: 200, ficaram_sem_valor: 1, sem_comparacao: 0 }, 0, 0],
    'refez as 5 da regra antiga (a nova não é relida); o antes e o depois são do que ENTRA no total do painel — R$ 350 → R$ 200, uma sem valor —: a sem devolução (R$ 999 guardados) e a expirada (R$ 300) nunca entraram');
  assert.deepStrictEqual([['A1', 'A2', 'A3'].map((id) => [w.dev(id).regra, w.dev(id).sku, w.dev(id).valor_antes, w.dev(id).valor_item]), w.dev('A4').sem_retorno, w.dev('A4').valor_antes, w.dev('A6').valor_antes, w.dev('A6').valor_item, w.dev('N1').valor_antes],
    [[[2, 'SKU-A', 300, 100], [2, 'SKU-B', 10, 100], [2, null, 40, null]], true, 999, 300, 100, undefined], 'o valor de antes fica guardado em cada uma; a que não casou perdeu o valor errado (R$ 40 do 1º item)');
  s = await resumoDe(w);
  assert.deepStrictEqual([s.quantidade, s.valor_devolvido, s.na_regra_antiga, s.sem_valor, porSku(s)], [4, 300, 0, 1, [['SKU-A', 2, 200], ['SKU-B', 1, 100]]], 'depois: R$ 300 no lugar de R$ 450');
  /* a da regra antiga cuja leitura FALHA fica como estava — com o valor de antes, ainda contada na regra antiga — até a coleta seguinte */
  { const w2 = mundo({ reclamacoes: [], retornos: { A5: 500 }, pedidos: { O1: pedido('O1', [item('MLB1', 100, 3, 'SKU-A')]) } }, { devolucoes: { A5: antigo('A5', 'O1', 'SKU-A', 300) }, atualizado: AGORA, ok_em: AGORA });
    let r2 = await ML.coletarDevolucoesML(w2.ctx, 60);
    assert.deepStrictEqual([r2.recalculo.refeitas, r2.na_regra_antiga, r2.sem_detalhe, w2.dev('A5').regra, w2.dev('A5').valor_item, w2.dev('A5').valor_antes, w2.dev('A5').detalhe_tentativas], [0, 1, 1, undefined, 300, undefined, 1], 'a leitura falhou: nada é trocado, e a coleta diz que falta uma');
    assert.deepStrictEqual([r2.ok, r2.detalhes_falharam, r2.detalhados_agora, w2.arquivo.v.ok_em], [false, 1, 0, AGORA], '(Codex #1284) e não sai como boa');
    const s2 = await resumoDe(w2);
    assert.deepStrictEqual([s2.valor_devolvido, s2.na_regra_antiga], [300, 1]);
    w2.m.retornos.A5 = retorno([linha('O1', 'MLB1', 1, 3)]);
    r2 = await ML.coletarDevolucoesML(w2.ctx, 60);
    assert.deepStrictEqual([r2.recalculo, r2.na_regra_antiga, w2.dev('A5').valor_antes, w2.dev('A5').valor_item], [{ refeitas: 1, valor_antes: 300, valor_depois: 100, ficaram_sem_valor: 0, sem_comparacao: 0 }, 0, 300, 100]);
    w.usar(); }
  /* a coleta seguinte não refaz de novo, e o valor de antes não é trocado */
  r = await ML.coletarDevolucoesML(w.ctx, 60);
  assert.deepStrictEqual([r.detalhados_agora, r.recalculo.refeitas, w.dev('A1').valor_antes], [0, 0, 300]);
  /* `refazer`: relê as da regra nova também (o ML mudou a resposta) — sem contar como recálculo da regra antiga */
  r = await ML.coletarDevolucoesML(w.ctx, 60, { refazer: true });
  assert.deepStrictEqual([r.reprocessados, r.detalhados_agora, r.recalculo.refeitas, w.dev('N1').valor_item, w.dev('N1').refazer, w.dev('A1').valor_antes, r.sem_detalhe], [6, 6, 0, 200, undefined, 300, 0], 'o refazer releu (a N1 agora devolveu 2: R$ 200)');

  /* ═══ C2 — O ANTES E O DEPOIS SÃO PELA CONTA DO RESUMO (Codex #1284) ═══
     "uma devolução antiga de R$ 100 com um item conhecido de R$ 50 e um que não casa: a coleta dizia R$ 100 → R$ 0, e o painel muda pra R$ 50" */
  { const m = { reclamacoes: [],
      retornos: { M1: retorno([linha('OM', 'MLB-M1', 1, 1), linha('OM', 'MLB-NAOCASA', 1, 1)]),      /* dois itens: um casa (R$ 50), o outro não */
        M2: retorno([linha('O1', 'MLB1', 1, 3)]),                                                  /* estava como "sem devolução" — e agora tem */
        M3: retorno([linha('O1', 'MLB1', 1, 3)], { status: 'cancelled' }),                         /* entrava no total — e a devolução foi cancelada */
        M4: retorno([linha('O1', 'MLB1', 1, 3)]) },
      pedidos: { OM: pedido('OM', [item('MLB-M1', 50, 1, 'SKU-M1'), item('MLB-M2', 60, 1, 'SKU-M2')]), O1: pedido('O1', [item('MLB1', 100, 3, 'SKU-A')]) } };
    w = mundo(m, { devolucoes: { M1: antigo('M1', 'OM', 'SKU-M1', 100), M2: antigo('M2', 'O1', 'SKU-A', 999, { sem_retorno: true }), M3: antigo('M3', 'O1', 'SKU-A', 300, { status_retorno: 'shipped' }), M4: antigo('M4', 'O1', 'SKU-A', 300) }, atualizado: AGORA, ok_em: AGORA });
    const s1 = await resumoDe(w);
    assert.deepStrictEqual([s1.quantidade, s1.valor_devolvido, s1.reclamacoes_sem_devolucao], [3, 700, 1], 'antes: 100 + 300 + 300 (a sem devolução não entrava)');
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.ok, r.recalculo], [true, { refeitas: 4, valor_antes: 700, valor_depois: 250, ficaram_sem_valor: 1, sem_comparacao: 0 }],
      'a de dois itens soma o que TEM valor (R$ 100 → R$ 50, não → R$ 0); a que não entrava soma zero no antes (não os R$ 999 guardados); a cancelada, zero no depois');
    const s2 = await resumoDe(w);
    assert.deepStrictEqual([s2.quantidade, s2.valor_devolvido, s2.sem_valor, s2.nao_concretizadas, s2.reclamacoes_sem_devolucao, s2.na_regra_antiga], [3, 250, 1, 1, 0, 0], 'depois: 50 + 100 + 100');
    assert.strictEqual(Math.round((s1.valor_devolvido - s2.valor_devolvido) * 100), Math.round((r.recalculo.valor_antes - r.recalculo.valor_depois) * 100), 'a diferença que a coleta diz É a diferença do total do painel');
    assert.deepStrictEqual([w.dev('M1').valor_item, w.dev('M1').valor_antes, w.dev('M2').valor_antes, w.dev('M3').valor_antes], [null, 100, 999, 300], 'o valor guardado de antes continua em cada uma');
    /* a que não tinha o SKU guardado: o painel usava o histórico de vendas — a coleta não sabe quanto era: fora da comparação, e contada */
    w = mundo({ reclamacoes: [], retornos: { H9: retorno([linha('O1', 'MLB1', 1, 3)]), M4: retorno([linha('O1', 'MLB1', 1, 3)]) }, pedidos: { O1: pedido('O1', [item('MLB1', 100, 3, 'SKU-A')]) } },
      { devolucoes: { H9: antigo('H9', 'O1', null, 77), M4: antigo('M4', 'O1', 'SKU-A', 300) }, atualizado: AGORA, ok_em: AGORA });
    const h1 = await resumoDe(w, { buscarNoHistorico: async () => ({ O1: { sku: 'SKU-A', nome: 'do histórico', valor: 40 } }) });
    assert.strictEqual(h1.valor_devolvido, 340, 'antes, no painel: os R$ 40 do histórico (não os R$ 77 guardados sem SKU) + R$ 300');
    r = await ML.coletarDevolucoesML(w.ctx, 60);
    assert.deepStrictEqual([r.recalculo, w.dev('H9').valor_antes, w.dev('H9').valor_item], [{ refeitas: 2, valor_antes: 300, valor_depois: 100, ficaram_sem_valor: 0, sem_comparacao: 1 }, 77, 100]); }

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
      [30, { skus: 6, qtd: 6 + 7 + 8 + 9 + 1 + 1, valor: 31 + 32 + 33 + 34 + 50 + 7, sem_qtd: 0, sem_valor: 0 }, total, total, 37, 2, 1, 1], 'a lista de 30 + os demais somados = o total (antes: o corte sumia com o resto sem dizer)'); }

  /* o item com SKU e quantidade, mas SEM valor (o pedido veio sem o preço): as unidades entram na linha do SKU (é fato), o valor não —
     e a devolução conta como sem valor */
  { w = mundo({}, { devolucoes: { U1: { claim_id: 'U1', order_id: 'OU', criado_em: AGORA, status: 'closed', regra: 2, detalhe_em: 'x', itens: [{ sku: 'SKU-U', qtd_devolvida: 2, valor: null }, { sku: 'SKU-W', qtd_devolvida: 1, valor: 9 }] } }, atualizado: AGORA, ok_em: AGORA });
    s = await resumoDe(w);
    assert.deepStrictEqual([porSku(s), s.valor_devolvido, s.sem_valor, s.quantidade], [[['SKU-U', 2, null], ['SKU-W', 1, 9]], 9, 1, 1]); }

  /* ═══ F — (14/12, revisão do Codex de 14/12, R13) O DESFECHO DA DEVOLUÇÃO: o detalhe era lido uma vez só. O caso dele: reclamação
     aberta, etiqueta gerada e R$ 100 retidos; depois o ML encerra a reclamação, cancela o retorno e libera o dinheiro — a coleta
     normal seguia com R$ 100 e uma retenção; só o `refazer` à mão zerava ═══ */
  {
    const ML1 = { reclamacoes: [reclamacao('R1', 'OR1', { status: 'opened', stage: 'claim', last_updated: '2026-12-10T10:00:00.000Z' }), reclamacao('R2', 'OR2', { last_updated: '2026-12-10T10:00:00.000Z' })],
      retornos: { R1: retorno([linha('OR1', 'MLB-R1', 1, 1)], { status: 'label_generated', status_money: 'retained' }), R2: retorno([linha('OR2', 'MLB-R2', 1, 1)]) },
      pedidos: { OR1: pedido('OR1', [item('MLB-R1', 100, 1, 'SKU-R1')]), OR2: pedido('OR2', [item('MLB-R2', 40, 1, 'SKU-R2')]) } };
    const f = mundo(ML1);
    let rf = await ML.coletarDevolucoesML(f.ctx, 60);
    let rs = await resumoDe(f);
    assert.deepStrictEqual([rf.ok, rf.detalhados_agora, rs.valor_devolvido, rs.ainda_com_dinheiro_retido, rs.nao_concretizadas], [true, 2, 140, 1, 0], 'a 1ª coleta: R$ 100 retidos (e os R$ 40 do R2)');
    /* o ML encerra a reclamação, cancela o retorno e libera o dinheiro */
    ML1.reclamacoes[0] = reclamacao('R1', 'OR1', { status: 'closed', stage: 'claim', last_updated: '2026-12-11T09:00:00.000Z' });
    ML1.retornos.R1 = retorno([linha('OR1', 'MLB-R1', 1, 1)], { status: 'cancelled', status_money: 'available' });
    let n0 = f.idas.length;
    rf = await ML.coletarDevolucoesML(f.ctx, 60);
    rs = await resumoDe(f);
    assert.deepStrictEqual([rf.ok, rf.detalhados_agora, rs.valor_devolvido, rs.ainda_com_dinheiro_retido, rs.nao_concretizadas, f.dev('R1').status_retorno, f.dev('R1').reconsultar],
      [true, 1, 40, 0, 1, 'cancelled', undefined], 'a coleta NORMAL seguinte relê a que mudou: R$ 0 dela, nenhum retido, uma não concretizada — é o achado do Codex');
    assert.deepStrictEqual(f.idas.slice(n0).filter((u) => /returns$/.test(u)), ['/post-purchase/v2/claims/R1/returns'], 'só a que mudou é relida (o R2, fechado e sem mudança, não)');
    /* parada (fechada, sem mudança, dinheiro não retido): não é relida de novo */
    n0 = f.idas.length;
    rf = await ML.coletarDevolucoesML(f.ctx, 60);
    assert.deepStrictEqual([rf.detalhados_agora, f.idas.slice(n0).filter((u) => /returns$/.test(u))], [0, []], 'sem mudança e sem nada em aberto: nada é relido');
    /* a mudança só da ETAPA (ou só da hora da última mudança) também relê */
    ML1.reclamacoes[1] = reclamacao('R2', 'OR2', { stage: 'dispute', last_updated: '2026-12-10T10:00:00.000Z' });
    n0 = f.idas.length;
    rf = await ML.coletarDevolucoesML(f.ctx, 60);
    assert.deepStrictEqual(f.idas.slice(n0).filter((u) => /returns$/.test(u)), ['/post-purchase/v2/claims/R2/returns'], 'a etapa mudou: relê');
    ML1.reclamacoes[1] = reclamacao('R2', 'OR2', { stage: 'dispute', last_updated: '2026-12-12T08:00:00.000Z' });
    n0 = f.idas.length;
    rf = await ML.coletarDevolucoesML(f.ctx, 60);
    assert.deepStrictEqual(f.idas.slice(n0).filter((u) => /returns$/.test(u)), ['/post-purchase/v2/claims/R2/returns'], 'a hora da última mudança mudou: relê');
    /* a releitura que FALHA não perde a marca: a coleta seguinte relê (e a coleta diz que falhou) */
    ML1.reclamacoes[1] = reclamacao('R2', 'OR2', { status: 'opened', stage: 'dispute', last_updated: '2026-12-13T08:00:00.000Z' });
    ML1.retornos.R2 = 500;
    rf = await ML.coletarDevolucoesML(f.ctx, 60);
    assert.deepStrictEqual([rf.ok, rf.detalhes_falharam, f.dev('R2').reconsultar], [false, 1, true], 'a releitura falhou: a marca fica');
    /* aberta, mesmo com o dinheiro já não retido: relida a cada coleta enquanto estiver aberta */
    ML1.retornos.R2 = retorno([linha('OR2', 'MLB-R2', 1, 1)], { status: 'shipped', status_money: 'refunded' });
    for (let k = 0; k < 2; k++) {
      n0 = f.idas.length;
      rf = await ML.coletarDevolucoesML(f.ctx, 60);
      assert.deepStrictEqual([rf.ok, f.idas.slice(n0).filter((u) => /returns$/.test(u))], [true, ['/post-purchase/v2/claims/R2/returns']], 'aberta: relida (coleta ' + (k + 1) + ')');
    }
    /* fechada, mas com o DINHEIRO RETIDO (o retorno chegou e o ML ainda segura): relida enquanto estiver retido; liberado, para */
    const ML2 = { reclamacoes: [reclamacao('R4', 'OR4')], retornos: { R4: retorno([linha('OR4', 'MLB-R4', 1, 1)], { status: 'delivered', status_money: 'retained' }) },
      pedidos: { OR4: pedido('OR4', [item('MLB-R4', 60, 1, 'SKU-R4')]) } };
    const g = mundo(ML2);
    await ML.coletarDevolucoesML(g.ctx, 60);
    let ng = g.idas.length;
    await ML.coletarDevolucoesML(g.ctx, 60);
    assert.deepStrictEqual(g.idas.slice(ng).filter((u) => /returns$/.test(u)), ['/post-purchase/v2/claims/R4/returns'], 'fechada com o dinheiro retido: relida');
    ML2.retornos.R4 = retorno([linha('OR4', 'MLB-R4', 1, 1)], { status: 'delivered', status_money: 'refunded' });
    await ML.coletarDevolucoesML(g.ctx, 60);
    ng = g.idas.length;
    await ML.coletarDevolucoesML(g.ctx, 60);
    assert.deepStrictEqual([g.dev('R4').dinheiro, g.idas.slice(ng).filter((u) => /returns$/.test(u))], ['refunded', []], 'o dinheiro saiu da retenção: para de reler');
    f.usar();
    /* a que está em aberto vai DEPOIS da que ainda não tem detalhe, no teto do lote */
    ML1.reclamacoes.push(reclamacao('R3', 'OR3'));
    ML1.retornos.R3 = retorno([linha('OR3', 'MLB-R3', 1, 1)]); ML1.pedidos.OR3 = pedido('OR3', [item('MLB-R3', 5, 1, 'SKU-R3')]);
    n0 = f.idas.length;
    rf = await ML.coletarDevolucoesML(f.ctx, 60, { lote: 1 });
    assert.deepStrictEqual([f.idas.slice(n0).filter((u) => /returns$/.test(u)), rf.sem_detalhe], [['/post-purchase/v2/claims/R3/returns'], 0], 'no teto de 1: a nova primeiro');

    /* (Codex #1308) a relida que falha NO MEIO — o retorno lido (o dinheiro liberado), o pedido não — fica marcada e é relida na
       coleta seguinte (antes: já não estava retida nem aberta, saía da fila com os itens e o valor de antes, e a coleta seguinte
       saía boa sem relê-la); e o `na_fila` não fica negativo (a relida que falhou não está em `sem_detalhe`) */
    const ML3 = { reclamacoes: [reclamacao('R5', 'OR5')], retornos: { R5: retorno([linha('OR5', 'MLB-R5', 1, 1)], { status: 'delivered', status_money: 'retained' }) },
      pedidos: { OR5: pedido('OR5', [item('MLB-R5', 30, 1, 'SKU-R5')]) } };
    const h = mundo(ML3);
    await ML.coletarDevolucoesML(h.ctx, 60);
    ML3.retornos.R5 = retorno([linha('OR5', 'MLB-R5', 1, 1)], { status: 'delivered', status_money: 'refunded' });
    ML3.pedidos.OR5 = 500;
    let rh = await ML.coletarDevolucoesML(h.ctx, 60);
    assert.deepStrictEqual([rh.ok, rh.detalhes_falharam, rh.sem_detalhe, rh.na_fila, h.dev('R5').dinheiro, h.dev('R5').reconsultar], [false, 1, 0, 0, 'refunded', true],
      'a relida falhou no pedido: a coleta não sai boa, a marca fica (e nada na fila)');
    ML3.pedidos.OR5 = pedido('OR5', [item('MLB-R5', 30, 1, 'SKU-R5')]);
    let nh = h.idas.length;
    rh = await ML.coletarDevolucoesML(h.ctx, 60);
    assert.deepStrictEqual([rh.ok, rh.detalhados_agora, h.idas.slice(nh).filter((u) => /returns$|^\/orders\//.test(u)), h.dev('R5').reconsultar], [true, 1, ['/post-purchase/v2/claims/R5/returns', '/orders/OR5'], undefined],
      'a coleta seguinte relê a que falhou — e, relida, a marca sai');
    nh = h.idas.length;
    await ML.coletarDevolucoesML(h.ctx, 60);
    assert.deepStrictEqual(h.idas.slice(nh).filter((u) => /returns$/.test(u)), [], 'relida inteira (e o dinheiro liberado): para de reler');

    /* (Codex #1308) mais em aberto do que cabe no lote: elas se REVEZAM — a relida há mais tempo vai na frente (antes: com o lote de
       1, a 1ª da lista era relida a cada coleta e a outra nunca) */
    const ML4 = { reclamacoes: [reclamacao('R6', 'OR6'), reclamacao('R7', 'OR7')],
      retornos: { R6: retorno([linha('OR6', 'MLB-R6', 1, 1)], { status_money: 'retained' }), R7: retorno([linha('OR7', 'MLB-R7', 1, 1)], { status_money: 'retained' }) },
      pedidos: { OR6: pedido('OR6', [item('MLB-R6', 10, 1, 'SKU-R6')]), OR7: pedido('OR7', [item('MLB-R7', 20, 1, 'SKU-R7')]) } };
    const q = mundo(ML4);
    await ML.coletarDevolucoesML(q.ctx, 60);
    q.arquivo.v.devolucoes.R6.detalhe_em = '2026-12-02T10:00:00.000Z';   /* (o R7 foi relido há mais tempo que o R6) */
    q.arquivo.v.devolucoes.R7.detalhe_em = '2026-12-01T10:00:00.000Z';
    /* a hora de cada coleta é diferente: o rodízio é pela hora. 25/12: a 1ª volta não esperava — na máquina rápida duas coletas caíam no
       mesmo milissegundo, empatavam, e o CI ficou vermelho quatro vezes sem defeito nenhum. Espera o relógio ANDAR, não um tempo fixo */
    const pausa = async () => { const de = Date.now(); do { await new Promise((ok) => _st(ok, 3)); } while (Date.now() <= de); };
    const relidas = [];
    for (let k = 0; k < 3; k++) {
      await pausa();
      const nq = q.idas.length;
      const rq = await ML.coletarDevolucoesML(q.ctx, 60, { lote: 1 });
      assert.strictEqual(rq.ok, true, 'coleta ' + (k + 1) + ' no teto de 1');
      relidas.push(q.idas.slice(nq).filter((u) => /returns$/.test(u)).map((u) => u.split('/')[4]).join(','));
    }
    assert.deepStrictEqual(relidas, ['R7', 'R6', 'R7'], 'no teto de 1, as duas retidas se revezam (a relida há mais tempo primeiro)');

    /* (Codex #1308, 3ª revisão) a que FALHA não segura as outras: ela entra no rodízio pela hora da falha. Antes, a relida que falhava
       ficava marcada pra reler e passava na frente das em aberto a cada coleta (com o lote de 1: só ela, pra sempre); e a nova que
       falha (sem detalhe) passava na frente de todas as relidas */
    const lerLote1 = async (w) => { await pausa(); const n = w.idas.length; await ML.coletarDevolucoesML(w.ctx, 60, { lote: 1 });
      return w.idas.slice(n).filter((u) => /returns$/.test(u)).map((u) => u.split('/')[4]).join(','); };
    const ML5 = { reclamacoes: [reclamacao('R8', 'OR8'), reclamacao('R9', 'OR9')],
      retornos: { R8: retorno([linha('OR8', 'MLB-R8', 1, 1)], { status_money: 'retained' }), R9: retorno([linha('OR9', 'MLB-R9', 1, 1)], { status_money: 'retained' }) },
      pedidos: { OR8: pedido('OR8', [item('MLB-R8', 10, 1, 'SKU-R8')]), OR9: pedido('OR9', [item('MLB-R9', 20, 1, 'SKU-R9')]) } };
    const v = mundo(ML5);
    await ML.coletarDevolucoesML(v.ctx, 60);
    v.arquivo.v.devolucoes.R8.detalhe_em = '2026-12-01T10:00:00.000Z'; v.arquivo.v.devolucoes.R9.detalhe_em = '2026-12-02T10:00:00.000Z';
    ML5.retornos.R8 = 500;   /* (o ML não responde o retorno do R8 — e não volta a responder) */
    const vez5 = [];
    for (let k = 0; k < 4; k++) vez5.push(await lerLote1(v));
    assert.deepStrictEqual([vez5, v.dev('R8').detalhe_tentativas, typeof v.dev('R8').detalhe_falhou_em, v.dev('R9').detalhe_falhou_em], [['R8', 'R9', 'R8', 'R9'], 2, 'string', undefined],
      'a relida que falha vai pro fim do rodízio: a outra retida também é relida (o achado do Codex: 4 coletas só no R8)');
    ML5.retornos.R8 = retorno([linha('OR8', 'MLB-R8', 1, 1)], { status_money: 'retained' });
    await lerLote1(v);
    assert.deepStrictEqual([v.dev('R8').detalhe_tentativas, v.dev('R8').detalhe_falhou_em, v.dev('R8').reconsultar], [undefined, undefined, undefined], 'o ML voltou: relida, a falha sai');
    /* a NOVA que falha (sem detalhe nenhum) também não segura a relida das em aberto */
    const ML6 = { reclamacoes: [reclamacao('R10', 'OR10'), reclamacao('R11', 'OR11')],
      retornos: { R10: 500, R11: retorno([linha('OR11', 'MLB-R11', 1, 1)], { status_money: 'retained' }) },
      pedidos: { OR11: pedido('OR11', [item('MLB-R11', 15, 1, 'SKU-R11')]) } };
    const u6 = mundo(ML6);
    const vez6 = [];
    for (let k = 0; k < 4; k++) vez6.push(await lerLote1(u6));
    assert.deepStrictEqual(vez6, ['R10', 'R11', 'R10', 'R11'], 'a nova que falha e a retida se revezam (antes: só a nova, pra sempre)');
  }

  /* ═══ E — o texto pro resumo da madrugada ═══ */
  assert.strictEqual(ML.textoDaColeta({ novas: 2, vistas: 9, detalhados_agora: 5, guardadas: 40, recalculo: { refeitas: 0 }, na_regra_antiga: 0 }), '2 novas de 9 vistas · 5 detalhadas · 40 no total');
  assert.strictEqual(ML.textoDaColeta({ novas: 0, vistas: 9, detalhados_agora: 120, guardadas: 400, recalculo: { refeitas: 118, valor_antes: 12345.6, valor_depois: 8000, ficaram_sem_valor: 3 }, na_regra_antiga: 77 }),
    '0 novas de 9 vistas · 120 detalhadas · 400 no total · 118 refeitas da regra antiga: R$ 12345,60 → R$ 8000,00 (3 sem valor) · 77 ainda na regra antiga');
  assert.strictEqual(ML.textoDaColeta({ novas: 0, vistas: 9, detalhados_agora: 7, guardadas: 400, recalculo: { refeitas: 7, valor_antes: 700, valor_depois: 250, ficaram_sem_valor: 1, sem_comparacao: 2 }, na_regra_antiga: 0 }),
    '0 novas de 9 vistas · 7 detalhadas · 400 no total · 7 refeitas da regra antiga: R$ 700,00 → R$ 250,00 (1 sem valor; 2 fora da comparação: o valor de antes vinha do histórico de vendas)');
  assert.strictEqual(ML.textoDaColeta({ novas: 0, vistas: 9, detalhados_agora: 7, guardadas: 400, recalculo: { refeitas: 7, valor_antes: 700, valor_depois: 250, ficaram_sem_valor: 0, sem_comparacao: 2 }, na_regra_antiga: 0 }),
    '0 novas de 9 vistas · 7 detalhadas · 400 no total · 7 refeitas da regra antiga: R$ 700,00 → R$ 250,00 (2 fora da comparação: o valor de antes vinha do histórico de vendas)');
  /* ═══ H — (23/12, auditoria do Codex de 14/12, A114) A RESPOSTA VAZIA DO ML NÃO APAGA O QUE ESTAVA GUARDADO. O caso dele: R$ 100
     retidos; a reclamação é encerrada e o detalhe volta 200 com um objeto vazio — a coleta dizia "sucesso", tirava a retenção e a
     marca de reler; na rodada seguinte, com o cancelamento de verdade, nem consultava o detalhe ═══ */
  for (const vazio of [{}, { orders: [] }, { status: '  ', status_money: 'available', orders: [] }]) {
    const MLH = { reclamacoes: [reclamacao('H1', 'OH1', { status: 'opened', last_updated: '2026-12-10T10:00:00.000Z' })],
      retornos: { H1: retorno([linha('OH1', 'MLB-H1', 1, 1)], { status: 'label_generated', status_money: 'retained' }) },
      pedidos: { OH1: pedido('OH1', [item('MLB-H1', 100, 1, 'SKU-H1')]) } };
    const h = mundo(MLH);
    let rh = await ML.coletarDevolucoesML(h.ctx, 60);
    let sh = await resumoDe(h);
    assert.deepStrictEqual([rh.ok, sh.valor_devolvido, sh.ainda_com_dinheiro_retido], [true, 100, 1], '[A114] o ponto de partida: R$ 100 retidos');
    const okEm = h.arquivo.v.ok_em, detalheEm = h.dev('H1').detalhe_em;
    /* a reclamação é encerrada e o detalhe volta vazio */
    MLH.reclamacoes[0] = reclamacao('H1', 'OH1', { status: 'closed', last_updated: '2026-12-11T09:00:00.000Z' });
    MLH.retornos.H1 = vazio;
    rh = await ML.coletarDevolucoesML(h.ctx, 60);
    sh = await resumoDe(h);
    const d = h.dev('H1');
    assert.deepStrictEqual([rh.ok, rh.detalhados_agora, rh.detalhes_falharam, /reclamação H1 — o retorno: resposta sem o estado do retorno/.test(rh.erro || ''), h.arquivo.v.ok_em === okEm],
      [false, 0, 1, true, true], '[A114] o retorno vazio (' + JSON.stringify(vazio) + ') é FALHA de leitura: a coleta não sai como boa — veio: ' + rh.erro);
    assert.deepStrictEqual([d.status_retorno, d.dinheiro, d.valor_item, d.itens.length, d.detalhe_em === detalheEm, d.reconsultar, sh.valor_devolvido, sh.ainda_com_dinheiro_retido],
      ['label_generated', 'retained', 100, 1, true, true, 100, 1], '[A114] e NADA do que estava guardado é apagado: o estado, a retenção, o item, o valor — e fica marcada pra reler');
    /* a rodada seguinte, com o cancelamento de verdade: o detalhe É consultado e a retenção sai */
    MLH.retornos.H1 = retorno([linha('OH1', 'MLB-H1', 1, 1)], { status: 'cancelled', status_money: 'available' });
    const nh = h.idas.length;
    rh = await ML.coletarDevolucoesML(h.ctx, 60);
    sh = await resumoDe(h);
    assert.deepStrictEqual([h.idas.slice(nh).filter((u) => /returns$/.test(u)), rh.ok, h.dev('H1').status_retorno, h.dev('H1').reconsultar, sh.valor_devolvido, sh.ainda_com_dinheiro_retido, sh.nao_concretizadas],
      [['/post-purchase/v2/claims/H1/returns'], true, 'cancelled', undefined, 0, 0, 1], '[A114] na rodada seguinte o detalhe é relido e os R$ 100 saem do total');
  }
  /* o PEDIDO vazio (200 com objeto vazio, ou sem os itens) também não é o pedido: os itens e o valor guardados ficam */
  for (const pedidoVazio of [{}, { id: 'OH2' }, { order_items: [] }]) {
    const MLH = { reclamacoes: [reclamacao('H2', 'OH2', { status: 'opened' })], retornos: { H2: retorno([linha('OH2', 'MLB-H2', 1, 1)], { status: 'shipped', status_money: 'retained' }) }, pedidos: { OH2: pedido('OH2', [item('MLB-H2', 70, 1, 'SKU-H2')]) } };
    const h = mundo(MLH);
    await ML.coletarDevolucoesML(h.ctx, 60);
    MLH.pedidos.OH2 = pedidoVazio;
    const rh = await ML.coletarDevolucoesML(h.ctx, 60);
    assert.deepStrictEqual([rh.ok, rh.detalhes_falharam, /o pedido OH2: resposta sem o pedido/.test(rh.erro || ''), h.dev('H2').valor_item, h.dev('H2').sku, h.dev('H2').reconsultar],
      [false, 1, true, 70, 'SKU-H2', true], '[A114] o pedido vazio (' + JSON.stringify(pedidoVazio) + ') é falha de leitura: o item e os R$ 70 guardados ficam — veio: ' + rh.erro);
  }
  /* os tratamentos de 404 documentados seguem: sem retorno (reclamação nova) e pedido que não existe pra conta */
  { const h = mundo({ reclamacoes: [reclamacao('H3', 'OH3')], retornos: {}, pedidos: {} });
    const rh = await ML.coletarDevolucoesML(h.ctx, 60);
    assert.deepStrictEqual([rh.ok, rh.detalhados_agora, h.dev('H3').sem_retorno], [true, 1, true], '[A114] o 404 do retorno (reclamação sem devolução) e o do pedido continuam sendo resposta, não falha'); }

  /* ═══ F ═══ 28/12 (Codex A109, A110, A111, A112, A115, A116) */
  { /* A109: a reclamação encerrada, o dinheiro já devolvido e o retorno ainda no caminho: relido até chegar, e só até chegar */
    const m = { reclamacoes: [reclamacao('T1', 'OT1')], retornos: { T1: retorno([linha('OT1', 'MLB-T1', 1, 1)], { status: 'shipped' }) }, pedidos: { OT1: pedido('OT1', [item('MLB-T1', 60, 1, 'SKU-T1')]) } }, h = mundo(m), leu = async () => { const k = h.idas.length; await ML.coletarDevolucoesML(h.ctx, 60); return h.idas.slice(k).filter((u) => /returns$/.test(u)).length; };
    assert.deepStrictEqual([await leu(), await leu()], [1, 1], '[A109] no caminho: relê');
    m.retornos.T1 = retorno([linha('OT1', 'MLB-T1', 1, 1)]); assert.deepStrictEqual([await leu(), h.dev('T1').status_retorno, (await resumoDe(h)).por_status, await leu()], [1, 'delivered', { delivered: 1 }, 0], '[A109] chegou: o painel sabe, e para de perguntar');
    for (const [st, vezes] of [['label_generated', 1], ['pending_delivered', 1], ['cancelled', 0], ['closed', 0], ['not_delivered', 0], ['failed', 0], ['expired', 0]]) { m.retornos.T1.status = st; h.arquivo.v.devolucoes.T1.status_retorno = st; assert.strictEqual(await leu(), vezes, '[A109] ' + st); }
    m.retornos.T1.status = 'delivered'; m.reclamacoes = [reclamacao('T1', 'OT1', { status: 'opened' })]; assert.deepStrictEqual([await leu(), await leu()], [1, 1], '[R13] a reclamação aberta é relida mesmo com o produto já entregue');
    m.retornos.T1.status = 'shipped'; Object.assign(h.arquivo.v.devolucoes.T1, { status_retorno: 'shipped', criado_em: new Date(Date.now() - 130 * 86400000).toISOString() }); m.reclamacoes = []; assert.strictEqual(await leu(), 0, '[A109] quatro meses depois: não pergunta mais'); }
  { /* A110: a variação 9 não é a 1, mesmo sem o anúncio e num pedido de um item só */
    const P = pedido('OV', [item('MLB-V', 100, 1, 'V-1', 1)]), L = (v) => ({ order_id: 'OV', variation_id: v, return_quantity: 1 }), I = (v) => { const x = ML.itensDaDevolucao([L(v)], { OV: P }, 'OV')[0]; return [x.sku, x.preco_unitario, x.valor, x.variacao_id]; };
    assert.deepStrictEqual([I(9), I(1), I(undefined)], [[null, null, null, '9'], ['V-1', 100, 100, '1'], ['V-1', 100, 100, '1']], '[A110]');
    assert.strictEqual(ML.itensDaDevolucao([L(9)], { OV: pedido('OV', [item('MLB-V', 100, 1, 'V-1')]) }, 'OV')[0].valor, 100, '[A110] o pedido não diz a variação: não há conflito');
    /* o guardado antes da conferência é relido UMA vez, e depois das que esperam */
    const h = mundo({ reclamacoes: [reclamacao('V1', 'OV'), reclamacao('V2', 'OV2')], retornos: { V1: retorno([L(9)]), V2: retorno([linha('OV2', 'MLB-V2', 1, 1)]) }, pedidos: { OV: P, OV2: pedido('OV2', [item('MLB-V2', 10, 1, 'S2')]) } });
    await ML.coletarDevolucoesML(h.ctx, 60); const g = h.arquivo.v.devolucoes; delete g.V1.casamento; Object.assign(g.V1.itens[0], { sku: 'V-1', valor: 100 }); delete g.V2.casamento; delete g.V2.detalhe_em;
    let k = h.idas.length; await ML.coletarDevolucoesML(h.ctx, 60, { lote: 1 }); const vias = () => h.idas.slice(k).filter((u) => /returns$/.test(u)).map((u) => /claims\/(\w+)/.exec(u)[1]);
    assert.deepStrictEqual(vias(), ['V2'], '[A110] a que não tem detalhe vai na frente'); k = h.idas.length; await ML.coletarDevolucoesML(h.ctx, 60); await ML.coletarDevolucoesML(h.ctx, 60);
    assert.deepStrictEqual([vias(), h.dev('V1').itens[0].valor, h.dev('V1').sku, (await resumoDe(h)).sem_valor], [['V1'], null, null, 1], '[A110] relida uma vez: o preço da outra variação sai'); }
  { /* A111 e A112: o que não se sabe é null; a devolução de vários produtos diz cada um, em qualquer ordem */
    const D = (id, itens, o) => ({ [id]: Object.assign({ claim_id: id, order_id: 'O' + id, status: 'closed', status_retorno: 'delivered', criado_em: AGORA, regra: 2, casamento: 2, detalhe_em: AGORA, itens, custo_retorno: 0 }, o) }), X = (sku, q, v) => ({ sku, nome: 'n ' + sku, qtd_devolvida: q, valor: v, item_id: 'i' + sku });
    const res = (...l) => resumoDe(mundo({}, { devolucoes: Object.assign({}, ...l), ok_em: AGORA })), linhaDe = (s, k) => { const x = s.por_sku.find((y) => y.sku === k); return [x.qtd, x.valor, x.sem_qtd, x.sem_valor]; };
    let s = await res(D('1', [X('A', null, null)]), D('2', [X('B', 1, 50)]), D('3', [X('B', null, null)])); assert.deepStrictEqual([linhaDe(s, 'A'), linhaDe(s, 'B'), s.sem_valor, s.valor_devolvido], [[null, null, 1, 1], [1, 50, 1, 1], 2, 50], '[A111]');
    s = await res(...Array.from({ length: 32 }, (_, i) => D('m' + i, [X('S' + i, i < 30 ? 5 : null, i < 31 ? 10 : null)]))); assert.deepStrictEqual(s.demais_skus, { skus: 2, qtd: 0, valor: 10, sem_qtd: 2, sem_valor: 1 }, '[A111] fora das 30');
    const c = { custo_retorno: 10, qtd_devolvida: 3 }, ida = await res(D('1', [X('A', 1, 30), X('B', 2, 60)], c)), volta = await res(D('1', [X('B', 2, 60), X('A', 1, 30)], c));
    assert.deepStrictEqual(ida, volta, '[A112] a ordem das linhas não muda nada'); assert.deepStrictEqual([ida.maiores[0].sku, ida.maiores[0].produtos, ida.maiores[0].itens, ida.por_sku.map((x) => [x.sku, x.qtd, x.custo_retorno])], [null, 2, [{ sku: 'A', nome: 'n A', qtd: 1, valor: 30 }, { sku: 'B', nome: 'n B', qtd: 2, valor: 60 }], [['B', 2, 6.67], ['A', 1, 3.33]]], '[A112] uma de A e duas de B, e não três de A');
    s = await res(D('1', [X('A', 1, 30), X('A', 1, 30)], c)); assert.deepStrictEqual([s.maiores[0].sku, s.maiores[0].produtos, linhaDe(s, 'A')], ['A', 1, [2, 60, 0, 0]], '[A112] duas linhas do mesmo produto é um produto'); }
  { /* A115: cada devolução num dia só, até o último milésimo */
    const em = async (hora, de) => (await ML.resumoDevolucoesML(mundo({}, { devolucoes: { a: { claim_id: 'a', order_id: 'O', status_retorno: 'delivered', criado_em: hora, regra: 2, itens: [] } } }).ctx, de, de)).quantidade;
    for (const ms of ['59.000', '59.500', '59.999']) assert.deepStrictEqual([await em('2026-12-10T23:59:' + ms + '-03:00', '2026-12-10'), await em('2026-12-10T23:59:' + ms + '-03:00', '2026-12-11')], [1, 0], '[A115] ' + ms);
    assert.deepStrictEqual([await em('2026-12-11T00:00:00.000-03:00', '2026-12-10'), await em('2026-12-11T00:00:00.000-03:00', '2026-12-11')], [0, 1], '[A115] a meia-noite é do dia seguinte'); }
  { /* A116: duas coletas da mesma empresa não se apagam; as de empresas diferentes não se esperam */
    const h = mundo({ reclamacoes: [reclamacao('S1', 'OS1'), reclamacao('S2', 'OS2')], retornos: { S1: retorno([linha('OS1', 'M', 1, 1)]), S2: retorno([linha('OS2', 'M', 1, 1)]) }, pedidos: { OS1: pedido('OS1', [item('M', 1, 1, 'S')]), OS2: pedido('OS2', [item('M', 1, 1, 'S')]) } });
    let solta, buscas = 0; const porta = new Promise((ok2) => { solta = ok2; }); h.m.busca = (st) => { if (st === 'opened') buscas++; return undefined; }; const deVerdade = global.fetch; global.fetch = async (u, o) => { if (/users\/me/.test(u) && buscas === 0) await porta; return deVerdade(u, o); };
    const a = ML.coletarDevolucoesML(h.ctx, 60), b = await ML.coletarDevolucoesML(h.ctx, 60), c = ML.coletarDevolucoesML(h.ctx, 60, { esperar: true });
    assert.deepStrictEqual([b.ok, b.ocupado, /já tem uma coleta.*rodando \(começou às \d\d:\d\d\)/.test(b.erro), buscas], [false, true, true, 0], '[A116] a da tela não começa por cima');
    const outra = await Promise.race([ML.coletarDevolucoesML(Object.assign({}, h.ctx, { CACHE_DIR: '/outra', readJson: () => ({}), writeJson: () => {}, token: 'token-do-teste' }), 60, { x: solta() }).then((x) => (x.ocupado ? 'recusada' : 'andou')), new Promise((ok2) => _st(() => ok2('presa'), 3000))]); assert.strictEqual(outra, 'andou', '[A116] a outra empresa não espera');
    const [ra, rc] = [await a, await c]; assert.deepStrictEqual([ra.ok, ra.novas, rc.ok, rc.novas, Object.keys(h.arquivo.v.devolucoes).length], [true, 2, true, 0, 2], '[A116] a da madrugada espera e parte do que a outra gravou'); global.fetch = deVerdade;
    await assert.rejects(ML.coletarDevolucoesML(Object.assign({}, h.ctx, { readJson: () => { throw new Error('disco'); } }), 60), /disco/); h.usar(); delete h.m.busca; assert.strictEqual((await ML.coletarDevolucoesML(h.ctx, 60)).ok, true, '[A116] a que falhou solta a vez'); }

  assert.strictEqual(ML.textoDaColeta(null), 'sem resposta');

  _chegouAoFim = true;
  console.log('ok — devoluções do ML por item: o item que voltou (anúncio e variação) × a quantidade DEVOLVIDA, nunca o 1º item × a comprada; o que não casa fica sem valor (e é contado); a leitura que falha não carimba e é tentada de novo, sem tomar a vez das novas; o guardado pela regra antiga é refeito com o antes e o depois (pela conta do painel); a leitura que falha, a busca que não dá pra ler e o teto da busca fazem a coleta sair como NÃO boa, com quantas e a 1ª; o total é a soma do detalhamento (a lista + os demais)');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
