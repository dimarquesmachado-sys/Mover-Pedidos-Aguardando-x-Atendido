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
for (const torto of ['sim', 1, {}, false]) {
  def('A-01-01-02', 'M9', 1, torto);
  assert.strictEqual('master' in item('A-01-01-02', 'M9'), false, JSON.stringify(torto));
}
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
mov('C-01-01-01', 'B-01-01-02', 'M1', 3);
assert.deepStrictEqual(marcas('M1'), ['B-01-01-02:23', 'C-01-01-01:10'], 'solta numa master: também não');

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

console.log('ok — 📦 caixa master fechada: a marca fica no item contado (só true), contar de novo sem ela tira, o 0 não guarda; o Mover leva pro destino sem o produto e só junta master com master; o Desfazer devolve');
