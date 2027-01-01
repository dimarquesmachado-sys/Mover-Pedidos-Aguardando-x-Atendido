/* ESTEIRA — ANÚNCIO NOVO NO MERCADO LIVRE PELA GRADE (Toolbox 2.1.64, 28/12/2026; sem planilha na 2.1.67, 29/12/2026).
   O dono, 29/12: "tenta deixar o q precisa ali no painel, sem eu ter q cadastrar algo via planilha subir etc … Eu clico, e me abrisse os campos". Quem faz é o servidor (lib/ml-anuncio-bling).
   2.1.70 (29/12), depois do 1º anúncio publicado por aqui (o K10G da AMBTotal). O dono: "a gente clica criar rascunho, depois publicar no Mercado Livre, aí aparece ainda mais um pop-up … pode ter só
   um botão verde ali, ó, publicar no Mercado Livre e acabou" → UM BOTÃO por tipo: cria no Bling, confere e publica, sem pergunta; só para no meio se o Bling guardou diferente do que está na tela.
   "Se a gente quiser deletar … excluir esse anúncio no Mercado Livre e … no Bling … você tem que liberar de novo para a gente … publicar novamente" → EXCLUIR em cada anúncio (este pergunta: não tem
   volta), e o tipo fica livre. "Teria que … consultar, ver o que tem de anúncio linkado … e ele entender que esse clássico que ele está mostrando aqui na tela já foi excluído" · "continua mostrando
   como pausado" → a tela PERGUNTA ao servidor o que existe agora (no Bling e no Mercado Livre) toda vez que abre e depois de cada ação, e o que acabou por fora sai dela. "Se a gente quiser … criar
   mais um premium, tem que dar essa opção" → "+ Publicar outro" (este também pergunta: anúncio repetido é punido lá). A pergunta só ficou onde o clique errado custa caro.
   2.1.72 (30/12). O dono, lendo "frete grátis só a partir de R$ 79" na tela: "e como vc sabe se é frete grátis ou não? pq da pra escolher qdo abaixo de 79 reais, se o frete é pago pelo vendedor ou
   se sem frete grátis, paga pelo comprador" · "pode ser q usemos. é bom deixar, se existe essa possibilidade, deixa a gente escolher" → abaixo de R$ 79 cada tipo que vai tem a opção "frete grátis",
   DESLIGADA por padrão, e ao lado dela o que a loja paga de envio por venda com e sem (a conta é do servidor, pela tabela do Mercado Livre: lib/ml-anuncio-novo › custoDoEnvio — aqui não há
   tabela nem conta). Ligada, o pedido leva `frete_gratis: true` e a planilha de reserva sai com "S"; depois de publicar, o servidor confere no Mercado Livre se ficou como pedido.
   A planilha continua como reserva, escondida no rodapé. O dono: "tem como tb cadastrar usando a esteira, anúncio ml? Definindo titulo pro classico/premium,
   valor q ja pega da grade, categoria, ate exportação?". Marca os SKUs na grade, "Anunciar no ML", confere, e a Esteira monta a planilha que a tela "Criar anúncios" do Bling recebe
   (seta pra cima). QUEM PUBLICA É A PESSOA, lá. As leituras são do servidor (lib/ml-anuncio-novo).
   O formato foi provado com ele em 28/12, com as lixas de 16 grãos. O que se aprendeu, e está aqui:
     · UM ARQUIVO POR TIPO: com o Clássico e o Premium juntos, o Bling pôs o título do Premium nos grãos do Clássico e o preço do Premium no produto pai;
     · uma aba por categoria ("MLB236755 - Ferramentas Manuais": o código e o 2º nível do caminho, como ele exporta); a variação que não vai leva "N", com a linha 1 de títulos e a 2 de instruções; condição "Novo" (o "0" que o próprio Bling exporta não está na lista dele);
     · as medidas vão inteiras, pra cima (22,5 → 23, como a tela dele mostra); a tela abre SEM o produto no endereço, senão a planilha não entra.
     · frete grátis: ligado a partir de R$ 79 (a partir daí o ML obriga); abaixo, desligado — a não ser que a loja ligue (2.1.72, acima).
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
      medidas: medidasDe(prod), rapido: { c: false, p: false } };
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
    var g = { v: 1, cat: it.cat && it.cat.id ? it.cat.id : String(it.catPedida || ''), vai: { c: !!it.vai.c, p: !!it.vai.p }, titulos: { c: curto(it.titulos.c), p: curto(it.titulos.p) }, valores: Object.assign({}, it.valores), medidas: med, eixo: Object.assign({}, it.eixo), vars: vars, fez: fez };
    /* 2.1.72: o frete gr\u00e1tis que a loja ligou. S\u00f3 entra quando algu\u00e9m ligou \u2014 o que est\u00e1 salvo de quem n\u00e3o usa a op\u00e7\u00e3o fica igual ao de antes */
    var r = it.rapido || {}; if (r.c === true || r.p === true) g.rapido = { c: r.c === true, p: r.p === true };
    return g;
  }
  /* p\u00f5e de volta no item (rec\u00e9m-lido do Bling) o que estava salvo. O que n\u00e3o serve mais \u2014 varia\u00e7\u00e3o que saiu do produto, valor fora do formato \u2014 fica de fora, sem derrubar o resto */
  function esteiraVoltar(it, g) {
    if (!g || typeof g !== 'object' || g.v !== 1) return it; var s = function (v) { return typeof v === 'string' ? v : ''; }, o = function (v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
    TIPOS.forEach(function (t) {
      var k = t[0], f = o(g.fez)[k]; if (typeof o(g.vai)[k] === 'boolean') it.vai[k] = g.vai[k]; it.titulos[k] = s(o(g.titulos)[k]); if (o(g.rapido)[k] === true) it.rapido[k] = true;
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
  /* "29/12 14:05", na hora de S\u00e3o Paulo, a da opera\u00e7\u00e3o, e n\u00e3o a do computador (01/01/2027); o que n\u00e3o \u00e9 data n\u00e3o vira data */
  function quandoFoi(iso) { var q = new Date(iso); if (!iso || isNaN(q.getTime())) return ''; var v = {}; new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(q).forEach(function (x) { v[x.type] = x.value; }); return v.day + '/' + v.month + ' ' + v.hour + ':' + v.minute; }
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
  /* 2.1.72 \u2014 O FRETE GR\u00c1TIS ABAIXO DE R$ 79 \u00c9 ESCOLHA DA LOJA (ver o cabe\u00e7alho). Os pre\u00e7os deste tipo que v\u00e3o: o do an\u00fancio, ou o de cada varia\u00e7\u00e3o marcada */
  function precosDo(it, t) { return (temVar(it) ? marcadas(it).map(function (v) { return precoDa(it, v, t); }) : [it.precos[t]]).filter(function (x) { return x > 0; }).map(cent); }
  /* h\u00e1 o que escolher: algum pre\u00e7o deste tipo est\u00e1 abaixo de R$ 79 (da\u00ed pra cima o Mercado Livre obriga, e a op\u00e7\u00e3o n\u00e3o muda nada) */
  function esteiraPodeFreteGratis(it, t) { return precosDo(it, t).some(function (x) { return x < GRATIS_DE; }); }
  /* a loja ligou, E a escolha vale. \u00c9 isto que vai no pedido e na planilha: a op\u00e7\u00e3o que ficou marcada num pre\u00e7o que depois subiu pra R$ 79 n\u00e3o muda nada */
  function esteiraFreteGratisLigado(it, t) { return !!it.rapido && it.rapido[t] === true && esteiraPodeFreteGratis(it, t); }
  /* o que perguntar ao servidor pra dizer quanto a loja paga de envio: o peso da embalagem e os pre\u00e7os abaixo de R$ 79 dos tipos marcados \u2192 { peso, precos } | { muitos: true } | null (nada a perguntar) */
  var MAX_PRECOS_FRETE = 30;
  /* perguntar o custo ao servidor? \u2192 'nova' (a pergunta mudou: outro peso, outros pre\u00e7os), 'denovo' (a mesma, que deu erro h\u00e1 meio minuto ou mais) ou '' (j\u00e1 perguntada).
     O erro pode ser s\u00f3 a rede ou o Mercado Livre fora do ar por um instante: n\u00e3o fica na tela pra sempre \u2014 a pr\u00f3xima mexida, passado o meio minuto, pergunta de novo.
     "S\u00e3o muitos pre\u00e7os" n\u00e3o \u00e9 falha de leitura: perguntar de novo n\u00e3o muda nada */
  var FRETE_DE_NOVO = 30000;
  function esteiraFretePergunta(it, q, chave, agora) {
    if (chave !== (it.freteChave || '')) return 'nova';
    return q && !q.muitos && it.frete && it.frete.erro && agora - (it.freteEm || 0) >= FRETE_DE_NOVO ? 'denovo' : '';
  }
  function esteiraPedidoDoFrete(it) {
    if (!it || !it.prod || !(it.medidas.peso_g > 0)) return null; var ps = [];
    TIPOS.forEach(function (t) { if (it.vai[t[0]]) precosDo(it, t[0]).forEach(function (x) { if (x < GRATIS_DE && ps.indexOf(x) < 0) ps.push(x); }); });
    ps.sort(function (a, b) { return a - b; }); return !ps.length ? null : ps.length > MAX_PRECOS_FRETE ? { muitos: true } : { peso: it.medidas.peso_g, precos: ps };
  }
  /* a resposta do servidor \u2192 o que a tela guarda: { peso, reputacao, linhas: { '42.9': { sem, com, sem_especial?, com_especial? } } } | { erro }. Resposta que n\u00e3o traz TODOS os pre\u00e7os pedidos n\u00e3o serve:
     o n\u00famero que falta n\u00e3o pode ser tomado pelo de outro pre\u00e7o */
  function esteiraCustoDoFrete(r, q) {
    var f = r && r.ok && r.dados && r.dados.frete; if (!f || !Array.isArray(f.linhas)) return { erro: String((r && r.motivo) || 'o servidor n\u00e3o respondeu').slice(0, 160) };
    var n = function (v) { return typeof v === 'number' && isFinite(v) && v > 0; }, linhas = {};
    f.linhas.forEach(function (x) { if (!x || !n(x.preco) || !n(x.sem) || !n(x.com)) return; var y = { sem: x.sem, com: x.com }; if (n(x.sem_especial)) y.sem_especial = x.sem_especial; if (n(x.com_especial)) y.com_especial = x.com_especial; linhas[String(x.preco)] = y; });
    if (f.peso_g !== q.peso || q.precos.some(function (p) { return !linhas[String(p)]; })) return { erro: 'a resposta do servidor n\u00e3o trouxe todos os pre\u00e7os' };
    return { peso: q.peso, reputacao: typeof f.reputacao === 'string' ? f.reputacao.slice(0, 20) : '', linhas: linhas };
  }
  /* o que dizer do frete gr\u00e1tis de um tipo \u2192 { escolhe (tem a op\u00e7\u00e3o), ligado, texto, dica?, duvida? }. custo: o de cima, { lendo: true } ou null; fmt(n) \u2192 "12,95".
     Nas categorias que o Mercado Livre chama de especiais o envio com frete gr\u00e1tis \u00e9 mais caro, e antes da 1\u00aa venda n\u00e3o se sabe em qual tabela a categoria cai: quando o servidor manda os dois
     valores, os DOIS s\u00e3o ditos \u2014 nunca o mais barato sozinho. Sem o custo, a op\u00e7\u00e3o continua l\u00e1 (a escolha \u00e9 da loja); o que n\u00e3o se sabe \u00e9 dito, n\u00e3o vira n\u00famero */
  function esteiraFreteDoTipo(it, t, custo, fmt) {
    var ps = precosDo(it, t), baixos = ps.filter(function (x) { return x < GRATIS_DE; }); if (!ps.length) return { escolhe: false, ligado: false, texto: '' };
    if (!baixos.length) return { escolhe: false, ligado: true, texto: 'de R$ 79 pra cima o Mercado Livre obriga: j\u00e1 vai ligado' };
    var r = { escolhe: true, ligado: esteiraFreteGratisLigado(it, t), texto: '' }, calc = 'calculando quanto a loja paga de envio...';
    if (!(it.medidas.peso_g > 0)) { r.texto = 'informe o peso da embalagem pra ver quanto a loja paga de envio'; return r; }
    if (!custo || custo.lendo) { r.texto = calc; return r; }
    if (custo.erro) { r.texto = 'n\u00e3o consegui calcular quanto a loja paga de envio (' + custo.erro + ')'; r.duvida = true; return r; }
    var l = baixos.map(function (x) { return custo.linhas && custo.linhas[String(x)]; }); if (custo.peso !== it.medidas.peso_g || l.some(function (x) { return !x; })) { r.texto = calc; return r; }
    var de = function (v) { var a = Math.min.apply(null, v), b = Math.max.apply(null, v); return a === b ? 'R$ ' + fmt(a) : 'de R$ ' + fmt(a) + ' a R$ ' + fmt(b); };
    var diz = function (k) { var esp = l.some(function (x) { return x[k + '_especial'] != null; }); return de(l.map(function (x) { return x[k]; })) + (esp ? ' (ou ' + de(l.map(function (x) { return x[k + '_especial'] != null ? x[k + '_especial'] : x[k]; })) + ', se a categoria for das que o Mercado Livre cobra mais caro)' : ''); };
    r.texto = 'com ele a loja paga ' + diz('com') + ' de envio por venda; sem ele, ' + diz('sem');
    r.dica = 'O envio pelo Mercado Livre (Coleta, Ag\u00eancias ou Full), pela tabela dele: embalagem de ' + custo.peso + ' g' + (custo.reputacao ? ', reputa\u00e7\u00e3o ' + custo.reputacao : '') + '. Abaixo de R$ 79 o frete gr\u00e1tis \u00e9 escolha da loja; de R$ 79 pra cima \u00e9 obrigat\u00f3rio. No Flex a conta \u00e9 outra: o lucro do Flex aparece na grade depois de publicar.';
    return r;
  }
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
          var preco = cent(f ? precoDa(it, f, t) : it.precos[t] > 0 ? it.precos[t] : precoDa(it, vs[0], t)), gratis = (f || !v ? preco >= GRATIS_DE : vs.every(function (y) { return precoDa(it, y, t) >= GRATIS_DE; })) || esteiraFreteGratisLigado(it, t);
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
    var pd = { acao: 'criar', produto: String(it.idp), loja: String(loja), tipo: t, titulo: it.titulos[t].trim(), preco: it.precos[t] > 0 ? cent(it.precos[t]) : null, categoria: it.cat.id, campos: campos, medidas: Object.assign({}, it.medidas),
      variacoes: v ? marcadas(it).map(function (x) { var c = {}; x.opcoes.forEach(function (o) { var k = it.eixo[o.nome]; c[k || '?'] = comUnidade(campoDe(it.cat, k) || {}, o.valor); });   /* sem o campo escolhido o pedido n\u00e3o serve, e quem compara v\u00ea que mudou (Codex #2481) */ return { sku: x.sku, preco: it.vars[x.sku][t] > 0 ? cent(it.vars[x.sku][t]) : null, campos: c }; }) : [] };
    /* 2.1.72: o frete gr\u00e1tis que a loja ligou (abaixo de R$ 79). S\u00f3 vai quando ligado: o pedido de quem n\u00e3o usa a op\u00e7\u00e3o \u00e9 o mesmo de antes, e o rascunho que j\u00e1 existe n\u00e3o passa a parecer mudado */
    if (esteiraFreteGratisLigado(it, t)) pd.frete_gratis = true;
    return pd;
  }
  /* o que impede esta a\u00e7\u00e3o agora \u2192 texto ou ''. Conferir, apagar o rascunho e acertar o que j\u00e1 est\u00e1 publicado n\u00e3o dependem do que est\u00e1 na tela; publicar depende sempre */
  function esteiraParaCadastro(it, t, acao, piso) {
    if (acao === 'conferir' || acao === 'apagar' || acao === 'acertar') return ''; var f = esteiraFaltaNovo(it, t, piso); return f.length ? 'N\u00e3o fiz nada. Falta: ' + f.join('; ') + '.' : '';
  }
  /* 2.1.70 \u2014 O QUE EXISTE DE VERDADE. A tela lembra o que ELA fez (`it.fez`: uma vaga por tipo \u2014 o rascunho ou o an\u00fancio em que se est\u00e1 mexendo). Mas o an\u00fancio pode ter sido exclu\u00eddo
     ou publicado por fora (foi o que houve com o Cl\u00e1ssico do K10G), e a situa\u00e7\u00e3o muda sozinha (nasce pausado enquanto o Mercado Livre baixa as fotos). Ent\u00e3o o servidor diz o que existe
     AGORA (`it.tem`: [{ id no Bling, mlb, rascunho, tipo, titulo, preco, situacao, diz, fora, vendidos, erro }]) e a vaga \u00e9 acertada com isso. */
  function limpo(a) {
    var s = function (v) { return typeof v === 'string' ? v : ''; }, n = function (v) { return typeof v === 'number' && v >= 0 && isFinite(v) ? v : null; };
    return { id: /^\d{1,20}$/.test(s(a.id)) ? a.id : '', mlb: MLB.test(s(a.mlb)) ? a.mlb : '', rascunho: a.rascunho === true, tipo: a.tipo === 'c' || a.tipo === 'p' ? a.tipo : '', titulo: s(a.titulo).slice(0, 120), preco: n(a.preco), situacao: s(a.situacao) || null, diz: s(a.diz).slice(0, 160), fora: a.fora === true, vendidos: n(a.vendidos), erro: s(a.erro).slice(0, 200) };
  }
  function daVaga(f, a) { return !!f && ((!!f.id && !!a.id && a.id === f.id) || (!!f.mlb && a.mlb === f.mlb)); }
  /* acerta as vagas com o que o servidor acabou de ler \u2192 true se mudou algo que se salva. "N\u00e3o sei" n\u00e3o \u00e9 "n\u00e3o existe": o que n\u00e3o se leu (`erro`) fica como estava; o rascunho que n\u00e3o
     veio na lista s\u00f3 \u00e9 dado por apagado se a lista veio inteira (`completo`); a vaga com uma a\u00e7\u00e3o em curso n\u00e3o \u00e9 mexida. Acabou no Mercado Livre (`fora`): a vaga fica livre */
  function esteiraAcertar(it, lista, completo) {
    var l = (Array.isArray(lista) ? lista : []).filter(function (a) { return a && typeof a === 'object'; }).map(limpo).filter(function (a) { return a.id || a.mlb; }), mudou = false; it.tem = l;
    TIPOS.forEach(function (t) {
      var k = t[0], f = it.fez[k]; if (!f || f.andando || !(f.id || f.mlb)) return;
      var x = l.filter(function (a) { return daVaga(f, a); })[0];
      if (!x) { if (!f.mlb && completo) { it.fez[k] = null; mudou = true; } return; }
      if (x.erro) return;
      if (x.mlb && x.fora) { it.fez[k] = null; mudou = true; return; }
      if (x.mlb) { if (f.mlb !== x.mlb || f.aguardando || f.situacao !== x.situacao) mudou = true; f.mlb = x.mlb; f.aguardando = false; f.aviso = ''; f.situacao = x.situacao; f.diz = x.diz; return; }
      if (x.rascunho && f.aguardando && f.situacao !== 2) { f.situacao = 2; mudou = true; }   /* foi mandado publicar e o Bling ainda o tem como rascunho: d\u00e1 pra mandar de novo */
    });
    return mudou;
  }
  /* os an\u00fancios deste tipo que est\u00e3o no ar (t\u00eam n\u00famero e n\u00e3o acabaram), o da vaga primeiro. O da vaga que o servidor ainda n\u00e3o mostrou entra como a tela o lembra (`naoVi`) */
  function esteiraNoAr(it, t) {
    var f = it.fez[t], outra = it.fez[t === 'c' ? 'p' : 'c'], tem = it.tem || [];
    var l = tem.filter(function (a) { return a.mlb && !a.fora && (daVaga(f, a) || (a.tipo === t && !daVaga(outra, a))); }).map(function (a) { return Object.assign({}, a, { vaga: daVaga(f, a) }); });
    if (f && f.mlb && !tem.some(function (a) { return daVaga(f, a); })) l.unshift({ id: String(f.id || ''), mlb: f.mlb, rascunho: false, tipo: t, titulo: '', preco: null, situacao: f.diz ? f.situacao : null, diz: f.diz || '', fora: false, vendidos: null, erro: '', vaga: true, naoVi: !f.diz });
    return l.sort(function (a, b) { return (b.vaga ? 1 : 0) - (a.vaga ? 1 : 0); });
  }
  /* o resto do que o Bling tem deste produto: rascunho solto, registro de an\u00fancio que j\u00e1 acabou no Mercado Livre, an\u00fancio de tipo que n\u00e3o se sabe. O que \u00e9 de uma vaga n\u00e3o entra */
  function esteiraOutros(it) {
    return (it.tem || []).filter(function (a) { if (TIPOS.some(function (t) { return daVaga(it.fez[t[0]], a); })) return false; if (a.mlb && a.fora) return !!a.id; return !(a.mlb && a.tipo); });
  }
  /* mudou algo depois do rascunho? O que est\u00e1 no Bling j\u00e1 n\u00e3o \u00e9 o que est\u00e1 na tela */
  function mudouDepois(it, t, loja) { return !it.cat || !it.cat.folha || marca(JSON.stringify(esteiraPedidoNovo(it, t, loja))) !== it.fez[t].pedido; }
  /* quantos deste tipo PODEM estar no ar \u2014 \u00e9 a conta que decide se "publicar" pergunta antes (an\u00fancio repetido \u00e9 punido), ent\u00e3o na d\u00favida conta pra mais. Certos: os que o servidor
     leu agora. Na d\u00favida (ele ainda n\u00e3o respondeu, a \u00faltima confer\u00eancia falhou, ou h\u00e1 an\u00fancio no ar cujo tipo n\u00e3o se leu \u2014 o Mercado Livre n\u00e3o respondeu por ele), entram tamb\u00e9m os
     de tipo que n\u00e3o se sabe e vale o que a grade sabia ao abrir: "n\u00e3o li" n\u00e3o \u00e9 "n\u00e3o tem" (Codex #2513) */
  function incertosNoAr(it) { return (it.tem || []).filter(function (a) { return a.mlb && !a.fora && !a.tipo && !TIPOS.some(function (t) { return daVaga(it.fez[t[0]], a); }); }).length; }
  function naDuvida(it) { return !it.tem || !!incertosNoAr(it) || !!(it.ve && it.ve.erro); }
  /* `outros`: sem o da vaga \u2014 mandar publicar de novo o an\u00fancio que j\u00e1 entrou n\u00e3o faz outro (o servidor s\u00f3 acerta e confere), ent\u00e3o ele n\u00e3o conta como repetido */
  function quantosNoAr(it, t, outros) { var n = esteiraNoAr(it, t).filter(function (a) { return !outros || !a.vaga; }).length; return naDuvida(it) ? Math.max(n + incertosNoAr(it), it.ja[t] || 0) : n; }
  /* O MOTOR \u2014 as a\u00e7\u00f5es da tela de anunciar, sem tela (a tela s\u00f3 chama e mostra; \u00e9 assim que d\u00e1 pra testar cada caminho).
     o: { de(id) \u2192 o item (ou nada), loja, cadastrar(pedido) \u2192 Promise<{ ok, dados } | { ok: false, motivo, dados?, sem_resposta? }>, confirma(texto) \u2192 sim/n\u00e3o, piso(it, preco),
          mudou(id) \u2192 redesenha, tocou(id, j\u00e1) \u2192 salva, excluido(it, mlb) \u2192 a grade tira o an\u00fancio exclu\u00eddo, novoNoAr(it, tipo) \u2192 a grade fica sabendo } \u2192 { ver, cadastra, excluir, apagarOutro } */
  function esteiraMotor(o) {
    var ZEROU = 'Este produto foi recome\u00e7ado do zero enquanto a a\u00e7\u00e3o esperava: parei, e nada do que tinha ficado pra tr\u00e1s foi pro ar. Preencha e clique de novo.';
    /* a grade s\u00f3 grava pre\u00e7o nos an\u00fancios que ela leu do Bling ao abrir. O que entrou no ar depois (publicado aqui, ou achado na confer\u00eancia) ela n\u00e3o conhece: \u00e9 avisada, pra n\u00e3o
       dizer que o tipo "ainda n\u00e3o tem an\u00fancio" (Codex #2513: o que a tela confirma vale na grade) */
    function avisaAGrade(it) {
      if (!o.novoNoAr) return; var an = (it.linha && it.linha.ml && it.linha.ml.an) || [];
      TIPOS.forEach(function (t) { if (esteiraNoAr(it, t[0]).some(function (a) { return !an.some(function (g) { return g.id === a.mlb; }); })) o.novoNoAr(it, t[0]); });
    }
    /* pergunta ao servidor o que existe AGORA deste produto e acerta a tela. A leitura mais nova vence a mais velha (`it.vendo`): toda a\u00e7\u00e3o, ao acabar, pergunta de novo \u2014 ent\u00e3o a
       resposta que saiu antes dela (de um mundo que j\u00e1 mudou: apagaria o rascunho rec\u00e9m-criado) \u00e9 jogada fora. Com a a\u00e7\u00e3o ainda em curso, a vaga dela n\u00e3o \u00e9 mexida (esteiraAcertar) */
    async function ver(id) {
      var it = o.de(id); if (!it || !it.prod) return; var eu = it.vendo = (it.vendo || 0) + 1, de = [], foi = {};
      /* o servidor parte da lista do Bling. O que a tela conhece vai junto, pra ele ler no Mercado Livre o que o Bling N\u00c3O listar: as vagas, os que a \u00faltima confer\u00eancia viu no ar e os
         que a grade leu ao abrir. Se o v\u00ednculo saiu do Bling e o an\u00fancio segue no ar, ele continua contando \u2014 sen\u00e3o a tela publicaria outro igual sem perguntar (Codex #2513) */
      var poe = function (an, mlb) { an = String(an || ''); mlb = MLB.test(String(mlb || '')) ? String(mlb) : ''; if (!(an || mlb) || foi[mlb || 'r' + an] || de.length >= 60) return; foi[mlb || 'r' + an] = 1; de.push({ id: an, mlb: mlb }); };
      TIPOS.forEach(function (t) { var f = it.fez[t[0]]; if (f) poe(f.id, f.mlb); });
      (it.tem || []).forEach(function (a) { if (a.mlb && !a.fora) poe('', a.mlb); }); ((it.linha && it.linha.ml && it.linha.ml.an) || []).forEach(function (g) { if (g) poe('', g.id); });
      it.ve = { lendo: true }; o.mudou(id); var r = null; try { r = await o.cadastrar({ acao: 'situacao', produto: String(it.idp), loja: String(o.loja), de: de }); } catch (z) { r = null; }
      if (o.de(id) !== it || it.vendo !== eu) return;
      if (!r || !r.ok || !r.dados || !Array.isArray(r.dados.anuncios)) { it.ve = { erro: (r && r.motivo) || 'o servidor n\u00e3o respondeu' }; o.mudou(id); return; }
      it.ve = { quando: new Date().toISOString(), avisos: (Array.isArray(r.dados.avisos) ? r.dados.avisos : []).filter(function (x) { return typeof x === 'string'; }).slice(0, 5) };
      if (esteiraAcertar(it, r.dados.anuncios, r.dados.completo !== false)) o.tocou(id, true); avisaAGrade(it); o.mudou(id);
    }
    /* uma a\u00e7\u00e3o por produto de cada vez (o servidor tamb\u00e9m s\u00f3 grava um an\u00fancio do produto por vez): a segunda espera a primeira acabar, d\u00ea ela certo ou n\u00e3o */
    function naVez(it, faz) { var eu = (it.vez || Promise.resolve()).then(faz, faz); it.vez = eu.then(function () {}, function () {}); return eu; }
    /* as a\u00e7\u00f5es da vaga de um tipo. 'publicar' \u00e9 o bot\u00e3o verde: cria o an\u00fancio no Bling (apagando antes o rascunho que ficou velho), confere e publica \u2014 sem pergunta. S\u00f3 PARA no meio
       se o Bling guardou diferente do que foi pedido: a\u00ed a pessoa v\u00ea e decide ('assim'). Com outro do mesmo tipo j\u00e1 no ar ele pergunta antes: an\u00fancio repetido \u00e9 punido no Mercado Livre.
       A janela pode fechar no meio: a resposta fica no item */
    function cadastra(id, t, acao) {
      var it = o.de(id); if (!it || !it.prod || !NOME[t]) return; var f = it.fez[t] || (it.fez[t] = {}), loja = String(o.loja), manda = function (x) { return o.cadastrar(Object.assign({ produto: String(it.idp), loja: loja }, x)); }; if (f.andando) return;
      /* por qualquer caminho: com algo faltando ou abaixo do piso n\u00e3o vai, e nada \u00e9 apagado antes (Codex #2481) */
      var parado = esteiraParaCadastro(it, t, acao, o.piso); if (parado) { f.erro = parado; o.mudou(id); return; }
      /* p\u00f5e um an\u00fancio NOVO no ar? An\u00fancio repetido \u00e9 punido l\u00e1, ent\u00e3o pergunta se j\u00e1 tem deste tipo. O bot\u00e3o verde pergunta sempre; os outros ("assim mesmo", "trocar"), s\u00f3 se apareceu
         mais do que a pessoa j\u00e1 aceitou no clique de antes (`sabia`) \u2014 e a conta \u00e9 refeita na hora de publicar, mais abaixo */
      var poeNoAr = acao === 'publicar' || acao === 'assim' || acao === 'mesmo' || acao === 'trocar';
      if (poeNoAr) {
        var ja = quantosNoAr(it, t);
        if (ja && (acao === 'publicar' || ja > (f.sabia || 0)) && !o.confirma((naDuvida(it) ? 'N\u00e3o consegui conferir tudo agora, mas pode j\u00e1 ter ' : 'J\u00e1 tem ') + ja + ' an\u00fancio' + (ja > 1 ? 's' : '') + ' ' + NOME[t] + ' de ' + it.prod.sku + ' no ar.\n\nPublicar MAIS UM?\n\n' + it.titulos[t].trim() + '\n\nO Mercado Livre pode punir an\u00fancio repetido do mesmo produto: use um t\u00edtulo diferente.')) return;
        if (acao === 'publicar' && f.mlb) it.fez[t] = f = {};   /* o que j\u00e1 est\u00e1 no ar segue na lista; a vaga \u00e9 do novo */
        f.sabia = ja;
      }
      var anda = function (x) { f.andando = x; f.erro = ''; o.mudou(id); }, motivo = function (y) { return (y && y.motivo) || 'o servidor n\u00e3o respondeu'; };
      (it.recado || (it.recado = {}))[t] = ''; anda('Esperando a outra a\u00e7\u00e3o deste produto acabar...');
      return naVez(it, async function () {
        var r;
        try {
          /* a a\u00e7\u00e3o esperou a vez dela, e a tela seguiu aberta: a pessoa pode ter mudado o pre\u00e7o ou o t\u00edtulo, o custo pode ter chegado, e "Come\u00e7ar do zero" troca o item. O que valia no
             clique \u00e9 conferido de novo AGORA, antes de apagar ou criar qualquer coisa \u2014 e o pedido que vai \u00e9 exatamente o que acabou de ser conferido (Codex #2513) */
          var zerou = poeNoAr && o.de(id) !== it, agora = zerou ? ZEROU : esteiraParaCadastro(it, t, acao, o.piso); if (agora) { f.erro = agora; return; }
          var criarAntes = acao === 'trocar' || acao === 'mesmo' || (acao === 'publicar' && (!f.id || mudouDepois(it, t, o.loja))), p = criarAntes ? esteiraPedidoNovo(it, t, loja) : null;
          if (acao === 'apagar' || acao === 'trocar' || (criarAntes && f.id)) {
            anda('Apagando o rascunho...'); r = await manda({ acao: 'apagar', id: acao === 'trocar' ? f.rascunho : f.id });
            if (!r || !r.ok) { f.erro = 'N\u00e3o apaguei: ' + motivo(r); return; } it.fez[t] = f = { andando: f.andando, sabia: f.sabia }; o.tocou(id, true); if (acao === 'apagar') return;   /* o rascunho apagado deixa de ser lembrado J\u00c1: o novo ainda vai ser criado, e isso pode levar um minuto */
          }
          if (criarAntes) {
            var txt = JSON.stringify(p); f.rascunho = ''; anda('Criando o an\u00fancio no Bling... pode levar at\u00e9 um minuto.');
            var pede = function () { return o.cadastrar(acao === 'mesmo' ? Object.assign({}, p, { mesmo_assim: true }) : p); }, sobras = []; r = await pede();
            /* um rascunho IGUAL (mesmo t\u00edtulo e mesmo pre\u00e7o) j\u00e1 estava no Bling: \u00e9 sobra de outra tentativa (as da manh\u00e3 de 29/12 ficaram assim, do tempo em que o rascunho ia sem o
               m\u00e9todo de envio). O bot\u00e3o \u00e9 "publicar": a sobra sai, este entra \u2014 e isso \u00e9 DITO. Rascunho n\u00e3o est\u00e1 no ar; se n\u00e3o der pra apagar, a pessoa decide nos dois bot\u00f5es */
            while (r && !r.ok && r.dados && r.dados.rascunho && sobras.length < 3) {
              anda('Apagando um rascunho igual que j\u00e1 estava no Bling...'); var ap = await manda({ acao: 'apagar', id: String(r.dados.rascunho) }); if (!ap || !ap.ok) break;
              sobras.push(String(r.dados.rascunho)); anda('Criando o an\u00fancio no Bling... pode levar at\u00e9 um minuto.'); r = await pede();
            }
            if (!(r && r.ok && r.dados.id)) { f.erro = 'N\u00e3o criou: ' + motivo(r) + (sobras.length ? ' (apaguei ' + sobras.length + ' rascunho(s) igual(is) que j\u00e1 estava(m) no Bling)' : ''); f.rascunho = (r && r.dados && r.dados.rascunho) || ''; if (r && r.sem_resposta && !r.dados) f.erro = 'O servidor n\u00e3o respondeu, ent\u00e3o n\u00e3o sei se criou. Clique de novo: se o rascunho existir, ele avisa.'; return; }
            f.id = r.dados.id; f.faltas = r.dados.faltas || []; f.pedido = marca(txt); o.tocou(id, true);
            if (sobras.length) it.recado[t] = 'Tinha ' + (sobras.length > 1 ? sobras.length + ' rascunhos iguais a este' : 'um rascunho igual a este') + ' no Bling, de outra tentativa: apaguei e fiz o novo.';
            if (f.faltas.length) return;   /* o Bling guardou diferente do que foi pedido: a pessoa v\u00ea antes de ir pro Mercado Livre */
          }
          var soVer = acao === 'conferir', acerta = acao === 'acertar';
          /* A PORTA: nada vai pro ar sem valer AGORA. Criar pode levar um minuto, com a tela aberta \u2014 ent\u00e3o, antes de publicar: o item \u00e9 o mesmo (n\u00e3o foi recome\u00e7ado do zero); o que est\u00e1
             no Bling \u00e9 o que est\u00e1 na tela (se a pessoa mexeu, o que ficou pra tr\u00e1s n\u00e3o vai: ela clica de novo, e o bot\u00e3o refaz); nada passou a faltar (o custo chegou e o pre\u00e7o est\u00e1 abaixo
             do piso); e a confer\u00eancia n\u00e3o achou, enquanto isso, mais an\u00fancio deste tipo do que a pessoa aceitou no clique (Codex #2513) */
          if (poeNoAr) {
            var falta = esteiraFaltaNovo(it, t, o.piso), parou = o.de(id) !== it ? ZEROU : mudouDepois(it, t, o.loja) ? 'O que est\u00e1 na tela mudou depois que o an\u00fancio foi criado no Bling: n\u00e3o publiquei o que ficou pra tr\u00e1s. Clique em publicar de novo.'
              : falta.length ? 'N\u00e3o publiquei, o rascunho ficou no Bling. Agora falta: ' + falta.join('; ') + '.'
              : quantosNoAr(it, t, true) > (f.sabia || 0) ? 'N\u00e3o publiquei: enquanto isso a confer\u00eancia achou mais an\u00fancio ' + NOME[t] + ' deste produto no ar do que a tela sabia. Clique em publicar de novo, que ela pergunta antes.' : '';
            if (parou) { f.erro = parou; return; }
          }
          anda(soVer ? 'Conferindo...' : acerta ? 'Acertando no Mercado Livre...' : 'Publicando no Mercado Livre... pode levar at\u00e9 um minuto.'); r = await manda({ acao: soVer ? 'conferir' : 'publicar', id: f.id });
          if (soVer && r && r.ok && r.dados.mlb && r.dados.faltas && r.dados.faltas.length) r = await manda({ acao: 'publicar', id: f.id });   /* j\u00e1 entrou: n\u00e3o publica de novo, s\u00f3 acerta a garantia e a retirada */
          if (!r || !r.ok) { f.erro = (soVer ? 'N\u00e3o consegui ver: ' : acerta ? 'N\u00e3o acertei: ' : 'N\u00e3o publicou: ') + motivo(r); if (r && r.sem_resposta && !f.mlb) { f.erro = ''; f.aguardando = true; f.aviso = 'o servidor n\u00e3o respondeu, ent\u00e3o n\u00e3o sei se foi'; } return; }
          f.mlb = r.dados.mlb || ''; f.aguardando = !f.mlb; f.aviso = r.dados.aviso || ''; f.situacao = r.dados.situacao; f.diz = r.dados.diz || ''; f.faltas = r.dados.faltas || [];
        } finally { f.andando = ''; avisaAGrade(it); o.mudou(id); o.tocou(id, true); ver(id); }
      });
    }
    /* EXCLUIR um an\u00fancio que j\u00e1 tem n\u00famero: sai do Mercado Livre e do Bling (o servidor faz, nesta ordem, e diz o que ficou em cada um). N\u00e3o tem volta, ent\u00e3o pergunta \u2014 e diz quantas
       unidades ele j\u00e1 vendeu. Deu certo: some da tela, a grade para de mandar pre\u00e7o pra ele, e o tipo que ficou sem an\u00fancio volta a ter o bot\u00e3o de publicar */
    function excluir(id, an, mlb, t) {
      var it = o.de(id); if (!it || !it.prod || !MLB.test(String(mlb || ''))) return; it.indo = it.indo || {}; it.naoFoi = it.naoFoi || {}; if (it.indo[mlb]) return;
      var x = (it.tem || []).filter(function (a) { return a.mlb === mlb; })[0] || {}, morto = !!x.fora, n = NOME[t] || '';
      if (!o.confirma(morto ? 'Tirar do Bling o registro do an\u00fancio ' + mlb + ' de ' + it.prod.sku + '?\n\nNo Mercado Livre ele j\u00e1 acabou.'
        : 'EXCLUIR o an\u00fancio ' + (n ? n + ' ' : '') + mlb + ' de ' + it.prod.sku + '?\n\n' + (x.titulo ? x.titulo + '\n\n' : '') + 'Ele sai do Mercado Livre e do Bling, e n\u00e3o tem como desfazer. Pra voltar \u00e9 publicar de novo: nasce outro an\u00fancio, sem as vendas e as avalia\u00e7\u00f5es deste.' + (x.vendidos > 0 ? '\n\nEste j\u00e1 vendeu ' + x.vendidos + ' unidade(s).' : ''))) return;
      it.indo[mlb] = morto ? 'Tirando do Bling...' : 'Excluindo do Mercado Livre e do Bling...'; it.naoFoi[mlb] = ''; if (n) (it.recado || (it.recado = {}))[t] = ''; o.mudou(id);
      return naVez(it, async function () {
        var r = null; try { r = await o.cadastrar({ acao: 'excluir', produto: String(it.idp), loja: String(o.loja), id: String(an || ''), mlb: mlb }); } catch (z) { r = null; }
        it.indo[mlb] = '';
        if (r && r.ok) {
          it.tem = (it.tem || []).filter(function (a) { return a.mlb !== mlb; }); TIPOS.forEach(function (k) { var f = it.fez[k[0]]; if (f && f.mlb === mlb && !f.andando) it.fez[k[0]] = null; });
          /* a grade (e a c\u00f3pia de desfazer dela) para de contar com ele e de mandar pre\u00e7o pra ele; e o que a grade sabia ao abrir passa a ser o de agora */
          if (o.excluido) o.excluido(it, mlb); var daGrade = it.linha && it.linha.ml && it.linha.ml.an; if (Array.isArray(daGrade)) TIPOS.forEach(function (k) { it.ja[k[0]] = daGrade.filter(function (a) { return a.tipo === k[0]; }).length; });
          if (n) { var livre = !quantosNoAr(it, t); if (livre) it.vai[t] = true; (it.recado || (it.recado = {}))[t] = morto ? '\u2714 O registro do ' + mlb + ' saiu do Bling.' : '\u2714 ' + mlb + ' exclu\u00eddo do Mercado Livre e do Bling.' + (livre ? ' O ' + n + ' est\u00e1 livre pra publicar de novo.' : ''); }
          o.tocou(id, true);
        } else it.naoFoi[mlb] = (r && r.dados && r.dados.parcial ? '' : 'N\u00e3o exclu\u00ed: ') + ((r && r.motivo) || 'o servidor n\u00e3o respondeu') + (r && r.sem_resposta ? '. N\u00e3o sei se excluiu: clique em "Conferir de novo"' : '');
        o.mudou(id); ver(id);
      });
    }
    /* apaga um rascunho solto deste produto (o que sobrou de outra tentativa): rascunho n\u00e3o est\u00e1 no ar, ent\u00e3o n\u00e3o pergunta */
    function apagarOutro(id, an) {
      var it = o.de(id), k = 'r' + an; if (!it || !it.prod || !/^\d{1,20}$/.test(String(an || ''))) return; it.indo = it.indo || {}; it.naoFoi = it.naoFoi || {}; if (it.indo[k]) return;
      it.indo[k] = 'Apagando...'; it.naoFoi[k] = ''; o.mudou(id);
      return naVez(it, async function () {
        var r = null; try { r = await o.cadastrar({ acao: 'apagar', produto: String(it.idp), loja: String(o.loja), id: String(an) }); } catch (z) { r = null; }
        it.indo[k] = ''; if (r && r.ok) it.tem = (it.tem || []).filter(function (a) { return a.id !== String(an); }); else it.naoFoi[k] = 'N\u00e3o apaguei: ' + ((r && r.motivo) || 'o servidor n\u00e3o respondeu');
        o.mudou(id); ver(id);
      });
    }
    return { ver: ver, cadastra: cadastra, excluir: excluir, apagarOutro: apagarOutro };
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
    '#gNovo .n-at{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px 10px}#gNovo .n-at label{flex-direction:column;align-items:stretch;gap:2px}#gNovo table{border-collapse:collapse;font-size:12px}#gNovo td,#gNovo th{padding:3px 8px;text-align:left;border-bottom:1px solid #232834}#gNovo .n-cat{display:flex;flex-direction:column;gap:3px;align-items:flex-start}#gNovo .n-cat .n-b{text-align:left}#gNovo .n-bl{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px}#gNovo .n-tb{display:flex;flex-direction:column;align-items:flex-start;gap:4px}#gNovo .n-bl:empty,#gNovo .n-tb:empty,#gNovo [data-fr]:empty{display:none}';
  /* amb: { doc, linhas, guarda, loja: { id, nome }, pedir(msg) \u2192 { ok, dados } | { ok: false, motivo }, categoriaDe(linha) \u2192 Promise 'MLB\u2026' | '', piso(it, preco), esc, num(texto), fmt(n), cadastrar(pedido) \u2192 { ok, dados } | { ok: false, motivo, dados?, sem_resposta? }, confirma(texto), baixar(nome, arquivos), abrir(url), xlsx: { esc, letra } } */
  /* a janela que est\u00e1 na tela AGORA. A leitura que come\u00e7ou numa janela j\u00e1 fechada termina no mesmo item (`guarda`), e quem se redesenha \u00e9 a aberta (Codex #2439) */
  var naTela = null, naTelaSalvo = null, aoSair = null, SALVA_EM = 1500, FRETE_EM = 400, naTelaFrete = null;   /* salva sozinho 1,5 s depois da \u00faltima mudan\u00e7a */
  function esteiraAbrirNovoML(amb) {
    var d = amb.doc, e = amb.esc, itens = amb.guarda, velho = d.getElementById('gNovo'); if (velho) velho.remove();
    var tela = d.createElement('div'); tela.id = 'gNovo';
    tela.innerHTML = '<style>' + CSS + '</style><div class="n-q"><div class="n-t"><b style="flex:1">Anunciar no Mercado Livre</b><button class="n-b" data-a="fechar">\u2715 Fechar</button></div><div class="n-c"></div><div class="n-r"></div></div>';
    var corpo = tela.querySelector('.n-c'), rod = tela.querySelector('.n-r');
    amb.linhas.forEach(function (l) { var p = d.createElement('div'); p.className = 'n-p'; p.dataset.i = l.idp; corpo.appendChild(p); if (!itens[l.idp] || itens[l.idp].erro) itens[l.idp] = { lendo: true, linha: l }; else if (itens[l.idp].prod) { var ml = l.ml || {}; itens[l.idp].precos = { c: ml.precoC > 0 ? ml.precoC : null, p: ml.precoP > 0 ? ml.precoP : null }; if (!itens[l.idp].rapido) itens[l.idp].rapido = { c: false, p: false }; itens[l.idp].linha = l; } });   /* a linha \u00e9 a de AGORA: o "cancelar tudo" da grade troca as linhas por c\u00f3pias */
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
          '<span>R$ <b>' + (it.precos[t[0]] > 0 ? amb.fmt(it.precos[t[0]]) : '<span class="n-x">sem pre\u00e7o na grade</span>') + '</b></span>' + (!it.tem && it.ja[t[0]] ? '<span class="n-x">j\u00e1 tem ' + it.ja[t[0]] + ' an\u00fancio(s) ' + t[1] + '</span>' : '') + '</div><div class="n-bl" data-bl="' + t[0] + '"></div>';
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
      h += '<div class="n-l"><b>Embalagem:</b>' + [['largura', 'larg.'], ['altura', 'alt.'], ['profundidade', 'comp.'], ['peso_g', 'peso']].map(function (m) { return '<label>' + m[1] + ' <input class="n-md" inputmode="numeric" data-c="medida" data-v="' + m[0] + '" value="' + e(it.medidas[m[0]] || '') + '">' + (m[0] === 'peso_g' ? 'g' : 'cm') + '</label>'; }).join('') + '<span class="n-s">garantia de f\u00e1brica 3 meses \u00b7 sem retirada em m\u00e3os</span></div><div class="n-l" data-fr></div>';
      if (temVar(it)) h += '<details' + (it.abriu ? ' open' : '') + ' data-d="vars"><summary style="cursor:pointer"><b>Varia\u00e7\u00f5es</b> <span class="n-s" data-nvar></span></summary><table><tr><th></th><th>SKU</th><th>Varia\u00e7\u00e3o</th><th>Fotos</th><th>Cl\u00e1ssico R$</th><th>Premium R$</th></tr>' + p.variacoes.map(function (v) {
        var x = it.vars[v.sku], cel = function (t) { return '<td><input class="n-pr" inputmode="decimal" data-c="vpreco" data-t="' + t + '" data-v="' + e(v.sku) + '" value="' + (x[t] > 0 ? amb.fmt(x[t]) : '') + '" placeholder="' + (it.precos[t] > 0 ? amb.fmt(it.precos[t]) : '') + '"></td>'; };
        return '<tr><td><input type="checkbox" data-c="var" data-v="' + e(v.sku) + '"' + (x.vai ? ' checked' : '') + '></td><td>' + e(v.sku) + '</td><td>' + e(v.opcoes.map(function (o) { return o.valor; }).join(' ')) + (v.estoque != null && v.estoque <= 0 ? ' <span class="n-x">sem estoque</span>' : '') + '</td><td>' + fotosDa(it, v).length + '</td>' + cel('c') + cel('p') + '</tr>';
      }).join('') + '</table></details>';
      c.innerHTML = h + '<div data-falta></div><div class="n-tb" data-tb></div>'; situacao(id);
    }
    /* s\u00f3 os textos que mudam enquanto a pessoa digita: redesenhar tiraria o cursor do campo */
    function situacao(id) {
      var it = itens[id], c = corpo.querySelector('[data-i="' + id + '"]'); if (!c || !it.prod) return rodape();
      TIPOS.forEach(function (t) { var s = c.querySelector('[data-conta="' + t[0] + '"]'), n = it.titulos[t[0]].trim().length, m = limite(it.cat); s.textContent = n + '/' + m; s.className = n > m ? 'n-er' : 'n-s'; });
      var nv = c.querySelector('[data-nvar]'); if (nv) nv.textContent = marcadas(it).length + ' de ' + it.prod.variacoes.length + ' v\u00e3o';
      var f = []; TIPOS.forEach(function (t) { if (it.vai[t[0]]) falta(it, t[0]).forEach(function (x) { if (f.indexOf(x) < 0) f.push(x); }); });
      var q = c.querySelector('[data-falta]'), nenhum = !it.vai.c && !it.vai.p; q.className = f.length || nenhum ? 'n-x' : 'n-ok'; q.textContent = nenhum ? (quantosNoAr(it, 'c') || quantosNoAr(it, 'p') ? '' : 'Nenhum tipo marcado: este n\u00e3o vai.') : f.length ? 'Falta: ' + f.join('; ') + '.' : '\u2714 pronto'; noBling(id, 'c'); noBling(id, 'p'); resto(id); freteLinha(id); rodape();
    }
    /* 2.1.72 \u2014 a linha do frete gr\u00e1tis: a op\u00e7\u00e3o de cada tipo marcado (abaixo de R$ 79) e, ao lado, quanto a loja paga de envio por venda com e sem ela. S\u00f3 \u00e9 redesenhada quando muda
       (a pessoa pode estar com o cursor nela) */
    function freteLinha(id) {
      var it = itens[id], c = corpo.querySelector('[data-i="' + id + '"] [data-fr]'); if (!c || !it.prod) return; pedeFrete(id);
      var l = TIPOS.filter(function (t) { return it.vai[t[0]]; }).map(function (t) { var x = esteiraFreteDoTipo(it, t[0], it.frete, amb.fmt); x.t = t[0]; x.nome = t[1]; return x; }).filter(function (x) { return x.escolhe || x.texto; }), h = '';
      var um = function (x, comTexto) {
        return (x.escolhe ? '<label' + (x.dica ? ' title="' + e(x.dica) + '"' : '') + '><input type="checkbox" data-c="rapido" data-t="' + x.t + '"' + (x.ligado ? ' checked' : '') + '>no ' + x.nome + '</label>' : '<span>' + x.nome + ':</span>') +
          (comTexto && x.texto ? '<span class="' + (x.duvida ? 'n-x' : 'n-s') + '">' + e(x.texto) + '</span>' : '');
      };
      /* os dois tipos na mesma faixa de pre\u00e7o pagam o mesmo: o texto aparece uma vez s\u00f3 */
      if (l.length) h = '<b title="Abaixo de R$ 79 quem escolhe \u00e9 a loja; de R$ 79 pra cima o Mercado Livre obriga.">Frete gr\u00e1tis:</b>' + (l.length === 2 && l[0].escolhe && l[1].escolhe && l[0].texto === l[1].texto ? um(l[0], false) + um(l[1], true) : l.map(function (x) { return um(x, true); }).join(''));
      if (c._h !== h) { var a = d.activeElement, foco = a && a.dataset && c.contains(a) ? a.dataset.t : ''; c._h = h; c.innerHTML = h; var op = foco ? c.querySelector('[data-c="rapido"][data-t="' + foco + '"]') : null; if (op) op.focus(); }   /* refeita, o cursor volta pra op\u00e7\u00e3o em que estava */
    }
    /* o custo \u00e9 do servidor (a tabela do envio e a reputa\u00e7\u00e3o da conta): pergunta quando o peso ou os pre\u00e7os abaixo de R$ 79 mudam \u2014 uma vez por mudan\u00e7a, depois de a pessoa parar de digitar \u2014
       e a resposta de uma pergunta que j\u00e1 n\u00e3o \u00e9 a de agora n\u00e3o vale. A que deu erro \u00e9 feita de novo depois de meio minuto (`esteiraFretePergunta`): enquanto a resposta nova n\u00e3o chega,
       o erro fica na tela (a linha n\u00e3o pisca). Quando o custo chega, s\u00f3 a linha do frete \u00e9 refeita, na janela que est\u00e1 na tela AGORA \u2014 o cart\u00e3o inteiro n\u00e3o (fecharia o que a pessoa abriu) */
    function pedeFrete(id) {
      var it = itens[id], q = esteiraPedidoDoFrete(it), chave = q ? JSON.stringify(q) : '', como = esteiraFretePergunta(it, q, chave, Date.now()); if (!como) return;
      it.freteChave = chave; clearTimeout(it.freteRel); it.freteEm = Date.now();
      if (como === 'nova') it.frete = !q ? null : q.muitos ? { erro: 's\u00e3o muitos pre\u00e7os diferentes abaixo de R$ 79' } : { lendo: true }; if (!q || q.muitos) return;
      it.freteRel = setTimeout(async function () {
        var r = null; try { r = await amb.pedir({ frete: q.peso, precos: q.precos }); } catch (x) { r = null; }
        if (itens[id] !== it || it.freteChave !== chave) return; it.frete = esteiraCustoDoFrete(r, q); it.freteEm = Date.now(); if (naTelaFrete) naTelaFrete(id);
      }, FRETE_EM);
    }
    function bt(a, x, mais, verde) { return '<button class="n-b' + (verde ? ' v' : '') + '" data-a="' + a + '"' + (mais || '') + '>' + x + '</button>'; }
    /* um an\u00fancio que j\u00e1 tem n\u00famero no Mercado Livre: o que ele \u00e9, como est\u00e1 AGORA, e os bot\u00f5es dele. t: o tipo do bloco em que aparece ('' = n\u00e3o se sabe) */
    function doAnuncio(it, a, t) {
      var k = a.mlb, indo = it.indo && it.indo[k], nao = it.naoFoi && it.naoFoi[k], f = t && a.vaga ? it.fez[t] : null, mais = ' data-mlb="' + e(k) + '" data-an="' + e(a.id) + '" data-t="' + (t || '') + '"';
      var ativo = a.situacao === 'active' && !a.erro && !a.fora, diz = a.erro || (a.naoVi ? (it.ve && it.ve.lendo ? 'conferindo...' : 'n\u00e3o consegui conferir agora') : a.diz) || '';
      var h = '<span class="' + (ativo ? 'n-ok' : 'n-x') + '">' + (ativo ? '\u2714 ' : '') + (NOME[t] ? NOME[t] + ' ' : '') + (ativo ? 'no ar: ' : '') + e(k) + (diz ? (ativo ? ' \u00b7 ' : ': ') + e(diz) : '') + (a.preco > 0 ? ' \u00b7 R$ ' + amb.fmt(a.preco) : '') + (!a.id && !a.fora && !a.naoVi ? ' \u00b7 saiu do Bling: o estoque dele n\u00e3o acompanha mais' : '') + '</span>';
      if (indo) return h + '<span class="n-s">' + e(indo) + '</span>';
      h += a.fora ? (a.id ? bt('excluir', 'Tirar do Bling', mais) : '') : bt('verml', '\u2197 Ver', mais) + bt('excluir', 'Excluir', mais);
      if (f && f.faltas && f.faltas.length) h += '<span class="n-x">Confira: ' + e(f.faltas.join('; ')) + '.</span>' + (f.id ? bt('acertar', 'Acertar de novo', ' data-t="' + t + '"') : '');
      return h + (nao ? '<span class="n-er">' + e(nao) + '</span>' : '');
    }
    /* o bloco de um tipo: os que est\u00e3o no ar, e a vaga (o rascunho, o que foi mandado e ainda n\u00e3o voltou, ou o bot\u00e3o de publicar) */
    function noBling(id, t) {
      var it = itens[id], c = corpo.querySelector('[data-i="' + id + '"] [data-bl="' + t + '"]'), f = it.fez[t], n = NOME[t], b = function (a, x, v) { return bt(a, x, ' data-t="' + t + '"', v); }; if (!c) return;
      var noAr = esteiraNoAr(it, t), erro = f && f.erro ? '<span class="n-er">' + e(f.erro) + '</span>' : '', s = '', rec = it.recado && it.recado[t];
      var rasc = !!f && !!f.id && !f.mlb;   /* a vaga tem um rascunho, ou um que foi mandado publicar e ainda n\u00e3o voltou com o n\u00famero */
      if (f && f.andando) s = '<span class="n-s">' + e(f.andando) + '</span>';
      else if (rasc && !it.cat && /\.\.\.$/.test(it.catMsg || '')) s = '<span class="n-s">lendo a categoria...</span>';
      else if (rasc && f.aguardando) s = '<span class="n-x">' + n + ' enviado: ' + e(f.aviso || 'esperando o Mercado Livre') + '.</span>' + b('conferir', 'Ver se j\u00e1 entrou') + (f.situacao === 2 ? b('publicar', mudouDepois(it, t, amb.loja.id) ? 'Voc\u00ea mudou algo: publicar de novo' : 'Publicar de novo') : '') + erro;
      else if (rasc && mudouDepois(it, t, amb.loja.id)) s = '<span class="n-x">O rascunho do ' + n + ' que est\u00e1 no Bling \u00e9 de antes do que voc\u00ea mudou aqui.</span>' + b('publicar', 'Publicar no Mercado Livre', true) + b('apagar', 'Apagar o rascunho') + erro;
      else if (rasc && f.faltas && f.faltas.length) s = '<span class="n-x">Parei antes de publicar o ' + n + ': o Bling guardou diferente do que est\u00e1 aqui. ' + e(f.faltas.join('; ')) + '.</span>' + b('assim', 'Publicar assim mesmo') + b('apagar', 'Apagar o rascunho') + erro;
      else if (rasc) s = '<span class="n-s">O ' + n + ' est\u00e1 como rascunho no Bling.</span>' + b('publicar', 'Publicar no Mercado Livre', true) + b('apagar', 'Apagar o rascunho') + erro;
      else if (it.vai[t]) s = (falta(it, t).length ? '' : quantosNoAr(it, t) ? b('publicar', '+ Publicar outro ' + n) : b('publicar', 'Publicar o ' + n + ' no Mercado Livre', true)) + erro + (f && f.rascunho ? b('trocar', 'Apagar aquele rascunho e publicar este') + b('mesmo', 'Publicar mesmo assim') : '');
      else s = erro;
      c.innerHTML = noAr.map(function (a) { return '<div class="n-l">' + doAnuncio(it, a, t) + '</div>'; }).join('') + (s ? '<div class="n-l">' + s + '</div>' : '') + (rec ? '<div class="n-ok">' + e(rec) + '</div>' : '');
    }
    /* o que mais o Bling tem deste produto (esteiraOutros), e quando foi a \u00faltima confer\u00eancia */
    function resto(id) {
      var it = itens[id], c = corpo.querySelector('[data-i="' + id + '"] [data-tb]'); if (!c || !it.prod) return; var v = it.ve || {}, l = esteiraOutros(it);
      var topo = v.lendo ? '<span class="n-s">Conferindo o que existe no Bling e no Mercado Livre...</span>' : v.erro ? '<span class="n-x">N\u00e3o consegui conferir o que existe no Bling e no Mercado Livre (' + e(v.erro) + ').</span>' + bt('ver', '\u21bb Conferir de novo')
        : v.quando ? '<span class="n-s">' + (l.length ? '<b>Tamb\u00e9m no Bling deste produto</b> \u00b7 ' : '') + 'conferido no Bling e no Mercado Livre em ' + e(quandoFoi(v.quando)) + (v.avisos && v.avisos.length ? ' \u00b7 ' + e(v.avisos.join('; ')) : '') + '</span>' + bt('ver', '\u21bb Conferir de novo') : '';
      c.innerHTML = (topo ? '<div class="n-l">' + topo + '</div>' : '') + l.map(function (a) {
        if (a.mlb) return '<div class="n-l">' + doAnuncio(it, a.fora ? Object.assign({}, a, { diz: (a.diz || 'acabou no Mercado Livre') + ', e o registro ainda est\u00e1 no Bling' }) : a, a.tipo) + '</div>';
        var k = 'r' + a.id, indo = it.indo && it.indo[k], nao = it.naoFoi && it.naoFoi[k];
        return '<div class="n-l"><span class="n-s">' + (a.rascunho ? 'Rascunho' + (NOME[a.tipo] ? ' de ' + NOME[a.tipo] : '') : 'An\u00fancio') + ' no Bling: "' + e(a.titulo) + '"' + (a.preco > 0 ? ' \u00b7 R$ ' + amb.fmt(a.preco) : '') + (a.rascunho ? '' : ' \u00b7 ' + e(a.diz)) + '</span>' +
          (indo ? '<span class="n-s">' + e(indo) + '</span>' : a.rascunho ? bt('apagarx', 'Apagar', ' data-an="' + e(a.id) + '"') : '') + (nao ? '<span class="n-er">' + e(nao) + '</span>' : '') + '</div>';
      }).join('');
    }
    /* \u2500 salvar (2.1.69) \u2500 quem decide quando e o que dizer \u00e9 o `esteiraSalvador`; aqui s\u00f3 se liga ele \u00e0 tela */
    function fotoDe(it) { return JSON.stringify(esteiraGuardar(it)); }
    var S = esteiraSalvador({ espera: SALVA_EM, de: function (id) { var it = itens[id]; return it && it.prod && it.sv ? it.sv : null; }, foto: function (id) { return fotoDe(itens[id]); }, mudou: function () { if (naTelaSalvo) naTelaSalvo(); },   /* quem mostra \u00e9 a janela que est\u00e1 na tela AGORA: a que pediu o salvar pode j\u00e1 ter sido fechada e reaberta */
      manda: function (id, foto) { var it = itens[id]; return amb.cadastrar({ acao: 'salvar', produto: String(it.idp), sku: it.prod.sku, nome: it.prod.nome, dados: JSON.parse(foto) }).then(function (r) {
        /* 2.1.70: a categoria que acabou de ficar salva \u00e9 a que a coluna do Mercado Livre da grade mostra (o dono: "seria legal se ele mostrasse qual que \u00e9 a categoria que a gente selecionou") */
        if (r && r.ok && amb.categoriaSalva && it.cat && it.cat.folha && JSON.parse(foto).cat === it.cat.id) amb.categoriaSalva(it.linha, { id: it.cat.id, nome: it.cat.nome || '' });
        return r && r.ok ? { ok: true, quando: r.dados && r.dados.quando } : { ok: false, motivo: r && r.motivo }; }); } });
    function tocou(id, ja) { S.tocou(id, ja); }
    /* 2.1.70 \u2014 as a\u00e7\u00f5es (publicar, excluir, conferir o que existe) s\u00e3o do motor; aqui s\u00f3 se liga ele \u00e0 tela */
    var MT = esteiraMotor({ de: function (id) { return itens[id]; }, loja: amb.loja.id, cadastrar: amb.cadastrar, confirma: amb.confirma, piso: amb.piso, mudou: mudou, tocou: tocou, excluido: function (it, mlb) { if (amb.anuncioExcluido) amb.anuncioExcluido(it.linha, mlb); }, novoNoAr: function (it, t) { if (amb.anuncioNovo) amb.anuncioNovo(it.linha, t); } });
    function ver(id) { return MT.ver(id); }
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
      var novo = esteiraItemNovo(it.linha, it.prod); novo.linha = it.linha; novo.fez = it.fez; novo.sv = {}; novo.tem = it.tem; novo.ve = it.ve && !it.ve.lendo ? it.ve : null; novo.vez = it.vez; itens[id] = novo; mudou(id); ver(id);
      if (novo.fez.c || novo.fez.p) tocou(id, true);   /* o rascunho e o an\u00fancio que existem seguem lembrados */
      await categoria(it.linha);
    }
    function prontos(t) { var vao = meus().filter(function (it) { return it.prod && it.vai[t]; }); return { vao: vao, ruins: vao.filter(function (it) { return falta(it, t).length; }) }; }
    function rodape() {
      var lendo = meus().filter(function (it) { return it.lendo; }).length;
      rod.innerHTML = '<span class="n-s" style="flex:1 1 300px">' + (lendo ? 'Lendo os produtos...' : 'O bot\u00e3o verde cria o an\u00fancio no Bling, confere e publica no Mercado Livre de uma vez. Excluir tira dos dois lugares.') + '</span><span data-sv></span><button class="n-b" data-a="salvar" title="Guarda o que voc\u00ea preencheu pra continuar depois, neste ou em outro computador. Tamb\u00e9m salva sozinho.">\ud83d\udcbe Salvar</button><details' + (rod.dataset.pl ? ' open' : '') + '><summary class="n-s" style="cursor:pointer">prefiro por planilha</summary><div class="n-l" style="margin-top:6px">' + TIPOS.map(function (t) { var p = prontos(t[0]); return '<button class="n-b v" data-a="gerar" data-t="' + t[0] + '"' + (lendo || !p.vao.length || p.ruins.length ? ' disabled' : '') + '>\u2B07 Planilha do ' + t[1] + ' (' + p.vao.length + ')</button>'; }).join('') + '<button class="n-b" data-a="bling">\u2197 Abrir a tela do Bling</button>' +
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
      it.catSalva = tem && CAT.test(g.dados.cat || '') ? g.dados.cat : ''; ver(id); await categoria(l);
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
      if (a === 'fechar') { saindo(); naTela = null; naTelaSalvo = null; tela.remove(); naTelaFrete = null; } else if (a === 'buscar') buscar(id); else if (a === 'cat') { var pc = porCat(id, b.dataset.v); tocou(id); pc.then(function () { tocou(id); }); }   /* a escolha j\u00e1 fica por salvar NA HORA (quem sai da p\u00e1gina antes da categoria chegar n\u00e3o a perde); quando ela chega a ficha t\u00e9cnica muda, e vai de novo */ else if (a === 'gerar') gerar(b.dataset.t);
      else if (a === 'salvar') { S.tudo(osIds(), true); estado(true); }   /* pediu pra salvar: vai o que est\u00e1 na tela, mexido ou n\u00e3o */
      else if (a === 'zerar') zerar(id);
      else if (a === 'verml') amb.abrir('https://www.mercadolivre.com.br/anuncios/lista?search=' + encodeURIComponent(b.dataset.mlb)); else if (['publicar', 'assim', 'mesmo', 'trocar', 'conferir', 'apagar', 'acertar'].indexOf(a) >= 0) MT.cadastra(id, b.dataset.t, a);
      else if (a === 'excluir') MT.excluir(id, b.dataset.an, b.dataset.mlb, b.dataset.t); else if (a === 'apagarx') MT.apagarOutro(id, b.dataset.an); else if (a === 'ver') ver(id);
      else if (a === 'bling') amb.abrir('https://novo.bling.com.br/ads/new-mass?storeId=' + encodeURIComponent(amb.loja.id));
    });
    tela.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.dataset.c === 'busca') buscar(ev.target.closest('.n-p').dataset.i); });
    tela.addEventListener('toggle', function (ev) { var c = ev.target.closest && ev.target.closest('.n-p'), it = c && itens[c.dataset.i]; if (rod.contains(ev.target)) rod.dataset.pl = ev.target.open ? '1' : ''; if (it) it[ev.target.dataset.d ? 'abriu' : 'mais'] = ev.target.open; }, true);
    tela.addEventListener('input', function (ev) {
      var x = ev.target, q = x.dataset.c, c = x.closest('.n-p'), it = c && itens[c.dataset.i]; if (!q || !it || !it.prod) return; var t = x.dataset.t, v = x.dataset.v;
      if (q === 'busca') { it.busca = x.value; return; } if (q === 'vai') it.vai[t] = x.checked; else if (q === 'rapido') { if (!it.rapido) it.rapido = { c: false, p: false }; it.rapido[t] = x.checked; } else if (q === 'titulo') it.titulos[t] = x.value; else if (q === 'campo') it.valores[v] = x.value; else if (q === 'var') { it.vars[v].vai = x.checked; redesenha(c.dataset.i); tocou(c.dataset.i); return; }
      else if (q === 'medida') { var n = amb.num(x.value); it.medidas[v] = n > 0 ? Math.ceil(n) : null; } else if (q === 'vpreco') it.vars[v][t] = amb.num(x.value); else if (q === 'eixo') { it.eixo[v] = x.value; cartao(c.dataset.i); tocou(c.dataset.i); return; }
      situacao(c.dataset.i); tocou(c.dataset.i);
    });
    naTelaFrete = freteLinha; naTela = redesenha; naTelaSalvo = estado; d.body.appendChild(tela); amb.linhas.forEach(function (l) { cartao(l.idp); }); rodape();
    /* 2.1.70: toda vez que abre, pergunta o que existe agora \u2014 um produto por vez, pra n\u00e3o despejar trinta consultas juntas no servidor (o produto que ainda est\u00e1 sendo lido pergunta quando chegar) */
    (async function () { for (var i = 0; i < amb.linhas.length && aberta(); i++) if (itens[amb.linhas[i].idp].prod) await ver(amb.linhas[i].idp); })();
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

  var tudo = { esteiraItemNovo: esteiraItemNovo, esteiraPorCategoria: esteiraPorCategoria, esteiraFaltaNovo: esteiraFaltaNovo, esteiraAbasNovo: esteiraAbasNovo, esteiraXlsxNovo: esteiraXlsxNovo, esteiraPedidoNovo: esteiraPedidoNovo, esteiraParaCadastro: esteiraParaCadastro, esteiraAbrirNovoML: esteiraAbrirNovoML, esteiraGuardar: esteiraGuardar, esteiraVoltar: esteiraVoltar, esteiraQuandoFoi: quandoFoi, esteiraSalvador: esteiraSalvador, esteiraAcertar: esteiraAcertar, esteiraNoAr: esteiraNoAr, esteiraOutros: esteiraOutros, esteiraMotor: esteiraMotor, esteiraPodeFreteGratis: esteiraPodeFreteGratis, esteiraFreteGratisLigado: esteiraFreteGratisLigado, esteiraPedidoDoFrete: esteiraPedidoDoFrete, esteiraCustoDoFrete: esteiraCustoDoFrete, esteiraFreteDoTipo: esteiraFreteDoTipo, esteiraFretePergunta: esteiraFretePergunta };
  for (var k in tudo) raiz[k] = tudo[k];
  if (typeof module !== 'undefined' && module.exports) module.exports = tudo;
})(typeof window !== 'undefined' ? window : globalThis);
