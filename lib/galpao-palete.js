'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-palete.js — COMO MONTAR O PALETE COM AS CAIXAS MASTER (15/12/2026 — passo 6a do WMS, docs/NORTE-WMS.md)

   O dono: "outra coisa que você precisa fazer também é como o funcionário vai colocar a caixa no pallet, entende? Se ele vai
   colocar de lado, se vão ser tipo cada andar com 5 caixas, com meia dúzia, e quantos andares ele vai conseguir colocar para que
   possa caber em algum dos níveis aí dos porta-pallets"; e "e aquele negócio do palete, como organizar as caixas, do modo mais
   otimizado possível num palete". É o que os WMS chamam de TI × HI: quantas caixas numa CAMADA do palete (o TI) e quantas
   camadas (o HI) — a camada sai daqui; quantas camadas, da altura de carga do nível (lib/galpao-medidas › cargaPalete).

   O PALETE MONTADO (o dono, 15/12): o PBR de 1,00 × 1,20 m; as caixas podem passar uns 5 cm no fundo ("ele fica atrás do
   porta-pallet") — 125 cm de fundo; e, dos lados, o vão comum (229 cm, dois paletes) com 7,5 cm de folga em cada lado de cada
   palete ("7,5 então. Que é o mínimo de padrão que pede") deixa o palete com as caixas em até 103 cm de largura. Por isso a
   camada é montada em 103 × 125 cm. A posição de vão diferente confere a dela com a carga (passo 6c, o "onde guardar").

   A CAMADA: a caixa vista de cima pode ir num sentido ou girada (o comprido pra frente ou pro lado); a melhor camada mistura os
   dois — um bloco num sentido e, no que sobra, outro bloco girado (o "padrão de dois blocos", o que os montadores de palete
   fazem). Testa todos os cortes (na largura e no fundo, começando por um sentido ou pelo outro) e fica com o que põe mais caixas.
   EM PÉ é a caixa com a altura que a contagem mediu em cima (a de quem mediu: a caixa como ela fica); DEITADA é com outro lado
   pra cima. Volta sempre a em pé (a caixa que não pode deitar — "este lado pra cima" — fica com ela) e, quando deitar cabe mais
   caixa por altura de palete, a deitada também, pra quem pode deitar.

   O que não vira número: caixa sem medida (ou com medida que não é número > 0) → null; caixa maior que o palete nos dois
   sentidos → 0 caixas na camada (não cabe), nunca um número inventado.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const MONTAGEM = Object.freeze({ largura: 103, fundo: 125 });   /* (o palete com as caixas, em cm — ver acima) */
const r1 = (x) => Math.round(x * 10) / 10;

/* a MELHOR CAMADA de caixas `x` × `y` (vistas de cima, em cm) numa área `W` × `D` → { caixas, blocos: [{ x0, y0, cols, rows, w, d }] }
   (cada bloco: `cols` caixas na largura, `rows` no fundo, cada caixa `w` de largura e `d` de fundo, começando em x0, y0) */
function camada(W, D, x, y) {
  let melhor = { caixas: 0, blocos: [] };
  const tenta = (blocos) => {
    const n = blocos.reduce((s, b) => s + b.cols * b.rows, 0);
    if (n > melhor.caixas) melhor = { caixas: n, blocos: blocos.filter((b) => b.cols > 0 && b.rows > 0) };
  };
  if (!(x > 0 && y > 0)) return melhor;
  /* (uma passada cobre os dois sentidos: com k = 0 é tudo girado, e com k no máximo é tudo no sentido medido — conferido caixa a
     caixa, de 5 a 110 cm, que começar pelo girado não muda nenhuma conta) */
  /* corte na LARGURA: k colunas com a caixa `x` × `y`; no que sobra da largura, a caixa girada (`y` × `x`) */
  for (let k = 0; k * x <= W + 1e-9; k++) {
    const resto = W - k * x;
    tenta([{ x0: 0, y0: 0, cols: k, rows: Math.floor((D + 1e-9) / y), w: x, d: y },
      { x0: r1(k * x), y0: 0, cols: Math.floor((resto + 1e-9) / y), rows: Math.floor((D + 1e-9) / x), w: y, d: x }]);
  }
  /* corte no FUNDO: k fileiras com a caixa `x` × `y`; no que sobra do fundo, a caixa girada */
  for (let k = 0; k * y <= D + 1e-9; k++) {
    const resto = D - k * y;
    tenta([{ x0: 0, y0: 0, cols: Math.floor((W + 1e-9) / x), rows: k, w: x, d: y },
      { x0: 0, y0: r1(k * y), cols: Math.floor((W + 1e-9) / y), rows: Math.floor((resto + 1e-9) / x), w: y, d: x }]);
  }
  return melhor;
}

/* a caixa `c` ({ l, a, p } em cm — largura × altura × profundidade, a da contagem) no palete montado (`area`: MONTAGEM se não
   disser) → { em_pe: { altura, por_camada, blocos }, deitada: {…} | null, area } | null (sem medida) */
function montar(c, area) {
  const A = area || MONTAGEM;
  const l = Number(c && c.l), a = Number(c && c.a), p = Number(c && c.p);
  if (!(l > 0 && a > 0 && p > 0)) return null;
  const opcao = (altura, x, y) => { const cm = camada(A.largura, A.fundo, x, y); return { altura, por_camada: cm.caixas, blocos: cm.blocos }; };
  const emPe = opcao(a, l, p);
  /* deitada: com a largura ou com a profundidade pra cima — a que põe mais caixa por cm de altura do palete */
  const dens = (o) => (o.por_camada > 0 ? o.por_camada / o.altura : 0);
  const deitadas = [opcao(l, a, p), opcao(p, l, a)].sort((u, v) => dens(v) - dens(u));
  const deitada = deitadas[0] && dens(deitadas[0]) > dens(emPe) + 1e-9 ? deitadas[0] : null;
  return { em_pe: emPe, deitada, area: { largura: A.largura, fundo: A.fundo } };
}

/* quantas camadas e caixas de uma opção (`o`: em_pe ou deitada) cabem num nível com `carga` cm de altura em cima do palete
   (lib/galpao-medidas › cargaPalete) → { camadas, caixas } | null (sem a carga) */
function noNivel(o, carga) {
  if (!o || !(o.altura > 0) || carga == null || !(Number(carga) > 0)) return null;
  const camadas = Math.floor((Number(carga) + 1e-9) / o.altura);
  return { camadas, caixas: camadas * o.por_camada };
}

module.exports = { MONTAGEM, camada, montar, noNivel };
