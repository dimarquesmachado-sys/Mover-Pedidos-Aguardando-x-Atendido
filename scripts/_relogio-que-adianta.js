'use strict';
/* 26/12/2026 — O RELÓGIO QUE ADIANTA (docs/OTIMIZACAO-ACTIONS.md, etapa 8). Quase todo o tempo da bateria era espera: a pausa do ritmo
   do Bling, a nova tentativa, o prazo — contra um Bling de mentira que responde na hora. Quem dá `require` nisto na PRIMEIRA linha do
   teste ganha setTimeout, setInterval e Date num relógio que PULA a espera quando não há mais nada acontecendo.
   A espera não some: quem dormiu 30 s vê 30 s no Date, a ordem é a dos prazos, e um prazo curto demais (ou que sumiu) continua
   reprovando. O que muda é só ninguém ficar parado.
   Nada de verdade em curso: com um arquivo, uma rede, um servidor aberto ou outro processo em andamento a hora NÃO pula — vale o relógio
   de verdade, e a resposta real nunca perde pra um prazo adiantado. O timer com unref() também não faz a hora pular.
   Não troca: o que roda dentro de um `vm` com relógio próprio, performance.now, process.hrtime, node:timers/promises, nem a hora dos
   arquivos no disco. Trabalho assíncrono de zlib ou de crypto o Node não conta como "em curso": teste que depende dele não usa isto.
   RELOGIO_DE_VERDADE=1 desliga: o mesmo teste, esperando de verdade (pra comparar os dois). */
const util = require('util');

function criar() {
  const st = global.setTimeout, ct = global.clearTimeout, si = global.setInterval, ci = global.clearInterval, DataReal = global.Date, imediato = global.setImmediate;
  const horaReal = DataReal.now;   /* guardada: o teste que troca o Date.now não mexe na hora deste relógio */
  const fila = new Set();
  let salto = 0, seq = 0, calma = 0, marcada = null;
  const agora = () => horaReal.call(DataReal) + salto;
  let hora = agora;
  const PARADOS = new Set(['TTYWrap', 'PipeWrap']);   /* a saída do teste (a volta deste relógio já saiu da lista quando pergunta) */
  const emCurso = () => process.getActiveResourcesInfo().some((r) => !PARADOS.has(r));

  class Espera {
    constructor(fn, ms, args, repete) {
      if (typeof fn !== 'function') throw new TypeError('o setTimeout pede uma função');
      const n = Number(ms); this.ms = n >= 1 && n <= 2147483647 ? Math.trunc(n) : 1;   /* (a regra do Node) */
      this.fn = fn; this.args = args; this.repete = repete; this.segura = true; this.armar();
    }
    armar() { this.em = agora() + this.ms; this.n = ++seq; fila.add(this); marcar(); return this; }
    ref() { this.segura = true; if (fila.has(this)) marcar(); return this; }
    unref() { this.segura = false; return this; }
    hasRef() { return this.segura; }
    refresh() { if (fila.has(this)) this.armar(); return this; }
    close() { fila.delete(this); return this; }
    [Symbol.toPrimitive]() { return this.n; }
    [Symbol.dispose]() { this.close(); }
  }
  const primeira = () => { let p = null; for (const e of fila) if (!p || e.em < p.em || (e.em === p.em && e.n < p.n)) p = e; return p; };
  const alguemSegura = () => { for (const e of fila) if (e.segura) return true; return false; };
  /* a próxima volta: já (`ms` ausente) ou daqui a `ms` de verdade; sem ninguém segurando o processo, ela também não segura */
  function marcar(ms) {
    if (marcada) { if (ms !== undefined) return; marcada.solta(); }
    const segura = alguemSegura();
    /* (dentro de um timer de verdade o Node conta o próprio timer como "em curso": ele só marca a volta seguinte) */
    const h = ms === undefined ? imediato(volta) : st(() => { marcada = null; marcar(); }, ms);
    if (!segura) h.unref();
    marcada = { solta: () => (ms === undefined ? global.clearImmediate(h) : ct(h)) };
  }
  function volta() {
    marcada = null;
    const p = primeira(); if (!p) return;
    const falta = p.em - agora();
    if (falta > 0) {
      if (!alguemSegura()) { calma = 0; return marcar(falta); }          /* só timer com unref(): a hora de verdade */
      if (emCurso()) { calma = 0; return marcar(1); }                     /* há algo de verdade em andamento: espera por ele */
      if (++calma < 2) return marcar();                                   /* duas voltas do laço sem nada: só então pula */
      salto += falta;
    }
    calma = 0;
    if (p.repete) p.armar(); else fila.delete(p);
    marcar();
    p.fn(...p.args);
  }
  const trocas = {
    setTimeout: Object.assign((fn, ms, ...a) => new Espera(fn, ms, a, false), { [util.promisify.custom]: (ms, v) => new Promise((ok) => new Espera(ok, ms, [v], false)) }),
    setInterval: (fn, ms, ...a) => new Espera(fn, ms, a, true),
    clearTimeout: (x) => { if (x instanceof Espera) x.close(); else ct(x); },
    clearInterval: (x) => { if (x instanceof Espera) x.close(); else ci(x); },
    Date: new Proxy(DataReal, {
      construct: (D, a, novo) => Reflect.construct(D, a.length ? a : [agora()], novo === trocas.Date ? D : novo),
      apply: () => new DataReal(agora()).toString(),
      get: (D, k) => (k === 'now' ? hora : Reflect.get(D, k)),
      set: (D, k, v) => { if (k === 'now') { hora = v; return true; } return Reflect.set(D, k, v); },   /* o teste que põe o Date.now dele */
    }),
  };
  return { trocas, reais: { setTimeout: st, clearTimeout: ct, setInterval: si, clearInterval: ci, Date: DataReal }, adiantado: () => salto };
}

const ligado = process.env.RELOGIO_DE_VERDADE !== '1';
const R = ligado ? criar() : null;
if (R) Object.assign(global, R.trocas);
module.exports = { ligado, reais: R ? R.reais : { setTimeout, clearTimeout, setInterval, clearInterval, Date }, adiantado: () => (R ? R.adiantado() : 0) };
