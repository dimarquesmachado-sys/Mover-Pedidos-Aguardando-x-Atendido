'use strict';
/* 25/12/2026 — A BARRA DOS SISTEMAS, UMA SÓ EM TODAS AS TELAS (public/comum/nav.js). O dono: "tem q ter botões de atalho rápido … esses sites todos
   compartilhassem os mesmos botões de levar pra um e outro lugar. Todos levando pra todos lugares … só 1 que levasse pra página inicial do WMS. e só 1 q levasse
   pra tela inicial do DRE" (começou com "cadê o botão no checkout pra eu acessar o DRE?"). Executa o arquivo de produção numa página de mentira:
   A) de qualquer tela se chega a todos os sistemas das três empresas, os da empresa da tela à vista, e o que cada uma tem é o da ficha;
   B) no celular a mesma lista; C) onde se está fica aceso; D) o estoquista não ganha nada disso; E) o DRE inteiro nasce com a barra. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { configCheckout } = require('../lib/checkout/config-empresa'), NAV = fs.readFileSync(path.join(__dirname, '../public/comum/nav.js'), 'utf8');
const EMP = [['girassol', 'Girassol', '/girassol-backup-offline', '/girassol/'], ['good', 'GOOD', '/good-checkout-offline', '/'], ['amb', 'AMBTotal', '/amb-checkout-offline', '/amb/']], M = 'https://mover.exemplo', DEV = /var DEV_HOST = '([^']+)'/.exec(NAV)[1];

function abre(pagina, qual, host, chave) {
  const el = (tag) => ({ tag, className: '', textContent: '', filhos: [], style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, addEventListener() {}, appendChild(x) { this.filhos.push(x); } }), corpo = [], u = new URL(pagina);
  const win = { __chaveNav: chave, location: { pathname: u.pathname, origin: u.origin } }, doc = { currentScript: { src: (host || u.origin) + '/comum/nav.js', dataset: { soAdmin: '' } }, readyState: 'complete', createElement: el, getElementById: () => null, querySelectorAll: () => [], addEventListener() {}, body: { firstChild: null, insertBefore(x) { corpo.push(x); } } };
  new Function('window', 'document', 'fetch', 'URL', NAV)(win, doc, () => new Promise(() => {}), URL); assert.strictEqual(corpo.length, 0, 'sem saber quem é, a barra não nasce');
  win[qual || 'navPaineisMostrar'](); return corpo[0] ? corpo[0].filhos : [];
}
const bot = (x) => /\bnp-b\b/.test(x.className), larga = (b) => b.filter((x) => /np-larga/.test(x.className)), daqui = (b) => larga(b).filter(bot), menus = (b) => larga(b).filter((x) => x.tag === 'details');
const dentro = (d) => d.filhos[1].filhos, nomeDe = (d) => d.filhos[0].textContent.replace(' ▾', ''), par = (x) => [x.textContent, x.href || null], cel = (b) => dentro(b.find((x) => /np-cel/.test(x.className))), temDe = (b, h) => daqui(b).concat(...menus(b).map(dentro)).some((x) => x.href === h);
/* 26/12 — a Expedição (o dono: "o link botão expedição não tem em nenhum lugar … pra aparecer em todos sites"): só a empresa com a capacidade no contrato */
const REG = require('../lib/empresas/registro').carregar({ servico: 'mover-pedidos' }), EXP = 'https://checkout-coleta-transportadora-status.onrender.com/';
const daFicha = ([id, , p, dev], h) => { const c = configCheckout(id); return [['🛒 Checkout', h + p + '/painel']].concat(REG.temCapacidade(c.id || id, 'expedicao') === true ? [['🚚 Expedição', EXP]] : [], [['📊 Dashboard', h + p + '/dashboard'], ['🤖 Agentes', h + p + '/agentes']], c.dre ? [['📑 DRE', h + p + '/dre']] : [], c.galpao ? [['🏭 Gestão de Estoque (WMS)', h + p + '/localizacao?aba=planta']] : [], [['📥 Devoluções', DEV + dev]]); };
const COMUNS = [['💬 Respostas', '/respostas-rapidas/painel'], ['⚠️ Frágil', '/fragil/'], ['⏱️ Ponto (admin)', '/ponto/admin.html']], semLink = (l, i) => l.map((x, j) => (j === i ? [x[0], null] : x));

/* ═══ A, B ═══ */
for (const e of EMP) {
  const b = abre(M + e[2] + '/painel'), outras = EMP.filter((x) => x !== e), minha = semLink(daFicha(e, ''), 0);
  assert.strictEqual(b.find((x) => /^np-emp/.test(x.className)).textContent, e[1]);
  /* 26/12, o dono, no celular: "os principais botões tinham q ta mostrando" e "tem meio q 2 barras de inicio ambtotal": os mesmos à vista, sem o nome repetido */
  assert.deepStrictEqual(b.filter((x) => /np-topo/.test(x.className)).map(par), minha.map(([t, h]) => [/WMS/.test(t) ? 'WMS' : t.replace(/^\S+ /, ''), h]), e[1] + ': no celular, os principais à vista'); assert.ok(b.find((x) => /^np-emp/.test(x.className)).className.includes('np-larga') && b.some((x) => x.tag === 'details' && x.filhos[0].textContent === '☰ Mais ▾'));
  assert.deepStrictEqual(daqui(b).map(par), minha.concat(COMUNS), e[1] + ': os da empresa à vista, um botão cada, e os das três no fim');
  assert.deepStrictEqual(menus(b).map((d) => [nomeDe(d), dentro(d).map(par)]), outras.map((x) => [x[1], daFicha(x, '')]), e[1] + ': as outras empresas, cada uma com tudo o que tem');
  const c = cel(b); assert.deepStrictEqual(c.filter(bot).map(par), minha.concat(...outras.map((x) => daFicha(x, '')), COMUNS), e[1] + ': no celular, a mesma lista'); assert.deepStrictEqual(c.filter((x) => x.tag === 'em').map((x) => x.textContent), [e[1], ...outras.map((x) => x[1]), 'Todas']);
}
/* numa tela que não é de empresa nenhuma: as três em menus */
{ const b = abre(M + '/fragil/'); assert.deepStrictEqual([menus(b).map(nomeDe), daqui(b).map(par)], [EMP.map((x) => x[1]), semLink(COMUNS, 1)]); }
/* no painel do Devoluções (outro servidor), os links voltam pra cá, e o dele fica aceso */
for (const [url, i] of [[DEV + '/amb/painel', 2], [DEV + '/girassol/', 0], [DEV + '/admin/', 1]]) { const l = daFicha(EMP[i], M); assert.deepStrictEqual(daqui(abre(url, null, M)).map(par), semLink(l, l.length - 1).concat(COMUNS.map(([a, h]) => [a, M + h])), url); }
/* ═══ C ═══ */
{ const em = (p, i) => daqui(abre(M + EMP[i || 0][2] + p)).filter((x) => /np-aqui/.test(x.className)).map((x) => [x.textContent.slice(3).trim(), x.tag, x.href || null]);
  assert.deepStrictEqual([em('/dre'), em('/dre-notas'), em('/financas', 2), em('/dashboard'), em('/agentes'), em('/estoque-foto'), em('/localizacao'), em('/enderecos'), em('/galpao-relatorios'), em('/painel')],
    [[['DRE', 'span', null]], [['DRE', 'a', '/girassol-backup-offline/dre']], [['DRE', 'a', '/amb-checkout-offline/dre']], [['Dashboard', 'span', null]], [['Agentes', 'span', null]], [['Dashboard', 'a', '/girassol-backup-offline/dashboard']],
      [['Gestão de Estoque (WMS)', 'span', null]], [['Gestão de Estoque (WMS)', 'a', '/girassol-backup-offline/localizacao?aba=planta']], [['Gestão de Estoque (WMS)', 'a', '/girassol-backup-offline/localizacao?aba=planta']], [['Checkout', 'span', null]]], 'na tela inicial, aceso; numa de dentro, aceso e leva pra inicial');
  const d = daqui(abre(M + EMP[0][2] + '/painel')).find((x) => /Devoluções/.test(x.textContent)); assert.strictEqual(d.target, '_blank'); assert.ok(!daqui(abre(M + EMP[0][2] + '/painel')).find((x) => /DRE/.test(x.textContent)).target);
  /* a Expedição: em outra aba, de qualquer sistema e de qualquer empresa, inclusive do Devoluções (outro servidor) */
  for (const u of [M + EMP[0][2] + '/painel', M + EMP[0][2] + '/dre', M + EMP[0][2] + '/localizacao', M + EMP[1][2] + '/dashboard', M + EMP[2][2] + '/financas', M + '/ponto/admin.html', DEV + '/girassol/', DEV + '/amb/painel']) { const b = abre(u, null, M), l = daqui(b).concat(...menus(b).map(dentro)).filter((x) => x.href === EXP); assert.ok(l.length === 1 && l[0].target === '_blank' && l[0].rel === 'noopener' && l[0].textContent === '🚚 Expedição', u); } }
/* ═══ D ═══ */
for (const e of EMP) { const b = abre(M + e[2] + '/painel', 'navPaineisEstoquista'); assert.ok(b.length && b.every((x) => x.tag === 'a' && !/DRE|Dashboard|Agentes|Checkout|Ponto|Expedição/.test(x.textContent)), e[1] + ': o estoquista só vê o dele'); }
/* ═══ E ═══ */
(async () => {
  const B = require('../lib/checkout/barra-dos-sistemas'), src = '<script src="/comum/nav.js?v=' + require('../lib/versao-arquivo').marca('public/comum/nav.js') + '" defer></script>';
  assert.strictEqual(B.comBarra('<head>a</head><body>x="</head>"</body>'), '<head>a' + src + '\n</head><body>x="</head>"</body>'); assert.strictEqual(B.comBarra(B.comBarra('<head></head>')).split('/comum/nav.js').length, 2, 'uma vez só'); assert.throws(() => B.comBarra('x'), /<\/head>/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'barra-')), rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (r, st) => { r.st = st; }, readBody: async () => ({}), validarSessao: (k) => k, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'L' }, souAdmin: () => true, CACHE_DIR: dir, ligado: true, empresa: 'girassol' });
  for (const t of ['/dre', '/dre-configuracao', '/dre-lancamentos', '/dre-notas', '/dre-venda', '/financas']) { const r = { writeHead(st) { this.st = st; }, end(x) { this.fim = x; } }; await rota({ headers: { cookie: 'chefe' } }, r, new URL('http://x/g' + t), 'GET'); assert.ok(r.st === 200 && r.fim.split(src).length === 2, t + ': sem a barra dos sistemas'); }
  fs.rmSync(dir, { recursive: true, force: true });
  /* 26/12 — o Dashboard também (era a única tela do admin com botões só dela), e nenhuma tela repete um sistema da barra no menu dela */
  { const src2 = fs.readFileSync(path.join(__dirname, '../lib/checkout/rotas-comuns.js'), 'utf8'); assert.ok(src2.includes("require('./barra-dos-sistemas').comBarra(htmlDashboard())"), 'o Dashboard sem a barra dos sistemas');
    for (const id of ['girassol', 'good', 'ambtotal']) assert.strictEqual(B.comBarra(require('../lib/checkout/painel/empresas').painelDaEmpresa(id, { defaultAliq: {} })).split(src).length, 2, id + ': o Dashboard');
    const ler = (f) => fs.readFileSync(path.join(__dirname, '../lib/checkout/painel', f + '.html'), 'utf8'), DRE = ['dre', 'dre-lancamentos', 'dre-notas', 'financas', 'dre-configuracao'], NOME = ['DRE', 'Lançamentos', 'Notas', 'Financeiro', 'Configurar'];
    for (const f of [...DRE, 'dre-venda']) { const h = ler(f); assert.strictEqual((/<nav>(.*?)<\/nav>/.exec(h) || [])[1], DRE.map((k, i) => (k === f ? '<span class="aqui" aria-current="page">' + NOME[i] + '</span>' : '<a href="{{PREFIXO}}/' + k + '">' + NOME[i] + '</a>')).join(''), f + ': o menu do DRE é o mesmo em todas as telas dele'); assert.strictEqual(h.slice(h.indexOf('  /* 26/12 — o menu de dentro do DRE'), h.indexOf('</style>')), ler('dre').slice(ler('dre').indexOf('  /* 26/12 — o menu de dentro do DRE'), ler('dre').indexOf('</style>')), f + ': com o mesmo desenho'); assert.ok(/for \(const a of document\.querySelectorAll\('\.top nav a[^']*'\)\) a\.href \+= '\?k=' \+ encodeURIComponent\(CHAVE\);/.test(h), f + ': o menu perde a chave de quem abriu por ela (Codex #1996)'); }
    for (const f of ['agentes', 'estoque-foto']) assert.ok(!/<nav/.test(ler(f)), f + ': repete na tela o que a barra já tem');
    for (const f of ['agentes', 'estoque-foto', 'dashboard', ...DRE, 'dre-venda']) assert.ok(/globalThis\.__chaveNav = /.test(ler(f)), f + ': quem abriu pela chave perde a chave na barra'); }
  /* aberta pela chave: vai nos painéis deste servidor, nunca no Devoluções, na Expedição nem de outro host */
  { const comChave = (u, h) => { const w = abre(u, null, h, 'a&b'); return daqui(w).map((x) => x.href).filter(Boolean); }; const l = comChave(M + EMP[0][2] + '/dre');
    assert.deepStrictEqual(l.filter((x) => /k=/.test(x)), [M, M, M, M].map((m, i) => EMP[0][2] + ['/painel?k=a%26b', '/dashboard?k=a%26b', '/agentes?k=a%26b', '/localizacao?aba=planta&k=a%26b'][i])); assert.ok(l.length > 4 && !comChave(DEV + '/amb/painel', M).some((x) => /k=/.test(x))); }
  /* os Agentes e o Estoque do dia (só admin), e as telas do WMS (só na página do admin, e sem repetir o Checkout e as Devoluções que a barra já tem) */
  for (const [f, t] of [['agentes', '/agentes'], ['estoque-foto', '/estoque-foto']]) assert.ok(fs.readFileSync(path.join(__dirname, '../lib/checkout/rotas-' + f + '.js'), 'utf8').includes("require('./barra-dos-sistemas').comBarra(require('./painel/" + f + "').renderizar(marca))"), t + ': sem a barra dos sistemas');
  { const A = require('../lib/checkout/painel/atalhos-galpao'), mk = require('../girassol-backup-offline/painel-marca');
    for (const t of ['localizacao', 'enderecos', 'separar', 'guardar', 'repor', 'galpao-aprovar', 'relatorios-galpao', 'medidas-galpao', 'configuracoes-galpao', 'caixa-codigo', 'caixa-pendente', 'logins-abertos', 'peso-medida-admin']) assert.strictEqual(require('../lib/checkout/painel/' + t).renderizar(mk, { admin: true }).split(src).length, 2, t + ': a página do admin sem a barra (ou com duas)');
    for (const t of ['localizacao', 'enderecos', 'separar', 'guardar', 'repor', 'medidas-galpao']) assert.ok(!require('../lib/checkout/painel/' + t).renderizar(mk).includes('nav.js'), t + ': o estoquista não recebe a barra do admin');
    const menu = (adm) => ['/painel"', 'data-fora="devolucoes"'].map((x) => A.html(EMP[0][2], 'localizacao', adm).includes(x)); assert.deepStrictEqual([menu(true), menu(false)], [[false, false], [true, true]]); }
  /* as telas que carregam a barra direto */
  for (const f of ['public/respostas-rapidas/painel.html', 'public/fragil/index.html', 'public/ponto/admin.html', 'lib/checkout/painel/painel-galpao.html']) assert.ok(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').includes('/comum/nav.js?v={{V:public/comum/nav.js}}'), f + ': perdeu a barra dos sistemas');
  console.log('ok — a barra dos sistemas: de qualquer tela do admin se chega a todos os sistemas das três empresas, igual no computador e no celular');
})().catch((e) => { console.error(e); process.exit(1); });
