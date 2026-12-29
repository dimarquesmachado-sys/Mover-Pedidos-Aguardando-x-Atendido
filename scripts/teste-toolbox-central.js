'use strict';
/* 11/11 — A CENTRAL DA TOOLBOX (2.1.14). Pedido do dono: "toda vez que subo, tenho que ficar um por um do toolbox
   validando... uma tela só que liste tudo, mostre qual precisa de senha, login, e 1 único botão que mande e valide tudo
   de uma vez — e que já deixe definir qual empresa".
   A lógica mora em toolbox-extensao/tb-acoes.js (sem tela). Prova, num navegador de mentira:
   · cada empresa vê só os módulos DELA (Girassol sem Cookie Bling; AMB sem Madeira);
   · cada ação diz o estado certo e o que falta: sem chave → 'chave'; sem login no site → 'login' com o atalho do site;
     servidor recusou a chave → 'chave'; sessão gravada e viva → 'ok'; gravada sem confirmar → 'login';
   · a sessão vai pro checkout DA EMPRESA da instalação, com a chave; o Bling manda `empresa=` certo;
   · o Madeira pede a aba aberta ('abrir'), espera o resultado do pedido DELE e trata lote ilegível como 'login';
   · o código da coleta NÃO é reenviado (só o estado) e o "já entregue" é da empresa da instalação;
   · (2.1.33) CADA CHAVE É CONFERIDA NO SERVIDOR, pela empresa da instalação: confere / recusada (de onde copiar) / falta
     preencher / não deu pra conferir — servidor fora nunca vira "recusada", a chave nunca vai na URL e nada é reenviado;
     na tela, Salvar grava e confere na hora, o resultado fica embaixo de cada campo e chave recusada tira o "tudo certo";
   · o "atualizar tudo" roda na ordem, uma ação que quebra não derruba as outras;
   · as chaves entram num lugar só e cada módulo continua achando a sua;
   · nada de automação: a peça não abre aba, não clica; e o menu tem o cartão da Central. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'tb-acoes.js'), 'utf8');
/* 2.1.20 (V-09): a ficha das empresas é outro script carregado ANTES na central.html — aqui também */
const FICHA = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'tb-empresas.js'), 'utf8');

function montar(o) {
  o = o || {};
  const st = Object.assign({}, o.local), sy = Object.assign({}, o.sync), chamadas = [], ouvintes = [], msgs = [], tabMsgs = [], consultas = [];
  const chrome = {
    storage: { local: { get: async (ks) => { const r = {}; for (const k of ks) if (k in st) r[k] = st[k]; return r; }, set: async (v) => { const mud = {}; for (const k of Object.keys(v)) { mud[k] = { newValue: v[k] }; st[k] = v[k]; } for (const f of ouvintes.slice()) f(mud, 'local'); }, remove: async (k) => { for (const x of [].concat(k)) delete st[x]; } },
      sync: { get: (ks, cb) => { const r = {}; for (const k of ks) if (k in sy) r[k] = sy[k]; cb(r); }, set: (v, cb) => { Object.assign(sy, v); if (cb) cb(); } },
      onChanged: { addListener: (f) => ouvintes.push(f), removeListener: (f) => { const i = ouvintes.indexOf(f); if (i >= 0) ouvintes.splice(i, 1); } } },
    cookies: Object.assign({ getAll: async (q) => { consultas.push(q); if (o.cookiesPor) return o.cookiesPor(q) || []; return (q.url && !q.storeId && o.cookies && o.cookies[q.url]) || []; } }, o.potes ? { getAllCookieStores: async () => o.potes.map((id) => ({ id })) } : {}),
    permissions: { contains: async () => true, request: async () => true },
    tabs: { query: async (q) => (/madeiramadeira/.test(String(q.url || '')) ? (o.abasMM || []) : (/bling/.test(String(q.url || '')) ? (o.abasBling || []) : [])), sendMessage: (id, m, cb) => { tabMsgs.push([id, m]); if (o.aoPedirMM) o.aoPedirMM(m, chrome); cb(); }, create: () => { throw new Error('a peça não pode abrir aba'); } },
    runtime: { lastError: null, sendMessage: (m, cb) => { msgs.push(m); cb(o.respFragil); } },
  };
  const fetch = async (url, opt) => { chamadas.push({ url, opt: opt || {} }); const r = (o.respostas && o.respostas(url, opt)) || { status: 200, corpo: { ok: true } }; return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.corpo }; };
  const ctx = vm.createContext({ chrome, fetch, navigator: { userAgent: 'UA-teste' }, setTimeout, clearTimeout, console, Date, Math, JSON, Map, Promise, encodeURIComponent, Object, Array, String });
  ctx.self = ctx;
  vm.runInContext(FICHA, ctx);
  vm.runInContext(SRC, ctx);
  return { T: ctx.tbAcoes, st, sy, chamadas, msgs, tabMsgs, consultas, chrome };
}

(async () => {
  let x = montar();
  const ids = (e) => x.T.itensDa(e).map((i) => i.id).join();
  assert.strictEqual(ids('girassol'), 'shopee,mm,respostas,fragil,situacao,coleta', 'Girassol: sem Cookie Bling');
  assert.strictEqual(ids('good'), 'shopee,bling,respostas,fragil,situacao,coleta', 'GOOD: sem Madeira Madeira (23/12/2026 — o dono: "a gente encerrou o contrato lá")');
  assert.strictEqual(ids('amb'), 'shopee,bling,respostas,fragil,situacao,coleta', 'AMB: sem Madeira');

  /* ── Sessão Shopee ── */
  let r = await x.T.ACOES.shopee('amb');
  assert.ok(r.estado === 'chave' && x.chamadas.length === 0, 'sem a chave não pode nem tentar: ' + JSON.stringify(r));
  x = montar({ local: { sceKey: 'K' } }); r = await x.T.ACOES.shopee('amb');
  assert.ok(r.estado === 'login' && /seller\.shopee/.test(r.site) && /AMBTotal/.test(r.msg) && x.chamadas.length === 0, 'sem cookie: pede o login, com o atalho do site e o nome da empresa');
  const ck = { 'https://seller.shopee.com.br/': [{ name: 'SPC_EC', value: 'velho' }, { name: 'SPC_EC', value: 'novo' }, { name: 'SPC_U', value: '9' }] };
  x = montar({ local: { sceKey: 'K' }, cookies: ck, respostas: () => ({ status: 200, corpo: { ok: true, viva: true, confere: true } }) }); r = await x.T.ACOES.shopee('amb');
  assert.ok(r.estado === 'ok' && /VIVA \(2 cookies\)/.test(r.msg), 'sessão viva: ' + JSON.stringify(r));
  assert.ok(/\/amb-checkout-offline\/shopee-sessao-cookies$/.test(x.chamadas[0].url) && JSON.parse(x.chamadas[0].opt.body).cookie === 'SPC_EC=novo; SPC_U=9' && x.chamadas[0].opt.headers['X-Admin-Key'] === 'K', 'a sessão tem que ir pro checkout DA EMPRESA, com a chave SÓ no cabeçalho (2.1.68) e sem cookie repetido: ' + JSON.stringify(x.chamadas[0]));
  x = montar({ local: { sceKey: 'K' }, cookies: ck, respostas: () => ({ status: 200, corpo: { ok: true, viva: false, teste: { motivo: 'expirada' } } }) }); r = await x.T.ACOES.shopee('good');
  assert.ok(r.estado === 'login' && /expirada/.test(r.msg) && /\/good-checkout-offline\//.test(x.chamadas[0].url), 'gravada sem confirmar: pede o login de novo');
  x = montar({ local: { sceKey: 'errada' }, cookies: ck, respostas: () => ({ status: 404, corpo: { error: 'not found' } }) }); r = await x.T.ACOES.shopee('girassol');
  assert.ok(r.estado === 'chave' && /recusou a ADMIN_KEY/.test(r.msg), 'chave errada: diz que é a chave (não "erro" genérico)');
  x = montar({ local: { sceKey: 'K' }, cookies: ck, respostas: () => ({ status: 500, corpo: { ok: false, erro: 'disco cheio' } }) }); r = await x.T.ACOES.shopee('girassol');
  assert.ok(r.estado === 'erro' && /disco cheio/.test(r.msg), 'erro do servidor aparece com o motivo');

  /* ── Cookie Bling ── */
  x = montar({ local: { sceKey: 'K' } }); r = await x.T.ACOES.bling('girassol');
  assert.strictEqual(r.estado, 'info', 'Girassol não tem Cookie Bling');
  r = await x.T.ACOES.bling('amb'); assert.ok(r.estado === 'login' && /bling\.com\.br/.test(r.site), 'sem cookie do Bling: login');
  const cb = { 'https://www.bling.com.br/': [{ name: 'PHPSESSID', value: 'abc' }] };
  /* Codex #845 (2): salvar o cookie não prova a sessão — depois de salvar, o teste DE VERDADE do servidor (/cookie-testar) */
  const blingSrv = (teste) => (url) => (/cookie-testar/.test(url) ? teste : { status: 200, corpo: { ok: true, caracteres: 13, tem_phpsessid: true } });
  x = montar({ local: { tbBlingKey: 'K2' }, cookies: cb, respostas: blingSrv({ status: 200, corpo: { ok: true, viva: true, confere: true } }) }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'ok' && /VIVA/.test(r.msg) && /\/magalu\/nf-full\/cookie\?empresa=amb$/.test(x.chamadas[0].url) && (x.chamadas[0].opt.headers || {})['X-Admin-Key'] === 'K2' && /cookie: PHPSESSID=abc\nuser-agent: UA-teste/.test(JSON.parse(x.chamadas[0].opt.body).texto) && /\/magalu\/nf-full\/cookie-testar\?empresa=amb$/.test(x.chamadas[1].url) && (x.chamadas[1].opt.headers || {})['X-Admin-Key'] === 'K2', 'Bling: salva e TESTA a sessão, com a empresa certa e a chave SÓ no cabeçalho (2.1.68): ' + JSON.stringify(x.chamadas.map((c2) => c2.url)));
  x = montar({ local: { sceKey: 'K' }, cookies: cb, respostas: blingSrv({ status: 502, corpo: { ok: true, viva: false, motivo: 'o Bling mandou pra tela de login' } }) }); r = await x.T.ACOES.bling('good');
  assert.ok(r.estado === 'login' && /recusou a sessão/.test(r.msg) && /tela de login/.test(r.msg), 'sessão que o Bling recusou não pode ficar verde: ' + JSON.stringify(r));
  x = montar({ local: { sceKey: 'K' }, cookies: cb, respostas: blingSrv({ status: 502, corpo: { ok: false, viva: false, erro: 'timeout' } }) }); r = await x.T.ACOES.bling('good');
  assert.ok(r.estado === 'erro' && /não consegui testar/.test(r.msg) && /timeout/.test(r.msg), 'teste que NÃO RODOU não é "sessão ruim" nem "ok": ' + JSON.stringify(r));
  x = montar({ local: { sceKey: 'K' }, cookies: cb, respostas: () => ({ status: 200, corpo: { ok: true, caracteres: 5, tem_phpsessid: false, nomes: ['_ga', 'bling_pref'] } }) }); r = await x.T.ACOES.bling('good');
  /* 2.1.21 (caso real, 19/11): a Toolbox só manda com o PHPSESSID achado — se o servidor diz que não veio, a culpa é do caminho,
     não do login: vermelho dizendo o que chegou lá, sem mandar "entrar de novo" (que não resolvia) */
  assert.ok(r.estado === 'erro' && /PHPSESSID/.test(r.msg) && /_ga, bling_pref/.test(r.msg) && !/entre de novo/.test(r.msg), 'servidor sem a sessão que a Toolbox mandou: erro do caminho, com os nomes que chegaram: ' + JSON.stringify(r));
  /* 2.1.16 (caso real do dono — AMB no Firefox: "cookie salvo, mas sem a sessão" mesmo logado): o navegador não entregou o
     cookie da sessão. NADA é mandado (o cookie bom do servidor não é trocado por um sem sessão) e a tela diz o que veio e
     o que ligar — não manda "entrar de novo", que não resolve */
  x = montar({ local: { sceKey: 'K' }, cookies: { 'https://www.bling.com.br/': [{ name: '_ga', value: '1' }, { name: 'DVSID', value: '2' }] } }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'pendente' && x.chamadas.length === 0 && /não entregou/.test(r.msg) && /_ga, DVSID/.test(r.msg) && /about:addons/.test(r.msg) && /Nada foi enviado/.test(r.msg) && !/=1|=2/.test(r.msg), 'sem o cookie da sessão: nada vai pro servidor e a tela diz o que veio (só os NOMES) e o que ligar: ' + JSON.stringify(r));
  /* o cookie da sessão vale pro DOMÍNIO (bling.com.br): a consulta pelo domínio o acha quando a da página não traz */
  const blingOk = (url) => (/cookie-testar/.test(url) ? { status: 200, corpo: { ok: true, viva: true, confere: true } } : { status: 200, corpo: { ok: true, caracteres: 13, tem_phpsessid: true } });
  x = montar({ local: { sceKey: 'K' }, cookiesPor: (q) => (q.url ? [{ name: '_ga', value: '1' }] : (q.domain === 'bling.com.br' ? [{ name: 'PHPSESSID', value: 'dom' }] : [])), respostas: blingOk }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'ok' && /cookie: _ga=1; PHPSESSID=dom\n/.test(JSON.parse(x.chamadas[0].opt.body).texto), 'o cookie da sessão achado pelo domínio tinha que ir junto: ' + JSON.stringify(r));
  /* o login pode estar em outro "pote" (aba contêiner do Firefox): usa o pote que TEM a sessão */
  x = montar({ local: { sceKey: 'K' }, potes: ['firefox-default', 'firefox-container-2'], cookiesPor: (q) => (q.storeId === 'firefox-container-2' && q.url ? [{ name: 'PHPSESSID', value: 'cont' }] : (q.url ? [{ name: '_ga', value: '1' }] : [])), respostas: blingOk }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'ok' && /cookie: PHPSESSID=cont\n/.test(JSON.parse(x.chamadas[0].opt.body).texto) && x.consultas.some((q) => q.storeId === 'firefox-container-2'), 'tinha que usar o pote que tem a sessão (aba contêiner): ' + JSON.stringify(r));
  assert.ok(x.T.ORIGENS.indexOf('https://*.bling.com.br/*') !== -1 && x.T.ORIGENS.indexOf('https://www.bling.com.br/*') !== -1, 'as permissões pedidas têm que cobrir o domínio inteiro do Bling, não só o www');
  /* Codex #847 (P1): sessão do Bling em DOIS potes (uma da GOOD esquecida no padrão, a da AMB na aba contêiner) — não pega
     "o primeiro": vale o pote da aba do Bling aberta; com dúvida, nada vai */
  const doisPotes = (q) => (q.url && q.storeId === 'firefox-default' ? [{ name: 'PHPSESSID', value: 'GOOD' }] : (q.url && q.storeId === 'firefox-container-2' ? [{ name: 'PHPSESSID', value: 'AMB' }] : []));
  x = montar({ local: { sceKey: 'K' }, potes: ['firefox-default', 'firefox-container-2'], cookiesPor: doisPotes, abasBling: [{ id: 3, cookieStoreId: 'firefox-container-2' }], respostas: blingOk }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'ok' && /cookie: PHPSESSID=AMB\n/.test(JSON.parse(x.chamadas[0].opt.body).texto), 'com duas sessões, tinha que ir a do pote da aba do Bling ABERTA (não a primeira): ' + JSON.stringify(r));
  x = montar({ local: { sceKey: 'K' }, potes: ['firefox-default', 'firefox-container-2'], cookiesPor: doisPotes, abasBling: [], respostas: blingOk }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'pendente' && x.chamadas.length === 0 && /mais de um lugar/.test(r.msg) && /Nada foi enviado/.test(r.msg), 'duas sessões e nenhuma aba pra desempatar: NADA vai (podia ser a conta de outra empresa): ' + JSON.stringify(r));
  x = montar({ local: { sceKey: 'K' }, potes: ['firefox-default', 'firefox-container-2'], cookiesPor: doisPotes, abasBling: [{ id: 3, cookieStoreId: 'firefox-container-2' }, { id: 4, cookieStoreId: 'firefox-default' }], respostas: blingOk }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'pendente' && x.chamadas.length === 0, 'abas do Bling nos dois potes: continua em dúvida, nada vai');
  /* e o teste do servidor diz DE QUEM é a sessão: outra conta = vermelho; sem conseguir conferir = amarelo; só "viva" não basta */
  const blingConta = (confere) => (url) => (/cookie-testar/.test(url) ? { status: 200, corpo: { ok: true, viva: true, confere } } : { status: 200, corpo: { ok: true, caracteres: 13, tem_phpsessid: true } });
  x = montar({ local: { sceKey: 'K' }, cookies: cb, respostas: blingConta(false) }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'erro' && /OUTRA conta/.test(r.msg) && /AMBTotal/.test(r.msg), 'sessão viva de OUTRA conta não pode ficar verde: ' + JSON.stringify(r));
  x = montar({ local: { sceKey: 'K' }, cookies: cb, respostas: blingConta(null) }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'pendente' && /não deu pra confirmar/.test(r.msg), 'sem conseguir conferir a conta: amarelo, não verde: ' + JSON.stringify(r));
  x = montar({ local: { sceKey: 'K' }, cookies: cb, respostas: blingConta(true) }); r = await x.T.ACOES.bling('amb');
  assert.ok(r.estado === 'ok' && /na conta da AMBTotal/.test(r.msg));

  /* ── Respostas Rápidas ── */
  x = montar(); r = await x.T.ACOES.respostas('good'); assert.strictEqual(r.estado, 'chave');
  x = montar({ sync: { apiKey: 'R', apiUrl: 'https://srv/' }, respostas: () => ({ status: 200, corpo: { respostas: [1, 2, 3] } }) }); r = await x.T.ACOES.respostas('good');
  assert.ok(r.estado === 'ok' && /3 respostas para GIMPO/.test(r.msg) && x.chamadas[0].url === 'https://srv/respostas-rapidas/api/respostas?loja=GIMPO' && x.chamadas[0].opt.headers['X-API-Key'] === 'R', 'Respostas: loja da empresa e a chave: ' + JSON.stringify(x.chamadas[0]));
  x = montar({ sync: { apiKey: 'R' }, respostas: () => ({ status: 401, corpo: {} }) }); r = await x.T.ACOES.respostas('amb'); assert.strictEqual(r.estado, 'chave');
  /* Codex #845 (P1): os identificadores de loja são os do SERVIDOR (maiúsculos, os mesmos da tela das Respostas) — e a loja
     que o dono já escolheu naquela tela vale mais que a da empresa */
  assert.strictEqual(JSON.stringify(x.T.LOJA_RESPOSTAS), JSON.stringify({ girassol: 'GIRASSOL', good: 'GIMPO', amb: 'AMBTOTAL' }));
  const srcResp = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'respostas.js'), 'utf8');
  /* 2.1.21: a tela das Respostas e a Central leem a MESMA ficha (tb-empresas.js) — não há mais dois mapas pra acompanhar */
  assert.ok(/for \(const _k of tbEmpresas\(\)\) MAPA_LOJA\[_k\] = tbFicha\(_k\)\.respostas\.loja;/.test(srcResp), 'a tela das Respostas monta o mapa de lojas da ficha, como a Central');
  x = montar({ sync: { apiKey: 'R', loja: 'GIRASSOL' }, respostas: () => ({ status: 200, corpo: { respostas: [] } }) }); await x.T.ACOES.respostas('amb');
  assert.ok(/loja=GIRASSOL$/.test(x.chamadas[0].url), 'a loja salva na tela das Respostas tem que valer');

  /* ── Alerta Frágil ── */
  x = montar({ respFragil: { ok: true, skus: 42 } }); r = await x.T.ACOES.fragil('amb');
  assert.ok(r.estado === 'ok' && /42 SKU/.test(r.msg) && x.st.extension_config.servidorUrl === x.T.HOST && x.msgs[0].type === 'SYNC_AGORA', 'Frágil: instalação nova ganha o servidor padrão e sincroniza');
  x = montar({ local: { extension_config: { servidorUrl: 'https://meu', intervaloMin: 9 } }, respFragil: { ok: false, erro: 'HTTP 502' } }); r = await x.T.ACOES.fragil('amb');
  assert.ok(r.estado === 'erro' && /502/.test(r.msg) && x.st.extension_config.servidorUrl === 'https://meu' && x.st.extension_config.intervaloMin === 9, 'Frágil: não mexe no servidor já configurado e mostra o erro');

  /* ── Madeira Madeira ── */
  x = montar({ local: { syncKey: 'M' } }); r = await x.T.ACOES.mm('amb'); assert.strictEqual(r.estado, 'info', 'AMB não tem Madeira');
  x = montar({ local: { syncKey: 'M' } }); r = await x.T.ACOES.mm('good'); assert.strictEqual(r.estado, 'info', 'a GOOD não tem mais Madeira (23/12/2026)');
  x = montar(); r = await x.T.ACOES.mm('girassol'); assert.strictEqual(r.estado, 'chave');
  x = montar({ local: { syncKey: 'M' } }); r = await x.T.ACOES.mm('girassol'); assert.ok(r.estado === 'abrir' && /madeiramadeira/.test(r.site), 'sem a aba do painel: pede pra abrir');
  const responde = (status) => (m, chrome) => { setTimeout(() => chrome.storage.local.set({ ultimoStatus: { motivo: 'manual', pedidos: ['outro'] } }), 5); setTimeout(() => chrome.storage.local.set({ ultimoStatus: Object.assign({ motivo: 'manual', pedidos: [m.pedido] }, status) }), 20); };
  x = montar({ local: { syncKey: 'M' }, abasMM: [{ id: 7 }], aoPedirMM: responde({ etapa: 'sync', ok: true, lidos: 5, prontos: 4, etiquetas: 2 }) }); r = await x.T.ACOES.mm('girassol', { esperaMs: 500 });
  assert.ok(r.estado === 'ok' && /lidos 5, prontos 4, etiquetas 2/.test(r.msg) && x.tabMsgs[0][0] === 7 && x.tabMsgs[0][1].tipo === 'MM_SYNC_AGORA', 'Madeira: espera o resultado do pedido DELE (o de outro pedido não vale): ' + JSON.stringify(r));
  x = montar({ local: { syncKey: 'M' }, abasMM: [{ id: 7 }], aoPedirMM: responde({ etapa: 'ler_mm', ok: false, status: 401 }) }); r = await x.T.ACOES.mm('girassol', { esperaMs: 500 });
  assert.ok(r.estado === 'login' && /401/.test(r.msg), 'Madeira sem conseguir ler os lotes: login');
  /* Codex #845: etiqueta não entregue NÃO é "tudo certo" (o bg-mm grava ok:true com zpl_falhas) */
  x = montar({ local: { syncKey: 'M' }, abasMM: [{ id: 7 }], aoPedirMM: responde({ etapa: 'sync', ok: true, lidos: 3, prontos: 3, zpl_falhas: [{ batch: 306783, motivo: 'veio vazio', esperando: true }] }) }); r = await x.T.ACOES.mm('girassol', { esperaMs: 500 });
  assert.ok(r.estado === 'pendente' && /1 etiqueta\(s\) ainda não entregue/.test(r.msg) && /306783/.test(r.msg) && /veio vazio/.test(r.msg), 'lote com etiqueta não entregue tinha que aparecer como pendente, com o lote e o motivo: ' + JSON.stringify(r));
  /* Codex #845: a rodada que passa do aviso CONTINUA sendo acompanhada — o resultado de verdade chega pelo `depois` */
  const tardios = [];
  x = montar({ local: { syncKey: 'M' }, abasMM: [{ id: 7 }], aoPedirMM: (m, chrome) => { setTimeout(() => chrome.storage.local.set({ ultimoStatus: { motivo: 'manual', pedidos: [m.pedido], etapa: 'sync', ok: true, lidos: 9, prontos: 9 } }), 150); } });
  r = await x.T.ACOES.mm('girassol', { esperaMs: 40, limiteMs: 2000, depois: (r2) => tardios.push(r2) });
  assert.ok(r.estado === 'pendente' && /ainda sincronizando/.test(r.msg) && tardios.length === 0, 'passou do aviso: pendente (não erro definitivo): ' + JSON.stringify(r));
  await new Promise((s2) => setTimeout(s2, 220));
  assert.ok(tardios.length === 1 && tardios[0].estado === 'ok' && /lidos 9/.test(tardios[0].msg), 'o resultado que chegou depois do aviso tinha que substituir o aviso: ' + JSON.stringify(tardios));
  /* e se nunca terminar: no limite, avisa o que conferir (uma vez) e para de ouvir */
  const fins = [];
  x = montar({ local: { syncKey: 'M' }, abasMM: [{ id: 7 }] }); r = await x.T.ACOES.mm('girassol', { esperaMs: 30, limiteMs: 90, depois: (r2) => fins.push(r2) });
  await new Promise((s2) => setTimeout(s2, 140));
  assert.ok(r.estado === 'pendente' && fins.length === 1 && fins[0].estado === 'erro' && /não terminou/.test(fins[0].msg), 'Madeira que nunca responde: no limite, erro com o que conferir: ' + JSON.stringify(fins));

  /* ── 2.1.33 — A CENTRAL CONFERE CADA CHAVE NO SERVIDOR (o dono: "ali na hora tinha q falar não se a chave funciona, se tá com
     erro não?" … "as outras chaves tb precisam dizer se tão certas … pra cada chave e pra cada loja"). Um servidor de mentira
     com o contrato dos de verdade: cada chave tem a sua pergunta, na rota da EMPRESA, com a chave só no header ── */
  { const CERTAS = { admin: 'ADM-certa', toolbox: 'TBX-certa', mm: 'MM-certa', respostas: 'RR-certa' };
    const servidor = (modo) => (url, opt) => {
      const h = (opt && opt.headers) || {}; const u = new URL(url);
      if (modo === 'fora') return { status: 502, corpo: null };
      if (/\/ml-codigo-coleta$/.test(u.pathname) && (opt.method || 'GET') === 'GET') return h['X-Admin-Key'] === CERTAS.admin ? { status: 200, corpo: { ok: true, estado: {} } } : { status: 404, corpo: { error: 'not found' } };
      if (/\/ml-codigo-coleta$/.test(u.pathname)) {
        if (modo === 'sem-toolbox') return { status: 503, corpo: { ok: false, via: 'sem_chave_no_servidor' } };
        if (h['X-Toolbox-Key'] !== CERTAS.toolbox) return { status: 401, corpo: { ok: false, via: 'chave_errada' } };
        const corpo = JSON.parse(opt.body);
        if (modo === 'antigo') return { status: 400, corpo: { ok: false, via: 'codigo_invalido' } };   /* o servidor de antes da conferência */
        return corpo.conferir === true ? { status: 200, corpo: { ok: true, via: 'chave_conferida' } } : { status: 200, corpo: { ok: true, via: 'enviado' } };
      }
      if (/-mm-etiquetas\/conferir-chave$/.test(u.pathname)) {
        if (h['X-MM-Key'] !== CERTAS.mm) return { status: 401, corpo: { erro: 'chave inválida ou ausente (?k=)' } };
        return modo === 'antigo' ? { status: 404, corpo: { erro: 'rota não encontrada', path: u.pathname } } : { status: 200, corpo: { ok: true } };
      }
      if (u.pathname === '/respostas-rapidas/api/respostas') {
        if (modo === 'sem-respostas') return { status: 401, corpo: { ok: false, erro: 'RESPOSTAS_API_KEY não configurada no servidor' } };
        return h['X-API-Key'] === CERTAS.respostas ? { status: 200, corpo: { ok: true, respostas: [] } } : { status: 401, corpo: { ok: false, erro: 'API key inválida' } };
      }
      return { status: 404, corpo: null };
    };
    const guardadas = (c) => ({ local: Object.assign({ sceKey: c.admin, coleta_key: c.toolbox, syncKey: c.mm }, c.local || {}), sync: Object.assign({ apiKey: c.respostas }, c.sync || {}) });
    /* TUDO CERTO, na Girassol (a que tem as quatro — a GOOD saiu do Madeira Madeira em 23/12/2026): cada chave foi perguntada ao lugar certo, com a chave só no header */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor() }));
    r = await x.T.conferirChaves('girassol');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(r)), { admin: { estado: 'ok', msg: 'confere com a do servidor' }, toolbox: { estado: 'ok', msg: 'confere com a do servidor' }, mm: { estado: 'ok', msg: 'confere com a do servidor' }, respostas: { estado: 'ok', msg: 'confere com a do servidor' } });
    const feitas = x.chamadas.map((c) => (c.opt.method || 'GET') + ' ' + c.url.replace(/\?.*$/, '')).sort();
    assert.deepStrictEqual(feitas, ['GET ' + x.T.HOST + '/girassol-backup-offline/ml-codigo-coleta', 'GET ' + x.T.HOST + '/girassol-mm-etiquetas/conferir-chave', 'GET ' + x.T.HOST + '/respostas-rapidas/api/respostas', 'POST ' + x.T.HOST + '/girassol-backup-offline/ml-codigo-coleta'], 'cada chave, uma pergunta — na rota da empresa desta instalação: ' + JSON.stringify(feitas));
    for (const c of x.chamadas) for (const v of Object.values(CERTAS)) assert.ok(!c.url.includes(v), 'a chave não pode ir na URL: ' + c.url);
    assert.strictEqual(x.chamadas.find((c) => c.opt.method === 'POST').opt.body, '{"conferir":true}', 'a pergunta da TOOLBOX_KEY é só a conferência: sem código (não manda e-mail pro estoque)');
    assert.ok(x.msgs.length === 0 && x.tabMsgs.length === 0, 'conferir as chaves não fala com página nenhuma nem com o fundo');
    /* por EMPRESA: a AMB não tem Madeira (três chaves), e as perguntas vão pro checkout DELA e com a loja DELA nas Respostas */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor() }));
    r = await x.T.conferirChaves('amb');
    assert.deepStrictEqual(JSON.parse(JSON.stringify([Object.keys(r).sort(), x.T.chavesDa('amb'), x.T.chavesDa('girassol'), x.T.chavesDa('nao-existe')])), [['admin', 'respostas', 'toolbox'], ['admin', 'toolbox', 'respostas'], ['admin', 'toolbox', 'mm', 'respostas'], []]);
    assert.ok(x.chamadas.every((c) => !/mm-etiquetas/.test(c.url)) && x.chamadas.some((c) => c.url === x.T.HOST + '/amb-checkout-offline/ml-codigo-coleta') && x.chamadas.some((c) => /loja=AMBTOTAL$/.test(c.url)), 'AMB: sem a pergunta do Madeira, no checkout e na loja dela');
    { const feitasAmb = x.chamadas.map((c) => (c.opt.method || 'GET') + ' ' + c.url).sort();
      assert.deepStrictEqual(feitasAmb, ['GET ' + x.T.HOST + '/amb-checkout-offline/ml-codigo-coleta', 'GET ' + x.T.HOST + '/respostas-rapidas/api/respostas?loja=AMBTOTAL', 'POST ' + x.T.HOST + '/amb-checkout-offline/ml-codigo-coleta'], 'AMB: TODAS as perguntas (a da ADMIN_KEY também) vão pro checkout dela: ' + JSON.stringify(feitasAmb)); }
    /* …a GOOD (23/12/2026: sem Madeira Madeira): três chaves, no checkout DELA e com a loja DELA nas Respostas */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor() }));
    r = await x.T.conferirChaves('good');
    assert.deepStrictEqual(JSON.parse(JSON.stringify([Object.keys(r).sort(), x.T.chavesDa('good')])), [['admin', 'respostas', 'toolbox'], ['admin', 'toolbox', 'respostas']], 'GOOD: sem a chave do Madeira');
    { const feitasGood = x.chamadas.map((c) => (c.opt.method || 'GET') + ' ' + c.url).sort();
      assert.deepStrictEqual(feitasGood, ['GET ' + x.T.HOST + '/good-checkout-offline/ml-codigo-coleta', 'GET ' + x.T.HOST + '/respostas-rapidas/api/respostas?loja=GIMPO', 'POST ' + x.T.HOST + '/good-checkout-offline/ml-codigo-coleta'], 'GOOD: sem a pergunta do Madeira, nas rotas dela: ' + JSON.stringify(feitasGood)); }
    /* …e a Girassol: o checkout dela e o módulo do Madeira DELA (o único que sobrou) */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor() }));
    await x.T.conferirChaves('girassol');
    { const feitasGira = x.chamadas.map((c) => (c.opt.method || 'GET') + ' ' + c.url.replace(/\?.*$/, '')).sort();
      assert.deepStrictEqual(feitasGira, ['GET ' + x.T.HOST + '/girassol-backup-offline/ml-codigo-coleta', 'GET ' + x.T.HOST + '/girassol-mm-etiquetas/conferir-chave', 'GET ' + x.T.HOST + '/respostas-rapidas/api/respostas', 'POST ' + x.T.HOST + '/girassol-backup-offline/ml-codigo-coleta'], 'Girassol: tudo nas rotas dela: ' + JSON.stringify(feitasGira)); }
    assert.deepStrictEqual(JSON.parse(JSON.stringify(await montar().T.conferirChaves('nao-existe'))), {}, 'sem empresa não há o que conferir');
    /* CADA CHAVE ERRADA, uma de cada vez: só ELA sai recusada, dizendo de onde copiar — e as outras continuam certas */
    for (const [id, onde] of [['admin', /ADMIN_KEY \(Render → mover-pedidos → Environment\)/], ['toolbox', /TOOLBOX_KEY \(Render → mover-pedidos → Environment\)/], ['mm', /GIRASSOL_MM_SYNC_KEY \(Render → mover-pedidos → Environment\)/], ['respostas', /RESPOSTAS_API_KEY \(Render → mover-pedidos → Environment\)/]]) {
      x = montar(Object.assign(guardadas(Object.assign({}, CERTAS, { [id]: 'ERRADA-' + id })), { respostas: servidor() }));
      r = await x.T.conferirChaves('girassol');
      assert.deepStrictEqual(Object.keys(r).filter((k) => r[k].estado !== 'ok'), [id], 'só a chave errada (' + id + ') pode sair diferente de ok: ' + JSON.stringify(r));
      assert.ok(r[id].estado === 'recusada' && /o servidor RECUSOU esta chave: copie o valor de /.test(r[id].msg) && onde.test(r[id].msg) && !r[id].msg.includes('ERRADA-'), id + ': ' + r[id].msg);
    }
    assert.ok(/GIRASSOL_MM_SYNC_KEY/.test((await montar(Object.assign(guardadas(Object.assign({}, CERTAS, { mm: 'x' })), { respostas: servidor() })).T.conferirChaves('girassol')).mm.msg), 'o nome da variável do Madeira é o da empresa');
    /* a mesma chave de admin em dois campos (o que acontece quando se cola a chave errada no lugar errado): cada campo responde por si */
    x = montar(Object.assign(guardadas(Object.assign({}, CERTAS, { toolbox: CERTAS.admin })), { respostas: servidor() }));
    r = await x.T.conferirChaves('girassol'); assert.deepStrictEqual([r.admin.estado, r.toolbox.estado], ['ok', 'recusada'], 'a ADMIN_KEY colada no campo da TOOLBOX_KEY é recusada');
    /* campo vazio (e só com espaço): "falta preencher", sem pergunta nenhuma pra ele */
    x = montar(Object.assign(guardadas(Object.assign({}, CERTAS, { toolbox: '', mm: '   ' })), { respostas: servidor() }));
    r = await x.T.conferirChaves('girassol');
    assert.ok(r.toolbox.estado === 'vazia' && r.mm.estado === 'vazia' && r.admin.estado === 'ok' && x.chamadas.length === 2, 'vazia não é perguntada: ' + JSON.stringify(r));
    /* SERVIDOR FORA, resposta torta, rede caída: "não deu pra conferir" — nunca "recusada" (ninguém troca chave por causa de um deploy) */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor('fora') }));
    r = await x.T.conferirChaves('girassol');
    assert.ok(Object.keys(r).length === 4 && Object.values(r).every((c) => c.estado === 'nao_sei' && /não deu pra conferir agora \(o servidor respondeu 502\)/.test(c.msg)), JSON.stringify(r));
    { const ctxFora = montar(Object.assign(guardadas(CERTAS), { respostas: () => { throw new Error('Failed to fetch'); } }));
      r = await ctxFora.T.conferirChaves('girassol');
      assert.ok(Object.values(r).every((c) => c.estado === 'nao_sei' && /sem resposta do servidor/.test(c.msg)), 'rede caída: ' + JSON.stringify(r)); }
    /* a resposta 200 que não é a da conferência (um proxy, uma página) não vale como "confere" pra TOOLBOX_KEY nem pro Madeira */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: () => ({ status: 200, corpo: { qualquer: 1 } }) }));
    r = await x.T.conferirChaves('girassol'); assert.deepStrictEqual([r.toolbox.estado, r.mm.estado], ['nao_sei', 'nao_sei']);
    /* o SERVIDOR DE ANTES (sem as rotas de conferência): a TOOLBOX_KEY certa volta "código inválido" e a do Madeira, "rota não encontrada" — as duas DEPOIS de aceitar a chave */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor('antigo') }));
    r = await x.T.conferirChaves('girassol'); assert.deepStrictEqual([r.toolbox.estado, r.mm.estado], ['ok', 'ok'], 'com o servidor de antes: ' + JSON.stringify(r));
    x = montar(Object.assign(guardadas(Object.assign({}, CERTAS, { toolbox: 'x', mm: 'y' })), { respostas: servidor('antigo') }));
    r = await x.T.conferirChaves('girassol'); assert.deepStrictEqual([r.toolbox.estado, r.mm.estado], ['recusada', 'recusada']);
    /* um 400 que NÃO é o "código inválido" do servidor de antes (corpo ilegível, outra recusa) não prova que a chave foi aceita */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: (url, opt) => ((opt.method || 'GET') === 'POST' ? { status: 400, corpo: { ok: false, via: 'outra_coisa' } } : servidor()(url, opt)) }));
    r = await x.T.conferirChaves('girassol'); assert.deepStrictEqual([r.toolbox.estado, r.admin.estado], ['nao_sei', 'ok'], JSON.stringify(r.toolbox));
    /* o servidor SEM a variável: não é a chave do navegador que está errada — diz o que criar */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor('sem-toolbox') }));
    r = await x.T.conferirChaves('girassol'); assert.ok(r.toolbox.estado === 'nao_sei' && /o servidor está SEM a TOOLBOX_KEY/.test(r.toolbox.msg), r.toolbox.msg);
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor('sem-respostas') }));
    r = await x.T.conferirChaves('girassol'); assert.ok(r.respostas.estado === 'nao_sei' && /o servidor está SEM a RESPOSTAS_API_KEY/.test(r.respostas.msg), r.respostas.msg);
    /* o checkout da empresa FORA DO AR no servidor (404 COM `path`, o de "rota que não existe em módulo nenhum"): não é chave
       recusada — a chave certa não vira "copie de novo"; o 404 SEM `path` (a rota de admin escondida de quem erra) é recusa */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: (url) => ({ status: 404, corpo: { error: 'not found', path: new URL(url).pathname } }) }));
    r = await x.T.conferirChaves('girassol');
    assert.ok(r.admin.estado === 'nao_sei' && /checkout da Magazine Girassol/.test(r.admin.msg) && !/RECUSOU/.test(r.admin.msg), JSON.stringify(r.admin));
    assert.deepStrictEqual([r.toolbox.estado, r.mm.estado, r.respostas.estado], ['nao_sei', 'nao_sei', 'nao_sei'], 'módulo fora do ar não acusa chave nenhuma: ' + JSON.stringify(r));
    x = montar(Object.assign(guardadas(CERTAS), { respostas: () => ({ status: 404, corpo: { error: 'not found' } }) }));
    assert.strictEqual((await x.T.conferirChaves('good', ['admin'])).admin.estado, 'recusada');
    /* cada módulo é conferido no servidor pra onde ELE manda: a coleta e o Madeira seguem o endereço guardado; as Respostas, o delas */
    x = montar(Object.assign(guardadas(Object.assign({}, CERTAS, { local: { renderBase: 'https://outro.example/' }, sync: { apiUrl: 'https://respostas.example/', loja: 'GIMPO' } })), { respostas: servidor() }));   /* a loja GUARDADA (diferente da da ficha da Girassol) é a que vai na pergunta */
    await x.T.conferirChaves('girassol');
    assert.deepStrictEqual(x.chamadas.map((c) => c.url).sort(), ['https://outro.example/girassol-backup-offline/ml-codigo-coleta', 'https://outro.example/girassol-mm-etiquetas/conferir-chave', 'https://respostas.example/respostas-rapidas/api/respostas?loja=GIMPO', x.T.HOST + '/girassol-backup-offline/ml-codigo-coleta'].sort());
    /* SEM A PERMISSÃO DE SITE (no Firefox ela nasce desligada) a pergunta nem sai: não é chave recusada nem servidor fora — diz
       o que falta, não pede a permissão por conta (o pedido é do clique) e não chama o servidor */
    x = montar(Object.assign(guardadas(Object.assign({}, CERTAS, { toolbox: 'errada' })), { respostas: servidor() }));
    { let pedidas = 0, consultadas = null; x.chrome.permissions.contains = async (q) => { consultadas = q.origins; return false; }; x.chrome.permissions.request = async () => { pedidas++; return true; };
      r = await x.T.conferirChaves('girassol');
      assert.ok(Object.keys(r).length === 4 && Object.keys(r).every((id) => r[id].estado === 'nao_sei' && /permissão de acessar o servidor/.test(r[id].msg)) && x.chamadas.length === 0 && pedidas === 0 && String(consultadas) === x.T.HOST + '/*', 'sem permissão: ' + JSON.stringify([r, x.chamadas.length, pedidas, consultadas]));
      assert.strictEqual((await x.T.ACOES.coleta('good')).estado, 'erro', 'e o módulo da coleta não fica verde sem ter conferido'); }
    /* só uma (o módulo do código da coleta usa a da Toolbox) */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor() }));
    r = await x.T.conferirChaves('good', ['toolbox']); assert.ok(Object.keys(r).join() === 'toolbox' && x.chamadas.length === 1);

    /* ── o módulo do CÓDIGO DA COLETA: a chave conferida no servidor (antes: "chave salva", verde com a chave errada); não reenvia ── */
    x = montar(); r = await x.T.ACOES.coleta('amb'); assert.ok(r.estado === 'chave' && x.chamadas.length === 0, 'sem a chave: falta a chave, sem pergunta');
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor() })); x.st.coleta_ok = { empresa: 'good', dia: '2026-11-10' };
    r = await x.T.ACOES.coleta('amb');
    assert.ok(r.estado === 'ok' && /^chave conferida no servidor · último código entregue: nenhum ainda/.test(r.msg) && x.msgs.length === 0 && x.chamadas.length === 1 && x.chamadas[0].opt.body === '{"conferir":true}', 'coleta: o "já entregue" de OUTRA empresa não conta — e nada é reenviado: ' + JSON.stringify(r));
    r = await x.T.ACOES.coleta('good'); assert.ok(r.estado === 'ok' && /10\/11\/2026/.test(r.msg));
    /* a chave RECUSADA (o caso do dono): amarelo de chave, dizendo que o código NÃO está chegando e de onde copiar */
    x = montar(Object.assign(guardadas(Object.assign({}, CERTAS, { toolbox: 'a-antiga' })), { respostas: servidor() })); x.st.coleta_ok = { empresa: 'amb', dia: '2026-12-17' };
    r = await x.T.ACOES.coleta('amb');
    assert.ok(r.estado === 'chave' && /RECUSADA pelo servidor — o código da coleta NÃO está chegando ao estoque/.test(r.msg) && /TOOLBOX_KEY \(Render → mover-pedidos → Environment\)/.test(r.msg) && /último código entregue: 17\/12\/2026/.test(r.msg), r.msg);
    /* servidor fora: erro dizendo que não conferiu (não "chave salva") */
    x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor('fora') })); r = await x.T.ACOES.coleta('amb');
    assert.ok(r.estado === 'erro' && /^TOOLBOX_KEY: não deu pra conferir agora/.test(r.msg), r.msg);
    /* a chave certa, mas a última tentativa do fundo NÃO saiu (o e-mail falhou): fica dito, com o motivo que a Central escondia */
    for (const via of ['falha_envio', 'sem_destino', 'email_nao_configurado', 'rede', 'resposta_ilegivel']) {
      x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor() })); x.st.coleta_status = { ok: false, via, msg: 'motivo-' + via, quando: 1, empresa: 'amb' };
      r = await x.T.ACOES.coleta('amb'); assert.ok(r.estado === 'erro' && r.msg.includes('a chave confere, mas a última tentativa de mandar o código (31/12 às 21:00) NÃO saiu: motivo-' + via), via + ': ' + r.msg);
    }
    /* 2.1.49 (27/12): quem sabe se o código foi é o SERVIDOR (o e-mail que não saiu fica na fila de lá) — o caso: "o servidor não respondeu (acordando?)", sem dia, com o e-mail fora do ar */
    {
      const srv = (entrega) => () => ({ status: 200, corpo: { ok: true, via: 'chave_conferida', entrega } }), quando = Date.parse('2026-12-28T13:00:00Z');
      const vai = async (entrega, st) => { x = montar(Object.assign(guardadas(CERTAS), { respostas: srv(entrega) })); Object.assign(x.st, st || {}); return x.T.ACOES.coleta('amb'); };
      const falhou = { coleta_status: { ok: false, via: 'rede', msg: 'o servidor não respondeu em 60 s', quando, empresa: 'amb' } };
      r = await vai({ hoje: '2026-12-28', ultimo_dia: '2026-12-23', esperando: { proxima_em: '2026-12-28T13:05:00.000Z', erro: 'o servidor de e-mail não atendeu' } }, falhou);
      assert.ok(r.estado === 'pendente' && /chegou ao servidor, mas o e-mail pro estoque não saiu: o servidor de e-mail não atendeu · ele tenta de novo sozinho às 10:05 · enquanto isso o código aparece no checkout · último código entregue: 23\/12\/2026$/.test(r.msg), r.msg);
      r = await vai({ esperando: { proxima_em: null, erro: 'senha recusada' } }); assert.ok(r.estado === 'erro' && /senha recusada · isso não passa sozinho: tem que acertar no Render/.test(r.msg) && /nenhum ainda$/.test(r.msg), r.msg);
      /* este navegador lembra de uma falha, mas um e-mail saiu DEPOIS dela: não fica vermelho */
      for (const [dia, em] of [['2026-12-28', '2026-12-28T13:00:05.000Z'], ['2026-12-29', null]]) { r = await vai({ ultimo_dia: dia, ultima_em: em, esperando: null }, falhou); assert.ok(r.estado === 'ok' && r.msg.includes(dia.split('-').reverse().join('/')), r.msg); }
      /* o que saiu MAIS CEDO no mesmo dia não resolve a falha de depois (o "Mandar agora" que caiu na rede) — Codex #2144 */
      for (const em of ['2026-12-28T12:59:00.000Z', null]) { r = await vai({ ultimo_dia: '2026-12-28', ultima_em: em, esperando: null }, falhou); assert.ok(r.estado === 'erro' && /NÃO saiu/.test(r.msg) && /28\/12\/2026/.test(r.msg), r.msg); }
      r = await vai({ ultimo_dia: '2026-12-27', esperando: null }, falhou); assert.ok(r.estado === 'erro' && /\(28\/12 às 10:00\) NÃO saiu/.test(r.msg) && /27\/12\/2026/.test(r.msg), r.msg);
      /* o dia mais novo entre o que o servidor e este navegador sabem */
      r = await vai({ ultimo_dia: '2026-12-20', esperando: null }, { coleta_ok: { empresa: 'amb', dia: '2026-12-22' } }); assert.ok(r.estado === 'ok' && /22\/12\/2026/.test(r.msg), r.msg);
      r = await vai('torto'); assert.strictEqual(r.estado, 'ok');
    }
    /* Codex #1416 (3): a falha é DA EMPRESA do envio — a da empresa de antes (a instalação trocou de empresa) e a tentativa sem
       dono (gravada pela versão anterior) não pintam o módulo desta */
    for (const dona of ['good', undefined, '']) {
      x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor() })); x.st.coleta_status = Object.assign({ ok: false, via: 'sem_destino', msg: 'configure GOOD_EMAIL_CODIGO_COLETA', quando: 1 }, dona === undefined ? {} : { empresa: dona });
      r = await x.T.ACOES.coleta('amb'); assert.ok(r.estado === 'ok' && !/GOOD_EMAIL/.test(r.msg), 'falha de ' + JSON.stringify(dona) + ' não é da AMB: ' + JSON.stringify(r));
    }
    /* …e o que NÃO é falha de entrega (a chave errada de ANTES de consertar, a página velha, o já entregue) não deixa vermelho */
    for (const st of [{ ok: false, via: 'chave_errada', msg: 'a chave não confere' }, { ok: false, via: 'pagina_de_outro_dia', msg: 'recarregue' }, { ok: true, via: 'enviado', msg: 'foi' }, { ok: false, via: 'codigo_de_outro_dia', msg: 'velho' }]) {
      x = montar(Object.assign(guardadas(CERTAS), { respostas: servidor() })); x.st.coleta_status = st;
      assert.strictEqual((await x.T.ACOES.coleta('amb')).estado, 'ok', st.via);
    }
  }

  /* ── atualizar tudo ── */
  const passos = [];
  const falsas = { shopee: async () => ({ estado: 'ok', msg: 'a' }), bling: async () => { throw new Error('quebrou'); }, respostas: async () => ({ estado: 'chave', msg: 'c' }), fragil: async () => null, situacao: async () => ({ estado: 'ok', msg: 's' }), coleta: async () => ({ estado: 'info', msg: 'e' }) };
  let ganchoColeta = null; falsas.coleta = async (emp, opc) => { ganchoColeta = opc && opc.depois; return { estado: 'info', msg: 'e' }; };
  x = montar(); const saida = await x.T.atualizarTudo('amb', (id, e, tardio) => passos.push(id + ':' + e.estado + (tardio ? ':tardio' : '')), falsas);
  assert.strictEqual(saida.map((s) => s.id + ':' + s.estado).join(), 'shopee:ok,bling:erro,respostas:chave,fragil:erro,situacao:ok,coleta:info', 'uma ação que quebra (ou não responde) não derruba as outras: ' + JSON.stringify(saida));
  assert.strictEqual(passos.join(), 'shopee:rodando,shopee:ok,bling:rodando,bling:erro,respostas:rodando,respostas:chave,fragil:rodando,fragil:erro,situacao:rodando,situacao:ok,coleta:rodando,coleta:info', 'a tela é avisada antes e depois de cada módulo, na ordem');

  /* o resultado tardio de um módulo (o Madeira) chega à tela pelo mesmo caminho */
  assert.strictEqual(typeof ganchoColeta, 'function', 'o "atualizar tudo" tem que entregar à ação o gancho do resultado tardio');
  ganchoColeta({ estado: 'ok', msg: 'chegou depois' }); assert.strictEqual(passos[passos.length - 1], 'coleta:ok:tardio');
  assert.strictEqual(x.T.ITENS.filter((i) => i.sessao).map((i) => i.id).join(), 'shopee,bling,mm', 'quem manda a SESSÃO do navegador tem que estar marcado (pede a confirmação da conta)');

  /* ── as chaves num lugar só ── */
  x = montar({ sync: { apiUrl: 'https://ja-tinha' } }); await x.T.gravarChaves({ admin: ' ADM ', toolbox: 'TB', mm: 'MM', respostas: 'RR' }, 'amb');
  assert.ok(x.st.sceKey === 'ADM' && x.st.tbBlingKey === 'ADM' && x.st.coleta_key === 'TB' && x.st.syncKey === 'MM' && x.sy.apiKey === 'RR' && x.sy.apiUrl === 'https://ja-tinha' && x.sy.loja === 'AMBTOTAL', 'cada módulo tem que continuar achando a chave DELE: ' + JSON.stringify([x.st, x.sy]));
  x = montar(); await x.T.gravarChaves({ respostas: 'RR' }, 'good'); assert.ok(x.sy.apiUrl === x.T.HOST && x.sy.loja === 'GIMPO', 'Respostas em instalação nova: servidor padrão e a loja da empresa');
  x = montar({ sync: { loja: 'GIRASSOL' } }); await x.T.gravarChaves({ respostas: 'RR' }, 'amb'); assert.strictEqual(x.sy.loja, 'GIRASSOL', 'salvar as chaves não pode trocar a loja que já estava escolhida');
  const c = await montar({ local: { tbBlingKey: 'B', coleta_key: 'T' } }).T.lerChaves(); assert.ok(c.admin === 'B' && c.toolbox === 'T', 'a Central mostra a chave que algum módulo já tinha');

  /* ── sem automação, e a Central no menu ── */
  assert.ok(!/tabs\.create|\.click\(|alarms\./.test(SRC), 'a peça de ações não pode abrir aba, clicar nem agendar nada');
  const central = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'central.js'), 'utf8');
  assert.ok((central.match(/confirm\(/g) || []).length === 2 && /Os sites abertos neste navegador[^']*estão logados nas contas da /.test(central), 'a Central tem UMA pergunta de quem são as contas logadas (usada no "tudo" e no "só este" de sessão) — e outra só na troca de empresa');

  /* ── a TELA de verdade, num DOM de mentira (Codex #845): enquanto roda, o botão único e os "só este" ficam travados —
     redesenhar a lista não reabilita nada, e um segundo clique não abre outra rodada; e o "só este" de quem manda
     sessão pergunta de quem é a conta ── */
  { const els = {}; const el = (id) => (els[id] = els[id] || { id, value: '', textContent: '', innerHTML: '', disabled: false, style: {}, dataset: {}, _ev: {}, addEventListener(t2, f) { this._ev[t2] = f; } });
    let ouvEmp = null, soltar = null, chamadasShopee = 0, perguntas = 0, respostaConfirm = true;
    let conferidas = 0, respChaves = { admin: { estado: 'ok', msg: 'confere com a do servidor' }, toolbox: { estado: 'ok', msg: 'confere com a do servidor' }, respostas: { estado: 'ok', msg: 'confere com a do servidor' } };
    const Tfake = Object.assign({}, x.T, { lerChaves: async () => ({ admin: 'K', toolbox: '', mm: '', respostas: '' }), gravarChaves: async () => { ordemSalvar.push('gravar'); }, conferirChaves: async (emp) => { conferidas++; ordemSalvar.push('conferir:' + emp); return typeof respChaves === 'function' ? respChaves() : respChaves; },
      ACOES: Object.assign({}, x.T.ACOES, { shopee: async () => { chamadasShopee++; await new Promise((ok) => { soltar = ok; }); return { estado: 'ok', msg: 'viva' }; }, bling: async () => ({ estado: 'ok', msg: 'b' }), respostas: async () => ({ estado: 'ok', msg: 'r' }), fragil: async () => ({ estado: 'ok', msg: 'f' }), situacao: async () => ({ estado: 'ok', msg: 's' }), coleta: async () => ({ estado: 'info', msg: 'c' }) }) });
    Tfake.atualizarTudo = (emp, aoAndar) => x.T.atualizarTudo(emp, aoAndar, Tfake.ACOES);
    const ordemClique = [], ordemSalvar = []; let origensPedidas = null;
    const ctxTela = vm.createContext({ self: { tbAcoes: Tfake }, document: { getElementById: el, querySelectorAll: () => [], createElement: () => ({ appendChild() {} }) }, confirm: () => { perguntas++; return respostaConfirm; }, setTimeout, console, Object, String, Promise,
      chrome: { runtime: { getManifest: () => ({ version: '9' }) }, permissions: { request: (q) => { ordemClique.push('permissoes'); origensPedidas = q.origins; return Promise.resolve(true); } }, storage: { local: { get: async () => ({ tb_empresa: 'amb' }), set: async () => {}, remove: async () => {} } }, tabs: { create: () => {} } } });
    ctxTela.chrome.storage.onChanged = { addListener: (f) => { ouvEmp = f; } };
    el('emp').appendChild = () => {};   /* 2.1.20: a Central preenche o <select> da empresa a partir da ficha */
    vm.runInContext(FICHA, ctxTela);
    vm.runInContext(central, ctxTela);
    await new Promise((s2) => setTimeout(s2, 30));
    assert.strictEqual(els.tudo.disabled, false, 'com a empresa escolhida o botão único começa liberado');
    /* 2.1.16: as permissões de site são pedidas NO CLIQUE — antes da pergunta e de qualquer espera (o Firefox só aceita no gesto) */
    const confirmDeAntes = ctxTela.confirm; ctxTela.confirm = () => { ordemClique.push('pergunta'); return confirmDeAntes(); };
    els.tudo._ev.click();
    assert.ok(ordemClique.join() === 'permissoes' && origensPedidas && origensPedidas.indexOf('https://*.bling.com.br/*') !== -1, 'o pedido de permissão tem que sair no MESMO instante do clique, antes de tudo: ' + JSON.stringify(ordemClique));
    await new Promise((s2) => setTimeout(s2, 30));
    assert.strictEqual(ordemClique.join(), 'permissoes,pergunta', 'a pergunta da conta vem depois do pedido de permissão');
    ctxTela.confirm = confirmDeAntes;
    assert.ok(els.tudo.disabled === true && els.emp.disabled === true && /<button class="sec so" data-id="shopee" disabled>/.test(els.itens.innerHTML) && perguntas === 1, 'DURANTE a rodada o botão único, a empresa e os "só este" têm que ficar travados (redesenhar não reabilita): ' + JSON.stringify([els.tudo.disabled, els.emp.disabled, perguntas]));
    els.tudo._ev.click(); await new Promise((s2) => setTimeout(s2, 20));
    assert.ok(chamadasShopee === 1 && perguntas === 1, 'um segundo clique no meio não pode abrir outra rodada');
    soltar(); await new Promise((s2) => setTimeout(s2, 40));
    assert.ok(els.tudo.disabled === false && /tudo certo: 6 módulos conferidos e as chaves conferem com o servidor/.test(els.resumo.innerHTML), 'no fim libera e resume: ' + els.resumo.innerHTML);
    /* 2.1.33: o "atualizar e validar tudo" SALVA e CONFERE as chaves antes dos módulos — e o resultado fica embaixo de cada campo */
    assert.ok(conferidas === 1 && ordemSalvar.join() === 'gravar,conferir:amb', 'as chaves são gravadas e conferidas (pela empresa da instalação) antes dos módulos: ' + ordemSalvar);
    assert.deepStrictEqual([els.st_admin.textContent, els.st_admin.className, els.st_toolbox.className, els.st_respostas.className, els.st_mm.textContent, els.k_admin.className], ['✅ confere com a do servidor', 'kst ok', 'kst ok', 'kst ok', '', '']);
    /* SALVAR: grava e confere NA HORA (o pedido do dono) — a permissão é pedida no clique; a chave recusada fica vermelha embaixo
       do campo DELA, com de onde copiar, e o resumo diz qual */
    respChaves = { admin: { estado: 'ok', msg: 'confere com a do servidor' }, toolbox: { estado: 'recusada', msg: 'o servidor RECUSOU esta chave: copie o valor de TOOLBOX_KEY (Render → mover-pedidos → Environment) e cole aqui' }, respostas: { estado: 'nao_sei', msg: 'não deu pra conferir agora (sem resposta do servidor) — clique de novo em instantes' } };
    ordemClique.length = 0; ordemSalvar.length = 0;
    els.salvar._ev.click();
    assert.strictEqual(ordemClique.join(), 'permissoes', 'o Salvar pede a permissão no mesmo instante do clique');
    assert.ok(els.salvar.disabled === true && els.tudo.disabled === true, 'enquanto confere, os botões ficam travados');
    await new Promise((s2) => setTimeout(s2, 40));
    assert.ok(ordemSalvar.join() === 'gravar,conferir:amb' && els.salvar.disabled === false && perguntas === 1, 'Salvar = gravar + conferir, sem perguntar de quem é a conta (não manda sessão): ' + ordemSalvar);
    assert.deepStrictEqual([els.st_toolbox.className, els.k_toolbox.className, els.st_admin.className, els.k_admin.className, els.st_respostas.className], ['kst recusada', 'recusada', 'kst ok', '', 'kst nao_sei']);
    assert.ok(/^❌ o servidor RECUSOU esta chave: copie o valor de TOOLBOX_KEY/.test(els.st_toolbox.textContent) && /^⚠️ não deu pra conferir agora/.test(els.st_respostas.textContent) && els.salvo.textContent === 'chave recusada pelo servidor — veja acima');
    assert.ok(/❌ chave RECUSADA pelo servidor: TOOLBOX_KEY — /.test(els.resumo.innerHTML) && /não deu pra conferir agora: Respostas Rápidas/.test(els.resumo.innerHTML) && !/tudo certo/.test(els.resumo.innerHTML) && /há chave pra acertar/.test(els.resumo.innerHTML), 'com chave recusada não existe "tudo certo": ' + els.resumo.innerHTML);
    /* mexeu no campo: o resultado que estava embaixo já não vale pro que está escrito — fica "mudou, ainda não conferida"
       (Codex #1416: não some da conta); o dos outros fica */
    els.k_toolbox._ev.input();
    assert.deepStrictEqual([els.st_toolbox.textContent, els.st_toolbox.className, els.k_toolbox.className, els.st_admin.textContent], ['⚠️ mudou e ainda não foi conferida — clique em "Salvar e conferir as chaves"', 'kst mudou', '', '✅ confere com a do servidor']);
    assert.ok(/chave alterada e ainda NÃO conferida: TOOLBOX_KEY/.test(els.resumo.innerHTML) && !/RECUSADA pelo servidor: TOOLBOX_KEY/.test(els.resumo.innerHTML), 'o resumo acompanha na hora: ' + els.resumo.innerHTML);
    /* a conferência que não volta (quebrou): cada chave fica "não deu pra conferir" — nunca certa por falta de resposta */
    respChaves = () => { throw new Error('quebrou'); };
    els.salvar._ev.click(); await new Promise((s2) => setTimeout(s2, 40));
    assert.ok(['admin', 'toolbox', 'respostas'].every((id) => els['st_' + id].className === 'kst nao_sei') && els.salvo.textContent === 'não consegui conferir as chaves agora' && !/tudo certo/.test(els.resumo.innerHTML), els.resumo.innerHTML);
    /* consertou: tudo certo de novo */
    respChaves = { admin: { estado: 'ok', msg: 'confere com a do servidor' }, toolbox: { estado: 'ok', msg: 'confere com a do servidor' }, respostas: { estado: 'ok', msg: 'confere com a do servidor' } };
    els.salvar._ev.click(); await new Promise((s2) => setTimeout(s2, 40));
    assert.ok(els.salvo.textContent === 'chaves salvas e conferidas ✔' && /tudo certo: 6 módulos conferidos e as chaves conferem com o servidor/.test(els.resumo.innerHTML), els.resumo.innerHTML);
    /* Codex #1416 (2): depois de tudo certo, MEXER numa chave tira o "tudo certo" na hora — e o "só este" (que grava a chave
       nova sem conferir) NÃO devolve o "as chaves conferem": a chave mexida segue "alterada e ainda não conferida" */
    els.k_admin._ev.input();
    assert.ok(!/tudo certo|chaves conferem/.test(els.resumo.innerHTML) && /chave alterada e ainda NÃO conferida: ADMIN_KEY/.test(els.resumo.innerHTML) && /há chave pra acertar/.test(els.resumo.innerHTML), 'mexeu na chave: ' + els.resumo.innerHTML);
    { const conf0 = conferidas; vm.runInContext("rodarUm('fragil')", ctxTela); await new Promise((s2) => setTimeout(s2, 30));
      assert.ok(conferidas === conf0 && !/tudo certo|chaves conferem/.test(els.resumo.innerHTML) && /chave alterada e ainda NÃO conferida: ADMIN_KEY/.test(els.resumo.innerHTML) && els.st_admin.className === 'kst mudou', 'o "só este" não confere as chaves — e não pode dizer que conferem: ' + els.resumo.innerHTML); }
    /* Codex #1416 (1): mexer num campo COM A CONFERÊNCIA EM ANDAMENTO — o resultado que chega era do valor de antes: aquele campo
       fica "mudou" (nunca "confere"), os outros recebem o resultado, e não há "salvas e conferidas" */
    { let soltarC = null; respChaves = () => new Promise((ok) => { soltarC = ok; });
      els.salvar._ev.click(); await new Promise((s2) => setTimeout(s2, 20));
      assert.strictEqual(typeof soltarC, 'function', 'a conferência tinha que estar em andamento');
      els.k_toolbox._ev.input();
      soltarC({ admin: { estado: 'ok', msg: 'confere com a do servidor' }, toolbox: { estado: 'ok', msg: 'confere com a do servidor' }, respostas: { estado: 'ok', msg: 'confere com a do servidor' } }); await new Promise((s2) => setTimeout(s2, 40));
      assert.deepStrictEqual([els.st_admin.className, els.st_toolbox.className, els.st_respostas.className, els.salvo.textContent], ['kst ok', 'kst mudou', 'kst ok', 'chaves salvas — veja acima o que falta'], 'campo mexido no meio da conferência');
      assert.ok(!/tudo certo|chaves conferem/.test(els.resumo.innerHTML) && /ainda NÃO conferida: TOOLBOX_KEY/.test(els.resumo.innerHTML), els.resumo.innerHTML); }
    /* a conferência que volta SEM uma das chaves da empresa: a que faltou fica "não deu pra conferir" — nunca certa por omissão */
    respChaves = { admin: { estado: 'ok', msg: 'confere com a do servidor' }, toolbox: { estado: 'ok', msg: 'confere com a do servidor' } };
    els.salvar._ev.click(); await new Promise((s2) => setTimeout(s2, 40));
    assert.ok(els.st_respostas.className === 'kst nao_sei' && els.st_toolbox.className === 'kst ok' && els.salvo.textContent !== 'chaves salvas e conferidas ✔' && /não deu pra conferir agora: Respostas Rápidas/.test(els.resumo.innerHTML) && !/tudo certo|chaves conferem/.test(els.resumo.innerHTML), els.salvo.textContent + ' | ' + els.resumo.innerHTML);
    /* tudo conferido de novo */
    respChaves = { admin: { estado: 'ok', msg: 'confere com a do servidor' }, toolbox: { estado: 'ok', msg: 'confere com a do servidor' }, respostas: { estado: 'ok', msg: 'confere com a do servidor' } };
    els.salvar._ev.click(); await new Promise((s2) => setTimeout(s2, 40));
    assert.ok(els.salvo.textContent === 'chaves salvas e conferidas ✔' && /tudo certo: 6 módulos conferidos e as chaves conferem com o servidor/.test(els.resumo.innerHTML), els.resumo.innerHTML);
    /* "só este" de sessão: pergunta a conta; se a resposta é não, nada vai */
    respostaConfirm = false; const antes = chamadasShopee;
    vm.runInContext("rodarUm('shopee')", ctxTela); await new Promise((s2) => setTimeout(s2, 20));
    assert.ok(perguntas === 2 && chamadasShopee === antes, 'o "só este" da Sessão Shopee tem que perguntar de quem é a conta — e não mandar se a resposta for não');
    vm.runInContext("rodarUm('fragil')", ctxTela); await new Promise((s2) => setTimeout(s2, 20));
    assert.strictEqual(perguntas, 2, 'módulo que não manda sessão (Frágil) não pergunta nada');
    /* Codex #845 (2) e (3): o Madeira que passa do aviso CONTINUA rodando lá no site. Enquanto isso: a EMPRESA NÃO MUDA (o
       fundo lê a empresa só na hora de mandar os lotes — trocar no meio mandaria os lotes da GOOD pra Girassol), o módulo
       não roda de novo e o "tudo" espera; quando o fim de verdade chega, o resultado entra e tudo libera */
    let ganchoMM = null, gravouEmpresa = []; respostaConfirm = true;
    ctxTela.chrome.storage.local.set = async (v) => { if (v && v.tb_empresa) gravouEmpresa.push(v.tb_empresa); };
    Tfake.ACOES.mm = async (emp, opc) => { ganchoMM = opc.depois; return { estado: 'pendente', andando: true, msg: 'ainda sincronizando' }; };
    vm.runInContext("EMP = 'girassol'; desenhar()", ctxTela);   /* 23/12/2026: a GOOD saiu do Madeira Madeira — o cenário roda na Girassol */
    vm.runInContext("rodarUm('mm')", ctxTela); await new Promise((s2) => setTimeout(s2, 30));
    assert.ok(/ainda sincronizando/.test(els.itens.innerHTML) && typeof ganchoMM === 'function', 'o Madeira pendente tinha que aparecer na tela');
    assert.ok(els.emp.disabled === true && els.tudo.disabled === true && /<button class="sec so" data-id="mm" disabled>/.test(els.itens.innerHTML) && /<button class="sec so" data-id="shopee">/.test(els.itens.innerHTML), 'com o Madeira ainda andando: empresa travada, "tudo" travado, o Madeira não roda de novo — os outros módulos seguem livres');
    els.emp.value = 'amb'; await els.emp._ev.change(); await new Promise((s2) => setTimeout(s2, 20));
    assert.ok(gravouEmpresa.length === 0 && els.emp.value === 'girassol' && vm.runInContext('EMP', ctxTela) === 'girassol' && /espere a sincronização/.test(els.resumo.textContent), 'trocar de empresa com o Madeira andando tinha que ser RECUSADO (senão os lotes da Girassol iam pro checkout da AMBTotal): ' + JSON.stringify([gravouEmpresa, els.emp.value]));
    const antesMM = ganchoMM; vm.runInContext("rodarUm('mm')", ctxTela); await new Promise((s2) => setTimeout(s2, 20));
    assert.strictEqual(ganchoMM, antesMM, 'o Madeira ainda andando não pode ser disparado de novo');
    ganchoMM({ estado: 'ok', msg: 'sincronizado: lidos 4' }); await new Promise((s2) => setTimeout(s2, 10));
    assert.ok(/sincronizado: lidos 4/.test(els.itens.innerHTML) && els.emp.disabled === false && els.tudo.disabled === false, 'o fim de verdade tinha que entrar na tela e liberar a empresa e o botão');
    /* agora sim dá pra trocar — e um resultado velho que chegasse depois não entra na tela da outra empresa */
    els.emp.value = 'amb'; await els.emp._ev.change(); await new Promise((s2) => setTimeout(s2, 20));
    assert.ok(gravouEmpresa.join() === 'amb' && vm.runInContext('EMP', ctxTela) === 'amb', 'com tudo parado a troca de empresa vale');
    assert.deepStrictEqual([els.st_admin.textContent, els.st_admin.className, els.salvo.textContent], ['', 'kst', ''], 'trocou a empresa: a conferência das chaves era pela de antes — some');
    antesMM({ estado: 'ok', msg: 'RESULTADO VELHO DA GIRASSOL' }); await new Promise((s2) => setTimeout(s2, 10));
    assert.ok(!/RESULTADO VELHO DA GIRASSOL/.test(els.itens.innerHTML), 'resultado atrasado de outra empresa/rodada não pode entrar na tela');
    /* Codex #845 (4): outra tela (popup/outra aba) troca a empresa — esta tela acompanha e zera o estado velho */
    assert.strictEqual(typeof ouvEmp, 'function', 'a Central tem que observar a troca de empresa vinda de outras telas');
    ouvEmp({ tb_empresa: { newValue: 'good' } }, 'local'); await new Promise((s2) => setTimeout(s2, 10));
    assert.ok(vm.runInContext('EMP', ctxTela) === 'good' && els.emp.value === 'good' && /trocada em outra tela/.test(els.resumo.textContent), 'a empresa trocada em outra tela tinha que atualizar a Central');
    antesMM({ estado: 'ok', msg: 'OUTRO RESULTADO VELHO' }); await new Promise((s2) => setTimeout(s2, 10));
    assert.ok(!/OUTRO RESULTADO VELHO/.test(els.itens.innerHTML), 'resultado da empresa antiga não entra depois da troca externa');
    /* (2.1.33) chave SEM PREENCHER: fica dita embaixo do campo, ao lado do botão e no resumo — pelo nome */
    const espera = (ms) => new Promise((s2) => setTimeout(s2, ms));
    respChaves = { admin: { estado: 'ok', msg: 'confere com a do servidor' }, toolbox: { estado: 'ok', msg: 'confere com a do servidor' }, mm: { estado: 'ok', msg: 'confere com a do servidor' }, respostas: { estado: 'vazia', msg: 'falta preencher' } };
    els.salvar._ev.click(); await espera(40);
    assert.ok(els.st_respostas.textContent === '⚠️ falta preencher' && els.salvo.textContent === 'chaves salvas — veja acima o que falta' && /chave sem preencher: Respostas Rápidas\./.test(els.resumo.innerHTML) && !/RECUSADA|tudo certo/.test(els.resumo.innerHTML), els.salvo.textContent + ' | ' + els.resumo.innerHTML);
    /* a empresa trocada em OUTRA tela: a conferência que estava na tela era pela de antes — some */
    assert.strictEqual(els.st_admin.textContent, '✅ confere com a do servidor');
    ouvEmp({ tb_empresa: { newValue: 'girassol' } }, 'local'); await espera(10);
    assert.deepStrictEqual([els.st_admin.textContent, els.st_admin.className, els.st_respostas.textContent, els.salvo.textContent], ['', 'kst', '', ''], 'empresa trocada em outra tela: o resultado das chaves da anterior tinha que sumir');
    /* …e trocada NO MEIO da conferência: o resultado que chega era da outra empresa — não entra na tela desta */
    let soltarChaves = null; respChaves = () => new Promise((ok) => { soltarChaves = ok; });
    els.salvar._ev.click(); await espera(20);
    assert.strictEqual(typeof soltarChaves, 'function', 'a conferência tinha que estar em andamento');
    ouvEmp({ tb_empresa: { newValue: 'amb' } }, 'local'); await espera(10);
    soltarChaves({ admin: { estado: 'recusada', msg: 'RESULTADO DA OUTRA EMPRESA' }, toolbox: { estado: 'ok', msg: 'x' }, respostas: { estado: 'ok', msg: 'x' } }); await espera(40);
    assert.ok(els.st_admin.textContent === '' && els.k_admin.className === '' && !/RECUSADA/.test(els.resumo.innerHTML) && vm.runInContext('EMP', ctxTela) === 'amb', 'conferência da empresa de antes não pode pintar a tela da nova: ' + JSON.stringify([els.st_admin.textContent, els.resumo.innerHTML]));
    /* sem empresa escolhida não há a quem perguntar: grava, avisa e NÃO chama o servidor */
    ouvEmp({ tb_empresa: { newValue: '' } }, 'local'); await espera(10);
    respChaves = { admin: { estado: 'ok', msg: 'confere com a do servidor' } }; const conferidasAntes = conferidas; ordemSalvar.length = 0;
    els.salvar._ev.click(); await espera(40);
    assert.ok(conferidas === conferidasAntes && ordemSalvar.join() === 'gravar' && els.salvo.textContent === 'chaves salvas — escolha a empresa pra conferir' && els.st_admin.textContent === '', 'sem empresa: ' + JSON.stringify([conferidas - conferidasAntes, ordemSalvar, els.salvo.textContent])); }
  /* Madeira × empresa trocada em outra tela (Codex #845 4): o destino dos lotes é a empresa GRAVADA */
  x = montar({ local: { syncKey: 'S', tb_empresa: 'amb' }, abasMM: [{ id: 7 }] }); r = await x.T.ACOES.mm('girassol');
  assert.ok(r.estado === 'erro' && /mudou em outra tela/.test(r.msg) && x.tabMsgs.length === 0, 'Madeira: empresa gravada diferente da confirmada não começa');
  { let depois = null; x = montar({ local: { syncKey: 'S', tb_empresa: 'girassol' }, abasMM: [{ id: 7 }] });
    const r1 = await x.T.ACOES.mm('girassol', { esperaMs: 5, limiteMs: 5000, depois: (r2) => { depois = r2; } });
    assert.ok(r1.andando === true, 'sem resultado, passa do aviso e continua andando');
    await x.chrome.storage.local.set({ tb_empresa: 'amb' });
    assert.ok(depois && depois.estado === 'erro' && /trocada em outra tela/.test(depois.msg), 'empresa trocada no meio da rodada: o fim vem como erro, não como sucesso: ' + JSON.stringify(depois)); }
  const html = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'central.html'), 'utf8');
  assert.ok(html.indexOf('<script src="tb-acoes.js">') > 0 && html.indexOf('<script src="tb-acoes.js">') < html.indexOf('<script src="central.js">') && !/<script>[^<]/.test(html) && !/ on(click|change)=/.test(html), 'a tela carrega a peça antes dela e não tem script nem evento escrito no HTML (a extensão bloqueia)');
  for (const id of ['emp', 'k_admin', 'k_toolbox', 'k_mm', 'k_respostas', 'cx_mm', 'salvar', 'salvo', 'tudo', 'itens', 'resumo', 'versao', 'st_admin', 'st_toolbox', 'st_mm', 'st_respostas']) assert.ok(html.includes('id="' + id + '"'), 'a tela usa #' + id + ' e ele não existe no HTML');
  /* (2.1.33) o resultado de cada chave fica dentro da caixa do campo dela, e a do Madeira some junto com o campo (cx_mm) */
  for (const id of ['admin', 'toolbox', 'mm', 'respostas']) assert.ok(new RegExp('<input id="k_' + id + '" type="password" autocomplete="off"><div class="kst" id="st_' + id + '"></div></div>').test(html), 'o resultado da chave ' + id + ' não está embaixo do campo dela');
  const popup = fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'popup.js'), 'utf8');
  assert.ok(/href="central\.html"/.test(popup.slice(popup.indexOf('const CARTOES = ['), popup.indexOf('mm.html'))), 'o menu tem que abrir a Central (primeiro cartão)');
  /* a versão da extensão que traz a Central: 2.1.14 em diante (sem cravar o número — a próxima versão não pode quebrar isto) */
  const v = JSON.parse(fs.readFileSync(path.join(raiz, 'toolbox-extensao', 'manifest.json'), 'utf8')).version.split('.').map(Number);
  assert.ok(v[0] > 2 || (v[0] === 2 && (v[1] > 1 || (v[1] === 1 && v[2] >= 14))), 'a Central nasceu na 2.1.14 — a versão do manifesto ficou pra trás: ' + v.join('.'));
  console.log('ok — Central da Toolbox: cada módulo diz o estado e o que falta, a sessão vai pra empresa da instalação, o "atualizar tudo" roda todos em ordem sem um derrubar o outro, e nada abre página nem clica sozinho');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
