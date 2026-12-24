'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/fiscal/tentativas-do-dia.js — O CONTADOR "POR PEDIDO, POR DIA" DO F1/F2 E O DIA DA MEMÓRIA DOS FLUXOS
   (23/12/2026 — auditoria do Codex de 12/2026, ficha A091: "O limite diário de tentativas do F1 muda às 21h de São Paulo").

   O teto de tentativas por pedido por dia (F1_REMOVE_MAX, padrão 8) e a memória "já processei este pedido hoje" usavam os dez
   primeiros caracteres do instante em UTC. O dia UTC vira às 21h de Brasília: o pedido que tinha batido no teto às 20h59
   ganhava orçamento novo às 21h01 — e o dono lê "desistindo até a virada" como meia-noite. A rotina da virada (meia-noite de
   São Paulo) limpava a memória pela chave que já tinha mudado três horas antes.

   O dia é o do galpão (`lib/dia-operacional` › diaSP, America/Sao_Paulo), num lugar só pras três empresas:

   hojeSP()                    → 'AAAA-MM-DD' de agora em São Paulo
   criarTentativasDoDia(novo)  → função (id) → o registro do pedido NO DIA de hoje ({ dia, ...novo() }); o registro de outro
                                 dia é trocado por um zerado. `novo()` devolve os campos de quem usa (n, ultimo, ...).
                                 A chave é o id como veio: quem quer texto passa String(id).

   NÃO é a janela de datas da consulta ao Bling (getPeriodo) nem a cota do Bling: essas seguem como estavam.
   ═════════════════════════════════════════════════════════════════════ */
const { diaSP } = require('../dia-operacional');

/* acima disto o mapa joga fora os registros de outros dias (um deploy também zera) */
const LIMPAR_ACIMA_DE = 2000;

function hojeSP() { return diaSP(Date.now()); }

function criarTentativasDoDia(novo) {
  const mapa = new Map();   // id -> { dia, ... }
  return function tentativas(id) {
    const hoje = hojeSP();
    const r = mapa.get(id);
    if (r && r.dia === hoje) return r;
    if (mapa.size > LIMPAR_ACIMA_DE) { for (const [k, v] of mapa) if (v.dia !== hoje) mapa.delete(k); }
    const zerado = Object.assign({ dia: hoje }, novo());
    mapa.set(id, zerado);
    return zerado;
  };
}

module.exports = { hojeSP, criarTentativasDoDia, LIMPAR_ACIMA_DE };
