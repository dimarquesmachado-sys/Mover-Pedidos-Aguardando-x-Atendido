/* 29/12/2026 (Codex A343) — PEÇA DA TELA DE VENDAS (dashboard.html): as configurações (alíquotas, taxas, frete do Magalu, motoboy do Flex), os avisos delas e os gráficos do topo.
   Ninguém a carrega sozinha: tela-em-pecas.js (pelo lib/checkout/dashboard-modelo) põe este texto no lugar do marcador dela, dentro da mesma tela. */
/* ── 01/01/2027 — O LUCRO PRESUMIDO (o dono: "o dashboard da girassol não é um a alíquota única agora, é lucro presumido. veja o DRE") ──
   No mês em que a empresa está no Presumido não há UMA alíquota: cada venda desconta o imposto do estado do cliente. O servidor manda pronto o % de cada estado
   (/config-fiscal › presumido, de lib/checkout/imposto-da-venda, que lê a Configuração do DRE), em trechos que valem de `de` em diante; antes do 1º, a alíquota do mês. */
function trechoPresumido(dia){
  let p = null; for(const x of (CFG.presumido||[])) if(x.de <= dia) p = x;
  return p && p.regime === 'presumido' ? p : null;
}
/* quanto da venda é imposto → { pct, pres:false } | { pct, pres:true, uf (null: sem o estado, usou o de SP), partes } | { pct:null, pres:true, motivo } */
/* 02/01/2027 — a venda com IPI na nota vem pronta do servidor, pelo número do pedido (/config-fiscal › ipi_das_vendas) ou, na busca do histórico, com a própria venda (`pronto`).
   Sem IPI, a nota ainda diz o estado (só a sigla), pra venda que não tem o dela: a mesma conta do histórico */
function impostoDe(dia, uf, pedido, pronto){
  const p = trechoPresumido(dia); if(!p) return { pct: aliqDe(dia.slice(0,7)), pres: false };
  const nota = pedido != null && p.ipi && p.estados ? (CFG.ipi_das_vendas||{})[String(pedido)] : null;
  let x = pronto || null; if(!x && Array.isArray(nota)) for(const y of nota) if(y.de <= dia) x = y;
  if(x) return { pct: x.pct, pres: true, uf: x.uf||null, partes: x };
  const doEstado = String(uf||'').trim().toUpperCase(), u = p.estados && p.estados[doEstado] ? doEstado : typeof nota === 'string' ? nota : doEstado, sabe = !!(p.estados && p.estados[u]), e = p.estados ? p.estados[sabe ? u : 'SP'] : null;
  return e && e.pct != null ? { pct: e.pct, pres: true, uf: sabe ? u : null, partes: e } : { pct: null, pres: true, uf: sabe ? u : null, motivo: (e || p).motivo || 'falta a configuração do DRE' };
}
const pctBR = v => (Math.round(v*100)/100).toString().replace('.',',')+'%';
/* de onde saiu o imposto de UMA venda ('' fora do Presumido) */
function textoPresumido(i){
  if(!i.pres) return '';
  if(i.pct == null) return '<span class="warn">(Lucro Presumido: '+esc(i.motivo)+')</span> ';
  const q = i.partes, l = ['ICMS e DIFAL '+pctBR(q.icms)]; if(q.fcp) l.push('FCP '+pctBR(q.fcp)); if(q.pis_cofins) l.push('PIS e Cofins '+pctBR(q.pis_cofins)); if(q.cbs_ibs) l.push('CBS e IBS '+pctBR(q.cbs_ibs)); if(q.ipi) l.push('IPI '+pctBR(q.ipi));
  return '('+pctBR(i.pct)+' · '+(i.uf || '<span class="warn">ainda sem o estado: conta com o de SP</span>')+') <span class="mut" style="font-size:11px">'+l.join(' · ')+'</span> ';
}
/* o regime do período na tela: 'simples' | 'presumido' | 'misto' */
function regimeDoPeriodo(de, ate){
  const l = CFG.presumido || [], tem = l.some((x, n) => x.regime === 'presumido' && x.de <= ate && (!l[n+1] || l[n+1].de > de));
  return !tem ? 'simples' : trechoPresumido(de) && trechoPresumido(ate) && !l.some(x => x.regime === 'simples' && x.de > de && x.de <= ate) ? 'presumido' : 'misto';
}
function subtituloImposto(de, ate, usaHist, MC, fat){
  const r = regimeDoPeriodo(de, ate);
  if(r === 'simples') return MC.imp>0&&fat>0?('Simples · '+(Math.round(MC.imp/fat*10000)/100).toString().replace('.',',')+'% do faturamento'):'Simples nacional';
  const i = usaHist ? Number(HIST.totais.imposto)||0 : MC.imp, f = usaHist ? Number(HIST.totais.faturamento)||0 : fat;
  return (r === 'misto' ? 'Simples e Lucro Presumido' : 'Lucro Presumido')+(i>0&&f>0 ? ' · '+pctBR(i/f*100)+' do faturamento' : '');
}
function avisoPresumido(de, ate, usaHist, MC){
  if(regimeDoPeriodo(de, ate) === 'simples') return '';
  const n = usaHist ? Number(HIST.totais.imposto_sem_o_estado)||0 : MC.semEstado;
  const ruim = usaHist ? Array.from(new Set(Object.values(HIST.aliquotas_usadas||{}).map(x => x && x.motivo).filter(Boolean))) : MC.impMotivo;
  return '<b>Lucro Presumido:</b> cada venda desconta o imposto do estado do cliente (ICMS, DIFAL, FCP, PIS e Cofins), com os percentuais do DRE.'+
    (n ? '<br>'+N(n)+(n===1?' pedido ainda está':' pedidos ainda estão')+' sem o estado: a conta usa o de SP e se acerta quando ele chega.' : '')+
    (ruim.length ? '<br><span class="warn">Sem a conta: '+ruim.map(esc).join(' · ')+'.</span>' : '')+
    ((trechoPresumido(ate)||{}).ipi || (trechoPresumido(de)||{}).ipi ? '<br>O IPI é o da nota de cada venda, que o sistema lê no Bling toda noite: a venda de hoje ganha o dela amanhã.'+
      (usaHist && Number(HIST.totais.imposto_sem_a_nota) ? ' '+N(HIST.totais.imposto_sem_a_nota)+(Number(HIST.totais.imposto_sem_a_nota)===1?' pedido ainda está':' pedidos ainda estão')+' sem a nota: se tiver IPI, ele ainda não foi descontado.' : '') : '')+
    '<br>Não entram aqui: IRPJ e CSLL (estão no DRE), ST (só a nota diz) e o crédito do ICMS da importação.';
}
/* a ⚙️ no Presumido: o % de cada estado, de onde vem e quando muda */
function quadroPresumido(){
  const hoje = hojeSP(), p = trechoPresumido(hoje), l = CFG.presumido || [], vem = l.find(x => x.de > hoje), q = p || (vem && vem.regime === 'presumido' ? vem : null); if(!q) return '';
  const dre = '<a href="'+MOD+'/dre-configuracao">Configuração do DRE</a>', desde = l.find(x => x.regime === 'presumido').de;
  let h = '<div style="font-size:12px;color:var(--mut);margin-bottom:6px;line-height:1.5">🏛 <b style="color:var(--tx)">Lucro Presumido desde '+rotuloMes(desde)+'.</b> Não há uma alíquota do mês: cada venda desconta o imposto do estado do cliente. Os percentuais são os da '+dre+': mudou lá, muda aqui.</div>';
  if(!q.estados) return h+'<div class="aviso" style="margin:8px 0">⚠️ Sem a conta do imposto: '+esc(q.motivo||'')+'.</div>';
  const ufs = Object.keys(q.estados), com = k => ufs.some(u => q.estados[u][k] > 0), cols = [['icms','ICMS e DIFAL'],['fcp','FCP'],['pis_cofins','PIS e Cofins'],['cbs_ibs','CBS e IBS']].filter(c => com(c[0]));
  ufs.sort((a,b) => (q.estados[b].pct||0)-(q.estados[a].pct||0) || (a<b?-1:1));
  const val = ufs.map(u => q.estados[u].pct).filter(v => v != null);
  h += '<details style="font-size:12px"><summary style="cursor:pointer;color:var(--mut)">o imposto de cada estado: de '+pctBR(Math.min.apply(null,val))+' a '+pctBR(Math.max.apply(null,val))+' da venda'+(q.estados.SP.pct!=null?' (SP: '+pctBR(q.estados.SP.pct)+')':'')+'</summary>'+
    '<table id="tPresumido" style="margin-top:6px;max-width:560px"><thead><tr><th>Estado</th>'+cols.map(c => '<th class="num">'+c[1]+'</th>').join('')+'<th class="num">Total</th></tr></thead><tbody>'+
    ufs.map(u => { const e = q.estados[u]; return '<tr><td><b>'+u+'</b></td>'+(e.pct==null ? '<td colspan="'+(cols.length+1)+'" class="warn">'+esc(e.motivo)+'</td>' : cols.map(c => '<td class="num">'+(e[c[0]] ? pctBR(e[c[0]]) : '<span class="dim">—</span>')+'</td>').join('')+'<td class="num"><b>'+pctBR(e.pct)+'</b></td>')+'</tr>'; }).join('')+
    '</tbody></table></details>';
  return h+'<div style="font-size:11.5px;color:var(--mut);margin:6px 0 2px;line-height:1.5">'+((p||vem).ipi ? 'O IPI é somado venda a venda, pela nota. ' : '')+'Não entram aqui: IRPJ e CSLL (estão no DRE), ST (só a nota diz) e o crédito do ICMS da importação.'+(p && vem ? ' Os percentuais mudam em '+dBR(vem.de)+'.' : '')+'</div>';
}
// ── 05/08 (d190): AVISO DE ALIQUOTA HERDADA, com CIENCIA registrada ────────────
// A heranca do d189 evita o imposto ZERO, mas heranca silenciosa vira erro silencioso.
// Entao o painel avisa NO TOPO, em vermelho, e so para de avisar quando o Diego (a) preenche
// a aliquota do mes ou (b) da CIENCIA — que fica gravada no servidor com quem e quando.
// Se o mes de origem mudar, a ciencia daquele mes deixa de valer e o aviso volta sozinho.
const NM_MES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const rotuloMes = m => NM_MES[Number(String(m).slice(5,7))-1] + '/' + String(m).slice(2,4);
function herdadasPendentes(){
  const out = [];
  for (const par of _aliqHerdadas) {
    const [mes, de] = par.split('\u2190');
    const ci = (CFG.ciencia_aliq || {})[mes];
    if (!ci || ci.de !== de) out.push({ mes, de });
  }
  return out;
}
function renderAvisoAliq(){
  const box = $('avisoAliq'); if (!box) return;
  const pend = herdadasPendentes();
  if (!pend.length) { box.innerHTML = ''; return; }
  const lista = pend.map(p => '<b>'+rotuloMes(p.mes)+'</b> usando a de <b>'+rotuloMes(p.de)+'</b> ('+_aliqBruta(p.de)+'%)').join(' \u00b7 ');
  box.innerHTML =
    '<div style="border:1px solid #ef444488;background:#7f1d1d33;border-radius:10px;padding:12px 14px;margin:0 0 12px">'+
      '<div style="font-weight:800;color:#fca5a5;margin-bottom:4px">\u26a0\ufe0f Al\u00edquota do Simples n\u00e3o confirmada</div>'+
      '<div style="font-size:13px;color:#e7ecf6;line-height:1.5">'+lista+'.<br>'+
        'Esse m\u00eas n\u00e3o tem al\u00edquota pr\u00f3pria salva. Estou herdando a do m\u00eas anterior para <b>n\u00e3o calcular imposto zero</b> \u2014 '+
        'mas o valor pode estar errado, e o imposto entra na M.C. de todas as vendas do per\u00edodo. '+
        '<b>Confirme a al\u00edquota certa</b> ou d\u00ea ci\u00eancia de que sabe que est\u00e1 aproximada.</div>'+
      '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">'+
        '<button onclick="irParaCfg()">\u2699\ufe0f Preencher agora</button>'+
        '<button onclick="darCienciaAliq()" style="background:#334155">\u2713 Estou ciente, seguir com a herdada</button>'+
      '</div>'+
      '<div id="avisoAliqMsg" style="font-size:12px;color:var(--mut);margin-top:6px"></div>'+
    '</div>';
}
/* 25/12/2026 — a APURAÇÃO do Magalu (o dono: "suba um botão, a gente clica, vai pra esse site da reputação Magalu, e já pega lá"): do dia 21 em diante falta ler a do mês,
   que diz o desconto do frete do mês seguinte. O botão abre a página; a Toolbox lê e guarda; ao voltar pra cá, o aviso some. Se o cobrado não bate com o lido, avisa. */
const MAG_NIVEL_TXT = n => n === 'sem' ? 'sem desconto no frete' : n + '% de desconto no frete';
let MAG_AP = null, MAG_AP_EM = 0, MAG_ABRIU = false;
async function renderAvisoMagalu(){
  const box = $('avisoMagalu'); if (!box) return;
  if (Date.now() - MAG_AP_EM > 60000) { MAG_AP_EM = Date.now(); try { const r = await fetch(MOD+'/magalu-apuracao',{credentials:'same-origin'}); const d = await r.json(); MAG_AP = r.ok && d && d.ok ? d : null; } catch(e) { MAG_AP = null; } }
  const alvo = $('avisoMagalu'), d = MAG_AP; if (!alvo) return;
  const l = [];   /* os dois avisos são independentes: o que não bate neste mês não some porque falta ler a apuração nova (Codex #1950) */
  if (d && d.usa && d.falta) l.push('<b>Magalu:</b> falta saber o desconto de frete de '+rotuloMes((d.proxima||d.atual).mes)+' (o Magalu decide todo dia 21). Toque no botão com a conta desta empresa aberta no Magalu: a Toolbox lê a página sozinha e este aviso some.'+(MAG_ABRIU?'<br><b>Abriu a página e o aviso continua?</b> O navegador ainda não deixou a Toolbox ler o Magalu: com a página dele aberta, clique uma vez no ícone da Toolbox. Pra valer sempre, abra a Central da Toolbox e clique em "Atualizar e validar tudo".':''));
  if (d && d.usa && d.atual.confere === false) l.push('<b>Magalu, '+rotuloMes(d.atual.mes)+':</b> a página de reputação diz '+MAG_NIVEL_TXT(d.atual.lida.desconto)+', mas nas vendas deste mês ele está cobrando '+(d.atual.cobrado==='sem'?'sem desconto':'com '+d.atual.cobrado+'%')+'. As contas usam o que ele cobrou; vale reclamar no Magalu.');
  alvo.innerHTML = l.length ? '<div style="border:1px solid #f59e0b66;background:#78350f33;border-radius:8px;padding:8px 12px;margin:0 0 12px;display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center;font-size:13px"><span style="flex:1 1 320px">'+l.join('<br>')+'</span><a href="'+esc(d.url)+'" target="_blank" rel="noopener" onclick="MAG_AP_EM=0;MAG_ABRIU=true" style="font-weight:700;color:#fbbf24;border:1px solid #f59e0b;border-radius:6px;padding:4px 10px;text-decoration:none">Abrir a reputação do Magalu</a></div>' : '';
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && MAG_AP && (MAG_AP.falta || MAG_AP_EM === 0)) { MAG_AP_EM = 0; renderAvisoMagalu(); } });
function irParaCfg(){ try{ const el=$('secCfg')||document.querySelector('[id^=secCfg]'); if(el) el.scrollIntoView({behavior:'smooth',block:'start'}); }catch(e){} }
async function darCienciaAliq(){
  const pend = herdadasPendentes(); if (!pend.length) return;
  const msg = $('avisoAliqMsg'); if (msg) msg.textContent = 'registrando\u2026';
  const corpo = {}; pend.forEach(p => { corpo[p.mes] = p.de; });
  try{
    const r = await fetch(MOD+'/config-fiscal',{method:'POST',credentials:'same-origin',
      headers:{'Content-Type':'application/json'}, body: JSON.stringify({ ciencia_aliq: corpo })});
    const d = await r.json();
    if (d && d.ok) { CFG.ciencia_aliq = (d.config && d.config.ciencia_aliq) || CFG.ciencia_aliq; renderAvisoAliq(); }
    else if (msg) msg.textContent = 'n\u00e3o consegui registrar \u2014 tente de novo';
  }catch(e){ if (msg) msg.textContent = 'n\u00e3o consegui registrar \u2014 ' + e.message; }
}

function desenharCharts(labels, sPed, sFat){
  // ── 26/12: o Chart.js é servido por nós (public/comum): código de fora não roda mais na sessão do admin.
  // ── 05/08 (d188): ele vinha de CDN externo (cdnjs, no topo do arquivo). Se ele
  // NAO carregar — CDN fora do ar, rede do lugar bloqueando, bloqueador de anuncio — o
  // `new Chart` estourava AQUI e derrubava o resto do render(): Por Canal, Vendas por
  // Estado, Projecao, config, ANALISE DE VENDAS, Previsao e Plano de Compra ficavam em
  // branco, sem mensagem nenhuma. Parecia que os dados tinham sumido.
  // Agora o grafico falha sozinho, avisa, e o painel inteiro segue de pe.
  if (typeof Chart === 'undefined') {
    ['cPed','cFat'].forEach(id=>{
      const c = $(id);
      if (c && c.parentNode) c.parentNode.innerHTML =
        '<div class="nota">\ud83d\udcc9 nao consegui carregar a biblioteca de graficos (Chart.js, vem de CDN externo). '+
        'S\u00f3 os dois gr\u00e1ficos ficam de fora \u2014 todos os n\u00fameros do painel continuam normais.</div>';
    });
    return;
  }
  if(!window.Chart){
    const c1=$('cPed'); if(c1&&c1.parentElement) c1.parentElement.innerHTML='<div class="dim" style="padding:30px;text-align:center">gráfico indisponível (CDN bloqueado)</div>';
    return;
  }
  const gopts = (fmt) => ({
    responsive:true, maintainAspectRatio:false,
    plugins:{ legend:{display:false},
      tooltip:{backgroundColor:'#0d1326',borderColor:'#2d3a5e',borderWidth:1,titleColor:'#e7ecf6',bodyColor:'#8b96b3',
               callbacks:{ label: ctx => fmt(ctx.parsed.y) } } },
    scales:{ x:{ grid:{color:'#ffffff08'}, ticks:{color:'#5a6485',font:{size:10},maxRotation:0,autoSkip:true} },
             y:{ grid:{color:'#ffffff0a'}, ticks:{color:'#5a6485',font:{size:10}, callback:v=>fmt(v)}, beginAtZero:true } }
  });
  if(chPed) chPed.destroy();
  chPed = new Chart($('cPed'), { type:'bar',
    data:{ labels, datasets:[{ data:sPed, backgroundColor:'#6366f1cc', hoverBackgroundColor:'#818cf8', borderRadius:5, maxBarThickness:26 }] },
    options: gopts(v=>N(v)+' ped.') });
  if(chFat) chFat.destroy();
  chFat = new Chart($('cFat'), { type:'line',
    data:{ labels, datasets:[{ data:sFat, borderColor:'#22c55e', backgroundColor:'#22c55e22', fill:true, tension:.35,
                               pointRadius:2.5, pointBackgroundColor:'#22c55e', borderWidth:2 }] },
    options: gopts(v=>BRLk(Number(v))) });
}

// ── ⚙️ config fiscal ────────────────────────────────────────────────────────
function mesesAno(){   /* (o mês do Lucro Presumido não tem alíquota a digitar) */
  const y = hojeSP().slice(0,4);
  return Array.from({length:12},(_,i)=> y+'-'+String(i+1).padStart(2,'0')).filter(m => !trechoPresumido(m+'-01'));
}
function renderCfg(){
  const box=$('cfgBox'); if(!box) return;
  const NOMEC={ml:'Mercado Livre',shopee:'Shopee',magalu:'Magalu',amazon:'Amazon',tiktok:'TikTok',madeira:'MadeiraMadeira',leroy:'Leroy',outro:'Outro'};
  const anoAtual = hojeSP().slice(0,4);
  const APURADAS = new Set(CFG.apuradas || []);
  /* 18/09 — o aviso que faz do ⚙️ a lista de pendências do dia 20: meses COM valor salvo
     que ainda NÃO foram marcados como apurados. Mês sem valor não entra — não há o que
     trocar nele. */
  /* 22/09 (Codex P2) — A LISTA VARRIA SÓ O QUE ESTAVA SALVO, e deixava de fora justamente os
         meses que mais precisam aparecer: os que calculam imposto com a ESTIMATIVA DE FÁBRICA e
         ninguém sobrepôs. Na Girassol a tabela tem 15% de palpite em ago-dez; sem sobreposição,
         a lista do dia 20 mostrava "nenhuma pendência" enquanto cinco meses rodavam com chute.
         Agora a varredura é por MÊS EFETIVO: quem manda no cálculo é o salvo, se houver, senão o
         de fábrica — e cada um tem a própria lista de apurados (a do dono e a do código). */
      const _mesesComValor = new Set([
        ...Object.keys(CFG.aliquotas || {}).filter(mm => Number(CFG.aliquotas[mm]) > 0),
        ...Object.keys(typeof DEFAULT_ALIQ !== 'undefined' ? DEFAULT_ALIQ : {}),
      ]);
      const _apuradosFabrica = new Set(CFG.apuradosFabrica || []);
      /* mês que ainda não fechou não é pendência: não há apuração a cobrar de quem não terminou */
      const _mesCorrente = (typeof hojeSP === 'function' ? hojeSP() : new Date().toISOString()).slice(0, 7);
      window._aliqEstimadas = [..._mesesComValor].filter(mm => {
        if (mm >= _mesCorrente || trechoPresumido(mm+'-01')) return false;
        const temSalvo = Number((CFG.aliquotas || {})[mm]) > 0;
        return temSalvo ? !APURADAS.has(mm) : !_apuradosFabrica.has(mm);
      }).sort();
  /* 22/09 (Codex P2) — o formulário só desenha os 12 meses do ano CORRENTE, mas o scan acima
     olha todos os anos guardados (o backend agora preserva apurados de anos anteriores). Um
     dezembro pendente virava aviso permanente sem checkbox nenhum pra resolver — o dono não
     tinha como marcar apurada uma estimativa de um ano que a tela não desenha mais. Os meses de
     fora do ano corrente ganham um checkbox avulso no próprio aviso, abaixo. */
  const estimadasAno = window._aliqEstimadas.filter(mm => mm.slice(0,4) === anoAtual);
  const estimadasForaAno = window._aliqEstimadas.filter(mm => mm.slice(0,4) !== anoAtual);
  const _mesesCfg = mesesAno();
  box.innerHTML = quadroPresumido()+
    (_mesesCfg.length ? '<div style="font-size:12px;color:var(--mut);margin-bottom:6px">📅 Alíquota do Simples por mês (%) — '+(_mesesCfg.length===12?'os 12 meses':'os meses')+' de '+anoAtual+' · valores em cinza = de fábrica (edite e salve p/ sobrepor; o cálculo recalcula sozinho)</div>' : '')+
    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px 18px">'+ _mesesCfg.map(m=>{
      const NM=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'][Number(m.slice(5,7))-1];
      /* 29/10 (veio da tela velha da GOOD — 18/09, o dono viu set-dez com "0" no campo como se fosse alíquota zero):
         ZERO NÃO É ALÍQUOTA. O backend trata 0 como campo em branco e ignora no cálculo; a tela mostrava o 0 (e o mês
         saía do cinza de fábrica) — tela dizendo uma coisa e imposto seguindo outra. Zero salvo conta como não salvo. */
      const salvo = (CFG.aliquotas[m]!=null && Number(CFG.aliquotas[m])>0) ? CFG.aliquotas[m] : null, padrao = (typeof DEFAULT_ALIQ!=='undefined' && DEFAULT_ALIQ[m]!=null)? DEFAULT_ALIQ[m] : null;
      const val = salvo!=null? salvo : (padrao!=null? padrao : '');
      /* Codex (P1): campo já salvo (não cinza) cujo valor bate exatamente com o de fábrica
         atual pode ser sobra do bug antigo — a versão anterior gravava os meses cinza com o
         valor de fábrica ao salvar por causa de outro mês. Não dá pra saber, só olhando o
         número, se foi o bug ou o dono confirmando de propósito; por isso não apaga sozinho
         — só oferece o botão pra quem quiser limpar e voltar a deixar a tabela do código mandar. */
      const suspeita = salvo!=null && padrao!=null && Number(salvo)===Number(padrao);
      /* 20/10: era um <label> com OUTRO <label> (o da caixinha "apurada") dentro — HTML inválido: o navegador fechava o
         de fora no meio e o "apurada" de um mês ia parar em cima do nome do mês seguinte. Agora é um bloco (div) com o
         mês, o campo e a caixinha quebrando pra linha de baixo quando não cabem. */
      return '<div style="font-size:12px;color:var(--mut);display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px"><b style="min-width:56px">'+NM+'/'+m.slice(2,4)+'</b>'+
        '<input type="number" step="0.0001" min="0" max="40" data-aliq="'+m+'" value="'+val+'" placeholder="%" '+
        /* Codex #721: o nome do mês ligado ao campo (o <b> do lado não é rótulo — leitor de tela não distinguia os 12) */
        'aria-label="Alíquota do Simples '+NM+'/'+m.slice(2,4)+'" '+
        'style="width:96px'+(salvo==null&&padrao!=null?';color:#8b96b3':'')+'"'+
    /* 18/09 — o campo já SABIA que estava mostrando valor de fábrica (é o que o pinta de cinza
       e escreve no title), mas o salvar mandava todos os campos igual. Resultado: salvar por
       causa de UM mês gravava os outros onze como se fossem escolha do dono — e estimativa
       gravada no painel VENCE a tabela do código depois, quando a apuração chegar.
       O dono viu isso: set-dez estavam cinza, ele salvou agosto, e os quatro viraram config. */
    (salvo==null&&padrao!=null?' data-fabrica="1"':'')+
    /* Codex (P2): comparar valor final com defaultValue não distinguia "não tocou" de "digitou
       de novo o mesmo número de fábrica" — os dois mandavam null e o dono perdia a confirmação
       proposital. Agora quem decide é o TOQUE: qualquer edição real marca `tocado`, e só quem
       nunca foi tocado é que pode ser valor de fábrica. */
    ' oninput="this.dataset.tocado=\'1\'"'+
    ' title="'+(salvo!=null?'valor salvo por você':(padrao!=null?'de fábrica ('+padrao+'%) — edite p/ sobrepor':'sem alíquota'))+'">'+
    (suspeita? '<button type="button" onclick="var c=this.previousElementSibling;c.value=\'\';c.dataset.tocado=\'1\';this.remove();" '+
      'style="border:1px solid #3d4a72;background:transparent;color:#8b96b3;border-radius:4px;font-size:10px;cursor:pointer;padding:1px 5px" '+
      'title="salvo igual ao de fábrica — pode ser sobra do bug antigo que gravava sozinho; clique p/ limpar e voltar a usar a tabela do código">↺</button>' : '')+
    /* 18/09 — a marcação de APURADA é do dono: ninguém deduz isso do número. Sem ela, um mês
       estimado e um apurado ficam idênticos depois de salvos ("salva aqui" nos dois), e ele não
       tem como saber quais faltam trocar quando a contabilidade manda a apuração — que é
       exatamente o trabalho dele por volta do dia 20, nas três empresas. */
    '<label style="font-size:11px;color:var(--mut);display:flex;align-items:center;gap:3px;margin-left:4px" '+
    'title="marque quando o valor vier da apuração da contabilidade; sem marca, é estimativa">'+
    '<input type="checkbox" data-apurada="'+m+'"'+(APURADAS.has(m)?' checked':'')+'> apurada</label>'+
    '</div>';
    }).join('')+'</div>'+
    /* 20/10: o dono salvou a alíquota no "Salvar" lá embaixo, depois do frete Magalu, sem ter certeza de que era aquele.
       Este é o MESMO botão (salvarCfg — grava alíquotas, tarifas, motoboy e frete juntos), aqui do lado das alíquotas. */
    (!_mesesCfg.length && !estimadasForaAno.length ? '' : '<div style="margin:10px 0 2px"><button class="btn" onclick="salvarCfg()">💾 Salvar alíquotas</button> <span class="mut" style="font-size:11px;margin-left:6px">(o mesmo Salvar do fim da seção — grava tudo junto)</span> <span id="cfgMsgAliq" class="mut" style="font-size:12px;margin-left:8px"></span></div>')+
    /* 18/09 — a lista de pendências do dia 20: o que está salvo mas ainda é ESTIMATIVA. Sem
       isto, o dono precisa lembrar de cor quais meses trocou em cada uma das três empresas.
       Independe de haver mês herdado — em anos com todos os meses de fábrica preenchidos
       (_aliqHerdadas vazio), o aviso não aparecia nunca. */
    ((estimadasAno.length || estimadasForaAno.length)
      ? '<div class="aviso" style="margin:10px 0">\u26a0\ufe0f Ainda como <b>estimativa</b>: ' +
        (estimadasAno.length ? estimadasAno.join(', ') : '') +
        (estimadasAno.length && estimadasForaAno.length ? ' \u00b7 ' : '') +
        /* 22/09 (Codex P2) — O MÊS DE ANO ANTERIOR PRECISA DE CAMPO, NÃO SÓ DA CAIXINHA. Quando
           a contabilidade manda a apuração de dezembro em janeiro, o valor quase nunca é igual
           à estimativa que ficou salva. Com só a caixinha, marcar "apurada" fazia o aviso sumir
           e a ESTIMATIVA VELHA seguir calculando o imposto — o pior desfecho possível aqui:
           o dono acha que resolveu e o número continua errado.
           Agora o mês fora do ano traz o próprio input; o valor digitado entra junto no
           `aliquotas` do POST, do mesmo jeito que os meses do ano corrente. */
        estimadasForaAno.map(mm=>'<label style="margin-left:6px;white-space:nowrap">'+
          '<input type="checkbox" data-apurada="'+mm+'" data-fora-ano="1"> '+mm+' '+
          '<input type="number" step="0.0001" min="0" max="40" data-aliq="'+mm+'" data-fora-ano="1"'+
          /* mesma regra do #507 aqui: se o campo está só EXIBINDO o valor de fábrica, ele não
             pode virar config por estar na tela — e marcar a caixinha ao lado é o dono
             confirmando que a apuração bateu com a tabela (o confirmaApurada do salvar). */
          (CFG.aliquotas[mm]==null && typeof DEFAULT_ALIQ!=="undefined" && DEFAULT_ALIQ[mm]!=null ? ' data-fabrica="1"' : '')+' '+
          'value="'+(CFG.aliquotas[mm]!=null?CFG.aliquotas[mm]:(typeof DEFAULT_ALIQ!=="undefined"&&DEFAULT_ALIQ[mm]!=null?DEFAULT_ALIQ[mm]:""))+'" '+
          'oninput="this.dataset.tocado=\'1\'" style="width:78px" '+
          'title="a apuração de um mês de ano anterior quase nunca bate com a estimativa que ficou salva — corrija aqui antes de marcar">'+
          '</label>').join(' ') +
        ' \u2014 marque <b>apurada</b> quando a contabilidade mandar o valor do m\u00eas.</div>'
      : '') +
    (_aliqHerdadas.size ? '<div class="aviso" style="margin:10px 0">\u26a0\ufe0f M\u00eas sem al\u00edquota pr\u00f3pria usando a de outro m\u00eas: '+
       Array.from(_aliqHerdadas).map(x=>x.split('\u2190')[0]+' \u2190 '+x.split('\u2190')[1]).join(' \u00b7 ')+
       '. Preencha o valor certo aqui embaixo \u2014 sen\u00e3o o imposto sai aproximado.</div>' : '')+
    '<div style="font-size:12px;color:var(--mut);margin:14px 0 6px">🏪 Tarifa por canal (% sobre produtos) — estimativa p/ o agregado; na busca, ML usa a REAL. <b>Deixar 0 = n\u00e3o configurado</b> (o pedido sem comiss\u00e3o real fica fora da margem, em vez de entrar com tarifa zero e inflar o lucro)</div>'+
    '<div style="display:flex;gap:10px;flex-wrap:wrap">'+ CANAIS_CFG.map(c=>
      '<label style="font-size:12px;color:var(--mut)">'+NOMEC[c]+'<br><input type="number" step="0.1" min="0" max="50" data-taxa="'+c+'" value="'+(CFG.taxas[c]!=null?CFG.taxas[c]:'')+'" placeholder="%" style="width:86px"></label>').join('')+'</div>'+
    notaMadeiraCfg();
}
/* 19/12 — a ⚙️ diz como o MadeiraMadeira é calculado e mostra, dos pedidos que estão na tela, que grupo cada produto pegou
   (os SEM grupo primeiro: são os que o dono precisa dizer de que grupo são). Sem venda do MM na tela, só a linha da regra. */
function notaMadeiraCfg(){
  const txCanal = (CFG.taxas.madeira!=null && Number(CFG.taxas.madeira)>0) ? Number(CFG.taxas.madeira) : 17.6;
  const m = madeiraNoPeriodo(_pedidosDaTela, txCanal);
  const pc = v => String(Math.round(v*10)/10).replace('.', ',')+'%';
  let h = '<div style="font-size:12px;color:var(--mut);margin:10px 0 4px">🪵 <b>MadeiraMadeira</b>: a comiss\u00e3o \u00e9 pelo <b>grupo do produto</b> (tabela do Portal) + R$ 5,00 por pedido; o % acima s\u00f3 vale pro produto <b>sem grupo</b> ('+pc(txCanal)+').';
  if(!m.produtos.length) return h+'</div>';
  h += ' Nos pedidos da tela: <b>'+N(m.comGrupo)+'</b> produto(s) com grupo'+(m.semGrupo?' \u00b7 <b class="warn">'+N(m.semGrupo)+' sem grupo</b>':'')+'.</div>';
  return h+'<details style="font-size:12px"'+(m.semGrupo?' open':'')+'><summary style="cursor:pointer;color:var(--mut)">ver os produtos do MadeiraMadeira e o grupo de cada um</summary>'+
    /* (tabela enxuta, fora do .tw: no celular o .tw alarga a tabela e o grupo — o que interessa aqui — ficava fora da tela) */
    '<table style="margin-top:6px;max-width:760px"><thead><tr><th>Produto</th><th>Grupo</th><th class="num">Comiss\u00e3o</th><th class="num">Un</th></tr></thead><tbody>'+
    m.produtos.slice(0,200).map(x=>'<tr><td><span class="sku">'+esc(x.sku)+'</span><div class="desc" style="max-width:none">'+esc(String(x.nome||'').slice(0,70))+'</div></td><td>'+(x.grupo?esc(x.grupo):'<span class="warn">sem grupo</span>')+'</td><td class="num">'+pc(x.pct)+'</td><td class="num">'+N(x.un)+'</td></tr>').join('')+
    '</tbody></table>'+(m.produtos.length>200?'<div class="dim">\u2026 e mais '+N(m.produtos.length-200)+'</div>':'')+'</details>';
}
// 01/08 — acompanha o "reaplicar imposto" e mostra o progresso ao lado do botão Salvar.
// Sem isso o Diego salvava e não tinha como saber se o histórico já tinha sido acertado.
let _reapTimer = null;
async function acompanharReaplicar(){
  if(_reapTimer) clearInterval(_reapTimer);
  const msg = { set innerHTML(h){ _msgCfg(h); }, set textContent(t){ _msgCfg(esc(String(t))); } };   /* Codex #721: o progresso nos dois lugares */
  const passo = async ()=>{
    try{
      const r = await fetch(MOD+'/reaplicar-status',{credentials:'same-origin'});
      const d = await r.json().catch(()=>null);
      const st = d && d.status;
      if(!st || !msg) return;
      if(st.rodando){
        msg.innerHTML = '\u23f3 aplicando no hist\u00f3rico'+(st.mesAtual?(' <b>'+esc(st.mesAtual)+'</b>'):'')+
          ' \u00b7 '+N(st.atualizadas)+' venda(s) ajustada(s)'+(st.linhas?(' de '+N(st.linhas)+' lidas'):'')+'\u2026';
      } else {
        clearInterval(_reapTimer); _reapTimer=null;
        if(st.atualizadas>0){
          msg.innerHTML = '\u2713 pronto \u2014 <b>'+N(st.atualizadas)+' venda(s)</b> recalculada(s) no hist\u00f3rico'+
                          (st.erros?(' <span class="warn">('+N(st.erros)+' erro(s))</span>'):'');
          HIST=null; render();   // os cards do M\u00eas/Ano recarregam com os n\u00fameros novos
        } else msg.textContent = '\u2713 salvo';
      }
    }catch(e){}
  };
  await passo();
  _reapTimer = setInterval(passo, 1500);
}

/* 20/10 (Codex #721): o retorno do Salvar vai pros DOIS lugares — ao lado do Salvar do fim da seção e do novo, ao lado das
   alíquotas — e o elemento é procurado de novo a cada escrita (o render() recria a seção e o antigo sai da tela). */
function _msgCfg(h){ for (const _id of ['cfgMsg','cfgMsgAliq']) { const _el = document.getElementById(_id); if (_el) _el.innerHTML = h; } }
async function salvarCfg(){
  const aliquotas={}, taxas={};
  document.querySelectorAll('[data-aliq]').forEach(i=>{
      /* campo que veio de fábrica e NÃO foi TOCADO manda null: null é "não tenho valor
         salvo", que é a verdade — e deixa a tabela do código mandar, inclusive quando ela for
         corrigida com a apuração. Só vira config o que o dono digitou.
         Codex (P2): usar `tocado` (marcado no oninput) em vez de comparar valor final com
         defaultValue — se o dono digitasse de propósito o mesmo número que já estava de
         fábrica (a apuração bateu igual), o valor final seria idêntico ao defaultValue e a
         confirmação dele virava null do mesmo jeito que um campo nunca tocado. */
      const deFabrica = i.dataset.fabrica === '1' && i.dataset.tocado !== '1';
      /* Codex (P2): marcar "apurada" sobre o valor de fábrica intocado é o dono confirmando
         que a apuração bateu com o que a tabela já mostrava — sem isto o valor virava null e a
         marca "apurada" não tinha o que salvar (não dava pra confirmar um palpite que acertou). */
      const apuradaEl = document.querySelector('[data-apurada="'+i.dataset.aliq+'"]');
      const confirmaApurada = deFabrica && apuradaEl && apuradaEl.checked;
      aliquotas[i.dataset.aliq] = (i.value === '' || (deFabrica && !confirmaApurada)) ? null : Number(i.value);
      if(aliquotas[i.dataset.aliq] === 0) aliquotas[i.dataset.aliq] = null;   /* 29/10: zero não é alíquota — vai como vazio (o servidor apaga) */
    });
    /* só marca como apurado o mês que TEM valor salvo E aceito (o backend só grava 0 < x ≤ 40;
       fora disso ele apaga o campo — 22/09 Codex P2). Marcar "0 e apurada" antes passava batido
       aqui (0 != null) e voltava do servidor como marca sem alíquota nenhuma por trás.
       Codex (P2, 2ª leitura): os checkboxes "fora do ano" ganharam CAMPO PRÓPRIO (acima), e por
       causa disso deixaram de ser "um valor que já sabemos válido" — o dono pode limpar ou
       digitar um valor inválido ali igual a qualquer outro mês. Por isso agora passam pela MESMA
       checagem de aliquotas[...], sem bypass; o `aliquotas` já inclui os campos fora do ano
       porque o querySelectorAll('[data-aliq]') acima não filtra por ano. */
    /* 22/09 (Codex P2) — RECUSAR ANTES DE ENVIAR, como a GOOD já faz. Digitar 41 num mês que
       já era apurado fazia três coisas ao mesmo tempo: o servidor ignorava o 41 e MANTINHA a
       alíquota anterior, o filtro abaixo tirava o mês de `apuradas`, e a requisição voltava
       "ok". Resultado: a alíquota certa continuava lá, a marcação sumia, e nada avisava.
       Alíquota fora do intervalo agora barra o salvamento inteiro e diz qual mês.
       22/09 (Codex P2, 3ª rodada — revisão) — a faixa aceita pelo backend é 0 ≤ x ≤ 40, não
       0 < x ≤ 40: zero é o campo LIMPO (regra de 18/09, é assim que se apaga uma alíquota
       salva por aqui mesmo), não um erro. Usar `> 0` aqui bloqueava o salvamento INTEIRO só
       porque um mês qualquer tinha 0 digitado — mesmo estando dentro da faixa que o próprio
       backend aceita. */
    const _foraDoIntervalo = Object.keys(aliquotas)
      .filter(mm => aliquotas[mm] != null && !(Number(aliquotas[mm]) >= 0 && Number(aliquotas[mm]) <= 40));
    if (_foraDoIntervalo.length) {
      const _msg = { set innerHTML(h){ _msgCfg(h); } };   /* Codex #721: os dois lugares */
      if (_msg) _msg.innerHTML = 'alíquota inválida em <b>' + _foraDoIntervalo.sort().join(', ') +
        '</b> (use um valor entre 0 e 40) — nada foi salvo.';
      return;
    }
    const apuradas = [...document.querySelectorAll('[data-apurada]')]
      .filter(c => c.checked && aliquotas[c.dataset.apurada] > 0 && aliquotas[c.dataset.apurada] <= 40)
      .map(c => c.dataset.apurada);
  document.querySelectorAll('[data-taxa]').forEach(i=>{ taxas[i.dataset.taxa] = i.value===''?null:Number(i.value); });
  const flex={}; document.querySelectorAll('[data-flex]').forEach(i=>{ flex[i.dataset.flex] = i.value===''?null:Number(i.value); });
  const msg = { set innerHTML(h){ _msgCfg(h); }, set textContent(t){ _msgCfg(esc(String(t))); } };   /* Codex #721: os dois lugares */
  msg.textContent='salvando…';
  try{
    const r = await fetch(MOD+'/config-fiscal',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({aliquotas,taxas,flex,apuradas})});
    const d = await r.json();
    // nível de desconto do frete Magalu — salvo na sua própria rota (não é config fiscal)
    const magSel = $('magNivelSel');
    if(magSel){ try{ await fetch(MOD+'/config-frete-magalu',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({nivel_desconto:magSel.value})}); }catch(e){} }
    if(d&&d.ok){
      /* Codex (P2): a resposta do POST só devolve `config` — apurados_meses (a tabela de
         fábrica, fixa no código) não vem nela. Sem carregar de CFG, o render() logo depois
         tratava todo mês passado só-de-fábrica como estimativa pendente até o próximo reload. */
      CFG={aliquotas:d.config.aliquotas||{},taxas:d.config.taxas||{},flex:d.config.flex||{},ciencia_aliq:d.config.ciencia_aliq||{},apuradas:d.config.apuradas||[],apuradosFabrica:CFG.apuradosFabrica||[],presumido:CFG.presumido,ipi_das_vendas:CFG.ipi_das_vendas};
      render();
      // 01/08: se alguma ALÍQUOTA mudou, o servidor já saiu reaplicando nas linhas gravadas do
      // histórico. Aqui a gente acompanha e mostra o progresso ao lado do botão, até terminar.
      const rea = (d.reaplicando||[]);
      if(rea.length){ msg.innerHTML='✓ salvo · <span class="mut">aplicando em '+rea.join(', ')+'…</span>'; acompanharReaplicar(); }
      else msg.textContent='✓ salvo';
    }
    else msg.textContent='✗ '+((d&&d.erro)||'falhou');
  }catch(e){ msg.textContent='✗ '+e.message; }
}

// ── 🔍 busca & P&L por pedido ───────────────────────────────────────────────
