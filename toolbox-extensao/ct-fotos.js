/* A ponte entre a tela Criar fotos (nosso servidor) e o fundo da Toolbox (bg-fotos.js) — 2.1.50, 27/12/2026. Diz à tela que a Toolbox está aí e leva o pedido e a foto. */
(function () {
  'use strict';
  var diz = function (o) { window.postMessage(Object.assign({ de: 'toolbox' }, o), location.origin); };
  var viva = function () { diz({ tipo: 'TB_FOTOS_VIVA', versao: chrome.runtime.getManifest().version }); };
  var ola = function () { try { chrome.runtime.sendMessage({ type: 'TB_FOTOS_OLA' }, function () { void chrome.runtime.lastError; }); } catch (x) { /* a Toolbox foi atualizada com a página aberta */ } };
  var esperando = 0; setInterval(function () { if (esperando) ola(); }, 8000);
  window.addEventListener('message', function (e) {
    if (e.source !== window || e.origin !== location.origin || !e.data || e.data.de !== 'criar-fotos') return;
    if (e.data.tipo === 'TB_FOTOS_OLA') return viva();
    if (e.data.tipo !== 'TB_FOTOS_ENVIAR') return;
    var m = e.data; esperando++;
    var volta = function (r) { esperando--; diz({ tipo: 'TB_FOTOS_RESPOSTA', id: m.id, ok: !!(r && r.ok), textos: (r && r.textos) || ['A Toolbox não respondeu. Recarregue esta página (F5) e tente de novo.'] }); };
    try { chrome.runtime.sendMessage({ type: 'TB_FOTOS_ENVIAR', destinos: m.destinos, pedido: m.pedido, foto: m.foto, tela: m.tela, conta: m.conta }, function (r) { void chrome.runtime.lastError; volta(r); }); }
    catch (x) { volta(null); }   /* a Toolbox foi atualizada com a página aberta */
  });
  viva();
  /* só a janela da pastinha entra no grupo das três */
  if (location.hash === '#pastinha') ola();
})();
