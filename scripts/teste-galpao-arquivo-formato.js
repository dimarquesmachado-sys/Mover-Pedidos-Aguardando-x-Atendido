'use strict';
/* scripts/teste-galpao-arquivo-formato.js — O ARQUIVO FORA DO FORMATO NÃO RECEBE GRAVAÇÃO (21/12/2026 — auditoria do Codex A007:
   "cadastro e contagem confirmam gravações que desaparecem na releitura"). O Codex: "O teste de tipo aceita um array onde o arquivo
   exige um mapa por endereço. A atribuição por código alfanumérico funciona em memória, mas o JSON do array omite essas propriedades.
   O cadastro de endereços também trata certos objetos sem a coleção esperada como cadastro novo." O teste dele: "Iniciei dois
   arquivos sintéticos com {"enderecos":[]} e {"itens":[],"mov":[]}. O primeiro confirmou um novo endereço e depois devolveu endereço
   nulo. O segundo confirmou contagem de quatro e depois informou total zero." O aceite: "Validar os mapas antes de alterar o arquivo
   e recusar conteúdo incompatível. Reservar inicialização vazia para arquivo realmente novo. Repetir com array, nulo e coleção
   ausente. Qualquer falha preserva os bytes anteriores e não produz recibo de sucesso."
   Com o código de produção: lib/galpao-enderecos (registrar, listar, conferir) e lib/galpao-estoque (definir, doEndereco). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-formato-'));
const arqEnd = path.join(dir, 'enderecos.json');
process.env.GALPAO_ENDERECOS_FILE = arqEnd;
const End = require('../lib/galpao-enderecos');
const GEst = require('../lib/galpao-estoque');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* ═══ o CADASTRO de endereços ═══ */
const novo = [{ codigo: 'A-01-01-01', tipo: 'palete' }];
for (const [nome, conteudo] of [['a lista no lugar do mapa (o caso do Codex)', '{"enderecos":[]}'], ['o nulo', '{"enderecos":null}'], ['a coleção ausente', '{"outra":1}'],
  ['o arquivo que é uma lista', '[]'], ['o arquivo nulo', 'null'], ['a coleção de outro tipo', '{"enderecos":"x"}']]) {
  fs.writeFileSync(arqEnd, conteudo);
  const r = End.registrar(novo, 'lucas', Date.UTC(2026, 11, 21));
  assert.deepStrictEqual([r.ok, r.erro, fs.readFileSync(arqEnd, 'utf8')], [false, 'não consegui ler o cadastro de endereços — nada foi gravado', conteudo], 'Codex A007, cadastro — ' + nome + ': recusado, sem recibo, os bytes de antes');
  assert.deepStrictEqual([End.listar().ok, End.conferir(novo).ok], [false, false], nome + ': a lista e a prévia dizem que não leu (nunca "nenhum endereço")');
}
/* o arquivo realmente NOVO (não existe): nasce vazio e grava — e a releitura acha */
fs.rmSync(arqEnd);
assert.deepStrictEqual(End.registrar(novo, 'lucas', Date.UTC(2026, 11, 21)), { ok: true, novos: 1, ja: 0 });
assert.deepStrictEqual(End.listar().enderecos.map((e) => e.codigo), ['A-01-01-01'], 'o novo de verdade: gravou e a releitura acha');
/* o mapa de sempre: grava */
assert.deepStrictEqual(End.registrar([{ codigo: 'A-01-01-02', tipo: 'palete' }], 'lucas').novos, 1);
assert.deepStrictEqual(End.listar().enderecos.map((e) => e.codigo), ['A-01-01-01', 'A-01-01-02']);

/* ═══ a CONTAGEM do galpão ═══ */
const arqE = path.join(dir, 'estoque.json');
const e = GEst.criar({ arquivo: arqE });
const contar = () => e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 4, quem: 'lucas', agora: Date.UTC(2026, 11, 21, 12) });
for (const [nome, conteudo] of [['os itens como lista (o caso do Codex)', '{"itens":[],"mov":[]}'], ['os itens nulos', '{"itens":null,"mov":[]}'], ['os itens ausentes', '{"mov":[]}'],
  ['o mov ausente', '{"itens":{}}'], ['a posição como lista', '{"itens":{"A-01-01-01":[]},"mov":[]}'], ['a posição nula', '{"itens":{"A-01-01-01":null},"mov":[]}'],
  ['o "contado zero" como lista', '{"itens":{},"mov":[],"zerados":[]}'], ['as peças por caixa nulas', '{"itens":{},"mov":[],"caixas":null}'], ['o desfazer como texto', '{"itens":{},"mov":[],"desfaz":"x"}'],
  ['as caixas com código como lista', '{"itens":{},"mov":[],"lpn":[]}'], ['a referência como lista', '{"itens":{},"mov":[],"refZero":[]}'], ['a recontagem como número', '{"itens":{},"mov":[],"recontado":1}'],
  ['o arquivo que é uma lista', '[]']]) {
  fs.writeFileSync(arqE, conteudo);
  const r = contar();
  assert.deepStrictEqual([r.ok, fs.readFileSync(arqE, 'utf8')], [false, conteudo], 'Codex A007, contagem — ' + nome + ': recusado, sem recibo, os bytes de antes (' + r.erro + ')');
  assert.strictEqual(e.doEndereco('A-01-01-01').ok, false, nome + ': a leitura diz que não leu (nunca "nada aqui")');
}
/* o arquivo de ANTES das coleções que vieram depois (sem elas): nasce cada uma vazia, como sempre — e a releitura acha */
fs.writeFileSync(arqE, '{"itens":{},"mov":[]}');
assert.strictEqual(contar().ok, true, 'o arquivo de antes: grava');
assert.deepStrictEqual(e.doEndereco('A-01-01-01').itens.map((x) => [x.sku, x.qtd]), [['P1', 4]], 'e a releitura acha os 4');
/* o arquivo NOVO (não existe): grava */
fs.rmSync(arqE);
assert.strictEqual(contar().ok, true);
assert.deepStrictEqual(e.doEndereco('A-01-01-01').itens.map((x) => [x.sku, x.qtd]), [['P1', 4]], 'o novo de verdade: gravou e a releitura acha');
_fim = true;
console.log('ok — o arquivo fora do formato não recebe gravação (Codex A007): o cadastro de endereços e a contagem com coleção em lista, nula, de outro tipo ou ausente são recusados sem recibo e com os bytes de antes; a leitura diz que não leu; só o arquivo que não existe (ou o de antes das coleções novas) nasce vazio');
