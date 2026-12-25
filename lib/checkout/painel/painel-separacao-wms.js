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
   Mapeamento continuaria dizendo que ela está lá, e a ✅ aprovação veria "acima do Bling"). Desligado (a AMB): como era.
   (25/12) E o 📍 de cada produto no PEDIDO ABERTO (locDoPedidoHtml). O dono, com o print do Bling ("…/B-17-03-01/+9"): "o WMS mandando e
   sendo o orientador pra todo resto, checkout, separação, guarda de produto etc" — a etiquetinha mostrava o texto do Bling, cortado em
   50 letras; com o WMS ligado mostra as posições dele, com a quantidade.
   (07/12) O 📍 Pela posição abre DENTRO da gaveta (verSepPos), e é a primeira aba e a de início do 📋 Separar. */
let sepPosWms = null, sepPosErro = '';   /* SKU → [{ endereco, qtd }] da última carga da gaveta; o erro dela */
/* (Codex #1148) em lotes: a rota aceita até 2.000 SKUs por vez (MAX_SKUS_POSICOES), e a separação de hoje não tem teto — com
   mais que isso num pedido só, a lista inteira ficava "WMS ?" */
const POS_LOTE = 1000;
async function lerPosWms(skus){   /* → { posicoes: { SKU: [{ endereco, qtd }] } } | { erro } (algum lote falhou: nada vale) */
  const todas = {};
  try {
    for (let i = 0; i < skus.length; i += POS_LOTE) {
      const r = await postJson('{{PREFIXO}}/separar-posicoes', { skus: skus.slice(i, i + POS_LOTE) });
      if (!(r && r.ok && r.posicoes)) return { erro: (r && r.erro) || 'sem resposta' };
      Object.assign(todas, r.posicoes);
    }
    return { posicoes: todas };
  } catch (e) { return { erro: e.message || 'sem resposta do servidor' }; }
}
async function carregarPosWms(skus){
  sepPosWms = null; sepPosErro = '';
  if (!WMS_LIGADO) return;
  const r = await lerPosWms(Array.from(new Set((skus || []).filter((s) => s && s !== '(sem SKU)'))));
  if (r.posicoes) sepPosWms = r.posicoes; else sepPosErro = r.erro;
}
/* a célula do local de um item (`cls`: 'loc' na visão por produto, 'l' na por pedido) */
function locSepHtml(it, cls){
  if (!WMS_LIGADO) return '<div class="' + cls + (it.loc ? '' : ' vazia') + '">' + (it.loc ? esc(it.loc) : '—') + '</div>';
  const ps = sepPosWms && sepPosWms[it.sku];
  if (!ps) return '<div class="' + cls + ' vazia" title="não consegui ler as posições do WMS' + (sepPosErro ? ': ' + esc(sepPosErro) : '') + '">WMS ?</div>';
  if (!ps.length) return '<div class="' + cls + ' vazia" title="sem posição no WMS (ainda não contado no 📍 Mapeamento)">sem WMS</div>';
  return '<div class="' + cls + '" title="posições do WMS (quantidade contada) — só consulta">' + ps.map((p) => esc(p.endereco) + ' <span style="opacity:.75">(' + p.qtd + ')</span>').join('<br>') + '</div>';
}
/* (25/12) as posições do WMS dos produtos do pedido aberto (`ped._posWms`: SKU → [{ endereco, qtd }]; `_posWmsErro`: não leu). Uma
   consulta ao abrir, sem segurar a tela. Num pedido que não é mais o aberto, fica guardado nele e não redesenha */
const POS_NO_PEDIDO = 2;   /* quantas aparecem; o resto, no toque do "+N" */
async function posicoesDoPedido(ped){
  if (!WMS_LIGADO || !ped) return;
  const skus = Array.from(new Set((ped.unidades || []).map((u) => u.sku).filter(Boolean)));
  if (!skus.length) return;
  const r = await lerPosWms(skus);   /* (em lotes, a mesma da gaveta — Codex no #1810) */
  if (r.posicoes) ped._posWms = r.posicoes; else ped._posWmsErro = r.erro;
  if (pedidoAtual === ped) renderItens();
}
/* o 📍 da peça. O WMS que não leu diz isso (o texto do Bling pode estar cortado ou velho: não entra no lugar dele); o produto que o WMS
   nunca contou mostra a localização de antes, dita como do Bling */
function locDoPedidoHtml(u, ped){ const h = locDaPeca(u, ped); return WMS_LIGADO ? '<span class="locs">' + h + '</span>' : ' · ' + h; }   /* (com o WMS, na linha delas; sem, junto do EAN como era) */
function locDaPeca(u, ped){
  const doBling = String(u.loc || '').trim(), tag = (cls, txt, dica) => '<span class="' + cls + '"' + (dica ? ' title="' + esc(dica) + '"' : '') + '>📍 ' + txt + '</span>';
  if (!WMS_LIGADO) return doBling ? tag('loctag', esc(doBling)) : tag('locsem', 'sem local');
  if (ped && ped._posWmsErro) return tag('locsem', 'WMS ?', 'não consegui ler as posições do WMS: ' + ped._posWmsErro);
  const ps = ped && ped._posWms ? ped._posWms[u.sku] || [] : null;
  if (!ps) return tag('loctag', '…', 'lendo as posições do WMS');
  if (!ps.length) return doBling && doBling !== 'SEM ESTOQUE' ? tag('locsem', 'fora do WMS · Bling: ' + esc(doBling), 'este produto não tem posição no WMS') : tag('locsem', 'sem posição no WMS');
  const todas = !!(ped._posTodas && ped._posTodas[u._id]), resto = ps.length - POS_NO_PEDIDO;
  return (todas || resto <= 0 ? ps : ps.slice(0, POS_NO_PEDIDO)).map((p, i) => '<span class="loctag" title="posição no WMS (quantidade contada)">' + (i ? '' : '📍 ') + esc(p.endereco) + ' (' + p.qtd + ')</span>').join('') +
    (resto > 0 ? '<button type="button" class="locmais" onclick="verPosicoesDaPeca(' + u._id + ')">' + (todas ? 'menos' : '+' + resto) + '</button>' : '');
}
function verPosicoesDaPeca(id){
  if (!pedidoAtual) return;
  const t = pedidoAtual._posTodas || (pedidoAtual._posTodas = {});
  t[id] = !t[id]; renderItens();
  const s = document.getElementById('scan'); if (s) s.focus();   /* (o leitor continua no campo do bipe) */
}
function temLocSep(it){ return WMS_LIGADO ? !!(sepPosWms && sepPosWms[it.sku] && sepPosWms[it.sku].length) : !!it.loc; }
/* 07/12 — O 📍 PELA POSIÇÃO DENTRO DA GAVETA. O dono: "se eu clico na 3a opção PELA POSIÇÃO, meio q abre OUTRA página. deveria
   ficar tudo visível ali mesmo, sem levar pra outra URL"; "o ideal é q no checkout offline, qdo clicasse lá em SEPARAR, mostrasse
   Pela Posição de primeira também, q ele fosse tb o 1o dos botões". A tela de separar de verdade (/separar — não uma cópia) num
   quadro dentro da gaveta: a mesma sessão, o mesmo bipe, o som e a câmera do celular (o `allow`), sem a barra do WMS (ela se vê
   num quadro: separar.html › embutido). O 📦 Por produto e o 🧾 Por pedido continuam a consulta, no lugar dela; o ✕ fecha a
   gaveta e a tela fica como estava (a lista aberta, a posição) pra quando abrir de novo — a que está nas listas recarrega elas.
   `sim`: a aba dela (o quadro nasce na primeira vez) | a consulta */
function verSepPos(sim){
  const sep = document.getElementById('sep');
  if (!WMS_LIGADO || !sep) return;
  let q = document.getElementById('sepPosQuadro');
  if (sim && !q) {
    q = document.createElement('iframe');
    q.id = 'sepPosQuadro'; q.className = 'sepquadro'; q.title = 'Separar pela posição';
    q.setAttribute('allow', 'camera');   /* (a câmera do celular como leitor, como na tela) */
    q.src = '{{PREFIXO}}/separar';
    sep.insertBefore(q, document.querySelector('#sep .sepfoot'));
  } else if (sim) atualizarListasDoQuadro(q);
  if (q) q.style.display = sim ? '' : 'none';
  if (q && !sim) fecharCameraDoQuadro();
  for (const el of [document.getElementById('sepChips'), document.querySelector('#sep .sepaviso'), document.getElementById('sepInfo'), document.getElementById('sepList'), document.querySelector('#sep .sepfoot')]) if (el) el.style.display = sim ? 'none' : '';
  const p = document.getElementById('svPos');
  if (p) p.classList.toggle('on', !!sim);
  if (sim) for (const id of ['svProd', 'svPed']) { const b = document.getElementById(id); if (b) b.classList.remove('on'); }
}
/* a tela que voltou a aparecer e está nas listas: elas e o filtro de hoje de novo (numa lista, numa posição: fica como estava) */
function atualizarListasDoQuadro(q){
  const w = q.contentWindow, c = w && w.document ? w.document.getElementById('cartaListas') : null;
  if (!c || c.hidden || typeof w.carregarListas !== 'function') return;
  w.carregarListas();
  if (typeof w.carregarMkts === 'function') w.carregarMkts();
}
/* (Codex #1169) a câmera aberta no quadro fecha quando ele sai da frente (a aba da consulta, a gaveta fechada): esconder o quadro
   não esconde o documento dele, e a câmera continuaria ligada, lendo por trás. A lista e a posição da tela ficam como estavam */
function fecharCameraDoQuadro(){
  const q = document.getElementById('sepPosQuadro');
  try { const w = q && q.contentWindow; if (w && typeof w.fecharCamera === 'function') w.fecharCamera(); } catch (e) { /* (o quadro ainda carregando) */ }
}
function abrirSepPos(){ document.getElementById('sep').classList.add('on'); document.getElementById('sepback').classList.add('on'); verSepPos(true); }
if (WMS_LIGADO) {
  const pr = document.querySelector('#sep .sepfoot button[onclick="imprimirSeparacao()"]'); if (pr) pr.style.display = 'none';
  const vs = document.querySelector('#sep .sepviews');
  /* no celular, o produto vai pra linha de baixo das posições: elas são mais largas que o local velho, e na mesma linha o SKU
     ficava com ~20 px em 320 e o EAN saía cortado (em 360, sem o último número — número errado é pior que ausente) */
  /* 06/12 (2) — o 📋 Separar do alto abre direto o 📍 Pela posição. O dono, da gaveta: "Nessa 1a tela da separação q ja aparece,
     deixa configurado pra vir de início separacao pela posicao" e "Acho q ja pode abrir direto entao". (07/12) Dentro da gaveta
     (verSepPos), não mais na tela de fora. A consulta (por produto / por pedido) continua nas outras abas: o 🔎 da tela do Separar
     aberta fora (o link do WMS) volta pro painel com #separacao, e ela abre (depois do script inteiro — a gaveta usa o que vem mais
     abaixo dele); o #separacao sai do endereço, e recarregar não abre de novo */
  const bt = document.querySelector('.sbtools button[onclick="abrirSeparacao()"]');
  if (bt) { bt.onclick = () => abrirSepPos(); bt.title = 'separar pela posição: a lista diz de qual posição tirar cada peça'; }
  if (location.hash === '#separacao') { history.replaceState(null, '', location.pathname + location.search); setTimeout(() => { verSepPos(false); abrirSeparacao(); }, 0); }
  /* (07/12) as abas: o 📍 Pela posição na gaveta (não vai mais pra outra página); as da consulta escondem o quadro */
  const sp = document.getElementById('svPos');
  if (sp) sp.addEventListener('click', (ev) => { ev.preventDefault(); verSepPos(true); });
  for (const id of ['svProd', 'svPed']) { const b = document.getElementById(id); if (b) b.addEventListener('click', () => verSepPos(false)); }
  for (const x of [document.getElementById('sepback'), document.querySelector('#sep .sepx')]) if (x) x.addEventListener('click', fecharCameraDoQuadro);   /* (a gaveta fechada) */
  if (vs) vs.insertAdjacentHTML('afterend', '<style>@media(max-width:720px){#sep .seprow,#sep .sep-ped .sit{flex-wrap:wrap}#sep .seprow .meta,#sep .sep-ped .sit .m{flex:1 1 100%}}#sep .sepquadro{flex:1;min-height:0;width:100%;border:0;display:block;background:var(--bg)}</style><div class="sepaviso" style="margin:0 16px 8px;padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--mut);font-size:13px;line-height:1.35">👁️ <b style="color:var(--tx)">Só consulta</b>! Pra separar e bipar produtos no WMS, use "<b style="color:var(--tx)">📍 Pela posição</b>".</div>');
}
