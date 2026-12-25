'use strict';
require('./_porteiro-relogio-de-teste');
/* scripts/teste-canario-nao-duplica.js — O CONSERTO DO CANÁRIO NÃO CRIA PEDIDO EM DOBRO (25/12/2026 — auditoria do Codex A044 e A049; o
   dono: "Ainda mais mexendo em estoques. Tem q arrumar isso urgente"). De ponta a ponta com o código DE PRODUÇÃO nas três empresas: a
   conferência, o conserto (lib/canario-conserto, lib/checkout/canario-empresa) e o importador; o ML, o Bling e o disco são de mentira —
   o Bling guarda o que foi criado. A regra: cada carrinho termina com NO MÁXIMO um pedido.
     A  duas vendas faltando do mesmo carrinho: UM pedido, com os itens das duas; na rodada seguinte, nada
     B  a resposta do Bling se perde (criou, ou 5xx): não tenta de novo — nem na rodada seguinte, nem depois de reiniciar
     C  a recusa certa (400): nada foi escrito; a rodada seguinte tenta de novo e cria
     D  a venda de 20 dias que entrou no Bling entre a conferência e o conserto: não cria (a janela inteira); a que entrou pelo número da
        irmã, do pacote, ou numa loja fora do mapa: também não
     E  página do Bling sem lista, Bling fora, ML sem dizer o carrinho: não cria
     F  o registro da tentativa que não grava ou não lê: não cria
     G  pedido já criado que sumiu do Bling (apagado): não recria
     H  CANARIO_MAX_AUTO=0 desliga; duas rodadas juntas: uma só trabalha
     I  controle: uma venda faltando de verdade, tudo certo: cria */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const _st = global.setTimeout; global.setTimeout = (fn, ms, ...a) => _st(fn, 0, ...a);
const { criarCanarioDaEmpresa } = require('../lib/checkout/canario-empresa');
const cons = require('../lib/canario-conserto');
const DIA = 86400000, dia = (ms) => new Date(ms).toISOString().slice(0, 10), agora = Date.now();
const LOJA = 10;

function mundo(emp) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'candup-'));
  const M = { dir, pedidos: [], posts: 0, post: null, lista: null, ml: {}, listagens: [] };
  /* o ML: 1 e 2 no carrinho 900; 5 sozinha (carrinho 905) */
  const ordem = (id, pack, sku) => ({ id, status: 'paid', date_created: new Date(agora).toISOString(), pack_id: pack, shipping: { id: 50 + id }, order_items: [{ item: { id: 'M' + id, seller_sku: sku, title: sku }, quantity: 1, unit_price: 10 }] });
  const ordens = { 1: ordem(1, 900, 'S1'), 2: ordem(2, 900, 'S2'), 5: ordem(5, 905, 'S5') }, packs = { 900: [1, 2], 905: [5] };
  const r = (st, b) => ({ ok: st < 300, status: st, headers: { get: () => null }, json: async () => b });
  M.fetch = async (url, op) => {
    const m = (op && op.method) || 'GET', c = url.replace(/^https:\/\/[^/]+(\/Api\/v3)?/, '');
    if (M.ml[c]) return r(M.ml[c], {});
    let x;
    if ((x = /^\/orders\/(\d+)$/.exec(c))) return ordens[x[1]] ? r(200, ordens[x[1]]) : r(404, {});
    if (/billing_info$/.test(c)) return r(200, { buyer: { billing_info: { identification: { number: '12345678909' }, name: 'Maria' } } });
    if ((x = /^\/packs\/(\d+)$/.exec(c))) return packs[x[1]] ? r(200, { orders: packs[x[1]].map((id) => ({ id })) }) : r(404, {});
    if (/^\/shipments\//.test(c)) return r(200, { receiver_name: 'Maria', receiver_address: { street_name: 'Rua A', street_number: 1, city: { name: 'Osasco' }, state: { id: 'BR-SP' }, zip_code: '06000000' } });
    if ((x = /^\/produtos\?codigo=(\w+)&/.exec(c))) return r(200, { data: [{ id: 'P' + x[1], codigo: x[1] }] });
    if (/^\/produtos/.test(c)) return r(200, { data: [] });
    if (/^\/contatos\?/.test(c)) return r(200, { data: [{ id: 71, numeroDocumento: '12345678909' }] });
    if (m === 'POST' && c === '/pedidos/vendas') {
      M.posts++;
      const corpo = JSON.parse(op.body), criar = () => { M.pedidos.push({ loja: { id: LOJA }, numeroLoja: corpo.numeroLoja, data: dia(agora), itens: corpo.itens }); };
      if (M.post) return M.post(criar, r);
      criar(); return r(201, { data: { id: 1, numero: 9000 + M.pedidos.length } });
    }
    return r(404, {});
  };
  const blingGet = async (u) => {
    if (M.lista) { const v = M.lista(u); if (v) return v; }
    const q = new URL('http://x' + u).searchParams; M.listagens.push(q.get('dataInicial'));
    return { ok: true, status: 200, data: { data: q.get('pagina') === '1' ? M.pedidos.filter((p) => p.data >= q.get('dataInicial') && p.data <= q.get('dataFinal')) : [] } };
  };
  const tok = { garantirTokenML: async () => 'm' };
  /* `ligar` = o processo subindo: tudo que é memória nasce de novo; o disco fica */
  M.ligar = () => {
    const imp = require('../lib/importar-pedido-ml').criarImportadorMl({ rotulo: emp.toUpperCase(), fetch: M.fetch, envMeLojaIds: 'T_LOJA', tokenManager: { garantirToken: async () => 'b' }, mlTokenManager: tok, nfBlingApi: { intermediador: () => ({ cnpj: '1', nome: 'N' }) } });
    M.can = criarCanarioDaEmpresa(emp, { deps: () => ({ blingGet, LOJA_MKT: { [LOJA]: 'ml' }, irmasDoPack: () => null, CACHE_DIR: dir, pedirAoSync: null, fetch: M.fetch }), mlTokenManager: () => tok, importarPedido: () => imp });
  };
  M.ligar();
  M.rodar = (...vendas) => M.can.consertar({ ok: true, periodo: { de: dia(agora - (M.dias || 3) * DIA), ate: dia(agora) }, alertas: [{ canal: 'ml', faltando: vendas.length, de: 40, gravidade: 'pontual' }], por_canal: { ml: { exemplos: vendas.map(String) } }, nao_verificados: [] });
  M.tent = () => cons.lerTentativas(dir);
  return M;
}
const erros = (s) => s.erros.map((e) => e.erro).join(' | ');

(async () => {
  process.env.T_LOJA = String(LOJA); delete process.env.CANARIO_MAX_AUTO;
  for (const emp of ['girassol', 'amb', 'good']) {
    const M = () => mundo(emp);
    /* ═══ I ═══ */
    let m = M(), s = await m.rodar(5);
    assert.deepStrictEqual([s.criados, m.posts, m.tent()['ml:905'].estado, m.tent()['ml:905'].pedido], [[{ canal: 'ml', venda: '5', pedido: 9001 }], 1, 'criado', 9001], emp + ': a venda que falta de verdade é criada: ' + erros(s));
    /* ═══ A ═══ */
    m = M(); s = await m.rodar(1, 2);
    assert.deepStrictEqual([m.posts, m.pedidos[0].itens.map((i) => i.codigo), s.criados.length, s.pulados.map((p) => p.motivo)], [1, ['S1', 'S2'], 1, ['mesmo carrinho da venda 1 — um pedido só']], '⚠️ ' + emp + ': um pedido por carrinho: ' + erros(s));
    m.ligar(); s = await m.rodar(2);
    assert.deepStrictEqual([m.posts, s.pulados.length], [1, 1], '⚠️ ' + emp + ': a irmã, na rodada seguinte: nada');
    /* ═══ B ═══ */
    for (const [nome, post] of [['criou e a resposta se perdeu', (criar) => { criar(); throw new Error('ECONNRESET'); }], ['503', (criar, r) => r(503, {})], ['408', (criar, r) => r(408, {})], ['corpo que quebra no meio', (criar) => { criar(); return { status: 201, headers: { get: () => null }, get json() { throw new Error('quebrou'); } }; }]]) {
      m = M(); m.post = post; s = await m.rodar(1);
      assert.ok(s.criados.length === 0 && /pode ter criado: não tento de novo/.test(erros(s)) && s.erros[0].incerto === true && m.tent()['ml:900'].estado === 'incerto', emp + ' ' + nome + ': ' + erros(s));
      m.post = null; const some = m.pedidos.splice(0);   /* a lista ainda não mostra */
      m.ligar(); s = await m.rodar(2);
      assert.ok(m.posts === 1 && /já tentei criar este pedido em \d\d\/\d\d\/\d{4}/.test(erros(s)) && s.erros[0].incerto === true, '⚠️ ' + emp + ' ' + nome + ': a rodada seguinte (pela irmã, e depois de reiniciar) não tenta de novo: ' + erros(s));
      m.pedidos.push(...some);
    }
    /* o Bling aceitou (201) sem dizer o pedido: criou — e a lista que ainda não mostra não faz criar outro (Codex #1883) */
    for (const corpo of [null, {}, { data: null }, 'x']) {
      m = M(); m.post = (criar, r) => r(201, corpo); s = await m.rodar(1);
      assert.deepStrictEqual([s.criados.length, m.tent()['ml:900'].estado], [1, 'criado'], '⚠️ ' + emp + ': 201 com ' + JSON.stringify(corpo) + ' é criado: ' + erros(s));
      m.ligar(); s = await m.rodar(2); assert.deepStrictEqual([m.posts, s.erros.length], [1, 1], '⚠️ ' + emp + ': e não cria outro');
    }
    /* o processo caiu no meio do envio: ficou 'tentando' */
    m = M(); fs.writeFileSync(path.join(m.dir, '_canario_tentativas.json'), JSON.stringify({ 'ml:900': { em: new Date().toISOString(), vendas: ['1', '2', '900'], estado: 'tentando' } }));
    s = await m.rodar(1); assert.deepStrictEqual([m.posts, s.erros.length], [0, 1], '⚠️ ' + emp + ': caiu no meio: não tenta de novo');
    /* ═══ C ═══ */
    m = M(); m.post = (criar, r) => r(400, { error: 'x' }); s = await m.rodar(1);
    assert.deepStrictEqual([s.erros.length, m.tent(), s.erros[0].incerto], [1, {}, false], emp + ': a recusa certa libera');
    m.post = null; s = await m.rodar(1); assert.deepStrictEqual([s.criados.length, m.pedidos.length], [1, 1], emp + ': e a rodada seguinte cria: ' + erros(s));
    /* ═══ D ═══ */
    m = M(); m.dias = 30; m.pedidos.push({ loja: { id: LOJA }, numeroLoja: '1', data: dia(agora - 20 * DIA) }); s = await m.rodar(1);
    assert.deepStrictEqual([m.posts, s.pulados.length], [0, 1], '⚠️ ' + emp + ': entrou com data de 20 dias atrás: não cria: ' + erros(s));
    for (const [nome, ped] of [['pela irmã', { numeroLoja: '2' }], ['pelo pacote', { numeroLoja: '900' }], ['numa loja fora do mapa', { numeroLoja: '1', loja: { id: 99 } }]]) {
      m = M(); m.pedidos.push(Object.assign({ loja: { id: LOJA }, data: dia(agora) }, ped)); s = await m.rodar(1);
      assert.deepStrictEqual([m.posts, s.pulados.length], [0, 1], '⚠️ ' + emp + ': já está no Bling ' + nome);
    }
    /* ═══ E ═══ */
    for (const [nome, lista] of [['página sem lista', () => ({ ok: true, status: 200, data: {} })], ['página vazia de corpo', () => ({ ok: true, status: 200, data: null })], ['lista com lixo', () => ({ ok: true, status: 200, data: { data: [null] } })], ['Bling 401', () => ({ ok: false, status: 401 })]]) {
      m = M(); m.lista = lista; s = await m.rodar(1);
      assert.ok(m.posts === 0 && /não deu pra reconferir/.test(erros(s)) && !s.pulados.length, '⚠️ ' + emp + ' ' + nome + ': não cria: ' + erros(s));
      const c = await m.can.listarNoBling(dia(agora), dia(agora)).then(() => 'leu', () => 'recusou'); assert.strictEqual(c, 'recusou', emp + ' ' + nome + ': a conferência também não toma por vazio');
    }
    for (const c of ['/orders/1', '/packs/900']) { m = M(); m.ml[c] = 503; s = await m.rodar(1); assert.ok(m.posts === 0 && /carrinho/.test(erros(s)), '⚠️ ' + emp + ': ' + c + ' fora: não cria: ' + erros(s)); }
    /* ═══ F ═══ */
    m = M(); fs.writeFileSync(path.join(m.dir, '_canario_tentativas.json'), '{"ml:'); s = await m.rodar(1);
    assert.ok(m.posts === 0 && /registro das tentativas/.test(erros(s)), '⚠️ ' + emp + ': registro ilegível: não cria: ' + erros(s));
    m = M(); { const _o = fs.openSync; fs.openSync = (a, ...x) => { if (String(a).includes('_canario_tentativas.json.tmp')) throw new Error('ENOSPC'); return _o(a, ...x); }; try { s = await m.rodar(1); } finally { fs.openSync = _o; } }
    assert.ok(m.posts === 0 && /não consegui gravar o registro/.test(erros(s)), '⚠️ ' + emp + ': disco cheio: não cria: ' + erros(s));
    /* ═══ G ═══ */
    m = M(); await m.rodar(5); m.pedidos.length = 0; m.ligar(); s = await m.rodar(5);
    assert.ok(m.posts === 1 && /já criei este pedido em .* \(nº 9001 no Bling\)/.test(erros(s)), '⚠️ ' + emp + ': apagado no Bling: não recria: ' + erros(s));
    /* ═══ H ═══ */
    process.env.CANARIO_MAX_AUTO = '0'; m = M(); s = await m.rodar(1); delete process.env.CANARIO_MAX_AUTO;
    assert.ok(m.posts === 0 && /desligada/.test(s.nao_automatico[0].motivo), '⚠️ ' + emp + ': CANARIO_MAX_AUTO=0 desliga');
    m = M(); const [a, b] = await Promise.all([m.rodar(1), m.rodar(2)]);
    assert.deepStrictEqual([m.posts, !!a.ocupado, !!b.ocupado], [1, false, true], '⚠️ ' + emp + ': duas rodadas juntas: uma só trabalha');
  }
  /* quem não informa o carrinho (ou a reconferência estoura): não cria */
  { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'candup-')); let n = 0;
    const res = { ok: true, alertas: [{ canal: 'ml', faltando: 1, gravidade: 'pontual' }], por_canal: { ml: { exemplos: ['7'] } } }, base = { cacheDir: d, reimportar: async () => { n++; return { ok: true }; } };
    await cons.consertar(res, base);
    await cons.consertar(res, Object.assign({ carrinhoDa: async () => ({ pack: null, ordens: ['7'] }), jaEstaNoBling: async () => { throw new Error('x'); } }, base));
    assert.strictEqual(n, 0, '⚠️ exceção na reconferência não é "não está"'); }
  /* a rota do estado (25/12): `completo=1` traz tudo que o arquivo guarda, e o arquivo ilegível é dito */
  { const m = mundo('good'), h = Array.from({ length: 30 }, (_, k) => ({ quando: String(k) })), arqH = path.join(m.dir, '_canario_conserto.json'); let corpo = null;
    const rota = m.can.rotas({ PREFIXO: '/x', json: (r, c, b) => { corpo = b; }, validarSessao: () => 'chefe', ehAdmin: () => true, lerChaveAdmin: () => '' });
    const ver = async (q) => { await rota({ headers: {} }, {}, new URL('http://h/x/canario-estado' + q), 'GET', '/x/canario-estado'); return [corpo.historico.length, corpo.historico_ilegivel]; };
    assert.deepStrictEqual(await ver('?completo=1'), [0, false], 'nunca consertou: vazio, e legível');
    fs.writeFileSync(arqH, JSON.stringify(h)); assert.deepStrictEqual([await ver(''), await ver('?completo=1')], [[20, false], [30, false]]);
    fs.writeFileSync(arqH, '[{'); assert.deepStrictEqual(await ver('?completo=1'), [0, true], '⚠️ ilegível não é vazio'); }
  global.setTimeout = _st; _fim = true;
  console.log('ok — o conserto do canário nunca cria em dobro: um pedido por carrinho, só com o "não está no Bling" confirmado, e a tentativa sem resposta não se repete — nas três empresas');
  process.exit(0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
