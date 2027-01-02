'use strict';
/* 31/12/2026 — a troca na separação pede recontagem (lib/galpao-trocados + lib/galpao-ciclica, motivo 'trocado'). O dono: "esse produto aí na GOOD, 2 peças": a venda era do X, saiu o Y. No Bling fica
   elas por elas; no WMS, a posição contada antes da troca fica com o X a menos e o Y a mais.
   A: a anotação · B: quais posições contar, e a ordem · C: na 📋 fila e na rota, com as peças de produção. (Quem anota, ao guardar: scripts/teste-galpao-devolucao-trocada.js) */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const T = require('../lib/galpao-trocados'), C = require('../lib/galpao-ciclica');
let fim = false; process.on('exit', (c) => { if (!fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trocados-')), DIA = 86400000, AG = Date.UTC(2026, 11, 31, 20), d = (n) => new Date(AG - n * DIA).toISOString(); let nPasta = 0; const pasta = () => path.join(tmp, 'p' + ++nPasta);
for (const [k, v] of [['GALPAO_ENDERECOS_FILE', 'cad'], ['GALPAO_MEDIDAS_FILE', 'medidas'], ['GALPAO_PLANTA_FILE', 'planta']]) process.env[k] = path.join(tmp, v + '.json');

(async () => {
  /* ═══ A ═══ */
  { const p = pasta(); assert.deepStrictEqual(T.ler(p, AG), { ok: true, produtos: {} }, 'nunca houve troca'); assert.deepStrictEqual(T.anotar(p, { veio: 'g12-b-g9', dizia: ['GLOBO12-BRANCO'], nota: 81895, em: AG }), { ok: true });
    const f = { em: d(0), nota: '81895', veio: 'G12-B-G9', dizia: ['GLOBO12-BRANCO'] }; assert.deepStrictEqual(T.ler(p, AG), { ok: true, produtos: { 'G12-B-G9': f, 'GLOBO12-BRANCO': f } }, 'os DOIS produtos: o que veio e o que a nota diz');
    /* outra troca não apaga a de antes; a mais nova do mesmo produto vale; a velha caduca */
    T.anotar(p, { veio: 'Z', dizia: ['G12-B-G9', 'W'], nota: null, em: AG + DIA }); const l = T.ler(p, AG + DIA).produtos; assert.deepStrictEqual([Object.keys(l).sort(), l['G12-B-G9'].veio, l['GLOBO12-BRANCO'].nota, l.W.nota], [['G12-B-G9', 'GLOBO12-BRANCO', 'W', 'Z'], 'Z', '81895', null]);
    assert.deepStrictEqual(Object.keys(T.ler(p, AG + 120 * DIA).produtos).sort(), ['G12-B-G9', 'W', 'Z']); assert.deepStrictEqual(T.ler(p, AG + 122 * DIA).produtos, {});
    /* sem os dois lados não há o que contar; o estragado é dito ao ler, e recomeça ao anotar; sem conseguir gravar, diz */
    { const q = pasta(); for (const o of [{ veio: 'A', dizia: [] }, { veio: '', dizia: ['B'] }, { veio: 'A' }]) assert.deepStrictEqual(T.anotar(q, Object.assign({ em: AG }, o)), { ok: true }); assert.strictEqual(fs.existsSync(path.join(q, T.ARQUIVO)), false); }
    for (const x of ['{estragado', '[]', '{"produtos":[]}', '{}']) { fs.writeFileSync(path.join(p, T.ARQUIVO), x); assert.deepStrictEqual(T.ler(p, AG), { ok: false, erro: 'o arquivo dos produtos trocados está estragado' }); } T.anotar(p, { veio: 'A', dizia: ['B'], em: AG }); assert.deepStrictEqual(Object.keys(T.ler(p, AG).produtos), ['A', 'B']);
    { const q = pasta(); fs.mkdirSync(path.join(q, T.ARQUIVO), { recursive: true }); assert.ok(/^não li os produtos trocados/.test(T.ler(q, AG).erro)); assert.ok(/^não anotei a troca/.test(T.anotar(q, { veio: 'A', dizia: ['B'], em: AG }).erro)); } }

  /* ═══ B ═══ */
  { const tr = { X: { em: d(1), nota: '81895', veio: 'Y', dizia: ['X'] }, Y: { em: d(1), nota: '81895', veio: 'Y', dizia: ['X'] }, W: { em: d(3), nota: null, veio: 'W', dizia: ['K'] } }, it = (sku, dias, o) => Object.assign({ sku, qtd: 10, contado_em: dias == null ? null : d(dias) }, o);
    const pos = { 'A-01': [it('X', 5)], 'A-02': [it('Y', 0)], 'A-03': [it('Y', 5, { fechada: true })], 'A-04': [it('N', 5), it('Y', 2)], 'A-05': [it('N', 5)], 'A-06': [it('W', null)], 'A-07': [it('D', 8, { divergiu_em: d(8) })], 'A-08': [it('X', 1)], 'A-09': [it('X', 5, { qtd: 0 })] };
    const r = C.propor({ posicoes: pos, classes: {}, trocados: tr, agora: AG }); assert.deepStrictEqual(r.contar.map((x) => [x.codigo, x.motivo]), [['A-06', 'trocado'], ['A-01', 'trocado'], ['A-04', 'trocado'], ['A-07', 'divergencia']], 'a troca vem primeiro, da mais antiga; a contada depois, a caixa fechada, o outro produto e a vazia não entram');
    assert.deepStrictEqual([r.resumo, r.contar[1].troca, r.contar[1].skus], [{ trocado: 3, divergencia: 1, classe: 0, barata: 0, total: 4 }, { nota: '81895', veio: 'Y', dizia: ['X'] }, ['X']]); assert.deepStrictEqual(C.propor({ posicoes: pos, classes: {}, trocados: tr, excluir: ['A-01'], agora: AG }).contar.map((x) => x.codigo), ['A-06', 'A-04', 'A-07']);
    assert.strictEqual(C.porque(r.contar[1]), 'voltou produto trocado na devolução (NF 81895): a venda era X e saiu Y — conte pra acertar (contada há 5 dias)'); assert.strictEqual(C.porque(r.contar[0]), 'voltou produto trocado na devolução: a venda era K e saiu W — conte pra acertar (sem data da última contagem)');
    assert.deepStrictEqual(C.propor({ posicoes: pos, classes: {}, agora: AG }).resumo, { divergencia: 1, classe: 1, barata: 0, total: 2 }, 'sem troca, como sempre foi'); }

  /* ═══ C ═══ */
  { const G = require('../lib/galpao-enderecos'), GE = require('../lib/galpao-estoque'), R = require('../lib/checkout/rotas-galpao-local'), RT = require('../lib/checkout/rotas-galpao-tarefas');
    G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 1, aptos: 2 }).enderecos, 'x'); const dir = pasta(), est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }); let relogio = AG;
    const ctx = { prefixo: '/good', marca: require('../girassol-backup-offline/painel-marca.js'), CACHE_DIR: dir, empresaId: 'good', empresaNome: 'GOOD Import', readJson: (f, x) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return x; } }, MANIFEST_FILE: path.join(dir, 'm.json'), CONFERIDOS_FILE: path.join(dir, 'c.json'), readBody: async (q) => q.corpo,
      validarSessao: (c) => (c === 'est' ? { nome: 'lucas' } : null), souAdmin: () => false, json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => relogio, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: () => false, vizinha: () => null, posicaoNaPlanta: () => ({ existe: true }), erroDaPlanta: () => null };
    const conta = (e, sku, qtd, dias, o) => { const r = est.definir(Object.assign({ endereco: e, sku, qtd, master: false, produto: { nome: sku, img: null }, quem: 'teste', agora: AG - dias * DIA }, o)); assert.ok(r.ok, JSON.stringify(r)); };
    conta('A-02-01-01', 'G12-B-G9', 20, 5); conta('A-02-01-02', 'GLOBO12-BRANCO', 30, 5); conta('A-03-01-01', 'G12-B-G9', 40, 5, { master: true, por_caixa: 20 }); conta('A-03-01-02', 'OUTRO', 9, 5);
    fs.writeFileSync(path.join(dir, 'galpao-giro.json'), JSON.stringify({ em: d(0), produtos: {} })); const local = R.criar(ctx), tar = RT.criar(Object.assign({}, ctx, { ciclica: (q, ex) => local.ciclicaParaTarefas(ex) }));
    const fila = async () => { const res = {}; await tar({ headers: { cookie: 'est' } }, res, new URL('http://x/good/galpao-tarefas'), 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.o)); return res.o; }, contar = (o) => o.tarefas.filter((t) => t.tipo === 'contar').map((t) => [t.posicao, t.prioridade, /a venda era GLOBO12-BRANCO e saiu G12-B-G9/.test(t.detalhe)]);
    assert.deepStrictEqual(contar(await fila()), []); T.anotar(dir, { veio: 'G12-B-G9', dizia: ['GLOBO12-BRANCO'], nota: '81895', em: AG });
    assert.deepStrictEqual(contar(await fila()).sort(), [['A-02-01-01', 'amarela', true], ['A-02-01-02', 'amarela', true]], 'as soltas dos dois produtos; a caixa fechada e o outro produto não');
    /* contou uma: sai da fila, a outra fica. O arquivo estragado avisa, e a fila segue */
    relogio = AG + 3600000; conta('A-02-01-01', 'G12-B-G9', 18, -1 / 24); assert.deepStrictEqual(contar(await fila()).map((x) => x[0]), ['A-02-01-02']);
    T.anotarSaida(dir, { skus: [{ sku: 'OUTRO', qtd: 1 }], pedido: '7', em: relogio }); assert.deepStrictEqual(contar(await fila()).sort(), [['A-02-01-02', 'amarela', true], ['A-03-01-02', 'amarela', false]], '(02/01/2027) e o que foi embora sem separar');
    fs.writeFileSync(path.join(dir, T.ARQUIVO), '{x'); const e = await fila(); assert.deepStrictEqual([contar(e), JSON.stringify(e).includes('o arquivo dos produtos trocados está estragado')], [[], true]); }
  fs.rmSync(tmp, { recursive: true, force: true }); fim = true; console.log('ok — a troca na separação: guardou a peça trocada, as posições de peça solta dos dois produtos entram na 🔢 fila de contar, e saem quando alguém conta'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
