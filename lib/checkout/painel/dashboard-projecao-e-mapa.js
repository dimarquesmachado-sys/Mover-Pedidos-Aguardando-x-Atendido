/* 29/12/2026 (Codex A343) — PEÇA DA TELA DE VENDAS (dashboard.html): a Projeção (ritmo, saldo, custo do Bling) e o mapa do Brasil.
   Ninguém a carrega sozinha: tela-em-pecas.js (pelo lib/checkout/dashboard-modelo) põe este texto no lugar do marcador dela, dentro da mesma tela. */
// ── 📦 projeção ─────────────────────────────────────────────────────────────
/* 13/12 (parecer do Codex de 13/12, passo 09 · 6.3): a tabela mostra os PROJ_TOP primeiros DEPOIS da busca. Antes o corte de 40
   vinha ANTES (topSkus14 devolvia só os 40 que mais saíram) e a busca procurava dentro deles: o SKU vendido fora do topo dava
   "nenhum SKU com esse filtro". O saldo/custo do Bling continua carregado dos 40 que mais saem (carregarSkuInfo); o que a busca
   acha fora deles é pedido depois que a digitação para (pedirSkuInfoDaProjecao — uma vez cada); até chegar, "?" */
const PROJ_TOP = 40;
function topSkus14(){
  const corte = spDate(Date.now()-(projDias-1)*86400000);
  const hoje = hojeSP();
  const agg = {};
  (DADOS||[]).concat(SINT||[]).forEach(h=>{   // 27/07: o ritmo de vendas ignorava as não bipadas
    if(!h.conferido_em && !h.sintetico) return;
    if(h._cancelado) return;   // cancelada não entra no ritmo
    const d = diaVenda(h); if(d<corte || d>hoje) return;
    (h.itens||[]).forEach(it=>{
      const sku=it.sku; if(!sku) return;
      if(!agg[sku]) agg[sku]={sku,desc:it.descricao||'',qtd:0,fat:0,qtdV:0};
      agg[sku].qtd+=Number(it.qtd||1);
      if(it.valor_total!=null){ agg[sku].fat+=Number(it.valor_total)||0; agg[sku].qtdV+=Number(it.qtd||1); }
    });
  });
  return Object.values(agg).sort((a,b)=>b.qtd-a.qtd);   /* (todos: o corte é da tela, depois da busca) */
}
/* o saldo/custo do Bling dos SKUs mostrados que ainda não o têm (o achado pela busca fora dos 40 que mais saem; o ritmo trocado):
   depois de a digitação parar, uma vez cada SKU, de 8 em 8 — nunca junto da carga dos 40 (carregarSkuInfo). Os tentados ficam
   numa lista SÓ DESTA tabela: a da análise marca como tentado o que passa do 40º da página dela sem pedir */
/* Codex #1303 (dois apontamentos, a função revista inteira):
   · o ↻ "recarregar do Bling" refazia só os 40 que mais saem — o SKU que a busca tinha carregado fora deles ficava com o saldo e
     o custo velhos (e o que tinha vindo com falha nunca era tentado de novo). Agora o ↻ marca pra REFAZER o que está carregado
     fora dos 40 (_projRefrescar): quando ele aparece na tabela, é pedido de novo, com `fresh` (ignora o cache do servidor);
   · com texto selecionado na hora em que o saldo chegava, a tabela não era redesenhada e ninguém tentava de novo: o "?" e o
     Excel sem as contas ficavam até outro clique. Agora o redesenho espera a seleção acabar (renderProjecaoSafe), como o
     renderSafe faz com a tela inteira. */
let _projSkuT = null, _projSkuLoading = false, _projTentados = {}, _projRefrescar = {}, _projSelT = null;
function renderProjecaoSafe(){ clearTimeout(_projSelT); if(selAtiva()){ _projSelT = setTimeout(renderProjecaoSafe, 2500); return; } renderProjecao(); }
function pedirSkuInfoDaProjecao(lista){
  clearTimeout(_projSkuT);
  _projSkuT = setTimeout(function(){
    if(!skuInfoCarregado || _skuLoading || _projSkuLoading) return;
    const faltam = lista.map(t=>t.sku).filter(sk=>sk && (!SKUINFO[sk] || _projRefrescar[sk]) && !_projTentados[sk]);
    if(!faltam.length) return;
    faltam.forEach(sk=>{ _projTentados[sk]=1; });
    const novos = faltam.filter(sk=>!_projRefrescar[sk]), refazer = faltam.filter(sk=>_projRefrescar[sk]);
    const lotes = [];
    for(let i=0;i<novos.length;i+=8) lotes.push({skus:novos.slice(i,i+8)});
    for(let i=0;i<refazer.length;i+=8) lotes.push({skus:refazer.slice(i,i+8), fresh:true});
    _projSkuLoading = true;
    (async()=>{
      for(const lote of lotes){
        try{
          const r=await fetch(MOD+'/sku-info',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(lote)});
          const d=await r.json(); if(d&&d.skus) Object.assign(SKUINFO,d.skus);
        }catch(e){}
        lote.skus.forEach(sk=>{ delete _projRefrescar[sk]; });   /* uma vez por ↻, como o tentado */
      }
    })().finally(()=>{ _projSkuLoading=false; renderProjecaoSafe(); });
  }, 900);
}
function sincCustos(){
  const st = $('projStatus');
  fetch(MOD+'/custo-sync',{credentials:'same-origin'}).then(r=>r.json()).then(d=>{
    if(st) st.textContent = d && d.ja_rodando ? ('🐢 já sincronizando… ('+d.progresso+')') : '🐢 sincronizando custos em background (~alguns minutos) — depois clica ↻';
  }).catch(()=>{ if(st) st.textContent='✗ não consegui iniciar o custo-sync'; });
}
async function carregarSkuInfo(fresh){
  if(_skuLoading) return; _skuLoading = true;
  const skus = topSkus14().slice(0, PROJ_TOP).map(t=>t.sku).filter(Boolean);
  if(fresh){
    _anTried = {}; _projTentados = {};
    /* Codex #1303: o carregado fora dos 40 (achado pela busca da projeção) é refeito, com fresh, quando aparecer na tabela */
    const dosQuarenta = new Set(skus);
    Object.keys(SKUINFO).forEach(sk=>{ if(!dosQuarenta.has(sk)) _projRefrescar[sk] = 1; });
  }
  const st=$('projStatus'), btn=$('btnProj');
  if(st) st.textContent='⏳ consultando o Bling (saldo/preço/custo)… ~30-60s na 1ª vez';
  if(btn) btn.style.display='none';
  if(!skus.length){ _skuLoading=false; const st1=$('projStatus'); if(st1) st1.textContent='⏳ sem SKUs ainda — re-tento quando os pedidos chegarem…'; setTimeout(()=>{ if(!skuInfoCarregado) carregarSkuInfo(fresh); }, 1500); return; }
  let feitos = 0, falhas = 0, _ultResp = '—';
  for(let i=0;i<skus.length;i+=8){   // fatias de 8: cada chamada responde em ~20s (40 de uma vez estourava o timeout do servidor)
    try{
      const r = await fetch(MOD+'/sku-info',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({skus:skus.slice(i,i+8), fresh: !!fresh})});
      if(r.status===403){ if(st) st.innerHTML='🔒 sessão de admin expirou — <a href="'+MOD+'/painel">faça login</a> e recarregue'; _skuLoading=false; return; }
      const d = await r.json();
      let nResp = 0;
      if(d && d.skus){ Object.assign(SKUINFO, d.skus); nResp = Object.keys(d.skus).length; }
      _ultResp = nResp;
    }catch(e){ falhas++; _ultResp = 'erro'; }
    feitos = Math.min(skus.length, i+8);
    if(st) st.textContent='⏳ Bling… '+feitos+'/'+skus.length+' · última fatia devolveu '+_ultResp+' SKU(s)'+(falhas?' · '+falhas+' falha(s)':'');
    if(!selAtiva()) renderProjecao();   // mostra o que chegou — sem apagar seleção de texto
  }
  skuInfoCarregado = true;
  const _comCusto = Object.values(SKUINFO).filter(x=>x&&x.custo!=null).length;
  if(st) st.textContent = (falhas? ('✓ parcial — '+falhas+' falha(s) · '):'✓ ')+Object.keys(SKUINFO).length+' SKU(s) carregados · '+_comCusto+' com custo';
  /* 21/10 (tela única, mesma classe do Codex #723 no agregado): custo lançado ENQUANTO esta carga corria -- o que
     chegou pode ser o custo de antes; refaz já, ignorando o cache do servidor */
  if(_skuRefazer){ _skuRefazer = false; skuInfoCarregado = false; _skuLoading = false; setTimeout(function(){ carregarSkuInfo(true); }, 0); return; }
  if(btn){ btn.style.display=''; btn.disabled=false; btn.textContent='↻ recarregar do Bling (ignora cache)'; }
  _skuLoading = false;
  renderSafe();   // re-render completo — espera você terminar de copiar, se estiver selecionando
}
// ══════════ MAPA DO BRASIL (contornos reais dos 27 estados) ══════════
// Geometria do @react-jvectormap/brazil (livre p/ uso), simplificada de 641 KB para ~13 KB.
// BR_CEN = centro de cada estado · BR_TAM = largura/altura (pra saber se o rótulo cabe dentro).
const BR_UF={RO:"M39.8 75.3L41.6 73.3L43.7 73.3L44.6 74.2L47.2 72.6L47.6 73.5L49.1 71.3L52.4 71.1L53.3 68.1L54.1 68.0L54.8 66.3L58.4 66.3L61.9 70.4L63.0 70.7L63.9 69.8L65.0 70.9L64.3 72.6L65.0 74.4L64.6 81.0L72.1 81.7L71.5 85.2L73.1 87.6L71.7 89.0L70.1 93.1L68.6 94.3L67.2 93.2L63.3 93.6L61.7 91.4L58.8 90.9L57.1 89.0L56.0 89.2L54.1 88.1L51.7 88.5L49.7 86.4L48.2 86.0L46.6 82.3L47.1 81.0L46.3 79.3L46.9 77.3L46.4 74.7L45.7 75.5L44.7 74.9L41.6 75.7L39.8 75.3Z",AC:"M6.6 62.1L12.0 64.6L22.9 67.1L40.6 75.9L35.5 79.7L33.8 79.5L31.5 81.6L27.4 80.7L21.7 81.1L22.3 73.4L18.9 76.1L14.2 76.2L13.8 74.0L9.4 73.3L10.7 71.3L7.9 68.1L6.7 66.0L7.2 65.3L5.7 64.3L5.9 63.2L7.1 63.1L6.6 62.1Z",AM:"M6.6 62.1L7.4 60.4L9.8 59.1L9.3 56.8L10.6 55.0L11.1 52.5L15.7 49.5L20.1 48.8L21.0 47.7L23.1 47.7L23.7 48.7L24.8 48.4L27.5 32.8L26.5 29.9L24.4 28.3L24.4 24.7L27.1 23.8L28.8 24.2L28.1 22.2L25.4 22.1L25.4 19.0L33.4 18.9L33.2 17.7L34.4 18.5L37.0 16.4L38.4 18.9L38.4 21.7L39.5 21.4L42.1 23.7L45.5 22.5L45.7 24.2L47.8 21.7L49.6 21.3L51.2 19.9L51.4 20.7L53.2 17.7L57.1 16.8L59.2 17.9L58.7 19.6L60.4 22.6L60.0 24.9L61.6 29.0L60.1 31.2L63.0 34.2L65.0 35.1L64.3 33.8L64.6 31.3L66.2 29.8L67.6 30.1L68.8 31.8L70.5 30.9L70.1 29.9L71.8 26.1L77.2 26.1L77.3 29.1L79.9 33.0L80.7 33.4L81.4 32.8L81.7 34.2L85.4 35.8L87.7 38.2L90.5 37.3L88.7 39.2L79.2 60.1L80.8 63.3L79.6 65.7L80.1 67.1L79.5 70.3L64.4 70.4L63.9 69.8L62.6 70.7L58.4 66.3L54.8 66.3L54.1 68.0L53.3 68.1L52.3 71.2L49.1 71.3L48.1 73.3L47.1 72.6L44.6 74.2L43.7 73.3L41.6 73.3L39.8 75.3L22.9 67.1L12.0 64.6L6.6 62.1Z",RR:"M52.2 10.4L49.3 6.5L50.4 7.4L52.3 7.2L53.2 8.5L54.5 7.8L55.4 8.6L55.7 8.0L56.8 8.1L58.0 9.8L59.0 9.4L59.0 7.7L59.9 7.8L60.3 7.0L62.8 7.4L65.7 5.2L67.3 5.3L69.2 3.3L68.6 1.9L71.3 1.8L72.0 3.2L71.2 5.4L73.5 6.0L73.3 7.0L74.3 8.1L72.6 10.0L72.1 14.7L73.3 16.3L73.5 18.8L75.5 20.6L77.1 21.0L77.2 26.1L71.8 26.1L70.1 29.9L70.5 30.9L68.8 31.8L67.6 30.1L66.2 29.8L64.6 31.3L64.3 33.8L65.0 35.1L63.0 34.2L60.1 31.1L61.1 30.5L61.6 29.0L60.0 24.9L60.3 22.1L58.7 19.6L59.2 17.9L56.1 16.7L55.8 15.5L52.8 15.2L53.1 14.1L51.9 12.2L52.2 10.4Z",AP:"M96.3 15.5L99.5 16.8L101.5 15.8L105.6 16.7L107.3 15.1L108.2 12.1L111.6 7.7L112.2 5.7L114.3 8.4L114.2 10.8L116.0 16.9L117.3 16.7L118.2 18.6L119.8 19.1L119.6 22.5L118.9 24.0L117.3 24.5L116.2 26.5L113.6 28.0L111.4 31.3L111.3 32.6L109.5 33.4L107.8 32.5L107.4 30.3L105.4 28.1L104.3 25.5L104.6 24.1L103.2 22.9L103.1 21.3L100.0 20.1L99.0 18.9L96.9 18.7L96.3 15.5Z",TO:"M115.8 83.2L116.5 79.5L119.1 72.8L123.1 67.3L123.4 65.5L122.3 64.3L123.1 61.3L125.7 59.9L127.7 56.4L127.4 55.5L128.2 54.8L125.3 53.5L127.1 52.6L129.4 53.1L131.2 54.4L131.8 57.9L131.0 61.6L130.0 62.6L131.2 63.0L130.8 63.7L133.4 66.7L135.4 65.9L136.1 66.8L135.7 68.0L134.5 68.4L133.2 71.6L135.6 73.7L135.2 74.9L136.5 77.0L139.7 77.0L135.4 82.5L136.0 83.6L137.9 84.1L136.8 84.2L136.5 85.3L137.5 85.6L136.4 86.1L136.6 87.6L137.6 88.4L136.9 90.6L137.8 90.5L136.6 90.8L136.3 90.0L136.2 90.7L131.6 92.3L130.6 91.4L130.3 93.1L128.6 92.0L128.0 92.4L128.1 91.6L126.7 92.3L126.4 91.5L126.1 92.4L125.8 90.9L123.5 89.8L122.3 92.2L118.0 90.1L118.7 87.9L116.9 90.2L116.4 90.0L115.8 83.2Z",MT:"M64.3 72.7L65.0 70.9L64.5 70.4L79.5 70.3L80.1 67.1L79.6 65.7L80.8 63.3L83.1 67.5L83.4 70.2L85.3 71.0L87.3 73.3L118.3 75.4L116.5 79.5L115.8 83.2L116.0 89.0L117.0 90.3L115.2 94.5L114.2 100.2L112.2 100.9L110.4 104.7L108.7 105.0L106.7 106.9L106.9 108.2L105.1 109.7L104.1 111.9L104.8 115.5L100.6 114.9L101.8 113.6L101.8 111.5L100.0 113.4L98.8 113.6L97.6 112.7L95.1 113.6L90.4 111.2L87.4 111.9L86.0 114.0L84.1 114.8L82.7 113.0L81.5 112.9L79.6 111.3L79.2 109.2L80.0 106.8L71.2 106.8L70.9 103.0L69.3 101.2L70.8 101.1L69.7 96.7L70.2 95.7L68.6 94.2L70.1 93.1L71.7 89.0L73.1 87.6L71.5 85.2L72.4 82.7L72.1 81.7L69.9 81.1L64.6 81.0L65.0 74.4L64.3 72.7Z",GO:"M104.0 112.9L105.1 109.7L106.9 108.2L106.7 106.9L108.7 105.0L110.4 104.7L112.2 100.9L114.2 100.2L115.2 94.5L117.1 89.5L118.4 88.0L118.0 90.1L122.3 92.2L123.5 89.8L125.8 90.9L126.1 92.4L126.4 91.5L126.7 92.3L128.1 91.6L128.0 92.4L128.6 92.0L130.3 93.1L130.6 91.4L131.6 92.3L136.2 90.7L136.3 90.0L136.6 90.8L137.8 90.5L136.7 92.1L138.1 92.2L137.2 93.0L137.0 94.8L137.0 96.2L138.7 97.5L138.2 99.6L137.2 100.4L135.9 99.2L135.9 100.9L133.9 100.9L134.5 104.9L132.0 105.7L131.6 103.1L127.9 103.1L127.5 105.8L132.1 105.8L131.4 108.0L133.0 110.3L131.0 112.3L132.3 113.4L132.2 115.6L130.0 117.3L129.0 117.7L127.6 116.9L124.4 116.8L122.2 118.5L121.6 117.7L118.1 118.6L115.4 122.6L107.8 118.6L105.5 118.4L106.3 117.0L104.6 116.8L104.0 112.9Z",MS:"M81.3 122.9L84.0 116.4L82.4 113.1L84.1 114.8L86.0 114.0L87.4 111.9L90.4 111.2L95.1 113.6L97.6 112.7L98.8 113.6L100.0 113.4L101.8 111.5L101.8 113.6L100.7 114.9L104.8 115.5L104.6 116.8L106.3 117.0L105.5 118.4L107.3 118.5L114.2 121.7L115.0 123.0L114.3 126.3L111.8 128.1L109.5 133.4L107.6 135.9L102.3 139.4L99.1 144.9L97.2 143.7L95.4 144.6L93.7 144.4L92.7 137.9L91.6 136.2L89.9 136.2L89.1 135.2L87.0 136.3L81.5 135.3L82.3 129.8L80.7 126.2L82.1 124.9L80.8 123.9L81.3 122.9Z",MG:"M114.5 124.0L114.8 122.5L115.4 122.5L115.5 121.6L118.1 118.6L121.6 117.7L122.2 118.5L124.4 116.8L127.6 116.9L129.0 117.7L132.1 115.7L132.3 113.4L131.0 112.3L133.0 110.3L131.4 107.8L132.1 105.6L134.5 104.9L133.9 100.9L135.9 100.9L135.9 99.2L136.9 100.3L138.3 100.2L137.9 101.9L145.2 97.4L147.8 97.1L148.8 97.4L148.3 98.9L150.0 99.7L151.7 98.9L156.8 101.5L158.2 101.1L160.3 103.1L160.4 104.3L163.4 103.9L167.3 106.0L165.4 108.5L165.4 109.9L164.4 109.8L164.0 110.7L163.7 112.4L165.7 114.1L165.6 115.2L162.5 115.1L163.1 116.0L161.2 116.8L162.4 119.3L160.8 119.4L161.9 120.0L162.2 122.5L160.2 126.0L158.0 126.7L158.1 128.2L156.5 129.8L155.5 133.0L156.0 133.4L152.3 135.2L148.8 135.1L141.2 138.0L139.6 137.6L139.3 139.0L136.7 139.2L136.3 137.5L134.9 136.3L135.8 132.1L133.5 132.0L132.4 129.4L133.1 128.2L131.3 124.9L124.9 125.8L124.5 127.2L124.1 125.8L123.0 126.5L122.9 124.9L117.1 124.0L114.6 125.5L114.5 124.0Z",PR:"M97.5 151.6L99.2 146.3L98.8 145.3L99.9 144.4L100.4 142.2L101.7 141.2L102.3 139.4L105.3 137.6L108.8 138.1L109.3 137.3L113.3 138.1L115.8 139.5L119.5 139.3L120.9 140.5L121.2 144.0L123.1 146.3L122.6 147.8L126.1 147.9L126.2 149.8L127.6 149.4L127.9 150.4L128.7 150.5L126.0 154.3L123.3 154.4L121.5 155.5L119.6 154.4L117.8 155.0L116.6 154.4L115.9 155.6L113.5 155.9L113.5 157.4L112.7 157.8L109.0 156.5L102.5 155.8L101.2 154.2L100.9 152.5L99.9 151.9L98.3 152.9L97.5 151.6Z",RS:"M84.6 173.8L91.5 165.9L92.4 166.2L92.0 165.3L95.5 163.4L96.5 161.8L99.1 161.4L101.0 159.9L102.1 160.3L103.4 159.7L103.7 160.3L105.0 159.6L105.3 160.3L109.1 160.6L114.2 163.3L116.4 166.0L120.5 166.4L120.8 167.1L119.7 167.6L119.5 169.6L118.6 170.0L119.0 170.7L119.5 170.0L120.7 170.6L117.6 176.6L115.2 179.9L109.0 184.7L106.7 189.3L103.3 192.2L102.6 191.9L102.7 189.3L104.8 187.3L102.4 185.8L101.7 184.1L97.6 181.0L94.5 180.0L92.9 178.0L90.9 179.2L90.8 177.7L87.1 174.4L83.6 175.2L83.1 174.8L84.6 173.8Z",BA:"M135.4 82.6L137.3 79.4L140.2 76.7L142.0 80.3L143.4 80.8L145.0 79.3L147.2 79.3L149.3 76.4L148.5 74.0L150.3 72.6L153.6 74.3L155.7 72.9L158.0 72.5L160.2 69.9L161.4 69.9L163.6 72.1L163.0 73.6L163.7 73.7L165.1 73.1L165.5 71.6L166.9 71.6L167.2 70.5L169.6 69.1L173.1 71.3L173.6 70.5L174.0 71.4L174.7 71.3L177.4 77.8L177.1 79.6L175.2 79.7L175.1 80.7L177.1 83.6L179.3 83.3L176.0 89.1L171.7 92.0L171.1 99.4L172.1 104.9L170.4 111.2L170.8 113.8L168.3 117.0L165.6 115.2L165.7 114.1L163.7 112.4L164.4 109.8L165.4 109.9L165.4 108.3L167.4 106.1L165.6 104.6L162.8 103.8L160.4 104.3L160.3 103.1L158.2 101.1L156.8 101.5L151.7 98.9L150.0 99.7L148.3 98.9L148.8 97.4L146.7 96.9L137.9 101.9L138.7 97.5L137.0 96.2L137.2 93.0L138.1 92.2L136.7 92.1L137.8 90.5L136.9 90.6L137.6 88.4L136.6 87.6L136.4 86.1L137.5 85.6L136.5 85.3L136.8 84.2L137.9 84.1L136.0 83.6L135.4 82.6Z",PI:"M138.5 77.5L139.3 73.6L138.3 71.0L140.8 64.9L144.5 63.5L147.5 60.4L149.1 60.1L150.3 60.8L152.7 60.1L153.3 58.3L152.1 56.9L152.0 54.8L153.5 52.7L152.6 48.0L154.9 44.2L156.3 44.2L157.5 43.0L158.1 40.8L160.4 41.7L160.0 43.9L160.8 47.1L161.6 47.7L160.8 51.2L162.3 52.7L163.2 59.9L165.0 60.6L164.1 63.5L163.3 63.9L164.2 65.8L163.9 67.2L158.0 72.5L155.7 72.9L153.4 74.4L150.3 72.6L148.9 73.5L148.5 74.5L149.3 76.4L147.2 79.3L145.0 79.3L143.4 80.8L141.3 79.8L140.2 76.7L138.5 77.5Z",CE:"M160.0 43.8L160.8 41.5L167.0 41.3L173.9 45.5L177.9 49.8L179.6 50.5L177.9 51.4L175.4 56.4L173.5 58.0L172.6 61.5L173.6 63.0L171.6 65.7L168.3 63.1L164.1 63.5L165.0 60.6L163.0 59.3L162.3 52.7L160.8 51.2L161.6 47.7L160.8 47.1L160.0 43.8Z",RN:"M173.5 58.1L175.4 56.4L177.9 51.4L179.7 51.0L182.4 52.2L188.1 52.6L190.5 59.1L185.9 59.1L183.8 58.1L183.3 60.7L182.3 61.5L181.7 60.3L179.8 60.7L178.6 60.2L180.1 56.9L177.5 57.6L175.6 59.2L173.5 58.1Z",AL:"M175.1 73.0L177.3 70.6L181.1 73.2L184.6 72.2L186.2 70.6L189.7 70.9L183.8 78.7L181.1 76.2L175.1 73.0Z",SE:"M175.1 80.1L177.1 79.6L177.4 77.8L176.2 75.8L176.2 73.9L181.1 76.2L183.8 78.6L181.8 79.7L178.5 83.8L176.3 83.0L175.1 80.1Z",DF:"M127.5 104.7L127.9 103.1L131.6 103.1L132.1 105.8L127.5 105.8L127.5 104.7Z",PE:"M160.3 69.9L163.9 67.2L164.2 65.8L163.3 63.9L164.1 63.5L168.3 63.1L171.0 65.8L172.8 64.6L175.8 65.6L179.8 62.9L181.0 63.9L179.2 66.3L180.0 66.3L180.9 67.9L183.6 65.6L188.0 64.7L188.1 63.8L190.0 63.5L191.3 64.6L189.7 70.9L186.2 70.6L182.8 73.0L181.1 73.2L177.3 70.6L175.1 73.0L173.8 70.5L173.1 71.3L169.6 69.1L167.2 70.5L166.9 71.6L165.5 71.6L165.1 73.1L163.7 73.7L163.0 73.6L163.6 72.1L162.4 70.5L160.3 69.9Z",MA:"M125.3 53.5L130.7 49.6L133.1 46.2L135.6 41.3L135.1 40.6L136.3 39.7L137.3 36.3L136.8 35.9L137.6 35.6L137.5 33.6L138.3 32.5L138.5 33.4L139.1 32.5L139.0 33.7L139.8 33.0L139.5 34.1L140.2 32.9L139.6 34.3L141.1 33.7L140.8 34.9L141.5 33.8L141.4 35.9L142.5 34.0L142.7 34.8L143.9 34.3L143.5 35.2L144.7 35.4L143.7 36.3L145.0 35.9L146.2 39.6L147.7 39.1L147.2 39.5L147.9 40.0L149.6 38.2L155.0 40.6L158.1 40.7L157.5 43.0L156.3 44.2L154.9 44.2L152.6 48.1L153.5 52.7L152.0 54.8L152.1 56.9L153.3 58.3L152.9 60.0L150.3 60.8L149.1 60.1L147.5 60.4L144.5 63.5L140.8 64.9L138.3 71.0L139.3 73.6L138.5 77.5L136.5 77.0L135.2 74.9L135.6 73.7L133.2 71.6L134.5 68.4L135.9 67.8L136.0 66.4L135.3 65.9L133.4 66.7L130.8 63.7L131.2 63.0L130.0 62.6L131.0 61.6L131.8 58.1L131.2 54.4L127.1 52.6L125.3 53.5Z",PA:"M77.2 21.4L79.1 21.2L79.9 19.6L81.4 20.1L81.5 19.3L83.6 19.1L84.7 17.7L91.1 18.4L91.4 17.4L90.3 16.3L91.0 15.0L93.8 15.6L95.6 14.7L96.8 16.6L96.9 18.7L99.0 18.9L100.0 20.1L103.1 21.3L103.2 22.9L104.6 24.1L104.3 25.5L105.4 28.1L107.4 30.3L107.8 32.5L109.4 33.4L111.3 32.6L111.4 31.3L113.6 28.0L116.2 26.5L117.3 24.5L118.4 24.0L119.0 25.8L120.9 25.6L122.2 27.3L124.4 28.5L126.9 28.6L126.6 29.8L128.8 30.8L130.2 30.0L131.3 31.1L131.3 30.3L132.0 30.3L132.7 31.2L133.7 30.8L133.9 31.7L134.2 31.0L134.8 31.9L135.3 31.3L135.1 32.2L136.3 31.6L136.3 32.6L137.4 31.8L137.0 33.1L138.0 32.4L137.6 35.6L136.8 36.0L137.3 36.3L137.0 37.9L136.3 38.3L136.3 39.7L135.1 40.6L135.6 41.3L133.1 46.2L130.7 49.6L125.3 53.5L128.2 54.8L127.4 55.5L127.7 56.4L125.7 59.9L123.1 61.3L122.3 64.3L123.4 65.5L123.1 67.3L119.1 72.8L118.3 75.4L87.3 73.3L85.3 71.0L83.4 70.2L83.1 67.5L79.2 60.1L88.7 39.2L90.5 37.3L87.7 38.2L85.4 35.8L81.7 34.2L81.4 32.8L80.7 33.4L79.4 32.4L77.3 29.1L77.2 21.4Z",SP:"M104.6 137.8L108.0 135.5L112.9 126.8L117.1 124.0L122.9 124.9L123.0 126.5L124.1 125.8L124.5 127.2L124.9 125.8L131.3 124.9L133.1 128.2L132.4 129.4L133.5 132.0L135.8 132.1L134.9 136.3L136.3 137.5L136.6 139.2L139.3 139.0L139.6 137.6L141.2 138.0L143.9 136.8L144.8 137.8L147.0 138.2L144.0 139.6L143.6 140.8L144.3 141.5L141.0 142.8L141.0 143.8L138.8 143.4L134.5 145.5L128.3 151.0L128.7 150.5L127.9 150.4L127.6 149.4L126.1 149.7L126.1 147.9L122.6 147.8L123.1 146.3L121.2 144.0L120.9 140.5L119.4 139.2L115.8 139.5L113.3 138.1L109.4 137.3L108.8 138.1L104.6 137.8Z",RJ:"M143.6 140.7L144.0 139.6L147.0 138.2L144.8 137.8L144.0 136.7L148.8 135.1L151.8 135.4L156.0 133.4L155.5 133.0L156.5 129.8L157.6 128.9L158.5 129.1L158.6 130.5L162.2 131.4L162.0 134.9L157.4 137.4L157.9 138.5L157.2 139.7L152.3 139.6L152.1 138.1L151.1 138.7L151.8 138.6L151.7 139.6L147.8 140.2L149.8 140.0L148.9 139.4L146.6 140.0L146.0 139.3L144.5 140.2L144.6 141.2L145.4 141.1L145.0 141.5L143.6 140.7Z",ES:"M157.8 128.8L158.0 126.7L160.2 126.0L162.2 122.4L161.9 120.0L160.8 119.4L162.4 119.3L161.9 117.5L161.1 117.4L161.5 116.2L163.1 116.0L162.4 115.2L164.3 114.8L168.2 116.9L167.6 123.3L166.5 124.1L164.7 128.2L163.1 129.3L162.2 131.4L158.6 130.5L158.6 129.3L157.8 128.8Z",SC:"M101.2 160.1L102.0 159.0L102.1 155.6L112.2 157.2L112.7 157.8L113.5 157.4L113.5 155.9L115.9 155.6L116.6 154.4L117.8 155.0L119.6 154.4L121.5 155.5L123.3 154.4L125.8 154.1L126.5 155.4L125.6 157.6L126.0 159.8L126.6 159.9L125.9 160.5L125.3 166.6L120.7 170.6L118.6 170.2L119.5 169.6L119.7 167.6L120.8 167.1L120.5 166.4L116.4 166.0L114.2 163.3L109.1 160.6L105.3 160.3L105.0 159.6L101.2 160.1Z",PB:"M172.6 61.1L173.6 58.4L175.6 59.2L179.8 56.8L180.2 57.4L178.6 60.2L179.8 60.7L181.7 60.3L182.3 61.5L183.3 60.7L183.8 58.1L185.9 59.1L190.5 59.1L191.3 63.9L188.0 63.8L188.0 64.7L183.6 65.6L180.9 67.9L180.0 66.3L179.2 66.3L180.8 63.5L179.3 63.0L175.8 65.6L174.5 64.9L173.4 65.3L172.8 64.6L173.6 63.0L172.6 61.1Z"};
const BR_CEN={"RO":[56.5,80.3],"AC":[23.2,71.9],"AM":[48.6,45.8],"RR":[63.3,18.5],"AP":[108.1,19.6],"TO":[127.8,72.9],"MT":[91.3,89.4],"GO":[121.4,105.3],"MS":[97.9,128.1],"MG":[140.9,118.2],"PR":[113.1,147.6],"RS":[101.9,175.9],"BA":[157.4,93.1],"PI":[151.7,60.8],"CE":[169.8,53.5],"RN":[182,56.3],"AL":[182.4,74.7],"SE":[179.5,78.9],"DF":[129.8,104.5],"PE":[175.8,68.3],"MA":[141.7,55],"PA":[107.6,45.1],"SP":[125.8,137.5],"RJ":[152.9,135.2],"ES":[163,123.1],"SC":[113.9,162.4],"PB":[182,62.4]};
const BR_TAM={"RO":[33.3,28],"AC":[34.9,19.5],"AM":[83.9,58.9],"RR":[27.9,33.3],"AP":[23.5,27.7],"TO":[23.9,40.5],"MT":[54,52.2],"GO":[34.7,34.6],"MS":[34.3,33.7],"MG":[52.8,42.1],"PR":[31.2,20.5],"RS":[37.7,32.6],"BA":[43.9,47.9],"PI":[26.7,40],"CE":[19.6,24.4],"RN":[17,10.5],"AL":[14.6,8.1],"SE":[8.7,9.9],"DF":[4.6,2.7],"PE":[31,10.8],"MA":[32.8,45],"PA":[60.8,60.7],"SP":[42.4,27],"RJ":[18.6,12.6],"ES":[10.4,16.6],"SC":[25.4,16.5],"PB":[18.7,11.1]};
function corMapa(t){            // 0 = pouca venda (apagado) · 1 = muita (forte)
  if(!(t>0)) return '#1b2340';
  const a=[30,58,95], b=[56,189,248];
  const c=a.map((v,i)=>Math.round(v+(b[i]-v)*Math.pow(t,0.55)));
  return 'rgb('+c[0]+','+c[1]+','+c[2]+')';
}
function renderMapaUF(porUF){
  const el=$('ufMapa'); if(!el) return;
  const tot=Object.values(porUF).reduce((a,c)=>a+(c.ped||0),0)||1;
  const max=Math.max(1,...Object.values(porUF).map(c=>c.ped||0));
  const COL_X=228;              // coluna dos rótulos que não cabem dentro
  const comVenda=Object.keys(BR_UF).filter(uf=>(porUF[uf]&&porUF[uf].ped)>0)
                   .sort((a,b)=>porUF[b].ped-porUF[a].ped);   // quem vende mais escolhe lugar primeiro
  const postos=[], dentroList=[], foraList=[];
  for(const uf of comVenda){
    const [w,h]=BR_TAM[uf]||[0,0], [cx,cy]=BR_CEN[uf]||[0,0];
    const cabe = w>=17 && h>=17;                              // espaço pra sigla + número
    const livre = !postos.some(p=>Math.abs(p[0]-cx)<19 && Math.abs(p[1]-cy)<17);   // não encosta em outro
    if(cabe && livre){ postos.push([cx,cy]); dentroList.push(uf); }
    else foraList.push(uf);
  }
  // rótulos de fora: empilhados à direita, na altura do estado, sem se sobrepor
  foraList.sort((a,b)=>(BR_CEN[a][1])-(BR_CEN[b][1]));
  let ultimo=-99; const posFora={};
  for(const uf of foraList){ const y=Math.max(BR_CEN[uf][1], ultimo+10); posFora[uf]=Math.min(y,188); ultimo=posFora[uf]; }

  let formas='', linhas='', txtDentro='', txtFora='';
  for(const uf of Object.keys(BR_UF)){
    const c=porUF[uf], ped=c?c.ped:0, pctn=ped/tot*100;
    const pct=pctn>=1?Math.round(pctn)+'%':(pctn>0?pctn.toFixed(1).replace('.',',')+'%':'0%');
    formas+='<path d="'+BR_UF[uf]+'" fill="'+corMapa(ped/max)+'" stroke="#0b1020" stroke-width="0.5">'+
            '<title>'+esc(uf+(ped?(': '+N(ped)+' pedido(s) · '+pct+(c.fat?(' · '+BRL(c.fat)):'')):': sem vendas'))+'</title></path>';
  }
  for(const uf of dentroList){
    const [cx,cy]=BR_CEN[uf], ped=porUF[uf].ped;
    const cor = (ped/max)>0.45 ? '#ffffff' : '#dbeafe';
    txtDentro+='<text x="'+cx+'" y="'+(cy-1)+'" fill="'+cor+'" font-size="7.5" font-weight="800" text-anchor="middle">'+uf+'</text>'+
               '<text x="'+cx+'" y="'+(cy+6.5)+'" fill="'+cor+'" font-size="6.8" font-weight="700" text-anchor="middle">'+N(ped)+'</text>';
  }
  for(const uf of foraList){
    const [cx,cy]=BR_CEN[uf], y=posFora[uf], ped=porUF[uf].ped;
    linhas+='<path d="M'+cx+' '+cy+'L'+(COL_X-10)+' '+y+'L'+(COL_X-2.5)+' '+y+'" fill="none" stroke="#64748b" stroke-width="0.4"/>'+
            '<circle cx="'+cx+'" cy="'+cy+'" r="0.9" fill="#94a3b8"/>';
    txtFora+='<text x="'+COL_X+'" y="'+(y+2.2)+'" font-size="6.5" font-weight="800" fill="#dbeafe">'+uf+
             ' <tspan fill="#94a3b8" font-weight="600">'+N(ped)+'</tspan></text>';
  }
  el.innerHTML='<svg viewBox="0 0 262 194" style="width:100%;max-width:600px;height:auto;display:block;margin:0 auto">'+
      formas+linhas+txtDentro+txtFora+'</svg>'+
    '<div style="display:flex;align-items:center;gap:6px;margin-top:6px;font-size:10px;color:var(--mut)">'+
      '<span>menos</span><div style="width:100px;height:9px;border-radius:5px;background:linear-gradient(90deg,#1e3a5f,#2a6fa8,#38bdf8)"></div><span>mais vendas</span>'+
      '<span style="margin-left:auto">nº de pedidos \u00b7 passe o mouse p/ % e faturamento</span></div>';
}
function renderProjecao(){
  const _qP = document.getElementById('qProj');
  const achados = topSkus14().filter(x=>casaBusca(_qP?_qP.value:'', x.sku, (SKUINFO[x.sku]&&SKUINFO[x.sku].nome)||x.desc||''));
  const base = achados.slice(0, PROJ_TOP);   /* 13/12 (6.3): o corte DEPOIS da busca */
  pedirSkuInfoDaProjecao(base);
  _projBase = [];   // guardado pro Excel (as linhas, com as contas, logo abaixo)
  if(!base.length){ $('tProj').innerHTML='<tr><td class="dim" style="padding:14px">'+((_qP&&_qP.value)?'nenhum SKU com esse filtro':('sem vendas nos últimos '+projDias+' dias'))+'</td></tr>'; return; }
  const linhas = base.map(t=>{
    const info = SKUINFO[t.sku]||{};
    const md = t.qtd/projDias;
    const saldo = (info.saldo!=null && isFinite(Number(info.saldo))) ? Number(info.saldo) : null;
    const diasR = (saldo!=null && md>0) ? saldo/md : null;
    const compra = (saldo!=null) ? Math.max(0, Math.ceil(md*30 - saldo)) : null;
    const precoMed = (t.qtdV>0) ? t.fat/t.qtdV : null;
    const custo = (info.custo!=null && isFinite(Number(info.custo))) ? Number(info.custo) : null;
    const mUn = (precoMed!=null && precoMed>0 && custo!=null) ? precoMed - custo : null;
    const mgPct = (mUn!=null && precoMed>0) ? Math.round(mUn/precoMed*100) : null;
    return { ...t, qtd14:t.qtd, md, saldo, diasR, compra, custo, mUn, mgPct };
  });
  linhas.sort((a,b)=>cmpNull(a[sortProj.col], b[sortProj.col], sortProj.dir));
  /* 13/12: o Excel leva as LINHAS da tabela (na ordem dela). Antes levava a linha crua do ritmo, sem as contas — as colunas de
     vendas, média por dia, dias de cobertura e margem % saíam em branco */
  _projBase = linhas;
  let margemTot=0, margemCob=0;
  const AJUDA_PROJ = {
    qtd14:'quantas unidades sa\u00edram no per\u00edodo do ritmo escolhido a\u00ed em cima',
    md:'m\u00e9dia de unidades por dia no mesmo per\u00edodo \u2014 \u00e9 a base de tudo aqui',
    saldo:'saldo em estoque hoje, direto do Bling',
    diasR:'em quantos dias o estoque acaba se continuar vendendo nesse ritmo',
    comprar:'quanto comprar pra ter 30 dias de estoque \u2014 j\u00e1 descontando o que voc\u00ea tem',
    custo:'custo unit\u00e1rio cadastrado no Bling',
    mgUn:'quanto sobra por unidade vendida: pre\u00e7o \u2212 custo \u2212 imposto \u2212 comiss\u00e3o'
  };
  const th=(col,lbl)=>'<th class="num sort" title="'+esc(AJUDA_PROJ[col]||'')+'" onclick="setSortProj(\''+col+'\')">'+lbl+seta(sortProj,col)+'</th>';
  $('tProj').innerHTML = '<tr><th title="código do produto no Bling">SKU</th>'+th('qtd14','Vendas '+projDias+'d')+th('md','média/dia')+th('saldo','Saldo')+th('diasR','Acaba em')+th('compra','Comprar p/ 30d')+th('custo','Custo')+th('mUn','Margem un.')+'</tr>'+
    linhas.map(t=>{
      if(t.mUn!=null){ margemTot += t.mUn*t.qtdV; margemCob++; }
      const stt = t.diasR==null ? '<span class="dim">—</span>'
        : t.diasR<7 ? '<span class="st b">'+t.diasR.toFixed(0)+' dias</span>'
        : t.diasR<15 ? '<span class="st w">'+t.diasR.toFixed(0)+' dias</span>'
        : '<span class="st ok">'+(t.diasR>=99?'99+':t.diasR.toFixed(0))+' dias</span>';
      return '<tr><td><div class="sku">'+esc(t.sku)+'</div><div class="desc">'+esc(t.desc)+'</div></td>'+
      '<td class="num">'+N(t.qtd)+'</td><td class="num dim">'+t.md.toFixed(1)+'</td>'+
      '<td class="num">'+(t.saldo!=null?N(t.saldo):'<span class="dim">?</span>')+'</td>'+
      '<td class="num">'+stt+'</td>'+
      '<td class="num">'+(t.compra!=null?(t.compra?'<b>'+N(t.compra)+'</b>':'<span class="ok">ok</span>'):'<span class="dim">—</span>')+'</td>'+
      '<td class="num">'+(t.custo!=null?BRL(t.custo):'<span class="dim">—</span>')+'</td>'+
      '<td class="num '+(t.mUn!=null?(t.mUn>0?'ok':'bad'):'dim')+'">'+(t.mUn!=null?BRL(t.mUn):'—')+'</td></tr>';
    }).join('') +
    /* 13/12 (6.3): o que a busca achou além dos mostrados é dito */
    (achados.length > base.length ? '<tr><td class="dim" colspan="8" style="padding:8px">mostrando '+N(base.length)+' de '+N(achados.length)+' — a busca procura em todos</td></tr>' : '');
  if(skuInfoCarregado){
    const cob = Math.round(margemCob/linhas.length*100);
    const k = $('kMargem');
    if(k) k.innerHTML = '<span class="ic">📊</span><div class="l">Margem bruta 14d (top 40)</div>'+
      '<div class="v '+(margemTot>=0?'ok':'bad')+'">'+BRL(margemTot)+'</div>'+
      '<div class="s">'+cob+'% dos SKUs com custo no Bling</div>';
    $('projAviso').innerHTML = (cob<100)?'<div class="aviso">⚠️ '+(linhas.length-margemCob)+' SKU(s) sem custo cadastrado no Bling (campo fornecedor) — margem parcial. Cadastre lá, ou me peça a importação por planilha.</div>':'';
  }
}

