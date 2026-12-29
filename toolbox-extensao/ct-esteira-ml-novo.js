/* ESTEIRA — ANÚNCIO NOVO NO MERCADO LIVRE PELA GRADE (Toolbox 2.1.64, 28/12/2026; sem planilha na 2.1.67, 29/12/2026).
   O dono, 29/12: "tenta deixar o q precisa ali no painel, sem eu ter q cadastrar algo via planilha subir etc … Eu clico, e me abrisse os campos". Cada tipo tem o botão dele: CRIAR deixa um rascunho
   no Bling e mostra o que não ficou igual; PUBLICAR só depois, no clique (o servidor faz: lib/ml-anuncio-bling). Mudou algo depois do rascunho, ele não publica mais: apaga e cria de novo.
   A planilha continua como reserva, escondida no rodapé. O dono: "tem como tb cadastrar usando a esteira, anúncio ml? Definindo titulo pro classico/premium,
   valor q ja pega da grade, categoria, ate exportação?". Marca os SKUs na grade, "Anunciar no ML", confere, e a Esteira monta a planilha que a tela "Criar anúncios" do Bling recebe
   (seta pra cima). QUEM PUBLICA É A PESSOA, lá. As leituras são do servidor (lib/ml-anuncio-novo).
   O formato foi provado com ele em 28/12, com as lixas de 16 grãos. O que se aprendeu, e está aqui:
     · UM ARQUIVO POR TIPO: com o Clássico e o Premium juntos, o Bling pôs o título do Premium nos grãos do Clássico e o preço do Premium no produto pai;
     · uma aba por categoria ("MLB236755 - Ferramentas Manuais": o código e o 2º nível do caminho, como ele exporta); a variação que não vai leva "N", com a linha 1 de títulos e a 2 de instruções; condição "Novo" (o "0" que o próprio Bling exporta não está na lista dele);
     · as medidas vão inteiras, pra cima (22,5 → 23, como a tela dele mostra); a tela abre SEM o produto no endereço, senão a planilha não entra.
     · frete grátis: ligado a partir de R$ 79 (a partir daí o ML obriga), desligado abaixo.
   As regras da casa: garantia de fábrica de 3 meses; "nunca deixa retirada em mãos"; a descrição é a do cadastro (eles escrevem); a categoria sugerida é a que o cadastro do Bling já liga ao
   Mercado Livre, e a pessoa troca; medida só é pedida quando falta. O que falta é dito, e sem isso a planilha não sai. */
(function (raiz) {
  'use strict';
  var TIPOS = [['c', 'Cl\u00e1ssico', 'precoC'], ['p', 'Premium', 'precoP']], NOME = { c: 'Cl\u00e1ssico', p: 'Premium' };
  var ANTES = ['SKU', 'SKU pai', 'Anunciar (S/N, apenas para an\u00fancios com varia\u00e7\u00e3o)', 'Id da loja', 'T\u00edtulo', 'Tipo de an\u00fancio', 'Id do cat\u00e1logo', 'Pre\u00e7o', 'Modalidade', 'Imagens (URLs separadas por |)', 'Descri\u00e7\u00e3o', 'Condi\u00e7\u00e3o', 'ID tipo garantia', 'Per\u00edodo garantia'];
  var DEPOIS = ['Largura embalagem (cm)', 'Altura embalagem (cm)', 'Profundidade embalagem (cm)', 'Peso embalagem (g)', 'Modo de envio', 'Frete gr\u00e1tis', 'Retirada'];
  var GARANTIAS = [[2230280, 'Garantia do vendedor'], [2230279, 'Garantia de f\u00e1brica'], [6150835, 'Sem garantia']], DE_FABRICA = 2230279, TITULO_MAX = 60, GRATIS_DE = 79, SEM_EAN = 'O produto n\u00e3o tem c\u00f3digo cadastrado';
  /* como o nosso cadastro chama a varia\u00e7\u00e3o e como o ML chama o campo */
  var CONHECIDOS = { grao: 'GRITS_NUMBER', cor: 'COLOR', tamanho: 'SIZE', voltagem: 'VOLTAGE' };
  function plano(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase(); }
  function cent(n) { return Math.round(n * 100) / 100; }
  function campoDe(cat, id) { return ((cat && cat.campos) || []).filter(function (c) { return c.id === id; })[0] || null; }
  function limite(cat) { return (cat && cat.titulo_max) || TITULO_MAX; }
  function temVar(it) { return it.prod.variacoes.length > 0; }
  function marcadas(it) { return it.prod.variacoes.filter(function (v) { return it.vars[v.sku].vai; }); }
  /* o que varia ("GR\u00c3O", "Cor") nas marcadas; todas = tamb\u00e9m nas desmarcadas */
  function eixos(it, todas) { var n = [], l = todas ? it.prod.variacoes : marcadas(it); l.forEach(function (v) { v.opcoes.forEach(function (o) { if (n.indexOf(o.nome) < 0) n.push(o.nome); }); }); return n; }
  function usados(it) { return eixos(it).map(function (n) { return it.eixo[n]; }).filter(Boolean); }

  /* o valor neste campo do ML \u2192 por que n\u00e3o serve, ou ''. Vazio n\u00e3o \u00e9 problema daqui */
  function naoServe(c, valor) {
    var x = String(valor == null ? '' : valor).trim(); if (!x) return '';
    if (c.so_da_lista && c.valores.length && c.valores.indexOf(x) < 0) return '"' + x + '" n\u00e3o est\u00e1 na lista do Mercado Livre';
    if (c.max && x.length > c.max) return 'passou de ' + c.max + ' letras';
    if (c.tipo === 'number' && !/^\d+([.,]\d+)?$/.test(x)) return 'tem que ser s\u00f3 n\u00famero';
    if (c.tipo === 'number_unit') {
      var m = medidaDe(c, x); if (!m) return 'tem que ser n\u00famero e unidade';
      if (m.un === null) return 'a unidade tem que ser ' + c.unidades.slice(0, 8).join(', ');
    }
    return '';
  }
  /* "225" num campo de medida vai com a unidade que o ML usa: "225 mm" */
  function comUnidade(c, valor) { var x = String(valor == null ? '' : valor).trim(), m = c.tipo === 'number_unit' && medidaDe(c, x); return m && m.un ? m.n + ' ' + m.un : x; }
  /* "10MM" \u2192 { n: '10', un: 'mm' }, escrita como o ML escreve. Sem unidade: a que ele usa. un null: ele n\u00e3o aceita essa. N\u00e3o come\u00e7a com n\u00famero: null */
  function medidaDe(c, x) {
    var m = /^(\d+(?:[.,]\d+)?)\s*(\D.*)?$/.exec(x), l = c.unidades || []; if (!m) return null; if (!m[2]) return { n: m[1], un: c.unidade || '' };
    if (!l.length) return { n: m[1], un: m[2] }; var igual = l.filter(function (u) { return u === m[2]; })[0] || l.filter(function (u) { return u.toLowerCase() === m[2].toLowerCase(); })[0]; return { n: m[1], un: igual || null };
  }

  /* o item na tela, com o que d\u00e1 pra j\u00e1 vir preenchido. linha: a da grade */
  function esteiraItemNovo(linha, prod) {
    var ml = linha.ml || {}, tem = function (t) { return (ml.an || []).filter(function (a) { return a.tipo === t; }).length; }, vars = {}, m = prod.medidas || {}, up = function (n) { return n > 0 ? Math.ceil(n) : null; };
    prod.variacoes.forEach(function (v) { vars[v.sku] = { vai: true, c: null, p: null }; });
    return { idp: linha.idp, fez: { c: null, p: null }, prod: prod, cat: null, valores: {}, eixo: {}, vars: vars, ja: { c: tem('c'), p: tem('p') }, vai: { c: !tem('c'), p: !tem('p') }, titulos: { c: '', p: '' }, precos: { c: ml.precoC > 0 ? ml.precoC : null, p: ml.precoP > 0 ? ml.precoP : null },
      medidas: { largura: up(m.largura), altura: up(m.altura), profundidade: up(m.profundidade), peso_g: up(m.peso_g) } };
  }
  /* trocou a categoria: a ficha t\u00e9cnica \u00e9 outra, e o que a pessoa j\u00e1 preencheu nos campos que continuam fica */
  function esteiraPorCategoria(it, cat) {
    it.cat = cat; if (!cat || !cat.folha) return it; var v = it.valores, novo = {};
    cat.campos.forEach(function (c) { if (v[c.id] != null && !naoServe(c, v[c.id])) novo[c.id] = v[c.id]; });
    if (campoDe(cat, 'BRAND') && !novo.BRAND && !naoServe(campoDe(cat, 'BRAND'), it.prod.marca)) novo.BRAND = it.prod.marca;
    if (campoDe(cat, 'MODEL') && !novo.MODEL) novo.MODEL = it.prod.sku.replace(/-PAI$/i, '');
    it.valores = novo;
    eixos(it, true).forEach(function (n) {
      if (it.eixo[n] && campoDe(cat, it.eixo[n])) return; var k = plano(n), igual = cat.campos.filter(function (c) { return plano(c.nome) === k; })[0], conhecido = campoDe(cat, CONHECIDOS[k]);
      it.eixo[n] = (igual || conhecido || { id: '' }).id;
    });
    return it;
  }
  /* o que falta pra este tipo sair \u2192 [texto]. piso(it, preco) \u2192 'abaixo' do custo+10%, 'lendo' ou 'erro' (o custo que ainda n\u00e3o se sabe n\u00e3o \u00e9 custo zero), ou '' */
  function esteiraFaltaNovo(it, t, piso) {
    var f = [], cat = it.cat, tit = it.titulos[t].trim(), max = limite(cat), p = it.prod, m = it.medidas;
    if (!cat || !cat.folha) return ['escolha a categoria'];
    if (!tit) f.push('t\u00edtulo do ' + NOME[t]); else if (tit.length > max) f.push('o t\u00edtulo do ' + NOME[t] + ' passou de ' + max + ' letras');
    var l = marcadas(it), precos = temVar(it) ? l.map(function (v) { return precoDa(it, v, t); }) : [it.precos[t]];
    if (temVar(it) && !l.length) f.push('marque pelo menos uma varia\u00e7\u00e3o');
    if (precos.some(function (x) { return !(x > 0); })) f.push('pre\u00e7o do ' + NOME[t]); else if (piso) {
      var pisos = precos.map(function (x) { return piso(it, x); });
      if (pisos.indexOf('lendo') >= 0) f.push('esperar a grade terminar de ler o custo'); else if (pisos.indexOf('erro') >= 0) f.push('o custo, que n\u00e3o consegui ler no Bling (feche e aperte "Ler custos de novo")');
      else if (pisos.indexOf('abaixo') >= 0) f.push('o pre\u00e7o do ' + NOME[t] + ' est\u00e1 abaixo do piso custo+10%');
    }
    if (!p.descricao) f.push('descri\u00e7\u00e3o no cadastro do Bling');
    if (!(m.largura > 0 && m.altura > 0 && m.profundidade > 0 && m.peso_g > 0)) f.push('medidas e peso da embalagem');
    var semFoto = temVar(it) ? l.filter(function (v) { return !fotosDa(it, v).length; }).length : !p.fotos.links.length;
    if (semFoto) f.push(p.fotos.dentro ? 'foto por link (as deste produto foram enviadas direto no Bling)' : 'foto no Bling' + (temVar(it) ? ' em ' + semFoto + ' varia\u00e7\u00e3o(\u00f5es)' : ''));
    eixos(it).forEach(function (n) { if (!it.eixo[n]) f.push('diga qual campo do Mercado Livre \u00e9 "' + n + '"'); });
    /* no ML todas as varia\u00e7\u00f5es t\u00eam os mesmos campos, e nenhuma repete a outra (Codex #2439) */
    var chaves = {}; l.forEach(function (v) {
      var tem = {}, k; v.opcoes.forEach(function (o) { tem[o.nome] = String(o.valor || '').trim(); });
      eixos(it).forEach(function (n) { if (!tem[n]) f.push('a varia\u00e7\u00e3o ' + v.sku + ' est\u00e1 sem "' + n + '" no Bling'); });
      k = eixos(it).map(function (n) { return plano(tem[n]); }).join('|'); if (temVar(it) && chaves[k]) f.push('as varia\u00e7\u00f5es ' + chaves[k] + ' e ' + v.sku + ' s\u00e3o iguais'); chaves[k] = v.sku;
    });
    var eu = usados(it); if (eu.some(function (x, i) { return eu.indexOf(x) !== i; })) f.push('duas varia\u00e7\u00f5es est\u00e3o no mesmo campo do Mercado Livre');
    cat.campos.forEach(function (c) { if (c.obrigatorio && c.id !== 'GTIN' && c.id !== 'EMPTY_GTIN_REASON' && eu.indexOf(c.id) < 0 && !String(it.valores[c.id] || '').trim()) f.push(c.nome);
      var ruim = eu.indexOf(c.id) < 0 ? naoServe(c, it.valores[c.id]) : l.reduce(function (r, v) { return r || v.opcoes.reduce(function (s, o) { return s || (it.eixo[o.nome] === c.id ? naoServe(c, o.valor) : ''); }, ''); }, ''); if (ruim) f.push(c.nome + ': ' + ruim); });
    return f;
  }
  function precoDa(it, v, t) { var x = it.vars[v.sku][t]; return x > 0 ? x : it.precos[t]; }
  function fotosDa(it, v) { var max = (it.cat && it.cat.fotos_max) || 12, l = v && v.fotos.links.length ? v.fotos.links : it.prod.fotos.links; return l.slice(0, max); }

  /* "t\u00edtulo - 40". O do an\u00fancio usa o limite inteiro; o da varia\u00e7\u00e3o, que leva o valor no fim, encurta o t\u00edtulo numa palavra inteira pra caber (Codex #2439) */
  function tituloDaVar(titulo, v, max) {
    var fim = ' - ' + v.opcoes.map(function (o) { return o.valor; }).join(' '), cabe = Math.max(0, max - fim.length); if (titulo.length <= cabe) return titulo + fim;
    var c = titulo.slice(0, cabe + 1), i = c.lastIndexOf(' '); return ((i > 0 ? c.slice(0, i) : titulo.slice(0, cabe)).trim() + fim).slice(0, max);
  }
  /* \u2192 [{ nome, linhas: [[...]] }], uma aba por categoria */
  function esteiraAbasNovo(itens, t, loja) {
    var abas = {}, ordem = [];
    itens.forEach(function (it) { if (!abas[it.cat.id]) { abas[it.cat.id] = { cat: it.cat, itens: [] }; ordem.push(it.cat.id); } abas[it.cat.id].itens.push(it); });
    return ordem.map(function (id) {
      var a = abas[id], campos = a.cat.campos, tit = ANTES.concat(campos.map(function (c) { return c.nome + ' [' + c.id + ']'; }), DEPOIS), linhas = [tit, tit.map(function (_, i) { return i ? null : '\u26A0 Instru\u00e7\u00f5es'; })];
      a.itens.forEach(function (it) {
        var p = it.prod, vs = marcadas(it), todas = p.variacoes, v = temVar(it), m = it.medidas, eu = usados(it), titulo = it.titulos[t].trim();
        function linha(f, sku, gtin) {
          var ops = {}; if (f) f.opcoes.forEach(function (o) { ops[it.eixo[o.nome]] = o.valor; });
          var semEan = !gtin && (f || !v), nome = f ? tituloDaVar(titulo, f, limite(a.cat)) : titulo;
          /* o pai com variações só leva o frete grátis se TODAS custam R$ 79 ou mais: ligado nele, valeria também pras baratas */
          var preco = cent(f ? precoDa(it, f, t) : it.precos[t] > 0 ? it.precos[t] : precoDa(it, vs[0], t)), gratis = f || !v ? preco >= GRATIS_DE : vs.every(function (y) { return precoDa(it, y, t) >= GRATIS_DE; });
          return [sku, f ? p.sku : null, f ? (it.vars[f.sku].vai ? 'S' : 'N') : null, Number(loja), nome, 'Marketplace', null, preco, NOME[t], f || !v ? fotosDa(it, f).join('|') : null, p.descricao, 'Novo', DE_FABRICA, '3 meses']
            .concat(campos.map(function (c) {
              if (c.id === 'GTIN') return gtin || null; if (c.id === 'EMPTY_GTIN_REASON') return semEan ? SEM_EAN : null;
              if (eu.indexOf(c.id) >= 0) return f ? comUnidade(c, ops[c.id]) || null : null; return comUnidade(c, it.valores[c.id]) || null;
            }), f ? [null, null, null, null] : [m.largura, m.altura, m.profundidade, m.peso_g], ['ME2', gratis ? 'S' : 'N', 'N']);
        }
        linhas.push(linha(null, p.sku, v ? '' : p.gtin)); todas.forEach(function (x) { linhas.push(linha(x, x.sku, x.gtin)); });
      });
      return { nome: (id + ' - ' + (a.cat.caminho[1] || a.cat.nome)).replace(/[\[\]:*?\/\\']/g, ' ').slice(0, 31).trim(), cat: a.cat, linhas: linhas };
    });
  }
  /* o pedido de cadastro deste tipo (lib/ml-anuncio-bling › montar). Fotos, descri\u00e7\u00e3o, SKU e EAN o servidor l\u00ea do Bling */
  function esteiraPedidoNovo(it, t, loja) {
    var eu = usados(it), campos = {}, v = temVar(it); it.cat.campos.forEach(function (c) { var x = eu.indexOf(c.id) < 0 && c.id !== 'GTIN' && c.id !== 'EMPTY_GTIN_REASON' ? comUnidade(c, it.valores[c.id]) : ''; if (x) campos[c.id] = x; });
    return { acao: 'criar', produto: String(it.idp), loja: String(loja), tipo: t, titulo: it.titulos[t].trim(), preco: it.precos[t] > 0 ? cent(it.precos[t]) : null, categoria: it.cat.id, campos: campos, medidas: Object.assign({}, it.medidas),
      variacoes: v ? marcadas(it).map(function (x) { var c = {}; x.opcoes.forEach(function (o) { var k = it.eixo[o.nome]; c[k || '?'] = comUnidade(campoDe(it.cat, k) || {}, o.valor); });   /* sem o campo escolhido o pedido n\u00e3o serve, e quem compara v\u00ea que mudou (Codex #2481) */ return { sku: x.sku, preco: it.vars[x.sku][t] > 0 ? cent(it.vars[x.sku][t]) : null, campos: c }; }) : [] };
  }
  /* o que impede esta a\u00e7\u00e3o agora \u2192 texto ou ''. Conferir, apagar e acertar o que j\u00e1 est\u00e1 publicado n\u00e3o dependem do que est\u00e1 na tela */
  function esteiraParaCadastro(it, t, acao, piso) {
    if (acao === 'conferir' || acao === 'apagar' || (acao === 'publicar' && it.fez[t] && it.fez[t].mlb)) return ''; var f = esteiraFaltaNovo(it, t, piso); return f.length ? 'N\u00e3o fiz nada. Falta: ' + f.join('; ') + '.' : '';
  }
  /* a aba de ajuda que o arquivo do Bling tamb\u00e9m traz: os valores que cada coluna aceita */
  function abaDeOpcoes(abas) {
    var l = []; abas.forEach(function (a) {
      var tit = a.linhas[0], ac = tit.map(function (n) { if (/^Anunciar|^Frete|^Retirada/.test(n)) return ['S', 'N']; if (n === 'Modalidade') return ['Cl\u00e1ssico', 'Premium']; if (n === 'Condi\u00e7\u00e3o') return ['Novo']; var c = a.cat.campos.filter(function (x) { return n === x.nome + ' [' + x.id + ']'; })[0]; return c && c.so_da_lista ? c.valores : []; });
      l.push(['Categoria: ' + a.cat.id + ' - ' + a.cat.nome], tit, ac.map(function (v) { return v.length ? 'Valores aceitos' : null; }));
      for (var i = 0, m = Math.max.apply(null, ac.map(function (v) { return v.length; })); i < m; i++) l.push(ac.map(function (v) { return v[i] || null; }));
      l.push([], []);
    });
    return { nome: 'Op\u00e7\u00f5es de preenchimento', linhas: l };
  }
  /* \u2192 [{ nome, texto }] do .xlsx. x: { esc, letra } (os do gerador da Esteira) */
  function esteiraXlsxNovo(abas, loja, x) {
    var todas = abas.concat([abaDeOpcoes(abas), { nome: 'REFERENCIA - Lojas', linhas: [['Id', 'Nome', 'Tipo Integra\u00e7\u00e3o'], [Number(loja.id), loja.nome, 'MercadoLivre']] }, { nome: 'REFERENCIA - Garantia', linhas: [['Id', 'Nome']].concat(GARANTIAS) }]);
    var NS = 'http://schemas.openxmlformats.org/', cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', arq = [];
    function cel(r, c, v) {
      if (v == null || v === '') return ''; var ref = x.letra(c) + (r + 1); if (typeof v === 'number') return isFinite(v) ? '<c r="' + ref + '"><v>' + v + '</v></c>' : '';
      return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + x.esc(String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').slice(0, 32000)) + '</t></is></c>';
    }
    todas.forEach(function (a, i) { arq.push({ nome: 'xl/worksheets/sheet' + (i + 1) + '.xml', texto: cab + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main"><sheetData>' + a.linhas.map(function (l, r) { return '<row r="' + (r + 1) + '">' + l.map(function (v, c) { return cel(r, c, v); }).join('') + '</row>'; }).join('') + '</sheetData></worksheet>' }); });
    var W = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return [{ nome: '[Content_Types].xml', texto: cab + '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + W + 'sheet.main+xml"/>' + todas.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + W + 'worksheet+xml"/>'; }).join('') + '</Types>' },
      { nome: '_rels/.rels', texto: cab + '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + NS + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { nome: 'xl/workbook.xml', texto: cab + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + NS + 'officeDocument/2006/relationships"><sheets>' + todas.map(function (a, i) { return '<sheet name="' + x.esc(a.nome) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>' },
      { nome: 'xl/_rels/workbook.xml.rels', texto: cab + '<Relationships xmlns="' + NS + 'package/2006/relationships">' + todas.map(function (_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + NS + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '</Relationships>' }].concat(arq);
  }

  /* ── a tela ── */
  var CSS = '#gNovo{position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font:13px/1.45 Inter,Arial,sans-serif;color:#e7e9ee}#gNovo *{box-sizing:border-box}' +
    '#gNovo .n-q{background:#12151c;border:1px solid #363c4a;border-radius:10px;width:min(1060px,96vw);max-height:94vh;display:flex;flex-direction:column}#gNovo .n-t,#gNovo .n-r{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 14px}#gNovo .n-t{border-bottom:1px solid #2a2f3a}#gNovo .n-r{border-top:1px solid #2a2f3a}' +
    '#gNovo .n-c{overflow:auto;padding:10px 14px;display:flex;flex-direction:column;gap:10px}#gNovo .n-p{background:#171a22;border:1px solid #2a2f3a;border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;flex-shrink:0}#gNovo .n-l{display:flex;gap:8px;align-items:center;flex-wrap:wrap}' +
    '#gNovo input,#gNovo select{background:#0d1117;border:1px solid #363c4a;border-radius:5px;padding:5px 7px;color:#e7e9ee;font:inherit;font-size:12.5px}#gNovo input[type=checkbox]{padding:0;width:15px;height:15px}#gNovo .n-tit{flex:1 1 320px}#gNovo .n-pr{width:84px;text-align:right}#gNovo .n-md{width:62px}#gNovo label{display:inline-flex;gap:5px;align-items:center}' +
    '#gNovo .n-b{cursor:pointer;border:1px solid #363c4a;border-radius:6px;padding:6px 11px;background:#1e222c;color:#e7e9ee;font:inherit;font-size:12px}#gNovo .n-b.v{background:#2ea043;border-color:#2ea043;font-weight:700}#gNovo .n-b:disabled{opacity:.45;cursor:default}#gNovo .n-s{color:#9aa2b1;font-size:12px}#gNovo .n-x{color:#f0b429;font-size:12px}#gNovo .n-ok{color:#4ade80;font-size:12px}#gNovo .n-er{color:#f87171}#gNovo .n-tipo{min-width:92px;font-weight:600}' +
    '#gNovo .n-at{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px 10px}#gNovo .n-at label{flex-direction:column;align-items:stretch;gap:2px}#gNovo table{border-collapse:collapse;font-size:12px}#gNovo td,#gNovo th{padding:3px 8px;text-align:left;border-bottom:1px solid #232834}#gNovo .n-cat{display:flex;flex-direction:column;gap:3px;align-items:flex-start}#gNovo .n-cat .n-b{text-align:left}';
  /* amb: { doc, linhas, guarda, loja: { id, nome }, pedir(msg) \u2192 { ok, dados } | { ok: false, motivo }, categoriaDe(linha) \u2192 Promise 'MLB\u2026' | '', piso(it, preco), esc, num(texto), fmt(n), cadastrar(pedido) \u2192 { ok, dados } | { ok: false, motivo, dados?, sem_resposta? }, confirma(texto), baixar(nome, arquivos), abrir(url), xlsx: { esc, letra } } */
  /* a janela que est\u00e1 na tela AGORA. A leitura que come\u00e7ou numa janela j\u00e1 fechada termina no mesmo item (`guarda`), e quem se redesenha \u00e9 a aberta (Codex #2439) */
  var naTela = null;
  function esteiraAbrirNovoML(amb) {
    var d = amb.doc, e = amb.esc, itens = amb.guarda, velho = d.getElementById('gNovo'); if (velho) velho.remove();
    var tela = d.createElement('div'); tela.id = 'gNovo';
    tela.innerHTML = '<style>' + CSS + '</style><div class="n-q"><div class="n-t"><b style="flex:1">Anunciar no Mercado Livre</b><button class="n-b" data-a="fechar">\u2715 Fechar</button></div><div class="n-c"></div><div class="n-r"></div></div>';
    var corpo = tela.querySelector('.n-c'), rod = tela.querySelector('.n-r');
    amb.linhas.forEach(function (l) { var p = d.createElement('div'); p.className = 'n-p'; p.dataset.i = l.idp; corpo.appendChild(p); if (!itens[l.idp] || itens[l.idp].erro) itens[l.idp] = { lendo: true, linha: l }; else if (itens[l.idp].prod) { var ml = l.ml || {}; itens[l.idp].precos = { c: ml.precoC > 0 ? ml.precoC : null, p: ml.precoP > 0 ? ml.precoP : null }; } });
    function meus() { return amb.linhas.map(function (l) { return itens[l.idp]; }); }
    function falta(it, t) { return esteiraFaltaNovo(it, t, amb.piso); }

    function mudou(id) { if (naTela) naTela(id); }
    function aberta() { return naTela === redesenha; }
    /* a categoria chega enquanto a pessoa digita: redesenha e devolve o cursor pro mesmo campo */
    function redesenha(id) {
      var a = d.activeElement, x = a && a.dataset && a.dataset.c && corpo.contains(a) && a.closest('.n-p').dataset.i === String(id) ? a.dataset : null, pos = x && a.selectionStart;
      cartao(id); rodape(); if (!x) return;
      var n = Array.prototype.filter.call(corpo.querySelectorAll('[data-i="' + id + '"] [data-c]'), function (y) { return y.dataset.c === x.c && y.dataset.t === x.t && y.dataset.v === x.v; })[0];
      if (n) { n.focus(); if (pos != null && n.setSelectionRange) n.setSelectionRange(pos, pos); }
    }

    function cartao(id) {
      var it = itens[id], c = corpo.querySelector('[data-i="' + id + '"]'); if (!c) return;
      if (it.lendo) { c.innerHTML = '<span class="n-s">Lendo ' + e(it.linha.sku || it.linha.nome) + ' no Bling...</span>'; return; }
      if (it.erro) { c.innerHTML = '<b>' + e(it.linha.sku || it.linha.nome) + '</b><span class="n-er">N\u00e3o consegui ler: ' + e(it.erro) + '</span>'; return; }
      var p = it.prod, cat = it.cat, h = '<div><b>' + e(p.sku) + '</b> <span class="n-s">' + e(p.nome) + '</span></div>';
      h += '<div class="n-cat"><div class="n-l"><b>Categoria:</b> ' + (cat ? '<span' + (cat.folha ? '' : ' class="n-x"') + '>' + e(cat.caminho.join(' > ')) + (cat.folha ? '' : ' (escolha uma mais espec\u00edfica)') + '</span>' : '<span class="n-x">' + e(it.catMsg || 'nenhuma') + '</span>') +
        '<input data-c="busca" placeholder="procurar, ex.: lixa" value="' + e(it.busca || '') + '" style="width:170px"><button class="n-b" data-a="buscar">Trocar</button></div>' + (it.achadas || []).map(function (x) { return '<button class="n-b" data-a="cat" data-v="' + e(x.id) + '">' + e(x.caminho.join(' > ')) + '</button>'; }).join('') + '</div>';
      TIPOS.forEach(function (t) {
        h += '<div class="n-l"><label class="n-tipo"><input type="checkbox" data-c="vai" data-t="' + t[0] + '"' + (it.vai[t[0]] ? ' checked' : '') + '>' + t[1] + '</label><input class="n-tit" data-c="titulo" data-t="' + t[0] + '" value="' + e(it.titulos[t[0]]) + '" placeholder="T\u00edtulo do ' + t[1] + '"><span class="n-s" data-conta="' + t[0] + '"></span>' +
          '<span>R$ <b>' + (it.precos[t[0]] > 0 ? amb.fmt(it.precos[t[0]]) : '<span class="n-x">sem pre\u00e7o na grade</span>') + '</b></span>' + (it.ja[t[0]] ? '<span class="n-x">j\u00e1 tem ' + it.ja[t[0]] + ' an\u00fancio(s) ' + t[1] + '</span>' : '') + '</div><div class="n-l n-bl" data-bl="' + t[0] + '"></div>';
      });
      if (cat && cat.folha) {
        var eu = usados(it), pede = cat.campos.filter(function (x) { return (x.obrigatorio || x.pode_ser) && x.id !== 'GTIN' && x.id !== 'EMPTY_GTIN_REASON' && eu.indexOf(x.id) < 0; }), mais = cat.campos.filter(function (x) { return pede.indexOf(x) < 0 && x.id !== 'GTIN' && x.id !== 'EMPTY_GTIN_REASON' && eu.indexOf(x.id) < 0; });
        var um = function (x) {
          var v = it.valores[x.id] || '', nome = e(x.nome) + (x.obrigatorio ? ' *' : '');
          if (x.so_da_lista && x.valores.length) return '<label>' + nome + '<select data-c="campo" data-v="' + e(x.id) + '"><option></option>' + x.valores.map(function (y) { return '<option' + (y === v ? ' selected' : '') + '>' + e(y) + '</option>'; }).join('') + '</select></label>';
          var lista = x.valores.length ? 'nl-' + id + '-' + x.id : ''; return '<label>' + nome + '<input data-c="campo" data-v="' + e(x.id) + '" value="' + e(v) + '"' + (x.unidade ? ' placeholder="ex.: 10 ' + e(x.unidade) + '"' : '') + (lista ? ' list="' + e(lista) + '"><datalist id="' + e(lista) + '">' + x.valores.map(function (y) { return '<option value="' + e(y) + '">'; }).join('') + '</datalist>' : '>') + '</label>';
        };
        h += '<div class="n-at">' + pede.map(um).join('') + '</div>' + (mais.length ? '<details' + (it.mais ? ' open' : '') + '><summary class="n-s" style="cursor:pointer">mais campos da ficha t\u00e9cnica (' + mais.length + ', opcionais)</summary><div class="n-at" style="margin-top:6px">' + mais.map(um).join('') + '</div></details>' : '');
        eixos(it).forEach(function (n) { h += '<div class="n-l">"' + e(n) + '" no Mercado Livre \u00e9: <select data-c="eixo" data-v="' + e(n) + '"><option value="">escolha</option>' + cat.campos.filter(function (x) { return x.variacao || x.varia || x.obrigatorio || x.pode_ser || x.id === it.eixo[n]; }).map(function (x) { return '<option value="' + e(x.id) + '"' + (x.id === it.eixo[n] ? ' selected' : '') + '>' + e(x.nome) + '</option>'; }).join('') + '</select></div>'; });
      }
      h += '<div class="n-l"><b>Embalagem:</b>' + [['largura', 'larg.'], ['altura', 'alt.'], ['profundidade', 'comp.'], ['peso_g', 'peso']].map(function (m) { return '<label>' + m[1] + ' <input class="n-md" inputmode="numeric" data-c="medida" data-v="' + m[0] + '" value="' + e(it.medidas[m[0]] || '') + '">' + (m[0] === 'peso_g' ? 'g' : 'cm') + '</label>'; }).join('') + '<span class="n-s">frete gr\u00e1tis s\u00f3 a partir de R$ 79 \u00b7 garantia de f\u00e1brica 3 meses \u00b7 sem retirada em m\u00e3os</span></div>';
      if (temVar(it)) h += '<details' + (it.abriu ? ' open' : '') + ' data-d="vars"><summary style="cursor:pointer"><b>Varia\u00e7\u00f5es</b> <span class="n-s" data-nvar></span></summary><table><tr><th></th><th>SKU</th><th>Varia\u00e7\u00e3o</th><th>Fotos</th><th>Cl\u00e1ssico R$</th><th>Premium R$</th></tr>' + p.variacoes.map(function (v) {
        var x = it.vars[v.sku], cel = function (t) { return '<td><input class="n-pr" inputmode="decimal" data-c="vpreco" data-t="' + t + '" data-v="' + e(v.sku) + '" value="' + (x[t] > 0 ? amb.fmt(x[t]) : '') + '" placeholder="' + (it.precos[t] > 0 ? amb.fmt(it.precos[t]) : '') + '"></td>'; };
        return '<tr><td><input type="checkbox" data-c="var" data-v="' + e(v.sku) + '"' + (x.vai ? ' checked' : '') + '></td><td>' + e(v.sku) + '</td><td>' + e(v.opcoes.map(function (o) { return o.valor; }).join(' ')) + (v.estoque != null && v.estoque <= 0 ? ' <span class="n-x">sem estoque</span>' : '') + '</td><td>' + fotosDa(it, v).length + '</td>' + cel('c') + cel('p') + '</tr>';
      }).join('') + '</table></details>';
      c.innerHTML = h + '<div data-falta></div>'; situacao(id);
    }
    /* s\u00f3 os textos que mudam enquanto a pessoa digita: redesenhar tiraria o cursor do campo */
    function situacao(id) {
      var it = itens[id], c = corpo.querySelector('[data-i="' + id + '"]'); if (!c || !it.prod) return rodape();
      TIPOS.forEach(function (t) { var s = c.querySelector('[data-conta="' + t[0] + '"]'), n = it.titulos[t[0]].trim().length, m = limite(it.cat); s.textContent = n + '/' + m; s.className = n > m ? 'n-er' : 'n-s'; });
      var nv = c.querySelector('[data-nvar]'); if (nv) nv.textContent = marcadas(it).length + ' de ' + it.prod.variacoes.length + ' v\u00e3o';
      var f = []; TIPOS.forEach(function (t) { if (it.vai[t[0]]) falta(it, t[0]).forEach(function (x) { if (f.indexOf(x) < 0) f.push(x); }); });
      var q = c.querySelector('[data-falta]'), nenhum = !it.vai.c && !it.vai.p; q.className = f.length || nenhum ? 'n-x' : 'n-ok'; q.textContent = nenhum ? 'Nenhum tipo marcado: este n\u00e3o vai.' : f.length ? 'Falta: ' + f.join('; ') + '.' : '\u2714 pronto'; noBling(id, 'c'); noBling(id, 'p'); rodape();
    }
    /* mudou algo depois do rascunho? O que est\u00e1 no Bling j\u00e1 n\u00e3o \u00e9 o que est\u00e1 na tela */
    function mudouDepois(it, t) { return !it.cat || !it.cat.folha || JSON.stringify(esteiraPedidoNovo(it, t, amb.loja.id)) !== it.fez[t].pedido; }
    function noBling(id, t) {
      var it = itens[id], c = corpo.querySelector('[data-i="' + id + '"] [data-bl="' + t + '"]'), f = it.fez[t], n = NOME[t], b = function (a, x, v) { return '<button class="n-b' + (v ? ' v' : '') + '" data-a="' + a + '" data-t="' + t + '">' + x + '</button>'; }; if (!c) return;
      var avisos = f && f.faltas && f.faltas.length ? '<span class="n-x">Confira: ' + e(f.faltas.join('; ')) + '.</span>' : '', erro = f && f.erro ? '<span class="n-er">' + e(f.erro) + '</span>' : '', h = '';
      if (f && f.andando) h = '<span class="n-s">' + e(f.andando) + '</span>';
      else if (f && f.mlb) h = '<span class="n-ok">\u2714 ' + n + ' publicado: ' + e(f.mlb) + (f.situacao && f.situacao !== 'active' ? ' (' + e(f.situacao) + ')' : '') + '</span>' + b('verml', '\u2197 Ver no Mercado Livre') + avisos + (f.faltas && f.faltas.length ? b('publicar', 'Acertar de novo') : '') + erro;
      else if (f && f.id && f.aguardando) h = '<span class="n-x">' + n + ' enviado: ' + e(f.aviso || 'esperando o Mercado Livre') + '.</span>' + b('conferir', 'Ver se j\u00e1 entrou') + (f.situacao === 2 ? (mudouDepois(it, t) ? b('refazer', 'Voc\u00ea mudou algo: refazer o rascunho') : b('publicar', 'Publicar de novo')) : '') + erro;
      else if (f && f.id) h = mudouDepois(it, t) ? '<span class="n-x">Voc\u00ea mudou algo depois do rascunho do ' + n + '.</span>' + b('refazer', 'Refazer o rascunho') + b('apagar', 'Apagar') + erro : '<span class="n-ok">\u2714 rascunho do ' + n + ' no Bling</span>' + avisos + b('publicar', 'Publicar no Mercado Livre', true) + b('apagar', 'Apagar') + erro;
      else if (it.vai[t]) h = (falta(it, t).length ? '' : b('criar', 'Criar ' + n + ' no Bling', true)) + erro + (f && f.rascunho ? b('trocar', 'Apagar aquele e criar este') + b('mesmo', 'Criar mesmo assim') : '');
      c.innerHTML = h;
    }
    /* uma a\u00e7\u00e3o por tipo de cada vez. A janela pode fechar no meio: a resposta fica no item */
    async function cadastra(id, t, acao) {
      var it = itens[id], f = it.fez[t] || (it.fez[t] = {}), loja = String(amb.loja.id), manda = function (x) { return amb.cadastrar(Object.assign({ produto: String(it.idp), loja: loja }, x)); }; if (f.andando) return;
      /* por qualquer caminho (criar, mesmo assim, trocar, refazer, publicar): com algo faltando ou abaixo do piso n\u00e3o vai, e nada \u00e9 apagado antes (Codex #2481) */
      var parado = esteiraParaCadastro(it, t, acao, amb.piso); if (parado) { f.erro = parado; mudou(id); return; }
      if (acao === 'publicar' && !f.mlb && !amb.confirma('Publicar no Mercado Livre o ' + NOME[t] + ' de ' + it.prod.sku + '?\n\n' + it.titulos[t].trim() + '\nR$ ' + amb.fmt(it.precos[t] > 0 ? it.precos[t] : precoDa(it, marcadas(it)[0], t)) + (f.faltas && f.faltas.length ? '\n\nN\u00e3o deu pra confirmar no rascunho: ' + f.faltas.join('; ') : ''))) return;
      var anda = function (x) { f.andando = x; f.erro = ''; mudou(id); }, r, motivo = function (y) { return (y && y.motivo) || 'o servidor n\u00e3o respondeu'; };
      try {
        if (acao === 'apagar' || acao === 'refazer' || acao === 'trocar') {
          anda('Apagando o rascunho...'); r = await manda({ acao: 'apagar', id: acao === 'trocar' ? f.rascunho : f.id });
          if (!r || !r.ok) { f.erro = 'N\u00e3o apaguei: ' + motivo(r); return; } it.fez[t] = f = { andando: f.andando }; if (acao === 'apagar') return;
        }
        if (acao === 'publicar' || acao === 'conferir') {
          anda(acao === 'publicar' ? 'Publicando no Mercado Livre...' : 'Conferindo...'); r = await manda({ acao: acao, id: f.id });
          if (r && r.ok && r.dados.mlb && acao === 'conferir' && r.dados.faltas && r.dados.faltas.length) r = await manda({ acao: 'publicar', id: f.id });   /* j\u00e1 entrou: n\u00e3o publica de novo, s\u00f3 acerta a garantia e a retirada */
          if (!r || !r.ok) { f.erro = (acao === 'publicar' ? 'N\u00e3o publicou: ' : 'N\u00e3o consegui ver: ') + motivo(r); if (r && r.sem_resposta) { f.erro = ''; f.aguardando = true; f.aviso = 'o servidor n\u00e3o respondeu, ent\u00e3o n\u00e3o sei se foi'; } return; }
          f.mlb = r.dados.mlb || ''; f.aguardando = !f.mlb; f.aviso = r.dados.aviso || ''; f.situacao = r.dados.situacao; f.faltas = r.dados.faltas || []; return;
        }
        var p = esteiraPedidoNovo(it, t, loja), txt = JSON.stringify(p); f.rascunho = ''; anda('Criando o rascunho no Bling... pode levar at\u00e9 um minuto.');
        r = await amb.cadastrar(acao === 'mesmo' ? Object.assign({}, p, { mesmo_assim: true }) : p);
        if (r && r.ok && r.dados.id) { f.id = r.dados.id; f.faltas = r.dados.faltas || []; f.pedido = txt; return; }
        f.erro = 'N\u00e3o criou: ' + motivo(r); f.rascunho = (r && r.dados && r.dados.rascunho) || ''; if (r && r.sem_resposta && !r.dados) f.erro = 'O servidor n\u00e3o respondeu, ent\u00e3o n\u00e3o sei se criou. Clique em criar de novo: se o rascunho existir, ele avisa.';
      } finally { f.andando = ''; mudou(id); }
    }
    function prontos(t) { var vao = meus().filter(function (it) { return it.prod && it.vai[t]; }); return { vao: vao, ruins: vao.filter(function (it) { return falta(it, t).length; }) }; }
    function rodape() {
      var lendo = meus().filter(function (it) { return it.lendo; }).length;
      rod.innerHTML = '<span class="n-s" style="flex:1 1 300px">' + (lendo ? 'Lendo os produtos...' : 'Criar deixa um rascunho no Bling e confere. S\u00f3 vai pro Mercado Livre quando voc\u00ea clicar em publicar.') + '</span><details' + (rod.dataset.pl ? ' open' : '') + '><summary class="n-s" style="cursor:pointer">prefiro por planilha</summary><div class="n-l" style="margin-top:6px">' + TIPOS.map(function (t) { var p = prontos(t[0]); return '<button class="n-b v" data-a="gerar" data-t="' + t[0] + '"' + (lendo || !p.vao.length || p.ruins.length ? ' disabled' : '') + '>\u2B07 Planilha do ' + t[1] + ' (' + p.vao.length + ')</button>'; }).join('') + '<button class="n-b" data-a="bling">\u2197 Abrir a tela do Bling</button>' +
        '<span class="n-s" style="flex:1 1 300px">' + ('Baixe uma planilha, abra a tela do Bling, suba na setinha pra cima (\u2B06) e escolha ver a pr\u00e9via. Um tipo por vez: pro outro, abra a tela de novo. Quem publica \u00e9 voc\u00ea, l\u00e1.') + '</span></div></details>';
    }
    async function porCat(id, cat) {
      var it = itens[id]; it.catPedida = cat; it.achadas = null; it.catMsg = 'lendo...'; it.cat = null; mudou(id); var r = await amb.pedir({ categoria: cat }); if (it.catPedida !== cat) return;
      if (r && r.ok && r.dados.categoria) esteiraPorCategoria(it, r.dados.categoria); else it.catMsg = 'n\u00e3o consegui ler a categoria (' + ((r && r.motivo) || 'sem resposta') + ')'; mudou(id);
    }
    async function ler(l) {
      var r = await amb.pedir({ produto: l.idp }), id = l.idp; if (!r || !r.ok || !r.dados.produto) { itens[id] = { erro: (r && r.motivo) || 'o servidor n\u00e3o respondeu', linha: l }; mudou(id); return; }
      var it = itens[id] = esteiraItemNovo(l, r.dados.produto); it.linha = l; await categoria(l);
    }
    async function categoria(l) {
      var id = l.idp, it = itens[id]; it.catMsg = 'procurando a do cadastro...'; mudou(id);
      var cat = ''; try { cat = await amb.categoriaDe(l); } catch (x) { cat = ''; } if (it.catPedida) return; if (cat) await porCat(id, cat); else { it.catMsg = 'a categoria deste produto no Bling n\u00e3o est\u00e1 ligada ao Mercado Livre: procure aqui'; mudou(id); }
    }
    async function buscar(id) {
      var it = itens[id], q = String(it.busca || '').trim(); if (q.length < 3) return; var r = await amb.pedir({ buscar: q }); if (it.busca.trim() !== q) return;
      it.achadas = r && r.ok ? r.dados.categorias : []; if (!it.achadas.length && !it.cat) it.catMsg = r && r.ok ? 'nada parecido com "' + q + '"' : 'a busca falhou (' + ((r && r.motivo) || 'sem resposta') + ')'; mudou(id);
      if (!it.achadas.length && it.cat && aberta()) { var a = corpo.querySelector('[data-i="' + id + '"] [data-falta]'); a.className = 'n-x'; a.textContent = r && r.ok ? 'Nada parecido com "' + q + '".' : 'A busca falhou.'; }
    }
    function gerar(t) {
      var p = prontos(t); if (!p.vao.length || p.ruins.length) return;
      amb.baixar('anuncios-ml-' + (t === 'c' ? 'classico' : 'premium'), esteiraXlsxNovo(esteiraAbasNovo(p.vao, t, amb.loja.id), amb.loja, amb.xlsx));
    }
    tela.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a, c = b.closest('.n-p'), id = c && c.dataset.i;
      if (a === 'fechar') { naTela = null; tela.remove(); } else if (a === 'buscar') buscar(id); else if (a === 'cat') porCat(id, b.dataset.v); else if (a === 'gerar') gerar(b.dataset.t);
      else if (a === 'verml') amb.abrir('https://www.mercadolivre.com.br/anuncios/lista?search=' + encodeURIComponent(itens[id].fez[b.dataset.t].mlb)); else if (['criar', 'mesmo', 'trocar', 'refazer', 'publicar', 'conferir', 'apagar'].indexOf(a) >= 0) cadastra(id, b.dataset.t, a);
      else if (a === 'bling') amb.abrir('https://novo.bling.com.br/ads/new-mass?storeId=' + encodeURIComponent(amb.loja.id));
    });
    tela.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.dataset.c === 'busca') buscar(ev.target.closest('.n-p').dataset.i); });
    tela.addEventListener('toggle', function (ev) { var c = ev.target.closest && ev.target.closest('.n-p'), it = c && itens[c.dataset.i]; if (rod.contains(ev.target)) rod.dataset.pl = ev.target.open ? '1' : ''; if (it) it[ev.target.dataset.d ? 'abriu' : 'mais'] = ev.target.open; }, true);
    tela.addEventListener('input', function (ev) {
      var x = ev.target, q = x.dataset.c, c = x.closest('.n-p'), it = c && itens[c.dataset.i]; if (!q || !it || !it.prod) return; var t = x.dataset.t, v = x.dataset.v;
      if (q === 'busca') { it.busca = x.value; return; } if (q === 'vai') it.vai[t] = x.checked; else if (q === 'titulo') it.titulos[t] = x.value; else if (q === 'campo') it.valores[v] = x.value; else if (q === 'var') { it.vars[v].vai = x.checked; redesenha(c.dataset.i); return; }
      else if (q === 'medida') { var n = amb.num(x.value); it.medidas[v] = n > 0 ? Math.ceil(n) : null; } else if (q === 'vpreco') it.vars[v][t] = amb.num(x.value); else if (q === 'eixo') { it.eixo[v] = x.value; cartao(c.dataset.i); return; }
      situacao(c.dataset.i);
    });
    naTela = redesenha; d.body.appendChild(tela); amb.linhas.forEach(function (l) { cartao(l.idp); }); rodape();
    /* o custo da grade pode ainda estar sendo lido: quando chega, o "Falta:" e os bot\u00f5es mudam sozinhos */
    var lendoCusto = false;
    (function custos() { var ainda = meus().some(function (it) { return it.prod && amb.piso(it, 1) === 'lendo'; }); if (aberta() && ainda !== lendoCusto) amb.linhas.forEach(function (l) { situacao(l.idp); }); lendoCusto = ainda; if (aberta() && tela.isConnected) setTimeout(custos, 700); })();
    return (async function () {
      for (var i = 0; i < amb.linhas.length && aberta(); i++) {
        var l = amb.linhas[i], it = itens[l.idp];
        if (it.lendo) await (it.andando = it.andando || ler(l));   /* a janela de antes j\u00e1 pediu? espera a mesma resposta: a segunda apagaria o que a pessoa digitou */
        else if (it.prod && !it.cat && !/\.\.\.$/.test(it.catMsg || '')) { it.catPedida = null; await categoria(l); }   /* n\u00e3o deu da outra vez: tenta de novo */
      }
    })();
  }

  var tudo = { esteiraItemNovo: esteiraItemNovo, esteiraPorCategoria: esteiraPorCategoria, esteiraFaltaNovo: esteiraFaltaNovo, esteiraAbasNovo: esteiraAbasNovo, esteiraXlsxNovo: esteiraXlsxNovo, esteiraPedidoNovo: esteiraPedidoNovo, esteiraParaCadastro: esteiraParaCadastro, esteiraAbrirNovoML: esteiraAbrirNovoML };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
