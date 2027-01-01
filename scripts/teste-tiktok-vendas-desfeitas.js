'use strict';
/* scripts/teste-tiktok-vendas-desfeitas.js — A VENDA DO TIKTOK QUE FOI DESFEITA SAI DA CONTA NO DIA DA VENDA (01/01/2027, lib/tiktok-vendas-desfeitas), com o código de produção, um extrato e um histórico
   de mentira. O caso: 29 de 32 devolvidas ou canceladas de uma amostra ainda contavam como venda cheia. O dono: "Dashboard faz sair no dia então". Números e pedidos inventados.
     A  as linhas do extrato viram as somas da venda; o que é devolvida inteira, em parte, cancelada, indenizada, e o que não se sabe;
     B  a rodada: só pergunta a situação de quem falta; a desfeita sai do histórico com a marca antes; a parcial, a que não se sabe e a boa ficam; a que voltou a valer volta;
     C  o que ela custou: no card do TikTok, no dia da venda, uma vez só, com o que ele pagou à loja e o produto que se perdeu;
     D  TikTok fora do ar, arquivo que não se lê, extrato da regra antiga: nada sai nem volta por falta de resposta;
     E  ligada nas três empresas: a madrugada, o deploy, a rota (só com a chave), a tela do conector, e o topo do dashboard desconta. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const RAIZ = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tkdesf-')); process.env.TIKTOK_CACHE_DIR = dir; process.env.ADMIN_KEY = 'chave-teste';
const V = require('../lib/tiktok-vendas-desfeitas'), C = require('../lib/tiktok-custo-devolucoes');
const AGORA = Date.parse('2027-01-01T15:00:00Z'), seg = (d) => Date.parse(d + 'T12:00:00-03:00') / 1000, grava = (n, v) => fs.writeFileSync(path.join(dir, n), typeof v === 'string' ? v : JSON.stringify(v)), le = (n) => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
const P = (n) => '5840000000000' + String(1000 + n);
/* as linhas do extrato, como a coleta as guarda */
const venda = (receita, repasse, x) => Object.assign({ tipo: 'ORDER', receita, repasse, fee: 0, rc: 0 }, x), estorno = (receita, repasse, rc) => ({ tipo: 'ORDER', receita: -receita, repasse, fee: 0, rc });
const ped = (dia, ...l) => ({ criado_em: seg(dia), lanc: Object.fromEntries(l.map((x, i) => ['e' + i + ':' + i, x])) });

/* ═══ A ═══ */
{ const c = (...l) => V.contasDe(ped('2026-08-01', ...l)), t = (situacao, extrato, mais) => V.classificar(Object.assign({ situacao, extrato }, mais));
  assert.deepStrictEqual(c(venda(100, 86), estorno(100, -92.5, 100)), { vendida: 100, estornada: 100, ficou: 0, devolvido: 100, recebido: -6.5, inteiro: true });
  assert.deepStrictEqual(c(venda(0, -5.99, { rc: 59.9 })), { vendida: 0, estornada: 0, ficou: 0, devolvido: 59.9, recebido: -5.99, inteiro: true }, 'reembolsada antes de ser paga: uma linha só, sem receita');
  assert.deepStrictEqual(c(venda(100, 86), estorno(30, -26, 0)), { vendida: 100, estornada: 30, ficou: 70, devolvido: 30, recebido: 60, inteiro: true }, 'o estorno que não diz o reembolso vale pela receita que tirou');
  assert.deepStrictEqual(c(venda(0.1, 0.1), venda(0.2, 0.2), estorno(0.3, -0.31, 0.3)), { vendida: 0.3, estornada: 0.3, ficou: 0, devolvido: 0.3, recebido: -0.01, inteiro: true }, 'centavo, e não resto de conta do computador');
  assert.deepStrictEqual([V.contasDe(null).inteiro, V.contasDe({}).inteiro, V.contasDe({ lanc: {} }).inteiro, V.contasDe(Object.assign(ped('2026-08-01', venda(1, 1)), { formato_antigo: true })).inteiro], [false, false, false, false]);
  const volta = c(venda(100, 86), estorno(100, -92, 100)), parte = c(venda(100, 86), estorno(30, -26, 30)), zero = c(venda(0, 0, { rc: 50 })), soVenda = c(venda(100, 86)), soEstorno = c(estorno(100, -92, 100)), nada = c(venda(0, 0));
  assert.deepStrictEqual([t('COMPLETED', volta), t('CANCELLED', volta), t('COMPLETED', zero), t('CANCELLED', zero), t('COMPLETED', parte), t('CANCELLED', null), t('CANCELLED', soVenda), t('COMPLETED', soVenda), t(null, soVenda), t('IN_TRANSIT', null)],
    ['desfeita', 'cancelada', 'desfeita', 'cancelada', 'parcial', 'cancelada', 'nao_fecha', 'normal', 'normal', 'normal']);
  assert.deepStrictEqual([t(null, volta), t(null, null), V.classificar(null), t('COMPLETED', soEstorno), t('CANCELLED', soEstorno), t('COMPLETED', Object.assign({}, volta, { inteiro: false })), t('COMPLETED', nada)],
    ['sem_resposta', 'sem_resposta', 'sem_resposta', 'incompleta', 'incompleta', 'incompleta', 'sem_receita'], 'não sei ≠ voltou');
  assert.deepStrictEqual([t('CANCELLED', zero, { compensou: 50 }), t('COMPLETED', zero, { compensou: 25 }), t('COMPLETED', zero, { compensou: 24.99 }), t('CANCELLED', null, { compensou: 1 }), t('COMPLETED', parte, { compensou: 99 })], ['indenizada', 'indenizada', 'desfeita', 'indenizada', 'parcial']);
  assert.deepStrictEqual([V.custoDe({ situacao: 'COMPLETED', extrato: volta, produto: 40 }), V.custoDe({ situacao: 'CANCELLED', extrato: null }), V.custoDe({ situacao: 'CANCELLED', extrato: c(venda(0, 11.92, { rc: 100 })), compensou: 99.8, produto: 40 }), V.custoDe({ situacao: 'COMPLETED', extrato: zero, avulso: -3, compensou: 4 })],
    [6, 0, -71.72, -1], 'o que ele cobrou; nada; o que sobrou depois do produto perdido; e o ajuste avulso'); }

/* ═══ o histórico e o TikTok de mentira ═══ */
const financeiro = (emp, pedidos, x) => grava('_tiktok_financeiro_' + emp + '.json', Object.assign({ formato: 3, ok_em: '2026-12-31T08:00:00.000Z', atualizado: '2026-12-31T08:00:00.000Z', extratos: { e0: { id: 'e0', quando: seg('2026-01-02') } }, pedidos }, x));
const ajustes = (emp, l) => grava('_tiktok_sem_pagamento_' + emp + '.json', { ajustes: Object.fromEntries(l.map((a, i) => ['a' + i, { tipo: a[0], pedido: a[1], valor: a[2] }])) });
function mundo(emp, linhas, situacao, op) {
  const M = { banco: linhas.map(([n, dia, valor, custo, rot], i) => ({ id: i + 1, empresa: emp + (rot || ''), canal: 'tiktok', numero_loja: P(n), data_venda: dia, valor_nota: valor, custo })), situacao, perguntas: [], diario: [], relogio: AGORA }; const o = op || {};
  const acha = (q) => { const e = /empresa=(?:in\.\(([^)]*)\)|eq\.([^&]*))/.exec(q), l = (e[1] || e[2]).split(',').map(decodeURIComponent), n = /numero_loja=in\.\(([^)]*)\)/.exec(q); assert.ok(l.every((x) => x === emp || x.startsWith(emp + '~')) && q.includes('canal=eq.tiktok'), 'só esta empresa, só o TikTok: ' + q); return M.banco.filter((x) => l.includes(x.empresa) && (!n || n[1].split(',').includes(x.numero_loja))); };
  M.onde = () => { const r = {}; for (const x of M.banco) (r[x.empresa] = r[x.empresa] || new Set()).add(Number(x.numero_loja.slice(-4)) - 1000); return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, [...v].sort((a, b) => a - b)])); };
  M.peca = V.criar({ empresa: emp, conectada: () => !o.desligada, agora: () => M.relogio, espera: async () => {},
    chamar: async (cam, p, _o, conta) => { assert.deepStrictEqual([cam, conta], ['/order/202309/orders', emp]); const ids = p.ids.split(','); assert.ok(ids.length <= 50); M.perguntas.push(ids.map((x) => Number(x.slice(-4)) - 1000)); if (M.cai) return M.cai; return { ok: true, http: 200, corpo: { code: 0, data: { orders: ids.filter((x) => M.situacao[Number(x.slice(-4)) - 1000]).map((x) => ({ id: x, status: M.situacao[Number(x.slice(-4)) - 1000], recipient_address: { name: 'Fulana de Tal' } })) } } }; },
    marcas: o.semMarcas ? undefined : { marcar: (l, t) => { if (M.marcaCai) throw new Error('disco cheio'); M.diario.push(['marcar', t, l.length]); }, desmarcar: (l) => M.diario.push(['desmarcar', l.length]), limparCache: () => M.diario.push(['cache']) },
    supaReq: async (e, metodo, q, corpo) => { assert.strictEqual(e, emp); if (M.semBanco) return { ok: false, status: 503 }; const l = acha(q);
      if (metodo === 'GET') { const de = /data_venda=gte\.([\d-]+)/.exec(q), ate = /data_venda=lte\.([\d-]+)/.exec(q), off = Number((/offset=(\d+)/.exec(q) || [])[1] || 0); return { ok: true, body: JSON.stringify(l.filter((x) => !de || (x.data_venda >= de[1] && x.data_venda <= ate[1])).slice(off, off + 1000)) }; }
      assert.ok(/numero_loja=in\./.test(q), 'nunca mexe na empresa inteira'); M.diario.push([metodo]); if (M.escritaCai) return { ok: false, status: 400, body: '{}' };
      if (metodo === 'DELETE') { M.banco = M.banco.filter((x) => !l.includes(x)); return { ok: true, body: '' }; } for (const x of l) Object.assign(x, corpo); return { ok: true, body: JSON.stringify(l) }; } });
  return M;
}

(async () => {
  for (const emp of ['girassol', 'good', 'amb']) {
    /* ═══ B ═══ */
    const E = {
      [P(1)]: ped('2026-08-01', venda(100, 86)), [P(2)]: ped('2026-08-02', venda(100, 86), estorno(100, -92.5, 100)), [P(3)]: ped('2026-08-03', venda(0, 0, { rc: 50 })), [P(4)]: ped('2026-08-04', venda(0, 11.92, { rc: 200 })),
      [P(5)]: ped('2026-08-05', venda(100, 86), estorno(30, -26, 30)), [P(6)]: ped('2026-08-06', estorno(80, -75, 80)), [P(7)]: ped('2026-08-07', venda(0, 0, { rc: 20 })), [P(20)]: ped('2026-08-20', venda(40, 35), estorno(40, -38, 40)), [P(21)]: ped('2024-01-01', venda(0, -3, { rc: 9 })), [P(22)]: ped('2026-08-22', venda(0, 0, { rc: 70 })), [P(23)]: ped('2026-08-23', venda(0, 0)) };
    financeiro(emp, E); ajustes(emp, [['LOGISTICS_REIMBURSEMENT', P(4), 19980], ['PLATFORM_PENALTY', P(2), -150], ['BILL_PAYMENT_(NEGATIVE_BALANCE)', P(2), 9900], ['LOGISTICS_REIMBURSEMENT', P(22), 7000], ['LOGISTICS_REIMBURSEMENT', '', 500]]);
    const S = { 2: 'COMPLETED', 3: 'CANCELLED', 4: 'CANCELLED', 6: 'COMPLETED', 8: 'IN_TRANSIT', 9: 'CANCELLED', 20: 'COMPLETED', 22: 'CANCELLED' };
    const M = mundo(emp, [[1, '2026-08-01', 100, 40], [2, '2026-08-02', 60, 25], [2, '2026-08-02', 40, 15], [3, '2026-08-03', 50, 20], [4, '2026-08-04', 200, 90], [5, '2026-08-05', 100, 40], [6, '2026-08-06', 80, 30], [7, '2026-08-07', 20, 8], [8, '2026-12-20', 30, 10], [9, '2026-12-21', 35, 12], [10, '2026-12-22', 45, 15]], S);
    M.banco.push({ id: 99, empresa: emp, canal: 'tiktok', numero_loja: '', data_venda: '2026-08-01', valor_nota: 9, custo: 1 });
    assert.strictEqual(M.peca.jaRodou(), false); const t = await M.peca.rodar(); M.banco.pop();
    assert.strictEqual(t, '10 venda(s) do TikTok conferida(s) pelo extrato, 10 pela situação do pedido · guardadas: 2 cancelada(s) · 2 devolvida(s) inteira(s) · 2 que o TikTok indenizou · 1 devolvida(s) em parte · 1 com o extrato incompleto · 1 sem resposta do TikTok · 2 delas nunca estiveram no dashboard · 4 saíram do faturamento e do lucro');
    assert.deepStrictEqual(M.onde(), { [emp]: [1, 5, 6, 7, 8, 10], [emp + '~devolvida']: [2], [emp + '~cancelada']: [3, 9], [emp + '~indenizada']: [4] }, 'a boa, a parcial, a que não se sabe e a que está a caminho ficam');
    assert.deepStrictEqual(M.perguntas.map((l) => l.sort((a, b) => a - b)), [[2, 3, 4, 6, 7, 8, 9, 10, 20, 22]], 'a boa e a parcial não são perguntadas');
    assert.deepStrictEqual(M.diario.filter((x) => x[0] === 'marcar' || x[0] === 'cache' || x[0] === 'PATCH').map((x) => x.slice(0, 2).join(' ')), ['marcar Devolvida no TikTok', 'PATCH', 'marcar Cancelado no TikTok', 'PATCH', 'marcar Indenizada pelo TikTok', 'PATCH', 'cache'], 'a marca sempre antes de mexer na linha');
    const A = '_tiktok_vendas_desfeitas_' + emp + '.json', G = le(A).vendas; assert.ok(!/Fulana/.test(fs.readFileSync(path.join(dir, A), 'utf8')), 'o nome de quem comprou não vai pro disco');
    assert.deepStrictEqual([G[P(2)].saiu, G[P(2)].produto, G[P(2)].avulso, G[P(2)].compensou, G[P(20)].sem_linha, G[P(1)], G[P(8)], G[P(10)], G[P(21)], G[P(23)]], [100, 40, -1.5, undefined, true, undefined, undefined, undefined, undefined, undefined], 'as duas linhas da venda somam; o acerto de saldo devedor não é dela; a boa, a que está a caminho, a de 2024 e a sem reembolso e sem linha não são guardadas');
    /* ═══ C ═══ */
    const nc = (a, b) => { const x = V.naConta(emp, a, b); return [x.vendas.map((v) => [Number(v.pedido.slice(-4)) - 1000, v.tipo, v.valor, v.custo, v.compensou]).sort((p, q) => p[0] - q[0]), x.pedidos.size]; };
    assert.deepStrictEqual(nc(), [[[2, 'desfeita', 100, 8, 0], [3, 'cancelada', 50, 0, 0], [4, 'indenizada', 200, -121.72, 199.8], [9, 'cancelada', 35, 0, 0], [20, 'desfeita', 0, 3, 0]], 5], 'a que nunca esteve no dashboard só tem o custo; a indenizada que nunca esteve lá não entra: não se sabe o custo do produto');
    assert.deepStrictEqual([nc('2026-08-03', '2026-08-04')[0].map((x) => x[0]), nc('2026-12-21', '2026-12-21')[0].map((x) => x[0])], [[3, 4], [9]], 'pelo dia da venda');
    grava('_tiktok_devolucoes_' + emp + '.json', { ok_em: '2026-12-31T08:00:00.000Z', varreu_desde: '2026-01-01T00:00:00.000Z', devolucoes: { d2: { order_id: P(2), status: 'COMPLETE', criado_em: seg('2026-08-20') }, d5: { order_id: P(5), status: 'COMPLETE', criado_em: seg('2026-08-21') }, d20: { order_id: P(20), status: 'COMPLETE', criado_em: seg('2026-08-25') } } });
    { const F = JSON.parse(JSON.stringify(E)); Object.assign(F[P(5)], { receita: 100, repasse: 86, ajustes_depois: -26, reembolso_cliente: 30, frete_devolucao: 0 }); Object.assign(F[P(2)], { receita: 100, repasse: 86, ajustes_depois: -92.5, tarifa_devolvida: 3, reembolso_cliente: 100 }); financeiro(emp, F);
      const r = C.responderCusto({ loja: emp, de: '2026-08-01', ate: '2026-08-31' }); assert.deepStrictEqual([r.http, r.corpo.ok, r.corpo.vendas_devolvidas, r.corpo.debito_extrato, r.corpo.frete_devolucao_loja, r.corpo.pedidos_afetados, r.corpo.custo_total], [200, true, { quantidade: 4, valor: 350, custo: -110.72, compensou: 199.8 }, -26, 0, 1, -84.72], 'o débito da que saiu não conta de novo; o da parcial, que ficou, conta');
      assert.deepStrictEqual(C.responderCusto({ loja: emp, de: '2026-12-01', ate: '2026-12-31' }).corpo.vendas_devolvidas, { quantidade: 1, valor: 35, custo: 0, compensou: 0 }); financeiro(emp, E); }
    /* o frete da volta que a loja pagou e o extrato não traz (Codex #2687): entra no custo da que saiu; se o extrato já o tem, não dobra; o da devolução cancelada não conta */
    { const D = le('_tiktok_devolucoes_' + emp + '.json'); D.devolucoes.d2.frete_devolucao_vendedor = 7; Object.assign(D.devolucoes, { d2b: { order_id: P(2), status: 'COMPLETE', frete_devolucao_vendedor: 1.5 }, d3: { order_id: P(3), status: 'COMPLETE', frete_devolucao_vendedor: 9 }, d9: { order_id: P(9), status: 'RETURN_OR_REFUND_REQUEST_CANCEL', frete_devolucao_vendedor: 50 } }); grava('_tiktok_devolucoes_' + emp + '.json', D);
      const com = JSON.parse(JSON.stringify(E)); com[P(3)].lanc['e0:0'].fd = 9; financeiro(emp, com); await M.peca.rodar(); const p = V.naConta(emp).pedidos; assert.deepStrictEqual([p.get(P(2)), p.get(P(3)), p.get(P(9))], [16.5, 0, 0]);
      assert.strictEqual(C.responderCusto({ loja: emp, de: '2026-08-01', ate: '2026-08-31' }).corpo.vendas_devolvidas.custo, -102.22);
      for (const k of Object.keys(D.devolucoes)) delete D.devolucoes[k].frete_devolucao_vendedor; D.devolucoes.d2.frete_devolucao_vendedor = 0.5; grava('_tiktok_devolucoes_' + emp + '.json', D); financeiro(emp, E); await M.peca.rodar(); assert.strictEqual(V.naConta(emp).pedidos.get(P(2)), 8.5, 'o valor mais novo vale');
      /* corrigido pra zero, ou a devolução cancelada: sai; o arquivo que sumiu não é correção, e o que se sabia fica (Codex #2687) */
      const ve = async (dev) => { if (dev) grava('_tiktok_devolucoes_' + emp + '.json', { ok_em: 'x', devolucoes: { d2: Object.assign({ order_id: P(2), status: 'COMPLETE', criado_em: seg('2026-08-20') }, dev) } }); else fs.unlinkSync(path.join(dir, '_tiktok_devolucoes_' + emp + '.json')); await M.peca.rodar(); return V.naConta(emp).pedidos.get(P(2)); };
      assert.deepStrictEqual([await ve({ frete_devolucao_vendedor: 7 }), await ve(null), await ve({ frete_devolucao_vendedor: 0 }), await ve({ frete_devolucao_vendedor: 7 }), await ve({ frete_devolucao_vendedor: 7, status: 'CANCELLED' })], [15, 15, 8, 15, 8]);
      const AJ = '_tiktok_sem_pagamento_' + emp + '.json', aj = le(AJ); fs.unlinkSync(path.join(dir, AJ)); await M.peca.rodar(); const sem = V.naConta(emp).pedidos.get(P(4)); grava(AJ, { ajustes: {} }); await M.peca.rodar(); const zerou = V.naConta(emp).pedidos.get(P(4)), onde4 = M.onde()[emp + '~cancelada']; grava(AJ, aj); await M.peca.rodar(); assert.deepStrictEqual([sem, zerou, onde4, M.onde()[emp + '~indenizada']], [-121.72, -11.92, [3, 4, 9], [4]], 'os ajustes, igual'); }
    /* a noite seguinte: o que terminou não é perguntado, e nada muda */
    M.perguntas.length = 0; M.diario.length = 0; const t2 = await M.peca.rodar(); assert.ok(!/saíram|voltaram/.test(t2), t2); assert.deepStrictEqual(M.perguntas.map((l) => l.sort((a, b) => a - b)), [[7, 8, 10]], 'só quem ainda não terminou'); assert.ok(!M.diario.some((x) => x[0] === 'cache' || x[0] === 'PATCH'));
    /* a linha que o backfill trouxe de volta sai de novo, sem dobrar */
    M.banco.push({ id: 50, empresa: emp, canal: 'tiktok', numero_loja: P(3), data_venda: '2026-08-03', valor_nota: 50, custo: 21 }); await M.peca.rodar(); assert.deepStrictEqual([M.onde()[emp + '~cancelada'], M.banco.filter((x) => x.numero_loja === P(3)).length, le(A).vendas[P(3)].produto], [[3, 9], 1, 21]);
    /* o custo corrigido depois chega na que saiu */
    M.banco.find((x) => x.numero_loja === P(4)).custo = 95; await M.peca.rodar(); assert.strictEqual(V.naConta(emp).pedidos.get(P(4)), -116.72);
    /* ganhou a disputa: o TikTok devolveu a receita, e a venda volta; a que era inteira e virou parcial também; a cancelada que foi compensada depois muda de rótulo */
    E[P(2)].lanc.x = venda(100, 90); E[P(20)].lanc.x = venda(40, 30); financeiro(emp, E); ajustes(emp, [['LOGISTICS_REIMBURSEMENT', P(4), 19980], ['LOGISTICS_REIMBURSEMENT', P(3), 5000], ['LOGISTICS_REIMBURSEMENT', P(22), 7000]]); M.situacao[7] = 'COMPLETED'; M.diario.length = 0;
    const t3 = await M.peca.rodar(); assert.ok(/ · 2 saíram do faturamento e do lucro · 2 voltaram pra conta$/.test(t3), t3);
    assert.deepStrictEqual(M.onde(), { [emp]: [1, 2, 5, 6, 8, 10], [emp + '~cancelada']: [9], [emp + '~indenizada']: [3, 4], [emp + '~devolvida']: [7] }); assert.ok(V.naConta(emp).pedidos.size === 4 && !V.naConta(emp).pedidos.has(P(2)) && le(A).vendas[P(2)].fora === undefined);
    const T = V.paraTela(emp); assert.ok(T.inteira && T.ok && !/AINDA/.test(T.leia)); assert.deepStrictEqual(T.vendas.slice(0, 2).map((v) => [v.pedido, v.tipo, v.fora, v.custo]), [[P(9), 'cancelada', '~cancelada', 0], [P(22), 'indenizada', undefined, -70]]);
  }

  /* ═══ D ═══ */
  { const E = { [P(1)]: ped('2026-08-01', venda(0, 0, { rc: 50 })), [P(2)]: ped('2026-08-02', venda(0, 0, { rc: 50 })) }; financeiro('good', E); ajustes('good', []); fs.writeFileSync(V.arquivo('good'), '{');
    const M = mundo('good', [[1, '2026-08-01', 50, 20], [2, '2026-08-02', 50, 20], [3, '2026-12-28', 50, 20]], { 1: 'COMPLETED', 2: 'COMPLETED', 3: 'IN_TRANSIT' }); M.cai = { ok: false, http: 500 };
    const t = await M.peca.rodar(); assert.ok(/^PARCIAL: 3 venda/.test(t) && / · parei: TikTok não respondeu: HTTP 500$/.test(t), t); assert.deepStrictEqual([M.onde(), M.peca.jaRodou()], [{ good: [1, 2, 3] }, false], 'sem a situação, não sai ninguém'); assert.ok(/AINDA NÃO TERMINOU/.test(V.paraTela('good').leia));
    M.cai = { ok: false, http: 429 }; await M.peca.rodar(); assert.strictEqual(M.perguntas.length, 1 + 4, 'o limite de chamadas: espera e pede de novo');
    /* a escrita que cai no meio: a marca foi posta e a linha não saiu; a próxima termina */
    M.cai = null; M.escritaCai = true; await assert.rejects(() => M.peca.rodar(), /não aceitou a mudança/); assert.deepStrictEqual(M.onde(), { good: [1, 2, 3] }); assert.strictEqual(le('_tiktok_vendas_desfeitas_good.json').vendas[P(1)].marcada, '~devolvida'); assert.strictEqual(V.naConta('good').pedidos.size, 0, 'a que não saiu não tem custo contado');
    M.escritaCai = false; M.marcaCai = true; await assert.rejects(() => M.peca.rodar(), /disco cheio/); assert.deepStrictEqual(M.onde(), { good: [1, 2, 3] }, 'sem a marca a venda não sai'); M.marcaCai = false; await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { good: [3], 'good~devolvida': [1, 2] }); assert.strictEqual(M.peca.jaRodou(), true);
    /* o TikTok mudo, ou o extrato que sumiu do disco: quem saiu continua fora, com o custo */
    M.cai = { ok: false, http: 500 }; financeiro('good', {}); await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { good: [3], 'good~devolvida': [1, 2] }); assert.strictEqual(V.naConta('good').pedidos.size, 2);
    /* o arquivo daqui se perdeu: com o TikTok mudo, ninguém volta por falta de resposta; com ele de volta, o banco diz quem está fora, e o extrato, por quê */
    financeiro('good', E); fs.unlinkSync(V.arquivo('good')); await M.peca.rodar(); assert.deepStrictEqual([M.onde(), V.paraTela('good').resumo], [{ good: [3], 'good~devolvida': [1, 2] }, { sem_resposta: 2 }]);
    M.cai = null; fs.unlinkSync(V.arquivo('good')); const r = await M.peca.rodar(); assert.ok(!/saíram|voltaram/.test(r), r); assert.deepStrictEqual([M.onde(), V.naConta('good').pedidos.size], [{ good: [3], 'good~devolvida': [1, 2] }, 2]);
    /* e se a prova mudou enquanto ele estava perdido, a venda volta */
    fs.unlinkSync(V.arquivo('good')); financeiro('good', Object.assign({}, E, { [P(1)]: ped('2026-08-01', venda(50, 44)) })); await M.peca.rodar(); assert.deepStrictEqual(M.onde(), { good: [1, 3], 'good~devolvida': [2] }); assert.deepStrictEqual(M.diario.filter((x) => x[0] === 'desmarcar'), [['desmarcar', 1]]);
    /* o que não se lê não é "nenhuma": para, e ninguém muda de lugar */
    for (const n of ['_tiktok_financeiro_good.json', '_tiktok_sem_pagamento_good.json', '_tiktok_devolucoes_good.json']) { const era = le(n); grava(n, '{'); await assert.rejects(() => M.peca.rodar(), new RegExp('não li ' + n)); grava(n, era); } M.semBanco = true; await assert.rejects(() => M.peca.rodar(), /não li o histórico \(503\)/); M.semBanco = false;
    financeiro('good', E, { formato: 2 }); assert.strictEqual(await M.peca.rodar(), 'PULADO: o extrato do TikTok guardado ainda é o da regra antiga'); fs.unlinkSync(path.join(dir, '_tiktok_financeiro_good.json')); assert.strictEqual(await M.peca.rodar(), 'PULADO: o extrato do TikTok ainda não foi lido'); assert.deepStrictEqual(M.onde(), { good: [1, 3], 'good~devolvida': [2] });
    financeiro('good', E); const [a, b] = await Promise.all([M.peca.rodar(), M.peca.rodar()]); assert.ok(!/^PULADO/.test(a) && /^PULADO: já está rodando/.test(b), a + ' | ' + b);
    const N = mundo('good', [[1, '2026-08-01', 50, 20]], { 1: 'COMPLETED' }, { semMarcas: true }); await N.peca.rodar(); assert.deepStrictEqual(N.onde(), { good: [1] }, 'sem as marcas, só a prova');
    assert.deepStrictEqual([mundo('good', [], {}, { desligada: true }).peca.ligado(), mundo('good', [], {}).peca.ligado(), mundo('good', [], {}, { desligada: true }).peca.jaRodou()], [false, true, true]); assert.throws(() => V.criar({ empresa: 'x' }), /falta supaReq/); }

  /* ═══ E ═══ */
  const fonte = (a) => fs.readFileSync(path.join(RAIZ, a), 'utf8');
  assert.ok(/agendas\.depoisDe\('depois-do-deploy\.vendas-desfeitas-do-tiktok', 3 \* 60000, \(\) => require\('\.\/lib\/tiktok-vendas-desfeitas'\)\.depoisDoDeploy\(\)/.test(fonte('index.js')));
  { const n = fonte('lib/checkout/noturna-empresa.js'), fin = n.indexOf("etapa('financeiro do TikTok"), aj = n.indexOf("etapa('vendas do TikTok sem pagamento'"), d = n.indexOf("etapa('vendas desfeitas do TikTok', () => ctx.desfeitasTikTok.rodar())"); assert.ok(fin > 0 && aj > fin && d > aj, 'depois do extrato e dos ajustes da mesma madrugada'); }
  assert.strictEqual(require('../lib/conector-leitura-telas').TELAS.tiktok_vendas_desfeitas.rota, 'tiktok-vendas-desfeitas');
  { const { criarRotasComuns, PECAS } = require('../lib/checkout/rotas-comuns'); financeiro('amb', { [P(1)]: ped('2026-08-01', venda(0, 0, { rc: 50 })) }); await mundo('amb', [[1, '2026-08-01', 50, 20]], { 1: 'COMPLETED' }).peca.rodar();
    const o = { prefixo: '/x', tag: 'X', empresa: 'amb' }, resp = []; for (const k of PECAS) o[k] = () => undefined; o.lerChaveAdmin = (r) => r.headers.k; o.validarSessao = (c) => c || null; o.ehAdmin = (s) => s === 'chefe'; o.json = (res, st, b) => resp.push([st, b]); const R = criarRotasComuns(o), pede = async (rota, h) => { resp.length = 0; await R.handle({ method: 'GET', headers: h }, {}, '/x/' + rota, 'GET', new URL('http://x/x/' + rota + '?de=2026-08-01&ate=2026-08-31')); return resp[0]; };
    for (const h of [{}, { k: 'errada' }, { cookie: 'estoquista' }]) assert.deepStrictEqual(await pede('tiktok-vendas-desfeitas', h), [404, { error: 'not found' }], 'só admin'); for (const h of [{ k: 'chave-teste' }, { cookie: 'chefe' }]) { const r = await pede('tiktok-vendas-desfeitas', h); assert.ok(r[0] === 200 && r[1].ok && r[1].vendas.some((v) => v.pedido === P(1) && v.fora === '~devolvida'), JSON.stringify(r).slice(0, 300)); } }
  /* a empresa que não vende no TikTok não tem despesa faltando; a conectada sem a coleta, sim */
  assert.deepStrictEqual([C.responderCusto({ loja: 'nova', conectada: () => false }).corpo.sem_canal, C.responderCusto({ loja: 'nova', conectada: () => true }).corpo.sem_canal, C.responderCusto({ loja: 'nova', conectada: () => { throw new Error('x'); } }).corpo.sem_canal], [true, undefined, undefined]);
  /* o quadro do TikTok */
  { const H = require('./_tela-empresa').lerTela('lib/checkout/painel/dashboard.html'), i = H.indexOf('function desenharDespesasTikTok(d){'), j = H.indexOf('async function carregarDespesasShopee(){', i); assert.ok(i > 0 && j > i);
    const tela = (d) => { const el = {}; new Function('document', 'BRL', 'N', H.slice(i, j) + '\nreturn desenharDespesasTikTok;')({ getElementById: () => el }, (v) => 'R$ ' + Number(v).toFixed(2), String)(d); return el.innerHTML; }, com = tela({ custo_total: 21.5, debito_extrato: -10, vendas_devolvidas: { quantidade: 2, valor: 160, custo: 11.5, compensou: 7 } });
    assert.ok(com.includes('<b>2</b> vendas deste período voltaram ou foram canceladas (R$ 160.00): já estão fora do faturamento e do lucro, no dia da venda. Aqui fica só o que custaram. Já descontados R$ 7.00 que o TikTok pagou à loja por elas.') && com.includes('Vendas que voltaram</div><div style="font-size:16px;color:#f472b6"><b>R$ 11.50</b>') && com.includes('<b>R$ 21.50</b>'), com);
    const uma = tela({ custo_total: 0, vendas_devolvidas: { quantidade: 1, valor: 9, custo: 0, compensou: 0 } }); assert.ok(uma.includes('<b>1</b> venda deste período voltou ou foi cancelada (R$ 9.00)') && !uma.includes('pagou à loja por elas.'), uma); assert.ok(!/fora do faturamento/.test(tela({ custo_total: 0 }))); assert.ok(/⚠ cache ausente/.test(tela({ indisponivel: 'cache ausente', custo_total: null }))); }
  console.log('✓ teste-tiktok-vendas-desfeitas: a venda devolvida, cancelada ou indenizada do TikTok sai da conta no dia dela, pelo extrato; o que custou entra uma vez; e o que não se sabe fica como está');
})().catch((e) => { console.error(e); process.exit(1); });
