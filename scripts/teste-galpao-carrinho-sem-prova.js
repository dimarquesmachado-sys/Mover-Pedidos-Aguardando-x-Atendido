'use strict';
/* 13/12 — Codex (revisão de 13/12), item 2.5: "Cancelamento com o pedido no carrinho e arquivo de conferidos indisponível". O caso dele,
   pela rota real de criar lista: "o pedido 101 ocupava CAR-1-01 e saiu da fila sem checkout. Com o registro dos conferidos disponível e
   vazio, o pedido 102 foi bloqueado com 409. Simulei falha de leitura daquele registro e a mesma criação retornou 200 para o 102 na caixa
   01. Depois que a leitura normalizou, a consulta das caixas ocupadas passou a indicar 101 e 102 simultaneamente no mesmo endereço."
   A correção que ele pede: "Diferenciar 'registro válido sem finalizações' de 'não consegui consultar'. Manter ocupadas as caixas com
   conteúdo sem baixa confirmada. Na indisponibilidade, permitir que os operadores prossigam com as vagas comprovadamente livres."
   Prova, com as peças de produção (arquivos temporários):
     A  a peça (lib/galpao-separacao › provaDaBaixa): a consulta dos finalizados que FALHA (estoura, ou não devolve um Set) não é
        "ninguém finalizou" nem "sem prova a consultar" — a caixa com peça que ninguém liberou continua ocupada; a lista, a onda e o "não
        coube" seguem só com as comprovadamente livres (a sem peça, a 🔓 liberada, a que o checkout já tinha soltado); a recusa e a consulta
        dizem que faltou a prova (`sem_prova`); o 🔓 continua soltando; nada é marcado como embalado sem a prova; quem não passa a função
        continua só com a fila (como sempre); a leitura que volta: o cancelado segue travado, o finalizado solta
     B  as rotas (lib/checkout/rotas-galpao-separacao › finalizadosAgora): o arquivo dos conferidos que ainda não existe e o vazio são o
        registro válido (o 102 recusado, 409); o que não lê (torto, lista, null, uma pasta no lugar) é "não consegui consultar" (409 com o
        porquê — antes: 200, o 102 na caixa do 101); a tela dos carrinhos avisa; a leitura volta e as duas caixas nunca se misturam; a
        empresa sem o arquivo configurado segue só com a fila; a vizinha do galpão sem a prova: as caixas dela entram travadas, e o aviso
        diz de quem; a fila inteira que não lê (com o filtro de marketplace lendo): nada é criado */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-car-sem-prova-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const CAR = require('../lib/galpao-carrinhos');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 13, 15, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
const caixas = (l) => l.pedidos.map((p) => p.id + (p.caixa ? ':' + p.caixa : '') + (p.de ? '<' : ''));
const trav = (x) => (x || []).map((y) => y.caixa + '>' + y.pedido);
let n = 0;
const env = (p) => p + '-' + String(++n).padStart(6, '0');
const SEM_PROVA = 'não consegui ler os pedidos finalizados no checkout: sem a prova da baixa, a caixa com peça continua ocupada';

(async () => {
  /* ═══ A — a peça ═══ */
  const arqS = path.join(tmp, 'a', 'galpao-separacao.json');
  let fin = () => new Set();
  const e = GE.criar({ arquivo: path.join(tmp, 'a', 'galpao-estoque.json') });
  const s = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false, finalizados: () => fin() });
  const semPeca = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false });   /* (quem não passa a função dos finalizados) */
  ok(e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 90, quem: 'conta', agora: agora() }));
  /* (a lista com tudo posto já conclui sozinha; a que ficou com pedido sem peça, encerra) */
  const fechar = (peca, id) => { const l = ok(peca.ver({ id })).lista; return l.estado === 'aberta' ? ok(peca.encerrar({ id, quem: 'ana', agora: agora() })).lista : l; };
  /* a lista fechada com as peças postas: `postos` = os pedidos que tiveram a peça posta na caixa */
  const separar = (pedidos, carrinho, pendentes, postos) => {
    const L = ok(s.criarLista({ pedidos, pendentes, carrinho, quem: 'ana', agora: agora() })).lista;
    const qtd = L.pedidos.filter((p) => postos.indexOf(p.id) >= 0).length;
    if (qtd) ok(s.bipar({ id: L.id, endereco: 'A-01-01-01', sku: 'P1', qtd, envio: env('bip-sp'), quem: 'ana', agora: agora() }));
    for (const p of L.pedidos) if (postos.indexOf(p.id) >= 0) ok(s.colocar({ id: L.id, sku: 'P1', caixa: p.caixa, envio: env('col-sp'), quem: 'ana', agora: agora() }));
    return fechar(s, L.id);
  };
  const um = (id) => ped(id, [{ sku: 'P1', qtd: 1 }]);
  const falhas = [['estoura', () => { throw new Error('EIO'); }], ['devolve null', () => null], ['devolve um objeto', () => ({})], ['devolve uma lista', () => []], ['não devolve nada', () => undefined]];

  /* o caso do parecer: o 101 na CAR-1-01 (o carrinho de 1 caixa), a peça posta, a lista fechada; o 101 CANCELADO sai da fila sem checkout */
  const L1 = separar([um('101')], { numero: 1, caixas: 1 }, ['101'], ['101']);
  assert.deepStrictEqual(caixas(L1), ['101:CAR-1-01']);
  const fila = ['102'];   /* (a fila de agora: o 101 não está — foi cancelado) */
  const criar102 = (peca) => (peca || s).criarLista({ pedidos: [um('102')], pendentes: fila, carrinho: { numero: 1, caixas: 1 }, quem: 'bia', agora: agora() });
  /* o registro VÁLIDO e vazio (ninguém finalizou): o 102 é recusado — a caixa segue com a mercadoria do 101 */
  let antes = fs.readFileSync(arqS, 'utf8');
  let r = criar102();
  assert.deepStrictEqual([r.ok, r.st, r.sem_prova, r.erro, trav(r.presas)], [false, 409, undefined,
    'todas as caixas do carrinho 1 estão esperando a embalagem (caixa 01 → pedido N101) — finalize os pedidos no checkout ou 🔓 libere as caixas que já foram esvaziadas', ['CAR-1-01>101']], 'o registro válido e vazio: recusado');
  r = ok(s.carrinhosEmUso({ pendentes: fila }));
  assert.deepStrictEqual([trav(r.presas[1]), 'sem_prova' in r], [['CAR-1-01>101'], false], 'com a prova: a consulta não fala em falta de prova');
  /* A CONSULTA QUE FALHA: antes valia só a fila — o 102 entrava na CAR-1-01, por cima da mercadoria do 101. Agora: recusado, dizendo o porquê */
  for (const [nome, f] of falhas) {
    fin = f;
    r = criar102();
    assert.deepStrictEqual([r.ok, r.st, r.sem_prova, r.erro, trav(r.presas)], [false, 409, true,
      'todas as caixas do carrinho 1 estão esperando a embalagem (caixa 01 → pedido N101) — ' + SEM_PROVA + '. Tente de novo, use outro carrinho ou 🔓 libere as caixas que já foram esvaziadas', ['CAR-1-01>101']], nome + ': o 102 NÃO entra na caixa do 101');
    r = ok(s.carrinhosEmUso({ pendentes: fila }));
    assert.deepStrictEqual([trav(r.presas[1]), r.sem_prova], [['CAR-1-01>101'], true], nome + ': a consulta das caixas diz que faltou a prova');
    r = s.criarOnda({ pedidos: [um('102')], pendentes: fila, quem: 'bia', agora: agora(), carrinhos: [{ numero: 1, caixas: 1 }] });
    assert.deepStrictEqual([r.ok, r.vazio, r.sem_prova, r.erro], [false, true, true,
      'nenhum 🛒 carrinho livre agora (em lista aberta, ou com as caixas esperando a embalagem) — ' + SEM_PROVA + '. Tente de novo, 🔓 libere as caixas que já foram esvaziadas ou crie a lista sem carrinho'], nome + ': a onda também');
  }
  assert.strictEqual(fs.readFileSync(arqS, 'utf8'), antes, 'nada foi criado nem marcado enquanto a prova faltou');
  /* quem NÃO passa a função dos finalizados (não há prova a consultar): só a fila, como sempre — o cancelado solta a caixa */
  assert.deepStrictEqual([trav(ok(semPeca.carrinhosEmUso({ pendentes: fila })).presas[1]), 'sem_prova' in ok(semPeca.carrinhosEmUso({ pendentes: fila }))], [[], false], 'sem a peça dos finalizados: vale só a fila');
  /* A LEITURA VOLTA (válida, vazia): o 101 segue travado (não passou pelo checkout) — o 102 continua recusado, agora sem falar em prova */
  fin = () => new Set();
  r = criar102();
  assert.deepStrictEqual([r.st, r.sem_prova, trav(r.presas)], [409, undefined, ['CAR-1-01>101']], 'a leitura voltou: o cancelado segue travado até o 🔓');
  r = s.criarOnda({ pedidos: [um('102')], pendentes: fila, quem: 'bia', agora: agora(), carrinhos: [{ numero: 1, caixas: 1 }] });
  assert.deepStrictEqual([r.ok, r.sem_prova, r.erro], [false, undefined, 'nenhum 🛒 carrinho livre agora — os do cadastro estão em listas abertas: feche uma, ou crie a lista sem carrinho'], 'a onda com a prova: a mensagem de sempre');
  /* SEM A PROVA o 🔓 continua soltando (quem esvaziou a caixa diz) — e a caixa liberada é comprovadamente livre, mesmo com a prova faltando */
  fin = () => { throw new Error('EIO'); };
  r = ok(s.liberarCaixas({ numero: 1, confirmadas: [{ caixa: 'CAR-1-01', pedido: '101' }], pendentes: fila, quem: 'bia', agora: agora() }));
  assert.deepStrictEqual(r.liberou, [{ caixa: 'CAR-1-01', numero: 'N101', pedido: '101' }]);
  r = ok(s.carrinhosEmUso({ pendentes: fila }));
  assert.deepStrictEqual([r.presas, 'sem_prova' in r], [{}, false], 'nada travado: a consulta não fala em falta de prova');
  const L2 = ok(criar102()).lista;
  assert.deepStrictEqual(caixas(L2), ['102:CAR-1-01'], 'liberada pelo 🔓: o 102 entra, mesmo sem a prova');
  /* a prova faltando, mas NENHUMA caixa travada por causa dela: as recusas são as de sempre — não falam em prova (o carrinho numa lista
     aberta; todas as caixas travadas na VIZINHA) */
  r = s.criarOnda({ pedidos: [um('103')], pendentes: fila.concat(['103']), quem: 'bia', agora: agora(), carrinhos: [{ numero: 1, caixas: 1 }] });
  assert.deepStrictEqual([r.ok, 'sem_prova' in r, r.erro], [false, false, 'nenhum 🛒 carrinho livre agora — os do cadastro estão em listas abertas: feche uma, ou crie a lista sem carrinho'], 'o carrinho em lista aberta: a mensagem de sempre');
  r = s.criarLista({ pedidos: [um('103')], pendentes: fila.concat(['103']), presasFora: ['CAR-3-01'], carrinho: { numero: 3, caixas: 1 }, quem: 'bia', agora: agora() });
  assert.deepStrictEqual([r.ok, r.st, 'sem_prova' in r, r.erro], [false, 409, false, 'todas as caixas do carrinho 3 estão esperando a embalagem (caixa 01 → pedido (outra empresa)) — finalize os pedidos no checkout ou 🔓 libere as caixas que já foram esvaziadas'], 'todas travadas na vizinha: a recusa de sempre');
  ok(s.cancelar({ id: L2.id, quem: 'bia', agora: agora() }));

  /* AS COMPROVADAMENTE LIVRES — o carrinho 2, 5 caixas: 01 = 201 (peça posta, na fila), 02 = 202 (peça posta, CANCELADO), 03 = 204 (peça
     posta, FINALIZADO e já solto pelo checkout antes da falha), 04 = 203 (sem peça posta), e a 05 sem pedido */
  fin = () => new Set();
  const L5 = separar([um('201'), um('202'), um('204'), um('203')], { numero: 2, caixas: 5 }, ['201', '202', '203', '204'], ['201', '202', '204']);
  assert.deepStrictEqual(caixas(L5), ['201:CAR-2-01', '202:CAR-2-02', '204:CAR-2-03', '203:CAR-2-04']);
  fin = () => new Set(['204']);
  const fila2 = ['201', '203', '301', '302', '303', '304'];   /* (o 202 cancelado e o 204 finalizado saíram da fila) */
  assert.deepStrictEqual(trav(ok(s.carrinhosEmUso({ pendentes: fila2 })).presas[2]), ['CAR-2-01>201', 'CAR-2-02>202'], 'com a prova: a 01 (na fila) e a 02 (cancelado); a 03 (finalizado) soltou — e ficou gravado');
  assert.strictEqual(JSON.parse(fs.readFileSync(arqS, 'utf8')).listas[L5.id].liberadas['CAR-2-03'].checkout, true, 'a soltura do checkout ficou na lista');
  /* a prova falha, e o 201 é FINALIZADO nesse meio (sai da fila): sem a prova, a caixa dele continua ocupada — não dá pra saber se saiu
     pela embalagem ou foi cancelado; a 03, solta antes, continua livre */
  fin = () => { throw new Error('EIO'); };
  const fila3 = fila2.filter((x) => x !== '201');
  antes = JSON.stringify(JSON.parse(fs.readFileSync(arqS, 'utf8')).listas);
  r = ok(s.carrinhosEmUso({ pendentes: fila3 }));
  assert.deepStrictEqual([trav(r.presas[2]), r.sem_prova], [['CAR-2-01>201', 'CAR-2-02>202'], true], 'sem a prova: a 01 e a 02 ocupadas; a 03 (já solta), a 04 (sem peça) e a 05, livres');
  assert.strictEqual(JSON.stringify(JSON.parse(fs.readFileSync(arqS, 'utf8')).listas), antes, 'sem a prova, nada é marcado como embalado');
  /* a lista nova segue com as comprovadamente livres: a 03, a 04 e a 05 (o 203, que volta, e dois da fila) */
  const L3 = ok(s.criarLista({ pedidos: [um('301'), um('302'), um('303'), um('304')], pendentes: fila3, carrinho: { numero: 2, caixas: 5 }, quem: 'bia', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L3).map((x) => x.split(':')[1].replace('<', '')).sort(), L3.carrinho.presas], [['CAR-2-03', 'CAR-2-04', 'CAR-2-05'], ['CAR-2-01', 'CAR-2-02']], 'a lista sai, só nas livres — ' + JSON.stringify(caixas(L3)));
  /* o "não coube": as caixas oferecidas são as livres de verdade — nem as do 201 e do 202 */
  { const pid = L3.pedidos[0].id;
    r = ok(s.caixasLivres({ id: L3.id, pedido: pid, pendentes: fila3, agora: agora() }));
    assert.deepStrictEqual(r.livres.map((c) => c.caixa), [], 'as três livres já estão com os pedidos desta lista: nenhuma a oferecer (a 01 e a 02 não são livres)');
    r = s.trocarCaixa({ id: L3.id, pedido: pid, de: L3.pedidos[0].caixa, para: 'CAR-2-01', sku: 'P1', envio: env('troca-sp'), pendentes: fila3, quem: 'bia', agora: agora() });
    assert.deepStrictEqual([r.ok, r.st, /está travada, esperando a embalagem/.test(r.erro)], [false, 409, true], 'a caixa do 201 (sem a prova) não recebe outro pedido: ' + r.erro); }
  ok(s.cancelar({ id: L3.id, quem: 'bia', agora: agora() }));
  /* a onda sem a prova, com carrinho de caixas livres: sai (não fala em falta de prova — tem onde pôr) */
  r = s.criarOnda({ pedidos: [um('301')], pendentes: fila3, quem: 'bia', agora: agora(), carrinhos: [{ numero: 2, caixas: 5 }] });
  assert.deepStrictEqual([r.ok, r.listas.length, 'sem_prova' in r], [true, 1, false], JSON.stringify(r).slice(0, 200));
  for (const l of r.listas) ok(s.cancelar({ id: l.id, quem: 'bia', agora: agora() }));
  /* a leitura volta com o 201 finalizado: a 01 solta (e fica gravado); a 02, do cancelado, segue até o 🔓 */
  fin = () => new Set(['201', '204']);
  r = ok(s.carrinhosEmUso({ pendentes: fila3 }));
  assert.deepStrictEqual([trav(r.presas[2]), 'sem_prova' in r], [['CAR-2-02>202'], false], 'a leitura voltou: o finalizado soltou, o cancelado segue travado');

  /* ═══ B — as rotas ═══ */
  ok(CAR.salvar({ numero: 1, caixas: 1, quem: 'diego' })); ok(CAR.salvar({ numero: 2, caixas: 3, quem: 'diego' }));
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  function empresa(nome, opcoes) {
    const dir = path.join(tmp, nome), o = Object.assign({ pedidos: [], filaInteira: true, vizinha: null }, opcoes);
    const conf = path.join(dir, 'conferidos.json');
    fs.mkdirSync(dir, { recursive: true });
    const h = RS.criar(Object.assign({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: nome,
      montarSeparacaoPorPedido: (filtro) => (!filtro && !o.filaInteira ? null : { ok: true, pedidos: filtro ? o.pedidos.filter((p) => p.marketplace === filtro) : o.pedidos }),
      depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }), erroDaPlanta: () => null, ehDefeito: () => false, agora, vizinha: () => o.vizinha },
    o.semConferidos ? {} : { CONFERIDOS_FILE: conf }));
    const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), sep = GS.criar({ arquivo: path.join(dir, 'galpao-separacao.json'), estoque: est, ehDefeito: () => false });
    ok(est.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 50, quem: 'conta', agora: agora() }));
    const pedir = async (method, rota, corpo) => { const res = {}; await h({ headers: { cookie: 'ana' }, corpo }, res, new URL('http://x/g' + rota), method); return res; };
    /* cria a lista pela ROTA com o carrinho, põe a peça de `postos` nas caixas e fecha */
    const separarPelaRota = async (carrinho, postos) => {
      const rr = await pedir('POST', '/separar-criar', { carrinho });
      assert.strictEqual(rr.st, 200, JSON.stringify(rr.corpo).slice(0, 200));
      const L = rr.corpo.lista, qtd = L.pedidos.filter((p) => postos.indexOf(p.id) >= 0).length;
      if (qtd) ok(sep.bipar({ id: L.id, endereco: 'A-01-01-01', sku: 'P1', qtd, envio: env('bip-rt'), quem: 'ana', agora: agora() }));
      for (const p of L.pedidos) if (postos.indexOf(p.id) >= 0) ok(sep.colocar({ id: L.id, sku: 'P1', caixa: p.caixa, envio: env('col-rt'), quem: 'ana', agora: agora() }));
      fechar(sep, L.id);
      return L;
    };
    return { o, h, conf, dir, sep, pedir, separarPelaRota };
  }
  const G = empresa('girassol');
  /* o 101 na CAR-1-01, com a peça; cancelado no Bling: sai da fila sem checkout. O 102 chega */
  G.o.pedidos = [um('101')];
  assert.deepStrictEqual(caixas(await G.separarPelaRota(1, ['101'])), ['101:CAR-1-01']);
  G.o.pedidos = [um('102')];
  const criar = () => G.pedir('POST', '/separar-criar', { carrinho: 1 });
  const RECUSA = 'todas as caixas do carrinho 1 estão esperando a embalagem (caixa 01 → pedido N101) — ';
  /* o arquivo dos conferidos AINDA NÃO EXISTE: é o registro vazio (ninguém finalizou) — o 102 é recusado. Antes: "sem arquivo" valia só a
     fila, e o 102 entrava na caixa do 101 */
  assert.strictEqual(fs.existsSync(G.conf), false);
  r = await criar();
  assert.deepStrictEqual([r.st, r.corpo.sem_prova, r.corpo.erro], [409, undefined, RECUSA + 'finalize os pedidos no checkout ou 🔓 libere as caixas que já foram esvaziadas'], 'sem o arquivo ainda: registro vazio');
  /* disponível e vazio (o caso do parecer): 409 */
  fs.writeFileSync(G.conf, '{}');
  r = await criar();
  assert.deepStrictEqual([r.st, r.corpo.sem_prova, trav(r.corpo.presas)], [409, undefined, ['CAR-1-01>101']], 'disponível e vazio: o 102 bloqueado');
  /* A LEITURA FALHA (o conteúdo torto, uma lista, null, vazio, uma pasta no lugar do arquivo): antes, 200 com o 102 na caixa 01 */
  const arqSepG = path.join(G.dir, 'galpao-separacao.json');
  antes = fs.readFileSync(arqSepG, 'utf8');
  const estragos = [['torto', () => fs.writeFileSync(G.conf, '{x')], ['uma lista', () => fs.writeFileSync(G.conf, '[]')], ['null', () => fs.writeFileSync(G.conf, 'null')], ['vazio', () => fs.writeFileSync(G.conf, '')],
    ['um texto', () => fs.writeFileSync(G.conf, '"abc"')], ['uma pasta no lugar', () => { fs.rmSync(G.conf); fs.mkdirSync(G.conf); }]];
  for (const [nome, estraga] of estragos) {
    estraga();
    r = await criar();
    assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.sem_prova, r.corpo.erro, trav(r.corpo.presas)], [409, false, true,
      RECUSA + SEM_PROVA + '. Tente de novo, use outro carrinho ou 🔓 libere as caixas que já foram esvaziadas', ['CAR-1-01>101']], nome + ': o 102 NÃO entra na caixa do 101');
    /* a tela dos carrinhos: a caixa travada, e o aviso com o porquê */
    r = await G.pedir('GET', '/separar-carrinhos');
    assert.deepStrictEqual([r.st, r.corpo.sem_prova, r.corpo.aviso, r.corpo.carrinhos.map((c) => [c.numero, trav(c.presas)])], [200, true,
      'não consegui ler os pedidos finalizados no checkout — sem a prova da baixa, as caixas com peça continuam bloqueadas: use as livres, ou 🔓 libere as que já foram esvaziadas', [[1, ['CAR-1-01>101']], [2, []]]], nome + ': a tela avisa');
    /* a onda: o carrinho 1 (todo travado) não entra; o 2, livre, leva o 102 */
    r = await G.pedir('POST', '/separar-onda', {});
    assert.deepStrictEqual([r.st, r.corpo.listas.map((l) => [l.carrinho, caixas(ok(G.sep.ver({ id: l.id })).lista)])], [200, [[2, ['102:CAR-2-01']]]], nome + ': a onda segue pelo carrinho livre');
    ok(G.sep.cancelar({ id: r.corpo.listas[0].id, quem: 'ana', agora: agora() }));
  }
  fs.rmdirSync(G.conf);
  assert.deepStrictEqual(Object.keys(JSON.parse(antes).listas).filter((id) => JSON.parse(fs.readFileSync(arqSepG, 'utf8')).listas[id].estado !== JSON.parse(antes).listas[id].estado), [], 'a lista do 101 não mudou');
  /* A LEITURA NORMALIZA: o registro válido de novo — o 101 (cancelado) segue travado; a consulta das caixas NUNCA mostra o 101 e o 102 juntos */
  fs.writeFileSync(G.conf, '{}');
  r = await criar();
  assert.deepStrictEqual([r.st, r.corpo.sem_prova], [409, undefined], 'normalizou: o cancelado segue travado até o 🔓');
  r = await G.pedir('GET', '/separar-carrinhos');
  assert.deepStrictEqual([r.corpo.sem_prova, r.corpo.aviso, r.corpo.carrinhos.map((c) => [c.numero, trav(c.presas)])], [undefined, undefined, [[1, ['CAR-1-01>101']], [2, []]]], 'só o 101 na CAR-1-01; sem aviso');
  assert.deepStrictEqual(GS.pedidosDaCaixa(arqSepG, 'CAR-1-01').pedidos.map((x) => x.id), ['101'], 'a caixa tem um pedido só');
  /* e se o 101 tivesse sido FINALIZADO (está nos conferidos): a caixa solta e o 102 entra */
  fs.writeFileSync(G.conf, JSON.stringify({ 101: { em: '2026-12-13T15:10:00.000Z' } }));
  r = await criar();
  assert.deepStrictEqual([r.st, caixas(r.corpo.lista)], [200, ['102:CAR-1-01']], 'finalizado: a caixa solta, e o 102 vai nela');
  ok(G.sep.cancelar({ id: r.corpo.lista.id, quem: 'ana', agora: agora() }));

  /* A EMPRESA SEM o arquivo dos conferidos configurado: não há prova a consultar — só a fila, como sempre (o cancelado solta a caixa) */
  { const S = empresa('sem-conf', { semConferidos: true, pedidos: [um('501')] });
    await S.separarPelaRota(1, ['501']);
    S.o.pedidos = [um('502')];
    r = await S.pedir('GET', '/separar-carrinhos');
    assert.deepStrictEqual([r.st, r.corpo.sem_prova, r.corpo.aviso, r.corpo.carrinhos.map((c) => trav(c.presas))], [200, undefined, undefined, [[], []]], 'sem o arquivo configurado: vale só a fila');
    r = await S.pedir('POST', '/separar-criar', { carrinho: 1 });
    assert.deepStrictEqual([r.st, caixas(r.corpo.lista)], [200, ['502:CAR-1-01']]); }

  /* A VIZINHA DO GALPÃO sem a prova (as caixas são do galpão): as caixas dela entram travadas aqui, e o aviso diz de quem */
  { const V = empresa('good', { pedidos: [um('901')] });
    await V.separarPelaRota(2, ['901']);            /* (o 901 na CAR-2-01, com a peça) */
    V.o.pedidos = [];                                /* (cancelado: saiu da fila sem checkout) */
    fs.writeFileSync(V.conf, '{x');                  /* (os conferidos da vizinha não leem) */
    const C = empresa('casa', { pedidos: [um('601'), um('602'), um('603')], vizinha: { nome: 'GOOD', separacao: V.h } });
    fs.writeFileSync(C.conf, '{}');
    r = await C.pedir('GET', '/separar-carrinhos');
    assert.deepStrictEqual([r.st, r.corpo.sem_prova, r.corpo.aviso, r.corpo.carrinhos.map((c) => [c.numero, (c.presas || []).map((x) => x.caixa + '>' + x.pedido + '@' + x.empresa)])], [200, true,
      'não consegui ler os pedidos finalizados no checkout da GOOD — sem a prova da baixa, as caixas com peça continuam bloqueadas: use as livres, ou 🔓 libere as que já foram esvaziadas', [[1, []], [2, ['CAR-2-01>901@GOOD']]]], 'a caixa da vizinha, travada, e o aviso com o nome dela');
    r = await C.pedir('POST', '/separar-criar', { carrinho: 2 });
    assert.deepStrictEqual([r.st, caixas(r.corpo.lista), r.corpo.lista.carrinho.presas], [200, ['601:CAR-2-02', '602:CAR-2-03'], ['CAR-2-01']], 'a lista daqui não usa a caixa da vizinha sem a prova');
    ok(C.sep.cancelar({ id: r.corpo.lista.id, quem: 'ana', agora: agora() }));
    /* a vizinha com a prova de volta (vazia): a caixa do cancelado dela segue travada, sem o aviso */
    fs.writeFileSync(V.conf, '{}');
    r = await C.pedir('GET', '/separar-carrinhos');
    assert.deepStrictEqual([r.corpo.sem_prova, r.corpo.aviso, (r.corpo.carrinhos[1].presas || []).map((x) => x.caixa)], [undefined, undefined, ['CAR-2-01']]);
    /* os dois avisos juntos: a vizinha que não responde E a prova daqui faltando */
    fs.writeFileSync(C.conf, '{x');
    C.o.pedidos = [um('601')]; await (async () => { fs.writeFileSync(C.conf, '{}'); await C.separarPelaRota(1, ['601']); C.o.pedidos = []; fs.writeFileSync(C.conf, '{x'); })();
    C.o.vizinha = { nome: 'GOOD', separacao: { carrinhosEmUso: () => ({ ok: false, erro: 'caiu' }) } };
    r = await C.pedir('GET', '/separar-carrinhos');
    assert.deepStrictEqual([r.st, r.corpo.sem_prova, r.corpo.aviso], [200, true, 'não deu pra conferir os carrinhos da GOOD (caiu) — ao criar a lista, o sistema confere de novo · ' +
      'não consegui ler os pedidos finalizados no checkout — sem a prova da baixa, as caixas com peça continuam bloqueadas: use as livres, ou 🔓 libere as que já foram esvaziadas'], 'os dois avisos'); }

  /* A FILA INTEIRA QUE NÃO LÊ (com o filtro de marketplace lendo): sem ela nenhuma caixa contaria como travada — nada é criado */
  { const F = empresa('fila', { pedidos: [um('701')] });
    fs.writeFileSync(F.conf, '{}');
    await F.separarPelaRota(1, ['701']);
    F.o.pedidos = [um('702')]; F.o.filaInteira = false;
    const arqF = path.join(F.dir, 'galpao-separacao.json'), antesF = fs.readFileSync(arqF, 'utf8');
    r = await F.pedir('POST', '/separar-criar', { carrinho: 1, mkt: 'ml' });
    assert.deepStrictEqual([r.st, r.corpo.erro, fs.readFileSync(arqF, 'utf8') === antesF], [500, 'não consegui montar os pedidos da separação', true], 'a fila inteira não leu: nada criado (antes: 200, o 702 na caixa do 701)');
    r = await F.pedir('POST', '/separar-onda', { mkt: 'ml' });
    assert.deepStrictEqual([r.st, r.corpo.erro, fs.readFileSync(arqF, 'utf8') === antesF], [500, 'não consegui montar os pedidos da separação', true], 'a onda também');
    F.o.filaInteira = true;
    r = await F.pedir('POST', '/separar-criar', { carrinho: 1, mkt: 'ml' });
    assert.deepStrictEqual([r.st, trav(r.corpo.presas)], [409, ['CAR-1-01>701']], 'a fila leu: a caixa do 701 (cancelado) segue travada'); }

  _fim = true;
  console.log('ok — a caixa do carrinho sem a prova da baixa: a consulta dos finalizados que falha não é "ninguém finalizou" — a caixa com peça continua ocupada (o 102 não entra na caixa do 101), a lista, a onda e o "não coube" seguem com as comprovadamente livres, a recusa e a tela dizem o porquê, o 🔓 continua soltando, nada é marcado sem a prova; o registro que não existe ou está vazio é válido; a leitura volta e as caixas não se misturam; a vizinha sem a prova entra travada; a fila inteira que não lê não cria nada');
})().catch((er) => { console.error(er); process.exit(1); });
