'use strict';
/* 12/12 — A TABELA DO BLING COMO ATALHO DO BIPE (o dono: "Faz tudo"; e "E se eu atualizar algum EAN no bling? Vc falou q o wms so
   acha prosuto na tabela"). Prova, com as peças de produção:
     A  lib/galpao-catalogo › acharId: o EAN, o EAN da embalagem e o código (na caixa exata) → o ID; o EAN que está em
        mais de um produto não é atalho; o que não está, o vazio, a tabela que não lê: null; refeito quando o arquivo muda;
     B  lib/checkout/rotas-catalogo › /buscar-produto: achado pela tabela = o detalhe direto (sem varrer o Bling atrás dele), e SÓ
        se o detalhe de AGORA confere — lido no Bling, nunca o guardado (Codex #1270) — o EAN trocado no Bling: o novo acha pelo
        Bling, o velho não acha (o Bling manda); o SKU renomeado: não acha pelo velho, nem depois de achado; o EAN repetido e sem a
        tabela: a busca de sempre. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GC = require('../lib/galpao-catalogo');
const CAT = require('../lib/checkout/rotas-catalogo');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'busca-tabela-'));
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

const CAB = ['ID', 'Código', 'Descrição', 'GTIN/EAN', 'GTIN/EAN da Embalagem'];
const TABELA = [CAB,
  ['101', 'LIXA-120\t', 'Lixa 120', '\t7890000000101', '\t17890000000108'],
  ['102', 'disco-5', 'Disco 5', '7890000000102', ''],
  ['103', 'DUP-A', 'Dup A', '7890000000999', ''],
  ['104', 'DUP-B', 'Dup B', '7890000000999', ''],
  ['105', 'TROCADO', 'EAN trocado no Bling depois da planilha', '7890000000105', ''],
  ['106', 'RENOMEADO-VELHO', 'SKU renomeado no Bling depois da planilha', '7890000000106', ''],
  ['108', '7890000000102', 'O código que é um número (o EAN de outro)', '', ''],
  ['109', 'CAIXA', 'Código que passou a minúsculo no Bling (e um CAIXA novo)', '', '']];

(async () => {
  /* ═══ A — acharId ═══ */
  const dA = path.join(tmp, 'a');
  assert.strictEqual(GC.importar(dA, TABELA, { quando: Date.now() - 1000 }).ok, true);
  assert.deepStrictEqual(['7890000000101', '17890000000108', ' LIXA-120 ', 'disco-5', 'DISCO-5', '7890000000999', 'DUP-A', 'NADA', '', null].map((q) => GC.acharId(dA, q)),
    ['101', '101', '101', '102', null, null, '103', null, null, null], 'o EAN, o da embalagem e o código (na caixa exata, sem o TAB); o EAN em dois produtos não é atalho');
  assert.deepStrictEqual([GC.acharId(dA, '7890000000102'), GC.acharId(dA, '7890000000102', 'ean'), GC.acharId(dA, '7890000000102', 'codigo'), GC.acharId(dA, 'DUP-A', 'ean'), GC.acharId(dA, '7890000000101', 'codigo')],
    ['102', '102', '108', null, null], 'o tipo: só os EANs, ou só o código');
  GC.importar(dA, [CAB, ['107', 'NOVO', '', '7890000000107', '']], { quando: Date.now() });
  assert.strictEqual(GC.acharId(dA, '7890000000107'), '107', 'o arquivo mudou: refeito');
  const torto = path.join(tmp, 'torto'); fs.mkdirSync(torto); fs.writeFileSync(path.join(torto, GC.ARQUIVO), '{');
  assert.deepStrictEqual([GC.acharId(torto, '7890000000101'), GC.acharId(path.join(tmp, 'nada'), '7890000000101')], [null, null], 'a tabela que não lê e a que não existe: sem atalho');

  /* ═══ B — a busca ═══ */
  const Pr = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false }), lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x' } });
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  /* o Bling de AGORA: o 105 trocou de EAN e o 106 de código depois da planilha */
  const BLING = [
    { id: 101, codigo: 'LIXA-120', nome: 'Lixa 120', gtin: '7890000000101', gtinEmbalagem: '17890000000108' },
    { id: 102, codigo: 'disco-5', nome: 'Disco 5', gtin: '7890000000102' },
    { id: 103, codigo: 'DUP-A', nome: 'Dup A', gtin: '7890000000999' },
    { id: 104, codigo: 'DUP-B', nome: 'Dup B', gtin: '7890000000999' },
    { id: 105, codigo: 'TROCADO', nome: 'EAN trocado', gtin: '7890000000555' },
    { id: 106, codigo: 'RENOMEADO-NOVO', nome: 'SKU renomeado', gtin: '7890000000106' },
    { id: 109, codigo: 'caixa', nome: 'Agora minúsculo' }, { id: 110, codigo: 'CAIXA', nome: 'O CAIXA novo, depois da planilha' }];
  const montar = (dir, semEsquecer) => {
    const log = [];
    const porId = (i) => BLING.find((x) => String(x.id) === String(i)) || null;
    const blingGet = async (p) => {
      log.push(p);
      const d = /^\/produtos\/(\d+)$/.exec(p);
      if (d) { const x = porId(d[1]); return x ? { ok: true, data: { data: JSON.parse(JSON.stringify(x)) } } : { ok: false }; }
      const m = /^\/produtos\?codigo=([^&]+)/.exec(p);
      if (m) return { ok: true, data: { data: BLING.filter((x) => x.codigo === decodeURIComponent(m[1])).map((x) => ({ id: x.id, codigo: x.codigo })) } };
      const g = /^\/produtos\?gtins\[\]=(\d+)/.exec(p);
      if (g) return { ok: true, data: { data: BLING.filter((x) => x.gtin === g[1]).map((x) => ({ id: x.id })) } };
      if (/^\/produtos\?/.test(p)) return { ok: true, data: { data: [] } };
      return { ok: false };
    };
    const Pc = require('../lib/checkout/produtos').criar({ tag: 'T', base: { sleep: async () => {}, PAUSA_MS: 0, blingGet, lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x' } });
    const h = CAT.criar(Object.assign({
      empresa: 'girassol', json, blingGet, ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => ({}), salvarNoIndiceEan: () => {},
      getPossiveisGtins: Pr.getPossiveisGtins, produtoDetalhe: Pc.produtoDetalhe, esquecerDetalhe: Pc.esquecerDetalhe, primeiraImagem: () => '',
      locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}),
      primeiroEan: Pr.primeiroEan, codigosDaEmbalagem: Pr.codigosDaEmbalagem,
    }, dir === undefined ? {} : { CACHE_DIR: dir }, semEsquecer ? { esquecerDetalhe: undefined } : {}));
    const prefixo = require('../lib/checkout/config-empresa').prefixoDe('girassol');
    const pedir = async (q) => { log.length = 0; const res = {}; await h({ headers: {} }, res, new URL('http://x' + prefixo + '/buscar-produto?q=' + encodeURIComponent(q)), 'GET'); return res.corpo; };
    return { pedir, log };
  };
  const dB = path.join(tmp, 'b');
  GC.importar(dB, TABELA, { quando: Date.now() - 1000 });
  const b = montar(dB);
  let r = await b.pedir('7890000000101');
  assert.deepStrictEqual([r.ok, r.produto.sku, b.log], [true, 'LIXA-120', ['/produtos/101']], 'o EAN pela tabela: o detalhe direto, nenhuma varredura no Bling');
  r = await b.pedir('17890000000108');
  assert.deepStrictEqual([r.ok, r.produto.sku, b.log], [true, 'LIXA-120', ['/produtos/101']], 'o EAN da embalagem pela tabela (o detalhe de agora: lido de novo, mesmo guardado)');
  r = await b.pedir('disco-5');
  assert.deepStrictEqual([r.ok, r.produto.sku, b.log], [true, 'disco-5', ['/produtos/102']], 'o código pela tabela: sem as 3 caixas do ?codigo=');
  r = await b.pedir('DISCO-5');
  assert.deepStrictEqual([r.ok, r.produto.sku, b.log[0]], [true, 'disco-5', '/produtos?codigo=DISCO-5&limite=100'], 'o código noutra caixa: a busca de sempre (as 3 caixas do Bling)');
  r = await b.pedir('CAIXA');
  assert.deepStrictEqual([r.ok, r.produto.sku, b.log[0]], [true, 'CAIXA', '/produtos/109'], 'o da tabela virou minúsculo no Bling: não é mais este — o CAIXA de agora, pelo Bling');
  r = await b.pedir('7890000000999');
  assert.ok(r.ok && b.log.some((p) => /gtins\[\]=7890000000999/.test(p)), 'o EAN em dois produtos: a busca de sempre (o Bling)');
  /* o EAN trocado no Bling depois da planilha: o novo acha pelo Bling; o velho — que a tabela ainda tem — não acha (o Bling manda) */
  r = await b.pedir('7890000000105');
  assert.deepStrictEqual([r.ok, b.log[0]], [false, '/produtos/105'], 'o EAN velho: a tabela leva ao produto, o detalhe de agora não tem mais o código — não acha');
  r = await b.pedir('7890000000555');
  assert.deepStrictEqual([r.ok, r.produto.sku], [true, 'TROCADO'], 'o EAN novo: o Bling acha');
  /* 30/12: o produto achado entra na tabela com o EAN de agora — o velho nem leva mais a ele */
  r = await b.pedir('7890000000105');
  assert.deepStrictEqual([r.ok, b.log.includes('/produtos/105')], [false, false]);
  r = await b.pedir('7890000000555');
  assert.deepStrictEqual([r.ok, b.log], [true, ['/produtos/105']], 'e o novo já é o atalho');
  /* o SKU renomeado no Bling depois da planilha: o velho não acha; o novo acha */
  r = await b.pedir('RENOMEADO-VELHO');
  assert.deepStrictEqual([r.ok, b.log[0]], [false, '/produtos/106'], 'o código velho: o detalhe de agora tem outro — não acha');
  r = await b.pedir('RENOMEADO-NOVO');
  assert.deepStrictEqual([r.ok, r.produto.sku], [true, 'RENOMEADO-NOVO'], 'o código novo: o Bling acha');
  /* (Codex #1270) o SKU e o EAN trocados no Bling DEPOIS de achados pela tabela (o detalhe já guardado): o velho não acha mais */
  BLING[0].codigo = 'LIXA-NOVO'; BLING[1].gtin = '7890000000777';
  r = await b.pedir('LIXA-120');
  assert.deepStrictEqual([r.ok, b.log[0]], [false, '/produtos/101'], 'o SKU renomeado depois de achado: o detalhe de agora não tem mais o velho');
  r = await b.pedir('7890000000102');
  assert.deepStrictEqual([r.ok, b.log[0]], [false, '/produtos/102'], 'o EAN trocado depois de achado: idem');
  r = await b.pedir('LIXA-NOVO');
  assert.deepStrictEqual([r.ok, r.produto.sku], [true, 'LIXA-NOVO'], 'o novo: o Bling acha');
  BLING[0].codigo = 'LIXA-120'; BLING[1].gtin = '7890000000102';
  /* sem a tabela (sem o CACHE_DIR, ou a tabela torta) e sem como ler o detalhe de agora (sem o esquecerDetalhe): a busca de sempre */
  { const se = montar(dB, true); r = await se.pedir('disco-5');
    assert.deepStrictEqual([r.ok, r.produto.sku, se.log[0]], [true, 'disco-5', '/produtos?codigo=disco-5&limite=100'], 'sem o esquecerDetalhe: sem atalho (o guardado não confere nada)'); }
  for (const sem of [montar(undefined), montar(torto)]) {
    r = await sem.pedir('disco-5');
    assert.deepStrictEqual([r.ok, r.produto.sku, sem.log[0]], [true, 'disco-5', '/produtos?codigo=disco-5&limite=100'], 'sem a tabela: pelo ?codigo= do Bling');
  }
  /* as três empresas passam a pasta delas (a tabela de cada uma) */
  for (const f of ['girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js', 'amb-checkout-offline/index.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const i = src.indexOf("require('../lib/checkout/rotas-catalogo').criar({"), j = src.indexOf('});', i);
    assert.ok(i >= 0 && j > i && /\n\s+CACHE_DIR,/.test(src.slice(i, j)), f + ': a busca sem a tabela da empresa');
  }

  _fim = true;
  console.log('ok — a tabela do Bling como atalho do bipe: o EAN, o da embalagem e o código → o ID → o detalhe do Bling de agora, conferido (o EAN trocado e o SKU renomeado no Bling: o velho não acha, o novo acha pelo Bling); o EAN repetido e sem a tabela: a busca de sempre; as três empresas');
})().catch((e) => { console.error(e); process.exit(1); });
