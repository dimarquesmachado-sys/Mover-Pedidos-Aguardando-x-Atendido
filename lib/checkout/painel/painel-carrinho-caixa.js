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
   (`fora_da_caixa`, sem `caixa`) ganha o selo "✋ fora da caixa · carrinho 1" e não pede bipe de caixa.
   13/12 (Codex, revisão de 13/12, item 2.5: "Na tela de embalagem, uma falha inicial na consulta da caixa também permite seguir pela
   conferência tradicional sem aviso. Avisar o operador e exigir nova conferência nos pedidos que exigem CAR") A CONSULTA QUE FALHOU não
   é "este pedido não tem caixa": o alto do pedido diz (⚠️ caixa do carrinho não conferida), e o bipe seguinte PERGUNTA DE NOVO antes
   de valer — a consulta que voltou a responder passa a pedir a caixa, mesmo no pedido aberto antes. A que continua falhando não prende
   o checkout (#1251): depois da 2ª, o bipe segue e só pergunta de novo a cada REFAZ_FALHA ms (quem segura o pedido sem a separação é
   a trava da finalização).
   25/12 (auditoria do Codex A011 — "a troca de caixa ainda permite contar e imprimir antes da reconferência") A CONFERÊNCIA É DA VERSÃO DA
   CAIXA (`rev`: a lista e quantas trocas o pedido teve nela — 01 → 03 → 01 não é a mesma). Com a lista ainda separando, o bipe do
   PRODUTO também pergunta a caixa de agora antes de contar (no máximo a cada RECONFERE ms, e conta sozinho quando ela responde). A
   conferida que caiu, ou a caixa que apareceu depois de já ter contado sem ela: as peças contadas ZERAM e a tela pede a caixa de novo.
   E o finalizar pergunta ao servidor antes de imprimir (painel-trava-separacao.js) */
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
  catch (e) { r = null; }   /* (sem resposta — abaixo: a consulta falhou) */
  finally { ped._caixasPend = false; ped._caixasEm = Date.now(); if (tm) clearTimeout(tm); }   /* (Codex no #1804: o intervalo conta da RESPOSTA — da pergunta, a que demora mais que ele perguntava de novo no bipe repetido, sem fim e sem contar) */
  if (!r || !r.ok || !Array.isArray(r.caixas)) { caixaFalhou(ped); return; }
  if (typeof medirDoPedido === 'function') medirDoPedido(ped, r.medir);   /* (24/12: o produto que não coube, a medir — painel-medir-produto.js) */
  const tinhaFalhado = !!ped._caixasFalhas;
  ped._caixasFalhas = 0;
  const recontou = conferidasDeAgora(ped, r.caixas);
  if (!r.caixas.length && !ped._caixas) { if (tinhaFalhado) redesenharCaixa(ped); return; }   /* (a conferida de novo — reconferir — troca até pra nenhuma; a que tinha falhado tira o aviso) */
  ped._caixas = r.caixas;
  redesenharCaixa(ped);
  if (recontou && pedidoAtual === ped) {
    if (typeof renderItens === 'function') renderItens();
    const pede = caixasAConferir(ped);
    beep(false); toast('⚠️ a caixa do 🛒 carrinho deste pedido mudou em outro aparelho — ' + (pede.length ? 'bipe a ' + pede.map(nomeCaixa).join(' e a ') + ' e confira' : 'confira') + ' os produtos de novo', 6000);
  }
}
/* (A011) as conferidas contra as caixas de agora: a que não é mais a mesma (outra caixa, outra versão, saiu da lista) cai. Caiu alguma, ou
   se contou sem caixa nenhuma conferida e agora ele tem uma: o contado zera → true (zerou). A caixa a MAIS (o resto que veio noutra lista)
   não mexe no que foi contado pela que continua valendo */
function conferidasDeAgora(p, caixas){
  const ok = p._caixasOk || {}, tinha = Object.keys(ok);
  const caiu = tinha.filter((cod) => marcaDaCaixa(caixas, cod) !== ok[cod]);
  for (const cod of caiu) delete ok[cod];
  if (!caiu.length && (tinha.length || !caixasAConferir({ _caixas: caixas }).length)) return false;
  let zerou = false;
  for (const u of p.unidades || []) {
    if (u.bipado > 0 || (Array.isArray(u.vb) && u.vb.some((n) => n > 0))) zerou = true;
    u.bipado = 0; if (Array.isArray(u.vb)) u.vb = u.vb.map(() => 0);
  }
  return zerou;
}
/* a versão da caixa `cod` em todas as listas do pedido → 'rev' | 'rev+rev' | '' (não está em nenhuma) | 1 (a resposta sem a versão) */
function marcaDaCaixa(caixas, cod){ const d = caixas.filter((c) => c && c.caixa === cod); return d.length && !d[0].rev ? 1 : d.map((c) => c.rev).sort().join('+'); }
/* (A011) o bipe do PRODUTO com a lista ainda separando: pergunta a caixa de agora e só então conta — o mesmo bipe, sozinho (a quantidade
   que a pessoa mudou enquanto isso é de outro bipe: aí pede de novo). Sem resposta, conta: antes de imprimir o servidor confere */
function reverAntesDeContar(p, code, doBling){
  if (!(Array.isArray(p._caixas) && p._caixas.some((c) => c && c.aberta)) || (p._caixasEm && Date.now() - p._caixasEm < RECONFERE)) return false;
  const campo = () => String(($('qtdConf') || {}).value || ''), q = campo();
  p._caixasEm = Date.now();
  caixaDoCarrinho(p).then(() => {
    if (pedidoAtual !== p) return;
    if (campo() !== q) { beep(false); toast('⚠️ a quantidade mudou enquanto conferia a caixa — bipe de novo', 3000); return; }
    onScan(code, doBling);
  });
  return true;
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
/* (13/12 — item 2.5) a consulta das caixas FALHOU (sem resposta, o prazo, a resposta de erro). Quem já sabia as caixas do pedido continua
   com elas (o bipe recusa como antes); quem não sabia fica marcado: o alto do pedido avisa, e o bipe seguinte pergunta de novo */
function caixaFalhou(ped){
  if (Array.isArray(ped._caixas)) return;
  ped._caixasFalhas = (ped._caixasFalhas || 0) + 1;
  ped._caixasFalhouEm = Date.now();
  if (pedidoAtual !== ped) return;
  redesenharCaixa(ped);
  /* (a 1ª falha: o bipe seguinte pergunta de novo; continuando a falhar, o bipe segue e a pergunta volta de tempos em tempos — reconferirFalha) */
  const msg = ped._caixasFalhas > 1 ? '⚠️ a consulta da caixa do 🛒 carrinho continua falhando — o bipe segue: confira a caixa pela etiqueta (tento de novo daqui a pouco)'
    : '⚠️ não consegui conferir se este pedido está numa caixa do 🛒 carrinho — o próximo bipe confere de novo';
  toast(msg, 4000);
}
/* o bipe no pedido cuja consulta falhou: pergunta de novo antes de valer — a 1ª vez, logo; se continua falhando, no máximo a cada
   REFAZ_FALHA ms (a consulta que não volta não prende o checkout — #1251) → true quando foi perguntar (o bipe espera) */
const REFAZ_FALHA = 30000;
function reconferirFalha(p){
  if (!p || p._caixasPend || !p._caixasFalhas) return false;
  if (p._caixasFalhas > 1 && Date.now() - p._caixasFalhouEm < REFAZ_FALHA) return false;
  caixaDoCarrinho(p);
  beep(false); toast('⏳ a consulta da caixa do carrinho deste pedido tinha falhado — conferindo de novo, bipe em um instante', 3000);
  return true;
}
/* (item 4 parte B) a etiqueta de uma caixa do carrinho → o código dela ("car-1-3" → "CAR-1-03") | null (não é caixa: pode ser SKU) */
function caixaCod(txt){ const m = /^CAR-([1-9])-(\d{1,2})$/.exec(String(txt == null ? '' : txt).trim().toUpperCase()); return m && Number(m[2]) >= 1 ? 'CAR-' + m[1] + '-' + String(Number(m[2])).padStart(2, '0') : null; }
const nomeCaixa = (cod) => 'caixa ' + String(cod).slice(-2) + ' do carrinho ' + String(cod).split('-')[1];
/* as caixas do pedido que pedem o bipe: com peça posta e não liberada */
function caixasAConferir(p){ return (p && Array.isArray(p._caixas) ? p._caixas : []).filter((c) => c && c.caixa && !c.liberada && Number(c.postos) > 0).map((c) => c.caixa); }   /* (12/12: o fora da caixa não tem caixa pra bipar) */
/* o bipe no pedido aberto (o onScan pergunta ANTES do produto) → true quando foi tratado aqui (a caixa, ou o produto antes da caixa) */
function caixaNoBipe(code, doBling){
  const p = pedidoAtual;
  if (!p) return false;
  if (p._caixasPend) { beep(false); toast('⏳ conferindo a caixa do carrinho deste pedido — bipe de novo em um instante', 3000); return true; }
  if (reconferirFalha(p)) return true;   /* (13/12 — item 2.5: a consulta que falhou não é "sem caixa") */
  const cod = caixaCod(code), todas = caixasAConferir(p), ok = p._caixasOk || (p._caixasOk = {});
  if (cod) {
    if (todas.indexOf(cod) < 0) { if (reconferir(p)) return true; beep(false); toast('⚠️ a ' + nomeCaixa(cod) + ' NÃO é deste pedido' + (todas.length ? ' — a dele é a ' + todas.map(nomeCaixa).join(' e a ') : ''), 4000); return true; }
    if (!ok[cod]) { ok[cod] = marcaDaCaixa(p._caixas, cod); redesenharCaixa(p); }
    /* (14/12, R03) a lista ainda separa: a caixa pode mudar em outro aparelho — confere a de agora por trás (no máximo a cada RECONFERE ms);
       mudou, o selo e o bipe dos produtos passam a pedir a nova (e a finalização confere no servidor) */
    if (p._caixas.some((c) => c && c.aberta) && !(p._caixasEm && Date.now() - p._caixasEm < RECONFERE)) { p._caixasEm = Date.now(); caixaDoCarrinho(p); }
    const resta = todas.filter((c) => !ok[c]);
    beep(true); toast('✅ ' + nomeCaixa(cod) + ' conferida — ' + (resta.length ? 'falta bipar a ' + resta.map(nomeCaixa).join(' e a ') : 'bipe os produtos'), 3000);
    return true;
  }
  const falta = todas.filter((c) => !ok[c]);
  if (!falta.length && reverAntesDeContar(p, code, doBling)) return true;   /* (25/12, A011) */
  if (!falta.length) return typeof medirNoBipe === 'function' && medirNoBipe(code);   /* (24/12: o que não coube espera a 📏) */
  if (reconferir(p)) return true;   /* (Codex #1258: a caixa pode ter mudado, ou ele ficado fora dela) */
  beep(false); toast('🛒 bipe antes a ' + falta.map(nomeCaixa).join(' e a ') + ' (a caixa do carrinho com as peças deste pedido)', 4000);
  return true;
}
/* 14/12 (revisão do Codex de 14/12, R03: "a caixa do pedido muda em outro aparelho e a tela aberta continua aceitando a de antes; aberta
   antes da 1ª peça, aceita até sem CAR; a finalização não diz qual caixa foi conferida") A FINALIZAÇÃO DIZ QUAIS CAIXAS FORAM CONFERIDAS
   (`caixas`) — o servidor confere se são as de agora (rotas-galpao-separacao › travaDaFinalizacao) e, se não são, recusa com
   `caixa_mudou`: o painel esquece as conferidas e pergunta de novo — o selo e o bipe pedem a de agora */
/* (25/12, A011) cada uma com a versão conferida; e, recusada, as que não valem mais caem na pergunta (conferidasDeAgora), com o contado */
function caixasDaFinalizacao(p){ const ok = (p && p._caixasOk) || {}; return { caixas: [].concat(...Object.keys(ok).map((c) => (ok[c] === 1 ? [c] : ok[c].split('+').map((v) => c + '|' + v)))) }; }
function caixaRecusadaNaFinalizacao(p, r){ if (!p || !r || !r.caixa_mudou) return; caixaDoCarrinho(p); }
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
  if (pedidoAtual && String(pedidoAtual.bling_id) === String(naFila[0].id)) { (pedidoAtual._caixasOk || (pedidoAtual._caixasOk = {}))[cod] = marcaDaCaixa([Object.assign({}, naFila[0], { caixa: cod })], cod); redesenharCaixa(pedidoAtual); }
  return true;
}
/* o selo no alto do pedido: a caixa (o número grande) e o carrinho — a mais nova primeiro; a lista que ainda separa, dita */
function htmlCaixaDoCarrinho(p){
  /* (13/12 — item 2.5) a consulta falhou e não se sabe se o pedido tem caixa: o aviso fica no alto dele até ela responder */
  if (p && p._caixasFalhas && !Array.isArray(p._caixas)) return '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #f59e0b;border-radius:8px;background:#2a1f0a;color:#fbbf24;font-weight:700;white-space:nowrap" ' +
    'title="a consulta da caixa do carrinho deste pedido falhou — o sistema pergunta de novo no bipe">⚠️ caixa do carrinho não conferida</span>';
  const cx = p && Array.isArray(p._caixas) ? p._caixas : [];
  /* (12/12, o "não coube") o pedido que ficou FORA DA CAIXA: as peças estão com o carrinho (na mão, em cima dele) — sem caixa pra bipar */
  return cx.map((c) => !c.caixa ? '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #f59e0b;border-radius:8px;background:#2a1f0a;color:#fbbf24;font-weight:700;white-space:nowrap" title="não coube em caixa livre do carrinho ' +
    esc(c.carrinho) + ': as peças estão com o carrinho, fora das caixas">✋ fora da caixa · carrinho ' + esc(c.carrinho) + (c.aberta ? ' ⏳' : '') + '</span>' : '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border:1px solid #38bdf8;border-radius:8px;background:#10293a;color:#7dd3fc;font-weight:700;white-space:nowrap" title="separado no carrinho ' +
    esc(c.carrinho) + (c.aberta ? ' — a lista ainda está separando' : '') + (c.liberada ? ' — liberada' + (c.liberada.quem ? ' por ' + esc(c.liberada.quem) : '') + ': as peças foram pra embalagem' : '') + '">🛒 caixa ' + esc(String(c.caixa).slice(-2)) + ' · carrinho ' + esc(c.carrinho) + (c.aberta ? ' ⏳' : '') +
    (c.liberada ? ' · 🔓 já tirada da caixa' : '') + (p._caixasOk && p._caixasOk[c.caixa] ? ' ✅' : !c.liberada && Number(c.postos) > 0 ? ' · bipe a caixa' : '') + '</span>').join('');   /* (item 4 parte B: a conferida ✅; a que pede o bipe, dita) */   /* (Codex, revisão de 11/12 — item 4: a caixa liberada antes do checkout — outro pedido pode estar nela) */
}
