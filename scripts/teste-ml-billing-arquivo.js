'use strict';
/* 25/12/2026 — A FATURA DO ML BAIXADA UMA VEZ SÓ ("tinha q ter um lugar, baixava e consultava sempre lá"). Roda a releitura de
   PRODUÇÃO nas três empresas, num ML de mentira com 5 períodos e páginas, e conta as chamadas: a 2ª releitura só vai ao ML nos 3
   últimos, e o resultado é idêntico ao que veio da rede. */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { criarMlBillingDaEmpresa } = require('../lib/checkout/ml-billing');
const A = require('../lib/checkout/ml-billing-arquivo');
const P = ['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01', '2026-08-01'];
const linha = (k, n) => ({ charge_info: { detail_id: Number(k.replace(/\D/g, '')) * 10 + n, detail_amount: 5 + n, transaction_detail: n ? 'Tarifa de envio extra ou intermunicipal' : 'Custo por vender no Mercado Livre', detail_type: 'CHARGE' },
  sales_info: { order_id: '200000000000000' + n, sale_date_time: k + 'T10:00:00', payer_nickname: 'JOAODASILVA77' }, shipping_info: { shipping_id: '4455' + n, receiver_shipping_cost: 2.5, receiver_address: { rua: 'Rua das Flores' } }, campo_novo: 'x' + n });

(async () => {
  const _D = Date.now;
  for (const emp of ['girassol', 'good', 'amb']) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlf-')); let pedidos = [], esperas = 0, quebra = null;
    const resp = (o, st) => ({ ok: !st, status: st || 200, text: async () => JSON.stringify(o) });
    const deps = { CACHE_DIR: dir, CONFERIDOS_FILE: path.join(dir, 'c.json'), path, supaReq: async () => ({ ok: true, status: 200, body: '[]' }),
      readJson: (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } }, writeJson: (p, v) => { fs.writeFileSync(p, JSON.stringify(v)); return true; },
      fetch: async (u) => { if (/monthly\/periods/.test(u)) return resp({ results: P.map((key) => ({ key })), total: P.length });
        const k = /key\/([\d-]+)\//.exec(u)[1], de = /from_id=(\d+)/.exec(u)[1]; pedidos.push(k + '@' + (de === '0' ? 0 : 1)); if (quebra === k && de !== '0') return resp({}, 500);
        return de === '0' ? resp({ results: [linha(k, 0), linha(k, 1)], last_id: 7 }) : resp({ results: [linha(k, 2)], last_id: 7 }); } };
    const peca = criarMlBillingDaEmpresa(emp, { deps: () => deps, mlTokenManager: () => ({ garantirTokenML: async () => 'tk' }) });
    const roda = async (o) => { pedidos = []; esperas = 0; const st = global.setTimeout, lg = console.log; global.setTimeout = (f, ms) => { if (ms === 13000) esperas++; return setImmediate(f); }; console.log = () => {};
      try { await peca.mlBillingSync(24, Object.assign({ doZero: true }, o)); for (let i = 0; i < 300 && peca._mlcred.rodando; i++) await new Promise((k) => setImmediate(k)); } finally { global.setTimeout = st; console.log = lg; }
      assert.ok(peca._mlb.msg === 'concluído', peca._mlb.msg); return deps.readJson(path.join(dir, '_ml_billing.json')); };
    const meses = () => Array.from(new Set(pedidos.map((x) => x.slice(0, 10))));

    /* 1ª vez: tudo do ML, e tudo guardado, sem o comprador e com os campos novos */
    const um = await roda(); assert.deepStrictEqual(meses(), P); assert.strictEqual(Object.keys(um.tarifas).length, 15);
    const cru = zlib.gunzipSync(fs.readFileSync(A.arquivo(dir, P[4]))).toString();
    assert.ok(!/JOAODASILVA77|Rua das Flores/.test(cru), 'o comprador foi pro disco'); assert.ok(/campo_novo/.test(cru) && /receiver_shipping_cost/.test(cru), 'a fatura guardada perdeu campo');
    /* 2ª: os 2 antigos vêm do disco, sem espera; o resultado é o mesmo, e a marca continua sendo de quando foi baixado */
    const esp1 = esperas; fs.unlinkSync(path.join(dir, '_ml_billing.json'));
    const dois = await roda(); assert.deepStrictEqual(meses(), P.slice(0, 3)); assert.ok(esperas < esp1 && esperas === 6, 'esperas: ' + esperas);
    assert.deepStrictEqual(dois.tarifas, um.tarifas); assert.deepStrictEqual(dois.porDia, um.porDia); assert.strictEqual(dois.periodos_ok[P[4]], um.periodos_ok[P[4]]);
    /* &baixar=1 vai ao ML em todos */
    await roda({ baixar: true }); assert.deepStrictEqual(meses(), P);
    /* &baixar=1 interrompido (um período antigo falhou): a retomada pós-deploy, que não repete a opção, continua baixando */
    quebra = P[4]; await roda({ baixar: true }); quebra = null;
    await roda({ doZero: false, soRetomar: true }); assert.deepStrictEqual(meses(), [P[4]], 'a retomada tem que baixar o que faltou, não ler do disco');
    /* pedido em cima de uma rodada comum pendente: os feitos dela podem ter vindo do disco, então começa do começo */
    quebra = P[0]; await roda(); quebra = null; await roda({ doZero: false, baixar: true }); assert.deepStrictEqual(meses(), P);
    /* e a opção não vaza pra rodada seguinte */
    await roda({ doZero: false }); assert.deepStrictEqual(meses(), P.slice(0, 3));
    /* arquivo cortado: baixa de novo e conserta */
    const arq = A.arquivo(dir, P[3]), bom = fs.readFileSync(arq); fs.writeFileSync(arq, bom.subarray(0, bom.length - 30));
    await roda(); assert.deepStrictEqual(meses(), P.slice(0, 4)); assert.ok(A.ler(dir, P[3]));
    /* sem uma página (a linha final diz quantas são): não vale */
    const ls = zlib.gunzipSync(fs.readFileSync(arq)).toString().split('\n'); ls.splice(1, 1); fs.writeFileSync(arq, zlib.gzipSync(ls.join('\n'))); assert.strictEqual(A.ler(dir, P[3]), null);
    /* foto de mês aberto (lida antes dos 60 dias): não vale */
    const g = A.gaveta(() => false); g.pagina({ results: [] }); assert.ok(g.guardar(dir, P[4], '2026-09-29T23:00:00Z')); assert.strictEqual(A.lerAntigo(dir, P[4], P), null);
    assert.ok(g.guardar && A.ler(dir, P[4]));
    const h = A.gaveta(() => false); h.pagina({ results: [] }); h.guardar(dir, P[4], '2026-09-30T00:00:00Z'); assert.ok(A.lerAntigo(dir, P[4], P));
    /* período que veio pela metade não é guardado */
    fs.rmSync(path.join(dir, A.PASTA), { recursive: true }); quebra = P[4]; const st = await roda(); assert.ok(st && !fs.existsSync(A.arquivo(dir, P[4])) && fs.existsSync(A.arquivo(dir, P[3])));
    fs.rmSync(dir, { recursive: true });
  }
  assert.strictEqual(A.ler('/nao-existe', P[0]), null); const g = A.gaveta(() => false); g.pagina({}); assert.strictEqual(g.guardar('/nao-existe', P[0], 'x'), false); assert.ok(!fs.existsSync('/nao-existe'));
  assert.strictEqual(A.arquivo('/a', P[0]).includes(A.PASTA), true); assert.strictEqual(Date.now, _D);
  console.log('ok — a fatura do ML fica guardada inteira, sem o comprador; o mês antigo é relido do disco com o mesmo resultado, nas três');
})().catch((e) => { console.error('FALHOU:', (e && e.stack) || e); process.exit(1); });
