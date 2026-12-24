'use strict';
/* scripts/teste-galpao-soltas-estoque.js — 23/12/2026 — AS SOLTAS JUNTO DAS CAIXAS FECHADAS, NA CONTAGEM DE VERDADE (lib/galpao-estoque,
   num arquivo) — passos 6g4b e 6g4c do docs/NORTE-ESTOQUE-INTELIGENTE.md, a decisão D22 do dono ("pede pra colocar junto sim, é melhor").
     A  a contagem (definir) com `soltas`: "3 caixas de 10 + 2 soltas" (32) grava a marca, as peças por caixa e as soltas; o que não vale é
        recusado com o porquê (sem o Sim, sem as peças por caixa, mais soltas que peças, tudo solto, o que não fecha em caixas); contar de
        novo sem soltas tira o campo; sem `soltas`, a contagem de sempre (32 em caixas de 10 continua recusada);
     B  a separação tira a SOLTA PRIMEIRO, e a caixa aberta numa posição com soltas soma o que sobrou a elas (a marca fica) — o aceite do
        norte: 3 peças de "3 caixas + 2 soltas" → 2 caixas + 9 soltas; sem caixa fechada sobrando, a posição vira de peça solta;
     C  a entrada na posição que já tem soltas: caixa inteira não mexe nas soltas, peça solta soma;
     D  sem soltas, NADA muda: a caixa aberta vira "não", a peça solta que entra na posição de caixa vira "não";
     E  o ↩️ Desfazer volta o item inteiro, com as soltas de antes; a posição lida pra fora leva as soltas de agora. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-soltas-estoque: terminou sem chegar ao fim'); process.exitCode = 1; } });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'soltas-estoque-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const GE = require('../lib/galpao-estoque');
const arq = path.join(tmp, 'galpao-estoque.json'), e = GE.criar({ arquivo: arq });
let t = Date.parse('2026-12-23T12:00:00Z');
const agora = () => (t += 60000);
const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
const nao = (r, re) => { assert.ok(r && r.ok === false && re.test(r.erro), JSON.stringify(r).slice(0, 300)); return r; };
const item = (end, sku) => { const d = JSON.parse(fs.readFileSync(arq, 'utf8')), it = d.itens[end] && d.itens[end][GE.chaveSku(sku)]; return it ? [it.qtd, it.master, it.por_caixa, it.soltas] : null; };
const conta = (end, sku, qtd, extra) => e.definir(Object.assign({ endereco: end, sku, qtd, quem: 'lucas', agora: agora() }, extra || {}));
let n = 0;
const envio = () => 'sol-' + String(++n).padStart(7, '0');

/* ═══ A — a contagem ═══ */
ok(conta('A-02-01-01', 'LUM', 32, { master: true, por_caixa: 10, soltas: 2 }));
assert.deepStrictEqual(item('A-02-01-01', 'LUM'), [32, true, 10, 2], 'A — 3 caixas de 10 + 2 soltas: a marca, as peças por caixa e as soltas');
ok(conta('A-02-01-02', 'LUM', 32, { master: true, por_caixa: 10, soltas: '2' }));
assert.deepStrictEqual(item('A-02-01-02', 'LUM'), [32, true, 10, 2], 'o número que chega como texto vale');
ok(conta('A-02-01-02', 'LUM', 42, { master: true, por_caixa: 10, soltas: 12 }));
assert.deepStrictEqual(item('A-02-01-02', 'LUM'), [42, true, 10, 12], 'as soltas podem passar de uma caixa (devoluções que se somam)');
nao(conta('A-02-01-03', 'LUM', 32, { master: true, por_caixa: 10 }), /32 peças não fecham caixas de 10/);
nao(conta('A-02-01-03', 'LUM', 32, { master: true, por_caixa: 10, soltas: 3 }), /32 peças menos as 3 soltas não fecham caixas de 10 \(2 caixa\(s\) e 9 a mais\)/);
nao(conta('A-02-01-03', 'LUM', 32, { master: true, soltas: 2 }), /só valem na 📦 caixa master fechada com as peças por caixa/);
nao(conta('A-02-01-03', 'LUM', 32, { master: false, soltas: 2 }), /só valem na 📦 caixa master fechada/);
nao(conta('A-02-01-03', 'LUM', 32, { soltas: 2 }), /só valem na 📦 caixa master fechada/);
nao(conta('A-02-01-03', 'LUM', 8, { master: true, por_caixa: 10, soltas: 8 }), /as 8 peças estão todas soltas: não é 📦 caixa master fechada — conte sem a marca/);
nao(conta('A-02-01-03', 'LUM', 8, { master: true, por_caixa: 10, soltas: 9 }), /são 9 soltas em 8 peças/);
for (const torto of [-1, 1.5, 'duas', {}]) nao(conta('A-02-01-03', 'LUM', 32, { master: true, por_caixa: 10, soltas: torto }), /quantidade de soltas inválida/);
assert.strictEqual(item('A-02-01-03', 'LUM'), null, 'nenhuma recusa gravou nada');
for (const zero of [0, '0', '', null, undefined]) { ok(conta('A-02-01-03', 'LUM', 30, { master: true, por_caixa: 10, soltas: zero })); assert.deepStrictEqual(item('A-02-01-03', 'LUM'), [30, true, 10, undefined], 'sem soltas (' + JSON.stringify(zero) + '): o item de sempre, sem o campo'); }
ok(conta('A-02-01-02', 'LUM', 40, { master: true, por_caixa: 10 }));
assert.deepStrictEqual(item('A-02-01-02', 'LUM'), [40, true, 10, undefined], 'contar de novo sem soltas: o campo sai');
ok(conta('A-02-01-02', 'LUM', 42, { master: true, por_caixa: 10, soltas: 2 })); ok(conta('A-02-01-02', 'LUM', 7, { master: false }));
assert.deepStrictEqual(item('A-02-01-02', 'LUM'), [7, false, undefined, undefined], 'contar como "não é caixa": sem as soltas');

/* ═══ B — a separação ═══ */
ok(e.separar({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 1, quem: 'adriano', agora: agora() }));
assert.deepStrictEqual(item('A-02-01-01', 'LUM'), [31, true, 10, 1], 'B — a solta sai primeiro: 3 caixas + 1 solta');
ok(e.separar({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 1, quem: 'adriano', agora: agora() }));
assert.deepStrictEqual(item('A-02-01-01', 'LUM'), [30, true, 10, undefined], 'a última solta: ficam 3 caixas fechadas (sem o campo)');
ok(conta('A-02-01-01', 'LUM', 32, { master: true, por_caixa: 10, soltas: 2 }));
ok(e.separar({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 3, quem: 'adriano', agora: agora() }));
assert.deepStrictEqual(item('A-02-01-01', 'LUM'), [29, true, 10, 9], 'o aceite do norte: 3 peças de "3 caixas + 2 soltas" → 2 caixas + 9 soltas, com a marca');
ok(e.separar({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 19, quem: 'adriano', agora: agora() }));
assert.deepStrictEqual(item('A-02-01-01', 'LUM'), [10, true, 10, undefined], '9 soltas + 1 caixa inteira: 1 caixa fechada');
ok(conta('A-02-01-01', 'LUM', 12, { master: true, por_caixa: 10, soltas: 2 }));
ok(e.separar({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 5, quem: 'adriano', agora: agora() }));
assert.deepStrictEqual(item('A-02-01-01', 'LUM'), [7, false, undefined, undefined], 'abriu a ÚLTIMA caixa: não sobra caixa fechada — a posição vira de peça solta (sem a marca, sem soltas)');
ok(conta('A-02-01-01', 'LUM', 12, { master: true, por_caixa: 10, soltas: 2 }));
ok(e.separar({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 12, quem: 'adriano', agora: agora() }));
assert.strictEqual(item('A-02-01-01', 'LUM'), null, 'tirou tudo: a posição fica sem o produto');

/* ═══ C — a entrada na posição que já tem soltas ═══ */
ok(conta('A-02-01-01', 'LUM', 32, { master: true, por_caixa: 10, soltas: 2 }));
ok(e.guardar({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 1, envio: envio(), nota: 'N1', quem: 'lucas', agora: agora() }));
assert.deepStrictEqual(item('A-02-01-01', 'LUM'), [33, true, 10, 3], 'C — a peça solta que chega soma às soltas (a marca fica)');
ok(e.guardar({ endereco: 'A-02-01-01', sku: 'LUM', qtd: 20, envio: envio(), nota: 'N1', quem: 'lucas', agora: agora() }));
assert.deepStrictEqual(item('A-02-01-01', 'LUM'), [53, true, 10, 3], 'caixas inteiras que chegam não mexem nas soltas');

/* ═══ D — sem soltas, nada muda ═══ */
ok(conta('B-01-01-01', 'LUM', 30, { master: true, por_caixa: 10 }));
ok(e.separar({ endereco: 'B-01-01-01', sku: 'LUM', qtd: 10, quem: 'adriano', agora: agora() }));
assert.deepStrictEqual(item('B-01-01-01', 'LUM'), [20, true, 10, undefined], 'D — saiu caixa inteira: a marca fica');
ok(e.separar({ endereco: 'B-01-01-01', sku: 'LUM', qtd: 3, quem: 'adriano', agora: agora() }));
assert.deepStrictEqual(item('B-01-01-01', 'LUM'), [17, false, undefined, undefined], 'abriu caixa na posição SÓ de caixas: "não", como sempre');
ok(conta('B-01-01-01', 'LUM', 30, { master: true, por_caixa: 10 }));
ok(e.guardar({ endereco: 'B-01-01-01', sku: 'LUM', qtd: 1, envio: envio(), nota: 'N1', quem: 'lucas', agora: agora() }));
assert.deepStrictEqual(item('B-01-01-01', 'LUM'), [31, false, undefined, undefined], 'a peça solta que entra na posição SÓ de caixas: "não", como sempre (o 6g4d muda isso, embaixo)');
ok(conta('B-01-01-01', 'LUM', 30, { master: true, por_caixa: 10 }));
ok(e.guardar({ endereco: 'B-01-01-01', sku: 'LUM', qtd: 10, envio: envio(), nota: 'N1', quem: 'lucas', agora: agora() }));
assert.deepStrictEqual(item('B-01-01-01', 'LUM'), [40, true, 10, undefined]);

/* ═══ E — desfazer e ler pra fora ═══ */
{ ok(conta('C-01-01-01', 'LUM', 32, { master: true, por_caixa: 10, soltas: 2 }));
  const r = ok(conta('C-01-01-01', 'LUM', 50, { master: true, por_caixa: 10 }));
  assert.deepStrictEqual(item('C-01-01-01', 'LUM'), [50, true, 10, undefined]);
  ok(e.desfazer({ quem: 'lucas', id: r.lancamento.id, agora: agora() }));
  assert.deepStrictEqual(item('C-01-01-01', 'LUM'), [32, true, 10, 2], 'E — o ↩️ Desfazer volta o item inteiro, com as soltas');
  const l = e.ondeEsta('LUM').locais.find((x) => x.endereco === 'C-01-01-01');
  assert.deepStrictEqual([l.qtd, l.master, l.por_caixa, l.soltas], [32, true, 10, 2], 'a posição lida pra fora leva as soltas'); }

/* (24/12, Codex #1645) a contagem com soltas junto NÃO etiqueta sozinha: o etiquetar converte o TOTAL em caixas (comeria as soltas) */
{ const html = fs.readFileSync(path.join(__dirname, '../lib/checkout/painel/localizacao.html'), 'utf8');
  const chamadas = html.match(/\(master[^?]*\? await Etiquetar\.aposContar/g) || [];
  assert.strictEqual(chamadas.length, 2, 'as duas contagens (nova e do rol) chamam o Etiquetar.aposContar');
  for (const c of chamadas) assert.ok(/!\(?(sol|semEan && semEan)\.soltas/.test(c), 'com soltas junto, a contagem não etiqueta sozinha: ' + c); }

_fim = true;
console.log('ok — 📦+🧩 as soltas junto das caixas na contagem de verdade: a contagem grava (e recusa o que não vale), a separação tira a solta primeiro e mantém a marca, a entrada soma; sem soltas, nada muda');
