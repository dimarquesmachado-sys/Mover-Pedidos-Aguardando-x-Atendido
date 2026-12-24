'use strict';
/* scripts/teste-galpao-guardar-peso.js — 24/12/2026 — ⚖️📏 O 📥 GUARDAR DA NOTA TAMBÉM PEDE O PESO E A MEDIDA QUE FALTAM NO BLING
   O dono: "obrigatório, se tiver sem peso e sem medidas, pede pro estoquista fazer isso". A página de produção do 🚚 A guardar com a peça de
   produção (painel/peso-medida-galpao): o quadro abre junto da quantidade; sem ele preenchido, nada é guardado; não pede na área de defeito,
   na tentativa sem resposta (ela já foi), nem quando não dá pra saber. */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
const HTML = require('../lib/checkout/painel/guardar').renderizar(marca, {});
const blocos = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const PECA = blocos.find((b) => b.includes('raiz.PesoMedida = api0')), PAG = blocos[blocos.length - 1];
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 12; i++) await new Promise((ok) => setImmediate(ok)); };

async function montar(est) {
  const els = {}, pedidos = [], ouv = {}, guardado = est.guardado || {};
  /* o quadro do peso: os campos nascem do HTML que a peça escreve */
  const lugar = { campos: {}, _h: '', get innerHTML() { return this._h; }, set innerHTML(h) { this._h = h; this.campos = {}; for (const m of h.matchAll(/class="pmp-(\w+)"/g)) this.campos['.pmp-' + m[1]] = { value: '', focus() { est.foco = m[1]; } }; if (h.includes('pm-diz')) { this.campos['.pm-diz'] = { textContent: '' }; this.campos['[data-acao="pm-confirmo"]'] = { hidden: true }; this.campos['.pm-box'] = {}; } }, querySelector(s) { return this.campos[s] || null; } };
  const el = (id) => els[id] || (els[id] = Object.assign({ id, textContent: '', className: '', value: '', placeholder: '', hidden: false, ouv: {}, addEventListener(tp, f) { this.ouv[tp] = f; }, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} },
    id === 'guPeso' ? {} : { innerHTML: '' }));
  Object.defineProperty(el('guPeso'), 'innerHTML', { get() { return '<div id="pmLugar">' + lugar.innerHTML + '</div>'; }, set(h) { const m = /^<div id="pmLugar">([\s\S]*)<\/div>$/.exec(h); lugar.innerHTML = m ? m[1] : ''; } });
  const fetch = async (u, op) => {
    const c = String(u).slice(marca.PREFIXO.length), rota = c.split('?')[0], corpo = op && op.body ? JSON.parse(op.body) : undefined;
    if (rota !== '/guardar-recibo' && rota !== '/guardar-notas' && rota !== '/localizacao-guardar-onde') pedidos.push([rota, corpo || c.split('?')[1]]);
    const r = rota === '/guardar-notas' ? { ok: true, atualizando: false, leitura: null, notas: [{ id: '1', numero: '10', data_emissao: '2026-12-20', tipo: 'importacao', cfops: ['3101'], completa: false, fora: null, itens: [{ codigo: 'SEM', descricao: 'Lixadeira', quantidade: 5, guardado: 0, guardas: [], onde: [], devolucao: true }] }] }
      : rota === '/buscar-produto' ? est.busca() : rota === '/localizacao-ver' ? { ok: true, endereco: { codigo: 'A-01-01-01' }, itens: [], defeito: est.defeito === true }
      : rota === '/produto-peso-medida' ? est.peso(corpo) : rota === '/guardar-posicao' ? (est.semRede ? null : { ok: true, falta: 0 }) : { ok: true };
    if (!r) throw new Error('Failed to fetch');
    return { ok: !r._st, status: r._st || 200, json: async () => r };
  };
  const caixa = { document: { getElementById: (id) => (id === 'pmLugar' ? lugar : id === 'pesoMedidaCss' ? {} : el(id)), head: {}, addEventListener: (tp, f) => { ouv[tp] = f; }, activeElement: null, hidden: false }, fetch, location: { reload() {} },
    localStorage: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem(k, v) { guardado[k] = String(v); }, removeItem(k) { delete guardado[k]; } }, setTimeout: () => 0, console, URLSearchParams };
  vm.createContext(caixa); vm.runInContext(PECA, caixa); vm.runInContext(PAG, caixa); vm.runInContext('abrindoPlanos = true', caixa); await folga();
  const t = { el, pedidos, lugar, guardado, msg: () => el('msgGuardar').textContent, posts: () => pedidos.filter((p) => typeof p[1] === 'object'),
    clicar: async (d) => { ouv.click({ target: { closest: (s) => (s === 'button[data-acao]' ? { dataset: d, disabled: false } : null) } }); await folga(); },
    enter: async (id, v) => { el(id).value = v; el(id).ouv.keydown({ key: 'Enter', preventDefault() {} }); await folga(); },
    poe: (v) => { for (const k of Object.keys(v)) lugar.campos['.pmp-' + k].value = v[k]; } };
  t.abrir = async () => { await t.clicar({ acao: 'guardar', id: '1', i: '0' }); };
  return t;
}
const produto = (o) => () => ({ ok: true, produto: Object.assign({ sku: 'SEM', id: 21, pm_falta: ['kg', 'medida'] }, o) });

(async () => {
  assert.ok(PECA && PAG.includes('PesoMedida.garantir(g0.pm'));
  let est = { busca: produto(), peso: (c) => (c.kg === '61' && !c.confirmo ? { _st: 409, ok: false, erro: 'confira antes', confirmar: ['x'] } : { ok: true }) }, t = await montar(est);
  await t.abrir();
  assert.deepStrictEqual([t.pedidos[0], t.el('guPeso').hidden, /ATENÇÃO: produto sem peso e sem medida/.test(t.lugar.innerHTML)], [['/buscar-produto', 'vizinha=1&sku=1&q=SEM'], true, true], 'abriu: já perguntou ao Bling; o quadro espera a quantidade');
  await t.enter('fGuPos', 'A-01-01-01');
  assert.strictEqual(t.el('guPeso').hidden, false, 'com a quantidade, o quadro aparece');
  await t.enter('fGuQtd', '5');
  assert.deepStrictEqual([t.posts(), /informe o peso e a medida/.test(t.msg()), est.foco, Object.keys(t.guardado).length], [[], true, 'kg', 0], 'sem o peso: nada foi guardado, nem ficou tentativa pendente');
  t.poe({ kg: '61', l: '30', a: '20', p: '10' }); await t.clicar({ acao: 'gu-ok' });
  assert.deepStrictEqual([t.posts().map((p) => p[0]), t.lugar.campos['[data-acao="pm-confirmo"]'].hidden], [['/produto-peso-medida'], false], 'o estranho: pede pra confirmar, não guarda');
  await t.clicar({ acao: 'pm-confirmo' }); assert.strictEqual(t.posts()[1][1].confirmo, true); assert.strictEqual(t.posts().length, 2, 'confirmar grava o peso; o ✓ Guardei é da pessoa');
  await t.clicar({ acao: 'gu-ok' });
  assert.deepStrictEqual([t.posts().length, t.posts()[2][0], t.posts()[2][1].qtd, t.el('guardar').hidden, t.lugar.innerHTML], [3, '/guardar-posicao', 5, true, ''], 'guardou, e o quadro fechou limpo');
  /* preenchido de primeira: o ✓ Guardei grava o peso e guarda, na ordem */
  t = await montar({ busca: produto({ pm_falta: ['kg'] }), peso: () => ({ ok: true }) }); await t.abrir(); await t.enter('fGuPos', 'A-01-01-01'); t.poe({ kg: '2,5' }); await t.enter('fGuQtd', '5');
  assert.deepStrictEqual(t.posts().map((p) => [p[0], p[1].kg || p[1].qtd]), [['/produto-peso-medida', '2.5'], ['/guardar-posicao', 5]]);
  /* o peso não gravou: não guarda */
  t = await montar({ busca: produto({ pm_falta: ['kg'] }), peso: () => ({ _st: 500, ok: false, erro: 'disco' }) }); await t.abrir(); await t.enter('fGuPos', 'A-01-01-01'); t.poe({ kg: '2,5' }); await t.enter('fGuQtd', '5');
  assert.deepStrictEqual(t.posts().map((p) => p[0]), ['/produto-peso-medida']);
  /* tem tudo, não dá pra saber, ou o Bling não respondeu: guarda direto */
  for (const busca of [produto({ pm_falta: [] }), produto({ pm_falta: null }), () => null]) { t = await montar({ busca }); await t.abrir(); await t.enter('fGuPos', 'A-01-01-01'); await t.enter('fGuQtd', '5'); assert.deepStrictEqual(t.posts().map((p) => p[0]), ['/guardar-posicao']); }
  /* a devolução que voltou com defeito: não pede */
  t = await montar({ busca: produto(), defeito: true }); await t.abrir(); await t.enter('fGuPos', 'Z-01-01-01'); await t.clicar({ acao: 'gu-defeito-sim' });
  assert.strictEqual(t.el('guPeso').hidden, true); await t.enter('fGuQtd', '5'); assert.deepStrictEqual(t.posts().map((p) => [p[0], p[1].defeito]), [['/guardar-posicao', true]]);
  /* a tentativa sem resposta: ela pode já ter guardado — só se confirma, sem pedir nada */
  est = { busca: produto({ pm_falta: [] }), semRede: true }; t = await montar(est); await t.abrir(); await t.enter('fGuPos', 'A-01-01-01'); await t.enter('fGuQtd', '5');
  t = await montar({ busca: produto(), guardado: t.guardado }); await t.abrir();
  assert.strictEqual(t.el('guPeso').hidden, true, 'o quadro abre na tentativa pendente, sem o peso'); await t.clicar({ acao: 'gu-ok' }); assert.deepStrictEqual(t.posts().map((p) => p[0]), ['/guardar-posicao']);
  /* cancelou e abriu de novo: nada do quadro de antes */
  t = await montar({ busca: produto() }); await t.abrir(); await t.clicar({ acao: 'gu-fechar' }); assert.deepStrictEqual([t.lugar.innerHTML, t.el('guPeso').hidden], ['', true]);
  _fim = true;
  console.log('ok — o 📥 Guardar pede o peso e a medida que faltam no Bling: junto da quantidade, antes de guardar; não na área de defeito nem na tentativa pendente');
})().catch((e) => { console.error(e); process.exit(1); });
