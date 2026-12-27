'use strict';
/* O LIVRO DO REPASSE DO FLEX (25/12/2026; auditoria do Codex, item 18), com o código de produção.
   A: as partes separadas e o estado · B: o livro (rodada completa × com erros, mês ilegível, só as vendas dadas) · C: o frete que o comprador pagou, enquanto
   o extrato não diz (27/12) · D: o disco que recusa. A conferência da madrugada é scripts/teste-flex-historico-acerto.js */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const FX = require('../lib/checkout/flex-repasse-mp'), LV = require('../lib/checkout/flex-repasse-livro'), EX = require('../lib/checkout/chat-extrato-mp');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'livro-')); dirs.push(d); return d; };
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const CAB = 'DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,SHIPPING_FEE_AMOUNT,ORDER_ID,SHIPPING_ID,PACK_ID';
/* a conta de mentira: um relatório por dia, de `de` a `ate`; `corte` = a hora em que o último acaba; `lanc` = [dia, hora, descrição, crédito, débito, venda] */
let conta = {};
const fetchMP = async (url, op) => {
  assert.strictEqual(op.method, 'GET'); const nome = url.split('/').pop(), { de, ate, corte, lanc, quebra } = conta, lista = [], arqs = {};
  for (let d = de; d <= ate; d = mais(d, 1)) { const cortado = d === ate && corte, n = 'r-' + d + (cortado ? '-parcial' : '') + '.csv';
    lista.push({ file_name: n, begin_date: d + 'T03:00:00Z', end_date: cortado ? d + 'T' + corte + ':00Z' : mais(d, 1) + 'T02:59:59Z', generation_date: mais(d, 1) + (cortado ? 'T01' : 'T09') + ':00:00Z', status: 'enabled' });
    arqs[n] = [CAB].concat(lanc.map((x, i) => [x, i]).filter(([x]) => x[0] === d && (!cortado || x[1] + ':00' < String(+corte.slice(0, 2) - 3).padStart(2, '0') + ':00')).map(([x, i]) => [d + 'T' + x[1] + ':00:00.000-03:00', i + 1, '', 'release', x[2], x[3], x[4], '0.00', x[5], '48' + x[5], ''].join(','))).join('\n') + '\n'; }
  const st = nome === quebra ? 500 : 200;
  return { status: st, headers: { get: () => null }, body: (async function* () { yield Buffer.from(nome === 'list' ? JSON.stringify(lista) : arqs[nome] || ''); })() };
};
/* o que o motor faz: calcula as vendas do dia e, com a troca feita, guarda */
const rodada = async (dir, dia, vendas, completo) => { EX._listas.clear(); const r = FX.criar({ empresa: 'x', tokenMP: 't', CACHE_DIR: dir, fetch: fetchMP, de: dia, ate: dia }), l = []; for (const v of vendas) l.push(await r.daVenda(v, { dia, motoboy: 12 })); r.guardar(completo !== false); return { l, estado: r.estado }; };
const livro = (dir, v, mes) => LV.lerMes(dir, mes || '2026-10').vendas[v];

(async () => {
  const errO = console.error; console.error = () => {};
  try {
    /* ═══ A + C ═══ a venda é de 05/10; o crédito cai 14/10 às 9h e o último relatório acaba às 12h (15:00Z) daquele dia */
    const d = pasta(), credito = ['2026-10-14', '09', 'shipping', '10.99', '0.00', '111'], estorno = ['2026-10-14', '18', 'shipping_cancel', '0.00', '10.99', '111'];
    conta = { de: '2026-10-05', ate: '2026-10-14', corte: '15:00', lanc: [credito, estorno] };
    let r = await rodada(d, '2026-10-05', ['111', '222']);
    assert.deepStrictEqual([r.l, r.estado.provisorios], [[10.99, null], 1]);
    assert.deepStrictEqual(livro(d, '111'), { dia: '2026-10-05', motoboy: 12, repasse: 10.99, estorno: 0, frete: 1.01, estado: 'provisorio' }, 'o crédito vale, mas marcado');
    assert.deepStrictEqual(livro(d, '222'), { dia: '2026-10-05', motoboy: 12, repasse: null, estorno: null, frete: 12, estado: 'sem_dado' }, 'sem dado nunca é zero');
    /* o resto do dia é publicado: o estorno aparece. 60 dias inteiros depois da venda: definitivo; o 60º dia pela metade não fecha */
    conta = { de: '2026-10-05', ate: '2026-12-03', lanc: [credito, estorno] }; r = await rodada(d, '2026-10-05', ['111']); assert.deepStrictEqual([r.l, livro(d, '111')], [[0], { dia: '2026-10-05', motoboy: 12, repasse: 10.99, estorno: 10.99, frete: 12, estado: 'provisorio' }], '03/12 é o 59º dia');
    conta.ate = '2026-12-04'; conta.corte = '15:00'; await rodada(d, '2026-10-05', ['111']); assert.strictEqual(livro(d, '111').estado, 'provisorio'); delete conta.corte; await rodada(d, '2026-10-05', ['111']); assert.strictEqual(livro(d, '111').estado, 'final');
    /* venda liberada e sem lançamento de envio: enquanto pode vir, não se sabe; coberta até o fim, é "não repassou" */
    { const e = pasta(); conta = { de: '2026-10-05', ate: '2026-12-04', lanc: [['2026-10-14', '09', 'payment', '80.00', '0.00', '333']] }; await rodada(e, '2026-10-05', ['333']); await rodada(e, '2026-10-10', ['333', '444']);
      conta.ate = '2026-12-10'; await rodada(e, '2026-10-05', ['555']); assert.strictEqual(livro(e, '555').estado, 'sem_dado', 'a venda que não está no extrato não vira zero nem no fim');
      EX._listas.clear(); { const q = FX.criar({ empresa: 'x', tokenMP: 't', CACHE_DIR: pasta(), fetch: fetchMP, de: '2026-09-01', ate: '2026-10-05' }); assert.strictEqual((await q.partes('333', '2026-10-05', 12)).estado, 'final', 'dia sem relatório ANTES da venda não a segura'); EX._listas.clear(); const v = FX.criar({ empresa: 'x', tokenMP: 't', CACHE_DIR: pasta(), fetch: fetchMP, de: '2026-09-01', ate: '2026-10-05' }); assert.strictEqual((await v.partes('333', '2026-10-04', 12)).estado, 'sem_dado', 'sem livro, o dia que falta segura'); }
      await rodada(e, '2026-10-05', ['333']); assert.deepStrictEqual(livro(e, '333'), { dia: '2026-10-05', motoboy: 12, repasse: 0, estorno: 0, frete: 12, estado: 'final' }); }

    /* ═══ B ═══ */
    { const e = pasta(), x = (venda, dia) => ({ venda, dia, motoboy: 12, repasse: 1, estorno: 0, frete: 11, estado: 'provisorio' });
      LV.guardar(e, '2026-10-30', '2026-11-02', [x('a', '2026-10-30'), x('b', '2026-11-01'), x('c', '2026-11-02')], { completo: true });
      assert.deepStrictEqual([Object.keys(LV.lerMes(e, '2026-10').vendas), Object.keys(LV.lerMes(e, '2026-11').vendas), Object.keys(LV.lerMes(e, '2026-11').dias)], [['a'], ['b', 'c'], ['2026-11-01', '2026-11-02']]);
      LV.guardar(e, '2026-11-01', '2026-11-01', [], { completo: false }); assert.ok(livro(e, 'b', '2026-11'), 'rodada com erros não apaga a venda que não foi olhada');
      LV.guardar(e, '2026-11-05', '2026-11-05', [x('z', '2026-11-05')], { completo: false }); assert.strictEqual(LV.lerMes(e, '2026-11').dias['2026-11-05'], undefined, 'e o dia segue por ler');
      { const f = pasta(); fs.cpSync(e, f, { recursive: true }); LV.guardar(f, '2026-11-02', '2026-11-04', [], { completo: true }); assert.deepStrictEqual(Object.keys(LV.lerMes(f, '2026-11').vendas), ['b', 'z'], 'o que é de antes ou de depois do período fica'); }
      LV.guardar(e, '2026-11-01', '2026-11-01', [], { completo: true }); assert.deepStrictEqual(Object.keys(LV.lerMes(e, '2026-11').vendas), ['c', 'z'], 'a completa tira a venda que saiu do dia, e só dele');
      LV.anotar(e, [Object.assign(x('c', '2026-11-02'), { frete: 5 }), x('d', '2026-10-31')]); assert.deepStrictEqual([livro(e, 'c', '2026-11').frete, livro(e, 'z', '2026-11').frete, livro(e, 'd').frete, livro(e, 'a').frete], [5, 11, 11, 11], 'só as dadas mudam');
      assert.deepStrictEqual([...LV.vendasDe(e, '2026-10-31', '2026-11-02').keys()], ['d', 'c'], 'só as do período');
      fs.writeFileSync(path.join(e, LV.PASTA, '2026-11.json'), '{'); assert.deepStrictEqual(LV.lerMes(e, '2026-11'), { dias: {}, vendas: {} }); }

    /* ═══ C ═══ 27/12 — o frete que o comprador pagou vale enquanto o extrato não diz; quando ele diz, manda */
    { let e; const q = async (ate, lanc, v, comprador, dia) => { e = pasta(); conta = { de: '2026-10-05', ate, lanc }; EX._listas.clear(); const l = FX.criar({ empresa: 'x', tokenMP: 't', CACHE_DIR: e, fetch: fetchMP, de: '2026-10-05', ate: '2026-10-05' }), n = await l.daVenda(v, { dia: dia || '2026-10-05', motoboy: 12, comprador }); l.guardar(true); return [n, livro(e, v), l.estado]; };
      let z = await q('2026-10-08', [], '111', 9.89); assert.deepStrictEqual([z[0], z[1], z[2].do_comprador, z[2].com_repasse, z[2].sem_repasse], [9.89, { dia: '2026-10-05', motoboy: 12, repasse: 9.89, estorno: 0, frete: 2.11, estado: 'provisorio', do_comprador: true }, 1, 1, 0]);
      z = await q('2026-10-08', [], '111', null); assert.deepStrictEqual([z[0], z[1].estado, z[1].frete, z[2].sem_repasse], [null, 'sem_dado', 12, 1], 'frete grátis e o extrato não veio: ninguém sabe');
      z = await q('2026-10-15', [['2026-10-14', '09', 'shipping', '7.99', '0.00', '112']], '112', 9.89); assert.deepStrictEqual([z[0], z[1].frete, z[1].do_comprador], [7.99, 4.01, undefined], 'o extrato manda');
      z = await q('2026-10-15', [['2026-10-14', '09', 'shipping', '9.89', '0.00', '113'], ['2026-10-15', '09', 'shipping_cancel', '0.00', '9.89', '113']], '113', 9.89); assert.deepStrictEqual([z[0], z[1].frete], [0, 12], 'o estorno também');
      z = await q('2026-12-10', [['2026-10-14', '09', 'payment', '80.00', '0.00', '114']], '114', 9.89); assert.deepStrictEqual([z[0], z[1].estado, z[1].frete], [0, 'final', 12], 'conferida até o fim, sem repasse: não repassou, e o frete do comprador não inventa');
      /* só o pagamento caiu (o envio é liberado noutro dia): o do comprador vale. O ML também cobrou envio nela: não se adivinha */
      z = await q('2026-10-15', [['2026-10-14', '09', 'payment', '80.00', '0.00', '115']], '115', 9.89); assert.strictEqual(z[0], 9.89);
      { const S = FX.somar([{ venda: '9', dia: '2026-10-14', descricao: 'payment', credito: 1, debito: 0, envio: -500 }]).vendas.get('9'); assert.strictEqual(S.duvida, true); const EXl = EX.lancamentos; EX.lancamentos = async () => ({ linhas: [{ venda: '116', dia: '2026-10-14', descricao: 'payment', credito: 1, debito: 0, envio: -500 }], usados: [], falharam: [], sem: [], parciais: [], semTempo: 0, naoLidos: 0, semDia: 0 }); try { z = await q('2026-10-15', [], '116', 9.89); } finally { EX.lancamentos = EXl; } assert.deepStrictEqual([z[0], z[1].estado], [null, 'sem_dado']); }
      /* sem o extrato (sem token): o do comprador vale do mesmo jeito, e a rodada diz que não leu */
      { const l = FX.criar({ empresa: 'x', tokenMP: '', CACHE_DIR: e, de: '2026-10-05', ate: '2026-10-05' }); assert.deepStrictEqual([await l.daVenda('117', { dia: '2026-10-05', motoboy: 12, comprador: 10.99 }), await l.daVenda('118', { dia: '2026-10-05', motoboy: 12 }), /Mercado Pago/.test(l.estado.erro)], [10.99, null, true]); }
      /* o buraco no meio do extrato põe o que ELE disse em dúvida, não o que o comprador pagou */
      { const EXl = EX.lancamentos; EX.lancamentos = async (o, p) => ({ linhas: p.de === '2026-10-05' ? [{ venda: '119', dia: '2026-10-14', descricao: 'shipping', credito: 799, debito: 0, envio: 0 }] : [], usados: [{ ate: '2026-10-20' }], falharam: [], sem: p.de === '2026-10-05' ? ['2026-10-16'] : [], parciais: [], semTempo: 0, naoLidos: 0, semDia: 0 }); try { z = await q('2026-10-15', [], '119', 9.89); assert.strictEqual(z[0], 9.89); z = await q('2026-10-15', [], '119', null); assert.strictEqual(z[0], null); } finally { EX.lancamentos = EXl; } }
      assert.deepStrictEqual([[33.79, 23.9], [134.9, 134.9], [28, 23.9], [66, 23.9], [20, 29.9], [null, 5], ['33.79', '23.90'], [28.9, 23.9], [48.9, 23.9]].map(([a, b]) => FX.doComprador(a, b)), [9.89, null, null, null, null, null, 9.89, 5, 25]);
      assert.deepStrictEqual([{}, null, { flex: { ml: 15 } }, { flex: { ml: 0 } }, { flex: { ml: 'abc' } }, { flex: { ml: '' } }, { flex: { shopee: 9 } }, { flex: { ml: -3 } }].map(FX.motoboyDe), [12, 12, 15, 0, 12, 12, 12, -3]); }

    /* Codex #2128 — anunciada antes da troca, confirmada depois; e o disco que recusa o anúncio não derruba a rodada */
    /* 27/12 (Codex #2151): o extrato não abre hoje, mas já disse que o repasse foi ESTORNADO: refazer o dia não devolve o repasse como lucro, nem apaga o estorno do livro */
    for (const [ja, espera] of [[{ dia: '2026-10-05', motoboy: 12, repasse: 9.89, estorno: 9.89, frete: 12, estado: 'provisorio' }, [0, 9.89, 9.89, 12, 'provisorio']], [{ dia: '2026-10-05', motoboy: 12, repasse: 1.49, estorno: 0, frete: 10.51, estado: 'final' }, [1.49, 1.49, 0, 10.51, 'final']],
      [{ dia: '2026-10-05', motoboy: 12, repasse: 0, estorno: 0, frete: 12, estado: 'final' }, [0, 0, 0, 12, 'final']], [{ dia: '2026-10-05', motoboy: 12, repasse: 7.99, estorno: 0, frete: 4.01, estado: 'provisorio', do_comprador: true }, [9.89, 9.89, 0, 2.11, 'provisorio']],
      [{ dia: '2026-10-05', motoboy: 12, repasse: null, estorno: null, frete: 12, estado: 'sem_dado' }, [9.89, 9.89, 0, 2.11, 'provisorio']], [{ dia: '2026-10-05', repasse: 'x', estado: 'final' }, [9.89, 9.89, 0, 2.11, 'provisorio']]]) {
      const e = pasta(); LV.anotar(e, [Object.assign({ venda: '111' }, ja)]); const l = FX.criar({ empresa: 'x', tokenMP: '', CACHE_DIR: e, de: '2026-10-05', ate: '2026-10-05' });
      const v = await l.daVenda('111', { dia: '2026-10-05', motoboy: 12, comprador: 9.89 }), p = await l.partes(' 111 ', '2026-10-05', 12, 9.89); assert.deepStrictEqual([v, p.repasse, p.estorno, p.frete, p.estado], espera, JSON.stringify(ja));
      l.anunciar(); l.guardar(true); const g = LV.lerMes(e, '2026-10').vendas['111']; assert.deepStrictEqual([g.repasse, g.estorno], espera.slice(1, 3), 'o livro guarda o mesmo');
      assert.strictEqual(await l.daVenda('222', { dia: '2026-10-05', motoboy: 12 }), null, 'outra venda não herda nada');
    }
    { const e = pasta(); conta = { de: '2026-10-05', ate: '2026-10-08', lanc: [] }; EX._listas.clear(); const l = FX.criar({ empresa: 'x', tokenMP: 't', CACHE_DIR: e, fetch: fetchMP, de: '2026-10-05', ate: '2026-10-05' }); await l.daVenda('111', { dia: '2026-10-05', motoboy: 12, comprador: 9.89 }); l.anunciar(); assert.deepStrictEqual([livro(e, '111').a_gravar, livro(e, '111').frete, LV.lerMes(e, '2026-10').dias], [true, 2.11, {}]); l.guardar(true); assert.strictEqual(livro(e, '111').a_gravar, undefined);
      const f = pasta(); fs.writeFileSync(path.join(f, LV.PASTA), 'x'); const m = FX.criar({ empresa: 'x', tokenMP: '', CACHE_DIR: f, de: '2026-10-05', ate: '2026-10-05' }); await m.daVenda('1', { dia: '2026-10-05', motoboy: 12, comprador: 9.89 }); m.anunciar(); assert.ok(m.estado.erro_livro); }

    /* ═══ D ═══ o disco recusou: a rodada do histórico não cai, e diz */
    { const e = pasta(); fs.writeFileSync(path.join(e, LV.PASTA), 'x'); conta = { de: '2026-10-05', ate: '2026-10-19', lanc: [credito] }; r = await rodada(e, '2026-10-05', ['111']); assert.ok(r.l[0] === 10.99 && r.estado.erro_livro); }

  } finally { console.error = errO; }
  console.log('ok — o repasse do Flex guarda motoboy, repasse, estorno e líquido; enquanto o extrato não diz, vale o frete que o comprador pagou');
  for (const x of dirs) fs.rmSync(x, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
