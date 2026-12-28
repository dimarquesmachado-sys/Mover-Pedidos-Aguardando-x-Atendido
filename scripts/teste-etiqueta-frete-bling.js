'use strict';
/* 27/12/2026 — O FRETE QUE A LOJA CONTRATA, PELO VALOR DA ETIQUETA (lib/checkout/etiqueta-frete-bling). O dono, sobre a Leroy: "eu contratava melhorenvio, comprando a etiqueta
   dentro do bling. Vc consegue consultar os valores?" As 26 vendas do ano da GOOD estavam fora do lucro: o Bling não traz esse custo no pedido, só na etiqueta.
   A: a leitura de um pedido (e o que não vale) · B: o histórico com o repasse sabido e sem saber · C: rodar de novo, sem resposta, sem permissão, falhas · D: depois do deploy e a madrugada */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const raiz = path.join(__dirname, '..'), E = require('../lib/checkout/etiqueta-frete-bling'), F = require('../lib/checkout/contexto-fundo');
const lerJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'etq-')); dirs.push(d); return d; };
/* o Bling de mentira: pedidos[numero] = { id, loja, frete, volumes: [id do objeto], nota }, objetos[id] = { ... } */
function bling(pedidos, objetos, falha) {
  const idas = [];
  const get = async (q) => {
    idas.push(q); const f = falha && falha(q); if (f) { if (f instanceof Error) throw f; return f; } let m;
    if ((m = /^\/pedidos\/vendas\?numero=(\w+)&limite=20$/.exec(q))) return { ok: true, status: 200, data: { data: Object.entries(pedidos).filter(([n]) => n.split('#')[0] === m[1]).map(([n, p]) => ({ id: p.id, numero: Number(n.split('#')[0]), numeroLoja: p.loja })) } };
    if ((m = /^\/pedidos\/vendas\/(\d+)$/.exec(q))) { const p = Object.values(pedidos).find((x) => String(x.id) === m[1]); return p && !p.sumiu ? { ok: true, status: 200, data: { data: { id: p.id, notaFiscal: { id: p.nota || 0 }, transporte: { frete: p.frete, volumes: (p.volumes || []).map((id) => ({ id, servico: 'Jadlog .Package' })) } } } } : { ok: false, status: 404, data: null }; }
    if ((m = /^\/logisticas\/objetos\/(\d+)$/.exec(q))) return objetos[m[1]] ? { ok: true, status: 200, data: { data: objetos[m[1]] } } : { ok: false, status: 404, data: null };
    throw new Error('rota inesperada: ' + q);
  };
  return { get, idas };
}
const OBJ = (pedido, valor, o) => Object.assign({ pedidoVenda: { id: pedido }, notaFiscal: { id: 0 }, fretePrevisto: valor }, o);
const L = (n, o) => Object.assign({ id: 'l' + n + ((o && o.sku) || ''), empresa: 'good', canal: 'leroy', numero_pedido: String(n), numero_loja: 'LM-' + n, data_venda: '2026-10-24', sku: 'A', quantidade: 1, valor_produto: 100, valor_nota: 130, custo: 20, comissao: 18, frete_vendedor: null, imposto: 15, margem: null, comissao_fonte: 'real', frete_fonte: 'ausente' }, o);
const SIM = { leroy: { nome: 'Leroy', repassa: true } }, NAO = { leroy: { nome: 'Leroy', repassa: false } }, TALVEZ = { leroy: { nome: 'Leroy', repassa: null } };
function monta(linhas, b, extra) {
  const x = Object.assign({ empresa: 'good', dir: pasta() }, extra), est = { quebra: null, patches: [] };
  const supaReq = async (emp, met, q, corpo) => {
    const f = est.quebra && est.quebra(met); if (f) return f; const u = new URL('http://h/' + q).searchParams; assert.deepStrictEqual([emp, u.get('empresa')], [x.empresa, 'eq.' + x.empresa]);
    if (met === 'PATCH') { const l = linhas.filter((y) => 'eq.' + y.id === u.get('id')); l.forEach((y) => Object.assign(y, corpo)); est.patches.push(u.get('id')); return { ok: true, status: 200, body: JSON.stringify(l) }; }
    assert.deepStrictEqual([u.get('canal'), u.get('data_venda')], ['in.(leroy)', 'gte.' + new Date((x.agora || Date.parse('2026-12-27T10:00:00-03:00')) - 400 * 86400000 - 3 * 3600000).toISOString().slice(0, 10)]); const de = Number(u.get('offset')); return { ok: true, status: 200, body: JSON.stringify(linhas.filter((y) => y.empresa === x.empresa).slice(de, de + 1000).map((y) => Object.assign({}, y))) };
  };
  const p = E.criar(Object.assign({ empresa: x.empresa, CACHE_DIR: x.dir, readJson: lerJson, blingGet: b.get, pausa: 0, agora: () => x.agora || Date.parse('2026-12-27T10:00:00-03:00'), canais: SIM, supaReq }, x.criar));
  return { p, est, dir: x.dir, f: (n) => linhas.filter((y) => y.numero_pedido === String(n)).map((y) => [y.frete_vendedor, y.frete_fonte, y.margem]) };
}
(async () => {
  /* ═══ A — um pedido ═══ */
  { const b = bling({ 10: { id: 1, loja: 'LM-10', frete: 30.59, volumes: [900] }, '10#outro': { id: 2, loja: 'OUTRA', frete: 5, volumes: [901] }, 11: { id: 3, loja: 'LM-11', frete: 0, volumes: [902, 903] }, 12: { id: 4, loja: 'LM-12', volumes: [] }, 13: { id: 5, loja: 'LM-13', volumes: [904] },
      14: { id: 6, loja: 'LM-14', volumes: [905] }, 15: { id: 7, loja: 'LM-15', volumes: [906, 907] }, 16: { id: 8, loja: 'LM-16', volumes: [908], nota: 77, frete: '12.5' }, 17: { id: 9, loja: 'LM-17', volumes: [999] }, 18: { id: 10, loja: 'LM-18', sumiu: true }, 19: { id: 11, loja: 'LM-19', volumes: [909] } },
      { 900: OBJ(1, 22.4), 901: OBJ(2, 99), 902: OBJ(3, 10.1), 903: OBJ(3, 5.25), 904: OBJ(5, 0), 905: OBJ(555, 30), 906: OBJ(7, 20), 907: OBJ(7, null), 908: OBJ(0, 18, { notaFiscal: { id: 77 } }), 909: OBJ(0, 18) });
    const r = async (n, loja) => { const x = await E.lerEtiqueta(b.get, String(n), loja || 'LM-' + n); return x.motivo || [x.etiqueta, x.comprador, x.volumes, x.servico]; };
    assert.deepStrictEqual(await r(10), [22.4, 30.59, 1, 'Jadlog .Package']); assert.deepStrictEqual(b.idas, ['/pedidos/vendas?numero=10&limite=20', '/pedidos/vendas/1', '/logisticas/objetos/900']);
    assert.deepStrictEqual(await r(10, 'OUTRA'), [99, 5, 1, 'Jadlog .Package'], 'o mesmo número em outra loja é outro pedido'); assert.deepStrictEqual(await r(11), [15.35, 0, 2, 'Jadlog .Package'], 'dois volumes somam'); assert.deepStrictEqual(await r(16), [18, 12.5, 1, 'Jadlog .Package'], 'a etiqueta feita pela nota');
    assert.deepStrictEqual([await r(12), await r(13), await r(14), await r(15), await r(17), await r(18), await r(19), await r(99), await r(10, 'LM-9')], ['sem_etiqueta', 'sem_valor', 'etiqueta_de_outro_pedido', 'sem_valor', 'sem_etiqueta', 'pedido_nao_achado', 'etiqueta_de_outro_pedido', 'pedido_nao_achado', 'pedido_nao_achado']);
    for (const f of [null, new Error('rede'), { ok: false, status: 429 }, { ok: false, status: 500 }, { ok: true, status: 200, data: null }]) await assert.rejects(E.lerEtiqueta(async () => { if (f instanceof Error) throw f; return f; }, '10', 'LM-10'), E.SemResposta);
    for (const s of [401, 403]) await assert.rejects(E.lerEtiqueta(bling({ 10: { id: 1, loja: 'LM-10', volumes: [900] } }, {}, (q) => (/objetos/.test(q) ? { ok: false, status: s } : null)).get, '10', 'LM-10'), E.SemPermissao);
    await assert.rejects(E.lerEtiqueta(async () => ({ ok: false, status: 401 }), '10', 'LM-10'), E.SemResposta, 'o login caído não é falta de permissão da etiqueta'); }

  /* ═══ B — o histórico ═══ */
  const B = () => bling({ 10: { id: 1, loja: 'LM-10', frete: 30, volumes: [900] }, 11: { id: 3, loja: 'LM-11', frete: 0, volumes: [901] }, 12: { id: 4, loja: 'LM-12', volumes: [] }, 13: { id: 5, loja: 'LM-13', volumes: [902] }, 14: { id: 6, loja: 'LM-14', frete: 9, volumes: [903] } }, { 900: OBJ(1, 22.4), 901: OBJ(3, 40), 902: OBJ(5, 50), 903: OBJ(6, 7) });
  const linhas = () => [L(10), L(11), L(11, { sku: 'B', valor_produto: 300, valor_nota: 300 }), L(12), L(13, { custo: null }), L(14, { frete_vendedor: 3, frete_fonte: 'real', margem: 44 })];
  { const t = monta(linhas(), B()), x = await t.p.rodar();
    assert.deepStrictEqual(t.f(10), [[-7.6, 'estimado', 54.6]], 'com o repasse: 100 − 20 − 18 − 15 − (22,40 − 30)'); assert.deepStrictEqual(t.f(11), [[10, 'estimado', 37], [30, 'estimado', 217]], 'pelo valor de cada item'); assert.deepStrictEqual([t.f(12), t.f(13), t.f(14)], [[[null, 'ausente', null]], [[20, 'estimado', null]], [[3, 'real', 44]]], 'sem etiqueta: fora da conta; sem custo: sem margem; o confirmado não muda');
    assert.strictEqual(x, '4 venda(s) com frete contratado pela loja (Leroy) · 3 com o valor da etiqueta: R$ 112,40 (o comprador pagou R$ 60,00) · 1 sem etiqueta no Bling · 4 linha(s) acertada(s)'); assert.ok(t.p.jaRodou());
    const antes = fs.readFileSync(path.join(t.dir, '_etiqueta-frete-antes.jsonl'), 'utf8').trim().split('\n').map((s) => JSON.parse(s)); assert.deepStrictEqual([antes.length, antes[0].antes.frete_fonte, antes[0].depois.frete_vendedor, antes[0].empresa], [4, 'ausente', -7.6, 'good']); }
  /* a 13 não tem o frete no pedido: vale a nota menos os produtos (30). Sem repasse, a etiqueta inteira; sem saber, lê e não muda nada */
  { let t = monta(linhas(), B(), { criar: { canais: NAO } }); await t.p.rodar(); assert.deepStrictEqual([t.f(10), t.f(13)], [[[22.4, 'estimado', 24.6]], [[50, 'estimado', null]]]);
    t = monta(linhas(), B(), { criar: { canais: TALVEZ } }); const x = await t.p.rodar(); assert.strictEqual(t.est.patches.length, 0); assert.deepStrictEqual(t.f(10), [[null, 'ausente', null]]); assert.ok(/ 3 com o valor da etiqueta: R\$ 112,40 .* · 3 à espera de saber/.test(x), x); }
  /* o Bling traz o frete do comprador como custo (nota − produtos): não é o da loja, a etiqueta vale; e a que parou no meio da gravação termina */
  { const c = { frete_vendedor: 30, frete_fonte: 'real', margem: 17 }; let t = monta([L(10, c)], B()); await t.p.rodar(); assert.deepStrictEqual(t.f(10), [[-7.6, 'estimado', 54.6]]);
    t = monta([L(11, Object.assign({}, c, { frete_vendedor: 10, frete_fonte: 'estimado' })), L(11, Object.assign({ sku: 'B', valor_produto: 300 }, c, { valor_nota: 330 }))], B()); await t.p.rodar(); assert.deepStrictEqual(t.f(11).map((x) => x.slice(0, 2)), [[10, 'estimado'], [30, 'estimado']]); }
  /* a peça em garantia (zero confirmado pelo vigia-vendas, com o frete ainda sem fonte) e a linha sem o número da loja não são daqui */
  { const t = monta([L(10, { valor_produto: 0.1, valor_nota: 0.1, comissao: 0, frete_vendedor: 0, comissao_fonte: 'real', frete_fonte: null }), L(11, { numero_loja: null })], B()); assert.ok(/^0 venda/.test(await t.p.rodar())); }

  /* ═══ C — rodar de novo, falhas ═══ */
  { const dir = pasta(), ls = linhas(), b = B(); let t = monta(ls, b, { dir }); await t.p.rodar(); const n = b.idas.length; let x = await t.p.rodar(); assert.strictEqual(b.idas.length, n, 'o que já leu não gasta o Bling'); assert.ok(!/acertada/.test(x), x); assert.strictEqual(t.est.patches.length, 4);
    /* o dia refeito pelo motor perde o frete: volta do livro, sem o Bling */
    ls[0].frete_vendedor = null; ls[0].frete_fonte = 'ausente'; ls[0].margem = null; await t.p.rodar(); assert.deepStrictEqual([t.f(10), b.idas.length], [[[-7.6, 'estimado', 54.6]], n]);
    { const novas = [L(10, { data_venda: '2026-12-20' })], d3 = pasta(), b3 = B(); await monta(novas, b3, { dir: d3 }).p.rodar(); await monta(novas, b3, { dir: d3, agora: Date.parse('2026-12-28T10:00:00-03:00') }).p.rodar(); assert.strictEqual(b3.idas.length, 3, 'a venda nova com o valor lido também não é lida de novo no outro dia'); }
    /* a sem etiqueta: outro dia, só a venda nova é procurada de novo */
    t = monta(ls, b, { dir, agora: Date.parse('2026-12-28T10:00:00-03:00'), criar: { supaReq: async (e, m, q) => ({ ok: true, status: 200, body: JSON.stringify([L(12), L(15, { data_venda: '2026-12-20' })]) }) } }); await t.p.rodar(); assert.strictEqual(b.idas.length, n + 1, 'a 12 é de outubro; a 15 é nova'); await t.p.rodar(); assert.strictEqual(b.idas.length, n + 1, 'uma vez por dia');
    t = monta(ls, b, { dir, agora: Date.parse('2026-12-29T10:00:00-03:00'), criar: { supaReq: async () => ({ ok: true, status: 200, body: JSON.stringify([L(15, { data_venda: '2026-12-20' })]) }) } }); await t.p.rodar(); assert.strictEqual(b.idas.length, n + 2); }
  { const oito = Array.from({ length: 8 }, (_, i) => L(20 + i)), P = Object.fromEntries(oito.map((l, i) => [l.numero_pedido, { id: 100 + i, loja: l.numero_loja, frete: 0, volumes: [200 + i] }])), O = Object.fromEntries(oito.map((l, i) => [200 + i, OBJ(100 + i, 10)]));
    let b = bling(P, O, (q) => (/numero=(20|21|22|23|25|26)&/.test(q) ? { ok: false, status: 429 } : null)), t = monta(oito, b), x = await t.p.rodar(); assert.ok(/^PARCIAL: 8 venda.* 2 com o valor da etiqueta.* · 6 sem resposta do Bling$/.test(x), x); assert.ok(!t.p.jaRodou(), 'um que não responde não segura os outros; a próxima tenta de novo');
    b = bling(P, O, () => ({ ok: false, status: 500 })); t = monta(oito, b); x = await t.p.rodar(); assert.strictEqual(b.idas.length, 5); assert.ok(/^PARCIAL: .*parou: o Bling não respondeu/.test(x), x); assert.ok(!t.p.jaRodou());
    b = bling(P, O, (q) => (/objetos/.test(q) ? { ok: false, status: 403 } : null)); t = monta(oito, b); x = await t.p.rodar(); assert.strictEqual(b.idas.length, 3); assert.ok(/^PARCIAL: .*parou: o aplicativo do Bling não deixou ler a etiqueta \(HTTP 403\)/.test(x), x); assert.ok(!t.p.jaRodou());
    const muitas = Array.from({ length: 121 }, (_, i) => L(1000 + i)); b = bling({}, {}); t = monta(muitas, b); x = await t.p.rodar(); assert.strictEqual(b.idas.length, 120); assert.ok(/^PARCIAL: .*parou: o teto de vendas/.test(x), x); assert.ok(!t.p.jaRodou()); await t.p.rodar(); assert.strictEqual(b.idas.length, 121, 'a próxima continua'); assert.ok(t.p.jaRodou()); }
  { let t = monta(linhas(), B(), { criar: { guardarAntes: () => { throw new Error('disco'); } } }); await assert.rejects(t.p.rodar(), /disco/); assert.strictEqual(t.est.patches.length, 0, 'sem guardar o antes, nada muda');
    t = monta(linhas(), B()); t.est.quebra = (m) => (m === 'PATCH' ? { ok: false, status: 500, body: '' } : null); await assert.rejects(t.p.rodar(), /4 linha\(s\) não gravada/); assert.ok(!t.p.jaRodou());
    t = monta(linhas(), B()); t.est.quebra = () => ({ ok: false, status: 503, body: '' }); await assert.rejects(t.p.rodar(), /não li o histórico \(503\)/); t.est.quebra = null; const [a, b] = await Promise.all([t.p.rodar(), t.p.rodar()]); assert.ok(/^4 venda/.test(a)); assert.strictEqual(b, 'PULADO: já está rodando nesta empresa'); assert.throws(() => E.criar({ empresa: 'good' }), /falta CACHE_DIR/); }

  /* a rodada completa guarda a resposta; a de antes disso roda de novo depois do deploy, pelo livro (sem o Bling), pra a resposta aparecer no conector */
  { const dir = pasta(), b = B(), t = monta(linhas(), b, { dir }), arq = path.join(dir, '_etiqueta-frete.json'), x = await t.p.rodar(), j = JSON.parse(fs.readFileSync(arq, 'utf8')); assert.strictEqual(j.resumo, x); assert.ok(t.p.jaRodou()); delete j.resumo; fs.writeFileSync(arq, JSON.stringify(j)); assert.ok(!t.p.jaRodou()); const n = b.idas.length; await t.p.rodar(); assert.strictEqual(b.idas.length, n); assert.ok(t.p.jaRodou()); }

  /* 27/12, o extrato da Leroy que o dono colou: 395,80 + 106,26 de envio − 90,37 de comissão = o repasse. A regra de PRODUÇÃO: o frete do comprador volta, e os 18% são de tudo.
     O que a regra anterior já leu (à espera da resposta) vale: as vendas entram no lucro sem gastar o Bling */
  { const V = (n, vp, frete, com, o) => L(n, Object.assign({ valor_produto: vp, valor_nota: Math.round((vp + frete) * 100) / 100, comissao: com }, o)), dir = pasta(), arq = path.join(dir, '_etiqueta-frete.json');
    const ls = [V(20, 395.8, 106.26, 71.24), V(21, 376.02, 52.08, 67.68, { custo: 133.28, imposto: 64.22 }), V(22, 157.9, 12.47, 28.42), V(23, 100, 20, 9, { comissao_fonte: 'estimado' }), V(23, 100, 0, 9, { sku: 'B', comissao_fonte: 'estimado' }), V(24, 100, 20, 19.5), V(25, 100, 20, null)]; ls[3].comissao = 18; ls[4].comissao = 19.8;
    const b = bling(Object.fromEntries([20, 21, 22, 23, 24, 25].map((n) => [n, { id: n, loja: 'LM-' + n, frete: { 20: 106.26, 21: 52.08, 22: 12.47 }[n] || 20, volumes: [900 + n] }])), Object.fromEntries([20, 21, 22, 23, 24, 25].map((n) => [900 + n, OBJ(n, 30)])));
    await monta(ls, b, { dir, criar: { canais: TALVEZ } }).p.rodar(); assert.ok(ls.every((l) => l.frete_vendedor === null)); const j = lerJson(arq); fs.writeFileSync(arq, JSON.stringify(Object.assign(j, { regra: 1 })));
    const n = b.idas.length, t = monta(ls, b, { dir, criar: { canais: undefined } }), com = () => ls.map((l) => [l.comissao, l.comissao_fonte]); assert.ok(!t.p.jaRodou(), 'a regra mudou: roda depois do deploy'); const x = await t.p.rodar();
    assert.strictEqual(b.idas.length, n, 'sem o Bling'); assert.ok(/7 linha\(s\) acertada/.test(x) && !/à espera/.test(x), x); assert.ok(t.p.jaRodou());
    assert.deepStrictEqual(com(), [[90.37, 'estimado'], [77.06, 'estimado'], [30.67, 'estimado'], [19.8, 'estimado'], [19.8, 'estimado'], [19.5, 'real'], [21.6, 'estimado']], 'as três do portal ao centavo; a venda que parou no meio termina; a de outra regra (19,5%) não muda; a sem comissão ganha a da regra');
    assert.deepStrictEqual([t.f(21), t.f(24)], [[[-22.08, 'estimado', 123.54]], [[10, 'estimado', 35.5]]], '376,02 − 133,28 − 77,06 − 64,22 − (30 − 52,08)');
    const p = t.est.patches.length; await t.p.rodar(); assert.strictEqual(t.est.patches.length, p, 'rodar de novo não muda nada'); ls[1].comissao = 67.68; ls[1].comissao_fonte = 'real'; ls[1].margem = 132.92; await t.p.rodar(); assert.deepStrictEqual([ls[1].comissao, t.f(21)[0][2]], [77.06, 123.54], 'o dia refeito traz a do Bling: volta a certa');
    const antes = fs.readFileSync(path.join(dir, '_etiqueta-frete-antes.jsonl'), 'utf8').trim().split('\n').map((s) => JSON.parse(s)); assert.deepStrictEqual([antes[1].antes.comissao, antes[1].depois.comissao], [67.68, 77.06]);
    fs.writeFileSync(arq, JSON.stringify(Object.assign(lerJson(arq), { regra: 0 }))); await t.p.rodar(); assert.ok(b.idas.length > n, 'o que foi lido de outro jeito não vale'); }

  /* ═══ D — depois do deploy e a madrugada ═══ */
  { E._limpar(); const fundo = [], log = console.log, ver = (q) => { fundo.push(F.emCurso().map((x) => x.servico).join()); return null; }, b1 = bling({ 10: { id: 1, loja: 'LM-10', frete: 0, volumes: [900] } }, { 900: OBJ(1, 9) }, ver);
    const ruim = monta([], B(), { empresa: 'amb' }); ruim.est.quebra = () => null; ruim.est.quebra = () => ({ ok: false, status: 500 }); for (const t of [ruim, monta([L(10)], b1), monta([], B(), { empresa: 'girassol' })]) E.registrar(t.p);
    console.log = () => {}; let r1, r2; try { r1 = await E.depoisDoDeploy(); r2 = await E.depoisDoDeploy(); } finally { console.log = log; } E._limpar();
    assert.ok(/^erro: /.test(r1.amb)); assert.deepStrictEqual([Object.keys(r1), Object.keys(r2), [...new Set(fundo)]], [['amb', 'good', 'girassol'], ['amb'], ['good.etiqueta']]);
    const NT = fs.readFileSync(path.join(raiz, 'lib/checkout/noturna-empresa.js'), 'utf8'); assert.ok(NT.indexOf("await etapa('valor da etiqueta nas vendas da Leroy', () => ctx.freteDaEtiqueta.rodar());") > NT.indexOf("await etapa('backfill dos últimos 3 dias'"));
    /* as empresas de hoje (cada uma monta a madrugada no arquivo dela) e a que vier (pelo contrato) entregam o Bling, e a madrugada registra a peça */
    for (const f of ['amb-checkout-offline/index.js', 'girassol-backup-offline/gbo-app.js', 'good-checkout-offline/index.js', 'lib/checkout/montar-checkout-empresa.js']) { const s = fs.readFileSync(path.join(raiz, f), 'utf8'), i = s.indexOf("noturna-empresa').criar({"), g = s.indexOf('giroGalpao:', i); assert.ok(i > 0 && g > i && s.indexOf('blingGet: (...a) => blingGet(...a),', g) > g, f); }
    const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna'), vistas = [], reg = E.registrar; E.registrar = (p) => { vistas.push(p.empresa); return p; };
    try { for (const [e, extra] of [['good', { blingGet: async () => null, CACHE_DIR: pasta() }], ['girassol', { blingGet: async () => null, CACHE_DIR: pasta() }], ['amb', { CACHE_DIR: pasta() }]]) NE.criar({ empresa: e, pecas: pecasFalsas(extra) }); } finally { E.registrar = reg; } assert.deepStrictEqual(vistas, ['good', 'girassol'], 'sem o Bling, não registra'); }
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  console.log('✓ o frete que a loja contrata: o valor da etiqueta do Bling, só a daquele pedido, menos o que o marketplace repassa; sem saber, a venda não muda');
})().catch((e) => { console.error(e); process.exit(1); });
