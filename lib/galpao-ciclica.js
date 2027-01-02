'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-ciclica.js — 🔢 A CONTAGEM CÍCLICA: A CONTA (19/12/2026 — passo 8b4a do docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O norte, 8b4: "As tarefas '🔢 Contar a posição Y' pra manter o número confiável sem parar o galpão" — toda a inteligência (a casa,
   a reposição, o juntar, a troca) anda em cima do número contado; número errado manda guardar onde não cabe e repor o que não falta.
   Esta peça só faz a CONTA (pura — quem lê a contagem, o giro e o histórico é a rota, 8b4b): QUAIS posições desta empresa contar
   agora, e por quê. Uma posição por tarefa (a contagem é a mesma ✏️ de hoje, com histórico e desfazer).

   POR QUÊ CONTAR (o motivo, nesta ordem):
     · 'trocado' — (31/12) a posição de peça solta de um produto que entrou numa troca de separação (a venda era do X, saiu o Y e ele voltou
       na devolução — lib/galpao-trocados) e que ninguém contou depois que a peça foi guardada: o WMS pode estar com o X a menos e o Y a mais;
     · 'saiu' — (02/01/2027) o produto que foi embora num pedido finalizado sem o bipe da separação (o admin liberou — lib/galpao-trocados › anotarSaida): a contagem não
       baixou. Conta a peça solta; o produto que só está em caixa fechada, a caixa;
     · 'divergencia' — a posição com um produto cuja última contagem MUDOU o número (a marca `divergiu_em` do item —
       lib/galpao-estoque; 8b4b, o Codex no #1420: era o histórico, lido só pelo fim) e que ninguém contou desde então: o número de
       lá já foi errado uma vez — conta de novo DIVERGENCIA_DIAS (7) depois (o "voltou a dar contagem diferente" do norte). Cada
       produto com a marca dele: o outro produto da posição contado depois não tira; vale a marca mais velha da posição;
     · 'classe' — pela classe do giro (D9): o A a cada 30 dias, o B a cada 60, o C a cada 90; o produto sem classe entra como B (o
       aceite do Codex). A posição com vários produtos vence pelo que vencer primeiro;
     · 'barata' — a posição QUASE VAZIA (até BARATA_PECAS — 3 — peças no total: contar é rápido) que ninguém contou na última
       semana (BARATA_DIAS), mesmo antes de vencer pela classe ("na hora barata").
   A ordem da lista: as de divergência (a mais antiga primeiro), as vencidas pela classe (a mais atrasada pro tamanho do prazo dela
   primeiro), as baratas (a mais antiga primeiro). No máximo `limite` (LIMITE, 10) ao mesmo tempo — a fila não pode virar um
   inventário inteiro: contou uma, entra a próxima. A posição em `excluir` (a que já tem a tarefa de recontar do "não tem aqui") não
   entra: uma tarefa por posição.

   propor({ posicoes, classes, excluir?, trocados?, agora, limite? }) → { contar, resumo }
     posicoes: { CODIGO: [{ sku, qtd, contado_em, divergiu_em?, fechada? }] } — o que está contado em cada posição desta empresa (fora a área
       de defeito); `contado_em`: a última CONTAGEM de verdade do item (lib/galpao-estoque › a contagem_em, que o Mover e a separação
       guardam); `divergiu_em`: quando a contagem dele mudou o número (lib/galpao-estoque)
     classes: { SKU: 'A' | 'B' | 'C' | null } — o giro desta empresa (o produto que não está nele: sem classe — vale B)
     excluir: [CODIGO] | Set · trocados: { SKU: { em, nota, veio, dizia } } (lib/galpao-trocados › ler); `fechada`: só caixa fechada, não entra nesse motivo
     → contar: [{ codigo, motivo, classe (a mais exigente da posição), dias (sem contar, a contagem mais antiga), skus, pecas }];
       resumo: { trocado?, divergencia, classe, barata, total } (todas as que precisam, antes do limite)
   A contagem sem data (do tempo antes da data): conta como nunca contada — vence.
   (8b4b) manter / lerFila / gravarFila — a fila que não se embaralha (o D21 ao pé da letra: contou uma, entra a próxima) e o
   arquivo dela: ver lá embaixo. (8b4c) porque — o texto do motivo, o mesmo na 📋 fila e na ⬇️ reposição.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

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
  const resumo = { divergencia: 0, classe: 0, barata: 0, total: 0 }, trocados = x.trocados && typeof x.trocados === 'object' ? x.trocados : {};
  if (!Number.isFinite(agora)) return { contar: [], resumo };
  const posicoes = x.posicoes && typeof x.posicoes === 'object' ? x.posicoes : {};
  const excluir = new Set(x.excluir instanceof Set ? [...x.excluir] : Array.isArray(x.excluir) ? x.excluir : []);
  const limite = Number.isInteger(x.limite) && x.limite > 0 ? x.limite : LIMITE;
  /* (02/01/2027) o produto com peça solta em algum lugar: o que saiu sem separar saiu de lá */
  const comSolta = new Set(); for (const c of Object.keys(posicoes)) for (const it of Array.isArray(posicoes[c]) ? posicoes[c] : []) if (it && it.fechada !== true && Number(it.qtd) > 0) comSolta.add(it.sku);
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
    /* a troca: o produto dela que ninguém contou desde que a peça foi guardada (a mais antiga da posição) */
    const tr = its.filter((it) => trocados[it.sku] && (it.fechada !== true || (trocados[it.sku].saiu > 0 && !comSolta.has(it.sku)))).map((it) => ({ t: trocados[it.sku], em: Date.parse(trocados[it.sku].em), c: Date.parse(it.contado_em) })).filter((y) => Number.isFinite(y.em) && !(y.c >= y.em)).sort((a, b) => a.em - b.em)[0];
    if (tr && tr.t.saiu > 0) { todas.push(Object.assign({ motivo: 'saiu', _ordem: [-1, tr.em], saiu: { qtd: tr.t.saiu, pedido: tr.t.pedido || null } }, base)); continue; }
    if (tr) { todas.push(Object.assign({ motivo: 'trocado', _ordem: [-1, tr.em], troca: { nota: tr.t.nota, veio: tr.t.veio, dizia: tr.t.dizia } }, base)); continue; }
    /* a divergência: o produto cuja contagem mudou o número e que ninguém contou depois (a contagem do mesmo segundo é a própria
       divergência); a da posição é a marca mais velha — de novo uma semana depois */
    let td = NaN;
    for (const it of its) {
      const m = Date.parse(it.divergiu_em), c = Date.parse(it.contado_em);
      if (!Number.isFinite(m) || (Number.isFinite(c) && c > m + 1000)) continue;
      if (!Number.isFinite(td) || m < td) td = m;
    }
    if (Number.isFinite(td) && agora - td >= DIVERGENCIA_DIAS * DIA_MS) { todas.push(Object.assign({ motivo: 'divergencia', _ordem: [0, td] }, base)); continue; }
    if (atraso >= 0) { todas.push(Object.assign({ motivo: 'classe', _ordem: [1, -atraso] }, base)); continue; }
    if (pecas <= BARATA_PECAS && maisNova >= BARATA_DIAS) todas.push(Object.assign({ motivo: 'barata', _ordem: [2, -maisVelha] }, base));
  }
  todas.sort((a, b) => a._ordem[0] - b._ordem[0] || a._ordem[1] - b._ordem[1] || (a.codigo < b.codigo ? -1 : 1));
  for (const t of todas) resumo[t.motivo] = (resumo[t.motivo] || 0) + 1;
  resumo.total = todas.length;
  return { contar: todas.slice(0, limite).map((t) => { const r = Object.assign({}, t); delete r._ordem; return r; }), resumo };
}

/* ═══ 19/12 (passo 8b4b) — A FILA QUE NÃO SE EMBARALHA ═══
   O D21: "no máximo 10 ao mesmo tempo: contou uma, entra a próxima". As 10 que mais precisam AGORA não bastam: a ordem muda sozinha
   (uma posição passa do prazo, outra recontagem muda o número) e a tarefa que o estoquista já PEGOU sumiria da 📋 fila sem ninguém
   contar — e a fila trata a que some como feita. Então a fila lembra QUEM está nela: a posição que está na fila fica enquanto ainda
   precisa ser contada (contou → sai; foi pra área de defeito ou ganhou o recontar do "não tem aqui" → sai); a vaga que abre é da
   próxima da ordem de agora. A nova não toma a vaga de quem já está, nem a de divergência: ela entra na próxima vaga.
   manter({ contar, fila, limite? }) → { contar, fila }
     contar: TODAS as que precisam, na ordem (propor com limite grande); fila: os códigos que estavam na fila (o arquivo)
     → contar: as da fila de agora, na ordem de agora; fila: os códigos delas (o que gravar) */
function manter(o) {
  const x = o || {};
  const todas = (Array.isArray(x.contar) ? x.contar : []).filter((t) => t && typeof t.codigo === 'string' && t.codigo);
  const limite = Number.isInteger(x.limite) && x.limite > 0 ? x.limite : LIMITE;
  const precisa = new Set(todas.map((t) => t.codigo));
  const ficam = new Set();
  for (const c of Array.isArray(x.fila) ? x.fila : []) if (ficam.size < limite && precisa.has(c)) ficam.add(c);
  for (const t of todas) { if (ficam.size >= limite) break; ficam.add(t.codigo); }
  const contar = todas.filter((t) => ficam.has(t.codigo));
  return { contar, fila: contar.map((t) => t.codigo) };
}

/* ═══ 19/12 (passo 8b4c) — O PORQUÊ, em palavras do galpão: o mesmo texto na 📋 fila (a tarefa) e na ⬇️ reposição (a casa aberta)
   porque({ motivo, classe, dias, pecas }) → 'contagem de rotina: produto A (o A é a cada 30 dias), contada há 31 dias' ═══ */
const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
function porque(x) {
  const y = x || {};
  const ha = y.dias == null ? 'sem data da última contagem' : y.dias === 0 ? 'contada hoje' : 'contada há ' + plural(y.dias, 'dia', 'dias');
  if (y.motivo === 'trocado') { const t = y.troca || {}; return 'voltou produto trocado na devolução' + (t.nota ? ' (NF ' + t.nota + ')' : '') + ': a venda era ' + (t.dizia || []).join(', ') + ' e saiu ' + t.veio + ' — conte pra acertar (' + ha + ')'; }
  if (y.motivo === 'saiu') { const s = y.saiu || {}; return 'o pedido ' + (s.pedido || '?') + ' foi embora sem passar pela separação (' + plural(s.qtd, 'peça', 'peças') + '): a contagem ainda tem ' + (s.qtd === 1 ? 'ela' : 'elas') + ' — conte pra acertar (' + ha + ')'; }
  if (y.motivo === 'divergencia') return 'a última contagem daqui mudou o número — conte de novo pra confirmar (' + ha + ')';
  if (y.motivo === 'barata') return 'quase vazia (' + plural(y.pecas, 'peça', 'peças') + '): contar é rápido (' + ha + ')';
  return 'contagem de rotina: produto ' + y.classe + ' (o ' + y.classe + ' é a cada ' + (INTERVALO[y.classe] || '?') + ' dias), ' + ha;
}

/* o arquivo da fila (na pasta de cache da empresa): só QUEM está na fila. Perder ele só reordena — a fila recomeça pela ordem de
   agora; nunca mostra um número errado nem esconde uma posição que precisa ser contada. Por isso o que não lê não trava a fila:
   quem chama avisa (a 📋 fila mostra) e grava por cima */
const ARQUIVO = 'galpao-ciclica.json';
const MAX_FILA = 200;
function lerFila(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); }
  catch (e) { return e && e.code === 'ENOENT' ? { ok: true, fila: [] } : { ok: false, fila: [], erro: 'não consegui ler a fila das 🔢 contagens (' + ((e && e.message) || e) + ')' }; }
  let d;
  try { d = JSON.parse(txt); } catch (e) { return { ok: false, fila: [], erro: 'o arquivo da fila das 🔢 contagens está estragado' }; }
  if (!d || typeof d !== 'object' || !Array.isArray(d.fila)) return { ok: false, fila: [], erro: 'o arquivo da fila das 🔢 contagens está estragado (sem a fila)' };
  return { ok: true, fila: d.fila.filter((c) => typeof c === 'string' && c).slice(0, MAX_FILA) };
}
function gravarFila(arq, fila, em) {
  const tmp = arq + '.tmp-' + process.pid;
  try {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({ em: em || null, fila: (Array.isArray(fila) ? fila : []).slice(0, MAX_FILA) }));
    fs.renameSync(tmp, arq);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) { /* (não chegou a existir) */ }
    return { ok: false, erro: 'não gravou a fila das 🔢 contagens (' + ((e && e.message) || e) + ')' };
  }
  return { ok: true };
}

module.exports = { INTERVALO, SEM_CLASSE, DIVERGENCIA_DIAS, BARATA_PECAS, BARATA_DIAS, LIMITE, ARQUIVO, propor, manter, lerFila, gravarFila, porque };
