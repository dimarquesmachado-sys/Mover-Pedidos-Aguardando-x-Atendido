'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   🚫 O PRODUTO EXCLUÍDO NO BLING QUE NUNCA FOI CONTADO (30/12/2026) — o dono: "Nunca pode ter produto no WMS q não esteja vinculado no Bling. Nunca!" … a etiqueta velha era aceita e o aviso só
   vinha na conferência da noite: "ok arruma". As peças de PRODUÇÃO: a busca (lib/checkout/rotas-catalogo e produtos), a pergunta antes de contar (cadastro-antes-de-contar), a rota da contagem
   (rotas-galpao-local), a pergunta do kit (rotas-contagem) e a entrada da nota (rotas-galpao-entradas); só o Bling é falso.
   ═══════════════════════════════════════════════════════════════════════════════ */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { semCadastro } = require('../lib/checkout/cadastro-antes-de-contar'), SC = require('../lib/galpao-sem-cadastro'), V = require('../lib/checkout/galpao-vizinha');
console.warn = () => {}; const log = console.log, raiz = path.join(__dirname, '..');
const A = '7898680302803', B = '7898680307983';

/* o Bling: a busca por código e por EAN não mostra o excluído, a não ser com criterio=5 (como o de verdade) */
function bling(CAT) {
  const g = { CAT, urls: [], fora: null };
  g.get = async (u) => {
    g.urls.push(u); if (g.fora && g.fora.test(u)) return { ok: false, status: 503 };
    const det = /^\/produtos\/(\d+)$/.exec(u), q = new URLSearchParams(u.split('?')[1] || ''), vivos = g.CAT.filter((x) => x.situacao !== 'E' || q.get('criterio') === '5'), linha = (x) => ({ id: x.id, codigo: x.codigo, situacao: x.situacao, formato: x.formato });
    if (det) { const x = g.CAT.find((y) => String(y.id) === det[1]); return x ? { ok: true, data: { data: Object.assign({}, x) } } : { ok: false, status: 404 }; }
    if (!/^\/produtos\?/.test(u)) return { ok: true, data: { data: [] } };
    return { ok: true, data: { data: (q.has('codigo') ? vivos.filter((x) => x.codigo === q.get('codigo')) : q.has('gtins[]') ? vivos.filter((x) => x.gtin === q.get('gtins[]')) : []).map(linha) } };
  };
  return g;
}
const P = (id, codigo, gtin, o) => Object.assign({ id, codigo, nome: 'Produto ' + codigo, gtin, situacao: 'A', formato: 'S' }, o);
const json = (res, st, c) => { res.st = st; res.c = c; };

/* a busca de uma empresa */
function busca(empresa, CAT) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'excluido-')), IDX = path.join(dir, 'idx.json'), g = bling(CAT);
  const readJson = (f, v) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return v; } }, writeJson = (f, x) => fs.writeFileSync(f, JSON.stringify(x)), lerIndiceEan = () => readJson(IDX, {});
  const Pr = require('../lib/checkout/produtos').criar({ tag: 'T', base: { blingGet: g.get, sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan, writeJson, readJson, EAN_INDEX_FILE: IDX, CACHE_DIR: dir } });
  const h = require('../lib/checkout/rotas-catalogo').criar(Object.assign({}, Pr, { empresa, json, blingGet: g.get, ehAdmin: () => true, skuEanCache: () => ({}), lerIndiceEan, locCache: () => ({}), indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}), CACHE_DIR: dir }));
  const pref = require('../lib/checkout/config-empresa').prefixoDe(empresa);
  g.bipar = async (q, mais) => { const r = {}; g.urls.length = 0; await h({ headers: {} }, r, { pathname: pref + '/buscar-produto', searchParams: new URLSearchParams('q=' + q + (mais == null ? '&vizinha=1' : mais)) }, 'GET'); return r.c; };
  g.exclui = (id) => { g.CAT.find((x) => x.id === id).situacao = 'E'; Pr.limparProdCache(); }; g.limpa = () => Pr.limparProdCache(); g.dir = dir; g.indice = lerIndiceEan;
  return g;
}

(async () => {
  console.log = () => {};
  /* 1. a pergunta: só o que se sabe barra */
  { const g = bling([P(1, 'VIVO', A), P(2, 'MORTO', B, { situacao: 'E' }), P(3, 'PARADO', '', { situacao: 'I' })]);
    assert.deepStrictEqual([await semCadastro('VIVO', g.get), await semCadastro('PARADO', g.get), await semCadastro('', g.get), await semCadastro('X')], [null, null, null, null]);
    const m = await semCadastro('MORTO', g.get), s = await semCadastro('NUNCA', g.get); assert.deepStrictEqual([m.motivo, s.motivo], ['excluido', 'sumiu']); assert.ok(/MORTO: o cadastro foi EXCLUÍDO no Bling.*nada foi lançado/.test(m.erro) && /NUNCA: não existe cadastro/.test(s.erro));
    g.fora = /./; assert.strictEqual(await semCadastro('MORTO', g.get), null, 'o Bling fora do ar não segura o galpão'); assert.strictEqual(await Promise.race([semCadastro('MORTO', () => new Promise(() => {}), 20), new Promise((ok) => setTimeout(() => ok('preso'), 1500))]), null, 'nem o que não responde'); assert.strictEqual(await semCadastro('MORTO', async () => { throw new Error('x'); }), null); }

  /* 2. o bipe do WMS: a etiqueta do excluído diz que foi excluído, e nada dele volta pro índice */
  { let g = busca('ambtotal', [P(1, 'VELHO', A), P(2, 'OUTRO', '7890000000011')]); assert.strictEqual((await g.bipar(A)).produto.sku, 'VELHO'); g.exclui(1);
    for (const q of [A, 'VELHO', 'velho']) { const r = await g.bipar(q); assert.deepStrictEqual([r.ok, r.produto.sku, /EXCLUÍDO no Bling/.test(r.produto.excluido)], [true, 'VELHO', true], q); assert.ok(g.urls.length <= 6, 'sem varrer o Bling: ' + g.urls); }
    SC.gravar(g.dir, { skus: { VELHO: { sku: 'VELHO', id: '1', motivo: 'sumiu', virou: { sku: 'CERTO' } } }, suspeitos: {} }); assert.strictEqual((await g.bipar(A)).produto.excluido, SC.recado(SC.ler(g.dir).skus.VELHO), 'o marcado: o recado do registro');
    assert.ok(!('excluido' in (await g.bipar('OUTRO')).produto)); assert.strictEqual((await g.bipar('NADA-DISSO')).ok, false);
    /* as outras telas (o checkout, o Devoluções: a peça que volta pode ser de um produto já excluído) seguem como eram */
    for (const m of ['', '&so_indice=1', '&so_indice=1&vizinha=1']) { const r = await g.bipar(A, m); assert.deepStrictEqual([r.produto.sku, 'excluido' in r.produto], ['VELHO', false], m); }
    /* o EAN passou pra outro produto, vivo: abre o vivo */
    g.CAT[1].gtin = A; g.limpa(); { const r = await g.bipar(A); assert.deepStrictEqual([r.produto.sku, 'excluido' in r.produto], ['OUTRO', false]); }
    /* excluído e refeito com o MESMO SKU e outro EAN (o KJDD-E-076-GOLD): a etiqueta velha abre o de agora, e a tela diz que o código não confere */
    g = busca('ambtotal', [P(1, 'GOLD', A)]); await g.bipar(A); g.exclui(1); g.CAT.push(P(9, 'GOLD', B)); { const r = await g.bipar(A); assert.deepStrictEqual([r.produto.id, r.produto.ean_bling, 'excluido' in r.produto], [9, B, false]);
      assert.ok(require('../lib/checkout/painel/ean-bling-galpao').conferir(A, r.produto).lido === A); } }

  /* 3. com a vizinha: o excluído daqui não esconde o vivo de lá, nem vira opção; e o excluído de lá vem com o nome dela */
  { const eu = busca('girassol', [P(1, 'LUZ', A), P(5, 'SO-MEU', '7890000000028')]), ela = busca('good', [P(11, 'LUZ', B), P(12, 'DELA', '7890000000035')]); assert.ok(V.de('girassol'), 'o par do galpão');
    await eu.bipar(A, '&vizinha=1&empresa=girassol'); eu.exclui(1); { const r = await eu.bipar(A, '&vizinha=1&empresa=girassol'); assert.ok(/EXCLUÍDO/.test(r.produto.excluido) && !r.produto.empresa); }
    ela.CAT[0].gtin = A; await ela.bipar(A, '&vizinha=1&empresa=good'); { const r = await eu.bipar(A); assert.deepStrictEqual([r.produto.id, r.produto.empresa, 'ambas' in r, 'mesmo_sku_aqui' in r, 'excluido' in r.produto], [11, 'good', false, false, false], JSON.stringify(r)); }
    await ela.bipar('7890000000035', '&vizinha=1&empresa=good'); ela.exclui(12); for (const m of ['&vizinha=1', '&vizinha=1&empresa=good']) { const r = await eu.bipar('7890000000035', m); assert.ok(r.produto.sku === 'DELA' && r.produto.empresa === 'good' && /EXCLUÍDO/.test(r.produto.excluido), m + JSON.stringify(r)); } }
  /* (Codex #2605) o excluído de uma empresa e o vivo da outra, ainda fora do índice dela: acha o vivo, dos dois lados */
  for (const [de, em] of [['girassol', 'good'], ['good', 'girassol']]) { const eu = busca(de, [P(1, 'LUZ', A)]), ela = busca(em, [P(21, 'NOVA', A)]); await eu.bipar(A, '&vizinha=1&empresa=' + de); eu.exclui(1); const r = await eu.bipar(A); assert.deepStrictEqual([r.produto.sku, r.produto.empresa, 'excluido' in r.produto], ['NOVA', em, false], JSON.stringify(r));
    const x = await ela.bipar(A, '&vizinha=1'); assert.deepStrictEqual([x.produto.sku, 'excluido' in x.produto], ['NOVA', false]); }
  { const eu = busca('girassol', [P(1, 'NOVA', A)]), ela = busca('good', [P(21, 'LUZ', A)]); await ela.bipar(A, '&vizinha=1&empresa=good'); ela.exclui(21); const r = await eu.bipar(A); assert.deepStrictEqual([r.produto.sku, r.produto.empresa || null, 'excluido' in r.produto], ['NOVA', null, false], 'o excluído é da vizinha, o vivo é daqui: ' + JSON.stringify(r)); }
  log('ok  o bipe diz que foi excluído, e acha o vivo quando tem');

  /* 4. a contagem e a caixa com código, pela rota: recusa e nada grava; o Bling fora do ar segue como antes; o que já tem lugar não pergunta */
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'excluido-loc-')); process.env.GALPAO_ENDERECOS_FILE = path.join(dir, 'end.json'); const G = require('../lib/galpao-enderecos'); G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
    const g = bling([P(1, 'VIVO', A), P(2, 'MORTO', B, { situacao: 'E' })]), readJson = (f, v) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return v; } };
    const kit = require('../lib/checkout/rotas-contagem').criar({ prefixo: '/g', json, validarSessao: () => ({ nome: 'joao' }), lerIndiceEan: () => ({}), getIdxStatus: () => ({}), CACHE_DIR: dir, readJson, writeJson: () => true, readBody: async () => ({}), ehAdmin: () => false, lerAdmins: () => [], PAUSA_MS: 0,
      sleep: async () => {}, blingWrite: async () => ({ ok: false }), produtoDetalhe: async () => null, localizacaoDeProduto: () => '', locCache: () => ({}), marca: require('../amb-checkout-offline/painel-marca'), empresa: { pasta: 'amb-checkout-offline', envDeposito: 'X' }, blingGet: g.get }).ehKitNoBling;
    const h = require('../lib/checkout/rotas-galpao-local').criar({ prefixo: '/x', json, readBody: async (q) => q.corpo, validarSessao: () => ({ nome: 'lucas' }), marca: { LOGO: 'x', PREFIXO: '/x', NOME: 'X' }, readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'm.json'), CONFERIDOS_FILE: path.join(dir, 'c.json'),
      ehKitNoBling: kit, salvarLocalizacao: async (sku, loc) => ({ ok: true, sku, localizacao: loc }), blingGet: g.get, blingEsperaMs: 50, refEsperaMs: 50, agora: () => Date.now(), empresaId: 'x', empresaNome: 'X', vizinha: () => null, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), souAdmin: () => false });
    const pede = async (rota, corpo) => { const r = { writeHead(s) { this.st = s; }, end() {} }; await h({ headers: { cookie: 'u' }, corpo }, r, new URL('http://x/x' + rota), 'POST'); return r; }, conta = (sku, qtd) => pede('/localizacao-definir', { codigo: 'A-01-01-01', sku, qtd, produto: { nome: sku } });
    const E = require('../lib/galpao-estoque').criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), tem = (s) => E.ondeEsta(s).total;
    for (const s of ['MORTO', 'NUNCA']) { const r = await conta(s, 3); assert.deepStrictEqual([r.st, r.c.ok, r.c.sem_cadastro, tem(s)], [400, false, true, 0], JSON.stringify(r.c)); }
    assert.strictEqual((await conta('VIVO', 3)).st, 200); assert.strictEqual(tem('VIVO'), 3); assert.ok(!g.urls.some((u) => /criterio=5.*VIVO|VIVO.*criterio=5/.test(u)), 'o vivo não custa nada a mais');
    { const r = await pede('/localizacao-caixa-nova', { codigo: 'A-01-01-02', conteudo: { sku: 'MORTO', pecas: 10, medida: { l: 40, a: 30, p: 20 }, produto: { nome: 'x' } }, pedido: 'pedido-0001' }); assert.ok(r.c.ok === false && tem('MORTO') === 0, JSON.stringify(r.c)); }
    g.fora = /./; { const r = await conta('MORTO', 3); assert.deepStrictEqual([r.st, r.c.kit_nao_conferido, tem('MORTO')], [200, true, 3], 'o Bling fora do ar: entra, e a conferência da noite pega'); } g.fora = null;
    g.urls.length = 0; assert.strictEqual((await conta('MORTO', 2)).st, 200, 'o que já tem lugar segue a trava do que está marcado (cadastro-excluido)'); assert.ok(!g.urls.some((u) => /criterio=5/.test(u))); }
  log('ok  a contagem e a caixa com código recusam na hora');

  /* 5. a entrada da nota: o excluído não entra; o código que o Bling não conhece (o do fornecedor) segue entrando, e o Bling fora do ar também */
  { const g = bling([P(1, 'VIVO', A), P(2, 'MORTO', B, { situacao: 'E' })]), get0 = g.get, itens = ['VIVO', 'MORTO', 'DO-FORNECEDOR'].map((codigo) => ({ codigo, descricao: codigo, unidade: 'PC', quantidade: 10, cfop: '3101' })); let n = 0;
    const outra = async (its) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'excluido-nf-')), nota = { id: 12, numero: '012', serie: 1, tipo: 0, situacao: 6, dataEmissao: '2026-12-29 20:26:02' };
      const blingGet = async (u, ...r) => (/^\/nfe\?tipo=0&situacao=6&/.test(u) && /pagina=1$/.test(u) ? { ok: true, status: 200, data: { data: [nota] } } : u === '/nfe/12' ? { ok: true, status: 200, data: { data: Object.assign({}, nota, { situacao: { valor: 6 }, itens: its.slice() }) } } : get0(u, ...r));
      const h = require('../lib/checkout/rotas-galpao-entradas').criar({ prefixo: '/x', json, readBody: async (q) => q.corpo, validarSessao: () => ({ nome: 'lucas' }), CACHE_DIR: dir, blingGet, empresaId: 'x', agora: () => Date.parse('2026-12-30T18:00:00Z'), souAdmin: () => false, marca: { NOME: 'X' }, avisarAdmin: async () => ({ ok: true }), depoisDaEntrada: async () => null,
        ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }), conferirPeso: async () => ({ passa: true }) });
      const pede = async (m, rota, corpo) => { const r = {}; await h({ headers: { cookie: 'u' }, corpo }, r, new URL('http://x/x' + rota), m); return r; }; await pede('GET', '/guardar-notas'); await h.rodada();
      return { guarda: (o) => pede('POST', '/guardar-posicao', Object.assign({ nota: '12', codigo: 'A-01-01-01', qtd: 2, envio: 'gua-' + String(++n).padStart(8, '0') }, o)), E: require('../lib/galpao-estoque').criar({ arquivo: path.join(dir, 'galpao-estoque.json') }) }; };
    const h1 = await outra(itens), E = h1.E, guarda = (item) => h1.guarda({ item });
    { const r = await guarda(1); assert.deepStrictEqual([r.st, r.c.sem_cadastro, /MORTO.*EXCLUÍDO/.test(r.c.erro), E.ondeEsta('MORTO').total], [409, true, true, 0], JSON.stringify(r)); }
    for (const i of [0, 2]) assert.strictEqual((await guarda(i)).st, 200); g.urls.length = 0; assert.strictEqual((await guarda(0)).st, 200); assert.ok(!g.urls.some((u) => /criterio=5/.test(u)), 'o que já tem lugar não pergunta');
    /* (Codex #2605) dois guardam o mesmo item ao mesmo tempo, em posições diferentes: nunca mais do que a nota tem */
    itens.push({ codigo: 'VIVO-2', descricao: 'x', unidade: 'PC', quantidade: 10, cfop: '3101' }); g.CAT.push(P(4, 'VIVO-2', '')); const h2 = await outra(itens); { const rs = await Promise.all(['A-01-01-01', 'A-01-01-02'].map((codigo) => h2.guarda({ item: 3, codigo, qtd: 6 }))); assert.deepStrictEqual([rs.map((r) => r.st).sort(), h2.E.ondeEsta('VIVO-2').total], [[200, 409], 6]); }
    g.fora = /./; assert.strictEqual((await guarda(1)).st, 200); assert.strictEqual(E.ondeEsta('MORTO').total, 2); }
  log('ok  a entrada da nota recusa o excluído');

  /* 6. as duas telas que bipam pra lançar mostram o recado e não seguem (no navegador: conferido à parte) */
  for (const [f, re] of [['localizacao.html', /function escolher\(p\)\{\s*if \(p\.excluido\) \{ escolhido = null;[^\n]*msg\('msgAdd', p\.excluido, 'erro'\); return false; \}/], ['caixa-codigo.html', /function escolherProduto\(p, lido\)\{\s*if \(p\.excluido\) \{ dizer\(p\.excluido, 'erro'\); som\(false\); return; \}/]]) assert.ok(re.test(fs.readFileSync(path.join(raiz, 'lib/checkout/painel', f), 'utf8')), f);
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e && e.stack ? e.stack : e); process.exit(1); });
