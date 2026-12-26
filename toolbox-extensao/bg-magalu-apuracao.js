/* A APURAÇÃO DO MAGALU — o lado do FUNDO (Toolbox 2.1.47, 25/12/2026): recebe do ct-magalu-apuracao.js o que a página da reputação diz e entrega ao servidor
   (`POST <checkout>/magalu-apuracao`), com a ADMIN_KEY que a Central já guarda. A chave não vai pra página do Magalu. */
(function (raiz) {
  'use strict';
  var HOST_PADRAO = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
  var MESES = ['janeiro', 'fevereiro', 'mar\u00e7o', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  /* amb: { ler(chaves), fetch, ficha(emp) → { checkout, nome } } → { ok, texto (pra pessoa) } */
  async function enviar(apuracao, amb) {
    var c = await amb.ler(['tb_empresa', 'tb_servidor', 'sceKey', 'tbBlingKey', 'chave']), emp = c && c.tb_empresa;
    if (!emp) return { ok: false, texto: 'Toolbox: escolha a empresa na Central pra guardar a apura\u00e7\u00e3o do Magalu.' };
    var chave = String(c.sceKey || c.tbBlingKey || c.chave || '').trim(), f = null;
    try { f = amb.ficha(emp); } catch (e) { f = null; }
    var nome = (f && f.nome) || emp;
    if (!chave) return { ok: false, texto: 'Toolbox: falta a ADMIN_KEY na Central pra guardar a apura\u00e7\u00e3o do Magalu (' + nome + ').' };
    var base = String(c.tb_servidor || HOST_PADRAO).trim().replace(/\/+$/, ''), pasta = String((f && f.checkout) || '');
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(base) || !/^[a-z0-9-]{3,60}$/.test(pasta)) return { ok: false, texto: 'Toolbox: a empresa ou o servidor da Central est\u00e3o errados.' };
    var r = null, d = null;
    try { r = await amb.fetch(base + '/' + pasta + '/magalu-apuracao', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin-Key': chave }, body: JSON.stringify(apuracao) }); d = await r.json(); }
    catch (e) { return { ok: false, texto: 'Toolbox: o servidor n\u00e3o respondeu. Deixe esta p\u00e1gina aberta: eu tento de novo sozinha.' }; }
    if (r.status === 404) return { ok: false, texto: 'Toolbox: a ADMIN_KEY da Central n\u00e3o foi aceita (ou o servidor ainda n\u00e3o tem a apura\u00e7\u00e3o do Magalu).' };
    if (!d || d.ok !== true) return { ok: false, texto: 'Toolbox: ' + String((d && d.erro) || 'o servidor n\u00e3o guardou').slice(0, 140) };
    var mes = MESES[Number(String(d.mes || '').slice(5, 7)) - 1] || 'no pr\u00f3ximo m\u00eas';
    return { ok: true, texto: '\u2705 Toolbox: guardei a apura\u00e7\u00e3o do Magalu da ' + nome + '. Em ' + mes + ': ' + (apuracao.desconto === 'sem' ? 'sem desconto no frete.' : apuracao.desconto + '% de desconto no frete.') };
  }
  raiz.tbApuracaoEnviar = enviar;
  if (typeof module !== 'undefined' && module.exports) module.exports = { enviar: enviar };
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage && chrome.storage && chrome.storage.local) {
    chrome.runtime.onMessage.addListener(function (msg, quem, responder) {
      if (!msg || msg.tipo !== 'TB_MAGALU_APURACAO') return false;
      enviar(msg.apuracao, { ler: function (k) { return chrome.storage.local.get(k); }, fetch: function (u, o) { return fetch(u, o); }, ficha: function (e) { return typeof tbFicha === 'function' ? tbFicha(e) : null; } })
        .then(responder, function () { responder({ ok: false, texto: 'Toolbox: n\u00e3o consegui guardar a apura\u00e7\u00e3o do Magalu.' }); });
      return true;
    });
  }
})(typeof self !== 'undefined' ? self : globalThis);
