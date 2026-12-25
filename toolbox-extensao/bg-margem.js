/* A MARGEM DE CONTRIBUIÇÃO NA ESTEIRA — o lado do FUNDO da extensão (Toolbox 2.1.38, 25/12/2026).
   O dono, 24 e 25/12/2026: "lá mesmo [na esteira] mostrasse a MC em R$ e %" … "a gente tem tudo, é só rodar mm a esteira,
   atualizar a toolbox, e mandar bala na nossa calculadora".
   A grade da Esteira (ct-esteira-margem.js, na página do Bling) pede aqui a margem de um SKU num preço; é o FUNDO que fala
   com o servidor (`GET <checkout>/margem-do-produto`), com a ADMIN_KEY que a Central já guarda na extensão.
   A chave NUNCA vai pra página do Bling: nem no pedido, nem na resposta (regra de 24/12 — "Não expor as chaves
   administrativas no HTML das páginas do Bling"). Só leitura.
   Mensagem: { tipo: 'TB_MARGEM_PRODUTO', sku, precos: { ml?, shopee?, tiktok?, magalu? } }
   Resposta: { ok: true, dados: <o JSON da rota> } | { ok: false, motivo: 'texto pra pessoa' } */
(function (raiz) {
  'use strict';
  var HOST_PADRAO = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
  var CANAIS = ['ml', 'shopee', 'tiktok', 'magalu'];
  var PRAZO_MS = 45000;

  /* 2.1.40 — o que a grade leu AGORA no cadastro do Bling (produto novo não está na planilha guardada no servidor): custo do
     fornecedor, peso e nome. Só o que é número/texto válido; o servidor decide quando usar. */
  function doCadastro(c) {
    if (!c || typeof c !== 'object') return '';
    var s = '', custo = Number(c.custo), peso = Number(c.peso_g), nome = typeof c.nome === 'string' ? c.nome.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    if (custo > 0 && custo < 1000000) s += '&custo=' + (Math.round(custo * 100) / 100);
    if (peso >= 1 && peso < 1000000) s += '&peso_g=' + Math.round(peso);
    if (nome) s += '&nome=' + encodeURIComponent(nome);
    return s;
  }

  /* o endereço da consulta → string | null (SKU ou preço inválido, sem canal, pasta ou base tortas) */
  function tbMargemUrl(base, checkout, sku, precos, categoriaML, cadastro) {
    var b = String(base || '').trim().replace(/\/+$/, '');
    var c = String(checkout || '').trim();
    var s = String(sku == null ? '' : sku).trim();
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(b) || !/^[a-z0-9-]{3,60}$/.test(c) || !s || s.length > 80) return null;
    var partes = [];
    for (var i = 0; i < CANAIS.length; i++) {
      var v = precos ? precos[CANAIS[i]] : null;
      if (v == null || v === '') continue;
      var n = Number(v);
      if (!isFinite(n) || !(n > 0) || n >= 1000000) return null;
      partes.push(CANAIS[i] + '=' + (Math.round(n * 100) / 100));
    }
    if (!partes.length) return null;
    /* 2.1.39 — a categoria do ML marcada no cadastro do Bling (pro produto SEM anúncio): só o código, no formato do ML;
       torta, não vai (o servidor então prevê pelo nome) */
    var cat = typeof categoriaML === 'string' && /^[A-Z]{3}\d{1,12}$/.test(categoriaML) ? '&categoria_ml=' + categoriaML : '';
    return b + '/' + c + '/margem-do-produto?sku=' + encodeURIComponent(s) + '&' + partes.join('&') + cat + doCadastro(cadastro);
  }

  /* pede ao servidor. `amb`: { ler(chaves) → objeto do storage, fetch, ficha(emp) → { checkout } } */
  async function tbMargemPedir(msg, amb) {
    var cfg = await amb.ler(['tb_empresa', 'tb_servidor', 'sceKey', 'tbBlingKey', 'chave']);
    var emp = cfg && cfg.tb_empresa;
    if (!emp) return { ok: false, motivo: 'escolha a empresa na Central da Toolbox' };
    var chave = String((cfg.sceKey || cfg.tbBlingKey || cfg.chave || '')).trim();
    if (!chave) return { ok: false, motivo: 'falta a ADMIN_KEY na Central da Toolbox' };
    var ficha = null;
    try { ficha = amb.ficha(emp); } catch (e) { ficha = null; }
    var url = tbMargemUrl(cfg.tb_servidor || HOST_PADRAO, ficha && ficha.checkout, msg && msg.sku, msg && msg.precos, msg && msg.categoria_ml, msg && msg.cadastro);
    if (!url) return { ok: false, motivo: 'SKU ou preço inválido' };
    var r, relogio = null;
    try {
      var ctl = typeof AbortController === 'function' ? new AbortController() : null;
      if (ctl) relogio = setTimeout(function () { try { ctl.abort(); } catch (e) { /* já acabou */ } }, PRAZO_MS);
      r = await amb.fetch(url, { method: 'GET', headers: { 'X-Admin-Key': chave }, signal: ctl ? ctl.signal : undefined });
    } catch (e) { return { ok: false, motivo: 'o servidor não respondeu' }; }
    finally { if (relogio) clearTimeout(relogio); }
    if (!r) return { ok: false, motivo: 'o servidor não respondeu' };
    if (r.status === 404) return { ok: false, motivo: 'a ADMIN_KEY da Central não foi aceita (ou o servidor ainda não tem a calculadora)' };
    if (!r.ok) return { ok: false, motivo: 'o servidor respondeu ' + r.status };
    var d = null;
    try { d = await r.json(); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') return { ok: false, motivo: 'o servidor respondeu sem os dados' };
    if (d.ok !== true) return { ok: false, motivo: String(d.erro || 'o servidor não fez a conta').slice(0, 160) };
    return { ok: true, dados: d };
  }

  raiz.tbMargemUrl = tbMargemUrl;
  raiz.tbMargemPedir = tbMargemPedir;
  if (typeof module !== 'undefined' && module.exports) module.exports = { tbMargemUrl: tbMargemUrl, tbMargemPedir: tbMargemPedir, CANAIS: CANAIS };

  /* no fundo da extensão: atende a página da Esteira */
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage && chrome.storage && chrome.storage.local) {
    chrome.runtime.onMessage.addListener(function (msg, quem, responder) {
      if (!msg || msg.tipo !== 'TB_MARGEM_PRODUTO') return false;
      tbMargemPedir(msg, {
        ler: function (chaves) { return chrome.storage.local.get(chaves); },
        fetch: function (u, o) { return fetch(u, o); },
        ficha: function (emp) { return typeof tbFicha === 'function' ? tbFicha(emp) : null; }
      }).then(responder, function () { responder({ ok: false, motivo: 'a consulta falhou' }); });
      return true;   /* a resposta vem depois */
    });
  }
})(typeof self !== 'undefined' ? self : globalThis);
