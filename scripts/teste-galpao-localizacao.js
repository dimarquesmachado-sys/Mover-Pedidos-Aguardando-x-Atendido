'use strict';
/* 30/11 — LOCALIZAÇÃO (a contagem do galpão que começa em 01/12). Prova, com as peças de produção:
   A. o que tem em cada endereço (lib/galpao-estoque): lança, troca (não soma), tira, o mesmo produto em vários lugares
      soma no total, SKU sem diferença de caixa, De → Para parcial e total, as recusas, o histórico, o resumo por produto,
      e o arquivo ilegível NÃO vira vazio (recusa e não apaga);
   B. a fila de pedidos de cada produto: ATENDIDO pelo manifesto do checkout (fora conferido, Full e sem snapshot; kit
      explode), AGUARDANDO pelo Bling (só a situação certa, kit pelo cache de kits ou pelo detalhe do produto, o pedido que
      ainda está no manifesto conta uma vez só), lista no máximo a cada 5 min, detalhe lido uma vez, teto de 25 por vez, o
      que falhou fica marcado "incompleto", e o bipe não espera o Bling mais que 4 s;
   C. as rotas: sessão, a tela com a marca das três, endereço tem que estar cadastrado, a trava de kit na 1ª vez do SKU,
      quem contou vem da sessão, De → Para, onde está o produto, 404 e fora do prefixo; cada empresa na pasta DELA;
   D. a tela: o leitor bipando no campo da quantidade (+1 por bipe do mesmo produto; código de outro produto recusado;
      número grande pede confirmação), o texto da fila e a foto — o código da página, rodado aqui;
   E. a montagem: rotas-operacao liga a peça com a trava de kit da contagem e a situação AGUARDANDO da empresa; a barra
      leva cada empresa pra tela dela; o cache de kits que a fila lê é o mesmo arquivo do checkout das três. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-loc-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const T0 = Date.parse('2026-12-01T10:00:00Z');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const grava = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };

(async () => {
  /* ═══ A ═══ */
  const arqA = path.join(tmp, 'a', 'est.json'), est = GE.criar({ arquivo: arqA });
  assert.throws(() => GE.criar({}), /falta o arquivo/);
  assert.deepStrictEqual(est.doEndereco('A01-0-1'), { ok: true, itens: [] }, 'sem arquivo = nada contado');
  let r = est.definir({ endereco: 'A01-0-1', sku: ' abc-1 ', qtd: 5, produto: { nome: 'Lixa 125', ean: '7891234567895', img: 'https://x/i.png', id: 11 }, quem: 'joao', agora: T0 });
  const item1 = { endereco: 'A01-0-1', sku: 'abc-1', qtd: 5, nome: 'Lixa 125', ean: '7891234567895', img: 'https://x/i.png', id: '11', contado_em: '2026-12-01T10:00:00.000Z', contado_por: 'joao' };
  assert.deepStrictEqual(r, { ok: true, item: item1, de: 0, locais: [{ endereco: 'A01-0-1', qtd: 5, contado_em: item1.contado_em, contado_por: 'joao' }] });
  /* o mesmo produto (caixa diferente) no mesmo lugar: o número SUBSTITUI, e o que não veio do produto fica */
  r = est.definir({ endereco: 'A01-0-1', sku: 'ABC-1', qtd: 3, quem: 'maria', agora: T0 + 1000 });
  assert.deepStrictEqual([r.de, r.item.qtd, r.item.nome, r.item.ean, r.item.contado_por], [5, 3, 'Lixa 125', '7891234567895', 'maria'], 'troca, não soma');
  /* "hoje contou a estante 1, amanhã acha o mesmo item na estante 3": soma no total */
  est.definir({ endereco: 'E05-3', sku: 'abc-1', qtd: 4, quem: 'joao', agora: T0 + 86400000 });
  r = est.ondeEsta('Abc-1');
  assert.deepStrictEqual([r.ok, r.sku, r.total, r.locais.map((l) => [l.endereco, l.qtd])], [true, 'ABC-1', 7, [['A01-0-1', 3], ['E05-3', 4]]]);
  for (const [q, oq] of [[-1, 'negativo'], [1.5, 'fração'], ['', 'vazio'], ['x', 'texto'], [GE.MAX_QTD + 1, 'acima do teto'], [null, 'nulo']]) {
    assert.ok(/quantidade inválida/.test(est.definir({ endereco: 'A01-0-1', sku: 'abc-1', qtd: q }).erro), 'aceitou quantidade ' + oq);
  }
  assert.deepStrictEqual(est.definir({ endereco: 'A01-0-1', sku: '  ', qtd: 1 }), { ok: false, erro: 'falta o SKU do produto' });
  assert.deepStrictEqual(est.definir({ endereco: '', sku: 'x', qtd: 1 }), { ok: false, erro: 'falta o endereço' });
  assert.strictEqual(est.ondeEsta('abc-1').total, 7, 'as recusas não gravaram nada');
  /* De → Para */
  r = est.mover({ de: 'E05-3', para: 'A01-0-1', sku: 'abc-1', qtd: 1, quem: 'ana', agora: T0 + 2000 });
  assert.deepStrictEqual([r.ok, r.de, r.para, r.locais.map((l) => [l.endereco, l.qtd])], [true, { endereco: 'E05-3', qtd: 3 }, { endereco: 'A01-0-1', qtd: 4 }, [['A01-0-1', 4], ['E05-3', 3]]]);
  assert.strictEqual(est.ondeEsta('abc-1').total, 7, 'mover não muda o total');
  assert.deepStrictEqual(est.mover({ de: 'E05-3', para: 'A01-0-1', sku: 'abc-1', qtd: 4 }), { ok: false, erro: 'em E05-3 estão contados 3 — não dá pra mover 4' });
  assert.deepStrictEqual(est.mover({ de: 'E05-3', para: 'E05-3', sku: 'abc-1' }), { ok: false, erro: 'origem e destino são o mesmo endereço' });
  assert.deepStrictEqual(est.mover({ de: 'B01-1', para: 'E05-3', sku: 'abc-1' }), { ok: false, erro: 'esse produto não está contado em B01-1' });
  assert.deepStrictEqual(est.mover({ de: 'E05-3', para: 'A01-0-1', sku: 'abc-1', qtd: 0 }), { ok: false, erro: 'quantidade inválida' });
  r = est.mover({ de: 'E05-3', para: 'B02-1', sku: 'abc-1', quem: 'ana', agora: T0 + 3000 });   /* sem qtd = tudo */
  assert.deepStrictEqual([r.de.qtd, r.para.qtd, est.doEndereco('E05-3').itens, est.doEndereco('B02-1').itens[0].nome], [0, 3, [], 'Lixa 125'], 'leva tudo e os dados do produto');
  assert.ok(!('E05-3' in readJson(arqA).itens), 'endereço vazio sai do arquivo');
  { const d = readJson(arqA); d.itens['B02-1'].ABC = Object.assign({}, d.itens['B02-1']['ABC-1'], { sku: 'ABC', qtd: GE.MAX_QTD }); grava(arqA, d);
    est.definir({ endereco: 'A01-0-2', sku: 'abc', qtd: 1 });
    assert.ok(/passaria de/.test(est.mover({ de: 'A01-0-2', para: 'B02-1', sku: 'abc' }).erro), 'teto no destino');
    est.definir({ endereco: 'A01-0-2', sku: 'abc', qtd: 0 }); est.definir({ endereco: 'B02-1', sku: 'abc', qtd: 0 }); }
  /* tirar (0) */
  r = est.definir({ endereco: 'B02-1', sku: 'abc-1', qtd: 0, quem: 'ana', agora: T0 + 4000 });
  assert.deepStrictEqual([r.ok, r.item, r.de, r.locais.map((l) => l.endereco)], [true, null, 3, ['A01-0-1']]);
  /* o resumo por produto (a base da aprovação) e o histórico, do mais novo pro mais velho */
  est.definir({ endereco: 'E05-3', sku: 'p2', qtd: 2, produto: { nome: 'Parafuso' }, quem: 'joao', agora: T0 + 5000 });
  r = est.resumo();
  assert.deepStrictEqual(r.produtos.map((p) => [p.chave, p.total, p.locais.length, p.nome]), [['ABC-1', 4, 1, 'Lixa 125'], ['P2', 2, 1, 'Parafuso']]);
  assert.strictEqual(r.produtos[0].ultimo_em, '2026-12-01T10:00:02.000Z');
  const mv = est.movimentos(3).mov;
  assert.deepStrictEqual(mv.map((m) => [m.tipo, m.sku, m.de, m.para]), [['contagem', 'P2', 0, 2], ['contagem', 'ABC-1', 3, 0], ['contagem', 'ABC', GE.MAX_QTD, 0]]);
  assert.deepStrictEqual(est.movimentos(50).mov.filter((m) => m.tipo === 'mover').map((m) => [m.de, m.para, m.qtd, m.quem]), [['E05-3', 'B02-1', 3, 'ana'], ['E05-3', 'A01-0-1', 1, 'ana']]);
  { const d = readJson(arqA), n0 = d.mov.length; for (let i = n0; i < GE.MAX_MOV; i++) d.mov.unshift({ tipo: 'velho' }); grava(arqA, d);
    est.definir({ endereco: 'E05-3', sku: 'p2', qtd: 3 });
    const m2 = readJson(arqA).mov;
    assert.deepStrictEqual([m2.length, m2[m2.length - 1].para], [GE.MAX_MOV, 3], 'o histórico guarda os últimos ' + GE.MAX_MOV); }
  /* ilegível: recusa e não apaga */
  const antesA = fs.readFileSync(arqA, 'utf8');
  fs.writeFileSync(arqA, '{quebrado');
  assert.deepStrictEqual(est.definir({ endereco: 'A01-0-1', sku: 'abc-1', qtd: 1 }), { ok: false, erro: 'não consegui ler a contagem do galpão — nada foi gravado' });
  assert.deepStrictEqual(est.mover({ de: 'A01-0-1', para: 'E05-3', sku: 'abc-1' }), { ok: false, erro: 'não consegui ler a contagem do galpão — nada foi gravado' });
  assert.strictEqual(fs.readFileSync(arqA, 'utf8'), '{quebrado', 'não apagou a contagem');
  for (const f of [() => est.doEndereco('A01-0-1'), () => est.ondeEsta('abc-1'), () => est.resumo(), () => est.movimentos()]) assert.strictEqual(f().ok, false);
  fs.writeFileSync(arqA, antesA);

  /* ═══ B e C ═══ */
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 0, nivelAte: 1, aptos: 2 }).enderecos, 'x');
  G.registrar(G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 5, nivelDe: 1, nivelAte: 6 }).enderecos, 'x');
  const SIT = 745122;
  function mundo(pasta, opcoes) {
    const o = opcoes || {};
    const cache = path.join(tmp, pasta);
    const relogio = { t: T0 };
    const chamadas = [], kit = [];
    const bling = o.bling || {};
    const ctx = {
      prefixo: '/' + pasta, marca: require(path.join(raiz, pasta, 'painel-marca.js')), readJson, CACHE_DIR: cache,
      MANIFEST_FILE: path.join(cache, 'manifest.json'), CONFERIDOS_FILE: path.join(cache, 'conferidos.json'),
      readBody: async (req) => { if (req.corpo === 'quebrado') throw new Error('json'); return req.corpo; },
      validarSessao: (c) => (c === 'ok' ? { nome: 'joao' } : null),
      json: (res, st, obj) => { res.st = st; res.o = obj; },
      agora: () => relogio.t, sleep: async () => {}, PAUSA_MS: 0, sitAguardando: o.sem ? null : SIT,
      ehKitNoBling: async (sku) => { kit.push(sku); return (o.kits || {})[sku.toUpperCase()] || { kit: false, sabido: true }; },
      blingGet: async (p) => { chamadas.push(p); const f = bling[p.split('?')[0].replace(/\/\d+$/, '/:id')]; return f ? f(p) : { ok: false, status: 404 }; },
      produtoDetalhe: async (id) => { chamadas.push('produto ' + id); return (o.produtos || {})[id] || null; },
    };
    const h = R.criar(ctx);
    const chama = async (method, caminho, cookie, corpo) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(b) { this.corpo = b; } };
      const tratou = await h({ headers: { cookie: cookie === undefined ? 'ok' : cookie }, corpo }, res, new URL('http://x' + caminho), method);
      return Object.assign(res, { tratou });
    };
    return { ctx, chama, relogio, chamadas, kit, cache };
  }
  assert.throws(() => R.criar({ prefixo: '/x' }), /falta json/);

  /* B — a fila */
  { const pasta = 'girassol-backup-offline', cache = path.join(tmp, pasta);
    grava(path.join(cache, 'manifest.json'), { 101: { numero: 1 }, 102: { aguardando_disp: true }, 103: { full_ml: true }, 104: {}, 105: {}, 201: {} });
    grava(path.join(cache, 'conferidos.json'), { 104: { em: 'x' } });
    grava(path.join(cache, '101', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 2, tipo: 'simples' }, { sku: 'KIT', qtd: 2, tipo: 'kit', componentes: [{ sku: 'ABC-1', qtd: 4 }, { sku: 'P2', qtd: 2 }] }] });
    grava(path.join(cache, '102', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 1 }] });
    grava(path.join(cache, '103', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 50 }] });
    grava(path.join(cache, '104', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 60 }] });
    grava(path.join(cache, '201', 'pedido.json'), { itens: [{ sku: 'abc-1', qtd: 1 }] });
    grava(path.join(cache, 'kit-estrutura.json'), { _schema: 5, kits: { 900: [{ sku: 'abc-1', qtd: 3 }] } });
    let lista = [{ id: 201, situacao: { id: SIT } }, { id: 301, situacao: { id: SIT } }, { id: 302, situacao: { id: SIT } }, { id: 303, situacao: { id: 9 } }];
    const detalhe = { 201: [{ codigo: 'abc-1', quantidade: 1, produto: { id: 500 } }], 301: [{ codigo: 'KITX', quantidade: 2, produto: { id: 900 } }],
      302: [{ codigo: 'abc-1', quantidade: 1, produto: { id: 500 } }, { codigo: 'KITY', quantidade: 1, produto: { id: 600 } }],
      303: [{ codigo: 'abc-1', quantidade: 70, produto: { id: 500 } }] };
    let falha302 = false, listaFalha = false;
    const M = mundo(pasta, {
      bling: {
        '/pedidos/vendas': () => (listaFalha ? { ok: false, status: 503 } : { ok: true, data: { data: lista } }),
        '/pedidos/vendas/:id': (p) => { const id = p.split('/').pop(); return falha302 && id === '302' ? { ok: false, status: 429 } : { ok: true, data: { data: { id, itens: detalhe[id] } } }; },
      },
      produtos: { 500: { codigo: 'abc-1' }, 600: { codigo: 'KITY', estrutura: { componentes: [{ produto: { id: 501 }, quantidade: 2 }] } }, 501: { codigo: 'P2' } },
    });
    M.ctx.blingGet.toString();
    let x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    /* ATENDIDO: 101 (2 + 4 do kit) + 102 (o "aguardando o ML" ainda é ATENDIDO no Bling) + 201 = 8 em 3 pedidos;
       AGUARDANDO: 301 (kit do cache: 3 × 2 = 6) + 302 (1) = 7; o 201 está nos dois → conta uma vez; o 303 é de outra situação */
    assert.deepStrictEqual([x.st, x.o.total, x.o.fila], [200, 0, { atendido: 8, aguardando: 7, pedidos: 5 }], JSON.stringify(x.o));
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=P2');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 2, pedidos: 2 }, 'kit fora do cache explode pelo detalhe do produto');
    const listas = M.chamadas.filter((c) => c.indexOf('/pedidos/vendas?') === 0);
    assert.deepStrictEqual(listas, ['/pedidos/vendas?idSituacao=745122&dataInicial=2026-10-02&dataFinal=2026-12-02&limite=100&pagina=1'], 'uma lista, a situação e a janela certas');
    assert.deepStrictEqual(M.chamadas.filter((c) => /^\/pedidos\/vendas\/\d/.test(c)).sort(), ['/pedidos/vendas/201', '/pedidos/vendas/301', '/pedidos/vendas/302']);
    /* dentro de 5 min: nem a lista de novo */
    M.relogio.t += 4 * 60000; const n0 = M.chamadas.length;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual([M.chamadas.length, x.o.fila.aguardando], [n0, 7], 'cache da lista');
    /* depois de 5 min: a lista de novo, mas o detalhe de quem já foi lido não; quem saiu do aguardando sai da conta */
    M.relogio.t += 2 * 60000; lista = lista.filter((p) => p.id !== 301);
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual([M.chamadas.slice(n0), x.o.fila], [['/pedidos/vendas?idSituacao=745122&dataInicial=2026-10-02&dataFinal=2026-12-02&limite=100&pagina=1'], { atendido: 8, aguardando: 1, pedidos: 4 }]);
    /* detalhe que falhou: o pedido fica de fora e a fila sai marcada incompleta — tenta de novo na próxima lista */
    lista.push({ id: 302 }); lista = [{ id: 302, situacao: { id: SIT } }, { id: 304, situacao: { id: SIT } }];
    detalhe[304] = [{ codigo: 'abc-1', quantidade: 2, produto: { id: 900 } }];
    M.relogio.t += 6 * 60000; falha302 = true;
    const M304 = M.chamadas.length;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 8, aguardando: 7, pedidos: 5 }, '302 já lido segue; 304 entra (kit 3 × 2)');
    assert.ok(!M.chamadas.slice(M304).includes('/pedidos/vendas/302'), 'o detalhe já lido não é pedido de novo');
    /* fila do ATENDIDO lê o manifesto de novo depois de 30 s */
    grava(path.join(cache, 'conferidos.json'), { 104: {}, 101: {} });
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.strictEqual(x.o.fila.atendido, 8, 'cache de 30 s');
    M.relogio.t += 31000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.strictEqual(x.o.fila.atendido, 2, 'conferido sai da fila');
    /* um detalhe que falha: incompleto */
    lista = [{ id: 302, situacao: { id: SIT } }, { id: 304, situacao: { id: SIT } }, { id: 305, situacao: { id: SIT } }];
    M.relogio.t += 6 * 60000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 7, pedidos: 4, aguardando_incompleto: true }, 'o 305 sem detalhe: não conta e avisa');
    /* incompleta tenta de novo em 1 min (não em 5) — o 305 entra */
    detalhe[305] = [{ codigo: 'abc-1', quantidade: 1, produto: { id: 500 } }];
    M.relogio.t += 61000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 8, pedidos: 5 }, 'refez em 1 min');
    /* a LISTA que falha não apaga o que já se sabia: segue contando, marcado incompleto */
    M.relogio.t += 6 * 60000; listaFalha = true;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 8, pedidos: 5, aguardando_incompleto: true }, 'lista que falhou mantém o que já se sabia');
    listaFalha = false; lista = [{ id: 302, situacao: { id: SIT } }];
    M.relogio.t += 61000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=abc-1');
    assert.deepStrictEqual(x.o.fila, { atendido: 2, aguardando: 1, pedidos: 3 }, 'lista inteira de novo: quem saiu sai');
  }
  /* teto de 25 detalhes por vez, e o bipe não espera o Bling mais que 4 s */
  { const pasta = 'amb-checkout-offline';
    let soltar = null, travado = true;
    const lista = []; for (let i = 1; i <= 30; i++) lista.push({ id: 7000 + i, situacao: { id: SIT } });
    const M = mundo(pasta, {
      bling: {
        '/pedidos/vendas': async () => { if (travado) await new Promise((ok) => { soltar = ok; }); return { ok: true, data: { data: lista } }; },
        '/pedidos/vendas/:id': () => ({ ok: true, data: { data: { itens: [{ codigo: 'Q1', quantidade: 1 }] } } }),
      },
    });
    const t0 = Date.now();
    let x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=q1');
    const dt = Date.now() - t0;
    assert.ok(dt >= 3900 && dt < 6000, 'esperou ' + dt + ' ms');
    assert.deepStrictEqual(x.o.fila, { atendido: 0, aguardando: 0, pedidos: 0, aguardando_incompleto: true }, 'Bling lento: responde sem o aguardando e avisa');
    { const t1 = Date.now(); x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=q1');
      assert.ok(Date.now() - t1 < 1000 && x.o.fila.aguardando_incompleto, 'quem chega com o Bling já sendo lido não espera de novo (' + (Date.now() - t1) + ' ms)'); }
    travado = false; soltar();
    await new Promise((ok) => setTimeout(ok, 50));
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=q1');
    assert.deepStrictEqual(x.o.fila, { atendido: 0, aguardando: 25, pedidos: 25, aguardando_incompleto: true }, 'só 25 detalhes por vez');
    M.relogio.t += 6 * 60000;
    x = await M.chama('GET', '/' + pasta + '/localizacao-produto?sku=q1');
    assert.deepStrictEqual(x.o.fila, { atendido: 0, aguardando: 30, pedidos: 30 }, 'na próxima lista, o resto');
  }
  /* sem a situação configurada: nada do Bling, e a fila avisa que o aguardando faltou */
  { const M = mundo('good-checkout-offline', { sem: true });
    const x = await M.chama('GET', '/good-checkout-offline/localizacao-produto?sku=q1');
    assert.deepStrictEqual([x.o.fila, M.chamadas], [{ atendido: 0, aguardando: 0, pedidos: 0, aguardando_incompleto: true }, []]); }

  /* C — as rotas, nas três empresas */
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const P = '/' + pasta;
    const M = mundo(pasta, {
      bling: { '/pedidos/vendas': () => ({ ok: true, data: { data: [] } }) },
      kits: { KIT1: { kit: true, sabido: true, motivo: 'composicao', componentes: [{ sku: 'C1' }, { codigo: 'C2' }] },
              PAI1: { kit: true, sabido: true, motivo: 'pai-de-variacao', componentes: [] }, NOVO: { kit: false, sabido: false } },
    });
    for (const [m, c] of [['GET', '/localizacao'], ['GET', '/localizacao-ver?codigo=A01-0-1'], ['GET', '/localizacao-produto?sku=x'], ['POST', '/localizacao-definir'], ['POST', '/localizacao-mover']]) {
      const x = await M.chama(m, P + c, null);
      assert.deepStrictEqual([x.tratou, x.st, x.o && x.o.erro], [true, 401, 'precisa estar logado'], pasta + ': sem sessão em ' + c);
    }
    let x = await M.chama('GET', P + '/localizacao');
    assert.strictEqual(x.st, 200);
    assert.ok(x.corpo.includes("const MOD = '" + P + "'") && x.corpo.includes(M.ctx.marca.NOME) && !/\{\{[A-Z_]+\}\}/.test(x.corpo), pasta + ': a tela com a marca');
    x = await M.chama('GET', P + '/localizacao-ver?codigo=torto');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'endereço inválido (ex.: A03-2-1)']);
    x = await M.chama('GET', P + '/localizacao-ver?codigo=Z09-9');
    assert.deepStrictEqual([x.st, x.o], [200, { ok: true, endereco: null, codigo: 'Z09-9', itens: [] }], 'não cadastrado');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'Z09-9', sku: 'X1', qtd: 1 });
    assert.deepStrictEqual([x.st, /Z09-9 não está cadastrado/.test(x.o.erro)], [400, true], 'lançar em endereço não cadastrado');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', 'quebrado');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'corpo inválido']);
    /* kit: recusado com o que contar; pai de variação também */
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'LOC-A01-0-1', sku: 'kit1', qtd: 2 });
    assert.deepStrictEqual([x.st, x.o.kit, x.o.erro], [400, true, 'kit1 é kit — o estoque é dos componentes: conte C1, C2']);
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A01-0-1', sku: 'PAI1', qtd: 2 });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'PAI1 é pai de variação (grade) — o estoque é dos produtos da grade']);
    /* não deu pra saber: entra, marcado; e a trava só pergunta na 1ª vez do SKU no galpão (e nunca pra tirar) */
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'a01-0-1', sku: 'novo', qtd: 2, produto: { nome: 'Novo', ean: '789', img: 'https://i/x.png', id: 9 } });
    assert.deepStrictEqual([x.st, x.o.kit_nao_conferido, x.o.item.endereco, x.o.item.contado_por, x.o.item.nome], [200, true, 'A01-0-1', 'joao', 'Novo']);
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'A01-1-2', sku: 'NOVO', qtd: 5 });
    assert.deepStrictEqual([x.st, 'kit_nao_conferido' in x.o, x.o.locais.map((l) => [l.endereco, l.qtd])], [200, false, [['A01-0-1', 2], ['A01-1-2', 5]]]);
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E05-3', sku: 'outro', qtd: 0 });
    assert.strictEqual(x.st, 200);
    assert.deepStrictEqual(M.kit, ['kit1', 'PAI1', 'novo'], pasta + ': a trava de kit perguntou além da 1ª vez');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E05-3', sku: 'novo', qtd: -2 });
    assert.deepStrictEqual([x.st, /quantidade inválida/.test(x.o.erro)], [400, true]);
    /* ver a posição: o que tem, com a fila */
    x = await M.chama('GET', P + '/localizacao-ver?codigo=LOC-A01-0-1');
    assert.deepStrictEqual([x.st, x.o.endereco.codigo, x.o.itens.map((i) => [i.sku, i.qtd, i.ean, i.fila])], [200, 'A01-0-1', [['novo', 2, '789', { atendido: 0, aguardando: 0, pedidos: 0 }]]]);
    /* De → Para */
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A01-0-1', para: 'Z09-9', sku: 'novo' });
    assert.deepStrictEqual([x.st, /Z09-9 não está cadastrado/.test(x.o.erro)], [400, true]);
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A01-0-1', para: 'E05-3', sku: 'novo', qtd: 9 });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'em A01-0-1 estão contados 2 — não dá pra mover 9']);
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'LOC-A01-0-1', para: 'e05-3', sku: 'novo', qtd: 1 });
    assert.deepStrictEqual([x.st, x.o.de, x.o.para], [200, { endereco: 'A01-0-1', qtd: 1 }, { endereco: 'E05-3', qtd: 1 }]);
    x = await M.chama('GET', P + '/localizacao-produto?sku=NOVO');
    assert.deepStrictEqual([x.st, x.o.total, x.o.locais.map((l) => l.endereco)], [200, 7, ['A01-0-1', 'A01-1-2', 'E05-3']]);
    x = await M.chama('GET', P + '/localizacao-produto?sku=');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'falta o SKU do produto']);
    x = await M.chama('GET', P + '/localizacao-nada');
    assert.strictEqual(x.st, 404);
    x = await M.chama('GET', P + '/localizacaox');
    assert.strictEqual(x.tratou, false, 'só /localizacao e /localizacao-*');
    x = await M.chama('GET', P + '/enderecos');
    assert.strictEqual(x.tratou, false);
    assert.ok(fs.existsSync(path.join(M.cache, 'galpao-estoque.json')), pasta + ': a contagem fica na pasta da empresa');
    /* contagem ilegível: 500, e não apaga */
    const arq = path.join(M.cache, 'galpao-estoque.json'), salvo = fs.readFileSync(arq, 'utf8');
    fs.writeFileSync(arq, '{x');
    x = await M.chama('POST', P + '/localizacao-definir', 'ok', { codigo: 'E05-3', sku: 'novo', qtd: 1 });
    assert.deepStrictEqual([x.st, fs.readFileSync(arq, 'utf8')], [500, '{x']);
    x = await M.chama('GET', P + '/localizacao-ver?codigo=E05-3');
    assert.strictEqual(x.st, 500);
    x = await M.chama('POST', P + '/localizacao-mover', 'ok', { de: 'A01-0-1', para: 'E05-3', sku: 'novo', qtd: 1 });
    assert.strictEqual(x.st, 500);
    fs.writeFileSync(arq, salvo);
  }
  /* cada empresa no arquivo DELA: o que a Girassol contou não aparece na AMB */
  assert.deepStrictEqual(GE.criar({ arquivo: path.join(tmp, 'girassol-backup-offline', 'galpao-estoque.json') }).ondeEsta('novo').total, 7);
  { const d = readJson(path.join(tmp, 'amb-checkout-offline', 'galpao-estoque.json')); assert.ok(d && !JSON.stringify(d).includes('ABC-1')); }

  /* ═══ D — a tela, o código dela rodado aqui ═══ */
  const html = require('../lib/checkout/painel/localizacao').renderizar(require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')));
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.strictEqual(scripts.length, 1);
  const el = () => ({ addEventListener() {}, focus() {}, select() {}, dataset: {}, style: {}, value: '', textContent: '', className: '', innerHTML: '' });
  const doc = { getElementById: () => el(), addEventListener() {} };
  const F = new Function('document', 'fetch', scripts[0] + '\nreturn { campoQtd, textoFila, avisoAguardando, foto, RE_END };')(doc, async () => ({}));
  const campo = (v, p) => { const q = Object.assign(el(), { value: v }), m = el(); let salvou = 0; F.campoQtd(q, p, m, () => { salvou++; }); return { q, m, salvou: () => salvou }; };
  const prod = { ean: '7891234567895', sku: 'ABC-1' };
  let c = campo('7891234567895', prod);
  assert.deepStrictEqual([c.q.value, c.m.className, c.salvou()], ['1', 'msg ok', 0], '1º bipe = 1');
  c = campo('4' + '7891234567895', prod);
  assert.deepStrictEqual([c.q.value, c.salvou()], ['5', 0], 'bipe depois do número soma 1');
  c = campo('abc-1', prod);
  assert.deepStrictEqual([c.q.value, c.salvou()], ['1', 0], 'bipe do SKU com letra');
  c = campo('12', prod);
  assert.deepStrictEqual([c.q.value, c.salvou()], ['12', 1], 'número digitado lança');
  c = campo('7899999999999', prod);
  assert.deepStrictEqual([c.q.value, c.m.className, c.salvou()], ['', 'msg erro', 0], 'código de outro produto não vira quantidade');
  c = campo('12a', prod);
  assert.deepStrictEqual([c.m.className, c.salvou()], ['msg erro', 0]);
  c = campo('1500', prod);
  assert.deepStrictEqual([c.m.className, c.salvou()], ['msg erro', 0], 'mil ou mais pede confirmação');
  F.campoQtd(c.q, prod, c.m, () => { c.ok = true; });
  assert.strictEqual(c.ok, true, 'o 2º Enter confirma');
  c = campo('4512', { sku: '4512' });
  assert.deepStrictEqual([c.q.value, c.salvou()], ['4512', 0], 'SKU curto só de dígitos não é bipe — e como número grande pede confirmação');
  assert.strictEqual(F.textoFila({ atendido: 2, aguardando: 1, pedidos: 2 }), '🛒 em pedidos: 3 (2 atendido · 1 aguardando — 2 pedidos)');
  assert.strictEqual(F.textoFila({ atendido: 0, aguardando: 1, pedidos: 1, aguardando_incompleto: true }), '🛒 em pedidos: 1 (1 aguardando — 1 pedido) · o aguardando ainda está chegando do Bling, pode ter mais');
  assert.strictEqual(F.textoFila({ atendido: 0, aguardando: 0, pedidos: 0 }), '');
  assert.ok(F.avisoAguardando([{}, { aguardando_incompleto: true }]).includes('AGUARDANDO') && F.avisoAguardando([{}]) === '');
  assert.ok(F.foto('javascript:alert(1)').includes('vazia') && !F.foto('javascript:alert(1)').includes('javascript'), 'só http(s) vira foto');
  assert.ok(!/url\(&quot;[^&]*"/.test(F.foto('https://x/a"b.png')) && F.foto('https://x/a"b.png').includes('%22'), 'aspas na URL não fecham o estilo');
  for (const t of ['A03-2-1', 'loc-a03-2-1', 'E05-3', 'AB12-0-9']) assert.ok(F.RE_END.test(t), t);
  for (const t of ['7891234567895', 'ABC-1', 'A3-2-1', 'A03-2-0']) assert.ok(!F.RE_END.test(t), t);

  /* ═══ E — a montagem ═══ */
  const ro = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(ro.includes('if (await _rotasEnderecos(req, res, urlObj, method)) return true;\n    if (await _rotasGalpaoLocal(req, res, urlObj, method)) return true;\n'), 'a rota não está montada');
  { /* a peça de verdade, com a peça de localização trocada por um dublê que guarda o que recebeu */
    const k = require.resolve('../lib/checkout/rotas-galpao-local'), salvo = require.cache[k];
    const recebeu = [];
    require.cache[k] = { id: k, filename: k, loaded: true, exports: { criar: (cfg) => { recebeu.push(cfg); return async () => false; } } };
    delete require.cache[require.resolve('../lib/checkout/rotas-operacao')];
    const { criar, PECAS } = require('../lib/checkout/rotas-operacao');
    const P = {}; for (const n of PECAS) P[n] = () => {};
    Object.assign(P, { tag: 'T', marca: {}, PAUSA_MS: 7, CACHE_DIR: '/tmp/x', locCache: {}, MANIFEST_FILE: '/tmp/m', CONFERIDOS_FILE: '/tmp/c', statusValores: {}, statusDetalhes: {}, statusMlSync: {} });
    const env0 = process.env.AMB_SITUACAO_AGUARDANDO;
    process.env.AMB_SITUACAO_AGUARDANDO = '999';
    try { for (const emp of ['girassol', 'amb', 'good']) criar(emp, P); }
    finally { if (env0 === undefined) delete process.env.AMB_SITUACAO_AGUARDANDO; else process.env.AMB_SITUACAO_AGUARDANDO = env0; require.cache[k] = salvo; delete require.cache[require.resolve('../lib/checkout/rotas-operacao')]; }
    assert.deepStrictEqual(recebeu.map((c) => [c.prefixo, c.sitAguardando, typeof c.ehKitNoBling, c.blingGet === P.blingGet, c.produtoDetalhe === P.produtoDetalhe, c.CACHE_DIR, c.MANIFEST_FILE, c.CONFERIDOS_FILE, c.PAUSA_MS]),
      [['/girassol-backup-offline', 745122, 'function', true, true, '/tmp/x', '/tmp/m', '/tmp/c', 7], ['/amb-checkout-offline', 999, 'function', true, true, '/tmp/x', '/tmp/m', '/tmp/c', 7],
       ['/good-checkout-offline', 745122, 'function', true, true, '/tmp/x', '/tmp/m', '/tmp/c', 7]], 'a ligação');
  }
  const nav = fs.readFileSync(path.join(raiz, 'public/comum/nav.js'), 'utf8');
  const ie = nav.slice(nav.indexOf('function itensEstoque'), nav.indexOf('function itensDevolucoes'));
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    assert.ok(new RegExp("indexOf\\('/" + pasta + "'\\) === 0\\) return \\[[^\\n]*\\['📍 Localização', '/" + pasta + "/localizacao'\\]\\]").test(ie), 'a barra de ' + pasta + ' não leva pra Localização DELA');
    /* a fila lê o cache de kits do checkout da empresa: o mesmo arquivo que o base dela declara */
    assert.ok(fs.readFileSync(path.join(raiz, pasta, 'base.js'), 'utf8').includes("const KIT_CACHE_FILE  = path.join(CACHE_DIR, 'kit-estrutura.json');"), pasta + ': o cache de kits mudou de lugar');
  }
  _fim = true;
  console.log('ok — localização: o que tem em cada endereço (lança, troca, tira, soma entre lugares, De → Para, recusa sem apagar); fila de pedidos por produto (ATENDIDO do manifesto, AGUARDANDO do Bling com cache, teto e prazo); rotas com sessão e trava de kit nas três; a tela bipando quantidade');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
