'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-forma-item.js — CAIXAS FECHADAS E SOLTAS DO MESMO PRODUTO NA MESMA POSIÇÃO (23/12/2026 — passo 6g4a do norte do
   estoque, docs/NORTE-ESTOQUE-INTELIGENTE.md, a decisão D22).

   O dono, perguntado se a peça solta da devolução pode ficar junto das caixas fechadas do mesmo produto: no alto, "aí tranquilo,
   manda guardar num local novo embaixo e fácil"; embaixo e com espaço, "pede pra colocar junto sim, é melhor".

   A contagem de uma posição guarda UM item por produto com uma marca só — `master` (tudo ali é caixa fechada, com as `por_caixa`).
   Pra pôr a solta junto sem perder as caixas, o item `master` ganha `soltas`: quantas das peças dele ali estão FORA de caixa.
     · `qtd` continua o total de peças da posição;
     · as caixas fechadas são (qtd − soltas) ÷ por_caixa — e isso tem que fechar em caixas inteiras;
     · sem `soltas` (toda contagem de antes de 23/12), 0: lê igual a sempre.
   Esta peça é a ÚNICA que faz essa conta: quem lia `qtd ÷ por_caixa` como "caixas" passa a perguntar aqui (o quanto cabe —
   lib/galpao-palete; a troca — lib/galpao-troca; os outros entram nos passos seguintes). Nada GRAVA `soltas` ainda (6g4b–6g4d).

   formaDoItem(it) → { caixas, soltas, por_caixa }
     · o item que não é `master` (a peça solta, ou a contagem sem a resposta): { caixas: 0, soltas: qtd, por_caixa: null };
     · `master` com as peças por caixa: as caixas fechadas e as soltas — `caixas: null` quando a conta não fecha (não se sabe quantas
       caixas inteiras há: nunca 3,2 caixas, nunca um chute);
     · `master` sem as peças por caixa: { caixas: null, soltas, por_caixa: null } (quantas caixas, não se sabe);
     · o que não dá pra ler (sem item, quantidade torta, mais soltas que peças): { caixas: null, soltas: null, por_caixa }.
   A posição das 📦 caixas COM CÓDIGO (`lpn`) não passa por aqui: cada caixa tem o registro dela (lib/galpao-estoque) e ali não entra
   peça solta (D22: só a caixa master sem código).
   soltasDe(it) → as soltas do item `master` (inteiro > 0), ou 0.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
function soltasDe(it) {
  const s = it && it.soltas;
  return it && it.master === true && Number.isInteger(s) && s > 0 ? s : 0;
}
function formaDoItem(it) {
  const q = it ? it.qtd : null;
  if (!it || !Number.isInteger(q) || q < 0) return { caixas: null, soltas: null, por_caixa: null };
  if (it.master !== true) return { caixas: 0, soltas: q, por_caixa: null };
  const pc = Number.isInteger(it.por_caixa) && it.por_caixa >= 2 ? it.por_caixa : null, s = soltasDe(it);
  if (s > q) return { caixas: null, soltas: null, por_caixa: pc };
  if (!pc) return { caixas: null, soltas: s, por_caixa: null };
  return { caixas: (q - s) % pc === 0 ? (q - s) / pc : null, soltas: s, por_caixa: pc };
}
module.exports = { formaDoItem, soltasDe };
