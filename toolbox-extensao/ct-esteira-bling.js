/* ESTEIRA — A TELA DO BLING: ACHAR, ESPERAR, PREENCHER (Toolbox 2.1.66, 29/12/2026), tirado do ct-esteira.js, que tinha passado de 4.000 linhas (o teto da casa é ~3.000; Codex A343).
   As janelas, os botões e os campos do Bling: achar o que está à vista, esperar aparecer, abrir o painel do produto, preencher a loja, salvar e ler o
   erro da exportação. `d` diz, na hora em que é perguntado: se pediram pra parar, se a Esteira está rodando, o último vínculo aberto e o último salvamento. */
(function (raiz) {
  'use strict';

  function criarEsteiraBling(d) {
  var POLL_MS = 500;
  var DEPOSITO_PADRAO = 'geral';

  function visivel(el) {
    if (!el) return false;
    var r = el.getClientRects();
    return !!(r && r.length && r[0].width > 0);
  }

  function txt(el) {
    return el ? (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  function dialogoVisivelContendo(seletorInterno) {
    var dialogos = document.querySelectorAll('body > .ui-dialog');
    for (var i = 0; i < dialogos.length; i++) {
      if (visivel(dialogos[i]) && dialogos[i].querySelector(seletorInterno)) return dialogos[i];
    }
    return null;
  }

  function dialogoVisivelComTexto(rx) {
    var dialogos = document.querySelectorAll('body > .ui-dialog');
    for (var i = 0; i < dialogos.length; i++) {
      if (visivel(dialogos[i]) && rx.test(txt(dialogos[i]))) return dialogos[i];
    }
    return null;
  }

  function botaoNoDialogo(dialogo, textoBotao) {
    if (!dialogo) return null;
    var botoes = dialogo.querySelectorAll('.ui-dialog-buttonpane button, button');
    var alvo = textoBotao.toLowerCase();
    for (var i = 0; i < botoes.length; i++) {
      if (txt(botoes[i]).toLowerCase() === alvo && visivel(botoes[i])) return botoes[i];
    }
    return null;
  }

  function setSelect(sel, valor) {
    sel.value = valor;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    sel.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function espera(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function esperarPor(fnCheque, timeoutMs, descricao) {
    var inicio = Date.now();
    return new Promise(function (res, rej) {
      (function tenta() {
        if (d.pararPedido() && d.rodando()) return rej(new Error('interrompido'));
        var v = null;
        try { v = fnCheque(); } catch (e) {}
        if (v) return res(v);
        if (Date.now() - inicio > timeoutMs) return rej(new Error('timeout: ' + descricao));
        setTimeout(tenta, POLL_MS);
      })();
    });
  }

  function contarSelecionados() {
    return document.querySelectorAll('input[id^="marcadodatatable"]:checked').length;
  }

  /* ---- o painel do produto (o robô de preenchimento) ---- */

  function brPreco(n) {
    return Number(n).toFixed(2).split('.').join(',');
  }

  function setCampo(el, valor) {
    try { el.focus(); } catch (e) {}
    el.value = valor;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function painelDoProdutoCerto(assinatura) {
    var c = document.querySelector('#produto_loja_container');
    if (!c || !document.querySelector('input[id^="vinculoProdutoLojaCheck"]')) return false;
    if (!assinatura) return true;
    var no = c;
    var nivel = 0;
    while (no && nivel < 9) {
      if (txt(no).indexOf(assinatura) !== -1) return true;
      no = no.parentElement;
      nivel++;
    }
    return false;
  }

  function aindaNaListagem() {
    return /produtos[.]php/.test(location.href);
  }

  async function abrirPainelProduto(idp, sku, nome) {
    var tr = document.getElementById(String(idp));
    if (!tr) throw new Error('produto nao visivel na listagem (mesma pagina/filtro da geracao)');

    var marcaClique = Date.now();

    // quem abre o painel e um ICONE no fim da linha; o de "estoque" NAVEGA pra fora (proibido)
    var candidatos = [];
    var tdIcones = tr.querySelector('td.col-estoque-markers');
    if (tdIcones) {
      var icones = tdIcones.querySelectorAll('a, i, svg, span, div, img, button');
      for (var i = 0; i < icones.length; i++) {
        var el = icones[i];
        var rot = '';
        try {
          rot = (el.getAttribute('title') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' +
            (el.getAttribute('data-original-title') || '') + ' ' + (typeof el.className === 'string' ? el.className : '');
        } catch (e) {}
        if (/estoque/i.test(rot)) continue; // proibido: navega pra fora
        if (/loja|anunc|v[i\u00ed]ncul|multi|cart|shopping|store/i.test(rot)) candidatos.push(el);
      }
    }
    // fallback: celula da descricao (maior texto da linha)
    var tds = tr.querySelectorAll('td');
    var alvoTd = null;
    var maior = -1;
    for (var j = 0; j < tds.length; j++) {
      var t = txt(tds[j]);
      if (t.length > maior) { maior = t.length; alvoTd = tds[j]; }
    }
    if (alvoTd) candidatos.push(alvoTd);
    if (!candidatos.length) candidatos.push(tr);

    var inicio = Date.now();
    var tent = 0;
    while (Date.now() - inicio < 25000) {
      if (d.pararPedido()) throw new Error('interrompido');
      if (!aindaNaListagem()) throw new Error('a pagina saiu da listagem de produtos - volte para Produtos e rode novamente');
      var alvo = candidatos[tent % candidatos.length];
      try { alvo.click(); } catch (e) {}
      tent++;
      try {
        await esperarPor(function () {
          if (!painelDoProdutoCerto('')) return null; // estrutura do painel presente
          return (d.ultimoVinculoAberto().id === String(idp) && d.ultimoVinculoAberto().t >= marcaClique) ? true : null;
        }, 5000, 'painel abrir');
        await espera(900);
        return;
      } catch (e) { /* tenta de novo */ }
      if (!aindaNaListagem()) throw new Error('a pagina saiu da listagem de produtos - volte para Produtos e rode novamente');
    }
    throw new Error('painel do produto (IdProduto ' + idp + ') nao confirmou abertura');
  }

  function mapearLojasPainel() {
    var mapa = {};
    document.querySelectorAll('#produto_loja_container input[id^="vinculoProdutoLojaCheck"]').forEach(function (cb) {
      var n = cb.id.replace('vinculoProdutoLojaCheck', '');
      var linha = cb.closest('.js-store-link');
      var nome = linha ? txt(linha).split(/ver mais|ver menos/i)[0].trim() : '';
      if (nome) mapa[nome.toLowerCase()] = { n: n, linha: linha, nome: nome };
    });
    return mapa;
  }

  function acharLojaNoMapa(mapa, mk) {
    var alvo = mk.trim().toLowerCase();
    if (mapa[alvo]) return mapa[alvo];
    var achado = null;
    Object.keys(mapa).forEach(function (k) {
      if (!achado && (k.indexOf(alvo) !== -1 || alvo.indexOf(k) !== -1)) achado = mapa[k];
    });
    return achado;
  }

  async function preencherLojaNoPainel(item, mapa) {
    var ent = acharLojaNoMapa(mapa, item.mk);
    if (!ent) throw new Error('loja "' + item.mk + '" nao encontrada no painel');
    var N = ent.n;

    var precoEl = document.getElementById('vinculoLoja[' + N + '][preco]');
    if (!precoEl || !visivel(precoEl)) {
      // o gatilho de expandir fica no NOME da loja dentro da linha
      var alvos = [];
      if (ent.linha) {
        var folhas = ent.linha.querySelectorAll('span, div');
        for (var f = 0; f < folhas.length; f++) {
          var el = folhas[f];
          if (el.children.length === 0 && txt(el).length > 2 && alvos.length < 2) alvos.push(el);
        }
        alvos.push(ent.linha);
      }
      for (var a = 0; a < alvos.length && (!precoEl || !visivel(precoEl)); a++) {
        try { alvos[a].click(); } catch (e) {}
        try {
          precoEl = await esperarPor(function () {
            var e2 = document.getElementById('vinculoLoja[' + N + '][preco]');
            return (e2 && visivel(e2)) ? e2 : null;
          }, 3000, 'expandir ' + item.mk);
        } catch (e) { precoEl = null; }
      }
      if (!precoEl || !visivel(precoEl)) {
        throw new Error('nao consegui expandir a loja ' + item.mk + ' no painel');
      }
    }

    var cb = document.getElementById('vinculoProdutoLojaCheck' + N);
    if (cb && !cb.checked) cb.click();
    await espera(200);

    setCampo(precoEl, brPreco(item.preco));
    var promoEl = document.getElementById('vinculoLoja[' + N + '][precoPromocional]');
    if (promoEl && item.promo != null) setCampo(promoEl, brPreco(item.promo));
    else if (promoEl && item.promoLimpar) setCampo(promoEl, '');   /* Codex #238 r2: limpar explicito apaga a promocao */

    var motivo = document.getElementById('vinculoLojaMotivoAlteracaoPrecoShein' + N);
    if (motivo && !motivo.value) {
      motivo.value = '2';
      motivo.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (item.catId) {
      var catCb = document.getElementById(item.catId + '_store' + N);
      if (!catCb) {
        await espera(800);
        catCb = document.getElementById(item.catId + '_store' + N);
      }
      if (!catCb) throw new Error('categoria "' + item.catNome + '" nao apareceu no painel (' + item.mk + ')');
      if (!catCb.checked) catCb.click();
    }
  }

  async function salvarPainelProduto() {
    var btn = document.getElementById('saveProductStore');
    if (!btn) throw new Error('botao Salvar nao encontrado no painel');
    var marca = Date.now();
    btn.click();
    // sucesso = o servidor respondeu 200 ao salvarProdutoLoja (o painel pode ficar aberto)
    await esperarPor(function () {
      if (d.ultimoSalvamento().t >= marca) return true;
      if (!document.querySelector('#produto_loja_container')) return true; // fechou = tambem salvo
      return null;
    }, 30000, 'confirmacao do salvamento');
    await espera(1000);
  }

  /* ---- a janela de exportar ---- */

  function resolverLojaNoSelect(selLojas, nome) {
    var alvo = nome.trim().toLowerCase();
    for (var i = 0; i < selLojas.options.length; i++) {
      var o = selLojas.options[i];
      if (txt(o).trim().toLowerCase() === alvo) return o.value;
    }
    return null;
  }

  function resolverDeposito(selDep) {
    if (!selDep) return null;
    for (var i = 0; i < selDep.options.length; i++) {
      if (txt(selDep.options[i]).trim().toLowerCase() === DEPOSITO_PADRAO) {
        return selDep.options[i].value;
      }
    }
    return null;
  }

  // Limpa o texto do modal de resultado pra mostrar so o que importa
  function limparDetalhe(texto) {
    return texto
      .replace(/Exporta[\u00e7c][\u00e3a]o de produtos/gi, '')
      .replace(/Conclu[i\u00ed]do com sucesso\./gi, '')
      .replace(/Alguns itens foram conclu[i\u00ed]dos com erro\./gi, '')
      .replace(/\d+\s*Exporta[\u00e7c][\u00e3a]o com sucesso\./gi, '')
      .replace(/\d+\s*Exporta[\u00e7c][\u00e3a]o com erro\./gi, '')
      .replace(/Detalhes/gi, '')
      .replace(/\bOK\b\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Extrai do dialogo de resultado a lista de erros por item: [{sku, motivo}]
  var RX_ITEM_ERRO = /erro|falha|failed|error|indispon|invalid|n\u00e3o foi/i;

  function extrairItensErro(dlg, textoResultado, produtos) {
    produtos = produtos || [];
    var rotulos = produtos.map(function (p) { return p.rotulo; }).filter(Boolean);
    var brutos = [];

    // 1) itens estruturados do modal de progresso (um elemento = um produto)
    dlg.querySelectorAll('.card-list-item').forEach(function (li) {
      var t = txt(li);
      if (t && RX_ITEM_ERRO.test(t)) brutos.push(t);
    });

    // 2) fallback: dialogo de erro corrido ("... Erro : SKU X motivo ...").
    // O motivo de um SKU termina onde comeca o NOME do proximo produto
    // (usamos os nomes reais vindos da pre-checagem como tesoura).
    if (!brutos.length && /Erro\s*:/.test(textoResultado)) {
      var tesouras = ['Cancelar', 'Erro :', 'Erro:'];
      produtos.forEach(function (p) {
        if (p.nome && p.nome.length > 8) tesouras.push(p.nome.slice(0, 25));
      });
      var rx = /Erro\s*:\s*(?:SKU\s+)?(\S+)/g;
      var m;
      while ((m = rx.exec(textoResultado)) !== null) {
        var inicio = m.index + m[0].length;
        var fimSeg = textoResultado.length;
        tesouras.forEach(function (n) {
          var p = textoResultado.indexOf(n, inicio + 1);
          if (p !== -1 && p < fimSeg) fimSeg = p;
        });
        var motivo = textoResultado.slice(inicio, fimSeg);
        brutos.push('SKU ' + m[1] + ' ' + motivo);
      }
    }

    var vistos = {};
    var saida = [];
    brutos.forEach(function (t) {
      var sku = esteiraSkuDoTexto(t, rotulos);   /* 2.1.58: "2xE14" nao e "E14" */
      var motivo = t;
      var pos = t.search(/Erro\s*:/);
      if (pos !== -1) motivo = t.slice(pos).replace(/^Erro\s*:\s*/, '');
      else if (t.indexOf(' - ') !== -1) motivo = t.slice(t.indexOf(' - ') + 3);
      if (sku) {
        motivo = motivo.replace(/^SKU\s+\S+\s*/, '');
      } else {
        motivo = motivo.replace(/^SKU\s+\S+\s*/, '');
      }
      motivo = motivo.replace(/\s*(Cancelar|OK)\s*$/i, '').replace(/\s+/g, ' ').trim().slice(0, 180);
      var chave = (sku || '?') + '|' + motivo;
      if (!vistos[chave] && motivo) {
        vistos[chave] = true;
        saida.push({ sku: sku || '?', motivo: motivo });
      }
    });
    return saida;
  }

  return { visivel: visivel, txt: txt, dialogoVisivelContendo: dialogoVisivelContendo, dialogoVisivelComTexto: dialogoVisivelComTexto, botaoNoDialogo: botaoNoDialogo, setSelect: setSelect, espera: espera, esperarPor: esperarPor, contarSelecionados: contarSelecionados, brPreco: brPreco, abrirPainelProduto: abrirPainelProduto, mapearLojasPainel: mapearLojasPainel, preencherLojaNoPainel: preencherLojaNoPainel, salvarPainelProduto: salvarPainelProduto, resolverLojaNoSelect: resolverLojaNoSelect, resolverDeposito: resolverDeposito, limparDetalhe: limparDetalhe, extrairItensErro: extrairItensErro };
  }

  raiz.criarEsteiraBling = criarEsteiraBling;
  if (typeof module !== 'undefined' && module.exports) module.exports = { criarEsteiraBling: criarEsteiraBling };
})(typeof window !== 'undefined' ? window : globalThis);
