'use strict';
/* 28/12/2026 — PLANO DE COMPRA: A CONTA QUE NÃO PEDE A MAIS NEM A MENOS SEM AVISAR (auditoria do Codex, A121 a A126 e A128)

   A. o que está a caminho: pedido sem situação ou item sem quantidade é "não sei" (não some da soma), e o pedido repetido entre duas
      páginas conta uma vez;
   B. dois códigos do MESMO produto do Bling (SKU trocado) são uma linha: um desconto só do estoque, e nunca duas linhas no pedido;
   C. página do histórico que não termina, e a última venda que não responde, têm prazo;
   D. o histórico refeito no meio da leitura não dobra as vendas;
   E. a rota inteira, nas três empresas; F. a tela; G. o corte dos 60 mil itens e a previsão do mês. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

let linhasHist = async () => [];   /* o Supabase do histórico longo (parte G) */
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (u) => { const r = await linhasHist(new URL(u)); return { ok: true, status: 200, json: async () => r, text: async () => JSON.stringify(r) }; } };
process.env.ADMIN_KEY = 'k';
const AC = require('../lib/checkout/compras-a-caminho');
const S = require('../lib/checkout/plano-compra-saldos');
const MP = require('../lib/checkout/plano-compra-mesmo-produto');
const PP = require('../lib/checkout/plano-compra-periodo');
const TNM = require('../lib/checkout/historico-troca-no-meio');
const { criarRotasPainel } = require('../lib/checkout/fabrica-rotas-painel');
const { scriptDoPlano } = require('../lib/checkout/painel-plano-compra');

process.exitCode = 1;
let terminou = false;
process.on('exit', () => { if (!terminou) { console.log('FALHOU: o teste não chegou ao fim (promessa presa)'); process.exitCode = 1; } });
const setTimeoutReal = global.setTimeout;
/* os prazos de verdade (8 s a 5 min) passam em 25 ms; as pausas entre chamadas ao Bling, em 0 */
const relogioCurto = () => { global.setTimeout = (f, ms, ...a) => setTimeoutReal(f, ms >= 5000 ? 25 : 0, ...a); };
const relogioReal = () => { global.setTimeout = setTimeoutReal; };

const DIA = 86400000;
const dia = (n) => PP.diaSP(Date.now() - n * DIA);
const okL = (l) => ({ ok: true, status: 200, data: { data: l } });
const item = (codigo, quantidade, nf) => ({ quantidade, produto: { id: 1, codigo }, notaFiscal: nf === undefined ? { id: 0, quantidade: 0 } : nf });
const ped = (id, valor, itens, extra) => Object.assign({ id, numero: id * 10, dataPrevista: '2027-01-20', situacao: { id: 28, valor }, itens }, extra || {});

(async () => {
  /* ═══ A. o que está a caminho ═══ */
  {
    const ler = (listas, det, o) => { const idas = []; return AC.lerACaminho(async (c) => { idas.push(c); if (c.startsWith('/pedidos/compras?')) return okL(listas[Number(/pagina=(\d+)/.exec(c)[1]) - 1] || []); const d = det[c.split('/').pop()]; return okL(d); }, Object.assign({ hoje: '2026-12-28' }, o)).then((v) => Object.assign(v, { idas })); };
    const cab = (p) => { const c = Object.assign({}, p); delete c.itens; return c; };
    const P = ped(1, 0, [item('A1', 12)]);
    /* A122: o detalhe veio sem situação, ou a quantidade não dá pra ler: "não sei", dizendo o pedido */
    for (const [d, re] of [
      [Object.assign({}, P, { situacao: undefined }), /nº 10 veio do Bling sem a situação/], [Object.assign({}, P, { situacao: { id: 28 } }), /sem a situação/], [Object.assign({}, P, { situacao: { valor: null } }), /sem a situação/],
      [Object.assign({}, P, { situacao: { valor: 7 } }), /sem a situação/],
      [ped(1, 0, [item('A1', 'x')]), /nº 10 veio do Bling com um item sem a quantidade/], [ped(1, 0, [item('A1', null)]), /sem a quantidade/], [ped(1, 0, [item('A1', '')]), /sem a quantidade/], [ped(1, 0, [item('A1', -3)]), /sem a quantidade/], [ped(1, 3, [item('A1', 5), null]), /sem a quantidade/],
      [ped(1, 0, [item('A1', 12, { id: 99 })]), /sem dizer quanto já chegou de um item/], [ped(1, 0, [item('A1', 12, { id: 99, quantidade: 'x' })]), /quanto já chegou/], [ped(1, 0, [item('A1', 12, { id: 0, quantidade: -2 })]), /quanto já chegou/],
      [Object.assign({}, P, { id: 2 }), /outro pedido de compra no lugar do nº 10/],
    ]) { const v = await ler([[cab(P)]], { 1: d }); assert.ok(v.ok === false && re.test(v.motivo) && !('porSku' in v), JSON.stringify(d) + ' → ' + JSON.stringify(v)); }
    /* o que dá pra ler segue valendo: zero peças, sem nota nenhuma, nota sem número, quantidade em texto, pedido sem item, encerrado (mesmo torto) */
    for (const [d, qtd] of [[ped(1, 0, [item('A1', 0)]), undefined], [ped(1, 0, [item('A1', 12, null)]), 12], [ped(1, 0, [item('A1', 12, {})]), 12], [ped(1, 0, [item('A1', 12, { id: 0, quantidade: '' })]), 12], [ped(1, 0, [item('A1', '12', { id: 9, quantidade: '5' })]), 7], [ped(1, 0, []), undefined], [ped(1, 1, [item('A1', 'x')]), undefined], [ped(1, 2, [item('A1', 'x')]), undefined]]) {
      const v = await ler([[cab(P)]], { 1: d }); assert.deepStrictEqual([v.ok, v.porSku && v.porSku.A1 && v.porSku.A1.qtd], [true, qtd], JSON.stringify(d) + ' → ' + JSON.stringify(v));
    }
    /* sem situação NA LISTA: quem decide é o detalhe (aberto conta, atendido não); sem id não dá pra ler */
    const semSit = Object.assign(cab(P), { situacao: null });
    assert.deepStrictEqual([(await ler([[semSit]], { 1: P })).porSku.A1.qtd, (await ler([[semSit]], { 1: ped(1, 1, [item('A1', 12)]) })).porSku], [12, {}]);
    for (const torto of [{ situacao: { valor: 0 } }, null]) { const v = await ler([[cab(P), torto]], { 1: P }); assert.ok(v.ok === false && /lista de pedidos de compra do Bling veio com um pedido ilegível/.test(v.motivo), JSON.stringify(v)); }
    assert.strictEqual((await ler([[cab(P), { situacao: { valor: 1 } }]], { 1: P })).ok, true, 'o encerrado sem id não importa');

    /* A123: o pedido empurrado pra página seguinte conta UMA vez (12, não 24), e não gasta o teto; dois pedidos de verdade somam 24 */
    const fechados = Array.from({ length: 99 }, (_, n) => cab(ped(n + 100, 1, [])));
    const rep = await ler([fechados.concat([cab(P)]), [Object.assign(cab(P), { id: '1' }), cab(ped(2, 0, []))]], { 1: P, 2: ped(2, 0, [item('B2', 4)]) }, { maxPedidos: 2 });
    assert.deepStrictEqual([rep.porSku.A1.qtd, rep.porSku.B2.qtd, rep.pedidos, rep.incompleto, rep.idas.slice(2)], [12, 4, 2, false, ['/pedidos/compras/1', '/pedidos/compras/2']], JSON.stringify(rep));
    const dois = await ler([[cab(P), cab(ped(2, 0, []))]], { 1: P, 2: ped(2, 0, [item('A1', 12)]) });
    assert.deepStrictEqual([dois.porSku.A1.qtd, dois.porSku.A1.pedidos], [24, [10, 20]]);

    /* o produto com mais de um código soma os dois */
    const ps = { A: { qtd: 5, chega: '2027-02-01', atrasado: false, sem_data: false, pedidos: [1, 2] }, B: { qtd: 3, chega: '2026-12-01', atrasado: true, sem_data: true, pedidos: [2, 3] }, C: { qtd: 1, chega: null, atrasado: false, sem_data: true, pedidos: [4] } };
    assert.deepStrictEqual([AC.juntarACaminho(ps, ['A', ' B ']), AC.juntarACaminho(ps, ['A', 'C', 'A']), AC.juntarACaminho(ps, ['A', 'x']), AC.juntarACaminho(ps, ['x', 'toString'])],
      [{ qtd: 8, chega: '2026-12-01', atrasado: true, sem_data: true, pedidos: [1, 2, 3] }, { qtd: 6, chega: '2027-02-01', atrasado: false, sem_data: true, pedidos: [1, 2, 4] }, ps.A, null]);
  }

  /* ═══ B. dois códigos, um produto ═══ */
  {
    const T = 1800000000000, H = 3600000, agora = () => T;
    const prod = (id, codigo) => ({ id, codigo, nome: 'P' + id, situacao: 'A', imagemURL: 'x' });
    const bling = (mapa) => { const idas = []; return { idas, get: async (c) => { idas.push(decodeURIComponent(/codigo=([^&]*)/.exec(c)[1])); const r = mapa[idas[idas.length - 1]]; if (r === 'cai') return { ok: false, status: 429 }; return okL(r || []); } }; };
    const v = (sku, un, extra) => Object.assign({ sku, desc: sku, un, fat: un * 10, mar: un, unMg: un, un30: 1, un3060: 2, ult: '2026-12-01', pri: '2026-08-01' }, extra || {});
    const cad = (id, codigo, idadeH) => ({ id, cod: codigo, nome: 'P', img: null, ts_cad: T - (idadeH || 0) * H, saldo: 8, ts: T });
    const conf = (lista, cache, b) => MP.conferir({ lista, cache, blingGet: b.get, primeiraImagem: () => 'x', agora, dormir: async () => {} });

    /* o SKU foi trocado: o antigo não existe mais no Bling, e o id guardado prova que era o mesmo */
    let cache = { VELHO: cad(5, 'VELHO', 48), NOVO: cad(5, 'NOVO'), OUTRO: cad(9, 'OUTRO') }, b = bling({ NOVO: [prod(5, 'NOVO')] });
    const L = [v('VELHO', 10, { ult: '2026-12-20', pri: '2026-07-01' }), v('NOVO', 10), v('OUTRO', 3)];
    const c1 = await conf(L, cache, b);
    assert.deepStrictEqual([b.idas, c1.relidos, c1.sem_conferir.size, cache.VELHO.id, cache.VELHO.foi, cache.VELHO.motivo], [['VELHO', 'NOVO'], 2, 0, null, 5, 'o SKU foi trocado no Bling: este código não existe mais']);
    const j = MP.juntar(L, cache, T);
    assert.deepStrictEqual(j.map((x) => [x.sku, x.un, x.fat, x.mar, x.unMg, x.un30, x.un3060, x.ult, x.pri, x.skus, x.junta]), [['NOVO', 20, 200, 20, 20, 2, 4, '2026-12-20', '2026-07-01', ['NOVO', 'VELHO'], ['VELHO']], ['OUTRO', 3, 30, 3, 3, 1, 2, '2026-12-01', '2026-08-01', undefined, undefined]]);
    assert.deepStrictEqual([L[0].un, L[1].un, L[1].skus], [10, 10, undefined], 'não mexe nas vendas lidas (a conta pode ser refeita)');
    b.idas.length = 0; await conf(L, cache, b); assert.deepStrictEqual(b.idas, [], 'o antigo já não divide o id com ninguém: não pergunta de novo');
    /* o recadastro seguinte (12 h depois) não esquece de quem o código era */
    await S.relerCadastro('VELHO', { cache, blingGet: b.get, img1: () => 'x', agora: () => T + 13 * H }); assert.deepStrictEqual([cache.VELHO.foi, MP.juntar(L, cache, T).length], [5, 2]);
    /* o Bling que não respondeu não apaga o que se sabia */
    assert.strictEqual(await S.relerCadastro('VELHO', { cache, blingGet: bling({ VELHO: 'cai' }).get, img1: () => 'x', agora }), false); assert.strictEqual(cache.VELHO.foi, 5);

    /* o código antigo virou OUTRO produto: são dois, cada um com o seu estoque */
    cache = { VELHO: cad(5, 'VELHO', 48), NOVO: cad(5, 'NOVO', 48) }; b = bling({ NOVO: [prod(5, 'NOVO')], VELHO: [prod(77, 'VELHO')] });
    await conf(L.slice(0, 2), cache, b); assert.deepStrictEqual([cache.VELHO.id, cache.VELHO.foi, MP.juntar(L.slice(0, 2), cache, T).length], [77, undefined, 2]);
    /* código que ficou ambíguo (dois cadastros) ou foi excluído não é "trocado" */
    for (const r of [[prod(5, 'VELHO'), prod(6, 'VELHO')], [Object.assign(prod(5, 'VELHO'), { situacao: 'E' })]]) { cache = { VELHO: cad(5, 'VELHO') }; await S.relerCadastro('VELHO', { cache, blingGet: bling({ VELHO: r }).get, img1: () => 'x', agora }); assert.deepStrictEqual([cache.VELHO.id, cache.VELHO.foi], [null, undefined], JSON.stringify(r)); }
    /* e o código que nunca foi conferido não prova nada */
    cache = { VELHO: { id: 5, cod: 'X', ts_cad: T } }; await S.relerCadastro('VELHO', { cache, blingGet: bling({}).get, img1: () => 'x', agora }); assert.strictEqual(cache.VELHO.foi, undefined);

    /* o Bling não respondeu sobre um deles: não se sabe — os dois ficam marcados, e na conta seguinte pergunta de novo */
    cache = { VELHO: cad(5, 'VELHO'), NOVO: cad(5, 'NOVO') }; b = bling({ NOVO: [prod(5, 'NOVO')], VELHO: 'cai' });
    const c2 = await conf(L.slice(0, 2), cache, b); assert.deepStrictEqual([Array.from(c2.sem_conferir), c2.relidos], [['VELHO', 'NOVO'], 1]);
    b.idas.length = 0; await conf(L.slice(0, 2), cache, b); assert.deepStrictEqual(b.idas, ['VELHO', 'NOVO']);
    /* (Codex #2434) o Bling respondeu sobre o antigo (trocado) e falhou no de hoje: o grupo se desfaz, mas a dúvida sobre o de hoje fica até ele responder */
    cache = { VELHO: cad(5, 'VELHO'), NOVO: cad(5, 'NOVO') }; b = bling({ NOVO: 'cai' });
    const c3 = await conf(L.slice(0, 2), cache, b), c4 = await conf(L.slice(0, 2), cache, b); assert.deepStrictEqual([Array.from(c3.sem_conferir), cache.VELHO.foi, Array.from(c4.sem_conferir), b.idas], [['VELHO', 'NOVO'], 5, ['NOVO'], ['VELHO', 'NOVO', 'NOVO']]);
    b = bling({ NOVO: [prod(5, 'NOVO')] }); const c5 = await conf(L.slice(0, 2), cache, b), c6 = await conf(L.slice(0, 2), cache, b); assert.deepStrictEqual([c5.sem_conferir.size, c6.relidos, b.idas], [0, 0, ['NOVO']], 'respondeu: a dúvida sai e não pergunta mais');
    /* (Codex #2434) o código trocado vale 12 h: depois pergunta de novo, e o que foi dado a OUTRO produto volta a ser dois */
    {
      const dois = L.slice(0, 2), troc = (h) => ({ VELHO: { id: null, foi: 5, ts: T - h * H, ts_cad: T - h * H, saldo: null }, NOVO: cad(5, 'NOVO') });
      let q = troc(11.9), bb = bling({}); let r = await conf(dois, q, bb); assert.deepStrictEqual([bb.idas, r.sem_conferir.size, MP.juntar(dois, q, T).length], [[], 0, 1], 'dentro das 12 h não pergunta');
      q = troc(12); bb = bling({ VELHO: [prod(77, 'VELHO')] }); r = await conf(dois, q, bb); assert.deepStrictEqual([bb.idas, r.relidos, r.sem_conferir.size, q.VELHO.id, q.VELHO.foi, MP.juntar(dois, q, T).length], [['VELHO'], 1, 0, 77, undefined, 2], 'reaproveitado: dois produtos');
      q = troc(12); bb = bling({}); r = await conf(dois, q, bb); assert.deepStrictEqual([bb.idas, r.sem_conferir.size, q.VELHO.foi, MP.juntar(dois, q, T).length], [['VELHO'], 0, 5, 1], 'continua sem existir: segue junto'); await conf(dois, q, bb); assert.strictEqual(bb.idas.length, 1, 'e vale mais 12 h');
      q = troc(12); r = await conf(dois, q, bling({ VELHO: 'cai' })); assert.deepStrictEqual([Array.from(r.sem_conferir), r.relidos, MP.juntar(dois, q, T)[0].skus], [['VELHO'], 0, ['NOVO', 'VELHO']], 'o Bling não respondeu: a linha junta fica sem conferir');
      q = troc(12); delete q.NOVO; bb = bling({}); await conf(dois, q, bb); assert.deepStrictEqual(bb.idas, [], 'sem o produto de hoje na lista não há o que juntar: quem lê é o saldo');
    }
    /* (Codex #2434) a busca que não prova a ausência (página cheia, resultado sem código, sem id ou nulo) não vira "trocado": os dois seguram, e o id de antes não se perde */
    {
      const dois = L.slice(0, 2), cheia = Array.from({ length: 10 }, (_, n) => prod(100 + n, 'VELHO-' + n));
      for (const [nome, resp, motivo] of [['página cheia', cheia, /cadastros demais/], ['sem código', [{ id: 8, nome: 'x', situacao: 'A' }], /outro produto/], ['sem id', [{ codigo: 'ABC', situacao: 'A' }], /outro produto/], ['nulo', [null], /voltou incompleta/]]) {
        const q = { VELHO: cad(5, 'VELHO'), NOVO: cad(5, 'NOVO') }, bb = bling({ NOVO: [prod(5, 'NOVO')], VELHO: resp }); let r = await conf(dois, q, bb);
        assert.deepStrictEqual([Array.from(r.sem_conferir), r.relidos, q.VELHO.foi, q.VELHO.era, motivo.test(q.VELHO.motivo), MP.juntar(dois, q, T).length], [['VELHO', 'NOVO'], 1, undefined, 5, true, 2], nome + ': ' + q.VELHO.motivo);
        bb.idas.length = 0; r = await conf(dois, q, bb); assert.deepStrictEqual([bb.idas, Array.from(r.sem_conferir), q.VELHO.era], [['VELHO'], ['VELHO', 'NOVO'], 5], nome + ': pergunta de novo, e o produto de hoje continua segurado');
        r = await conf(dois, q, bling({})); assert.deepStrictEqual([r.sem_conferir.size, q.VELHO.foi, q.VELHO.era, q.VELHO.a_conferir, MP.juntar(dois, q, T).length], [0, 5, undefined, undefined, 1], nome + ': a resposta inteira prova a troca');
      }
      /* nove resultados de outros códigos, com código e id: veio inteira — trocado */
      const q = { VELHO: cad(5, 'VELHO'), NOVO: cad(5, 'NOVO') }; await conf(dois, q, bling({ NOVO: [prod(5, 'NOVO')], VELHO: cheia.slice(0, 9) })); assert.strictEqual(q.VELHO.foi, 5);
      /* o código ainda existe (sem id legível, ou entre muitos): é o motivo dele, sem dúvida sobre o outro */
      const q2 = { VELHO: cad(5, 'VELHO'), NOVO: cad(5, 'NOVO') }, r2 = await conf(dois, q2, bling({ NOVO: [prod(5, 'NOVO')], VELHO: cheia.slice(0, 9).concat([prod(6, 'velho')]) })); assert.deepStrictEqual([r2.sem_conferir.size, q2.VELHO.foi, q2.VELHO.era, /demais/.test(q2.VELHO.motivo)], [0, undefined, undefined, true]);
      /* a dúvida que nasce na leitura dos saldos (cadastro vencido) é vista na volta seguinte */
      const q3 = { VELHO: cad(5, 'VELHO', 24 * 31), NOVO: cad(5, 'NOVO') }, b3 = bling({ VELHO: cheia }); await S.saldosDoPlano({ alvo: [{ sku: 'VELHO', desc: '' }], cache: q3, blingGet: async (c) => (/saldos/.test(c) ? okL([]) : b3.get(c)), primeiraImagem: () => 'x', agora, dormir: async () => {} });
      const r3 = await conf(dois, q3, b3); assert.deepStrictEqual([q3.VELHO.era, Array.from(r3.sem_conferir)], [5, ['VELHO', 'NOVO']]);
    }
    /* o custo: o do código de hoje; sem ele (ou zero), o do código antigo do MESMO produto; de outro produto, nunca */
    const cus = { VELHO: { custo: 3 }, OUTRO: { custo: 9 }, T: { custo: 'x' } }, k = (sku, c) => MP.custoDoProduto(sku, cache, c || cus, T);
    assert.deepStrictEqual([MP.codigosDoProduto('NOVO', cache, T), k('NOVO'), k('NOVO', { NOVO: { custo: '4.5' }, VELHO: { custo: 3 } }), k('NOVO', { NOVO: { custo: 0 }, VELHO: { custo: 3 } }), k('NOVO', { NOVO: { custo: 0 } }), k('NOVO', {}), k('OUTRO'), k('T'), k('toString')], [['NOVO', 'VELHO'], 3, 4.5, 3, 0, null, 9, null, null]);
    assert.deepStrictEqual([MP.codigosDoProduto('VELHO', cache, T), k('VELHO')], [['VELHO'], 3], 'o código que não existe mais não puxa o dos outros');
    /* maiúscula e minúscula do mesmo cadastro: é o mesmo produto; vale a linha do código igual ao do Bling; conferido, vale 1 dia */
    cache = { ab1: cad(5, 'AB1'), AB1: cad(5, 'AB1') }; b = bling({ ab1: [prod(5, 'AB1')], AB1: [prod(5, 'AB1')] });
    const M = [v('ab1', 4), v('AB1', 1)]; await conf(M, cache, b); await conf(M, cache, b);
    assert.deepStrictEqual([b.idas.length, MP.juntar(M, cache, T).map((x) => [x.sku, x.un, x.junta])], [2, [['AB1', 5, ['ab1']]]]);
    for (const k of ['ab1', 'AB1']) cache[k].conferido = T - 25 * H; await conf(M, cache, b); assert.strictEqual(b.idas.length, 4, 'passou 1 dia: confere de novo');
    /* cadastro vencido (30 dias) ou sem código conferido não junta ninguém */
    cache = { VELHO: cad(5, 'VELHO', 31 * 24), NOVO: cad(5, 'NOVO') }; assert.deepStrictEqual([MP.juntar(L.slice(0, 2), cache, T).length, MP.repetidos(L, cache, T).size], [2, 0]);
    cache.VELHO.ts_cad = T; assert.deepStrictEqual(Array.from(MP.repetidos(L, cache, T).values()).map((g) => g.map((x) => x.sku)), [['VELHO', 'NOVO']]);

    /* o pedido ao fornecedor recusa o mesmo produto por dois códigos */
    const CL = require('../lib/checkout/compras-lancar');
    const peca = CL.criar({ blingGet: async () => ({ ok: false, status: 500 }), blingWrite: async () => { throw new Error('não era pra escrever'); }, cadastro: () => ({ A: cad('5', 'A'), B: cad(5, 'B'), C: cad(6, 'C') }), custos: () => ({ A: { custo: 1 }, B: { custo: 1 }, C: { custo: 1 } }), arquivo: path.join(os.tmpdir(), '_cl_' + process.pid + '.json') });
    const erros = async (skus) => JSON.stringify(await peca.montar({ itens: skus.map((sku) => ({ sku, quantidade: 1 })), fornecedor: '1', ensaio: true }));
    assert.ok(/os SKUs \\"A\\" e \\"B\\" são o mesmo produto no Bling — deixe só um deles no pedido/.test(await erros(['A', 'B', 'C'])), await erros(['A', 'B', 'C']));
    assert.ok(!/mesmo produto/.test(await erros(['A', 'C'])));
    /* (Codex #2434) o custo que o plano mostrou é o do pedido, mesmo quando só o código antigo do produto tem */
    const okL2 = (l) => ({ ok: true, status: 200, data: { data: l } });
    const p2 = CL.criar({ blingGet: async (c) => (/tiposcontatos|tipos/.test(c) ? okL2([{ id: 1, descricao: 'Fornecedor' }]) : /\/contatos/.test(c) ? okL2(/pagina=1(&|$)/.test(c) ? [{ id: 7, nome: 'China' }] : []) : okL2([])), blingWrite: async () => { throw new Error('não era pra escrever'); },
      cadastro: () => ({ NOVO: Object.assign(cad(5, 'NOVO'), { ts_cad: Date.now() }), VELHO: { id: null, foi: 5, ts: Date.now() }, SEM: Object.assign(cad(6, 'SEM'), { ts_cad: Date.now() }) }), custos: () => ({ VELHO: { custo: 3 } }), arquivo: path.join(os.tmpdir(), '_cl2_' + process.pid + '.json') });
    const m2 = await p2.montar({ itens: [{ sku: 'NOVO', quantidade: 49 }, { sku: 'SEM', quantidade: 2 }], fornecedor: '7' }), txt = JSON.stringify(m2);
    assert.ok(/"valor":3[,}]/.test(txt) && /147/.test(txt) && /SEM/.test(txt), txt.slice(0, 900));
  }

  /* ═══ C. a última venda tem prazo ═══ */
  {
    const sinais = [];
    const t0 = Date.now();
    const r = await PP.ultimasVendas(['A', 'B', 'C', 'D'], (sku, signal) => { if (sku === 'B') { sinais.push(signal); return new Promise(() => {}); } if (sku === 'C') return Promise.reject(new Error('x')); return Promise.resolve('2026-12-01'); }, 1, { cada: 30 });
    assert.deepStrictEqual([r, sinais[0].aborted, Date.now() - t0 < 3000], [{ A: '2026-12-01', B: null, C: null, D: '2026-12-01' }, true, true]);
    let pedidas = 0;
    /* (29/12: a 1ª consulta gasta o prazo inteiro no relógio — com dois tempos que somavam o prazo exato, 1 ms do relógio decidia e o teste falhava 1 vez em 6) */
    const r2 = await PP.ultimasVendas(['A', 'B', 'C'], () => { pedidas++; const ate = Date.now() + 70; while (Date.now() < ate); return new Promise(() => {}); }, 1, { cada: 40, total: 60 });
    assert.deepStrictEqual([r2, pedidas], [{ A: null, B: null, C: null }, 1], 'passou o prazo do conjunto: o que falta fica sem data, sem perguntar');
    assert.deepStrictEqual(PP.PRAZO_ULTIMA, { cada: 8000, total: 40000 });
  }

  /* ═══ D. o histórico refeito no meio ═══ */
  {
    const roda = async (assins, vezes) => { let n = 0; try { return [await TNM.semTrocaNoMeio(async () => assins.shift(), async () => 'leitura ' + (++n), vezes), n]; } catch (e) { return [e.message, n]; } };
    assert.deepStrictEqual([await roda(['a', 'a']), await roda(['', 'a', 'a']), await roda(['a', 'b', 'c', 'c']), await roda([null, 'a']), await roda(['a', null])],
      [[{ valor: 'leitura 1', conferido: true }, 1], [{ valor: 'leitura 2', conferido: true }, 2], [{ valor: 'leitura 3', conferido: true }, 3], [{ valor: 'leitura 1', conferido: false }, 1], [{ valor: 'leitura 1', conferido: false }, 1]]);
    const sempre = await roda(['a', 'b', 'c', 'd', 'e']); assert.ok(/está sendo refeito agora/.test(sempre[0]) && sempre[1] === 3, JSON.stringify(sempre));
    const ass = (r, o) => TNM.assinatura(Object.assign({ url: 'https://s/', headers: { apikey: 'z' }, empresa: 'amb', de: '2026-07-01', ate: '2026-12-28', fetch: async (u, op) => { ass.url = u; ass.op = op; if (r instanceof Error) throw r; if (r === 'presa') return new Promise((_, no) => op.signal.addEventListener('abort', () => no(new Error('abortou')))); return r; } }, o || {}));
    const resp = (status, corpo) => ({ ok: status === 200, status, json: async () => corpo });
    assert.strictEqual(await ass(resp(200, [{ lote: 'L2' }, { lote: 'L1' }])), 'L2\nL1');
    const u = new URL(ass.url); assert.deepStrictEqual([u.pathname, u.searchParams.get('empresa'), u.searchParams.get('de'), u.searchParams.get('ate'), u.searchParams.get('order'), ass.op.headers.apikey], ['/rest/v1/vendas_historico_trocas', 'eq.amb', 'lte.2026-12-28', 'gte.2026-07-01', 'em.desc,lote.desc', 'z'], 'as trocas da empresa que TOCAM o período');
    assert.deepStrictEqual([await ass(resp(200, [])), await ass(resp(404, {})), await ass(resp(500, {})), await ass(resp(401, {})), await ass(resp(200, {})), await ass(resp(200, [{ x: 1 }])), await ass(new Error('rede')), await ass('presa', { prazos: { pagina: 20, leitura: 20 } })], ['', '', null, null, null, null, null, null], 'sem a tabela não há troca; o resto que falha é "não sei"');
  }

  /* ═══ E. a rota, nas três empresas ═══ */
  const fetchReal = global.fetch;
  try {
    for (const [empresa, prefixo] of [['girassol', '/girassol-backup-offline'], ['amb', '/amb-checkout-offline'], ['good', '/good-checkout-offline']]) {
      const V = (id, sku, quantidade, ha, extra) => Object.assign({ id, sku, descricao: sku, quantidade, valor_produto: quantidade * 10, margem: quantidade, data_venda: dia(ha) }, extra || {});
      const B = { linhas: [], trocas: [], antes: null, presa: null, ultima: null };
      let resp = null; const pedidasAoBling = [];
      let cache = {};
      global.fetch = async (url, op) => {
        const u = new URL(url), ok = (d) => ({ ok: true, status: 200, json: async () => d });
        const presa = () => ({ ok: true, status: 200, json: () => new Promise((_, no) => op.signal.addEventListener('abort', () => no(new Error('abortou')))) });
        if (/_trocas$/.test(u.pathname)) return B.trocas === 'cai' ? { ok: false, status: 500, json: async () => ({}) } : ok(B.trocas.map((lote) => ({ lote })));
        const sku = u.searchParams.get('sku');
        if (sku) return B.ultima === 'presa' ? presa() : ok(B.linhas.filter((l) => 'eq.' + l.sku === sku).map((l) => ({ data_venda: l.data_venda })).sort((a, b) => (a.data_venda < b.data_venda ? 1 : -1)).slice(0, 1));
        const depois = Number(String(u.searchParams.get('id')).slice(3));
        if (B.antes) B.antes(depois);
        if (B.presa === depois) return presa();
        return ok(B.linhas.filter((l) => l.id > depois).sort((a, b) => a.id - b.id).slice(0, 1000));
      };
      const saldos = { 5: 8, 9: 0, 10: 1 }, produtos = { NOVO: 5, OUTRO: 9, G: 10 }; const BL = { cai: null, compras: okL([]) };
      const pecas = { json: (res, code, body) => { resp = { code, body }; }, lerChaveAdmin: () => 'k', validarSessao: () => ({ usuario: 'diego' }), readJson: (arq, pad) => (/_prod_compra\.json$/.test(arq) ? cache : /_custos\.json$/.test(arq) ? { VELHO: { custo: 3 }, G: { custo: 2 } } : pad), writeJson: () => {},
        CACHE_DIR: '/tmp/_plano_conta_' + empresa, fsx: fs, pathx: path, ehAdmin: () => true, readBody: async () => ({}), estadoRotinas: { custo: {}, vendas: {} }, travaPesada: { quemEsta: () => null }, _urlStatus: () => '', _inferCanal: () => 'outro',
        LOJA_MKT: {}, CONFERIDOS_FILE: '/tmp/_c.json', primeiraImagem: () => 'x', supaCfg: () => ({ url: 'https://supa/', key: 'z' }), skuEanCache: () => ({ VELHO: '7891234567895' }),
        blingGet: async (c) => {
          if (c.startsWith('/pedidos/compras')) return c.includes('?') ? BL.compras : okL(ped(1, 0, [item('VELHO', 1), item('NOVO', 2)]));
          if (c.startsWith('/estoques')) return okL(Array.from(c.matchAll(/idsProdutos\[\]=(\d+)/g)).map((m) => ({ produto: { id: Number(m[1]) }, saldoVirtualTotal: saldos[m[1]] })));
          const sku = decodeURIComponent(/codigo=([^&]*)/.exec(c)[1]); pedidasAoBling.push(sku); if (BL.cai === sku) return { ok: false, status: 429 };
          return okL(produtos[sku] ? [{ id: produtos[sku], codigo: sku, nome: 'Nome ' + sku, situacao: 'A' }] : []);
        } };
      const rot = criarRotasPainel({ empresa, prefixo, nomeEmpresa: empresa.toUpperCase(), pecas });
      const pedir = async (qs) => { resp = null; relogioCurto(); try { const u = new URL('http://h' + prefixo + '/plano-compra?k=k&caminho=novo&lead=0&cob=1&' + (qs || 'curva=todas')); assert.strictEqual(await rot({ method: 'GET', headers: {} }, {}, prefixo + '/plano-compra', 'GET', u), true); } finally { relogioReal(); } return resp; };
      const it = (r, sku) => r.body.itens.find((i) => i.sku === sku);

      /* A121: o único produto vendido é A — filtrando A ele está lá, com o que comprar */
      B.linhas = [V(1, 'G', 60, 5)];
      const rA = await pedir('curva=A'); assert.deepStrictEqual([rA.code, rA.body.itens.map((i) => [i.sku, i.curva, i.comprar > 0]), rA.body.totais.investir > 0], [200, [['G', 'A', true]], true], empresa + ': ' + JSON.stringify(rA.body).slice(0, 300));

      /* A124: 180 vendas de cada código em 180 dias = 1 por dia cada; juntas pedem 61 em 30 dias, com 8 em estoque e 3 a caminho.
         O cadastro do código antigo estava guardado (de quando ele existia); o do novo, não */
      B.linhas = [V(1, 'VELHO', 180, 90), V(2, 'NOVO', 180, 100), V(3, 'OUTRO', 30, 50)];
      cache = { VELHO: { id: 5, cod: 'VELHO', nome: 'Antigo', img: 'x', ts_cad: Date.now() - DIA, saldo: 8, ts: Date.now() } };
      BL.compras = okL([ped(1, 0)]);
      const r1 = await pedir(), n = it(r1, 'NOVO');
      assert.deepStrictEqual(r1.body.itens.map((i) => i.sku).sort(), ['NOVO', 'OUTRO'], empresa + ': uma linha por produto');
      assert.deepStrictEqual([n.un, n.junta, n.saldo, n.precisa, n.a_caminho, n.comprar, n.curva, n.custo_un, n.ean, n.investir], [360, ['VELHO'], 8, 60, 3, 49, 'A', 3, '7891234567895', 147], empresa + ': o estoque e o que está a caminho são descontados UMA vez: ' + JSON.stringify(n));
      assert.deepStrictEqual([r1.body.a_caminho.skus_fora_do_plano, it(r1, 'OUTRO').junta, r1.body.historico_sem_conferir], [0, undefined, false], empresa + ': o código antigo do pedido de compra não está "fora do plano"');
      pedidasAoBling.length = 0; assert.deepStrictEqual([it(await pedir(), 'NOVO').comprar, pedidasAoBling], [49, []], empresa + ': a conta seguinte não pergunta nada de novo');
      /* período no passado, produto zerado: a última venda é a mais nova entre os dois códigos */
      saldos[5] = 0; cache.NOVO.ts = 0;
      const rp = await pedir('curva=todas&de=' + dia(150) + '&ate=' + dia(60)); assert.strictEqual(it(rp, 'NOVO').ultima_venda, dia(90), JSON.stringify(it(rp, 'NOVO')));
      saldos[5] = 8; cache.NOVO.ts = 0;
      /* o Bling não respondeu sobre o código antigo: sem "comprar", dizendo por quê — e volta sozinho depois */
      cache = { VELHO: { id: 5, cod: 'VELHO', nome: 'Antigo', img: 'x', ts_cad: Date.now() - DIA, saldo: 8, ts: Date.now() } }; BL.cai = 'VELHO';
      const r2 = await pedir(); const dup = r2.body.itens.filter((i) => i.sku !== 'OUTRO');
      assert.ok(dup.length && dup.every((i) => i.comprar === null && i.sem_saldo && /aponta pro mesmo produto no Bling e não consegui conferir/.test(i.sem_saldo_porque)) && it(r2, 'OUTRO').comprar > 0, empresa + ': ' + JSON.stringify(dup));
      BL.cai = null; assert.strictEqual(it(await pedir(), 'NOVO').comprar, 49, empresa + ': respondeu, a conta volta');
      /* (Codex #2434) falhou no código de HOJE: a linha (já junta) fica sem "comprar" nesta conta e na seguinte, até o Bling responder por ele */
      const doDia = (sku, ha) => ({ id: 5, cod: sku, nome: sku, img: 'x', ts_cad: Date.now() - ha * DIA, saldo: 8, ts: Date.now() });
      cache = { VELHO: doDia('VELHO', 1), NOVO: doDia('NOVO', 1) }; BL.cai = 'NOVO';
      for (const vez of [1, 2]) { const n3 = it(await pedir(), 'NOVO'); assert.deepStrictEqual([n3.un, n3.comprar, n3.sem_saldo], [360, null, true], empresa + ', conta ' + vez + ': ' + JSON.stringify(n3)); }
      BL.cai = null; assert.strictEqual(it(await pedir(), 'NOVO').comprar, 49);
      /* (Codex #2434) o cadastro do antigo venceu (30 dias) e o do novo vale: a troca só aparece na leitura dos cadastros, e a conta é refeita com a linha junta */
      cache = { VELHO: doDia('VELHO', 31), NOVO: doDia('NOVO', 1) };
      const r4 = await pedir(); assert.deepStrictEqual([r4.body.itens.map((i) => i.sku).sort(), it(r4, 'NOVO').un, it(r4, 'NOVO').comprar], [['NOVO', 'OUTRO'], 360, 49], empresa + ': ' + JSON.stringify(r4.body.itens.map((i) => [i.sku, i.un])));

      /* A128: as mil primeiras já lidas são refeitas com id novo (mais uma venda) antes da 2ª página: 1.001, não 2.001 */
      const mil = Array.from({ length: 1000 }, (_, k) => V(k + 1, 'G', 1, 5)); let feita = false;
      B.linhas = mil; B.antes = (depois) => { if (depois === 1000 && !feita) { feita = true; B.trocas = ['L1']; B.linhas = mil.map((l) => Object.assign({}, l, { id: l.id + 5000 })).concat([V(9000, 'G', 1, 4)]); } };
      const rt = await pedir(); assert.deepStrictEqual([feita, it(rt, 'G').un, rt.body.historico_sem_conferir], [true, 1001, false], empresa + ': as vendas contadas uma vez');
      /* não dá pra conferir se foi refeito: a conta sai e avisa */
      B.antes = null; B.trocas = 'cai'; const rx = await pedir(); assert.deepStrictEqual([it(rx, 'G').un, rx.body.historico_sem_conferir], [1001, true]); B.trocas = [];

      /* A125: a página que abre e nunca termina não prende o plano: erro, dizendo que não é o período inteiro */
      B.presa = 0; const rh = await pedir(); assert.ok(rh.code === 500 && rh.body.ok === false && /INCOMPLETA/.test(rh.body.erro) && !rh.body.itens, empresa + ': ' + JSON.stringify(rh)); B.presa = null;
      /* e a última venda que não responde fica sem data, com o resto do plano de pé */
      B.linhas = [V(1, 'OUTRO', 30, 80), V(2, 'G', 60, 80)]; B.ultima = 'presa';
      const ru = await pedir('curva=todas&de=' + dia(100) + '&ate=' + dia(60)); assert.deepStrictEqual([ru.code, it(ru, 'OUTRO').ultima_venda, it(ru, 'OUTRO').comprar > 0, it(ru, 'G').comprar > 0], [200, null, true, true], empresa + ': ' + JSON.stringify(ru.body).slice(0, 300));
    }
  } finally { global.fetch = fetchReal; relogioReal(); }

  /* ═══ F. a tela ═══ */
  {
    const els = {}, novo = (id) => ({ id, innerHTML: '', textContent: '', value: '', _ev: {}, style: {}, addEventListener(e, f) { this._ev[e] = f; }, click() { this._ev.click && this._ev.click(); } });
    els.planoCompraAqui = novo('planoCompraAqui');
    const doc = { getElementById: (id) => els[id] || (els[id] = novo(id)), createElement: () => novo('x'), addEventListener() {} };
    const linha = (sku, junta) => ({ sku, junta, nome: 'Nome de ' + sku, curva: 'A', un: 9, md: 1, saldo: 8, precisa: 60, comprar: 49, custo_un: 3, investir: 147, risco: 0, a_caminho: 3 });
    let corpo = { ok: true, skus: 2, totais: { investir: 1, risco: 0, skus_a_comprar: 2 }, historico_sem_conferir: true, itens: [linha('NOVO', ['VELHO', 'A<b']), linha('OUTRO')] };
    new Function('document', 'window', 'fetch', 'URL', 'Blob', 'setTimeout', scriptDoPlano('/emp'))(doc, {}, async () => ({ json: async () => corpo }), { createObjectURL: () => '', revokeObjectURL() {} }, function () {}, setTimeoutReal);
    const calcula = async () => { els.pcCalc.click(); await new Promise((r) => setTimeoutReal(r, 20)); };
    await calcula();
    assert.ok(/<td[^>]*>NOVO<\/td>/.test(els.pcTab.innerHTML) && /Nome de NOVO<div[^>]*>soma as vendas do SKU antigo VELHO, A&lt;b<\/div>/.test(els.pcTab.innerHTML) && els.pcTab.innerHTML.split('soma as vendas do SKU antigo').length === 2, els.pcTab.innerHTML.slice(0, 3000));
    assert.ok(/não consegui conferir se o histórico de vendas foi refeito durante a conta/.test(els.pcInfo.textContent), els.pcInfo.textContent);
    assert.ok(/curva ABC pelo faturamento do período/.test(els.pcTab.innerHTML) && !/pelo lucro no período/.test(els.pcTab.innerHTML), 'a ajuda da coluna diz a régua de verdade');
    corpo = Object.assign({}, corpo, { historico_sem_conferir: false }); await calcula(); assert.ok(!/histórico de vendas foi refeito/.test(els.pcInfo.textContent));
  }

  /* ═══ G. o corte dos 60 mil itens ═══ */
  {
    let resp = null; const pedidas = [];
    const good = require('../good-checkout-offline/historico-good').rotasHistorico({ validarSessao: () => null, supaCfg: () => ({ url: 'https://supa.test', key: 'k' }), histCache: {}, CACHE_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'plano-')), json: (res, st, o) => { resp = o; } });
    const base = { canal: 'ml', descricao: 'p', quantidade: 1, valor_produto: 1, valor_nota: 1, custo: 0, comissao: 0, frete_vendedor: 0, imposto: 0, margem: 1, uf: 'SP', comissao_fonte: 'real', frete_fonte: 'real' };
    for (const [total, cai, esperado] of [[60000, false, false], [60001, false, true], [60000, true, true], [1500, false, false]]) {
      pedidas.length = 0;
      linhasHist = async (u) => {
        if (!/vendas_historico$/.test(u.pathname)) return [];
        const off = Number(u.searchParams.get('offset') || 0), lim = Number(u.searchParams.get('limit') || 1000); pedidas.push([off, lim]);
        if (off >= 60000 && cai) return { message: 'x' };
        return Array.from({ length: Math.max(0, Math.min(lim, total - off)) }, (_, k) => Object.assign({ id: off + k, numero_pedido: String(off + k), numero_loja: 'L' + (off + k), sku: 'S' + ((off + k) % 7), data_venda: '2026-10-' + String(1 + ((off + k) % 28)).padStart(2, '0') }, base));
      };
      resp = null; const u = new URL('http://h/good-checkout-offline/historico-longo?k=k&fresh=1&de=2026-10-01&ate=2026-10-31&so_leitura=1');
      await good({ method: 'GET', headers: {} }, {}, u);
      assert.ok(resp && resp.ok, JSON.stringify(resp).slice(0, 300));
      assert.deepStrictEqual([resp.truncado, resp.totais.itens], [esperado, Math.min(total, 60000)], total + (cai ? ' (a conferência caiu)' : '') + ' itens: ' + JSON.stringify(pedidas.slice(-2)));
      if (total >= 60000) assert.deepStrictEqual(pedidas[pedidas.length - 1], [60000, 1], 'confere se há mais UMA linha');
    }
    /* o cartão: mês cortado não vira projeção */
    const HTML = require('./_tela-empresa').lerTela('lib/checkout/painel/dashboard.html');
    const recorte = (ini, fim) => { const a = HTML.indexOf(ini), b = HTML.indexOf(fim, a + 1); assert.ok(a >= 0 && b > a, 'não achei na tela: ' + ini); return HTML.slice(a, b); };
    const busca = recorte('let PREV_MES = null;', '/* ── 17/11 (pedido do dono): FATURADO NO ANO'), cartao = recorte("(function(){\n      const MESES=['Janeiro'", ' +\n    cardFatAno(usaHist)');
    const mostra = async (d) => new Function('MOD', 'fetch', 'hojeSP', 'render', 'kpi', 'BRL', 'N', busca + '\nreturn carregarPrevisaoMes().then(() => ' + cartao + ');')('/x', async () => ({ json: async () => d }), () => '2026-12-15', () => {}, (c, i, l, v, s) => l + '|' + v + '|' + s, (x) => 'R$ ' + x, String);
    const inteiro = await mostra({ ok: true, truncado: false, totais: { faturamento: 1500 } }), cortado = await mostra({ ok: true, truncado: true, totais: { faturamento: 1500 } });
    assert.ok(/R\$ 3100/.test(inteiro) && /no ritmo atual/.test(inteiro), inteiro);
    assert.ok(!/R\$/.test(cortado) && /—/.test(cortado) && /<b>Dezembro<\/b> passou de 60 mil itens vendidos: não dá pra prever/.test(cortado), cortado);
  }

  terminou = true; process.exitCode = 0;
  console.log('ok — Plano de Compra: pedido sem situação ou sem quantidade é "não sei"; o repetido entre páginas conta uma vez; o SKU trocado é uma linha só, com um desconto do estoque; página parada tem prazo; histórico refeito no meio não dobra a venda; o líder é curva A; mês cortado não é projetado');
  process.exit(0);
})().catch((e) => { relogioReal(); console.log('FALHOU: ' + (e && e.stack || e)); terminou = true; process.exit(1); });
