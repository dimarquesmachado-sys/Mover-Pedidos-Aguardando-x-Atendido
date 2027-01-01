/* 01/01/2027 (GPT GD01, GD03 e GD12) — PEÇA DA TELA DE VENDAS (dashboard.html): a margem de cada PRODUTO, uma definição só pro TOP Produtos, pro total dele e pro Excel, em qualquer período.
   Ninguém a carrega sozinha: tela-em-pecas.js (pelo lib/checkout/dashboard-modelo) põe este texto no lugar do marcador dela, dentro da mesma tela.

   A DEFINIÇÃO: o que o produto vendeu, menos o CUSTO DELE, menos a parte dele no que é do pedido inteiro (imposto, tarifa, frete, estorno, repasse), pelo valor de cada um. É a do histórico
   (lib/checkout/backfill-motor). A regra do dono: "margem nunca por média".
   · GD01: o período curto dividia o LUCRO do pedido pelo valor. A (custo 20) e B (custo 90), a R$ 100 cada num pedido que deu R$ 30, saíam com +15 e +15; no Mês e no Ano, com +50 e −20.
   · GD03: no período longo a venda sem margem entrava como zero: produto sem custo com lucro R$ 0 e 0%, e a taxa de metade das vendas com cara de ser de todas.
   · GD12: a venda sem o frete do vendedor entrava no produto sem dizer que o lucro dela é provisório.
   COMO SE LÊ: a taxa divide o lucro pelo faturamento das MESMAS vendas; quando não são todas, a linha diz de quantas ela fala. Sem nenhuma, "—" (zero de verdade continua zero).

   O produto: { qtd, fat · custo, qtdC (unidades com custo) · mc, qtdM, fatM, custoM (o lucro, e as unidades, o faturamento e o custo das vendas que o têm) · mcF, qtdF (dele, o que está sem o frete) } */

/* → [{ sku, q, mc, valor, custo }] de um pedido, ou [] quando não dá pra saber: pedido sem lucro calculado, ou mais de um produto e falta o valor de algum. A soma é o lucro do pedido */
function margemPorItem(h, P){
  const its = h.itens||[]; if(!P || P.mc==null || !P.custoOk || !its.length) return [];
  const num = v => v!=null && isFinite(Number(v)) ? Number(v) : null, um = its.length===1;
  const ls = its.map(it=>{ const q=Number(it.qtd||1), c=num(it.custo), v=num(it.valor_total); return { sku:it.sku||'(sem SKU)', q, valor:(v==null && um ? P.rp : v), custo:(c!=null ? c : Number(SKUINFO[it.sku].custo))*q }; });
  if(!um && ls.some(l=>l.valor==null || l.valor<0)) return [];
  const soma = k => ls.reduce((a,l)=>a+l[k],0), total = soma('valor'), antes = P.mc + P.custo;   /* o que o pedido deixou antes do custo dos produtos */
  return ls.map(l=>Object.assign(l, { mc: antes*(um ? 1 : total>0 ? l.valor/total : l.q/soma('q')) - l.custo }));   /* tudo a R$ 0 (brinde, garantia): a parte comum vai pela quantidade */
}
const CAMPOS_MARGEM = { mc:'mc', qtdM:'q', fatM:'valor', custoM:'custo' };
function somarMargemDosProdutos(porProd, h){
  const P = calcPL(h), semFrete = fretePendente(h, P);
  margemPorItem(h, P).forEach(m=>{ const p = porProd[m.sku];
    for(const c in CAMPOS_MARGEM) p[c] = (p[c]||0) + m[CAMPOS_MARGEM[c]];
    if(semFrete){ p.qtdF = (p.qtdF||0) + m.q; p.mcF = (p.mcF||0) + m.mc; } });
}
/* a linha do histórico (lib/checkout/margem-por-sku) no mesmo formato. A venda sem frete lá não tem margem: está no "N de M" */
function produtoDoHistorico(x){
  return { sku:x.sku, desc:x.desc, curva:x.curva, qtd:x.un, qtdV:x.un, fat:x.fat, custo:(x.un_c>0 ? x.cus : null), qtdC:x.un_c, mc:x.mar, qtdM:x.un_m, fatM:x.fat_m, custoM:x.cus_m };
}
function taxaDoProduto(p){ return p.mc!=null && p.fatM>0 ? p.mc/p.fatM : null; }
function retornoDoProduto(p){ return p.mc!=null && p.custoM>0 ? p.mc/p.custoM : null; }
/* a linha de TOTAL: os produtos da tela somados, lida como se fosse um produto */
function totalDosProdutos(ps){
  const soma = (k) => { const v = ps.map(p=>p[k]).filter(x=>x!=null).map(Number); return v.length ? v.reduce((a,b)=>a+b,0) : null; }, t = {};
  for(const k of ['qtd','fat','custo','qtdC','mc','qtdM','fatM','custoM','qtdF','mcF']) t[k] = soma(k);
  return t;
}

/* as quatro células: custo, lucro, M.C. % e retorno sobre o custo. O selo vai embaixo do número: ao lado, alargava a coluna e espremia o nome do produto */
function celulasDaMargem(p){
  const un = (n, oque) => (n||0)<p.qtd ? '<br><span class="cvg">'+N(n||0)+'/'+N(p.qtd)+' un. '+oque+'</span>' : '', cor = (v, t) => '<span class="'+(v>=0?'ok':'bad')+'">'+t+'</span>';
  const parte = (p.qtdM||0)<p.qtd ? 'a conta \u00e9 s\u00f3 de '+N(p.qtdM||0)+' das '+N(p.qtd)+' unidades: as que t\u00eam o lucro calculado (o faturamento e o custo s\u00e3o os delas)' : '';
  const taxa = (v) => v==null ? '<span class="dim">\u2014</span>' : '<span'+(parte?' title="'+parte+'"':'')+'>'+cor(v, Math.round(v*100)+'%')+'</span>';
  return '<td class="num">'+(p.custo!=null ? BRL(p.custo)+un(p.qtdC,'c/ custo') : '<span class="dim" title="sem custo cadastrado">\u2014</span>')+'</td>'+
    '<td class="num" style="font-weight:700">'+(p.mc!=null ? cor(p.mc, BRL(p.mc))+un(p.qtdM,'c/ margem')+
      (p.qtdF>0 ? '<br><span class="cvg" title="o frete destas vendas ainda n\u00e3o chegou do marketplace. O lucro delas aqui ('+BRL(p.mcF)+') est\u00e1 sem ele, e vai cair quando ele entrar">\u23f3 '+N(p.qtdF)+' un. sem o frete</span>' : '')
      : '<span class="dim" title="nenhuma venda deste produto tem o lucro calculado ainda: falta o custo, a tarifa, o imposto ou o frete">\u2014</span>')+'</td>'+
    '<td class="num">'+taxa(taxaDoProduto(p))+'</td><td class="num">'+taxa(retornoDoProduto(p))+'</td>';
}

function baixarTopProdutos(){
  const pc = v => v==null ? '' : Math.round(v*100), val = v => v==null ? '' : v;
  baixarPlanilha('top-produtos',
    ['#','SKU','Produto','Curva ABC','Unidades','Faturamento','Custo','Margem (M.C.)','Margem %','Retorno sobre custo %','Unidades com margem','Faturamento dessas unidades','Unidades sem o frete ainda','Margem delas (sem o frete)'],
    (_topProds||[]).map((x,i)=>[i+1, x.sku, x.desc||'', x.curva||'', x.qtd, x.fat, val(x.custo), val(x.mc), pc(taxaDoProduto(x)), pc(retornoDoProduto(x)), x.qtdM||0, x.fatM||0, x.qtdF||0, x.qtdF>0 ? x.mcF : '']));
}
