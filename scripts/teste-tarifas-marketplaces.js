'use strict';
/* 25/12/2026 — o documento único das tarifas (docs/TARIFAS-MARKETPLACES.md) diz o MESMO que o código cobra, e aponta pra arquivos que existem. */
const assert = require('assert'); const fs = require('fs'), path = require('path');
const G = require('./gera-tarifas-marketplaces'), RAIZ = path.join(__dirname, '..');
const doc = fs.readFileSync(G.DOC, 'utf8');
assert.strictEqual(doc, G.refazer(doc), 'o documento está atrasado em relação às regras: rode `node scripts/gera-tarifas-marketplaces.js`');
/* os trechos vêm mesmo das regras de hoje (valores conferidos à mão) */
for (const t of ['| até R$ 79,99 | 20% | R$ 4,50 |', '| de R$ 200,00 em diante | 14% | R$ 26,00 |', '| até R$ 49,99 | 10% | R$ 4,00 |', 'Mais 6% do programa de envio.', '| até 500 g | R$ 35,90 | R$ 38,90 |', '| de 5 kg a 9 kg | R$ 77,90 | R$ 84,90 |', '| acima de 200 kg | R$ 375,90 | R$ 405,90 |']) assert.ok(doc.includes(t), t);
/* número trocado à mão é acusado; trecho apagado também */
assert.notStrictEqual(G.refazer(doc.replace('R$ 84,90', 'R$ 84,00')), doc.replace('R$ 84,90', 'R$ 84,00'));
assert.throws(() => G.refazer(doc.replace('<!-- fim: magalu -->', '')), /falta o trecho magalu/);
/* 27/12: os degraus, conferidos à mão — ML 5 kg: 78,99 × 78,5% − 10,25 = 51,76 = 91,10 × 78,5% − 19,75; Shopee: 79,99 − 8,00 − 20,50 = 51,49 = 88,80 × 76% − 16; Magalu 2 kg sem o desconto */
{
  const { compensaDesde: c, sobraDe: s } = G;
  assert.deepStrictEqual([s('ml', 78.99, 5), s('ml', 79, 5), c('ml', 79, 5), s('ml', 91.1, 5) >= s('ml', 78.99, 5), s('ml', 91, 5) < s('ml', 78.99, 5)], [51.76, 42.27, 91.1, true, true]);
  assert.deepStrictEqual([s('shopee', 79.99), c('shopee', 80), c('shopee', 100), c('shopee', 200)], [51.49, 88.8, 105.3, 207.9]);
  assert.deepStrictEqual([s('magalu_cheio', 78.99, 2), s('magalu_cheio', 79, 2), s('magalu_metade', 79, 2), c('magalu_cheio', 79, 2), c('magalu_metade', 79, 2)], [56.24, 16.51, 37.96, 131.9, 103.4]);
  assert.deepStrictEqual([s('amazon', 78.99, 1), c('amazon', 79, 1)], [52.49, 88]);
  /* o caso do dono: de 77 pra 84,90 sobra MENOS, e quanto mais pesado, pior */
  assert.ok(s('ml', 84.9, 5) < s('ml', 77, 5) && s('ml', 84.9, 10) - s('ml', 77, 10) < s('ml', 84.9, 5) - s('ml', 77, 5) && s('shopee', 84.9) < s('shopee', 77));
  /* daí pra cima nunca mais sobra menos, nem nos degraus seguintes (o de 10 kg atravessa os de 100 e 120) */
  for (const kg of [0.3, 5, 10, 20]) for (let p = c('ml', 79, kg); p < 400; p += 0.1) assert.ok(s('ml', Math.round(p * 100) / 100, kg) >= s('ml', 78.99, kg), kg + ' kg a R$ ' + p);
  assert.ok(doc.includes('| até 5 kg | R$ 10,25 | R$ 19,75 | R$ 91,10 |') && doc.includes('| R$ 88,80 | R$ 105,30 | R$ 207,90 |') && /R\$ 79 em diante \| grátis rápido, \*\*obrigatório\*\*/.test(doc));
  /* o TikTok não tem degrau: R$ 49,99 e R$ 50,00 pagam a mesma taxa */
  const { tarifaPelaRegra: t } = require('../lib/tarifa-canal-regra'); assert.strictEqual(t({ canal: 'tiktok', preco: 49.99, dia: '2026-12-27' }).valor, t({ canal: 'tiktok', preco: 50, dia: '2026-12-27' }).valor);
}
/* todo arquivo citado existe */
const citados = Array.from(new Set(Array.from(doc.matchAll(/`((?:lib|docs|scripts)\/[A-Za-z0-9_./-]+\.(?:js|md))`/g)).map((m) => m[1]).concat(Array.from(doc.matchAll(/`node (scripts\/[a-z-]+\.js)`/g)).map((m) => m[1]))));
assert.ok(citados.length >= 10); for (const c of citados) assert.ok(fs.existsSync(path.join(RAIZ, c)), 'o documento cita ' + c + ', que não existe');
assert.ok(fs.readFileSync(path.join(RAIZ, 'CLAUDE.md'), 'utf8').includes('docs/TARIFAS-MARKETPLACES.md'), 'o CLAUDE.md manda ler');
console.log('ok — as tarifas dos marketplaces: o documento diz o mesmo que o código (' + citados.length + ' arquivos citados existem)');
