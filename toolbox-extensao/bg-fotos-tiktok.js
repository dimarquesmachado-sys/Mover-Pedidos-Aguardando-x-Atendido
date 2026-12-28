/* AS 9 FOTOS DO TIKTOK — o lado do FUNDO (Toolbox 2.1.60, 28/12/2026): leva o pedido da Esteira (ct-esteira-fotos-tiktok.js) ao servidor
   (`POST <checkout>/fotos-tiktok`), com a ADMIN_KEY que a Central já guarda. A chave não vai pra página do Bling.
   Mensagem: { tipo: 'TB_FOTOS_TIKTOK', acao: 'cortar' | 'devolver', id, dono } → { ok, cortou?, fotos? } | { ok: false, erro, intacto? }  (intacto: certeza de que o produto não foi mexido) */
(function (raiz) {
  'use strict';
  var HOST_PADRAO = 'https://mover-pedidos-aguardando-x-atendido.onrender.com', PRAZO_MS = 90000;
  async function pedir(msg, amb) {
    var c = await amb.ler(['tb_empresa', 'tb_servidor', 'sceKey', 'tbBlingKey', 'chave']), emp = c && c.tb_empresa, f = null, r = null, d = null;
    if (!emp) return { ok: false, intacto: true, erro: 'escolha a empresa na Central da Toolbox' };
    var chave = String(c.sceKey || c.tbBlingKey || c.chave || '').trim(); if (!chave) return { ok: false, intacto: true, erro: 'falta a ADMIN_KEY na Central da Toolbox' };
    try { f = amb.ficha(emp); } catch (e) { f = null; }
    var base = String(c.tb_servidor || HOST_PADRAO).trim().replace(/\/+$/, ''), pasta = String((f && f.checkout) || '');
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(base) || !/^[a-z0-9-]{3,60}$/.test(pasta)) return { ok: false, intacto: true, erro: 'a empresa ou o servidor da Central est\u00e3o errados' };
    var conferir = msg.acao === 'conferir' && Array.isArray(msg.ids) && msg.ids.every(function (x) { return /^\d+$/.test(String(x)); });
    if (!conferir && (!/^\d+$/.test(String(msg.id)) || (msg.acao !== 'cortar' && msg.acao !== 'devolver'))) return { ok: false, intacto: true, erro: 'pedido inv\u00e1lido' };
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, PRAZO_MS);
    try { r = await amb.fetch(base + '/' + pasta + '/fotos-tiktok', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin-Key': chave }, body: JSON.stringify(conferir ? { acao: 'conferir', ids: msg.ids.map(String) } : { acao: msg.acao, id: String(msg.id), dono: String(msg.dono || '') }), signal: ctl.signal }); d = await r.json(); }
    catch (e) { return { ok: false, erro: 'o servidor n\u00e3o respondeu' }; } finally { clearTimeout(t); }
    if (r.status === 404) return { ok: false, intacto: true, erro: 'a ADMIN_KEY da Central n\u00e3o foi aceita' };
    if (conferir && d && d.ok === true) return { ok: true, presas: Array.isArray(d.presas) ? d.presas.map(String) : [] };
    return d && d.ok === true ? { ok: true, cortou: d.cortou === true, nada: d.nada === true, fotos: d.fotos } : { ok: false, intacto: !!d && d.intacto === true, ocupado: !!d && d.ocupado === true, erro: String((d && d.erro) || 'o servidor respondeu ' + r.status).slice(0, 200) };
  }
  raiz.tbFotosTikTok = pedir;
  if (typeof module !== 'undefined' && module.exports) module.exports = { pedir: pedir };
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage && chrome.storage && chrome.storage.local) {
    chrome.runtime.onMessage.addListener(function (msg, quem, responder) {
      if (!msg || msg.tipo !== 'TB_FOTOS_TIKTOK') return false;
      pedir(msg, { ler: function (k) { return chrome.storage.local.get(k); }, fetch: function (u, o) { return fetch(u, o); }, ficha: function (e) { return typeof tbFicha === 'function' ? tbFicha(e) : null; } })
        .then(responder, function () { responder({ ok: false, erro: 'o pedido falhou' }); });
      return true;
    });
  }
})(typeof self !== 'undefined' ? self : globalThis);
