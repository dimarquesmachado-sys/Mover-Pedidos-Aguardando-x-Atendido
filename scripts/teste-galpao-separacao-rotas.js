'use strict';
/* scripts/teste-galpao-separacao-rotas.js — AS ROTAS DA SEPARAÇÃO PELA POSIÇÃO (05/12/2026 — passos 1+2 do WMS, parte (b),
   docs/NORTE-WMS.md). Com as peças de produção (lib/checkout/rotas-galpao-separacao sobre lib/galpao-separacao e
   lib/galpao-estoque, arquivos temporários; o cadastro de endereços e a presença de verdade):
   A. o contexto e a sessão; B. criar a lista com os pedidos da separação de hoje (o `id` de cada pedido, o filtro de
   marketplace), as listas e a lista com a foto e o local do Bling; C. o bipe: a etiqueta da posição lida, o produto lido (o
   SKU, o EAN do pedido, um EAN do índice — e o errado não tira nada), a posição com outra pessoa (recusa até confirmar), o
   depois da separação (a foto e, só quando a posição esvazia, a localização no Bling), a repetição; D. "não tem aqui",
   cancelar, encerrar; E. cada empresa com a lista e a contagem dela; F. a peça de verdade da Localização
   (rotas-galpao-local › depoisDaSeparacao): a localização no Bling só quando esvazia, a foto da contagem sempre; G. a
   operação (rotas-operacao) monta a peça e passa por ela; H. (06/12) as posições pra 📋 Lista de Separação do painel, só
   consulta: fora a área de defeito, só leitura (a contagem lida uma vez), os erros; e (Codex #1148) a planta mudada que não lê
   para a separação inteira; X. (06/12, b3 2ª parte) fechar a 📦 caixa aberta: as etiquetas conferidas, a posição das soltas no
   estoque bom, na planta e sem outra pessoa; a localização no Bling quando as posições mudam; a repetição; P. (06/12, passo 9) a
   lista dividida: criar em partes, pegar a parte (quem é a sessão), as partes no resumo das listas; K. (07/12) o fora do WMS
   contado na posição: a contagem de verdade da Localização (com a posse), a lista manda separar dali, o que é recusado antes de
   contar, a contagem que recusa e a lista que não grava depois de contar; Y. (v146) a 📦 caixa com código no bipe: a etiqueta dela
   no lugar da peça, inteira ou aberta (a posição das soltas conferida), a localização no Bling. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-sep-rotas-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const Pres = require('../lib/galpao-presenca');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };

(async () => {
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-05T13:00:00Z');
  const agora = () => (relogio += 1000);
  const defeitos = new Set();

  /* ═══ A — o contexto e a sessão ═══ */
  const ctxBase = () => ({ prefixo: '/gira', json, readBody: async (req) => { if (req.ruim) throw new Error('json'); return req.corpo; },
    validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
    CACHE_DIR: path.join(tmp, 'gira'), empresaId: 'girassol', montarSeparacaoPorPedido: () => ({ ok: true, pedidos: [] }), depoisDaSeparacao: async () => null,
    contarNaPosicao: async () => ({ st: 500, corpo: { ok: false, erro: 'sem a contagem' } }),   /* (07/12 — a de verdade: a seção K) */
    erroDaPlanta: () => null });   /* (a planta lida — o arquivo dela é o de /data: nos testes, nunca) */
  for (const falta of ['prefixo', 'json', 'readBody', 'validarSessao', 'CACHE_DIR', 'empresaId', 'montarSeparacaoPorPedido', 'depoisDaSeparacao', 'contarNaPosicao']) {
    const c = ctxBase(); delete c[falta];
    assert.throws(() => RS.criar(c), new RegExp('falta ' + falta), 'sem ' + falta);
  }
  assert.ok(!fs.existsSync(path.join(tmp, 'gira')), 'montar a rota não mexe em disco');

  const empresa = (id, extra) => {
    const dir = path.join(tmp, id), chamadas = { montar: [], depois: [] };
    let pedidos = [];
    const ctx = Object.assign(ctxBase(), {
      prefixo: '/' + id, CACHE_DIR: dir, empresaId: id, agora, ehDefeito: (c) => defeitos.has(c),
      montarSeparacaoPorPedido: (mkt) => { chamadas.montar.push(mkt); return { ok: true, pedidos: pedidos.filter((p) => !mkt || p.marketplace === mkt) }; },
      depoisDaSeparacao: async (o) => { chamadas.depois.push(o); if (o.sku === 'EXPLODE') throw new Error('o Bling caiu'); return o.esvaziou ? { ok: true, localizacao: 'x' } : null; },
      lerIndiceEan: () => ({ 7891111111111: { sku: 'P1', img: 'https://img/p1.jpg' }, 'sku:P1': { sku: 'P1', img: 'https://img/p1.jpg' }, 7892222222222: { sku: 'P2', eans: ['7892222222299'] },
        17892222222226: { sku: 'P2', ean: '17892222222226', eans: ['7892222222222', '17892222222226'], emb: true } }),   /* (06/12: o GTIN da 📦 embalagem do P2) */
      locCache: () => ({ P3: 'PRATELEIRA 9' }),
    }, extra || {});
    const h = RS.criar(ctx);
    const pedir = async (method, rota, corpo, o) => {
      const op = o || {}, res = {};
      const tratou = await h({ headers: op.semSessao ? {} : { cookie: 'u=' + (op.quem || 'ana') }, corpo, ruim: op.ruim }, res, new URL('http://x/' + id + rota), method);
      return Object.assign(res, { tratou });
    };
    const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
    const contar = (end, sku, qtd) => assert.ok(est.definir({ endereco: end, sku, qtd, quem: 'conta', agora: agora() }).ok);
    const onde = (sku) => est.ondeEsta(sku).locais.map((l) => l.endereco + ':' + l.qtd).join(' ');
    return { h, pedir, chamadas, contar, onde, setPedidos: (p) => { pedidos = p; } };
  };
  const gi = empresa('gira');
  let r = await gi.pedir('GET', '/separar-listas', null, { semSessao: true });
  assert.deepStrictEqual([r.tratou, r.st, r.corpo], [true, 401, { ok: false, erro: 'precisa estar logado' }]);
  for (const caminho of ['/separacao', '/separarx', '/localizacao-ver']) assert.strictEqual((await gi.pedir('GET', caminho)).tratou, false, caminho + ': não é desta peça');
  r = await gi.pedir('GET', '/separar');
  assert.deepStrictEqual([r.tratou, r.st, /^tela da separação: /.test(r.corpo.erro)], [true, 500, true], 'a tela é desta peça (sem a marca no contexto: 500 dito — a tela de verdade está em teste-galpao-separar-tela)');
  r = await gi.pedir('GET', '/separar-qualquer');
  assert.deepStrictEqual([r.st, r.corpo.ok], [404, false]);
  r = await gi.pedir('POST', '/separar-criar', null, { ruim: true });
  assert.deepStrictEqual([r.st, r.corpo.erro], [400, 'corpo inválido']);
  assert.strictEqual(await gi.h({ headers: {} }, {}, null, 'GET'), false, 'sem caminho');

  /* ═══ B — criar, as listas, a lista ═══ */
  gi.contar('A-01-01-01', 'P1', 2); gi.contar('A-01-01-02', 'P1', 9); gi.contar('A-01-02-01', 'P2', 4);
  gi.setPedidos([
    { id: 9001, numero: '501', marketplace: 'ml', itens: [{ sku: 'P1', ean: '7891111111111', descricao: 'Lixa', qtd: 3 }] },
    { id: '9002', numero: '502', marketplace: 'shopee', itens: [{ sku: 'P2', ean: '', descricao: 'Disco', qtd: 1 }, { sku: 'P3', descricao: 'Sem contar', qtd: 2 }] },
  ]);
  r = await gi.pedir('GET', '/separar-listas');
  assert.deepStrictEqual([r.st, r.corpo], [200, { ok: true, listas: [] }], 'nenhuma lista ainda');
  r = await gi.pedir('POST', '/separar-criar', { mkt: 'ml' });
  assert.strictEqual(r.st, 200, JSON.stringify(r.corpo));
  const L1 = r.corpo.lista;
  assert.deepStrictEqual([gi.chamadas.montar, L1.pedidos, L1.mkt, L1.quem, L1.linhas.map((l) => l.sku + ' ' + l.pegar.map((p) => p.endereco + ':' + p.qtd).join(','))],
    [['ml', null], [{ id: '9001', numero: '501', marketplace: 'ml' }], 'ml', 'ana', ['P1 A-01-01-01:2,A-01-01-02:1']], 'o filtro vai pra separação de hoje (e, sem ele, quem ainda está na fila — 06/12: o que faltou das encerradas); o pedido pelo id; de onde tem menos');
  r = await gi.pedir('POST', '/separar-criar', { mkt: 'ml' });
  assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.vazio], [409, false, true], 'o pedido já está numa lista: nada pra separar');
  r = await gi.pedir('POST', '/separar-criar', { mkt: 'todos' });
  assert.strictEqual(r.st, 200);
  const L2 = r.corpo.lista;
  assert.deepStrictEqual([gi.chamadas.montar, L2.pedidos.map((p) => p.id), L2.linhas.map((l) => l.sku + ':' + l.sem_posicao)], [['ml', null, 'ml', null, null], ['9002'], ['P2:0', 'P3:2']], '"todos" = sem filtro (uma chamada só); o 9001 já está na outra');
  r = await gi.pedir('GET', '/separar-listas');
  assert.deepStrictEqual(r.corpo.listas.map((l) => [l.id, l.pedidos, l.produtos, l.a_pegar, l.aberta, l.estado, 'linhas' in l]), [[L2.id, 1, 2, 1, true, 'aberta', false], [L1.id, 1, 1, 3, true, 'aberta', false]], 'as listas, sem as linhas: a mais nova primeiro');
  r = await gi.pedir('GET', '/separar-lista?id=' + L2.id);
  assert.deepStrictEqual(r.corpo.lista.linhas.map((l) => [l.sku, l.img, l.loc_bling]), [['P2', null, ''], ['P3', null, 'PRATELEIRA 9']], 'o local do Bling pro que ficou sem posição');
  /* (06/12) os códigos do produto, pra tela contar cada peça bipada: os da peça e os da 📦 caixa à parte (o da caixa nunca conta
     como peça) */
  assert.deepStrictEqual(r.corpo.lista.linhas.map((l) => [l.sku, l.codigos.slice().sort(), l.caixa_codigos]), [['P2', ['7892222222222', '7892222222299'], ['17892222222226']], ['P3', [], []]]);
  r = await gi.pedir('GET', '/separar-lista?id=' + L1.id);
  assert.deepStrictEqual(r.corpo.lista.linhas.map((l) => [l.sku, l.img, l.codigos, l.caixa_codigos]), [['P1', 'https://img/p1.jpg', ['7891111111111'], []]], 'a foto do índice; o EAN dele');
  assert.deepStrictEqual((await gi.pedir('GET', '/separar-lista?id=nao-existe')).st, 404);
  /* (06/12) `leve=1`: só a lista (a etiqueta da posição bipada confere se alguém já separou dali) — sem a foto, o Bling, os códigos */
  r = await gi.pedir('GET', '/separar-lista?id=' + L1.id + '&leve=1');
  assert.deepStrictEqual([r.st, r.corpo.lista.linhas.map((l) => [l.sku, 'img' in l, 'loc_bling' in l, 'codigos' in l, l.pegar[0].resta])], [200, [['P1', false, false, false, 2]]]);
  { const ruim = empresa('ruim', { montarSeparacaoPorPedido: () => null });
    r = await ruim.pedir('POST', '/separar-criar', {});
    assert.deepStrictEqual([r.st, r.corpo.erro], [500, 'não consegui montar os pedidos da separação']); }

  /* 30/12 — o SKU trocado no Bling: a etiqueta com o código de antes é do mesmo produto, e a tela recebe os códigos que ele já teve */
  { const gt = empresa('troca'), est = GE.criar({ arquivo: path.join(tmp, 'troca', 'galpao-estoque.json') }); assert.ok(est.definir({ endereco: 'A-01-01-01', sku: 'Velho', qtd: 5, quem: 'x', produto: { id: 77 }, agora: agora() }).ok);
    gt.setPedidos([{ id: 9101, numero: '601', marketplace: 'ml', itens: [{ sku: 'Velho', ean: '', descricao: 'x', qtd: 2 }] }]); const lt = (await gt.pedir('POST', '/separar-criar', {})).corpo.lista; assert.ok(est.trocarSku({ id: 77, de: 'VELHO', para: 'Novo' }).ok);
    r = await gt.pedir('GET', '/separar-lista?id=' + lt.id); assert.deepStrictEqual(r.corpo.lista.linhas.map((l) => [l.sku, l.skus_antes]), [['Novo', ['VELHO']]]);
    for (const [i, lido] of ['velho', 'Novo'].entries()) { r = await gt.pedir('POST', '/separar-bipar', { id: lt.id, sku: i ? 'Velho' : 'Novo', endereco: 'A-01-01-01', lido, qtd: 1, envio: 'bip-troca-000' + i }); assert.strictEqual(r.st, 200, JSON.stringify(r.corpo)); }
    assert.strictEqual(gt.onde('Novo'), 'A-01-01-01:3'); }

  /* ═══ C — o bipe ═══ */
  const bip = (o, op) => gi.pedir('POST', '/separar-bipar', Object.assign({ id: L1.id, sku: 'P1', qtd: 1 }, o), op);
  r = await bip({ endereco: 'Z-99-99-99', lido: 'P1', envio: 'bip-rota-0001' });
  assert.deepStrictEqual([r.st, r.corpo.ok], [400, false], 'endereço inválido');
  r = await bip({ endereco: 'A-02-01-01', lido: 'P1', envio: 'bip-rota-0001' });
  assert.deepStrictEqual([r.st, /não está cadastrado/.test(r.corpo.erro)], [400, true], 'posição fora do cadastro');
  r = await bip({ endereco: 'A-01-01-01', lido: '7899999999999', envio: 'bip-rota-0001' });
  assert.deepStrictEqual([r.st, r.corpo.lido_errado, gi.onde('P1')], [400, true, 'A-01-01-01:2 A-01-01-02:9'], 'o produto errado: nada sai');
  r = await bip({ endereco: 'A-01-01-01', lido: '', envio: 'bip-rota-0001' });
  assert.deepStrictEqual([r.st, r.corpo.erro], [400, 'bipe o produto (o código de barras dele ou o SKU)']);
  r = await bip({ endereco: 'A-01-01-01', sku: 'P9', lido: 'P9', envio: 'bip-rota-0001' });
  assert.deepStrictEqual([r.st, r.corpo.erro], [400, 'esse produto não está nesta lista']);
  r = await bip({ id: 'nao-existe', endereco: 'A-01-01-01', lido: 'P1', envio: 'bip-rota-0001' });
  assert.strictEqual(r.st, 404);
  /* o EAN do pedido; a etiqueta da posição lida em minúscula vira o código do cadastro */
  r = await bip({ endereco: 'a-01-01-01', lido: '7891111111111', envio: 'bip-rota-0001' });
  assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.separado, gi.onde('P1'), 'referencia' in r.corpo, r.corpo.bling, r.corpo.lista.a_pegar], [200, true, 1, 'A-01-01-01:1 A-01-01-02:9', false, null, 2], 'tirou 1 (o EAN do pedido)');
  assert.deepStrictEqual(gi.chamadas.depois.map((o) => [o.sku, o.quem, o.esvaziou, !!(o.referencia && o.referencia.id)]), [['P1', 'ana', false, true]], 'a foto da contagem; a posição não esvaziou: sem a localização');
  { const ls = (await gi.pedir('GET', '/separar-listas')).corpo.listas;
    assert.deepStrictEqual(ls.map((l) => [l.id, l.pegou, l.a_pegar]), [[L2.id, 0, 1], [L1.id, 1, 2]], '(06/12) o andamento: as peças pegas de cada lista (e as que faltam)'); }
  /* a repetição: o de antes, sem tirar de novo nem chamar o depois */
  r = await bip({ endereco: 'A-01-01-01', lido: '7891111111111', envio: 'bip-rota-0001' });
  assert.deepStrictEqual([r.st, r.corpo.repetido, gi.onde('P1'), gi.chamadas.depois.length], [200, true, 'A-01-01-01:1 A-01-01-02:9', 1]);
  /* o SKU (sem diferença de caixa) e a posição esvaziou: a localização sobe */
  r = await bip({ endereco: 'A-01-01-01', lido: ' p1 ', envio: 'bip-rota-0002' });
  assert.deepStrictEqual([r.st, gi.onde('P1'), r.corpo.bling, gi.chamadas.depois[1].esvaziou], [200, 'A-01-01-02:9', { ok: true, localizacao: 'x' }, true], 'esvaziou: a localização no Bling');
  /* a posição com outra pessoa: recusado até confirmar; confirmado, tira, e quem estava lá fica sabendo */
  Pres._zerar();
  assert.strictEqual(Pres.estou({ codigo: 'A-01-01-02', quem: 'lucas', empresa: 'gira', agora: relogio }).dono, true);
  r = await bip({ endereco: 'A-01-01-02', lido: 'P1', envio: 'bip-rota-0003' });
  assert.deepStrictEqual([r.st, r.corpo.ocupada, gi.onde('P1')], [409, [{ codigo: 'A-01-01-02', quem: 'lucas', empresa: 'gira' }], 'A-01-01-02:9'], 'com o Lucas: nada sai');
  r = await bip({ endereco: 'A-01-01-02', lido: 'P1', envio: 'bip-rota-0003', tirar: [{ codigo: 'A-01-01-02', quem: 'Lucas', empresa: 'outra' }] });
  assert.strictEqual(r.st, 409, 'o Lucas de OUTRA empresa não é ele');
  r = await bip({ endereco: 'A-01-01-02', lido: 'P1', qtd: 99, envio: 'bip-rota-0003', tirar: [{ codigo: 'a-01-01-02', quem: 'Lucas', empresa: 'gira' }] });
  { const lu = Pres.estou({ codigo: 'A-01-01-02', quem: 'lucas', empresa: 'gira', agora: relogio });
    assert.deepStrictEqual([r.st, lu.dono, lu.tirado_por], [400, true, null], 'confirmou, mas o bipe foi recusado: ninguém é tirado'); }
  r = await bip({ endereco: 'A-01-01-02', lido: 'P1', envio: 'bip-rota-0003', tirar: [{ codigo: 'a-01-01-02', quem: 'Lucas', empresa: 'gira' }] });
  assert.deepStrictEqual([r.st, gi.onde('P1'), r.corpo.lista.estado], [200, 'A-01-01-02:8', 'concluida'], 'confirmado: tirou, e a lista fechou');
  assert.deepStrictEqual(Pres.estou({ codigo: 'A-01-01-02', quem: 'lucas', empresa: 'gira', agora: relogio }).tirado_por, 'ana', 'o Lucas fica sabendo que foi tirado');
  Pres._zerar();
  r = await bip({ endereco: 'A-01-01-02', lido: 'P1', envio: 'bip-rota-0004' });
  assert.deepStrictEqual([r.st, r.corpo.erro], [409, 'essa lista já foi concluída']);
  /* quem mais está na posição fica sabendo que o número mudou */
  Pres.estou({ codigo: 'A-01-02-01', quem: 'ana', empresa: 'gira', agora: relogio });
  Pres.estou({ codigo: 'A-01-02-01', quem: 'beto', empresa: 'gira', agora: relogio });
  r = await gi.pedir('POST', '/separar-bipar', { id: L2.id, endereco: 'A-01-02-01', sku: 'P2', lido: '7892222222299', qtd: 1, envio: 'bip-rota-0005' });
  assert.deepStrictEqual([r.st, gi.onde('P2')], [200, 'A-01-02-01:3'], 'um EAN do índice');
  assert.strictEqual(Pres.estou({ codigo: 'A-01-02-01', quem: 'beto', empresa: 'gira', agora: relogio }).mudou_por, 'ana');
  Pres._zerar();
  /* o depois que estoura: a peça saiu — a resposta diz que o Bling falhou, sem derrubar o bipe */
  gi.contar('A-01-01-01', 'EXPLODE', 1);
  gi.setPedidos([{ id: 9003, numero: '503', marketplace: 'ml', itens: [{ sku: 'EXPLODE', ean: '7895555555555', qtd: 1 }] }]);
  const L3 = (await gi.pedir('POST', '/separar-criar', {})).corpo.lista;
  r = await gi.pedir('POST', '/separar-bipar', { id: L3.id, endereco: 'A-01-01-01', sku: 'EXPLODE', lido: '7895555555555', qtd: 1, envio: 'bip-rota-0006' });
  assert.deepStrictEqual([r.st, r.corpo.ok, r.corpo.bling, gi.onde('EXPLODE')], [200, true, { ok: false, erro: 'o Bling caiu' }, ''], 'o EAN que só o pedido tem (fora do índice) também confirma');
  /* a área de defeito depois da lista: recusado (409) */
  gi.contar('A-01-02-02', 'P4', 3);
  gi.setPedidos([{ id: 9004, numero: '504', marketplace: 'ml', itens: [{ sku: 'P4', qtd: 1 }] }]);
  const L4 = (await gi.pedir('POST', '/separar-criar', {})).corpo.lista;
  defeitos.add('A-01-02-02');
  r = await gi.pedir('POST', '/separar-bipar', { id: L4.id, endereco: 'A-01-02-02', sku: 'P4', lido: 'P4', qtd: 1, envio: 'bip-rota-0007' });
  assert.deepStrictEqual([r.st, r.corpo.defeito, 'st' in r.corpo, gi.onde('P4')], [409, true, false, 'A-01-02-02:3']);
  defeitos.delete('A-01-02-02');

  /* ═══ D — não tem aqui, cancelar, encerrar ═══ */
  r = await gi.pedir('POST', '/separar-nao-tem', { id: L4.id, endereco: 'Z-99', sku: 'P4' });
  assert.strictEqual(r.st, 400);
  r = await gi.pedir('POST', '/separar-nao-tem', { id: L4.id, endereco: 'a-01-02-02', sku: 'P4' });
  /* (07/12) o fora do WMS agora se conta na posição: a lista continua aberta, esperando ele */
  assert.deepStrictEqual([r.st, r.corpo.recontar, r.corpo.sem_posicao, r.corpo.lista.estado, r.corpo.lista.a_contar], [200, 'A-01-02-02', 1, 'aberta', 1], 'não tem aqui: nenhuma outra posição — sem posição');
  r = await gi.pedir('POST', '/separar-cancelar', { id: L4.id });
  assert.deepStrictEqual([r.st, r.corpo.lista.estado], [200, 'cancelada'], 'nada pego: cancela');
  r = await gi.pedir('POST', '/separar-cancelar', { id: L4.id });
  assert.deepStrictEqual([r.st, r.corpo.erro], [409, 'essa lista já foi cancelada']);
  gi.setPedidos([{ id: 9005, numero: '505', marketplace: 'ml', itens: [{ sku: 'P2', qtd: 1 }] }, { id: 9006, numero: '506', marketplace: 'magalu', itens: [{ sku: 'P2', qtd: 1 }] }]);
  const L5 = (await gi.pedir('POST', '/separar-criar', { mkt: 'ml' })).corpo.lista;
  r = await gi.pedir('POST', '/separar-cancelar', { id: L5.id }, { quem: 'beto' });
  assert.deepStrictEqual([r.st, r.corpo.lista.estado, r.corpo.lista.fechada_por], [200, 'cancelada', 'beto']);
  r = await gi.pedir('POST', '/separar-criar', { mkt: 'ml' });
  assert.deepStrictEqual([r.st, r.corpo.lista.pedidos.map((p) => p.id)], [200, ['9005']], 'cancelada: o pedido volta a poder entrar');
  r = await gi.pedir('POST', '/separar-encerrar', { id: r.corpo.lista.id });
  assert.deepStrictEqual([r.st, r.corpo.lista.encerrada], [200, true]);
  /* (06/12) o que faltou da encerrada volta na próxima do MESMO marketplace, com o pedido dela que ainda está na fila */
  { const LE = r.corpo.lista;
    r = await gi.pedir('POST', '/separar-criar', { mkt: 'magalu' });
    assert.deepStrictEqual([r.st, r.corpo.lista.pedidos.map((p) => p.id), r.corpo.lista.sobras], [200, ['9006'], undefined], 'outro marketplace: só o dele');
    r = await gi.pedir('POST', '/separar-criar', { mkt: 'ml' });
    const LN = r.corpo.lista;
    assert.deepStrictEqual([r.st, LN.pedidos.map((p) => [p.id, p.de]), LN.linhas.map((l) => l.sku + ':' + l.qtd), LN.sobras.map((x) => x.id)], [200, [['9005', LE.id]], ['P2:1'], [LE.id]], 'o que faltou da encerrada (o 9005 ainda está na fila)');
    r = await gi.pedir('GET', '/separar-listas');
    const lv = (id) => r.corpo.listas.find((x) => x.id === id);
    assert.deepStrictEqual([lv(LE.id).sobra_levada, lv(LN.id).sobras, lv(LN.id).sobra_levada], [LN.id, 1, null], 'a encerrada diz pra onde foi o resto; a nova, de quantas veio'); }

  /* ═══ E — cada empresa com as listas e a contagem dela ═══ */
  const go = empresa('good');
  r = await go.pedir('GET', '/separar-listas');
  assert.deepStrictEqual(r.corpo, { ok: true, listas: [] }, 'a GOOD não vê as listas da Girassol');
  go.setPedidos([{ id: 9001, numero: '501', marketplace: 'ml', itens: [{ sku: 'P1', qtd: 1 }] }]);
  r = await go.pedir('POST', '/separar-criar', {});
  assert.deepStrictEqual([r.st, r.corpo.lista.linhas[0].pegar, r.corpo.lista.linhas[0].sem_posicao], [200, [], 1], 'o P1 contado na Girassol não é da GOOD');

  /* ═══ F — a peça de verdade da Localização: depoisDaSeparacao ═══ */
  { const R = require('../lib/checkout/rotas-galpao-local');
    const dir = path.join(tmp, 'loc'), loc = [];
    const h = R.criar({ prefixo: '/loc', json, readBody: async (q) => q.corpo, validarSessao: () => ({ nome: 'ana' }), marca: { nome: 'x' }, readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } },
      CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'), agora, empresaId: 'loc',
      salvarLocalizacao: async (sku, l, quem) => { loc.push([sku, l, quem]); return { ok: true }; }, envDeposito: 'TESTE_SEPARACAO_SEM_DEPOSITO', ehDefeito: () => false });
    assert.strictEqual(typeof h.depoisDaSeparacao, 'function');
    const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
    assert.ok(est.definir({ endereco: 'A-01-01-01', sku: 'Q1', qtd: 3, quem: 'x', agora: agora() }).ok && est.definir({ endereco: 'A-01-01-02', sku: 'Q1', qtd: 1, quem: 'x', agora: agora() }).ok);
    let s = est.separar({ endereco: 'A-01-01-01', sku: 'Q1', qtd: 1, quem: 'ana', agora: agora() });
    const refPendente = () => JSON.parse(fs.readFileSync(path.join(dir, 'galpao-estoque.json'), 'utf8')).itens['A-01-01-01'].Q1.ref;
    assert.strictEqual(refPendente().pendente, true, 'a contagem nova espera a foto');
    r = await h.depoisDaSeparacao({ sku: 'Q1', quem: 'ana', referencia: s.referencia, esvaziou: !s.item });
    assert.deepStrictEqual([r, loc, refPendente().pendente, /depósito desta empresa não configurado/.test(refPendente().erro)], [null, [], undefined, true], 'não esvaziou: só a foto (aqui, sem o depósito: a foto diz o porquê)');
    s = est.separar({ endereco: 'A-01-01-02', sku: 'Q1', qtd: 1, quem: 'ana', agora: agora() });
    r = await h.depoisDaSeparacao({ sku: 'Q1', quem: 'ana', referencia: s.referencia, esvaziou: !s.item });
    assert.deepStrictEqual([r, loc], [{ ok: true, localizacao: 'A-01-01-01' }, [['Q1', 'A-01-01-01', 'ana']]], 'esvaziou: a localização no Bling com as posições que sobraram'); }

  /* ═══ G — a operação monta a peça e passa por ela ═══ */
  { const OP = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
    assert.ok(/require\('\.\/rotas-galpao-separacao'\)\.criar\(\{[\s\S]*?depoisDaSeparacao: \(o\) => _rotasGalpaoLocal\.depoisDaSeparacao\(o\)[\s\S]*?\}\);/.test(OP), 'a operação liga a separação com a foto e a localização da Localização');
    assert.ok(OP.includes('contarNaPosicao: (quem, corpo, posse) => _rotasGalpaoLocal.contarNaPosicao(quem, corpo, posse),'), '(07/12) a contagem do fora do WMS é a da Localização');
    assert.ok(OP.indexOf('if (await _rotasGalpaoSeparacao(req, res, urlObj, method)) return true;') > OP.indexOf('if (await _rotasGalpaoLocal(req, res, urlObj, method)) return true;'), 'a separação entra no despacho da operação'); }
  /* a separação de hoje entrega o id de cada pedido (é por ele que a lista guarda o pedido) */
  { const S = require('../lib/checkout/separacao');
    const d = path.join(tmp, 'sep-hoje'); fs.mkdirSync(path.join(d, '777'), { recursive: true });
    fs.writeFileSync(path.join(d, '777', 'pedido.json'), JSON.stringify({ numero: 12, marketplace: 'ml', itens: [{ sku: 'P1', qtd: 1 }] }));
    const rj = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return def; } };
    const s2 = S.criarSeparacao({ CACHE_DIR: d, CONFERIDOS_FILE: path.join(d, 'conf.json'), readJson: rj, manifest: () => ({ 777: { tem_etiqueta: true } }), locCache: () => ({}) });
    assert.deepStrictEqual(s2.montarSeparacaoPorPedido(null).pedidos.map((p) => [p.id, p.numero]), [['777', 12]]);
    /* (06/12) o filtro 'flex' (o dono: "seria legal tb ter o filtro de flex … so pegar ja o q o checkout offline ja reconhece"): pela
       marca `flex` do manifesto — a do ⚡ FLEX do checkout —, de qualquer marketplace; os de marketplace contam como sempre */
    const ped = (id, numero, mkt) => { fs.mkdirSync(path.join(d, id), { recursive: true }); fs.writeFileSync(path.join(d, id, 'pedido.json'), JSON.stringify({ numero, marketplace: mkt, itens: [{ sku: 'P' + numero, qtd: 1 }] })); };
    ped('801', 21, 'shopee'); ped('802', 22, 'ml'); ped('803', 23, 'ml'); ped('804', 24, ''); ped('805', 25, 'ml');
    fs.writeFileSync(path.join(d, 'conf.json'), JSON.stringify({ 805: true }));
    const man = { 777: { tem_etiqueta: true }, 801: { tem_etiqueta: true, flex: true }, 802: { tem_etiqueta: true, flex: true }, 803: { tem_etiqueta: true, flex: false },
      804: { tem_etiqueta: true }, 805: { tem_etiqueta: true, flex: true }, 806: { tem_etiqueta: false, flex: true } };
    const s3 = S.criarSeparacao({ CACHE_DIR: d, CONFERIDOS_FILE: path.join(d, 'conf.json'), readJson: rj, manifest: () => man, locCache: () => ({}) });
    let r = s3.montarSeparacaoPorPedido('flex');
    assert.deepStrictEqual([r.pedidos.map((p) => [p.numero, p.marketplace, p.flex]), r.total_pedidos, r.total_flex, r.counts, r.mkt],
      [[[21, 'shopee', true], [22, 'ml', true]], 2, 2, { ml: 3, shopee: 1, outro: 1 }, 'flex'], 'só os FLEX (fora o conferido e o sem etiqueta), de qualquer marketplace');
    r = s3.montarSeparacaoPorPedido(null);
    assert.deepStrictEqual([r.pedidos.map((p) => [p.numero, p.flex]), r.total_flex], [[[12, false], [21, true], [22, true], [23, false], [24, false]], 2], 'todos, cada um dizendo se é FLEX');
    r = s3.montarSeparacaoPorPedido('ml');
    assert.deepStrictEqual([r.pedidos.map((p) => p.numero), r.total_flex], [[12, 22, 23], 2], 'o marketplace, FLEX ou não; o total de FLEX de hoje');
    r = s3.montarSeparacaoPorPedido('outro');
    assert.deepStrictEqual(r.pedidos.map((p) => p.numero), [24], 'o sem loja'); }

  /* ═══ H — 06/12: a 📋 Lista de Separação do painel, com o WMS, SÓ CONSULTA (o dono: "fica só visual pra facilitar. Pra
     realmente usar no sistema, tem que passar pelos bipes"): as posições de cada produto na contagem desta empresa, fora a área
     de defeito; nada reservado nem tirado ═══ */
  { const hp = empresa('posi'), dirP = path.join(tmp, 'posi');
    hp.contar('A-01-01-01', 'Q1', 2); hp.contar('A-01-01-02', 'q1', 9); hp.contar('A-01-02-01', 'Q2', 4); hp.contar('A-01-02-02', 'Q3', 6);
    defeitos.add('A-01-02-02');   /* (o Q3 só na área de defeito) */
    const antes = fs.readFileSync(path.join(dirP, 'galpao-estoque.json'), 'utf8');
    let x = await hp.pedir('POST', '/separar-posicoes', { skus: ['Q1', 'q2', 'Q3', 'NADA', 'Q1', '', 5, null] });
    assert.deepStrictEqual([x.st, x.corpo], [200, { ok: true, posicoes: { Q1: [{ endereco: 'A-01-01-01', qtd: 2 }, { endereco: 'A-01-01-02', qtd: 9 }], q2: [{ endereco: 'A-01-02-01', qtd: 4 }], Q3: [], NADA: [] } }],
      'cada SKU como veio (sem diferença de caixa na conta), com a quantidade; fora a área de defeito; sem posição: []; o repetido e o que não é SKU, fora');
    assert.strictEqual(fs.readFileSync(path.join(dirP, 'galpao-estoque.json'), 'utf8'), antes, 'só leitura');
    assert.ok(!fs.existsSync(path.join(dirP, 'galpao-separacao.json')), 'nada reservado (nenhuma lista)');
    for (const c of [{}, { skus: 'Q1' }, { skus: Array(2001).fill('Q1') }]) {
      x = await hp.pedir('POST', '/separar-posicoes', c);
      assert.deepStrictEqual([x.st, x.corpo], [400, { ok: false, erro: 'skus: a lista dos produtos (até 2000)' }], JSON.stringify(c).slice(0, 40));
    }
    x = await hp.pedir('POST', '/separar-posicoes', { skus: ['Q1'] }, { semSessao: true });
    assert.strictEqual(x.st, 401);
    x = await hp.pedir('GET', '/separar-posicoes');
    assert.strictEqual(x.st, 404, 'só POST');
    /* a planta que não lê: diz (nunca mostra posição de defeito como boa); a contagem que não lê: diz */
    const hr = empresa('posi2', { ehDefeito: () => { throw new Error('planta ilegível'); } });
    hr.contar('A-01-01-01', 'Q1', 2);
    x = await hr.pedir('POST', '/separar-posicoes', { skus: ['Q1'] });
    assert.deepStrictEqual([x.st, x.corpo.planta, /a planta do galpão não pôde ser lida/.test(x.corpo.erro)], [409, true, true]);
    x = await hr.pedir('POST', '/separar-posicoes', { skus: ['NADA'] });
    assert.deepStrictEqual(x.corpo, { ok: true, posicoes: { NADA: [] } }, 'sem posição, nem precisa da planta');
    fs.writeFileSync(path.join(tmp, 'posi2', 'galpao-estoque.json'), '{quebrado');
    x = await hr.pedir('POST', '/separar-posicoes', { skus: ['Q1'] });
    assert.deepStrictEqual([x.st, x.corpo], [500, { ok: false, erro: 'não consegui ler a contagem do galpão' }]);
    /* (Codex #1148) a planta mudada pelo painel que NÃO LÊ volta à do código — e o ehDefeito dela diz "não é defeito", calado:
       a posição que o admin marcou de defeito sairia como boa. Com o erro da planta, a consulta, criar a lista, tirar a peça e o
       "não tem aqui" ficam parados (409, planta), sem mexer em nada; ver as listas continua */
    const hq = empresa('posi3', { erroDaPlanta: () => 'o arquivo dos ajustes da planta está ilegível' });
    hq.contar('A-01-01-01', 'Q1', 2);
    hq.setPedidos([{ id: '7001', numero: '1', marketplace: 'ml', itens: [{ sku: 'Q1', qtd: 1 }] }]);
    for (const [rota, corpo] of [['/separar-posicoes', { skus: ['Q1'] }], ['/separar-criar', {}], ['/separar-bipar', { id: 'x', endereco: 'A-01-01-01', sku: 'Q1', lido: 'Q1', qtd: 1, envio: 'e1' }], ['/separar-nao-tem', { id: 'x', endereco: 'A-01-01-01', sku: 'Q1' }]]) {
      x = await hq.pedir('POST', rota, corpo);
      assert.deepStrictEqual([x.st, x.corpo.planta, x.corpo.erro], [409, true, 'a planta do galpão não pôde ser lida (o arquivo dos ajustes da planta está ilegível) — sem saber o que é área de defeito, a separação fica parada; chame o suporte'], rota);
    }
    assert.deepStrictEqual([hq.chamadas.montar.length, fs.existsSync(path.join(tmp, 'posi3', 'galpao-separacao.json')), hq.onde('Q1')], [0, false, 'A-01-01-01:2'], 'nada criado nem tirado');
    x = await hq.pedir('GET', '/separar-listas');
    assert.deepStrictEqual([x.st, x.corpo.listas], [200, []], 'ver as listas continua');
    /* a peça de produção (sem os dublês): o arquivo dos ajustes da planta quebrado — o ehDefeito volta à planta do código e diz
       "não é", e a consulta para mesmo assim (Codex #1148: o dublê que erra não exercitava isto) */
    { const PL = require('../lib/galpao-planta'), arq0 = process.env.GALPAO_PLANTA_FILE, ruim = path.join(tmp, 'planta-ruim.json');
      const hz = empresa('posi4', { ehDefeito: undefined, erroDaPlanta: undefined });
      hz.contar('A-01-01-01', 'Q1', 2);
      fs.writeFileSync(ruim, '{ isto não é json');
      process.env.GALPAO_PLANTA_FILE = ruim; PL.recarregar();
      try {
        assert.strictEqual(PL.ehDefeito('A-01-01-01'), false, '(o caso do Codex: a planta do código responde "não é", sem errar)');
        x = await hz.pedir('POST', '/separar-posicoes', { skus: ['Q1'] });
        assert.ok(x.st === 409 && x.corpo.planta === true && /^a planta do galpão não pôde ser lida \(a planta mudada pelo painel está ilegível \(.+\)\) — sem saber o que é área de defeito, a separação fica parada; chame o suporte$/.test(x.corpo.erro), JSON.stringify(x.corpo));
      } finally { if (arq0 === undefined) delete process.env.GALPAO_PLANTA_FILE; else process.env.GALPAO_PLANTA_FILE = arq0; PL.recarregar(); } }
    /* (Codex #1148) a contagem é lida UMA vez por consulta, por mais SKUs que venham */
    { let leituras = 0;
      const lerOrig = fs.readFileSync;
      fs.readFileSync = function (f) { if (String(f).endsWith(path.join('posi', 'galpao-estoque.json'))) leituras++; return lerOrig.apply(this, arguments); };
      try { x = await hp.pedir('POST', '/separar-posicoes', { skus: Array.from({ length: 300 }, (_, i) => 'S' + i).concat(['Q1', 'Q2']) }); }
      finally { fs.readFileSync = lerOrig; }
      assert.deepStrictEqual([x.st, x.corpo.posicoes.Q1.length, x.corpo.posicoes.S7, leituras], [200, 2, [], 1], 'uma leitura pra 302 SKUs'); } }

  /* ═══ P — (06/12, passo 9) A LISTA DIVIDIDA ═══ */
  { const hp = empresa('partes');
    const def0 = new Set(defeitos); defeitos.clear();   /* (as áreas de defeito dos testes de cima: aqui, nenhuma) */
    for (const [end, sku] of [['A-01-01-01', 'D1'], ['A-01-01-02', 'D2'], ['A-01-02-01', 'D3'], ['A-01-02-02', 'D4']]) hp.contar(end, sku, 5);
    hp.setPedidos([{ id: 951, numero: 'N951', marketplace: 'ml', itens: [{ sku: 'D1', qtd: 1 }, { sku: 'D2', qtd: 1 }, { sku: 'D3', qtd: 1 }, { sku: 'D4', qtd: 1 }] }]);
    let x = await hp.pedir('POST', '/separar-criar', { partes: 4 });
    assert.deepStrictEqual([x.st, x.corpo.erro], [400, 'dividir em 1, 2 ou 3 partes']);
    x = await hp.pedir('POST', '/separar-criar', { partes: 2 });
    const LP = x.corpo.lista;
    assert.deepStrictEqual([x.st, LP.partes.map((p) => [p.n, p.de, p.ate, p.a_pegar])], [200, [[1, 'A-01-01-01', 'A-01-01-02', 2], [2, 'A-01-02-01', 'A-01-02-02', 2]]]);
    x = await hp.pedir('POST', '/separar-parte', { id: LP.id, parte: 2 }, { quem: 'beto' });
    assert.deepStrictEqual([x.st, x.corpo.lista.partes[1].quem], [200, 'beto'], 'quem pegou: a sessão');
    /* (06/12) a parte com outra pessoa: 409 com quem está; `forcar` (confirmou) pega — só o `true` */
    x = await hp.pedir('POST', '/separar-parte', { id: LP.id, parte: 2 }, { quem: 'carla' });
    assert.deepStrictEqual([x.st, x.corpo.com, x.corpo.erro], [409, 'beto', 'a parte 2 está com beto']);
    x = await hp.pedir('POST', '/separar-parte', { id: LP.id, parte: 2, forcar: 'sim' }, { quem: 'carla' });
    assert.strictEqual(x.st, 409, 'o forcar que não é true: não');
    x = await hp.pedir('POST', '/separar-parte', { id: LP.id, parte: 2, forcar: true }, { quem: 'carla' });
    assert.deepStrictEqual([x.st, x.corpo.lista.partes[1].quem], [200, 'carla']);
    x = await hp.pedir('POST', '/separar-parte', { id: LP.id, parte: 2, forcar: true }, { quem: 'beto' });
    x = await hp.pedir('POST', '/separar-parte', { id: LP.id, parte: 5 });
    assert.deepStrictEqual([x.st, x.corpo.erro], [400, 'essa lista não tem a parte 5']);
    x = await hp.pedir('GET', '/separar-listas');
    assert.deepStrictEqual(x.corpo.listas[0].partes, [{ n: 1, quem: null, a_pegar: 2, a_contar: 0 }, { n: 2, quem: 'beto', a_pegar: 2, a_contar: 0 }], 'no resumo das listas: as partes, quem e o que falta (07/12: e o fora do WMS pra contar)');
    x = await hp.pedir('POST', '/separar-parte', { id: LP.id, parte: 1 }, { semSessao: true });
    assert.strictEqual(x.st, 401);
    for (const d of def0) defeitos.add(d); }

  /* ═══ X — (06/12, b3 2ª parte) FECHAR A 📦 CAIXA ABERTA ═══ */
  { Pres._zerar();
    const fora = new Set(['A-02-01-01']);
    const hx = empresa('caixa', { posicaoNaPlanta: (c) => (fora.has(c) ? { existe: false, erro: c + ' não existe mais na planta', certo: 'A-01-02-02' } : { existe: true }) });
    const est = GE.criar({ arquivo: path.join(tmp, 'caixa', 'galpao-estoque.json') });
    assert.ok(est.definir({ endereco: 'A-01-01-02', sku: 'CX1', qtd: 30, master: true, por_caixa: 10, quem: 'conta', agora: agora() }).ok);
    hx.setPedidos([{ id: 901, numero: 'N901', marketplace: 'ml', itens: [{ sku: 'CX1', qtd: 3 }] }]);
    let x = await hx.pedir('POST', '/separar-criar', {});
    const L = x.corpo.lista;
    x = await hx.pedir('POST', '/separar-bipar', { id: L.id, endereco: 'A-01-01-02', sku: 'CX1', lido: 'CX1', qtd: 3, envio: 'bip-cx1-0001' });
    assert.deepStrictEqual([x.st, x.corpo.lista.estado, x.corpo.lista.caixas_abertas, hx.onde('CX1')], [200, 'aberta', 1, 'A-01-01-02:27']);
    const caixa = (corpo, o) => hx.pedir('POST', '/separar-caixa', Object.assign({ id: L.id, endereco: 'A-01-01-02', sku: 'CX1', tinha: 10 }, corpo), o);
    /* a etiqueta das soltas: não cadastrada, de defeito, fora da planta, com outra pessoa contando — nada muda */
    x = await caixa({ para: 'B-09-09-09' });
    assert.deepStrictEqual([x.st, x.corpo.erro], [400, 'B-09-09-09 não está cadastrado']);
    defeitos.add('A-01-02-01');
    x = await caixa({ para: 'A-01-02-01' });
    defeitos.delete('A-01-02-01');
    assert.deepStrictEqual([x.st, x.corpo.defeito, x.corpo.erro], [400, true, 'A-01-02-01 é área de defeito — as que sobraram da caixa vão pra uma posição do estoque bom']);
    fora.add('A-01-02-01');
    x = await caixa({ para: 'A-01-02-01' });
    fora.delete('A-01-02-01');
    assert.deepStrictEqual([x.st, x.corpo.fora, x.corpo.erro], [400, true, 'A-01-02-01 não existe mais na planta (a etiqueta do A-01-02-01 saiu de uso: use a A-01-02-02)']);
    Pres.estou({ codigo: 'A-01-02-01', quem: 'beto', empresa: 'caixa', agora: relogio });
    x = await caixa({ para: 'A-01-02-01' });
    assert.deepStrictEqual([x.st, x.corpo.erro], [409, 'A-01-02-01 está com beto (contando) — espere ele terminar, ou leve as soltas pra outra posição (nada mudou)']);
    Pres._zerar();
    Pres.estou({ codigo: 'A-01-01-02', quem: 'beto', empresa: 'caixa', agora: relogio });
    x = await caixa({ para: 'A-01-02-01' });
    assert.deepStrictEqual([x.st, x.corpo.erro], [409, 'A-01-01-02 está com beto (contando) — espere ele terminar (nada mudou)']);
    Pres._zerar();
    x = await caixa({ para: 'A-01-02-01' }, { semSessao: true });
    assert.deepStrictEqual([x.st, hx.onde('CX1'), hx.chamadas.depois.length], [401, 'A-01-01-02:27', 1], 'nada mudou (o 1 depois é o do bipe)');
    /* fecha: as 7 nas soltas, a master com 2 caixas; as posições mudaram → a localização no Bling */
    x = await caixa({ para: 'A-01-02-01', envio: 'cx-rota-0001' });
    assert.deepStrictEqual([x.st, x.corpo.fechadas, x.corpo.sobra, x.corpo.para, x.corpo.lista.estado, x.corpo.bling, hx.onde('CX1'), hx.chamadas.depois.slice(1).map((o) => [o.sku, o.esvaziou, o.referencia])],
      [200, 2, 7, 'A-01-02-01', 'concluida', { ok: true, localizacao: 'x' }, 'A-01-01-02:20 A-01-02-01:7', [['CX1', true, null]]]);
    /* a repetição: o de antes, sem mexer nem subir de novo */
    x = await caixa({ para: 'A-01-02-01', envio: 'cx-rota-0001' });
    assert.deepStrictEqual([x.st, x.corpo.repetido, hx.onde('CX1'), hx.chamadas.depois.length], [200, true, 'A-01-01-02:20 A-01-02-01:7', 2]);
    /* sem sobra, com caixas fechadas ainda: as posições não mudaram → sem subir a localização */
    assert.ok(est.definir({ endereco: 'A-01-01-02', sku: 'CX1', qtd: 30, master: true, por_caixa: 10, quem: 'conta', agora: agora() }).ok);
    assert.ok(est.definir({ endereco: 'A-01-02-01', sku: 'CX1', qtd: 0, quem: 'conta', agora: agora() }).ok);
    hx.setPedidos([{ id: 902, numero: 'N902', marketplace: 'ml', itens: [{ sku: 'CX1', qtd: 6 }] }]);
    const L2 = (await hx.pedir('POST', '/separar-criar', {})).corpo.lista;
    assert.deepStrictEqual(L2.linhas[0].pegar.map((p) => p.endereco + ':' + p.qtd), ['A-01-01-02:6'], '(6 de uma caixa aberta)');
    await hx.pedir('POST', '/separar-bipar', { id: L2.id, endereco: 'A-01-01-02', sku: 'CX1', lido: 'CX1', qtd: 6, envio: 'bip-cx1-0003' });
    const antes = hx.chamadas.depois.length;
    x = await hx.pedir('POST', '/separar-caixa', { id: L2.id, endereco: 'A-01-01-02', sku: 'CX1', tinha: 6 });
    assert.deepStrictEqual([x.st, x.corpo.sobra, x.corpo.fechadas, x.corpo.bling, hx.onde('CX1'), hx.chamadas.depois.length], [200, 0, 2, null, 'A-01-01-02:20', antes]);
    /* a planta que não lê: parado */
    const hy = empresa('caixa2', { erroDaPlanta: () => 'ilegível' });
    x = await hy.pedir('POST', '/separar-caixa', { id: 'x', endereco: 'A-01-01-02', sku: 'CX1', tinha: 10, para: 'A-01-02-01' });
    assert.deepStrictEqual([x.st, x.corpo.planta], [409, true]); }

  /* ═══ K — (07/12) O FORA DO WMS CONTADO NA POSIÇÃO (/separar-contar). O dono: "Se tiver sem WMS, manda o funcionário informar e só
     depois libera … primeiro ele conta tudo, e só depois separa retirando as peças". A contagem é a da Localização de verdade
     (rotas-galpao-local › /localizacao-definir, pela `atender`, com a posse); a lista manda separar dali ═══ */
  { const RL = require('../lib/checkout/rotas-galpao-local');
    const dirK = path.join(tmp, 'kk'), subiu = [], contou = [];
    const L = RL.criar({ prefixo: '/kk', json, readBody: async (q) => q.corpo, validarSessao: () => ({ nome: 'ana' }), marca: { nome: 'x' }, readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } },
      CACHE_DIR: dirK, MANIFEST_FILE: path.join(dirK, 'man.json'), CONFERIDOS_FILE: path.join(dirK, 'conf.json'), agora, empresaId: 'kk', erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }),
      salvarLocalizacao: async (sku, l, quem) => { subiu.push([sku, l, quem]); return { ok: true }; }, envDeposito: 'TESTE_SEPARACAO_SEM_DEPOSITO', ehDefeito: (c) => defeitos.has(c) });
    let quebrar = null;   /* (a lista que não grava depois da contagem) */
    let foraDaPlanta = null;   /* (a posição que saiu da planta — o A-01-02-02 é área de defeito desde a seção H) */
    const kk = empresa('kk', { posicaoNaPlanta: (c) => (c === foraDaPlanta ? { existe: false, erro: c + ' saiu da planta' } : { existe: true }),
      contarNaPosicao: async (quem, corpo, posse) => { const r = await L.contarNaPosicao(quem, corpo, posse); contou.push({ quem, corpo, posse, r }); if (quebrar) quebrar(); return r; } });
    kk.contar('A-01-01-01', 'KA', 1);
    kk.setPedidos([{ id: 9801, numero: '801', marketplace: 'ml', itens: [{ sku: 'KA', ean: '7898888888888', descricao: 'Disco KA', qtd: 3 }, { sku: 'KM', descricao: 'Metro', qtd: 1.5 }] }]);
    let x = await kk.pedir('POST', '/separar-criar', {});
    const LK = x.corpo.lista;
    assert.deepStrictEqual([x.st, LK.a_pegar, LK.a_contar, LK.linhas.map((l) => l.sku + ':' + l.sem_posicao)], [200, 1, 2, ['KA:2', 'KM:1.5']]);
    x = await kk.pedir('GET', '/separar-listas');
    assert.deepStrictEqual([x.corpo.listas[0].a_pegar, x.corpo.listas[0].a_contar], [1, 2], 'no resumo das listas: o fora do WMS pra contar');
    const ct = (o, op) => kk.pedir('POST', '/separar-contar', Object.assign({ id: LK.id, sku: 'KA', codigo: 'A-01-01-02', qtd: 5, envio: 'cnt-kk-ka-0001' }, o), op);
    /* o que é recusado ANTES de contar: nada é contado */
    const recusas = [];
    for (const o of [{ codigo: 'Z-99' }, { codigo: 'A-02-01-01' }, { id: 'nao-existe' }, { sku: 'NADA' }, { sku: 'KM' }, { qtd: 0 }, { qtd: 'x' }, { qtd: 1.5 }, { qtd: '' }, { envio: '' }, { envio: 'curto' }, { envio: 12345678 }]) { x = await ct(o); recusas.push(x.st); }
    foraDaPlanta = 'A-01-02-01';
    try { x = await ct({ codigo: 'A-01-02-01' }); } finally { foraDaPlanta = null; }
    assert.deepStrictEqual([x.st, x.corpo.fora, x.corpo.erro, contou.length], [400, true, 'A-01-02-01 saiu da planta', 0], 'fora da planta: nada contado');
    defeitos.add('A-01-02-01');
    x = await ct({ codigo: 'A-01-02-01' });
    defeitos.delete('A-01-02-01');
    assert.deepStrictEqual([recusas, x.st, x.corpo.defeito, x.corpo.erro, contou.length, kk.onde('KA')],
      [[400, 400, 404, 400, 400, 400, 400, 400, 400, 400, 400, 400], 400, true, 'A-01-02-01 é área de defeito — conte KA onde está o estoque bom', 0, 'A-01-01-01:1'],
      'a etiqueta, a lista, o produto, o quebrado, fora da planta, a quantidade, o envio e a área de defeito: nada contado');
    x = await ct({ envio: undefined });
    assert.deepStrictEqual([x.st, x.corpo.erro, contou.length], [400, 'falta o código do envio — atualize a tela', 0], 'sem o código do envio: nada contado');
    x = await ct({ qtd: 0 });
    assert.strictEqual(x.corpo.erro, 'quantas peças de KA tem em A-01-01-02? (número inteiro, pelo menos 1 — não está aí: procure onde ele está)');
    /* a posição com outra pessoa contando no Mapeamento: pergunta (nada contado); confirmando, ela sai e a contagem vai */
    Pres._zerar();
    Pres.estou({ codigo: 'A-01-01-02', quem: 'lucas', empresa: 'kk', agora: relogio });
    x = await ct({});
    assert.deepStrictEqual([x.st, x.corpo.ocupada, contou.length], [409, [{ codigo: 'A-01-01-02', quem: 'lucas', empresa: 'kk' }], 0]);
    x = await ct({ qtd: '5', tirar: x.corpo.ocupada });
    assert.strictEqual(x.st, 200, JSON.stringify(x.corpo));
    assert.deepStrictEqual([x.corpo.contou, x.corpo.achou, x.corpo.sem_posicao, x.corpo.pegar, x.corpo.lista.a_pegar, x.corpo.lista.a_contar, kk.onde('KA')],
      [{ codigo: 'A-01-01-02', qtd: 5 }, 2, 0, [{ endereco: 'A-01-01-02', qtd: 2 }], 3, 0, 'A-01-01-01:1 A-01-01-02:5'], 'contou as 5; a lista manda separar 2 dali');
    assert.deepStrictEqual([contou.length, contou[0].quem, contou[0].corpo, contou[0].posse], [1, 'ana',
      { codigo: 'A-01-01-02', sku: 'KA', qtd: 5, envio: 'cnt-kk-ka-0001', produto: { nome: 'Disco KA', ean: '7898888888888', img: null } }, { codigos: ['A-01-01-02'], empresa: 'kk', quem: 'ana' }], 'a contagem da Localização, com a posse (e o envio)');
    assert.deepStrictEqual([Pres.estou({ codigo: 'A-01-01-02', quem: 'lucas', empresa: 'kk', agora: relogio }).tirado_por, x.corpo.bling && x.corpo.bling.ok, subiu.map((y) => y[0])], ['ana', true, ['KA']], 'o Lucas saiu; a localização no Bling subiu');
    Pres._zerar();   /* (o `estou` acima pôs o Lucas de volta na posição) */
    { const it = GE.criar({ arquivo: path.join(dirK, 'galpao-estoque.json') }).ondeEsta('KA').locais.find((l) => l.endereco === 'A-01-01-02');
      assert.deepStrictEqual([it.qtd, it.contado_por], [5, 'ana'], 'contado como no Mapeamento'); }
    /* nada mais fora do WMS: recusado antes de contar (a lista de agora vai junto) */
    x = await ct({ qtd: 4 });
    assert.deepStrictEqual([x.st, x.corpo.nada, x.corpo.lista.a_contar, contou.length], [409, true, 0, 1]);
    /* separa bipando, como o resto */
    x = await kk.pedir('POST', '/separar-bipar', { id: LK.id, endereco: 'A-01-01-02', sku: 'KA', lido: 'KA', qtd: 2, envio: 'bip-kk-00001' });
    assert.deepStrictEqual([x.st, kk.onde('KA')], [200, 'A-01-01-01:1 A-01-01-02:3'], JSON.stringify(x.corpo));
    /* a contagem que recusa: o motivo dela, e a lista não muda */
    { const kx = empresa('kx', { contarNaPosicao: async () => ({ st: 409, corpo: { ok: false, travado: true, erro: 'a aprovação está lançando esse produto agora' } }) });
      kx.setPedidos([{ id: 9802, numero: '802', marketplace: 'ml', itens: [{ sku: 'KB', qtd: 1 }] }]);
      const LX = (await kx.pedir('POST', '/separar-criar', {})).corpo.lista;
      x = await kx.pedir('POST', '/separar-contar', { id: LX.id, sku: 'KB', codigo: 'A-01-01-02', qtd: 1, envio: 'cnt-kx-kb-0001' });
      assert.deepStrictEqual([x.st, x.corpo.ok, x.corpo.travado, x.corpo.erro, (await kx.pedir('GET', '/separar-lista?id=' + LX.id)).corpo.lista.a_contar], [409, false, true, 'não contou: a aprovação está lançando esse produto agora', 1]);
      /* e a que não responde */
      const ky = empresa('ky', { contarNaPosicao: async () => { throw new Error('caiu'); } });
      ky.setPedidos([{ id: 9803, numero: '803', marketplace: 'ml', itens: [{ sku: 'KB', qtd: 1 }] }]);
      const LY = (await ky.pedir('POST', '/separar-criar', {})).corpo.lista;
      x = await ky.pedir('POST', '/separar-contar', { id: LY.id, sku: 'KB', codigo: 'A-01-01-02', qtd: 1, envio: 'cnt-ky-kb-0001' });
      assert.deepStrictEqual([x.st, x.corpo.erro], [500, 'não contou: a contagem não respondeu: caiu']); }
    /* contou e a lista não gravou: o erro diz que a contagem foi; de novo (o mesmo envio), a contagem não se repete e a lista grava */
    kk.setPedidos([{ id: 9804, numero: '804', marketplace: 'ml', itens: [{ sku: 'KC', qtd: 2 }] }]);
    const LC = (await kk.pedir('POST', '/separar-criar', {})).corpo.lista, arqSep = path.join(tmp, 'kk', 'galpao-separacao.json'), bom = fs.readFileSync(arqSep, 'utf8');
    quebrar = () => fs.writeFileSync(arqSep, '{ quebrado');
    const doKC = { id: LC.id, sku: 'KC', codigo: 'A-01-02-01', qtd: 2, envio: 'cnt-kk-kc-0001' };
    try { x = await kk.pedir('POST', '/separar-contar', doKC); } finally { quebrar = null; fs.writeFileSync(arqSep, bom); }
    assert.deepStrictEqual([x.st, x.corpo.contou, /^a contagem gravou \(2 em A-01-02-01\), mas a lista não: não consegui ler as listas de separação.* — toque em ✓ Contei de novo \(a contagem não se repete\)$/.test(x.corpo.erro), kk.onde('KC')], [500, true, true, 'A-01-02-01:2'], JSON.stringify(x.corpo));
    x = await kk.pedir('POST', '/separar-contar', doKC);
    assert.deepStrictEqual([x.st, x.corpo.achou, x.corpo.repetido, contou[contou.length - 1].r.corpo.repetido, kk.onde('KC')], [200, 2, true, true, 'A-01-02-01:2'], 'de novo: a lista gravou, a contagem não se repetiu: ' + JSON.stringify(x.corpo));
    /* (Codex #1167) A RESPOSTA PERDIDA, mandada de novo (o mesmo envio), NÃO CONTA OUTRA VEZ. O caso: o pedido precisa de 5, contou 2
       (o resto continua fora do WMS), alguém separou as 2 — a repetição punha as 2 de volta na posição e a lista mandava pegar de novo */
    kk.setPedidos([{ id: 9805, numero: '805', marketplace: 'ml', itens: [{ sku: 'KD', qtd: 5 }] }]);
    const LD = (await kk.pedir('POST', '/separar-criar', {})).corpo.lista, doKD = { id: LD.id, sku: 'KD', codigo: 'A-01-01-01', qtd: 2, envio: 'cnt-kk-kd-0001' };
    x = await kk.pedir('POST', '/separar-contar', doKD);
    assert.deepStrictEqual([x.st, x.corpo.achou, x.corpo.sem_posicao, x.corpo.repetido, kk.onde('KD')], [200, 2, 3, undefined, 'A-01-01-01:2'], JSON.stringify(x.corpo));
    x = await kk.pedir('POST', '/separar-bipar', { id: LD.id, endereco: 'A-01-01-01', sku: 'KD', lido: 'KD', qtd: 2, envio: 'bip-kk-kd-0001' });
    assert.deepStrictEqual([x.st, kk.onde('KD')], [200, ''], JSON.stringify(x.corpo));
    const nCont = contou.length;
    x = await kk.pedir('POST', '/separar-contar', doKD);
    assert.deepStrictEqual([x.st, x.corpo.repetido, x.corpo.achou, x.corpo.lista.a_contar, x.corpo.lista.a_pegar, kk.onde('KD'), contou.length - nCont, contou[contou.length - 1].r.corpo.repetido],
      [200, true, 0, 3, 0, '', 1, true], 'a repetição não contou de novo (nada voltou pra posição, a lista não manda pegar de novo): ' + JSON.stringify(x.corpo));
    /* o mesmo envio com outra quantidade é outra contagem: recusado (a tela manda outro envio) */
    x = await kk.pedir('POST', '/separar-contar', Object.assign({}, doKD, { qtd: 3 }));
    assert.deepStrictEqual([x.st, x.corpo.erro, kk.onde('KD')], [400, 'não contou: contagem inválida: este envio já foi usado em outra contagem — feche o quadro e conte de novo', ''], JSON.stringify(x.corpo));
    /* a planta que não lê: parado */
    const kz = empresa('kz', { erroDaPlanta: () => 'ilegível' });
    x = await kz.pedir('POST', '/separar-contar', { id: 'x', sku: 'KA', codigo: 'A-01-01-02', qtd: 1, envio: 'cnt-kz-ka-0001' });
    assert.deepStrictEqual([x.st, x.corpo.planta], [409, true]);
    Pres._zerar(); }

  /* ═══ Y — (v146) a 📦 CAIXA COM CÓDIGO no bipe: a etiqueta da caixa no lugar da peça (o `lido` não conta); aberta, a posição das
     soltas conferida como no fechar da caixa aberta — no estoque bom, na planta, sem ninguém contando; a localização no Bling ═══ */
  { Pres._zerar();
    const fora = new Set();
    const hy = empresa('lpn', { posicaoNaPlanta: (c) => (fora.has(c) ? { existe: false, erro: c + ' não existe mais na planta', certo: 'A-01-02-02' } : { existe: true }) });
    const est = GE.criar({ arquivo: path.join(tmp, 'lpn', 'galpao-estoque.json') });
    const M = { l: 40, a: 30, p: 20 };
    for (const [cx, n] of [['CXM-000001', 5], ['CXM-000002', 4]]) assert.ok(est.guardarCaixa({ caixa: cx, endereco: 'A-01-01-02', de: '', conteudo: { sku: 'LP1', pecas: n, medida: M }, quem: 'conta', agora: agora() }).ok);
    hy.setPedidos([{ id: 951, numero: 'N951', marketplace: 'ml', itens: [{ sku: 'LP1', qtd: 6 }] }]);
    let y = await hy.pedir('POST', '/separar-criar', {});
    const L = y.corpo.lista;
    assert.deepStrictEqual(L.linhas[0].pegar.map((p) => [p.endereco, p.qtd, p.caixas]), [['A-01-01-02', 6, [{ codigo: 'CXM-000001', pecas: 5 }, { codigo: 'CXM-000002', pecas: 4, abrir: 1 }]]], 'a maior inteira, a outra aberta');
    const bp = (corpo, o) => hy.pedir('POST', '/separar-bipar', Object.assign({ id: L.id, endereco: 'A-01-01-02', sku: 'LP1' }, corpo), o);
    y = await bp({ caixa: 'XYZ', qtd: 5, envio: 'bip-lp1-0001' });
    assert.deepStrictEqual([y.st, y.corpo.erro], [400, 'código de caixa inválido (é CXM- e 6 números)']);
    y = await bp({ lido: '7890000000000', qtd: 5, envio: 'bip-lp1-0002' });
    assert.deepStrictEqual([y.st, y.corpo.lido_errado], [400, true], 'sem a caixa, o lido confere como sempre');
    /* aberta: a posição das soltas — não cadastrada, de defeito, fora da planta, com outra pessoa: nada sai */
    const ab = (para, o) => bp({ caixa: 'CXM-000002', qtd: 1, para, envio: 'bip-lp1-0004' }, o);
    y = await ab('B-09-09-09');
    assert.deepStrictEqual([y.st, y.corpo.erro], [400, 'B-09-09-09 não está cadastrado']);
    defeitos.add('A-01-02-01'); y = await ab('A-01-02-01'); defeitos.delete('A-01-02-01');
    assert.deepStrictEqual([y.st, y.corpo.defeito], [400, true]);
    fora.add('A-01-02-01'); y = await ab('A-01-02-01'); fora.delete('A-01-02-01');
    assert.deepStrictEqual([y.st, y.corpo.fora], [400, true]);
    Pres.estou({ codigo: 'A-01-02-01', quem: 'beto', empresa: 'lpn', agora: relogio });
    y = await ab('A-01-02-01');
    assert.deepStrictEqual([y.st, y.corpo.erro], [409, 'A-01-02-01 está com beto (contando) — leve as que sobram pra outra posição das soltas, ou espere (nada foi separado)']);
    Pres._zerar();
    y = await ab(null);
    assert.deepStrictEqual([y.st, y.corpo.falta_para, hy.onde('LP1')], [400, true, 'A-01-01-02:9'], 'sem a posição das soltas: nada sai');
    y = await ab('A-01-02-01');
    assert.deepStrictEqual([y.st, y.corpo.sobra, y.corpo.para, hy.onde('LP1'), y.corpo.lista.estado, hy.chamadas.depois.slice(-1)[0].esvaziou], [200, 3, 'A-01-02-01', 'A-01-01-02:5 A-01-02-01:3', 'aberta', true], 'aberta: a sobra nas soltas — a posição nova vai pra localização no Bling (a da caixa não esvaziou)');
    y = await bp({ caixa: 'CXM-000001', lido: 'CXM-000001', qtd: 5, envio: 'bip-lp1-0003' });
    assert.deepStrictEqual([y.st, y.corpo.caixa, y.corpo.sobra, hy.onde('LP1'), y.corpo.lista.estado], [200, 'CXM-000001', 0, 'A-01-02-01:3', 'concluida'], 'inteira (o lido da caixa não confere como peça)');
    Pres._zerar(); }

  _fim = true;
  console.log('ok — separação pela posição, as rotas: criar com os pedidos de hoje (pelo id), as listas, o bipe com a posição e o produto lidos (SKU, EAN do pedido, EAN do índice), a posição com outra pessoa, a foto e a localização no Bling só quando esvazia, a repetição, não tem aqui, cancelar, encerrar, cada empresa com a dela; fechar a 📦 caixa aberta (a posição das soltas conferida, a localização no Bling quando as posições mudam)');
})().catch((e) => { console.error(e); process.exit(1); });
