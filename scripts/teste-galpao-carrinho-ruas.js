'use strict';
/* 09/12 — AS RUAS DO 🛒 CARRINHO NA LISTA (o 3º passo das ONDAS, 2ª parte — docs/NORTE-WMS.md). O dono: "acho legal poder cadastrar tb
   carrinho pra ruas, pois vai q um carrinho é mto grande e nao entre numa rua". Prova, com as peças de produção (arquivos temporários):
     A  a lista com o carrinho de ruas (lib/galpao-separacao › criarLista): só manda pegar nas ruas dele (a posição de outra rua, mesmo
        com menos peça, fica de fora); o pedido com produto que só está fora delas fica pra próxima (`fora_das_ruas`), somando o que os
        de antes na mesma lista já levam do produto; o produto sem posição no WMS (ou sem o bastante em lugar nenhum) não decide;
        o carrinho de todas as ruas (null), como antes; ruas inválidas: recusa; nenhum da fila serve: a mensagem certa, nada gravado;
        o que VOLTA fora das ruas: 409; junto com a medida (os dois motivos na mensagem);
     B  o "não tem aqui" e o contado na hora (naoTem / realocar) também só nas ruas do carrinho da lista;
     C  a rota (/separar-criar) manda as ruas do cadastro (lib/galpao-carrinhos);
     D  a tela (separar.html): o cabeçalho diz quantos têm produto só fora das ruas. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-ruas-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const CAR = require('../lib/galpao-carrinhos');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 9, 12, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const it = (sku, qtd) => ({ sku, qtd });
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
const ids = (l) => l.pedidos.map((p) => p.id);
const posicoes = (l, sku) => l.linhas.find((ln) => ln.sku === sku).pegar.map((p) => p.endereco + ':' + p.qtd);
const montar = (nome) => {
  const dir = path.join(tmp, nome);
  const e = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const s = GS.criar({ arquivo: path.join(dir, 'galpao-separacao.json'), estoque: e, ehDefeito: () => false });
  return { e, s, arq: path.join(dir, 'galpao-separacao.json'), pos: (end, sku, qtd) => ok(e.definir({ endereco: end, sku, qtd, quem: 'conta', agora: agora() })) };
};

(async () => {
  /* ═══ A — a lista ═══ */
  let m = montar('a');
  m.pos('A-01-01-01', 'SO-A', 10);
  m.pos('B-01-01-01', 'SO-B', 10);
  m.pos('A-01-01-02', 'AMBAS', 5); m.pos('B-02-01-01', 'AMBAS', 1);   /* (a de B tem menos: sem as ruas, a lista mandaria pra B primeiro) */
  m.pos('A-03-01-01', 'POUCO-A', 1); m.pos('B-03-01-01', 'POUCO-A', 5);
  const fila = [ped('1', [it('SO-A', 2)]), ped('2', [it('SO-B', 1)]), ped('3', [it('AMBAS', 3)]), ped('4', [it('POUCO-A', 1)]), ped('5', [it('POUCO-A', 1)]),
    ped('6', [it('NAO-CONTADO', 2)]), ped('7', [it('SO-A', 1), it('SO-B', 1)])];
  let L = ok(m.s.criarLista({ pedidos: fila, carrinho: { numero: 1, caixas: 10, ruas: ['A'] }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([ids(L), L.fora_das_ruas, L.carrinho], [['1', '3', '4', '6'], 3, { numero: 1, caixas: 10, ruas: ['A'] }],
    'o 2 e o 7 precisam do SO-B (só na B); o 5 precisa do POUCO-A que a 4 já levou da A (o resto só na B); o NAO-CONTADO não decide');
  assert.deepStrictEqual([posicoes(L, 'AMBAS'), posicoes(L, 'POUCO-A'), posicoes(L, 'SO-A'), L.linhas.find((ln) => ln.sku === 'NAO-CONTADO').sem_posicao], [['A-01-01-02:3'], ['A-03-01-01:1'], ['A-01-01-01:2'], 2],
    'só posições da A (a de B, com menos, fica de fora)');
  ok(m.s.cancelar({ id: L.id, quem: 'ana', agora: agora() }));
  /* o carrinho de todas as ruas (null): como antes */
  L = ok(m.s.criarLista({ pedidos: fila, carrinho: { numero: 1, caixas: 10, ruas: null }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([ids(L).length, L.fora_das_ruas, L.carrinho.ruas, posicoes(L, 'AMBAS')], [7, undefined, undefined, ['B-02-01-01:1', 'A-01-01-02:2']]);
  ok(m.s.cancelar({ id: L.id, quem: 'ana', agora: agora() }));
  /* duas ruas */
  L = ok(m.s.criarLista({ pedidos: fila, carrinho: { numero: 1, caixas: 10, ruas: ['A', 'B'] }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([ids(L).length, L.fora_das_ruas], [7, undefined]);
  ok(m.s.cancelar({ id: L.id, quem: 'ana', agora: agora() }));
  /* ruas inválidas */
  for (const ruas of [[], 'A', ['a'], ['A1'], [1], {}]) assert.deepStrictEqual(m.s.criarLista({ pedidos: fila, carrinho: { numero: 1, caixas: 10, ruas }, quem: 'ana', agora: agora() }), { ok: false, erro: 'carrinho inválido' }, JSON.stringify(ruas));
  /* nenhum da fila serve: a mensagem certa, nada gravado */
  let antes = fs.readFileSync(m.arq, 'utf8');
  assert.deepStrictEqual(m.s.criarLista({ pedidos: [fila[1]], carrinho: { numero: 2, caixas: 3, ruas: ['A'] }, quem: 'ana', agora: agora() }),
    { ok: false, vazio: true, fora_das_ruas: 1, erro: 'o pedido da fila tem produto só fora das ruas do carrinho 2 — escolha outro carrinho ou crie a lista sem carrinho' });
  assert.deepStrictEqual(m.s.criarLista({ pedidos: [fila[1], fila[6]], carrinho: { numero: 2, caixas: 3, ruas: ['A'] }, quem: 'ana', agora: agora() }).erro,
    'os 2 pedidos da fila têm produto só fora das ruas do carrinho 2 — escolha outro carrinho ou crie a lista sem carrinho');
  /* junto com a medida: os dois motivos */
  const dim = (l, a, p) => ({ l, a, p, u: 1 });
  assert.deepStrictEqual(m.s.criarLista({ pedidos: [fila[1], ped('8', [{ sku: 'SO-A', qtd: 1, dim: dim(50, 50, 50) }])], carrinho: { numero: 2, caixas: 1, ruas: ['A'], medidas: [{ l: 10, a: 10, p: 10 }] }, quem: 'ana', agora: agora() }),
    { ok: false, vazio: true, fora_das_ruas: 1, nao_couberam: 1, erro: 'nenhum dos 2 pedidos da fila serve pro carrinho 2: 1 com produto só fora das ruas dele, 1 não coube nos lugares — escolha outro carrinho ou crie a lista sem carrinho' });
  assert.strictEqual(fs.readFileSync(m.arq, 'utf8'), antes, 'nada gravado');
  /* o que VOLTA (o que faltou de uma encerrada) fora das ruas: 409, nada gravado */
  const L0 = ok(m.s.criarLista({ pedidos: [fila[1]], quem: 'ana', agora: agora() })).lista;
  ok(m.s.encerrar({ id: L0.id, quem: 'ana', agora: agora() }));
  antes = fs.readFileSync(m.arq, 'utf8');
  assert.deepStrictEqual(m.s.criarLista({ pedidos: [fila[0]], pendentes: ['1', '2'], carrinho: { numero: 3, caixas: 3, ruas: ['A'] }, quem: 'ana', agora: agora() }),
    { ok: false, st: 409, erro: 'o que volta de listas encerradas (ou de quem mudou) tem produto que só está fora das ruas do carrinho 3 — use outro carrinho ou crie a lista sem carrinho' });
  assert.strictEqual(fs.readFileSync(m.arq, 'utf8'), antes, 'nada gravado');
  /* o que volta conta no que a lista leva do produto: o X tem 1 na A (e 5 na B); o que volta leva esse 1 — o da fila que também
     precisa de X fica pra próxima */
  { const m2 = montar('a2');
    m2.pos('A-01-01-01', 'X', 1); m2.pos('B-01-01-01', 'X', 5);
    const Lv = ok(m2.s.criarLista({ pedidos: [ped('v', [it('X', 1)])], carrinho: { numero: 9, caixas: 1, ruas: ['A'] }, quem: 'ana', agora: agora() })).lista;
    ok(m2.s.encerrar({ id: Lv.id, quem: 'ana', agora: agora() }));
    const Lw = ok(m2.s.criarLista({ pedidos: [ped('w', [it('X', 1)])], pendentes: ['v', 'w'], carrinho: { numero: 8, caixas: 3, ruas: ['A'] }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([ids(Lw), Lw.fora_das_ruas, posicoes(Lw, 'X')], [['v'], 1, ['A-01-01-01:1']]); }
  /* só quem ENTROU conta no que a lista leva: o 1º pede o Y (1 na A, 5 na B) mas não cabe no lugar; o 2º, que também pede Y, entra */
  { const m3 = montar('a3');
    m3.pos('A-01-01-01', 'Y', 1); m3.pos('B-01-01-01', 'Y', 5);
    const Ly = ok(m3.s.criarLista({ pedidos: [ped('g', [{ sku: 'Y', qtd: 1, dim: dim(90, 90, 90) }]), ped('h', [{ sku: 'Y', qtd: 1, dim: dim(5, 5, 5) }])],
      carrinho: { numero: 7, caixas: 2, ruas: ['A'], medidas: [{ l: 10, a: 10, p: 10 }, { l: 10, a: 10, p: 10 }] }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([ids(Ly), Ly.nao_couberam, Ly.fora_das_ruas, posicoes(Ly, 'Y')], [['h'], 1, undefined, ['A-01-01-01:1']]); }
  /* (Codex #1209, 1º) o produto que fica com a linha FRACIONADA (quantidade quebrada) sai sem posição: as ruas não decidem por ele.
     X, Z e W só estão na B */
  { const m4 = montar('a4');
    m4.pos('B-01-01-01', 'X', 5); m4.pos('A-01-01-01', 'SO-A', 5); m4.pos('B-02-01-01', 'Z', 5); m4.pos('B-03-01-01', 'W', 5);
    const linha = (l, sku) => { const ln = l.linhas.find((x) => x.sku === sku); return [!!ln.fracionada, ln.sem_posicao, ln.pegar.length]; };
    /* o mesmo pedido pede o X inteiro e quebrado: entra, e a linha do X fica sem posição */
    let Lq = ok(m4.s.criarLista({ pedidos: [ped('q1', [it('X', 1), it('X', 0.5)])], carrinho: { numero: 1, caixas: 2, ruas: ['A'] }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([ids(Lq), Lq.fora_das_ruas, linha(Lq, 'X')], [['q1'], undefined, [true, 1.5, 0]]);   /* (nada com posição: já nasce concluída) */
    /* o que entrou com o Z quebrado tira as posições do Z: o de depois, com o Z inteiro, entra; o W com quantidade zero não quebra nada */
    Lq = ok(m4.s.criarLista({ pedidos: [ped('z1', [it('Z', 0.5)]), ped('z2', [it('Z', 2)]), ped('w1', [it('SO-A', 1), it('W', 0)]), ped('w2', [it('W', 1)])],
      carrinho: { numero: 1, caixas: 4, ruas: ['A'] }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([ids(Lq), Lq.fora_das_ruas, linha(Lq, 'Z')], [['z1', 'z2', 'w1'], 1, [true, 2.5, 0]]);
    ok(m4.s.cancelar({ id: Lq.id, quem: 'ana', agora: agora() }));
    /* o que VOLTA com o X (só na B) e um da fila que entra com o X quebrado: a linha do X fica sem posição — a lista sai */
    const Lv = ok(m4.s.criarLista({ pedidos: [ped('v', [it('X', 1)])], quem: 'ana', agora: agora() })).lista;
    ok(m4.s.encerrar({ id: Lv.id, quem: 'ana', agora: agora() }));
    Lq = ok(m4.s.criarLista({ pedidos: [ped('q2', [it('X', 0.5)])], pendentes: ['v', 'q2'], carrinho: { numero: 2, caixas: 3, ruas: ['A'] }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([ids(Lq).sort(), linha(Lq, 'X')], [['q2', 'v'], [true, 1.5, 0]]); }
  /* (Codex #1209, 2º) a contagem de cada produto se lê quando um pedido que o pede chega a vez, uma vez só — não a fila inteira antes.
     30 pedidos do SO-B (só na B) e 30 de produtos da A, num carrinho de 1 caixa: lê o SO-B, o P1 e, pra lista, o P1 de novo */
  { const dir5 = path.join(tmp, 'a5'), e5 = GE.criar({ arquivo: path.join(dir5, 'galpao-estoque.json') });
    let lidas = 0, quebrar = null;
    const s5 = GS.criar({ arquivo: path.join(dir5, 'galpao-separacao.json'), ehDefeito: () => false,
      estoque: Object.assign({}, e5, { ondeEsta: (k) => { lidas++; return k === quebrar ? { ok: false, erro: 'não consegui ler a contagem do galpão' } : e5.ondeEsta(k); } }) });
    ok(e5.definir({ endereco: 'B-01-01-01', sku: 'SO-B', qtd: 50, quem: 'conta', agora: agora() }));
    const fila5 = [];
    for (let i = 1; i <= 30; i++) fila5.push(ped('b' + i, [it('SO-B', 1)]));
    for (let i = 1; i <= 30; i++) { ok(e5.definir({ endereco: 'A-' + String(i).padStart(2, '0') + '-01-01', sku: 'P' + i, qtd: 5, quem: 'conta', agora: agora() })); fila5.push(ped('p' + i, [it('P' + i, 1)])); }
    lidas = 0;
    const L5 = ok(s5.criarLista({ pedidos: fila5, carrinho: { numero: 1, caixas: 1, ruas: ['A'] }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([ids(L5), L5.fora_das_ruas, lidas], [['p1'], 30, 3]);
    ok(s5.cancelar({ id: L5.id, quem: 'ana', agora: agora() }));
    /* a leitura que falha: a lista não sai (nada gravado), e não se lê mais nada depois dela */
    const antes5 = fs.readFileSync(path.join(dir5, 'galpao-separacao.json'), 'utf8');
    quebrar = 'SO-B'; lidas = 0;
    assert.deepStrictEqual([s5.criarLista({ pedidos: fila5, carrinho: { numero: 1, caixas: 5, ruas: ['A'] }, quem: 'ana', agora: agora() }), lidas],
      [{ ok: false, erro: 'não consegui ler a contagem do galpão' }, 1]);
    assert.strictEqual(fs.readFileSync(path.join(dir5, 'galpao-separacao.json'), 'utf8'), antes5, 'nada gravado'); }
  /* com a rua dele, o que volta vai */
  L = ok(m.s.criarLista({ pedidos: [fila[0]], pendentes: ['1', '2'], carrinho: { numero: 3, caixas: 3, ruas: ['A', 'B'] }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(ids(L).sort(), ['1', '2']);

  /* ═══ B — o "não tem aqui" e o contado na hora, só nas ruas do carrinho ═══ */
  m = montar('b');
  m.pos('A-01-01-01', 'P', 2); m.pos('A-02-01-01', 'P', 5); m.pos('B-01-01-01', 'P', 1);
  L = ok(m.s.criarLista({ pedidos: [ped('1', [it('P', 2)]), ped('2', [it('Q', 2)])], carrinho: { numero: 1, caixas: 2, ruas: ['A'] }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(posicoes(L, 'P'), ['A-01-01-01:2']);
  let r = ok(m.s.naoTem({ id: L.id, endereco: 'A-01-01-01', sku: 'P', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(r.outras, [{ endereco: 'A-02-01-01', qtd: 2 }], 'a outra da A (a da B, com menos, fica de fora)');
  r = ok(m.s.naoTem({ id: L.id, endereco: 'A-02-01-01', sku: 'P', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.outras, r.sem_posicao], [[], 2], 'só sobrou a da B: sem posição, ninguém vai na B');
  /* o contado na hora (o Q estava fora do WMS) numa posição da B: não vale pra este carrinho; na A, vale */
  m.pos('B-05-01-01', 'Q', 3);
  assert.deepStrictEqual([ok(m.s.realocar({ id: L.id, sku: 'Q', quem: 'ana', agora: agora() })).achou], [0]);
  m.pos('A-05-01-01', 'Q', 3);
  r = ok(m.s.realocar({ id: L.id, sku: 'Q', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.achou, r.pegar], [2, [{ endereco: 'A-05-01-01', qtd: 2 }]]);

  /* ═══ C — a rota ═══ */
  ok(CAR.salvar({ numero: 1, caixas: 3, ruas: ['A'], ruasValidas: ['A', 'B'], quem: 'diego' }));
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const dir = path.join(tmp, 'c');
  let hoje = [];
  const h = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: hoje }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }),
    erroDaPlanta: () => null, ehDefeito: () => false, agora, vizinha: () => null });
  const pedir = async (method, rota, corpo) => { const res = {}; await h({ headers: { cookie: 'ana' }, corpo }, res, new URL('http://x/g' + rota), method); return res; };
  const eb = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  ok(eb.definir({ endereco: 'A-01-01-01', sku: 'SO-A', qtd: 5, quem: 'conta', agora: agora() }));
  ok(eb.definir({ endereco: 'B-01-01-01', sku: 'SO-B', qtd: 5, quem: 'conta', agora: agora() }));
  hoje = [ped('201', [it('SO-B', 1)]), ped('202', [it('SO-A', 1)])];
  r = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.deepStrictEqual([r.st, ids(r.corpo.lista), r.corpo.lista.fora_das_ruas, r.corpo.lista.carrinho.ruas], [200, ['202'], 1, ['A']], 'a rota manda as ruas do cadastro: ' + JSON.stringify(r.corpo).slice(0, 200));

  /* ═══ D — a tela ═══ */
  const HTML = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'separar.html'), 'utf8');
  const ini = HTML.indexOf("  $('listaSub').textContent ="), fim = HTML.indexOf("  /* (07/12) a fechada é só pra ver", ini);
  assert.ok(ini >= 0 && fim > ini, 'os marcadores do cabeçalho da lista existem e estão na ordem esperada');
  const els = {};
  const $ = (id) => els[id] || (els[id] = { textContent: '' });
  const pintar = new Function('l', '$', 'quando', 'return (() => {\n' + HTML.slice(ini, fim) + '\n})();');
  pintar({ pedidos: [{ id: '1', numero: '11', caixa: 'CAR-1-01' }], carrinho: { numero: 1, caixas: 4, ruas: ['A'] }, quem: 'ana', fora_das_ruas: 2, nao_couberam: 1 }, $, () => 'hoje');
  assert.strictEqual($('listaSub').textContent, '1 pedido(s) no 🛒 carrinho 1 · criada por ana · 1 pedido não coube nos lugares do carrinho (fica pra próxima lista) · 2 pedidos têm produto só fora das ruas do carrinho (ficam pra próxima lista)');
  pintar({ pedidos: [{ id: '1', numero: '11', caixa: 'CAR-1-01' }], carrinho: { numero: 1, caixas: 4, ruas: ['A'] }, quem: 'ana', fora_das_ruas: 1 }, $, () => 'hoje');
  assert.strictEqual($('listaSub').textContent, '1 pedido(s) no 🛒 carrinho 1 · criada por ana · 1 pedido tem produto só fora das ruas do carrinho (fica pra próxima lista)');

  _fim = true;
  console.log('ok — as ruas do carrinho: a lista só manda pegar nelas (e o "não tem aqui" e o contado na hora também), o pedido com produto só fora delas fica pra próxima, o que volta fora delas não sai, a rota e a tela');
})().catch((e) => { console.error(e); process.exit(1); });
