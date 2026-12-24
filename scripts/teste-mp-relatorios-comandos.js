'use strict';
/* 24/12/2026 — os três comandos de ESCRITA no Mercado Pago que o dono autorizou ("faz então"): configurar o relatório de
   Liberações, gerar um período e ligar a geração diária (lib/mp-relatorios-comandos). A prévia não envia nada; executar só com o
   código da prévia de hoje; o que já existe não é refeito; nada além dos três POST; token nunca sai. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../lib/mp-relatorios-comandos');

const TOKEN = 'APP_USR-segredo-456';
const HOJE = '2026-12-24';
function mp(estado) {
  const e = Object.assign({ config: null, lista: [], respostas: {} }, estado);
  const pedidos = [];
  const fetch = async (url, op) => {
    const caminho = url.replace('https://api.mercadopago.com', '');
    pedidos.push({ m: op.method, caminho, corpo: op.body ? JSON.parse(op.body) : null, auth: op.headers.Authorization, tipo: op.headers['Content-Type'] || null });
    let r;
    const forcado = e.respostas[op.method + ' ' + caminho];
    if (forcado === 'cai') throw new Error('rede caiu com Bearer ' + TOKEN);
    if (forcado) r = forcado;
    else if (op.method === 'GET' && caminho.endsWith('/config')) r = e.config ? [200, e.config] : [404, { message: 'Configuration not found for user' }];
    else if (op.method === 'GET' && caminho.endsWith('/list')) r = [200, e.lista];
    else if (op.method === 'POST' && caminho.endsWith('/config')) { e.config = Object.assign({ scheduled: false, separator: ',' }, JSON.parse(op.body)); r = [201, e.config]; }
    else if (op.method === 'POST' && caminho.endsWith('/schedule')) { e.config.scheduled = true; r = [200, { id: 9, status: 'pending', created_from: 'schedule', account_id: 777 }]; }
    else if (op.method === 'POST') { const b = JSON.parse(op.body); e.lista.push({ id: 5, begin_date: b.begin_date, end_date: b.end_date, status: 'pending', created_from: 'manual' }); r = [202, { id: 5, begin_date: b.begin_date, end_date: b.end_date, status: 'pending', created_from: 'manual', user_id: 888 }]; }
    else r = [404, {}];
    const txt = typeof r[1] === 'string' ? r[1] : JSON.stringify(r[1]);
    return { status: r[0], headers: { get: () => null }, body: (async function* () { yield Buffer.from(txt, 'utf8'); })() };
  };
  return { e, pedidos, fetch, posts: () => pedidos.filter((p) => p.m !== 'GET') };
}
const com = (m, extra) => Object.assign({ token: TOKEN, fetch: m.fetch, empresa: 'amb', hoje: HOJE }, extra || {});

(async () => {
  /* 1. CONFIGURAR: a prévia só faz GET e mostra o POST exato; executar sem código, ou com código errado, não envia */
  const m = mp();
  const p1 = await C.previa(com(m), 'configurar');
  assert.ok(p1.ok && p1.previa && p1.enviado === false && p1.pode === true && /^[0-9a-f]{10}$/.test(p1.confirmar));
  assert.deepStrictEqual([m.posts().length, p1.vou_enviar.metodo, p1.vou_enviar.caminho, p1.estado_agora.configuracao], [0, 'POST', '/v1/account/release_report/config', 'não existe']);
  const corpo = p1.vou_enviar.corpo;
  assert.deepStrictEqual([corpo.file_name_prefix, corpo.display_timezone, corpo.frequency, corpo.columns.length, corpo.columns[0]], ['liberacoes-amb', 'GMT-03', { hour: 0, type: 'daily', value: 1 }, C.COLUNAS.length, { key: 'DATE' }]);
  /* as colunas: o que identifica a venda e o imposto está; nada do pagador */
  for (const c of ['DESCRIPTION', 'NET_DEBIT_AMOUNT', 'TAXES_AMOUNT', 'TAX_DETAIL', 'ORDER_ID', 'SHIPPING_ID', 'PACK_ID']) assert.ok(C.COLUNAS.includes(c), c);
  for (const c of ['CARD_INITIAL_NUMBER', 'LAST_FOUR_DIGITS', 'PAYOUT_BANK_ACCOUNT_NUMBER', 'METADATA', 'SALE_DETAIL', 'ISSUER_NAME']) assert.ok(!C.COLUNAS.includes(c), c);
  assert.ok(!('notification_email_list' in corpo) && !('sftp_info' in corpo));
  /* (24/12, medido na AMBTotal) `value: 0` foi recusado pelo Mercado Pago ("Invalid frequency"): o padrão é `value: 1`; a outra
     forma — sem o `value` — é pedida por `frequencia`, aparece inteira na prévia e tem OUTRO código; fora das duas, recusa */
  {
    const f = mp();
    const ps = await C.previa(com(f, { frequencia: 'sem-valor' }), 'configurar');
    assert.deepStrictEqual([ps.vou_enviar.corpo.frequency, 'value' in ps.vou_enviar.corpo.frequency, ps.pode], [{ hour: 0, type: 'daily' }, false, true]);
    assert.notStrictEqual(ps.confirmar, p1.confirmar);
    assert.deepStrictEqual((await C.previa(com(f, { frequencia: 'valor-1' }), 'configurar')).confirmar, p1.confirmar);
    assert.ok((await C.executar(com(f, { frequencia: 'sem-valor' }), 'configurar', p1.confirmar)).enviado === false, 'o código de uma frequência não executa a outra');
    for (const ruim of ['valor-0', 'mensal', '__proto__', 'constructor', '{"hour":5}']) { const r = await C.previa(com(f, { frequencia: ruim }), 'configurar'); assert.ok(r.ok === false && /frequencia desconhecida/.test(r.erro), ruim); }
    assert.strictEqual(f.posts().length, 0);
    assert.ok(Object.values(C.FREQUENCIAS).every((q) => q.value !== 0), 'value 0 não volta: o Mercado Pago recusa');
    /* recusado por frequência: a resposta diz qual é a outra forma */
    f.e.respostas['POST /v1/account/release_report/config'] = [400, { message: 'Invalid frequency' }];
    const xr = await C.executar(com(f), 'configurar', p1.confirmar);
    assert.ok(xr.ok === false && xr.http === 400 && /nada mudou/.test(xr.leia) && /&frequencia=sem-valor/.test(xr.leia) && !/valor-1/.test(xr.leia));
    const xr2 = await C.executar(com(f, { frequencia: 'sem-valor' }), 'configurar', ps.confirmar);
    assert.ok(/&frequencia=valor-1/.test(xr2.leia));
    f.e.respostas['POST /v1/account/release_report/config'] = [400, { message: 'Invalid columns' }];
    assert.ok(!/frequencia=/.test((await C.executar(com(f), 'configurar', p1.confirmar)).leia));
  }
  for (const cod of [undefined, '', 'errado1234', p1.confirmar.toUpperCase() + 'x']) { const r = await C.executar(com(m), 'configurar', cod); assert.ok(r.ok === false && r.enviado === false && /confirmação/.test(r.erro)); }
  assert.strictEqual(m.posts().length, 0);
  /* o código é daquele corpo, daquela empresa e daquele dia */
  assert.notStrictEqual(p1.confirmar, (await C.previa(com(mp(), { empresa: 'good' }), 'configurar')).confirmar);
  /* (mesmo corpo — o agendar não tem corpo —, empresas diferentes: códigos diferentes) */
  assert.notStrictEqual((await C.previa(com(mp({ config: { scheduled: false } })), 'agendar')).confirmar, (await C.previa(com(mp({ config: { scheduled: false } }), { empresa: 'good' }), 'agendar')).confirmar);
  assert.ok((await C.executar(com(m, { hoje: '2026-12-25' }), 'configurar', p1.confirmar)).enviado === false);
  /* com o código: UM POST, com o corpo da prévia, e o token só no cabeçalho */
  const x1 = await C.executar(com(m), 'configurar', p1.confirmar);
  assert.ok(x1.ok && x1.enviado && x1.http === 201 && x1.resposta.file_name_prefix === 'liberacoes-amb');
  assert.deepStrictEqual(m.posts().map((p) => [p.m, p.caminho, p.tipo, p.auth]), [['POST', '/v1/account/release_report/config', 'application/json', 'Bearer ' + TOKEN]]);
  assert.deepStrictEqual(m.posts()[0].corpo, corpo);
  /* de novo: a configuração já existe → nem a prévia deixa, nem executar envia (mudar a existente não foi autorizado) */
  const p1b = await C.previa(com(m), 'configurar');
  assert.ok(p1b.pode === false && !p1b.confirmar && /JÁ EXISTE/.test(p1b.motivo));
  assert.ok((await C.executar(com(m), 'configurar', p1.confirmar)).enviado === false && m.posts().length === 1);

  /* 2. GERAR: o período de Brasília vira o intervalo em UTC; períodos tortos recusam sem falar com o MP */
  const p2 = await C.previa(com(m, { de: '2026-10-01', ate: '2026-12-23' }), 'gerar');
  assert.deepStrictEqual([p2.pode, p2.vou_enviar.caminho, p2.vou_enviar.corpo], [true, '/v1/account/release_report', { begin_date: '2026-10-01T03:00:00Z', end_date: '2026-12-24T02:59:59Z' }]);
  const antes = m.pedidos.length;
  for (const [de, ate, re] of [['', '', /AAAA-MM-DD/], ['2026-12-10', '2026-12-01', /antes/], ['2026-12-01', HOJE, /até ontem/], ['2026-01-01', '2026-12-23', /máximo/], ['2026-13-40', '2026-12-23', /AAAA-MM-DD/], ['01/12/2026', '2026-12-23', /AAAA-MM-DD/],
    /* (Codex #1669) dia que não existe: não vira o dia seguinte calado */
    ['2026-02-01', '2026-02-29', /existem no calendário/], ['2026-11-31', '2026-12-05', /existem no calendário/], ['2026-02-30', '2026-03-05', /existem no calendário/]]) {
    const r = await C.previa(com(m, { de, ate }), 'gerar'); assert.ok(r.ok === false && re.test(r.erro), de + ' ' + ate + ': ' + r.erro);
  }
  assert.strictEqual(m.pedidos.length, antes, 'período torto não fala com o Mercado Pago');
  assert.ok((await C.executar(com(m, { de: '2026-10-01', ate: '2026-12-22' }), 'gerar', p2.confirmar)).enviado === false, 'o código de um período não serve pra outro');
  const x2 = await C.executar(com(m, { de: '2026-10-01', ate: '2026-12-23' }), 'gerar', p2.confirmar);
  assert.ok(x2.ok && x2.http === 202 && x2.resposta.status === 'pending' && !('user_id' in x2.resposta) && /segundo plano/.test(x2.leia));
  assert.deepStrictEqual(m.posts()[1].corpo, { begin_date: '2026-10-01T03:00:00Z', end_date: '2026-12-24T02:59:59Z' });
  /* o mesmo período de novo: já existe → não gera outro */
  const p2b = await C.previa(com(m, { de: '2026-10-01', ate: '2026-12-23' }), 'gerar');
  assert.ok(p2b.pode === false && /JÁ EXISTE um relatório deste período/.test(p2b.motivo));
  assert.ok((await C.executar(com(m, { de: '2026-10-01', ate: '2026-12-23' }), 'gerar', p2.confirmar)).enviado === false && m.posts().length === 2);

  /* 3. AGENDAR: sem corpo; ligado, não liga de novo */
  const p3 = await C.previa(com(m), 'agendar');
  assert.deepStrictEqual([p3.pode, p3.vou_enviar], [true, { metodo: 'POST', caminho: '/v1/account/release_report/schedule', corpo: null }]);
  const x3 = await C.executar(com(m), 'agendar', p3.confirmar);
  assert.ok(x3.ok && x3.http === 200 && !('account_id' in x3.resposta));
  assert.deepStrictEqual([m.posts()[2].caminho, m.posts()[2].corpo, m.posts()[2].tipo], ['/v1/account/release_report/schedule', null, null]);
  assert.ok(/JÁ ESTÁ LIGADA/.test((await C.previa(com(m), 'agendar')).motivo) && (await C.executar(com(m), 'agendar', p3.confirmar)).enviado === false && m.posts().length === 3);

  /* 4. sem a configuração, gerar e agendar mandam configurar antes */
  const v = mp();
  assert.ok(/configurar/.test((await C.previa(com(v, { de: '2026-12-01', ate: '2026-12-02' }), 'gerar')).motivo) && /configurar/.test((await C.previa(com(v), 'agendar')).motivo));

  /* 5. "não sei" não envia: o GET da configuração/lista falhou → não pode */
  const f = mp({ config: { scheduled: false }, respostas: { 'GET /v1/account/release_report/config': [500, { message: 'erro interno access_token=APP_USR-vazou' }] } });
  const pf = await C.previa(com(f), 'agendar');
  assert.ok(pf.pode === false && /não deu pra ler/.test(pf.motivo) && !JSON.stringify(pf).includes('APP_USR-vazou'));
  const f2 = mp({ config: { scheduled: false }, respostas: { 'GET /v1/account/release_report/list': [200, { nao: 'lista' }] } });
  assert.ok((await C.previa(com(f2, { de: '2026-12-01', ate: '2026-12-02' }), 'gerar')).pode === false);

  /* (Codex #1669) configuração que responde 200 sem dar pra ler (não é JSON, não é objeto, sem o `scheduled`): não envia */
  for (const ruim of [[200, 'isto não é JSON'], [200, []], [200, 'null'], [200, { file_name_prefix: 'x' }], [200, { scheduled: 'sim' }]]) {
    const z = mp({ config: { scheduled: false }, respostas: { 'GET /v1/account/release_report/config': [ruim[0], ruim[1]] } });
    const pz = await C.previa(com(z), 'agendar');
    assert.ok(pz.pode === false && !pz.confirmar && /não deu pra ler|não diz se/.test(pz.motivo), JSON.stringify(ruim[1]) + ': ' + pz.motivo);
    const bom = await C.previa(com(mp({ config: { scheduled: false } })), 'agendar');
    assert.ok((await C.executar(com(z), 'agendar', bom.confirmar)).enviado === false && z.posts().length === 0, 'não envia com a configuração ilegível');
  }
  /* …e vale pro gerar também (que não olha o `scheduled`): configuração que veio como lista, ou 500, não deixa gerar */
  for (const ruim of [[200, []], [200, 'isto não é JSON'], [500, { message: 'x' }]]) {
    const zg = mp({ config: { scheduled: false }, respostas: { 'GET /v1/account/release_report/config': ruim } });
    const pzg = await C.previa(com(zg, { de: '2026-12-01', ate: '2026-12-02' }), 'gerar');
    assert.ok(pzg.pode === false && /não deu pra ler a configuração/.test(pzg.motivo) && zg.pedidos.length === 1, JSON.stringify(ruim));
  }
  const z2 = mp({ config: { scheduled: false }, respostas: { 'GET /v1/account/release_report/list': [200, 'isto não é JSON'] } });
  assert.ok((await C.previa(com(z2, { de: '2026-12-01', ate: '2026-12-02' }), 'gerar')).pode === false);
  /* …e o POST que responde 2xx sem corpo JSON (o agendar pode responder vazio) continua valendo como aceito */
  const z3 = mp({ config: { scheduled: false }, respostas: { 'POST /v1/account/release_report/schedule': [200, ''] } });
  const xz3 = await C.executar(com(z3), 'agendar', (await C.previa(com(z3), 'agendar')).confirmar);
  assert.deepStrictEqual([xz3.ok, xz3.enviado, xz3.http, xz3.resposta], [true, true, 200, null]);

  /* 6. o POST recusado e o POST sem resposta: diz o que houve, sem token */
  const g = mp({ config: { scheduled: false } });
  const pg = await C.previa(com(g), 'agendar');
  g.e.respostas['POST /v1/account/release_report/schedule'] = [400, { message: 'Invalid frequency token=abc' }];
  const xg = await C.executar(com(g), 'agendar', pg.confirmar);
  assert.deepStrictEqual([xg.ok, xg.enviado, xg.http, xg.erro, /nada mudou/.test(xg.leia)], [false, true, 400, 'Invalid frequency token=[omitido]', true]);
  g.e.respostas['POST /v1/account/release_report/schedule'] = 'cai';
  const xg2 = await C.executar(com(g), 'agendar', pg.confirmar);
  assert.ok(xg2.ok === false && xg2.enviado === true && xg2.http === null && /pode ter valido ou não/.test(xg2.leia) && !JSON.stringify(xg2).includes(TOKEN));

  /* 7. comando que não existe, sem token: nada sai */
  const n = mp();
  for (const c of ['apagar', 'desagendar', '', '__proto__', 'constructor']) { const r = await C.previa(com(n), c); const r2 = await C.executar(com(n), c, 'x'); assert.ok(r.ok === false && r2.ok === false, c); }
  assert.ok((await C.previa(com(n, { token: '' }), 'agendar')).ok === false && n.pedidos.length === 0);

  /* 8. dois ao mesmo tempo na mesma empresa: o segundo espera fora */
  const d = mp({ config: { scheduled: false } });
  const pd = await C.previa(com(d), 'agendar');
  const [a, b] = await Promise.all([C.executar(com(d), 'agendar', pd.confirmar), C.executar(com(d), 'agendar', pd.confirmar)]);
  assert.ok([a, b].filter((r) => r.enviado).length === 1 && [a, b].some((r) => /em andamento/.test(r.erro || '')) && d.posts().length === 1);

  /* 9. a lista é FECHADA: no módulo só existe POST nos três caminhos (nada de PUT/DELETE/PATCH) e a rota usa o token da empresa */
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'lib', 'mp-relatorios-comandos.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/'(PUT|DELETE|PATCH)'/.test(fonte), 'só POST (e GET de conferência)');
  assert.deepStrictEqual(C.COMANDOS, { configurar: '/v1/account/release_report/config', gerar: '/v1/account/release_report', agendar: '/v1/account/release_report/schedule' });
  for (const mm of [m, g, d]) assert.ok(mm.pedidos.every((p) => p.m === 'GET' || (p.m === 'POST' && Object.values(C.COMANDOS).includes(p.caminho))));
  const rota = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'chat-analise.js'), 'utf8');
  assert.ok(rota.includes("const dados = { token: tokenMP.token,") && rota.includes("frequencia: urlObj.searchParams.get('frequencia') };") && rota.includes("confirmar ? await CMD.executar(dados, comando, confirmar) : await CMD.previa(dados, comando)") && rota.indexOf("searchParams.has('mp-relatorio')") > rota.indexOf("json(res, 404, { error: 'not found' }); return true; }"), 'a rota vem depois da trava de admin, com prévia por padrão');
  console.log('ok — comandos do Mercado Pago: prévia sem envio, execução só com o código de hoje, não refaz o que existe, só os três POST, "não sei" não envia, token não sai');
})().catch((e) => { console.error(e); process.exit(1); });
