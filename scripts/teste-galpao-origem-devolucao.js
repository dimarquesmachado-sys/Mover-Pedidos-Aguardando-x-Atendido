'use strict';
/* scripts/teste-galpao-origem-devolucao.js — 🧾 DE ONDE VEIO A DEVOLUÇÃO no 🚚 A guardar (21/12/2026 — o dono: "o q dá pra fazer
   de clicar em cima pra ver algum dado extra, seria se der, colocar o nome do cliente, alguma informação da origem tipo
   marketplace, se MLivre, Magalu, algo assim, NF de venda original, número do pedido"). O código de produção:
   A. lib/galpao-origem-devolucao — a pergunta ao serviço de Devoluções (a chave no cabeçalho, nunca no erro), só os seis campos
      combinados, e "não sei" (sem resposta, prazo, HTTP de erro, resposta fora do combinado, sem as variáveis) nunca vira "sem origem";
   B. a rota /guardar-origem (lib/checkout/rotas-galpao-entradas) — a sessão, só a nota de devolução que está na lista, a empresa
      desta montagem, os códigos de erro;
   C. a tela (lib/checkout/painel/guardar) — o botão só na nota de devolução (na mesma linha dos outros; também na removida e na
      toda guardada), o quadro com o canal, o pedido, a NF de venda e o cliente, o erro dito, fechar. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const OD = require('../lib/galpao-origem-devolucao');
const RE = require('../lib/checkout/rotas-galpao-entradas');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-origem-'));
const CHAVE = 'chave-de-teste-do-devolucoes-0123456789';
const UMA = { marketplace: 'ml', pedido: '2000012345678901', pedido_bling: '5521', nf_venda: '082001', nf_venda_serie: '1', cliente: 'Maria <b>da Silva' };

(async () => {
  /* ═══ A — a pergunta ao Devoluções ═══ */
  const idas = [];
  const rede = (resp) => async (u, o) => { idas.push([u, o]); const r = typeof resp === 'function' ? await resp() : resp; return { status: r.st == null ? 200 : r.st, json: async () => { if (r.quebra) throw new Error('json'); return r.j; } }; };
  const od = (resp, extra) => OD.criar(Object.assign({ url: 'https://dev.exemplo.com/qualquer/caminho?x=1', chave: '  ' + CHAVE + ' ', buscar: rede(resp), prazoMs: 30 }, extra || {}));
  let r = await od({ j: { ok: true, origens: { 77: [Object.assign({ buyer_id: '999', outra: 'coisa' }, UMA), { marketplace: null, cliente: '   ' }, { marketplace: 'shopee', pedido: 12345, cliente: 'x'.repeat(300) }] } } }).origemDe({ empresa: 'good', nota: '77' });
  assert.deepStrictEqual(r, { ok: true, origens: [UMA, { marketplace: 'shopee', pedido: '12345', pedido_bling: null, nf_venda: null, nf_venda_serie: null, cliente: 'x'.repeat(120) }] },
    'só os seis campos (o que veio a mais fica); a linha toda vazia não entra; o número vira texto; o texto comprido é cortado');
  assert.deepStrictEqual([idas[0][0], idas[0][1].method, idas[0][1].headers, JSON.parse(idas[0][1].body)],
    ['https://dev.exemplo.com/api/interno/origem-da-devolucao', 'POST', { 'Content-Type': 'application/json', 'x-admin-key': CHAVE }, { empresa: 'good', ids: ['77'] }],
    'a rota do serviço (só a origem da URL), a chave no cabeçalho (sem espaço nas pontas), a empresa e o id da nota no corpo');
  assert.ok(!idas[0][0].includes(CHAVE) && !idas[0][1].body.includes(CHAVE), 'a chave não vai na URL nem no corpo');
  assert.deepStrictEqual(await od({ j: { ok: true, origens: {} } }).origemDe({ empresa: 'good', nota: '77' }), { ok: true, origens: [] }, 'o Devoluções respondeu e não tem triagem: lista vazia');
  assert.deepStrictEqual(await od({ j: { ok: true, origens: { 78: [UMA] } } }).origemDe({ empresa: 'good', nota: '77' }), { ok: true, origens: [] }, 'a origem de OUTRA nota não serve pra esta');
  /* não sei — nunca "sem origem" */
  const NS = (p) => ({ ok: false, erro: 'não consegui perguntar ao Devoluções (' + p + ') — tente de novo' });
  for (const [resp, porque] of [[{ st: 500, j: { ok: false } }, 'HTTP 500'], [{ st: 403, j: { ok: false } }, 'a chave DEVOLUCOES_KEY foi recusada'], [{ st: 404, j: {} }, 'HTTP 404'],
    [{ j: null }, 'resposta fora do combinado'], [{ j: { ok: false, origens: {} } }, 'resposta fora do combinado'], [{ j: { ok: true } }, 'resposta fora do combinado'], [{ j: { ok: true, origens: [] } }, 'resposta fora do combinado'],
    [{ j: { ok: true, origens: { 77: 'x' } } }, 'resposta fora do combinado'], [{ j: { ok: true, origens: { 77: ['x'] } } }, 'resposta fora do combinado'], [{ quebra: true }, 'sem resposta'],
    [() => { throw new Error('ECONNRESET ' + CHAVE); }, 'sem resposta'], [() => new Promise(() => {}), 'passou do prazo']]) {
    r = await od(resp).origemDe({ empresa: 'good', nota: '77' });
    assert.deepStrictEqual(r, NS(porque), porque);
    assert.ok(!JSON.stringify(r).includes(CHAVE), 'a chave nunca vai no erro');
  }
  /* sem as variáveis: dito, e nada é pedido */
  const n0 = idas.length;
  for (const cfg of [{ url: '', chave: CHAVE }, { url: 'https://dev.exemplo.com', chave: '   ' }, { url: 'ftp://dev.exemplo.com', chave: CHAVE }, { url: 'não é url', chave: CHAVE }, {}]) {
    r = await OD.criar(Object.assign({ buscar: rede({ j: {} }) }, cfg)).origemDe({ empresa: 'good', nota: '77' });
    assert.deepStrictEqual(r, { ok: false, sem_config: true, erro: 'falta ligar este serviço ao de Devoluções (as variáveis DEVOLUCOES_URL e DEVOLUCOES_KEY)' }, JSON.stringify(cfg));
  }
  for (const o of [{ empresa: 'good', nota: '7a' }, { empresa: 'good', nota: '' }, { empresa: '', nota: '77' }, { empresa: 'good' }, null]) assert.deepStrictEqual(await od({ j: {} }).origemDe(o), { ok: false, erro: 'nota inválida' });
  assert.strictEqual(idas.length, n0, 'sem as variáveis, ou com a nota inválida, nada é pedido');

  /* ═══ B — a rota ═══ */
  const cache = path.join(dir, 'rota'); fs.mkdirSync(cache);
  const it = (cfop) => [{ codigo: 'P', descricao: 'P', quantidade: 1, cfop }];
  fs.writeFileSync(path.join(cache, 'galpao-entradas.json'), JSON.stringify({ atualizado_em: '2026-12-21T12:00:00.000Z', notas: {
    77: { numero: '082738', serie: '1', data_emissao: '2026-12-21 10:00:00', tipo: 'devolucao', cfops: ['1202'], itens: it('1202'), lida_em: 'x' },
    78: { numero: '012648', serie: '1', data_emissao: '2026-12-20 10:00:00', tipo: 'importacao', cfops: ['3101'], itens: it('3101'), lida_em: 'x' },
    79: { numero: '000079', serie: '1', data_emissao: '2026-12-19 10:00:00', tipo: 'importacao', cfops: ['3101', '2202'], itens: it('3101').concat(it('2202')), lida_em: 'x' },
    80: { numero: '000080', serie: '1', data_emissao: '2026-12-19 10:00:00', tipo: 'devolucao', cfops: ['1202'], itens: it('1202'), lida_em: 'x', fora_da_lista: 'x' } } }));
  const pedidas = [];
  let resposta = { ok: true, origens: [UMA] }, sessao = { nome: 'Lucas' };
  const ctx = (extra) => Object.assign({ prefixo: '/p', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async () => ({}), validarSessao: () => sessao, CACHE_DIR: cache,
    blingGet: async () => ({ ok: false, status: 0, data: null }), empresaId: 'ambtotal', depoisDaEntrada: async () => null, agora: () => Date.parse('2026-12-21T12:01:00Z'),
    ehDefeito: () => false, erroDaPlanta: () => null, origemDaDevolucao: { origemDe: async (o) => { pedidas.push(o); if (resposta instanceof Error) throw resposta; return resposta; } } }, extra || {});
  const rota = RE.criar(ctx());
  const pedir = async (q) => { const res = {}; const pegou = await rota({ method: 'GET', headers: {} }, res, new URL('http://x/p/guardar-origem' + q), 'GET'); return [pegou, res.st, res.o]; };
  assert.deepStrictEqual(await pedir('?nota=77'), [true, 200, { ok: true, origens: [UMA] }], 'a nota de devolução: as origens');
  assert.deepStrictEqual(pedidas, [{ empresa: 'ambtotal', nota: '77' }], 'pergunta pela EMPRESA desta montagem e pelo id da nota');
  assert.deepStrictEqual((await pedir('?nota=79')).slice(0, 2), [true, 200], 'a nota mista com um item de devolução também');
  resposta = { ok: true, origens: [] };
  assert.deepStrictEqual(await pedir('?nota=77'), [true, 200, { ok: true, origens: [] }], 'sem triagem: lista vazia');
  const n1 = pedidas.length;
  for (const [q, st, erro] of [['', 400, 'nota inválida'], ['?nota=7a', 400, 'nota inválida'], ['?nota=999', 404, 'a nota não está na lista do A guardar'],
    ['?nota=80', 404, 'a nota não está na lista do A guardar'], ['?nota=78', 409, 'esta nota não é de devolução']]) assert.deepStrictEqual(await pedir(q), [true, st, { ok: false, erro }], q);
  assert.strictEqual(pedidas.length, n1, 'a nota inválida, fora da lista ou que não é devolução não pergunta nada ao Devoluções');
  resposta = { ok: false, erro: 'não consegui perguntar ao Devoluções (HTTP 500) — tente de novo' };
  assert.deepStrictEqual(await pedir('?nota=77'), [true, 502, { ok: false, erro: 'não consegui perguntar ao Devoluções (HTTP 500) — tente de novo' }], 'o Devoluções que não respondeu: 502 (nunca "sem origem")');
  resposta = { ok: false, sem_config: true, erro: 'falta ligar' };
  assert.deepStrictEqual(await pedir('?nota=77'), [true, 503, { ok: false, erro: 'falta ligar' }], 'sem as variáveis: 503');
  resposta = new Error('estourou ' + CHAVE);
  assert.deepStrictEqual(await pedir('?nota=77'), [true, 502, { ok: false, erro: 'não consegui perguntar ao Devoluções — tente de novo' }], 'a peça que estoura: 502, sem repetir a mensagem');
  resposta = null;
  assert.deepStrictEqual((await pedir('?nota=77')).slice(1), [502, { ok: false, erro: 'não consegui perguntar ao Devoluções — tente de novo' }]);
  sessao = null; resposta = { ok: true, origens: [UMA] };
  const n2 = pedidas.length;
  assert.deepStrictEqual([await pedir('?nota=77'), pedidas.length], [[true, 401, { ok: false, erro: 'precisa estar logado' }], n2], 'sem sessão: 401, e nada é perguntado');
  sessao = { nome: 'Lucas' };
  /* a montagem de produção (sem a peça de teste) usa as variáveis do serviço: sem elas, 503 dito */
  { const antes = [process.env.DEVOLUCOES_URL, process.env.DEVOLUCOES_KEY]; delete process.env.DEVOLUCOES_URL; delete process.env.DEVOLUCOES_KEY;
    const c = ctx(); delete c.origemDaDevolucao;
    const res = {}; await RE.criar(c)({ method: 'GET', headers: {} }, res, new URL('http://x/p/guardar-origem?nota=77'), 'GET');
    assert.deepStrictEqual([res.st, res.o.erro], [503, 'falta ligar este serviço ao de Devoluções (as variáveis DEVOLUCOES_URL e DEVOLUCOES_KEY)']);
    if (antes[0] !== undefined) process.env.DEVOLUCOES_URL = antes[0]; if (antes[1] !== undefined) process.env.DEVOLUCOES_KEY = antes[1]; }

  /* ═══ C — a tela ═══ */
  const marca = { LOGO: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', PREFIXO: '/g', NOME: 'GOOD Import' };
  const HTML = require('../lib/checkout/painel/guardar').renderizar(marca);
  const bloco = HTML.slice(HTML.lastIndexOf('<script>') + 8, HTML.lastIndexOf('</script>'));
  const folga = async () => { for (let i = 0; i < 10; i++) await new Promise((s) => setImmediate(s)); };
  function montar(rotas) {
    const els = {}, pedidos = [];
    const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', className: '', value: '', hidden: false, addEventListener() {}, setAttribute() {}, getAttribute() { return null; }, focus() {}, select() {} });
    let ouvClique = null;
    const fetch = async (u) => { const c = String(u).slice(marca.PREFIXO.length); pedidos.push(c); const f = rotas[c]; if (!f) throw new Error('Failed to fetch'); const r = await f(); const st = r._st || 200; return { ok: st < 300, status: st, json: async () => r }; };
    const caixa = { document: { getElementById: el, addEventListener: (tp, f) => { if (tp === 'click') ouvClique = f; } }, fetch, location: { reload() {} }, localStorage: { removeItem() {} },
      setTimeout: () => 1, console, Date, Math, Number, String, JSON, Array, Object, RegExp, Error, Set };
    vm.createContext(caixa); vm.runInContext(bloco, caixa);
    vm.runInContext('abrindoPlanos = true', caixa);   /* (22/12) o 📍 Onde guardar vem aberto sozinho — tem o teste dele (teste-galpao-guardar-plano-aberto.js); aqui só o 🧾 De onde veio pede */
    return { el, pedidos, clicar: (dados) => ouvClique({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: dados, disabled: false } : null) } }) };
  }
  const prod = (extra) => Object.assign({ codigo: 'P', descricao: 'Produto', quantidade: 1, guardado: 0, guardas: [], onde: [], sem_recibo: [] }, extra || {});
  const NOTAS = [
    { id: '77', numero: '082738', data_emissao: '2026-12-21 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: false, fora: null, itens: [prod({ devolucao: true })] },
    { id: '78', numero: '012648', data_emissao: '2026-12-20 10:00:00', tipo: 'importacao', cfops: ['3101'], completa: false, fora: null, itens: [prod()] },
    { id: '79', numero: '000079', data_emissao: '2026-12-19 10:00:00', tipo: 'importacao', cfops: ['3101', '2202'], completa: false, fora: null, itens: [prod(), prod({ devolucao: true })] },
    { id: '81', numero: '000081', data_emissao: '2026-12-18 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: true, fora: null, itens: [prod({ devolucao: true, guardado: 1, guardas: [{ endereco: 'A-01-01-01', qtd: 1, quem: 'lucas', em: '2026-12-18T12:00:00Z' }] })] },
    { id: '82', numero: '000082', data_emissao: '2026-12-17 10:00:00', tipo: 'devolucao', cfops: ['1202'], completa: false, fora: { quem: 'diego', em: '2026-12-18T12:00:00Z' }, itens: [prod({ devolucao: true })] }];
  let origem = () => ({ ok: true, origens: [UMA, { marketplace: 'tiktok', pedido: null, pedido_bling: null, nf_venda: '082002', nf_venda_serie: null, cliente: null }, { marketplace: 'canalnovo', pedido: '9', pedido_bling: '7', nf_venda: null, nf_venda_serie: null, cliente: 'Zé' }] });
  const p = montar({ '/guardar-notas': () => ({ ok: true, admin: true, notas: NOTAS, atualizado_em: '2026-12-21T13:00:00.000Z', atualizando: false }), '/guardar-origem?nota=77': () => origem(), '/guardar-origem?nota=79': () => ({ ok: true, origens: [] }) });
  await folga();
  p.clicar({ acao: 'secao', s: 'g' }); p.clicar({ acao: 'secao', s: 'f' });
  const notaDe = (id) => { const hh = p.el('notas').innerHTML, i = hh.indexOf('data-acao="ver" data-id="' + id + '"'), f = hh.indexOf('<div class="nota">', i); return hh.slice(hh.lastIndexOf('<div class="nota">', i), f > 0 ? f : hh.length); };
  const BT = (id, aberto) => '<button type="button" data-acao="origem" data-id="' + id + '" aria-expanded="' + aberto + '">🧾 De onde veio</button>';
  assert.ok(notaDe('77').includes('<div class="nota-acoes"><button type="button" data-acao="plano" data-id="77" aria-expanded="false">📍 Onde guardar</button>' + BT('77', false) + '<button type="button" data-acao="fora" data-id="77">🚫 Remover do A guardar</button></div>'),
    'a devolução: o botão na MESMA linha do Onde guardar e do Remover: ' + notaDe('77'));
  assert.ok(notaDe('79').includes(BT('79', false)), 'a nota mista com um item de devolução também tem');
  assert.ok(!notaDe('78').includes('data-acao="origem"') && notaDe('78').includes('data-acao="fora" data-id="78"'), 'a que não é devolução não tem');
  assert.ok(notaDe('81').includes('<div class="nota-acoes">' + BT('81', false) + '</div>'), 'a toda guardada: só ele: ' + notaDe('81'));
  assert.ok(notaDe('82').includes('<div class="nota-acoes"><button type="button" data-acao="voltar" data-id="82">↩ Voltar pra lista</button>' + BT('82', false) + '</div>'), 'a removida: junto do Voltar pra lista');
  assert.ok(!p.el('notas').innerHTML.includes('De onde veio a devolução') && !p.pedidos.some((c) => /guardar-origem/.test(c)), 'nada é perguntado antes do toque');
  /* o toque: pergunta, e mostra o canal (pelo nome), o pedido, a NF de venda (com a série), o pedido no Bling e o cliente (escapado) */
  let solta = null; const lenta = origem; origem = () => new Promise((s) => { solta = () => s(lenta()); });
  p.clicar({ acao: 'origem', id: '77' });
  assert.ok(notaDe('77').includes(BT('77', true)) && notaDe('77').includes('<div class="plano"><div class="pl-tit">🧾 De onde veio a devolução da NF 082738</div><div class="pl-it">perguntando ao Devoluções…</div></div>'), 'enquanto pergunta: ' + notaDe('77'));
  await folga(); solta(); await folga();
  assert.deepStrictEqual(p.pedidos.filter((c) => /guardar-origem/.test(c)), ['/guardar-origem?nota=77']);
  assert.ok(notaDe('77').includes('<div class="plano"><div class="pl-tit">🧾 De onde veio a devolução da NF 082738</div>' +
    '<div class="pl-it"><div>🛒 <b>Mercado Livre</b> · <span class="nw">Pedido <b>2000012345678901</b></span></div><div><span class="nw">NF de venda <b>082001</b> (série 1)</span> · <span class="nw">Pedido no Bling <b>5521</b></span></div><div>👤 Maria &lt;b&gt;da Silva</div></div>' +
    '<div class="pl-it"><div>🛒 <b>TikTok Shop</b></div><div><span class="nw">NF de venda <b>082002</b></span></div></div>' +
    '<div class="pl-it"><div>🛒 <b>canalnovo</b> · <span class="nw">Pedido <b>9</b></span></div><div><span class="nw">Pedido no Bling <b>7</b></span></div><div>👤 Zé</div></div></div>'),
    'as origens: o canal pelo nome (o desconhecido como veio), só o que tem, o cliente escapado: ' + notaDe('77'));
  p.clicar({ acao: 'origem', id: '77' });
  assert.ok(!notaDe('77').includes('De onde veio a devolução') && notaDe('77').includes(BT('77', false)), 'o botão fecha');
  /* fechado antes de a resposta chegar: a resposta atrasada não abre o quadro de novo */
  p.clicar({ acao: 'origem', id: '77' }); await folga(); p.clicar({ acao: 'origem', id: '77' }); solta(); await folga();
  assert.ok(!notaDe('77').includes('De onde veio a devolução') && notaDe('77').includes(BT('77', false)), 'fechado no meio: a resposta atrasada não aparece');
  origem = lenta;
  p.clicar({ acao: 'origem', id: '79' }); await folga();
  assert.ok(notaDe('79').includes('<div class="pl-it">O Devoluções não tem triagem ligada a esta nota.</div>'), 'sem triagem: dito');
  /* o erro: dito (nunca "sem triagem"); a que não é devolução não pergunta */
  origem = () => ({ _st: 502, ok: false, erro: 'não consegui perguntar ao Devoluções (HTTP 500) — tente de novo' });
  p.clicar({ acao: 'origem', id: '77' }); await folga();
  assert.ok(notaDe('77').includes('<div class="pl-av">⚠️ não consegui perguntar ao Devoluções (HTTP 500) — tente de novo</div>') && !notaDe('77').includes('não tem triagem'), 'o erro dito: ' + notaDe('77'));
  p.clicar({ acao: 'origem', id: '77' });
  origem = () => ({ ok: true, origens: 'x' });
  p.clicar({ acao: 'origem', id: '77' }); await folga();
  assert.ok(notaDe('77').includes('<div class="pl-av">⚠️ resposta que não entendi</div>'), 'a resposta sem lista: erro');
  const n3 = p.pedidos.length;
  p.clicar({ acao: 'origem', id: '78' }); await folga();
  assert.ok(p.pedidos.length === n3 && !notaDe('78').includes('De onde veio'), 'a que não é devolução não pergunta');

  fs.rmSync(dir, { recursive: true, force: true });
  _fim = true;
  console.log('ok — 🧾 de onde veio a devolução: a pergunta ao Devoluções (a chave no cabeçalho, só os campos combinados, não sei ≠ sem origem), a rota (só a devolução da lista, a empresa da montagem) e a tela (o botão na linha dos outros, o quadro, o erro dito)');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
