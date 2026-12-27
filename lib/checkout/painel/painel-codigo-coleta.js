/* lib/checkout/painel/painel-codigo-coleta.js — O CÓDIGO DA COLETA DO MERCADO LIVRE À VISTA QUANDO O E-MAIL NÃO SAIU (27/12/2026)
   O código do dia vai por e-mail pro estoque. Com o servidor de e-mail fora do ar ele ficava parado, e o estoquista sem o que mostrar pro motorista. Enquanto o e-mail
   não sai (lib/checkout/ml-coleta-fila), a /lista traz o código e ele aparece aqui, numa linha no alto do checkout; saiu o e-mail, a linha some. Num dia normal não
   aparece nada. Trecho do painel do galpão: entra no marcador PAINEL_SEPARACAO_WMS (painel-galpao.js) e roda dentro do <script> dele: usa $ e esc. */
function codigoDaColeta(c){
  let el = $('codColeta');
  if(!c || !c.codigo){ if(el) el.remove(); return; }
  if(!el){
    el = document.createElement('div'); el.id = 'codColeta'; el.setAttribute('role', 'status');
    el.style.cssText = 'display:flex;flex-wrap:wrap;gap:2px 10px;align-items:center;margin:8px 14px 0;padding:7px 12px;border:1px solid #f59e0b;border-radius:8px;background:#78350f55;font-size:14px;line-height:1.35';
    const topo = document.querySelector('header'); if(topo && topo.parentNode) topo.parentNode.insertBefore(el, topo.nextSibling); else document.body.appendChild(el);
  }
  const h = '<span>🔐 Código da coleta do Mercado Livre de <b>hoje</b>:</span><b style="font:800 19px/1.2 monospace;letter-spacing:2px">' + esc(c.codigo) + '</b><span style="opacity:.8">o e-mail não saiu; use este</span>';
  if(el.innerHTML !== h) el.innerHTML = h;
}
