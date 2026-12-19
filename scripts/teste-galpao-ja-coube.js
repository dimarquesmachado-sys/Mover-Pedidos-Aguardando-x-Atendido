'use strict';
/* 16/12 — 📚 O QUE JÁ COUBE (passo 6c2 do docs/NORTE-ESTOQUE-INTELIGENTE.md). O dono: "aprender já do que o nosso estoquista já
   fazem hoje em dia"; e "os estoquistas ainda tao fazendo inventario". Pelas peças de produção: a observação de um item
   (lib/galpao-ja-coube › observacaoDe, com a conta de lib/galpao-palete › capacidadeDoItem), o juntar que só sobe, o maior que já
   coube de uma caixa num lugar, a rodada da empresa sobre a contagem e as medidas de verdade (lib/galpao-estoque,
   lib/galpao-medidas), e a etapa da madrugada (lib/checkout/noturna-empresa) montada nas três empresas. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-ja-coube-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const J = require('../lib/galpao-ja-coube');
const PL = require('../lib/galpao-palete');
const GM = require('../lib/galpao-medidas');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');

const AG = Date.parse('2026-12-16T12:00:00Z');
const LUGAR = { tipo: 'palete', largura: 103, fundo: 125, altura: 95.6 };
const capDe = (extra) => Object.assign({ caixas: 20, camadas: 2, por_camada: 10, limitado_por: null, sentido: 'em_pe', lugar: LUGAR, caixa: { l: 40, a: 30, p: 30 }, fonte: 'posicao', tem: 12 }, extra || {});
let _fim = false;
process.on('exit', (c) => { if (!c && !_fim) { console.error('✗ teste-galpao-ja-coube: terminou sem chegar ao fim'); process.exitCode = 1; } });

(async () => {
  /* ═══ a mesma caixa e o mesmo lugar ═══ */
  assert.ok(J.mesmaCaixa({ l: 40, a: 30, p: 30 }, { l: 30, a: 40, p: 30 }), 'a mesma caixa contada com as medidas trocadas');
  assert.ok(J.mesmaCaixa({ l: 40, a: 30, p: 30 }, { l: 40.5, a: 29.5, p: 30 }), 'até 0,5 cm');
  assert.ok(!J.mesmaCaixa({ l: 40, a: 30, p: 30 }, { l: 40.6, a: 30, p: 30 }), 'passou de 0,5 cm: outra caixa');
  assert.ok(!J.mesmaCaixa({ l: 40, a: 30, p: 30 }, { l: 40, a: 30 }), 'sem uma medida: não é a mesma');
  assert.ok(!J.mesmaCaixa(null, { l: 40, a: 30, p: 30 }));
  assert.ok(!J.mesmaCaixa({ l: 0, a: 30, p: 30 }, { l: 0, a: 30, p: 30 }), 'medida zero não é caixa');
  assert.ok(J.mesmoLugar(LUGAR, { tipo: 'palete', largura: 102, fundo: 126, altura: 96.6 }), 'até 1 cm em cada medida');
  assert.ok(!J.mesmoLugar(LUGAR, { tipo: 'palete', largura: 103, fundo: 125, altura: 97 }), 'a altura 1,4 cm maior: outro lugar');
  assert.ok(!J.mesmoLugar(LUGAR, { tipo: 'palete', largura: 101.5, fundo: 125, altura: 95.6 }), 'a largura 1,5 cm menor: outro lugar');
  assert.ok(!J.mesmoLugar(LUGAR, { tipo: 'palete', largura: 103, fundo: 123.9, altura: 95.6 }), 'o fundo menor: outro lugar');
  assert.ok(!J.mesmoLugar(LUGAR, Object.assign({}, LUGAR, { tipo: 'estante' })), 'estante não é porta-palete');
  assert.ok(!J.mesmoLugar(LUGAR, Object.assign({}, LUGAR, { altura: null })), 'sem a altura: não é o mesmo');
  assert.ok(!J.mesmoLugar(null, LUGAR));

  /* ═══ observacaoDe ═══ */
  const IT = { endereco: 'A-02-05-01', sku: 'DISCO', contado_em: '2026-12-16T10:00:00Z' };
  assert.deepStrictEqual(J.observacaoDe(IT, capDe()), { sku: 'DISCO', caixa: { l: 40, a: 30, p: 30 }, lugar: LUGAR, caixas: 12, endereco: 'A-02-05-01', contado_em: '2026-12-16T10:00:00Z' },
    'a caixa como foi contada (a comparação é que vale de qualquer lado)');
  assert.strictEqual(J.observacaoDe(Object.assign({ contagem_em: '2026-12-01T10:00:00Z' }, IT), capDe()).contado_em, '2026-12-01T10:00:00Z', 'a data da contagem de verdade (o ➡️ Mover não é contagem)');
  assert.strictEqual(J.observacaoDe(IT, capDe({ fonte: 'caixas', tem: 3 })).caixas, 3, 'com código: as caixas dele');
  assert.strictEqual(J.observacaoDe(IT, capDe({ tem: 25 })).caixas, 25, 'mais do que a conta, mas cabendo no volume: a equipe guarda melhor que a conta');
  for (const [nome, cap] of [['a última caixa do produto', capDe({ fonte: 'produto', tem: null })], ['a peça solta', capDe({ fonte: 'unidade', tem: 4 })], ['sem quantas caixas', capDe({ tem: null })],
    ['caixas de medidas diferentes', { caixas: null, motivo: 'caixas_diferentes' }], ['zero caixas', capDe({ tem: 0 })], ['caixa e meia', capDe({ tem: 1.5 })], ['sem a conta', null],
    ['sem o lugar', capDe({ lugar: null })], ['o lugar sem a altura', capDe({ lugar: Object.assign({}, LUGAR, { altura: 0 }) })], ['o lugar de tipo desconhecido', capDe({ lugar: Object.assign({}, LUGAR, { tipo: 'chapa' }) })],
    ['a caixa sem uma medida', capDe({ caixa: { l: 40, a: 30, p: 0 } })], ['a caixa sem medida', capDe({ caixa: null })]]) {
    assert.strictEqual(J.observacaoDe(IT, cap), null, nome + ': não ensina nada');
  }
  assert.strictEqual(J.observacaoDe({ sku: 'DISCO' }, capDe()), null, 'sem a posição');
  assert.strictEqual(J.observacaoDe({ endereco: 'A-02-05-01' }, capDe()), null, 'sem o produto');
  /* O IMPOSSÍVEL: 400 caixas de 40×30×30 (14,4 m³) num lugar de 103×125×95,6 (1,23 m³) — a medida ou a contagem está errada */
  { const im = J.observacaoDe(IT, capDe({ tem: 400 }));
    assert.deepStrictEqual(im, { impossivel: true, sku: 'DISCO', endereco: 'A-02-05-01', contado_em: '2026-12-16T10:00:00Z', caixas: 400, volume_caixas: 14400000, volume_lugar: 1230850 });
    assert.strictEqual(J.observacaoDe(IT, capDe({ tem: 34 })).caixas, 34, '34 × 36.000 = 1.224.000 cabe no 1.230.850');
    assert.strictEqual(J.observacaoDe(IT, capDe({ tem: 35 })).impossivel, true, '35 × 36.000 = 1.260.000 não cabe'); }

  /* ═══ juntar: só sobe ═══ */
  const ob = (caixas, extra) => Object.assign({ sku: 'DISCO', caixa: { l: 30, a: 30, p: 40 }, lugar: LUGAR, caixas, endereco: 'A-02-05-01', contado_em: '2026-12-16T10:00:00Z' }, extra || {});
  { const g0 = { produtos: {} };
    const a = J.juntar(g0, [ob(12)], AG, GE.chaveSku);
    assert.deepStrictEqual([a.novas, a.subiram, a.mantidas], [1, 0, 0]);
    assert.deepStrictEqual(a.produtos, { DISCO: [{ caixa: { l: 30, a: 30, p: 40 }, lugar: LUGAR, caixas: 12, endereco: 'A-02-05-01', contado_em: '2026-12-16T10:00:00Z', em: '2026-12-16T12:00:00.000Z' }] });
    assert.deepStrictEqual(g0, { produtos: {} }, 'o guardado não muda (a resposta é nova)');
    /* MENOR não apaga; IGUAL mantém; MAIOR sobe (com a posição e a contagem da nova) */
    const b = J.juntar(a, [ob(5, { endereco: 'A-02-06-01' }), ob(12)], AG + 1000, GE.chaveSku);
    assert.deepStrictEqual([b.novas, b.subiram, b.mantidas, b.produtos.DISCO[0].caixas, b.produtos.DISCO[0].endereco], [0, 0, 2, 12, 'A-02-05-01'], 'contagem menor não apaga o que já coube');
    const c = J.juntar(b, [ob(18, { endereco: 'A-02-07-02', contado_em: '2026-12-16T11:00:00Z', caixa: { l: 40, a: 30, p: 30.4 }, lugar: Object.assign({}, LUGAR, { altura: 96 }) })], AG + 2000, GE.chaveSku);
    assert.deepStrictEqual([c.novas, c.subiram, c.produtos.DISCO.length, c.produtos.DISCO[0].caixas, c.produtos.DISCO[0].endereco, c.produtos.DISCO[0].contado_em, c.produtos.DISCO[0].em],
      [0, 1, 1, 18, 'A-02-07-02', '2026-12-16T11:00:00Z', '2026-12-16T12:00:02.000Z'], 'a mesma caixa (até 0,5 cm) no mesmo lugar (até 1 cm): sobe');
    /* OUTRO LUGAR e OUTRA CAIXA: chaves novas (nunca passa de uma geometria pra outra; a caixa que mudou de medida não casa) */
    const d = J.juntar(c, [ob(30, { lugar: Object.assign({}, LUGAR, { altura: 140 }) }), ob(9, { caixa: { l: 50, a: 30, p: 30 } }), ob(2, { sku: ' disco ' }), ob(4, { sku: 'OUTRO' }),
      { impossivel: true, sku: 'DISCO', caixas: 400 }, null, ob(3, { sku: '' })], AG + 3000, GE.chaveSku);
    assert.deepStrictEqual([d.novas, d.subiram, d.mantidas, d.produtos.DISCO.map((e) => e.caixas), d.produtos.OUTRO.map((e) => e.caixas)], [3, 0, 1, [18, 30, 9], [4]],
      'o outro lugar e a outra caixa entram à parte; o SKU com espaço e minúscula é o mesmo produto; o impossível e o sem SKU não entram');
    assert.deepStrictEqual([b.produtos.DISCO[0].caixas, c.produtos.DISCO.length], [12, 1], 'cada juntar devolve uma cópia: o de antes não muda (nem a caixa que subiu, nem a lista que cresceu)');
    /* o TETO de chaves por produto: ficam as mais novas */
    let g = { produtos: {} };
    for (let k = 0; k < J.MAX_POR_PRODUTO + 3; k++) g = J.juntar(g, [ob(1, { lugar: Object.assign({}, LUGAR, { altura: 10 + k * 3 }) })], AG + k * 1000, GE.chaveSku);
    assert.strictEqual(g.produtos.DISCO.length, J.MAX_POR_PRODUTO);
    assert.ok(!g.produtos.DISCO.some((e) => e.lugar.altura < 19) && g.produtos.DISCO.some((e) => e.lugar.altura === 10 + (J.MAX_POR_PRODUTO + 2) * 3), 'as 3 mais velhas saem');
    assert.deepStrictEqual(J.juntar(null, [], AG).produtos, {});
    assert.strictEqual(Object.keys(J.juntar({ produtos: { X: 'lixo' } }, [], AG).produtos).length, 0, 'o que não é lista não vem junto');
    /* sem a chave do produto: maiúsculas e sem espaço */
    assert.deepStrictEqual(Object.keys(J.juntar({ produtos: {} }, [ob(1, { sku: ' abc ' })], AG).produtos), ['ABC']);

    /* ═══ melhor: o maior que já coube daquela caixa naquele lugar ═══ */
    assert.deepStrictEqual(J.melhor(d, 'disco', { l: 40, a: 30, p: 30 }, Object.assign({}, LUGAR, { altura: 95.9 }), GE.chaveSku),
      { caixas: 18, endereco: 'A-02-07-02', contado_em: '2026-12-16T11:00:00Z', em: '2026-12-16T12:00:02.000Z' });
    assert.strictEqual(J.melhor(d, 'DISCO', { l: 30, a: 30, p: 40 }, Object.assign({}, LUGAR, { altura: 139.5 })).caixas, 30, 'o lugar mais alto: a observação dele');
    assert.strictEqual(J.melhor(d, 'DISCO', { l: 40, a: 30, p: 30 }, Object.assign({}, LUGAR, { altura: 120 })), null, 'um lugar que ninguém viu: nada (nunca de outra geometria)');
    assert.strictEqual(J.melhor(d, 'DISCO', { l: 45, a: 30, p: 30 }, LUGAR), null, 'outra caixa: nada');
    assert.strictEqual(J.melhor(d, 'NINGUEM', { l: 40, a: 30, p: 30 }, LUGAR), null);
    assert.strictEqual(J.melhor(null, 'DISCO', { l: 40, a: 30, p: 30 }, LUGAR), null);
    { const dois = { produtos: { DISCO: [Object.assign({}, d.produtos.DISCO[0], { caixas: 7 }), d.produtos.DISCO[0]] } };
      assert.strictEqual(J.melhor(dois, 'DISCO', { l: 40, a: 30, p: 30 }, LUGAR).caixas, 18, 'duas chaves que casam: a maior'); } }

  /* ═══ a rodada da empresa, sobre a contagem e as medidas de verdade ═══ */
  const cache = path.join(tmp, 'girassol');
  fs.mkdirSync(cache, { recursive: true });
  const est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
  const TOPO = GM.todas().medidas['A-02'].niveis, NT = String(TOPO).padStart(2, '0');
  /* o nível de cima (a folga até o ferro) e o de baixo dele (as duas longarinas) medidos */
  assert.ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'folga', valor: 120 }, { campo: 'altura', nivel: TOPO, valor: 420 }, { campo: 'perfil', nivel: TOPO, valor: 12 }, { campo: 'altura', nivel: TOPO - 1, valor: 300 }] }, 'teste', AG).ok);
  const P3 = 'A-02-' + String(TOPO - 1).padStart(2, '0') + '-01';
  const P1 = 'A-02-' + NT + '-01', P2 = 'A-02-' + NT + '-02';
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, nivelDe: 1, nivelAte: TOPO, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'K', predioDe: 9, nivelDe: 1, nivelAte: 1, aptos: 1 }).enderecos, 'x');
  const CX = { l: 40, a: 30, p: 30 };
  const lugarTopo = PL.lugarDoNivel(GM.todas().medidas['A-02'], GM.todas().medidas['A-02'].niveis_med.find((n) => n.nivel === TOPO));
  assert.ok(lugarTopo.tipo === 'palete' && lugarTopo.altura > 0, 'o nível de cima do A-02 está medido (a folga de 120): ' + JSON.stringify(lugarTopo));
  assert.ok(est.definir({ endereco: P1, sku: 'DISCO', qtd: 36, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG }).ok);   /* 12 caixas */
  assert.ok(est.definir({ endereco: P1, sku: 'LIXA', qtd: 2, master: false, quem: 'lucas', agora: AG }).ok);   /* (peça solta: não ensina) */
  assert.ok(est.definir({ endereco: P2, sku: 'DISCO', qtd: 60, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG }).ok);   /* 20 caixas */
  /* COM CÓDIGO: as 2 caixas do BALDE na P2 (a mesma posição de outro produto), cada uma com a medida dela */
  const CXB = { l: 50, a: 40, p: 30 };
  for (const [k, c] of [[1, 'CXM-000101'], [2, 'CXM-000102']]) assert.ok(est.guardarCaixa({ caixa: c, endereco: P2, conteudo: { sku: 'BALDE', pecas: 4, medida: CXB }, quem: 'lucas', agora: AG + k }).ok, c);
  assert.ok(est.definir({ endereco: 'K-09-01-01', sku: 'DISCO', qtd: 99, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG }).ok);   /* (defeito) */
  assert.ok(est.definir({ endereco: P3, sku: 'MESA', qtd: 4000, master: true, por_caixa: 2, medida: { l: 120, a: 10, p: 80 }, quem: 'lucas', agora: AG }).ok);   /* 2.000 caixas: impossível */
  const J1 = J.criar({ CACHE_DIR: cache, agora: () => AG, ehDefeito: (e) => /^K-/.test(e) });
  const arq = path.join(cache, J.ARQUIVO);
  let r = await J1.rodar();
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.deepStrictEqual([r.posicoes, r.itens, r.observadas, r.novas, r.subiram, r.mantidas, r.produtos, r.conferir], [3, 5, 3, 2, 1, 0, 2, 0],
    'as 3 posições fora o defeito; o DISCO nas duas do mesmo nível vira UMA chave (a mesma caixa e a mesma geometria), com o maior; o BALDE com código, a dele');
  assert.deepStrictEqual([r.nao_fecham, r.impossiveis.map((x) => [x.endereco, x.sku, x.caixas])], [1, [[P3, 'MESA', 2000]]], 'as 2.000 caixas de mesa não cabem no volume: não ensinam, e são ditas');
  { const g = J.lerArquivo(arq);
    assert.deepStrictEqual([g.ok, g.dados.versao, Object.keys(g.dados.produtos), g.dados.produtos.DISCO.length, g.dados.produtos.DISCO[0].caixas, g.dados.produtos.DISCO[0].endereco], [true, 1, ['DISCO', 'BALDE'], 1, 20, P2]);
    assert.deepStrictEqual(J.melhor(g.dados, 'DISCO', CX, lugarTopo, GE.chaveSku).caixas, 20);
    assert.deepStrictEqual(J.melhor(g.dados, 'BALDE', CXB, lugarTopo, GE.chaveSku).caixas, 2, 'as caixas com código: pelos registros delas');
    assert.deepStrictEqual(J1.ler(), g); }
  assert.deepStrictEqual(J1.estado(), { ok: true, rodando: false, ultima: r });
  assert.strictEqual(r.fim, '2026-12-16T12:00:00.000Z');
  assert.strictEqual(J.texto(r), '3 observação(ões) em 3 posição(ões) contada(s): 2 nova(s), 1 subiram, 0 iguais ou menores · 1 não fecham pelo volume (medida ou contagem errada) · 2 produto(s) com o que já coube');
  /* SÓ SOBE: a P2 esvaziou pra 1 caixa — o 20 fica; nada novo, nada gravado */
  assert.ok(est.definir({ endereco: P2, sku: 'DISCO', qtd: 3, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG + 60000 }).ok);
  const antes = fs.statSync(arq).mtimeMs, txtAntes = fs.readFileSync(arq, 'utf8');
  r = await J1.rodar();
  assert.deepStrictEqual([r.ok, r.novas, r.subiram, r.mantidas], [true, 0, 0, 3]);
  assert.deepStrictEqual([fs.readFileSync(arq, 'utf8'), fs.statSync(arq).mtimeMs], [txtAntes, antes], 'sem novidade: o arquivo não é regravado');
  assert.strictEqual(J.lerArquivo(arq).dados.produtos.DISCO[0].caixas, 20, 'contagem menor não apaga o que já coube');
  /* e SOBE com a contagem maior */
  assert.ok(est.definir({ endereco: P1, sku: 'DISCO', qtd: 75, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG + 120000 }).ok);   /* 25 caixas */
  r = await J1.rodar();
  assert.deepStrictEqual([r.subiram, J.lerArquivo(arq).dados.produtos.DISCO[0].caixas, J.lerArquivo(arq).dados.produtos.DISCO[0].endereco], [1, 25, P1]);

  /* O QUE NÃO LÊ não vira "nada aprendido" e nada é gravado por cima */
  const txtOk = fs.readFileSync(arq, 'utf8');
  for (const [nome, med, erro] of [
    ['as medidas com o aviso (o arquivo delas não leu: o ponto de partida)', () => Object.assign(GM.todas(), { aviso: 'o arquivo das medidas do galpão está ilegível' }), 'as medidas do galpão não leram (o arquivo das medidas do galpão está ilegível)'],
    ['as medidas que estouram', () => { throw new Error('disco'); }, 'as medidas do galpão não leram'],
    ['as medidas sem resposta', () => ({ ok: false }), 'as medidas do galpão não leram']]) {
    const rr = await J.criar({ CACHE_DIR: cache, agora: () => AG, medidas: med }).rodar();
    assert.deepStrictEqual([rr.ok, rr.erro], [false, erro], nome);
    assert.strictEqual(fs.readFileSync(arq, 'utf8'), txtOk, nome + ': nada gravado');
  }
  { const rr = await J.criar({ CACHE_DIR: cache, agora: () => AG, estoque: { porPosicao: () => ({ ok: false, erro: 'não consegui ler a contagem do galpão' }) } }).rodar();
    assert.deepStrictEqual([rr.ok, rr.erro], [false, 'não consegui ler a contagem do galpão']);
    const r2 = await J.criar({ CACHE_DIR: cache, agora: () => AG, estoque: { porPosicao: () => null } }).rodar();
    assert.deepStrictEqual([r2.ok, r2.erro], [false, 'não consegui ler a contagem do galpão']); }
  { fs.writeFileSync(arq, '{ quebrado');
    const rr = await J1.rodar();
    assert.deepStrictEqual([rr.ok, rr.erro, fs.readFileSync(arq, 'utf8')], [false, 'o arquivo do que já coube está ilegível', '{ quebrado'], 'o arquivo ilegível não é regravado (apagaria o aprendido)');
    fs.writeFileSync(arq, JSON.stringify({ produtos: [] }));
    assert.strictEqual((await J1.rodar()).erro, 'o arquivo do que já coube está num formato desconhecido');
    fs.writeFileSync(arq, 'null');
    assert.strictEqual((await J1.rodar()).erro, 'o arquivo do que já coube está num formato desconhecido');
    fs.rmSync(arq); fs.mkdirSync(arq);
    assert.ok(/^não deu pra ler o que já coube/.test((await J1.rodar()).erro), 'a pasta no lugar do arquivo: o erro de leitura');
    fs.rmdirSync(arq);
    fs.writeFileSync(arq, txtOk); }
  /* o disco que não grava: { ok:false } (a madrugada não cai), e a próxima tenta de novo */
  { const EA = require('../lib/escrita-atomica'), orig = EA.gravarAtomico;
    assert.ok(est.definir({ endereco: P1, sku: 'DISCO', qtd: 81, master: true, por_caixa: 3, medida: CX, quem: 'lucas', agora: AG + 240000 }).ok);   /* 27 caixas */
    const JX = require('../lib/galpao-ja-coube');
    delete require.cache[require.resolve('../lib/galpao-ja-coube')];
    EA.gravarAtomico = () => { throw new Error('disco cheio'); };
    let rr;
    try { rr = await require('../lib/galpao-ja-coube').criar({ CACHE_DIR: cache, agora: () => AG, ehDefeito: (e) => /^K-/.test(e) }).rodar(); }
    finally { EA.gravarAtomico = orig; delete require.cache[require.resolve('../lib/galpao-ja-coube')]; require('../lib/galpao-ja-coube'); }
    assert.deepStrictEqual([rr.ok, rr.erro], [false, 'disco cheio']);
    assert.strictEqual(fs.readFileSync(arq, 'utf8'), txtOk);
    assert.strictEqual(JX.texto(rr), '✗ disco cheio');
    assert.strictEqual((await J1.rodar()).subiram, 1, 'a próxima rodada grava'); }
  /* a ÁREA DE DEFEITO de verdade (lib/galpao-planta › ehDefeito) e a empresa sem nada contado (a AMB, com o WMS desligado) */
  { const vazio = path.join(tmp, 'amb');
    fs.mkdirSync(vazio, { recursive: true });
    const rr = await J.criar({ CACHE_DIR: vazio, agora: () => AG }).rodar();
    assert.deepStrictEqual([rr.ok, rr.posicoes, rr.observadas, fs.existsSync(path.join(vazio, J.ARQUIVO))], [true, 0, 0, false], 'nada contado: nada aprendido, nenhum arquivo'); }
  /* o PRÉDIO COM MEDIDA PRA CONFERIR não ensina (a medida dele está trocada ou digitada errado) */
  { const medConferir = () => { const t = GM.todas(); t.medidas['A-02'] = Object.assign({}, t.medidas['A-02'], { situacao: 'conferir' }); return t; };
    const outro = path.join(tmp, 'conferir');
    fs.mkdirSync(outro, { recursive: true });
    fs.copyFileSync(path.join(cache, 'galpao-estoque.json'), path.join(outro, 'galpao-estoque.json'));
    const rr = await J.criar({ CACHE_DIR: outro, agora: () => AG, ehDefeito: (e) => /^K-/.test(e), medidas: medConferir }).rodar();
    assert.deepStrictEqual([rr.ok, rr.conferir, rr.observadas, rr.impossiveis.length], [true, 3, 0, 0], 'as 3 posições do A-02 ficam fora');
    const medNivel = () => { const t = GM.todas(); t.medidas['A-02'] = Object.assign({}, t.medidas['A-02'], { niveis_med: t.medidas['A-02'].niveis_med.map((n) => (n.nivel === TOPO ? Object.assign({}, n, { conferir: true }) : n)) }); return t; };
    const r2 = await J.criar({ CACHE_DIR: outro, agora: () => AG, ehDefeito: (e) => /^K-/.test(e), medidas: medNivel }).rodar();
    assert.deepStrictEqual([r2.conferir, r2.observadas, r2.impossiveis.length], [2, 0, 1], 'só o nível pra conferir fica fora (o impossível do nível de baixo ainda é dito)');
    assert.strictEqual(J.texto(r2), '0 observação(ões) em 3 posição(ões) contada(s): 0 nova(s), 0 subiram, 0 iguais ou menores · 1 não fecham pelo volume (medida ou contagem errada) · 2 posição(ões) em prédio com medida pra conferir (fora) · 0 produto(s) com o que já coube'); }
  { const def = path.join(tmp, 'defeito');
    fs.mkdirSync(def, { recursive: true });
    const P = require('../lib/galpao-planta'), orig = P.ehDefeito;
    P.ehDefeito = (e) => e === P2;
    try { fs.copyFileSync(path.join(cache, 'galpao-estoque.json'), path.join(def, 'galpao-estoque.json'));
      const rr = await J.criar({ CACHE_DIR: def, agora: () => AG }).rodar();
      assert.deepStrictEqual([rr.posicoes, rr.observadas], [3, 1], 'sem ehDefeito, a da planta: a P2 marcada como defeito fica fora (e a K-09, que a planta não marca, entra)'); }
    finally { P.ehDefeito = orig; } }
  /* muitos que não fecham (o prédio com a medida errada): a lista da resposta tem teto; o total vai inteiro */
  { const muitos = Array.from({ length: 205 }, (_, k) => ({ sku: 'M' + k, qtd: 4000, master: true, por_caixa: 2, medida: { l: 120, a: 10, p: 80 } }));
    const rr = await J.criar({ CACHE_DIR: path.join(tmp, 'muitos'), agora: () => AG, ehDefeito: () => false, estoque: { porPosicao: () => ({ ok: true, posicoes: { [P3]: muitos } }) } }).rodar();
    assert.deepStrictEqual([rr.ok, rr.nao_fecham, rr.impossiveis.length, rr.impossiveis[199].sku], [true, 205, 200, 'M199']);
    assert.ok(J.texto(rr).includes(' · 205 não fecham pelo volume'), J.texto(rr)); }
  assert.throws(() => J.criar({}), /falta CACHE_DIR/);
  assert.throws(() => J.criar(null), /falta CACHE_DIR/);
  assert.strictEqual(J.texto(null), '✗ sem resposta');
  assert.strictEqual(J.texto('x'), '✗ sem resposta');
  assert.strictEqual(J.texto({ ok: false }), '✗ sem resposta');

  /* ═══ 6c3 — a conta com o que já coube (aplicar) ═══ */
  /* (D4, 16/12: a conta já vem do jeito que cabe mais — aqui, deitada 2 × 7 = 14; o em pé, 1 × 8, à parte) */
  { const base = { caixas: 14, camadas: 2, por_camada: 7, altura_camada: 30, limitado_por: 'altura', sentido: 'deitada', lugar: LUGAR, caixa: CX, fonte: 'posicao', tem: 9, outro: { sentido: 'em_pe', caixas: 8, camadas: 1, por_camada: 8 } };
    const OB = { caixas: 20, endereco: 'A-02-06-02', contado_em: '2026-12-15T10:00:00Z' };
    assert.strictEqual(J.aplicar(base, null), base, 'sem o que já coube: a conta');
    assert.strictEqual(J.aplicar(base, { caixas: 14 }), base, 'igual à conta: a conta');
    assert.strictEqual(J.aplicar(base, { caixas: 7 }), base, 'menor que a conta: a conta');
    for (const ruim of [{ caixas: 0 }, { caixas: -3 }, { caixas: 'x' }, {}]) assert.strictEqual(J.aplicar(base, ruim), base, JSON.stringify(ruim));
    const r1 = J.aplicar(base, OB);
    assert.deepStrictEqual(r1, { caixas: 20, camadas: 2, por_camada: 7, altura_camada: 30, limitado_por: null, sentido: 'deitada', lugar: LUGAR, caixa: CX, fonte: 'posicao', tem: 9, calculada: 14,
      ja_coube: { caixas: 20, endereco: 'A-02-06-02', contado_em: '2026-12-15T10:00:00Z' } }, 'passou da conta: vale o que já coube (o outro jeito da conta sai)');
    assert.deepStrictEqual([base.caixas, base.outro.caixas, base.limitado_por], [14, 8, 'altura'], 'a conta de entrada não muda');
    assert.deepStrictEqual(J.aplicar(base, { caixas: 20 }).ja_coube, { caixas: 20, endereco: null, contado_em: null });
    /* em pé não cabe, deitada cabe 8: a conta é 8 */
    { const so = { caixas: 8, camadas: 1, por_camada: 8, limitado_por: null, sentido: 'deitada', lugar: LUGAR, caixa: CX, fonte: 'caixas', tem: 3, outro: { sentido: 'em_pe', caixas: 0, camadas: 0, por_camada: 10 } };
      assert.deepStrictEqual([J.aplicar(so, { caixas: 10 }).caixas, J.aplicar(so, { caixas: 10 }).calculada], [10, 8]);
      assert.strictEqual(J.aplicar(so, { caixas: 8 }), so); }
    assert.strictEqual(J.aplicar(Object.assign({}, base, { fonte: 'produto' }), OB).caixas, 20, 'a última caixa do produto: também');
    { const un = Object.assign({}, base, { fonte: 'unidade' }); assert.strictEqual(J.aplicar(un, OB), un, 'a peça solta: nunca (o que já coube é da caixa master)'); }
    { const sem = { caixas: null, motivo: 'chapa' }; assert.strictEqual(J.aplicar(sem, OB), sem, 'sem a conta: nada (nunca vira capacidade sem a medida)'); }
    assert.strictEqual(J.aplicar(null, OB), null);
    /* AS TRAVAS por cima: o empilhamento (2 camadas × o máximo por camada, deitada 7 ou em pé 8 = 16) e o peso (300 kg ÷ 20 kg = 15) */
    assert.deepStrictEqual((({ caixas, limitado_por, calculada, ja_coube }) => [caixas, limitado_por, calculada, ja_coube.caixas])(J.aplicar(base, OB, { max_camadas: 2 })), [16, 'empilhamento', 14, 20]);
    assert.deepStrictEqual((({ caixas, limitado_por, peso_kg }) => [caixas, limitado_por, peso_kg])(J.aplicar(base, OB, { peso_caixa_kg: 20, limite_kg: 300 })), [15, 'peso', 300]);
    assert.deepStrictEqual((({ caixas, limitado_por }) => [caixas, limitado_por])(J.aplicar(base, OB, { max_camadas: 2, peso_caixa_kg: 20, limite_kg: 340 })), [16, 'empilhamento'], 'as duas: a menor');
    assert.deepStrictEqual((({ caixas, limitado_por }) => [caixas, limitado_por])(J.aplicar(base, OB, { max_camadas: 2, peso_caixa_kg: 20, limite_kg: 300 })), [15, 'peso']);
    assert.strictEqual(J.aplicar(base, OB, { max_camadas: 1 }), base, 'a trava que deixa no máximo a conta: a conta, sem mudar nada (o limite novo corta a observada)');
    assert.strictEqual(J.aplicar(base, OB, { peso_caixa_kg: 20, limite_kg: 100 }), base);
    assert.deepStrictEqual((({ caixas, limitado_por, peso_kg }) => [caixas, limitado_por, peso_kg])(J.aplicar(base, OB, { peso_caixa_kg: 2, limite_kg: 1000 })), [20, null, 40], 'o peso que não corta: o peso dela, sem "limitado"');
    for (const solto of [{ max_camadas: null }, { max_camadas: -1 }, { peso_caixa_kg: 0, limite_kg: 10 }, { peso_caixa_kg: 20, limite_kg: null }, { peso_caixa_kg: 20, limite_kg: -1 }]) {
      assert.strictEqual(J.aplicar(base, OB, solto).caixas, 20, 'limite que não vale: ' + JSON.stringify(solto));
    } }
  /* AS ROTAS: a 📍 posição e o 📏 espaço com o que já coube guardado (o arquivo da empresa) */
  { const R = require('../lib/checkout/rotas-galpao-local');
    const ctx = { prefixo: '/girassol-backup-offline', marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: cache, empresaId: 'girassol',
      readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } },
      MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'), readBody: async (req) => req.corpo,
      validarSessao: (c) => (c ? { nome: 'chefe' } : null), souAdmin: (q) => q === 'chefe', json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0,
      blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (e) => /^K-/.test(e), vizinha: () => null };
    const h = R.criar(ctx);
    const pedir = async (rota) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie: 'ok' } }, res, new URL('http://x/girassol-backup-offline' + rota), 'GET'); return res; };
    const itemP1 = est.doEndereco(P1, { caixas: true }).itens.find((x) => x.sku === 'DISCO');
    const calc = PL.cabemDe(PL.capacidadeDoItem(GM.todas().medidas, P1, itemP1));
    assert.ok(calc > 0 && calc < 99, 'a conta das medidas: ' + calc);
    const L0 = { tipo: lugarTopo.tipo, largura: lugarTopo.largura, fundo: lugarTopo.fundo, altura: lugarTopo.altura };
    fs.writeFileSync(arq, JSON.stringify({ versao: 1, produtos: { DISCO: [{ caixa: { l: 30, a: 40, p: 30 }, lugar: L0, caixas: 99, endereco: P2, contado_em: '2026-12-15T10:00:00Z', em: '2026-12-16T03:00:00.000Z' }] } }));
    let rv = await pedir('/localizacao-ver?codigo=' + P1);
    const capV = rv.o.itens.find((x) => x.sku === 'DISCO').capacidade;
    assert.deepStrictEqual([rv.st, capV.caixas, capV.calculada, capV.ja_coube, capV.tem], [200, 99, calc, { caixas: 99, endereco: P2, contado_em: '2026-12-15T10:00:00Z' }, 27], 'a posição: vale o que já coube num lugar de mesma medida');
    assert.ok(!('capacidade' in rv.o.itens.find((x) => x.sku === 'LIXA')) || !rv.o.itens.find((x) => x.sku === 'LIXA').capacidade.ja_coube, 'a peça solta: sem o que já coube');
    let re = await pedir('/localizacao-espaco');
    const capE = re.o.itens.find((x) => x.endereco === P1 && x.sku === 'DISCO').capacidade;
    assert.deepStrictEqual([re.st, capE.caixas, capE.ja_coube.caixas], [200, 99, 99], 'o espaço: a mesma conta');
    assert.ok(!re.o.itens.find((x) => x.endereco === P2 && x.sku === 'BALDE').capacidade.ja_coube, 'o BALDE, que nunca coube mais que a conta: a conta');
    /* o arquivo que não lê: a conta (nunca um número inventado) */
    fs.writeFileSync(arq, '{ quebrado');
    rv = await pedir('/localizacao-ver?codigo=' + P1); re = await pedir('/localizacao-espaco');
    assert.deepStrictEqual([PL.cabemDe(rv.o.itens.find((x) => x.sku === 'DISCO').capacidade), rv.o.itens.find((x) => x.sku === 'DISCO').capacidade.ja_coube, PL.cabemDe(re.o.itens.find((x) => x.endereco === P1 && x.sku === 'DISCO').capacidade)], [calc, undefined, calc]);
    fs.rmSync(arq);
    rv = await pedir('/localizacao-ver?codigo=' + P1);
    assert.strictEqual(rv.o.itens.find((x) => x.sku === 'DISCO').capacidade.caixas, calc, 'nada aprendido ainda: a conta');
    /* a área de defeito: nem a conta nem o que já coube */
    fs.writeFileSync(arq, JSON.stringify({ versao: 1, produtos: { DISCO: [{ caixa: CX, lugar: L0, caixas: 99 }] } }));
    rv = await pedir('/localizacao-ver?codigo=K-09-01-01');
    assert.ok(rv.o.itens.every((x) => !('capacidade' in x)));
    fs.rmSync(arq); }

  /* ═══ a etapa da madrugada ═══ */
  { const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna');
    assert.ok(NE.PECAS_NOTURNA.includes('jaCoubeGalpao'), 'a peça é obrigatória na madrugada');
    { const semPeca = pecasFalsas(); delete semPeca.jaCoubeGalpao;
      assert.throws(() => NE.criar({ empresa: 'amb', pecas: semPeca }), /falta jaCoubeGalpao/, 'a empresa que não monta a peça não sobe'); }
    let resultado = { ok: true, posicoes: 3, itens: 4, conferir: 0, observadas: 2, novas: 1, subiram: 1, mantidas: 0, nao_fecham: 0, impossiveis: [], produtos: 1 };
    const chamadas = [];
    const peca = { rodar: async () => { chamadas.push('rodar'); return resultado; }, estado: () => ({ ok: true, rodando: false }) };
    const _st = global.setTimeout; global.setTimeout = (fn) => _st(fn, 0);
    const _l = console.log, _e = console.error; console.log = () => {}; console.error = () => {};
    const bloq = (m) => { const M = require(m); const o = { request: M.request, get: M.get }; M.request = () => { throw new Error('rede bloqueada'); }; M.get = M.request; return () => Object.assign(M, o); };
    const solta = [bloq('http'), bloq('https')];
    const n = NE.criar({ empresa: 'amb', pecas: pecasFalsas({ jaCoubeGalpao: peca }) });
    let n1, n2, n3;
    try {
      n1 = await n.rotinaNoturna('teste');
      resultado = { ok: false, erro: 'as medidas do galpão não leram' };
      n2 = await n.rotinaNoturna('teste');
      resultado = null;
      n3 = await n.rotinaNoturna('teste');
    } finally { solta.forEach((f) => f()); console.log = _l; console.error = _e; global.setTimeout = _st; }
    const nomes = n1.etapas.map((x) => x.nome), e1 = n1.etapas.find((x) => x.nome === 'o que já coube no galpão');
    assert.deepStrictEqual(nomes.slice(-7), ['o que já coube no galpão', 'a composição dos kits vendidos', 'o giro de cada produto', 'as 🔁 trocas de lugar da semana', 'o 📈 resultado do galpão (ontem)', 'pesos dos produtos do galpão', 'fotos do catálogo'], 'antes das etapas que usam o Bling: ' + nomes.join(' | '));
    assert.deepStrictEqual([e1.estado, e1.detalhe], ['ok', J.texto({ ok: true, posicoes: 3, itens: 4, conferir: 0, observadas: 2, novas: 1, subiram: 1, mantidas: 0, nao_fecham: 0, impossiveis: [], produtos: 1 })]);
    const e2 = n2.etapas.find((x) => x.nome === 'o que já coube no galpão'), e3 = n3.etapas.find((x) => x.nome === 'o que já coube no galpão');
    assert.deepStrictEqual([e2.estado, e2.detalhe], ['erro', '✗ as medidas do galpão não leram'], 'o que não leu: a etapa diz o erro');
    assert.deepStrictEqual([e3.estado, e3.detalhe], ['erro', '✗ sem resposta'], 'sem resposta: erro');
    assert.deepStrictEqual(chamadas, ['rodar', 'rodar', 'rodar']);
    assert.deepStrictEqual(n.contexto.jaCoubeGalpao.estado(), { ok: true, rodando: false }, 'o estado vem da peça da empresa'); }
  /* as três empresas montam a peça com o CACHE_DIR delas */
  for (const f of ['girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js', 'amb-checkout-offline/index.js']) {
    const src = fs.readFileSync(path.join(raiz, f), 'utf8');
    assert.ok(src.includes("jaCoubeGalpao: require('../lib/galpao-ja-coube').criar({ CACHE_DIR }),"), f + ': a peça do que já coube não está montada');
  }

  _fim = true;
  console.log('ok — 📚 o que já coube: a observação (caixa master com código ou da posição, fechando em caixas inteiras; a caixa de qualquer lado; nunca a peça solta nem a caixa de outra posição), o impossível pelo volume dito e fora, só sobe (menor não apaga), a chave da caixa e da geometria (até 0,5 e 1 cm), o teto por produto, o maior de uma caixa num lugar, a rodada sobre a contagem e as medidas de verdade (defeito e medida pra conferir fora; o que não lê não grava), a etapa da madrugada e as três empresas');
  process.exit(0);   /* (a madrugada montada deixa relógio ligado) */
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
