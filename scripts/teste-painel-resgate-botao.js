'use strict';
/* O ↩ RESGATAR DO HISTÓRICO SÓ ABRE QUANDO PEDEM (02/12/2026). O dono, no 🕘 Últimos pedidos finalizados do Checkout
   Offline: "Essa barrinha de busca, faz ela abrir só se clicar em "Resgatar Pedido (clique aqui)". melhora o nome também.
   Pq como aparecem 2 barras, às vezes confunde a gente qdo queremos só pesquisar 1 pedido qualquer."
   O código DE PRODUÇÃO (recortado do painel: o miolo do modal que o abrirHistorico monta e a função abrirResgate) roda aqui:
   A. o modal: a busca é a ÚNICA barra à vista; o admin ganha o botão "↩ Resgatar pedido que sumiu (clique aqui)" na linha
      do ⚡ Só FLEX e o campo do resgate vem FECHADO logo embaixo; o estoquista não tem nem o botão nem o campo
   B. o clique: abre o campo (com o cursor nele) e marca o botão; outro clique fecha; sem o campo (estoquista), nada quebra
   C. o resgate continua o mesmo: Enter no campo e o botão Resgatar chamam o resgatarPedido, que lê o mesmo campo
   D. as três empresas servem a mesma peça (o botão e a função uma vez em cada) */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');

/* ── A ── o modal, montado pela expressão de produção */
const ab = tela.indexOf('async function abrirHistorico(){'), i0 = tela.indexOf('  md.innerHTML =\n', ab), i1 = tela.indexOf("'</div>';\n", i0);
assert.ok(ab > 0 && i0 > ab && i1 > i0, 'não achei o modal do histórico no painel');
const modal = (admin) => new Function('souAdmin', 'return (' + tela.slice(i0 + '  md.innerHTML ='.length, i1 + "'</div>'".length) + ');')(() => admin);
const visiveis = (h) => {   /* os campos de texto fora de bloco escondido (display:none) */
  let fora = h; for (const m of h.matchAll(/<div id="resgLinha" style="display:none;[^"]*">.*?<\/div>/g)) fora = fora.replace(m[0], '');
  return [...fora.matchAll(/<input id="([^"]+)" class="buscafld"/g)].map((m) => m[1]);
};
const adm = modal(true), est = modal(false);
assert.deepStrictEqual(visiveis(adm), ['histBusca'], 'admin: a busca é a única barra à vista');
assert.deepStrictEqual(visiveis(est), ['histBusca'], 'estoquista: só a busca');
const chips = /<div style="margin:-2px 0 8px;display:flex;gap:6px;align-items:center;flex-wrap:wrap"><button class="chip flex" id="histFlexBtn"[^]*?<\/div>/.exec(adm);
assert.ok(chips && chips[0].endsWith('<button class="chip" id="histResgBtn" onclick="abrirResgate()" aria-expanded="false" title="pra devolver pra lista um pedido que sumiu dela e daqui do histórico (não é a busca)">↩ Resgatar pedido que sumiu (clique aqui)</button></div>'),
  'admin: o botão do resgate, com o nome novo, no fim da linha do ⚡ Só FLEX (sem linha a mais)');
const linha = /<div id="resgLinha" style="([^"]*)">(.*?)<\/div>/.exec(adm);
assert.ok(linha, 'admin: o campo do resgate está no modal');
assert.ok(adm.indexOf(chips[0]) + chips[0].length === adm.indexOf(linha[0]), 'o campo abre logo embaixo da linha do botão');
assert.strictEqual(linha[1], 'display:none;margin:-2px 0 8px;gap:6px;align-items:center;flex-wrap:wrap', 'o campo nasce FECHADO');
assert.strictEqual(linha[2], '<input id="resgNum" class="buscafld" style="flex:1;min-width:150px;margin:0" placeholder="nº do pedido que sumiu (ou id:&lt;ID do Bling&gt;)" autocomplete="off" onkeydown="if(event.key===\'Enter\')resgatarPedido()" /><button class="btn warn sm" onclick="resgatarPedido()">Resgatar</button>',
  'dentro dele, o campo (com o nome novo) e o botão Resgatar');
assert.ok(!/histResgBtn|resgLinha|resgNum|abrirResgate/.test(est), 'estoquista: nem o botão nem o campo do resgate');

/* ── B ── o clique, na função de produção */
const fn = /\nfunction abrirResgate\(\)\{\n[\s\S]*?\n\}\n/.exec(tela);
assert.ok(fn, 'não achei a função abrirResgate no painel');
const montar = (comCampo) => {
  const classes = new Set(), el = {
    resgLinha: comCampo ? { style: { display: /display:([a-z]+)/.exec(linha[1])[1] } } : null,   /* o estado inicial é o do modal */
    histResgBtn: comCampo ? { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } } : null,
    resgNum: comCampo ? { focos: 0, focus() { this.focos++; } } : null,
  };
  const clicar = new Function('document', fn[0] + 'abrirResgate();');
  const document = { getElementById: (id) => { if (!(id in el)) throw new Error('id inesperado: ' + id); return el[id]; } };
  return { el, classes, clicar: () => clicar(document) };
};
{ const t = montar(true);
  t.clicar();
  assert.deepStrictEqual([t.el.resgLinha.style.display, t.classes.has('on'), t.el.histResgBtn.attrs['aria-expanded'], t.el.resgNum.focos], ['flex', true, 'true', 1], '1º clique: o campo abre, o botão fica marcado e o cursor vai pro campo');
  t.clicar();
  assert.deepStrictEqual([t.el.resgLinha.style.display, t.classes.has('on'), t.el.histResgBtn.attrs['aria-expanded'], t.el.resgNum.focos], ['none', false, 'false', 1], '2º clique: fecha (e não puxa o cursor)');
  t.clicar();
  assert.deepStrictEqual([t.el.resgLinha.style.display, t.el.resgNum.focos], ['flex', 2], 'abre de novo'); }
assert.doesNotThrow(() => montar(false).clicar(), 'sem o campo (estoquista): não quebra');

/* ── C ── o resgate é o mesmo: lê o mesmo campo; o botão do modal chama a função que existe */
const resg = tela.slice(tela.indexOf('async function resgatarPedido(){'), tela.indexOf('\nasync function reabrirPedido('));
assert.ok(resg.startsWith("async function resgatarPedido(){\n  var el = document.getElementById('resgNum');") && resg.includes("{{PREFIXO}}/reabrir/"), 'o resgatarPedido lê o campo resgNum e chama a rota de sempre');
assert.strictEqual(tela.split('function abrirResgate(){').length - 1, 1, 'a função uma vez');

/* ── D ── as três empresas */
{ const P = require('../lib/checkout/painel/painel-galpao');
  for (const pasta of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
    const h = P.renderizar(require(path.join(raiz, pasta, 'painel-marca.js')));
    assert.deepStrictEqual([h.split('function abrirResgate(){').length - 1, h.split('id="histResgBtn" onclick="abrirResgate()"').length - 1, h.split('<div id="resgLinha" style="display:none;').length - 1], [1, 1, 1], pasta);
  } }

console.log('✓ teste-painel-resgate-botao: no histórico, o ↩ Resgatar só abre pelo botão "Resgatar pedido que sumiu (clique aqui)" — a busca fica sozinha');
