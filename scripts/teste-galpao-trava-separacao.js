'use strict';
/* A TRAVA DO WMS NO CHECKOUT (07/12/2026). O dono: "Não se libera pedido sem q o produto do pedido tenha sido separado seguindo o
   wms separação. A não ser q não tenha WMS. Se tiver sem WMS, manda o funcionário informar e só depois libera". A saída (escolhida
   por mim, dita a ele): só o admin libera, com o motivo.
   A. a peça (lib/galpao-separacao › separacaoDoPedido), sobre listas de verdade: sem lista; o que falta; as peças iguais servem a
      quem precisa, e as dos finalizados saíram com eles; a quantidade quebrada e o sem SKU não travam; a lista cancelada não
      conta; o resto da encerrada que veio noutra lista soma (o grupo); o fora do WMS que não foi contado trava; a linha de antes
      do por_pedido; o arquivo que não lê não libera; (Codex #1173) o "(sem SKU)" da separação de produção é o sem SKU — na lista
      nova e na de antes (não trava, não segura a lista, não se conta, não volta como produto)
   B. as rotas (lib/checkout/rotas-galpao-separacao): /separar-do-pedido (o painel pergunta) — a hora da trava gravada na 1ª
      pergunta; o pedido de antes dela, o Full do ML (também o que o ciclo já despachou — Codex #1173) e o liberado passam —;
      /separar-liberar (só admin, com o motivo, registrado);
      a trava da finalização (409 com o que falta; o arquivo ilegível: 503 e não é recriado)
   C. a finalização (lib/checkout/rotas-conferido): com a trava que recusa, nada é gravado nem movido; a que estoura não finaliza;
      o Full que o ciclo já despachou passa como Full; sem a trava (a AMB), como antes
   D. o painel (lib/checkout/painel/painel-trava-separacao.js, executado): o finalizar() pergunta antes de imprimir; o quadro diz o
      que falta e manda pro 📍 Pela posição; o admin libera com o motivo; quem não é admin só fecha; o WMS desligado não pergunta;
      (Codex #1173) outro pedido aberto enquanto ela respondia: não segue
   E. a ligação: a finalização recebe a trava da separação desta empresa — e a empresa com o galpão desligado, nenhuma */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-trava-'));
process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* segue */ } });
let t = Date.UTC(2026, 11, 7, 12, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const ped = (id, itens) => ({ id, numero: String(id), marketplace: 'ml', itens });
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

(async () => {
  /* ═══ A — a peça ═══ */
  const arqE = path.join(dir, 'galpao-estoque.json'), arqS = path.join(dir, 'galpao-separacao.json');
  const e = GE.criar({ arquivo: arqE }), s = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false });
  const sep = (id, fin) => GS.separacaoDoPedido(arqS, id, fin);
  assert.deepStrictEqual(sep('101', []), { ok: true, separado: false, sem_lista: true, falta: [] }, 'sem arquivo: nenhuma lista');
  ok(e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 5, quem: 'joao', agora: agora() }));
  ok(e.definir({ endereco: 'A-01-01-02', sku: 'P2', qtd: 2, quem: 'joao', agora: agora() }));
  const L1 = ok(s.criarLista({ pedidos: [ped(101, [{ sku: 'P1', qtd: 2, descricao: 'Peça 1' }, { sku: 'P2', qtd: 1 }]), ped(102, [{ sku: 'P1', qtd: 1 }]),
    ped(103, [{ sku: 'M', qtd: 1.5, descricao: 'Metro' }, { sku: '', descricao: 'sem SKU', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(sep('999', []), { ok: true, separado: false, sem_lista: true, falta: [] }, 'o pedido que não está em lista nenhuma');
  assert.deepStrictEqual(sep('101', []), { ok: true, separado: false, falta: [{ sku: 'P1', descricao: 'Peça 1', precisa: 2, pego: 0 }, { sku: 'P2', descricao: '', precisa: 1, pego: 0 }] }, 'nada pego');
  assert.deepStrictEqual(sep('103', []), { ok: true, separado: true, falta: [] }, 'a quantidade quebrada e o sem SKU não travam (pegam como hoje)');
  const bip = (L, end, sku, q, env) => ok(s.bipar({ id: L.id, endereco: end, sku, qtd: q, envio: env, quem: 'ana', agora: agora() }));
  /* (Codex #1173) o sem SKU como a separação de PRODUÇÃO manda (lib/checkout/separacao: '(sem SKU)'): é o sem SKU, não um produto
     com esse código — a lista o guarda sem chave, sem nada pra contar, e ele não trava; e a lista criada antes disso, com a chave
     '(SEM SKU)', também não (nem conta, nem volta na próxima, nem se conta na posição) */
  { const CD = path.join(dir, 'cache-sem-sku'); fs.mkdirSync(path.join(CD, '131'), { recursive: true });
    fs.writeFileSync(path.join(CD, '131', 'pedido.json'), JSON.stringify({ numero: '131', marketplace: 'ml', itens: [{ sku: '', descricao: 'sem código', qtd: 2 }, { sku: 'P1', qtd: 1 }] }));
    const lerJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (er) { return d; } };
    const SP = require('../lib/checkout/separacao').criarSeparacao({ CACHE_DIR: CD, CONFERIDOS_FILE: path.join(CD, 'conf.json'), readJson: lerJ,
      manifest: () => ({ 131: { tem_etiqueta: true } }), locCache: () => ({}) });
    const doCheckout = SP.montarSeparacaoPorPedido(null).pedidos;
    assert.deepStrictEqual(doCheckout.map((p) => p.itens.map((x) => x.sku).sort()), [['(sem SKU)', 'P1']], 'a separação de produção manda o "(sem SKU)"');
    const L9 = ok(s.criarLista({ pedidos: doCheckout.map((p) => ({ id: '131', numero: p.numero, marketplace: p.marketplace, itens: p.itens })), quem: 'ana', agora: agora() })).lista;
    const sem = L9.linhas.find((ln) => ln.sku === '(sem SKU)');
    assert.deepStrictEqual([sem && sem.chave, sem && sem.sem_posicao, L9.a_contar], ['', 2, 0], 'na lista: sem chave, fora da posição, nada pra contar');
    assert.deepStrictEqual(s.realocar({ id: L9.id, sku: '(sem SKU)', conferir: true, quem: 'ana', agora: agora() }).erro, 'esse produto não está nesta lista', 'não se conta na posição');
    const b9 = bip(L9, 'A-01-01-01', 'P1', 1, 'bip-trava-sem1');
    assert.deepStrictEqual([sep('131', []), b9.lista.estado], [{ ok: true, separado: true, falta: [] }, 'concluida'], 'o P1 pego: a lista fecha (o sem SKU não segura) e ele não trava');
    /* a lista criada antes do conserto (a chave '(SEM SKU)' no arquivo): igual */
    const d = JSON.parse(fs.readFileSync(arqS, 'utf8'));
    d.listas.LV = { id: 'LV', criada_em: new Date(agora()).toISOString(), quem: 'ana', estado: 'aberta', pedidos: [{ id: '132', numero: '132' }],
      linhas: [{ chave: '(SEM SKU)', sku: '(sem SKU)', descricao: '', ean: '', qtd: 1, pegar: [], sem_posicao: 1, por_pedido: { 132: 1 } }] };
    fs.writeFileSync(arqS, JSON.stringify(d));
    assert.deepStrictEqual([sep('132', []), s.ver({ id: 'LV' }).lista.a_contar, s.realocar({ id: 'LV', sku: '(sem SKU)', conferir: true, quem: 'ana', agora: agora() }).erro],
      [{ ok: true, separado: true, falta: [] }, 0, 'esse produto não está nesta lista'], 'a de antes: não trava, nada pra contar, não se conta');
    ok(s.encerrar({ id: 'LV', quem: 'ana', agora: agora() }));
    const L10 = ok(s.criarLista({ pedidos: [ped(133, [{ sku: 'P2', qtd: 1 }])], pendentes: ['132', '133'], quem: 'ana', agora: agora() })).lista;
    assert.ok(!L10.linhas.some((ln) => ln.chave === '(SEM SKU)' || ln.sku === '(sem SKU)'), 'e não volta na próxima como produto: ' + JSON.stringify(L10.linhas.map((x) => x.sku)));
    ok(s.cancelar({ id: L10.id, quem: 'ana', agora: agora() })); }
  bip(L1, 'A-01-01-01', 'P1', 2, 'bip-trava-0001');
  assert.deepStrictEqual(sep('101', []).falta, [{ sku: 'P2', descricao: '', precisa: 1, pego: 0 }], 'o P1 pego; falta o P2');
  /* as peças são iguais: as 2 pegas servem ao 101 ou ao 102 — o finalizado leva as dele */
  assert.deepStrictEqual([sep('102', []).separado, sep('102', ['101']).falta], [true, [{ sku: 'P1', descricao: 'Peça 1', precisa: 1, pego: 0 }]], 'o 101 finalizado levou as 2 do P1');
  bip(L1, 'A-01-01-02', 'P2', 1, 'bip-trava-0002');
  assert.deepStrictEqual(sep('101', []), { ok: true, separado: true, falta: [] }, 'tudo pego');
  bip(L1, 'A-01-01-01', 'P1', 1, 'bip-trava-0003');
  assert.deepStrictEqual([sep('101', []).separado, sep('102', ['101']).separado], [true, true], 'as 3 do P1: dá pros dois');
  /* a lista cancelada não conta */
  const L2 = ok(s.criarLista({ pedidos: [ped(104, [{ sku: 'P1', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  ok(s.cancelar({ id: L2.id, quem: 'ana', agora: agora() }));
  assert.strictEqual(sep('104', []).sem_lista, true, 'a cancelada não conta');
  /* o resto da encerrada que veio noutra lista: o grupo soma */
  ok(e.definir({ endereco: 'A-01-02-01', sku: 'P3', qtd: 9, quem: 'joao', agora: agora() }));
  const L3 = ok(s.criarLista({ pedidos: [ped(105, [{ sku: 'P3', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
  bip(L3, 'A-01-02-01', 'P3', 1, 'bip-trava-0004');
  ok(s.encerrar({ id: L3.id, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(sep('105', []).falta, [{ sku: 'P3', descricao: '', precisa: 3, pego: 1 }], 'encerrada com 1 de 3');
  const L4 = ok(s.criarLista({ pedidos: [], pendentes: ['105'], quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(L4.linhas.map((ln) => ln.sku + ':' + ln.qtd), ['P3:2'], 'o resto veio na próxima');
  bip(L4, 'A-01-02-01', 'P3', 2, 'bip-trava-0005');
  assert.deepStrictEqual(sep('105', []), { ok: true, separado: true, falta: [] }, 'as duas listas somam');
  /* o fora do WMS que não foi contado trava (07/12: ele se conta na posição e se separa pela lista) */
  ok(s.criarLista({ pedidos: [ped(106, [{ sku: 'NAOCONTADO', qtd: 1 }])], quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(sep('106', []).falta, [{ sku: 'NAOCONTADO', descricao: '', precisa: 1, pego: 0 }]);
  /* o mesmo produto inteiro num pedido e quebrado noutro: a linha é quebrada (pega como hoje) — não trava o pedido do inteiro */
  ok(s.criarLista({ pedidos: [ped(121, [{ sku: 'MX', qtd: 2 }]), ped(122, [{ sku: 'MX', qtd: 1.5 }])], quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([sep('121', []).separado, sep('122', []).separado], [true, true], 'a linha quebrada não trava nenhum dos dois');
  /* o grupo passa pela lista que não tem o pedido: o 201 e o 202 numa lista encerrada sem nada pego; o resto do 202 (só ele na fila
     quando a próxima nasceu) foi pego noutra — a peça é igual, serve ao 201 (quem finalizar primeiro leva) */
  ok(e.definir({ endereco: 'A-01-03-01', sku: 'P6', qtd: 5, quem: 'joao', agora: agora() }));
  const L5 = ok(s.criarLista({ pedidos: [ped(201, [{ sku: 'P6', qtd: 1 }]), ped(202, [{ sku: 'P6', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  ok(s.encerrar({ id: L5.id, quem: 'ana', agora: agora() }));
  const L6 = ok(s.criarLista({ pedidos: [], pendentes: ['202'], quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(L6.linhas.map((ln) => ln.sku + ':' + ln.qtd), ['P6:1']);
  assert.deepStrictEqual(sep('201', []).falta, [{ sku: 'P6', descricao: '', precisa: 1, pego: 0 }]);
  bip(L6, 'A-01-03-01', 'P6', 1, 'bip-trava-0006');
  assert.deepStrictEqual([sep('201', []).separado, sep('201', ['202']).separado], [true, false], 'a peça do grupo serve ao 201 — até o 202 sair com ela');
  /* os finalizados levam as deles: 1 peça pra dois pedidos */
  ok(e.definir({ endereco: 'A-01-03-02', sku: 'P5', qtd: 1, quem: 'joao', agora: agora() }));
  const L7 = ok(s.criarLista({ pedidos: [ped(301, [{ sku: 'P5', qtd: 1 }]), ped(302, [{ sku: 'P5', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
  bip(L7, 'A-01-03-02', 'P5', 1, 'bip-trava-0007');
  /* a linha de antes do por_pedido (a lista de 05/12): tudo pego e nada pra contar */
  { const d = JSON.parse(fs.readFileSync(arqS, 'utf8'));
    d.listas.velha = { id: 'velha', estado: 'aberta', pedidos: [{ id: '107' }], linhas: [{ chave: 'P9', sku: 'P9', descricao: 'Nove', sem_posicao: 0, pegar: [{ endereco: 'A-01-01-01', qtd: 2, pegou: 1, falta: 0 }] }] };
    const arqV = path.join(dir, 'velha.json'); fs.writeFileSync(arqV, JSON.stringify(d));
    assert.deepStrictEqual(GS.separacaoDoPedido(arqV, '107', []).falta, [{ sku: 'P9', descricao: 'Nove', precisa: 2, pego: 1 }]);
    d.listas.velha.linhas[0].pegar[0].pegou = 2; fs.writeFileSync(arqV, JSON.stringify(d));
    assert.strictEqual(GS.separacaoDoPedido(arqV, '107', []).separado, true);
    d.listas.velha.linhas[0].sem_posicao = 1; fs.writeFileSync(arqV, JSON.stringify(d));
    assert.deepStrictEqual(GS.separacaoDoPedido(arqV, '107', []).falta, [{ sku: 'P9', descricao: 'Nove', precisa: 3, pego: 2 }], 'o fora do WMS sem contar trava (também na linha de antes)'); }
  /* (v124 — revisão de 08/12) A COMPOSIÇÃO DE AGORA: "a lista foi criada para uma unidade e essa unidade foi separada. Depois,
     atualizei o pedido em cache para três unidades. A finalização aceitou". O que o pedido precisa é o de agora: a mais (ou o
     produto que a lista não tem) trava com `mudou`; a próxima lista leva a diferença, e o que já foi separado vale */
  { const aE = path.join(dir, 'm-estoque.json'), aS = path.join(dir, 'm-separacao.json');
    const em = GE.criar({ arquivo: aE }), sm = GS.criar({ arquivo: aS, estoque: em, ehDefeito: () => false });
    ok(em.definir({ endereco: 'B-01-01-01', sku: 'Q1', qtd: 10, quem: 'joao', agora: agora() }));
    ok(em.definir({ endereco: 'B-01-01-02', sku: 'Q2', qtd: 10, quem: 'joao', agora: agora() }));
    const sp = (id, atual, fin) => GS.separacaoDoPedido(aS, id, fin || [], atual);
    const M1 = ok(sm.criarLista({ pedidos: [ped(501, [{ sku: 'Q1', qtd: 1, descricao: 'Quadro' }]), ped(502, [{ sku: 'Q1', qtd: 2 }, { sku: 'Q2', qtd: 1 }]), ped(503, [{ sku: 'Q1', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    ok(sm.bipar({ id: M1.id, endereco: 'B-01-01-01', sku: 'Q1', qtd: 4, envio: 'bip-mudou-0001', quem: 'ana', agora: agora() }));
    ok(sm.bipar({ id: M1.id, endereco: 'B-01-01-02', sku: 'Q2', qtd: 1, envio: 'bip-mudou-0002', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([sp('501', null).separado, sp('501', []).separado], [true, true], 'sem a composição de agora (ou sem itens): o que a lista guardou');
    ok(sm.criarLista({ pedidos: [ped(509, [{ sku: 'Q1', qtd: 1 }])], quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([sp('509', []).falta, sp('509', null).falta], [[{ sku: 'Q1', descricao: '', precisa: 1, pego: 0 }], [{ sku: 'Q1', descricao: '', precisa: 1, pego: 0 }]], 'sem itens não é "o pedido não precisa de nada"');
    /* o 501 passou de 1 pra 3 (com o 502 e o 503 finalizados: o 501 fica com o que sobra deles) */
    assert.deepStrictEqual(sp('501', [{ sku: 'q1', qtd: 3, ean: '789' }], ['502', '503']), { ok: true, separado: false, falta: [{ sku: 'Q1', descricao: 'Quadro', precisa: 3, pego: 1, mudou: true }] }, 'a mais: trava, com o mudou');
    assert.deepStrictEqual(sp('501', [{ sku: 'Q1', qtd: 1, ean: 'outro', descricao: 'outra foto' }], ['502', '503']).separado, true, 'o mesmo produto e quantidade (EAN, nome mudados): não trava');
    assert.deepStrictEqual(sp('502', [{ sku: 'Q1', qtd: 1 }], ['501', '503']).separado, true, 'a menos, com o da lista todo pego: passa');
    ok(em.definir({ endereco: 'B-01-02-01', sku: 'Q8', qtd: 3, quem: 'joao', agora: agora() })); ok(em.definir({ endereco: 'B-01-02-02', sku: 'Q9', qtd: 3, quem: 'joao', agora: agora() }));
    const M6 = ok(sm.criarLista({ pedidos: [ped(511, [{ sku: 'Q8', qtd: 1 }, { sku: 'Q9', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    ok(sm.bipar({ id: M6.id, endereco: 'B-01-02-01', sku: 'Q8', qtd: 1, envio: 'bip-mudou-0011', quem: 'ana', agora: agora() }));
    /* (Codex #1188) a menos continua o da lista, como antes desta versão: finalizar com menos deixaria a conta do grupo, a sobra das
       encerradas e a aprovação do estoque descontando o que o pedido não levou (anotado no NORTE-WMS) */
    assert.deepStrictEqual([sp('511', [{ sku: 'Q8', qtd: 1 }]).falta, sp('511', null).falta], [[{ sku: 'Q9', descricao: '', precisa: 1, pego: 0 }], [{ sku: 'Q9', descricao: '', precisa: 1, pego: 0 }]],
      'o produto que saiu do pedido (e não foi separado): ainda o da lista, sem o mudou');
    assert.deepStrictEqual(sp('503', [{ sku: 'Q1', qtd: 1 }, { sku: 'Q3', qtd: 2, descricao: 'Novo' }], []).falta, [{ sku: 'Q3', descricao: 'Novo', precisa: 2, pego: 0, mudou: true }], 'o produto que a lista não tem: trava');
    assert.deepStrictEqual(sp('503', [{ sku: 'Q1', qtd: 1 }, { sku: 'Q3', qtd: 1.5 }, { sku: '', qtd: 1 }, { sku: '(sem SKU)', qtd: 1 }], []).separado, true, 'o quebrado e o sem SKU de agora: não travam');
    assert.deepStrictEqual(sp('503', [{ sku: 'Q1', qtd: 1 }, { sku: 'Q7', qtd: 2 }, { sku: 'Q7', qtd: 0.5 }], []).separado, true, 'o produto novo quebrado em algum item: não trava');
    assert.deepStrictEqual(sp('501', [{ sku: 'Q1', qtd: 2 }, { sku: 'Q1', qtd: 0.5 }], ['502', '503']).separado, true, 'o produto quebrado em algum item: o que a lista guardou');
    /* a PRÓXIMA LISTA leva a diferença (o que já foi separado vale): o 501 com 3 do Q1 e o 503 com o Q3 novo; o 502, igual, não volta */
    const fila = [ped(501, [{ sku: 'Q1', qtd: 3, descricao: 'Quadro' }]), ped(502, [{ sku: 'Q1', qtd: 2 }, { sku: 'Q2', qtd: 1 }]), ped(503, [{ sku: 'Q1', qtd: 1 }, { sku: 'Q3', qtd: 2 }])];
    ok(em.definir({ endereco: 'B-01-01-03', sku: 'Q3', qtd: 5, quem: 'joao', agora: agora() }));
    const M2 = ok(sm.criarLista({ pedidos: fila, quem: 'ana', agora: agora() })).lista;
    const doArq = (L) => JSON.parse(fs.readFileSync(aS, 'utf8')).listas[L.id].linhas.map((ln) => ln.sku + ':' + ln.qtd + ':' + JSON.stringify(ln.por_pedido));   /* (o por_pedido fica no arquivo) */
    assert.deepStrictEqual([doArq(M2), M2.pedidos.map((x) => x.id + (x.mudou ? '*' : ''))],
      [['Q1:2:{"501":3}', 'Q3:2:{"503":2}'], ['501*', '503*']], 'só a diferença, com a precisão de agora; os pedidos que mudaram');
    assert.deepStrictEqual(sm.criarLista({ pedidos: fila, quem: 'ana', agora: agora() }).vazio, true, 'a diferença já está numa lista: não entra de novo');
    ok(sm.bipar({ id: M2.id, endereco: 'B-01-01-01', sku: 'Q1', qtd: 2, envio: 'bip-mudou-0003', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([sp('501', fila[0].itens, ['502', '503']), sp('503', fila[2].itens, [])].map((x) => [x.separado, x.falta]), [[true, []], [false, [{ sku: 'Q3', descricao: '', precisa: 2, pego: 0 }]]],
      'o 501 com as 3 (1 da primeira, 2 da nova); o Q3 do 503 ainda falta separar (sem o mudou: a lista já tem)');
    /* o que veio junto de uma encerrada não entra pela diferença (o resto vem por ela) — a diferença, na próxima */
    ok(em.definir({ endereco: 'B-01-01-04', sku: 'Q4', qtd: 9, quem: 'joao', agora: agora() }));
    const M3 = ok(sm.criarLista({ pedidos: [ped(601, [{ sku: 'Q4', qtd: 2 }])], quem: 'ana', agora: agora() })).lista;
    ok(sm.bipar({ id: M3.id, endereco: 'B-01-01-04', sku: 'Q4', qtd: 1, envio: 'bip-mudou-0004', quem: 'ana', agora: agora() }));
    ok(sm.encerrar({ id: M3.id, quem: 'ana', agora: agora() }));
    const M4 = ok(sm.criarLista({ pedidos: [ped(601, [{ sku: 'Q4', qtd: 5 }])], pendentes: ['601'], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(doArq(M4), ['Q4:1:{"601":2}'], 'o resto da encerrada (1), não a diferença');
    const M5 = ok(sm.criarLista({ pedidos: [ped(601, [{ sku: 'Q4', qtd: 5 }])], pendentes: ['601'], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(doArq(M5), ['Q4:3:{"601":5}'], 'na próxima, a diferença (de 2 pra 5)');
    /* a linha quebrada (outro pedido com metro) e a linha de antes do por_pedido não se comparam */
    ok(sm.criarLista({ pedidos: [ped(701, [{ sku: 'Q5', qtd: 1 }]), ped(702, [{ sku: 'Q5', qtd: 1.5 }])], quem: 'ana', agora: agora() }));
    assert.strictEqual(sm.criarLista({ pedidos: [ped(701, [{ sku: 'Q5', qtd: 4 }])], quem: 'ana', agora: agora() }).vazio, true, 'a linha quebrada: não compara');
    assert.strictEqual(sp('701', [{ sku: 'Q5', qtd: 4 }]).separado, true, 'na trava também (a linha quebrada pega como hoje)');
    const dv = JSON.parse(fs.readFileSync(aS, 'utf8'));
    dv.listas.velha = { id: 'velha', estado: 'aberta', criada_em: new Date(agora()).toISOString(), pedidos: [{ id: '801' }], linhas: [{ chave: 'Q6', sku: 'Q6', descricao: '', sem_posicao: 0, pegar: [{ endereco: 'B-01-01-01', qtd: 1, pegou: 1, falta: 0 }] }] };
    fs.writeFileSync(aS, JSON.stringify(dv));
    assert.deepStrictEqual([sm.criarLista({ pedidos: [ped(801, [{ sku: 'Q6', qtd: 3 }])], quem: 'ana', agora: agora() }).vazio, sp('801', [{ sku: 'Q6', qtd: 3 }]).separado], [true, true], 'a linha de antes do por_pedido: não compara'); }
  /* (Codex #1188) A PEÇA A MAIS NÃO SAI DAS DO GRUPO: A×1 e B×3 do mesmo produto, as 4 pegas; o A vira ×3. Com as do B ele não
     finaliza (o B, com as dele, sim); só a lista da diferença libera o A — e aí são 6 peças pegas pras 6 que saem. A linha da
     diferença leva o EAN do pedido (o código que não está no índice do catálogo só se bipa pelo EAN da linha) */
  { const aE = path.join(dir, 'g-estoque.json'), aS = path.join(dir, 'g-separacao.json');
    const em = GE.criar({ arquivo: aE }), sm = GS.criar({ arquivo: aS, estoque: em, ehDefeito: () => false });
    ok(em.definir({ endereco: 'C-01-01-01', sku: 'G1', qtd: 10, quem: 'joao', agora: agora() }));
    const sp = (id, atual, fin) => GS.separacaoDoPedido(aS, id, fin || [], atual);
    const L1 = ok(sm.criarLista({ pedidos: [ped(901, [{ sku: 'G1', qtd: 1, descricao: 'Gancho' }]), ped(902, [{ sku: 'G1', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
    ok(sm.bipar({ id: L1.id, endereco: 'C-01-01-01', sku: 'G1', qtd: 4, envio: 'bip-grupo-0001', quem: 'ana', agora: agora() }));
    const A3 = [{ sku: 'G1', qtd: 3, ean: '7890000000901' }];
    assert.deepStrictEqual(sp('901', A3), { ok: true, separado: false, falta: [{ sku: 'G1', descricao: 'Gancho', precisa: 3, pego: 1, mudou: true }] }, 'o A ×3 não finaliza com as peças do B');
    assert.strictEqual(sp('902', [{ sku: 'G1', qtd: 3 }]).separado, true, 'o B, com as 3 dele, finaliza');
    assert.deepStrictEqual(sp('901', A3, ['902']).falta, [{ sku: 'G1', descricao: 'Gancho', precisa: 3, pego: 1, mudou: true }], 'com o B finalizado, o A continua travado');
    const L2 = ok(sm.criarLista({ pedidos: [ped(901, A3)], quem: 'ana', agora: agora() })).lista;
    const lnD = JSON.parse(fs.readFileSync(aS, 'utf8')).listas[L2.id].linhas[0];
    assert.deepStrictEqual([lnD.qtd, lnD.por_pedido, lnD.ean], [2, { 901: 3 }, '7890000000901'], 'a diferença (2), com o EAN do pedido');
    ok(sm.bipar({ id: L2.id, endereco: 'C-01-01-01', sku: 'G1', qtd: 2, envio: 'bip-grupo-0002', quem: 'ana', agora: agora() }));
    assert.strictEqual(sp('901', A3, ['902']).separado, true, 'separada a diferença, o A finaliza (6 pegas, 6 saem)');
    assert.strictEqual(sp('902', [{ sku: 'G1', qtd: 3 }], ['901']).separado, true, 'e o B, depois do A, também (o A desconta as 3 de agora)'); }
  /* (Codex #1188, 4ª rodada) O QUE CRESCEU ESPERA A DIFERENÇA SER SEPARADA: A×1 e B×3, 4 pegas; o A vira ×3 e ganha a lista da
     diferença (2), ainda sem separar. Com as peças do B ele não finaliza — senão a diferença cancelada (ou encerrada sem separar)
     deixaria o B sair com peça não separada (6 saindo com 4 pegas), ou sem lista pra repor as dele */
  { const aE = path.join(dir, 'k-estoque.json'), aS = path.join(dir, 'k-separacao.json');
    const em = GE.criar({ arquivo: aE }), sm = GS.criar({ arquivo: aS, estoque: em, ehDefeito: () => false });
    ok(em.definir({ endereco: 'G-01-01-01', sku: 'K1', qtd: 20, quem: 'joao', agora: agora() }));
    const sp = (id, atual, fin) => GS.separacaoDoPedido(aS, id, fin || [], atual);
    const A3 = [{ sku: 'K1', qtd: 3 }], B3 = [{ sku: 'K1', qtd: 3 }];
    const montar = () => {
      const L = ok(sm.criarLista({ pedidos: [ped(1001, [{ sku: 'K1', qtd: 1 }]), ped(1002, B3)], quem: 'ana', agora: agora() })).lista;
      ok(sm.bipar({ id: L.id, endereco: 'G-01-01-01', sku: 'K1', qtd: 4, envio: 'bip-cresceu-' + L.id.slice(-6), quem: 'ana', agora: agora() }));
      return ok(sm.criarLista({ pedidos: [ped(1001, A3)], quem: 'ana', agora: agora() })).lista;
    };
    /* a diferença cancelada */
    let D = montar();
    assert.deepStrictEqual(sp('1001', A3).falta, [{ sku: 'K1', descricao: '', precisa: 3, pego: 1 }], 'o A com a diferença ainda sem separar: as do B não servem (sobra 1 pra ele)');
    assert.strictEqual(sp('1002', B3).separado, true, 'o B, com as 3 dele, finaliza');
    ok(sm.cancelar({ id: D.id, quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(sp('1001', A3, ['1002']).falta, [{ sku: 'K1', descricao: '', precisa: 3, pego: 1, mudou: true }], 'cancelada a diferença: o A volta pro "mudou" (nada sai a mais)');
    /* a diferença encerrada sem separar: o resto vai pro A, que ainda está na fila */
    fs.unlinkSync(aS);
    D = montar();
    ok(sm.encerrar({ id: D.id, quem: 'ana', agora: agora() }));
    assert.deepStrictEqual([sp('1002', B3).separado, sp('1001', A3, ['1002']).falta], [true, [{ sku: 'K1', descricao: '', precisa: 3, pego: 1 }]], 'o B finaliza; o A espera');
    const R = ok(sm.criarLista({ pedidos: [], pendentes: ['1001'], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(R.linhas.map((ln) => ln.qtd), [2], 'a próxima lista leva as 2 do A');
    ok(sm.bipar({ id: R.id, endereco: 'G-01-01-01', sku: 'K1', qtd: 2, envio: 'bip-cresceu-resto', quem: 'ana', agora: agora() }));
    assert.strictEqual(sp('1001', A3, ['1002']).separado, true, 'separadas: o A finaliza (6 pegas, 6 saem)'); }
  /* (v126, Codex #1188 5ª rodada) TRÊS CASOS QUE TRAVAVAM A MAIS (sem saída a não ser o admin liberar):
     (a) a reserva do pedido que cresceu vale só no produto que cresceu — o que ganhou o Y não espera os outros pedidos no X;
     (b) a diferença numa linha quebrada (outro pedido com metro: sem posição, pega como hoje) não se compara, como na lista nova;
     (c) a lista de um pedido que tem a lista da diferença não se cancela (tiraria a parte de antes da conta dele e nenhuma lista
         pediria de novo): encerra, e o que não foi bipado volta na próxima */
  { const aE = path.join(dir, 'n-estoque.json'), aS = path.join(dir, 'n-separacao.json');
    const em = GE.criar({ arquivo: aE }), sm = GS.criar({ arquivo: aS, estoque: em, ehDefeito: () => false });
    for (const [end, sku] of [['H-01-01-01', 'NX'], ['H-01-01-02', 'NY'], ['H-01-01-03', 'NZ'], ['H-01-01-04', 'NW']]) ok(em.definir({ endereco: end, sku, qtd: 20, quem: 'joao', agora: agora() }));
    const sp = (id, atual, fin) => GS.separacaoDoPedido(aS, id, fin || [], atual);
    const bip = (L, end, sku, q, env) => ok(sm.bipar({ id: L.id, endereco: end, sku, qtd: q, envio: env, quem: 'ana', agora: agora() }));
    /* (a) */
    const La = ok(sm.criarLista({ pedidos: [ped(1101, [{ sku: 'NX', qtd: 1 }]), ped(1102, [{ sku: 'NX', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
    bip(La, 'H-01-01-01', 'NX', 1, 'bip-acerto-a1');
    assert.strictEqual(sp('1101', [{ sku: 'NX', qtd: 1 }]).separado, true, 'o A com o X dele pego passa');
    const Da = ok(sm.criarLista({ pedidos: [ped(1101, [{ sku: 'NX', qtd: 1 }, { sku: 'NY', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    bip(Da, 'H-01-01-02', 'NY', 1, 'bip-acerto-a2');
    assert.deepStrictEqual(sp('1101', [{ sku: 'NX', qtd: 1 }, { sku: 'NY', qtd: 1 }]), { ok: true, separado: true, falta: [] }, 'ganhou o Y (separado): o X dele não espera as 3 do B');
    /* (b) */
    const Lb = ok(sm.criarLista({ pedidos: [ped(1111, [{ sku: 'NZ', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    bip(Lb, 'H-01-01-03', 'NZ', 1, 'bip-acerto-b1');
    const Db = ok(sm.criarLista({ pedidos: [ped(1111, [{ sku: 'NZ', qtd: 3 }]), ped(1112, [{ sku: 'NZ', qtd: 1.5 }])], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([Db.linhas.length, Db.linhas[0].fracionada === true || Db.linhas[0].sem_posicao > 0], [1, true], 'a diferença do A e o metro do B na mesma linha, quebrada (sem posição)');
    assert.strictEqual(sp('1111', [{ sku: 'NZ', qtd: 3 }]).separado, true, 'a linha quebrada não se compara: pega como hoje, e o A não trava');
    /* (c) */
    const Lc = ok(sm.criarLista({ pedidos: [ped(1121, [{ sku: 'NW', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    const Dc = ok(sm.criarLista({ pedidos: [ped(1121, [{ sku: 'NW', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
    const D2c = ok(sm.criarLista({ pedidos: [ped(1121, [{ sku: 'NW', qtd: 5 }])], quem: 'ana', agora: agora() })).lista;
    assert.strictEqual(sm.cancelar({ id: D2c.id, quem: 'ana', agora: agora() }).ok, true, 'a outra lista da diferença (que ninguém começou) cancela: o pedido volta pro "mudou" do 5');
    const can = sm.cancelar({ id: Lc.id, quem: 'ana', agora: agora() });
    assert.deepStrictEqual([can.ok, can.st, can.diferenca], [false, 409, ['1121']], 'a lista de antes do pedido que tem a diferença não se cancela');
    assert.ok(/encerre/.test(can.erro), 'e diz pra encerrar: ' + can.erro);
    bip(Dc, 'H-01-01-04', 'NW', 2, 'bip-acerto-c1');
    ok(sm.encerrar({ id: Lc.id, quem: 'ana', agora: agora() }));
    const Rc = ok(sm.criarLista({ pedidos: [], pendentes: ['1121'], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual(Rc.linhas.map((ln) => ln.qtd), [1], 'encerrada: a próxima lista pede a de antes (1)');
    bip(Rc, 'H-01-01-04', 'NW', 1, 'bip-acerto-c2');
    assert.strictEqual(sp('1121', [{ sku: 'NW', qtd: 3 }]).separado, true, 'as 3 separadas: passa');
    assert.strictEqual(sm.cancelar({ id: ok(sm.criarLista({ pedidos: [ped(1122, [{ sku: 'NW', qtd: 1 }])], quem: 'ana', agora: agora() })).lista.id, quem: 'ana', agora: agora() }).ok, true, 'a lista sem pedido que cresceu cancela como sempre'); }
  /* (Codex #1188, 2ª rodada) DUAS ENCERRADAS DO MESMO PEDIDO (a dele e a da diferença) no mesmo produto não somam a precisão dele:
     vale a maior — e o aumento de depois ainda vira diferença */
  { const aE = path.join(dir, 'h-estoque.json'), aS = path.join(dir, 'h-separacao.json');
    const em = GE.criar({ arquivo: aE }), sm = GS.criar({ arquivo: aS, estoque: em, ehDefeito: () => false });
    ok(em.definir({ endereco: 'E-01-01-03', sku: 'H3', qtd: 20, quem: 'joao', agora: agora() }));
    const sp = (id, atual, fin) => GS.separacaoDoPedido(aS, id, fin || [], atual);
    const arq = () => JSON.parse(fs.readFileSync(aS, 'utf8'));
    const L1 = ok(sm.criarLista({ pedidos: [ped(971, [{ sku: 'H3', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    ok(sm.bipar({ id: L1.id, endereco: 'E-01-01-03', sku: 'H3', qtd: 1, envio: 'bip-somadas-001', quem: 'ana', agora: agora() }));
    const L3 = ok(sm.criarLista({ pedidos: [ped(971, [{ sku: 'H3', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
    const L5 = ok(sm.criarLista({ pedidos: [ped(971, [{ sku: 'H3', qtd: 5 }])], quem: 'ana', agora: agora() })).lista;
    ok(sm.encerrar({ id: L3.id, quem: 'ana', agora: agora() })); ok(sm.encerrar({ id: L5.id, quem: 'ana', agora: agora() }));
    const L6 = ok(sm.criarLista({ pedidos: [ped(971, [{ sku: 'H3', qtd: 5 }])], pendentes: ['971'], quem: 'ana', agora: agora() })).lista;
    const ln6 = arq().listas[L6.id].linhas[0];
    assert.deepStrictEqual([ln6.qtd, ln6.por_pedido], [4, { 971: 5 }], 'as 4 que faltam, e a precisão é 5 (a maior), não 8 (3 + 5)');
    ok(sm.bipar({ id: L6.id, endereco: 'E-01-01-03', sku: 'H3', qtd: 4, envio: 'bip-somadas-002', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(sp('971', [{ sku: 'H3', qtd: 5 }]).separado, true, 'as 5 pegas: passa');
    assert.deepStrictEqual(sp('971', [{ sku: 'H3', qtd: 6 }]).falta, [{ sku: 'H3', descricao: '', precisa: 6, pego: 5, mudou: true }], 'o 6 de depois: mudou');
    const L7 = ok(sm.criarLista({ pedidos: [ped(971, [{ sku: 'H3', qtd: 6 }])], quem: 'ana', agora: agora() })).lista;   /* (a lista criada antes de ler o arquivo) */
    assert.deepStrictEqual(arq().listas[L7.id].linhas.map((ln) => ln.qtd + ':' + JSON.stringify(ln.por_pedido)), ['1:{"971":6}'], 'e vira a diferença de 1 (com a soma, a lista nova vinha vazia)'); }
  /* o arquivo que não lê não libera no escuro; sem o pedido, erro */
  { const ruim = path.join(dir, 'ruim.json'); fs.writeFileSync(ruim, '{ quebrado');
    assert.deepStrictEqual([GS.separacaoDoPedido(ruim, '101', []), GS.separacaoDoPedido(arqS, '', [])], [{ ok: false, erro: 'não consegui ler as listas de separação' }, { ok: false, erro: 'falta o pedido' }]); }

  /* ═══ B — as rotas ═══ */
  const RS = require('../lib/checkout/rotas-galpao-separacao');
  const dirB = path.join(dir, 'b'); fs.mkdirSync(dirB);
  fs.copyFileSync(arqS, path.join(dirB, 'galpao-separacao.json')); fs.copyFileSync(arqE, path.join(dirB, 'galpao-estoque.json'));
  const CONF = path.join(dirB, 'conferidos.json');
  fs.writeFileSync(CONF, JSON.stringify({}));
  const snap = (id, o) => { fs.mkdirSync(path.join(dirB, String(id)), { recursive: true }); fs.writeFileSync(path.join(dirB, String(id), 'pedido.json'), JSON.stringify(Object.assign({ id }, o))); };
  const admins = new Set(['diego']);
  let sessao = 'ana';
  const despachados = new Set();
  let fullVai = true;
  const h = RS.criar({ prefixo: '/x', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (q) => q.corpo, validarSessao: () => (sessao ? { nome: sessao } : null),
    fullJaDespachado: (id) => despachados.has(id), get FULL_VAI_DESPACHADOS() { return fullVai; },
    CACHE_DIR: dirB, empresaId: 'girassol', montarSeparacaoPorPedido: async () => ({ pedidos: [] }), depoisDaSeparacao: async () => ({}), contarNaPosicao: async () => ({ st: 500 }),
    CONFERIDOS_FILE: CONF, souAdmin: (q) => admins.has(q), agora: () => t, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }) });
  const pedir = async (metodo, u, corpo) => { const res = {}; await h({ headers: {}, corpo }, res, new URL('http://h/x' + u), metodo); return { st: res.st, o: res.o }; };
  const ARQ_T = path.join(dirB, 'galpao-trava-separacao.json');
  assert.ok(!fs.existsSync(ARQ_T), 'montar a rota não mexe em disco');
  const antes = new Date(t - 3600000).toISOString(), depois = () => new Date(t + 60000).toISOString();
  snap(101, { visto_em: depois() }); snap(102, { visto_em: depois() }); snap(108, { visto_em: antes }); snap(109, { visto_em: depois(), full_ml: true }); snap(110, { visto_em: depois() });
  let x = await pedir('GET', '/separar-do-pedido?id=102');
  const T = JSON.parse(fs.readFileSync(ARQ_T, 'utf8'));
  assert.deepStrictEqual([x.st, x.o.pode, x.o.separado, Object.keys(T).sort(), T.liberados], [200, true, true, ['desde', 'liberados'], {}], 'a 1ª pergunta grava a hora da trava');
  fs.writeFileSync(CONF, JSON.stringify({ 101: { user: 'ana' } }));
  x = await pedir('GET', '/separar-do-pedido?id=102');
  assert.deepStrictEqual([x.o.pode, x.o.falta], [true, []], 'com o 101 finalizado, as 3 do P1 ainda dão pro 102 (2 + 1)');
  /* os finalizados (o arquivo da finalização): 1 peça do P5 pro 301 e o 302 — o 301 finalizado levou ela */
  snap(302, { visto_em: depois() });
  fs.writeFileSync(CONF, JSON.stringify({}));
  x = await pedir('GET', '/separar-do-pedido?id=302');
  assert.deepStrictEqual([x.o.pode, x.o.falta], [true, []]);
  fs.writeFileSync(CONF, JSON.stringify({ 301: { user: 'ana' } }));
  x = await pedir('GET', '/separar-do-pedido?id=302');
  assert.deepStrictEqual([x.o.pode, x.o.falta], [false, [{ sku: 'P5', descricao: '', precisa: 1, pego: 0 }]], 'o 301 finalizado levou a peça');
  fs.writeFileSync(CONF, JSON.stringify({}));
  x = await pedir('GET', '/separar-do-pedido?id=110');
  assert.deepStrictEqual([x.st, x.o.pode, x.o.sem_lista], [200, false, true], 'o pedido depois da trava, sem lista: não pode');
  x = await pedir('GET', '/separar-do-pedido?id=108');
  assert.deepStrictEqual([x.o.pode, x.o.antes_da_trava], [true, true], 'o que já estava na fila antes da trava: pode');
  x = await pedir('GET', '/separar-do-pedido?id=109');
  assert.deepStrictEqual([x.o.pode, x.o.full], [true, true], 'o Full do ML: pode');
  /* (Codex #1173) o Full que o ciclo já despachou (o cache dele já se foi): passa, como na finalização — só onde o Full vai pra
     DESPACHADOS (a opção da empresa) */
  despachados.add('115');
  x = await pedir('GET', '/separar-do-pedido?id=115');
  assert.deepStrictEqual([x.o.pode, x.o.full], [true, true], 'o Full já despachado: pode');
  fullVai = false; x = await pedir('GET', '/separar-do-pedido?id=115'); fullVai = true;
  assert.deepStrictEqual([x.o.pode, x.o.sem_lista], [false, true], 'sem a opção do Full: não');
  x = await pedir('GET', '/separar-do-pedido?id=abc');
  assert.deepStrictEqual([x.st, x.o.erro], [400, 'pedido inválido']);
  /* liberar: só admin, com o motivo, registrado */
  x = await pedir('POST', '/separar-liberar', { id: '110', motivo: 'urgente' });
  assert.deepStrictEqual([x.st, x.o.erro], [403, 'só admin libera pedido sem a separação pelo WMS']);
  sessao = 'diego';
  for (const [corpo, st, erro] of [[{ id: 'x', motivo: 'urgente' }, 400, 'pedido inválido'], [{ id: '110', motivo: ' a ' }, 400, 'escreva o motivo de liberar sem a separação pelo WMS'], [{ id: '110' }, 400, 'escreva o motivo de liberar sem a separação pelo WMS']]) {
    x = await pedir('POST', '/separar-liberar', corpo); assert.deepStrictEqual([x.st, x.o.erro], [st, erro]);
  }
  x = await pedir('POST', '/separar-liberar', { id: '110', motivo: '  cliente buscou no balcão  ' });
  assert.deepStrictEqual([x.st, x.o.liberado], [200, { por: 'diego', em: new Date(t).toISOString(), motivo: 'cliente buscou no balcão', composicao: '' }]);   /* (A012: com a composição liberada — o 110 sem item) */
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(ARQ_T, 'utf8')).liberados, { 110: x.o.liberado }, 'fica no arquivo da empresa');
  x = await pedir('GET', '/separar-do-pedido?id=110');
  assert.deepStrictEqual([x.o.pode, x.o.liberado.por], [true, 'diego']);
  sessao = null;
  x = await pedir('GET', '/separar-do-pedido?id=110');
  assert.strictEqual(x.st, 401, 'sem sessão'); sessao = 'ana';
  /* a trava da finalização */
  const tv = (o) => h.travaDaFinalizacao(Object.assign({ visto_em: depois(), full_ml: false, finalizados: [] }, o));
  /* ═══ 21/12 (auditoria do Codex A012) A LIBERAÇÃO VALE PRA COMPOSIÇÃO LIBERADA: o caso do Codex — liberar com X, reabrir e o cache
     virar X + Y. Antes: a liberação de antes seguia valendo (terminava sem retirar o Y) ═══ */
  { snap(130, { visto_em: depois(), itens: [{ sku: 'LX', qtd: 1 }] });
    sessao = 'diego'; x = await pedir('POST', '/separar-liberar', { id: '130', motivo: 'cliente buscou no balcão' }); sessao = 'ana';
    assert.deepStrictEqual([x.st, x.o.liberado.composicao], [200, 'LX×1'], 'a liberação grava a composição');
    x = await pedir('GET', '/separar-do-pedido?id=130');
    assert.deepStrictEqual([x.o.pode, !!x.o.liberado, tv({ id: '130' })], [true, true, null], 'a mesma composição (a reimpressão do ciclo original): liberado');
    snap(130, { visto_em: depois(), itens: [{ tipo: 'kit', sku: 'K-LX', qtd: 1, componentes: [{ sku: 'LX', qtd: 1 }] }] });
    x = await pedir('GET', '/separar-do-pedido?id=130');
    assert.deepStrictEqual([x.o.pode, !!x.o.liberado], [true, true], 'o mesmo conteúdo por outro caminho (o kit no componente): a mesma régua, liberado');
    snap(130, { visto_em: depois(), itens: [{ sku: 'LX', qtd: 1 }, { sku: 'LY', qtd: 1 }] });
    x = await pedir('GET', '/separar-do-pedido?id=130');
    assert.deepStrictEqual([x.o.pode, x.o.liberado, x.o.sem_lista, x.o.liberado_antes], [false, undefined, true, { por: 'diego', em: new Date(t).toISOString(), motivo: 'cliente buscou no balcão', mudou: true }],
      'Codex A012: com o Y a mais, a liberação de antes NÃO vale — a separação de sempre decide; a de antes vem junto (o motivo, pra nova análise)');
    assert.strictEqual(tv({ id: '130' }).st, 409, 'e a finalização trava');
    snap(130, { visto_em: depois(), itens: [{ sku: 'LX', qtd: 2 }] });
    assert.strictEqual((await pedir('GET', '/separar-do-pedido?id=130')).o.pode, false, 'outra quantidade também');
    snap(130, { visto_em: depois(), itens: [] });
    assert.strictEqual((await pedir('GET', '/separar-do-pedido?id=130')).o.pode, false, 'sem o produto também');
    fs.rmSync(path.join(dirB, '130'), { recursive: true });
    assert.strictEqual((await pedir('GET', '/separar-do-pedido?id=130')).o.pode, false, 'sem o cache do pedido (a composição não se sabe): não vale');
    /* a nova análise: o admin libera de novo com a composição de agora; a de antes fica no histórico do pedido */
    snap(130, { visto_em: depois(), itens: [{ sku: 'LX', qtd: 1 }, { sku: 'LY', qtd: 1 }] });
    sessao = 'diego'; x = await pedir('POST', '/separar-liberar', { id: '130', motivo: 'o Y também sai do balcão' }); sessao = 'ana';
    assert.deepStrictEqual([x.o.liberado.composicao, x.o.liberado.anteriores], ['LX×1|LY×1', [{ por: 'diego', em: new Date(t).toISOString(), motivo: 'cliente buscou no balcão' }]], 'a nova liberação: a composição de agora, e a de antes no histórico');
    assert.deepStrictEqual([(await pedir('GET', '/separar-do-pedido?id=130')).o.pode, tv({ id: '130' })], [true, null], 'liberado de novo');
    /* o pedido liberado sem produto nenhum no cache (composição vazia) e depois sem o cache: a liberação não vale (vazio ≠ não sei) */
    snap(132, { visto_em: depois(), itens: [] });
    sessao = 'diego'; ok((await pedir('POST', '/separar-liberar', { id: '132', motivo: 'vazio' })).o); sessao = 'ana';
    fs.rmSync(path.join(dirB, '132'), { recursive: true });
    { const r132 = (await pedir('GET', '/separar-do-pedido?id=132')).o; assert.deepStrictEqual([r132.liberado, !!(r132.liberado_antes && r132.liberado_antes.mudou)], [undefined, true], 'liberado vazio, sem o cache depois: a liberação não vale (a separação de sempre decide) ' + JSON.stringify(r132)); }
    /* (Codex #1444) sem o cache do pedido a composição não se sabe: NÃO libera (nada gravado); e a composição null no arquivo nunca casa */
    { const antesB = fs.readFileSync(ARQ_T, 'utf8');
      sessao = 'diego'; const r0 = await pedir('POST', '/separar-liberar', { id: '133', motivo: 'sem cache' }); sessao = 'ana';
      assert.deepStrictEqual([r0.st, r0.o.ok, fs.readFileSync(ARQ_T, 'utf8') === antesB], [409, false, true], 'sem o cache: recusa, nada gravado — ' + r0.o.erro);
      const T1 = JSON.parse(antesB); T1.liberados['133'] = { por: 'diego', em: new Date(t).toISOString(), motivo: 'x', composicao: null }; fs.writeFileSync(ARQ_T, JSON.stringify(T1));
      assert.deepStrictEqual([(await pedir('GET', '/separar-do-pedido?id=133')).o.liberado, tv({ id: '133' }) === null], [undefined, false], 'a composição null (não sei) nunca casa — nem sem o cache (null com null)'); }
    /* a liberação de ANTES desta versão (sem a composição gravada): sem com o que comparar, segue valendo */
    const T0 = JSON.parse(fs.readFileSync(ARQ_T, 'utf8')); T0.liberados['131'] = { por: 'diego', em: new Date(t).toISOString(), motivo: 'antigo' }; fs.writeFileSync(ARQ_T, JSON.stringify(T0));
    snap(131, { visto_em: depois(), itens: [{ sku: 'LZ', qtd: 9 }] });
    assert.deepStrictEqual([(await pedir('GET', '/separar-do-pedido?id=131')).o.pode, tv({ id: '131' })], [true, null], 'a liberação antiga (sem composição): segue'); }
  assert.deepStrictEqual([tv({ id: '102' }), tv({ id: '110' }), tv({ id: '108', visto_em: antes }), tv({ id: '111', full_ml: true })], [null, null, null, null], 'separado, liberado, de antes da trava, Full');
  assert.deepStrictEqual(tv({ id: '111' }), { st: 409, ok: false, trava_wms: true, sem_lista: true, falta: [],
    erro: 'este pedido não foi separado pelo WMS (não está em nenhuma lista de separação) — separe pelo 📍 Pela posição' });
  assert.deepStrictEqual(tv({ id: '102', finalizados: ['101'] }), null, '3 pegas: o 101 levou 2, sobra 1 pro 102');
  assert.deepStrictEqual(tv({ id: '106' }), { st: 409, ok: false, trava_wms: true, sem_lista: false, falta: [{ sku: 'NAOCONTADO', descricao: '', precisa: 1, pego: 0 }],
    erro: 'falta separar pelo WMS: NAOCONTADO (0 de 1)' });
  assert.deepStrictEqual(tv({ id: '106', visto_em: null }).st, 409, 'sem a hora em que entrou na fila: trava (não libera no escuro)');
  /* (v124) a composição de AGORA vem do cache do pedido (o kit nos componentes, como na lista): o 105 (3 do P3, todas pegas) */
  snap(105, { visto_em: depois(), itens: [{ tipo: 'kit', sku: 'KIT-P3', qtd: 1, componentes: [{ sku: 'P3', qtd: 3 }] }] });
  x = await pedir('GET', '/separar-do-pedido?id=105');
  assert.deepStrictEqual([x.o.pode, tv({ id: '105' })], [true, null], 'o kit com as 3 de sempre: separado');
  snap(105, { visto_em: depois(), itens: [{ sku: 'P3', qtd: 4, ean: '7890000000000' }] });
  x = await pedir('GET', '/separar-do-pedido?id=105');
  assert.deepStrictEqual([x.o.pode, x.o.falta], [false, [{ sku: 'P3', descricao: '', precisa: 4, pego: 3, mudou: true }]], 'o pedido que passou pra 4: trava');
  assert.deepStrictEqual(tv({ id: '105' }), { st: 409, ok: false, trava_wms: true, sem_lista: false, falta: [{ sku: 'P3', descricao: '', precisa: 4, pego: 3, mudou: true }],
    erro: 'falta separar pelo WMS: P3 (3 de 4) — o pedido mudou depois da lista: crie uma lista nova no 📍 Pela posição (a diferença entra nela)' }, 'a finalização também');
  /* (22/12 — auditoria A013) O DISCO ENCHE NO MEIO DA GRAVAÇÃO: os primeiros bytes entram e a escrita falha. O arquivo da trava fica
     IDÊNTICO ao de antes (a hora e as liberações), a liberação nova falha, os outros pedidos seguem; e a 1ª gravação que falha não
     deixa arquivo cortado pra trás (a pergunta seguinte grava de novo) */
  { const discoCheio = (f) => { const ws = fs.writeSync, wf = fs.writeFileSync;
      const cheio = () => Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
      fs.writeSync = (fd, buf, ...r) => { ws(fd, Buffer.from(buf).subarray(0, 5)); throw cheio(); };
      fs.writeFileSync = (arq, c, ...r) => { if (!String(arq).includes('galpao-trava-separacao')) return wf(arq, c, ...r); const fd = fs.openSync(arq, 'w'); ws(fd, Buffer.from(String(c)).subarray(0, 5)); fs.closeSync(fd); throw cheio(); };
      return Promise.resolve().then(f).finally(() => { fs.writeSync = ws; fs.writeFileSync = wf; }); };
    const antesA = fs.readFileSync(ARQ_T, 'utf8');
    snap(140, { visto_em: depois(), itens: [{ sku: 'LZ', qtd: 1 }] });
    sessao = 'diego'; const rA = await discoCheio(() => pedir('POST', '/separar-liberar', { id: '140', motivo: 'disco cheio' })); sessao = 'ana';
    assert.deepStrictEqual([rA.st, rA.o, fs.readFileSync(ARQ_T, 'utf8') === antesA], [500, { ok: false, erro: 'não consegui gravar a liberação' }, true], 'a liberação que não gravou falha e o arquivo fica idêntico');
    assert.deepStrictEqual(fs.readdirSync(dirB).filter((n) => n.includes('.tmp-')), [], 'sem temporário pra trás');
    assert.deepStrictEqual([tv({ id: '102' }), tv({ id: '110' }), (await pedir('GET', '/separar-do-pedido?id=140')).o.liberado], [null, null, undefined], 'os outros pedidos seguem finalizando; o 140 não ficou liberado');
    /* a 1ª gravação (a hora da trava) com o disco cheio: erro, e nenhum arquivo cortado — a pergunta seguinte grava */
    const dirC = path.join(dir, 'c'); fs.mkdirSync(dirC); fs.copyFileSync(arqS, path.join(dirC, 'galpao-separacao.json')); fs.copyFileSync(arqE, path.join(dirC, 'galpao-estoque.json'));
    fs.writeFileSync(path.join(dirC, 'conferidos.json'), '{}');
    const hC = RS.criar({ prefixo: '/x', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (q) => q.corpo, validarSessao: () => ({ nome: 'ana' }), fullJaDespachado: () => false, FULL_VAI_DESPACHADOS: true,
      CACHE_DIR: dirC, empresaId: 'girassol', montarSeparacaoPorPedido: async () => ({ pedidos: [] }), depoisDaSeparacao: async () => ({}), contarNaPosicao: async () => ({ st: 500 }),
      CONFERIDOS_FILE: path.join(dirC, 'conferidos.json'), souAdmin: () => false, agora: () => t, ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }) });
    const tvC = (o) => hC.travaDaFinalizacao(Object.assign({ visto_em: depois(), full_ml: false, finalizados: [] }, o));
    const ARQ_C = path.join(dirC, 'galpao-trava-separacao.json');
    const rC = await discoCheio(() => tvC({ id: '102' }));
    assert.deepStrictEqual([rC.st, rC.erro, fs.existsSync(ARQ_C), fs.readdirSync(dirC).filter((n) => n.includes('.tmp-'))], [503, 'não consegui gravar a trava da separação — o pedido não foi finalizado', false, []], 'a 1ª gravação falhou: não finaliza, e não fica arquivo cortado');
    assert.deepStrictEqual([tvC({ id: '102' }), Date.parse(JSON.parse(fs.readFileSync(ARQ_C, 'utf8')).desde) > 0], [null, true], 'com o disco de volta, a pergunta seguinte grava a hora e segue'); }
  /* o arquivo da trava ilegível: não libera e não é recriado (a hora e os liberados se perderiam) */
  fs.writeFileSync(ARQ_T, '{ quebrado');
  assert.deepStrictEqual(tv({ id: '102' }), { st: 503, ok: false, trava_wms: true, erro: 'não consegui ler a trava da separação (galpao-trava-separacao.json) — o pedido não foi finalizado' });
  x = await pedir('GET', '/separar-do-pedido?id=102');
  assert.deepStrictEqual([x.st, fs.readFileSync(ARQ_T, 'utf8')], [500, '{ quebrado']);
  sessao = 'diego'; x = await pedir('POST', '/separar-liberar', { id: '102', motivo: 'teste' }); sessao = 'ana';
  assert.deepStrictEqual([x.st, fs.readFileSync(ARQ_T, 'utf8')], [500, '{ quebrado']);
  fs.writeFileSync(ARQ_T, JSON.stringify({ outra: 1 }));
  assert.deepStrictEqual(tv({ id: '102' }).st, 503, 'sem a hora: ilegível');
  fs.writeFileSync(ARQ_T, JSON.stringify(T));
  /* 29/12: o disco que não respondeu (o existsSync diz false pra qualquer erro) não é "ainda não tem trava": não finaliza e não recria */
  { const antes = fs.readFileSync(ARQ_T, 'utf8'), rd = fs.readFileSync, ex = fs.existsSync; let r;
    fs.readFileSync = (f, ...o) => { if (String(f) === ARQ_T) throw Object.assign(new Error('EIO'), { code: 'EIO' }); return rd(f, ...o); };
    fs.existsSync = (f) => (String(f) === ARQ_T ? false : ex(f));
    try { r = tv({ id: '102' }); } finally { fs.readFileSync = rd; fs.existsSync = ex; }
    assert.deepStrictEqual([r && r.st, fs.readFileSync(ARQ_T, 'utf8') === antes], [503, true], 'o disco falhou: a trava foi recriada'); }

  /* ═══ C — a finalização ═══ */
  { const RC = require('../lib/checkout/rotas-conferido');
    const disco = {}, readJson = (f, d) => (f in disco ? JSON.parse(JSON.stringify(disco[f])) : d), writeJson = (f, v) => { disco[f] = JSON.parse(JSON.stringify(v)); };
    const movidos = [], respostas = [];
    let resposta = null, estoura = false, visto = [];
    const montar = (comTrava) => RC.criar(Object.assign({ prefixo: '/x', tag: 'T', json: (res, st, o) => respostas.push({ st, o }), readBody: async (q) => q._body, readJson, writeJson,
      lerReservas: () => ({}), moverSituacao: async (id) => { movidos.push(String(id)); return { ok: true }; }, arquivarFinalizado: () => {}, sincronizarConferidos: async () => ({}), rodarCiclo: () => {},
      CONFERIDOS_FILE: '/c/conf.json', RESERVAS_FILE: '/c/rsv.json', CACHE_DIR: '/c', SIT_VERIFICADO: 24, SYNC_ON: true, VERSAO: 'x', FULL_VAI_DESPACHADOS: true, fullJaDespachado: (id) => id === '777' },
    comTrava ? { travaDaFinalizacao: (o) => { visto.push(o); if (estoura) throw new Error('caiu'); return resposta; } } : {}));
    const fin = async (hh, id) => { respostas.length = 0; await hh({ method: 'POST', headers: {}, _body: { id, user: 'ana' } }, {}, new URL('http://x/x/conferido'), 'POST', () => 'ana'); return respostas[0]; };
    disco['/c/conf.json'] = { 500: { user: 'beto' } };
    disco[path.join('/c', '201', 'pedido.json')] = { numero: '201', visto_em: '2026-12-07T13:00:00.000Z', full_ml: false };
    const hT = montar(true);
    resposta = { st: 409, ok: false, trava_wms: true, sem_lista: true, falta: [], erro: 'este pedido não foi separado pelo WMS' };
    let r = await fin(hT, '201');
    assert.deepStrictEqual([r.st, r.o, Object.keys(disco['/c/conf.json']), movidos], [409, { ok: false, trava_wms: true, sem_lista: true, falta: [], erro: 'este pedido não foi separado pelo WMS' }, ['500'], []],
      'travado: nada gravado, nada movido no Bling');
    assert.deepStrictEqual(visto[0], { id: '201', visto_em: '2026-12-07T13:00:00.000Z', full_ml: false, finalizados: ['500'], caixas: null }, 'a trava recebe a hora em que o pedido entrou, o Full e os finalizados (e as caixas: a tela que não diz, null)');
    /* (14/12, R03) as caixas do 🛒 carrinho que o painel conferiu vão pra trava (só a lista de textos, no máximo 20) */
    visto = []; respostas.length = 0;
    await hT({ method: 'POST', headers: {}, _body: { id: '201', user: 'ana', caixas: ['CAR-1-02', 3].concat(Array(30).fill('CAR-1-09')) } }, {}, new URL('http://x/x/conferido'), 'POST', () => 'ana');
    assert.deepStrictEqual([visto[0].caixas.length, visto[0].caixas.slice(0, 2)], [20, ['CAR-1-02', '3']], 'as caixas conferidas vão pra trava');
    estoura = true; r = await fin(hT, '201'); estoura = false;
    assert.deepStrictEqual([r.st, r.o.trava_wms, /^a trava do WMS não respondeu \(caiu\) — o pedido não foi finalizado$/.test(r.o.erro), Object.keys(disco['/c/conf.json'])], [503, true, true, ['500']]);
    /* o Full que o ciclo já despachou (o cache dele já se foi): passa como Full */
    visto = []; resposta = null; r = await fin(hT, '777');
    assert.deepStrictEqual([visto[0].full_ml, visto[0].visto_em, r.st, r.o.ok], [true, null, 200, true]);
    /* pode: finaliza como antes */
    r = await fin(hT, '201');
    assert.deepStrictEqual([r.st, r.o.ok, Object.keys(disco['/c/conf.json']).sort(), movidos], [200, true, ['201', '500', '777'], ['201']]);
    /* já finalizado: responde como antes, sem perguntar à trava */
    visto = []; r = await fin(hT, '201');
    assert.deepStrictEqual([r.o.ja_finalizado, visto.length], [true, 0]);
    /* sem a trava (a AMB): como antes */
    disco[path.join('/c', '202', 'pedido.json')] = { numero: '202' };
    r = await fin(montar(false), '202');
    assert.deepStrictEqual([r.st, r.o.ok], [200, true]); }

  /* ═══ D — o painel ═══ */
  { const PG = require('../lib/checkout/painel/painel-galpao');
    const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
    const codigo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-trava-separacao.js'), 'utf8').split('{{PREFIXO}}').join(marca.PREFIXO);
    const html = PG.renderizar(marca), modelo = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-galpao.html'), 'utf8');
    assert.ok(html.includes(codigo) && PG.renderizar(marca, { galpao: false }).includes(codigo), 'o trecho entra no painel (nas duas), com o prefixo da empresa');
    assert.ok(modelo.split('\n').length < 3000, 'o modelo abaixo do teto de ~3.000 linhas');
    const telaP = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'painel-pedido-da-tela.js'), 'utf8');   /* (15/12, K1: o finalizar mudou pra lá) */
    { const i = telaP.indexOf('async function finalizar(modo){'), f = telaP.indexOf('\n}\n', i), corpo = telaP.slice(i, f);
      const trava = corpo.indexOf("  if(!(await travaSeparacao(pedidoAtual))) return;");
      assert.ok(i > 0 && trava > 0 && trava < corpo.indexOf('modoFinalizando =') && trava < corpo.indexOf('await imprimir') && trava < corpo.indexOf('abrirAbaImpressao(') && corpo.split('travaSeparacao(').length === 2, 'o finalizar pergunta à trava antes de imprimir qualquer coisa'); }
    function rodar(o) {
      const pedidos = [], toasts = [], recusadas = [];
      const els = { modal: { innerHTML: '', onclick: null, classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, has(c) { return this._s.has(c); } } }, travaMotivo: { value: '' }, travaMsg: { textContent: '' } };
      const ctx = { WMS_LIGADO: o.wms !== false, $: (id) => (id === 'travaMotivo' || id === 'travaMsg' ? (els.modal.innerHTML.includes('id="' + id + '"') ? els[id] : null) : els[id]),
        esc: (s) => String(s).replace(/</g, '&lt;'), souAdmin: () => !!o.admin, toast: (m) => toasts.push(m), beep: () => {}, caixasDaFinalizacao: (p) => ({ caixas: p.conferidas || [] }), caixaRecusadaNaFinalizacao: (p, r) => { recusadas.push([p.bling_id, r.caixas]); },
        api: async (u) => { pedidos.push(['GET', u]); if (o.espera) await o.espera; if (o.semRede) throw new Error('caiu'); return typeof o.resp === 'function' ? o.resp(pedidos.length) : o.resp; },
        postJson: async (u, b) => { pedidos.push(['POST', u, b]); return o.liberar || { ok: true }; } };
      vm.createContext(ctx); vm.runInContext(codigo, ctx);
      const clicar = (acao) => els.modal.onclick({ target: { closest: () => ({ dataset: { trava: acao }, disabled: false }) } });
      /* (o pedido aberto do painel: o que o finalizar passa) */
      return { ctx, els, pedidos, toasts, recusadas, clicar, trava: (id) => { ctx.pedidoAtual = { bling_id: id }; return vm.runInContext('travaSeparacao(pedidoAtual)', ctx); } };
    }
    const folga = () => new Promise((r2) => setImmediate(r2));
    /* (Codex #1173) outro pedido aberto enquanto ela respondia: não segue (o finalizar imprimiria o outro); o mesmo, segue — e com o
       quadro aberto (o admin libera o primeiro, mas o aberto agora é outro), também não */
    { let solta; const R = rodar({ resp: { ok: true, pode: true }, espera: new Promise((r2) => { solta = r2; }) });
      const p = R.trava('21'); await folga(); R.ctx.pedidoAtual = { bling_id: '22' }; solta();
      assert.deepStrictEqual([await p, R.pedidos], [false, [['GET', marca.PREFIXO + '/separar-do-pedido?id=21&caixas=']]], 'trocou de pedido: não segue');
      const R2 = rodar({ admin: true, resp: { ok: true, pode: false, sem_lista: true } });
      const p2 = R2.trava('23'); await folga(); R2.ctx.pedidoAtual = { bling_id: '24' };
      R2.els.travaMotivo.value = 'balcão'; await R2.clicar('liberar');
      assert.deepStrictEqual([await p2, JSON.parse(JSON.stringify(R2.pedidos[1][2]))], [false, { id: '23', motivo: 'balcão' }], 'liberou o 23, mas o aberto é o 24: não segue'); }
    /* (Codex #1173) a aba da impressão aberta DEPOIS da pergunta: o finalizar não chama o window.open direto (abre pelo
       abrirAbaImpressao, nos dois lugares); o navegador que bloqueia (null) fica marcado, e o quadro "saíram certas?" diz uma vez
       — o 🖨 Reimprimir dele abre num clique novo */
    { const i = telaP.indexOf('async function finalizar(modo){'), corpo = telaP.slice(i, telaP.indexOf('\n}\n', i));
      assert.deepStrictEqual([corpo.split('window.open(').length, corpo.split('abrirAbaImpressao(').length], [1, 3], 'o finalizar abre a impressão (o A4 e a NF) pelo abrirAbaImpressao');
      const R = rodar({ resp: { ok: true, pode: true } }), abertas = []; let bloqueia = false;
      R.ctx.window = { open: (u, alvo) => { abertas.push([u, alvo]); return bloqueia ? null : {}; } };
      const c0 = modelo.indexOf('function abrirConfirmacao(){'), c1 = modelo.indexOf('\nfunction fecharConfirmacao(', c0);
      assert.ok(c0 > 0 && c1 > c0, 'o abrirConfirmacao no painel');
      Object.assign(R.ctx, { pedidoAtual: { bling_id: '31' }, volumesDoPedido: () => 1 }); vm.runInContext(modelo.slice(c0, c1), R.ctx);
      const quadro = () => { vm.runInContext('abrirConfirmacao()', R.ctx); const h = R.els.modal.innerHTML; return h.includes('⚠️ O navegador bloqueou a aba da impressão</div>') && h.includes('Toque em <b>🖨 Reimprimir</b> pra abrir a impressão e confira antes de finalizar.') ? 'bloqueou' : h.includes('Etiqueta e NF saíram certas?</div>') ? 'certas?' : h; };
      vm.runInContext("abrirAbaImpressao('https://x/imprimir/31')", R.ctx);
      assert.deepStrictEqual([quadro(), abertas], ['certas?', [['https://x/imprimir/31', '_blank']]], 'abriu: o quadro de sempre');
      bloqueia = true; vm.runInContext("abrirAbaImpressao('https://x/imprimir/31')", R.ctx);
      assert.deepStrictEqual([quadro(), quadro()], ['bloqueou', 'certas?'], 'bloqueou: o quadro diz (e só nessa vez)'); }
    /* WMS desligado: não pergunta */
    { const R = rodar({ wms: false }); assert.deepStrictEqual([await R.trava('1'), R.pedidos], [true, []]); }
    /* pode: segue sem quadro */
    { const R = rodar({ resp: { ok: true, pode: true } }); assert.deepStrictEqual([await R.trava('12'), R.pedidos, R.els.modal.innerHTML], [true, [['GET', marca.PREFIXO + '/separar-do-pedido?id=12&caixas=']], '']); }
    /* falta: o quadro diz o que falta e manda pro 📍 Pela posição; quem não é admin só fecha */
    { const R = rodar({ resp: { ok: true, pode: false, falta: [{ sku: 'P1', descricao: 'Peça <1>', precisa: 2, pego: 1 }] } });
      const p = R.trava('12'); await folga();
      const m = R.els.modal.innerHTML;
      assert.ok(R.els.modal.classList.has('show') && m.includes('🔒 Separe pelo WMS antes de finalizar') && m.includes('<li><b>P1</b> — <b>1 de 2</b> separada(s)<br>Peça &lt;1></li>') && m.includes('📍 Pela posição') && !m.includes('travaMotivo') && !m.includes('data-trava="liberar"'), m);
      R.clicar('fechar');
      assert.deepStrictEqual([await p, R.els.modal.classList.has('show'), R.els.modal.innerHTML], [false, false, '']); }
    /* (v124) o pedido que mudou depois da lista: o quadro diz, e manda criar uma lista nova */
    { const R = rodar({ resp: { ok: true, pode: false, falta: [{ sku: 'P1', descricao: '', precisa: 3, pego: 1, mudou: true }, { sku: 'P2', descricao: '', precisa: 1, pego: 0 }] } });
      R.trava('16'); await folga();
      const m = R.els.modal.innerHTML;
      assert.ok(m.includes('<li><b>P1</b> — <b>1 de 3</b> separada(s) <b>· o pedido mudou</b></li><li><b>P2</b> — <b>0 de 1</b> separada(s)</li></ul>O pedido mudou depois da lista de separação: <b>crie uma lista nova</b> — a diferença entra nela (o que já foi separado vale).'), m);
      const R2 = rodar({ resp: { ok: true, pode: false, falta: [{ sku: 'P2', descricao: '', precisa: 1, pego: 0 }] } });
      R2.trava('17'); await folga();
      assert.ok(!R2.els.modal.innerHTML.includes('mudou'), 'sem o mudou: sem o aviso'); }
    /* sem lista: diz; o admin libera com o motivo (sem motivo, não) */
    { const R = rodar({ admin: true, resp: (n) => (n < 3 ? { ok: true, pode: false, sem_lista: true, falta: [] } : { ok: true, pode: true, liberado: {} }) });   /* (25/12, A011: liberado, pergunta de novo — a caixa) */
      const p = R.trava('13'); await folga();
      assert.ok(R.els.modal.innerHTML.includes('<b>não foi separado pelo WMS</b>') && R.els.modal.innerHTML.includes('data-trava="liberar"') && R.els.modal.innerHTML.includes('id="travaMotivo"'));
      await R.clicar('liberar');
      assert.deepStrictEqual([R.els.travaMsg.textContent, R.pedidos.length], ['escreva o motivo de liberar sem a separação pelo WMS', 1]);
      R.els.travaMotivo.value = '  balcão  '; await R.clicar('liberar');
      assert.deepStrictEqual([await p, JSON.parse(JSON.stringify(R.pedidos[1])), R.toasts], [true, ['POST', marca.PREFIXO + '/separar-liberar', { id: '13', motivo: 'balcão' }], ['🔓 liberado sem a separação pelo WMS — fica registrado']]); }
    /* 25/12 (auditoria do Codex A011) antes de imprimir, a caixa do 🛒 carrinho conferida ainda tem que ser a dele: manda as conferidas; a que
       mudou não segue (nem abre o quadro da separação) e a tela pede a de agora — também depois de o admin liberar a separação */
    { const MUDOU = { ok: true, pode: false, caixa_mudou: true, caixas: ['CAR-1-03'], erro: 'confira a caixa' };
      const R = rodar({ resp: MUDOU }); R.ctx.pedidoAtual = { bling_id: '41', conferidas: ['CAR-1-01|L:0', 'CAR-2-01|M:1'] };
      assert.deepStrictEqual([await vm.runInContext('travaSeparacao(pedidoAtual)', R.ctx), R.pedidos[0][1], R.toasts, R.recusadas, R.els.modal.innerHTML],
        [false, marca.PREFIXO + '/separar-do-pedido?id=41&caixas=CAR-1-01%7CL%3A0%2CCAR-2-01%7CM%3A1', ['🛒 confira a caixa'], [['41', ['CAR-1-03']]], ''], '⚠️ a caixa mudou: nada é impresso');
      const R2 = rodar({ admin: true, resp: (n) => (n < 3 ? { ok: true, pode: false, falta: [] } : MUDOU) }), p2 = R2.trava('42'); await folga(); R2.els.travaMotivo.value = 'balcão'; await R2.clicar('liberar');
      assert.deepStrictEqual([await p2, R2.recusadas.length], [false, 1], 'liberado pelo admin: a caixa ainda se confere'); }
    /* a liberação recusada: diz, e o quadro fica */
    { const R = rodar({ admin: true, resp: { ok: true, pode: false, sem_lista: true }, liberar: { ok: false, erro: 'só admin libera pedido sem a separação pelo WMS' } });
      R.trava('14'); await folga(); R.els.travaMotivo.value = 'motivo'; await R.clicar('liberar');
      assert.deepStrictEqual([R.els.travaMsg.textContent, R.els.modal.classList.has('show')], ['só admin libera pedido sem a separação pelo WMS', true]); }
    /* sem resposta / erro do servidor: não segue, e diz (nem o admin libera no escuro) */
    for (const o of [{ semRede: true }, { resp: { ok: false, erro: 'não consegui ler a trava da separação' } }]) {
      const R = rodar(Object.assign({ admin: true }, o)); const p = R.trava('15'); await folga();
      assert.ok(/⚠️ Não deu pra conferir a separação pelo WMS: /.test(R.els.modal.innerHTML) && !R.els.modal.innerHTML.includes('data-trava="liberar"'), R.els.modal.innerHTML);
      R.clicar('fechar'); assert.strictEqual(await p, false);
    } }

  /* ═══ E — a ligação ═══ */
  { const op = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'rotas-operacao.js'), 'utf8');
    const i = op.indexOf("const _rotasConferido = require('./rotas-conferido').criar({"), f = op.indexOf('});', i);
    assert.ok(i > 0 && f > i, 'a montagem da finalização');
    assert.ok(op.slice(i, f).includes('    travaDaFinalizacao: _galpaoDesligado ? null : (o) => _rotasGalpaoSeparacao.travaDaFinalizacao(o),\n'), 'a finalização recebe a trava da separação desta empresa (o galpão desligado: nenhuma)');
    const j = op.indexOf("require('./rotas-galpao-separacao').criar({"), g = op.indexOf('});', j);
    assert.ok(j > 0 && g > j && op.slice(j, g).includes('    CONFERIDOS_FILE,'), 'a separação sabe dos finalizados');
    assert.ok(op.slice(j, g).includes('\n    fullJaDespachado, FULL_VAI_DESPACHADOS,'), '(Codex #1173) e do Full que o ciclo já despachou, com a opção da empresa'); }

  _fim = true;
  console.log('ok — a trava do WMS no checkout: só finaliza o pedido separado pelas listas (as peças iguais servem a quem precisa; os finalizados levaram as deles; o resto da encerrada soma; o fora do WMS sem contar trava); o de antes da trava, o Full e o liberado pelo admin (com o motivo) passam; nada é gravado no travado; o painel pergunta antes de imprimir');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
