'use strict';
/* 26/12/2026 — O VOLTAR DO CELULAR NOS AGENTES. O dono: "eu cliquei no botão voltar no meu Android e saiu ate da pagina. Ele nao volta pelo site da última q visitei?".
   Roda o script da página de produção com um histórico de mentira que se comporta como o do navegador (o back e o forward avisam pelo popstate). */
const assert = require('assert'), fs = require('fs'), path = require('path');
const js = [...fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/agentes.html'), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
function abre(entradas) {
  const el = {}, ouve = {}, G = {}, H = { l: entradas || [null], i: (entradas || [null]).length - 1, get state() { return H.l[H.i]; }, pushState(s) { H.l.length = ++H.i; H.l.push(JSON.parse(JSON.stringify(s))); }, replaceState(s) { H.l[H.i] = JSON.parse(JSON.stringify(s)); }, anda(n) { H.i += n; if (H.i < 0) return 'saiu'; G.popstate({ state: H.state }); }, back() { H.anda(-1); } };
  const doc = { getElementById: (i) => el[i] || (el[i] = { value: '', innerHTML: '', addEventListener() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener: (t, f) => { (ouve[t] = ouve[t] || []).push(f); } };
  const api = new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', 'globalThis', js + '\nreturn { onde: () => aba + (promo ? " " + promo.id : "") };')(doc, { search: '', pathname: '/' }, H, async () => ({ status: 200, json: async () => ({ ok: false, erro: 'x' }) }), () => 1, () => {}, { addEventListener: (t, f) => { G[t] = f; } });
  return { H, onde: api.onde, toca: (id, dataset) => { for (const f of ouve.click) f({ target: { closest: (s) => (s === 'button' ? { id: id || '', dataset: dataset || {} } : null) } }); return api.onde(); }, volta: () => H.anda(-1) || api.onde(), avanca: () => H.anda(1) || api.onde() };
}
const aba = (a) => [null, { aba: a }], abrir = (p) => [null, { promo: p }];
{ const p = abre(); assert.deepStrictEqual([p.onde(), p.toca(...aba('margem')), p.toca(...aba('promocoes')), p.toca(...abrir('P-1'))], ['geral', 'margem', 'promocoes', 'promocoes P-1']);
  assert.deepStrictEqual([p.volta(), p.avanca(), p.volta(), p.volta(), p.volta(), p.volta()], ['promocoes', 'promocoes P-1', 'promocoes', 'margem', 'geral', 'saiu'], 'da promoção pra lista, pra aba de antes, e só depois sai'); }
/* o ← Promoções e o voltar não se atrapalham: a promoção fechada não reabre */
{ const p = abre(); p.toca(...aba('promocoes')); p.toca(...abrir('P-1')); assert.deepStrictEqual([p.toca('fecharPromo'), p.volta(), p.volta()], ['promocoes', 'geral', 'saiu']); }
/* saiu da promoção por outra aba e voltou: ela segue aberta, e fechar vai pra lista (não pra outra aba) */
{ const p = abre(); p.toca(...aba('promocoes')); p.toca(...abrir('P-1')); p.toca(...aba('ads')); assert.deepStrictEqual([p.toca(...aba('promocoes')), p.toca('fecharPromo'), p.volta()], ['promocoes P-1', 'promocoes', 'ads P-1'.replace(' P-1', '')]); }
/* tocar na aba em que já está não cria passo */
{ const p = abre(); p.toca(...aba('ads')); p.toca(...aba('ads')); assert.deepStrictEqual([p.volta(), p.volta()], ['geral', 'saiu']); }
/* recarregar (ou o Android que descartou a página) fica no mesmo lugar, e o voltar continua valendo; um estado estranho não quebra */
{ const p = abre([{ aba: 'geral', promo: null }, { aba: 'promocoes', promo: null }, { aba: 'promocoes', promo: 'P-1', dentro: true }]); assert.deepStrictEqual([p.onde(), p.toca('fecharPromo'), p.volta()], ['promocoes P-1', 'promocoes', 'geral']); assert.strictEqual(abre([{ aba: 'constructor' }]).onde(), 'geral'); }
{ const p = abre([null, { aba: 'ads', promo: null }]); assert.strictEqual(p.volta(), 'ads', 'um passo que não é desta tela não mexe nela'); }
console.log('ok — o voltar do celular nos Agentes: da promoção pra lista, da lista pra aba de antes, e só depois sai'); process.exit(0);
