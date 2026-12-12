'use strict';
/* 09/12 — A ONDA (o 3º passo das ONDAS, 3ª parte — docs/NORTE-WMS.md). O dono: "já definir quais carrinhos disponíveis pra cada onda
   … não precisa perguntar pro estoquista. Se tem carrinho cadastrado no sistema e tá disponível, pode usar"; "tentar acertar
   pedidos d uma mesma rua num único carrinho … pra fazer o funcionário andar o menos possível"; um carrinho só pra volumosos; o que
   não cabe em nenhum vai fora do carrinho. Prova, com as peças de produção (arquivos temporários):
     A  a fila na ordem de andar menos (lib/galpao-onda › ordenarPorRuas): o mais antigo primeiro, depois o que pede menos ruas
        novas (empate: a ordem da fila); o pedido de A e J espera os de A e J; o produto em duas ruas; as ruas do carrinho; o limite;
     B  a onda (lib/galpao-separacao › criarOnda): uma lista por carrinho livre (o em uso aqui e o da vizinha ficam de fora); os das
        mesmas ruas juntos; o volumoso no de volumosos, o que não cabe em nenhum fora do carrinho (e o volumoso sem o de volumosos
        livre espera); as ruas do carrinho; o produto quebrado não decide a rua; o que volta no primeiro carrinho que o aceita (o
        que recusou tenta de novo depois); as mensagens; a contagem que não lê e a planta que não lê (nada gravado); (12/12, Codex
        11/12) a conta refeita depois de cada lista — quem espera vai no mesmo clique pro carrinho que agora serve;
     C  a rota (/separar-onda): o cadastro, a vizinha, o desligado, as listas leves;
     D  a tela (separar.html): o botão e o que ela diz da onda. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-onda-car-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const CAR = require('../lib/galpao-carrinhos');
const GC = require('../lib/galpao-configuracoes');
const ONDA = require('../lib/galpao-onda');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 9, 12, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const dim = (l, a, p) => ({ l, a, p, u: 1 });
const it = (sku, qtd, d) => Object.assign({ sku, qtd }, d ? { dim: d } : {});
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
const ids = (l) => l.pedidos.map((p) => p.id);
const car = (numero, caixas, x) => Object.assign({ numero, caixas, medidas: null, ruas: null, volumosos: false }, x || {});
const montar = (nome, opc) => {
  const dir = path.join(tmp, nome);
  const e = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  const s = GS.criar({ arquivo: path.join(dir, 'galpao-separacao.json'), estoque: (opc && opc.estoque && opc.estoque(e)) || e, ehDefeito: (opc && opc.ehDefeito) || (() => false) });
  return { e, s, arq: path.join(dir, 'galpao-separacao.json'), pos: (end, sku, qtd) => ok(e.definir({ endereco: end, sku, qtd, quem: 'conta', agora: agora() })) };
};
const onda = (m, pedidos, carrinhos, x) => m.s.criarOnda(Object.assign({ pedidos, carrinhos, pendentes: pedidos.map((p) => p.id), quem: 'ana', agora: agora() }, x || {}));
const resumo = (r) => r.listas.map((l) => l.carrinho.numero + ':' + ids(l).join(','));

(async () => {
  /* ═══ A — a fila na ordem de andar menos ═══ */
  const S = (...r) => new Set(r);
  const fA = [{ id: 'a', ruas: [S('A')] }, { id: 'aj', ruas: [S('A'), S('J')] }, { id: 'c', ruas: [S('C')] }, { id: 'j', ruas: [S('J')] }, { id: 'a2', ruas: [S('A')] }];
  assert.deepStrictEqual(ONDA.ordenarPorRuas(fA, null), ['a', 'a2', 'aj', 'j', 'c'], 'o mais antigo; o outro da A; o de A e J (1 rua nova) antes do da C; o da J já sem rua nova');
  assert.deepStrictEqual(ONDA.ordenarPorRuas([{ id: 'aj', ruas: [S('A'), S('J')] }, { id: 'c', ruas: [S('C')] }], null), ['aj', 'c'], 'o mais antigo primeiro, mesmo pedindo mais ruas (ninguém espera pra sempre)');
  assert.deepStrictEqual(ONDA.ordenarPorRuas(fA, null, 2), ['a', 'a2', 'aj', 'c', 'j'], 'o limite: depois dele, a ordem da fila');
  assert.deepStrictEqual(ONDA.ordenarPorRuas(fA, ['J', 'C']), ['c', 'j'], 'as ruas do carrinho: o que tem produto só fora delas fica de fora; o mais antigo que serve primeiro');
  assert.deepStrictEqual(ONDA.ordenarPorRuas([{ id: 'x', ruas: [S('B')] }, { id: 'y', ruas: [S('C')] }, { id: 'z', ruas: [S('A', 'B')] }], null), ['x', 'z', 'y'],
    'o produto em duas ruas: servido se uma delas já está no carrinho');
  assert.deepStrictEqual(ONDA.ordenarPorRuas([{ id: 'x', ruas: [S('B', 'A')] }, { id: 'y', ruas: [S('B')] }, { id: 'z', ruas: [S('A')] }], null), ['x', 'z', 'y'],
    'a rua nova do produto em duas é a primeira delas, em ordem');
  assert.deepStrictEqual(ONDA.ordenarPorRuas([{ id: 's', ruas: [] }, { id: 'b', ruas: [S('B')] }], ['A']), ['s'], 'o pedido sem rua nenhuma (o produto sem posição) não fica de fora');
  /* (Codex #1210, 4º) as ruas novas contam por RUA: cinco produtos na B são uma rua nova (o de C e D, duas); a rua que serve mais
     produtos do pedido entra primeiro (A e C + C: só a C); as ruas novas do escolhido entram todas na rota */
  assert.deepStrictEqual(ONDA.ordenarPorRuas([{ id: 'z', ruas: [S('Z')] }, { id: 'cd', ruas: [S('C'), S('D')] }, { id: 'b5', ruas: [S('B'), S('B'), S('B'), S('B'), S('B')] }], null),
    ['z', 'b5', 'cd'], 'cinco produtos na B: uma rua nova');
  assert.deepStrictEqual(ONDA.ordenarPorRuas([{ id: 'z', ruas: [S('Z')] }, { id: 'bd', ruas: [S('B'), S('D')] }, { id: 'ac', ruas: [S('A', 'C'), S('C')] }], null),
    ['z', 'ac', 'bd'], 'o de A ou C e de C: só a C nova (a que serve os dois)');
  assert.deepStrictEqual(ONDA.ordenarPorRuas([{ id: 'bd', ruas: [S('B'), S('D')] }, { id: 'e', ruas: [S('E')] }, { id: 'd', ruas: [S('D')] }], null),
    ['bd', 'd', 'e'], 'as duas ruas novas do primeiro entram na rota: o da D já não pede rua nova');
  assert.deepStrictEqual([ONDA.cabeNoCarrinho(ONDA.tamanhoDoPedido([it('X', 1, dim(20, 5, 5))]), [{ l: 10, a: 10, p: 10 }, { l: 30, a: 10, p: 10 }]),
    ONDA.cabeNoCarrinho(ONDA.tamanhoDoPedido([it('X', 1, dim(40, 5, 5))]), [{ l: 10, a: 10, p: 10 }, { l: 30, a: 10, p: 10 }]),
    ONDA.cabeNoCarrinho(ONDA.tamanhoDoPedido([it('X', 1, dim(40, 5, 5))]), [{ l: 10, a: 10, p: 10 }, null])], [true, false, true], 'cabe sozinho em algum lugar (o lugar sem medida aceita)');

  /* ═══ B — a onda ═══ */
  let m = montar('b1');
  m.pos('A-01-01-01', 'A1', 20); m.pos('A-02-01-01', 'A2', 20); m.pos('J-01-01-01', 'J1', 20); m.pos('J-02-01-01', 'J2', 20); m.pos('C-01-01-01', 'C1', 20);
  const fila = [ped('1', [it('A1', 1)]), ped('2', [it('J1', 1)]), ped('3', [it('A1', 1), it('J1', 1)]), ped('4', [it('A2', 1)]), ped('5', [it('J2', 1)]), ped('6', [it('C1', 1)])];
  /* o carrinho 3 em lista aberta aqui; o 4 na vizinha — ficam de fora */
  ok(m.s.criarLista({ pedidos: [ped('x', [it('C1', 1)])], carrinho: { numero: 3, caixas: 1 }, quem: 'bia', agora: agora() }));
  let r = ok(onda(m, fila, [car(1, 2), car(2, 2), car(3, 5), car(4, 5)], { emUsoFora: ['4'] }));
  assert.deepStrictEqual([resumo(r), r.volumosos, r.fora, r.esperam, r.livres], [['1:1,4', '2:2,5'], [], null, 2, 2],
    'uma lista por carrinho livre: o 1 com os da A (o mais antigo e o outro da A), o 2 com os da J; o de A e J e o da C esperam');
  assert.deepStrictEqual(r.listas.map((l) => [l.quem, l.carrinho]), [['ana', { numero: 1, caixas: 2 }], ['ana', { numero: 2, caixas: 2 }]]);
  /* a próxima onda: só o que esperava; e sem carrinho livre */
  r = ok(onda(m, fila, [car(1, 2), car(2, 2), car(5, 2)]));
  assert.deepStrictEqual([resumo(r), r.esperam, r.livres], [['5:3,6'], 0, 1]);
  const antes = fs.readFileSync(m.arq, 'utf8');
  assert.deepStrictEqual(onda(m, fila.concat([ped('7', [it('A2', 1)])]), [car(1, 2), car(2, 2), car(5, 2)]),
    { ok: false, vazio: true, esperam: 1, erro: 'nenhum 🛒 carrinho livre agora — os do cadastro estão em listas abertas: feche uma, ou crie a lista sem carrinho' });
  assert.deepStrictEqual(onda(m, fila, [car(6, 2)]), { ok: false, vazio: true, erro: 'os pedidos da fila já estão em outra lista' });
  assert.deepStrictEqual(onda(m, [], [car(6, 2)]), { ok: false, vazio: true, erro: 'nenhum pedido pra separar' });
  assert.deepStrictEqual(onda(m, fila, []), { ok: false, erro: 'nenhum 🛒 carrinho cadastrado — crie a lista sem carrinho' });
  assert.deepStrictEqual(onda(m, [ped('8', [it('A1', 1)]), ped('8', [it('A1', 1)])], [car(6, 2)]), { ok: false, erro: 'o pedido 8 veio duas vezes — nada foi criado' });
  /* (repetido só entre os volumosos: recusa antes de criar a lista do comum — nada pela metade) */
  assert.deepStrictEqual(onda(m, [ped('9', [it('A1', 1, dim(5, 5, 5))]), ped('8', [it('A1', 1, dim(50, 50, 50))]), ped('8', [it('A1', 1, dim(50, 50, 50))])],
    [car(6, 2, { medidas: [{ l: 10, a: 10, p: 10 }, { l: 10, a: 10, p: 10 }] }), car(7, 2, { volumosos: true })]), { ok: false, erro: 'o pedido 8 veio duas vezes — nada foi criado' });
  assert.strictEqual(fs.readFileSync(m.arq, 'utf8'), antes, 'nada gravado');

  /* o volumoso no carrinho de volumosos; o que não cabe em nenhum, fora do carrinho; o de volumosos ocupado: o volumoso espera */
  m = montar('b2');
  m.pos('A-01-01-01', 'P', 20); m.pos('A-02-01-01', 'G', 20); m.pos('A-03-01-01', 'H', 20);
  const filaV = [ped('p', [it('P', 1, dim(5, 5, 5))]), ped('g', [it('G', 1, dim(50, 50, 50))]), ped('h', [it('H', 1, dim(200, 50, 50))]), ped('s', [it('P', 1)])];
  const cadV = [car(1, 2, { medidas: [{ l: 10, a: 10, p: 10 }, { l: 10, a: 10, p: 10 }] }), car(5, 1, { medidas: [{ l: 100, a: 100, p: 100 }], volumosos: true })];
  r = ok(onda(m, filaV, cadV));
  assert.deepStrictEqual([resumo(r), r.volumosos, ids(r.fora), r.fora.fora_do_carrinho, r.fora.carrinho, r.esperam], [['1:p,s', '5:g'], [5], ['h'], true, undefined, 0],
    'o pequeno e o sem medida no comum, o grande no de volumosos, o enorme fora do carrinho (a lista sem carrinho, marcada)');
  m = montar('b3');
  m.pos('A-01-01-01', 'P', 20); m.pos('A-02-01-01', 'G', 20);
  ok(m.s.criarLista({ pedidos: [ped('x', [it('P', 1)])], carrinho: { numero: 5, caixas: 1 }, quem: 'bia', agora: agora() }));
  r = ok(onda(m, filaV.slice(0, 2), cadV));
  assert.deepStrictEqual([resumo(r), r.fora, r.esperam], [['1:p'], null, 1], 'o de volumosos ocupado: o grande espera (não vai pro comum, nem fora)');
  /* o grande da rua J: só o carrinho comum grande (que não entra na J) o comportaria — não serve pra comum nenhum: vai pro de
     volumosos; sem o de volumosos no cadastro, fora do carrinho (não espera pra sempre) */
  m = montar('b3c');
  m.pos('J-01-01-01', 'G', 20); m.pos('J-02-01-01', 'P', 20);
  const cadR = [car(1, 1, { medidas: [{ l: 60, a: 60, p: 60 }], ruas: ['A'] }), car(2, 2, { medidas: [{ l: 10, a: 10, p: 10 }, { l: 10, a: 10, p: 10 }] })];
  r = ok(onda(m, [ped('g', [it('G', 1, dim(50, 50, 50))]), ped('p', [it('P', 1, dim(5, 5, 5))])], cadR.concat([car(5, 1, { medidas: [{ l: 100, a: 100, p: 100 }], volumosos: true })])));
  assert.deepStrictEqual([resumo(r), r.fora, r.esperam], [['2:p', '5:g'], null, 0]);
  m = montar('b3d');
  m.pos('J-01-01-01', 'G', 20);
  r = ok(onda(m, [ped('g', [it('G', 1, dim(50, 50, 50))])], cadR));
  assert.deepStrictEqual([resumo(r), ids(r.fora), r.esperam], [[], ['g'], 0]);
  /* só o carrinho de volumosos no cadastro: ele leva qualquer um */
  m = montar('b3b');
  m.pos('A-01-01-01', 'P', 20);
  r = ok(onda(m, filaV.slice(0, 1), [car(5, 1, { volumosos: true })]));
  assert.deepStrictEqual(resumo(r), ['5:p']);

  /* as ruas do carrinho: o 1 só entra na J; o 2 em todas. O produto quebrado não decide a rua (a linha sai sem posição) */
  m = montar('b4');
  m.pos('A-01-01-01', 'A1', 20); m.pos('J-01-01-01', 'J1', 20); m.pos('A-02-01-01', 'Q', 20);
  r = ok(onda(m, [ped('a', [it('A1', 1)]), ped('j', [it('J1', 1)]), ped('q', [it('J1', 1), it('Q', 1), it('Q', 0.5)])], [car(1, 5, { ruas: ['J'] }), car(2, 5)]));
  assert.deepStrictEqual(resumo(r), ['1:j,q', '2:a'], 'o da A vai pro carrinho de todas as ruas; o quebrado da A vai no da J');
  /* o primeiro do carrinho é o mais antigo que SERVE pra ele (as ruas dele): o de J e C, não o da A nem o só da J */
  m = montar('b4b');
  m.pos('A-01-01-01', 'A1', 20); m.pos('J-01-01-01', 'J1', 20); m.pos('C-01-01-01', 'C1', 20);
  r = ok(onda(m, [ped('a', [it('A1', 1)]), ped('jc', [it('J1', 1), it('C1', 1)]), ped('j', [it('J1', 1)])], [car(1, 1, { ruas: ['C', 'J'] }), car(2, 1)]));
  assert.deepStrictEqual([resumo(r), r.fora, r.esperam], [['1:jc', '2:a'], null, 1]);
  /* (só o carrinho das ruas C e J no cadastro: o da A não serve pra carrinho nenhum — fora do carrinho) */
  m = montar('b4c');
  m.pos('A-01-01-01', 'A1', 20); m.pos('J-01-01-01', 'J1', 20);
  r = ok(onda(m, [ped('a', [it('A1', 1)]), ped('j', [it('J1', 1)])], [car(1, 1, { ruas: ['C', 'J'] })]));
  assert.deepStrictEqual([resumo(r), ids(r.fora), r.esperam], [['1:j'], ['a'], 0]);

  /* o que VOLTA (o que faltou de uma encerrada — o X só está na A) vai no primeiro carrinho que o aceita: o 1 (só J) recusa, o 2
     leva, e o 1 tenta de novo, sem ele */
  m = montar('b5');
  m.pos('A-01-01-01', 'X', 20); m.pos('J-01-01-01', 'J1', 20);
  const Lv = ok(m.s.criarLista({ pedidos: [ped('v', [it('X', 1)])], quem: 'ana', agora: agora() })).lista;
  ok(m.s.encerrar({ id: Lv.id, quem: 'ana', agora: agora() }));
  r = ok(onda(m, [ped('j', [it('J1', 1)])], [car(1, 3, { ruas: ['J'] }), car(2, 3, { ruas: ['A'] })], { pendentes: ['v', 'j'] }));
  assert.deepStrictEqual(resumo(r), ['2:v', '1:j']);
  /* o de volumosos não leva o que volta: o comum leva, mesmo com número maior */
  m = montar('b5b');
  m.pos('A-01-01-01', 'X', 20); m.pos('J-01-01-01', 'J1', 20);
  const Lu = ok(m.s.criarLista({ pedidos: [ped('v', [it('X', 1)])], quem: 'ana', agora: agora() })).lista;
  ok(m.s.encerrar({ id: Lu.id, quem: 'ana', agora: agora() }));
  r = ok(onda(m, [ped('j', [it('J1', 1)])], [car(1, 3, { volumosos: true }), car(2, 3)], { pendentes: ['v', 'j'] }));
  assert.deepStrictEqual(resumo(r).map((x) => x.split(':')[0] + ':' + x.split(':')[1].split(',').sort().join(',')), ['2:j,v']);
  /* nenhum aceita o que volta: o erro do primeiro (nada criado) */
  m = montar('b6');
  m.pos('A-01-01-01', 'X', 20); m.pos('J-01-01-01', 'J1', 20);
  const Lw = ok(m.s.criarLista({ pedidos: [ped('v', [it('X', 1)])], quem: 'ana', agora: agora() })).lista;
  ok(m.s.encerrar({ id: Lw.id, quem: 'ana', agora: agora() }));
  const antes6 = fs.readFileSync(m.arq, 'utf8');
  assert.deepStrictEqual(onda(m, [ped('j', [it('J1', 1)])], [car(1, 3, { ruas: ['J'] }), car(2, 3, { ruas: ['J'] })], { pendentes: ['v', 'j'] }),
    { ok: false, st: 409, erro: 'o que volta de listas encerradas (ou de quem mudou) tem produto que só está fora das ruas do carrinho 1 — use outro carrinho ou crie a lista sem carrinho' });
  assert.strictEqual(fs.readFileSync(m.arq, 'utf8'), antes6, 'nada gravado');
  /* nenhum da fila serve pros livres: o que serve (o 2, de todas as ruas) está em uso — espera, não vai fora do carrinho */
  ok(m.s.criarLista({ pedidos: [ped('z', [it('J1', 1)])], carrinho: { numero: 2, caixas: 1 }, quem: 'bia', agora: agora() }));
  assert.deepStrictEqual(onda(m, [ped('a', [it('X', 1)])], [car(1, 3, { ruas: ['J'] }), car(2, 3)]),
    { ok: false, vazio: true, esperam: 1, erro: 'o pedido da fila não serve pros carrinhos livres agora (pelas ruas, pela medida ou por ser volumoso) — espera o carrinho que serve, ou crie a lista sem carrinho' });
  /* nenhum aceita o que volta, mas há a lista fora do carrinho: ela leva o que volta, e os carrinhos que o recusaram fazem a lista
     deles com a fila (não esperam por ele) */
  m = montar('b6b');
  m.pos('A-01-01-01', 'X', 20); m.pos('J-01-01-01', 'J1', 20); m.pos('C-01-01-01', 'C1', 20);
  const Lz = ok(m.s.criarLista({ pedidos: [ped('v', [it('X', 1)])], quem: 'ana', agora: agora() })).lista;
  ok(m.s.encerrar({ id: Lz.id, quem: 'ana', agora: agora() }));
  r = ok(onda(m, [ped('j', [it('J1', 1)]), ped('c', [it('C1', 1)])], [car(1, 3, { ruas: ['J'] }), car(2, 3, { ruas: ['J'] })], { pendentes: ['v', 'j', 'c'] }));
  assert.deepStrictEqual([resumo(r), ids(r.fora), r.esperam, r.erro], [['1:j'], ['c', 'v'], 0, undefined]);

  /* (Codex #1210, 1º) o pedido que MUDOU depois da lista (1 → 2): a onda leva a diferença (antes: "já estão em outra lista"); a
     próxima onda não leva de novo */
  m = montar('b9');
  m.pos('A-01-01-01', 'A1', 20);
  ok(m.s.criarLista({ pedidos: [ped('m', [it('A1', 1)])], quem: 'bia', agora: agora() }));
  r = ok(onda(m, [ped('m', [it('A1', 2)])], [car(1, 2)]));
  assert.deepStrictEqual([resumo(r), r.listas[0].pedidos[0].mudou, r.listas[0].linhas.map((ln) => [ln.sku, ln.qtd])], [['1:m'], true, [['A1', 1]]]);
  assert.deepStrictEqual(onda(m, [ped('m', [it('A1', 2)])], [car(2, 2)]), { ok: false, vazio: true, erro: 'os pedidos da fila já estão em outra lista' });
  /* (nenhum carrinho livre levou o que volta: vai na lista fora do carrinho, como o que faltou das encerradas) */
  ok(m.s.criarLista({ pedidos: [ped('k', [it('A1', 1)])], carrinho: { numero: 3, caixas: 1 }, quem: 'bia', agora: agora() }));
  r = ok(onda(m, [ped('m', [it('A1', 3)]), ped('h', [it('A1', 1, dim(200, 50, 50))])], [car(3, 2, { medidas: [{ l: 10, a: 10, p: 10 }, { l: 10, a: 10, p: 10 }] })]));
  assert.deepStrictEqual([resumo(r), ids(r.fora), r.fora.linhas.map((ln) => [ln.sku, ln.qtd])], [[], ['h', 'm'], [['A1', 2]]]);
  /* (os que já estão numa lista vão só enquanto o que volta não foi levado) o V volta de uma encerrada E cresceu: o 1 leva o que
     volta; a diferença do V espera a próxima onda — não vai pro 2 (só J), que recusaria e pararia a onda no meio */
  m = montar('b9b');
  m.pos('A-01-01-01', 'X', 20); m.pos('J-01-01-01', 'J1', 20);
  const Lx = ok(m.s.criarLista({ pedidos: [ped('v', [it('X', 1)])], quem: 'ana', agora: agora() })).lista;
  ok(m.s.encerrar({ id: Lx.id, quem: 'ana', agora: agora() }));
  r = ok(onda(m, [ped('v', [it('X', 2)]), ped('j', [it('J1', 1)])], [car(1, 3, { ruas: ['A'] }), car(2, 3, { ruas: ['J'] })]));
  assert.deepStrictEqual([resumo(r), r.erro], [['1:v', '2:j'], undefined]);
  r = ok(onda(m, [ped('v', [it('X', 2)]), ped('j', [it('J1', 1)])], [car(3, 3, { ruas: ['A'] })]));
  assert.deepStrictEqual([resumo(r), r.listas[0].linhas.map((ln) => [ln.sku, ln.qtd])], [['3:v'], [['X', 1]]], 'a próxima onda leva a diferença');
  /* (Codex #1210, 2º) o que VOLTA se mede com a medida de hoje do produto: o de 50 cm não vai pro lugar de 10 — o 1 recusa, o 2 leva */
  m = montar('b9c');
  m.pos('A-01-01-01', 'G', 20);
  const Lg = ok(m.s.criarLista({ pedidos: [ped('g', [it('G', 1, dim(50, 50, 50))])], quem: 'ana', agora: agora() })).lista;
  ok(m.s.encerrar({ id: Lg.id, quem: 'ana', agora: agora() }));
  r = ok(onda(m, [ped('g', [it('G', 1, dim(50, 50, 50))])], [car(1, 1, { medidas: [{ l: 10, a: 10, p: 10 }] }), car(2, 1, { medidas: [{ l: 100, a: 100, p: 100 }] })]));
  assert.deepStrictEqual([resumo(r), r.listas[0].pedidos[0].sem_medida], [['2:g'], undefined]);
  /* (Codex #1210, 3º) a classe pela QUANTIDADE livre, com a regra da lista: o pedido de 2 com 1 na A e 10 na J não serve pro carrinho
     só da A — vai pro de volumosos (antes: comum, e esperava pra sempre) */
  m = montar('b10');
  m.pos('A-01-01-01', 'Y', 1); m.pos('J-01-01-01', 'Y', 10);
  r = ok(onda(m, [ped('y', [it('Y', 2)])], [car(1, 3, { ruas: ['A'] }), car(5, 3, { volumosos: true })]));
  assert.deepStrictEqual([resumo(r), r.volumosos], [['5:y'], [5]]);
  /* o reservado por outra lista não conta: com 2 na A e 1 dela reservado, o pedido de 2 não serve pro carrinho só da A */
  m = montar('b10b');
  m.pos('A-01-01-01', 'Y', 2); m.pos('J-01-01-01', 'Y', 10);
  ok(m.s.criarLista({ pedidos: [ped('x', [it('Y', 1)])], quem: 'bia', agora: agora() }));
  r = ok(onda(m, [ped('y', [it('Y', 2)])], [car(1, 3, { ruas: ['A'] }), car(5, 3, { volumosos: true })]));
  assert.deepStrictEqual(resumo(r), ['5:y']);
  /* o "não tem aqui" que ninguém recontou não conta; recontada, a posição volta a contar */
  m = montar('b10c');
  m.pos('A-01-01-01', 'Y', 1); m.pos('J-01-01-01', 'Y', 10);
  const Ly = ok(m.s.criarLista({ pedidos: [ped('x', [it('Y', 1)])], quem: 'bia', agora: agora() })).lista;
  ok(m.s.naoTem({ id: Ly.id, sku: 'Y', endereco: 'A-01-01-01', quem: 'bia', agora: agora() }));
  r = ok(onda(m, [ped('y', [it('Y', 1)])], [car(1, 3, { ruas: ['A'] }), car(5, 3, { volumosos: true })]));
  assert.deepStrictEqual(resumo(r), ['5:y'], 'a A marcada: não serve pro carrinho só da A');
  m.pos('A-01-01-01', 'Y', 1);
  r = ok(onda(m, [ped('w', [it('Y', 1)])], [car(1, 3, { ruas: ['A'] }), car(6, 3, { volumosos: true })]));
  assert.deepStrictEqual(resumo(r), ['1:w'], 'a A recontada: serve');
  /* a contagem que não diz quando cada posição foi contada: a onda não sai */
  m = montar('b10d', { estoque: (e) => Object.assign({}, e, { contagensDeVarios: () => ({ ok: false, erro: 'não consegui ler a contagem do galpão' }) }) });
  m.pos('A-01-01-01', 'A1', 20);
  assert.deepStrictEqual([onda(m, [ped('a', [it('A1', 1)])], [car(1, 3)]), fs.existsSync(m.arq)], [{ ok: false, erro: 'não consegui ler a contagem do galpão' }, false]);

  /* (Codex, revisão de 11/12 — "aproveitamento das ondas": "Um carrinho reservou a última peça disponível em uma rua. Havia saldo em
     outra rua e um segundo carrinho livre capaz de atendê-la, mas ele só foi usado no clique seguinte") a conta refeita depois de cada
     lista: o X tem 1 na A e 5 na J; o 1 (só A) leva o pedido 1 e a última da A — o 2 vai, no MESMO clique, pro de volumosos */
  const filaR = () => [ped('1', [it('X', 1)]), ped('2', [it('X', 1)])];
  const montarR = (nome, opc) => { const mm = montar(nome, opc); mm.pos('A-01-01-01', 'X', 1); mm.pos('J-01-01-01', 'X', 5); return mm; };
  m = montarR('b11');
  r = ok(onda(m, filaR(), [car(1, 2, { ruas: ['A'] }), car(5, 2, { volumosos: true })]));
  assert.deepStrictEqual([resumo(r), r.volumosos, r.fora, r.esperam], [['1:1', '5:2'], [5], null, 0], 'o 2 no de volumosos, no mesmo clique');
  /* sem o de volumosos no cadastro: o 2 não serve pra carrinho nenhum agora — fora do carrinho, no mesmo clique */
  m = montarR('b11b');
  r = ok(onda(m, filaR(), [car(1, 2, { ruas: ['A'] })]));
  assert.deepStrictEqual([resumo(r), ids(r.fora), r.esperam], [['1:1'], ['2'], 0]);
  /* o de volumosos ocupado: o 2 espera por ele (como o volumoso de sempre), não vai fora do carrinho */
  m = montarR('b11c');
  m.pos('C-01-01-01', 'C1', 5);
  ok(m.s.criarLista({ pedidos: [ped('x', [it('C1', 1)])], carrinho: { numero: 5, caixas: 1 }, quem: 'bia', agora: agora() }));
  r = ok(onda(m, filaR(), [car(1, 2, { ruas: ['A'] }), car(5, 2, { volumosos: true })]));
  assert.deepStrictEqual([resumo(r), r.fora, r.esperam], [['1:1'], null, 1]);
  /* depois da lista FORA DO CARRINHO também: o que volta (o V, o Z só na A) nenhum carrinho leva; a lista fora leva ele e o F (o Q só
     na D) — e o F tira o Y da J (a que tem menos); o Y1 servia pro 1 (só J) por aquela peça: vai, no mesmo clique, pro de volumosos (só C) */
  m = montar('b11d');
  m.pos('A-01-01-01', 'Z', 20); m.pos('D-01-01-01', 'Q', 20); m.pos('J-01-01-01', 'Y', 1); m.pos('C-01-01-01', 'Y', 5);
  const Lr = ok(m.s.criarLista({ pedidos: [ped('v', [it('Z', 1)])], quem: 'ana', agora: agora() })).lista;
  ok(m.s.encerrar({ id: Lr.id, quem: 'ana', agora: agora() }));
  r = ok(onda(m, [ped('f', [it('Q', 1), it('Y', 1)]), ped('y1', [it('Y', 1)])], [car(1, 2, { ruas: ['J'] }), car(5, 2, { ruas: ['C'], volumosos: true })], { pendentes: ['v', 'f', 'y1'] }));
  assert.deepStrictEqual([resumo(r), ids(r.fora).sort(), r.fora.linhas.find((ln) => ln.sku === 'Y').pegar.map((p) => p.endereco), r.esperam], [['5:y1'], ['f', 'v'], ['J-01-01-01'], 0]);
  /* as RUAS de cada pedido também são as de agora: depois do 1 (só A, 1 lugar) levar a última X da A, o X2 só tem o que pegar na J —
     o 2 (todas as ruas, 3 lugares), depois do Z (C) e do X2, leva o da J (nenhuma rua nova), não o da A */
  m = montarR('b11g');
  m.pos('C-01-01-01', 'Z', 5); m.pos('A-02-01-01', 'A2', 5); m.pos('J-02-01-01', 'J2', 5);
  r = ok(onda(m, [ped('p1', [it('X', 1)]), ped('pz', [it('Z', 1)]), ped('px2', [it('X', 1)]), ped('pa2', [it('A2', 1)]), ped('pj', [it('J2', 1)])], [car(1, 1, { ruas: ['A'] }), car(2, 3)]));
  assert.deepStrictEqual([r.listas.map((l) => l.carrinho.numero + ':' + ids(l).sort().join(',')), r.esperam], [['1:p1', '2:pj,px2,pz'], 1]);
  /* (Codex #1257) a conta refeita só PIORA a classe: o X acaba no de volumosos 5 (1 lugar) e sai da conta do pedido 2 (a linha dele sai
     sem posição) — o 2 ficaria "comum" (o Y na A), mas o comum 1 já passou: ele continua volumoso e vai no 6, como antes */
  m = montar('b11h');
  m.pos('J-01-01-01', 'X', 1); m.pos('A-01-01-01', 'Y', 5);
  r = ok(onda(m, [ped('1', [it('X', 1)]), ped('2', [it('X', 1), it('Y', 1)])], [car(1, 2, { ruas: ['A'] }), car(5, 1, { volumosos: true }), car(6, 2, { volumosos: true })]));
  assert.deepStrictEqual([resumo(r), r.volumosos, r.esperam], [['5:1', '6:2'], [5, 6], 0]);
  /* as listas que não se leem depois de uma lista da onda (e a planta que não lê ali): a de antes fica, e a resposta diz o erro */
  for (const [nome, quebrar, erro] of [
    ['b11e', 'ler', 'não consegui ler as listas de separação depois de criar uma lista da onda — as já criadas ficaram; crie a onda de novo pro resto'],
    ['b11f', 'planta', 'a planta do galpão não pôde ser lida — sem saber o que é área de defeito, a onda não sai; chame o suporte']]) {
    let quebrou = false;
    m = montarR(nome, { ehDefeito: () => { if (quebrou && quebrar === 'planta') throw new Error('planta'); return false; } });
    const rs = fs.readFileSync, rn = fs.renameSync, arq = m.arq;
    fs.renameSync = function (de, para) { const x = rn.apply(fs, arguments); if (para === arq) quebrou = true; return x; };
    fs.readFileSync = function (p) { if (quebrou && quebrar === 'ler' && p === arq) throw new Error('disco'); return rs.apply(fs, arguments); };
    try { r = ok(onda(m, filaR(), [car(1, 2, { ruas: ['A'] }), car(5, 2, { volumosos: true })])); } finally { fs.readFileSync = rs; fs.renameSync = rn; }
    assert.deepStrictEqual([resumo(r), r.esperam, r.erro], [['1:1'], 1, erro], nome);
    assert.deepStrictEqual(Object.values(JSON.parse(fs.readFileSync(arq, 'utf8')).listas).map((l) => l.carrinho && l.carrinho.numero), [1], nome + ': a lista de antes ficou gravada');
  }

  /* a contagem que não lê e a planta que não lê: a onda não sai, nada gravado */
  m = montar('b7', { estoque: (e) => Object.assign({}, e, { ondeEstao: () => ({ ok: false, erro: 'não consegui ler a contagem do galpão' }) }) });
  m.pos('A-01-01-01', 'A1', 20);
  assert.deepStrictEqual([onda(m, [ped('a', [it('A1', 1)])], [car(1, 3)]), fs.existsSync(m.arq)], [{ ok: false, erro: 'não consegui ler a contagem do galpão' }, false]);
  m = montar('b8', { ehDefeito: () => { throw new Error('planta'); } });
  m.pos('A-01-01-01', 'A1', 20);
  assert.deepStrictEqual([onda(m, [ped('a', [it('A1', 1)])], [car(1, 3)]), fs.existsSync(m.arq)],
    [{ ok: false, planta: true, erro: 'a planta do galpão não pôde ser lida — sem saber o que é área de defeito, a onda não sai; chame o suporte' }, false]);

  /* (Codex #1210, 1º) o pedido que MUDOU depois da lista (1 → 2 peças) entra na onda pela diferença; (2º) o que volta se mede
     pelas dimensões de hoje: a peça de 50 cm não vai pro lugar de 10 cm */
  m = montar('b-muda');
  m.pos('A-01-01-01', 'A1', 20);
  ok(m.s.criarLista({ pedidos: [ped('1', [it('A1', 1)])], quem: 'bia', agora: agora() }));
  r = ok(onda(m, [ped('1', [it('A1', 2, dim(50, 5, 5))])], [car(1, 1, { medidas: [{ l: 10, a: 10, p: 10 }] }), car(2, 1, { medidas: [{ l: 100, a: 100, p: 100 }] })]));
  assert.deepStrictEqual(resumo(r), ['2:1'], 'o pedido que mudou entra (a diferença) e a medida de hoje recusa o lugar de 10 cm');

  /* ═══ C — a rota ═══ */
  ok(CAR.salvar({ numero: 1, caixas: 2, quem: 'diego' }));
  ok(CAR.salvar({ numero: 2, caixas: 2, ruas: ['J'], ruasValidas: ['A', 'J'], quem: 'diego' }));
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const dir = path.join(tmp, 'c');
  let hoje = [], vizinha = null;
  const h = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: hoje }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }),
    erroDaPlanta: () => null, ehDefeito: () => false, agora, vizinha: () => vizinha });
  const pedir = async (rota, corpo) => { const res = {}; await h({ headers: { cookie: 'ana' }, corpo }, res, new URL('http://x/g' + rota), 'POST'); return res; };
  const eb = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  ok(eb.definir({ endereco: 'A-01-01-01', sku: 'A1', qtd: 5, quem: 'conta', agora: agora() }));
  ok(eb.definir({ endereco: 'J-01-01-01', sku: 'J1', qtd: 5, quem: 'conta', agora: agora() }));
  hoje = [ped('201', [it('A1', 1)]), ped('202', [it('J1', 1)]), ped('203', [it('A1', 1)])];
  /* a vizinha que não responde: nada criado */
  vizinha = { nome: 'GOOD' };
  r = await pedir('/separar-onda', {});
  assert.deepStrictEqual([r.st, r.corpo.erro], [409, 'não deu pra conferir os carrinhos em uso na GOOD (o WMS da GOOD não está no ar) — nada foi criado']);
  /* o carrinho 1 em uso na vizinha: só o 2 (o da J) */
  vizinha = { nome: 'GOOD', separacao: { carrinhosEmUso: () => ({ ok: true, em_uso: { 1: { quem: 'leo' } } }) } };
  r = await pedir('/separar-onda', {});
  assert.deepStrictEqual([r.st, r.corpo.listas.map((l) => [l.carrinho, l.pedidos, l.fora_do_carrinho, 'linhas' in l]), r.corpo.esperam, r.corpo.livres],
    [200, [[2, 1, false, false]], 2, 1], 'o cadastro, a vizinha, as listas leves: ' + JSON.stringify(r.corpo).slice(0, 200));
  /* desligado nas ⚙️ Configurações */
  ok(GC.salvar(GC.arquivo(dir), { carrinho: false }, 'diego'));
  r = await pedir('/separar-onda', {});
  assert.deepStrictEqual([r.st, r.corpo.desligado], [409, true]);
  /* a planta que não lê: nada */
  const h2 = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: hoje }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }),
    erroDaPlanta: () => 'sem planta', ehDefeito: () => false, agora, vizinha: () => null });
  const res2 = {}; await h2({ headers: { cookie: 'ana' }, corpo: {} }, res2, new URL('http://x/g/separar-onda'), 'POST');
  assert.deepStrictEqual([res2.st, res2.corpo.planta], [409, true]);

  /* ═══ D — a tela ═══ */
  const HTML = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'separar.html'), 'utf8');
  assert.ok(/<button type="button" data-acao="onda" id="btOnda" hidden>🌊 Criar a onda/.test(HTML), 'o botão (escondido até ter carrinho)');
  assert.ok(HTML.indexOf("$('btOnda').hidden = !carrinhosHoje.length;") > 0 && HTML.indexOf("else if (a === 'onda') criarOnda();") > 0, 'aparece com carrinho; o toque cria a onda');
  const ini = HTML.indexOf('const textoDaOnda = (r) => {'), fim = HTML.indexOf('async function criarOnda(){', ini);
  assert.ok(ini >= 0 && fim > ini, 'os marcadores do texto da onda existem e estão na ordem esperada');
  const textoDaOnda = new Function('return (() => {\n' + HTML.slice(ini, fim) + '\nreturn textoDaOnda;\n})();')();
  assert.strictEqual(textoDaOnda({ listas: [{ carrinho: 1, pedidos: 8 }, { carrinho: 5, pedidos: 1 }], volumosos: [5], fora: { pedidos: 2 }, esperam: 12 }),
    '🌊 Onda criada: 🛒 1 com 8 pedidos · 🛒 5 (volumosos) com 1 pedido · 2 pedidos não cabem em carrinho nenhum (pela medida ou pelas ruas): lista fora do carrinho · 12 pedidos esperam a próxima onda. Cada estoquista abre a lista do carrinho dele.');
  assert.strictEqual(textoDaOnda({ listas: [], volumosos: [], fora: { pedidos: 1 }, esperam: 1, erro: 'não gravou' }),
    '🌊 Onda criada: nenhum carrinho · 1 pedido não cabe em carrinho nenhum (pela medida ou pelas ruas): lista fora do carrinho · 1 pedido espera a próxima onda. Cada estoquista abre a lista do carrinho dele. Parou no meio: não gravou');
  const iniL = HTML.indexOf("  $('listaSub').textContent ="), fimL = HTML.indexOf("  /* (07/12) a fechada é só pra ver", iniL);
  assert.ok(iniL >= 0 && fimL > iniL, 'os marcadores do cabeçalho da lista existem');
  const els = {};
  const $ = (id) => els[id] || (els[id] = { textContent: '' });
  new Function('l', '$', 'quando', 'return (() => {\n' + HTML.slice(iniL, fimL) + '\n})();')({ pedidos: [{ id: '1', numero: '11' }], quem: 'ana', fora_do_carrinho: true }, $, () => 'hoje');
  assert.strictEqual($('listaSub').textContent, '1 pedido(s) fora do carrinho (não cabem em nenhum carrinho) · criada por ana');
  const iniU = HTML.indexOf('  const uma = (l) =>'), fimU = HTML.indexOf("  if (!listas.length) return '<div class=\"vazio\">", iniU);
  assert.ok(iniU >= 0 && fimU > iniU, 'os marcadores do cartão da lista existem');
  const uma = new Function('esc', 'quando', 'mktNome', 'ok', 'andamento', 'return (() => {\n' + HTML.slice(iniU, fimU) + '\nreturn uma;\n})();')((x) => String(x), () => 'hoje', () => 'Todos', () => false, () => '');
  assert.ok(uma({ id: 'z', pedidos: 2, produtos: 2, aberta: true, a_pegar: 2, fora_do_carrinho: true, quem: 'ana' }).indexOf('2 pedido(s) fora do carrinho (não cabem em nenhum) · ') > 0, 'o cartão da lista diz');

  _fim = true;
  console.log('ok — a onda: uma lista por carrinho livre, os pedidos das mesmas ruas juntos, o volumoso no de volumosos, o que não cabe em nenhum fora do carrinho, o que volta no primeiro que aceita, a rota e a tela');
})().catch((e) => { console.error(e); process.exit(1); });
