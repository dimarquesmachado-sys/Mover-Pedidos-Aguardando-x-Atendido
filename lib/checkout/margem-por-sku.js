'use strict';
/* 01/01/2027 (GPT GD03) — A MARGEM DE CADA PRODUTO NO PERÍODO LONGO, COM A COBERTURA DELA.
   O agregado somava `mar += (mg || 0)`: a venda sem margem (falta o custo, a comissão ou o frete) entrava como ZERO, e a resposta não dizia. O produto sem custo aparecia com lucro R$ 0 e 0%, e o
   que tinha custo numa de duas vendas aparecia com metade da taxa dele. O dono: "número errado é pior que número ausente".
   Agora cada produto diz de quantas unidades a margem fala, e quanto elas venderam e custaram: quem mostra a taxa divide as duas coisas do MESMO conjunto de vendas.
     un · fat · cus   tudo que vendeu (o custo, das que têm)
     un_c             unidades com custo
     mar              a margem das vendas que a têm — null quando NENHUMA tem (zero de verdade continua zero)
     un_m · fat_m · cus_m   unidades, faturamento e custo DESSAS vendas
   A venda sem custo não tem margem, ainda que uma tenha sido gravada (as antigas, de antes de o custo ser exigido). Nenhum total do período passa por aqui: isto é só por produto. */
const cent = (v) => Math.round(v * 100) / 100;

const novo = (sku, desc) => ({ sku, desc: desc || '', un: 0, fat: 0, cus: 0, un_c: 0, mar: null, un_m: 0, fat_m: 0, cus_m: 0 });

/* soma uma linha de venda. → true quando a margem dela entrou na do produto: só essa pode ser acertada depois (o frete previsto da Magalu, a tarifa do TikTok) */
function somar(p, l) {
  p.un += l.q; p.fat += l.vp;
  if (l.cu == null) return false;
  p.cus += l.cu; p.un_c += l.q;
  return l.mg == null ? false : comMargem(p, l);
}
/* a margem de uma linha já somada, conhecida agora ou só no fim da leitura (a da Magalu que esperava o frete) */
function comMargem(p, l) { p.mar = (p.mar || 0) + l.mg; p.un_m += l.q; p.fat_m += l.vp; p.cus_m += l.cu; return true; }

/* a linha da resposta */
const linha = (p, curva) => ({ sku: p.sku, desc: p.desc, un: p.un, fat: cent(p.fat), cus: cent(p.cus), mar: p.mar == null ? null : cent(p.mar), curva,
  un_c: p.un_c, un_m: p.un_m, fat_m: cent(p.fat_m), cus_m: cent(p.cus_m) });

/* os produtos do topo de uma ordem. `valor(p)` null = não se sabe: não disputa lugar com quem tem o número */
const topo = (lista, valor, n) => lista.map((p) => ({ p, v: valor(p) })).filter((x) => x.v != null && Number.isFinite(x.v)).sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.p);
const taxa = (p) => (p.mar != null && p.fat_m > 0 ? p.mar / p.fat_m : null);
const retorno = (p) => (p.mar != null && p.cus_m > 0 ? p.mar / p.cus_m : null);

module.exports = { novo, somar, comMargem, linha, topo, taxa, retorno };
