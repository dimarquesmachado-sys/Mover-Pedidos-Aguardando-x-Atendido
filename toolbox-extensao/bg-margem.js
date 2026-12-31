/* A MARGEM DE CONTRIBUIÇÃO NA ESTEIRA — o lado do FUNDO da extensão (Toolbox 2.1.38, 25/12/2026).
   O dono, 24 e 25/12/2026: "lá mesmo [na esteira] mostrasse a MC em R$ e %" … "a gente tem tudo, é só rodar mm a esteira,
   atualizar a toolbox, e mandar bala na nossa calculadora".
   A grade da Esteira (ct-esteira-margem.js, na página do Bling) pede aqui a margem de um SKU num preço; é o FUNDO que fala
   com o servidor (`GET <checkout>/margem-do-produto`), com a ADMIN_KEY que a Central já guarda na extensão.
   A chave NUNCA vai pra página do Bling: nem no pedido, nem na resposta (regra de 24/12 — "Não expor as chaves
   administrativas no HTML das páginas do Bling"). Só leitura.
   Mensagem: { tipo: 'TB_MARGEM_PRODUTO', sku, precos: { ml?, shopee?, tiktok?, magalu?, amazon? } }
   Resposta: { ok: true, dados: <o JSON da rota> } | { ok: false, motivo: 'texto pra pessoa' } */
(function (raiz) {
  'use strict';
  var HOST_PADRAO = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
  var CANAIS = ['ml', 'shopee', 'tiktok', 'magalu', 'amazon'];
  var PRAZO_MS = 45000;

  /* 2.1.40 — o que a grade leu AGORA no cadastro do Bling (produto novo não está na planilha guardada no servidor): custo do
     fornecedor, peso e nome. Só o que é número/texto válido; o servidor decide quando usar. */
  function doCadastro(c) {
    if (!c || typeof c !== 'object') return '';
    var s = '', custo = Number(c.custo), peso = Number(c.peso_g), nome = typeof c.nome === 'string' ? c.nome.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    if (custo > 0 && custo < 1000000) s += '&custo=' + (Math.round(custo * 100) / 100);
    if (peso >= 1 && peso < 1000000) s += '&peso_g=' + Math.round(peso);
    var cm3 = Number(c.cm3); if (cm3 >= 1 && cm3 < 100000000) s += '&cm3=' + Math.round(cm3);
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
      if (CANAIS[i] === 'magalu') partes.push('magalu50=1');   /* 2.1.56: o frete do Magalu com os 50% de desconto (e, junto, o que a loja paga) */
    }
    if (!partes.length) return null;
    /* 2.1.39 — a categoria do ML marcada no cadastro do Bling (pro produto SEM anúncio): só o código, no formato do ML;
       torta, não vai (o servidor então prevê pelo nome) */
    var cat = typeof categoriaML === 'string' && /^[A-Z]{3}\d{1,12}$/.test(categoriaML) ? '&categoria_ml=' + categoriaML : '';
    return b + '/' + c + '/margem-do-produto?sku=' + encodeURIComponent(s) + '&' + partes.join('&') + cat + doCadastro(cadastro);
  }

  var CHAVES_CFG = ['tb_empresa', 'tb_servidor', 'sceKey', 'tbBlingKey', 'chave'];
  /* pede ao servidor. `amb`: { ler(chaves) → objeto do storage, fetch, ficha(emp) → { checkout } }; `url(base, checkout)` → string | null */
  async function pedir(amb, montar, ruim, nao404, corpo) {   /* corpo: manda por POST, com mais prazo (o cadastro lê cada variação no Bling) */
    var cfg = await amb.ler(CHAVES_CFG);
    var emp = cfg && cfg.tb_empresa;
    if (!emp) return { ok: false, motivo: 'escolha a empresa na Central da Toolbox' };
    var chave = String((cfg.sceKey || cfg.tbBlingKey || cfg.chave || '')).trim();
    if (!chave) return { ok: false, motivo: 'falta a ADMIN_KEY na Central da Toolbox' };
    var ficha = null;
    try { ficha = amb.ficha(emp); } catch (e) { ficha = null; }
    var url = montar(cfg.tb_servidor || HOST_PADRAO, ficha && ficha.checkout);
    if (!url) return { ok: false, motivo: ruim };
    var r, relogio = null;
    try {
      var ctl = typeof AbortController === 'function' ? new AbortController() : null;
      if (ctl) relogio = setTimeout(function () { try { ctl.abort(); } catch (e) { /* já acabou */ } }, corpo ? 4 * PRAZO_MS : PRAZO_MS);
      r = await amb.fetch(url, { method: corpo ? 'POST' : 'GET', headers: corpo ? { 'X-Admin-Key': chave, 'Content-Type': 'application/json' } : { 'X-Admin-Key': chave }, body: corpo ? JSON.stringify(corpo) : undefined, signal: ctl ? ctl.signal : undefined });
    } catch (e) { return { ok: false, motivo: 'o servidor não respondeu' }; }
    finally { if (relogio) clearTimeout(relogio); }
    if (!r) return { ok: false, motivo: 'o servidor não respondeu' };
    if (r.status === 404) return { ok: false, motivo: 'a ADMIN_KEY da Central não foi aceita (ou o servidor ainda não tem ' + nao404 + ')' };
    if (!r.ok) return { ok: false, motivo: 'o servidor respondeu ' + r.status };
    var d = null;
    try { d = await r.json(); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') return { ok: false, motivo: 'o servidor respondeu sem os dados' };
    if (d.ok !== true) return { ok: false, motivo: String(d.erro || 'o servidor não fez a conta').slice(0, corpo ? 600 : 160), dados: corpo ? d : undefined };
    return { ok: true, dados: d };
  }
  function tbMargemPedir(msg, amb) {
    return pedir(amb, function (b, c) { return tbMargemUrl(b, c, msg && msg.sku, msg && msg.precos, msg && msg.categoria_ml, msg && msg.cadastro); }, 'SKU ou preço inválido', 'a calculadora');
  }
  function naPasta(b, c, resto) {
    var base = String(b || '').trim().replace(/\/+$/, ''), pasta = String(c || '').trim();
    return /^https:\/\/[a-z0-9.-]+$/i.test(base) && /^[a-z0-9-]{3,60}$/.test(pasta) ? base + '/' + pasta + resto : null;
  }
  /* 2.1.42 — os vínculos de categoria do Bling com o Mercado Livre, pela API oficial (a reserva do ct-esteira-categorias.js) */
  function tbCategoriasPedir(amb) {
    return pedir(amb, function (b, c) { return naPasta(b, c, '/categorias-ml'); }, 'a empresa ou o servidor da Central estão errados', 'as categorias');
  }

  /* 2.1.61 — como cada anúncio está no Mercado Livre agora, pra mudar o preço pela grade: { ids: ['MLB…'] } → GET <checkout>/ml-anuncios-preco */
  function tbAnunciosPedir(msg, amb) {
    return pedir(amb, function (b, c) {
      var ids = msg && Array.isArray(msg.ids) ? msg.ids.map(String) : [];
      if (!ids.length || ids.length > 20 || !ids.every(function (x) { return /^MLB\d{5,15}$/.test(x); })) return null;
      if (msg.tipo !== 'TB_FOTOS_ML') return naPasta(b, c, '/ml-anuncios-preco?ids=' + ids.join(','));
      /* 2.1.62 — as fotos de cada anúncio, e quantas o produto tem no Bling: { ids, produto? } → GET <checkout>/ml-anuncios-fotos */
      return msg.produto == null || /^\d{1,20}$/.test(String(msg.produto)) ? naPasta(b, c, '/ml-anuncios-fotos?ids=' + ids.join(',') + (msg.produto == null ? '' : '&produto=' + msg.produto)) : null;
    }, 'a empresa ou o servidor da Central estão errados', 'a conferência dos anúncios');
  }

  /* 2.1.64 — o cadastro de anúncio novo: { produto } | { categoria } | { buscar } → GET <checkout>/ml-anuncio-novo
     2.1.69 — { sugerir: nome do produto, sku } → a categoria que a casa já usou em produto parecido, e as que o Mercado Livre sugere pelo nome
     2.1.72 — { frete: peso da embalagem em gramas, precos: [até 30] } → quanto a loja paga de envio por venda em cada preço, com e sem o frete grátis (a opção que a tela dá abaixo de R$ 79) */
  function tbAnuncioNovoPedir(msg, amb) {
    return pedir(amb, function (b, c) {
      var m = msg || {};
      if (m.produto != null) return /^\d{1,20}$/.test(String(m.produto)) ? naPasta(b, c, '/ml-anuncio-novo?produto=' + m.produto) : null;
      if (m.salvas != null) { var ids = (Array.isArray(m.salvas) ? m.salvas : []).map(String); return ids.length && ids.length <= 100 && ids.every(function (x) { return /^\d{1,20}$/.test(x); }) ? naPasta(b, c, '/ml-anuncio-novo?salvas=' + ids.join(',')) : null; }   /* 2.1.70: a categoria escolhida de cada produto da grade */
      if (m.categoria != null) return /^MLB\d{1,12}$/.test(String(m.categoria)) ? naPasta(b, c, '/ml-anuncio-novo?categoria=' + m.categoria) : null;
      if (m.frete != null) { var peso = Number(m.frete), ps = (Array.isArray(m.precos) ? m.precos : []).map(function (x) { return typeof x === 'number' && isFinite(x) ? Math.round(x * 100) / 100 : NaN; });
        return Number.isInteger(peso) && peso > 0 && peso < 1e6 && ps.length && ps.length <= 30 && ps.every(function (x) { return x > 0 && x < 1e6; }) ? naPasta(b, c, '/ml-anuncio-novo?frete=' + peso + '&precos=' + ps.join(',')) : null; }
      if (m.sugerir != null) { var n = String(m.sugerir).trim().slice(0, 200); return n.length >= 3 ? naPasta(b, c, '/ml-anuncio-novo?sugerir=' + encodeURIComponent(n) + '&sku=' + encodeURIComponent(String(m.sku == null ? '' : m.sku).trim().slice(0, 80))) : null; }
      var t = String(m.buscar == null ? '' : m.buscar).trim().slice(0, 120); return t.length >= 3 ? naPasta(b, c, '/ml-anuncio-novo?buscar=' + encodeURIComponent(t)) : null;
    }, 'pedido inválido', 'o cadastro de anúncio');
  }

  /* 2.1.67 — cria, publica, confere ou apaga o anúncio, sem planilha: { pedido: { acao, … } } → POST <checkout>/ml-anuncio-cadastro.
     2.1.69 — 'salvar' guarda no servidor o que a pessoa preencheu (pra continuar depois, em qualquer computador) e 'esquecer' apaga o que estava salvo.
     Só a resposta do servidor diz que não foi. Sem ela (caiu, demorou, 5xx do Render), `sem_resposta`: não se sabe */
  /* salvar e esquecer do MESMO produto vão um de cada vez, na ordem em que chegaram: ao sair da página a tela manda o mais novo com o anterior ainda no ar, e o mais velho não
     pode chegar ao servidor depois e ficar por cima. A falha de um não segura o seguinte (Codex #2509) */
  var filaDoProduto = {};
  function naOrdem(chave, faz) {
    var meu = (filaDoProduto[chave] || Promise.resolve()).then(faz, faz), some = function () { if (filaDoProduto[chave] === meu) delete filaDoProduto[chave]; };
    filaDoProduto[chave] = meu; meu.then(some, some); return meu;
  }
  function tbCadastroPedir(msg, amb) {
    var p = msg && msg.pedido; if (!p || ['criar', 'publicar', 'conferir', 'apagar', 'situacao', 'excluir', 'salvar', 'esquecer'].indexOf(p.acao) < 0) return Promise.resolve({ ok: false, motivo: 'pedido inválido' });
    if (p.acao !== 'salvar' && p.acao !== 'esquecer') return cadastroVai(p, amb);
    /* a empresa, o servidor e a chave são os de QUANDO o pedido chegou: se a empresa for trocada na Central com um salvar esperando a vez, ele não vai parar nos dados da outra */
    var cfg; try { cfg = Promise.resolve(amb.ler(CHAVES_CFG)); } catch (e) { cfg = Promise.reject(e); } cfg.catch(function () { /* quem espera na fila trata */ });
    var daHora = { ler: function () { return cfg; }, ficha: amb.ficha, fetch: amb.fetch };
    return naOrdem(String(p.produto), function () { return cadastroVai(p, daHora); });
  }
  async function cadastroVai(p, amb) {
    var chegou = false, meio = { ler: amb.ler, ficha: amb.ficha, fetch: async function (u, o) { var r = await amb.fetch(u, o); chegou = !!r && r.status >= 400 && r.status < 500; return r; } }, ido = false, f = meio.fetch; meio.fetch = function (u, o) { ido = true; return f(u, o); };
    var r = await pedir(meio, function (b, c) { return naPasta(b, c, '/ml-anuncio-cadastro'); }, 'a empresa ou o servidor da Central estão errados', 'o cadastro de anúncio sem planilha', p);
    if (!r.ok && (r.dados && r.dados.incerto || (ido && !r.dados && !chegou))) r.sem_resposta = true; return r;
  }

  /* 2.1.43 — do lucro pro preço: { sku, alvo, em: 'pct' | 'rs' (2.1.45: em reais por unidade), canais: ['shopee', …], categoria_ml, cadastro } → GET <checkout>/preco-pela-margem */
  function tbPrecoUrl(base, checkout, msg) {
    var u = tbMargemUrl(base, checkout, msg && msg.sku, { ml: 1 }, msg && msg.categoria_ml, msg && msg.cadastro), a = Number(msg && msg.alvo), rs = !!msg && msg.em === 'rs';
    var canais = (msg && Array.isArray(msg.canais) ? msg.canais : []).filter(function (c) { return CANAIS.indexOf(c) >= 0; });
    if (!u || !(rs ? a >= 0.01 && a <= 9999 : a >= 1 && a <= 99) || !canais.length) return null;
    return u.replace('/margem-do-produto?', '/preco-pela-margem?').replace('&ml=1', '&alvo=' + a + (rs ? '&em=rs' : '') + '&canais=' + canais.join(',') + (canais.indexOf('magalu') >= 0 ? '&magalu50=1' : ''));
  }
  function tbPrecoPedir(msg, amb) { return pedir(amb, function (b, c) { return tbPrecoUrl(b, c, msg); }, 'SKU ou lucro inválido', 'o preço pelo lucro'); }

  /* o custo do produto que a grade não acha no Bling (sem fornecedor): o do dashboard ou, no kit novo, a soma dos componentes. { sku } → GET <checkout>/custo-do-produto */
  function tbCustoUrl(base, checkout, msg) {
    var u = tbMargemUrl(base, checkout, msg && msg.sku, { ml: 1 });
    return u ? u.replace('/margem-do-produto?', '/custo-do-produto?').replace('&ml=1', '') : null;
  }
  function tbCustoPedir(msg, amb) { return pedir(amb, function (b, c) { return tbCustoUrl(b, c, msg); }, 'SKU inválido', 'o custo do produto'); }

  raiz.tbCustoUrl = tbCustoUrl; raiz.tbCustoPedir = tbCustoPedir;
  raiz.tbPrecoUrl = tbPrecoUrl; raiz.tbPrecoPedir = tbPrecoPedir;
  raiz.tbMargemUrl = tbMargemUrl;
  raiz.tbMargemPedir = tbMargemPedir;
  raiz.tbCategoriasPedir = tbCategoriasPedir; raiz.tbAnunciosPedir = tbAnunciosPedir; raiz.tbAnuncioNovoPedir = tbAnuncioNovoPedir; raiz.tbCadastroPedir = tbCadastroPedir;
  if (typeof module !== 'undefined' && module.exports) module.exports = { tbMargemUrl: tbMargemUrl, tbMargemPedir: tbMargemPedir, tbCategoriasPedir: tbCategoriasPedir, tbPrecoUrl: tbPrecoUrl, tbPrecoPedir: tbPrecoPedir, tbCustoUrl: tbCustoUrl, tbCustoPedir: tbCustoPedir, tbAnunciosPedir: tbAnunciosPedir, tbAnuncioNovoPedir: tbAnuncioNovoPedir, tbCadastroPedir: tbCadastroPedir, CANAIS: CANAIS };

  /* no fundo da extensão: atende a página da Esteira */
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage && chrome.storage && chrome.storage.local) {
    chrome.runtime.onMessage.addListener(function (msg, quem, responder) {
      if (!msg || (msg.tipo !== 'TB_MARGEM_PRODUTO' && msg.tipo !== 'TB_CATEGORIAS_ML' && msg.tipo !== 'TB_CUSTO_DO_PRODUTO' && msg.tipo !== 'TB_PRECO_PELA_MARGEM' && msg.tipo !== 'TB_ANUNCIOS_ML' && msg.tipo !== 'TB_FOTOS_ML' && msg.tipo !== 'TB_ANUNCIO_NOVO' && msg.tipo !== 'TB_ANUNCIO_CADASTRO')) return false;
      var amb = {
        ler: function (chaves) { return chrome.storage.local.get(chaves); },
        fetch: function (u, o) { return fetch(u, o); },
        ficha: function (emp) { return typeof tbFicha === 'function' ? tbFicha(emp) : null; }
      };
      (msg.tipo === 'TB_ANUNCIO_CADASTRO' ? tbCadastroPedir(msg, amb) : msg.tipo === 'TB_ANUNCIO_NOVO' ? tbAnuncioNovoPedir(msg, amb) : msg.tipo === 'TB_ANUNCIOS_ML' || msg.tipo === 'TB_FOTOS_ML' ? tbAnunciosPedir(msg, amb) : msg.tipo === 'TB_CUSTO_DO_PRODUTO' ? tbCustoPedir(msg, amb) : msg.tipo === 'TB_CATEGORIAS_ML' ? tbCategoriasPedir(amb) : msg.tipo === 'TB_PRECO_PELA_MARGEM' ? tbPrecoPedir(msg, amb) : tbMargemPedir(msg, amb)).then(responder, function () { responder({ ok: false, motivo: 'a consulta falhou' }); });
      return true;   /* a resposta vem depois */
    });
  }
})(typeof self !== 'undefined' ? self : globalThis);
