'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/leitor-isolado.js — LER UM ARQUIVO QUE VEIO DE FORA SEM PÔR O SERVIDOR EM RISCO (26/12/2026 — a revisão de segurança do DRE)

   O dono: "faz um check do DRE completo, segurança, falhas de escrita, otimização, se alguém consegue atacar de fora".
   O PDF ou o Excel que o fornecedor manda por e-mail é aberto e lido aqui dentro, no processo que também é o checkout das três empresas. Medido: um PDF de 1 KB
   montado de propósito segurava o servidor por 7 segundos (e o tempo dobrava a cada letra a mais), e um de 300 KB passava de 700 MB de memória aberto.

   Agora a leitura roda numa linha separada (worker), uma por vez, com PRAZO e TETO DE MEMÓRIA. Passou de um dos dois, ela é encerrada no meio e quem pediu recebe o
   motivo; o checkout nem percebe. A linha fica pronta pro próximo arquivo e se encerra sozinha depois de parada.

   (28/12/2026) O TETO É DO SERVIDOR, E NÃO DO ARQUIVO. O dono subiu 13 papéis pequenos do mês e 8 voltaram "não consegui ler este arquivo por dentro": o servidor já estava com 459 MB, a
   um passo do teto de 470, e qualquer leitura parava no meio, como se o PDF de 100 KB fosse o culpado. Agora, sem folga pra ler, primeiro se faz uma limpeza da memória (no máximo uma
   por minuto); se ainda assim não couber, a resposta é 'ocupado' com `cheio: true`: tente depois. 'memoria' é só do arquivo que cresceu de verdade.

     criar({ modulo, funcao, prazoMs?, memoriaMB?, tetoMB?, folgaMB?, filaMax?, paradaMs?, memoria?, limpar? }) → ler(pedido) → Promise<{ ok: true, r } | { ok: false, motivo: 'prazo' | 'memoria' | 'erro' | 'ocupado', cheio? }>
       folgaMB: quanto uma leitura comum ocupa (medido: 30 a 40 MB). Sem isso sobrando até o teto, ela nem começa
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

/* a limpeza é uma só pro processo inteiro, por mais leitores que haja: ela para o servidor por uma fração de segundo */
const MB = 1048576, ENTRE_LIMPEZAS = 60000, CHEIO = Object.freeze({ ok: false, motivo: 'ocupado', cheio: true });
let limpou = -Infinity;
async function limpeza() { if (typeof global.gc !== 'function' || Date.now() - limpou < ENTRE_LIMPEZAS) return; limpou = Date.now(); global.gc(); await new Promise((k) => setTimeout(k, 250)); }   /* (a memória volta pro sistema um instante depois) */

function criar({ modulo, funcao, prazoMs = 20000, memoriaMB = 180, tetoMB = 470, folgaMB = 50, filaMax = 3, paradaMs = 30000, memoria = () => process.memoryUsage().rss, limpar = limpeza }) {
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
  const semFolga = () => memoria() > (tetoMB - folgaMB) * MB;
  async function um(pedido) {
    clearTimeout(parada);
    if (semFolga()) { await encerrar(); await limpar(); if (semFolga()) return CHEIO; }   /* (a linha parada também ocupa) */
    return lerJa(pedido);
  }
  const lerJa = (pedido) => new Promise((pronto) => {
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
      vigia = setInterval(() => { const m = memoria(); if (m - antes > memoriaMB * MB || m > tetoMB * MB) parar('memoria'); }, 40);
      linha.postMessage(pedido);
    } catch (e) { parar('erro'); }
  });
  return (pedido) => {
    if (esperando > filaMax) return Promise.resolve({ ok: false, motivo: 'ocupado' });   /* (o que está sendo lido também conta) */
    esperando++; const r = vez.then(() => um(pedido)).finally(() => { esperando--; }); vez = r; return r;
  };
}
module.exports = { criar };
