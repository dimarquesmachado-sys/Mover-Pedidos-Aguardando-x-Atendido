/* 28/12 — 🛍️ O ENVIO DA SHOPEE TRAVOU? (só admin). O serviço da Shopee segura o pedido quando não tem certeza (a nota de lá não é a da venda, dois pedidos no
   Bling, mais de um volume), e avisa quando a loja inteira parou. Peça ÚNICA do checkout e do dashboard, como a da Expedição (painel-saida-expedicao.js):
   desenha logo abaixo dela, e a tela chama as duas juntas. Quem decide é o servidor (lib/checkout/rotas-shopee-envio): 404 pra quem não é admin, nada pra dizer
   = nada na tela. O OK tira os avisos que ESTA tela mostrou, aqui e na outra tela da mesma pessoa. Usa o esc() da tela. */
let _shopeeEnv = null, _shopeeEnvAberta = false, _shopeeEnvLidaEm = 0, _shopeeEnvVoo = false, _shopeeEnvVez = 0, _shopeeEnvGravando = false, _shopeeEnvErro = '';
function shopeeEnvioPintar(){
  const junto = document.getElementById('saidaExpedicao'); if(!junto) return;
  let el = document.getElementById('shopeeEnvio');
  const d = _shopeeEnv, avisos = (d && d.usa && d.avisos) || [];
  if(!avisos.length){ if(el) el.remove(); return; }
  if(!el){ el = document.createElement('div'); el.id = 'shopeeEnvio'; junto.insertAdjacentElement('afterend', el); }
  const cor = { alerta: ['#78350f55', '#f59e0b66', '#fde68a', '⚠️'], grave: ['#7f1d1d', '#ef4444', '#fee2e2', '🚨'] }[d.nivel] || ['#1e293b', '#47556966', '#cbd5e1', '❔'];
  el.style.cssText = 'margin:8px ' + (typeof souAdmin === 'function' ? '12px' : '0') + ';padding:6px 12px;border-radius:8px;font-size:13px;line-height:1.45;overflow-wrap:anywhere;background:' + cor[0] + ';border:1px solid ' + cor[1] + ';color:' + cor[2];
  const bot = (t, acao, off) => ' <button type="button" style="padding:1px 9px;margin-left:4px;font-size:12px;border-radius:7px;border:1px solid currentColor;background:none;color:inherit;cursor:pointer;white-space:nowrap"' + (off ? ' disabled' : '') + ' onclick="' + acao + '">' + t + '</button>';
  let h = cor[3] + ' <b>Shopee:</b> ' + (avisos.length === 1 ? esc(avisos[0].texto) : avisos.length + ' avisos no envio');
  if(avisos.length > 1) h += bot(_shopeeEnvAberta ? 'fechar' : 'ver', '_shopeeEnvAberta=!_shopeeEnvAberta;shopeeEnvioPintar()');
  if(avisos.some((a) => (a.ids || []).length)) h += bot('OK, já vi', 'shopeeEnvioOk()', _shopeeEnvGravando);
  if(_shopeeEnvErro) h += '<div>⚠️ ' + esc(_shopeeEnvErro) + '</div>';
  if(_shopeeEnvAberta && avisos.length > 1) h += avisos.map((a) => '<div style="border-top:1px solid ' + cor[1] + ';margin-top:6px;padding-top:6px">' + esc(a.texto) + '</div>').join('');
  el.innerHTML = h;
}
/* a tela chama a cada atualização: pergunta ao servidor no máximo de 10 em 10 min; no resto só redesenha */
function shopeeEnvioLer(naHora){
  if(typeof souAdmin === 'function' && !souAdmin()){ _shopeeEnv = null; _shopeeEnvLidaEm = 0; shopeeEnvioPintar(); return; }
  shopeeEnvioPintar();
  if(_shopeeEnvGravando || (!naHora && (_shopeeEnvVoo || Date.now() - _shopeeEnvLidaEm < 10 * 60000))) return;
  _shopeeEnvVoo = true; const vez = ++_shopeeEnvVez;
  fetch('{{PREFIXO}}/shopee-envio', { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)
    .then((d) => { if(vez !== _shopeeEnvVez) return;   /* saiu outra leitura, ou o OK, enquanto esta vinha */
      _shopeeEnvVoo = false; _shopeeEnvLidaEm = Date.now(); _shopeeEnvErro = ''; _shopeeEnv = (d && d.ok === true && !(typeof souAdmin === 'function' && !souAdmin())) ? d : null; shopeeEnvioPintar(); });
}
function shopeeEnvioOk(){
  const ids = ((_shopeeEnv && _shopeeEnv.avisos) || []).reduce((l, a) => l.concat(a.ids || []), []); if(!ids.length || _shopeeEnvGravando) return;
  _shopeeEnvGravando = _shopeeEnvVoo = true; _shopeeEnvVez++; _shopeeEnvErro = ''; shopeeEnvioPintar();
  fetch('{{PREFIXO}}/shopee-envio', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }) })
    .then((r) => r.json().then((j) => { if(!r.ok || !j || j.ok !== true) throw new Error('não gravou'); return j; }))
    .then((j) => { _shopeeEnv = j; _shopeeEnvAberta = false; _shopeeEnvLidaEm = Date.now(); }, () => { _shopeeEnvErro = 'O OK não foi gravado. Toque de novo; se repetir, saia e entre no checkout.'; })
    .then(() => { _shopeeEnvGravando = _shopeeEnvVoo = false; if(typeof souAdmin === 'function' && !souAdmin()) _shopeeEnv = null; shopeeEnvioPintar(); });
}
/* voltou pra esta tela (o OK pode ter sido dado na outra): lê de novo na hora */
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible' && (_shopeeEnvLidaEm || _shopeeEnvVoo)) shopeeEnvioLer(true); });
