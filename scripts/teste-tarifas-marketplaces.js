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
/* todo arquivo citado existe */
const citados = Array.from(new Set(Array.from(doc.matchAll(/`((?:lib|docs|scripts)\/[A-Za-z0-9_./-]+\.(?:js|md))`/g)).map((m) => m[1]).concat(Array.from(doc.matchAll(/`node (scripts\/[a-z-]+\.js)`/g)).map((m) => m[1]))));
assert.ok(citados.length >= 10); for (const c of citados) assert.ok(fs.existsSync(path.join(RAIZ, c)), 'o documento cita ' + c + ', que não existe');
assert.ok(fs.readFileSync(path.join(RAIZ, 'CLAUDE.md'), 'utf8').includes('docs/TARIFAS-MARKETPLACES.md'), 'o CLAUDE.md manda ler');
console.log('ok — as tarifas dos marketplaces: o documento diz o mesmo que o código (' + citados.length + ' arquivos citados existem)');
