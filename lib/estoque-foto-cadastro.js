'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/estoque-foto-cadastro.js — O PESO E A MEDIDA DO CADASTRO DO BLING, pra foto do estoque (25/12/2026). As três empresas.

   O dono: "Pq na ambtotal nao mostra o volume das caixas? De estoque. Tosos prosutos tem peso, e nao mostra ali." A foto só olhava a planilha de
   produtos subida na ⚙️ do WMS e os pesos do que foi contado no galpão. A AMBTotal está com o WMS desligado: ninguém enche nenhum dos dois, e os
   24 SKUs saíam "sem peso" com o peso no cadastro. Aqui fica o que o DETALHE do produto no Bling diz (`pesoBruto`/`pesoLiquido`, `dimensoes`),
   só dos produtos com estoque que a planilha e o WMS não cobrem.

   A COTA: um GET por produto, lido UMA vez e guardado em <cache>/estoque-cadastro.json. Relê o que veio completo depois de RELE_DIAS; o que veio sem
   peso ou sem medida, no dia seguinte (alguém pode ter preenchido). Quem nunca foi lido vem primeiro; `max` por vez. O Bling que não responde (429,
   5xx, sem rede) PARA: o lido fica, e quem não foi lido segue "sem dado", nunca zero. Só o "não existe" (400/404/422) conta como lido.

   ler(dir) → { [id]: { em, kg | null, medida: { l, a, p } | null } }   (é derivado: ilegível = vazio, e relê)
   valores(x) → { kg | null, m3 | null }
   completar({ CACHE_DIR, blingGet, ids, max, agora?, dorme?, pausaMs?, sinal? }) → { lidos, faltam, parou: null | 'o porquê' }
   ═══════════════════════════════════════════════════════════════════════════════ */
const fs = require('fs'), path = require('path');
const { gravarAtomico } = require('./escrita-atomica');
const ARQUIVO = 'estoque-cadastro.json', RELE_DIAS = 30, DIA_MS = 864e5, MAX_M3 = 3, GRAVA_CADA = 50;
const NAO_EXISTE = new Set([400, 404, 422]);
const arq = (dir) => path.join(dir, ARQUIVO);

function ler(dir) {
  try { const d = JSON.parse(fs.readFileSync(arq(dir), 'utf8')); if (d && d.ids && typeof d.ids === 'object' && !Array.isArray(d.ids)) return d.ids; } catch (e) { /* não existe ou ilegível */ }
  return {};
}
function valores(x) {
  const m = x && x.medida, v = m ? Math.round(m.l * m.a * m.p * 1000) / 1e9 : 0;
  return { kg: x && x.kg > 0 ? x.kg : null, m3: v > 0 && v <= MAX_M3 ? v : null };   /* (uma peça de mais de 3 m³ é a medida errada: a régua do galpao-catalogo) */
}
/* o que a ficha do Bling diz, na precisão dela (a peça de menos de 1 grama e a de milímetros contam — Codex #1887). Unidade 1 = centímetro
   (lib/checkout/medida-produto); outra unidade: sem medida, nunca um volume adivinhado */
function daFicha(p) {
  const { pesoDe } = require('./galpao-pesos'), d = require('./checkout/medida-produto').dimDoBling(p);
  return { kg: pesoDe(p.pesoBruto) || pesoDe(p.pesoLiquido), medida: d && d.u === 1 ? { l: d.l, a: d.a, p: d.p } : null };
}
const completo = (x) => { const v = valores(x); return v.kg !== null && v.m3 !== null; };
/* os que precisam de leitura agora, na ordem: nunca lido, incompleto, completo velho (o mais antigo antes) */
function devidos(guardados, ids, agora) {
  const l = [];
  for (const id of new Set(ids.map(String))) {
    if (!/^\d+$/.test(id)) continue;
    const x = guardados[id], idade = x ? agora - Number(x.em) : Infinity;
    if (!x) l.push([0, 0, id]); else if (!completo(x) ? idade >= DIA_MS : idade >= RELE_DIAS * DIA_MS) l.push([completo(x) ? 2 : 1, Number(x.em) || 0, id]);
  }
  return l.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}

async function completar(o) {
  const relogio = o.agora || Date.now, dorme = o.dorme || ((ms) => new Promise((r) => setTimeout(r, ms))), guardados = ler(o.CACHE_DIR), fila = devidos(guardados, o.ids, relogio());
  const gravar = () => gravarAtomico(arq(o.CACHE_DIR), JSON.stringify({ v: 1, ids: guardados }));
  let lidos = 0, parou = null;
  for (const id of fila.slice(0, o.max)) {
    await dorme(o.pausaMs == null ? 400 : o.pausaMs);
    let r = null; try { r = await o.blingGet('/produtos/' + id); } catch (e) { r = null; }
    const p = r && r.ok && r.data && r.data.data;
    if (p && typeof p === 'object' && !Array.isArray(p) && String(p.id) === id) guardados[id] = Object.assign({ em: relogio() }, daFicha(p));
    else if (r && NAO_EXISTE.has(r.status)) guardados[id] = { em: relogio(), kg: null, medida: null };
    else { parou = 'o Bling não respondeu o cadastro de um produto (' + ((r && r.status) || 'sem resposta') + ')'; break; }
    lidos++;
    if (o.sinal) o.sinal();
    if (lidos % GRAVA_CADA === 0) gravar();
  }
  if (lidos) gravar();
  return { lidos, faltam: fila.length - lidos, parou };
}

module.exports = { ler, valores, completar, devidos, ARQUIVO, RELE_DIAS };
