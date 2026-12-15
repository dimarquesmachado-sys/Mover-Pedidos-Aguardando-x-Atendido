'use strict';
/* 14/12 — O ⏳ AGUARDANDO DO FRETE DIZ O PORQUÊ DO CANAL DA VENDA (o dono, na Análise de Vendas da AMBTotal filtrada na Magalu:
   "isso é magalu […] Mas se passo o cursor em cima do aguardando, diz falando de Shopee"). O selo vale pra qualquer canal (a linha
   tem M.C. e ainda não tem frete do vendedor), mas o texto — e o do ⏳ da M.C. — explicava SÓ a Shopee. Prova, com a função DE
   PRODUÇÃO recortada do lib/checkout/painel/dashboard.html:
     - Shopee: o escrow; Magalu: a estimativa que não saiu e o real na entrega; outro canal: o texto geral — nenhum fala do outro;
     - a linha da Análise usa o texto do canal dela (P.ck) no selo e no ⏳ da M.C., e não sobrou texto fixo da Shopee ali. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'dashboard.html'), 'utf8');
const i = HTML.indexOf('function freteAguardandoTexto(ck){'), j = HTML.indexOf('\nfunction calcPL(h){', i);
assert.ok(i >= 0 && j > i, 'os marcadores do freteAguardandoTexto existem e estão na ordem');
const freteAguardandoTexto = new Function(HTML.slice(i, j) + '\nreturn freteAguardandoTexto;')();

const sh = freteAguardandoTexto('shopee'), mg = freteAguardandoTexto('magalu');
assert.ok(/Shopee/.test(sh.aviso) && /escrow/.test(sh.aviso) && /escrow/.test(sh.mc), 'Shopee: o escrow');
assert.ok(/Magalu/.test(mg.aviso) && /medidas/.test(mg.aviso) && /entregar/.test(mg.aviso) && /Magalu/.test(mg.mc), 'Magalu: a estimativa que não saiu e o real na entrega');
assert.ok(!/Shopee|escrow/.test(mg.aviso + mg.mc), 'Magalu não fala da Shopee (o caso do dono)');
for (const ck of ['ml', 'tiktok', 'amazon', 'madeira', 'leroy', 'outro', undefined]) {
  const t = freteAguardandoTexto(ck);
  assert.ok(t.aviso && t.mc && !/Shopee|escrow|Magalu/.test(t.aviso + t.mc), (ck || 'sem canal') + ': o texto geral, sem falar de outro canal');
}
for (const ck of ['shopee', 'magalu', 'ml']) {
  const t = freteAguardandoTexto(ck);
  assert.ok(!/["<>]/.test(t.aviso + t.mc), ck + ': o texto entra num title="…" — sem aspas nem tags');
}

/* a linha da Análise: o selo e o ⏳ da M.C. com o texto do canal da linha */
const a = HTML.indexOf("(_frPend?'<span class=\"st warn\" style=\"font-size:9px;cursor:help\""), b = HTML.indexOf("'<td class=\"num '+(pmc!=null", a);
assert.ok(a >= 0 && b > a, 'os marcadores da linha da Análise existem e estão na ordem');
const linha = HTML.slice(a, b);
assert.ok(linha.includes("'+freteAguardandoTexto(P.ck).aviso+'") && linha.includes("'+freteAguardandoTexto(P.ck).mc+'"), 'a linha usa o texto do canal no selo e na M.C.');
assert.ok(!/na Shopee/.test(linha), 'não sobrou texto fixo da Shopee na linha');

console.log('ok — o ⏳ AGUARDANDO do frete: cada canal com o seu porquê (Shopee: escrow; Magalu: a estimativa e a entrega; os outros: o geral), no selo e na M.C. da linha');
