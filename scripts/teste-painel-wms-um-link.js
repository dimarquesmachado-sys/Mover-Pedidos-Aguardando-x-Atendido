'use strict';
/* UM LINK SÓ PRA GESTÃO DE ESTOQUE (WMS) NO CHECKOUT OFFLINE, PRO ADMIN (02/12/2026). O dono: "no checkout offline tem 2 links
   de gestão estoque WMS. Pra mim, admin, tem que ficar 1 só".
   O admin tem o item na barra de cima (public/comum/nav.js); o botão do painel é o caminho do estoquista. A função DE
   PRODUÇÃO (recortada do painel) roda aqui com um documento de mentira:
   A. admin com o item na barra de cima → o botão do painel some; sem o item lá (barra não montou, ou é a do estoquista)
      → o botão fica; (14/12, o dono: "Botao repetindo, tela celular estoquista") estoquista com o item na barra DELE → o
      botão some também; sem o item lá → fica; a barra do outro papel não conta; sem botão (WMS desligado na empresa) não dá erro
   B. a chamada: logo depois de decidir a barra pelo papel, toda vez
   C. o que ela procura existe de verdade: o botão do painel abre /localizacao?aba=planta e a barra do admin (nav.js) é
      marcada data-papel="admin" e tem o item do WMS como link — nas empresas com o WMS ligado */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');

/* ── A ── */
const fn = /function umLinkDoWms\(\)\{[\s\S]*?\n\}\n/.exec(tela);
assert.ok(fn, 'não achei a função umLinkDoWms no painel');
const rodar = (o) => {
  const pedidos = [];
  const document = { querySelector: (sel) => { pedidos.push(sel);
    if (sel === 'button[onclick*="localizacao?aba=planta"]') return o.botao || null;
    if (sel === '#nav-paineis[data-papel="admin"] a[href*="localizacao?aba=planta"]') return o.barraAdminComItem ? {} : null;
    if (sel === '#nav-paineis[data-papel="estoquista"] a[href*="localizacao?aba=planta"]') return o.barraEstoquistaComItem ? {} : null;
    throw new Error('seletor inesperado: ' + sel); } };
  new Function('document', 'souAdmin', fn[0] + 'umLinkDoWms();')(document, () => !!o.admin);
  return pedidos;
};
{ const botao = { style: { display: '' } };
  rodar({ botao, admin: true, barraAdminComItem: true }); assert.strictEqual(botao.style.display, 'none', 'admin com o item na barra de cima: o botão do painel some');
  rodar({ botao, admin: false, barraAdminComItem: false }); assert.strictEqual(botao.style.display, '', 'trocou pra estoquista na mesma aba (a barra dele ainda sem o item): o botão volta');
  rodar({ botao, admin: true, barraAdminComItem: false }); assert.strictEqual(botao.style.display, '', 'admin SEM o item na barra de cima (a barra não montou): o botão fica — ninguém sem caminho');
  botao.style.display = 'none'; rodar({ botao, admin: false, barraAdminComItem: true }); assert.strictEqual(botao.style.display, '', 'estoquista: a barra do ADMIN não conta — sem o item na dele, o botão fica');
  rodar({ botao, admin: false, barraEstoquistaComItem: true }); assert.strictEqual(botao.style.display, 'none', '14/12: estoquista com o item na barra dele — o botão repetido some (o print do Adriano)');
  rodar({ botao, admin: true, barraEstoquistaComItem: true }); assert.strictEqual(botao.style.display, '', 'admin: a barra do estoquista não conta');
  assert.deepStrictEqual(rodar({ admin: true, barraAdminComItem: true }), ['button[onclick*="localizacao?aba=planta"]'], 'sem o botão (WMS desligado na empresa): não procura mais nada e não dá erro'); }

/* ── B ── */
assert.ok(/async function carregarLista\(\)\{\n  _revelaRelatorio\(\);\n  umLinkDoWms\(\);[^\n]*\n/.test(tela), 'a chamada vem logo depois de decidir a barra pelo papel');
assert.ok(/function _revelaRelatorio\(\)\{[^\n]*\n  if\(souAdmin\(\)\)\{ if\(window\.navPaineisMostrar\) window\.navPaineisMostrar\(\); \} else if\(window\.navPaineisEstoquista\) window\.navPaineisEstoquista\(\);\}\n/.test(tela), 'é o _revelaRelatorio que monta a barra pelo papel');
assert.strictEqual(tela.split('umLinkDoWms()').length - 1, 2, 'a função e UMA chamada');

/* ── C ── */
assert.strictEqual(tela.split("<button class=\"btn sec sm\" onclick=\"window.open('{{PREFIXO}}/localizacao?aba=planta','_blank')\"").length - 1, 1, 'o botão do painel que a função procura');
{ const nav = fs.readFileSync(path.join(raiz, 'public', 'comum', 'nav.js'), 'utf8');
  const montar = nav.slice(nav.indexOf('  function montar() {'), nav.indexOf('  window.navPaineisMostrar = montar;'));
  assert.ok(montar.includes("bar.id = 'nav-paineis';") && montar.includes("bar.setAttribute('data-papel', 'admin');") && montar.includes('.concat(itensEstoque())') && montar.includes("document.createElement(atual ? 'span' : 'a')") && /el\.href = \(p\[1\]\.indexOf\('http'\) === 0\) \? p\[1\] : HOST_NAV \+ p\[1\];/.test(montar), 'a barra do admin: #nav-paineis, data-papel="admin", os itens do estoque como link');
  for (const pasta of ['girassol-backup-offline', 'good-checkout-offline']) assert.ok(nav.includes("['🏭 Gestão de Estoque (WMS)', '/" + pasta + "/localizacao?aba=planta']"), pasta + ': o item do WMS na barra de cima');
  const est = nav.slice(nav.indexOf('  function montarEstoquista() {'), nav.indexOf('  function montar() {'));
  assert.ok(est.includes("'estoquista'") && !/data-papel', 'admin'/.test(est), 'a barra do estoquista não se passa pela do admin');
  /* (14/12) a do estoquista é marcada data-papel="estoquista" e leva o item do WMS da empresa da tela como link (o que a função procura) */
  assert.ok(est.includes("bar.setAttribute('data-papel', 'estoquista');") && est.includes('var itens = itensEstoque()') && est.includes("el.href = (p[1].indexOf('http') === 0) ? p[1] : HOST_NAV + p[1];"), 'a barra do estoquista: o papel e o item do WMS como link'); }
/* as três empresas servem a mesma peça: com o WMS ligado o painel tem a função e o botão; desligado (AMB), a função fica e não acha botão */
{ const P = require('../lib/checkout/painel/painel-galpao');
  for (const [pasta, ligado] of [['girassol-backup-offline', true], ['good-checkout-offline', true], ['amb-checkout-offline', false]]) {
    const h = P.painelDaEmpresa(require(path.join(raiz, pasta, 'painel-marca.js')), { galpao: ligado });
    assert.deepStrictEqual([h.split('function umLinkDoWms(){').length - 1, h.split("window.open('/" + pasta + "/localizacao?aba=planta','_blank')").length - 1], [1, ligado ? 1 : 0], pasta);
  } }

console.log('✓ teste-painel-wms-um-link: pro admin e (14/12) pro estoquista, um link só pra Gestão de Estoque (WMS) no Checkout Offline');
