'use strict';
/* 08/12 — PÔR NA CAIXA DO 🛒 CARRINHO (passo 7c do WMS — docs/NORTE-WMS.md). O dono escolheu (08/12): o estoquista bipa a caixa
   DEPOIS do produto, e a caixa errada é recusada. Prova, com as peças de produção (arquivos temporários):
     A  a peça (lib/galpao-separacao › colocar): as caixas de cada produto na lista (a caixa, o número, quanto ainda vai pra ela) e
        o que foi pego e espera caixa; a quantidade que vai é a que o pedido ainda leva (até o que está na mão); a caixa errada —
        que não é de caixa, de outro carrinho, sem pedido, do pedido que não leva (mais) o produto — é recusada e nada é posto;
        o bipe lido sem o zero; a repetição; a lista com carrinho só fecha com tudo posto; o que voltou de uma encerrada já foi,
        em parte, pra caixa de lá (conta); a lista sem carrinho; o arquivo que não lê e o que não grava
        (Codex, revisão de 11/12 — item 3) vai até o que a tela mostrou pra caixa bipada (`mostrou`): outra pessoa pegou mais da
        mesma linha depois — o resto fica esperando caixa; a tela mostrava mais ou nada — nada é posto
     B  a rota (lib/checkout/rotas-galpao-separacao › /separar-colocar) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-car-colocar-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 8, 14, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
let n = 0;
const env = () => 'col-teste-' + String(++n).padStart(4, '0');

(async () => {
  /* ═══ A — a peça ═══ */
  const arqS = path.join(tmp, 'a', 'galpao-separacao.json');
  const e = GE.criar({ arquivo: path.join(tmp, 'a', 'galpao-estoque.json') }), s = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false });
  ok(e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 20, quem: 'conta', agora: agora() }));
  ok(e.definir({ endereco: 'A-01-01-02', sku: 'P2', qtd: 20, quem: 'conta', agora: agora() }));
  const L = ok(s.criarLista({ pedidos: [ped('101', [{ sku: 'P1', qtd: 2 }]), ped('102', [{ sku: 'P1', qtd: 1 }, { sku: 'P2', qtd: 1 }]), ped('103', [{ sku: 'P2', qtd: 2 }])],
    carrinho: { numero: 1, caixas: 3 }, quem: 'ana', agora: agora() })).lista;
  const linha = (l, sku) => l.linhas.find((x) => x.sku === sku);
  const pos = (o) => s.colocar(Object.assign({ id: L.id, envio: env(), quem: 'ana', agora: agora() }, o));
  assert.deepStrictEqual([linha(L, 'P1').caixas, linha(L, 'P1').a_colocar, linha(L, 'P2').caixas, L.a_colocar],
    [[{ caixa: 'CAR-1-01', numero: 'N101', falta: 2 }, { caixa: 'CAR-1-02', numero: 'N102', falta: 1 }], 0, [{ caixa: 'CAR-1-02', numero: 'N102', falta: 1 }, { caixa: 'CAR-1-03', numero: 'N103', falta: 2 }], 0],
    'cada produto com as caixas dos pedidos que o levam');
  assert.ok(!('por_pedido' in linha(L, 'P1')) && !('colocados' in linha(L, 'P1')), 'o resumo não leva o que é de dentro');
  assert.deepStrictEqual(pos({ sku: 'P1', caixa: 'CAR-1-01' }), { ok: false, st: 409, erro: 'nada de P1 separado esperando caixa', lista: s.ver({ id: L.id }).lista }, 'nada pego: nada a pôr');
  /* pegou 3 de P1: espera caixa (a lista não fecha) */
  let r = ok(s.bipar({ id: L.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 3, envio: 'bip-col-0001', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([linha(r.lista, 'P1').a_colocar, r.lista.a_colocar, r.lista.estado], [3, 3, 'aberta']);
  /* o que é recusado — e nada é posto */
  const antes = fs.readFileSync(arqS, 'utf8');
  for (const [o, st, erro] of [
    [{ envio: 'x' }, 400, 'envio inválido'], [{ id: 'nao-existe' }, 404, 'essa lista de separação não existe (ou já saiu do arquivo)'],
    [{ sku: 'P9', caixa: 'CAR-1-01' }, 400, 'esse produto não está nesta lista'],
    [{ sku: 'P1', caixa: 'A-01-01-01' }, 400, 'isso não é a etiqueta de uma caixa do carrinho (ex.: CAR-1-01) — nada foi posto'],
    [{ sku: 'P1', caixa: '7891234567895' }, 400, 'isso não é a etiqueta de uma caixa do carrinho (ex.: CAR-1-01) — nada foi posto'],
    [{ sku: 'P1', caixa: 'CAR-2-01' }, 400, 'a caixa CAR-2-01 é do carrinho 2 — esta lista é do carrinho 1 (nada foi posto)'],
    [{ sku: 'P1', caixa: 'CAR-1-05' }, 400, 'a caixa 05 não tem pedido nesta lista (nada foi posto)'],
    [{ sku: 'P1', caixa: 'CAR-1-03' }, 400, 'a caixa 03 é do pedido N103, que não leva P1 — confira a caixa (nada foi posto)']]) {
    const x = pos(o);
    assert.deepStrictEqual([x.ok, x.st, x.erro], [false, st, erro], JSON.stringify(o));
  }
  assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antes, 'nada gravado');
  /* a certa: vai o que o pedido leva (2), lida sem o zero e em minúscula; a repetição responde o de antes */
  const e1 = env();
  r = ok(pos({ sku: 'P1', caixa: ' car-1-1 ', envio: e1 }));
  assert.deepStrictEqual([r.colocou, linha(r.lista, 'P1').a_colocar, linha(r.lista, 'P1').caixas.map((c) => c.falta), 'repetido' in r], [{ caixa: 'CAR-1-01', pedido: '101', numero: 'N101', qtd: 2 }, 1, [0, 1], false]);
  assert.ok(!('colocados' in linha(r.lista, 'P1')), 'os envios do pôr na caixa não saem no resumo');
  r = ok(pos({ sku: 'P1', caixa: 'CAR-1-01', envio: e1 }));
  assert.deepStrictEqual([r.repetido, r.colocou, linha(r.lista, 'P1').a_colocar], [true, { caixa: 'CAR-1-01', pedido: '101', numero: 'N101', qtd: 2 }, 1], 'a repetição não põe de novo');
  /* a caixa do pedido que já tem tudo */
  r = pos({ sku: 'P1', caixa: 'CAR-1-01' });
  assert.deepStrictEqual([r.st, r.errada, r.erro], [400, true, 'a caixa 01 é do pedido N101, que não leva mais P1 — confira a caixa (nada foi posto)']);
  r = ok(pos({ sku: 'P1', caixa: 'CAR-1-02' }));
  assert.deepStrictEqual([r.colocou.qtd, linha(r.lista, 'P1').a_colocar, r.lista.estado], [1, 0, 'aberta'], 'o P2 ainda falta pegar');
  /* só o que está na mão: pegou 1 de P2 — vai pra 1ª caixa que leva (02, do 102); a 03 (que leva 2) espera a próxima peça */
  r = ok(s.bipar({ id: L.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-col-0002', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(linha(r.lista, 'P2').vai, [{ caixa: 'CAR-1-02', numero: 'N102', q: 1 }]);
  r = ok(pos({ sku: 'P2', caixa: 'CAR-1-02' }));
  assert.deepStrictEqual([r.colocou.qtd, linha(r.lista, 'P2').caixas.map((c) => c.falta), linha(r.lista, 'P2').a_colocar], [1, [0, 2], 0]);
  ok(s.bipar({ id: L.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 2, envio: 'bip-col-0003', quem: 'ana', agora: agora() }));
  /* a última: a lista fecha (tudo pego e posto) e solta o carrinho */
  r = ok(pos({ sku: 'P2', caixa: 'CAR-1-03' }));
  assert.deepStrictEqual([r.lista.estado, r.lista.a_colocar, s.carrinhosEmUso().em_uso], ['concluida', 0, {}]);
  assert.deepStrictEqual(['caixas' in linha(r.lista, 'P2'), 'vai' in linha(r.lista, 'P2'), linha(r.lista, 'P2').a_colocar], [false, false, 0], 'a fechada não põe mais nada: sem as caixas (Codex #1199, 2ª)');
  r = pos({ sku: 'P2', caixa: 'CAR-1-03' });
  assert.deepStrictEqual([r.st, r.erro], [409, 'essa lista já foi concluída']);
  /* o QUE VOLTOU de uma encerrada: o que já foi pra caixa de lá conta (o 201 leva 3; 1 já foi pra caixa da lista de antes) */
  const LA = ok(s.criarLista({ pedidos: [ped('201', [{ sku: 'P1', qtd: 3 }])], carrinho: { numero: 1, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
  ok(s.bipar({ id: LA.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-col-0004', quem: 'ana', agora: agora() }));
  ok(s.colocar({ id: LA.id, sku: 'P1', caixa: 'CAR-1-01', envio: env(), quem: 'ana', agora: agora() }));
  ok(s.encerrar({ id: LA.id, quem: 'ana', agora: agora() }));
  const LB = ok(s.criarLista({ pedidos: [], pendentes: ['201'], carrinho: { numero: 2, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([linha(LB, 'P1').qtd, linha(LB, 'P1').caixas], [2, [{ caixa: 'CAR-2-01', numero: 'N201', falta: 2 }]], 'falta 2 (3 menos o 1 que foi pra caixa de lá)');
  /* (Codex #1199, 2ª) uma de cada vez: a resposta do pôr na caixa já conta a que acabou de ir (a conta do todo é refeita ao gravar) */
  ok(s.bipar({ id: LB.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-col-0005', quem: 'ana', agora: agora() }));
  r = ok(s.colocar({ id: LB.id, sku: 'P1', caixa: 'CAR-2-01', envio: env(), quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.colocou.qtd, linha(r.lista, 'P1').caixas, r.lista.estado], [1, [{ caixa: 'CAR-2-01', numero: 'N201', falta: 1 }], 'aberta'], 'falta 1 (3 menos a de lá e a de agora)');
  ok(s.bipar({ id: LB.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-col-0008', quem: 'ana', agora: agora() }));
  r = ok(s.colocar({ id: LB.id, sku: 'P1', caixa: 'CAR-2-01', envio: env(), quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([r.colocou.qtd, r.lista.estado], [1, 'concluida']);
  /* (Codex #1199) O PEDIDO QUE CRESCEU com a lista de antes aberta: a diferença posta primeiro (na lista dela) não trava a de antes —
     e a caixa do pedido, em cada lista, recebe só o que AQUELA lista traz pra ele (o B não fica sem a peça dele) */
  { const L1 = ok(s.criarLista({ pedidos: [ped('601', [{ sku: 'P1', qtd: 1 }]), ped('602', [{ sku: 'P1', qtd: 1 }])], carrinho: { numero: 4, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    const L2 = ok(s.criarLista({ pedidos: [ped('601', [{ sku: 'P1', qtd: 2 }])], carrinho: { numero: 5, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(L2.pedidos.map((p) => [p.id, p.caixa, !!p.mudou]), [['601', 'CAR-5-01', true]], 'a diferença numa lista nova');
    /* a de antes primeiro: 1 pra cada (o 601 leva 2 no todo, mas esta lista só traz 1 pra ele — a outra é da do 602) */
    r = ok(s.bipar({ id: L1.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 2, envio: 'bip-col-0202', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(linha(r.lista, 'P1').vai, [{ caixa: 'CAR-4-01', numero: 'N601', q: 1 }, { caixa: 'CAR-4-02', numero: 'N602', q: 1 }], 'a de antes: 1 pra cada (o 601 não leva a do 602)');
    r = ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-4-01', envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.qtd, linha(r.lista, 'P1').a_colocar], [1, 1], 'o 601 recebe só a dele');
    r = ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-4-02', envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.qtd, r.lista.estado], [1, 'concluida']);
    ok(s.bipar({ id: L2.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-col-0201', quem: 'ana', agora: agora() }));
    r = ok(s.colocar({ id: L2.id, sku: 'P1', caixa: 'CAR-5-01', envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.qtd, r.lista.estado], [1, 'concluida'], 'a diferença na caixa dela'); }
  /* (Codex #1199) e a DIFERENÇA POSTA PRIMEIRO (na lista dela) não trava a de antes: a peça dela ainda vai pra caixa do pedido */
  { const L1 = ok(s.criarLista({ pedidos: [ped('611', [{ sku: 'P1', qtd: 1 }])], carrinho: { numero: 4, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
    const L2 = ok(s.criarLista({ pedidos: [ped('611', [{ sku: 'P1', qtd: 2 }])], carrinho: { numero: 5, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
    ok(s.bipar({ id: L2.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-col-0211', quem: 'ana', agora: agora() }));
    assert.strictEqual(ok(s.colocar({ id: L2.id, sku: 'P1', caixa: 'CAR-5-01', envio: env(), quem: 'ana', agora: agora() })).lista.estado, 'concluida');
    ok(s.bipar({ id: L1.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-col-0212', quem: 'ana', agora: agora() }));
    r = ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-4-01', envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.qtd, r.lista.estado], [1, 'concluida'], 'a de antes recebe a dela (não fica "não leva mais")'); }
  /* (Codex #1199) A CAIXA RECEBE O QUE A TELA MOSTROU, na ordem que for bipada: dois pedidos de 2, 3 na mão → 01 ← 2 e 02 ← 1; bipar a
     02 primeiro põe 1 (não 2). E a caixa que a tela não mostrou agora (as da mão vão pras de antes): recusada */
  { const L3 = ok(s.criarLista({ pedidos: [ped('701', [{ sku: 'P2', qtd: 2 }]), ped('702', [{ sku: 'P2', qtd: 2 }])], carrinho: { numero: 6, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    r = ok(s.bipar({ id: L3.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 2, envio: 'bip-col-0301', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(linha(r.lista, 'P2').vai, [{ caixa: 'CAR-6-01', numero: 'N701', q: 2 }]);
    r = s.colocar({ id: L3.id, sku: 'P2', caixa: 'CAR-6-02', envio: env(), quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.st, r.erro], [400, 'a caixa 02 não recebe nada agora — as peças na mão vão pra caixa 01 (nada foi posto)']);
    r = ok(s.bipar({ id: L3.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-col-0302', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(linha(r.lista, 'P2').vai, [{ caixa: 'CAR-6-01', numero: 'N701', q: 2 }, { caixa: 'CAR-6-02', numero: 'N702', q: 1 }]);
    r = ok(s.colocar({ id: L3.id, sku: 'P2', caixa: 'CAR-6-02', envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.qtd, linha(r.lista, 'P2').vai], [1, [{ caixa: 'CAR-6-01', numero: 'N701', q: 2 }]], 'a 02 primeiro: o que a tela mostrou pra ela (1)');
    r = ok(s.colocar({ id: L3.id, sku: 'P2', caixa: 'CAR-6-01', envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.qtd, linha(r.lista, 'P2').a_colocar], [2, 0]);
    assert.ok(!('leva' in linha(r.lista, 'P2')), 'o `leva` é de dentro');
    ok(s.encerrar({ id: L3.id, quem: 'ana', agora: agora() })); }
  /* (Codex #1199, 3ª) A DIFERENÇA ENCERRADA VOLTA COM A PARTE DELA, não com a precisão inteira: 821 e 822 levam 1 P1 cada (a lista de
     antes, aberta) e crescem pra 2 (a diferença, numa lista nova); a diferença pega 1, põe no 821 e é encerrada — a que vem depois
     traz só o que ela ainda trazia (o do 822), e a de antes ainda fecha com a peça de cada um */
  { const L1 = ok(s.criarLista({ pedidos: [ped('821', [{ sku: 'P1', qtd: 1 }]), ped('822', [{ sku: 'P1', qtd: 1 }])], carrinho: { numero: 4, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    const L2 = ok(s.criarLista({ pedidos: [ped('821', [{ sku: 'P1', qtd: 2 }]), ped('822', [{ sku: 'P1', qtd: 2 }])], carrinho: { numero: 5, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    assert.strictEqual(linha(L2, 'P1').qtd, 2, 'a diferença: 1 de cada');
    ok(s.bipar({ id: L2.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-col-0401', quem: 'ana', agora: agora() }));
    assert.strictEqual(ok(s.colocar({ id: L2.id, sku: 'P1', caixa: 'CAR-5-01', envio: env(), quem: 'ana', agora: agora() })).colocou.pedido, '821');
    ok(s.encerrar({ id: L2.id, quem: 'ana', agora: agora() }));
    const L3 = ok(s.criarLista({ pedidos: [], pendentes: ['821', '822'], carrinho: { numero: 6, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    const cx3 = (id) => L3.pedidos.find((p) => p.id === id).caixa;
    assert.deepStrictEqual([linha(L3, 'P1').qtd, linha(L3, 'P1').caixas.map((c) => [c.numero, c.falta])], [1, [['N821', 0], ['N822', 1]]], 'o 821 já recebeu a parte dele da diferença');
    r = ok(s.bipar({ id: L3.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-col-0402', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(linha(r.lista, 'P1').vai, [{ caixa: cx3('822'), numero: 'N822', q: 1 }], 'a peça é do 822');
    r = ok(s.colocar({ id: L3.id, sku: 'P1', caixa: cx3('822'), envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.pedido, r.lista.estado], ['822', 'concluida']);
    r = ok(s.bipar({ id: L1.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 2, envio: 'bip-col-0403', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(linha(r.lista, 'P1').vai, [{ caixa: 'CAR-4-01', numero: 'N821', q: 1 }, { caixa: 'CAR-4-02', numero: 'N822', q: 1 }], 'a de antes: uma pra cada');
    assert.strictEqual(ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-4-01', envio: env(), quem: 'ana', agora: agora() })).colocou.qtd, 1);
    assert.strictEqual(ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-4-02', envio: env(), quem: 'ana', agora: agora() })).lista.estado, 'concluida', 'a de antes fecha'); }
  /* e DUAS ENCERRADAS DO MESMO PEDIDO (a dele e a da diferença, nada pego) voltam juntas: cada uma traz a parte dela — as duas peças
     vão pra caixa dele */
  { const L1 = ok(s.criarLista({ pedidos: [ped('841', [{ sku: 'P1', qtd: 1 }])], carrinho: { numero: 4, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
    ok(s.encerrar({ id: L1.id, quem: 'ana', agora: agora() }));
    const L2 = ok(s.criarLista({ pedidos: [ped('841', [{ sku: 'P1', qtd: 2 }])], carrinho: { numero: 5, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
    ok(s.encerrar({ id: L2.id, quem: 'ana', agora: agora() }));
    const L3 = ok(s.criarLista({ pedidos: [], pendentes: ['841'], carrinho: { numero: 6, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([linha(L3, 'P1').qtd, linha(L3, 'P1').caixas], [2, [{ caixa: 'CAR-6-01', numero: 'N841', falta: 2 }]]);
    ok(s.bipar({ id: L3.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 2, envio: 'bip-col-0421', quem: 'ana', agora: agora() }));
    r = ok(s.colocar({ id: L3.id, sku: 'P1', caixa: 'CAR-6-01', envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.qtd, r.lista.estado], [2, 'concluida'], 'as duas na caixa dele'); }
  /* (Codex #1199, 4ª — o acerto) A PEÇA QUE FOI PRA CAIXA É DAQUELE PEDIDO: 851 e 852 levam 1 P2 cada; a peça pega vai pra caixa do
     851 e a lista é encerrada com a do 852 sem pegar. O 852 sai da fila (cancelado): o 851 já tem a dele — nada volta (antes,
     voltava 1 peça que nenhuma caixa recebia). Com o 852 na fila, volta a dele */
  { const L1 = ok(s.criarLista({ pedidos: [ped('851', [{ sku: 'P2', qtd: 1 }]), ped('852', [{ sku: 'P2', qtd: 1 }])], carrinho: { numero: 4, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    ok(s.bipar({ id: L1.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-col-0431', quem: 'ana', agora: agora() }));
    assert.strictEqual(ok(s.colocar({ id: L1.id, sku: 'P2', caixa: 'CAR-4-01', envio: env(), quem: 'ana', agora: agora() })).colocou.pedido, '851');
    ok(s.encerrar({ id: L1.id, quem: 'ana', agora: agora() }));
    r = s.criarLista({ pedidos: [], pendentes: ['851'], carrinho: { numero: 5, caixas: 1 }, quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.ok, r.vazio], [false, true], 'só o 851 na fila: ele já tem a dele — nada volta ' + JSON.stringify(r).slice(0, 200));
    const L2 = ok(s.criarLista({ pedidos: [], pendentes: ['851', '852'], carrinho: { numero: 5, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([linha(L2, 'P2').qtd, linha(L2, 'P2').caixas.map((c) => [c.numero, c.falta])], [1, [['N851', 0], ['N852', 1]]], 'o 852 na fila: volta a dele');
    ok(s.bipar({ id: L2.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-col-0432', quem: 'ana', agora: agora() }));
    r = ok(s.colocar({ id: L2.id, sku: 'P2', caixa: L2.pedidos.find((p) => p.id === '852').caixa, envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.pedido, r.lista.estado], ['852', 'concluida']); }
  /* a lista de ANTES do 7c (sem o `leva`: a diferença guardava só a precisão inteira): vai pra caixa o que falta no todo (3, e 1 já
     foi pra caixa da de antes), e a resposta do pôr na caixa já conta a que acabou de ir (Codex #1199, 2ª: a conta é refeita ao gravar) */
  { const L1 = ok(s.criarLista({ pedidos: [ped('831', [{ sku: 'P2', qtd: 1 }])], carrinho: { numero: 4, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
    ok(s.bipar({ id: L1.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-col-0411', quem: 'ana', agora: agora() }));
    assert.strictEqual(ok(s.colocar({ id: L1.id, sku: 'P2', caixa: 'CAR-4-01', envio: env(), quem: 'ana', agora: agora() })).lista.estado, 'concluida');
    const L2 = ok(s.criarLista({ pedidos: [ped('831', [{ sku: 'P2', qtd: 3 }])], carrinho: { numero: 5, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
    { const dj = JSON.parse(fs.readFileSync(arqS, 'utf8')); for (const ln of dj.listas[L2.id].linhas) delete ln.leva; fs.writeFileSync(arqS, JSON.stringify(dj)); }
    assert.deepStrictEqual(linha(s.ver({ id: L2.id }).lista, 'P2').caixas, [{ caixa: 'CAR-5-01', numero: 'N831', falta: 2 }], 'falta 2 no todo (a lista diria 3)');
    ok(s.bipar({ id: L2.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-col-0412', quem: 'ana', agora: agora() }));
    r = ok(s.colocar({ id: L2.id, sku: 'P2', caixa: 'CAR-5-01', envio: env(), quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([r.colocou.qtd, linha(r.lista, 'P2').caixas, r.lista.estado], [1, [{ caixa: 'CAR-5-01', numero: 'N831', falta: 1 }], 'aberta'], 'a resposta já conta a que foi');
    ok(s.bipar({ id: L2.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-col-0413', quem: 'ana', agora: agora() }));
    assert.strictEqual(ok(s.colocar({ id: L2.id, sku: 'P2', caixa: 'CAR-5-01', envio: env(), quem: 'ana', agora: agora() })).lista.estado, 'concluida'); }
  /* a lista SEM carrinho: não tem caixa (e fecha como antes, sem pôr nada) */
  const LS = ok(s.criarLista({ pedidos: [ped('301', [{ sku: 'P2', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(['caixas' in linha(LS, 'P2'), 'a_colocar' in LS], [false, false]);
  assert.deepStrictEqual(s.colocar({ id: LS.id, sku: 'P2', caixa: 'CAR-1-01', envio: env(), quem: 'ana', agora: agora() }), { ok: false, st: 400, erro: 'esta lista não tem carrinho' });
  assert.strictEqual(ok(s.bipar({ id: LS.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-col-0006', quem: 'ana', agora: agora() })).lista.estado, 'concluida');
  /* (Codex, revisão de 11/12 — item 3) A TELA DE ANA MOSTRAVA 1 PEÇA PRA CAIXA 01; antes do bipe dela, o Beto tirou mais uma da mesma
     linha noutra tela: o bipe dela põe só a que a tela mostrou, e a do Beto fica esperando caixa. A tela que mostrava mais (ou nada)
     pra caixa bipada: nada é posto, a lista volta (a de agora) e ela confere */
  { ok(e.definir({ endereco: 'A-01-01-06', sku: 'P6', qtd: 20, quem: 'conta', agora: agora() }));
    const LT = ok(s.criarLista({ pedidos: [ped('951', [{ sku: 'P6', qtd: 2 }]), ped('952', [{ sku: 'P6', qtd: 1 }])], carrinho: { numero: 8, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    const pt = (quem, caixa, mostrou) => s.colocar(Object.assign({ id: LT.id, sku: 'P6', caixa, envio: env(), quem, agora: agora() }, mostrou === undefined ? {} : { mostrou }));
    const tela = (l) => Object.fromEntries(linha(l, 'P6').vai.map((x) => [x.caixa, x.q]));
    const telaAna = tela(ok(s.bipar({ id: LT.id, endereco: 'A-01-01-06', sku: 'P6', qtd: 1, envio: 'bip-tela-0001', quem: 'ana', agora: agora() })).lista);
    const telaBeto = tela(ok(s.bipar({ id: LT.id, endereco: 'A-01-01-06', sku: 'P6', qtd: 1, envio: 'bip-tela-0002', quem: 'beto', agora: agora() })).lista);
    assert.deepStrictEqual([telaAna, telaBeto], [{ 'CAR-8-01': 1 }, { 'CAR-8-01': 2 }], 'a tela de cada um: a de Ana carregou antes do bipe do Beto');
    r = pt('ana', 'CAR-8-01', { 'CAR-8-01': 3 });
    assert.deepStrictEqual([r.st, r.erro], [409, 'a tela mostrava 3 pra caixa 01, agora vão 2 — confira as peças na mão e bipe a caixa de novo (nada foi posto)'], 'a tela que mostrava mais');
    r = ok(pt('ana', 'CAR-8-01', telaAna));
    assert.deepStrictEqual([r.colocou, linha(r.lista, 'P6').a_colocar, linha(r.lista, 'P6').vai], [{ caixa: 'CAR-8-01', pedido: '951', numero: 'N951', qtd: 1 }, 1, [{ caixa: 'CAR-8-01', numero: 'N951', q: 1 }]],
      'pôs 1 (o que a tela de Ana mostrou) — a peça do Beto continua esperando caixa');
    /* a tela do Beto ainda diz 2: nada é posto (agora vai 1), e a lista de agora volta */
    let antes = fs.readFileSync(arqS, 'utf8');
    r = pt('beto', 'CAR-8-01', telaBeto);
    assert.deepStrictEqual([r.ok, r.st, r.mudou, r.erro, linha(r.lista, 'P6').vai], [false, 409, true, 'a tela mostrava 2 pra caixa 01, agora vai 1 — confira as peças na mão e bipe a caixa de novo (nada foi posto)', [{ caixa: 'CAR-8-01', numero: 'N951', q: 1 }]]);
    assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antes, 'a tela que mostrava mais: nada gravado');
    r = ok(pt('beto', 'CAR-8-1', tela(r.lista)));
    assert.deepStrictEqual([r.colocou.qtd, linha(r.lista, 'P6').a_colocar, s.ver({ id: LT.id }).lista.linhas.find((x) => x.sku === 'P6').postos], [1, 0, { 951: 2 }], 'conferiu: pôs a dele (a etiqueta lida sem o zero: a mesma caixa da tela)');
    /* a peça seguinte vai pra caixa 02; a tela que não mostrava nada pra ela (a de antes, ou o que não é número de peças): nada é posto */
    ok(s.bipar({ id: LT.id, endereco: 'A-01-01-06', sku: 'P6', qtd: 1, envio: 'bip-tela-0003', quem: 'ana', agora: agora() }));
    antes = fs.readFileSync(arqS, 'utf8');
    for (const m of [{}, { 'CAR-8-01': 1 }, { 'CAR-8-02': 0 }, { 'CAR-8-02': -1 }, { 'CAR-8-02': 1.5 }, { 'CAR-8-02': 'x' }]) {
      r = pt('ana', 'CAR-8-02', m);
      assert.deepStrictEqual([r.ok, r.st, r.mudou, r.erro], [false, 409, true, 'a tela não mostrava P6 pra caixa 02, agora vai 1 — confira as peças na mão e bipe a caixa de novo (nada foi posto)'], JSON.stringify(m));
    }
    assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antes, 'a tela que não mostrava a caixa: nada gravado');
    /* o que não é o `mostrou` de uma tela (a tela de antes desta versão não manda nada): como era — vai o que o pedido leva */
    r = ok(pt('ana', 'CAR-8-02', [1]));
    assert.deepStrictEqual([r.colocou.qtd, r.lista.estado], [1, 'concluida']); }
  /* o arquivo que não lê, e o que não grava: nada posto */
  const LC = ok(s.criarLista({ pedidos: [ped('401', [{ sku: 'P2', qtd: 1 }])], carrinho: { numero: 3, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
  ok(s.bipar({ id: LC.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-col-0007', quem: 'ana', agora: agora() }));
  { const salvo = fs.readFileSync(arqS, 'utf8'); fs.writeFileSync(arqS, '{torto');
    r = s.colocar({ id: LC.id, sku: 'P2', caixa: 'CAR-3-01', envio: env(), quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.st, r.erro], [500, 'não consegui ler as listas de separação — nada foi mudado']);
    fs.writeFileSync(arqS, salvo);
    const tmpDoArq = arqS + '.tmp-' + process.pid; fs.mkdirSync(tmpDoArq);
    r = s.colocar({ id: LC.id, sku: 'P2', caixa: 'CAR-3-01', envio: env(), quem: 'ana', agora: agora() });
    assert.deepStrictEqual([r.st, r.erro], [500, 'não consegui gravar a lista de separação']);
    fs.rmdirSync(tmpDoArq);
    assert.strictEqual(linha(s.ver({ id: LC.id }).lista, 'P2').a_colocar, 1, 'não gravou: continua na mão'); }
  /* (Codex #1199, 2ª) A CONTA DAS CAIXAS NÃO VARRE O HISTÓRICO A CADA PEDIDO: com 600 listas de carrinho fechadas guardadas (20
     produtos × 5 pedidos cada) e 3 abertas, a tela das listas e o pôr na caixa têm que ser rápidos — antes, cada conta varria todas
     as listas guardadas (a reprodução do Codex: 200 listas, 1,7 s só pra `listas()`) */
  { const dirP = path.join(tmp, 'perf'), arqP = path.join(dirP, 'galpao-separacao.json');
    const ep = GE.criar({ arquivo: path.join(dirP, 'galpao-estoque.json') }), sp = GS.criar({ arquivo: arqP, estoque: ep, ehDefeito: () => false });
    const N = 600, P = 20, Q = 5, skus = Array.from({ length: P }, (_, i) => 'Q' + i);
    skus.forEach((k, i) => ok(ep.definir({ endereco: 'B-01-01-' + String(i + 1).padStart(2, '0'), sku: k, qtd: 5000, quem: 'conta', agora: agora() })));
    const peds = (b) => Array.from({ length: Q }, (_, j) => ped(String(b + j), skus.map((k) => ({ sku: k, qtd: 1 }))));
    const abertas = [7, 8, 9].map((c) => ok(sp.criarLista({ pedidos: peds(c * 1000), carrinho: { numero: c, caixas: Q }, quem: 'ana', agora: agora() })).lista);
    /* as fechadas: cópias da 1ª, cada uma com os pedidos dela, tudo pego e posto */
    const dj = JSON.parse(fs.readFileSync(arqP, 'utf8')), modelo = dj.listas[abertas[0].id];
    const troca = (o, m) => Object.fromEntries(Object.keys(o || {}).map((k) => [m[k], o[k]]));
    for (let i = 0; i < N; i++) {
      const c = JSON.parse(JSON.stringify(modelo)), m = {};
      c.pedidos.forEach((p, j) => { m[p.id] = String(100000 + i * Q + j); Object.assign(p, { id: m[p.id], numero: 'N' + m[p.id] }); });
      for (const ln of c.linhas) { ln.por_pedido = troca(ln.por_pedido, m); ln.leva = troca(ln.leva, m); ln.postos = Object.assign({}, ln.por_pedido); for (const p of ln.pegar) p.pegou = p.qtd; }
      dj.listas['perf-' + i] = Object.assign(c, { id: 'perf-' + i, estado: 'concluida', fechada_em: c.criada_em });
    }
    fs.writeFileSync(arqP, JSON.stringify(dj));
    /* 28/12/2026 (Codex A340: "O teste das 600 listas oscila com a carga da máquina"): o relógio de parede contava a máquina ocupada pelos outros testes
       (3,3 s num dia cheio, com a conta certa). O limite continua o mesmo, agora no tempo de PROCESSADOR, e só a lentidão que se REPETE reprova: a melhor
       de três. O conteúdo é conferido à parte, uma vez */
    const cpu = (fn) => { const c = process.cpuUsage(); const v = fn(), u = process.cpuUsage(c); return [v, Math.round((u.user + u.system) / 1000)]; };
    const naMeta = (oque, medidas) => assert.ok(Math.min(...medidas) < 2000, oque + ' com ' + N + ' listas de carrinho guardadas tem que ser rápido — levou ' + medidas.join(', ') + ' ms de processador');
    let ms; [r, ms] = cpu(() => ok(sp.listas()));
    assert.deepStrictEqual([r.listas.length, r.listas.filter((l) => l.aberta).map((l) => l.linhas[0].caixas.length)], [N + 3, [Q, Q, Q]], 'as listas e as caixas das abertas');
    const tela = [ms]; while (tela.length < 3 && Math.min(...tela) >= 2000) tela.push(cpu(() => ok(sp.listas()))[1]);
    naMeta('a tela das listas', tela);
    ok(sp.bipar({ id: abertas[1].id, endereco: 'B-01-01-01', sku: 'Q0', qtd: Q, envio: 'bip-col-0901', quem: 'ana', agora: agora() }));
    [r, ms] = cpu(() => ok(sp.colocar({ id: abertas[1].id, sku: 'Q0', caixa: 'CAR-8-03', envio: env(), quem: 'ana', agora: agora() })));
    assert.deepStrictEqual([r.colocou, linha(r.lista, 'Q0').a_colocar], [{ caixa: 'CAR-8-03', pedido: '8002', numero: 'N8002', qtd: 1 }, Q - 1]);
    const por = [ms]; for (const caixa of ['CAR-8-01', 'CAR-8-02']) if (Math.min(...por) >= 2000) por.push(cpu(() => ok(sp.colocar({ id: abertas[1].id, sku: 'Q0', caixa, envio: env(), quem: 'ana', agora: agora() })))[1]);
    naMeta('o pôr na caixa', por); }

  /* ═══ B — a rota ═══ */
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  const dir = path.join(tmp, 'b');
  const h = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: [ped('501', [{ sku: 'P1', qtd: 1 }])] }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }),
    erroDaPlanta: () => null, ehDefeito: () => false, agora });
  const pedir = async (method, rota, corpo) => { const res = {}; await h({ headers: { cookie: 'beto' }, corpo }, res, new URL('http://x/g' + rota), method); return res; };
  ok(GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }).definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 5, quem: 'conta', agora: agora() }));
  require('../lib/galpao-carrinhos').salvar({ numero: 1, caixas: 2, quem: 'diego' });
  const lr = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.strictEqual(lr.st, 200, JSON.stringify(lr.corpo));
  const sb = GS.criar({ arquivo: path.join(dir, 'galpao-separacao.json'), estoque: GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), ehDefeito: () => false });
  ok(sb.bipar({ id: lr.corpo.lista.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-col-0101', quem: 'beto', agora: agora() }));
  r = await pedir('POST', '/separar-colocar', { id: lr.corpo.lista.id, sku: 'P1', caixa: 'CAR-1-02', envio: 'col-rota-0001' });
  assert.deepStrictEqual([r.st, r.corpo.erro], [400, 'a caixa 02 não tem pedido nesta lista (nada foi posto)']);
  r = await pedir('POST', '/separar-colocar', { id: lr.corpo.lista.id, sku: 'P1', caixa: 'CAR-1-01' });
  assert.deepStrictEqual([r.st, r.corpo.erro], [400, 'envio inválido']);
  r = await pedir('POST', '/separar-colocar', { id: lr.corpo.lista.id, sku: 'P1', caixa: 'CAR-1-01', envio: 'col-rota-0003', mostrou: { 'CAR-1-01': 2 } });
  assert.deepStrictEqual([r.st, r.corpo.mudou, r.corpo.erro], [409, true, 'a tela mostrava 2 pra caixa 01, agora vai 1 — confira as peças na mão e bipe a caixa de novo (nada foi posto)'], 'a rota passa o que a tela mostrou');
  r = await pedir('POST', '/separar-colocar', { id: lr.corpo.lista.id, sku: 'P1', caixa: 'CAR-1-01', envio: 'col-rota-0002' });
  assert.deepStrictEqual([r.st, r.corpo.colocou, r.corpo.lista.estado, 'st' in r.corpo], [200, { caixa: 'CAR-1-01', pedido: '501', numero: 'N501', qtd: 1 }, 'concluida', false]);
  assert.strictEqual(s.ver({ id: L.id }).lista.linhas.find((x) => x.sku === 'P1').postos['101'], 2, '(o que foi posto fica na linha: postos)');

  _fim = true;
  console.log('ok — pôr na caixa do 🛒 carrinho: as caixas de cada produto e o que espera caixa; vai o que o pedido ainda leva, até o que está na mão; a caixa errada é recusada (nada posto); a repetição; a lista só fecha com tudo posto; o que voltou de uma encerrada conta o que já foi pra caixa de lá; vai até o que a tela mostrou; a rota');
})().catch((er) => { console.error(er); process.exit(1); });
