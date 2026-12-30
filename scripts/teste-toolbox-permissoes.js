'use strict';
/* 27/12/2026 — A PERMISSÃO DE SITE DA TOOLBOX (2.1.49). O dono, com a página da reputação do Magalu aberta: "e o dizer não tá sumindo". No Firefox cada site do manifest
   nasce sem permissão; a Central pede as que estão em ORIGENS, e o Magalu (que entrou na 2.1.47) não estava lá: a Toolbox ficava muda, sem dizer nada.
   Trava a CLASSE: todo site em que a Toolbox trabalha (content_scripts) está no que a Central pede E no host_permissions (senão o navegador recusa o pedido). */
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'toolbox-extensao'), ler = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const man = JSON.parse(ler('manifest.json'));

const concedidas = new Set(); let pedido = null;
const chrome = { storage: { local: { get: async () => ({}) }, sync: { get: (k, f) => f({}) } }, runtime: {}, permissions: { contains: async ({ origins }) => origins.every((o) => concedidas.has(o)), request: async (q) => { pedido = q; return true; } } };
const ctx = vm.createContext({ chrome, console, setTimeout, clearTimeout, URL, Intl, fetch: async () => { throw new Error('sem rede'); }, navigator: { userAgent: 'x' } }); ctx.self = ctx; ctx.globalThis = ctx;
vm.runInContext(ler('tb-empresas.js'), ctx); vm.runInContext(ler('tb-acoes.js'), ctx);
const T = ctx.tbAcoes;

/* o padrão `a` cobre o endereço do padrão `b`? (https://*.x/* cobre https://y.x/qualquer) */
const host = (p) => { const m = /^https:\/\/([^/]+)\//.exec(p); assert.ok(m, 'padrão estranho no manifest: ' + p); return m[1]; };
const cobre = (a, b) => { const x = host(a), y = host(b); return x === y || (x.startsWith('*.') && (y === x.slice(2) || y.endsWith(x.slice(1)))); };
const acha = (lista, p) => lista.some((o) => cobre(o, p));

(async () => {
  const sites = [...new Set(man.content_scripts.flatMap((c) => c.matches))];
  assert.ok(sites.length > 8 && sites.some((s) => /seller\.magalu\.com/.test(s)));
  for (const s of sites) { assert.ok(acha([...T.ORIGENS], s), 'a Toolbox trabalha em ' + s + ' e a Central não pede a permissão (ORIGENS, tb-acoes.js): no Firefox ela fica muda lá'); assert.ok(acha(man.host_permissions, s), s + ' não está no host_permissions do manifest'); }
  for (const o of T.ORIGENS) assert.ok(acha(man.host_permissions, o), 'a Central pede ' + o + ', que não está no host_permissions: o navegador recusa o pedido inteiro');
  assert.ok(!cobre('https://*.shopee.com.br/*', 'https://shopee.com.br.golpe.com/*') && !cobre('https://x.com/*', 'https://y.x.com/*'));

  /* o que falta, pelo nome que a pessoa conhece, uma vez cada */
  assert.deepStrictEqual([...await T.sitesSemPermissao()], ['Bling', 'Shopee', 'Madeira Madeira', 'Magalu', 'Mercado Livre', 'o servidor (Render)', 'Devoluções', 'ChatGPT', 'Gemini', 'o download do DIFAL do Mercado Livre (Amazon)']);
  for (const o of T.ORIGENS) if (!/magalu/.test(o)) concedidas.add(o);
  assert.deepStrictEqual([...await T.sitesSemPermissao()], ['Magalu']);
  concedidas.add('https://seller.magalu.com/*'); assert.deepStrictEqual([...await T.sitesSemPermissao()], []);
  /* navegador que não sabe dizer (sem a API): não acusa à toa */
  const guarda = chrome.permissions; chrome.permissions = undefined; assert.deepStrictEqual([...await T.sitesSemPermissao()], []); chrome.permissions = guarda;

  /* a tela: pede tudo no clique e diz o que ficou faltando */
  const c = ler('central.js');
  assert.ok(/chrome\.permissions\.request\(\{ origins: T\.ORIGENS \}\)/.test(c));
  assert.strictEqual(c.split('await _perm; await verPermissoes();').length, 4, 'os três botões (tudo, só este, salvar) reconferem depois do pedido');
  const el = {}, $ = (id) => (el[id] = el[id] || { textContent: '', innerHTML: '', style: {}, value: '', addEventListener() {}, appendChild() {} });
  const i = c.indexOf('let SEM_SITE = [];'), f = c.indexOf('\nfunction resumir()'); assert.ok(i > 0 && f > i);
  const cx = vm.createContext({ T: { sitesSemPermissao: async () => ['Magalu', '<b>'] }, esc: (t) => String(t).replace(/</g, '&lt;'), $ }); vm.runInContext(c.slice(i, f) + ';this.ver=verPermissoes;this.txt=resumoDosSites;', cx);
  assert.strictEqual(cx.txt(), ''); await cx.ver(); assert.ok(/ainda não deixou a Toolbox ler: <b>Magalu, &lt;b><\/b>/.test(cx.txt()) && /F5/.test(cx.txt()));
  assert.ok(/const dasChaves = resumoDosSites\(\) \+ resumoDasChaves\(\);/.test(c) && /if \(SEM_SITE\.length\) resumir\(\);/.test(c));
  /* 2.1.49: a ponte do Devoluções dá o sinal "montei" quando termina de montar, sem esperar o painel perguntar (senão abrir o painel virava "Extensão QUEBRADA"); script que estoura no
     meio não dá o sinal, e aí o aviso é de verdade */
  for (const estoura of [false, true]) {
    const sinais = [], w = { tbSinalDeVida: (m, fase) => sinais.push(m + ':' + (fase || 'montou')), postMessage() {}, n: 0, addEventListener() { w.n += 1; if (estoura && w.n === 3) throw new Error('x'); } };
    const c3 = vm.createContext({ window: w, chrome: { runtime: { id: 'x', sendMessage: async () => null, getManifest: () => man } }, console: { log() {} }, setTimeout, document: {} });
    try { vm.runInContext(ler('ct-devolucoes.js'), c3); } catch (e) { assert.ok(estoura, String(e)); }
    assert.deepStrictEqual(sinais, estoura ? ['devolucoes:carregou'] : ['devolucoes:carregou', 'devolucoes:montou']); assert.ok(estoura || w.n >= 5);
  }
  void pedido;
  console.log('✅ toolbox-permissoes: a Central pede todo site em que a Toolbox trabalha (' + sites.length + ') e diz qual o navegador ainda não deixou');
})().catch((e) => { console.log('FALHOU: ' + (e && e.message)); process.exit(1); });
