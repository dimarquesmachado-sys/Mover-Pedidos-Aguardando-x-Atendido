'use strict';
/* A SETINHA DO MARKETPLACE COM O NOME DO CANAL (23/12/2026) — o dono, com o print do histórico do checkout: "tem lá NF setinha
   (link) e depois já outra setinha. Teria q ter algum dizer MKTPlace algo assim, Shopee … pra ajustar em todos checkouts lib".
   O `linksMkt` de PRODUÇÃO (tirado do modelo único do painel — vale pras três empresas) roda aqui: cada canal sai com o nome
   dele antes da seta, do tamanho do "NF↗" e com um respiro; o endereço de cada um não mudou; quem não é admin não ganha link. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
const m = /\nfunction linksMkt\(o\)\{[\s\S]*?\n\}/.exec(html);
assert.ok(m, 'não achei o linksMkt no painel');
const fonte = m[0].split('{{PREFIXO}}').join('/amb-checkout-offline').split('{{EMPRESA}}').join('amb');
const montar = (admin) => new Function('souAdmin', fonte + '\nreturn linksMkt;')(() => admin);
const L = montar(true);
const partes = (h) => { const x = /^<a href="([^"]+)" target="_blank" rel="noopener" onclick="event\.stopPropagation\(\)" title="([^"]+)" style="([^"]+)">([^<]+)<\/a>$/.exec(h); assert.ok(x, 'o link não tem o formato esperado: ' + h); return { href: x[1], titulo: x[2], estilo: x[3], texto: x[4] }; };

const CASOS = [
  ['Shopee', 'Shopee↗', '/amb-checkout-offline/ir-shopee?sn=2612AB'],
  ['Mercado Livre', 'ML↗', 'https://www.mercadolivre.com.br/vendas/2612/detalhe'],
  ['ML', 'ML↗', 'https://www.mercadolivre.com.br/vendas/2612/detalhe'],
  ['Magalu', 'Magalu↗', '/magalu/ir/amb?n=2612AB'],
  ['TikTok Shop', 'TikTok↗', 'https://seller-br.tiktok.com/order/detail?order_no=2612&shop_region=BR'],
  ['Amazon', 'Amazon↗', 'https://sellercentral.amazon.com.br/orders-v3/order/2612AB'],
];
for (const [mk, texto, href] of CASOS) {
  const p = partes(L({ marketplace: mk, numero_loja: ' 2612AB ' }));
  assert.strictEqual(p.texto, texto, mk + ': a seta saiu sem o nome do canal');
  assert.strictEqual(p.href, href, mk + ': o endereço mudou');
  /* do tamanho do "NF↗" do lado, com respiro e sem quebrar no meio */
  for (const pedaco of ['font-size:11px', 'font-weight:700', 'margin-left:6px', 'white-space:nowrap', 'text-decoration:none']) assert.ok(p.estilo.split(';').includes(pedaco), mk + ': falta ' + pedaco + ' no estilo');
  assert.ok(/\(admin\)$/.test(p.titulo));
}
/* nenhuma seta sozinha em lugar nenhum da função */
assert.ok(!/>↗<\/a>/.test(fonte), 'sobrou seta sem nome no linksMkt');
/* canal que o painel não conhece, sem número, e quem não é admin: sem link */
assert.strictEqual(L({ marketplace: 'Madeira Madeira', numero_loja: '1' }), '');
assert.strictEqual(L({ marketplace: 'Shopee', numero_loja: '' }), '');
assert.strictEqual(L(null), '');
assert.strictEqual(montar(false)({ marketplace: 'Shopee', numero_loja: '2612AB' }), '', 'o estoquista ganhou o link do marketplace');
/* o "NF↗" do lado tem o mesmo tamanho (a referência do dono) */
assert.ok(/font-size:11px;font-weight:700;color:#4ade80">NF\\u2197<\/a>/.test(html), 'o NF↗ mudou de tamanho — o do marketplace acompanha ele');
/* os dois lugares do histórico continuam usando a função (a linha do detalhe, depois do NF↗, e a fileira dos botões) */
assert.strictEqual(html.split("linkBlingNF(h)+linksMkt(h)").length, 2);
assert.strictEqual(html.split("\n      linksMkt(h)+\n").length, 2);
console.log('✓ setinha do marketplace: sai com o nome do canal (Shopee↗, ML↗, Magalu↗, TikTok↗, Amazon↗), do tamanho do NF↗; o endereço não mudou; só admin');
