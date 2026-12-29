'use strict';
/* 24/12/2026 — Toolbox 2.1.37: AS CHAVES DE ADMIN SAEM DO BLING.
   O dono: "O Chrome está solicitando atualização da senha praticamente toda vez que navegamos entre páginas do Bling.
   Inclusive, está preenchendo automaticamente o campo de pesquisa superior do Bling com o nome de usuário do login" …
   "Não inserir campos de senha das configurações da extensão no DOM do Bling" … "Não expor as chaves administrativas no
   HTML das páginas do Bling" … "Preservar todas as configurações e chaves já cadastradas".
   Os três painéis de NF-e (Magalu Full e Shopee Full no ct-nf.js, ML Full no ct-mlfull.js) criavam um campo de senha em
   toda página do Bling e punham nele a chave guardada. Prova, com os arquivos de PRODUÇÃO num navegador de mentira:
   · nenhum script que a extensão injeta em site (manifest › content_scripts) cria campo de senha;
   · com as chaves guardadas, NADA do que os painéis escrevem na página (HTML, texto, valor de campo) leva a chave;
   · os importadores seguem funcionando: a chave vai na chamada ao servidor — a da Central primeiro, e a que o painel
     antigo tinha salvo quando a Central está sem (nada cadastrado se perde);
   · o Salvar do painel do Bling não grava (nem apaga) chave nenhuma;
   · a Central guarda as chaves dos painéis: a ADMIN_KEY vale pros dois do Mover e o Shopee Full tem o campo dele, só na
     empresa com conta FBS. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const EXT = path.join(__dirname, '..', 'toolbox-extensao');
const ler = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const manifest = JSON.parse(ler('manifest.json'));

/* 1) nenhum script injetado em site cria campo de senha (as telas da própria extensão podem ter — não são página de site) */
const injetados = [...new Set(manifest.content_scripts.flatMap((c) => c.js))];
assert.ok(injetados.indexOf('ct-nf.js') !== -1 && injetados.indexOf('ct-mlfull.js') !== -1, 'o manifest mudou de forma: rever este teste');
for (const f of injetados) {
  const s = ler(f);
  assert.ok(!/type\s*=\s*\\?["']password["']/i.test(s) && !/\.type\s*=\s*["']password["']/i.test(s) && !/setAttribute\(\s*["']type["']\s*,\s*["']password["']/i.test(s),
    f + ': script injetado em site não pode criar campo de senha (o Chrome trata a página como troca de senha)');
}

/* o navegador de mentira: tudo o que os scripts ESCREVEM na página fica anotado */
function navegador(guardado) {
  const st = Object.assign({}, guardado), escritas = [], gravacoes = [], chamadas = [], pedidos = [], porSel = {};
  const mk = () => {
    const h = {};
    const alvo = { style: {}, dataset: {}, _h: h, checked: false, disabled: false, value: '', textContent: '', innerHTML: '', className: '',
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      addEventListener: (t, f) => { h[t] = f; }, appendChild() {}, remove() {}, focus() {}, setAttribute(k, v) { escritas.push(String(v)); },
      querySelector: (s) => achar(s), querySelectorAll: () => [] };
    return new Proxy(alvo, { set(o, k, v) { if (typeof v === 'string') escritas.push(v); o[k] = v; return true; } });
  };
  const achar = (s) => porSel[s] || (porSel[s] = mk());
  const pegar = (ks) => {
    const r = {};
    if (Array.isArray(ks)) { for (const k of ks) if (k in st) r[k] = st[k]; } else { for (const k of Object.keys(ks || {})) r[k] = (k in st) ? st[k] : ks[k]; }
    return r;
  };
  const chrome = { runtime: { sendMessage() {}, onMessage: { addListener() {} }, getManifest: () => manifest },
    storage: { onChanged: { addListener() {} }, local: {
      get: (ks, cb) => { const r = pegar(ks); if (typeof cb === 'function') { cb(r); return undefined; } return Promise.resolve(r); },
      set: (v, cb) => { gravacoes.push(Object.assign({}, v)); Object.assign(st, v); if (typeof cb === 'function') cb(); return Promise.resolve(); } } } };
  /* a tela do importador do Bling responde (é dela que os blocos tiram a conta logada — a da AMBTotal: em outra o Shopee Full nem consulta, 2.1.59); os servidores respondem 500 —
     basta pra ver COM QUE CHAVE cada bloco chamou */
  const TELA = '<script>initForm(14901993834)</script><select id="loja_xml"><option value="">Selecione</option><option value="203146903">Mercado Livre</option></select><select id="unidadeNegocio"><option value="">Selecione</option><option value="777">FULL MERCADO LIVRE</option></select>';
  const fetch = async (url, opt) => {
    const u = String(url); chamadas.push(u); pedidos.push({ u, chave: (opt && opt.headers && opt.headers['X-Admin-Key']) || null });
    const tela = /importador\.notas\.fiscais/.test(u);
    return { ok: tela, status: tela ? 200 : 500, redirected: false, url: u, headers: { get: () => null }, text: async () => (tela ? TELA : ''), json: async () => ({}), blob: async () => ({ size: 0 }) };
  };
  /* o que foi posto na página (body.appendChild) é achado pelo id; antes disso não existe — como no navegador */
  const naPagina = {};
  const corpo = mk(); corpo.appendChild = (e) => { if (e && e.id) naPagina[e.id] = e; };
  const document = { body: corpo, cookie: '', readyState: 'complete', createElement: mk, getElementById: (id) => naPagina[id] || null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const ctx = vm.createContext({ chrome, fetch, document, console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Date, Math, JSON, Promise, Object, Array, String, Number, RegExp, Map, Set, Error,
    encodeURIComponent, decodeURIComponent, URL, FormData: function () { this.append = () => {}; }, Blob: function () {}, File: function () {}, confirm: () => false, alert() {},
    location: { href: 'https://www.bling.com.br/b/notas.fiscais.php', pathname: '/b/notas.fiscais.php', origin: 'https://www.bling.com.br', search: '', hash: '' } });
  ctx.window = ctx; ctx.self = ctx;
  for (const f of ['tb-empresas.js', 'tb-sinal.js', 'tb-importacao.js', 'ct-nf.js', 'ct-mlfull.js']) vm.runInContext(ler(f), ctx, { filename: f });
  return { st, escritas, gravacoes, chamadas, pedidos, achar, ctx };
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const rejeicoes = [];
process.on('unhandledRejection', (e) => { rejeicoes.push(e); });

(async () => {
  const CENTRAL = 'SEGREDO-DA-CENTRAL-0001', VELHA = 'SEGREDO-DO-PAINEL-ANTIGO-02', SHOPEE = 'SEGREDO-DA-SHOPEE-000003';

  /* 2) e 3) AMBTotal (tem os três painéis), com as três chaves guardadas */
  let n = navegador({ tb_empresa: 'amb', sceKey: CENTRAL, chave: VELHA, sp_chave: SHOPEE, sp_automatico: true });
  await espera(250);
  const vaza = (lista) => lista.filter((t) => /SEGREDO/.test(t));
  assert.ok(n.escritas.some((t) => /nfmagalu-painel/.test(t)) && n.escritas.some((t) => /nfshopee-painel/.test(t)) && n.escritas.some((t) => /mlfull-painel/.test(t)), 'os três painéis tinham que ter sido montados (senão este teste não prova nada)');
  assert.deepStrictEqual(vaza(n.escritas), [], 'a chave de admin não pode ser escrita na página do Bling (HTML, texto nem valor de campo)');
  assert.ok(!n.escritas.some((t) => /<input[^>]*password/i.test(t)), 'os painéis não podem ter campo de senha');
  assert.ok(n.escritas.some((t) => /guardada na Central/.test(t)), 'o painel diz que a chave está guardada (e onde trocar), sem mostrá-la');
  /* 2.1.68 (29/12): a chave vai no CABEÇALHO do pedido — em nenhum endereço (o endereço aparece na aba Rede da página do Bling) */
  const doMover = n.pedidos.filter((p) => /mover-pedidos/.test(p.u) && !/diagnostico\/modulos/.test(p.u)), daShopee = n.pedidos.filter((p) => /shopee/.test(p.u));
  assert.ok(doMover.length >= 2 && doMover.every((p) => p.chave === CENTRAL), 'Magalu Full e ML Full chamam o Mover com a chave DA CENTRAL: ' + doMover.length);
  assert.ok(daShopee.length >= 1 && daShopee.every((p) => p.chave === SHOPEE), 'o Shopee Full segue chamando o serviço dele com a chave dele');
  assert.deepStrictEqual(n.chamadas.filter((u) => /SEGREDO|[?&]k=/.test(u)), [], 'nenhum endereço chamado leva chave');

  /* o Salvar de cada painel do Bling não grava nem apaga chave */
  const antes = n.gravacoes.length;
  for (const b of ['#nfmagalu-salvar', '#nfshopee-salvar', '#mlfull-salvar']) { assert.strictEqual(typeof n.achar(b)._h.click, 'function', b + ' sem clique'); await n.achar(b)._h.click(); }
  await espera(150);
  const salvou = n.gravacoes.slice(antes).filter((g) => 'servidor' in g || 'sp_servidor' in g);
  assert.ok(salvou.length === 3, 'os três Salvar gravaram a configuração: ' + salvou.length);
  for (const g of salvou) assert.ok(!('chave' in g) && !('sp_chave' in g) && !('sceKey' in g) && !('tbBlingKey' in g), 'o Salvar do painel do Bling não mexe em chave: ' + Object.keys(g).join(','));
  assert.ok(n.st.chave === VELHA && n.st.sp_chave === SHOPEE && n.st.sceKey === CENTRAL, 'as chaves guardadas continuam as mesmas depois do Salvar');
  assert.deepStrictEqual(vaza(n.escritas), [], 'depois do Salvar a chave segue fora da página');

  /* 3b) a Central sem a ADMIN_KEY: vale a que o painel antigo tinha salvo (nada cadastrado se perde) */
  n = navegador({ tb_empresa: 'amb', chave: VELHA, sp_chave: SHOPEE });
  await espera(250);
  const mov = n.pedidos.filter((p) => /mover-pedidos/.test(p.u) && !/diagnostico\/modulos/.test(p.u));
  assert.ok(mov.length >= 2 && mov.every((p) => p.chave === VELHA && !/[?&]k=/.test(p.u)), 'sem chave na Central, a do painel antigo continua valendo (no cabeçalho)');
  assert.deepStrictEqual(vaza(n.escritas), [], 'e continua fora da página');

  /* 3c) sem chave nenhuma: o painel diz onde colar (a Central), e não chama servidor com chave vazia */
  n = navegador({ tb_empresa: 'amb' });
  await espera(250);
  assert.ok(n.escritas.some((t) => /falta a ADMIN_KEY do Mover-Pedidos/.test(t) && /Central/.test(t)), 'sem chave, o painel aponta a Central');
  assert.ok(!n.chamadas.some((u) => /[?&]k=(&|$)/.test(u)) && !n.pedidos.some((p) => /mover-pedidos|shopee/.test(p.u) && !/diagnostico\/modulos/.test(p.u) && !p.chave && /\/(ext|fbs)\//.test(p.u)), 'sem chave não se chama o servidor com k= vazio nem sem o cabeçalho');

  /* 3d) a Girassol (Chrome — onde o dono viu o aviso de senha): o painel é montado e não tem campo de senha nem chave */
  n = navegador({ tb_empresa: 'girassol', sceKey: CENTRAL, chave: VELHA, sp_chave: SHOPEE });
  await espera(250);
  assert.deepStrictEqual(vaza(n.escritas), [], 'Girassol: chave fora da página');
  assert.ok(!n.escritas.some((t) => /password/i.test(t)), 'Girassol: nada de campo de senha na página do Bling');

  /* 4) a peça comum */
  const P = require(path.join(EXT, 'tb-importacao.js'));
  assert.strictEqual(P.tbChaveAdmin({ sceKey: ' A ', tbBlingKey: 'B', chave: 'C' }), 'A');
  assert.strictEqual(P.tbChaveAdmin({ tbBlingKey: 'B', chave: 'C' }), 'B');
  assert.strictEqual(P.tbChaveAdmin({ chave: 'C' }), 'C');
  assert.strictEqual(P.tbChaveAdmin(null), '');
  assert.ok(/Central/.test(P.tbLinhaChave(true, 'X')) && /falta/.test(P.tbLinhaChave(false, 'X')) && P.tbLinhaChave(true, 'X') !== P.tbLinhaChave(false, 'X'));

  /* 5) a Central guarda as chaves dos painéis (tb-acoes.js de produção) */
  const montarAcoes = (local) => {
    const st = Object.assign({}, local), sy = {};
    const chrome = { runtime: { getManifest: () => manifest, sendMessage() {} }, tabs: { query: async () => [] }, cookies: { getAll: async () => [] }, permissions: { contains: async () => true },
      storage: { local: { get: async (ks) => { const r = {}; for (const k of ks) if (k in st) r[k] = st[k]; return r; }, set: async (v) => { Object.assign(st, v); }, remove: async () => {} },
        sync: { get: (ks, cb) => { const r = {}; for (const k of ks) if (k in sy) r[k] = sy[k]; if (cb) cb(r); return Promise.resolve(r); }, set: (v, cb) => { Object.assign(sy, v); if (cb) cb(); return Promise.resolve(); } } } };
    const ctx = vm.createContext({ chrome, fetch: async () => ({ status: 500, json: async () => ({}) }), navigator: { userAgent: 'UA' }, setTimeout, clearTimeout, console, Date, Math, JSON, Map, Promise, encodeURIComponent, Object, Array, String, AbortController });
    ctx.self = ctx;
    vm.runInContext(ler('tb-empresas.js'), ctx); vm.runInContext(ler('tb-acoes.js'), ctx);
    return { T: ctx.tbAcoes, st };
  };
  let a = montarAcoes({ chave: VELHA, sp_chave: SHOPEE });
  let c = await a.T.lerChaves();
  assert.ok(c.admin === VELHA && c.shopeefull === SHOPEE, 'a Central mostra a chave que só o painel antigo tinha (nada se perde)');
  a = montarAcoes({ sceKey: CENTRAL, chave: VELHA });
  c = await a.T.lerChaves();
  assert.strictEqual(c.admin, CENTRAL, 'com chave na Central, é ela que aparece');
  await a.T.gravarChaves({ admin: ' NOVA ', shopeefull: ' S2 ' }, 'amb');
  assert.ok(a.st.sceKey === 'NOVA' && a.st.tbBlingKey === 'NOVA' && a.st.chave === 'NOVA' && a.st.sp_chave === 'S2', 'trocar a ADMIN_KEY na Central troca a dos painéis do Bling; o Shopee Full tem a dele');
  a = montarAcoes({ sp_chave: SHOPEE });
  await a.T.gravarChaves({ admin: 'X' }, 'girassol');
  assert.strictEqual(a.st.sp_chave, SHOPEE, 'quem não manda a chave do Shopee Full não a apaga');
  assert.ok(a.T.temShopeeFull('amb') === true && a.T.temShopeeFull('good') === false && a.T.temShopeeFull('girassol') === false && a.T.temShopeeFull('nao-existe') === false, 'o campo do Shopee Full é só de quem tem conta FBS na ficha');

  /* 6) a tela da Central tem o campo (página da própria extensão — aqui o campo de senha é o lugar certo) e a versão subiu */
  const html = ler('central.html'), tela = ler('central.js');
  assert.ok(/id="k_shopeefull" type="password"/.test(html) && /id="cx_shopeefull"/.test(html) && /id="st_shopeefull"/.test(html), 'a Central tem o campo da chave do Shopee Full');
  assert.ok(/T\.temShopeeFull\(EMP\)\) valores\.shopeefull = /.test(tela) && /\$\('k_shopeefull'\)\.value = c\.shopeefull/.test(tela), 'a Central lê e grava a chave do Shopee Full');
  assert.ok(manifest.version === '2.1.37' || Number(manifest.version.split('.')[2]) > 37 || Number(manifest.version.split('.')[1]) > 1, 'a versão da Toolbox sobe com esta mudança (aparece no menu do ícone): ' + manifest.version);

  assert.deepStrictEqual(rejeicoes.map((e) => String((e && e.message) || e)), [], 'nenhum bloco pode quebrar sem tratar');
  console.log('ok — Toolbox: nenhum script injetado cria campo de senha; a chave de admin não é escrita na página do Bling; os importadores seguem com a chave da Central (ou a antiga); a Central guarda as dos painéis');
})().catch((e) => { console.error('FALHA', e && e.stack || e); process.exit(1); });
