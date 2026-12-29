/* 29/08 canário: CARREGOU — o script foi injetado nesta página-alvo. Se depois disso
   ele não conseguir MONTAR, o servidor sabe que é quebra e não inatividade. */
try { if (window.tbSinalDeVida) window.tbSinalDeVida('esteira', 'carregou'); } catch (e) {}

/* =========================================================
   ESTEIRA BLING - EXPORTADOR MULTILOJA v0.4.0
   ---------------------------------------------------------
   - Fica recolhida num botao flutuante ("Esteira") na tela
     de produtos do Bling. Clicou, abre o quadro completo.
   - Quadro maior, com log detalhado: erros aparecem POR
     EXTENSO no log (alem do relatorio JSON).
   - Da pra minimizar enquanto roda: o botao mostra o
     progresso (ex: "Esteira 2/5...").
   Fluxo por marketplace: abre modal -> escolhe plataforma
   pelo NOME -> deposito GERAL fixo -> exporta -> vigia o
   resultado (sem tempo fixo) -> registra -> OK -> proximo.
   ========================================================= */

(function () {
  'use strict';

  var VERSAO = 'esteira v0.29.0';   /* Toolbox 2.1.35: acorda nas tres empresas + 📖 Ajuda (ct-esteira-ajuda.js) */
  var TIMEOUT_RESULTADO_MS = 240000;
  var TIMEOUT_MODAL_MS = 20000;
  var PAUSA_ENTRE_MS = 1500;
  var POLL_MS = 500;

  var SEL_BTN_ABRIR = '#exportarProdutosLojasVirtuais';
  var SEL_LOJAS = '#listaLojasAtivasModalExport';
  var SEL_DEPOSITO = '#listaDeposistosProduct';
  var DEPOSITO_PADRAO = 'geral';

  var RX_SUCESSO = /Conclu[i\u00ed]do com sucesso/i;
  var RX_PARCIAL = /conclu[i\u00ed]dos com erro/i;
  var RX_ERRO_GERAL = /Ocorreu um erro durante a exporta/i;
  var RX_N_SUCESSO = /(\d+)\s*Exporta[\u00e7c][\u00e3a]o com sucesso/i;
  var RX_N_ERRO = /(\d+)\s*Exporta[\u00e7c][\u00e3a]o com erro/i;

  var rodando = false;
  var ocupado = false;
  var produtosRun = [];
  var hookAtivo = false;
  var ultimoVinculoAberto = { id: '', t: 0 };
  var ultimoSalvamento = { t: 0 };

  window.addEventListener('message', function (ev) {
    if (!ev || ev.source !== window || !ev.data) return;
    if (ev.data.__esteiraHookOk === true) hookAtivo = true;
    if (ev.data.__esteiraVinculoAberto === true) {
      ultimoVinculoAberto = { id: String(ev.data.idProduto || ''), t: ev.data.t || Date.now() };
    }
    if (ev.data.__esteiraSalvou === true) {
      ultimoSalvamento = { t: ev.data.t || Date.now() };
    }
  });

  function pingarHook() {
    /* Codex #238: o hook agora e ADORMECIDO por padrao — os patches de XHR/fetch so entram
       quando o content (que roda o gate de instancia) manda ativar. Ping ativa junto. */
    try { window.postMessage({ __esteiraHookAtivar: true }, '*'); } catch (e) {}
    try { window.postMessage({ __esteiraHookPing: true }, '*'); } catch (e) {}
  } // [{id, rotulo, nome}] da ultima pre-checagem
  var pararPedido = false;
  var resultados = [];
  var cacheLojas = [];

  /* ---------------- helpers ---------------- */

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
        if (pararPedido && rodando) return rej(new Error('interrompido'));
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

  /* ---------------- leitura de marketplaces ---------------- */

  function lerLojasDoSelectVivo() {
    var sel = document.querySelector(SEL_LOJAS);
    if (!sel || !sel.options || sel.options.length < 2) return null;
    return Array.prototype.slice.call(sel.options)
      .filter(function (o) { return o.value !== ''; })
      .map(function (o) { return { texto: txt(o), valor: o.value }; });
  }

  function salvarCacheLojas(lojas) {
    cacheLojas = lojas;
    chrome.storage.local.set({ esteira_lojas_cache: lojas });
  }

  async function lerMarketplacesDoBling() {
    if (rodando) return;
    if (contarSelecionados() === 0) {
      log('Selecione pelo menos 1 SKU na listagem antes de ler os marketplaces (o Bling exige).', 'aviso');
      return;
    }
    var btn = document.querySelector(SEL_BTN_ABRIR);
    if (!btn) {
      log('Botao "Exportar produtos multiloja" nao encontrado nesta tela.', 'erro');
      return;
    }
    log('Abrindo janela de exportacao para ler os marketplaces...');
    btn.click();
    try {
      await esperarPor(function () {
        var l = lerLojasDoSelectVivo();
        return (l && l.length) ? l : null;
      }, TIMEOUT_MODAL_MS, 'janela de exportacao abrir');
      var lojas = lerLojasDoSelectVivo();
      fecharDialogoDoSelect();
      salvarCacheLojas(lojas);
      renderizarLista();
      log('Lista atualizada: ' + lojas.length + ' marketplaces encontrados.', 'ok');
    } catch (e) {
      fecharDialogoDoSelect();
      log('Nao consegui ler: ' + (e && e.message || e), 'erro');
    }
  }

  function fecharDialogoDoSelect() {
    var dlg = dialogoVisivelContendo(SEL_LOJAS);
    if (!dlg) return;
    var cancelar = botaoNoDialogo(dlg, 'cancelar');
    var fechar = dlg.querySelector('.ui-dialog-titlebar-close');
    if (cancelar) cancelar.click();
    else if (fechar) fechar.click();
  }

  setInterval(function () {
    if (rodando) return;
    var lojas = lerLojasDoSelectVivo();
    if (lojas && lojas.length && JSON.stringify(lojas) !== JSON.stringify(cacheLojas)) {
      salvarCacheLojas(lojas);
      renderizarLista();
    }
  }, 1500);

  /* ---------------- pre-checagem de vinculos multiloja ---------------- */

  var URL_VINCULOS = 'https://www.bling.com.br/services/produtos.server.php?f=obterVinculoProdutosMultilojas';

  function idsProdutosSelecionados() {
    var out = [];
    document.querySelectorAll('input[id^="marcadodatatable"]:checked').forEach(function (c) {
      var id = c.id.replace('marcadodatatable', '');
      if (/^\d+$/.test(id)) out.push(id);
    });
    return out;
  }

  function idLojaDoNome(nome) {
    var alvo = nome.trim().toLowerCase();
    for (var i = 0; i < (cacheLojas || []).length; i++) {
      if ((cacheLojas[i].texto || '').trim().toLowerCase() === alvo) {
        var v = String(cacheLojas[i].valor || '').split(';')[0];
        if (/^\d+$/.test(v)) return v;
      }
    }
    return null;
  }

  function vinculoReal(v) {
    var id = String(v && v.id != null ? v.id : '');
    var ipl = String(v && v.idProdutoLoja != null ? v.idProdutoLoja : '');
    return (id !== '' && id !== '0') || (ipl !== '' && ipl !== '0');
  }

  async function buscarVinculos(idProduto) {
    var corpo = 'xajax=obterVinculoProdutosMultilojas&xajaxr=' + Date.now() +
      '&xajaxargs[]=' + encodeURIComponent(idProduto);
    var r = await fetch(URL_VINCULOS, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: corpo
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json(); // { nomeProduto, vinculosLojas: [{ idLoja, nomeLoja, sku, ... }] }
  }

  async function mapaComLimite(itens, limite, fn) {
    var resultados = new Array(itens.length);
    var indice = 0;
    async function operario() {
      while (indice < itens.length) {
        if (pararPedido) throw new Error('interrompido');
        var i = indice++;
        resultados[i] = await fn(itens[i], i);
      }
    }
    var operarios = [];
    for (var k = 0; k < Math.min(limite, itens.length); k++) operarios.push(operario());
    await Promise.all(operarios);
    return resultados;
  }

  // Retorna dados por produto (matriz) e por marketplace
  async function preChecarVinculos(marcadas) {
    var ids = idsProdutosSelecionados();
    if (!ids.length) return { falhou: true };
    log('Pre-checando vinculos multiloja de ' + ids.length + ' SKU(s)...');
    atualizarPill('\uD83D\uDD0D Checando vinculos...');
    var dados;
    try {
      dados = await mapaComLimite(ids, 4, function (id) { return buscarVinculos(id); });
    } catch (e) {
      if (/interrompido/.test(String(e))) throw e;
      log('Pre-checagem indisponivel (' + (e && e.message || e) + '). Seguindo sem checar.', 'aviso');
      return { falhou: true };
    }
    var produtos = ids.map(function (id, i) {
      var d = dados[i] || {};
      var vinculos = d.vinculosLojas || [];
      var rotulo = (vinculos[0] && vinculos[0].sku) || (d.nomeProduto || ('produto ' + id)).slice(0, 40);
      return { id: id, rotulo: rotulo, nome: d.nomeProduto || '', vinculos: vinculos, categorias: esteiraCategoriasDoProduto(d), tem: {}, semCategoria: {} };
    });
    var porMarketplace = {};
    marcadas.forEach(function (nomeMk) {
      var idLoja = idLojaDoNome(nomeMk);
      var info = { tem: 0, total: ids.length, faltando: [], idsFaltando: [] };
      produtos.forEach(function (p) {
        var achou = p.vinculos.some(function (v) {
          var mesmaLoja = (idLoja && String(v.idLoja) === idLoja) ||
            String(v.nomeLoja || '').trim().toLowerCase() === nomeMk.trim().toLowerCase();
          return mesmaLoja && vinculoReal(v);
        });
        p.tem[nomeMk] = achou;
        p.semCategoria[nomeMk] = esteiraPedeCategoria(nomeMk) && esteiraSituacaoDoVinculo(achou, p.categorias, idLoja) === 'sem_categoria';
        if (achou) info.tem++;
        else { info.faltando.push(p.rotulo); info.idsFaltando.push(p.id); }
      });
      porMarketplace[nomeMk] = info;
    });
    return { porMarketplace: porMarketplace, produtos: produtos, marcadas: marcadas.slice(), falhou: false };
  }

  function alternarSelecao(ids, marcar) {
    (ids || []).forEach(function (id) {
      var cb = document.getElementById('marcadodatatable' + id);
      if (cb && cb.checked !== marcar) cb.click();
    });
  }

  function exportarPlanilha(check) {
    if (!check || check.falhou || !(check.produtos || []).length) return;
    var campo = csvCampo;   /* Codex #269: este export tinha helper PRÓPRIO e ficou de fora da
       neutralização de fórmula — SKU/nome começando com = + - @ continuava executável no Excel. */
    var linhas = [];
    linhas.push(['SKU', 'Produto'].concat(check.marcadas).map(campo).join(';'));
    check.produtos.forEach(function (p) {
      var linha = [p.rotulo, p.nome];
      check.marcadas.forEach(function (mk) { linha.push(!p.tem[mk] ? 'NAO' : p.semCategoria && p.semCategoria[mk] ? 'SIM (sem categoria)' : 'SIM'); });
      linhas.push(linha.map(campo).join(';'));
    });
    var csv = '\uFEFF' + linhas.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vinculos-multiloja-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    log('Planilha baixada: ' + check.produtos.length + ' SKU(s) x ' + check.marcadas.length + ' marketplaces.', 'ok');
  }

  /* ========== FASE 2A: planilha de preenchimento multiloja ========== */

  function csvCampo(v) {
    v = String(v == null ? '' : v);
    /* ACERTO (Codex #238 r5): campo começando com = + - @ vira FÓRMULA ao abrir no Excel —
       um nome de produto assim executaria conteúdo na planilha do dono. Prefixo apóstrofo
       neutraliza sem mudar o que se lê na célula. */
    if (/^[=+\-@\t\r\n]/.test(v)) v = "'" + v;   /* Codex #269 r2: tab/CR/LF no início também
       viram separador de célula no Excel e o que vem depois pode ser avaliado como fórmula */
    /* Codex #269 r3: o apóstrofo não resolve sozinho — um \r cru TERMINA o registro do CSV e
       joga o resto pra próxima linha, sem prefixo. Qualquer controle força aspas. */
    return (v.indexOf(';') !== -1 || v.indexOf('"') !== -1 || /[\r\n\t]/.test(v))
      ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  function baixarCsv(nomeBase, linhas) {
    var csv = '\uFEFF' + linhas.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomeBase + '-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  // "1.099,9000000000" -> "1099,90"
  function fmtPrecoBr(s) {
    s = String(s == null ? '' : s).replace(/\./g, '');
    if (!s) return '';
    var partes = s.split(',');
    var dec = (partes[1] || '00').slice(0, 2);
    while (dec.length < 2) dec += '0';
    return partes[0] + ',' + dec;
  }

  /* ---- mini gerador de XLSX (sem bibliotecas) ---- */

  var tabelaCrc = (function () {
    var c, t = [];
    for (var n = 0; n < 256; n++) {
      c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = tabelaCrc[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function numLE(v, nBytes) {
    var out = new Uint8Array(nBytes);
    for (var i = 0; i < nBytes; i++) { out[i] = v & 0xFF; v = Math.floor(v / 256); }
    return out;
  }

  function zipSemCompressao(arquivos) { // [{nome, texto}]
    var enc = new TextEncoder();
    var partes = [];
    var centrais = [];
    var offset = 0;
    arquivos.forEach(function (f) {
      var nome = enc.encode(f.nome);
      var dados = enc.encode(f.texto);
      var crc = crc32(dados);
      var cab = [];
      cab.push(numLE(0x04034b50, 4), numLE(20, 2), numLE(0x0800, 2), numLE(0, 2),
        numLE(0, 2), numLE(0, 2), numLE(crc, 4), numLE(dados.length, 4),
        numLE(dados.length, 4), numLE(nome.length, 2), numLE(0, 2));
      var cabecalho = concatBytes(cab);
      partes.push(cabecalho, nome, dados);
      centrais.push({ nome: nome, crc: crc, tam: dados.length, off: offset });
      offset += cabecalho.length + nome.length + dados.length;
    });
    var inicioCentral = offset;
    centrais.forEach(function (c) {
      var e = concatBytes([numLE(0x02014b50, 4), numLE(20, 2), numLE(20, 2), numLE(0x0800, 2),
        numLE(0, 2), numLE(0, 2), numLE(0, 2), numLE(c.crc, 4), numLE(c.tam, 4), numLE(c.tam, 4),
        numLE(c.nome.length, 2), numLE(0, 2), numLE(0, 2), numLE(0, 2), numLE(0, 2),
        numLE(0, 4), numLE(c.off, 4)]);
      partes.push(e, c.nome);
      offset += e.length + c.nome.length;
    });
    var fim = concatBytes([numLE(0x06054b50, 4), numLE(0, 2), numLE(0, 2),
      numLE(centrais.length, 2), numLE(centrais.length, 2),
      numLE(offset - inicioCentral, 4), numLE(inicioCentral, 4), numLE(0, 2)]);
    partes.push(fim);
    return new Blob(partes, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function concatBytes(lista) {
    var total = 0;
    lista.forEach(function (a) { total += a.length; });
    var out = new Uint8Array(total);
    var p = 0;
    lista.forEach(function (a) { out.set(a, p); p += a.length; });
    return out;
  }

  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .split('&').join('&amp;').split('<').join('&lt;').split('>').join('&gt;')
      .split('"').join('&quot;').split("'").join('&apos;');
  }

  function colLetra(n) { // 0 -> A
    var s = '';
    n++;
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; }
    return s;
  }

  function chaveMk(texto) {
    var limpo = String(texto || '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return 'MK_' + (limpo || 'X');
  }

  function precoNum(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    /* Codex #238 (P1): "99.90" digitado com PONTO decimal (inputmode=decimal permite) era
       lido como milhar e virava 9990 — e ia pro marketplace 100x maior. Sem virgula e com
       um unico ponto seguido de 1-2 casas, o ponto E o decimal. */
    if (s.indexOf(',') < 0 && /^\d+\.\d{1,2}$/.test(s)) {
      var nD = parseFloat(s);
      return isNaN(nD) ? null : Math.round(nD * 100) / 100;
    }
    s = s.split('.').join('').split(',').join('.');
    var n = parseFloat(s);
    return isNaN(n) ? null : Math.round(n * 100) / 100;
  }

  function celTexto(ref, v) {
    return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
  }
  function celNum(ref, v) {
    return v == null ? '' : '<c r="' + ref + '"><v>' + v + '</v></c>';
  }

  function gerarXlsxPreenchimento(linhasDados, categorias) {
    // linhasDados: [{sku, prod, idp, mk, vinc, preco, promo, chave}]
    // categorias: { 'NOME MARKETPLACE': [{id, nome}] }
    var chaves = Object.keys(categorias || {});
    var mapaChave = {};
    chaves.forEach(function (nomeMk) { mapaChave[nomeMk] = chaveMk(nomeMk); });

    // ---- sheet2: Categorias (uma coluna por marketplace) ----
    var maxLin = 1;
    chaves.forEach(function (nomeMk) { maxLin = Math.max(maxLin, categorias[nomeMk].length + 1); });
    var linhas2 = [];
    for (var r = 0; r < maxLin; r++) {
      var cels = [];
      chaves.forEach(function (nomeMk, j) {
        var ref = colLetra(j) + (r + 1);
        if (r === 0) cels.push(celTexto(ref, nomeMk));
        else {
          var cat = categorias[nomeMk][r - 1];
          if (cat) cels.push(celTexto(ref, cat.nome));
        }
      });
      linhas2.push('<row r="' + (r + 1) + '">' + cels.join('') + '</row>');
    }
    var sheet2 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetData>' + linhas2.join('') + '</sheetData></worksheet>';

    // ---- definedNames (um por marketplace com categorias) ----
    var nomesDef = chaves.map(function (nomeMk, j) {
      var qtd = categorias[nomeMk].length;
      var col = colLetra(j);
      var fim = Math.max(2, qtd + 1);
      return '<definedName name="' + mapaChave[nomeMk] + '">Categorias!$' + col + '$2:$' + col + '$' + fim + '</definedName>';
    }).join('');

    // ---- sheet1: Preenchimento ----
    var cab = ['SKU', 'Produto', 'IdProduto', 'Marketplace', 'Vinculado', 'Preco', 'PrecoPromocional', 'Categoria', 'chave'];
    var larguras = [20, 100, 15, 22, 11, 12, 18, 45, 6];
    var cols = '<cols>' + larguras.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"' + (i === 8 ? ' hidden="1"' : '') + '/>';
    }).join('') + '</cols>';

    var linhasXml = ['<row r="1">' + cab.map(function (h, i) { return celTexto(colLetra(i) + '1', h); }).join('') + '</row>'];
    linhasDados.forEach(function (d, i) {
      var r = i + 2;
      var cels = [
        celTexto('A' + r, d.sku),
        celTexto('B' + r, d.prod),
        celTexto('C' + r, d.idp),
        celTexto('D' + r, d.mk),
        celTexto('E' + r, d.vinc),
        celNum('F' + r, d.preco),
        celNum('G' + r, d.promo),
        celTexto('H' + r, d.cat || ''),
        celTexto('I' + r, d.chave || '')
      ].join('');
      linhasXml.push('<row r="' + r + '">' + cels + '</row>');
    });

    var ultimaLinha = linhasDados.length + 1;
    var validacao = chaves.length
      ? '<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="H2:H' + ultimaLinha + '"><formula1>INDIRECT($I2)</formula1></dataValidation></dataValidations>'
      : '';

    var sheet1 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      cols +
      '<sheetData>' + linhasXml.join('') + '</sheetData>' +
      validacao +
      '</worksheet>';

    var workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="Preenchimento" sheetId="1" r:id="rId1"/><sheet name="Categorias" sheetId="2" r:id="rId2"/></sheets>' +
      (nomesDef ? '<definedNames>' + nomesDef + '</definedNames>' : '') +
      '</workbook>';

    var estilos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border/></borders>' +
      '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="1"><xf/></cellXfs></styleSheet>';

    var tipos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>';

    var relsRaiz = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';

    var relsWb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    return zipSemCompressao([
      { nome: '[Content_Types].xml', texto: tipos },
      { nome: '_rels/.rels', texto: relsRaiz },
      { nome: 'xl/workbook.xml', texto: workbook },
      { nome: 'xl/_rels/workbook.xml.rels', texto: relsWb },
      { nome: 'xl/styles.xml', texto: estilos },
      { nome: 'xl/worksheets/sheet1.xml', texto: sheet1 },
      { nome: 'xl/worksheets/sheet2.xml', texto: sheet2 }
    ]);
  }

  function lerCategoriasSalvas() {
    return new Promise(function (res) {
      chrome.storage.local.get(['esteira_categorias'], function (r) {
        res((r && r.esteira_categorias) || {});
      });
    });
  }

  async function baixarPlanilhaPreenchimento() {
    if (rodando || ocupado) return;
    var ids = idsProdutosSelecionados();
    if (!ids.length) { log('Selecione os SKUs na listagem primeiro.', 'aviso'); return; }
    if (!(cacheLojas || []).length) { log('Lista de marketplaces vazia. Clique em "Ler marketplaces do Bling".', 'aviso'); return; }
    var escolhidos = lojasEscolhidas();
    var lojasAlvo = cacheLojas.filter(function (l) { return escolhidos.indexOf(l.texto) !== -1; });
    if (!lojasAlvo.length) { log('Nenhum marketplace ticado. Marque na lista (ou "Marcar todos") os que quer na planilha.', 'aviso'); return; }
    ocupado = true;
    log('Montando planilha de preenchimento de ' + ids.length + ' SKU(s) x ' + lojasAlvo.length + ' marketplace(s) ticado(s)...');
    atualizarPill('\uD83D\uDCC4 Lendo vinculos...');
    try {
      var dados = await mapaComLimite(ids, 4, function (id) { return buscarVinculos(id); });

      // -------- categorias: arvore por loja + marcada por produto, direto da resposta --------
      function normalizaCats(item) {
        if (Array.isArray(item)) return item.filter(function (c) { return c && typeof c === 'object'; });
        if (item && typeof item === 'object') {
          return Object.keys(item).map(function (k) { return item[k]; })
            .filter(function (c) { return c && typeof c === 'object'; });
        }
        return [];
      }
      var arvorePorIdLoja = {};   // idLoja -> { idCategoria: nome }
      var marcadasPorProduto = []; // [i] -> { idLoja: nomeCategoria }
      dados.forEach(function (d, i) {
        var marc = {};
        ((d && d.vinculosCategoriasLojas) || []).forEach(function (item) {
          normalizaCats(item).forEach(function (c) {
            var idLoja = String(c.idLoja == null ? '' : c.idLoja);
            var nomeCat = c.descricao || '';
            if (!idLoja || !nomeCat) return;
            if (!arvorePorIdLoja[idLoja]) arvorePorIdLoja[idLoja] = {};
            arvorePorIdLoja[idLoja][String(c.idCategoria)] = nomeCat;
            var m = c.idCategoriaProdutoLoja;
            if (m && String(m) !== '0') marc[idLoja] = nomeCat;
          });
        });
        marcadasPorProduto[i] = marc;
      });
      // converte para { nomeMarketplace: [{id, nome}] } usando o cache de lojas
      var categorias = {};
      lojasAlvo.forEach(function (l) {
        var idLoja = String(l.valor || '').split(';')[0];
        var arv = arvorePorIdLoja[idLoja];
        if (!arv) return;
        var lista = Object.keys(arv).map(function (idc) { return { id: idc, nome: arv[idc] }; });
        lista.sort(function (a, b) { return a.nome.localeCompare(b.nome); });
        if (lista.length) categorias[l.texto] = lista;
      });
      var temCategorias = Object.keys(categorias).length > 0;
      var linhasDados = [];
      var pendentes = 0;
      ids.forEach(function (id, i) {
        var d = dados[i] || {};
        var vincs = d.vinculosLojas || [];
        var nomeProd = d.nomeProduto || '';
        var sku = '';
        for (var k = 0; k < vincs.length; k++) {
          if (vinculoReal(vincs[k]) && vincs[k].sku) { sku = vincs[k].sku; break; }
        }
        if (!sku) sku = (vincs[0] && vincs[0].sku) || '';
        lojasAlvo.forEach(function (l) {
          var idLoja = String(l.valor || '').split(';')[0];
          var v = null;
          for (var m = 0; m < vincs.length; m++) {
            if (String(vincs[m].idLoja) === idLoja) { v = vincs[m]; break; }
          }
          var vinculado = v && vinculoReal(v);
          if (!vinculado) pendentes++;
          linhasDados.push({
            sku: sku, prod: nomeProd, idp: String(id), mk: l.texto,
            vinc: vinculado ? 'SIM' : 'NAO',
            preco: vinculado ? precoNum(v.preco) : null,
            promo: vinculado ? precoNum(v.precoPromocional) : null,
            cat: (marcadasPorProduto[i] && marcadasPorProduto[i][idLoja]) || '',
            chave: (temCategorias && categorias[l.texto]) ? chaveMk(l.texto) : ''
          });
        });
      });

      var blob = gerarXlsxPreenchimento(linhasDados, categorias);
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'preenchimento-multiloja-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.xlsx';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);

      log('Planilha Excel baixada: ' + ids.length + ' SKU(s), ' + pendentes + ' combinacao(oes) SEM vinculo (linhas NAO).', 'ok');
      if (temCategorias) log('Categoria: atual ja preenchida onde marcada + lista suspensa por marketplace em todas as linhas.', 'ok');
      log('Preencha Preco, PrecoPromocional e Categoria nas linhas NAO que quer vincular. Nao mexa em IdProduto.');
    } catch (e) {
      log('Falha ao montar planilha: ' + (e && e.message || e), 'erro');
    }
    ocupado = false;
    atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
  }

  // Le a arvore de categorias de cada loja no painel do produto ABERTO
  async function baixarCategorias() {
    if (rodando || ocupado) return;
    var container = document.querySelector('#produto_loja_container');
    if (!container) {
      log('Abra o painel de um produto primeiro (clique em qualquer produto da listagem) e tente de novo.', 'aviso');
      return;
    }
    ocupado = true;
    log('Lendo categorias das lojas no painel aberto...');
    try {
      // mapeia indice N -> nome da loja (pela linha que contem o checkbox de vincular)
      var lojasIdx = [];
      container.querySelectorAll('input[id^="vinculoProdutoLojaCheck"]').forEach(function (cb) {
        var n = cb.id.replace('vinculoProdutoLojaCheck', '');
        var linha = cb.closest('.js-store-link');
        var nome = linha ? txt(linha).split(/ver mais|ver menos/i)[0].trim() : ('loja ' + n);
        // normaliza pelo nome do cache, se bater
        (cacheLojas || []).forEach(function (l) {
          if (nome.toLowerCase().indexOf(l.texto.toLowerCase()) !== -1) nome = l.texto;
        });
        lojasIdx.push({ n: n, nome: nome, linha: linha });
      });

      // expande lojas cuja arvore ainda nao carregou
      for (var i = 0; i < lojasIdx.length; i++) {
        var lj = lojasIdx[i];
        if (!document.querySelector('#treeCategorias' + lj.n + ' input[type="checkbox"]') && lj.linha) {
          try { lj.linha.click(); } catch (e) {}
          await espera(500);
        }
      }
      await espera(400);

      var linhas = ['Marketplace;IdCategoria;Categoria'];
      var total = 0;
      lojasIdx.forEach(function (lj) {
        var arvore = document.querySelector('#treeCategorias' + lj.n);
        if (!arvore) return;
        arvore.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
          var idCat = String(cb.id || '').split('_store')[0];
          var li = cb.closest('li');
          var rotuloEl = li ? li.querySelector('label') : null;
          var nomeCat = rotuloEl ? txt(rotuloEl) : '';
          if (idCat && nomeCat) {
            linhas.push([lj.nome, idCat, nomeCat].map(csvCampo).join(';'));
            total++;
          }
        });
      });

      if (total === 0) {
        log('Nenhuma categoria encontrada. Expanda ("ver mais") as lojas no painel e tente de novo.', 'aviso');
      } else {
        // memoriza para a planilha gerar as listas suspensas
        var memoria = {};
        lojasIdx.forEach(function (lj) {
          var arvore2 = document.querySelector('#treeCategorias' + lj.n);
          if (!arvore2) return;
          var lista = [];
          arvore2.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
            var idCat = String(cb.id || '').split('_store')[0];
            var li = cb.closest('li');
            var rotuloEl = li ? li.querySelector('label') : null;
            var nomeCat = rotuloEl ? txt(rotuloEl) : '';
            if (idCat && nomeCat) lista.push({ id: idCat, nome: nomeCat });
          });
          if (lista.length) memoria[lj.nome] = lista;
        });
        chrome.storage.local.set({ esteira_categorias: memoria });
        baixarCsv('categorias-marketplaces', linhas);
        log('Categorias baixadas e MEMORIZADAS: ' + total + ' no total, de ' + Object.keys(memoria).length + ' lojas.', 'ok');
        log('Agora gere a "Planilha preenchimento": a coluna Categoria vem com lista suspensa.');
      }
    } catch (e) {
      log('Falha ao ler categorias: ' + (e && e.message || e), 'erro');
    }
    ocupado = false;
  }

  /* ========== FASE 2B: subir planilha + robo de preenchimento ========== */

  async function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('navegador sem DecompressionStream (atualize o Chrome/Edge)');
    }
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([u8]).stream().pipeThrough(ds);
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function lerZip(arrayBuffer) {
    var dv = new DataView(arrayBuffer);
    var u8 = new Uint8Array(arrayBuffer);
    var i = u8.length - 22;
    while (i >= 0 && dv.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) throw new Error('arquivo nao e um .xlsx valido');
    var qtd = dv.getUint16(i + 10, true);
    var p = dv.getUint32(i + 16, true);
    var saida = {};
    var dec = new TextDecoder();
    for (var k = 0; k < qtd; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip corrompido');
      var metodo = dv.getUint16(p + 10, true);
      var csize = dv.getUint32(p + 20, true);
      var nlen = dv.getUint16(p + 28, true);
      var elen = dv.getUint16(p + 30, true);
      var clen = dv.getUint16(p + 32, true);
      var offLocal = dv.getUint32(p + 42, true);
      var nome = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      var lnlen = dv.getUint16(offLocal + 26, true);
      var lelen = dv.getUint16(offLocal + 28, true);
      var ini = offLocal + 30 + lnlen + lelen;
      var comp = u8.subarray(ini, ini + csize);
      var dados;
      if (metodo === 0) dados = comp;
      else if (metodo === 8) dados = await inflateRaw(comp);
      else throw new Error('compressao nao suportada no zip: ' + metodo);
      saida[nome] = dados;
      p += 46 + nlen + elen + clen;
    }
    return saida;
  }

  function xmlDoc(u8) {
    return new DOMParser().parseFromString(new TextDecoder().decode(u8), 'application/xml');
  }

  function tagsXml(no, nome) {
    var out = [];
    var todos = no.getElementsByTagName('*');
    for (var i = 0; i < todos.length; i++) {
      if (todos[i].localName === nome) out.push(todos[i]);
    }
    return out;
  }

  function textoDe(no) {
    return no ? (no.textContent || '') : '';
  }

  function numeroDePlanilha(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return null;
    if (s.indexOf(',') !== -1) s = s.split('.').join('').split(',').join('.');
    var n = parseFloat(s);
    return isNaN(n) ? null : Math.round(n * 100) / 100;
  }

  async function lerPlanilhaXlsx(buf) {
    var arqs = await lerZip(buf);
    function doc(nome) { return arqs[nome] ? xmlDoc(arqs[nome]) : null; }

    var wb = doc('xl/workbook.xml');
    if (!wb) throw new Error('workbook.xml ausente (arquivo nao parece um xlsx)');
    var ridAlvo = null;
    tagsXml(wb, 'sheet').forEach(function (s) {
      if ((s.getAttribute('name') || '').toLowerCase() === 'preenchimento') {
        ridAlvo = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      }
    });
    if (!ridAlvo) throw new Error('aba "Preenchimento" nao encontrada no arquivo');

    var rels = doc('xl/_rels/workbook.xml.rels');
    var alvoPath = null;
    if (rels) {
      tagsXml(rels, 'Relationship').forEach(function (r) {
        if (r.getAttribute('Id') === ridAlvo) alvoPath = r.getAttribute('Target');
      });
    }
    if (!alvoPath) throw new Error('caminho da aba nao encontrado');
    alvoPath = alvoPath.replace(/^[.]?[\/]+/, '');
    if (alvoPath.indexOf('xl/') !== 0) alvoPath = 'xl/' + alvoPath;

    var compartilhadas = [];
    var ss = doc('xl/sharedStrings.xml');
    if (ss) {
      tagsXml(ss, 'si').forEach(function (si) {
        var partes = tagsXml(si, 't').map(textoDe);
        compartilhadas.push(partes.join(''));
      });
    }

    var sh = doc(alvoPath);
    if (!sh) throw new Error('aba de dados nao encontrada no zip');

    var linhasBrutas = [];
    tagsXml(sh, 'row').forEach(function (row) {
      var mapa = {};
      tagsXml(row, 'c').forEach(function (c) {
        var ref = c.getAttribute('r') || '';
        var m = ref.match(/[A-Z]+/);
        if (!m) return;
        var col = m[0];
        var t = c.getAttribute('t') || '';
        var valor = '';
        if (t === 'inlineStr') {
          valor = tagsXml(c, 't').map(textoDe).join('');
        } else {
          var vNo = tagsXml(c, 'v')[0];
          var vTxt = textoDe(vNo);
          if (t === 's') valor = compartilhadas[parseInt(vTxt, 10)] || '';
          else valor = vTxt;
        }
        mapa[col] = valor;
      });
      linhasBrutas.push(mapa);
    });
    if (linhasBrutas.length < 2) throw new Error('planilha sem linhas de dados');

    // header -> letra da coluna
    var cab = linhasBrutas[0];
    var colDe = {};
    Object.keys(cab).forEach(function (col) {
      colDe[String(cab[col]).trim().toLowerCase()] = col;
    });
    var precisa = ['sku', 'idproduto', 'marketplace', 'vinculado', 'preco', 'precopromocional', 'categoria'];
    for (var i = 0; i < precisa.length; i++) {
      if (!colDe[precisa[i]]) throw new Error('coluna "' + precisa[i] + '" nao encontrada no cabecalho');
    }

    var saida = [];
    for (var r = 1; r < linhasBrutas.length; r++) {
      var lm = linhasBrutas[r];
      var idp = String(lm[colDe.idproduto] || '').trim();
      if (!idp) continue;
      saida.push({
        sku: String(lm[colDe.sku] || '').trim(),
        prod: String(lm[colDe.produto] || '').trim(),
        idp: idp,
        mk: String(lm[colDe.marketplace] || '').trim(),
        vinc: String(lm[colDe.vinculado] || '').trim(),
        preco: numeroDePlanilha(lm[colDe.preco]),
        promo: numeroDePlanilha(lm[colDe.precopromocional]),
        cat: String(lm[colDe.categoria] || '').trim()
      });
    }
    return saida;
  }

  /* ---- robo de preenchimento ---- */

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
      if (pararPedido) throw new Error('interrompido');
      if (!aindaNaListagem()) throw new Error('a pagina saiu da listagem de produtos - volte para Produtos e rode novamente');
      var alvo = candidatos[tent % candidatos.length];
      try { alvo.click(); } catch (e) {}
      tent++;
      try {
        await esperarPor(function () {
          if (!painelDoProdutoCerto('')) return null; // estrutura do painel presente
          return (ultimoVinculoAberto.id === String(idp) && ultimoVinculoAberto.t >= marcaClique) ? true : null;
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
      if (ultimoSalvamento.t >= marca) return true;
      if (!document.querySelector('#produto_loja_container')) return true; // fechou = tambem salvo
      return null;
    }, 30000, 'confirmacao do salvamento');
    await espera(1000);
  }

  function confirmarRobo(mensagem) {
    return new Promise(function (res) {
      var caixa = document.createElement('div');
      caixa.style.cssText = 'background:#123b1f;border:1px solid #2ea043;border-radius:6px;padding:8px;font-size:12px;display:flex;flex-direction:column;gap:6px;';
      var texto = document.createElement('div');
      texto.textContent = mensagem;
      var botoes = document.createElement('div');
      botoes.style.cssText = 'display:flex;gap:6px;';
      var btnSim = document.createElement('button');
      btnSim.textContent = '\uD83E\uDD16 Iniciar robo';
      btnSim.style.cssText = 'flex:1;cursor:pointer;border:0;border-radius:5px;padding:7px;background:#2ea043;color:#fff;font-weight:bold;';
      var btnNao = document.createElement('button');
      btnNao.textContent = 'Cancelar';
      btnNao.style.cssText = 'flex:1;cursor:pointer;border:0;border-radius:5px;padding:7px;background:#e5534b;color:#fff;font-weight:bold;';
      function fechar(v) { caixa.remove(); res(v); }
      btnSim.addEventListener('click', function () { fechar(true); });
      btnNao.addEventListener('click', function () { fechar(false); });
      botoes.appendChild(btnSim);
      botoes.appendChild(btnNao);
      caixa.appendChild(texto);
      caixa.appendChild(botoes);
      logEl.parentNode.insertBefore(caixa, logEl);   /* 2.1.55: com o log dentro do corpo que rola (2.1.36), o painel.insertBefore dava erro e o robo da planilha nem perguntava */
    });
  }

  async function rodarRoboPreenchimento(plano) {
    rodando = true;   /* Codex #1823: marcado JA — os 400 ms do hook deixavam outra operacao comecar por cima */
    pingarHook();
    await espera(400);
    if (!hookAtivo) {
      pingarHook();
      await espera(600);
    }
    if (!hookAtivo) {
      log('ERRO: page-hook.js nao detectado. A esteira agora tem 3 ARQUIVOS - adicione o page-hook.js na pasta, recarregue a extensao e de F5.', 'erro');
      /* Codex #238 r3 (P1): o return vazio virava {falhas:0} no caller — que anunciava
         gravado e SINCRONIZAVA preco de quem nunca gravou. Abortar e falha TOTAL. */
      rodando = false;
      return { ok: 0, falhas: plano.reduce(function (s, p) { return s + p.itens.length; }, 0), skusFalhos: plano.map(function (p) { return p.sku; }) };
    }
    pararPedido = false;
    atualizarBotoes();
    var okT = 0, falhaT = 0;
    var _skusFalhosR = [];
    log('=== ROBO DE PREENCHIMENTO: ' + plano.length + ' produto(s) ===');
    for (var i = 0; i < plano.length; i++) {
      if (pararPedido) {
        /* Codex #238 r2 (P1): parar no meio saia com placar limpo e o caller sincronizava o
           plano INTEIRO como se tudo tivesse gravado — o restante agora conta como falha. */
        log('Robo interrompido pelo usuario — ' + (plano.length - i) + ' produto(s) restantes NAO gravados.', 'aviso');
        for (var iR = i; iR < plano.length; iR++) { falhaT += plano[iR].itens.length; _skusFalhosR.push(plano[iR].sku); }
        break;
      }
      var p = plano[i];
      atualizarPill('\uD83E\uDD16 ' + (i + 1) + '/' + plano.length + ' ' + p.sku);
      log('-> ' + p.sku + ' (' + p.itens.map(function (it) { return it.mk; }).join(', ') + ')');
      try {
        await abrirPainelProduto(p.idp, p.sku, p.nome);
        var mapa = mapearLojasPainel();
        for (var k = 0; k < p.itens.length; k++) {
          if (pararPedido) throw new Error('interrompido');
          await preencherLojaNoPainel(p.itens[k], mapa);
          await espera(350);
        }
        await salvarPainelProduto();
        // verificacao pos-salvar: o vinculo realmente existe agora?
        var d = await buscarVinculos(p.idp);
        var vincs = (d && d.vinculosLojas) || [];
        var _falhouVerif = false;   /* Codex #238 r2 (P1): a verificacao incrementava falhaT
           sem por o SKU na lista — e o caller filtra a sincronizacao PELA LISTA, entao o
           produto nao confirmado era sincronizado mesmo assim. */
        p.itens.forEach(function (it) {
          var v = null;
          for (var m = 0; m < vincs.length; m++) {
            if (String(vincs[m].idLoja) === it.idLoja) { v = vincs[m]; break; }
          }
          var pLido = v ? precoNum(v.preco) : null;
          var acao = it.atualizacao ? 'atualizado' : 'vinculado';
          if (v && vinculoReal(v) && pLido != null && Math.abs(pLido - it.preco) < 0.011) {
            var _prLido = precoNum(v.precoPromocional);
            /* Codex #238 r3 (P1): promo criada/alterada tambem precisa confirmar — o Bling
               reter outra promo contava como sucesso e sincronizava o valor errado. */
            if (it.promo != null && (_prLido == null || Math.abs(_prLido - it.promo) >= 0.011)) {
              falhaT++; _falhouVerif = true;
              log('   [FALHOU] ' + p.sku + ' x ' + it.mk + ' - promo nao confirmou (Bling mostra ' + (_prLido == null ? 'vazio' : brPreco(_prLido)) + ', esperado ' + brPreco(it.promo) + ')', 'erro');
            } else if (it.promoLimpar && _prLido != null) {
              falhaT++; _falhouVerif = true;
              log('   [FALHOU] ' + p.sku + ' x ' + it.mk + ' - a promocao NAO limpou (Bling ainda mostra ' + brPreco(_prLido) + ')', 'erro');
            } else {
              okT++;
              log('   [OK] ' + p.sku + ' x ' + it.mk + ' ' + acao + ' (' + brPreco(it.preco) + ')', 'ok');
            }
          } else if (v && vinculoReal(v)) {
            falhaT++; _falhouVerif = true;
            log('   [FALHOU] ' + p.sku + ' x ' + it.mk + ' - preco nao confirmou (Bling mostra ' + (pLido == null ? '?' : brPreco(pLido)) + ')', 'erro');
          } else {
            falhaT++; _falhouVerif = true;
            log('   [FALHOU] ' + p.sku + ' x ' + it.mk + ' - vinculo nao confirmado apos salvar', 'erro');
          }
        });
        if (_falhouVerif && _skusFalhosR.indexOf(p.sku) < 0) _skusFalhosR.push(p.sku);
      } catch (e) {
        falhaT += p.itens.length;
        _skusFalhosR.push(p.sku);
        log('   [FALHA] ' + p.sku + ': ' + (e && e.message || e), 'erro');
        try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch (e2) {}
        await espera(900);
        if (/interrompido/.test(String(e))) {
          /* Codex #238 r3 (P1): abortar NO MEIO do item saia marcando so o atual — os
             restantes ficavam fora de skusFalhos e sincronizavam sem ter gravado. */
          for (var iR2 = i + 1; iR2 < plano.length; iR2++) { falhaT += plano[iR2].itens.length; _skusFalhosR.push(plano[iR2].sku); }
          break;
        }
        if (/saiu da listagem/.test(String(e))) {
          /* Codex #238 r4 (P1): o irmao gemeo do abort por Stop — sair da listagem tambem
             precisa marcar os produtos restantes, senao eles sincronizam sem ter gravado. */
          for (var iR3 = i + 1; iR3 < plano.length; iR3++) { falhaT += plano[iR3].itens.length; _skusFalhosR.push(plano[iR3].sku); }
          log('Robo abortado: a pagina mudou. Volte para a listagem de Produtos. ' + (plano.length - i - 1) + ' produto(s) restantes NAO gravados.', 'erro');
          break;
        }
      }
      await espera(800);
    }
    log('=== ROBO FIM: ' + okT + ' vinculado(s), ' + falhaT + ' falha(s) ===', falhaT ? 'aviso' : 'ok');
    atualizarPill(falhaT ? '\u26A0 Robo: ' + okT + ' ok, ' + falhaT + ' falha' : '\u2713 Robo: tudo ok');
    rodando = false;
    atualizarBotoes();
    /* Codex #238 (P1): o caller precisa saber O QUE gravou — devolve o placar e os produtos
       que FALHARAM, pra nao anunciar "tudo gravado" nem sincronizar preco de quem nao gravou. */
    return { ok: okT, falhas: falhaT, skusFalhos: _skusFalhosR.slice() };
  }

  async function processarPlanilhaSubida(arquivo) {
    if (rodando || ocupado) return;
    ocupado = true;
    try {
      log('Lendo planilha "' + arquivo.name + '"...');
      var buf = await arquivo.arrayBuffer();
      var linhas = await lerPlanilhaXlsx(buf);
      log('Planilha lida: ' + linhas.length + ' linha(s).');

      var candidatos = [];
      var meioPreenchidas = [];
      var limpandoPromo = 0;
      linhas.forEach(function (l) {
        var temP = l.preco != null;
        var temPr = l.promo != null;
        if (temP && temPr) candidatos.push(l);
        /* ACERTO (Codex #238 r4): preço preenchido e promoção VAZIA é intenção legítima —
           "este SKU não tem mais promoção". Antes a linha era descartada e a promo velha
           ficava viva no marketplace. Agora vira promoLimpar, o mecanismo do #238. */
        else if (temP && !temPr) { l.promoLimpar = true; candidatos.push(l); limpandoPromo++; }
        else if (temPr && !temP) meioPreenchidas.push(l.sku + ' x ' + l.mk + ': faltou Preco (promoção sozinha não é aplicada)');
        // os 2 em branco: ignorada em silencio (nao mexe no marketplace)
      });
      if (limpandoPromo) log('   ' + limpandoPromo + ' linha(s) com PrecoPromocional vazio = LIMPAR a promoção nesses marketplaces.', 'aviso');
      meioPreenchidas.forEach(function (m) { log('   \u26A0 ' + m + ' (linha ignorada - arrume e suba de novo)', 'aviso'); });
      if (!candidatos.length) {
        log('Nenhuma linha com os 2 precos preenchidos. Nada a fazer.', 'aviso');
        ocupado = false;
        return;
      }

      var idLojaPorMk = {};
      (cacheLojas || []).forEach(function (l) {
        idLojaPorMk[l.texto.toLowerCase()] = String(l.valor || '').split(';')[0];
      });

      var problemas = [];
      var porProduto = {};
      var ordem = [];
      candidatos.forEach(function (l) {
        var idLoja = idLojaPorMk[String(l.mk || '').toLowerCase()];
        if (!idLoja) { problemas.push(l.sku + ' x ' + l.mk + ': marketplace desconhecido nesta conta'); return; }
        if (!porProduto[l.idp]) { porProduto[l.idp] = { idp: l.idp, sku: l.sku, nome: l.prod || '', itens: [] }; ordem.push(l.idp); }
        porProduto[l.idp].itens.push({ mk: l.mk, idLoja: idLoja, preco: l.preco, promo: l.promo, promoLimpar: !!l.promoLimpar, catNome: l.cat || '', catId: '' });   /* ACERTO: sem isto o promoLimpar da planilha morria aqui */
      });
      var plano = ordem.map(function (id) { return porProduto[id]; });

      var semMudanca = 0;
      log('Validando com o Bling (' + plano.length + ' produto(s))...');
      atualizarPill('\uD83D\uDD0D Validando planilha...');
      var dados = await mapaComLimite(plano, 3, function (p) { return buscarVinculos(p.idp); });

      dados.forEach(function (d, i) {
        var p = plano[i];
        var vincs = (d && d.vinculosLojas) || [];
        var arv = {};
        var marcada = {};
        ((d && d.vinculosCategoriasLojas) || []).forEach(function (item) {
          var lista = Array.isArray(item) ? item
            : (item && typeof item === 'object' ? Object.keys(item).map(function (k) { return item[k]; }) : []);
          lista.forEach(function (c) {
            if (!c || typeof c !== 'object') return;
            var il = String(c.idLoja == null ? '' : c.idLoja);
            if (!arv[il]) arv[il] = {};
            if (c.descricao) arv[il][String(c.descricao).trim().toLowerCase()] = String(c.idCategoria);
            var mm = c.idCategoriaProdutoLoja;
            if (mm && String(mm) !== '0' && c.descricao) marcada[il] = String(c.descricao).trim().toLowerCase();
          });
        });
        p.itens = p.itens.filter(function (it) {
          var v = null;
          for (var m = 0; m < vincs.length; m++) {
            if (String(vincs[m].idLoja) === it.idLoja) { v = vincs[m]; break; }
          }
          if (it.catNome) {
            var idCat = (arv[it.idLoja] || {})[it.catNome.trim().toLowerCase()];
            if (!idCat) { problemas.push(p.sku + ' x ' + it.mk + ': categoria "' + it.catNome + '" nao existe nessa loja (pulado)'); return false; }
            it.catId = idCat;
          }
          var jaVinc = v && vinculoReal(v);
          if (jaVinc) {
            var pAtual = precoNum(v.preco);
            var prAtual = precoNum(v.precoPromocional);
            /* Codex #269 (P1 do meu próprio fix): linha SEM promoção na planilha só vira
               promoLimpar se o Bling TEM promoção hoje. Senão, TODA linha sem promo (a
               maioria de uma planilha gerada) viraria gravação inútil no marketplace. */
            if (it.promoLimpar && prAtual == null) it.promoLimpar = false;
            var mesmoPreco = pAtual != null && Math.abs(pAtual - it.preco) < 0.011 &&
              (it.promoLimpar ? false
                : (it.promo == null ? prAtual == null
                   : (prAtual != null && Math.abs(prAtual - it.promo) < 0.011)));
            var mesmaCat = !it.catNome || marcada[it.idLoja] === it.catNome.trim().toLowerCase();
            if (mesmoPreco && mesmaCat) { semMudanca++; return false; }
            it.atualizacao = true;
          }
          return true;
        });
      });
      plano = plano.filter(function (p) { return p.itens.length; });

      problemas.forEach(function (m) { log('   \u26A0 ' + m, 'aviso'); });
      if (semMudanca) log(semMudanca + ' linha(s) identicas ao Bling (sem mudanca) ignoradas.');
      var totalItens = 0;
      plano.forEach(function (p) { totalItens += p.itens.length; });
      if (!totalItens) {
        log('Nada restou para preencher apos a validacao.', 'aviso');
        ocupado = false;
        atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
        return;
      }
      var novos = 0, atualiz = 0;
      plano.forEach(function (p) { p.itens.forEach(function (it) { if (it.atualizacao) atualiz++; else novos++; }); });
      log('Validado: ' + novos + ' vinculo(s) novo(s) + ' + atualiz + ' atualizacao(oes) de preco/categoria.', 'ok');
      var okUser = await confirmarRobo('Preencher/atualizar ' + totalItens + ' vinculo(s) em ' + plano.length + ' produto(s)? O robo abre cada produto, preenche e salva. Os produtos precisam estar visiveis na listagem atual.');
      ocupado = false;
      if (!okUser) {
        log('Cancelado por voce.', 'aviso');
        atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
        return;
      }
      await rodarRoboPreenchimento(plano);
    } catch (e) {
      ocupado = false;
      log('Erro ao processar planilha: ' + (e && e.message || e), 'erro');
      atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
    }
  }

  /* o quadro dos vinculos (o desenho e os textos: ct-esteira-vinculos.js) */
  function mostrarMatriz(check, exportando) {
    if (!matrizEl || check.falhou) return;
    esteiraDesenharVinculos(matrizEl, check, {
      exportando: exportando,
      fechar: function () { matrizEl.style.display = 'none'; },
      planilha: function () { exportarPlanilha(check); },
      marcarSoComVinculo: function () {
        var comVinculo = {};
        Object.keys(check.porMarketplace || {}).forEach(function (nomeMk) { if (check.porMarketplace[nomeMk].tem > 0) comVinculo[nomeMk] = true; });
        var marcados = [];
        listaEl.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
          cb.checked = !!comVinculo[cb.dataset.texto];
          if (cb.checked) marcados.push(cb.dataset.texto);
        });
        salvarEscolhas();
        log('Pre-selecao ajustada para os com vinculo (' + marcados.length + '): ' + marcados.join(', '), 'ok');
      }
    });
  }
  /* 2.1.58: o quadro acompanha a rodada (o que a pessoa fechou nao abre de novo). `como`: 'indo' ou o resultado do marketplace */
  function andouNaMatriz(check, nome, como) {
    if (!check || check.falhou) return;
    check.andou = check.andou || {};
    if (nome) check.andou[nome] = como === 'indo' ? 'indo' : esteiraResultadoPorSku(como);
    if (matrizEl && matrizEl.style.display !== 'none') mostrarMatriz(check, true);
  }
  function avisarSemCategoria(check, lojas) {
    lojas.forEach(function (nome) { var skus = esteiraSemCategoria(check, nome); if (skus.length) log(esteiraAvisoSemCategoria(nome, skus), 'aviso'); });
  }

  async function conferirVinculos() {
    if (rodando || ocupado) return;
    var marcadas = (cacheLojas || []).map(function (l) { return l.texto; });
    if (!marcadas.length) { log('Lista de marketplaces vazia. Clique em "Ler marketplaces do Bling" primeiro.', 'aviso'); return; }
    if (contarSelecionados() === 0) { log('Selecione os SKUs na listagem primeiro.', 'aviso'); return; }
    log('Conferindo vinculos em TODOS os ' + marcadas.length + ' marketplaces...');
    ocupado = true;
    try {
      var check = await preChecarVinculos(marcadas);
      if (!check.falhou) {
        mostrarMatriz(check, false);
        marcadas.forEach(function (nomeMk) {
          var info = check.porMarketplace[nomeMk];
          var tipo = info.tem === info.total ? 'ok' : (info.tem === 0 ? 'erro' : 'aviso');
          var tag = info.tem === info.total ? '[OK] ' : (info.tem === 0 ? '[SEM VINCULO] ' : '[PARCIAL] ');
          log(tag + nomeMk + ' - ' + info.tem + '/' + info.total + ' SKU(s) com vinculo', tipo);
        });
        avisarSemCategoria(check, marcadas);
      }
    } catch (e) {
      log('Conferencia interrompida.', 'aviso');
    }
    ocupado = false;
    atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
  }

  /* ---------------- nucleo da esteira ---------------- */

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

  async function exportarPara(nomeLoja) {
    var item = { marketplace: nomeLoja, status: '?', sucesso: 0, erro: 0, detalhe: '', inicio: Date.now() };

    var btn = document.querySelector(SEL_BTN_ABRIR);
    if (!btn) throw new Error('Botao de exportar multiloja sumiu da tela.');
    btn.click();
    var selLojas = await esperarPor(function () {
      var s = document.querySelector(SEL_LOJAS);
      return (s && visivel(s) && s.options.length > 1) ? s : null;
    }, TIMEOUT_MODAL_MS, 'janela de exportacao abrir');

    var valorLoja = resolverLojaNoSelect(selLojas, nomeLoja);
    if (!valorLoja) {
      fecharDialogoDoSelect();
      throw new Error('Marketplace "' + nomeLoja + '" nao existe no dropdown desta empresa.');
    }
    setSelect(selLojas, valorLoja);
    await espera(400);

    var selDep = document.querySelector(SEL_DEPOSITO);
    var valorDep = resolverDeposito(selDep);
    if (selDep && valorDep) {
      setSelect(selDep, valorDep);
      await espera(300);
    } else {
      /* Codex #238 r2 (P1): a rodada e apresentada como "deposito Geral" — seguir com o
         deposito default do Bling exportaria ESTOQUE DE OUTRO DEPOSITO em silencio. */
      throw new Error('Deposito "Geral" nao encontrado no modal — exportacao abortada pra nao usar o deposito errado.');
    }

    var dlg = dialogoVisivelContendo(SEL_LOJAS);
    var btnExp = botaoNoDialogo(dlg, 'exportar produtos');
    if (!btnExp) throw new Error('Botao "Exportar produtos" nao encontrado no modal.');
    log('-> ' + nomeLoja + '... aguardando resultado');
    btnExp.click();

    var resultadoDlg = await esperarPor(function () {
      var d1 = dialogoVisivelComTexto(RX_SUCESSO);
      if (d1 && d1.querySelector('.ActionProgress')) return d1;
      var d2 = dialogoVisivelComTexto(RX_PARCIAL);
      if (d2) return d2;
      var d3 = dialogoVisivelComTexto(RX_ERRO_GERAL);
      if (d3) return d3;
      return null;
    }, TIMEOUT_RESULTADO_MS, 'resultado da exportacao ' + nomeLoja).catch(function (e) { e.saiu = true; throw e; });   /* 2.1.60: o pedido ja foi pro Bling, e ele pode seguir exportando */

    var acordeons = resultadoDlg.querySelectorAll('.bling-accordion');
    for (var i = 0; i < acordeons.length; i++) {
      if (/detalhes/i.test(txt(acordeons[i]))) {
        try { acordeons[i].click(); } catch (e) {}
      }
    }
    await espera(300);
    var textoResultado = txt(resultadoDlg);

    if (RX_ERRO_GERAL.test(textoResultado)) {
      item.status = 'ERRO';
      item.erro = 1;
    } else {
      var mS = textoResultado.match(RX_N_SUCESSO);
      var mE = textoResultado.match(RX_N_ERRO);
      item.sucesso = mS ? parseInt(mS[1], 10) : 0;
      item.erro = mE ? parseInt(mE[1], 10) : 0;
      item.status = item.erro > 0 ? (item.sucesso > 0 ? 'PARCIAL' : 'ERRO') : 'OK';
    }
    item.detalhe = textoResultado.slice(0, 2000);
    item.detalheLimpo = limparDetalhe(textoResultado).slice(0, 800);
    item.itensErro = (item.status === 'OK') ? [] : extrairItensErro(resultadoDlg, textoResultado, produtosRun);
    item.duracaoSeg = Math.round((Date.now() - item.inicio) / 1000);

    var btnOk = botaoNoDialogo(resultadoDlg, 'ok');
    if (btnOk) btnOk.click();
    await espera(600);

    return item;
  }

  function produtosDaRodada() {
    return idsProdutosSelecionados().map(function (id) { var pr = produtosRun.filter(function (x) { return String(x.id) === String(id); })[0]; return { id: id, rotulo: (pr && pr.rotulo) || 'produto ' + id }; });
  }
  function pedirAoServidor(msg) { return new Promise(function (ok) { chrome.runtime.sendMessage(msg, function (x) { void chrome.runtime.lastError; ok(x || null); }); }); }

  async function rodarEsteira() {
    if (rodando) return;
    var marcadas = lojasEscolhidas();
    if (!marcadas.length) {
      log('Nenhum marketplace pre-selecionado. Marque na lista abaixo.', 'aviso');
      configBox.style.display = 'flex';
      return;
    }
    var qtdSku = contarSelecionados();
    if (qtdSku === 0) {
      log('ATENCAO: nenhum produto selecionado na listagem. Marque os SKUs primeiro.', 'aviso');
      return;
    }

    rodando = true;
    pararPedido = false;
    resultados = [];
    atualizarBotoes();

    // ---- PRE-CHECAGEM DE VINCULOS ----
    var check;
    try {
      check = await preChecarVinculos(marcadas);
    } catch (e) {
      log('Pre-checagem interrompida.', 'aviso');
      rodando = false;
      atualizarBotoes();
      atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
      return;
    }
    produtosRun = check.falhou ? [] : check.produtos;
    if (!check.falhou) {
      mostrarMatriz(check, true);
      var manter = [];
      marcadas.forEach(function (nome) {
        var info = check.porMarketplace[nome];
        if (!info) { manter.push(nome); return; }
        if (info.tem === 0) {
          log('[PULADO] ' + nome + ' - nenhum dos ' + info.total + ' SKU(s) tem vinculo multiloja.', 'erro');
          resultados.push({ marketplace: nome, status: 'PULADO', detalhe: 'Nenhum SKU com vinculo multiloja.' });
        } else {
          if (info.tem < info.total) {
            log('[AJUSTE] ' + nome + ': ' + info.idsFaltando.length + ' SKU(s) sem vinculo serao desmarcados so nessa exportacao:', 'aviso');
            info.faltando.forEach(function (n) { log('   - ' + n, 'detalhe'); });
          } else {
            log('[OK] ' + nome + ' - vinculo em ' + info.tem + '/' + info.total + ' SKU(s).', 'ok');
          }
          manter.push(nome);
        }
      });
      if (!manter.length) {
        log('Nada para exportar: nenhum marketplace com vinculo. Confira na matriz acima quem falta e vincule no multiloja.', 'erro');
        rodando = false;
        atualizarBotoes();
        atualizarPill('\u26A0 Sem vinculos');
        return;
      }
      marcadas = manter;
      avisarSemCategoria(check, marcadas);
    }

    log('=== Iniciando: ' + qtdSku + ' SKU(s) x ' + marcadas.length + ' marketplace(s), deposito Geral ===');

    var idsOriginais = idsProdutosSelecionados();

    for (var i = 0; i < marcadas.length; i++) {
      if (pararPedido) { log('Esteira interrompida pelo usuario.', 'aviso'); break; }
      /* 2.1.60: antes de CADA loja: SKU que esta com 9 fotos (o TikTok desta rodada, da anterior ou de outra aba) sairia assim */
      var presas = await esteiraFotosPresas({ produtos: produtosDaRodada(), pedir: function (ids) { return pedirAoServidor({ tipo: 'TB_FOTOS_TIKTOK', acao: 'conferir', ids: ids }); } });
      if (presas) { log('Parei antes de ' + marcadas.slice(i).join(', ') + ': ' + presas + ' ainda est\u00e1 s\u00f3 com 9 fotos no Bling, da exporta\u00e7\u00e3o pro TikTok. As fotos voltam sozinhas em at\u00e9 30 minutos; exporte essas lojas depois.', 'erro'); break; }
      var nome = marcadas[i];
      atualizarPill('\u23F3 ' + (i + 1) + '/' + marcadas.length + ' ' + nome);
      var idsDesmarcar = (!check.falhou && check.porMarketplace[nome]) ? check.porMarketplace[nome].idsFaltando : [];
      var skusEnviados = check.falhou ? [] : check.produtos.filter(function (p) { return p.tem[nome]; }).map(function (p) { return p.rotulo; });
      andouNaMatriz(check, nome, 'indo');
      try {
        if (idsDesmarcar.length) {
          alternarSelecao(idsDesmarcar, false);
          await espera(600);
          log('   (' + nome + ': exportando ' + contarSelecionados() + ' SKU(s) vinculados)');
        }
        /* 2.1.60: o TikTok só aceita 9 fotos (ct-esteira-fotos-tiktok.js); nas outras lojas, exporta direto */
        var r = await esteiraComNoveFotos({ loja: nome, log: log, parou: function () { return pararPedido; }, exportar: function () { return exportarPara(nome); },
          produtos: produtosDaRodada(),
          espera: espera,
          pedir: function (acao, id, dono) { return pedirAoServidor({ tipo: 'TB_FOTOS_TIKTOK', acao: acao, id: String(id), dono: dono }); } });
        r.skusEnviados = skusEnviados;
        andouNaMatriz(check, nome, r);
        resultados.push(r);
        if (r.status === 'OK') {
          log('[OK] ' + r.marketplace + ' - ' + r.sucesso + ' sucesso (' + r.duracaoSeg + 's)', 'ok');
        } else {
          var rotulo = r.status === 'PARCIAL' ? '[PARCIAL]' : '[ERRO]';
          log(rotulo + ' ' + r.marketplace + ' - ' + r.sucesso + ' sucesso, ' + r.erro + ' erro (' + r.duracaoSeg + 's)', 'erro');
          var itensR = r.itensErro || [];
          if (itensR.length) {
            itensR.forEach(function (it) {
              log('     \u2716 ' + it.sku + ': ' + it.motivo, 'detalhe');
            });
          } else if (r.detalheLimpo) {
            log('     ' + r.detalheLimpo, 'detalhe');
          }
          var dica = esteiraDicaDaRecusa(itensR.map(function (it) { return it.motivo; }).join(' ') + ' ' + (r.detalheLimpo || ''));
          if (dica) log('     \uD83D\uDC49 ' + dica, 'aviso');
        }
      } catch (e) {
        var msg = String(e && e.message || e);
        resultados.push({ marketplace: nome, status: 'FALHA', detalhe: msg });
        andouNaMatriz(check, nome, { status: 'FALHA', detalhe: msg, skusEnviados: skusEnviados });
        log('[FALHA] ' + nome + ' - ' + msg, 'erro');
        try {
          fecharDialogoDoSelect();
          var dlgErro = dialogoVisivelComTexto(/./);
          var ok = botaoNoDialogo(dlgErro, 'ok');
          if (ok) ok.click();
        } catch (e2) {}
        if (/interrompido/.test(msg)) {
          alternarSelecao(idsDesmarcar, true);
          break;
        }
      }
      if (idsDesmarcar.length) {
        alternarSelecao(idsDesmarcar, true);
        await espera(400);
      }
      await espera(PAUSA_ENTRE_MS);
    }

    alternarSelecao(idsOriginais, true);

    rodando = false;
    atualizarBotoes();
    check.acabou = true;
    andouNaMatriz(check);
    resumoFinal();
  }

  function listaCurta(arr, max) {
    arr = arr || [];
    max = max || 10;
    if (!arr.length) return '';
    if (arr.length <= max) return arr.join(', ');
    return arr.slice(0, max).join(', ') + ' +' + (arr.length - max);
  }

  function resumoFinal() {
    var ok = 0, parcial = 0, erro = 0, pulado = 0;
    resultados.forEach(function (r) {
      if (r.status === 'OK') ok++;
      else if (r.status === 'PARCIAL') parcial++;
      else if (r.status === 'PULADO') pulado++;
      else erro++;
    });

    log('');
    log('========== RESUMO FINAL ==========');
    resultados.forEach(function (r) {
      if (r.status === 'OK') {
        var lista = listaCurta(r.skusEnviados);
        log('\u2714 ' + r.marketplace + ' \u2014 ' + r.sucesso + ' SKU(s) exportado(s) com sucesso' + (lista ? ': ' + lista : ''), 'ok');
      } else if (r.status === 'PULADO') {
        log('\u2298 ' + r.marketplace + ' \u2014 pulado (nenhum SKU com vinculo multiloja)', 'aviso');
      } else if (r.status === 'FALHA') {
        log('\u2716 ' + r.marketplace + ' \u2014 falha da esteira: ' + String(r.detalhe || '').slice(0, 140), 'erro');
      } else {
        var tipo = r.status === 'PARCIAL' ? 'aviso' : 'erro';
        var icone = r.status === 'PARCIAL' ? '\u26A0' : '\u2716';
        log(icone + ' ' + r.marketplace + ' \u2014 ' + r.sucesso + ' com sucesso, ' + r.erro + ' com erro:', tipo);
        var itens = r.itensErro || [];
        if (itens.length) {
          itens.forEach(function (it) {
            log('     \u2716 ' + it.sku + ': ' + it.motivo, 'detalhe');
          });
          if (r.sucesso > 0 && (r.skusEnviados || []).length) {
            var comErro = {};
            itens.forEach(function (it) { comErro[it.sku] = true; });
            var okSkus = r.skusEnviados.filter(function (s) { return !comErro[s]; });
            if (okSkus.length) log('     \u2714 com sucesso: ' + listaCurta(okSkus), 'ok');
          }
        } else if (r.detalheLimpo) {
          log('     ' + r.detalheLimpo, 'detalhe');
        }
        if (r.detalhe) {
          log('     texto completo: ' + r.detalhe, 'bruto');
        }
      }
    });
    log('==================================');
    log('Totais: ' + ok + ' ok \u00b7 ' + parcial + ' parcial \u00b7 ' + erro + ' com erro \u00b7 ' + pulado + ' pulado(s)', erro + parcial > 0 ? 'aviso' : 'ok');
    atualizarPill(erro + parcial > 0 ? '\u26A0 Esteira: ' + ok + ' ok, ' + (erro + parcial) + ' com erro' : '\u2713 Esteira: tudo ok');
  }

  function baixarRelatorio() {
    var pacote = {
      versao: VERSAO,
      geradoEm: new Date().toISOString(),
      url: location.href,
      resultados: resultados
    };
    var blob = new Blob([JSON.stringify(pacote, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'esteira-relatorio-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  /* ---------------- interface ---------------- */

  var pill, painel, listaEl, logEl, btnIniciar, btnParar, contadorSkuEl, resumoEl, configBox, matrizEl;

  /* 2.1.55 (o dono, 28/12/2026: "cada acção q eu executo, o log vai lá embaixão e não consigo ler... o ideal é sempre vir aparecendo por cima"): os avisos moram no alto
     do quadro, fora do que rola, e o mais novo entra em cima. O detalhe de um aviso ('detalhe', 'bruto') vem logo embaixo do dele, na ordem em que foi escrito.
     Quem rolou pra ler os antigos nao e puxado de volta. */
  var ultimoAviso = null;
  function log(m, tipo) {
    if (!logEl) return;
    var linha = document.createElement('div');
    linha.textContent = m;
    if (tipo === 'erro') linha.style.color = '#ff7b72';
    else if (tipo === 'aviso') linha.style.color = '#f0b429';
    else if (tipo === 'ok') linha.style.color = '#7ee787';
    else if (tipo === 'detalhe') { linha.style.color = '#ffa657'; linha.style.paddingLeft = '8px'; }
    else if (tipo === 'bruto') { linha.style.color = '#9da5b0'; linha.style.paddingLeft = '8px'; }
    var noAlto = logEl.scrollTop < 8, doMesmo = (tipo === 'detalhe' || tipo === 'bruto') && ultimoAviso && ultimoAviso.parentNode === logEl;
    logEl.insertBefore(linha, doMesmo ? ultimoAviso.nextSibling : logEl.firstChild);
    ultimoAviso = linha;
    if (noAlto) logEl.scrollTop = 0;
  }

  function lojasEscolhidas() {
    var out = [];
    if (!listaEl) return out;
    listaEl.querySelectorAll('input[type="checkbox"]:checked').forEach(function (c) {
      out.push(c.dataset.texto);
    });
    return out;
  }

  function atualizarResumo() {
    if (!resumoEl) return;
    var nomes = lojasEscolhidas();
    resumoEl.textContent = nomes.length
      ? 'Pre-selecionados (' + nomes.length + '): ' + nomes.join(', ')
      : 'Nenhum marketplace escolhido - marque na lista abaixo';
    resumoEl.style.color = nomes.length ? '#7ee787' : '#f0b429';
  }

  function marcarTodos(v) {
    if (!listaEl) return;
    listaEl.querySelectorAll('input[type="checkbox"]').forEach(function (cb) { cb.checked = v; });
    salvarEscolhas();
  }

  function salvarEscolhas() {
    chrome.storage.local.set({ esteira_marketplaces: lojasEscolhidas() });
    atualizarResumo();
  }

  function renderizarLista() {
    if (!listaEl) return;
    chrome.storage.local.get(['esteira_marketplaces'], function (r) {
      var marcadosAntes = (r && r.esteira_marketplaces) || [];
      listaEl.innerHTML = '';
      var lojasVisiveis = cacheLojas || [];
      if (!lojasVisiveis.length) {
        listaEl.textContent = 'Lista vazia. Selecione 1 SKU na listagem e clique em "Ler marketplaces".';
        atualizarResumo();
        return;
      }
      lojasVisiveis.forEach(function (l) {
        var linha = document.createElement('label');
        linha.style.cssText = 'display:flex;gap:7px;align-items:center;cursor:pointer;font-size:12px;padding:2px 0;';
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.dataset.texto = l.texto;
        cb.checked = marcadosAntes.indexOf(l.texto) !== -1;
        cb.addEventListener('change', salvarEscolhas);
        var sp = document.createElement('span');
        sp.textContent = l.texto;
        linha.appendChild(cb);
        linha.appendChild(sp);
        listaEl.appendChild(linha);
      });
      atualizarResumo();
    });
  }

  function atualizarPill(texto) {
    if (pill) pill.textContent = texto || '\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs';
  }

  function abrirPainel() {
    if (painel) painel.style.display = 'flex';
    if (pill) pill.style.display = 'none';
  }

  function minimizarPainel() {
    if (painel) painel.style.display = 'none';
    if (pill) pill.style.display = 'block';
    if (!rodando) atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
  }

  function montarInterface() {
    /* 29/08 canário de módulos: prova de vida deste módulo. */
    try { if (window.tbSinalDeVida) window.tbSinalDeVida('esteira'); } catch (e) {}

    if (document.getElementById('esteiraPill')) return;

    // barras de rolagem visiveis no painel escuro
    if (!document.getElementById('esteiraScrollCss')) {
      var css = document.createElement('style');
      css.id = 'esteiraScrollCss';
      css.textContent = [
        '#esteiraPainel ::-webkit-scrollbar{width:10px;height:10px;}',
        '#esteiraPainel ::-webkit-scrollbar-track{background:#0d1117;border-radius:5px;}',
        '#esteiraPainel ::-webkit-scrollbar-thumb{background:#4a4a5e;border-radius:5px;}',
        '#esteiraPainel ::-webkit-scrollbar-thumb:hover{background:#6a6a7e;}',
        '#esteiraPainel *{scrollbar-color:#4a4a5e #0d1117;scrollbar-width:auto;overscroll-behavior:contain;}'
      ].join('');
      (document.head || document.documentElement).appendChild(css);
    }

    // ---- botao flutuante (estado recolhido) ----
    pill = document.createElement('button');
    pill.id = 'esteiraPill';
    pill.textContent = '\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs';
    pill.title = 'Abrir a Esteira de exportacao multiloja (' + VERSAO + ') - arraste para mover';
    pill.style.cssText = [
      'position:fixed', 'bottom:14px', 'left:14px', 'z-index:2147483647',
      'background:#1e1e2e', 'color:#fff', 'border:1px solid #3a3a4e', 'border-radius:20px',
      'padding:8px 14px', 'font:bold 12px Arial,sans-serif', 'cursor:pointer',
      'box-shadow:0 4px 14px rgba(0,0,0,.35)'
    ].join(';');
    tornarArrastavel(pill, pill, 'esteira_pos_pill', function () { abrirPainel(); });
    (document.body || document.documentElement).appendChild(pill);

    // ---- painel completo ----
    painel = document.createElement('div');
    painel.id = 'esteiraPainel';
    painel.style.cssText = [
      'position:fixed', 'bottom:14px', 'left:14px', 'z-index:2147483647',
      'background:#1e1e2e', 'color:#fff', 'padding:12px 14px', 'border-radius:10px',
      'font:13px/1.4 Arial,sans-serif', 'box-shadow:0 4px 18px rgba(0,0,0,.45)',
      'display:none', 'flex-direction:column', 'gap:8px', 'width:420px',
      'overflow:hidden', 'max-width:98vw', 'max-height:98vh'
    ].join(';');

    var cabecalho = document.createElement('div');
    cabecalho.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:0 0 auto;';   /* 2.1.36: quadro estreito quebra a linha dos botoes, nao os esconde */
    var titulo = document.createElement('div');
    titulo.textContent = '\u2261 Esteira Bling \u00b7 ' + VERSAO;
    titulo.title = 'Segure e arraste para mover';
    titulo.style.cssText = 'flex:1 1 120px;font-weight:bold;opacity:.85;font-size:12px;cursor:move;user-select:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    tornarArrastavel(titulo, null, 'esteira_pos', null);
    var btnMin = document.createElement('button');
    btnMin.textContent = '\u2014';
    btnMin.title = 'Minimizar (a esteira continua rodando)';
    btnMin.style.cssText = 'cursor:pointer;border:0;border-radius:5px;background:#30363d;color:#fff;padding:2px 10px;font-weight:bold;';
    btnMin.addEventListener('click', minimizarPainel);
    var btnRelTopo = document.createElement('button');
    btnRelTopo.textContent = 'Resultado JSON';
    btnRelTopo.title = 'Baixa o resultado integral da ultima esteira em arquivo JSON';
    btnRelTopo.style.cssText = 'cursor:pointer;border:0;border-radius:5px;background:#30363d;color:#fff;padding:2px 8px;font-size:10px;';
    btnRelTopo.addEventListener('click', baixarRelatorio);
    /* Toolbox 2.1.35 — 📖 Ajuda: as instrucoes e a conferencia da tela do Bling (ct-esteira-ajuda.js; o dono: "cria um botao nele com
       Instrucoes tb, pq se precisar de Ajuda, da pra dar um confere") */
    var btnAjuda = document.createElement('button');
    btnAjuda.textContent = '\uD83D\uDCD6 Ajuda';
    btnAjuda.title = 'Instrucoes da Esteira e a conferencia da tela do Bling (o Bling mudou?)';
    btnAjuda.style.cssText = 'cursor:pointer;border:0;border-radius:5px;background:#30363d;color:#fff;padding:2px 8px;font-size:10px;';
    btnAjuda.addEventListener('click', function () {
      if (typeof window.esteiraAjudaAbrir !== 'function') { log('A ajuda da Esteira nao carregou — recarregue a pagina do Bling.', 'aviso'); return; }
      window.esteiraAjudaAbrir({ versao: VERSAO, empresa: _empresaDaToolbox, hookAtivo: function () { return hookAtivo; } });
    });
    cabecalho.appendChild(titulo);
    cabecalho.appendChild(btnAjuda);
    cabecalho.appendChild(btnRelTopo);
    cabecalho.appendChild(btnMin);

    contadorSkuEl = document.createElement('div');
    contadorSkuEl.style.cssText = 'font-size:12px;opacity:.85;';

    resumoEl = document.createElement('div');
    resumoEl.style.cssText = 'font-size:12px;color:#7ee787;min-height:15px;';

    var linhaAcao = document.createElement('div');
    linhaAcao.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
    btnIniciar = document.createElement('button');
    btnIniciar.textContent = '\u25B6 EXPORTAR MARKETPLACES';
    btnIniciar.style.cssText = 'flex:1;cursor:pointer;border:0;border-radius:6px;padding:11px;font-weight:bold;font-size:14px;background:#2ea043;color:#fff;';
    btnIniciar.addEventListener('click', rodarEsteira);
    btnParar = document.createElement('button');
    btnParar.textContent = '\u25A0 PARAR';
    btnParar.title = 'Trava a esteira: interrompe a espera atual e nao exporta os proximos';
    btnParar.style.cssText = 'cursor:pointer;border:0;border-radius:6px;padding:11px;font-weight:bold;font-size:14px;background:#5a2b28;color:#caa;opacity:.5;';
    btnParar.disabled = true;
    btnParar.addEventListener('click', function () {
      if (!rodando) return;
      pararPedido = true;
      log('PARAR acionado: travando a esteira (o export ja enviado ao Bling nao tem como desfazer).', 'aviso');
    });
    linhaAcao.appendChild(btnIniciar);
    linhaAcao.appendChild(btnParar);

    configBox = document.createElement('div');
    configBox.style.cssText = 'display:flex;flex-direction:column;gap:6px;';

    listaEl = document.createElement('div');
    listaEl.style.cssText = 'display:flex;flex-direction:column;gap:2px;max-height:200px;overflow:auto;background:#161622;border-radius:6px;padding:8px;';

    var linhaMarcar = document.createElement('div');
    linhaMarcar.style.cssText = 'display:flex;gap:6px;';
    var btnTodos = document.createElement('button');
    btnTodos.textContent = '\u2611 Marcar todos';
    btnTodos.style.cssText = 'flex:1;cursor:pointer;border:0;border-radius:6px;padding:5px;background:#30363d;color:#fff;font-size:11px;';
    btnTodos.addEventListener('click', function () { marcarTodos(true); });
    var btnNenhum = document.createElement('button');
    btnNenhum.textContent = '\u2610 Desmarcar todos';
    btnNenhum.style.cssText = 'flex:1;cursor:pointer;border:0;border-radius:6px;padding:5px;background:#30363d;color:#fff;font-size:11px;';
    btnNenhum.addEventListener('click', function () { marcarTodos(false); });
    linhaMarcar.appendChild(btnTodos);
    linhaMarcar.appendChild(btnNenhum);

    var btnLer = document.createElement('button');
    btnLer.textContent = '\u21BB Ler marketplaces do Bling';
    btnLer.title = 'Abre e fecha a janela de exportacao para atualizar a lista (precisa de 1 SKU selecionado)';
    btnLer.style.cssText = 'cursor:pointer;border:0;border-radius:6px;padding:6px;background:#1f6feb;color:#fff;font-size:11px;';
    btnLer.addEventListener('click', lerMarketplacesDoBling);
    configBox.appendChild(linhaMarcar);
    configBox.appendChild(listaEl);
    configBox.appendChild(btnLer);

    var linhaBtns2 = document.createElement('div');
    linhaBtns2.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
    var btnConferir = document.createElement('button');
    btnConferir.textContent = '\uD83D\uDD0D Conferir v\u00ednculos';
    btnConferir.title = 'Checa quais SKUs selecionados tem vinculo em cada marketplace, SEM exportar nada';
    btnConferir.style.cssText = 'flex:1;cursor:pointer;border:0;border-radius:6px;padding:6px;background:#6e40c9;color:#fff;font-size:11px;';
    btnConferir.addEventListener('click', conferirVinculos);
    linhaBtns2.appendChild(btnConferir);

    var linhaBtns3 = document.createElement('div');
    linhaBtns3.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
    var btnPlanPre = document.createElement('button');
    btnPlanPre.textContent = '\u2B07 Planilha preenchimento';
    btnPlanPre.title = 'Baixa planilha SKU x marketplace com Preco/Promocional/Categoria para preencher os vinculos que faltam';
    btnPlanPre.style.cssText = 'flex:1;cursor:pointer;border:0;border-radius:6px;padding:6px;background:#1f6feb;color:#fff;font-size:11px;';
    btnPlanPre.addEventListener('click', baixarPlanilhaPreenchimento);
    linhaBtns3.appendChild(btnPlanPre);

    var inputArquivo = document.createElement('input');
    inputArquivo.type = 'file';
    inputArquivo.accept = '.xlsx';
    inputArquivo.style.display = 'none';
    inputArquivo.addEventListener('change', function () {
      var f = inputArquivo.files && inputArquivo.files[0];
      inputArquivo.value = '';
      if (f) processarPlanilhaSubida(f);
    });

    var btnSubir = document.createElement('button');
    btnSubir.textContent = '\u2B06 Subir planilha preenchida';
    btnSubir.title = 'Le a planilha preenchida (.xlsx), valida e o robo preenche os vinculos no Bling';
    btnSubir.style.cssText = 'flex:1;cursor:pointer;border:0;border-radius:6px;padding:6px;background:#d29922;color:#1e1e2e;font-weight:bold;font-size:11px;';
    btnSubir.addEventListener('click', function () {
      if (rodando || ocupado) return;
      inputArquivo.click();
    });
    linhaBtns3.appendChild(btnSubir);
    painel.appendChild(inputArquivo);

    var linhaBtns4 = document.createElement('div');
    linhaBtns4.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
    var btnGrade = document.createElement('button');
    btnGrade.textContent = '\uD83D\uDCCA GRADE DE PRE\u00c7OS';
    btnGrade.title = 'Abre em outra aba a grade dos SKUs marcados: custo, preco e margem de cada marketplace';
    btnGrade.style.cssText = 'width:100%;cursor:pointer;border:0;border-radius:6px;padding:10px;background:#fb8c00;color:#14100a;font-weight:bold;font-size:14px;';
    btnGrade.addEventListener('click', abrirGrade);
    /* 2.1.40 (o dono: "dá mais destaque … pro botão da GRADE DE PREÇOS, muda a cor … sobe ele … tira o (beta)"): no alto, sozinho na linha */

    var btnSyncPreco = document.createElement('button');
    btnSyncPreco.textContent = '\uD83D\uDD04 Sincronizar pre\u00e7os';
    btnSyncPreco.title = 'Empurra os precos JA salvos no Bling para os marketplaces ticados (dos SKUs selecionados). Nao reexporta imagens/atributos.';
    btnSyncPreco.style.cssText = 'flex:1 1 auto;cursor:pointer;border:0;border-radius:6px;padding:8px 4px;background:#1f6feb;color:#fff;font-weight:bold;font-size:11px;';
    btnSyncPreco.addEventListener('click', sincronizarPrecosSelecionados);
    linhaBtns4.appendChild(btnSyncPreco);
    var btnSyncEstoque = document.createElement('button');
    btnSyncEstoque.textContent = '\uD83D\uDCE6 Sincronizar estoque';
    btnSyncEstoque.title = 'Manda o estoque que esta no Bling (deposito Geral) dos SKUs selecionados para os marketplaces ticados.';
    btnSyncEstoque.style.cssText = btnSyncPreco.style.cssText;
    btnSyncEstoque.addEventListener('click', sincronizarEstoqueSelecionados);
    linhaBtns4.appendChild(btnSyncEstoque);
    var btnFotosML = document.createElement('button');
    btnFotosML.id = 'esteiraFotosML';
    btnFotosML.textContent = '\uD83D\uDCF7 Fotos pro ML';
    btnFotosML.title = 'Troca as fotos de todos os an\u00fancios do Mercado Livre dos SKUs marcados pelas que est\u00e3o no Bling. Pre\u00e7o, t\u00edtulo e descri\u00e7\u00e3o n\u00e3o mudam. Mostra a lista antes de mandar.';
    btnFotosML.style.cssText = btnSyncPreco.style.cssText;
    btnFotosML.addEventListener('click', mandarFotosML);
    linhaBtns4.appendChild(btnFotosML);

    logEl = document.createElement('div');
    logEl.id = 'esteiraAvisos';
    /* 2.1.58 (o dono, 28/12: "toda essa area ai embaixo totalmente desperdicada, e em cima os logs esmagado ... se eu to esticando ela, essa parte dos logs possa ficar maior"):
       os avisos ficam com TODA a sobra do quadro. Faltou lugar: quem encolhe primeiro e o corpo dos botoes (que rola), ate sobrar 45% pra ele */
    logEl.style.cssText = 'flex:1 1 110px;min-height:44px;box-sizing:border-box;font:11px/1.6 Consolas,monospace;background:#0d1117;border-radius:6px;padding:8px;overflow:auto;white-space:pre-wrap;word-break:break-word;';

    /* Toolbox 2.1.36 (Angelica, 23/12: "precisa deixar encolher mais ... qdo diminui, some parte do text, dos botoes da esteira"):
       o cabecalho fica; TODO o resto mora num corpo que ROLA. Antes o quadro cortava (overflow:hidden) o que nao cabia e os
       botoes eram esmagados pelo flex — cada peca agora guarda o tamanho dela (flex-shrink:0) e a barra de rolar aparece. */
    var corpo = document.createElement('div');
    corpo.id = 'esteiraCorpo';
    corpo.style.cssText = 'flex:0 1000 auto;min-height:max(0px,min(45%,100% - 104px));overflow:auto;display:flex;flex-direction:column;gap:8px;padding-right:2px;';
    painel.appendChild(cabecalho);
    matrizEl = document.createElement('div');
    matrizEl.style.cssText = 'display:none;background:#161622;border-radius:6px;padding:6px;';
    [contadorSkuEl, btnGrade, resumoEl, linhaAcao, configBox, linhaBtns2, linhaBtns3, linhaBtns4, matrizEl].forEach(function (el) {
      el.style.flexShrink = '0';
      corpo.appendChild(el);
    });
    painel.appendChild(logEl);   /* 2.1.55: logo abaixo do titulo, sempre a vista */
    painel.appendChild(corpo);
    criarAlcasResize();
    // rolagem do mouse sobre o painel NUNCA vaza para a pagina do Bling
    painel.addEventListener('wheel', function (e) {
      var alvo = e.target;
      var rolavel = null;
      while (alvo && alvo !== painel) {
        if (alvo.scrollHeight > alvo.clientHeight + 2 || alvo.scrollWidth > alvo.clientWidth + 2) { rolavel = alvo; break; }
        alvo = alvo.parentElement;
      }
      if (!rolavel) e.preventDefault();
      e.stopPropagation();
    }, { passive: false });

    (document.body || document.documentElement).appendChild(painel);
    restaurarPosicoes();
    observarTamanho();

    setInterval(function () {
      if (contadorSkuEl) contadorSkuEl.textContent = 'SKUs selecionados na listagem: ' + contarSelecionados();
    }, 1000);
  }

  function atualizarBotoes() {
    if (!btnIniciar) return;
    btnIniciar.disabled = rodando;
    btnIniciar.style.opacity = rodando ? '.5' : '1';
    btnIniciar.style.cursor = rodando ? 'default' : 'pointer';
    btnParar.disabled = !rodando;
    btnParar.style.opacity = rodando ? '1' : '.5';
    btnParar.style.background = rodando ? '#e5534b' : '#5a2b28';
    btnParar.style.color = rodando ? '#fff' : '#caa';
    btnParar.style.cursor = rodando ? 'pointer' : 'default';
  }

  /* ---- arrastar (pill e painel) ---- */

  function aplicarPosicao(el, left, top) {
    var maxLeft = Math.max(0, window.innerWidth - el.offsetWidth - 4);
    var maxTop = Math.max(0, window.innerHeight - el.offsetHeight - 4);
    left = Math.min(Math.max(0, left), maxLeft);
    top = Math.min(Math.max(0, top), maxTop);
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  }

  function restaurarPosicoes() {
    chrome.storage.local.get(['esteira_pos', 'esteira_pos_pill', 'esteira_tam'], function (r) {
      if (!r) return;
      if (r.esteira_tam && typeof r.esteira_tam.w === 'number') {
        /* 2.1.36: o tamanho guardado num monitor grande nao pode abrir maior que a janela de hoje */
        var _tam = (typeof window.esteiraCaberNaJanela === 'function') ? window.esteiraCaberNaJanela(r.esteira_tam.w, r.esteira_tam.h, window.innerWidth, window.innerHeight) : r.esteira_tam;
        painel.style.width = _tam.w + 'px';
        painel.style.height = _tam.h + 'px';
      }
      if (r.esteira_pos && typeof r.esteira_pos.left === 'number') {
        aplicarPosicao(painel, r.esteira_pos.left, r.esteira_pos.top);
      }
      if (r.esteira_pos_pill && typeof r.esteira_pos_pill.left === 'number') {
        aplicarPosicao(pill, r.esteira_pos_pill.left, r.esteira_pos_pill.top);
      }
    });
  }

  var timerTam = null;
  function observarTamanho() {
    if (typeof ResizeObserver === 'undefined') return;
    var ro = new ResizeObserver(function () {
      if (painel.style.display === 'none') return;
      if (timerTam) clearTimeout(timerTam);
      timerTam = setTimeout(function () {
        var rect = painel.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          chrome.storage.local.set({ esteira_tam: { w: Math.round(rect.width), h: Math.round(rect.height) } });
        }
      }, 500);
    });
    ro.observe(painel);
  }

  /* ---- redimensionar por qualquer borda/canto ---- */

  /* 2.1.36: o minimo vem do ct-esteira-tela.js (220x110 — antes 320x340: nao encolhia o bastante e tapava a lista do Bling) */
  var MIN_W = (window.ESTEIRA_PAINEL_MIN && window.ESTEIRA_PAINEL_MIN.w) || 220, MIN_H = (window.ESTEIRA_PAINEL_MIN && window.ESTEIRA_PAINEL_MIN.h) || 110;

  function criarAlcasResize() {
    var alcas = {
      n:  { css: 'top:0;left:12px;right:12px;height:7px;cursor:ns-resize;' },
      s:  { css: 'bottom:0;left:12px;right:12px;height:7px;cursor:ns-resize;' },
      e:  { css: 'right:0;top:12px;bottom:12px;width:7px;cursor:ew-resize;' },
      w:  { css: 'left:0;top:12px;bottom:12px;width:7px;cursor:ew-resize;' },
      ne: { css: 'top:0;right:0;width:14px;height:14px;cursor:nesw-resize;' },
      nw: { css: 'top:0;left:0;width:14px;height:14px;cursor:nwse-resize;' },
      se: { css: 'bottom:0;right:0;width:14px;height:14px;cursor:nwse-resize;' },
      sw: { css: 'bottom:0;left:0;width:14px;height:14px;cursor:nesw-resize;' }
    };
    Object.keys(alcas).forEach(function (dir) {
      var a = document.createElement('div');
      a.style.cssText = 'position:absolute;z-index:5;' + alcas[dir].css;
      a.addEventListener('mousedown', function (e) { iniciarResize(e, dir); });
      painel.appendChild(a);
    });
  }

  var rz = null; // estado do resize em andamento

  function iniciarResize(e, dir) {
    var rect = painel.getBoundingClientRect();
    // fixa a posicao em left/top antes de mexer
    painel.style.left = rect.left + 'px';
    painel.style.top = rect.top + 'px';
    painel.style.right = 'auto';
    painel.style.bottom = 'auto';
    rz = { dir: dir, x: e.clientX, y: e.clientY, left: rect.left, top: rect.top, w: rect.width, h: rect.height };
    e.preventDefault();
    e.stopPropagation();
  }

  document.addEventListener('mousemove', function (e) {
    if (!rz) return;
    var dx = e.clientX - rz.x;
    var dy = e.clientY - rz.y;
    var maxW = Math.round(window.innerWidth * 0.98);
    var maxH = Math.round(window.innerHeight * 0.98);
    var w = rz.w, h = rz.h, l = rz.left, t = rz.top;

    if (rz.dir.indexOf('e') !== -1) w = rz.w + dx;
    if (rz.dir.indexOf('s') !== -1) h = rz.h + dy;
    if (rz.dir.indexOf('w') !== -1) { w = rz.w - dx; }
    if (rz.dir.indexOf('n') !== -1) { h = rz.h - dy; }

    w = Math.min(Math.max(MIN_W, w), maxW);
    h = Math.min(Math.max(MIN_H, h), maxH);

    // bordas oeste/norte movem a janela junto (ancoradas no lado oposto)
    if (rz.dir.indexOf('w') !== -1) l = rz.left + rz.w - w;
    if (rz.dir.indexOf('n') !== -1) t = rz.top + rz.h - h;
    l = Math.max(0, l);
    t = Math.max(0, t);

    painel.style.width = w + 'px';
    painel.style.height = h + 'px';
    painel.style.left = l + 'px';
    painel.style.top = t + 'px';
  }, true);

  document.addEventListener('mouseup', function () {
    if (!rz) return;
    rz = null;
    var rect = painel.getBoundingClientRect();
    chrome.storage.local.set({
      esteira_tam: { w: Math.round(rect.width), h: Math.round(rect.height) },
      esteira_pos: { left: Math.round(rect.left), top: Math.round(rect.top) }
    });
  }, true);

  // alca: onde clica pra arrastar; alvo: o que se move (null = painel); aoClicarSemArrastar: acao de clique
  function tornarArrastavel(alca, alvo, chavePos, aoClicarSemArrastar) {
    var arrastando = false, moveu = false, offX = 0, offY = 0;
    function elemento() { return alvo || painel; }
    alca.addEventListener('mousedown', function (e) {
      arrastando = true;
      moveu = false;
      var rect = elemento().getBoundingClientRect();
      offX = e.clientX - rect.left;
      offY = e.clientY - rect.top;
      e.preventDefault();
    });
    document.addEventListener('mousemove', function (e) {
      if (!arrastando) return;
      moveu = true;
      aplicarPosicao(elemento(), e.clientX - offX, e.clientY - offY);
    }, true);
    document.addEventListener('mouseup', function () {
      if (!arrastando) return;
      arrastando = false;
      if (moveu) {
        var rect = elemento().getBoundingClientRect();
        var obj = {};
        obj[chavePos] = { left: rect.left, top: rect.top };
        chrome.storage.local.set(obj);
      } else if (aoClicarSemArrastar) {
        aoClicarSemArrastar();
      }
    }, true);
  }

  /* ---------------- init ---------------- */

  /* ================= ESTEIRA GRADE (Fase A) =================
     Tela cheia sobreposta ao Bling. Le em massa preco/promocional/
     categoria/vinculo (obterVinculoProdutosMultilojas). Custo: simples
     via cache; kit sob demanda (readonly). Fase A e READ-ONLY.
     ========================================================= */

  var gradeOverlay = null;
  var gradeDados = [];        // [{idp, sku, nome, kit, custo, custoFonte, p:{mk:{preco,promo,cat,vinc}}}]
  var GRADE_MK = [];          // nomes de marketplaces exibidos na grade
  var GRADE_MK_TODOS = [];    // todos os marketplaces disponiveis (menos ML/MercadoShops)
  var gradeMkOcultos = {};    // {mkNome: true} marketplaces desligados pelo usuario
  var gradeCats = {};         // {mk: [{id, nome}]} arvore de categorias por marketplace
  var gradeOrigemRi = null;   // linha definida como origem da copia (clique na linha)
  var gradeMarcados = {};     // {ri: true} linhas marcadas com checkbox (destinos/alvo do reajuste)
  var gradeMkAlvo = {};       // {mk: true} marketplaces alvo das acoes; vazio = todos
  var gradeSnapshot = null;   // copia dos dados originais (para desfazer)
  var gradeModoOrigem = false; // true quando o usuario ativou "definir origem"
  var gradeBaseIgualar = {};  // {ri: mk} ultima celula focada em cada linha (base do igualar)
  var gradeFotos = {};        // {idProduto: endereco da miniatura que o Bling mostra na lista} (2.1.36)
  var gradeLojaML = null;     // {texto, idLoja} a loja do Mercado Livre no Bling (coluna de simulacao, 2.1.40)
  var gradePill = null;       // o botao que traz de volta a grade recolhida (2.1.36)

  var RX_MK_FORA_GRADE = /mercado\s*shops|^\s*mlivre\s*$|mercado\s*livre/i; // ML e MercadoShops: gestao de anuncios a parte (fase futura)

  function fmtBRL(n) {
    return n == null ? '—' : 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtNum(n) {
    return n == null ? '' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /* 2.1.54 — O CUSTO NAO FICA MAIS GUARDADO NO NAVEGADOR (o dono, 28/12/2026, com o K50G a R$ 12,70 na coluna depois de corrigido pra R$ 63,30 no Bling:
     "o esteira ta calculando com erro o preco dos sku, esses q sao composicoes"). Ficava 24 horas, o botao dizia "Todos os custos ja carregados" e nao
     relia, e o piso do Salvar comparava com o custo velho (o lucro ja lia o de agora). Agora a grade le do Bling ao abrir e a cada clique no botao. */
  try { chrome.storage.local.remove('esteira_custo_cache'); } catch (e) { /* sobra do disco: nao e mais lida */ }

  var _gradeGen = 0;   /* ACERTO (Codex #238 r2): fechar e reabrir a grade com requests em voo
     misturava o carregamento antigo com o novo. Cada abertura tem seu token; resposta de
     geração vencida é descartada. */
  /* 2.1.40 (o dono: "abrir uma NOVA aba pra abrir essa grade") — o botao abre a grade em outra aba (ct-esteira-aba.js) e a lista
     fica onde esta. Navegador que barra a aba nova: abre aqui mesmo, como antes. */
  var _aba = null, _tokenDaAba = (typeof esteiraTokenDaAba === 'function') ? esteiraTokenDaAba(location.search) : '';
  function aba() { if (!_aba && typeof esteiraAbaDoNavegador === 'function') _aba = esteiraAbaDoNavegador(); return _aba; }
  function pedirAoFundoDaAba(acao) { try { chrome.runtime.sendMessage({ tipo: 'TB_ESTEIRA_ABA', acao: acao }, function () { void chrome.runtime.lastError; }); } catch (e) { /* sem o fundo: a pessoa troca de aba */ } }
  function abrirGrade() {
    if (rodando || ocupado) { log('Aguarde a operacao atual terminar para abrir a grade.', 'aviso'); return; }
    var ids = idsProdutosSelecionados();
    if (!ids.length) { log('Selecione os SKUs na listagem antes de abrir a grade.', 'aviso'); return; }
    if (!(cacheLojas || []).length) { log('Clique em "Ler marketplaces do Bling" antes de abrir a grade.', 'aviso'); return; }
    /* 2.1.36: a grade pode estar RECOLHIDA (pra ver a lista do Bling). Com alteracao nao salva, abrir de novo so a traz de
       volta — montar outra por cima jogaria o trabalho fora sem avisar. */
    if (gradeOverlay && gradeTemAlteracao) {
      gradeRecolher(false);
      gradeAviso('Esta grade tem alteracoes NAO salvas: salve ou use "cancelar tudo" antes de abrir outra.');
      minimizarPainel();
      return;
    }
    var fotos = {};
    /* a foto de cada produto e a miniatura que o Bling ja mostra na lista (ct-esteira-tela.js) — lida agora, antes da grade */
    ids.forEach(function (id) { try { fotos[String(id)] = (typeof window.esteiraFotoDaLinha === 'function') ? window.esteiraFotoDaLinha(document, id) : ''; } catch (e) { fotos[String(id)] = ''; } });
    if (aba()) {
      var token = aba().novoToken();
      aba().guardar(token, ids, fotos, cacheLojas).catch(function (e) { log('Nao consegui passar os produtos pra aba da grade (' + (e && e.message || e) + '). Feche o navegador, abra de novo e repita.', 'erro'); });
      var nova = null;
      try { nova = window.open(esteiraUrlDaGrade(location.origin, token), '_blank'); } catch (e) { nova = null; }
      if (nova) {
        aba().atender(token, conferirPlanoDaAba, function (plano, modo) { pedirAoFundoDaAba('frente'); return executarPlanoDaGrade(plano, modo); });
        log('Grade aberta em outra aba com ' + ids.length + ' SKU(s). Deixe esta aba aberta: e nela que a grade salva.', 'ok');
        minimizarPainel();
        return;
      }
      log('O navegador barrou a aba nova: abri a grade aqui mesmo. Libere pop-ups do bling.com.br pra ela abrir separada.', 'aviso');
    }
    montarGrade(ids, fotos);
  }

  /* a aba da LISTA confere o plano que a aba da grade mandou: '' = pode salvar; texto = por que nao */
  function conferirPlanoDaAba(plano) {
    if (rodando || ocupado) return 'a aba da lista esta com outra operacao da Esteira em andamento. Espere terminar e salve de novo';
    var fora = plano.filter(function (p) { return !document.getElementById(String(p.idp)); }).map(function (p) { return p.sku || p.idp; });
    return fora.length ? 'a aba da lista nao esta mais mostrando ' + fora.slice(0, 5).join(', ') + (fora.length > 5 ? ' e outros' : '') + '. Volte ela pra pagina/filtro em que estes SKUs aparecem e salve de novo' : '';
  }

  /* a aba da GRADE: le os produtos do token e monta. */
  async function montarGradeDaAba() {
    document.title = '\uD83D\uDCCA Grade de precos';
    window.addEventListener('beforeunload', function (e) { if (gradeTemAlteracao) { e.preventDefault(); e.returnValue = ''; } });
    var d = null;
    try { d = await aba().ler(_tokenDaAba); } catch (e) { d = null; }
    if (d && d.lojas.length && !(cacheLojas || []).length) cacheLojas = d.lojas;   /* 2.1.44: as lojas vem junto da lista, sem depender do disco do navegador */
    if ((!d || !d.ids.length || !(cacheLojas || []).length) && typeof abrirPainel === 'function') abrirPainel();   /* o motivo aparece no quadro */
    if (!d || !d.ids.length) { log('Esta aba da grade venceu. Volte na lista de produtos, marque os SKUs e abra a grade de novo.', 'erro'); return; }
    if (!(cacheLojas || []).length) { log('Clique em "Ler marketplaces do Bling" na aba da lista e abra a grade de novo.', 'aviso'); return; }
    montarGrade(d.ids, d.fotos);
  }

  async function montarGrade(ids, fotos) {
    var _meuGen = ++_gradeGen;
    gradeTemAlteracao = false;   /* grade nova nasce sem alteracao (a marca da grade anterior, ja salva, nao vale pra esta) */
    gradeFotos = fotos || {};
    _categorias = null;
    gradeLojaML = (typeof esteiraLojaML === 'function') ? esteiraLojaML(cacheLojas) : null;   /* 2.1.40: a coluna do ML (simulacao) */
    _cadastros = {}; _filaDaMargem = null;   /* grade nova: custo e lucro de agora */
    gradeAbertas = {};

    GRADE_MK_TODOS = esteiraOrdemDasLojas(cacheLojas.filter(function (l) { return !RX_MK_FORA_GRADE.test(l.texto); }).map(function (l) { return l.texto; }));
    gradeMkOcultos = await lerMkOcultos();
    /* Codex #269 r3: a chamada ANTIGA podia retomar aqui depois da nova, resetar a seleção
       e trocar o overlay já renderizado — deixando um "carregando" eterno na tela. */
    if (_meuGen !== _gradeGen) return;
    gradeOrigemRi = null;
    gradeMarcados = {};
    gradeMkAlvo = {};
    gradeBaseIgualar = {};
    aplicarMkVisiveis();
    montarOverlayGrade();
    /* 2.1.36 (Angelica: "quando abrir a grade de precos minimizar a esteira ... me economiza 1 clique") */
    minimizarPainel();
    if (_tokenDaAba && pill) pill.style.display = 'none';   /* 2.1.40: na aba da grade a Esteira nao tem o que exportar */
    gradeStatus('Lendo precos, categorias e vinculos de ' + ids.length + ' SKU(s)...');

    try {
      if (_meuGen !== _gradeGen) return;   // outra abertura começou: esta carga não vale mais
      var dados = await mapaComLimite(ids, 4, function (id) { return buscarVinculos(id); });

      // arvore de categorias por marketplace (para os dropdowns)
      if (_meuGen !== _gradeGen) return;   /* Codex #269 r2: gradeCats era LIMPO e reconstruído
         antes da minha checagem — a grade antiga terminando por último deixava a nova com
         categorias erradas. Checa antes de tocar em qualquer estado compartilhado. */
      gradeCats = {};
      var arvorePorIdLoja = {};
      dados.forEach(function (d) {
        ((d && d.vinculosCategoriasLojas) || []).forEach(function (item) {
          var lista = Array.isArray(item) ? item : (item && typeof item === 'object' ? Object.keys(item).map(function (kk) { return item[kk]; }) : []);
          lista.forEach(function (cc) {
            if (!cc || typeof cc !== 'object') return;
            var il = String(cc.idLoja == null ? '' : cc.idLoja);
            if (!cc.descricao) return;
            if (!arvorePorIdLoja[il]) arvorePorIdLoja[il] = {};
            arvorePorIdLoja[il][String(cc.idCategoria)] = cc.descricao;
          });
        });
      });
      GRADE_MK.forEach(function (mkNome) {
        var loja = null;
        for (var j = 0; j < cacheLojas.length; j++) { if (cacheLojas[j].texto === mkNome) { loja = cacheLojas[j]; break; } }
        var idLoja = loja ? String(loja.valor || '').split(';')[0] : '';
        var arv = arvorePorIdLoja[idLoja];
        if (!arv) return;
        var listaCat = Object.keys(arv).map(function (idc) { return { id: idc, nome: arv[idc] }; });
        listaCat.sort(function (a, b) { return a.nome.localeCompare(b.nome); });
        if (listaCat.length) gradeCats[mkNome] = listaCat;
      });
      if (gradeLojaML && arvorePorIdLoja[gradeLojaML.idLoja]) gradeCats[gradeLojaML.texto] = Object.keys(arvorePorIdLoja[gradeLojaML.idLoja]).map(function (idc) { return { id: idc, nome: arvorePorIdLoja[gradeLojaML.idLoja][idc] }; }).sort(function (a, b) { return a.nome.localeCompare(b.nome); });

      /* Codex #269 (P1 do meu fix): checar a geração UMA vez no início não bastava — as
         leituras são await e a grade A podia terminar DEPOIS da B, sobrescrevendo
         gradeDados/gradeCats e pintando os produtos antigos no overlay novo. Recheca aqui,
         imediatamente antes de escrever o estado compartilhado. */
      if (_meuGen !== _gradeGen) return;
      gradeDados = ids.map(function (id, i) {
        var d = dados[i] || {};
        var vincs = d.vinculosLojas || [];
        var nome = d.nomeProduto || ('produto ' + id);
        var sku = '';
        var isKit = false;
        for (var k = 0; k < vincs.length; k++) {
          if (vincs[k].sku && !sku) sku = vincs[k].sku;
          if (String(vincs[k].formato || '').toUpperCase() === 'E') isKit = true;
        }
        // categoria marcada por idLoja
        var marc = {}, marcML = {};   /* 2.1.39: marcML = o código da categoria no ML da categoria marcada (pra margem sem anúncio) */
        ((d && d.vinculosCategoriasLojas) || []).forEach(function (item) {
          var lista = Array.isArray(item) ? item : (item && typeof item === 'object' ? Object.keys(item).map(function (kk) { return item[kk]; }) : []);
          lista.forEach(function (c) {
            if (!c || typeof c !== 'object') return;
            var il = String(c.idLoja == null ? '' : c.idLoja);
            if (c.idCategoriaProdutoLoja && String(c.idCategoriaProdutoLoja) !== '0' && c.descricao) { marc[il] = c.descricao; marcML[il] = typeof esteiraCategoriaMLDoVinculo === 'function' ? esteiraCategoriaMLDoVinculo(c) : ''; }
          });
        });
        var pmap = {};
        GRADE_MK.forEach(function (mkNome) {
          var loja = null;
          for (var j = 0; j < cacheLojas.length; j++) { if (cacheLojas[j].texto === mkNome) { loja = cacheLojas[j]; break; } }
          var idLoja = loja ? String(loja.valor || '').split(';')[0] : '';
          var v = null;
          for (var m = 0; m < vincs.length; m++) { if (String(vincs[m].idLoja) === idLoja) { v = vincs[m]; break; } }
          var vinc = v && vinculoReal(v);
          pmap[mkNome] = {
            vinc: !!vinc,
            preco: vinc ? precoNum(v.preco) : null,
            promo: vinc ? precoNum(v.precoPromocional) : null,
            cat: marc[idLoja] || '',
            catML: marcML[idLoja] || ''
          };
        });
        var vML = gradeLojaML ? vincs.filter(function (x) { return String(x.idLoja) === gradeLojaML.idLoja && vinculoReal(x); })[0] : null;
        return {
          idp: String(id), sku: sku, nome: nome, kit: isKit, foto: gradeFotos[String(id)] || '',
          custo: null, custoFonte: null, custoMotivo: '', custoLendo: true,   /* le do Bling logo abaixo, sempre */
          p: pmap,
          ml: gradeLojaML ? esteiraPorAnunciosML(esteiraDadosML(vML, marc[gradeLojaML.idLoja], marcML[gradeLojaML.idLoja], precoNum), esteiraAnunciosML(vML, precoNum), gradeLojaML.idLoja) : null   /* 2.1.40: FORA do p; 2.1.61: o tipo que tem anuncio vai pro Mercado Livre ao salvar (ct-esteira-ml-preco.js), o que nao tem so simula */
        };
      });

      renderGrade();
      gradeSnapshot = JSON.parse(JSON.stringify(gradeDados)); // para desfazer
      gradeStatus('');
      carregarCustosGrade();   // o custo de agora, direto do Bling (API v3)
    } catch (e) {
      gradeStatus('Erro ao ler dados: ' + (e && e.message || e));
    }
  }

  function lerMkOcultos() {
    return new Promise(function (res) {
      chrome.storage.local.get(['esteira_grade_mk_ocultos'], function (r) {
        if (r && r.esteira_grade_mk_ocultos) { res(r.esteira_grade_mk_ocultos); }
        else { res({ 'OLIST': true }); } // padrao inicial: OLIST desligado
      });
    });
  }
  function salvarMkOcultos() {
    chrome.storage.local.set({ esteira_grade_mk_ocultos: gradeMkOcultos });
  }
  function aplicarMkVisiveis() {
    GRADE_MK = GRADE_MK_TODOS.filter(function (mk) { return !gradeMkOcultos[mk]; });
  }

  function abrirConfigMk() {
    var painelCfg = document.getElementById('gradeCfgMk');
    if (painelCfg) { painelCfg.remove(); return; } // toggle
    painelCfg = document.createElement('div');
    painelCfg.id = 'gradeCfgMk';
    painelCfg.style.cssText = 'position:absolute;top:52px;right:180px;z-index:10;background:#1e222c;border:1px solid #363c4a;border-radius:8px;padding:12px;box-shadow:0 8px 24px rgba(0,0,0,.5);min-width:200px';
    var titulo = document.createElement('div');
    titulo.textContent = 'Marketplaces na grade';
    titulo.style.cssText = 'font-weight:600;font-size:12px;margin-bottom:8px;color:#e7e9ee';
    painelCfg.appendChild(titulo);
    (gradeLojaML ? [gradeLojaML.texto] : []).concat(GRADE_MK_TODOS).forEach(function (mk) {
      var lin = document.createElement('label');
      lin.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px;color:#c9cdd6;cursor:pointer';
      var chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !gradeMkOcultos[mk];
      chk.addEventListener('change', function () {
        var reexibindo = chk.checked && gradeMkOcultos[mk];
        if (chk.checked) delete gradeMkOcultos[mk]; else gradeMkOcultos[mk] = true;
        salvarMkOcultos();
        aplicarMkVisiveis();
        renderGrade();
        /* ACERTO (Codex #238 r1): marketplace que estava OCULTO quando a grade carregou não
           teve os vínculos lidos — ao reexibir, a coluna aparecia vazia e o operador achava
           que não havia vínculo. Avisa que precisa reabrir pra carregar. */
        if (reexibindo && !(gradeLojaML && mk === gradeLojaML.texto)) gradeAviso('"' + mk + '" foi reexibido — feche e abra a grade de novo pra carregar os vínculos dele.');
      });
      lin.appendChild(chk);
      lin.appendChild(document.createTextNode(mk));
      painelCfg.appendChild(lin);
    });
    var nota = document.createElement('div');
    nota.textContent = 'Fica salvo. O Mercado Livre aqui e so simulacao de margem: preco de anuncio dele nao e gravado pela grade.';
    nota.style.cssText = 'font-size:10px;color:#6b7280;margin-top:8px;max-width:200px';
    painelCfg.appendChild(nota);
    gradeOverlay.appendChild(painelCfg);
  }

  function montarOverlayGrade() {
    if (gradeOverlay) { gradeOverlay.remove(); gradeOverlay = null; }
    if (gradePill) { gradePill.remove(); gradePill = null; }
    gradeOverlay = document.createElement('div');
    gradeOverlay.id = 'esteiraGradeOverlay';
    gradeOverlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:2147483646', 'background:#0f1117', 'color:#e7e9ee',
      'font:13px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif', 'display:flex', 'flex-direction:column', 'overflow:hidden'
    ].join(';');

    var topo = document.createElement('div');
    topo.style.cssText = 'display:flex;align-items:center;gap:14px;padding:12px 18px;border-bottom:1px solid #2a2f3a;background:#171a22';
    var titulo = document.createElement('div');
    titulo.innerHTML = '<b style="font-size:15px">\uD83D\uDCCA Esteira Grade</b> <span style="font-size:10px;background:#1e222c;border:1px solid #2a2f3a;border-radius:20px;padding:2px 8px;color:#9aa2b1">' + VERSAO + '</span>';
    var status = document.createElement('div');
    status.id = 'gradeStatus';
    status.style.cssText = 'flex:1;color:#9aa2b1;font-size:12px';
    var btnCustos = document.createElement('button');
    btnCustos.id = 'gradeBtnCustos';
    btnCustos.textContent = 'Lendo custos...';
    btnCustos.style.cssText = 'cursor:pointer;border:0;border-radius:6px;padding:7px 12px;background:#1f6feb;color:#fff;font-weight:600;font-size:12px';
    btnCustos.title = 'L\u00ea de novo no Bling o custo de cada produto da grade (se voc\u00ea corrigiu um custo com a grade aberta)';
    btnCustos.addEventListener('click', relerCustosGrade);
    var btnCfg = document.createElement('button');
    btnCfg.textContent = '\u2699';
    btnCfg.title = 'Escolher quais marketplaces aparecem na grade';
    btnCfg.style.cssText = 'cursor:pointer;border:1px solid #363c4a;border-radius:6px;padding:7px 11px;background:#1e222c;color:#e7e9ee;font-size:14px';
    btnCfg.addEventListener('click', abrirConfigMk);
    // container de salvar com 3 modos (dropdown)
    var salvarBox = document.createElement('div');
    salvarBox.id = 'gradeSalvarBox';
    salvarBox.style.cssText = 'display:none;position:relative';
    var btnSalvar = document.createElement('button');
    btnSalvar.id = 'gradeBtnSalvar';
    btnSalvar.textContent = '\uD83D\uDCBE Salvar \u25be';
    btnSalvar.style.cssText = 'cursor:pointer;border:0;border-radius:6px;padding:7px 14px;background:#2ea043;color:#fff;font-weight:700;font-size:12px';
    btnSalvar.title = 'Escolha como salvar: so no Bling, sincronizando precos, ou reexportando o SKU completo.';
    var menuSalvar = document.createElement('div');
    menuSalvar.id = 'gradeMenuSalvar';
    menuSalvar.style.cssText = 'display:none;position:absolute;top:38px;right:0;z-index:20;background:#1e222c;border:1px solid #363c4a;border-radius:8px;padding:6px;box-shadow:0 8px 24px rgba(0,0,0,.5);min-width:250px';
    menuSalvar.innerHTML =
      '<button class="gSalvOpt" data-modo="salvar" style="display:block;width:100%;text-align:left;cursor:pointer;border:0;border-radius:5px;background:transparent;color:#e7e9ee;padding:8px 10px;font-size:12px">\uD83D\uDCBE <b>Salvar</b><br><span style="color:#9aa2b1;font-size:10px">Grava preco/categoria no Bling (nao envia ao marketplace)</span></button>' +
      '<button class="gSalvOpt" data-modo="sincronizar" style="display:block;width:100%;text-align:left;cursor:pointer;border:0;border-radius:5px;background:transparent;color:#e7e9ee;padding:8px 10px;font-size:12px">\uD83D\uDD04 <b>Salvar + Sincronizar Pre\u00e7os</b><br><span style="color:#9aa2b1;font-size:10px">Grava e empurra SO o preco para o marketplace (rapido)</span></button>' +
      '<button class="gSalvOpt" data-modo="exportar" style="display:block;width:100%;text-align:left;cursor:pointer;border:0;border-radius:5px;background:transparent;color:#e7e9ee;padding:8px 10px;font-size:12px">\uD83D\uDCE6 <b>Salvar e listar p/ exportar</b><br><span style="color:#9aa2b1;font-size:10px">Grava no Bling e lista os SKUs; a exporta\u00e7\u00e3o completa voc\u00ea dispara na listagem (EXPORTAR MARKETPLACES)</span></button>';
    btnSalvar.addEventListener('click', function (e) {
      e.stopPropagation();
      menuSalvar.style.display = (menuSalvar.style.display === 'none') ? 'block' : 'none';
    });
    menuSalvar.querySelectorAll('.gSalvOpt').forEach(function (opt) {
      opt.addEventListener('mouseenter', function () { this.style.background = '#2a2f3a'; });
      opt.addEventListener('mouseleave', function () { this.style.background = 'transparent'; });
      opt.addEventListener('click', function () {
        menuSalvar.style.display = 'none';
        salvarGrade(this.dataset.modo);
      });
    });
    document.addEventListener('click', function () { if (menuSalvar) menuSalvar.style.display = 'none'; });
    salvarBox.appendChild(btnSalvar);
    salvarBox.appendChild(menuSalvar);
    var btnFechar = document.createElement('button');
    btnFechar.textContent = '\u2715 Fechar';
    btnFechar.style.cssText = 'cursor:pointer;border:1px solid #363c4a;border-radius:6px;padding:7px 12px;background:#1e222c;color:#e7e9ee;font-size:12px';
    btnFechar.addEventListener('click', function () {
      /* 2.1.36: fechar com alteracao nao salva pergunta (antes fechava e perdia tudo calado) */
      if (gradeTemAlteracao && !confirm('Fechar a grade e PERDER as alteracoes nao salvas?')) return;
      if (gradeOverlay) { gradeOverlay.remove(); gradeOverlay = null; }
      if (gradePill) { gradePill.remove(); gradePill = null; }
      gradeTemAlteracao = false;
      if (_tokenDaAba) pedirAoFundoDaAba('fechar');   /* 2.1.40: na aba da grade, fechar e fechar a aba */
    });
    /* 2.1.36 (Angelica: "nao retirar da tela atual de produtos no Bling"): a grade RECOLHE — a lista do Bling volta a
       aparecer e um botao traz a grade de volta do jeito que estava (precos digitados, marcados, origem). */
    var btnRecolher = document.createElement('button');
    btnRecolher.id = 'gradeBtnRecolher';
    btnRecolher.textContent = '\u25BD Ver a lista do Bling';
    btnRecolher.title = 'Recolhe a grade sem perder nada: a lista de produtos do Bling volta a aparecer. Um botao no canto traz a grade de volta.';
    btnRecolher.style.cssText = 'cursor:pointer;border:1px solid #363c4a;border-radius:6px;padding:7px 12px;background:#1e222c;color:#e7e9ee;font-size:12px';
    btnRecolher.addEventListener('click', function () { gradeRecolher(true); });
    topo.style.flexWrap = 'wrap';
    topo.appendChild(titulo);
    topo.appendChild(status);
    var btnMargens = document.createElement('button');
    btnMargens.id = 'gradeBtnMargens';
    btnMargens.textContent = '\uD83E\uDDEE Ver todas as margens';
    btnMargens.title = 'Abre embaixo de cada produto a conta de cada marketplace: taxas, frete, imposto, custo e quanto sobra';
    btnMargens.style.cssText = 'cursor:pointer;border:0;border-radius:6px;padding:7px 12px;background:#fb8c00;color:#14100a;font-weight:700;font-size:12px';
    btnMargens.addEventListener('click', alternarTodasAsMargens);
    topo.appendChild(btnMargens);
    if (gradeLojaML) {   /* 2.1.64 */
      var btnNovo = document.createElement('button');
      btnNovo.id = 'gradeBtnNovoML';
      btnNovo.textContent = '\uD83D\uDCE2 Anunciar no ML';
      btnNovo.title = 'Cadastra an\u00fancio novo no Mercado Livre dos SKUs marcados: categoria, t\u00edtulo do Cl\u00e1ssico e do Premium, pre\u00e7o da grade. Gera a planilha que a tela de an\u00fancios do Bling recebe.';
      btnNovo.style.cssText = 'cursor:pointer;border:0;border-radius:6px;padding:7px 12px;background:#ffe600;color:#14100a;font-weight:700;font-size:12px';
      btnNovo.addEventListener('click', anunciarNoML);
      topo.appendChild(btnNovo);
    }
    topo.appendChild(btnCfg);
    topo.appendChild(salvarBox);
    topo.appendChild(btnCustos);
    if (!_tokenDaAba) topo.appendChild(btnRecolher);   /* 2.1.40: em aba propria a lista do Bling ja esta na outra aba */
    topo.appendChild(btnFechar);

    var avisoBar = document.createElement('div');
    avisoBar.id = 'gradeAviso';
    avisoBar.style.cssText = 'display:none;padding:8px 18px;background:#2b2410;border-bottom:1px solid #4a3d17;color:#f0d48a;font-size:12px';

    // ---- barra de acoes em massa (blocos organizados) ----
    var acoesBar = document.createElement('div');
    acoesBar.id = 'gradeAcoes';
    acoesBar.style.cssText = 'display:flex;align-items:stretch;gap:10px;flex-wrap:wrap;padding:10px 18px;border-bottom:1px solid #2a2f3a;background:#0d1117';
    var estiloBloco = 'display:flex;flex-direction:column;gap:6px;background:#171a22;border:1px solid #2a2f3a;border-radius:8px;padding:8px 12px';
    var estiloTitBloco = 'font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:#6b7280';
    var estiloLinBloco = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap';
    var inpStyle = 'background:#0d1117;border:1px solid #363c4a;border-radius:5px;padding:5px 7px;color:#e7e9ee;font-size:12px';
    acoesBar.innerHTML =
      // bloco seleção
      '<div style="' + estiloBloco + ';justify-content:center;min-width:96px">' +
        '<div style="' + estiloTitBloco + '">Sele\u00e7\u00e3o</div>' +
        '<div style="' + estiloLinBloco + '"><span id="gAcSel" style="color:#c9cdd6;font-weight:600">0 marcados</span></div>' +
      '</div>' +
      // bloco 1: reajuste
      '<div style="' + estiloBloco + '">' +
        '<div style="' + estiloTitBloco + '">1 \u00b7 Reajustar pre\u00e7o dos marcados</div>' +
        '<div style="' + estiloLinBloco + '">' +
          '<input id="gAcVal" type="number" step="0.5" value="" title="Quanto subir ou descer" style="' + inpStyle + ';width:62px">' +
          '<select id="gAcTipo" style="' + inpStyle + '"><option value="rs-up">\u25b2 R$</option><option value="rs-dn">\u25bc R$</option><option value="pct-up">\u25b2 %</option><option value="pct-dn">\u25bc %</option></select>' +
          '<select id="gAcAlvoPreco" style="' + inpStyle + '"><option value="ambos">DE + POR</option><option value="preco">S\u00f3 o DE</option><option value="promo">S\u00f3 o POR</option></select>' +
          '<button id="gAcAplicar" style="cursor:pointer;border:1px solid #1f6feb;border-radius:5px;background:#1f6feb;color:#fff;font-weight:600;padding:5px 12px;font-size:12px">aplicar</button>' +
        '</div>' +
      '</div>' +
      // bloco de opcoes: marketplaces alvo + cancelar tudo — 2.1.36 (Angelica): vem ANTES do card 2
      '<div style="' + estiloBloco + ';justify-content:center">' +
        '<div style="' + estiloTitBloco + '">Op\u00e7\u00f5es</div>' +
        '<div style="' + estiloLinBloco + '">' +
          '<button id="gAcMk" style="cursor:pointer;border:1px solid #363c4a;border-radius:5px;background:#1e222c;color:#c9cdd6;padding:5px 10px;font-size:12px">marketplaces: todos \u25be</button>' +
          '<button id="gAcVoltar" title="Cancela TUDO o que nao foi salvo: precos, categorias, vinculos novos, marcados e origem voltam ao que esta no Bling" style="cursor:pointer;border:1px solid #d29922;border-radius:5px;background:#2b2410;color:#f0b429;padding:5px 10px;font-size:12px">\u2715 cancelar tudo</button>' +
        '</div>' +
      '</div>' +
      // bloco 2: copiar
      '<div style="' + estiloBloco + '">' +
        '<div style="' + estiloTitBloco + '">2 \u00b7 Copiar um produto para os marcados</div>' +
        '<div style="' + estiloLinBloco + '">' +
          '<button id="gAcDefOrigem" style="cursor:pointer;border:1px solid #3b82f6;border-radius:5px;background:#132a4a;color:#7fb2ff;padding:5px 10px;font-size:12px">\u25c9 definir origem</button>' +
          '<span id="gAcOrigem" style="color:#8fb3ff;font-size:12px">nenhuma</span>' +
          '<button id="gAcLimparOrigem" title="Tirar a origem (nenhum produto fica como modelo)" style="display:none;cursor:pointer;border:1px solid #363c4a;border-radius:5px;background:#1e222c;color:#c9cdd6;padding:5px 8px;font-size:12px">\u2715 tirar origem</button>' +
          '<button id="gAcColar" disabled style="cursor:pointer;border:1px solid #2ea043;border-radius:5px;background:#2ea043;color:#fff;font-weight:600;padding:5px 12px;font-size:12px;opacity:.4">\u2b07 colar nos marcados</button>' +
        '</div>' +
      '</div>' +
      (typeof esteiraCardDoLucro === 'function' ? esteiraCardDoLucro(estiloBloco, estiloTitBloco, estiloLinBloco, inpStyle) : '') +   /* 2.1.43: 3 · Preço pelo lucro (ct-esteira-preco.js) */
      (typeof ESTEIRA_MARGEM_LEGENDA === 'string' ? '<div id="gradeLegenda" style="' + estiloBloco + ';display:block;padding:7px 12px;font-size:11.5px;line-height:1.5;color:#c9cdd6;white-space:normal;max-width:560px">' + ESTEIRA_MARGEM_LEGENDA + '</div>' : '');

    var wrap = document.createElement('div');
    wrap.id = 'gradeWrap';
    wrap.style.cssText = 'flex:1;overflow:auto;padding:0';

    gradeOverlay.appendChild(topo);
    gradeOverlay.appendChild(acoesBar);
    gradeOverlay.appendChild(avisoBar);
    gradeOverlay.appendChild(wrap);
    document.body.appendChild(gradeOverlay);

    // ligar acoes
    document.getElementById('gAcColar').addEventListener('click', colarOrigemNosMarcados);
    document.getElementById('gAcAplicar').addEventListener('click', aplicarReajusteMarcados);
    var btLucro = document.getElementById('gAcLucroBt');
    if (btLucro) { btLucro.addEventListener('click', preencherPeloLucro); document.getElementById('gAcLucro').addEventListener('keydown', function (e) { if (e.key === 'Enter') preencherPeloLucro(); }); }
    document.getElementById('gAcMk').addEventListener('click', abrirSeletorMkAlvo);
    document.getElementById('gAcDefOrigem').addEventListener('click', function () {
      gradeModoOrigem = !gradeModoOrigem;
      this.style.background = gradeModoOrigem ? '#1f6feb' : '#132a4a';
      this.style.color = gradeModoOrigem ? '#fff' : '#7fb2ff';
      this.textContent = gradeModoOrigem ? '\u25c9 clique numa linha...' : '\u25c9 definir origem';
      if (gradeModoOrigem) gradeAviso('Modo origem: clique na linha do produto que serve de modelo.');
    });
    document.getElementById('gAcVoltar').addEventListener('click', desfazerGrade);
    /* 2.1.36 (Angelica: "se a gente seleciona 1 item como origem, nao estamos conseguindo desmarca-lo") */
    document.getElementById('gAcLimparOrigem').addEventListener('click', gradeTirarOrigem);
  }

  /* 2.1.36 — tira a origem: nenhum produto fica como modelo (o "colar nos marcados" apaga ate escolher outra) */
  function gradeTirarOrigem() {
    gradeOrigemRi = null;
    gradeModoOrigem = false;
    var btnDef = document.getElementById('gAcDefOrigem');
    if (btnDef) { btnDef.style.background = '#132a4a'; btnDef.style.color = '#7fb2ff'; btnDef.textContent = '\u25c9 definir origem'; }
    renderGrade();
    atualizarContadorAcoes();
    gradeAviso('');
  }

  /* 2.1.36 — recolher/trazer de volta a grade. Recolhida, a lista do Bling aparece e a grade guarda TUDO (e so display:none). */
  function gradeRecolher(recolher) {
    if (!gradeOverlay) return;
    if (!recolher) {
      gradeOverlay.style.display = 'flex';
      if (gradePill) { gradePill.remove(); gradePill = null; }
      return;
    }
    gradeOverlay.style.display = 'none';
    if (gradePill) gradePill.remove();
    gradePill = document.createElement('button');
    gradePill.id = 'esteiraGradePill';
    gradePill.textContent = '\uD83D\uDCCA Voltar pra grade (' + gradeDados.length + ' SKU' + (gradeDados.length === 1 ? '' : 's') + ')' + (gradeTemAlteracao ? ' \u2022 nao salvo' : '');
    gradePill.title = 'A grade de precos esta recolhida, do jeito que voce deixou. Clique pra voltar.';
    gradePill.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:2147483647;background:#6e40c9;color:#fff;border:1px solid #8957e5;border-radius:20px;padding:8px 14px;font:bold 12px Arial,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.35)';
    gradePill.addEventListener('click', function () { gradeRecolher(false); });
    (document.body || document.documentElement).appendChild(gradePill);
  }

  function gradeStatus(txtStr) {
    var el = document.getElementById('gradeStatus');
    if (el) el.textContent = txtStr || '';
  }
  function gradeAviso(txtStr) {
    var el = document.getElementById('gradeAviso');
    if (!el) return;
    if (txtStr) { el.textContent = '\u26A0 ' + txtStr; el.style.display = 'block'; }
    else el.style.display = 'none';
  }

  function classeMargem(custo, preco) {
    if (preco == null) return '';
    if (custo == null) return 'semcusto';
    if (preco < custo * 1.10) return 'below';
    var m = (preco - custo) / preco;
    if (m < 0.25) return 'thin';
    return 'ok';
  }
  var MARGEM_SEM_TAXAS = '(pre\u00e7o \u2212 custo) \u00f7 pre\u00e7o, SEM descontar comiss\u00e3o, frete e imposto: a calculadora ainda n\u00e3o conhece as taxas deste marketplace';
  function textoMargem(custo, preco) {
    if (preco == null || custo == null) return '';
    var m = (preco - custo) / preco * 100;
    return 'sem tabela de taxas';   /* 2.1.40 (o dono: "o q é esse 73% verde"): so preco - custo */
  }

  /* a coluna Custo de uma linha. 2.1.54: `custoLendo` = ainda lendo do Bling */
  function celulaDoCusto(row) {
    if (row.custoLendo) return '<td class="g-custo" title="Lendo o custo no Bling"><span style="color:#6b7280">\u2026</span></td>';
    if (row.custoErro) return '<td class="g-custo" style="color:#ef4444;background:#2a1414"><span title="Tem fornecedor mas custo zerado/vazio - corrija no cadastro">\u26A0 SEM CUSTO</span><small style="color:#ef4444">erro cadastro</small></td>';
    var c = esteiraCelulaDoCusto(row, fmtBRL);
    if (row.custo == null) return '<td class="g-custo" title="' + escId(c.titulo) + '"><span style="color:#6b7280">' + c.texto + '</span>' + (c.embaixo ? '<small>' + c.embaixo + '</small>' : '') + '</td>';
    return '<td class="g-custo" title="' + escId(c.titulo) + '">' + c.texto + '<small>' + c.embaixo + '</small></td>';
  }

  function renderGrade() {
    var wrap = document.getElementById('gradeWrap');
    if (!wrap) return;
    var estilo = '<style>' +
      '#gradeTbl{color:#e7e9ee;border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}' +
      '#gradeTbl th,#gradeTbl td{white-space:nowrap;border-bottom:1px solid #10141c}' +
      '#gradeTbl thead th{position:sticky;top:0;background:#1e222c;z-index:3;font-size:11px;font-weight:600;color:#9aa2b1;padding:9px 10px;border-bottom:1px solid #363c4a}' +
      '#gradeTbl thead th.mk{text-align:center;border-left:1px solid #2a2f3a}' +
      '#gradeTbl tbody tr{background:#141821}' +
      '#gradeTbl tbody tr:nth-child(even){background:#1b202b}' +
      '#gradeTbl tbody td{border-top:2px solid #0b0d13;padding:8px 10px}' +
      '#gradeTbl tbody tr:hover{background:#233049}' +
      '#gradeTbl tbody tr:hover td{border-top-color:#3b82f6;border-bottom-color:#3b82f6}' +
      '.g-sku{position:sticky;left:36px;background:inherit;z-index:2;font-weight:600;font-size:12px;border-right:1px solid #363c4a}' +
      '.g-chk{position:sticky;left:0;background:inherit;z-index:2;width:36px;text-align:center;border-right:1px solid #2a2f3a}' +
      '.g-linha{cursor:pointer}' +
      '.g-linha.g-origem td{background:#132a4a !important}' +
      '.g-tag-origem{font-size:8px;font-weight:700;background:#132a4a;color:#7fb2ff;border:1px solid #3b82f6;border-radius:3px;padding:0 4px;margin-right:4px}' +
      /* 2.1.40 (o dono): "faz o nome do produto aparecer por completo" · "deixa a imagem maior" */
      '#gradeTbl td.g-prod{color:#c9cdd6;font-size:12px;white-space:normal;min-width:260px;max-width:380px}' +
      '.g-prod-in{display:flex;align-items:center;gap:10px}' +
      '.g-prod-nome{min-width:0;overflow-wrap:anywhere;line-height:1.35}' +
      '.g-foto{width:88px;height:88px;flex:0 0 88px;object-fit:contain;border-radius:5px;background:#fff;border:1px solid #2a2f3a}' +
      '.g-kit{font-size:9.5px;background:#20283a;color:#8fb3ff;padding:1px 5px;border-radius:4px;margin-left:5px}' +
      '.g-custo{text-align:right;font-weight:600;color:#d7dae2;border-right:1px solid #363c4a;background:inherit}' +
      '.g-custo small{display:block;font-size:9px;color:#6b7280;font-weight:400}' +
      '.g-cell{display:flex;flex-direction:column;align-items:center;gap:2px}' +
      '.g-preco{font-weight:600}' +
      '.g-marg{font-size:9.5px;color:#6b7280;height:12px}' +
      /* 2.1.40: a margem SEM taxas (marketplace que a calculadora nao conhece) e cinza — verde fazia parecer lucro */
      '.g-cell.below .g-marg{color:#ef4444;font-weight:700}.g-cell.below .g-preco-inp{border-color:#ef4444;background:#2a1414;color:#ffb4b4}.g-cell.semcusto .g-marg{color:#6b7280}' +
      '.g-preco-inp{width:74px;text-align:right;font-weight:600;font-variant-numeric:tabular-nums;background:#0d1117;border:1px solid #363c4a;border-radius:5px;padding:3px 5px;color:#e7e9ee;font-size:12px}' +
      '.g-preco-inp:focus{outline:none;border-color:#3b82f6;box-shadow:0 0 0 2px rgba(59,130,246,.25)}' +
      '.g-preco-linha{display:flex;align-items:center;gap:4px;justify-content:center}' +
      '.g-preco-lbl{font-size:11px;font-weight:700;color:#e7e9ee;width:32px;text-align:right}' +
      '.g-promo-lbl{color:#ffd21f}' +
      '.g-promo-inp{border:2px solid #ffd21f}' +
      '.g-cell.below .g-promo-inp{border-color:#ef4444;background:#2a1414;color:#ffb4b4}' +
      '.g-catsel{width:120px;background:#0d1117;border:1px solid #363c4a;border-radius:5px;padding:3px 5px;font-size:10px;color:#c9cdd6}' +
      '.g-catsel:focus{outline:none;border-color:#3b82f6}' +
      '.g-catsel.vazia{border-color:#f0b429;color:#f0b429}' +
      '.g-copiar{cursor:pointer;border:1px solid #363c4a;border-radius:5px;background:#1e222c;color:#c9cdd6;font-size:11px;padding:5px 9px}' +
      '.g-copiar:hover{background:#2a2f3a}.g-acoes{display:flex;flex-direction:column;gap:5px;align-items:stretch}.g-copiar.g-todas{border-color:#2ea043;color:#4ade80}.g-copiar.g-calc{border-color:#3b82f6;color:#7fb2ff}' +
      (typeof ESTEIRA_GERAL_CSS === 'string' ? ESTEIRA_GERAL_CSS : '') + (typeof ESTEIRA_ML_CSS === 'string' ? ESTEIRA_ML_CSS : '') + (typeof ESTEIRA_CALC_CSS === 'string' ? ESTEIRA_CALC_CSS : '') +
      '.g-ativar{cursor:pointer;border:1px dashed #2ea043;border-radius:5px;background:#0f2a1a;color:#4ade80;font-size:10px;padding:4px 10px}' +
      '.g-ativar:hover{background:#123b1f}' +
      '.g-cell.g-novo{outline:1px solid #2ea043;outline-offset:-1px;border-radius:6px;padding:2px}' +
      '.g-cell.g-mexido{background:#1a2333;border-radius:6px;box-shadow:inset 0 0 0 1px #2a4a6a}' +
      '.g-cell.g-base{box-shadow:inset 0 0 0 2px #f0b429 !important;border-radius:6px}' +
      '.g-badge-novo{font-size:8px;font-weight:700;background:#0f2a1a;color:#4ade80;border:1px solid #2ea043;border-radius:3px;padding:0 4px;margin-bottom:1px}' +
      '.g-cat{font-size:9.5px;color:#8b93a3;max-width:120px;overflow:hidden;text-overflow:ellipsis}' +
      '.g-cat.vazia{color:#f0b429}' +
      '.g-novin{display:inline-block;border:1px dashed #363c4a;border-radius:5px;background:#22283a;color:#6b7280;font-size:10px;padding:3px 8px}' +
      (typeof ESTEIRA_MARGEM_CSS === 'string' ? ESTEIRA_MARGEM_CSS : '') +   /* 2.1.38: as cores da MC de verdade (ct-esteira-margem.js) */
      '</style>';

    var thead = '<tr><th class="g-chk"><input type="checkbox" id="gChkTodos" title="Marcar/desmarcar todos"></th><th class="g-sku">SKU</th><th class="g-prod">Produto</th><th class="g-custo">Custo</th>';
    var comML = !!gradeLojaML && !gradeMkOcultos[gradeLojaML.texto] && typeof esteiraColunaMLHtml === 'function';   /* 2.1.40 */
    var geral = typeof esteiraBotaoDaLoja === 'function';   /* 2.1.54: os botões de todas as linhas (ct-esteira-geral.js) */
    if (comML) thead += geral ? ESTEIRA_ML_CABECALHO.replace('</th>', esteiraBotoesDoML(escId) + '</th>') : ESTEIRA_ML_CABECALHO;
    GRADE_MK.forEach(function (mk) { thead += '<th class="mk">' + escId(mk) + '<br><span style="font-weight:400;color:#6b7280;font-size:10px">pre\u00e7o \u00b7 lucro \u00b7 categoria</span>' + (geral ? esteiraBotaoDaLoja(mk, escId) : '') + '</th>'; });
    thead += '<th style="text-align:center">A\u00e7\u00f5es' + (geral ? esteiraBotaoAtivarGeral() : '') + '</th></tr>';

    var rows = '';
    gradeDados.forEach(function (row, ri) {
      var ehOrigem = (gradeOrigemRi === ri);
      var marcado = !!gradeMarcados[ri];
      rows += '<tr class="g-linha' + (ehOrigem ? ' g-origem' : '') + '" data-linha="' + ri + '">';
      rows += '<td class="g-chk"><input type="checkbox" class="g-rowchk" data-r="' + ri + '"' + (marcado ? ' checked' : '') + '></td>';
      rows += '<td class="g-sku">' + (ehOrigem ? '<span class="g-tag-origem">ORIGEM</span> ' : '') + (row.sku ? escId(row.sku) : '<span style="color:#6b7280">(sem SKU)</span>') + '</td>';   /* Codex #238 r2: SKU com HTML nao corrompe a grade */
      /* 2.1.36 (Angelica: "aparecer a imagem dos produtos tambem"): a miniatura que o Bling mostra na lista; sem ela, so o texto */
      var _fotoHtml = row.foto ? '<img class="g-foto" src="' + escId(row.foto) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '';
      rows += '<td class="g-prod" title="' + escId(row.nome) + '"><span class="g-prod-in">' + _fotoHtml + '<span class="g-prod-nome">' + escId(row.nome) + '</span>' + (row.kit ? '<span class="g-kit">KIT</span>' : '') + '</span></td>';
      rows += celulaDoCusto(row);
      if (comML) rows += esteiraColunaMLHtml(row.ml, ri, gradeCats[gradeLojaML.texto], escId, fmtNum);
      GRADE_MK.forEach(function (mk) {
        var c = row.p[mk] || {};
        if (!c.vinc && !c.ativar) {
          rows += '<td class="mk" style="text-align:center"><button class="g-ativar" data-r="' + ri + '" data-mk="' + escId(mk) + '">+ ativar</button></td>';
        } else {
          var novo = (!c.vinc && c.ativar);
          // margem calculada sobre o preco promocional (preco de venda real); se nao tiver, usa o preco
          var precoVenda = (c.promo != null) ? c.promo : c.preco;
          var cl = classeMargem(row.custo, precoVenda);
          var opcoesCat = (gradeCats[mk] || []);
          var catAtual = c.cat || '';
          var selHtml = '<select class="g-catsel ' + (catAtual ? '' : 'vazia') + '" data-r="' + ri + '" data-mk="' + escId(mk) + '">';
          selHtml += '<option value="">(n\u00e3o alterar categoria)</option>';   /* Codex #238: o rotulo antigo sugeria remocao; vazio sempre significou NAO MEXER */
          var achouCat = false;
          opcoesCat.forEach(function (cat) {
            var sel = (cat.nome === catAtual) ? ' selected' : '';
            if (sel) achouCat = true;
            selHtml += '<option' + sel + '>' + escId(cat.nome) + '</option>';
          });
          if (catAtual && !achouCat) selHtml += '<option selected>' + escId(catAtual) + '</option>';
          selHtml += '</select>';

          var badgeNovo = novo ? '<span class="g-badge-novo" title="Vinculo novo - sera criado ao salvar">NOVO</span>' : '';
          var mexido = (c.alterado || c.catAlterada || (novo && c.preco != null)) ? ' g-mexido' : '';
          var valPreco = (c.preco != null) ? fmtNum(c.preco) : '';
          var valPromo = (c.promo != null) ? fmtNum(c.promo) : '';
          rows += '<td class="mk"><div class="g-cell ' + cl + (novo ? ' g-novo' : '') + mexido + '" data-cellr="' + ri + '" data-cellmk="' + escId(mk) + '">' +
            badgeNovo +
            '<div class="g-preco-linha"><span class="g-preco-lbl">DE:</span><input class="g-preco-inp" data-r="' + ri + '" data-mk="' + escId(mk) + '" data-campo="preco" value="' + valPreco + '" title="DE: o pre\u00e7o cheio, que aparece riscado" inputmode="decimal"></div>' +
            '<div class="g-preco-linha"><span class="g-preco-lbl g-promo-lbl">POR:</span><input class="g-preco-inp g-promo-inp" data-r="' + ri + '" data-mk="' + escId(mk) + '" data-campo="promo" value="' + valPromo + '" title="POR: o pre\u00e7o que o cliente paga" inputmode="decimal"></div>' +
            '<span class="g-marg" title="' + MARGEM_SEM_TAXAS + '">' + textoMargem(row.custo, precoVenda) + '</span>' +
            selHtml +
            '</div></td>';
        }
      });
      var faltaAtivar = GRADE_MK.some(function (mk) { var c = row.p[mk] || {}; return !c.vinc && !c.ativar; });
      rows += '<td><div class="g-acoes">' +
        '<button class="g-copiar" data-r="' + ri + '" title="Clique no preco do marketplace-base primeiro, depois aqui para copiar esse preco/categoria para os demais marketplaces deste produto">\u21c4 igualar</button>' +
        (faltaAtivar ? '<button class="g-copiar g-todas" data-r="' + ri + '" title="Ativa este produto em todas as lojas que aparecem na grade e ainda n\u00e3o t\u00eam v\u00ednculo">+ ativar todas</button>' : '') +
        '<button class="g-copiar g-calc" data-r="' + ri + '" title="Mostra embaixo quanto sobra em cada marketplace: taxas, frete, imposto e custo">\uD83E\uDDEE ' + (gradeAbertas[row.idp] ? 'esconder' : 'margens') + '</button>' +
        '</div></td>';
      rows += '</tr>';
      if (gradeAbertas[row.idp]) rows += '<tr class="g-det" data-det="' + ri + '"><td colspan="' + (5 + GRADE_MK.length + (comML ? 1 : 0)) + '"></td></tr>';
    });

    wrap.innerHTML = estilo + '<table id="gradeTbl"><thead>' + thead + '</thead><tbody>' + rows + '</tbody></table>';
    ligarEdicaoGrade();
    if (comML) esteiraLigarColunaML(wrap, { linhas: function () { return gradeDados; }, fila: filaDaMargem, precoNum: precoNum, textoDaMargem: esteiraTextoDaMargem,
      mudou: function (ri) { if (_detalhes[ri]) _detalhes[ri].atualizar(700); }, vaiSalvar: function () { marcarAlteracaoGrade(); atualizarBtnSalvarGrade(); }, mudouCategoria: amazonDaLinha,
      codigoDaCategoria: codigoMLDaCategoria, motivoDaCategoria: function () { return _categorias ? _categorias.motivo() : ''; }, depois: function (f, ms) { return setTimeout(f, ms); }, cancelar: function (t) { clearTimeout(t); } });
    montarDetalhes(wrap);
    margemDeVerdadeNaGrade(wrap);   /* 2.1.38: a MC em R$ e % de cada célula, vinda do servidor */
    atualizarContadorAcoes();
  }

  /* 2.1.38 (25/12/2026) — A MARGEM DE CONTRIBUIÇÃO DE VERDADE (o dono: "lá mesmo mostrasse a MC em R$ e %"). A conta é do
     servidor; a tela e a fila são do ct-esteira-margem.js; quem fala com o servidor é o fundo (bg-margem.js). Aqui só a
     cola: o preço de venda da célula é a promoção, ou o preço se não há promoção (o mesmo da margem antiga). Marketplace
     que a calculadora não conhece fica com o texto de antes. */
  var _filaDaMargem = null;
  /* 2.1.39: a categoria da célula MUDOU na grade (o seletor, igualar, copiar) → o código dela no ML muda junto. A lista da
     loja (gradeCats) guarda { id, nome }: vale o id que tem a cara de um código do ML; senão fica vazio (o servidor prevê). */
  function catMLDaCategoria(mk, nome) {
    var lista = gradeCats[mk] || [];
    for (var i = 0; i < lista.length; i++) if (lista[i].nome === nome) return (typeof esteiraCategoriaMLDoVinculo === 'function') ? esteiraCategoriaMLDoVinculo({ idCategoria: lista[i].id }) : '';
    return '';
  }
  function filaDaMargem() { if (!_filaDaMargem) _filaDaMargem = criarEsteiraMargem(mandarMargem); return _filaDaMargem; }
  /* 2.1.40 — a consulta leva o que o cadastro do Bling diz AGORA (custo do fornecedor, peso, nome e a categoria do ML ligada a
     categoria do produto): produto novo nao esta na planilha guardada no servidor. Sem o cadastro, vai como antes. */
  function mandarMargem(msg) {
    var row = gradeDados.filter(function (r) { return r.sku === msg.sku; })[0];
    return (row ? cadastroDaLinha(row, !!(msg.precos && (msg.precos.ml || msg.precos.amazon) && !msg.categoria_ml)) : Promise.resolve({})).then(function (c) {
      msg.cadastro = { custo: (c.custo != null) ? c.custo : (row && row.custoFonte !== 'servidor' ? row.custo : null), peso_g: c.peso_g, cm3: c.cm3, nome: c.nome || (row && row.nome) };
      if (c.catML) msg.categoria_ml = c.catML;   /* só vem quando foi pedida, ali em cima: conta do ML ou da Amazon sem categoria escolhida */
      return new Promise(function (ok) { try { chrome.runtime.sendMessage(msg, function (r) { void chrome.runtime.lastError; ok(r || null); }); } catch (e) { ok(null); } });
    });
  }
  var _cadastros = {};   /* idProduto -> { em, p: Promise do produto da API do Bling } — refeito a cada grade */
  function lerProdutoV3(idp, novo) {
    var g = _cadastros[idp];
    if (g && !(novo && Date.now() - g.em > 30000)) return g.p;
    var p = fetch('https://www.bling.com.br/Api/v3/produtos/' + idp, { method: 'GET', credentials: 'include', headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { return (j && j.data) ? j.data : j; });
    var eu = _cadastros[idp] = { em: Date.now(), p: p };
    p.catch(function () { if (_cadastros[idp] === eu) delete _cadastros[idp]; });   /* a falha nao fica guardada */
    return p;
  }
  /* a categoria do ML ligada a do produto (Categorias de produtos > carrinho > MLIVRE > "ID na loja"). '' = nao tem, ou nao deu pra ler
     (o motivo em `_categorias.motivo()`). 2.1.42: a lista inteira, com o servidor de reserva (ct-esteira-categorias.js) */
  var _categorias = null;
  function categoriaMLDoCadastro(idCategoria, nome) {
    if (!gradeLojaML) return Promise.resolve('');
    if (!_categorias) _categorias = criarEsteiraCategorias({ idLoja: gradeLojaML.idLoja, agora: Date.now,
      pagina: function (n) { return fetch('https://www.bling.com.br/Api/v3/categorias/lojas?pagina=' + n + '&limite=100', { method: 'GET', credentials: 'include', headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' } })
        .then(function (r) { if (!r.ok) throw new Error('respondeu ' + r.status); return r.json(); }); },
      servidor: function () { return new Promise(function (ok) { chrome.runtime.sendMessage({ tipo: 'TB_CATEGORIAS_ML' }, function (r) { void chrome.runtime.lastError; ok(r || null); }); }); } });
    return _categorias.codigo(idCategoria, nome).catch(function () { return ''; });
  }
  /* a categoria escolhida na coluna do ML -> o codigo dela no ML: o id da lista, se ja e codigo do ML; senao, o "ID na loja" no Bling */
  function codigoMLDaCategoria(nome) {
    var c = catMLDaCategoria(gradeLojaML.texto, nome);
    if (c) return Promise.resolve(c);
    var x = (gradeCats[gradeLojaML.texto] || []).filter(function (k) { return k.nome === nome; })[0];
    return categoriaMLDoCadastro(x && x.id, nome);
  }
  /* 2.1.43 (Codex): o produto e a categoria do ML esperam SEPARADOS — a lista de categorias demorando jogava fora o custo e o peso ja lidos, ate
     nas contas da Shopee e do Magalu, que nem usam a categoria. `comML`: so quem vai fazer a conta do Mercado Livre (ou a da Amazon, que usa a mesma categoria) espera por ela */
  function cadastroDaLinha(row, comML) {
    var ate = function (p, ms, senao) { return Promise.race([p.catch(function () { return senao; }), new Promise(function (ok) { setTimeout(function () { ok(senao); }, ms); })]); };
    return ate(lerProdutoV3(row.idp).then(function (d) {
      var c = custoDoProdutoV3(d), kg = Number(d && d.pesoBruto);
      return { custo: c.custo, peso_g: kg > 0 ? Math.round(kg * 1000) : null, cm3: esteiraVolumeCm3(d && d.dimensoes), nome: (d && typeof d.nome === 'string') ? d.nome : '', idCat: d && d.categoria && d.categoria.id };
    }), 8000, {}).then(function (c) {
      return !comML || !c.idCat ? c : ate(categoriaMLDoCadastro(c.idCat), 40000, '').then(function (cat) { return Object.assign({ catML: cat }, c); });
    });
  }
  /* 2.1.40 — as margens abertas embaixo da linha (ct-esteira-calc.js). `gradeAbertas` e por produto: sobrevive ao redesenho da grade */
  var gradeAbertas = {}, _detalhes = {};
  function montarDetalhes(wrap) {
    _detalhes = {};
    if (typeof esteiraMontarDetalhe !== 'function') return;
    wrap.querySelectorAll('.g-det').forEach(function (tr) {
      var ri = parseInt(tr.dataset.det, 10), row = gradeDados[ri];
      if (!row) return;
      if (!row.sku) { tr.firstChild.textContent = 'Este produto esta sem SKU no Bling: a conta precisa dele.'; return; }
      _detalhes[ri] = esteiraMontarDetalhe(tr.firstChild, { precoNum: precoNum, semTaxas: GRADE_MK.filter(function (mk) { return !esteiraCanalDoMarketplace(mk); }),
        precos: function () {
          var o = { ml_c: row.ml && row.ml.precoC, ml_p: row.ml && row.ml.precoP };
          GRADE_MK.forEach(function (mk) { var c = row.p[mk] || {}, k = esteiraCanalDoMarketplace(mk) || mk, v = (c.promo != null) ? c.promo : c.preco; if (!(o[k] > 0)) o[k] = v; });
          return o;
        },
        consultar: function (precos) {
          return Promise.all(Object.keys(precos).map(function (chave) { return new Promise(function (fim) {
            var canal = /^ml_/.test(chave) ? 'ml' : chave, ok = function (x) { fim({ canal: chave, r: x.r }); };   /* o Classico e o Premium: cada um no preco dele */
            if (canal === 'ml' && row.ml && row.ml.semCodigo) { ok({ canal: canal, r: { ok: false, motivo: esteiraFaltaDaCategoria(row.ml) } }); return; }
            if (canal === 'ml' && row.ml && row.ml.cat && !row.ml.catML) { ok({ canal: canal, r: { ok: false, motivo: 'buscando no Bling o codigo do ML da categoria' } }); return; }   /* quando chegar, a coluna manda refazer */
            if (!filaDaMargem().pedir(row.sku, canal, precos[chave], function (r) { ok({ canal: canal, r: r }); }, (row.ml && row.ml.catML) || '')) ok({ canal: canal, r: { ok: false, motivo: 'preco invalido' } });
          }); })).then(esteiraJuntarRespostas);
        },
        depois: function (f, ms) { return setTimeout(f, ms); }, cancelar: function (t) { clearTimeout(t); } });
    });
    var btn = document.getElementById('gradeBtnMargens');
    if (btn) btn.textContent = todasAbertas() ? '\uD83E\uDDEE Esconder as margens' : '\uD83E\uDDEE Ver todas as margens';
  }
  function todasAbertas() { return gradeDados.length > 0 && gradeDados.every(function (r) { return gradeAbertas[r.idp]; }); }
  function alternarMargens(ri) { var row = gradeDados[ri]; if (!row) return; gradeAbertas[row.idp] = !gradeAbertas[row.idp]; renderGrade(); }
  function alternarTodasAsMargens() { var abrir = !todasAbertas(); gradeAbertas = {}; if (abrir) gradeDados.forEach(function (r) { gradeAbertas[r.idp] = true; }); renderGrade(); }
  /* 2.1.40 (o dono: "cria um botão pra ativar todos marketplaces") — so liga; o preco continua obrigatorio pra salvar */
  function ativarTodasAsLojas(ri) {
    var row = gradeDados[ri], n = 0;
    if (!row) return;
    GRADE_MK.forEach(function (mk) { var c = row.p[mk] || (row.p[mk] = { vinc: false }); if (!c.vinc && !c.ativar) { c.ativar = true; n++; } });
    if (!n) return;
    marcarAlteracaoGrade();
    renderGrade();
    atualizarBtnSalvarGrade();
    gradeAviso(n + ' loja(s) ativada(s) em "' + (row.sku || 'produto') + '". Digite o preco numa delas e clique em "igualar" pra levar pras outras.');
  }
  function margemDeVerdadeNaCelula(cel, esperaMs) {
    if (!cel || typeof esteiraMargemNaCelula !== 'function' || typeof criarEsteiraMargem !== 'function') return;
    var el = cel.querySelector('.g-marg'), row = gradeDados[parseInt(cel.dataset.cellr, 10)], mk = cel.dataset.cellmk;
    if (!el || !row || !row.p[mk] || typeof esteiraCanalDoMarketplace !== 'function' || !esteiraCanalDoMarketplace(mk)) return;
    var ir = function () { var c = row.p[mk] || {}; esteiraMargemNaCelula(filaDaMargem(), el, row.sku, mk, (c.promo != null) ? c.promo : c.preco, c.catML || (row.ml && row.ml.catML) || ''); };
    if (cel._mcRelogio) { clearTimeout(cel._mcRelogio); cel._mcRelogio = null; }
    if (esperaMs > 0) { if (typeof esteiraMargemEspera === 'function') esteiraMargemEspera(el); cel._mcRelogio = setTimeout(ir, esperaMs); }   /* a resposta do preço velho morre já */
    else ir();
  }
  /* 2.1.46 — trocou a categoria do ML na linha: a Amazon refaz a conta (a comissao dela sai dessa categoria) */
  function amazonDaLinha(ri) {
    var wrap = document.getElementById('gradeWrap'); if (!wrap) return;
    wrap.querySelectorAll('.g-cell').forEach(function (cel) { if (parseInt(cel.dataset.cellr, 10) === ri && esteiraCanalDoMarketplace(cel.dataset.cellmk) === 'amazon') margemDeVerdadeNaCelula(cel, 0); });
  }
  function margemDeVerdadeNaGrade(wrap) {
    if (!wrap) return;
    wrap.querySelectorAll('.g-cell').forEach(function (cel) { margemDeVerdadeNaCelula(cel, 0); });
  }

  // ---- eventos de edicao inline ----
  function ligarEdicaoGrade() {
    var wrap = document.getElementById('gradeWrap');
    if (!wrap) return;
    // preco (o da coluna do ML e so simulacao: tem os campos dele, em ct-esteira-ml.js)
    wrap.querySelectorAll('.g-preco-inp:not(.g-ml-preco)').forEach(function (inp) {
      inp.addEventListener('focus', function () {
        this.select();
        var ri = parseInt(this.dataset.r, 10);
        gradeBaseIgualar[ri] = this.dataset.mk; // esta celula vira a base do igualar desta linha
        destacarBaseIgualar(ri, this.dataset.mk);
      });
      inp.addEventListener('input', function () { onEditPreco(this); });
      inp.addEventListener('change', function () { conferirDePorDaCelula(this); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') this.blur(); });
    });
    // categoria
    wrap.querySelectorAll('.g-catsel:not(.g-ml-cat)').forEach(function (sel) {
      sel.addEventListener('change', function () { onEditCat(this); });
    });
    // copiar
    wrap.querySelectorAll('.g-copiar').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var ri = parseInt(this.dataset.r, 10);
        if (this.classList.contains('g-todas')) ativarTodasAsLojas(ri);
        else if (this.classList.contains('g-calc')) alternarMargens(ri);
        else copiarProdutoGrade(ri);
      });
    });
    wrap.querySelectorAll('[data-geral]').forEach(function (btn) { btn.addEventListener('click', function () { igualarGeral(this.dataset.geral); }); });
    var btGeral = document.getElementById('gGeralAtivar');
    if (btGeral) btGeral.addEventListener('click', ativarGeral);
    // ativar vinculo novo
    wrap.querySelectorAll('.g-ativar').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var ri = parseInt(this.dataset.r, 10);
        var mk = this.dataset.mk;
        var row = gradeDados[ri];
        if (!row) return;
        if (!row.p[mk]) row.p[mk] = { vinc: false };
        row.p[mk].ativar = true;
        if (row.p[mk].preco == null) row.p[mk].preco = null;
        marcarAlteracaoGrade();
        renderGrade();
        atualizarBtnSalvarGrade();
      });
    });
    // marcar como modelo
    // (substituido por checkbox/origem na barra de acoes)
    // checkbox de linha (destino/alvo)
    wrap.querySelectorAll('.g-rowchk').forEach(function (chk) {
      chk.addEventListener('click', function (e) {
        e.stopPropagation();
        var ri = parseInt(this.dataset.r, 10);
        if (this.checked) gradeMarcados[ri] = true; else delete gradeMarcados[ri];
        atualizarContadorAcoes();
      });
    });
    // clique na LINHA define a origem SOMENTE no modo origem (menos em inputs/botoes)
    wrap.querySelectorAll('.g-linha').forEach(function (tr) {
      tr.addEventListener('click', function (e) {
        if (!gradeModoOrigem) return;
        var tag = (e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'select' || tag === 'button' || tag === 'option') return;
        var ri = parseInt(this.dataset.linha, 10);
        gradeOrigemRi = (gradeOrigemRi === ri) ? null : ri;   /* 2.1.36: clicar na propria origem a desmarca */
        gradeModoOrigem = false;
        gradeAviso('');   /* o aviso "clique na linha..." ja foi atendido */
        var btnDef = document.getElementById('gAcDefOrigem');
        if (btnDef) { btnDef.style.background = '#132a4a'; btnDef.style.color = '#7fb2ff'; btnDef.textContent = '\u25c9 definir origem'; }
        renderGrade();
        atualizarContadorAcoes();
      });
    });
    var chkTodos = document.getElementById('gChkTodos');
    if (chkTodos) {
      // sincroniza o estado do mestre com os marcados atuais
      var totalLinhas = gradeDados.length;
      var nMarc = Object.keys(gradeMarcados).filter(function (k) { return gradeMarcados[k]; }).length;
      chkTodos.checked = (totalLinhas > 0 && nMarc === totalLinhas);
      chkTodos.addEventListener('click', function () {
        if (chkTodos.checked) { gradeDados.forEach(function (_, ri) { gradeMarcados[ri] = true; }); }
        else { gradeMarcados = {}; }
        renderGrade();
        atualizarContadorAcoes();
      });
    }
  }

  function onEditPreco(inp) {
    var ri = parseInt(inp.dataset.r, 10);
    var mk = inp.dataset.mk;
    var campo = inp.dataset.campo || 'preco';
    var v = precoNum(inp.value);
    var row = gradeDados[ri];
    if (!row || !row.p[mk]) return;
    if (campo === 'promo') {
      /* Codex #238 r2 (P1): apagar a promo do input precisa APAGAR no Bling — null puro
         significa "nunca teve" e pula o campo; o limpar explicito vira promoLimpar. */
      var _promoAntes = row.p[mk].promo;
      row.p[mk].promo = v;
      if (v == null && _promoAntes != null) row.p[mk].promoLimpar = true;
      if (v != null) row.p[mk].promoLimpar = false;
    }
    else row.p[mk].preco = v;
    if (row.p[mk].vinc) row.p[mk].alterado = true;
    marcarAlteracaoGrade();
    // margem sobre o preco de venda real (promo, ou preco se nao houver promo)
    var precoVenda = (row.p[mk].promo != null) ? row.p[mk].promo : row.p[mk].preco;
    var cell = inp.closest('.g-cell');
    var cl = classeMargem(row.custo, precoVenda);
    cell.classList.remove('ok', 'thin', 'below', 'semcusto');
    if (cl) cell.classList.add(cl);
    var marg = cell.querySelector('.g-marg');
    if (marg) marg.textContent = textoMargem(row.custo, precoVenda);
    margemDeVerdadeNaCelula(cell, 700);   /* 2.1.38: refaz a MC desta célula quando a pessoa para de digitar */
    if (_detalhes[ri]) _detalhes[ri].atualizar(700);
    atualizarBtnSalvarGrade();
  }

  /* 2.1.44 — terminou de digitar: o POR maior que o DE nao existe em marketplace nenhum (o dono testou R$ 120 com o DE em 49,90). O DE sobe junto */
  function conferirDePorDaCelula(inp) {
    var row = gradeDados[parseInt(inp.dataset.r, 10)], c = row && row.p[inp.dataset.mk], campo = inp.dataset.campo || 'preco', r = esteiraConferirDePor(c, campo);
    if (r === 'menor') { gradeAviso('O DE (' + fmtBRL(c.preco) + ') ficou menor que o POR (' + fmtBRL(c.promo) + ') em ' + inp.dataset.mk + '. Aumente o DE ou diminua o POR.'); return; }
    if (r !== 'subiu') return;
    if (c.vinc) c.alterado = true;
    var de = inp.closest('.g-cell').querySelector('[data-campo="preco"]'); if (de) de.value = fmtNum(c.preco);
    gradeAviso('O POR passou do DE em ' + inp.dataset.mk + ': o DE subiu pra ' + fmtBRL(c.preco) + ' (30% acima). Se quiser outro, \u00e9 s\u00f3 digitar.');
  }

  function onEditCat(sel) {
    var ri = parseInt(sel.dataset.r, 10);
    var mk = sel.dataset.mk;
    var row = gradeDados[ri];
    if (!row || !row.p[mk]) return;
    row.p[mk].cat = sel.value;
    row.p[mk].catAlterada = true;
    row.p[mk].catML = catMLDaCategoria(mk, sel.value);
    margemDeVerdadeNaCelula(sel.closest ? sel.closest('.g-cell') : null, 0);   /* 2.1.39: outra categoria, outra comissão */
    sel.classList.toggle('vazia', !sel.value);
    marcarAlteracaoGrade();
    atualizarBtnSalvarGrade();   /* Codex #238: edicao SO de categoria escondia o botao Salvar */
  }

  function destacarBaseIgualar(ri, mk) {
    var wrap = document.getElementById('gradeWrap');
    if (!wrap) return;
    // remove destaque anterior da mesma linha
    wrap.querySelectorAll('.g-cell.g-base[data-cellr="' + ri + '"]').forEach(function (el) { el.classList.remove('g-base'); });
    var cell = wrap.querySelector('.g-cell[data-cellr="' + ri + '"][data-cellmk="' + escId(mk) + '"]');
    if (cell) cell.classList.add('g-base');
    // atualiza o rotulo do botao igualar dessa linha
    var btn = wrap.querySelector('.g-copiar[data-r="' + ri + '"]');
    if (btn) btn.textContent = '\u21c4 igualar de ' + mk.slice(0, 6);
  }

  function copiarProdutoGrade(ri) {
    var row = gradeDados[ri];
    if (!row) return;
    var basePreco = null, basePromo = null, baseCat = null, baseMk = null;
    // 1) usa o marketplace da ultima celula focada nesta linha, se tiver preco
    var mkEscolhido = gradeBaseIgualar[ri];
    if (mkEscolhido && row.p[mkEscolhido] && row.p[mkEscolhido].preco != null) {
      var cb = row.p[mkEscolhido];
      basePreco = cb.preco; basePromo = cb.promo; baseCat = cb.cat; baseMk = mkEscolhido;
    } else {
      // 2) fallback: primeira coluna com preco
      for (var i = 0; i < GRADE_MK.length; i++) {
        var c = row.p[GRADE_MK[i]];
        if (c && (c.vinc || c.ativar) && c.preco != null) { basePreco = c.preco; basePromo = c.promo; baseCat = c.cat; baseMk = GRADE_MK[i]; break; }
      }
    }
    if (basePreco == null) { gradeAviso('Clique no preco do marketplace que sera a base e preencha, depois clique igualar.'); return; }
    esteiraCopiarNaLinha(row, { mk: baseMk, preco: basePreco, promo: basePromo, cat: baseCat }, GRADE_MK, ambDoIgualar(false));
    var _pML = (basePromo != null) ? basePromo : basePreco; if (mlAlvo()) esteiraPorPrecoML(row.ml, { c: _pML, p: _pML });   /* 2.1.63 */
    marcarAlteracaoGrade();
    renderGrade();
    atualizarBtnSalvarGrade();
    gradeAviso('Igualado a partir de ' + (baseMk || 'base') + ' (R$ ' + fmtNum(basePreco) + ') em "' + (row.sku || 'produto') + '".');
  }

  /* 2.1.54 — TODAS AS LINHAS DE UMA VEZ (o dono: "senão eu tenho q ir linha por linha, clicando IGUALAR TODOS"): a conta e os textos sao do
     ct-esteira-geral.js. Vale nos marcados (sem nenhum, em todas as linhas) e nas lojas de "marketplaces". */
  function ambDoIgualar(geral) {
    return { geral: geral, catML: catMLDaCategoria, temCategoria: function (mk, nome) { return (gradeCats[mk] || []).some(function (x) { return x.nome === nome; }); } };
  }
  function atualizarBtnGeral() {
    var bt = document.getElementById('gGeralAtivar');
    if (!bt) return;
    var onde = esteiraLinhasDoGeral(gradeDados, gradeMarcados), r = esteiraRotuloAtivar(esteiraContarGeral(onde.linhas, mkAlvoLista()), onde.marcadas, onde.linhas.length);
    bt.style.display = r ? '' : 'none';
    if (!r) return;
    bt.textContent = r.texto; bt.title = r.titulo;
    bt.classList.toggle('g-geral-tira', r.tirar);
  }
  function ativarGeral() {
    var onde = esteiraLinhasDoGeral(gradeDados, gradeMarcados), lojas = mkAlvoLista(), txt = '';
    if (esteiraContarGeral(onde.linhas, lojas).faltam) {
      var r = esteiraAtivarGeral(onde.linhas, lojas);
      txt = r.lojas + ' loja(s) ativada(s) em ' + r.skus + ' SKU(s). Agora preencha o pre\u00e7o numa coluna e clique no "copiar pras outras" dela.';
    } else {
      var n = esteiraTirarVazias(onde.linhas, lojas);
      if (!n) return;
      txt = n + ' loja(s) nova(s) sem pre\u00e7o desativada(s).';
    }
    marcarAlteracaoGrade();
    renderGrade();
    atualizarBtnSalvarGrade();
    gradeAviso(txt);
  }
  function igualarGeral(origem) {
    var onde = esteiraLinhasDoGeral(gradeDados, gradeMarcados), lojas = mkAlvoLista(), comML = mlAlvo() && GRADE_MK.indexOf(origem) >= 0, p = esteiraPlanoIgualar(onde.linhas, origem, lojas, esteiraPrecoDe, comML ? esteiraTrocasNoML : null);
    if (!p.precos) { gradeAviso(esteiraResumoIgualar(p, origem)); return; }
    if ((p.trocas || p.anunciosML) && !confirm(esteiraPerguntaIgualar(p, origem))) return;
    p.itens.forEach(function (x) {
      esteiraCopiarNaLinha(x.row, x.base, lojas, ambDoIgualar(true));
      var v = (x.base.promo != null) ? x.base.promo : x.base.preco; if (comML) esteiraPorPrecoML(x.row.ml, { c: v, p: v });
    });
    marcarAlteracaoGrade();
    renderGrade();
    atualizarBtnSalvarGrade();
    gradeAviso(esteiraResumoIgualar(p, origem));
  }

  function desfazerGrade() {
    if (!gradeSnapshot) return;
    if (gradeTemAlteracao && !confirm('CANCELAR TUDO: perder as alteracoes nao salvas e voltar aos valores do Bling?')) return;
    gradeDados = JSON.parse(JSON.stringify(gradeSnapshot));
    gradeTemAlteracao = false;
    gradeOrigemRi = null;
    gradeModoOrigem = false;
    gradeMarcados = {};
    gradeMkAlvo = {};
    gradeBaseIgualar = {};
    var _btnDefC = document.getElementById('gAcDefOrigem');
    if (_btnDefC) { _btnDefC.style.background = '#132a4a'; _btnDefC.style.color = '#7fb2ff'; _btnDefC.textContent = '\u25c9 definir origem'; }
    renderGrade();
    atualizarBtnSalvarGrade();
    atualizarContadorAcoes();
    gradeAviso('Tudo cancelado: a grade voltou aos valores do Bling, sem marcados e sem origem.');
  }

  function mkAlvoLista() {
    // se nenhum marketplace escolhido, usa todos os visiveis
    var escolhidos = Object.keys(gradeMkAlvo).filter(function (k) { return gradeMkAlvo[k]; });
    return escolhidos.length ? GRADE_MK.filter(function (mk) { return gradeMkAlvo[mk]; }) : GRADE_MK.slice();
  }

  /* 2.1.63: o Mercado Livre entra no copiar, igualar, colar e reajustar quando a coluna dele esta na tela e ele esta escolhido em "marketplaces" (ou nenhum esta) */
  function mlAlvo() {
    return !!gradeLojaML && !gradeMkOcultos[gradeLojaML.texto] && (!!gradeMkAlvo.__ml || !Object.keys(gradeMkAlvo).some(function (k) { return gradeMkAlvo[k]; }));
  }

  function atualizarContadorAcoes() {
    var n = Object.keys(gradeMarcados).filter(function (k) { return gradeMarcados[k]; }).length;
    var sel = document.getElementById('gAcSel');
    if (sel) sel.textContent = n + ' marcados';
    var org = document.getElementById('gAcOrigem');
    if (org) {
      if (gradeOrigemRi != null && gradeDados[gradeOrigemRi]) org.textContent = 'origem: ' + (gradeDados[gradeOrigemRi].sku || 'linha ' + (gradeOrigemRi + 1));
      else org.textContent = 'origem: nenhuma';
    }
    var btnLimpaOrg = document.getElementById('gAcLimparOrigem');
    if (btnLimpaOrg) btnLimpaOrg.style.display = (gradeOrigemRi != null && gradeDados[gradeOrigemRi]) ? '' : 'none';
    var btnColar = document.getElementById('gAcColar');
    if (btnColar) {
      var pode = (gradeOrigemRi != null && n > 0);
      btnColar.disabled = !pode;
      btnColar.style.opacity = pode ? '1' : '.5';
      btnColar.style.cursor = pode ? 'pointer' : 'default';
    }
    atualizarBtnGeral();
    var btnMk = document.getElementById('gAcMk');
    if (btnMk) {
      var escolhidos = Object.keys(gradeMkAlvo).filter(function (k) { return gradeMkAlvo[k]; });
      btnMk.textContent = 'marketplaces: ' + (escolhidos.length ? escolhidos.length + ' escolhido(s)' : 'todos') + ' \u25be';
    }
  }

  function colarOrigemNosMarcados() {
    if (gradeOrigemRi == null) { gradeAviso('Defina a origem: clique numa linha primeiro.'); return; }
    var marcados = Object.keys(gradeMarcados).filter(function (k) { return gradeMarcados[k]; }).map(Number);
    if (!marcados.length) { gradeAviso('Marque os produtos destino (checkbox) antes de colar.'); return; }
    var modelo = gradeDados[gradeOrigemRi];
    var alvos = mkAlvoLista();
    var totalCop = 0, totalAtiv = 0, nDest = 0;
    marcados.forEach(function (destinoRi) {
      if (destinoRi === gradeOrigemRi) return;
      var destino = gradeDados[destinoRi];
      if (!destino) return;
      nDest++;
      alvos.forEach(function (mk) {
        var cm = modelo.p[mk];
        if (!cm || (!cm.vinc && !cm.ativar)) return;
        if (cm.preco == null && cm.promo == null && !cm.cat && !cm.promoLimpar) return;   /* ACERTO: limpar promo é mudança */
        if (!destino.p[mk]) destino.p[mk] = { vinc: false };
        var cd = destino.p[mk];
        if (!cd.vinc) { cd.ativar = true; totalAtiv++; }
        if (cm.preco != null) cd.preco = cm.preco;
        /* Codex #269: eu deixei a cópia PASSAR quando a origem tinha promoLimpar, mas não
           propagava nada — o destino era reportado como copiado e ficava com a promo velha. */
        if (cm.promoLimpar) { cd.promo = null; cd.promoLimpar = true; }
        else if (cm.promo != null) { cd.promo = cm.promo; cd.promoLimpar = false; }
        if (cm.cat && (gradeCats[mk] || []).some(function (x) { return x.nome === cm.cat; })) {
          cd.cat = cm.cat; cd.catAlterada = true; cd.catML = catMLDaCategoria(mk, cm.cat);
        }
        if (cd.vinc) cd.alterado = true;
        totalCop++;
      });
      if (mlAlvo() && modelo.ml) totalCop += esteiraPorPrecoML(destino.ml, { c: modelo.ml.precoC, p: modelo.ml.precoP });   /* 2.1.63: o Classico no Classico, o Premium no Premium */
    });
    if (!totalCop) { gradeAviso('Nada copiado (origem sem precos/categorias nos marketplaces alvo).'); return; }
    marcarAlteracaoGrade();
    renderGrade();
    atualizarBtnSalvarGrade();
    atualizarContadorAcoes();
    gradeAviso('Copiado de "' + (modelo.sku || 'origem') + '" para ' + nDest + ' produto(s): ' + totalCop + ' celula(s)' + (totalAtiv ? ', ' + totalAtiv + ' vinculo(s) novo(s)' : '') + '. Revise e salve.');
  }

  function aplicarReajusteMarcados() {
    var marcados = Object.keys(gradeMarcados).filter(function (k) { return gradeMarcados[k]; }).map(Number);
    if (!marcados.length) { gradeAviso('Marque os produtos (checkbox) para aplicar o reajuste.'); return; }
    var val = parseFloat(document.getElementById('gAcVal').value) || 0;
    var tipo = document.getElementById('gAcTipo').value;
    var alvoPreco = document.getElementById('gAcAlvoPreco').value; // ambos|preco|promo
    var alvos = mkAlvoLista();
    if (!(val > 0)) { gradeAviso('Digite o valor do reajuste (maior que zero) antes de aplicar.'); return; }

    function reaj(v) {
      if (v == null) return null;
      if (tipo === 'pct-up') v = v * (1 + val / 100);
      else if (tipo === 'pct-dn') v = v * (1 - val / 100);
      else if (tipo === 'rs-up') v = v + val;
      else if (tipo === 'rs-dn') v = v - val;
      return Math.round(v * 100) / 100;
    }

    var n = 0, misturados = 0;
    marcados.forEach(function (ri) {
      var row = gradeDados[ri];
      if (!row) return;
      /* 2.1.63: o ML tem um preco so, o que o cliente paga: "So o DE" nao mexe nele */
      if (mlAlvo() && alvoPreco !== 'preco') { var rm = esteiraReajustarML(row.ml, reaj); n += rm.n; misturados += rm.misturados; }
      alvos.forEach(function (mk) {
        var c = row.p[mk];
        if (!c || (!c.vinc && !c.ativar)) return;
        if (alvoPreco === 'ambos' || alvoPreco === 'preco') { if (c.preco != null) { c.preco = reaj(c.preco); if (c.vinc) c.alterado = true; n++; } }
        if (alvoPreco === 'ambos' || alvoPreco === 'promo') { if (c.promo != null) { c.promo = reaj(c.promo); if (c.vinc) c.alterado = true; n++; } }   /* Codex #238 r3: So Promo mutava e reportava "nada ajustado" sem re-renderizar */
      });
    });
    var txtMist = misturados ? ' No Mercado Livre, ' + misturados + ' ficou de fora: os an\u00fancios daquele tipo t\u00eam pre\u00e7os diferentes entre si. Digite o pre\u00e7o na coluna.' : '';
    if (!n) { gradeAviso('Nenhum preco para reajustar nos marcados/marketplaces alvo.' + txtMist); return; }
    marcarAlteracaoGrade();
    renderGrade();
    atualizarBtnSalvarGrade();
    atualizarContadorAcoes();
    var sinal = (tipo.indexOf('up') !== -1) ? '+' : '-';
    var unid = (tipo.indexOf('pct') !== -1) ? '%' : ' R$';
    gradeAviso('Reajuste ' + sinal + val + unid + ' aplicado em ' + marcados.length + ' produto(s) (' + alvoPreco + '). Revise as margens e salve.' + txtMist);
  }

  /* 2.1.43 — o card "3 · Preco pelo lucro": a conta e do servidor, a escolha de produtos e lojas e do ct-esteira-preco.js. A grade fica travada
     enquanto calcula (senao o preco digitado no meio seria trocado sem aviso). */
  async function preencherPeloLucro() {
    var campo = document.getElementById('gAcLucro'), em = (document.getElementById('gAcLucroEm') || {}).value === 'rs' ? 'rs' : 'pct', alvo = esteiraAlvoDoLucro(campo.value, em);
    if (campo.style) campo.style.borderColor = (alvo == null) ? '#ef4444' : '#363c4a';
    var linhas = Object.keys(gradeMarcados).filter(function (k) { return gradeMarcados[k]; }).map(function (k) { return gradeDados[Number(k)]; }).filter(Boolean);
    if (alvo == null) { gradeAviso(String(campo.value || '').trim() ? (em === 'rs' ? 'O lucro em R$ vai de 0,01 a 9.999.' : 'O lucro vai de 1 a 99.') : 'Digite o lucro que voc\u00ea quer no campo antes de calcular.'); if (campo.focus) campo.focus(); return; }
    if (!linhas.length) { gradeAviso('Marque os produtos (checkbox) para calcular o preco.'); return; }
    var ger = _gradeGen, vale = function () { return ger === _gradeGen && !!gradeOverlay; };
    gradeTravar(true); gradeAviso('Calculando o preco de ' + linhas.length + ' produto(s)...');
    var r = null;
    try {
      r = await esteiraPreencherPeloLucro({ alvo: alvo, em: em, linhas: linhas, lojas: mkAlvoLista(), canalDe: esteiraCanalDoMarketplace, vale: vale,
        comML: mlAlvo(),
        andou: function (i, n) { if (vale()) gradeAviso('Calculando o preco: ' + i + ' de ' + n + '...'); },
        pedir: function (row, a, canais) {
          return cadastroDaLinha(row, (canais.indexOf('ml') >= 0 || canais.indexOf('amazon') >= 0) && !(row.ml && row.ml.catML)).then(function (c) {
            var msg = { tipo: 'TB_PRECO_PELA_MARGEM', sku: row.sku, alvo: a, em: em, canais: canais, categoria_ml: (row.ml && row.ml.catML) || c.catML || '',
              cadastro: { custo: (c.custo != null) ? c.custo : (row.custoFonte !== 'servidor' ? row.custo : null), peso_g: c.peso_g, cm3: c.cm3, nome: c.nome || row.nome } };
            return new Promise(function (ok) { try { chrome.runtime.sendMessage(msg, function (x) { void chrome.runtime.lastError; ok(x || null); }); } catch (e) { ok(null); } });
          });
        } });
    } catch (e) { r = null; }
    if (!vale()) return;
    gradeTravar(false);
    if (!r) { gradeAviso('Nao consegui calcular os precos. Tente de novo.'); return; }
    if (r.preenchidos) { marcarAlteracaoGrade(); renderGrade(); atualizarBtnSalvarGrade(); atualizarContadorAcoes(); }
    gradeAviso(esteiraResumoDoLucro(r, alvo, em));
  }

  function abrirSeletorMkAlvo() {
    var painelCfg = document.getElementById('gradeMkAlvoBox');
    if (painelCfg) { painelCfg.remove(); return; }
    painelCfg = document.createElement('div');
    painelCfg.id = 'gradeMkAlvoBox';
    painelCfg.style.cssText = 'position:absolute;top:96px;right:18px;z-index:11;background:#1e222c;border:1px solid #363c4a;border-radius:8px;padding:12px;box-shadow:0 8px 24px rgba(0,0,0,.5);min-width:200px';
    var titulo = document.createElement('div');
    titulo.textContent = 'Aplicar copia/reajuste em:';
    titulo.style.cssText = 'font-weight:600;font-size:12px;margin-bottom:8px;color:#e7e9ee';
    painelCfg.appendChild(titulo);
    var linTodos = document.createElement('label');
    linTodos.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px;color:#8fb3ff;cursor:pointer;border-bottom:1px solid #2a2f3a;margin-bottom:4px';
    var chkTodos = document.createElement('input');
    chkTodos.type = 'checkbox';
    chkTodos.checked = Object.keys(gradeMkAlvo).filter(function (k) { return gradeMkAlvo[k]; }).length === 0;
    chkTodos.addEventListener('change', function () {
      if (chkTodos.checked) { gradeMkAlvo = {}; abrirSeletorMkAlvo(); abrirSeletorMkAlvo(); atualizarContadorAcoes(); }
    });
    linTodos.appendChild(chkTodos);
    linTodos.appendChild(document.createTextNode('TODOS os marketplaces'));
    painelCfg.appendChild(linTodos);
    (gradeLojaML && !gradeMkOcultos[gradeLojaML.texto] ? ['__ml'] : []).concat(GRADE_MK).forEach(function (mk) {
      var lin = document.createElement('label');
      lin.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px;color:#c9cdd6;cursor:pointer';
      var chk = document.createElement('input');
      chk.type = 'checkbox';
      var nomeMk = (mk === '__ml') ? 'Mercado Livre' : mk;
      chk.checked = !!gradeMkAlvo[mk];
      chk.addEventListener('change', function () {
        if (chk.checked) gradeMkAlvo[mk] = true; else delete gradeMkAlvo[mk];
        atualizarContadorAcoes();
      });
      lin.appendChild(chk);
      lin.appendChild(document.createTextNode(nomeMk));
      painelCfg.appendChild(lin);
    });
    var nota = document.createElement('div');
    nota.textContent = 'Marque marketplaces especificos, ou deixe "TODOS".';
    nota.style.cssText = 'font-size:10px;color:#6b7280;margin-top:8px';
    painelCfg.appendChild(nota);
    gradeOverlay.appendChild(painelCfg);
  }

  var gradeTemAlteracao = false;
  function marcarAlteracaoGrade() { gradeTemAlteracao = true; }
  function atualizarBtnSalvarGrade() {
    var btn = document.getElementById('gradeBtnSalvar');
    if (!btn) return;
    // conta alteracoes e abaixo-do-piso
    var nAlt = 0, nBelow = 0, nNovo = 0;
    gradeDados.forEach(function (row) {
      GRADE_MK.forEach(function (mk) {
        var c = row.p[mk];
        if (!c) return;
        var ehNovo = (!c.vinc && c.ativar);
        var ehEdicao = (c.vinc && (c.alterado || c.catAlterada));
        if (ehNovo) { nNovo++; nAlt++; }
        else if (ehEdicao) nAlt++;
        var precoVenda = (c.promo != null) ? c.promo : c.preco;
        if ((ehNovo || c.alterado) && precoVenda != null && classeMargem(row.custo, precoVenda) === 'below') nBelow++;
      });
    });
    esteiraMudancasML(gradeDados).forEach(function (m) { nAlt++; if (classeMargem(m.custo, m.preco) === 'below') nBelow++; });   /* 2.1.61 */
    var box = document.getElementById('gradeSalvarBox');
    if (box) box.style.display = gradeTemAlteracao ? 'block' : 'none';
    atualizarBtnGeral();   /* digitou um preco: a loja nova deixou de estar vazia */
    if (nBelow > 0) {
      btn.disabled = true; btn.style.opacity = '.5'; btn.style.cursor = 'default';
      btn.textContent = '\u26A0 ' + nBelow + ' abaixo do piso';
      btn.style.background = '#7f1d1d';
    } else {
      btn.disabled = false; btn.style.opacity = '1'; btn.style.cursor = 'pointer';
      var txt = '\uD83D\uDCBE Salvar ' + nAlt + (nNovo > 0 ? ' (' + nNovo + ' novo)' : '') + ' \u25be';
      btn.textContent = txt;
      btn.style.background = '#2ea043';
    }
  }

  function escId(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ---- Carregar custos: GET /Api/v3/produtos/{id} -> fornecedores[padrao].precoCusto ----
  async function buscarCustoProduto(idp) {
    return custoDoProdutoV3(await lerProdutoV3(idp, true));
  }
  function custoDoProdutoV3(data) {
    var forns = (data && data.fornecedores) || [];
    if (!forns.length) return { custo: null, temFornecedor: false, erro: false };
    var escolhido = null;
    for (var i = 0; i < forns.length; i++) { if (forns[i].padrao) { escolhido = forns[i]; break; } }
    if (!escolhido) escolhido = forns[0];
    var c = escolhido.precoCusto;
    var num = (typeof c === 'number') ? c : precoNum(c);
    // tem fornecedor mas custo zerado/vazio = ERRO de cadastro
    var custoErro = (num == null || num === 0);
    return { custo: (num != null && num !== 0 ? Math.round(num * 100) / 100 : null), temFornecedor: true, erro: custoErro };
  }

  var _custosCarregando = false;   /* Codex #238 r2 (P1): salvar durante o fetch de custos
     passava pelo piso com custo null — o salvar espera o carregamento terminar */
  /* o botao "Ler custos de novo": o custo corrigido no Bling com a grade aberta entra na coluna, no piso do Salvar e no lucro de cada loja */
  function relerCustosGrade() {
    if (_custosCarregando) return;
    _cadastros = {}; _filaDaMargem = null;
    gradeDados.forEach(function (row) { row.custo = null; row.custoErro = false; row.custoMotivo = ''; row.custoLendo = true; });
    renderGrade();
    return carregarCustosGrade();
  }
  var CAMPOS_DO_CUSTO = ['custo', 'custoFonte', 'custoErro', 'temFornecedor', 'custoMotivo', 'custoBuscaFalhou', 'custoLendo'];
  async function carregarCustosGrade() {
    pararPedido = false;   /* ACERTO (Codex #238 r4): apos um Stop a flag ficava armada e o mapaComLimite rejeitava TUDO ate o F5 */
    var btn = document.getElementById('gradeBtnCustos'), ger = _gradeGen, linhas = gradeDados.slice();
    if (!linhas.length) return;
    if (btn) { btn.disabled = true; btn.style.opacity = '.6'; btn.style.cursor = 'default'; }
    gradeAviso('');
    var total = linhas.length, feitos = 0, semForn = 0, kitsSem = [], custoErro = 0, buscaFalhou = 0;
    _custosCarregando = true;
    var volta = {};
    var pedirAoServidor = function (msg) { return new Promise(function (ok) { chrome.runtime.sendMessage(msg, function (r) { void chrome.runtime.lastError; ok(r || null); }); }); };
    /* ACERTO (Codex #238 r3): busca FALHADA (rede/HTTP) e diferente de produto SEM FORNECEDOR — a primeira deixa o piso custo+10% cego sem
       ninguem saber. Marca a linha e o salvar trava enquanto houver falha (sem-fornecedor segue passando). */
    var falhou = function (row) { row.custo = null; row.custoFonte = 'erro'; row.custoMotivo = 'n\u00e3o consegui ler no Bling agora'; row.custoLendo = false; row.custoBuscaFalhou = true; buscaFalhou++; };

    var ler = async function (row) {
      if (btn) btn.textContent = 'Lendo custos ' + (++feitos) + '/' + total + '...';
      try {
        var res = await esteiraCustoQueFaltou(await buscarCustoProduto(row.idp), row, volta, pedirAoServidor);
        row.custoBuscaFalhou = false;
        row.custoLendo = false;
        row.custo = res.custo;
        row.custoErro = res.erro;
        row.temFornecedor = res.temFornecedor;
        row.custoFonte = res.doServidor ? 'servidor' : row.kit ? 'kit' : 'simples';
        row.custoMotivo = res.motivo || '';
        if (res.erro) custoErro++;
        else if (res.custo == null) { if (row.kit) kitsSem.push(row.sku + ': ' + row.custoMotivo); else semForn++; }
      } catch (e) { falhou(row); }
      if (ger === _gradeGen) pintarCusto(row);
    }, andando = [];
    try { await mapaComLimite(linhas, 4, function (row) { var p = ler(row); andando.push(p); return p; }); }
    catch (e) { await Promise.all(andando); }   /* PARAR no meio: (Codex #2348) as leituras que ja sairam terminam ANTES de fechar a conta e soltar o botao — senao
         escreviam depois, por cima da leitura seguinte. O que nem saiu cai na linha de baixo */
    if (ger !== _gradeGen) return;   /* outra grade foi aberta: quem cuida dela e a leitura dela */
    linhas.forEach(function (row) { if (row.custoLendo) falhou(row); });

    /* Codex #238 r3 (P1): custo nao e coisa que o Desfazer deva desfazer — a copia do "cancelar tudo" aprende o que foi lido, e tambem a grade que
       ja voltou por ele no meio da leitura */
    var lidos = {};
    linhas.forEach(function (row) { lidos[row.idp] = row; });
    [gradeDados, gradeSnapshot || []].forEach(function (l) { l.forEach(function (r2) { var u = lidos[r2.idp]; if (u && u !== r2) CAMPOS_DO_CUSTO.forEach(function (k) { r2[k] = u[k]; }); }); });
    _custosCarregando = false;
    gradeDados.forEach(pintarCusto);
    atualizarBtnSalvarGrade();   /* o piso, agora com o custo lido */
    if (btn) { btn.disabled = false; btn.style.opacity = ''; btn.style.cursor = 'pointer'; btn.textContent = '\u21bb Ler custos de novo'; }
    var avisos = [];
    if (buscaFalhou) avisos.push('\u26A0 ' + buscaFalhou + ' SKU(s) com FALHA ao buscar o custo (rede/Bling) - clique em "Ler custos de novo"; salvar fica bloqueado ate resolver');
    if (custoErro) avisos.push(custoErro + ' SKU(s) com FORNECEDOR mas SEM custo (erro de cadastro - vermelho na coluna Custo)');
    if (kitsSem.length) avisos.push(kitsSem.length + ' kit(s) sem custo - ' + kitsSem.slice(0, 2).join('; ') + (kitsSem.length > 2 ? '; e mais ' + (kitsSem.length - 2) : ''));
    if (semForn) avisos.push(semForn + ' sem fornecedor (custo em branco - normal p/ pai de varia\u00e7\u00e3o)');
    if (avisos.length) gradeAviso(avisos.join(' \u00b7 '));
  }

  /* o custo chegou: pinta a celula dele e a cor do piso nas lojas da linha, sem redesenhar a grade (quem esta digitando nao perde o campo) */
  function pintarCusto(row) {
    var wrap = document.getElementById('gradeWrap'), ri = gradeDados.indexOf(row), tr = wrap && ri >= 0 && wrap.querySelector('tr[data-linha="' + ri + '"]');
    if (!tr) return;
    tr.querySelector('.g-custo').outerHTML = celulaDoCusto(row);
    tr.querySelectorAll('.g-cell').forEach(function (cel) {
      var c = row.p[cel.dataset.cellmk], venda = c ? (c.promo != null ? c.promo : c.preco) : null, cl = classeMargem(row.custo, venda), marg = cel.querySelector('.g-marg');
      cel.classList.remove('ok', 'thin', 'below', 'semcusto');
      if (cl) cel.classList.add(cl);
      if (marg && !esteiraCanalDoMarketplace(cel.dataset.cellmk)) marg.textContent = textoMargem(row.custo, venda);   /* loja sem tabela de taxas: nao tem o lucro do servidor */
    });
  }

  // sincroniza precos direto do painel: SKUs selecionados x marketplaces ticados
  async function sincronizarPrecosSelecionados() {
    if (rodando || ocupado) { log('Aguarde a operacao atual terminar.', 'aviso'); return; }
    var ids = idsProdutosSelecionados();
    if (!ids.length) { log('Selecione os SKUs na listagem primeiro.', 'aviso'); return; }
    var marcadas = lojasEscolhidas();
    if (!marcadas.length) { log('Marque os marketplaces (na lista) para sincronizar o preco.', 'aviso'); return; }
    // remove ML/MercadoShops (gestao de anuncios a parte) do sync direto
    marcadas = marcadas.filter(function (mk) { return !/mercado\s*shops|^\s*mlivre\s*$|mercado\s*livre/i.test(mk); });
    if (!marcadas.length) { log('Os marketplaces marcados (ML/MercadoShops) nao entram no sync direto de preco.', 'aviso'); return; }

    ocupado = true;
    atualizarPill('\uD83D\uDD04 Sincronizando precos...');
    log('=== SINCRONIZAR PRECOS: ' + ids.length + ' SKU(s) x ' + marcadas.length + ' marketplace(s) ===');
    log('(empurra o preco JA salvo no Bling; nao reexporta imagens/atributos)');
    try {
      var lojas = await obterLojasSync();
      var okT = 0, erroT = 0;
      for (var i = 0; i < marcadas.length; i++) {
        var mk = marcadas[i];
        var loja = acharLojaSync(lojas, mk);
        if (loja && loja.__ambiguo) { erroT++; log('   [ERRO] ' + mk + ': nome bate com mais de uma loja (' + loja.__ambiguo.join(', ') + ') — renomeie no Bling ou sincronize por la', 'erro'); continue; }
        if (!loja) { erroT++; log('   [ERRO] ' + mk + ': loja nao encontrada', 'erro'); continue; }
        try {
          var res = await sincronizarPrecoLoja(loja, ids);
          if (res.ok) { okT++; log('   [OK] ' + mk + ' - ' + ids.length + ' produto(s)' + (res.async ? ' (assincrono, confira a area de gestao)' : ''), 'ok'); }
          else { erroT++; log('   [ERRO] ' + mk + ': ' + (res.msg || 'falha'), 'erro'); }
        } catch (e) {
          erroT++; log('   [ERRO] ' + mk + ': ' + (e && e.message || e), 'erro');
        }
        await espera(400);
      }
      log('=== SINCRONIZACAO: ' + okT + ' loja(s) OK, ' + erroT + ' com erro ===', erroT ? 'aviso' : 'ok');
    } catch (e) {
      log('Falha na sincronizacao: ' + (e && e.message || e), 'erro');
    }
    ocupado = false;
    atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
  }

  /* 2.1.41 — sincronizar ESTOQUE: SKUs marcados x marketplaces ticados, deposito Geral, pela janela do proprio Bling (ct-esteira-estoque.js) */
  async function sincronizarEstoqueSelecionados() {
    if (rodando || ocupado) { log('Aguarde a operacao atual terminar.', 'aviso'); return; }
    var ids = idsProdutosSelecionados(), lojas = lojasEscolhidas();
    if (!ids.length) { log('Selecione os SKUs na listagem primeiro.', 'aviso'); return; }
    if (!lojas.length) { log('Marque os marketplaces (na lista) para sincronizar o estoque.', 'aviso'); return; }
    if (typeof esteiraEnviarEstoque !== 'function') { log('Recarregue a pagina: a peca do estoque nao carregou.', 'erro'); return; }
    rodando = true; pararPedido = false; atualizarBotoes();
    var enviadas = [], falhas = [], fora = [];
    try {
      var check = await preChecarVinculos(lojas);
      log('=== SINCRONIZAR ESTOQUE: ' + ids.length + ' SKU(s) x ' + lojas.length + ' marketplace(s), deposito Geral ===');
      log('(manda o estoque que JA esta no Bling)');
      for (var i = 0; i < lojas.length; i++) {
        if (pararPedido) { log('Interrompido: ' + lojas.slice(i).join(', ') + ' nao foram enviados.', 'aviso'); break; }
        var nome = lojas[i], info = check.falhou ? null : check.porMarketplace[nome], semVinculo = info ? info.idsFaltando : [];
        if (info && info.tem === 0) { fora.push(nome); log('[PULADO] ' + nome + ' - nenhum dos SKUs tem vinculo nesta loja.', 'aviso'); continue; }
        atualizarPill('\uD83D\uDCE6 ' + (i + 1) + '/' + lojas.length + ' ' + nome);
        try {
          if (semVinculo.length) { alternarSelecao(semVinculo, false); await espera(600); log('   (' + nome + ': ' + semVinculo.length + ' SKU(s) sem vinculo ficam de fora)', 'aviso'); }
          await esteiraEnviarEstoque(nome, { doc: document, visivel: visivel, txt: txt, setSelect: setSelect, espera: espera, esperarPor: esperarPor, resolverLoja: resolverLojaNoSelect,
            resolverDeposito: resolverDeposito, dialogoCom: dialogoVisivelContendo, botao: botaoNoDialogo, parar: function () { return pararPedido; } });
          enviadas.push(nome); log('[ENVIADO] ' + nome, 'ok');
        } catch (e) { falhas.push(nome); log('[NAO FOI] ' + nome + ' - ' + (e && e.message || e), 'erro'); }
        if (semVinculo.length) { alternarSelecao(semVinculo, true); await espera(400); }
        await espera(PAUSA_ENTRE_MS);
      }
    } catch (e) { log(/interrompido/.test(String(e)) ? 'Interrompido: nada mais foi enviado.' : 'Falha ao sincronizar o estoque: ' + (e && e.message || e), 'erro'); }
    alternarSelecao(ids, true);
    rodando = false; atualizarBotoes(); atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
    log('=== ESTOQUE: ' + enviadas.length + ' enviada(s), ' + falhas.length + ' nao foi(ram), ' + fora.length + ' pulada(s) ===', falhas.length ? 'aviso' : 'ok');
    if (enviadas.length) log('O Bling processa em segundo plano: o resultado de cada loja aparece no quadro "Processo concluido", no canto da tela.', 'aviso');
  }

  // ---- Sincronizar precos pro marketplace (empurra preco ja salvo no Bling) ----
  // reusa listarLojasVirtuaisAtivas para obter idLoja+idIntegracao por marketplace
  var gradeLojasSync = null;

  async function obterLojasSync() {
    if (gradeLojasSync) return gradeLojasSync;
    var r = await fetch('https://www.bling.com.br/services/produtos.server.php?f=listarLojasVirtuaisAtivas', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest' },
      body: 'xajax=listarLojasVirtuaisAtivas&xajaxr=' + Date.now() +
        '&xajaxargs[]=' + encodeURIComponent('<xjxobj></xjxobj>') +
        '&xajaxargs[]=listaLojasAtivasGeneralPrice' +
        '&xajaxargs[]=' + encodeURIComponent('Selecione a plataforma')
    });
    var txt = await r.text();
    gradeLojasSync = {};

    // estrategia 1: array dentro de montarListaLojasAtivasAvancado([...])
    var arr = null;
    var m = txt.match(/montarListaLojasAtivasAvancado\((\[[\s\S]*?\])\s*,/);
    if (m) { try { arr = JSON.parse(m[1]); } catch (e) { arr = null; } }

    // estrategia 2: primeiro array JSON que contenha "idIntegracao"
    if (!arr) {
      var m2 = txt.match(/(\[\s*\{[\s\S]*?idIntegracao[\s\S]*?\}\s*\])/);
      if (m2) { try { arr = JSON.parse(m2[1]); } catch (e) { arr = null; } }
    }

    // estrategia 3: extrair cada objeto {..."idIntegracao"...} individualmente
    if (!arr) {
      arr = [];
      var rx = /\{[^{}]*?"idIntegracao"[^{}]*?\}/g, mm;
      while ((mm = rx.exec(txt)) !== null) {
        try { arr.push(JSON.parse(mm[0])); } catch (e) {}
      }
      if (!arr.length) arr = null;
    }

    if (arr && arr.length) {
      arr.forEach(function (l) {
        var chave = String(l.nomeLoja || '').trim().toLowerCase();
        if (chave) gradeLojasSync[chave] = { id: l.id, idIntegracao: l.idIntegracao, tipoIntegracao: l.tipoIntegracao, nomeLoja: l.nomeLoja };
      });
      log('   (lista de lojas lida: ' + Object.keys(gradeLojasSync).length + ' loja(s))');
    } else {
      // diagnostico: mostra o inicio da resposta para entender o formato
      var amostra = String(txt || '').replace(/\s+/g, ' ').slice(0, 200);
      log('   (aviso: nao encontrei a lista de lojas. Resposta comeca com: ' + amostra + ')', 'aviso');
    }
    return gradeLojasSync;
  }

  /* ACERTO (Codex #238 r5, P1 — 1o da fila): o match tolerante pegava a PRIMEIRA loja
     parecida. Com "Amazon" e "Amazon Full" na mesma conta, sincronizar podia empurrar
     preco pra loja ERRADA, em silencio. Agora: exato vence; sem exato, so aceita se o
     parcial for UNICO — ambiguo devolve a lista pra quem chamou avisar e PULAR. */
  function acharLojaSync(lojas, nomeMk) {
    var chave = String(nomeMk || '').trim().toLowerCase();
    if (lojas[chave]) return lojas[chave];
    var candidatos = Object.keys(lojas).filter(function (k) {
      return k.indexOf(chave) !== -1 || chave.indexOf(k) !== -1;
    });
    if (candidatos.length === 1) return lojas[candidatos[0]];
    if (candidatos.length > 1) return { __ambiguo: candidatos.slice() };
    return null;
  }

  function xjxProdutos(ids) {
    var itens = ids.map(function (id, i) { return '<e><k>' + i + '</k><v>' + id + '</v></e>'; }).join('');
    return '<xjxobj>' + itens + '</xjxobj>';
  }

  async function sincronizarPrecoLoja(loja, idsProdutos) {
    var arg = '<xjxobj>' +
      '<e><k>idLoja</k><v>' + loja.id + '</v></e>' +
      '<e><k>idIntegracao</k><v>' + loja.idIntegracao + '</v></e>' +
      '<e><k>integrationType</k><v>' + loja.tipoIntegracao + '</v></e>' +
      '<e><k>formvalues</k><v>' + xjxProdutos(idsProdutos) + '</v></e>' +
      '</xjxobj>';
    var body = 'xajax=sincronizarPrecosEmMassa&xajaxr=' + Date.now() + '&xajaxargs[]=' + encodeURIComponent(arg);
    var r = await fetch('https://www.bling.com.br/services/produtos.server.php?f=sincronizarPrecosEmMassa', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest' },
      body: body
    });
    /* Codex #238 (P1): HTTP de erro, tela de login ou corpo estranho caiam no "ok" e o log
       dizia [OK] sem nada ter sincronizado. Agora: r.ok primeiro, e corpo nao reconhecido
       e FALHA com amostra pro log. So os contratos conhecidos ("" / [] / error:false) passam. */
    if (!r.ok) return { ok: false, msg: 'HTTP ' + r.status + ' na sincronizacao' };
    var txt = await r.text();
    if (!txt || txt === '[]') return { ok: true, async: false };
    try {
      var j = JSON.parse(txt);
      if (j.error === false) return { ok: true, async: !!j.isAsync };
      if (j.error === true) return { ok: false, msg: (j.msg || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() };
      return { ok: false, msg: 'resposta nao reconhecida: ' + txt.slice(0, 120) };
    } catch (e) {}
    return { ok: false, msg: 'resposta nao-JSON (login caiu?): ' + txt.slice(0, 120) };
  }

  // sincroniza preco dos produtos alterados, por marketplace afetado
  async function sincronizarPrecosGrade(plano) {
    var lojas = await obterLojasSync();
    // agrupa: por marketplace -> lista de idProduto que tiveram preco tocado
    var porMk = {};
    plano.forEach(function (p) {
      p.itens.forEach(function (it) {
        if (!porMk[it.mk]) porMk[it.mk] = {};
        porMk[it.mk][p.idp] = true;
      });
    });
    log('--- Sincronizando precos para os marketplaces ---');
    var okT = 0, erroT = 0;
    for (var mk in porMk) {
      if (!porMk.hasOwnProperty(mk)) continue;
      var loja = acharLojaSync(lojas, mk);
      /* ACERTO: alvo nao resolvido agora CONTA como erro (o resumo dizia "0 com erro"
         mesmo sem ter sincronizado nada) e ambiguo PULA em vez de chutar a loja. */
      if (loja && loja.__ambiguo) { erroT++; log('   [ERRO] ' + mk + ': nome bate com mais de uma loja (' + loja.__ambiguo.join(', ') + ') — renomeie no Bling ou sincronize por la', 'erro'); continue; }
      if (!loja) { erroT++; log('   [ERRO] ' + mk + ': loja nao encontrada para sincronizar', 'erro'); continue; }
      var ids = Object.keys(porMk[mk]);
      try {
        var res = await sincronizarPrecoLoja(loja, ids);
        if (res.ok) { okT++; log('   [OK] ' + mk + ' - ' + ids.length + ' produto(s)' + (res.async ? ' (assincrono, confira a area de gestao do Bling)' : ''), 'ok'); }
        else { erroT++; log('   [ERRO] ' + mk + ': ' + (res.msg || 'falha'), 'erro'); }
      } catch (e) {
        erroT++; log('   [ERRO] ' + mk + ': ' + (e && e.message || e), 'erro');
      }
      await espera(400);
    }
    log('--- Sincronizacao de precos: ' + okT + ' loja(s) OK, ' + erroT + ' com erro ---', erroT ? 'aviso' : 'ok');
  }

  /* 2.1.61 — o preco do Classico e do Premium, em todos os anuncios do SKU: o comando do lapis de preco da tela do Bling, que so existe no contexto da pagina (esteira-hook.js).
     → true: segue com o resto da grade; false: para aqui */
  var _salvandoML = false;
  async function salvarNoMercadoLivre(mudancas, temMais) {
    if (_salvandoML) return false;
    _salvandoML = true; gradeTravar(true);
    try {
      var consultar = function (ids) { return pedirAoServidor({ tipo: 'TB_ANUNCIOS_ML', ids: ids }); };
      gradeAviso('Conferindo os an\u00fancios no Mercado Livre...');
      var p = await esteiraPlanoML(mudancas, consultar);
      if (!p.vai.length && !p.fora.length) { gradeAviso('Os an\u00fancios do Mercado Livre j\u00e1 est\u00e3o nesse pre\u00e7o.'); return true; }
      if (!p.vai.length) return temMais ? confirm('MERCADO LIVRE: nenhum an\u00fancio vai mudar.\n\n' + esteiraForaML(p.fora) + '\n\nSalvar os outros marketplaces assim mesmo?') : (alert('MERCADO LIVRE: nenhum an\u00fancio foi mudado.\n\n' + esteiraForaML(p.fora)), false);
      if (!confirm(esteiraPerguntaML(p))) { gradeAviso('Nada foi salvo.'); return false; }
      var r = await esteiraGravarML(p.vai, { mudar: mudarPrecoNoBling, consultar: consultar, espera: espera, andou: function (n, de) { gradeAviso('Mercado Livre: mudando ' + n + ' de ' + de + '...'); } });
      esteiraGravouML(gradeDados, r.certos); esteiraGravouNaFoto(gradeSnapshot, r.certos);
      if (!temMais && !esteiraMudancasML(gradeDados).length) gradeTemAlteracao = false;
      atualizarBtnSalvarGrade();
      gradeAviso('Mercado Livre: ' + r.certos.length + ' de ' + p.vai.length + ' com o pre\u00e7o novo, conferido l\u00e1.');
      if (r.falhas.length) return temMais ? confirm('MERCADO LIVRE: ' + r.falhas.length + ' n\u00e3o deu certo.\n\n' + esteiraForaML(r.falhas) + '\n\nSalvar os outros marketplaces assim mesmo?') : (alert('MERCADO LIVRE: ' + r.falhas.length + ' n\u00e3o deu certo.\n\n' + esteiraForaML(r.falhas)), false);
      return true;
    } catch (e) { gradeAviso('Mercado Livre: parei (' + (e && e.message || e) + '). Confira os an\u00fancios antes de salvar de novo.'); return false; }
    finally { _salvandoML = false; gradeTravar(false); }
  }
  /* pede ao contexto da pagina e espera a resposta DESTE pedido */
  function mudarPrecoNoBling(x) { return pedirNaPagina('__esteiraPrecoML', { idLoja: x.idLoja, multi: x.multi, id: x.id, preco: x.para }, 30000); }
  function pedirNaPagina(tipo, dados, prazo) {
    return new Promise(function (ok) {
      var n = Date.now().toString(36) + Math.random().toString(36).slice(2), relogio = null;
      function fim(r) { clearTimeout(relogio); window.removeEventListener('message', ouvir); ok(r); }
      function ouvir(ev) { var d = ev && ev.data; if (ev.source === window && d && d[tipo + 'Feito'] === n) fim({ ok: d.ok === true, erro: String(d.erro || '').slice(0, 160) }); }
      window.addEventListener('message', ouvir); relogio = setTimeout(function () { fim({ ok: false, erro: 'o Bling n\u00e3o respondeu' }); }, prazo);
      window.postMessage({ __esteiraHookAtivar: true }, location.origin);
      var pedido = Object.assign({}, dados); pedido[tipo] = n; window.postMessage(pedido, location.origin);
    });
  }

  /* 2.1.64 — cadastrar anuncio novo no Mercado Livre com os marcados da grade (ct-esteira-ml-novo.js). O que se preenche fica enquanto a grade esta aberta */
  var _novosML = {}, _novosGen = -1;
  function anunciarNoML() {
    var linhas = Object.keys(gradeMarcados).filter(function (k) { return gradeMarcados[k]; }).map(function (k) { return gradeDados[Number(k)]; }).filter(Boolean);
    if (!linhas.length) { gradeAviso('Marque na grade os produtos que v\u00e3o virar an\u00fancio no Mercado Livre.'); return; }
    if (linhas.length > 30) { gradeAviso('Marque at\u00e9 30 produtos por vez pra anunciar no Mercado Livre.'); return; }
    if (_novosGen !== _gradeGen) { _novosML = {}; _novosGen = _gradeGen; }
    var linhaDe = {}; linhas.forEach(function (l) { linhaDe[l.idp] = l; });   /* a linha, e nao o custo: ele pode ainda estar sendo lido (Codex #2439) */
    esteiraAbrirNovoML({ doc: document, linhas: linhas, guarda: _novosML, loja: { id: gradeLojaML.idLoja, nome: gradeLojaML.texto }, esc: escId, num: precoNum, fmt: fmtNum, xlsx: { esc: xmlEsc, letra: colLetra },
      pedir: function (m) { return pedirAoServidor(Object.assign({ tipo: 'TB_ANUNCIO_NOVO' }, m)); },
      categoriaDe: function (l) { return l.ml && l.ml.catML ? Promise.resolve(l.ml.catML) : cadastroDaLinha(l, true).then(function (c) { return c.catML || ''; }); },
      piso: function (it, preco) { var l = linhaDe[it.idp]; return l.custoLendo ? 'lendo' : l.custoBuscaFalhou ? 'erro' : classeMargem(l.custo, preco) === 'below' ? 'abaixo' : ''; },
      baixar: function (nome, arquivos) {
        var a = document.createElement('a'), u = URL.createObjectURL(zipSemCompressao(arquivos));
        a.href = u; a.download = nome + '-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
      },
      abrir: function (u) { window.open(u, '_blank', 'noopener'); } });
  }

  /* 2.1.62 — as fotos do Bling em todos os anuncios do Mercado Livre dos SKUs marcados (ct-esteira-ml-fotos.js) */
  async function mandarFotosML() {
    if (rodando || ocupado) return;
    var ids = idsProdutosSelecionados(); if (!ids.length) { log('Marque na lista os SKUs que v\u00e3o mandar as fotos.', 'aviso'); return; }
    rodando = true; pararPedido = false; atualizarBotoes();
    try {
      var prods = ids.map(function (id) { var cx = document.getElementById('marcadodatatable' + id), tr = cx && cx.closest('tr'), nome = tr ? tr.innerText.replace(/\s+/g, ' ').trim().slice(0, 45) : ''; return { id: id, rotulo: nome || 'produto ' + id }; });
      var r = await esteiraFotosDoML({ produtos: prods, log: log, espera: espera, vinculos: buscarVinculos, confirmar: function (t) { return confirm(t); }, parou: function () { return pararPedido; },
        presas: function () { return esteiraFotosPresas({ produtos: prods, pedir: function (l) { return pedirAoServidor({ tipo: 'TB_FOTOS_TIKTOK', acao: 'conferir', ids: l }); } }); },
        andou: function (t) { atualizarPill('\uD83D\uDCF7 ' + t); },
        consultar: function (l, produto) { return pedirAoServidor({ tipo: 'TB_FOTOS_ML', ids: l, produto: produto }); },
        mudar: function (x) { return pedirNaPagina('__esteiraFotosML', { idLoja: x.idLoja, multi: x.multi }, 60000); } });
      atualizarPill(r ? '\uD83D\uDCF7 ' + r.certos.length + ' an\u00fancio(s) com foto nova' : '\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs');
    } catch (e) { log('Fotos: parei (' + (e && e.message || e) + ').', 'aviso'); atualizarPill('\uD83D\uDE80 EXPORTA\u00c7\u00c3O SKUs'); }
    finally { rodando = false; atualizarBotoes(); }
  }

  // ---- Salvar alteracoes da grade via robo (reusa o preenchimento do painel) ----
  async function salvarGrade(modo) {
    if (_custosCarregando) { gradeAviso('Aguarde o carregamento dos custos terminar antes de salvar.'); return; }
    var _falhosCusto = gradeDados.filter(function (r2) { return r2.custoBuscaFalhou; });
    if (_falhosCusto.length) { gradeAviso(_falhosCusto.length + ' SKU(s) com falha ao buscar o custo (' + _falhosCusto.slice(0, 3).map(function (r2) { return r2.sku; }).join(', ') + (_falhosCusto.length > 3 ? '...' : '') + ') - clique em "Ler custos de novo" antes de salvar.'); return; }
    // monta plano so com o que mudou
    var idLojaPorMk = {};
    (cacheLojas || []).forEach(function (l) { idLojaPorMk[l.texto] = String(l.valor || '').split(';')[0]; });

    var porProduto = {}; var ordem = [];
    var below = 0; var novoSemPreco = 0; var dePorTrocado = [];
    gradeDados.forEach(function (row) {
      GRADE_MK.forEach(function (mk) {
        var c = row.p[mk];
        if (!c) return;
        var ehNovo = (!c.vinc && c.ativar);
        var ehEdicao = (c.vinc && (c.alterado || c.catAlterada));
        if (!ehNovo && !ehEdicao) return;
        if (ehNovo && (c.preco == null)) { novoSemPreco++; return; }
        if (c.preco == null) return;
        if (c.promo != null && c.promo > c.preco && (ehNovo || c.alterado)) { dePorTrocado.push((row.sku || row.nome) + ' em ' + mk); return; }
        var precoVenda = (c.promo != null) ? c.promo : c.preco;
        if (classeMargem(row.custo, precoVenda) === 'below') { below++; return; }
        if (!porProduto[row.idp]) { porProduto[row.idp] = { idp: row.idp, sku: row.sku, nome: row.nome, itens: [] }; ordem.push(row.idp); }
        var catId = '';
        if (c.cat) {
          var lista = gradeCats[mk] || [];
          for (var i = 0; i < lista.length; i++) { if (lista[i].nome === c.cat) { catId = lista[i].id; break; } }
        }
        porProduto[row.idp].itens.push({
          /* Codex #238 (P1): promo vazio viajava como o preco cheio e o painel GRAVAVA uma
             promocao igual ao preco — promocao fantasma em edicao que nem tocou promo. Null
             viaja null; o preencherLojaNoPainel ja pula o campo quando promo == null. */
          mk: mk, idLoja: idLojaPorMk[mk], preco: c.preco, promo: c.promo, promoLimpar: !!c.promoLimpar,
          catNome: c.cat || '', catId: catId, atualizacao: !ehNovo
        });
      });
    });

    if (novoSemPreco > 0) { gradeAviso(novoSemPreco + ' v\u00ednculo(s) novo(s) sem pre\u00e7o - preencha o pre\u00e7o para ativar.'); return; }
    if (dePorTrocado.length) { gradeAviso('O POR est\u00e1 maior que o DE em ' + dePorTrocado.slice(0, 4).join(', ') + (dePorTrocado.length > 4 ? ' e mais ' + (dePorTrocado.length - 4) : '') + ' - corrija antes de salvar.'); return; }
    if (below > 0) { gradeAviso(below + ' altera\u00e7\u00e3o(oes) abaixo do piso custo+10% - corrija antes de salvar.'); return; }
    var plano = ordem.map(function (id) { return porProduto[id]; });
    var totalItens = 0; plano.forEach(function (p) { totalItens += p.itens.length; });
    var mudML = esteiraMudancasML(gradeDados), abaixoML = mudML.filter(function (m) { return classeMargem(m.custo, m.preco) === 'below'; });
    if (abaixoML.length) { gradeAviso('Mercado Livre abaixo do piso custo+10% em ' + abaixoML.slice(0, 4).map(function (m) { return m.sku; }).join(', ') + ' - corrija antes de salvar.'); return; }
    if (!totalItens && !mudML.length) { gradeAviso('Nada alterado para salvar.'); return; }
    if (mudML.length && !(await salvarNoMercadoLivre(mudML, totalItens > 0))) return;
    if (!totalItens) return;

    modo = modo || 'salvar';
    if (_tokenDaAba) {   /* 2.1.40: a grade esta em aba propria — quem grava e a aba da LISTA (o robo clica nas linhas dela) */
      if (_salvandoNaLista) return;
      _salvandoNaLista = true;
      gradeTravar(true);   /* Codex #1823: o plano ja foi — o que se digitasse agora ficaria fora dele e sumiria com a aba */
      gradeAviso('Mandando pra aba da lista de produtos salvar...');
      var rs = await aba().pedirSalvar(_tokenDaAba, plano, modo);
      _salvandoNaLista = false;
      if (!rs.ok) { gradeTravar(false); gradeAviso('NAO foi salvo: ' + rs.motivo + '.'); return; }
      gradeTemAlteracao = false;
      gradeAviso('A aba da lista esta salvando: acompanhe la. Esta aba pode ser fechada.');
      pedirAoFundoDaAba('fechar');
      return;
    }
    await executarPlanoDaGrade(plano, modo);
  }
  var _salvandoNaLista = false;
  /* a grade aparece mas nao aceita clique nem digitacao (o Fechar continua). Aceito pela lista, ela NAO destrava: o que esta na
     tela ja foi pro plano, e salvar de novo gravaria duas vezes. */
  function gradeTravar(sim) {
    ['gradeWrap', 'gradeAcoes', 'gradeSalvarBox'].forEach(function (id) { var el = document.getElementById(id); if (el) { el.inert = !!sim; el.style.opacity = sim ? '.55' : ''; } });
  }

  async function executarPlanoDaGrade(plano, modo) {
    var totalItens = 0; plano.forEach(function (p) { totalItens += p.itens.length; });
    if (gradeOverlay) { gradeOverlay.remove(); gradeOverlay = null; }
    if (gradePill) { gradePill.remove(); gradePill = null; }
    gradeTemAlteracao = false;   /* 2.1.36: o que estava na grade foi pro plano de gravacao — nao ha mais alteracao pendente NELA */
    if (typeof abrirPainel === 'function') abrirPainel();
    log('=== SALVANDO ALTERACOES DA GRADE (' + totalItens + ' item(ns) em ' + plano.length + ' produto(s)) ===');
    var _resR = await rodarRoboPreenchimento(plano) || { ok: 0, falhas: 0, skusFalhos: [] };
    if (_resR.falhas > 0) {
      log('\u26A0 ' + _resR.falhas + ' item(ns) NAO gravaram (' + _resR.skusFalhos.join(', ') + ') — confira antes de seguir.', 'erro');
      /* so os produtos que GRAVARAM seguem pra sincronizacao/exportacao */
      plano = plano.filter(function (p) { return _resR.skusFalhos.indexOf(p.sku) < 0; });
    } else {
      log('Precos/categorias gravados no Bling.', 'ok');
    }
    if (!plano.length) { log('Nada gravado — nada a sincronizar/exportar.', 'erro'); return; }

    if (modo === 'sincronizar') {
      await sincronizarPrecosGrade(plano);
    } else if (modo === 'exportar') {
      /* Codex #238 (P1): o botao PROMETIA reexportar e este branch so logava — agora o rotulo
         diz a verdade (gravar + listar) e o log entrega a lista pronta dos SKUs pra selecionar.
         Automatizar a exportacao completa (rodarEsteira com selecao programatica) exige teste
         no Bling real — fica anotado como proximo passo, nao entra as cegas. */
      var _skusExp = plano.map(function (p) { return p.sku; }).filter(Boolean);
      log('--- SKUs gravados, prontos pra exportacao completa ---');
      log('Selecione na listagem e use "EXPORTAR MARKETPLACES": ' + (_skusExp.join(', ') || '(sem SKU)'), 'aviso');
    }
    log('=== FIM: alteracoes da grade aplicadas. Reabra a grade para conferir. ===', 'ok');
  }

  function iniciar() {
    montarInterface();
    chrome.storage.local.get(['esteira_lojas_cache'], function (r) {
      cacheLojas = (r && r.esteira_lojas_cache) || [];
      renderizarLista();
      if (!cacheLojas.length) {
        log('Primeira vez: selecione 1 SKU e clique em "Ler marketplaces do Bling".', 'aviso');
      } else {
        log('Pronto. ' + VERSAO);
      }
      if (_tokenDaAba && aba()) montarGradeDaAba();   /* 2.1.40 */
    });
  }

  /* Toolbox 2.0: a Esteira nasceu ferramenta da GIRASSOL — noutra instancia o script nao acordava
     (nem botao flutuante, nem listeners). Toolbox 2.1.35 (23/12/2026 — o dono: "E q funcione pra Girassol,
     pra AMBTotal, enfim, lib"): acorda nas TRES; quem diz quem tem e a ficha (tb-empresas.js › `sem`).
     Ela le as lojas e os depositos da conta em que esta — nao ha nome de empresa no codigo. */
  var _empresaDaToolbox = '';
  function _bootEsteira() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { setTimeout(iniciar, 1200); });
    } else {
      setTimeout(iniciar, 1200);
    }
  }
  try {
    chrome.storage.local.get(['tb_empresa'], function (v) {
      _empresaDaToolbox = (v && v.tb_empresa) ? String(v.tb_empresa) : '';
      if (!v || !v.tb_empresa || tbTem(v.tb_empresa, 'esteira')) _bootEsteira();   // sem escolha ainda: comporta como sempre; 2.1.21: a ficha diz quem tem a Esteira
    });
  } catch (e) { _bootEsteira(); }
})();
