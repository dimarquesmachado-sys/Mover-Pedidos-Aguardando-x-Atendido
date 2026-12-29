'use strict';
/* lib/dividir-centavos.js — DIVIDIR UM VALOR PELOS PESOS, EM CENTAVOS (28/12/2026 — Codex, no PR #2420).
   Arredondar cada parte e pôr a sobra na última dava parte NEGATIVA: R$ 10,01 entre 50, 50 e 0 virava 5,01 + 5,01 − 0,01. Aqui cada parte é a diferença
   entre dois acumulados: a soma fecha sempre, nenhuma troca de sinal, e quem tem peso zero não leva nada (se todos têm, é por igual). */
function dividir(total, pesos) {
  const c = Math.round((Number(total) || 0) * 100), sinal = c < 0 ? -1 : 1, abs = Math.abs(c), dados = pesos.map((x) => Math.max(0, Number(x) || 0));
  const p = dados.some((x) => x > 0) ? dados : dados.map(() => 1), soma = p.reduce((s, x) => s + x, 0);
  let peso = 0, antes = 0;
  return p.map((x) => { peso += x; const ate = Math.floor(abs * peso / soma + 1e-9), d = ate - antes; antes = ate; return d ? sinal * d / 100 : 0; });
}
module.exports = { dividir };
