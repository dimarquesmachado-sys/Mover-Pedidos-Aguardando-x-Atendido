'use strict';
/* scripts/teste-galpao-forma-item.js — 23/12/2026 — CAIXAS FECHADAS E SOLTAS DO MESMO PRODUTO NA MESMA POSIÇÃO (passo 6g4a do
   docs/NORTE-ESTOQUE-INTELIGENTE.md, a decisão D22 do dono: "pede pra colocar junto sim, é melhor").
   Pelas peças de produção:
     A  lib/galpao-forma-item › formaDoItem: a contagem de antes (sem `soltas`) lê igual a sempre; 3 caixas de 10 + 2 soltas (32 peças)
        são 3 caixas e 2 soltas — nunca 3,2 caixas, nunca "tudo solto"; o que não fecha é "não se sabe" (null), nunca um chute;
     B  lib/galpao-palete › capacidadeDoItem (o quanto cabe / o que tem): `tem` = as caixas fechadas;
     C  lib/galpao-troca › caixasDe: idem;
     D  lib/galpao-estoque: a posição lida pra fora leva o `soltas` do item (e a marca que vai pro destino de um mover de caixas
        inteiras NÃO leva). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-forma-item: terminou sem chegar ao fim'); process.exitCode = 1; } });
const F = require('../lib/galpao-forma-item');

/* ═══ A ═══ */
const f = (it) => F.formaDoItem(it);
assert.deepStrictEqual(f({ qtd: 30, master: true, por_caixa: 10 }), { caixas: 3, soltas: 0, por_caixa: 10 }, 'A — a contagem de antes (sem soltas): 3 caixas, como sempre');
assert.deepStrictEqual(f({ qtd: 32, master: true, por_caixa: 10, soltas: 2 }), { caixas: 3, soltas: 2, por_caixa: 10 }, '3 caixas de 10 + 2 soltas: 3 caixas e 2 soltas');
assert.deepStrictEqual(f({ qtd: 42, master: true, por_caixa: 10, soltas: 12 }), { caixas: 3, soltas: 12, por_caixa: 10 }, 'as soltas podem passar de uma caixa (devoluções que se somam): continuam soltas');
assert.deepStrictEqual(f({ qtd: 2, master: true, por_caixa: 10, soltas: 2 }), { caixas: 0, soltas: 2, por_caixa: 10 }, 'só soltas numa posição que era de caixa: 0 caixas');
assert.deepStrictEqual(f({ qtd: 32, master: true, por_caixa: 10 }), { caixas: null, soltas: 0, por_caixa: 10 }, '32 sem dizer as soltas NÃO fecha: caixas = não se sabe (nunca 3,2)');
assert.deepStrictEqual(f({ qtd: 32, master: true, por_caixa: 10, soltas: 3 }), { caixas: null, soltas: 3, por_caixa: 10 }, '29 não fecha em caixas de 10: não se sabe');
assert.deepStrictEqual(f({ qtd: 5, master: true, por_caixa: 10, soltas: 9 }), { caixas: null, soltas: null, por_caixa: 10 }, 'mais soltas do que peças: não dá pra ler');
assert.deepStrictEqual(f({ qtd: 30, master: true }), { caixas: null, soltas: 0, por_caixa: null }, 'master sem as peças por caixa: quantas caixas, não se sabe');
assert.deepStrictEqual(f({ qtd: 30, master: true, por_caixa: 1 }), { caixas: null, soltas: 0, por_caixa: null }, 'caixa de 1 não é caixa');
assert.deepStrictEqual(f({ qtd: 7 }), { caixas: 0, soltas: 7, por_caixa: null }, 'a peça solta (ou a contagem sem a resposta): tudo solto');
assert.deepStrictEqual(f({ qtd: 7, master: false, soltas: 3, por_caixa: 10 }), { caixas: 0, soltas: 7, por_caixa: null }, 'o "não é caixa master": tudo solto (o `soltas` só vale no item master)');
for (const torto of [null, undefined, {}, { qtd: '30', master: true, por_caixa: 10 }, { qtd: -1 }, { qtd: 1.5 }]) assert.deepStrictEqual(f(torto), { caixas: null, soltas: null, por_caixa: null }, 'o que não dá pra ler: ' + JSON.stringify(torto));
for (const s of [0, -2, 1.5, '2', null, undefined]) assert.strictEqual(F.soltasDe({ qtd: 30, master: true, por_caixa: 10, soltas: s }), 0, 'soltas torto vale 0: ' + s);
assert.deepStrictEqual([F.soltasDe({ master: true, soltas: 2 }), F.soltasDe({ master: false, soltas: 2 }), F.soltasDe(null)], [2, 0, 0]);

/* ═══ B — o quanto cabe (a A-02 da planta, com a folga do último nível medida — como o teste-galpao-capacidade-posicao) ═══ */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forma-item-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
{ const GPAL = require('../lib/galpao-palete'), GM = require('../lib/galpao-medidas');
  assert.ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: 120 }] }, 'teste', Date.parse('2026-12-23T12:00:00Z')).ok);
  const med = GM.todas().medidas, POS = 'A-02-' + String(med['A-02'].niveis).padStart(2, '0') + '-01', cx = { l: 40, a: 30, p: 30 };
  const tem = (item) => { const r = GPAL.capacidadeDoItem(med, POS, item); return r ? [r.fonte, r.tem] : r; };
  assert.deepStrictEqual(tem({ sku: 'X', qtd: 30, master: true, por_caixa: 10, medida: cx }), ['posicao', 3], 'B — a contagem de antes: 3 caixas');
  assert.deepStrictEqual(tem({ sku: 'X', qtd: 32, master: true, por_caixa: 10, medida: cx, soltas: 2 }), ['posicao', 3], '3 caixas + 2 soltas: o que tem são 3 CAIXAS');
  assert.deepStrictEqual(tem({ sku: 'X', qtd: 32, master: true, por_caixa: 10, medida: cx }), ['posicao', null], '32 sem as soltas: não se sabe (como sempre)');
  assert.deepStrictEqual(tem({ sku: 'X', qtd: 2, master: true, por_caixa: 10, medida: cx, soltas: 2 }), ['posicao', null], 'só soltas: nenhuma caixa pra dizer');
  assert.deepStrictEqual(tem({ sku: 'X', qtd: '30', master: true, por_caixa: '10', medida: cx }), ['posicao', 3], 'os números que chegam como texto continuam valendo (como antes)'); }

/* ═══ C — a troca ═══ */
{ const T = require('../lib/galpao-troca');
  assert.deepStrictEqual([T.caixasDe({ qtd: 30, por_caixa: 10, master: true }), T.caixasDe({ qtd: 32, por_caixa: 10, master: true, soltas: 2 }), T.caixasDe({ qtd: 32, por_caixa: 10, master: true }), T.caixasDe({ qtd: 0, por_caixa: 10, master: true })],
    [3, 3, null, null], 'C — as caixas fechadas: 3, 3 (com 2 soltas junto), não se sabe, nenhuma'); }

/* ═══ D — o que sai do estoque (a contagem de verdade, num arquivo) ═══ */
{ const GE = require('../lib/galpao-estoque'), arq = path.join(tmp, 'galpao-estoque.json');
  const item = (extra) => Object.assign({ sku: 'X', qtd: 30, contado_em: '2026-12-23T12:00:00.000Z', contado_por: 'lucas', master: true, por_caixa: 10 }, extra);
  fs.writeFileSync(arq, JSON.stringify({ itens: { 'A-02-01-01': { [GE.chaveSku('X')]: item({ qtd: 32, soltas: 2 }) }, 'A-02-01-02': { [GE.chaveSku('X')]: item({}) }, 'A-02-02-01': { [GE.chaveSku('X')]: item({ qtd: 7, master: false, por_caixa: undefined, soltas: 3 }) } }, mov: [] }));
  const E = GE.criar({ arquivo: arq }), r = E.ondeEsta('X');
  assert.ok(r.ok && r.locais.length === 3, JSON.stringify(r).slice(0, 300));
  const de = (end) => { const l = r.locais.find((x) => x.endereco === end); return [l.qtd, l.master, l.por_caixa, l.soltas]; };
  assert.deepStrictEqual(de('A-02-01-01'), [32, true, 10, 2], 'D — a posição lida pra fora leva as soltas');
  assert.deepStrictEqual([de('A-02-01-02'), Object.prototype.hasOwnProperty.call(r.locais.find((x) => x.endereco === 'A-02-01-02'), 'soltas')], [[30, true, 10, undefined], false], 'sem soltas: a resposta de sempre (nenhum campo novo)');
  assert.strictEqual(de('A-02-02-01')[3], undefined, 'o que não é master não leva `soltas`');
  /* mover CAIXAS INTEIRAS da posição com soltas: a marca que chega no destino não leva as soltas da origem */
  const mv = E.mover({ de: 'A-02-01-01', para: 'A-02-03-01', sku: 'X', qtd: 10, quem: 'lucas' });
  assert.ok(mv && mv.ok, JSON.stringify(mv).slice(0, 200));
  { const dd = JSON.parse(fs.readFileSync(arq, 'utf8')).itens['A-02-03-01'][GE.chaveSku('X')];
    assert.deepStrictEqual([dd.qtd, dd.master, dd.por_caixa, dd.soltas], [10, true, 10, undefined], 'a caixa que saiu chega como caixa fechada — as soltas da origem não vão na marca dela'); } }

_fim = true;
console.log('ok — 📦+🧩 caixas fechadas e soltas na mesma posição: a contagem de antes lê igual; 3 caixas de 10 + 2 soltas são 3 caixas (o quanto cabe, a troca); o que não fecha é "não se sabe"');
