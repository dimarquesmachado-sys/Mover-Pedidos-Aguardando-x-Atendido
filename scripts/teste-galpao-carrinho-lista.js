'use strict';
/* 08/12 — A LISTA DE SEPARAÇÃO COM O 🛒 CARRINHO DE PICKING (passo 7b do WMS — docs/NORTE-WMS.md). O dono (06/12): "vc poderá
   atribuir cada pedido e seus produtos a uma caixa"; as escolhas (08/12): um pedido por caixa e a lista não passa do carrinho.
   Prova, com as peças de produção (arquivos temporários):
     A  a peça (lib/galpao-separacao › criarLista): um pedido por caixa, na ordem da fila, até encher (o resto fica pra
        próxima); a caixa de cada pedido (CAR-1-01…); o carrinho numa lista aberta não entra em outra; a lista que fecha
        (concluída, encerrada, cancelada) solta o carrinho; os que voltam (o que faltou da encerrada, a diferença de quem
        mudou) entram primeiro e, se não cabem, nada é criado; a caixa da lista de antes não vem junto; dividida, não;
        o carrinho torto; carrinhosEmUso (e o arquivo que não lê)
     B  as rotas (lib/checkout/rotas-galpao-separacao): o carrinho do cadastro (o que não existe: 400; o cadastro que não lê:
        500), a lista aberta da VIZINHA do galpão com o carrinho (409, com o nome dela), a vizinha que não responde (409, nada
        criado), a lista aberta desta empresa, /separar-carrinhos (o em uso daqui e da vizinha; o aviso), o resumo das listas
     C  a ligação de verdade (lib/checkout/rotas-operacao, Girassol e GOOD): a separação de cada uma se apresenta à vizinha, e o
        carrinho numa lista aberta da GOOD não entra numa lista da Girassol */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-car-lista-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const CAR = require('../lib/galpao-carrinhos');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 8, 12, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const ped = (id, itens) => ({ id, numero: 'N' + id, marketplace: 'ml', itens });
const caixas = (l) => l.pedidos.map((p) => p.id + (p.caixa ? ':' + p.caixa : '') + (p.de ? '<' : '') + (p.mudou ? '+' : ''));

(async () => {
  /* ═══ A — a peça ═══ */
  const arqS = path.join(tmp, 'a', 'galpao-separacao.json');
  const e = GE.criar({ arquivo: path.join(tmp, 'a', 'galpao-estoque.json') }), s = GS.criar({ arquivo: arqS, estoque: e, ehDefeito: () => false });
  ok(e.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 20, quem: 'conta', agora: agora() }));
  ok(e.definir({ endereco: 'A-01-01-02', sku: 'P2', qtd: 20, quem: 'conta', agora: agora() }));
  const fila = [ped('101', [{ sku: 'P1', qtd: 1 }]), ped('102', [{ sku: 'P2', qtd: 1 }]), ped('103', [{ sku: 'P1', qtd: 2 }]), ped('104', [{ sku: 'P2', qtd: 1 }]), ped('105', [{ sku: 'P1', qtd: 1 }])];
  const criar = (o) => s.criarLista(Object.assign({ pedidos: fila, quem: 'ana', agora: agora() }, o));
  /* o carrinho torto, e a lista dividida com carrinho: nada criado */
  for (const c of [{ numero: 0, caixas: 3 }, { numero: 10, caixas: 3 }, { numero: 1, caixas: 0 }, { numero: 1, caixas: 61 }, { numero: 1.5, caixas: 3 }, { numero: 1 }, {}])
    assert.deepStrictEqual(criar({ carrinho: c }), { ok: false, erro: 'carrinho inválido' }, JSON.stringify(c));
  assert.deepStrictEqual(criar({ carrinho: { numero: 1, caixas: 3 }, partes: 2 }), { ok: false, erro: 'a lista com carrinho não se divide entre os estoquistas — o carrinho é um só' });
  assert.ok(!fs.existsSync(arqS), 'nada gravado');
  /* um pedido por caixa, na ordem da fila, até encher; o resto fica pra próxima */
  const L1 = ok(criar({ carrinho: { numero: 1, caixas: 3 }, partes: 1 })).lista;
  assert.deepStrictEqual([caixas(L1), L1.carrinho], [['101:CAR-1-01', '102:CAR-1-02', '103:CAR-1-03'], { numero: 1, caixas: 3 }]);
  assert.deepStrictEqual(L1.linhas.map((ln) => ln.sku + '×' + ln.qtd), ['P1×3', 'P2×1'], 'só os produtos dos pedidos que couberam');
  assert.deepStrictEqual(s.carrinhosEmUso(), { ok: true, em_uso: { 1: { lista: L1.id, quem: 'ana', criada_em: L1.criada_em } }, presas: {} });   /* (item 4: sem a fila, nenhuma caixa travada) */
  /* o carrinho numa lista aberta não entra em outra (nada criado; os pedidos de fora continuam livres) */
  const r1 = criar({ carrinho: { numero: 1, caixas: 3 } });
  assert.deepStrictEqual(r1, { ok: false, st: 409, em_uso: { lista: L1.id, quem: 'ana', criada_em: L1.criada_em }, erro: 'o carrinho 1 está numa lista aberta (de ana) — feche ela ou escolha outro carrinho' });
  assert.strictEqual(s.listas().listas.length, 1);
  const L2 = ok(criar({ carrinho: { numero: 2, caixas: 5 } })).lista;
  assert.deepStrictEqual(caixas(L2), ['104:CAR-2-01', '105:CAR-2-02'], 'o carrinho maior que a fila: só os que sobraram, a partir da caixa 01');
  /* sem carrinho, como antes: nenhuma caixa */
  const L3 = ok(s.criarLista({ pedidos: fila.concat([ped('106', [{ sku: 'P2', qtd: 1 }])]), quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L3), 'carrinho' in L3], [['106'], false]);
  assert.deepStrictEqual(Object.keys(s.carrinhosEmUso().em_uso), ['1', '2']);
  /* a lista ENCERRADA solta o carrinho; o que faltou dela volta — os pedidos dela entram PRIMEIRO na próxima, e, se não cabem, nada é criado */
  /* (Codex, revisão de 11/12 — item 4: encerrar com peça na mão que uma caixa espera é recusado — teste-galpao-carrinho-embalagem.js; aqui,
     encerrada sem peça na mão) */
  ok(s.encerrar({ id: L1.id, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(Object.keys(s.carrinhosEmUso().em_uso), ['2'], 'encerrada: o carrinho 1 está livre');
  const pend = ['101', '102', '103', '107', '108'], novos = [ped('107', [{ sku: 'P2', qtd: 1 }]), ped('108', [{ sku: 'P1', qtd: 1 }])];
  const r2 = s.criarLista({ pedidos: novos, pendentes: pend, carrinho: { numero: 1, caixas: 2 }, quem: 'ana', agora: agora() });
  assert.deepStrictEqual(r2, { ok: false, st: 409, erro: 'os 3 pedidos que voltam de listas encerradas (ou que mudaram) não cabem nas 2 caixas do carrinho 1 — crie a lista sem carrinho ou com um maior' });
  assert.ok(!s.listas().listas.find((l) => l.id === L1.id).sobra_levada, 'nada criado: o que faltou da encerrada continua pra próxima');
  const L4 = ok(s.criarLista({ pedidos: novos, pendentes: pend, carrinho: { numero: 1, caixas: 4 }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(caixas(L4), ['107:CAR-1-01', '101:CAR-1-02<', '102:CAR-1-03<', '103:CAR-1-04<'], 'os 3 que voltam e 1 da fila (o 108 fica pra próxima); cada um com a caixa desta lista');
  /* a caixa da lista de antes não vem junto: a lista SEM carrinho que leva o que faltou não tem caixa nenhuma */
  ok(s.encerrar({ id: L4.id, quem: 'ana', agora: agora() }));
  const L5 = ok(s.criarLista({ pedidos: [], pendentes: pend, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L5).sort(), 'carrinho' in L5], [['101<', '102<', '103<', '107<'], false], 'sem a caixa de antes');
  ok(s.encerrar({ id: L5.id, quem: 'ana', agora: agora() }));
  /* a DIFERENÇA de quem mudou também volta primeiro (o 104 cresceu: 1 → 3) */
  const L6 = ok(s.criarLista({ pedidos: [ped('104', [{ sku: 'P2', qtd: 3 }]), ped('109', [{ sku: 'P1', qtd: 1 }]), ped('110', [{ sku: 'P1', qtd: 1 }])], carrinho: { numero: 3, caixas: 2 }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual(caixas(L6), ['109:CAR-3-01', '104:CAR-3-02+'], 'o que mudou e 1 da fila (o 110 fica)');
  /* a CONCLUÍDA solta o carrinho (o 2: tudo bipado e — 08/12, passo 7c — posto nas caixas) */
  ok(s.bipar({ id: L2.id, endereco: 'A-01-01-02', sku: 'P2', qtd: 1, envio: 'bip-car-0002', quem: 'ana', agora: agora() }));
  const b2 = ok(s.bipar({ id: L2.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-car-0003', quem: 'ana', agora: agora() }));
  assert.deepStrictEqual([b2.lista.estado, b2.lista.a_colocar], ['aberta', 2], '(7c) tudo pego, nada nas caixas: aberta');
  ok(s.colocar({ id: L2.id, sku: 'P2', caixa: 'CAR-2-01', envio: 'col-car-0001', quem: 'ana', agora: agora() }));
  assert.strictEqual(ok(s.colocar({ id: L2.id, sku: 'P1', caixa: 'CAR-2-02', envio: 'col-car-0002', quem: 'ana', agora: agora() })).lista.estado, 'concluida');
  assert.deepStrictEqual(Object.keys(s.carrinhosEmUso().em_uso), ['3'], 'concluída: o carrinho 2 está livre');
  /* a CANCELADA também */
  const L7 = ok(s.criarLista({ pedidos: [ped('111', [{ sku: 'P2', qtd: 1 }])], carrinho: { numero: 2, caixas: 1 }, quem: 'ana', agora: agora() })).lista;
  assert.deepStrictEqual([caixas(L7), Object.keys(s.carrinhosEmUso().em_uso)], [['111:CAR-2-01'], ['2', '3']]);
  ok(s.cancelar({ id: L7.id, quem: 'ana', agora: agora() }));
  assert.deepStrictEqual(Object.keys(s.carrinhosEmUso().em_uso), ['3']);
  /* o resumo das listas leva o carrinho e as caixas */
  const vista = s.ver({ id: L6.id }).lista;
  assert.deepStrictEqual([vista.carrinho, vista.pedidos.map((p) => p.caixa)], [{ numero: 3, caixas: 2 }, ['CAR-3-01', 'CAR-3-02']]);
  /* o arquivo que não lê: não diz "nenhum em uso" */
  { const salvo = fs.readFileSync(arqS, 'utf8'); fs.writeFileSync(arqS, '{torto');
    assert.deepStrictEqual(s.carrinhosEmUso(), { ok: false, erro: 'não consegui ler as listas de separação — nada foi mudado' });
    fs.writeFileSync(arqS, salvo); }

  /* ═══ B — as rotas ═══ */
  ok(CAR.salvar({ numero: 1, caixas: 2, nome: 'azul', quem: 'diego' })); ok(CAR.salvar({ numero: 2, caixas: 3, quem: 'diego' }));
  const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
  let viz = null, pedidosHoje = [];
  const dir = path.join(tmp, 'b');
  const h = RS.criar({ prefixo: '/g', json, readBody: async (req) => req.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: dir, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: pedidosHoje }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }),
    erroDaPlanta: () => null, ehDefeito: () => false, agora, vizinha: () => (typeof viz === 'function' ? viz() : viz) });
  const pedir = async (method, rota, corpo) => { const res = {}; const tratou = await h({ headers: { cookie: 'ana' }, corpo }, res, new URL('http://x/g' + rota), method); return Object.assign(res, { tratou }); };
  const eb = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
  ok(eb.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 20, quem: 'conta', agora: agora() }));
  pedidosHoje = [ped('201', [{ sku: 'P1', qtd: 1 }]), ped('202', [{ sku: 'P1', qtd: 1 }]), ped('203', [{ sku: 'P1', qtd: 1 }])];
  const carrinhosDaTela = async () => { const r = await pedir('GET', '/separar-carrinhos'); assert.strictEqual(r.st, 200, JSON.stringify(r.corpo)); return r.corpo; };
  assert.deepStrictEqual(await carrinhosDaTela(), { ok: true, carrinhos: [{ numero: 1, caixas: 2, nome: 'azul', em_uso: null }, { numero: 2, caixas: 3, nome: null, em_uso: null }] }, 'sem vizinha');
  let r = await pedir('POST', '/separar-criar', { carrinho: 9 });
  assert.deepStrictEqual([r.st, r.corpo], [400, { ok: false, erro: 'o carrinho 9 não está cadastrado' }]);
  /* o cadastro que não lê: 500 (nunca "sem carrinho") */
  { const salvo = fs.readFileSync(process.env.GALPAO_CARRINHOS_FILE, 'utf8'); fs.writeFileSync(process.env.GALPAO_CARRINHOS_FILE, '{x');
    r = await pedir('POST', '/separar-criar', { carrinho: 1 });
    assert.deepStrictEqual([r.st, r.corpo.erro], [500, 'não consegui ler o cadastro dos carrinhos']);
    r = await pedir('GET', '/separar-carrinhos');
    assert.deepStrictEqual([r.st, r.corpo.erro], [500, 'não consegui ler o cadastro dos carrinhos']);
    fs.writeFileSync(process.env.GALPAO_CARRINHOS_FILE, salvo); }
  /* a VIZINHA com o carrinho 1 numa lista aberta: 409 com o nome dela, nada criado; a tela mostra em uso na GOOD */
  const usoGood = { lista: 'LG', quem: 'lucas', criada_em: '2026-12-08T11:00:00.000Z' };
  viz = { nome: 'GOOD', separacao: { carrinhosEmUso: () => ({ ok: true, em_uso: { 1: usoGood } }) } };
  r = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.deepStrictEqual([r.st, r.corpo], [409, { ok: false, em_uso: Object.assign({ empresa: 'GOOD' }, usoGood), erro: 'o carrinho 1 está numa lista aberta da GOOD (de lucas) — feche ela ou escolha outro carrinho' }]);
  assert.deepStrictEqual((await pedir('GET', '/separar-listas')).corpo.listas, [], 'nada criado');
  assert.deepStrictEqual((await carrinhosDaTela()).carrinhos.map((c) => [c.numero, c.em_uso]), [[1, Object.assign({}, usoGood, { empresa: 'GOOD' })], [2, null]]);
  /* a vizinha que não responde não vira "livre": o criar recusa; a tela avisa */
  for (const [v, motivo] of [[{ nome: 'GOOD' }, 'o WMS da GOOD não está no ar'], [{ nome: 'GOOD', separacao: { carrinhosEmUso: () => ({ ok: false, erro: 'não consegui ler as listas de separação — nada foi mudado' }) } }, 'não consegui ler as listas de separação — nada foi mudado'],
    [{ nome: 'GOOD', separacao: { carrinhosEmUso: () => { throw new Error('caiu'); } } }, 'caiu'], [() => { throw new Error('ficha'); }, 'o WMS da empresa vizinha não está no ar']]) {
    viz = v;
    const nome = typeof v === 'function' ? 'empresa vizinha' : 'GOOD';
    r = await pedir('POST', '/separar-criar', { carrinho: 2 });
    assert.deepStrictEqual([r.st, r.corpo], [409, { ok: false, erro: 'não deu pra conferir se o carrinho 2 está livre na ' + nome + ' (' + motivo + ') — nada foi criado' }], motivo);
    const c = await carrinhosDaTela();
    assert.deepStrictEqual([c.aviso, c.carrinhos.map((x) => x.em_uso)], ['não deu pra conferir os carrinhos da ' + nome + ' (' + motivo + ') — ao criar a lista, o sistema confere de novo', [null, null]], motivo);
  }
  assert.deepStrictEqual((await pedir('GET', '/separar-listas')).corpo.listas, [], 'nada criado');
  /* livre nas duas: cria; a tela e as listas dizem o carrinho; outra lista com ele, não */
  viz = { nome: 'GOOD', separacao: { carrinhosEmUso: () => ({ ok: true, em_uso: {} }) } };
  r = await pedir('POST', '/separar-criar', { carrinho: '1', partes: 2 });
  assert.deepStrictEqual([r.st, r.corpo.erro], [400, 'a lista com carrinho não se divide entre os estoquistas — o carrinho é um só']);
  r = await pedir('POST', '/separar-criar', { carrinho: '1' });
  assert.deepStrictEqual([r.st, caixas(r.corpo.lista), r.corpo.lista.carrinho], [200, ['201:CAR-1-01', '202:CAR-1-02'], { numero: 1, caixas: 2 }], 'as caixas do cadastro (2): o 203 fica');
  const idB = r.corpo.lista.id;
  assert.deepStrictEqual((await pedir('GET', '/separar-listas')).corpo.listas.map((l) => [l.id, l.carrinho, l.pedidos]), [[idB, 1, 2]]);
  assert.deepStrictEqual((await carrinhosDaTela()).carrinhos.map((c) => [c.numero, c.em_uso && c.em_uso.lista, c.em_uso && c.em_uso.empresa]), [[1, idB, undefined], [2, null, null]], 'em uso aqui (sem o nome da empresa)');
  r = await pedir('POST', '/separar-criar', { carrinho: 1 });
  assert.deepStrictEqual([r.st, r.corpo.em_uso.lista], [409, idB]);
  r = await pedir('POST', '/separar-criar', {});
  assert.deepStrictEqual([r.st, caixas(r.corpo.lista)], [200, ['203']], 'sem carrinho, como antes');
  /* a separação daqui responde à vizinha (a peça que a operação apresenta — C) */
  assert.deepStrictEqual(h.carrinhosEmUso().em_uso[1].lista, idB);
  /* o arquivo das listas que não lê: a tela dos carrinhos é 500 (nunca "todos livres") */
  { const arq = path.join(dir, 'galpao-separacao.json'), salvo = fs.readFileSync(arq, 'utf8'); fs.writeFileSync(arq, '[');
    r = await pedir('GET', '/separar-carrinhos');
    assert.deepStrictEqual([r.st, r.corpo.ok], [500, false]);
    fs.writeFileSync(arq, salvo); }

  /* ═══ C — a ligação de verdade: Girassol e GOOD ═══ */
  { const V = require('../lib/checkout/galpao-vizinha');
    V._limpar();
    const { criar: criarOp, PECAS } = require('../lib/checkout/rotas-operacao');
    const respostas = {};
    const P = (id) => {
      const Pc = {}; for (const n of PECAS) Pc[n] = () => {};
      return Object.assign(Pc, { tag: id.toUpperCase(), marca: require(path.join(raiz, id === 'girassol' ? 'girassol-backup-offline' : 'good-checkout-offline', 'painel-marca.js')),
        PAUSA_MS: 0, CACHE_DIR: path.join(tmp, 'op-' + id), locCache: {}, MANIFEST_FILE: '/x', CONFERIDOS_FILE: path.join(tmp, 'op-' + id, 'conf.json'),
        statusValores: {}, statusDetalhes: {}, statusMlSync: {}, ehAdmin: () => false, lerAdmins: () => [],
        validarSessao: (c) => (c ? { nome: c } : null), readBody: async (req) => req.corpo, json: (res, st, o) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(o)); },
        readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (er) { return d; } },
        montarSeparacaoPorPedido: () => ({ ok: true, pedidos: [ped('301', [{ sku: 'P1', qtd: 1 }])] }) });
    };
    const opGira = criarOp('girassol', P('girassol')); criarOp('good', P('good'));
    /* uma lista aberta da GOOD com o carrinho 2 */
    fs.mkdirSync(path.join(tmp, 'op-good'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'op-good', 'galpao-separacao.json'), JSON.stringify({ recontar: {}, listas: { LG: { id: 'LG', criada_em: '2026-12-08T11:00:00.000Z', quem: 'lucas', estado: 'aberta',
      carrinho: { numero: 2, caixas: 3 }, pedidos: [{ id: '900', numero: '900', caixa: 'CAR-2-01' }], linhas: [] },
      /* (Codex, revisão de 11/12 — item 4) e uma FECHADA com o carrinho 3: a caixa 02 tem peça do 301, que ainda está na fila da GOOD — travada */
      LH: { id: 'LH', criada_em: '2026-12-08T10:00:00.000Z', quem: 'lucas', estado: 'concluida', carrinho: { numero: 3, caixas: 2 }, pedidos: [{ id: '301', numero: '301', caixa: 'CAR-3-02' }],
        linhas: [{ chave: 'P1', sku: 'P1', pegar: [], postos: { 301: 1 } }] } } }));
    const vs = V.de('girassol').separacao;
    assert.ok(vs && typeof vs.carrinhosEmUso === 'function', 'a separação da GOOD se apresenta à vizinha: ' + JSON.stringify(vs));
    assert.deepStrictEqual(vs.carrinhosEmUso(), { ok: true, em_uso: { 2: { lista: 'LG', quem: 'lucas', criada_em: '2026-12-08T11:00:00.000Z' } },
      presas: { 3: [{ caixa: 'CAR-3-02', numero: '301', pedido: '301', lista: 'LH' }] } }, 'a separação da GOOD se apresenta à vizinha (item 4: e as caixas travadas dela, pela fila dela)');
    const pedirOp = async (method, rota, corpo) => { const res = {}; await opGira({ headers: { cookie: 'ana' }, corpo }, res, new URL('http://x/girassol-backup-offline' + rota), method); return res; };
    let x = await pedirOp('GET', '/separar-carrinhos');
    assert.deepStrictEqual([x.st, x.corpo.carrinhos.map((c) => [c.numero, c.em_uso && c.em_uso.empresa])], [200, [[1, null], [2, 'GOOD']]], 'a Girassol vê o carrinho 2 em uso na GOOD');
    x = await pedirOp('POST', '/separar-criar', { carrinho: 2 });
    assert.deepStrictEqual([x.st, x.corpo.em_uso && x.corpo.em_uso.empresa], [409, 'GOOD'], 'e não cria lista com ele');
    /* (item 4) o 🔓 da Girassol libera a caixa travada da GOOD (pela peça que a GOOD apresenta) */
    assert.strictEqual(typeof vs.liberarCaixas, 'function', 'a GOOD apresenta o liberar à vizinha');
    x = await pedirOp('POST', '/separar-caixas-liberar', { numero: 3 });
    assert.deepStrictEqual([x.st, x.corpo.liberou, vs.carrinhosEmUso().presas], [200, [{ caixa: 'CAR-3-02', numero: '301', pedido: '301', empresa: 'GOOD' }], {}], JSON.stringify(x.corpo));
    V._limpar(); }

  _fim = true;
  console.log('ok — a lista com o 🛒 carrinho: um pedido por caixa até encher (o resto fica), a caixa de cada pedido, o carrinho em uso (aqui e na vizinha do galpão) não entra em outra, a lista que fecha solta, os que voltam primeiro (e se não cabem, nada), sem dividir; as rotas e a ligação de verdade Girassol × GOOD');
})().catch((er) => { console.error(er); process.exit(1); });
