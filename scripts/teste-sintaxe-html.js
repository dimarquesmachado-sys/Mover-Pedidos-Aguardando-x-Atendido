'use strict';
/* 28/12/2026 — o JavaScript de TODA página (auditoria do Codex, ficha A342): a peça (scripts/_sintaxe-html.js) com páginas de mentira, e o verifica
   chamando ela. Roda com: node scripts/teste-sintaxe-html.js */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const H = require('./_sintaxe-html');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sintaxe-html-')); process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } });
const p = (h) => H.daPagina(h), so = (js, a) => p('<h1>x</h1>\n<script' + (a || '') + '>' + js + '</script>');
const ruim = (r) => r.ruins.map((x) => x.linha);

assert.deepStrictEqual(so('const a = 1;'), { scripts: 1, deFora: 0, outros: [], ruins: [] });
assert.deepStrictEqual(ruim(so('\nconst a = 1;\nconst = 2;\n')), [4], 'a linha é a da página');
assert.deepStrictEqual(ruim(so('const = 2;', ' data-so-admin id="x>y"')), [2], 'com atributo na marca'); assert.deepStrictEqual(ruim(so('const a = 2;', ' data-so-admin id="x>y"')), [], 'o > dentro do atributo não é o fim da marca');
/* os marcadores que o servidor troca */
for (const js of ["fetch('{{PREFIXO}}/x')", '{{SEPARACAO_JS}}\nconst b = 2;', 'const cfg = {{CFG}};', 'f({{A}}, {{B}});', 'const v = `{{V:public/comum/nav.js}}`;']) assert.deepStrictEqual(ruim(so(js)), [], js);
assert.deepStrictEqual(ruim(so('const cfg = {{CFG}};\nfunction ( {')), [3], 'o marcador não esconde o erro ao lado');
/* o segundo script, o comentado, o de fora, o que não fecha */
assert.deepStrictEqual(ruim(p('<script>ok()</script>\n<script>)</script>')), [2], 'todos os da página, não só o maior');
assert.deepStrictEqual(p('<!--\n<script>)</script>\n--><script src="/x.js"></script><SCRIPT>1</SCRIPT>'), { scripts: 1, deFora: 1, outros: [], ruins: [] });
assert.ok(/não fecha/.test(p('<script>const a = 1;').ruins[0].erro));
/* os outros tipos */
assert.deepStrictEqual([so('{"a":1}', ' type="application/json"').ruins.length, ruim(so('{"a":1,}', ' type="application/json"')), so('{{DADOS}}', ' type="application/json"').ruins.length], [0, [2], 0]);
assert.deepStrictEqual(so('qualquer <coisa', ' type="text/x-dc"'), { scripts: 0, deFora: 0, outros: ['text/x-dc'], ruins: [] }, 'o tipo desconhecido é contado, não aprovado');
assert.deepStrictEqual([ruim(so("import a from './a.js';\nexport const b = await a();", ' type="module"')), ruim(so("import a from './a.js';\nconst = 1;", ' type="module"')), ruim(so('await x();')).length], [[], [3], 1], 'o módulo aceita import e await; o comum, não');
/* Codex, no PR #2414: o módulo é conferido como módulo */
const mod = (js) => so(js, ' type="module"');
assert.deepStrictEqual([ruim(mod('import {\n  a,\n  b as c\n} from \'./a.js\';\nexport { a };\nexport default class { x = 1 }')), ruim(mod("import x from './{{V:a.js}}';\nconst cfg = {{CFG}};")), ruim(mod('const a = 1;\nimport this is invalid;')), ruim(mod('\nexport const;')), ruim(mod('with (a) {}'))], [[], [], [3], [3], [2]]);
assert.ok(/Unexpected token 'this'/.test(mod('import this is invalid;').ruins[0].erro), 'com a frase do erro');
/* o nome inteiro do atributo; o "<!--" dentro do script é texto dele */
assert.deepStrictEqual([so('const = 1;', ' data-src="x"').ruins.length, so('const = 1;', ' data-type="text/x"').ruins.length, so('const = 1;', ' title=" src=x "').ruins.length, so('', ' defer src=/x.js').deFora, so('', " TYPE='text/x-dc'").outros], [1, 1, 1, 1, ['text/x-dc']]);
assert.deepStrictEqual(ruim(p("<script>const a = '<!--';</script>\n<script>const = 2;</script>\n<script>const b = '-->';</script>")), [2], 'o <!-- num texto do código não esconde o script seguinte');

/* a árvore: acha em qualquer pasta, pula os pacotes */
for (const d of ['a/b', 'node_modules/p']) fs.mkdirSync(path.join(dir, d), { recursive: true });
fs.writeFileSync(path.join(dir, 'a/b/avulsa.html'), '<p>\n<script>\nif (</script>'); fs.writeFileSync(path.join(dir, 'node_modules/p/x.html'), '<script>)</script>'); fs.writeFileSync(path.join(dir, 'boa.htm'), '<script>1</script>');
const r = H.conferir(dir); assert.deepStrictEqual([r.paginas, r.scripts, r.ruins.map((x) => x.arquivo + ':' + x.linha)], [2, 2, [path.join('a', 'b', 'avulsa.html') + ':3']], 'a tela avulsa nova é conferida sem ninguém a registrar');

/* o verifica usa a peça, e reprova com ela */
const src = fs.readFileSync(path.join(__dirname, 'verifica.js'), 'utf8'), ini = src.indexOf("const h = require('./_sintaxe-html').conferir(RAIZ);"), fim = src.indexOf('// ── 3) espelhos ──', ini);
assert.ok(ini > 0 && fim > ini, 'o verifica confere as páginas');
const etapa = new Function('require', 'RAIZ', 'falha', 'ok', src.slice(ini, src.lastIndexOf('}', fim)));
const rodar = (raiz) => { const f = [], o = []; etapa((x) => require(x), raiz, (m) => f.push(m), (m) => o.push(m)); return [f, o]; };
assert.deepStrictEqual([rodar(dir)[0].length, /avulsa\.html:3 — JS DA PÁGINA QUEBRADO/.test(rodar(dir)[0][0]), rodar(dir)[1]], [1, true, []]);
fs.mkdirSync(path.join(dir, 'vazia')); assert.ok(/está cega/.test(rodar(path.join(dir, 'vazia'))[0][0]), 'sem achar página nenhuma: reprova');
const [f, o] = rodar(path.join(__dirname, '..')); assert.deepStrictEqual([f, o.length], [[], 1], 'as do repositório'); assert.ok(/^\d{2,} <script> em \d{2,} páginas/.test(o[0]), o[0]);
console.log('ok — o <script> de toda página .html é compilado pelo verifica, com a linha do erro; o que não é JavaScript é dito');
