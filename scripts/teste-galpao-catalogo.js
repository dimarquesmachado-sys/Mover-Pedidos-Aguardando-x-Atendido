'use strict';
/* 12/12 — A TABELA DO BLING GUARDADA (lib/galpao-catalogo). O dono: "Mas vc percebe o qto de dados eu mandei? Peso, medidas,
   preco de custo, identificador no Bling, sku, fornecedor, ean, vc ja nao consegue usar esses dados? Nao limite a tabela".
   Prova, com a peça de produção:
     A  as colunas que ficam (todas menos os 4 textos longos) e a do .csv do Bling (o fixture com o cabeçalho de verdade): por ID,
        o valor como o Bling escreveu (sem o TAB do código e do EAN, o vazio null), o sem ID e o repetido contados;
     B  a junta: a planilha mais velha não apaga a mais nova; a mais nova troca; a coluna que a planilha não tem fica como estava;
        a coluna nova entra no fim; o .xls (o ID e o número como número) e os textos longos que nunca ficam;
     C  ler (guardado enquanto o arquivo não muda), estado e produto (pelo ID, pelo código sem diferença de maiúscula);
     D  o que não grava: sem pasta, sem cabeçalho, sem hora, o arquivo torto (nada muda), o disco que falha. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const CAT = require('../lib/galpao-catalogo');
const CSV = require('../lib/planilha-csv');
const XLS = require('../lib/planilha-xls');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gcat-'));
const T1 = Date.UTC(2026, 11, 12, 13, 31, 5), T0 = T1 - 3600e3, T2 = T1 + 3600e3;

/* ═══ A ═══ */
assert.deepStrictEqual([CAT.colunasGuardadas(['Exportação de produtos']), CAT.colunasGuardadas(['7', 'A'])], [null, null], 'só o cabeçalho');
assert.deepStrictEqual(CAT.colunasGuardadas(['ID', 'Código', 'Descrição Curta', ' Observações ', '', 'Peso bruto (Kg)', 'DESCRICAO COMPLEMENTAR', 'Informações Adicionais', 'Marca']), [0, 1, 5, 8], 'todas menos os textos longos (e a sem nome)');
const FIX = fs.readFileSync(path.join(raiz, 'scripts', 'fixtures', 'planilha-csv', 'produtos-bling-teste.csv'));
const lido = CSV.ler(FIX, { colunas: CAT.colunasGuardadas });
assert.ok(lido.ok && lido.linhas[0].length === 55, 'do .csv do Bling ficam 55 das 59 colunas: ' + (lido.linhas && lido.linhas[0].length));
const dA = path.join(tmp, 'a');
let r = CAT.importar(dA, lido.linhas, { quando: T1, quem: 'Diego', arquivo: 'produtos_2026-12-12-10-31-05.csv' });
assert.deepStrictEqual(r, { ok: true, produtos: 7, gravados: 7, mais_novos: 0, sem_id: 0, repetidos: 0, colunas: 55, total: 7 }, 'o .csv: os 7 produtos pelo ID (o sem código e o de código repetido também — a tabela é por ID)');
let p = CAT.produto(dA, '7795835984');
assert.deepStrictEqual([p.ok, p.produto.ID, p.produto['Código'], p.produto['Peso bruto (Kg)'], p.produto['Descrição'], p.exportada_em],
  [true, '7795835984', '445', '20,500', 'Martelete Demolidor 220v 85 Joules', '2026-12-12T13:31:05.000Z'], 'pelo ID: o valor como o Bling escreveu, sem o TAB do código');
assert.ok(!('Observações' in p.produto) && !('Descrição Curta' in p.produto), 'os textos longos não ficam');
assert.strictEqual(CAT.produto(dA, '252').produto['GTIN/EAN'], '7896777978337', 'pelo código; o EAN sem o TAB da frente');
assert.ok(!('Peso líquido (Kg)' in CAT.produto(dA, 'disc3prato').produto), 'o vazio não aparece (é null na tabela)');
assert.strictEqual(CAT.produto(dA, 'DISC3PRATO').produto.ID, '16749017663', 'o código sem diferença de maiúscula');
const guardada = JSON.parse(fs.readFileSync(path.join(dA, CAT.ARQUIVO), 'utf8'));
assert.deepStrictEqual([guardada.colunas.length, guardada.produtos['16749017663'].v.length, guardada.produtos['16749017663'].v[17], guardada.planilha.arquivo, guardada.planilha.quem, guardada.planilha.exportada_em],
  [55, 55, null, 'produtos_2026-12-12-10-31-05.csv', 'Diego', '2026-12-12T13:31:05.000Z'], 'no arquivo: as colunas, um valor por coluna (o vazio null) e de qual planilha');
r = CAT.importar(dA, [['ID', 'Código'], ['', 'SEM-ID'], ['5', 'A'], ['5.0', 'B'], [], [null, '  ']], { quando: T1 });
assert.deepStrictEqual([r.produtos, r.gravados, r.sem_id, r.repetidos], [3, 1, 1, 1], 'o sem ID e o ID repetido (5 e 5.0) contados; a linha vazia não é produto');

/* ═══ B — a junta ═══ */
const dB = path.join(tmp, 'b');
CAT.importar(dB, [['ID', 'Código', 'Preço de custo', 'Marca'], ['10', 'X', '1,5', 'KaQi'], ['11', 'Y', '2,5', 'KaQi']], { quando: T1 });
r = CAT.importar(dB, [['ID', 'Código', 'Preço de custo'], ['10', 'X-VELHO', '9,9']], { quando: T0 });
assert.deepStrictEqual([r.gravados, r.mais_novos, CAT.produto(dB, '10').produto['Código']], [0, 1, 'X'], 'a planilha mais velha não apaga a mais nova');
r = CAT.importar(dB, [['ID', 'Código', 'Preço de custo', 'Fornecedor'], ['10', 'X', '', 'Zhejiang']], { quando: T2 });
assert.deepStrictEqual([r.gravados, CAT.produto(dB, '10').produto], [1, { ID: '10', 'Código': 'X', Marca: 'KaQi' }],
  'a mais nova troca (o custo que ficou vazio no Bling fica vazio); a coluna que ela não tem (Marca) fica');
{ const t = CAT.ler(dB), j = t.colunas.indexOf('Fornecedor');
  assert.deepStrictEqual([j, t.produtos['10'].v[j]], [4, 'Zhejiang'], 'a coluna nova (Fornecedor) entra na tabela — mas não sai pela consulta (pode ser o nome de uma pessoa)'); }
assert.deepStrictEqual([CAT.produto(dB, '11').produto, JSON.parse(fs.readFileSync(path.join(dB, CAT.ARQUIVO), 'utf8')).produtos['11'].v],
  [{ ID: '11', 'Código': 'Y', 'Preço de custo': '2,5', Marca: 'KaQi' }, ['11', 'Y', '2,5', 'KaQi']], 'o produto que a nova não tem fica inteiro (a coluna nova, que ele não tem, fica de fora — é null pra quem lê)');
const xls = XLS.ler(fs.readFileSync(path.join(raiz, 'scripts', 'fixtures', 'planilha-xls', 'produtos-bling-teste.xls')));
r = CAT.importar(dB, xls.linhas.map((l, i) => (i ? l.concat(['<p>descrição longa</p>']) : l.concat(['Descrição Curta']))), { quando: T2 });
assert.deepStrictEqual([r.ok, r.colunas, CAT.produto(dB, '16359577690').produto], [true, 11, { ID: '16359577690', 'Código': 'LIXA-120', 'Descrição': 'Lixa d’água grão 120 — caixa', Unidade: 'UN', 'Peso líquido (Kg)': '0,450', 'Peso bruto (Kg)': '0,500', 'GTIN/EAN': '7890000000001', 'Situação': 'Ativo' }],
  'o .xls: o ID número vira o texto; a coluna com o mesmo nome junta; o texto longo não fica, nem do .xls');

/* ═══ C — ler, estado ═══ */
const l1 = CAT.ler(dB), l2 = CAT.ler(dB);
assert.ok(l1.ok && l1 === l2, 'guardado na memória enquanto o arquivo não muda');
CAT.importar(dB, [['ID', 'Código'], ['12', 'Z']], { quando: T2 });
assert.ok(CAT.ler(dB) !== l1 && CAT.ler(dB).produtos['12'], 'o arquivo trocado: lê de novo');
const e = CAT.estado(dB);
assert.deepStrictEqual([e.ok, e.produtos, e.colunas, e.planilha.produtos], [true, 9, 11, 1], 'o estado (10, 11, os 6 do .xls e o 12): quantos produtos e colunas, e a última planilha');
assert.deepStrictEqual(CAT.estado(path.join(tmp, 'nada')), { ok: true, produtos: 0, colunas: 0, planilha: null }, 'sem arquivo: a tabela vazia');
assert.deepStrictEqual([CAT.produto(dB, 'NAO-EXISTE'), CAT.produto(dB, '999'), CAT.produto(dB, '  ')], [{ ok: true, produto: null }, { ok: true, produto: null }, { ok: true, produto: null }], 'o que não está');

/* ═══ D — o que não grava ═══ */
assert.deepStrictEqual(CAT.importar(null, [['ID', 'Código']], { quando: T1 }), { ok: false, erro: 'a pasta da empresa não está montada — a tabela não foi guardada' });
assert.deepStrictEqual(CAT.importar(dB, [['SKU', 'Peso']], { quando: T1 }), { ok: false, erro: 'não achei o cabeçalho (as colunas "ID" e "Código") — a tabela não foi guardada' });
assert.deepStrictEqual(CAT.importar(dB, [['ID', 'Código']], {}), { ok: false, erro: 'não sei a hora da planilha — a tabela não foi guardada' });
assert.deepStrictEqual(CAT.importar(dB, 'x', { quando: T1 }), { ok: false, erro: 'a planilha não veio' });
const dD = path.join(tmp, 'd'); fs.mkdirSync(dD); fs.writeFileSync(path.join(dD, CAT.ARQUIVO), '{torto');
assert.deepStrictEqual(CAT.importar(dD, [['ID', 'Código'], ['1', 'A']], { quando: T1 }), { ok: false, erro: 'não consegui ler a tabela guardada (galpao-catalogo.json) — nada foi gravado nela' });
assert.strictEqual(fs.readFileSync(path.join(dD, CAT.ARQUIVO), 'utf8'), '{torto', 'o arquivo torto fica como estava (nunca vira uma tabela vazia por cima)');
assert.deepStrictEqual([CAT.ler(dD), CAT.estado(dD), CAT.produto(dD, '1')], [{ ok: false, erro: 'não consegui ler a tabela guardada' }, { ok: false, erro: 'não consegui ler a tabela guardada' }, { ok: false, erro: 'não consegui ler a tabela guardada' }], 'o torto: o erro dito');
fs.writeFileSync(path.join(dD, CAT.ARQUIVO), JSON.stringify({ colunas: [], produtos: [] }));
assert.strictEqual(CAT.importar(dD, [['ID', 'Código'], ['1', 'A']], { quando: T1 }).ok, false, 'produtos que não é objeto: não lê');
const dE = path.join(tmp, 'e'); fs.writeFileSync(dE, 'sou um arquivo');
assert.ok(/^não consegui ler a tabela guardada|^não consegui gravar a tabela/.test(CAT.importar(path.join(dE, 'sub'), [['ID', 'Código'], ['1', 'A']], { quando: T1 }).erro), 'o disco que falha: o erro dito');
assert.deepStrictEqual(CAT.ler(null), { ok: false, erro: 'a pasta da empresa não está montada' });

fs.rmSync(tmp, { recursive: true, force: true });
console.log('ok — a tabela do Bling guardada: todas as colunas menos os textos longos, por ID, o valor como o Bling escreveu (sem o TAB); a junta (a mais velha não apaga, a mais nova troca, a coluna que falta fica, a nova entra); o .xls; ler/estado/produto (pelo ID e pelo código); o que não grava diz o quê');
