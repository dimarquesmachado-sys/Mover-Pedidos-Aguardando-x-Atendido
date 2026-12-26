'use strict';
/* 15/11 — A PROVA DE MUTAÇÕES VERSIONADA PROVA O QUE PROMETE (auditoria do Codex de 15/11/2026, P3 nº 1).

   Duas coisas, e as duas baratas (rodam na bateria a cada push):
   1. As FIXTURES de mutação (scripts/fixtures/mutacoes/*.json) continuam casando com o código: cada trecho `de` existe
      exatamente uma vez no arquivo e cada teste citado existe. Um refactor que mova o trecho sem atualizar a fixture
      cai AQUI, na bateria — não só no job semanal.
   2. O executor (scripts/prova-mutacoes.js) distingue os quatro desfechos num repositório de brinquedo: mutação PEGA (o
      teste cai por asserção), ESCAPOU (teste segue verde), DESATUALIZADA (trecho sumiu/duplicou), NÃO CONCLUSIVA (a
      mutação não compila / o teste cai sem asserção / trava) — e restaura o arquivo depois de cada uma; controle positivo
      (teste já vermelho) invalida a fixture; `ok` só com tudo pego. O job de verdade é o .github/workflows/mutacoes.yml. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const P = require('./prova-mutacoes');

/* 1. as fixtures casam com o código de hoje */
const fixtures = P.carregar(P.DIR);
const DIR_DE_TESTE = !!process.env.MUTACOES_DIR;   /* este teste rodando a si mesmo com fixtures de brinquedo (abaixo) */
if (!DIR_DE_TESTE) assert.ok(fixtures.length >= 20, 'as fixtures de mutação sumiram: ' + fixtures.length);
const total = fixtures.reduce((a, f) => a + f.mutacoes.length, 0);
if (!DIR_DE_TESTE) assert.ok(total >= 800, 'as mutações registradas encolheram: ' + total);
/* Codex #902: sob mutação (o executor aplica a mutação e roda os testes) a âncora da própria mutação saiu do lugar — conferir
   as âncoras aqui faria toda mutação "cair" por este teste antes de o teste de comportamento rodar. Fora da mutação (bateria),
   a conferência é a guarda contra fixture desatualizada. */
if (process.env.MUTACAO_EM_CURSO !== '1') {
  const problemas = P.conferirAncoras(raiz, fixtures);
  assert.deepStrictEqual(problemas, [], 'fixture de mutação desatualizada (o trecho mudou de lugar ou o teste sumiu — atualize a fixture junto com o código):\n  ' + problemas.slice(0, 12).join('\n  '));
}
for (const fx of fixtures) for (const m of fx.mutacoes) assert.notStrictEqual(m.de, m.para, fx.nome + ' › ' + m.nome + ': mutação que não muda nada');
/* uma fixture inválida é recusada ao carregar */
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-')); fs.writeFileSync(path.join(d, 'ruim.json'), JSON.stringify({ mutacoes: [{ nome: 'x', arquivo: 'a.js', de: 'a', para: 'b' }] }));
  assert.throws(() => P.carregar(d), /sem teste que a vigie/, 'mutação sem teste tem que ser recusada');
  fs.writeFileSync(path.join(d, 'ruim.json'), JSON.stringify({ testes: ['t.js'], mutacoes: [{ nome: 'x', arquivo: 'a.js', de: 'a' }] }));
  assert.throws(() => P.carregar(d), /sem `para`/); }

/* 2. o executor num repositório de brinquedo */
const toy = fs.mkdtempSync(path.join(os.tmpdir(), 'toy-'));
fs.mkdirSync(path.join(toy, 'lib')); fs.mkdirSync(path.join(toy, 'scripts'));
fs.writeFileSync(path.join(toy, 'lib', 'soma.js'), "'use strict';\nfunction soma(a, b) { if (typeof a !== 'number') throw new Error('a tem que ser número'); return a + b; }\nfunction dobro(x) { return x * 2; }\nmodule.exports = { soma, dobro };\n");
fs.writeFileSync(path.join(toy, 'scripts', 'teste-soma.js'), "const assert = require('assert'); const { soma } = require('../lib/soma'); assert.strictEqual(soma(2, 3), 5, 'soma errada'); assert.throws(() => soma('2', 3), /número/, 'aceitou texto'); console.log('ok');\n");
fs.writeFileSync(path.join(toy, 'scripts', 'teste-sempre-vermelho.js'), "process.exit(1);\n");
const FX = [{ nome: 'toy', origem: 'brinquedo', mutacoes: [
  { nome: 'm1 soma vira subtração', arquivo: 'lib/soma.js', de: 'return a + b;', para: 'return a - b;', testes: ['scripts/teste-soma.js'] },
  { nome: 'm2 aceita texto', arquivo: 'lib/soma.js', de: "if (typeof a !== 'number') throw new Error('a tem que ser número'); ", para: '', testes: ['scripts/teste-soma.js'] },
  { nome: 'm3 dobro vira triplo (ninguém testa)', arquivo: 'lib/soma.js', de: 'return x * 2;', para: 'return x * 3;', testes: ['scripts/teste-soma.js'] },
  { nome: 'm4 trecho que não existe', arquivo: 'lib/soma.js', de: 'return a * b;', para: 'return 0;', testes: ['scripts/teste-soma.js'] },
  { nome: 'm5 não compila', arquivo: 'lib/soma.js', de: 'module.exports = { soma, dobro };', para: 'module.exports = { soma, dobro', testes: ['scripts/teste-soma.js'] },
  { nome: 'm6 módulo que não carrega', arquivo: 'lib/soma.js', de: "'use strict';", para: "'use strict'; require('./nao-existe');", testes: ['scripts/teste-soma.js'] },
  { nome: 'm7 erro de execução no caminho testado (conta como pega)', arquivo: 'lib/soma.js', de: 'return a + b;', para: 'return a.x.y + b;', testes: ['scripts/teste-soma.js'] },
] }];
const logs = [];
const antes = fs.readFileSync(path.join(toy, 'lib', 'soma.js'), 'utf8');
const rel = P.provar(FX, { dir: toy, log: (m) => logs.push(m) });
assert.strictEqual(fs.readFileSync(path.join(toy, 'lib', 'soma.js'), 'utf8'), antes, 'o arquivo tem que voltar ao original depois de cada mutação');
assert.strictEqual(rel.pegas, 3, 'm1, m2 e m7 tinham que ser pegas: ' + JSON.stringify(rel));
assert.deepStrictEqual(rel.escaparam, ['toy › m3 dobro vira triplo (ninguém testa)']);
assert.deepStrictEqual(rel.desatualizadas, ['toy › m4 trecho que não existe (trecho sumiu)']);
assert.strictEqual(rel.inconclusivas.length, 2, JSON.stringify(rel.inconclusivas));
assert.ok(/m5 não compila: a mutação não compila/.test(rel.inconclusivas[0]) && /m6 .*caiu porque um módulo não carregou/.test(rel.inconclusivas[1]), JSON.stringify(rel.inconclusivas));
assert.ok(logs.some((l) => /✓ pega: m7 .*\(por erro de execução\)/.test(l)), 'o erro de execução no caminho testado conta como detecção, dito como tal: ' + logs.filter((l) => /m7/.test(l)).join(' | '));
assert.strictEqual(rel.ok, false);
assert.ok(logs.some((l) => /✓ pega: m1/.test(l)) && logs.some((l) => /✗ ESCAPOU: m3/.test(l)) && logs.some((l) => /✗ desatualizada: m4/.test(l)) && logs.some((l) => /✗ não conclusiva: m5/.test(l)), logs.join('\n'));
/* trecho duplicado = desatualizada */
{ const r2 = P.provar([{ nome: 'dup', mutacoes: [{ nome: 'd1', arquivo: 'lib/soma.js', de: 'function', para: 'const', testes: ['scripts/teste-soma.js'] }] }], { dir: toy, log: () => {} });
  assert.deepStrictEqual(r2.desatualizadas, ['dup › d1 (trecho 2×)']); }
/* controle positivo: teste já vermelho invalida a fixture (nenhuma mutação roda) */
{ const r3 = P.provar([{ nome: 'ctl', mutacoes: [{ nome: 'c1', arquivo: 'lib/soma.js', de: 'return a + b;', para: 'return a - b;', testes: ['scripts/teste-sempre-vermelho.js'] }] }], { dir: toy, log: () => {} });
  assert.strictEqual(r3.pegas + r3.escaparam.length + r3.inconclusivas.length + r3.desatualizadas.length, 0, 'com o controle vermelho NENHUMA mutação pode rodar: ' + JSON.stringify(r3)); assert.ok(r3.controle.length === 1 && /JÁ FALHA/.test(r3.controle[0]) && r3.ok === false); }
/* só uma mutação que escapa = não ok */
{ const r6 = P.provar([{ nome: 'esc', mutacoes: [FX[0].mutacoes[2]] }], { dir: toy, log: () => {} }); assert.ok(r6.ok === false && r6.escaparam.length === 1 && r6.pegas === 0, JSON.stringify(r6)); }
/* conferirAncoras acusa trecho duplicado, trecho ausente, arquivo e teste inexistentes */
{ const pr = P.conferirAncoras(toy, [{ nome: 'anc', mutacoes: [
    { nome: 'dup', arquivo: 'lib/soma.js', de: 'function', para: 'x', testes: ['scripts/teste-soma.js'] },
    { nome: 'sumiu', arquivo: 'lib/soma.js', de: 'return a * b;', para: 'x', testes: ['scripts/teste-soma.js'] },
    { nome: 'semarq', arquivo: 'lib/nada.js', de: 'a', para: 'b', testes: ['scripts/teste-soma.js'] },
    { nome: 'semteste', arquivo: 'lib/soma.js', de: 'return a + b;', para: 'x', testes: ['scripts/teste-nada.js'] },
    { nome: 'ok', arquivo: 'lib/soma.js', de: 'return a + b;', para: 'x', testes: ['scripts/teste-soma.js'] }] }]);
  assert.deepStrictEqual(pr, ['anc › dup: o trecho aparece 2× em lib/soma.js', 'anc › sumiu: o trecho SUMIU de lib/soma.js', 'anc › semarq: o arquivo lib/nada.js não existe', 'anc › semteste: o teste scripts/teste-nada.js não existe'], JSON.stringify(pr)); }
/* tudo pego = ok */
{ const r4 = P.provar([{ nome: 'bom', mutacoes: FX[0].mutacoes.slice(0, 2) }], { dir: toy, log: () => {} }); assert.ok(r4.ok === true && r4.pegas === 2); }
/* teste que APANHA o erro e imprime FALHOU: módulo que não carrega continua não conclusivo (Codex #902) */
fs.writeFileSync(path.join(toy, 'scripts', 'teste-apanha.js'), "try { const { soma } = require('../lib/soma'); const assert = require('assert'); assert.strictEqual(soma(1, 1), 2); console.log('ok'); } catch (e) { console.error('FALHOU:', e.message); process.exit(1); }\n");
{ const r7 = P.provar([{ nome: 'ap', mutacoes: [{ nome: 'carga', arquivo: 'lib/soma.js', de: "'use strict';", para: "'use strict'; require('./nao-existe');", testes: ['scripts/teste-apanha.js'] },
    { nome: 'comportamento', arquivo: 'lib/soma.js', de: 'return a + b;', para: 'return a - b;', testes: ['scripts/teste-apanha.js'] }] }], { dir: toy, log: () => {} });
  assert.ok(r7.pegas === 1 && r7.inconclusivas.length === 1 && /módulo não carregou/.test(r7.inconclusivas[0]), 'FALHOU impresso por quebra de carga não é detecção: ' + JSON.stringify(r7)); }
/* o executor roda os testes com MUTACAO_EM_CURSO=1 (pra este teste pular a conferência de âncoras sob mutação) */
fs.writeFileSync(path.join(toy, 'scripts', 'teste-env.js'), "if (process.env.MUTACAO_EM_CURSO !== '1') { console.error('FALHOU: sem MUTACAO_EM_CURSO'); process.exit(1); } console.log('ok');\n");
{ const herdado = process.env.MUTACAO_EM_CURSO; delete process.env.MUTACAO_EM_CURSO;   /* sem herança: tem que ser o executor a pôr */
  let r8; try { r8 = P.provar([{ nome: 'env', mutacoes: [{ nome: 'x', arquivo: 'lib/soma.js', de: 'return a + b;', para: 'return a - b;', testes: ['scripts/teste-env.js'] }] }], { dir: toy, log: () => {} }); }
  finally { if (herdado !== undefined) process.env.MUTACAO_EM_CURSO = herdado; }
  assert.deepStrictEqual(r8.controle, [], 'o executor tem que rodar os testes com MUTACAO_EM_CURSO=1: ' + JSON.stringify(r8)); }
/* `--so` que não casa com nada não é "tudo pego" (Codex #902) */
{ const r9 = P.provar(FX, { dir: toy, log: () => {}, so: 'nao-existe-xyz' }); assert.ok(r9.ok === false && r9.filtroVazio === true && /não casou com mutação nenhuma/.test(r9.controle[0]), JSON.stringify(r9)); }
/* fonte em CRLF (checkout com autocrlf) e âncora multilinha em LF: casa, muta, e o arquivo volta byte a byte (Codex #902) */
{ const fonte = "'use strict';\r\nfunction soma(a, b) {\r\n  return a + b;\r\n}\r\nmodule.exports = { soma };\r\n";
  fs.mkdirSync(path.join(toy, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(toy, 'lib', 'soma-crlf.js'), fonte);
  fs.writeFileSync(path.join(toy, 'scripts', 'teste-soma-crlf.js'), "const assert = require('assert'); const { soma } = require('../lib/soma-crlf'); assert.strictEqual(soma(2, 3), 5); console.log('ok');\n");
  const fx = [{ nome: 'crlf', mutacoes: [{ nome: 'multi', arquivo: 'lib/soma-crlf.js', de: 'function soma(a, b) {\n  return a + b;\n}', para: 'function soma(a, b) {\n  return a - b;\n}', testes: ['scripts/teste-soma-crlf.js'] }] }];
  assert.deepStrictEqual(P.conferirAncoras(toy, fx), [], 'âncora LF tem que casar com fonte CRLF');
  const rc = P.provar(fx, { dir: toy, log: () => {} });
  assert.ok(rc.ok === true && rc.pegas === 1, JSON.stringify(rc));
  assert.strictEqual(fs.readFileSync(path.join(toy, 'lib', 'soma-crlf.js'), 'utf8'), fonte, 'o arquivo CRLF tem que voltar intacto'); }
/* `--so` filtra pelo nome */
{ const r5 = P.provar(FX, { dir: toy, log: () => {}, so: 'm3' }); assert.strictEqual(r5.pegas, 0); assert.deepStrictEqual(r5.escaparam, ['toy › m3 dobro vira triplo (ninguém testa)']); }

/* 2b. este teste roda a si mesmo (processo filho) com uma fixture de âncora quebrada: SEM MUTACAO_EM_CURSO ele acusa a fixture
   desatualizada (é a guarda da bateria); COM MUTACAO_EM_CURSO=1 (como o executor roda os testes) ele pula a conferência —
   senão toda mutação da própria fixture "cairia" aqui antes do teste de comportamento (Codex #902) */
if (!DIR_DE_TESTE) {
  const { spawnSync } = require('child_process');
  const dirFx = fs.mkdtempSync(path.join(os.tmpdir(), 'fxq-'));
  fs.writeFileSync(path.join(dirFx, 'quebrada.json'), JSON.stringify({ testes: ['scripts/teste-prova-mutacoes.js'], mutacoes: [{ nome: 'q', arquivo: 'scripts/prova-mutacoes.js', de: 'TRECHO-QUE-NAO-EXISTE', para: 'x' }] }));
  const eu = (env) => spawnSync(process.execPath, [__filename], { encoding: 'utf8', env: Object.assign({}, process.env, { MUTACOES_DIR: dirFx }, env) });
  const semMut = eu({ MUTACAO_EM_CURSO: '' });
  assert.ok(semMut.status !== 0 && /desatualizada/.test(semMut.stderr), 'na bateria (sem MUTACAO_EM_CURSO) a fixture quebrada tem que ser acusada: ' + semMut.stderr.slice(-200));
  const comMut = eu({ MUTACAO_EM_CURSO: '1' });
  assert.ok(comMut.status === 0, 'sob mutação (MUTACAO_EM_CURSO=1) a conferência de âncoras tem que ser pulada: ' + (comMut.stderr || comMut.stdout).slice(-300));
}

/* 3. o job dedicado existe e roda o executor (e a prova-dos-testes antiga) */
const wf = fs.readFileSync(path.join(raiz, '.github', 'workflows', 'mutacoes.yml'), 'utf8');
assert.ok(/node scripts\/prova-mutacoes\.js/.test(wf) && /PROVA_DOS_TESTES=1|prova-dos-testes\.js/.test(wf), 'o workflow tem que rodar o executor e a prova dos testes');
assert.ok(/workflow_dispatch/.test(wf) && /schedule:/.test(wf), 'o job é semanal e à mão (não por PR — custa minutos)');
assert.ok(/npm ci/.test(wf) && /node-version: 22/.test(wf), 'o job instala pelo lock e roda no Node 22, como os demais');

/* 4. em paralelo (26/12/2026, etapa 12 da otimização do Actions): o mesmo relatório do que roda um por vez, cada processo com a árvore e a
   pasta temporária dele; o processo que cai é dito e trocado; o que não coube no prazo é dito e reprova */
assert.ok(/node scripts\/prova-mutacoes\.js \$\{\{ github\.event\.inputs\.fixture \}\} --paralelo=\$\(nproc\) --prazo-min=100\n/.test(wf) && /timeout-minutes: 120/.test(wf), 'o job roda em paralelo e para de começar lote antes do corte do GitHub');
{ const lotes = P.emLotes([{ nome: 'a', origem: 'o', mutacoes: Array.from({ length: 95 }, (_, k) => ({ nome: String(k) })) }, { nome: 'b', mutacoes: [{ nome: 'x' }] }]);
  assert.deepStrictEqual(lotes.map((l) => l.nome + l.mutacoes.length), ['a40', 'a40', 'a15', 'b1']); assert.deepStrictEqual(lotes.slice(0, 3).flatMap((l) => l.mutacoes.map((m) => +m.nome)), Array.from({ length: 95 }, (_, k) => k), 'nenhuma mutação se perde na divisão'); }
let _fim = false; process.on('exit', (c) => { if (!_fim && !c) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
(async () => {
  const DIARIO = path.join(toy, 'diario'), j = JSON.stringify, S = 'scripts/teste-soma.js', soma = (nome, testes) => ({ nome, arquivo: 'lib/soma.js', de: 'return a + b;', para: 'return a - b;', testes });
  const ordenado = (r) => { const o = {}; for (const k of ['pegas', 'escaparam', 'desatualizadas', 'inconclusivas', 'controle']) o[k] = Array.isArray(r[k]) ? r[k].slice().sort() : r[k]; return o; };
  /* muitas fixtures: as sete de cima, repetidas com outro nome */
  const muitas = Array.from({ length: 6 }, (_, k) => ({ nome: 'toy' + k, origem: 'b', mutacoes: FX[0].mutacoes })), linhas = [];
  const um = P.provar(muitas, { dir: toy, log: () => {} }), tres = await P.provarEmParalelo(muitas, { dir: toy, n: 3, log: (l) => linhas.push(l) });
  assert.deepStrictEqual(ordenado(tres), ordenado(um), 'em paralelo tem que dar o mesmo que um por vez'); assert.ok(tres.ok === false && tres.pegas === 18 && tres.semRodar.length === 0);
  assert.strictEqual(linhas.filter((l) => /^✓ pega/.test(l)).length, 18, 'as linhas de cada lote saem');
  assert.strictEqual(fs.readFileSync(path.join(toy, 'lib', 'soma.js'), 'utf8'), antes, 'a árvore de origem não é tocada');
  /* juntos de verdade, cada um na pasta temporária dele, e só até n */
  fs.writeFileSync(path.join(toy, 'scripts', 'teste-junto.js'), "const fs=require('fs');const d=(s)=>fs.appendFileSync(" + j(DIARIO) + ",s+' '+require('os').tmpdir()+'\\n');d('+');setTimeout(()=>{d('-');const { soma } = require('../lib/soma'); require('assert').strictEqual(soma(2, 3), 5);},250);");
  const bom = await P.provarEmParalelo(Array.from({ length: 6 }, (_, k) => ({ nome: 'j' + k, mutacoes: [soma('m', ['scripts/teste-junto.js'])] })), { dir: toy, n: 3, log: () => {} });
  assert.ok(bom.ok === true && bom.pegas === 6, JSON.stringify(bom));
  { let v = 0, m = 0; const l = fs.readFileSync(DIARIO, 'utf8').trim().split('\n').map((x) => x.split(' ')); for (const [x] of l) { v += x === '+' ? 1 : -1; m = Math.max(m, v); } assert.strictEqual(m, 3, 'três processos, nunca mais'); assert.strictEqual(new Set(l.map((x) => x[1])).size, 3, 'cada processo na pasta temporária dele'); }
  /* um teste que derruba o processo da prova: é dito, e os outros lotes seguem num processo novo */
  fs.writeFileSync(path.join(toy, 'scripts', 'teste-derruba.js'), "process.kill(process.ppid, 'SIGKILL');\n");
  const caiu = await P.provarEmParalelo([{ nome: 'cai', mutacoes: [soma('m', ['scripts/teste-derruba.js'])] }, { nome: 'depois', mutacoes: [soma('m', [S])] }], { dir: toy, n: 1, log: () => {} });
  assert.ok(caiu.ok === false && caiu.pegas === 1 && caiu.controle.length === 1 && /^cai: o processo caiu no meio do lote \(SIGKILL\)/.test(caiu.controle[0]), JSON.stringify(caiu));
  /* o prazo: o que não começou é dito pelo nome, com quantas são, e a rodada não é verde */
  fs.writeFileSync(path.join(toy, 'scripts', 'teste-lento.js'), "const t=Date.now();while(Date.now()-t<700);const { soma } = require('../lib/soma'); require('assert').strictEqual(soma(2, 3), 5);\n");
  const curto = await P.provarEmParalelo([{ nome: 'coube', mutacoes: [soma('m', ['scripts/teste-lento.js'])] }, { nome: 'ficou', mutacoes: [soma('m1', [S]), soma('m2', [S])] }], { dir: toy, n: 1, prazoMs: 1000, log: () => {} });
  assert.ok(curto.ok === false && curto.pegas === 1 && !curto.controle.length, JSON.stringify(curto)); assert.deepStrictEqual(curto.semRodar, ['ficou (2)']);
  /* pelo comando: as que pedem gente vêm juntas no fim, e o número errado é recusado */
  if (!DIR_DE_TESTE) { const { spawnSync } = require('child_process'), cmd = (a) => spawnSync(process.execPath, [path.join(__dirname, 'prova-mutacoes.js'), ...a], { encoding: 'utf8' });
    const e = cmd(['prova-mutacoes', '--paralelo=dois']); assert.ok(e.status === 1 && /--paralelo pede um número maior que zero: dois/.test(e.stderr), e.stderr); }
  _fim = true;
  console.log('ok — prova de mutações versionada: ' + total + ' mutações em ' + fixtures.length + ' fixtures casam com o código; o executor distingue pega / escapou / desatualizada / não conclusiva, restaura o arquivo, invalida fixture com controle vermelho; o job semanal existe');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
