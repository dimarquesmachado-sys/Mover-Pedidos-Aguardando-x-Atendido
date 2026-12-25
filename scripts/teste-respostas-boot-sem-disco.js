'use strict';
/* 08/12/2026 — AS RESPOSTAS RÁPIDAS SEM DISCO NÃO DERRUBAM OS TRÊS CHECKOUTS (2ª revisão do GPT, 08/12: o bootstrap do módulo
   chama garantirDir() num setTimeout de 3 s, sem try/catch; com a pasta indisponível o mkdir lança dentro do timer — exceção
   não capturada — e o processo inteiro cai, os três checkouts junto).

   O servidor DE VERDADE (index.js) sobe com RESPOSTAS_DATA_DIR debaixo de um ARQUIVO (o mkdir falha com ENOTDIR, como num
   disco não montado): depois do timer do bootstrap o processo continua de pé, o aviso sai no log, os três checkouts
   respondem — e as respostas rápidas também (a leitura já tratava o disco; a gravação responde o erro). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { portaDeTeste } = require('./_porta-de-teste');
const raiz = path.join(__dirname, '..');

const get = (porta, p) => new Promise((ok) => {
  const r = http.get({ host: '127.0.0.1', port: porta, path: p, timeout: 15000 }, (res) => { let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => ok({ code: res.statusCode, body: b })); });
  r.on('error', (e) => ok({ code: 0, body: String(e.message) })); r.on('timeout', () => { r.destroy(); ok({ code: 0, body: 'timeout' }); });
});
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'respostas-sem-disco-'));
  const arquivo = path.join(tmp, 'nao-e-pasta');
  fs.writeFileSync(arquivo, 'x');
  const env = Object.assign({}, process.env, { ADMIN_KEY: 'adm-teste', PORT: String(await portaDeTeste()), RESPOSTAS_DATA_DIR: path.join(arquivo, 'respostas-rapidas') });
  const EMP = [['girassol-backup-offline', 'GIRABKP_CACHE_DIR'], ['amb-checkout-offline', 'AMBBKP_CACHE_DIR'], ['good-checkout-offline', 'GOODBKP_CACHE_DIR']];
  for (const [, v] of EMP) { env[v] = path.join(tmp, v); fs.mkdirSync(path.join(env[v], '123'), { recursive: true }); fs.writeFileSync(path.join(env[v], '123', 'pedido.json'), JSON.stringify({ id: 123, numero: 123, cliente: 'CLIENTE SINTETICO', itens: [] })); }
  env.TIKTOK_CACHE_DIR = path.join(tmp, 'tiktok'); fs.mkdirSync(env.TIKTOK_CACHE_DIR, { recursive: true });
  const srv = spawn(process.execPath, [path.join(raiz, 'index.js')], { cwd: raiz, env, stdio: ['ignore', 'ignore', 'pipe'] });
  let log = ''; srv.stderr.on('data', (c) => { log += c; });
  let saiu = null; srv.on('exit', (code, sinal) => { saiu = { code, sinal }; });
  const porta = Number(env.PORT);
  try {
    let pronto = false;
    for (let i = 0; i < 80 && !pronto && !saiu; i++) { await espera(500); pronto = (await get(porta, '/')).code > 0; }
    assert.ok(pronto, 'o servidor não subiu: ' + JSON.stringify(saiu) + ' ' + log.slice(-400));
    /* o timer do bootstrap (3 s depois do listen): espera o aviso — ou a queda */
    for (let i = 0; i < 40 && !saiu && !/\[respostas-rapidas\] ⚠️ {2}sem a pasta/.test(log); i++) await espera(250);
    await espera(500);
    assert.strictEqual(saiu, null, 'o servidor CAIU no bootstrap das respostas rápidas: ' + JSON.stringify(saiu) + ' — ' + (log.match(/Error[^\n]*\n[^\n]*/) || [''])[0]);
    assert.ok(/\[respostas-rapidas\] ⚠️ {2}sem a pasta .*respostas-rapidas \(ENOTDIR/.test(log), 'o aviso da pasta indisponível tinha que sair no log: ' + log.slice(-400));
    for (const [pasta] of EMP) {
      const r = await get(porta, '/' + pasta + '/pedido/123?k=adm-teste');
      assert.ok(r.code === 200 && /CLIENTE SINTETICO/.test(r.body), pasta + ': o checkout tinha que continuar respondendo (' + r.code + ')');
    }
    const rr = await get(porta, '/respostas-rapidas/api/respostas');
    assert.ok(rr.code > 0 && rr.code < 500, 'as respostas rápidas respondem (sem a chave, recusa — mas responde): ' + rr.code);
    console.log('ok — com a pasta das respostas rápidas indisponível o servidor fica de pé depois do bootstrap: avisa no log e os três checkouts respondem');
  } finally { srv.kill('SIGKILL'); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } }
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
