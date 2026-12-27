'use strict';
/* 27/12/2026 — "⚠ 2 ponto(s) a conferir · UF 0%" COM NADA A CONFERIR. O dono, num domingo com 28 vendas e nenhuma bipada: "Pq fica mostrando … alerta 2 pontos a conferir?".
   A UF e a nota só existem no pedido já bipado; sem nenhum, a conta dava 0%. Prova com os pedaços DE PRODUÇÃO do lib/checkout/painel/dashboard.html: sem bipado, os dois selos somem
   e não contam; com bipado, continuam contando; os outros três não mudam. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'dashboard.html'), 'utf8');
const entre = (a, b) => { const i = HTML.indexOf(a), j = HTML.indexOf(b, i); assert.ok(i >= 0 && j > i && HTML.indexOf(a, i + 1) < 0, 'marcador: ' + a); return HTML.slice(i, j); };
const conta = entre('  const pc = (a,b)=> b? Math.round(a/b*100) : 0;', '  // 28/07: o indicador vive ao lado'), topo = entre("    if(cd) cd.innerHTML = '<div style=", '// no celular ele aparece aqui').replace(/\}\s*$/, '');
const cover = entre('    resumo+\n    \'<span class="dim covItem">', "    ((cVal<90||cItem<90)?").replace(/\+\s*$/, '');
const tela = new Function('x', 'const { PER, AGD, comValor, itensComValor, itensTot, comUF, pedNF, pedTarReal } = x, dBR = (d) => d, de = "D", ate = "A", cd = {};' + conta + topo + ';\n const tela = ' + cover + ';\n return { resumo, celular: cd.innerHTML, tela, selos: (h) => [...h.matchAll(/>([^<>]+) <b>(-?\\w+)%<\\/b>/g)].map((m) => m[1] + ' + "' '" + ' + m[2]) };');
const v = (o) => { const r = tela(Object.assign({ PER: [], AGD: new Array(28), comValor: 28, itensComValor: 33, itensTot: 33, comUF: 0, pedNF: 0, pedTarReal: 28 }, o)); return { aviso: (/(\d+) ponto\(s\) a conferir · ([^<]+?) </.exec(r.resumo) || []).slice(1), ok: /dados completos/.test(r.resumo), celular: r.selos(r.celular), tela: r.selos(r.tela), r }; };

let x = v(); assert.deepStrictEqual([x.aviso, x.ok], [[], true], 'o caso do dono: 28 vendas, nenhuma bipada — nada a conferir');
assert.deepStrictEqual([x.celular, x.tela], [['valor 100', 'valor/item 100', 'tarifa real 100'], ['valor 100', 'valor/item 100', 'tarifa real 100']], 'os selos de UF e nota somem, no celular e no notebook'); assert.ok(!/null|undefined|NaN/.test(x.r.celular + x.r.tela + x.r.resumo));
x = v({ PER: new Array(10), AGD: new Array(18), comUF: 0, pedNF: 10 }); assert.deepStrictEqual([x.aviso, x.celular], [['1', 'UF 0%'], ['valor 100', 'valor/item 100', 'UF 0', 'nota fiscal 100', 'tarifa real 100']], 'com pedido bipado, UF em 0% é falta de verdade');
x = v({ PER: new Array(10), AGD: new Array(18), comUF: 9, pedNF: 5 }); assert.deepStrictEqual([x.aviso, x.tela.slice(2, 4)], [['2', 'nota fiscal 50%'], ['UF 90', 'nota fiscal 50']], 'a conta é sobre os bipados, e a pior vem primeiro');
x = v({ comValor: 14, pedTarReal: 0 }); assert.deepStrictEqual(x.aviso, ['2', 'tarifa real 0%'], 'os outros continuam avisando sem nenhum bipado');
assert.ok((x.r.celular + x.r.tela).split('dos pedidos já bipados').length === 1); assert.strictEqual((v({ PER: [1], comUF: 1, pedNF: 1 }).r.tela.match(/covItem [gw]" title="dos pedidos já bipados"/g) || []).length, 2, 'no notebook o selo segue escondido no celular (covItem)');
console.log('ok — os pontos a conferir do dashboard: sem pedido bipado, UF e nota não são 0%, não são nada; com bipado, contam');
