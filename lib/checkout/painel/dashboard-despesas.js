/* 29/12/2026 (Codex A343) — PEÇA DA TELA DE VENDAS (dashboard.html): as despesas do período por marketplace (Mercado Livre, Shopee, TikTok, Magalu), a fatura do cartão, os avisos da margem e o balão "de onde vem".
   Ninguém a carrega sozinha: tela-em-pecas.js (pelo lib/checkout/dashboard-modelo) põe este texto no lugar do marcador dela, dentro da mesma tela. */
/* 02/09 — FATURA DO CARTÃO: o que o ML debita no cartão todo dia 18, pelo CICLO do ML (13→12)
   e não pelo período selecionado — cobrança mensal não rateia por dia sem mentir. A composição
   mostra ads, Full, Minha página e impostos, pra fechar com a fatura que chega no e-mail. */
async function carregarFaturaCartao(){
  const el = document.getElementById('mlFatura'); if(!el) return;
  try{
    /* 02/09 (pedido do dono): mostrar DUAS faturas — a última fechada (valor definitivo, com a
       data de débito) e a que está em andamento (acumulando). No dia 13 uma fecha e outra
       começa ao mesmo tempo; com um card só, uma delas sumiria. Independe do período
       selecionado, porque a fatura segue o ciclo do ML. */
    const r = await fetch(MOD+'/ml-fatura-cartao', {credentials:'same-origin'});
    const d = await r.json().catch(()=>null);
    if(!d || !d.ok){ el.innerHTML = '<span class="dim">n\u00e3o consegui ler a fatura do cart\u00e3o</span>'; return; }
    const lista = d.faturas || [];
    const idade = (typeof d.idade_horas === 'number') ? d.idade_horas : null;
    const idadeTxt = idade == null ? 'sem data de sincroniza\u00e7\u00e3o' : (idade < 1 ? 'sincronizado h\u00e1 menos de 1h' : 'sincronizado h\u00e1 ' + idade + 'h');
    if(!lista.length){ el.innerHTML = '<span class="dim">\ud83d\udcb3 fatura do cart\u00e3o: sem dado (' + idadeTxt + ')' + (d.sem_marca ? ' \u2014 ' + d.sem_marca + ' tarifa(s) antigas sem a marca; re-sincronize o faturamento do ML' : '') + '</span>'; return; }
    const emAndamento = lista.find(f => f.situacao === 'em andamento');
    const fechadas = lista.filter(f => f.situacao !== 'em andamento');
    const ultimaFechada = fechadas[0] || null;
    const fmtD = s => s ? s.slice(8,10)+'/'+s.slice(5,7) : '';
    const bloco = (f, destaque) => {
      const cor = destaque ? '#c084fc' : '#e879f9';
      const sit = f.situacao === 'em andamento'
        ? '<b style="color:#c084fc">em andamento</b>'
        : (f.situacao.indexOf('em andamento') === 0 ? '<b style="color:#f87171">' + f.situacao + '</b>'
        : (f.situacao.indexOf('debitada') === 0 ? '<b style="color:#4ade80">debitada em ' + fmtD(f.debito) + '</b>' : '<b style="color:#fbbf24">' + f.situacao + '</b>'));
      let h = '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;margin-bottom:6px">';
      h += '<div class="miniTot" style="border-color:' + cor + ';min-width:230px"><div class="mut" style="font-size:11px">\ud83d\udcb3 Fatura do cart\u00e3o \u00b7 <b>' + f.rotulo + '</b></div>'
         + '<div style="font-size:18px;color:' + cor + '"><b>' + BRL(f.total) + '</b></div>'
         + '<div class="mut" style="font-size:10px">ciclo ' + fmtD(f.de) + ' \u2192 ' + fmtD(f.ate) + ' \u00b7 ' + sit + '</div>'
         /* 01/10 — portado da Girassol no mesmo PR: o dono: "no painel tem q mostrar igual o
            débito do cartão q vem no email". O número grande é o débito; esta linha mostra o
            cobrado e o estornado, que é o que explica a diferença contra o e-mail.
            A AMB é justamente a empresa do caso que motivou tudo — deixá-la pra trás seria o
            erro que a regra da casa chama de "vacilar com a cópia". */
         + ((f.estornado && f.estornado < 0)
             ? '<div class="mut" style="font-size:10px">cobrado ' + BRL(f.cobrado || 0) + ' \u00b7 estornado ' + BRL(f.estornado) + '</div>'
             : '')
         + '</div>';
      for(const c of (f.composicao||[])){
        h += '<div class="miniTot" style="border-color:#475569"><div class="mut" style="font-size:11px">' + c.rotulo + '</div><div style="font-size:14px"><b>' + BRL(c.valor) + '</b></div></div>';
      }
      return h + '</div>';
    };
    /* 01/01/2027, o dono, com "Publicidade R$ 88,60" (ontem) em cima e "R$ 3.146,68" na fatura embaixo: "pq os gastos de publicidade não batem?" — um é do período escolhido, o outro é do mês da fatura */
    let h = '<div class="mut" style="font-size:11px;margin-bottom:5px">Daqui pra baixo é a <b>fatura do mês inteiro</b> (do dia 13 ao dia 12): não muda com o período escolhido lá no alto, então não é igual aos valores de cima.</div>';
    if(ultimaFechada) h += bloco(ultimaFechada, false);
    if(emAndamento) h += bloco(emAndamento, true);
    h += '<div class="mut" style="font-size:10.5px;margin-top:4px">\u2139 s\u00f3 o que o ML cobra FORA da venda vai pro cart\u00e3o (o resto ele desconta no repasse). A fatura fecha dia 12 e \u00e9 debitada dia 18; a de cima \u00e9 a \u00faltima fechada, a de baixo acumula at\u00e9 o pr\u00f3ximo fechamento. ' + idadeTxt + '.'
       + (d.sem_marca ? ' \u26a0 ' + d.sem_marca + ' tarifa(s) antigas ainda sem a marca de cobran\u00e7a.' : '') + '</div>';
    el.innerHTML = h;
  }catch(e){ el.innerHTML = '<span class="dim">n\u00e3o consegui ler a fatura do cart\u00e3o</span>'; }
}
async function carregarDespesasML(){
  const iv = intervalo(); const ck = iv.de + '|' + iv.ate;
  const el = document.getElementById('mlbCards'); if(!el) return;
  if(_mlbCache[ck]){ desenharDespesasML(_mlbCache[ck]); return; }
  /* 15/12 (Codex A092/A093): a resposta é guardada pelo período que ELA pediu, e só desenha (e refaz o topo) se a tela
     ainda estiver nele — a de um período que o filtro já deixou fica no cache, sem pintar a tela errada. Quem lê o total
     (despesasDoPeriodo) lê a MESMA entrada do cache que o detalhe: voltar a um período lido dá o mesmo lucro. A falha
     fica marcada (o topo diz "parcial", não desconta zero) e tenta de novo em 1 minuto. */
  if(_despEspera(_mlbVoo, _mlbFalha, ck, el, '<span class="dim">n\u00e3o consegui ler o faturamento do ML \u2014 tento de novo em 1 minuto</span>', 'ml', carregarDespesasML)) return;
  _mlbVoo[ck] = 1; el.innerHTML = 'carregando\u2026';
  let d = null;
  try{
    const r = await fetch(MOD+'/ml-billing-resumo?de='+iv.de+'&ate='+iv.ate, {credentials:'same-origin'});
    d = await r.json().catch(()=>null);
  }catch(e){ d = null; }
  delete _mlbVoo[ck];
  if(d && d.ok){ _mlbCache[ck] = d; delete _mlbFalha[ck]; } else _mlbFalha[ck] = Date.now();
  if(!_despAinda(ck)) return;
  if(d && d.ok) desenharDespesasML(d);
  else { el.innerHTML = '<span class="dim">n\u00e3o consegui ler o faturamento do ML \u2014 tento de novo em 1 minuto</span>'; _despTentarDeNovo('ml', ck, carregarDespesasML, 61000); }
  // 02/08: o Diego quer o topo como INDICADOR TOTAL — o card do Lucro mostra o valor com as despesas do ML já descontadas.
  try{ render(); }catch(e){}
}
// ── 06/08 (d191): DESPESAS E DEVOLUÇÕES DA SHOPEE ─────────────────────────────
// Vêm da API oficial da Shopee (carteira + devoluções), coletadas pela rotina
// noturna e guardadas em disco — do mesmo jeito que o faturamento do ML.
// Por que isso importa: NADA disso passa pelo Bling. O maior item é o
// ADJUSTMENT_FOR_RR — a Shopee já tinha pago, o cliente devolveu e ela tirou o
// dinheiro de volta da carteira. É o custo da devolução, e até hoje não aparecia.
let _shpCache = {}, _shpFalha = {}, _shpVoo = {};   // financeiro da Shopee por período (idem)
const NOME_TIPO_SHP = {
  ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED: '↩️ Devolução (estorno após pagamento)',
  ADJUSTMENT_CENTER_DEDUCT: '⚖️ Ajuste da Shopee',
  ESCROW_VERIFIED_MINUS: '➖ Correção de repasse',
  ADS_TOPUP: '📢 Publicidade (Ads)',
  SPM_DEDUCT: '📢 Recarga de Ads (paga da carteira)',
  SVS_PAYMENT_DEDUCT: '📢 Recarga de Ads (paga da carteira)',   /* 22/12: no painel da Shopee é "Pagamento no Saldo da Carteira - Recarga Ads" (conferido pelo dono no lançamento de 20/12, R$ 300) */
  FBS_FEE: '📦 Armazenagem Full',
  VENDA_DEVOLVIDA: '↩️ Vendas devolvidas (o que custaram)'   /* 31/12: a venda que voltou saiu do faturamento e do lucro; aqui fica só o que a loja perdeu nela (lib/shopee-vendas-desfeitas) */
};
const MOTIVO_SHP = {
  CHANGE_MIND: 'mudou de ideia', WRONG_ITEM: 'item errado', NOT_RECEIPT: 'diz que não recebeu',
  FUNCTIONAL_DMG: 'chegou com defeito', ITEM_NOT_FIT: 'não serviu', ITEM_MISSING: 'faltou item'
};
// ── DEVOLUÇÕES DO ML: vem da peça compartilhada ─────────────────────────────────
// As 48 linhas que ficavam aqui viraram `lib/checkout/painel-devolucoes-ml.js`.
// Conferência em `docs/paridade-pecas.md` (PRONTA): a peça tem a tabela "SKU que mais voltou"
// com as 4 colunas, por motivo, por status, o aviso de coleta e — desde o #658 — a CARGA
// AUTOMÁTICA ao trocar o período e o cache por `de|ate`, que era o que faltava.
/* 01/01/2027: guardado pelo período, como o ML e a Shopee: o custo do TikTok passou a entrar no Lucro Bruto, e o topo lê daqui (Codex #291: a resposta de outro período não pinta a tela) */
let _tkCache = {}, _tkFalha = {}, _tkVoo = {};
let _mgSeq = 0;
async function carregarDespesasMagalu(){
  const iv = intervalo(); const meu = ++_mgSeq;
  const el = document.getElementById('mgCards'); if(!el) return;
  try{
    const r = await fetch(MOD+'/magalu-cancelados?de='+iv.de+'&ate='+iv.ate, {credentials:'same-origin'});
    const d = await r.json().catch(()=>null);
    if(meu !== _mgSeq) return;   /* o período já mudou */
    if(!d){ el.innerHTML = '<span class="dim">n\u00e3o consegui ler os cancelamentos do Magalu</span>'; return; }
    if(d.indisponivel || d.valor_a_descontar === null || d.valor_a_descontar === undefined){
      el.innerHTML = '<span class="dim">\u26a0 ' + (d.indisponivel || d.erro || 'n\u00e3o deu pra calcular agora') + '</span>';
      return;
    }
    desenharDespesasMagalu(d);
  }catch(e){ if(meu === _mgSeq) el.innerHTML = '<span class="dim">n\u00e3o consegui ler os cancelamentos do Magalu</span>'; }
}
function desenharDespesasMagalu(d){
  const el = document.getElementById('mgCards'); if(!el) return;
  const linhas = [
    ['\ud83e\uddfe Vendas canceladas', d.valor_a_descontar||0, '#f87171', 'vendas faturadas e depois canceladas/estornadas \u2014 J\u00c1 saem do faturamento pelo Bling; aqui \u00e9 pra tratar a NF'],
    ['\ud83c\udfea Comiss\u00e3o envolvida', d.comissao_a_descontar||0, '#fb923c', 'comiss\u00e3o do Magalu nessas vendas'],
  ];
  let h = '<div style="display:flex;flex-wrap:wrap;gap:10px">';
  for(const [nome,val,cor,dica] of linhas){
    h += '<div class="miniTot" title="'+dica+'" style="border-color:'+cor+'"><div class="mut" style="font-size:11px">'+nome+'</div><div style="font-size:16px;color:'+cor+'"><b>'+BRL(val)+'</b></div></div>';
  }
  h += '<div class="miniTot" style="border-color:#60a5fa"><div class="mut" style="font-size:11px">\ud83d\udce6 Pedidos</div><div style="font-size:18px;color:#60a5fa"><b>'+(d.a_descontar||0)+'</b></div></div>';
  h += '</div>';
  const cls = d.por_classe || {};
  const nomes = { nf_sem_saida:'nunca saiu do CD', saiu_e_nao_entregou:'saiu e n\u00e3o entregou', entregue_e_cancelado:'entregue e cancelado', entregue_apos_estorno:'entregue AP\u00d3S o estorno', estornado_apos_envio:'devolvido ap\u00f3s envio' };
  const det = Object.keys(cls).filter(k=>nomes[k]).map(k=>nomes[k]+': <b>'+cls[k]+'</b>').join(' \u00b7 ');
  const avisos = [];
  if(det) avisos.push(det);
  if(cls.entregue_apos_estorno) avisos.push('\u26a0 <b>'+cls.entregue_apos_estorno+'</b> pedido(s) foram ENTREGUES depois do estorno \u2014 cliente ficou com produto e dinheiro, vale contestar');
  if(d.a_conferir) avisos.push('\u26a0 <b>'+d.a_conferir+'</b> pedido(s) em v\u00e1rios pacotes: s\u00f3 uma parte caiu, e o Magalu n\u00e3o diz o valor ou a nota dela. Fora do total; os pedidos inteiros somam '+BRL(d.valor_a_conferir||0)+'. Confira no portal qual pacote voltou');
  if(d.nao_pagos_ignorados) avisos.push(d.nao_pagos_ignorados+' cancelamento(s) de venda <b>n\u00e3o paga</b> ignorados ('+BRL(d.valor_nao_pago_ignorado||0)+') \u2014 nunca entraram no faturamento');
  /* Codex #304: o dashboard JÁ exclui do faturamento a venda marcada como cancelada pelo
     Bling (_cancelado / cancelado_mkt). Somar esta linha ao lucro seria descontar a mesma
     coisa DUAS vezes — o mesmo erro que evitamos com os não pagos. Por isso a seção é
     INFORMATIVA: mostra o que o Magalu cancelou e o que fazer com a NF, sem entrar na conta
     de novo. Dito na tela pra ninguém somar por engano. */
  avisos.push('\u2139 estas vendas <b>j\u00e1 saem do faturamento</b> quando o Bling as marca como canceladas \u2014 esta se\u00e7\u00e3o \u00e9 pra <b>tratar a NF</b> (imposto) e ver o que voltou, n\u00e3o pra descontar de novo');
  if(d.periodo_parcial) avisos.push('\u26a0 per\u00edodo anterior \u00e0 coleta (desde '+(d.coberto_desde||'?')+') \u2014 total PARCIAL');
  if(d.nfs_ja_canceladas) avisos.push(d.nfs_ja_canceladas+' NF(s) <b>j\u00e1 canceladas</b> ('+BRL(d.valor_nfs_ja_canceladas||0)+') \u2014 fora da lista de trabalho, nada a fazer');
  if(d.ignorados_sem_seller) avisos.push(d.ignorados_sem_seller+' registro(s) sem identifica\u00e7\u00e3o de loja ficaram de fora \u2014 recolete os cancelados pra inclu\u00ed-los');
  if(typeof d.horas_desde_a_coleta === 'number' && d.horas_desde_a_coleta > 48) avisos.push('coleta do Magalu tem <b>'+d.horas_desde_a_coleta+'h</b> \u2014 o n\u00famero pode estar incompleto');
  if(avisos.length) h += '<div class="mut" style="font-size:11px;margin-top:8px">' + avisos.map(a=>'\u2022 '+a).join('<br>') + '</div>';
  el.innerHTML = h;
}
async function carregarDespesasTikTok(){
  const iv = intervalo(); const ck = iv.de + '|' + iv.ate;
  const el = document.getElementById('tkCards'); if(!el) return;
  const NAO = '<span class="dim">n\u00e3o consegui ler as devolu\u00e7\u00f5es do TikTok \u2014 tento de novo em 1 minuto</span>';
  if(_tkCache[ck]){ desenharDespesasTikTok(_tkCache[ck]); return; }
  if(_despEspera(_tkVoo, _tkFalha, ck, el, NAO, 'tk', carregarDespesasTikTok)) return;
  _tkVoo[ck] = 1; el.innerHTML = 'carregando\u2026';
  let d = null;
  try{
    const r = await fetch(MOD+'/tiktok-custo-devolucoes?de='+iv.de+'&ate='+iv.ate, {credentials:'same-origin'});
    d = await r.json().catch(()=>null);
  }catch(e){ d = null; }
  delete _tkVoo[ck];
  const veio = !!(d && (d.ok || d.indisponivel));
  if(veio){ _tkCache[ck] = d; delete _tkFalha[ck]; } else _tkFalha[ck] = Date.now();
  if(!_despAinda(ck)) return;
  if(veio) desenharDespesasTikTok(d);
  else { el.innerHTML = NAO; _despTentarDeNovo('tk', ck, carregarDespesasTikTok, 61000); }
  try{ render(); }catch(e){}   /* o Lucro Bruto l\u00e1 em cima desconta este custo */
}
function desenharDespesasTikTok(d){
  const el = document.getElementById('tkCards'); if(!el) return;
  /* indispon\u00edvel N\u00c3O \u00e9 zero: mostrar R$ 0,00 faria concluir que n\u00e3o houve devolu\u00e7\u00e3o */
  if(d.indisponivel || d.custo_total === null || d.custo_total === undefined){ el.innerHTML = '<span class="dim">\u26a0 ' + (d.indisponivel || 'n\u00e3o deu pra calcular agora') + '</span>'; return; }
  const vd = d.vendas_devolvidas || {};
  const linhas = [
    ['\u21a9\ufe0f Vendas que voltaram', vd.custo||0, '#f472b6', 'o que custaram as vendas devolvidas ou canceladas: a taxa que o TikTok n\u00e3o devolveu e o frete, menos o que ele pagou \u00e0 loja. Negativo = sobrou dinheiro'],
    ['\ud83d\udcb8 D\u00e9bito no extrato', Math.abs(d.debito_extrato||0), '#f87171', 'estorno, reembolso parcial e taxa que o TikTok debitou'],
    ['\ud83d\ude9a Frete de devolu\u00e7\u00e3o', d.frete_devolucao_loja||0,   '#fb923c', 'frete da volta pago pela loja \u2014 s\u00f3 o que ainda N\u00c3O est\u00e1 dentro do d\u00e9bito acima'],
    ['\ud83d\udc9a Compensa\u00e7\u00e3o', d.compensacao_recebida||0,          '#34d399', 'o TikTok assumiu a culpa e devolveu \u2014 abate do custo'],
  ];
  let h = '<div style="display:flex;flex-wrap:wrap;gap:10px">';
  for(const [nome,val,cor,dica] of linhas){
    h += '<div class="miniTot" title="'+dica+'" style="border-color:'+cor+'"><div class="mut" style="font-size:11px">'+nome+'</div><div style="font-size:16px;color:'+cor+'"><b>'+BRL(val)+'</b></div></div>';
  }
  h += '<div class="miniTot" style="border-color:#e879f9"><div class="mut" style="font-size:11px">\ud83e\uddfe Custo total</div><div style="font-size:18px;color:#e879f9"><b>'+BRL(d.custo_total||0)+'</b></div></div>';
  h += '</div>';
  const avisos = [];
  if(vd.quantidade) avisos.push('<b>'+N(vd.quantidade)+'</b> '+(vd.quantidade === 1 ? 'venda deste per\u00edodo voltou ou foi cancelada' : 'vendas deste per\u00edodo voltaram ou foram canceladas')+' ('+BRL(vd.valor||0)+'): j\u00e1 est\u00e3o fora do faturamento e do lucro, no dia da venda. Aqui fica s\u00f3 o que custaram.'+(vd.compensou ? ' J\u00e1 descontados '+BRL(vd.compensou)+' que o TikTok pagou \u00e0 loja por elas.' : ''));
  if(d.pedidos_sem_lancamento) avisos.push(d.pedidos_sem_lancamento+' devolu\u00e7\u00e3o(\u00f5es) ainda <b>sem lan\u00e7amento</b> no extrato \u2014 o custo do per\u00edodo pode subir depois');
  if(d.custo_de_venda_anterior) avisos.push(BRL(Math.abs(d.custo_de_venda_anterior))+' vem de <b>venda anterior</b> a este per\u00edodo (estorno tardio)');
  if(d.frete_ja_embutido_no_debito) avisos.push(BRL(d.frete_ja_embutido_no_debito)+' de frete j\u00e1 est\u00e3o <b>dentro</b> do d\u00e9bito \u2014 n\u00e3o somados de novo');
  if(typeof d.horas_desde_a_coleta === 'number' && d.horas_desde_a_coleta > 48) avisos.push('coleta do TikTok tem <b>'+d.horas_desde_a_coleta+'h</b> \u2014 o n\u00famero pode estar incompleto');
  if(d.nunca_coletou) avisos.push('\u26a0 nunca houve coleta bem-sucedida de <b>'+d.nunca_coletou.join(' e ')+'</b> \u2014 este total N\u00c3O \u00e9 confi\u00e1vel');
  else if(d.coleta_falhando) avisos.push('\u26a0 a \u00faltima coleta do TikTok <b>falhou</b> \u2014 o n\u00famero \u00e9 do que j\u00e1 estava guardado');
  if(d.cobertura_desconhecida) avisos.push('\u26a0 n\u00e3o d\u00e1 pra afirmar a cobertura desta janela (varredura incompleta) \u2014 trate como PARCIAL');
  else if(d.periodo_parcial) avisos.push('per\u00edodo <b>anterior</b> ao que foi coletado (desde '+(d.coberto_desde||'?')+') \u2014 total PARCIAL');
  if(avisos.length) h += '<div class="mut" style="font-size:11px;margin-top:8px">' + avisos.map(a=>'\u2022 '+a).join('<br>') + '</div>';
  el.innerHTML = h;
}
async function carregarDespesasShopee(){
  const iv = intervalo(); const ck = iv.de + '|' + iv.ate;
  const el = document.getElementById('shpCards'); if(!el) return;
  if(_shpCache[ck]){ desenharDespesasShopee(_shpCache[ck]); return; }
  /* 15/12 (Codex A092/A093): o mesmo do ML — guardada pelo período dela, desenha só se a tela ainda estiver nele */
  if(_despEspera(_shpVoo, _shpFalha, ck, el, '<span class="dim">n\u00e3o consegui ler o financeiro da Shopee \u2014 tento de novo em 1 minuto</span>', 'shp', carregarDespesasShopee)) return;
  _shpVoo[ck] = 1; el.innerHTML = 'carregando\u2026';
  let d = null;
  try{
    const r = await fetch(MOD+'/shopee/resumo?de='+iv.de+'&ate='+iv.ate, {credentials:'same-origin'});
    d = await r.json().catch(()=>null);
  }catch(e){ d = null; }
  delete _shpVoo[ck];
  if(d && d.ok){ _shpCache[ck] = d; delete _shpFalha[ck]; } else _shpFalha[ck] = Date.now();
  if(!_despAinda(ck)) return;
  if(d && d.ok) desenharDespesasShopee(d);
  else { el.innerHTML = '<span class="dim">n\u00e3o consegui ler o financeiro da Shopee \u2014 tento de novo em 1 minuto</span>'; _despTentarDeNovo('shp', ck, carregarDespesasShopee, 61000); }
  // d192: o card 💎 desconta TAMBÉM o que a Shopee tira da carteira, como já fazia com o ML.
  try{ render(); }catch(e){}
}
/* ── DESPESAS DA SHOPEE: vêm da peça compartilhada ──────────────────────────────────────────
   As 90 linhas que ficavam aqui viraram `lib/checkout/render-despesas-shopee.js`, servida como
   `/amb-checkout-offline/js/despesas-shopee.js`. O teste `teste-render-despesas-shopee` compara a
   saída das duas e exige HTML IDÊNTICO — é ele que garante que nada mudou na tela.
   As dependências vão por PARÂMETRO; em especial o `MOD`, que monta os links do pedido: sem ele a
   peça abriria o pedido da loja errada. */
function desenharDespesasShopee(d){
  if (!window.pecaDespesasShopee) {
    /* Codex #679: a resposta da Shopee costuma chegar ANTES do script injetado. Aqui so marco
       "carregando": quem desenha quando a peca chega e o onload do dsScript (no render), que le o
       cache do periodo ATUAL. Antes havia um setInterval guardando o ultimo dado recebido: ele
       podia desenhar o periodo ANTERIOR por cima do erro do periodo novo e, se o script nunca
       carregasse, girava pra sempre. Sem timer, nenhum dos dois acontece. */
    const el0 = document.getElementById('shpCards');
    if (el0) el0.innerHTML = '<span class="dim">carregando as despesas da Shopee…</span>';
    return;
  }
  window.pecaDespesasShopee(d, {
    el: document.getElementById('shpCards'),
    MOD: MOD, BRL: BRL, dBR: dBR, N: N,
    MOTIVO_SHP: MOTIVO_SHP, NOME_TIPO_SHP: NOME_TIPO_SHP,
  });
}


function desenharDespesasML(d){
  const el = document.getElementById('mlbCards'); if(!el) return;
  const c = d.categorias || {};
  const linhas = [
    ['\ud83d\udce2 Publicidade (Ads)', c.ads||0,        '#f59e0b', 'tarifas de campanha de an\u00fancios no per\u00edodo, j\u00e1 sem o que o ML devolveu'],
    ['\ud83d\udce6 Armazenagem Full',  c.full||0,        '#a78bfa', 'coleta e armazenagem do seu estoque no Full, j\u00e1 sem o que o ML devolveu'],
    ['\u21a9\ufe0f Devolu\u00e7\u00f5es',       c.devolucao||0,   '#f87171', 'tarifa de devolu\u00e7\u00e3o e frete de retorno, j\u00e1 sem o que o ML devolveu'],
    /* 02/09: conferido contra a fatura de agosto da AMB — estas duas linhas existiam na
       cobrança e caíam em 'outros', então não apareciam na tela. São pequenas hoje, mas o
       imposto (ICMS-DIFAL) tende a crescer e é dinheiro que sai do bolso igual. */
    ['\ud83d\udcc4 Minha p\u00e1gina',    c.assinatura||0,  '#60a5fa', 'assinatura da p\u00e1gina do vendedor no ML'],
    ['\ud83c\udfdb\ufe0f Impostos (DIFAL)', c.imposto||0,     '#fb923c', 'ICMS-DIFAL e outros impostos cobrados pelo ML'],
    ['\ud83d\ude80 Programa Decola',  c.decola||0,      '#94a3b8', 'garantia do Programa Decola que o ML n\u00e3o reembolsou'],
    ['\ud83d\udcb5 Tarifas devolvidas', c.credito||0,    '#34d399', 'tarifas de venda que o ML estornou \u2014 quase todas de venda CANCELADA, que j\u00e1 est\u00e1 fora do faturamento. Por isso ficam FORA da soma: cont\u00e1-las seria ganhar duas vezes. O estorno de Ads, Full e devolu\u00e7\u00e3o n\u00e3o est\u00e1 aqui: ele j\u00e1 abate a despesa dele.']
  ];
  // 02/08 — CONSERTO: o crédito (tarifas que o ML estornou) NÃO entra na soma. Ele é quase todo
  // estorno de comissão/frete de venda CANCELADA — e a venda cancelada já está fora do
  // faturamento. Creditar de novo fazia o lucro SUBIR ao descontar despesa, que é absurdo
  // (julho mostrava 184.409 virando 185.057).
  /* 02/09: entram também a assinatura da Minha página e os impostos (ICMS-DIFAL) — estavam
     na fatura, caíam em 'outros' e ficavam fora da soma. O crédito segue fora de propósito. */
  const soma = (c.ads||0)+(c.full||0)+(c.devolucao||0)+(c.assinatura||0)+(c.imposto||0)+(c.decola||0);
  el.innerHTML = '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
    linhas.map(function(l){
      return '<div class="miniTot" style="background:var(--card);border:1px solid var(--line);border-radius:9px;padding:7px 11px" title="'+l[3]+'">'+
             '<div class="mut" style="font-size:9.5px;text-transform:uppercase;letter-spacing:.03em">'+l[0]+'</div>'+
             '<div style="font-weight:800;font-size:13px;color:'+l[2]+'">'+BRL(l[1])+'</div></div>';
    }).join('')+
    '<div class="miniTot" style="background:var(--bg2);border:1px solid var(--line2);border-radius:9px;padding:7px 11px" title="publicidade + armazenagem + devolu\u00e7\u00f5es + assinatura + impostos \u2014 as tarifas devolvidas ficam de fora de prop\u00f3sito">'+
      '<div class="mut" style="font-size:9.5px;text-transform:uppercase;letter-spacing:.03em">\u2211 sai do bolso</div>'+
      '<div style="font-weight:800;font-size:13px" class="'+(soma>0?'bad':'ok')+'">'+BRL(soma)+'</div></div>'+
    '</div>'+
    (d.atualizado ? ('<div class="mut" style="font-size:10px;margin-top:5px">faturamento do ML atualizado em '+dBR(String(d.atualizado).slice(0,10))+
      /* medido na AMBTotal (24 a 30/12/2026): o gasto do painel de anúncios de um dia é a tarifa da fatura do dia seguinte */
      (c.ads ? ' · Publicidade do período escolhido, no dia em que o ML lançou na fatura: costuma ser o dia seguinte ao do anúncio' : '')+'</div>') : '');
}

// 04/08 (d187): a M.C. deste resumo SEMPRE deu diferente do card \ud83d\udc8e l\u00e1 em cima, e isso
// confundia. N\u00c3O \u00e9 diverg\u00eancia: o card \u00e9 o lucro do PER\u00cdODO (desconta Ads, armazenagem Full e
// devolu\u00e7\u00f5es, assinatura e impostos, que s\u00e3o cobran\u00e7as de campanha/per\u00edodo e n\u00e3o pertencem a pedido nenhum \u2014 Ads e
// Full nem trazem n\u00famero de venda no relat\u00f3rio do ML) e este resumo \u00e9 a soma da margem POR
// PEDIDO. A diferen\u00e7a \u00e9 sempre exatamente o \u2211 sai do bolso. Agora a conta fica escrita na tela.
/* 18/11 — OS AVISOS DA MARGEM SAEM DE DENTRO DO CARD (o dono, com o "Ano" da AMB na tela: "olha os dizeres laranjas abaixo
   do botão card lá superior, fica mto feio estranho pra visualização"). Eram dois parágrafos laranja dentro do card do
   Lucro Bruto — "N venda(s) fora deste total…" (Codex #689) e "margem NÃO fechada: N pedido(s)…" (P1-4, Codex #919) —
   em letra de 10px numa coluna estreita: o card ficava com o triplo da altura e esticava a fileira inteira.
   Os avisos continuam os mesmos, com o mesmo texto (e o "por canal", que só existia no balão do mouse, passa a ser lido):
   no card ficava UMA linha ("⚠ margem não fechada · ver por quê"), e o texto abria numa faixa embaixo dos cards. 28/12:
   num card estreito a linha saía cortada ("ver por c"); agora é o balão do card, como os outros. */
function avisosDaMargem(usaHist, hist){
  const itens = [];
  const t = (usaHist && hist && hist.totais) || null;
  if(!t) return itens;
  /* 27/12 — EM PORTUGUÊS DE GENTE. O dono, com "margem NÃO fechada: 895 pedido(s) com comissão/frete NÃO CONFIRMADO (39 linha(s): 39 fora do total — PARCIAL)
     ou ESTIMADO (868 linha(s)) · por canal (linhas estimadas + não confirmadas): … ml 854" na tela: "Isso ta estranho 800 e poucas vendas nao confirmadas". As três
     coisas são diferentes e saem separadas, cada uma dizendo o que é e o que acontece com ela:
       · FORA do lucro — sem a comissão ou o frete (Codex #689: o total é o das outras);
       · com valor ESTIMADO (P1-4, lib/checkout/fonte-financeira: taxa %, frete previsto) — se acerta sozinho. Não diz que está no lucro: a sem custo
         também é estimada e está fora (Codex #2128);
       · DENTRO, sem a origem guardada (Codex #919: "ausente" não é "inflada") — venda gravada antes de a fonte existir. */
  const f = (t.financeiro && t.financeiro.linhas && !t.financeiro.completo) ? t.financeiro : null, pl = (f && f.por_linha) || {};
  const um = function(n, s, p){ return '<b>'+N(n)+'</b> '+(Number(n) === 1 ? s : p); };
  /* as duas contas não são a mesma: a 1ª só vê a venda com custo, a 2ª vê também a sem custo — vale a maior (Codex #2128) */
  const fora = Math.max(Number(t.margens_sem_parcela) || 0, (f && Number(f.ausentes_fora_do_total)) || 0);
  const semOrigem = f ? (f.ausentes_no_total != null ? Number(f.ausentes_no_total) : Math.max(0, (Number(pl.ausente) || 0) - fora)) : 0;
  if(fora > 0) itens.push('\u26a0 '+um(fora, 'venda ficou', 'vendas ficaram')+' fora do lucro: ainda falta a comiss\u00e3o ou o frete. O faturamento j\u00e1 est\u00e1 contado.');
  if(Number(pl.estimado) > 0) itens.push('\u23f3 '+um(pl.estimado, 'item vendido tem', 'itens vendidos t\u00eam')+' a comiss\u00e3o ou o frete estimado. Acerta sozinho quando o marketplace fechar a conta.');
  if(semOrigem > 0) itens.push('\u26a0 '+um(semOrigem, 'item vendido est\u00e1', 'itens vendidos est\u00e3o')+' no lucro sem confirma\u00e7\u00e3o da comiss\u00e3o ou do frete (venda gravada antes de o sistema guardar de onde veio o valor).');
  if(f && itens.length){
    const NC = { ml:'Mercado Livre', mercadolivre:'Mercado Livre', shopee:'Shopee', magalu:'Magalu', tiktok:'TikTok', amazon:'Amazon', madeira:'MadeiraMadeira', olist:'Olist', leroy:'Leroy Merlin', outro:'outros' };
    const onde = Object.keys(f.por_canal || {}).map(function(c){ return [NC[c] || c, (f.por_canal[c].estimado||0)+(f.por_canal[c].ausente||0)]; }).filter(function(x){ return x[1] > 0; }).sort(function(a, b){ return b[1] - a[1]; });
    if(onde.length) itens.push('Onde: '+onde.map(function(x){ return esc(x[0])+' '+N(x[1]); }).join(' \u00b7 '));
  }
  return itens;
}
/* 28/12 — abrir, fechar e acompanhar o balão dos cards (o botão e o texto: `balao`, acima) */
let _blAberto = '';
function balaoClique(bt){ const k = bt.getAttribute('data-bl'); if(_blAberto === k) balaoFechar(); else { _blAberto = k; balaoPintar(); } }
function balaoFechar(){ _blAberto = ''; document.body.classList.remove('temBalao'); const el = document.getElementById('balao'); if(el) el.style.display = 'none'; }
/* desenha o aberto: no clique, e de novo depois que os cards são refeitos (o texto novo, no lugar do botão novo; se o
   aviso deixou de existir — trocou o período —, fecha) */
function balaoPintar(){
  if(!_blAberto) return;
  const bt = document.querySelector('.blB[data-bl="'+_blAberto+'"]');
  if(!bt) return balaoFechar();
  let el = document.getElementById('balao');
  if(!el){ el = document.createElement('div'); el.id = 'balao'; el.setAttribute('role', 'dialog'); document.body.appendChild(el); }
  const txt = bt.nextElementSibling;
  el.className = 'balao' + (/ al$/.test(bt.className) ? ' al' : '');
  el.innerHTML = '<button type="button" class="blX" onclick="balaoFechar()" aria-label="fechar">\u2715</button><div class="blTit">'+txt.getAttribute('data-tit')+'</div>'+txt.innerHTML;
  el.style.display = 'block'; document.body.classList.add('temBalao');
  const b = bt.getBoundingClientRect(), tela = document.documentElement.clientWidth, w = el.offsetWidth, meio = b.left + b.width / 2;
  const x = Math.max(10, Math.min(meio - w / 2, tela - w - 10));
  el.style.left = Math.round(x + window.scrollX) + 'px';
  el.style.top = Math.round(b.bottom + window.scrollY + 8) + 'px';
  el.style.setProperty('--seta', Math.round(Math.max(16, Math.min(meio - x, w - 16))) + 'px');
}
/* clicou fora, Esc, ou a fileira de cards correu de lado: fecha. A janela mudou de tamanho: acompanha o botão */
document.addEventListener('click', function(ev){ if(_blAberto && !(ev.target.closest && ev.target.closest('#balao,.blB'))) balaoFechar(); });
document.addEventListener('keydown', function(ev){ if(ev.key === 'Escape' && _blAberto) balaoFechar(); });
document.addEventListener('scroll', function(ev){ if(_blAberto && ev.target && ev.target.id === 'kpis') balaoFechar(); }, true);
window.addEventListener('resize', function(){ balaoPintar(); });
/* 15/12 (Codex A092/A093 — "fonte indisponível mostra incompleto, não zero; voltar ao período dá o mesmo lucro"):
   AS DESPESAS DO PERÍODO, numa leitura só pro detalhe e pros dois cards de cima (Lucro Bruto e Taxas e Fretes). Antes o
   total lia uma cópia (MLB_PER/SHP_PER) que só a resposta da REDE trocava: voltar a um período já lido (cache) deixava a
   cópia no período anterior e o topo descontava ZERO; e uma fonte fora do ar também virava zero, sem aviso no topo.
   Cada fonte tem um estado: 'ok' (valor confirmado, zero inclusive), 'carregando', 'falha', 'sem_cobertura' (a rotina
   nunca coletou) e 'nao_aplica' (a empresa não usa o canal). Só 'ok' entra na conta; o resto vira o aviso de PARCIAL. */
function _despCk(){ const iv = intervalo(); return iv.de + '|' + iv.ate; }
function _despAinda(ck){ try{ return _despCk() === ck; }catch(e){ return false; } }
/* não vai à rede se o período já está em voo, ou se falhou há menos de 1 minuto (o render chama o carregador: sem isto a
   falha virava um laço). Codex #1345: voltar a um período assim mostra o estado DELE no detalhe (não o do período de
   antes) e garante a nova tentativa quando o minuto vencer — a do período que a tela deixou foi cancelada. */
function _despEspera(voo, falha, ck, el, msgFalha, fonte, carregar){
  if(voo[ck]){ el.innerHTML = 'carregando\u2026'; return true; }
  const falta = falha[ck] ? 60000 - (Date.now() - falha[ck]) : 0;
  if(falta > 0){ el.innerHTML = msgFalha; _despTentarDeNovo(fonte, ck, carregar, falta + 1000); return true; }
  return false;
}
/* uma nova tentativa por fonte: a do período que está na tela (trocar de período troca o alvo) */
const _despTimer = {};
function _despTentarDeNovo(fonte, ck, carregar, ms){
  if(_despTimer[fonte]) clearTimeout(_despTimer[fonte]);
  _despTimer[fonte] = setTimeout(function(){ _despTimer[fonte] = null; if(_despAinda(ck)){ try{ carregar(); }catch(e){} } }, ms);
}
function _despFonte(nome, d, falhou, naoAplica, coberto, valor){
  if(naoAplica) return { estado:'nao_aplica', valor:0 };
  if(d) return coberto(d) ? { estado:'ok', valor:valor(d), dados:d } : { estado:'sem_cobertura', valor:null, dados:d, nome:nome };
  return { estado: falhou ? 'falha' : 'carregando', valor:null, nome:nome };
}
function despesasDoPeriodo(){
  const ck = _despCk();
  const shpNao = (typeof window !== 'undefined' && window.__CAPAC && window.__CAPAC.shopeeResumo === false);
  const ml = _despFonte('despesas do ML', _mlbCache[ck], !!_mlbFalha[ck], false,
    function(d){ return !!d.atualizado; },
    function(d){ const c = d.categorias || {}; return (c.ads||0)+(c.full||0)+(c.devolucao||0)+(c.assinatura||0)+(c.imposto||0)+(c.decola||0); });   // SEM o cr\u00e9dito, igual ao card e ao painel de despesas
  ml.cat = (ml.dados && ml.estado === 'ok') ? (ml.dados.categorias || {}) : {};
  // d192 — só entra o que a Shopee tirou da carteira e que não é saque nem renda de pedido: estorno de devolução
  // (ADJUSTMENT_FOR_RR), ajustes e correções de repasse. 14/08: o servidor decide o que entra (o consumo de ads NÃO
  // entra: é crédito consumido, não desembolso); o fallback é o do servidor antigo, sem contar duas vezes.
  const shp = _despFonte('despesas da Shopee', _shpCache[ck], !!_shpFalha[ck], shpNao,
    function(d){ return !!(d.atualizado && d.atualizado.carteira); },
    function(d){ const cw = d.carteira || {}; return (cw.sai_do_bolso != null) ? (Number(cw.sai_do_bolso) || 0) : (Number(cw.carteira_sai_do_bolso) || 0); });
  /* 01/01/2027: o custo das devoluções do TikTok também sai do lucro — até aqui o card dele só mostrava, e a venda devolvida contava como lucro cheio lá em cima.
     A coleta que nunca terminou bem não é zero confirmado (Codex #2687). Já o aviso de período anterior à varredura fica só no card: ele mede a varredura da última noite (120 dias), e não o
     que está guardado de antes — no Ano, o topo diria PARCIAL pra sempre */
  const tk = _despFonte('devolu\u00e7\u00f5es do TikTok', _tkCache[ck], !!_tkFalha[ck], !!(_tkCache[ck] && _tkCache[ck].sem_canal),
    function(d){ return d.custo_total != null && !d.nunca_coletou; }, function(d){ return Number(d.custo_total) || 0; });
  const TXT = { carregando:'carregando\u2026', falha:'n\u00e3o consegui ler', sem_cobertura:'ainda n\u00e3o coletadas' };
  const pendentes = [ml, shp, tk].filter(function(f){ return TXT[f.estado]; }).map(function(f){ return f.nome + ' ' + TXT[f.estado]; });
  return { ml:ml, shp:shp, tk:tk, pendentes:pendentes, parcial: pendentes.length > 0 };
}
/* o aviso dos dois cards de cima: o total está sem uma fonte — diz qual e por quê. Vai no balão; no card fica à vista só o "total PARCIAL" */
function avisoDespParcial(dp){
  return (dp && dp.parcial) ? ('<div class="tfDe"><span class="warn">\u26a0 total PARCIAL</span> \u2014 ' + dp.pendentes.join(' \u00b7 ') + '</div>') : '';
}
function linhaParcial(dp){ return (dp && dp.parcial) ? '<div class="tfDe"><span class="warn">\u26a0 total PARCIAL</span></div>' : ''; }
function despesasMLper(){ return despesasDoPeriodo().ml.valor || 0; }
function despesasSHPper(){ return despesasDoPeriodo().shp.valor || 0; }
function despesasTKper(){ return despesasDoPeriodo().tk.valor || 0; }
