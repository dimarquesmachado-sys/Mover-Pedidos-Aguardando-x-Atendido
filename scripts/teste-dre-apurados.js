'use strict';
/* O APURADO PELA CONTABILIDADE (24/12/2026 — P4 de docs/NORTE-DRE-PRESUMIDO.md), com o código de produção.
   A: o que se aceita e o que não · B: na venda, o ICMS destrava o PIS e a Cofins · C: no lucro, o trimestre fecha no apurado
   D: a rota: janeiro fecha até o lucro líquido, o DIFAL do ML não conta duas vezes · E: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const AP = require('../lib/dre-apurados'), DT = require('../lib/dre-tributos'), DC = require('../lib/dre-config'), PM = require('../lib/dre-presumido-mes');
const R = (x) => Math.round(x * 100), AGORA = Date.parse('2027-04-10T15:00:00Z');
const C = Object.assign(DC.padrao(), { regimes: [{ regime: 'simples', de: '2026-01' }, { regime: 'presumido', de: '2027-01' }] }), ZERO = { revisao: 0, mudancas: [] };
const trib = (m) => DT.doMes(C, ZERO, m);
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dre-ap-')); let n = 0; const novo = () => path.join(dir, 'x' + (++n) + '.json');
  const por = (a, tributo, competencia, debito, o, quando) => AP.gravar(a, C, trib, Object.assign({ revisao: AP.ler(a).estado.revisao, tributo, competencia, debito }, o), 'chefe', quando || AGORA);
  const nao = (r, re, st) => assert.ok(!r.ok && r.status === (st || 400) && re.test(r.erro), JSON.stringify(r));

  /* ═══ A ═══ */
  { const a = novo();
    assert.ok(por(a, 'icms', '2027-01', R(5000), { recolher: R(1200), obs: ' da   Blanco\n' }).ok); assert.ok(por(a, 'icms', '2027-01', R(5100)).ok); assert.ok(por(a, 'fcp', '2027-01', 0).ok); assert.ok(por(a, 'irpj', '2027-T1', R(9000), { recolher: R(9000) }).ok);
    const jan = AP.de(AP.ler(a).estado, '2027-01');
    assert.deepStrictEqual([jan.icms.debito, jan.icms.recolher, jan.fcp.debito, jan.irpj, AP.de(AP.ler(a).estado, '2027-T1').irpj.recolher], [R(5100), null, 0, undefined, R(9000)], 'vale o último; zero é zero; o recolher informado fica, mesmo igual ao débito');
    assert.strictEqual(AP.ler(a).estado.mudancas.length, 4, 'nada se perde');
    nao(por(a, 'icms', '2027-01', R(5100)), /nada mudou/); nao(por(a, 'icms', '2027-04', 1), /ainda não acabou/); nao(por(a, 'csll', '2027-T2', 1), /trimestre ainda não acabou/); nao(por(a, 'csll', '2027-T1', 1, {}, Date.parse('2027-04-01T02:00:00Z')), /ainda não acabou/);
    nao(por(a, 'icms', '2026-12', 1), /12\/2026 o regime não é/); nao(por(a, 'irpj', '2026-T4', 1), /regime não é/); nao(por(a, 'irpj', '2027-01', 1), /por trimestre/); nao(por(a, 'icms', '2027-T1', 1), /de que mês/);
    nao(por(a, 'faixa', '2027-01', 1), /desconhecido/); nao(por(a, 'pis-importacao', '2027-01', 1), /desconhecido/); nao(por(a, 'cbs', '2027-01', 1), /só teste/); nao(por(a, 'pis', '2027-03', 1), /não se aplica/);
    assert.ok(por(a, 'ipi', '2027-03', R(10)).ok, 'o IPI que a lei zera, com a exceção apurada');
    for (const v of [-1, 1.5, '10', undefined, 1e12]) nao(por(a, 'icms', '2027-01', v), /valor em reais/); nao(por(a, 'icms', '2027-01', 1, { recolher: -1 }), /recolher/); nao(por(a, 'icms', '2027-01', 1, { obs: 'x'.repeat(201) }), /200/);
    nao(por(a, 'icms', '2027-01', 1, { revisao: 0 }), /outra pessoa/, 409); nao(por(a, 'icms', '2027-01', 1, { revisao: undefined }), /revisão/); nao(AP.gravar(a, C, () => null, { revisao: 5, tributo: 'icms', competencia: '2027-01', debito: 1 }, 'c', AGORA), /não li os tributos/, 500);
    assert.ok(por(a, 'icms', '2027-01', null).ok && AP.de(AP.ler(a).estado, '2027-01').icms === undefined, 'apagar volta ao calculado'); nao(por(a, 'icms', '2027-01', null), /não há valor/);
    const antes = fs.readFileSync(a, 'utf8'), rn = fs.renameSync; fs.renameSync = () => { throw Object.assign(new Error('x'), { code: 'ENOSPC' }); }; try { nao(por(a, 'icms', '2027-01', 1), /ENOSPC/, 500); } finally { fs.renameSync = rn; } assert.strictEqual(fs.readFileSync(a, 'utf8'), antes);
    for (const ruim of ['', '{"revisao":1,"mudancas":[]}', antes.replace('"icms"', '"iss"')]) { fs.writeFileSync(a, ruim); assert.ok(!AP.ler(a).ok); nao(AP.gravar(a, C, trib, { revisao: 0, tributo: 'icms', competencia: '2027-01', debito: 1 }, 'c', AGORA), /nada foi mudado/, 500); assert.strictEqual(fs.readFileSync(a, 'utf8'), ruim); } }

  /* ═══ B ═══ */
  { const a = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { debito: R(v), recolher: null, obs: '', por: 'c', em: 'x' }])), v = (o, mes) => PM.venda({ tributos: trib(mes || '2027-01'), receita: R(10000), apurados: a(o) }), pis = (r) => r.itens.find((x) => x.id === 'pis');
    let r = v({ icms: 1000 }); assert.deepStrictEqual([r.total, pis(r).centavos, pis(r).no_maximo], [null, null, R(9000 * 0.0065)], 'sem o DIFAL a base ainda não fecha; o teto já desce');
    r = v({ icms: 1000, difal: 500, fcp: 0, 'icms-st': 0, ipi: 0 }); assert.deepStrictEqual([r.total, pis(r).centavos, pis(r).base, r.faltam], [R(1500 + 8500 * 0.0365), R(8500 * 0.0065), R(8500), []]);
    r = v({ icms: 1000, difal: 500, fcp: 0, 'icms-st': 0, ipi: 0, pis: 50 }); assert.strictEqual(pis(r).centavos, R(50), 'o PIS apurado manda no calculado');
    r = v({ icms: 1000, difal: 0, fcp: 0, 'icms-st': 0, cbs: 800, ibs: 8, ipi: 3, pis: 99 }, '2027-03'); assert.deepStrictEqual([r.total, pis(r)], [R(1811), undefined], 'em março o PIS não volta, e o IPI apurado entra');
    { const m = v({}, '2027-03'); assert.deepStrictEqual([m.condicionais.map((x) => x.id), m.faltam.includes('IPI nas saídas'), r.condicionais.map((x) => x.id), v({}).condicionais], [['ipi', 'seletivo'], false, ['seletivo'], []], 'dá pra informar a exceção, e ela não é falta'); }
    assert.strictEqual(v({ icms: 20000, difal: 0, fcp: 0, 'icms-st': 0, ipi: 0 }).total, R(20000), 'base negativa não vira crédito'); }

  /* ═══ C ═══ */
  { const l = (mes, hoje, apurados) => PM.lucro({ mes, hoje, regimeDe: (m) => DC.regimeDoMes(C, m), tributosDe: (m) => trib(m), receitas: { '2027-01': R(1e6), '2027-02': R(1e5), '2027-03': R(4e5) }, apurados }), ap = { csll: { debito: R(17000), recolher: null, obs: '', por: 'c', em: 'x' } };
    const s = ['2027-01', '2027-02'].map((m) => l(m, '2027-04-10', ap).csll.mes), r = l('2027-03', '2027-04-10', ap), sem = l('2027-03', '2027-04-10');
    assert.strictEqual(s[0] + s[1] + r.csll.mes, R(17000), 'os três meses somam o apurado'); assert.deepStrictEqual([r.csll.diferenca, r.irpj.mes, r.irpj.apurado], [R(17000) - sem.csll.conta.total, sem.irpj.mes, undefined]);
    assert.ok(sem.avisos.some((t) => /A CSLL.*pode ser/.test(t)) && !r.avisos.some((t) => /pode ser/.test(t)), 'apurada, a dúvida da transição acaba'); assert.strictEqual(l('2027-02', '2027-04-10', ap).csll.apurado, undefined); }

  /* ═══ D ═══ */
  const vend = { '2027-01-05': 180000, '2027-02-05': 180000, '2027-03-05': 180000 }, cache = path.join(dir, 'g'); fs.mkdirSync(cache); assert.ok(DC.salvar(DC.arquivo(cache), { revisao: 0, config: C }, 'chefe').ok);
  const chamar = async (m, u) => { const q = new URL('http://x' + u).searchParams, dias = {}; let f = 0; for (const [d, v] of Object.entries(vend)) if (q.get('de') <= d && d <= q.get('ate')) { dias[d] = { fat: v }; f += v; }
    if (u.includes('historico')) return { status: 200, corpo: { ok: true, dias, aliquotas_usadas: {}, totais: { faturamento: f, imposto: f * 0.1, custo: f * 0.3, frete: f * 0.05, margem: f * 0.4, pedidos: 3, fora_da_conta: { faturamento: 0, imposto: 0, custo: 0, frete: 0, pedidos: 0 }, financeiro: { linhas: 1, completo: true } } } };
    if (u.includes('tiktok-custo')) return { status: 200, corpo: { ok: false, sem_canal: true, custo_total: null } };
    return { status: 200, corpo: { ok: true, categorias: { ads: 100, imposto: 70 }, periodos_ok: Object.fromEntries(['01', '02', '03', '04', '05'].map((x) => ['2027-' + x + '-01', '2027-05-30T07:00:00Z'])) } }; };
  const logs = [], rota = require('../lib/checkout/rotas-dre').criar({ prefixo: '/g', json: (res, st, corpo) => { res.st = st; res.corpo = corpo; }, readBody: async (q) => q.corpo, validarSessao: (k) => k, lerChaveAdmin: () => null, marca: { LOGO: '/l', PREFIXO: '/g', NOME: 'X' }, souAdmin: (x) => x === 'chefe', CACHE_DIR: cache, ligado: true, semShopee: true, agora: () => AGORA, chamar });
  const pede = async (m, p, corpo, quem, h) => { const res = {}; await rota({ headers: Object.assign({ cookie: quem || 'chefe', host: 'x' }, h), corpo }, res, new URL('http://x/g' + p), m); return [res.st, res.corpo]; };
  const log = console.log; console.log = (t) => logs.push(String(t));   /* (a tela pede duas coisas ao mesmo tempo: trocar em cada pedido deixaria trocado) */
  const mes = async (m) => (await pede('GET', '/dre-mes-ler?mes=' + m))[1], grava = async (tributo, competencia, debito, o) => { const d = await mes('2027-01'); return pede('POST', '/dre-apurados-gravar', Object.assign({ revisao: d.presumido.revisao, tributo, competencia, debito }, o)); };
  assert.deepStrictEqual(await pede('POST', '/dre-apurados-gravar', {}, 'zé'), [404, { error: 'not found' }]); assert.strictEqual((await pede('POST', '/dre-apurados-gravar', {}, 'chefe', { origin: 'https://outro' }))[0], 403);
  let d = await mes('2027-01'); const antesDos = d.margem_antes_impostos; assert.ok(d.margem_contribuicao === null && d.linhas.some((l) => l.id === 'ml_imposto') && /informe o apurado/.test(d.avisos.join()));
  for (const [t, v] of [['icms', 20000], ['difal', 3000], ['fcp', 100], ['icms-st', 0], ['ipi', 0]]) assert.strictEqual((await grava(t, '2027-01', R(v)))[0], 200);
  d = await mes('2027-01'); const imp = R(23100 + 157000 * 0.0365), mar = R(90000) - imp - R(100);
  assert.deepStrictEqual([d.margem_contribuicao, d.linhas.reduce((s, l) => s + l.sinal * l.centavos, 0), d.resultado.confirmado.lucro_liquido], [mar, mar, mar - R(4104)], 'janeiro fecha até o lucro líquido');
  assert.deepStrictEqual([d.margem_dashboard, d.margem_antes_impostos, antesDos], [R(180000 * 0.4 - 170), R(90000 - 100), R(90000 - 100)], 'o dashboard continua descontando o DIFAL do ML; antes dos impostos é antes de todos (Codex #1656)');
  assert.ok(!d.linhas.some((l) => l.id === 'ml_imposto') && d.informativo.find((x) => x.id === 'ml_imposto').centavos === R(70), 'o DIFAL que o ML cobrou já está no apurado');
  assert.strictEqual((await mes('2027-02')).margem_contribuicao, null, 'o de janeiro não vale em fevereiro');
  assert.strictEqual((await grava('irpj', '2027-T1', R(7000)))[0], 200); d = await mes('2027-03'); assert.deepStrictEqual([d.presumido.lucro.irpj.mes, d.resultado.sobre_o_lucro.irpj], [R(7000 - 4320), R(7000 - 4320)]);
  assert.strictEqual((await pede('POST', '/dre-apurados-gravar', { revisao: 0, tributo: 'icms', competencia: '2027-02', debito: 1 }))[0], 409);
  assert.ok(logs.some((t) => /imposto apurado: icms de 2027-01/.test(t)) && !logs.some((t) => /20000|2000000/.test(t)));
  const bom = fs.readFileSync(AP.arquivo(cache)); fs.writeFileSync(AP.arquivo(cache), '{'); d = await mes('2027-01'); assert.ok(d.margem_contribuicao === null && d.presumido.revisao === null && /não li os impostos apurados/.test(d.avisos.join()), 'o que não leu não vira "ninguém informou"'); fs.writeFileSync(AP.arquivo(cache), bom);

  /* ═══ E ═══ */
  const html = require('../lib/checkout/painel/dre').renderizar({ LOGO: '/l', PREFIXO: '/g', NOME: 'G' }), els = {}, ouve = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', setAttribute() {}, append() {}, after() {} });
  let lento = null;   /* o mês anterior que demora */
  const T = new Function('document', 'window', 'location', 'history', 'fetch', html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')) + '\nreturn { tocou, acao, salvarApurado, formApurado, linhasDaConta, linhasDoMes, centavos, podeApurar };')({ getElementById: el, addEventListener: (t, f) => { ouve[t] = f; }, querySelector: () => null, querySelectorAll: () => [] }, {}, { search: '', pathname: '/g/dre' }, { replaceState() {} },
    async (u, o) => { if (lento && u.endsWith('mes=2027-01')) await lento; const [st, corpo] = await pede(o.method || 'GET', u.slice(2), o.body && JSON.parse(o.body)); return { ok: st === 200, status: st, json: async () => corpo }; });
  const passa = async () => { for (let i = 0; i < 80; i++) await new Promise((k) => setImmediate(k)); }, clica = async (acao, id) => { ouve.click({ target: { closest: (s) => (s.startsWith('button') ? { disabled: false, dataset: { acao, id } } : null) } }); await passa(); };
  await passa(); assert.strictEqual(els.mes.textContent, 'abr/2027'); T.tocou({ dataset: { tipo: 'conta', id: 'venda' } }); await passa(); assert.ok(!/data-acao="apurar"/.test(els.lado.innerHTML) && /Quando o mês acabar/.test(els.lado.innerHTML), 'mês aberto não recebe apurado');
  await clica('antes'); await clica('antes'); assert.strictEqual(els.mes.textContent, 'fev/2027'); T.tocou({ dataset: { tipo: 'conta', id: 'venda' } }); await passa();
  await clica('apurar', 'difal'); assert.ok(/Imposto sobre as vendas de fev\/2027/.test(els.lado.innerHTML) && /Mercado Livre cobrou \(70,00\)/.test(els.lado.innerHTML));
  const f = (debito, recolher, obs) => ({ elements: { debito: { value: debito }, recolher: { value: recolher || '' }, obs: { value: obs || '' } } });
  for (const ruim of ['', '1.5', 'x']) { T.salvarApurado(f(ruim)); assert.ok(/escreva como/.test(els['msg-apurar'].textContent), ruim); } T.salvarApurado(f('1', 'x')); assert.ok(/A recolher/.test(els['msg-apurar'].textContent));
  ouve.submit({ preventDefault() {}, target: Object.assign({ id: 'apurar' }, f('1.234,56', '1.000', '<b>')) }); await passa();
  assert.ok(/1\.234,56/.test(els.lado.innerHTML) && /&lt;b&gt; · chefe\na recolher 1\.000,00 \(informado; pela conta daria 1\.234,56\) · o Mercado Livre já recolheu 70,00 · falta pagar 930,00/.test(els.lado.innerHTML) && !/id="apurar"/.test(els.lado.innerHTML), 'salvou, releu e continua na conta'); assert.deepStrictEqual(AP.de(AP.ler(AP.arquivo(cache)).estado, '2027-02').difal.debito, 123456);
  /* o mês anterior demora, e a pessoa abre um formulário enquanto a tela se redesenha: o que ela começou fica (Codex #1839) */
  { const DN = Date.now; let salto = 0, solta; Date.now = () => DN() + salto; const segura = () => { lento = new Promise((k) => { solta = k; }); }, chega = async () => { lento = null; solta(); await passa(); }, foca = async () => { salto += 10000; ouve.visibilitychange(); await passa(); }; try {
    assert.strictEqual((await grava('fcp', '2027-02', R(3)))[0], 200); segura(); await foca(); await clica('apurar', 'difal'); assert.ok(/id="apurar"/.test(els.lado.innerHTML)); els.lado.innerHTML += '<digitando>'; await chega(); assert.ok(/<digitando>/.test(els.lado.innerHTML) && /^Atualizei/.test(els.msg.textContent), 'a tela se atualizou sem apagar o apurado aberto no meio');
    segura(); ouve.submit({ preventDefault() {}, target: Object.assign({ id: 'apurar' }, f('1.234,56', '1.000', '<b>')) }); await passa(); await clica('apurar', 'icms'); els.lado.innerHTML += '<digitando>'; await chega(); assert.ok(/<digitando>/.test(els.lado.innerHTML), 'salvou um e já abriu o outro: o outro fica'); await clica('cancelar-apurar');
    assert.strictEqual((await grava('fcp', '2027-02', R(4)))[0], 200); segura(); await foca(); await clica('fechar'); assert.strictEqual(els.lado.hidden, true); await chega(); assert.strictEqual(els.lado.hidden, true, 'fechou o detalhe no meio: não abre de novo'); T.tocou({ dataset: { tipo: 'conta', id: 'venda' } }); await passa();
  } finally { Date.now = DN; } }
  await clica('apurar', 'difal'); await clica('desapurar'); assert.strictEqual(AP.de(AP.ler(AP.arquivo(cache)).estado, '2027-02').difal, undefined);
  d = await mes('2027-03'); assert.ok(T.linhasDoMes(d, 'confirmado').some((l) => l.nome === 'IRPJ (apurado)') && T.linhasDoMes(d, 'confirmado').some((l) => l.nome === 'CSLL')); assert.ok(T.linhasDaConta(d, 'irpj').some((l) => l.nome === 'Apurado do trimestre' && /520,00 acima do estimado/.test(l.nota)));
  assert.deepStrictEqual(T.linhasDaConta(d, 'venda').slice(-2).map((l) => [l.nome, l.v, l.apura]), [['IPI nas saídas', '—', 'ipi'], ['Imposto Seletivo', '—', 'seletivo']]);
  assert.ok(T.linhasDaConta(await mes('2027-02'), 'irpj').every((l) => !l.apura), 'no meio do trimestre não se informa o IRPJ');
  assert.deepStrictEqual(['1.234,56', '1234,5', 'R$ 0', '1.5', ''].map(T.centavos), [123456, 123450, 0, null, null]);
  console.log = log; fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — o apurado pela contabilidade: fecha o mês até o lucro líquido, o trimestre no 3º mês, zero é zero, e o DIFAL do ML não conta duas vezes');
})().catch((e) => { console.error(e); process.exit(1); });
