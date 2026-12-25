'use strict';
/* 24/12/2026 (Codex A322) — a entrada da Toolbox sai do contrato. Uma quarta empresa declarada SÓ no contrato: o teste
   da extensão a acusa; coladas as duas linhas que o comando escreve, o MESMO teste passa inteiro. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const raiz = path.join(__dirname, '..');
const { entradaDaToolbox, jaNaToolbox, LISTAS_PROPRIAS } = require('../lib/empresas/ficha-toolbox');
const { TB_EMPRESAS } = require('../toolbox-extensao/tb-empresas.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tbx-'));
const roda = (args, env) => { const r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', env: { ...process.env, ...env } }); return { code: r.status, saida: r.stdout + r.stderr }; };
try {
  for (const p of ['toolbox-extensao', 'lib/empresas']) fs.cpSync(path.join(raiz, p), path.join(dir, p), { recursive: true });
  fs.mkdirSync(path.join(dir, 'scripts'));
  for (const f of ['empresa.js', 'teste-toolbox-ficha-empresas.js']) fs.copyFileSync(path.join(raiz, 'scripts', f), path.join(dir, 'scripts', f));
  const contrato = JSON.parse(fs.readFileSync(path.join(raiz, 'contrato-empresas.json'), 'utf8'));
  /* aspas no nome: a linha é colada em JavaScript */
  contrato.empresas.serrana = { ...contrato.empresas.good, id_canonico: 'serrana', nome: "D'Ávila \"Serrana\"", aliases: ['serrana', 'serr'], slug_http: '/serrana', prefixo_env: 'SERRANA_', prefixo_env_historico: {}, prefixo_fiscal: 'SERRANA_', sufixo_tabelas: '_serrana', capacidades: ['fiscal', 'checkout', 'ml'] };
  const grava = () => fs.writeFileSync(path.join(dir, 'contrato-empresas.json'), JSON.stringify(contrato));
  grava();
  const env = { CONTRATO_EMPRESAS_ARQ: path.join(dir, 'contrato-empresas.json') };

  const antes = roda(['scripts/teste-toolbox-ficha-empresas.js'], env);
  assert.ok(antes.code !== 0 && /empresa\.js toolbox serrana/.test(antes.saida), 'empresa só no contrato: o teste da extensão acusa e diz o comando');

  const cli = roda(['scripts/empresa.js', 'toolbox', 'serr'], env);
  assert.strictEqual(cli.code, 0, 'o comando atende pelo apelido: ' + cli.saida.slice(-300));
  const linha = cli.saida.split('\n').find((l) => l.startsWith('  "serrana": {'));
  const ordem = /TB_ORDEM: (\S+)/.exec(cli.saida);
  assert.ok(linha && ordem, 'escreve as duas linhas');
  assert.ok(/Sem Madeira Madeira/.test(cli.saida) && /blingFull/.test(cli.saida) && /manifest\.json/.test(cli.saida) && /ANTES de instalar[\s\S]*Respostas Rápidas → respostas-rapidas\/index\.js[\s\S]*Frágil → fragil\/data\.js/.test(cli.saida), 'e diz o que fica desligado e o que fazer depois');

  const arq = path.join(dir, 'toolbox-extensao', 'tb-empresas.js');
  let tb = fs.readFileSync(arq, 'utf8');
  const fecho = '\n};\n/* a ordem', lista = "'amb'];";
  assert.ok(tb.split(fecho).length === 2 && tb.split(lista).length === 2, 'os dois lugares de colar existem uma vez');
  tb = tb.replace(fecho, () => '\n' + linha + fecho).replace(lista, () => "'amb', " + ordem[1] + '];');
  fs.writeFileSync(arq, tb);
  const depois = roda(['scripts/teste-toolbox-ficha-empresas.js'], env);
  assert.strictEqual(depois.code, 0, 'coladas as duas linhas, o teste da extensão passa inteiro: ' + depois.saida.slice(-600));

  const nova = JSON.parse('{' + linha.trim().replace(/,$/, '') + '}').serrana;
  assert.deepStrictEqual(nova, { nome: "D'Ávila \"Serrana\"", curto: "D'Ávila \"Serrana\"", emoji: '🏬', canonico: 'serrana', aliases: ['serr'], checkout: 'serrana-checkout-offline', devolucoes: '/serrana', fiscal: '/serrana', respostas: { loja: 'SERRANA', instancia: 'serrana' }, sem: ['mm', 'bling', 'mlfull'] }, 'a ficha');
  assert.ok(/já está/.test(roda(['scripts/empresa.js', 'toolbox', 'serrana'], env).saida), 'colada, não manda colar de novo');

  const plano = roda(['scripts/empresa.js', 'plano', 'serrana'], env).saida;
  assert.ok(/8\. Extensão \(Toolbox\):\n   ✓ já está/.test(plano), 'o plano diz que já está');
  fs.copyFileSync(path.join(raiz, 'toolbox-extensao', 'tb-empresas.js'), arq);
  assert.ok(roda(['scripts/empresa.js', 'plano', 'serrana'], env).saida.includes(linha), 'e, sem ela, o plano traz a linha');

  contrato.empresas.serrana.capacidades.push('madeira-madeira'); grava();
  assert.ok(/"sem":\["bling","mlfull"\]/.test(roda(['scripts/empresa.js', 'toolbox', 'serrana'], env).saida), 'com Madeira Madeira no contrato, o módulo sai ligado');

  const fora = roda(['scripts/empresa.js', 'toolbox', 'nao-existe'], env);
  assert.ok(fora.code === 1 && /não está no contrato/.test(fora.saida), 'fora do contrato: não inventa');
  assert.strictEqual(roda(['scripts/empresa.js', 'constructor', 'serrana'], env).code, 2, 'comando desconhecido mostra o uso');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

/* Codex #1737 — o aviso das listas próprias é verdade hoje; quando uma delas abrir, ele tem que sair */
assert.deepStrictEqual(LISTAS_PROPRIAS.map((l) => l.modulo), ['Respostas Rápidas', 'Frágil']);
for (const l of LISTAS_PROPRIAS) for (const t of l.trechos) assert.ok(fs.readFileSync(path.join(raiz, l.arquivo), 'utf8').includes(t), l.arquivo + ' não tem mais a lista fixa de empresas: tire ' + l.modulo + ' de LISTAS_PROPRIAS');

for (const id of ['girassol', 'good', 'ambtotal']) assert.ok(jaNaToolbox(id), id + ' já está na Toolbox (pelo id do contrato)');
/* a regra confere com as empresas de hoje, no que não é nome histórico */
const good = entradaDaToolbox('gimpo');
for (const k of ['canonico', 'checkout', 'fiscal']) assert.strictEqual(good.ficha[k], TB_EMPRESAS.good[k], 'GOOD: ' + k + ' igual ao escrito à mão');
assert.deepStrictEqual(good.ficha.aliases, TB_EMPRESAS.good.aliases);
assert.strictEqual(entradaDaToolbox('ambtotal').ficha.devolucoes, TB_EMPRESAS.amb.devolucoes);
console.log('OK: a entrada da Toolbox sai do contrato, e com ela colada a quarta empresa passa no teste da extensão');
