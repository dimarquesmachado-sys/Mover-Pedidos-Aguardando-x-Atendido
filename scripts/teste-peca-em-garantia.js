'use strict';
/* 27/12/2026 — a peça em garantia não repete a tarifa da venda original. O caso: um pedido de R$ 0,10 no Bling com o número de uma venda de milhares de reais, semanas antes, e a tarifa
   inteira nos dois. O dono: "Isso deve ter sido uma venda normal no marketplace, e depois 1 envio de 1 peça em garantia com valor simbólico".
   A: o histórico (a porta e a madrugada, com o banco de mentira) · B: quem poderia pôr a tarifa de volta · C: a tela ao vivo. Números inventados. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const V = require('../lib/checkout/vigia-vendas'), T = require('./_tela-empresa');
const log = console.log; console.log = (...a) => { if (!/^\[/.test(String(a[0]))) log(...a); };
let id = 1; const ML = '2000000000000001';
const L = (numero_pedido, numero_loja, canal, data_venda, o) => Object.assign({ id: id++, empresa: 'amb', numero_pedido, numero_loja, canal, data_venda, sku: 'A1', quantidade: 1, valor_produto: 100, valor_nota: 100, custo: 40, imposto: 10, comissao: 15, frete_vendedor: 10, margem: 25, comissao_fonte: 'real', frete_fonte: 'real' }, o || {});
const venda = (n, loja, canal, dia, o) => L(n, loja, canal, dia, Object.assign({ sku: 'MAQ', valor_produto: 5000, custo: 1500, imposto: 700, comissao: 900, frete_vendedor: 80, margem: 1820 }, o));
const peca = (n, loja, canal, dia, o) => L(n, loja, canal, dia, Object.assign({ sku: 'EIXO', valor_produto: 0.1, valor_nota: 0.1, custo: 7, imposto: 0.02, comissao: 900, frete_vendedor: 80, margem: -986.92 }, o));
function banco(linhas, op) {
  const b = { hist: linhas, op: op || {}, log: [] }, itens = (s) => s.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, ''));
  b.req = async (emp, metodo, caminho, corpo) => {
    const [tab, q] = caminho.split(/\?(.*)/s); b.log.push(metodo + ' ' + caminho); if (b.op.falha && b.op.falha(metodo, caminho)) return { ok: false, status: 503, body: '' };
    assert.ok(tab === 'vendas_historico' && /^empresa=eq\.amb&/.test(q), caminho); let r = b.hist, lim = 1e9;
    for (const p of q.split('&')) { const i = p.indexOf('='), k = p.slice(0, i), v = decodeURIComponent(p.slice(i + 1)); if (k === 'limit') lim = +v; if (['select', 'order', 'limit', 'offset'].includes(k)) continue;
      if (k === 'or') { const m = /lt\.([\d-]+),data_venda\.gt\.([\d-]+)/.exec(v); r = r.filter((l) => l.data_venda < m[1] || l.data_venda > m[2]); continue; }
      const m = /^(eq|gte|lte|gt|in)\.(.*)$/.exec(v), f = { eq: (x) => String(x) === m[2], gte: (x) => x >= m[2], lte: (x) => (k === 'valor_produto' ? x <= +m[2] : x <= m[2]), gt: (x) => +x > +m[2], in: (x) => itens(m[2]).includes(String(x)) }[m[1]]; r = r.filter((l) => f(l[k])); }
    r = r.slice().sort((x, y) => x.id - y.id).slice(0, lim);
    if (metodo === 'PATCH') { assert.ok(/&id=eq\./.test(q), 'muda uma linha por vez, pelo id'); r.forEach((l) => Object.assign(l, corpo)); }
    /* como o banco de verdade: só as colunas pedidas */
    const sel = decodeURIComponent((/[?&]select=([^&]*)/.exec(caminho) || [])[1] || '*').split(',');
    return { ok: true, status: 200, body: JSON.stringify(sel[0] === '*' ? r : r.map((l) => Object.fromEntries(sel.map((c) => { assert.ok(c in l, 'coluna ' + c); return [c, l[c]]; })))) };
  };
  return b;
}
const G = (b, o) => V.garantias(Object.assign({ empresa: 'amb', supaReq: b.req, gravar: true }, o)), dela = (b, n) => { const l = b.hist.filter((x) => x.numero_pedido === n); return l.map((x) => [x.comissao, x.frete_vendedor, x.margem, x.comissao_fonte, x.frete_fonte].join('/')).join(' '); }, CERTA = '0/0/-6.92/real/real';
(async () => {
  /* ═══ A ═══ o caso, com 42 dias entre os dois: a peça fica só com o custo; a venda não muda */
  { const b = banco([venda('1', ML, 'ml', '2026-11-07'), peca('9', ML, 'ml', '2026-12-19')]), antes = JSON.stringify(b.hist[0]), so = await G(b, { gravar: false });
    assert.deepStrictEqual(so, { achadas: [{ numero: '9', dia: '2026-12-19', canal: 'ml', valor: 0.1, venda: '1', dia_venda: '2026-11-07', taxa_tirada: 980 }], mudadas: 0, falhas: 0 }); assert.strictEqual(b.hist[1].comissao, 900, 'sem gravar, só mostra');
    const g = []; assert.strictEqual((await G(b, { guardarAntes: (t) => g.push(t) })).mudadas, 1); assert.deepStrictEqual([dela(b, '9'), JSON.stringify(b.hist[0]) === antes, g.length && JSON.parse(g[0]).antes.comissao], [CERTA, true, 900], 'guarda o que havia antes');
    b.log.length = 0; assert.deepStrictEqual(await G(b), { achadas: [], mudadas: 0, falhas: 0 }); assert.ok(!b.log.some((x) => /^PATCH/.test(x)), 'acertada não é regravada'); }
  /* todo canal; o LU- do Magalu; a peça com a tarifa ausente volta pra conta; duas peças da mesma venda; sem custo a margem continua sem se saber */
  { const b = banco([venda('1', 'SHP0000001', 'shopee', '2026-10-01'), peca('2', 'SHP0000001', 'shopee', '2026-11-01', { valor_produto: 1 }), peca('3', 'SHP0000001', 'shopee', '2026-12-01', { comissao: null, frete_vendedor: null, margem: null, comissao_fonte: 'ausente', frete_fonte: 'ausente' }),
      venda('4', '1563000000000001', 'magalu', '2026-10-01'), peca('5', 'LU-1563000000000001', 'magalu', '2026-11-01'), venda('6', 'TT00000001', 'tiktok', '2026-10-01'), peca('7', 'TT00000001', 'tiktok', '2026-11-01', { custo: null, margem: null }), venda('ML-' + ML, ML, 'ml', '2026-10-01'), peca('8', ML, 'ml', '2026-10-20')]);
    assert.strictEqual((await G(b)).mudadas, 5); assert.deepStrictEqual(['2', '3', '5', '7', '8'].map((n) => dela(b, n)), ['0/0/-6.02/real/real', CERTA, CERTA, '0/0//real/real', CERTA]); }
  /* no que não é certeza, não mexe: sem a venda original; a original sem a tarifa ainda; outro canal; pedido barato de carrinho; a linha barata de um pedido maior; número curto; a venda direta do marketplace */
  { const b = banco([peca('1', 'SHP0000001', 'shopee', '2026-12-01'), venda('2', 'SHP0000002', 'shopee', '2026-11-01', { comissao: null }), peca('3', 'SHP0000002', 'shopee', '2026-12-01'), venda('4', 'SHP0000003', 'shopee', '2026-11-01'), peca('5', 'SHP0000003', 'ml', '2026-12-01'),
      venda('6', 'PACOTE0001', 'ml', '2026-12-01'), peca('7', 'PACOTE0001', 'ml', '2026-12-01', { valor_produto: 5 }), venda('8', 'PACOTE0002', 'ml', '2026-12-01'), peca('9', 'PACOTE0002', 'ml', '2026-12-02'), L('9', 'PACOTE0002', 'ml', '2026-12-02', { sku: 'Z' }), venda('10', '0', 'balcao', '2026-12-01'), peca('11', '0', 'balcao', '2026-12-02'),
      venda('12', ML, 'ml', '2026-12-01'), peca('ML-' + ML, ML, 'ml', '2026-12-02'), venda('13', 'SHP0000009', 'shopee', '2026-12-01', { valor_produto: 12 }), peca('14', 'SHP0000009', 'shopee', '2026-12-02')]), antes = JSON.stringify(b.hist);
    assert.deepStrictEqual(await G(b), { achadas: [], mudadas: 0, falhas: 0 }); assert.strictEqual(JSON.stringify(b.hist), antes); }
  /* com uma peça pra acertar na mesma venda: a linha direta e a peça de outro período ficam como estão */
  { const b = banco([venda('1', ML, 'ml', '2026-11-07'), peca('9', ML, 'ml', '2026-12-19'), peca('ML-' + ML, ML, 'ml', '2026-12-19'), peca('8', ML, 'ml', '2026-11-20')]); assert.strictEqual((await G(b, { de: '2026-12-01', ate: '2026-12-31' })).mudadas, 1); assert.deepStrictEqual([dela(b, '9'), b.hist[2].comissao, b.hist[3].comissao], [CERTA, 900, 900]); }
  /* a peça com dois itens, um já no zero sem confirmação: os dois ficam confirmados, e ninguém mais mexe (Codex #2165) */
  { const b = banco([venda('1', ML, 'ml', '2026-11-07'), peca('9', ML, 'ml', '2026-12-19'), peca('9', ML, 'ml', '2026-12-19', { sku: 'B', comissao: 0, frete_vendedor: 0, comissao_fonte: 'ausente', frete_fonte: 'estimado' })]); assert.strictEqual((await G(b)).mudadas, 2); assert.strictEqual(dela(b, '9'), CERTA + ' ' + CERTA); assert.ok(V.pecaAcertada(b.hist.slice(1)));
    b.hist[2].frete_fonte = 'ausente'; assert.strictEqual((await G(b)).mudadas, 2, 'o frete sem confirmação também'); }
  /* sem tarifa gravada nem na venda nem na peça: ninguém confirmou nada, e o aviso continua (Codex #2165) */
  { const nada = { sku: 'X', comissao: null, frete_vendedor: null, comissao_fonte: 'ausente', frete_fonte: 'ausente' }, tipos = (p) => V.planejar([venda('1', ML, 'ml', '2026-12-10', nada), peca('9', ML, 'ml', '2026-12-19', Object.assign({}, nada, p))]).casos.map((c) => c.tipo);
    assert.deepStrictEqual([tipos({}), tipos({ comissao: 0, frete_vendedor: 0 }), tipos({ comissao: 0, comissao_fonte: 'real' }), tipos({ comissao: 0, frete_vendedor: 0, comissao_fonte: 'real', frete_fonte: 'real' })], [['dois_no_bling'], ['dois_no_bling'], ['dois_no_bling'], []]); }
  /* sem a alíquota do mês não se sabe o imposto: a margem que estava em branco continua em branco (Codex #2165) */
  { const b = banco([venda('1', ML, 'ml', '2026-11-07'), peca('9', ML, 'ml', '2026-12-19', { imposto: null, margem: null }), peca('8', ML, 'ml', '2026-12-20', { imposto: 0, margem: null }), peca('7', ML, 'ml', '2026-12-21', { margem: null }), peca('6', ML, 'ml', '2026-12-22', { imposto: 0 })]); await G(b);
    assert.deepStrictEqual(b.hist.slice(1).map((x) => [x.comissao, x.margem]), [[0, null], [0, null], [0, -6.92], [0, -6.9]]); }
  /* o banco falhou: não diz que acertou */
  await assert.rejects(() => G(banco([], { falha: () => true })), /não li os pedidos/); await assert.rejects(() => G(banco([venda('1', ML, 'ml', '2026-11-07'), peca('9', ML, 'ml', '2026-12-19')], { falha: (m, c) => /numero_loja=in/.test(c) })), /não li as vendas originais/);
  { const b = banco([venda('1', ML, 'ml', '2026-11-07'), peca('9', ML, 'ml', '2026-12-19')], { falha: (m) => m === 'PATCH' }), r = await G(b); assert.deepStrictEqual([r.mudadas, r.falhas], [0, 1]); }
  /* a PORTA: o período refeito traz a peça com a tarifa de novo, e a original está fora dele */
  { const b = banco([venda('1', ML, 'ml', '2026-11-07'), peca('9', ML, 'ml', '2026-12-19'), venda('3', 'SHP0000001', 'shopee', '2026-10-01'), peca('4', 'SHP0000001', 'shopee', '2026-10-05')]);
    const r = await V.tirarDeFora({ empresa: 'amb', de: '2026-12-19', ate: '2026-12-19', supaReq: b.req, lerLotes: async function* () { yield [b.hist[1]]; } }); assert.deepStrictEqual([r.tiradas, r.garantias.mudadas, dela(b, '9'), b.hist[3].comissao], [0, 1, CERTA, 900], 'só o período dela');
    const c = banco([venda('1', ML, 'ml', '2026-11-07'), peca('9', ML, 'ml', '2026-12-19')], { falha: (m, x) => /valor_produto=lte/.test(x) }), q = await V.tirarDeFora({ empresa: 'amb', de: '2026-12-19', ate: '2026-12-19', supaReq: c.req, lerLotes: async function* () { yield [c.hist[1]]; } }); assert.ok(/não li/.test(q.erro_garantia) && !q.erro, 'a troca vale, e o erro aparece'); }
  /* a MADRUGADA: o histórico inteiro (a de abril também), e depois disso o aviso não pergunta mais nada; "ver" não grava */
  { const b = banco([venda('1', ML, 'ml', '2026-11-07'), peca('9', ML, 'ml', '2026-12-19', { sku: 'MAQ' }), venda('3', 'SHP0000001', 'shopee', '2026-04-01'), peca('4', 'SHP0000001', 'shopee', '2026-04-20')]); let limpou = 0; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-'));
    const v = V.criar({ empresa: 'amb', supaReq: b.req, CACHE_DIR: dir, agora: () => Date.parse('2026-12-27T09:50:00Z'), limparCache: () => { limpou++; } }); let r = await v.rodar({}); assert.deepStrictEqual([r.garantias.achadas.length, r.casos.length, b.hist[1].comissao, limpou], [2, 1, 900, 0]);
    r = await v.rodar({ consertar: true }); assert.deepStrictEqual([r.garantias.mudadas, r.casos.length, dela(b, '9'), dela(b, '4'), limpou, v.estado().casos.length], [2, 0, CERTA, CERTA, 1, 0]); assert.strictEqual(fs.readFileSync(path.join(dir, '_vigia-vendas-antes.jsonl'), 'utf8').trim().split('\n').length, 2);
    b.hist.push(peca('5', 'SHP0000001', 'shopee', '2026-12-20')); b.op.falha = (m, c) => /valor_produto=lte/.test(c); r = await v.rodar({ consertar: true }); assert.ok(r.ok && /não li/.test(r.garantias.erro) && r.casos.length === 1, 'não olhou as peças: a conferência continua, e o caso aparece'); fs.rmSync(dir, { recursive: true, force: true }); }

  /* ═══ B ═══ quem busca tarifa pelo número da venda não a põe de volta na peça */
  { const zero = peca('9', ML, 'ml', '2026-12-19', { comissao: 0, frete_vendedor: 0, margem: -6.92 });
    const M = require('../lib/checkout/magalu-historico-acerto'), cobrado = { doPedido: () => ({ situacao: 'liquidado', comissao: 900, comissao_fonte: 'real', frete: 80, frete_fonte: 'real' }) }, mg = '1563000000000001';
    const v1 = venda('1', mg, 'magalu', '2026-12-18', { comissao: 850 }), p1 = Object.assign({}, zero, { numero_loja: mg, canal: 'magalu' }), pl = M.planejar([v1, p1], { de: '2026-12-01', ate: '2026-12-31', cobrado }); assert.deepStrictEqual(pl.mudar.map((m) => [m.antes.numero_pedido, m.depois.comissao, m.depois.frete_vendedor]), [['1', 900, 80]], 'a venda leva a tarifa inteira');
    assert.strictEqual(M.planejar([p1], { de: '2026-12-01', ate: '2026-12-31', cobrado }).mudar.length, 0, 'a venda original fora do período lido: a peça acertada fica'); assert.strictEqual(M.planejar([Object.assign({}, p1, { comissao: 900, frete_vendedor: 70 })], { de: '2026-12-01', ate: '2026-12-31', cobrado }).mudar.length, 1, 'a que ninguém acertou segue como era'); }
  { const s = fs.readFileSync(path.join(__dirname, '../lib/checkout/historico.js'), 'utf8'), i = s.indexOf('function _tkTarifaPedido('), f = s.indexOf('\n}\n', i) + 2, tk = new Function('require', s.slice(i, f) + '\nreturn _tkTarifaPedido;')((m) => require(path.join(__dirname, '../lib/checkout', m)));
    const ext = { TT00000001: { tarifa: 900 } }, p = { canal: 'tiktok', loja: 'TT00000001', data: '2026-12-01', vn: 0.1, q: 1, co: 0 }; assert.strictEqual(tk(Object.assign({ vp: 0.1 }, p), ext), null); assert.strictEqual(tk(Object.assign({ vp: 5000 }, p), ext).alvo, 900); }

  /* o Flex de madrugada: a venda leva o motoboy, a peça continua no zero */
  { const EX = require('../lib/checkout/chat-extrato-mp'), F = require('../lib/checkout/flex-historico-acerto'), LV = require('../lib/checkout/flex-repasse-livro'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-')), acha = async (o) => {
      const l = Object.assign({ id: 9, empresa: 'amb', canal: 'ml', numero_pedido: '9', numero_loja: ML, data_venda: '2026-12-19', sku: 'E', quantidade: 1, valor_produto: 0.1, valor_nota: 0.1, custo: 7, imposto: 0.02, comissao: 0, comissao_fonte: 'real', frete_vendedor: 0, frete_fonte: 'real', margem: -6.92 }, o);
      EX.lancamentos = async () => ({ linhas: [], usados: [{ ate: '2026-12-26' }] }); LV.anotar(dir, [{ venda: ML, dia: '2026-12-19', motoboy: 12, repasse: 1, estorno: 0, frete: 11, estado: 'provisorio' }]);
      const p = F.criar({ empresa: 'amb', CACHE_DIR: dir, readJson: () => ({}), tokenMP: 't', pausa: 0, agora: () => Date.parse('2026-12-27T13:00:00Z'), guardarAntes: () => {}, supaReq: async (e, m, q) => ({ ok: true, status: 200, body: JSON.stringify(/offset=[1-9]/.test(q) || (/frete_fonte/.test(decodeURIComponent(q).replace(/select=[^&]*/, '')) && l.frete_fonte === 'real') ? [] : [l]) }) });
      return (await p.acertar({ de: '2026-01-01', ate: '2026-12-27' })).linhas_a_mudar; };
    assert.strictEqual(await acha({}), 0, 'a peça acertada não ganha o frete da venda'); assert.strictEqual(await acha({ valor_produto: 100 }), 1, 'a venda normal do livro é acertada'); fs.rmSync(dir, { recursive: true, force: true }); }
  /* o extrato do TikTok de madrugada: sozinha ou junto da venda, a peça acertada fica; a tarifa inteira é da venda (Codex #2165) */
  { const { completarTarifas } = require('../lib/tiktok-completar'), H = new Date().toISOString().slice(0, 10), roda = async (ls) => { const b = banco(ls); const r = await completarTarifas({ empresa: 'amb', lerFinanceiro: () => ({ TT00000001: { tarifa: 900, frete_liquido: -80 } }),
      supaReq: (e, m, c, corpo) => b.req(e, m, m === 'PATCH' ? c.replace('?id=', '?empresa=eq.amb&id=') : c, corpo) }, 45); assert.ok(r.ok && !r.falhas, JSON.stringify(r)); return b.hist.map((x) => [x.comissao, x.frete_vendedor]); };
    const p = (o) => peca('9', 'TT00000001', 'tiktok', H, Object.assign({ comissao: 0, frete_vendedor: 0, margem: -6.92 }, o)), v = (o) => venda('1', 'TT00000001', 'tiktok', H, Object.assign({ comissao: 600, frete_vendedor: 0 }, o));
    assert.deepStrictEqual(await roda([p()]), [[0, 0]], 'a venda original fora da janela'); assert.deepStrictEqual(await roda([v(), p()]), [[900, 80], [0, 0]]); assert.deepStrictEqual(await roda([v({ valor_produto: 2500 }), v({ valor_produto: 2500 })]), [[450, 40], [450, 40]]); }
  /* a pescaria: o zero confirmado não é buraco; o zero sem confirmação é */
  { const { criarPescaria } = require('../lib/checkout/pescaria-empresa'), pescar = async (o) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pg-')); let foi = 0, pediu = '';
      const res = {}, m = criarPescaria({ base: { json: (r, c, b) => { r.c = c; r.b = b; }, ehAdmin: () => true, readJson: (a, d) => d, CACHE_DIR: dir }, prefixo: '/x', empresa: 'amb', mlTokenManager: () => ({ garantirTokenML: async () => 't' }), fetch: async (u) => { if (/vendas_historico\?/.test(u)) { pediu = u; return { ok: true, status: 200, json: async () => /offset=[1-9]/.test(u) ? [] : [Object.assign({ id: 9, numero_pedido: '9', numero_loja: ML, canal: 'ml', data_venda: '2026-12-19', valor_produto: 0.1, custo: 7, imposto: 0.02, frete_vendedor: 0, comissao: 0 }, o)], text: async () => '' }; } if (/\/orders\//.test(u)) foi++; return { ok: false, status: 404, json: async () => ({}), text: async () => '' }; } });
      await m.rotasPescaria({ validarSessao: () => ({ admin: true }), supaCfg: () => ({ url: 'https://s', key: 'k' }), supaReq: async () => ({ ok: true }), pescarDadosML: async () => ({ fee: 900, frete: 0 }) })({ method: 'GET', headers: {} }, res, new URL('http://h/x/pescar-tarifas?k=' + (process.env.ADMIN_KEY = 'adm-pg') + '&de=2026-12-01&ate=2026-12-31')); fs.rmSync(dir, { recursive: true, force: true }); assert.ok(/comissao_fonte/.test(pediu)); return Math.min(foi, 1); };
    assert.deepStrictEqual([await pescar({ comissao_fonte: 'real' }), await pescar({ comissao_fonte: 'ausente' }), await pescar({ comissao: null, comissao_fonte: 'real' }), await pescar({ valor_produto: 100, comissao_fonte: 'real' })], [0, 1, 1, 1]); }

  /* ═══ C ═══ a tela ao vivo, nas três empresas: a conta de produção */
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    const html = T.telaDaEmpresa(emp), corte = (a, z) => { const i = html.indexOf(a), f = html.indexOf(z, i); assert.ok(i > 0 && f > i, emp + ': ' + a); return html.slice(i, f); };
    const js = corte('const VALOR_SIMBOLICO', '// 📱 CARTÕES') + corte('function freteDoPedido(h){', '/* 14/12') + corte('function calcPL(h){', '/* de onde veio a tarifa');
    const { sem, conta } = new Function('canalKey', 'flexDe', 'diaVenda', 'aliqDe', '_plMLFee', 'CFG', 'taxaMadeiraDoPedido', 'tarifaEstimadaTikTok', 'SKUINFO', require('./_imposto-da-tela') + js + '\nreturn { sem: semTarifaRepetida, conta: calcPL };')((c) => c, () => 12, () => '2026-12-19', () => 10, {}, { taxas: { ml: 12, shopee: 20, tiktok: 12, magalu: 14 } }, () => null, () => 5, {});
    const h = (o) => Object.assign({ marketplace: 'ml', valor: 0.1, itens: [{ sku: 'EIXO', qtd: 1, valor_total: 0.1, custo: 7 }] }, o), mc = (x) => { sem(x); return Math.round(conta(x).mc * 100) / 100; };
    const p = h({ tarifa_ml: 900, frete_ml: 80, credito_ml: 5, flex: 1 }); assert.strictEqual(mc(p), -6.91, emp); p.frete_ml = 80; assert.strictEqual(mc(p), -6.91, 'preparada de novo, com o frete que voltou da lista de vendas'); assert.strictEqual(conta(p).frFonte, 'garantia');
    assert.strictEqual(mc(h({ marketplace: 'shopee', renda_canal: 4000, tarifa_ml: 900, escrow_final: 1, frete_vendedor_shopee: 9 })), -6.91, 'o repasse da venda original não vira lucro da peça'); assert.strictEqual(mc(h({ marketplace: 'magalu', taxa_mkt: 700, mag_frete_copart: 80, mag_frete_fonte: 'real' })), -6.91); const semTotal = h({ valor: null, taxa_mkt: 700 }); sem(semTotal); assert.ok(semTotal.peca_garantia && semTotal.taxa_mkt === null, 'sem o total, a soma dos itens');
    const normal = h({ valor: 100, tarifa_ml: 15, frete_ml: 10, itens: [{ sku: 'A', qtd: 1, valor_total: 100, custo: 40 }] }), c1 = JSON.stringify(normal); sem(normal); assert.strictEqual(JSON.stringify(normal), c1, 'venda normal não muda'); const alta = h({ valor: 100, tarifa_ml: 150 }); sem(alta); assert.strictEqual(alta.tarifa_ml, 150, 'só o valor simbólico'); const barata = h({ valor: 1.5, tarifa_ml: 0.75 }); sem(barata); assert.strictEqual(barata.tarifa_ml, 0.75, 'tarifa menor que o pedido é dele');
    assert.ok(/VALOR_SIMBOLICO = 2;/.test(html) && V.SIMBOLICO === 2, 'o mesmo limite nos dois lugares'); assert.ok(/\(DADOS\|\|\[\]\)\.concat\(SINT\)\.forEach\(semTarifaRepetida\);\n\}/.test(html));
  }
  console.log('✓ teste-peca-em-garantia: o pedido simbólico não repete a tarifa da venda original, no histórico e na tela');
})().catch((e) => { console.error(e); process.exit(1); });
