'use strict';
/* 01/01/2027 — GPT GD05 (docs/AUDITORIA-GPT-2027-01.md, D05): a lista do período longo repetia ou perdia pedido entre páginas (venda nova no meio), parava em 80 mil linhas calada, e entregava pedido pela
   metade quando o banco corta a resposta em 1.000 linhas. Roda a ROTA de produção (/historico-linhas) das três empresas contra um banco de mentira que obedece ao que o PostgREST obedece: filtro, ordem,
   id maior que, limite, teto de linhas por resposta e o total no Content-Range. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'hist-pag-')); let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const B = { linhas: [], teto: 1000, conta: true, antes: null, pediu: [], trocas: [], leuTrocas: 0 };   /* o banco */
const banco = async (url, op) => {
  if (String(url).includes('/vendas_historico_trocas?')) { B.leuTrocas++; const t = B.trocas; if (t === 'sem tabela') return { ok: false, status: 404, json: async () => ({}) }; if (t === 'caiu') return { ok: false, status: 503, json: async () => ({}) }; return { ok: true, status: 200, json: async () => t.map((lote) => ({ lote })) }; }
  const u = new URL(url), s = u.searchParams, n = B.pediu.push(String(url)); if (B.antes) { const r = B.antes(n, s); if (r) return r; }
  assert.ok(!s.has('offset'), 'não pode pular por número de linha'); assert.strictEqual(s.get('order'), 'id.asc'); assert.match(s.get('select'), /^id,numero_pedido/);
  const dia = s.getAll('data_venda').map((v) => v.split('.')), nums = s.get('numero_pedido'), or = (s.get('or') || '').includes('ilike') ? s.get('or') : null, semNum = (s.get('or') || '') === '(numero_pedido.is.null,numero_pedido.eq."")', termo = or && /\*(.*?)\*/.exec(or), dentro = nums && /^in\.\((.*)\)$/.exec(nums), set = dentro && new Set(dentro[1].match(/"(?:[^"\\]|\\.)*"|[^,]+/g).map((x) => (x[0] === '"' ? JSON.parse(x) : x)));
  const campo = (l, c) => String(l[c] || '').toLowerCase(), casa = (l) => !or || ['numero_pedido', 'numero_loja', 'sku', 'descricao'].some((c) => or.includes(c + '.ilike.') && campo(l, c).includes(termo[1].toLowerCase()));
  const todas = B.linhas.filter((l) => dia.every(([op, v]) => (op === 'gte' ? l.data_venda >= v : l.data_venda <= v)) && (!s.get('canal') || 'eq.' + l.canal === s.get('canal')) && (!nums || (nums === 'is.null' ? l.numero_pedido === null : set.has(l.numero_pedido))) && (!semNum || l.numero_pedido === null || l.numero_pedido === '') && casa(l)).sort((a, b) => a.id - b.id);
  const de = s.get('id') ? Number(s.get('id').replace('gt.', '')) : 0, resto = todas.filter((l) => l.id > de), sai = resto.slice(0, Math.min(+s.get('limit'), B.teto));
  return { ok: true, status: 200, headers: { get: (h) => (h === 'content-range' && B.conta && op && op.headers && op.headers.Prefer === 'count=exact' ? '0-' + (sai.length - 1) + '/' + resto.length : null) }, json: async () => sai.map((l) => Object.fromEntries(s.get('select').split(',').map((c) => [c, l[c]]))) };
};
require.cache[require.resolve('node-fetch')] = { id: 'node-fetch', filename: 'node-fetch', loaded: true, exports: banco }; process.env.ADMIN_KEY = 'chave-teste';
let _id = 1; const L = (n, o) => Object.assign({ id: _id++, numero_pedido: n, numero_loja: 'L' + n, canal: 'ml', data_venda: '2026-12-01', sku: 'P', descricao: 'martelo', quantidade: 1, valor_produto: 100, valor_nota: 100, custo: 40, imposto: 10, frete_vendedor: 5, comissao: 10, margem: 35, uf: 'SP', comissao_fonte: 'real', frete_fonte: 'real' }, o);
const cheio = (peds, itens) => { const l = []; for (let i = 0; i < peds; i++) for (let k = 0; k < (itens || 1); k++) l.push(L(String(100000 + i), { sku: 'P' + k })); return l; };
const zera = (linhas, o) => { Object.assign(B, { linhas, teto: 1000, conta: true, antes: null, pediu: [], trocas: [], leuTrocas: 0 }, o); };

(async () => {
  for (const [emp, pasta, arq] of [['good', 'good-checkout-offline', 'historico-good'], ['amb', 'amb-checkout-offline', 'amb-historico'], ['girassol', 'girassol-backup-offline', 'historico']]) {
    const monta = () => { const dir = fs.mkdtempSync(path.join(TMP, emp + '-')), cache = {}; let resp = null;
      const h = require('../' + pasta + '/' + arq).rotasHistorico({ validarSessao: () => null, supaCfg: () => ({ url: 'https://supa.test', key: 'k' }), histCache: cache, CACHE_DIR: dir, json: (r, st, o) => { resp = { st, o }; } });
      const ler = async (pg, mais) => { resp = null; await h({ method: 'GET', headers: {} }, {}, new URL('http://x/' + pasta + '/historico-linhas?k=chave-teste&de=2026-01-01&ate=2026-12-31&lim=200&pagina=' + pg + (mais || ''))); return resp.o; }; return Object.assign(ler, { cache }); };
    const nums = (...rs) => rs.flatMap((r) => r.pedidos.map((p) => p.numero)), unicos = (l) => new Set(l).size;
    /* uma venda nova (e mais nova que todas) entra entre a página 1 e a 2 */
    { zera(cheio(201)); const ler = monta(), a = await ler(1); B.linhas.push(L('999999', { data_venda: '2026-12-31' })); const b = await ler(2), l = nums(a, b);
      assert.deepStrictEqual([a.ok, a.total_pedidos, a.total_paginas, a.pedidos.length, b.pedidos.length, l.length, unicos(l), a.versao === b.versao], [true, 201, 2, 200, 1, 201, 201, true], emp); assert.ok(a.versao && !l.includes('999999'), 'a nova entra no próximo índice, não no meio deste');
      assert.ok(B.pediu.every((u) => u.includes('empresa=eq.' + (emp === 'amb' ? 'amb' : emp))), B.pediu[0]); }
    /* 200 pedidos de seis itens, com o banco cortando em 1.000 (e em 500): nenhum sai pela metade */
    for (const o of [{}, { teto: 500 }, { conta: false }]) { zera(cheio(200, 6), o); const a = await monta()(1); assert.deepStrictEqual([a.pedidos.length, a.pedidos.every((p) => p.un === 6 && p.vprod === 600), a.total_pedidos], [200, true, 200], emp + ' ' + JSON.stringify(o)); assert.deepStrictEqual(a.pedidos[0].itens.map((i) => i.sku), ['P5', 'P4', 'P3', 'P2', 'P1', 'P0']); }
    /* o índice não para em 80 mil; passou do teto, diz */
    if (emp === 'good') { zera(cheio(80001)); const a = await monta()(401); assert.deepStrictEqual([a.total_pedidos, a.pagina, a.pedidos.length], [80001, 401, 1]); }
    { zera(cheio(3)); B.antes = () => ({ ok: true, status: 200, headers: { get: () => '0-2/200001' }, json: async () => [] }); const ler = monta(), a = await ler(1); assert.ok(a.ok === false && /mais de 200 mil itens vendidos: escolha um período menor/.test(a.erro), JSON.stringify(a)); assert.deepStrictEqual(Object.keys(ler.cache), []); assert.strictEqual(B.pediu.length, 1); }
    /* a ordem: o dia mais novo em cima; o pedido com linha em dois dias aparece uma vez, no dia mais novo; as vendas sem número, num grupo só, inteiro */
    { zera([L('10', { data_venda: '2026-12-01' }), L('11', { data_venda: '2026-12-03' }), L('10', { data_venda: '2026-12-05', sku: 'Q' }), L(null, { data_venda: '2026-11-01' }), L('12', { data_venda: '2026-12-03' }), L(null, { data_venda: '2026-11-09' }), L('a "b",c', { data_venda: '2026-10-01' })]); const a = await monta()(1);
      assert.deepStrictEqual(a.pedidos.map((p) => [p.numero, p.un]), [['10', 2], ['12', 1], ['11', 1], ['(sem número)', 2], ['a "b",c', 1]], emp); assert.strictEqual(a.total_pedidos, 5); }
    { zera([L(null)]); const a = await monta()(1); assert.deepStrictEqual(nums(a), ['(sem número)']); } { zera([]); const a = await monta()(3); assert.deepStrictEqual([a.ok, a.pedidos, a.total_pedidos, a.total_paginas, a.pagina], [true, [], 0, 1, 1]); }
    /* Codex #2742: a linha mais nova do pedido vem primeiro (o dia, a loja e o canal do pedido são os dela), e a venda com o número vazio entra no grupo das sem número */
    { zera([L('10', { data_venda: '2026-12-01', sku: 'Z', numero_loja: 'velha' }), L('10', { data_venda: '2026-12-05', sku: 'A', numero_loja: 'nova' }), L('10', { data_venda: '2026-12-05', sku: 'B', numero_loja: 'nova' })]); const p = (await monta()(1)).pedidos[0]; assert.deepStrictEqual([p.data, p.numero_loja, p.itens.map((i) => i.sku)], ['2026-12-05', 'nova', ['B', 'A', 'Z']], emp); }
    for (const ns of [[null, ''], ['', ''], ['']]) { zera(ns.map((n) => L(n)).concat(L('5'))); const a = await monta()(1); assert.deepStrictEqual([a.ok, a.pedidos.map((p) => [p.numero, p.un])], [true, [['5', 1], ['(sem número)', ns.length]]], emp + ' ' + JSON.stringify(a).slice(0, 200)); }
    /* o período trocado inteiro no meio da leitura (ids novos): um pedido de 1.500 itens, achado pela busca, vinha com 2.000 (mil dos velhos e mil dos novos) */
    for (const [trocas, certo] of [[['a'], true], ['sem tabela', false], ['caiu', false]]) { zera(cheio(1, 1500), { trocas }); let uma = true; B.antes = (n, s) => { if (uma && s.get('numero_pedido') && s.get('id')) { uma = false; B.linhas = cheio(1, 1500); if (Array.isArray(trocas)) B.trocas = ['b', 'a']; } }; B.conta = false;
      const ler = monta(), a = await ler(1, '&q=martelo'); assert.strictEqual(a.pedidos[0].un, certo ? 1500 : 2500, emp + ': ' + JSON.stringify(trocas)); if (certo) assert.strictEqual((await ler(1, '&q=martelo')).versao, a.versao); }
    { zera(cheio(3), { trocas: ['a'] }); const ler = monta(), a = await ler(1); B.trocas = ['b', 'a']; await new Promise((r) => setTimeout(r, 3)); const b = await ler(1); assert.ok(b.ok && a.versao !== b.versao, 'trocou entre uma página e outra: o índice é refeito'); let k = 0; B.trocas = { map: (f) => ['x' + k++].map(f) }; B.antes = () => null; const c = await ler(1); assert.ok(c.ok === false && /sendo regravadas agora/.test(c.erro), JSON.stringify(c).slice(0, 200)); }
    { zera(cheio(3), { trocas: ['a'] }); const ler = monta(), a = await ler(1); B.trocas = 'caiu'; await new Promise((r) => setTimeout(r, 3)); const b = await ler(1); assert.deepStrictEqual([b.ok, b.versao], [true, a.versao], 'não deu pra ler o registro: não quer dizer que trocou'); }
    /* trocado enquanto o ÍNDICE era lido: a busca contaria os pedidos velhos que sumiram */
    { zera(cheio(1500), { trocas: ['a'], conta: false }); let uma = true; B.antes = (n, s) => { if (uma && s.get('id')) { uma = false; B.trocas = ['b', 'a']; B.linhas = cheio(1500).map((l, i) => Object.assign(l, { numero_pedido: i < 500 ? 'novo' + i : l.numero_pedido })); } }; const a = await monta()(1, '&q=martelo'); assert.deepStrictEqual([a.ok, a.total_pedidos], [true, 1500], emp + ': ' + JSON.stringify(a).slice(0, 150)); }
    /* o pedido mudou depois do índice (ganhou item, perdeu item, sumiu): refaz o índice e responde o de agora, com outra versão */
    for (const muda of [() => B.linhas.push(L('100000', { sku: 'NOVO' })), () => B.linhas.splice(B.linhas.findIndex((l) => l.numero_pedido === '100000'), 1), () => { B.linhas = B.linhas.filter((l) => l.numero_pedido !== '100000'); }]) {
      zera(cheio(5, 2)); const ler = monta(), a = await ler(1); await new Promise((r) => setTimeout(r, 3)); muda(); const b = await ler(1), un = (r) => (r.pedidos.find((p) => p.numero === '100000') || { un: 0 }).un, real = B.linhas.filter((l) => l.numero_pedido === '100000').length;
      assert.deepStrictEqual([un(a), un(b), b.total_pedidos, a.versao !== b.versao], [2, real, real ? 5 : 4, true], emp); }
    /* regravando sem parar: incompleto, e nada fica guardado */
    { zera(cheio(5, 2)); const ler = monta(); B.antes = (n, s) => { if (s.get('numero_pedido')) B.linhas.push(L('100001')); }; const a = await ler(1); assert.ok(a.ok === false && /INCOMPLETA: as vendas do período estão sendo regravadas agora — tente de novo/.test(a.erro), JSON.stringify(a)); assert.strictEqual(B.pediu.length, 4, 'índice e página, duas vezes'); B.antes = null; assert.strictEqual((await ler(1)).ok, true); }
    /* linha apagada no meio da leitura do índice: as outras não se deslocam; o total não fecha, e lê de novo */
    { zera(cheio(2500)); let uma = true; B.antes = (n) => { if (n === 2 && uma) { uma = false; B.linhas.splice(0, 1); } }; const ler = monta(), l = []; for (let p = 1; p <= 13; p++) l.push(...nums(await ler(p))); assert.deepStrictEqual([l.length, unicos(l)], [2499, 2499], emp); }
    /* as linhas ainda não lidas somem enquanto lê, sempre: diz quanto veio, em vez de responder com o que deu */
    { zera(cheio(2500)); B.antes = (n, s) => { if (s.get('id')) B.linhas.pop(); }; const a = await monta()(1); assert.ok(a.ok === false && /INCOMPLETA: vieram 24\d\d de 24\d\d linhas|INCOMPLETA: vieram 24\d\d de 2500 linhas/.test(a.erro), JSON.stringify(a).slice(0, 300)); }
    /* página que falha no meio: nada pela metade */
    { zera(cheio(1500)); B.antes = (n) => (n === 2 ? { ok: false, status: 503, json: async () => ({}) } : null); const ler = monta(), a = await ler(1); assert.ok(a.ok === false && /HTTP 503 na página 2/.test(a.erro), a.erro); assert.deepStrictEqual(Object.keys(ler.cache), []); }
    /* o canal vale no índice e nas linhas */
    { zera([L('1'), L('2', { canal: 'shopee' }), L('2', { canal: 'ml' })]); const a = await monta()(1, '&canal=ml'); assert.deepStrictEqual(a.pedidos.map((p) => [p.numero, p.un]), [['2', 1], ['1', 1]]); }
    /* a busca: o pedido vem inteiro, mesmo casando só um item, e mais de 1.000 achados não são cortados */
    { zera(cheio(1300, 2).concat(L('7', { sku: 'SERROTE', descricao: 'serrote' }), L('7', { sku: 'OUTRO', descricao: 'x' }))); const ler = monta(), a = await ler(1, '&q=serrote'), b = await ler(1, '&q=martelo'), c = await ler(1, '&q=L100007'), d = await ler(1, '&q=naoexiste');
      assert.deepStrictEqual([a.pedidos.map((p) => [p.numero, p.un]), a.filtrado, b.total_pedidos, b.pedidos.every((p) => p.un === 2), nums(c), d.pedidos, d.total_pedidos], [[['7', 2]], true, 1300, true, ['100007'], [], 0], emp); }
  }
  _fim = true; console.log('ok — a lista do período longo: pedido não repete nem some entre páginas, vem inteiro com o banco cortando a resposta, e o que não fecha é dito (nas três empresas)');
})().catch((e) => { console.error('FALHOU:', e); process.exitCode = 1; });
