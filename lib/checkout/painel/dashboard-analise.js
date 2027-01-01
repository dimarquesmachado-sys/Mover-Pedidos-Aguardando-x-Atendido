/* 29/12/2026 (Codex A343) — PEÇA DA TELA DE VENDAS (dashboard.html): a Análise de vendas: busca, filtros, tabela e a planilha dela.
   Ninguém a carrega sozinha: tela-em-pecas.js (pelo lib/checkout/dashboard-modelo) põe este texto no lugar do marcador dela, dentro da mesma tela. */
// busca por SKU/nome, sem acento e sem caixa
const _norm = t => String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function casaBusca(termo, ...campos){
  const t = _norm(termo).trim();
  if(!t) return true;
  const alvo = campos.map(_norm).join(' ');
  return t.split(/\s+/).every(p => alvo.indexOf(p) >= 0);
}
// 28/07: nos períodos LONGOS (Mês/Ano) a lista da tela é paginada pelo servidor — o CSV baixava
// só a página aberta. Agora ele varre todas as páginas e entrega o período inteiro.
async function baixarCSV(){
  const iv = anIntervalo();
  if(HIST && HIST.de===iv.de && HIST.ate===iv.ate){ await baixarHistoricoCompleto(iv); return; }
  if(!_anLP || !_anLP.length){ alert('sem vendas no filtro atual'); return; }
  // 28/07: valores CRUS (número vai como número no XLS; texto como texto)
  const num = v => (v==null || !isFinite(v)) ? '' : Number(Number(v).toFixed(2));
  const txt = t => (t==null ? '' : String(t));
  const cab = ['Dia da venda','Hora','Fonte da hora','Pedido','NF','Venda no marketplace','Pack ML','Order ML','Canal','Situacao','SKUs','Unidades','Venda NF','R$ Produtos','Custo','Imposto','Tarifa','Fonte da tarifa','Frete vendedor','Fonte do frete','Estorno ML (credito)','Margem de contribuicao','MC %'];
  const linhas = _anLP.map(x=>{
    const h=x.h, P=x.P;
    const unid=(h.itens||[]).reduce((a,i)=>a+Number(i.qtd||1),0);
    const skus=(h.itens||[]).map(i=>i.sku).join(' | ');
    const d2=diaVenda(h);
    return [
      txt(d2?(d2.slice(8,10)+'/'+d2.slice(5,7)+'/'+d2.slice(0,4)):''),
      txt(h.venda_em?dtBR(h.venda_em).slice(6):''),
      txt(h.venda_em?'venda (API do canal)':'sem hora do canal'),
      txt(h.numero||h.id), txt(h.nf_numero||''), txt(h.numero_loja||''), txt(h.ml_pack||''), txt(h.ml_order||''),
      txt(nomeCanal(P.ck)), txt(h._sit||(h.sintetico?'nao bipada':'bipada')), txt(skus), unid,
      num(P.tot), num(P.rp), num(P.custoOk?P.custo:null), num(P.imposto), num(P.tarifa),
      txt(fonteDaTarifa(P)),
      num(P.frV), txt(P.frFonte==='ml'?'real ML':(P.frFonte==='magalu'?('Magalu '+(P.magFreteFonte==='prov'?'previsto':'real')):(P.frFonte==='bling'?'Bling':(P.frFonte==='flex'?'FLEX (config)':'')))),
      num(P.credito),
      num(P.mc), (P.mc!=null&&P.rp)?Math.round(P.mc/P.rp*100):''
    ];
  });
  baixarPlanilha('analise-vendas', cab, linhas);   // 28/07: mesma planilha XLS dos outros cards
}
const anBuscaOk = q => h => {
  // casa com: nº do pedido, nº da NF, nº da venda no marketplace, id do Bling ou SKU (pedaço serve)
  const alvos = [h.numero, h.nf_numero, h.numero_loja, h.ml_pack, h.ml_order, h.id];
  for (const a of alvos) { if (a != null && String(a).toLowerCase().includes(q)) return true; }
  /* 17/11 (pedido do dono: "ao invés de eu digitar o sku FR-HSD-1 que é de uma plantadeira, eu procuraria só pesquisando:
     plantadeira ou parte da palavra"): o TÍTULO do produto também casa — o mesmo que a lista mostra (a descrição do item
     ou o nome do cadastro). Sem acento e sem maiúscula ("mecanico" acha "Mecânico"); com várias palavras, todas têm que
     estar no título, em qualquer ordem. No período longo a lista vem do servidor, que já procura no SKU e na descrição. */
  return (h.itens || []).some(it => String(it.sku || '').toLowerCase().includes(q) ||
    casaBusca(q, it.descricao || '', (SKUINFO[it.sku] && SKUINFO[it.sku].nome) || '', NOMES_BUSCA[it.sku] || '', it.titulo || '', it.nome || ''));
};
/* Codex #936 (P2): o item SEM descrição só casava pelo nome se o nome já tivesse vindo (o /sku-info, que só é pedido pra
   página que está na tela) — o filtro corre ANTES da paginação, então a venda de uma página não aberta sumia da busca
   e o nome dela nunca era pedido. Com um termo de letras, a busca pede de uma vez o nome dos SKUs sem descrição do
   período INTEIRO ao /sku-nomes, que responde só do que o servidor já tem guardado (sem consultar o Bling). Cada SKU
   é perguntado uma vez por abertura da tela (o que o servidor não sabe não volta a ser pedido); falhou, tenta na
   próxima repintura. Os nomes ficam num mapa só da busca (o SKUINFO é o do custo e do saldo, que vêm do /sku-info). */
let NOMES_BUSCA = {};
const _nomesBuscaPedidos = new Set();
let _nomesBuscaVoando = false;
async function nomesParaBusca(lista){
  if(_nomesBuscaVoando) return;
  const falta = [];
  for(const h of (lista||[])) for(const i of ((h && h.itens) || [])){
    const s0 = i && i.sku; if(!s0) continue;
    if(i.descricao || (SKUINFO[s0] && SKUINFO[s0].nome) || NOMES_BUSCA[s0] != null || _nomesBuscaPedidos.has(s0)) continue;
    if(falta.indexOf(s0) < 0) falta.push(s0);
  }
  if(!falta.length) return;
  const lote = falta.slice(0, 500);
  _nomesBuscaVoando = true;
  let veio = false;
  try{
    const r = await fetch(MOD+'/sku-nomes', {method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body: JSON.stringify({skus: lote})});
    const d = await r.json().catch(()=>null);
    if(d && d.ok && d.nomes && typeof d.nomes === 'object'){
      for(const s1 of lote) _nomesBuscaPedidos.add(s1);
      for(const s2 of Object.keys(d.nomes)) NOMES_BUSCA[s2] = String(d.nomes[s2] || '');
      veio = true;
    }
  }catch(e){}
  finally{ _nomesBuscaVoando = false; }
  if(veio){ try{ renderAnalise(); }catch(e){} }
}
function setAnPer(p){ anPer=p; anPage=0; window._anForce=true; comAncora(()=>renderAnalise()); }
function anIntervalo(){
  const hoje = hojeSP();
  let de, ate = hoje;
  if(anPer==='dia') de = hoje;
  else if(anPer==='ontem'){ const o = spDate(Date.now()-86400000); de=o; ate=o; }
  else if(anPer==='7') de = spDate(Date.now()-6*86400000);
  else if(anPer==='mes') de = hoje.slice(0,8)+'01';
  else if(anPer==='ano') de = hoje.slice(0,4)+'-01-01';   // ano corrente inteiro
  else if(anPer==='anoant'){ const ant = intervaloDe('anoant'); de = ant.de; ate = ant.ate; }   // o ano passado inteiro, a mesma conta do topo
  else if(anPer==='mesant'){ const [Y,M]=hoje.split('-').map(Number); const pm=new Date(Y,M-2,1);
    const y2=pm.getFullYear(), m2=String(pm.getMonth()+1).padStart(2,'0');
    de=y2+'-'+m2+'-01'; ate=y2+'-'+m2+'-'+String(new Date(Y,M-1,0).getDate()).padStart(2,'0'); }
  /* idem na Análise de Vendas: sem as duas datas, mantém o período anterior */
  else if(!anPDe || !anPAte){ const ant = intervaloDe(_perAnterior || 'mes'); de = ant.de; ate = ant.ate; }
  else { de = anPDe; ate = anPAte; }
  return {de, ate};
}
function renderAnalise(){
  const sel=$('anCanalSel'); if(!sel) return;
  // 03/08 (d185) — BUG: com TEXTO SELECIONADO na pagina (o Diego seleciona pra copiar e colar
  // no chat), esta trava adiava o render PARA SEMPRE: a Analise congelava na pintura de "Hoje"
  // enquanto os cards seguiam o filtro (7d/30d mostravam os mesmos 77 pedidos do dia). A trava
  // continua valendo pros refreshes AUTOMATICOS (nao apagar selecao no meio de uma copia), mas
  // TROCA DE FILTRO/CANAL e intencao explicita — renderiza mesmo com selecao (_anForce).
  if(window._anPintou && selAtiva() && !window._anForce){ clearTimeout(window._selT2); window._selT2=setTimeout(renderAnalise,2500); return; }
  window._anForce=false;
  window._anPintou = true;
  const pr=$('anPerChips'), pd=$('anPerDatas');
  if(pr){ const defs=[['dia','Hoje'],['ontem','Ontem'],['7','Semana'],['mes','Mês'],['mesant','Mês passado'],['ano','Ano'],['custom','Período…']];
    pr.innerHTML = ''; }   // 28/07: filtro de período REMOVIDO daqui — quem manda é o do topo, que já vale pra tela toda
  if(pd){ pd.innerHTML = anPer==='custom' ? ' <input type="date" value="'+anPDe+'" onclick="this.showPicker&&this.showPicker()" onchange="anPDe=this.value;anPage=0;renderAnalise()"> <input type="date" value="'+anPAte+'" onclick="this.showPicker&&this.showPicker()" onchange="anPAte=this.value;anPage=0;renderAnalise()">' : ''; }
  const iv=anIntervalo();
  /* 18/08 — a LISTA do período longo vem do banco (renderHistLinhas). Esta flag existe porque
     o `hOK` do resumo mora dentro de uma função anônima e não alcançava a pintura da tabela. */
  const _usaHist = !!(HIST && HIST.de===iv.de && HIST.ate===iv.ate && HIST.totais);
  let L = DADOS.filter(h=>{
    if(!h.conferido_em) return false;
    if(ehFantasmaReg(h)) return false;   // casca sem número/itens/valor não é venda
    const d=diaVenda(h); return d>=iv.de && d<=iv.ate;
  });
  // 🐛 27/07: o dropdown contava SÓ os bipados (mostrava 72 com 110 na lista). Agora conta o mesmo
  // universo que a lista exibe: bipados + vendas do Bling ainda não bipadas.
  const _naoBip = (SINT||[]).filter(h=>{ const d2=diaVenda(h); return d2>=iv.de && d2<=iv.ate; });
  const _univ = L.concat(_naoBip);
  // 01/08 — no período LONGO o dropdown contava o cache local (~6 dias de vendas + bipados),
  // enquanto os cards contavam o histórico: dava 762 no dropdown e 876 no card, pro mesmo canal.
  // Agora, quando os números vêm do histórico, o dropdown vem de lá também.
  const _usaH = !!(HIST && HIST.de===iv.de && HIST.ate===iv.ate && HIST.totais);
  let cnt={}, _totUniv=_univ.length;
  if(_usaH && HIST.canais){ for(const k of Object.keys(HIST.canais)) cnt[k]=HIST.canais[k].pedidos||0;
                            _totUniv = HIST.totais.pedidos||0; }
  else _univ.forEach(h=>{ const k=canalKey(h.marketplace); cnt[k]=(cnt[k]||0)+1; });
  const opts='<option value="">Todos Canais ('+N(_totUniv)+')</option>'+Object.keys(cnt).sort().map(k=>'<option value="'+k+'"'+(anCanal===k?' selected':'')+'>'+nomeCanal(k)+' ('+cnt[k]+')</option>').join('');
  if(sel.innerHTML!==opts) sel.innerHTML=opts;
  if(anCanal) L=L.filter(h=>canalKey(h.marketplace)===anCanal);
  const q = String(anSku||'').trim().toLowerCase();
  if(q.length >= 2 && /[a-z\u00e0-\u00ff]/i.test(q)) nomesParaBusca(_univ);   /* Codex #936: o nome dos itens sem descrição do período inteiro, antes de filtrar */
  if(q) L=L.filter(anBuscaOk(q));
  let LP = L.map(h=>({h:h, P:calcPL(h)}));
  // vendas do Bling ainda NÃO bipadas: entram com margem calculada (itens/tarifa/frete do sincronizador)
  const LS = (SINT||[]).filter(h=>{ const d2=diaVenda(h); return d2>=iv.de&&d2<=iv.ate; })
    .filter(h=>!anCanal||canalKey(h.marketplace)===anCanal)
    .filter(h=>!q||anBuscaOk(q)(h));
  LP = LP.concat(LS.map(h=>({h:h,P:calcPL(h)})));
  // d46: "aguardando bipagem" (venda no Bling sem itens/margem ainda) OCULTA por padrão — a análise é de MARGEM
  const _ehAg = x => x.h.sintetico && !((x.h.itens||[]).length);
  const nAg = LP.filter(_ehAg).length;
  if(!anAg) LP = LP.filter(x=>!_ehAg(x));
  const nLucro = LP.filter(x=>x.P.mc!=null&&x.P.mc>0&&!x.h._cancelado).length, nPrej = LP.filter(x=>x.P.mc!=null&&x.P.mc<0&&!x.h._cancelado).length;
  const nInc = LP.filter(x=>x.P.mc==null).length;
  const lpEl=$('anLPChips');
  /* Codex (P2, PR#131): no período longo a lista vem do banco e estes chips só mexiam na lista
     LOCAL — clicar mudava o contador e não mudava uma linha da tabela. Enquanto o filtro não for
     pro servidor, a tela diz a verdade em vez de oferecer um botão que não faz nada. */
  if(_usaHist){ if(lpEl) lpEl.innerHTML = '<span class="mut" style="font-size:11.5px">Lucro/Prejuízo não filtram o período longo — a lista vem do banco</span>'; }
  else if(lpEl) lpEl.innerHTML =
    '<button class="chip'+(anLP===''?' on':'')+'" onclick="anLP=\'\';anPage=0;renderAnalise()">Todos</button>'+
    '<button class="chip" style="'+(anLP==='lucro'?'background:#065f46;border-color:#065f46;color:#fff':'color:#34d399;border-color:#34d399')+'" onclick="anLP=\'lucro\';anPage=0;renderAnalise()">Lucro ('+nLucro+')</button>'+
    '<button class="chip" style="'+(anLP==='prej'?'background:#7f1d1d;border-color:#7f1d1d;color:#fff':'color:#f87171;border-color:#f87171')+'" onclick="anLP=\'prej\';anPage=0;renderAnalise()">Preju\u00edzo ('+nPrej+')</button>'+
    ''+   // chip "Incompletas" removido (Diego, 27/07): gerava dúvida sobre dados faltando

    (nAg?'<button class="chip" style="'+(anAg?'background:#334155;border-color:#64748b;color:#fff':'color:#94a3b8;border-color:#475569')+'" onclick="anAg=!anAg;anPage=0;renderAnalise()" title="vendas ainda NÃO bipadas pelo estoque (✓ laranja na lista) — clique pra ocultar/mostrar">✓ aguardando bipagem ('+nAg+')</button>':'');
  if(anLP==='lucro') LP=LP.filter(x=>x.P.mc!=null&&x.P.mc>0);
  else if(anLP==='prej') LP=LP.filter(x=>x.P.mc!=null&&x.P.mc<0);
  else if(anLP==='inc') LP=LP.filter(x=>x.P.mc==null);
  LP.sort((a,b)=> tMs(b.h)-tMs(a.h));
  // 29/07: 200 por página em TODOS os períodos. Antes o Hoje/Ontem mostravam o dia inteiro de uma vez
  // — num dia de 300+ vendas a página ficava pesada no celular. 200 é o teto pedido pelo Diego.
  const PAG = 200;
  const maxP=Math.max(0,Math.ceil(LP.length/PAG)-1);
  if(anPage>maxP) anPage=maxP; if(anPage<0) anPage=0;
  const pagPL=LP.slice(anPage*PAG, anPage*PAG+PAG);
  const pag=pagPL.map(x=>x.h);
  _anLP = LP;   // lista filtrada completa (usada pelo ⬇︎ CSV)
  // d49: resuminho do PERÍODO/FILTRO inteiro no topo da Análise (todas as páginas; canceladas fora) — pedido do Diego
  (function(){ const el=$('anResumo'); if(!el) return;
    // 📚 período longo: o resumo vem do HISTÓRICO (mesma fonte dos cards do topo) — a lista abaixo
    // continua sendo o que existe no cache local, e isso fica dito na tela pra não confundir.
    const hOK = !!(HIST && HIST.de===iv.de && HIST.ate===iv.ate && HIST.totais);
    if(hOK){
      // garante a 1ª página das linhas do histórico
      if(!HLIN || HLIN._de!==iv.de || HLIN._ate!==iv.ate || (HLIN._canal||'')!==(anCanal||'') || (HLIN._q||'')!==_qAn()){ pedirLinhasHist(iv.de, iv.ate, 1); }
      // 01/08 — o resumo passa a RESPEITAR o filtro de canal. Antes mostrava sempre o total do
      // período inteiro (o servidor só mandava o agregado geral), então filtrar "MercadoLivre"
      // não mudava nada — e o resumo de cima discordava da lista de baixo.
      let T = HIST.totais, _rotuloT = '\ud83d\udcda Vendido (hist\u00f3rico)', _avisoT = '';
      if(anCanal && HIST.canais && HIST.canais[anCanal]){
        const c = HIST.canais[anCanal];
        T = { faturamento:c.fat, imposto:(c.imp||0), comissao:(c.com||0), frete:(c.fre||0),
              custo:(c.cus||0), margem:c.mar, pedidos:c.pedidos, itens:(c.itens||0), unidades:c.un };
        _rotuloT = '\ud83d\udcda Vendido \u00b7 '+esc(nomeCanal(anCanal));
      }
      if(anSku && String(anSku).trim()){
        /* 18/08: este aviso dizia que a busca filtrava a LISTA — no período longo ela não
           filtrava nem a lista (vinha paginada do banco). Agora filtra de verdade, e o texto
           diz exatamente o que vale pra cada parte da tela. */
        _avisoT = '<div class="nota" style="margin-bottom:8px"><span class="warn">\u26a0 o resumo abaixo \u00e9 do '+
          (anCanal?('canal '+esc(nomeCanal(anCanal))):'per\u00edodo')+' inteiro</span> \u2014 a busca filtra a LISTA (no per\u00edodo todo, n\u00e3o s\u00f3 nesta p\u00e1gina), mas o resumo acima vem somado do servidor e ignora o termo.</div>';
      }
      const mini2=(l,v,c)=>'<div style="background:var(--card);border:1px solid var(--line);border-radius:9px;padding:7px 11px;min-width:96px"><div style="font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:var(--mut)">'+l+'</div><div style="font-weight:800;font-size:14px'+(c?';color:'+c:'')+'">'+v+'</div></div>';
      el.innerHTML = _avisoT + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">'+
        mini2(_rotuloT,BRL(T.faturamento))+
        mini2('Impostos',BRL(T.imposto))+
        mini2('Comiss\u00e3o',BRL(T.comissao))+
        mini2('Frete vendedor',BRL(T.frete))+
        mini2('Custo',BRL(T.custo))+
        mini2('\ud83d\udc8e M.C.',BRL(T.margem),T.margem>=0?'#34d399':'#f87171')+
        mini2('Pedidos',N(T.pedidos))+
      '</div>'+
      '<div class="nota" style="margin-bottom:10px"><b>\ud83d\udcda Hist\u00f3rico:</b> '+N(T.pedidos)+' pedidos e '+N(T.itens)+' itens no per\u00edodo. A lista abaixo vem do banco, 100 pedidos por p\u00e1gina.</div>' +
      notaBateCard(T.margem, !!(anCanal || (anSku && String(anSku).trim())));
      renderHistLinhas(iv);
      return;
    }
    let rT=0,rI=0,rC=0,rF=0,rM=0,rMn=0,rN=0,rDev=0,rDevFrete=0,rDevAb=0;
    LP.forEach(x=>{ if(x.h._cancelado) return; const P=x.P; rN++;
      if(P.tot!=null)rT+=P.tot; if(P.imposto!=null)rI+=P.imposto; if(P.tarifa!=null)rC+=P.tarifa;
      if(P.frV!=null)rF+=P.frV; if(P.mc!=null){rM+=P.mc;rMn++;}
      if(x.h.devolucao){ rDev++; if(x.h.dev_frete_retorno!=null)rDevFrete+=Number(x.h.dev_frete_retorno); if(x.h.dev_aberta)rDevAb++; } });
    const mini=(l,v,c)=>'<div class="miniTot" style="background:var(--card);border:1px solid var(--line);border-radius:9px;padding:7px 11px"><div style="font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:var(--mut)">'+l+'</div><div style="font-size:15px;font-weight:800'+(c?';color:'+c:'')+'">'+v+'</div></div>';
    el.innerHTML = rN? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">'+
      mini('Vendido (NF c/ frete)',BRL(rT))+
      mini('Impostos',BRL(rI),'#f87171')+
      mini('Comiss\u00e3o',BRL(rC),'#f87171')+
      mini('Frete vendedor',BRL(rF),'#f87171')+
      mini('\ud83d\udc8e M.C.',BRL(rM)+' <span style="font-size:10px;color:var(--mut)">('+rMn+'/'+rN+' c/ margem)</span>', rM>=0?'#34d399':'#f87171')+
      (rDev? mini('\ud83d\udd34 Devolu\u00e7\u00f5es', rDev+' <span style="font-size:10px;color:var(--mut)">'+(rDevAb?'('+rDevAb+' aberta'+(rDevAb>1?'s':'')+') · ':'')+'frete ret. '+BRL(rDevFrete)+'</span>', '#f87171') : '')+
    '</div>' + notaBateCard(rMn?rM:null, !!(anCanal || (anSku && String(anSku).trim()))) : '';
  })();
  /* ⚠️ 18/08 — no período longo a tabela, os cartões e o PAGINADOR já foram pintados com as
     vendas do banco pelo renderHistLinhas. Tudo que vem daqui pra baixo é a versão LOCAL (cache
     de ~6 dias, vazio no Mês/Ano) e sobrescrevia os três — a tabela ficava "sem vendas no
     período" e o rodapé do histórico sumia, sem como abrir a página 2 (Codex, PR#131). */
  /* Codex (P2, PR#132): este aviso ("não consegui buscar os nomes dos produtos") morava dentro do
     bloco do rodapé LOCAL — com a saída nova ele nunca aparecia no período longo, e as linhas
     ficavam sem descrição sem explicar por quê. Subiu pra antes da saída: vale nos dois modos. */
  { const lg=document.getElementById('anLegenda');
    if(lg){
      if(_nomesErro){ if(lg.querySelectorAll('.avNome').length===0)
        lg.insertAdjacentHTML('afterbegin','<span class="warn avNome" style="flex:1 1 100%">⚠ '+esc(_nomesErro)+'</span>'); }
      /* Codex (P2, PR#132 r3): quando a busca dos nomes voltava a funcionar, o aviso antigo
         continuava na tela dizendo que tinha falhado. Some junto com o erro. */
      else lg.querySelectorAll('.avNome').forEach(function(x){ x.remove(); });
    } }
  if(_usaHist) return;
  (function(){
    const rp = document.getElementById('anRodape'); if(!rp) return;
    if(maxP<=0){ rp.style.display='none'; rp.innerHTML=''; return; }
    rp.style.display='flex';
    // 28/07: aviso, contador e setas ficavam cada um numa linha no celular. Agora o aviso encolhe
    // (vira s\u00f3 o \u26a0 no telefone) e os tr\u00eas cabem juntos.
    rp.innerHTML = '<b style="font-size:12.5px" title="tem mais venda(s) nas pr\u00f3ximas p\u00e1ginas">\u26a0\ufe0f<span class="soDesk"> tem mais venda(s) nas pr\u00f3ximas p\u00e1ginas</span></b>'+
      '<span class="mut" style="font-size:12px;white-space:nowrap">'+pagPL.length+' de '+N(LP.length)+' \u00b7 p\u00e1g. '+(anPage+1)+'/'+(maxP+1)+'</span>'+
      '<span style="margin-left:auto"></span>'+
      (anPage>0?'<button class="chip" onclick="anPage--;renderAnalise();document.getElementById(\'secAnalise\').scrollIntoView({behavior:\'smooth\'})" title="p\u00e1gina anterior">\u2190<span class="soDesk"> Anterior</span></button>':'')+
      (anPage<maxP?'<button class="chip" style="background:#1d4ed8;border-color:#1d4ed8;color:#fff;font-weight:700" onclick="anPage++;renderAnalise();document.getElementById(\'secAnalise\').scrollIntoView({behavior:\'smooth\'})">ver as pr\u00f3ximas '+Math.min(PAG, LP.length-(anPage+1)*PAG)+' \u2192</button>':'');
  })();
  garantirNomes(pagPL);   // busca os nomes que faltarem e redesenha
  renderCardsVenda(pagPL.map(function(x){
    const h=x.h; let P=x.P; const _vd=new Date(String(h.venda_dia||h.data||'')); const _frPend=(P.mc!=null&&P.frV==null&&!h._cancelado&&!h.escrow_final&&isFinite(_vd.getTime())&&(Date.now()-_vd.getTime())<10*86400000); /* Codex #365: expira em 10 dias — frV null antigo é frete zero legítimo */
    /* Codex (P2, PR#394): o card do celular montava venda/custo/M.C. do P original — a mesma
       venda cancelada que a tabela já zera aqui seguia mostrando número no card, porque essa
       cópia de P nunca passava pela máscara. Mesma regra da tabela, direto na fonte do card.
       Auditando a função inteira achei mais dois campos fora da máscara: freteRec e desconto
       não entram no cálculo de venda/custo/M.C. acima, mas alimentam o despDet (o texto do
       tooltip "Taxas, Frete e Imposto") — sem eles aqui, uma cancelada com frete recebido ou
       desconto do marketplace ainda mostraria número nesse tooltip. */
    if (h._cancelado) P = Object.assign({}, P, { tot: null, rp: null, custo: null, custoOk: false, imposto: null, tarifa: null, frV: null, credito: null, mc: null, freteRec: null, desconto: null });
    // 29/07: canais como o TikTok não informam a hora da venda, e o cartão caía pra data — no
    // filtro HOJE isso não diz nada (a data já é hoje). Agora usa a melhor fonte que existir,
    // com um selo dizendo de onde veio: 🧾 hora da NF · 🕘 hora da conferência.
    const dt = (function(){
      // "h" no fim deixa claro que é HORA e não data — 07:03h
      // 29/07: os selos depois da hora sa\u00edram \u2014 sujavam o cart\u00e3o. Hora \u00e9 hora, de onde quer que venha.
      if(h.venda_em) return dtBR(h.venda_em).slice(-5)+'h';
      if(h.nf_emissao){ const t=String(h.nf_emissao).replace(' ','T').slice(11,16); if(t) return t+'h'; }
      if(h.conferido_em){ const t=dtBR(h.conferido_em).slice(-5); if(t) return t+'h'; }
      // sem nenhuma hora disponível (canal que não informa e venda ainda não bipada)
      return h.venda_dia ? (String(h.venda_dia).slice(8,10)+'/'+String(h.venda_dia).slice(5,7)) : '';
    })();
    return { numero:(h.numero||h.id), canal:nomeCanal(P.ck), hora:dt,
             skus:((h.itens||[]).length
                    ? (h.itens||[]).map(function(i){
                        // 28/07: no celular mostra o NOME INTEIRO do produto embaixo do SKU
                        // 28/07: a quantidade aparece SEMPRE (antes sumia quando era 1, e não dava
                        // pra saber se o cliente levou 1 ou 10 do mesmo item)
                        var q1 = Number(i.qtd||1);
                        // plano B: venda ainda não bipada não traz a descrição — pega do cadastro do produto
                        var nomeP = i.descricao || (SKUINFO[i.sku] && SKUINFO[i.sku].nome) || '';
                        return '<div style="margin-bottom:3px"><b style="color:#7dd3fc">'+q1+'\u00d7</b> '+esc(i.sku||'')+
                               (nomeP?'<div style="color:var(--mut);font-size:11px;font-family:system-ui;font-weight:400;line-height:1.3;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden">'+esc(nomeP)+'</div>':'')+'</div>';
                      }).join('')
                    : '<span class="dim">detalhe a caminho\u2026</span>'),
             venda:(h._cancelado?null:(P.tot!=null?P.tot:(h.valor!=null?Number(h.valor):null))), custo:(P.custo!=null?P.custo:null),
             mc:(P.mc!=null?P.mc:null), frPend:_frPend?1:0, pc:(P.mc!=null&&P.tot?Math.round(P.mc/P.tot*1000)/10:null),
             // 28/07: NÃO somar os componentes na mão. A margem muda de fórmula por canal (Shopee/Magalu
             // com renda líquida já embutem a comissão; no Magalu o frete às vezes é só exibição; há ainda
             // frete recebido e desconto do marketplace). Somando à mão, o quadrinho mentiria em vários
             // pedidos. Assim SEMPRE fecha: venda − custo − margem = tudo o que foi descontado.
             desp:(function(){
               var v=(P.tot!=null?Number(P.tot):(h.valor!=null?Number(h.valor):null));
               if(v==null || P.mc==null) return null;
               var d = v - (Number(P.custo)||0) - Number(P.mc);
               return d>0.005 ? d : null;
             })(),
             despDet:(function(){
               var p=[];
               if(P.tarifa) p.push('comiss\u00e3o '+BRL(P.tarifa));
               if(P.imposto) p.push('imposto '+BRL(P.imposto));
               // uma palavra só: REAL quando o canal já fechou o valor, PROVISÓRIO quando ainda é estimativa
               if(P.frV){
                 // o rótulo depende da ORIGEM do frete, não do canal:
                 //   ml     = veio da API do Mercado Livre  → real
                 //   flex   = motoboy da sua configuração   → Flex
                 //   magalu = real só quando o canal fechou o líquido; senão ainda é estimativa
                 //   bling  = estimativa que o Bling importou → provisório
                 var qual = P.frFonte==='flex'   ? 'Flex'
                          : P.frFonte==='ml'     ? 'frete real'
                          : P.frFonte==='magalu' ? (P.rendaCanal!=null ? 'frete real' : 'frete provis\u00f3rio')
                          : 'frete provis\u00f3rio';
                 p.push('frete '+BRL(P.frV)+' ('+qual+')');
               }
               if(P.credito) p.push('\u2212 estorno '+BRL(P.credito));
               if(P.freteRec) p.push('\u2212 frete recebido '+BRL(P.freteRec));
               if(P.desconto) p.push('desconto do marketplace '+BRL(P.desconto));
               return p.join(' \u00b7 ') || 'tudo que foi descontado, fora o custo do produto';
             })(),
             cancelado:!!h._cancelado, dev:!!h.devolucao, devAberta:!!h.dev_aberta };
  }));
  $('anInfo').textContent = LP.length ? ((anPage*PAG+1)+'–'+(anPage*PAG+pagPL.length)+' de '+LP.length+' venda(s)'+(maxP>0?('  ·  página '+(anPage+1)+' de '+(maxP+1)):'')) : 'sem vendas no período';
  const faltam=[...new Set(pag.flatMap(h=>(h.itens||[]).map(i=>i.sku)).filter(sk=>sk && !SKUINFO[sk] && !_anTried[sk]))];
  if(faltam.length && !_anLoading){
    faltam.forEach(sk=>{ _anTried[sk]=1; });
    _anLoading=true;
    (async()=>{
      for(let i=0;i<faltam.length && i<40;i+=8){
        try{
          const r=await fetch(MOD+'/sku-info',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({skus:faltam.slice(i,i+8)})});
          const d=await r.json(); if(d&&d.skus){ Object.assign(SKUINFO,d.skus); if(nomesMudamMadeira(Object.keys(d.skus))) _anMudouMM=true; console.log('[AN] pedi',faltam.slice(i,i+8).length,'· veio',Object.keys(d.skus).length); }
        }catch(e){}
      }
    })().finally(()=>{ _anLoading=false; if(_anMudouMM){ _anMudouMM=false; render(); } else renderAnalise(); });   /* (Codex #1421) idem: o topo acompanha */
  }
  const T={tot:0,rp:0,imp:0,tar:0,cus:0,frv:0,cre:0,mc:0,mcN:0};
  const cel=(v,cls)=>'<td class="num'+(cls?' '+cls:'')+'">'+(v!=null?BRL(v):'<span class="dim">—</span>')+'</td>';
  const totDia = {};   // totais por dia (da lista filtrada inteira, nao so da pagina)
  LP.forEach(x=>{ if(x.h._cancelado) return; const d2=diaVenda(x.h); const t=totDia[d2]||(totDia[d2]={n:0,rp:0,tot:0,mc:0,mcN:0});
    t.n++; if(x.P.rp!=null)t.rp+=x.P.rp; if(x.P.tot!=null)t.tot+=x.P.tot; if(x.P.mc!=null){t.mc+=x.P.mc;t.mcN++;} });
  let _diaAnt = null;
  const linhas = pagPL.map(x=>{
    const h=x.h; let P=x.P; const _vd=new Date(String(h.venda_dia||h.data||'')); const _frPend=(P.mc!=null&&P.frV==null&&!h._cancelado&&!h.escrow_final&&isFinite(_vd.getTime())&&(Date.now()-_vd.getTime())<10*86400000); /* Codex #365: expira em 10 dias — frV null antigo é frete zero legítimo */
    const _d = diaVenda(h);
    let sep = '';
    if(_d !== _diaAnt){
      _diaAnt = _d;
      const t = totDia[_d] || {n:0,rp:0,tot:0,mc:0,mcN:0};
      sep = '<tr style="background:var(--bg2)"><td colspan="6" style="font-weight:800;padding:7px 8px">\uD83D\uDCC5 '+(_d?(_d.slice(8,10)+'/'+_d.slice(5,7)+'/'+_d.slice(0,4)):'sem data')+' <span class="mut" style="font-weight:400;font-size:11px">'+t.n+' venda(s) no filtro</span></td>'+
        '<td colspan="4" class="num mut" style="font-size:11px" title="faturamento do dia \u2014 valor das notas, o mesmo n\u00famero do card l\u00e1 em cima">faturamento '+BRL(t.tot)+'</td>'+
        '<td colspan="5" class="num" style="font-size:11px;font-weight:700">\uD83D\uDC8E '+BRL(t.mc)+' <span class="mut" style="font-weight:400">('+t.mcN+'/'+t.n+')</span></td></tr>';
    }
    const unid=(h.itens||[]).reduce((a,i)=>a+Number(i.qtd||1),0);
    const carrinho=((h.itens||[]).length>1)||unid>1;
    if(!h._cancelado){   // só CANCELADA fica fora do Σ; não-bipada com margem calculada CONTA
      if(P.tot!=null)T.tot+=P.tot; if(P.rp!=null)T.rp+=P.rp; if(P.imposto!=null)T.imp+=P.imposto;
      if(P.tarifa!=null)T.tar+=P.tarifa; if(P.custoOk)T.cus+=P.custo; if(P.frV!=null)T.frv+=P.frV; if(P.credito!=null)T.cre+=P.credito;
      if(P.mc!=null){ T.mc+=P.mc; T.mcN++; }
    }
    const it0=(h.itens||[])[0]||{};
    /* 13/09 — VENDA CANCELADA NÃO MOSTRA NÚMERO. O dono viu o 4645 já marcado ✕ CANCELADA e
       ainda exibindo custo 36,00 e imposto 7,93: esses valores não entram em total nenhum,
       mas número numa venda que não aconteceu confunde quem bate o olho — e a régua da casa
       é exatamente essa (melhor sem número do que com número errado). Zerado AQUI, num
       lugar só, em vez de mexer nas nove células: cada uma já sabe desenhar traço quando o
       valor é nulo. */
    if (h._cancelado) P = Object.assign({}, P, { tot: null, rp: null, custo: null, custoOk: false, imposto: null, tarifa: null, frV: null, credito: null, mc: null });
    const pmc = (P.mc!=null&&P.rp)?Math.round(P.mc/P.rp*100):null;
    if(h.sintetico && !((h.itens||[]).length)){   // detalhe ainda não chegou — linha resumida
      const dtx = _d ? (_d.slice(8,10)+'/'+_d.slice(5,7)) : '—';
      const tag = h._cancelado ? '<span class="st bad">'+rotuloFora(h)+'</span>' : '<span class="dim" style="font-size:10px" title="o sync ainda não trouxe os itens desta venda do Bling — a margem entra sozinha na próxima rodada (até 5 min)">⏳</span>';
      return sep + '<tr style="'+estiloLinha(h)+'">'+
        '<td class="dim">'+dtx+'</td>'+
        '<td>'+(h._cancelado?'<span style="color:#64748b;font-weight:800" title="CANCELADO no Bling">✕</span> ':'<span style="color:#f59e0b;font-weight:800" title="aguardando bipagem">✓</span> ')+'<b>'+esc(h.numero)+'</b>'+(h.devolucao?' <span class="st bad" style="font-size:9px" title="DEVOLU\u00c7\u00c3O no ML">\ud83d\udd34 DEVOLV.</span>':'')+'<br><span class="dim" style="font-size:10px">'+esc(h._sit||'')+'</span></td>'+
        '<td class="dim" style="font-size:11px;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+(h.numero_loja?esc(h.numero_loja)+(linkMkt(h)?' <a class="lkM" href="'+linkMkt(h)+'" target="_blank" rel="noopener">↗</a>':''):'—')+'</td>'+
        '<td>'+esc(nomeCanal(P.ck))+'</td>'+
        '<td><div class="desc" style="max-width:200px">'+esc(h.cliente||'')+'</div></td>'+
        '<td class="num dim">—</td>'+
        '<td class="num'+(h._cancelado?' dim':'')+'" title="total do pedido no Bling (NF ainda não emitida)">'+(h.valor!=null?BRL(h.valor):'—')+'</td>'+
        '<td class="num dim">—</td><td class="num dim">—</td><td class="num dim">—</td><td class="num dim">—</td><td class="num dim">—</td><td class="num dim">—</td>'+
        '<td class="num">'+tag+'</td><td class="num dim">—</td>'+
      '</tr>';
    }
    return sep + '<tr style="'+estiloLinha(h)+'"'+(h._cancelado?' title="venda '+rotuloFora(h)+' — fora dos totais"':(h.devolucao?(' title="DEVOLU\u00c7\u00c3O'+(h.dev_aberta?' em andamento (dinheiro ainda n\u00e3o resolvido no Mercado Pago)':' consolidada')+'"'):''))+'>'+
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
      // 29/07: a tabela mostrava SÓ o SKU. Agora traz o nome do produto embaixo, igual aos cartões
      // do celular — e a quantidade aparece sempre, não só quando é mais de 1.
      '<td><div class="desc" style="max-width:330px">'+((h.itens||[]).length
        ? (h.itens||[]).map(function(ix){
            var q2 = Number(ix.qtd||1);
            var nm2 = ix.descricao || (SKUINFO[ix.sku] && SKUINFO[ix.sku].nome) || '';
            return '<div style="margin-bottom:2px"><b style="color:#7dd3fc">'+q2+'\u00d7</b> '+esc(ix.sku||'')+
                   (nm2?'<div style="color:var(--mut);font-size:10px;font-weight:400;line-height:1.25">'+esc(nm2)+'</div>':'')+'</div>';
          }).join('')
        : esc(it0.sku||''))+'</div></td>'+
      '<td class="num">'+N(unid)+'</td>'+
      cel(P.tot)+cel(P.rp,'ok')+
      cel(P.custoOk?P.custo:null)+cel(P.imposto)+
      '<td class="num">'+(P.tarifa!=null?BRL(P.tarifa)+_seloTarifa(P.ck,P.feeReal,P.feeBling,P.feeEstTk)+(P.rp?'<div class="desc">'+Math.round(P.tarifa/P.rp*100)+'%</div>':''):'<span class="dim">—</span>')+'</td>'+
      '<td class="num">'+(P.frV!=null?(
          P.frFonte==='magalu'
            ? (P.magFreteFonte==='prov'
                ? '<span class="warn">'+BRL(P.frV)+'</span> <span class="st w" style="font-size:9px" title="frete PREVISTO pela regra do Magalu, conforme a entrega: o Vapt não paga, o Full e a Agência pagam pela tabela. O valor real entra quando o Magalu fecha o frete do pedido">PREVISTO</span>'
                : '<span class="ok">'+BRL(P.frV)+'</span> <span class="st ok" style="font-size:9px" title="frete de coparticipação REAL, da API financeira da Magalu">REAL</span>')
            : BRL(P.frV)+(P.frFonte==='flex'?' <span class="st warn" style="font-size:9px">FLEX</span>':P.frFonte==='garantia'?' <span class="st ok" style="font-size:9px" title="peça em garantia: a tarifa e o frete são da venda original">GARANTIA</span>':'')
        ):(_frPend?'<span class="st warn" style="font-size:9px;cursor:help" title="\u23f3 dado do marketplace ainda POR VIR \u2014 '+freteAguardandoTexto(P.ck).aviso+'. At\u00e9 l\u00e1 a M.C. desta linha \u00e9 PARCIAL.">\u23f3 AGUARDANDO</span>':'<span class="dim">—</span>'))+'</td>'+
      '<td class="num">'+(P.credito!=null?('<span class="'+(P.credito>=0?'ok':'bad')+'">'+(P.credito>=0?'+':'')+BRL(P.credito)+'</span>'):'<span class="dim">—</span>')+'</td>'+
      '<td class="num" style="font-weight:800">'+(P.mc!=null?('<span class="'+(P.mc>=0?'ok':'bad')+'">'+BRL(P.mc)+'</span>'+(_frPend?'<span class="warn" style="cursor:help" title="\u23f3 MARGEM PARCIAL \u2014 o frete do vendedor ainda n\u00e3o consolidou ('+freteAguardandoTexto(P.ck).mc+'). Quando chegar, a M.C. atualiza sozinha \u2014 e tende a CAIR."> \u23f3</span>':'')):'<span class="warn" title="falta config/custo">—</span>')+'</td>'+
      '<td class="num '+(pmc!=null?(pmc>=0?'ok':'bad'):'dim')+'">'+(pmc!=null?pmc+'%':'—')+'</td>'+
    '</tr>';
  }).join('');
  /* ⚠️ 18/08 — BUG QUE ESVAZIAVA A LISTA NO MÊS/ANO: o renderHistLinhas pinta a tabela com as
     vendas do banco lá em cima (dentro do bloco do resumo), e ESTA atribuição rodava logo depois
     em TODO render, sobrescrevendo tudo com a lista LOCAL — que no período longo está vazia (o
     cache só tem ~6 dias). Resultado: o resumo dizia "1.659 pedidos" e a tabela dizia "sem vendas
     no período". No período longo quem manda é o renderHistLinhas; a saída acontece antes daqui,
     junto com os cartões do celular, pelo mesmo motivo. */
  $('tAnalise').innerHTML =
    '<tr><th title="quando a venda aconteceu — hora REAL do canal quando ele informa; senão a hora da nota ou da conferência">Data/hora</th><th title="número do pedido no Bling · ✓ verde = já bipado · ✓ laranja = aguardando bipagem · ✕ = cancelado">Pedido</th><th title="número da venda no marketplace — clique pra copiar">Venda (mkt)</th><th title="onde a venda aconteceu">Canal</th><th title="SKU(s) do pedido">Produto</th><th class="num" title="total de unidades do pedido">Un.</th>'+
    '<th class="num" title="total da NOTA FISCAL (com frete embutido, quando o canal lança)">Venda NF</th><th class="num" title="só os produtos: preço × quantidade">R$ Produtos</th><th class="num" title="quanto a mercadoria custou: custo unitário × quantidade, do banco de custos do Bling">Custo (−)</th><th class="num" title="Simples Nacional — alíquota do MÊS da venda aplicada sobre o valor da nota">Imposto (−)</th>'+
    '<th class="num" title="comissão do marketplace — REAL quando o canal informa; senão a % que você configurou lá embaixo">Tarifa (−)</th><th class="num" title="frete que sai do SEU bolso: real do ML, motoboy do Flex ou estimativa do Bling">Frete vend. (−)</th><th class="num" title="crédito devolvido pelo marketplace (ex.: tarifa estornada) — SOMA na margem">Estorno (+)</th><th class="num" title="margem de contribuição: venda − imposto − comissão − frete − custo">💎 M.C.</th><th class="num" title="a margem em % sobre o valor dos produtos">MC %</th></tr>'+
    (linhas || '<tr><td class="dim" colspan="15">sem vendas no período</td></tr>')+
    (pag.length?('<tr style="border-top:2px solid var(--line2)"><td colspan="6" style="font-weight:800">Σ desta página'+(maxP>0?(' <span class="mut" style="font-weight:400;font-size:11px">('+pag.length+' de '+LP.length+' — o total do período está lá em cima)</span>'):'')+'</td>'+
      cel(T.tot)+cel(T.rp,'ok')+cel(T.cus)+cel(T.imp)+cel(T.tar)+cel(T.frv)+cel(T.cre,'ok')+
      '<td class="num" style="font-weight:800"><span class="'+(T.mc>=0?'ok':'bad')+'">'+BRL(T.mc)+'</span></td>'+
      '<td class="num dim">'+T.mcN+'/'+pag.length+' compl.</td></tr>'):'');
}

