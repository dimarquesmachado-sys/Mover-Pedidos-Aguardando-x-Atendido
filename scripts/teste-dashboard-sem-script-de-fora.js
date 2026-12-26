'use strict';
/* 26/12/2026 (a revisão de segurança dos agentes) — O DASHBOARD NÃO RODA CÓDIGO DE OUTRO SITE. O Chart.js vinha da cdnjs: trocado lá, rodaria com o login do admin, que alcança os
   agentes e o DRE. Agora é o arquivo oficial (chart.js 4.4.1 do npm, dist/chart.umd.js), servido por nós e conferido byte a byte aqui. */
const assert = require('assert'), fs = require('fs'), path = require('path'), crypto = require('crypto'), raiz = path.join(__dirname, '..');
const DE_FORA = /<script[^>]+src=["']?(?:https?:)?\/\//i;
for (const f of ['dashboard', 'agentes', 'dre', 'dre-lancamentos', 'dre-notas', 'dre-venda', 'dre-configuracao', 'financas', 'estoque-foto']) assert.ok(!DE_FORA.test(fs.readFileSync(path.join(raiz, 'lib/checkout/painel', f + '.html'), 'utf8')), f + ': script de outro site numa tela do admin');
const html = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/dashboard.html'), 'utf8'), src = /<script src="\/comum\/(chart-[^"]+)">/.exec(html); assert.ok(src, 'o dashboard sem o gráfico');
const arq = fs.readFileSync(path.join(raiz, 'public/comum', src[1])); assert.strictEqual(crypto.createHash('sha256').update(arq).digest('hex'), '74401d738dd3e03ee5dfb3b6841210fe2c4ead8a960c4011ca4ba0b78a9fd8f3', 'o arquivo não é o oficial');
{ const m = { exports: {} }; new Function('module', 'exports', arq.toString())(m, m.exports); assert.strictEqual(m.exports.version, '4.4.1'); }
for (const id of ['girassol', 'good', 'ambtotal']) assert.ok(require('../lib/checkout/painel/empresas').painelDaEmpresa(id, { defaultAliq: {} }).includes('src="/comum/' + src[1] + '"'), id);
console.log('ok — as telas do admin não carregam script de outro site; o Chart.js é o oficial, servido por nós');
