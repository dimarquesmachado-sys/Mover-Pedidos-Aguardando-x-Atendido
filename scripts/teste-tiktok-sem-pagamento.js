'use strict';
/* 30/12/2026 — a venda antiga do TikTok sem pagamento: o que houve com ela, e a compensação que vem como ajuste, sem o número do pedido no lugar de sempre (lib/tiktok-sem-pagamento). O dono, de uma
   amostra que a transportadora perdeu: "deveria ter um reembolso ou algo do tipo". A: o veredito · B: os ajustes · C: as vendas, do histórico ao que fica guardado · D: a rotina. Tudo inventado. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tsp-')); process.env.TIKTOK_CACHE_DIR = DIR; process.env.ROTINAS_DEPLOY_FILE = path.join(DIR, 'deploy.json');
const T = require('../lib/tiktok-sem-pagamento');
let acabou = false; process.on('exit', (c) => { if (!c) assert.ok(acabou, 'o teste parou no meio'); });
const AGORA = Date.parse('2026-12-30T12:00:00Z'), seg = (d) => Date.parse(d + 'T12:00:00Z') / 1000, P = (n) => '58600000000000' + String(n).padStart(4, '0');

(async () => {
  /* ═══ A ═══ */
  { const v = (p, c) => T.julgar(p, c || 0).veredito, perdida = { status: 'CANCELLED', cancel_reason: 'Pacote perdido', cancellation_initiator: 'SYSTEM', is_sample_order: true, recipient_address: { name: 'Fulano' }, buyer_email: 'x@y.z' };
    assert.deepStrictEqual(T.julgar(perdida, 0), { situacao: 'CANCELLED', motivo: 'Pacote perdido', quem_cancelou: 'SYSTEM', amostra: true, compensado: 0, veredito: 'perdida' }, 'nada do comprador');
    assert.deepStrictEqual([v({ status: 'CANCELLED', cancel_reason: 'Package lost', collection_time: 1 }), v({ status: 'CANCELLED', line_items: [{ cancel_reason: 'Extraviado' }] }), v({ status: 'IN_TRANSIT', line_items: [{ package_status: 'LOST' }] }), v({ status: 'CANCELLED', cancel_reason: 'Closed by customer' })], ['perdida', 'perdida', 'perdida', 'cancelada_antes']);
    assert.deepStrictEqual([v({ status: 'CANCELLED', collection_time: 1 }), v({ status: 'CANCELLED', rts_time: 1, tracking_number: 'x' }), v({ status: 'COMPLETED' }), v({ status: 'DELIVERED' }), v({ status: 'IN_TRANSIT' }), v({ status: 'IN_TRANSIT', delivery_time: 1 }), v(null), v({})], ['cancelada_depois', 'cancelada_antes', 'entregue', 'entregue', 'andando', 'entregue', 'nao_sei', 'nao_sei']);
    assert.deepStrictEqual([v(perdida, 5000), v(null, 5000), v(perdida, -300)], ['compensada', 'compensada', 'perdida'], 'o débito não é compensação'); }

  /* o TikTok de mentira: os extratos com páginas, e os pedidos */
  const fin = (x) => fs.writeFileSync(path.join(DIR, '_tiktok_financeiro_girassol.json'), JSON.stringify(x)), lido = () => JSON.parse(fs.readFileSync(T.arquivo('girassol'), 'utf8'));
  const ext = (id, dia, ajuste) => ({ id, quando: seg(dia), ajuste }), aj = (id, tipo, pedido, valor) => ({ id, type: tipo, adjustment_id: 'a' + id, adjustment_order_id: pedido, settlement_amount: valor, adjustment_amount: valor });
  const mk = (o) => { const c = Object.assign({ extratos: {}, pedidos: {}, linhas: [], pediu: [], supa: [] }, o);
    c.chamar = async (cam, p) => { c.pediu.push(cam.replace('/finance/202309/statements/', '').replace('/statement_transactions', '') + (p.page_token ? '#' + p.page_token : '')); if (c.cai) throw new Error('caiu'); const ok = (data) => ({ http: 200, ok: true, corpo: { code: 0, data } });
      if (cam === '/order/202309/orders') return c.semPedidos ? { http: 500, ok: false, corpo: null } : ok({ orders: p.ids.split(',').filter((i) => c.pedidos[i]).map((id) => Object.assign({ id }, c.pedidos[id])) });
      const l = c.extratos[cam.split('/')[4]]; if (typeof l === 'function') return l(p); if (!l) return { http: 200, ok: true, corpo: { code: 1, message: 'nao achei' } }; const pg = Number(p.page_token || 0); return ok({ statement_transactions: l[pg], next_page_token: l[pg + 1] ? String(pg + 1) : '' }); };
    c.supaReq = async (e, m, q) => { c.supa.push(q); if (c.semBanco) return { ok: false, status: 500 }; const de = /data_venda=gte\.([\d-]+)/.exec(q)[1], ate = /data_venda=lte\.([\d-]+)/.exec(q)[1], id = Number((/&id=gt\.(\d+)/.exec(q) || [])[1] || 0); return { ok: true, status: 200, body: JSON.stringify(c.linhas.filter((l) => l.id > id && l.data_venda >= de && l.data_venda <= ate).slice(0, 1000)) }; };
    return c; };
  const roda = (c, emp) => T.coletar(emp || 'girassol', { conectada: () => true, chamar: c.chamar, supaReq: c.supaReq, agora: () => AGORA, espera: async () => {} }), linha = (id, n, dia, valor) => ({ id, numero_pedido: 100 + n, numero_loja: P(n), data_venda: dia, valor_produto: valor });

  /* sem conexão, ou sem o financeiro lido: não diz que falta pagamento */
  assert.deepStrictEqual(await T.coletar('girassol', { conectada: () => false }), { pulado: 'TikTok não conectado nesta empresa' }); assert.deepStrictEqual(await roda(mk()), { pulado: 'o financeiro do TikTok ainda não foi lido' }); const LG = { conectada: () => true }; assert.strictEqual(T.ligado('girassol', LG), false); fin({ pedidos: {}, extratos: {} }); assert.ok((await roda(mk())).pulado); assert.strictEqual(T.ligado('girassol', LG), false); fin([1]); assert.strictEqual(T.ligado('girassol', LG), true, 'o estragado é dito pela etapa'); await assert.rejects(roda(mk()), /estragado/);
  assert.deepStrictEqual(T.ler('girassol'), { ok: true, tem: false, em: null, furado: false, incompletos: 0, de: null, ate: null, vendas: [], ajustes: {}, campos: null });

  /* ═══ B e C ═══ */
  fin({ atualizado: 'z', ok_em: 'z', extratos: { e1: ext('e1', '2026-03-01', 0), e2: ext('e2', '2026-10-20', 900), e3: ext('e3', '2026-11-20', -12.5) },
    pedidos: { [P(1)]: { extrato_id: 'e1', repasse: 10 }, [P(6)]: { so_ajuste: true, ajustes_depois: -4.2 }, [P(7)]: { so_ajuste: true, ajustes_depois: 30 } } });
  assert.deepStrictEqual([T.ligado('girassol', LG), T.ligado('girassol', { conectada: () => false })], [true, false]);
  /* o e1 soma zero, mas são dois ajustes que se anulam (Codex #2550) */
  const c = mk({ extratos: { e1: [[aj('t8', 'PLATFORM_PENALTY', '', '-7.00'), aj('t9', 'REBATE', '', '7.00')]], e2: [[{ id: 't1', type: 'ORDER', order_id: P(1), settlement_amount: '10' }, aj('t2', 'LOGISTICS_REIMBURSEMENT', P(3), '900.00')], [aj('t2', 'LOGISTICS_REIMBURSEMENT', P(3), '900.00'), aj('t3', 'GMV_PAYMENT_FOR_ADS', '', '-15.30')]], e3: [[aj('t4', 'GMV_PAYMENT_FOR_ADS', '', '-12.50')]] },
    pedidos: { [P(2)]: { status: 'CANCELLED', cancel_reason: 'Pacote perdido', is_sample_order: true }, [P(3)]: { status: 'CANCELLED', cancel_reason: 'Pacote perdido' }, [P(4)]: { status: 'COMPLETED' }, [P(6)]: { status: 'CANCELLED' }, [P(7)]: { status: 'COMPLETED' } },
    linhas: [linha(1, 1, '2026-05-01', 10), linha(2, 2, '2026-09-23', 997.9), linha(3, 3, '2026-08-01', 1000), linha(4, 4, '2026-11-08', 20), linha(5, 4, '2026-11-08', 5.5), linha(6, 5, '2026-11-08', null), linha(7, 6, '2026-07-01', 50), linha(8, 7, '2026-07-01', 60), linha(9, 8, '2026-12-01', 77), linha(10, 9, '2026-02-01', 88), Object.assign(linha(11, 0, '2026-07-01', 9), { numero_loja: '' })] });
  const r = await roda(c);
  assert.deepStrictEqual(r, { vendas: 6, conferidas: 7, por: { compensada: { n: 2, valor: 106000 }, perdida: { n: 1, valor: 99790 }, cancelada_antes: { n: 1, valor: 5000 }, entregue: { n: 1, valor: 2550 }, nao_sei: { n: 1, valor: 0 } }, ajustes: 5, sem_numero: 1 });
  assert.ok(c.supa[0].includes('empresa=eq.girassol&canal=eq.tiktok&data_venda=gte.2026-03-01&data_venda=lte.2026-11-15'), 'de quando o primeiro extrato foi lido, até 45 dias atrás: ' + c.supa[0]);
  assert.deepStrictEqual(c.pediu, ['e2', 'e2#1', 'e3', 'e1', '/order/202309/orders'], 'primeiro os que dizem ter ajuste');
  const l = T.ler('girassol'); assert.deepStrictEqual(l.vendas.map((v) => [v.pedido, v.bling, v.dia, v.valor, v.veredito, v.compensado]), [[P(3), '103', '2026-08-01', 100000, 'compensada', 90000], [P(2), '102', '2026-09-23', 99790, 'perdida', 0], [P(7), '107', '2026-07-01', 6000, 'compensada', 3000], [P(6), '106', '2026-07-01', 5000, 'cancelada_antes', -420], [P(4), '104', '2026-11-08', 2550, 'entregue', 0], [P(5), '105', '2026-11-08', null, 'nao_sei', 0]]);
  assert.deepStrictEqual([l.ajustes, l.campos, l.em], [{ LOGISTICS_REIMBURSEMENT: { n: 1, valor: 90000 }, GMV_PAYMENT_FOR_ADS: { n: 2, valor: -2780 }, PLATFORM_PENALTY: { n: 1, valor: -700 }, REBATE: { n: 1, valor: 700 } }, ['adjustment_amount', 'adjustment_id', 'adjustment_order_id', 'id', 'settlement_amount', 'type'], AGORA]);
  assert.strictEqual(T.texto(r), '6 de 7 venda(s) com mais de 45 dias sem pagamento · 1 perdida(s) no transporte (R$ 997,90) · 1 entregue(s) e não paga(s) (R$ 25,50) · 1 cancelada(s) antes de sair (R$ 50,00) · 2 já compensada(s) (R$ 1.060,00) · 1 que o TikTok não mostra (R$ 0,00) · 5 ajuste(s) lido(s) · 1 linha(s) sem o número do pedido no TikTok');
  /* de novo: o extrato já lido não é aberto outra vez, e os ajustes não dobram */
  c.pediu.length = 0; assert.deepStrictEqual(await roda(c), r); assert.deepStrictEqual(c.pediu, ['/order/202309/orders']);
  /* o TikTok não disse o que houve: o que estava guardado continua */
  { const antes = lido().vendas; c.semPedidos = true; const x = await roda(c); assert.deepStrictEqual(Object.keys(x), ['erro']); assert.ok(/^erro: TikTok não respondeu/.test(T.texto(x))); assert.deepStrictEqual(lido().vendas, antes); c.semPedidos = false; }
  c.semBanco = true; await assert.rejects(roda(c), /não li o histórico de vendas \(500\)/); c.semBanco = false;

  /* o extrato que não se lê inteiro fica pra próxima, mas o que se leu dele vale, uma vez só, e ele não segura os outros; o limite é esperado. O ajuste de zero é zero, e não "não sei" (Codex #2550) */
  { const f = JSON.parse(fs.readFileSync(path.join(DIR, '_tiktok_financeiro_girassol.json'), 'utf8')), junta = (ids) => { for (const i of ids) f.extratos[i] = ext(i, '2026-12-01', 5); fin(f); }; junta(['f1', 'f2', 'f3', 'f4']); const uma = [aj('u1', 'REBATE', P(4), '5.00'), { id: 'z1', type: 'REBATE', settlement_amount: '0.00' }]; let n = 0;
    const rep = async () => ({ http: 200, ok: true, corpo: { code: 0, data: { statement_transactions: [aj('r1', 'REBATE', P(4), '5.00')], next_page_token: 'x' } } });
    Object.assign(c.extratos, { f1: rep, f2: [[aj('s1', 'RESERVE', '', undefined), aj('s2', 'REBATE', P(4), '5.00')]], f3: undefined, f4: async () => (++n < 3 ? { http: 429, ok: false, corpo: null } : { http: 200, ok: true, corpo: { code: 0, data: { statement_transactions: uma } } }) });
    const x = await roda(c); assert.deepStrictEqual([x.incompletos, x.erro, x.ajustes, n], [3, 'ajustes do extrato: nao achei', 9, 3]); assert.strictEqual(T.ler('girassol').incompletos, 3, 'quem lê depois sabe que pode faltar compensação (Codex #2550)'); assert.ok(/^PARCIAL: .*3 extrato\(s\) que não li até o fim .*ajustes do extrato: nao achei$/.test(T.texto(x))); assert.deepStrictEqual(Object.keys(lido().extratos).sort(), ['e1', 'e2', 'e3', 'f4']); assert.strictEqual(T.ler('girassol').vendas.find((v) => v.pedido === P(4)).compensado, 1500); assert.strictEqual((await roda(c)).ajustes, 9); assert.strictEqual(T.ler('girassol').vendas.find((v) => v.pedido === P(4)).compensado, 1500);
    /* três seguidos sem resposta: para de abrir extrato, e segue pras vendas */
    junta(['f5', 'f6', 'f7', 'f8']); delete c.extratos.f1; delete c.extratos.f2; c.pediu.length = 0; assert.strictEqual((await roda(c)).incompletos, 7); assert.deepStrictEqual(c.pediu, ['f1', 'f2', 'f3', '/order/202309/orders']); for (const i of ['f1', 'f2', 'f3', 'f5', 'f6', 'f7', 'f8']) delete f.extratos[i];
    /* a resposta sem a lista: vazia, se o extrato diz que não tem ajuste; se diz que tem, não foi lida */
    const nada = async () => ({ http: 200, ok: true, corpo: { code: 0, data: {} } }); f.extratos.g1 = ext('g1', '2026-12-01', 0); f.extratos.g2 = ext('g2', '2026-12-01', 5); fin(f); Object.assign(c.extratos, { g1: nada, g2: nada }); assert.strictEqual((await roda(c)).incompletos, 1); assert.ok(lido().extratos.g1 && !lido().extratos.g2); delete f.extratos.g2; fin(f); }
  /* o guardado estragado é erro, não recomeço */
  { const t = fs.readFileSync(T.arquivo('girassol')); fs.writeFileSync(T.arquivo('girassol'), '[1]'); await assert.rejects(roda(c), /estragado/); assert.deepStrictEqual(T.ler('girassol'), { ok: false, erro: 'o que estava guardado do TikTok está estragado' }); fs.writeFileSync(T.arquivo('girassol'), t); }
  /* o financeiro que parou no meio: é dito, na etapa e na leitura */
  { const a = path.join(DIR, '_tiktok_financeiro_girassol.json'), t = fs.readFileSync(a, 'utf8'); for (const x of [{ ok_em: 'antes' }, { ok_em: undefined }, { truncou_paginas: true }]) { fin(Object.assign(JSON.parse(t), x)); const y = await roda(c); assert.ok(y.furado && /^PARCIAL: .*não terminou a última leitura/.test(T.texto(y))); assert.strictEqual(T.ler('girassol').furado, true); } fs.writeFileSync(a, t); }
  /* mais de mil linhas: página por página, pelo id */
  { fs.writeFileSync(path.join(DIR, '_tiktok_financeiro_good.json'), JSON.stringify({ extratos: { e1: ext('e1', '2026-01-01', 0) }, pedidos: {} })); const m = mk({ extratos: { e1: [[]] }, linhas: Array.from({ length: 2001 }, (_, i) => linha(i + 1, 1 + (i % 3), '2026-05-01', 1)) }), x = await roda(m, 'good'); assert.deepStrictEqual([x.vendas, m.supa.length, T.ler('good').vendas.reduce((s, v) => s + v.valor, 0)], [3, 3, 200100]); }

  /* a leitura do Financeiro (é por ela que o conector lê): as do ano pedido; e a empresa que não tem a lista não ganha uma vazia que pareça "está tudo pago" */
  { const DC = require('../lib/dre-config'), pede = async (emp, ano) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tsf-')), res = { writeHead(st) { this.st = st; }, end() {}, setHeader() {} }; assert.ok(DC.salvar(DC.arquivo(d), { revisao: 0, config: Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }] }) }, 'chefe').ok);
      const rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (r1, st, x) => { r1.st = st; r1.corpo = JSON.parse(JSON.stringify(x)); }, readBody: async () => '', validarSessao: (x) => x, lerChaveAdmin: () => null, marca: { LOGO: 'x', PREFIXO: '/g', NOME: 'Loja' }, souAdmin: (n) => n === 'chefe', CACHE_DIR: d, ligado: true, empresa: emp, cnpjDaEmpresa: () => null, agora: () => AGORA, chamar: async () => ({}), agendar: () => ({}) });
      await rota({ headers: { cookie: 'chefe', host: 'x' } }, res, new URL('http://x/g/financas-repasse-tiktok?ano=' + ano), 'GET'); assert.strictEqual(res.st, 200); return res.corpo.sem_pagamento; };
    assert.deepStrictEqual((await pede('girassol', '2026')).vendas.length, T.ler('girassol').vendas.length); assert.deepStrictEqual((await pede('girassol', '2025')).vendas, []); assert.strictEqual((await pede('amb', '2026')).tem, false); }

  /* ═══ D ═══ depois do deploy: só a conectada que ainda não tem a lista deste formato */
  { const o = { conectada: (e) => e !== 'amb', chamar: c.chamar, supaReq: c.supaReq, agora: () => AGORA, espera: async () => {} }; assert.deepStrictEqual(await T.depoisDoDeploy(o), {}, 'as duas já têm, e a outra não está conectada'); const g = lido(); g.formato = 0; fs.writeFileSync(T.arquivo('girassol'), JSON.stringify(g)); const f = await T.depoisDoDeploy(o); assert.deepStrictEqual(Object.keys(f), ['girassol']); assert.strictEqual(lido().formato, T.FORMATO); }
  acabou = true; console.log('✓ teste-tiktok-sem-pagamento: o que houve com cada venda antiga sem pagamento, e a compensação que vem como ajuste');
})().catch((e) => { console.error(e); process.exit(1); });
