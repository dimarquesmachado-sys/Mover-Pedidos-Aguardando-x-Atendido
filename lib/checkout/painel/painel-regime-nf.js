/* lib/checkout/painel/painel-regime-nf.js — ⚠️ A NOTA QUE SAIU NO REGIME ERRADO (01/01/2027)
   Trecho do painel do galpão, no marcador PAINEL_SEPARACAO_WMS (painel-galpao.js). O aviso vem da lib/nf-regime-vigia, na lista da /nf-travadas; só dá pra cancelar a nota até
   24 h depois de emitida, por isso é o primeiro do quadro vermelho (checarNFTravadas). Depois dele, a que não se conseguiu ler (tipo `regime_nao_li`). Quem separa vê; só o admin
   tira. Usa souAdmin e tirarNFTravada do painel. */
function avisoRegimeNF(lista, _e){
  let h = '';
  for(const [tipo, um, varias, botao] of [['regime', ' nota saiu no regime errado — não despache.', ' notas saíram no regime errado — não despache.', 'Já resolvi'],
                                   ['regime_nao_li', ' nota sem o regime conferido.', ' notas sem o regime conferido.', 'Já conferi']]){
    const l = lista.filter((t) => t.tipo === tipo);
    if(!l.length) continue;
    h += (h ? '<div style="margin-top:10px"></div>' : '') + '<b>⚠️ ' + l.length + (l.length > 1 ? varias : um) + '</b><br>';
    for(const t of l.slice(0,6)){
      const id = String(t.nfe_id || ''), num = String(t.numero || id).replace(/[^0-9A-Za-z.\-\/ ]/g, '');
      h += '<div style="margin-top:6px">• <b>NF ' + _e(num) + '</b>' + (t.detalhe ? ' · ' + _e(t.detalhe) : '') + '<br><span style="opacity:.85">' + _e(t.motivo) + '.</span>'
         + (souAdmin() && /^\d{1,20}$/.test(id) ? ' <button class="btn sec" style="font-size:12px;padding:4px 8px" onclick="tirarNFTravada(\'' + tipo + ':' + id + '\',\'' + num + '\')">' + botao + '</button>' : '') + '</div>';
    }
    if(l.length > 6) h += '<div style="margin-top:6px;opacity:.8">… e mais ' + (l.length - 6) + '</div>';
    h += '<div style="margin-top:6px">' + _e(l[0].como_resolver) + '</div>';
  }
  return h + (h && lista.some((t) => !t.tipo) ? '<div style="margin-top:10px"></div>' : '');   /* (o bloco do "Consultar situação" já põe o espaço dele) */
}
