'use strict';
/* O REPASSE DO FLEX QUE AINDA PODE MUDAR (25/12/2026; auditoria do Codex, item 18), com o código de produção.
   A: as partes separadas e o estado · B: o livro (rodada completa × com erros, mês ilegível) · C: a conferência da madrugada (o estorno depois do
   relatório que acabou no meio do dia, a liberação tardia, o dia espera as vendas dele, o dia sem livro) · D: a fila e as falhas · E: a ligação */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const FX = require('../lib/checkout/flex-repasse-mp'), LV = require('../lib/checkout/flex-repasse-livro'), EX = require('../lib/checkout/chat-extrato-mp');
const dirs = [], pasta = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'livro-')); dirs.push(d); return d; };
const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), SP = (d) => Date.parse(d + 'T03:30:00-03:00');
const CAB = 'DATE,SOURCE_ID,EXTERNAL_REFERENCE,RECORD_TYPE,DESCRIPTION,NET_CREDIT_AMOUNT,NET_DEBIT_AMOUNT,SHIPPING_FEE_AMOUNT,ORDER_ID,SHIPPING_ID,PACK_ID';
/* a conta de mentira: um relatório por dia, de `de` a `ate`; `corte` = a hora em que o último acaba; `lanc` = [dia, hora, descrição, crédito, débito, venda] */
let conta = {}, chamadas = 0;
const fetchMP = async (url, op) => {
  chamadas++; assert.strictEqual(op.method, 'GET'); const nome = url.split('/').pop(), { de, ate, corte, lanc, quebra } = conta, lista = [], arqs = {};
  for (let d = de; d <= ate; d = mais(d, 1)) { const cortado = d === ate && corte, n = 'r-' + d + (cortado ? '-parcial' : '') + '.csv';
    lista.push({ file_name: n, begin_date: d + 'T03:00:00Z', end_date: cortado ? d + 'T' + corte + ':00Z' : mais(d, 1) + 'T02:59:59Z', generation_date: mais(d, 1) + (cortado ? 'T01' : 'T09') + ':00:00Z', status: 'enabled' });
    arqs[n] = [CAB].concat(lanc.map((x, i) => [x, i]).filter(([x]) => x[0] === d && (!cortado || x[1] + ':00' < String(+corte.slice(0, 2) - 3).padStart(2, '0') + ':00')).map(([x, i]) => [d + 'T' + x[1] + ':00:00.000-03:00', i + 1, '', 'release', x[2], x[3], x[4], '0.00', x[5], '48' + x[5], ''].join(','))).join('\n') + '\n'; }
  const st = nome === quebra ? 500 : 200;
  return { status: st, headers: { get: () => null }, body: (async function* () { yield Buffer.from(nome === 'list' ? JSON.stringify(lista) : arqs[nome] || ''); })() };
};
const ctx = (dir, hoje) => { EX._listas.clear(); return { empresa: 'x', tokenMP: 't', CACHE_DIR: dir, fetch: fetchMP, agora: SP(hoje) }; };
/* o que o motor faz: calcula as vendas do dia e, com a troca feita, guarda */
const rodada = async (dir, dia, vendas, completo) => { EX._listas.clear(); const r = FX.criar({ empresa: 'x', tokenMP: 't', CACHE_DIR: dir, fetch: fetchMP, de: dia, ate: dia }), l = []; for (const v of vendas) l.push(await r.daVenda(v, { dia, motoboy: 12 })); r.guardar(completo !== false); return { l, estado: r.estado }; };
const livro = (dir, v, mes) => LV.lerMes(dir, mes || '2026-10').vendas[v];
const lidos = (dir, hoje) => { for (let d = mais(hoje, -LV.SEM_LIVRO_DIAS); d < hoje; d = mais(d, 1)) if (!LV.lerMes(dir, d.slice(0, 7)).dias[d]) LV.guardar(dir, d, d, [], { completo: true }); };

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
    /* o resto do dia é publicado: o estorno aparece, o frete muda, e o DIA vai pra fila — só quando a outra venda dele também tiver saído */
    lidos(d, '2026-10-16'); conta = { de: '2026-10-05', ate: '2026-10-15', lanc: [credito, estorno] };
    let c = await LV.conferir(ctx(d, '2026-10-16')); assert.deepStrictEqual([c.conferidas, c.mudaram, c.esperando, c.refazer], [2, 1, 1, []], 'o dia espera a venda que falta');
    assert.strictEqual(livro(d, '111').frete, 1.01, 'o livro só muda quando o histórico mudar');
    { const e = pasta(); fs.cpSync(d, e, { recursive: true }); lidos(e, '2026-10-26'); conta.ate = '2026-10-25'; c = await LV.conferir(ctx(e, '2026-10-26')); } assert.deepStrictEqual(c.refazer, ['2026-10-05'], 'passou de 20 dias: refaz mesmo com venda faltando');
    conta.lanc.push(['2026-10-17', '09', 'shipping', '1.49', '0.00', '222']); conta.ate = '2026-10-17'; lidos(d, '2026-10-18'); c = await LV.conferir(ctx(d, '2026-10-18')); assert.deepStrictEqual([c.mudaram, c.refazer], [2, ['2026-10-05']], 'todas saíram: refaz já');
    const refeitos = []; let t = await LV.madrugada(Object.assign(ctx(d, '2026-10-18'), { refazerDia: async (x) => { refeitos.push(x); const z = await rodada(d, x, ['111', '222']); assert.deepStrictEqual(z.l, [0, 1.49]); return { ok: true, desfecho: 'ok' }; } }));
    assert.ok(/2 com o repasse mudado/.test(t) && /2026-10-05: refeito/.test(t) && /restam 0/.test(t), t);
    assert.deepStrictEqual([livro(d, '111'), livro(d, '222').frete], [{ dia: '2026-10-05', motoboy: 12, repasse: 10.99, estorno: 10.99, frete: 12, estado: 'provisorio' }, 10.51]);
    c = await LV.conferir(ctx(d, '2026-10-18')); assert.deepStrictEqual([c.mudaram, c.refazer, refeitos], [0, [], ['2026-10-05']], 'refeito uma vez só');
    /* 60 dias inteiros depois da venda: definitivo, sem refazer nada; e não é conferido de novo */
    conta.ate = '2026-12-03'; lidos(d, '2026-12-04'); c = await LV.conferir(ctx(d, '2026-12-04')); assert.strictEqual(livro(d, '111').estado, 'provisorio', '03/12 é o 59º dia');
    conta.ate = '2026-12-04'; conta.corte = '15:00'; c = await LV.conferir(ctx(d, '2026-12-05')); assert.strictEqual(livro(d, '111').estado, 'provisorio', 'o 60º dia pela metade não fecha');
    delete conta.corte; c = await LV.conferir(ctx(d, '2026-12-05')); assert.deepStrictEqual([livro(d, '111').estado, livro(d, '222').estado, c.mudaram], ['final', 'final', 0]);
    chamadas = 0; lidos(d, '2026-12-06'); c = await LV.conferir(ctx(d, '2026-12-06')); assert.deepStrictEqual([c.conferidas, chamadas], [0, 0], 'tudo definitivo: nem abre o extrato');
    /* venda liberada e sem lançamento de envio: enquanto pode vir, não se sabe; coberta até o fim, é "não repassou" */
    { const e = pasta(); conta = { de: '2026-10-05', ate: '2026-12-04', lanc: [['2026-10-14', '09', 'payment', '80.00', '0.00', '333']] }; await rodada(e, '2026-10-05', ['333']); await rodada(e, '2026-10-10', ['333', '444']);
      conta.ate = '2026-12-10'; await rodada(e, '2026-10-05', ['555']); assert.strictEqual(livro(e, '555').estado, 'sem_dado', 'a venda que não está no extrato não vira zero nem no fim');
      EX._listas.clear(); { const q = FX.criar({ empresa: 'x', tokenMP: 't', CACHE_DIR: e, fetch: fetchMP, de: '2026-09-01', ate: '2026-10-05' }); assert.strictEqual((await q.partes('333', '2026-10-05', 12)).estado, 'final', 'dia sem relatório ANTES da venda não a segura'); assert.strictEqual((await q.partes('333', '2026-10-04', 12)).estado, 'sem_dado'); }
      await rodada(e, '2026-10-05', ['333']); assert.deepStrictEqual(livro(e, '333'), { dia: '2026-10-05', motoboy: 12, repasse: 0, estorno: 0, frete: 12, estado: 'final' }); }

    /* ═══ B ═══ */
    { const e = pasta(), x = (venda, dia) => ({ venda, dia, motoboy: 12, repasse: 1, estorno: 0, frete: 11, estado: 'provisorio' });
      LV.guardar(e, '2026-10-30', '2026-11-02', [x('a', '2026-10-30'), x('b', '2026-11-01'), x('c', '2026-11-02')], { completo: true });
      assert.deepStrictEqual([Object.keys(LV.lerMes(e, '2026-10').vendas), Object.keys(LV.lerMes(e, '2026-11').vendas), Object.keys(LV.lerMes(e, '2026-11').dias)], [['a'], ['b', 'c'], ['2026-11-01', '2026-11-02']]);
      LV.guardar(e, '2026-11-01', '2026-11-01', [], { completo: false }); assert.ok(livro(e, 'b', '2026-11'), 'rodada com erros não apaga a venda que não foi olhada');
      LV.marcarTentativa(e, '2026-11-05'); LV.guardar(e, '2026-11-05', '2026-11-05', [x('z', '2026-11-05')], { completo: false }); assert.deepStrictEqual([LV.lerMes(e, '2026-11').dias['2026-11-05'].tentativas, LV.lerMes(e, '2026-11').dias['2026-11-05'].lido], [1, undefined], 'e o dia segue por ler');
      LV.guardar(e, '2026-11-01', '2026-11-01', [], { completo: true }); assert.deepStrictEqual(Object.keys(LV.lerMes(e, '2026-11').vendas), ['c', 'z'], 'a completa tira a venda que saiu do dia, e só dele');
      fs.writeFileSync(path.join(e, LV.PASTA, '2026-11.json'), '{'); assert.deepStrictEqual(LV.lerMes(e, '2026-11'), { dias: {}, vendas: {} }); }

    /* ═══ C ═══ o dia gravado antes do livro existir é refeito uma vez; os 3 últimos são da madrugada */
    { const e = pasta(); conta = { de: '2026-10-01', ate: '2026-10-19', lanc: [] }; chamadas = 0; c = await LV.conferir(ctx(e, '2026-10-20')); assert.deepStrictEqual([c.refazer, c.na_fila, chamadas], [['2026-08-21', '2026-08-22', '2026-08-23'], 57, 0]);
      assert.deepStrictEqual(await LV.conferir(Object.assign(ctx(e, '2026-10-20'), { tokenMP: '' })), { pulado: 'sem o acesso ao Mercado Pago' }); }

    /* ═══ D ═══ */
    { const e = pasta(), base = () => ctx(e, '2026-10-20'); conta = { de: '2026-10-01', ate: '2026-10-19', lanc: [] };
      await assert.rejects(LV.madrugada(Object.assign(base(), { refazerDia: async (x) => { if (x === '2026-08-22') throw new Error('caiu'); LV.guardar(e, x, x, [], { completo: true }); return { ok: true, desfecho: x === '2026-08-23' ? 'com_erros' : 'ok' }; } })), /2 de 3 dia\(s\) não refeito.*caiu/);
      c = await LV.conferir(base()); assert.deepStrictEqual(c.refazer, ['2026-08-24', '2026-08-25', '2026-08-26'], 'quem falhou vai pro fim da fila');
      for (let i = 0; i < 7; i++) LV.marcarTentativa(e, '2026-08-22', SP('2026-10-19')); lidos(e, '2026-10-17'); { const j = LV.lerMes(e, '2026-08'); delete j.dias['2026-08-22'].lido; fs.writeFileSync(path.join(e, LV.PASTA, '2026-08.json'), JSON.stringify(j)); }
      c = await LV.conferir(base()); assert.deepStrictEqual([c.refazer, c.na_fila], [[], 1], '7 falhas: descansa, mas não some da fila'); c = await LV.conferir(ctx(e, '2026-10-21')); assert.deepStrictEqual(c.refazer.includes('2026-08-22'), false);
      { const j = LV.lerMes(e, '2026-08'); j.dias['2026-08-22'].tentado = '2026-10-10T06:00:00Z'; fs.writeFileSync(path.join(e, LV.PASTA, '2026-08.json'), JSON.stringify(j)); } c = await LV.conferir(base()); assert.deepStrictEqual(c.refazer, ['2026-08-22'], 'uma semana depois tenta de novo');
      let rodou = 0; t = await LV.madrugada(Object.assign(base(), { ocupado: () => true, refazerDia: async () => { rodou++; } })); assert.ok(/^PULADO: backfill em curso/.test(t) && rodou === 0, t);
      /* o extrato que não deu pra ler: a etapa acusa, e nada é dado como conferido */
      await rodada(e, '2026-10-05', ['111']); conta.quebra = 'r-2026-10-09.csv'; const f = pasta(); fs.cpSync(path.join(e, LV.PASTA), path.join(f, LV.PASTA), { recursive: true });
      await assert.rejects(LV.madrugada(Object.assign(ctx(f, '2026-10-20'), { refazerDia: async () => { rodou++; } })), /não pôde ser lido/); assert.strictEqual(rodou, 0); }
    /* o disco recusou: a rodada do histórico não cai, e diz */
    { const e = pasta(); fs.writeFileSync(path.join(e, LV.PASTA), 'x'); conta = { de: '2026-10-05', ate: '2026-10-19', lanc: [credito] }; r = await rodada(e, '2026-10-05', ['111']); assert.ok(r.l[0] === 10.99 && r.estado.erro_livro); }

    /* ═══ E ═══ a madrugada das três tem a etapa, com a pasta e o backfill de um dia da empresa */
    process.env.ADMIN_KEY = 'adm-fx'; const st = global.setTimeout, log = console.log; global.setTimeout = (fn) => st(fn, 0); console.log = () => {};
    try { for (const emp of ['girassol', 'good', 'amb']) { const e = pasta(), v = 'MP_ACCESS_TOKEN_' + emp.toUpperCase(), feitos = []; process.env[v] = 't'; const hoje = new Date(Date.now()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
      lidos(e, hoje); const alvo = mais(hoje, -30); { const m = alvo.slice(0, 7), j = LV.lerMes(e, m); delete j.dias[alvo]; fs.writeFileSync(path.join(e, LV.PASTA, m + '.json'), JSON.stringify(j)); }
      const n = require('../lib/checkout/noturna-empresa').criarNoturna({ empresa: emp, prefixo: '/x-' + emp, cacheDir: e, backfillDia: async (x) => { feitos.push(x); return { ok: true, desfecho: 'ok' }; }, mlBillingSync: async () => ({ ok: true }), backfillVendas: async () => ({ ok: true }), backfillEstado: () => ({ rodando: false }), mlSyncFees: async () => ({}), varrerCancelados: async () => ({}),
        VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false, json: (res, a, b) => { res.b = b; } });
      await n.rotinaNoturna('teste'); const res = {}; await n.rotas({ method: 'GET', headers: {} }, res, new URL('http://h/x-' + emp + '/noturna-status?k=adm-fx'));
      const et = (res.b.etapas || []).find((q) => /repasse do Flex/.test(q.nome)); assert.ok(et && et.estado === 'ok', emp + ': ' + JSON.stringify(et)); assert.deepStrictEqual(feitos, [alvo], emp); delete process.env[v]; } }
    finally { global.setTimeout = st; console.log = log; }
  } finally { console.error = errO; }
  console.log('ok — o repasse do Flex guarda motoboy, repasse, estorno e líquido; o que ainda pode mudar é conferido toda noite, e só o dia em que o dinheiro mudou é refeito');
  for (const x of dirs) fs.rmSync(x, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
