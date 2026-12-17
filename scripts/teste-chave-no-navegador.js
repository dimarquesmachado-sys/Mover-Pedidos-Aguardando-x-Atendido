'use strict';
/* 17/12/2026 — A CHAVE FICA NO NAVEGADOR (lib/http/chave-no-navegador.js). As telas de admin escreviam a ADMIN_KEY nos links
   ("<a href=\"/magalu/nf-full/rodar?k=CHAVE\">") — a página inteira levava a chave. O dono: "Tem q ajustar essas
   configuracoes pra NUNCA LIBERAR A SENHA ADMIN KEY em nenhum acesso, teste, sonda, etc".
   Prova, RODANDO os scripts que a peça manda pro navegador (num navegador de mentira): só o link MARCADO ganha a chave da
   barra de endereço (com `?` ou `&`, codificada, sem repetir); sem `?k=` nada muda; o "ir pra" e a página que segue levam a
   chave sem o servidor escrevê-la; e destino que não é caminho deste servidor é recusado. */
const assert = require('assert');
const vm = require('vm');
const { scriptDosLinks, scriptDeIrPara, paginaQueSegue } = require('../lib/http/chave-no-navegador');

const corpoDe = (tag) => { const m = /^<script>([\s\S]*)<\/script>$/.exec(tag); assert.ok(m, 'tem que ser UM <script> inteiro: ' + tag.slice(0, 60)); return m[1]; };
function navegador(busca, links) {
  const els = links.map((l) => ({ marcado: l.marcado, href: l.href, getAttribute(n) { return n === 'href' ? this.href : null; }, setAttribute(n, v) { if (n === 'href') this.href = v; } }));
  const idas = []; const prazos = [];
  const ctx = { URLSearchParams, encodeURIComponent, JSON,
    location: { search: busca, hash: '#aba', replace(u) { idas.push(u); } },
    document: { querySelectorAll(sel) { assert.strictEqual(sel, 'a[data-chave]', 'só os links MARCADOS'); return els.filter((e) => e.marcado); } },
    setTimeout(fn, ms) { prazos.push(ms); fn(); } };
  return { ctx: vm.createContext(ctx), els, idas, prazos };
}

/* os links */
{ const n = navegador('?empresa=amb&k=Ab%2Bc%2F1', [{ marcado: true, href: '/magalu/nf-full/rodar' }, { marcado: true, href: '/magalu/nf-full/cookie?empresa=amb' }, { marcado: false, href: 'https://auth.tiktok-shops.com/oauth/authorize?app_key=1' }, { marcado: true, href: '/x?k=ja-tem' }]);
  vm.runInContext(corpoDe(scriptDosLinks()), n.ctx);
  assert.strictEqual(n.els[0].href, '/magalu/nf-full/rodar?k=Ab%2Bc%2F1', 'link sem consulta: a chave abre com ?');
  assert.strictEqual(n.els[1].href, '/magalu/nf-full/cookie?empresa=amb&k=Ab%2Bc%2F1', 'link com consulta: a chave entra com &');
  assert.strictEqual(n.els[2].href, 'https://auth.tiktok-shops.com/oauth/authorize?app_key=1', 'link NÃO marcado (pra fora) nunca recebe a chave');
  assert.strictEqual(n.els[3].href, '/x?k=ja-tem', 'link que já tem k= não ganha outro'); }
{ const n = navegador('?empresa=amb', [{ marcado: true, href: '/magalu/nf-full/rodar' }]);
  vm.runInContext(corpoDe(scriptDosLinks()), n.ctx);
  assert.strictEqual(n.els[0].href, '/magalu/nf-full/rodar', 'sem ?k= na barra de endereço (entrou pela sessão): nada muda'); }
assert.ok(!/S3NT|ADMIN_KEY|process\.env/.test(scriptDosLinks()), 'o script não leva nada do servidor');

/* o "ir pra" (no lugar do meta refresh com a chave escrita) */
{ const n = navegador('?k=chave%201', []);
  vm.runInContext(corpoDe(scriptDeIrPara('/magalu/nf-full', 15000)), n.ctx);
  assert.deepStrictEqual([n.idas, n.prazos], [['/magalu/nf-full?k=chave%201'], [15000]], 'vai pro painel em 15 s, com a chave da barra de endereço'); }
{ const n = navegador('', []);
  vm.runInContext(corpoDe(scriptDeIrPara('/magalu/nf-full?empresa=amb', 0)), n.ctx);
  assert.deepStrictEqual(n.idas, ['/magalu/nf-full?empresa=amb'], 'sem chave: vai sem chave'); }

/* a página que segue (no lugar do 302 com a chave no Location) */
{ const html = paginaQueSegue('/good-checkout-offline/dashboard');
  const m = /<script>([\s\S]*?)<\/script>/.exec(html);
  const n = navegador('?k=chave&de=2026-12-01', []);
  vm.runInContext(m[1], n.ctx);
  assert.deepStrictEqual(n.idas, ['/good-checkout-offline/dashboard?k=chave&de=2026-12-01#aba'], 'segue com tudo que veio depois do ? (e do #)');
  assert.ok(/<noscript><a href="\/good-checkout-offline\/dashboard">/.test(html) && !/k=/.test(html), 'a página não tem chave nenhuma escrita'); }

/* destino só se for caminho deste servidor, escrito por quem programa */
for (const ruim of ['https://fora.exemplo/x', '//fora.exemplo/x', '/x"+alert(1)+"', "/x'</script>", 'javascript:alert(1)', '/x y']) {
  assert.throws(() => paginaQueSegue(ruim), /caminho deste servidor/, 'paginaQueSegue aceitou ' + ruim);
  assert.throws(() => scriptDeIrPara(ruim, 0), /caminho deste servidor/, 'scriptDeIrPara aceitou ' + ruim);
}
console.log('ok — a chave fica no navegador: só link marcado recebe a chave da barra de endereço; o "ir pra" e a página que segue levam a chave sem o servidor escrevê-la; destino de fora é recusado');
