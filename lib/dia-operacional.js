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

function diaSP(t) {
  if (t == null || t === '') return null;
  const d = new Date(t);
  return isNaN(d) ? null : d.toLocaleDateString('sv-SE', { timeZone: FUSO });
}

function finalizadosNoDia(conf, agora) {
  const hoje = diaSP(agora);
  if (!hoje || !conf || typeof conf !== 'object') return 0;
  let n = 0;
  for (const c of Object.values(conf)) if (c && c.conferido_em && diaSP(c.conferido_em) === hoje) n++;
  return n;
}

module.exports = { diaSP, finalizadosNoDia, FUSO };
