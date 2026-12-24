/* lib/checkout/painel/painel-sem-nf.js — 🧾 SEM NF: O PEDIDO SEM NOTA NÃO ENTRA NA FILA (24/12/2026)
   Trecho do painel do galpão, no marcador PAINEL_SEPARACAO_WMS (painel-galpao.js). O dono: "sem NF não deixa dar entrada não". O servidor
   (lib/checkout/pedido-sem-nf) tira o pedido da fila e da separação e recusa a finalização; aqui ele fica À VISTA, com o que fazer.
   Só o admin libera, com o motivo. Usa $, esc, api, postJson, souAdmin, toast, MKT, listaCache, filtroMkt e os links do painel. */
let semNFCache = [];
function guardarSemNF(d){
  semNFCache = (d && d.sem_nf_pedidos) || [];
  if(filtroMkt==='semnf' && !semNFCache.length) filtroMkt = null;   /* todos ganharam nota: volta pra fila */
}
function avisoSemNF(){
  if(!semNFCache.length) return '';
  return ' <span class="stwarn" onclick="setFiltroMkt(\'semnf\')" title="pedidos com etiqueta e SEM nota fiscal: não entram na separação nem no checkout"><b>'+semNFCache.length+'</b> sem NF 🧾</span>';
}
function cardsSemNF(){
  return semNFCache.map(p=>{
    const m = MKT[p.marketplace]||MKT.outro, id = esc(p.id), num = esc(p.numero||p.id);
    return '<div class="scard semetiq" data-semnf="'+id+'" onclick="avisoPedidoSemNF(\''+num+'\')">'+
      '<div class="scl1"><span class="badge" style="background:'+m.c+'">'+m.n+'</span><span class="num">'+num+'</span>'+linkBlingPedido(p)+
        (p.flex?'<span title="FLEX">⚡</span>':'')+'<span class="setag">🧾 sem NF</span></div>'+
      (p.cliente?'<div class="scli">'+esc(p.cliente)+'</div>':'')+
      '<div class="smeta">Emita a nota no Bling e o pedido volta sozinho (até 10 min).</div>'+
      (souAdmin()?'<div style="margin-top:6px"><button class="btn sec" style="font-size:11px;padding:5px 9px" onclick="event.stopPropagation();anexarNF(\''+id+'\',\''+num+'\')">🧾 anexar NF</button>'+
        '<button class="btn sec" style="font-size:11px;padding:5px 9px;margin-left:6px" onclick="event.stopPropagation();liberarSemNF(\''+id+'\',\''+num+'\')">🔓 liberar sem NF</button></div>':'')+
    '</div>';
  }).join('');
}
function avisoPedidoSemNF(num){ toast('🧾 Pedido '+num+' está SEM NOTA FISCAL — não separa nem finaliza. Emita a nota no Bling, ou peça pro admin liberar.', 7000); }
/* a busca que não achou na fila: o pedido pode estar aqui */
function dicaSemNF(busca){
  const q = String(busca||'').trim().toLowerCase(); if(!q) return '';
  const l = semNFCache.filter(p=>[p.numero,p.id,p.numero_loja,p.cliente].some(x=>String(x||'').toLowerCase().includes(q)));
  return l.length ? '<div class="empty" style="cursor:pointer" onclick="setFiltroMkt(\'semnf\')">🧾 '+(l.length===1?'o pedido <b>'+esc(l[0].numero||l[0].id)+'</b> está':l.length+' pedidos estão')+' em <b>Sem NF</b> — toque pra ver</div>' : '';
}
/* o pedido aberto na tela pode ser finalizado? Sem nota, só se ele está na fila (o servidor só põe na fila o liberado). Antes de imprimir */
function travaSemNF(ped){
  if(!ped || ped.tem_nf!==false || ped.nf || ped.nf_anexada || ped.full_ml) return true;
  if(listaCache.some(p=>String(p.id)===String(ped.bling_id))) return true;
  avisoPedidoSemNF(ped.numero||ped.bling_id);
  return false;
}
async function liberarSemNF(id, num){
  const motivo = prompt('Liberar o pedido '+num+' SEM nota fiscal?\n\nEle entra na separação e pode ser despachado. Fica registrado quem liberou.\n\nMotivo:');
  if(motivo===null) return;
  if(String(motivo).trim().length<3){ toast('escreva o motivo — nada mudou'); return; }
  try{
    const r = await postJson('{{PREFIXO}}/sem-nf-liberar', { id: String(id), motivo: String(motivo).trim() });
    if(!r || r.ok!==true){ toast('✗ não liberou: '+((r&&r.erro)||'o servidor não respondeu'), 7000); return; }
    toast('🔓 pedido '+num+' liberado sem NF — fica registrado'); await carregarLista();
  }catch(e){ toast('✗ não liberou: '+e.message, 7000); }
}
