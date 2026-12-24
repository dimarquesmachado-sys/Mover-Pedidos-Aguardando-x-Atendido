'use strict';
/* 24/12/2026 — o extrato do Mercado Pago como consulta de leitura (lib/checkout/chat-extrato-mp): lê os relatórios de Liberações
   prontos (só GET), junta os que se sobrepõem sem repetir lançamento, diz os dias sem relatório, e mostra por descrição, por venda
   e uma venda. O dono: "pq vc nao puxa e cruza sempre c mercado pago?" … "então checa tudo". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../lib/checkout/chat-extrato-mp');

const TOKEN = 'APP_USR-segredo-789';
const CAB = 'DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,GROSS_AMOUNT,MP_FEE_AMOUNT,FINANCING_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,TAXES_AMOUNT,COUPON_AMOUNT,TAX_DETAIL,TAXES_DISAGGREGATED,SHIPPING_ID,SHIPMENT_MODE,ORDER_ID,PACK_ID,OPERATION_TAGS,PAYMENT_METHOD_TYPE,TRANSACTION_DATE';
const L = (data, mov, desc, cred, deb, bruto, tarifa, envio, remessa, venda, pacote, tipo) => [data, mov, '', tipo || 'release', desc, cred, deb, bruto, tarifa, '0.00', envio, '0.00', '0.00', '', '', remessa || '', remessa ? 'me2' : '', venda || '', pacote || '', '', 'account_money', data].join(',');
/* dezembro (relatório grande, 01 a 10) */
const V1 = '2000020151911760', P1 = '2000016596733759', V2 = '2000020250873430';
const DEZ = [CAB,
  L('2026-12-01T00:00:00.000-03:00', '', '', '100.00', '0.00', '', '', '', '', '', '', 'initial_available_balance'),
  L('2026-12-02T10:00:00.000-03:00', '901', 'payment', '83.00', '0.00', '117.21', '-13.46', '-20.75', '48804880597', V1, P1),
  L('2026-12-03T23:30:00.000-03:00', '902', 'payment', '200.00', '0.00', '287.90', '-37.15', '-50.75', '48804880598', V2, ''),
  L('2026-12-05T09:00:00.000-03:00', '903', 'mediation', '0.00', '200.00', '-200.00', '0.00', '0.00', '', V2, ''),
  L('2026-12-06T09:00:00.000-03:00', '904', 'refund', '87.90', '0.00', '-287.90', '37.15', '50.75', '', V2, ''),
  /* duas linhas IDÊNTICAS no mesmo relatório: são dois lançamentos (duas tarifas avulsas iguais no mesmo instante) */
  L('2026-12-07T12:00:00.000-03:00', '905', 'shipping', '0.00', '5.65', '-5.65', '0.00', '-5.65', '48804880600', '', ''),
  L('2026-12-07T12:00:00.000-03:00', '905', 'shipping', '0.00', '5.65', '-5.65', '0.00', '-5.65', '48804880600', '', ''),
  L('2026-12-08T15:00:00.000-03:00', '906', 'payout', '0.00', '150.00', '-150.00', '0.00', '0.00', '', '', ''),
  L('2026-12-10T23:59:59.000-03:00', '', '', '119.60', '0.00', '', '-13.46', '-32.05', '', '', '', 'total'),
].join('\n') + '\n';
/* o diário do dia 07 repete as duas linhas do dia 07 (não podem virar quatro) */
const DIA7 = [CAB,
  L('2026-12-07T12:00:00.000-03:00', '905', 'shipping', '0.00', '5.65', '-5.65', '0.00', '-5.65', '48804880600', '', ''),
  L('2026-12-07T12:00:00.000-03:00', '905', 'shipping', '0.00', '5.65', '-5.65', '0.00', '-5.65', '48804880600', '', ''),
].join('\n') + '\n';
/* o diário do dia 12: um valor que não é número, um lançamento sem dia, e vírgula decimal entre aspas */
const DIA12 = [CAB,
  L('2026-12-12T08:00:00.000-03:00', '910', 'payment', 'abc', '0.00', '50.00', '-5.00', '0.00', '', '2000020300000001', ''),
  L('data torta', '911', 'payment', '10.00', '0.00', '10.00', '0.00', '0.00', '', '2000020300000002', ''),
  L('2026-12-12T09:00:00.000-03:00', '912', 'cashback', '"1.234,56"', '0.00', '"1.234,56"', '0.00', '0.00', '', '', ''),
].join('\n') + '\n';
const LISTA = [
  { id: 1, file_name: 'reserve-liberacoes-amb-manual-2026-12-11.csv', begin_date: '2026-12-01T03:00:00Z', end_date: '2026-12-11T02:59:59Z', generation_date: '2026-12-11T05:00:00Z', status: 'enabled' },
  { id: 2, file_name: 'reserve-liberacoes-amb-2026-12-08.csv', begin_date: '2026-12-07T03:00:00Z', end_date: '2026-12-08T02:59:59Z', generation_date: '2026-12-08T06:00:00Z', status: 'processed' },
  { id: 3, file_name: 'reserve-liberacoes-amb-2026-12-13.csv', begin_date: '2026-12-12T03:00:00Z', end_date: '2026-12-13T02:59:59Z', generation_date: '2026-12-13T06:00:00Z', status: 'enabled' },
  { id: 4, file_name: 'reserve-liberacoes-amb-2026-12-14.csv', begin_date: '2026-12-13T03:00:00Z', end_date: '2026-12-14T02:59:59Z', generation_date: '2026-12-14T06:00:00Z', status: 'pending' },
  { id: 5, file_name: '../../v1/payments/1.csv', begin_date: '2026-12-01T03:00:00Z', end_date: '2026-12-31T02:59:59Z', generation_date: '2026-12-20T06:00:00Z', status: 'enabled' },
  { id: 6, file_name: 'liberacoes-apagado.csv', begin_date: '2026-12-01T03:00:00Z', end_date: '2026-12-31T02:59:59Z', generation_date: '2026-12-21T06:00:00Z', status: 'deleted' },
];
const ARQ = { 'reserve-liberacoes-amb-manual-2026-12-11.csv': DEZ, 'reserve-liberacoes-amb-2026-12-08.csv': DIA7, 'reserve-liberacoes-amb-2026-12-13.csv': DIA12 };
function mundo(extra) {
  const pedidos = [];
  const m = Object.assign({ lista: LISTA, arq: Object.assign({}, ARQ), status: {} }, extra || {});
  const fetch = async (url, op) => {
    const c = url.replace('https://api.mercadopago.com', '');
    pedidos.push(op.method + ' ' + c);
    assert.strictEqual(op.headers.Authorization, 'Bearer ' + TOKEN);
    let st = 200, corpo;
    if (m.status[c]) { st = m.status[c]; corpo = JSON.stringify({ message: 'erro token=' + TOKEN }); }
    else if (c === '/v1/account/release_report/list') corpo = typeof m.lista === 'string' ? m.lista : JSON.stringify(m.lista);
    else { const nome = c.replace('/v1/account/release_report/', ''); if (nome in m.arq) corpo = m.arq[nome]; else { st = 404; corpo = '{}'; } }
    return { status: st, headers: { get: () => null }, body: (async function* () { yield Buffer.from(corpo, 'utf8'); })() };
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'extrato-mp-'));
  let t = 1000;
  const o = { CACHE_DIR: dir, empresa: 'amb', hoje: '2026-12-24', fetch, tokenMP: TOKEN, agora: () => t,
    validarPeriodo: (de, ate) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(de || '') || !/^\d{4}-\d{2}-\d{2}$/.test(ate || '') || de > ate) throw new Error('período inválido'); return { de, ate, dias: 1 }; } };
  E._listas.clear();
  return { o, pedidos, m, dir, passa: (ms) => { t += ms; } };
}

(async () => {
  /* 1. o resumo de 01 a 10/12: só GET; o saldo inicial e o total não são lançamentos; as duas linhas iguais do dia 07 são DUAS
        (e não quatro, apesar do diário do dia 07 repeti-las) */
  const w = mundo();
  const r = await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10' });
  assert.ok(r.disponivel && w.pedidos.every((p) => p.startsWith('GET ')));
  assert.deepStrictEqual(w.pedidos.slice().sort(), ['GET /v1/account/release_report/list', 'GET /v1/account/release_report/reserve-liberacoes-amb-2026-12-08.csv', 'GET /v1/account/release_report/reserve-liberacoes-amb-manual-2026-12-11.csv']);
  assert.deepStrictEqual(r.por_descricao.map((d) => [d.descricao, d.lancamentos, d.entrou, d.saiu, d.tarifa, d.envio, d.vendas]),
    [['payment', 2, 283, 0, -50.61, -71.5, 2], ['shipping', 2, 0, 11.3, 0, -11.3, 1], ['mediation', 1, 0, 200, 0, 0, 1], ['refund', 1, 87.9, 0, 37.15, 50.75, 1], ['payout', 1, 0, 150, 0, 0, 1]]);
  assert.deepStrictEqual(r.total, { lancamentos: 7, entrou: 370.9, saiu: 361.3, tarifa: -13.46, envio: -32.05, liquido: 9.6 });
  assert.deepStrictEqual(r.avisos, []);
  assert.ok(!JSON.stringify(r).includes(TOKEN));
  /* o arquivo fica no disco: a 2ª consulta não baixa de novo (nem pede a lista, dentro dos 5 min) */
  const antes = w.pedidos.length;
  await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10' });
  assert.strictEqual(w.pedidos.length, antes);
  assert.ok(fs.existsSync(path.join(w.dir, E.PASTA, 'reserve-liberacoes-amb-manual-2026-12-11.csv')));
  w.passa(6 * 60 * 1000);
  await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10' });
  assert.deepStrictEqual(w.pedidos.slice(antes), ['GET /v1/account/release_report/list'], 'depois de 5 min a lista é pedida de novo; os arquivos, não');

  /* 2. o dia é o da LIBERAÇÃO em Brasília: 23:30 do dia 03 é dia 03; e o período corta por ele */
  const r2 = await E.consultar(w.o, { de: '2026-12-03', ate: '2026-12-03' });
  assert.deepStrictEqual([r2.total.lancamentos, r2.total.entrou], [1, 200]);

  /* 3. "sem dado não é zero": o dia 11 não tem relatório (o do dia 13 está pendente; o apagado e o de nome torto não contam);
        valor ilegível e lançamento sem dia são CONTADOS, fora das somas; vírgula decimal entre aspas é lida */
  const r3 = await E.consultar(w.o, { de: '2026-12-10', ate: '2026-12-14' });
  assert.ok(r3.avisos.some((a) => /SEM RELATÓRIO em 3 dia\(s\).*2026-12-11.*2026-12-14/.test(a)), r3.avisos.join(' | '));
  assert.ok(r3.avisos.some((a) => /1 valor\(es\).*FORA das somas/.test(a)) && r3.avisos.some((a) => /1 lançamento\(s\) sem dia/.test(a)));
  assert.deepStrictEqual(r3.por_descricao.map((d) => [d.descricao, d.lancamentos, d.entrou, d.tarifa]), [['payment', 1, 0, -5], ['cashback', 1, 1234.56, 0]]);
  assert.ok(w.pedidos.every((p) => !p.includes('payments') && !p.includes('apagado') && !p.includes('12-14')));
  const r3b = await E.consultar(w.o, { de: '2026-12-20', ate: '2026-12-24' });
  assert.ok(r3b.disponivel === false && /nenhum relatório de Liberações pronto cobre/.test(r3b.motivo));
  const r3c = await E.consultar(w.o, { de: '2026-12-10', ate: '2026-12-24' });
  assert.ok(r3c.avisos.some((a) => /dia de hoje ainda não tem relatório/.test(a)));

  /* 4. UMA venda: pelo número da venda, do pacote ou do envio; o que ela rendeu no saldo */
  const v = await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10', venda: V2 });
  assert.deepStrictEqual([v.venda, v.lancamentos.map((l) => [l.dia, l.descricao, l.entrou, l.saiu]), v.total.tarifa, v.liquido], [V2, [['2026-12-03', 'payment', 200, 0], ['2026-12-05', 'mediation', 0, 200], ['2026-12-06', 'refund', 87.9, 0]], 0, 87.9]);
  for (const id of [P1, '48804880597']) assert.strictEqual((await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10', venda: id })).lancamentos[0].venda, V1);
  assert.ok(/Nenhum lançamento com este número/.test((await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10', venda: '2000029999999999' })).leia));
  await assert.rejects(E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10', venda: 'a b; drop' }), /venda inválida/);

  /* 5. VENDA A VENDA: uma linha por venda (sem venda, o envio; sem nada, o movimento), com o total por descrição; o filtro */
  const pv = await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10', por_venda: true });
  assert.deepStrictEqual([pv.total_vendas, pv.total_paginas, pv.pagina, pv.lancamentos_sem_venda], [4, 1, 1, 0]);
  const dv2 = pv.vendas.find((x) => x.venda === V2);
  assert.deepStrictEqual(dv2, { venda: V2, pacote: null, remessas: ['48804880598'], primeiro_dia: '2026-12-03', ultimo_dia: '2026-12-06', lancamentos: 3, entrou: 287.9, saiu: 200, tarifa: 0, envio: 0, liquido: 87.9,
    por_descricao: { payment: { n: 1, entrou: 200, saiu: 0 }, mediation: { n: 1, entrou: 0, saiu: 200 }, refund: { n: 1, entrou: 87.9, saiu: 0 } } });
  assert.deepStrictEqual(pv.vendas.find((x) => x.venda === V1).pacote, P1);
  assert.ok(pv.vendas.some((x) => x.venda === null && x.remessas[0] === '48804880600' && x.lancamentos === 2 && x.saiu === 11.3) && pv.vendas.some((x) => x.venda === null && !x.remessas.length && x.por_descricao.payout));
  const pm = await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10', por_venda: true, descricao: 'Mediation' });
  assert.deepStrictEqual([pm.total_vendas, pm.vendas[0].venda], [1, V2]);
  /* a página fora do alcance cai na última */
  assert.strictEqual((await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10', por_venda: true, pagina: 99 })).pagina, 1);

  /* 6. o resumo de UMA descrição traz o dia a dia */
  const rd = await E.consultar(w.o, { de: '2026-12-01', ate: '2026-12-10', descricao: 'payment' });
  assert.deepStrictEqual([rd.por_descricao.length, rd.por_dia.map((d) => [d.dia, d.entrou])], [1, [['2026-12-02', 83], ['2026-12-03', 200]]]);

  /* 7. quando não dá pra ler, DIZ — não vira "nenhum lançamento"; e o token não sai */
  const f1 = mundo({ status: { '/v1/account/release_report/list': 500 } });
  const x1 = await E.consultar(f1.o, { de: '2026-12-01', ate: '2026-12-10' });
  assert.ok(x1.disponivel === false && /não deu pra ler/.test(x1.motivo) && /não é "nenhum lançamento"/.test(x1.motivo) && !JSON.stringify(x1).includes(TOKEN));
  const f2 = mundo({ lista: '{"nao":"lista"}' });
  const x2 = await E.consultar(f2.o, { de: '2026-12-01', ate: '2026-12-10' });
  assert.ok(x2.disponivel === false && /não deu pra ler/.test(x2.motivo) && !/nenhum relatório/.test(x2.motivo), 'lista ilegível não é "nenhum relatório"');
  /* a rede que cai: o erro não leva o token */
  const f2b = mundo(); f2b.o.fetch = async () => { throw new Error('caiu em https://x/?access_token=' + TOKEN + ' Bearer ' + TOKEN); };
  const x2b = await E.consultar(f2b.o, { de: '2026-12-01', ate: '2026-12-10' });
  assert.ok(x2b.disponivel === false && /não deu pra ler/.test(x2b.motivo) && !JSON.stringify(x2b).includes(TOKEN));
  /* um arquivo que falha: os outros valem, o aviso diz, e os dias só dele viram "sem relatório"; arquivo ruim não é guardado */
  const f3 = mundo({ status: { '/v1/account/release_report/reserve-liberacoes-amb-manual-2026-12-11.csv': 503 } });
  const x3 = await E.consultar(f3.o, { de: '2026-12-01', ate: '2026-12-10' });
  assert.ok(x3.disponivel && x3.total.lancamentos === 2 && x3.avisos.some((a) => /1 relatório\(s\) não puderam ser lidos/.test(a)) && x3.avisos.some((a) => /SEM RELATÓRIO em 9 dia/.test(a)) && !JSON.stringify(x3).includes(TOKEN));
  assert.ok(!fs.existsSync(path.join(f3.dir, E.PASTA, 'reserve-liberacoes-amb-manual-2026-12-11.csv')));
  const f4 = mundo({ arq: Object.assign({}, ARQ, { 'reserve-liberacoes-amb-manual-2026-12-11.csv': 'DATE,DESCRIPTION\n2026-12-02,payment\n' }) });
  const x4 = await E.consultar(f4.o, { de: '2026-12-01', ate: '2026-12-06' });
  assert.ok(x4.disponivel && x4.avisos.some((a) => /sem a\(s\) coluna\(s\) RECORD_TYPE/.test(a)) && !fs.existsSync(path.join(f4.dir, E.PASTA, 'reserve-liberacoes-amb-manual-2026-12-11.csv')));
  /* sem o token da empresa: diz qual variável falta, e não fala com ninguém */
  const f5 = mundo(); f5.o.tokenMP = ''; 
  const x5 = await E.consultar(f5.o, { de: '2026-12-01', ate: '2026-12-10' });
  assert.ok(x5.disponivel === false && /MP_ACCESS_TOKEN_AMB/.test(x5.motivo) && f5.pedidos.length === 0);
  /* a lista é guardada POR EMPRESA */
  const g = mundo();
  await E.consultar(g.o, { de: '2026-12-01', ate: '2026-12-10' });
  const n = g.pedidos.length;
  await E.consultar(Object.assign({}, g.o, { empresa: 'good' }), { de: '2026-12-01', ate: '2026-12-10' });
  assert.ok(g.pedidos.slice(n).includes('GET /v1/account/release_report/list'), 'a lista de uma empresa não serve pra outra');

  /* 9. (Codex #1707) a COBERTURA é pelos instantes: relatório que acaba às 21h de Brasília não cobre aquele dia inteiro */
  {
    const LP = [{ id: 1, file_name: 'liberacoes-parcial.csv', begin_date: '2026-12-22T00:00:00Z', end_date: '2026-12-23T00:00:00Z', generation_date: '2026-12-23T06:00:00Z', status: 'enabled' }];
    const c = mundo({ lista: LP, arq: { 'liberacoes-parcial.csv': [CAB, L('2026-12-22T10:00:00.000-03:00', '1', 'payment', '10.00', '0.00', '10.00', '0.00', '0.00', '', '2000020300000009', '')].join('\n') + '\n' } });
    const rc = await E.consultar(c.o, { de: '2026-12-21', ate: '2026-12-22' });
    assert.ok(rc.avisos.some((x) => /RELATÓRIO INCOMPLETO em 2 dia\(s\) \(2026-12-21, 2026-12-22\)/.test(x)), rc.avisos.join(' | '));
    /* dois relatórios que se emendam (02:59:59Z → 03:00:00Z) cobrem os dois dias sem buraco */
    const LE = [{ id: 1, file_name: 'a.csv', begin_date: '2026-12-20T03:00:00Z', end_date: '2026-12-21T02:59:59Z', generation_date: '2026-12-21T06:00:00Z', status: 'enabled' },
      { id: 2, file_name: 'b.csv', begin_date: '2026-12-21T03:00:00Z', end_date: '2026-12-22T02:59:59Z', generation_date: '2026-12-22T06:00:00Z', status: 'enabled' }];
    const um = [CAB, L('2026-12-20T10:00:00.000-03:00', '1', 'payment', '10.00', '0.00', '10.00', '0.00', '0.00', '', '2000020300000008', '')].join('\n') + '\n';
    const e2 = mundo({ lista: LE, arq: { 'a.csv': um, 'b.csv': CAB + '\n' } });
    assert.deepStrictEqual((await E.consultar(e2.o, { de: '2026-12-20', ate: '2026-12-21' })).avisos, []);
    /* …e com um buraco de horas entre eles, o dia do buraco é incompleto */
    LE[1].begin_date = '2026-12-21T09:00:00Z';
    const e3 = mundo({ lista: LE, arq: { 'a.csv': um, 'b.csv': CAB + '\n' } });
    assert.ok((await E.consultar(e3.o, { de: '2026-12-20', ate: '2026-12-21' })).avisos.some((x) => /INCOMPLETO em 1 dia\(s\) \(2026-12-21\)/.test(x)));
  }

  /* 10. (Codex #1707) relatório SEM a coluna de tarifa/envio: o número não existe — null e aviso, nunca zero */
  {
    const curto = 'DATE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,ORDER_ID\n2026-12-02T10:00:00.000-03:00,release,payment,83.00,0.00,' + V1 + '\n';
    const s = mundo({ arq: Object.assign({}, ARQ, { 'reserve-liberacoes-amb-manual-2026-12-11.csv': curto }) });
    const rs = await E.consultar(s.o, { de: '2026-12-01', ate: '2026-12-06' });
    assert.deepStrictEqual([rs.total.entrou, rs.total.tarifa, rs.total.envio, rs.por_descricao[0].tarifa, rs.por_descricao[0].envio], [83, null, null, null, null]);
    assert.ok(rs.avisos.some((x) => /SEM a coluna de .*tarifa.*envio.*não é zero/.test(x)), rs.avisos.join(' | '));
    const vs = await E.consultar(s.o, { de: '2026-12-01', ate: '2026-12-06', venda: V1 });
    assert.deepStrictEqual([vs.total.tarifa, vs.lancamentos[0].tarifa, vs.lancamentos[0].envio], [null, null, null]);
    assert.strictEqual((await E.consultar(s.o, { de: '2026-12-01', ate: '2026-12-06', por_venda: true })).vendas[0].tarifa, null);
    /* com as colunas, zero é zero (o payout não tem tarifa) e não há aviso */
    assert.strictEqual(r.por_descricao.find((d) => d.descricao === 'payout').tarifa, 0);
  }

  /* 10b. (Codex #1707) o MESMO lançamento em dois relatórios, um com a coluna da tarifa e outro sem: é UM (não dois), e a tarifa
          que um deles traz é aproveitada; duas linhas iguais dentro de um relatório continuam sendo duas */
  {
    const VX = '2000020300000021';
    const comTarifa = 'DATE,SOURCE_ID,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,MP_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,ORDER_ID\n2026-12-07T10:00:00.000-03:00,77,release,payment,100.00,0.00,-10.00,-5.00,' + VX + '\n';
    const semTarifa = 'DATE,SOURCE_ID,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,ORDER_ID\n2026-12-07T10:00:00.000-03:00,77,release,payment,100.00,0.00,' + VX + '\n';
    for (const [grande, diario] of [[comTarifa, semTarifa], [semTarifa, comTarifa]]) {
      const q = mundo({ arq: Object.assign({}, ARQ, { 'reserve-liberacoes-amb-manual-2026-12-11.csv': grande, 'reserve-liberacoes-amb-2026-12-08.csv': diario }) });
      const rq = await E.consultar(q.o, { de: '2026-12-07', ate: '2026-12-07' });
      assert.deepStrictEqual([rq.total.lancamentos, rq.total.entrou, rq.total.liquido, rq.total.tarifa, rq.total.envio], [1, 100, 100, -10, -5]);
      assert.ok(!rq.avisos.some((x) => /SEM a coluna de [^:]*(tarifa|envio)/.test(x)), 'a tarifa e o envio vieram de um dos dois: não faltam');
    }
    const q2 = mundo({ arq: Object.assign({}, ARQ, { 'reserve-liberacoes-amb-manual-2026-12-11.csv': semTarifa + semTarifa.split('\n')[1] + '\n', 'reserve-liberacoes-amb-2026-12-08.csv': comTarifa }) });
    const rq2 = await E.consultar(q2.o, { de: '2026-12-07', ate: '2026-12-07' });
    assert.deepStrictEqual([rq2.total.lancamentos, rq2.total.entrou, rq2.total.tarifa], [2, 200, null], 'duas iguais num relatório são duas; a 2ª não tem tarifa em lugar nenhum → null');
    assert.ok(rq2.avisos.some((x) => /SEM a coluna de .*tarifa/.test(x)));
  }

  /* 10c. (Codex #1707) a coluna ausente é POR SOMA: um lançamento de outro dia (ou de outra venda) sem a tarifa não apaga a
          tarifa conhecida desta venda, deste dia, desta descrição */
  {
    const VK = '2000020300000031', VS = '2000020300000032';
    const misto = { 'reserve-liberacoes-amb-manual-2026-12-11.csv': 'DATE,SOURCE_ID,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,MP_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,ORDER_ID\n2026-12-02T10:00:00.000-03:00,81,release,payment,100.00,0.00,-10.00,-5.00,' + VK + '\n',
      'reserve-liberacoes-amb-2026-12-08.csv': 'DATE,SOURCE_ID,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,ORDER_ID\n2026-12-07T10:00:00.000-03:00,82,release,refund,20.00,0.00,' + VS + '\n' };
    const k = mundo({ arq: Object.assign({}, ARQ, misto) });
    /* só o dia 02: nenhum lançamento do período está sem a coluna → números e nenhum aviso */
    const k1 = await E.consultar(k.o, { de: '2026-12-02', ate: '2026-12-02' });
    assert.deepStrictEqual([k1.total.tarifa, k1.total.envio, k1.avisos.filter((x) => /SEM a coluna de [^(]*(tarifa|envio)/.test(x)).length], [-10, -5, 0]);
    /* os dois dias: o total geral não tem tarifa (null), mas a descrição, o dia e a venda que a têm continuam com ela */
    const k2 = await E.consultar(k.o, { de: '2026-12-01', ate: '2026-12-08' });
    assert.deepStrictEqual([k2.total.tarifa, k2.por_descricao.find((d) => d.descricao === 'payment').tarifa, k2.por_descricao.find((d) => d.descricao === 'refund').tarifa], [null, -10, null]);
    assert.ok(k2.avisos.some((x) => /SEM a coluna de [^(]*tarifa/.test(x)));
    const k3 = await E.consultar(k.o, { de: '2026-12-01', ate: '2026-12-08', por_venda: true });
    assert.deepStrictEqual(k3.vendas.map((x) => [x.venda, x.tarifa, x.envio]), [[VK, -10, -5], [VS, null, null]]);
    assert.deepStrictEqual((await E.consultar(k.o, { de: '2026-12-01', ate: '2026-12-08', venda: VK })).total.tarifa, -10);
    /* o relatório grande (lido porque cobre o dia) tem um lançamento do dia 01 sem a tarifa; pedindo só o dia 07, que a tem,
       não há aviso nem null: o que falta está fora do período */
    const inv = { 'reserve-liberacoes-amb-manual-2026-12-11.csv': 'DATE,SOURCE_ID,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,ORDER_ID\n2026-12-01T10:00:00.000-03:00,91,release,refund,20.00,0.00,' + VS + '\n',
      'reserve-liberacoes-amb-2026-12-08.csv': 'DATE,SOURCE_ID,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,MP_FEE_AMOUNT,SHIPPING_FEE_AMOUNT,ORDER_ID\n2026-12-07T10:00:00.000-03:00,92,release,payment,100.00,0.00,-10.00,-5.00,' + VK + '\n' };
    const ki = mundo({ arq: Object.assign({}, ARQ, inv) });
    const k5 = await E.consultar(ki.o, { de: '2026-12-07', ate: '2026-12-07' });
    assert.deepStrictEqual([k5.total.lancamentos, k5.total.tarifa, k5.avisos.filter((x) => /SEM a coluna de [^(]*(tarifa|envio)/.test(x)).length], [1, -10, 0]);
    const k4 = await E.consultar(k.o, { de: '2026-12-01', ate: '2026-12-08', descricao: 'payment' });
    assert.deepStrictEqual([k4.total.tarifa, k4.por_dia[0].tarifa], [-10, -10]);
  }

  /* 11. (Codex #1707) lançamento que só tem o número do ENVIO é ligado à venda daquele envio: o líquido da venda é o mesmo
         pedindo pela venda ou pelo envio; envio com duas vendas não é adivinhado */
  {
    const VA = '2000020300000011', VB = '2000020300000012', VC = '2000020300000013';
    const lig = [CAB,
      L('2026-12-02T10:00:00.000-03:00', '1', 'payment', '100.00', '0.00', '100.00', '0.00', '0.00', '555001', VA, ''),
      L('2026-12-03T10:00:00.000-03:00', '2', 'shipping', '0.00', '5.00', '-5.00', '0.00', '-5.00', '555001', '', ''),
      /* um envio com DUAS vendas (carrinho): o débito avulso dele não é de nenhuma das duas com certeza */
      L('2026-12-02T11:00:00.000-03:00', '3', 'payment', '50.00', '0.00', '50.00', '0.00', '0.00', '555002', VB, ''),
      L('2026-12-02T11:00:00.000-03:00', '4', 'payment', '60.00', '0.00', '60.00', '0.00', '0.00', '555002', VC, ''),
      L('2026-12-03T11:00:00.000-03:00', '5', 'shipping', '0.00', '7.00', '-7.00', '0.00', '-7.00', '555002', '', ''),
    ].join('\n') + '\n';
    const g2 = mundo({ arq: Object.assign({}, ARQ, { 'reserve-liberacoes-amb-manual-2026-12-11.csv': lig }) });
    const pelaVenda = await E.consultar(g2.o, { de: '2026-12-01', ate: '2026-12-06', venda: VA });
    const peloEnvio = await E.consultar(g2.o, { de: '2026-12-01', ate: '2026-12-06', venda: '555001' });
    assert.deepStrictEqual([pelaVenda.liquido, peloEnvio.liquido, pelaVenda.lancamentos.length, pelaVenda.lancamentos[1].ligado_a_venda_pelo, pelaVenda.lancamentos[0].ligado_a_venda_pelo], [95, 95, 2, 'envio', undefined]);
    const pv2 = await E.consultar(g2.o, { de: '2026-12-01', ate: '2026-12-06', por_venda: true });
    assert.deepStrictEqual(pv2.vendas.map((x) => [x.venda, x.liquido, x.lancamentos]), [[null, -7, 1], [VA, 95, 2], [VB, 50, 1], [VC, 60, 1]]);
    /* a ligação vale mesmo quando o pagamento foi liberado FORA do período pedido (o relatório lido o traz) */
    const soDia3 = await E.consultar(g2.o, { de: '2026-12-03', ate: '2026-12-03', por_venda: true });
    assert.deepStrictEqual(soDia3.vendas.map((x) => [x.venda, x.liquido]), [[null, -7], [VA, -5]]);

    /* (Codex #1707) o caminho inverso: o reembolso que só traz a VENDA entra na busca pelo pacote e pelo envio dela */
    const VD = '2000020300000021', PD = '2000016500000021';
    const rev = [CAB,
      L('2026-12-02T10:00:00.000-03:00', '1', 'payment', '100.00', '0.00', '100.00', '0.00', '0.00', '555003', VD, PD),
      L('2026-12-03T10:00:00.000-03:00', '2', 'refund', '0.00', '40.00', '-40.00', '0.00', '0.00', '', VD, ''),
    ].join('\n') + '\n';
    const g3 = mundo({ arq: Object.assign({}, ARQ, { 'reserve-liberacoes-amb-manual-2026-12-11.csv': rev }) });
    const liq = [];
    for (const id of [VD, PD, '555003']) liq.push((await E.consultar(g3.o, { de: '2026-12-01', ate: '2026-12-06', venda: id })).liquido);
    assert.deepStrictEqual(liq, [60, 60, 60]);
    /* …e quando a venda tem pacote mas NÃO tem envio (retirada), o reembolso entra pela busca do pacote do mesmo jeito */
    const semEnvio = [CAB,
      L('2026-12-02T10:00:00.000-03:00', '1', 'payment', '100.00', '0.00', '100.00', '0.00', '0.00', '', VD, PD),
      L('2026-12-03T10:00:00.000-03:00', '2', 'refund', '0.00', '40.00', '-40.00', '0.00', '0.00', '', VD, ''),
    ].join('\n') + '\n';
    const g4 = mundo({ arq: Object.assign({}, ARQ, { 'reserve-liberacoes-amb-manual-2026-12-11.csv': semEnvio }) });
    assert.strictEqual((await E.consultar(g4.o, { de: '2026-12-01', ate: '2026-12-06', venda: PD })).liquido, 60);
  }

  /* 12. (Codex #1707) o prazo é da consulta INTEIRA: relatório que não coube não é baixado agora, e é dito */
  {
    const d = mundo();
    const lento = d.o.fetch;
    d.o.fetch = async (url, op) => { if (/\.csv$/.test(url)) d.passa(40000); return lento(url, op); };   /* cada arquivo "leva" 40 s */
    const rl = await E.consultar(d.o, { de: '2026-12-01', ate: '2026-12-13' });
    assert.strictEqual(d.pedidos.filter((x) => /\.csv$/.test(x)).length, 2, 'o 3º arquivo não é pedido depois de estourar o prazo');
    assert.ok(rl.avisos.some((x) => /1 relatório\(s\) do período não foram baixados nesta consulta/.test(x)), rl.avisos.join(' | '));
    /* na consulta seguinte os dois já estão no disco: só o que faltou é baixado */
    const n2 = d.pedidos.length; d.o.fetch = lento;
    const rl2 = await E.consultar(d.o, { de: '2026-12-01', ate: '2026-12-13' });
    assert.ok(d.pedidos.slice(n2).filter((x) => /\.csv$/.test(x)).length === 1 && !rl2.avisos.some((x) => /não foram baixados/.test(x)));
  }

  /* 8. é consulta dos olhos (chat e conector), só GET no módulo */
  const O = require('../lib/checkout/chat-olhos');
  assert.ok(O.FERRAMENTAS.some((f) => f.name === 'extrato_mercado_pago') && /extrato do Mercado Pago/.test(O.descrever('extrato_mercado_pago', { de: '2026-12-01', ate: '2026-12-10' })));
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'chat-extrato-mp.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/method:\s*'(POST|PUT|DELETE|PATCH)'/.test(fonte) && /method: 'GET'/.test(fonte));
  console.log('ok — extrato do Mercado Pago: só GET, relatórios sobrepostos sem repetir, dia da liberação, dias sem relatório ditos, por descrição / por venda / uma venda, falha dita, token não sai');
})().catch((e) => { console.error(e); process.exit(1); });
