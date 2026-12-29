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
    var ml = linha.ml || {}, tem = function (t) { return (ml.an || []).filter(function (a) { return a.tipo === t; }).length; }, vars = {};
    prod.variacoes.forEach(function (v) { vars[v.sku] = { vai: true, c: null, p: null }; });
    return { idp: linha.idp, fez: { c: null, p: null }, prod: prod, cat: null, valores: {}, eixo: {}, vars: vars, ja: { c: tem('c'), p: tem('p') }, vai: { c: !tem('c'), p: !tem('p') }, titulos: { c: '', p: '' }, precos: { c: ml.precoC > 0 ? ml.precoC : null, p: ml.precoP > 0 ? ml.precoP : null },
      medidas: medidasDe(prod) };
  }
  function medidasDe(prod) { var m = prod.medidas || {}, up = function (n) { return n > 0 ? Math.ceil(n) : null; }; return { largura: up(m.largura), altura: up(m.altura), profundidade: up(m.profundidade), peso_g: up(m.peso_g) }; }

  /* 2.1.69 \u2014 SALVAR E CONTINUAR DEPOIS. O dono (29/12): "vale tamb\u00e9m ter um bot\u00e3o de salvar, para se de repente a gente parar no meio, quiser salvar e depois voltar, n\u00e3o perder
     tudo que a gente j\u00e1 fez". O que a pessoa preencheu vai pro servidor (por empresa e por produto): quem come\u00e7ou num computador continua em outro, e o F5 n\u00e3o apaga.
     Guarda s\u00f3 o que \u00e9 DELA: a categoria escolhida, os tipos marcados, os t\u00edtulos, a ficha t\u00e9cnica, as varia\u00e7\u00f5es e o que j\u00e1 foi criado ou publicado. O pre\u00e7o vem sempre da grade, e
     das medidas s\u00f3 a que ela mudou (a do cadastro do Bling pode ter sido corrigida depois: a salva n\u00e3o pode passar por cima). */
  function marca(s) {   /* a impress\u00e3o digital de um texto (cyrb53): o pedido de 250 varia\u00e7\u00f5es n\u00e3o precisa ser guardado inteiro pra se saber que mudou */
    var a = 0xdeadbeef, b = 0x41c6ce57; for (var i = 0, c; i < s.length; i++) { c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  var MLB = /^MLB\d{5,15}$/, CAT = /^MLB\d{1,12}$/, MEDIDAS = ['largura', 'altura', 'profundidade', 'peso_g'];
  function esteiraGuardar(it) {
    var fez = {}, vars = {}, med = {}, doCadastro = medidasDe(it.prod), curto = function (v) { return String(v == null ? '' : v).slice(0, 300); };
    TIPOS.forEach(function (t) { var f = it.fez[t[0]]; fez[t[0]] = f && (f.id || f.mlb) ? { id: String(f.id || ''), pedido: String(f.pedido || ''), mlb: String(f.mlb || ''), situacao: f.situacao == null ? null : f.situacao, aguardando: !!f.aguardando, aviso: curto(f.aviso), faltas: (f.faltas || []).slice(0, 30).map(curto) } : null; });
    Object.keys(it.vars).forEach(function (k) { var x = it.vars[k]; vars[k] = { vai: !!x.vai, c: x.c > 0 ? x.c : null, p: x.p > 0 ? x.p : null }; });
    MEDIDAS.forEach(function (m) { if (it.medidas[m] > 0 && it.medidas[m] !== doCadastro[m]) med[m] = it.medidas[m]; });
    return { v: 1, cat: it.cat && it.cat.id ? it.cat.id : String(it.catPedida || ''), vai: { c: !!it.vai.c, p: !!it.vai.p }, titulos: { c: curto(it.titulos.c), p: curto(it.titulos.p) }, valores: Object.assign({}, it.valores), medidas: med, eixo: Object.assign({}, it.eixo), vars: vars, fez: fez };
  }
  /* p\u00f5e de volta no item (rec\u00e9m-lido do Bling) o que estava salvo. O que n\u00e3o serve mais \u2014 varia\u00e7\u00e3o que saiu do produto, valor fora do formato \u2014 fica de fora, sem derrubar o resto */
  function esteiraVoltar(it, g) {
    if (!g || typeof g !== 'object' || g.v !== 1) return it; var s = function (v) { return typeof v === 'string' ? v : ''; }, o = function (v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
    TIPOS.forEach(function (t) {
      var k = t[0], f = o(g.fez)[k]; if (typeof o(g.vai)[k] === 'boolean') it.vai[k] = g.vai[k]; it.titulos[k] = s(o(g.titulos)[k]);
      if (f && typeof f === 'object' && (/^\d{1,20}$/.test(s(f.id)) || MLB.test(s(f.mlb)))) it.fez[k] = { id: /^\d{1,20}$/.test(s(f.id)) ? f.id : '', pedido: s(f.pedido), mlb: MLB.test(s(f.mlb)) ? f.mlb : '', situacao: f.situacao == null ? null : f.situacao, aguardando: !!f.aguardando, aviso: s(f.aviso), faltas: (Array.isArray(f.faltas) ? f.faltas : []).filter(function (x) { return typeof x === 'string'; }) };
    });
    Object.keys(o(g.valores)).forEach(function (id) { if (typeof g.valores[id] === 'string') it.valores[id] = g.valores[id]; });
    MEDIDAS.forEach(function (m) { var n = Number(o(g.medidas)[m]); if (n > 0 && n < 1e6) it.medidas[m] = Math.ceil(n); });
    Object.keys(o(g.eixo)).forEach(function (n) { if (typeof g.eixo[n] === 'string') it.eixo[n] = g.eixo[n]; });
    Object.keys(it.vars).forEach(function (k) { var x = o(g.vars)[k]; if (x && typeof x === 'object') it.vars[k] = { vai: x.vai !== false, c: x.c > 0 ? Number(x.c) : null, p: x.p > 0 ? Number(x.p) : null }; });
    return it;
  }
  /* O SALVADOR \u2014 quando salvar e o que dizer do salvamento, sem tela (a tela s\u00f3 chama e mostra). O estado de cada item mora no `sv` dele (de(id) \u2192 o objeto, ou null se o item ainda
     n\u00e3o foi lido): ultimo (o texto que est\u00e1 no servidor), quando, erro, pend (mudou e ainda n\u00e3o foi), indo.
     o: { de(id), foto(id) \u2192 o texto do que est\u00e1 na tela, manda(id, foto) \u2192 Promise<{ ok, quando?, motivo? }>, mudou(), espera (ms), relogio?: { poe, tira } }
     Regras: salva sozinho `espera` depois da \u00faltima mudan\u00e7a; uma ida por item de cada vez (mudou no meio: vai de novo depois); o que falhou fica por salvar e \u00e9 DITO \u2014 n\u00e3o fica
     tentando sozinho, a pr\u00f3xima mudan\u00e7a, o bot\u00e3o ou a sa\u00edda da p\u00e1gina tentam; e nunca se diz "salvo" com algo por salvar, indo ou com erro. `ultimo` \u00e9 o que o servidor CONFIRMOU:
     depois de um salvar que n\u00e3o confirmou ele fica vazio (n\u00e3o se sabe o que ficou l\u00e1). `parado`: o item est\u00e1 sendo apagado no servidor, e nada dele sai at\u00e9 se saber (Codex #2509). */
  function esteiraSalvador(o) {
    var poe = (o.relogio && o.relogio.poe) || function (f, ms) { return setTimeout(f, ms); }, tira = (o.relogio && o.relogio.tira) || function (r) { clearTimeout(r); };
    function tocou(id, ja) { var s = o.de(id); if (!s) return; s.pend = true; tira(s.rel); s.rel = null; if (s.parado) return; if (ja) return salvar(id); s.rel = poe(function () { salvar(id); }, o.espera); o.mudou(); }
    /* `saindo`: a p\u00e1gina est\u00e1 indo embora (F5, fechou a aba). Um por vez \u00e9 a regra \u2014 quando o que est\u00e1 indo volta, o que mudou no meio vai. Mas a resposta n\u00e3o volta pra uma p\u00e1gina
       que morreu: saindo, o mais novo vai J\u00c1, atr\u00e1s do que est\u00e1 indo (o fundo da extens\u00e3o manda os dois do mesmo produto na ordem em que chegaram). `indo` conta os que est\u00e3o no ar
       e `indoFoto` \u00e9 o \u00faltimo mandado (Codex #2509) */
    async function salvar(id, saindo) {
      var s = o.de(id); if (!s || !s.pend || s.parado) return; tira(s.rel); s.rel = null; var foto = o.foto(id);
      if (s.indo && (!saindo || foto === s.indoFoto)) return;
      if (!s.indo && foto === s.ultimo) { s.pend = false; s.erro = ''; o.mudou(); return; }
      s.indo = (s.indo || 0) + 1; s.indoFoto = foto; o.mudou(); var r = null; try { r = await o.manda(id, foto); } catch (x) { r = null; }
      s.indo--; var agora = o.de(id) === s ? o.foto(id) : s.indoFoto;   /* o item foi trocado (come\u00e7ar do zero) enquanto ia: o que voltou \u00e9 do antigo */
      /* n\u00e3o confirmou: n\u00e3o se sabe mais o que est\u00e1 no servidor (o pedido pode ter chegado e s\u00f3 a resposta se perdido). O pr\u00f3ximo salvar VAI, mesmo que a tela volte ao que era */
      if (r && r.ok) { s.ultimo = foto; s.quando = r.quando || new Date().toISOString(); s.erro = ''; } else { s.erro = String((r && r.motivo) || 'o servidor n\u00e3o respondeu'); s.ultimo = null; }
      s.pend = !!s.erro || agora !== s.ultimo;   /* por salvar: o que falhou, ou o que est\u00e1 na tela e ainda n\u00e3o foi confirmado pelo servidor */
      o.mudou(); if (!s.erro && s.pend && !s.indo) tocou(id);
    }
    /* salva j\u00e1 o que est\u00e1 por salvar; `tambem` (o bot\u00e3o): tamb\u00e9m o que n\u00e3o foi mexido mas difere do que est\u00e1 no servidor, e o que deu erro */
    function tudo(ids, tambem) { ids.forEach(function (id) { var s = o.de(id); if (!s) return; if (tambem && o.foto(id) !== (s.ultimo || '')) s.pend = true; if (s.pend) salvar(id); }); }
    function estado(ids, clicou) {
      var l = ids.map(o.de).filter(Boolean), erro = l.filter(function (s) { return s.erro; })[0], indo = l.some(function (s) { return s.indo; }), pend = l.some(function (s) { return s.pend; }), ult = quandoFoi(l.map(function (s) { return s.quando || ''; }).sort().pop() || '');
      return { classe: erro ? 'n-er' : pend || indo ? 'n-x' : 'n-ok', texto: erro ? 'N\u00e3o salvou: ' + erro.erro + '. Clique em Salvar.' : indo ? 'salvando...' : pend ? 'tem mudan\u00e7a sem salvar' : ult ? '\u2714 salvo em ' + ult : clicou ? 'nada pra salvar ainda' : '' };
    }
    return { tocou: tocou, salvar: salvar, tudo: tudo, estado: estado,
      /* a p\u00e1gina est\u00e1 indo embora: o que est\u00e1 por salvar vai agora, mesmo com outro no ar */
      sair: function (ids) { ids.forEach(function (id) { salvar(id, true); }); },
      /* o item veio do que estava salvo: o que est\u00e1 na tela \u00c9 o que est\u00e1 no servidor */
      veio: function (id, quando) { var s = o.de(id); if (s) { s.ultimo = o.foto(id); s.quando = quando || ''; s.pend = false; s.erro = ''; } },
      /* o item est\u00e1 sendo apagado no servidor ("come\u00e7ar do zero"): nada dele \u00e9 salvo at\u00e9 se saber \u2014 nem pelo rel\u00f3gio, nem pelo bot\u00e3o, nem na sa\u00edda da p\u00e1gina. Sen\u00e3o o salvar
         chegaria DEPOIS do apagar e traria de volta o que a pessoa pediu pra apagar */
      suspende: function (id) { var s = o.de(id); if (s) { s.parado = true; tira(s.rel); s.rel = null; } },
      /* o apagar n\u00e3o confirmou: volta a valer. N\u00e3o se sabe se apagou l\u00e1 (a resposta pode ter se perdido), e a pessoa continua vendo o item na tela \u2014 ent\u00e3o o que est\u00e1 na
         tela \u00e9 salvo de novo, em vez de se dizer "salvo" de uma coisa que pode n\u00e3o estar mais no servidor */
      retoma: function (id) { var s = o.de(id); if (s) { s.parado = false; s.ultimo = null; tocou(id); } } };
  }
  /* "29/12 14:05", no rel\u00f3gio de quem est\u00e1 olhando; o que n\u00e3o \u00e9 data n\u00e3o vira data */
  function quandoFoi(iso) { var q = new Date(iso), z = function (n) { return (n < 10 ? '0' : '') + n; }; return iso && !isNaN(q.getTime()) ? z(q.getDate()) + '/' + z(q.getMonth() + 1) + ' ' + z(q.getHours()) + ':' + z(q.getMinutes()) : ''; }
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
  var naTela = null, naTelaSalvo = null, aoSair = null, SALVA_EM = 1500;   /* salva sozinho 1,5 s depois da \u00faltima mudan\u00e7a */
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
      if (it.voltou) h += '<div class="n-l n-s">\u21a9 Continuando o que foi salvo em ' + e(quandoFoi(it.voltou) || 'outra hora') + '.<button class="n-b" data-a="zerar">Come\u00e7ar do zero</button></div>';
      if (it.svAviso) h += '<div class="n-x">' + e(it.svAviso) + '</div>';
      h += '<div class="n-cat"><div class="n-l"><b>Categoria:</b> ' + (cat ? '<span' + (cat.folha ? '' : ' class="n-x"') + '>' + e(cat.caminho.join(' > ')) + (cat.folha ? '' : ' (escolha uma mais espec\u00edfica)') + '</span>' + (it.porque ? '<span class="n-s">(' + e(it.porque) + ')</span>' : '') : '<span class="n-x">' + e(it.catMsg || 'nenhuma') + '</span>') +
        '<input data-c="busca" placeholder="procurar, ex.: lixa" value="' + e(it.busca || '') + '" style="width:170px"><button class="n-b" data-a="buscar">Trocar</button></div>' + (it.achadas || []).filter(function (x) { return !cat || x.id !== cat.id; }).map(function (x) { return '<button class="n-b" data-a="cat" data-v="' + e(x.id) + '"' + (x.de ? ' title="' + e(x.de.nome || '') + '"' : '') + '>' + e(x.caminho.join(' > ')) + (x.origem === 'casa' && x.de ? ' \u2014 a mesma do ' + e(x.de.sku || x.de.nome) : '') + '</button>'; }).join('') + '</div>';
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
    function mudouDepois(it, t) { return !it.cat || !it.cat.folha || marca(JSON.stringify(esteiraPedidoNovo(it, t, amb.loja.id))) !== it.fez[t].pedido; }
    function noBling(id, t) {
      var it = itens[id], c = corpo.querySelector('[data-i="' + id + '"] [data-bl="' + t + '"]'), f = it.fez[t], n = NOME[t], b = function (a, x, v) { return '<button class="n-b' + (v ? ' v' : '') + '" data-a="' + a + '" data-t="' + t + '">' + x + '</button>'; }; if (!c) return;
      var avisos = f && f.faltas && f.faltas.length ? '<span class="n-x">Confira: ' + e(f.faltas.join('; ')) + '.</span>' : '', erro = f && f.erro ? '<span class="n-er">' + e(f.erro) + '</span>' : '', h = '';
      if (f && f.andando) h = '<span class="n-s">' + e(f.andando) + '</span>';
      else if (f && f.id && !f.mlb && !it.cat && /\.\.\.$/.test(it.catMsg || '')) h = '<span class="n-s">lendo a categoria...</span>';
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
          if (!r || !r.ok) { f.erro = 'N\u00e3o apaguei: ' + motivo(r); return; } it.fez[t] = f = { andando: f.andando }; tocou(id, true); if (acao === 'apagar') return;   /* o rascunho apagado deixa de ser lembrado J\u00c1: refazer ainda vai criar o novo, e isso pode levar um minuto */
        }
        if (acao === 'publicar' || acao === 'conferir') {
          anda(acao === 'publicar' ? 'Publicando no Mercado Livre...' : 'Conferindo...'); r = await manda({ acao: acao, id: f.id });
          if (r && r.ok && r.dados.mlb && acao === 'conferir' && r.dados.faltas && r.dados.faltas.length) r = await manda({ acao: 'publicar', id: f.id });   /* j\u00e1 entrou: n\u00e3o publica de novo, s\u00f3 acerta a garantia e a retirada */
          if (!r || !r.ok) { f.erro = (acao === 'publicar' ? 'N\u00e3o publicou: ' : 'N\u00e3o consegui ver: ') + motivo(r); if (r && r.sem_resposta) { f.erro = ''; f.aguardando = true; f.aviso = 'o servidor n\u00e3o respondeu, ent\u00e3o n\u00e3o sei se foi'; } return; }
          f.mlb = r.dados.mlb || ''; f.aguardando = !f.mlb; f.aviso = r.dados.aviso || ''; f.situacao = r.dados.situacao; f.faltas = r.dados.faltas || []; return;
        }
        var p = esteiraPedidoNovo(it, t, loja), txt = JSON.stringify(p); f.rascunho = ''; anda('Criando o rascunho no Bling... pode levar at\u00e9 um minuto.');
        r = await amb.cadastrar(acao === 'mesmo' ? Object.assign({}, p, { mesmo_assim: true }) : p);
        if (r && r.ok && r.dados.id) { f.id = r.dados.id; f.faltas = r.dados.faltas || []; f.pedido = marca(txt); return; }
        f.erro = 'N\u00e3o criou: ' + motivo(r); f.rascunho = (r && r.dados && r.dados.rascunho) || ''; if (r && r.sem_resposta && !r.dados) f.erro = 'O servidor n\u00e3o respondeu, ent\u00e3o n\u00e3o sei se criou. Clique em criar de novo: se o rascunho existir, ele avisa.';
      } finally { f.andando = ''; mudou(id); tocou(id, true); }
    }
    /* \u2500 salvar (2.1.69) \u2500 quem decide quando e o que dizer \u00e9 o `esteiraSalvador`; aqui s\u00f3 se liga ele \u00e0 tela */
    function fotoDe(it) { return JSON.stringify(esteiraGuardar(it)); }
    var S = esteiraSalvador({ espera: SALVA_EM, de: function (id) { var it = itens[id]; return it && it.prod && it.sv ? it.sv : null; }, foto: function (id) { return fotoDe(itens[id]); }, mudou: function () { if (naTelaSalvo) naTelaSalvo(); },   /* quem mostra \u00e9 a janela que est\u00e1 na tela AGORA: a que pediu o salvar pode j\u00e1 ter sido fechada e reaberta */
      manda: function (id, foto) { var it = itens[id]; return amb.cadastrar({ acao: 'salvar', produto: String(it.idp), sku: it.prod.sku, nome: it.prod.nome, dados: JSON.parse(foto) }).then(function (r) { return r && r.ok ? { ok: true, quando: r.dados && r.dados.quando } : { ok: false, motivo: r && r.motivo }; }); } });
    function tocou(id, ja) { S.tocou(id, ja); }
    function osIds() { return amb.linhas.map(function (l) { return l.idp; }); }
    /* fechou a tela ou saiu da p\u00e1gina: vai J\u00c1 o que est\u00e1 por salvar \u2014 de todo produto aberto nesta p\u00e1gina, n\u00e3o s\u00f3 os desta janela \u2014 mesmo com outro salvar no ar. Depois de fechar
       n\u00e3o sobra rel\u00f3gio de que dependa: o F5 logo em seguida n\u00e3o perde nada (Codex #2509) */
    function saindo() { S.sair(Object.keys(itens)); }
    function estado(clicou) { var q = rod.querySelector('[data-sv]'), x = S.estado(osIds(), clicou); if (q) { q.className = x.classe; q.textContent = x.texto; } }
    async function zerar(id) {
      var it = itens[id]; if (!it || !it.prod || !amb.confirma('Apagar o que estava salvo de ' + it.prod.sku + ' e come\u00e7ar do zero?\n\nO que j\u00e1 foi criado no Bling ou publicado no Mercado Livre continua l\u00e1.')) return;
      /* nada deste item \u00e9 salvo enquanto o apagar n\u00e3o volta. O salvar que j\u00e1 estava no ar chega ANTES do apagar: o fundo manda os dois do mesmo produto na ordem */
      it.svAviso = ''; S.suspende(id); var r = null; try { r = await amb.cadastrar({ acao: 'esquecer', produto: String(it.idp) }); } catch (x) { r = null; }
      if (!r || !r.ok) { it.svAviso = 'N\u00e3o consegui apagar o que estava salvo (' + ((r && r.motivo) || 'o servidor n\u00e3o respondeu') + ').'; S.retoma(id); mudou(id); return; }
      var novo = esteiraItemNovo(it.linha, it.prod); novo.linha = it.linha; novo.fez = it.fez; novo.sv = {}; itens[id] = novo; mudou(id);
      if (novo.fez.c || novo.fez.p) tocou(id, true);   /* o rascunho e o an\u00fancio que existem seguem lembrados */
      await categoria(it.linha);
    }
    function prontos(t) { var vao = meus().filter(function (it) { return it.prod && it.vai[t]; }); return { vao: vao, ruins: vao.filter(function (it) { return falta(it, t).length; }) }; }
    function rodape() {
      var lendo = meus().filter(function (it) { return it.lendo; }).length;
      rod.innerHTML = '<span class="n-s" style="flex:1 1 300px">' + (lendo ? 'Lendo os produtos...' : 'Criar deixa um rascunho no Bling e confere. S\u00f3 vai pro Mercado Livre quando voc\u00ea clicar em publicar.') + '</span><span data-sv></span><button class="n-b" data-a="salvar" title="Guarda o que voc\u00ea preencheu pra continuar depois, neste ou em outro computador. Tamb\u00e9m salva sozinho.">\ud83d\udcbe Salvar</button><details' + (rod.dataset.pl ? ' open' : '') + '><summary class="n-s" style="cursor:pointer">prefiro por planilha</summary><div class="n-l" style="margin-top:6px">' + TIPOS.map(function (t) { var p = prontos(t[0]); return '<button class="n-b v" data-a="gerar" data-t="' + t[0] + '"' + (lendo || !p.vao.length || p.ruins.length ? ' disabled' : '') + '>\u2B07 Planilha do ' + t[1] + ' (' + p.vao.length + ')</button>'; }).join('') + '<button class="n-b" data-a="bling">\u2197 Abrir a tela do Bling</button>' +
        '<span class="n-s" style="flex:1 1 300px">' + ('Baixe uma planilha, abra a tela do Bling, suba na setinha pra cima (\u2B06) e escolha ver a pr\u00e9via. Um tipo por vez: pro outro, abra a tela de novo. Quem publica \u00e9 voc\u00ea, l\u00e1.') + '</span></div></details>';
      estado();
    }
    async function porCat(id, cat, sugerida) {
      var it = itens[id]; it.catPedida = cat; if (!sugerida) { it.achadas = null; it.porque = ''; } it.catMsg = 'lendo...'; it.cat = null; mudou(id); var r = await amb.pedir({ categoria: cat }); if (it.catPedida !== cat) return;
      if (r && r.ok && r.dados.categoria) esteiraPorCategoria(it, r.dados.categoria); else it.catMsg = 'n\u00e3o consegui ler a categoria (' + ((r && r.motivo) || 'sem resposta') + ')'; mudou(id);
    }
    async function ler(l) {
      var r = await amb.pedir({ produto: l.idp }), id = l.idp; if (!r || !r.ok || !r.dados.produto) { itens[id] = { erro: (r && r.motivo) || 'o servidor n\u00e3o respondeu', linha: l }; mudou(id); return; }
      var it = itens[id] = esteiraItemNovo(l, r.dados.produto), g = r.dados.guardado, tem = g && g.dados && g.dados.v === 1; it.linha = l; it.sv = {};
      if (tem) { esteiraVoltar(it, g.dados); it.voltou = g.quando || '?'; S.veio(id, g.quando); } else if (r.dados.guardado_erro) it.svAviso = 'N\u00e3o consegui ler se tinha algo salvo deste produto.';
      it.catSalva = tem && CAT.test(g.dados.cat || '') ? g.dados.cat : ''; await categoria(l);
    }
    /* a categoria que ficou salva (`catSalva`) vale antes de todas \u2014 e \u00e9 ela que se tenta de novo se n\u00e3o carregou. Depois a do cadastro do Bling; sem ela, a sugerida */
    async function categoria(l) {
      var id = l.idp, it = itens[id]; if (it.catSalva) return porCat(id, it.catSalva); it.catMsg = 'procurando a do cadastro...'; mudou(id);
      var cat = ''; try { cat = await amb.categoriaDe(l); } catch (x) { cat = ''; } if (it.catPedida) return; if (cat) await porCat(id, cat); else await sugerir(id);
    }
    /* 2.1.69 \u2014 o dono (29/12): "kit 10 ganchos. Depois a gente vai cadastrar um kit 15 ganchos \u2026 Ser\u00e1 que tem como aprender? \u2026 j\u00e1 vir sugerida a categoria". O servidor devolve a
       categoria que a casa j\u00e1 usou em produto parecido (com o porqu\u00ea) e as que o Mercado Livre sugere pelo nome. A da casa que \u00e9 do mesmo produto em outra quantidade j\u00e1 vem
       escolhida \u2014 e dita como sugerida, com as outras ao lado: quem decide \u00e9 a pessoa */
    async function sugerir(id) {
      var it = itens[id]; it.catMsg = 'procurando uma sugest\u00e3o...'; mudou(id); var r = await amb.pedir({ sugerir: it.prod.nome, sku: it.prod.sku }); if (itens[id] !== it || it.catPedida || it.cat) return;
      var l = r && r.ok && Array.isArray(r.dados.sugestoes) ? r.dados.sugestoes.filter(function (x) { return x && CAT.test(x.id) && Array.isArray(x.caminho); }) : [], a = l[0] && l[0].origem === 'casa' && l[0].forte && l[0].de ? l[0] : null; it.achadas = l;
      if (a) { it.porque = 'sugerida: a mesma do ' + (a.de.sku || a.de.nome); return porCat(id, a.id, true); }
      var av = r && r.ok && Array.isArray(r.dados.avisos) && r.dados.avisos.length ? ' (' + r.dados.avisos.join('; ').slice(0, 200) + ')' : '';   /* o que n\u00e3o deu pra ler pra sugerir \u00e9 dito: n\u00e3o \u00e9 "n\u00e3o tem" */
      it.catMsg = (l.length ? 'escolha uma das sugest\u00f5es abaixo, ou procure' : r && r.ok ? 'a categoria deste produto no Bling n\u00e3o est\u00e1 ligada ao Mercado Livre: procure aqui' : 'n\u00e3o consegui sugerir (' + ((r && r.motivo) || 'sem resposta') + '): procure aqui') + av; mudou(id);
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
      if (a === 'fechar') { saindo(); naTela = null; naTelaSalvo = null; tela.remove(); } else if (a === 'buscar') buscar(id); else if (a === 'cat') { var pc = porCat(id, b.dataset.v); tocou(id); pc.then(function () { tocou(id); }); }   /* a escolha j\u00e1 fica por salvar NA HORA (quem sai da p\u00e1gina antes da categoria chegar n\u00e3o a perde); quando ela chega a ficha t\u00e9cnica muda, e vai de novo */ else if (a === 'gerar') gerar(b.dataset.t);
      else if (a === 'salvar') { S.tudo(osIds(), true); estado(true); }   /* pediu pra salvar: vai o que est\u00e1 na tela, mexido ou n\u00e3o */
      else if (a === 'zerar') zerar(id);
      else if (a === 'verml') amb.abrir('https://www.mercadolivre.com.br/anuncios/lista?search=' + encodeURIComponent(itens[id].fez[b.dataset.t].mlb)); else if (['criar', 'mesmo', 'trocar', 'refazer', 'publicar', 'conferir', 'apagar'].indexOf(a) >= 0) cadastra(id, b.dataset.t, a);
      else if (a === 'bling') amb.abrir('https://novo.bling.com.br/ads/new-mass?storeId=' + encodeURIComponent(amb.loja.id));
    });
    tela.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.dataset.c === 'busca') buscar(ev.target.closest('.n-p').dataset.i); });
    tela.addEventListener('toggle', function (ev) { var c = ev.target.closest && ev.target.closest('.n-p'), it = c && itens[c.dataset.i]; if (rod.contains(ev.target)) rod.dataset.pl = ev.target.open ? '1' : ''; if (it) it[ev.target.dataset.d ? 'abriu' : 'mais'] = ev.target.open; }, true);
    tela.addEventListener('input', function (ev) {
      var x = ev.target, q = x.dataset.c, c = x.closest('.n-p'), it = c && itens[c.dataset.i]; if (!q || !it || !it.prod) return; var t = x.dataset.t, v = x.dataset.v;
      if (q === 'busca') { it.busca = x.value; return; } if (q === 'vai') it.vai[t] = x.checked; else if (q === 'titulo') it.titulos[t] = x.value; else if (q === 'campo') it.valores[v] = x.value; else if (q === 'var') { it.vars[v].vai = x.checked; redesenha(c.dataset.i); tocou(c.dataset.i); return; }
      else if (q === 'medida') { var n = amb.num(x.value); it.medidas[v] = n > 0 ? Math.ceil(n) : null; } else if (q === 'vpreco') it.vars[v][t] = amb.num(x.value); else if (q === 'eixo') { it.eixo[v] = x.value; cartao(c.dataset.i); tocou(c.dataset.i); return; }
      situacao(c.dataset.i); tocou(c.dataset.i);
    });
    naTela = redesenha; naTelaSalvo = estado; d.body.appendChild(tela); amb.linhas.forEach(function (l) { cartao(l.idp); }); rodape();
    /* saiu da p\u00e1gina (F5, fechou a aba) com algo por salvar: vai agora \u2014 quem manda ao servidor \u00e9 o fundo da extens\u00e3o, que n\u00e3o morre com a p\u00e1gina. Um ouvinte s\u00f3 por p\u00e1gina, que
       chama a janela mais nova; ele segue valendo com a tela fechada (o que falhou ao salvar ainda tem essa chance) */
    aoSair = saindo; var janela = d.defaultView && d.defaultView.addEventListener ? d.defaultView : null; if (janela && !janela.__esteiraSaida) { janela.__esteiraSaida = true; janela.addEventListener('pagehide', function () { if (aoSair) aoSair(); }); }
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

  var tudo = { esteiraItemNovo: esteiraItemNovo, esteiraPorCategoria: esteiraPorCategoria, esteiraFaltaNovo: esteiraFaltaNovo, esteiraAbasNovo: esteiraAbasNovo, esteiraXlsxNovo: esteiraXlsxNovo, esteiraPedidoNovo: esteiraPedidoNovo, esteiraParaCadastro: esteiraParaCadastro, esteiraAbrirNovoML: esteiraAbrirNovoML, esteiraGuardar: esteiraGuardar, esteiraVoltar: esteiraVoltar, esteiraQuandoFoi: quandoFoi, esteiraSalvador: esteiraSalvador };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
