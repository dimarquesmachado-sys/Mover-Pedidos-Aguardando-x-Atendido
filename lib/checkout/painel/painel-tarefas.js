/* lib/checkout/painel/painel-tarefas.js — 11/12 (passo 8 do WMS) 📋 AS TAREFAS DO ESTOQUISTA no checkout. O dono: "um botão de
   tarefas pendentes no checkout pro estoquista … sempre q fique sem pedidos na tela … aparecer pro estoquista se mexer"; "Se eu
   coloquei tarefa, deixa o botão com sinal, sinalizando q tem coisa nova"; 🔴 🟡 🟢. A fila é do servidor
   (lib/checkout/rotas-galpao-tarefas): as do admin e as que o sistema gera. Aqui:
     - o botão 📋 Tarefas (só com o WMS ligado) com quantas estão abertas pra mim (as minhas e as livres) e o SINAL • quando
       chegou tarefa depois da última vez que abri a lista;
     - a 🔴 aparece NA HORA, numa faixa no alto, mesmo com pedido na fila (até alguém fazer);
     - com a fila de pedidos vazia, as 🟡 e 🟢 aparecem no lugar do "nenhum pedido" (tarefasNoVazio);
     - a lista: pegar, soltar, ✅ feito (a com posição pede o BIPE da etiqueta dela — a prova de que foi lá), o ↗ da do sistema
       (ela some sozinha quando o sistema vê que foi feita); o admin cria, cancela e vê as feitas (quem e quando).
   12/12 — o dono: "ve de permitir abrir as tarefas ali do lado esquerdo clicando em cima. e não só quando clica no botão Tarefas.
   E enquanto tiver tarefas pendentes, deixa aquele marcador Vermelho avisando q tem coisa pendente, ativado mostrando. Pois o
   funcinário abre uma vez, já some." → o número do botão é VERMELHO enquanto houver tarefa pra mim (antes, só até abrir a lista);
   o sinal • continua sendo o "chegou tarefa nova" (esse apaga quando abro). E tocar numa tarefa da fila vazia abre a lista NELA.
   Entra no painel junto com o trecho da separação (painel-galpao.js); usa o que o painel declara. */
const _TF_COR = { vermelha: '🔴', amarela: '🟡', verde: '🟢' };
const _TF_NOME = { vermelha: 'urgente', amarela: 'moderada', verde: 'leve' };
let _tfDados = null, _tfErro = '', _tfAberta = false, _tfFeitas = false, _tfBipando = null, _tfCriando = false, _tfOperadores = null, _tfTimer = null, _tfFazendo = false, _tfBipeDe = null, _tfEnvio = null, _tfAlvo = null, _tfRolar = false;

/* minutos → "3 h"; e "há 3 h" */
function _tfDur(m){ return m < 60 ? m + ' min' : m < 48 * 60 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' dias'; }
function _tfHa(iso){
  const t = Date.parse(iso || ''); if(!(t > 0)) return '';
  return 'há ' + _tfDur(Math.max(0, Math.round((Date.now() - t) / 60000)));
}
/* as que são pra mim: as minhas e as livres (a que está com outro não conta) */
function _tfPraMim(){ return ((_tfDados && _tfDados.tarefas) || []).filter(function(t){ return t.estado !== 'de_outro'; }); }

function _tfCss(){
  if(document.getElementById('tfCss')) return;
  const s = document.createElement('style'); s.id = 'tfCss';
  s.textContent = '.tf-n{display:inline-block;min-width:18px;margin-left:5px;padding:0 5px;border-radius:9px;background:#dc2626;color:#fff;font-size:11px;line-height:18px;text-align:center}#btTarefas{display:inline-flex;align-items:center}' +
    '.tf-sinal{display:inline-block;width:8px;height:8px;margin-left:4px;border-radius:50%;background:#ef4444;vertical-align:middle}' +
    '#tfFaixa{position:sticky;top:0;z-index:60;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:8px 12px;background:#7f1d1d;color:#fff;font-weight:600}' +
    '#tfFaixa button{margin-left:auto}' +
    '#tfFundo{position:fixed;inset:0;z-index:120;display:flex;align-items:flex-start;justify-content:center;padding:4vh 12px;background:rgba(0,0,0,.6);overflow:auto}' +
    '#tfFundo[hidden]{display:none}.tf-caixa{width:100%;max-width:720px;background:var(--card,#141b2e);color:var(--tx,#e8edf4);border-radius:12px;padding:14px 14px 16px;box-sizing:border-box}' +
    '.tf-caixa input,.tf-caixa select{box-sizing:border-box;background:var(--card2,#232834);border:1px solid var(--line,#2c333f);color:var(--tx,#e8edf4);border-radius:8px;padding:9px 10px;font-size:16px}' +
    '.tf-cab{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px}.tf-cab h3{margin:0;font-size:18px;flex:1 1 200px}' +
    '.tf-it{border:1px solid #2b3650;border-left-width:5px;border-radius:9px;padding:9px 10px;margin:8px 0}' +
    '.tf-it.vermelha{border-left-color:#ef4444}.tf-it.amarela{border-left-color:#eab308}.tf-it.verde{border-left-color:#22c55e}.tf-it.de_outro{opacity:.6}' +
    '.tf-abre{cursor:pointer}.tf-abre:hover{background:rgba(148,163,184,.08)}.tf-it.alvo{outline:2px solid #60a5fa;outline-offset:1px}' +
    '.tf-tit{font-weight:700;overflow-wrap:anywhere}.tf-sub{font-size:13px;color:var(--mut,#9aa6c2);margin-top:3px;overflow-wrap:anywhere}' +
    '.tf-bts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.tf-bts input{flex:1 1 160px;min-width:0}' +
    '.tf-form{display:grid;gap:8px;margin:8px 0 4px}.tf-form .tf-lin{display:flex;flex-wrap:wrap;gap:8px}.tf-form .tf-lin>*{flex:1 1 220px;min-width:0}' +
    '.tf-msg{font-size:13px;margin-top:6px}.tf-vazio{margin-top:14px;text-align:left}.tf-vazio h4{margin:0 0 4px;font-size:15px}';
  document.head.appendChild(s);
}

/* o botão (o número e o sinal) e a faixa da 🔴 */
function _tfDesenharBotao(){
  const b = document.getElementById('btTarefas'); if(!b) return;
  const n = _tfPraMim().length, novas = (_tfDados && _tfDados.novas) || 0;
  b.style.display = '';
  b.innerHTML = '📋 Tarefas' + (n ? '<span class="tf-n">' + n + '</span>' : '') + (novas ? '<span class="tf-sinal" title="' + novas + ' nova(s)"></span>' : '');   /* (12/12: o número vermelho enquanto houver — não só até abrir) */
  b.title = n ? n + ' tarefa(s) do galpão' + (novas ? ' — ' + novas + ' nova(s)' : '') : 'nenhuma tarefa do galpão agora';
  const urg = _tfPraMim().filter(function(t){ return t.prioridade === 'vermelha'; });
  let f = document.getElementById('tfFaixa');
  if(!urg.length){ if(f) f.remove(); return; }
  if(!f){ f = document.createElement('div'); f.id = 'tfFaixa'; document.body.insertBefore(f, document.body.firstChild); }
  f.innerHTML = '<span>🔴 Tarefa urgente' + (urg.length > 1 ? ' (' + urg.length + ')' : '') + ': ' + esc(urg[0].titulo) + '</span><button class="btn sm" onclick="abrirTarefas()">Ver</button>';
}

async function _tfCarregar(){
  if(typeof WMS_LIGADO === 'undefined' || !WMS_LIGADO || !opAtual()) return;
  let r = null;
  try { r = await api('{{PREFIXO}}/galpao-tarefas' + (_tfAberta && _tfFeitas ? '?feitas=1' : ''), { cache: 'no-store' }); } catch(e){ r = { ok: false, erro: 'sem rede' }; }
  if(r && r.ok === true){ _tfDados = r; _tfErro = ''; }
  else _tfErro = String((r && r.erro) || 'não consegui carregar as tarefas');
  _tfDesenharBotao();
  if(_tfAberta) _tfDesenhar();
}

/* com a fila de pedidos vazia: as tarefas no lugar do "nenhum pedido" (o painel chama) */
function tarefasNoVazio(){
  if(typeof WMS_LIGADO === 'undefined' || !WMS_LIGADO) return '';
  const l = _tfPraMim();
  if(!l.length) return '';
  return '<div class="tf-vazio"><h4>📋 Sem pedidos agora — tarefas do galpão (' + l.length + ')</h4>' +
    l.slice(0, 5).map(function(t){ return '<div class="tf-it tf-abre ' + esc(t.prioridade) + '" data-tf="' + esc(t.id) + '" onclick="abrirTarefas(this.dataset.tf)" title="abrir as tarefas"><div class="tf-tit">' + (_TF_COR[t.prioridade] || '') + ' ' + esc(t.titulo) + '</div>' +
      (t.estado === 'minha' ? '<div class="tf-sub">com você</div>' : '') + '</div>'; }).join('') +
    '<button class="btn sec sm" onclick="abrirTarefas()">Ver as tarefas</button></div>';
}

async function abrirTarefas(alvo){
  _tfCss();
  _tfAlvo = alvo || null; _tfRolar = !!_tfAlvo;   /* (12/12: a tocada na fila vazia — a lista abre nela) */
  let f = document.getElementById('tfFundo');
  if(!f){
    f = document.createElement('div'); f.id = 'tfFundo';
    f.innerHTML = '<div class="tf-caixa" role="dialog" aria-modal="true" aria-labelledby="tfTit"><div id="tfCorpo"></div></div>';
    f.addEventListener('click', function(ev){ if(ev.target === f) fecharTarefas(); });
    document.body.appendChild(f);
  }
  f.hidden = false; _tfAberta = true;
  _tfDesenhar();
  /* abriu a lista: o sinal apaga (o servidor guarda quando eu vi) */
  try { const v = await postJson('{{PREFIXO}}/galpao-tarefas-visto', {}); if(v && v.ok && _tfDados) _tfDados.novas = 0; } catch(e){ /* (o sinal fica: na próxima ele apaga) */ }
  await _tfCarregar();
}
function fecharTarefas(){ const f = document.getElementById('tfFundo'); if(f) f.hidden = true; _tfAberta = false; _tfBipando = null; _tfCriando = false; }

function _tfItem(t, admin){
  const sub = [];
  if(t.detalhe) sub.push(esc(t.detalhe));
  if(t.posicao) sub.push('📍 ' + esc(t.posicao));
  if(t.sku) sub.push('📦 ' + esc(t.sku));
  if(t.criada_em) sub.push(_tfHa(t.criada_em) + (t.criada_por ? ' · por ' + esc(t.criada_por) : ''));
  if(t.estado === 'minha') sub.push('<b>com você</b>');
  else if(t.estado === 'de_outro') sub.push('com ' + esc(t.pegou && t.pegou.quem));
  const id = esc(t.id), bts = [];
  if(t.origem === 'sistema' && t.link) bts.push('<a class="btn sec sm" href="' + esc(t.link) + '" target="_blank" rel="noopener">↗ Abrir</a>');
  if(t.estado === 'livre') bts.push('<button class="btn sec sm" onclick="_tfAcao(\'pegar\',\'' + id + '\')">✋ Pegar</button>');
  if(t.estado === 'minha' || (admin && t.estado === 'de_outro')) bts.push('<button class="btn sec sm" onclick="_tfAcao(\'soltar\',\'' + id + '\')">Soltar</button>');
  if(t.origem !== 'sistema' && (t.estado !== 'de_outro' || admin)){
    if(t.posicao && _tfBipando === t.id) bts.push('<input id="tfBipe" placeholder="bipe a etiqueta de ' + esc(t.posicao) + '" autocomplete="off" onkeydown="if(event.key===\'Enter\')_tfFeito(\'' + id + '\')"><button class="btn sm" onclick="_tfFeito(\'' + id + '\')">✅ OK</button>');
    else bts.push('<button class="btn sm" onclick="' + (t.posicao ? '_tfBipar(\'' + id + '\')' : '_tfFeito(\'' + id + '\')') + '">✅ Feito</button>');
  }
  if(admin && t.origem !== 'sistema') bts.push('<button class="btn sec sm" onclick="_tfAcao(\'cancelar\',\'' + id + '\')">🗑️ Cancelar</button>');
  if(t.origem === 'sistema') sub.push('some sozinha quando for feita');
  return '<div class="tf-it ' + esc(t.prioridade) + ' ' + esc(t.estado || '') + (t.id === _tfAlvo ? ' alvo' : '') + '" data-tf="' + id + '"><div class="tf-tit">' + (_TF_COR[t.prioridade] || '') + ' ' + esc(t.titulo) + '</div>' +
    '<div class="tf-sub">' + sub.join(' · ') + '</div>' + (bts.length ? '<div class="tf-bts">' + bts.join('') + '</div>' : '') + '</div>';
}

function _tfDesenhar(){
  const c = document.getElementById('tfCorpo'); if(!c) return;
  /* o que está sendo digitado (a tarefa nova, o bipe) sobrevive ao redesenho — a lista se atualiza de minuto em minuto (Codex #1232) */
  const rascunho = {}, foco = document.activeElement && document.activeElement.id, bipe = document.getElementById('tfBipe');
  ['tfTitulo', 'tfPrio', 'tfPara', 'tfPos', 'tfSku'].forEach(function(k){ const e = document.getElementById(k); if(e) rascunho[k] = e.value; });
  const bipeV = bipe ? bipe.value : '', bipeDe = bipe ? _tfBipeDe : null;
  const d = _tfDados || {}, admin = d.admin === true, todas = d.tarefas || [];
  let h = '<div class="tf-cab"><h3 id="tfTit">📋 Tarefas do galpão</h3>' + (admin ? '<button class="btn sm" onclick="_tfNova()">+ Nova tarefa</button>' : '') +
    '<button class="btn sec sm" onclick="fecharTarefas()">Fechar</button></div>';
  if(_tfErro) h += '<div class="tf-msg">⚠️ ' + esc(_tfErro) + '</div>';
  (d.avisos || []).forEach(function(a){ h += '<div class="tf-msg">⚠️ ' + esc(a) + '</div>'; });
  if(admin && _tfCriando) h += _tfForm();
  h += '<div id="tfMsg" class="tf-msg"></div>';
  if(!_tfDados && !_tfErro) h += '<div class="tf-msg">carregando…</div>';
  else if(!todas.length) h += '<div class="tf-msg">✅ Nenhuma tarefa aberta.</div>';
  h += todas.map(function(t){ return _tfItem(t, admin); }).join('');
  if(admin){
    h += '<div class="tf-bts"><button class="btn sec sm" onclick="_tfVerFeitas()">' + (_tfFeitas ? 'Esconder as feitas' : '✅ Ver as feitas (7 dias)') + '</button></div>';
    if(_tfFeitas) h += (d.feitas || []).map(function(t){
      const f = t.feita || t.cancelada || {};
      const ini = Date.parse(t.criada_em || ''), fim = Date.parse(f.em || '');   /* (levou: de quando nasceu até quando foi feita — Codex #1232) */
      return '<div class="tf-it ' + esc(t.prioridade) + '"><div class="tf-tit">' + (t.feita ? '✅ ' : '🗑️ ') + esc(t.titulo) + '</div><div class="tf-sub">' +
        (t.feita ? 'feita por ' : 'cancelada por ') + esc(f.quem) + ' ' + _tfHa(f.em) + (ini > 0 && fim >= ini ? ' · levou ' + _tfDur(Math.round((fim - ini) / 60000)) : '') + '</div></div>';
    }).join('') || '<div class="tf-msg">nenhuma nos últimos 7 dias</div>';
  }
  c.innerHTML = h;
  Object.keys(rascunho).forEach(function(k){ const e = document.getElementById(k); if(e) e.value = rascunho[k]; });
  const i = document.getElementById('tfBipe');
  _tfBipeDe = i ? _tfBipando : null;
  if(i){ if(bipeDe === _tfBipando) i.value = bipeV; i.focus(); }   /* (o bipe de outra tarefa não vem junto) */
  else if(foco && (foco in rascunho)){ const e = document.getElementById(foco); if(e) e.focus(); }
  if(_tfRolar){   /* (a tocada na fila vazia: rola até ela uma vez; a que já saiu da lista não rola) */
    const a = Array.prototype.find.call(c.querySelectorAll('.tf-it'), function(e){ return e.dataset.tf === _tfAlvo; });
    if(a){ _tfRolar = false; a.scrollIntoView({ block: 'center' }); }
  }
}

function _tfMsg(t){ const m = document.getElementById('tfMsg'); if(m) m.textContent = t; }
async function _tfAcao(acao, id){
  if(_tfFazendo) return;
  if(acao === 'cancelar' && !confirm('Cancelar esta tarefa?')) return;
  _tfFazendo = true;
  try {
    const r = await postJson('{{PREFIXO}}/galpao-tarefas-' + acao, { id: id });
    if(!r || r.ok !== true){ _tfMsg('⚠️ ' + String((r && r.erro) || 'não deu certo — tente de novo')); return; }
  } catch(e){ _tfMsg('⚠️ sem rede — tente de novo'); return; }
  finally { _tfFazendo = false; }
  await _tfCarregar();
}
function _tfBipar(id){ _tfBipando = id; _tfDesenhar(); }
async function _tfFeito(id){
  if(_tfFazendo) return;
  const i = document.getElementById('tfBipe'), bipe = _tfBipando === id && i ? i.value.trim() : '';
  if(_tfBipando === id && !bipe){ _tfMsg('⚠️ bipe a etiqueta da posição'); return; }
  _tfFazendo = true;
  try {
    const r = await postJson('{{PREFIXO}}/galpao-tarefas-feito', bipe ? { id: id, bipe: bipe } : { id: id });
    if(!r || r.ok !== true){ _tfMsg('⚠️ ' + String((r && r.erro) || 'não deu certo — tente de novo')); const j = document.getElementById('tfBipe'); if(j){ j.value = ''; j.focus(); } return; }   /* (o campo de agora: a lista pode ter se redesenhado na espera) */
  } catch(e){ _tfMsg('⚠️ sem rede — tente de novo'); return; }
  finally { _tfFazendo = false; }
  _tfBipando = null;
  toast('✅ tarefa feita', 2500);
  await _tfCarregar();
}

/* o admin cria: o texto, a prioridade e, se quiser, a posição, o produto e pra quem (os nomes do login) */
function _tfForm(){
  const ops = (_tfOperadores || []).map(function(n){ return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('');
  return '<div class="tf-form"><input id="tfTitulo" maxlength="200" placeholder="O que é pra fazer (ex.: juntar o 10-PLY-100 da A-08 na A-04)">' +
    '<div class="tf-lin"><select id="tfPrio"><option value="vermelha">🔴 urgente (aparece na hora)</option><option value="amarela" selected>🟡 moderada</option><option value="verde">🟢 leve</option></select>' +
    '<select id="tfPara"><option value="">para qualquer estoquista</option>' + ops + '</select></div>' +
    '<div class="tf-lin"><input id="tfPos" placeholder="posição (opcional: o feito pede o bipe dela)" autocomplete="off"><input id="tfSku" placeholder="produto/SKU (opcional)" autocomplete="off"></div>' +
    '<div class="tf-bts"><button class="btn sm" onclick="_tfCriar()">Criar tarefa</button><button class="btn sec sm" onclick="_tfCriando=false;_tfDesenhar()">Cancelar</button></div></div>';
}
async function _tfNova(){
  _tfCriando = true;
  _tfEnvio = 'tf-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);   /* (Codex, revisão de 11/12: o recibo DESTA ação de criar — o Criar de novo depois de uma resposta perdida manda o mesmo, e o servidor devolve a que ele criou; o formulário aberto de novo é outra ação) */
  if(!_tfOperadores){ try { const o = await api('{{PREFIXO}}/operadores'); _tfOperadores = (o && Array.isArray(o.operadores)) ? o.operadores : []; } catch(e){ _tfOperadores = []; } }
  _tfDesenhar();
  const t = document.getElementById('tfTitulo'); if(t) t.focus();
}
async function _tfCriar(){
  if(_tfFazendo) return;
  const v = function(id){ const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  const corpo = { titulo: v('tfTitulo'), prioridade: v('tfPrio'), posicao: v('tfPos'), sku: v('tfSku'), para: v('tfPara'), envio: _tfEnvio };
  if(!corpo.titulo){ _tfMsg('⚠️ escreva o que é pra fazer'); return; }
  _tfFazendo = true;
  let rep = false;
  try {
    const r = await postJson('{{PREFIXO}}/galpao-tarefas-criar', corpo);
    if(!r || r.ok !== true){ _tfMsg('⚠️ ' + String((r && r.erro) || 'não criei — tente de novo')); return; }
    rep = !!r.repetido;
  } catch(e){ _tfMsg('⚠️ ficou sem resposta — pode ter sido criada: toque Criar tarefa de novo pra conferir (não cria outra)'); return; }
  finally { _tfFazendo = false; }
  _tfCriando = false;
  toast(rep ? '✅ a tarefa já tinha sido criada (não duplicou)' : '✅ tarefa criada', 2500);
  await _tfCarregar();
}
async function _tfVerFeitas(){ _tfFeitas = !_tfFeitas; _tfDesenhar(); await _tfCarregar(); }

/* de minuto em minuto, com a página à vista (as do sistema nascem a qualquer hora) */
function _tfIniciar(){
  if(typeof WMS_LIGADO === 'undefined' || !WMS_LIGADO || _tfTimer) return;
  _tfCss();
  _tfCarregar();
  _tfTimer = setInterval(function(){ if(!document.hidden) _tfCarregar(); }, 60000);
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) _tfCarregar(); });
}
_tfIniciar();
