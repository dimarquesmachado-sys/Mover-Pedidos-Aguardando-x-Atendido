/* 29/08 canário: CARREGOU — o script foi injetado nesta página-alvo. Se depois disso
   ele não conseguir MONTAR, o servidor sabe que é quebra e não inatividade. */
try { if (window.tbSinalDeVida) window.tbSinalDeVida('devolucoes', 'carregou'); } catch (e) {}

// ============================================================
// GOOD Devoluções Bridge - content.js  (v1.4.3)
// ============================================================
// Roda dentro da pagina do admin (onrender.com).
// Escuta window.postMessage da pagina e faz "ponte" com a extensao.
// ============================================================

const BRIDGE_VERSAO = '1.4.3';

/* 2.1.19 (P1-06) - registros que a extensao NAO conseguiu gravar (reg_pendentes) sao entregues a QUALQUER painel do
   Devolucoes que abrir — mesmo que o que pediu a NF ja tenha sido fechado. A pagina regrava os da empresa dela e manda
   limpar. */
(async function entregarFalhasDeRegistro() {
  try {
    if (!chrome.runtime || !chrome.runtime.id) return;
    const r = await chrome.runtime.sendMessage({ tipo: 'BLING_FALHAS_REGISTRO' });
    if (r && r.ok && Array.isArray(r.falhas) && r.falhas.length) window.postMessage({ tipo: 'GOOD_BRIDGE_FALHAS_REGISTRO', falhas: r.falhas }, '*');
  } catch (e) { /* sem extensao viva, nada a entregar */ }
})();
window.addEventListener('message', async (event) => {
  if (event.source !== window) return;
  if (!event.data || event.data.tipo !== 'GOOD_BRIDGE_FALHAS_LIMPAR') return;
  try { await chrome.runtime.sendMessage({ tipo: 'BLING_FALHAS_REGISTRO_LIMPAR', chaves: event.data.chaves || [] }); } catch (e) { /* segue */ }
});

// Sinaliza pra pagina que a extensao esta presente (pra UI mostrar status)
window.postMessage({
  tipo: 'GOOD_BRIDGE_INSTALADA',
  versao: BRIDGE_VERSAO,
}, '*');

// Responde quando a pagina perguntar via PING
window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  if (!event.data || event.data.tipo !== 'GOOD_BRIDGE_PING') return;
  /* 29/08 canário de módulos: prova de vida deste módulo. */
  try { if (window.tbSinalDeVida) window.tbSinalDeVida('devolucoes'); } catch (e) {}


  window.postMessage({
    tipo: 'GOOD_BRIDGE_PONG',
    versao: BRIDGE_VERSAO,
    /* 2.1.24: a versao da TOOLBOX (a do manifesto) - o checkout so pede a ocorrencia no Bling a quem sabe faze-la */
    toolbox: (function () { try { return chrome.runtime.getManifest().version; } catch (e) { return null; } })(),
    ocorrencia: true,
    cancelar_nf: true,   /* 2.1.27: o checkout so pede o cancelamento da NF a quem sabe faze-lo */
  }, '*');
});

// Escuta pedidos da pagina pra criar/emitir devolucao
window.addEventListener('message', async (event) => {
  if (event.source !== window) return;
  if (!event.data || event.data.tipo !== 'GOOD_BRIDGE_CRIAR_DEVOLUCAO') return;

  const requisicaoId = event.data.requisicaoId;

  function responder(ok, resultado, erro, extras) {
    /* PR #239: o envelope derrubava os campos novos (codigo/idNotaDevolucao/numero) — o
       postMessage e exatamente a via do script de lote, que precisa do codigo estavel. */
    const m = {
      tipo: 'GOOD_BRIDGE_RESPOSTA',
      requisicaoId,
      ok,
      resultado,
      erro,
    };
    if (extras) {
      if (extras.codigo != null) m.codigo = extras.codigo;
      if (extras.idNotaDevolucao != null) m.idNotaDevolucao = extras.idNotaDevolucao;
      if (extras.numero != null) m.numero = extras.numero;
    }
    window.postMessage(m, '*');
  }

  // Se a extensao foi recarregada/atualizada, esta pagina ficou com a
  // "ponte velha" pendurada - avisa na hora em vez de travar 45s.
  if (!chrome.runtime || !chrome.runtime.id) {
    responder(false, null, 'A extensao foi recarregada e esta pagina ficou com a versao antiga da ponte. Recarregue esta pagina do painel (Ctrl+Shift+R) e tente de novo.', { codigo: 'FALHA' });
    return;
  }

  try {
    // Manda mensagem pro background.js com timeout proprio (100s)
    const resposta = await Promise.race([
      chrome.runtime.sendMessage({
        tipo: 'BLING_DEVOLUCAO_CRIAR',
        payload: event.data.payload,   // { idNFOriginal, idLoja, emitir }
      }),
      new Promise((resolve) => setTimeout(() => resolve(null), 100000)),
    ]);

    if (!resposta) {
      responder(false, null, 'A extensao nao respondeu em 100s. A NF PODE ter sido criada mesmo assim - recarregue o painel (Ctrl+Shift+R) e clique em Gerar de novo que o sistema confere e vincula.', { codigo: 'TIMEOUT' });
      return;
    }

    responder(resposta.ok, resposta.resultado, resposta.erro, resposta);

  } catch (err) {
    // Erro ao falar com background (extensao foi desabilitada/recarregada)
    responder(false, null, 'Extensao indisponivel: ' + (err.message || String(err)) + '. Se voce acabou de recarregar a extensao, recarregue esta pagina do painel (Ctrl+Shift+R).', { codigo: 'FALHA' });
  }
});

// 2.1.24 - o checkout pede pra anotar uma ocorrencia no historico do pedido de venda do Bling
window.addEventListener('message', async (event) => {
  if (event.source !== window) return;
  if (!event.data || event.data.tipo !== 'GOOD_BRIDGE_OCORRENCIA') return;
  const requisicaoId = event.data.requisicaoId;
  const responder = (r) => window.postMessage({ tipo: 'GOOD_BRIDGE_RESPOSTA', requisicaoId, ok: !!(r && r.ok === true), codigo: (r && r.codigo) || null, erro: (r && r.erro) || null }, '*');
  if (!chrome.runtime || !chrome.runtime.id) { responder({ ok: false, codigo: 'FALHA', erro: 'a Toolbox foi atualizada: recarregue esta pagina (Ctrl+Shift+R)' }); return; }
  try {
    const r = await Promise.race([chrome.runtime.sendMessage({ tipo: 'BLING_OCORRENCIA_ADICIONAR', payload: event.data.payload }), new Promise((ok) => setTimeout(() => ok(null), 40000))]);
    responder(r || { ok: false, codigo: 'TIMEOUT', erro: 'a Toolbox nao respondeu em 40 s' });
  } catch (err) { responder({ ok: false, codigo: 'FALHA', erro: 'Toolbox indisponivel: ' + String((err && err.message) || err).slice(0, 120) }); }
});

// 2.1.27 - o checkout pede pra CANCELAR a NF-e no Bling (o botao 🚫 Cancelar NF dos avisos de venda cancelada)
window.addEventListener('message', async (event) => {
  if (event.source !== window) return;
  if (!event.data || event.data.tipo !== 'GOOD_BRIDGE_CANCELAR_NF') return;
  const requisicaoId = event.data.requisicaoId;
  const responder = (r) => window.postMessage({ tipo: 'GOOD_BRIDGE_RESPOSTA', requisicaoId, ok: !!(r && r.ok === true), codigo: (r && r.codigo) || null, erro: (r && r.erro) || null,
    nada_enviado: !!(r && r.nada_enviado === true), cstat: (r && r.cstat) || null, protocolo: (r && r.protocolo) || null }, '*');
  if (!chrome.runtime || !chrome.runtime.id) { responder({ ok: false, codigo: 'FALHA', nada_enviado: true, erro: 'a Toolbox foi atualizada: recarregue esta pagina (Ctrl+Shift+R)' }); return; }
  try {
    const r = await Promise.race([chrome.runtime.sendMessage({ tipo: 'BLING_NF_CANCELAR', payload: event.data.payload }), new Promise((ok) => setTimeout(() => ok(null), 95000))]);
    responder(r || { ok: false, codigo: 'TALVEZ', erro: 'a Toolbox nao respondeu em 95 s' });
  } catch (err) { responder({ ok: false, codigo: 'TALVEZ', erro: 'Toolbox indisponivel: ' + String((err && err.message) || err).slice(0, 120) }); }
});

/* 2.1.49 (27/12): MONTOU = a ponte inteira esta de pe (todos os ouvintes acima registrados). O sinal so saia quando a pagina perguntava (PING), e desde 07/11 o painel quase nao
   pergunta (basta a extensao se anunciar): abrir o Devolucoes sem emitir NF virava "Extensao QUEBRADA: devolucoes/amb" na barra, sem nada quebrado. Se o script estourar no meio,
   este ponto nao chega e o aviso continua valendo. */
try { if (window.tbSinalDeVida) window.tbSinalDeVida('devolucoes'); } catch (e) {}

console.log('[GOOD Devolucoes Bridge] content.js v' + BRIDGE_VERSAO + ' carregado');
