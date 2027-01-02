'use strict';
/* scripts/teste-shopee-devolvida-fora-da-conta.js — A VENDA DEVOLVIDA NA SHOPEE SAI DO DASHBOARD NO DIA DA VENDA (31/12/2026). O dono: "Dashboard faz sair no dia então" e, do DRE, o desconto é no mês da NF de
   devolução. O que sai e o que volta está em teste-shopee-vendas-desfeitas; aqui, quem LÊ, com o código de produção (vendas inventadas), nas três empresas:
     A  as marcas: o backfill não a traz de volta, o Hoje e os finalizados a tratam como fora, com o nome certo; e dá pra desfazer;
     B  o resumo da Shopee: o que a venda custou entra UMA vez, no dia da venda; os débitos dela na carteira deixam de contar; pro DRE, a carteira como ela é;
     C  o histórico: fora de todos os números do dashboard; dentro, e dita, quando o DRE pede; a busca acha e diz que foi devolvida;
     D  o DRE: o número dele não muda, e a diferença pro dashboard é dita;
     E  a tela: a etiqueta, a soma da busca e o aviso das despesas. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'devf-')); process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} });
process.env.ADMIN_KEY = 'chave-teste';
let banco = []; const pedidosDoBanco = [];
const daEmpresa = (u) => { const q = new URL(u).searchParams.get('empresa'); assert.ok(q, 'sem o filtro da empresa: ' + u); return q.startsWith('in.(') ? q.slice(4, -1).split(',') : [q.replace(/^eq\./, '')]; };
const fetchFalso = async (u) => { pedidosDoBanco.push(String(u)); const s = new URL(u).searchParams, emp = daEmpresa(u), o = Number(s.get('offset')) || 0, or = s.get('or'), nums = s.get('numero_pedido');
  let l = banco.filter((x) => emp.includes(x.empresa)); if (or) { const t = /eq\."([^"]+)"|ilike\."\*([^"]+)\*"/.exec(or), v = t[1] || t[2]; l = l.filter((x) => [x.numero_pedido, x.numero_loja, x.sku].some((y) => (t[1] ? y === v : String(y).includes(v)))); } if (nums) l = l.filter((x) => nums.slice(4, -1).split(',').includes(x.numero_pedido));
  const pag = l.slice(o, o + 1000).map((x) => (/empresa/.test(s.get('select') || '') ? x : Object.assign({}, x, { empresa: undefined }))); return { ok: true, status: 200, json: async () => pag, text: async () => JSON.stringify(pag) }; };
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: fetchFalso };
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, writeJson = (f, v) => fs.writeFileSync(f, JSON.stringify(v));
const V = require('../lib/shopee-vendas-desfeitas'), { rotasHistorico } = require('../lib/checkout/historico');
const seg = (d, h) => Date.parse(d + 'T' + (h || '12:00') + ':00-03:00') / 1000, ler = (a) => fs.readFileSync(path.join(__dirname, '..', a), 'utf8');

for (const emp of ['amb', 'girassol', 'good']) {
  /* ═══ A ═══ */
  const pasta = fs.mkdtempSync(path.join(dir, emp + '-')), F = path.join(pasta, 'conf.json'), DIA = path.join(pasta, '_vendas_dia.json'), TOMBO = path.join(pasta, '_cancelados_shopee.json'), cache = { 'a|b': { ts: 1 } }; let escreveu = 0;
  const canc = require('../lib/checkout/cancelados-empresa').criarCanceladosDaEmpresa(emp, { deps: () => ({ CACHE_DIR: pasta, CONFERIDOS_FILE: F, readJson, writeJson: (f, v) => { escreveu++; writeJson(f, v); }, path, histCache: cache, fetch: fetchFalso, supaCfg: () => ({}) }) }), D = canc.desfeitas;
  writeJson(DIA, { 1: { numero: 10, numero_loja: 'SN1', situacao: 'Atendido' }, 2: { numero: 11, numero_loja: 'SN2', situacao: 'Atendido' } }); writeJson(F, { 1: { numero: 10, numero_loja: ' SN1 ' }, 3: { numero: 12, numero_loja: 'SN3' } }); writeJson(TOMBO, { OUTRA: 'x' });
  D.marcar(['SN1', 'SN3'], 'Devolvida na Shopee');
  const d1 = readJson(DIA), f1 = readJson(F); assert.deepStrictEqual(Object.keys(readJson(TOMBO)).sort(), ['OUTRA', 'SN1', 'SN3']);
  assert.deepStrictEqual([d1[1].cancelado_mkt, d1[1].situacao, d1[2]], [1, 'Devolvida na Shopee', { numero: 11, numero_loja: 'SN2', situacao: 'Atendido' }]);
  assert.deepStrictEqual([f1[1].cancelado, f1[1].situacao_mkt, f1[3].cancelado], [1, 'Devolvida na Shopee', 1]);
  assert.strictEqual(require('../lib/checkout/cancelados-empresa').cancelouNoMarketplace(new Set(Object.keys(readJson(TOMBO))), 'SN1', 'shopee'), true, 'é a marca que o backfill e o resgate leem');
  escreveu = 0; D.marcar(['SN1', 'SN3'], 'Devolvida na Shopee'); assert.strictEqual(escreveu, 0, 'já marcada: não grava de novo');
  D.desmarcar(['SN1', 'SN3', 'SN9']); const d2 = readJson(DIA), f2 = readJson(F); assert.deepStrictEqual([Object.keys(readJson(TOMBO)), d2[1].cancelado_mkt, f2[1].cancelado, f2[1].situacao_mkt, f2[3].cancelado], [['OUTRA'], 0, 0, undefined, 0]);
  escreveu = 0; D.desmarcar(['SN1']); assert.strictEqual(escreveu, 0);
  const t0 = Date.now(); D.limparCache(); assert.deepStrictEqual([Object.keys(cache), cache.__custoMexeuEm >= t0], [[], true], 'o agregado guardado sai, e o que está sendo montado agora não é guardado');
  /* o writeJson de produção não lança: devolve false. Sem a marca, a venda não pode sair do histórico, nem voltar com ela (Codex #2676) */
  const com = (w, r) => require('../lib/checkout/cancelados-empresa').criarCanceladosDaEmpresa(emp, { deps: () => ({ CACHE_DIR: pasta, CONFERIDOS_FILE: F, readJson: r || readJson, writeJson: w, path, fetch: fetchFalso, supaCfg: () => ({}) }) }).desfeitas;
  for (const w of [() => false, () => { throw new Error('não gravei'); }]) { assert.throws(() => com(w).marcar(['SN7'], 'x'), /não gravei/); assert.throws(() => com(w).desmarcar(['OUTRA']), /não gravei/); assert.throws(() => com((f, v) => (/conf/.test(f) ? w() : writeJson(f, v))).marcar(['SN3'], 'x' + Math.random()), /não gravei/); }
  fs.writeFileSync(TOMBO, '{'); assert.throws(() => com(writeJson).marcar(['SN7'], 'x'), /não li _cancelados_shopee/, 'arquivo que não se lê não é arquivo vazio: gravar por cima perderia as outras marcas'); assert.strictEqual(fs.readFileSync(TOMBO, 'utf8'), '{');
}

/* ═══ B ═══ o resumo: uma venda de dezembro já paga e devolvida em janeiro, uma devolvida antes de pagar (Entrega Direta), uma cancelada de novembro, e um estorno de venda que continua na conta */
const pS = fs.mkdtempSync(path.join(dir, 'res-'));
const ficha = (dia, recebido, mais) => Object.assign({ dia, situacao: 'COMPLETED', fora: '~devolvida', saiu: 100, repasse: { produtos: 0, tarifa: 0, frete: 0, ads: 0, recebido, devolvido: 90, sobra: 0 }, numeros: {} }, mais);
writeJson(V.arquivo(pS), { regra: V.REGRA, inteira: true, vendas: { '261201JAPAGAX': ficha('2026-12-01', -12.5), '261202ANTESDE': ficha('2026-12-02', 0, { motoboy: 9, saiu: 60 }), '261130CANCELA': ficha('2026-11-30', -3, { situacao: 'CANCELLED', fora: '~cancelada', saiu: 40 }), '261203PARCIAL': ficha('2026-12-03', 30, { fora: undefined, repasse: { produtos: 50, devolvido: 40, recebido: 30 } }), '261204VOLTOUX': { dia: '2026-12-04', fora: '~devolvida', voltou: true } } });
writeJson(path.join(pS, '_shopee_devolucoes.json'), { ok_em: '2027-01-20T12:00:00Z', atualizado: 'x', devolucoes: { R1: { return_sn: 'R1', order_sn: '261201JAPAGAX', status: 'ACCEPTED', refund_amount: 90, criado_em: seg('2026-12-20'), itens: [{ sku: 'K1', qtd: 1, devolvido: 90 }] }, R1b: { return_sn: 'R1b', order_sn: '261201JAPAGAX', status: 'ACCEPTED', refund_amount: 5, criado_em: seg('2026-12-21'), itens: [] },
  R3: { return_sn: 'R3', order_sn: '261203PARCIAL', status: 'ACCEPTED', refund_amount: 40, criado_em: seg('2026-12-20'), itens: [{ sku: 'K3', qtd: 1, devolvido: 40 }] } } });
const tx = (tipo, valor, dia, mais) => Object.assign({ tipo, valor, quando: seg(dia) }, mais);
writeJson(path.join(pS, '_shopee_carteira.json'), { ok_desde: '2026-01-01T03:00:00Z', ok_ate: '2027-01-20T12:00:00Z', atualizado: 'x', transacoes: { a: tx('ESCROW_VERIFIED_ADD', 70, '2026-12-10', { order_sn: '261201JAPAGAX' }), b: tx('ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', -82.5, '2026-12-22', { refund_sn: 'R1' }), c: tx('ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', -40, '2026-12-22', { order_sn: '261203PARCIAL', refund_sn: 'R3' }),
  d: tx('ESCROW_VERIFIED_MINUS', -3, '2026-12-02', { order_sn: '261130CANCELA' }), e: tx('SPM_DEDUCT', -300, '2026-12-05'), f: tx('ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED', -7, '2026-12-06', { order_sn: '261130CANCELA' }), g: tx('WITHDRAWAL_CREATED', -500, '2026-12-07') } });
async function resumo(q) {
  const S = require('../lib/checkout/shopee-empresa').criarShopeeDaEmpresa({ base: { json: (res, st, c) => { res.st = st; res.c = c; }, ehAdmin: () => false, CONFERIDOS_FILE: path.join(pS, 'c.json'), CACHE_DIR: pS, readJson, writeJson: () => {} }, prefixo: '/x', shopee: () => ({ url: 'http://nada', key: 'k', loja: 'good' }), fetch: async () => { throw new Error('foi à rede'); } });
  const res = {}; await S.rotasShopee({ validarSessao: () => null })({ method: 'GET', headers: { 'x-admin-key': 'chave-teste' } }, res, new URL('http://x/x/shopee/resumo?' + q)); assert.strictEqual(res.st, 200); return JSON.parse(JSON.stringify(res.c));
}
(async () => {
  { const r = await resumo('de=2026-12-01&ate=2026-12-31'), c = r.carteira;
    assert.deepStrictEqual([c.custo_por_tipo, c.sai_do_bolso], [{ ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED: 40, SPM_DEDUCT: 300, VENDA_DEVOLVIDA: 21.5 }, 361.5], 'das que saíram, só o que custaram (12,50 de frete e 9,00 de motoboy); o estorno da parcial continua');
    assert.deepStrictEqual(r.vendas_devolvidas, { quantidade: 2, valor: 160, custo: 21.5, compensou: 0, debitos_que_nao_contam: 3 }); assert.strictEqual(r.no_dashboard, undefined);
    assert.deepStrictEqual([r.devolucoes.custo_real_na_carteira, r.devolucoes.por_sku.map((s) => [s.sku, s.custo_real]), r.devolucoes.debito_sem_devolucao.valor], [52.5, [['K3', 40], ['K1', 12.5]], 0], 'o custo real da que saiu é o prejuízo dela, uma vez só nas duas devoluções; e o débito dela não aparece como "de ninguém"');
    const nov = await resumo('de=2026-11-01&ate=2026-11-30'); assert.deepStrictEqual([nov.carteira.sai_do_bolso, nov.vendas_devolvidas], [3, { quantidade: 1, valor: 40, custo: 3, compensou: 0, debitos_que_nao_contam: 0 }], 'no mês da VENDA, mesmo com o débito no mês seguinte');
    const dre = await resumo('de=2026-12-01&ate=2026-12-31&devolvidas=dentro'); assert.deepStrictEqual([dre.carteira.custo_por_tipo, dre.carteira.sai_do_bolso, dre.no_dashboard, dre.vendas_devolvidas], [{ ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED: 129.5, ESCROW_VERIFIED_MINUS: 3, SPM_DEDUCT: 300 }, 432.5, 361.5, undefined], 'pro DRE, a carteira como ela é');
    assert.deepStrictEqual([dre.devolucoes.custo_real_na_carteira, dre.devolucoes.debito_sem_devolucao.valor], [122.5, 7]); }

  /* ═══ C ═══ */
  const L = (o) => Object.assign({ canal: 'shopee', data_venda: '2026-12-10', sku: 'A', descricao: 'a', quantidade: 1, uf: 'SP', valor_produto: 100, valor_nota: 100, custo: 40, comissao: 20, frete_vendedor: 0, imposto: 10, margem: 30, comissao_fonte: 'real', frete_fonte: 'real' }, o);
  for (const emp of ['amb', 'girassol', 'good']) {
    const pasta = fs.mkdtempSync(path.join(dir, 'h-' + emp + '-')), histCache = {}; writeJson(path.join(pasta, '_custos.json'), {}); writeJson(path.join(pasta, '_config-fiscal.json'), { aliquotas: { '2026-12': 10 } });
    const h = rotasHistorico({ empresa: emp, modulo: 'teste', validarSessao: () => null, supaCfg: () => ({ url: 'http://supa.test', key: 'k' }), CACHE_DIR: pasta, CONFERIDOS_FILE: path.join(pasta, 'conf.json'), readJson, writeJson: () => {}, ehAdmin: () => true, blingGet: async () => ({}), nfDoPedido: async () => null, detalhePedido: async () => null, sleep: async () => {}, PAUSA_MS: 0,
      json: (res, st, b) => { res.body = b; res.st = st; }, histCache, DEFAULT_ALIQ_BK: {}, aoPublicarSkusSemCusto: () => {} });
    const pede = async (rota, q) => { const r = {}, url = '/teste/' + rota + '?k=chave-teste&' + q; await h({ method: 'GET', headers: {}, url }, r, new URL('http://x' + url)); assert.ok(r.body && r.body.ok, rota + ': ' + JSON.stringify(r.body).slice(0, 200)); return JSON.parse(JSON.stringify(r.body)); };
    banco = [L({ empresa: emp, numero_pedido: '1', numero_loja: 'N1' }), L({ empresa: emp + '~devolvida', numero_pedido: '2', numero_loja: 'N2', valor_nota: 200, valor_produto: 200, custo: 80, comissao: 30, imposto: 20, margem: 70 }), L({ empresa: emp + '~devolvida', numero_pedido: '2', numero_loja: 'N2', sku: 'B', margem: null, custo: null }), L({ empresa: emp + '~cancelada', numero_pedido: '3', numero_loja: 'N3' }), L({ empresa: 'outra', numero_pedido: '4', numero_loja: 'N4' })];
    const q = 'de=2026-12-01&ate=2026-12-31&so_leitura=1', a = await pede('historico-longo', q); assert.deepStrictEqual([a.totais.faturamento, a.totais.pedidos, a.totais.margem, a.canais.shopee.pedidos, a.devolvidas_dentro], [100, 1, 30, 1, undefined], emp + ': fora do dashboard');
    const b = await pede('historico-longo', q + '&devolvidas=dentro'); assert.deepStrictEqual([b.totais.faturamento, b.totais.pedidos, b.totais.margem, b.devolvidas_dentro], [400, 2, 100, { pedidos: 1, faturamento: 300, margem: 70 }], emp + ': o DRE continua com a devolvida, e sabe quanto é dela; a cancelada não entra em nenhum dos dois');
    assert.strictEqual((await pede('historico-longo', q)).totais.faturamento, 100, 'a resposta do DRE não fica guardada no lugar da do dashboard'); assert.strictEqual((await pede('historico-longo', q + '&devolvidas=dentro')).cache, true);
    assert.deepStrictEqual((await pede('historico-linhas', 'de=2026-12-01&ate=2026-12-31')).pedidos.map((p) => p.numero), ['1'], 'nem na lista de vendas');
    const acha = async (t) => (await pede('buscar-lucro', 'q=' + t)).pedidos.map((p) => [p.numero, p.cancelado, p.situacao_mkt]); assert.deepStrictEqual([await acha('N1'), await acha('N2'), await acha('N3'), await acha('N4')], [[['1', undefined, undefined]], [['2', 1, 'Devolvida na Shopee']], [['3', 1, 'Cancelado na Shopee']], []], 'a busca acha a que saiu e diz o que houve');
    /* 01/01/2027: as do TikTok, pela mesma porta; a indenizada segue no DRE, como a devolvida */
    banco = [['5', '', 'N5'], ['6', '~devolvida', 'N6'], ['7', '~cancelada', 'N7'], ['8', '~indenizada', 'N8']].map(([n, r, nl]) => L({ canal: 'tiktok', empresa: emp + r, numero_pedido: n, numero_loja: nl })); for (const k of Object.keys(histCache)) delete histCache[k];
    const d = await pede('historico-longo', q + '&devolvidas=dentro'); assert.deepStrictEqual([(await pede('historico-longo', q)).totais.pedidos, d.totais.pedidos, d.devolvidas_dentro], [1, 3, { pedidos: 2, faturamento: 200, margem: 60 }]);
    /* a tarifa do extrato muda a margem do total: a parte das que saíram muda junto (Codex #2687) */
    const TK = path.join(pasta, 'tk'); fs.mkdirSync(TK); const antesTk = process.env.TIKTOK_CACHE_DIR; process.env.TIKTOK_CACHE_DIR = TK; writeJson(path.join(TK, '_tiktok_financeiro_' + emp + '.json'), { pedidos: { N6: { order_id: 'N6', tarifa: 23, frete_liquido: 0 }, N5: { order_id: 'N5', tarifa: 25, frete_liquido: 0 } } }); for (const k of Object.keys(histCache)) delete histCache[k];
    const so = (await pede('historico-longo', q)).totais.margem, t = await pede('historico-longo', q + '&devolvidas=dentro'); assert.deepStrictEqual([so, t.totais.margem, t.devolvidas_dentro.margem], [25, 82, 57], emp + ': o que o DRE tira pra chegar no dashboard é exatamente a margem delas'); if (antesTk === undefined) delete process.env.TIKTOK_CACHE_DIR; else process.env.TIKTOK_CACHE_DIR = antesTk;
    assert.deepStrictEqual([await acha('N6'), await acha('N7'), await acha('N8')].map((l) => l[0][2]), ['Devolvida no TikTok', 'Cancelado no TikTok', 'Indenizada pelo TikTok']);
  }

  { /* o custo e o imposto corrigidos depois alcançam a devolvida, que o DRE ainda lê; a cancelada, não */
    const pasta = fs.mkdtempSync(path.join(dir, 'custo-')); writeJson(path.join(pasta, '_custos.json'), { A: { custo: 55 } }); writeJson(path.join(pasta, '_config-fiscal.json'), { aliquotas: { '2026-12': 12 } }); global.fetch = fetchFalso; pedidosDoBanco.length = 0; const SB = require('../lib/supabase'), antes = process.env; process.env = Object.assign({}, antes, Object.fromEntries(['URL', 'KEY'].map((x) => ['SUPABASE_' + x + '_VENDAS_AMB', x === 'URL' ? 'http://supa.test' : 'k']))); assert.ok(SB.cfg('amb').url);
    const ctx = { CACHE_DIR: pasta, readJson, path, supaCfg: () => ({ url: 'http://supa.test', key: 'k' }), custoVigenteEm: () => null, histCache: {} }; const dos = (re) => pedidosDoBanco.filter((u) => re.test(u)).map((u) => new URL(u).searchParams.get('empresa'));
    banco = [];   /* só o que se pede: nada pra gravar */ await require('../lib/vendas-ops').reaplicarCusto(ctx, '2026-12-01', '2026-12-31', 'amb'); await require('../lib/imposto-cancelados').reaplicarImposto(ctx, ['2026-12'], 'amb'); process.env = antes;
    assert.deepStrictEqual([dos(/select=id,sku,quantidade,custo/), dos(/select=id,numero_pedido,data_venda,uf,valor_nota,imposto/)], [['in.(amb,amb~devolvida,amb~indenizada)'], ['in.(amb,amb~devolvida,amb~indenizada)']]); }

  /* ═══ D ═══ */
  { const DM = require('../lib/dre-mes'), vendas = (x) => ({ status: 200, corpo: Object.assign({ ok: true, truncado: false, canais: {}, aliquotas_usadas: { '2026-11': { valor: 10, fonte: 'config' } }, totais: { faturamento: 400, imposto: 40, custo: 160, comissao: 70, frete: 0, margem: 130, pedidos: 2, fora_da_conta: { faturamento: 0, imposto: 0, custo: 0, frete: 0, pedidos: 0 }, financeiro: { completo: true } } }, x) });
    const shopee = (sai, no) => ({ status: 200, corpo: Object.assign({ ok: true, carteira_cobre: { de: '2026-01-01', ate: '2026-12-22' }, ads: {}, carteira: { sai_do_bolso: sai, custo_por_tipo: { ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED: sai } } }, no == null ? {} : { no_dashboard: no }) });
    const monta = (x) => DM.montar(Object.assign({ mes: '2026-11', hoje: '2026-12-23', regime: { ok: true, regime: 'simples' }, guias: { ok: true, pagas: [], previstas: 0 }, ml: { status: 200, corpo: { ok: true, categorias: {}, periodos_ok: { '2026-11-01': '2026-12-22T07:00:00Z', '2026-12-01': '2026-12-22T07:00:00Z' } } } }, x));
    const antes = monta({ vendas: vendas(), shopee: shopee(80) }), r = monta({ vendas: vendas({ devolvidas_dentro: { pedidos: 1, faturamento: 300, margem: 70 } }), shopee: shopee(80, 12.5) });
    assert.deepStrictEqual([antes.margem_contribuicao, antes.margem_dashboard, r.margem_contribuicao, r.linhas], [5000, 5000, 5000, antes.linhas], 'o DRE não muda');
    assert.strictEqual(r.margem_dashboard, 13000 - 7000 - 1250, 'a do dashboard: sem a margem da devolvida e só com o que ela custou');
    assert.deepStrictEqual(r.informativo.filter((i) => i.id === 'shopee_devolvidas').map((i) => [i.nome, i.centavos]), [['1 venda(s) devolvida(s) na Shopee ou no TikTok, ainda na receita', 30000]]); assert.ok(!monta({ vendas: vendas({ devolvidas_dentro: { pedidos: 0, faturamento: 0, margem: 0 } }), shopee: shopee(80, 80) }).informativo.some((i) => i.id === 'shopee_devolvidas'));
    const semCarteira = monta({ vendas: vendas({ devolvidas_dentro: { pedidos: 1, faturamento: 300, margem: 70 } }), shopee: { status: 500, corpo: { erro: 'x' } } }); assert.strictEqual(semCarteira.margem_dashboard, null);
    /* 01/01/2027: o que as devoluções do TikTok custaram também sai do lucro do dashboard, e aqui é dito */
    const comTk = (tiktok) => { const m = monta({ vendas: vendas(), shopee: shopee(80), tiktok }); return [m.margem_contribuicao, m.margem_dashboard, m.informativo.filter((i) => i.id === 'tiktok_devolucoes').map((i) => i.centavos)]; };
    assert.deepStrictEqual([comTk({ status: 200, corpo: { ok: true, custo_total: 7.5 } }), comTk({ status: 200, corpo: { ok: true, custo_total: 0 } }), comTk({ status: 200, corpo: { ok: false, sem_canal: true, custo_total: null } }), comTk({ status: 200, corpo: { ok: false, indisponivel: 'x', custo_total: null } }), comTk({ status: 500, corpo: null })],
      [[5000, 4250, [750]], [5000, 5000, []], [5000, 5000, []], [5000, null, []], [5000, null, []]], 'o que não veio não é zero'); }

  /* ═══ E ═══ */
  const HTML = require('./_tela-empresa').lerTela('lib/checkout/painel/dashboard.html'), corta = (de, ate) => { const i = HTML.indexOf(de), j = HTML.indexOf(ate, i); assert.ok(i >= 0 && j > i, de); return HTML.slice(i, j); };
  { const f = new Function(corta('function rotuloFora(h){', '\nfunction prepararVendas(') + '\nreturn rotuloFora;')(); assert.deepStrictEqual([f({ situacao_mkt: 'Devolvida na Shopee' }), f({ _sit: 'Devolvida na Shopee' }), f({ situacao_mkt: 'Cancelado na Shopee' }), f({ _sit: 'Cancelado' }), f({}), f(null), f({ situacao_mkt: 'Indenizada pelo TikTok' }), f({ _sit: 'Devolvida no TikTok' })], ['DEVOLVIDA', 'DEVOLVIDA', 'CANCELADA', 'CANCELADA', 'CANCELADA', 'CANCELADA', 'INDENIZADA', 'DEVOLVIDA']);
    assert.ok(!/>CANCELADA<\/span>/.test(corta('function _bqRender(', '\nfunction abrirPLHist(')), 'a busca usa a etiqueta certa'); }
  { const partes = new Function(corta('const ROT_DESP_SHP =', '\nfunction deOndeVemTaxa(') + '\nreturn partesSHP;')(); assert.deepStrictEqual(partes({ ADJUSTMENT_FOR_RR_AFTER_ESCROW_VERIFIED: 40, SPM_DEDUCT: 300, VENDA_DEVOLVIDA: 21.5 }, 361.5), [['recarga de Ads', 300], ['devoluções', 61.5]], 'no balão das taxas, é devolução'); }
  { const R = require('../lib/checkout/render-despesas-shopee').desenharDespesasShopee, BRL = (v) => 'R$ ' + Number(v).toFixed(2), tela = (d) => { const el = {}; R(d, { el, MOD: '/x', BRL, dBR: String, N: String, MOTIVO_SHP: {}, NOME_TIPO_SHP: { VENDA_DEVOLVIDA: 'Vendas devolvidas' } }); return el.innerHTML; };
    const com = tela(await resumo('de=2026-12-01&ate=2026-12-31')), sem = tela(await resumo('de=2026-10-01&ate=2026-10-31'));
    assert.ok(/<b>2<\/b> venda\(s\) deste período devolvida\(s\) ou cancelada\(s\) na Shopee, no valor de <b>R\$ 160\.00<\/b>, não contam no faturamento nem no lucro\. O que elas custaram à loja, <b class="bad">R\$ 21\.50<\/b>, está acima/.test(com), com.slice(0, 4000)); assert.ok(/Vendas devolvidas<\/div>/.test(com) && /só o que a loja perdeu nela/.test(com)); assert.ok(!/não contam no faturamento/.test(sem));
    assert.ok(/quando teve\. Já descontados R\$ 7\.00 que a Shopee pagou de compensação\./.test(tela({ carteira: {}, vendas_devolvidas: { quantidade: 1, valor: 10, custo: 2, compensou: 7 } }))); assert.ok(!/compensação/.test(com));
    assert.ok(/A Shopee não cobrou nada da loja por elas/.test(tela({ carteira: {}, vendas_devolvidas: { quantidade: 1, valor: 10, custo: 0 } }))); assert.ok(/A Shopee ainda pagou <b class="ok">R\$ 4\.00<\/b> por elas/.test(tela({ carteira: {}, vendas_devolvidas: { quantidade: 1, valor: 10, custo: -4 } }))); assert.ok(/VENDA_DEVOLVIDA: '/.test(HTML), 'o quadro tem nome de gente'); }

  /* ligada: a rotina de cada empresa usa as marcas dela e o motoboy da configuração dela */
  const not = ler('lib/checkout/noturna-empresa.js'); assert.ok(/marcas: \{ marcar: \(\.\.\.a\) => P\.cancelados\.desfeitas\.marcar\(\.\.\.a\), desmarcar: \(\.\.\.a\) => P\.cancelados\.desfeitas\.desmarcar\(\.\.\.a\), limparCache: \(\) => P\.cancelados\.desfeitas\.limparCache\(\) \}/.test(not));
  assert.ok(/coletarAno: \(\) => require\('\.\.\/shopee-devolucoes'\)\.coletarAno\(\{ readJson: P\.readJson, writeJson: P\.writeJson, ARQ_DEV: \(\) => path\.join\(P\.CACHE_DIR, '_shopee_devolucoes\.json'\), ARQ_CAR: \(\) => path\.join\(P\.CACHE_DIR, '_shopee_carteira\.json'\) \}, pedirAoSync\)/.test(not)); for (const n of ['_shopee_devolucoes.json', '_shopee_carteira.json']) assert.ok(ler('lib/checkout/shopee-empresa.js').includes("path.join(CACHE_DIR, '" + n + "')"), 'os mesmos arquivos da coleta de cada noite');
  const mb = new Function('P', 'path', 'return ' + /motoboy: (\(\) => \{.*?return [^}]*9; \})/.exec(not)[1]); const comCfg = (c) => mb({ CACHE_DIR: '/c', readJson: (f) => { assert.strictEqual(f, '/c/_config-fiscal.json'); return c; } }, path)(); assert.deepStrictEqual([comCfg({ flex: { shopee: 11, geral: 7 } }), comCfg({ flex: { geral: 7 } }), comCfg({}), comCfg(null), comCfg({ flex: { shopee: 0 } })], [11, 7, 9, 9, 0]);
  console.log('✓ teste-shopee-devolvida-fora-da-conta: a venda devolvida na Shopee sai do faturamento e do lucro no dia da venda, o que ela custou entra uma vez, a busca a acha e o DRE não muda');
})().catch((e) => { console.error(e); process.exit(1); });
