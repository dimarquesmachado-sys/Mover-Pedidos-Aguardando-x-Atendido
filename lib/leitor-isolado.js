'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/leitor-isolado.js — LER UM ARQUIVO QUE VEIO DE FORA SEM PÔR O SERVIDOR EM RISCO (26/12/2026 — a revisão de segurança do DRE)

   O dono: "faz um check do DRE completo, segurança, falhas de escrita, otimização, se alguém consegue atacar de fora".
   O PDF ou o Excel que o fornecedor manda por e-mail é aberto e lido aqui dentro, no processo que também é o checkout das três empresas. Medido: um PDF de 1 KB
   montado de propósito segurava o servidor por 7 segundos (e o tempo dobrava a cada letra a mais), e um de 300 KB passava de 700 MB de memória aberto.

   Agora a leitura roda numa linha separada (worker), uma por vez, com PRAZO e TETO DE MEMÓRIA. Passou de um dos dois, ela é encerrada no meio e quem pediu recebe o
   motivo; o checkout nem percebe. A linha fica pronta pro próximo arquivo e se encerra sozinha depois de parada.

     criar({ modulo, funcao, prazoMs?, memoriaMB?, tetoMB?, filaMax?, paradaMs?, memoria? }) → ler(pedido) → Promise<{ ok: true, r } | { ok: false, motivo: 'prazo' | 'memoria' | 'erro' | 'ocupado' }>
       memoriaMB: quanto o processo pode crescer durante a leitura · tetoMB: o total do processo (o servidor tem 512 MB)
       filaMax: quantos esperam a vez. Cada um segura o arquivo inteiro na memória: passou disso, 'ocupado' na hora (Codex #2042)
       modulo: o caminho inteiro do arquivo (require.resolve), escrito no código — nunca vem de quem pede
       pedido: o único parâmetro da função; o Buffer chega Buffer (sozinho ou num campo do objeto)
   ═══════════════════════════════════════════════════════════════════════════════ */
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const buf = (x) => (x instanceof Uint8Array && !Buffer.isBuffer(x) ? Buffer.from(x.buffer, x.byteOffset, x.byteLength) : x);
const comBuffer = (p) => { if (!p || typeof p !== 'object' || p instanceof Uint8Array) return buf(p); const o = {}; for (const k of Object.keys(p)) o[k] = buf(p[k]); return o; };

if (!isMainThread && workerData && workerData.leitorIsolado) {
  const f = require(workerData.modulo)[workerData.funcao];
  parentPort.on('message', async (pedido) => { let m; try { m = { ok: true, r: await f(comBuffer(pedido)) }; } catch (e) { m = { ok: false, motivo: 'erro' }; } parentPort.postMessage(m); });
}

function criar({ modulo, funcao, prazoMs = 20000, memoriaMB = 180, tetoMB = 470, filaMax = 3, paradaMs = 30000, memoria = () => process.memoryUsage().rss }) {
  let linha = null, atual = null, vez = Promise.resolve(), parada = null, esperando = 0;
  const encerrar = () => { const w = linha; linha = null; return w ? w.terminate().catch(() => {}) : Promise.resolve(); };
  function abrir() {
    /* (env vazio: as chaves do servidor não entram lá) */
    const w = new Worker(__filename, { workerData: { leitorIsolado: true, modulo, funcao }, env: {}, resourceLimits: { maxOldGenerationSizeMb: memoriaMB } });
    const diz = (r, matar) => { if (linha === w && atual) atual(r, matar); };
    w.on('message', (m) => diz(m, false));
    w.on('error', (e) => { diz({ ok: false, motivo: e && e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'memoria' : 'erro' }, true); if (linha === w) linha = null; });
    w.on('exit', () => { diz({ ok: false, motivo: 'erro' }, true); if (linha === w) linha = null; });
    return w;
  }
  const um = (pedido) => new Promise((pronto) => {
    clearTimeout(parada);
    const antes = memoria(); let prazo, vigia;
    atual = async (r, matar) => {
      atual = null; clearTimeout(prazo); clearInterval(vigia);
      if (matar) await encerrar();   /* (espera a memória dela voltar antes do próximo) */
      else { linha.unref(); parada = setTimeout(encerrar, paradaMs); parada.unref(); }
      pronto(r);
    };
    const parar = (motivo) => { if (atual) atual({ ok: false, motivo }, true); };
    try {
      if (!linha) linha = abrir();
      linha.ref();
      prazo = setTimeout(() => parar('prazo'), prazoMs);
      vigia = setInterval(() => { const m = memoria(); if (m - antes > memoriaMB * 1048576 || m > tetoMB * 1048576) parar('memoria'); }, 40);
      linha.postMessage(pedido);
    } catch (e) { parar('erro'); }
  });
  return (pedido) => {
    if (esperando > filaMax) return Promise.resolve({ ok: false, motivo: 'ocupado' });   /* (o que está sendo lido também conta) */
    esperando++; const r = vez.then(() => um(pedido)).finally(() => { esperando--; }); vez = r; return r;
  };
}
module.exports = { criar };
