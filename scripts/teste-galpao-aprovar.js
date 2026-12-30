'use strict';
/* 30/11 — APROVAR A CONTAGEM DO GALPÃO NO BLING. Prova, com as peças de produção:
   A. a peça que escreve no Bling ganha a SAÍDA (mesmas travas da entrada: código exato, kit recusado, depósito, POST sem
      repetição, resposta perdida = ambíguo) e o saldo físico NO DEPÓSITO em lote (40 por chamada; o número do depósito
      certo; sem número = fora, nunca zero);
   B. a tela do admin: sessão, admin EXPLÍCITO (lista vazia = ninguém), a lista (contado × o Bling DA HORA DA CONTAGEM —
      revisão de 30/11: o que vendeu depois não vira sobra; sem essa referência, contra o Bling de agora, com o porquê e
      só um a um —, diferença, alerta,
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
    /* 05/12 — o ERRO DO LADO DO BLING (5xx) é INCERTO: ele pode ter gravado e só depois falhado ao responder (achado da revisão
       do GPT: a aprovação voltava a "pendente" e aprovava de novo). Na saída e na entrada; o 4xx continua conclusivo */
    for (const st of [500, 502, 503, 504]) {
      B.escrita = () => ({ ok: false, status: st, raw: 'Internal Server Error' });
      for (const [f, o] of [['saida', 'saída'], ['entrada', 'entrada']]) {
        r = await L[f]({ sku: 'SAI-10', quantidade: 1, depositoId: 9 });
        assert.deepStrictEqual([r.ok, r.ambiguo, r.erro], [false, true, 'o Bling deu erro do lado dele — NÃO SEI se a ' + o + ' foi registrada. Confira antes de lançar de novo. o Bling respondeu com erro (HTTP ' + st + '): Internal Server Error'], f + ' HTTP ' + st);
      }
    }
    for (const st of [400, 404, 409, 429, 499]) {
      B.escrita = () => ({ ok: false, status: st });
      assert.deepStrictEqual([(await L.saida({ sku: 'SAI-10', quantidade: 1, depositoId: 9 })).ambiguo, (await L.entrada({ sku: 'SAI-10', quantidade: 1, depositoId: 9 })).ambiguo], [false, false], 'HTTP ' + st + ' é recusa');
    }
  }

  /* ═══ A2 — a contagem guarda o ZERO e trava o produto que o admin está lançando (Codex #1021) ═══ */
  { const e = GE.criar({ arquivo: path.join(tmp, 'a2', 'est.json') });
    e.definir({ endereco: 'A-01-01-01', sku: 'zz-1', qtd: 3, produto: { nome: 'Zê', id: 9 }, quem: 'joao', agora: T0 });
    e.definir({ endereco: 'E-05-03-01', sku: 'zz-1', qtd: 2, quem: 'joao', agora: T0 + 1 });
    e.definir({ endereco: 'A-01-01-01', sku: 'zz-1', qtd: 0, quem: 'ana', agora: T0 + 2 });
    assert.deepStrictEqual(e.resumo().produtos.map((p) => [p.chave, p.total, !!p.zerado]), [['ZZ-1', 2, false]], 'ainda tem em outro lugar: não é zero');
    e.definir({ endereco: 'E-05-03-01', sku: 'ZZ-1', qtd: 0, quem: 'ana', agora: T0 + 3 });
    let p = e.resumo().produtos[0];
    assert.deepStrictEqual([p.chave, p.sku, p.total, p.locais, p.nome, p.id, p.ultimo_em, p.zerado], ['ZZ-1', 'zz-1', 0, [], 'Zê', '9', new Date(T0 + 3).toISOString(), { em: 'E-05-03-01', por: 'ana' }],
      'o último lugar zerado: "contado 0", com o produto e quem zerou');
    e.definir({ endereco: 'B-01-01-01', sku: 'zz-1', qtd: 4, quem: 'joao', agora: T0 + 4 });
    p = e.resumo().produtos[0];
    assert.deepStrictEqual([p.total, p.zerado, p.nome, p.sku], [4, undefined, 'Zê', 'zz-1'], 'contou de novo: deixa de ser zero, e o cadastro volta junto');
    e.definir({ endereco: 'B-01-01-01', sku: 'nunca', qtd: 0, produto: { nome: 'Nunca' }, quem: 'joao', agora: T0 + 5 });
    assert.deepStrictEqual(e.resumo().produtos.map((x) => [x.chave, x.total, !!x.zerado]), [['NUNCA', 0, true], ['ZZ-1', 4, false]], 'zero declarado de quem nunca foi contado também conta');
    /* a trava */
    assert.strictEqual(e.travar('zz-1'), true);
    assert.strictEqual(e.travar('ZZ-1'), false, 'já travado');
    const outro = GE.criar({ arquivo: path.join(tmp, 'a2', 'est.json') });   /* a Localização usa OUTRA instância no mesmo arquivo */
    assert.deepStrictEqual([outro.definir({ endereco: 'B-01-01-01', sku: 'zz-1', qtd: 9 }).travado, outro.mover({ de: 'B-01-01-01', para: 'E-05-03-01', sku: 'Zz-1' }).travado], [true, true]);
    assert.strictEqual(outro.definir({ endereco: 'B-01-01-01', sku: 'nunca', qtd: 1 }).ok, true, 'só o produto travado');
    assert.strictEqual(GE.criar({ arquivo: path.join(tmp, 'a3', 'est.json') }).definir({ endereco: 'B-01-01-01', sku: 'zz-1', qtd: 1 }).ok, true, 'a trava é do arquivo da empresa');
    e.soltar('zz-1');
    assert.strictEqual(outro.definir({ endereco: 'B-01-01-01', sku: 'zz-1', qtd: 5 }).ok, true, 'soltou');
    /* arquivo de antes, sem "zerados": lê e grava normal */
    fs.writeFileSync(path.join(tmp, 'a2', 'velho.json'), JSON.stringify({ itens: { 'A-01-01-01': { X: { sku: 'x', qtd: 1 } } }, mov: [] }));
    const v = GE.criar({ arquivo: path.join(tmp, 'a2', 'velho.json') });
    assert.deepStrictEqual([v.resumo().produtos.length, v.definir({ endereco: 'A-01-01-01', sku: 'x', qtd: 0 }).ok, v.resumo().produtos[0].total], [1, true, 0]); }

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
    if (o.ehDefeito) ctx.ehDefeito = o.ehDefeito;   /* 02/12: a área de defeito (sem isto, a da planta do galpão — o J-13) */
    const h = R.criar(ctx);
    const chama = async (method, caminho, cookie, corpo) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(b) { this.corpo = b; } };
      const tratou = await h({ headers: { cookie: cookie === undefined ? 'adm' : cookie }, corpo }, res, new URL('http://x' + caminho), method);
      return Object.assign(res, { tratou });
    };
    const est = GE.criar({ arquivo: path.join(cache, 'galpao-estoque.json') });
    /* contar como a rota da Localização conta: grava e, com `ref`, a foto do Bling daquela hora (o saldo e a fila) */
    const conta = (end, sku, qtd, o2) => {
      o2 = o2 || {};
      const r = est.definir(Object.assign({ endereco: end, sku, qtd, produto: o2.produto, quem: o2.quem || 'joao', agora: o2.agora == null ? relogio.t : o2.agora }, typeof o2.defeito === 'boolean' ? { defeito: o2.defeito } : {}));
      if (r.ok && o2.ref !== undefined) est.referencia({ sku, id: r.referencia.id, bling: o2.ref, fila: o2.fila, deposito: o2.dep });
      return r;
    };
    return { ctx, chama, B, relogio, fila, est, cache, ganchos, conta };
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

    /* a contagem: cada endereço com a FOTO do Bling daquela hora (como a rota da Localização grava) */
    M.B.add(101, 'LIXA-1'); M.B.add(102, 'LIXA-2'); M.B.add(103, 'DISCO'); M.B.add(104, 'BROCA'); M.B.add(105, 'COLA'); M.B.add(106, 'VENDEU'); M.B.add(107, 'VELHO');
    Object.assign(M.B.saldo, { 101: 10, 102: 20, 103: 7, 104: 50, 105: 3, 106: 3, 107: 2 });
    M.conta('A-01-01-01', 'lixa-1', 8, { produto: { nome: 'Lixa 1', id: 101 }, agora: T0 - 9e5, ref: 10 });
    M.conta('E-05-03-01', 'LIXA-1', 4, { agora: T0 - 8e5, ref: 10 });                                              /* 12 contra 10: +2 */
    M.conta('A-01-01-02', 'lixa-2', 17, { produto: { nome: 'Lixa 2' }, agora: T0 - 7e5, ref: 20 });             /* sem id: −3 */
    M.conta('A-01-02-01', 'disco', 7, { produto: { id: 103 }, agora: T0 - 6e5, ref: 7 });                         /* confere */
    M.conta('A-01-02-02', 'broca', 30, { produto: { id: 104 }, agora: T0 - 5e5, ref: 50 });                       /* −20: alerta */
    M.conta('A-01-02-02', 'cola', 5, { produto: { id: 105 }, agora: T0 - 4e5, ref: 3, fila: { atendido: 1 } });  /* +2, com pedido NA HORA */
    /* O CASO DA REVISÃO: contou 5 com o Bling em 5; depois vendeu 2 (saiu da prateleira e do Bling) — não é sobra */
    M.conta('A-01-01-01', 'vendeu', 5, { produto: { id: 106 }, agora: T0 - 3e5, ref: 5 });
    /* contado antes da referência existir (o arquivo de antes desta versão): contra o Bling de agora, com aviso, um a um */
    M.conta('A-01-01-02', 'velho', 4, { produto: { id: 107 }, agora: T0 - 2e5 });
    { const arq = path.join(M.cache, 'galpao-estoque.json'), d = JSON.parse(fs.readFileSync(arq, 'utf8')); delete d.itens['A-01-01-02'].VELHO.ref; fs.writeFileSync(arq, JSON.stringify(d)); }

    /* sem depósito configurado: mostra, mas tudo bloqueado e nada consulta saldo */
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([x.st, x.o.deposito, x.o.produtos.length, x.o.produtos.every((p) => /depósito desta empresa não configurado/.test(p.bloqueio))], [200, null, 7, true]);
    assert.ok(!M.B.gets.some((g) => g.indexOf('/estoques/') === 0));
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 12, bling: 10, base: 'contagem' }] });
    assert.ok(/depósito desta empresa não configurado/.test(x.o.erro) && M.B.lancados.length === 0);

    process.env[ENV] = '555';
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    const por = (k) => x.o.produtos.find((p) => p.chave === k);
    assert.deepStrictEqual([por('LIXA-1').total, por('LIXA-1').base, por('LIXA-1').bling_contagem, por('LIXA-1').bling, por('LIXA-1').delta, por('LIXA-1').alerta, por('LIXA-1').bloqueio, por('LIXA-1').incerta],
      [12, 'contagem', 10, 10, 2, false, null, null]);
    assert.deepStrictEqual([por('LIXA-1').ref_em, por('LIXA-2').bling_contagem, por('LIXA-2').bling, por('LIXA-2').delta, por('LIXA-2').bloqueio], [new Date(T0 - 8e5).toISOString(), 20, 20, -3, null], 'sem id guardado: acha pelo código (o "agora")');
    assert.deepStrictEqual([por('DISCO').delta, por('BROCA').delta, por('BROCA').alerta, por('COLA').bloqueio, por('COLA').fila_contagem], [0, -20, true, 'pedidos', { atendido: 1, aguardando: 0, incompleto: false }],
      'o pedido que bloqueia é o da HORA da contagem (a fila de agora está vazia)');
    assert.deepStrictEqual([por('VENDEU').bling_contagem, por('VENDEU').bling, por('VENDEU').delta], [5, 3, 0], 'vendeu DEPOIS da contagem: diferença 0, não +2');
    assert.deepStrictEqual([por('VELHO').base, por('VELHO').bling_contagem, por('VELHO').bling, por('VELHO').delta, /contado antes da referência/.test(por('VELHO').incerta), por('VELHO').bloqueio],
      ['agora', null, 2, 2, true, null], 'sem a foto: contra o Bling de agora, com o porquê');
    assert.ok(/ — A-01-01-02$/.test(por('VELHO').incerta), 'e onde: ' + por('VELHO').incerta);
    assert.deepStrictEqual(x.o.produtos.map((p) => p.chave), ['BROCA', 'LIXA-2', 'COLA', 'LIXA-1', 'VELHO', 'DISCO', 'VENDEU'], 'maior diferença primeiro');

    /* o que o admin VIU: contagem, base ou saldo que mudou = recusa */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 11, bling: 10, base: 'contagem' }] });
    assert.deepStrictEqual([x.o.itens[0].ok, /a contagem mudou \(você viu 11, agora é 12\)/.test(x.o.itens[0].erro)], [false, true]);
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 12, bling: 10 }] });
    assert.ok(/chegou o saldo do Bling da hora da contagem/.test(x.o.itens[0].erro), 'tela velha (sem a base): recusa');
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 12, bling: 9, base: 'contagem' }] });
    assert.strictEqual(x.o.itens[0].erro, 'o saldo da hora da contagem mudou (você viu 9, agora é 10) — atualize e confira');
    assert.strictEqual(M.B.lancados.length, 0, 'nada lançado nas recusas');
    /* o Bling de AGORA mudou (vendeu 1 depois da contagem): não importa — a diferença é a da hora da contagem */
    M.B.saldo['101'] = 9;
    const g0 = M.B.gets.length;
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'lixa-1', contado: 12, bling: 10, base: 'contagem' }, { chave: 'LIXA-2', contado: 17, bling: 20, base: 'contagem' }, { chave: 'LIXA-1', contado: 12, bling: 10, base: 'contagem' }] });
    assert.deepStrictEqual(x.o.itens.map((i) => [i.chave, i.ok, i.delta, i.operacao, i.aviso]), [['LIXA-1', true, 2, 'E', undefined], ['LIXA-2', true, -3, 'S', undefined]], 'repetido no lote entra uma vez');
    assert.deepStrictEqual(M.B.lancados.map((l) => [l.corpo.produto.id, l.corpo.deposito.id, l.corpo.operacao, l.corpo.quantidade, l.corpo.custo]), [[101, 555, 'E', 2, 10], [102, 555, 'S', 3, undefined]]);
    assert.strictEqual(M.B.saldo['101'], 11, 'o Bling ficou com o que está na prateleira: 12 contados − 1 vendido depois');
    assert.ok(/^Contagem do galpão: contado 12 \(A-01-01-01:8 E-05-03-01:4\), Bling tinha 10 na contagem — aprovado por diego$/.test(M.B.lancados[0].corpo.observacoes), M.B.lancados[0].corpo.observacoes);
    assert.ok(M.B.gets.length > g0 && !M.B.gets.slice(g0).some((g) => g.indexOf('/estoques/saldos/') === 0), 'com a referência, aprovar não precisa do saldo de agora');
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([x.o.produtos.map((p) => p.chave).sort(), x.o.aprovados.map((a) => [a.chave, a.ultima.delta, a.ultima.quem, a.ultima.base, a.ultima.bling_contagem]).sort()],
      [['BROCA', 'COLA', 'DISCO', 'VELHO', 'VENDEU'], [['LIXA-1', 2, 'diego', 'contagem', 10], ['LIXA-2', -3, 'diego', 'contagem', 20]]], 'aprovado sai da lista');
    /* a referência virou o número aprovado — e MOVER depois não reabre (não é contagem nova) */
    assert.deepStrictEqual(M.est.resumo().produtos.find((p) => p.chave === 'LIXA-1').refs.map((r) => [r.endereco, r.bling, r.aprovado]), [['A-01-01-01', 12, true], ['E-05-03-01', 12, true]]);
    M.est.mover({ de: 'E-05-03-01', para: 'A-01-01-02', sku: 'lixa-1', qtd: 1, agora: T0 + 10 });
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.ok(!por('LIXA-1') && x.o.aprovados.some((a) => a.chave === 'LIXA-1'), 'moveu depois de aprovado: continua aprovado');
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 12, bling: 12, base: 'contagem' }] });
    assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].ja, M.B.lancados.length], [true, true, 2], 'aprovar de novo não lança de novo');
    /* confere (0) e o que vendeu depois da contagem (0): registram sem escrever */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DISCO', contado: 7, bling: 7, base: 'contagem' }, { chave: 'VENDEU', contado: 5, bling: 5, base: 'contagem' }] });
    assert.deepStrictEqual([x.o.itens.map((i) => [i.chave, i.ok, i.delta]), M.B.lancados.length, M.B.saldo['106']], [[['DISCO', true, 0], ['VENDEU', true, 0]], 2, 3], 'nada de entrada fantasma');
    /* com a referência, o pedido que conta é o da HORA da contagem: pedido de agora não bloqueia quem foi contado sem */
    M.fila.DISCO = { atendido: 3, aguardando: 0, pedidos: 1 };
    M.conta('A-01-02-01', 'disco', 8, { agora: T0 + 20, ref: 7 });
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([por('DISCO').delta, por('DISCO').bloqueio, por('DISCO').fila.atendido], [1, null, 3]);
    delete M.fila.DISCO;
    /* diferença grande: no lote não; um a um sim */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'BROCA', contado: 30, bling: 50, base: 'contagem' }] });
    assert.ok(/diferença grande \(-20\)/.test(x.o.itens[0].erro) && M.B.lancados.length === 2);
    /* pedido em aberto NA HORA da contagem: só marcando que conferiu */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'COLA', contado: 5, bling: 3, base: 'contagem' }] });
    assert.ok(/tinha pedido em aberto deste produto na hora da contagem \(1 un\.\)/.test(x.o.itens[0].erro) && M.B.lancados.length === 2, x.o.itens[0].erro);
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'COLA', contado: 5, bling: 3, base: 'contagem', forcar: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].delta], [true, 2]);
    /* SEM a referência: só um a um, contra o Bling de agora, com a fila de agora */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'VELHO', contado: 4, bling: 2, base: 'agora' }] });
    assert.ok(/^sem o saldo do Bling da hora da contagem \(contado antes da referência/.test(x.o.itens[0].erro), x.o.itens[0].erro);
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'VELHO', contado: 4, bling: 2, base: 'contagem', um_a_um: true }] });
    assert.ok(/não é mais contra o Bling da hora da contagem/.test(x.o.itens[0].erro));
    M.fila.VELHO = { atendido: 0, aguardando: 0, pedidos: 0, aguardando_incompleto: true };
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'VELHO', contado: 4, bling: 2, base: 'agora', um_a_um: true }] });
    assert.ok(/^tinha pedido em aberto deste produto \(0 un\.\)/.test(x.o.itens[0].erro), 'aguardando que não carregou também bloqueia');
    M.fila.VELHO = { atendido: 0, aguardando: 0, pedidos: 0, atendido_incompleto: 'o pedido 9' };   /* (25/12, A009: sem a foto da hora, vale a fila de agora) */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'VELHO', contado: 4, bling: 2, base: 'agora', um_a_um: true }] });
    assert.strictEqual(x.o.itens[0].erro, 'não deu pra ler o pedido 9 — pode ter venda deste produto lá; marque que conferiu pra aprovar');
    /* (06/12) o que a 📦 separação pela posição já tirou pros pedidos da fila não está mais na prateleira: não conta */
    M.fila.VELHO = { atendido: 3, aguardando: 0, pedidos: 2, separado: 2 };
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'VELHO', contado: 4, bling: 2, base: 'agora', um_a_um: true }] });
    assert.ok(/^tinha pedido em aberto deste produto \(1 un\.\)/.test(x.o.itens[0].erro), 'o 1 que ainda pode estar na prateleira bloqueia: ' + x.o.itens[0].erro);
    M.fila.VELHO = { atendido: 2, aguardando: 0, pedidos: 1, separado: 2 };   /* (tudo já separado: passa da fila — e chega no saldo) */
    M.B.saldo['107'] = 1;
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'VELHO', contado: 4, bling: 2, base: 'agora', um_a_um: true }] });
    assert.strictEqual(x.o.itens[0].erro, 'o saldo do Bling mudou (você viu 2, agora é 1) — atualize e confira');
    delete M.fila.VELHO;
    M.B.saldo['107'] = 2;
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'VELHO', contado: 4, bling: 2, base: 'agora', um_a_um: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].delta, M.B.saldo['107'], /Bling tinha 2 — aprovado/.test(M.B.lancados.slice(-1)[0].corpo.observacoes)], [true, 2, 4, true]);
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.ok(!por('VELHO') && M.est.resumo().produtos.find((p) => p.chave === 'VELHO').refs[0].bling === 4, 'aprovado sem a referência: ela passa a ser o número aprovado');
    /* resposta perdida do Bling: fica "confira", não volta a pendente sozinho */
    M.B.escrita = () => ({ ok: false, ambiguo: true });
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'BROCA', contado: 30, bling: 50, base: 'contagem', um_a_um: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].ambiguo], [false, true]);
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([x.o.produtos[0].chave, x.o.produtos[0].estado, /confira lá/.test(x.o.produtos[0].bloqueio)], ['BROCA', 'conferir', true]);
    M.B.escrita = null;
    const nLanc = M.B.lancados.length;
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'BROCA', contado: 30, bling: 50, base: 'contagem', um_a_um: true }] });
    assert.ok(/sem confirmação/.test(x.o.itens[0].erro) && M.B.lancados.length === nLanc, 'sem resolver, não lança de novo');
    x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'broca' });
    assert.deepStrictEqual([x.st, /entrou: true\/false/.test(x.o.erro)], [400, true]);
    x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'DISCO', entrou: true });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'não há lançamento sem confirmação pra este produto']);
    x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'broca', entrou: false });
    assert.strictEqual(x.st, 200);
    assert.strictEqual(M.est.resumo().produtos.find((p) => p.chave === 'BROCA').refs[0].bling, 50, 'não entrou: a referência fica como estava');
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'BROCA', contado: 30, bling: 50, base: 'contagem', um_a_um: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, M.B.saldo['104']], [true, 30], 'não entrou → aprova de novo');
    /* 05/12 — o caso da revisão do GPT: o Bling GRAVA a entrada e responde 500. Antes: "recusou", a lista voltava a pendente e
       o 2º aprovar lançava de novo (o saldo ia pra 14 em vez de 12). Agora: "confira", e o 2º aprovar não lança */
    { M.B.add(109, 'SERRA'); M.B.saldo['109'] = 10;
      M.conta('A-01-01-01', 'serra', 12, { produto: { id: 109 }, ref: 10 });
      M.B.escrita = (corpo) => { M.B.saldo[String(corpo.produto.id)] += corpo.quantidade; return { ok: false, status: 500, raw: 'erro interno' }; };
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'SERRA', contado: 12, bling: 10, base: 'contagem', um_a_um: true }] });
      assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].ambiguo, M.B.saldo['109']], [false, true, 12], 'o 500 é "não sei se entrou" (e entrou)');
      M.B.escrita = null;
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('SERRA').estado, /confira lá/.test(por('SERRA').bloqueio)], ['conferir', true], 'na lista: confira no Bling');
      const n0 = M.B.lancados.length;
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'SERRA', contado: 12, bling: 10, base: 'contagem', um_a_um: true }] });
      assert.deepStrictEqual([x.o.itens[0].ok, /sem confirmação/.test(x.o.itens[0].erro), M.B.lancados.length, M.B.saldo['109']], [false, true, n0, 12], 'o 2º aprovar não lança de novo: o saldo fica 12 (não 14)'); }
    /* recontou UM endereço depois de aprovado, com o Bling já mexido: os endereços não são da mesma hora → sem a referência */
    M.conta('A-01-01-01', 'lixa-1', 9, { agora: T0 + 1000, ref: 11 });
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([por('LIXA-1').total, por('LIXA-1').base, por('LIXA-1').bling, por('LIXA-1').delta], [13, 'agora', 11, 2]);
    assert.ok(/o Bling mudou entre a contagem de um endereço e a de outro \(12 em [A-Z0-9-]+ → 11 em A-01-01-01\)/.test(por('LIXA-1').incerta), por('LIXA-1').incerta);
    /* recontou os outros também: a mesma hora de novo */
    M.conta('E-05-03-01', 'lixa-1', 3, { agora: T0 + 1001, ref: 11 }); M.conta('A-01-01-02', 'lixa-1', 1, { agora: T0 + 1002, ref: 11 });
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([por('LIXA-1').base, por('LIXA-1').bling_contagem, por('LIXA-1').delta, por('LIXA-1').estado], ['contagem', 11, 2, 'pendente'], 'recontou');
    /* o ambíguo que ENTROU, sem mexer na contagem depois: vale como aprovado e a referência vira o contado */
    M.B.escrita = () => ({ ok: false, status: 0 });
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-1', contado: 13, bling: 11, base: 'contagem' }] });
    assert.strictEqual(x.o.itens[0].ambiguo, true);
    M.B.escrita = null; M.B.saldo['101'] += 2;   /* entrou de fato */
    x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'LIXA-1', entrou: true });
    assert.deepStrictEqual(x.o, { ok: true });
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.ok(!por('LIXA-1') && x.o.aprovados.find((a) => a.chave === 'LIXA-1').ultima.resolvido_por === 'diego', 'entrou = aprovado');
    assert.deepStrictEqual(M.est.resumo().produtos.find((p) => p.chave === 'LIXA-1').refs.map((r) => r.bling), [13, 13, 13]);
    /* o ambíguo que ENTROU, e a contagem mexida depois dele: as fotos de ANTES ganham a diferença, as de depois já têm */
    { M.relogio.t = T0 + 5000;
      M.conta('E-05-03-01', 'lixa-2', 2, { agora: T0 + 4000, ref: 17 });   /* 17 + 2 = 19 contra 17: +2 */
      M.B.escrita = () => ({ ok: false, status: 0 });
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'LIXA-2', contado: 19, bling: 17, base: 'contagem' }] });
      assert.deepStrictEqual([x.o.itens[0].ambiguo, x.o.itens[0].delta], [true, 2]);
      M.B.escrita = null; M.B.saldo['102'] += 2;   /* entrou: 19 */
      M.conta('E-05-03-01', 'lixa-2', 3, { agora: T0 + 6000, ref: 19 });   /* achou mais 1 depois, com o Bling já com a entrada */
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('LIXA-2').estado, por('LIXA-2').base], ['conferir', 'agora'], 'antes de resolver: as fotos não batem (17 e 19)');
      x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'LIXA-2', entrou: true });
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('LIXA-2').base, por('LIXA-2').bling_contagem, por('LIXA-2').delta, por('LIXA-2').estado], ['contagem', 19, 1, 'pendente'], 'só o 1 achado depois');
      M.relogio.t = T0; }
    /* queda no meio: o registro "em andamento" velho vira "confira" */
    { M.B.add(108, 'QUEDA'); M.B.saldo['108'] = 1;
      M.conta('B-01-01-01', 'queda', 3, { produto: { id: 108 }, ref: 1 });
      const arq = path.join(M.cache, 'galpao-aprovacoes.json'), d = JSON.parse(fs.readFileSync(arq, 'utf8'));
      d.aprovacoes.QUEDA = [{ id: 'x', contagem_em: new Date(M.relogio.t).toISOString(), contado: 3, em_andamento: true, quem: 'diego', quando: new Date(M.relogio.t).toISOString() }];
      fs.writeFileSync(arq, JSON.stringify(d));
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.strictEqual(por('QUEDA').estado, 'lancando', 'em andamento recente');
      M.relogio.t += 121000;
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.strictEqual(por('QUEDA').estado, 'conferir', 'em andamento velho = o processo caiu: confira');
      x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'QUEDA', entrou: false });
      assert.strictEqual(x.st, 200);
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('QUEDA').estado, por('QUEDA').delta], ['pendente', 2]); }
    /* o registro gravado ANTES da escrita: no meio do POST, já está lá como em andamento */
    { M.conta('A-01-02-01', 'disco', 6, { ref: 7 });
      let visto = null;
      M.B.escrita = (corpo) => { visto = JSON.parse(fs.readFileSync(path.join(M.cache, 'galpao-aprovacoes.json'), 'utf8')).aprovacoes.DISCO.slice(-1)[0]; M.B.escrita = null; return M.B.write('POST', '/estoques', corpo); };
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DISCO', contado: 6, bling: 7, base: 'contagem' }] });
      assert.deepStrictEqual([visto.em_andamento, visto.delta, visto.base, x.o.itens[0].ok], [true, -1, 'contagem', true]); }
    /* um lote por vez */
    { M.conta('A-01-02-01', 'disco', 8, { agora: M.relogio.t + 1, ref: 6 });
      let soltar;
      M.B.escrita = (corpo) => new Promise((ok) => { soltar = () => { M.B.escrita = null; ok(M.B.write('POST', '/estoques', corpo)); }; });
      const p1 = M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DISCO', contado: 8, bling: 6, base: 'contagem' }] });
      await new Promise((ok) => setTimeout(ok, 30));
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DISCO', contado: 8, bling: 6, base: 'contagem' }] });
      assert.deepStrictEqual([x.st, /já há um lote/.test(x.o.erro)], [409, true]);
      x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'BROCA', entrou: true });
      assert.strictEqual(x.st, 409, 'nem resolver (outro produto) no meio do lote');
      soltar();
      x = await p1;
      assert.strictEqual(x.o.itens[0].ok, true); }
    /* 3 falhas de conexão seguidas param o lote (sem a referência, aprovar lê o saldo de agora) */
    { M.B.falhaSaldo = true;
      for (const [s, q] of [['p1', 1], ['p2', 1], ['p3', 1], ['p4', 1]]) { M.B.add(200 + Number(s[1]), s.toUpperCase()); M.est.definir({ endereco: 'B-01-01-01', sku: s, qtd: q, produto: { id: 200 + Number(s[1]) } }); }
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: ['P1', 'P2', 'P3', 'P4'].map((c) => ({ chave: c, contado: 1, bling: 0, base: 'agora', um_a_um: true })) });
      assert.deepStrictEqual([x.o.itens.length, x.o.itens[3].parou], [4, true], 'parou depois da 3ª');
      /* com a referência, o saldo de agora não é lido: aprova com ele fora */
      M.B.add(205, 'P5'); M.B.saldo['205'] = 1; M.conta('B-01-01-01', 'p5', 2, { produto: { id: 205 }, ref: 1 });
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'P5', contado: 2, bling: 1, base: 'contagem' }] });
      assert.deepStrictEqual([x.o.itens[0].ok, M.B.saldo['205']], [true, 2]);
      M.B.falhaSaldo = false; }
    /* contado ZERO: aparece com a baixa inteira (é alerta: só um a um) e aprova até zero */
    { M.B.add(300, 'ZERO1'); M.B.saldo['300'] = 5;
      M.conta('A-01-01-01', 'zero1', 3, { produto: { id: 300 }, ref: 5 });
      M.conta('A-01-01-01', 'zero1', 0, { agora: M.relogio.t + 1, ref: 5 });
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('ZERO1').total, por('ZERO1').base, por('ZERO1').bling_contagem, por('ZERO1').delta, por('ZERO1').alerta, por('ZERO1').zerado], [0, 'contagem', 5, -5, true, { em: 'A-01-01-01', por: 'joao' }]);
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'ZERO1', contado: 0, bling: 5, base: 'contagem', um_a_um: true }] });
      assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].delta, M.B.saldo['300']], [true, -5, 0], 'baixa até zero');
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.ok(!por('ZERO1') && x.o.aprovados.some((a) => a.chave === 'ZERO1'), 'zero aprovado'); }
    /* o estoquista mexendo no produto ENQUANTO o admin aprova: a contagem está travada, e o lançado é o que foi conferido */
    { M.B.add(301, 'TRV'); M.B.saldo['301'] = 2;
      M.conta('A-01-01-02', 'trv', 4, { produto: { id: 301 }, ref: 2 });
      const tentativas = [];
      M.B.escrita = (corpo) => { M.B.escrita = null; tentativas.push(M.est.definir({ endereco: 'A-01-01-02', sku: 'trv', qtd: 20 }), M.est.mover({ de: 'A-01-01-02', para: 'E-05-03-01', sku: 'trv', qtd: 1 })); return M.B.write('POST', '/estoques', corpo); };
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'TRV', contado: 4, bling: 2, base: 'contagem' }] });
      assert.deepStrictEqual([tentativas.map((r) => r.travado), x.o.itens[0].ok, x.o.itens[0].delta, M.B.saldo['301']], [[true, true], true, 2, 4], 'travado durante; lançou a diferença conferida');
      assert.strictEqual(M.est.definir({ endereco: 'A-01-01-02', sku: 'trv', qtd: 5 }).ok, true, 'soltou depois');
      /* e solta também quando o item é recusado */
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'TRV', contado: 99, bling: 4, base: 'contagem' }] });
      assert.ok(/a contagem mudou/.test(x.o.itens[0].erro) && M.est.definir({ endereco: 'A-01-01-02', sku: 'trv', qtd: 5 }).ok, 'recusado: solta');
      /* e o resolver também trava: com o produto travado, 409 */
      M.est.travar('trv');
      const d = JSON.parse(fs.readFileSync(path.join(M.cache, 'galpao-aprovacoes.json'), 'utf8'));
      d.aprovacoes.TRV.push({ id: 'y', ambiguo: true, contado: 5, quando: new Date(M.relogio.t).toISOString() });
      fs.writeFileSync(path.join(M.cache, 'galpao-aprovacoes.json'), JSON.stringify(d));
      x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'TRV', entrou: false });
      assert.deepStrictEqual([x.st, x.o.erro], [409, 'este produto está sendo lançado agora — espere terminar']);
      M.est.soltar('trv');
      x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'TRV', entrou: false });
      assert.strictEqual(x.st, 200);
      assert.strictEqual(M.est.definir({ endereco: 'A-01-01-02', sku: 'trv', qtd: 5 }).ok, true, 'o resolver soltou'); }
    /* acertar a referência falhou (disco): avisa, e o estado ainda reconhece a aprovação — não lança de novo */
    { M.B.add(400, 'FIX'); M.B.saldo['400'] = 1;
      M.conta('A-01-01-01', 'fix', 3, { produto: { id: 400 }, ref: 1 });
      const rn = fs.renameSync;
      fs.renameSync = function (de, para) { if (String(para).endsWith('galpao-estoque.json')) throw new Error('disco'); return rn.apply(this, arguments); };
      try { x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'FIX', contado: 3, bling: 1, base: 'contagem' }] }); }
      finally { fs.renameSync = rn; }
      assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].aviso, M.B.saldo['400']], [true, 'aprovado, mas não consegui acertar a referência da contagem', 3]);
      assert.strictEqual(M.est.resumo().produtos.find((p) => p.chave === 'FIX').refs[0].bling, 1, 'a referência ficou a velha');
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.ok(!por('FIX') && x.o.aprovados.some((a) => a.chave === 'FIX'), 'mesmo assim: aprovado (a referência é a que a aprovação usou)');
      x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'FIX', contado: 3, bling: 1, base: 'contagem' }] });
      assert.deepStrictEqual([x.o.itens[0].ja, M.B.saldo['400']], [true, 3], 'não lança de novo');
      /* mas uma contagem NOVA (depois da aprovação), mesmo com o mesmo número e o mesmo saldo, é outra: pendente */
      M.conta('A-01-01-01', 'fix', 3, { agora: M.relogio.t + 5, ref: 1 });
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('FIX').estado, por('FIX').delta], ['pendente', 2]);
      /* sem a referência e sem conseguir acertá-la: a regra de antes (a mesma contagem) reconhece a aprovação */
      M.B.add(403, 'FIX2'); M.B.saldo['403'] = 1;
      M.conta('A-01-01-02', 'fix2', 3, { produto: { id: 403 } });   /* a foto não chega: pendente */
      fs.renameSync = function (de, para) { if (String(para).endsWith('galpao-estoque.json')) throw new Error('disco'); return rn.apply(this, arguments); };
      try { x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'FIX2', contado: 3, bling: 1, base: 'agora', um_a_um: true }] }); }
      finally { fs.renameSync = rn; }
      assert.deepStrictEqual([x.o.itens[0].ok, !!x.o.itens[0].aviso, M.B.saldo['403']], [true, true, 3]);
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.ok(!por('FIX2') && x.o.aprovados.some((a) => a.chave === 'FIX2'), 'aprovado pela regra de antes'); }
    /* a foto que ainda não chegou: sem a referência */
    { M.B.add(401, 'PEND'); M.est.definir({ endereco: 'B-01-01-01', sku: 'pend', qtd: 2, produto: { id: 401 } });
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('PEND').base, por('PEND').incerta], ['agora', 'o saldo do Bling da hora da contagem ainda não chegou — B-01-01-01'], 'o motivo diz o endereço a recontar');
      /* o aguardando ainda chegando NA HORA da contagem também bloqueia (não dava pra saber se tinha pedido) */
      M.B.add(402, 'INC'); M.conta('B-01-01-01', 'inc', 1, { produto: { id: 402 }, ref: 0, fila: { aguardando_incompleto: true } });
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('INC').base, por('INC').bloqueio, por('INC').fila_contagem], ['contagem', 'pedidos', { atendido: 0, aguardando: 0, incompleto: true }]);
      /* 25/12 (auditoria do Codex A009) um pedido ATENDIDO que não deu pra ler na hora da contagem: bloqueia, diz qual, e só vai conferido */
      { const AT = 'o pedido 77501';
        M.B.add(403, 'ILEG'); M.conta('B-01-01-01', 'ileg', 1, { produto: { id: 403 }, ref: 4, fila: { atendido: 0, aguardando: 0, atendido_incompleto: AT } });
        M.conta('B-01-02-01', 'ileg', 1, { produto: { id: 403 }, ref: 4, fila: { atendido: 0, aguardando: 0 } });
        x = await M.chama('GET', P + '/galpao-aprovar-lista');
        assert.deepStrictEqual([por('ILEG').base, por('ILEG').bloqueio, por('ILEG').fila_contagem], ['contagem', 'pedidos', { atendido: 0, aguardando: 0, incompleto: true, atendido_incompleto: AT }]);
        const manda = (o) => M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [Object.assign({ chave: 'ILEG', contado: 2, bling: 4, base: 'contagem' }, o)] });
        const n9 = M.B.lancados.length; x = await manda();
        assert.deepStrictEqual([x.o.itens[0].erro, M.B.lancados.length - n9], ['não deu pra ler o pedido 77501 na hora da contagem — pode ter venda deste produto lá; marque que conferiu pra aprovar', 0], '⚠️ a venda não vira ajuste calada'); }
      /* zerou um endereço e depois achou e contou NELE (Codex #1024): a contagem nova substitui o zero — não "diverge" */
      M.B.add(404, 'REZ'); M.conta('B-01-01-01', 'rez', 0, { produto: { id: 404 }, ref: 5 });
      M.conta('B-01-01-01', 'rez', 3, { agora: M.relogio.t + 1, ref: 3 });
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual([por('REZ').base, por('REZ').bling_contagem, por('REZ').delta], ['contagem', 3, 0]); }
    /* a rota da Localização responde 409 com o produto travado */
    if (pasta === 'girassol-backup-offline') {
      const G = require('../lib/galpao-enderecos');
      G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, aptos: 2 }).enderecos, 'x');
      const Lc = require('../lib/checkout/rotas-galpao-local').criar({ prefixo: P, marca: M.ctx.marca, readJson: () => ({}), CACHE_DIR: M.cache, MANIFEST_FILE: '/x', CONFERIDOS_FILE: '/x',
        readBody: async (rq) => rq.corpo, validarSessao: () => ({ nome: 'joao' }), json: (res, st, o) => { res.st = st; res.o = o; } });
      const res = {};
      M.est.travar('trv');
      await Lc({ headers: {}, corpo: { codigo: 'A-01-01-01', sku: 'trv', qtd: 3 } }, res, new URL('http://x' + P + '/localizacao-definir'), 'POST');
      assert.deepStrictEqual([res.st, res.o.travado], [409, true]);
      await Lc({ headers: {}, corpo: { de: 'A-01-01-02', para: 'A-01-01-01', sku: 'trv' } }, res, new URL('http://x' + P + '/localizacao-mover'), 'POST');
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
      fs.writeFileSync(arq, '{"aprovacoes":[]}');   /* (29/12: como lista, o registro novo não seria guardado no arquivo) */
      assert.strictEqual((await M.chama('GET', P + '/galpao-aprovar-lista')).st, 500);
      fs.writeFileSync(arq, salvo);
      /* 29/12: o disco que não respondeu (o existsSync diz false pra qualquer erro) é "não li", nunca "nada foi lançado" */
      const st0 = fs.statSync, ex0 = fs.existsSync;
      fs.statSync = (f, ...r) => { if (String(f) === arq) throw Object.assign(new Error('EIO'), { code: 'EIO' }); return st0(f, ...r); };
      fs.existsSync = (f) => (String(f) === arq ? false : ex0(f));
      try { x = await M.chama('GET', P + '/galpao-aprovar-lista'); } finally { fs.statSync = st0; fs.existsSync = ex0; }
      assert.deepStrictEqual([x.st, /registro das aprovações/.test(x.o.erro), fs.readFileSync(arq, 'utf8') === salvo], [500, true, true]); }
    delete process.env[ENV];
  }
  /* um Bling que aceita a conexão e nunca responde: o item falha no prazo, a trava solta e o lote libera (Codex #1021) */
  { process.env[ENV] = '555';
    const M = mundo('girassol-backup-offline', { dir: path.join(tmp, 'parado'), prazo: 100 });
    M.B.add(901, 'PAR-1'); M.B.add(902, 'PAR-2'); M.B.saldo['901'] = 1; M.B.saldo['902'] = 1;
    M.est.definir({ endereco: 'A-01-01-01', sku: 'par-1', qtd: 3, produto: { id: 901 }, quem: 'joao', agora: T0 });
    M.est.definir({ endereco: 'A-01-01-01', sku: 'par-2', qtd: 3, quem: 'joao', agora: T0 });   /* sem id: precisa achar pelo código */
    M.B.add(903, 'PAR-3'); M.est.definir({ endereco: 'A-01-01-01', sku: 'par-3', qtd: 1, quem: 'joao', agora: T0 });
    M.B.parado = /^\/estoques\/saldos\//;
    let x = await M.chama('POST', '/girassol-backup-offline/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'PAR-1', contado: 3, bling: 1, um_a_um: true }] });
    assert.deepStrictEqual([x.st, /não respondeu ao ler o saldo/.test(x.o.itens[0].erro)], [200, true], 'saldo parado: falha no prazo');
    assert.strictEqual(M.est.definir({ endereco: 'A-01-01-01', sku: 'par-1', qtd: 3 }).ok, true, 'a trava soltou');
    assert.ok(M.B.args.filter((a) => a[1]).every((a) => a[1].aborted), 'e a consulta foi CANCELADA');
    M.B.parado = /^\/produtos\?codigo=/;
    x = await M.chama('POST', '/girassol-backup-offline/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'PAR-2', contado: 3, bling: 1, um_a_um: true }] });
    assert.deepStrictEqual([x.st, /não respondeu ao procurar o produto/.test(x.o.itens[0].erro)], [200, true], 'busca do produto parada: falha no prazo (o lote não ficou ocupado)');
    /* a lista também não fica pendurada: mostra o aviso e segue */
    const nBuscas = M.B.gets.length;
    M.B.parado = /^\/(produtos\?codigo=|estoques\/saldos\/)/;   /* a lista com a busca E o saldo parados */
    x = await M.chama('GET', '/girassol-backup-offline/galpao-aprovar-lista');
    assert.strictEqual(M.B.gets.slice(nBuscas).filter((g) => g.indexOf('/produtos?codigo=') === 0).length, 1, 'parado no 1º: não pergunta o resto (30 s cada somariam minutos)');
    const p2 = x.o.produtos.find((p) => p.chave === 'PAR-2');
    assert.deepStrictEqual([x.st, /não respondeu/.test(x.o.erro_saldo), /o Bling não respondeu agora/.test(p2.bloqueio)], [200, true, true]);
    M.B.parado = null;
    x = await M.chama('POST', '/girassol-backup-offline/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'PAR-1', contado: 3, bling: 1, um_a_um: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, M.B.saldo['901']], [true, 3], 'Bling de volta: aprova');
    /* 30/12 (Codex #2591) o cadastro excluído e refeito no Bling (outro id): a aprovação era do velho — volta a pendente, contra o saldo de agora do novo. Mover e juntar não a revalida, nem a contagem antiga, sem a foto */
    const naLista = async (k) => { const l = (await M.chama('GET', '/girassol-backup-offline/galpao-aprovar-lista')).o; return [l.produtos.find((p) => p.chave === k), l.aprovados.some((p) => p.chave === k)]; };
    assert.strictEqual((await naLista('PAR-1'))[1], true); M.est.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'par-1', qtd: 1, agora: T0 + 5 }); assert.strictEqual((await naLista('PAR-1'))[1], true, 'mover não é contagem');
    M.B.add(951, 'PAR-1'); M.B.saldo['951'] = 1; assert.ok(M.est.religar('par-1', 901, 951).mudou > 0);
    for (const v of ['refeito', 'juntou']) { const [p, ap] = await naLista('PAR-1'); assert.deepStrictEqual([ap, p && p.estado, p && p.base, p && p.bling, p && p.delta], [false, 'pendente', 'agora', 1, 2], v); if (v === 'refeito') M.est.mover({ de: 'A-01-01-02', para: 'A-01-01-01', sku: 'par-1', qtd: 1, agora: T0 + 9 }); }
    M.est.mover({ de: 'A-01-01-01', para: 'A-01-01-02', sku: 'par-1', qtd: 1, agora: T0 + 12 });
    x = await M.chama('POST', '/girassol-backup-offline/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'PAR-1', contado: 3, bling: 1, base: 'agora', um_a_um: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, M.B.saldo['951'], M.B.saldo['901'], (await naLista('PAR-1'))[1]], [true, 3, 3, true], 'aprovado no novo: ' + JSON.stringify(x.o));
    { const arq = path.join(M.cache, 'galpao-estoque.json'), d = JSON.parse(fs.readFileSync(arq, 'utf8')); for (const e of Object.keys(d.itens)) if (d.itens[e]['PAR-1']) delete d.itens[e]['PAR-1'].ref; fs.writeFileSync(arq, JSON.stringify(d)); }
    assert.strictEqual((await naLista('PAR-1'))[1], true, 'o cenário: sem a foto, vale a mesma contagem'); M.B.add(952, 'PAR-1'); M.B.saldo['952'] = 0; M.est.religar('par-1', 951, 952); assert.strictEqual((await naLista('PAR-1'))[1], false);
    assert.ok(M.est.mover({ de: 'A-01-01-02', para: 'A-01-01-01', sku: 'par-1', qtd: 1, agora: T0 + 15 }).ok); assert.strictEqual((await naLista('PAR-1'))[1], false, 'juntar duas fotos diferentes não revalida');
    delete process.env[ENV]; }

  /* o alerta */
  assert.deepStrictEqual([R.alerta(4, 0), R.alerta(5, 0), R.alerta(5, 25), R.alerta(5, 26), R.alerta(-10, 50), R.alerta(-9, 50)], [false, true, true, false, true, false]);

  /* ═══ a tela: o código dela, rodado aqui ═══ */
  { const html = require('../lib/checkout/painel/galpao-aprovar').renderizar(require(path.join(raiz, 'amb-checkout-offline', 'painel-marca.js')));
    const sc = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.strictEqual(sc.length, 1);
    const el = () => ({ addEventListener(t, f) { this['on' + t] = f; }, set innerHTML(v) { this._h = v; }, get innerHTML() { return this._h; }, textContent: '', className: '', disabled: false, checked: true });
    const elems = {}, sels = [], docEv = {};
    const doc = { getElementById: (id) => elems[id] || (elems[id] = el()), addEventListener(t, f) { (docEv[t] = docEv[t] || []).push(f); },
      querySelector: (q) => (q === '.sel:checked' ? sels.find((c) => c.checked) || null : null), querySelectorAll: (q) => (q === '.sel' ? sels : q === '.sel:checked' ? sels.filter((c) => c.checked) : []) };
    let responder = () => new Promise(() => {});
    const F = new Function('document', 'fetch', sc[0] + '\nreturn { marcavel, linha, aprovar, carregar };')(doc, (...a) => responder(...a));
    /* o porquê de não ter aprovado fica na tela DEPOIS de atualizar a lista (Codex #1021) */
    { const prod = { chave: 'X9', sku: 'X9', nome: 'X9', total: 4, bling: 2, delta: 2, alerta: false, bloqueio: null, estado: 'pendente', locais: [{ endereco: 'A-01-01-01', qtd: 4 }], fila: {} };
      responder = async (u) => ({ ok: true, status: 200, json: async () => (/aplicar/.test(u) ? { ok: true, itens: [{ chave: 'X9', ok: false, erro: 'a contagem mudou (você viu 3, agora é 4)' }] }
        : { ok: true, deposito: '555', produtos: [prod], aprovados: [] }) });
      await F.aprovar([{ chave: 'X9', contado: 3, bling: 2 }]);
      assert.ok(/0 aprovado.*X9 — a contagem mudou/.test(elems.msg.textContent) && elems.msg.className === 'msg erro', 'o resultado ficou: ' + elems.msg.textContent);
      assert.ok(elems.lista.innerHTML.includes('não aprovado agora: a contagem mudou (você viu 3, agora é 4)'), 'e o porquê ficou na linha');
      responder = async (u) => ({ ok: true, status: 200, json: async () => (/aplicar/.test(u) ? { ok: true, itens: [{ chave: 'X9', ok: true, delta: 2 }] } : { ok: true, deposito: '555', produtos: [prod], aprovados: [] }) });
      await F.aprovar([{ chave: 'X9', contado: 4, bling: 2 }]);
      assert.ok(!elems.lista.innerHTML.includes('não aprovado agora') && /1 aprovado/.test(elems.msg.textContent), 'aprovou: some o aviso'); }
    const base = { estado: 'pendente', bloqueio: null, delta: 2, alerta: false, chave: 'X', sku: 'X', locais: [{ endereco: 'A-01-01-01', qtd: 2 }], total: 2, bling: 0, fila: {}, base: 'contagem', bling_contagem: 0 };
    assert.deepStrictEqual([F.marcavel(base), F.marcavel(Object.assign({}, base, { alerta: true })), F.marcavel(Object.assign({}, base, { bloqueio: 'pedidos' })),
      F.marcavel(Object.assign({}, base, { delta: null })), F.marcavel(Object.assign({}, base, { estado: 'conferir' })), F.marcavel(Object.assign({}, base, { base: 'agora' }))],
      [true, false, false, false, false, false], 'o "aprovar os marcados" nunca leva alerta, bloqueado, sem saldo, nem quem não tem o Bling da hora da contagem');
    const lp = F.linha(Object.assign({}, base, { bloqueio: 'pedidos', fila_contagem: { atendido: 1, aguardando: 2 }, fila: {} }), 0);
    assert.ok(lp.includes('conferi os pedidos') && lp.includes('🛒 3 em pedidos na hora da contagem (1 atendido · 2 aguardando)') && !lp.includes('class="sel"'), lp);
    assert.ok(F.linha(Object.assign({}, base, { base: 'agora', bloqueio: 'pedidos', fila: { atendido: 0, aguardando: 0, aguardando_incompleto: true } }), 0).includes('🛒 o aguardando ainda carregava do Bling<'), 'sem a referência: a fila de agora');
    { const lin = (f, b) => F.linha(Object.assign({}, base, { bloqueio: 'pedidos' }, b ? { base: 'agora', fila: f } : { fila_contagem: f }), 0), AT = { atendido_incompleto: 'o pedido 7' };   /* (25/12, A009) */
      assert.ok(lin(Object.assign({ atendido: 0, aguardando: 0, incompleto: true }, AT)).includes('>⚠️ não deu pra ler o pedido 7 na hora da contagem: pode ter venda deste produto<'), lin(AT));
      assert.ok(lin(Object.assign({ atendido: 1, aguardando: 0 }, AT), 1).includes('🛒 1 em pedidos (1 atendido) · ⚠️ não deu pra ler o pedido 7: pode ter venda deste produto<')); }
    assert.ok(F.linha(Object.assign({}, base, { base: 'agora', bloqueio: 'pedidos', fila: { atendido: 3, separado: 2, aguardando: 1 } }), 0).includes('🛒 2 em pedidos (1 atendido · 1 aguardando)<'), '(06/12) o atendido sem o que a separação já tirou');
    /* a base: o Bling da hora da contagem, com o de agora ao lado; sem ela, o de agora com o porquê */
    const lb = F.linha(Object.assign({}, base, { bling_contagem: 5, bling: 3, delta: 0, ref_em: '2026-12-01T13:00:00.000Z' }), 0);
    assert.ok(/<td class="n">5<div class="ids">na contagem 01\/12, 10:00 · agora 3<\/div><\/td>/.test(lb) && !lb.includes('sem o Bling da hora'), lb);
    const la = F.linha(Object.assign({}, base, { base: 'agora', bling_contagem: null, bling: 4, delta: -2, incerta: 'o Bling mudou entre a contagem de um endereço e a de outro (6 → 4)' }), 0);
    assert.ok(la.includes('<td class="n">4<div class="ids">agora</div>') && la.includes('⚠️ sem o Bling da hora da contagem: o Bling mudou entre a contagem de um endereço e a de outro (6 → 4)') && la.includes('Aprovar -2') && !la.includes('class="sel"'), la);
    const lc = F.linha(Object.assign({}, base, { estado: 'conferir', bloqueio: 'o último lançamento ficou sem confirmação do Bling — confira lá e diga se entrou' }), 1);
    assert.ok(lc.includes('Entrou no Bling') && lc.includes('Não entrou') && !lc.includes('Aprovar'), lc);
    assert.ok(F.linha(Object.assign({}, base, { zerado: { em: 'A-01-01-01', por: 'joao' }, total: 0 }), 4).includes('contado ZERO — tirado de A-01-01-01 por joao'), 'o zero aparece como zero');
    assert.ok(F.linha(Object.assign({}, base, { alerta: true, delta: -20 }), 2).includes('🔴 diferença grande') && F.linha(Object.assign({}, base, { delta: -3 }), 3).includes('Aprovar -3'));
    /* 03/12 — o "acima do Bling" CONFIRMADO pelo estoquista (a tela do galpão perguntou antes — o dono: "esses aí depois láaaa
       na tela de Aprovar, ter um destaque diferenciado, pois exigirá atenção e entender o pq de ter tão a mais"): a linha
       laranja, quem confirmou, quanto, com que Bling e onde; fora do "aprovar os marcados" (um a um, olhando) — só enquanto
       ainda é sobra (recontado pra baixo, o destaque sai) */
    { const ac = { bling: 184, total: 200, quem: 'joao', quando: '2026-12-03T08:04:00.000Z' };
      const xa = Object.assign({}, base, { delta: 16, total: 200, bling_contagem: 184, locais: [{ endereco: 'A-01-01-01', qtd: 150, acima: ac }, { endereco: 'B-01-01-01', qtd: 50 }] });
      const l = F.linha(xa, 5);
      assert.ok(l.startsWith('<tr data-i="5" class="acima"><td></td>') && l.includes('<span class="tag acima">🟠 lançado ACIMA do Bling: joao confirmou 200 un. com o Bling GERAL em 184 (+16) — A-01-01-01, 03/12, 05:04. Entenda o porquê antes de aprovar.</span>') &&
        l.includes('Aprovar +16'), l);
      assert.deepStrictEqual([F.marcavel(xa), F.marcavel(Object.assign({}, xa, { delta: 0 })), F.marcavel(Object.assign({}, xa, { delta: -2 }))], [false, true, true], 'um a um enquanto é sobra');
      const l0 = F.linha(Object.assign({}, xa, { delta: 0 }), 6);
      assert.ok(l0.startsWith('<tr data-i="6"><td><input type="checkbox" class="sel"') && !l0.includes('ACIMA do Bling'), 'sem sobra: sem o destaque');
      assert.ok(!/ACIMA|class="acima"/.test(F.linha(Object.assign({}, xa, { estado: 'conferir' }), 7)), 'fora do pendente, nada');
      const sc = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/galpao-aprovar.html'), 'utf8');
      assert.ok(sc.includes('.tag.acima{background:#4a2c0a;color:#ffc27a}') && sc.includes('tr.acima td{background:rgba(255,154,46,.07)} tr.acima td:first-child{box-shadow:inset 4px 0 0 #ff9a2e}'), 'o laranja da linha'); }
    /* aprovar em LOTES de 20, com o andamento na tela; o que o servidor parou para o resto; e o erro no meio diz onde parou */
    { const pedidos = [], vistos = [];
      const prods = Array.from({ length: 45 }, (_, i) => Object.assign({}, base, { chave: 'L' + i, sku: 'L' + i }));
      responder = async (u, o) => {
        if (!/aplicar/.test(u)) return { ok: true, status: 200, json: async () => ({ ok: true, deposito: '555', produtos: [], aprovados: [] }) };
        const corpo = JSON.parse(o.body); pedidos.push(corpo.itens.length); vistos.push(elems.msg.textContent);
        return { ok: true, status: 200, json: async () => ({ ok: true, itens: corpo.itens.map((it) => ({ chave: it.chave, ok: true, delta: 2 })) }) };
      };
      await F.aprovar(prods.map((x) => ({ chave: x.chave, contado: 2, bling: 0, base: 'contagem' })));
      assert.deepStrictEqual([pedidos, vistos], [[20, 20, 5], ['lançando no Bling… 20 de 45', 'lançando no Bling… 40 de 45', 'lançando no Bling… 45 de 45']]);
      assert.ok(/^✅ 45 aprovado/.test(elems.msg.textContent) && elems.msg.className === 'msg ok', elems.msg.textContent);
      pedidos.length = 0;
      responder = async (u, o) => {
        if (!/aplicar/.test(u)) return { ok: true, status: 200, json: async () => ({ ok: true, deposito: '555', produtos: [], aprovados: [] }) };
        pedidos.push(1);
        return { ok: true, status: 200, json: async () => ({ ok: true, itens: [{ chave: 'L0', ok: false, erro: 'HTTP 429' }, { parou: true, erro: 'parei: 3 falhas seguidas falando com o Bling' }] }) };
      };
      await F.aprovar(prods.map((x) => ({ chave: x.chave, contado: 2, bling: 0, base: 'contagem' })));
      assert.deepStrictEqual([pedidos.length, /parei: 3 falhas/.test(elems.msg.textContent), elems.msg.className], [1, true, 'msg erro'], 'o servidor parou: não manda o resto');
      let n = 0;
      responder = async (u, o) => {
        if (!/aplicar/.test(u)) return { ok: true, status: 200, json: async () => ({ ok: true, deposito: '555', produtos: [], aprovados: [] }) };
        if (++n === 2) return { ok: false, status: 502, json: async () => { throw new Error('html'); } };
        return { ok: true, status: 200, json: async () => ({ ok: true, itens: JSON.parse(o.body).itens.map((it) => ({ chave: it.chave, ok: true, delta: 2, aviso: it.chave === 'L1' ? 'aprovado, mas não consegui acertar a referência da contagem' : undefined })) }) };
      };
      await F.aprovar(prods.map((x) => ({ chave: x.chave, contado: 2, bling: 0, base: 'contagem' })));
      assert.ok(/^✅ 20 aprovado/.test(elems.msg.textContent) && elems.msg.textContent.includes('L1: aprovado, mas não consegui acertar a referência') && elems.msg.textContent.includes('⚠️ parei no meio: HTTP 502 — atualize e confira o que falta') && n === 2, elems.msg.textContent); }
    /* o que os botões MANDAM: a base que o admin viu (o Bling da hora da contagem, ou o de agora com a base dita) */
    { const corpos = [];
      const vista = [Object.assign({}, base, { chave: 'C0', sku: 'C0', bling_contagem: 5, bling: 3, total: 7, delta: 2 }),
        Object.assign({}, base, { chave: 'A1', sku: 'A1', base: 'agora', bling_contagem: null, bling: 4, total: 6, delta: 2 })];
      responder = async (u, o) => { if (/aplicar/.test(u)) { corpos.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ ok: true, itens: [] }) }; }
        return { ok: true, status: 200, json: async () => ({ ok: true, deposito: '555', produtos: vista, aprovados: [] }) }; };
      await F.carregar();
      sels.length = 0; sels.push({ checked: true, dataset: { i: '0' } }, { checked: true, dataset: { i: '1' } });
      await elems.btTodos.onclick(); await new Promise((ok) => setTimeout(ok, 5));
      assert.deepStrictEqual(corpos[0], { itens: [{ chave: 'C0', contado: 7, bling: 5, base: 'contagem' }] }, 'o lote: só quem tem a base da contagem, com ela');
      for (const i of ['0', '1']) {
        const bt = { dataset: { a: 'um', i }, disabled: false };
        await docEv.click[0]({ target: { closest: (q) => (q === 'button[data-a]' ? bt : null) } });
      }
      assert.deepStrictEqual(corpos.slice(1), [{ itens: [{ chave: 'C0', contado: 7, bling: 5, base: 'contagem', forcar: false, um_a_um: true }] },
        { itens: [{ chave: 'A1', contado: 6, bling: 4, base: 'agora', forcar: false, um_a_um: true }] }], 'um a um: a base de cada um');
      sels.length = 0; }
    /* marcar todos = os liberados que estão na tela */
    { sels.push({ checked: false }, { checked: false }); elems.fTodos.checked = true; elems.fTodos.onchange();
      assert.deepStrictEqual([sels.map((c) => c.checked), elems.btTodos.disabled], [[true, true], false]);
      elems.fTodos.checked = false; elems.fTodos.onchange();
      assert.deepStrictEqual([sels.map((c) => c.checked), elems.btTodos.disabled], [[false, false], true]); } }

  /* ═══ B2 — 02/12: a ÁREA DE DEFEITO fica FORA da conta do GERAL (o dono: "o da GOOD, o J-13 todo já pode deixar como
     DEFEITO"): o contado ali não soma no GERAL, não entra na base nem é lançado; aparece na lista à parte, só pra ver. Levou
     da posição boa pra área de defeito e marcou "não está aqui" onde estava: o GERAL mostra a baixa — e aprovar a baixa não
     mexe na referência do que está na área de defeito ═══ */
  { const pasta = 'good-checkout-offline', P = '/' + pasta;
    const M = mundo(pasta, { dir: path.join(tmp, 'defeito'), ehDefeito: (e) => /^J-13-/.test(String(e)) });
    process.env[ENV] = '77';
    M.B.add(301, 'DEF-1'); M.B.add(302, 'DEF-2'); M.B.saldo['301'] = 3; M.B.saldo['302'] = 5;
    M.conta('A-01-01-01', 'DEF-1', 3, { produto: { nome: 'Def 1', id: 301 }, ref: 3 });
    M.conta('J-13-01-01', 'DEF-1', 2, { produto: { id: 301 }, ref: 3 });                 /* 2 com defeito: não é sobra no GERAL */
    M.conta('A-01-01-02', 'DEF-2', 5, { produto: { nome: 'Def 2', id: 302 }, ref: 5 });
    M.conta('J-13-01-02', 'DEF-2', 5, { produto: { id: 302 }, ref: 5 });                 /* levou pra área de defeito… */
    M.conta('A-01-01-02', 'DEF-2', 0, { ref: 5 });                                      /* …e marcou "não está aqui" onde estava */
    let x = await M.chama('GET', P + '/galpao-aprovar-lista');
    const ver = (k) => x.o.produtos.concat(x.o.aprovados).find((p) => p.chave === k);
    assert.deepStrictEqual([ver('DEF-1').total, ver('DEF-1').delta, ver('DEF-1').locais.map((l) => l.endereco)], [3, 0, ['A-01-01-01']], 'o GERAL só com o que está fora da área de defeito: confere com o Bling');
    assert.deepStrictEqual([ver('DEF-2').total, ver('DEF-2').delta, ver('DEF-2').alerta, ver('DEF-2').base], [0, -5, true, 'contagem'], 'levou tudo pra área de defeito: o GERAL mostra a baixa (contra a foto da hora em que zerou)');
    assert.deepStrictEqual(x.o.defeito.map((p) => [p.chave, p.total, p.locais.map((l) => l.endereco)]), [['DEF-1', 2, ['J-13-01-01']], ['DEF-2', 5, ['J-13-01-02']]], 'a área de defeito, à parte');
    assert.strictEqual(x.o.erro_defeito, null);
    /* aprovar a baixa: sai do GERAL; a área de defeito continua como estava */
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DEF-2', contado: 0, bling: 5, base: 'contagem', um_a_um: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, x.o.itens[0].delta, M.B.lancados.map((l) => [l.corpo.operacao, l.corpo.quantidade, l.corpo.deposito.id])], [true, -5, [['S', 5, 77]]], 'saída de 5 no GERAL');
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([x.o.aprovados.map((p) => p.chave), x.o.defeito.map((p) => [p.chave, p.total])], [['DEF-2'], [['DEF-1', 2], ['DEF-2', 5]]], 'aprovado no GERAL; a área de defeito intacta');
    const d = JSON.parse(fs.readFileSync(path.join(tmp, 'defeito', 'galpao-estoque.json'), 'utf8'));
    assert.deepStrictEqual([d.itens['J-13-01-02']['DEF-2'].ref.bling, d.itens['J-13-01-02']['DEF-2'].ref.aprovado, d.refZero['DEF-2'].map((z) => [z.endereco, z.bling, z.aprovado])],
      [5, undefined, [['A-01-01-02', 0, true]]], 'a referência da área de defeito não virou a do GERAL; o "não está aqui" do GERAL ficou com o aprovado');
    /* contar de novo no GERAL não traz a área de defeito junto */
    M.conta('A-01-01-01', 'DEF-1', 4, { ref: 3 });
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([ver('DEF-1').total, ver('DEF-1').delta], [4, 1], '+1 no GERAL (os 2 com defeito fora)');
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DEF-1', contado: 6, bling: 3, base: 'contagem' }] });
    assert.ok(/a contagem mudou \(você viu 6, agora é 4\)/.test(x.o.itens[0].erro), 'o contado que vale é o do GERAL: ' + x.o.itens[0].erro);
    /* Codex #1094 (P1): a planta mudada pelo painel que não dá pra ler volta à do código — as áreas que o admin marcou somem
       dela e o contado nelas entraria no GERAL calado: a lista, o lançamento e o "resolver" ficam parados, com o motivo; a
       tela abre (é ela que mostra o motivo) */
    { const PL = require('../lib/galpao-planta'), arq0 = process.env.GALPAO_PLANTA_FILE, ruim = path.join(tmp, 'planta-ruim.json'), lancados0 = M.B.lancados.length;
      fs.writeFileSync(ruim, '{ isto não é json');
      process.env.GALPAO_PLANTA_FILE = ruim; PL.recarregar();
      try {
        for (const [m, c, corpo] of [['GET', '/galpao-aprovar-lista'], ['POST', '/galpao-aprovar-aplicar', { itens: [{ chave: 'DEF-1', contado: 4, bling: 3, base: 'contagem' }] }], ['POST', '/galpao-aprovar-resolver', { chave: 'DEF-1', entrou: true }]]) {
          x = await M.chama(m, P + c, 'adm', corpo);
          assert.ok(x.st === 409 && /^a planta do galpão não pôde ser lida \(a planta mudada pelo painel está ilegível \(.+\)\) — sem saber o que é área de defeito, a aprovação fica parada; chame o suporte$/.test(x.o.erro), c + ' → ' + JSON.stringify(x.o));
        }
        assert.strictEqual(M.B.lancados.length, lancados0, 'nada lançado no Bling');
        x = await M.chama('GET', P + '/galpao-aprovar', 'adm');
        assert.strictEqual(x.st, 200, 'a tela abre');
      } finally { if (arq0 === undefined) delete process.env.GALPAO_PLANTA_FILE; else process.env.GALPAO_PLANTA_FILE = arq0; PL.recarregar(); }
      x = await M.chama('GET', P + '/galpao-aprovar-lista');
      assert.strictEqual(x.o.ok, true, 'a planta lida de novo: a aprovação volta'); }
    /* Codex #1094 (5ª): o "não está aqui" da área de defeito (com o Bling GERAL em 5 na foto) fica na conta dela mesmo
       depois de o admin desligar o defeito do prédio — não vira uma baixa de 5 no GERAL que ninguém contou; o de antes da
       marca (sem a conta guardada) segue o endereço, como sempre */
    { let j13 = true;
      const M2 = mundo(pasta, { dir: path.join(tmp, 'defeito-zero'), ehDefeito: (e) => j13 && /^J-13-/.test(String(e)) });
      M2.B.add(401, 'ZD-1'); M2.B.saldo['401'] = 5; M2.B.add(402, 'ZD-2'); M2.B.saldo['402'] = 4;
      M2.conta('J-13-01-01', 'ZD-1', 2, { produto: { nome: 'Zd 1', id: 401 }, ref: 5, defeito: true });
      M2.conta('J-13-01-01', 'ZD-1', 0, { ref: 5, defeito: true });
      M2.conta('J-13-01-02', 'ZD-2', 1, { produto: { nome: 'Zd 2', id: 402 }, ref: 4 });
      M2.conta('J-13-01-02', 'ZD-2', 0, { ref: 4 });   /* (sem a conta: de antes da marca) */
      const geral = (o) => o.produtos.concat(o.aprovados).map((p) => p.chave).filter((k) => /^ZD-/.test(k)).sort();
      let y = await M2.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual(geral(y.o), [], 'com o J-13 de defeito: os dois zeros fora do GERAL (na conta dela — a lista dela só mostra o que tem)');
      j13 = false;
      y = await M2.chama('GET', P + '/galpao-aprovar-lista');
      assert.deepStrictEqual(geral(y.o), ['ZD-2'], 'desligado o defeito: o zero marcado continua na conta da área de defeito (não vira baixa no GERAL); o sem marca segue o endereço');
      const d2 = JSON.parse(fs.readFileSync(path.join(tmp, 'defeito-zero', 'galpao-estoque.json'), 'utf8'));
      assert.deepStrictEqual([d2.refZero['ZD-1'].map((z) => z.defeito), d2.zerados['ZD-1'].defeito, 'defeito' in d2.refZero['ZD-2'][0]], [[true], true, false], 'a conta guardada no registro');
      /* aprovar a conta da área de defeito não existe; aprovar o GERAL (o ZD-2) não mexe no zero de defeito */
      x = await M2.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'ZD-2', contado: 0, bling: 4, base: 'contagem', um_a_um: true }] });
      const d3 = JSON.parse(fs.readFileSync(path.join(tmp, 'defeito-zero', 'galpao-estoque.json'), 'utf8'));
      assert.deepStrictEqual([x.o.itens[0].ok, d3.refZero['ZD-1'].map((z) => [z.defeito, !!z.aprovado]), d3.refZero['ZD-2'].map((z) => [z.defeito, !!z.aprovado])], [true, [[true, false]], [[false, true]]], 'o aprovado no GERAL ganha a conta dele; o zero de defeito fica como estava'); }
    delete process.env[ENV]; }

  /* ═══ B3 — 12/12 (revisão do Codex de 11/12): a foto da contagem guarda DE QUAL depósito do Bling é o saldo. O depósito da
     empresa mudou (a env — a incorporação das empresas): a foto e a aprovação do outro depósito não valem mais (contra o Bling
     deste, um a um, "reconte"); as de antes desta versão (sem o depósito) valem como sempre ═══ */
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const P = '/' + pasta, M = mundo(pasta, { dir: path.join(tmp, 'deposito-' + pasta) });
    const arqEst = path.join(M.cache, 'galpao-estoque.json'), arqAp = () => path.join(M.cache, fs.readdirSync(M.cache).find((f) => /aprov/.test(f)));
    M.B.add(501, 'DP-1'); M.B.add(502, 'DP-2'); M.B.add(503, 'DP-3'); M.B.add(504, 'DP-4'); M.B.add(505, 'DP-5');
    Object.assign(M.B.saldo, { 501: 4, 502: 6, 503: 2, 504: 3, 505: 1 });
    M.conta('A-01-01-01', 'DP-1', 5, { produto: { nome: 'Dp 1', id: 501 }, ref: 4, dep: '555' });
    M.conta('A-01-01-02', 'DP-2', 6, { produto: { nome: 'Dp 2', id: 502 }, ref: 6, dep: '555' });
    M.conta('A-01-01-03', 'DP-3', 3, { produto: { nome: 'Dp 3', id: 503 }, ref: 2 });   /* de antes desta versão: sem o depósito */
    M.conta('A-01-01-04', 'DP-4', 3, { produto: { nome: 'Dp 4', id: 504 }, ref: 3 });
    M.conta('A-01-01-05', 'DP-5', 2, { produto: { nome: 'Dp 5', id: 505 }, ref: 1, dep: '555' });
    delete process.env[ENV];
    let x = await M.chama('GET', P + '/galpao-aprovar-lista');
    const ver = (k) => x.o.produtos.concat(x.o.aprovados).find((p) => p.chave === k);
    assert.deepStrictEqual([ver('DP-1').incerta, /depósito desta empresa não configurado/.test(ver('DP-1').bloqueio)], [null, true], pasta + ': sem o depósito configurado, bloqueado por isso (não "outro depósito")');
    process.env[ENV] = '555';
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([ver('DP-1').base, ver('DP-1').delta, ver('DP-3').base, ver('DP-3').delta], ['contagem', 1, 'contagem', 1], pasta + ': no mesmo depósito a foto vale (a sem o depósito também)');
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DP-2', contado: 6, bling: 6, base: 'contagem' }, { chave: 'DP-4', contado: 3, bling: 3, base: 'contagem' }] });
    assert.deepStrictEqual(x.o.itens.map((i) => i.ok), [true, true]);
    let d = JSON.parse(fs.readFileSync(arqEst, 'utf8')), ap = JSON.parse(fs.readFileSync(arqAp(), 'utf8'));
    assert.deepStrictEqual([d.itens['A-01-01-01']['DP-1'].ref.deposito, d.itens['A-01-01-02']['DP-2'].ref.deposito, d.itens['A-01-01-02']['DP-2'].ref.aprovado, 'deposito' in d.itens['A-01-01-03']['DP-3'].ref, ap.aprovacoes['DP-2'].map((u) => u.deposito)],
      ['555', '555', true, false, ['555']], pasta + ': a foto, a referência aprovada e o registro guardam o depósito');
    /* o DP-4 como se tivesse sido aprovado antes desta versão: nem o registro nem a referência dizem o depósito */
    delete d.itens['A-01-01-04']['DP-4'].ref.deposito; fs.writeFileSync(arqEst, JSON.stringify(d));
    ap.aprovacoes['DP-4'].forEach((u) => { delete u.deposito; }); fs.writeFileSync(arqAp(), JSON.stringify(ap));
    /* o DP-5 lançado no 556 sem resposta do Bling; o depósito muda de novo antes de resolver */
    process.env[ENV] = '556';
    M.B.escrita = () => ({ ok: false, status: 0 });
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DP-5', contado: 2, bling: 1, base: 'agora', um_a_um: true }] });
    assert.strictEqual(x.o.itens[0].ambiguo, true);
    M.B.escrita = null;
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([ver('DP-1').base, ver('DP-1').bling_contagem, ver('DP-1').incerta], ['agora', null, 'o saldo da contagem é de outro depósito do Bling (555; o desta empresa agora é 556) — reconte — A-01-01-01'], pasta + ': a foto de outro depósito não vale');
    assert.deepStrictEqual([x.o.aprovados.map((a) => a.chave), ver('DP-2').estado, ver('DP-2').base], [['DP-4'], 'pendente', 'agora'], pasta + ': o aprovado no outro depósito volta a pendente, contra o Bling deste; o de antes desta versão fica aprovado');
    assert.deepStrictEqual([ver('DP-3').base, ver('DP-3').delta], ['contagem', 1], pasta + ': a foto de antes desta versão (sem o depósito) vale como sempre');
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DP-1', contado: 5, bling: 4, base: 'contagem' }] });
    assert.ok(/^a diferença deste produto não é mais contra o Bling da hora da contagem \(o saldo da contagem é de outro depósito do Bling \(555;/.test(x.o.itens[0].erro), pasta + ': com a base da foto de outro depósito, recusa: ' + x.o.itens[0].erro);
    const n0 = M.B.lancados.length;
    x = await M.chama('POST', P + '/galpao-aprovar-aplicar', 'adm', { itens: [{ chave: 'DP-1', contado: 5, bling: 4, base: 'agora', um_a_um: true }] });
    assert.deepStrictEqual([x.o.itens[0].ok, M.B.lancados.slice(n0).map((l) => [l.corpo.deposito.id, l.corpo.operacao, l.corpo.quantidade])], [true, [[556, 'E', 1]]], pasta + ': um a um, contra o Bling de agora, NESTE depósito');
    /* o DP-5 entrou — no 556, onde foi lançado: com o depósito já no 557, a referência é do 556 e não vale aqui */
    process.env[ENV] = '557';
    x = await M.chama('POST', P + '/galpao-aprovar-resolver', 'adm', { chave: 'DP-5', entrou: true });
    assert.deepStrictEqual(x.o, { ok: true });
    d = JSON.parse(fs.readFileSync(arqEst, 'utf8'));
    assert.deepStrictEqual([d.itens['A-01-01-05']['DP-5'].ref.deposito, d.itens['A-01-01-05']['DP-5'].ref.aprovado], ['556', true], pasta + ': o que entrou fica com o depósito em que foi lançado');
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([ver('DP-5').estado, ver('DP-5').base], ['pendente', 'agora'], pasta + ': e no 557 não vale');
    /* recontou no depósito de agora: a foto vale de novo */
    M.conta('A-01-01-02', 'DP-2', 7, { ref: 6, dep: '557' });
    x = await M.chama('GET', P + '/galpao-aprovar-lista');
    assert.deepStrictEqual([ver('DP-2').base, ver('DP-2').delta], ['contagem', 1], pasta + ': recontado no depósito de agora, a foto vale');
  }
  delete process.env[ENV];

  /* ═══ C ═══ */
  const ro = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(ro.includes('    if (await _rotasGalpaoLocal(req, res, urlObj, method)) return true;\n') && ro.includes('    if (await _rotasGalpaoAprovar(req, res, urlObj, method)) return true;\n') && ro.indexOf('_rotasGalpaoLocal(req') < ro.indexOf('_rotasGalpaoAprovar(req'), 'a rota não está montada');   /* 02/12: entre as duas, a do SKU repetido (scripts/teste-galpao-skus-repetidos) */
  { const ka = require.resolve('../lib/checkout/rotas-galpao-aprovar'), salvo = require.cache[ka];
    const recebeu = [];
    require.cache[ka] = { id: ka, filename: ka, loaded: true, exports: { criar: (cfg) => { recebeu.push(cfg); return async () => false; } } };
    delete require.cache[require.resolve('../lib/checkout/rotas-operacao')];
    const { criar, PECAS } = require('../lib/checkout/rotas-operacao');
    const Pc = {}; for (const n of PECAS) Pc[n] = () => {};
    Object.assign(Pc, { tag: 'T', marca: {}, PAUSA_MS: 7, CACHE_DIR: '/tmp/x', locCache: {}, MANIFEST_FILE: '/tmp/m', CONFERIDOS_FILE: '/tmp/c', statusValores: {}, statusDetalhes: {}, statusMlSync: {} });
    /* 01/12 — o WMS é por FICHA da empresa (config-empresa: galpao). A AMB está desligada: a peça da aprovação NÃO é
       montada pra ela (nada é lançado no Bling dela por aqui). RELIGADA, a ligação é a de sempre, com o depósito DELA */
    const CE = require('../lib/checkout/config-empresa'), cfgReal = CE.configCheckout;
    let comAFichaDeHoje = -1;
    try {
      for (const emp of ['girassol', 'amb', 'good']) criar(emp, Pc);
      comAFichaDeHoje = recebeu.length;
      CE.configCheckout = (e, o) => Object.assign({}, cfgReal(e, o), { galpao: true });
      criar('amb', Pc);
    }
    finally { CE.configCheckout = cfgReal; require.cache[ka] = salvo; delete require.cache[require.resolve('../lib/checkout/rotas-operacao')]; }
    assert.deepStrictEqual([comAFichaDeHoje, recebeu.slice(0, 2).map((c) => c.prefixo)], [2, ['/girassol-backup-offline', '/good-checkout-offline']], 'com a ficha de hoje a aprovação só é montada pra Girassol e pra GOOD (a AMB está com o galpão desligado)');
    assert.deepStrictEqual(recebeu.map((c) => [c.prefixo, c.envDeposito, c.blingGet === Pc.blingGet, c.blingWrite === Pc.blingWrite, c.ehAdmin === Pc.ehAdmin, c.lerAdmins === Pc.lerAdmins, typeof c.filaDe, c.CACHE_DIR]),
      [['/girassol-backup-offline', 'GIRABKP_DEPOSITO_GERAL', true, true, true, true, 'function', '/tmp/x'], ['/good-checkout-offline', 'GOODBKP_DEPOSITO_GERAL', true, true, true, true, 'function', '/tmp/x'],
       ['/amb-checkout-offline', 'AMBBKP_DEPOSITO_GERAL', true, true, true, true, 'function', '/tmp/x']], 'a ligação — a da AMB, religada');
    assert.ok(/filaDe: _rotasGalpaoLocal\.filaDe/.test(ro), 'a fila é a MESMA da Localização');
  }
  const nav = fs.readFileSync(path.join(raiz, 'public/comum/nav.js'), 'utf8');
  const ie = nav.slice(nav.indexOf('function itensEstoque'), nav.indexOf('function itensDevolucoes'));
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    /* 01/12 — a barra segue a FICHA da empresa: com o galpão desligado (a AMB), a linha dela não leva pra aprovação */
    const ligado = require('../lib/checkout/config-empresa').configCheckout(pasta.split('-')[0]).galpao;
    /* 01/12 (8): a barra de cima não tem mais link direto pra aprovação, de ninguém — o item único (🏭 Gestão de Estoque (WMS))
       abre o inventário, e é a barrinha de atalhos DAQUELA tela, montada pelo servidor, que mostra o ✅ Aprovar só pro admin
       (a regra está em A, mais acima: o servidor decide pela sessão) */
    assert.ok(!/galpao-aprovar/.test(ie), 'a barra de cima com link direto pra aprovação da contagem');
    assert.strictEqual(ie.includes("['🏭 Gestão de Estoque (WMS)', '/" + pasta + "/localizacao?aba=planta']"), ligado, 'a barra de ' + pasta + (ligado ? ' não leva pra área do galpão DELA' : ' leva pro galpão com ele DESLIGADO'));
  }
  _fim = true;
  console.log('ok — aprovar contagem: saída e saldo do depósito na peça que escreve no Bling; só admin explícito; contado × Bling com o que o admin viu, + entrada / − saída, alerta um a um, pedido em aberto só conferido, registro antes da escrita, ambíguo resolvido pelo admin, um lote por vez; nas três');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
