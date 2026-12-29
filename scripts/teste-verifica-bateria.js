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
    const feitos = await B.rodarBateria(lista, { n, prazoMs: 1500, log: (m) => saida.push(m), falha: (m) => { saida.push('  ✗ ' + m); falhas.push(m); } });
    let agora = 0, max = 0;
    for (const l of fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean)) { agora += l.startsWith('ini ') ? 1 : -1; if (l.startsWith('ini ')) max = Math.max(max, agora); }
    return { saida, falhas, max, feitos };
  };
  const r2 = await rodar(2);
  assert.deepStrictEqual(r2.saida.map((l) => (/^  \(/.test(l) ? 'dois' : (l.startsWith('  ✓') ? '✓ ' : '✗ ') + /teste-[a-e]\.js/.exec(l)[0])),
    ['dois', '✓ teste-a.js', '✗ teste-b.js', '✓ teste-c.js', '✗ teste-d.js', '✗ teste-e.js'], 'na ordem da lista (o c termina antes do a, e sai depois dele): ' + JSON.stringify(r2.saida));
  assert.ok(r2.falhas[0].endsWith('linha 1\nquebrou-b\n') && /falta a dependência "pacote-que-nao-existe"/.test(r2.falhas[1]) && /passou de 2 s — parado/.test(r2.falhas[2]), JSON.stringify(r2.falhas).replace(/Cannot find module/g, 'sem o módulo')); /* (a frase do Node aqui pareceria um teste que não carregou) */
  assert.strictEqual(r2.max, 2, 'dois juntos, nunca mais');
  assert.deepStrictEqual(r2.feitos, { descobertos: 5, executados: 5 }, 'conta todos: o verde, o vermelho, o sem dependência e o parado no prazo');
  /* 28/12/2026 (Codex A341): a falha diz o MOTIVO e ONDE, e não só o fim da saída */
  { const longo = "const assert=require('assert');" + "console.log('caminho: '+'x'.repeat(5000));" + "assert.deepStrictEqual([false,false],[true,true],'o carrinho perdeu a caixa CAR-3-01 — '+'y'.repeat(900));";
    fs.writeFileSync(path.join(tmp, 'teste-l.js'), longo);
    fs.writeFileSync(path.join(tmp, 'teste-m.js'), "console.log('FALHA o caso 7: esperava 3, veio 2');for(let i=0;i<60000;i++)console.log('ok caso '+i);process.exitCode=1;");
    fs.writeFileSync(path.join(tmp, 'teste-n.js'), "console.log('comecei');console.log('z'.repeat(3000));setInterval(()=>{},1000);");
    const f = []; await B.rodarBateria(['teste-l.js', 'teste-m.js', 'teste-n.js'].map((nome) => ({ dir: tmp, nome })), { n: 1, prazoMs: 2500, log: () => {}, falha: (m) => f.push(m) });
    assert.ok(/teste-l\.js — AssertionError \[ERR_ASSERTION\]: o carrinho perdeu a caixa CAR-3-01/.test(f[0]) && /\n      em \S*teste-l\.js:1\n/.test(f[0]) && /fim da saída: …/.test(f[0]) && f[0].length < 1100, 'A341: a comparação longa: ' + f[0]);
    assert.ok(/teste-m\.js — FALHA o caso 7: esperava 3, veio 2/.test(f[1]), 'A341: a 1ª falha no meio de uma saída enorme: ' + f[1].slice(0, 200));
    assert.ok(/passou de 3 s — parado/.test(f[2]) && f[2].length < 700, 'o parado no prazo: ' + f[2]);
    const E = "x\n".repeat(400) + "TypeError: Cannot read properties of undefined (reading 'sku')\n    at Object.<anonymous> (node:internal/x:1:2)\n    at f (/r/node_modules/p/i.js:3:4)\n    at colocar (" + path.join(__dirname, '..', 'lib', 'galpao-separacao.js') + ":77:9)\n    at g (" + __filename + ":5:1)\n" + "w\n".repeat(300);
    assert.ok(/^TypeError: Cannot read .*\n      em lib\/galpao-separacao\.js:77\n/.test(B.resumoDaFalha(E)), 'a 1ª linha do projeto (nem do Node, nem de pacote): ' + B.resumoDaFalha(E).slice(0, 200)); }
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
  /* 25/12: o grupo — o que o teste abriu sai com ele. O "servidor" de mentira herda a saída do teste (é o caso que prendia a bateria) */
  const TEM_PROC = fs.existsSync('/proc/self/environ');   /* sem ele (macOS) a peça para só o grupo do teste: achar quem se separou não se cobra lá */
  if (process.platform !== 'win32') {
    const { spawn } = require('child_process');
    const vive = (pid) => { try { process.kill(pid, 0); } catch (e) { return false; }
      /* morto que ninguém recolheu (zumbi) não está vivo */
      try { return !/^State:\s*Z/m.test(fs.readFileSync('/proc/' + pid + '/status', 'utf8')); } catch (e) { return fs.existsSync('/proc/self') ? false : true; } };
    const sumiu = async (pid) => { for (let i = 0; i < 100 && vive(pid); i++) await new Promise((r) => setTimeout(r, 20)); return !vive(pid); };
    const abre = (arq, depois) => "const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'inherit'});require('fs').writeFileSync(" + JSON.stringify(path.join(tmp, arq)) + ",String(c.pid));" + depois;
    const pidDe = (arq) => Number(fs.readFileSync(path.join(tmp, arq), 'utf8'));
    fs.writeFileSync(path.join(tmp, 'teste-g1.js'), abre('g1.pid', 'setInterval(()=>{},1000);'));
    fs.writeFileSync(path.join(tmp, 'teste-g2.js'), abre('g2.pid', "console.log('feito');process.exit(0);"));
    const saida = [], falhas = [];
    const correu = B.rodarBateria(['teste-g1.js', 'teste-g2.js'].map((nome) => ({ dir: tmp, nome })), { n: 2, prazoMs: 1500, log: (m) => saida.push(m), falha: (m) => falhas.push(m) });
    let tm; const preso = new Promise((r) => { tm = setTimeout(() => r('preso'), 15000); });
    const fimDela = await Promise.race([correu.then(() => 'ok'), preso]); clearTimeout(tm);
    const g1 = pidDe('g1.pid'), g2 = pidDe('g2.pid');
    try {
      assert.strictEqual(fimDela, 'ok', 'a bateria ficou esperando o processo que o teste deixou aberto');
      assert.ok(falhas.length === 1 && /teste-g1\.js/.test(falhas[0]) && /passou de 2 s — parado/.test(falhas[0]), 'o que estourou é vermelho: ' + JSON.stringify(falhas));
      assert.ok(saida.includes('  ✓ teste-g2.js'), 'o que terminou bem segue verde: ' + JSON.stringify(saida));
      assert.ok(await sumiu(g1), 'o servidor do teste que estourou o prazo continua vivo');
      assert.ok(await sumiu(g2), 'o servidor que o teste esqueceu aberto continua vivo');
    } finally { for (const p of [g1, g2]) { try { process.kill(p, 'SIGKILL'); } catch (e) { /* já saiu */ } } }
    /* interrompida no meio: ninguém fica pra trás, e quem chamou vê que foi interrompida */
    fs.writeFileSync(path.join(tmp, 'teste-g3.js'), abre('g3.pid', 'setInterval(()=>{},1000);'));
    const chama = "require(" + JSON.stringify(path.join(__dirname, 'verifica-bateria.js')) + ").rodarBateria([{dir:" + JSON.stringify(tmp) + ",nome:'teste-g3.js'}],{n:1,prazoMs:60000,log(){},falha(){}});";
    const mae = spawn(process.execPath, ['-e', chama], { stdio: 'ignore' });
    const saiu = new Promise((r) => mae.on('exit', (c) => r(c)));
    for (let i = 0; i < 300 && !(fs.existsSync(path.join(tmp, 'g3.pid')) && pidDe('g3.pid')); i++) await new Promise((r) => setTimeout(r, 20));
    const g3 = pidDe('g3.pid');
    try { mae.kill('SIGTERM'); assert.strictEqual(await saiu, 143, 'interrompida: tem que sair dizendo que foi (143)'); assert.ok(await sumiu(g3), 'a bateria interrompida deixou o servidor do teste vivo'); }
    finally { try { process.kill(g3, 'SIGKILL'); } catch (e) { /* já saiu */ } }
    /* Codex #1898: bateria dentro de bateria (duas camadas) — parada a de fora, no prazo ou interrompida, ninguém de dentro fica vivo */
    if (TEM_PROC) { const bat = JSON.stringify(path.join(__dirname, 'verifica-bateria.js'));
      const camada = (arq, dentro) => fs.writeFileSync(path.join(tmp, arq), "require(" + bat + ").rodarBateria([{dir:" + JSON.stringify(tmp) + ",nome:" + JSON.stringify(dentro) + "}],{n:1,prazoMs:60000,log(){},falha(){}});");
      const pronto = async (arq) => { for (let i = 0; i < 300 && !(fs.existsSync(path.join(tmp, arq)) && pidDe(arq)); i++) await new Promise((r) => setTimeout(r, 20)); return pidDe(arq); };
      for (const [k, como] of [['p', 'prazo'], ['s', 'sinal']]) {
        const eu = "require('fs').writeFileSync(" + JSON.stringify(path.join(tmp, k + '-teste.pid')) + ",String(process.pid));";
        fs.writeFileSync(path.join(tmp, 'teste-' + k + '3.js'), eu + abre(k + '-servidor.pid', 'setInterval(()=>{},1000);'));
        camada('teste-' + k + '2.js', 'teste-' + k + '3.js'); camada('teste-' + k + '1.js', 'teste-' + k + '2.js');
        const item = { dir: tmp, nome: 'teste-' + k + '1.js' };
        let dentro = [];
        if (como === 'prazo') {
          const f = []; const roda = B.rodarBateria([item], { n: 1, prazoMs: 3000, log: () => {}, falha: (m) => f.push(m) });
          dentro = [await pronto(k + '-teste.pid'), await pronto(k + '-servidor.pid')]; await roda;
          assert.ok(f.length === 1 && /parado/.test(f[0]), 'a de fora estourou o prazo: ' + JSON.stringify(f));
        } else {
          const fora = spawn(process.execPath, ['-e', "require(" + bat + ").rodarBateria([" + JSON.stringify(item) + "],{n:1,prazoMs:60000,log(){},falha(){}});"], { stdio: 'ignore' });
          const saiuFora = new Promise((r) => fora.on('exit', (c) => r(c)));
          dentro = [await pronto(k + '-teste.pid'), await pronto(k + '-servidor.pid')];
          fora.kill('SIGINT'); assert.strictEqual(await saiuFora, 130, 'Ctrl+C: sai com 130');
        }
        try { for (const p of dentro) assert.ok(await sumiu(p), como + ': parada a bateria de fora, o processo de dentro (' + p + ') continua vivo'); }
        finally { for (const p of dentro) { try { process.kill(p, 'SIGKILL'); } catch (e) { /* já saiu */ } } }
      } }
    /* Codex #1898 (3ª): quem se separou do grupo sem passar pela bateria também sai: vale a marca do ambiente, não um registro */
    if (TEM_PROC) { fs.writeFileSync(path.join(tmp, 'teste-m1.js'), "const cp=require('child_process');const c=cp.spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',detached:true});c.unref();require('fs').writeFileSync(" + JSON.stringify(path.join(tmp, 'm1.pid')) + ",String(c.pid));process.exit(0);");
      const f = []; await B.rodarBateria([{ dir: tmp, nome: 'teste-m1.js' }], { n: 1, prazoMs: 5000, log: () => {}, falha: (m) => f.push(m) });
      const m1 = pidDe('m1.pid');
      try { assert.deepStrictEqual(f, []); assert.ok(await sumiu(m1), 'o processo em grupo próprio continua vivo'); } finally { try { process.kill(m1, 'SIGKILL'); } catch (e) { /* já saiu */ } } }
    /* a marca é a de CADA teste: parar um não para o vizinho, nem quem tem a marca parecida */
    if (TEM_PROC) { const solto = (v) => spawn(process.execPath, ['-e', "console.log('no ar');setInterval(()=>{},1000)"], { stdio: ['ignore', 'pipe', 'ignore'], detached: true, env: Object.assign({}, process.env, { BATERIA_TESTE: v }) });
      const base = 'm' + process.pid + '-', a = solto(base + 'cima:' + base + '1:' + base + 'dentro'), b = solto(base + 'cima:' + base + '10');
      try { await Promise.all([a, b].map((x) => new Promise((r) => x.stdout.once('data', r))));
        assert.deepStrictEqual([B.gruposDaMarca(base + '1'), B.gruposDaMarca(base + '10'), B.gruposDaMarca(base + 'cima').length, B.gruposDaMarca(base + 'nenhuma')], [[a.pid], [b.pid], 2, []]); }
      finally { for (const x of [a, b]) x.kill('SIGKILL'); } }
    assert.deepStrictEqual([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')], [0, 0], 'terminada, a bateria devolve os sinais');
  }
  /* 26/12 (Codex, no Devoluções #734): o repositório é só leitura — de qualquer jeito e em qualquer processo; ler, e escrever na temporária, pode.
     Num repositório de MENTIRA, com a bateria e a trava copiadas pra dentro (Codex #1987): com a trava desligada, as tentativas escrevem —
     e não podem estragar arquivo de verdade, nem a prova de mutação seguinte. Cada tentativa tem o arquivo só dela. */
  { const mini = path.join(tmp, 'mini'), dir = path.join(mini, 'scripts'), fora = path.join(tmp, 'fora'), j = JSON.stringify; fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(fora);
    for (const f of ['verifica-bateria.js', '_repo-so-leitura.js']) fs.copyFileSync(path.join(__dirname, f), path.join(dir, f));
    const K = 'fs.constants.', casos = { escreve: (v) => `fs.writeFileSync(${v},'x')`, junta: (v) => `fs.appendFileSync(${v},'x')`, cria: (v, n) => `fs.writeFileSync(${n},'x')`, abre: (v) => `fs.closeSync(fs.openSync(${v},'r+'))`,
      esvazia: (v) => `fs.closeSync(fs.openSync(${v},${K}O_RDONLY|${K}O_TRUNC))`, criaNumero: (v, n) => `fs.closeSync(fs.openSync(${n},${K}O_RDONLY|${K}O_CREAT))`, copia: (v, n) => `fs.copyFileSync(__filename,${n})`, moveDaqui: (v) => `fs.renameSync(${v},require('os').tmpdir()+'/x')`,
      movePraCa: (v, n) => `fs.writeFileSync(require('os').tmpdir()+'/y','x');fs.renameSync(require('os').tmpdir()+'/y',${n})`, apaga: (v) => `fs.unlinkSync(${v})`, volta: (v) => `fs.writeFile(${v},'x',(e)=>{if(e)throw e;})`,
      promessa: (v) => `fs.promises.writeFile(${v},'x').catch((e)=>{console.error(e);process.exit(1);})`, promessaAbre: (v) => `fs.promises.open(${v},'a').then((h)=>h.close()).catch((e)=>{console.error(e);process.exit(1);})`,
      neto: (v) => `const r=require('child_process').spawnSync(process.execPath,['-e',${j('require("fs").writeFileSync(process.argv[1],"x")')},${v}],{encoding:'utf8'});console.error(r.stderr);process.exit(r.status)`,
      livre: (v) => `const t=require('os').tmpdir();fs.copyFileSync(${v},t+'/c');fs.writeFileSync(t+'/d','x');fs.closeSync(fs.openSync(${v},'r'));fs.closeSync(fs.openSync(${v},${K}O_RDONLY));fs.createReadStream(${v}).resume()` };
    const nomes = Object.keys(casos), alvo = (n) => path.join(mini, n + '.json'), novo = (n) => path.join(mini, n + '.novo');
    for (const n of nomes) { fs.writeFileSync(alvo(n), 'original'); fs.writeFileSync(path.join(fora, 'teste-w-' + n + '.js'), "const fs=require('fs');" + casos[n](j(alvo(n)), j(novo(n)))); }
    const falhas = [];
    await require(path.join(dir, 'verifica-bateria.js')).rodarBateria(nomes.map((n) => ({ dir: fora, nome: 'teste-w-' + n + '.js' })), { n: 4, prazoMs: 20000, log: () => {}, falha: (m) => falhas.push(m) });
    assert.deepStrictEqual(falhas.map((f) => /teste-w-(\w+)\.js/.exec(f)[1]), nomes.filter((n) => n !== 'livre'), 'escrever no repositório tem que reprovar, e só isso: ' + falhas.join('\n'));
    assert.deepStrictEqual(nomes.filter((n) => !fs.existsSync(alvo(n)) || fs.readFileSync(alvo(n), 'utf8') !== 'original' || fs.existsSync(novo(n))), [], 'nada pode ter sido escrito'); }
  /* o verifica usa a peça */
  const v = fs.readFileSync(path.join(__dirname, 'verifica.js'), 'utf8');
  assert.ok(v.includes("await require('./verifica-bateria').rodarBateria(bateria, { log: (m) => console.log(m), falha });") && !/execFileSync\(process\.execPath, \[path\.join\(item\.dir/.test(v), 'o verifica roda a bateria pela peça');
  if (!TEM_PROC) console.log('⚠ sem /proc nesta máquina: a parte de achar quem se separou do grupo NÃO foi conferida (no CI, Linux, é)');
  assert.ok(/if \(feitos\.executados !== bateria\.length\) falha\(/.test(v), 'o verifica tem que falhar se a bateria não executou tudo o que achou');
  /* seis de cada vez só no CI; o padrão de quem roda na mão (dois) está conferido acima */
  assert.ok(/^ +VERIFICA_PARALELO: '6'$/m.test(fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'verifica.yml'), 'utf8')), 'o CI roda seis testes de cada vez');
  _fim = true;
  console.log('ok — a bateria do verifica: dois testes de cada vez (um processo cada, nunca mais que n), o resultado na ordem da lista, o vermelho, a dependência que falta e o prazo estourado; o que o teste abriu sai com ele; VERIFICA_PARALELO=1 é o um por vez');
})().catch((e) => { console.error(e); process.exit(1); });
