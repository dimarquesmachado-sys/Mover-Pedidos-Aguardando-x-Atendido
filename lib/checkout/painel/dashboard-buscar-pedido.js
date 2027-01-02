/* 29/12/2026 (Codex A343) — PEÇA DA TELA DE VENDAS (dashboard.html): o Buscar Pedido e Lucro, o quadro do lucro de um pedido e os botões de manutenção.
   Ninguém a carrega sozinha: tela-em-pecas.js (pelo lib/checkout/dashboard-modelo) põe este texto no lugar do marcador dela, dentro da mesma tela. */
let _bqTimer=null, _bqSeq=0;
window._bhHist = {};
function buscarPed(q){
  q = String(q||'').trim().toLowerCase();
  const res=$('buscaRes'), card=$('plCard'); card.innerHTML='';
  if(_bqTimer){ clearTimeout(_bqTimer); _bqTimer=null; }
  /* Codex (P2, PR#128): fetch já em voo + input apagado = a resposta velha ainda passava
     no teste de sequência e repovoava a tela vazia. Avança a sequência ANTES de sair. */
  if(q.length<2){ _bqSeq++; res.innerHTML=''; return; }
  const hits = (DADOS||[]).concat(SINT||[]).filter(h=>{   // 27/07: buscava só nos bipados
    if(String(h.numero||'').toLowerCase()===q) return true;
    if(String(h.nf_numero||'').toLowerCase().includes(q)) return true;
    if(String(h.numero_loja||'').toLowerCase().includes(q)) return true;
    if(String(h.ml_pack||'').toLowerCase().includes(q)) return true;   // ID do carrinho (2000014…)
    if(String(h.ml_order||'').toLowerCase().includes(q)) return true;  // ID do envio (2000017…) — acha por qualquer um dos dois
    return (h.itens||[]).some(it=> String(it.sku||'').toLowerCase().includes(q) || String(it.descricao||'').toLowerCase().includes(q));
  }).slice(0,15);
  _bqRender(q, hits, null);
  /* 18/08: o card só olhava a memória da página (cache de ~6 dias + dia) — pedido antigo dava
     "nada encontrado" mesmo existindo no histórico (caso real: TikTok 585044523947951326 de
     15/07). Agora busca TAMBÉM no Supabase, com debounce, e mescla: qualquer data. */
  const seq = ++_bqSeq;
  _bqTimer = setTimeout(async ()=>{
    /* Codex (P2, PR#128): falha de rede/auth/config virava "nada encontrado (nem no
       histórico)" — afirmação definitiva ERRADA. Erro agora é estado próprio na tela. */
    let hh=[], erroH=null;
    try{
      const r=await fetch(MOD+'/buscar-lucro?q='+encodeURIComponent(q),{credentials:'same-origin'});
      const d=await r.json();
      if(d&&d.ok&&Array.isArray(d.pedidos)) hh=d.pedidos;
      else erroH=(d&&d.erro)?String(d.erro):('HTTP '+r.status);
    }catch(e){ erroH=String((e&&e.message)||e); }
    if(seq!==_bqSeq) return;   /* já digitou outra coisa — descarta resposta velha */
    _bqRender(q, hits, hh, erroH);
  }, 450);
}
/* 12/12 — o Σ do 🔍 Buscar Pedido e Lucro (o dono: "coloca uma linha no final, somando os totais do q tem no card … assim consigo saber a MC total, qtdade vendida, etc."): a soma das linhas do card — a CANCELADA fica fora (como no Σ da Análise); a que ainda não tem margem conta em "x/y"; o custo que falta em algum pedido marca ⚠ (soma parcial); o MC% é sobre os produtos dos pedidos com margem */ function _bqSoma(loc, extra, cel, nz){ const T={n:0,un:0,tot:0,rp:0,cus:0,imp:0,tar:0,frv:0,cre:0,mc:0,mcN:0,rpMc:0,cp:false}; const s=(k,v)=>{ v=nz(v); if(v!=null) T[k]+=v; }; const un=h=>(h.itens||[]).reduce((a,i)=>a+Number(i.qtd||1),0); for(const h of loc){ if(h._cancelado) continue; T.n++; T.un+=un(h); if(h.sintetico&&!((h.itens||[]).length)){ s('tot',h.valor); T.cp=true; continue; } const P=calcPL(h); s('tot',P.tot); s('rp',P.rp); if(P.custoOk) s('cus',P.custo); else T.cp=true; s('imp',P.imposto); s('tar',P.tarifa); s('frv',P.frV); s('cre',P.credito); if(P.mc!=null){ T.mc+=P.mc; T.mcN++; s('rpMc',P.rp); } } for(const h of extra){ if(h.cancelado) continue; T.n++; T.un+=un(h); s('tot',h.vnota); s('rp',h.vprod); if(nz(h.custo)==null||h.sem_custo) T.cp=true; s('cus',h.custo); s('imp',h.imposto); s('tar',h.comissao); s('frv',h.frete); s('cre',h.credito); if(nz(h.mc)!=null){ T.mc+=nz(h.mc); T.mcN++; s('rpMc',h.vprod); } } if(!T.n) return ''; const pc=T.rpMc>0?Math.round(T.mc/T.rpMc*100):null; return '<tr class="bqSoma" style="border-top:2px solid var(--line2)"><td colspan="5" style="font-weight:800">Σ do card <span class="mut" style="font-weight:400;font-size:11px">'+N(T.n)+' pedido(s)'+(extra.some(h=>h.cancelado)?' · devolvido ou cancelado fora':loc.some(h=>h._cancelado)?' · cancelado fora':'')+'</span></td><td class="num" style="font-weight:800">'+N(T.un)+'</td>'+cel(T.tot)+cel(T.rp,'ok')+'<td class="num'+(T.cp?' warn':'')+'"'+(T.cp?' title="há pedido sem custo (ou ainda sem os itens) — soma PARCIAL dos custos conhecidos"':'')+'>'+BRL(T.cus)+(T.cp?' ⚠':'')+'</td>'+cel(T.imp)+cel(T.tar)+cel(T.frv)+cel(T.cre,'ok')+'<td class="num" style="font-weight:800"><span class="'+(T.mc>=0?'ok':'bad')+'">'+BRL(T.mc)+'</span></td><td class="num '+(pc!=null?(pc>=0?'ok':'bad'):'dim')+'" title="'+T.mcN+' de '+T.n+' pedido(s) com margem">'+(pc!=null?pc+'%':'—')+(T.mcN<T.n?' <span class="mut" style="font-size:10px">('+T.mcN+'/'+T.n+')</span>':'')+'</td></tr>'; } function _bqRender(q, hits, hh, erroH){
  const res=$('buscaRes');
  /* 28/12 (Codex #2315): na venda que o portal (Leroy) estornou ao cliente vale a do histórico: a conta da tela (calcPL) não conhece o estorno */
  const estH = new Set((hh||[]).filter(h=>h.estornado&&h.numero_loja).map(h=>String(h.numero)+'|'+String(h.numero_loja)));
  if(estH.size) hits = hits.filter(h=>!estH.has(String(h.numero)+'|'+String(h.numero_loja)));
  /* Codex (P2, PR#128 r2): venda marketplace-only recente não tem `numero` (id sintético
     sml:…) e no histórico vira "ML-123" — o dedup por numero não casava e a MESMA venda
     aparecia 2×, gastando 2 das 15 vagas. O nº da venda no marketplace entra na chave. */
  const vistos = new Set();
  /* Codex (P2, PR#128 r6): em venda de CARRINHO do ML o cache guarda numero_loja=<order_id>
     e pack_id=<pack>, enquanto o histórico guarda numero_pedido='ML-<order_id>' e
     numero_loja=<pack>. Nenhuma das duas chaves casava e a venda saía repetida. Agora todos
     os identificadores do lado local entram no conjunto, inclusive na forma 'ML-…'. */
  for(const h of hits){
    vistos.add(String(h.numero||h.id));
    for(const v of [h.numero_loja, h.ml_pack, h.ml_order]){ if(v){ vistos.add('L:'+String(v)); vistos.add('ML-'+String(v)); } }
  }
  const dedupH = (hh||[]).filter(h=>!vistos.has(String(h.numero)) && !(h.numero_loja && vistos.has('L:'+String(h.numero_loja))));
  /* Codex (P2, PR#128 r3): 15 hits locais FUZZY (substring de SKU/título) enchiam as vagas e o
     corte descartava até o pedido EXATO vindo do histórico — "2200" com 15 descrições casando
     nunca mostrava o pedido 2200 antigo. Exato do histórico agora tem assento garantido:
     sai fuzzy local do fim, nunca um exato. Limite de 15 vale pro conjunto COMBINADO. */
  /* Codex (P2, PR#128 r9): o backend passou a achar o pedido de carrinho do ML pelo ID nativo,
     mas ele volta como numero='ML-<id>' — a comparação crua não reconhecia isso como EXATO e o
     pedido perdia o assento garantido pra 15 achados recentes de título. Compara sem o prefixo. */
  const semPfx = v=>String(v||'').toLowerCase().replace(/^ml-/,'');
  const ehExH = h=>semPfx(h.numero)===semPfx(q) || semPfx(h.numero_loja)===semPfx(q);
  const exH = dedupH.filter(ehExH), fzH = dedupH.filter(h=>!ehExH(h));
  let loc = hits;
  if(exH.length && loc.length + exH.length > 15){
    const ehExL = h=>[h.numero,h.numero_loja,h.ml_pack,h.ml_order].some(v=>String(v||'').toLowerCase()===q);
    const locEx = loc.filter(ehExL), locFz = loc.filter(h=>!ehExL(h));
    loc = locEx.concat(locFz).slice(0, Math.max(locEx.length, 15-exH.length));
  }
  const extra = exH.concat(fzH).slice(0, Math.max(0, 15-loc.length));
  window._bhHist = {}; for(const h of extra) window._bhHist[String(h.numero)] = h;
  if(!loc.length && !extra.length){
    res.innerHTML = '<div class="dim" style="padding:8px">'+(hh===null
      ? 'nada no cache recente — buscando no histórico…'
      : (erroH ? '⚠ nada no cache recente, e o histórico está indisponível agora ('+esc(erroH)+') — tente de novo' : 'nada encontrado (nem no histórico)'))+'</div>';
    return;
  }
  const dtHist = s => { const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? (m[3]+'/'+m[2]) : ''; };
  /* d225 — o card com as MESMAS colunas da Análise (pedido do Diego em 19/08; reconhecimento de
     26/08). O header antigo (Data|Pedido|Canal|Cliente|Total|M.C.) dizia pouco: pra decidir preço
     ele precisa da leitura completa — produto, unidades, custo, imposto, tarifa, frete, estorno,
     M.C. e MC%. A Análise monta a linha inline (não há função de linha reaproveitável), então este
     renderizador IMITA coluna a coluna: hit LOCAL sai do calcPL(h) — os mesmos números, selos e
     tags da Análise —; hit do HISTÓRICO usa os agregados do buscar-lucro, e campo que o banco não
     guarda (hora da venda, fonte/selo da tarifa, NF, id do Bling) fica "—"/sem selo — nunca
     inventado. A coluna Cliente saiu junto com o header antigo: a Análise não a tem (o nome segue
     no checkout e no Bling). PRESERVADO do card antigo: dedup das 15 vagas, assento garantido do
     exato, links Bling↗/MKTP↗/NF e a conta aberta clicável dos dois lados — a M.C. segue sendo o
     link (▸/▾), agora na 14ª coluna, com o MC% na 15ª.
     Codex (P2, rodada 1): (a) o overflow-x do .tw só existe nas media queries de celular, e
     html/body usam overflow-x:clip — em janela de desktop mais estreita que as 15 colunas a
     direita ficava CORTADA sem barra de rolagem; o wrapper liga o overflow sempre (o header
     deixa de grudar dentro da área de rolagem — troca aceita: tabela curta, alcançar Estorno/
     M.C./MC% importa mais). (b) custo PARCIAL do histórico (sem_custo=true soma só os SKUs
     com custo) saía como se fosse o custo completo — agora segue o padrão do historico-linhas:
     warn + ⚠ e título explicando que é soma parcial. */
  const cel=(v,cls)=>'<td class="num'+(cls?' '+cls:'')+'">'+(v!=null?BRL(v):'<span class="dim">—</span>')+'</td>';
  const nz=v=>(v==null||v===''||!isFinite(Number(v)))?null:Number(v);
  res.innerHTML = '<div class="tw" data-cabflut="1" style="overflow-x:auto;max-width:100%"><table>'+   /* (a62: o cabeçalho volta na barra flutuante ao rolar a página) */
    '<tr><th title="quando a venda aconteceu — hora REAL do canal quando ele informa; senão a hora da nota ou da conferência · no histórico só o dia">Data/hora</th><th title="número do pedido no Bling · ✓ verde = já bipado · ✓ laranja = aguardando bipagem · ✕ = cancelado · 📚 = veio do histórico (Supabase)">Pedido</th><th title="número da venda no marketplace — clique pra copiar">Venda (mkt)</th><th title="onde a venda aconteceu">Canal</th><th title="SKU(s) do pedido">Produto</th><th class="num" title="total de unidades do pedido">Un.</th>'+
    '<th class="num" title="total da NOTA FISCAL (com frete embutido, quando o canal lança)">Venda NF</th><th class="num" title="só os produtos: preço × quantidade">R$ Produtos</th><th class="num" title="quanto a mercadoria custou: custo unitário × quantidade, do banco de custos do Bling">Custo (−)</th><th class="num" title="Simples Nacional — alíquota do MÊS da venda aplicada sobre o valor da nota">Imposto (−)</th>'+
    '<th class="num" title="comissão do marketplace — REAL quando o canal informa; senão a % que você configurou · no histórico é o valor gravado na época, sem selo">Tarifa (−)</th><th class="num" title="frete que sai do SEU bolso: real do ML, motoboy do Flex ou estimativa do Bling">Frete vend. (−)</th><th class="num" title="crédito devolvido pelo marketplace (ex.: tarifa estornada) — SOMA na margem">Estorno (+)</th><th class="num" title="margem de contribuição: venda − imposto − comissão − frete − custo · clique no valor pra ver a conta aberta">💎 M.C.</th><th class="num" title="a margem em % sobre o valor dos produtos">MC %</th></tr>'+
    loc.map(h=>{
      let P = calcPL(h);   /* let: a linha cancelada substitui os valores por nulo logo abaixo */
      /* Codex (P2, PR#223): SINT recém-sincronizado SEM itens ainda não tem margem — o caminho
         normal mostrava o ✓ laranja de "margem já calculada" com a M.C. em "—" (informação
         falsa). A Análise trata este exato estado com linha resumida e ⏳ (linha ~3629);
         mesma renderização aqui: total do Bling na Venda NF, cliente na vaga do Produto
         (como lá) e o ⏳ com o aviso de que a margem entra sozinha na próxima rodada. */
      if(h.sintetico && !((h.itens||[]).length)){
        const _dv = diaVenda(h);
        const dtx = _dv ? (String(_dv).slice(8,10)+'/'+String(_dv).slice(5,7)) : '—';
        const tag = h._cancelado ? '<span class="st bad">'+rotuloFora(h)+'</span>' : '<span class="dim" style="font-size:10px" title="o sync ainda não trouxe os itens desta venda do Bling — a margem entra sozinha na próxima rodada (até 5 min)">⏳</span>';
        return '<tr style="'+estiloLinha(h)+'">'+
          '<td class="dim">'+dtx+'</td>'+
          '<td>'+(h._cancelado?'<span style="color:#64748b;font-weight:800" title="CANCELADO no Bling">✕</span> ':'<span style="color:#f59e0b;font-weight:800" title="aguardando bipagem">✓</span> ')+'<b>'+esc(h.numero||h.id)+'</b>'+(h.devolucao?' <span class="st bad" style="font-size:9px" title="DEVOLU\u00c7\u00c3O no ML">\ud83d\udd34 DEVOLV.</span>':'')+'<br><span class="dim" style="font-size:10px">'+esc(h._sit||'')+'</span></td>'+
          '<td class="dim" style="font-size:11px;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(h.numero_loja?esc(h.numero_loja)+(linkMkt(h)?' <a class="lkM" href="'+linkMkt(h)+'" target="_blank" rel="noopener">↗</a>':''):'—')+'</td>'+
          '<td>'+esc(nomeCanal(canalKey(h.marketplace)))+'</td>'+
          '<td><div class="desc" style="max-width:200px">'+esc(h.cliente||'')+'</div></td>'+
          '<td class="num dim">—</td>'+
          '<td class="num'+(h._cancelado?' dim':'')+'" title="total do pedido no Bling (NF ainda não emitida)">'+(h.valor!=null?BRL(h.valor):'—')+'</td>'+
          '<td class="num dim">—</td><td class="num dim">—</td><td class="num dim">—</td><td class="num dim">—</td><td class="num dim">—</td><td class="num dim">—</td>'+
          '<td class="num">'+tag+'</td><td class="num dim">—</td>'+
        '</tr>';
      }
      const unid=(h.itens||[]).reduce((a,i)=>a+Number(i.qtd||1),0);
      const carrinho=((h.itens||[]).length>1)||unid>1;
      /* 13/09 — VENDA CANCELADA NÃO MOSTRA NÚMERO. O dono viu o 4645 já marcado ✕ CANCELADA e
       ainda exibindo custo 36,00 e imposto 7,93: esses valores não entram em total nenhum,
       mas número numa venda que não aconteceu confunde quem bate o olho — e a régua da casa
       é exatamente essa (melhor sem número do que com número errado). Zerado AQUI, num
       lugar só, em vez de mexer nas nove células: cada uma já sabe desenhar traço quando o
       valor é nulo. */
    if (h._cancelado) P = Object.assign({}, P, { tot: null, rp: null, custo: null, custoOk: false, imposto: null, tarifa: null, frV: null, credito: null, mc: null });
    const pmc = (P.mc!=null&&P.rp)?Math.round(P.mc/P.rp*100):null;
      return '<tr style="'+estiloLinha(h)+'"'+(h._cancelado?' title="venda '+rotuloFora(h)+' — fora dos totais"':(h.devolucao?(' title="DEVOLU\u00c7\u00c3O'+(h.dev_aberta?' em andamento (dinheiro ainda n\u00e3o resolvido no Mercado Pago)':' consolidada')+'"'):''))+'>'+
        '<td class="dim" style="white-space:nowrap" title="'+(h.venda_em?('venda: '+dtBR(h.venda_em)+' · '):(h.venda_dia?('venda: '+String(h.venda_dia).slice(8,10)+'/'+String(h.venda_dia).slice(5,7)+' · '):''))+'conferido: '+dtBR(h.conferido_em)+'">'+(h.venda_em?dtBR(h.venda_em):(h.venda_dia?(String(h.venda_dia).slice(8,10)+'/'+String(h.venda_dia).slice(5,7)+(h.nf_emissao?(' '+String(h.nf_emissao).replace(' ','T').slice(11,16)+' <span style="font-size:9px" title="hora da EMISSÃO da NF no Bling — a hora exata da venda só a API do canal dá">🧾</span>'):' <span style="font-size:9px" title="dia da venda (Bling) — hora só com a API do canal">🕘</span>')):(h.nf_emissao?(String(h.nf_emissao).slice(8,10)+'/'+String(h.nf_emissao).slice(5,7)+' '+String(h.nf_emissao).replace(' ','T').slice(11,16)+' <span style="font-size:9px" title="hora da EMISSÃO da NF no Bling — a hora exata da venda só a API do canal dá">🧾</span>'):(dtBR(h.conferido_em)+' <span style="font-size:9px" title="hora da conferência">🕘</span>'))))+'</td>'+
        '<td>'+(h._cancelado?'<span style="color:#64748b;font-weight:800" title="'+rotuloFora(h)+' — fora dos totais">✕</span> <span class="st bad" style="font-size:9px">'+rotuloFora(h)+'</span> ':(h.sintetico?'<span style="color:#f59e0b;font-weight:800" title="aguardando bipagem — margem já calculada">✓</span> ':'<span style="color:#34d399;font-weight:800" title="bipagem confirmada">✓</span> '))+'<b>'+esc(h.numero||h.id)+'</b>'+(blingId(h)?' <a class="lkB" href="https://www.bling.com.br/vendas.php#edit/'+esc(blingId(h))+'" target="_blank" rel="noopener" title="abrir o pedido no Bling" style="font-size:10px">Bling↗</a>':'')+(carrinho?' <span class="badge" title="'+unid+' unidades">🛒 '+unid+'</span>':'')+(h.devolucao?' <span class="st bad" style="font-size:9px" title="DEVOLU\u00c7\u00c3O no ML'+(h.dev_frete_retorno!=null?' \u00b7 frete de retorno '+BRL(h.dev_frete_retorno):'')+(h.dev_destino==='seller_address'?' \u00b7 mercadoria volta pro galp\u00e3o':(h.dev_destino==='warehouse'?' \u00b7 mercadoria foi pro ML':''))+(h.dev_aberta?' \u00b7 EM ABERTO':' \u00b7 fechada')+'">\ud83d\udd34 DEVOLV.</span>':'')+
          (h.nf_numero?'<div class="desc">NF '+esc(h.nf_numero)+(h.nf_id?' <a class="lkN" href="https://www.bling.com.br/notas.fiscais.php#edit/'+esc(h.nf_id)+'" target="_blank" rel="noopener" title="abrir a NF no Bling">↗</a>':'')+'</div>':'')+'</td>'+
        (function(){
          const nlV = String(h.numero_loja||'');
          const par = [h.ml_pack, h.ml_order].map(x=>x!=null?String(x):null).find(x=>x && x!==nlV) || null;
          const um = (v,dim)=>'<span data-nl="'+esc(v)+'" onclick="copiaNL(this)" style="cursor:pointer;display:inline-block;max-width:126px;overflow:hidden;text-overflow:ellipsis;vertical-align:middle'+(dim?';opacity:.55;font-size:10px':'')+'" title="clique = copiar · '+esc(v)+'">'+esc(v)+'</span>';
          return '<td style="font-size:11px;max-width:170px;white-space:nowrap;color:var(--tx)">'+(nlV?(
            um(nlV,false)+(linkMkt(h)?' <a class="lkM" href="'+linkMkt(h)+'" target="_blank" rel="noopener" style="font-size:12px" title="abrir esta venda no '+esc(nomeCanal(canalKey(h.marketplace)))+'">↗</a>':'')+
            (par?'<br>'+um(par,true):'')
          ):'—')+'</td>';
        })()+
        '<td>'+esc(nomeCanal(P.ck))+'</td>'+
        '<td><div class="desc" style="max-width:330px">'+((h.itens||[]).length
          ? (h.itens||[]).map(function(ix){
              var q2 = Number(ix.qtd||1);
              var nm2 = ix.descricao || (SKUINFO[ix.sku] && SKUINFO[ix.sku].nome) || '';
              return '<div style="margin-bottom:2px"><b style="color:#7dd3fc">'+q2+'\u00d7</b> '+esc(ix.sku||'')+
                     (nm2?'<div style="color:var(--mut);font-size:10px;font-weight:400;line-height:1.25">'+esc(nm2)+'</div>':'')+'</div>';
            }).join('')
          : '<span class="dim">—</span>')+'</div></td>'+
        '<td class="num">'+(unid?N(unid):'<span class="dim">—</span>')+'</td>'+
        cel(P.tot)+cel(P.rp,'ok')+
        cel(P.custoOk?P.custo:null)+cel(P.imposto)+
        '<td class="num">'+(P.tarifa!=null?BRL(P.tarifa)+_seloTarifa(P.ck,P.feeReal,P.feeBling,P.feeEstTk)+(P.rp?'<div class="desc">'+Math.round(P.tarifa/P.rp*100)+'%</div>':''):'<span class="dim">—</span>')+'</td>'+
        '<td class="num">'+(P.frV!=null?(
            P.frFonte==='magalu'
              ? (P.magFreteFonte==='prov'
                  ? '<span class="warn">'+BRL(P.frV)+'</span> <span class="st w" style="font-size:9px" title="frete PREVISTO pela regra do Magalu, conforme a entrega: o Vapt não paga, o Full e a Agência pagam pela tabela. O valor real entra quando o Magalu fecha o frete do pedido">PREVISTO</span>'
                  : '<span class="ok">'+BRL(P.frV)+'</span> <span class="st ok" style="font-size:9px" title="frete de coparticipação REAL, da API financeira da Magalu">REAL</span>')
              : BRL(P.frV)+(P.frFonte==='flex'?' <span class="st warn" style="font-size:9px">FLEX</span>':P.frFonte==='garantia'?' <span class="st ok" style="font-size:9px" title="peça em garantia: a tarifa e o frete são da venda original">GARANTIA</span>':'')
          ):'<span class="dim">—</span>')+'</td>'+
        '<td class="num">'+(P.credito!=null?('<span class="'+(P.credito>=0?'ok':'bad')+'">'+(P.credito>=0?'+':'')+BRL(P.credito)+'</span>'):'<span class="dim">—</span>')+'</td>'+
        (P.mc==null
          ? '<td class="num dim" title="ainda falta detalhe ou custo deste pedido">—</td>'
          : '<td class="num" style="font-weight:800"><a id="pl_'+esc(h.id)+'" href="javascript:void(0)" onclick="abrirPL(\''+esc(h.id)+'\')" style="text-decoration:none" class="'+(P.mc>=0?'ok':'bad')+'" title="clique p/ ver a conta aberta"><span class="cvS">\u25b8</span> '+BRL(P.mc)+'</a></td>')+
        '<td class="num '+(pmc!=null?(pmc>=0?'ok':'bad'):'dim')+'">'+(pmc!=null?pmc+'%':'—')+'</td>'+
      '</tr>';
    }).join('')+
    extra.map(h=>{
      /* 31/12: a venda devolvida (ou cancelada) na Shopee que saiu da conta aparece na busca, dita assim e sem número: ela não entra em total nenhum */
      const fora = !!h.cancelado; if(fora) h = Object.assign({}, h, { vnota:null, vprod:null, custo:null, imposto:null, comissao:null, frete:null, credito:null, mc:null, sem_custo:false });
      const lm = linkMkt({marketplace:h.canal, numero_loja:h.numero_loja});
      const unid=(h.itens||[]).reduce((a,i)=>a+Number(i.qtd||1),0);
      const pc = (h.mc!=null && h.vprod>0) ? Math.round(h.mc/h.vprod*100) : null;
      const vCom = nz(h.comissao), vPr = nz(h.vprod);
      return '<tr'+(fora?' style="border-left:3px solid #475569;opacity:.6" title="venda '+rotuloFora(h)+' — fora do faturamento e do lucro"':'')+'>'+
        '<td class="dim" title="dia da venda — o histórico não guarda a hora">'+(dtHist(h.data)||'—')+'</td>'+
        '<td>'+(fora?'<span style="white-space:nowrap"><span style="color:#64748b;font-weight:800">✕</span> <b>'+esc(h.numero)+'</b></span><br><span class="st bad" style="font-size:9px;margin-left:0">'+rotuloFora(h)+'</span>':'<b>'+esc(h.numero)+'</b><div class="desc mut" style="font-size:10px">📚 histórico</div>')+'</td>'+
        '<td style="font-size:11px;max-width:170px;white-space:nowrap;color:var(--tx)">'+(h.numero_loja?('<span data-nl="'+esc(h.numero_loja)+'" onclick="copiaNL(this)" style="cursor:pointer;display:inline-block;max-width:126px;overflow:hidden;text-overflow:ellipsis;vertical-align:middle" title="clique = copiar · '+esc(h.numero_loja)+'">'+esc(h.numero_loja)+'</span>'+(lm?' <a class="lkM" href="'+lm+'" target="_blank" rel="noopener" style="font-size:12px" title="abrir esta venda no marketplace">↗</a>':'')):'—')+'</td>'+
        '<td>'+esc(nomeCanal(canalKey(h.canal||'')))+'</td>'+
        '<td><div class="desc" style="max-width:330px">'+((h.itens||[]).length
          ? (h.itens||[]).map(function(ix){
              var q2 = Number(ix.qtd||1);
              var nm2 = ix.descricao || (SKUINFO[ix.sku] && SKUINFO[ix.sku].nome) || '';
              return '<div style="margin-bottom:2px"><b style="color:#7dd3fc">'+q2+'\u00d7</b> '+esc(ix.sku||'')+
                     (nm2?'<div style="color:var(--mut);font-size:10px;font-weight:400;line-height:1.25">'+esc(nm2)+'</div>':'')+'</div>';
            }).join('')
          : '<span class="dim">—</span>')+'</div></td>'+
        '<td class="num">'+(unid?N(unid):'<span class="dim">—</span>')+'</td>'+
        cel(nz(h.vnota))+cel(vPr,'ok')+
        '<td class="num'+(h.sem_custo?' warn':'')+'"'+(h.sem_custo?' title="há item SEM custo cadastrado — soma PARCIAL dos custos conhecidos, não o custo total do pedido"':'')+'>'+(nz(h.custo)?BRL(nz(h.custo)):'<span class="dim">—</span>')+(h.sem_custo?' ⚠':'')+'</td>'+cel(nz(h.imposto))+
        '<td class="num">'+(vCom!=null?BRL(vCom)+(h.estornado?'<div class="desc bad">com estorno</div>':vPr>0?'<div class="desc">'+Math.round(vCom/vPr*100)+'%</div>':''):'<span class="dim">—</span>')+'</td>'+
        cel(nz(h.frete))+
        '<td class="num">'+(h.credito?('<span class="'+(Number(h.credito)>=0?'ok':'bad')+'">'+(Number(h.credito)>=0?'+':'')+BRL(Number(h.credito))+'</span>'):'<span class="dim">—</span>')+'</td>'+
        (h.mc==null
          ? '<td class="num dim" title="'+(fora?'venda '+rotuloFora(h)+': o que ela custou está nas '+(/tiktok/i.test(String(h.canal||''))?'devoluções do TikTok':'despesas da Shopee'):'alguma linha deste pedido está sem margem no histórico')+'">—</td>'
          : '<td class="num" style="font-weight:800"><a id="plh_'+esc(h.numero)+'" href="javascript:void(0)" onclick="abrirPLHist(\''+esc(h.numero)+'\')" style="text-decoration:none" class="'+(h.mc>=0?'ok':'bad')+'" title="'+(h.sem_custo?'há item SEM custo no cadastro — margem parcial · ':'')+'clique p/ ver a conta do histórico"><span class="cvS">\u25b8</span> '+BRL(h.mc)+'</a></td>')+
        '<td class="num '+(pc!=null?(pc>=0?'ok':'bad'):'dim')+'">'+(pc!=null?pc+'%':'—')+'</td>'+
      '</tr>';
    }).join('')+_bqSoma(loc, extra, cel, nz)+'</table></div>'+
    (hh===null?'<div class="mut" style="font-size:11px;padding:6px 2px">buscando também no histórico…</div>'
      : (erroH?'<div class="mut" style="font-size:11px;padding:6px 2px">⚠ histórico indisponível agora ('+esc(erroH)+') — mostrando só o período recente</div>':''));
  /* 19/08 (Diego): "faz de uma forma que já venha expandido. busquei, e já retorna expandido".
     Resultado único abre a conta sozinho — que é o caso de quem cola um número de pedido. Com
     vários resultados NÃO abre nada: seria escolher um por ele. */
  const _totalHits = loc.length + extra.length;
  if(_totalHits === 1){
    if(loc.length === 1) abrirPL(String(loc[0].id));
    else abrirPLHist(String(extra[0].numero));
  }

}
function abrirPLHist(num){
  const h = (window._bhHist||{})[String(num)]; if(!h) return;
  const card=$('plCard');
  setaAberta('plh_'+String(num));
  const linha=(l,v)=>'<tr><td>'+l+'</td><td class="num">'+(v!=null?BRL(v):'<span class="dim">—</span>')+'</td></tr>';
  card.innerHTML =
    '<div class="sec" style="margin-top:12px;background:linear-gradient(160deg,#14201a,#131a30);border-color:#14b8a655">'+
    '<h2>💎 Pedido '+esc(h.numero)+' · '+esc(h.canal||'')+' · '+esc(h.data||'')+
    (h.numero_loja?' <span class="badge">venda '+esc(h.numero_loja)+'</span>':'')+
    ' <span class="badge">📚 histórico</span></h2>'+
    (h.cancelado?'<div class="bad" style="margin-bottom:6px">✕ '+(rotuloFora(h)==='DEVOLVIDA'?'O comprador devolveu e recebeu o dinheiro de volta':rotuloFora(h)==='INDENIZADA'?'A venda não valeu (perdida, cancelada ou devolvida), e o marketplace pagou a loja por ela':'Venda cancelada')+': ela está fora do faturamento e do lucro. Abaixo, como a venda era.</div>':'')+
    '<table>'+
    linha('🏷️ Produtos', h.vprod)+
    linha('🧾 Venda (NF)', h.vnota)+
    linha('📦 Custo (−)', h.custo)+
    linha('🏛️ Imposto '+textoPresumido(impostoDe(String(h.data||''), h.uf, h.numero, h.imposto_com_ipi))+'(−)', h.imposto)+
    /* 28/12: a venda que o portal (Leroy) estornou: o histórico guarda junto o que ele devolveu ao cliente; aqui sai separado */
    (h.estornado? linha('🏪 Tarifa (−)', Math.round((h.comissao-h.estornado.estorno)*100)/100)+linha('↩️ '+esc(h.estornado.portal)+' devolveu ao cliente (−)', h.estornado.estorno) : linha('🏪 Tarifa (−)', h.comissao))+
    linha('🚚 Frete vendedor (−)', h.frete)+
    (h.credito? linha('↩️ Estorno/crédito (+)', h.credito) : '')+
    linha('💎 M.C.', h.mc)+
    '</table>'+
    '<div class="mut" style="font-size:11px;margin-top:6px">'+(h.sem_custo?'⚠ há item sem custo cadastrado — margem parcial · ':'')+'números do histórico (Supabase) · itens: '+
    esc((h.itens||[]).map(i=>i.sku+' ×'+i.qtd).join(' · '))+'</div>'+
    '</div>';
}
async function abrirPL(id){
  const h = (DADOS||[]).concat(SINT||[]).find(x=>String(x.id)===String(id)); if(!h) return;   // 28/07: antes só achava os bipados
  const skus=(h.itens||[]).map(i=>i.sku).filter(Boolean);
  const faltam=skus.filter(sk=>!SKUINFO[sk]);
  if(faltam.length){ try{ const r=await fetch(MOD+'/sku-info',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({skus:faltam})}); const d=await r.json(); if(d&&d.skus) Object.assign(SKUINFO,d.skus); }catch(e){} }
  renderPL(h);
}
/* 19/08: marca qual linha está expandida — a seta da linha aberta vira ▾ e as outras voltam a ▸.
   Sem isso a setinha diria "dá pra abrir" mas nunca "está aberto". */
function setaAberta(idDoLink){
  document.querySelectorAll('.cvS').forEach(e=>{ e.textContent='\u25b8'; });   // a classe só existe nesses links, não precisa de escopo por card
  const a = idDoLink ? document.getElementById(idDoLink) : null;
  const s = a ? a.querySelector('.cvS') : null;
  if(s) s.textContent='\u25be';
}
/* 19/08 (Diego): a conta aberta mostrava o mês como "2026-08" — formato de máquina.
   Vira "Agosto 2026". Aceita 'AAAA-MM' e devolve o próprio texto se vier em outro formato. */
function mesPorExtenso(m){
  const t = String(m||'').trim();
  const p = t.match(/^(\d{4})-(\d{2})$/);
  if(!p) return t;
  const N=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const i = Number(p[2]) - 1;
  return (i>=0 && i<12) ? (N[i]+' '+p[1]) : t;
}
function renderPL(h){
  const card=$('plCard');
  setaAberta('pl_'+String(h.id));
  const {mes,ck,rp,tot,frete,aliq,imp,imposto,feeReal,feeBling,feeEstTk,tx,tarifa,custo,cusUn,unTot,frV,frFonte,credito,completo,mc,magFreteFonte,rendaCanal} = calcPL(h);
  const linha=(l,v,extra)=>'<tr><td>'+l+'</td><td class="num">'+(v!=null?BRL(v):'<span class="dim">—</span>')+(extra||'')+'</td></tr>';
  card.innerHTML =
    '<div class="sec" style="margin-top:12px;background:linear-gradient(160deg,#14201a,#131a30);border-color:#14b8a655">'+
    '<h2>💎 Pedido '+esc(h.numero||h.id)+' · '+esc(ck)+' · '+diaVenda(h)+
    (h.numero_loja?' <span class="badge">venda '+esc(h.numero_loja)+(linkMkt(h)?' <a class="lkM" href="'+linkMkt(h)+'" target="_blank" rel="noopener" title="abrir esta venda no '+esc(nomeCanal(canalKey(h.marketplace)))+'">↗</a>':'')+'</span>':'')+(h.nf_numero?' <span class="badge">NF '+esc(h.nf_numero)+'</span>':'')+'</h2>'+
    '<table>'+
    /* 19/08 — A CONTA ABERTA NÃO FECHAVA COM A M.C.: quando o marketplace informa o REPASSE
       (escrow), a margem ancora nele, mas esta tabela seguia listando produtos da NF, frete
       embutido e tarifa — que somavam OUTRO número. No pedido 119885 as linhas davam −4,31 e o
       total dizia 20,47. Com repasse, a conta mostrada é a que realmente vale; produtos, frete
       e tarifa viram REFERÊNCIA, marcados como fora da conta. */
    (rendaCanal!=null
      ? linha('💰 Repasse do '+esc(nomeCanal(ck))+' <span class="ok">(já líquido de tarifa e frete)</span>', rendaCanal)
      : linha('🏷️ Produtos (nota fiscal)', rp)+linha('🚚 Frete embutido (receita)', frete))+
    linha('🏛 Imposto '+(imp.pres?textoPresumido(imp):'('+(aliq!=null?aliq+'% de '+mesPorExtenso(mes):'<span class="warn">configure ⚙️ '+mesPorExtenso(mes)+'</span>')+')'), imposto!=null?-imposto:null)+
    /* o rótulo dizia "REAL (ML)" até em pedido de Shopee/TikTok — agora nomeia o canal certo */
    linha((rendaCanal!=null?'<span class="dim">🏪 Tarifa (já embutida no repasse)</span>':'🏪 Tarifa ')+ (rendaCanal!=null?'':(feeReal!=null?'<span class="ok">REAL ('+esc(nomeCanal(ck))+')</span>':(feeEstTk!=null?'<span class="warn">ESTIMADA pela tabela do TikTok (comiss\u00e3o + taxa fixa por item + Frete Gr\u00e1tis) \u2014 sem afiliado</span>':(feeBling!=null?(_tarifaProvisoria(ck,feeReal,feeBling)?('<span class="warn">PROVIS\u00d3RIA — taxa do Bling ('+_BLING_SUBESTIMA[ck].bling_pct+'); a real do '+esc(nomeCanal(ck))+' \u00e9 '+_BLING_SUBESTIMA[ck].real_pct+'</span>'):'<span class="ok">Bling</span>'):(tx!=null?tx+'% est.':'<span class="warn">configure ⚙️</span>'))))), tarifa!=null?(rendaCanal!=null?tarifa:-tarifa):null,
      (ck==='ml'&&h.numero_loja&&feeReal==null?' <button class="btn" style="padding:3px 10px;font-size:10.5px" onclick="pegarFeeML(\''+h.id+'\',\''+esc(h.numero_loja)+'\')">buscar real</button>':''))+
    linha('📦 Custo ('+cusUn+'/'+unTot+' un. c/ custo)', (cusUn?-custo:null))+
    (rendaCanal!=null&&frV!=null&&ck!=='ml' ? linha('<span class="dim">🚛 Frete vendedor (já embutido no repasse)</span>', frV) :
     frV!=null ? linha('🚛 Frete vendedor <span class="'+(frFonte==='magalu'&&magFreteFonte==='prov'?'warn':'ok')+'">('+(frFonte==='ml'?'real ML':(frFonte==='magalu'?('Magalu '+(magFreteFonte==='prov'?'previsto':'real')):(frFonte==='bling'?'Bling':(frFonte==='garantia'?'peça em garantia: a tarifa e o frete são da venda original':'FLEX ⚙️'))))+')</span>', -frV) : (ck==='ml' ? linha('🚛 Frete vendedor <span class="ok">(real ML)</span>', null) : ''))+
    (credito!=null ? linha('💵 Estorno do ML <span class="ok">(compensação de envio)</span>', credito) : '')+
    '<tr><td style="border-top:2px solid var(--line2);font-weight:800">💎 Margem de contribuição</td>'+
    '<td class="num" style="border-top:2px solid var(--line2);font-weight:800">'+
      (mc!=null?('<span class="'+(mc>=0?'ok':'bad')+'">'+BRL(mc)+'</span><span class="dim" style="font-size:11px"> · '+(rp?Math.round(mc/rp*100):0)+'%</span>'):'<span class="warn">incompleto — resolva os "—" acima</span>')+'</td></tr>'+
    (rendaCanal!=null ? '<tr><td colspan="2" class="dim" style="font-size:11px;padding-top:8px">📄 referência (não entra na conta acima): produtos na NF '+BRL(rp)+(frete!=null?(' · frete embutido '+BRL(frete)):'')+(tarifa!=null?(' · tarifa cobrada '+BRL(tarifa)):'')+'</td></tr>' : '')+
    '</table><div class="nota">ML: tarifa e frete do vendedor REAIS (pescados da API) quando disponíveis; demais canais: tarifa % configurada e frete recebido ≈ pago · imposto sobre o total do pedido</div></div>';
}
async function pegarFeeML(id, numeroLoja){
  try{
    const r=await fetch(MOD+'/ml-fee',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({numeroLoja})});
    const d=await r.json();
    if(d&&d.ok&&d.fee!=null){ _plMLFee[id]=Number(d.fee); const h=DADOS.find(x=>String(x.id)===String(id)); if(h) renderPL(h); }
    else alert('Tarifa ML: '+((d&&d.erro)||'não disponível'));
  }catch(e){ alert('Tarifa ML: '+e.message); }
}

// ── 🔧 manutenção (sessão admin — sem chave na URL) ─────────────────────────
async function rodarPescaML(){
  const msg=$('manutMsg'); msg.textContent='🎣 iniciando pesca ML…';
  try{
    const r=await fetch(MOD+'/ml-sync-fees?dias=14',{method:'POST',credentials:'same-origin'});
    if(r.status===404){ msg.textContent='✗ atualize o index.js no GitHub (rota antiga)'; return; }
    const d=await r.json();
    if(d&&(d.iniciado||d.rodando)) pollPesca();
    else msg.textContent=(d&&d.mensagem)||'nada a pescar';
  }catch(e){ msg.textContent='✗ '+e.message; }
}
async function pollPesca(){
  const msg=$('manutMsg');
  try{
    const r=await fetch(MOD+'/ml-sync-fees?status=1',{credentials:'same-origin'});
    const d=await r.json();
    if(d&&d.rodando){ msg.textContent='🎣 pescando… '+d.progresso+' (✓'+d.ok_ate_agora+' ✗'+d.falhas+')'; setTimeout(pollPesca,4000); }
    else{ msg.textContent='✓ pesca concluída ('+(d&&d.progresso||'')+') — recarregue a página p/ ver as tarifas'; }
  }catch(e){ msg.textContent='✗ '+e.message; }
}
async function rodarBackfillNF(){
  const msg=$('manutMsg'); msg.textContent='🧾 lendo notas do disco…';
  try{
    const r=await fetch(MOD+'/backfill-nf?dias=45',{method:'POST',credentials:'same-origin'});
    if(r.status===404){ msg.textContent='✗ atualize o index.js no GitHub (rota antiga)'; return; }
    const d=await r.json();
    msg.textContent=(d&&d.mensagem)?('✓ '+d.mensagem+' — recarregue a página'):'✓ feito';
  }catch(e){ msg.textContent='✗ '+e.message; }
}

