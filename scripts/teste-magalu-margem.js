'use strict';
/* 25/12/2026 — o MAGALU na calculadora (lib/magalu-margem) com a TABELA OFICIAL de coparticipação que o dono mandou (lib/magalu-cobrancas).
   As três colunas da tabela foram lidas do print dele e conferidas uma contra a outra. Pedidos inventados: o repositório é público. */
const assert = require('assert'); const fs = require('fs'), os = require('os'), path = require('path');
const M = require('../lib/magalu-cobrancas'), G = require('../lib/magalu-margem'), { criarCofre } = require('../lib/magalu-financeiro-cofre');
const HOJE = '2026-12-25', AL = { valor: 10, fonte: 'painel' };

/* 1) A TABELA OFICIAL — as colunas de 50% e do Full do print, célula a célula */
{
  const O = { 100: { meio: [17.95, 20.45, 21.45, 25.45, 38.95, 49.45, 55.95, 67.45, 74.45, 79.95, 94.95, 98.95, 103.45, 107.95, 112.95, 117.95, 122.95, 128.45, 133.95, 139.95, 145.95, 152.45, 158.95, 165.95, 172.95, 180.45, 187.95],
    full: [8.98, 10.23, 10.73, 12.73, 19.48, 24.73, 27.98, 33.73, 37.23, 39.98, 47.48, 49.48, 51.73, 53.98, 56.48, 58.98, 61.48, 64.23, 66.98, 69.98, 72.98, 76.23, 79.48, 82.98, 86.48, 90.23, 93.98] },
  500: { meio: [19.45, 22.45, 23.45, 27.45, 42.45, 53.45, 60.45, 72.95, 80.45, 86.45, 102.95, 106.95, 111.95, 116.95, 121.95, 127.45, 132.95, 138.95, 144.95, 151.45, 157.95, 164.95, 171.95, 179.45, 186.95, 194.95, 202.95],
    full: [11.67, 13.47, 14.07, 16.47, 25.47, 32.07, 36.27, 43.77, 48.27, 51.87, 61.77, 64.17, 67.17, 70.17, 73.17, 76.47, 79.77, 83.37, 86.97, 90.87, 94.77, 98.97, 103.17, 107.67, 112.17, 116.97, 121.77] } };
  const kgs = M.TABELA_OFICIAL.ate_kg.slice(0, -1).concat(1000); assert.strictEqual(kgs.length, 27);
  for (const preco of [100, 500]) kgs.forEach((pesoKg, i) => { const L = (o) => M.coparticipacaoDaLinha(Object.assign({ precoUnitario: preco, unidades: 1, dia: HOJE, pesoKg }, o)).valor;
    assert.deepStrictEqual([L({ nivel: '50', entrega: 'Agência Magalu' }), L({ entrega: 'Full' })], [O[preco].meio[i], O[preco].full[i]], 'R$ ' + preco + ', até ' + pesoKg + ' kg'); });
  /* os limites: o preço (R$ 79, R$ 199) e o peso (o fim da faixa é da faixa) */
  const V = (preco, pesoKg, dia) => M.valorCheioPorPeso({ preco, pesoKg, dia: dia || HOJE });
  assert.deepStrictEqual([V(78.99, 1), V(79, 1), V(199, 1), V(199.01, 1), V(199.9, 1), V(100, 0.5), V(100, 0.501), V(100, 200), V(100, 200.1)], [null, 40.9, 40.9, 44.9, 44.9, 35.9, 40.9, 360.9, 375.9]);
  for (const [p, k, d] of [[100, 0], [100, -1], [100, null], [null, 1], [100, 1, '2026-06-30'], [100, 1, 'x']]) assert.strictEqual(V(p, k, d), null);
  assert.strictEqual(M.coparticipacaoDaLinha({ precoUnitario: 100, unidades: 1, dia: '2026-06-30', pesoKg: 1, nivel: 'sem', entrega: 'Agência Magalu' }).motivo, 'sem_o_valor_cheio_da_faixa_de_peso', 'antes de julho as faixas de peso não são conhecidas');
  assert.strictEqual(M.coparticipacaoDaLinha({ precoUnitario: 100, unidades: 1, dia: HOJE, pesoKg: 1, cheio: 98.9, nivel: 'sem', entrega: 'Agência Magalu' }).valor, 98.9, 'o valor cheio visto na venda vale mais que o peso');
  assert.deepStrictEqual([M.coparticipacaoDaLinha({ precoUnitario: 50, unidades: 2, dia: HOJE, entrega: 'Fulfillment' }).valor, M.coparticipacaoDaLinha({ precoUnitario: 50, unidades: 2, dia: HOJE, entrega: 'Agência Magalu' }).valor], [3, 4], 'abaixo de R$ 79: 3% no Full, 4% na Agência');
  /* o peso: o maior entre o real e o cubado (a caixa de 21 × 78 × 32 cm com 7,3 kg conta como 8,75) */
  const K = M.pesoConsiderado; assert.deepStrictEqual([Math.round(K({ pesoG: 7300, cm3: 52416 }) * 1000), K({ pesoG: 9000, cm3: 52416 }), K({ pesoG: 300 }), K({ cm3: 1e6 }), K({}), K(null), K({ pesoG: 0, cm3: -1 })], [8753, 9, 0.3, 167, null, null, null]);
  /* os valores vistos, agora pela coluna do preço */
  assert.deepStrictEqual([M.valoresCheiosDoDia(HOJE, 100).includes(44.9), M.valoresCheiosDoDia(HOJE, 300).includes(44.9), M.valoresCheiosDoDia(HOJE).length], [false, true, 54]);
}

/* 2) AS CONDIÇÕES DA LOJA — medidas nas vendas, nunca presumidas */
const V = (o) => Object.assign({ dia: '2026-12-10', fonte: 'api', liquidado: true, cancelado: null, venda: 100, servicos: 14.8, tarifa_fixa: 5, coparticipacao: 0 }, o);
const n = (q, o) => Array.from({ length: q }, () => V(o));
{
  const C = (l) => G.condicoesDaLoja(l, HOJE);
  assert.deepStrictEqual(C(n(3)), { pct: { valor: 14.8, n: 3, de: 3 }, tarifa: { valor: 5, n: 3, de: 3 }, nivel: null });
  for (const vazio of [[], null, n(2), n(5, { cancelado: true }), n(5, { devolucao: 20, coparticipacao: 20.45 }), n(5, { dia: '2026-08-01' }), n(5, { dia: '2027-01-01' }), n(5, { dia: null }), n(5, { venda: 0 }), n(5, { servicos: 0, tarifa_fixa: 0 })]) { const c = C(vazio); assert.deepStrictEqual([c.pct, c.tarifa, c.nivel], [null, null, null]); }
  assert.strictEqual(C(n(3).concat(n(4, { servicos: 18 }))).pct.valor, 18); assert.strictEqual(C(n(3).concat(n(3, { servicos: 18 }), n(3, { servicos: 12 }))).pct, null, 'sem maioria não se escolhe');
  assert.strictEqual(C(n(3, { venda: 34.9, servicos: 5.17 })).pct.valor, 14.8, 'o arredondamento de item barato não inventa outro percentual');
  assert.deepStrictEqual([C(n(3, { tarifa_fixa: 5.5 }).concat(n(9, { tarifa_fixa: 11 }))).tarifa.valor, C(n(9, { tarifa_fixa: 11 })).tarifa], [5.5, null], 'pedido de duas unidades não é amostra da tarifa');
  /* o nível: o mês mais novo que o mostra */
  const nv = (l) => { const x = C(l).nivel; return x && [x.valor, x.mes]; };
  assert.deepStrictEqual(nv(n(9, { dia: '2026-10-05', coparticipacao: 20.45 }).concat(n(1, { dia: '2026-11-05', coparticipacao: 40.9 }))), ['sem', '2026-11']);
  assert.deepStrictEqual(nv(n(2, { dia: '2026-12-05', coparticipacao: 20.45 }).concat(n(1, { dia: '2026-12-06', coparticipacao: 40.9 }))), ['50', '2026-12'], 'dois terços do mês');
  assert.deepStrictEqual(nv(n(1, { dia: '2026-12-05', coparticipacao: 20.45 }).concat(n(1, { dia: '2026-12-06', coparticipacao: 40.9 }), n(1, { dia: '2026-11-06', coparticipacao: 40.9 }))), ['sem', '2026-11'], 'mês dividido não diz: vale o anterior');
  for (const l of [n(5, { coparticipacao: 10.23 }), n(5, { coparticipacao: 20.45, liquidado: false }), n(5, { venda: 50, servicos: 7.4, coparticipacao: 20.45 }), n(5, { coparticipacao: null }), n(5, { venda: 511.2, servicos: 75.66, tarifa_fixa: 50, coparticipacao: 20.45 }), n(5, { venda: 200, servicos: 29.6, tarifa_fixa: 10, coparticipacao: 20.45 }), n(5, { tarifa_fixa: null, coparticipacao: 20.45 })]) assert.strictEqual(nv(l), null, 'Full, não liquidado, item barato e pedido de mais de uma unidade (10 × R$ 51,12 pagam 4% = R$ 20,45) não mostram o nível');
}

/* 3) A MARGEM — a conta fechada à mão */
const LOJA = { pct: { valor: 14.8 }, tarifa: { valor: 5 }, nivel: { valor: '50', mes: '2026-12' } };
const X = (o, loja) => G.margemNoMagalu(Object.assign({ preco: 100, custo: 30, pesoG: 800, cm3: 1000, aliquota: AL, dia: HOJE, loja: loja || LOJA }, o));
{
  let r = X(); assert.deepStrictEqual([r.mc, r.mc_pct, r.componentes.tarifa, r.componentes.frete, r.componentes.imposto], [19.75, 19.75, 19.8, 20.45, 10], '100 − 30 − (14,80 + 5) − 20,45 − 10');
  assert.deepStrictEqual(r.partes, [{ nome: 'comissão 14,8%', valor: 14.8 }, { nome: 'tarifa por item', valor: 5 }]); assert.strictEqual(r.aproximado, 'tarifa de R$ 5,00 por item (é R$ 5,00 ou R$ 5,50, pela categoria no Magalu)');
  assert.ok(/com 50% de desconto/.test(r.avisos[0]) && r.avisos[1] === 'no Full o frete seria R$ 10,23' && r.nao_inclui.includes('Ads'));
  r = X({ preco: 29.9, custo: 8.16, pesoG: null, cm3: null }); assert.deepStrictEqual([r.ok, r.componentes.frete, r.componentes.tarifa, r.mc], [true, 1.2, 9.43, 8.12], 'abaixo de R$ 79 não precisa do peso: 4%'); assert.ok(!/frete/.test(r.aproximado));
  assert.strictEqual(X({ preco: 300 }).componentes.frete, 22.45, 'acima de R$ 199 é a outra tabela'); assert.strictEqual(X({ cm3: 52416 }).componentes.frete, 38.95, 'a caixa grande pesa pelo tamanho');
  /* o que não é certo aparece */
  r = X({}, { pct: { valor: 14.8 }, tarifa: { valor: 5.5 }, nivel: { valor: 'sem', mes: '2026-11' } }); assert.deepStrictEqual([r.componentes.frete, r.componentes.tarifa], [40.9, 20.3]); assert.match(r.aproximado, /^tarifa de R\$ 5,50 .*; frete sem desconto, o nível de 11\/2026$/);
  r = X({ cm3: null }, { pct: { valor: 14.8 } }); assert.strictEqual(r.componentes.frete, 40.9); assert.match(r.aproximado, /não sei o nível de Despacho no Prazo da loja; frete só pelo peso: caixa grande pode subir de faixa$/);
  assert.match(X({ pesoG: null }).aproximado, /falta o peso no Bling$/);
  /* sem o que é indispensável não há número */
  for (const [o, loja, rx] of [[{}, {}, /percentual do contrato/], [{}, { tarifa: { valor: 5 } }, /percentual do contrato/], [{ pesoG: null, cm3: null }, LOJA, /peso do produto/], [{ custo: null }, LOJA, /^custo$/], [{ aliquota: {} }, LOJA, /aliquota/], [{ dia: 'x' }, LOJA, /a conta do Magalu/]]) { const f = X(o, loja); assert.strictEqual(f.ok, false); assert.match(f.falta.join(), rx); assert.strictEqual(f.mc, undefined); }
  assert.strictEqual(G.margemNoMagalu({ preco: 100, custo: 1, aliquota: AL, dia: HOJE }).ok, false);
}

/* 3b) O CONTRATO DA FICHA (25/12, a AMBTotal com "MC ?"): metade das vendas paga 14,80% e metade menos, por causa do desconto no preço */
{
  /* (Codex #1941) com o relatório lido, a base é o preço cheio menos o desconto da loja: a venda em promoção (cheio 100, 7 já fora do preço, 4 da loja) e a com desconto dizem 14,8% */
  const lidas = G.condicoesDaLoja(n(4, { venda: 93, promocao: 7, desconto_loja: 4, servicos: 14.21 }).concat(n(2, { desconto_loja: 15, servicos: 12.58 }), n(1, { venda: 5, desconto_loja: 5 })), HOJE); assert.deepStrictEqual(lidas.pct, { valor: 14.8, n: 6, de: 6 });
  const mistas = G.condicoesDaLoja(n(4).concat(n(4, { servicos: 12.58 }), n(3, { servicos: 10.46 })), HOJE); assert.strictEqual(mistas.pct, null);
  assert.strictEqual(X({}, mistas).ok, false); const r = X({}, Object.assign({ contrato: 14.8 }, mistas)); assert.deepStrictEqual([r.ok, r.partes[0].nome, r.partes[0].valor], [true, 'comissão 14,8%', 14.8]);
  assert.strictEqual(X({}, { contrato: 14.8, pct: { valor: 12.6 } }).partes[0].valor, 14.8, 'o contrato é o teto: a maioria com desconto não o abaixa'); assert.strictEqual(X({}, { contrato: 14.8, pct: { valor: 18 } }).partes[0].valor, 18, 'pagando mais, o contrato mudou');
  for (const contrato of [null, 0, NaN, undefined]) assert.strictEqual(X({}, { contrato }).ok, false);
  const { configCheckout } = require('../lib/checkout/config-empresa'); assert.deepStrictEqual(['girassol', 'good', 'amb'].map((e) => configCheckout(e).magaluPct), [14.8, 14.8, 14.8]);
  assert.strictEqual(configCheckout('nova', { registro: { normalizar: (x) => x, obter: () => ({ id: 'nova', nome: 'Nova', prefixoEnv: 'NOVA_' }) } }).magaluPct, null, 'empresa nova: não se presume');
}

/* 4) o cofre de verdade, por empresa */
{
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'magalu-margem-')), cofre = criarCofre({ pasta });
  for (const [emp, pct] of [['girassol', 14.8], ['good', 16], ['amb', 12]]) cofre.guardarVarios(emp, [1, 2, 3].map((i) => ({ codigo: '150000000000000' + i, dia: '2026-12-0' + i, fonte: 'api', liquidado: true, venda: 100, servicos: pct, tarifa_fixa: 5, coparticipacao: 20.45 })));
  for (const [emp, pct] of [['girassol', 14.8], ['good', 16], ['amb', 12], ['nova', undefined]]) { const c = G.condicoesDaLoja(cofre.registros(emp), HOJE); assert.strictEqual(c.pct ? c.pct.valor : undefined, pct, emp); }
  const l = cofre.registros('good'); l[0].venda = 1; assert.strictEqual(cofre.registros('good')[0].venda, 100, 'devolve cópias');
  fs.rmSync(pasta, { recursive: true, force: true });
}
console.log('ok — o Magalu na calculadora: a tabela oficial célula a célula, o contrato, a tarifa e o nível medidos nas vendas de cada loja, e o que não se sabe aparece (≈) ou não vira número');
