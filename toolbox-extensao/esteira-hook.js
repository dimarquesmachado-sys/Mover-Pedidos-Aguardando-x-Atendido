/* ESTEIRA BLING - page-hook v0.14.1 (roda no contexto da pagina)
   Escuta a consulta que o Bling faz quando o painel multiloja de um
   produto abre (obterVinculoProdutosMultilojas) e avisa a extensao
   QUAL IdProduto foi carregado. Identidade absoluta, sem depender
   do titulo truncado. Nao altera nenhuma requisicao. */
(function () {
  'use strict';

  function avisa(id) {
    try { window.postMessage({ __esteiraVinculoAberto: true, idProduto: String(id), t: Date.now() }, '*'); } catch (e) {}
  }

  window.addEventListener('message', function (ev) {
    if (ev.source === window && ev.data && ev.data.__esteiraHookPing) {
      try { window.postMessage({ __esteiraHookOk: true }, '*'); } catch (e) {}
    }
  });

  /* Codex #238 (Toolbox): numa instancia GOOD/AMB este script (world MAIN, sem acesso a
     chrome.storage) tambem era injetado e patchava XHR/fetch da pagina a toa. Agora os
     patches so APLICAM quando o content — que roda o gate de instancia — manda ativar
     (__esteiraHookAtivar); antes disso, nada e tocado. O robo so age muito depois do
     idle, entao nada se perde entre o start e a ativacao. */
  var _patchesAplicados = false;
  window.addEventListener('message', function (ev) {
    if (ev.source === window && ev.data && ev.data.__esteiraHookAtivar && !_patchesAplicados) {
      _patchesAplicados = true;
      aplicarPatches();
    }
  });

  /* 2.1.61 — o preco de um anuncio do Mercado Livre, com o comando do lapis de preco da propria tela do Bling (visto em 28/12: PUT edit-price, { price, adStoreId }). A chamada e a
     da pagina (FetchAPI), que poe os cabecalhos dela. So depois de ativado, so este endereco e so com tudo no formato. */
  window.addEventListener('message', function (ev) {
    var d = ev.data; if (ev.source !== window || !d || !d.__esteiraPrecoML || !_patchesAplicados) return;
    function diz(ok, erro) { window.postMessage({ __esteiraPrecoMLFeito: d.__esteiraPrecoML, ok: ok, erro: erro || '' }, location.origin); }
    if (!/^\d{1,15}$/.test(String(d.idLoja)) || !/^\d{1,15}$/.test(String(d.multi)) || !/^MLB\d{5,15}$/.test(String(d.id)) || !(typeof d.preco === 'number' && d.preco > 0 && d.preco < 1000000 && Math.round(d.preco * 100) / 100 === d.preco)) return diz(false, 'pedido fora do formato');
    if (typeof window.FetchAPI !== 'function') return diz(false, 'a tela do Bling mudou: o comando de pre\u00e7o n\u00e3o est\u00e1 l\u00e1');
    try {
      Promise.resolve(window.FetchAPI({ url: '/Api/v3/ads/service/edit-price/MercadoLivre/' + d.idLoja + '/' + d.multi, settings: { method: 'PUT', body: { price: d.preco, adStoreId: String(d.id) } } }))
        .then(function (r) { var s = r && Number(r.status); if (s >= 400 || (r && r.error)) diz(false, 'o Bling recusou' + (s ? ' (' + s + ')' : '')); else diz(true); }, function (e) { diz(false, 'o Bling recusou' + (e && e.status ? ' (' + e.status + ')' : '')); });
    } catch (e) { diz(false, 'o comando de pre\u00e7o falhou'); }
  });

  /* 2.1.62 — as fotos do produto num anuncio do Mercado Livre: o "sincronizar informacoes do anuncio" da tela do Bling (visto em 28/12), so com 'images'. As mesmas travas do preco. */
  window.addEventListener('message', function (ev) {
    var d = ev.data; if (ev.source !== window || !d || !d.__esteiraFotosML || !_patchesAplicados) return;
    function diz(ok, erro) { window.postMessage({ __esteiraFotosMLFeito: d.__esteiraFotosML, ok: ok, erro: erro || '' }, location.origin); }
    function recusou(s) { diz(false, 'o Bling recusou' + (s ? ' (' + s + ')' : '')); }
    if (!/^\d{1,15}$/.test(String(d.idLoja)) || !/^[1-9]\d{0,14}$/.test(String(d.multi))) return diz(false, 'pedido fora do formato');
    if (typeof window.FetchAPI !== 'function') return diz(false, 'a tela do Bling mudou: o comando das fotos n\u00e3o est\u00e1 l\u00e1');
    try {
      Promise.resolve(window.FetchAPI({ url: '/Api/v3/ads/service/update-ads-with-product-info/MercadoLivre/' + d.idLoja, settings: { method: 'POST', body: { adIds: [Number(d.multi)], infosToSync: ['images'] } } }))
        .then(function (r) { var s = r && Number(r.status); if (s >= 400 || (r && r.error)) recusou(s); else diz(true); }, function (e) { recusou(e && e.status); });
    } catch (e) { diz(false, 'o comando das fotos falhou'); }
  });

  function aplicarPatches() {
    var openO = XMLHttpRequest.prototype.open;
    var sendO = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u) {
      this.__estUrl = u;
      return openO.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function (corpo) {
      try {
        var u = String(this.__estUrl || '');
        var xhr = this;
        if (u.indexOf('obterVinculoProdutosMultilojas') !== -1) {
          var m = String(corpo || '').match(/xajaxargs\[\]=(\d+)/);
          if (m) {
            xhr.addEventListener('load', function () {
              if (xhr.status === 200) avisa(m[1]);
            });
          }
        }
        if (u.indexOf('salvarProdutoLoja') !== -1) {
          xhr.addEventListener('load', function () {
            if (xhr.status === 200) {
              try { window.postMessage({ __esteiraSalvou: true, t: Date.now() }, '*'); } catch (e) {}
            }
          });
        }
      } catch (e) {}
      return sendO.apply(this, arguments);
    };

    var fo = window.fetch;
    if (fo) {
      window.fetch = function (entrada, opts) {
        var url = (typeof entrada === 'string') ? entrada : (entrada && entrada.url) || '';
        var corpo = opts && opts.body;
        var p = fo.apply(this, arguments);
        try {
          if (String(url).indexOf('obterVinculoProdutosMultilojas') !== -1) {
            var m = String(corpo || '').match(/xajaxargs\[\]=(\d+)/);
            if (m) {
              p.then(function (r) { if (r && r.ok) avisa(m[1]); }).catch(function () {});
            }
          }
        } catch (e) {}
        return p;
      };
    }
  }
})();
