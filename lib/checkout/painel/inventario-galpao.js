/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   O INVENTÁRIO DO GALPÃO NA 📍 LOCALIZAÇÃO (01/12/2026) — roda no NAVEGADOR (a tela injeta este arquivo) e no Node (os
   testes). O dono: "o funcionário vai abrir a planta de endereço, vai clicar no A-02, e consegue ver os níveis, os
   apartamentos ou tudo… tudo que tem num prédio, ou tudo que tem de SKU e quantidade num nível, ou tudo que tem num
   apartamento específico num nível… não deixando as outras opções também: a bipagem da localização, selecionando numa
   listagem, ou do mapa".

   Aqui só as peças puras: o índice do que está contado (por posição e por prédio, a partir do GET
   <prefixo>/localizacao-tudo), o PRÉDIO DESENHADO DE FRENTE (nível de cima em cima, apartamento 01 à esquerda — como o
   estoquista vê a estrutura), a lista do que tem num prédio/nível/rua, o "todo o estoque", as listas de escolher e a
   leitura do que foi bipado ou digitado. Lançar, mover e tirar continuam na posição aberta da Localização.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function (raiz) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function dois(n) { return String(n).padStart(2, '0'); }
  function un(n) { return n + ' un.'; }
  function skus(n) { return n + (n === 1 ? ' SKU' : ' SKUs'); }

  /* 'A-02-03-01' → 'A-02' (o prédio da posição) */
  function predioDe(codigo) {
    var m = /^([A-Z]{1,2}-\d{2})-\d{2}-\d{2}$/.exec(String(codigo || ''));
    return m ? m[1] : null;
  }

  /* os produtos contados (GET <prefixo>/localizacao-tudo) → { produtos, porEnd: { 'A-02-03-01': [item…] },
     porPredio: { 'A-02': { skus, unidades, posicoes } } } — item = { sku, nome, ean, img, qtd, contado_em, contado_por } */
  function indexar(produtos) {
    var porEnd = {}, porPredio = {}, lista = [];
    (Array.isArray(produtos) ? produtos : []).forEach(function (p) {
      if (!p || !p.sku || !Array.isArray(p.locais)) return;
      lista.push(p);
      p.locais.forEach(function (l) {
        if (!l || !(l.qtd > 0)) return;
        var it = { sku: p.sku, nome: p.nome || null, ean: p.ean || null, img: p.img || null, qtd: l.qtd, contado_em: l.contado_em || null, contado_por: l.contado_por || null };
        (porEnd[l.endereco] || (porEnd[l.endereco] = [])).push(it);
      });
    });
    Object.keys(porEnd).forEach(function (end) {
      porEnd[end].sort(function (a, b) { return String(a.nome || a.sku).localeCompare(String(b.nome || b.sku), 'pt'); });
      var pr = predioDe(end); if (!pr) return;
      var r = porPredio[pr] || (porPredio[pr] = { skus: 0, unidades: 0, posicoes: 0, _sku: {} });
      r.posicoes++;
      porEnd[end].forEach(function (it) { r.unidades += it.qtd; if (!r._sku[it.sku]) { r._sku[it.sku] = 1; r.skus++; } });
    });
    Object.keys(porPredio).forEach(function (k) { delete porPredio[k]._sku; });
    lista.sort(function (a, b) { return String(a.nome || a.sku).localeCompare(String(b.nome || b.sku), 'pt'); });
    return { produtos: lista, porEnd: porEnd, porPredio: porPredio };
  }

  /* as posições de um prédio da planta, por nível (de baixo pra cima) e apartamento */
  function posicoesDe(p) {
    var l = [];
    for (var n = 1; n <= p.niveis; n++) for (var a = 1; a <= p.aptos; a++) l.push(p.codigo + '-' + dois(n) + '-' + dois(a));
    return l;
  }
  function somar(indice, codigos) {
    var r = { skus: 0, unidades: 0, posicoes: 0 }, visto = {};
    codigos.forEach(function (c) {
      var it = (indice && indice.porEnd[c]) || [];
      if (it.length) r.posicoes++;
      it.forEach(function (x) { r.unidades += x.qtd; if (!visto[x.sku]) { visto[x.sku] = 1; r.skus++; } });
    });
    return r;
  }

  /* sem o índice (o estoque contado ainda não chegou, ou não carregou) os números são DESCONHECIDOS, não zero: no lugar
     de "vazio" / "nada contado" vai "…" e uma linha dizendo por quê — Codex #1034 */
  function semIndice(o) {
    return '<div class="msg">' + esc(o.aviso || 'carregando o estoque contado…') + '</div>';
  }

  /* o PRÉDIO DE FRENTE: uma linha por nível (o de cima em cima), um quadrado por apartamento (01 à esquerda). Tocar no
     nível → foco nele; no quadrado → abre a posição (contar, adicionar, mover). opc = { foco: nº do nível | null,
     aberta: código da posição aberta, aviso: o que dizer sem o índice } */
  function vistaPredio(p, indice, opc) {
    var o = opc || {}, foco = o.foco == null ? null : Number(o.foco);
    var tudo = somar(indice, posicoesDe(p));
    var h = '<div class="cab"><span class="cod">' + esc(p.codigo) + '</span><span class="tipo">' + (p.tipo === 'estante' ? 'estante' : 'porta-palete') +
      ' · ' + p.niveis + (p.niveis === 1 ? ' nível' : ' níveis') + ' × ' + p.aptos + (p.aptos === 1 ? ' apartamento' : ' apartamentos') +
      ' · ' + (!indice ? '…' : tudo.unidades ? skus(tudo.skus) + ' · ' + un(tudo.unidades) : 'nada contado ainda') + '</span></div>';
    h += '<div class="rk-acoes"><button type="button" data-acao="predio" aria-pressed="' + (foco == null) + '">Prédio inteiro</button>' +
      '<span class="quem">toque num nível pra ver só ele · num apartamento pra contar, adicionar ou mover</span></div>';
    h += '<div class="rack" style="grid-template-columns:auto repeat(' + p.aptos + ',minmax(0,1fr))">';
    for (var n = p.niveis; n >= 1; n--) {
      var doNivel = [];
      for (var a = 1; a <= p.aptos; a++) doNivel.push(p.codigo + '-' + dois(n) + '-' + dois(a));
      h += '<button type="button" class="rk-nivel" data-acao="nivel" data-nivel="' + n + '" aria-pressed="' + (foco === n) + '">N' + dois(n) + '</button>';
      doNivel.forEach(function (c, i) {
        var s = somar(indice, [c]);
        h += '<button type="button" class="rk-pos' + (s.unidades ? ' tem' : '') + (o.aberta === c ? ' aberta' : '') + '" data-acao="abrir" data-end="' + esc(c) + '" title="' + esc(c) + '">' +
          '<b>' + (p.aptos > 1 ? 'apto ' + dois(i + 1) : esc(c)) + '</b><small>' + (!indice ? '…' : s.unidades ? esc(skus(s.skus) + ' · ' + un(s.unidades)) : 'vazio') + '</small></button>';
      });
    }
    h += '</div>';
    var alvo = posicoesDe(p).filter(function (c) { return foco == null || Number(c.slice(-5, -3)) === foco; });
    h += '<div class="rk-titulo">' + (foco == null ? 'Tudo no prédio ' + esc(p.codigo) : 'Nível ' + dois(foco) + ' do ' + esc(p.codigo)) + '</div>';
    return h + (indice ? listaItens(indice, alvo.slice().reverse()) : semIndice(o));
  }

  /* o que tem nas posições dadas (só as que têm algo), cada uma com o botão de abrir */
  function listaItens(indice, codigos) {
    var com = codigos.filter(function (c) { return indice && indice.porEnd[c] && indice.porEnd[c].length; });
    if (!com.length) return '<div class="msg">Nada contado aqui ainda.</div>';
    return com.map(function (c) {
      var it = indice.porEnd[c], tot = it.reduce(function (s, x) { return s + x.qtd; }, 0);
      return '<div class="rk-pos-lista"><div class="rk-pos-cab"><b>' + esc(c) + '</b><span class="quem">' + esc(skus(it.length) + ' · ' + un(tot)) + '</span>' +
        '<button type="button" data-acao="abrir" data-end="' + esc(c) + '">Abrir (contar / mover)</button></div>' +
        it.map(function (x) {
          return '<div class="rk-item"><span class="rk-nome">' + esc(x.nome || x.sku) + '<span class="ids">SKU ' + esc(x.sku) + (x.ean ? ' · EAN ' + esc(x.ean) : '') + '</span></span>' +
            '<span class="rk-qtd">' + esc(x.qtd) + '</span></div>';
        }).join('') + '</div>';
    }).join('');
  }

  /* uma rua (ou um lado): o resumo de cada prédio, com o botão de abrir */
  function vistaGrupo(titulo, predios, indice, opc) {
    var h = '<div class="cab"><span class="cod">' + esc(titulo) + '</span></div>' + (indice ? '' : semIndice(opc || {})) + '<div class="rk-grupo">';
    predios.forEach(function (p) {
      var s = (indice && indice.porPredio[p.codigo]) || null;
      h += '<button type="button" class="rk-pos' + (s ? ' tem' : '') + '" data-acao="abrir-predio" data-predio="' + esc(p.codigo) + '"><b>' + esc(p.codigo) + '</b><small>' +
        (!indice ? '…' : s ? esc(skus(s.skus) + ' · ' + un(s.unidades)) : 'vazio') + '</small></button>';
    });
    return h + '</div>';
  }

  /* 📦 todo o estoque contado, com filtro por nome/SKU/EAN (cada palavra digitada tem que aparecer: "disco 115" acha
     "Disco de corte 115mm") → { html, total, mostrados } */
  function tudoHtml(indice, filtro, limite) {
    var f = String(filtro || '').trim().toUpperCase(), max = limite || 300;
    var palavras = f ? f.split(/\s+/) : [];
    var lista = ((indice && indice.produtos) || []).filter(function (p) {
      var alvo = [p.nome, p.sku, p.ean].map(function (v) { return String(v || '').toUpperCase(); }).join(' ');
      return palavras.every(function (w) { return alvo.indexOf(w) >= 0; });
    });
    var h = lista.slice(0, max).map(function (p) {
      var tot = p.locais.reduce(function (s, l) { return s + (l.qtd > 0 ? l.qtd : 0); }, 0);
      return '<div class="rk-item"><span class="rk-nome">' + esc(p.nome || p.sku) + '<span class="ids">SKU ' + esc(p.sku) + (p.ean ? ' · EAN ' + esc(p.ean) : '') + '</span>' +
        '<span class="locais">' + p.locais.filter(function (l) { return l.qtd > 0; }).map(function (l) {
          return '<button type="button" data-acao="abrir" data-end="' + esc(l.endereco) + '">' + esc(l.endereco) + ' · ' + esc(l.qtd) + '</button>';
        }).join('') + '</span></span><span class="rk-qtd">' + esc(tot) + '</span></div>';
    }).join('');
    return { html: h || '<div class="msg">' + (f ? 'Nada contado com "' + esc(filtro) + '".' : 'Nada contado ainda.') + '</div>', total: lista.length, mostrados: Math.min(lista.length, max) };
  }

  /* as listas do 📋 Escolher: os prédios por rua; e, de um prédio, "inteiro", cada nível e cada posição */
  function opcoesPredios(ruas) {
    return '<option value="">— escolha o prédio —</option>' + (ruas || []).map(function (r) {
      return '<optgroup label="Rua ' + esc(r.rua) + '">' + r.impar.concat(r.par).sort(function (a, b) { return a.predio - b.predio; }).map(function (p) {
        return '<option value="' + esc(p.codigo) + '">' + esc(p.codigo) + ' · ' + (p.tipo === 'estante' ? 'estante' : 'porta-palete') + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }
  function opcoesPosicoes(p) {
    if (!p) return '<option value="">— escolha o prédio primeiro —</option>';
    var h = '<option value="P">' + esc(p.codigo) + ' · prédio inteiro</option>';
    /* do nível 01 pra cima (o dono, 01/12: "faz começar do nível 1, e não do 5") — a lista é pra achar pelo número; o
       desenho do prédio de frente é que fica com o de cima em cima, como a estrutura */
    for (var n = 1; n <= p.niveis; n++) {
      h += '<optgroup label="Nível ' + dois(n) + '"><option value="N:' + n + '">nível ' + dois(n) + ' inteiro</option>';
      for (var a = 1; a <= p.aptos; a++) { var c = p.codigo + '-' + dois(n) + '-' + dois(a); h += '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }
      h += '</optgroup>';
    }
    return h;
  }

  /* o que foi bipado/digitado no campo de cima: posição (inclusive a etiqueta e o código curto), prédio ("A-2"), rua ("A")
     — prédio e rua só se existem na planta; o resto é produto */
  function interpretar(texto, ruas) {
    var s = String(texto == null ? '' : texto).trim().toUpperCase();
    if (!s) return null;
    var m = /^([A-Z]{1,2})-(\d{1,2})$/.exec(s), existe = {}, temRua = {};
    (ruas || []).forEach(function (r) { temRua[r.rua] = 1; r.impar.concat(r.par).forEach(function (p) { existe[p.codigo] = p; }); });
    if (m && existe[m[1] + '-' + dois(Number(m[2]))]) return { tipo: 'predio', codigo: m[1] + '-' + dois(Number(m[2])) };
    if (/^[A-Z]{1,2}$/.test(s) && temRua[s]) return { tipo: 'rua', rua: s };
    return null;   /* posição e produto: a tela decide como sempre (ehPosicao / onde está) */
  }

  var api = { predioDe: predioDe, indexar: indexar, posicoesDe: posicoesDe, somar: somar, vistaPredio: vistaPredio, listaItens: listaItens,
    vistaGrupo: vistaGrupo, tudoHtml: tudoHtml, opcoesPredios: opcoesPredios, opcoesPosicoes: opcoesPosicoes, interpretar: interpretar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.InventarioGalpao = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
