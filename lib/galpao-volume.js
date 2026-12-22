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

   Regras de quem usa (lib/checkout/rotas-galpao-local, rotas-galpao-aprovar):
   · a caixa NÃO vai pro Bling: nem a contagem dela (o estoque é do SKU, em unidades — a caixa 1), nem a localização;
   · a referência da contagem da caixa (o saldo e a fila) é a do produto: cada unidade tem uma caixa de cada. */
const VOL = require('./produto-volumes');

function parte(dir, sku) {
  const p = VOL.parteDe(dir, String(sku == null ? '' : sku).trim());
  if (!p || p.erro) return null;   /* (o { erro }: marcado, mas sem aquela caixa — GH1T-parte3 de um produto de 2) */
  return { base: String(p.sku).toUpperCase(), parte: p.parte, volumes: p.volumes };
}
function skuDoBling(dir, sku) { if (!parte(dir, sku)) return sku; const c = VOL.lerCodigo(sku); return c ? c.sku : sku; }

module.exports = { parte, skuDoBling };
