/* lib/checkout/painel/painel-ean-bling.js — O EAN TROCADO NO BLING DEPOIS QUE O PEDIDO FOI BAIXADO (07/12/2026)
   Trecho do painel do galpão (lib/checkout/painel/painel-galpao.html), à parte pelo teto de ~3.000 linhas: painel-galpao.js põe
   este arquivo junto do PAINEL_SEPARACAO_WMS ao montar o painel. Roda no navegador, dentro do <script> do painel: usa
   pedidoAtual, api, toast, beep, normSku e onScan de lá; quem chama é o onScan, quando o código não confere com nenhuma peça.
   O dono, depois do KJDD-E-076-GOLD da GOOD (o EAN trocado no Bling: o produto chegou com o novo, o Bling tinha o velho): "O EAN
   tem q conversar la com o Bling. Senao pode acabar dando erro depois no checkout offline pra expedir pedido". O pedido guarda,
   em cada peça, o EAN do Bling de quando foi baixado (o ciclo não baixa de novo o pedido que já tem etiqueta): corrigido o EAN no
   Bling, a peça com o código novo dava "código não confere". Agora o código de barras que não confere com nenhuma peça que falta:
   o painel pergunta ao Bling o EAN DE AGORA de cada produto que falta (só pelo SKU, com o detalhe lido de novo — lib/checkout/
   rotas-catalogo, `sku=1&fresco=1`), uma vez por produto neste pedido; a peça passa a ter o de agora (o de antes deixa de valer:
   "o ean do SKU vale") e o bipe é conferido de novo, com a quantidade DELE (Codex #1183: a Qtd que mudar enquanto o Bling responde
   é do próximo bipe). Sem resposta do Bling, não muda nada (o produto pergunta de novo no próximo código que não confere). */
let conferindoEanPedido = null;
/* → true: a pergunta ao Bling começou (ou já está em andamento) — o onScan não diz nada; false: não há o que perguntar */
function eanTalvezTrocado(code, q){
  const ped = pedidoAtual, campo = String(($('qtdConf')||{}).value || '');
  if(!ped || !/^\d{8,14}$/.test(code)) return false;
  const falta = ped.unidades.filter(x=> x.sku && x.bipado<x.qtd && !x.eanDeAgora);
  if(!falta.length) return false;
  if(conferindoEanPedido){ beep(false); toast('⏳ conferindo um código no Bling — bipe de novo em seguida'); return true; }
  conferindoEanPedido = ped;
  toast('🔎 conferindo '+code+' no Bling…');
  (async ()=>{
    try{
      /* (Codex #1183) um por SKU (sem diferença de caixa), perguntado com a grafia do pedido — o `?codigo=` do Bling diferencia */
      const skus = new Map(); for(const x of falta) if(!skus.has(normSku(x.sku))) skus.set(normSku(x.sku), String(x.sku).trim());
      for(const [s, grafia] of skus){
        const r = await api('{{PREFIXO}}/buscar-produto?sku=1&fresco=1&q='+encodeURIComponent(grafia)).catch(()=>null);
        if(pedidoAtual!==ped) return;
        const p = r && r.produto;
        if(!p || normSku(p.sku)!==s || typeof p.ean_bling!=='string') continue;   /* (não deu pra saber deste: fica como estava) */
        for(const x of ped.unidades) if(normSku(x.sku)===s){ x.eanDeAgora = true; x.ean = p.ean_bling || null; }
        renderItens();   /* (Codex #1183: a peça mostra o EAN de agora, mesmo que o bipe não confira) */
        if(p.ean_bling===code) break;
      }
    } finally { conferindoEanPedido = null; }
    onScan(code, { q, campo });   /* (o pedido é o mesmo: cada resposta confere, e daqui até aqui não há espera) */
  })();
  return true;
}
