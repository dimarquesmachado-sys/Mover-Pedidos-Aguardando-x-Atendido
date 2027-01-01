'use strict';
/* 01/01/2027 — 📦 QUANTAS CAIXAS SÃO DE VERDADE. O dono: "Se precisar, manda medir novamente. Coloca na rotina de tarefas dos funcionários."
   O caso medido na produção: 120 caixas de lixa numa posição onde elas ocupariam 8 vezes o espaço (200 pacotes de 10 viraram "20 caixas de 10").
     A  a conta (lib/galpao-caixas-conferir): o que passa, o que não se sabe, o "está certo" que vence quando algo muda;
     B  o acerto (lib/galpao-estoque › acertarCaixas): com e sem código; o que não muda; o que se recusa; o ↩️ Desfazer e o 🕘 Histórico;
     C  da contagem à tarefa, à tela e à fila 🖨️; a empresa vizinha e quem pode;
     D  o quadro da tela. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'caixas-conferir-'));
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const C = require('../lib/galpao-caixas-conferir'), GE = require('../lib/galpao-estoque'), LPN = require('../lib/galpao-lpn');
const AG = Date.parse('2027-01-04T12:00:00Z');
const dir = (n) => { const d = path.join(tmp, n); fs.mkdirSync(d, { recursive: true }); return d; };
const M = { l: 20, a: 20, p: 20 };   /* (8 litros) */

(async () => {
  /* ═══ A — 80 × 40 × 20 cm úteis = 64 litros = 8 caixas de 20 cm ═══ */
  const nv = (nivel, o) => Object.assign({ nivel, largura: 80, livre: 22 }, o), meds = (o, n) => ({ 'A-13': Object.assign({ tipo: 'estante', prof: 40, niveis_med: [nv(1, n), nv(2)] }, o) });
  const P1 = 'A-13-01-01', P2 = 'A-13-02-01', cx = (sku, qtd, pc, o) => Object.assign({ sku, qtd, master: true, por_caixa: pc, medida: M }, o);
  assert.deepStrictEqual([C.espacoDe(meds(), P1), C.espacoDe(meds({ situacao: 'conferir' }), P1), C.espacoDe(meds({}, { conferir: true }), P1), C.espacoDe(meds({}, { largura: null }), P1), C.espacoDe(meds({}, { largura: -5 }), P1), C.espacoDe({}, P1), C.espacoDe(null, P1), C.espacoDe(meds(), 'x')], [64000, null, null, null, null, null, null, null]);
  { const q = (itens, conf, m) => C.daPosicao(m || meds(), P1, itens, conf);
    assert.strictEqual(q([cx('A', 100, 10)]), null, '10 caixas em 8: 1,25 vez, ainda passa (o fardo cede)');
    assert.deepStrictEqual(q([cx('A', 110, 10)]), { endereco: P1, vezes: 1.4, itens: [{ sku: 'A', qtd: 110, pecas: 110, caixas: 11, medida: M, ass: '110/11/10:20x20x20' }] });
    assert.deepStrictEqual(q([cx('A', 60, 10), cx('B', 60, 10), cx('C', 50, 50)]).itens.map((i) => i.sku), ['A', 'B'], 'é a soma da posição; a de 1 caixa só não tem o que dividir');
    assert.strictEqual(q([cx('A', 60, 10), { sku: 'S', qtd: 9000, master: false }, cx('D', 60, 10, { medida: null }), cx('E', 60, null), cx('F', 65, 10)]), null, 'peça solta, caixa sem medida, sem as peças por caixa ou que não fecha: fora da conta');
    assert.deepStrictEqual(q([cx('A', 117, 10, { soltas: 7 })]).itens[0], { sku: 'A', qtd: 117, pecas: 110, caixas: 11, medida: M, ass: '117/11/10:20x20x20' }, 'as soltas junto não são caixa');
    const cod = (n, o) => Object.assign({ sku: 'L', qtd: n * 10, master: true, lpn: Array.from({ length: n }, (_, i) => 'CXM-' + i), caixas: Array.from({ length: n }, () => ({ pecas: 10, medida: M })) }, o);
    assert.deepStrictEqual([q([cod(11)]).itens[0].caixas, q([cod(11)]).itens[0].ass, q([cod(11, { caixas: [] })]), q([cod(2, { caixas: [{ pecas: 1, medida: M }, { pecas: 1, medida: null }] })])], [11, '110/11/10:20x20x20', null, null]);
    assert.deepStrictEqual([q([cod(11, { caixas: cod(10).caixas }), cx('A', 110, 10)]).itens.map((i) => i.sku), q([cx('D', 90, 10, { medida: { l: 0, a: 1, p: 1 } }), cx('A', 110, 10)]).itens.map((i) => i.sku)], [['A'], ['A']], 'falta o conteúdo de uma caixa, ou a medida não vale: não se sabe');
    assert.strictEqual(q([cx('A', 110, 10)], null, {}), null);
    const conf = { [P1 + '|A']: { ass: '110/11/10:20x20x20' } };
    assert.deepStrictEqual([q([cx('a', 110, 10)], conf), q([cx('A', 120, 10)], conf).itens.length, q([cx('A', 110, 10), cx('B', 20, 10)], conf).itens.map((i) => i.sku)], [null, 1, ['B']], 'conferido não volta; mudou, volta; o outro da posição segue');
    assert.deepStrictEqual(C.quais({ medidas: meds(), posicoes: { [P1]: [cx('A', 110, 10)], [P2]: [cx('A', 200, 10)], 'A-13-02-02': [cx('A', 10, 10)] } }).map((x) => [x.endereco, x.vezes]), [[P2, 2.5], [P1, 1.4]]); }
  { const d = dir('conf');
    assert.deepStrictEqual([C.ler(d), C.conferir(d, { endereco: P1, sku: 'x', ass: '' }).st, C.conferir(d, { endereco: '', sku: 'x', ass: 'a' }).st], [{ ok: true, itens: {} }, 400, 400]);
    assert.ok(C.conferir(d, { endereco: P1, sku: 'x', ass: 'a' }, 'ana', AG).ok);
    assert.deepStrictEqual(C.ler(d).itens, { [P1 + '|X']: { ass: 'a', por: 'ana', em: '2027-01-04T12:00:00.000Z' } });
    fs.writeFileSync(C.arquivo(d), 'x'); assert.deepStrictEqual([C.ler(d).ok, C.conferir(d, { endereco: P1, sku: 'x', ass: 'a' }, 'ana', AG).st, fs.readFileSync(C.arquivo(d), 'utf8')], [false, 500, 'x']); }

  /* ═══ B ═══ */
  { const d = dir('b'), e = GE.criar({ arquivo: path.join(d, 'galpao-estoque.json') }), lido = () => JSON.parse(fs.readFileSync(path.join(d, 'galpao-estoque.json'), 'utf8'));
    const por = (sku, qtd, o) => { const r = e.definir(Object.assign({ endereco: P1, sku, qtd, quem: 'lucas', agora: AG }, o)); assert.ok(r.ok, r.erro); return r; };
    por('SEM', 200, { master: true, por_caixa: 10, medida: M });
    const ver = (sku) => e.doEndereco(P1, { caixas: true }).itens.find((x) => x.sku === sku), v = ver('SEM');
    const pede = (o) => e.acertarCaixas(Object.assign({ endereco: P1, sku: 'SEM', qtd: 200, contado_em: v.contado_em, tinha: 20, caixas: 1, medida: M, quem: 'bia', agora: AG + 1000 }, o));
    for (const [o, re] of [[{ caixas: 0 }, /quantas caixas/], [{ caixas: '1,5' }, /quantas caixas/], [{ medida: { l: 1 } }, /medida da caixa/], [{ caixas: 3 }, /não fecham 3 caixas iguais/], [{ caixas: 200 }, /dá 1 por caixa/], [{ endereco: '' }, /posição/], [{ sku: '' }, /SKU/]]) assert.ok(re.test(pede(o).erro), JSON.stringify(o) + ' → ' + pede(o).erro);
    for (const o of [{ qtd: 190 }, { contado_em: 'x' }, { tinha: 19 }, { sku: 'NAO' }, { endereco: P2 }]) assert.strictEqual(pede(o).mudou, true, JSON.stringify(o));
    assert.ok(e.travar('SEM')); assert.strictEqual(pede().travado, true); e.soltar('SEM');
    const antes = lido().itens[P1].SEM, r = pede({ sku: 'sem', caixas: '2', medida: { l: '46', a: 24, p: 64 } });
    assert.deepStrictEqual([r.ok, r.caixas, r.por_caixa, r.ficaram, r.sairam, r.lancamento.tipo, r.lancamento.qtd, r.lancamento.eram], [true, 2, 100, [], [], 'acertar', 2, 20]);
    const dep = lido().itens[P1].SEM;
    assert.deepStrictEqual(dep, Object.assign({}, antes, { por_caixa: 100, medida: { l: 46, a: 24, p: 64 } }), 'as peças, a hora, quem contou e a referência do Bling não mudam');
    assert.deepStrictEqual([e.caixaDe('SEM').por_caixa, e.caixaDe('SEM').medida], [100, { l: 46, a: 24, p: 64 }], 'a última conhecida acompanha');
    const df = e.desfaziveisDe('bia'), l = (df.lista || df).find((x) => x.tipo === 'acertar'); assert.deepStrictEqual([l.qtd, l.eram, l.celulas], [2, 20, [{ endereco: P1, antes: 200, depois: 200 }]]);
    assert.ok(e.desfazer({ quem: 'bia', id: l.id, agora: AG + 2000 }).ok);
    assert.deepStrictEqual([lido().itens[P1].SEM, e.caixaDe('SEM').por_caixa], [antes, 10], 'o desfazer volta tudo');
    assert.deepStrictEqual(e.historico({ sku: 'SEM' }).linhas.map((x) => x.tipo), ['desfazer', 'acertar', 'contagem']);
    /* com soltas junto: as caixas são as de (total − soltas) */
    por('MIX', 207, { master: true, por_caixa: 10, medida: M, soltas: 7 });
    const m = ver('MIX'), rm = e.acertarCaixas({ endereco: P1, sku: 'MIX', qtd: 207, contado_em: m.contado_em, tinha: 20, caixas: 2, medida: M, quem: 'bia', agora: AG });
    assert.deepStrictEqual([rm.ok, rm.por_caixa, ver('MIX').soltas, ver('MIX').qtd], [true, 100, 7, 207]);
    /* com código: ficam as primeiras, as outras não valem mais */
    for (let i = 4; i >= 1; i--) { const g = e.guardarCaixa({ caixa: 'CXM-00000' + i, endereco: P1, conteudo: { sku: 'COD', pecas: 10, medida: M }, quem: 'lucas', agora: AG }); assert.ok(g.ok, g.erro); }
    const c = ver('COD'), pc = (o) => e.acertarCaixas(Object.assign({ endereco: P1, sku: 'COD', qtd: 40, contado_em: c.contado_em, tinha: 4, caixas: 1, medida: { l: 46, a: 24, p: 64 }, quem: 'bia', agora: AG }, o));
    assert.ok(/4 etiqueta\(s\).*você disse 5/.test(pc({ caixas: 5 }).erro) || /não fecham|etiqueta/.test(pc({ caixas: 5 }).erro)); assert.ok(/aqui há 4 etiqueta/.test(pc({ caixas: 8 }).erro));
    const rc = pc(); assert.deepStrictEqual([rc.ok, rc.ficaram, rc.sairam, rc.por_caixa], [true, ['CXM-000001'], ['CXM-000002', 'CXM-000003', 'CXM-000004'], 40]);
    const v1 = e.verCaixa('CXM-000001').caixa, v2 = e.verCaixa('CXM-000002').caixa;
    assert.deepStrictEqual([v1.pecas, v1.medida, v1.endereco, v1.na_posicao, 'apagada' in v1, v2.endereco, v2.apagada.acerto, v2.apagada.quem], [40, { l: 46, a: 24, p: 64 }, P1, 40, false, null, true, 'bia']);
    assert.ok(/CXM-000002 saiu no acerto do nº de caixas/.test(e.guardarCaixa({ caixa: 'CXM-000002', endereco: P2, quem: 'x', agora: AG }).erro), 'a etiqueta velha não conta as peças de novo');
    const u = (e.desfaziveisDe('bia').lista || e.desfaziveisDe('bia')).find((x) => x.sku === 'COD'); assert.deepStrictEqual(e.desfazer({ quem: 'bia', id: u.id, agora: AG }).etiquetas, { mudaram: ['CXM-000001'], voltaram: ['CXM-000002', 'CXM-000003', 'CXM-000004'] });
    assert.deepStrictEqual([ver('COD').lpn.length, e.verCaixa('CXM-000001').caixa.pecas, 'apagada' in e.verCaixa('CXM-000003').caixa], [4, 10, false]);
    por('SOLTA', 5, { master: false }); assert.strictEqual(e.acertarCaixas({ endereco: P1, sku: 'SOLTA', qtd: 5, contado_em: ver('SOLTA').contado_em, tinha: 1, caixas: 1, medida: M, quem: 'x', agora: AG }).erro, 'esse produto não está mais em caixa fechada em ' + P1 + ' — atualize a tela'); }

  /* ═══ C ═══ */
  const cache = dir('cache'), G = require('../lib/galpao-enderecos'), GM = require('../lib/galpao-medidas'), buscar0 = G.buscar, listar0 = G.listar, todas0 = GM.todas;
  const CAD = [P1, P2, 'K-01-01-01'].map((codigo) => ({ codigo })), ehDefeito = (e) => /^K-/.test(e);
  G.buscar = (c) => ({ ok: true, codigo: c, endereco: CAD.find((x) => x.codigo === String(c).trim().toUpperCase()) || null }); G.listar = () => ({ ok: true, enderecos: CAD });
  let quebra = false; GM.todas = () => { if (quebra) throw new Error('arquivo'); return { ok: true, medidas: Object.assign(meds(), { 'K-01': meds()['A-13'] }) }; };
  const est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') }), lan = (endereco, sku, qtd, o) => { const r = est.definir(Object.assign({ endereco, sku, qtd, master: true, por_caixa: 10, medida: M, quem: 'lucas', agora: AG }, o)); assert.ok(r.ok, r.erro); };
  lan(P1, 'A', 200); lan(P1, 'B', 120); lan(P2, 'A', 50); lan('K-01-01-01', 'A', 900);
  const ng = LPN.gerar({ quantas: 12, quem: 'x', agora: AG }); assert.ok(ng.ok, ng.erro);
  for (const caixa of ng.codigos) { const g = est.guardarCaixa({ caixa, endereco: P2, conteudo: { sku: 'COD', pecas: 10, medida: M }, quem: 'lucas', agora: AG }); assert.ok(g.ok, g.erro); }
  const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), pre = '/girassol-backup-offline', blings = [];
  const ctx = { prefixo: pre, marca, CACHE_DIR: cache, empresaId: 'girassol', readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), souAdmin: (q) => q === 'chefe', json: (res, st, o) => { res.st = st; res.o = JSON.parse(JSON.stringify(o)); }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0,
    blingGet: async (c) => { blings.push(c); return { ok: false, status: 404 }; }, ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito, vizinha: () => null };
  const local = require('../lib/checkout/rotas-galpao-local').criar(ctx), tarefas = (f) => require('../lib/checkout/rotas-galpao-tarefas').criar(Object.assign({}, ctx, { conferirCaixas: f })), fila = tarefas(() => local.conferirCaixasParaTarefas());
  const vai = async (h, metodo, cam, corpo, o) => { const res = { writeHead() {}, end() {} }; await h(Object.assign({ headers: Object.assign({ cookie: 'lucas', host: 'x', origin: 'http://x', 'content-type': 'application/json' }, o) , method: metodo, corpo }), res, new URL('http://x' + pre + cam), metodo); return res; };
  const t = async (h) => { const o = (await vai(h || fila, 'GET', '/galpao-tarefas')).o; return { t: o.tarefas.filter((x) => x.tipo === 'caixas'), avisos: o.avisos.filter((a) => a.includes('caixas pra conferir')) }; };
  assert.deepStrictEqual(local.conferirCaixasParaTarefas().itens, [{ endereco: P1, vezes: 4, caixas: 32, skus: ['A', 'B'] }, { endereco: P2, vezes: 2.1, caixas: 17, skus: ['A', 'COD'] }], 'sem a área de defeito');
  let f = await t();
  assert.deepStrictEqual(f.t.map((x) => [x.id, x.prioridade, x.titulo, x.link]), [['sis:cv:' + P1, 'verde', 'Conferir quantas caixas há em ' + P1 + ' (2 produtos)', pre + '/localizacao?pos=' + P1], ['sis:cv:' + P2, 'verde', 'Conferir quantas caixas há em ' + P2 + ' (2 produtos)', pre + '/localizacao?pos=' + P2]], 'uma por posição; a área de defeito não entra');
  assert.ok(f.t[0].detalhe.includes('32 caixas fechadas, que ocupariam 4 vezes o espaço'), f.t[0].detalhe);
  const item = async (pos, sku) => (await vai(local, 'GET', '/localizacao-ver?codigo=' + pos)).o.itens.find((x) => x.sku === sku);
  let x = await item(P1, 'A');
  assert.deepStrictEqual(x.conferir_caixas, { vezes: 4, caixas: 20, pecas: 200, medida: M, ass: '200/20/10:20x20x20' });
  assert.ok(!('conferir_caixas' in await item('K-01-01-01', 'A')));
  /* B está certo: não volta; a resposta velha é recusada */
  const xb = (await item(P1, 'B')).conferir_caixas;
  assert.deepStrictEqual([(await vai(local, 'POST', '/localizacao-caixa-certa', { codigo: P1, sku: 'B', ass: 'velha' })).st, (await vai(local, 'POST', '/localizacao-caixa-certa', { codigo: P1, sku: 'B', ass: xb.ass })).st, 'conferir_caixas' in await item(P1, 'B')], [409, 200, false]);
  const corpo = { codigo: P1, sku: 'A', qtd: 200, contado_em: x.contado_em, tinha: 20, caixas: 1, medida: { l: 40, a: 20, p: 30 } };
  assert.deepStrictEqual([(await vai(local, 'POST', '/localizacao-caixa-acertar', Object.assign({}, corpo, { caixas: 3 }))).st, (await vai(local, 'POST', '/localizacao-caixa-acertar', Object.assign({}, corpo, { tinha: 9 }))).st, (await vai(local, 'POST', '/localizacao-caixa-acertar', Object.assign({}, corpo, { codigo: 'Z-01-01-01' }))).st >= 400, (await vai(local, 'POST', '/localizacao-caixa-acertar', corpo, { cookie: '' })).st], [400, 409, true, 401]);
  const ra = await vai(local, 'POST', '/localizacao-caixa-acertar', corpo); assert.deepStrictEqual([ra.st, ra.o.caixas, ra.o.por_caixa, 'fila_erro' in ra.o], [200, 1, 200, false]);
  f = await t(); assert.deepStrictEqual(f.t.map((y) => y.posicao), [P2], 'acertou e o outro foi conferido: a tarefa some');
  /* com código: a que fica sai de novo no notebook, com as peças certas; as outras saem da fila */
  for (const c of ng.codigos.slice(1, 4)) LPN.porNaFila({ codigo: c, sku: 'COD', pecas: 10, medida: M, endereco: P2, empresa: 'girassol', agora: AG });
  x = await item(P2, 'COD');
  /* (a caixa que uma lista de separação aberta vai pegar não muda no meio do caminho) */
  { const S = require('../lib/galpao-separacao').criar({ arquivo: path.join(cache, 'galpao-separacao.json'), estoque: est, ehDefeito }), L = S.criarLista({ pedidos: [{ id: 9, numero: 'N9', marketplace: 'ml', itens: [{ sku: 'COD', descricao: 'x', qtd: 10 }] }], quem: 'ygor', agora: AG }); assert.ok(L.ok, L.erro);
    const ca = { codigo: P2, sku: 'cod', qtd: 120, contado_em: x.contado_em, tinha: 12, caixas: 2, medida: M }, rl = await vai(local, 'POST', '/localizacao-caixa-acertar', ca);
    assert.deepStrictEqual([rl.st, /^a CXM-\d{6} está numa lista de separação aberta \(ygor\)/.test(rl.o.erro), est.ondeEsta('COD').locais[0].lpn.length], [409, true, 12]);
    const bom = fs.readFileSync(path.join(cache, 'galpao-separacao.json'), 'utf8'); fs.writeFileSync(path.join(cache, 'galpao-separacao.json'), 'x');
    assert.strictEqual((await vai(local, 'POST', '/localizacao-caixa-acertar', ca)).st, 500, 'as listas que não leem: não se sabe, não muda'); fs.writeFileSync(path.join(cache, 'galpao-separacao.json'), bom);
    assert.ok(S.encerrar({ id: L.lista.id, quem: 'ygor', agora: AG }).ok); }
  /* a 1ª já estava na mão do notebook (com 10 peças) quando o nº mudou: a baixa dela não a tira da fila — sai outra vez, com 60 */
  LPN.porNaFila({ codigo: ng.codigos[0], sku: 'COD', pecas: 10, medida: M, endereco: P2, empresa: 'girassol', agora: AG });
  assert.strictEqual(LPN.pegarDaFila({ aba: 'aba-teste-1', quem: 'n', agora: AG }).itens.length, 4); assert.deepStrictEqual(LPN.enviarDaFila({ codigos: [ng.codigos[0]], aba: 'aba-teste-1', envio: 'remessa-1', agora: AG }).codigos, [ng.codigos[0]]);
  const rc = await vai(local, 'POST', '/localizacao-caixa-acertar', { codigo: P2, sku: 'COD', qtd: 120, contado_em: x.contado_em, tinha: 12, caixas: 2, medida: M });
  assert.deepStrictEqual([rc.st, rc.o.ficaram, rc.o.sairam.length, LPN.fila().itens.map((i) => i.codigo).sort()], [200, ng.codigos.slice(0, 2), 10, ng.codigos.slice(0, 2)]);
  { const naFila = (c) => LPN.fila().itens.find((i) => i.codigo === c), A0 = ng.codigos[0], A1 = ng.codigos[1];
    assert.deepStrictEqual([naFila(A0).pecas, naFila(A0).de_novo, naFila(A1).pecas, naFila(A1).de_novo], [60, true, 60, true]);
    assert.deepStrictEqual(LPN.resolverEnvio({ codigos: [A0], saiu: true, envio: 'remessa-1', agora: AG }), { ok: true, tiradas: 1 });
    assert.deepStrictEqual([!!naFila(A0), 'pego' in naFila(A0), 'envio' in naFila(A0), 'de_novo' in naFila(A0), LPN.etiqueta(A0).estado], [true, false, false, false, 'fila'], 'saiu com o nº velho: volta pra fila, livre');
    assert.ok(LPN.tirarDaFila({ codigos: [A0], impressas: true, agora: AG }).ok); assert.deepStrictEqual([naFila(A0), LPN.etiqueta(A0).estado], [undefined, 'impressa'], 'a de agora sai uma vez só');
    LPN.pegarDaFila({ aba: 'aba-teste-2', quem: 'n', agora: AG + 3600000 }); assert.ok(!('de_novo' in naFila(A1)), 'pegou de novo depois do prazo: já leva o de agora');
    /* desfeito: a que ficou sai de novo com 10; a que saiu da fila sem imprimir volta pra ela; a que nunca esteve na fila, não. Com uma delas em lista aberta, não desfaz */
    const ult = (await vai(local, 'GET', '/localizacao-desfazer')).o.lista.find((y) => y.tipo === 'acertar' && y.sku === 'COD'), S = require('../lib/galpao-separacao').criar({ arquivo: path.join(cache, 'galpao-separacao.json'), estoque: est, ehDefeito });
    const L = S.criarLista({ pedidos: [{ id: 10, numero: 'N10', marketplace: 'ml', itens: [{ sku: 'COD', descricao: 'x', qtd: 60 }] }], quem: 'ygor', agora: AG }); assert.ok(L.ok, L.erro);
    assert.strictEqual((await vai(local, 'POST', '/localizacao-desfazer', { id: ult.id })).st, 409); assert.ok(S.encerrar({ id: L.lista.id, quem: 'ygor', agora: AG }).ok);
    const rd = await vai(local, 'POST', '/localizacao-desfazer', { id: ult.id }); assert.deepStrictEqual([rd.st, rd.o.etiquetas.mudaram, 'fila_erro' in rd.o], [200, [A0, A1], false], JSON.stringify(rd.o));
    assert.deepStrictEqual(LPN.fila().itens.map((i) => [i.codigo, i.pecas]).sort(), ng.codigos.slice(0, 4).map((c) => [c, 10]));
    const y = await item(P2, 'COD'); assert.strictEqual((await vai(local, 'POST', '/localizacao-caixa-acertar', { codigo: P2, sku: 'COD', qtd: 120, contado_em: y.contado_em, tinha: 12, caixas: 2, medida: M })).st, 200); }
  assert.strictEqual(est.verCaixas(ng.codigos.slice(0, 1)).caixas[ng.codigos[0]].pecas, 60, 'a etiqueta da fila sai com o conteúdo de agora');
  f = await t(); assert.deepStrictEqual(f, { t: [], avisos: [] });
  /* o que não lê vira aviso, e ninguém é cobrado */
  lan(P1, 'A', 300); quebra = true; f = await t(); quebra = false; assert.deepStrictEqual(f, { t: [], avisos: ['as 📦 caixas pra conferir não carregaram: as medidas das posições não leram'] });
  { const b = fs.readFileSync(C.arquivo(cache), 'utf8'); fs.writeFileSync(C.arquivo(cache), 'x'); f = await t(); assert.deepStrictEqual([f.t.length, f.avisos.length, 'conferir_caixas' in await item(P1, 'A')], [0, 1, false]); fs.writeFileSync(C.arquivo(cache), b); }
  f = await t(tarefas(() => { throw new Error('caiu'); })); assert.deepStrictEqual(f.avisos, ['as 📦 caixas pra conferir não carregaram: caiu']);
  { const vinte = Array.from({ length: 20 }, (_, i) => ({ endereco: i ? 'B-' + String(i).padStart(2, '0') + '-01-01' : 'K-01-01-01', vezes: 2, caixas: 1, skus: ['A'] })); f = await t(tarefas(async () => ({ ok: true, itens: vinte }))); assert.deepStrictEqual([f.t.length, f.t.some((y) => /^K/.test(y.posicao)), f.t[0].titulo.includes('(1 produto)') && f.t[0].detalhe.includes('1 caixa fechada,')], [10, false, true]); }
  /* o produto da empresa vizinha: quem grava é ela */
  { const visto = [], viz = { id: 'good', nome: 'GOOD', local: { atender: async (...a) => { visto.push(a); return { st: 200, corpo: { ok: true, caixas: 1, por_caixa: 5, ficaram: [], sairam: [] } }; } } };
    const l2 = require('../lib/checkout/rotas-galpao-local').criar(Object.assign({}, ctx, { vizinha: () => viz }));
    for (const cam of ['/localizacao-caixa-acertar', '/localizacao-caixa-certa']) { const r = await vai(l2, 'POST', cam, { codigo: P1, sku: 'DELA', empresa: 'good', ass: 'x' }); assert.strictEqual(r.st, 200, JSON.stringify(r.o)); }
    assert.deepStrictEqual(visto.map((a) => a[1]), ['/localizacao-caixa-acertar', '/localizacao-caixa-certa']); }

  /* ═══ D ═══ */
  const AC = require('../lib/checkout/painel/acertar-caixas-galpao'), src = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/acertar-caixas-galpao.js'), 'utf8');
  global.esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); global.MedidaCaixa = require('../lib/checkout/painel/caixa-medida-galpao');
  const it = { sku: 'A', qtd: 200, contado_em: 'h', empresa: 'good', conferir_caixas: { vezes: 8.2, caixas: 20, pecas: 200, medida: M, ass: 'ASS' } }, h = AC.card(it, false);
  assert.deepStrictEqual([AC.card({ sku: 'A', qtd: 2 }, false), AC.card(it, true), AC.card(Object.assign({}, it, { qtd: 0 }), false)], ['', '', '']);
  assert.ok(h.includes('O sistema diz 20 caixas de 10 peças') && h.includes('8,2 vezes o espaço') && h.includes('O total de 200 peças não muda') && h.includes('✅ Está certo: são 20 caixas') && !/class="med-caixa"[^>]* hidden/.test(h), h);
  assert.ok(AC.card(Object.assign({}, it, { conferir_caixas: { vezes: 2, caixas: 3, pecas: 200 } }), false).includes('O sistema diz 3 caixas, e'), 'caixas de conteúdo diferente: sem o "de N"');
  assert.deepStrictEqual([AC.conta(200, '1'), AC.conta(200, ' 2 '), AC.conta(200, 3), AC.conta(200, ''), AC.conta(200, 'x'), AC.conta(200, '0')], ['= 1 caixa de 200 peças', '= 2 caixas de 100 peças', '200 peças não fecham 3 caixas iguais', '', 'quantas caixas? só o número', 'quantas caixas? só o número']);
  assert.strictEqual(AC.feito(it, { caixas: 1, por_caixa: 200, ficaram: ['CXM-000013'], sairam: Array(19).fill('x') }), '✅ A: 1 caixa de 200 peças — as outras 19 etiquetas de caixa não valem mais, jogue fora. A etiqueta nova (CXM-000013) sai no notebook');
  assert.deepStrictEqual([AC.feito(it, { caixas: 2, por_caixa: 100, ficaram: [], sairam: [] }), AC.feito(it, { caixas: 1, por_caixa: 9, ficaram: ['C'], sairam: ['D'], fila_erro: 'disco' })], ['✅ A: 2 caixas de 100 peças', '✅ A: 1 caixa de 9 peças — a outra etiqueta de caixa não vale mais, jogue fora. ⚠️ a etiqueta nova não entrou na fila do notebook: disco']);
  { const cp = {}, campo = (k) => cp[k] || (cp[k] = { value: '', textContent: '', ouv: {}, focus() { this.foco = true; }, addEventListener(a, fn) { this.ouv[a] = fn; } }), bloco = { querySelector: campo }, b = { querySelector: (k) => (k === '.med-caixa' ? bloco : campo(k)) }, idas = [], voltas = [], ditos = [];
    let responde = async () => ({ ok: true, caixas: 1, por_caixa: 200, ficaram: [], sairam: [] });
    const g = { atual: { itens: [it], endereco: { codigo: P1 } }, vezTela: 1, $: () => ({ querySelector: (s) => (s === '.item[data-i="0"] .ac-card' ? b : null) }), api: async (u, c) => { idas.push([u, c]); return responde(); }, dono: (q) => (q.empresa ? { empresa: q.empresa } : {}), recarregar: async (...a) => { voltas.push(a); }, umEnvio: (fn) => fn(), msg: (...a) => ditos.push(a) };
    for (const k of Object.keys(g)) global[k] = g[k];
    AC.ligar([it, { sku: 'Z' }]); assert.deepStrictEqual([cp['.cx-l'].value, cp['.cx-p'].value], ['20', '20'], 'a medida que o sistema tem vem preenchida');
    cp['.ac-n'].value = '2'; cp['.ac-n'].ouv.input(); assert.strictEqual(cp['.ac-conta'].textContent, '= 2 caixas de 100 peças');
    cp['.ac-n'].value = ''; AC.acao('ac-salvar', 0); assert.ok(/Quantas caixas fechadas/.test(cp['.ac-diz'].textContent) && cp['.ac-n'].foco && !idas.length);
    cp['.ac-n'].value = '3'; AC.acao('ac-salvar', 0); assert.ok(/não fecham 3/.test(cp['.ac-diz'].textContent) && !idas.length);
    cp['.ac-n'].value = '1'; cp['.cx-a'].value = ''; AC.acao('ac-salvar', 0); assert.ok(/altura/.test(cp['.ac-diz'].textContent) && !idas.length);
    cp['.cx-a'].value = '24,5'; await AC.acao('ac-salvar', 0);
    assert.deepStrictEqual(idas[0], ['/localizacao-caixa-acertar', { codigo: P1, sku: 'A', qtd: 200, contado_em: 'h', tinha: 20, caixas: 1, medida: { l: 20, a: 24.5, p: 20 }, empresa: 'good' }]);
    await AC.acao('ac-certo', 0); assert.deepStrictEqual(idas[1], ['/localizacao-caixa-certa', { codigo: P1, sku: 'A', ass: 'ASS', empresa: 'good' }]);
    assert.deepStrictEqual(voltas.map((q) => [q[0], q[2]]), [['✅ A: 1 caixa de 200 peças', P1], ['✅ A: conferido, são 20 caixas', P1]]);
    responde = async () => { throw new Error('mudou'); }; await AC.acao('ac-certo', 0); assert.strictEqual(cp['.ac-diz'].textContent, '⚠️ mudou');
    responde = async () => { global.vezTela = 2; throw new Error('sem rede'); }; await AC.acao('ac-certo', 0); assert.ok(ditos.length === 1 && /NÃO foram gravadas/.test(ditos[0][1])); }
  const pag = require('../lib/checkout/painel/localizacao').renderizar(marca, {});
  assert.ok(pag.includes(src) && pag.includes('AcertarCaixas.card(x, atual.defeito)') && pag.includes("a.indexOf('ac-') === 0) AcertarCaixas.acao(a, i);") && pag.includes('AcertarCaixas.ligar(atual.itens);'));
  const INV = require('../lib/checkout/painel/inventario-galpao'), L = { tipo: 'acertar', qtd: 1, eram: 20, sku: 'A', nome: 'Lixa', quando: 'h', quem: 'bia', celulas: [{ endereco: P1, antes: 200, depois: 200 }] };
  assert.ok(INV.historicoHtml([L], {}).includes('📦 Acertou o nº de caixas: 20 → 1') && INV.historicoHtml([{ tipo: 'desfazer', sku: 'A', quem: 'b', celulas: L.celulas, desfez: { tipo: 'acertar' } }], {}).includes('um acerto de caixas'));
  assert.deepStrictEqual([INV.fraseLancamento(L), INV.rotuloDesfazer(L)], ['📦 Nº de caixas de A em ' + P1 + ': 20 → 1', '↩️ Desfazer\nNº de Caixas']);
  assert.ok(fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8').includes('conferirCaixas: () => _rotasGalpaoLocal.conferirCaixasParaTarefas()'));
  assert.ok(fs.readFileSync(path.join(raiz, 'lib/checkout/painel/caixa-codigo.html'), 'utf8').includes("cx.apagada.acerto ? 'Saiu no acerto do nº de caixas'"));
  assert.deepStrictEqual(blings.filter((c) => /produtos\/\d+$/.test(c)), [], 'nada foi ao cadastro do Bling');
  G.buscar = buscar0; G.listar = listar0; GM.todas = todas0;
  _fim = true;
  console.log('ok — 📦 quantas caixas são de verdade: a posição que não fecha vira tarefa, a pessoa diz quantas são (as peças não mudam), as etiquetas que sobram não valem mais, e o "está certo" não volta');
})().catch((e) => { console.error(e); process.exit(1); });
