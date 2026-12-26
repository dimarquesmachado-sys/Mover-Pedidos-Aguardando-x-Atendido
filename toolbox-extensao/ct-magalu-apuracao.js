/* Toolbox — A APURAÇÃO DO MAGALU (2.1.47, 25/12/2026). O dono: "não tem como criar algo na toolbox q sinalize … e suba um botão, a gente clica, vai pra esse site
   da reputação Magalu, e já pega lá?". Todo dia 21 o Magalu apura o "despacho no prazo": acima de 97% a loja paga metade do frete no mês seguinte. A API dele não
   traz isso; a página de reputação diz.
   PASSIVO, como o da coleta: só lê o que está na tela de quem abriu a página. Não clica, não abre, não recarrega. Do texto saem três coisas (a data da apuração, o
   desconto e o %): nada mais da página vai pra lugar nenhum. Quem fala com o servidor é o fundo (bg-magalu-apuracao.js). */
(function (raiz) {
  'use strict';
  /* o texto da página → { apurada_em, desconto: '50' | '25' | 'sem', pct } | null (ainda não carregou, ou não é essa página) */
  function lerApuracao(texto) {
    var t = String(texto == null ? '' : texto).replace(/\s+/g, ' ');
    var d = /[\u00daUu]ltima apura[\u00e7c][\u00e3a]o: ?(\d{2})\/(\d{2})\/(\d{4})/i.exec(t);
    if (!d) return null;
    var p = /Apura[\u00e7c][\u00e3a]o de [a-z\u00e7]+: ?(\d{1,3}(?:[.,]\d+)?) ?%/i.exec(t), pct = p ? Number(p[1].replace(',', '.')) : null;
    var tem = /voc[\u00eae] tem (\d{1,2}) ?% de desconto no frete/i.exec(t), naoTem = /Chegou a hora de vender muito e ganhar descontos no frete/i.test(t);
    var desconto = tem ? (tem[1] === '50' || tem[1] === '25' ? tem[1] : null) : naoTem ? 'sem' : null;
    if (!desconto) return null;   /* a frase é o que o Magalu afirma; só com o % não se conclui */
    return { apurada_em: d[3] + '-' + d[2] + '-' + d[1], desconto: desconto, pct: pct };
  }
  raiz.tbLerApuracaoMagalu = lerApuracao;
  if (typeof module !== 'undefined' && module.exports) { module.exports = { lerApuracao: lerApuracao }; return; }
  if (raiz.__tbApuracao) return;
  raiz.__tbApuracao = true;
  var mandada = '';
  function recado(texto, bom) {
    var id = 'tbApuracaoRecado', e = document.getElementById(id) || document.createElement('div');
    e.id = id; e.textContent = texto; e.setAttribute('role', 'status');
    e.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:340px;padding:10px 14px;border-radius:8px;font:600 13px/1.4 system-ui,sans-serif;color:#fff;background:' + (bom ? '#15803d' : '#b45309') + ';box-shadow:0 4px 16px rgba(0,0,0,.3)';
    (document.body || document.documentElement).appendChild(e);
    setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 12000);
  }
  /* o portal troca de tela sem recarregar: olha a cada 3 s, e só na página da reputação */
  setInterval(function () {
    if (!/^\/reputacao(\/|$)/.test(location.pathname)) return;
    var a = lerApuracao((document.body && (document.body.innerText || document.body.textContent)) || ''); if (!a) return;
    var chave = a.apurada_em + '|' + a.desconto + '|' + a.pct; if (chave === mandada) return;
    mandada = chave;
    try {
      chrome.runtime.sendMessage({ tipo: 'TB_MAGALU_APURACAO', apuracao: a }, function (r) {
        if (chrome.runtime.lastError || !r) { mandada = ''; return; }   /* a extensão estava acordando: a próxima olhada manda */
        recado(r.texto, r.ok);
      });
    } catch (e) { /* extensão recarregada: a próxima abertura manda */ }
  }, 3000);
})(typeof window !== 'undefined' ? window : globalThis);
