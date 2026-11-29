'use strict';
/* 29/11 — "OK" nas observações do pedido na Shopee (lib/checkout/shopee-nota-pedido), o código de produção. O token mora no
   serviço da Shopee; esta peça só chama a rota interna dele. Prova: o pedido que vai; o que volta (anotada / já tinha / a
   etapa do serviço); rota ainda não publicada; rede fora; resposta torta; entradas tortas não saem daqui; a chave nunca volta. */
const assert = require('assert');
const N = require('../lib/checkout/shopee-nota-pedido');
let _chegouAoFim = false;
process.on('exit', (c) => { if (!_chegouAoFim && c === 0) { console.error('FALHOU: o teste parou no meio'); process.exitCode = 1; } });
const CH = 'chave-secreta-123';
function mundo(resp) {
  const idas = [];
  const fetch = async (u, op) => { idas.push([u, op]); if (resp === 'ESTOURA') throw new Error('request to ' + u + ' failed ' + CH); const r = typeof resp === 'function' ? resp() : resp;
    return { status: r.s, json: async () => { if (r.b === 'TORTO') throw new Error('html'); return r.b; } }; };
  return { idas, anotar: (extra) => N.anotar(Object.assign({ url: 'https://sh.test/', chave: CH, loja: 'girassol', sn: '2611285rtv4qkb', texto: ' OK - NF 1 cancelada - via Checkout Offline ', fetch }, extra || {})) };
}
(async () => {
  let m = mundo({ s: 200, b: { ok: true, sn: '2611285RTV4QKB', anotada: true, ja_tinha: false } }); let r = await m.anotar();
  assert.deepStrictEqual(r, { ok: true, anotadas: 1, ja_tinha: 0 });
  assert.strictEqual(m.idas[0][0], 'https://sh.test/girassol/interno/nota-pedido');
  assert.deepStrictEqual([m.idas[0][1].method, m.idas[0][1].redirect, m.idas[0][1].headers['x-internal-key'], JSON.parse(m.idas[0][1].body)], ['POST', 'manual', CH, { sn: '2611285RTV4QKB', nota: 'OK - NF 1 cancelada - via Checkout Offline' }]);
  assert.ok(!/k=/.test(m.idas[0][0]), 'a chave vai no header, não na URL');
  m = mundo({ s: 200, b: { ok: true, anotada: false, ja_tinha: true } }); assert.deepStrictEqual(await m.anotar(), { ok: true, anotadas: 0, ja_tinha: 1 });
  /* o serviço diz que não deu: a etapa e o motivo dele (sem a chave) */
  m = mundo({ s: 200, b: { ok: false, etapa: 'nota_cheia', erro: 'cheia ' + CH } }); r = await m.anotar(); assert.deepStrictEqual([r.ok, r.etapa, /cheia/.test(r.erro), r.erro.includes(CH)], [false, 'nota_cheia', true, false]);
  m = mundo({ s: 401, b: { ok: false, erro: 'chave invalida' } }); r = await m.anotar(); assert.deepStrictEqual([r.ok, r.etapa], [false, 'servico_401']);
  m = mundo({ s: 200, b: { ok: false, etapa: 'X; drop', erro: 'x' } }); assert.strictEqual((await m.anotar()).etapa, 'servico_200', 'etapa torta do serviço não passa');
  /* rota ainda não publicada no serviço */
  m = mundo({ s: 404, b: 'TORTO' }); r = await m.anotar(); assert.deepStrictEqual([r.ok, r.etapa], [false, 'servico_sem_rota']);
  /* rede fora, resposta torta, redirecionamento */
  m = mundo('ESTOURA'); r = await m.anotar(); assert.deepStrictEqual([r.ok, r.etapa, JSON.stringify(r).includes(CH)], [false, 'servico_0', false]);
  for (const resp of [{ s: 500, b: 'TORTO' }, { s: 200, b: null }, { s: 302, b: 'TORTO' }, { s: 200, b: 'texto' }]) { m = mundo(resp); r = await m.anotar(); assert.deepStrictEqual([r.ok, /^servico_/.test(r.etapa)], [false, true], JSON.stringify(resp)); }
  /* entradas tortas: nem sai daqui */
  for (const [extra, etapa] of [[{ url: '' }, 'sem_peca'], [{ url: 'http://sh.test' }, 'sem_peca'], [{ url: 'https://sh.test/x?y' }, 'sem_peca'], [{ chave: '' }, 'sem_peca'], [{ loja: '../x' }, 'sem_peca'], [{ loja: '' }, 'sem_peca'],
    [{ sn: '' }, 'sem_numero'], [{ sn: 'X1' }, 'sem_numero'], [{ sn: '2611285RTV4QKB/../a' }, 'sem_numero'], [{ texto: '  ' }, 'sem_texto'], [{ texto: 'z'.repeat(201) }, 'sem_texto']]) {
    m = mundo({ s: 200, b: { ok: true } }); r = await m.anotar(extra); assert.deepStrictEqual([r.ok, r.etapa, m.idas.length], [false, etapa, 0], JSON.stringify(extra)); }
  assert.deepStrictEqual((await N.anotar()).etapa, 'sem_peca');
  r = await N.anotar({ url: 'https://a.b', chave: 'k', loja: 'good', sn: '2611285RTV4QKB', texto: 'OK', fetch: () => { throw new Error('síncrono'); } }); assert.deepStrictEqual([r.ok, r.etapa], [false, 'servico_0']);
  _chegouAoFim = true;
  console.log('ok — "OK" nas observações do pedido na Shopee: pede ao serviço dono do token (POST, chave no header), traduz o que volta, rota não publicada e rede fora viram motivo, entradas tortas não saem, a chave nunca volta');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
