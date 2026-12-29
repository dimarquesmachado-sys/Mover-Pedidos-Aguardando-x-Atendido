'use strict';
/* O PRODUTO DESTE CÓDIGO NOS ÚLTIMOS LUGARES (29/12/2026 — o resto do scripts/teste-cadastro-do-sku.js). O Bling de mentira faz o que o de
   verdade já fez: ignora o filtro e devolve os primeiros produtos da conta, ou devolve o cadastro excluído junto. Com o código de produção:
     A. a foto do dashboard: a do SKU ou nenhuma, nunca a de outro produto — nem a que a versão de antes guardou;
     B. o peso e a medida: só vão pro cadastro que dá pra afirmar que é o do SKU;
     C. os volumes: nunca os do excluído; a resposta sem a lista não é "não existe";
     D. as rotas de diagnóstico: o raio-X é o do SKU pedido. */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sku-resto-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

const CONTA = Array.from({ length: 100 }, (_, i) => ({ id: 1000 + i, codigo: 'OUTRO-' + i, nome: 'Outro ' + i, situacao: 'A', img: 'http://foto/outro.jpg' }));   /* (a página padrão: os primeiros da conta) */
const lista = (l) => ({ ok: true, status: 200, data: { data: l } });

(async () => {
  /* ── A. a foto ── */
  { const { criarRotaProdutoFotos } = require('../lib/checkout/rotas-painel-produto-fotos'), F = path.join('/c', '_prod_compra.json');
    const cena = async (sk, busca, guardado, det) => { const disco = { [F]: guardado ? { [sk]: guardado } : {} }, pedidos = [];
      const rota = criarRotaProdutoFotos({ PREFIXO: '/x', json: (r, c, b) => { r.b = b; }, validarSessao: () => 'diego', deps: () => ({ CACHE_DIR: '/c', primeiraImagem: (p) => (p && p.img) || null,
        readJson: (p, d) => JSON.parse(JSON.stringify(disco[p] || d)), writeJson: (p, v) => { disco[p] = JSON.parse(JSON.stringify(v)); },
        blingGet: async (u) => { pedidos.push(u); const d = /^\/produtos\/(\d+)$/.exec(u); if (d) return { ok: true, status: 200, data: { data: (det || {})[d[1]] || null } };
          const m = /^\/produtos\?codigo=([^&]+)&criterio=5&limite=100$/.exec(u); if (!m) return lista(CONTA.slice(0, 5));   /* (qualquer outra busca: o filtro que o Bling ignora) */
          const r = busca[decodeURIComponent(m[1])]; return r === 'caiu' ? { ok: false, status: 429 } : Array.isArray(r) ? lista(r) : r || lista([]); } }) });
      const r = {}; await rota({ headers: {} }, r, new URL('http://h/x/produto-fotos?skus=' + encodeURIComponent(sk)), 'GET', '/x/produto-fotos');
      return { foto: r.b.fotos[sk], g: disco[F][sk], pedidos }; };
    const CERTO = { id: 2, codigo: 'ABC', nome: 'O certo', situacao: 'A', img: 'http://foto/certa.jpg' }, APAGADO = { id: 4, codigo: 'ABC', nome: 'O apagado', situacao: 'E', img: 'http://foto/apagado.jpg' }, PARADO = { id: 5, codigo: 'ABC', nome: 'O parado', situacao: 'I', img: 'http://foto/parado.jpg' };
    /* o SKU que não existe mais: sem foto — nunca a do 1º produto da conta */
    let r = await cena('ABC', {});
    assert.deepStrictEqual([r.foto, r.g.img, r.g.nome, r.g.foto_cod, r.pedidos.map((u) => /codigo=(\w+)&/.exec(u) && RegExp.$1)], [null, null, null, undefined, ['ABC', 'abc']], 'só a busca por código, nas duas grafias');
    /* o Bling que ignora o filtro: a página da conta não tem este código */
    r = await cena('ABC', { ABC: CONTA, abc: CONTA }); assert.deepStrictEqual([r.foto, r.g.nome], [null, null], 'a foto de outro produto apareceu no SKU');
    r = await cena('ABC', { ABC: [CONTA[0], CERTO] }); assert.deepStrictEqual([r.foto, r.g.nome, r.g.foto_cod], ['http://foto/certa.jpg', 'O certo', true]);
    /* o excluído só quando não há outro; o ativo antes do parado; o ativo sem foto passa a vez pro outro cadastro do mesmo código */
    assert.strictEqual((await cena('ABC', { ABC: [APAGADO, PARADO, CERTO] })).foto, 'http://foto/certa.jpg');
    assert.strictEqual((await cena('ABC', { ABC: [APAGADO, PARADO] })).foto, 'http://foto/parado.jpg');
    assert.strictEqual((await cena('ABC', { ABC: [PARADO, { id: 2, codigo: 'ABC', situacao: 'A' }] }, null, { 2: { id: 2 } })).foto, 'http://foto/parado.jpg');
    assert.strictEqual((await cena('ABC', { ABC: [APAGADO] })).foto, 'http://foto/apagado.jpg');
    assert.strictEqual((await cena('Abc', { Abc: [APAGADO], ABC: [CERTO] })).foto, 'http://foto/certa.jpg', 'o ativo noutra grafia vence o excluído desta');
    /* a grafia: "Abc" pedida, "abc" no Bling */
    assert.strictEqual((await cena('Abc', { abc: [Object.assign({}, CERTO, { codigo: 'abc' })] })).foto, 'http://foto/certa.jpg');
    /* A FOTO QUE A VERSÃO DE ANTES GUARDOU: o código não existe mais e ninguém provou que a foto é dele — sai, com o nome; a provada fica */
    const velha = { img: 'http://foto/outro.jpg', nome: 'Outro 0', ts_img: 1, foto_v: 6, saldo: 3, ts: 111 };
    assert.strictEqual((await cena('ABC', { ABC: [CONTA[0]], abc: [CONTA[1]] }, velha)).foto, null, 'só outros códigos, a lista inteira: sumiu');
    r = await cena('ABC', {}, velha); assert.deepStrictEqual([r.foto, r.g.img, r.g.nome, r.g.saldo, r.g.ts], [null, null, null, 3, 111], 'a foto errada guardada continuou no dashboard (ou o saldo do Plano de Compra mudou)');
    const provada = Object.assign({}, velha, { foto_cod: true }); r = await cena('ABC', {}, provada); assert.deepStrictEqual([r.foto, r.g.nome], ['http://foto/outro.jpg', 'Outro 0'], 'o SKU renomeado perdeu a foto que era dele');
    /* sem certeza de que sumiu (o Bling caiu, respondeu sem a lista, veio página cheia), ou o produto está lá sem foto: a guardada fica */
    for (const [nome, busca] of [['caiu', { ABC: 'caiu' }], ['a 2ª grafia caiu', { abc: 'caiu' }], ['sem a lista', { ABC: { ok: true, status: 200, data: null } }], ['página cheia', { ABC: CONTA, abc: CONTA }], ['o produto sem o código', { ABC: [{ id: 123 }] }], ['a linha vazia', { abc: [null] }], ['sem foto', { ABC: [{ id: 2, codigo: 'ABC', situacao: 'A' }] }], ['só o excluído, sem foto', { ABC: [{ id: 4, codigo: 'ABC', situacao: 'E' }] }]])
      assert.strictEqual((await cena('ABC', busca, velha, { 2: { id: 2 }, 4: { id: 4 } })).foto, 'http://foto/outro.jpg', nome + ': apagou a foto sem ter certeza');
    r = await cena('ABC', { ABC: 'caiu' }); assert.strictEqual(r.pedidos.length, 1, 'o Bling não respondeu: não insiste nas outras grafias');
    /* o ?diag=: mostra os outros com o código deles, mas o detalhe é só do certo */
    const rota = criarRotaProdutoFotos({ PREFIXO: '/x', json: (x, c, b) => { x.b = b; }, validarSessao: () => 'diego', deps: () => ({ CACHE_DIR: '/c', primeiraImagem: (p) => (p && p.img) || null, readJson: (p, d) => d, writeJson() {},
      blingGet: async (u) => (/^\/produtos\/2$/.test(u) ? { ok: true, status: 200, data: { data: Object.assign({ midia: {} }, CERTO) } } : /codigo=/.test(u) ? lista([CONTA[0], CERTO]) : lista([])) }) });
    const x = {}; await rota({ headers: {} }, x, new URL('http://h/x/produto-fotos?diag=ABC'), 'GET', '/x/produto-fotos');
    const passos = x.b.diagnostico.passos; assert.deepStrictEqual([passos.filter((q) => /^candidato/.test(q.passo)).map((q) => q.codigo), passos.find((q) => /^detalhe/.test(q.passo)).primeiraImagem], [['OUTRO-0', 'ABC'], 'http://foto/certa.jpg']);
    const y = {}; await rota({ headers: {} }, y, new URL('http://h/x/produto-fotos?diag=2xABC'), 'GET', '/x/produto-fotos'); assert.strictEqual(y.b.diagnostico.passos.find((q) => q.base).primeiraImagem, 'http://foto/certa.jpg', 'o SKU-base do kit'); }

  /* ── B. o peso e a medida ── */
  { const dir = fs.mkdtempSync(path.join(tmp, 'pm-'));
    const temDe = async (sku, busca) => { const pedidos = [], P = require('../lib/checkout/peso-medida-bling').criar({ CACHE_DIR: dir, blingWrite: async () => { throw new Error('não era pra gravar'); },
      blingGet: async (u) => { pedidos.push(u); const d = /^\/produtos\/(\d+)$/.exec(u); if (d) return { ok: true, data: { data: { id: Number(d[1]), codigo: d[1] === '7' ? 'abc' : 'ABC', pesoBruto: Number(d[1]) } } };
        const r = busca[decodeURIComponent(/codigo=([^&]+)&limite=100$/.exec(u)[1])]; return r === 'caiu' ? { ok: false, status: 429 } : r === 'torta' ? { ok: true, data: {} } : lista(r || []); } });
      const r = await P.doBling(sku, null); return [r.tem ? r.tem.kg : r.erro, pedidos.length]; };
    const A = (id, situacao, codigo) => ({ id, situacao, codigo: codigo || 'ABC' });
    assert.deepStrictEqual(await temDe('ABC', { ABC: [CONTA[0], A(4, 'E'), A(2, 'A')] }), [2, 2], 'o cadastro do código, nunca o excluído');
    assert.deepStrictEqual(await temDe('ABC', { ABC: [A(4, 'E')] }), ['o ABC: o cadastro deste código está excluído no Bling', 2]);
    assert.deepStrictEqual(await temDe('ABC', { ABC: [A(4, 'E')], abc: [A(7, 'A', 'abc')] }), [7, 3], 'o ativo noutra grafia');
    assert.deepStrictEqual(await temDe('ABC', { ABC: [A(2, 'A'), A(6, 'A')], abc: [A(7, 'A', 'abc')] }), ['o ABC: há 2 cadastros com este código no Bling', 1], 'dois válidos: não escolhe, nem pega o da outra grafia');
    assert.deepStrictEqual(await temDe('ABC', { ABC: CONTA, abc: CONTA }), ['não achei o ABC no Bling', 2]);
    assert.deepStrictEqual(await temDe('ABC', {}), ['não achei o ABC no Bling', 2]);
    assert.deepStrictEqual(await temDe('ABC', { abc: 'caiu' }), ['HTTP 429', 2], 'a grafia que não respondeu não é "não existe"');
    assert.strictEqual((await temDe('ABC', { ABC: 'torta' }))[1], 1); }

  /* ── C. os volumes dos pedidos que já estavam na fila ── */
  { const VV = require('../lib/produto-volumes-varredura'), VOL = require('../lib/produto-volumes'); let n = 0;
    const varrer = async (busca) => { const D = path.join(tmp, 'vol' + (++n)); fs.mkdirSync(path.join(D, '1'), { recursive: true }); fs.writeFileSync(path.join(D, '1', 'pedido.json'), JSON.stringify({ itens: [{ sku: 'ABC' }] }));
      const r = await VV.varrerJaCacheados({ CACHE_DIR: D, ids: [1], readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, produtoDetalhe: async (id) => ({ id, codigo: 'ABC', volumes: id }),
        blingGet: async (u) => { const x = busca[decodeURIComponent(/codigo=([^&]+)&/.exec(u)[1])]; return x === 'torta' ? { ok: true, data: {} } : lista(x || []); } });
      return [r.feito, VOL.volumesDe(D, 'ABC')]; };
    assert.deepStrictEqual(await varrer({ ABC: [CONTA[0], { id: 4, codigo: 'ABC', situacao: 'E' }, { id: 2, codigo: 'ABC', situacao: 'A' }] }), [true, 2], 'os volumes do cadastro excluído foram gravados');
    assert.deepStrictEqual(await varrer({ ABC: [{ id: 4, codigo: 'ABC', situacao: 'E' }] }), [true, 1], 'só o excluído: nada a gravar');
    assert.deepStrictEqual(await varrer({ ABC: 'torta' }), [false, 1], 'a resposta sem a lista virou "não existe" e a varredura foi dada por feita'); }

  /* ── D. o diagnóstico ── */
  { process.env.ADMIN_KEY = 'adm'; const pasta = 'amb-checkout-offline';
    process.env.AMBBKP_CACHE_DIR = fs.mkdtempSync(path.join(tmp, 'diag-'));
    const base = require('../' + pasta + '/base.js'), produto = { 1000: { id: 1000, codigo: 'OUTRO-0', precoCusto: 99, estoque: { localizacao: 'Z-09' } }, 2: { id: 2, codigo: 'ABC', precoCusto: 5, estoque: { localizacao: 'A-01' } } };
    const blingGet = async (u) => { const d = /^\/produtos\/(\d+)$/.exec(u); if (d) return { ok: true, status: 200, data: { data: produto[d[1]] || null } }; const m = /^\/produtos\?codigo=([^&]+)&/.exec(u); return lista(m ? (decodeURIComponent(m[1]) === 'ABC' ? [CONTA[0], { id: 2, codigo: 'ABC', situacao: 'A' }] : [CONTA[0]]) : []); };
    const h = require('../lib/checkout/diagnostico-empresa').criarDiagnostico({ prefixo: '/' + pasta, empresa: 'amb', base: Object.assign({}, base, { blingGet, json: (r, c, b) => { r.c = c; r.b = b; }, locCache: () => ({}), ehAdmin: () => true }),
      nf: {}, comum: {}, ciclo: {}, danfeSimplificado: {}, mlTokenManager: () => null, produtos: { localizacaoDeProduto: (p) => (p && p.estoque && p.estoque.localizacao) || '', produtoDetalhe: async (id) => produto[id] || null } })
      .rotasDiagnostico({ VERSAO: 'x', validarSessao: () => 'diego', supaCfg: () => ({}), readBody: async () => ({}) });
    const ver = async (c) => { const u = new URL('http://h/' + pasta + c), r = {}; await h({ method: 'GET', headers: { cookie: 's', 'x-admin-key': 'adm' }, _op: 'diego', _admKey: true, url: u.pathname + u.search }, r, u); return r.b; };
    assert.deepStrictEqual([(await ver('/debug-sku?sku=ABC')).id_produto, (await ver('/debug-sku?sku=SUMIU')).ok], [2, false], 'o raio-X do preço e do custo');
    assert.deepStrictEqual([(await ver('/debug-produto?q=ABC')).sku, (await ver('/debug-produto?q=SUMIU')).ok], ['ABC', false]);
    assert.deepStrictEqual([(await ver('/debug-loc/ABC')).extraido, (await ver('/debug-loc/SUMIU')).extraido], ['A-01', ''], 'a localização de outro produto no raio-X');
    /* o raio-X do custo por SKU, na peça das rotas comuns */
    const { criarRotasComuns, PECAS } = require('../lib/checkout/rotas-comuns'), o = { prefixo: '/' + pasta, tag: 'AMBBKP', empresa: 'amb' }; for (const k of PECAS) o[k] = () => undefined;
    Object.assign(o, { CACHE_DIR: tmp, ARQUIVO_DIR: tmp, MANIFEST_FILE: path.join(tmp, 'm.json'), ETIQ_FORMATO: 'ZPL', QZ_CERT: 'C', QZ_PRIVKEY: 'K', readJson: (f, p) => p, writeJson: () => true, json: (r, c, b) => { r.b = b; }, validarSessao: () => 'diego', ehAdmin: () => true, _cst: {}, _cstDiario: {}, blingGet });
    const cu = async (sku) => { const r = {}, u = new URL('http://h/' + pasta + '/custo-sync?raw=1&sku=' + sku); await criarRotasComuns(o).handle({ method: 'GET', headers: {} }, r, u.pathname, 'GET', u); return [r.b.id, r.b.precoCusto]; };
    assert.deepStrictEqual([await cu('ABC'), await cu('SUMIU')], [[2, 5], [null, null]]); }

  _fim = true;
  console.log('ok — o produto deste código nos últimos lugares: a foto (nunca a de outro, nem a guardada antes), o peso e a medida, os volumes e o diagnóstico');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
