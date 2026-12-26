'use strict';
/* scripts/teste-conector-expedicao.js — A CONSULTA `saida_na_expedicao` DO CONECTOR (26/12/2026). O dono, com um pacote sumido: "tem q conferir no
   Expedição nosso, se realmente foi bipado e postado" … "vc tem conector, consegue visualizar sim".
   A rota, a conta e a consulta à Expedição são as de PRODUÇÃO; de mentira, só a rede e o disco. O que segura: cada resposta da Expedição vira uma
   frase que não afirma mais do que ela disse; pedido que o checkout não tem não é "não saiu"; o Full nem é perguntado; loja sem o app diz isso; só
   vai número, dia e canal; e o OK do dono no aviso não esconde nada daqui. */
const assert = require('assert');
process.env.ADMIN_KEY = 'chave-do-teste';
const CONS = require('../lib/checkout/expedicao-consulta'), K = require('../lib/conector-leitura-consultas'), R = require('../lib/checkout/rotas-expedicao-saida');
const QUA9 = Date.parse('2026-12-30T12:00:00Z');   /* quarta, 9h em Brasília */
const c = (numero, conferido_em, extra) => Object.assign({ numero, conferido_em, marketplace: 'ml', cliente: 'Fulano de Tal', user: 'Lucas' }, extra);
const CONF = { 9001: c(125381, '2026-12-29T18:00:00Z'), 9002: c(125382, '2026-12-29T18:00:00Z', { marketplace: 'magalu' }), 9003: c(125383, '2026-12-26T18:00:00Z', { marketplace: 'magalu' }), 9004: c(125384, '2026-12-28T18:00:00Z', { full_ml: true }), 9005: c(125385, null), 9006: c(125386, '2026-12-05T18:00:00Z') };
const bip = (lote_fechado, x) => Object.assign({ conhecido: true, status: 'pendente', coletado: false, bipado: true, lote_fechado, ciclo: '2026-12-29' }, x);

(async () => {
  const mundo = (o) => {
    const m = Object.assign({ pedidos: {}, fora: false, idas: [], usa: true, ligada: true, caminhos: [] }, o);
    const json = (res, st, corpo) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(corpo)); };
    const expedicao = m.ligada ? CONS.criar({ url: 'https://exp.test', chave: 'segredo-da-expedicao', agora: () => QUA9, fetch: async (u) => { const ids = /ids=([\d,]+)/.exec(u)[1].split(','); m.idas.push(ids); if (m.fora) throw new Error('caiu'); return { status: 200, json: async () => ({ ok: true, pedidos: Object.fromEntries(ids.map((i) => [i, m.pedidos[i] || { conhecido: false, status: null, coletado: false, bipado: false, lote_fechado: null }])) }) }; } }) : null;
    const rota = R.criar({ EMPRESA: 'girassol', PREFIXO: '/g', json, lerChaveAdmin: (req) => req.headers['x-admin-key'], validarSessao: () => null, expedicao, temExpedicao: () => m.usa, agora: () => QUA9, env: {}, deps: () => ({ ehAdmin: () => false, CACHE_DIR: '/nao-existe', readBody: async () => null, lerConferidos: () => CONF, lerTratados: () => new Set() }) });
    m.rota = async (q, cab) => { const res = {}; const u = new URL('http://x/g/expedicao-saida' + q); await rota({ headers: cab || { 'x-admin-key': 'chave-do-teste' } }, res, u.pathname, 'GET', u); return res; };
    const con = K.criar({ empresas: () => [{ id: 'girassol', nome: 'Magazine Girassol', prefixo: '/g' }], chamar: async (metodo, caminho, corpo) => { m.caminhos.push(metodo + ' ' + caminho); assert.strictEqual(corpo, null); const u = new URL('http://x' + caminho); if ('quebra' in m) return m.quebra; const r = await m.rota(u.search); return { status: r.st, corpo: r.corpo }; } });
    m.ver = (args) => con.executar('saida_na_expedicao', Object.assign({ empresa: 'girassol' }, args)); m.catalogo = con.catalogo;
    return m;
  };

  /* ═══ um pedido ═══ */
  const casos = [
    ['bipado com o lote fechado', bip(true), 'expedido', /^saiu: foi bipado e o lote foi fechado$/], ['lote aberto', bip(false), 'lote_aberto', /não ficou registrada/], ['com problema', { conhecido: true, status: 'problema', retido: true, bipado: true, lote_fechado: true }, 'retido', /ficou no galpão/],
    ['sem bipe', { conhecido: true, status: 'pendente', coletado: false, bipado: false, lote_fechado: null, ciclo: '2026-12-29' }, 'nao_expedido', /não foi bipado/], ['a Expedição nunca viu', undefined, 'desconhecido', /não tem registro/],
    ['bipe sem dizer do lote', { conhecido: true, status: 'pendente', coletado: false, bipado: true }, 'nao_sei', /respondeu, mas não dá pra dizer/]];
  for (const [rot, resp, situacao, diz] of casos) {
    const m = mundo({ pedidos: { 9001: resp } }), r = await m.ver({ pedido: '125381' });
    assert.deepStrictEqual([r.ok, r.pedido, r.achado, r.canal, r.conferido_em, r.dia_da_coleta, r.situacao], [true, '125381', true, 'ml', '2026-12-29T18:00:00Z', '2026-12-29', situacao], rot); assert.ok(diz.test(r.o_que_quer_dizer), rot + ': ' + r.o_que_quer_dizer); assert.ok(/não a postagem/.test(r.leia), rot);
    assert.deepStrictEqual([m.idas, m.caminhos], [[['9001']], ['GET /g/expedicao-saida?pedido=125381']], rot);
  }
  let m = mundo({ fora: true }), r = await m.ver({ pedido: 125381 }); assert.deepStrictEqual([r.situacao, r.o_que_quer_dizer], ['nao_sei', 'a Expedição não respondeu agora: tente de novo']);
  for (const estado of ['estado_novo', 'toString', null]) { r = require('../lib/conector-leitura-expedicao').montar('girassol', { ok: true, usa: true, ligada: true, pedido: { numero: '1', achado: true, estado, respondeu: true } }, { pedido: '1' }); assert.deepStrictEqual([r.situacao, r.o_que_quer_dizer], ['nao_sei', 'a Expedição respondeu, mas não dá pra dizer se saiu'], String(estado)); }
  /* o Magalu conferido no sábado é da segunda; o Full nem é perguntado; sem a hora, sem o dia */
  m = mundo({ pedidos: { 9003: bip(true) } }); assert.strictEqual((await m.ver({ pedido: '125383' })).dia_da_coleta, '2026-12-28');
  m = mundo(); r = await m.ver({ pedido: '125384' }); assert.deepStrictEqual([r.situacao, m.idas.length], ['full', 0]); assert.strictEqual((await m.ver({ pedido: '125385' })).dia_da_coleta, null);
  r = await m.ver({ pedido: '125386' }); assert.deepStrictEqual([r.achado, r.dia_da_coleta], [true, '2026-12-05'], 'mais velho que os 7 dias do aviso também é achado');
  /* o que o checkout não tem não é "não saiu", e não vai à Expedição */
  m = mundo(); for (const p of ['999999', '9001', '12538']) { r = await m.ver({ pedido: p }); assert.deepStrictEqual([r.ok, r.achado, r.situacao], [true, false, undefined], p); assert.ok(/Não quer dizer que não saiu/.test(r.motivo)); } assert.strictEqual(m.idas.length, 0);
  for (const p of ['LU-1', '12 3', '1&k=2', '-5', '1'.repeat(21), {}]) { m = mundo(); r = await m.ver({ pedido: p }); assert.deepStrictEqual([r.ok, m.caminhos.length], [false, 0], 'pedido torto não vira caminho: ' + p); }
  m = mundo(); assert.strictEqual((await m.rota('?pedido=abc')).st, 400); assert.strictEqual((await m.rota('?pedido=')).st, 400); assert.strictEqual((await m.rota('?pedido=125381', {})).st, 404, 'só o admin'); assert.strictEqual(m.idas.length, 0);

  /* ═══ os 7 dias ═══ */
  m = mundo({ pedidos: { 9001: bip(true), 9003: bip(false) } }); r = await m.ver();
  assert.deepStrictEqual([r.ok, r.nivel, r.aviso_do_checkout, m.caminhos], [true, 'alerta', 'Saída de ontem (29/12): 1 de 2 pedidos saiu em lote fechado na Expedição. 1 sem bipe. Também ficou pacote sem saída em 28/12.', ['GET /g/expedicao-saida']]);
  assert.deepStrictEqual(r.dias, [{ dia_da_coleta: '2026-12-29', dia_fechado: true, conferidos: 2, sairam_em_lote_fechado: 1, bipados_com_lote_aberto: 0, sem_bipe: 1, com_problema: 0, incertos: 0, sem_saida_por_canal: { magalu: 1 }, sem_saida: [{ numero: '125382', canal: 'magalu', lote_aberto: false }] },
    { dia_da_coleta: '2026-12-28', dia_fechado: true, conferidos: 1, sairam_em_lote_fechado: 0, bipados_com_lote_aberto: 1, sem_bipe: 0, com_problema: 0, incertos: 0, sem_saida_por_canal: { magalu: 1 }, sem_saida: [{ numero: '125383', canal: 'magalu', lote_aberto: true }] }]);
  assert.strictEqual((await m.ver({ pedido: '' })).dias.length, 2, 'pedido vazio = os 7 dias');

  /* ═══ sem o app, sem a ligação, e a resposta torta ═══ */
  for (const args of [{}, { pedido: '125381' }]) {
    r = await mundo({ usa: false, ligada: false }).ver(args); assert.deepStrictEqual([r.ok, r.usa_o_app_de_expedicao, r.situacao, r.dias], [true, false, undefined, undefined]);
    r = await mundo({ ligada: false }).ver(args); assert.ok(r.ok === false && /faltam as variáveis EXPEDICAO_URL_GIRASSOL e EXPEDICAO_KEY_GIRASSOL/.test(r.erro), r.erro);
    for (const quebra of [{ status: 500, corpo: { ok: false, erro: 'não consegui' } }, { status: 200, corpo: { ok: false } }, { status: 200, corpo: { ok: true, usa: true, ligada: true } }, null]) assert.strictEqual((await mundo({ quebra }).ver(args)).ok, false, JSON.stringify(quebra));
  }
  /* nada do cliente nem de quem conferiu, nem a chave */
  m = mundo({ pedidos: { 9001: bip(true) } }); const tudo = JSON.stringify([await m.ver(), await m.ver({ pedido: '125381' }), await m.ver({ pedido: '125384' }), (await m.rota('?pedido=125381')).corpo]); assert.ok(!/Fulano|Lucas|segredo|chave-do-teste/.test(tudo), 'vazou dado que não é da saída');
  const f = m.catalogo().find((x) => x.name === 'saida_na_expedicao'); assert.deepStrictEqual([f.inputSchema.required, Object.keys(f.inputSchema.properties)], [['empresa'], ['empresa', 'pedido']]);
  console.log('ok — conector: o pacote saiu do galpão? cada resposta da Expedição vira a frase certa, o que não se sabe é dito, e nada do cliente');
})().catch((e) => { console.error('FALHOU:', e.stack); process.exit(1); });
