'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   AS AGENDAS DO PROCESSO QUE NÃO SÃO CRON DE EMPRESA (28/12/2026, auditoria do Codex A155)

   No deploy, o encerramento (lib/encerramento) parava só os crons das empresas. A vigia do ML Full, as notas e o cofre do Magalu, a renovação do TikTok, o
   canário dos tokens e o que roda minutos depois de subir eram `setTimeout`/`setInterval`/cron soltos: continuavam disparando durante a espera de 20 s, e o que
   já rodava não aparecia em "o que foi cortado". Um login renovado no segundo do corte é um login perdido (a renovação do Mercado Livre e do TikTok vale uma vez).

     depoisDe(nome, ms, fn, { unref }) · aCada(nome, ms, fn, { unref }) · noHorario(nome, expr, fn, opcoesDoCron)
         o disparo: com o serviço saindo, não começa (e o log diz); senão conta como rotina em curso, com o nome, até a promessa que `fn` devolve
         terminar. Erro vai pro log, nunca derruba. `fn` tem que devolver a promessa do trabalho DE VERDADE.
     parar() → os nomes do que estava marcado (o index.js entrega ao encerramento)

   O contexto de FUNDO (a vez no porteiro do Bling) não muda aqui: quem precisa dele continua pedindo com `emFundo`.
   Trabalho novo do processo nasce por aqui: `scripts/teste-agendas-do-processo.js` acusa o temporizador solto no index.js.
   ───────────────────────────────────────────────────────────────────────────── */
function criar(op) {
  const o = op || {}, fundo = o.fundo || require('./checkout/contexto-fundo');
  const st = o.setTimeout || ((f, ms) => setTimeout(f, ms)), si = o.setInterval || ((f, ms) => setInterval(f, ms));
  const ct = o.clearTimeout || ((t) => clearTimeout(t)), ci = o.clearInterval || ((t) => clearInterval(t));
  const cron = () => o.cron || require('node-cron');
  const marcadas = new Map(); let n = 0;   /* id → { nome, parar } */

  function disparar(nome, fn) {
    if (fundo.encerrando()) { console.log('[agendas] ' + nome + ': não começa — o serviço está saindo (volta quando ele subir)'); return Promise.resolve(null); }
    let r; try { r = fundo.acompanhar(nome, fn); } catch (e) { r = Promise.reject(e); }
    return Promise.resolve(r).catch((e) => { console.error('[agendas] ' + nome + ':', (e && e.message) || e); return null; });
  }
  const guardar = (nome, parar) => { const id = ++n; marcadas.set(id, { nome, parar }); return id; };
  const solta = (t, x) => { if (x && x.unref && t && typeof t.unref === 'function') t.unref(); return t; };

  function depoisDe(nome, ms, fn, x) {
    const id = guardar(nome, () => ct(t)), t = solta(st(() => { marcadas.delete(id); return disparar(nome, fn); }, ms), x);
    return t;
  }
  function aCada(nome, ms, fn, x) { const t = solta(si(() => disparar(nome, fn), ms), x); guardar(nome, () => ci(t)); return t; }
  function noHorario(nome, expr, fn, x) { const t = cron().schedule(expr, () => disparar(nome, fn), x); guardar(nome, () => t.stop()); return t; }
  function parar() {
    const nomes = [];
    for (const [id, m] of Array.from(marcadas)) { marcadas.delete(id); nomes.push(m.nome); try { m.parar(); } catch (e) { console.error('[agendas] parar ' + m.nome + ':', (e && e.message) || e); } }
    return nomes;
  }
  return { depoisDe, aCada, noHorario, parar };
}

module.exports = Object.assign(criar(), { criar });
