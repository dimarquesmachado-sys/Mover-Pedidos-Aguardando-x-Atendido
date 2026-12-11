'use strict';
/* 11/12/2026 — A VERSÃO AUTOMÁTICA (lib/versao-automatica.js), o padrão das telas do repositório. O dono: "Numero aleatório de
   versão, não resolveria isso?" → "vamos fazer isso virar o padrão" (o número subido à mão era a MESMA linha em todo PR). Prova:
   a marca é a do CONTEÚDO dos arquivos que casam (12 letras; fim de linha do Windows não conta; o nome do arquivo conta; arquivo
   novo que casa entra sozinho, o que não casa não); a hora é a do arquivo mais novo, em Brasília ("dd/mm hh:mm"); calculada uma
   vez (guardada — `recalcular` calcula de novo); sem arquivo nenhum, erro (nunca uma versão de nada). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const VA = require('../lib/versao-automatica');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'versao-auto-'));
try {
  const esc = (a, t, ms) => { const p = path.join(tmp, a); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); if (ms) fs.utimesSync(p, ms / 1000, ms / 1000); };
  const T = (iso) => Date.parse(iso);
  esc('app/b.js', 'b\n', T('2026-12-11T12:00:00Z')); esc('app/a.html', 'a\n', T('2026-12-11T17:05:30Z')); esc('app/notas.txt', 'n', T('2026-12-12T09:00:00Z')); esc('outro/c.js', 'c', T('2026-12-12T09:00:00Z'));
  const O = { raiz: tmp, pastas: [['app', /\.(js|html)$/]], recalcular: true };
  const v = VA.criar(O);
  assert.deepStrictEqual([v.arquivos, /^[0-9a-f]{12}$/.test(v.marca), v.id === v.marca, v.quando, v.texto], [['app/a.html', 'app/b.js'], true, true, '2026-12-11T17:05:30.000Z', '11/12 14:05'],
    'os que casam, em ordem; a hora do mais novo (o .txt não casa), em Brasília');
  esc('app/b.js', 'b\r\n'); assert.strictEqual(VA.criar(O).marca, v.marca, 'fim de linha do Windows não conta');
  esc('app/b.js', 'b \n'); const v2 = VA.criar(O); assert.notStrictEqual(v2.marca, v.marca, 'uma letra muda');
  esc('app/b.js', 'b\n'); assert.strictEqual(VA.criar(O).marca, v.marca, 'volta: a mesma');
  esc('outro/c.js', 'cc'); esc('app/notas.txt', 'nn'); assert.strictEqual(VA.criar(O).marca, v.marca, 'o que não está na conta não muda');
  esc('app/d.js', 'd'); assert.notStrictEqual(VA.criar(O).marca, v.marca, 'arquivo novo que casa entra sozinho');
  fs.rmSync(path.join(tmp, 'app', 'd.js'));
  fs.renameSync(path.join(tmp, 'app', 'b.js'), path.join(tmp, 'app', 'b2.js')); assert.notStrictEqual(VA.criar(O).marca, v.marca, 'o nome conta');
  fs.renameSync(path.join(tmp, 'app', 'b2.js'), path.join(tmp, 'app', 'b.js'));
  assert.deepStrictEqual(VA.criar({ raiz: tmp, pastas: [['app', /\.html$/]], arquivos: ['outro/c.js', 'app/a.html'], recalcular: true }).arquivos, ['app/a.html', 'outro/c.js'], 'os avulsos, sem repetir');
  assert.deepStrictEqual(VA.criar({ raiz: tmp, pastas: [['app', /^b\.js$/]], recalcular: true }).arquivos, ['app/b.js'], 'a regra é do NOME do arquivo (o ^ casa o começo do nome)');
  /* guardada: o servidor calcula uma vez (a marca não muda no meio do dia sem deploy) */
  const G = { raiz: tmp, pastas: [['app', /\.(js|html)$/]] };
  const g1 = VA.criar(G); esc('app/b.js', 'outra coisa'); const g2 = VA.criar(G);
  assert.ok(g1 === g2, 'guardada: a mesma, mesmo com o arquivo mudado');
  assert.notStrictEqual(VA.criar(O).marca, g1.marca, 'o recalcular vê a mudança');
  /* a data do disco zerada (1970): a hora em que o servidor subiu, não "31/12 21:00" */
  for (const f of ['a.html', 'b.js']) fs.utimesSync(path.join(tmp, 'app', f), 0, 0);
  const antes = Date.now(), z = VA.criar(O);
  assert.ok(Date.parse(z.quando) >= antes - 1000 && Date.parse(z.quando) <= Date.now() + 1000 && z.texto === VA.textoDa(Date.parse(z.quando)), 'a hora do disco zerada: a de agora — ' + z.quando);
  assert.throws(() => VA.criar({ raiz: tmp, pastas: [['app', /\.nada$/]], recalcular: true }), /nenhum arquivo/, 'versão de nada: erro');
  assert.throws(() => VA.criar({ pastas: [] }), /falta a raiz/);
  assert.deepStrictEqual([VA.textoDa(T('2026-12-31T03:00:00Z')), VA.textoDa(T('2027-01-01T02:59:00Z'))], ['31/12 00:00', '31/12 23:59'], 'Brasília, 24 h');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log('ok — a versão automática: a marca do conteúdo dos arquivos do app (sem o fim de linha do Windows), a hora do mais novo em Brasília, uma vez por servidor');
