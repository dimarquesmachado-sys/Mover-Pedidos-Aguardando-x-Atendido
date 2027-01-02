'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/dre-simulador.js — AS VENDAS QUE JÁ ACONTECERAM, COM O IMPOSTO DO LUCRO PRESUMIDO (01/01/2027 — P8 de docs/NORTE-DRE-PRESUMIDO.md)

   O pedido do dono: 'Criar "Comparar janeiro/fevereiro com março"', por SKU, canal e estado, sem mudar preço nem anúncio. A tela Imposto da venda faz a conta de UMA venda ao
   preço digitado; aqui entram as vendas de verdade dos últimos 90 dias: o que cada produto deixou, o que deixaria com o imposto de janeiro e fevereiro e o que deixaria com o de
   março em diante. É pra ver, antes de vender, qual produto passa a dar prejuízo.

   SÓ O IMPOSTO MUDA. Preço, custo, tarifa e frete são os da venda, e a margem de partida é a do dashboard: quem soma é o /historico-longo (lib/checkout/historico), com os acertos
   dele (o frete previsto, a tarifa do TikTok); esta peça guarda, linha a linha, a diferença entre o imposto que a venda teve e o que teria. A venda sem margem (falta custo ou
   tarifa) fica fora das duas contas, e a tela diz quanto ficou.

     criar({ dias: ['AAAA-MM-DD', …], imposto(dia, uf) → { pct } | { pct: null, motivo } | null (lib/checkout/imposto-da-venda › da) }) → {
       linha({ sku, canal, uf, q, vp, vn, im }) → a linha, à espera de saber se a margem dela entra · vn: o valor da nota, que é a base do imposto; im: o imposto que a venda teve; vp: o dos produtos
       entrou(linha, noSku)              → a margem dela entrou no total (e na do produto, se `noSku`)
       resultado({ total, canais, ufs, skus }) → { dias, total, canais, ufs, skus } | { erro }   entra [{ id, mar, … }], a margem do dashboard; sai cada um com
         { un, fat, sim: [a margem com o imposto de cada dia] }, só das vendas que têm margem (fat: o valor da nota; no produto, o dos produtos, como no dashboard). Grupo sem nenhuma não vem
     }
     pedido(hoje, periodos) → o endereço da leitura no /historico-longo: 90 dias até ontem, com o imposto do último dia de cada período (lib/dre-tributos › doAno)
     montar({ corpo, periodos }) → a resposta da tela | { ok: false, erro }
   O IPI TAMBÉM ESTÁ FORA (01/01/2027): ele é de cada produto (pelo NCM) e o sistema ainda não sabe qual tem. Não é detalhe: 13% tira 11 pontos da margem em janeiro e fevereiro.
   Cada período em que ele conta traz `ipi: [[a alíquota, os pontos que tira]]`, e a tela avisa em cima da lista.
   FORA DA CONTA, e a tela diz: IRPJ e CSLL (`lucro`: de quanto a quanto da venda), o INSS da folha, que no Simples vinha na guia, e os créditos da compra.
   ═══════════════════════════════════════════════════════════════════════════════ */
const { calcular } = require('./dre-venda-imposto');
const DIAS = 90, IPI_EXEMPLOS = [13, 5.2];
const cent = (v) => Math.round(v * 100) / 100, ehObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const fimDoMes = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10);
const menos = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);

function criar(o) {
  const n = o.dias.length, grupos = { total: new Map(), canais: new Map(), ufs: new Map(), skus: new Map() }; let erro = null;
  const poe = (g, k, l, fat) => { const x = g.get(k) || g.set(k, { un: 0, fat: 0, difs: new Array(n).fill(0) }).get(k); x.un += l.q; x.fat += fat; for (let i = 0; i < n; i++) x.difs[i] += l.difs[i]; };
  function linha(l) {
    const difs = o.dias.map((dia) => { const i = o.imposto(dia, l.uf); if (!i || i.pct === null) { erro = erro || (i ? i.motivo : 'em ' + dia.slice(5, 7) + '/' + dia.slice(0, 4) + ' a empresa não está no Lucro Presumido'); return 0; } return l.im - (l.vn > 0 ? cent(l.vn * i.pct / 100) : 0); });   /* (ao centavo por venda, como o histórico faz: senão a venda que já tem esse imposto mudava de margem — Codex #2783) */
    return { sku: l.sku, canal: l.canal, uf: l.uf, q: l.q, vp: l.vp, vn: l.vn, difs };
  }
  function entrou(l, noSku) { poe(grupos.total, '', l, l.vn); poe(grupos.canais, l.canal, l, l.vn); poe(grupos.ufs, l.uf, l, l.vn); if (noSku) poe(grupos.skus, l.sku, l, l.vp); }
  const com = (g, lista) => lista.filter((x) => g.has(x.id)).map((x) => { const v = g.get(x.id); return Object.assign({}, x, { un: v.un, fat: cent(v.fat), mar: cent(x.mar), sim: v.difs.map((d) => cent(x.mar + d)) }); }).sort((a, b) => b.fat - a.fat || (a.id < b.id ? -1 : 1));
  const resultado = (r) => (erro ? { erro } : { dias: o.dias, total: com(grupos.total, [{ id: '', mar: r.total }])[0] || null, canais: com(grupos.canais, r.canais), ufs: com(grupos.ufs, r.ufs), skus: com(grupos.skus, r.skus) });
  return { linha, entrou, resultado };
}

const pedido = (hoje, periodos) => '/historico-longo?de=' + menos(hoje, DIAS) + '&ate=' + menos(hoje, 1) + '&so_leitura=1&simular=' + periodos.map((p) => fimDoMes(p.ate)).join(',');

/* o IRPJ e a CSLL em % da venda, do mínimo ao máximo: sem o adicional, e com ele inteiro na venda que passa da faixa do trimestre, onde a presunção é maior (lib/dre-presumido; Codex
   #2783). Onde cada venda cai depende do trimestre inteiro: isso é do DRE */
function lucro(t) {
  const a = t.irpj, c = t.csll; if (!a || !c || a.modo !== 'conta' || c.modo !== 'conta') return null;
  const de = (x, pct, acrescimo) => x.presuncao * (1 + acrescimo / 100) * pct / 100, A = a.campos, C = c.campos;
  const r = [de(A, A.percentual, 0) + de(C, C.percentual, 0), de(A, A.percentual + A.adicional, A.acrescimo) + de(C, C.percentual, C.acrescimo)];
  return r.every(Number.isFinite) ? r.map(cent) : null;
}
/* quanto o IPI tira da margem, em pontos, numa venda em SP: [[alíquota, pontos], …] | null (neste período ele não conta, ou a conta não sai) */
function ipi(t) {
  if (!t.ipi || ['fora', 'zero', 'se', 'teste'].includes(t.ipi.modo)) return null;
  const total = (pct) => calcular({ preco: 1e6, uf: 'SP', importado: true, ipi: pct, tributos: t, interna: 0, fcp: 0 }), sem = total(0);
  return IPI_EXEMPLOS.map((pct) => { const r = total(pct); return [pct, sem.ok && r.ok ? Math.round((r.total - sem.total) / 1e3) / 10 : null]; });
}
function montar(o) {
  const c = o.corpo, s = ehObj(c) && c.simulacao, t = ehObj(c) && c.totais;
  if (!ehObj(s) || !ehObj(t)) return { ok: false, erro: 'o histórico veio sem a simulação' };
  if (s.erro) return { ok: false, erro: 'o imposto não saiu: ' + s.erro };
  const fora = t.fora_da_conta || {};
  return { ok: true, de: c.de, ate: c.ate, cortado: !!c.truncado, periodos: o.periodos.map((p) => ({ de: p.de, ate: p.ate, lucro: lucro(p.tributos), ipi: ipi(p.tributos) })), total: s.total, canais: s.canais, ufs: s.ufs, skus: s.skus,
    fora: { pedidos: fora.pedidos || 0, faturamento: fora.faturamento || 0 }, sem_estado: c.pedidos_sem_uf || 0, estimado: !(ehObj(t.financeiro) && t.financeiro.completo) };
}
module.exports = { criar, pedido, montar, DIAS };
