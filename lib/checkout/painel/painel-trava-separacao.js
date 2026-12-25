/* lib/checkout/painel/painel-trava-separacao.js — A TRAVA DO WMS NO CHECKOUT (07/12/2026)
   Trecho do painel do galpão (lib/checkout/painel/painel-galpao.html), separado pra o modelo não passar do teto de ~3.000 linhas:
   painel-galpao.js põe este arquivo logo depois do painel-separacao-wms.js, no marcador PAINEL_SEPARACAO_WMS. Roda no navegador,
   dentro do <script> do painel: usa $, esc, api, postJson, souAdmin, toast, pedidoAtual e WMS_LIGADO de lá.
   O dono: "Não se libera pedido sem q o produto do pedido tenha sido separado seguindo o wms separação. A não ser q não tenha WMS.
   Se tiver sem WMS, manda o funcionário informar e só depois libera". Com o WMS ligado, o finalizar() pergunta ANTES de imprimir a
   etiqueta (rotas-galpao-separacao › /separar-do-pedido): separado pelas listas (ou liberado, ou da fila de antes da trava, ou Full
   do ML) segue; senão o quadro diz o que falta separar e manda pro 📍 Pela posição — e o admin libera, com o motivo (a finalização
   confere de novo no servidor). Desligado (a AMB): como era. */
/* o pedido aberto (`ped`, o pedidoAtual do finalizar) pode ser finalizado? → true (segue) | false (fica: o quadro diz o porquê).
   (Codex #1173) Outro pedido aberto enquanto ela respondia (ou com o quadro dela aberto): false — o finalizar seguiria imprimindo
   o outro, que ela não conferiu */
async function travaSeparacao(ped){
  if (!WMS_LIGADO) return true;
  const id = ped && ped.bling_id;
  let r = null;
  /* (25/12, A011) com as caixas do 🛒 carrinho conferidas: a que mudou em outro aparelho não imprime — a tela pede a de agora */
  try { r = await api('{{PREFIXO}}/separar-do-pedido?id=' + encodeURIComponent(id) + '&caixas=' + encodeURIComponent(caixasDaFinalizacao(ped).caixas.join(','))); }
  catch (e) { r = { ok: false, erro: 'sem resposta do servidor (' + e.message + ')' }; }
  if (r && r.caixa_mudou && r.ok) { if (pedidoAtual === ped) { beep(false); toast('🛒 ' + r.erro, 6000); } caixaRecusadaNaFinalizacao(ped, r); return false; }
  const seguiu = !!(r && r.ok && r.pode), pode = seguiu || await new Promise((volta) => mostrarTravaSeparacao(id, r || {}, volta));
  if (pode && !seguiu && pedidoAtual === ped) return travaSeparacao(ped);   /* (o admin liberou a separação: a caixa ainda se confere) */
  return pode && pedidoAtual === ped;
}
function mostrarTravaSeparacao(id, r, volta){
  const md = $('modal');
  const falta = Array.isArray(r.falta) ? r.falta : [];
  const motivo = !r.ok ? '⚠️ Não deu pra conferir a separação pelo WMS: ' + esc(r.erro || 'sem resposta') + '. Tente de novo.'
    : r.sem_lista ? 'Este pedido <b>não foi separado pelo WMS</b>: não está em nenhuma lista de separação.'
    : 'Falta separar pelo WMS:<ul style="margin:6px 0;padding-left:18px">' + falta.map((x) => '<li><b>' + esc(x.sku) + '</b> — <b>' + x.pego + ' de ' + x.precisa + '</b> separada(s)' +
        (x.mudou ? ' <b>· o pedido mudou</b>' : '') + (x.na_mao ? ' <b>· 🛒 tem peça na mão esperando a caixa do carrinho</b>' : '') +   /* (25/12, A010) */
         (x.descricao ? '<br>' + esc(String(x.descricao).slice(0, 70)) : '') + '</li>').join('') + '</ul>' +
      /* (v124) o pedido que mudou depois da lista: a diferença vai numa lista nova */
      (falta.some((x) => x.mudou) ? 'O pedido mudou depois da lista de separação: <b>crie uma lista nova</b> — a diferença entra nela (o que já foi separado vale).' : '');
  md.innerHTML = '<div class="mbox">' +
      '<div class="mtit">🔒 Separe pelo WMS antes de finalizar</div>' +
      '<div class="msub">' + motivo + (r.ok ? '<br>Separe em <b>📋 Separar → 📍 Pela posição</b> (o que está fora do WMS se conta na posição e se separa lá).' : '') + '</div>' +
      (r.ok && souAdmin() ? '<div class="msub">Admin: liberar este pedido sem a separação pelo WMS (fica registrado quem liberou e o motivo).<input id="travaMotivo" class="buscafld" style="width:100%;margin-top:8px;box-sizing:border-box" maxlength="300" placeholder="o motivo" autocomplete="off" /></div>' : '') +
      '<div class="mbtns">' +
        '<button class="btn sec" data-trava="fechar">✗ Fechar</button>' +
        (r.ok && souAdmin() ? '<button class="btn warn" data-trava="liberar">🔓 Liberar sem separação</button>' : '') +
      '</div>' +
      '<div class="msub" id="travaMsg"></div>' +
    '</div>';
  md.classList.add('show');
  const fim = (pode) => { md.onclick = null; md.classList.remove('show'); md.innerHTML = ''; volta(pode); };
  md.onclick = async (ev) => {
    const b = ev.target && ev.target.closest ? ev.target.closest('[data-trava]') : null;
    if (!b) return;
    if (b.dataset.trava === 'fechar') return fim(false);
    const mot = String(($('travaMotivo') || {}).value || '').trim();
    if (mot.length < 3) { $('travaMsg').textContent = 'escreva o motivo de liberar sem a separação pelo WMS'; return; }
    b.disabled = true;
    let x = null;
    try { x = await postJson('{{PREFIXO}}/separar-liberar', { id: String(id), motivo: mot }); } catch (e) { x = { ok: false, erro: e.message }; }
    b.disabled = false;
    if (x && x.ok) { toast('🔓 liberado sem a separação pelo WMS — fica registrado'); return fim(true); }
    $('travaMsg').textContent = (x && x.erro) || 'não liberou — tente de novo';
  };
}

/* (07/12, Codex #1173) a aba da impressão que o finalizar abre DEPOIS da pergunta da trava: se o servidor demorou, o clique do
   operador já venceu e o navegador bloqueia a aba (window.open devolve null). abrirAbaImpressao marca; o quadro "saíram certas?"
   (abrirConfirmacao) diz, e o 🖨 Reimprimir dele abre a aba num clique novo */
let abaImpressaoBloqueada = false;
function abrirAbaImpressao(url){ const w = window.open(url, '_blank'); if (!w) abaImpressaoBloqueada = true; return w; }
function avisoAbaBloqueada(){ const b = abaImpressaoBloqueada; abaImpressaoBloqueada = false; return b; }
