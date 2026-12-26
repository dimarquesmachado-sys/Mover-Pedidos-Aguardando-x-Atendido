/* 26/12 — 📦 A SAÍDA FOI BIPADA NA EXPEDIÇÃO? (só admin). O dono: "no meu checkout de admin ou no dashboard, uma mensagem dizendo se teve checkout
   expedição ou não". Peça ÚNICA das duas telas: entra no script do checkout (painel-galpao.js) e no do dashboard (dashboard-modelo.js), e desenha no
   espaço #saidaExpedicao de cada uma. Quem decide é o servidor (lib/checkout/rotas-expedicao-saida): 404 pra quem não é admin, `usa: false` pra
   empresa sem o app de Expedição — nos dois casos não aparece nada. Usa o esc() da tela. */
let _saidaExp = null, _saidaExpAberta = false, _saidaExpLidaEm = 0, _saidaExpVoo = false;
function saidaExpedicaoPintar(){
  const el = document.getElementById('saidaExpedicao'); if(!el) return;
  const d = _saidaExp;
  if(!d || !d.texto){ el.style.display = 'none'; el.innerHTML = ''; return; }
  const cor = { ok: ['#14532d55', '#22c55e66', '#bbf7d0', '✅'], alerta: ['#78350f55', '#f59e0b66', '#fde68a', '⚠️'], grave: ['#7f1d1d', '#ef4444', '#fee2e2', '🚨'] }[d.nivel] || ['#1e293b', '#47556966', '#cbd5e1', d.nivel === 'andando' ? '📦' : '❔'];
  el.style.cssText = 'margin:8px ' + (typeof souAdmin === 'function' ? '12px' : '0') + ';padding:6px 12px;border-radius:8px;font-size:13px;line-height:1.45;background:' + cor[0] + ';border:1px solid ' + cor[1] + ';color:' + cor[2];
  const canal = (c) => ({ ml: 'Mercado Livre', shopee: 'Shopee', magalu: 'Magalu', tiktok: 'TikTok', amazon: 'Amazon', madeira: 'Madeira', outro: 'outro canal' }[c] || c);
  const dm = (x) => x.slice(8, 10) + '/' + x.slice(5, 7), dias = d.dias || [];
  let h = cor[3] + ' ' + esc(d.texto);
  if(dias.length) h += ' <button type="button" style="padding:1px 9px;font-size:12px;border-radius:7px;border:1px solid currentColor;background:none;color:inherit;cursor:pointer" onclick="_saidaExpAberta=!_saidaExpAberta;saidaExpedicaoPintar()">' + (_saidaExpAberta ? 'fechar' : 'ver') + '</button>';
  if(_saidaExpAberta) h += dias.map((x) => '<div style="border-top:1px solid ' + cor[1] + ';margin-top:6px;padding-top:6px"><b>' + dm(x.dia) + '</b>' + (x.fechado ? '' : ' (hoje, ainda saindo)') + ': conferidos ' + x.conferidos + ' · saíram em lote fechado ' + x.sairam
      + (x.lote_aberto ? ' · bipados com o lote aberto ' + x.lote_aberto : '') + (x.fechado && x.faltam ? ' · sem bipe ' + x.faltam : '') + (x.retidos ? ' · com problema ' + x.retidos : '') + (x.incertos ? ' · sem resposta ' + x.incertos : '')
      + (x.fechado && x.faltam + x.lote_aberto ? '<div style="font-size:12px;opacity:.9;overflow-wrap:anywhere">Sem saída: ' + (x.pendentes.length ? x.pendentes.map((p) => esc(p.numero || '?') + ' (' + esc(canal(p.canal || 'outro')) + (p.lote_aberto ? ', lote aberto' : '') + ')')
          : Object.keys(x.por_canal).sort((a, b) => x.por_canal[b] - x.por_canal[a]).map((c) => esc(canal(c)) + ' ' + x.por_canal[c])).join(', ') + '</div>' : '')
      + '</div>').join('') + '<div style="font-size:12px;opacity:.8;margin-top:6px">Conta os pedidos conferidos no checkout e pergunta à Expedição se cada um saiu: bipado, com o lote fechado. Domingo não tem coleta; sábado, só Mercado Livre e Shopee (o resto conta na segunda).</div>';
  el.innerHTML = h;
}
/* chamada a cada vez que a tela se atualiza: pergunta ao servidor no máximo de 10 em 10 min; no resto só redesenha */
function saidaExpedicaoLer(){
  if(typeof souAdmin === 'function' && !souAdmin()){ _saidaExp = null; _saidaExpLidaEm = 0; saidaExpedicaoPintar(); return; }
  saidaExpedicaoPintar();
  if(_saidaExpVoo || Date.now() - _saidaExpLidaEm < 10 * 60000) return;
  _saidaExpVoo = true;
  fetch('{{PREFIXO}}/expedicao-saida', { credentials: 'same-origin' })
    .then((r) => (r.status === 404 || r.status === 401 ? null : r.json().then((j) => ((r.ok && j && j.ok === true) ? j : { nivel: 'nao_sei', texto: 'Não consegui conferir se a saída foi registrada na Expedição. Tento de novo sozinho.' }))))
    .catch(() => ({ nivel: 'nao_sei', texto: 'Não consegui conferir se a saída foi registrada na Expedição. Tento de novo sozinho.' }))
    .then((d) => { _saidaExpVoo = false; _saidaExpLidaEm = Date.now(); _saidaExp = (typeof souAdmin === 'function' && !souAdmin()) ? null : d; saidaExpedicaoPintar(); });
}
