'use strict';
/* scripts/teste-galpao-guardar-historico.js — 22/12/2026 — 🔎 A PESQUISA DO QUE FOI GUARDADO, no 🚚 A guardar.
   O dono: "tem q ter uma pesquisa pra ver nf devolucao onde guardou e por quem, tipo um historico". Com a tela de PRODUÇÃO
   (lib/checkout/painel/guardar › renderizar), o script dela rodando numa caixa e o campo de pesquisa digitado:
     A  pelo número da NF (com ou sem os zeros da frente): a nota, cada produto, onde foi guardado, quantas, por quem e quando;
     B  por SKU, EAN, nome (sem acento, sem maiúscula), posição e quem guardou: só os produtos que casam;
     C  a guardada, a por guardar e a removida aparecem (com o estado dito); o que não foi guardado diz "ainda não guardado";
     D  menos de 2 letras, ou apagado: sem resultado; nada achado: dito; a lista nova mantém a pesquisa; muitos: corta e diz. */
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-guardar-historico: terminou sem chegar ao fim'); process.exitCode = 1; } });
const folga = async () => { for (let i = 0; i < 10; i++) await new Promise((s) => setImmediate(s)); };
const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));

async function tela(listaDe) {
  const els = {}, ouv = {};
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, addEventListener(t, f) { (ouv[id + ':' + t] = ouv[id + ':' + t] || []).push(f); }, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
  const tempos = [];
  const fetch = async (u) => { const c = String(u).slice(marca.PREFIXO.length).split('?')[0]; if (c !== '/guardar-notas') throw new Error('Failed to fetch'); return { ok: true, status: 200, json: async () => listaDe() }; };
  const caixa = { document: { getElementById: el, addEventListener() {}, activeElement: null }, fetch, location: { reload() {} }, localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} }, setTimeout: (f, ms) => { tempos.push([f, ms]); return tempos.length; }, console };
  vm.createContext(caixa); vm.runInContext(bloco, caixa);
  await folga();
  const digitar = (t) => { el('busca').value = t; for (const f of ouv['busca:input'] || []) f({}); return el('hist').innerHTML; };
  return { el, digitar, tempos };
}
const EM = '2026-12-22T22:10:00.000Z';
const gu = (endereco, qtd, quem, extra) => Object.assign({ endereco, qtd, quem, em: EM }, extra || {});
const it = (codigo, descricao, quantidade, guardas, extra) => Object.assign({ codigo, descricao, quantidade, guardado: (guardas || []).reduce((s, g) => s + g.qtd, 0), guardas: guardas || [], onde: [], gtin: null }, extra || {});
const nota = (id, numero, tipo, itens, extra) => Object.assign({ id: String(id), numero, data_emissao: '2026-12-22 10:00:00', tipo, cfops: [tipo === 'devolucao' ? '1202' : '3101'], completa: false, fora: null, itens }, extra || {});
const NOTAS = () => [
  nota(1, '082754', 'devolucao', [it('LTJ40-BRANCO-A', 'Lustre Pendente Cogumelo Orgânico', 2, [gu('B-08-01-01', 2, 'Lucas')], { gtin: '7898680308553', devolucao: true })], { completa: true }),
  nota(2, '082738', 'devolucao', [it('KJDD-9', 'Lustre Fibonacci', 1, [], { devolucao: true })]),
  nota(3, '001213', 'importacao', [it('LUM-P', 'Luminária Preta', 3072, [gu('A-01-01-01', 1536, 'Ygor'), gu('F-02-01-01', 4, 'Lucas', { defeito: true })]), it('CUP', 'Cúpula', 84, [gu('A-01-02-01', 84, 'Adriano')]), it(null, 'linha sem sku', 1, [], { pendencia: 'sem_identificacao', dispensa: { quem: 'chefe', em: EM } })]),
  nota(4, '082709', 'devolucao', [it('418-VAR', 'Luminaria Mesa Prata', 1, [], { devolucao: true })], { fora: { quem: 'Diego', em: EM } })];
const hora = '22/12, 19:10';   /* 29/12: a de São Paulo, escrita: calculada aqui, valia a do relógio de quem roda o teste (UTC no GitHub) */

(async () => {
  assert.ok(HTML.includes('<input id="busca" type="search"') && HTML.indexOf('id="busca"') < HTML.indexOf('id="notas"') && HTML.includes('<div id="hist" class="hist" role="status"></div>'), 'o campo de pesquisa existe, em cima da lista');
  let lista = { ok: true, notas: NOTAS(), atualizado_em: EM, atualizando: false, leitura: null };
  const t = await tela(() => lista);
  assert.strictEqual(t.el('hist').innerHTML, '', 'sem pesquisa: nada');
  /* ═══ A ═══ a NF de devolução: onde guardou e por quem */
  const A = '<div class="h-nf"><div class="h-tit">NF 082754 <small>· 22/12/2026 · ↩️ Devolução · ✅ tudo guardado</small></div><div class="h-it"><b>LTJ40-BRANCO-A</b> · Lustre Pendente Cogumelo Orgânico · 2<div class="h-gu">📍 2 em <b>B-08-01-01</b> · Lucas · ' + hora + '</div></div></div>';
  assert.strictEqual(t.digitar('082754'), A, 'pelo número da NF: a nota, o produto, onde, quantas, quem e quando');
  assert.strictEqual(t.digitar('82754'), A, 'sem o zero da frente: a mesma');
  assert.strictEqual(t.digitar(' 82754 '), A, 'com espaço em volta: a mesma');
  /* ═══ B ═══ */
  assert.strictEqual(t.digitar('ltj40'), A, 'pelo SKU, sem maiúscula');
  assert.strictEqual(t.digitar('7898680308553'), A, 'pelo EAN');
  assert.strictEqual(t.digitar('organico'), A, 'pelo nome, sem acento');
  assert.strictEqual(t.digitar('b-08-01'), A, 'pela posição');
  let h = t.digitar('adriano');
  assert.ok(h.includes('NF 001213') && h.includes('<b>CUP</b> · Cúpula · 84<div class="h-gu">📍 84 em <b>A-01-02-01</b> · Adriano · ') && !h.includes('LUM-P') && !h.includes('082754'), 'por quem guardou: só o produto que ele guardou: ' + h);
  h = t.digitar('lucas');
  assert.ok(h.includes('NF 082754') && h.includes('NF 001213') && h.includes('📍 4 em <b>F-02-01-01</b> (defeito) · Lucas') && h.includes('📍 1.536 em <b>A-01-01-01</b> · Ygor') && !h.includes('<b>CUP</b>'), 'o Lucas: as duas notas; do produto dele, todas as guardas (a área de defeito marcada): ' + h);
  /* ═══ C ═══ */
  h = t.digitar('1213');
  assert.ok(h.includes('NF 001213 <small>· 22/12/2026 · ') && h.includes('· 📥 falta guardar</small>') && h.includes('<b>LUM-P</b>') && h.includes('<b>CUP</b>') && h.includes('<b>sem SKU</b> · linha sem sku · 1<div class="h-gu">✋ não vai pro estoque · chefe</div>'), 'pela NF: todos os produtos dela, e a linha dispensada dita: ' + h);
  assert.strictEqual(t.digitar('82738'), '<div class="h-nf"><div class="h-tit">NF 082738 <small>· 22/12/2026 · ↩️ Devolução · 📥 falta guardar</small></div><div class="h-it"><b>KJDD-9</b> · Lustre Fibonacci · 1<div class="h-gu">ainda não guardado</div></div></div>', 'a que ninguém guardou: dito, nunca em branco');
  h = t.digitar('82709');
  assert.ok(h.includes('NF 082709 <small>· 22/12/2026 · ↩️ Devolução · 🚫 removida do A guardar por Diego · ' + hora + '</small>') && h.includes('ainda não guardado'), 'a removida: quem removeu e quando: ' + h);
  assert.ok(t.digitar('diego').includes('NF 082709'), 'e acha por quem removeu');
  h = t.digitar('lustre');
  assert.ok(h.indexOf('NF 082754') >= 0 && h.indexOf('NF 082754') < h.indexOf('NF 082738') && !h.includes('001213'), 'por nome: as duas, na ordem da lista: ' + h);
  /* (Codex #1484) só zeros: não é "todas as notas" — vale o número como está escrito (nenhuma destas tem "000"; "00" só a 001213) */
  assert.strictEqual(t.digitar('000'), '<div class="h-vazio">Nenhuma nota de entrada com isso desde 01/12.</div>', '"000": nenhuma — nunca a lista inteira');
  h = t.digitar('00');
  assert.ok(h.includes('NF 001213') && !h.includes('082754') && !h.includes('082738') && !h.includes('082709'), '"00": só a NF que tem 00 no número: ' + h);
  /* ═══ D ═══ */
  assert.strictEqual(t.digitar('l'), '', 'uma letra só: nada');
  assert.strictEqual(t.digitar(''), '', 'apagou: some');
  assert.strictEqual(t.digitar('zzzz'), '<div class="h-vazio">Nenhuma nota de entrada com isso desde 01/12.</div>', 'nada achado: dito');
  /* muitas notas: corta em 30 e diz quantas ficaram */
  const muitas = []; for (let i = 0; i < 34; i++) muitas.push(nota(100 + i, '0900' + (10 + i), 'devolucao', [it('REP', 'Repetido', 1, [gu('A-01-01-01', 1, 'Ygor')])], { completa: true }));
  const t3 = await tela(() => ({ ok: true, notas: muitas, atualizado_em: EM, atualizando: false, leitura: null }));
  h = t3.digitar('rep');
  assert.deepStrictEqual([(h.match(/class="h-nf"/g) || []).length, h.endsWith('<div class="h-vazio">… e mais 4 notas: escreva mais pra afinar.</div>')], [30, true], 'muitas: 30 e o aviso');
  /* a lista nova (a tela pergunta de novo sozinha) mantém a pesquisa aberta, com o dado novo */
  lista = { ok: true, notas: NOTAS(), atualizado_em: EM, atualizando: true, leitura: null };
  const t4 = await tela(() => lista);
  assert.ok(t4.digitar('82738').includes('ainda não guardado'));
  const nv = NOTAS(); nv[1].itens[0].guardas = [gu('C-00-01-01', 1, 'Ygor')]; nv[1].completa = true;
  lista = { ok: true, notas: nv, atualizado_em: EM, atualizando: false, leitura: null };
  assert.ok(t4.tempos.length > 0, 'lendo o Bling: a tela marcou pra perguntar de novo');
  for (const [f] of t4.tempos.splice(0)) f();
  await folga();
  h = t4.el('hist').innerHTML;
  assert.ok(h.includes('📍 1 em <b>C-00-01-01</b> · Ygor') && h.includes('✅ tudo guardado') && !h.includes('ainda não guardado'), 'a lista nova chegou: a pesquisa mostra o guardado novo sem digitar de novo: ' + h);
  _fim = true;
  console.log('ok — a pesquisa do que foi guardado: por NF, SKU, EAN, nome, posição e pessoa; onde, quantas, quem e quando; o não guardado e a removida ditos');
})().catch((e) => { console.error(e); process.exit(1); });
