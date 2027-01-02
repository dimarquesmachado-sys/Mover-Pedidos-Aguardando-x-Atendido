/* lib/checkout/painel/painel-regime-nf.js — ⚠️ A NOTA QUE SAIU NO REGIME ERRADO (01/01/2027)
   Trecho do painel do galpão, no marcador PAINEL_SEPARACAO_WMS (painel-galpao.js). O aviso vem da lib/nf-regime-vigia, na lista da /nf-travadas; só dá pra cancelar a nota até
   24 h depois de emitida, por isso é o primeiro do quadro vermelho (checarNFTravadas). Quem separa vê; só o admin tira. Usa souAdmin e tirarNFTravada do painel. */
function avisoRegimeNF(lista, _e){
  const l = lista.filter((t) => t.tipo === 'regime'), n = l.length;
  if(!n) return '';
  let h = '<b>⚠️ ' + n + (n > 1 ? ' notas saíram' : ' nota saiu') + ' no regime errado — não despache.</b><br>';
  for(const t of l.slice(0,6)){
    const id = String(t.nfe_id || ''), num = String(t.numero || id).replace(/[^0-9A-Za-z.\-\/ ]/g, '');
    h += '<div style="margin-top:6px">• <b>NF ' + _e(num) + '</b>' + (t.detalhe ? ' · ' + _e(t.detalhe) : '') + '<br><span style="opacity:.85">' + _e(t.motivo) + '.</span>'
       + (souAdmin() && /^\d{1,20}$/.test(id) ? ' <button class="btn sec" style="font-size:12px;padding:4px 8px" onclick="tirarNFTravada(\'regime:' + id + '\',\'' + num + '\')">Já resolvi</button>' : '') + '</div>';
  }
  if(n > 6) h += '<div style="margin-top:6px;opacity:.8">… e mais ' + (n - 6) + '</div>';
  return h + '<div style="margin-top:6px">' + _e(l[0].como_resolver) + '</div>' + (n < lista.length ? '<div style="margin-top:10px"></div>' : '');
}
