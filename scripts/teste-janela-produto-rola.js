'use strict';
/* 28/12/2026 — A JANELA QUE PASSAVA DA TELA. O dono, no 🔎 Produto do checkout: "qdo pesquisa o produto, dependendo do termo que vem mta coisa,
   ultrapassa a tela e não tem barrinha de subir descer... tem q arrumar". A janela não tinha altura máxima: 30 produtos davam 3 mil pixels, o
   campo da busca sumia por cima e o Fechar por baixo.
   Aqui: o estilo que VALE (a última regra de cada seletor, fora e dentro do @media), a janela como a peça a monta, nas três empresas, e a lista
   rodando. A medida na tela (Chromium, 320 a 1920 px, roda do mouse até o fim) foi feita no PR.
   Roda com: node scripts/teste-janela-produto-rola.js */
const assert = require('assert'), path = require('path'), vm = require('vm');
const P = require('../lib/checkout/painel/painel-galpao');
/* as declarações que valem pro seletor exato, na cascata (a última ganha); `media` = dentro do @media pedido */
function vale(css, sel, media) {
  const fora = []; let i = 0, dentro = '';
  while (i < css.length) { const k = css.indexOf('@media', i); if (k < 0) { fora.push(css.slice(i)); break; } fora.push(css.slice(i, k)); let n = 0, j = css.indexOf('{', k); const cab = css.slice(k, j); for (; j < css.length; j++) { if (css[j] === '{') n++; if (css[j] === '}' && --n === 0) break; } if (media && cab.includes(media)) dentro += css.slice(css.indexOf('{', k) + 1, j); i = j + 1; }
  const out = {};
  for (const m of (media ? dentro : fora.join('\n')).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (m[1].split(',').map((x) => x.trim()).includes(sel)) for (const d of m[2].split(';')) { const c = d.indexOf(':'); if (c > 0) out[d.slice(0, c).trim()] = d.slice(c + 1).trim(); }
  return out;
}
(async () => {
  for (const pasta of ['girassol-backup-offline', 'good-checkout-offline', 'amb-checkout-offline']) {
    const html = P.renderizar(require(path.join(__dirname, '..', pasta, 'painel-marca'))), css = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>'));
    const caixa = vale(css, '.mbox'), lista = vale(css, '.mbusca>#buscaRes'), busca = vale(css, '.mbusca');
    assert.deepStrictEqual([caixa['max-height'], caixa['overflow-y']], ['calc(100dvh - 24px)', 'auto'], pasta + ': nenhuma janela passa da tela, e a que não cabe rola');
    assert.ok(/max-height:calc\(100vh - 24px\);max-height:calc\(100dvh/.test(css), 'com a medida antiga antes, pro navegador que não conhece dvh');
    assert.deepStrictEqual([busca.display, busca['flex-direction'], busca.overflow, vale(css, '.mbusca>*').flex], ['flex', 'column', 'hidden', '0 0 auto'], pasta + ': o campo e os botões não encolhem nem rolam');
    assert.deepStrictEqual([lista.flex, lista['min-height'], lista['overflow-y']], ['0 1 auto', '0', 'auto'], pasta + ': quem rola é a lista (e ela pode encolher)');
    assert.ok(lista['scrollbar-color'], 'a barrinha tem cor que se vê no fundo escuro');
    assert.deepStrictEqual([vale(css, '.mbusca', 'max-height:520px')['overflow-y'], vale(css, '.mbusca>#buscaRes', 'max-height:520px').overflow, vale(css, '.mbusca>.mcampo', 'max-height:520px').position], ['auto', 'visible', 'sticky'], pasta + ': celular deitado: rola a janela inteira');

    /* a janela de verdade: a peça do painel, com a tela falsa */
    const js = html.slice(html.indexOf("let buscaProd = null;\nfunction abrirBusca(){"), html.indexOf('function abrirPorSkuNoPainel('));
    assert.ok(js.length > 500, 'achei o trecho da busca');
    const nos = {}, no = (id) => nos[id] || (nos[id] = { id, innerHTML: '', scrollTop: 0, classList: { add() {} }, querySelectorAll: () => [], focus() {} });
    let resposta;
    const ctx = vm.createContext({ $: no, souAdmin: () => false, esc: (x) => String(x), setTimeout: () => 0, clearTimeout() {}, encodeURIComponent, api: async () => resposta, pollIndexar() {}, verRelacaoLoc() {}, WMS_LIGADO: true });
    vm.runInContext(js, ctx); vm.runInContext('abrirBusca()', ctx);
    const m = nos.modal.innerHTML; assert.ok(/^<div class="mbox mbusca"/.test(m), 'a janela da busca usa o estilo dela: ' + m.slice(0, 80));
    const ordem = ['class="mcampo"', 'id="buscaInp"', 'id="buscaRes"', 'class="mbtns"', 'Fechar'].map((x) => m.indexOf(x)); assert.ok(ordem.every((x, i) => x > (i ? ordem[i - 1] : -1)), 'o campo em cima, a lista no meio, os botões embaixo: ' + ordem);
    const itens = Array.from({ length: 30 }, (_, i) => ({ nome: 'Lixa ' + i, sku: 'L-' + i, ean: '' }));
    nos.buscaRes = undefined; no('buscaRes').scrollTop = 900;
    resposta = { ok: true, itens, total: 214, indice_completo: true }; await vm.runInContext("rodarBuscaNome('lixa')", ctx);
    assert.deepStrictEqual([(nos.buscaRes.innerHTML.match(/class="bcard"/g) || []).length, /mostrando 30 de 214 — escreva mais do nome<\/div>$/.test(nos.buscaRes.innerHTML), nos.buscaRes.scrollTop], [30, true, 0], pasta + ': diz que tem mais, e a busca nova começa do alto');
    resposta = { ok: true, itens, total: 30, indice_completo: true }; await vm.runInContext("rodarBuscaNome('lixa')", ctx); assert.ok(!/mostrando/.test(nos.buscaRes.innerHTML), 'coube tudo: não diz nada');
    resposta = { ok: true, itens, indice_completo: true }; await vm.runInContext("rodarBuscaNome('lixa')", ctx); assert.ok(!/mostrando|undefined|NaN/.test(nos.buscaRes.innerHTML), 'servidor sem o total: não inventa');
  }
  console.log('ok — a janela do 🔎 Produto cabe na tela e a lista rola, nas três; nenhuma janela do painel passa da altura da tela');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
