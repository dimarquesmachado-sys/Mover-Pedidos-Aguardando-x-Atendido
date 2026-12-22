'use strict';
/* lib/galpao-volume.js — 22/12/2026 — A CAIXA 2 EM DIANTE DO PRODUTO EM MAIS DE UM VOLUME, NO WMS (docs/PRODUTO-VOLUMES.md).

   O dono (22/12), escolhendo como contar o GH1T (2 caixas, guardadas em lugares diferentes): "Cada caixa na sua posição" — bipa o
   EAN = caixa 1; bipa GH1T-parte2 = caixa 2; cada uma aparece com a quantidade dela na posição dela; o estoque que vai pro Bling são
   as caixas 1, e o sistema avisa se as caixas 2 não baterem.

   No estoque do galpão (lib/galpao-estoque) a caixa 2 em diante é uma LINHA própria, com o código dela — `GH1T-parte2` — como se
   fosse um SKU: contar, mover, desfazer, histórico e caixa master funcionam como sempre. A caixa 1 é o SKU do produto (`GH1T`).
   O que NÃO é igual, e é por isso que esta peça existe: `GH1T-parte2` não é um produto do Bling. Quem fala com o Bling pergunta
   aqui antes:

     parte(dir, sku) → { base: 'GH1T', parte: 2, volumes: 2 } | null
       null = não é a caixa de um produto marcado com 2+ volumes NESTA empresa (lib/produto-volumes): o SKU segue como sempre —
       inclusive o SKU que termina em "-parteN" de verdade, e o registro que não leu ("não sei" não vira caixa de nada).
     skuDoBling(dir, sku) → 'GH1T' (a caixa) | o próprio SKU (o resto): o produto de quem são o saldo e a fila de pedidos. Com a
       GRAFIA de quem perguntou ('Gh1t-parte2' → 'Gh1t'): o filtro `codigo` do Bling distingue maiúscula de minúscula (o
       galpao-estoque guarda a grafia do SKU por isso) e a linha da caixa não tem o ID pra ir direto (Codex #1452). O `base` do
       parte() é em maiúsculas: é pra comparar.

     itensComCaixas(dir, itens) → { itens } | { itens, erro } — (22/12, a SEPARAÇÃO) os itens de um pedido (o kit já nos componentes:
       [{ sku, ean, descricao, qtd, dim }]) com UMA LINHA A MAIS por caixa 2+ de cada produto de 2+ volumes, logo depois dele, na
       mesma quantidade: { sku: 'GH1T-parte2', ean: '', descricao: '📦 CAIXA 2/2 · …', qtd, dim: null, do_volume: 'GH1T' }. O dono
       (22/12), perguntado o que a lista de separação faz com o produto de 2 caixas: "Mandar buscar as 2 caixas". A lista trata a
       caixa como um produto a mais: a posição DELA, o bipe da etiqueta DELA (sem EAN: o do produto é o da caixa 1 — não vale), a
       baixa na linha dela do estoque. O registro dos volumes que não lê: os itens como vieram e o `erro` — "não sei" não inventa
       caixa nem para a separação (quem chama avisa).
       A MEDIDA (`dim`, a que põe o pedido num lugar do 🛒 carrinho — lib/galpao-onda, em cm: `u: 1`): a linha da caixa 2+ leva a
       informada dela (lib/produto-volumes-caixas), ou null (sem medida: o maior lugar livre, marcado); o produto (a caixa 1) com a
       medida da caixa 1 informada vai com ELA (uma cópia do item — a do Bling é a do produto inteiro); sem informar, como veio.

   Regras de quem usa (lib/checkout/rotas-galpao-local, rotas-galpao-aprovar):
   · a caixa NÃO vai pro Bling: nem a contagem dela (o estoque é do SKU, em unidades — a caixa 1), nem a localização;
   · a referência da contagem da caixa (o saldo e a fila) é a do produto: cada unidade tem uma caixa de cada. */
const VOL = require('./produto-volumes');
const PVC = require('./produto-volumes-caixas');   /* (22/12: a medida de cada caixa — o lugar do 🛒 carrinho) */

function parte(dir, sku) {
  const p = VOL.parteDe(dir, String(sku == null ? '' : sku).trim());
  if (!p || p.erro) return null;   /* (o { erro }: marcado, mas sem aquela caixa — GH1T-parte3 de um produto de 2) */
  return { base: String(p.sku).toUpperCase(), parte: p.parte, volumes: p.volumes };
}
function skuDoBling(dir, sku) { if (!parte(dir, sku)) return sku; const c = VOL.lerCodigo(sku); return c ? c.sku : sku; }

function itensComCaixas(dir, itens) {
  const lista = Array.isArray(itens) ? itens : [];
  const reg = VOL.ler(dir);
  if (!reg.ok) return { itens: lista, erro: reg.erro };
  const r = [];
  let med = null;   /* (as medidas informadas das caixas, lidas uma vez — e só se algum item for de 2+ volumes) */
  const dimDe = (k) => { if (!med) med = PVC.medidasDasLinhas(dir); const m = med.ok ? med.porChave[k] : null; return m ? { l: m.medida.l, a: m.medida.a, p: m.medida.p, u: 1 } : null; };
  for (const it of lista) {
    const sku = it && it.sku != null ? String(it.sku).trim() : '';
    const v = sku ? reg.skus[sku.toUpperCase()] : null;
    if (!v || !(v.volumes >= 2)) { r.push(it); continue; }
    const d1 = dimDe(sku.toUpperCase());
    r.push(d1 ? Object.assign({}, it, { dim: d1 }) : it);
    for (let i = 2; i <= v.volumes; i++) r.push({ sku: VOL.codigoDaParte(sku, i), ean: '', descricao: ('📦 CAIXA ' + i + '/' + v.volumes + ' · ' + (it.descricao || sku)).slice(0, 200), qtd: it.qtd, dim: dimDe(VOL.codigoDaParte(sku, i).toUpperCase()), do_volume: sku });
  }
  return { itens: r };
}

module.exports = { parte, skuDoBling, itensComCaixas };
