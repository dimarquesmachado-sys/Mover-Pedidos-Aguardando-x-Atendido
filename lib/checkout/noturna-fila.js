'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/checkout/noturna-fila.js — A MADRUGADA DE UMA EMPRESA DE CADA VEZ, E A QUE O REINÍCIO CORTOU CONTINUA (27/12/2026)

   O log do servidor de 27/12, às 04:02:37: "FATAL ERROR: Reached heap limit … JavaScript heap out of memory". A Girassol (desde as 3h30) e a AMBTotal (desde as 3h45) refaziam
   dias do Flex, e a GOOD (desde as 4h) refazia os últimos 3 dias: as três no passo mais pesado da noite, no mesmo processo. Ele caiu, e o que faltava das três não rodou (da GOOD,
   quase tudo). A madrugada ficava "interrompida" até a noite seguinte.

   1. A FILA: quem chega com outra rodando espera a vez, na ordem de chegada (Girassol, AMBTotal, GOOD). O horário de cada uma é o mesmo; o que muda é quando ela começa.
      Uma que travar não segura as outras pra sempre: depois de `tetoMs` a próxima entra.
   2. A RETOMADA: minutos depois de o serviço subir, cada empresa vê se a madrugada DESTA noite foi cortada no meio (continua da etapa em que parou) ou nem começou (o serviço estava
      reiniciando no minuto dela). Só de madrugada: a partir das 5h45 a cota do Bling é da operação, e o que faltou fica pra próxima noite. Isso vale na hora em que a vez CHEGA,
      também pra noite normal: quem esperou e chegou à vez depois disso não começa (Codex #2163). A disparada à mão pelo admin roda sempre.

   3. A CAÇA DA MAGALU (28/12/2026): ela roda de hora em hora e mexe nas mesmas linhas do histórico, então o backfill não começa com ela rodando. Com a fila, a hora em que cada
      madrugada começa muda toda noite: em 28/12 a da AMBTotal chegou aos últimos 3 dias às 4h35, o minuto da caça, desistiu, e o 27/12 ficou com 7 vendas no histórico. Agora a
      caça de hora em hora cede enquanto a madrugada DAQUELA empresa roda (a hora seguinte cobre os mesmos 3 dias), e a madrugada espera a caça que já tinha começado.

     criar({ tetoMs?, relogio?, agora? }) → { naVez(quem, fn) → Promise do fn, quemEsta() → 'girassol' | null, esperando() → ['amb', …] }
     FILA: a fila única do processo (quem usa é lib/checkout/noturna-empresa › criar)
     naMadrugadaDe(empresa) → true com a madrugada dela rodando agora
     esperarCaca(empresa, rodando) → só dentro da madrugada da empresa: espera `rodando()` virar false, até 10 min (lib/checkout/backfill-rodar e o resgate)
     registrar(noturna) · depoisDoBoot() → { empresa: 'retomada' | 'perdida' | null } — index.js, minutos depois de subir
   ═════════════════════════════════════════════════════════════════════ */
const { AsyncResource } = require('async_hooks');
const FUNDO = require('./contexto-fundo');
const TETO_MS = 2.5 * 3600000;       /* a mais longa medida (Girassol, 27/12) levava ~45 min */
const ATE_MINUTO = 5 * 60 + 45;      /* às 6h começam os ciclos do checkout */

function criar({ tetoMs = TETO_MS, relogio = setTimeout, agora = Date.now, encerrando = FUNDO.encerrando } = {}) {
  const fila = []; let atual = null;
  function anda() {
    if (atual || !fila.length || encerrando()) return;   /* o serviço está saindo: a que esperava não começa, e retoma quando ele voltar */
    const eu = atual = fila.shift(); let t = null;
    const solta = () => { if (t) clearTimeout(t); if (atual === eu) { atual = null; anda(); } };
    t = relogio(() => { console.error('[NOTURNA] a madrugada de ' + eu.quem + ' passou de ' + Math.round(tetoMs / 60000) + ' min — a próxima da fila entra'); solta(); }, tetoMs);
    if (t && t.unref) t.unref();
    eu.desde = agora();
    Promise.resolve().then(eu.fn).then(eu.ok, eu.ruim).then(solta);
  }
  return {
    /* a que espera é chamada de dentro da que acabou: o `bind` mantém o nome dela (contexto de fundo), que é por quem o porteiro da cota do Bling a conhece */
    naVez: (quem, fn) => new Promise((ok, ruim) => { fila.push({ quem, fn: AsyncResource.bind(fn), ok, ruim }); anda(); }),
    quemEsta: () => (atual ? atual.quem : null),
    esperando: () => fila.map((x) => x.quem),
  };
}

/* o relógio de São Paulo: { dia: 'AAAA-MM-DD', minuto: minutos desde a meia-noite } */
function emSP(ms) {
  const [dia, hora] = new Date(ms).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).split(' '), [h, m] = hora.split(':').map(Number);
  return { dia, minuto: h * 60 + m };
}
/* a hora da operação: de 5h45 até as 18h05 (a fronteira de lib/checkout/contexto-fundo) a cota do Bling é dela */
const naOperacao = (ms) => { const m = emSP(ms).minuto; return m >= ATE_MINUTO && m < 18 * 60 + 5; };
/* o que a madrugada guardada (`u`, o _noturna_ultima.json) pede agora: 'retomada' (foi cortada nesta noite), 'perdida' (o horário de hoje passou e ela não começou) ou null.
   `horario` = 'HH:MM' da empresa. Sem madrugada guardada não se sabe de nada: a primeira noite é a do relógio */
function pendente(u, horario, agora) {
  const h = /^(\d{2}):(\d{2})$/.exec(String(horario || '')), ini = u && u.inicio ? Date.parse(u.inicio) : NaN;
  if (!h || !isFinite(ini)) return null;
  const n = emSP(agora), marcado = Number(h[1]) * 60 + Number(h[2]), i = emSP(ini);
  if (n.minuto >= ATE_MINUTO || n.minuto < marcado) return null;
  if (i.dia === n.dia && i.minuto >= marcado) return u.interrompida && (u.retomadas || 0) < 3 ? 'retomada' : null;
  return 'perdida';
}

const FILA = criar(), CACA_TETO_MS = 10 * 60000;
/* a fila guarda quem está pelo NOME que a tela mostra ("AMBTotal"), e quem pergunta conhece a empresa pelo id ("amb") */
function naMadrugadaDe(empresa, fila = FILA) {
  const quem = fila.quemEsta(); if (!quem) return false;
  let nome = null; try { nome = require('./config-empresa').configCheckout(empresa).nomeEmpresa; } catch (e) { /* fora do contrato: só pelo id */ }
  return quem === empresa || (!!nome && quem === nome);
}
async function esperarCaca(empresa, rodando, o) {
  const { fila = FILA, espera = (ms) => new Promise((r) => setTimeout(r, ms)), passoMs = 5000, tetoMs = CACA_TETO_MS } = o || {};
  if (!naMadrugadaDe(empresa, fila)) return false;   /* fora da madrugada ninguém fica pendurado: quem chama ouve "adiado", como antes */
  for (let ms = 0; rodando() && ms < tetoMs && !FUNDO.encerrando(); ms += passoMs) { if (!ms) console.log('[NOTURNA] ' + empresa + ': esperando a caça da Magalu acabar'); await espera(passoMs); }
  return !rodando();
}

const _noturnas = new Map();
function registrar(n) { _noturnas.set(n.empresa, n); return n; }
/* na ordem do horário de cada uma. Não espera terminar: quem chama é o arranque do serviço */
function depoisDoBoot(agora = Date.now()) {
  const saida = {};
  for (const n of [..._noturnas.values()].sort((a, b) => String(a.horario).localeCompare(String(b.horario)))) {
    try { saida[n.empresa] = n.retomar(agora); } catch (e) { saida[n.empresa] = null; console.error('[NOTURNA] ' + n.empresa + ': a retomada não começou:', (e && e.message) || e); }
  }
  return saida;
}
module.exports = { criar, FILA, naMadrugadaDe, esperarCaca, CACA_TETO_MS, pendente, naOperacao, registrar, depoisDoBoot, ATE_MINUTO, TETO_MS, _limpar: () => _noturnas.clear() };
