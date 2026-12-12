'use strict';
/* scripts/teste-galpao-mapa-ocupacao.js — 🥛 / 🎨 QUANTO CADA PRÉDIO ESTÁ CHEIO NO 🗺️ MAPA (11/12/2026 — docs/NORTE-WMS.md). O dono:
   "É mais difícil ter posições livres… usar cores pra dar a entender se está mais vazio o prédio, se na metade, ou se cheio… como se
   fosse um copo de água pela metade"; "funcionário não marca se tá cheio ou não. Isso quem fará é o WMS"; "dá para usar as duas
   versões e deixar lá para escolher… aquela parte de defeito a gente muda, faz uma outra cor, de repente branco".
   Prova, com a peça de produção (lib/checkout/painel/ocupacao-mapa-galpao.js):
   A. a ocupação = as posições da planta com estoque contado ÷ as posições do prédio (o nível em chapa conta um lugar; a posição
      fora da planta e a de quantidade 0 não contam); uma posição num prédio enorme não some (1%); as faixas das cores nas bordas
      (30 / 60 / 90%);
   B. pintar o botão: a altura da água (--ocup), a faixa (oc0…oc4, uma só), o título com quantas (sem repetir, sem perder o de antes);
   C. o modo: 🥛 copo (o padrão) × 🎨 cores na planta, no ☰ Mapa e nos acrescentados; os botões apertados; a legenda (nas cores, a
      área de defeito); lembrado no aparelho — e sem o armazenamento do navegador, a tela não quebra (vale só agora).
   A tela (o script de verdade) está em scripts/teste-galpao-inventario.js. */
const assert = require('assert');
const OC = require('../lib/checkout/painel/ocupacao-mapa-galpao');
const INV = require('../lib/checkout/painel/inventario-galpao');
const P = require('../lib/galpao-planta');

/* ═══ A ═══ */
const A02 = P.predio('A-02'), pos = INV.posicoesDe(A02);
const indice = (ends, zeros) => INV.indexar([{ sku: 'X', locais: ends.map((e) => ({ endereco: e, qtd: 3 })).concat((zeros || []).map((e) => ({ endereco: e, qtd: 0 }))) }]);
assert.strictEqual(pos.length, 12, 'A-02: 6 níveis × 2');
assert.deepStrictEqual(OC.ocupacao(A02, indice(['A-02-01-01', 'A-02-03-02', 'A-02-09-01', 'B-01-01-01'], ['A-02-06-01']), INV.posicoesDe), { com: 2, total: 12, pct: 17, faixa: 1 },
  'só as posições da planta com quantidade: a de 0, a fora da planta e a de outro prédio não contam');
assert.deepStrictEqual(OC.ocupacao(A02, indice(pos), INV.posicoesDe), { com: 12, total: 12, pct: 100, faixa: 4 }, 'cheio');
assert.deepStrictEqual([OC.ocupacao(A02, null, INV.posicoesDe), OC.ocupacao(A02, {}, INV.posicoesDe), OC.ocupacao(null, indice(pos), INV.posicoesDe)], [null, null, { com: 0, total: 0, pct: 0, faixa: 0 }],
  'sem o índice (não chegou, não carregou): NÃO SE SABE — nunca "vazio" (Codex #1254); sem o prédio: nada');
{ const grande = { codigo: 'Z-01', niveis: 50, aptos: 6, tipo: 'palete' };
  assert.deepStrictEqual(OC.ocupacao(grande, indice(['Z-01-01-01']), INV.posicoesDe), { com: 1, total: 300, pct: 1, faixa: 1 }, 'uma posição em 300 (0,3%): aparece um fio (1%)'); }
/* o nível em chapa: um lugar só (inventario-galpao › aptosNoNivel) */
{ const chapa = Object.assign({}, A02, { chapas: [1] });   /* (o admin põe o nível 01 em chapa: 11 lugares) */
  assert.deepStrictEqual([INV.posicoesDe(chapa).length, OC.ocupacao(chapa, indice(INV.posicoesDe(chapa)), INV.posicoesDe).pct, OC.ocupacao(chapa, indice(['A-02-01-02']), INV.posicoesDe).com], [11, 100, 0],
    'o nível em chapa: cheio com o lugar dele contando um (o apartamento 02 do nível em chapa não existe)'); }
assert.deepStrictEqual([0, 1, 30, 31, 60, 61, 89, 90, 100].map(OC.faixa), [0, 1, 1, 2, 2, 3, 3, 4, 4], 'as faixas: até 30 · até 60 · abaixo de 90 · 90 pra cima');

/* ═══ B ═══ o botão */
class Bt {
  constructor(title) { this.title = title; this.cls = new Set(['pl', 'tem']); this.style = { setProperty: (k, v) => { this.style[k] = v; } }; this.attrs = {}; }
  get classList() { const c = this.cls; return { toggle: (k, s) => (s ? c.add(k) : c.delete(k)), contains: (k) => c.has(k) }; }
  setAttribute(k, v) { this.attrs[k] = v; }
}
{ const b = new Bt('A-02: 6 níveis × 2 apartamentos');
  const o = OC.pintar(b, A02, indice(pos.slice(0, 9)), INV.posicoesDe);
  assert.deepStrictEqual([o, b.style['--ocup'], [...b.cls].sort(), b.title], [{ com: 9, total: 12, pct: 75, faixa: 3 }, '75%', ['oc3', 'pl', 'tem'], 'A-02: 6 níveis × 2 apartamentos — 📦 9 de 12 posições com estoque (75% · quase cheio)'],
    'a água em 75%, a faixa, e o título diz quantas');
  OC.pintar(b, A02, indice(pos.slice(0, 2)), INV.posicoesDe);
  assert.deepStrictEqual([b.style['--ocup'], [...b.cls].sort(), b.title], ['17%', ['oc1', 'pl', 'tem'], 'A-02: 6 níveis × 2 apartamentos — 📦 2 de 12 posições com estoque (17% · bastante espaço)'], 'de novo: troca a faixa (uma só) e o título não repete');
  b.title = 'A-02: mudou'; OC.pintar(b, A02, indice([]), INV.posicoesDe);
  assert.deepStrictEqual([b.style['--ocup'], [...b.cls].sort(), b.title], ['0%', ['oc0', 'pl', 'tem'], 'A-02: mudou — 📦 0 de 12 posições com estoque (0% · vazio)'], 'o título que a tela trocou fica, com o de agora');
  const s = new Bt(''); OC.pintar(s, A02, indice(pos), INV.posicoesDe); OC.pintar(s, A02, indice(pos), INV.posicoesDe);
  assert.strictEqual(s.title, '📦 12 de 12 posições com estoque (100% · cheio)', 'sem título antes: só o de agora, uma vez');
  const fora = new Bt('fora'); OC.pintar(fora, null, indice(pos), INV.posicoesDe);
  assert.deepStrictEqual([fora.style['--ocup'], [...fora.cls].sort(), fora.title], ['0%', ['oc0', 'pl', 'tem'], 'fora'], 'o prédio que não está na planta: vazio, título como estava');
  /* (Codex #1254) o estoque contado que não carregou: o botão pintado antes volta a "não se sabe" — sem a água, sem a faixa, sem o "📦 …" */
  const u = new Bt('A-02: 6 níveis'); OC.pintar(u, A02, indice(pos.slice(0, 6)), INV.posicoesDe);
  assert.ok(u.title.includes('📦 6 de 12') && u.cls.has('oc2'));
  assert.deepStrictEqual([OC.pintar(u, A02, null, INV.posicoesDe), u.style['--ocup'], [...u.cls].sort(), u.title], [null, '', ['pl', 'tem'], 'A-02: 6 níveis'], 'sem o índice: não diz vazio nem cheio');
  assert.strictEqual(OC.pintar(null, A02, null, INV.posicoesDe), null); }

/* ═══ C ═══ o modo */
const doc = () => { const els = {}; const el = (id) => els[id] || (els[id] = Object.assign(new Bt(''), { id, innerHTML: '' })); ['planta', 'mapa', 'plantaNovos', 'ocup-copo', 'ocup-cores', 'ocupLegenda'].forEach(el); return { getElementById: (id) => els[id] || null, els }; };
{ const guardado = {};
  global.localStorage = { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } };
  const d = doc();
  assert.deepStrictEqual([OC.lembrado(), OC.aplicar(d, OC.lembrado())], ['copo', 'copo'], 'nada lembrado: o copo');
  assert.deepStrictEqual([['planta', 'mapa', 'plantaNovos'].map((id) => d.els[id].cls.has('ocup-cores')), d.els['ocup-copo'].attrs['aria-pressed'], d.els['ocup-cores'].attrs['aria-pressed'], guardado],
    [[false, false, false], 'true', 'false', {}], 'o copo, sem gravar ao abrir');
  assert.ok(d.els.ocupLegenda.innerHTML.includes('quase cheio') && d.els.ocupLegenda.innerHTML.includes('<i class="oc-am oc-def" aria-hidden="true"></i>defeito</span>'), '12/12 (o dono: "Tanto copo d agua qto cores, deixa o defeito em branco"): a legenda do copo com a área de defeito: ' + d.els.ocupLegenda.innerHTML);
  assert.strictEqual(OC.aplicar(d, 'cores', true), 'cores');
  assert.deepStrictEqual([['planta', 'mapa', 'plantaNovos'].map((id) => d.els[id].cls.has('ocup-cores')), d.els['ocup-copo'].attrs['aria-pressed'], d.els['ocup-cores'].attrs['aria-pressed'], guardado.galpao_mapa_ocupacao, OC.lembrado()],
    [[true, true, true], 'false', 'true', 'cores', 'cores'], 'as cores: na planta, no ☰ Mapa e nos acrescentados; lembrado');
  assert.ok(['bastante espaço', 'metade', 'quase cheio', 'cheio', 'vazio', 'defeito'].every((x) => d.els.ocupLegenda.innerHTML.includes('</i>' + x + '</span>')) && /oc-am oc-def/.test(d.els.ocupLegenda.innerHTML), 'a legenda das cores, com a área de defeito: ' + d.els.ocupLegenda.innerHTML);
  assert.deepStrictEqual([OC.aplicar(d, 'arco-íris', true), guardado.galpao_mapa_ocupacao, d.els.planta.cls.has('ocup-cores')], ['copo', 'copo', false], 'o torto vira o copo');
  guardado.galpao_mapa_ocupacao = 'xyz'; assert.strictEqual(OC.lembrado(), 'copo');
  /* sem o armazenamento do navegador: vale só agora, e nada quebra */
  global.localStorage = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } };
  assert.deepStrictEqual([OC.lembrado(), OC.aplicar(d, 'cores', true), d.els.planta.cls.has('ocup-cores')], ['copo', 'cores', true], 'bloqueado: o copo ao abrir; o toque vale');
  delete global.localStorage;
  assert.deepStrictEqual([OC.lembrado(), OC.aplicar(doc(), 'cores', true)], ['copo', 'cores'], 'sem armazenamento nenhum'); }
assert.deepStrictEqual(OC.aplicar({ getElementById: () => null }, 'cores'), 'cores', 'a tela sem a barra (a vista do produto): nada quebra');

console.log('ok — 🥛 / 🎨 a ocupação de cada prédio no 🗺️ Mapa: as posições com estoque ÷ as do prédio, as faixas, o botão pintado e o modo lembrado');
