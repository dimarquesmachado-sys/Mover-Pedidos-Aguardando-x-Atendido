'use strict';
/* scripts/teste-galpao-acima-bling.js — ACIMA DO BLING, CONFIRMADO (03/12/2026)

   O dono: "testei aqui no sku dizia Bling 184. aí testei inserir 200 e deixou mesmo assim. Nesse caso, é legal aparecer uma
   mensagem pra confirmar, pedir um OK … E nisso esses aí depois láaaa na tela de Aprovar, ter um destaque diferenciado, pois
   exigirá atenção e entender o pq de ter tão a mais." A tela do galpão pergunta (teste-galpao-localizacao) e o "sim" vem junto
   do lançamento; aqui, a contagem (lib/galpao-estoque): o que ela guarda, quando some e como passa num mover. A tela da
   aprovação está em teste-galpao-aprovar. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-acima-'));
const E = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
const T0 = Date.UTC(2026, 11, 3, 8, 4, 0), Q0 = new Date(T0).toISOString();
const item = (end, sku) => (E.doEndereco(end).itens || []).find((x) => x.sku === sku) || null;

/* o "sim" do estoquista fica no item, com quem e quando */
let r = E.definir({ endereco: 'A-01-01-01', sku: 'X1', qtd: 150, quem: 'joao', agora: T0, acima: { bling: 184, total: 200 } });
assert.ok(r.ok, JSON.stringify(r));
assert.deepStrictEqual(item('A-01-01-01', 'X1').acima, { bling: 184, total: 200, quem: 'joao', quando: Q0 });
/* o resumo (a base da aprovação) leva o aviso no lugar dele */
assert.deepStrictEqual(E.resumo().produtos.find((p) => p.sku === 'X1').locais, [{ endereco: 'A-01-01-01', qtd: 150, contado_em: Q0, contado_por: 'joao', acima: { bling: 184, total: 200, quem: 'joao', quando: Q0 } }]);

/* o que não vale não fica (nunca um chute): total que não passa do Bling, número quebrado, texto, total menor que o desta
   posição, quantidade zero (o "não está aqui" não é acima de nada) */
for (const [qtd, acima] of [[150, { bling: 200, total: 200 }], [150, { bling: 184.5, total: 200 }], [150, { bling: '184', total: '200' }], [150, { bling: 184 }],
  [150, { bling: 100, total: 149 }], [150, 'sim'], [150, null], [0, { bling: 184, total: 200 }], [150, { bling: 184, total: 999999 * 100 + 1 }]]) {
  r = E.definir({ endereco: 'B-01-01-01', sku: 'X2', qtd, quem: 'ana', agora: T0, acima });
  assert.ok(r.ok, JSON.stringify(r));
  const it = item('B-01-01-01', 'X2');
  assert.ok(!it || !('acima' in it), JSON.stringify([qtd, acima, it]));
}
/* o Bling negativo também é Bling (o Bling deixa o saldo ficar negativo): 5 com o Bling em -3 */
E.definir({ endereco: 'B-01-01-01', sku: 'X2', qtd: 5, quem: 'ana', agora: T0, acima: { bling: -3, total: 5 } });
assert.deepStrictEqual(item('B-01-01-01', 'X2').acima, { bling: -3, total: 5, quem: 'ana', quando: Q0 });

/* contado de novo SEM o "sim" (a tela não perguntou: não passa mais do Bling), o aviso sai com a contagem velha */
E.definir({ endereco: 'A-01-01-01', sku: 'X1', qtd: 100, quem: 'joao', agora: T0 + 1000 });
assert.strictEqual('acima' in item('A-01-01-01', 'X1'), false, 'recontado: sem o aviso');
/* e o ↩️ Desfazer devolve a contagem de antes INTEIRA, com o aviso dela */
const ult = E.ultimoDe('joao').ultimo;
r = E.desfazer({ id: ult.id, quem: 'joao', agora: T0 + 2000 });
assert.ok(r.ok, JSON.stringify(r));
assert.deepStrictEqual([item('A-01-01-01', 'X1').qtd, item('A-01-01-01', 'X1').acima], [150, { bling: 184, total: 200, quem: 'joao', quando: Q0 }], 'desfeito: o aviso volta junto');

/* MOVER: o aviso não some nem fica em dobro — levando uma parte, ele fica na origem; levando tudo, vai junto; o destino que
   já tinha o dele fica com o dele */
r = E.mover({ de: 'A-01-01-01', para: 'C-01-01-01', sku: 'X1', qtd: 50, quem: 'joao', agora: T0 + 3000 });
assert.ok(r.ok, JSON.stringify(r));
assert.deepStrictEqual([!!item('A-01-01-01', 'X1').acima, 'acima' in item('C-01-01-01', 'X1')], [true, false], 'uma parte: o aviso fica na origem');
r = E.mover({ de: 'A-01-01-01', para: 'D-01-01-01', sku: 'X1', quem: 'joao', agora: T0 + 4000 });
assert.ok(r.ok, JSON.stringify(r));
assert.deepStrictEqual([item('A-01-01-01', 'X1'), item('D-01-01-01', 'X1').acima], [null, { bling: 184, total: 200, quem: 'joao', quando: Q0 }], 'tudo: o aviso vai junto');
E.definir({ endereco: 'E-01-01-01', sku: 'X1', qtd: 1, quem: 'bia', agora: T0 + 5000, acima: { bling: 184, total: 201 } });
r = E.mover({ de: 'D-01-01-01', para: 'E-01-01-01', sku: 'X1', quem: 'joao', agora: T0 + 6000 });
assert.ok(r.ok, JSON.stringify(r));
assert.deepStrictEqual([item('E-01-01-01', 'X1').qtd, item('E-01-01-01', 'X1').acima.quem], [101, 'bia'], 'o destino fica com o dele');
assert.strictEqual(E.resumo().produtos.find((p) => p.sku === 'X1').locais.filter((l) => l.acima).length, 1, 'nunca em dobro');

fs.rmSync(dir, { recursive: true, force: true });
console.log('ok — acima do Bling: o "sim" do estoquista fica no item (com quem e quando), o que não vale não fica, recontar tira, desfazer devolve, o mover leva sem duplicar, o resumo da aprovação mostra');
