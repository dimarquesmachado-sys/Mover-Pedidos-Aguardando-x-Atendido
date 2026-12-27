'use strict';
/* lib/ml-perfil-anuncio.js — EM QUE MOMENTO CADA ANÚNCIO ESTÁ, E SE VALE PÔR NO ADS (27/12/2026).

   O dono, no carrinho CM6: "Acabamos de anunciar, vamos esperar mais 1 semana. Queremos forçar a venda agora pro anúncio ranquear" · "Acho legal ativar promocao sempre q um anúncio novo
   ta no ar. Ou de repente anuncio antigo precise de ads, pra aumentar exposição. Aumentar preco em anuncio q ng vê é meio ruim … conforme cada perfil".
   Na 1ª leitura de verdade, 24 dos 54 anúncios da AMBTotal tinham menos de 1 visita por dia, e o vendedor mandava subir o preço de vários.

   OS PERFIS: novo (menos de NOVO_DIAS no ar) · escondido (menos de 1 visita por dia) · nao_vende (100 visitas ou mais e nenhuma venda) · vende (o resto). Sem os dias de visita: null — não se sabe.
   O ADS (`escolherAds`): só propõe com conta. Quanto custa o clique e quantos cliques dão uma venda saem do Ads da própria loja, na MESMA CATEGORIA (carrinho: ~66 cliques por venda; lâmpada: ~4); só sem
   volume nela vale a conta inteira. O que sobra por venda, no pior caso da entrega, tem que pagar esses cliques. Um anúncio por produto, e não entra o produto que já é visto e vende por outro anúncio.
   Só pensa: não lê a internet, não grava. Quem usa é lib/vendedor-simulacao. */
const NOVO_DIAS = 14, JANELA = 30, MIN_DIAS = 14, POUCA_VISITA = 1, VISTO = 100, MIN_CLIQUES = 30, ADS_POR_VEZ = 3, ESTOQUE_MIN = 10;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const un = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);

/** t: os números do diário no período { dias, visitas | null, visitas_dia, un } | null → { id, diz, visitas_dia } | null */
function perfilDe({ criado_em, hoje, t }) {
  const no_ar = DIA.test(String(criado_em)) ? Math.round((Date.parse(hoje) - Date.parse(criado_em)) / 864e5) : null, sei = !!t && t.visitas != null && t.dias >= MIN_DIAS, base = { visitas_dia: sei ? t.visitas_dia : null };
  if (no_ar != null && no_ar >= 0 && no_ar < NOVO_DIAS) return Object.assign(base, { id: 'novo', diz: 'anúncio novo: ' + (no_ar === 0 ? 'entrou hoje' : un(no_ar, 'dia', 'dias') + ' no ar') });
  if (!sei) return null;
  const viu = un(t.visitas, 'visita', 'visitas') + ' em ' + t.dias + ' dias';
  if (t.visitas_dia < POUCA_VISITA) return Object.assign(base, { id: 'escondido', diz: 'quase ninguém vê: ' + viu });
  if (!t.un && t.visitas >= VISTO) return Object.assign(base, { id: 'nao_vende', diz: 'é visto e não vende: ' + viu });
  return Object.assign(base, { id: 'vende', diz: viu + (t.un ? ', ' + un(t.un, 'venda', 'vendas') : '') });
}
/** o: { CACHE_DIR, foto, hoje, agora } → Map MLB → perfil (com `un`: as vendas do período) */
function perfis(o) {
  const V = new Map(require('./ml-diario').montar({ CACHE_DIR: o.CACHE_DIR, dias: JANELA, agora: o.agora }).itens.map((x) => [x.anuncio, x.agora])), m = new Map();
  for (const a of o.foto.anuncios) { const t = V.get(a.id) || null, p = perfilDe({ criado_em: a.criado_em, hoje: o.hoje, t }); if (p) m.set(a.id, Object.assign(p, { un: t ? t.un : null })); }
  return m;
}

const produto = (a) => (a.skus || []).map((s) => s.trim().toUpperCase()).sort().join(' + ') || a.id;
/* (o clique sem arredondar: um centavo a menos, vezes centenas de cliques, muda a conta — Codex #2182)
   o clique e os cliques por venda do Ads da loja: na categoria; sem volume nela, na conta inteira. lista: a de lib/ads-por-anuncio */
function referencia(lista, porId, categoria) {
  const soma = (l) => { const t = { gasto: 0, cliques: 0, un: 0 }; for (const g of l) { if (g.gasto == null || g.cliques == null || g.unidades == null) continue; t.gasto += g.gasto; t.cliques += g.cliques; t.un += g.unidades; } return t; };
  const fecha = (t, onde) => (t.cliques >= MIN_CLIQUES && t.gasto > 0 ? { clique: t.gasto / t.cliques, por_venda: t.un > 0 ? t.cliques / t.un : null, onde } : null);
  const dela = categoria ? lista.filter((g) => g.anuncios.some((x) => (porId.get(x.anuncio) || {}).categoria === categoria)) : [];
  return fecha(soma(dela), 'categoria') || fecha(soma(lista), 'conta');
}
/** Quem vai pro Ads. o: { candidatos: [{ id, sobra (a de 1 unidade, no pior caso da entrega) }], anuncios (os da foto), perfis (Map), lista, noAds: (id) → bool }
    → { escolhidos: [{ id, clique, por_venda, aguenta, onde }], esperam, ja_no_ads } — aguenta: quantos cliques uma venda paga */
function escolherAds(o) {
  const porId = new Map(o.anuncios.map((a) => [a.id, a])), grupos = new Map(), r = { escolhidos: [], esperam: 0, ja_no_ads: 0 }, melhores = new Map();
  for (const a of o.anuncios) { const k = produto(a), l = grupos.get(k) || []; l.push(a); grupos.set(k, l); }
  for (const c of o.candidatos) {
    const a = porId.get(c.id); if (!a) continue; if (o.noAds(c.id)) { r.ja_no_ads++; continue; }
    if (!(a.estoque >= ESTOQUE_MIN) || !(c.sobra > 0)) continue;
    const k = produto(a); if (grupos.get(k).some((x) => { const p = o.perfis.get(x.id); return o.noAds(x.id) || (x.id !== c.id && p && p.visitas_dia >= POUCA_VISITA && p.un > 0); })) continue;
    const f = referencia(o.lista, porId, a.categoria); if (!f || f.por_venda == null) continue;
    const aguenta = Math.floor(c.sobra / f.clique + 1e-9), folga = aguenta / f.por_venda; if (folga < 1) continue;
    const x = { id: c.id, clique: Math.round(f.clique * 100) / 100, por_venda: Math.max(1, Math.round(f.por_venda)), aguenta, onde: f.onde, folga }, ja = melhores.get(k);
    if (!ja || folga > ja.folga || (folga === ja.folga && c.id < ja.id)) melhores.set(k, x);
  }
  const l = [...melhores.values()].sort((p, q) => q.folga - p.folga || (p.id < q.id ? -1 : 1)); r.escolhidos = l.slice(0, ADS_POR_VEZ).map(({ folga, ...x }) => x); r.esperam = l.length - r.escolhidos.length;
  return r;
}
module.exports = { perfilDe, perfis, produto, referencia, escolherAds, NOVO_DIAS, JANELA, ADS_POR_VEZ, ESTOQUE_MIN };
