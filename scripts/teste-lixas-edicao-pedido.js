'use strict';
/* 28/12/2026 — LIXAS A COMBINAR: A EDIÇÃO DO PEDIDO NO BLING (auditoria do Codex, A170, A171, A174, A176 e A177).
   O robô troca a linha "A COMBINAR" pelos grãos que o cliente escolheu, e a nota sai em seguida. Antes: mexia no primeiro de dois pedidos com o mesmo número; trocava o item de um pedido
   que já tinha sido arrumado; mudava o valor de um desconto em percentual; deixava passar um centavo; e, sem conseguir conferir, gravava de novo por cima.
   A peça de produção (lixas-combinar/blingPedidos) com um Bling de mentira que guarda o pedido e refaz o total como o de verdade. Números inventados. */
const assert = require('assert'), fs = require('fs'), path = require('path');
Object.assign(process.env, { LIXAS_BLING_PAUSA_MS: '0', LIXAS_CONFERIR_ESPERA_MS: '0' });
const raiz = path.join(__dirname, '..'), tk = require.resolve('../lixas-combinar/tokenManager');
let B = null; require.cache[tk] = { id: tk, filename: tk, loaded: true, exports: { fetchComRetry: (u, o) => B.rede(new URL(u), o || {}) } };
const P = require('../lixas-combinar/blingPedidos'), calado = () => {}; for (const m of ['log', 'warn']) { const v = console[m]; console[m] = (t, ...a) => (/^\[blingPedidos\]/.test(String(t)) ? calado() : v(t, ...a)); }
const r2 = (v) => Math.round((v + 1e-9) * 100) / 100, copia = (x) => JSON.parse(JSON.stringify(x));
const SKU = 'A-COMBINAR-100-lisa-180mm', LINHA = (o) => Object.assign({ id: 1, produto: { id: 10 }, codigo: SKU, descricao: '100 X Lixas GRÃO:A COMBINAR', unidade: 'KIT', quantidade: 1, valor: 200 }, o);
const GRAOS = [['80', 101], ['100', 102], ['120', 103]].map(([grao, id]) => ({ grao, id_bling: id, sku: '10-lisa-180mm-' + grao, estoque_lixas: 5000 }));
/* o total como o Bling faz: produtos − desconto (em reais ou em %) + outras despesas + frete */
const total = (p) => { const s = p.itens.reduce((t, i) => t + r2(i.valor * i.quantidade), 0), d = p.desconto || {}; return r2(s - (d.unidade === 'PERCENTUAL' ? r2(s * d.valor / 100) : Number(d.valor || 0)) + Number(p.outrasDespesas || 0) + Number((p.transporte || {}).frete || 0)); };
const pedido = (o) => { const p = Object.assign({ id: 7001, numero: 501, numeroLoja: 'V1', data: '2026-12-10', situacao: { id: 6 }, itens: [LINHA()], desconto: { valor: 0, unidade: 'REAL' }, outrasDespesas: 0, transporte: { frete: 0 }, parcelas: [], observacoesInternas: '' }, o); p.total = total(p); if (!o || !o.parcelas) p.parcelas = [{ id: 1, valor: p.total }]; return p; };
const outroPedido = (i) => ({ id: 9000 + i, numero: i, numeroLoja: 'X' + i, situacao: { id: 6 } });
/** o Bling: `lista` = as páginas da listagem (sem ela, uma página com os pedidos do banco) */
function bling(pedidos, o = {}) {
  const banco = new Map(pedidos.map((p) => [p.id, copia(p)])), b = { banco, puts: [], idas: [], leituras: 0 }, resp = (st, c) => ({ ok: st < 300, status: st, text: async () => JSON.stringify(c) });
  b.rede = async (u, op) => {
    const m = op.method, id = Number(u.pathname.split('/').pop()); b.idas.push(m + ' ' + u.pathname.replace('/Api/v3', '') + (u.searchParams.get('pagina') ? '?p' + u.searchParams.get('pagina') : ''));
    if (u.pathname.endsWith('/pedidos/vendas')) { const pg = Number(u.searchParams.get('pagina')), l = o.lista ? o.lista(pg, banco) : pg === 1 ? [...banco.values()] : []; return l && l.http ? resp(l.http, {}) : resp(200, l && l.cru ? l.cru : { data: l || [] }); }
    if (m === 'PUT') { const c = JSON.parse(op.body); b.puts.push(c); if (o.put) { const r = o.put(b.puts.length, c); if (r) return resp(r, { error: {} }); } if (!(o.naoPega && o.naoPega(b.puts.length))) { const novo = Object.assign(copia(c), { id }); novo.total = total(novo); banco.set(id, novo); if (o.depoisDoPut) o.depoisDoPut(novo, b.puts.length); } return resp(200, { data: { id } }); }
    b.leituras++; const f = o.ler && o.ler(b.leituras, b.puts.length, banco.get(id)); if (f instanceof Error) throw f; if (f) return typeof f === 'number' ? resp(f, {}) : resp(200, f);
    return banco.has(id) ? resp(200, { data: copia(banco.get(id)) }) : resp(404, {});
  };
  return (B = b);
}
const edita = (o) => P.editarPedidoComGraos(Object.assign({ orderId: 'V1', graosEscolhidos: [{ grao: '100', quantidade: 100 }], graosDisponiveis: GRAOS, unidadesPorPacote: 10, descricaoBase: '7 polegadas Lisa', dataVenda: '2026-12-10', skuACombinar: SKU }, o));
const itens = (b, id = 7001) => b.banco.get(id).itens.map((i) => (i.codigo || '') + ' x' + i.quantidade).join(' + ');

(async () => {
  /* ═ o caminho certo: um item, dois grãos, frete e cupom; o total não muda e a volta é conferida ═ */
  let b = bling([pedido({ transporte: { frete: 15.9 }, desconto: { valor: 7.65, unidade: 'REAL' } })]), r = await edita({ graosEscolhidos: [{ grao: '80', quantidade: 30 }, { grao: '100', quantidade: 70 }] });
  assert.ok(r.ok && !r.jaEstava && r.pedidoId === 7001 && r.carrinho === false, JSON.stringify(r)); assert.strictEqual(itens(b), '10-lisa-180mm-80 x3 + 10-lisa-180mm-100 x7'); assert.deepStrictEqual([b.banco.get(7001).total, b.puts.length, b.leituras], [208.25, 1, 2]);
  /* carrinho: o outro item fica */
  b = bling([pedido({ itens: [LINHA({ valor: 78.9 }), LINHA({ id: 2, produto: { id: 55 }, codigo: 'LUVA', descricao: 'Luva', quantidade: 3, valor: 9.99 })] })]); r = await edita(); assert.ok(r.ok && r.carrinho, JSON.stringify(r)); assert.strictEqual(itens(b), 'LUVA x3 + 10-lisa-180mm-100 x10'); assert.strictEqual(b.banco.get(7001).total, 108.87);

  /* ═ A170 — uma venda só ═ */
  const cheia = (n, mais) => Array.from({ length: 100 - (mais ? 1 : 0) }, (_, i) => outroPedido(n * 1000 + i)).concat(mais || []);
  b = bling([pedido(), pedido({ id: 7002 })]); r = await edita(); assert.ok(!r.ok && r.etapa === 'duplicado' && /2 pedidos.*7001, 7002/.test(r.erro), JSON.stringify(r)); assert.strictEqual(b.puts.length, 0, 'na mesma página');
  b = bling([pedido(), pedido({ id: 7002 })], { lista: (pg, bc) => (pg === 1 ? cheia(1, [bc.get(7001)]) : pg === 2 ? [bc.get(7002)] : []) }); r = await edita(); assert.ok(r.etapa === 'duplicado' && !b.puts.length, 'na página seguinte: ' + JSON.stringify(r));
  b = bling([pedido(), pedido({ id: 7002 })], { lista: (pg, bc) => (pg === 1 ? cheia(1, [bc.get(7001)]) : pg === 2 ? [bc.get(7001)] : []) }); r = await edita(); assert.ok(r.ok, 'o mesmo pedido em duas páginas é um só: ' + JSON.stringify(r));
  /* o cancelado não disputa com o que vale; só o cancelado, não edita */
  b = bling([pedido({ situacao: { id: 12 } }), pedido({ id: 7002 })]); r = await edita(); assert.ok(r.ok && r.pedidoId === 7002, JSON.stringify(r)); b = bling([pedido({ situacao: { id: 12 } })]); r = await edita(); assert.ok(r.etapa === 'validar_status' && !b.puts.length);
  /* não deu pra ler tudo: não escreve, e não diz que o pedido não existe */
  for (const [caso, l] of [['erro na página 2', (pg, bc) => (pg === 1 ? cheia(1, [bc.get(7001)]) : { http: 503 })], ['resposta sem a lista', (pg, bc) => (pg === 1 ? cheia(1, [bc.get(7001)]) : { cru: { ok: 1 } })], ['passou do teto', (pg, bc) => (pg === 1 ? cheia(1, [bc.get(7001)]) : cheia(pg))]]) { b = bling([pedido()], { lista: l }); r = await edita(); assert.ok(!r.ok && r.etapa === 'buscar' && /não li|nao li/.test(r.erro) && !b.puts.length, caso + ': ' + JSON.stringify(r)); }
  b = bling([], { lista: (pg) => cheia(pg) }); r = await P.buscarPedidoPorOrderId('V1'); assert.ok(!r.ok && r.incompleta && !/Nenhum pedido/.test(r.erro)); b = bling([], { lista: () => ({ http: 500 }) }); r = await P.buscarPedidoPorOrderId('V1'); assert.ok(!r.ok && /HTTP 500/.test(r.erro)); b = bling([], { lista: () => ({ cru: {} }) }); assert.ok(/sem a lista/.test((await P.buscarPedidoPorOrderId('V1')).erro)); b = bling([]); assert.ok(/Nenhum pedido encontrado/.test((await P.buscarPedidoPorOrderId('V1')).erro));
  /* quem só consulta para no primeiro: não gasta a cota */
  b = bling([pedido()], { lista: (pg, bc) => cheia(pg, pg === 2 ? [bc.get(7001)] : null) }); r = await P.buscarPedidoPorOrderId('V1'); assert.ok(r.ok && r.pedidoId === 7001 && !r.aviso && !('incompleta' in r) && b.idas.length === 2, JSON.stringify([r.incompleta, b.idas]));

  /* ═ A171 — a linha certa ═ */
  b = bling([pedido({ itens: [LINHA({ codigo: 'OUTRO', descricao: 'Politriz', produto: { id: 77 } })] })]); r = await edita(); assert.ok(!r.ok && r.etapa === 'item' && /1x OUTRO/.test(r.erro) && !b.puts.length, JSON.stringify(r)); r = await edita({ trocaManual: true, graosDaFamilia: GRAOS }); assert.ok(r.etapa === 'item' && !b.puts.length, 'nem com gente clicando');
  b = bling([pedido({ itens: [] })]); r = await edita(); assert.ok(r.etapa === 'item' && /nao mostrou os itens/.test(r.erro) && !b.puts.length);
  /* o anúncio que não tem "A COMBINAR" no nome: pelo SKU. E o que tem, com acento, sem o SKU */
  b = bling([pedido({ itens: [LINHA({ codigo: '100-AE-8F-180mm-KIT97', descricao: '100 lixas' })] })]); r = await edita({ skuACombinar: ' 100-ae-8f-180mm-kit97' }); assert.ok(r.ok, JSON.stringify(r)); b = bling([pedido({ itens: [LINHA({ codigo: 'X1', descricao: 'Lixas grão À COMBINAR' })] })]); assert.ok((await edita({ skuACombinar: null })).ok);
  /* repetir a mesma escolha: nada é gravado, e segue pra nota */
  b = bling([pedido()]); await edita({ graosEscolhidos: [{ grao: '80', quantidade: 30 }, { grao: '100', quantidade: 70 }] }); const antes = copia(b.banco.get(7001)); r = await edita({ graosEscolhidos: [{ grao: '100', quantidade: 70 }, { grao: '80', quantidade: 30 }] });
  assert.ok(r.ok && r.jaEstava && r.pedidoId === 7001 && r.numero === 501 && !r.dryRun, JSON.stringify(r)); assert.deepStrictEqual([b.puts.length, b.banco.get(7001)], [1, antes]); assert.deepStrictEqual([r.rateio.linhas.length, r.rateio.somaSubtotais, r.rateio.totalLixas], [2, 200, 100]); assert.strictEqual((await edita({ graosEscolhidos: [{ grao: '100', quantidade: 70 }, { grao: '80', quantidade: 30 }], dryRun: true })).dryRun, true);
  /* outra escolha por cima da que já está: o automático não troca, nem quando a nova contém a velha */
  for (const g of [[['100', 100]], [['80', 30], ['100', 60], ['120', 10]], [['80', 30]], [['80', 40], ['100', 60]]]) { r = await edita({ graosEscolhidos: g.map(([grao, quantidade]) => ({ grao, quantidade })) }); assert.ok(!r.ok && r.etapa === 'item' && b.puts.length === 1, JSON.stringify(g) + JSON.stringify(r)); }
  /* com gente clicando, o pedido de um item troca de grão, com o mesmo total */
  b = bling([pedido()]); await edita(); r = await edita({ graosEscolhidos: [{ grao: '120', quantidade: 100 }] }); assert.ok(r.etapa === 'item' && b.puts.length === 1); r = await edita({ graosEscolhidos: [{ grao: '120', quantidade: 100 }], graosDisponiveis: GRAOS.slice(2), graosDaFamilia: GRAOS, trocaManual: true }); assert.ok(r.ok && !r.jaEstava, JSON.stringify(r)); assert.deepStrictEqual([itens(b), b.banco.get(7001).total], ['10-lisa-180mm-120 x10', 200]);
  /* no carrinho, repetir também não regrava; e duas linhas a combinar é com gente */
  b = bling([pedido({ itens: [LINHA(), LINHA({ id: 2, produto: { id: 55 }, codigo: 'LUVA', descricao: 'Luva', valor: 9.99 })] })]); await edita(); r = await edita(); assert.ok(r.ok && r.jaEstava && r.carrinho && b.puts.length === 1, JSON.stringify(r)); b = bling([pedido({ itens: [LINHA(), LINHA({ id: 2 })] })]); r = await edita(); assert.ok(r.etapa === 'carrinho' && !b.puts.length);

  /* ═ A174 — o desconto em percentual ═ */
  const tres = [{ grao: '80', quantidade: 10 }, { grao: '100', quantidade: 10 }, { grao: '120', quantidade: 10 }];
  for (const [valor, desconto, frete, liquido] of [[200, 10, 0, 180], [200, 10, 23.45, 203.45], [100, 10, 0, 90], [78.9, 7.5, 12.3, 85.28]]) {
    b = bling([pedido({ itens: [LINHA({ valor })], desconto: { valor: desconto, unidade: 'PERCENTUAL' }, transporte: { frete } })]); assert.strictEqual(b.banco.get(7001).total, liquido); r = await edita({ graosEscolhidos: tres }); assert.ok(r.ok, JSON.stringify([valor, r])); assert.strictEqual(b.banco.get(7001).total, liquido, 'o cliente paga o mesmo: ' + valor);
    b = bling([pedido({ itens: [LINHA({ valor }), LINHA({ id: 2, produto: { id: 55 }, codigo: 'LUVA', descricao: 'Luva', valor: 50 })], desconto: { valor: desconto, unidade: 'PERCENTUAL' }, transporte: { frete } })]); const t = b.banco.get(7001).total; r = await edita({ graosEscolhidos: tres }); assert.ok(r.ok && b.banco.get(7001).total === t, 'no carrinho: ' + JSON.stringify(r)); }
  b = bling([pedido({ desconto: { valor: 10, unidade: 'PERCENTUAL' } })]); await edita({ graosEscolhidos: tres }); assert.deepStrictEqual(b.puts[0].desconto, { valor: 20.01, unidade: 'REAL' }); b = bling([pedido({ desconto: { valor: 10, unidade: 'PERCENTUAL' } })]); await edita(); assert.deepStrictEqual(b.puts[0].desconto, { valor: 10, unidade: 'PERCENTUAL' }, 'sem centavo pra acertar, fica como veio');
  b = bling([pedido({ desconto: { valor: 7.65 } })]); await edita({ graosEscolhidos: tres }); assert.deepStrictEqual(b.puts[0].desconto, { valor: 7.66, unidade: 'REAL' }, 'o cupom em reais soma o centavo');

  /* ═ A176 e A177 — a conferência ═ */
  const muda = (campo, v) => ({ depoisDoPut: (p, n) => { if (n === 1) p[campo] = v(p[campo]); } });
  for (const v of [0.01, -0.01]) for (const its of [[LINHA({ valor: 10 })], [LINHA({ valor: 5 }), LINHA({ id: 2, produto: { id: 55 }, codigo: 'LUVA', descricao: 'Luva', valor: 5 })]]) { b = bling([pedido({ itens: its })], muda('total', (t) => t + v)); r = await edita(); assert.ok(!r.ok && r.etapa === 'validar_total' && /RESTAURADO/.test(r.erro), v + ' ' + JSON.stringify(r)); assert.strictEqual(b.puts.length, 2); assert.ok(/A-COMBINAR/.test(itens(b)), 'voltou ao original'); }
  /* a leitura falhou: não sabe. Não grava de novo, e a próxima tentativa acha o pedido pronto */
  for (const f of [503, new Error('socket hang up'), { data: null }, { data: { itens: [], total: null } }]) { b = bling([pedido()], { ler: (n, puts) => (puts ? f : null) }); r = await edita(); assert.ok(!r.ok && r.incerto && r.etapa === 'conferir' && r.pedidoId === 7001 && /NAO mexi de novo/.test(r.erro), String(f) + JSON.stringify(r)); assert.deepStrictEqual([b.puts.length, b.leituras], [1, 5]); B = bling([...b.banco.values()]); r = await edita(); assert.ok(r.ok && r.jaEstava && !B.puts.length); }
  /* a 1ª leitura falha, ou ainda vem a de antes: insiste, e dá certo */
  b = bling([pedido()], { ler: (n) => (n === 2 ? 503 : null) }); assert.ok((await edita()).ok); b = bling([pedido()], { ler: (n) => (n === 2 || n === 3 ? { data: pedido() } : null) }); r = await edita(); assert.ok(r.ok && b.puts.length === 1, JSON.stringify(r));
  /* alguém mexeu no intervalo: não desfaz o que a pessoa fez */
  for (const mexe of [(p) => { p.itens.push(LINHA({ produto: { id: 88 }, codigo: 'BRINDE', valor: 1 })); }, (p) => { p.itens.push(LINHA({ produto: { id: 88 }, codigo: 'BRINDE', valor: 0 })); }, (p) => { p.itens[0].quantidade = 9; }, (p) => { p.transporte.frete = 5; }, (p) => { p.desconto = { valor: 3, unidade: 'REAL' }; }, (p) => { p.outrasDespesas = 2; }, (p) => { p.itens[0].valor = 21; }, (p) => { p.itens[0].produto = { id: 101 }; p.itens[0].codigo = '10-lisa-180mm-80'; }]) { b = bling([pedido()], { depoisDoPut: (p, n) => { if (n === 1) { mexe(p); p.total = total(p); } } }); r = await edita(); assert.ok(!r.ok && r.etapa === 'conferir' && /pode ter sido mexido/.test(r.erro) && b.puts.length === 1, mexe + JSON.stringify(r)); }
  /* aceitou e não gravou; a volta que falha, e a que não deu pra conferir */
  b = bling([pedido()], { naoPega: () => true }); r = await edita(); assert.ok(!r.ok && /continua como estava/.test(r.erro) && b.puts.length === 1, JSON.stringify(r));
  b = bling([pedido()], Object.assign(muda('total', (t) => t + 1), { put: (n) => (n === 2 ? 500 : 0) })); r = await edita(); assert.ok(/NAO PODE SER RESTAURADO/.test(r.erro), r.erro); b = bling([pedido()], Object.assign(muda('total', (t) => t + 1), { ler: (n, puts) => (puts === 2 ? 503 : null) })); r = await edita(); assert.ok(/nao consegui conferir/.test(r.erro) && !/RESTAURADO/.test(r.erro), r.erro); b = bling([pedido()], Object.assign(muda('total', (t) => t + 1), { naoPega: (n) => n === 2 })); r = await edita(); assert.ok(/NAO PODE SER RESTAURADO/.test(r.erro), 'a volta não pegou: ' + r.erro);
  b = bling([pedido()], { put: () => 400 }); r = await edita(); assert.ok(r.etapa === 'put' && r.status === 400 && b.puts.length === 1); b = bling([pedido()]); r = await edita({ dryRun: true }); assert.ok(r.dryRun && r.preview_body.itens.length === 1 && !b.puts.length);

  /* ═ dois kits no mesmo pedido ═ */
  { const S2 = 'A-COMBINAR-furo-125mm', G2 = [{ grao: '60', id_bling: 201, sku: '10-furo-125mm-60', estoque_lixas: 900 }], ped = () => pedido({ itens: [LINHA({ valor: 100 }), LINHA({ id: 2, codigo: S2, valor: 78.9 }), LINHA({ id: 3, produto: { id: 55 }, codigo: 'LUVA', descricao: 'Luva', valor: 9.99 })], desconto: { valor: 5, unidade: 'PERCENTUAL' } });
    const multi = (o) => P.editarPedidoComGraosMulti(Object.assign({ orderId: 'V1', dataVenda: '2026-12-10', kits: [{ skuACombinar: SKU, graosEscolhidos: tres, graosDisponiveis: GRAOS, unidadesPorPacote: 10, descricaoBase: 'a' }, { skuACombinar: S2, graosEscolhidos: [{ grao: '60', quantidade: 100 }], graosDisponiveis: G2, unidadesPorPacote: 10, descricaoBase: 'b' }] }, o));
    b = bling([ped()]); const t = b.banco.get(7001).total; r = await multi(); assert.ok(r.ok && !r.jaEstava, JSON.stringify(r)); assert.strictEqual(b.banco.get(7001).total, t); assert.strictEqual(itens(b), 'LUVA x1 + 10-lisa-180mm-80 x1 + 10-lisa-180mm-100 x1 + 10-lisa-180mm-120 x1 + 10-furo-125mm-60 x10');
    r = await multi(); assert.ok(r.ok && r.jaEstava && b.puts.length === 1); b.banco.get(7001).itens.pop(); r = await multi(); assert.ok(!r.ok && r.etapa === 'carrinho_multi' && b.puts.length === 1);
    b = bling([ped(), pedido({ id: 7002 })]); assert.strictEqual((await multi()).etapa, 'duplicado'); b = bling([ped()], muda('total', (x) => x - 0.01)); r = await multi(); assert.ok(/RESTAURADO/.test(r.erro) && b.puts.length === 2, r.erro); b = bling([ped()], { ler: (n, puts) => (puts ? 503 : null) }); r = await multi(); assert.ok(r.incerto && b.puts.length === 1); }

  /* as duas rotas do painel dizem qual é a linha, e só elas podem trocar o grão já montado */
  const IDX = fs.readFileSync(path.join(raiz, 'lixas-combinar', 'index.js'), 'utf8'), chamadas = IDX.split('bp.editarPedidoComGraos({').slice(1).map((x) => x.slice(0, x.indexOf('});'))); assert.strictEqual(chamadas.length, 2); for (const c of chamadas) assert.ok(/skuACombinar: v\.sku_a_combinar/.test(c) && /graosDaFamilia: graosResult\.graos_todos, trocaManual: true/.test(c), c);
  for (const f of ['fluxos.js', 'escada.js', 'index.js']) { const t = fs.readFileSync(path.join(raiz, 'auto-mensagens', f), 'utf8'); assert.ok(/skuACombinar: (venda|v)\.sku_a_combinar/.test(t) && !/trocaManual/.test(t), f); }
  console.log('✓ lixas a combinar: a edição do pedido acha uma venda só, a linha certa, não repete, mantém o desconto e confere ao centavo antes da nota');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
