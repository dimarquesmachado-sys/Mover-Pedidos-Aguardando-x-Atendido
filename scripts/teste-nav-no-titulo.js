'use strict';
/* 26/12/2026 — NO CELULAR, O ☰ MAIS E O ⚠️ FICAM AO LADO DO TÍTULO. O dono, com o print dos Agentes: "Essa linha toda do MAIS e dos 2 alertas ali, dava pra vc
   descer e colocar menor ao lado do titulo Agentes Vendedores, assim economizava tb 1 linha de espaço". Executa o public/comum/nav.js numa página de mentira:
   na estreita vão pro título (o .top das telas do admin, ou o data-nav-mais do Dashboard, que monta o cabeçalho depois); na larga e na tela sem título, na barra;
   girar o celular leva e traz; a quebra de verdade nunca sai da barra; trocar pro estoquista tira tudo. */
const assert = require('assert'), fs = require('fs'), path = require('path'), NAV = fs.readFileSync(path.join(__dirname, '../public/comum/nav.js'), 'utf8');
const aguarda = () => new Promise((ok) => setTimeout(ok, 5));
async function abre({ estreita, titulo, marcado, tipo, mudos, guarda }) {
  const todos = [], tem = (x, c) => x.className.split(' ').includes(c);
  const el = (tag) => { const e = { tag, className: '', textContent: '', id: '', filhos: [], style: {}, attrs: {}, parentNode: null, setAttribute(k, v) { e.attrs[k] = v; }, getAttribute(k) { return e.attrs[k]; }, addEventListener() {},
    appendChild(x) { if (x.parentNode) x.parentNode.removeChild(x); x.parentNode = e; e.filhos.push(x); return x; }, removeChild(x) { e.filhos.splice(e.filhos.indexOf(x), 1); x.parentNode = null; },
    insertBefore(x, r) { if (x.parentNode) x.parentNode.removeChild(x); x.parentNode = e; const i = r ? e.filhos.indexOf(r) : -1; if (i < 0) e.filhos.push(x); else e.filhos.splice(i, 0, x); },
    get firstChild() { return e.filhos[0] || null; }, get nextSibling() { const p = e.parentNode; return p ? p.filhos[p.filhos.indexOf(e) + 1] || null : null; }, contains(x) { for (; x; x = x.parentNode) if (x === e) return true; return false; },
    querySelectorAll(s) { const l = []; (function v(n) { for (const f of n.filhos) { if (s === 'details[open]' ? f.tag === 'details' && f.open : s.split(',').some((c) => tem(f, c.slice(1)))) l.push(f); v(f); } })(e); return l; } }; todos.push(e); return e; };
  const body = el('body'), top = el('div'), tit = el('div'), mq = { matches: estreita, addEventListener(_, f) { mq.muda = f; } }, onde = { m: marcado ? tit : null, t: titulo ? tit : null }; top.className = 'top'; top.appendChild(tit); body.appendChild(top); let clique;
  const doc = { currentScript: { src: 'https://m.x/comum/nav.js', dataset: { soAdmin: '' } }, readyState: 'complete', createElement: el, body, contains: (x) => body.contains(x), getElementById: (i) => todos.find((x) => x.id === i && body.contains(x)) || null, querySelector: (s) => (s === '[data-nav-mais]' ? onde.m : s === '.top>.tit' ? onde.t : null), querySelectorAll: () => [], addEventListener(_, f) { clique = f; } };
  const win = { location: { pathname: '/amb-checkout-offline/agentes', origin: 'https://m.x' }, matchMedia: () => mq, localStorage: guarda };
  const busca = (u) => Promise.resolve({ json: async () => (/modulos/.test(u) ? { alerta: true, mudos: (mudos || [{ modulo: 'mm', empresa: 'good', tipo }]).map((m) => Object.assign({}, m)) } : {}) });
  new Function('window', 'document', 'fetch', 'URL', NAV)(win, doc, busca, URL); win.navPaineisMostrar(); await aguarda();
  const ver = () => { const T = doc.getElementById('nav-no-titulo'), B = doc.getElementById('nav-paineis'), n = (x) => (x ? x.filhos.filter((f) => f.tag === 'details' && /np-(cel|aviso)/.test(f.className)).map((f) => f.className) : null); return [n(T), n(B)]; };
  return { ver, mq, win, doc, onde, tit, top, body, clique: (x) => clique({ target: x }) };
}
(async () => {
  const OS2 = ['np-cel', 'np-aviso'], cel = await abre({ estreita: true, titulo: true, tipo: 'sem_leitura' });
  assert.deepStrictEqual(cel.ver(), [OS2, []], 'no celular, os dois ao lado do título'); assert.strictEqual(cel.top.filhos[1].id, 'nav-no-titulo', 'logo depois do título');
  cel.mq.matches = false; cel.mq.muda(); assert.deepStrictEqual(cel.ver(), [[], OS2], 'girou pra larga: voltam pra barra'); cel.mq.matches = true; cel.mq.muda(); assert.deepStrictEqual(cel.ver(), [OS2, []]);
  { const [mais, av] = cel.doc.getElementById('nav-no-titulo').filhos; mais.open = true; cel.clique(av); assert.strictEqual(mais.open, false, 'abrir um fecha o outro'); av.open = true; cel.clique(cel.body); assert.strictEqual(av.open, false, 'o toque fora fecha'); }
  cel.win.navPaineisEstoquista(); assert.ok(!cel.doc.getElementById('nav-no-titulo'), 'o estoquista não herda o menu do admin'); cel.win.navPaineisNoTitulo(); assert.ok(!cel.doc.getElementById('nav-no-titulo'), 'nem depois');
  cel.win.navPaineisMostrar(); await aguarda(); assert.deepStrictEqual(cel.ver(), [OS2, []], 'o admin de volta');
  assert.deepStrictEqual((await abre({ estreita: false, titulo: true, tipo: 'sem_leitura' })).ver(), [[], OS2], 'na larga, na barra');
  assert.deepStrictEqual((await abre({ estreita: true, titulo: false, tipo: 'sem_leitura' })).ver(), [null, OS2], 'a tela sem título: na barra, nada some');
  { const q = await abre({ estreita: true, titulo: true, tipo: 'quebra' }), B = q.doc.getElementById('nav-paineis'); assert.deepStrictEqual(q.ver(), [['np-cel'], []]); assert.ok(B.filhos.some((x) => /QUEBRADA/.test(x.textContent)), 'a quebra de verdade fica escrita na barra'); }
  /* 27/12 — o OK da quebra (o dono: "tem q ter um jeito de tirar isso da frente, um OK"): sai da barra, continua fora ao abrir outra tela, e volta se falhar de novo */
  { const G = {}, guarda = { getItem: (k) => (k in G ? G[k] : null), setItem: (k, v) => { G[k] = String(v); } }, Q = (modulo, desde) => ({ modulo, empresa: 'amb', dias: 0, tipo: 'quebra', desde }), S = { modulo: 'nf', empresa: 'good', dias: 9, tipo: 'silencio' };
    const barra = (q) => q.doc.getElementById('nav-paineis').filhos, faixa = (q) => barra(q).find((x) => /QUEBRADA/.test(x.textContent)), abrir = (mudos, g) => abre({ estreita: false, titulo: true, mudos, guarda: g === undefined ? guarda : g }), okDe = (q) => faixa(q).filhos.find((x) => x.tag === 'button');
    let q = await abrir([Q('esteira', 'T1'), S]); assert.strictEqual(faixa(q).textContent, '⚠️ Extensão QUEBRADA: esteira/amb'); assert.strictEqual(okDe(q).textContent, 'OK'); assert.deepStrictEqual(q.ver()[1], ['np-cel']);
    okDe(q).onclick(); assert.ok(!faixa(q)); assert.deepStrictEqual(q.ver()[1], ['np-cel', 'np-aviso'], 'o resto do que havia pra avisar aparece no ⚠️ pequeno');
    { const t = JSON.stringify(barra(q).find((x) => x.className === 'np-aviso').title); assert.ok(/sem uso: nf\/good/.test(t) && !/esteira/.test(t), t); }
    q = await abrir([Q('esteira', 'T1')]); assert.ok(!faixa(q) && q.ver()[1].length === 1, 'outra tela, a mesma quebra: fora'); q = await abrir([Q('esteira', 'T2')]); assert.ok(faixa(q), 'falhou de novo: volta');
    q = await abrir([Q('esteira', 'T1'), Q('nf', 'T9')]); assert.strictEqual(faixa(q).textContent, '⚠️ Extensão QUEBRADA: nf/amb', 'o OK de um não cala o outro'); okDe(q).onclick(); q = await abrir([Q('esteira', 'T1'), Q('nf', 'T9')]); assert.ok(!faixa(q), 'nem apaga o de antes');
    /* navegador que não guarda (ou guardou lixo): o OK vale pra esta página */
    for (const g of [null, { getItem: () => '{meio', setItem() { throw new Error('cheio'); } }]) { q = await abrir([Q('esteira', 'T1')], g); okDe(q).onclick(); assert.ok(!faixa(q)); q = await abrir([Q('esteira', 'T1')], g); assert.ok(faixa(q)); } q = await abrir([Q('esteira')]); okDe(q).onclick(); assert.ok(!faixa(q)); }
  /* o Dashboard: o cabeçalho nasce depois da barra */
  { const d = await abre({ estreita: true, titulo: false, tipo: 'sem_leitura' }); d.onde.m = d.tit; d.win.navPaineisNoTitulo(); assert.deepStrictEqual(d.ver(), [OS2, []]); d.win.navPaineisNoTitulo(); assert.strictEqual(d.tit.filhos.length, 1, 'chamar de novo não repete');
    const h = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/dashboard.html'), 'utf8'); assert.ok(/class="atCel" data-nav-mais/.test(h) && /@media\(max-width:760px\)\{ [^\n]*\.atCel\{display:flex/.test(h) && /montar\(\); if \(window\.navPaineisNoTitulo\) window\.navPaineisNoTitulo\(\);/.test(h)); }
  for (const f of ['agentes', 'estoque-foto', 'dre', 'dre-lancamentos', 'dre-notas', 'dre-venda', 'dre-configuracao', 'financas']) assert.ok(/<div class="top">\s*<div class="logo"><\/div>\s*<div class="tit"><h1>/.test(fs.readFileSync(path.join(__dirname, '../lib/checkout/painel', f + '.html'), 'utf8')), f + ': sem o lugar do ☰ Mais');
  console.log('ok — no celular, o ☰ Mais e o ⚠️ ao lado do título; na larga e na tela sem título, na barra');
})().catch((e) => { console.error(e); process.exit(1); });
