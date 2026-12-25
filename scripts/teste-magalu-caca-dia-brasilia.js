'use strict';
/* 23/12 — O DIA DA VENDA DA MAGALU É O DE BRASÍLIA (a venda da noite entrava em dobro).

   O caso (AMBTotal, 01–21/12, pedido a pedido contra o Jodda): 11 vendas da Magalu em dobro no histórico (R$ 1.526,47 a
   mais) — a linha do Bling no dia D e outra `MG-…` no dia D+1; dez das onze vendidas entre 21h e 23h59 de Brasília.
   `purchased_at` vem em UTC e o dia era o corte dos 10 primeiros caracteres.

   Código de PRODUÇÃO: lib/checkout/magalu-caca (`magaluLinhas` e `cacaMagalu`), com a rota da Magalu, o Bling e o Supabase
   de mentira — a rota de mentira corta por dia UTC, como a de verdade (magalu-oauth). */
const assert = require('assert');
const { criarCacaMagalu } = require('../lib/checkout/magalu-caca');

const ped = (code, quando, extra) => Object.assign({ code, id: 'uuid-' + code, purchased_at: quando, status: 'approved', total: 100, itens: [{ sku: 'SK1', desc: 'a', qtd: 1, valor: 100 }] }, extra || {});
function montar(pedidos, base, opc) {
  opc = opc || {};
  const log = [];
  const fetch = async (url) => {
    const u = String(url); log.push('fetch ' + u.replace(/k=[^&]*/, 'k=*').replace(/^http:\/\/127\.0\.0\.1:\d+/, ''));
    const r = (b) => ({ status: 200, ok: true, json: async () => b });
    if (/pedidos-do-dia/.test(u)) { const de = /desde=([\d-]+)/.exec(u)[1], ate = /&ate=([\d-]+)/.exec(u)[1];
      return r({ ok: true, parcial: false, pedidos: pedidos.filter((p) => { const d = String(p.purchased_at).slice(0, 10); return d >= de && d <= ate; }) }); }   // o corte da rota de verdade: dia UTC
    if (/financeiro-lote/.test(u)) return r({ ok: true, pedidos: {} });
    return r(null);
  };
  const supaReq = async (emp, metodo, pq, body) => {
    log.push('supa ' + metodo + ' ' + pq);
    if (metodo === 'GET' && /select=numero_loja,numero_pedido,data_venda,valor_produto/.test(pq)) {
      if (opc.vizinhos === 'fora') return { ok: false, status: 503, body: '' };
      if (opc.vizinhos === 'quebra') throw new Error('ECONNRESET');
      if (opc.vizinhos === 'torto') return { ok: true, status: 200, body: '<html>' };
      const de = /data_venda=gte\.([\d-]+)/.exec(pq)[1], ate = /data_venda=lte\.([\d-]+)/.exec(pq)[1];
      const cods = decodeURIComponent(/numero_loja=in\.\(([^)]*)\)/.exec(pq)[1]).split(',').map((x) => x.replace(/"/g, ''));
      return { ok: true, status: 200, body: JSON.stringify((base || []).filter((l) => cods.includes(l.numero_loja) && (!l.data_venda || (l.data_venda >= de && l.data_venda <= ate)))) };
    }
    if (metodo === 'GET' && /select=numero_loja/.test(pq)) { const de = /data_venda=gte\.([\d-]+)/.exec(pq)[1], ate = /data_venda=lte\.([\d-]+)/.exec(pq)[1];
      return { ok: true, status: 200, body: JSON.stringify((base || []).filter((l) => l.data_venda >= de && l.data_venda <= ate).map((l) => ({ numero_loja: l.numero_loja }))) }; }
    if (metodo === 'GET') return { ok: true, status: 200, body: '[]' };
    return { ok: true, status: metodo === 'POST' ? 201 : 204, body: '' };
  };
  const readJson = (arq, d) => (/_config-fiscal\.json$/.test(arq) ? { aliquotas: { '2026-12': 10, '2027-01': 20 }, taxas: { magalu: 16 } } : (/_custos\.json$/.test(arq) ? { SK1: { custo: 30 } } : d));
  const m = criarCacaMagalu({ empresa: opc.empresa || 'amb', supaReq, blingGet: opc.blingGet || (async () => ({ ok: true, data: { data: [] } })), readJson, CACHE_DIR: '/tmp/x', magaluFreteSkuLer: () => ({ SK1: { media: 9 } }), reparoAtivo: () => false, histCache: () => ({}), fetch });
  return { m, log };
}
const dias = (r) => r.linhas.map((l) => l.numero_loja + '@' + l.data_venda).sort();

(async () => {
  const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
  const _log = console.log; console.log = () => {};
  process.env.ADMIN_KEY = 'adm'; process.env.PORT = '3999';
  let falhou = null;
  try {
    const NOITE = ped('N1', '2026-12-20T00:13:50Z');   // 19/12 21:13 em Brasília (o caso real: 1596370117788523)
    const DIA = ped('D1', '2026-12-19T14:00:00Z');     // 19/12 11:00

    for (const empresa of ['amb', 'girassol', 'good']) {
      /* 1. O BUG: o dia 20 refeito sozinho. O Bling tem a venda no dia 19 (fora da janela, então fora do `jaTem`). Antes: a
            caça gravava MG-N1 no dia 20 → dobro. Agora o dia dela é 19: não é desta janela. */
      let x = montar([NOITE, DIA], [{ numero_loja: 'N1', numero_pedido: '8254', data_venda: '2026-12-19' }], { empresa });
      let r = await x.m.magaluLinhas('2026-12-20', '2026-12-20', empresa, new Set());
      assert.strictEqual(r.erro, null); assert.deepStrictEqual(dias(r), [], empresa + ': a venda das 21h13 do dia 19 não pode virar linha do dia 20 (era o dobro)');
      /* 2. o dia 19 refeito sozinho, com a venda no Bling (jaTem): nada a gravar; SEM o Bling (Full sem XML): entra no dia 19
            — e pra isso a lista tem que ser pedida até o dia 20 em UTC (a venda da noite só existe lá) */
      x = montar([NOITE, DIA], [], { empresa });
      r = await x.m.magaluLinhas('2026-12-19', '2026-12-19', empresa, new Set(['N1', 'D1']));
      assert.deepStrictEqual(dias(r), []);
      x = montar([NOITE, DIA], [], { empresa });
      r = await x.m.magaluLinhas('2026-12-19', '2026-12-19', empresa, new Set());
      assert.deepStrictEqual(dias(r), ['D1@2026-12-19', 'N1@2026-12-19'], empresa + ': a venda da noite que o Bling não tem entra no dia DELA (19), não some nem vai pro 20');
      assert.ok(x.log.some((l) => /pedidos-do-dia\?empresa=[a-z]+&k=\*&desde=2026-12-19&ate=2026-12-20&/.test(l)), empresa + ': a lista tem que ser pedida até o dia seguinte em UTC: ' + x.log[0]);
      assert.ok(r.linhas.every((l) => l.numero_pedido === 'MG-' + l.numero_loja && l.canal === 'magalu' && l.empresa === empresa));
    }

    /* 3. as bordas do fuso (UTC−3): 02:59Z ainda é o dia anterior em Brasília; 03:00Z já é o dia */
    let x = montar([ped('B1', '2026-12-19T02:59:59Z'), ped('B2', '2026-12-19T03:00:00Z'), ped('B3', '2026-12-20T02:59:59Z'), ped('B4', '2026-12-20T03:00:00Z')], []);
    let r = await x.m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set());
    assert.deepStrictEqual(dias(r), ['B2@2026-12-19', 'B3@2026-12-19']);
    /* com fuso escrito (-03:00) é o mesmo instante; data solta (sem hora) vale como veio — não sei a hora real */
    x = montar([ped('F1', '2026-12-19T22:30:00-03:00'), ped('S1', '2026-12-19'), ped('S2', '2026-12-19 23:10:00'), ped('X1', 'lixo'), ped('X2', null)], []);
    r = await x.m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set());
    assert.deepStrictEqual(dias(r), ['F1@2026-12-19', 'S1@2026-12-19', 'S2@2026-12-19']);
    /* a virada do mês e do ano: 01/01 01:00Z é 31/12 em Brasília — o dia E a alíquota (10% de dezembro, não os 20% de janeiro) */
    x = montar([ped('V1', '2027-01-01T01:00:00Z')], []);
    r = await x.m.magaluLinhas('2026-12-31', '2026-12-31', 'amb', new Set());
    assert.deepStrictEqual(dias(r), ['V1@2026-12-31']); assert.strictEqual(r.linhas[0].imposto, 10, 'o imposto é o do mês de Brasília');
    r = await montar([ped('V1', '2027-01-01T01:00:00Z')], []).m.magaluLinhas('2027-01-01', '2027-01-01', 'amb', new Set());
    assert.deepStrictEqual(dias(r), []);
    /* cancelada na noite: continua saindo como cancelada do dia de Brasília */
    r = await montar([ped('C1', '2026-12-20T00:30:00Z', { status: 'cancelled' })], []).m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set(['C1']));
    assert.deepStrictEqual(r.cancelados, ['C1']);

    /* 4. "nunca crio uma segunda cópia": o Bling tem a venda num dia VIZINHO da janela (o caso fora do fuso, 1 das 11) */
    const P = [ped('Z1', '2026-12-09T12:36:49Z'), ped('Z2', '2026-12-09T13:00:00Z'), ped('Z3', '2026-12-09T14:00:00Z'), ped('Z4', '2026-12-09T15:00:00Z'), ped('Z5', '2026-12-09T16:00:00Z')];
    const BASE = [{ numero_loja: 'Z1', numero_pedido: '7801', data_venda: '2026-12-08' },        // linha do Bling, véspera: segura
      { numero_loja: 'Z2', numero_pedido: 'MG-Z2', data_venda: '2026-12-10' },                    // cópia velha da caça: NÃO segura
      { numero_loja: 'Z3', numero_pedido: '7803', data_venda: '2026-12-09' },                     // dentro da janela: é assunto do jaTem
      { numero_loja: 'Z4', numero_pedido: '7804', data_venda: '2026-11-05' },                     // 34 dias antes: longe, mas o código é de UMA venda (25/12)
      { numero_loja: 'Z5', numero_pedido: '7805' }];                                              // sem dia: não prova nada
    x = montar(P, BASE);
    r = await x.m.magaluLinhas('2026-12-09', '2026-12-09', 'amb', new Set());
    assert.deepStrictEqual(dias(r), ['Z2@2026-12-09', 'Z3@2026-12-09', 'Z5@2026-12-09'], 'só a venda que o BLING já tem noutro dia fica de fora');
    assert.strictEqual(r.ja_no_bling_vizinho, 2); assert.strictEqual(r.pedidos, 3);
    { const q = x.log.find((l) => /select=numero_loja,numero_pedido,data_venda,valor_produto/.test(l));
      assert.ok(/empresa=eq\.amb&canal=eq\.magalu&data_venda=gte\.2026-10-10&data_venda=lte\.2027-02-07&numero_loja=in\./.test(q), 'a pergunta dos vizinhos: da empresa, só Magalu, 60 dias pra cada lado: ' + q);
      assert.ok(x.log.findIndex((l) => l === q) < x.log.findIndex((l) => /financeiro-lote/.test(l)), 'os vizinhos saem ANTES de pedir o financeiro deles'); }
    /* 25/12 (Codex #1886): a nota refeita a centavos, com o número da venda, não a segura; o pedido de verdade em duas linhas, sim; e o LU-<código> é a mesma venda */
    { const p1 = (c) => Object.assign(ped(c, '2026-12-09T14:00:00Z'), { total: 100 });
      x = montar([p1('W1'), p1('W2'), p1('W3')], [{ numero_loja: 'W1', numero_pedido: '1', data_venda: '2026-12-20', valor_produto: 0.1 }, { numero_loja: 'W2', numero_pedido: '2', data_venda: '2026-12-20', valor_produto: 30 },
        { numero_loja: 'W2', numero_pedido: '2', data_venda: '2026-12-20', valor_produto: 30 }, { numero_loja: 'LU-W3', numero_pedido: '3', data_venda: '2026-12-20', valor_produto: 95 }]);
      r = await x.m.magaluLinhas('2026-12-09', '2026-12-09', 'amb', new Set()); assert.deepStrictEqual(dias(r), ['W1@2026-12-09']);
      x = montar([Object.assign(p1('W1'), { total: 0 }), Object.assign(p1('W2'), { total: 0, itens: [{ sku: 'SK1', qtd: 2, valor: 50 }] }), Object.assign(p1('W4'), { total: 0, itens: null })], [{ numero_loja: 'W1', numero_pedido: '1', data_venda: '2026-12-20', valor_produto: 0.1 },
        { numero_loja: 'W2', numero_pedido: '2', data_venda: '2026-12-20', valor_produto: 40 }, { numero_loja: 'W4', numero_pedido: '4', data_venda: '2026-12-20', valor_produto: 95 }]);
      r = await x.m.magaluLinhas('2026-12-09', '2026-12-09', 'amb', new Set()); assert.deepStrictEqual(dias(r), ['W1@2026-12-09', 'W2@2026-12-09'], 'a Magalu sem o total: vale a soma dos itens; sem valor nenhum, o Bling segura'); }
    /* sem venda nova, não pergunta nada à base */
    x = montar([DIA], []); r = await x.m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set(['D1']));
    assert.ok(!x.log.some((l) => /^supa /.test(l)) && r.ja_no_bling_vizinho === 0);
    /* muitos pedidos: a pergunta vai em lotes e o código com aspas/barra não quebra o filtro */
    { const muitos = Array.from({ length: 95 }, (_, i) => ped('Q' + i, '2026-12-19T14:00:00Z')).concat([ped('A"B\\C', '2026-12-19T14:00:00Z')]);
      x = montar(muitos, [{ numero_loja: 'Q94', numero_pedido: '9', data_venda: '2026-12-18' }]);
      r = await x.m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set());
      assert.strictEqual(x.log.filter((l) => /select=numero_loja,numero_pedido,data_venda,valor_produto/.test(l)).length, 3); assert.strictEqual(r.pedidos, 95); assert.strictEqual(r.ja_no_bling_vizinho, 1); }

    /* 5. não deu pra perguntar à base → ERRO, sem linha nenhuma ("não sei" não vira "não tem") */
    for (const modo of ['fora', 'quebra', 'torto']) {
      x = montar(P, BASE, { vizinhos: modo });
      r = await x.m.magaluLinhas('2026-12-09', '2026-12-09', 'amb', new Set());
      assert.ok(/não deu pra conferir na base as vendas da Magalu dos dias vizinhos/.test(String(r.erro)) && r.linhas.length === 0 && r.pedidos === 0, modo + ': ' + JSON.stringify({ e: r.erro, n: r.linhas.length }));
      /* …e a caça de hora em hora para com o erro, sem gravar nem apagar */
      x = montar(P, BASE, { vizinhos: modo });
      const est = await x.m.cacaMagalu('2026-12-09', '2026-12-09', 'amb', {});
      assert.ok(/dias vizinhos/.test(String(est.erro)) && !x.log.some((l) => /^supa (POST|DELETE)/.test(l)), modo + ': a caça tinha que parar sem escrever: ' + JSON.stringify(est.erro));
    }
    /* 6. a caça inteira no caso real: o dia 20 com a linha do Bling no 19 → nada gravado */
    x = montar([NOITE], [{ numero_loja: 'N1', numero_pedido: '8254', data_venda: '2026-12-19' }]);
    const e6 = await x.m.cacaMagalu('2026-12-20', '2026-12-20', 'amb', {});
    assert.ok(!e6.erro && !x.log.some((l) => /^supa POST/.test(l)), 'a caça do dia 20 não pode gravar a venda da noite do 19: ' + JSON.stringify(e6));
    /* 7. (Codex #1618) cancelada com a linha velha gravada no dia UTC: a janela do dia 20 ainda tem que apagá-la */
    { const C = ped('C9', '2026-12-20T00:30:00Z', { status: 'cancelled' });
      x = montar([C], [{ numero_loja: 'C9', numero_pedido: 'MG-C9', data_venda: '2026-12-20' }]);
      const e7 = await x.m.cacaMagalu('2026-12-20', '2026-12-20', 'amb', {});
      assert.ok(!e7.erro && x.log.some((l) => /^supa DELETE .*numero_loja=eq\.C9/.test(l)), 'a cancelada gravada no dia UTC tem que ser apagada: ' + JSON.stringify(e7));
      /* a cancelada que não é de nenhum dos dois dias da janela continua de fora */
      r = await montar([C], []).m.magaluLinhas('2026-12-25', '2026-12-25', 'amb', new Set());
      assert.deepStrictEqual(r.cancelados, []);
      /* a rota devolve até o dia seguinte em UTC: a cancelada do dia 21 (nos dois relógios) não é da janela do dia 20 */
      r = await montar([ped('K3', '2026-12-21T12:00:00Z', { status: 'cancelled' })], []).m.magaluLinhas('2026-12-20', '2026-12-20', 'amb', new Set(['K3']));
      assert.deepStrictEqual(r.cancelados, [], 'cancelada de outro dia (devolvida pela rota por causa da folga de UTC) não entra');
      /* …a da janela do dia de Brasília também sai; e a venda VIVA da noite continua sem virar linha do dia 20 */
      r = await montar([C], []).m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set(['C9']));
      assert.deepStrictEqual(r.cancelados, ['C9']);
      r = await montar([ped('K2', '2026-12-20T00:30:00Z')], []).m.magaluLinhas('2026-12-20', '2026-12-20', 'amb', new Set());
      assert.deepStrictEqual(dias(r), [], 'a folga do cancelado não vale pra venda viva'); }
    /* 8. (Codex #1618) itens que faltam na Magalu: o Bling datou a venda da noite em outro dia (UTC ou vizinho) — acha, e grava no dia de Brasília */
    for (const diaBling of ['2026-12-19', '2026-12-20', '2026-12-18']) {
      const N2 = ped('N2', '2026-12-20T00:30:00Z', { itens: [] });
      const blingGet = async (pth) => {
        const m = /dataInicial=([\d-]+)/.exec(pth);
        if (m) return { ok: true, data: { data: m[1] === diaBling ? [{ id: 77, numeroLoja: 'uuid-N2' }] : [] } };
        if (/\/pedidos\/vendas\/77/.test(pth)) return { ok: true, data: { data: { itens: [{ codigo: 'SK1', descricao: 'a', quantidade: 1, valor: 100 }] } } };
        return { ok: true, data: { data: [] } };
      };
      x = montar([N2], [], { blingGet });
      r = await x.m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set());
      assert.deepStrictEqual(dias(r), ['N2@2026-12-19'], 'Bling em ' + diaBling + ': ' + JSON.stringify({ s: r.sem_no_bling })); assert.strictEqual(r.enriquecidos_bling, 1);
    }
    /* sem o pedido no Bling em dia nenhum: pendência, não linha fantasma */
    r = await montar([ped('N3', '2026-12-20T00:30:00Z', { itens: [] })], []).m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set());
    assert.ok(r.linhas.length === 0 && r.sem_no_bling === 1);
    /* 9. (Codex #1618, 3ª) a venda viva que só existe como linha velha `MG-` no 1º dia do backfill (dia UTC) — o backfill apaga a
          janela: ela tem que ser regravada (no dia da linha velha), não sumir */
    { const L1 = ped('L1', '2026-12-01T00:30:00Z');   // 30/11 21:30 em Brasília
      x = montar([L1], [{ numero_loja: 'L1', numero_pedido: 'MG-L1', data_venda: '2026-12-01' }]);
      r = await x.m.magaluLinhas('2026-12-01', '2026-12-31', 'amb', new Set());
      assert.deepStrictEqual(dias(r), ['L1@2026-12-01'], 'a única cópia (velha) da venda não pode sumir no backfill: ' + JSON.stringify(dias(r)));
      /* já existe a cópia no dia certo (30/11, Bling ou MG-): não grava de novo */
      for (const num of ['8001', 'MG-L1']) {
        x = montar([L1], [{ numero_loja: 'L1', numero_pedido: 'MG-L1', data_venda: '2026-12-01' }, { numero_loja: 'L1', numero_pedido: num, data_venda: '2026-11-30' }]);
        r = await x.m.magaluLinhas('2026-12-01', '2026-12-31', 'amb', new Set());
        assert.deepStrictEqual(dias(r), [], 'cópia no dia certo (' + num + '): não duplica');
      }
      /* sem linha velha (venda nova da noite do dia 30): não é desta janela */
      r = await montar([L1], []).m.magaluLinhas('2026-12-01', '2026-12-31', 'amb', new Set());
      assert.deepStrictEqual(dias(r), []);
      /* a caça refeita pelo dia do meio da janela não mexe nisso (só o 1º dia da janela tem o caso) */
      r = await montar([L1], [{ numero_loja: 'L1', numero_pedido: 'MG-L1', data_venda: '2026-12-01' }]).m.magaluLinhas('2026-12-02', '2026-12-31', 'amb', new Set());
      assert.deepStrictEqual(dias(r), []); }
    /* 10. (Codex #1618, 4ª) o Bling grava o UUID da Magalu no numeroPedidoLoja: a venda da noite com a linha do Bling (por UUID) no
          dia vizinho não pode ser gravada de novo */
    { const U1 = ped('U1', '2026-12-20T00:30:00Z');   // 19/12 21:30 em Brasília
      r = await montar([U1], [{ numero_loja: 'uuid-U1', numero_pedido: '8300', data_venda: '2026-12-20' }]).m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set());
      assert.deepStrictEqual(dias(r), [], 'linha do Bling com o UUID no dia vizinho: não duplica'); assert.strictEqual(r.ja_no_bling_vizinho, 1); }
    /* Codex #1618 (5ª): o Bling tem a venda NA JANELA, gravada com o UUID da Magalu — quem chama põe o UUID no `jaTem` */
    { const NU = ped('NU', '2026-12-20T00:30:00Z'), DU = ped('DU', '2026-12-19T14:00:00Z');
      let ru = await montar([NU, DU], []).m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set(['uuid-NU', 'uuid-DU']));
      assert.deepStrictEqual(dias(ru), [], 'a venda que o Bling já tem (chave = UUID) não pode entrar de novo como MG-');
      ru = await montar([NU, DU], []).m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set(['uuid-NU']));
      assert.deepStrictEqual(dias(ru), ['DU@2026-12-19'], 'só a que o jaTem tem fica de fora');
      /* a caça de hora em hora: a base tem a linha do Bling (UUID) no dia 19 → nada gravado */
      const xu5 = montar([NU], [{ numero_loja: 'uuid-NU', numero_pedido: '8254', data_venda: '2026-12-19' }]);
      const eu5 = await xu5.m.cacaMagalu('2026-12-19', '2026-12-19', 'amb', {});
      assert.ok(!eu5.erro && !xu5.log.some((l) => /^supa POST/.test(l)), 'a caça não pode gravar MG- ao lado da linha do Bling com UUID: ' + JSON.stringify(eu5.erro));
      /* pedido sem id não casa com um jaTem que tenha a chave vazia */
      ru = await montar([ped('SI', '2026-12-19T14:00:00Z', { id: '' })], []).m.magaluLinhas('2026-12-19', '2026-12-19', 'amb', new Set(['']));
      assert.deepStrictEqual(dias(ru), ['SI@2026-12-19']); }
  } catch (e) { falhou = e; }
  console.log = _log;
  if (falhou) { console.error(falhou && falhou.stack || falhou); process.exit(1); }
  console.log('✓ caça da Magalu: o dia da venda é o de Brasília (a venda da noite não vira linha do dia seguinte), a lista é pedida até o dia seguinte em UTC, e a venda que o Bling já tem num dia vizinho não entra de novo — nas três empresas');
  process.exit(0);
})();
