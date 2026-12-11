/* lib/checkout/painel/painel-cancelar-nf.js — 11/12 (Toolbox 2.1.27) o 🚫 CANCELAR NF pela Toolbox, nos dois avisos de venda
   cancelada do checkout: a cancelada no marketplace antes da postagem (o de cima, CANCMKT) e a que o Bling já cancelou com a
   nota ainda valendo (o de baixo, CANCBLG). O dono, com o pedido 7851 da AMB: "Pq vc nao faz um botao atalho q caça a nf, e
   clica nos 3 pontinhos e depois cancelar no bling?". Até 24 h da emissão a regra é CANCELAR a nota; a API do Bling não cancela
   — a Toolbox faz, na aba do Bling, as duas chamadas da própria tela (o envelope assinado e o cancelarNFe; capturadas pelo dono).
   O caminho, todo conferido pelo servidor:
     1. o servidor confere TUDO de novo e diz a nota (`preparar=<id>&para=cancelar`: a venda cancelada, a nota dela valendo,
        sem envio, emitida há menos de 24 h);
     2. a Toolbox cancela (justificativa fixa, a que vai pra SEFAZ);
     3. o servidor lê a nota no Bling e só com ela CANCELADA resolve — o "já cancelei" de sempre: no de cima move o pedido pra
        Cancelado (sai da fila); no de baixo tira do aviso. A Toolbox que diz "não sei" (TALVEZ: a resposta não voltou) passa
        pela mesma conferência — quem diz se cancelou é o Bling. Só o que parou ANTES de pedir o cancelamento (nada_enviado)
        não confere nada.
   Entra no painel junto com o trecho da separação (painel-galpao.js); usa o que o painel declara. */
const _CNF_JUSTIFICATIVA = 'VENDA CANCELADA PELO COMPRADOR ANTES DO ENVIO';
/* a Toolbox desta página cancela? (o PONG diz) → a resposta dela; Toolbox antiga ou ausente: nada foi enviado */
function _cnfPedir(payload){
  return new Promise(function(ok){
    const rid = 'cn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    let feito = false, sabe = false, t1 = null, t2 = null;
    function fim(r){ if(feito) return; feito = true; window.removeEventListener('message', h); clearTimeout(t1); clearTimeout(t2); ok(r); }
    function h(ev){
      if(ev.source !== window || !ev.data) return;
      if(ev.data.tipo === 'GOOD_BRIDGE_PONG' && !sabe){
        if(ev.data.cancelar_nf === true){ sabe = true; window.postMessage({ tipo: 'GOOD_BRIDGE_CANCELAR_NF', requisicaoId: rid, payload: payload }, '*'); }
        else fim({ ok: false, codigo: 'VERSAO', nada_enviado: true, erro: 'a Toolbox desta página é antiga — atualize para a 2.1.27 ou mais nova (e recarregue a página)' });
        return;
      }
      if(ev.data.tipo === 'GOOD_BRIDGE_RESPOSTA' && ev.data.requisicaoId === rid) fim(ev.data);
    }
    window.addEventListener('message', h);
    window.postMessage({ tipo: 'GOOD_BRIDGE_PING' }, '*');
    t1 = setTimeout(function(){ if(!sabe) fim({ ok: false, codigo: 'SEM_TOOLBOX', nada_enviado: true, erro: 'Toolbox não encontrada nesta página — abra o checkout no COMPUTADOR, no navegador desta empresa, com a Toolbox 2.1.27 ou mais nova' }); }, 2500);
    t2 = setTimeout(function(){ fim({ ok: false, codigo: 'TALVEZ', erro: 'a Toolbox não respondeu a tempo' }); }, 100000);
  });
}
/* o caminho dos dois avisos. o: { trava, numero, nf, conferi?, preparar(conferi), resolver(), saiu, depois } */
async function _cnfCancelar(o){
  if(!souAdmin() || _cmFazendo[o.trava]) return;
  if(!confirm('CANCELAR a NF ' + o.nf + ' (pedido ' + o.numero + ') no Bling, pela Toolbox?\n\nJustificativa: "' + _CNF_JUSTIFICATIVA + '".\nPrecisa: estar no computador, no navegador DESTA empresa, com a Toolbox 2.1.27 ou mais nova e o Bling aberto e logado nesta empresa.\n\nCancelar a nota não tem volta.')) return;
  const conferi = o.conferi ? o.conferi() : '';
  if(conferi === null) return;
  _cmFazendo[o.trava] = true;
  try{
    toast('⏳ conferindo o pedido ' + o.numero + '…', 4000);
    const prep = await o.preparar(conferi);
    if(!prep || prep.ok !== true || !prep.nfe_id){ toast('⚠️ não cancelei: ' + String((prep && prep.erro) || 'sem resposta do servidor — tente de novo'), 12000); return; }
    toast('⏳ a Toolbox está cancelando a NF ' + o.nf + ' no Bling — não feche a página…', 100000);
    const tb = (await _cnfPedir({ empresa: '{{EMPRESA}}', idNota: String(prep.nfe_id), justificativa: _CNF_JUSTIFICATIVA })) || {};
    if(tb.ok !== true && tb.nada_enviado === true){ toast('⚠️ a NF ' + o.nf + ' NÃO foi cancelada: ' + String(tb.erro || 'erro desconhecido').slice(0, 220), 15000); return; }
    /* cancelou, foi recusada ou não sei: quem diz é o Bling (o servidor lê a nota) */
    const fim = (await o.resolver()) || {};
    if(fim.ok === true){ const extra = fim.extra || ''; toast('✓ NF ' + o.nf + ' cancelada no Bling — pedido ' + o.numero + ' ' + o.saiu + extra, extra.indexOf('⚠️') !== -1 ? 12000 : 8000); }
    else if(tb.ok === true) toast('⚠️ a Toolbox cancelou a NF ' + o.nf + (tb.protocolo ? ' (protocolo ' + String(tb.protocolo).replace(/\D/g, '') + ')' : '') + ', mas o servidor ainda não a vê cancelada: ' + String(fim.erro || 'sem resposta') + ' — toque em "já cancelei a NF" daqui a pouco', 20000);
    else toast('⚠️ a NF ' + o.nf + ' não foi cancelada: ' + String(tb.erro || 'erro desconhecido').slice(0, 220) + (tb.codigo === 'TALVEZ' ? ' — confira no Bling: aparecendo cancelada, toque em "já cancelei a NF"' : ''), 20000);
  } finally { delete _cmFazendo[o.trava]; o.depois(); }
}
/* o aviso de baixo: o pedido que o Bling já cancelou (resolver = tirar do aviso, com o "OK" anotado onde der) */
async function cancelarNFCancBling(pid, numero, nf){
  await _cnfCancelar({ trava: 'bling:' + pid, numero: numero, nf: nf, conferi: function(){ return _cbConferi(pid, numero); },
    preparar: function(cf){ return _cbPedir('preparar=' + encodeURIComponent(pid) + '&para=cancelar' + cf, false); },
    resolver: async function(){
      const d = await _cbPedir('resolver=' + encodeURIComponent(pid) + '&como=cancelada&confirma=sim', true);
      return d.ok === true ? { ok: true, extra: _cbNotaML(d) + (await _cbOcorrenciaBling(d)) } : { ok: false, erro: String(d.erro || 'sem resposta') };
    },
    saiu: 'saiu do aviso', depois: checarCancBling });
}
/* o aviso de cima: a venda cancelada no marketplace antes da postagem (resolver = mover o pedido pra Cancelado no Bling) */
async function cancelarNFCancMkt(id, numero, nf){
  await _cnfCancelar({ trava: id, numero: numero, nf: nf,
    preparar: async function(){
      try{ const r = await fetch('{{PREFIXO}}/cancelados-tratar?preparar=' + encodeURIComponent(id) + '&para=cancelar', {credentials:'same-origin'}); return await r.json().catch(function(){ return null; }); }
      catch(e){ return null; }
    },
    resolver: async function(){ const rr = await _cmResolver(id, 'cancelada'); if(rr.ok) carregarLista(); return rr; },
    saiu: 'movido pra Cancelado no Bling — saiu da fila', depois: checarCancMkt });
}
