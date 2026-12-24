/* lib/checkout/painel/painel-medir-produto.js — 📏 O CHECKOUT PEDE A MEDIDA DO PRODUTO QUE NÃO COUBE (24/12/2026 — docs/NORTE-WMS.md, o
   "não coube", 2ª parte). Trecho do painel do galpão, posto por painel-galpao.js depois do painel-carrinho-caixa.js (é a mesma pergunta
   que traz os produtos a medir: /separar-caixas-do-pedido › `medir` — lib/produto-nao-coube).
   O dono (12/12), entre medir na separação ou no checkout: no checkout — a peça na mão, na bancada, o mesmo pedido.
   No pedido com um produto que não coube na caixa do carrinho, o quadro 📏 aparece embaixo do cliente. O bipe DELE espera a medida (o dos
   outros produtos segue): gravou, bipa de novo. Assim ela é pedida ANTES de embalar — e nunca depois da etiqueta impressa. Uma vez só: medido, vale
   pra todos. A consulta que falhou não pede nada (o checkout segue). Usa $, esc, beep, toast, norm, postJson e pedidoAtual do painel. */
const medirSku = (s) => String(s == null ? '' : s).trim().toUpperCase();
function medirFalta(p){ return p && Array.isArray(p._medir) ? p._medir : []; }
function medirDoPedido(p, lista){
  const nova = (Array.isArray(lista) ? lista : []).filter((x) => x && x.sku);
  /* (a mesma lista: o que a pessoa está digitando fica) */
  if (JSON.stringify(nova.map((x) => x.sku)) === JSON.stringify(medirFalta(p).map((x) => x.sku)) && $('medirBox')) return;
  p._medir = nova;
  medirDesenhar(p);
}
function medirHtml(p){
  const x = medirFalta(p)[0];
  if (!x) return '';
  const n = medirFalta(p).length;
  const campo = (k, rot) => '<input id="medir-' + k + '" inputmode="decimal" autocomplete="off" maxlength="6" placeholder="' + rot + '" aria-label="' + rot + ' em centímetros" onkeydown="medirTecla(event,\'' + k + '\')" ' +
    'style="width:52px;padding:6px 3px;text-align:center;font-size:15px;border:1px solid var(--line);border-radius:7px;background:var(--bg);color:var(--tx)">';
  return '<div style="margin:6px 0;padding:8px 10px;border:2px solid #f59e0b;border-radius:9px;background:#2a1f0a;font-size:13.5px;line-height:1.35">' +
    '<div>📏 <b>Meça o ' + esc(x.sku) + '</b>' + (n > 1 ? ' (1 de ' + n + ')' : '') + ': não coube na caixa do carrinho. UMA peça, embalada:</div>' +
    '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:6px">' + campo('l', 'larg') + '×' + campo('a', 'alt') + '×' + campo('p', 'prof') + ' cm' +
    '<button class="btn sm" id="medir-ok" onclick="medirGravar(false)">Gravar</button><button class="btn warn sm" id="medir-sim" onclick="medirGravar(true)" hidden>✅ Medi de novo: é isso</button></div>' +
    '<div id="medir-diz" role="alert" style="color:#fbbf24;font-weight:700"></div></div>';
}
/* o quadro fica logo depois da linha do cliente; o pedido redesenhado (a linha é outra) ganha o quadro de novo */
function medirDesenhar(p){
  if (pedidoAtual !== p) return;
  let el = $('medirBox');
  if (!el) {
    const s = $('cxCarrinho'), linha = s && s.parentElement;
    if (!linha || !medirFalta(p).length) return;
    el = document.createElement('div'); el.id = 'medirBox';
    linha.insertAdjacentElement('afterend', el);
  }
  el.innerHTML = medirHtml(p);
}
/* o bipe do produto (depois da caixa do carrinho) → true quando ele espera a medida */
function medirNoBipe(code){
  const p = pedidoAtual, falta = medirFalta(p);
  if (!falta.length) return false;
  const c = norm(code), us = p.unidades || [];
  const u = us.find((x) => x.ean && norm(x.ean) === c && x.bipado < x.qtd) || us.find((x) => x.sku && medirSku(norm(x.sku)) === medirSku(c) && x.bipado < x.qtd);   /* (a mesma ordem do onScan) */
  const i = u ? falta.findIndex((x) => medirSku(x.sku) === medirSku(u.sku)) : -1;
  if (i < 0) return false;
  if (i > 0) { p._medir = [falta[i]].concat(falta.filter((x, j) => j !== i)); medirDesenhar(p); }   /* (o que está na mão vai pro quadro) */
  else if (!$('medirBox')) medirDesenhar(p);
  /* (o aviso que flutua cobriria o quadro: diz nele, e o que ainda estava na tela — a caixa conferida — sai) */
  beep(false);
  const d = $('medir-diz'), f = $('medir-l'), av = $('toast');
  if (av) av.classList.remove('show');
  if (d) d.textContent = 'Grave a medida e bipe de novo.';
  if (f) f.focus();
  return true;
}
function medirTecla(ev, k){
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  const prox = k === 'l' ? 'a' : k === 'a' ? 'p' : null;
  if (prox) $('medir-' + prox).focus(); else medirGravar(false);
}
let _medindo = false;
async function medirGravar(confirmo){
  const p = pedidoAtual, x = medirFalta(p)[0], diz = (t) => { const d = $('medir-diz'); if (d && pedidoAtual === p) d.textContent = t; };
  if (!x || _medindo) return;
  const medida = {};
  for (const [k, nome] of [['l', 'largura'], ['a', 'altura'], ['p', 'profundidade']]) {
    const v = String(($('medir-' + k) || {}).value || '').trim().replace(',', '.');
    if (!/^\d{1,3}(\.\d)?$/.test(v) || !(Number(v) > 0)) { diz('Confira a ' + nome + ': em centímetros, uma casa depois da vírgula no máximo (ex.: 30,5).'); const f = $('medir-' + k); if (f) f.focus(); return; }
    medida[k] = v;
  }
  _medindo = true; diz('gravando…');
  let r = null;
  try { r = await postJson('{{PREFIXO}}/separar-medir', { sku: x.sku, medida, confirmo: confirmo === true }); } catch (e) { r = null; } finally { _medindo = false; }
  if (r && r.ok) {
    p._medir = medirFalta(p).filter((y) => y.sku !== x.sku);
    medirDesenhar(p);
    if (pedidoAtual !== p) return;
    beep(true); toast('✅ medida do ' + x.sku + ' gravada — bipe o produto', 1800);
    const s = $('scan'); if (s) s.focus();
    return;
  }
  /* (saiu da lista — outro aparelho resolveu: o pedido não fica preso) */
  if (r && r.nao_espera) { p._medir = medirFalta(p).filter((y) => y.sku !== x.sku); medirDesenhar(p); return; }
  const c = r && Array.isArray(r.confirmar) ? r.confirmar : null;
  diz('⚠️ ' + (c ? c.join('; ') : (r && r.erro) || 'não deu pra gravar — tente de novo'));
  const b = $('medir-sim'); if (b && pedidoAtual === p) b.hidden = !c;
}
