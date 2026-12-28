/* Sinal de vida dos módulos da Toolbox (29/08). Chamado quando o módulo MONTA de verdade —
   não no load do script: o que interessa saber é se ele ainda consegue aparecer na página.
   Limitado a 1x por dia por módulo (storage local), pra não virar tráfego nem ruído. */
/* 28/12 — o "carregou" espera 15 segundos na página, e só vai se o módulo não tiver montado. Ele ia no ato, e a Esteira só monta 1,2 s depois de a lista de
   produtos do Bling abrir: quem trocava de tela nesse meio-tempo mandava "carregou" sozinho, e a barra dizia "Extensão QUEBRADA: esteira" sem nada quebrado.
   Fechou a página antes: não prova nada, não vai. Montou depois dos 15 s: o "montou" vai mesmo já tendo ido um hoje, porque é ele que desfaz a acusação.
   (Codex, #2300) Este arquivo entra mais de uma vez na mesma página (na lista de produtos do Bling, pelo bloco geral e pelo da Esteira): o que já se sabe da
   página mora no `window`, senão a 2ª entrada esquecia quem montou e o relógio da 1ª acusava. */
var TB_ESPERA_MONTAR_MS = 15000, tbPagina = window.tbSinalPagina || (window.tbSinalPagina = { montou: {}, acusou: {}, esperando: {} });
window.tbSinalDeVida = function (modulo, fase) {
  if (fase !== 'carregou') { tbPagina.montou[modulo] = true; window.tbMandarSinal(modulo, 'montou', !!tbPagina.acusou[modulo]); tbPagina.acusou[modulo] = false; return; }
  if (tbPagina.montou[modulo] || tbPagina.esperando[modulo]) return;
  tbPagina.esperando[modulo] = true;
  setTimeout(function () { tbPagina.esperando[modulo] = false; if (tbPagina.montou[modulo]) return; tbPagina.acusou[modulo] = true; window.tbMandarSinal(modulo, 'carregou'); }, TB_ESPERA_MONTAR_MS);
};
window.tbMandarSinal = function (modulo, fase, deNovo) {
  try {
    var chaveDia = 'tb_sinal_' + modulo + '_' + fase;
    var hoje = new Date().toISOString().slice(0, 10);
    chrome.storage.local.get([chaveDia, 'tb_empresa', 'tb_servidor'], function (cfg) {
      if (cfg[chaveDia] === hoje && !deNovo) return;                       // já sinalizou hoje
      /* 29/08 (visto em produção): numa instalação nova o módulo pode montar ANTES de o dono
         escolher a empresa no popup — o sinal ia como "sem-empresa" e criava registro órfão.
         Sem empresa definida, não sinaliza: na próxima montagem, já configurado, sinaliza
         certo (e o dia não é marcado, então nada se perde). */
      if (!cfg.tb_empresa) return;
      var base = cfg.tb_servidor || 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
      /* 29/08: o POST com Content-Type JSON é cross-origin a partir da página do Bling/ML e
         o navegador o BLOQUEIA no preflight — nenhum sinal chegava. sendBeacon envia uma
         requisição SIMPLES (text/plain), que atravessa sem preflight e sem esperar resposta;
         o servidor faz JSON.parse do corpo de qualquer forma. */
      /* 2.1.26: "carregou" agora só é chamado na página onde o módulo DEVE montar — e diz isso (alvo), pro servidor saber
         que pode acusar quebra se o "montou" não vier (o "carregou" das versões antigas não traz a marca) */
      var dados = { modulo: modulo, empresa: cfg.tb_empresa || '', fase: fase, versao: (chrome.runtime.getManifest() || {}).version };
      if (fase === 'carregou') dados.alvo = true;
      var corpo = JSON.stringify(dados);
      var url = base + '/diagnostico/modulos';
      var enviado = false;
      try {
        if (navigator.sendBeacon) enviado = navigator.sendBeacon(url, new Blob([corpo], { type: 'text/plain' }));
      } catch (e) { enviado = false; }
      if (enviado) {
        var o = {}; o[chaveDia] = hoje; chrome.storage.local.set(o);
      } else {
        /* fallback: fetch simples (text/plain também evita preflight); no-cors basta porque
           não precisamos LER a resposta, só entregar o sinal. */
        fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: corpo })
          .then(function () { var o2 = {}; o2[chaveDia] = hoje; chrome.storage.local.set(o2); })
          .catch(function () { /* tenta de novo na próxima montagem */ });
      }
    });
  } catch (e) { /* nunca atrapalha o módulo */ }
};
