/* Toolbox — OS COMPROVANTES DE DIFAL DO MERCADO LIVRE VÃO SOZINHOS PRO FINANCEIRO (2.1.71, 30/12/2026).
   O dono: "esses arquivos eu meio q já faço download, mas se conseguir pegar, de repente algum esqueci, é melhor mesmo" … "abrir uma notificação no nvagadora, sim, aí
   vai modo passivo". Quando o estado de destino cobra o DIFAL, o Mercado Livre paga a guia e desconta do vendedor; o papel (guia, recibo e nota) só sai pela tela
   Vendas › Documentos Fiscais › Comprovantes de Diferença da alíquota. A API dele não tem.

   PASSIVO (a escolha de 10/11, pela cláusula 12 dos Termos do Mercado Livre): a Toolbox NÃO pede nada ao site do Mercado Livre, não abre a tela sozinha nem clica.
     1. A PESSOA clica em "Baixar comprovantes". O Mercado Livre entrega um link da Amazon (vale 10 minutos) e o navegador baixa o zip.
     2. A Toolbox VÊ esse download acontecer (o endereço do zip, pelo webRequest), busca uma cópia NO MESMO LINK DA AMAZON e manda pro Financeiro da empresa deste
        navegador (`POST <checkout>/financas-enviar`, com a ADMIN_KEY da Central). O servidor lê o zip e diz de quem é (lib/financas-difal-ml).
     3. A partir do dia 3, se o mês passado ainda não veio, uma notificação lembra (no máximo de 2 em 2 dias, até o dia 10). Clicar nela abre a tela do DIFAL — o
        clique em "Baixar comprovantes" continua sendo da pessoa. Mês sem DIFAL não tem zip: o lembrete para sozinho no dia 10.
   A chave não vai pra página nenhuma; do zip a Toolbox não lê nada (quem lê é o servidor). */
(function (raiz) {
  'use strict';
  var HOST_PADRAO = 'https://mover-pedidos-aguardando-x-atendido.onrender.com';
  var TELA = 'https://vendedores.mercadolivre.com.br/invoices/documents/difal';
  var MESES = ['janeiro', 'fevereiro', 'mar\u00e7o', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var MAX = 25 * 1024 * 1024, ALARME = 'tb-difal-lembrete', AVISO = 'tb-difal:';
  var mesBR = function (m) { return MESES[Number(m.slice(5, 7)) - 1] + ' de ' + m.slice(0, 4); };

  /* o endereço que o navegador baixou → { id, nome, meses: ['AAAA-MM'…] } | null (não é o zip do DIFAL). Só o link assinado da Amazon, com o nome que o Mercado Livre dá.
     `meses`: só os que o zip cobre INTEIROS, do dia 1 ao último — meio mês baixado sobe do mesmo jeito, mas não deixa o mês feito (Codex #2600) */
  function doZip(endereco) {
    var u; try { u = new URL(String(endereco)); } catch (e) { return null; }
    if (u.protocol !== 'https:' || !/^[a-z0-9.-]+\.s3\.amazonaws\.com$/i.test(u.hostname) || !u.searchParams.get('X-Amz-Signature')) return null;
    var partes = u.pathname.split('/').filter(Boolean), nome = ''; try { nome = decodeURIComponent(partes[partes.length - 1] || ''); } catch (e) { return null; }
    var m = /^(20\d\d)-(0[1-9]|1[0-2])-(\d\d)_(20\d\d)-(0[1-9]|1[0-2])-(\d\d)[ _-]+Comprovantes[ _]do[ _]DIFAL\.zip$/i.exec(nome);
    if (!m || partes.length !== 2) return null;
    var de = m[1] + '-' + m[2], ate = m[4] + '-' + m[5], meses = [], fim = new Date(Date.UTC(+m[4], +m[5], 0)).getUTCDate();   /* (de trás pra frente, ou mais de 24 meses: o laço não chega no fim e não vale) */
    for (var a = +m[1], b = +m[2]; meses.length < 24; b === 12 ? (a++, b = 1) : b++) { var x = a + '-' + (b < 10 ? '0' : '') + b; meses.push(x); if (x === ate) break; }
    if (meses[meses.length - 1] !== ate || +m[3] < 1 || +m[6] < 1 || +m[6] > fim || (de === ate && +m[3] > +m[6])) return null;
    if (+m[6] !== fim) meses.pop();   /* (o último mês veio pela metade) */
    if (+m[3] !== 1 && meses[0] === de) meses.shift();   /* (o primeiro também) */
    return { id: partes[0], nome: nome, meses: meses };
  }

  /* amb: { ler(chaves), fetch, ficha(emp) → { checkout, nome } } → { ok, texto (pra pessoa), entregue: o servidor guardou (não precisa mandar de novo), conta: está no Financeiro DESTA empresa e vale pro mês, emp: a empresa pra onde foi } */
  async function enviar(endereco, amb) {
    var z = doZip(endereco); if (!z) return { ok: false, entregue: false, conta: false, texto: 'Toolbox: este arquivo n\u00e3o \u00e9 o dos comprovantes de DIFAL do Mercado Livre.' };
    var c = await amb.ler(['tb_empresa', 'tb_servidor', 'sceKey', 'tbBlingKey', 'chave']), emp = c && c.tb_empresa, nao = function (t) { return { ok: false, entregue: false, conta: false, texto: 'Toolbox: ' + t + ' O zip est\u00e1 nos seus downloads: arraste no Financeiro.' }; };
    if (!emp) return nao('escolha a empresa na Central pra eu guardar os comprovantes de DIFAL.');
    var chave = String(c.sceKey || c.tbBlingKey || c.chave || '').trim(), f = null;
    try { f = amb.ficha(emp); } catch (e) { f = null; }
    var nome = (f && f.nome) || emp;
    if (!chave) return nao('falta a ADMIN_KEY na Central pra eu guardar os comprovantes de DIFAL (' + nome + ').');
    var base = String(c.tb_servidor || HOST_PADRAO).trim().replace(/\/+$/, ''), pasta = String((f && f.checkout) || '');
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(base) || !/^[a-z0-9-]{3,60}$/.test(pasta)) return nao('a empresa ou o servidor da Central est\u00e3o errados.');
    var zip = null;
    try { var b = await amb.fetch(String(endereco), { credentials: 'omit' }); if (b.status !== 200) return nao('o link do Mercado Livre j\u00e1 venceu (vale 10 minutos).'); zip = new Uint8Array(await b.arrayBuffer()); }
    catch (e) { return nao('n\u00e3o consegui buscar a c\u00f3pia do zip.'); }
    if (zip.length < 4 || zip[0] !== 0x50 || zip[1] !== 0x4b) return nao('o que veio n\u00e3o \u00e9 um zip.');
    if (zip.length > MAX) return nao('o zip passa de 25 MB.');
    var r = null, d = null;
    try { r = await amb.fetch(base + '/' + pasta + '/financas-enviar', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Admin-Key': chave, 'x-financas': encodeURIComponent(JSON.stringify({ nome: z.nome })) }, body: zip }); d = await r.json(); }
    catch (e) { return nao('o servidor n\u00e3o respondeu.'); }
    if (r.status === 404) return nao('a ADMIN_KEY da Central n\u00e3o foi aceita.');
    var as = d && d.ok === true && Array.isArray(d.arquivos) ? d.arquivos : null;
    if (!as || !as.length) return nao(String((d && d.erro) || 'o servidor n\u00e3o guardou').slice(0, 140) + '.');
    var bons = as.filter(function (a) { return a && (a.situacao === 'guardado' || a.situacao === 'ja'); }), ruim = as.filter(function (a) { return !a || (a.situacao !== 'guardado' && a.situacao !== 'ja'); })[0];
    if (ruim) return nao('o Financeiro recusou ' + (as.length === 1 ? 'o zip' : 'um arquivo do zip') + ': ' + String((ruim && ruim.erro) || 'sem motivo dito').slice(0, 120) + '.');
    var um = as.length === 1 ? as[0] : null, outra = bons.filter(function (a) { return a.outra; })[0], tirado = bons.filter(function (a) { return a.situacao === 'ja' && a.tirado; })[0];
    /* já tinha subido e alguém TIROU no Financeiro: mandar de novo não devolve — não conta, e o mês não fica feito (Codex #2600) */
    if (tirado) return { ok: false, entregue: false, conta: false, emp: emp, texto: '\u26a0\ufe0f Toolbox: estes comprovantes de DIFAL j\u00e1 tinham subido e foram TIRADOS do Financeiro da ' + nome + ': est\u00e3o em "arquivos tirados" e n\u00e3o contam. Pra valer de novo, abra o Financeiro e volte o arquivo por l\u00e1.' };
    /* de outra empresa: foi guardado (não manda de novo), mas NÃO vale pro mês desta — o Financeiro não conta arquivo de outra, e o lembrete continua (Codex #2600) */
    if (outra) return { ok: false, entregue: true, conta: false, emp: emp, texto: '\u26a0\ufe0f Toolbox: guardei os comprovantes de DIFAL, mas eles s\u00e3o de OUTRA empresa, n\u00e3o da ' + nome + '. Abra o Financeiro e confira (a empresa da Central deste navegador pode estar errada).' };
    /* o servidor guardou mas ainda vai LER (estava sem folga): só depois ele sabe de quem é — está entregue, e o mês só fica feito quando a pessoa baixar de novo e ele já tiver lido (Codex #2600) */
    if (bons.some(function (a) { return a.vai_ler; })) return { ok: true, entregue: true, conta: false, emp: emp, texto: '\u2705 Toolbox: guardei os comprovantes de DIFAL no Financeiro da ' + nome + '. O servidor ainda vai ler o arquivo: daqui a pouco abra o Financeiro e confira se ele entrou no m\u00eas certo.' };
    if (um && um.situacao === 'ja') return { ok: true, entregue: true, conta: true, emp: emp, texto: '\u2705 Toolbox: estes comprovantes de DIFAL j\u00e1 estavam no Financeiro da ' + nome + '. Nada mudou.' };
    return { ok: true, entregue: true, conta: true, emp: emp, texto: '\u2705 Toolbox: guardei no Financeiro da ' + nome + ': ' + (um ? String(um.nome || 'os comprovantes de DIFAL').replace(/\.zip$/i, '') : as.length + ' arquivos dos comprovantes de DIFAL') + '.' };
  }

  /* o dia de hoje em São Paulo, 'AAAA-MM-DD' */
  function hojeSP(ms) { return new Date(ms - 3 * 3600000).toISOString().slice(0, 10); }
  /* o guardado é POR EMPRESA ({ <empresa>: { feito: { mes: dia }, lembrado: { mes: dia } } }): trocar a empresa da Central não herda o que a outra já entregou (Codex #2600) */
  function daEmpresa(guardado, emp) { var g = guardado && typeof guardado === 'object' ? guardado[emp] : null; return g && typeof g === 'object' ? g : {}; }
  /* o lembrete do mês passado: do dia 3 ao 10, de 2 em 2 dias, enquanto não veio → { mes, hoje, titulo, texto } | null */
  function lembrete(ms, emp, nome, guardado) {
    if (!emp) return null;
    var hoje = hojeSP(ms), dia = +hoje.slice(8), g = daEmpresa(guardado, emp), feito = g.feito || {}, lembrado = g.lembrado || {};
    if (dia < 3 || dia > 10) return null;
    var a = +hoje.slice(0, 4), m = +hoje.slice(5, 7) - 1; if (!m) { m = 12; a--; }
    var mes = a + '-' + (m < 10 ? '0' : '') + m;
    if (feito[mes]) return null;
    var ult = typeof lembrado[mes] === 'string' ? Date.parse(lembrado[mes] + 'T12:00:00Z') : NaN;
    if (Number.isFinite(ult) && Date.parse(hoje + 'T12:00:00Z') - ult < 2 * 86400000) return null;
    return { mes: mes, hoje: hoje, titulo: 'DIFAL de ' + mesBR(mes) + ' \u2014 ' + (nome || emp),
      texto: 'Falta guardar os comprovantes de DIFAL do Mercado Livre. Clique aqui pra abrir a tela, escolha ' + mesBR(mes) + ' e clique em "Baixar comprovantes": eu mando pro Financeiro. Se n\u00e3o teve DIFAL no m\u00eas, n\u00e3o precisa fazer nada.' };
  }
  /* dos meses do zip, os que já acabaram (o mês de agora ainda pode ganhar DIFAL: não fica feito) */
  function fechados(meses, hoje) { return meses.filter(function (m) { return m < hoje.slice(0, 7); }); }
  /* o que entrou (ou foi lembrado) → o guardado novo: os meses do zip ficam feitos, e `lembrou` é o mês avisado hoje. Só mexe na empresa dita */
  function marcar(guardado, emp, meses, hoje, lembrou) {
    var todo = Object.assign({}, guardado && typeof guardado === 'object' ? guardado : null), g = daEmpresa(guardado, emp), feito = Object.assign({}, g.feito), lembrado = Object.assign({}, g.lembrado);
    meses.forEach(function (m) { feito[m] = hoje; }); if (lembrou) lembrado[lembrou] = hoje;
    /* (só os 14 meses mais novos: o guardado não cresce pra sempre) */
    var corta = function (o) { var s = {}; Object.keys(o).sort().slice(-14).forEach(function (k) { s[k] = o[k]; }); return s; };
    todo[emp] = { feito: corta(feito), lembrado: corta(lembrado) }; return todo;
  }

  raiz.tbDifalEnviar = enviar;
  if (typeof module !== 'undefined' && module.exports) module.exports = { doZip: doZip, enviar: enviar, lembrete: lembrete, marcar: marcar, fechados: fechados, hojeSP: hojeSP, TELA: TELA };
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.storage || !chrome.storage.local) return;
  var amb = { ler: function (k) { return chrome.storage.local.get(k); }, fetch: function (u, o) { return fetch(u, o); }, ficha: function (e) { return typeof tbFicha === 'function' ? tbFicha(e) : null; } };
  var avisar = function (id, titulo, texto) { try { if (chrome.notifications && chrome.notifications.create) chrome.notifications.create(id, { type: 'basic', iconUrl: chrome.runtime.getURL('icon128.png'), title: titulo, message: texto }); } catch (e) { /* sem notificação neste navegador: o Financeiro continua cobrando */ } };
  var vistos = {};
  /* 2. o download que a pessoa fez. O pedido do próprio fundo (tabId -1) não conta: senão a cópia chamaria outra cópia */
  try {
    chrome.webRequest.onCompleted.addListener(function (d) {
      if (!d || d.method !== 'GET' || d.statusCode !== 200 || !(d.tabId >= 0)) return;
      var z = doZip(d.url); if (!z || vistos[z.id]) return;
      vistos[z.id] = true;
      enviar(d.url, amb).then(function (r) {
        avisar(AVISO + 'r:' + z.id, r.ok ? 'DIFAL guardado' : 'DIFAL: olhe aqui', r.texto);
        if (!r.entregue) { delete vistos[z.id]; return null; }
        var hoje = hojeSP(Date.now()), feitos = r.conta ? fechados(z.meses, hoje) : []; if (!feitos.length) return null;
        return chrome.storage.local.get(['tbDifal']).then(function (c) { return chrome.storage.local.set({ tbDifal: marcar(c && c.tbDifal, r.emp, feitos, hoje) }); });
      }).catch(function () { delete vistos[z.id]; });
    }, { urls: ['https://*.s3.amazonaws.com/*'] });
  } catch (e) { console.log('[Toolbox/DIFAL] webRequest indisponivel:', (e && e.message) || e); }
  /* 3. o lembrete */
  function olhar() {
    return chrome.storage.local.get(['tb_empresa', 'tbDifal']).then(function (c) {
      var emp = c && c.tb_empresa, f = null; try { f = amb.ficha(emp); } catch (e) { f = null; }
      var l = lembrete(Date.now(), emp, f && f.nome, c && c.tbDifal); if (!l) return null;
      avisar(AVISO + l.mes, l.titulo, l.texto);
      return chrome.storage.local.set({ tbDifal: marcar(c && c.tbDifal, emp, [], l.hoje, l.mes) });
    }).catch(function () { /* fica pra próxima olhada */ });
  }
  try {
    /* o fundo do Chrome acorda e dorme o dia todo, e criar um alarme que já existe o RECOMEÇA: só cria se não tem (Codex #2600: senão o lembrete era adiado pra sempre) */
    chrome.alarms.get(ALARME, function (tem) { if (!tem) chrome.alarms.create(ALARME, { delayInMinutes: 5, periodInMinutes: 180 }); });
    chrome.alarms.onAlarm.addListener(function (a) { if (a && a.name === ALARME) olhar(); });
    if (chrome.notifications && chrome.notifications.onClicked) chrome.notifications.onClicked.addListener(function (id) {
      if (String(id).indexOf(AVISO) !== 0) return;
      try { chrome.notifications.clear(id); } catch (e) { /* tanto faz */ }
      if (String(id).indexOf(AVISO + 'r:') !== 0) chrome.tabs.create({ url: TELA });   /* (só o lembrete abre a tela; o aviso do resultado só some) */
    });
  } catch (e) { console.log('[Toolbox/DIFAL] lembrete indisponivel:', (e && e.message) || e); }
})(typeof self !== 'undefined' ? self : globalThis);
