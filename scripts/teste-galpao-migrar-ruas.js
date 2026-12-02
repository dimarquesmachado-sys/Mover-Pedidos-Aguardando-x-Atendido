'use strict';
/* 02/12 (PR #1084, Codex P1) — A TROCA ÚNICA DOS ENDEREÇOS DAS RUAS L/M/N: a contagem e o cadastro já salvos acompanham as
   estantes (L-01…06 → M, M → N, L-08 → L-03, L-10 → L-05). Prova, com as peças de produção (lib/galpao-estoque,
   lib/galpao-enderecos, lib/galpao-migrar-ruas): troca todas ao mesmo tempo sem colisão; leva o desfazer pendente, o "não
   está aqui", o "contado zero" e o registro curto; roda UMA vez (o selo); arquivo novo não é trocado; colisão não troca nada. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-mig-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const M = require('../lib/galpao-migrar-ruas');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } });
const it = (qtd) => ({ sku: 'X', qtd });
const chaves = (arq) => Object.keys(JSON.parse(fs.readFileSync(arq, 'utf8')).itens).sort();

/* a troca de nome */
assert.strictEqual(M.novoCodigo('L-02-03-01'), 'M-02-03-01');
assert.strictEqual(M.novoCodigo('M-06-01-01'), 'N-06-01-01');
assert.strictEqual(M.novoCodigo('L-08-02-01'), 'L-03-02-01');
assert.strictEqual(M.novoCodigo('L-10-04-01'), 'L-05-04-01');
assert.strictEqual(M.novoCodigo('K-01-01-01'), 'K-01-01-01', 'outra rua não muda');
assert.strictEqual(M.novoCodigo('L-07-01-01'), 'L-07-01-01', 'prédio fora da troca não muda');

/* a contagem já salva */
const arq = path.join(tmp, 'galpao-estoque.json');
fs.writeFileSync(arq, JSON.stringify({
  itens: { 'L-01-01-01': { X: it(1) }, 'M-01-01-01': { X: it(2) }, 'L-08-01-01': { X: it(3) }, 'K-01-01-01': { X: it(4) } },
  mov: [{ tipo: 'contagem', endereco: 'M-01-01-01', sku: 'X', de: 0, para: 2, quando: '2026-12-01T10:00:00Z' },
    { tipo: 'mover', de: 'L-01-01-01', para: 'M-01-01-01', sku: 'X', qtd: 1, quando: '2026-12-01T10:00:00Z' }],
  zerados: { Y: { sku: 'Y', em: 'L-02-01-01' } },
  refZero: { Y: [{ endereco: 'L-02-01-01', id: 'a' }] },
  desfaz: { ana: { chave: 'X', celulas: [{ endereco: 'M-01-01-01', antes: null, depois: 2 }, { endereco: 'L-08-01-01', antes: it(3), depois: 3 }] } },
}));
const est = GE.criar({ arquivo: arq });
assert.ok(est.doEndereco('N-01-01-01'), 'lê (e troca)');
const d = JSON.parse(fs.readFileSync(arq, 'utf8'));
assert.deepStrictEqual(Object.keys(d.itens).sort(), ['K-01-01-01', 'L-03-01-01', 'M-01-01-01', 'N-01-01-01']);
assert.strictEqual(d.itens['M-01-01-01'].X.qtd, 1, 'a L-01 de antes virou M-01');
assert.strictEqual(d.itens['N-01-01-01'].X.qtd, 2, 'a M-01 de antes virou N-01');
assert.strictEqual(d.itens['L-03-01-01'].X.qtd, 3, 'a L-08 de antes virou L-03');
assert.strictEqual(d.itens['K-01-01-01'].X.qtd, 4);
assert.strictEqual(d.mov[0].endereco, 'N-01-01-01');
assert.strictEqual(d.mov[0].de, 0, 'na contagem, de/para são quantidades — não se mexe');
assert.strictEqual(d.mov[1].de, 'M-01-01-01'); assert.strictEqual(d.mov[1].para, 'N-01-01-01');
assert.strictEqual(d.zerados.Y.em, 'M-02-01-01'); assert.strictEqual(d.refZero.Y[0].endereco, 'M-02-01-01');
assert.deepStrictEqual(d.desfaz.ana.celulas.map((c) => c.endereco), ['N-01-01-01', 'L-03-01-01'], 'o desfazer pendente acompanha');
assert.ok(d.migracoes[M.SELO], 'o selo');
/* roda UMA vez: ler de novo não troca (senão a M viraria N) */
GE.criar({ arquivo: arq }).doEndereco('M-01-01-01');
assert.deepStrictEqual(chaves(arq), ['K-01-01-01', 'L-03-01-01', 'M-01-01-01', 'N-01-01-01'], 'segunda leitura não troca de novo');
/* contagem nova, depois da troca, tem nome novo e fica */
assert.ok(est.definir({ endereco: 'N-02-01-01', sku: 'Z', qtd: 5, quem: 'ana' }).ok);
assert.ok(chaves(arq).includes('N-02-01-01'), 'N-02 novo continua N-02');
/* arquivo que não existia nasce selado: a 1ª contagem em nome novo não é trocada */
const arq2 = path.join(tmp, 'outra', 'galpao-estoque.json');
const est2 = GE.criar({ arquivo: arq2 });
assert.ok(est2.definir({ endereco: 'M-01-01-01', sku: 'Z', qtd: 1, quem: 'ana' }).ok);
est2.doEndereco('M-01-01-01');
assert.deepStrictEqual(chaves(arq2), ['M-01-01-01'], 'arquivo novo não é trocado');

/* tudo ao mesmo tempo: L-03 sai pra M-03 e o L-08 entra no L-03 — sem colisão */
const junto = { itens: { 'L-03-01-01': { X: it(1) }, 'L-08-01-01': { X: it(2) } }, mov: [] };
assert.ok(M.migrarEstoque(junto).ok);
assert.strictEqual(junto.itens['M-03-01-01'].X.qtd, 1); assert.strictEqual(junto.itens['L-03-01-01'].X.qtd, 2);
/* colisão de verdade: um N-01 que já existe (não é de ninguém na troca) e o M-01 que iria pra lá → nada muda */
const arq3 = path.join(tmp, 'colide.json');
const colide = { itens: { 'M-01-01-01': { X: it(1) }, 'N-01-01-01': { X: it(9) } }, mov: [], zerados: {}, refZero: {}, desfaz: {} };
fs.writeFileSync(arq3, JSON.stringify(colide));
const erroAntes = console.error; console.error = () => {};
GE.criar({ arquivo: arq3 }).doEndereco('M-01-01-01');
console.error = erroAntes;
assert.deepStrictEqual(JSON.parse(fs.readFileSync(arq3, 'utf8')), colide, 'colisão: o arquivo não é tocado');
assert.strictEqual(M.migrarEstoque(JSON.parse(JSON.stringify(colide))).ok, false);
assert.ok(!GE.criar({ arquivo: arq3 }).definir({ endereco: 'K-01-01-01', sku: 'Z', qtd: 1, quem: 'ana' }).ok, 'e não deixa gravar por cima');

/* o cadastro de endereços */
const cad = process.env.GALPAO_ENDERECOS_FILE;
const x = (c, r, p) => ({ codigo: c, rua: r, predio: p, nivel: 1, apto: 1, tipo: 'estante' });
fs.writeFileSync(cad, JSON.stringify({ enderecos: { 'L-01-01-01': x('L-01-01-01', 'L', 1), 'M-01-01-01': x('M-01-01-01', 'M', 1), 'L-08-01-01': x('L-08-01-01', 'L', 8) } }));
assert.deepStrictEqual(G.listar().enderecos.map((e) => e.codigo), ['L-03-01-01', 'M-01-01-01', 'N-01-01-01']);
const n1 = G.buscar('N-01-01-01').endereco;
assert.ok(n1 && n1.rua === 'N' && n1.predio === 1, 'rua e prédio acompanham o código');
assert.strictEqual(G.buscar('L-03-01-01').endereco.predio, 3);
assert.strictEqual(G.listar().enderecos.length, 3, 'segunda leitura não troca de novo');
/* cadastro novo nasce selado */
fs.rmSync(cad);
assert.ok(G.registrar([{ codigo: 'M-01-01-01', tipo: 'estante' }], 'ana').ok);
assert.deepStrictEqual(G.listar().enderecos.map((e) => e.codigo), ['M-01-01-01']);
console.log('✅ teste-galpao-migrar-ruas: a troca das ruas L/M/N acompanha a contagem, o desfazer e o cadastro, uma vez só');
