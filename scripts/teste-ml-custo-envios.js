'use strict';
/* 23/12/2026 — a tabela oficial do Custo dos Envios do ML (lib/ml-custo-envios), conferida contra o que vendas reais da AMBTotal
   pagaram (`senders[0].cost` do envio; a luminária tem 3.040 g cobrados) e contra as páginas da Ajuda que o dono colou. */
const assert = require('assert');
const E = require('../lib/ml-custo-envios');
const T = require('../lib/ml-custo-envios-tabela.json');
const c = (o) => { const r = E.custoDosEnvios(o); return r && r.custo; };

/* as vendas reais (reputação verde, tabela comum) */
assert.deepStrictEqual([c({ pesoG: 3040, preco: 117.21 }), c({ pesoG: 3040, preco: 137.9 }), c({ pesoG: 3040, preco: 177.9 })], [20.75, 23.35, 26.35]);
assert.strictEqual(c({ pesoG: 8500, preco: 287.9 }), 50.75);   /* o carrinho da venda 2000020250873430 */
/* a lâmpada de R$ 14,90 no Full (216 g): o piso da tabela */
assert.strictEqual(c({ pesoG: 216, preco: 14.9 }), 5.65);
/* o degrau dos R$ 79 e as bordas das faixas de preço */
assert.deepStrictEqual([c({ pesoG: 3040, preco: 78.99 }), c({ pesoG: 3040, preco: 79 }), c({ pesoG: 3040, preco: 18.99 }), c({ pesoG: 3040, preco: 19 }), c({ pesoG: 3040, preco: 199.99 }), c({ pesoG: 3040, preco: 200 }), c({ pesoG: 3040, preco: 5000 })],
  [9.75, 17.85, 6.45, 8.75, 26.35, 29.25, 29.25]);
/* as bordas do peso */
assert.deepStrictEqual([c({ pesoG: 300, preco: 100 }), c({ pesoG: 301, preco: 100 }), c({ pesoG: 150000, preco: 100 }), c({ pesoG: 150001, preco: 100 })], [14.95, 16.15, 147.05, 193.35]);
/* abaixo de R$ 19: no máximo metade do preço */
assert.deepStrictEqual([E.custoDosEnvios({ pesoG: 216, preco: 8 }).custo, E.custoDosEnvios({ pesoG: 216, preco: 8 }).limitado_a_metade, E.custoDosEnvios({ pesoG: 216, preco: 14.9 }).limitado_a_metade], [4, true, false]);
/* reputação e categoria especial mudam a tabela; frete grátis rápido abaixo de R$ 79 usa a coluna de R$ 79 */
assert.deepStrictEqual([c({ pesoG: 3040, preco: 137.9, reputacao: 'amarela' }), c({ pesoG: 3040, preco: 137.9, reputacao: 'laranja' }), c({ pesoG: 3040, preco: 137.9, especial: true }), c({ pesoG: 3040, preco: 137.9, especial: true, reputacao: 'laranja' })], [28.02, 46.7, 35.03, 46.7]);
assert.deepStrictEqual([c({ pesoG: 216, preco: 50, rapido: true }), c({ pesoG: 216, preco: 50 }), c({ pesoG: 216, preco: 8, rapido: true }), c({ pesoG: 216, preco: 120, rapido: true })], [12.95, 8.15, 12.95, 16.95]);
assert.deepStrictEqual(E.custoDosEnvios({ pesoG: 3040, preco: 137.9 }), { custo: 23.35, peso_ate_kg: 4, faixa_de_preco_ate: 149.99, tabela: 'comum/verde', limitado_a_metade: false });
/* sem dado não vira zero */
for (const o of [null, {}, { pesoG: 3040 }, { preco: 100 }, { pesoG: 0, preco: 100 }, { pesoG: 3040, preco: 0 }, { pesoG: 'x', preco: 100 }, { pesoG: 3040, preco: 100, reputacao: 'azul' }]) assert.strictEqual(E.custoDosEnvios(o), null, JSON.stringify(o));
/* a tabela inteira: 6 tabelas de 30 linhas × 8 faixas, peso crescente, custo que não cai com o preço nem com o peso */
for (const grupo of ['comum', 'especial']) for (const rep of E.REPUTACOES) {
  const L = T[grupo][rep];
  assert.strictEqual(L.length, 30, grupo + '/' + rep);
  L.forEach((l, i) => {
    assert.strictEqual(l.length, 9);
    if (i > 0) { assert.ok(L[i - 1][0] != null && (l[0] == null || l[0] > L[i - 1][0]), 'peso fora de ordem'); for (let k = 1; k < 9; k++) assert.ok(l[k] >= L[i - 1][k], grupo + '/' + rep + ' linha ' + i + ' col ' + k); }
    for (let k = 2; k < 9; k++) assert.ok(l[k] >= l[k - 1], 'custo cai com o preço: ' + grupo + '/' + rep + ' linha ' + i);
  });
}
/* abaixo de R$ 79 a especial é igual à comum (a página só muda de R$ 79 em diante) */
for (const rep of E.REPUTACOES) T.comum[rep].forEach((l, i) => assert.deepStrictEqual(T.especial[rep][i].slice(0, 4), l.slice(0, 4)));
console.log('ok — Custo dos Envios do ML: a tabela oficial bate com as vendas reais, o degrau dos R$ 79, a metade abaixo de R$ 19, reputação/especial/rápido, sem dado = null');
