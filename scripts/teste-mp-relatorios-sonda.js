'use strict';
/* 24/12/2026 — a sonda dos relatórios do Mercado Pago (lib/mp-relatorios-sonda): só GET, nada de gente nem de credencial na
   resposta, e do arquivo só o cabeçalho e as contagens. E a rota `?sonda=mp` usa o token DA EMPRESA. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const S = require('../lib/mp-relatorios-sonda');

const TOKEN = 'APP_USR-segredo-123';
const CSV = 'DATE;SOURCE_ID;EXTERNAL_REFERENCE;RECORD_TYPE;DESCRIPTION;NET_DEBIT_AMOUNT;PAYER_NAME\n' +
  '2026-12-18;111;2000019889159892;release;payment;0;Fulana de Tal\n2026-12-18;112;;release;tax_withholding;21.76;\n2026-12-19;113;;release;payment;0;Beltrano\n';
function mp(respostas) {
  const pedidos = [], corpos = [];
  return { pedidos, corpos, fetch: async (url, op) => {
    pedidos.push([op.method, url.replace('https://api.mercadopago.com', ''), op.headers.Authorization]);
    const achou = Object.keys(respostas).find((k) => url.endsWith(k));
    const r = achou ? respostas[achou] : [404, { message: 'not found' }];
    const txt = typeof r[1] === 'string' ? r[1] : JSON.stringify(r[1]);
    const estado = { lidos: 0, solto: false };
    if (op.signal) op.signal.addEventListener('abort', () => { estado.solto = true; });
    corpos.push(estado);
    /* o corpo vem aos pedaços (como na rede); `r[2]` = o content-length que o servidor diz */
    return { status: r[0], headers: { get: (h) => (h === 'content-length' && r[2] != null ? String(r[2]) : null) },
      body: (async function* () { for (let i = 0; i < txt.length; i += 1000) { if (estado.solto) return; estado.lidos += 1; yield Buffer.from(txt.slice(i, i + 1000), 'utf8'); } })() };
  } };
}
const CONFIG = { file_name_prefix: 'release-report', scheduled: true, frequency: { hour: 0, type: 'daily', value: 1 }, columns: [{ key: 'DATE' }, { key: 'DESCRIPTION' }],
  sftp_info: { server: 'sftp.x.com', password: 'senha-do-sftp', username: 'u' }, notification_email_list: ['dono@empresa.com'] };
const LISTA = [{ id: 1, file_name: 'release-report-velho.csv', generation_date: '2026-12-01T03:00:00Z', begin_date: '2026-11-30T00:00:00Z', end_date: '2026-12-01T00:00:00Z', status: 'processed', account_id: 999, user_id: 888 },
  { id: 2, file_name: 'release-report-novo.csv', generation_date: '2026-12-23T03:00:00Z', begin_date: '2026-12-22T00:00:00Z', end_date: '2026-12-23T00:00:00Z', status: 'processed', created_from: 'schedule' }];

(async () => {
  /* 1. o caminho feliz, com &arquivo=1: só GET, na ordem; o que sai e o que NÃO sai */
  const m = mp({ '/release_report/config': [200, CONFIG], '/release_report/list': [200, LISTA], '/release_report/release-report-novo.csv': [200, CSV],
    '/settlement_report/config': [404, { message: 'config not found for user access_token=APP_USR-vazou' }], '/settlement_report/list': [200, []] });
  const r = await S.sondarMP({ token: TOKEN, fetch: m.fetch, arquivo: true });
  assert.deepStrictEqual(m.pedidos.map((p) => p[0] + ' ' + p[1]), ['GET /v1/account/release_report/config', 'GET /v1/account/release_report/list', 'GET /v1/account/release_report/release-report-novo.csv',
    'GET /v1/account/settlement_report/config', 'GET /v1/account/settlement_report/list']);
  assert.ok(m.pedidos.every((p) => p[2] === 'Bearer ' + TOKEN));
  assert.strictEqual(r.ok, true);
  const txt = JSON.stringify(r);
  for (const proibido of [TOKEN, 'senha-do-sftp', 'sftp.x.com', 'dono@empresa.com', 'Fulana', 'Beltrano', '2000019889159892', 'APP_USR-vazou']) assert.ok(!txt.includes(proibido), 'vazou: ' + proibido);
  const [cfg, lista, arq, cfg2, lista2] = r.passos;
  assert.deepStrictEqual([cfg.resposta.scheduled, cfg.resposta.columns, cfg.resposta.sftp_info, cfg.resposta.notification_email_list, cfg.resposta.frequency], [true, ['DATE', 'DESCRIPTION'], '[omitido pela sonda]', '1 e-mail(s) [omitidos]', CONFIG.frequency]);
  assert.deepStrictEqual([lista.resposta.total, lista.resposta.os_mais_novos.map((x) => x.file_name), lista.resposta.os_mais_novos[1].account_id], [2, ['release-report-novo.csv', 'release-report-velho.csv'], undefined]);
  assert.deepStrictEqual(arq.resposta, { periodo: { de: '2026-12-22T00:00:00Z', ate: '2026-12-23T00:00:00Z' }, separador: ';', colunas: ['DATE', 'SOURCE_ID', 'EXTERNAL_REFERENCE', 'RECORD_TYPE', 'DESCRIPTION', 'NET_DEBIT_AMOUNT', 'PAYER_NAME'], linhas: 3,
    contagem: { RECORD_TYPE: { release: 3 }, DESCRIPTION: { payment: 2, tax_withholding: 1 } },
    /* (24/12) o total por descrição: é o que diz "o DIFAL está aqui, e quanto" sem mostrar transação */
    somas: { DESCRIPTION: { payment: { linhas: 2, NET_DEBIT_AMOUNT: 0 }, tax_withholding: { linhas: 1, NET_DEBIT_AMOUNT: 21.76 } } } });
  /* as somas: vírgula decimal e ponto de milhar, vazio = 0, e o que não é número é CONTADO (não vira zero calado); por imposto também */
  const sm = S.resumoDoCsv('DESCRIPTION;NET_DEBIT_AMOUNT;TAX_DETAIL;NET_CREDIT_AMOUNT;TAXES_AMOUNT\npayment;0;;"1.117,21";\ntax_withholding;21.76;difal;0;0.10\ntax_withholding;x;difal;;0,20\n').somas;
  assert.deepStrictEqual(sm, { DESCRIPTION: { tax_withholding: { linhas: 2, NET_CREDIT_AMOUNT: 0, NET_DEBIT_AMOUNT: 21.76, TAXES_AMOUNT: 0.3, ilegiveis: 1 }, payment: { linhas: 1, NET_CREDIT_AMOUNT: 1117.21, NET_DEBIT_AMOUNT: 0, TAXES_AMOUNT: 0 } },
    TAX_DETAIL: { difal: { linhas: 2, NET_CREDIT_AMOUNT: 0, NET_DEBIT_AMOUNT: 21.76, TAXES_AMOUNT: 0.3, ilegiveis: 1 }, '(vazio)': { linhas: 1, NET_CREDIT_AMOUNT: 1117.21, NET_DEBIT_AMOUNT: 0, TAXES_AMOUNT: 0 } } });
  assert.deepStrictEqual(['1.234,56', '-12,3', '1234.5', '', 'abc', '1,234.56', '0.1'].map(S.numeroDoCsv), [1234.56, -12.3, 1234.5, 0, null, null, 0.1]);
  assert.ok(!('somas' in S.resumoDoCsv('A;DESCRIPTION\n1;x\n')), 'sem coluna de valor não há somas');
  /* centavos: 0,1 + 0,2 não vira 0,30000000000000004 */
  assert.strictEqual(S.resumoDoCsv('DESCRIPTION;NET_DEBIT_AMOUNT\na;1.15\na;2.3\n').somas.DESCRIPTION.a.NET_DEBIT_AMOUNT, 3.45);
  assert.deepStrictEqual([cfg2.http, cfg2.resposta_do_mp, cfg2.resposta, lista2.resposta], [404, 'config not found for user access_token=[omitido]', undefined, { total: 0, os_mais_novos: [] }]);

  /* 2. sem &arquivo=1 não baixa arquivo nenhum */
  const m2 = mp({ '/release_report/config': [200, CONFIG], '/release_report/list': [200, LISTA] });
  await S.sondarMP({ token: TOKEN, fetch: m2.fetch });
  assert.deepStrictEqual(m2.pedidos.length, 4);
  assert.ok(m2.pedidos.every((p) => p[0] === 'GET' && !/\.csv$/.test(p[1])));

  /* 3. nome de arquivo esquisito não vira caminho; token que não alcança = ok false; sem token nem tenta */
  const m3 = mp({ '/release_report/list': [200, [{ file_name: '../../v1/payments/1?x=.csv', generation_date: '2026-12-23' }]] });
  const r3 = await S.sondarMP({ token: TOKEN, fetch: m3.fetch, arquivo: true });
  assert.ok(m3.pedidos.every((p) => !p[1].includes('payments')) && r3.passos.some((p) => /nenhum dos mais novos/.test(p.pulado || '')));
  const m4 = mp({ '/release_report/config': [403, { message: 'forbidden' }], '/release_report/list': [403, {}], '/settlement_report/config': [401, {}], '/settlement_report/list': [401, {}] });
  assert.strictEqual((await S.sondarMP({ token: TOKEN, fetch: m4.fetch })).ok, false);
  const m5 = mp({});
  const r5 = await S.sondarMP({ token: '', fetch: m5.fetch });
  assert.deepStrictEqual([r5.ok, m5.pedidos.length, /sem o token/.test(r5.erro)], [false, 0, true]);
  /* rede que cai: o erro não leva o token */
  const r6 = await S.sondarMP({ token: TOKEN, fetch: async () => { throw new Error('falhou em https://x/?access_token=' + TOKEN + ' Bearer ' + TOKEN); } });
  assert.ok(r6.ok === false && !JSON.stringify(r6).includes(TOKEN));
  /* lista que não é lista; CSV com vírgula e vazio */
  const m7 = mp({ '/release_report/list': [200, { erro: 1 }] });
  assert.ok((await S.sondarMP({ token: TOKEN, fetch: m7.fetch })).passos[1].erro);
  assert.deepStrictEqual([S.resumoDoCsv('').linhas, S.resumoDoCsv('A,DESCRIPTION\n1,x\n2,x\n').contagem], [0, { DESCRIPTION: { x: 2 } }]);
  /* (Codex #1652) valor entre aspas com o separador dentro, e quebra de linha dentro das aspas: a coluna não desloca, a linha é uma */
  const q = S.resumoDoCsv('SOURCE_ID,NET_DEBIT_AMOUNT,DESCRIPTION\n111,"21,76",tax_withholding\n112,"1,00","pay\nment"\n');
  assert.deepStrictEqual([q.linhas, q.contagem, q.colunas], [2, { DESCRIPTION: { tax_withholding: 1, 'pay\nment': 1 } }, ['SOURCE_ID', 'NET_DEBIT_AMOUNT', 'DESCRIPTION']]);
  assert.ok(S.resumoDoCsv('A;DESCRIPTION\n1;"cortado').erro && !('contagem' in S.resumoDoCsv('A;DESCRIPTION\n1;"cortado')));
  assert.deepStrictEqual(S.resumoDoCsv('A;B\n1;2\n').contagem, {});
  /* (Codex #1652) arquivo maior que o teto: o download PARA no meio (não lê tudo pra depois recusar) */
  const gordo = 'DATE;DESCRIPTION\n' + '2026-12-18;payment\n'.repeat(Math.ceil((S.MAX_ARQUIVO + 200000) / 19));
  const m8 = mp({ '/release_report/list': [200, LISTA], '/release_report/release-report-novo.csv': [200, gordo] });
  const r8 = await S.sondarMP({ token: TOKEN, fetch: m8.fetch, arquivo: true });
  const p8 = r8.passos.find((p) => /mais novo/.test(p.passo)), c8 = m8.corpos[2];
  assert.ok(/parou de baixar/.test(p8.pulado) && !p8.resposta && c8.solto === true && c8.lidos * 1000 <= S.MAX_ARQUIVO + 2000 && c8.lidos * 1000 < gordo.length - 100000, 'o arquivo grande não é baixado inteiro');
  /* …e quando o servidor já diz o tamanho, nem começa a ler */
  const m9 = mp({ '/release_report/list': [200, LISTA], '/release_report/release-report-novo.csv': [200, CSV, S.MAX_ARQUIVO + 1] });
  const r9 = await S.sondarMP({ token: TOKEN, fetch: m9.fetch, arquivo: true });
  assert.ok(/parou de baixar/.test(r9.passos.find((p) => /mais novo/.test(p.passo)).pulado) && m9.corpos[2].lidos === 0 && m9.corpos[2].solto);
  /* o fetch DE PRODUÇÃO é o node-fetch 2: o corpo é um fluxo do Node (sem getReader) — o teto tem que valer nele */
  {
    const { Readable } = require('stream');
    assert.ok(/^2\./.test(require('node-fetch/package.json').version), 'se o node-fetch mudar de versão, reveja a leitura do corpo');
    let puxados = 0, destruido = false;
    const fluxo = new Readable({ read() { puxados++; this.push(Buffer.alloc(256 * 1024, 97)); }, destroy(e, cb) { destruido = true; cb(null); } });
    assert.strictEqual(typeof fluxo.getReader, 'undefined');
    const c = await S.corpoAteOTeto({ headers: { get: () => null }, body: fluxo }, S.MAX_ARQUIVO, () => fluxo.destroy());
    assert.ok(c.grande === true && destruido && puxados * 256 * 1024 < S.MAX_ARQUIVO * 2, 'no fluxo do Node o download para no teto');
    const pequeno = await S.corpoAteOTeto({ headers: { get: () => null }, body: Readable.from([Buffer.from('ab'), Buffer.from('c')]) }, 10, () => {});
    assert.strictEqual(pequeno.buf.toString(), 'abc');
    /* resposta que não dá pra ler aos pedaços: recusa (não cai no text() que lê tudo) */
    let leuTudo = false;
    await assert.rejects(S.corpoAteOTeto({ headers: { get: () => null }, text: async () => { leuTudo = true; return 'x'; } }, 10, () => {}), /aos pedaços/);
    assert.strictEqual(leuTudo, false);
  }
  /* a configuração: objeto que a sonda não conhece não sai; a frequência sai só com os três campos */
  assert.deepStrictEqual(S.configSemSegredo({ outro: { email: 'x@y.com' }, frequency: { type: 'daily', value: 1, hour: 3, extra: 'x@y.com' }, texto: 'token=abc' }), { outro: '[omitido pela sonda]', frequency: { type: 'daily', value: 1, hour: 3 }, texto: 'token=[omitido]' });
  /* o prazo total: passo que não cabe nem começa */
  const m10 = mp({});
  const r10 = await S.sondarMP({ token: TOKEN, fetch: m10.fetch, prazoTotalMs: 1 });
  assert.ok(m10.pedidos.length === 0 && r10.ok === false && r10.passos.length === 4 && r10.passos.every((p) => /prazo total/.test(p.pulado)));

  /* 4. a rota: só GET no módulo, e o token é o DA EMPRESA */
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'lib', 'mp-relatorios-sonda.js'), 'utf8');
  assert.ok(!/method:\s*'(POST|PUT|DELETE|PATCH)'/.test(fonte), 'a sonda só faz GET');
  const rota = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'chat-analise.js'), 'utf8');
  assert.ok(rota.split("const variavel = 'MP_ACCESS_TOKEN_' + String(ctx.empresa).toUpperCase();").length === 2 && rota.includes("sondarMP({ token: tokenMP.token,") && !/MP_ACCESS_TOKEN_(GIRASSOL|AMB|GOOD)'/.test(rota) && rota.indexOf("get('sonda') === 'mp'") > rota.indexOf("json(res, 404, { error: 'not found' }); return true; }"), 'a rota vem depois da trava de admin e usa o token da empresa');
  console.log('ok — sonda dos relatórios do Mercado Pago: só GET, sem token/SFTP/e-mail/gente/valor na resposta, arquivo só com cabeçalho e contagens, token da empresa');
})().catch((e) => { console.error(e); process.exit(1); });
