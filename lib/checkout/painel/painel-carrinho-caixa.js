/* lib/checkout/painel/painel-carrinho-caixa.js — A CAIXA DO 🛒 CARRINHO NO CHECKOUT (08/12/2026, passo 7d do WMS — docs/NORTE-WMS.md)
   Trecho do painel do galpão (lib/checkout/painel/painel-galpao.html), separado pra o modelo não passar do teto de ~3.000 linhas:
   painel-galpao.js põe este arquivo no marcador PAINEL_SEPARACAO_WMS, depois do painel-ean-bling.js. Roda no navegador, dentro do
   <script> do painel: usa $, esc, api, pedidoAtual e WMS_LIGADO de lá.
   O dono (06/12): "vc poderá atribuir cada pedido e seus produtos a uma caixa". Separado com o carrinho (passos 7b e 7c), o pedido
   está numa caixa: ao abrir o pedido, o checkout pergunta (rotas-galpao-separacao › /separar-caixas-do-pedido) e mostra no alto
   "🛒 caixa 03 · carrinho 1" — quem confere pega a caixa certa. Sem o WMS, sem carrinho ou sem resposta: o checkout segue como
   sempre (a caixa é uma ajuda; a trava da separação é que segura o pedido). */
/* o pedido aberto (`ped`, o do selecionar): pergunta as caixas e, se ele ainda é o aberto, mostra */
async function caixaDoCarrinho(ped){
  if (!WMS_LIGADO || !ped || ped.bling_id == null) return;
  let r = null;
  try { r = await api('{{PREFIXO}}/separar-caixas-do-pedido?id=' + encodeURIComponent(ped.bling_id)); }
  catch (e) { return; }   /* (sem resposta: sem a caixa — o checkout segue como sempre) */
  if (!r || !r.ok || !Array.isArray(r.caixas) || !r.caixas.length) return;
  ped._caixas = r.caixas;
  if (pedidoAtual === ped) { const el = $('cxCarrinho'); if (el) el.innerHTML = htmlCaixaDoCarrinho(ped); }
}
/* o selo no alto do pedido: a caixa (o número grande) e o carrinho — a mais nova primeiro; a lista que ainda separa, dita */
function htmlCaixaDoCarrinho(p){
  const cx = p && Array.isArray(p._caixas) ? p._caixas : [];
  return cx.map((c) => '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #38bdf8;border-radius:8px;background:#10293a;color:#7dd3fc;font-weight:700;white-space:nowrap" title="separado no carrinho ' +
    esc(c.carrinho) + (c.aberta ? ' — a lista ainda está separando' : '') + (c.liberada ? ' — liberada' + (c.liberada.quem ? ' por ' + esc(c.liberada.quem) : '') + ': as peças foram pra embalagem' : '') + '">🛒 caixa ' + esc(String(c.caixa).slice(-2)) + ' · carrinho ' + esc(c.carrinho) + (c.aberta ? ' ⏳' : '') +
    (c.liberada ? ' · 🔓 já tirada da caixa' : '') + '</span>').join('');   /* (Codex, revisão de 11/12 — item 4: a caixa liberada antes do checkout — outro pedido pode estar nela) */
}
