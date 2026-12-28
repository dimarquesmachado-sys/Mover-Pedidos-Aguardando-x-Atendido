'use strict';
/* 28/12/2026 — a consulta `extrato_leroy` do conector de leitura (lib/conector-leitura-leroy), pelo catálogo e pelo executar de produção, com o extrato somado pela peça de verdade
   (lib/checkout/mirakl-extrato). O dono: "Tem q dar um jeito pra vc entrar xom o conector e ver tudo leitura 100%". Pedidos inventados. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const CONS = require('../lib/conector-leitura-consultas'), M = require('../lib/checkout/mirakl-extrato'), Q = require('../lib/conector-leitura-leroy');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cl-')), CHAVE = 'chave-de-mentira-0123456789'; let chamou = 0, n = 0;
const X = (type, amount, pedido, dia, estado) => ({ id: 'i' + ++n, type, amount, amount_credited: amount > 0 ? amount : null, amount_debited: amount < 0 ? -amount : null, payment_state: estado || 'PAID', date_created: (dia || '2026-12-01') + 'T10:00:00Z', entities: pedido ? { order: { id: pedido, references: { order_reference_for_customer: 'Fulano' } } } : {} });
const EXTRATO = [X('ORDER_AMOUNT', 100, 'P1-A', '2026-12-01'), X('ORDER_SHIPPING_AMOUNT', 20, 'P1-A'), X('COMMISSION_FEE', -21.6, 'P1-A'), X('ORDER_AMOUNT', 395.8, 'P2-A', '2026-12-10', 'PENDING'), X('COMMISSION_FEE', -71.24, 'P2-A', '2026-12-10', 'PENDING'), X('SELLER_PENALTY_FEE', -3, 'P2-A', '2026-12-11', 'PENDING'),
  X('ORDER_AMOUNT', 50, 'P0-A', '2026-12-01'), X('REFUND_ORDER_AMOUNT', -50, 'P0-A'), X('COMMISSION_FEE', -9, 'P0-A'), X('REFUND_COMMISSION_FEE', 9, 'P0-A'), X('SUBSCRIPTION_FEE', -49), X('MANUAL_INVOICE', -19.71), X('PAYMENT', -29.69)];
const linhas = [{ id: 1, numero_pedido: '7', numero_loja: 'P1-A', valor_produto: 100, valor_nota: 120, comissao: 18, custo: 10, imposto: 5, margem: 1, frete_vendedor: 0, frete_fonte: 'estimado', comissao_fonte: 'estimado' }];
let achadas = [];
const peca = (empresa, env) => M.daEmpresa({ empresa, CACHE_DIR: dir, readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, env, pausa: 0, fetch: async () => ({ ok: true, status: 200, json: async () => ({ data: EXTRATO }) }), supaReq: async (e, m, q) => ({ ok: true, status: 200, body: JSON.stringify(m !== 'GET' ? [{}] : /numero_loja=in/.test(q) ? achadas : linhas) }) });
const K = CONS.criar({ empresas: () => [{ id: 'girassol', nome: 'G', prefixo: '/g' }, { id: 'good', nome: 'O', prefixo: '/o' }, { id: 'ambtotal', nome: 'A', prefixo: '/a', aliases: ['amb'] }], chamar: async () => { chamou++; return { status: 500 }; } });
const pede = (empresa) => K.executar('extrato_leroy', { empresa });
(async () => {
  M._limpar(); const f = K.catalogo().find((x) => x.name === 'extrato_leroy'); assert.deepStrictEqual([f.inputSchema.required, Object.keys(f.inputSchema.properties)], [['empresa'], ['empresa', 'pagina']]);
  const good = M.registrar(peca('good', { GOOD_LEROY_TOKEN: CHAVE, GOOD_LEROY_URL: 'https://x.mirakl.net' }));
  assert.deepStrictEqual(await pede('girassol'), { ok: false, empresa: 'girassol', erro: 'esta empresa não tem a leitura da Leroy ligada (faltam as variáveis dela no Render)' }); assert.strictEqual((await pede('good')).erro, 'o extrato da Leroy ainda não foi lido nenhuma vez');
  await good.rodar(); const r = await pede('good');
  assert.deepStrictEqual(r.pedidos, [{ pedido: 'P2-A', dia: '2026-12-10', venda: 395.8, frete_repassado: 0, comissao: 71.24, estorno: 0, comissao_devolvida: 0, outras_taxas: 3, ficou_pra_loja: 321.56, ja_pago: 0, a_receber: 321.56, situacao: Q.DIZ.falta_no_dashboard },
    { pedido: 'P0-A', dia: '2026-12-01', venda: 50, frete_repassado: 0, comissao: 9, estorno: 50, comissao_devolvida: 9, outras_taxas: 0, ficou_pra_loja: 0, ja_pago: 0, a_receber: 0, situacao: Q.DIZ.estornada_fora_do_dashboard }, { pedido: 'P1-A', dia: '2026-12-01', venda: 100, frete_repassado: 20, comissao: 21.6, estorno: 0, comissao_devolvida: 0, outras_taxas: 0, ficou_pra_loja: 98.4, ja_pago: 98.4, a_receber: 0, situacao: Q.DIZ.conferida }]);
  assert.deepStrictEqual([r.empresa, r.total_de_pedidos, r.por_situacao[Q.DIZ.falta_no_dashboard], r.mensalidade, r.ja_pago, r.a_receber, r.lancamentos_avulsos, r.linhas_sem_valor, r.pagina, r.total_paginas], ['good', 3, 1, 49, 29.69, 321.56, { MANUAL_INVOICE: -19.71 }, 0, 1, 1]);
  assert.ok(!/pagou/.test(Q.DIZ.falta_no_dashboard), 'a que está a receber não foi paga (Codex #2259)');
  assert.ok(/^20\d\d-.*Z$/.test(r.lido_em) && r.resumo.startsWith('Leroy: 3 pedido(s)')); const j = JSON.stringify(r); assert.ok(!j.includes('Fulano') && !j.includes(CHAVE) && !j.includes('mirakl.net')); assert.strictEqual(chamou, 0, 'lê o que está guardado: nenhuma rota, nem a Leroy');
  achadas = [{ numero_loja: 'P2-A', canal: 'outro', data_venda: '2026-12-09' }]; await good.rodar(); { const [p] = (await pede('good')).pedidos; assert.deepStrictEqual([p.pedido, p.situacao, p.no_dashboard], ['P2-A', Q.DIZ.achada, { canal: 'outro', dia: '2026-12-09' }]); }
  /* a AMBTotal guarda pelo nome de dentro (amb); e as páginas */
  M.registrar(peca('amb', { AMB_LEROY_TOKEN: CHAVE, AMB_LEROY_URL: 'https://x.mirakl.net' })); assert.deepStrictEqual([(await pede('amb')).ok, (await pede('ambtotal')).empresa], [true, 'ambtotal']);
  const muitos = Object.fromEntries(Array.from({ length: Q.POR_PAGINA + 2 }, (_, i) => ['Z' + String(i).padStart(4, '0'), { dia: '2026-12-01', venda: 1, situacao: 'nova' }])), ver = (pagina) => Q.consultar({ id: 'good', chave: 'good', pagina, guardado: () => ({ ligado: true, extrato: { portais: { leroy: { pedidos: muitos, linhas_pagas: 7 } } } }) });
  const m = ver(), m2 = ver('2'); assert.deepStrictEqual([m.pedidos.length, m.total_paginas, m.por_situacao, m.ja_pago, m.pedidos[0].situacao, m.lido_em], [Q.POR_PAGINA, 2, { 'sem situação': Q.POR_PAGINA + 2 }, 7, null, null]);
  assert.deepStrictEqual([m2.pagina, m2.pedidos.map((x) => x.pedido)], [2, ['Z0200', 'Z0201']], 'o que não coube está na página seguinte (Codex #2259)'); assert.deepStrictEqual([3, 0, 1.5, 'x'].map((p) => ver(p).erro), ['não existe a página 3: são 2', ...Array(3).fill('`pagina` é um número inteiro, de 1 em diante')]);
  assert.strictEqual((await K.executar('extrato_leroy', { empresa: 'good', pagina: 2 })).erro, 'não existe a página 2: são 1');
  /* toda situação que a peça grava tem a frase dela */
  const usadas = [...fs.readFileSync(path.join(__dirname, '../lib/checkout/mirakl-extrato.js'), 'utf8').matchAll(/nao\('(\w+)'\)|situacao = '(\w+)'|\? '(falta_no_dashboard)' : '(estornada_fora_do_dashboard)'/g)].flatMap((x) => x.slice(1).filter(Boolean)); assert.deepStrictEqual([...new Set(usadas)].sort(), Object.keys(Q.DIZ).sort());
  M._limpar(); fs.rmSync(dir, { recursive: true, force: true }); console.log('✓ conector: extrato_leroy — pedido a pedido, a venda do extrato que falta no dashboard; só lê o guardado, sem dado de cliente'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
