'use strict';
/* 28/12/2026 — a coluna Custo da grade da Esteira no kit que acabou de nascer (o dono: "pq deu erro nessa esteira? é um produto KIT a maioria"): o que o
   Bling não deu, a extensão pergunta ao servidor (GET <checkout>/custo-do-produto). E o sinal "carregou" (tb-sinal.js), que acusava quebra à toa.
   Com as peças de produção: a rota, o fundo (bg-margem.js), a peça da grade (ct-esteira-margem.js) e as funções da grade (ct-esteira.js). */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const T = path.join(__dirname, '..', 'toolbox-extensao'), BG = require(path.join(T, 'bg-margem.js')), MC = require(path.join(T, 'ct-esteira-margem.js')), ROTA = require('../lib/checkout/rotas-margem-produto');
const ct = fs.readFileSync(path.join(T, 'ct-esteira.js'), 'utf8');
const trecho = (de, ate) => { const i = ct.indexOf(de), f = ct.indexOf(ate, i); assert.ok(i > 0 && f > i, 'o trecho ' + de); return ct.slice(i, f); };

(async () => {
  /* ═ a rota, nas três empresas ═ */
  { const antes = process.env.ADMIN_KEY; process.env.ADMIN_KEY = 'chave-do-teste'; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'custo-')); fs.writeFileSync(path.join(dir, '_custos.json'), JSON.stringify({ K5G: { id: 5, custo: 1.27 } }));
    const P = { 40: { id: 40, codigo: 'K40G', situacao: 'A', estrutura: { componentes: [{ produto: { id: 5 }, quantidade: 8 }] } }, 41: { id: 41, codigo: 'FURADO', situacao: 'A', estrutura: { componentes: [{ produto: { id: 71 }, quantidade: 1 }] } }, 71: { id: 71, codigo: 'SEMCUSTO', situacao: 'A' } };
    const blingGet = async (q) => { const m = q.match(/codigo=([^&]+)/); return { ok: true, data: { data: m ? Object.values(P).filter((p) => p.codigo === m[1].toUpperCase()) : P[q.split('/').pop()] } }; };
    for (const [emp, pre] of [['girassol', '/girassol-backup-offline'], ['good', '/good-checkout-offline'], ['amb', '/amb-checkout-offline']]) {
      const rota = ROTA.criar({ EMPRESA: emp, PREFIXO: pre, agora: () => Date.parse('2026-12-28T15:00:00Z'), json: (res, st, c) => { res.st = st; res.c = JSON.parse(JSON.stringify(c)); }, lerChaveAdmin: (r) => r.headers['x-admin-key'], validarSessao: () => null, deps: () => ({ CACHE_DIR: dir, blingGet, readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } } }) });
      const ch = async (qs, cab, met) => { const u = new URL('http://x' + pre + '/custo-do-produto' + qs), res = {}; const foi = await rota({ headers: cab || { 'x-admin-key': 'chave-do-teste' } }, res, u.pathname, met || 'GET', u); assert.strictEqual(foi, true); return res; };
      assert.deepStrictEqual((await ch('?sku=K40G')).c, { ok: true, empresa: emp, sku: 'K40G', custo: { valor: 10.16, fonte: 'a soma dos componentes do kit (8 × K5G)' } });
      assert.deepStrictEqual((await ch('?sku=K5G')).c.custo, { valor: 1.27, fonte: 'o custo atual do dashboard' });
      assert.deepStrictEqual((await ch('?sku=FURADO')).c.custo, { valor: null, motivo: 'o componente SEMCUSTO do kit está sem custo no dashboard e no Bling' });
      assert.deepStrictEqual([(await ch('?sku=K40G', {})).st, (await ch('?sku=')).st, (await ch('?sku=K40G', null, 'POST')).st], [404, 400, 405]); }
    fs.rmSync(dir, { recursive: true, force: true }); if (antes === undefined) delete process.env.ADMIN_KEY; else process.env.ADMIN_KEY = antes; }

  /* ═ o fundo da extensão ═ */
  assert.strictEqual(BG.tbCustoUrl('https://x.y/', 'amb-checkout-offline', { sku: 'K 40' }), 'https://x.y/amb-checkout-offline/custo-do-produto?sku=K%2040');
  for (const m of [null, {}, { sku: '' }, { sku: 'x'.repeat(81) }]) assert.strictEqual(BG.tbCustoUrl('https://x.y', 'amb-checkout-offline', m), null); assert.strictEqual(BG.tbCustoUrl('http://x.y', 'amb-checkout-offline', { sku: 'A' }), null);
  { let ouvinte; const pediu = [], ctx = { chrome: { runtime: { onMessage: { addListener: (f) => { ouvinte = f; } } }, storage: { local: { get: async () => ({ tb_empresa: 'amb', sceKey: 'segredo' }) } } }, tbFicha: () => ({ checkout: 'amb-checkout-offline' }), fetch: async (u, o) => { pediu.push([u, o.headers['X-Admin-Key']]); return { ok: true, status: 200, json: async () => ({ ok: true, custo: { valor: 10.16, fonte: 'f' } }) }; }, setTimeout, clearTimeout, AbortController, encodeURIComponent };
    ctx.self = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(T, 'bg-margem.js'), 'utf8'), ctx);
    const r = await new Promise((ok) => assert.strictEqual(ouvinte({ tipo: 'TB_CUSTO_DO_PRODUTO', sku: 'K40G' }, null, ok), true)); assert.strictEqual(r.dados.custo.valor, 10.16);
    assert.deepStrictEqual(pediu, [['https://mover-pedidos-aguardando-x-atendido.onrender.com/amb-checkout-offline/custo-do-produto?sku=K40G', 'segredo']]); assert.ok(!JSON.stringify(r).includes('segredo'), 'a chave não vai pra página'); assert.strictEqual(ouvinte({ tipo: 'OUTRO' }, null, () => {}), false); }

  /* ═ o custo que faltou ═ */
  const vazio = { custo: null, temFornecedor: false, erro: false }, kit = { sku: 'K40G', kit: true }, bom = { ok: true, dados: { custo: { valor: 10.16, fonte: 'a soma dos componentes do kit (8 × K5G)' } } };
  { let n = 0; const pedir = (r) => async (m) => { n++; assert.deepStrictEqual(m, { tipo: 'TB_CUSTO_DO_PRODUTO', sku: 'K40G' }); if (r instanceof Error) throw r; return r; }, f = (a, l, r, v) => MC.esteiraCustoQueFaltou(a, l, v || {}, pedir(r));
    assert.deepStrictEqual(await f(vazio, kit, bom), { custo: 10.16, temFornecedor: false, erro: false, doServidor: true, motivo: 'a soma dos componentes do kit (8 × K5G)' });
    assert.strictEqual((await f({ custo: null, temFornecedor: true, erro: true }, kit, bom)).erro, false, 'o kit com fornecedor zerado: vale a soma'); assert.strictEqual((await f(vazio, { sku: 'K40G' }, bom)).custo, 10.16, 'o produto simples sem fornecedor também pergunta'); assert.strictEqual(n, 3);
    for (const [a, l] of [[{ custo: 3, temFornecedor: true, erro: false }, kit], [{ custo: null, temFornecedor: true, erro: true }, { sku: 'K40G' }], [vazio, { sku: '', kit: true }]]) assert.strictEqual(await f(a, l, bom), a); assert.strictEqual(n, 3, 'com custo, com o cadastro errado ou sem SKU: não pergunta');
    assert.deepStrictEqual(await f(vazio, kit, { ok: true, dados: { custo: { valor: null, motivo: 'o componente X…' } } }), Object.assign({ motivo: 'o componente X…' }, vazio));
    /* o servidor fora: diz o porquê e não insiste nas outras linhas */
    for (const [r, porque] of [[null, 'o servidor não respondeu'], [new Error('x'), 'o servidor não respondeu'], [{ ok: false, motivo: 'falta a ADMIN_KEY na Central da Toolbox' }, 'falta a ADMIN_KEY na Central da Toolbox']]) { const v = {}; n = 0; assert.strictEqual((await f(vazio, kit, r, v)).motivo, porque); assert.strictEqual((await f(vazio, kit, bom, v)).motivo, porque); assert.strictEqual(n, 1); } }

  /* ═ a célula ═ */
  const real = (n) => 'R$ ' + n.toFixed(2).replace('.', ','), cel = (l) => MC.esteiraCelulaDoCusto(l, real);
  assert.deepStrictEqual(cel({ custo: 10.16, kit: true, custoFonte: 'servidor', custoMotivo: 'a soma dos componentes do kit (8 × K5G)' }), { texto: 'R$ 10,16', embaixo: 'soma do kit', titulo: 'O custo é a soma dos componentes do kit (8 × K5G)' });
  assert.deepStrictEqual([cel({ custo: 7, kit: true, custoFonte: 'servidor', custoMotivo: 'o custo do dashboard, hoje' }).embaixo, cel({ custo: 7, custoFonte: 'kit' }), cel({ custo: 7, custoFonte: 'simples' }).embaixo, cel({ custo: 7, custoFonte: 'cache' }).embaixo], ['dashboard', { texto: 'R$ 7,00', embaixo: 'kit', titulo: '' }, 'simples', 'simples']);
  assert.deepStrictEqual([cel({ custo: null, kit: true, custoMotivo: 'o componente X…' }), cel({ custo: null }), cel({ custo: null, custoMotivo: 'y' }).embaixo], [{ texto: '—', embaixo: 'falta custo', titulo: 'Sem custo: o componente X…' }, { texto: '—', embaixo: '', titulo: '' }, ''], 'o pai de variação sem custo segue só com o traço');

  /* ═ a grade: carregar os custos ═ */
  { const F = trecho('  async function buscarCustoProduto(idp) {', '  // sincroniza precos direto do painel');
    const roda = async (linhas, v3, resp, o) => { o = o || {}; const avisos = [], pediu = [], pintou = [], leu = [], est = { ger: 1 }; let foto = JSON.parse(JSON.stringify(linhas));
      const chrome = { runtime: { lastError: null, sendMessage: (m, cb) => { pediu.push(m.sku); cb(resp[m.sku]); } } };
      const bt = { style: {}, disabled: false }, tr = (i) => ({ querySelector: () => ({ set outerHTML(h) { pintou.push([Number(i), h]); } }), querySelectorAll: () => (o.celulas && o.celulas[i]) || [] });
      const wrap = { querySelector: (q) => { const m = /data-linha="(\d+)"/.exec(q); return m ? tr(m[1]) : null; } };
      const x = new Function('gradeDados', 'gradeSnapshot', 'document', 'gradeAviso', 'mapaComLimite', 'lerProdutoV3', 'precoNum', 'renderGrade', 'chrome', 'esteiraCustoQueFaltou', 'est', 'atualizarBtnSalvarGrade', 'celulaDoCusto', 'classeMargem', 'textoMargem', 'esteiraCanalDoMarketplace',
        'var pararPedido, _gradeGen = 1, _cadastros = { velho: 1 }, _filaDaMargem = "velha"; est.nova = function () { _gradeGen++; }; est.voltar = function (l) { gradeDados = l; }; est.dados = function () { return gradeDados; }; est.memoria = function () { return [_cadastros, _filaDaMargem, _custosCarregando]; };' + F + 'return { carregar: carregarCustosGrade, reler: relerCustosGrade };')(linhas, foto, { getElementById: (id) => (id === 'gradeWrap' ? wrap : id === 'gradeBtnCustos' ? bt : null) }, (t) => avisos.push(t),
        o.mapa || (async (l, n, f) => { for (const y of l) await f(y); }), async (id, novo) => { leu.push([id, novo]); if (o.durante) o.durante(id, est); if (v3[id] === 500) throw new Error('HTTP 500'); return v3[id]; }, Number, () => { est.desenhou = (est.desenhou || 0) + 1; est.noDesenho = linhas.map((l) => l.custo); }, chrome, MC.esteiraCustoQueFaltou, est, () => { est.salvar = (est.salvar || 0) + 1; },
        (r) => 'R$' + r.custo + (r.custoLendo ? '…' : ''), (c, p) => (p == null ? '' : c == null ? 'semcusto' : p < c * 1.1 ? 'below' : 'ok'), () => 'sem tabela', MC.esteiraCanalDoMarketplace);
      await x[o.reler ? 'reler' : 'carregar'](); return { linhas, avisos, pediu, pintou, leu, foto, bt, est }; };
    const L = () => [{ idp: '1', sku: 'K40G', kit: true, custo: null }, { idp: '2', sku: 'FURADO', kit: true, custo: null }, { idp: '3', sku: 'PAI', kit: false, custo: null }, { idp: '4', sku: 'FORN', kit: false, custo: null }, { idp: '5', sku: 'CAIU', kit: false, custo: null }, { idp: '6', sku: 'TINHA', kit: false, custo: 9 }].map((l) => Object.assign(l, { p: {}, custoLendo: true }));
    const forn = (c) => ({ fornecedores: [{ padrao: true, precoCusto: c }] }), V3 = { 1: { fornecedores: [] }, 2: {}, 3: {}, 4: forn(4.5), 5: 500, 6: forn(12) };
    const falta = (m) => ({ ok: true, dados: { custo: { valor: null, motivo: m } } }), RESP = { K40G: bom, FURADO: falta('o componente X do kit está sem custo'), PAI: falta('sem custo no dashboard') }, x = await roda(L(), V3, RESP);
    assert.deepStrictEqual(x.pediu, ['K40G', 'FURADO', 'PAI']); assert.deepStrictEqual(x.linhas.map((l) => [l.custo, l.custoFonte, !!l.custoBuscaFalhou]), [[10.16, 'servidor', false], [null, 'kit', false], [null, 'simples', false], [4.5, 'simples', false], [null, 'erro', true], [12, 'simples', false]], 'quem já tinha custo na grade é lido de novo');
    assert.deepStrictEqual(x.foto.map((l) => [l.custo, l.custoFonte, !!l.custoBuscaFalhou, l.custoLendo]), x.linhas.map((l) => [l.custo, l.custoFonte, !!l.custoBuscaFalhou, false]), 'o "cancelar tudo" não apaga o custo, nem o aviso de que ele não foi lido'); assert.strictEqual(x.foto[0].custoMotivo, 'a soma dos componentes do kit (8 × K5G)');
    const av = x.avisos.pop(); assert.match(av, /1 kit\(s\) sem custo - FURADO: o componente X do kit está sem custo · 1 sem fornecedor/); assert.match(av, /1 SKU\(s\) com FALHA .* clique em "Ler custos de novo"/);
    assert.deepStrictEqual([x.bt.disabled, x.bt.textContent, x.est.memoria()[2], x.est.salvar, x.est.desenhou], [false, '↻ Ler custos de novo', false, 1, undefined], 'o botão volta a valer, e a grade não é redesenhada (quem digita não perde o campo)'); assert.ok(x.leu.every((l) => l[1] === true));

    /* 28/12, o caso do dono: o K50G custava 12,70 (10 × 1,27) e foi corrigido pra 63,30. Nada fica guardado no navegador */
    assert.ok(!/lerCacheCusto|salvarCacheCusto|esteira_custo_cache'\]|Custos \(cache\)/.test(ct) && ct.includes("chrome.storage.local.remove('esteira_custo_cache')"), 'o custo voltou a ser guardado no navegador');
    assert.ok(/custo: null, custoFonte: null, custoMotivo: '', custoLendo: true,/.test(ct) && /gradeStatus\(''\);\n\s*carregarCustosGrade\(\);/.test(ct) && /_cadastros = \{\}; _filaDaMargem = null;   \/\* grade nova/.test(ct) && ct.includes("btnCustos.addEventListener('click', relerCustosGrade);"));
    const k = () => [{ idp: '9', sku: 'K50G', kit: true, custo: 12.7, custoFonte: 'kit', p: { SHOPEE: { preco: 169.9, promo: 60 }, X: { preco: 80 } } }], cel = (mk) => { const c = new Set(['ok']); return { dataset: { cellmk: mk }, c, classList: { remove: (...l) => l.forEach((y) => c.delete(y)), add: (y) => c.add(y) }, marg: { textContent: 'antes' }, querySelector() { return this.marg; } }; }, cels = [cel('SHOPEE'), cel('X')];
    const y = await roda(k(), { 9: forn(63.3) }, {}, { reler: true, celulas: [cels] });
    assert.deepStrictEqual([y.linhas[0].custo, y.linhas[0].custoFonte, y.est.noDesenho, y.est.desenhou], [63.3, 'kit', [null], 1], 'ler de novo limpa a coluna antes'); assert.deepStrictEqual(y.est.memoria(), [{}, null, false], 'o lucro de cada loja também é refeito');
    assert.deepStrictEqual(y.pintou.pop(), [0, 'R$63.3']); assert.deepStrictEqual([[...cels[0].c], cels[0].marg.textContent, [...cels[1].c], cels[1].marg.textContent], [['below'], 'antes', ['ok'], 'sem tabela'], 'o piso do Salvar passa a valer com o custo novo; o lucro do servidor não é apagado');
    const q = await roda([{ idp: '5', sku: 'CAIU', custo: 7, custoFonte: 'simples', p: {} }], V3, {}); assert.deepStrictEqual([q.linhas[0].custo, q.linhas[0].custoFonte, q.linhas[0].custoBuscaFalhou], [null, 'erro', true], 'não leu agora: o custo de antes não fica como se fosse o de hoje');
    /* PARAR no meio: o que não foi lido trava o Salvar; e a leitura termina */
    const z = await roda(L(), V3, RESP, { mapa: async (l, n, f) => { await f(l[0]); throw new Error('interrompido'); } }); assert.deepStrictEqual(z.linhas.map((l) => !!l.custoBuscaFalhou), [false, true, true, true, true, true]); assert.deepStrictEqual([z.est.memoria()[2], z.bt.disabled], [false, false]);
    /* "cancelar tudo" no meio da leitura: a grade que voltou recebe o custo. Outra grade aberta: esta não mexe nela */
    let volta = null; const w = await roda(k(), { 9: forn(63.3) }, {}, { durante: (id, est) => { volta = [{ idp: '9', sku: 'K50G', custo: null, custoLendo: true, p: {} }]; est.voltar(volta); } }); assert.deepStrictEqual([volta[0].custo, volta[0].custoLendo, w.pintou.pop()], [63.3, false, [0, 'R$63.3']]);
    const v = await roda(k(), { 9: forn(63.3) }, {}, { durante: (id, est) => est.nova() }); assert.deepStrictEqual([v.est.salvar, v.pintou.length, v.avisos], [undefined, 0, ['']]);
    /* a célula, com o texto de cada caso */
    const C = new Function('esteiraCelulaDoCusto', 'fmtBRL', 'escId', trecho('  function celulaDoCusto(row) {', '  function renderGrade() {') + 'return celulaDoCusto;')(MC.esteiraCelulaDoCusto, real, (t) => String(t).replace(/"/g, '&quot;'));
    assert.ok(/>…</.test(C({ custoLendo: true, custo: null })) && /SEM CUSTO/.test(C({ custo: null, custoErro: true })) && /R\$ 63,30<small>kit</.test(C({ custo: 63.3, custoFonte: 'kit', kit: true })) && /title="Sem custo: &quot;x">.*—/.test(C({ custo: null, custoMotivo: '"x' }))); }

  /* ═ o custo que veio do servidor não volta pra ele como "custo do fornecedor" (o servidor soma de novo, com o custo de agora) ═ */
  { const F = trecho('  function mandarMargem(msg) {', '  /* 2.1.40 — as margens abertas embaixo'), foi = [];
    for (const linha of [{ idp: '1', sku: 'A', custo: 10.16, custoFonte: 'servidor' }, { idp: '1', sku: 'A', custo: 7, custoFonte: 'simples' }]) await new Function('gradeDados', 'gradeLojaML', 'fetch', 'chrome', 'criarEsteiraCategorias', 'esteiraVolumeCm3', 'custoDoProdutoV3', 'setTimeout', F + 'return mandarMargem;')([linha], null, async () => ({ ok: true, json: async () => ({ data: { nome: 'N' } }) }), { runtime: { sendMessage: (m, cb) => { foi.push(m.cadastro.custo); cb({}); } } }, null, () => null, () => ({ custo: null }), () => 0)({ sku: 'A', precos: { shopee: 5 } });
    assert.deepStrictEqual(foi, [null, 7]); assert.ok(BG.tbMargemUrl('https://x.y', 'amb-checkout-offline', 'A', { ml: 5 }, '', { custo: null }).endsWith('ml=5'));
    const P = trecho('        pedir: function (row, a, canais) {', '        } });'), m2 = []; for (const row of [{ sku: 'A', custo: 10.16, custoFonte: 'servidor' }, { sku: 'A', custo: 7, custoFonte: 'kit' }]) await new Function('cadastroDaLinha', 'chrome', 'em', 'return {' + P + '}};')(async () => ({}), { runtime: { sendMessage: (m, cb) => { m2.push(m.cadastro.custo); cb({}); } } }, 'pct').pedir(row, 30, ['shopee']); assert.deepStrictEqual(m2, [null, 7]); }

  /* ═ o sinal: "carregou" só acusa quem ficou 15 segundos na página sem montar ═ */
  { const fonte = fs.readFileSync(path.join(T, 'tb-sinal.js'), 'utf8'), abrir = (guarda) => { const foi = [], rel = [], win = {}; const env = { window: win, JSON, Date, console, Blob: function (p) { this.t = p[0]; }, setTimeout: (f, ms) => { rel.push([f, ms]); }, navigator: { sendBeacon: (u, b) => { foi.push(JSON.parse(b.t).fase); return true; } }, fetch: async () => ({}), chrome: { runtime: { getManifest: () => ({ version: 'x' }) }, storage: { local: { get: (k, cb) => cb(Object.assign({ tb_empresa: 'amb' }, guarda)), set: (o) => Object.assign(guarda, o) } } } }; vm.createContext(env); vm.runInContext(fonte, env); return { s: (f) => win.tbSinalDeVida('esteira', f), deNovo: () => vm.runInContext(fonte, env), foi, rel, passa: () => rel.splice(0).forEach((r) => r[0]()) }; };
    const dia = {}; let p = abrir(dia); p.s('carregou'); assert.deepStrictEqual([p.foi, p.rel.map((r) => r[1])], [[], [15000]], 'fechou antes dos 15 s: nada foi');
    p = abrir(dia); p.s('carregou'); p.s(); assert.deepStrictEqual(p.foi, ['montou']); p.passa(); assert.deepStrictEqual(p.foi, ['montou'], 'montou: não acusa'); p.s('carregou'); assert.strictEqual(p.rel.length, 0);
    p = abrir(dia); p.s('carregou'); p.s('carregou'); assert.strictEqual(p.rel.length, 1); p.passa(); assert.deepStrictEqual(p.foi, ['carregou'], 'a quebra de verdade continua acusando no mesmo dia'); p.s(); assert.deepStrictEqual(p.foi, ['carregou', 'montou'], 'montou tarde: desfaz a acusação, mesmo já tendo ido um montou hoje'); p.s(); assert.strictEqual(p.foi.length, 2, 'e volta a ser um por dia');
    p = abrir(dia); p.s('carregou'); p.passa(); assert.deepStrictEqual(p.foi, [], 'uma acusação por dia');
    /* (Codex, #2300) o arquivo entra duas vezes na lista de produtos (o bloco geral e o da Esteira): a 2ª entrada não esquece quem montou, nem abre outro relógio, nem perde a acusação */
    p = abrir({}); p.s('carregou'); p.s(); p.deNovo(); p.passa(); assert.deepStrictEqual(p.foi, ['montou']); p.s('carregou'); assert.strictEqual(p.rel.length, 0);
    p = abrir({}); p.s('carregou'); p.deNovo(); p.s('carregou'); assert.strictEqual(p.rel.length, 1); p.s(); p.passa(); assert.deepStrictEqual(p.foi, ['montou'], 'montou pela 2ª entrada: o relógio da 1ª não acusa');
    { const d = { tb_sinal_esteira_montou: new Date().toISOString().slice(0, 10) }; p = abrir(d); p.s('carregou'); p.passa(); p.deNovo(); p.s(); assert.deepStrictEqual(p.foi, ['carregou', 'montou'], 'a acusação feita antes da 2ª entrada também se desfaz'); } }
  console.log('✓ o custo do kit na grade: a rota nas três, o fundo sem expor a chave, a célula, o carregar, o que não volta pro servidor — e o sinal que não acusa à toa');
})().catch((e) => { console.error(e); process.exit(1); });
