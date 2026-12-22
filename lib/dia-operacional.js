'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/dia-operacional.js — O DIA DO GALPÃO (22/12/2026 — auditoria do Codex de 12/2026, ficha A018: "A contagem de
   finalizados do dia muda às 21h de Brasília").

   O "finalizados hoje" do painel do checkout comparava os dez primeiros caracteres do instante em UTC; o 🕘 Histórico da mesma
   tela usa o dia de São Paulo. Às 21h05 o contador já não contava a manhã do mesmo dia — e, na manhã seguinte, contava as
   finalizações da noite anterior. O dia do galpão é o de `America/Sao_Paulo`, num lugar só:

   diaSP(t)                        → 'AAAA-MM-DD' do instante `t` (ms ou ISO) em São Paulo | null (o que não é data)
   finalizadosNoDia(conf, agora)   → quantos registros de `conf` ({ id: { conferido_em } }) foram finalizados no dia de
                                     São Paulo do instante `agora`; o registro sem a hora (ou com hora ilegível) não conta
   O Histórico do painel (lib/checkout/painel/painel-galpao.html › hDiaSP) usa a mesma conta, no navegador.
   ═════════════════════════════════════════════════════════════════════ */

const FUSO = 'America/Sao_Paulo';

/* (Codex #1450) UM formatador pro processo: o `toLocaleDateString` com fuso monta um a cada chamada — com 10 mil finalizados
   guardados (o arquivo guarda 30 dias ou mais) e a /lista pedida a cada 20 s, a conta segurava o servidor por ~2 s.
   O sv-SE escreve a data como AAAA-MM-DD */
const FORMATO = new Intl.DateTimeFormat('sv-SE', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
/* dois instantes do mesmo dia de São Paulo nunca ficam mais longe que isto (um dia, com folga pra uma virada de horário de verão) */
const JANELA_MS = 26 * 3600 * 1000;

function diaSP(t) {
  if (t == null || t === '') return null;
  const d = new Date(t);
  return isNaN(d) ? null : FORMATO.format(d);
}

function finalizadosNoDia(conf, agora) {
  const hoje = diaSP(agora);
  if (!hoje || !conf || typeof conf !== 'object') return 0;
  const ag = new Date(agora).getTime();
  let n = 0;
  for (const c of Object.values(conf)) {
    if (!c || !c.conferido_em) continue;
    const t = new Date(c.conferido_em).getTime();
    /* (o registro de outro dia — quase todos — nem chega no formatador) */
    if (t > ag - JANELA_MS && t < ag + JANELA_MS && diaSP(t) === hoje) n++;
  }
  return n;
}

module.exports = { diaSP, finalizadosNoDia, FUSO };
