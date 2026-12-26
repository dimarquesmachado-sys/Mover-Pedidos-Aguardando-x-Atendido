'use strict';
/* 🔎 OS FILTROS DA LISTA DE UMA PROMOÇÃO (26/12/2026), com a tela de produção: buscar, ordenar, sobra mínima, estoque, e o que foi marcado e saiu do filtro. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1];
const conta = (sobra, sobra_pct, situacao) => ({ ok: true, sobra, sobra_pct, situacao: situacao || 'ok', flex: null });
const it = (n, titulo, sku, c, estoque, o) => Object.assign({ anuncio: 'MLB1000' + n, titulo, skus: [sku], tipo: 'Clássico', foto: null, estoque, situacao: 'pode', preco_hoje: 100, preco: 90, livre: true, min: 20, max: 95, ml_paga_pct: null, conta: c }, o);
const ITENS = [it(1, 'Luminária de Chão', 'FL-1', conta(57, 39.4), 99), it(2, 'Carrinho Oficina', 'CM2', conta(79, 26.3), 3), it(3, 'Ábaco Infantil', 'AB', conta(2, 12, 'abaixo'), 0), it(4, 'Carrinho Gaveta', 'CM6', { ok: false, falta: ['o frete'] }, null), it(5, 'Banqueta', 'CM9', conta(9, 30), 50, { situacao: 'dentro', livre: false })];
(async () => {
  const abre = async (itens, todos) => {
    const el = {}, ouve = {}, relogio = [], calc = { ok: true, conta: null }, cai = { ok: false, erro: 'x' }, doc = { getElementById: (i) => el[i] || (el[i] = { value: '', innerHTML: '', addEventListener() {} }), querySelector: (s) => { const m = /data-linha="(.+)"/.exec(s); return m ? (el['linha ' + m[1]] = el['linha ' + m[1]] || {}) : null; }, querySelectorAll: () => [], addEventListener: (t, fn) => { (ouve[t] = ouve[t] || []).push(fn); } };
    const D = { ok: true, promocao: { id: 'P-MLB1', nome: 'Férias', ate: null }, dia: '2026-12-26', piso_pct: 20, envia: true, envios: [], itens };
    const api = new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js + '\nreturn { promo: () => promo, lista: () => visiveis().map((x) => +x.anuncio.slice(-1)), ver: (x) => { r = x; } };')(doc, { search: '', pathname: '/' }, {}, async (u) => ({ status: 200, json: async () => JSON.parse(JSON.stringify(/agentes-promo\?/.test(u) ? D : /promo-conta/.test(u) ? calc : cai)) }), (fn) => { relogio.push(fn); return 1; }, () => {});
    const folga = async () => { for (let i = 0; i < 8; i++) await new Promise((y) => setImmediate(y)); }; await folga(); api.ver({ promocoes: { dia: null } });
    const manda = async (t, alvo) => { for (const fn of ouve[t]) fn({ target: Object.assign({ dataset: {} }, alvo) }); await folga(); }, clica = (o) => manda('click', { closest: () => Object.assign({ dataset: {} }, o) });
    await clica({ dataset: { aba: 'promocoes' } }); await clica({ dataset: { promo: 'P-MLB1' } }); if (!todos) await clica({ dataset: { ver: 'fora' } });
    return { el, api, clica, doc, relogio, calc, preco: (n, value) => manda('change', { dataset: { preco: 'MLB1000' + n }, value }), sai: (n) => manda('focusout', { dataset: { preco: 'MLB1000' + n } }), escreve: (id, value) => manda('input', { id, value }), escolhe: (value) => manda('change', { id: 'fOrdem', value }), marca: (n) => manda('change', { dataset: { marca: 'MLB1000' + n }, checked: true }) };
  };
  const t = await abre(ITENS), L = t.api.lista; assert.deepStrictEqual(L(), [1, 2, 3, 4], 'começa pela maior sobra; sem conta no fim; quem está dentro fica na outra aba');
  assert.ok(/estoque 99</.test(t.el.vista.innerHTML) && /estoque 0</.test(t.el.vista.innerHTML) && /limite do ML: <span class="junto">mínimo/.test(t.el.vista.innerHTML) && !/recusa este preço/.test(t.el.vista.innerHTML) && !/estoque null|undefined|NaN|próxima leitura/.test(t.el.vista.innerHTML));
  const por = {}; for (const o of ['pct-', 'pct+', 'rs-', 'rs+', 'nome+', 'nome-', 'est-', 'est+']) { await t.escolhe(o); por[o] = L().join(''); }
  assert.deepStrictEqual(por, { 'pct-': '1234', 'pct+': '3214', 'rs-': '2134', 'rs+': '3124', 'nome+': '3421', 'nome-': '1243', 'est-': '1234', 'est+': '3214' }, 'nas duas direções, o sem dado fica no fim; o acento não atrapalha o A a Z');
  await t.escolhe('pct-');
  /* a busca: SKU, título, parte, sem acento, em qualquer ordem, e o número do anúncio */
  for (const [q, l] of [['cm', [2, 4]], ['LUMINARIA', [1]], ['gaveta carr', [4]], ['mlb10003', [3]], ['  ', [1, 2, 3, 4]], ['zzz', []]]) { await t.escreve('fBusca', q); assert.deepStrictEqual(L(), l, q); }
  assert.ok(/Mostrando 0 de 4 anúncios/.test(t.el.listaPromo.innerHTML)); t.el.vista.innerHTML = 'INTACTA'; await t.escreve('fBusca', 'cm'); assert.ok(t.el.vista.innerHTML === 'INTACTA' && /Mostrando 2 de 4/.test(t.el.listaPromo.innerHTML), 'filtrar não redesenha o campo em que se digita');
  await t.escreve('fBusca', '');
  for (const [q, l] of [['20', [1, 2]], ['26,3', [1, 2]], ['39.5%', []], ['abc', [1, 2, 3, 4]], ['0', [1, 2, 3]]]) { await t.escreve('fMin', q); assert.deepStrictEqual(L(), l, 'sobra ' + q); } await t.escreve('fMin', '');
  for (const [q, l] of [['4', [1]], ['0', [1, 2, 3]], ['', [1, 2, 3, 4]]]) { await t.escreve('fEst', q); assert.deepStrictEqual(L(), l, 'estoque ' + q); }
  /* o preço fora do limite do ML é dito na hora; os limites em si valem */
  { const v = await abre([it(1, 'A', 'A', conta(9, 30), 5), it(2, 'B', 'B', conta(9, 30), 5, { min: null }), it(3, 'C', 'C', conta(9, 30), 5, { min: null, max: null })]), ve = async (n, p) => { v.calc.conta = conta(9, 30); await v.preco(n, p); const m = /<small[^>]*>(limite do ML|o ML recusa este preço): (.*?)<\/small>/.exec(v.el.listaPromo.innerHTML.split('data-linha="MLB1000' + n)[1].split('data-linha')[0]); return m && m[1][0] + ' ' + m[2].replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' '); }, dois = 'mínimo R$ 20,00, máximo R$ 95,00';
    assert.deepStrictEqual([await ve(1, '20'), await ve(1, '95'), await ve(1, '19,99'), await ve(1, '95,01'), await ve(2, '1'), await ve(2, '96'), await ve(3, '500')], ['l ' + dois, 'l ' + dois, 'o ' + dois, 'o ' + dois, 'l máximo R$ 95,00', 'o máximo R$ 95,00', null]); }
  /* o preço digitado muda a sobra: vale a conta nova */
  t.api.promo().precos.set('MLB10003', { preco: 95, texto: '95', conta: conta(30, 45) }); assert.deepStrictEqual(L(), [3, 1, 2, 4]); t.api.promo().precos.clear();
  /* mudou o preço na tela: a lista se refaz quando a conta chega (Codex #1976) */
  { const w = await abre(ITENS), tem = (n) => w.el.listaPromo.innerHTML.indexOf('data-linha="MLB1000' + n); await w.escreve('fMin', '20'); w.calc.conta = conta(5, 8, 'abaixo'); await w.preco(1, '40'); assert.ok(tem(1) < 0 && tem(2) >= 0, 'caiu abaixo da mínima do filtro: sai da lista'); await w.escreve('fMin', '');
    w.calc.conta = conta(60, 60); await w.preco(3, '94'); assert.ok(tem(3) >= 0 && tem(3) < tem(2), 'subiu: vai pro começo');
    /* com o cursor no preço de outro, a lista não se refaz debaixo dele; ao sair, sim */
    w.doc.activeElement = { dataset: { preco: 'MLB10002' } }; w.el.listaPromo.innerHTML = 'INTACTA'; w.calc.conta = conta(1, 1); await w.preco(3, '30'); assert.ok(w.el.listaPromo.innerHTML === 'INTACTA' && /1%/.test(w.el['linha MLB10003'].innerHTML)); w.doc.activeElement = null; w.relogio.length = 0; await w.sai(2); assert.strictEqual(w.relogio.length, 1); w.relogio[0](); assert.ok(tem(3) > tem(2));
    /* sem conta, a linha fica pra ser corrigida; e os botões iguais não são trocados no meio do clique */
    await w.escreve('fMin', '20'); w.el.listaPromo.innerHTML = 'INTACTA'; w.calc.conta = { ok: false, falta: ['a tarifa'] }; await w.preco(2, '50'); assert.strictEqual(w.el.listaPromo.innerHTML, 'INTACTA'); w.el.barraPromo.innerHTML = 'MESMOS'; await w.preco(2, '51'); assert.strictEqual(w.el.barraPromo.innerHTML, 'MESMOS'); }
  /* marcar os bons: só o que está à vista, somando ao que já estava; o marcado que saiu do filtro é dito */
  await t.escreve('fBusca', 'carrinho'); await t.clica({ id: 'marcarBons' }); assert.deepStrictEqual([...t.api.promo().marcados], ['MLB10002']); await t.escreve('fBusca', 'chao'); assert.ok(/1 marcado está fora do filtro/.test(t.el.barraPromo.innerHTML) && /Ativar 1 marcado</.test(t.el.barraPromo.innerHTML));
  await t.clica({ id: 'marcarBons' }); assert.strictEqual(t.api.promo().marcados.size, 2); await t.clica({ id: 'limparFiltro' }); assert.ok(L().length === 4 && !/fora do filtro/.test(t.el.vista.innerHTML) && t.api.promo().marcados.size === 2);
  /* o que se digita não vira código na tela; outra promoção começa sem filtro */
  await t.escreve('fBusca', '"><b>x'); await t.clica({ id: 'desmarcar' }); assert.ok(t.el.vista.innerHTML.includes('&quot;&gt;&lt;b&gt;x') && !t.el.vista.innerHTML.includes('"><b>x')); await t.clica({ id: 'fecharPromo' }); await t.clica({ dataset: { promo: 'P-MLB1' } }); assert.strictEqual(L().length, 5, 'começa em Todos');
  assert.ok(/O estoque aparece depois da próxima leitura/.test((await abre(ITENS.map((x) => Object.assign({}, x, { estoque: null })))).el.vista.innerHTML));
  /* 26/12: um card por SKU, com um estoque e quantos estão ativos; no lugar do melhor anúncio dele. O SKU de um anúncio só não ganha card à toa */
  { const G = [it(1, 'Luminária A', 'FL-1', conta(9, 10), 255), it(2, 'Carrinho', 'CM2', conta(9, 20), 3), it(3, 'Luminária B', 'fl-1 ', conta(9, 30), 255, { situacao: 'vai', livre: false }), it(4, 'Kit', 'K', conta(9, 5), 177), it(5, 'Kit 2', 'K', conta(9, 4), 1999), it(6, 'Sem SKU', 'x', conta(1, 1), null, { skus: [] }), it(7, 'Sem SKU 2', 'x', conta(1, 0.5), null, { skus: [] })];
    const g = await abre(G, true), h = () => g.el.vista.innerHTML.replace(/\u00a0/g, ' '), cab = () => [...h().matchAll(/data-grupo="(\w+)">(.*?)<\/div>/g)].map((m) => m[1].slice(-1) + ' ' + m[2].replace(/<[^>]+>/g, '|').replace(/\|+/g, '|'));
    assert.deepStrictEqual([[...h().matchAll(/data-linha="MLB1000(\d)"/g)].map((m) => m[1]).join(''), cab()], ['3124567', ['3 |fl-1 |estoque 255|1 de 2 ativos|', '4 |K|estoque 177 a 1.999, conforme o anúncio|0 de 2 ativos|']]); assert.strictEqual((h().match(/estoque 255/g) || []).length, 1); assert.ok(/CM2 · Clássico.*?estoque 3</.test(h()));
    /* as abas; e o que acabou de mudar não some até trocar de aba */
    await g.clica({ dataset: { ver: 'ativos' } }); assert.deepStrictEqual(g.api.lista(), [3]); await g.clica({ dataset: { ver: 'fora' } }); assert.strictEqual(g.api.lista().length, 6); g.api.promo().fase.set('MLB10003', { f: 'ok', texto: '' }); assert.strictEqual(g.api.lista().length, 7); await g.clica({ dataset: { ver: 'fora' } }); assert.strictEqual(g.api.lista().length, 6); }
  console.log('ok — os filtros da promoção: busca, ordem, sobra mínima e estoque; o sem dado nunca passa por zero, e o marcado que saiu da vista é dito'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
