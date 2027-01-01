'use strict';
require('./_relogio-parado').em('2026-12-31T12:00:00-03:00');
/* 01/01/2027 — a venda que o extrato do TikTok ainda não trouxe (uns 10 dias) ficava FORA do lucro no Mês e no Ano, porque ninguém sabia o frete dela. O caso, na AMBTotal: 3 das 17 vendas de dezembro. Agora entra com o
   frete previsto em zero, marcado "estimado" (a loja não pagou frete em 145 de 153 vendas liquidadas), até o extrato chegar. Roda o motor do backfill, o completar da madrugada e a rota do período longo de PRODUÇÃO. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const TK = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-')); process.env.TIKTOK_CACHE_DIR = TK; process.env.GIRABKP_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gir-')); process.env.ADMIN_KEY = 'chave-teste';
let doBanco = []; require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: async (u) => { const r = /vendas_historico\?/.test(String(u)) ? doBanco : []; doBanco = []; return { ok: true, status: 200, json: async () => r, text: async () => JSON.stringify(r) }; } };
const { completarTarifas, esperaExtrato } = require('../lib/tiktok-completar'), ler = (f, p) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return p; } };
const extrato = (emp, pedidos) => fs.writeFileSync(path.join(TK, '_tiktok_financeiro_' + emp + '.json'), JSON.stringify({ pedidos }));

(async () => {
  const log = console.log; console.log = () => {};
  /* até quando é espera: 45 dias */
  assert.deepStrictEqual(['2026-12-31', '2026-12-06', '2026-11-16', '2026-11-15', '', null, 'x'].map((d) => esperaExtrato(d)), [true, true, true, false, false, false, false]);

  /* ═══ o completar da madrugada ═══ */
  let id = 1; const L = (loja, o) => Object.assign({ id: id++, numero_pedido: 'B' + loja, numero_loja: loja, canal: 'tiktok', data_venda: '2026-12-24', valor_nota: 100, valor_produto: 100, custo: 40, comissao: 12, frete_vendedor: null, imposto: 10, margem: null, comissao_fonte: 'real', frete_fonte: 'ausente' }, o);
  const banco = (hist, op) => { const b = { hist, patches: 0 }; b.req = async (e, m, c, corpo) => { const q = Object.fromEntries(c.split('?')[1].split('&').map((p) => [p.slice(0, p.indexOf('=')), decodeURIComponent(p.slice(p.indexOf('=') + 1))]));
    if (m === 'PATCH') { b.patches++; if (op && op.falha) return { ok: false, status: 503 }; if (op && op.antes) op.antes(b); const l = b.hist.filter((x) => 'eq.' + x.id === q.id && (!q.frete_fonte || 'eq.' + x.frete_fonte === q.frete_fonte)); l.forEach((x) => Object.assign(x, corpo)); return { ok: true, body: JSON.stringify(l.map((x) => ({ id: x.id }))) }; }
    const r = b.hist.filter((l) => (!q.id || l.id > +q.id.slice(3)) && (!q.numero_loja || q.numero_loja.includes('"' + l.numero_loja + '"'))); return { ok: true, body: JSON.stringify(q.select === 'id' ? r.map((l) => ({ id: l.id })) : r) }; }; return b; };
  const roda = (b, fin, o) => completarTarifas({ empresa: 'amb', supaReq: b.req, lerFinanceiro: () => fin }, 120, o), F = { OUTRA: { tarifa: 15, frete_liquido: 0 } }, ver = (l) => [l.comissao, l.frete_vendedor, l.margem, l.comissao_fonte, l.frete_fonte];
  { const b = banco([L('V1'), L('V2', { comissao: 6 }), L('V2', { comissao: 6, valor_produto: 50, imposto: 5, custo: 20 })]), r = await roda(b, F);
    assert.deepStrictEqual(b.hist.map(ver), [[12, 0, 38, 'real', 'estimado'], [6, 0, 44, 'real', 'estimado'], [6, 0, 19, 'real', 'estimado']]); assert.deepStrictEqual([r.ok, r.com_o_frete_previsto, r.sem_financeiro_ainda, r.linhas_atualizadas, r.pedidos_corrigidos, r.falhas, r.tarifa_a_mais_reconhecida], [true, 2, 2, 3, 0, 0, 0]);
    b.patches = 0; const d = await roda(b, F); assert.deepStrictEqual([b.patches, d.com_o_frete_previsto, d.linhas_atualizadas], [0, 0, 0], 'de novo: nada a fazer');
    /* o extrato chegou: valem os de verdade */
    await roda(b, { V1: { tarifa: 20, frete_liquido: -3 }, V2: { tarifa: 12, frete_liquido: 0 } }); assert.deepStrictEqual(ver(b.hist[0]), [20, 3, 27, 'real', 'real']); assert.ok(b.hist.every((l) => l.frete_fonte === 'real')); }
  /* o que continua de fora: passou de 45 dias; o extrato trouxe a venda sem tarifa; já tem frete; já tem fonte */
  { const b = banco([L('VELHA', { data_venda: '2026-11-15' }), L('ZERO'), L('TEM', { frete_vendedor: 4, margem: 34 }), L('CERTA', { frete_vendedor: 0, frete_fonte: 'real', margem: 38 })]), antes = JSON.stringify(b.hist), r = await roda(b, { ZERO: { tarifa: 0, frete_liquido: 0 } }); assert.deepStrictEqual([JSON.stringify(b.hist) === antes, b.patches, r.com_o_frete_previsto, r.sem_financeiro_ainda], [true, 0, 0, 4]); }
  /* sem a comissão, o custo ou o imposto, o frete entra e a margem segue sem se saber */
  for (const o of [{ comissao: null, comissao_fonte: 'ausente' }, { comissao: 0, comissao_fonte: 'ausente' }, { custo: null }, { imposto: 0 }, { valor_produto: null }]) { const b = banco([L('V1', o)]); await roda(b, F); assert.deepStrictEqual([b.hist[0].frete_vendedor, b.hist[0].frete_fonte, b.hist[0].margem], [0, 'estimado', null], JSON.stringify(o)); }
  /* simular não grava; o banco recusou é falha; a linha que mudou no meio fica pra próxima */
  { const b = banco([L('V1')]), r = await roda(b, F, { simular: true }); assert.deepStrictEqual([b.patches, r.com_o_frete_previsto, r.linhas_atualizadas, b.hist[0].frete_fonte], [0, 1, 0, 'ausente']); }
  { const b = banco([L('V1')], { falha: true }), r = await roda(b, F); assert.deepStrictEqual([r.falhas, r.com_o_frete_previsto, r.linhas_atualizadas], [1, 0, 0]); }
  { const b = banco([L('V1')], { antes: (x) => Object.assign(x.hist[0], { frete_vendedor: 3, frete_fonte: 'real' }) }), r = await roda(b, F); assert.deepStrictEqual([r.falhas, r.com_o_frete_previsto, b.hist[0].frete_vendedor], [0, 0, 3], 'alguém pôs o de verdade antes'); }

  /* ═══ o backfill, nas três: já grava assim ═══ */
  const LJ = 205999111, pedidos = [['580000000000000001', '2026-12-24', 0], ['580000000000000002', '2026-12-24', 0], ['580000000000000003', '2026-11-10', 0], ['2000020000000004', '2026-12-24', 0, 'ml'], ['580000000000000005', '2026-12-24', 7], ['580000000000000006', '2026-12-24', 0]].map(([nl, dia, fre, c], i) => ({ id: i + 1, numero: 9001 + i, nl, dia, fre, lj: c ? LJ + 1 : LJ }));
  const blingGet = async (p) => { const ok = (data) => ({ ok: true, status: 200, data: { data } }); if (/modulos$/.test(p)) return ok([{ id: 98310, nome: 'Vendas' }]); if (/modulos\/98310$/.test(p)) return ok([{ id: 12, nome: 'Cancelado' }, { id: 9, nome: 'Atendido' }]);
    if (/^\/pedidos\/vendas\?/.test(p)) return ok(/pagina=1(&|$)/.test(p) ? pedidos.map((x) => ({ id: x.id, numero: x.numero, numeroLoja: x.nl, data: x.dia, situacao: { id: 9 }, loja: { id: x.lj } })) : []);
    const m = /^\/pedidos\/vendas\/(\d+)$/.exec(p), x = m && pedidos.find((y) => String(y.id) === m[1]); return ok(!x ? [] : { id: x.id, numero: x.numero, numeroPedidoLoja: x.nl, numeroLoja: x.nl, data: x.dia, situacao: { id: 9 }, loja: { id: x.lj }, itens: [{ codigo: 'A1', descricao: 'p', quantidade: 1, valor: 100 }], total: 100, taxas: { taxaComissao: 12, custoFrete: x.fre }, contato: { endereco: { uf: 'SP' } }, transporte: {} }); };
  const COMUM = { girassol: '../girassol-backup-offline/comum', good: '../good-checkout-offline/comum', amb: '../amb-checkout-offline/comum' };
  const gravar = async (emp) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-')), gravadas = []; fs.writeFileSync(path.join(dir, '_custos.json'), JSON.stringify({ A1: { custo: 20 } })); fs.writeFileSync(path.join(dir, '_config-fiscal.json'), JSON.stringify({ aliquotas: { '2026-11': 10, '2026-12': 10 }, taxas: {} }));
    const estado = { rodando: false, empresa: null, de: null, ate: null, pagina: 0, pedidos: 0, itens: 0, gravados: 0, erros: 0, fase: 'parado', msg: '' };
    const r = await require('../lib/checkout/backfill-rodar').backfillVendas('2026-11-10', '2026-12-24', emp, { estadoBackfill: estado, blingGet, readJson: ler, CACHE_DIR: dir, supaCount: async () => 9, supaReq: async (e, met, q, body) => { if (met === 'POST' && Array.isArray(body)) gravadas.push(...body.map((l) => Object.assign({}, l))); return { ok: true, status: 200, body: '[]' }; },
      DEFAULT_ALIQ_BK: { '2026-11': 10, '2026-12': 10 }, aliqReserva: 10, custoVigenteEm: () => null, mapasBilling: async () => ({ com: {}, fre: {} }), garantirTokenML: async () => null, escrowEmLote: async () => ({}), escrowDoPedido: async () => null, LOJA_MKT: { [LJ]: 'tiktok', [LJ + 1]: 'ml' }, magaluFreteSkuLer: () => ({}), creditosFlex: async () => ({}),
      magaluLinhas: async () => ({ linhas: [], pedidos: 0, na_magalu: 0, parcial: false, erro: null }), cacaMagaluRodando: () => false, canarioRodando: () => false, reparoAtivo: () => false, ehFlex: require(COMUM[emp]).ehFlex, garantirSitCancel: async () => ({ ids: [12] }) });
    assert.ok(r && r.ok !== false && r.desfecho !== 'abortado', emp + ': ' + JSON.stringify(r && { d: r.desfecho, m: r.msg })); return Object.fromEntries(gravadas.map((l) => [String(l.numero_loja).slice(-1), l])); };
  for (const emp of ['girassol', 'good', 'amb']) {
    extrato(emp, { '580000000000000002': { tarifa: 22, frete_liquido: -4 }, '580000000000000006': { tarifa: 0 } }); const g = await gravar(emp), v = (k) => [g[k].frete_vendedor, g[k].frete_fonte, g[k].margem];
    assert.deepStrictEqual(v(1), [0, 'estimado', 58], emp + ': esperando o extrato'); assert.deepStrictEqual(v(2), [4, 'real', 44], emp + ': já no extrato'); assert.deepStrictEqual(v(3), [null, 'ausente', null], emp + ': 51 dias sem extrato não é espera'); assert.deepStrictEqual(v(4), [null, 'ausente', null], emp + ': no Mercado Livre ninguém inventa frete'); assert.strictEqual(g[5].frete_vendedor, 7, emp + ': o que o Bling trouxe continua valendo'); assert.deepStrictEqual(v(6), [null, 'ausente', null], emp + ': o extrato trouxe a venda sem tarifa');
    fs.writeFileSync(path.join(TK, '_tiktok_financeiro_' + emp + '.json'), 'x'); assert.deepStrictEqual((await gravar(emp))[1].frete_fonte, 'ausente', emp + ': sem o arquivo do extrato não dá pra dizer que está esperando'); }

  /* ═══ na leitura: entra no lucro com a tarifa da regra (a do Bling é baixa) e conta como estimada ═══ */
  { let resp; const h = require('../good-checkout-offline/historico-good').rotasHistorico({ validarSessao: () => null, supaCfg: () => ({ url: 'https://supa.test', key: 'k' }), histCache: {}, CACHE_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'h-')), json: (r, st, o) => { resp = o; } });
    const le = async (l) => { doBanco = [Object.assign({ descricao: 'x', sku: 'A1', quantidade: 1, uf: 'SP' }, l)]; await h({ method: 'GET', headers: {} }, {}, new URL('http://x/good-checkout-offline/historico-longo?k=chave-teste&fresh=1&de=2026-12-01&ate=2026-12-30')); assert.ok(resp && resp.ok, JSON.stringify(resp).slice(0, 200)); return resp.totais; };
    const b = banco([L('V1')]), antes = await le(Object.assign({}, b.hist[0])); await roda(b, F); const d = await le(b.hist[0]); assert.deepStrictEqual([antes.margem, antes.fora_da_conta.pedidos], [0, 1]); assert.deepStrictEqual([d.margem, d.comissao, d.fora_da_conta.pedidos, d.financeiro.por_linha.estimado, d.tiktok_tarifa_estimada], [32, 18, 0, 1, 1], 'R$ 100: 6% + R$ 6 + 6% = R$ 18'); }

  /* a madrugada diz quantas entraram */
  { const s = fs.readFileSync(path.join(__dirname, '../lib/checkout/noturna-empresa.js'), 'utf8'), i = s.indexOf('const r = await completarTarifaTikTok(DIAS_TIKTOK);'), etapa = (r) => new Function('completarTarifaTikTok', 'DIAS_TIKTOK', 'return (async () => {' + s.slice(i, s.indexOf('      });', i)) + '})()')(async () => r), B = { ok: true, linhas_atualizadas: 3, pedidos_corrigidos: 0, tarifa_a_mais_reconhecida: 0, sem_financeiro_ainda: 4, falhas: 0 };
    assert.match(await etapa(Object.assign({ com_o_frete_previsto: 3 }, B)), /4 ainda sem extrato \(3 entraram no lucro com o frete previsto\)$/); assert.match(await etapa(B), /4 ainda sem extrato$/); }
  console.log = log; console.log('ok — a venda do TikTok que espera o extrato entra no lucro como estimada, até 45 dias, e o extrato troca pelos valores de verdade (nas três empresas)'); process.exit(0);
})().catch((e) => { process.stderr.write('FALHOU: ' + (e && e.stack) + '\n'); process.exit(1); });
