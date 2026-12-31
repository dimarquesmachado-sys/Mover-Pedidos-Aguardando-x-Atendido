'use strict';
/* O FLEX DO MERCADO LIVRE QUE JÁ ESTÁ GRAVADO (27/12/2026 — lib/checkout/flex-historico-acerto), com o código de produção e um banco e um Mercado Pago de mentira.
   A: quais vendas são Flex e o que muda em cada uma · B: o que não anda pra trás, o estorno e o motoboy que valia · C: guardar antes, falha, rodar de novo ·
   D: a rodada sozinha depois do deploy e a madrugada das três */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const A = require('../lib/checkout/flex-historico-acerto'), LV = require('../lib/checkout/flex-repasse-livro'), EX = require('../lib/checkout/chat-extrato-mp');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'facerto-')); dirs.push(d); return d; };
const SP = (t) => Date.parse(t + ':00-03:00'), V = (n) => '20000200000' + String(n).padStart(5, '0');
let id = 0; const linha = (n, o) => Object.assign({ id: ++id, empresa: 'amb', canal: 'ml', numero_pedido: '8' + n, numero_loja: V(n), data_venda: '2026-12-10', sku: 'S', quantidade: 1, valor_produto: 23.9, valor_nota: 33.79, custo: 8, comissao: 9.4, frete_vendedor: 12, imposto: 3.38, margem: -8.88, comissao_fonte: 'real', frete_fonte: 'estimado' }, o);
/* o banco: entende os filtros que a peça usa */
function banco(linhas) {
  const b = { linhas, idas: [], quebra: null };
  b.supaReq = async (emp, met, q, corpo) => {
    b.idas.push(met + ' ' + q); const u = new URL('http://h/' + q), p = u.searchParams; if (b.quebra) { const e = b.quebra(met, q); if (e) return e; } assert.strictEqual(p.get('empresa'), 'eq.' + emp); assert.strictEqual(p.get('canal'), 'eq.ml');
    let l = b.linhas.filter((x) => x.empresa === emp && x.canal === 'ml'); const di = p.getAll('data_venda'); for (const d of di) l = l.filter((x) => (d.startsWith('gte.') ? x.data_venda >= d.slice(4) : x.data_venda <= d.slice(4)));
    if (p.get('or')) { assert.strictEqual(p.get('or'), '(frete_fonte.is.null,frete_fonte.in.(estimado,ausente))'); l = l.filter((x) => x.frete_fonte == null || ['estimado', 'ausente'].includes(x.frete_fonte)); }
    if (p.get('numero_loja')) { const s = p.get('numero_loja').slice(4, -1).split(','); l = l.filter((x) => s.includes(x.numero_loja)); } if (p.get('id')) l = l.filter((x) => 'eq.' + x.id === p.get('id'));
    if (met === 'PATCH') { assert.ok(p.get('id')); l.forEach((x) => Object.assign(x, corpo)); return { ok: true, status: 200, body: JSON.stringify(l) }; }
    const of = Number(p.get('offset')); return { ok: true, status: 200, body: JSON.stringify(l.sort((a, c) => a.id - c.id).slice(of, of + Number(p.get('limit'))).map((x) => Object.assign({}, x))) }; };
  return b;
}
/* o extrato: [venda, dia, descrição, crédito, débito] em reais, lido até `ate`; `erro` = não abriu */
let mp = { l: [], ate: '2026-12-26' };
EX.lancamentos = async (o, p) => (mp.erro ? { erro: mp.erro } : { linhas: mp.l.map(([venda, dia, descricao, c, d, e]) => ({ venda, dia, descricao, credito: Math.round((c || 0) * 100), debito: Math.round((d || 0) * 100), envio: Math.round((e || 0) * 100) })).filter((x) => x.dia >= p.de && x.dia <= p.ate), usados: [{ ate: mp.ate }], falharam: [], sem: [], parciais: p.ate > mp.ate ? [mp.ate < p.de ? p.de : mp.ate] : [], semTempo: 0, naoLidos: 0, semDia: 0 });
const monta = (linhas, o) => { const x = Object.assign({ dir: pasta(), cfg: {}, hoje: '2026-12-27T10:00', empresa: 'amb', guardado: [] }, o), b = banco(linhas); const p = A.criar({ empresa: x.empresa, CACHE_DIR: x.dir, supaReq: b.supaReq, readJson: () => x.cfg, tokenMP: 't', pausa: 0, agora: () => SP(x.hoje), guardarAntes: x.guardarAntes }); return { x, b, p, l: (n) => b.linhas.filter((y) => y.numero_loja === V(n)).map((y) => [y.frete_vendedor, y.frete_fonte, y.margem]), livro: (n, mes) => LV.lerMes(x.dir, mes || '2026-12').vendas[V(n)] }; };
const ANO = { de: '2026-01-01', ate: '2026-12-27', gravar: true }, patches = (b) => b.idas.filter((q) => /^PATCH/.test(q)).length;

(async () => {
  process.env.ADMIN_KEY = 'adm-fa';
  /* ═══ A ═══ */
  mp.l = [[V(2), '2026-12-18', 'shipping', 1.1], [V(4), '2026-12-18', 'shipping', 9.89], [V(4), '2026-12-20', 'shipping_cancel', 0, 9.89]];
  { const t = monta([
      linha(1),                                                                                                       /* o comprador pagou o frete, o extrato ainda não disse */
      linha(2, { valor_produto: 134.9, valor_nota: 134.9, custo: 34, comissao: 15.51, imposto: 13.49, margem: 59.9 }),  /* frete grátis: o extrato diz */
      linha(3, { valor_produto: 134.9, valor_nota: 134.9 }),                                                           /* frete grátis, ainda não liberada */
      linha(4), linha(5, { frete_vendedor: null, frete_fonte: 'ausente', margem: null }),                              /* estornada · o Flex de antes do motoboy (Girassol e GOOD) */
      linha(6, { frete_vendedor: null, frete_fonte: 'ausente', margem: null, valor_nota: 23.9 }),                      /* sem frete e sem o do comprador: não se adivinha */
      linha(7, { frete_vendedor: 20, frete_fonte: 'real' }), linha(8, { frete_vendedor: 7, frete_fonte: null }),       /* coleta com frete da fatura · antiga, com um frete gravado */
      linha(9, { valor_produto: 60, valor_nota: 67.49, comissao: 6, custo: 10, imposto: 6, margem: 29 }), linha(9, { valor_produto: 20, valor_nota: 22.5, comissao: 2, custo: null, imposto: 2, margem: null, frete_vendedor: 0 }),
      linha(10, { empresa: 'good' }), linha(11, { canal: 'shopee' }), linha(12, { data_venda: '2025-12-31' }), linha(13, { numero_loja: null }),
      linha(14, { frete_vendedor: 0, frete_fonte: null, margem: null, imposto: 0 }), linha(15, { frete_vendedor: null, frete_fonte: 'ausente', margem: null, comissao: null, comissao_fonte: 'ausente' })]);
    const so = await t.p.acertar({ de: ANO.de, ate: ANO.ate }); assert.deepStrictEqual([so.gravou, so.linhas_a_mudar > 0, patches(t.b), t.livro(1), fs.readdirSync(t.x.dir)], [false, true, 0, undefined, []], 'sem gravar, só mostra');
    const r = await t.p.acertar(ANO);
    assert.deepStrictEqual([t.l(1), t.l(2), t.l(3), t.l(4)], [[[2.11, 'real', 1.01]], [[10.9, 'real', 61]], [[12, 'estimado', -8.88]], [[12, 'real', -8.88]]]);
    assert.deepStrictEqual([t.l(5), t.l(6), t.l(7), t.l(8)], [[[2.11, 'real', 1.01]], [[null, 'ausente', null]], [[20, 'real', -8.88]], [[7, null, -8.88]]], 'só o que é Flex');
    assert.deepStrictEqual(t.l(9), [[1.51, 'real', 36.49], [0.5, 'real', null]], 'dois itens: um motoboy só, repartido, e a sem custo segue sem margem');
    for (const n of [10, 11, 12]) assert.strictEqual(t.l(n)[0][0], 12); assert.strictEqual(t.b.linhas.find((y) => y.numero_loja === null).frete_vendedor, 12);
    assert.deepStrictEqual([t.l(14), t.l(15)], [[[2.11, 'real', null]], [[2.11, 'real', null]]], 'sem alíquota ou sem comissão, a margem segue sem número');
    assert.deepStrictEqual([r.vendas, r.sem_frete_que_eram_flex, r.com_repasse, r.do_comprador, r.sem_dado, r.mudadas, r.falhas, r.sumiram, r.voltaram_pra_conta, r.margem_a_mais], [8, 3, 2, 5, 1, 8, 0, 0, 1, 18.48]);
    assert.deepStrictEqual([t.livro(1), t.livro(3).estado, t.livro(4).estorno, t.livro(6)], [{ dia: '2026-12-10', motoboy: 12, repasse: 9.89, estorno: 0, frete: 2.11, estado: 'provisorio', do_comprador: true }, 'sem_dado', 9.89, undefined]);
    const antes = fs.readFileSync(path.join(t.x.dir, '_flex-acerto-antes.jsonl'), 'utf8').trim().split('\n').map((x) => JSON.parse(x)); assert.strictEqual(antes.length, 8); assert.deepStrictEqual([antes[0].antes.frete_vendedor, antes[0].antes.margem, antes[0].depois], [12, -8.88, { frete_vendedor: 2.11, frete_fonte: 'real', margem: 1.01 }]);
    /* de novo: nada muda */
    t.b.idas.length = 0; const r2 = await t.p.acertar(ANO); assert.deepStrictEqual([r2.linhas_a_mudar, patches(t.b)], [0, 0]); assert.ok(t.b.idas.some((q) => /numero_loja=in\./.test(decodeURIComponent(q))), 'e as que ainda podem mudar são relidas');
    /* ═══ B ═══ o extrato chega: confirma uma, estorna outra, e a de frete grátis se resolve */
    mp.l.push([V(1), '2026-12-19', 'shipping', 9.89], [V(5), '2026-12-19', 'shipping', 9.89], [V(5), '2026-12-22', 'shipping_cancel', 0, 9.89], [V(3), '2026-12-19', 'shipping', 0.9]);
    await t.p.acertar(ANO); assert.deepStrictEqual([t.l(1), t.l(3)[0].slice(0, 2), t.l(5)], [[[2.11, 'real', 1.01]], [11.1, 'real'], [[12, 'real', -8.88]]]); assert.deepStrictEqual([t.livro(1).do_comprador, t.livro(5).estorno], [undefined, 9.89]);
    /* o extrato não abre: o que ele já disse não volta pro frete do comprador nem pra "não sei"; a venda nova anda, e a rodada avisa */
    mp.erro = 'HTTP 500'; t.b.linhas.push(linha(20)); const r3 = await t.p.acertar(ANO); assert.deepStrictEqual([t.l(5), t.l(3)[0].slice(0, 2), t.l(20), /HTTP 500/.test(r3.aviso)], [[[12, 'real', -8.88]], [11.1, 'real'], [[2.11, 'real', 1.01]], true]); delete mp.erro;
    /* o extrato abre, mas o que se lê agora da venda ficou em dúvida (o ML também cobrou envio nela): o que ele já tinha dito fica */
    mp.l.push([V(3), '2026-12-23', 'payment', 1, 0, -5]); await t.p.acertar(ANO); assert.deepStrictEqual([t.l(3)[0].slice(0, 2), t.livro(3).repasse], [[11.1, 'real'], 0.9]); mp.l.pop();
    /* mudar a ⚙️ hoje não reescreve o motoboy de quem já está no livro */
    t.x.cfg = { flex: { ml: 15 } }; t.b.linhas.push(linha(21)); await t.p.acertar(ANO); assert.deepStrictEqual([t.l(1), t.l(21), t.livro(21).motoboy], [[[2.11, 'real', 1.01]], [[5.11, 'real', -1.99]], 15]);
    /* a definitiva não é relida; a de mais de 120 dias também não */
    { const j = LV.lerMes(t.x.dir, '2026-12'); for (const k of Object.keys(j.vendas)) j.vendas[k].estado = 'final'; LV.anotar(t.x.dir, Object.entries(j.vendas).map(([venda, x]) => Object.assign({ venda }, x))); LV.anotar(t.x.dir, [{ venda: V(30), dia: '2026-08-20', motoboy: 12, repasse: 1, estorno: 0, frete: 11, estado: 'provisorio' }]); t.b.idas.length = 0; await t.p.acertar(ANO); assert.ok(!t.b.idas.some((q) => q.includes(V(1)))); LV.anotar(t.x.dir, [{ venda: V(31), dia: '2026-09-10', motoboy: 12, repasse: 1, estorno: 0, frete: 11, estado: 'provisorio' }]); await t.p.acertar(ANO); assert.ok(t.b.idas.some((q) => q.includes(V(31)) && !q.includes(V(30)))); } }
  { const t = monta([linha(1)], { cfg: { flex: { ml: -1 } } }), r = await t.p.acertar(ANO); assert.ok(/negativo/.test(r.aviso) && t.l(1)[0][0] === 12); }
  { const muitas = []; for (let n = 100; n < 1300; n++) muitas.push(linha(n)); const t = monta(muitas), r = await t.p.acertar(ANO); assert.strictEqual(r.mudadas, 1200, 'mais de uma página'); }
  /* ═══ C ═══ */
  { const t = monta([linha(1)], { guardarAntes: () => { throw new Error('disco cheio'); } }); await assert.rejects(t.p.acertar(ANO), /disco cheio/); assert.deepStrictEqual([t.l(1)[0][0], patches(t.b), t.livro(1)], [12, 0, undefined], 'sem guardar antes, nada muda'); t.x.guardarAntes = null; }
  { const t = monta([linha(1), linha(2), linha(3)]); mp.l = []; t.b.quebra = (m, q) => (m === 'PATCH' && q.endsWith('eq.' + t.b.linhas[0].id) ? { ok: false, status: 500, body: '' } : m === 'PATCH' && q.endsWith('eq.' + t.b.linhas[1].id) ? { ok: true, status: 200, body: '[]' } : null);
    await assert.rejects(t.p.rodar(), /1 linha\(s\) não gravada\(s\)/); assert.deepStrictEqual([t.l(1)[0][0], t.livro(1).a_gravar, t.livro(2).a_gravar, t.livro(3).a_gravar, t.livro(3).frete, t.p.jaRodou()], [12, true, true, undefined, 2.11, false], 'a que não se sabe se foi gravada fica marcada, e a rodada não conta como feita');
    t.b.quebra = null; const txt = await t.p.rodar(); assert.ok(/2 linha\(s\) acertada\(s\).*lucro \+R\$ 19,78/.test(txt), txt); assert.deepStrictEqual([t.l(1)[0][0], t.p.jaRodou()], [2.11, true]); }
  /* o extrato que não abriu: acerta o que dá, e a etapa acusa (a rodada não conta como feita) */
  { const t = monta([linha(1)]); mp.erro = 'HTTP 500'; await assert.rejects(t.p.rodar(), /não abriu: HTTP 500.*1 linha\(s\) acertada/); assert.deepStrictEqual([t.l(1)[0][0], t.p.jaRodou()], [2.11, false]);
    /* a venda que o livro conhece só pelo frete do comprador segue sendo acertada (a linha pode ter sido refeita sem ele) */
    Object.assign(t.b.linhas[0], { frete_vendedor: 12, frete_fonte: 'estimado', margem: -8.88 }); await t.p.acertar(ANO); assert.deepStrictEqual(t.l(1), [[2.11, 'real', 1.01]]); delete mp.erro; }
  /* Codex #2126 — dois itens, e a rodada parou no meio: a volta divide o frete pelo pedido inteiro, não pelas linhas que sobraram */
  for (const de of [{}, { frete_vendedor: null, frete_fonte: 'ausente', margem: null }]) { const t = monta([linha(1, Object.assign({ valor_produto: 40, valor_nota: 45 }, de)), linha(1, Object.assign({ valor_produto: 40, valor_nota: 45 }, de))]), segunda = t.b.linhas[1].id;
    t.b.quebra = (m, q) => (m === 'PATCH' && q.endsWith('eq.' + segunda) ? { ok: false, status: 500, body: '' } : null); await assert.rejects(t.p.rodar(), /1 linha\(s\) não gravada/); assert.deepStrictEqual(t.l(1).map((x) => x[1]), ['real', de.frete_fonte || 'estimado']);
    fs.rmSync(path.join(t.x.dir, LV.PASTA), { recursive: true });   /* e o livro se perdeu (mês ilegível): a metade que falta ainda acusa o pedido */
    t.b.quebra = null; await t.p.rodar(); assert.deepStrictEqual(t.l(1).map((x) => x.slice(0, 2)), [[1, 'real'], [1, 'real']]); assert.strictEqual(t.livro(1).frete, 2); }
  /* Codex #2128 — caiu depois de gravar a linha e antes de confirmar no livro: a venda volta na próxima rodada, e o estorno que vier depois entra */
  { const t = monta([linha(1), linha(2, { valor_produto: 134.9, valor_nota: 134.9 })]); mp.l = [[V(2), '2026-12-18', 'shipping', 1.1]]; const an = LV.anotar; let vez = 0; LV.anotar = (...a) => { if (++vez === 2) throw new Error('caiu'); return an(...a); }; await assert.rejects(t.p.acertar(ANO), /caiu/); LV.anotar = an;
    assert.deepStrictEqual([t.l(1)[0].slice(0, 2), t.livro(1).a_gravar, t.livro(2).a_gravar], [[2.11, 'real'], true, true]); LV.anotar(t.x.dir, [Object.assign({ venda: V(2) }, t.livro(2), { estado: 'final' })]);
    await t.p.acertar(ANO); assert.deepStrictEqual([t.livro(1).a_gravar, t.livro(2).a_gravar], [undefined, undefined], 'conferida, mesmo a definitiva'); mp.l = [[V(1), '2026-12-19', 'shipping', 9.89], [V(1), '2026-12-22', 'shipping_cancel', 0, 9.89]]; await t.p.acertar(ANO); assert.deepStrictEqual(t.l(1)[0].slice(0, 2), [12, 'real']); mp.l = []; }
  { const t = monta([linha(1)]), an = LV.anotar; LV.anotar = () => { throw new Error('sem disco'); }; await assert.rejects(t.p.acertar(ANO), /sem disco/); LV.anotar = an; assert.deepStrictEqual([t.l(1)[0][0], patches(t.b)], [12, 0], 'sem conseguir anotar antes, nada muda'); }
  { const t = monta([]); t.b.quebra = () => ({ ok: false, status: 503 }); await assert.rejects(t.p.rodar(), /não li o histórico \(503\)/); }
  { const t = monta([linha(1)]); let solta; const s = t.b.supaReq; t.b.supaReq = s; t.b.quebra = null; const lento = A.criar({ empresa: 'amb', CACHE_DIR: t.x.dir, readJson: () => ({}), tokenMP: 't', pausa: 0, agora: () => SP(t.x.hoje), supaReq: async (...a) => { if (!solta) await new Promise((k) => { solta = k; }); return s(...a); } }); const p1 = lento.acertar(ANO); await assert.rejects(t.p.acertar(ANO), /já tem um acerto/); solta(); await p1; await t.p.acertar(ANO); }
  for (const q of [{ de: 'x', ate: '2026-12-27' }, { de: '2026-12-28', ate: '2026-12-27' }, {}, undefined]) await assert.rejects(monta([]).p.acertar(q), /período inválido/); assert.throws(() => A.criar({ empresa: 'x' }), /falta CACHE_DIR/);
  /* ═══ D ═══ */
  { const log = console.log, er = console.error; console.log = console.error = () => {}; try { A._limpar(); const ordem = [], p = (empresa, feito, f) => A.registrar({ empresa, jaRodou: () => feito, rodar: async () => { ordem.push(empresa); if (f) throw new Error(f); return 'ok'; } }); p('a', false, 'caiu'); p('b', true); p('c', false); assert.deepStrictEqual([await A.depoisDoDeploy(), ordem], [{ a: 'erro: caiu', c: 'ok' }, ['a', 'c']], 'a que falha não segura a próxima; a que já rodou não roda'); } finally { console.log = log; console.error = er; A._limpar(); } }
  { const t = monta([linha(1)]); fs.writeFileSync(path.join(t.x.dir, '_flex-acerto.json'), JSON.stringify({ regra: A.REGRA - 1 })); assert.strictEqual(t.p.jaRodou(), false, 'a regra mudou: roda de novo'); }
  const NE = require('../lib/checkout/noturna-empresa'), { pecasFalsas } = require('./_fonte-noturna'), st = global.setTimeout, log = console.log; global.setTimeout = (fn) => st(fn, 0); const er = console.error; console.log = console.error = () => {};
  try { for (const emp of ['girassol', 'good', 'amb']) {
    const ordem = [], n = NE.criarNoturna({ empresa: emp, prefixo: '/x-' + emp, cacheDir: pasta(), flexHistorico: { rodar: async () => { ordem.push('flex'); return 'tudo certo'; } }, mlBillingSync: async () => ({ ok: true }), backfillVendas: async () => { ordem.push('3 dias'); return { ok: true }; }, resgatarHistorico: async () => { ordem.push('resgate'); return { ok: true, faltando: 0, candidatos: 1 }; }, backfillEstado: () => ({ rodando: false }), mlSyncFees: async () => { ordem.push('pesca'); return {}; }, varrerCancelados: async () => ({}), VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false, json: (res, a, b) => { res.b = b; } });
    await n.rotinaNoturna('teste'); const res = {}; await n.rotas({ method: 'GET', headers: {} }, res, new URL('http://h/x-' + emp + '/noturna-status?k=adm-fa')); const et = (res.b.etapas || []).filter((q) => /repasse do Flex/.test(q.nome)); assert.deepStrictEqual([et.length, et[0].estado, et[0].detalhe, ordem], [1, 'ok', 'tudo certo', ['3 dias', 'resgate', 'flex', 'pesca']], emp);
    /* montada como a empresa monta: a peça de verdade, no cache dela, e registrada pra rodada de depois do deploy */
    A._limpar(); const dir = pasta(), c = NE.criar({ empresa: emp, pecas: pecasFalsas({ CACHE_DIR: dir }) }).contexto; assert.strictEqual(c.flexHistorico.empresa, emp); assert.strictEqual(c.flexHistorico.perguntaAoMl, true, 'com o login do ML da empresa'); await assert.rejects(c.flexHistorico.rodar(), /não li o histórico/); assert.deepStrictEqual(Object.keys(await A.depoisDoDeploy()), [emp]); assert.strictEqual(NE.criar({ empresa: emp, pecas: pecasFalsas() }).contexto.flexHistorico, null); }
  } finally { global.setTimeout = st; console.log = log; console.error = er; }
  assert.ok(/require\('\.\/lib\/checkout\/flex-historico-acerto'\)\.depoisDoDeploy\(\)/.test(fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8')), 'o processo chama a rodada de depois do deploy');
  dirs.forEach((x) => fs.rmSync(x, { recursive: true, force: true })); console.log('✓ Flex do Mercado Livre no histórico: o repasse entra na linha gravada, sem o Bling; o estorno, o motoboy que valia, o que não anda pra trás e a rodada sozinha'); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
