'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-notas-apurado.js — O IMPOSTO ESCRITO NAS NOTAS × O QUE A CONTABILIDADE APUROU (24/12/2026; docs/NORTE-DRE-PRESUMIDO.md, P5a3). Peça PURA

   O dono: "subir XML … Tipo o q a contabilidade faz … isso garantindo q bata os valores aqui quanto lá na Contabilidade".

   Só o imposto DAS VENDAS, que é o que o apurado informa (lib/dre-apurados › debito): o das notas de venda menos o das devoluções de clientes.
   Compra, frete e importação são crédito, e outras saídas não são venda: ficam fora. NADA AQUI MUDA O DRE: quem manda continua sendo o apurado.
   Só faz sentido com todas as notas do mês subidas — quem mostra tem que dizer.

     comparar(grupos, tributos, apurados) → [{ id, nome, vendas, devolucoes, notas, apurado, diferenca, bate, sem_devolucao }]
       grupos: lib/dre-notas › doMes().grupos · tributos: lib/dre-tributos › doMes · apurados: lib/dre-apurados › de
       vendas/notas null = nenhuma nota de venda traz esse imposto escrito (não é zero) · diferenca = apurado − notas (null se falta um dos dois)
       bate: até R$ 1,00 (o centavo de cada nota) · sem_devolucao: só bate com as vendas CHEIAS — a contabilidade não descontou as devoluções
   Só entram os impostos que contam no mês (o de teste e o que não se aplica, não) e que têm nota ou apurado.
   ═══════════════════════════════════════════════════════════════════════════════ */
/* [o id do tributo, como ele se chama no resumo das notas] */
const PARES = Object.freeze([['icms', 'icms'], ['difal', 'difal'], ['fcp', 'fcp'], ['icms-st', 'st'], ['ipi', 'ipi'], ['pis', 'pis'], ['cofins', 'cofins'], ['cbs', 'cbs'], ['ibs', 'ibs'], ['seletivo', 'seletivo']]);
const FOLGA = 100;

function comparar(grupos, tributos, apurados) {
  const de = (id) => (grupos.find((g) => g.id === id) || { impostos: {} }).impostos, venda = de('vendas'), dev = de('devolucoes'), fora = [];
  for (const [id, k] of PARES) {
    const t = tributos[id]; if (!t || t.modo === 'fora' || t.modo === 'teste') continue;
    const vendas = venda[k] === undefined ? null : venda[k], devolucoes = dev[k] === undefined ? null : dev[k], notas = vendas === null ? null : vendas - (devolucoes || 0), apurado = apurados[id] ? apurados[id].debito : null;
    if (vendas === null && devolucoes === null && apurado === null) continue;
    const diferenca = notas === null || apurado === null ? null : apurado - notas, bate = diferenca === null ? null : Math.abs(diferenca) <= FOLGA;
    fora.push({ id, nome: t.nome, vendas, devolucoes, notas, apurado, diferenca, bate, sem_devolucao: bate === false && !!devolucoes && Math.abs(apurado - vendas) <= FOLGA });
  }
  return fora;
}
module.exports = { comparar };
