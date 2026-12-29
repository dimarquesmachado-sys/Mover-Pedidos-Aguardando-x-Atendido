'use strict';
/* 29/12/2026 — A REVISÃO GERAL DA TOOLBOX (2.1.68). O dono: "Faz uma geral no nosso toolbox, veja se ficou algum ponto sem
   fechar, algum problema de segurança, veja se todas relações estao ok, se comunicando … q preserve e garante a total
   integridade da nossa aplicação."
   O que a leitura achou e este teste trava (rodando o CÓDIGO DE PRODUÇÃO da extensão):
   1) A CHAVE DE ADMIN NO ENDEREÇO. A regra da casa é "a chave de admin vem pelo header"; a Toolbox ainda mandava `?k=` em 14
      lugares (o endereço aparece na aba Rede do navegador, no print dela e em registro de servidor). Agora vai no cabeçalho
      X-Admin-Key. De dentro da aba do Bling quem leva é o CARTEIRO (tb-importacao.js › tbCarteiro): cabeçalho primeiro; com o
      servidor que ainda não o aceita, o navegador barra a 1ª LEITURA antes de enviá-la e — só aí — a chave vai como ia. O que
      grava (POST) nunca é repetido. (O lado do servidor: scripts/teste-toolbox-chave-no-cabecalho.js.)
   2) O SINAL DIÁRIO NÃO RODAVA NO FIREFOX. Ele morava no corpo do bg-toolbox.js, que só o Chrome/Edge sobe; o Firefox (o
      navegador da AMBTotal) sobe pela lista `background.scripts`, onde esse arquivo não está. Agora é o bg-vivo.js, nas duas
      listas — e o bg-toolbox.js só junta os arquivos, não faz nada sozinho.
   3) TEXTO DO SERVIDOR MONTADO COMO HTML em três telas pequenas (Shopee, Frágil e o painel de respostas): entra como texto.
   4) O nome no ícone ainda dizia "GOOD Toolbox" — a extensão é das três empresas. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const EXT = path.join(__dirname, '..', 'toolbox-extensao');
const ler = (f) => fs.readFileSync(path.join(EXT, f), 'utf8');
const manifesto = JSON.parse(ler('manifest.json'));
const { tbCarteiro, tbCarteiroDe, comChave } = require(path.join(EXT, 'tb-importacao.js'));

(async () => {
  /* ───────── 1) o carteiro ───────── */
  const CHAVE = 'Ab+c/1 2';
  /* o servidor de mentira: `antigo` = o navegador barra (TypeError) todo pedido que leva o cabeçalho; `caiu` = nada passa */
  function rede(o) {
    const idas = [];
    const buscar = async (url, opt) => {
      idas.push({ url, opt: opt || {} });
      const comCab = !!(opt && opt.headers && 'X-Admin-Key' in opt.headers);
      if (o.caiu && o.caiu()) throw new TypeError('Failed to fetch');
      if (o.antigo && comCab) throw new TypeError('Failed to fetch');
      return { ok: (o.status || 200) < 300, status: o.status || 200 };
    };
    return { idas, buscar };
  }
  const levaCab = (i) => i.opt.headers && i.opt.headers['X-Admin-Key'];
  const temK = (i) => /[?&]k=/.test(i.url);

  /* a) o servidor aceita o cabeçalho */
  { const n = rede({}); const c = tbCarteiro(CHAVE, n.buscar);
    assert.strictEqual(c.modo(), null, 'antes do 1º pedido não se sabe o modo');
    let r = await c.pedir('https://s/ml-full/ext/estado?empresa=amb&idEmpresa=1');
    assert.ok(r.ok && n.idas.length === 1 && levaCab(n.idas[0]) === CHAVE && !temK(n.idas[0]), 'a chave vai no cabeçalho, crua, e o endereço fica sem ela: ' + JSON.stringify(n.idas[0]));
    assert.strictEqual(n.idas[0].url, 'https://s/ml-full/ext/estado?empresa=amb&idEmpresa=1', 'o endereço vai como foi pedido');
    assert.strictEqual(c.modo(), 'cabecalho');
    r = await c.pedir('https://s/ml-full/ext/registrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' });
    assert.ok(n.idas.length === 2 && levaCab(n.idas[1]) === CHAVE && n.idas[1].opt.headers['Content-Type'] === 'application/json' && n.idas[1].opt.method === 'POST' && n.idas[1].opt.body === '{"a":1}' && !temK(n.idas[1]),
      'o POST leva o cabeçalho da chave JUNTO com o que já levava (método, corpo e Content-Type): ' + JSON.stringify(n.idas[1])); }

  /* b) o servidor ANTIGO (não deixa o cabeçalho vir da página do Bling): a 1ª leitura é barrada e a chave vai como ia */
  { const n = rede({ antigo: true }); const c = tbCarteiro(CHAVE, n.buscar);
    let r = await c.pedir('https://s/magalu/nf-full/ext/estado?idEmpresa=7');
    assert.ok(r.ok && n.idas.length === 2, 'a leitura barrada é refeita UMA vez pelo endereço: ' + n.idas.length);
    assert.ok(levaCab(n.idas[0]) === CHAVE && !temK(n.idas[0]), 'a 1ª tentativa foi pelo cabeçalho');
    assert.strictEqual(n.idas[1].url, 'https://s/magalu/nf-full/ext/estado?idEmpresa=7&k=Ab%2Bc%2F1%202', 'a 2ª vai pelo endereço, com a chave codificada');
    assert.ok(!levaCab(n.idas[1]), 'e sem o cabeçalho (é ele que o servidor antigo barra)');
    assert.strictEqual(c.modo(), 'endereco');
    r = await c.pedir('https://s/magalu/nf-full/ext/registrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.ok(n.idas.length === 3 && n.idas[2].url === 'https://s/magalu/nf-full/ext/registrar?k=Ab%2Bc%2F1%202' && !levaCab(n.idas[2]) && n.idas[2].opt.method === 'POST', 'decidido o modo, o POST sai UMA vez, pelo endereço: ' + JSON.stringify(n.idas[2]));
    r = await c.pedir('https://s/magalu/nf-full/arquivo?nome=x.zip');
    assert.ok(n.idas.length === 4 && temK(n.idas[3]), 'e as leituras seguintes não tentam o cabeçalho de novo (seria um pedido barrado por vez)'); }

  /* c) sem rede: as duas tentativas falham, o erro sobe e o modo segue por decidir (a próxima tenta o cabeçalho de novo) */
  { let fora = true; const n = rede({ caiu: () => fora }); const c = tbCarteiro(CHAVE, n.buscar);
    await assert.rejects(() => c.pedir('https://s/ml-full/ext/estado?empresa=amb'), /Failed to fetch/);
    assert.ok(n.idas.length === 2 && c.modo() === null, 'sem rede: tentou as duas vias e NÃO decidiu o modo — ' + n.idas.length + ' ' + c.modo());
    fora = false;
    await c.pedir('https://s/ml-full/ext/estado?empresa=amb');
    assert.ok(n.idas.length === 3 && levaCab(n.idas[2]) && c.modo() === 'cabecalho', 'a rede voltou: o cabeçalho é tentado de novo e vale'); }

  /* d) pedido que GRAVA com o modo ainda por decidir: uma tentativa só (repetir um POST que pode ter chegado gravaria duas vezes) */
  { const n = rede({ antigo: true }); const c = tbCarteiro(CHAVE, n.buscar);
    await assert.rejects(() => c.pedir('https://s/ml-full/ext/vincular', { method: 'POST', body: '{}' }), /Failed to fetch/);
    assert.ok(n.idas.length === 1 && c.modo() === null, 'o POST barrado não é refeito pelo endereço: ' + n.idas.length);
    for (const m of ['post', 'PUT', 'DELETE', 'PATCH']) { const n2 = rede({ antigo: true }); await assert.rejects(() => tbCarteiro(CHAVE, n2.buscar).pedir('https://s/x', { method: m }), /Failed/); assert.strictEqual(n2.idas.length, 1, m + ' não é leitura: uma tentativa só'); }
    for (const m of [undefined, 'GET', 'get']) { const n2 = rede({ antigo: true }); await tbCarteiro(CHAVE, n2.buscar).pedir('https://s/x', m ? { method: m } : undefined); assert.strictEqual(n2.idas.length, 2, String(m) + ' é leitura: decide o modo'); } }

  /* e) depois que o servidor aceitou o cabeçalho, falha de rede NÃO manda a chave pelo endereço */
  { let fora = false; const n = rede({ caiu: () => fora }); const c = tbCarteiro(CHAVE, n.buscar);
    await c.pedir('https://s/ml-full/ext/estado?empresa=amb'); fora = true;
    await assert.rejects(() => c.pedir('https://s/ml-full/zip?empresa=amb&tipo=saida&max=100'), /Failed to fetch/);
    assert.ok(n.idas.length === 2 && n.idas.every((i) => !temK(i)), 'modo cabeçalho: o erro sobe e nenhum endereço leva a chave'); }

  /* f) resposta de erro (401, 404, 500) não é "barrado pelo navegador": o pedido chegou — vale o cabeçalho e ninguém refaz pelo endereço */
  for (const st of [401, 404, 500]) { const n = rede({ status: st }); const c = tbCarteiro(CHAVE, n.buscar);
    const r = await c.pedir('https://s/magalu/nf-full/ext/estado?idEmpresa=9');
    assert.ok(r.status === st && n.idas.length === 1 && c.modo() === 'cabecalho', 'HTTP ' + st + ' devolve a resposta como veio, sem segunda tentativa'); }

  /* g) um carteiro por servidor e chave (o modo é do servidor: Magalu Full e ML Full dividem o do Mover; a Shopee tem o dela) */
  assert.strictEqual(tbCarteiroDe('https://mover', 'K1'), tbCarteiroDe('https://mover', 'K1'), 'mesmo servidor e chave: o mesmo carteiro (o modo decidido vale pros dois blocos)');
  assert.notStrictEqual(tbCarteiroDe('https://mover', 'K1'), tbCarteiroDe('https://shopee', 'K1'), 'outro servidor: outro carteiro');
  assert.notStrictEqual(tbCarteiroDe('https://mover', 'K1'), tbCarteiroDe('https://mover', 'K2'), 'trocou a chave na Central: outro carteiro');
  assert.strictEqual(comChave('/x', 'c'), '/x?k=c', 'o comChave continua sendo a via do servidor antigo');

  /* h) NENHUM arquivo da extensão monta endereço com chave — o único lugar é o comChave (a via do servidor antigo) */
  { const achados = [];
    for (const f of fs.readdirSync(EXT).filter((x) => /\.js$/.test(x))) {
      ler(f).split('\n').forEach((l, i) => { if (/(?:[?&'"`])k=['"`]?\s*\+|[?&]k=\$\{|[?&]key=['"`]?\s*\+/.test(l)) achados.push(f + ':' + (i + 1)); });
    }
    assert.ok(achados.length === 1 && /^tb-importacao\.js:\d+$/.test(achados[0]), 'chave montada no endereço fora do comChave: ' + achados.join(', '));
    /* e os três blocos de NF-e só falam com o nosso servidor pelo carteiro */
    for (const f of ['ct-nf.js', 'ct-mlfull.js']) assert.ok(!/\bfetch\(cfg\.(sp_)?servidor/.test(ler(f)) && /tbCarteiroDe\(cfg\.(sp_)?servidor, cfg\.(sp_)?chave\)\.pedir\(/.test(ler(f)), f + ': pedido ao nosso servidor fora do carteiro');
    const naNota = manifesto.content_scripts.find((c) => c.js.includes('ct-nf.js'));
    assert.ok(naNota.js.indexOf('tb-importacao.js') < naNota.js.indexOf('ct-nf.js') && naNota.js.indexOf('tb-importacao.js') < naNota.js.indexOf('ct-mlfull.js'), 'o carteiro (tb-importacao.js) carrega antes de quem o usa'); }

  /* ───────── 2) o fundo: o bg-toolbox.js só junta; o sinal diário roda nos dois navegadores ───────── */
  { const semComentario = ler('bg-toolbox.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').trim();
    const m = /^importScripts\(([\s\S]*)\);$/.exec(semComentario);
    assert.ok(m, 'o bg-toolbox.js só pode ter o importScripts: o Firefox NÃO roda este arquivo, então o que ele fizer sozinho não existe lá. Sobrou: ' + semComentario.slice(0, 160));
    const doChrome = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
    assert.deepStrictEqual(doChrome, manifesto.background.scripts, 'Chrome (importScripts) e Firefox (background.scripts) sobem os MESMOS arquivos, na mesma ordem');
    assert.ok(doChrome.includes('bg-vivo.js') && manifesto.background.service_worker === 'bg-toolbox.js', 'o sinal diário (bg-vivo.js) está nas duas listas');
    for (const f of doChrome) assert.ok(fs.existsSync(path.join(EXT, f)), 'arquivo do fundo que não existe: ' + f); }

  /* o bg-vivo.js de produção, num fundo de mentira */
  function fundo(guardado, o) {
    o = o || {};
    const st = Object.assign({}, guardado), idas = [], alarmes = [], ouvintes = [];
    const chrome = { storage: { local: { get: async (ks) => { const r = {}; for (const k of ks) if (k in st) r[k] = st[k]; return r; }, set: async (v) => { Object.assign(st, v); } } },
      runtime: { getManifest: () => ({ version: '9.9.9' }) },
      alarms: { create: (nome, c) => alarmes.push({ nome, c }), onAlarm: { addListener: (f) => ouvintes.push(f) } } };
    const fetch = async (url, opt) => { idas.push({ url, opt }); if (o.caiu) throw new TypeError('Failed to fetch'); return { ok: o.status ? o.status < 300 : true, status: o.status || 200 }; };
    const ctx = vm.createContext({ chrome, fetch, Date, JSON, String, Promise, console: { log() {}, warn() {}, error() {} } });
    vm.runInContext(ler('bg-vivo.js'), ctx, { filename: 'bg-vivo.js' });
    return { st, idas, alarmes, ouvintes };
  }
  const assenta = () => new Promise((ok) => setTimeout(ok, 30));
  const hoje = new Date().toISOString().slice(0, 10);
  { const f = fundo({ tb_empresa: 'amb' }); await assenta();
    assert.ok(f.idas.length === 1 && f.idas[0].url === 'https://mover-pedidos-aguardando-x-atendido.onrender.com/diagnostico/modulos/vivo' && f.idas[0].opt.method === 'POST', 'ao subir, o fundo avisa o servidor: ' + JSON.stringify(f.idas));
    assert.deepStrictEqual(JSON.parse(f.idas[0].opt.body), { empresa: 'amb', versao: '9.9.9' }, 'o sinal leva a empresa e a VERSÃO instalada (e nada mais: nenhuma chave)');
    assert.ok(!/key|chave/i.test(JSON.stringify(f.idas[0].opt.headers)), 'o sinal não leva chave');
    assert.strictEqual(f.st.tb_hb_dia, hoje, 'o dia do sinal fica anotado');
    assert.ok(f.alarmes.length === 1 && f.alarmes[0].nome === 'tb-heartbeat' && f.alarmes[0].c.periodInMinutes === 240 && f.ouvintes.length === 1, 'o despertador (4 h) fica armado: o fundo dorme e acorda por ele');
    f.ouvintes[0]({ name: 'tb-heartbeat' }); await assenta();
    assert.strictEqual(f.idas.length, 1, 'no mesmo dia não manda de novo');
    f.st.tb_hb_dia = '2026-01-01'; f.ouvintes[0]({ name: 'outro' }); await assenta();
    assert.strictEqual(f.idas.length, 1, 'despertador de outro módulo não é o do sinal');
    f.ouvintes[0]({ name: 'tb-heartbeat' }); await assenta();
    assert.strictEqual(f.idas.length, 2, 'no dia seguinte, o despertador manda de novo'); }
  { const f = fundo({}); await assenta(); assert.strictEqual(f.idas.length, 0, 'sem empresa escolhida não há o que avisar'); }
  { const f = fundo({ tb_empresa: 'good' }, { status: 500 }); await assenta(); assert.ok(f.idas.length === 1 && !f.st.tb_hb_dia, 'o servidor não recebeu (500): o dia NÃO é anotado — tenta de novo no próximo despertador'); }
  { const f = fundo({ tb_empresa: 'good' }, { caiu: true }); await assenta(); assert.ok(f.idas.length === 1 && !f.st.tb_hb_dia, 'sem rede: idem, e nada estoura'); }
  { const f = fundo({ tb_empresa: 'girassol', tb_hb_dia: hoje }); await assenta(); assert.strictEqual(f.idas.length, 0, 'já avisou hoje (o fundo acordou de novo): não repete'); }

  /* ───────── 3) o texto do servidor entra como TEXTO ───────── */
  const RUIM = '<img src=x onerror=alert(1)>';
  /* a tela da Shopee (shopee.js), inteira, num navegador de mentira */
  async function telaShopee(resposta) {
    const htmls = [], els = {};
    const mk = (id) => { const e = { id, value: '', disabled: false, _h: {}, filhos: [], textContent: '', className: '', addEventListener(t, f) { this._h[t] = f; }, appendChild(c) { this.filhos.push(c); } };
      let h = ''; Object.defineProperty(e, 'innerHTML', { get: () => h, set: (v) => { h = v; htmls.push(String(v)); } }); return e; };
    const pega = (id) => els[id] || (els[id] = mk(id));
    pega('key').value = 'CHAVE-DE-TESTE'; pega('emp').value = 'amb-checkout-offline';
    const idas = [];
    const ctx = vm.createContext({ console: { log() {}, warn() {}, error() {} }, Map, Array, JSON, String, Promise, encodeURIComponent, confirm: () => true,
      document: { getElementById: pega, createElement: () => mk('novo') },
      chrome: { storage: { local: { get: (ks, cb) => cb({ tb_empresa: 'amb' }), set() {} } }, permissions: { contains: async () => true, request: async () => true },
        cookies: { getAll: async () => [{ name: 'SPC_EC', value: 'a' }] } },
      fetch: async (url, opt) => { idas.push({ url, opt }); return resposta(); } });
    vm.runInContext(ler('tb-empresas.js'), ctx, { filename: 'tb-empresas.js' });
    vm.runInContext(ler('shopee.js'), ctx, { filename: 'shopee.js' });
    await pega('btn')._h.click();
    return { htmls, res: pega('res'), idas };
  }
  for (const [nome, resposta, tem] of [
    ['o servidor recusou', () => ({ ok: false, status: 500, json: async () => ({ erro: RUIM }) }), 'falhou: ' + RUIM],
    ['gravada sem confirmar', () => ({ ok: true, status: 200, json: async () => ({ ok: true, viva: false, teste: { motivo: RUIM } }) }), RUIM],
    ['erro de rede', () => { throw new Error(RUIM); }, 'erro: ' + RUIM]]) {
    const t = await telaShopee(resposta);
    assert.ok(!t.htmls.some((h) => h.includes('<img')), 'tela da Shopee (' + nome + '): o que o servidor diz foi montado como HTML: ' + JSON.stringify(t.htmls));
    assert.ok(t.res.filhos.length === 1 && t.res.filhos[0].className === 'err' && t.res.filhos[0].textContent.includes(tem), 'tela da Shopee (' + nome + '): o aviso aparece, como texto: ' + JSON.stringify(t.res.filhos.map((f) => f.textContent)));
    if (nome !== 'erro de rede') assert.ok(t.idas.length === 1 && /\/amb-checkout-offline\/shopee-sessao-cookies$/.test(t.idas[0].url) && t.idas[0].opt.headers['X-Admin-Key'] === 'CHAVE-DE-TESTE', 'tela da Shopee: a chave vai só no cabeçalho: ' + t.idas[0].url);
  }
  { const t = await telaShopee(() => ({ ok: true, status: 200, json: async () => ({ ok: true, viva: true }) }));
    assert.ok(t.res.filhos.length === 1 && t.res.filhos[0].className === 'ok' && /VIVA \(1 cookies\)/.test(t.res.filhos[0].textContent), 'tela da Shopee: o verde de sempre continua aparecendo'); }

  /* a tela do cookie do Bling (bling.js), inteira: a chave vai só no cabeçalho, pra empresa da instalação */
  { const els = {}, idas = [];
    const pega = (id) => els[id] || (els[id] = { id, value: '', textContent: '', _h: {}, addEventListener(t, f) { this._h[t] = f; } });
    const ctx = vm.createContext({ console: { log() {}, warn() {}, error() {} }, JSON, String, Promise, encodeURIComponent, navigator: { userAgent: 'UA-teste' },
      document: { getElementById: pega },
      chrome: { storage: { local: { get: (ks, cb) => cb({ tb_empresa: 'amb', tbBlingKey: 'CHAVE-DE-TESTE' }), set() {} } }, cookies: { getAll: async () => [{ name: 'PHPSESSID', value: 'abc' }] } },
      fetch: async (url, opt) => { idas.push({ url, opt }); return { ok: true, status: 200, json: async () => ({ ok: true, caracteres: 13, tem_phpsessid: true }) }; } });
    vm.runInContext(ler('tb-empresas.js'), ctx, { filename: 'tb-empresas.js' });
    vm.runInContext(ler('bling.js'), ctx, { filename: 'bling.js' });
    await pega('b')._h.click();
    assert.ok(idas.length === 1 && idas[0].url === 'https://mover-pedidos-aguardando-x-atendido.onrender.com/magalu/nf-full/cookie?empresa=amb' && idas[0].opt.method === 'POST', 'tela do cookie do Bling: o endereço vai sem a chave: ' + JSON.stringify(idas.map((i) => i.url)));
    assert.ok(idas[0].opt.headers['X-Admin-Key'] === 'CHAVE-DE-TESTE' && idas[0].opt.headers['Content-Type'] === 'application/json' && /cookie: PHPSESSID=abc\nuser-agent: UA-teste/.test(JSON.parse(idas[0].opt.body).texto), 'tela do cookie do Bling: a chave no cabeçalho, com o cookie e o navegador no corpo');
    assert.ok(/✅ Cookie salvo pra AMB/.test(pega('st').textContent), 'tela do cookie do Bling: o verde de sempre: ' + pega('st').textContent); }

  /* o resumo do Frágil (options.js › atualizarResumo — a função de produção, tirada do arquivo) */
  { const fonte = ler('options.js'), ini = fonte.indexOf('function atualizarResumo('), fim = fonte.indexOf('\n}\n', ini);
    assert.ok(ini >= 0 && fim > ini, 'não achei a atualizarResumo no options.js');
    const alvo = { innerHTML: '' };
    const atualizarResumo = new Function('$resumo', fonte.slice(ini, fim + 2) + '\nreturn atualizarResumo;')(alvo);
    atualizarResumo({ skus: { A: 1, B: 2 }, config: { mensagemPadrao: RUIM + ' "aspas" & cia', tempoMinimoSegundos: 3, repetirVoz: true } }, null, 'https://x/"><b>y');
    assert.ok(!alvo.innerHTML.includes('<img') && alvo.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt; &quot;aspas&quot; &amp; cia'), 'Frágil: a mensagem que vem do servidor entra escapada: ' + alvo.innerHTML);
    assert.ok(alvo.innerHTML.includes('https://x/&quot;&gt;&lt;b&gt;y') && !alvo.innerHTML.includes('"><b>y'), 'Frágil: o endereço digitado entra escapado');
    assert.ok(/<b>SKUs em cache:<\/b> 2/.test(alvo.innerHTML) && /<b>Tempo mínimo do botão OK:<\/b> 3s/.test(alvo.innerHTML) && /<b>Repetir voz:<\/b> Sim/.test(alvo.innerHTML) && /<i>nunca<\/i>/.test(alvo.innerHTML), 'Frágil: o resumo continua com a forma de sempre: ' + alvo.innerHTML); }

  /* o painel de respostas (ct-respostas.js): o erro de carregar entra por textContent */
  { const r = ler('ct-respostas.js');
    assert.ok(!/innerHTML\s*=\s*`[^`]*\$\{\s*e\.message/.test(r), 'respostas: o erro (que traz pedaço da resposta do servidor) não pode ser montado como HTML');
    assert.ok(/aviso\.textContent = '❌ Erro ao carregar: ' \+ \(\(e && e\.message\) \|\| e\);/.test(r) && /body\.appendChild\(aviso\);/.test(r), 'respostas: o aviso de erro entra como texto'); }

  /* ───────── 4) o nome e a versão ───────── */
  assert.strictEqual(manifesto.action.default_title, 'Toolbox', 'o nome no ícone é da extensão das três empresas, não de uma');
  { const v = manifesto.version.split('.').map(Number);
    assert.ok(v[0] > 2 || (v[0] === 2 && (v[1] > 1 || (v[1] === 1 && v[2] >= 68))), 'a versão da Toolbox sobe com a mudança (o dono confere no menu do ícone): ' + manifesto.version); }

  console.log('ok — revisão geral da Toolbox: a chave de admin vai no cabeçalho (pelo endereço só com o servidor antigo, decidido numa leitura; o que grava não repete), o sinal diário roda no Chrome e no Firefox, e o texto do servidor entra como texto');
})().catch((e) => { console.error('FALHOU:', e && e.message); process.exit(1); });
