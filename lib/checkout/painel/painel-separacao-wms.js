/* lib/checkout/painel/painel-separacao-wms.js — A 📋 LISTA DE SEPARAÇÃO DO PAINEL COM O WMS: SÓ CONSULTA (06/12/2026)
   Trecho do painel do galpão (lib/checkout/painel/painel-galpao.html), separado pra o modelo não passar do teto de ~3.000
   linhas: painel-galpao.js põe este arquivo no lugar do marcador PAINEL_SEPARACAO_WMS, logo depois do PAINEL_ATUALIZA e antes
   do carregarLista. Roda no navegador, dentro do <script> do painel: usa $, esc, postJson e WMS_LIGADO de lá; quem chama
   carregarPosWms, locSepHtml e temLocSep são o carregarSeparacao e o carregarSepPedido da gaveta.
   O dono (05/12): "Vi que ainda tem na tela de separar, os locais antigos"; e, escolhendo: "A lista da posição usando o WMS
   fica só visual pra facilitar. Pra realmente usar no sistema, tem que passar pelos bipes de separação da posição e de
   produto". Com o WMS ligado, a gaveta mostra as POSIÇÕES DO WMS de cada produto (a contagem desta empresa, fora a área de
   defeito — rotas-galpao-separacao › /separar-posicoes), com a quantidade, no lugar do local velho do Bling; diz que é só
   consulta e aponta o 📍 Pela posição; e o 🖨️ Imprimir some (separar pelo papel não tira a peça da posição no WMS — o 📍
   Mapeamento continuaria dizendo que ela está lá, e a ✅ aprovação veria "acima do Bling"). Desligado (a AMB): como era. */
let sepPosWms = null, sepPosErro = '';   /* SKU → [{ endereco, qtd }] da última carga da gaveta; o erro dela */
/* (Codex #1148) em lotes: a rota aceita até 2.000 SKUs por vez (MAX_SKUS_POSICOES), e a separação de hoje não tem teto — com
   mais que isso num pedido só, a lista inteira ficava "WMS ?" */
const POS_LOTE = 1000;
async function carregarPosWms(skus){
  sepPosWms = null; sepPosErro = '';
  if (!WMS_LIGADO) return;
  const lista = Array.from(new Set((skus || []).filter((s) => s && s !== '(sem SKU)')));
  const todas = {};
  try {
    for (let i = 0; i < lista.length; i += POS_LOTE) {
      const r = await postJson('{{PREFIXO}}/separar-posicoes', { skus: lista.slice(i, i + POS_LOTE) });
      if (!(r && r.ok && r.posicoes)) { sepPosErro = (r && r.erro) || 'sem resposta'; return; }
      Object.assign(todas, r.posicoes);
    }
    sepPosWms = todas;
  } catch (e) { sepPosErro = e.message || 'sem resposta do servidor'; }
}
/* a célula do local de um item (`cls`: 'loc' na visão por produto, 'l' na por pedido) */
function locSepHtml(it, cls){
  if (!WMS_LIGADO) return '<div class="' + cls + (it.loc ? '' : ' vazia') + '">' + (it.loc ? esc(it.loc) : '—') + '</div>';
  const ps = sepPosWms && sepPosWms[it.sku];
  if (!ps) return '<div class="' + cls + ' vazia" title="não consegui ler as posições do WMS' + (sepPosErro ? ': ' + esc(sepPosErro) : '') + '">WMS ?</div>';
  if (!ps.length) return '<div class="' + cls + ' vazia" title="sem posição no WMS (ainda não contado no 📍 Mapeamento)">sem WMS</div>';
  return '<div class="' + cls + '" title="posições do WMS (quantidade contada) — só consulta">' + ps.map((p) => esc(p.endereco) + ' <span style="opacity:.75">(' + p.qtd + ')</span>').join('<br>') + '</div>';
}
function temLocSep(it){ return WMS_LIGADO ? !!(sepPosWms && sepPosWms[it.sku] && sepPosWms[it.sku].length) : !!it.loc; }
if (WMS_LIGADO) {
  const pr = document.querySelector('#sep .sepfoot button[onclick="imprimirSeparacao()"]'); if (pr) pr.style.display = 'none';
  const vs = document.querySelector('#sep .sepviews');
  /* no celular, o produto vai pra linha de baixo das posições: elas são mais largas que o local velho, e na mesma linha o SKU
     ficava com ~20 px em 320 e o EAN saía cortado (em 360, sem o último número — número errado é pior que ausente) */
  /* 06/12 (2) — o 📋 Separar do alto abre direto o 📍 Pela posição. O dono, da gaveta: "Nessa 1a tela da separação q ja aparece,
     deixa configurado pra vir de início separacao pela posicao" e "Acho q ja pode abrir direto entao". A consulta (por produto /
     por pedido) continua nesta gaveta: o 🔎 da tela do Separar volta pro painel com #separacao, e ela abre (depois do script
     inteiro — a gaveta usa o que vem mais abaixo dele); o #separacao sai do endereço, e recarregar não abre de novo */
  const bt = document.querySelector('.sbtools button[onclick="abrirSeparacao()"]');
  if (bt) { bt.onclick = () => { location.href = '{{PREFIXO}}/separar'; }; bt.title = 'separar pela posição: a lista diz de qual posição tirar cada peça'; }
  if (location.hash === '#separacao') { history.replaceState(null, '', location.pathname + location.search); setTimeout(() => abrirSeparacao(), 0); }
  if (vs) vs.insertAdjacentHTML('afterend', '<style>@media(max-width:720px){#sep .seprow,#sep .sep-ped .sit{flex-wrap:wrap}#sep .seprow .meta,#sep .sep-ped .sit .m{flex:1 1 100%}}</style><div class="sepaviso" style="margin:0 16px 8px;padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--mut);font-size:13px;line-height:1.35">👁️ <b style="color:var(--tx)">Só consulta</b>, com as posições do WMS. Pra separar (e o WMS baixar a peça), use <b style="color:var(--tx)">📍 Pela posição</b>: bipa a posição e o produto.</div>');
}
