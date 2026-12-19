'use strict';
/* 19/12 — 🔢 A MARCA DA CONTAGEM QUE MUDOU O NÚMERO (passo 8b4b do docs/NORTE-ESTOQUE-INTELIGENTE.md; o Codex no #1420: era o
   histórico, lido só pelo fim — a recontagem velha sumia), pela peça de produção (lib/galpao-estoque › definir e mover): a ✏️
   contagem que muda o número marca o item (`divergiu_em`); a que confere tira; a 1ª contagem do produto na posição não marca; a
   separação, a entrada e a caixa com código levam a marca de antes (não dizem que o número estava errado); o ↩️ Desfazer volta o item
   com a marca de antes; o ➡️ Mover deixa a marca de cada posição onde ela está. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-estoque-divergiu-'));
try {
  const e = GE.criar({ arquivo: path.join(tmp, 'galpao-estoque.json') });
  let t = Date.UTC(2026, 11, 1, 12, 0, 0);
  const ag = () => (t += 60000);
  const iso = () => new Date(t).toISOString();
  const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r)); return r; };
  const item = (end, sku) => { const r = ok(e.porPosicao()); return (r.posicoes[end] || []).find((x) => x.sku === sku) || null; };
  const marca = (end, sku) => { const it = item(end, sku); return it ? (it.divergiu_em === undefined ? 'sem' : it.divergiu_em) : 'sem item'; };
  const conta = (end, sku, qtd, quem) => ok(e.definir({ endereco: end, sku, qtd, master: false, produto: { nome: sku, img: null }, quem: quem || 'teste', agora: ag() }));

  /* ═══ 1. a ✏️ contagem: a 1ª não marca; a que confere não marca; a que muda marca (com a hora dela); a que confere depois tira ═══ */
  conta('A-01', 'P', 10);
  assert.strictEqual(marca('A-01', 'P'), 'sem', 'a 1ª contagem do produto na posição não é recontagem');
  conta('A-01', 'P', 10);
  assert.strictEqual(marca('A-01', 'P'), 'sem', 'a que confere não marca');
  conta('A-01', 'P', 8);
  const m1 = iso();
  assert.deepStrictEqual([marca('A-01', 'P'), item('A-01', 'P').contado_em], [m1, m1], 'a que mudou o número marca, com a hora dela');

  /* ═══ 2. a separação e a entrada levam a marca de antes ═══ */
  ok(e.separar({ endereco: 'A-01', sku: 'P', qtd: 2, quem: 'maria', agora: ag(), lista: 'L1', envio: 'sep-dv-00001' }));
  assert.deepStrictEqual([item('A-01', 'P').qtd, marca('A-01', 'P'), item('A-01', 'P').contagem_em], [6, m1, m1], 'a separação não é recontagem: a marca fica');
  ok(e.guardar({ endereco: 'A-01', sku: 'P', qtd: 3, envio: 'ent-dv-00001', nota: 'NF1', quem: 'ana', agora: ag() }));
  assert.deepStrictEqual([item('A-01', 'P').qtd, marca('A-01', 'P')], [9, m1], 'a entrada não é recontagem: a marca fica');
  conta('A-01', 'P', 9);
  assert.strictEqual(marca('A-01', 'P'), 'sem', 'a contagem que confere tira a marca');

  /* ═══ 3. o ↩️ Desfazer volta o item com a marca de antes ═══ */
  const r = conta('A-01', 'P', 7, 'ana');
  assert.strictEqual(marca('A-01', 'P'), iso());
  ok(e.desfazer({ quem: 'ana', id: r.referencia.id, agora: ag() }));
  assert.deepStrictEqual([item('A-01', 'P').qtd, marca('A-01', 'P')], [9, 'sem'], 'desfeita: o 9 sem marca');
  conta('A-01', 'P', 5, 'bia');
  conta('A-01', 'P', 5, 'bia');
  const r2 = conta('A-01', 'P', 4, 'bia');
  ok(e.desfazer({ quem: 'bia', id: r2.referencia.id, agora: ag() }));
  assert.deepStrictEqual([item('A-01', 'P').qtd, marca('A-01', 'P')], [5, 'sem'], 'desfeita: volta o item de antes (o 5 que conferiu, sem marca)');

  /* ═══ 4. o zero apaga o item; a contagem depois dele é a 1ª de novo ═══ */
  conta('A-01', 'P', 0);
  conta('A-01', 'P', 3);
  assert.strictEqual(marca('A-01', 'P'), 'sem', 'depois do zero: a 1ª de novo');

  /* ═══ 5. o ➡️ Mover: a marca de cada posição fica onde está ═══ */
  conta('B-01', 'Q', 10); conta('B-01', 'Q', 9); const mB = iso();
  conta('B-02', 'Q', 4); conta('B-02', 'Q', 3); const mD = iso();
  ok(e.mover({ de: 'B-01', para: 'B-02', sku: 'Q', qtd: 2, quem: 'teste', agora: ag() }));
  assert.deepStrictEqual([item('B-01', 'Q').qtd, marca('B-01', 'Q'), item('B-02', 'Q').qtd, marca('B-02', 'Q')], [7, mB, 5, mD], 'a origem fica com a dela, o destino com a dele');
  ok(e.mover({ de: 'B-01', para: 'B-03', sku: 'Q', qtd: 3, quem: 'teste', agora: ag() }));
  assert.deepStrictEqual([marca('B-01', 'Q'), marca('B-03', 'Q')], [mB, 'sem'], 'a posição nova não herda a marca (o número dela não foi contado errado)');

  /* ═══ 6. a 📦 caixa com código: guardar mais uma caixa muda o número sem dizer que estava errado — não marca ═══ */
  const M1 = { l: 30, a: 20, p: 10 };
  ok(e.guardarCaixa({ caixa: 'CXM-000101', endereco: 'C-01', conteudo: { sku: 'R', pecas: 6, medida: M1 }, quem: 'ana', agora: ag() }));
  ok(e.guardarCaixa({ caixa: 'CXM-000102', endereco: 'C-01', conteudo: { sku: 'R', pecas: 6, medida: M1 }, quem: 'ana', agora: ag() }));
  assert.deepStrictEqual([item('C-01', 'R').qtd, marca('C-01', 'R')], [12, 'sem'], 'a 2ª caixa: 12, sem marca');

  console.log('ok — 🔢 a marca da contagem que mudou o número: a ✏️ que muda marca (a 1ª e a que confere não; a que confere tira); a separação, a entrada e a caixa com código levam a de antes; o ↩️ Desfazer volta a de antes; o ➡️ Mover deixa cada uma na sua posição');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
