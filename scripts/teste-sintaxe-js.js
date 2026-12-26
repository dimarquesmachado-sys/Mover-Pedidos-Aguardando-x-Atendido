'use strict';
/* 25/12/2026 — A SINTAXE NUM PROCESSO SÓ DÁ O VEREDITO DO `node --check` (scripts/_sintaxe-js.js). O dono: "Comprove equivalência com
   node --check, inclusive para CommonJS, módulos, hashbang e arquivos inválidos."
   A: 41 casos, em três pastas (sem type, commonjs, module), contra o `node --check` de verdade · B: arquivos deste repositório,
   estragados de quatro jeitos · C: o que não se lê é reprovado · D: o verifica usa a peça e reprova. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const S = require('./_sintaxe-js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sintaxe-'));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } });
/* 26/12 (#2105): com a linha gigante (chart.js, 175 mil letras) o próprio `node --check` às vezes corta o fim do erro quando ele sai por um cano; num arquivo, sai
   inteiro (40 de 40). Aqui o do Node vai pra um arquivo, e o da peça (que usa o cano) vale se for o mesmo texto, ou o começo dele quando passa de um cano cheio */
const nodeCheck = (f) => new Promise((ok) => { const a = f + '.erro', fd = fs.openSync(a, 'w'), c = spawn(process.execPath, ['--check', f], { stdio: ['ignore', 'ignore', fd] }); fs.closeSync(fd); c.on('close', (k) => ok({ aprova: k === 0, erro: fs.readFileSync(a, 'utf8') })); });
const CANO = 65536, mesmoErro = (nosso, doNode) => nosso === doNode || (nosso.length >= CANO && doNode.startsWith(nosso.replace(/\uFFFD+$/, '')));
const semPid = (t) => String(t).replace(/\(node:\d+\)/g, '(node)');   /* o aviso do Node leva o número do processo */
/* compara os dois vereditos (o `node --check` de seis em seis, pra não levar o dia) */
async function comparar(arquivos) {
  const nosso = S.conferir(arquivos), ruins = new Map(nosso.ruins.map((r) => [r.arquivo, r.erro])), difere = [], do_node = new Map();
  let i = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (i < arquivos.length) { const f = arquivos[i++]; do_node.set(f, await nodeCheck(f)); } }));
  for (const f of arquivos) { const n = do_node.get(f); if (n.aprova === ruins.has(f)) difere.push(path.relative(tmp, f) + ': node --check ' + (n.aprova ? 'aprova' : 'reprova') + ', aqui o contrário'); else if (!n.aprova && !mesmoErro(semPid(ruins.get(f)), semPid(n.erro))) difere.push(path.relative(tmp, f) + ': o erro dito não é o do node --check'); }
  assert.strictEqual(nosso.aprovadosAqui + nosso.peloNode, arquivos.length, 'arquivo que não foi conferido');
  return { nosso, difere, reprovados: arquivos.filter((f) => !do_node.get(f).aprova) };
}

(async () => {
  /* ═══ A ═══ */
  const H = '#!/usr/bin/env node\n', BOM = '\ufeff';
  const CASOS = {
    cjs: "const a=require('fs');module.exports=a;", return_topo: 'return 1;', hashbang: H + 'module.exports=1;', hashbang_quebrado: H + 'const a=;', bom: BOM + 'module.exports=1;', bom_hashbang: BOM + H + 'x=1;', vazio: '',
    esm_import: "import fs from 'fs';fs;", esm_export: 'export const a=1;', esm_hashbang: H + "import fs from 'fs';fs;", esm_quebrado: "import fs from 'fs'; const a=;", await_topo: 'await Promise.resolve(1);', await_com_require: "const f=require('fs');await f;", import_meta: 'console.log(import.meta.url);', import_dinamico: "import('fs').then(()=>{});",
    invalido: 'const a = {;', cortado: 'function f(){ if(1){', escapa_do_embrulho: '});(function(){', fecha_a_funcao: '} function x(){', const_repetida: 'const a=1;const a=2;', repetida_dentro: 'function f(){ const b=1; const b=2; }', repetida_bem_dentro: 'function f(){ return function(){ let x; let x; } }',
    redeclara_require: 'const require=1;', redeclara_module: 'let module=2;', redeclara_exports: 'const exports={};', com_with: 'with({a:1}){a}', octal: 'var a=010;', octal_estrito: "'use strict';var a=010;", regex_quebrada: 'var r=/(/;', regex_flags: 'var r=/a/gg;', break_fora: 'break;', new_target: 'new.target;', super_fora: 'super.x;', comentario_html: '<!-- oi\nvar a=1;', campo_privado: 'class A{ m(){ this.#x } }', json: '{"a":1}', yield_estrito: "'use strict'; var yield=1;", nulo_no_texto: "var a='\u0000';", rotulo_repetido: 'a:a:1;', arguments_estrito: "'use strict';arguments=1;", conflito_git: '<<<<<<< HEAD\nvar a=1;\n=======\nvar a=2;\n>>>>>>> x\n',
  };
  const arquivos = [];
  for (const [pasta, tipo] of [['sem-type', '{}'], ['commonjs', '{"type":"commonjs"}'], ['module', '{"type":"module"}']]) {
    const d = path.join(tmp, pasta, 'dentro'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(tmp, pasta, 'package.json'), tipo);
    for (const [k, v] of Object.entries(CASOS)) { const f = path.join(d, k + '.js'); fs.writeFileSync(f, v); arquivos.push(f); }
  }
  { const r = await comparar(arquivos);
    assert.deepStrictEqual(r.difere, [], 'veredito diferente do node --check');
    assert.ok(r.reprovados.length >= 40 && r.reprovados.length <= arquivos.length - 40, 'os casos têm que ter dos dois: ' + r.reprovados.length + ' reprovados de ' + arquivos.length);
    assert.ok(r.nosso.aprovadosAqui >= 20, 'os CommonJS bons se aprovam aqui, sem abrir processo: ' + r.nosso.aprovadosAqui); }

  /* ═══ B ═══ arquivos de verdade, estragados (o sorteio é fixo: a falha se repete) */
  const raiz = path.join(__dirname, '..'), doRepo = [];
  (function anda(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', '.git', '.github'].includes(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) anda(p); else if (e.name.endsWith('.js')) doRepo.push(p); } })(raiz);
  doRepo.sort();
  { let n = 20261225; const sorteia = (max) => { n = (n * 16807) % 2147483647; return n % max; };
    const d = path.join(tmp, 'estragados'); fs.mkdirSync(d); const l = [];
    for (let k = 0; k < 80; k++) {
      let s = fs.readFileSync(doRepo[sorteia(doRepo.length)], 'utf8'); const p = sorteia(s.length || 1);
      if (k % 4 === 0) s = s.slice(0, p); else if (k % 4 === 1) s = s.slice(0, p) + s.slice(p + 1 + sorteia(3));
      else if (k % 4 === 2) { const q = s.indexOf('}', p); if (q >= 0) s = s.slice(0, q) + s.slice(q + 1); } else { const q = s.indexOf('\n', p); s = s.slice(0, q) + '\nconst zz=1;const zz=2;\n' + s.slice(q); }
      const f = path.join(d, 'e' + k + '.js'); fs.writeFileSync(f, s); l.push(f);
    }
    const r = await comparar(l);
    assert.deepStrictEqual(r.difere, [], 'arquivo do repositório estragado: veredito diferente do node --check');
    assert.ok(r.reprovados.length >= 40, 'os estragos têm que estragar: ' + r.reprovados.length); }

  /* ═══ C ═══ na dúvida, quem responde é o node --check */
  { const some = path.join(tmp, 'nao-existe.js'); const r = S.conferir([some]); assert.deepStrictEqual([r.ruins.length, r.peloNode], [1, 1], 'arquivo que não abre não é aprovado');
    const d = path.join(tmp, 'package-ilegivel'); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'package.json'), '{'); const f = path.join(d, 'a.js'); fs.writeFileSync(f, 'module.exports=1;');
    assert.strictEqual(S.conferir([f]).peloNode, 1, 'com o package.json ilegível não se aprova aqui'); }

  /* ═══ D ═══ o verifica */
  const v = fs.readFileSync(path.join(__dirname, 'verifica.js'), 'utf8');
  assert.ok(v.includes("const sint = require('./_sintaxe-js').conferir(js);") && v.includes("for (const r of sint.ruins) falha(path.relative(RAIZ, r.arquivo) + ' — SINTAXE QUEBRADA:"), 'o verifica confere pela peça, e o ruim é falha');
  assert.ok(/if \(sint\.aprovadosAqui \+ sint\.peloNode !== js\.length\) falha\(/.test(v), 'arquivo que não foi conferido é falha');
  console.log('ok — a sintaxe num processo só: o veredito e o erro do node --check em ' + arquivos.length + ' casos (CommonJS, módulo, hashbang, inválido) e em 80 arquivos estragados do repositório; na dúvida, quem responde é ele');
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
