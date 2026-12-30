'use strict';
/* QUAL É O PRODUTO DESTE CÓDIGO (lib/checkout/cadastro-do-sku, 29/12/2026) — e quem usa a resposta.

   O filtro `?codigo=` do Bling já voltou, na mão do dono, com produto que não tem nada a ver, e um código pode ter dois cadastros
   (o de agora e um excluído). Aqui o Bling de mentira faz essas coisas, e cada tela de produção é chamada de verdade:
     A. a regra sozinha;
     B. a gravação da localização no Bling: só no produto certo, ou não grava e diz por quê;
     C. a busca do produto (bipe, separação, Mapeamento): nunca o detalhe de outro produto;
     D. o EAN e a localização dos itens da separação;
     E. o saldo que o chat e o conector respondem;
     F. a contagem: é kit? qual o saldo? (a divergência fica gravada);
     G. o estoque ao vivo dos itens do pedido. */

const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const C = require('../lib/checkout/cadastro-do-sku');

const OUTRO = { id: 1, codigo: 'KJDD-1', nome: 'Outro produto', situacao: 'A', gtin: '7890000000011', estoque: { saldoVirtualTotal: 99, localizacao: 'Z-09' } };
const CERTO = { id: 2, codigo: 'ABC', nome: 'O certo', situacao: 'A', gtin: '7890000000028', estoque: { saldoVirtualTotal: 5, localizacao: 'A-01' } };
const PREFIXO = { id: 3, codigo: 'ABC-1000', nome: 'Começa igual', situacao: 'A' };
const EXCLUIDO = { id: 4, codigo: 'ABC', nome: 'O apagado', situacao: 'E', gtin: '7890000000035', estoque: { saldoVirtualTotal: 77, localizacao: 'X-07' } };
const INATIVO = { id: 5, codigo: 'ABC', nome: 'O parado', situacao: 'I' };
const GEMEO = { id: 6, codigo: 'ABC', nome: 'O repetido', situacao: 'A' };
const MINUSCULO = { id: 7, codigo: 'abc', nome: 'O minúsculo', situacao: 'A' };

(async () => {
  /* ── A. a regra ── */
  const id = (p) => (p ? p.id : null);
  for (const [nome, lista, certo, provavel, motivo] of [
    ['o certo não é o 1º', [OUTRO, PREFIXO, CERTO], 2, 2, null],
    ['só veio outro produto', [OUTRO, PREFIXO], null, null, /outro produto/],
    ['o excluído na frente do ativo', [EXCLUIDO, CERTO], 2, 2, null],
    ['só o excluído', [EXCLUIDO], null, null, /excluído/],
    ['o inativo na frente do ativo', [INATIVO, CERTO], 2, 2, null],
    ['só o inativo', [INATIVO], 5, 5, null],
    ['dois válidos', [CERTO, GEMEO], null, 2, /há 2 cadastros/],
    ['o mesmo cadastro duas vezes', [CERTO, CERTO], 2, 2, null],
    ['letra por letra antes da caixa diferente', [MINUSCULO, CERTO], 2, 2, null],
    ['só na caixa diferente', [MINUSCULO], 7, 7, null],
    ['o código igual sem id', [{ codigo: 'ABC' }], null, null, /outro produto/],
    ['lista vazia', [], null, null, null],
    ['o que não é lista', null, null, null, null],
    ['lixo na lista', [null, 'x', CERTO], 2, 2, null],
  ]) {
    const r = C.escolher(lista, 'ABC');
    assert.deepStrictEqual([id(r.produto), id(r.provavel)], [certo, provavel], nome);
    if (motivo) assert.ok(motivo.test(r.motivo), nome + ': ' + r.motivo); else assert.strictEqual(r.motivo, null, nome);
  }
  assert.strictEqual(C.escolher([CERTO], '').produto, null, 'sem SKU não há produto');
  assert.strictEqual(C.escolher([{ id: 8, codigo: '' }], '').produto, null, 'produto sem código não é o de um SKU vazio');
  /* o Plano de Compra segue com a trava da página cheia (10) */
  assert.deepStrictEqual([id(C.cadastroDoSku([CERTO].concat(Array(9).fill(PREFIXO)), 'ABC').produto), id(C.cadastroDoSku([CERTO, PREFIXO], 'ABC').produto)], [null, 2]);
  assert.strictEqual(require('../lib/checkout/plano-compra-saldos').cadastroDoSku, C.cadastroDoSku, 'a regra é uma só');

  /* ── B. a gravação da localização ── */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cad-sku-'));
  const gravar = async (lista) => {
    const pedidos = [], escritas = [], guardada = {};
    const S = require('../lib/checkout/rotas-separacao').criar({ prefixo: '/g', tag: 'T', json: () => {}, readBody: async () => ({}), readJson: () => [], writeJson: () => {},
      blingGet: async (u) => { pedidos.push(u); return { ok: true, status: 200, data: { data: lista } }; },
      blingWrite: async (m, u, corpo) => { escritas.push([m, u, corpo.estoque.localizacao]); return { ok: true }; },
      lerReservas: () => ({}), locCache: () => guardada, localizacaoDeProduto: () => '', salvarLoc: () => {}, montarSeparacao: () => ({}), montarSeparacaoPorPedido: () => ({}),
      RESERVAS_FILE: path.join(tmp, 'r.json'), LOC_LOG_FILE: path.join(tmp, 'l.json') });
    const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
    try { return { r: await S.salvarLocalizacao('ABC', 'B-02', 'joao'), escritas, guardada, pedidos }; } finally { console.log = log; console.warn = warn; }
  };
  let g = await gravar([OUTRO, EXCLUIDO, CERTO]);
  assert.deepStrictEqual([g.r.ok, g.escritas, g.guardada.ABC], [true, [['PATCH', '/produtos/2', 'B-02']], 'B-02'], 'a localização vai pro produto do código, não pro 1º da lista');
  assert.deepStrictEqual(g.pedidos, ['/produtos?codigo=ABC&limite=100'], 'uma consulta só, com espaço pro certo aparecer');
  for (const [nome, lista, erro] of [['outro produto', [OUTRO], /nada foi gravado: o Bling devolveu outro produto/], ['só o excluído', [EXCLUIDO], /nada foi gravado: o cadastro deste código está excluído/],
    ['dois válidos', [CERTO, GEMEO], /nada foi gravado: há 2 cadastros/], ['nenhum', [], /não encontrado/]]) {
    g = await gravar(lista);
    assert.deepStrictEqual([g.r.ok, g.escritas, 'ABC' in g.guardada], [false, [], false], nome + ': gravou sem saber em quem');
    assert.ok(erro.test(g.r.erro), nome + ': ' + g.r.erro);
  }

  /* ── C. a busca do produto ── */
  const porId = (n) => [OUTRO, CERTO, PREFIXO, EXCLUIDO, INATIVO, GEMEO].find((p) => String(p.id) === String(n)) || null;
  const produtosDe = (blingGet, extra) => require('../lib/checkout/produtos').criar({ tag: 'T', base: Object.assign({ sleep: async () => {}, PAUSA_MS: 0, blingGet, lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x' }, extra) });
  const buscar = async (respostas, q) => {
    const vistos = [];
    const blingGet = async (u) => {
      vistos.push(u);
      const d = /^\/produtos\/(\d+)$/.exec(u); if (d) return { ok: true, data: { data: porId(d[1]) } };
      const m = /^\/produtos\?codigo=([^&]+)/.exec(u); if (m) return { ok: true, data: { data: respostas[decodeURIComponent(m[1])] || [] } };
      return { ok: true, data: { data: [] } };
    };
    const P = produtosDe(blingGet); let corpo = null;
    const h = require('../lib/checkout/rotas-catalogo').criar({ prefixo: '/g', json: (res, st, b) => { corpo = b; }, readBody: async () => ({}), readJson: (f, p) => p, writeJson: () => {}, blingGet,
      sleep: async () => {}, PAUSA_MS: 0, skuEanCache: () => ({}), lerIndiceEan: () => ({}), produtoDetalhe: P.produtoDetalhe, getPossiveisGtins: P.getPossiveisGtins, primeiraImagem: () => '',
      localizacaoDeProduto: P.localizacaoDeProduto, salvarNoIndiceEan: () => {}, indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}), blingWrite: async () => ({ ok: true }),
      locCache: () => ({}), salvarLoc: () => {}, ehAdmin: () => false, validarSessao: () => null, CACHE_DIR: fs.mkdtempSync(path.join(tmp, 'b-')), KIT_CACHE_FILE: path.join(tmp, 'k.json'), primeiroEan: P.primeiroEan, codigosDaEmbalagem: P.codigosDaEmbalagem, esquecerDetalhe: P.esquecerDetalhe });
    await h({ method: 'GET', headers: {} }, {}, new URL('http://x/g/buscar-produto?q=' + encodeURIComponent(q)), 'GET');
    return { corpo, vistos };
  };
  let b = await buscar({ ABC: [OUTRO, EXCLUIDO, CERTO] }, 'ABC');
  assert.deepStrictEqual([b.corpo && b.corpo.ok, b.corpo && b.corpo.produto && b.corpo.produto.nome, b.vistos.includes('/produtos/1'), b.vistos.includes('/produtos/4')], [true, 'O certo', false, false], 'o produto do código, sem nem abrir o de outro');
  b = await buscar({ ABC: [OUTRO], abc: [OUTRO] }, 'ABC');
  assert.deepStrictEqual([b.corpo && b.corpo.ok, b.vistos.some((u) => /^\/produtos\/\d/.test(u))], [false, false], 'o filtro ignorado: "não achei", nunca o produto de outro');
  b = await buscar({ ABC: [CERTO, GEMEO] }, 'ABC');
  assert.strictEqual(b.corpo.produto.nome, 'O certo', 'dois cadastros com o código: quem só mostra segue mostrando (o galpão não para)');

  /* ── D. o EAN e a localização dos itens ── */
  const itens = async (lista) => { const P = produtosDe(async (u) => (/codigo=/.test(u) ? { ok: true, data: { data: lista } } : { ok: true, data: { data: null } }), { });
    return [await P.eanDoItem(null, 'ABC', {}), await P.localizacaoPorSku('ABC')]; };
  assert.deepStrictEqual(await itens([OUTRO, EXCLUIDO, CERTO]), ['7890000000028', 'A-01'], 'o EAN e a localização do produto certo');
  assert.deepStrictEqual(await itens([OUTRO]), [null, ''], 'de outro produto, nada: o EAN errado aceitaria a peça errada na conferência');
  assert.deepStrictEqual(await itens([EXCLUIDO]), [null, '']);

  /* ── E. o saldo do chat e do conector ── */
  const O = require('../lib/checkout/chat-olhos');
  const saldo = (lista) => O.saldoNoBling(async () => ({ ok: true, data: { data: lista } }), 'ABC', async () => {});
  assert.deepStrictEqual([await saldo([OUTRO, EXCLUIDO, CERTO]), await saldo([])], [{ saldo: 5, nome: 'O certo' }, null]);
  for (const [lista, motivo] of [[[OUTRO], /outro produto/], [[EXCLUIDO], /excluído/], [[CERTO, GEMEO], /há 2 cadastros/]]) {
    const s = await saldo(lista); assert.ok(s && s.saldo === null && motivo.test(s.motivo), JSON.stringify(s));
  }
  const dir = path.join(tmp, 'olhos'); fs.mkdirSync(dir);
  const olhos = (lista, guardado) => { fs.writeFileSync(path.join(dir, '_prod_compra.json'), JSON.stringify(guardado || {}));
    return O.criarOlhos({ hoje: '2026-12-29', empresa: 'x' + Math.random(), CACHE_DIR: dir, readJson: (f, p) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return p; } }, writeJson: () => {}, validarPeriodo: () => ({}), dorme: async () => {},
      blingGet: async () => ({ ok: true, data: { data: lista } }) }).F.estoque_atual({ skus: ['ABC'] }); };
  let e = await olhos([OUTRO]);
  assert.deepStrictEqual([e.itens[0].saldo, /outro produto/.test(e.itens[0].motivo), e.avisos], [null, true, []], 'diz o porquê, e não "o Bling não respondeu"');
  e = await olhos([OUTRO], { ABC: { saldo: 3, nome: 'O certo', ts: Date.now() - 30 * 3600000 } });
  assert.deepStrictEqual([e.itens[0].saldo, e.itens[0].desatualizado, /outro produto/.test(e.itens[0].motivo)], [3, true, true], 'o guardado antigo aparece marcado, com o porquê');

  /* ── F. a contagem ── */
  const KIT = { id: 8, codigo: 'ABC', nome: 'O kit apagado', situacao: 'E', formato: 'E', estrutura: { componentes: [{ produto: { codigo: 'X1' }, quantidade: 2 }] } };
  const contagem = async (o) => {
    const dirC = fs.mkdtempSync(path.join(tmp, 'ct-')), vistos = [], ler = (f, p) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (x) { return p; } };
    const todos = { 1: OUTRO, 2: CERTO, 3: PREFIXO, 4: EXCLUIDO, 6: GEMEO, 7: MINUSCULO, 8: KIT };
    const rot = require('../lib/checkout/rotas-contagem').criar({ prefixo: '/g', json: (res, c, corpo) => { res.c = c; res.b = corpo; }, validarSessao: () => ({ nome: 'joao' }), lerIndiceEan: () => ({}), getIdxStatus: () => ({}), CACHE_DIR: dirC, readJson: ler,
      writeJson: (f, v) => { fs.writeFileSync(f, JSON.stringify(v)); return true; }, readBody: async () => o.corpo || {}, ehAdmin: () => false, lerAdmins: () => [], PAUSA_MS: 0, sleep: async () => {}, blingWrite: async () => ({ ok: false }),
      produtoDetalhe: async (n) => todos[n] || null, localizacaoDeProduto: (p) => (p && p.estoque && p.estoque.localizacao) || '', locCache: () => ({}), marca: require('../amb-checkout-offline/painel-marca'), empresa: { pasta: 'amb-checkout-offline', envDeposito: 'X' },
      blingGet: async (u) => { vistos.push(u); if (o.cai && o.cai(u)) { if (o.cai === true || o.cai(u) === 'lanca') throw new Error('caiu'); return { ok: false, status: 429 }; }
        const d = /^\/produtos\/(\d+)$/.exec(u); if (d) return { ok: true, data: { data: todos[d[1]] } };
        const m = /^\/produtos\?codigo=([^&]+)/.exec(u); if (m) return { ok: true, data: { data: (o.busca[decodeURIComponent(m[1])] || []) } };
        if (/^\/estoques\/saldos/.test(u)) return { ok: true, data: { data: o.saldos || [] } }; return { ok: true, data: { data: [] } }; } });
    const pedir = async (metodo, caminho) => { const res = {}; await rot({ method: metodo, headers: { cookie: 's' } }, res, new URL('http://h/g' + caminho), metodo); return res.b; };
    return { rot, pedir, vistos, gravado: () => { for (const f of fs.readdirSync(dirC)) { const j = ler(path.join(dirC, f), null); if (j && j.lancamentos) return j.lancamentos; } return []; } }; };
  const SALDOS = [{ produto: { id: 1 }, saldoVirtualTotal: 99 }, { produto: { id: '2' }, saldoVirtualTotal: 5 }], LANCA = { sku: 'ABC', nome: 'O certo', contado: 7, qtd: 7, quantidade: 7, saldo_bling: '' };
  let c = await contagem({ busca: { ABC: [OUTRO, EXCLUIDO, CERTO] }, saldos: SALDOS, corpo: LANCA });
  assert.deepStrictEqual(await c.pedir('GET', '/contagem-saldo?sku=ABC'), { ok: true, saldo: 5, localizacao: 'A-01' }, 'o saldo e a localização do produto do código');
  let b2 = await c.pedir('POST', '/contagem-lancar'); assert.strictEqual(b2.ok, true, JSON.stringify(b2));
  assert.deepStrictEqual(c.gravado().map((l) => [l.saldo_bling_na_hora, l.saldo_conferido_na_hora, l.divergencia]), [[5, true, 2]], 'a divergência gravada é contra o saldo do produto contado');
  /* sem certeza: a contagem entra, com o saldo em branco — nunca o de outro */
  for (const [nome, busca, saldos, erro] of [['outro produto', { ABC: [OUTRO] }, SALDOS, /não dá pra dizer o saldo: o Bling devolveu outro produto/], ['só o excluído', { ABC: [EXCLUIDO] }, SALDOS, /excluído no Bling/], ['dois cadastros', { ABC: [CERTO, GEMEO], abc: [MINUSCULO] }, SALDOS, /há 2 cadastros/], ['nenhum', {}, SALDOS, /^produto não encontrado no Bling$/]]) {
    c = await contagem({ busca, saldos, corpo: LANCA }); const s = await c.pedir('GET', '/contagem-saldo?sku=ABC'); assert.ok(s.ok === false && erro.test(s.erro), nome + ': ' + JSON.stringify(s));
    b2 = await c.pedir('POST', '/contagem-lancar'); assert.deepStrictEqual([b2.ok, c.gravado().map((l) => [l.contado, l.saldo_bling_na_hora, l.divergencia])], [true, [[7, null, null]]], nome + ': ' + JSON.stringify(b2)); }
  /* o saldo sem a linha do produto não é o da 1ª linha */
  c = await contagem({ busca: { ABC: [CERTO] }, saldos: [SALDOS[0]] }); assert.deepStrictEqual(await c.pedir('GET', '/contagem-saldo?sku=ABC'), { ok: true, saldo: null, localizacao: 'A-01' });
  /* a busca noutra caixa segue achando; o Bling fora não é "não existe" */
  c = await contagem({ busca: { abc: [MINUSCULO] }, saldos: [{ produto: { id: 7 }, saldoVirtualTotal: 3 }] }); assert.strictEqual((await c.pedir('GET', '/contagem-saldo?sku=Abc')).saldo, 3);
  for (const como of ['recusa', 'lanca']) { c = await contagem({ busca: {}, cai: () => como }); assert.match((await c.pedir('GET', '/contagem-saldo?sku=ABC')).erro, /o Bling não respondeu agora/, como); }
  c = await contagem({ busca: { ABC: [CERTO] }, saldos: SALDOS, cai: (u) => (/codigo=ABC&/.test(u) ? 'recusa' : '') }); assert.match((await c.pedir('GET', '/contagem-saldo?sku=ABC')).erro, /o Bling não respondeu agora/, 'a grafia certa não respondeu');
  /* é kit? o kit apagado (ou o de outro código) não trava a contagem do produto; o kit do código, sim */
  c = await contagem({ busca: { ABC: [KIT, CERTO] } }); assert.deepStrictEqual(await c.rot.ehKitNoBling('ABC'), { kit: false, sabido: true });
  c = await contagem({ busca: { ABC: [Object.assign({}, KIT, { codigo: 'ABC-K', situacao: 'A' })] } }); assert.deepStrictEqual(await c.rot.ehKitNoBling('ABC'), { kit: false, sabido: false }, 'o kit de outro código não diz nada deste');
  { const vivo = Object.assign({}, KIT, { id: 9, situacao: 'A' }), outroKit = [OUTRO, vivo]; c = await contagem({ busca: { ABC: outroKit } }); const k = await c.rot.ehKitNoBling('ABC'); assert.deepStrictEqual([k.kit, k.sabido, k.componentes.map((x) => [x.sku, x.qtd])], [true, true, [['X1', 2]]]); }

  /* ── G. o estoque ao vivo dos itens do pedido ── */
  { const { criarRotasComuns, PECAS } = require('../lib/checkout/rotas-comuns'), cache = fs.mkdtempSync(path.join(tmp, 'ped-')); fs.mkdirSync(path.join(cache, '123'));
    fs.writeFileSync(path.join(cache, '123', 'pedido.json'), JSON.stringify({ id: 123, itens: [{ sku: 'ABC' }, { sku: 'SUMIU' }, { sku: 'SEM-SALDO' }, { sku: 'GEMEOS' }] }));
    const o = { prefixo: '/amb-checkout-offline', tag: 'AMBBKP', empresa: 'amb' }; for (const k of PECAS) o[k] = () => undefined;
    const busca = { ABC: [OUTRO, EXCLUIDO, CERTO], SUMIU: [OUTRO], 'SEM-SALDO': [OUTRO, { id: 50, codigo: 'SEM-SALDO' }], GEMEOS: [{ id: 60, codigo: 'GEMEOS', estoque: { saldoVirtualTotal: 8 } }, { id: 61, codigo: 'GEMEOS', estoque: { saldoVirtualTotal: 9 } }] };
    Object.assign(o, { CACHE_DIR: cache, ARQUIVO_DIR: tmp, MANIFEST_FILE: path.join(cache, 'm.json'), ETIQ_FORMATO: 'ZPL', QZ_CERT: 'C', QZ_PRIVKEY: 'K', readJson: (f, p) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (x) { return p; } }, writeJson: () => true, json: (res, c2, corpo) => { res.b = corpo; }, validarSessao: () => 'joao', ehAdmin: () => true, montarSeparacao: () => ({ linhas: [] }),
      blingGet: async (u) => { const m = /codigo=([^&]+)/.exec(u); if (m) return { ok: true, data: { data: busca[decodeURIComponent(m[1])] || [] } }; return { ok: true, data: { data: u === '/produtos/50' ? { estoque: { saldoVirtualTotal: 4 } } : { estoque: { saldoVirtualTotal: 99 } } } }; } });
    const res = {}; await criarRotasComuns(o).handle({ method: 'GET', headers: {} }, res, '/amb-checkout-offline/estoque-pedido/123', 'GET', new URL('http://h/amb-checkout-offline/estoque-pedido/123'));
    assert.deepStrictEqual(res.b.saldos, { ABC: 5, SUMIU: null, 'SEM-SALDO': 4, GEMEOS: 8 }, 'o saldo de cada item é o do código dele; sem ele, "—"'); }

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('ok — o produto de um código: só vale o cadastro com o MESMO código, nunca o excluído; a localização não é gravada sem certeza; a busca, o EAN, a contagem e o saldo nunca são os de outro produto');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
