'use strict';
/* 11/12/2026 — A BATERIA DO VERIFICA, DOIS TESTES DE CADA VEZ (scripts/verifica-bateria.js). O dono: "Tem como resolver isso pra nunca
   ficar perdendo tempo, esse tempo todo parado?". Prova, com testes de mentira numa pasta temporária: cada um no processo dele; até
   `n` juntos (nunca mais), e com n=1 um por vez; o resultado na ORDEM DA LISTA (não na de quem termina primeiro); o vermelho com o fim
   da saída; a dependência que falta nomeada; o que passa do prazo é parado e é falha; o padrão (VERIFICA_PARALELO) e o teto.
   Codex #1237: cada teste com a pasta temporária SÓ DELE — dois testes juntos que escrevem o MESMO nome no os.tmpdir() (o backup:
   apelido + data) não se atropelam, e a pasta sai quando o teste termina. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const B = require('./verifica-bateria');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'verifica-bateria-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
(async () => {
  const LOG = path.join(tmp, 'marcas.log');
  const t = (nome, corpo) => fs.writeFileSync(path.join(tmp, nome), "const fs=require('fs');fs.appendFileSync(" + JSON.stringify(LOG) + ",'ini " + nome + "\\n');" + corpo);
  const fim = (nome) => "fs.appendFileSync(" + JSON.stringify(LOG) + ",'fim " + nome + "\\n');";
  t('teste-a.js', "setTimeout(()=>{" + fim('teste-a.js') + "},400);");
  t('teste-b.js', "console.log('linha 1');console.error('quebrou-b');" + fim('teste-b.js') + "process.exit(1);");
  t('teste-c.js', "setTimeout(()=>{" + fim('teste-c.js') + "},100);");
  t('teste-d.js', fim('teste-d.js') + "require('pacote-que-nao-existe');");
  t('teste-e.js', "setInterval(()=>{},1000);");
  const lista = ['teste-a.js', 'teste-b.js', 'teste-c.js', 'teste-d.js', 'teste-e.js'].map((nome) => ({ dir: tmp, nome }));
  const rodar = async (n) => {
    fs.writeFileSync(LOG, '');
    const saida = [], falhas = [];
    await B.rodarBateria(lista, { n, prazoMs: 1500, log: (m) => saida.push(m), falha: (m) => { saida.push('  ✗ ' + m); falhas.push(m); } });
    let agora = 0, max = 0;
    for (const l of fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean)) { agora += l.startsWith('ini ') ? 1 : -1; if (l.startsWith('ini ')) max = Math.max(max, agora); }
    return { saida, falhas, max };
  };
  const r2 = await rodar(2);
  assert.deepStrictEqual(r2.saida.map((l) => (/^  \(/.test(l) ? 'dois' : (l.startsWith('  ✓') ? '✓ ' : '✗ ') + /teste-[a-e]\.js/.exec(l)[0])),
    ['dois', '✓ teste-a.js', '✗ teste-b.js', '✓ teste-c.js', '✗ teste-d.js', '✗ teste-e.js'], 'na ordem da lista (o c termina antes do a, e sai depois dele): ' + JSON.stringify(r2.saida));
  assert.ok(r2.falhas[0].endsWith('linha 1\nquebrou-b\n') && /falta a dependência "pacote-que-nao-existe"/.test(r2.falhas[1]) && /passou de 2 s — parado/.test(r2.falhas[2]), JSON.stringify(r2.falhas));
  assert.strictEqual(r2.max, 2, 'dois juntos, nunca mais');
  const r1 = await rodar(1);
  assert.deepStrictEqual([r1.max, r1.falhas.length, r1.saida[0]], [1, 3, '  ✓ teste-a.js'], 'n=1: um por vez, como antes (sem a linha dos dois)');
  /* o padrão: VERIFICA_PARALELO, senão os núcleos (no máximo 2); entre 1 e 8 */
  const antes = process.env.VERIFICA_PARALELO;
  try {
    delete process.env.VERIFICA_PARALELO; assert.strictEqual(B.quantos(), Math.min(2, os.cpus().length || 1));
    process.env.VERIFICA_PARALELO = '1'; assert.strictEqual(B.quantos(), 1);
    process.env.VERIFICA_PARALELO = '99'; assert.strictEqual(B.quantos(), 8);
    process.env.VERIFICA_PARALELO = 'x'; assert.strictEqual(B.quantos(), Math.min(2, os.cpus().length || 1));
    assert.strictEqual(B.quantos(3), 3);
  } finally { if (antes === undefined) delete process.env.VERIFICA_PARALELO; else process.env.VERIFICA_PARALELO = antes; }
  assert.strictEqual(B.PRAZO_MS, 120000, 'o prazo de cada teste é o de antes (2 min)');
  /* Codex #1237: os dois juntos escrevem o mesmo nome no os.tmpdir(), esperam, conferem que é o deles e apagam (como o backup) */
  { const PASTAS = path.join(tmp, 'pastas.log');
    const mesmoNome = (eu) => "const fs=require('fs'),os=require('os'),path=require('path');const f=path.join(os.tmpdir(),'backup-teste.tar.gz');"
      + "fs.appendFileSync(" + JSON.stringify(PASTAS) + ",os.tmpdir()+'\\n');fs.writeFileSync(f,'" + eu + "');"
      + "setTimeout(()=>{const v=fs.readFileSync(f,'utf8');fs.unlinkSync(f);if(v!=='" + eu + "'){console.error('pisaram: '+v);process.exit(1);}},300);";
    fs.writeFileSync(path.join(tmp, 'teste-t1.js'), mesmoNome('um')); fs.writeFileSync(path.join(tmp, 'teste-t2.js'), mesmoNome('dois'));
    const falhas = [];
    await B.rodarBateria([{ dir: tmp, nome: 'teste-t1.js' }, { dir: tmp, nome: 'teste-t2.js' }], { n: 2, prazoMs: 5000, log: () => {}, falha: (m) => falhas.push(m) });
    assert.deepStrictEqual(falhas, [], 'dois testes juntos com o mesmo nome no os.tmpdir() se atropelaram');
    const pastas = fs.readFileSync(PASTAS, 'utf8').split('\n').filter(Boolean);
    assert.ok(pastas.length === 2 && pastas[0] !== pastas[1] && pastas.every((p) => p !== os.tmpdir() && path.basename(p).startsWith('bateria-')), 'cada teste com a pasta dele: ' + pastas.join(', '));
    assert.ok(pastas.every((p) => !fs.existsSync(p)), 'a pasta do teste fica pra trás depois dele'); }
  /* o verifica usa a peça */
  const v = fs.readFileSync(path.join(__dirname, 'verifica.js'), 'utf8');
  assert.ok(v.includes("await require('./verifica-bateria').rodarBateria(bateria, { log: (m) => console.log(m), falha });") && !/execFileSync\(process\.execPath, \[path\.join\(item\.dir/.test(v), 'o verifica roda a bateria pela peça');
  _fim = true;
  console.log('ok — a bateria do verifica: dois testes de cada vez (um processo cada, nunca mais que n), o resultado na ordem da lista, o vermelho, a dependência que falta e o prazo estourado; VERIFICA_PARALELO=1 é o um por vez');
})().catch((e) => { console.error(e); process.exit(1); });
