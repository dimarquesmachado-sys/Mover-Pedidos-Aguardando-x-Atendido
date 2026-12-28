/* lib/checkout/painel/painel-codigo-coleta.js — O CÓDIGO DA COLETA DO MERCADO LIVRE NUM CANTO DO CHECKOUT, SEMPRE (27/12/2026)
   O dono, com a faixa do código no meio da tela: "dá pra deixar então ali num canto esse código do MLivre. Tipo: MLivre, data, Código … faz em algum lugar q não roube coma linha".
   Fica no alto, à direita, na linha do título: no computador numa linha só; no celular em dois andares, da altura do logo; no tablet, no fim da
   linha dos números. Vem da /lista (coleta_ml), com ou sem e-mail
   (lib/checkout/ml-coleta-do-dia). Sem código ainda, diz isso, e o toque explica como ele aparece.
   Trecho do painel do galpão: entra no marcador PAINEL_SEPARACAO_WMS (painel-galpao.js) e roda dentro do <script> dele: usa $, esc e toast. */
function codigoDaColeta(c){
  let el = $('mlColeta');
  if(!c || !c.dia){ if(el) el.remove(); return; }
  if(!el){
    const topo = document.querySelector('header .htop'); if(!topo) return;
    const css = document.createElement('style');
    css.textContent = '.mlc{display:inline-flex;align-items:center;gap:8px;padding:3px 10px;border:1px solid #a16207;border-radius:8px;white-space:nowrap;line-height:1.15}'
      + '.mlc small,.mlc i{font-size:12px;font-style:normal;color:var(--mut)} .mlc b{font:800 16px/1.15 ui-monospace,monospace;letter-spacing:1px;color:#fde047}'
      + '@media(max-width:720px){header .htop h1{order:-2;flex:1 1 0;min-width:0} .mlc{order:-1;flex-direction:column;align-items:flex-end;gap:0;padding:1px 7px} .mlc small,.mlc i{font-size:10px} .mlc b{font-size:14px;letter-spacing:.5px}}'
      + '@media(max-width:400px){header .htop h1{font-size:14px}} @media(max-width:340px){header .htop h1{font-size:11.5px}}'   /* o título com o nome da empresa numa linha só */
      + '@media(min-width:721px) and (max-width:980px){header{position:relative} .mlc{position:absolute;right:14px;bottom:6px;padding:1px 8px}}';   /* tablet: no fim da linha dos números, que tem lugar */
    document.head.appendChild(css);
    el = document.createElement('span'); el.id = 'mlColeta'; el.className = 'mlc';
    const vao = topo.querySelector('.grow'); topo.insertBefore(el, vao ? vao.nextSibling : null);
  }
  const dia = String(c.dia).slice(8, 10) + '/' + String(c.dia).slice(5, 7);
  el.title = c.codigo ? 'código da coleta do Mercado Livre de hoje, ' + dia : 'O código da coleta aparece aqui quando alguém abre a página de Vendas do Mercado Livre no navegador que tem a Toolbox.';
  el.onclick = c.codigo ? null : () => toast(el.title, 6000);
  const h = '<small>MLivre ' + esc(dia) + '</small>' + (c.codigo ? '<b>' + esc(c.codigo) + '</b>' : '<i>sem código ainda</i>');
  if(el.innerHTML !== h) el.innerHTML = h;
}
