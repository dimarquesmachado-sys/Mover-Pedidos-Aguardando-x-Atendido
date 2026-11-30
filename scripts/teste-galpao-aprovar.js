'use strict';
/* 30/11 — APROVAR A CONTAGEM DO GALPÃO NO BLING. Prova, com as peças de produção:
   A. a peça que escreve no Bling ganha a SAÍDA (mesmas travas da entrada: código exato, kit recusado, depósito, POST sem
      repetição, resposta perdida = ambíguo) e o saldo físico NO DEPÓSITO em lote (40 por chamada; o número do depósito
      certo; sem número = fora, nunca zero);
   B. a tela do admin: sessão, admin EXPLÍCITO (lista vazia = ninguém), a lista (contado × Bling, diferença, alerta,
      bloqueios: sem depósito, sem saldo, pedido em aberto, sem confirmação), aprovar lança entrada (+) ou saída (−) da
      diferença com o que o admin VIU (contado ou saldo que mudou = recusa), diferença grande só um a um, pedido em
      aberto só marcando que conferiu, o registro antes da escrita (queda no meio = "confira"), o ambíguo que o admin
      resolve, um lote por vez, 3 falhas de conexão param, recontou = volta a pendente, registro ilegível recusa;
   C. a montagem: rotas-operacao liga com o depósito da empresa e a MESMA fila da Localização; a barra leva pra tela. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-apr-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const GE = require('../lib/galpao-estoque');
const R = require('../lib/checkout/rotas-galpao-aprovar');
const { criar: criarEntrada } = require('../lib/checkout/estoque-entrada');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const T0 = Date.parse('2026-12-02T13:00:00Z');

/* um Bling de mentira: produtos por código, saldo físico por depósito, e o que foi lançado */
function blingFalso() {
  const B = { produtos: {}, saldo: {}, lancados: [], gets: [], args: [], escrita: null, formato: 'total', falhaSaldo: false, parado: null };
  B.add = (id, codigo, o) => { B.produtos[codigo] = Object.assign({ id, codigo, formato: 'S', precoCusto: 10 }, o || {}); };
  B.get = async (p, ...resto) => {
    B.gets.push(p); B.args.push(resto);
    if (B.parado && B.parado.test(p)) return new Promise(() => {});   /* um Bling que aceita e nunca responde */
    let m = /^\/produtos\?codigo=([^&]+)/.exec(p);
    if (m) { const c = decodeURIComponent(m[1]); return { ok: true, status: 200, data: { data: Object.values(B.produtos).filter((x) => x.codigo.toUpperCase().includes(c.toUpperCase())) } }; }
    m = /^\/produtos\/(\d+)$/.exec(p);
    if (m) { const x = Object.values(B.produtos).find((y) => String(y.id) === m[1]); return x ? { ok: true, status: 200, data: { data: x } } : { ok: false, status: 404 }; }
    m = /^\/estoques\/saldos\/(\d+)\?(.*)$/.exec(p);
    if (m) {
      if (B.falhaSaldo) return { ok: false, status: 503 };
      const ids = m[2].split('&').map((x) => x.replace('idsProdutos[]=', ''));
      return { ok: true, status: 200, data: { data: ids.filter((id) => B.saldo[id] !== undefined).map((id) => (B.formato === 'total'
        ? { produto: { id: Number(id) }, saldoFisicoTotal: B.saldo[id], saldoVirtualTotal: B.saldo[id] - 1 }
        : { produto: { id: Number(id) }, saldoFisicoTotal: 999, depositos: [{ id: 1, saldoFisico: 777 }, { id: Number(m[1]), saldoFisico: B.saldo[id] }] })) } };
    }
    return { ok: false, status: 404 };
  };
  B.write = async (metodo, p, corpo, op) => {
    B.lancados.push({ metodo, p, corpo, op });
    if (B.escrita) return B.escrita(corpo);
    const id = String(corpo.produto.id);
    B.saldo[id] = (B.saldo[id] || 0) + (corpo.operacao === 'E' ? corpo.quantidade : -corpo.quantidade);
    return { ok: true, status: 201, data: { data: { id: 1 } } };
  };
  return B;
}

(async () => {
  /* ═══ A ═══ */
  { const B = blingFalso();
    const L = criarEntrada({ blingGet: B.get, blingWrite: B.write, PAUSA_MS: 0, sleep: async () => {} });
    assert.deepStrictEqual(await L.saldosNoDeposito([1], ''), { ok: false, erro: 'depósito não configurado para esta empresa' });
    for (let i = 1; i <= 45; i++) B.saldo[String(i)] = i * 2;
    B.saldo['46'] = 'x';
    let r = await L.saldosNoDeposito(Array.from({ length: 46 }, (_, i) => i + 1).concat(['abc', 3]), '555');
    assert.deepStrictEqual([r.ok, Object.keys(r.saldos).length, r.saldos['45'], '46' in r.saldos], [true, 45, 90, false], 'lê o físico; sem número fica fora');
    assert.deepStrictEqual(B.gets.map((g) => g.split('?')[0]), ['/estoques/saldos/555', '/estoques/saldos/555'], 'em lote de 40, no depósito pedido');
    assert.strictEqual(B.gets[0].split('&').length, 40);
    B.formato = 'depositos';
    r = await L.saldosNoDeposito([7], '555');
    assert.deepStrictEqual(r.saldos, { 7: 14 }, 'com a lista de depósitos, o número do depósito certo (não o total, nem outro depósito)');
    B.falhaSaldo = true;
    assert.deepStrictEqual(await L.saldosNoDeposito([7], '555'), { ok: false, erro: 'não consegui ler o saldo no Bling (HTTP 503)' });
    B.falhaSaldo = false;
    /* o prazo de quem chama vai até o blingGet (Codex #1021); sem prazo, a chamada é a de sempre */
    { const ctl = new AbortController(); B.args.length = 0;
      await L.saldosNoDeposito([7], '555', ctl.signal); await L.saldosNoDeposito([7], '555');
      B.add(77, 'PRZ-1'); await L.acharProduto('PRZ-1', ctl.signal); await L.acharProduto('PRZ-1');
      assert.deepStrictEqual(B.args, [[3, ctl.signal], [], [3, ctl.signal], []]); }
    /* a saída */
    B.add(70, 'SAI-1'); B.add(71, 'SAI-10'); B.add(72, 'KIT-1', { formato: 'E' }); B.add(73, 'PAI-1', { formato: 'V' });
    B.saldo['71'] = 5;
    assert.deepStrictEqual(await L.saida({ sku: 'SAI-1', quantidade: 0, depositoId: 9 }), { ok: false, erro: 'quantidade inválida' });
    assert.ok(/depósito não configurado/.test((await L.saida({ sku: 'SAI-1', quantidade: 1 })).erro));
    assert.ok(/KIT/.test((await L.saida({ sku: 'KIT-1', quantidade: 1, depositoId: 9 })).erro));
    assert.ok(/PAI da grade/.test((await L.saida({ sku: 'PAI-1', quantidade: 1, depositoId: 9 })).erro));
    assert.ok(/não encontrado/.test((await L.saida({ sku: 'NADA', quantidade: 1, depositoId: 9 })).erro));
    assert.strictEqual(B.lancados.length, 0, 'as recusas não escreveram');
    r = await L.saida({ sku: 'sai-10', quantidade: 2, observacao: 'teste', depositoId: '9' });
    assert.deepStrictEqual([r.ok, r.produto_id, r.quantidade], [true, 71, 2], 'código EXATO: SAI-10, não o SAI-1 que vem antes na busca');
    assert.deepStrictEqual(B.lancados[0], { metodo: 'POST', p: '/estoques', corpo: { produto: { id: 71 }, deposito: { id: 9 }, operacao: 'S', quantidade: 2, observacoes: 'teste' }, op: { semRetryDeRede: true } });
    B.escrita = () => ({ ok: false, ambiguo: true, status: 429 });   /* o blingWrite marca a rede caída mesmo com status */
    r = await L.saida({ sku: 'SAI-10', quantidade: 1, depositoId: 9 });
    assert.deepStrictEqual([r.ambiguo, /falha de rede/.test(r.erro)], [true, true], 'falha de rede = ambíguo');
    B.escrita = () => ({ ok: false, status: 0 });
    assert.deepStrictEqual((await L.saida({ sku: 'SAI-10', quantidade: 1, depositoId: 9 })).ambiguo, true, 'sem resposta = ambíguo');
    B.escrita = () => ({ ok: false, status: 422, data: { error: { description: 'saldo insuficiente' } } });
    r = await L.saida({ sku: 'SAI-10', quantidade: 1, depositoId: 9 });
    assert.deepStrictEqual([r.ok, r.ambiguo, r.erro], [false, false, 'o Bling recusou (HTTP 422): saldo insuficiente'], 'recusa com motivo não é ambígua');
  }

  /* ═══ A2 — a contagem guarda o ZERO e trava o produto que o admin está lançando (Codex #1021) ═══ */
  { const e = GE.criar({ arquivo: path.join(tmp, 'a2', 'est.json') });
    e.definir({ endereco: 'A01-0-1', sku: 'zz-1', qtd: 3, produto: { nome: 'Zê', id: 9 }, quem: 'joao', agora: T0 });
    e.definir({ endereco: 'E05-3', sku: 'zz-1', qtd: 2, quem: 'joao', agora: T0 + 1 });
    e.definir({ endereco: 'A01-0-1', sku: 'zz-1', qtd: 0, quem: 'ana', agora: T0 + 2 });
    assert.deepStrictEqual(e.resumo().produtos.map((p) => [p.chave, p.total, !!p.zerado]), [['ZZ-1', 2, false]], 'ainda tem em outro lugar: não é zero');
    e.definir({ endereco: 'E05-3', sku: 'ZZ-1', qtd: 0, quem: 'ana', agora: T0 + 3 });
    let p = e.resumo().produtos[0];
    assert.deepStrictEqual([p.chave, p.sku, p.total, p.locais, p.nome, p.id, p.ultimo_em, p.zerado], ['ZZ-1', 'zz-1', 0, [], 'Zê', '9', new Date(T0 + 3).toISOString(), { em: 'E05-3', por: 'ana' }],
      'o último lugar zerado: "contado 0", com o produto e quem zerou');
    e.definir({ endereco: 'B01-1', sku: 'zz-1', qtd: 4, quem: 'joao', agora: T0 + 4 });
    p = e.resumo().produtos[0];
    assert.deepStrictEqual([p.total, p.zerado, p.nome, p.sku], [4, undefined, 'Zê', 'zz-1'], 'contou de novo: deixa de ser zero, e o cadastro volta junto');
    e.definir({ endereco: 'B01-1', sku: 'nunca', qtd: 0, produto: { nome: 'Nunca' }, quem: 'joao', agora: T0 + 5 });
    assert.deepStrictEqual(e.resumo().produtos.map((x) => [x.chave, x.total, !!x.zerado]), [['NUNCA', 0, true], ['ZZ-1', 4, false]], 'zero declarado de quem nunca foi contado também conta');
    /* a trava */
    assert.strictEqual(e.travar('zz-1'), true);
    assert.strictEqual(e.travar('ZZ-1'), false, 'já travado');
    const outro = GE.criar({ arquivo: path.join(tmp, 'a2', 'est.json') });   /* a Localização usa OUTRA instância no mesmo arquivo */
    assert.deepStrictEqual([outro.definir({ endereco: 'B01-1', sku: 'zz-1', qtd: 9 }).travado, outro.mover({ de: 'B01-1', para: 'E05-3', sku: 'Zz-1' }).travado], [true, true]);
    assert.strictEqual(outro.definir({ endereco: 'B01-1', sku: 'nunca', qtd: 1 }).ok, true, 'só o produto travado');
    assert.strictEqual(GE.criar({ arquivo: path.join(tmp, 'a3', 'est.json') }).definir({ endereco: 'B01-1', sku: 'zz-1', qtd: 1 }).ok, true, 'a trava é do arquivo da empresa');
    e.soltar('zz-1');
    assert.strictEqual(outro.definir({ endereco: 'B01-1', sku: 'zz-1', qtd: 5 }).ok, true, 'soltou');
    /* arquivo de antes, sem "zerados": lê e grava normal */
    fs.writeFileSync(path.join(tmp, 'a2', 'velho.json'), JSON.stringify({ itens: { 'A01-0-1': { X: { sku: 'x', qtd: 1 } } }, mov: [] }));
    const v = GE.criar({ arquivo: path.join(tmp, 'a2', 'velho.json') });
    assert.deepStrictEqual([v.resumo().produtos.length, v.definir({ endereco: 'A01-0-1', sku: 'x', qtd: 0 }).ok, v.resumo().produtos[0].total], [1, true, 0]); }

  /* ═══ B ═══ */
  const ENV = 'TESTE_APR_DEPOSITO_GERAL';
  function mundo(pasta, o) {
    o = o || {};
    const cache = o.dir || path.join(tmp, pasta);
    const B = blingFalso();
    const relogio = { t: T0 };
    const fila = {}, ganchos = { fila: null };
    const ctx = {
      prefixo: '/' + pasta, marca: require(path.join(raiz, pasta, 'painel-marca.js')), CACHE_DIR: cache, envDeposito: ENV,
      readBody: async (req) => { if (req.corpo === 'quebrado') throw new Error('json'); return req.corpo; },
      validarSessao: (c) => (c === 'adm' ? { nome: 'diego' } : c === 'ok' ? { nome: 'joao' } : null),
      json: (res, st, obj) => { res.st = st; res.o = obj; },
      ehAdmin: (n) => n === 'diego', lerAdmins: () => (o.semAdmins ? [] : ['diego']),
      blingGet: B.get, blingWrite: B.write, PAUSA_MS: 0, sleep: async () => {}, agora: () => relogio.t, blingPrazoMs: o.prazo || 2000,
      filaDe: async (sku) => { if (ganchos.fila) await ganchos.fila(sku); return fila[String(sku).toUpperCase()] || { atendido: 0, aguardando: 0, pedidos: 0 }; },
    };
    const h = R.criar(ctx);
    const chama = async (method, caminho, cookie, corpo) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(b) { this.corpo = b; } };
      const tratou = await h({ headers: { cookie: cookie === undefined ? 'adm' : cookie }, corpo }, res, new URL('http://x' + caminho), method);
      return Object.assign(res, { tratou });
    };
    const est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    return { ctx, chama, B, relogio, fila, est, cache, ganchos };
  }
  assert.throws(() => R.criar({ prefixo: '/x' }), /falta json/);

  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const P = '/' + pasta, M = mundo(pasta);
    delete process.env[ENV];
    for (const [m, c] of [['GET', '/galpao-aprovar'], ['GET', '/galpao-aprovar-lista'], ['POST', '/galpao-aprovar-aplicar'], ['POST', '/galpao-aprovar-resolver']]) {
      let x = await M.chama(m, P + c, null);
      assert.deepStrictEqual([x.tratou, x.st], [true, 401], pasta + ': sem sessão em ' + c);
      x = await M.chama(m, P + c, 'ok');
      assert.deepStrictEqual([x.st, x.o.erro], [403, 'só o responsável (admin) aprova a contagem no Bling'], pasta + ': estoquista em ' + c);
    }
    { const S = mundo(pasta, { semAdmins: true });
      const x = await S.chama('GET', P + '/galpao-aprovar-lista');
      assert.strictEqual(x.st, 403, 'sem lista de admins, NINGUÉM aprova'); }
    let x = await M.chama('GET', P + '/galpao-aprovar');
    assert.ok(x.st === 200 && x.corpo.includes("const MOD = '" + P + "'") && x.corpo.includes(M.ctx.marca.NOME) && !/\{\{[A-Z_]+\}\}/.test(x.corpo), pasta + ': a tela com a marca');
    x = await M.chama('GET', P + '/galpao-aprovarx');
    assert.strictEqual(x.tratou, false);
    x = await M.chama('GET', P + '/galpao-aprovar-nada');
    assert.strictEqual(x.st, 404);

    /* a contagem: 4 produtos */
    M.B.add(101, 'LIXA-1'); M.B.add(102, 'LIXA-2'); M.B.add(103, 'DISCO'); M.B.add(104, 'BROCA'); M.B.add(105, 'COLA');
    Object.assign(M.B.saldo, { 101: 10, 102: 20, 103: 7, 104: 50, 105: 3 });
    M.est.definir({ endereco: 'A01-0-1', sku: 'lixa-1', qtd: 8, produto: { nome: 'Lixa 1', id: 101 }, quem: 'joao', agora: T0 - 9e5 });
    M.est.definir({ endereco: 'E05-3', sku: 'LIXA-1', qtd: 4, quem: 'joao', agora: T0 - 8e5 });            /* 12 no total: +2 */
    M.est.definir({ endereco: 'A01-0-2', sku: 'lixa-2', qtd: 17, produto: { nome: 'Lixa 2' }, quem: 'joao', agora: T0 - 7e5 });  /* sem id: −3 */
    M.est.definir({ endereco: 'A01-1-1', sku: 'disco', qtd: 7, produto: { id: 103 }, quem: 'joao', agora: T0 - 6e5 });          /* confere */
    M.est.definir({ endereco: 'A01-1-2', sku: 'broca', qtd: 30, produto: { id: 104 }, quem: 'joao', agora: T0 - 5e5 });          /* −20: alerta */
    M.est.definir({ endereco: 'A01-1-2', sku: 'cola', qtd: 5, produto: { id: 105 }, quem: 'joao', agora: T0 - 4e5 });            /* +2, com pedido */
    M.fila.COLA = { atendido: 1, aguardando: 0, pedidos: 1 };

    /* sem depósito configurado: mostra, mas tudo bloqueado e nada consulta saldo */
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([x.st, x.o.deposito, x.o.produtos.length, x.o.produtos.every((p) => /depósito desta empresa não configurado/.test(p.bloqueio))], [200, null, 5, true]);
    assert.ok(!M.B.gets.some((g) => g.indexOf('/estoques/') === 0));
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 12, bling: 10 }] });
    assert.ok(/depósito desta empresa não configurado/.test(x.o.erro) && M.B.lancados.length === 0);

    process.env[ENV] = '555';
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    const por = (k) => x.o.produtos.find((p) => p.chave === k);
    assert.deepStrictEqual([por('LIXA-1').total, por('LIXA-1').bling, por('LIXA-1').delta, por('LIXA-1').alerta, por('LIXA-1').bloqueio], [12, 10, 2, false, null]);
    assert.deepStrictEqual([por('LIXA-2').bling, por('LIXA-2').delta, por('LIXA-2').bloqueio], [20, -3, null], 'sem id guardado: acha pelo código');
    assert.deepStrictEqual([por('DISCO').delta, por('BROCA').delta, por('BROCA').alerta, por('COLA').bloqueio], [0, -20, true, 'pedidos']);
    assert.deepStrictEqual(x.o.produtos.map((p) => p.chave), ['BROCA', 'LIXA-2', 'COLA', 'LIXA-1', 'DISCO'], 'maior diferença primeiro');

    /* o que o admin VIU: contagem ou saldo que mudou = recusa */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 11, bling: 10 }] });
    assert.deepStrictEqual([x.o.itens[0].ok, /a contagem mudou \(você viu 11, agora é 12\)/.test(x.o.itens[0].erro)], [false, true]);
    M.B.saldo['101'] = 9;
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 12, bling: 10 }] });
    assert.ok(/o saldo do Bling mudou \(você viu 10, agora é 9\)/.test(x.o.itens[0].erro));
    assert.strictEqual(M.B.lancados.length, 0, 'nada lançado nas recusas');
    M.B.saldo['101'] = 10;
    /* aprova: entrada de +2 (com custo) e saída de −3, na ordem e no depósito da empresa */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'lixa-1', contado: 12, bling: 10 }, { chave: 'LIXA-2', contado: 17, bling: 20 }, { chave: 'LIXA-1', contado: 12, bling: 10 }] });
    assert.deepStrictEqual(x.o.itens.map((i) => [i.chave, i.ok, i.delta, i.operacao]), [['LIXA-1', true, 2, 'E'], ['LIXA-2', true, -3, 'S']], 'repetido no lote entra uma vez');
    assert.deepStrictEqual(M.B.lancados.map((l) => [l.corpo.produto.id, l.corpo.deposito.id, l.corpo.operacao, l.corpo.quantidade, l.corpo.custo]), [[101, 555, 'E', 2, 10], [102, 555, 'S', 3, undefined]]);
    assert.ok(/^Contagem do galpão: contado 12 \(A01-0-1:8 E05-3:4\), Bling tinha 10 — aprovado por diego$/.test(M.B.lancados[0].corpo.observacoes), M.B.lancados[0].corpo.observacoes);
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([x.o.produtos.map((p) => p.chave).sort(), x.o.aprovados.map((a) => [a.chave, a.ultima.delta, a.ultima.quem]).sort()],
      [['BROCA', 'COLA', 'DISCO'], [['LIXA-1', 2, 'diego'], ['LIXA-2', -3, 'diego']]], 'aprovado sai da lista');
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 12, bling: 12 }] });
    assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].ja, M.B.lancados.length], [true, true, 2], 'aprovar de novo não lança de novo');
    /* confere (0): registra sem escrever */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DISCO', contado: 7, bling: 7 }] });
    assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].delta, M.B.lancados.length], [true, 0, 2]);
    /* diferença grande: no lote não; um a um sim */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'BROCA', contado: 30, bling: 50 }] });
    assert.ok(/diferença grande \(-20\)/.test(x.o.itens[0].erro) && M.B.lancados.length === 2);
    /* pedido em aberto: só marcando que conferiu */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'COLA', contado: 5, bling: 3 }] });
    assert.ok(/tem pedido em aberto/.test(x.o.itens[0].erro) && M.B.lancados.length === 2);
    M.fila.COLA = { atendido: 0, aguardando: 0, pedidos: 0, aguardando_incompleto: true };
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'COLA', contado: 5, bling: 3 }] });
    assert.ok(/tem pedido em aberto/.test(x.o.itens[0].erro), 'aguardando que não carregou também bloqueia');
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'COLA', contado: 5, bling: 3, forcar: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].delta], [true, 2]);
    /* resposta perdida do Bling: fica "confira", não volta a pendente sozinho */
    M.B.escrita = () => ({ ok: false, ambiguo: true });
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'BROCA', contado: 30, bling: 50, um_a_um: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].ambiguo], [false, true]);
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([x.o.produtos[0].chave, x.o.produtos[0].estado, /confira lá/.test(x.o.produtos[0].bloqueio)], ['BROCA', 'conferir', true]);
    M.B.escrita = null;
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'BROCA', contado: 30, bling: 50, um_a_um: true }] });
    assert.ok(/sem confirmação/.test(x.o.itens[0].erro) && M.B.lancados.length === 4, 'sem resolver, não lança de novo');
    x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'broca' });
    assert.deepStrictEqual([x.st, /entrou: true\/false/.test(x.o.erro)], [400, true]);
    x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'DISCO', entrou: true });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'não há lançamento sem confirmação pra este produto']);
    x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'broca', entrou: false });
    assert.strictEqual(x.st, 200);
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'BROCA', contado: 30, bling: 50, um_a_um: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, M.B.saldo['104']], [true, 30], 'não entrou → aprova de novo');
    /* o ambíguo que ENTROU vale como aprovado */
    M.est.definir({ endereco: 'A01-0-1', sku: 'lixa-1', qtd: 9, quem: 'joao', agora: T0 + 1000 });   /* recontou: volta a pendente, contra o saldo NOVO */
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([por('LIXA-1').total, por('LIXA-1').bling, por('LIXA-1').delta, por('LIXA-1').estado], [13, 12, 1, 'pendente'], 'recontou');
    M.B.escrita = () => ({ ok: false, status: 0 });
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 13, bling: 12 }] });
    assert.strictEqual(x.o.itens[0].ambiguo, true);
    M.B.escrita = null;
    x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'LIXA-1', entrou: true });
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.ok(!x.o.produtos.some((p) => p.chave === 'LIXA-1') && x.o.aprovados.find((a) => a.chave === 'LIXA-1').ultima.resolvido_por === 'diego', 'entrou = aprovado');
    /* queda no meio: o registro "em andamento" velho vira "confira" */
    { const arq = path.join(M.cache, 'galpao-aprovacoes.json'), d = JSON.parse(fs.readFileSync(arq, 'utf8'));
      M.est.definir({ endereco: 'A01-0-2', sku: 'lixa-2', qtd: 18, quem: 'joao', agora: T0 + 2000 });
      d.aprovacoes['LIXA-2'].push({ id: 'x', contagem_em: new Date(T0 + 2000).toISOString(), contado: 18, em_andamento: true, quem: 'diego', quando: new Date(T0).toISOString() });
      fs.writeFileSync(arq, JSON.stringify(d));
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.strictEqual(por('LIXA-2').estado, 'lancando', 'em andamento recente');
      M.relogio.t += 121000;
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.strictEqual(por('LIXA-2').estado, 'conferir', 'em andamento velho = o processo caiu: confira');
      x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'LIXA-2', entrou: false });
      assert.strictEqual(x.st, 200); }
    /* o registro gravado ANTES da escrita: no meio do POST, já está lá como em andamento */
    { M.est.definir({ endereco: 'A01-1-1', sku: 'disco', qtd: 6, quem: 'joao', agora: M.relogio.t });
      let visto = null;
      M.B.escrita = (corpo) => { visto = JSON.parse(fs.readFileSync(path.join(M.cache, 'galpao-aprovacoes.json'), 'utf8')).aprovacoes.DISCO.slice(-1)[0]; M.B.escrita = null; return M.B.write('POST', '/estoques', corpo); };
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DISCO', contado: 6, bling: 7 }] });
      assert.deepStrictEqual([visto.em_andamento, visto.delta, x.o.itens[0].ok], [true, -1, true]); }
    /* um lote por vez */
    { M.est.definir({ endereco: 'A01-1-1', sku: 'disco', qtd: 8, quem: 'joao', agora: M.relogio.t + 1 });
      let soltar;
      M.B.escrita = (corpo) => new Promise((ok) => { soltar = () => { M.B.escrita = null; ok(M.B.write('POST', '/estoques', corpo)); }; });
      const p1 = M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DISCO', contado: 8, bling: 6 }] });
      await new Promise((ok) => setTimeout(ok, 30));
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DISCO', contado: 8, bling: 6 }] });
      assert.deepStrictEqual([x.st, /já há um lote/.test(x.o.erro)], [409, true]);
      x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'DISCO', entrou: true });
      assert.strictEqual(x.st, 409, 'nem resolver no meio do lote');
      soltar();
      x = await p1;
      assert.strictEqual(x.o.itens[0].ok, true); }
    /* 3 falhas de conexão seguidas param o lote */
    { M.B.falhaSaldo = true;
      for (const [s, q] of [['p1', 1], ['p2', 1], ['p3', 1], ['p4', 1]]) { M.B.add(200 + Number(s[1]), s.toUpperCase()); M.est.definir({ endereco: 'B01-1', sku: s, qtd: q, produto: { id: 200 + Number(s[1]) } }); }
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: ['P1', 'P2', 'P3', 'P4'].map((c) => ({ chave: c, contado: 1, bling: 0 })) });
      assert.deepStrictEqual([x.o.itens.length, x.o.itens[3].parou], [4, true], 'parou depois da 3ª');
      M.B.falhaSaldo = false; }
    /* contado ZERO: aparece com a baixa inteira (é alerta: só um a um) e aprova até zero */
    { M.B.add(300, 'ZERO1'); M.B.saldo['300'] = 5;
      M.est.definir({ endereco: 'A01-0-1', sku: 'zero1', qtd: 3, produto: { id: 300 }, quem: 'joao', agora: M.relogio.t });
      M.est.definir({ endereco: 'A01-0-1', sku: 'zero1', qtd: 0, quem: 'joao', agora: M.relogio.t + 1 });
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('ZERO1').total, por('ZERO1').bling, por('ZERO1').delta, por('ZERO1').alerta, por('ZERO1').zerado], [0, 5, -5, true, { em: 'A01-0-1', por: 'joao' }]);
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'ZERO1', contado: 0, bling: 5, um_a_um: true }] });
      assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].delta, M.B.saldo['300']], [true, -5, 0], 'baixa até zero'); }
    /* o estoquista mexendo no produto ENQUANTO o admin aprova: a contagem está travada, e o lançado é o que foi conferido */
    { M.B.add(301, 'TRV'); M.B.saldo['301'] = 2;
      M.est.definir({ endereco: 'A01-0-2', sku: 'trv', qtd: 4, produto: { id: 301 }, quem: 'joao', agora: M.relogio.t });
      const tentativas = [];
      M.ganchos.fila = async (sku) => { if (sku.toUpperCase() === 'TRV') tentativas.push(M.est.definir({ endereco: 'A01-0-2', sku: 'trv', qtd: 20 }), M.est.mover({ de: 'A01-0-2', para: 'E05-3', sku: 'trv', qtd: 1 })); };
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'TRV', contado: 4, bling: 2 }] });
      M.ganchos.fila = null;
      assert.deepStrictEqual([tentativas.map((r) => r.travado), x.o.itens[0].ok, x.o.itens[0].delta, M.B.saldo['301']], [[true, true], true, 2, 4], 'travado durante; lançou a diferença conferida');
      assert.strictEqual(M.est.definir({ endereco: 'A01-0-2', sku: 'trv', qtd: 5 }).ok, true, 'soltou depois');
      /* e solta também quando o item é recusado */
      M.ganchos.fila = async () => {};
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'TRV', contado: 99, bling: 4 }] });
      M.ganchos.fila = null;
      assert.ok(/a contagem mudou/.test(x.o.itens[0].erro) && M.est.definir({ endereco: 'A01-0-2', sku: 'trv', qtd: 5 }).ok, 'recusado: solta'); }
    /* a rota da Localização responde 409 com o produto travado */
    if (pasta === 'girassol-backup-offline') {
      const G = require('../lib/galpao-enderecos');
      G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 0, aptos: 2 }).enderecos, 'x');
      const Lc = require('../lib/checkout/rotas-galpao-local').criar({ prefixo: P, marca: M.ctx.marca, readJson: () => ({}), CACHE_DIR: M.cache, MANIFEST_FILE: '/x', CONFERIDOS_FILE: '/x',
        readBody: async (rq) => rq.corpo, validarSessao: () => ({ nome: 'joao' }), json: (res, st, o) => { res.st = st; res.o = o; } });
      const res = {};
      M.est.travar('trv');
      await Lc({ headers: {}, corpo: { codigo: 'A01-0-1', sku: 'trv', qtd: 3 } }, res, new URL('http://x' + P + '/localizacao-definir'), 'POST');
      assert.deepStrictEqual([res.st, res.o.travado], [409, true]);
      await Lc({ headers: {}, corpo: { de: 'A01-0-2', para: 'A01-0-1', sku: 'trv' } }, res, new URL('http://x' + P + '/localizacao-mover'), 'POST');
      assert.deepStrictEqual([res.st, res.o.travado], [409, true]);
      M.est.soltar('trv');
    }
    /* corpo e lista vazios */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', 'quebrado');
    assert.strictEqual(x.st, 400);
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [] });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'nenhum item escolhido']);
    /* registro ilegível: a lista não finge que nada foi lançado, e nada é aplicado */
    { const arq = path.join(M.cache, 'galpao-aprovacoes.json'), salvo = fs.readFileSync(arq, 'utf8'), n0 = M.B.lancados.length;
      fs.writeFileSync(arq, '{x');
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([x.st, /registro das aprovações/.test(x.o.erro)], [500, true]);
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'P1', contado: 1, bling: 0 }] });
      assert.ok(/registro das aprovações/.test(x.o.itens[0].erro) && M.B.lancados.length === n0 && fs.readFileSync(arq, 'utf8') === '{x');
      fs.writeFileSync(arq, salvo); }
    delete process.env[ENV];
  }
  /* um Bling que aceita a conexão e nunca responde: o item falha no prazo, a trava solta e o lote libera (Codex #1021) */
  { process.env[ENV] = '555';
    const M = mundo('girassol-backup-offline', { dir: path.join(tmp, 'parado'), prazo: 100 });
    M.B.add(901, 'PAR-1'); M.B.add(902, 'PAR-2'); M.B.saldo['901'] = 1; M.B.saldo['902'] = 1;
    M.est.definir({ endereco: 'A01-0-1', sku: 'par-1', qtd: 3, produto: { id: 901 }, quem: 'joao', agora: T0 });
    M.est.definir({ endereco: 'A01-0-1', sku: 'par-2', qtd: 3, quem: 'joao', agora: T0 });   /* sem id: precisa achar pelo código */
    M.B.add(903, 'PAR-3'); M.est.definir({ endereco: 'A01-0-1', sku: 'par-3', qtd: 1, quem: 'joao', agora: T0 });
    M.B.parado = /^\/estoques\/saldos\//;
    let x = await M.chama('POST', '/girassol-backup-offline/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'PAR-1', contado: 3, bling: 1 }] });
    assert.deepStrictEqual([x.st, /não respondeu ao ler o saldo/.test(x.o.itens[0].erro)], [200, true], 'saldo parado: falha no prazo');
    assert.strictEqual(M.est.definir({ endereco: 'A01-0-1', sku: 'par-1', qtd: 3 }).ok, true, 'a trava soltou');
    assert.ok(M.B.args.filter((a) => a[1]).every((a) => a[1].aborted), 'e a consulta foi CANCELADA');
    M.B.parado = /^\/produtos\?codigo=/;
    x = await M.chama('POST', '/girassol-backup-offline/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'PAR-2', contado: 3, bling: 1 }] });
    assert.deepStrictEqual([x.st, /não respondeu ao procurar o produto/.test(x.o.itens[0].erro)], [200, true], 'busca do produto parada: falha no prazo (o lote não ficou ocupado)');
    /* a lista também não fica pendurada: mostra o aviso e segue */
    const nBuscas = M.B.gets.length;
    M.B.parado = /^\/(produtos\?codigo=|estoques\/saldos\/)/;   /* a lista com a busca E o saldo parados */
    x = await M.chama('GET', '/girassol-backup-offline/galpao-aprovar-lista');
    assert.strictEqual(M.B.gets.slice(nBuscas).filter((g) => g.indexOf('/produtos?codigo=') === 0).length, 1, 'parado no 1º: não pergunta o resto (30 s cada somariam minutos)');
    const p2 = x.o.produtos.find((p) => p.chave === 'PAR-2');
    assert.deepStrictEqual([x.st, /não respondeu/.test(x.o.erro_saldo), /o Bling não respondeu agora/.test(p2.bloqueio)], [200, true, true]);
    M.B.parado = null;
    x = await M.chama('POST', '/girassol-backup-offline/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'PAR-1', contado: 3, bling: 1 }] });
    assert.deepStrictEqual([x.o.itens[0].ok, M.B.saldo['901']], [true, 3], 'Bling de volta: aprova');
    delete process.env[ENV]; }

  /* o alerta */
  assert.deepStrictEqual([R.alerta(4, 0), R.alerta(5, 0), R.alerta(5, 25), R.alerta(5, 26), R.alerta(-10, 50), R.alerta(-9, 50)], [false, true, true, false, true, false]);

  /* ═══ a tela: o código dela, rodado aqui ═══ */
  { const html = require('../lib/checkout/painel/galpao-aprovar').renderizar(require(path.join(raiz, 'amb-checkout-offline', 'painel-marca.js')));
    const sc = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.strictEqual(sc.length, 1);
    const el = () => ({ addEventListener() {}, set innerHTML(v) { this._h = v; }, get innerHTML() { return this._h; }, textContent: '', className: '', disabled: false, checked: true });
    const elems = {};
    const doc = { getElementById: (id) => elems[id] || (elems[id] = el()), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
    let responder = () => new Promise(() => {});
    const F = new Function('document', 'fetch', sc[0] + '\nreturn { marcavel, linha, aprovar };')(doc, (...a) => responder(...a));
    /* o porquê de não ter aprovado fica na tela DEPOIS de atualizar a lista (Codex #1021) */
    { const prod = { chave: 'X9', sku: 'X9', nome: 'X9', total: 4, bling: 2, delta: 2, alerta: false, bloqueio: null, estado: 'pendente', locais: [{ endereco: 'A01-0-1', qtd: 4 }], fila: {} };
      responder = async (u) => ({ ok: true, status: 200, json: async () => (/aplicar/.test(u) ? { ok: true, itens: [{ chave: 'X9', ok: false, erro: 'a contagem mudou (você viu 3, agora é 4)' }] }
        : { ok: true, deposito: '555', produtos: [prod], aprovados: [] }) });
      await F.aprovar([{ chave: 'X9', contado: 3, bling: 2 }]);
      assert.ok(/0 aprovado.*X9 — a contagem mudou/.test(elems.msg.textContent) && elems.msg.className === 'msg erro', 'o resultado ficou: ' + elems.msg.textContent);
      assert.ok(elems.lista.innerHTML.includes('não aprovado agora: a contagem mudou (você viu 3, agora é 4)'), 'e o porquê ficou na linha');
      responder = async (u) => ({ ok: true, status: 200, json: async () => (/aplicar/.test(u) ? { ok: true, itens: [{ chave: 'X9', ok: true, delta: 2 }] } : { ok: true, deposito: '555', produtos: [prod], aprovados: [] }) });
      await F.aprovar([{ chave: 'X9', contado: 4, bling: 2 }]);
      assert.ok(!elems.lista.innerHTML.includes('não aprovado agora') && /1 aprovado/.test(elems.msg.textContent), 'aprovou: some o aviso'); }
    const base = { estado: 'pendente', bloqueio: null, delta: 2, alerta: false, chave: 'X', sku: 'X', locais: [{ endereco: 'A01-0-1', qtd: 2 }], total: 2, bling: 0, fila: {} };
    assert.deepStrictEqual([F.marcavel(base), F.marcavel(Object.assign({}, base, { alerta: true })), F.marcavel(Object.assign({}, base, { bloqueio: 'pedidos' })),
      F.marcavel(Object.assign({}, base, { delta: null })), F.marcavel(Object.assign({}, base, { estado: 'conferir' }))], [true, false, false, false, false], 'o "aprovar os marcados" nunca leva alerta, bloqueado ou sem saldo');
    const lp = F.linha(Object.assign({}, base, { bloqueio: 'pedidos', fila: { atendido: 1, aguardando: 2 } }), 0);
    assert.ok(lp.includes('conferi os pedidos') && lp.includes('🛒 3 em pedidos (1 atendido · 2 aguardando)') && !lp.includes('class="sel"'), lp);
    const lc = F.linha(Object.assign({}, base, { estado: 'conferir', bloqueio: 'o último lançamento ficou sem confirmação do Bling — confira lá e diga se entrou' }), 1);
    assert.ok(lc.includes('Entrou no Bling') && lc.includes('Não entrou') && !lc.includes('Aprovar'), lc);
    assert.ok(F.linha(Object.assign({}, base, { zerado: { em: 'A01-0-1', por: 'joao' }, total: 0 }), 4).includes('contado ZERO — tirado de A01-0-1 por joao'), 'o zero aparece como zero');
    assert.ok(F.linha(Object.assign({}, base, { alerta: true, delta: -20 }), 2).includes('🔴 diferença grande') && F.linha(Object.assign({}, base, { delta: -3 }), 3).includes('Aprovar -3')); }

  /* ═══ C ═══ */
  const ro = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(ro.includes('    if (await _rotasGalpaoLocal(req, res, urlObj, method)) return true;\n    if (await _rotasGalpaoAprovar(req, res, urlObj, method)) return true;\n'), 'a rota não está montada');
  { const ka = require.resolve('../lib/checkout/rotas-galpao-aprovar'), salvo = require.cache[ka];
    const recebeu = [];
    require.cache[ka] = { id: ka, filename: ka, loaded: true, exports: { criar: (cfg) => { recebeu.push(cfg); return async () => false; } } };
    delete require.cache[require.resolve('../lib/checkout/rotas-operacao')];
    const { criar, PECAS } = require('../lib/checkout/rotas-operacao');
    const Pc = {}; for (const n of PECAS) Pc[n] = () => {};
    Object.assign(Pc, { tag: 'T', marca: {}, PAUSA_MS: 7, CACHE_DIR: '/tmp/x', locCache: {}, MANIFEST_FILE: '/tmp/m', CONFERIDOS_FILE: '/tmp/c', statusValores: {}, statusDetalhes: {}, statusMlSync: {} });
    try { for (const emp of ['girassol', 'amb', 'good']) criar(emp, Pc); }
    finally { require.cache[ka] = salvo; delete require.cache[require.resolve('../lib/checkout/rotas-operacao')]; }
    assert.deepStrictEqual(recebeu.map((c) => [c.prefixo, c.envDeposito, c.blingGet === Pc.blingGet, c.blingWrite === Pc.blingWrite, c.ehAdmin === Pc.ehAdmin, c.lerAdmins === Pc.lerAdmins, typeof c.filaDe, c.CACHE_DIR]),
      [['/girassol-backup-offline', 'GIRABKP_DEPOSITO_GERAL', true, true, true, true, 'function', '/tmp/x'], ['/amb-checkout-offline', 'AMBBKP_DEPOSITO_GERAL', true, true, true, true, 'function', '/tmp/x'],
       ['/good-checkout-offline', 'GOODBKP_DEPOSITO_GERAL', true, true, true, true, 'function', '/tmp/x']], 'a ligação');
    assert.ok(/filaDe: _rotasGalpaoLocal\.filaDe/.test(ro), 'a fila é a MESMA da Localização');
  }
  const nav = fs.readFileSync(path.join(raiz, 'public/comum/nav.js'), 'utf8');
  const ie = nav.slice(nav.indexOf('function itensEstoque'), nav.indexOf('function itensDevolucoes'));
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline'])
    assert.ok(new RegExp("indexOf\\('/" + pasta + "'\\) === 0\\) return \\[[^\\n]*\\['✅ Aprovar contagem', '/" + pasta + "/galpao-aprovar'\\]\\]").test(ie), 'a barra de ' + pasta + ' não leva pra aprovação DELA');
  _fim = true;
  console.log('ok — aprovar contagem: saída e saldo do depósito na peça que escreve no Bling; só admin explícito; contado × Bling com o que o admin viu, + entrada / − saída, alerta um a um, pedido em aberto só conferido, registro antes da escrita, ambíguo resolvido pelo admin, um lote por vez; nas três');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
