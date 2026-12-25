'use strict';
/* 25/12/2026 — O STATUS DA FATURA DO ML NÃO MOSTRA O COMPRADOR. As amostras guardavam a linha crua do ML, com o apelido de quem
   comprou. Roda a releitura de PRODUÇÃO nas três empresas, num ML de mentira que manda dado de comprador em todo canto, e lê o
   que a rota /ml-billing-status devolve: nada dele pode aparecer, e os campos úteis têm que continuar lá. */
const assert = require('assert');
const path = require('path');
const { criarMlBillingDaEmpresa } = require('../lib/checkout/ml-billing');
const { criarRotasML } = require('../lib/checkout/rotas-painel-ml');
const SEGREDOS = ['JOAODASILVA77', 'Joao da Silva', '987654321', 'Rua das Flores', 'campo secreto'];
const linha = { charge_info: { detail_id: 1, detail_amount: 5.5, transaction_detail: 'Custo por vender no Mercado Livre', detail_type: 'CHARGE' },
  sales_info: { order_id: '2000000000000001', sale_date_time: '2026-12-01T10:00:00', payer_nickname: 'JOAODASILVA77', buyer_id: 987654321, state_name: 'Joao da Silva' },
  shipping_info: { receiver_shipping_cost: 9.9, receiver_address: { rua: 'Rua das Flores' } }, novidade_do_ml: 'campo secreto JOAODASILVA77' };

(async () => {
  process.env.ADMIN_KEY = 'adm-t';
  const roda = async (empresa, detalhe, lista) => {
    const disco = {}, st = global.setTimeout, lg = console.log, er = console.error;
    const resp = (texto) => ({ ok: true, status: 200, text: async () => texto });
    const deps = { CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conf.json', path, supaReq: async () => ({ ok: true, status: 200, body: '[]' }),
      readJson: (p, d) => (p in disco ? JSON.parse(JSON.stringify(disco[p])) : d), writeJson: (p, v) => { disco[p] = JSON.parse(JSON.stringify(v)); return true; },
      fetch: async (u) => (/monthly\/periods/.test(u) ? resp(JSON.stringify(lista || { results: [{ key: '2026-12-01' }], total: 1 })) : resp(/from_id=0$/.test(u) ? detalhe : '{"results":[]}')) };
    const peca = criarMlBillingDaEmpresa(empresa, { deps: () => deps, mlTokenManager: () => ({ garantirTokenML: async () => 'tk' }) });
    const saidas = []; global.setTimeout = (f) => setImmediate(f); console.log = console.error = (...a) => saidas.push(a.join(' '));
    let out;
    try {
      await peca.mlBillingSync(lista && lista.total ? lista.total : 1); for (let i = 0; i < 300 && peca._mlcred.rodando; i++) await new Promise((k) => setImmediate(k));
      const R = criarRotasML({ EMPRESA: empresa, PREFIXO: '/x', CACHE_DIR: '/c', pathx: path, readJson: deps.readJson, _mlb: peca._mlb, lerChaveAdmin: () => 'adm-t', validarSessao: () => null, ehAdmin: () => false, semPeca: () => { throw new Error('sem peça'); }, json: (_r, c, b) => { assert.strictEqual(c, 200); out = b; } });
      await R({ headers: {} }, {}, '/x/ml-billing-status', 'GET', new URL('http://h/x/ml-billing-status'));
    } finally { global.setTimeout = st; console.log = lg; console.error = er; }
    const tudo = JSON.stringify(out) + saidas.join('\n');
    for (const s of SEGREDOS) assert.ok(!tudo.includes(s), empresa + ': apareceu "' + s + '" no status ou no log da fatura');
    return out;
  };
  for (const emp of ['girassol', 'good', 'amb']) {
    const o = await roda(emp, JSON.stringify({ results: [linha] }));
    for (const a of [o.amostra_item, o.amostra_venda]) {
      assert.ok(a && a.includes('payer_nickname') && a.includes('Custo por vender no Mercado Livre') && a.includes('2000000000000001') && a.includes('"detail_amount":5.5') && a.includes('2026-12-01T10:00:00') && a.includes('novidade_do_ml'), 'a amostra perdeu o que serve: ' + a);
      assert.ok(a.includes('"receiver_shipping_cost":9.9'), 'o frete do comprador é valor, não dado de pessoa');
    }
    assert.ok(o.detalhes.length === 1 && o.detalhes[0].resposta.includes('transaction_detail'), JSON.stringify(o.detalhes));
    assert.strictEqual(o.tarifas_guardadas, 1, 'a leitura em si não muda');
    /* resposta cortada no meio (não é JSON) */
    const c = await roda(emp, JSON.stringify({ results: [linha] }).slice(0, -5));
    assert.ok(c.status.erros > 0 && /não é JSON \(\d+ caracteres\)/.test(c.status.erros_lista[0].resposta));
  }
  /* lista de períodos num formato inesperado */
  const p = await roda('amb', '{"results":[]}', { outro: { payer_nickname: 'JOAODASILVA77' } });
  assert.ok(p.amostra_periodos && p.amostra_periodos.includes('payer_nickname'));
  /* o resto da lista, pedido pelo offset */
  const q = await roda('amb', '{"results":[]}', { results: [{ key: '2026-12-01' }], total: 3, dono: { payer_nickname: 'JOAODASILVA77' } });
  assert.ok(q.tentativas.length === 2 && /caracteres/.test(q.tentativas[1].resposta) && /2026-12-01/.test(q.tentativas[0].resposta) && /"total":3/.test(q.tentativas[0].resposta), JSON.stringify(q.tentativas));
  console.log('ok — o status da fatura do ML sai sem dado do comprador nas três empresas, e segue mostrando os campos e valores');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
