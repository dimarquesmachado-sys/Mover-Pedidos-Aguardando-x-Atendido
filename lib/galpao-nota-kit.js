'use strict';
/* ═════════════════════════════════════════════════════════════════════
   lib/galpao-nota-kit.js — O KIT QUE VEM NUMA NOTA DE ENTRADA VIRA OS PRODUTOS DELE (02/01/2027)

   O dono: "Mas nunca 1 kit no WMS"; "Kit é virtual no bling. Nao conta como produto mesmo, tanto q na Nf lança os produtos únicos qdo vende". Quase toda nota já vem com os produtos
   únicos. A que traz o SKU do kit (ou a triagem do Devoluções, quando diz o SKU do anúncio) punha um KIT na prateleira pelo 🚚 A guardar, e a peça do produto ficava a menos.
   A composição é a de lib/galpao-kits (a madrugada lê os vendidos; `aprender` lê na hora o que ela ainda não viu). O que não se sabe fica como está.

     produtosDoKit(guardado, sku) → [{ sku, qtd }] por 1 kit | null (não é kit, ou não se sabe). O kit de dentro também se abre; o componente que ninguém leu vale ele mesmo
     itensDaNota(itens, guardado, presa?(i)) → as linhas com os kits abertos | null (nenhum kit). Cada linha nova leva `kit: { codigo, por_kit }`. Nenhuma linha muda de lugar (o guardado
       aponta pra linha): o 1º produto fica onde estava o kit, os outros vão pro fim — assim o kit de dentro, descoberto depois, também se abre com parte da nota já guardada (Codex
       #2851). `presa`: a linha em que já se guardou ou dispensou algo fica como está
     triagem(resposta, guardado)  → a resposta de uma nota com os kits abertos (a mesma, se não há nenhum)
   ═════════════════════════════════════════════════════════════════════ */
const { MAX_NIVEIS } = require('./galpao-kits');
const chave = (s) => String(s == null ? '' : s).trim().toUpperCase();

function produtosDoKit(guardado, sku) {
  const de = (k) => { const e = guardado && guardado.skus && Object.prototype.hasOwnProperty.call(guardado.skus, k) ? guardado.skus[k] : null; return e && e.kit === true && Array.isArray(e.comps) && e.comps.length && e.comps.every((c) => c && chave(c.sku) && Number.isInteger(Number(c.qtd)) && Number(c.qtd) > 0) ? e.comps : null; };
  if (!de(chave(sku))) return null;
  const soma = new Map();
  const descer = (k, q, nivel) => { const cs = de(k); if (!cs) { soma.set(k, (soma.get(k) || 0) + q); return true; } if (nivel >= MAX_NIVEIS) return false; return cs.every((c) => descer(chave(c.sku), q * Number(c.qtd), nivel + 1)); };
  return descer(chave(sku), 1, 0) ? [...soma].map(([s, qtd]) => ({ sku: s, qtd })) : null;
}
function itensDaNota(itens, guardado, presa) {
  const r = (itens || []).slice(), fim = []; let abriu = false;
  r.forEach((it, i) => {
    const ps = it && it.codigo && it.quantidade > 0 && !(presa && presa(i)) ? produtosDoKit(guardado, it.codigo) : null; if (!ps) return;
    const [um, ...outros] = ps.map((p) => ({ codigo: p.sku, descricao: null, quantidade: it.quantidade * p.qtd, unidade: 'un', gtin: null, cfop: it.cfop, kit: { codigo: it.codigo, por_kit: p.qtd } }));
    abriu = true; r[i] = um; fim.push(...outros);
  });
  return abriu ? r.concat(fim) : null;
}
function triagem(t, guardado) {
  if (!t || !Array.isArray(t.itens)) return t;
  let abriu = false; const itens = [];
  for (const x of t.itens) {
    const ps = x && x.sku ? produtosDoKit(guardado, x.sku) : null; if (!ps) { itens.push(x); continue; }
    abriu = true; for (const p of ps) { const y = Object.assign({}, x, { sku: p.sku }); delete y.titulo; for (const c of ['boas', 'defeito', 'indefinido', 'sem_chegada', 'trocadas']) if (typeof x[c] === 'number') y[c] = x[c] * p.qtd; itens.push(y); }
  }
  return abriu ? Object.assign({}, t, { itens }) : t;
}
module.exports = { produtosDoKit, itensDaNota, triagem };
