'use strict';
/* 31/12/2026 — A CAÇA DO MAGALU LÊ O COFRE (lib/checkout/magalu-caca + magalu-cobrado › doCofre). Refeito um dia antigo, 15 vendas de junho da AMBTotal voltaram sem comissão e com o frete previsto, fora do lucro,
   com os dois valores guardados no cofre. O dono: "Não aguento mais fazer backfill toda hora. Tem q apredner a pegar os valores dos locais corretos". Peça de produção; o Magalu, o cofre e o banco são de mentira. */
const assert = require('assert');
const { criarCacaMagalu } = require('../lib/checkout/magalu-caca'), COB = require('../lib/checkout/magalu-cobrado');
let fim = false; process.on('exit', (c) => { if (!fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const C = (n) => '15439701136' + String(n).padStart(5, '0'), ficha = (o) => Object.assign({ dia: '2026-06-10', fonte: 'relatorio', liquidado: true, cancelado: false, venda: 149.9, servicos: 14.4, tarifa_fixa: 5, coparticipacao: 12.73, devolucao: 0 }, o);
/* cods: as vendas da lista; api: o que o financeiro ao vivo diz; cofre: o que está guardado ('quebra' = não abre) */
function monta(cods, api, cofre, o) {
  const idas = { cofre: [] }, pedidos = cods.map((n) => ({ code: C(n), id: 'u' + n, purchased_at: '2026-06-10T15:00:00Z', status: 'approved', total: 142.41, itens: [{ sku: 'SK1', desc: 'a', qtd: 1, valor: 142.41 }] }));
  const x = Object.assign({ taxas: {}, falhaApi: false }, o);
  const fetch = async (url) => { const r = (b) => ({ status: 200, ok: true, json: async () => b }); if (/pedidos-do-dia/.test(url)) return r({ ok: true, pedidos, parcial: false }); if (/financeiro-lote/.test(url)) return r(x.falhaApi ? { ok: false, erro: 'fora' } : { ok: true, pedidos: api }); return r(null); };
  const readJson = (arq, d) => (/_config-fiscal\.json$/.test(arq) ? { aliquotas: { '2026-06': 6 }, taxas: x.taxas } : /_custos\.json$/.test(arq) ? { SK1: { custo: 33.82 } } : d);
  const peca = criarCacaMagalu({ empresa: 'amb', magaluEmpresa: () => 'ambtotal', supaReq: async (e, met) => ({ ok: true, status: met === 'POST' ? 201 : 200, body: '[]' }), blingGet: async () => ({ ok: false }), readJson, CACHE_DIR: '/tmp/nao-existe', DEFAULT_ALIQ_BK: () => ({}), magaluFreteSkuLer: () => ({}),
    reparoAtivo: () => false, histCache: () => ({}), fetch, registrosMagalu: () => [], cofreMagalu: { registros: () => [], ler: (emp, cod) => { idas.cofre.push(emp + ' ' + cod); if (cofre === 'quebra') throw new Error('cofre ilegível'); return cofre[cod] || null; } } });
  return { idas, roda: async () => { const r = await peca.magaluLinhas('2026-06-10', '2026-06-10', 'amb', new Set()); assert.strictEqual(r.erro, null); return { r, de: (n) => { const l = r.linhas.find((y) => y.numero_loja === C(n)); return [l.comissao, l.comissao_fonte, l.frete_vendedor, l.frete_fonte, l.margem]; } }; } };
}
(async () => {
  process.env.ADMIN_KEY = 'adm'; process.env.PORT = '3999'; const log = console.log; console.log = () => {}; const dito = [];
  try {
    /* 1: a API não disse nada · 2: disse a comissão, o frete ainda não · 3: disse os dois (vale a de agora) · 4: nem ela nem o cofre · 5: cofre ainda sem o frete fechado · 6: cancelada · 7: devolvida */
    const t = monta([1, 2, 3, 4, 5, 6, 7], { [C(2)]: { comissao: 20, tarifa_fixa: 1 }, [C(3)]: { comissao: 21, coparticipacao: 9, frete_liquidado: true } },
      { [C(1)]: ficha(), [C(2)]: ficha(), [C(3)]: ficha(), [C(5)]: ficha({ liquidado: false, coparticipacao: null }), [C(6)]: ficha({ cancelado: true }), [C(7)]: ficha({ devolucao: 30 }) }), { r, de } = await t.roda();
    assert.deepStrictEqual(de(1), [19.4, 'real', 12.73, 'real', 67.92], 'comissão + tarifa fixa e a coparticipação, do cofre: dentro do lucro'); assert.deepStrictEqual(de(2).slice(0, 4), [21, 'real', 12.73, 'real']); assert.deepStrictEqual(de(3).slice(0, 4), [21, 'real', 9, 'real']);
    assert.deepStrictEqual([de(5)[0], de(5)[1], de(5)[3]], [19.4, 'real', 'ausente'], 'a comissão é a real; o frete que o Magalu ainda não fechou não vem do cofre');
    for (const n of [4, 6, 7]) assert.deepStrictEqual([de(n)[0], de(n)[1], de(n)[4]], [null, 'ausente', null], 'não se sabe: fica fora, não vira zero (' + n + ')');
    for (const n of [4, 6, 7]) assert.deepStrictEqual(de(n).slice(2, 4), [null, 'ausente'], 'nem o frete: na cancelada e na devolvida o Magalu já estornou parte (' + n + ')');
    assert.strictEqual(r.financeiro.do_cofre, 2); assert.ok(t.idas.cofre.every((x) => x.startsWith('amb ')));
    /* a API fora do ar: o cofre responde assim mesmo */
    { const { r: q, de: d } = await monta([1], {}, { [C(1)]: ficha() }, { falhaApi: true }).roda(); assert.deepStrictEqual([q.financeiro.falhas, d(1).slice(0, 4)], [1, [19.4, 'real', 12.73, 'real']]); }
    /* a API disse tudo: o cofre nem é aberto */
    { const u = monta([3], { [C(3)]: { comissao: 21, coparticipacao: 9, frete_liquidado: true } }, 'quebra'); await u.roda(); assert.strictEqual(u.idas.cofre.length, 0); }
    /* o cofre que não abre não derruba a caça: fica como era, e o estado diz */
    { console.log = (m) => dito.push(m); const { r: q, de: d } = await monta([1, 4], {}, 'quebra', { taxas: { magalu: 16 } }).roda(); console.log = () => {}; assert.deepStrictEqual(d(1).slice(0, 2), [22.79, 'estimado']); assert.strictEqual(q.financeiro.cofre_ilegivel, 'cofre ilegível'); assert.strictEqual(dito.filter((m) => /o cofre não pôde ser lido/.test(m)).length, 1); }
    /* (Codex #2662) o zero que a API gravou sem dizer que cobrou não é frete zero: segue sem se saber. Dito por ela, ou vindo do relatório, é zero de verdade */
    { const z = (o) => monta([1], {}, { [C(1)]: ficha(Object.assign({ coparticipacao: 0 }, o)) }).roda().then((q) => q.de(1).slice(0, 4)); assert.deepStrictEqual([await z({ fonte: 'api' }), await z({ fonte: 'api', frete_dito: true }), await z({})], [[19.4, 'real', null, 'ausente'], [19.4, 'real', 0, 'real'], [19.4, 'real', 0, 'real']]); }
    /* doCofre não estima; doPedido segue igual */
    { const c = COB.criar({ empresa: 'amb', CACHE_DIR: '/tmp/nao-existe', readJson: (a, d) => d, cofre: { registros: () => [], ler: (e, n) => ({ a: ficha(), b: ficha({ servicos: 0 }) })[n] || null } }); assert.deepStrictEqual([c.doCofre('a'), c.doCofre('b'), c.doCofre('z')], [{ situacao: 'liquidado', comissao: 19.4, frete: 12.73 }, { situacao: 'liquidado', comissao: null, frete: 12.73 }, { situacao: 'fora_do_cofre', comissao: null, frete: null }]);
      assert.deepStrictEqual(c.doPedido('a', { dia: '2026-06-10', itens: [] }), { situacao: 'liquidado', comissao: 19.4, comissao_fonte: 'real', frete: 12.73, frete_fonte: 'real' }); }
  } finally { console.log = log; }
  fim = true; console.log('✓ caça do Magalu: o que a API não disse, o cofre diz — a venda refeita já nasce com a comissão e o frete cobrados'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
