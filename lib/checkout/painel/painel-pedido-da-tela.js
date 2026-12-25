/* ─────────────────────────────────────────────────────────────────────────────
   O PEDIDO DA TELA (15/12/2026, K1 da conferência das 354 fichas: A014–A017).

   Abrir, imprimir e finalizar um pedido têm esperas no meio (o servidor, a etiqueta, a Zebra). Enquanto uma delas
   respondia, o estoquista podia tocar noutro pedido — e a resposta que chegava depois agia sobre o pedido ERRADO:
     · A014 — a tela mostrava o pedido B e a Zebra recebia a etiqueta de A (a etiqueta de A chegou depois de abrir B);
     · A015 — a pergunta "saiu certo?" de A, respondida com B aberto, finalizava B;
     · A016 — quem deixou o pedido soltava a reserva que OUTRO operador tinha acabado de assumir;
     · A017 — uma resposta de erro sem `ok:false` virava "✓ finalizado".
   A regra daqui: toda resposta é conferida contra o pedido que está na tela AGORA — se mudou, ela é descartada (e o
   estoquista é avisado); a etiqueta só vai pra impressora se é do pedido que se imprime; e só `ok:true` é sucesso.

   Peça do painel (entra no marcador do WMS do modelo por lib/checkout/painel/painel-galpao.js), fora do modelo pra
   ele ficar abaixo do teto de ~3.000 linhas. Usa o que o modelo define (pedidoAtual, zplAtual, api, postJson, toast, …).
   ──────────────────────────────────────────────────────────────────────────── */

/* a etiqueta guardada é de QUAL pedido (A014): ninguém imprime a etiqueta guardada sem conferir que é a do pedido */
let zplDoId = null;
function zplDe(id){ return (zplAtual!=null && zplDoId!=null && String(zplDoId)===String(id)) ? zplAtual : null; }
/* o pedido que está na tela, se for esse id (null se a tela já é de outro) */
function pedidoNaTela(id){ return (pedidoAtual && String(pedidoAtual.bling_id)===String(id)) ? pedidoAtual : null; }

// ── presença/reserva entre PCs ──
let hbTimer = null;
/* (A016) a reserva renovada a cada 2 min. Se outro operador assumiu o pedido, a renovação é recusada: o painel para de
   renovar e avisa — e, ao sair, NÃO solta a reserva dele (o /liberar só apaga a reserva de quem a pede) */
function iniciarHeartbeat(id){
  pararHeartbeat();
  hbTimer = setInterval(()=>{
    postJson('{{PREFIXO}}/reservar', {id, user:opAtual()}).then((r)=>{
      if(r && r.ok===false && r.reservado_por && pedidoNaTela(id)){ pararHeartbeat(); toast('⚠️ '+r.reservado_por+' assumiu este pedido — confira antes de continuar', 8000); }
    }).catch(()=>{});
  }, 120000);
}
function pararHeartbeat(){ if(hbTimer){ clearInterval(hbTimer); hbTimer=null; } }
function liberarReserva(id){ if(id) postJson('{{PREFIXO}}/liberar', {id, user:opAtual()}).catch(()=>{}); }

/* (A014) cada abertura de pedido tem um número: a resposta de uma abertura que já não é a última é descartada (não troca o
   pedido da tela, não troca a etiqueta) — e a reserva que ela fez é solta, se o pedido não é o da tela */
/* Codex #1331: e a reserva que a abertura velha solta não pode ser a que uma abertura NOVA do MESMO pedido ainda usa (dois toques
   no mesmo pedido enquanto a etiqueta carrega: a 1ª, velha, soltaria a reserva que a 2ª precisa) — `_abrindo` é o pedido da
   abertura mais nova; a velha só solta se ele não é o dela nem o da tela */
let _abertura = 0, _abrindo = null;
/* (Codex #1331) sair do pedido (← Voltar, filtro que esconde o pedido) cancela a abertura que ainda carregava: ela vira velha — não
   abre, não liga a renovação, e solta a reserva que fez (o largar dela) */
function cancelarAberturas(){ _abertura++; _abrindo = null; }
function pedidoAbrindo(){ return _abrindo; }   /* o pedido da abertura mais nova que ainda carrega (null: nenhuma) */
async function selecionar(id){
  const minha = ++_abertura;
  _abrindo = String(id);
  const velha = ()=> minha!==_abertura;
  const largar = ()=>{ if(!pedidoNaTela(id) && _abrindo!==String(id)) liberarReserva(id); };
  const desistiu = ()=>{ if(!velha()){ _abrindo = null; if(!pedidoNaTela(id)) liberarReserva(id); } };   /* a mais nova não abriu: ninguém precisa mais da reserva dela */
  try{
    /* (Codex #1331) o pedido que está na tela continua reservado (e renovando) até o novo o SUBSTITUIR de fato — lá embaixo. Se o
       novo não abrir (erro, etiqueta que falha, desistiu de assumir), o da tela segue como estava, com a reserva dele */
    const ped = await api('{{PREFIXO}}/pedido/'+id);
    if(velha()) return largar();   /* (Codex #1331: a reserva herdada de uma abertura velha do mesmo pedido também sai, se ninguém a usa) */
    if(ped.erro){ desistiu(); toast(ped.erro); return; }
    // MINI-CONFERÊNCIA: já finalizado em outro PC? tira da tela e nem abre.
    if(ped.conferido){
      toast('✓ '+(ped.numero||id)+' já finalizado'+(ped.conferido.user?' por '+ped.conferido.user:'')+' — saiu da lista');
      listaCache = listaCache.filter(x=>String(x.id)!==String(id));
      desistiu(); if(pedidoNaTela(id)){ pararHeartbeat(); pedidoAtual=null; zplAtual=null; zplDoId=null; mostrarPlaceholder(); } renderLista(); return;   /* (o da tela, se era outro, fica) */
    }
    // RESERVA: marca esse operador como dono (presença entre PCs)
    const op = opAtual();
    let rv = await postJson('{{PREFIXO}}/reservar', {id, user:op});
    if(velha()) return largar();
    if(rv && rv.ok===false && rv.reservado_por){
      const mins = rv.em ? Math.max(0, Math.round((Date.now()-Date.parse(rv.em))/60000)) : 0;
      if(!confirm('⚠️ '+rv.reservado_por+' está separando esse pedido'+(mins?' há '+mins+' min':'')+'.\n\nAssumir mesmo assim?')){ desistiu(); carregarLista(); return; }
      /* (Codex #1331: enquanto a pergunta estava aberta, outro pedido pode ter sido aberto — aí não toma a reserva do colega) */
      if(velha()) return largar();
      rv = await postJson('{{PREFIXO}}/reservar', {id, user:op, forcar:true});
      if(velha()) return largar();
    }
    /* (A014) a etiqueta chega ANTES de o pedido virar o da tela: os dois trocam juntos (antes, o pedido novo ficava na tela
       com a etiqueta do anterior enquanto a dele não chegava) */
    const zpl = await fetch('{{PREFIXO}}/etiqueta/'+id).then(r=>r.text());
    if(velha()) return largar();
    /* a troca de verdade: AGORA o anterior sai da tela e solta a reserva dele (se é outro pedido) */
    if(pedidoAtual && String(pedidoAtual.bling_id)!==String(id)) liberarReserva(pedidoAtual.bling_id);
    pararHeartbeat();
    prepararPedido(ped);
    pedidoAtual = ped;
    zplAtual = zpl; zplDoId = id; _abrindo = null;
    estoqueSaldos = {}; estoqueCheckout = {}; estoqueCarregado = false;   // reset: estoque do pedido novo (renderiza "…" até chegar)
    renderDetail();
    alertaFragil(ped);   // ⚠️ produto frágil
    renderLista(); // atualiza highlight
    iniciarHeartbeat(id);
    carregarEstoque(id); posicoesDoPedido(ped); caixaDoCarrinho(ped);   // 📦 busca o estoque restante ao vivo (async, não trava a abertura); 🛒 a caixa do carrinho (08/12, painel-carrinho-caixa.js)
  }catch(e){ if(!velha()){ desistiu(); toast('Erro: '+e.message); } else largar(); }   /* (Codex #1331: a velha que falhou também solta a reserva que fez, se ninguém mais a usa) */
}

/* (A015) o pedido que está sendo finalizado: o quadro "saiu certo?" só finaliza ESTE — se a tela mudou de pedido no meio da
   impressão, o quadro não abre (e, aberto, não finaliza o outro) */
let finalizandoId = null;
function mudouNoMeio(ped){
  if(pedidoAtual===ped) return false;
  toast('⚠️ O pedido da tela mudou durante a impressão — nada foi finalizado. Abra o pedido '+(ped.numero||ped.bling_id)+' de novo pra concluir.', 8000);
  return true;
}
function abrirConfirmacaoDe(ped){ if(mudouNoMeio(ped)) return; finalizandoId = String(ped.bling_id); abrirConfirmacao(); }

async function finalizar(modo){
  // 📍 BLOQUEIO: itens sem localização precisam ser cadastrados antes de imprimir
  // (cadastro incremental — a próxima separação já vem com o local)
  if(!WMS_LIGADO && faltaLocalizacao()){ abrirPopupLocalizacao(modo); return; }   /* (04/12: com o WMS, a posição é do Mapeamento) */
  if(!travaSemNF(pedidoAtual)) return;   /* 24/12 — sem nota fiscal não sai (painel-sem-nf.js; o servidor confere de novo) */
  if(!(await travaSeparacao(pedidoAtual))) return;   /* 07/12 — com o WMS, só o separado pelas listas; o pedido trocado enquanto ela respondia, não (painel-trava-separacao.js) */
  const ped = pedidoAtual;   /* (A015) o pedido que este clique finaliza */
  modoFinalizando = (modo==='a4') ? 'a4' : 'simp';
  const id = ped.bling_id;
  const temNf = !!ped.nf;
  // Madeira na ZEBRA: adesivo VOLUME i/N + etiqueta Correios 10x15 + DANFE-simp (ZPL montado no servidor)
  if(ehPedidoMadeira(id) && modoEtiqueta()!=='a4'){
    toast('🏷️ Imprimindo etiqueta(s) Madeira…');
    try{ await imprimirMadeiraZebra(id); }
    catch(e){ toast('Falha etiqueta Madeira: '+e.message); return; }
    abrirConfirmacaoDe(ped);
    return;
  }
  if(modoEtiqueta()==='a4' || ehPedidoMadeira(id)){
    // Madeira (PDF) ou modo A4: UMA aba só com etiqueta(s) + NF fundidas — Madeira multi-volume vem intercalado e carimbado
    abrirAbaImpressao(location.origin+'{{PREFIXO}}/imprimir/'+id);   /* (07/12, Codex #1173: depois da trava, o navegador pode bloquear a aba — o quadro diz) */
    abrirConfirmacaoDe(ped);
    return;
  }
  // Zebra
  if(modoFinalizando==='simp'){
    // etiqueta + DANFE → FUNDE numa etiqueta só (fallback p/ 2 se não der)
    toast('🏷️ Imprimindo etiqueta…');
    let res;
    try{ res = await imprimirEtiquetaZebra(id); }
    catch(e){ toast('Falha na etiqueta: '+e.message); return; }
    if(res.fundida)   toast('🏷️ etiqueta + DANFE fundidas — 1 etiqueta só ✓');
    else if(res.duas) toast('🏷️ etiqueta + DANFE (2 etiquetas)');
    else              toast('🖨 etiqueta enviada'+(temNf?' · DANFE já vem junto':''));
  }else{
    // etiqueta na Zebra + NF completa em A4 no navegador
    try{ await imprimirEtiqueta(id, zplDe(id)); }   /* 28/11: pelo imprimirEtiqueta — etiqueta só em PDF (Amazon) vai pelo caminho do PDF. (A014: a guardada só se for deste pedido) */
    catch(e){ toast('Falha na etiqueta: '+e.message); return; }
    if(temNf) abrirAbaImpressao(location.origin+'{{PREFIXO}}/danfe/'+id);   /* (07/12, Codex #1173: idem) */
  }
  abrirConfirmacaoDe(ped);   // abre JÁ — não espera o DANFE terminar de imprimir
}

async function reimprimirModal(){
  const ped = pedidoAtual;
  if(!ped || String(ped.bling_id)!==String(finalizandoId)){ fecharConfirmacao(); toast('⚠️ O pedido da tela mudou — abra o pedido de novo pra reimprimir.'); return; }   /* (A015) */
  const id = ped.bling_id;
  if(ehPedidoMadeira(id) && modoEtiqueta()!=='a4'){   // Madeira na Zebra: reenvia o ZPL montado (adesivo+Correios+DANFE)
    try{ await imprimirMadeiraZebra(id); }catch(e){ toast('Falha etiqueta Madeira: '+e.message); return; }
    toast('🖨 reenviado'); return;
  }
  if(modoEtiqueta()==='a4' || ehPedidoMadeira(id)){ window.open(location.origin+'{{PREFIXO}}/imprimir/'+id, '_blank'); toast('🖨 reenviado'); return; }
  if(modoFinalizando==='simp'){
    let res;
    try{ res = await imprimirEtiquetaZebra(id); }catch(e){ toast('Falha etiqueta: '+e.message); return; }
    if(res.fundida)   toast('🖨 etiqueta + DANFE reenviadas (1 só) ✓');
    else if(res.duas) toast('🖨 etiqueta + DANFE reenviadas (2)');
    else              toast('🖨 etiqueta reenviada'+(ped.nf?' · DANFE já vem junto':''));
  }else{
    try{ await imprimirEtiqueta(id, zplDe(id)); }catch(e){ toast('Falha etiqueta: '+e.message); return; }
    if(ped.nf) window.open(location.origin+'{{PREFIXO}}/danfe/'+id, '_blank');
    toast('🖨 etiqueta reenviada');
  }
}

async function confirmarFinalizar(){
  /* (A015) o quadro é do pedido que foi impresso: se a tela já é de outro, não finaliza nenhum dos dois */
  const ped = pedidoAtual;
  if(!ped || String(ped.bling_id)!==String(finalizandoId)){ fecharConfirmacao(); toast('⚠️ O pedido da tela mudou — nada foi finalizado. Abra o pedido de novo e finalize.', 8000); return; }
  try{
    const r = await postJson('{{PREFIXO}}/conferido', Object.assign({ id: ped.bling_id, user: opAtual() }, caixasDaFinalizacao(ped)));
    /* 15/11 (Codex #896): o servidor passou a recusar a finalização que NÃO conseguiu gravar (503 nao_gravado) — e qualquer
       ok:false que não seja "já finalizado" é falha: avisa, NÃO fecha, NÃO solta a reserva, o pedido fica na tela pra tentar de novo.
       15/12 (A017): e só `ok:true` é sucesso — resposta de erro sem o `ok` (um 400, uma página de erro) também é falha */
    if(!r || (r.ok!==true && !r.ja_finalizado)){ toast('✗ '+ped.numero+' NÃO finalizado: '+((r&&r.erro)||'o servidor não respondeu')+(r&&r.nao_gravado?' — nada foi feito, tente de novo':''), 8000); caixaRecusadaNaFinalizacao(ped, r); return; }
    if(r && r.ja_finalizado)      toast('⚠️ '+ped.numero+' já tinha sido finalizado'+(r.por?' por '+r.por:'')+' — não refeito');
    else if(r && r.sincronizado)  toast('✓ '+ped.numero+' finalizado → VERIFICADO');
    else if(r && r.bling_offline) toast('✓ '+ped.numero+' finalizado · Bling offline, sincroniza ao voltar');
    else                          toast('✓ '+ped.numero+' finalizado');
    finalizandoId = null;
    if(_abrindo===String(ped.bling_id)) cancelarAberturas();   /* (Codex #1331: uma reabertura dele que ainda carregava não o traz de volta) */
    fecharConfirmacao();
    /* a tela só é limpa se ainda é deste pedido (outro aberto no meio da resposta fica como está) */
    if(pedidoAtual && String(pedidoAtual.bling_id)===String(ped.bling_id)){ pararHeartbeat(); pedidoAtual=null; zplAtual=null; zplDoId=null; mostrarPlaceholder(); }   /* (Codex #1331: pelo número — uma reabertura dele pode ter trocado o objeto da tela) */
    carregarLista();
  }catch(e){ toast('Falha ao finalizar: '+e.message); }
}
