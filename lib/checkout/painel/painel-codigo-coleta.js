/* lib/checkout/painel/painel-codigo-coleta.js — O CÓDIGO DA COLETA DO MERCADO LIVRE À VISTA QUANDO O E-MAIL NÃO SAIU (27/12/2026)
   O código do dia vai por e-mail pro estoque. Com o servidor de e-mail fora do ar ele ficava parado, e o estoquista sem o que mostrar pro motorista. Enquanto o e-mail
   não sai (lib/checkout/ml-coleta-fila), a /lista traz o código e ele aparece aqui, numa linha no alto do checkout; saiu o e-mail, a linha some. Num dia normal não
   aparece nada. Trecho do painel do galpão: entra no marcador PAINEL_SEPARACAO_WMS (painel-galpao.js) e roda dentro do <script> dele: usa $ e esc.
   O OK (27/12, o dono: "tem q ter um jeito de tirar isso da frente, um OK"): tira a faixa NESTE aparelho — o do estoquista continua mostrando até ele dar o dele. Não perde o
   código: fica um "🔐 código da coleta" pequeno na linha dos números, que traz a faixa de volta. Código novo (o de amanhã) aparece de novo. */
const COLETA_VISTA = 'coletaVista{{PREFIXO}}';   /* as empresas dividem o mesmo endereço: a marca é de cada uma */
let _coletaVista = null, _coletaAgora = null;
function coletaVista(){
  if(_coletaVista === null){ try{ _coletaVista = localStorage.getItem(COLETA_VISTA) || ''; }catch(e){ _coletaVista = ''; } }
  return !!(_coletaAgora && _coletaVista === String(_coletaAgora.codigo));
}
function coletaMarcar(v){ _coletaVista = v; try{ localStorage.setItem(COLETA_VISTA, v); }catch(e){} }   /* sem guardar no navegador: vale até recarregar a página */
function coletaOk(){ if(!_coletaAgora) return; coletaMarcar(String(_coletaAgora.codigo)); codigoDaColeta(_coletaAgora); const s = $('stats'); if(s && !$('coletaChip')) s.insertAdjacentHTML('beforeend', avisoColeta()); }
function coletaVer(){ coletaMarcar(''); const a = $('coletaChip'); if(a) a.remove(); codigoDaColeta(_coletaAgora); }
/* na linha dos números, só pra quem já deu o OK */
function avisoColeta(){ return coletaVista() ? ' <span class="stwarn" id="coletaChip" style="color:#fbbf24" onclick="coletaVer()" title="ver de novo o código da coleta do Mercado Livre de hoje (o e-mail não saiu)">🔐 código da coleta</span>' : ''; }
function codigoDaColeta(c){
  let el = $('codColeta');
  _coletaAgora = c && c.codigo ? c : null;
  if(!_coletaAgora || coletaVista()){ if(el) el.remove(); return; }
  if(!el){
    el = document.createElement('div'); el.id = 'codColeta'; el.setAttribute('role', 'status');
    el.style.cssText = 'display:flex;gap:10px;align-items:center;margin:8px 14px 0;padding:7px 12px;border:1px solid #f59e0b;border-radius:8px;background:#78350f55;font-size:14px;line-height:1.35';
    const topo = document.querySelector('header'); if(topo && topo.parentNode) topo.parentNode.insertBefore(el, topo.nextSibling); else document.body.appendChild(el);
  }
  const h = '<div style="flex:1;display:flex;flex-wrap:wrap;gap:2px 10px;align-items:center"><span>🔐 Código da coleta do Mercado Livre de <b>hoje</b>:</span><b style="font:800 19px/1.2 monospace;letter-spacing:2px">' + esc(c.codigo) + '</b><span style="opacity:.8">o e-mail não saiu; use este</span></div><button class="btn sec sm" onclick="coletaOk()" title="já vi: tirar da frente neste aparelho" style="flex:0 0 auto">OK</button>';
  if(el.innerHTML !== h) el.innerHTML = h;
}
