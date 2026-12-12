'use strict';
/* 12/12 — LER A PLANILHA .csv DO BLING SEM BIBLIOTECA (lib/planilha-csv). O dono: "Pq nao ta deixando eu subir os csv?" …
   "Olha o modelo csv de mil em mil q o bling libera". Prova, com a peça de produção:
     A  um .csv no formato da exportação do Bling (scripts/fixtures/planilha-csv/produtos-bling-teste.csv — o cabeçalho de verdade
        das 59 colunas, os dados inventados): o BOM, `;`, tudo entre aspas, CRLF, a aspa dobrada (""), o `;` dentro das aspas, a
        quebra de linha dentro das Observações, o TAB do código — cada célula; e, pela galpao-pesos › daPlanilha, os produtos com
        o peso em kg (a vírgula, o ponto do milhar, o 0,00 e o vazio que não viram peso, o sem código, o repetido);
     B  o .csv que alguém salvou no Excel: sem aspas, em Windows-1252 (o "Código" com o ó de 1 byte), LF ou CR sozinho, o
        separador `,` ou TAB (o que mais aparece no cabeçalho), a última linha sem quebra, o vazio no fim da linha, a aspa no
        meio do texto (é texto);
     C  o que não vira planilha: o binário (tem byte zero), o cortado no meio das aspas, o vazio — com o erro dito; e o
        `pareceCsv` que separa o .xls (OLE) e o .xlsx (zip) do texto.
   O arquivo real do dono (12/12, 259 produtos, 59 colunas, 938 linhas no arquivo) foi conferido célula por célula contra o csv
   do Python fora do repositório (é o catálogo da empresa — não entra aqui). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../lib/planilha-csv');
const G = require('../lib/galpao-pesos');
const raiz = path.join(__dirname, '..');

/* ═══ A — o formato do Bling ═══ */
const FIX = fs.readFileSync(path.join(raiz, 'scripts', 'fixtures', 'planilha-csv', 'produtos-bling-teste.csv'));
assert.deepStrictEqual([FIX[0], FIX[1], FIX[2]], [0xEF, 0xBB, 0xBF], 'o fixture tem o BOM (como o do Bling)');
assert.strictEqual(C.pareceCsv(FIX), true);
let r = C.ler(FIX);
assert.ok(r.ok, JSON.stringify(r));
assert.strictEqual(r.separador, ';');
assert.strictEqual(r.linhas.length, 8, 'o cabeçalho e 7 produtos (as quebras dentro das Observações não são linhas)');
assert.ok(r.linhas.every((l) => l.length === 59), 'as 59 colunas em toda linha');
assert.deepStrictEqual(r.linhas[0].slice(0, 3).concat(r.linhas[0].slice(17, 19)), ['ID', 'Código', 'Descrição', 'Peso líquido (Kg)', 'Peso bruto (Kg)'], 'o cabeçalho sem o BOM');
assert.deepStrictEqual(r.linhas[1].slice(0, 3), ['3011963158', '252\t', 'Patins 32 e 33 Roller "Retrô" Tradicional'], 'a aspa dobrada é uma aspa; o TAB do código fica (a galpao-pesos tira)');
assert.deepStrictEqual([r.linhas[1][8], r.linhas[1][19]], [null, '\t7896777978337'], 'o vazio entre aspas é null');
assert.strictEqual(r.linhas[2][8], 'Ferramenta Intercambiável: Não\r\nAlimentação: Elétrica\r\n', 'a quebra de linha dentro das aspas fica no texto');
assert.strictEqual(r.linhas[3][2], 'Martelete Demolidor 110v; 85 Joules', 'o ; dentro das aspas é texto');
const pl = G.daPlanilha(r.linhas);
assert.deepStrictEqual(pl, { ok: true, linhas: 7, sem_codigo: 1, repetidos: 1, produtos: [
  { chave: '252', id: '3011963158', bruto: 3.1, liquido: 3.1 },
  { chave: '445', id: '7795835984', bruto: 20.5, liquido: 20.5 },
  { chave: '446', id: '7807153254', bruto: 21.25, liquido: null },
  { chave: 'DISC3PRATO', id: '16749017663', bruto: null, liquido: null },
  { chave: '162', id: '1584635891', bruto: 0.45, liquido: 1025.1 },
] }, 'os produtos com o peso em kg');

/* ═══ B — o .csv salvo no Excel ═══ */
const L = (t, enc) => { const x = C.ler(Buffer.from(t, enc || 'utf8')); assert.ok(x.ok, JSON.stringify(x)); return x; };
r = L('ID;Código;Peso bruto (Kg)\n1;A;0,5\n2;B;\n');
assert.deepStrictEqual(r.linhas, [['ID', 'Código', 'Peso bruto (Kg)'], ['1', 'A', '0,5'], ['2', 'B', null]], 'sem aspas, LF, o vazio no fim');
r = L('ID;C\xf3digo;Descri\xe7\xe3o\r\n7;X;P\xe1 \x96 a\r\n', 'latin1');
assert.deepStrictEqual(r.linhas, [['ID', 'Código', 'Descrição'], ['7', 'X', 'Pá – a']], 'o Windows-1252 do Excel (o – é o 0x96)');
r = L('ID,Código,Desc\r1,"A,1",x\r2,B,y');
assert.deepStrictEqual([r.separador, r.linhas], [',', [['ID', 'Código', 'Desc'], ['1', 'A,1', 'x'], ['2', 'B', 'y']]], 'a vírgula; o CR sozinho; a última sem quebra');
r = L('ID\tCódigo\tDesc\tObs;sim\n1\tA\tz\tw;x\n');
assert.deepStrictEqual([r.separador, r.linhas[1]], ['\t', ['1', 'A', 'z', 'w;x']], 'o TAB (o que mais aparece no cabeçalho, fora das aspas)');
r = L('"a;b;c",d\n');
assert.deepStrictEqual([r.separador, r.linhas], [',', [['a;b;c', 'd']]], 'o ; entre aspas no cabeçalho não conta, a , de fora conta');
r = L('ID;Código;Descrição\n1;A;lixa grãos 40, 60, 80, 100, 120, 150 e 180\n');
assert.deepStrictEqual([r.separador, r.linhas[1]], [';', ['1', 'A', 'lixa grãos 40, 60, 80, 100, 120, 150 e 180']], 'só o cabeçalho decide (o Excel não põe aspas na , de um .csv de ;)');
r = L('ID;Código\n1;meia 3" polegada;\n');
assert.deepStrictEqual(r.linhas[1], ['1', 'meia 3" polegada', null], 'a aspa no meio do texto é texto');
r = L('ID;Código\n"1";"A"x\n');
assert.deepStrictEqual(r.linhas[1], ['1', 'Ax'], 'o que vem depois de fechar as aspas fica');
assert.deepStrictEqual(L('ID;Código\n\n1;A\n').linhas, [['ID', 'Código'], [null], ['1', 'A']], 'a linha vazia é uma linha vazia (a galpao-pesos pula)');
assert.deepStrictEqual(L('"1";""\n').linhas, [['1', null]], 'o "" vazio no fim');
assert.deepStrictEqual(L('a;').linhas, [['a', null]], 'o ; no fim sem quebra');
assert.deepStrictEqual(L('a\n""').linhas, [['a'], [null]], 'o "" sozinho na última linha sem quebra é uma linha');

/* ═══ C — o que não vira planilha ═══ */
const ERRO = (b, re, msg) => { const x = C.ler(b); assert.ok(x && x.ok === false && re.test(x.erro), msg + ': ' + JSON.stringify(x).slice(0, 200)); };
ERRO(Buffer.from([0x41, 0x00, 0x42, 0x3B, 0x43]), /^não é uma planilha \.xls nem \.csv \(o arquivo não é texto\)$/, 'o binário');
ERRO(Buffer.from('ID;Código\n1;"A\n2;B\n'), /^o \.csv acaba no meio de um texto entre aspas — o arquivo veio cortado\? Baixe de novo do Bling$/, 'o cortado no meio das aspas');
ERRO(FIX.slice(0, FIX.indexOf('Ferramenta')), /acaba no meio de um texto entre aspas/, 'o do Bling cortado no meio das Observações');
ERRO(Buffer.alloc(0), /^não veio arquivo nenhum$/, 'o vazio'); ERRO(null, /^não veio arquivo nenhum$/, 'nada');
assert.strictEqual(C.pareceCsv(Buffer.from('d0cf11e0a1b11ae1' + '00'.repeat(600), 'hex')), false, 'o .xls (OLE) não é csv');
assert.strictEqual(C.pareceCsv(Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(60)])), false, 'o .xlsx (zip) não é csv');
assert.strictEqual(C.pareceCsv(Buffer.from('d0cf11e0', 'hex')), true, 'o começo do OLE só (4 bytes) é texto pro csv — que diz que não é texto');
ERRO(Buffer.from('\n'.repeat(C.MAX_CELULAS + 1)), new RegExp('^o \\.csv tem células demais'), 'células demais em linhas');
assert.strictEqual(C.ler(Buffer.from('\n'.repeat(C.MAX_CELULAS))).linhas.length, C.MAX_CELULAS, 'linhas no teto: lê');
/* a linha só com milhões de células para no teto, sem juntar todas antes (num heap de 100 MB) */
{ const p = require('child_process').spawnSync(process.execPath, ['--max-old-space-size=100', '-e',
    `const r = require(${JSON.stringify(path.join(raiz, 'lib', 'planilha-csv'))}).ler(Buffer.alloc(12e6, 59)); console.log(r.ok === false && /células demais/.test(r.erro));`], { encoding: 'utf8', timeout: 60000 });
  assert.deepStrictEqual([p.status, String(p.stdout).trim()], [0, 'true'], 'a linha de 12 milhões de ; num heap de 100 MB: ' + String(p.stderr).slice(-300)); }
ERRO(Buffer.from(';'.repeat(C.MAX_CELULAS)), new RegExp('^o \\.csv tem células demais \\(mais de ' + C.MAX_CELULAS + '\\) — é a exportação de produtos do Bling\\?$'), 'células demais');
assert.strictEqual(C.ler(Buffer.from(';'.repeat(C.MAX_CELULAS - 1))).linhas[0].length, C.MAX_CELULAS, 'no teto: lê');
/* (Codex #1265) A MEMÓRIA: um .csv de ~14 MB (1.000 produtos com Observações longas — entre aspas, com quebras de linha; e sem
   aspas) num processo com 150 MB de heap — montado letra por letra ele segurava ~420 MiB (e o processo caía); cortado do texto,
   ~o tamanho do arquivo */
{ const { spawnSync } = require('child_process');
  const filho = (modo) => {
    const cod = `const C = require(${JSON.stringify(path.join(raiz, 'lib', 'planilha-csv'))});
      const aspas = ${JSON.stringify(modo)} === 'aspas', obs = aspas ? 'Ferramenta Intercambiável: Não; Alimentação: Elétrica\\r\\n'.repeat(250) : 'Ferramenta Intercambiável Não Alimentação Elétrica '.repeat(270);
      const l = ['ID;Código;Obs'];
      for (let i = 0; i < 1000; i++) l.push((1000 + i) + ';P' + i + ';' + (aspas ? '"' + obs + '"' : obs));
      const b = Buffer.from(l.join('\\r\\n')), r = C.ler(b);
      console.log(b.length, r.ok, r.linhas.length, r.linhas[1][2].length === obs.length);`;
    const p = spawnSync(process.execPath, ['--max-old-space-size=150', '-e', cod], { encoding: 'utf8', timeout: 60000 });
    const [tam, okL, nL, inteira] = String(p.stdout).trim().split(' ');
    assert.deepStrictEqual([p.status, okL, nL, inteira], [0, 'true', '1001', 'true'], 'o .csv grande (' + modo + ') com 150 MB de heap: ' + String(p.stderr).slice(-300));
    assert.ok(Number(tam) > 13e6, 'o arquivo tem ~14 MB: ' + tam);
  };
  filho('aspas'); filho('sem aspas'); }

/* ═══ D — o arquivo grande: só as colunas pedidas viram texto (o dono, 12/12: "deixa eu subir arquivo grande se precisar") ═══ */
{ const cols = (l) => (l.includes('ID') ? [3, 0, 9, 1] : null);   /* (o cabeçalho → as colunas, fora de ordem; 9 não existe) */
  r = C.ler(Buffer.from('título do relatório;x\r\n\r\nID;Código;Desc;Peso\r\n7;"A""1";"longo\r\ntexto";"0,5"\r\n8;B\r\n'), { colunas: cols });
  assert.deepStrictEqual(r.linhas, [['Peso', 'ID', null, 'Código'], ['0,5', '7', null, 'A"1'], [null, '8', null, 'B']],
    'as linhas antes do cabeçalho não ficam; o cabeçalho e as seguintes só com as colunas pedidas, na ordem pedida; a que não existe vem null');
  let chamadas = 0;
  r = C.ler(Buffer.from('ID;Código\r\n1;A\r\n2;B\r\n'), { colunas: (l) => { chamadas++; return [1]; } });
  assert.deepStrictEqual([r.linhas, chamadas], [[['Código'], ['A'], ['B']], 1], 'o cabeçalho achado: a função não é chamada de novo');
  r = C.ler(Buffer.from('ID;Código\r\n1;A\r\n'), { colunas: () => [-1, 1.5, '0', 1] });
  assert.deepStrictEqual(r.linhas, [[null, null, null, 'Código'], [null, null, null, 'A']], 'o índice torto vem null (nunca o arquivo inteiro)');
  assert.deepStrictEqual(C.ler(Buffer.from('a;b\r\n1;2\r\n'), { colunas: () => null }).linhas, [], 'sem cabeçalho: nenhuma linha');
  /* a memória: ~45 MB de .csv com a descrição longa, num processo com 40 MB de heap — só as colunas pedidas viram texto */
  const { spawnSync } = require('child_process');
  const cod = `const C = require(${JSON.stringify(path.join(raiz, 'lib', 'planilha-csv'))});
    const desc = '"' + 'Descrição longa do anúncio, com HTML <b>e tudo</b>. '.repeat(85) + '"', l = ['ID;Código;Descrição Curta;Peso bruto (Kg)'];
    for (let i = 0; i < 10000; i++) l.push((9000 + i) + ';P' + i + ';' + desc + ';"1,5"');
    const b = Buffer.from(l.join('\\r\\n')), r = C.ler(b, { colunas: (x) => (x.includes('ID') ? [0, 1, 3] : null) });
    console.log(b.length, r.ok, r.linhas.length, JSON.stringify(r.linhas[10000]));`;
  const p = spawnSync(process.execPath, ['--max-old-space-size=40', '-e', cod], { encoding: 'utf8', timeout: 60000 });
  const [tam, okL, nL, ult] = String(p.stdout).trim().split(' ');
  assert.deepStrictEqual([p.status, okL, nL, ult], [0, 'true', '10001', '["18999","P9999","1,5"]'], 'o .csv de ~45 MB com 40 MB de heap: ' + String(p.stderr).slice(-300));
  assert.ok(Number(tam) > 40e6, 'o arquivo tem ~45 MB: ' + tam); }
assert.strictEqual(C.pareceCsv(Buffer.alloc(0)), false, 'o vazio não é csv'); assert.strictEqual(C.pareceCsv(null), false);
/* o .xls de verdade não passa pelo leitor de csv */
assert.strictEqual(C.pareceCsv(fs.readFileSync(path.join(raiz, 'scripts', 'fixtures', 'planilha-xls', 'produtos-bling-teste.xls'))), false, 'o .xls do teste do leitor de .xls');

console.log('ok — a planilha .csv sem biblioteca: a do Bling (BOM, ;, aspas, aspa dobrada, quebra de linha dentro das aspas, TAB do código) célula por célula e o peso em kg; a salva no Excel (sem aspas, Windows-1252, , ou TAB, CR, LF); o binário, o cortado e o de células demais com o erro dito; o de 14 MB num heap de 150 MB (a célula cortada do texto, não letra por letra); o grande só com as colunas pedidas (45 MB num heap de 40 MB); o .xls e o .xlsx não passam por aqui');
