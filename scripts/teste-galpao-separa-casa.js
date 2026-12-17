'use strict';
/* 17/12 — 🏠 A SEPARAÇÃO TIRA DA CASA PRIMEIRO (passo 6f3 do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pelas peças de produção
   (lib/galpao-separacao, lib/galpao-estoque e a rota lib/checkout/rotas-galpao-separacao com o arquivo da casa fixada de verdade —
   lib/galpao-casas-fixas): a casa fixada pelo admin vem antes das outras posições do mesmo tipo e o "de onde tem menos" vale depois;
   a casa que cobre não manda ninguém pra outra posição; a que não cobre, o resto pela regra de antes; a solta que não cobre ainda puxa
   a caixa fechada inteira, e abrir caixa é o último (a casa primeiro entre as que cobrem); sem casa, a casa sem o produto, a casa no
   "não tem aqui" ou o arquivo que não lê: a regra de antes (a separação nunca para por causa da casa). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-separa-casa-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const GFIX = require('../lib/galpao-casas-fixas');
const G = require('../lib/galpao-enderecos');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 17, 13, 0, 0);
const agora = () => (t += 1000);
const ok = (r, msg) => { assert.ok(r && r.ok, (msg || '') + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const ped = (id, itens) => ({ id, numero: String(id), marketplace: 'ml', itens });
const deOnde = (l, sku) => l.linhas.find((x) => String(x.sku).toUpperCase() === sku).pegar.map((p) => p.endereco + ':' + p.qtd + (p.por_caixa ? '/' + p.por_caixa : '')).join(',');

(async () => {
  /* um galpão de mentira por caso: a contagem, as listas e a casa fixada (casaFixa: a função que a rota passa) */
  let n = 0;
  const galpao = (casas, extra) => {
    const dir = path.join(tmp, 'g' + (++n));
    const e = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
    const s = GS.criar(Object.assign({ arquivo: path.join(dir, 'galpao-separacao.json'), estoque: e, ehDefeito: (c) => c === 'J-13-01-01',
      casaFixa: (k) => (casas && casas[k]) || null }, extra || {}));
    const contar = (endereco, sku, qtd, o) => ok(e.definir(Object.assign({ endereco, sku, qtd, quem: 'conta', agora: agora() }, o || {})));
    return { e, s, contar };
  };

  /* ═══ a casa cobre: tudo dela (antes, ia na de MENOS — a A-01 com 2 — e completava na casa) ═══ */
  { const g = galpao({ P1: 'A-01-01-02' });
    g.contar('A-01-01-01', 'P1', 2); g.contar('A-01-01-02', 'P1', 9);
    const L = ok(g.s.criarLista({ pedidos: [ped(1, [{ sku: 'p1', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
    assert.strictEqual(deOnde(L, 'P1'), 'A-01-01-02:3', 'a casa cobre: ninguém vai na outra');
    /* sem casa fixada (a mesma contagem): a regra de antes — da que tem menos */
    const h = galpao(null);
    h.contar('A-01-01-01', 'P1', 2); h.contar('A-01-01-02', 'P1', 9);
    assert.strictEqual(deOnde(ok(h.s.criarLista({ pedidos: [ped(1, [{ sku: 'P1', qtd: 3 }])], quem: 'ana', agora: agora() })).lista, 'P1'), 'A-01-01-01:2,A-01-01-02:1');
    /* a outra lista do mesmo produto: o que a 1ª reservou na casa sai do livre; o resto da casa primeiro, depois a de menos */
    const L2 = ok(g.s.criarLista({ pedidos: [ped(2, [{ sku: 'P1', qtd: 8 }])], quem: 'bia', agora: agora() })).lista;
    assert.strictEqual(deOnde(L2, 'P1'), 'A-01-01-02:6,A-01-01-01:2'); }

  /* ═══ a casa não cobre: ela toda, e o resto pela regra (de onde tem menos) ═══ */
  { const g = galpao({ P1: 'A-01-01-03' });
    g.contar('A-01-01-01', 'P1', 5); g.contar('A-01-01-02', 'P1', 1); g.contar('A-01-01-03', 'P1', 2);
    assert.strictEqual(deOnde(ok(g.s.criarLista({ pedidos: [ped(1, [{ sku: 'P1', qtd: 5 }])], quem: 'ana', agora: agora() })).lista, 'P1'), 'A-01-01-03:2,A-01-01-02:1,A-01-01-01:2'); }

  /* ═══ a casa sem o produto (ou na área de defeito): a regra de antes ═══ */
  { const g = galpao({ P1: 'B-09-01-01', P2: 'J-13-01-01' });
    g.contar('A-01-01-01', 'P1', 2); g.contar('A-01-01-02', 'P1', 9); g.contar('J-13-01-01', 'P2', 9); g.contar('A-01-02-01', 'P2', 1);
    const L = ok(g.s.criarLista({ pedidos: [ped(1, [{ sku: 'P1', qtd: 3 }, { sku: 'P2', qtd: 1 }])], quem: 'ana', agora: agora() })).lista;
    assert.deepStrictEqual([deOnde(L, 'P1'), deOnde(L, 'P2')], ['A-01-01-01:2,A-01-01-02:1', 'A-01-02-01:1'], 'a casa de defeito nunca (a área de defeito não é de onde tirar)'); }

  /* ═══ a casa que não responde direito: a regra de antes (a separação nunca para) ═══ */
  for (const ruim of [() => { throw new Error('disco'); }, () => 7, () => '', () => ({ codigo: 'A-01-01-02' })]) {
    const g = galpao(null, { casaFixa: ruim });
    g.contar('A-01-01-01', 'P1', 2); g.contar('A-01-01-02', 'P1', 9);
    assert.strictEqual(deOnde(ok(g.s.criarLista({ pedidos: [ped(1, [{ sku: 'P1', qtd: 3 }])], quem: 'ana', agora: agora() })).lista, 'P1'), 'A-01-01-01:2,A-01-01-02:1', String(ruim));
  }

  /* ═══ a 📦 caixa master: a casa primeiro entre as masters ═══ */
  { /* a solta não cobre (nenhuma solta): as caixas fechadas inteiras — da casa primeiro (antes: da que tem menos, a A-01) */
    const g = galpao({ CX: 'A-01-01-02' });
    g.contar('A-01-01-01', 'CX', 20, { master: true, por_caixa: 10 }); g.contar('A-01-01-02', 'CX', 30, { master: true, por_caixa: 10 });
    assert.strictEqual(deOnde(ok(g.s.criarLista({ pedidos: [ped(1, [{ sku: 'CX', qtd: 20 }])], quem: 'ana', agora: agora() })).lista, 'CX'), 'A-01-01-02:20/10', 'duas caixas fechadas da casa');
    /* abrir caixa: entre as que cobrem o resto numa caixa só, a casa primeiro */
    const h = galpao({ CX: 'A-01-01-02' });
    h.contar('A-01-01-01', 'CX', 10, { master: true, por_caixa: 10 }); h.contar('A-01-01-02', 'CX', 30, { master: true, por_caixa: 10 });
    assert.strictEqual(deOnde(ok(h.s.criarLista({ pedidos: [ped(1, [{ sku: 'CX', qtd: 4 }])], quem: 'ana', agora: agora() })).lista, 'CX'), 'A-01-01-02:4/10', 'abrir uma caixa da casa');
    const sem = galpao(null);
    sem.contar('A-01-01-01', 'CX', 10, { master: true, por_caixa: 10 }); sem.contar('A-01-01-02', 'CX', 30, { master: true, por_caixa: 10 });
    assert.strictEqual(deOnde(ok(sem.s.criarLista({ pedidos: [ped(1, [{ sku: 'CX', qtd: 4 }])], quem: 'ana', agora: agora() })).lista, 'CX'), 'A-01-01-01:4/10', 'sem casa: a de menos (antes)');
    /* a casa solta que não cobre, com a reserva em caixa fechada: a regra do 3b fica — 1 caixa fechada inteira + a casa no resto */
    const r = galpao({ CX: 'A-01-01-03' });
    r.contar('A-01-01-01', 'CX', 30, { master: true, por_caixa: 10 }); r.contar('A-01-01-03', 'CX', 3);
    assert.strictEqual(deOnde(ok(r.s.criarLista({ pedidos: [ped(1, [{ sku: 'CX', qtd: 12 }])], quem: 'ana', agora: agora() })).lista, 'CX'), 'A-01-01-01:10/10,A-01-01-03:2'); }

  /* ═══ "não tem aqui" na casa: ela fica marcada pra recontar e a lista vai pra outra ═══ */
  { const g = galpao({ P1: 'A-01-01-02' });
    g.contar('A-01-01-01', 'P1', 4); g.contar('A-01-01-02', 'P1', 9);
    const L = ok(g.s.criarLista({ pedidos: [ped(1, [{ sku: 'P1', qtd: 3 }])], quem: 'ana', agora: agora() })).lista;
    assert.strictEqual(deOnde(L, 'P1'), 'A-01-01-02:3');
    const r = ok(g.s.naoTem({ id: L.id, endereco: 'A-01-01-02', sku: 'P1', quem: 'ana', agora: agora() }));
    assert.deepStrictEqual(r.outras.map((p) => p.endereco + ':' + p.qtd), ['A-01-01-01:3']); }

  /* ═══ a rota: o arquivo da casa fixada DESTA empresa, de verdade ═══ */
  { G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 1, aptos: 2 }).enderecos, 'x');
    const dir = path.join(tmp, 'gira');
    let pedidos = [];
    const h = RS.criar({ prefixo: '/gira', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, readBody: async (req) => req.corpo,
      validarSessao: (c) => (c ? { nome: 'ana' } : null), CACHE_DIR: dir, empresaId: 'girassol', agora, ehDefeito: () => false,
      montarSeparacaoPorPedido: () => ({ ok: true, pedidos }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: { ok: false } }), erroDaPlanta: () => null });
    const criarLista = async () => { const res = {}; await h({ headers: { cookie: 'u' }, corpo: {} }, res, new URL('http://x/gira/separar-criar'), 'POST'); return res; };
    const est = GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') });
    ok(est.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 2, quem: 'conta', agora: agora() }));
    ok(est.definir({ endereco: 'A-01-01-02', sku: 'P1', qtd: 9, quem: 'conta', agora: agora() }));
    ok(GFIX.gravar(GFIX.arquivo(dir), { sku: 'p1', codigo: 'A-01-01-02', quem: 'diego', agora: agora() }));
    pedidos = [ped(9001, [{ sku: 'P1', qtd: 3 }])];
    let r = await criarLista();
    assert.deepStrictEqual([r.st, deOnde(r.corpo.lista, 'P1')], [200, 'A-01-01-02:3'], 'a lista de verdade tira da casa fixada');
    /* o arquivo que não lê: a lista sai pela regra de antes (nunca trava) */
    fs.writeFileSync(GFIX.arquivo(dir), '{x');
    pedidos = [ped(9002, [{ sku: 'P1', qtd: 2 }])];
    r = await criarLista();
    assert.deepStrictEqual([r.st, deOnde(r.corpo.lista, 'P1')], [200, 'A-01-01-01:2'], 'sem a casa: de onde tem menos (a A-01-01-02 já tem 3 reservados: 6 livres)'); }

  _fim = true;
  console.log('ok — 🏠 a separação tira da casa primeiro: a casa que cobre leva tudo; a que não cobre, o resto de onde tem menos; a caixa fechada e o abrir com a casa primeiro (o 3b fica); sem casa, a casa sem o produto ou de defeito, o "não tem aqui" e o arquivo que não lê: a regra de antes');
})().catch((e) => { console.error(e); process.exit(1); });
