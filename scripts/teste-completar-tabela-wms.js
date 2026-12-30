'use strict';
/* 30/12 — O WMS PUXA SOZINHO DO BLING O PESO, A MEDIDA E O CUSTO. O dono, com 37 produtos contados logo depois do cadastro e mostrados "sem peso" (no Bling tinham): "WMS tem
   q pegar os dados do BLING, puxar, consultar … só então se não tiver mesmo, aí sim pedir pro estoquista preencher". Com as peças de produção (a busca do bipe, a contagem, a
   tabela, os pesos) e o Bling falso: o bipe guarda; quem já estava contado é completado; o Bling que falha não marca ninguém; a planilha e o detalhe não se desfazem. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const CT = require('../lib/checkout/completar-tabela-wms'), CAT = require('../lib/galpao-catalogo'), GP = require('../lib/galpao-pesos'), GE = require('../lib/galpao-estoque'), VOL = require('../lib/produto-volumes');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tabela-wms-')); process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } });
const log = console.log, warn = console.warn; console.log = () => {}; console.warn = () => {};
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, writeJson = (f, v) => { fs.writeFileSync(f, JSON.stringify(v)); return true; };
let hora = Date.parse('2026-12-30T04:00:00Z');
const prod = (id, codigo, mais) => Object.assign({ id, codigo, nome: 'Produto ' + codigo, gtin: '', formato: 'S', situacao: 'A', pesoBruto: 0.2, pesoLiquido: 0.2, dimensoes: { largura: 10, altura: 3, profundidade: 3, unidadeMedida: 1 }, fornecedor: { precoCusto: 1.5 } }, mais);
function montar(nome, soRota) {
  const dir = path.join(tmp, nome); fs.mkdirSync(dir);
  const b = { produtos: [], pedidos: [], falha: null };
  const blingGet = async (u) => {
    b.pedidos.push(u); const f = b.falha && b.falha(u); if (f) return f;
    const q = new URL('http://b' + u), id = /^\/produtos\/(\d+)$/.exec(q.pathname);
    if (id) { const p = b.produtos.find((x) => String(x.id) === id[1]); return p ? { ok: true, data: { data: p } } : { ok: false, status: 404 }; }
    return { ok: true, data: { data: b.produtos.filter((x) => x.codigo === q.searchParams.get('codigo')) } };
  };
  const conta = (sku, id, qtd, end) => { const r = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }).definir({ endereco: end || 'A-01-01-01', sku, qtd, quem: 'x', produto: id ? { id } : {} }); assert.ok(r.ok, r.erro); };
  const liga = (mais) => CT.registrar(nome, Object.assign({ blingGet, CACHE_DIR: dir, agora: () => hora, dorme: async () => {} }, mais)); if (!soRota) liga();
  return { dir, b, blingGet, conta, liga, peca: (id) => { const t = CAT.porId(dir); return t.porId[id] || null; }, kg: (sku, id) => GP.kgDaPeca(GP.lerArquivo(dir).skus[sku], id) };
}

(async () => {
  /* 1. pela rota do bipe: o Bling respondeu, e o peso, a medida e o custo já valem no WMS, sem planilha e sem esperar a madrugada */
  const G = montar('girassol', true), IDX = path.join(G.dir, 'idx.json'), pre = require('../lib/checkout/config-empresa').prefixoDe('girassol'), lerIndiceEan = () => readJson(IDX, {});
  const P = require('../lib/checkout/produtos').criar({ tag: 'T', base: { blingGet: G.blingGet, sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan, writeJson, readJson, EAN_INDEX_FILE: IDX, CACHE_DIR: G.dir } });
  const rota = require('../lib/checkout/rotas-catalogo').criar({ prefixo: pre, empresa: 'girassol', json: (r, st, c) => { r.c = c; }, ehAdmin: () => true, skuEanCache: () => ({}), getPossiveisGtins: P.getPossiveisGtins, primeiraImagem: P.primeiraImagem, locCache: () => ({}), localizacaoDeProduto: () => '',
    indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({ fim: 'x' }), blingGet: G.blingGet, lerIndiceEan, salvarNoIndiceEan: P.salvarNoIndiceEan, produtoDetalhe: P.produtoDetalhe, esquecerDetalhe: P.esquecerDetalhe, CACHE_DIR: G.dir });
  const pede = async (c) => { const r = {}; await rota({ headers: {} }, r, new URL('http://h' + pre + c), 'GET'); return r.c; };
  G.b.produtos = [prod(1, 'Capa-x', { gtin: '7898680308751' }), prod(2, 'KIT', { formato: 'E' }), prod(3, 'SEM', { pesoBruto: 0, pesoLiquido: 0, dimensoes: { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 }, fornecedor: {} })];
  assert.deepStrictEqual([(await pede('/buscar-produto?q=Capa-x')).produto.pm_falta, G.peca('1'), G.kg('CAPA-X', 1)], [[], { m3: 0.00009, custo: 1.5, medida: { l: 10, a: 3, p: 3 } }, 0.2]);
  assert.strictEqual(CAT.acharId(G.dir, '7898680308751', 'ean'), '1');
  assert.ok((await pede('/indexar-status')).tabela_wms, 'o andamento aparece');
  await pede('/buscar-produto?q=KIT'); assert.strictEqual(G.peca('2'), null, 'o kit não tem estoque dele');
  /* quem não tem mesmo: continua sem, e a tela pede */
  assert.deepStrictEqual([(await pede('/buscar-produto?q=SEM')).produto.pm_falta, G.peca('3'), G.kg('SEM', 3)], [['kg', 'medida'], { m3: null, custo: null }, null]);
  { const f = path.join(G.dir, CAT.ARQUIVO), ino = fs.statSync(f).ino; await pede('/buscar-produto?q=Capa-x'); assert.strictEqual(fs.statSync(f).ino, ino, 'nada mudou: não grava'); }
  /* o disco que não grava não derruba o bipe */
  { const w = fs.renameSync; fs.renameSync = (a, b) => { if (String(b).endsWith(CAT.ARQUIVO)) throw new Error('cheio'); return w(a, b); };
    G.b.produtos.push(prod(4, 'NOVO')); try { assert.strictEqual((await pede('/buscar-produto?q=NOVO')).produto.sku, 'NOVO'); } finally { fs.renameSync = w; } assert.strictEqual(G.peca('4'), null); }

  /* (Codex #2536) o detalhe que ficou na memória do bipe não desfaz o que foi lido depois; e o seguinte já vem com o de agora */
  { G.conta('SEM', 3, 1); await pede('/buscar-produto?q=SEM'); const velho = await P.produtoDetalhe(3); await P.produtoDetalhe('3'); G.b.produtos[2] = prod(3, 'SEM', { pesoBruto: 0.7 });
    CT.tocar('girassol'); await new Promise((ok) => setTimeout(ok, 5)); const nOutra = G.b.pedidos.length; assert.deepStrictEqual([G.kg('SEM', 3), nOutra > 0], [0.7, true]);
    CAT.doDetalhe(G.dir, [velho]); assert.strictEqual(G.kg('SEM', 3), 0.7); assert.deepStrictEqual([(await P.produtoDetalhe(3)).pesoBruto, (await P.produtoDetalhe('3')).pesoBruto], [0.7, 0.7], 'a memória foi esquecida, pelo número e pelo texto'); }

  /* (30/12, o LTJ40-BRANCO-A) o que só entrou pelo 📥 Guardar da nota, sem o id do Bling: ganha o dele pelo código, e a medida e o custo aparecem na mesma passada */
  { const N = montar('nota'), E = GE.criar({ arquivo: path.join(N.dir, 'galpao-estoque.json') }), ids = () => { const m = {}; for (const p of E.resumo().produtos) m[p.sku] = p.id == null ? null : String(p.id); return m; };
    const guarda = (sku, end, n) => { const r = E.guardar({ endereco: end, sku, qtd: 2, envio: 'guarda-000' + n, nota: '082754', quem: 'Lucas', agora: hora, produto: { nome: sku } }); assert.ok(r.ok, r.erro); };
    N.b.produtos = [prod(21, 'LTJ40-BRANCO-A'), prod(22, 'novo-x'), prod(23, 'DUPLO'), prod(24, 'DUPLO'), prod(25, 'JA-TEM'), prod(26, 'BRIGA')]; CAT.doDetalhe(N.dir, [prod(21, 'LTJ40-BRANCO-A'), prod(23, 'DUPLO'), prod(27, 'BRIGA')], hora);
    let idx = { 1: { id: 22, sku: 'novo-x' }, 'sku:novo-x': { id: 22, sku: 'novo-x' }, 'sku:DUPLO': { id: 24, sku: 'DUPLO' }, 'sku:BRIGA': { id: 26, sku: 'BRIGA' }, 'sku:JA-TEM': { id: 99, sku: 'JA-TEM' }, 'sku:VOL-PARTE2': { id: 28, sku: 'VOL-parte2' } }; N.liga({ lerIndiceEan: () => idx });
    ['LTJ40-BRANCO-A', 'NOVO-X', 'DUPLO', 'NINGUEM', 'BRIGA'].forEach((s2, n) => guarda(s2, 'B-08-01-01', n)); assert.ok(VOL.marcar(N.dir, 'VOL', 2, 'x', hora).ok); guarda('VOL-parte2', 'B-08-01-01', 7);
    N.conta('ZERADO', null, 1); N.conta('ZERADO', null, 0); idx['sku:ZERADO'] = { id: 29, sku: 'ZERADO' };
    assert.strictEqual(ids()['LTJ40-BRANCO-A'], null); const foto = E.resumo().produtos.map((p) => [p.sku, p.total]);
    const r1 = await CT.tocar('nota'); assert.deepStrictEqual([r1.ok, r1.ids.map((x) => x.sku + ':' + x.id).sort()], [true, ['LTJ40-BRANCO-A:21', 'NOVO-X:22', 'ZERADO:29']]);
    assert.deepStrictEqual(ids(), { 'LTJ40-BRANCO-A': '21', 'NOVO-X': '22', DUPLO: null, NINGUEM: null, BRIGA: null, 'VOL-parte2': null, ZERADO: '29' }); assert.deepStrictEqual(E.resumo().produtos.map((p) => [p.sku, p.total]), foto, 'a contagem não muda');
    assert.deepStrictEqual([N.peca('22').m3, N.kg('NOVO-X', 22), (await CT.tocar('nota')).ids], [0.00009, 0.2, undefined]);
    /* o id que já está em outra posição vale antes do índice; e o SKU trocado depois acompanha */
    N.conta('JA-TEM', 25, 1, 'A-01-01-02'); const f = path.join(N.dir, 'galpao-estoque.json'), j = readJson(f); j.itens['B-08-01-01']['JA-TEM'] = Object.assign({}, j.itens['A-01-01-02']['JA-TEM'], { id: null }); writeJson(f, j);
    assert.deepStrictEqual((await CT.tocar('nota')).ids, [{ sku: 'JA-TEM', id: '25' }]); assert.deepStrictEqual(readJson(f).itens['B-08-01-01']['JA-TEM'].id, '25');
    assert.strictEqual(require('../lib/galpao-sku-trocado').acompanhar({ CACHE_DIR: N.dir, produtos: [{ id: 21, codigo: 'LTJ40-NOVO' }], agora: hora }).trocados.length, 1);
    /* a tabela que não lê, e a contagem que não grava: a passada diz, nada muda */
    guarda('TARDE', 'B-08-01-01', 9); idx['sku:TARDE'] = { id: 30, sku: 'TARDE' }; const ren = fs.renameSync; fs.renameSync = (a, b2) => { if (path.basename(b2) === 'galpao-estoque.json') throw new Error('cheio'); return ren(a, b2); }; try { assert.strictEqual((await CT.tocar('nota')).ok, false); } finally { fs.renameSync = ren; } assert.strictEqual(ids().TARDE, null);
    { const ft = path.join(N.dir, CAT.ARQUIVO), x = fs.readFileSync(ft); fs.writeFileSync(ft, '{'); assert.strictEqual((await CT.tocar('nota')).ok, false); assert.strictEqual(ids().TARDE, null); fs.writeFileSync(ft, x); } assert.strictEqual((await CT.tocar('nota')).ids.length, 1); }

  /* pela rota de produção: o índice da busca vai junto */
  { writeJson(IDX, Object.assign(lerIndiceEan(), { 'sku:SO-INDICE': { id: 40, sku: 'SO-INDICE' } })); G.b.produtos.push(prod(40, 'SO-INDICE')); G.conta('SO-INDICE', null, 2); assert.deepStrictEqual([(await CT.tocar('girassol')).ids, G.peca('40') && G.peca('40').m3], [[{ sku: 'SO-INDICE', id: '40' }], 0.00009]); }

  /* 2. quem já foi contado é completado sozinho; quem tem tudo e quem não está contado não gastam consulta */
  const M = montar('good');
  M.b.produtos = [prod(10, 'A'), prod(11, 'B'), prod(12, 'C'), prod(14, 'VAZIO', { pesoBruto: 0, pesoLiquido: 0 }), prod(15, 'GH1T')];
  CAT.doDetalhe(M.dir, [prod(11, 'B')], hora);
  assert.ok(VOL.marcar(M.dir, 'GH1T', 2, 'x', hora).ok);
  M.conta('A', 10, 5); M.conta('B', 11, 5); M.conta('VAZIO', 14, 1); M.conta('SEMID', null, 1); M.conta('GH1T-parte2', 15, 3); M.conta('SUMIU', 99, 1); M.conta('ZEROU', 98, 1); M.conta('ZEROU', 98, 0);
  let r = await CT.tocar('good');
  assert.deepStrictEqual([r, M.b.pedidos.sort()], [{ ok: true, lidos: 2, gravados: 2, faltam: 0 }, ['/produtos/10', '/produtos/14', '/produtos/99']]);
  assert.deepStrictEqual([M.kg('A', 10), M.peca('10').m3, M.peca('10').custo, M.kg('VAZIO', 14), M.peca('14').m3], [0.2, 0.00009, 1.5, null, 0.00009]);
  /* o que o Bling não tem é perguntado de novo em uma hora, e entra quando preencherem lá */
  M.b.pedidos.length = 0; hora += 3500000; await CT.tocar('good'); assert.deepStrictEqual(M.b.pedidos, []);
  M.b.produtos[3].pesoBruto = 0.7; hora += 200000; await CT.tocar('good');
  assert.deepStrictEqual([M.b.pedidos.sort(), M.kg('VAZIO', 14), Object.keys(readJson(path.join(M.dir, CT.ARQUIVO)).ids)], [['/produtos/14', '/produtos/99'], 0.7, ['14', '99']]);
  /* cada motivo sozinho pede: sem peso, sem medida, sem custo */
  for (const [i, mais] of [[20, { pesoBruto: 0, pesoLiquido: 0 }], [21, { dimensoes: { largura: 0, altura: 1, profundidade: 1 } }], [22, { fornecedor: {} }]]) { CAT.doDetalhe(M.dir, [prod(i, 'M' + i, mais)], hora); M.conta('M' + i, i, 1, 'A-02-01-01'); M.b.produtos.push(prod(i, 'M' + i)); }
  M.b.pedidos.length = 0; await CT.tocar('good'); assert.deepStrictEqual(M.b.pedidos.sort(), ['/produtos/20', '/produtos/21', '/produtos/22']);
  assert.deepStrictEqual([M.kg('M20', 20), M.peca('21').m3, M.peca('22').custo], [0.2, 0.00009, 1.5]);
  /* só sem custo: de hora em hora também (o dono, 30/12: "custo … já preenchi no bling") */
  M.b.produtos.push(prod(23, 'M23', { fornecedor: {} })); M.conta('M23', 23, 1, 'A-02-01-01'); await CT.tocar('good'); hora += 3500000; M.b.pedidos.length = 0;
  await CT.tocar('good'); assert.ok(!M.b.pedidos.includes('/produtos/23')); hora += 200000; M.b.produtos[M.b.produtos.length - 1] = prod(23, 'M23'); await CT.tocar('good'); assert.strictEqual(M.peca('23').custo, 1.5);

  /* 3. o Bling que não responde: para, o lido fica, ninguém mais fica marcado; e o teto por passada */
  const A = montar('amb');
  assert.deepStrictEqual([await CT.tocar('amb'), A.b.pedidos.length], [{ ok: true, lidos: 0, gravados: 0, faltam: 0 }, 0], 'sem WMS: nada');
  for (let i = 1; i <= CT.MAX + 5; i++) { A.b.produtos.push(prod(100 + i, 'T' + i)); A.conta('T' + i, 100 + i, 1); }
  A.b.falha = () => (A.b.pedidos.length === 3 ? { ok: false, status: 429 } : null);
  r = await CT.tocar('amb'); assert.deepStrictEqual([r.ok, r.gravados, /429/.test(r.erro), A.b.pedidos.length, Object.keys(readJson(path.join(A.dir, CT.ARQUIVO)).ids).length], [false, 2, true, 3, 2]);
  A.b.falha = null; A.b.pedidos.length = 0; r = await CT.tocar('amb'); assert.deepStrictEqual([r.lidos, r.faltam, A.b.pedidos.length], [CT.MAX, 3, CT.MAX]);
  assert.strictEqual((await CT.tocar('amb')).lidos, 3);
  /* (Codex #2536) muitos que o Bling não tem não prendem o último: o nunca perguntado vai antes do que já venceu */
  { const Z = montar('leroy'); for (let i = 1; i <= CT.MAX * 2; i++) Z.conta('F' + String(i).padStart(3, '0'), 500 + i, 1);
    await CT.tocar('leroy'); hora += 2 * 3600000; Z.b.pedidos.length = 0; await CT.tocar('leroy'); assert.deepStrictEqual([Z.b.pedidos.length, Z.b.pedidos.includes('/produtos/' + (500 + CT.MAX * 2)), Z.b.pedidos.includes('/produtos/501')], [CT.MAX, true, false]);
    hora += 2 * 3600000; Z.b.pedidos.length = 0; await CT.tocar('leroy'); assert.ok(Z.b.pedidos.includes('/produtos/501'), 'e os de antes voltam, na vez deles'); }
  /* (Codex #2536) o bipe que leu de novo enquanto a fila andava é o mais novo */
  { const Q = montar('pneu'); Q.b.produtos = [prod(1, 'Q1'), prod(2, 'Q2')]; Q.conta('Q1', 1, 1); Q.conta('Q2', 2, 1);
    Q.liga({ dorme: async () => { hora += 5; CAT.doDetalhe(Q.dir, [prod(1, 'Q1', { pesoBruto: 9 })], hora); hora += 5; } }); await CT.tocar('pneu'); assert.deepStrictEqual([Q.kg('Q1', 1), Q.kg('Q2', 2), CAT.ler(Q.dir).produtos['2'].d], [9, 0.2, hora]); }
  /* a tabela que não grava: diz, e ninguém fica marcado */
  { A.b.produtos.push(prod(300, 'Z')); A.conta('Z', 300, 1); const w = fs.renameSync; fs.renameSync = (a, b) => { if (String(b).endsWith(CAT.ARQUIVO)) throw new Error('cheio'); return w(a, b); };
    try { r = await CT.tocar('amb'); } finally { fs.renameSync = w; } assert.deepStrictEqual([r.ok, '300' in readJson(path.join(A.dir, CT.ARQUIVO)).ids], [false, false]); assert.strictEqual((await CT.tocar('amb')).gravados, 1); }
  /* a contagem que não lê: erro dito, nada no Bling */
  { const f = path.join(A.dir, 'galpao-estoque.json'), t = fs.readFileSync(f); fs.writeFileSync(f, '{'); A.b.pedidos.length = 0; r = await CT.tocar('amb'); assert.deepStrictEqual([r.ok, A.b.pedidos.length], [false, 0]); fs.writeFileSync(f, t); }

  /* 4. a planilha e o detalhe: a exportada ANTES do bipe não desfaz o que ele trouxe (e traz o resto); a exportada depois manda; o custo da planilha não é trocado */
  const D = path.join(tmp, 'd'), CAB = ['ID', 'Código', 'Marca', 'Peso bruto (Kg)', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida', 'Preço de custo'];
  CAT.doDetalhe(D, [prod(1, 'X', { pesoBruto: 2 })], hora);
  CAT.importar(D, [CAB, ['1', 'X-VELHO', 'KaQi', '1,000', '1', '1', '1', 'Centímetro', '9,9']], { quando: hora - 1000 });
  let y = CAT.produto(D, '1').produto; assert.deepStrictEqual([y['Código'], y.Marca, y['Peso bruto (Kg)'], y['Largura do produto'], y['Preço de custo'], GP.kgDaPeca(GP.lerArquivo(D).skus.X, 1)], ['X', 'KaQi', 2, 10, '9,9', 2]);
  assert.strictEqual(CAT.linhaDaTabela(D, 'X').em, hora, 'a hora da medida é a do Bling lido agora');
  CAT.doDetalhe(D, [prod(1, 'X', { pesoBruto: 2, fornecedor: { precoCusto: 1.5 } })], hora + 1); assert.strictEqual(CAT.porId(D).porId['1'].custo, 9.9);
  CAT.importar(D, [CAB, ['1', 'X', 'KaQi', '3,000', '1', '1', '1', 'Centímetro', '9,9']], { quando: hora + 5000 });
  y = CAT.produto(D, '1').produto; assert.deepStrictEqual([y['Peso bruto (Kg)'], y['Largura do produto']], ['3,000', '1']);
  CAT.doDetalhe(D, [prod(1, 'X', { pesoBruto: 2 })], hora + 4000); assert.strictEqual(CAT.produto(D, '1').produto['Peso bruto (Kg)'], '3,000', '(Codex #2536) o detalhe lido antes desta planilha não a desfaz');
  /* (Codex #2536) o confirmado sem mudar: a planilha exportada antes da confirmação não o desfaz */
  { const K = path.join(tmp, 'k'), H = 3600000; CAT.doDetalhe(K, [prod(1, 'X', { pesoBruto: 2 })], hora); const f = path.join(K, CAT.ARQUIVO), i0 = fs.statSync(f).ino;
    CAT.doDetalhe(K, [prod(1, 'X', { pesoBruto: 2 })], hora + H - 1); assert.strictEqual(fs.statSync(f).ino, i0, 'dentro da hora: não grava'); CAT.doDetalhe(K, [prod(1, 'X', { pesoBruto: 2 })], hora + H);
    CAT.importar(K, [CAB, ['1', 'X', 'KaQi', '1,000', '1', '1', '1', 'Centímetro', '9,9']], { quando: hora + H / 2 }); assert.strictEqual(CAT.produto(K, '1').produto['Peso bruto (Kg)'], 2); }
  /* o campo que o detalhe não trouxe fica; a medida em outra unidade não vira centímetro; o peso zerado no Bling sai */
  CAT.doDetalhe(D, [{ id: 1, codigo: 'X', nome: 'n', formato: 'S' }], hora + 6000); assert.deepStrictEqual([CAT.porId(D).porId['1'].m3, CAT.produto(D, '1').produto['Peso bruto (Kg)']], [0.000001, '3,000']);
  CAT.doDetalhe(D, [prod(1, 'X', { pesoBruto: 0, pesoLiquido: 0, dimensoes: { largura: 2, altura: 2, profundidade: 2, unidadeMedida: 0 } })], hora + 7000); assert.deepStrictEqual([CAT.porId(D).porId['1'].m3, CAT.pesos(D).X.bruto], [null, null]);
  /* (Codex #2536) o que o Bling respondeu vazio não volta pela planilha de antes; a de depois manda */
  CAT.importar(D, [CAB, ['1', 'X', 'KaQi', '3,000', '1', '1', '1', 'Centímetro', '9,9']], { quando: hora + 6500 }); assert.deepStrictEqual([CAT.porId(D).porId['1'].m3, CAT.pesos(D).X.bruto, CAT.porId(D).porId['1'].custo], [null, null, 9.9]);
  CAT.importar(D, [CAB, ['1', 'X', 'KaQi', '3,000', '1', '1', '1', 'Centímetro', '9,9']], { quando: hora + 9000 }); assert.deepStrictEqual([CAT.porId(D).porId['1'].m3, CAT.pesos(D).X.bruto], [0.000001, 3]);

  /* 5. o peso da madrugada e o da tabela: vale o mais novo; o mesmo código em dois cadastros não vale; o que o Bling respondeu sem peso depois apaga o de antes */
  const W = path.join(tmp, 'w'); fs.mkdirSync(W);
  const guarda = (skus) => writeJson(path.join(W, GP.ARQUIVO), { skus }), em = (t) => new Date(t).toISOString();
  CAT.doDetalhe(W, [prod(1, 'N', { pesoBruto: 5 }), prod(2, 'DUPLO'), prod(3, 'duplo'), prod(4, 'ZERO', { pesoBruto: 0, pesoLiquido: 0 })], hora);
  guarda({ N: { id: '1', bruto: 4, liquido: null, em: em(hora + 1) }, ZERO: { id: '4', bruto: 8, liquido: null, em: em(hora - 9) } });
  assert.deepStrictEqual([GP.kgDaPeca(GP.lerArquivo(W).skus.N, 1), GP.lerArquivo(W).skus.DUPLO, GP.kgDaPeca(GP.lerArquivo(W).skus.ZERO, 4)], [4, undefined, null]);
  guarda({ N: { id: '1', bruto: 4, liquido: null, em: em(hora - 1) } }); assert.strictEqual(GP.kgDaPeca(GP.lerArquivo(W).skus.N, 1), 5);
  guarda({ N: { id: '1', bruto: null, liquido: null, em: em(hora - 9) } }); assert.strictEqual(GP.kgDaPeca(GP.lerArquivo(W).skus.N, 1), 5);
  guarda({ N: { id: '1', bruto: null, liquido: null, em: em(hora + 9) } }); assert.strictEqual(GP.kgDaPeca(GP.lerArquivo(W).skus.N, 1), null, '(Codex #2536) a madrugada leu depois que o Bling ficou sem peso');
  /* (Codex #2536) a planilha sem as colunas do peso, e o detalhe sem o peso, não fazem o de antes parecer novo; a linha de antes desta regra vale pela hora da planilha */
  { const V = path.join(tmp, 'v'), peso = () => GP.kgDaPeca(GP.lerArquivo(V).skus.X, 1), cab = ['ID', 'Código', 'Peso bruto (Kg)']; fs.mkdirSync(V); CAT.importar(V, [cab, ['1', 'X', '1,000']], { quando: hora });
    writeJson(path.join(V, GP.ARQUIVO), { skus: { X: { id: '1', bruto: 2, liquido: null, em: em(hora + 10) } } }); assert.strictEqual(peso(), 2);
    CAT.importar(V, [['ID', 'Código', 'Descrição'], ['1', 'X', 'novo nome']], { quando: hora + 20 }); assert.strictEqual(peso(), 2); CAT.doDetalhe(V, [{ id: 1, codigo: 'X', nome: 'n', formato: 'S' }], hora + 30); assert.strictEqual(peso(), 2);
    CAT.doDetalhe(V, [prod(1, 'X', { pesoBruto: 7 })], hora + 40); assert.strictEqual(peso(), 7); CAT.importar(V, [cab, ['1', 'X', '5,000']], { quando: hora + 35 }); assert.strictEqual(peso(), 7); CAT.importar(V, [cab, ['1', 'X', '5,000']], { quando: hora + 50 }); assert.strictEqual(peso(), 5);
    const j = readJson(path.join(V, CAT.ARQUIVO)); delete j.produtos['1'].emPeso; writeJson(path.join(V, CAT.ARQUIVO), j); assert.strictEqual(peso(), 5); CAT.importar(V, [['ID', 'Código', 'Descrição'], ['1', 'X', 'n']], { quando: hora + 90 }); writeJson(path.join(V, GP.ARQUIVO), { skus: { X: { id: '1', bruto: 6, liquido: null, em: em(hora + 60) } } }); assert.strictEqual(peso(), 6); }
  /* (Codex #2539) o peso apagado no Bling depois da leitura da madrugada: sem peso, e o produto volta pra fila; o detalhe que não traz o peso não apaga nada, nem a linha de antes desta regra */
  { const V = path.join(tmp, 'apagado'), kg = () => GP.kgDaPeca(GP.lerArquivo(V).skus.X, 1), noite = (t) => writeJson(path.join(V, GP.ARQUIVO), { skus: { X: { id: '1', bruto: 0.2, liquido: null, em: em(t) } } }), p0 = (m) => Object.assign({ id: 1, codigo: 'X', nome: 'n', formato: 'S' }, m); fs.mkdirSync(V);
    noite(hora); CAT.doDetalhe(V, [p0()], hora + 10); assert.strictEqual(kg(), 0.2); CAT.doDetalhe(V, [p0({ pesoBruto: 0, pesoLiquido: 0 })], hora + 20); assert.strictEqual(kg(), null); noite(hora + 30); assert.strictEqual(kg(), 0.2);
    const j = readJson(path.join(V, CAT.ARQUIVO)); delete j.produtos['1'].emPeso; j.produtos['1'].em = hora + 90; writeJson(path.join(V, CAT.ARQUIVO), j); assert.strictEqual(kg(), 0.2); }
  /* (Codex #2536) cada coluna com a hora dela: a resposta só com o peso não segura a medida da planilha exportada depois da medida; e a coluna que o Bling volta a responder igual conta como confirmada */
  { const V = path.join(tmp, 'campo'), m3 = () => CAT.porId(V).porId['1'].m3, so = (o, t) => CAT.doDetalhe(V, [Object.assign({ id: 1, codigo: 'X', nome: 'n', formato: 'S' }, o)], t), dim = (n) => ({ dimensoes: { largura: n, altura: n, profundidade: n, unidadeMedida: 1 } });
    const pl = (n, kg) => [['ID', 'Código', 'Peso bruto (Kg)', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['1', 'X', kg, n, n, n, 'Centímetro']], kg = () => GP.kgDaPeca(GP.lerArquivo(V).skus.X, 1); fs.mkdirSync(V);
    so(dim(10), hora + 1000); so({ pesoBruto: 3 }, hora + 4000); CAT.importar(V, pl('20,00', '9,000'), { quando: hora + 3000 }); assert.deepStrictEqual([m3(), kg()], [0.008, 3]);
    so({ pesoBruto: 3 }, hora + 7200000); so(dim(20), hora + 7300000); CAT.importar(V, pl('30,00', '9,000'), { quando: hora + 7250000 }); assert.strictEqual(m3(), 0.008, 'a medida confirmada pelo Bling depois da exportação'); }
  assert.ok(!('tabela' in readJson(path.join(W, GP.ARQUIVO)).skus.N), 'só na leitura: o arquivo da madrugada não muda');
  fs.writeFileSync(path.join(W, CAT.ARQUIVO), '{'); guarda({ N: { id: '1', bruto: 4, liquido: null, em: em(1) } }); assert.strictEqual(GP.kgDaPeca(GP.lerArquivo(W).skus.N, 1), 4, 'a tabela que não lê não derruba os pesos');
  assert.strictEqual(CAT.doDetalhe(W, [prod(9, 'Q')]).ok, false); assert.strictEqual(fs.readFileSync(path.join(W, CAT.ARQUIVO), 'utf8'), '{', 'a tabela ilegível não é trocada');

  /* 6. uma passada por vez, e o agendador toca depois do produto novo */
  const dois = await Promise.all([CT.tocar('amb'), CT.tocar('amb')]); assert.deepStrictEqual([!!dois[0], dois[1], await CT.tocar('nenhuma'), CT.estado('nenhuma')], [true, null, null, null]);
  assert.throws(() => CT.registrar('x', { blingGet: 1 }), /falta CACHE_DIR/);
  { const nada = async () => {}, ints = []; require('../lib/checkout/agendador').criarAgendador({ empresa: 'amb', mlSyncFees: nada, custoSync: nada, custoDiario: nada, varrerCancelados: nada, mlBillingSync: nada, vendasSync: nada, rodarCiclo: nada, log: () => {}, plano: { motor: { tocar: nada }, criarPlano: () => null, existe: () => false }, setTimeout: () => 0, setInterval: (f, ms) => { ints.push([f, ms]); return 0; } })();
    const antes = CT.estado('amb').em; hora += 60000; await ints.find((x) => x[1] === 600000)[0](); assert.notStrictEqual(CT.estado('amb').em, antes); }
  console.log = log; console.log('ok — o WMS guarda o peso, a medida e o custo que o Bling respondeu no bipe, e busca sozinho os que faltam dos contados');
})().catch((e) => { console.log = log; console.warn = warn; console.error(e); process.exit(1); });
