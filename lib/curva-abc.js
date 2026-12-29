'use strict';
/* ─────────────────────────────────────────────────────────────────────────────
   A CURVA ABC (28/12/2026, auditoria do Codex A121) — uma régua só pro dashboard (TOP Produtos) e pro Plano de Compra.

   Ordena pelo faturamento do período. A classe de cada produto sai do que os MAIORES que ele já somaram:
     A = antes dele, menos de 80% do faturamento · B = de 80% a menos de 95% · C = o resto (e quem não faturou).
   O produto que CRUZA a linha dos 80% fica em A. Antes a conta somava o próprio produto e só então olhava a linha: o único produto
   vendido do período "passava de 95%" e caía em C — filtrando a curva A, o plano saía vazio, com investimento zero. O maior
   faturamento do período é sempre A.

   curvaAbc(itens, fat) → Map(item → 'A' | 'B' | 'C'); `fat(item)` é o faturamento dele.
   A tela do dashboard (painel/dashboard.html) tem a mesma conta pro período curto, que é calculado no navegador:
   `scripts/teste-curva-abc.js` roda as duas com os mesmos produtos.
   ───────────────────────────────────────────────────────────────────────────── */
const LIMITE_A = 0.80, LIMITE_B = 0.95;
const FOLGA = 1e-9;   /* a soma de centavos em ponto flutuante: 79,99999999% é 80% */

function curvaAbc(itens, fat) {
  const valor = (x) => { const v = Number(fat(x)); return v > 0 && isFinite(v) ? v : 0; };
  const ordem = (Array.isArray(itens) ? itens : []).slice().sort((a, b) => valor(b) - valor(a));
  const total = ordem.reduce((s, x) => s + valor(x), 0);
  const saida = new Map();
  let antes = 0;   /* quem não faturou vem depois de todos: antes dele já está o total inteiro (C) */
  for (const x of ordem) {
    const parte = total > 0 ? antes / total : 1;
    saida.set(x, parte < LIMITE_A - FOLGA ? 'A' : parte < LIMITE_B - FOLGA ? 'B' : 'C');
    antes += valor(x);
  }
  return saida;
}

module.exports = { curvaAbc, LIMITE_A, LIMITE_B };
