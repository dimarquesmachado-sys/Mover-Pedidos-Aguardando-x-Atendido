/* 01/01/2027 (GPT GD04 e GD11) — PEÇA DA TELA DE VENDAS (dashboard.html): o Excel do período longo (Mês, Ano), lido página por página do histórico.
   Ninguém a carrega sozinha: tela-em-pecas.js (pelo lib/checkout/dashboard-modelo) põe este texto no lugar do marcador dela, dentro da mesma tela.

   O QUE HAVIA: a página que falhava virava o fim da lista, e o arquivo saía com 200 das 201 vendas sem aviso nenhum; parava em 40 mil calado; o canal era relido a cada página (trocou o filtro no
   meio, misturou ML com Shopee); e quem desistia no aviso da busca ficava com o botão travado até recarregar a tela.
   AGORA: período e canal são os do clique. Página que falha é pedida de novo; não veio, não há arquivo. No fim, a conta tem que bater com o total que o servidor diz, sem pedido repetido:
   se as vendas mudaram no meio (entrou uma nova), lê tudo de novo; não bateu, não há arquivo. Nunca um Excel pela metade com cara de inteiro. */
// 01/08: nome de arquivo seguro a partir do canal (o Diego baixou dois e vieram iguais)
function canalArquivo(k){ return String(nomeCanal(k)||k).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'').toLowerCase(); }
/* uma página das vendas do período → a resposta do servidor; lança com o motivo. f = { de, ate, canal } */
async function paginaDoHistorico(f, pg){
  let motivo = '';
  for(let n=1; n<=3; n++){
    if(n>1) await new Promise(ok => setTimeout(ok, 1500*(n-1)));
    try{
      // 01/08: o Excel baixava TODOS os canais mesmo com o filtro ligado — agora leva o canal
      const r = await fetch(MOD+'/historico-linhas?de='+f.de+'&ate='+f.ate+'&pagina='+pg+'&lim=200'+(f.canal?('&canal='+encodeURIComponent(f.canal)):''), {credentials:'same-origin'});
      const d = await r.json().catch(()=>null);
      if(d && d.ok && Array.isArray(d.pedidos) && isFinite(Number(d.total_pedidos)) && Number(d.total_paginas)>=1) return d;
      motivo = (d && d.erro) || ('o servidor respondeu HTTP '+r.status);
      if(r.status>=401 && r.status<=404){ motivo = 'o acesso de admin caiu (HTTP '+r.status+'): entre de novo'; break; }
    }catch(e){ motivo = 'sem resposta do servidor ('+(e.message||e)+')'; }
  }
  throw new Error('a página '+pg+' não veio: '+motivo);
}
/* todas as vendas do período, conferidas → [pedido]; lança se não fechar. `avisa(lidas, total)` a cada página */
async function lerHistoricoInteiro(f, avisa){
  for(let volta=1; ; volta++){
    const pedidos = [], vistos = new Set(); let total = null, paginas = 1, versao, mudou = false;
    for(let pg=1; pg<=paginas && !mudou; pg++){
      const d = await paginaDoHistorico(f, pg);
      if(total===null){ total = Number(d.total_pedidos); paginas = Number(d.total_paginas); versao = d.versao; }
      /* `versao`: a lista de pedidos que o servidor está paginando (GD05); a última página é o que ele devolve quando a pedida deixou de existir */
      if(Number(d.total_pedidos)!==total || Number(d.pagina)!==pg || d.versao!==versao) mudou = true;
      for(const o of d.pedidos){ if(vistos.has(o.numero)) mudou = true; vistos.add(o.numero); pedidos.push(o); }
      avisa(pedidos.length, total);
    }
    if(!mudou && pedidos.length===total) return pedidos;
    if(volta>=3) throw new Error('as vendas do período mudaram durante a leitura (li '+N(pedidos.length)+' de '+N(total)+'). Espere alguns minutos');
  }
}
// baixa TODAS as vendas de um período longo, página por página, direto do histórico
async function baixarHistoricoCompleto(iv){
  const f = { de: iv.de, ate: iv.ate, canal: anCanal||'' };   /* o filtro do clique vale até o fim */
  /* perguntar ANTES de travar o botão: quem desiste pode tentar de novo */
  if(anSku && String(anSku).trim() && !confirm('A busca por texto n\u00e3o filtra o Excel no per\u00edodo longo \u2014 ele vai sair com '+(f.canal?('o canal '+nomeCanal(f.canal)):'todos os canais')+' inteiro.\n\nBaixar assim mesmo?')) return;
  const btns = document.querySelectorAll('[onclick*="baixarCSV"]');
  btns.forEach(b=>{ b.disabled=true; b.dataset.antes=b.innerHTML; b.textContent='⏳ montando…'; });
  try{
    const pedidos = await lerHistoricoInteiro(f, (lidas, total)=>{ if(btns.length) btns[0].textContent = '⏳ '+N(lidas)+' de '+N(total)+'…'; });
    if(!pedidos.length){ alert('sem vendas no filtro atual'); return; }
    baixarPlanilha('analise-vendas-'+(f.canal?(canalArquivo(f.canal)+'-'):'')+f.de+'_a_'+f.ate,
      ['Data','Pedido','Venda no marketplace','Canal','Produtos','Unidades','Venda (NF)','Produtos (R$)','Custo','Imposto','Comissao','Frete vendedor','Margem (M.C.)','Margem %','Fonte comissao/frete'],
      pedidos.map(o=>{
        const pcm = o.vnota>0 && !o.margem_incompleta ? Math.round(o.margem/o.vnota*1000)/10 : '';
        return [
          String(o.data||'').split('-').reverse().join('/'),
          o.numero, o.numero_loja||'', nomeCanal(canalKey(o.canal)),
          (o.itens||[]).map(i=>(Number(i.qtd)||1)+'x '+(i.sku||'')).join(' | '),
          o.un, o.vnota, o.vprod, o.custo, o.imposto, o.comissao, o.frete, (o.margem_incompleta?'':o.margem), pcm,
          (o.financeiro||'')   /* 16/11 (P1-4): a fonte da comissão/frete do pedido (real | estimado | ausente) */
        ];
      }));
  }catch(e){ alert('Não baixei a planilha, pra ela não sair incompleta: '+(e.message||e)+'.\n\nTente de novo.'); }
  finally{ btns.forEach(b=>{ b.disabled=false; b.innerHTML=b.dataset.antes; }); }   /* o botão volta como era (no celular, só a seta) */
}
