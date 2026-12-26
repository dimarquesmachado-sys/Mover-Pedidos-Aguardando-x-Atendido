'use strict';
/* 26/12/2026 — A LEITURA QUE MOSTRA PEDIDO SÓ COM A CHAVE (check de segurança pedido pelo dono: "ta 100% seguro anti ataque haver?").
   /auto-mensagens/stats (últimos pedidos avisados) e /auto-mensagens/preview/:id (o pedido e a mensagem que iria pro cliente, chamando o
   ML) respondiam SEM login — a trava central só cobre as /run. Aqui, pela função de produção (routes), com o ML e o Supabase de mentira:
     1. sem chave, ou com a errada, ou sem ADMIN_KEY no ambiente: 404 "not found" — não diz nem se existe, nem chama o ML;
     2. com a chave no cabeçalho (x-admin-key) e no endereço (?k=): responde como antes;
     3. o que já era aberto (health) continua aberto. */
const assert = require('assert');
const CHAVE = 'chave-de-teste-auto-msg-1234567890';
process.env.ADMIN_KEY = CHAVE;
process.env.AUTO_MSG_GIRASSOL_ML_CLIENT_ID = '123';
process.env.AUTO_MSG_GIRASSOL_ML_CLIENT_SECRET = 'segredo-de-teste';
const mod = require('../auto-mensagens');
const routes = mod.routes(async () => ({}));
let mlChamado = 0;
require.cache[require.resolve('../auto-mensagens/mlApi')] = { exports: { getOrderDetalhe: async () => { mlChamado++; return { id: 1, order_items: [] }; }, getPackInfo: async () => ({ orders: [] }), temVariacaoACombinar: () => false, extrairSkuACombinar: () => ({}) } };

function chamar(caminho, headers) {
  return new Promise((resolve) => {
    const u = new URL('http://x' + caminho);
    const r = { code: 0, body: '' };
    const res = { writeHead(c) { r.code = c; return this; }, end(b) { if (b) r.body = b; resolve(r); }, setHeader() {} };
    const req = { method: 'GET', url: caminho, headers: headers || {} };
    routes(req, res, u).then((tratou) => { r.tratou = tratou; if (!r.code) resolve(r); });
  });
}

(async () => {
  for (const rota of ['/auto-mensagens/stats', '/auto-mensagens/preview/2000012345']) {
    for (const [o, h] of [['sem chave', {}], ['chave errada no header', { 'x-admin-key': 'errada' }], ['chave errada no endereço', null]]) {
      const antes = mlChamado;
      const r = await chamar(rota + (o === 'chave errada no endereço' ? '?k=errada' : ''), h);
      assert.strictEqual(r.code, 404, rota + ' ' + o + ': esperava 404, veio ' + r.code + ' ' + r.body.slice(0, 80));
      assert.ok(/not found/.test(r.body) && !/order_id|ultimas|mensagem_que/.test(r.body), rota + ' ' + o + ': não pode vazar dado — ' + r.body.slice(0, 80));
      assert.strictEqual(mlChamado, antes, rota + ' ' + o + ': não pode chamar o ML sem a chave');
    }
    for (const [o, h, q] of [['cabeçalho', { 'x-admin-key': CHAVE }, ''], ['endereço', {}, '?k=' + CHAVE]]) {
      const r = await chamar(rota + q, h);
      assert.ok(r.code !== 404, rota + ' com a chave no ' + o + ': a chave certa tinha que passar (veio ' + r.code + ')');
    }
    console.log('ok  ' + rota + ': 404 sem a chave (sem vazar nem chamar o ML); passa com a chave no cabeçalho e no endereço');
  }
  // sem ADMIN_KEY no ambiente: continua fechado
  delete process.env.ADMIN_KEY;
  assert.strictEqual((await chamar('/auto-mensagens/stats?k=' + CHAVE)).code, 404, 'sem ADMIN_KEY no ambiente, /stats tem que ser 404');
  process.env.ADMIN_KEY = CHAVE;
  // health segue aberto
  const h = await chamar('/auto-mensagens/health');
  assert.ok(h.code === 200 && /"modulo":"auto-mensagens"/.test(h.body), 'health continua aberto: ' + h.code);
  console.log('ok  /health continua aberto; sem ADMIN_KEY no ambiente a leitura fica fechada');
  console.log('=== todos passaram');
})().catch((e) => { console.error('FALHOU: ' + (e.stack || e)); process.exit(1); });
