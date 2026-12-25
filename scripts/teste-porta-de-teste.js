'use strict';
/* 25/12/2026 — a porta de cada teste (scripts/_porta-de-teste.js): fora da faixa do sistema, pula a ocupada, não repete, processos
   vizinhos não se encontram, e nenhum teste volta a sortear porta. */
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { execFile } = require('child_process');
const P = require('./_porta-de-teste');
const ouvir = (porta) => new Promise((ok, erro) => { const s = net.createServer(); s.once('error', erro); s.listen(porta, () => ok(s)); });
const fechar = (s) => new Promise((ok) => s.close(ok));

(async () => {
  /* A: a faixa — abaixo das portas que o Linux dá sozinho (32768 em diante) e acima das reservadas */
  assert.ok(P.INICIO >= 1024 && P.FIM <= 32768 && P.FIM > P.INICIO, 'a faixa entrou na do sistema: ' + P.INICIO + '-' + P.FIM);

  /* B: a mesma porta não sai duas vezes, e sai livre */
  const a = await P.portaDeTeste(), b = await P.portaDeTeste();
  assert.notStrictEqual(a, b, 'a mesma porta saiu duas vezes pro mesmo teste');
  for (const x of [a, b]) assert.ok(x >= P.INICIO && x < P.FIM, 'fora da faixa: ' + x);

  /* C: a ocupada é pulada (quem ocupa ouve como o servidor ouve) */
  { const ocupada = b + 1 < P.FIM ? b + 1 : P.INICIO;
    let s = null; try { s = await ouvir(ocupada); } catch (e) { assert.strictEqual(e.code, 'EADDRINUSE'); }   /* (outro já ocupa: serve igual) */
    try {
      assert.strictEqual(await P.livre(ocupada), false, 'disse livre a que está ocupada');
      assert.notStrictEqual(await P.portaDeTeste(), ocupada, 'devolveu a porta ocupada');
    } finally { if (s) await fechar(s); } }

  /* D: processos vizinhos começam em lotes que não se tocam — por uma volta inteira de números de processo */
  { const vistos = new Set(), volta = (P.FIM - P.INICIO) / P.LOTE;
    for (let pid = 5000; pid < 5000 + volta; pid++) { const l = P.loteDo(pid); assert.ok(l >= P.INICIO && l + P.LOTE <= P.FIM && (l - P.INICIO) % P.LOTE === 0, 'lote torto: ' + l); vistos.add(l); }
    assert.strictEqual(vistos.size, volta, 'dois processos vizinhos no mesmo lote'); }

  /* E: de verdade — doze processos ao mesmo tempo, cada um OUVINDO na sua: nenhum encontra o outro */
  { const codigo = "const {portaDeTeste}=require(" + JSON.stringify(path.join(__dirname, '_porta-de-teste.js')) + ");portaDeTeste().then((p)=>{require('net').createServer().listen(p,()=>{console.log(p);setTimeout(()=>process.exit(0),700);}).on('error',(e)=>{console.error(e.code);process.exit(1);});});";
    const uma = () => new Promise((ok, erro) => execFile(process.execPath, ['-e', codigo], { timeout: 20000 }, (e, out, err) => e ? erro(new Error('processo caiu: ' + err)) : ok(Number(out))));
    const portas = await Promise.all(Array.from({ length: 12 }, uma));
    assert.strictEqual(new Set(portas).size, 12, 'dois processos na mesma porta: ' + portas.join(', ')); }

  /* F: nenhum teste volta a sortear a porta (a faixa sorteada foi a causa do vermelho) */
  { const raiz = path.join(__dirname, '..'), ruins = [];
    for (const dir of ['scripts', 'test']) for (const f of fs.readdirSync(path.join(raiz, dir)).filter((x) => x.endsWith('.js') && x !== path.basename(__filename))) {
      fs.readFileSync(path.join(raiz, dir, f), 'utf8').split('\n').forEach((l, i) => { if (/\bporta\w*\b[^;]*Math\.random\(|\bPORT\b[^;]*Math\.random\(/i.test(l)) ruins.push(dir + '/' + f + ':' + (i + 1)); });
    }
    assert.deepStrictEqual(ruins, [], 'porta sorteada — use `await portaDeTeste()` de scripts/_porta-de-teste.js'); }

  console.log('ok — a porta de cada teste: fora da faixa do sistema, pula a ocupada, não repete, doze processos juntos sem se encontrar, e ninguém sorteia');
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
