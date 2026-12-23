'use strict';
/* 23/12/2026 — O ESTORNO DO MERCADO LIVRE ABATE A DESPESA DELE, NO DIA DA COBRANÇA. O dono: "tem q acontecer isso. não pode sumir dinheiro do
   nada" e "se a devolução dos 20 reais vir em outro dia, aí já atrapalha a visualização do dashboard, quando mostrando o dia". Código de produção:
     A  a classificação, com os textos REAIS das faturas das três empresas: Ads, Full e devolução abatem; o de venda cancelada e o bônus do
        Flex continuam à parte (já estão contados em outro lugar);
     B  a coleta: o estorno cai no dia da cobrança que o ML aponta; o `d` da linha não muda (a fatura do cartão fecha por ele); sem a
        cobrança gravada, fica no dia dele; o arquivo antigo é reclassificado sem consultar o ML;
     C  a fatura do cartão não muda de total nem de ciclo; a consulta da fatura mostra o mesmo dia que o dashboard. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { _mlbCategoria: cat } = require('../lib/checkout/ml-tarifa-categoria');
const { criarMlBillingDaEmpresa } = require('../lib/checkout/ml-billing');
const { consultar } = require('../lib/checkout/chat-fatura-ml');
const { faturas } = require('../lib/ml-fatura-cartao');

(async () => {
  /* ═══ A ═══ */
  for (const [t, c] of [['Cancelamento da tarifa por campanha de Publicidade de Seguidores', 'ads'], ['Anulación del cargo por campaña de publicidad de Products Ads', 'ads'],
    ['Cancelamento da tarifa por exceder espaço no Full', 'full'], ['Cancelamento da tarifa de devolução por envio externo ou intermunicipal', 'devolucao'], ['Cancelamento da tarifa por devolução', 'devolucao'],
    ['Cancelamento da tarifa de manutenção da Minha página', 'assinatura'],
    ['Cancelamento do Custo por vender no Mercado Livre', 'credito'], ['Cancelamento da tarifa de envio extra ou intermunicipal', 'credito'], ['Cancelamento do Custo por cobrar no Mercado Pago', 'credito'],
    ['Cancelamento da taxa de parcelamento', 'credito'], ['Cancelamento da taxa de recebimento', 'credito'], ['Cancelamento da tarifa por envios no Mercado Livre', 'credito'], ['Cancelamento da tarifa de venda', 'credito'],
    ['Bonificação por envio Flex', 'credito'], ['Bonificação de envio Full', 'credito'],
    ['Tarifa por campanha de publicidade de Product Ads', 'ads'], ['Tarifa de devolução', 'devolucao'], ['Custo por vender no Mercado Livre', 'comissao']]) assert.strictEqual(cat(t), c, t);

  /* ═══ B ═══ */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlest-')), arq = path.join(dir, '_ml_billing.json');
  const readJson = (p, def) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return def; } }, writeJson = (p, v) => { fs.writeFileSync(p, JSON.stringify(v)); return true; };
  const item = (id, t, v, dia, mais) => ({ charge_info: Object.assign({ detail_id: id, transaction_detail: t, detail_amount: v, detail_type: /^Cancel/.test(t) ? 'BONUS' : 'CHARGE', creation_date_time: dia + 'T10:00:00', debited_from_operation: /^Cancel/.test(t) ? 'YES' : 'NO' }, mais) });
  const ADS = 'Tarifa por campanha de Publicidade de Seguidores', EST = 'Cancelamento da tarifa por campanha de Publicidade de Seguidores';
  const itens = [item(1, ADS, 100, '2026-11-10'), item(2, ADS, 50, '2026-12-20'), item(3, EST, 20, '2026-12-20', { charge_bonified_id: 1 }), item(4, EST, 5, '2026-12-20', { charge_bonified_id: 999 }),
    item(5, 'Custo por vender no Mercado Livre', 30, '2026-11-10'), item(6, EST, 3, '2026-12-21', { charge_bonified_id: 5 })];
  /* de antes: gravado como crédito, sem a origem */
  writeJson(arq, { tarifas: { 77: { d: '2026-09-02', v: -8, c: 'credito', a: 'ads', o: null, t: EST, cartao: false } }, porDia: {} });
  const fetch = async (u) => ({ ok: true, status: 200, text: async () => JSON.stringify(/periods\?/.test(u) ? { results: [{ key: '2026-12-01' }] } : { results: /from_id=0$/.test(u) ? itens : [] }) });
  const deps = { CACHE_DIR: dir, CONFERIDOS_FILE: path.join(dir, 'c.json'), path, fetch, supaReq: async () => ({ ok: true, status: 200, body: '[]' }), readJson, writeJson };
  const P = criarMlBillingDaEmpresa('amb', { deps: () => deps, mlTokenManager: () => ({ garantirTokenML: async () => 'tk' }) });
  const st = global.setTimeout; global.setTimeout = (f) => setImmediate(f);
  const log = console.log; console.log = () => {};
  try { await P.mlBillingSync(1); for (let i = 0; i < 50; i++) await new Promise((k) => setImmediate(k)); } finally { global.setTimeout = st; console.log = log; }
  const b = readJson(arq, null);
  assert.deepStrictEqual(b.porDia, { '2026-09-02': { ads: -8 }, '2026-11-10': { ads: 80, comissao: 30 }, '2026-12-20': { ads: 45 }, '2026-12-21': { ads: -3 } }, JSON.stringify(b.porDia));
  assert.deepStrictEqual([b.tarifas[3].d, b.tarifas[3].e, b.tarifas[3].a, b.tarifas[77].c], ['2026-12-20', '1', 'ads', 'ads']);

  /* ═══ C ═══ */
  const antes = JSON.parse(JSON.stringify(b.tarifas)); for (const t of Object.values(antes)) { if (t.v < 0) t.c = 'credito'; delete t.e; }
  const total = (tar) => faturas(tar, { limite: 20 }).faturas.map((f) => [f.chave, f.total, f.composicao]);
  assert.deepStrictEqual(total(b.tarifas), total(antes), 'a fatura do cartão continua a mesma');
  const r = consultar({ CACHE_DIR: dir, readJson, validarPeriodo: (de, ate) => ({ de, ate, dias: 365 }), hoje: '2026-12-23' }, { de: '2026-11-10', ate: '2026-11-10', texto: 'seguidores' });
  assert.deepStrictEqual(r.total_por_onde_e_contado, { despesa_do_periodo: 80 }, JSON.stringify(r).slice(0, 400));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('ok — o estorno do ML abate a despesa dele no dia da cobrança; o de venda cancelada e o bônus do Flex seguem à parte; a fatura do cartão não muda');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
