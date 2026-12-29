'use strict';
/* 25/12/2026 — O VIGIA DAS VENDAS e a PORTA que não deixa a mesma venda entrar duas vezes (lib/checkout/vigia-vendas).
   O dono: "Tem q ter um vigia q ve essas coisas, como q entra venda duplicada? E mais, vc ta arrumando pra q no futuro isso jamais se repita?"
   A. a porta: a troca do período (a de produção) tira a cópia de fora — nos dois sentidos, todos os canais, sem nunca apagar a única;
   B. o plano do vigia: o que ele tira sozinho e o que ele mostra;
   C. a rotina: guarda antes, confere de novo na hora, estado, "já conferi", e "não conferi" quando o banco não responde;
   D. a rota (só admin), as três empresas com a rotina ligada, e a tela.   Números de pedido inventados. */
require('./_relogio-parado').em('2026-12-28T12:00:00-03:00');   /* 29/12: a cena tem data escrita, e o código olha o relógio — sem isto o teste vence sozinho */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const V = require('../lib/checkout/vigia-vendas');
const { trocarPeriodoHistorico } = require('../lib/checkout/troca-periodo-historico');
console.log = ((l) => (...a) => { if (!/^\[VIGIA-VENDAS\]/.test(String(a[0]))) l(...a); })(console.log);
let id = 1;
const L = (numero_pedido, numero_loja, canal, data_venda, o) => Object.assign({ id: id++, empresa: 'amb', numero_pedido, numero_loja, canal, data_venda, sku: 'A1', quantidade: 1, valor_produto: 100, comissao: 15, frete_vendedor: 10, margem: 20 }, o || {});

/* um banco de mentira que entende os filtros que a peça usa (e recusa o que não conhece) */
function banco(linhas, op) {
  const b = { hist: linhas.slice(), rasc: [], log: [], op: op || {} };
  const itens = (s) => decodeURIComponent(s).replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, ''));
  const filtra = (q) => { let r = b.hist; for (const p of q.split('&')) { const i = p.indexOf('='), k = p.slice(0, i), v = p.slice(i + 1);
    if (['select', 'order', 'limit'].includes(k)) continue;
    if (k === 'or') { const m = /^\(data_venda\.lt\.([\d-]+),data_venda\.gt\.([\d-]+)\)$/.exec(v); assert.ok(m, 'or=' + v); r = r.filter((l) => l.data_venda < m[1] || l.data_venda > m[2]); continue; }
    const m = /^(eq|gte|lte|gt|in)\.(.*)$/.exec(v); assert.ok(m, 'filtro desconhecido: ' + p);
    r = r.filter((l) => { const x = l[k], y = decodeURIComponent(m[2]); return m[1] === 'eq' ? String(x) === y : m[1] === 'gte' ? x >= y : m[1] === 'lte' ? x <= y : m[1] === 'gt' ? Number(x) > Number(y) : itens(m[2]).includes(String(x)); }); }
    const lim = Number((/limit=(\d+)/.exec(q) || [])[1] || 1e9); return r.slice().sort((a, c) => a.id - c.id).slice(0, lim); };
  b.req = async (emp, metodo, caminho, corpo) => {
    b.log.push(metodo + ' ' + caminho); const [tab, q] = caminho.split(/\?(.*)/s);
    if (b.op.falha && b.op.falha(metodo, caminho)) return { ok: false, status: 503, body: '' };
    if (tab === 'vendas_historico_rascunho') { if (metodo === 'POST') b.rasc.push(...corpo); return { ok: true, status: 200, body: '' }; }
    if (tab === 'rpc/trocar_periodo_historico') { b.hist = b.hist.filter((l) => !(l.empresa === corpo.p_empresa && l.data_venda >= corpo.p_de && l.data_venda <= corpo.p_ate)); for (const l of b.rasc) { const y = Object.assign({}, l, { id: id++ }); delete y.lote; b.hist.push(y); } return { ok: true, status: 200, body: '{}' }; }
    assert.strictEqual(tab, 'vendas_historico'); assert.ok(/^empresa=eq\.amb&/.test(q), 'sempre da empresa: ' + q);
    const r = filtra(q); if (b.op.antesDe) b.op.antesDe(metodo, caminho, b);
    if (metodo === 'DELETE') { assert.ok(/&(id|numero_pedido)=in\./.test(q), 'nunca apaga sem dizer quais'); b.hist = b.hist.filter((l) => !r.includes(l)); return { ok: true, status: 204, body: '' }; }
    return { ok: true, status: 200, body: JSON.stringify(r) };
  };
  return b;
}
const quem = (b) => b.hist.map((l) => l.numero_pedido + '@' + l.data_venda.slice(8)).sort().join(' ');
const trocar = (b, novas, de, ate) => trocarPeriodoHistorico({ empresa: 'amb', de, ate, supaReq: b.req, esperadas: novas.length, dorme: async () => {},
  lerLotes: async function* () { yield novas.map((x) => { const y = Object.assign({}, x); delete y.id; return y; }); } });

(async () => {
  /* ═══ A. a porta ═══ */
  { /* o caso real: a caça gravou no dia 23, o Bling traz no 22 — e o backfill só reescreve o 22 */
    const b = banco([L('MG-1563000000000001', '1563000000000001', 'magalu', '2026-08-23'), L('MG-1563000000000009', '1563000000000009', 'magalu', '2026-08-23')]);
    const r = await trocar(b, [L('5001', 'LU-1563000000000001', 'magalu', '2026-08-22')], '2026-08-22', '2026-08-22');
    assert.strictEqual(quem(b), '5001@22 MG-1563000000000009@23', 'a cópia sai, a venda que só a caça tem fica'); assert.strictEqual(r.copias.tiradas, 1); assert.ok(r.ok); }
  { /* a venda direta do ML e o pedido que mudou de data no Bling (qualquer canal) */
    const b = banco([L('ML-2000000000000001', '2000000000000001', 'ml', '2026-12-01'), L('5002', 'SHP0000001', 'shopee', '2026-12-01'), L('5002', 'OUTRA00001', 'shopee', '2026-12-02'), L('5003', 'TT00000001', 'tiktok', '2026-07-01')]);
    await trocar(b, [L('5001', '2000000000000001', 'ml', '2026-12-10'), L('5002', 'SHP0000001', 'shopee', '2026-12-10'), L('5003', 'TT00000001', 'tiktok', '2026-12-10')], '2026-12-10', '2026-12-10');
    assert.strictEqual(quem(b), '5001@10 5002@02 5002@10 5003@01 5003@10', 'mesmo número com outra venda da loja não é a mesma; além de 90 dias não olha'); }
  { /* o outro sentido: a direta entra agora e o Bling já tinha a venda noutro dia, longe */
    const b = banco([L('5001', '2000000000000001', 'ml', '2026-12-15')]);
    const r = await trocar(b, [L('ML-2000000000000001', '2000000000000001', 'ml', '2026-12-05'), L('ML-2000000000000002', '2000000000000002', 'ml', '2026-12-05')], '2026-12-05', '2026-12-05');
    assert.strictEqual(quem(b), '5001@15 ML-2000000000000002@05'); assert.deepStrictEqual(r.copias.pedidos, ['ML-2000000000000001@2026-12-05']); }
  { /* a direta que mudou de dia (a caça gravava em UTC): fica a nova; e uma direta nunca derruba a outra pelo número da loja */
    const b = banco([L('MG-1563000000000001', '1563000000000001', 'magalu', '2026-08-23'), L('MG-1563000000000002', '1563000000000002', 'magalu', '2026-08-23', { valor_produto: 900 })]);
    await trocar(b, [L('MG-1563000000000001', '1563000000000001', 'magalu', '2026-08-22'), L('MG-1563000000000002', '1563000000000002', 'magalu', '2026-08-22')], '2026-08-22', '2026-08-22');
    assert.strictEqual(quem(b), 'MG-1563000000000001@22 MG-1563000000000002@22 MG-1563000000000002@23'); }
  { const b = banco([L('5001', 'LU-1563000000000001', 'magalu', '2026-01-15')]);   /* o Bling gravou LU-<código> (Codex #1886) */
    await trocar(b, [L('MG-1563000000000001', '1563000000000001', 'magalu', '2026-01-10')], '2026-01-10', '2026-01-10'); assert.strictEqual(quem(b), '5001@15'); }
  { /* carrinho: o Bling tem a irmã com o nº do pacote — a direta não é cópia dela pela porta */
    const b = banco([L('5001', 'PACOTE0001', 'ml', '2026-12-04')]);
    await trocar(b, [L('ML-2000000000000007', 'PACOTE0001', 'ml', '2026-12-05')], '2026-12-05', '2026-12-05'); assert.strictEqual(quem(b), '5001@04 ML-2000000000000007@05'); }
  { /* o Bling a R$ 0,10 não tira a de valor certo; canal diferente não é a mesma; número curto não identifica */
    const b = banco([L('ML-2000000000000001', '2000000000000001', 'ml', '2026-12-01'), L('MG-2000000000000003', '2000000000000003', 'magalu', '2026-12-01'), L('5009', '0', 'balcao', '2026-12-01')]);
    await trocar(b, [L('5001', '2000000000000001', 'ml', '2026-12-10', { valor_produto: 0.1 }), L('5004', '2000000000000003', 'shopee', '2026-12-10'), L('5009', '0', 'balcao', '2026-12-10')], '2026-12-10', '2026-12-10');
    assert.strictEqual(b.hist.length, 6, quem(b)); }
  { /* o Bling fora do período a R$ 0,10 também não derruba a direta que entrou */
    const b = banco([L('5001', '2000000000000001', 'ml', '2026-12-15', { valor_produto: 0.1 })]);
    await trocar(b, [L('ML-2000000000000001', '2000000000000001', 'ml', '2026-12-05')], '2026-12-05', '2026-12-05'); assert.strictEqual(b.hist.length, 2); }
  for (const metodo of ['GET', 'DELETE']) { /* o banco falhou na limpeza: a troca vale, e o erro aparece */
    const b = banco([L('MG-1563000000000001', '1563000000000001', 'magalu', '2026-08-23')], { falha: (m, c) => m === metodo && /^vendas_historico\?/.test(c) });
    const r = await trocar(b, [L('5001', '1563000000000001', 'magalu', '2026-08-22')], '2026-08-22', '2026-08-22');
    assert.ok(r.ok && r.copias.erro && r.copias.tiradas === 0 && b.hist.length === 2, metodo + ': ' + JSON.stringify(r)); }
  { /* troca recusada: não toca em nada de fora */
    const b = banco([L('MG-1563000000000001', '1563000000000001', 'magalu', '2026-08-23')], { falha: (m, c) => /^rpc/.test(c) }); const n0 = b.hist.length;
    const r = await trocarPeriodoHistorico({ empresa: 'amb', de: '2026-08-22', ate: '2026-08-22', supaReq: (e, m, c, x) => (/^rpc/.test(c) ? { ok: false, status: 400, body: '' } : b.req(e, m, c, x)), esperadas: 1, dorme: async () => {},
      lerLotes: async function* () { yield [L('5001', '1563000000000001', 'magalu', '2026-08-22')]; } });
    assert.ok(!r.ok && !r.copias && b.hist.length === n0); }
  { /* mais de 1.000 linhas de fora: o pedido na virada da página é lido inteiro, senão pareceria valer menos (Codex #1886) */
    const b = banco(Array.from({ length: 980 }, () => L('6000', 'SHOPEE1000', 'shopee', '2026-12-08', { valor_produto: 1 })).concat(Array.from({ length: 40 }, () => L('ML-2000000000000001', '2000000000000001', 'ml', '2026-12-08', { valor_produto: 1 }))));
    await trocar(b, [L('6000', 'SHOPEE1000', 'shopee', '2026-12-10', { valor_produto: 980 }), L('5001', '2000000000000001', 'ml', '2026-12-10', { valor_produto: 15 })], '2026-12-10', '2026-12-10');
    assert.deepStrictEqual([b.hist.filter((l) => l.numero_pedido === '6000').length, b.hist.filter((l) => /^ML-/.test(l.numero_pedido)).length], [1, 40]); }
  { /* muitos pedidos: em lotes, e o do último lote também é conferido */
    const novas = Array.from({ length: 130 }, (_, i) => L(String(6000 + i), 'SHOPEE' + (1000 + i), 'shopee', '2026-12-10'));
    const b = banco([L('6129', 'SHOPEE1129', 'shopee', '2026-12-08')]); await trocar(b, novas, '2026-12-10', '2026-12-10'); assert.strictEqual(b.hist.length, 130); }

  /* ═══ B. o plano ═══ */
  const plano = (ls) => { const p = V.planejar(ls); return { tira: p.tirar.map((t) => t.sai.numero + '@' + t.sai.dia.slice(8) + '<' + t.fica.numero + '@' + t.fica.dia.slice(8)).sort(), casos: p.casos.map((c) => c.tipo + ':' + c.pedidos.map((x) => x.numero).join('+')) }; };
  const D = '2026-12-10', E = '2026-12-12';
  assert.deepStrictEqual(plano([L('1', 'SHP0000001', 'shopee', D), L('1', 'SHP0000001', 'shopee', D, { sku: 'B2' }), L('2', 'SHP0000002', 'shopee', D)]), { tira: [], casos: [] }, 'pedido de duas linhas não é repetido');
  assert.deepStrictEqual(plano([L('MG-1563000000000001', '1563000000000001', 'magalu', E, { valor_produto: 119 }), L('7', '1563000000000001', 'magalu', D, { valor_produto: 178 })]), { tira: ['MG-1563000000000001@12<7@10'], casos: [] });
  assert.deepStrictEqual(plano([L('ML-2000000000000001', 'PACOTE0001', 'ml', D), L('7', '2000000000000001', 'ml', D)]), { tira: ['ML-2000000000000001@10<7@10'], casos: [] }, 'a direta é achada pelo nº dela, não só pelo do pacote');
  assert.deepStrictEqual(plano([L('ML-2000000000000001', 'PACOTE0001', 'ml', D), L('ML-2000000000000002', 'PACOTE0001', 'ml', E, { sku: 'B2' })]), { tira: [], casos: [] }, 'irmãs de carrinho são vendas diferentes');
  assert.deepStrictEqual(plano([L('ML-2000000000000001', 'PACOTE0001', 'ml', D), L('ML-2000000000000002', 'PACOTE0001', 'ml', E, { sku: 'B2' }), L('7', 'PACOTE0001', 'ml', D), L('7', 'PACOTE0001', 'ml', D, { sku: 'B2' })]).tira.length, 2, 'o pedido do Bling é o carrinho inteiro');
  assert.deepStrictEqual(plano([L('ML-2000000000000001', 'PACOTE0001', 'ml', D), L('ML-2000000000000002', 'PACOTE0001', 'ml', E, { sku: 'B2' }), L('7', 'PACOTE0001', 'ml', D, { valor_produto: 70 }), L('7', 'PACOTE0001', 'ml', D, { sku: 'B2', valor_produto: 70 })]), { tira: [], casos: ['valor_diferente:7+ML-2000000000000001+ML-2000000000000002'] }, 'os produtos batem mas o valor não: mostra');
  assert.deepStrictEqual(plano([L('ML-2000000000000001', 'PACOTE0001', 'ml', D), L('ML-2000000000000002', 'PACOTE0001', 'ml', E, { sku: 'B2' }), L('7', 'PACOTE0001', 'ml', D)]), { tira: [], casos: ['valor_diferente:7+ML-2000000000000001'] }, 'só um pedaço: mostra, não apaga');
  assert.deepStrictEqual(plano([L('ML-2000000000000001', 'PACOTE0001', 'ml', D), L('7', 'PACOTE0001', 'ml', D, { quantidade: 2, valor_produto: 200 })]), { tira: [], casos: ['valor_diferente:7+ML-2000000000000001'] }, 'mesmo produto em outra quantidade é outra venda do carrinho (Codex #1886)');
  assert.deepStrictEqual(plano([L('ML-2000000000000002', 'PACOTE0001', 'ml', E, { sku: 'B2' }), L('7', 'PACOTE0001', 'ml', D)]), { tira: [], casos: [] }, 'outro produto do mesmo pacote não é repetido');
  assert.deepStrictEqual(plano([L('7', 'SHP0000001', 'shopee', D), L('8', 'SHP0000001', 'shopee', E)]), { tira: [], casos: ['dois_no_bling:7+8'] }, 'dois pedidos do Bling: quem decide é gente');
  assert.deepStrictEqual(plano([L('7', 'SHP0000001', 'shopee', D), L('8', 'SHP0000001', 'shopee', E, { sku: 'B2' }), L('9', 'SHP0000001', 'ml', E)]), { tira: [], casos: [] }, 'pedido dividido em produtos diferentes, ou outro canal: não');
  assert.deepStrictEqual(plano([L('7', 'SHP0000001', 'shopee', E), L('7', 'SHP0000001', 'shopee', D)]), { tira: ['7@12<7@10'], casos: [] }, 'o mesmo pedido em dois dias: fica o gravado por último');
  assert.deepStrictEqual(plano([L('7', 'SHP0000001', 'shopee', D), L('7', 'SHP0000001', 'shopee', E, { quantidade: 2 })]), { tira: [], casos: ['dois_dias:7+7'] });
  assert.deepStrictEqual(plano([L('7', 'SHP0000001', 'shopee', D, { id: 'x' }), L('7', 'SHP0000001', 'shopee', E, { id: 'y' })]), { tira: [], casos: ['dois_dias:7+7'] }, 'sem saber qual é o mais novo, não escolhe');
  assert.deepStrictEqual(plano([L('125', '2000000000000001', 'ml', D, { valor_produto: 0.1, comissao: 1224.63, frete_vendedor: 0 }), L('ML-2000000000000001', '2000000000000001', 'ml', D, { valor_produto: 8000, comissao: 1224 })]), { tira: [], casos: ['valor_diferente:125+ML-2000000000000001'] }, 'o Bling a R$ 0,10 não apaga a venda de verdade');
  assert.deepStrictEqual(plano([L('1', 'SHP0000001', 'shopee', D, { valor_produto: 12.9, comissao: 8.38, frete_vendedor: 12 }), L('3', 'SHP0000003', 'shopee', D, { valor_produto: 0, comissao: 0.5 })]).casos, [], 'taxa fixa em produto barato e frete caro não são erro');
  assert.deepStrictEqual(plano([L('1', '2000000000000001', 'ml', D, { valor_produto: 1, comissao: 51.19 })]).casos, ['taxa_maior:1']);
  /* 28/12: a venda que a Leroy estornou ao cliente leva o dinheiro devolvido na comissão: é prejuízo sabido; a do lado, sem estorno, continua sendo dita */
  assert.deepStrictEqual(V.planejar([L('1', '0036-A', 'leroy', D, { comissao: 352.82 }), L('2', '0037-A', 'leroy', D, { comissao: 352.82 })], new Map([['0036-A', { portal: 'Leroy', estorno: 300 }]])).casos.map((c) => c.pedidos[0].numero), ['2']);

  /* ═══ C. a rotina ═══ */
  const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vigia-')); let AG = Date.parse('2026-12-25T09:20:00Z');
  const novo = (b, x) => Object.assign({ dir: pasta(), limpou: 0 }, x || {});
  const fazer = (b, c) => V.criar(Object.assign({ empresa: 'amb', supaReq: b.req, CACHE_DIR: c.dir, agora: () => AG, limparCache: () => { c.limpou++; } }, c.o || {}));
  { const b = banco([L('MG-1563000000000001', '1563000000000001', 'magalu', E, { descricao: 'guardar inteiro' }), L('7', '1563000000000001', 'magalu', D), L('8', 'SHP0000001', 'shopee', D), L('9', 'SHP0000001', 'shopee', D), L('99', 'SHP0000009', 'shopee', '2026-10-01'), L('100', 'SHP0000009', 'shopee', '2026-10-01')]);
    const c = novo(b), v = fazer(b, c); assert.strictEqual(v.estado().parado, false, 'antes da primeira noite não alarma');
    let r = await v.rodar({}); assert.deepStrictEqual([r.de, r.ate, r.copias.length, r.tirou], ['2026-10-26', '2026-12-25', 1, undefined]); assert.strictEqual(b.hist.length, 6, 'sem `consertar` só mostra'); assert.strictEqual(v.estado().copias_presas, 1);
    r = await v.rodar({ consertar: true }); assert.strictEqual(r.tirou.tiradas, 1); assert.ok(!quem(b).includes('MG-')); assert.strictEqual(c.limpou, 1, 'os números guardados do dashboard são refeitos');
    const antes = fs.readFileSync(path.join(c.dir, '_vigia-vendas-antes.jsonl'), 'utf8').trim().split('\n').map(JSON.parse); assert.deepStrictEqual([antes.length, antes[0].antes.descricao, antes[0].acao], [1, 'guardar inteiro', 'apagar']);
    let e = v.estado(); assert.deepStrictEqual([e.casos.length, e.tiradas[0].numero, e.tiradas[0].ficou, e.copias_presas, e.parado, e.erro], [1, 'MG-1563000000000001', '7', 0, false, null]);
    assert.strictEqual(v.ciente('nada'), false); assert.strictEqual(v.ciente(e.casos[0].chave), true); assert.strictEqual(v.estado().casos.length, 0);
    await v.rodar({ consertar: true }); assert.strictEqual(v.estado().casos.length, 0, 'o "já conferi" vale nas noites seguintes'); assert.strictEqual(v.estado().tiradas.length, 1, 'o que ele tirou continua na lista'); assert.strictEqual(c.limpou, 1);
    /* período escolhido: responde e não mexe no aviso */
    r = await v.rodar({ de: '2026-10-01', ate: '2026-10-01' }); assert.strictEqual(r.casos.length, 1); assert.strictEqual(v.estado().casos.length, 0);
    await assert.rejects(() => v.rodar({ de: '2026-13', ate: '2026-10-01' }), /período inválido/);
    /* o banco não respondeu: não apaga o que sabia, e diz que não conferiu */
    b.op.falha = (m) => m === 'GET'; r = await v.rodar({ consertar: true }); assert.deepStrictEqual([r.ok, /não li/.test(r.erro)], [false, true]); e = v.estado(); assert.ok(/não li/.test(e.erro) && !e.parado, 'uma noite que falhou ainda não alarma');
    AG += 51 * 3600000; assert.strictEqual(v.estado().parado, true); b.op.falha = null; await v.rodar({}); assert.deepStrictEqual([v.estado().parado, v.estado().erro], [false, null]); AG = Date.parse('2026-12-25T09:20:00Z');
    const c2 = novo(b); b.op.falha = () => true; const v2 = fazer(b, c2); await v2.rodar({}); assert.strictEqual(v2.estado().parado, true, 'nunca conseguiu: avisa'); }
  { /* a rotina pergunta à peça da Leroy quais foram estornadas (a da própria empresa) */
    const M = require('../lib/checkout/mirakl-extrato'), b = banco([L('1', '0036-A', 'leroy', D, { comissao: 352.82 })]), c = novo(b), v = fazer(b, c), leroy = (empresa) => { M._limpar(); M.registrar({ empresa, guardado: () => ({ estornadas: { '0036-A': { portal: 'Leroy', estorno: 300, ficou: 352.82 } } }) }); };
    leroy('good'); assert.strictEqual((await v.rodar({})).casos.length, 1); leroy('amb'); assert.strictEqual((await v.rodar({})).casos.length, 0); M._limpar(); }
  { /* a que FICA sumiu entre ler e apagar (o período foi refeito): não apaga a única */
    const b = banco([L('MG-1563000000000001', '1563000000000001', 'magalu', E), L('7', '1563000000000001', 'magalu', D)]); let leu = 0;
    b.op.antesDe = (m, cam, bb) => { if (m === 'GET' && !cam.includes('valor_produto=lte.') && ++leu === 1) bb.hist = bb.hist.filter((l) => l.numero_pedido !== '7'); };
    const r = await fazer(b, novo(b)).rodar({ consertar: true }); assert.deepStrictEqual([r.tirou.tiradas, r.tirou.falhas, quem(b)], [0, 1, 'MG-1563000000000001@12']); }
  for (const onde of ['guardar', 'DELETE']) { /* não conseguiu guardar o antes, ou o banco não apagou: não diz que tirou */
    const b = banco([L('MG-1563000000000001', '1563000000000001', 'magalu', E), L('7', '1563000000000001', 'magalu', D)], { falha: (m) => m === onde });
    const c = novo(b, onde === 'guardar' ? { o: { guardarAntes: () => { throw new Error('disco cheio'); } } } : {}), r = await fazer(b, c).rodar({ consertar: true });
    assert.strictEqual(b.hist.length, 2, onde); assert.ok(onde === 'guardar' ? /disco cheio/.test(r.erro) : r.tirou.tiradas === 0 && r.tirou.falhas === 1 && fazer(b, c).estado().copias_presas === 1); }
  for (const [q, linhas] of [[20, 51], [1, 1001]]) { /* muitas linhas: tudo o que sai está no "antes"; o que não couber inteiro não sai (Codex #1886) */
    const ls = []; for (let i = 0; i < q; i++) { const c = String(2000000000000000 + i); ls.push(L('8' + i, c, 'ml', D, { valor_produto: 5000 })); for (let k = 0; k < linhas; k++) ls.push(L('ML-' + c, c, 'ml', E, { valor_produto: 1 })); }
    const b = banco(ls), c = novo(b), r = await fazer(b, c).rodar({ consertar: true }), arq = path.join(c.dir, '_vigia-vendas-antes.jsonl'), n = fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8').trim().split('\n').length : 0;
    assert.deepStrictEqual([n, b.hist.length, r.tirou.tiradas, r.tirou.falhas], q === 20 ? [1020, 20, 20, 0] : [0, 1002, 0, 1]); }
  { /* mais de uma página */
    const b = banco(Array.from({ length: 2300 }, (_, i) => L(String(i), 'SHOPEE' + (10000 + i), 'shopee', D)).concat([L('9001', 'SHOPEE10005', 'shopee', E)]));
    const r = await fazer(b, novo(b)).rodar({}); assert.deepStrictEqual([r.linhas, r.casos.length], [2301, 1]); }
  { const b = banco([]), v = fazer(b, novo(b)); const [a, c] = await Promise.all([v.rodar({}), v.rodar({})]); assert.deepStrictEqual([a.ok, c.ok], [true, false], 'uma conferência de cada vez'); assert.strictEqual((await v.rodar({})).ok, true); }

  /* ═══ D. as três empresas, a rota e a tela ═══ */
  for (const [arq, emp] of [['girassol-backup-offline/gbo-app.js', "'girassol'"], ['good-checkout-offline/index.js', "'good'"], ['amb-checkout-offline/index.js', "'amb'"], ['lib/checkout/montar-checkout-empresa.js', 'EMP']]) {
    const s = fs.readFileSync(path.join(__dirname, '..', arq), 'utf8');
    assert.ok(s.includes("vigia-vendas').daEmpresa({ empresa: " + emp + ', supaReq: ') && /vigiaVendas: '\d+ 6 \* \* \*'/.test(s) && /rodar\(\{ consertar: true \}\)/.test(s), arq + ': falta a rotina do vigia'); }
  const T = require('./_tela-empresa');
  for (const emp of ['girassol', 'good', 'ambtotal']) {
    const html = T.telaDaEmpresa(emp), a = html.indexOf('let _vigia = null'), f = html.indexOf('async function checarVigia(){', a); assert.ok(a > 0 && f > a && html.includes('id="vigiaAviso"') && html.includes('checarVigia()'), emp);
    const el = { style: {}, innerHTML: '' }, esc = (s) => String(s == null ? '' : s).replace(/</g, '&lt;');
    const tela = new Function('document', 'esc', 'BRL', 'N', 'dBR', html.slice(a, f) + '\nreturn { pintar: (d, ab) => { _vigia = d; _vigiaAberto = !!ab; pintarVigia(); } };')({ getElementById: () => el }, esc, (v) => 'R$ ' + v, String, (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4));
    const casos = V.planejar([L('125', '2000000000000001', 'ml', D, { valor_produto: 0.1, comissao: 1224.63 }), L('7', 'SHP<00001', 'shopee', D), L('8', 'SHP<00001', 'shopee', E)]).casos;
    tela.pintar({ ok: true, casos, em: 'x' }); assert.ok(el.style.display === '' && /2 vendas pra conferir/.test(el.innerHTML) && !/125/.test(el.innerHTML), 'fechado: uma linha');
    tela.pintar({ ok: true, casos }, true); assert.ok(/pedido 125 \(10\/12\) vale R\$ 0\.1 e tem R\$ 1224\.63 de taxa/.test(el.innerHTML) && /7 \(10\/12, R\$ 100\) e 8 \(12\/12, R\$ 100\)/.test(el.innerHTML) && !/SHP</.test(el.innerHTML) && /vigiaCiente\(1\)/.test(el.innerHTML), el.innerHTML);
    tela.pintar({ ok: true, casos: V.planejar([L('7', 'SHP0000001', 'shopee', D), L('8', 'SHP0000001', 'shopee', E, { valor_produto: 1 })]).casos }, true); assert.ok(/O de R\$ 1 parece reenvio/.test(el.innerHTML), el.innerHTML);
    tela.pintar({ ok: true, casos: [], copias_presas: 2 }); assert.ok(el.style.display === '' && /2 vendas ainda contadas duas vezes/.test(el.innerHTML), 'a cópia que ele não conseguiu tirar aparece (Codex #1886)');
    assert.ok(/setInterval\(checarVigia, 10\*60000\)/.test(html), 'a tela aberta relê o aviso');
    tela.pintar({ ok: true, casos: [], copias_presas: 0 }); assert.strictEqual(el.style.display, 'none'); tela.pintar(null); assert.strictEqual(el.style.display, 'none');
    tela.pintar({ ok: true, casos: [], parado: true, em: '2026-12-20T09:00:00Z', erro: 'não li' }); assert.ok(el.style.display === '' && /não são conferidas desde 20\/12\/2026 — não li/.test(el.innerHTML));
  }
  /* a rota de produção, montada como nas empresas */
  { const http = require('http'); process.env.ADMIN_KEY = 'chave-do-teste-vigia';
    const b = banco([L('MG-1563000000000001', '1563000000000001', 'magalu', E), L('7', '1563000000000001', 'magalu', D), L('8', 'SHP0000001', 'shopee', D), L('9', 'SHP0000001', 'shopee', D)]);
    const hc = { velho: 1 }, dir = pasta(), json = (res, st, o) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const fab = require('../lib/checkout/fabrica-rotas-painel').criarRotasPainel({ empresa: 'amb', pecas: { json, supaReq: b.req, _histCache: hc, CACHE_DIR: dir, fsx: fs, pathx: path,
      lerChaveAdmin: require('../lib/http/chave-admin').lerChaveAdmin, validarSessao: () => null, ehAdmin: () => false, readJson: (p, d) => d, writeJson: () => {}, travaPesada: {}, _urlStatus: () => '', LOJA_MKT: {}, CONFERIDOS_FILE: path.join(dir, 'c.json'),
      estadoRotinas: { custo: {}, vendas: {} }, readBody: (req) => new Promise((ok) => { let t = ''; req.on('data', (c) => { t += c; }); req.on('end', () => ok(t)); }) } });
    const srv = http.createServer(async (req, res) => { const u = new URL(req.url, 'http://x'); if (!(await fab(req, res, u.pathname, req.method, u))) { res.writeHead(404); res.end(); } }).listen(0); await new Promise((r) => srv.once('listening', r));
    const pede = async (q, op) => { const r = await fetch('http://127.0.0.1:' + srv.address().port + '/amb-checkout-offline/vigia-vendas' + q, Object.assign({ headers: { 'x-admin-key': process.env.ADMIN_KEY } }, op || {})); return { st: r.status, j: await r.json().catch(() => null) }; };
    try {
      assert.strictEqual((await pede('', { headers: {} })).st, 404, 'só admin'); assert.strictEqual((await pede('?conferir=gravar', { headers: {} })).st, 404);
      assert.strictEqual((await pede('')).j.ok, true); assert.strictEqual((await pede('?conferir=apagar')).st, 400); assert.strictEqual((await pede('?conferir=ver&de=2026-12-01')).st, 400); assert.strictEqual((await pede('?conferir=ver&de=2026-12-09&ate=2026-12-01')).st, 400);
      let r = await pede('?conferir=ver&de=2026-12-01&ate=2026-12-20'); assert.deepStrictEqual([r.j.copias.length, r.j.casos.length, b.hist.length], [1, 1, 4]);
      r = await pede('?conferir=gravar&de=2026-12-01&ate=2026-12-20'); assert.deepStrictEqual([r.j.tirou.tiradas, b.hist.length, Object.keys(hc).length], [1, 3, 0]);
      await V.daEmpresa({ empresa: 'amb', CACHE_DIR: dir }).rodar({}); r = await pede(''); assert.strictEqual(r.j.casos.length, 1);
      const post = (x, h) => pede('', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h || { 'x-admin-key': process.env.ADMIN_KEY }), body: JSON.stringify(x) });
      assert.strictEqual((await post({ ciente: r.j.casos[0].chave }, {})).st, 404); assert.strictEqual((await post({ ciente: 'nada' })).st, 404); assert.strictEqual((await post({ ciente: r.j.casos[0].chave })).j.casos.length, 0);
    } finally { srv.close(); } }
  console.log('✓ teste-vigia-vendas: a porta da troca, o vigia da madrugada, a rota e o aviso — três empresas');
})().catch((e) => { console.error(e); process.exit(1); });
