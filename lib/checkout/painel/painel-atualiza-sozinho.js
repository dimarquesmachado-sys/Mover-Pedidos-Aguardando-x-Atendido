/* lib/checkout/painel/painel-atualiza-sozinho.js — O PAINEL SE ATUALIZA SOZINHO (02/12/2026)
   Trecho do painel do galpão (lib/checkout/painel/painel-galpao.html), separado pra o modelo não passar do teto de ~3.000
   linhas: painel-galpao.js põe este arquivo no lugar do marcador PAINEL_ATUALIZA ao montar o painel (antes da impressão
   digital — ela cobre este trecho também). Roda no navegador, dentro do <script> do painel: usa $, pedidoAtual,
   modalAberto() e PAINEL_VERSAO de lá. Quem chama verVersaoDoPainel é o carregarLista do painel, depois de cada /lista. */
/* 02/12 — O PAINEL SE ATUALIZA SOZINHO. O dono, com o print do computador do estoquista ainda com os botões de antes ("ui
   b113": o painel aberto antes da atualização da véspera): "tem q mudar o nome do botão… o botão Localização some. Fica só 1
   botão pra esse grupo. ver nos demais funcionários e no da girassol tb". A lista se atualiza de 20 em 20 s, mas a página
   não: quem deixa a aba aberta fica com a tela velha até apertar Ctrl+Shift+R. Agora a /lista diz a impressão digital do
   painel que o servidor entrega hoje; diferente da desta página = saiu versão nova → a página se recarrega sozinha, mas só
   com a tela livre (sem pedido aberto, sem caixa aberta, sem nada digitado na busca nem em campo). Uma vez por versão: se
   recarregou e voltou a velha (cache no caminho), fica o aviso pra apertar Ctrl+Shift+R — nunca recarrega em seguida */
/* Codex #1082: "tela livre" não é só "o campo com o foco está vazio". Ocupado é todo lugar onde a pessoa pode ter algo pela
   metade, com ou sem o foco nele: o pedido aberto, a caixa (modal), a gaveta da separação (lá se edita a localização —
   apagar o campo ou clicar fora dele não deixa a tela livre), a foto aberta, a tela de entrar com a senha digitada, a busca
   preenchida e o campo com o foco preenchido */
function painelOcupado(){
  const tem = (id, cls) => { const el = $(id); return !!(el && el.classList && el.classList.contains(cls)); };
  const lb = $('loginback'), ae = document.activeElement;
  return !!pedidoAtual || modalAberto() || tem('sep', 'on') || tem('lightbox', 'show')
    || !!(lb && lb.classList && !lb.classList.contains('hide') && (($('loginSenha')||{}).value||''))
    || !!(($('busca')||{}).value||'').trim() || !!(ae && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) && ae.value);
}
function verVersaoDoPainel(v){
  if(!v || v === PAINEL_VERSAO){ avisoPainelNovo(''); return; }
  let ja = null, guarda = true;
  try{ ja = sessionStorage.getItem('painel_recarregou_para'); }catch(e){ guarda = false; }
  if(guarda && ja !== v && !painelOcupado()){
    try{ sessionStorage.setItem('painel_recarregou_para', v); }catch(e){ avisoPainelNovo('🔄 Saiu versão nova do painel — aperte Ctrl + Shift + R'); return; }
    location.reload();
    return;
  }
  avisoPainelNovo(guarda && ja === v ? '🔄 Saiu versão nova do painel e ela não carregou sozinha — aperte Ctrl + Shift + R'
    : guarda ? '🔄 Saiu versão nova do painel — ela entra sozinha quando a tela ficar livre' : '🔄 Saiu versão nova do painel — aperte Ctrl + Shift + R');
}
function avisoPainelNovo(txt){
  let el = $('painelNovo');
  if(!txt){ if(el) el.remove(); return; }
  if(!el){ el = document.createElement('div'); el.id = 'painelNovo'; el.className = 'painel-novo'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = txt;
}
