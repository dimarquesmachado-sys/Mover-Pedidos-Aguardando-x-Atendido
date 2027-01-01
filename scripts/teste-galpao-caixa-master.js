'use strict';
/* scripts/teste-galpao-caixa-master.js — 📦 CAIXA MASTER FECHADA NA CONTAGEM (05/12/2026 — docs/NORTE-WMS.md, passo 3)

   O dono: "coloca opção caixa master fechada" (os estoquistas marcam no inventário destas semanas). Com a peça de produção
   (lib/galpao-estoque, arquivo temporário): a marca fica no item contado (e aparece em onde está o produto); contar de novo
   sem ela tira; o "0" não guarda nada; o ➡️ Mover leva pro destino sem o produto e, no que tinha, só fica se os dois eram
   master; o ↩️ Desfazer devolve como estava. A rota e a tela: teste-galpao-vizinha.js e teste-galpao-inventario.js */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GE = require('../lib/galpao-estoque');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-master-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } });
let t = Date.UTC(2026, 11, 5, 14, 0, 0);
const agora = () => (t += 1000);
const e = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
const def = (end, sku, qtd, master) => ok(e.definir(Object.assign({ endereco: end, sku, qtd, quem: 'adriano', agora: agora() }, master === undefined ? {} : { master })));
const mov = (de, para, sku, qtd) => ok(e.mover({ de, para, sku, qtd, quem: 'adriano', agora: agora() }));
const marcas = (sku) => e.ondeEsta(sku).locais.map((l) => l.endereco + ':' + l.qtd + (l.master ? ' 📦' : ''));
const item = (end, sku) => (e.doEndereco(end).itens || []).find((x) => x.sku === sku);

/* a marca fica no item e aparece em onde está o produto; só true marca */
let r = def('A-01-01-01', 'M1', 30, true);
assert.deepStrictEqual([r.item.master, item('A-01-01-01', 'M1').master, marcas('M1')], [true, true, ['A-01-01-01:30 📦']]);
for (const torto of ['sim', 1, {}, null]) {
  def('A-01-01-02', 'M9', 1, torto);
  assert.strictEqual('master' in item('A-01-01-02', 'M9'), false, JSON.stringify(torto));
}
/* (passo 3b) o "não" é resposta: fica no item (a contagem sem resposta é a de antes da pergunta: pendente) */
def('A-01-01-02', 'M9', 1, false);
assert.deepStrictEqual([item('A-01-01-02', 'M9').master, e.ondeEsta('M9').locais[0].master], [false, undefined], 'o não fica; onde está mostra só o sim');
/* contar de novo sem a marca tira; com ela, volta; o "0" não guarda nada */
def('A-01-01-01', 'M1', 30);
assert.deepStrictEqual(marcas('M1'), ['A-01-01-01:30']);
def('A-01-01-01', 'M1', 30, true);
def('A-01-01-03', 'M2', 0, true);
assert.deepStrictEqual([marcas('M1'), item('A-01-01-03', 'M2')], [['A-01-01-01:30 📦'], undefined]);

/* o ➡️ Mover: pro destino sem o produto, a marca vai (tudo ou uma parte — caixas fechadas continuam fechadas); a origem fica
   como estava */
mov('A-01-01-01', 'B-01-01-01', 'M1', 10);
assert.deepStrictEqual(marcas('M1'), ['A-01-01-01:20 📦', 'B-01-01-01:10 📦'], 'uma parte');
mov('B-01-01-01', 'B-01-01-02', 'M1', 10);
assert.deepStrictEqual(marcas('M1'), ['A-01-01-01:20 📦', 'B-01-01-02:10 📦'], 'tudo');
/* pro destino que tinha o produto: master com master continua; com peça solta, não é mais caixa fechada */
mov('A-01-01-01', 'B-01-01-02', 'M1', 10);
assert.deepStrictEqual(marcas('M1'), ['A-01-01-01:10 📦', 'B-01-01-02:20 📦'], 'master com master');
def('C-01-01-01', 'M1', 3);
mov('A-01-01-01', 'C-01-01-01', 'M1', 10);
assert.deepStrictEqual(marcas('M1'), ['B-01-01-02:20 📦', 'C-01-01-01:13'], 'master com solta: não é mais fechada');
/* (01/01/2027, GW07) a solta que chega numa master nunca derruba a marca calada: sem a resposta da origem, ou sem as peças por caixa do destino, pergunta antes */
{ const naoVai = (re) => { const x = e.mover({ de: 'C-01-01-01', para: 'B-01-01-02', sku: 'M1', qtd: 3, quem: 'adriano', agora: agora() }); assert.ok(x.ok === false && re.test(x.erro), JSON.stringify(x)); assert.deepStrictEqual(marcas('M1'), ['B-01-01-02:20 📦', 'C-01-01-01:13']); };
  naoVai(/^em C-01-01-01 ainda não foi dito se este produto está em caixa fechada ou solto, e B-01-01-02 é de 📦 caixa fechada dele — responda em C-01-01-01 \(✏️ Contagem Total\) e mova de novo$/);
  def('C-01-01-01', 'M1', 13, false);
  naoVai(/^B-01-01-02 é de 📦 caixa fechada deste produto, mas não está dito quantas peças tem cada caixa — conte B-01-01-02 de novo \(✏️\) antes de mover pra lá$/); }

/* o ↩️ Desfazer devolve a marca como estava */
def('D-01-01-01', 'M3', 5, true);
r = def('D-01-01-01', 'M3', 4);
assert.deepStrictEqual(marcas('M3'), ['D-01-01-01:4']);
ok(e.desfazer({ quem: 'adriano', id: r.lancamento.id, agora: agora() }));
assert.deepStrictEqual(marcas('M3'), ['D-01-01-01:5 📦'], 'desfeito: master de novo');
r = mov('D-01-01-01', 'D-01-01-02', 'M3', 5);
ok(e.desfazer({ quem: 'adriano', id: r.lancamento.id, agora: agora() }));
assert.deepStrictEqual(marcas('M3'), ['D-01-01-01:5 📦'], 'o mover desfeito também');

/* tirar peça pela separação (docs/NORTE-WMS.md, passos 1+2) abre a caixa: a marca sai — mesmo que quem chama mande ela */
def('E-01-01-01', 'M4', 10, true);
ok(e.separar({ endereco: 'E-01-01-01', sku: 'M4', qtd: 1, quem: 'adriano', agora: agora(), master: true }));
assert.deepStrictEqual(marcas('M4'), ['E-01-01-01:9'], 'a separação abriu a caixa');

/* ═══ 05/12 (passo 3b) — QUANTAS PEÇAS EM CADA CAIXA (o dono: "melhor o estoquista confirmar na contagem. Cadastra uma vez";
   "vai q de um lote pra outro muda") ═══ */
const pcDe = (sku) => e.caixaDe(sku).por_caixa;
const comPc = (end, sku, qtd, pc, quem) => e.definir({ endereco: end, sku, qtd, quem: quem || 'adriano', agora: agora(), master: true, por_caixa: pc });
const marcasPc = (sku) => e.ondeEsta(sku).locais.map((l) => l.endereco + ':' + l.qtd + (l.master ? ' 📦' + (l.por_caixa ? l.por_caixa : '') : ''));
/* fica no item (as caixas daquela posição) e vira a última conhecida do produto */
r = ok(comPc('F-01-01-01', 'C1', 30, '10'));
assert.deepStrictEqual([r.item.por_caixa, item('F-01-01-01', 'C1').por_caixa, marcasPc('C1'), pcDe('c1'), e.caixaDe('nunca').por_caixa], [10, 10, ['F-01-01-01:30 📦10'], 10, null]);
/* o total que não fecha em caixas inteiras, e a quantidade por caixa torta: recusados, nada muda */
r = comPc('F-01-01-01', 'C1', 25, 10);
assert.deepStrictEqual([r.ok, r.erro, marcasPc('C1')], [false, '25 peças não fecham caixas de 10 (2 caixa(s) e 5 a mais) — quantidade inválida pra 📦 caixa master fechada: confira, ou conte sem a marca', ['F-01-01-01:30 📦10']]);
for (const torto of [1, 0, -2, 2.5, 'x', '10000', 10000, {}]) {
  r = comPc('F-01-01-01', 'C1', 30, torto);
  assert.deepStrictEqual([r.ok, r.erro], [false, 'peças por caixa inválida (número inteiro de 2 a 9999)'], JSON.stringify(torto));
}
assert.deepStrictEqual([marcasPc('C1'), pcDe('C1')], [['F-01-01-01:30 📦10'], 10], 'nada mudou');
/* sem ela, a marca vale como antes (a contagem de antes deste passo); sem a marca, ou com 0, ela não entra */
ok(e.definir({ endereco: 'F-01-01-02', sku: 'C1', qtd: 7, quem: 'adriano', agora: agora(), master: true }));
ok(e.definir({ endereco: 'F-01-01-03', sku: 'C1', qtd: 6, quem: 'adriano', agora: agora(), por_caixa: 3 }));
ok(comPc('F-01-01-04', 'C1', 0, 12));
assert.deepStrictEqual([marcasPc('C1'), pcDe('C1')], [['F-01-01-01:30 📦10', 'F-01-01-02:7 📦', 'F-01-01-03:6'], 10], 'só com a marca e com peça');
/* o lote novo com outra caixa: a posição dele com a dela, a última conhecida passa a ser a nova; o ↩️ Desfazer devolve a de antes */
r = ok(comPc('F-02-01-01', 'C1', 24, 12));
assert.deepStrictEqual([marcasPc('C1').filter((x) => /F-0[12]-01-01/.test(x)), pcDe('C1')], [['F-01-01-01:30 📦10', 'F-02-01-01:24 📦12'], 12]);
ok(e.desfazer({ quem: 'adriano', id: r.lancamento.id, agora: agora() }));
assert.strictEqual(pcDe('C1'), 10, 'desfeito: a de antes');
r = ok(comPc('G-01-01-01', 'C2', 8, 4));
ok(e.desfazer({ quem: 'adriano', id: r.lancamento.id, agora: agora() }));
assert.strictEqual(pcDe('C2'), null, 'desfeita a primeira: nenhuma conhecida');
/* o ➡️ Mover: caixas inteiras levam a marca com a quantidade por caixa; a parte de uma caixa, não — e a origem que ficou com
   caixa aberta perde; no destino que tinha o produto, só com a mesma quantidade por caixa */
mov('F-01-01-01', 'H-01-01-01', 'C1', 10);
assert.deepStrictEqual(marcasPc('C1').filter((x) => /^[FH]-01-01-01/.test(x)), ['F-01-01-01:20 📦10', 'H-01-01-01:10 📦10'], 'uma caixa inteira');
mov('F-01-01-01', 'H-01-01-02', 'C1', 5);
assert.deepStrictEqual(marcasPc('C1').filter((x) => /^(F-01-01-01|H-01-01-0[12])/.test(x)), ['F-01-01-01:15', 'H-01-01-01:10 📦10', 'H-01-01-02:5'], 'meia caixa: nem o destino nem a origem são caixa fechada');
mov('H-01-01-01', 'F-02-01-01', 'C1', 10);
assert.deepStrictEqual(marcasPc('C1').filter((x) => /^F-02-01-01/.test(x)), ['F-02-01-01:10 📦10'], 'pro destino sem o produto (o desfeito acima)');
ok(comPc('H-02-01-01', 'C1', 24, 12));
/* 21/12 (auditoria do Codex A006) caixas de 10 com caixas de 12: RECUSADO, nas duas direções (antes: a junção virava 34 peças soltas
   e a tarefa de medir sumia) — cada capacidade numa posição */
{ const ant = marcasPc('C1').filter((x) => /^(F|H)-02-01-01/.test(x));
  let rr = e.mover({ de: 'F-02-01-01', para: 'H-02-01-01', sku: 'C1', qtd: 10, quem: 'adriano', agora: agora() });
  assert.deepStrictEqual([rr.ok, rr.erro], [false, 'em H-02-01-01 a 📦 caixa master deste produto tem 12 peças por caixa (a de F-02-01-01: 10 peças por caixa) — cada capacidade numa posição: leve pra outra, ou dê código às caixas (🔖)'], 'caixas de 10 com caixas de 12: recusado');
  rr = e.mover({ de: 'H-02-01-01', para: 'F-02-01-01', sku: 'C1', qtd: 12, quem: 'adriano', agora: agora() });
  assert.deepStrictEqual([rr.ok, rr.erro], [false, 'em F-02-01-01 a 📦 caixa master deste produto tem 10 peças por caixa (a de H-02-01-01: 12 peças por caixa) — cada capacidade numa posição: leve pra outra, ou dê código às caixas (🔖)'], 'e na outra direção');
  assert.deepStrictEqual(marcasPc('C1').filter((x) => /^(F|H)-02-01-01/.test(x)), ant, 'nada mudou'); }
ok(comPc('H-03-01-01', 'C3', 20, 5)); ok(comPc('H-03-01-02', 'C3', 5, 5));
mov('H-03-01-01', 'H-03-01-02', 'C3', 10);
assert.deepStrictEqual(marcasPc('C3'), ['H-03-01-01:10 📦5', 'H-03-01-02:15 📦5'], 'com a mesma quantidade por caixa: continua');
/* a separação abriu a caixa: a marca e as peças por caixa saem */
ok(e.separar({ endereco: 'H-03-01-01', sku: 'C3', qtd: 1, quem: 'adriano', agora: agora() }));
assert.deepStrictEqual([marcasPc('C3')[0], 'por_caixa' in item('H-03-01-01', 'C3'), pcDe('C3')], ['H-03-01-01:9', false, 5], 'a última conhecida do produto continua');

/* ═══ 05/12 (passo 3b) — A RESPOSTA OBRIGATÓRIA: o "não" continua na separação e no Mover; a caixa aberta vira "não"; o sim que
   ficou com caixas inteiras continua; com uma pendente, fica pendente ═══ */
const resp = (end, sku) => { const it = item(end, sku); return it ? ('master' in it ? (it.master ? 'sim' : 'não') : 'pendente') + (it.por_caixa ? '/' + it.por_caixa : '') : 'nada'; };
def('J-01-01-01', 'R1', 6, false);
ok(e.separar({ endereco: 'J-01-01-01', sku: 'R1', qtd: 1, quem: 'adriano', agora: agora() }));
assert.strictEqual(resp('J-01-01-01', 'R1'), 'não', 'a separação mantém o não');
ok(comPc('J-01-01-02', 'R1', 30, 10));
ok(e.separar({ endereco: 'J-01-01-02', sku: 'R1', qtd: 10, quem: 'adriano', agora: agora() }));
assert.strictEqual(resp('J-01-01-02', 'R1'), 'sim/10', 'saiu uma caixa inteira: continua sim, com as peças por caixa');
ok(e.separar({ endereco: 'J-01-01-02', sku: 'R1', qtd: 3, quem: 'adriano', agora: agora() }));
assert.deepStrictEqual([resp('J-01-01-02', 'R1'), pcDe('R1')], ['não', 10], 'abriu uma caixa: não (a última conhecida do produto continua)');
ok(comPc('J-01-01-03', 'R2', 20, 10)); ok(comPc('J-01-01-04', 'R2', 24, 12));
ok(e.separar({ endereco: 'J-01-01-03', sku: 'R2', qtd: 10, quem: 'adriano', agora: agora() }));
assert.strictEqual(pcDe('R2'), 12, 'a separação não muda a última conhecida do produto (a da posição é de outro lote)');
def('J-01-01-05', 'R1', 4);
ok(e.separar({ endereco: 'J-01-01-05', sku: 'R1', qtd: 1, quem: 'adriano', agora: agora() }));
assert.strictEqual(resp('J-01-01-05', 'R1'), 'pendente', 'a pendente continua pendente');
/* o Mover: o não vai pro destino sem o produto e junta com outro não; com uma pendente, fica pendente; a origem que abriu caixa
   vira não */
mov('J-01-01-01', 'J-02-01-01', 'R1', 2);
assert.deepStrictEqual([resp('J-01-01-01', 'R1'), resp('J-02-01-01', 'R1')], ['não', 'não'], 'não → vazio');
mov('J-01-01-01', 'J-02-01-01', 'R1', 1);
assert.strictEqual(resp('J-02-01-01', 'R1'), 'não', 'não com não');
mov('J-01-01-01', 'J-01-01-05', 'R1', 1);
assert.strictEqual(resp('J-01-01-05', 'R1'), 'pendente', 'não com pendente: pendente');
mov('J-01-01-05', 'J-02-01-02', 'R1', 1);
assert.strictEqual(resp('J-02-01-02', 'R1'), 'pendente', 'pendente → vazio: pendente');
ok(comPc('J-02-01-03', 'R3', 20, 10));
mov('J-02-01-03', 'J-02-01-04', 'R3', 4);
assert.deepStrictEqual([resp('J-02-01-03', 'R3'), resp('J-02-01-04', 'R3')], ['não', 'não'], 'meia caixa: os dois lados são não');

console.log('ok — 📦 caixa master fechada: a marca fica no item contado (só true), contar de novo sem ela tira, o 0 não guarda; o Mover leva pro destino sem o produto e só junta master com master; o Desfazer devolve; quantas peças em cada caixa (no item e a última conhecida do produto, o total em caixas inteiras, o Mover só com caixas inteiras, o Desfazer devolve a de antes); a resposta obrigatória (o não fica, na separação e no Mover; a caixa aberta vira não; a pendente fica pendente)');
