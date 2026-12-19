'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-ciclica.js — 🔢 A CONTAGEM CÍCLICA: A CONTA (19/12/2026 — passo 8b4a do docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O norte, 8b4: "As tarefas '🔢 Contar a posição Y' pra manter o número confiável sem parar o galpão" — toda a inteligência (a casa,
   a reposição, o juntar, a troca) anda em cima do número contado; número errado manda guardar onde não cabe e repor o que não falta.
   Esta peça só faz a CONTA (pura — quem lê a contagem, o giro e o histórico é a rota, 8b4b): QUAIS posições desta empresa contar
   agora, e por quê. Uma posição por tarefa (a contagem é a mesma ✏️ de hoje, com histórico e desfazer).

   POR QUÊ CONTAR (o motivo, nesta ordem):
     · 'divergencia' — a posição cuja última recontagem MUDOU o número (o histórico: a contagem com `antes` ≠ `depois`): o número de
       lá já foi errado uma vez — conta de novo DIVERGENCIA_DIAS (7) depois, se ninguém contou desde então (o "voltou a dar contagem
       diferente" do norte);
     · 'classe' — pela classe do giro (D9): o A a cada 30 dias, o B a cada 60, o C a cada 90; o produto sem classe entra como B (o
       aceite do Codex). A posição com vários produtos vence pelo que vencer primeiro;
     · 'barata' — a posição QUASE VAZIA (até BARATA_PECAS — 3 — peças no total: contar é rápido) que ninguém contou na última
       semana (BARATA_DIAS), mesmo antes de vencer pela classe ("na hora barata").
   A ordem da lista: as de divergência (a mais antiga primeiro), as vencidas pela classe (a mais atrasada pro tamanho do prazo dela
   primeiro), as baratas (a mais antiga primeiro). No máximo `limite` (LIMITE, 10) ao mesmo tempo — a fila não pode virar um
   inventário inteiro: contou uma, entra a próxima. A posição em `excluir` (a que já tem a tarefa de recontar do "não tem aqui") não
   entra: uma tarefa por posição.

   propor({ posicoes, classes, divergencias?, excluir?, agora, limite? }) → { contar, resumo }
     posicoes: { CODIGO: [{ sku, qtd, contado_em }] } — o que está contado em cada posição desta empresa (fora a área de defeito);
       `contado_em`: a última CONTAGEM de verdade do item (lib/galpao-estoque › a contagem_em, que o Mover e a separação guardam)
     classes: { SKU: 'A' | 'B' | 'C' | null } — o giro desta empresa (o produto que não está nele: sem classe — vale B)
     divergencias: { CODIGO: ISO } — a última recontagem que mudou o número da posição
     excluir: [CODIGO] | Set
     → contar: [{ codigo, motivo, classe (a mais exigente da posição), dias (sem contar, a contagem mais antiga), skus, pecas }];
       resumo: { divergencia, classe, barata, total } (todas as que precisam, antes do limite)
   A contagem sem data (do tempo antes da data): conta como nunca contada — vence.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const INTERVALO = { A: 30, B: 60, C: 90 };   /* (D9: a frequência por classe, em dias) */
const SEM_CLASSE = 'B';                       /* (o aceite do Codex: o produto sem classe entra como B) */
const DIVERGENCIA_DIAS = 7;
const BARATA_PECAS = 3;
const BARATA_DIAS = 7;
const LIMITE = 10;
const DIA_MS = 86400000;

const classeDe = (classes, sku) => {
  const c = classes && typeof classes === 'object' ? classes[sku] : null;
  return INTERVALO[c] ? c : SEM_CLASSE;
};

function propor(o) {
  const x = o || {};
  const agora = Number(x.agora);
  const resumo = { divergencia: 0, classe: 0, barata: 0, total: 0 };
  if (!Number.isFinite(agora)) return { contar: [], resumo };
  const posicoes = x.posicoes && typeof x.posicoes === 'object' ? x.posicoes : {};
  const div = x.divergencias && typeof x.divergencias === 'object' ? x.divergencias : {};
  const excluir = new Set(x.excluir instanceof Set ? [...x.excluir] : Array.isArray(x.excluir) ? x.excluir : []);
  const limite = Number.isInteger(x.limite) && x.limite > 0 ? x.limite : LIMITE;
  const todas = [];
  for (const codigo of Object.keys(posicoes)) {
    if (excluir.has(codigo)) continue;
    const its = (Array.isArray(posicoes[codigo]) ? posicoes[codigo] : []).filter((it) => it && typeof it.sku === 'string' && it.sku && Number(it.qtd) > 0);
    if (!its.length) continue;
    /* a idade de cada contagem (em dias; sem data: nunca contada) */
    const idades = its.map((it) => { const t = Date.parse(it.contado_em); return Number.isFinite(t) ? (agora - t) / DIA_MS : Infinity; });
    const maisVelha = Math.max(...idades), maisNova = Math.min(...idades);
    /* a classe mais exigente (o menor prazo) e o atraso relativo: quanto a contagem passou do prazo de cada item, pelo tamanho dele */
    let classe = null, atraso = -Infinity;
    its.forEach((it, i) => {
      const c = classeDe(x.classes, it.sku), prazo = INTERVALO[c];
      if (classe === null || prazo < INTERVALO[classe]) classe = c;
      atraso = Math.max(atraso, (idades[i] - prazo) / prazo);
    });
    const pecas = its.reduce((s, it) => s + Number(it.qtd), 0);
    const base = { codigo, classe, dias: Number.isFinite(maisVelha) ? Math.floor(maisVelha) : null, skus: its.map((it) => it.sku), pecas };
    /* a divergência: a recontagem que mudou o número, há uma semana ou mais, sem contagem depois dela */
    const td = Date.parse(div[codigo]);
    const contadaDepois = Number.isFinite(td) && its.some((it) => { const t = Date.parse(it.contado_em); return Number.isFinite(t) && t > td + 1000; });
    if (Number.isFinite(td) && !contadaDepois && agora - td >= DIVERGENCIA_DIAS * DIA_MS) { todas.push(Object.assign({ motivo: 'divergencia', _ordem: [0, td] }, base)); continue; }
    if (atraso >= 0) { todas.push(Object.assign({ motivo: 'classe', _ordem: [1, -atraso] }, base)); continue; }
    if (pecas <= BARATA_PECAS && maisNova >= BARATA_DIAS) todas.push(Object.assign({ motivo: 'barata', _ordem: [2, -maisVelha] }, base));
  }
  todas.sort((a, b) => a._ordem[0] - b._ordem[0] || a._ordem[1] - b._ordem[1] || (a.codigo < b.codigo ? -1 : 1));
  for (const t of todas) resumo[t.motivo]++;
  resumo.total = todas.length;
  return { contar: todas.slice(0, limite).map((t) => { const r = Object.assign({}, t); delete r._ordem; return r; }), resumo };
}

module.exports = { INTERVALO, SEM_CLASSE, DIVERGENCIA_DIAS, BARATA_PECAS, BARATA_DIAS, LIMITE, propor };
