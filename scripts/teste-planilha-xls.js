'use strict';
/* 12/12 — LER A PLANILHA .xls DO BLING SEM BIBLIOTECA (lib/planilha-xls). O dono: "Baixa a planilha do bling q ja vem com peso".
   Prova, com a peça de produção:
     A  uma planilha gravada por OUTRO programa (o xlwt do Python — scripts/fixtures/planilha-xls/produtos-bling-teste.xls, dados
        inventados no formato da exportação de produtos do Bling): cada célula como o xlrd lê (o texto com acento, Ω e o TAB do
        código do Bling; o ID número; o booleano; a tabela de textos maior que um registro, com CONTINUE);
     B  o que o Excel grava quando alguém abre e salva (montado aqui, registro por registro): RK, MULRK, LABEL, FORMULA (número,
        texto e sim/não guardados), BOOLERR (o erro fica vazio); a tabela de textos cortada no meio de um texto (o byte de opção
        de novo: de 1 pra 2 bytes por letra), com os trechos de formatação e o estendido passando de um registro pro outro, e o
        texto que começa no corte; só a 1ª aba de células (o gráfico antes dela não conta); o .xls pequeno (no "mini fluxo") e o
        grande (mais de 109 setores de tabela — a corrente da DIFAT; os blocos de 9 MB do Bling têm);
     C  o que não vira planilha: o .xlsx, o arquivo que não é planilha, o vazio, o protegido por senha, o Excel antigo (BIFF5), o
        cortado, a cadeia que dá volta, a aba sem fim, a célula que aponta pra um texto que não existe, sem aba de células, a aba
        que não começa onde diz — cada um com o erro dito; e o arquivo estragado de qualquer jeito (cortado em 60 pontos, 400
        bytes trocados) nunca derruba: sempre { ok } ou { ok: false, erro }.
   Os 9 arquivos reais da exportação da Girassol (12/12) foram conferidos célula por célula contra o xlrd fora do repositório
   (são o catálogo da empresa — não entram aqui). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const X = require('../lib/planilha-xls');
const raiz = path.join(__dirname, '..');

const { u16, u32, f64, reg, BOF, EOF, NUMBER, LABELSST, RKint, RKdbl, RK, MULRK, LABEL, FORMULAnum, FORMULAesp, STRING, BOOLERR, sstStr, livro, ole, planilha } = require('./_xls-de-teste');
const linhas = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r.linhas.map((l) => { const c = l.slice(); while (c.length && c[c.length - 1] == null) c.pop(); return c; }); };

/* ═══ A — a planilha de outro programa (o xlwt) ═══ */
const FIX = fs.readFileSync(path.join(raiz, 'scripts', 'fixtures', 'planilha-xls', 'produtos-bling-teste.xls'));
let r = X.ler(FIX);
assert.strictEqual(r.aba, 'Produtos');
let L = linhas(r);
assert.deepStrictEqual(L.slice(0, 8), [
  ['ID', 'Código', 'Descrição', 'Unidade', 'Peso líquido (Kg)', 'Peso bruto (Kg)', 'GTIN/EAN', 'Situação'],
  [16359577690, 'LIXA-120\t', 'Lixa d’água grão 120 — caixa', 'UN', '0,450', '0,500', '7890000000001', 'Ativo'],
  [16359577691, 'disco-5pol\t', 'Disco 5" 125 mm ção ãé', 'UN', '6,000', '6,250', null, 'Ativo'],
  [16359577692, 'SEMPESO\t', 'Sem peso no cadastro', 'UN', '0,000', '0,000', null, 'Inativo'],
  [16359577693, 'KIT-Ω\t', 'Kit com letra grega Ω e emoji', 'KT', '1.234,5', '1.250,75', null, 'Ativo'],
  [7772807335, 'VELHO\t', 'ID curto', 'UN', '0,0004', '0,0004', null, 'Ativo'],
  [],
  [42, 3.5, -7, 0.001, true],
], 'a exportação de mentira: cada célula');
assert.strictEqual(L.length, 70);
for (let i = 0; i < 60; i++) assert.strictEqual(L[10 + i][2], ('descrição longa ' + String(i).padStart(2, '0') + ' ').repeat(12) + (i % 2 ? 'ç' : 'Ω'), 'o texto longo ' + i + ' (a tabela de textos com CONTINUE)');

/* ═══ B — o que o Excel grava ═══ */
{ /* os números do Excel: RK inteiro, RK double, RK ÷100, MULRK; o texto na célula (LABEL), 1 e 2 bytes; a fórmula com o resultado; o BOOLERR */
  const regs = [RK(0, 0, RKint(12345)), RK(0, 1, RKint(-7)), RK(0, 2, RKdbl(2.5)), RK(0, 3, RKint(1234) | 1), RK(0, 4, RKdbl(1.5, true)),
    MULRK(1, 1, [RKint(1), RKint(2), RKdbl(0.25)]),
    LABEL(2, 0, 'código ção', false), LABEL(2, 1, 'Ωmega', true),
    FORMULAnum(3, 0, 9.75), FORMULAesp(3, 1, 0), STRING('resultado'), FORMULAesp(3, 2, 1, 1), FORMULAesp(3, 3, 2, 7), FORMULAesp(3, 4, 3),
    BOOLERR(4, 0, 1, false), BOOLERR(4, 1, 0, false), BOOLERR(4, 2, 0x2A, true), NUMBER(4, 3, 16359577690)];
  L = linhas(X.ler(planilha({ abas: [{ nome: 'Aba1', regs }] })));
  assert.deepStrictEqual(L, [[12345, -7, 2.5, 12.34, 0.015], [null, 1, 2, 0.25], ['código ção', 'Ωmega'], [9.75, 'resultado', true], [true, false, null, 16359577690]],
    'RK, MULRK, LABEL, FORMULA (o erro e o vazio da fórmula ficam vazios), BOOLERR (o erro fica vazio)');
}
{ /* a tabela de textos cortada: (1) o texto cortado no meio — o CONTINUE começa com o byte de opção, e muda pra 2 bytes por letra;
     (2) os trechos de formatação passam pro registro seguinte (sem byte de opção); (3) o estendido também; (4) o texto que começa no
     corte; (5) o cabeçalho que acaba no corte: as letras começam no CONTINUE, com o byte de opção */
  const sst = reg(0x00FC, Buffer.concat([u32(6), u32(5), u16(6), Buffer.from([0]), Buffer.from('ABC', 'latin1')]));
  const c1 = reg(0x003C, Buffer.concat([Buffer.from([1]), Buffer.from('ΔEF', 'utf16le'),
    u16(2), Buffer.from([8]), u16(2), Buffer.from('XY', 'latin1'), Buffer.alloc(4, 0x11)]));
  const c2 = reg(0x003C, Buffer.concat([Buffer.alloc(4, 0x22), u16(1), Buffer.from([4]), u32(6), Buffer.from('Z', 'latin1'), Buffer.alloc(2, 0x33)]));
  const c3 = reg(0x003C, Buffer.concat([Buffer.alloc(4, 0x44), sstStr('começo', 0)]));
  const c4 = reg(0x003C, Buffer.concat([u16(3), Buffer.from([0])]));
  const c5 = reg(0x003C, Buffer.concat([Buffer.from([1]), Buffer.from('fim', 'utf16le')]));
  L = linhas(X.ler(planilha({ sst: [sst, c1, c2, c3, c4, c5], abas: [{ nome: 'A', regs: [0, 1, 2, 3, 4].map((i) => LABELSST(0, i, i)) }] })));
  assert.deepStrictEqual(L, [['ABCΔEF', 'XY', 'Z', 'começo', 'fim']], 'a tabela de textos cortada em todos os jeitos');
}
{ /* só a 1ª aba de CÉLULAS: o gráfico antes dela não conta; a 2ª aba fica de fora */
  const sst = reg(0x00FC, Buffer.concat([u32(2), u32(2), sstStr('primeira'), sstStr('segunda')]));
  r = X.ler(planilha({ sst: [sst], abas: [{ nome: 'Gráfico', tipo: 2, regs: [] }, { nome: 'Dados', regs: [LABELSST(0, 0, 0)] }, { nome: 'Outra', regs: [LABELSST(0, 0, 1)] }] }));
  assert.deepStrictEqual([r.aba, linhas(r)], ['Dados', [['primeira']]]);
}
{ /* o pequeno (no mini fluxo) e o grande (a corrente da DIFAT) */
  const peq = ole({ Antes: Buffer.alloc(300, 7), Workbook: livro({ abas: [{ nome: 'P', regs: [NUMBER(0, 0, 1), LABEL(0, 1, 'mini', false)] }] }) });   /* (outro fluxo antes: a planilha não começa no 1º pedaço do mini fluxo) */
  assert.ok(livro({ abas: [{ nome: 'P', regs: [NUMBER(0, 0, 1), LABEL(0, 1, 'mini', false)] }] }).length < 4096);
  assert.deepStrictEqual(linhas(X.ler(peq)), [[1, 'mini']], 'o pequeno: no mini fluxo');
  const enchimento = []; for (let i = 0; i < 1100; i++) enchimento.push(reg(0x00E0, Buffer.alloc(8000, i & 0xFF)));   /* (registros que não são células: ~8,8 MB) */
  const gr = planilha({ antes: enchimento, abas: [{ nome: 'G', regs: [NUMBER(0, 0, 7), NUMBER(65535, 255, 8)] }] });
  assert.ok(Math.ceil(gr.length / 512 / 128) > 109, 'mais de 109 setores de tabela');
  L = linhas(X.ler(gr));
  assert.deepStrictEqual([L.length, L[0], L[65535].length, L[65535][255]], [65536, [7], 256, 8], 'o grande: pela DIFAT (e a última linha e coluna do BIFF8)');
}

/* ═══ C — o que não vira planilha ═══ */
const ERRO = (b, re, msg) => { const x = X.ler(b); assert.ok(x && x.ok === false && re.test(x.erro), msg + ': ' + JSON.stringify(x).slice(0, 200)); };
const boa = planilha({ abas: [{ nome: 'A', regs: [NUMBER(0, 0, 1)] }] });
ERRO(Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(600)]), /^é um \.xlsx \(o Excel novo\) — suba o \.xls ou o \.csv como veio do Bling$/, 'o .xlsx');
ERRO(Buffer.from('ID;Código;Peso\n1;A;0,5\n'.repeat(40)), /^não é uma planilha \.xls/, 'o .csv');
ERRO(Buffer.alloc(0), /^não veio arquivo nenhum$/, 'o vazio'); ERRO(null, /^não veio arquivo nenhum$/, 'nada');
ERRO(planilha({ antes: [reg(0x002F, Buffer.alloc(6))], abas: [{ nome: 'A', regs: [] }] }), /protegida com senha/, 'a senha');
ERRO(ole({ Workbook: Buffer.concat([BOF(0x0005, 0x0500), EOF]) }), /Excel antigo demais/, 'o BIFF5');
ERRO(ole({ Workbook: Buffer.concat([reg(0x0042, u16(1252)), EOF]) }), /Excel antigo demais/, 'sem o BOF');
ERRO(ole({ Outro: Buffer.alloc(5000, 1) }), /não tem uma planilha dentro/, 'o Office sem planilha');
ERRO(boa.slice(0, 1100), /cortado ou estragado/, 'o cortado');
ERRO(planilha({ antes: [reg(0x00E0, Buffer.alloc(6000))], abas: [{ nome: 'A', regs: [] }] }, { volta: 'Workbook' }), /cortado ou estragado \(a planilha não está inteira\)/, 'a cadeia que dá volta');
ERRO(planilha({ abas: [{ nome: 'A', regs: [NUMBER(0, 0, 1)], semFim: true }] }), /a aba não termina/, 'a aba sem fim');
ERRO(planilha({ sst: [reg(0x00FC, Buffer.concat([u32(1), u32(1), sstStr('um')]))], abas: [{ nome: 'A', regs: [LABELSST(0, 0, 5)] }] }), /aponta pra um texto que não existe/, 'o texto que não existe');
ERRO(planilha({ abas: [{ nome: 'A', regs: [LABELSST(0, 0, 0)] }] }), /aponta pra um texto que não existe/, 'sem a tabela de textos');
ERRO(planilha({ sst: [reg(0x00FC, Buffer.concat([u32(2), u32(2), sstStr('um')]))], abas: [{ nome: 'A', regs: [] }] }), /a tabela de textos/, 'a tabela de textos que acaba antes');
ERRO(planilha({ sst: [reg(0x00FC, Buffer.concat([u32(1), u32(1), u16(10), Buffer.from([0]), Buffer.from('abcd', 'latin1')]))], abas: [{ nome: 'A', regs: [LABELSST(0, 0, 0)] }] }), /a tabela de textos/, 'o texto que acaba no meio');
ERRO(planilha({ abas: [{ nome: 'G', tipo: 2, regs: [] }] }), /não tem nenhuma aba de células/, 'só gráfico');
ERRO(planilha({ ofs: [9], abas: [{ nome: 'A', regs: [] }] }), /a aba não começa onde diz/, 'a aba fora do lugar');
ERRO(planilha({ ofs: [20], abas: [{ nome: 'A', regs: [] }] }), /a aba não começa onde diz/, 'a aba apontando pra um registro que não é o começo de uma');
/* o estragado de qualquer jeito nunca derruba */
let semente = 12; const sorte = () => (semente = (semente * 1103515245 + 12345) % 2147483648) / 2147483648;
let ok = 0, erros = 0;
for (let i = 1; i <= 60; i++) { const x = X.ler(FIX.slice(0, Math.floor(FIX.length * i / 61))); assert.ok(x && (x.ok === true || (x.ok === false && typeof x.erro === 'string')), 'cortado em ' + i); x.ok ? ok++ : erros++; }
for (let i = 0; i < 400; i++) {
  const b = Buffer.from(FIX); for (let j = 0; j < 1 + Math.floor(sorte() * 4); j++) b[Math.floor(sorte() * b.length)] = Math.floor(sorte() * 256);
  const x = X.ler(b); assert.ok(x && (x.ok === true || (x.ok === false && typeof x.erro === 'string')), 'trocado ' + i); x.ok ? ok++ : erros++;
}
assert.ok(erros >= 60, 'o cortado vira erro dito (' + erros + ')');

console.log('ok — a planilha .xls sem biblioteca: a de outro programa célula por célula; RK, MULRK, LABEL, FORMULA, BOOLERR; a tabela de textos cortada de todos os jeitos; só a 1ª aba de células; o mini fluxo e a DIFAT; o .xlsx, o .csv, a senha, o Excel antigo, o cortado, a volta na cadeia, a aba sem fim, o texto que não existe — cada um com o erro dito; o estragado nunca derruba (' + ok + ' leram, ' + erros + ' erros ditos)');
