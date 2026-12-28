'use strict';
/* 27/12/2026 — O EXTRATO DO PORTAL DA LEROY PELA API (lib/checkout/mirakl-extrato). O dono: "consegue baixar o leroy merlin daí?".
   A: as variáveis do Render e pra onde a chave pode ir · B: a leitura (servidor de verdade: páginas, recusas, redirecionamento) · C: a soma, conferida contra o ciclo que o dono colou
   · D: o histórico (o que entra, o que não entra) · E: falhas, rodar de novo · F: depois do deploy, a madrugada */
const assert = require('assert'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'), M = require('../lib/checkout/mirakl-extrato'), fetch = require('node-fetch');
const lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mkl-')); dirs.push(d); return d; };
const CHAVE = 'chave-de-mentira-0123456789', URL_OK = 'https://leroy-teste.mirakl.net', ENV = { GOOD_LEROY_TOKEN: CHAVE, GOOD_LEROY_URL: URL_OK };
let _n = 0; const PESSOA = 'Fulano de Tal 111.222.333-44';
/* uma linha do extrato como a Mirakl manda (com o que não pode ser guardado) */
const X = (tipo, valor, pedido, o) => Object.assign({ id: 't' + ++_n, type: tipo, amount: valor, amount_credited: valor > 0 ? valor : null, amount_debited: valor < 0 ? -valor : null, balance: 1, currency_iso_code: 'BRL', payment_state: 'PAID', date_created: '2026-12-01T10:00:00Z',
  entities: pedido ? { order: { id: pedido, commercial_id: pedido.slice(0, -2), payment_info: { imprint_number: PESSOA }, references: { order_reference_for_customer: PESSOA } } } : {} }, o);
/* o ciclo que o dono colou em 27/12 (sem o comprador): 395,80 + 106,26 − 90,37 − 49,00 = 362,69 pagos */
const CICLO = () => [X('ORDER_AMOUNT', 395.8, '0001-A'), X('ORDER_SHIPPING_AMOUNT', 106.26, '0001-A'), X('COMMISSION_FEE', -90.37, '0001-A'), X('SUBSCRIPTION_FEE', -49), X('PAYMENT', -362.69)];
const L = (n, o) => Object.assign({ id: 'l' + n + ((o && o.sku) || ''), empresa: 'good', canal: 'leroy', numero_pedido: 'B' + n, numero_loja: n, data_venda: '2026-11-20', sku: 'S', quantidade: 1, valor_produto: 395.8, valor_nota: 502.06, custo: 100, comissao: 71.24, frete_vendedor: -60, imposto: 50, margem: 234.56, comissao_fonte: 'estimado', frete_fonte: 'estimado' }, o);
const resposta = (data, extra) => ({ ok: true, status: 200, json: async () => Object.assign({ data }, extra) });
function monta(extrato, linhas, x) {
  const est = { idas: [], patches: [], quebra: null }, dir = (x && x.dir) || pasta(), empresa = (x && x.empresa) || 'good';
  const supaReq = async (emp, met, q, corpo) => {
    const f = est.quebra && est.quebra(met); if (f) return f; const u = new URL('http://h/' + q).searchParams; assert.deepStrictEqual([emp, u.get('empresa')], [empresa, 'eq.' + empresa]);
    if (met === 'PATCH') { const l = linhas.filter((y) => 'eq.' + y.id === u.get('id')); l.forEach((y) => Object.assign(y, corpo)); est.patches.push(u.get('id')); return { ok: true, status: 200, body: JSON.stringify(l) }; }
    assert.deepStrictEqual([u.get('canal'), u.get('data_venda')], ['eq.leroy', 'gte.2025-11-22']); const de = Number(u.get('offset')); return { ok: true, status: 200, body: JSON.stringify(linhas.slice(de, de + 1000)) };
  };
  const p = M.daEmpresa(Object.assign({ empresa, CACHE_DIR: dir, readJson: lerJson, supaReq, env: ENV, pausa: 0, agora: () => Date.parse('2026-12-27T10:00:00-03:00'),
    fetch: async (url, op) => { est.idas.push([url, op]); return typeof extrato === 'function' ? extrato(url, op) : resposta(extrato); } }, x && x.criar));
  return { p, est, dir, f: (n) => linhas.filter((y) => y.numero_loja === n).map((y) => [y.comissao, y.comissao_fonte, y.margem]) };
}
(async () => {
  /* ═══ A — as variáveis, e pra onde a chave pode ir ═══ */
  assert.strictEqual(M.acesso('good', 'leroy', {}), null); assert.deepStrictEqual(M.acesso('good', 'leroy', ENV), { base: URL_OK, chave: CHAVE });
  for (const u of ['leroy-teste.mirakl.net', ' https://leroy-teste.mirakl.net/ ', 'https://leroy-teste.mirakl.net/mmp/shop/accounting/transaction-log?x=1']) assert.strictEqual(M.acesso('good', 'leroy', { GOOD_LEROY_TOKEN: ' ' + CHAVE + '\n', GOOD_LEROY_URL: u }).base, URL_OK, u);
  assert.strictEqual(M.acesso('amb', 'leroy', { AMB_LEROY_TOKEN: CHAVE, AMB_LEROY_URL: 'https://marketplace.leroymerlin.com.br' }).base, 'https://marketplace.leroymerlin.com.br');
  assert.ok(/GOOD_LEROY_URL/.test(M.acesso('good', 'leroy', { GOOD_LEROY_TOKEN: CHAVE }).falta)); assert.ok(/GOOD_LEROY_TOKEN/.test(M.acesso('good', 'leroy', { GOOD_LEROY_URL: URL_OK }).falta)); assert.ok(/copie de novo/.test(M.acesso('good', 'leroy', { GOOD_LEROY_TOKEN: 'abc def', GOOD_LEROY_URL: URL_OK }).falta));
  for (const u of ['http://leroy-teste.mirakl.net', 'https://mirakl.net.outro.com', 'https://outromirakl.net', 'https://leroy-teste.mirakl.net@outro.com', 'https://fulano@leroy-teste.mirakl.net', 'https://leroy-teste.mirakl.net:8443', 'ftp://leroy-teste.mirakl.net', 'https://', '???']) { const a = M.acesso('good', 'leroy', { GOOD_LEROY_TOKEN: CHAVE, GOOD_LEROY_URL: u }); assert.ok(/não é o endereço do portal/.test(a.falta) && !a.chave, u); }
  assert.strictEqual(M.daEmpresa({ empresa: 'girassol', CACHE_DIR: '/x', supaReq: 1, readJson: 1, env: ENV }), null, 'sem as variáveis dela, a empresa não tem a rotina'); assert.throws(() => M.daEmpresa({ empresa: 'good' }), /falta CACHE_DIR/);

  /* ═══ B — a leitura, com servidor e node-fetch de verdade ═══ */
  { const vistos = []; let roteiro = null; const fora = http.createServer((q, r) => { vistos.push('FORA ' + q.headers.authorization); r.end('{"data":[]}'); }), s = http.createServer((q, r) => { const u = new URL(q.url, 'http://h'); vistos.push([q.method, u.pathname, u.searchParams.get('limit'), u.searchParams.get('date_created_from'), u.searchParams.get('page_token'), q.headers.authorization].join(' ')); roteiro(u, r); });
    await new Promise((k) => s.listen(0, '127.0.0.1', k)); await new Promise((k) => fora.listen(0, '127.0.0.1', k)); const base = 'http://127.0.0.1:' + s.address().port, ler = () => { vistos.length = 0; return M.lerExtrato({ fetch, base, chave: CHAVE, desde: '2025-11-22T00:00:00Z', pausa: 0 }); };
    const a = CICLO(), manda = (r, j, st) => { r.statusCode = st || 200; r.end(typeof j === 'string' ? j : JSON.stringify(j)); };
    roteiro = (u, r) => manda(r, u.searchParams.get('page_token') === 'p+2/=' ? { data: [a[2], a[3], a[4]] } : { data: [a[0], a[1], a[2]], next_page_token: 'p+2/=' });
    const l = await ler(); assert.strictEqual(l.length, 5, 'a linha repetida entre páginas conta uma vez'); const pre = 'GET /api/sellerpayment/transactions_logs 2000 2025-11-22T00:00:00Z '; assert.deepStrictEqual(vistos, [pre + ' ' + CHAVE, pre + 'p+2/= ' + CHAVE]);
    assert.ok(!JSON.stringify(l).includes('Fulano'), 'o que não está na lista de campos não passa'); assert.deepStrictEqual(l[0], { id: a[0].id, tipo: 'ORDER_AMOUNT', valor: 395.8, entrou: 395.8, saiu: null, estado: 'PAID', dia: '2026-12-01', pedido: '0001-A' });
    const recusa = async (f, re) => { roteiro = f; await assert.rejects(ler(), (e) => { assert.ok(re.test(e.message), e.message); assert.ok(!e.message.includes(CHAVE) && !/127\.0\.0\.1/.test(e.message), e.message); return true; }); };
    for (const [st, re] of [[401, /não aceitou a chave/], [403, /não tem permissão/], [429, /pediu pra esperar/], [500, /HTTP 500/], [404, /HTTP 404/]]) await recusa((u, r) => manda(r, { message: CHAVE }, st), re);
    await recusa((u, r) => manda(r, '<html>login</html>'), /não é o extrato/); await recusa((u, r) => manda(r, { transactions: [] }), /não é o extrato/); await recusa((u, r) => manda(r, 'null'), /não é o extrato/); await recusa((u, r) => r.destroy(), /não respondeu \(ECONNRESET\)/); await recusa((u, r) => manda(r, { data: [X('ORDER_AMOUNT', 1, '1'), { type: 'PAYMENT' }] }), /linha sem número/);
    await recusa((u, r) => { r.setHeader('location', 'http://127.0.0.1:' + fora.address().port + '/'); manda(r, '', 302); }, /outro endereço/); assert.ok(!vistos.some((v) => v.startsWith('FORA')), 'a chave não segue o redirecionamento');
    await recusa((u, r) => manda(r, { data: [X('PAYMENT', -1)], next_page_token: 'igual' }), /repetiu a página/); let i = 0; await recusa((u, r) => manda(r, { data: [X('PAYMENT', -1)], next_page_token: 'p' + ++i }), /páginas demais/); assert.strictEqual(vistos.length, 15);
    roteiro = (u, r) => manda(r, { data: [] }); assert.deepStrictEqual(await ler(), []); s.close(); fora.close(); }

  /* ═══ C — a soma ═══ */
  const enx = async (ls) => M.lerExtrato({ fetch: async () => resposta(ls), base: URL_OK, chave: CHAVE, desde: 'x', pausa: 0 });
  { const s = M.somar(await enx(CICLO())); assert.deepStrictEqual(s, { pedidos: { '0001-A': { dia: '2026-12-01', venda: 395.8, frete: 106.26, comissao: 90.37, estorno: 0, comissao_devolvida: 0, taxas: 0, ja_pago: 411.69 } }, mensalidade: 49, pago: 362.69, linhas_pagas: 362.69, a_receber: 0, outros: {}, sem_valor: 0 });
    const so = CICLO().map((l) => Object.assign(l, { amount: Math.abs(l.amount), amount_credited: null, amount_debited: null })); assert.deepStrictEqual(M.somar(await enx(so)), s, 'sem dizer o que entrou e o que saiu, vale o lado do tipo');
    const neg = CICLO().map((l) => Object.assign(l, { amount_debited: l.amount_debited && -l.amount_debited })); assert.deepStrictEqual(M.somar(await enx(neg)), s, 'o que saiu pode vir negativo'); }
  { const s = M.somar(await enx([X('ORDER_AMOUNT', 100, 'A', { payment_state: 'PENDING', date_created: '2026-12-09T00:00:00Z' }), X('COMMISSION_FEE', -18, 'A', { payment_state: 'PAYABLE', date_created: '2026-12-08T00:00:00Z' }), X('REFUND_ORDER_AMOUNT', -40, 'A'), X('REFUND_COMMISSION_FEE', 7.2, 'A'), X('SELLER_PENALTY_FEE', -5, 'A'), X('RESERVE_FUNDING', -3, null, { payment_state: 'RESERVE' }), X('NOVIDADE', -2, 'A'), X('NOVIDADE_SEM_LADO', 9, 'A', { amount_credited: null }), X('ORDER_AMOUNT', 0, 'A'), X('COMMISSION_FEE', null, 'A'), X('COMMISSION_FEE', -4)]));
    /* o imposto de cada parte, quando vem separado, é da mesma parte */
    const i = M.somar(await enx([X('ORDER_AMOUNT', 90, 'I'), X('ORDER_AMOUNT_TAX', 10, 'I'), X('ORDER_SHIPPING_AMOUNT', 18, 'I'), X('ORDER_SHIPPING_AMOUNT_TAX', 2, 'I'), X('COMMISSION_FEE', -20, 'I'), X('COMMISSION_VAT', -1.6, 'I'), X('SUBSCRIPTION_FEE', -45), X('SUBSCRIPTION_VAT', -4)])); assert.deepStrictEqual([i.pedidos.I.venda, i.pedidos.I.frete, i.pedidos.I.comissao, i.mensalidade, i.outros], [100, 20, 21.6, 49, {}]);
    assert.deepStrictEqual(s.pedidos.A, { dia: '2026-12-01', venda: 100, frete: 0, comissao: 18, estorno: 40, comissao_devolvida: 7.2, taxas: 5, a_receber: 82, ja_pago: -39.8, incompleto: true }, 'pago e a receber, do mesmo pedido, cada um no seu lugar'); assert.deepStrictEqual([s.a_receber, s.outros, s.sem_valor], [82, { RESERVE_FUNDING: -3, NOVIDADE: -2, COMMISSION_FEE: -4 }, 2], 'tipo que não se conhece aparece pelo nome; sem o lado, não se soma'); }

  /* ═══ D — o histórico ═══ */
  { const t = monta(CICLO(), [L('0001-A')]), x = await t.p.rodar(); assert.deepStrictEqual(t.f('0001-A'), [[90.37, 'real', 215.43]], '395,80 − 100 − 90,37 − (−60) − 50');
    assert.strictEqual(x, 'Leroy: 1 pedido(s) no extrato · vendas R$ 395,80 · frete repassado R$ 106,26 · comissão R$ 90,37 · mensalidade R$ 49,00 · já pago R$ 362,69 · a receber R$ 0,00 · 1 de 1 venda(s) do histórico conferida(s) · 1 linha(s) acertada(s)');
    const [url, op] = t.est.idas[0]; assert.ok(url.startsWith(URL_OK + '/api/sellerpayment/transactions_logs?') && url.includes('2025-11-22T00%3A00%3A00Z') && !url.includes(CHAVE)); assert.deepStrictEqual([op.method, op.redirect, op.headers.Authorization], ['GET', 'error', CHAVE]);
    const antes = JSON.parse(fs.readFileSync(path.join(t.dir, '_mirakl-extrato-antes.jsonl'), 'utf8').trim()); assert.deepStrictEqual([antes.antes.comissao, antes.depois.comissao, antes.empresa], [71.24, 90.37, 'good']);
    const g = fs.readFileSync(path.join(t.dir, '_mirakl-extrato.json'), 'utf8'); assert.ok(!g.includes('Fulano') && !g.includes(CHAVE) && !x.includes(CHAVE)); assert.strictEqual(JSON.parse(g).portais.leroy.pago, 362.69); assert.ok(t.p.jaRodou()); await t.p.rodar(); assert.strictEqual(t.est.patches.length, 1, 'de novo: nada a mudar'); }
  /* o que não entra: outro valor, estorno, dois pedidos no Bling, fora do extrato, sem o número; e o que entra em mais de um item, pelo valor de cada um */
  { const par = (n, v, f, c) => [X('ORDER_AMOUNT', v, n), X('ORDER_SHIPPING_AMOUNT', f, n), X('COMMISSION_FEE', -c, n)], ls = [L('OV'), L('ES'), L('DP'), L('DP', { sku: 'T', numero_pedido: 'B2' }), L('FO'), L(null, { id: 'sem' }), L('SC'), L('GR'), L('DV'), L('IT', { valor_produto: 100, valor_nota: 130, comissao: 18, margem: 1 }), L('IT', { sku: 'T', valor_produto: 300, valor_nota: 300, comissao: 54, margem: 1 })];
    const t = monta([...par('OV', 395.77, 106.26, 90), ...par('ES', 395.8, 106.26, 90.37), X('REFUND_ORDER_SHIPPING_AMOUNT', -10, 'ES'), ...par('DV', 395.8, 106.26, 90.37), X('REFUND_COMMISSION_FEE', 1, 'DV'), ...par('DP', 791.6, 0, 90), X('ORDER_AMOUNT', 395.8, 'SC'), ...par('GR', 395.8, 0, 395.8), ...par('IT', 400, 25, 76.5)], ls), x = await t.p.rodar();
    assert.deepStrictEqual(t.est.patches, ['eq.lIT', 'eq.lITT']); assert.deepStrictEqual(t.f('IT').map((y) => y.slice(0, 2)), [[19.13, 'real'], [57.37, 'real']]);
    assert.ok(x.includes(' · 1 de 8 venda(s) do histórico conferida(s) · 2 ainda fora do extrato · 2 com estorno (não mudou) · 2 com outro valor no extrato (não mudou) · 1 com dois pedidos no Bling (não mudou) · 1 com o frete repassado diferente do da nota · 2 linha(s) acertada(s)'), x); }
  /* Codex #2245: a parte da comissão (ou o estorno) sem valor, ou a linha de tipo novo, deixa o pedido incompleto: a venda não muda. A linha solta, sem pedido, não trava as outras */
  { const sem = { amount: null, amount_credited: null, amount_debited: null };
    for (const falta of [X('COMMISSION_VAT', null, '0001-A', sem), X('REFUND_ORDER_AMOUNT', null, '0001-A', sem), X('ESTORNO_NOVO', -395.8, '0001-A'), X('SUBSCRIPTION_FEE', -1, '0001-A')]) { const t = monta([...CICLO(), falta], [L('0001-A')]), x = await t.p.rodar(); assert.strictEqual(t.est.patches.length, 0, falta.type); assert.ok(x.includes(' · 0 de 1 venda(s) do histórico conferida(s) · 1 com linha sem valor ou de tipo novo no extrato (não mudou)'), x); }
    const t = monta([X('COMMISSION_FEE', null, null, sem), X('NOVIDADE', -3), ...CICLO(), X('PAYMENT', -1, '0001-A'), X('ORDER_AMOUNT', null, 'OUTRO', sem)], [L('0001-A')]); await t.p.rodar(); assert.strictEqual(t.est.patches.length, 1); }
  /* 28/12: a situação de cada pedido fica guardada. O extrato tinha 27 vendas e o dashboard, 26: a que falta é dita; a cancelada (toda estornada) não faz falta */
  { const par = (n, v, f, c) => [X('ORDER_AMOUNT', v, n), X('ORDER_SHIPPING_AMOUNT', f, n), X('COMMISSION_FEE', -c, n)], ls = ['OK', 'ES', 'OV', 'IN', 'SC', 'DP', 'NE'].map((n) => L(n)).concat(L('DP', { sku: 'T', numero_pedido: 'B2' }));
    const t = monta([...par('OK', 395.8, 106.26, 90.37), ...par('ES', 395.8, 106.26, 90.37), X('REFUND_ORDER_AMOUNT', -10, 'ES'), ...par('OV', 1, 0, 0.18), ...par('IN', 395.8, 106.26, 90.37), X('NOVO', -1, 'IN'), X('ORDER_AMOUNT', 395.8, 'SC'), ...par('DP', 791.6, 0, 90),
      ...par('FALTA', 395.8, 106.26, 90.37), ...par('PARTE', 100, 0, 18), X('REFUND_ORDER_AMOUNT', -60, 'PARTE'), ...par('CANC', 50, 5, 9.9), X('REFUND_ORDER_AMOUNT', -50, 'CANC'), X('REFUND_ORDER_SHIPPING_AMOUNT', -5, 'CANC')], ls), x = await t.p.rodar();
    const P = lerJson(path.join(t.dir, '_mirakl-extrato.json')).portais.leroy.pedidos; assert.deepStrictEqual(Object.fromEntries(Object.entries(P).map(([k, p]) => [k, p.situacao])), { OK: 'conferida', ES: 'estorno', OV: 'outro_valor', IN: 'incompleta', SC: 'fora', DP: 'duplicada', FALTA: 'falta_no_dashboard', PARTE: 'falta_no_dashboard', CANC: 'estornada_fora_do_dashboard' });
    assert.ok(x.startsWith('Leroy: 9 pedido(s) no extrato (2 fora do dashboard) · vendas '), x); assert.deepStrictEqual([t.p.guardado().resumo, monta([], []).p.guardado()], [x, null]); }
  /* a margem: sem o custo não há; a que ainda não tinha só nasce com o frete da loja sabido; a folga de 3 centavos não troca o centavo com a conta dos 18% */
  { const m = async (o) => { const t = monta(CICLO(), [L('0001-A', o)]); await t.p.rodar(); return t.f('0001-A')[0]; };
    assert.deepStrictEqual([await m({ custo: null, margem: null }), await m({ margem: null, frete_vendedor: 0, frete_fonte: 'ausente' }), await m({ margem: null, frete_vendedor: 106.26, frete_fonte: 'real' }), await m({ margem: null, frete_vendedor: null }), await m({ margem: null, imposto: null }), await m({ margem: null }), await m({ comissao: null })].map((x) => x[2]), [null, null, null, null, null, 215.43, 215.43]);
    assert.deepStrictEqual(await m({ comissao: 90.39 }), [90.39, 'estimado', 234.56]); assert.deepStrictEqual((await m({ comissao: 90.41 })).slice(0, 2), [90.37, 'real']); assert.deepStrictEqual((await m({ comissao: 90.37, comissao_fonte: 'ausente' })).slice(0, 2), [90.37, 'real']);
    /* com a peça da etiqueta (18% de produtos + frete), a noite seguinte não mexe em nada */
    const t = monta(CICLO(), [L('0001-A', { comissao: 90.37, comissao_fonte: 'estimado' })]); await t.p.rodar(); assert.strictEqual(t.est.patches.length, 0); }

  /* ═══ E — falhas ═══ */
  { let t = monta(CICLO(), [L('0001-A')], { criar: { env: { GOOD_LEROY_TOKEN: CHAVE } } }); await assert.rejects(t.p.rodar(), /^Error: Leroy: falta a variável GOOD_LEROY_URL no Render/); assert.strictEqual(t.est.idas.length, 0);
    t = monta(() => ({ ok: false, status: 401 }), [L('0001-A')]); await assert.rejects(t.p.rodar(), /^Error: Leroy: o portal não aceitou a chave/); assert.ok(!t.p.jaRodou()); assert.strictEqual(t.est.patches.length, 0);
    t = monta(CICLO(), [L('0001-A')], { criar: { guardarAntes: () => { throw new Error('disco'); } } }); await assert.rejects(t.p.rodar(), /disco/); assert.strictEqual(t.est.patches.length, 0, 'sem guardar o antes, nada muda');
    t = monta(CICLO(), [L('0001-A')]); t.est.quebra = (m) => (m === 'PATCH' ? { ok: false, status: 500, body: '' } : null); await assert.rejects(t.p.rodar(), /1 linha\(s\) não gravada/); assert.ok(!t.p.jaRodou()); t.est.quebra = () => ({ ok: false, status: 503 }); await assert.rejects(t.p.rodar(), /não li o histórico \(503\)/); t.est.quebra = null;
    const [a, b] = await Promise.all([t.p.rodar(), t.p.rodar()]); assert.ok(/^Leroy: 1 pedido/.test(a)); assert.strictEqual(b, 'PULADO: já está rodando nesta empresa'); assert.ok(t.p.jaRodou()); const j = lerJson(path.join(t.dir, '_mirakl-extrato.json')); j.regra--; fs.writeFileSync(path.join(t.dir, '_mirakl-extrato.json'), JSON.stringify(j)); assert.ok(!t.p.jaRodou(), 'a regra nova refaz'); }

  /* ═══ F — depois do deploy, a madrugada e a rede dos segredos ═══ */
  { M._limpar(); process.env.ROTINAS_DEPLOY_FILE = path.join(pasta(), 'r.json'); const log = console.log; assert.strictEqual(M.registrar(null), null); M.registrar(monta(CICLO(), [L('0001-A')]).p); assert.deepStrictEqual([M.guardado('good'), M.guardado('amb')], [{ ligado: true, extrato: null }, { ligado: false, extrato: null }]); console.log = () => {}; let r1, r2; try { r1 = await M.depoisDoDeploy(); r2 = await M.depoisDoDeploy(); } finally { console.log = log; } assert.strictEqual(M.guardado('good').extrato.portais.leroy.pago, 362.69); M._limpar();
    assert.ok(/^Leroy: 1 pedido/.test(r1.good)); assert.deepStrictEqual([Object.keys(r1), Object.keys(r2)], [['good'], []]); assert.strictEqual(require('../lib/checkout/rotinas-do-deploy').estado()['extrato da Leroy'].good.situacao, 'ok'); delete process.env.ROTINAS_DEPLOY_FILE;
    const NT = fs.readFileSync(path.join(raiz, 'lib/checkout/noturna-empresa.js'), 'utf8'); assert.ok(NT.indexOf("await etapa('extrato da Leroy', () => ctx.extratoMirakl.rodar());") > NT.indexOf("await etapa('valor da etiqueta nas vendas da Leroy'"), 'depois da etiqueta: o cobrado vale mais que a conta');
    assert.ok(/setTimeout\(\(\) => \{ try \{ require\('\.\/lib\/checkout\/mirakl-extrato'\)\.depoisDoDeploy\(\)/.test(fs.readFileSync(path.join(raiz, 'index.js'), 'utf8')));
    const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna'), vistas = [], reg = M.registrar; M.registrar = (p) => { vistas.push(p && p.empresa); return p; }; Object.assign(process.env, ENV);
    try { for (const e of ['good', 'girassol', 'amb']) NE.criar({ empresa: e, pecas: pecasFalsas({ blingGet: async () => null, CACHE_DIR: pasta() }) }); } finally { M.registrar = reg; delete process.env.GOOD_LEROY_TOKEN; delete process.env.GOOD_LEROY_URL; } assert.deepStrictEqual(vistas, ['good', null, null], 'só a empresa com a chave'); }
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  console.log('✓ o extrato da Leroy pela API: só leitura, a chave só vai pro portal, sem dado de comprador; a comissão cobrada entra só na venda que bate');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
