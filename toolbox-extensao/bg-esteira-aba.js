/* ESTEIRA — o fundo das duas abas (Toolbox 2.1.40, 25/12/2026): a página não consegue se trazer pra frente nem se fechar sempre;
   o fundo consegue. Só mexe na aba que PEDIU, e só se ela é do Bling:
     { tipo: 'TB_ESTEIRA_ABA', acao: 'frente' } → a aba da LISTA vem pra frente (o robô de salvar roda nela; em aba escondida o
       navegador segura os relógios e ele se arrastaria);
     { tipo: 'TB_ESTEIRA_ABA', acao: 'fechar' } → fecha a aba da GRADE. */
(function (raiz) {
  'use strict';
  function tbEsteiraAba(msg, quem, abas) {
    if (!msg || msg.tipo !== 'TB_ESTEIRA_ABA') return false;
    var aba = quem && quem.tab;
    if (!aba || aba.id == null || !/^https:\/\/([a-z0-9-]+\.)*bling\.com\.br\/produtos\.php/i.test(String((quem.url || aba.url) || ''))) return false;
    if (msg.acao === 'frente') { abas.update(aba.id, { active: true }); return true; }
    if (msg.acao === 'fechar') { abas.remove(aba.id); return true; }
    return false;
  }
  /* 2.1.44 — A MEMÓRIA DAS DUAS ABAS: a reserva de quando o armazenamento no disco não grava (o Firefox do dono, 25/12). Guarda só os recados da grade
     (os três nomes dela, com o token), por um dia, na memória do navegador (`storage.session`; sem ele, aqui mesmo), e avisa as abas do Bling.
       { tipo: 'TB_ESTEIRA_MEMORIA', acao: 'guardar', dados } | { acao: 'ler' | 'apagar', chaves } → { ok: true, dados } | { ok: false }
     amb: { ler(chaves|null) → Promise, gravar(obj) → Promise, apagar(chaves) → Promise, avisar(mudancas), agora() } */
  var CHAVE = /^esteira_grade_(aba|pedido|resposta)_[a-z0-9]{12,40}$/, VALE_MS = 24 * 3600 * 1000;
  function daGrade(quem) { var aba = quem && quem.tab; return !!aba && aba.id != null && /^https:\/\/([a-z0-9-]+\.)*bling\.com\.br\/produtos\.php/i.test(String((quem.url || aba.url) || '')); }
  function tbEsteiraMemoria(msg, quem, amb) {
    if (!msg || msg.tipo !== 'TB_ESTEIRA_MEMORIA') return null;
    var nao = { ok: false };
    if (!daGrade(quem)) return Promise.resolve(nao);
    var certas = function (l) { return Array.isArray(l) && l.length > 0 && l.every(function (k) { return CHAVE.test(k); }); };
    var p;
    if (msg.acao === 'ler' && certas(msg.chaves)) p = amb.ler(msg.chaves).then(function (d) { return { ok: true, dados: d || {} }; });
    else if (msg.acao === 'apagar' && certas(msg.chaves)) p = amb.apagar(msg.chaves).then(function () { return { ok: true }; });
    else if (msg.acao === 'guardar' && msg.dados && certas(Object.keys(msg.dados))) p = amb.ler(null).then(function (tudo) {
      var velhas = Object.keys(tudo || {}).filter(function (k) { return CHAVE.test(k) && !(tudo[k] && amb.agora() - Number(tudo[k].em) <= VALE_MS); });
      return velhas.length ? amb.apagar(velhas) : null;
    }).then(function () { return amb.gravar(msg.dados); }).then(function () {
      var m = {}; Object.keys(msg.dados).forEach(function (k) { m[k] = { newValue: msg.dados[k] }; }); amb.avisar(m); return { ok: true };
    });
    else return Promise.resolve(nao);
    return p.catch(function () { return nao; });
  }
  function memoriaDoNavegador() {
    var s = chrome.storage && chrome.storage.session, g = {};
    var pegar = function (k) { var o = {}; (k == null ? Object.keys(g) : [].concat(k)).forEach(function (x) { if (x in g) o[x] = g[x]; }); return o; };
    return { agora: function () { return Date.now(); },
      ler: function (k) { return s ? s.get(k) : Promise.resolve(pegar(k)); },
      gravar: function (o) { return s ? s.set(o) : Promise.resolve(Object.assign(g, o)); },
      apagar: function (k) { return s ? s.remove(k) : Promise.resolve([].concat(k).forEach(function (x) { delete g[x]; })); },
      avisar: function (m) { chrome.tabs.query({ url: 'https://*.bling.com.br/*' }, function (abas) { void chrome.runtime.lastError; (abas || []).forEach(function (a) { chrome.tabs.sendMessage(a.id, { tipo: 'TB_ESTEIRA_MUDOU', mudancas: m }, function () { void chrome.runtime.lastError; }); }); }); } };
  }

  raiz.tbEsteiraAba = tbEsteiraAba; raiz.tbEsteiraMemoria = tbEsteiraMemoria;
  if (typeof module !== 'undefined' && module.exports) module.exports = { tbEsteiraAba: tbEsteiraAba, tbEsteiraMemoria: tbEsteiraMemoria, memoriaDoNavegador: memoriaDoNavegador };
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage && chrome.tabs) {
    var _memoria = null;
    chrome.runtime.onMessage.addListener(function (msg, quem, responder) {
      if (msg && msg.tipo === 'TB_ESTEIRA_MEMORIA') { if (!_memoria) _memoria = memoriaDoNavegador(); tbEsteiraMemoria(msg, quem, _memoria).then(responder); return true; }
      tbEsteiraAba(msg, quem, chrome.tabs); return false;
    });
  }
})(typeof self !== 'undefined' ? self : globalThis);
