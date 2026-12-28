/* Barra de navegação comum dos painéis (28/08 — pedido do dono: pular de um painel pro
   outro sem decorar URL). PEÇA ÚNICA: cada painel carrega este script e a barra nasce
   igual em todos; painel novo = uma linha de <script>, não uma cópia de HTML.
   O item da página atual fica destacado e sem link. */
(function () {
  /* 29/08 — ORDEM PEDIDA PELO DONO: agrupada POR EMPRESA (checkout → dashboard → devoluções
     de cada uma, na ordem Girassol, GOOD, AMB) e, no fim, o que é comum às três: Respostas,
     Frágil, Estoque (celular) e Ponto. Devoluções da Girassol entra aqui quando existir. */
  /* 09/11 — pedido do dono: o Checkout na barra do ADMIN abre o PAINEL do checkout
     (/painel), nao a tela do galpao (/). Vale pras tres. */
  /* 25/12/2026 — A BARRA DOS SISTEMAS, UMA SÓ, EM TODAS AS TELAS DO ADMIN. O dono: "tem q ter botões de atalho rápido. O WMS é o
     melhor que tem organizado botões … no WMS, no dashboard, no checkout offline, no Devoluções, no DRE, enfim, esses sites
     todos compartilhassem os mesmos botões … Todos levando pra todos lugares … só 1 que levasse pra página inicial do WMS. e só 1
     q levasse pra tela inicial do DRE". Os sistemas da empresa da tela ficam à vista, um botão cada; os das outras, num menu
     com o nome de cada uma; no fim, o que é das três. No celular, a MESMA lista num botão só. Sistema novo = uma linha aqui. O
     que cada empresa tem é o da ficha (lib/checkout/config-empresa: dre, galpao) — scripts/teste-barra-dos-sistemas.js cobra.
     `familia`: as telas de dentro do sistema (o botão dele fica aceso, e leva pra página inicial). */
  /* 26/12/2026 — A EXPEDIÇÃO (o dono: "o link botão expedição não tem em nenhum lugar, WMS, checkout, dashboard … pra aparecer em todos sites, WMS, no
     devoluções, checkout offline, DRE enfim, pra ter um acesso rápido"). É outro serviço, com o login dele: abre em outra aba. Só a empresa com a
     capacidade 'expedicao' no contrato-empresas.json tem (hoje, a Girassol) — o mesmo teste cobra. */
  var EXPEDICAO_GIRASSOL = 'https://checkout-coleta-transportadora-status.onrender.com/';
  var EMPRESAS = [
    { nome: 'Girassol', prefixo: '/girassol-backup-offline', dre: true, wms: true, expedicao: EXPEDICAO_GIRASSOL, fotos: '/girassol-drive-imagens' },
    { nome: 'GOOD', prefixo: '/good-checkout-offline', dre: false, wms: true, fotos: '/good-drive-imagens' },
    { nome: 'AMB', prefixo: '/amb-checkout-offline', dre: true, wms: false, fotos: '/amb-drive-imagens' },
  ];
  /* 28/12/2026 — 🖼️ FOTOS IA (o dono: "poder aparecer tb no checkout, devolução, WMS, dashboard … só pra admin"): a tela Criar fotos, só de quem tem o módulo de imagens (a
     ficha: fotosIa). O botão passa pelo /fotos-ia do checkout, que abre a tela já logada (lib/drive-imagens-entrada). */
  function dasFotos(caminho) { return EMPRESAS.filter(function (e) { return e.fotos && (caminho + '/').indexOf(e.fotos + '/') === 0; })[0]; }
  var FAMILIA = {
    dashboard: /^\/(dashboard|estoque-foto)$/,
    agentes: /^\/agentes$/,
    dre: /^\/(dre|financas)(-|$)/,
    wms: /^\/(localizacao|enderecos|separar|guardar|galpao|peso-medida|logins-abertos)/,
  };
  function rotulo(e) { return e.nome === 'AMB' ? 'AMBTotal' : e.nome; }
  function sistemasDe(e) {
    var l = [['🛒 Checkout', e.prefixo + '/painel', 'checkout']];
    if (e.expedicao) l.push(['🚚 Expedição', e.expedicao, 'expedicao']);
    l.push(['📊 Dashboard', e.prefixo + '/dashboard', 'dashboard']);
    l.push(['🤖 Agentes', e.prefixo + '/agentes', 'agentes']);
    if (e.dre) l.push(['📑 DRE', e.prefixo + '/dre', 'dre']);
    if (e.wms) l.push(['🏭 Gestão de Estoque (WMS)', e.prefixo + '/localizacao?aba=planta', 'wms']);
    /* 28/12 — + a tela de Imagens (as pastinhas do Drive, com o envio pro Bling): o dono, com o endereço dela: "tem atalho rápido pra acessar essa tela, via Dashboard, ou WMS
       … cada empresa com seu atalho". A mesma entrada, com o login do checkout */
    if (e.fotos) l.push(['🖼️ Fotos IA', e.prefixo + '/fotos-ia', 'fotos'], ['📁 Imagens', e.prefixo + '/fotos-ia?ir=imagens', 'imagens']);
    return l.concat(itensDevolucoes().filter(function (d) { return d[0].indexOf(e.nome) >= 0; }).map(function (d) { return ['📥 Devoluções', d[1], 'devolucoes']; }));
  }

  /* comuns às três, sempre no fim */
  var COMUNS = [
    ['💬 Respostas', '/respostas-rapidas/painel'],
    ['⚠️ Frágil',    '/fragil/'],
    ['⏱️ Ponto (admin)', '/ponto/admin.html'],
  ];

  /* Devoluções é POR EMPRESA e vive em outro serviço: raiz = GOOD, /amb = AMBTotal,
     /girassol = Girassol (entrou em 30/09/2026). Num painel de empresa, mostra só o
     dela; nos painéis neutros (Frágil, Respostas, Ponto), os três. */
  var DEV_HOST = 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com';
  /* o host de onde este nav.js foi carregado (vazio quando e o proprio Mover-Pedidos,
     que serve /comum/ na raiz — ai o fetch relativo continua valendo). */
  var HOST_NAV = (function () {
    try {
      var src = document.currentScript && document.currentScript.src;
      if (!src) return '';
      var u = new URL(src);
      return (u.origin === window.location.origin) ? '' : u.origin;
    } catch (e) { return ''; }
  })();
  /* Estoque (localizacao no galpao) tambem e por empresa e a ROTA e /estoque/celular —
     sem .html (o .html e o nome do arquivo, nao da rota: por isso o botao abria nada). */
  function itensEstoque() {
    var aqui = window.location.pathname;
    /* dentro do painel de uma empresa o nome dela é redundante (pedido do dono) — nos
       painéis neutros os dois continuam identificados, aí a distinção é necessária. */
    /* 30/11 — + as telas da contagem do galpão, na tela da empresa onde a pessoa está. 01/12 (8) — UM item só (o dono:
       "Endereço, localização e aprovar. Faz tudo um só botão" … "Gestão de Estoque (WMS)" … "tem que cair a URL nessa
       página"): leva pro inventário (o 📍 Mapeamento de Estoque, já na 🗺️ Planta — o ?aba=planta); de lá, a barrinha de
       atalhos da própria tela leva pros 🏷️ Endereços e, só pro admin, pro ✅ Aprovar contagem (quem decide é o servidor) */
    /* 04/12 — o 📱 Estoque (celular) SAIU da barra (o dono: "melhor descontinuar e tirar esse botão dos menus ali do checkout
       offline? e também inviabilizar o uso dele?"): ele gravava no campo Localização do Bling o texto digitado — o mesmo campo
       que o WMS grava a cada lançamento com as posições contadas. As duas telas antigas foram desligadas
       (lib/estoque-celular-descontinuado) */
    if (aqui.indexOf('/girassol-backup-offline') === 0) return [['🏭 Gestão de Estoque (WMS)', '/girassol-backup-offline/localizacao?aba=planta']];
    if (aqui.indexOf('/good-checkout-offline') === 0) return [['🏭 Gestão de Estoque (WMS)', '/good-checkout-offline/localizacao?aba=planta']];
    /* 01/12 — a AMBTotal SEM os atalhos do galpão: o estoque dela não fica neste galpão por enquanto, e o WMS dela está
       desligado na ficha da empresa (lib/checkout/config-empresa: galpao false). Quando religar lá, devolver aqui o item
       da Gestão de Estoque, como o das outras duas — o teste scripts/teste-galpao-wms-desligado.js cobra as duas coisas juntas */
    /* (04/12: e sem o 📱 Estoque (celular) — o da AMB abria o /estoque/celular, que é o do Bling da GOOD) */
    if (aqui.indexOf('/amb-checkout-offline') === 0) return [];
    /* 04/12 — nos painéis NEUTROS (o Ponto, as Devoluções, o Frágil…), no lugar dos dois Estoque (celular), o 🏭 WMS de cada
       empresa com o galpão ligado (o dono, com o print do Ponto: "Não pode ter esses estoque celular antigo, só o novo WMS nos 3
       menus dessas páginas, pra todas lojas"). A AMB não entra enquanto o WMS dela estiver desligado na ficha */
    return [['🏭 WMS Girassol', '/girassol-backup-offline/localizacao?aba=planta'], ['🏭 WMS GOOD', '/good-checkout-offline/localizacao?aba=planta']];
  }

  /* 30/09 — OS TRÊS SEMPRE, em qualquer painel. Antes, num painel de empresa aparecia só o
     link dela; o dono pediu os três ("faz aparecer tb devoluções GOOD e devoluções AMB").
     Faz sentido porque esta barra é `data-so-admin`: quem a vê é ele, e ele pula entre as três
     empresas o tempo todo — ter que abrir outro painel pra chegar na Devoluções de outra era
     o atrito.
     ⚠️ O ESTOQUE (acima) CONTINUA POR EMPRESA de propósito: ali quem usa é o galpão, e mostrar
     o estoque de outra empresa pro conferente é convite a bipar na errada. São públicos
     diferentes na mesma barra — por isso as duas funções não foram unificadas.
     Os nomes ficam explícitos nos três, sempre: num painel de empresa, "Devoluções" sem
     sobrenome seria lido como "a desta tela". */
  function itensDevolucoes() {
    /* ⚠️ A BARRA NO FIM É OBRIGATÓRIA nos módulos por empresa. O dono testou: sem ela,
       `/girassol` não abre a Girassol. O `/amb` tem o mesmo formato e vinha igual — as duas
       URLs que ele passou terminavam com barra, e eu tinha cortado ao escrever.
       Não dá pra provar isso daqui (o Render não é alcançável da sandbox): a fonte é o teste
       dele na tela, e as URLs que ele mandou. */
    return [
      ['↩️ Devoluções Girassol', DEV_HOST + '/girassol/'],
      ['↩️ Devoluções GOOD', DEV_HOST + '/'],
      ['↩️ Devoluções AMB', DEV_HOST + '/amb/'],
    ];
  }

  /* 11/11 (dono: "pro estoquista aqueles painéis lá de cima não precisa mostrar nada... talvez só o estoque celular e o
     devoluções — Girassol só Girassol, AMB só AMB, GOOD só GOOD"). A barra tem DOIS públicos e nunca os mistura:
     · admin (montar): todos os painéis + os avisos (token, extensão, chave da Shopee);
     · estoquista (montarEstoquista): só a Gestão de Estoque (WMS) e as Devoluções DA EMPRESA desta tela — sem avisos (04/12: o
       Estoque (celular) foi desligado).
     Trocar de usuário na mesma aba (admin sai, estoquista entra) REFAZ a barra: a do outro papel é removida antes. */
  function desmontar() {
    var b = document.getElementById('nav-paineis'); if (b && b.parentNode) b.parentNode.removeChild(b);
    if (noTitulo && noTitulo.parentNode) noTitulo.parentNode.removeChild(noTitulo);
    noTitulo = null;
    var av = document.querySelectorAll('.aviso-chave-shopee');
    for (var i = 0; i < av.length; i++) if (av[i].parentNode) av[i].parentNode.removeChild(av[i]);
  }
  function empresaDaTela() {
    var aqui = window.location.pathname;
    if (aqui.indexOf('/girassol-backup-offline') === 0) return 'Girassol';
    if (aqui.indexOf('/good-checkout-offline') === 0) return 'GOOD';
    if (aqui.indexOf('/amb-checkout-offline') === 0) return 'AMB';
    return '';
  }
  /* onde se está, pra barra do admin: a empresa e o sistema (o Devoluções é outro servidor: /amb, /girassol e a raiz, da GOOD) */
  function ondeEstou() {
    var aqui = window.location.pathname, nome = empresaDaTela(), fotos = dasFotos(aqui);
    if (fotos) return /\/fotos(-[a-z]+)?\/?$/.test(aqui) ? { empresa: fotos.nome, sistema: 'fotos', dentro: !/\/fotos\/?$/.test(aqui) } : { empresa: fotos.nome, sistema: 'imagens', dentro: aqui.replace(/\/$/, '') !== fotos.fotos };
    if (window.location.origin === DEV_HOST) return { empresa: /^\/amb(\/|$)/.test(aqui) ? 'AMB' : /^\/girassol(\/|$)/.test(aqui) ? 'Girassol' : 'GOOD', sistema: 'devolucoes', dentro: false };
    if (!nome) return { empresa: '', sistema: '', dentro: false };
    var resto = aqui.replace(/^\/[^/]+/, '').replace(/\/$/, ''), sis = 'checkout';
    for (var k in FAMILIA) if (FAMILIA[k].test(resto)) sis = k;
    return { empresa: nome, sistema: sis, dentro: !/^\/(painel|dashboard|agentes|dre|localizacao)$/.test(resto) };
  }
  var ESTILO = '#nav-paineis{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center;padding:6px 12px;background:#1f2430;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:12px;line-height:1.3;text-align:left}' +
    '#nav-paineis b.np-emp{color:#fff;font-size:13px;margin-right:2px}#nav-paineis i.np-div{width:1px;height:18px;background:#3d4457;margin:0 3px}' +
    '#nav-paineis .np-b,#nav-paineis summary{font-size:12px;font-weight:400;padding:5px 10px;border-radius:6px;text-decoration:none;background:#2c3140;color:#cfd6e4;white-space:nowrap;cursor:pointer;list-style:none}' +
    '#nav-paineis summary::-webkit-details-marker{display:none}#nav-paineis summary::marker{content:""}' +
    '#nav-paineis a.np-b:hover,#nav-paineis a.np-b:focus-visible,#nav-paineis summary:hover,#nav-paineis summary:focus-visible,#nav-paineis details[open]>summary{background:#3a4152;color:#fff}' +
    '#nav-paineis .np-aqui,#nav-paineis a.np-aqui:hover{background:#3b82f6;color:#fff;font-weight:bold}#nav-paineis span.np-aqui{cursor:default}' +
    '#nav-paineis details{position:relative;margin:0;padding:0;border:0;background:none}' +
    '#nav-paineis details>div{position:absolute;top:calc(100% + 4px);left:0;z-index:9000;min-width:215px;display:flex;flex-direction:column;gap:2px;padding:5px;background:#1f2430;border:1px solid #4a5268;border-radius:9px;box-shadow:0 14px 30px rgba(0,0,0,.55)}' +
    '#nav-paineis details>div .np-b{background:none;padding:8px 10px;font-size:13px}#nav-paineis details>div a.np-b:hover{background:#3a4152}#nav-paineis details>div .np-aqui{background:#3b82f6}' +
    '#nav-paineis em{font-style:normal;font-size:11px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:#9aa2b1;padding:8px 10px 2px}' +
    '#nav-paineis .np-cel,#nav-paineis .np-topo{display:none}#nav-paineis .np-aviso>summary{background:#b45309;color:#fff;font-weight:700}#nav-paineis .np-aviso>div{left:auto;right:0;width:min(330px,calc(100vw - 24px));box-sizing:border-box;padding:10px 12px;font-size:13px;color:#cfd6e4;gap:6px}#nav-paineis .np-aviso>div b{color:#fff}' +
    '@media (max-width:760px){#nav-paineis{position:relative;gap:5px;padding:6px 10px}#nav-paineis .np-larga{display:none}#nav-paineis .np-topo{display:block;flex:1 1 auto;text-align:center;font-size:13px;padding:7px 6px}#nav-paineis details.np-cel{display:block;flex:1 1 auto;text-align:center}#nav-paineis .np-cel>summary,#nav-paineis .np-aviso>summary{font-size:13px;padding:7px 6px}#nav-paineis details.np-cel,#nav-paineis details.np-aviso{position:static}' +
    '#nav-paineis .np-cel>div,#nav-paineis .np-aviso>div{top:auto;margin-top:4px;right:10px;text-align:left}#nav-paineis .np-cel>div{left:auto;width:min(290px,calc(100vw - 20px));max-height:calc(100vh - 70px);overflow:auto}#nav-paineis .np-cel>div .np-b{padding:10px;font-size:15px}}' +
    '@media (max-width:760px){#nav-paineis{gap:5px 4px}#nav-paineis .np-topo{padding:7px 5px}}@media (max-width:400px){#nav-paineis{padding:6px}#nav-paineis .np-topo,#nav-paineis .np-cel>summary{font-size:12px;padding:7px 2px}#nav-paineis{column-gap:3px}}@media (max-width:340px){#nav-paineis{padding:6px 4px}#nav-paineis .np-topo,#nav-paineis .np-cel>summary{font-size:11px;padding:7px 1px}}' +
    '@media print{#nav-paineis,#nav-no-titulo{display:none}}';
  /* 26/12, o dono, no celular: "Essa linha toda do MAIS e dos 2 alertas ali, dava pra vc descer e colocar menor ao lado do titulo Agentes Vendedores, assim
     economizava tb 1 linha de espaço" — na tela estreita, o ☰ Mais e o ⚠️ vão pra linha do título (o .top das telas do admin, ou o lugar que a tela marcar com
     data-nav-mais); na larga, e na tela sem esse lugar, ficam na barra. O que é quebra de verdade (vermelho) continua sempre na barra. */
  ESTILO = ESTILO.replace(/#nav-paineis(?= )/g, ':is(#nav-paineis,#nav-no-titulo)') +
    '#nav-no-titulo{display:flex;gap:5px;flex:none;margin-left:auto;position:relative;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:12px;line-height:1.3}#nav-no-titulo:empty{display:none}' +
    '@media (max-width:760px){#nav-no-titulo>details.np-cel{flex:none}#nav-no-titulo>details>summary{padding:6px 9px;font-size:12px}#nav-no-titulo>details>div{right:0;max-height:calc(100vh - 130px)}}';
  var noTitulo = null, estreita = window.matchMedia ? window.matchMedia('(max-width:760px)') : null;
  function arrumar(bar) {
    if (!noTitulo) return;
    var de = estreita.matches ? bar : noTitulo, pra = estreita.matches ? noTitulo : bar, mv = de.querySelectorAll('.np-cel,.np-aviso');
    for (var i = 0; i < mv.length; i++) pra.appendChild(mv[i]);
  }
  function lugarNoTitulo(bar) {
    var marcado = document.querySelector && document.querySelector('[data-nav-mais]'), tit = marcado || (document.querySelector && document.querySelector('.top>.tit'));
    if (!bar || !tit || !estreita || (noTitulo && document.contains(noTitulo))) return;
    noTitulo = novo('div'); noTitulo.id = 'nav-no-titulo';
    if (marcado) marcado.appendChild(noTitulo); else tit.parentNode.insertBefore(noTitulo, tit.nextSibling);
    arrumar(bar);
    if (estreita.addEventListener) estreita.addEventListener('change', function () { if (bar.parentNode && noTitulo && noTitulo.parentNode) arrumar(bar); });
  }
  /* a tela que monta o cabeçalho depois da barra (o Dashboard) chama isto quando ele fica pronto; sem a barra do admin, não faz nada */
  window.navPaineisNoTitulo = function () { var b = document.getElementById('nav-paineis'); if (b && b.getAttribute('data-papel') === 'admin') lugarNoTitulo(b); };
  function novo(tag, classe, texto) { var x = document.createElement(tag); if (classe) x.className = classe; if (texto) x.textContent = texto; return x; }
  /* 27/12/2026 — O LOGIN ÚNICO DO ADMIN (o dono: "não tem como ser 1 único login não … pra não precisar fazer login ao acessar o devoluções, depois d novo pra
     acessar o dashboard"). O sistema que tem outro login (o Devoluções, a Expedição, o painel de outra empresa) abre passando pelo /entrar-em de ONDE SE
     ESTÁ: o servidor confere que é admin aqui, e o de lá confere na lista dele (lib/http/passe-admin). Quem não é cai no endereço de sempre. Fica direto:
     o que é do mesmo login, a tela que não é de empresa nenhuma (Ponto, Frágil, Respostas), a aberta pela chave (a chave não é uma pessoa) e o que não
     é um dos endereços de produção (o passe só conhece esses: SISTEMAS, no passe-admin — num servidor de teste o botão continua direto). */
  var MOVER_HOST = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
  function comLogin(url) {
    var l = window.location, inteiro = url.indexOf('http') === 0 ? url : l.origin + url, d;
    try { d = new URL(inteiro); } catch (e) { return url; }
    if (window.__chaveNav) return url;
    var raiz = function (u) {   /* o começo do endereço do sistema com login próprio; null: não tem */
      if (u.origin === DEV_HOST) return (/^\/(amb|girassol)(?=\/|$)/.exec(u.pathname) || [''])[0];
      if (u.href.indexOf(EXPEDICAO_GIRASSOL) === 0) return '';
      if (u.origin !== MOVER_HOST) return null;
      return (/^\/(girassol-backup|good-checkout|amb-checkout)-offline(?=\/|$)/.exec(u.pathname) || [null])[0];
    };
    var fotos = l.origin === MOVER_HOST && dasFotos(l.pathname);   /* a tela de fotos não tem passe: usa o login do checkout da empresa dela */
    var daqui = fotos ? fotos.prefixo : raiz(new URL(l.origin + l.pathname)), dela = raiz(d);
    if (daqui === null || dela === null || (d.origin === l.origin && daqui === dela)) return url;
    return l.origin + daqui + '/entrar-em?para=' + encodeURIComponent(d.href);
  }
  /* um botão: aceso quando é onde se está; na página inicial do sistema, sem link; numa tela de dentro, o link leva pra inicial */
  function botao(p, classe, aqui) {
    var la = !!aqui && aqui.sistema === p[2], el = novo(la && !aqui.dentro ? 'span' : 'a', 'np-b' + (la ? ' np-aqui' : '') + (classe ? ' ' + classe : ''), p[0]);
    if (la) el.setAttribute('aria-current', aqui.dentro ? 'true' : 'page');
    if (!la || aqui.dentro) {
      /* 09/11 — a barra é carregada TAMBÉM pelo painel do Devoluções (outro host): caminho relativo ganha o HOST_NAV */
      el.href = comLogin((p[1].indexOf('http') === 0) ? p[1] : HOST_NAV + p[1]);
      /* a tela aberta pela chave, sem login (o Dashboard, o DRE…), diz a chave em window.__chaveNav: só vai nos painéis de empresa deste servidor */
      if (window.__chaveNav && !HOST_NAV && /-offline\//.test(p[1]) && p[1].indexOf('http') !== 0) el.href += (p[1].indexOf('?') < 0 ? '?' : '&') + 'k=' + encodeURIComponent(window.__chaveNav);
      if (p[1].indexOf('http') === 0 && p[1].indexOf(window.location.origin + '/') !== 0) { el.target = '_blank'; el.rel = 'noopener'; }
    }
    return el;
  }
  function menu(rotulo, classe, itens) {
    var d = novo('details', classe), c = novo('div'); d.appendChild(novo('summary', '', rotulo + ' ▾')); itens.forEach(function (x) { c.appendChild(x); }); d.appendChild(c); return d;
  }
  function montarEstoquista() {
    var atual = document.getElementById('nav-paineis');
    if (atual && atual.getAttribute('data-papel') === 'estoquista') return;
    desmontar();
    var emp = empresaDaTela();
    if (!emp) return;   /* fora do checkout de uma empresa o estoquista não ganha atalho nenhum */
    /* 30/11 (dono: "jamais eles podem acessar dashboard") — a APROVAÇÃO da contagem é do admin (o servidor recusa quem não
       é). 01/12 (8): a barra não tem mais link direto pra ela, de ninguém — o item único leva pro inventário, e é a
       barrinha de atalhos DAQUELA tela (montada pelo servidor) que mostra o ✅ Aprovar só pro admin */
    var itens = itensEstoque()
      .concat(itensDevolucoes().filter(function (d) { return d[0].indexOf(emp) >= 0; }).map(function (d) { return [d[0].replace(' ' + emp, ''), d[1]]; }));
    var bar = document.createElement('div');
    bar.id = 'nav-paineis';
    bar.setAttribute('data-papel', 'estoquista');
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 12px;background:#1f2430;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';
    itens.forEach(function (p) {
      var el = document.createElement('a');
      el.textContent = p[0];
      el.style.cssText = 'font-size:12px;padding:5px 10px;border-radius:6px;text-decoration:none;background:#2c3140;color:#cfd6e4;';
      el.href = (p[1].indexOf('http') === 0) ? p[1] : HOST_NAV + p[1];
      if (p[1].indexOf('http') === 0) { el.target = '_blank'; el.rel = 'noopener'; }
      bar.appendChild(el);
    });
    document.body.insertBefore(bar, document.body.firstChild);
  }

  function montar() {
    var jaTem = document.getElementById('nav-paineis');
    if (jaTem && jaTem.getAttribute('data-papel') === 'admin') return;
    desmontar();
    var bar = document.createElement('div');
    bar.id = 'nav-paineis';
    bar.setAttribute('data-papel', 'admin');
    var estilo = novo('style'); estilo.textContent = ESTILO; bar.appendChild(estilo);
    var la = ondeEstou(), minha = EMPRESAS.filter(function (e) { return e.nome === la.empresa; })[0], outras = EMPRESAS.filter(function (e) { return e !== minha; });
    var comuns = COMUNS.map(function (p) { return [p[0], p[1], p[1]]; });
    var aquiComum = { sistema: (comuns.filter(function (p) { return window.location.pathname.replace(/\/$/, '') === p[1].replace(/\/$/, ''); })[0] || [])[1] || '-', dentro: false };
    /* a tela larga: os da empresa à vista, as outras em menus, e o que é das três */
    if (minha) {
      bar.appendChild(novo('b', 'np-emp np-larga', rotulo(minha)));
      sistemasDe(minha).forEach(function (p) { bar.appendChild(botao(p, 'np-larga', la)); });
      /* 26/12, o dono, no celular: "os principais botões tinham q ta mostrando. Checkout, Dashboard, wms, devolucoes, agentes" e "tem meio q 2 barras de inicio
         ambtotal" — os mesmos botões à vista também no celular, sem o nome da empresa (o alto da tela já diz); o resto no "☰ Mais" */
      /* 28/12, a lista dita por ele, pras três, em UMA linha: "Checkout, Dash, WMS, Devoluções, Agentes, Mais. só 1 linha, o resto fica em Mais" */
      ['checkout', 'dashboard', 'wms', 'devolucoes', 'agentes'].forEach(function (sis) {
        sistemasDe(minha).filter(function (p) { return p[2] === sis; }).forEach(function (p) { bar.appendChild(botao([{ wms: 'WMS', dashboard: 'Dash' }[sis] || p[0].replace(/^\S+ /, ''), p[1], p[2]], 'np-topo', la)); });
      });
      bar.appendChild(novo('i', 'np-div np-larga'));
    } else bar.appendChild(novo('b', 'np-emp', 'Painéis'));
    outras.forEach(function (e) { bar.appendChild(menu(rotulo(e), 'np-larga', sistemasDe(e).map(function (p) { return botao(p); }))); });
    bar.appendChild(novo('i', 'np-div np-larga'));
    comuns.forEach(function (p) { bar.appendChild(botao(p, 'np-larga', aquiComum)); });
    /* o celular: a lista inteira, com as outras empresas, num botão */
    var lista = [];
    (minha ? [minha] : []).concat(outras).forEach(function (e) {
      lista.push(novo('em', '', rotulo(e))); sistemasDe(e).forEach(function (p) { lista.push(botao(p, '', e === minha ? la : null)); });
    });
    lista.push(novo('em', '', 'Todas')); comuns.forEach(function (p) { lista.push(botao(p, '', aquiComum)); });
    bar.appendChild(menu(minha ? '☰ Mais' : '☰ Ir para', 'np-cel', lista));
    /* abrir um menu fecha o outro; um toque fora fecha todos */
    if (document.addEventListener) document.addEventListener('click', function (ev) {
      [bar, noTitulo].forEach(function (o) { var ds = o && o.querySelectorAll ? o.querySelectorAll('details[open]') : []; for (var i = 0; i < ds.length; i++) if (!ds[i].contains(ev.target)) ds[i].open = false; });
    });
    /* a tela com margem no corpo (o DRE, o Ponto): a barra vai de ponta a ponta assim mesmo */
    var cs = window.getComputedStyle ? window.getComputedStyle(document.body) : null, px = function (v) { return parseFloat(v) || 0; };
    if (cs && px(cs.paddingLeft) + px(cs.paddingTop) > 0) bar.style.margin = '-' + px(cs.paddingTop) + 'px -' + px(cs.paddingRight) + 'px ' + Math.min(px(cs.paddingTop), 14) + 'px -' + px(cs.paddingLeft) + 'px';
    document.body.insertBefore(bar, document.body.firstChild);
    lugarNoTitulo(bar);

    /* Aviso do canário de tokens: só um booleano vem do servidor (sem detalhes), e o item
       aparece apenas quando algum módulo está com o refresh do Bling quebrado. */
    /* ⚠️ 30/09 - O HOST DO ALERTA E O DESTE SCRIPT, NAO O DA PAGINA. O painel do
       Devolucoes carrega esta barra do host do Mover-Pedidos, mas o fetch relativo
       batia no host da pagina (o Devolucoes), onde /diagnostico nao existe -> 404 no
       console em toda tela do Devolucoes. So ruido, mas ruido que esconde erro real. */
    fetch(HOST_NAV + '/diagnostico/tokens/alerta').then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.alerta) return;
      var al = document.createElement('span');
      al.textContent = '⚠️ Token do Bling vencido em um módulo';
      al.title = 'Um módulo com OAuth próprio (Estoque / Frágil) não conseguiu renovar. Reautorize em /<modulo>/auth/bling';
      al.style.cssText = 'font-size:12px;padding:5px 10px;border-radius:6px;background:#b91c1c;color:#fff;font-weight:bold;';
      bar.appendChild(al);
    }).catch(function () { /* silencioso: aviso é bônus, nunca atrapalha a barra */ });

    /* 25/12 - O BACKUP PARADO: a última cópia era de 40 dias antes e nada avisava. Some sozinho quando uma cópia der certo.
       O do Devoluções responde no host dele; "fora" = a cópia dele não está saindo do Supabase. */
    function avisoDeBackup(url, nome, onde) {
      fetch(url).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.alerta) return;
        var bk = document.createElement('span');
        bk.className = 'aviso-backup';
        bk.textContent = '⚠️ Backup ' + nome + ({ falhou: 'falhou', nao_restaura: 'não restaura', sem_prova: 'sem prova de que restaura', fora: 'não está saindo do Supabase' }[j.motivo] || 'parado') + (j.dias > 0 ? ' · ' + j.dias + (j.dias === 1 ? ' dia' : ' dias') + ' sem cópia' : '');
        bk.title = (/^(nao_restaura|sem_prova)$/.test(j.motivo) ? 'A cópia sai, mas a conferência de que ela volta não passou.' : 'A cópia de segurança dos dados não está saindo.') + ' O motivo está em ' + onde;
        bk.style.cssText = 'font-size:12px;padding:5px 10px;border-radius:6px;background:#b91c1c;color:#fff;font-weight:bold;';
        bar.appendChild(bk);
      }).catch(function () { /* silencioso */ });
    }
    avisoDeBackup(HOST_NAV + '/diagnostico/backup/alerta', '', '/backup-github/health (com a ADMIN_KEY).');
    avisoDeBackup(DEV_HOST + '/api/backup-alerta', 'do Devoluções ', DEV_HOST + '/health');

    /* Canário dos módulos de extensão: amarelo (atenção), distinto do vermelho de token.
       Só acende pra módulo que TINHA rotina e ficou mudo — o padrão silencioso que fez o
       dono passar semanas sem saber que o Respostas tinha parado. */
    fetch(HOST_NAV + '/diagnostico/modulos/alerta').then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.alerta || !j.mudos || !j.mudos.length) return;
      /* 27/12 — o dono, com a faixa laranja na barra: "tem q ter um jeito de tirar isso da frente, um OK". O OK guarda, neste navegador, a abertura que falhou (`desde`): o
         aviso sai da barra e só volta se o módulo falhar DE NOVO. */
      var GUARDA = 'np-quebra-vista', vistas = {}, qual = function (m) { return m.modulo + '/' + (m.empresa || ''); };
      try { vistas = JSON.parse(window.localStorage.getItem(GUARDA) || '{}') || {}; } catch (e) { vistas = {}; }
      (function mostrar() {
      var mudos = j.mudos.filter(function (m) { return !(m.visto || (m.tipo === 'quebra' && m.desde && vistas[qual(m)] === m.desde)); });
      if (!mudos.length) return;
      /* quebra confirmada (a página abriu e o módulo não apareceu) pesa mais que silêncio. */
      var quebras = mudos.filter(function (m) { return m.tipo === 'quebra'; });
      /* 19/12 (o dono: "agora aparece assim: ⚠️ Extensão QUEBRADA: mm/girassol"): o painel do Madeira aberto SEM LOGIN (ou
         sem a VPN) não é extensão quebrada — o servidor manda 'sem_leitura' e a barra diz o que conferir. A quebra de
         verdade continua na frente; o silêncio ("sem uso") fica por último. */
      var semLeitura = mudos.filter(function (m) { return m.tipo === 'sem_leitura'; });
      var lista = quebras.length ? quebras : (semLeitura.length ? semLeitura : mudos);
      var soSilencio = !quebras.length && !semLeitura.length;
      /* 19/12 (o dono: "pq aparece isso de extensão sem sinal? será q é msg velha?"): o silêncio diz o que é — "sem uso" —
         e há quantos dias; a quebra continua com o nome dela. O servidor já não manda o que é velho nem o módulo do
         nosso site (lib/canario-modulos). */
      var nomes = lista.map(function (m) { return (m.modulo === 'mm' ? 'Madeira Madeira' : m.modulo) + (m.empresa ? '/' + m.empresa : '') + (soSilencio && m.dias != null ? ' (' + m.dias + ' dias)' : ''); }).join(', ');
      var el = document.createElement('span');
      el.textContent = (quebras.length ? '⚠️ Extensão QUEBRADA: ' : (semLeitura.length ? '⚠️ Sem leitura (login? VPN?): ' : '⚠️ Extensão sem uso: ')) + nomes;
      el.title = quebras.length
        ? 'A página abriu e o módulo não conseguiu aparecer. Provável: o site mudou, ou a extensão precisa ser recarregada.'
        : semLeitura.length
        ? 'O painel do Madeira Madeira foi aberto no navegador dessa empresa e a Toolbox não conseguiu ler os lotes. Quase sempre é o painel sem login ou a VPN desligada: entre no painel e recarregue a página dele — o aviso some. Sem entrar, ele some sozinho em até 2 dias. Se o painel está logado e o aviso continua, o Madeira pode ter mudado: avise.'
        : 'Módulo que era usado todo dia e não aparece há esses dias no navegador dessa empresa. Se a loja parou de usar (férias), é só isso. Se alguém usa e ele não aparece, o site pode ter mudado de endereço. Some sozinho quando o módulo voltar a aparecer' + (j.some_em_dias ? ' — ou depois de ' + j.some_em_dias + ' dias sem uso.' : '.');
      el.style.cssText = 'font-size:12px;padding:5px 10px;border-radius:6px;color:#fff;font-weight:bold;background:#c2410c;';
      if (quebras.length) {
        var ok = document.createElement('button'); ok.type = 'button'; ok.className = 'np-ok'; ok.textContent = 'OK'; ok.title = 'Já vi: tirar da frente. Só volta se acontecer de novo.';
        ok.style.cssText = 'margin-left:8px;padding:1px 9px;border:0;border-radius:5px;background:#fff;color:#c2410c;font:inherit;cursor:pointer;';
        ok.onclick = function () {
          quebras.forEach(function (m) { m.visto = true; if (m.desde) vistas[qual(m)] = m.desde; });
          try { window.localStorage.setItem(GUARDA, JSON.stringify(vistas)); } catch (e) { /* sem guardar no navegador: sai só desta página */ }
          bar.removeChild(el); mostrar();
        };
        el.appendChild(ok); bar.appendChild(el); return;
      }
      /* 26/12, o dono: "esse aviso faixa laranja faz sentido? Nao seria melhor retirar tb pra ganhar espaço?" — o que não é quebra vira um ⚠️ pequeno, com o texto
         dentro (sem ele, o silêncio volta a passar semanas sem ninguém ver). A quebra de verdade continua escrita na barra */
      var av = menu('⚠️ ' + lista.length, 'np-aviso', [novo('b', '', el.textContent), novo('span', '', el.title)]);
      av.title = el.textContent; bar.appendChild(av); arrumar(bar);
      })();
    }).catch(function () { /* silencioso */ });
    /* 27/12 - O MERCADO LIVRE NAO DEIXOU LER AS NOTAS DO FULL (ml-full.js): a conferencia da madrugada parou. O OK tira da frente neste navegador; so volta se comecar outra recusa
       (`desde` e o comeco dela), e some sozinho quando o Mercado Livre deixar ler de novo. */
    fetch(HOST_NAV + '/diagnostico/ml-full/alerta').then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.alerta || !j.itens) return;
      var ONDE = 'np-ml-notas-vista', jaVi = {};
      try { jaVi = JSON.parse(window.localStorage.getItem(ONDE) || '{}') || {}; } catch (e) { jaVi = {}; }
      var itens = j.itens.filter(function (x) { return jaVi[x.empresa] !== x.desde; });
      if (!itens.length) return;
      var dia = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : ' (desde ' + d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }) + ')'; };
      var el = document.createElement('span'); el.className = 'aviso-ml-notas';
      el.textContent = '⚠️ Mercado Livre recusou as notas do Full: ' + itens.map(function (x) { return x.empresa + dia(x.desde); }).join(', ');
      el.title = 'O Mercado Livre não deixou o sistema ler as notas do Full dessa empresa. A conferência da madrugada parou e tenta de novo toda noite; o aviso some sozinho quando ele deixar.';
      el.style.cssText = 'font-size:12px;padding:5px 10px;border-radius:6px;color:#fff;font-weight:bold;background:#c2410c;';
      var ok = document.createElement('button'); ok.type = 'button'; ok.className = 'np-ok'; ok.textContent = 'OK'; ok.title = 'Já vi: tirar da frente.';
      ok.style.cssText = 'margin-left:8px;padding:1px 9px;border:0;border-radius:5px;background:#fff;color:#c2410c;font:inherit;cursor:pointer;';
      ok.onclick = function () {
        itens.forEach(function (x) { jaVi[x.empresa] = x.desde; });
        try { window.localStorage.setItem(ONDE, JSON.stringify(jaVi)); } catch (e) { /* sem guardar no navegador: sai so desta pagina */ }
        bar.removeChild(el);
      };
      el.appendChild(ok); bar.appendChild(el);
    }).catch(function () { /* silencioso */ });
    /* 27/10 -- A PARTNER KEY DA SHOPEE de cada empresa, BEM NA CARA (pedido do dono, depois que a da Girassol venceu sem
       ninguém ver): uma faixa larga por empresa, logo abaixo da barra — vermelha a partir de 5 dias antes, no dia em que
       vence e quando a Shopee recusa a chave; amarela quando falta cadastrar a validade ou a data cadastrada ficou velha.
       Só aparece pra quem vê esta barra (admin, nos painéis do galpão). */
    fetch(HOST_NAV + '/diagnostico/shopee-chave/alerta').then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.alerta || !j.itens || !j.itens.length) return;
      var ondeVai = bar.nextSibling;
      var COMO = ' Renove no console da Shopee (Open Platform → App List → o app → Live Partner Key), troque ';
      j.itens.forEach(function (it) {
        var t = '';
        if (it.tipo === 'recusou') t = '⛔ SHOPEE · ' + it.nome + ': a Shopee RECUSOU a Partner Key — repasse, devoluções, carteira e etiquetas pela API pararam.' + COMO + it.envChave + ' no serviço da Shopee e cadastre a validade nova em ' + it.env + '.';
        else if (it.tipo === 'venceu') t = '⛔ SHOPEE · ' + it.nome + ': a Partner Key VENCEU em ' + it.vence + '.' + COMO + it.envChave + ' no serviço da Shopee e cadastre a validade nova em ' + it.env + '.';
        else if (it.tipo === 'vence') t = '⚠️ SHOPEE · ' + it.nome + ': a Partner Key ' + (it.dias === 0 ? 'vence HOJE (' + it.vence + ')' : 'vence em ' + it.dias + ' dia(s), em ' + it.vence) + '.' + COMO + it.envChave + ' no serviço da Shopee e cadastre a validade nova em ' + it.env + '.';
        else if (it.tipo === 'data_velha') t = 'ℹ️ SHOPEE · ' + it.nome + ': a validade cadastrada (' + it.vence + ') já passou, mas a chave está funcionando — cadastre a validade nova em ' + it.env + ' (AAAA-MM-DD, no Render do Mover-Pedidos).';
        else if (it.tipo === 'data_invalida') t = 'ℹ️ SHOPEE · ' + it.nome + ': a validade em ' + it.env + ' não é uma data que existe (' + it.valor + ') — use AAAA-MM-DD, ex.: 2027-04-25.';
        else if (it.tipo === 'sem_data') t = 'ℹ️ SHOPEE · ' + it.nome + ': falta cadastrar a validade da Partner Key em ' + it.env + ' (AAAA-MM-DD, no Render do Mover-Pedidos) — sem ela não tem aviso antes de vencer.';
        if (!t) return;
        var faixa = document.createElement('div');
        faixa.className = 'aviso-chave-shopee';
        faixa.textContent = t;
        faixa.style.cssText = 'padding:10px 14px;font:bold 14px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;' +
          (it.nivel === 'vermelho' ? 'background:#b91c1c;color:#fff;' : 'background:#fbbf24;color:#1f2430;');
        bar.parentNode.insertBefore(faixa, ondeVai);
      });
    }).catch(function () { /* silencioso: aviso é bônus, nunca atrapalha a barra */ });
  }

  /* Painéis operados pelo GALPÃO (checkout offline) carregam com data-so-admin: a barra
     NÃO nasce sozinha — a página chama window.navPaineisMostrar() só quando o operador
     logado é admin (mesmo gancho souAdmin() que já esconde Dashboard e links MKTP↗).
     Estoquista nunca vê os atalhos administrativos. */
  var soAdmin = !!(document.currentScript && document.currentScript.dataset && document.currentScript.dataset.soAdmin !== undefined);
  window.navPaineisMostrar = montar;
  window.navPaineisEstoquista = montarEstoquista;   /* 11/11: a barra mínima do estoquista (só a empresa dele) */
  if (soAdmin) return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
