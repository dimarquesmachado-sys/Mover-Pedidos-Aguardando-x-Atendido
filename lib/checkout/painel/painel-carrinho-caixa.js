/* lib/checkout/painel/painel-carrinho-caixa.js — A CAIXA DO 🛒 CARRINHO NO CHECKOUT (08/12/2026, passo 7d do WMS — docs/NORTE-WMS.md)
   Trecho do painel do galpão (lib/checkout/painel/painel-galpao.html), separado pra o modelo não passar do teto de ~3.000 linhas:
   painel-galpao.js põe este arquivo no marcador PAINEL_SEPARACAO_WMS, depois do painel-ean-bling.js. Roda no navegador, dentro do
   <script> do painel: usa $, esc, api, pedidoAtual e WMS_LIGADO de lá.
   O dono (06/12): "vc poderá atribuir cada pedido e seus produtos a uma caixa". Separado com o carrinho (passos 7b e 7c), o pedido
   está numa caixa: ao abrir o pedido, o checkout pergunta (rotas-galpao-separacao › /separar-caixas-do-pedido) e mostra no alto
   "🛒 caixa 03 · carrinho 1" — quem confere pega a caixa certa. Sem o WMS, sem carrinho ou sem resposta: o checkout segue como
   sempre (a caixa é uma ajuda; a trava da separação é que segura o pedido).
   11/12 (Codex, revisão de 11/12 — item 4 parte B; o dono: "acho ideal bipar a caixa do carrinho, o endereco, pra ter certeza q o
   estoquista ta pegando os produtos corretos para o pedido") O BIPE DA CAIXA: o pedido com peça numa caixa do carrinho (não liberada)
   pede o bipe dela ANTES dos produtos — a caixa errada é recusada (diz qual é a dele), e o produto bipado antes também; bipada, o selo
   marca ✅. Bipar a caixa na busca da lista abre o pedido dela (o da fila deste checkout). A caixa continua sendo liberada pelo checkout
   concluído. Usa também beep, toast, selecionar, listaCache e onBusca do painel.
   12/12 (o "não coube" — lib/galpao-separacao › trocarCaixa): o pedido que trocou de caixa aparece na nova; o que ficou FORA DA CAIXA
   (`fora_da_caixa`, sem `caixa`) ganha o selo "✋ fora da caixa · carrinho 1" e não pede bipe de caixa. */
const CAIXA_ESPERA = 8000;   /* (#1251) quanto o bipe espera a pergunta das caixas, no máximo */
/* o pedido aberto (`ped`, o do selecionar): pergunta as caixas e, se ele ainda é o aberto, mostra */
async function caixaDoCarrinho(ped){
  if (!WMS_LIGADO || !ped || ped.bling_id == null) return;
  let r = null;
  ped._caixasPend = true;   /* (Codex, revisão de 11/12: enquanto a pergunta não volta, o bipe espera — senão o produto passa antes da caixa) */
  /* (#1251) a pergunta que não volta não prende o pedido: em CAIXA_ESPERA ms ela desiste — sem resposta, o checkout segue como sempre */
  const ac = typeof AbortController === 'function' ? new AbortController() : null, tm = ac ? setTimeout(() => ac.abort(), CAIXA_ESPERA) : null;
  if (!ped._caixasEm) ped._caixasEm = Date.now();   /* (Codex #1258: a hora da última pergunta — reconferir) */
  try { r = await api('{{PREFIXO}}/separar-caixas-do-pedido?id=' + encodeURIComponent(ped.bling_id), ac ? { signal: ac.signal } : undefined); }
  catch (e) { return; }   /* (sem resposta: sem a caixa — o checkout segue como sempre) */
  finally { ped._caixasPend = false; if (tm) clearTimeout(tm); }
  if (!r || !r.ok || !Array.isArray(r.caixas) || (!r.caixas.length && !ped._caixas)) return;   /* (a conferida de novo — reconferir — troca até pra nenhuma) */
  ped._caixas = r.caixas;
  redesenharCaixa(ped);
}
/* (Codex #1258) A CAIXA DA LISTA QUE AINDA SEPARA PODE MUDAR: o "não coube" (lib/galpao-separacao › trocarCaixa) passa o pedido pra outra
   caixa, ou deixa ele fora dela, com o pedido já aberto aqui. O bipe que não bate com o guardado pergunta de novo ANTES de recusar —
   só quando alguma caixa dele é de lista aberta (a fechada não muda mais), e no máximo uma vez a cada RECONFERE ms (sem resposta, o
   bipe seguinte recusa como antes) → true quando foi perguntar (o bipe espera) */
const RECONFERE = 5000;
function reconferir(p){
  if (!p || p._caixasPend || !(Array.isArray(p._caixas) && p._caixas.some((c) => c && c.aberta))) return false;
  if (p._caixasEm && Date.now() - p._caixasEm < RECONFERE) return false;
  p._caixasEm = Date.now();
  caixaDoCarrinho(p);
  beep(false); toast('⏳ conferindo de novo a caixa do carrinho deste pedido (a lista ainda separa) — bipe de novo em um instante', 3000);
  return true;
}
function redesenharCaixa(p){ if (pedidoAtual === p) { const el = $('cxCarrinho'); if (el) el.innerHTML = htmlCaixaDoCarrinho(p); } }
/* (item 4 parte B) a etiqueta de uma caixa do carrinho → o código dela ("car-1-3" → "CAR-1-03") | null (não é caixa: pode ser SKU) */
function caixaCod(txt){ const m = /^CAR-([1-9])-(\d{1,2})$/.exec(String(txt == null ? '' : txt).trim().toUpperCase()); return m && Number(m[2]) >= 1 ? 'CAR-' + m[1] + '-' + String(Number(m[2])).padStart(2, '0') : null; }
const nomeCaixa = (cod) => 'caixa ' + String(cod).slice(-2) + ' do carrinho ' + String(cod).split('-')[1];
/* as caixas do pedido que pedem o bipe: com peça posta e não liberada */
function caixasAConferir(p){ return (p && Array.isArray(p._caixas) ? p._caixas : []).filter((c) => c && c.caixa && !c.liberada && Number(c.postos) > 0).map((c) => c.caixa); }   /* (12/12: o fora da caixa não tem caixa pra bipar) */
/* o bipe no pedido aberto (o onScan pergunta ANTES do produto) → true quando foi tratado aqui (a caixa, ou o produto antes da caixa) */
function caixaNoBipe(code){
  const p = pedidoAtual;
  if (!p) return false;
  if (p._caixasPend) { beep(false); toast('⏳ conferindo a caixa do carrinho deste pedido — bipe de novo em um instante', 3000); return true; }
  const cod = caixaCod(code), todas = caixasAConferir(p), ok = p._caixasOk || (p._caixasOk = {});
  if (cod) {
    if (todas.indexOf(cod) < 0) { if (reconferir(p)) return true; beep(false); toast('⚠️ a ' + nomeCaixa(cod) + ' NÃO é deste pedido' + (todas.length ? ' — a dele é a ' + todas.map(nomeCaixa).join(' e a ') : ''), 4000); return true; }
    if (!ok[cod]) { ok[cod] = 1; redesenharCaixa(p); }
    const resta = todas.filter((c) => !ok[c]);
    beep(true); toast('✅ ' + nomeCaixa(cod) + ' conferida — ' + (resta.length ? 'falta bipar a ' + resta.map(nomeCaixa).join(' e a ') : 'bipe os produtos'), 3000);
    return true;
  }
  const falta = todas.filter((c) => !ok[c]);
  if (!falta.length) return false;
  if (reconferir(p)) return true;   /* (Codex #1258: a caixa pode ter mudado, ou ele ficado fora dela) */
  beep(false); toast('🛒 bipe antes a ' + falta.map(nomeCaixa).join(' e a ') + ' (a caixa do carrinho com as peças deste pedido)', 4000);
  return true;
}
/* bipar a caixa na BUSCA da lista: abre o pedido dela (o que está na fila deste checkout) — e a caixa já vale como conferida */
async function caixaNoBusca(el){
  const cod = caixaCod(el && el.value);
  if (!cod || !WMS_LIGADO) return false;
  el.value = ''; onBusca('');
  let r = null;
  try { r = await api('{{PREFIXO}}/separar-pedido-da-caixa?caixa=' + encodeURIComponent(cod)); }
  catch (e) { beep(false); toast('⚠️ não deu pra achar o pedido da ' + nomeCaixa(cod) + ': ' + e.message, 4000); return true; }
  const naFila = (r && r.ok && Array.isArray(r.pedidos) ? r.pedidos : []).filter((x) => listaCache.some((y) => String(y.id) === String(x.id)));
  if (naFila.length !== 1) { beep(false); toast(naFila.length ? '⚠️ a ' + nomeCaixa(cod) + ' tem ' + naFila.length + ' pedidos (' + naFila.map((x) => x.numero).join(', ') + ') — abra pelo número' : '⚠️ a ' + nomeCaixa(cod) + ' não tem pedido na fila deste checkout', 4000); return true; }
  beep(true);
  await selecionar(naFila[0].id);
  if (pedidoAtual && String(pedidoAtual.bling_id) === String(naFila[0].id)) { (pedidoAtual._caixasOk || (pedidoAtual._caixasOk = {}))[cod] = 1; redesenharCaixa(pedidoAtual); }
  return true;
}
/* o selo no alto do pedido: a caixa (o número grande) e o carrinho — a mais nova primeiro; a lista que ainda separa, dita */
function htmlCaixaDoCarrinho(p){
  const cx = p && Array.isArray(p._caixas) ? p._caixas : [];
  /* (12/12, o "não coube") o pedido que ficou FORA DA CAIXA: as peças estão com o carrinho (na mão, em cima dele) — sem caixa pra bipar */
  return cx.map((c) => !c.caixa ? '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #f59e0b;border-radius:8px;background:#2a1f0a;color:#fbbf24;font-weight:700;white-space:nowrap" title="não coube em caixa livre do carrinho ' +
    esc(c.carrinho) + ': as peças estão com o carrinho, fora das caixas">✋ fora da caixa · carrinho ' + esc(c.carrinho) + (c.aberta ? ' ⏳' : '') + '</span>' : '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #38bdf8;border-radius:8px;background:#10293a;color:#7dd3fc;font-weight:700;white-space:nowrap" title="separado no carrinho ' +
    esc(c.carrinho) + (c.aberta ? ' — a lista ainda está separando' : '') + (c.liberada ? ' — liberada' + (c.liberada.quem ? ' por ' + esc(c.liberada.quem) : '') + ': as peças foram pra embalagem' : '') + '">🛒 caixa ' + esc(String(c.caixa).slice(-2)) + ' · carrinho ' + esc(c.carrinho) + (c.aberta ? ' ⏳' : '') +
    (c.liberada ? ' · 🔓 já tirada da caixa' : '') + (p._caixasOk && p._caixasOk[c.caixa] ? ' ✅' : !c.liberada && Number(c.postos) > 0 ? ' · bipe a caixa' : '') + '</span>').join('');   /* (item 4 parte B: a conferida ✅; a que pede o bipe, dita) */   /* (Codex, revisão de 11/12 — item 4: a caixa liberada antes do checkout — outro pedido pode estar nela) */
}
