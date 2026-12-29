'use strict';
// 13/10 — contexto de FUNDO das chamadas ao Bling: as rotinas AGENDADAS rodam dentro dele e o blingGet/blingWrite
// (lib/checkout/base-funcoes) pede a vez ao porteiro so ai — a tela do galpao, fora do contexto, nao muda.
// Modulo (e nao global): o require e o mesmo pra todos, entao a instancia e uma so no processo — sem estado global
// (scripts/teste-estado-sem-global.js: as tres empresas rodam no mesmo processo).
const { AsyncLocalStorage } = require('async_hooks');
const contexto = new AsyncLocalStorage();
/* 15/11 (auditoria do Codex, P2 nº 9 — encerramento): toda rotina de fundo passa por aqui, então aqui se sabe O QUE ESTÁ
   RODANDO (nome e desde quando) e aqui se fecha a porta quando o processo está encerrando: rotina que começaria durante o
   encerramento é PULADA (não se começa trabalho que o SIGTERM vai cortar no meio). lib/encerramento lê `emCurso()` pra
   esperar o que já roda terminar antes de sair, e registra o que não deu tempo. */
const _emCurso = new Map();   /* id → { servico, desde } */
let _seq = 0;
let _encerrando = false;
function emCurso() { return Array.from(_emCurso.values()).map((x) => ({ servico: x.servico, desde: x.desde, segundos: Math.round((Date.now() - Date.parse(x.desde)) / 1000) })); }
function marcarEncerrando() { _encerrando = true; }
function encerrando() { return _encerrando; }
// roda `fn` como FUNDO, com o nome que aparece no por_servico do porteiro
function emFundo(servico, fn) {
  const nome = String(servico || 'mp');
  /* Codex #901: devolve um resultado ADIADO explícito (e não null, que quem executa fatias leria como sucesso). O motor
     de backfill (lib/backfill-fatiado) devolve a fatia pra fila com `desfecho: 'adiado'`. */
  if (_encerrando) { console.log('[fundo] ' + nome + ': não começa — o processo está encerrando (a rotina volta no próximo boot/agenda)'); return { ok: false, adiado: true, desfecho: 'adiado', motivo: 'processo encerrando' }; }
  return _emCursoAteAcabar(nome, () => contexto.run({ fundo: true, servico: nome }, fn));
}
/* 28/12 (Codex A155): o trabalho que não é da fila do fundo (renovar um login, a série do ML Full, que tem o ritmo dela) também é esperado e dito no
   encerramento. Mesma porta e mesma conta do emFundo, sem o contexto: não muda a vez dele no Bling */
function acompanhar(servico, fn) {
  const nome = String(servico || 'mp');
  if (_encerrando) return { ok: false, adiado: true, desfecho: 'adiado', motivo: 'processo encerrando' };
  return _emCursoAteAcabar(nome, fn);
}
function _emCursoAteAcabar(nome, fn) {
  const id = ++_seq; _emCurso.set(id, { servico: nome, desde: new Date().toISOString() });
  let r;
  try { r = fn(); }
  catch (e) { _emCurso.delete(id); throw e; }
  if (r && typeof r.then === 'function') return r.finally(() => _emCurso.delete(id));
  _emCurso.delete(id); return r;
}
// embrulha um callback de temporizador pra rodar como FUNDO
function comoFundo(servico, fn) { return () => emFundo(servico, fn); }
// 13/10 (dono: 'rotina pesada so fora do horario do galpao') — o deploy de meio-dia disparava a pesca de tarifas de 14
// dias e a sincronizacao de custos EM PLENO GALPAO (o porteiro mostrou girassol.agendador com 106 liberadas e 203
// esperas as 12h). Atraso de uma rotina de POS-DEPLOY: se agora (Sao Paulo) e horario do galpao (7h-18h), espera ate as
// 18h05; fora disso, o atraso original. `agoraFn` so pra teste.
/* 24/10 (dono: "pode colocar pra rodar, não precisa parar de sábado não"; a regra dele sempre foi "depois das 18h OU fim
   de semana") — SÁBADO e DOMINGO (em São Paulo) não têm galpão a proteger: rotina pesada roda o dia todo. Antes a janela
   olhava só a hora e tratava o sábado como dia útil — o ano da GOOD parou às 7h de um sábado esperando as 18h05.
   GALPAO_OPERA_FIM_DE_SEMANA=1 volta a proteger o fim de semana (se um dia o galpão passar a abrir). */
function ehFimDeSemanaSP(quando) {
  if (process.env.GALPAO_OPERA_FIM_DE_SEMANA === '1') return false;
  const dia = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(quando);
  return dia === 'Sat' || dia === 'Sun';
}
function adiarForaDoGalpao(msOriginal, agoraFn) {
  const agora = agoraFn ? agoraFn() : new Date();
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(agora);
  const h = Number((partes.find((x) => x.type === 'hour') || {}).value || 0) % 24;
  const m = Number((partes.find((x) => x.type === 'minute') || {}).value || 0);
  // Codex #677: vale a hora em que a rotina VAI RODAR (agora + atraso), nao a de agora — deploy as 6h50 com atraso de
  // 15 min cairia as 7h05, ja com o galpao aberto
  const minAgora = h * 60 + m;
  const minRoda = (minAgora + Math.ceil(msOriginal / 60000)) % (24 * 60);
  /* 24/10: a rotina vai rodar num sábado ou domingo (agora + atraso) → sem galpão, sem adiar */
  if (ehFimDeSemanaSP(new Date(agora.getTime() + Math.max(0, Number(msOriginal) || 0)))) return msOriginal;
  /* Codex #719: a fronteira é 18h05 (a mesma da janelaRotinaPesada) — às 18h00-18h04 o galpão ainda está protegido */
  if (minRoda < 7 * 60 || minRoda >= 18 * 60 + 5) return msOriginal;
  const ateAs1805 = ((18 * 60 + 5) - minAgora) * 60 * 1000;
  return Math.max(msOriginal, ateAs1805);
}
/* 15/10 (Codex #696) — JANELA da rotina pesada que COMEÇA agora: fechada das 7h00 às 18h04 em SP
   (a fronteira de 18h05 é a mesma que o adiarForaDoGalpao usa pra agendar — sem os 5 min de folga,
   quem acordasse às 18h00-18h04 rodaria colado no fim do galpão). Devolve { ok, esperaMs, motivo }. */
function janelaRotinaPesada(agoraFn) {
  const agora = agoraFn ? agoraFn() : new Date();
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(agora);
  const pt = (t) => Number((partes.find((x) => x.type === t) || {}).value || 0);
  const seg = (pt('hour') % 24) * 3600 + pt('minute') * 60 + pt('second');
  if (seg < 7 * 3600 || seg >= 18 * 3600 + 5 * 60) return { ok: true };
  if (ehFimDeSemanaSP(agora)) return { ok: true };   /* 24/10: sábado e domingo não têm galpão */
  return { ok: false, esperaMs: ((18 * 3600 + 5 * 60) - seg) * 1000, motivo: 'galpão em operação — volta às 18h05' };
}
/* 19/10 (Codex #716): rotina DIÁRIA pesada, ancorada FORA do horário do galpão. O jeito antigo (setTimeout adiado +
   setInterval de 24 h registrado já no boot) acertava só o primeiro tiro: com um deploy ao meio-dia, o 1º ia pras 18h05,
   mas o intervalo — contado do boot — batia ao meio-dia do dia seguinte e todo dia depois, em pleno galpão. Agora o
   intervalo nasce DO tiro adiado (ancorado nele) e cada execução ainda confere a janela: se cair no horário do galpão
   (relógio do servidor mudou, processo pausado...), reagenda pra fora dele em vez de rodar. */
function agendarDiarioForaDoGalpao(fn, atrasoMs, opts) {
  const o = opts || {};
  const st = o.setTimeout || setTimeout, si = o.setInterval || setInterval;
  const agoraFn = o.agoraFn;
  /* lê o adiamento pelo export (como os demais chamadores fazem) — quem testa o AGENDAMENTO troca o relógio por lá */
  const _adiar = (ms) => module.exports.adiarForaDoGalpao(ms, agoraFn);
  const rodar = () => {
    const espera = _adiar(0);
    if (espera > 0) { st(rodar, espera); return; }   /* caiu no galpão: empurra pra fora, sem rodar */
    /* Codex #901: devolve a promessa — o timer embrulhado em comoFundo só enxerga (e a drenagem só espera) o que ele devolve */
    try { const r = fn(); if (r && typeof r.catch === 'function') return r.catch(() => {}); return r; } catch (e) {}
  };
  st(() => { const r = rodar(); si(rodar, 24 * 3600 * 1000); return r; }, _adiar(Number(atrasoMs) || 0));
}

module.exports = { contexto, emFundo, acompanhar, comoFundo, adiarForaDoGalpao, janelaRotinaPesada, agendarDiarioForaDoGalpao, ehFimDeSemanaSP, emCurso, marcarEncerrando, encerrando };
