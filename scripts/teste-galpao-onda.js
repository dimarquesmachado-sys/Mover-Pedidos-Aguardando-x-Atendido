'use strict';
/* 09/12 — CADA PEDIDO NUM LUGAR DO 🛒 CARRINHO EM QUE ELE CABE (o 3º passo das ONDAS, 1ª parte — lib/galpao-onda, docs/NORTE-WMS.md).
   O dono: "pegar as medidas de cada posição, cada caixa e informar isso dentro do sistema … Senão pode me orientar para eu colocar um
   produto muito grande num local que não vai caber". Prova, com as peças de produção (arquivos temporários):
     A  a regra (lib/galpao-onda): a medida em cm (só a unidade 1); o tamanho do pedido (o maior de cada lado entre as peças, o
        volume somado; produto sem medida ou quantidade quebrada: sem medida); cabe (virado como for preciso, e pelo volume; o lugar
        sem medida aceita tudo); distribuir — do maior pedido pro menor, cada um no menor lugar em que cabe; a fila na ordem dela; o
        que não coube fica (e o carrinho cheio não é "não coube"); os que voltam primeiro, e se não cabem juntos, nada; o sem
        medida por último, no maior lugar que sobrou (o lugar sem medida conta como o maior);
     B  a lista (lib/galpao-separacao › criarLista): o carrinho sem medida nenhuma, como antes (um por caixa, na ordem); com
        medida, a caixa de cada pedido é a do lugar em que cabe, os que não couberam ficam pra próxima (`nao_couberam`), o sem
        medida marcado; os que voltam que não cabem: 409, nada criado;
     C  a rota (/separar-criar) manda a medida de cada lugar do cadastro (lib/galpao-carrinhos) e o `dim` dos itens;
     D  a tela (separar.html): diz quantos não couberam e o pedido sem medida. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-onda-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const O = require('../lib/galpao-onda');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const CAR = require('../lib/galpao-carrinhos');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 9, 12, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const dim = (l, a, p, u) => ({ l, a, p, u: u === undefined ? 1 : u });
const it = (sku, qtd, d) => ({ sku, qtd, dim: d === undefined ? null : d });
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
const M = (l, a, p) => ({ l, a, p });

(async () => {
  /* ═══ A — a regra ═══ */
  assert.deepStrictEqual(O.emCm(dim(10.04, 5, 2)), { l: 10, a: 5, p: 2 }, 'uma casa decimal');
  for (const d of [dim(10, 5, 2, 0), dim(10, 5, 2, 2), dim(10, 5, 2, null), dim(0.04, 5, 2), dim('10', 5, 2), null, {}]) assert.strictEqual(O.emCm(d), null, JSON.stringify(d));
  /* o tamanho: o maior de cada lado entre as peças (cada peça com os lados do maior pro menor), o volume somado */
  assert.deepStrictEqual(O.tamanhoDoPedido([it('A', 2, dim(10, 30, 5)), it('B', 1, dim(20, 4, 25))]), { lados: [300, 200, 50], volume: (2 * 1500 + 2000) * 1000 }, 'em mm e mm³');
  for (const its of [[it('A', 1, dim(10, 10, 10)), it('B', 1, null)], [it('A', 1.5, dim(10, 10, 10))], [it('A', 1, dim(10, 10, 10, 0))], [], [it('A', 0, dim(1, 1, 1))]])
    assert.deepStrictEqual(O.tamanhoDoPedido(its), { sem_medida: true }, JSON.stringify(its));
  assert.deepStrictEqual(O.tamanhoDoPedido([it('A', 0, null), it('B', 1, dim(1, 2, 3))]), { lados: [30, 20, 10], volume: 6000 }, 'a linha sem quantidade não conta');
  const lug = O.tamanhoDoLugar(M(40, 30, 20));
  assert.deepStrictEqual([lug, O.tamanhoDoLugar(null), O.tamanhoDoLugar(M(40, 0, 20)), O.tamanhoDoLugar(M(40, 0.04, 20))], [{ lados: [400, 300, 200], volume: 24000000 }, null, null, null]);
  /* cabe: virado (35 × 15 × 25 entra em 40 × 30 × 20), pelo volume, e o lugar sem medida aceita tudo */
  const T = (its) => O.tamanhoDoPedido(its);
  assert.strictEqual(O.cabe(T([it('A', 1, dim(15, 35, 25))]), lug), true, 'virado, cabe');
  assert.strictEqual(O.cabe(T([it('A', 1, dim(41, 1, 1))]), lug), false, 'o lado maior que o do lugar');
  assert.strictEqual(O.cabe(T([it('A', 1, dim(25, 25, 25))]), lug), false, 'o lado do meio maior');
  assert.strictEqual(O.cabe(T([it('A', 1, dim(21, 21, 21))]), lug), false, 'o menor lado maior');
  assert.strictEqual(O.cabe(T([it('A', 25, dim(10, 10, 10))]), lug), false, 'cada peça cabe, mas o volume não');
  assert.strictEqual(O.cabe(T([it('A', 24, dim(10, 10, 10))]), lug), true, 'o volume no limite');
  assert.strictEqual(O.cabe(T([it('A', 1, dim(400, 400, 400))]), null), true, 'o lugar sem medida');
  /* (Codex #1208) o que cabe certinho, virado, com casa decimal: a conta em mm inteiros não erra no último dígito */
  assert.strictEqual(O.cabe(T([it('A', 1, dim(25.2, 35.3, 15.1))]), O.tamanhoDoLugar(M(15.1, 25.2, 35.3))), true, 'certinho, virado');
  assert.deepStrictEqual(O.distribuir({ voltam: [], fila: [{ id: 'x', itens: [it('A', 1, dim(25.2, 35.3, 15.1))] }], medidas: [M(15.1, 25.2, 35.3)] }).entram, ['x']);
  assert.strictEqual(O.cabe(T([it('A', 1, dim(7.4, 3.5, 11))]), O.tamanhoDoLugar(M(11, 7.4, 3.5))), true, 'certinho (o volume em cm quebrado passaria do lugar no último dígito)');
  assert.strictEqual(O.cabe(T([it('A', 1, dim(25.3, 35.3, 15.1))]), O.tamanhoDoLugar(M(15.1, 25.2, 35.3))), false, '1 mm a mais não cabe');
  /* distribuir: o maior no maior; a fila na ordem; o que não coube fica; o carrinho cheio pára (sem "não coube") */
  const P = (id, l, a, p, q) => ({ id, itens: [it('X' + id, q || 1, dim(l, a, p))] });
  const LUG = [M(20, 20, 20), M(60, 40, 40), M(30, 30, 30)];   /* lugar 01 pequeno, 02 grande, 03 médio */
  let r = O.distribuir({ voltam: [], fila: [P('a', 10, 10, 10), P('b', 50, 30, 30), P('c', 25, 25, 25), P('d', 5, 5, 5), P('e', 5, 5, 5)], medidas: LUG });
  assert.deepStrictEqual([r.ok, r.entram, [...r.lugar].map(([id, i]) => id + ':' + (i + 1)).sort(), r.nao_couberam, r.sem_medida], [true, ['a', 'b', 'c'], ['a:1', 'b:2', 'c:3'], [], []], 'cada um no menor em que cabe; cheio: o resto fica sem ser "não coube"');
  r = O.distribuir({ voltam: [], fila: [P('a', 70, 1, 1), P('b', 25, 25, 25), P('c', 25, 25, 25), P('d', 10, 10, 10)], medidas: LUG });
  assert.deepStrictEqual([r.entram, [...r.lugar].map(([id, i]) => id + ':' + (i + 1)).sort(), r.nao_couberam], [['b', 'c', 'd'], ['b:3', 'c:2', 'd:1'], ['a']], 'o grande demais não coube; os outros: o maior no maior');
  r = O.distribuir({ voltam: [], fila: [P('a', 25, 25, 25), P('b', 25, 25, 25), P('c', 25, 25, 25)], medidas: LUG });
  assert.deepStrictEqual([r.entram, r.nao_couberam], [['a', 'b'], ['c']], 'o terceiro médio não cabe no pequeno (com lugar livre: "não coube")');
  /* o maior pedido escolhe primeiro (a ordem da fila não rouba o grande do grande) */
  r = O.distribuir({ voltam: [], fila: [P('a', 28, 28, 28), P('b', 50, 30, 30)], medidas: [M(60, 40, 40), M(30, 30, 30)] });
  assert.deepStrictEqual([...r.lugar].map(([id, i]) => id + ':' + (i + 1)).sort(), ['a:2', 'b:1']);
  /* os que voltam primeiro; não cabendo juntos, nada */
  r = O.distribuir({ voltam: [P('v', 50, 30, 30)], fila: [P('a', 50, 30, 30), P('b', 10, 10, 10)], medidas: LUG });
  assert.deepStrictEqual([r.entram, r.nao_couberam, r.lugar.get('v')], [['b'], ['a'], 1], 'o que volta fica com o grande');
  assert.deepStrictEqual(O.distribuir({ voltam: [P('v', 50, 30, 30), P('w', 50, 30, 30)], fila: [], medidas: LUG }), { ok: false, voltam: true });
  assert.deepStrictEqual(O.distribuir({ voltam: [P('v', 1, 1, 1), P('w', 1, 1, 1)], fila: [], medidas: [M(9, 9, 9)] }), { ok: false, voltam: true }, 'mais dos que voltam que lugares');
  /* o sem medida: por último, no maior lugar que sobrou (o lugar sem medida conta como o maior), marcado — não tira o lugar do grande */
  r = O.distribuir({ voltam: [], fila: [{ id: 's', itens: [it('S', 1, null)] }, P('b', 50, 30, 30)], medidas: LUG });
  assert.deepStrictEqual([[...r.lugar].map(([id, i]) => id + ':' + (i + 1)).sort(), r.sem_medida, r.nao_couberam], [['b:2', 's:3'], ['s'], []]);
  r = O.distribuir({ voltam: [], fila: [P('a', 10, 10, 10), { id: 's', itens: [it('S', 1, null)] }], medidas: LUG });
  assert.deepStrictEqual([[...r.lugar].map(([id, i]) => id + ':' + (i + 1)).sort(), r.sem_medida], [['a:1', 's:2'], ['s']]);
  r = O.distribuir({ voltam: [], fila: [{ id: 's', itens: [it('S', 1, null)] }, P('a', 50, 30, 30)], medidas: [M(60, 40, 40), null, M(30, 30, 30)] });
  assert.deepStrictEqual([...r.lugar].map(([id, i]) => id + ':' + (i + 1)).sort(), ['a:1', 's:2'], 'o lugar sem medida é o do sem medida');
  r = O.distribuir({ voltam: [], fila: [P('a', 70, 70, 70)], medidas: [M(10, 10, 10), null] });
  assert.deepStrictEqual([...r.lugar].map(([id, i]) => id + ':' + (i + 1)), ['a:2'], 'o lugar sem medida aceita o que não cabe nos medidos');
  /* quem volta sem levar nada nesta lista (o tamanho NADA) não ocupa espaço — e não é "sem medida" */
  r = O.distribuir({ voltam: [{ id: 'v', tamanho: O.NADA }], fila: [P('a', 20, 20, 20)], medidas: [M(20, 20, 20), M(1, 1, 1)] });
  assert.deepStrictEqual([r.lugar.get('v'), r.lugar.get('a'), r.sem_medida], [1, 0, []]);
  /* 01/01/2027 (auditoria do GPT, GO1) — os dois na mesma volta: o 101 (24×24×9) cabe nas duas caixas, o 102 (48×8×6) só na 1ª. Antes o 101
     pegava a 1ª e o 102 ficava pra próxima lista, com a 2ª vazia */
  { const lugs = (x) => [...x.lugar].map(([id, i]) => id + ':' + (i + 1)).sort(), DUAS = [M(50, 25, 10), M(30, 30, 20)];
    for (const fila of [[P('101', 24, 24, 9), P('102', 48, 8, 6)], [P('102', 48, 8, 6), P('101', 24, 24, 9)]]) {
      r = O.distribuir({ voltam: [], fila, medidas: DUAS });
      assert.deepStrictEqual([r.entram, r.nao_couberam, lugs(r)], [fila.map((p) => p.id), [], ['101:2', '102:1']], 'GO1 — os dois, em qualquer ordem da fila'); }
    assert.deepStrictEqual(lugs(O.distribuir({ voltam: [], fila: [P('101', 24, 24, 9)], medidas: DUAS })), ['101:1'], 'sozinho, a escolha de sempre (o menor em que cabe)');
    /* quem volta também muda de lugar pra caber o da fila (ninguém bipou nada: a lista está nascendo) — e nunca sai dela */
    r = O.distribuir({ voltam: [P('101', 24, 24, 9)], fila: [P('102', 48, 8, 6)], medidas: DUAS });
    assert.deepStrictEqual([r.ok, r.entram, lugs(r)], [true, ['102'], ['101:2', '102:1']]);
    /* em cadeia: c só cabe na 1ª, que é do b, que cabe na 2ª, que é do a, que cabe na 3ª */
    r = O.distribuir({ voltam: [], fila: [P('a', 30, 20, 12), P('b', 40, 18, 9), P('c', 60, 5, 5)], medidas: [M(60, 20, 10), M(42, 22, 15), M(32, 32, 32)] });
    assert.deepStrictEqual([r.entram, r.nao_couberam, lugs(r)], [['a', 'b', 'c'], [], ['a:3', 'b:2', 'c:1']], 'GO1 — em cadeia');
    /* contra a força bruta, em 400 carrinhos sorteados (o sorteio é fixo): entra quem dá pra pôr junto, na ordem da fila, e ninguém em lugar em que não cabe */
    let sem = 7; const rnd = (x) => { sem = (sem * 1103515245 + 12345) % 2147483648; return 1 + Math.floor((sem / 2147483648) * x); };
    let mudou = 0;
    for (let v = 0; v < 400; v++) {
      const lg = Array.from({ length: 2 + (v % 3) }, () => M(rnd(60), rnd(40), rnd(30))), fl = Array.from({ length: 5 }, (_, i) => P('p' + i, rnd(50), rnd(30), rnd(20)));
      const ser = (p, i) => O.cabe(O.tamanhoDoPedido(p.itens), O.tamanhoDoLugar(lg[i]));
      const da = (ps, usados) => !ps.length || lg.some((_, i) => !usados.has(i) && ser(ps[0], i) && da(ps.slice(1), new Set([...usados, i])));
      const entram = [], nao = [];
      for (const p of fl) { if (entram.length >= lg.length) break; if (da(entram.concat([p]), new Set())) entram.push(p); else nao.push(p); }
      const x = O.distribuir({ voltam: [], fila: fl, medidas: lg });
      assert.deepStrictEqual([x.entram, x.nao_couberam], [entram.map((p) => p.id), nao.map((p) => p.id)], 'sorteio ' + v);
      assert.ok(entram.every((p) => ser(p, x.lugar.get(p.id))) && new Set(x.lugar.values()).size === entram.length, 'sorteio ' + v + ': cada um no seu, e cabe');
      if (entram.length > 1) mudou++; }
    assert.ok(mudou > 100, 'o sorteio tem casos de mais de um pedido (' + mudou + ')'); }
  /* empate: o lugar de número menor */
  r = O.distribuir({ voltam: [], fila: [P('a', 5, 5, 5)], medidas: [M(30, 30, 30), M(20, 20, 20), M(20, 20, 20)] });
  assert.deepStrictEqual(r.lugar.get('a'), 1);

  /* ═══ B — a lista ═══ */
  const arqS = path.join(tmp, 'a', 'galpao-separacao.json');
  const e = GE.criar({ arquivo: path.join(tmp, 'a', 'galpao-estoque.json') }), s = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false });
  ok(e.definir({ endereco: 'A-01-01-01', sku: 'P', qtd: 50, quem: 'conta', agora: agora() }));
  ok(e.definir({ endereco: 'A-01-01-02', sku: 'G', qtd: 50, quem: 'conta', agora: agora() }));
  const PEQ = dim(10, 10, 10), GRD = dim(50, 30, 30);
  const fila = [ped('1', [it('P', 1, PEQ)]), ped('2', [it('G', 1, GRD)]), ped('3', [it('G', 1, GRD)]), ped('4', [it('P', 2, PEQ)]), ped('5', [it('P', 1, null)])];
  const caixas = (l) => l.pedidos.map((p) => p.id + ':' + (p.caixa || '-') + (p.sem_medida ? '?' : ''));
  /* sem medida nenhuma no carrinho: como antes */
  let L = ok(s.criarLista({ pedidos: fila, carrinho: { numero: 1, caixas: 3 }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L), L.nao_couberam], [['1:CAR-1-01', '2:CAR-1-02', '3:CAR-1-03'], undefined], 'sem medida: um por caixa, na ordem');
  ok(s.cancelar({ id: L.id, quem: 'ana', agora: agora() }));
  /* com medida: o grande no lugar grande, o que não coube fica pra próxima, o sem medida marcado */
  const med = [M(20, 20, 20), M(60, 40, 40), M(15, 15, 15), M(30, 30, 30)];
  L = ok(s.criarLista({ pedidos: fila, carrinho: { numero: 1, caixas: 4, medidas: med }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L), L.nao_couberam], [['1:CAR-1-01', '2:CAR-1-02', '4:CAR-1-03', '5:CAR-1-04?'], 1], 'o 3 (grande) não coube: o único lugar grande é do 2; o 4 no menor em que cabe; o sem medida no maior que sobrou');
  assert.deepStrictEqual(L.linhas.map((ln) => ln.sku + '×' + ln.qtd).sort(), ['G×1', 'P×4'], 'só os produtos dos que entraram');
  /* nenhum da fila cabe (o carrinho de lugares pequenos e só os grandes na fila): não é "já estão em outra lista" — nada criado */
  { const antesN = fs.readFileSync(arqS, 'utf8');
    r = s.criarLista({ pedidos: [fila[2]], carrinho: { numero: 2, caixas: 2, medidas: [M(20, 20, 20), M(20, 20, 20)] }, quem: 'ana', agora: agora() });
    assert.deepStrictEqual(r, { ok: false, vazio: true, nao_couberam: 1, erro: 'o pedido da fila não coube nos lugares do carrinho 2, pela medida — escolha outro carrinho ou crie a lista sem carrinho' });
    r = s.criarLista({ pedidos: [fila[2], ped('9', [it('G', 1, GRD)])], carrinho: { numero: 2, caixas: 2, medidas: [M(20, 20, 20), M(20, 20, 20)] }, quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.nao_couberam, r.erro], [2, 'nenhum dos 2 pedidos da fila coube nos lugares do carrinho 2, pela medida — escolha outro carrinho ou crie a lista sem carrinho']);
    assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antesN, 'nada gravado'); }
  /* o 3 fica pra próxima: entra no carrinho 2 */
  const L2 = ok(s.criarLista({ pedidos: fila, carrinho: { numero: 2, caixas: 2, medidas: [M(60, 40, 40), null] }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L2), L2.nao_couberam], [['3:CAR-2-01'], undefined]);
  /* os que VOLTAM (o que faltou de uma encerrada) que não cabem juntos: 409, nada criado */
  ok(s.cancelar({ id: L2.id, quem: 'ana', agora: agora() }));
  ok(s.encerrar({ id: L.id, quem: 'ana', agora: agora() }));
  const antes = fs.readFileSync(arqS, 'utf8');
  r = s.criarLista({ pedidos: fila, pendentes: fila.map((p) => p.id), carrinho: { numero: 3, caixas: 4, medidas: [M(20, 20, 20), M(20, 20, 20), M(20, 20, 20), M(20, 20, 20)] }, quem: 'ana', agora: agora() });
  assert.deepStrictEqual(r, { ok: false, st: 409, erro: 'os 4 pedidos que voltam de listas encerradas (ou que mudaram) não cabem juntos nos lugares do carrinho 3, pela medida — crie a lista sem carrinho ou com outro' });
  assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antes, 'nada gravado');
  /* com lugar pra eles: os que voltam ficam com os lugares deles, e o da fila (o 3) entra se couber */
  L = ok(s.criarLista({ pedidos: fila, pendentes: fila.map((p) => p.id), carrinho: { numero: 3, caixas: 5, medidas: [M(60, 40, 40), M(60, 40, 40), M(20, 20, 20), M(20, 20, 20), M(20, 20, 20)] }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L).sort(), L.nao_couberam], [['1:CAR-3-04', '2:CAR-3-01', '3:CAR-3-02', '4:CAR-3-03', '5:CAR-3-05?'], undefined], 'os grandes nos grandes (o que volta, o 2, antes do 3 da fila)');

  /* (Codex #1208) o pedido que VOLTA mede só o que a lista leva dele: 8 cubos de 10 cm numa lista; o pedido sobe pra 9 → a diferença
     (1 cubo) cabe no lugar de 10 cm, e a lista sai (não o pedido inteiro, que não caberia) */
  ok(s.cancelar({ id: L.id, quem: 'ana', agora: agora() }));
  ok(s.criarLista({ pedidos: [ped('90', [it('P', 8, PEQ)])], quem: 'ana', agora: agora() }));
  const Lm = ok(s.criarLista({ pedidos: [ped('90', [it('P', 9, PEQ)])], pendentes: ['90'], carrinho: { numero: 4, caixas: 1, medidas: [M(10, 10, 10)] }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(Lm), Lm.linhas.map((ln) => ln.sku + '×' + ln.qtd)], [['90:CAR-4-01'], ['P×1']], 'só a diferença mede');
  /* (Codex #1208, 2º) o que VOLTA se mede pelo que ESTA lista leva dele, não pelo pedido inteiro */
  { const arq2 = path.join(tmp, 'v', 'galpao-separacao.json');
    const e2 = GE.criar({ arquivo: path.join(tmp, 'v', 'galpao-estoque.json') }), s2 = GS.criar({ arquivo: arq2, estoque: e2, ehDefeito: () => false });
    ok(e2.definir({ endereco: 'A-02-01-01', sku: 'U', qtd: 50, quem: 'conta', agora: agora() }));
    const UM = dim(10, 10, 10), LUG10 = [M(10, 10, 10)];
    /* o pedido que MUDOU: a lista levou 8, ele passou a 9 — a próxima leva 1 (cabe no lugar de 10 × 10 × 10) */
    const p8 = ped('m1', [it('U', 8, UM)]), p9 = ped('m1', [it('U', 9, UM)]);
    ok(s2.criarLista({ pedidos: [p8], carrinho: { numero: 1, caixas: 1, medidas: [M(30, 30, 30)] }, quem: 'ana', agora: agora() }));
    let L3 = ok(s2.criarLista({ pedidos: [p9], carrinho: { numero: 2, caixas: 1, medidas: LUG10 }, quem: 'ana', agora: agora() }), 'a diferença (1) cabe').lista;
    assert.deepStrictEqual([caixas(L3), L3.linhas.map((ln) => ln.sku + '×' + ln.qtd)], [['m1:CAR-2-01'], ['U×1']]);
    /* o que FALTOU de uma encerrada: 3 no pedido, 2 já na caixa — a próxima leva 1 */
    const p3 = ped('s1', [it('U', 3, UM)]);
    const L4 = ok(s2.criarLista({ pedidos: [p3], carrinho: { numero: 3, caixas: 1, medidas: [M(30, 30, 30)] }, quem: 'ana', agora: agora() })).lista;
    ok(s2.bipar({ id: L4.id, endereco: 'A-02-01-01', sku: 'U', qtd: 2, envio: 'bip-onda-0001', quem: 'ana', agora: agora() }));
    ok(s2.colocar({ id: L4.id, sku: 'U', caixa: 'CAR-3-01', envio: 'col-onda-0001', quem: 'ana', agora: agora() }));
    ok(s2.encerrar({ id: L4.id, quem: 'ana', agora: agora() }));
    L3 = ok(s2.criarLista({ pedidos: [p3], pendentes: ['s1'], carrinho: { numero: 4, caixas: 1, medidas: LUG10 }, quem: 'ana', agora: agora() }), 'o que faltou (1) cabe').lista;
    assert.deepStrictEqual([caixas(L3), L3.linhas.map((ln) => ln.sku + '×' + ln.qtd)], [['s1:CAR-4-01'], ['U×1']]); }

  /* ═══ C — a rota ═══ */
  ok(CAR.salvar({ numero: 1, caixas: 2, medidas: [M(20, 20, 20), M(60, 40, 40)], quem: 'diego' }));
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const dir = path.join(tmp, 'c');
  let hoje = [];
  const h = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: hoje }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }),
    erroDaPlanta: () => null, ehDefeito: () => false, agora, vizinha: () => null });
  const pedir = async (method, rota, corpo) => { const res = {}; await h({ headers: { cookie: 'ana' }, corpo }, res, new URL('http://x/g' + rota), method); return res; };
  const eb = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  ok(eb.definir({ endereco: 'A-01-01-01', sku: 'G', qtd: 20, quem: 'conta', agora: agora() }));
  hoje = [ped('201', [it('G', 1, GRD)]), ped('202', [it('G', 1, GRD)])];
  r = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.deepStrictEqual([r.st, caixas(r.corpo.lista), r.corpo.lista.nao_couberam], [200, ['201:CAR-1-02'], 1], 'a rota manda a medida dos lugares do cadastro e o `dim` dos itens: ' + JSON.stringify(r.corpo).slice(0, 200));

  /* os itens do pedido guardado levam a medida (lib/checkout/separacao: o simples e o componente do kit) até a lista */
  { const SP = require('../lib/checkout/separacao');
    const snap = { numero: '77', marketplace: 'ml', itens: [{ sku: 'S1', qtd: 1, dim: dim(1, 2, 3) }, { sku: 'K', qtd: 1, tipo: 'kit', componentes: [{ sku: 'C1', qtd: 2, dim: dim(4, 5, 6) }, { sku: 'C2', qtd: 1 }] }] };
    assert.deepStrictEqual(SP.itensDoPedido(snap).map((x) => [x.sku, x.dim]), [['S1', dim(1, 2, 3)], ['C1', dim(4, 5, 6)], ['C2', null]]);
    const base = { CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conf', manifest: () => ({ 77: { tem_etiqueta: true } }), readJson: (p, padrao) => (/pedido\.json$/.test(p) ? snap : padrao), locCache: () => ({}) };
    const r2 = SP.criarSeparacao(base).montarSeparacaoPorPedido(null);
    assert.deepStrictEqual(r2.pedidos[0].itens.map((x) => [x.sku, x.dim]), [['S1', dim(1, 2, 3)], ['C1', dim(4, 5, 6)], ['C2', null]], 'a separação de hoje manda a medida de cada item'); }

  /* ═══ D — a tela ═══ */
  const HTML = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'separar.html'), 'utf8');
  const ini = HTML.indexOf("  $('listaSub').textContent ="), fim = HTML.indexOf("  /* (07/12) a fechada é só pra ver", ini);
  assert.ok(ini >= 0 && fim > ini, 'os marcadores do cabeçalho da lista existem e estão na ordem esperada');
  const els = {};
  const $ = (id) => els[id] || (els[id] = { textContent: '' });
  const pintar = new Function('l', '$', 'quando', 'return (() => {\n' + HTML.slice(ini, fim) + '\n})();');
  pintar({ pedidos: [{ id: '5', numero: '55', caixa: 'CAR-1-04', sem_medida: true }, { id: '1', numero: '11', caixa: 'CAR-1-03' }, { id: '7', numero: '77', caixa: 'CAR-1-10' }], carrinho: { numero: 1, caixas: 10 }, quem: 'ana', nao_couberam: 2 }, $, () => 'hoje');
  assert.strictEqual($('listaSub').textContent, '3 pedido(s) no 🛒 carrinho 1 · criada por ana · 2 pedidos não couberam nos lugares do carrinho (ficam pra próxima lista)');
  assert.strictEqual($('listaPedidos').textContent, 'Caixas do 🛒 carrinho 1 (3 pedidos): 03 → 11 · 04 → 55 (sem medida: confira se cabe) · 10 → 77', 'na ordem das caixas');
  pintar({ pedidos: [{ id: '1', numero: '11', caixa: 'CAR-1-01' }], carrinho: { numero: 1, caixas: 4 }, quem: 'ana', nao_couberam: 1 }, $, () => 'hoje');
  assert.strictEqual($('listaSub').textContent, '1 pedido(s) no 🛒 carrinho 1 · criada por ana · 1 pedido não coube nos lugares do carrinho (fica pra próxima lista)');
  pintar({ pedidos: [{ id: '1', numero: '11', caixa: 'CAR-1-01' }], carrinho: { numero: 1, caixas: 4 }, quem: 'ana' }, $, () => 'hoje');
  assert.strictEqual($('listaSub').textContent, '1 pedido(s) no 🛒 carrinho 1 · criada por ana', 'sem "não coube"');

  _fim = true;
  console.log('ok — a onda, 1ª parte: cada pedido num lugar do carrinho em que cabe (virado, pelo volume; o maior no maior; o que não coube fica; os que voltam primeiro; o sem medida no maior lugar), a lista, a rota e a tela');
})().catch((e) => { console.error(e); process.exit(1); });
