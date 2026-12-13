'use strict';
/* 11/12 — Codex (revisão de 11/12), item 4: "o carrinho volta à onda antes da entrega física ao packing". O dono: "só liberar qdo
   terminar tudo, os produtos das caixas acabarem"; "se o funcionario quiser ir pegar mais uns 5 pedidos, mesmo q tenha coisa no
   carrinho, ele desbloqueia, e o wms trava aquelas posições de endereco no carrinho, designando outras pra outros pedidos";
   "checkout é qdo livra o endereco". Prova, com as peças de produção (arquivos temporários):
     A  a peça (lib/galpao-separacao):
        · encerrar com peça na mão que uma caixa espera: recusado, nada encerrado; posta nas caixas, encerra;
        · AS CAIXAS TRAVADAS (carrinhosEmUso com a fila: `presas`): a caixa com peça posta pra um pedido ainda na fila do checkout;
          a sem peça posta, a do pedido finalizado e a liberada, não; sem a fila (quem não diz), nenhuma; a fila que não leu: erro;
        · a lista nova com o carrinho só usa as caixas livres (e diz as travadas); todas travadas: 409, nada criado; as travadas da
          vizinha (`presasFora`) também ficam de fora; com a medida dos lugares, o pedido vai num LIVRE em que cabe;
        · a onda: o carrinho com todas as caixas travadas não é livre; o com algumas usa as outras;
        · 🔓 liberarCaixas (todas, ou as dadas); a caixa torta, a de outro carrinho, a fila que não leu: nada liberado; o checkout
          continua achando o pedido pela caixa (caixasDoPedido › liberada)
     B  as rotas (lib/checkout/rotas-galpao-separacao): /separar-carrinhos com as travadas daqui e da vizinha; /separar-criar sem as da
        vizinha; /separar-caixas-liberar nas duas empresas; a vizinha que não liberou: diz */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-car-emb-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const CAR = require('../lib/galpao-carrinhos');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 11, 15, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
const caixas = (l) => l.pedidos.map((p) => p.id + (p.caixa ? ':' + p.caixa : '') + (p.de ? '<' : ''));
let n = 0;
const env = (p) => p + '-' + String(++n).padStart(6, '0');

(async () => {
  /* ═══ A — a peça ═══ */
  const arqS = path.join(tmp, 'a', 'galpao-separacao.json');
  const e = GE.criar({ arquivo: path.join(tmp, 'a', 'galpao-estoque.json') }), s = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false });
  ok(e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 50, quem: 'conta', agora: agora() }));
  ok(e.definir({ endereco: 'A-01-01-02', sku: 'P2', qtd: 50, quem: 'conta', agora: agora() }));
  const linha = (l, sku) => l.linhas.find((x) => x.sku === sku);
  let pend = ['101', '102', '103', '104', '105', '106', '107'];
  const L1 = ok(s.criarLista({ pedidos: [ped('101', [{ sku: 'P1', qtd: 1 }]), ped('102', [{ sku: 'P2', qtd: 1 }]), ped('103', [{ sku: 'P1', qtd: 2 }])], pendentes: pend,
    carrinho: { numero: 1, caixas: 3 }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(caixas(L1), ['101:CAR-1-01', '102:CAR-1-02', '103:CAR-1-03']);
  /* ENCERRAR COM PEÇA NA MÃO que uma caixa espera: recusado — antes, encerrava e a peça ficava fora da caixa */
  ok(s.bipar({ id: L1.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 3, envio: env('bip-emb'), quem: 'ana', agora: agora() }));
  let antes = fs.readFileSync(arqS, 'utf8');
  let r = s.encerrar({ id: L1.id, quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.peca_na_mao, r.erro, linha(r.lista, 'P1').a_colocar], [false, 409, true, 'tem peça na mão esperando caixa: 3 × P1 (caixa 01, caixa 03) — ponha nas caixas do carrinho antes de encerrar (nada foi encerrado)', 3]);
  assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antes, 'nada gravado');
  ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-1-01', envio: env('col-emb'), quem: 'ana', agora: agora() }));
  ok(s.colocar({ id: L1.id, sku: 'P1', caixa: 'CAR-1-03', envio: env('col-emb'), quem: 'ana', agora: agora() }));
  assert.strictEqual(ok(s.encerrar({ id: L1.id, quem: 'ana', agora: agora() })).lista.estado, 'concluida', 'posta nas caixas: encerra (o P2 do 102 volta na próxima)');
  /* AS CAIXAS TRAVADAS: a 01 e a 03 (peça posta, pedido na fila); a 02 não (o 102 não tem nada posto) */
  const trav = (x) => (x || []).map((y) => y.caixa + '>' + y.pedido);
  r = ok(s.carrinhosEmUso({ pendentes: pend }));
  assert.deepStrictEqual([r.em_uso, trav(r.presas[1]), r.presas[1][0].numero], [{}, ['CAR-1-01>101', 'CAR-1-03>103'], 'N101'], 'a lista fechou: o carrinho não está em uso, mas a 01 e a 03 esperam o checkout');
  assert.deepStrictEqual([ok(s.carrinhosEmUso()).presas, ok(s.carrinhosEmUso({ pendentes: pend.filter((x) => x !== '101') })).presas[1].map((y) => y.caixa)], [{}, ['CAR-1-03']],
    'sem a fila: nenhuma; o 101 finalizado (saiu da fila): a 01 está livre');
  assert.deepStrictEqual(s.carrinhosEmUso({ pendentes: null }), { ok: false, erro: 'não consegui ler a fila do checkout — não dá pra saber que caixa do carrinho ainda espera a embalagem' });
  /* TODAS as caixas travadas (o carrinho de 1 caixa: a 01): nada criado */
  antes = fs.readFileSync(arqS, 'utf8');
  r = s.criarLista({ pedidos: [ped('104', [{ sku: 'P2', qtd: 1 }])], pendentes: pend, carrinho: { numero: 1, caixas: 1 }, quem: 'ana', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, r.erro, trav(r.presas)], [false, 409, 'todas as caixas do carrinho 1 estão esperando a embalagem (caixa 01 → pedido N101) — finalize os pedidos no checkout ou 🔓 libere as caixas que já foram esvaziadas', ['CAR-1-01>101']]);
  assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antes, 'nada criado');
  /* a lista nova com o carrinho só usa as LIVRES: com 4 caixas, a 02 e a 04 — o 102 volta (o P2 que faltou) e 1 da fila */
  const L2 = ok(s.criarLista({ pedidos: [ped('104', [{ sku: 'P2', qtd: 1 }]), ped('105', [{ sku: 'P1', qtd: 1 }])], pendentes: pend, carrinho: { numero: 1, caixas: 4 }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L2), L2.carrinho], [['104:CAR-1-02', '102:CAR-1-04<'], { numero: 1, caixas: 4, presas: ['CAR-1-01', 'CAR-1-03'] }], 'as travadas ficam de fora (e a lista diz quais)');
  assert.strictEqual(s.criarLista({ pedidos: [], pendentes: pend, carrinho: { numero: 1, caixas: 4 }, quem: 'ana', agora: agora() }).em_uso.lista, L2.id, 'a lista aberta com ele: em uso, como antes');
  ok(s.cancelar({ id: L2.id, quem: 'ana', agora: agora() }));
  /* as travadas da VIZINHA do galpão (`presasFora`: as caixas são do galpão) também ficam de fora; as de outro carrinho, não contam */
  const L3 = ok(s.criarLista({ pedidos: [ped('104', [{ sku: 'P2', qtd: 1 }]), ped('105', [{ sku: 'P1', qtd: 1 }])], pendentes: pend, presasFora: ['CAR-2-01', 'CAR-9-02', 'torto'],
    carrinho: { numero: 2, caixas: 3 }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L3), L3.carrinho.presas], [['104:CAR-2-02', '102:CAR-2-03<'], ['CAR-2-01']], 'a 01 da vizinha de fora: o 104 e o 102 (que volta) nas outras');
  ok(s.cancelar({ id: L3.id, quem: 'ana', agora: agora() }));
  /* com a MEDIDA dos lugares: o pedido vai num LIVRE em que cabe — a 01, a maior, está travada: o grande não cabe nas livres (02 e 04,
     de 10 cm) e fica pra próxima; o pequeno vai numa livre; ninguém vai pra 01 nem pra 03 */
  { const grande = { sku: 'P2', qtd: 1, dim: { l: 30, a: 30, p: 30, u: 1 } }, peq = { sku: 'P1', qtd: 1, dim: { l: 5, a: 5, p: 5, u: 1 } };
    const L4 = ok(s.criarLista({ pedidos: [ped('106', [grande]), ped('107', [peq])], pendentes: pend.concat(['108']),
      carrinho: { numero: 1, caixas: 4, medidas: [{ l: 40, a: 40, p: 40 }, { l: 10, a: 10, p: 10 }, { l: 10, a: 10, p: 10 }, { l: 10, a: 10, p: 10 }] }, quem: 'ana', agora: agora() })).lista;
    const ondeFoi = Object.fromEntries(L4.pedidos.map((p) => [p.id, p.caixa]));
    assert.deepStrictEqual([ondeFoi['106'], ['CAR-1-02', 'CAR-1-04'].indexOf(ondeFoi['107']) >= 0, ['CAR-1-02', 'CAR-1-04'].indexOf(ondeFoi['102']) >= 0, L4.nao_couberam],
      [undefined, true, true, 1], 'o grande não coube nas livres (a 01 travada): fica pra próxima; o pequeno e o que volta, nas livres — ' + JSON.stringify(ondeFoi));
    ok(s.cancelar({ id: L4.id, quem: 'ana', agora: agora() })); }
  /* A ONDA: o carrinho 1 com 1 caixa (a 01 travada) não é livre; o 2 (3 caixas, a 01 travada da vizinha) usa a 02 e a 03 — o 106 e o
     102 (que volta); o 107 espera a próxima */
  { const o = s.criarOnda({ pedidos: [ped('106', [{ sku: 'P2', qtd: 1 }]), ped('107', [{ sku: 'P1', qtd: 1 }])], pendentes: pend, quem: 'ana', agora: agora(),
      carrinhos: [{ numero: 1, caixas: 1 }, { numero: 2, caixas: 3 }], presasFora: { 2: ['CAR-2-01'] } });
    assert.deepStrictEqual([o.ok, o.listas.map((l) => [l.carrinho.numero, caixas(l)])], [true, [[2, ['106:CAR-2-02', '102:CAR-2-03<']]]], 'só o carrinho 2, nas livres (o 107 espera) — ' + JSON.stringify(o).slice(0, 300));
    for (const l of o.listas) ok(s.cancelar({ id: l.id, quem: 'ana', agora: agora() }));
    /* sem nada que volte (o 102 saiu da fila): o carrinho todo travado não entra — não pára a onda */
    const o2 = s.criarOnda({ pedidos: [ped('106', [{ sku: 'P2', qtd: 1 }]), ped('107', [{ sku: 'P1', qtd: 1 }]), ped('108', [{ sku: 'P2', qtd: 1 }])], pendentes: ['101', '103', '106', '107', '108'], quem: 'ana', agora: agora(),
      carrinhos: [{ numero: 1, caixas: 1 }, { numero: 2, caixas: 3 }], presasFora: { 2: ['CAR-2-01'] } });
    assert.deepStrictEqual([o2.ok, o2.erro, o2.esperam, o2.listas.map((l) => [l.carrinho.numero, caixas(l)])], [true, undefined, 1, [[2, ['106:CAR-2-02', '107:CAR-2-03']]]], 'o 108 espera a próxima onda — ' + JSON.stringify(o2).slice(0, 300));
    for (const l of o2.listas) ok(s.cancelar({ id: l.id, quem: 'ana', agora: agora() })); }
  /* 🔓 LIBERAR: o que não é caixa do carrinho, a fila que não leu — nada liberado */
  antes = fs.readFileSync(arqS, 'utf8');
  for (const [o, st, erro] of [[{ numero: 0 }, 400, 'carrinho inválido'], [{ numero: 1, caixas: ['CAR-2-01'] }, 400, 'caixa inválida (do carrinho 1, ex.: CAR-1-01)'], [{ numero: 1, caixas: 'CAR-1-01' }, 400, 'caixa inválida (do carrinho 1, ex.: CAR-1-01)'],
    [{ numero: 1, caixas: [] }, 400, 'caixa inválida (do carrinho 1, ex.: CAR-1-01)'], [{ numero: 1 }, 503, 'não consegui ler a fila do checkout — nada foi liberado, tente de novo']]) {
    r = s.liberarCaixas(Object.assign({ pendentes: o.numero === 1 && !('caixas' in o) ? null : pend, quem: 'bia', agora: agora() }, o));
    assert.deepStrictEqual([r.ok, r.st, r.erro], [false, st, erro], JSON.stringify(o));
  }
  assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antes, 'nada liberado');
  /* a 03 (a etiqueta lida sem o zero): só ela; o checkout continua achando o 103 pela caixa (liberada) */
  r = ok(s.liberarCaixas({ numero: 1, caixas: ['CAR-1-3'], pendentes: pend, quem: 'bia', agora: agora() }));
  assert.deepStrictEqual([r.liberou, trav(ok(s.carrinhosEmUso({ pendentes: pend })).presas[1])], [[{ caixa: 'CAR-1-03', numero: 'N103', pedido: '103' }], ['CAR-1-01>101']]);
  const cx103 = GS.caixasDoPedido(arqS, '103').caixas.find((c) => c.lista === L1.id);
  assert.deepStrictEqual([cx103.caixa, cx103.liberada.quem, typeof cx103.liberada.em], ['CAR-1-03', 'bia', 'string'], 'o checkout acha o pedido pela caixa, e diz que foi liberada');
  assert.ok(!('liberada' in GS.caixasDoPedido(arqS, '101').caixas.find((c) => c.lista === L1.id)), 'a 01 não foi liberada');
  /* sem `caixas`: todas as do carrinho; de novo: nenhuma */
  assert.deepStrictEqual(ok(s.liberarCaixas({ numero: 1, pendentes: pend, quem: 'bia', agora: agora() })).liberou.map((x) => x.caixa), ['CAR-1-01']);
  assert.deepStrictEqual([ok(s.liberarCaixas({ numero: 1, pendentes: pend, quem: 'bia', agora: agora() })).liberou, ok(s.carrinhosEmUso({ pendentes: pend })).presas], [[], {}]);
  /* o arquivo que não grava: nada liberado (a 01 de outra lista, de novo travada) */
  { const L5 = ok(s.criarLista({ pedidos: [ped('106', [{ sku: 'P1', qtd: 1 }])], pendentes: pend, carrinho: { numero: 3, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(caixas(L5), ['106:CAR-3-01', '102:CAR-3-02<']);
    ok(s.bipar({ id: L5.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip-emb'), quem: 'ana', agora: agora() }));
    ok(s.colocar({ id: L5.id, sku: 'P1', caixa: 'CAR-3-01', envio: env('col-emb'), quem: 'ana', agora: agora() }));
    ok(s.encerrar({ id: L5.id, quem: 'ana', agora: agora() }));
    const trava = arqS + '.tmp-' + process.pid; fs.mkdirSync(trava);
    r = s.liberarCaixas({ numero: 3, pendentes: pend, quem: 'bia', agora: agora() });
    fs.rmdirSync(trava);
    assert.deepStrictEqual([r.st, trav(ok(s.carrinhosEmUso({ pendentes: pend })).presas[3])], [500, ['CAR-3-01>106']], 'não gravou: continua travada'); }

  /* (Codex #1248, 2º acerto) o pedido que SUMIU da fila sem checkout (cancelado/apagado no Bling) segue travado até o 🔓; o finalizado solta */
  { let fin = new Set(); const s2 = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false, finalizados: () => fin });
    const semFila = pend.filter((x) => x !== '106');
    assert.deepStrictEqual(trav(ok(s2.carrinhosEmUso({ pendentes: semFila })).presas[3]), ['CAR-3-01>106'], 'sumiu sem checkout: segue travada');
    assert.deepStrictEqual(trav(ok(s.carrinhosEmUso({ pendentes: semFila })).presas[3]), [], 'sem a lista dos finalizados: só a fila (como antes)');
    /* (o finalizado solta — e de vez: o bloco do acerto, abaixo, com o pedido reaberto) */
    /* (13/12 — Codex, revisão de 13/12, item 2.5) a lista dos finalizados que NÃO LEU não é "ninguém finalizou" nem "sem lista": a caixa com
       peça continua travada e a resposta diz que faltou a prova (antes: valia só a fila, e a caixa do cancelado soltava — o caso inteiro
       em scripts/teste-galpao-carrinho-sem-prova.js) */
    fin = null;
    r = ok(s2.carrinhosEmUso({ pendentes: semFila }));
    assert.deepStrictEqual([trav(r.presas[3]), r.sem_prova], [['CAR-3-01>106'], true], 'a lista dos finalizados que não leu: segue travada, e a resposta diz');
    fin = new Set();
    /* (3º acerto) o 🔓 solta só o que a pessoa viu: o pedido trocado na caixa depois da confirmação continua travado */
    r = s2.liberarCaixas({ numero: 3, confirmadas: [], pendentes: semFila, quem: 'bia', agora: agora() });
    assert.deepStrictEqual([r.ok, r.st], [false, 400]);
    r = ok(s2.liberarCaixas({ numero: 3, confirmadas: [{ caixa: 'CAR-3-01', pedido: '999' }], pendentes: semFila, quem: 'bia', agora: agora() }));
    assert.deepStrictEqual([r.liberou, trav(ok(s2.carrinhosEmUso({ pendentes: semFila })).presas[3])], [[], ['CAR-3-01>106']], 'outro pedido na caixa: não solta');
    r = ok(s2.liberarCaixas({ numero: 3, confirmadas: [{ caixa: 'CAR-3-01', pedido: '106' }, { caixa: 'CAR-3-02', pedido: '102' }], pendentes: semFila, quem: 'bia', agora: agora() }));
    assert.deepStrictEqual([r.liberou.map((x) => x.caixa), trav(ok(s2.carrinhosEmUso({ pendentes: semFila })).presas[3])], [['CAR-3-01'], []], 'o confirmado solta'); }

  /* (Codex #1248, acerto) A CAIXA QUE O CHECKOUT ESVAZIOU FICA LIBERADA DE VEZ: a soltura fica gravada na lista — o pedido REABERTO no
     checkout (sai dos finalizados, volta pra fila) não prende de novo a caixa. E a lista fechada com caixa OCUPADA não sai do arquivo
     com o tempo (a de mais de 30 dias sem caixa ocupada, sai) */
  { const arqC = path.join(tmp, 'c', 'galpao-separacao.json');
    let fin = new Set();
    const sc = GS.criar({ arquivo: arqC, estoque: e, ehDefeito: () => false, finalizados: () => fin });
    const LC = ok(sc.criarLista({ pedidos: [ped('301', [{ sku: 'P1', qtd: 1 }]), ped('302', [{ sku: 'P2', qtd: 1 }])], pendentes: ['301', '302'], carrinho: { numero: 4, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(caixas(LC), ['301:CAR-4-01', '302:CAR-4-02']);
    ok(sc.bipar({ id: LC.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip-c'), quem: 'ana', agora: agora() }));
    ok(sc.colocar({ id: LC.id, sku: 'P1', caixa: 'CAR-4-01', envio: env('col-c'), quem: 'ana', agora: agora() }));
    ok(sc.bipar({ id: LC.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: env('bip-c'), quem: 'ana', agora: agora() }));
    assert.strictEqual(ok(sc.colocar({ id: LC.id, sku: 'P2', caixa: 'CAR-4-02', envio: env('col-c'), quem: 'ana', agora: agora() })).lista.estado, 'concluida', 'tudo posto: concluída');
    assert.deepStrictEqual(trav(ok(sc.carrinhosEmUso({ pendentes: ['301', '302'] })).presas[4]), ['CAR-4-01>301', 'CAR-4-02>302']);
    /* o 301 finalizado no checkout: a 01 solta — e fica gravado que foi o checkout */
    fin = new Set(['301']);
    assert.deepStrictEqual(trav(ok(sc.carrinhosEmUso({ pendentes: ['302'] })).presas[4]), ['CAR-4-02>302'], 'finalizado: a 01 solta');
    const marca = (JSON.parse(fs.readFileSync(arqC, 'utf8')).listas[LC.id].liberadas || {})['CAR-4-01'] || {};
    assert.deepStrictEqual([marca.checkout, marca.quem, typeof marca.em], [true, null, 'string'], 'a soltura pelo checkout fica gravada');
    /* REABERTO no checkout (volta pra fila, sai dos finalizados): a 01 não volta a travar */
    fin = new Set();
    assert.deepStrictEqual(trav(ok(sc.carrinhosEmUso({ pendentes: ['301', '302'] })).presas[4]), ['CAR-4-02>302'], 'reaberto: a 01 não trava de novo');
    /* a caixa que o checkout esvaziou e uma lista NOVA já usou (sem ninguém abrir a tela dos carrinhos no meio): o pedido de antes,
       reaberto, não prende a caixa que agora é do outro */
    { const L5 = ok(sc.criarLista({ pedidos: [ped('401', [{ sku: 'P1', qtd: 1 }])], pendentes: ['401'], carrinho: { numero: 5, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
      ok(sc.bipar({ id: L5.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip-c'), quem: 'ana', agora: agora() }));
      ok(sc.colocar({ id: L5.id, sku: 'P1', caixa: 'CAR-5-01', envio: env('col-c'), quem: 'ana', agora: agora() }));
      fin = new Set(['401']);
      const L6 = ok(sc.criarLista({ pedidos: [ped('402', [{ sku: 'P1', qtd: 1 }])], pendentes: ['402'], carrinho: { numero: 5, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
      assert.deepStrictEqual(caixas(L6), ['402:CAR-5-01'], 'o 401 finalizado: a 01 vai pro 402');
      fin = new Set();
      ok(sc.encerrar({ id: L6.id, quem: 'ana', agora: agora() }));
      assert.deepStrictEqual(trav(ok(sc.carrinhosEmUso({ pendentes: ['401', '402'] })).presas[5]), [], 'o 401 reaberto não prende a 01 de novo');
      /* o 402 (nada posto na caixa) finalizado: não ganha a marca — o checkout não diz "já tirada da caixa" de uma caixa vazia */
      fin = new Set(['402']); ok(sc.carrinhosEmUso({ pendentes: ['401'] }));
      assert.strictEqual('liberada' in GS.caixasDoPedido(arqC, '402').caixas.find((c) => c.lista === L6.id), false, 'a caixa sem peça posta não é marcada');
      fin = new Set(); }
    /* (Codex #1249) o único pedido do carrinho finalizado, o 🔓 roda ANTES de qualquer leitura da lista dos carrinhos: não sobra caixa
       a liberar, mas a soltura do checkout tem que ser gravada — o pedido reaberto não prende a caixa de novo */
    { const L7 = ok(sc.criarLista({ pedidos: [ped('501', [{ sku: 'P1', qtd: 1 }])], pendentes: ['501'], carrinho: { numero: 6, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
      ok(sc.bipar({ id: L7.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip-c'), quem: 'ana', agora: agora() }));
      ok(sc.colocar({ id: L7.id, sku: 'P1', caixa: 'CAR-6-01', envio: env('col-c'), quem: 'ana', agora: agora() }));
      fin = new Set(['501']);
      assert.deepStrictEqual(ok(sc.liberarCaixas({ numero: 6, pendentes: [], quem: 'ana', agora: agora() })).liberou, [], 'já livre: nada a liberar');
      fin = new Set();
      assert.deepStrictEqual(trav(ok(sc.carrinhosEmUso({ pendentes: ['501'] })).presas[6]), [], 'o 🔓 sem nada a liberar gravou a soltura: reaberto, não trava de novo'); }
    /* (Codex #1249) a soltura do checkout que NÃO gravou não vira sucesso no carrinhosEmUso (a vizinha usaria a caixa como livre e o
       pedido reaberto a prenderia de novo): erro de gravar; passada a falha, a próxima chamada marca e grava */
    { const L9 = ok(sc.criarLista({ pedidos: [ped('801', [{ sku: 'P1', qtd: 1 }])], pendentes: ['801'], carrinho: { numero: 8, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
      ok(sc.bipar({ id: L9.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip-c'), quem: 'ana', agora: agora() }));
      ok(sc.colocar({ id: L9.id, sku: 'P1', caixa: 'CAR-8-01', envio: env('col-c'), quem: 'ana', agora: agora() }));
      fin = new Set(['801']);
      const ren = fs.renameSync; fs.renameSync = () => { throw new Error('disco cheio'); };
      let rf; try { rf = sc.carrinhosEmUso({ pendentes: ['801'] }); } finally { fs.renameSync = ren; }
      assert.deepStrictEqual([rf.ok, rf.erro], [false, 'não consegui gravar a lista de separação'], 'a soltura que não gravou: erro, não "livre"');
      assert.deepStrictEqual(trav(ok(sc.carrinhosEmUso({ pendentes: ['801'] })).presas[8]), [], 'passada a falha, marca e grava');
      fin = new Set();
      assert.deepStrictEqual(trav(ok(sc.carrinhosEmUso({ pendentes: ['801'] })).presas[8]), [], 'a soltura ficou gravada: o 801 reaberto não prende a caixa'); }
    /* (Codex #1249) a lista nova que NÃO sai (todas travadas, 409) também grava a soltura que o checkout marcou: o 702 finalizado, a
       lista com o carrinho de 1 caixa (a 01 do 701) recusada — o 702 reaberto não prende a 02 */
    { const L8 = ok(sc.criarLista({ pedidos: [ped('701', [{ sku: 'P1', qtd: 1 }]), ped('702', [{ sku: 'P1', qtd: 1 }])], pendentes: ['701', '702'], carrinho: { numero: 7, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
      ok(sc.bipar({ id: L8.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 2, envio: env('bip-c'), quem: 'ana', agora: agora() }));
      ok(sc.colocar({ id: L8.id, sku: 'P1', caixa: 'CAR-7-01', envio: env('col-c'), quem: 'ana', agora: agora() }));
      ok(sc.colocar({ id: L8.id, sku: 'P1', caixa: 'CAR-7-02', envio: env('col-c'), quem: 'ana', agora: agora() }));
      fin = new Set(['702']);
      const r9 = sc.criarLista({ pedidos: [ped('703', [{ sku: 'P1', qtd: 1 }])], pendentes: ['701', '703'], carrinho: { numero: 7, caixas: 1 }, quem: 'ana', agora: agora() });
      assert.deepStrictEqual([r9.ok, r9.st], [false, 409], 'o carrinho com 1 caixa (a 01 do 701): todas travadas');
      fin = new Set();
      assert.deepStrictEqual(trav(ok(sc.carrinhosEmUso({ pendentes: ['701', '702'] })).presas[7]), ['CAR-7-01>701'], 'a lista que não saiu gravou a marca: o 702 reaberto não prende a 02'); }
    /* 40 dias depois, uma gravação qualquer: a lista com a 02 ocupada (o 302 nunca passou pelo checkout) fica — e a 02 segue travada */
    t += 40 * 86400000;
    ok(sc.criarLista({ pedidos: [ped('303', [{ sku: 'P1', qtd: 1 }])], pendentes: ['301', '302', '303'], quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([LC.id in JSON.parse(fs.readFileSync(arqC, 'utf8')).listas, trav(ok(sc.carrinhosEmUso({ pendentes: ['301', '302', '303'] })).presas[4])], [true, ['CAR-4-02>302']],
      'a de mais de 30 dias com caixa ocupada fica no arquivo (e trava)');
    /* 🔓 a 02: nada mais ocupado — a próxima gravação tira a lista velha */
    ok(sc.liberarCaixas({ numero: 4, confirmadas: [{ caixa: 'CAR-4-02', pedido: '302' }], pendentes: ['301', '302', '303'], quem: 'bia', agora: agora() }));
    ok(sc.criarLista({ pedidos: [ped('304', [{ sku: 'P1', qtd: 1 }])], pendentes: ['301', '302', '303', '304'], quem: 'ana', agora: agora() }));
    assert.strictEqual(LC.id in JSON.parse(fs.readFileSync(arqC, 'utf8')).listas, false, 'sem caixa ocupada: a de mais de 30 dias sai'); }

  /* ═══ B — as rotas ═══ */
  ok(CAR.salvar({ numero: 1, caixas: 3, quem: 'diego' })); ok(CAR.salvar({ numero: 2, caixas: 2, quem: 'diego' }));
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  let viz = null, pedidosHoje = [], filaQueda = false;
  const dir = path.join(tmp, 'b');
  const h = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => (filaQueda ? null : { ok: true, pedidos: pedidosHoje }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }),
    erroDaPlanta: () => null, ehDefeito: () => false, agora, vizinha: () => viz });
  const pedir = async (method, rota, corpo) => { const res = {}; await h({ headers: { cookie: 'ana' }, corpo }, res, new URL('http://x/g' + rota), method); return res; };
  const eb = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), sb = GS.criar({ arquivo: path.join(dir, 'galpao-separacao.json'), estoque: eb, ehDefeito: () => false });
  ok(eb.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 20, quem: 'conta', agora: agora() }));
  pedidosHoje = [ped('201', [{ sku: 'P1', qtd: 1 }])];
  /* a lista do 201 no carrinho 1, tudo posto e concluída: a caixa 01 espera o checkout */
  r = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.deepStrictEqual([r.st, caixas(r.corpo.lista)], [200, ['201:CAR-1-01']]);
  const idB = r.corpo.lista.id;
  ok(sb.bipar({ id: idB, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: env('bip-rota'), quem: 'ana', agora: agora() }));
  ok(sb.colocar({ id: idB, sku: 'P1', caixa: 'CAR-1-01', envio: env('col-rota'), quem: 'ana', agora: agora() }));
  /* a vizinha com a 02 do carrinho 1 travada */
  let liberouDela = null;
  viz = { nome: 'GOOD', separacao: { carrinhosEmUso: () => ({ ok: true, em_uso: {}, presas: { 1: [{ caixa: 'CAR-1-02', numero: 'G9', pedido: '9' }] } }),
    liberarCaixas: (o) => { liberouDela = o; return { ok: true, liberou: [{ caixa: 'CAR-1-02', numero: 'G9', pedido: '9' }] }; } } };
  r = await pedir('GET', '/separar-carrinhos');
  assert.deepStrictEqual([r.st, r.corpo.carrinhos.map((c) => [c.numero, c.em_uso, c.presas])], [200, [[1, null, [{ caixa: 'CAR-1-01', numero: 'N201', pedido: '201' }, { caixa: 'CAR-1-02', numero: 'G9', pedido: '9', empresa: 'GOOD' }]], [2, null, undefined]]],
    'as travadas daqui e da vizinha (o carrinho é do galpão)');
  /* criar com o carrinho 1: só a 03 (a 01 daqui e a 02 da vizinha travadas) */
  pedidosHoje = [ped('201', [{ sku: 'P1', qtd: 1 }]), ped('202', [{ sku: 'P1', qtd: 1 }]), ped('203', [{ sku: 'P1', qtd: 1 }])];
  r = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.deepStrictEqual([r.st, caixas(r.corpo.lista), r.corpo.lista.carrinho.presas], [200, ['202:CAR-1-03'], ['CAR-1-01', 'CAR-1-02']]);
  ok(sb.cancelar({ id: r.corpo.lista.id, quem: 'ana', agora: agora() }));
  /* a fila que não leu: a tela dos carrinhos diz (nunca "tudo livre") */
  filaQueda = true;
  r = await pedir('GET', '/separar-carrinhos');
  assert.deepStrictEqual([r.st, r.corpo.erro], [500, 'não consegui ler a fila do checkout — não dá pra saber que caixa do carrinho ainda espera a embalagem']);
  r = await pedir('POST', '/separar-caixas-liberar', { numero: 1 });
  assert.deepStrictEqual([r.st, r.corpo.erro, liberouDela], [503, 'não consegui ler a fila do checkout — nada foi liberado, tente de novo', null]);
  filaQueda = false;
  /* 🔓 liberar: as daqui e as da vizinha */
  r = await pedir('POST', '/separar-caixas-liberar', { numero: 1 });
  assert.deepStrictEqual([r.st, r.corpo.liberou, liberouDela], [200, [{ caixa: 'CAR-1-01', numero: 'N201', pedido: '201' }, { caixa: 'CAR-1-02', numero: 'G9', pedido: '9', empresa: 'GOOD' }], { numero: 1, quem: 'ana' }]);
  assert.strictEqual(GS.caixasDoPedido(path.join(dir, 'galpao-separacao.json'), '201').caixas[0].liberada.quem, 'ana');
  /* a vizinha que não liberou: diz (as daqui foram) */
  viz.separacao.liberarCaixas = () => ({ ok: false, erro: 'não consegui gravar a lista de separação' });
  r = await pedir('POST', '/separar-caixas-liberar', { numero: 1 });
  assert.deepStrictEqual([r.st, r.corpo.erro], [409, 'não deu pra liberar as caixas da GOOD (não consegui gravar a lista de separação)']);
  /* a vizinha de antes desta versão (sem as travadas, sem o liberar): nada dela, e o liberar daqui segue */
  viz = { nome: 'GOOD', separacao: { carrinhosEmUso: () => ({ ok: true, em_uso: {} }) } };
  r = await pedir('GET', '/separar-carrinhos');
  assert.deepStrictEqual([r.st, r.corpo.carrinhos.map((c) => c.presas)], [200, [undefined, undefined]]);
  r = await pedir('POST', '/separar-caixas-liberar', { numero: 2 });
  assert.deepStrictEqual([r.st, r.corpo], [200, { ok: true, liberou: [] }]);

  _fim = true;
  console.log('ok — o carrinho até a embalagem: encerrar com peça na mão é recusado; a caixa com o pedido ainda no checkout fica travada e a lista (e a onda) usa as outras, pela medida; as travadas da vizinha também; o 🔓 libera e o checkout continua achando o pedido pela caixa; as rotas');
})().catch((er) => { console.error(er); process.exit(1); });
