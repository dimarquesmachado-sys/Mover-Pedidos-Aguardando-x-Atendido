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
  raiz.tbEsteiraAba = tbEsteiraAba;
  if (typeof module !== 'undefined' && module.exports) module.exports = { tbEsteiraAba: tbEsteiraAba };
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage && chrome.tabs) {
    chrome.runtime.onMessage.addListener(function (msg, quem) { tbEsteiraAba(msg, quem, chrome.tabs); return false; });
  }
})(typeof self !== 'undefined' ? self : globalThis);
