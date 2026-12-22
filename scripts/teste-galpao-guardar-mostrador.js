'use strict';
/* scripts/teste-galpao-guardar-mostrador.js — 22/12/2026 — O MOSTRADOR DO QUE FALTA GUARDAR, no topo do 🚚 A guardar.
   O dono: "tenta criar um mostrador de quantas Devoluções produtos tem ainda pra guardar. No topo. Pois hj não mostra nada quantos
   tem pra fazer". Com a tela de PRODUÇÃO (lib/checkout/painel/guardar › renderizar), o script dela rodando numa caixa:
     A  as notas, as devoluções, os produtos e as peças que faltam — o guardado desconta; a guardada e a removida não contam;
     B  o que não dá pra contar é dito, não somado: a linha sem SKU (a dispensada não), as notas que o Bling ainda não leu;
     C  nada a guardar: o mostrador some (a lista já diz); com nota por ler, diz que pode ter mais;
     D  sem nenhuma lista lida ainda: nenhum número;
     E  o singular. */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-guardar-mostrador: terminou sem chegar ao fim'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 10; i++) await new Promise((s) => setImmediate(s)); };
const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
/* a tela com a lista que o servidor mandaria → o que ficou escrito em cada lugar */
async function tela(lista) {
  const els = {};
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
  const fetch = async (u) => { const c = String(u).slice(marca.PREFIXO.length).split('?')[0]; if (c !== '/guardar-notas') throw new Error('Failed to fetch'); return { ok: true, status: 200, json: async () => lista }; };
  const caixa = { document: { getElementById: el, addEventListener() {}, activeElement: null }, fetch, location: { reload() {} }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: () => 0, console };
  vm.createContext(caixa); vm.runInContext(bloco, caixa);
  await folga();
  return el;
}
const EM = '2026-12-22T14:03:00.000Z';
const it = (codigo, quantidade, guardado, extra) => Object.assign({ codigo, descricao: codigo || 'linha', quantidade, guardado: guardado || 0, guardas: [], onde: [] }, extra || {});
const nota = (id, tipo, itens, extra) => Object.assign({ id: String(id), numero: '0' + id, data_emissao: '2026-12-22 10:00:00', tipo, cfops: [tipo === 'devolucao' ? '1202' : '3101'], completa: false, fora: null, itens }, extra || {});
const LISTA = (notas, extra) => Object.assign({ ok: true, notas, atualizado_em: EM, atualizando: false, leitura: null }, extra || {});

(async () => {
  assert.ok(HTML.includes('<div id="faltam" class="faltam" role="status"></div>') && HTML.indexOf('id="faltam"') < HTML.indexOf('id="notas"'), 'o mostrador existe e fica em cima da lista');
  /* ═══ A ═══ */
  let el = await tela(LISTA([
    nota(1, 'devolucao', [it('LTJ30', 1, 0, { devolucao: true })]),
    nota(2, 'devolucao', [it('GLOBO12', 1, 0, { devolucao: true })]),
    nota(3, 'importacao', [it('LUM', 3072, 500), it('CUP', 84, 84), it('MESA', 10, 0)]),
    nota(4, 'importacao', [it('X', 2, 2)], { completa: true }),
    nota(5, 'outra', [it('Y', 5, 0)], { fora: { quem: 'chefe', em: EM } })]));
  assert.strictEqual(el('faltam').innerHTML, '📥 Faltam: <b>3 notas</b> <span class="dev">(↩️ 2 devoluções)</span> · <b>4 produtos</b> · <b>2.584 peças</b>',
    'as 3 em aberto (2 devoluções); 4 produtos com o que guardar (a cúpula toda guardada não); 1 + 1 + 2.572 + 10 peças');
  /* ═══ B ═══ */
  el = await tela(LISTA([
    nota(1, 'importacao', [it('LUM', 3, 1), it(null, 1, 0, { pendencia: 'sem_identificacao', dispensa: null }), it(null, 0, 0, { pendencia: 'qtd_desconhecida', dispensa: null }), it(null, 1, 0, { pendencia: 'sem_identificacao', dispensa: { quem: 'chefe', em: EM } })])],
  { leitura: { em: EM, inteira: true, ficaram_pra_proxima: 2, a_ler_de_novo: 1, mais: true } }));
  assert.strictEqual(el('faltam').innerHTML, '📥 Faltam: <b>1 nota</b> · <b>1 produto</b> · <b>2 peças</b> · <span class="nw">⚠️ 2 linhas sem SKU ou sem quantidade</span> · <span class="nw">⚠️ + 3 notas que o Bling ainda não leu</span>',
    'a linha sem SKU e a sem quantidade: ditas, sem peça somada (a dispensada não conta); as notas por ler: ditas');
  /* ═══ C ═══ */
  el = await tela(LISTA([nota(4, 'importacao', [it('X', 2, 2)], { completa: true })]));
  assert.strictEqual(el('faltam').innerHTML, '', 'nada a guardar: sem mostrador (a lista diz "Nada a guardar agora")');
  assert.ok(el('notas').innerHTML.includes('Nada a guardar agora'));
  el = await tela(LISTA([nota(4, 'importacao', [it('X', 2, 2)], { completa: true })], { leitura: { em: EM, inteira: true, ficaram_pra_proxima: 1, mais: true } }));
  assert.strictEqual(el('faltam').innerHTML, '📥 Nada a guardar nas notas já lidas · <span class="nw">⚠️ + 1 nota que o Bling ainda não leu</span>', 'com nota por ler, não diz só "nada"');
  /* ═══ D ═══ */
  el = await tela(LISTA([], { atualizado_em: null, atualizando: true }));
  assert.strictEqual(el('faltam').innerHTML, '', 'sem lista lida: nenhum número');
  el = await tela(LISTA([nota(1, 'devolucao', [it('A', 1, 0)])], { atualizado_em: null, leitura: { em: EM, inteira: false, ficaram_pra_proxima: 0, mais: true, problema: 'x' } }));
  assert.strictEqual(el('faltam').innerHTML, '', 'nunca veio inteira: nenhum número (a lista pode estar faltando nota)');
  /* ═══ E ═══ */
  el = await tela(LISTA([nota(1, 'devolucao', [it('A', 1, 0)])]));
  assert.strictEqual(el('faltam').innerHTML, '📥 Faltam: <b>1 nota</b> <span class="dev">(↩️ 1 devolução)</span> · <b>1 produto</b> · <b>1 peça</b>');
  /* a nota mista (um item de devolução numa nota de outro tipo) conta como devolução — a mesma régua do selo */
  el = await tela(LISTA([nota(1, 'outra', [it('A', 2, 0, { devolucao: true }), it('B', 1, 0)])]));
  assert.ok(el('faltam').innerHTML.includes('<b>1 nota</b> <span class="dev">(↩️ 1 devolução)</span> · <b>2 produtos</b> · <b>3 peças</b>'), el('faltam').innerHTML);
  _fim = true;
  console.log('ok — o mostrador do que falta guardar: notas, devoluções, produtos e peças; o que não dá pra contar é dito; sem lista lida, sem número');
})().catch((e) => { console.error(e); process.exit(1); });
