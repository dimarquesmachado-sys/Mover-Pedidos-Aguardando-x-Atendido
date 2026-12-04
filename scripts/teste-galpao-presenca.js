'use strict';
/* scripts/teste-galpao-presenca.js — 👤 QUEM ESTÁ EM CADA POSIÇÃO DO GALPÃO AGORA (lib/galpao-presenca, 04/12/2026)
   O dono: "se o Lucas for contar o A-01-01-01 e tiver com a posição aberta, e o Adriano depois for tb contar essa posição,
   mostra pro Adriano q o Lucas tá lá". A rota (as duas empresas se vendo) está em scripts/teste-galpao-localizacao.js; a
   linha no card, em scripts/teste-galpao-inventario.js */
const assert = require('assert');
const P = require('../lib/galpao-presenca');

const T = Date.parse('2026-12-04T17:00:00Z');
const est = (quem, codigo, empresa, mais) => P.estou({ quem, codigo, empresa: empresa || 'girassol', agora: T + (mais || 0) });

P._zerar();
/* o Lucas abre a posição: ninguém mais; o Adriano abre a mesma: o Lucas; o Lucas reavisa: o Adriano */
assert.deepStrictEqual(est('Lucas', 'a-01-01-01'), [], 'sozinho: ninguém mais');
assert.deepStrictEqual(est('Adriano', 'A-01-01-01', 'good', 30000), [{ quem: 'Lucas', ha_min: 0 }], 'o Adriano (da GOOD) vê o Lucas (da Girassol): o galpão é um só');
assert.deepStrictEqual(est('Lucas', 'A-01-01-01', 'girassol', 100000), [{ quem: 'Adriano', ha_min: 1 }], 'o Lucas vê o Adriano, há quanto tempo ele chegou');
/* quem chegou antes vem primeiro; a mesma pessoa em dois aparelhos é uma só (o nome sem diferença de maiúscula) */
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', 110000).map((x) => x.quem), ['Lucas', 'Adriano'], 'quem chegou antes primeiro');
assert.deepStrictEqual(est('LUCAS', 'A-01-01-01', 'girassol', 115000).map((x) => x.quem), ['Adriano', 'Bia'], 'o Lucas noutro aparelho não vê ele mesmo');
/* o mesmo nome noutra empresa é outra pessoa */
assert.deepStrictEqual(est('Lucas', 'A-01-01-01', 'good', 118000).map((x) => x.quem), ['LUCAS', 'Adriano', 'Bia'], 'o Lucas da GOOD vê o Lucas da Girassol (com o nome do último aviso dele)');
P.sai({ quem: 'Lucas', empresa: 'good' });
est('Adriano', 'A-01-01-01', 'good', 140000);   /* (o reaviso do Adriano — a tela dele avisa a cada 45 s) */
/* reavisando na mesma posição, o "há quanto tempo" conta de quando chegou */
assert.deepStrictEqual(est('Adriano', 'A-01-01-01', 'good', 200000), [{ quem: 'LUCAS', ha_min: 3 }, { quem: 'Bia', ha_min: 1 }], 'o Lucas está lá desde o começo (o reaviso não zera); o Lucas da GOOD saiu');
/* uma posição por vez: abrir outra tira da anterior — e voltar conta de novo */
est('Lucas', 'A-01-01-02', 'girassol', 210000);
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', 220000).map((x) => x.quem), ['Adriano'], 'o Lucas foi pra outra posição: saiu desta');
assert.deepStrictEqual(est('Lucas', 'A-01-01-01', 'girassol', 230000).map((x) => x.quem + ':' + x.ha_min), ['Adriano:3', 'Bia:2'], 'voltou');
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', 240000).map((x) => x.quem + ':' + x.ha_min), ['Adriano:3', 'Lucas:0'], 'voltou agora: conta de novo (e vem depois de quem já estava)');
/* saiu (a tela avisou) */
P.sai({ quem: 'Adriano', empresa: 'good' });
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', 250000).map((x) => x.quem), ['Lucas'], 'o Adriano saiu');
/* sem aviso por 2 min: sai sozinho (celular bloqueado, aba fechada) — com 2 min certinhos ainda está */
P._zerar();
est('Lucas', 'A-01-01-01', 'girassol', 0);
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', P.TTL_MS).map((x) => x.quem), ['Lucas'], 'com 2 min ainda está');
assert.deepStrictEqual(est('Bia', 'A-01-01-01', 'girassol', P.TTL_MS + 1), [], 'passou de 2 min sem avisar: saiu');
/* sem posição ou sem nome: nada (e não guarda) */
P._zerar();
assert.deepStrictEqual([est('', 'A-01-01-01'), est('Lucas', '  '), est('Bia', 'A-01-01-01')], [[], [], []], 'sem nome ou sem posição: nada guardado');
/* o nome comprido é cortado */
P._zerar();
est('L'.repeat(200), 'A-01-01-01');
assert.strictEqual(est('Bia', 'A-01-01-01')[0].quem.length, 60, 'nome de no máximo 60');
/* o teto da memória: quem passa dele não aparece (os de dentro continuam reavisando) */
P._zerar();
for (let i = 0; i < P.MAX_PESSOAS; i++) est('p' + i, 'A-01-01-01');
assert.strictEqual(est('fora', 'A-01-01-02').length, 0);
assert.ok(!est('p0', 'A-01-01-02').some((x) => x.quem === 'fora') && est('p1', 'A-01-01-02').some((x) => x.quem === 'p0'), 'passou do teto: não entra; quem já estava muda de posição');
P._zerar();
console.log('ok — 👤 quem está em cada posição: o outro aparece (das duas empresas), a pessoa não vê ela mesma, uma posição por vez, sai ao avisar e sozinha em 2 min, há quanto tempo chegou, o teto da memória');
