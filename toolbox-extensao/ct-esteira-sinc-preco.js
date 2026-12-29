/* ESTEIRA — MANDAR O PREÇO DO BLING PRAS LOJAS (Toolbox 2.1.66, 29/12/2026), tirado do ct-esteira.js, que tinha passado de 4.000 linhas (o teto da casa é ~3.000; Codex A343).
   A lista de lojas da conta, achar a loja certa pelo nome (ambígua não chuta) e a sincronização de preço do próprio Bling, loja por loja.
   `d` traz o log e a espera da Esteira. */
(function (raiz) {
  'use strict';

  function criarEsteiraSincPreco(d) {
  var log = d.log, espera = d.espera;

  // ---- Sincronizar precos pro marketplace (empurra preco ja salvo no Bling) ----
  // reusa listarLojasVirtuaisAtivas para obter idLoja+idIntegracao por marketplace
  var gradeLojasSync = null;

  async function obterLojasSync() {
    if (gradeLojasSync) return gradeLojasSync;
    var r = await fetch('https://www.bling.com.br/services/produtos.server.php?f=listarLojasVirtuaisAtivas', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest' },
      body: 'xajax=listarLojasVirtuaisAtivas&xajaxr=' + Date.now() +
        '&xajaxargs[]=' + encodeURIComponent('<xjxobj></xjxobj>') +
        '&xajaxargs[]=listaLojasAtivasGeneralPrice' +
        '&xajaxargs[]=' + encodeURIComponent('Selecione a plataforma')
    });
    var txt = await r.text();
    gradeLojasSync = {};

    // estrategia 1: array dentro de montarListaLojasAtivasAvancado([...])
    var arr = null;
    var m = txt.match(/montarListaLojasAtivasAvancado\((\[[\s\S]*?\])\s*,/);
    if (m) { try { arr = JSON.parse(m[1]); } catch (e) { arr = null; } }

    // estrategia 2: primeiro array JSON que contenha "idIntegracao"
    if (!arr) {
      var m2 = txt.match(/(\[\s*\{[\s\S]*?idIntegracao[\s\S]*?\}\s*\])/);
      if (m2) { try { arr = JSON.parse(m2[1]); } catch (e) { arr = null; } }
    }

    // estrategia 3: extrair cada objeto {..."idIntegracao"...} individualmente
    if (!arr) {
      arr = [];
      var rx = /\{[^{}]*?"idIntegracao"[^{}]*?\}/g, mm;
      while ((mm = rx.exec(txt)) !== null) {
        try { arr.push(JSON.parse(mm[0])); } catch (e) {}
      }
      if (!arr.length) arr = null;
    }

    if (arr && arr.length) {
      arr.forEach(function (l) {
        var chave = String(l.nomeLoja || '').trim().toLowerCase();
        if (chave) gradeLojasSync[chave] = { id: l.id, idIntegracao: l.idIntegracao, tipoIntegracao: l.tipoIntegracao, nomeLoja: l.nomeLoja };
      });
      log('   (lista de lojas lida: ' + Object.keys(gradeLojasSync).length + ' loja(s))');
    } else {
      // diagnostico: mostra o inicio da resposta para entender o formato
      var amostra = String(txt || '').replace(/\s+/g, ' ').slice(0, 200);
      log('   (aviso: nao encontrei a lista de lojas. Resposta comeca com: ' + amostra + ')', 'aviso');
    }
    return gradeLojasSync;
  }

  /* ACERTO (Codex #238 r5, P1 — 1o da fila): o match tolerante pegava a PRIMEIRA loja
     parecida. Com "Amazon" e "Amazon Full" na mesma conta, sincronizar podia empurrar
     preco pra loja ERRADA, em silencio. Agora: exato vence; sem exato, so aceita se o
     parcial for UNICO — ambiguo devolve a lista pra quem chamou avisar e PULAR. */
  function acharLojaSync(lojas, nomeMk) {
    var chave = String(nomeMk || '').trim().toLowerCase();
    if (lojas[chave]) return lojas[chave];
    var candidatos = Object.keys(lojas).filter(function (k) {
      return k.indexOf(chave) !== -1 || chave.indexOf(k) !== -1;
    });
    if (candidatos.length === 1) return lojas[candidatos[0]];
    if (candidatos.length > 1) return { __ambiguo: candidatos.slice() };
    return null;
  }

  function xjxProdutos(ids) {
    var itens = ids.map(function (id, i) { return '<e><k>' + i + '</k><v>' + id + '</v></e>'; }).join('');
    return '<xjxobj>' + itens + '</xjxobj>';
  }

  async function sincronizarPrecoLoja(loja, idsProdutos) {
    var arg = '<xjxobj>' +
      '<e><k>idLoja</k><v>' + loja.id + '</v></e>' +
      '<e><k>idIntegracao</k><v>' + loja.idIntegracao + '</v></e>' +
      '<e><k>integrationType</k><v>' + loja.tipoIntegracao + '</v></e>' +
      '<e><k>formvalues</k><v>' + xjxProdutos(idsProdutos) + '</v></e>' +
      '</xjxobj>';
    var body = 'xajax=sincronizarPrecosEmMassa&xajaxr=' + Date.now() + '&xajaxargs[]=' + encodeURIComponent(arg);
    var r = await fetch('https://www.bling.com.br/services/produtos.server.php?f=sincronizarPrecosEmMassa', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest' },
      body: body
    });
    /* Codex #238 (P1): HTTP de erro, tela de login ou corpo estranho caiam no "ok" e o log
       dizia [OK] sem nada ter sincronizado. Agora: r.ok primeiro, e corpo nao reconhecido
       e FALHA com amostra pro log. So os contratos conhecidos ("" / [] / error:false) passam. */
    if (!r.ok) return { ok: false, msg: 'HTTP ' + r.status + ' na sincronizacao' };
    var txt = await r.text();
    if (!txt || txt === '[]') return { ok: true, async: false };
    try {
      var j = JSON.parse(txt);
      if (j.error === false) return { ok: true, async: !!j.isAsync };
      if (j.error === true) return { ok: false, msg: (j.msg || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() };
      return { ok: false, msg: 'resposta nao reconhecida: ' + txt.slice(0, 120) };
    } catch (e) {}
    return { ok: false, msg: 'resposta nao-JSON (login caiu?): ' + txt.slice(0, 120) };
  }

  // sincroniza preco dos produtos alterados, por marketplace afetado
  async function sincronizarPrecosGrade(plano) {
    var lojas = await obterLojasSync();
    // agrupa: por marketplace -> lista de idProduto que tiveram preco tocado
    var porMk = {};
    plano.forEach(function (p) {
      p.itens.forEach(function (it) {
        if (!porMk[it.mk]) porMk[it.mk] = {};
        porMk[it.mk][p.idp] = true;
      });
    });
    log('--- Sincronizando precos para os marketplaces ---');
    var okT = 0, erroT = 0;
    for (var mk in porMk) {
      if (!porMk.hasOwnProperty(mk)) continue;
      var loja = acharLojaSync(lojas, mk);
      /* ACERTO: alvo nao resolvido agora CONTA como erro (o resumo dizia "0 com erro"
         mesmo sem ter sincronizado nada) e ambiguo PULA em vez de chutar a loja. */
      if (loja && loja.__ambiguo) { erroT++; log('   [ERRO] ' + mk + ': nome bate com mais de uma loja (' + loja.__ambiguo.join(', ') + ') — renomeie no Bling ou sincronize por la', 'erro'); continue; }
      if (!loja) { erroT++; log('   [ERRO] ' + mk + ': loja nao encontrada para sincronizar', 'erro'); continue; }
      var ids = Object.keys(porMk[mk]);
      try {
        var res = await sincronizarPrecoLoja(loja, ids);
        if (res.ok) { okT++; log('   [OK] ' + mk + ' - ' + ids.length + ' produto(s)' + (res.async ? ' (assincrono, confira a area de gestao do Bling)' : ''), 'ok'); }
        else { erroT++; log('   [ERRO] ' + mk + ': ' + (res.msg || 'falha'), 'erro'); }
      } catch (e) {
        erroT++; log('   [ERRO] ' + mk + ': ' + (e && e.message || e), 'erro');
      }
      await espera(400);
    }
    log('--- Sincronizacao de precos: ' + okT + ' loja(s) OK, ' + erroT + ' com erro ---', erroT ? 'aviso' : 'ok');
  }

  return { obterLojasSync: obterLojasSync, acharLojaSync: acharLojaSync, sincronizarPrecoLoja: sincronizarPrecoLoja, sincronizarPrecosGrade: sincronizarPrecosGrade };
  }

  raiz.criarEsteiraSincPreco = criarEsteiraSincPreco;
  if (typeof module !== 'undefined' && module.exports) module.exports = { criarEsteiraSincPreco: criarEsteiraSincPreco };
})(typeof window !== 'undefined' ? window : globalThis);
