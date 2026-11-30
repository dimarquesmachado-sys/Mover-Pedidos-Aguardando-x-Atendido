/* Toolbox — LINK QUE ABRE A LISTA DO BLING JÁ PESQUISADA (2.1.25, 30/11 — pedido do dono: "tem como a toolbox entrar nas
   telas de pedido do bling e de nota fiscal e pesquisar o número do pedido, e se for nota, pesquisar o número da nota
   fiscal. fica melhor pra gente ver só o pedido e só a NF, sem tá dentro deles… o que interessa mais mesmo é ver o
   status do pedido no bling").

   O checkout manda o link assim:
     https://www.bling.com.br/vendas.php?tb_busca=125646&tb_desde=2026-11-27#list          (pedido, pelo nº do pedido)
     https://www.bling.com.br/notas.fiscais.php?tb_busca=131255&tb_desde=2026-11-27#list   (nota, pelo nº da nota)
   Aqui, na página do Bling: tira os parâmetros do endereço (F5 não pesquisa de novo), espera a lista, escreve o número
   na caixa de pesquisa e toca na lupa — o mesmo que a pessoa faz. Sem a Toolbox, o link só abre a lista.

   A tela do Bling (vista pelo dono no Inspecionar, 30/11):
     caixa   input#pesquisa-mini (as duas telas)      lupa   div#btn-mini-search, dentro de .search-actions
     período button#dtButton (texto em span#interval_tmp_calendar: "31/10/2026 até 30/11/2026")
             abre div#dialog-picker: .input-daterange com DOIS campos dd/mm/aaaa (início e fim) e o botão "Filtrar".
             Os ids dos campos MUDAM de tela pra tela (pedidos: filtro-data-alteracao-ini/-fim; notas: data-ini/-fim):
             por isso vale a posição — o 1º é o início, o 2º o fim.
   A pesquisa só olha o período da tela (o Bling abre nos últimos 30 dias). O pedido/nota está entre `tb_desde` (a data
   mais antiga em que pode estar; sem ela, o início da tela) e HOJE — então o período tem que cobrir esse trecho inteiro
   (Codex #1016: começar antes não basta, se terminar antes também). Não cobre: ajusta o início e/ou o fim antes de
   pesquisar e confere no texto do botão que pegou. Não pegou: pesquisa mesmo assim e avisa pra ajustar à mão. */
(function (raiz) {
  'use strict';
  var TELAS = { '/vendas.php': 'pedido', '/b/vendas.php': 'pedido', '/notas.fiscais.php': 'nf', '/b/notas.fiscais.php': 'nf' };
  var ESPERA_MS = 20000, PASSO_MS = 200, CALMA_MS = 700, CALMA_MAX_MS = 10000, PERIODO_MS = 10000;

  function lerPedido(loc) {
    var tela = TELAS[String((loc && loc.pathname) || '')];
    if (!tela) return null;
    var q;
    try { q = new URLSearchParams(String(loc.search || '')); } catch (e) { return null; }
    var num = String(q.get('tb_busca') || '').trim();
    if (!/^\d{1,15}$/.test(num)) return null;
    var d = String(q.get('tb_desde') || '').trim();
    return { tela: tela, numero: num, desde: /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) ? d : null };
  }
  function br(iso) { var p = String(iso).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function isoDe(txt) { var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(txt == null ? '' : txt).trim()); return m ? m[3] + '-' + m[2] + '-' + m[1] : null; }

  function criarFerramentas(env) {
    function dorme(ms) { return env.dorme(ms); }
    async function esperar(fn, ms) {
      for (var t = 0; ; t += PASSO_MS) { var r = fn(); if (r) return r; if (t >= ms) return null; await dorme(PASSO_MS); }
    }
    /* a lista do Bling apaga (opacity) enquanto carrega: espera ela ficar acesa um tempinho seguido */
    function acesa() { var dt = env.doc.getElementById('datatable'); return !dt || !dt.style || dt.style.opacity === '' || String(dt.style.opacity) === '1'; }
    async function calma() {
      var seguida = 0;
      for (var t = 0; t < CALMA_MAX_MS; t += PASSO_MS) { seguida = acesa() ? seguida + PASSO_MS : 0; if (seguida >= CALMA_MS) return true; await dorme(PASSO_MS); }
      return false;
    }
    function preencher(el, valor, eventos) {
      el.value = valor;
      for (var i = 0; i < eventos.length; i++) { try { el.dispatchEvent(new env.Evento(eventos[i], { bubbles: true })); } catch (e) { /* segue */ } }
    }
    return { dorme: dorme, esperar: esperar, calma: calma, preencher: preencher };
  }

  /* o período da tela passa a cobrir de `desde` (aaaa-mm-dd ou null) até hoje.
     → { mudou:false } (já cobria, ou não há o que conferir) · { mudou:true, de, ate } · { erro, de?, ate? } */
  async function ajustarPeriodo(env, F, desde) {
    var doc = env.doc;
    var botao = doc.getElementById('dtButton'), janela = doc.getElementById('dialog-picker');
    var campos = janela ? janela.querySelectorAll('.input-daterange input[type="text"]') : null;
    if (!botao || !janela || !campos || campos.length !== 2) return desde ? { erro: 'sem_periodo' } : { mudou: false };
    var ini = campos[0], fim = campos[1];
    var hoje = env.hoje();
    var alvo = desde ? (desde > hoje ? hoje : desde) : null;   /* data no futuro não existe: vale hoje */
    var iniAtual = isoDe(ini.value), fimAtual = isoDe(fim.value);
    if (!iniAtual && !alvo) return { mudou: false };   /* sem data pedida e início ilegível: não dá pra montar um período */
    var mudaIni = !!alvo && (!iniAtual || iniAtual > alvo);
    var mudaFim = !fimAtual || fimAtual < hoje;
    if (!mudaIni && !mudaFim) return { mudou: false };
    var de = mudaIni ? alvo : iniAtual, ate = mudaFim ? hoje : fimAtual;
    var filtrar = null, bts = janela.querySelectorAll('button');
    for (var i = 0; i < bts.length; i++) if (String(bts[i].textContent || '').trim() === 'Filtrar') { filtrar = bts[i]; break; }
    if (!filtrar) return { erro: 'sem_filtrar', de: de, ate: ate };
    botao.click();
    await F.dorme(300);
    if (mudaIni) F.preencher(ini, br(de), ['input', 'keyup', 'change']);
    if (mudaFim) F.preencher(fim, br(ate), ['input', 'keyup', 'change']);
    filtrar.click();
    var pegou = await F.esperar(function () {
      var s = doc.getElementById('interval_tmp_calendar'), t = String((s && s.textContent) || '');
      return t.indexOf(br(de)) !== -1 && t.indexOf(br(ate)) !== -1;
    }, PERIODO_MS);
    return pegou ? { mudou: true, de: de, ate: ate } : { erro: 'periodo_nao_pegou', de: de, ate: ate };
  }

  /* → { via: 'nada' | 'sem_caixa' | 'pesquisou', periodo: null (sem caixa) | o que ajustarPeriodo devolveu } */
  async function rodar(env) {
    var ped = lerPedido(env.loc);
    if (!ped) return { via: 'nada' };
    /* o endereço fica sem os parâmetros: um F5 depois não pesquisa de novo por cima do que a pessoa fez */
    try { env.hist.replaceState(env.hist.state, '', String(env.loc.pathname) + String(env.loc.hash || '')); } catch (e) { /* segue */ }
    var F = criarFerramentas(env);
    var doc = env.doc;
    var oque = (ped.tela === 'nf' ? 'a NF ' : 'o pedido ') + ped.numero;
    var caixa = await F.esperar(function () { return doc.getElementById('pesquisa-mini'); }, ESPERA_MS);
    var lupa = caixa && (doc.getElementById('btn-mini-search') || doc.querySelector('#search-input .search-actions [title="Pesquisar"]'));
    if (!caixa || !lupa) { env.avisar('⚠️ Toolbox: não achei a caixa de pesquisa do Bling nesta tela — pesquise ' + oque + ' à mão', 'erro'); return { via: 'sem_caixa', periodo: null }; }
    /* a lista que a página pede ao abrir tem que chegar ANTES da nossa, senão ela cobre a pesquisa */
    await F.calma();
    F.preencher(caixa, ped.numero, ['change']);
    var periodo = await ajustarPeriodo(env, F, ped.desde);
    if (periodo.mudou) await F.calma();
    if (caixa.value !== ped.numero) F.preencher(caixa, ped.numero, ['change']);
    lupa.click();
    /* e de novo, depois que a lista assentar: se a carga da abertura chegou atrasada, a última palavra é a pesquisa */
    await F.dorme(1200);
    await F.calma();
    if (caixa.value !== ped.numero) F.preencher(caixa, ped.numero, ['change']);
    lupa.click();
    var faixa = periodo.de ? ' (' + br(periodo.de) + ' até ' + br(periodo.ate) + ')' : '';
    if (periodo.erro) env.avisar('⚠️ Toolbox: pesquisei ' + oque + ', mas não consegui ajustar o período da tela' + faixa + ' — se não aparecer, ajuste o período e pesquise de novo', 'erro');
    else env.avisar('🔎 Toolbox: pesquisei ' + oque + (periodo.mudou ? ' — período' + faixa : ''), 'ok');
    return { via: 'pesquisou', periodo: periodo };
  }

  raiz.tbBlingLista = { lerPedido: lerPedido, rodar: rodar, ajustarPeriodo: ajustarPeriodo, isoDe: isoDe, br: br, TELAS: TELAS };

  /* na página de verdade */
  if (typeof document === 'undefined' || typeof location === 'undefined' || raiz.__tbBlingListaTeste) return;
  if (raiz.top !== raiz || raiz.__tbBlingLista) return;
  raiz.__tbBlingLista = true;
  if (!lerPedido(location)) return;
  function avisar(msg, tipo) {
    try {
      var d = document.createElement('div');
      d.textContent = msg;
      d.setAttribute('style', 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483647;max-width:min(720px,calc(100vw - 32px));' +
        'padding:10px 18px;border-radius:10px;font:600 14px system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.35);' +
        (tipo === 'erro' ? 'background:#fde68a;color:#111;border:2px solid #b45309' : 'background:#dcfce7;color:#14532d;border:2px solid #16a34a'));
      (document.body || document.documentElement).appendChild(d);
      setTimeout(function () { try { d.remove(); } catch (e) { /* já saiu */ } }, tipo === 'erro' ? 15000 : 6000);
    } catch (e) { /* sem aviso */ }
  }
  /* o "hoje" do Bling é o de São Paulo (o navegador pode estar em outro fuso) */
  function hoje() {
    try { var t = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t; } catch (e) { /* cai no fuso do navegador */ }
    var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  rodar({ doc: document, loc: location, hist: history, Evento: Event, hoje: hoje, avisar: avisar,
          dorme: function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); } })
    .catch(function () { /* nada a fazer: a página do Bling segue normal */ });
})(typeof window !== 'undefined' ? window : this);
