'use strict';
/* 27/12/2026 — O CÓDIGO DA COLETA DO MERCADO LIVRE SEMPRE NUM CANTO DO CHECKOUT (lib/checkout/ml-coleta-do-dia e painel/painel-codigo-coleta.js). O dono: "não só mandar email,
   mas no checkout, dá pra deixar então ali num canto esse código do MLivre. Tipo: MLivre, data, Código".
   A: o que chegou hoje (e o de outro dia, que não entra) · B: disco, reinício, o que o e-mail já tinha levado · C: o canto da tela. (A rota no servidor de verdade: teste-coleta-ultima-tentativa.js) */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const M = require('../lib/checkout/ml-coleta-do-dia'), CC = require('../lib/checkout/ml-codigo-coleta');
const nova = (o) => { const D = (o && o.D) || {}; let hoje = '2026-12-27'; const p = M.criar(Object.assign({ arquivo: 'h', readJson: (f, x) => (f in D ? JSON.parse(D[f]) : x), writeJson: (f, x) => { D[f] = JSON.stringify(x); return true; }, dia: () => hoje }, o)); return { p, D, vira: (d) => { hoje = d; } }; };
(async () => {
  /* ═══ A ═══ */
  { const { p, vira, D } = nova(); assert.deepStrictEqual(p.hoje(), { dia: '2026-12-27', codigo: null });
    for (const c of ['', null, 'AB', 'AB 12 CD', '<b>x</b>']) assert.strictEqual(p.chegou(c, '2026-12-27'), false); assert.deepStrictEqual([p.hoje().codigo, Object.keys(D)], [null, []]);
    assert.ok(p.chegou('b7646a75', '2026-12-27')); assert.deepStrictEqual(p.hoje(), { dia: '2026-12-27', codigo: 'B7646A75' }); assert.ok(D.h, 'guardado no disco'); D.h = 'marca'; assert.ok(p.chegou('B7646A75', '2026-12-27')); assert.strictEqual(D.h, 'marca', 'a mesma leitura não escreve de novo');
    assert.ok(p.chegou('C1111111', '2026-12-27')); assert.strictEqual(p.hoje().codigo, 'C1111111', 'o último que chegou'); assert.ok(p.chegou('B7646A75', '2026-12-27')); assert.strictEqual(p.hoje().codigo, 'B7646A75');
    assert.strictEqual(p.chegou('D2222222', '2026-12-26'), false, 'chegou antes da meia-noite e foi atendido depois: é o de ontem');
    vira('2026-12-28'); assert.deepStrictEqual(p.hoje(), { dia: '2026-12-28', codigo: null }, 'o dia virou: sem código ainda');
    for (const c of ['B7646A75', 'C1111111']) assert.strictEqual(p.chegou(c, '2026-12-28'), false, 'a página de ontem aberta: o código velho não vira o de hoje'); assert.strictEqual(p.hoje().codigo, null);
    assert.ok(p.chegou('E3333333', '2026-12-28')); vira('2026-12-31'); assert.strictEqual(p.chegou('B7646A75', '2026-12-31'), false, 'nem dias depois'); }
  { const { p, vira, D } = nova(); for (let i = 1; i <= 9; i++) { vira('2027-01-0' + i); assert.ok(p.chegou('CODIGO0' + i, '2027-01-0' + i)); } assert.strictEqual(JSON.parse(D.h).antes.length, M.LEMBRA_DIAS); }

  /* ═══ B ═══ */
  { const D = {}, a = nova({ D }); a.p.chegou('B7646A75', '2026-12-27'); assert.strictEqual(nova({ D }).p.hoje().codigo, 'B7646A75', 'o reinício não perde');
    const b = nova({ D }); b.vira('2026-12-28'); assert.deepStrictEqual([b.p.hoje().codigo, b.p.chegou('B7646A75', '2026-12-28')], [null, false], 'reiniciou no outro dia: lembra que é de ontem');
    for (const x of ['null', '[1]', '{"dia":"2026-12-27","codigos":["<b>x</b>",null]}', '{"dia":5,"codigos":"x","antes":[null,{"dia":"ontem"}]}']) { const c = nova({ D: { h: x } }); assert.strictEqual(c.p.hoje().codigo, null, x); assert.ok(c.p.chegou('B7646A75', '2026-12-27')); }
    const log = console.log, dito = []; console.log = (t) => dito.push(t); let c; try { c = nova({ writeJson: () => false }); assert.ok(c.p.chegou('B7646A75', '2026-12-27')); } finally { console.log = log; } assert.strictEqual(c.p.hoje().codigo, 'B7646A75', 'disco cheio: vale na memória'); assert.ok(/não consegui gravar/.test(dito.join()));
    const e = nova({ deOutroDia: (x) => x === 'VELHO123' }); assert.strictEqual(e.p.chegou('VELHO123', '2026-12-27'), false); assert.throws(() => M.criar({ arquivo: 'x' }), /falta readJson/); }
  /* o que o e-mail já levou: o de outro dia é reconhecido, e o de hoje entra na estreia da peça */
  { const D = {}, d = { arquivo: 'e.json', readJson: (f, x) => (f in D ? JSON.parse(D[f]) : x), writeJson: (f, x) => { D[f] = JSON.stringify(x); return true; } }, hoje = CC.diaBR(), outro = CC.diaBR(Date.now() - 3 * 86400000);
    assert.deepStrictEqual([CC.ultimoDeHoje(d), CC.foiDeOutroDia(d, 'ONTEM123')], [null, false]); D['e.json'] = JSON.stringify({ dia: hoje, enviados: [{ codigo: 'HOJE1111' }, { codigo: 'HOJE2222' }], anteriores: [{ dia: outro, codigos: ['ONTEM123'] }] });
    assert.deepStrictEqual([CC.ultimoDeHoje(d), CC.foiDeOutroDia(d, 'ONTEM123'), CC.foiDeOutroDia(d, 'HOJE1111')], ['HOJE2222', true, false]);
    const RC = fs.readFileSync(path.join(__dirname, '../lib/checkout/rotas-comuns.js'), 'utf8'), i = RC.indexOf('_coleta().doDia.chegou(_corpo.codigo, _dia);'); assert.ok(i > RC.indexOf("via: 'chave_errada'") && i > RC.indexOf('_corpo.conferir === true') && i < RC.indexOf('const _r = await _coleta().receber('), 'só com a chave certa, e sem esperar o e-mail'); }

  /* ═══ C — o canto ═══ */
  { const abre = (semTopo) => { const n = {}, css = [], ordem = [], vao = { nextSibling: 'botoes' }, topo = { querySelector: (q) => (q === '.grow' ? vao : null), insertBefore: (x, d) => { ordem.push(d); n[x.id] = x; } }, dito = [];
      const c = { $: (id) => n[id] || null, esc: (t) => String(t).replace(/</g, '&lt;'), toast: (t) => dito.push(t), document: { head: { appendChild: (x) => css.push(x.textContent) }, querySelector: (q) => (q === 'header .htop' && !semTopo ? topo : null), createElement: () => ({ innerHTML: '', remove() { delete n[this.id]; } }) } };
      vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/painel-codigo-coleta.js'), 'utf8'), c); return { n, c, css, ordem, dito }; };
    const { n, c, css, ordem, dito } = abre(); c.codigoDaColeta(undefined); c.codigoDaColeta({}); assert.deepStrictEqual(Object.keys(n), [], 'servidor antigo: nada');
    c.codigoDaColeta({ dia: '2026-12-27', codigo: 'B7646A75' }); assert.strictEqual(n.mlColeta.innerHTML, '<small>MLivre 27/12</small><b>B7646A75</b>'); assert.deepStrictEqual(ordem, ['botoes'], 'na linha do título, à direita'); assert.strictEqual(n.mlColeta.onclick, null);
    c.codigoDaColeta({ dia: '2026-12-28', codigo: null }); assert.strictEqual(n.mlColeta.innerHTML, '<small>MLivre 28/12</small><i>sem código ainda</i>'); n.mlColeta.onclick(); assert.ok(/abre a página de Vendas do Mercado Livre/.test(dito[0]), 'o toque diz como ele aparece');
    c.codigoDaColeta({ dia: '2026-12-28', codigo: 'A<1' }); assert.ok(/A&lt;1/.test(n.mlColeta.innerHTML)); assert.strictEqual(css.length, 1, 'o estilo entra uma vez'); c.codigoDaColeta(null); assert.ok(!n.mlColeta); const s = abre(true); s.c.codigoDaColeta({ dia: '2026-12-28', codigo: null }); assert.deepStrictEqual(Object.keys(s.n), []);
    assert.ok(/codigoDaColeta\(d\.coleta_ml\);/.test(fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/painel-galpao.html'), 'utf8'))); }
  console.log('✓ o código da coleta do ML de hoje, com ou sem e-mail, no canto do checkout; o de ontem não vira o de hoje');
})().catch((e) => { console.error(e); process.exit(1); });
