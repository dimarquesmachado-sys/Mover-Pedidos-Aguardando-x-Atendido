'use strict';
/* 24/12/2026 — A RELEITURA DA FATURA DO ML CONTINUA DEPOIS DE UM DEPLOY. O dono disparou os 10 períodos da AMBTotal e três
   deploys seguidos mataram a rodada; a saída era disparar tudo de novo. "se parar no meio, reiniciando mes … e q ele reinicie
   automaticamente apos um deploy". O teste roda a releitura de PRODUÇÃO (lib/checkout/ml-billing › mlBillingSync) num ML de
   mentira com 4 períodos, "mata o processo" no meio (fotografa o disco depois de 2 períodos e sobe uma peça NOVA em cima da
   foto, como o servidor que reinicia) e confere o que a peça nova pede ao ML. */
const assert = require('assert');
const path = require('path');
const { criarMlBillingDaEmpresa } = require('../lib/checkout/ml-billing');
const R = require('../lib/checkout/ml-billing-retomada');

const PERIODOS = ['2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01'];
const RODADA = '/c/' + R.ARQUIVO;
const copia = (x) => JSON.parse(JSON.stringify(x));

/* um "servidor": o disco (que sobrevive), o ML de mentira e a peça de produção */
function servidor(disco, o) {
  const op = o || {}, pedidos = [], fotos = [];
  const resp = (ok, corpo, st) => ({ ok, status: st || (ok ? 200 : 500), text: async () => JSON.stringify(corpo) });
  const fetch = async (u) => {
    const s = String(u).replace('https://api.mercadolibre.com', '');
    if (/monthly\/periods/.test(s)) { pedidos.push('periodos:' + (/limit=(\d+)/.exec(s) || [])[1]); return resp(true, { results: PERIODOS.map((key) => ({ key })) }); }
    const k = (/periods\/key\/(\d{4}-\d{2}-\d{2})\//.exec(s) || [])[1];
    pedidos.push(k);
    if (op.falha === k) return resp(false, { erro: 'x' }, 500);
    if (!/from_id=0$/.test(s)) return resp(true, { results: [] });
    const n = Number(k.replace(/\D/g, ''));
    return resp(true, { results: [{ charge_info: { detail_id: n, detail_amount: 5, transaction_detail: 'Custo por vender no Mercado Livre', detail_type: 'CHARGE' }, sales_info: { order_id: String(2000000000000000 + n), sale_date_time: k + 'T10:00:00' } }], last_id: n });
  };
  const deps = { CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conferidos.json', path, fetch,
    supaReq: async () => ({ ok: true, status: 200, body: '[]' }),
    readJson: (p, def) => (p in disco ? copia(disco[p]) : def),
    writeJson: (p, v) => { disco[p] = copia(v); if (p === RODADA) fotos.push(copia(disco)); return true; } };
  const tk = op.semToken ? { garantirTokenML: async () => { throw new Error('sem token'); } } : { garantirTokenML: async () => 'tk' };
  const peca = criarMlBillingDaEmpresa(op.empresa || 'amb', { deps: () => deps, mlTokenManager: () => tk });
  return { peca, pedidos, fotos, disco };
}
async function rodar(s, ...args) {
  const st = global.setTimeout, lg = console.log; global.setTimeout = (f) => setImmediate(f); console.log = () => {};
  try { const r = await s.peca.mlBillingSync(...args); for (let i = 0; i < 300 && s.peca._mlcred.rodando; i++) await new Promise((ok) => setImmediate(ok)); return r; }
  finally { global.setTimeout = st; console.log = lg; }
}
const soPeriodos = (l) => l.filter((x) => !/^periodos:/.test(x));

(async () => {
  /* 1) a rodada inteira, sem interrupção: lê os 4, registra cada um e fecha */
  const a = servidor({});
  await rodar(a, 12);
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(a.pedidos))), PERIODOS, 'a rodada nova lê todos os períodos, na ordem do ML');
  assert.deepStrictEqual(a.disco[RODADA].feitos, PERIODOS);
  assert.ok(a.disco[RODADA].fim, 'a rodada que leu tudo se encerra');
  assert.strictEqual(a.disco[RODADA].pedidos, 12);
  assert.strictEqual(R.pendente(a.disco[RODADA]), null, 'rodada encerrada não é pendente');

  /* 2) O DEPLOY NO MEIO: a foto do disco com 2 períodos feitos é o que sobra quando o processo morre */
  const foto = a.fotos.find((f) => f[RODADA].feitos.length === 2 && !f[RODADA].fim);
  assert.ok(foto, 'o cenário não fotografou o meio da rodada');
  assert.deepStrictEqual(foto[RODADA].feitos, PERIODOS.slice(0, 2));
  assert.ok(foto['/c/_ml_billing.json'].periodos_ok['2026-11-01'], 'o período só conta como feito DEPOIS de as linhas dele estarem em disco');
  assert.strictEqual(Object.keys(foto['/c/_ml_billing.json'].tarifas).length, 2);

  /* 2a) o servidor novo, o tiro pós-boot (só retomar): pula os 2 feitos, lê os 2 que faltam e fecha */
  const b = servidor(copia(foto));
  await rodar(b, 12, { soRetomar: true });
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(b.pedidos))), PERIODOS.slice(2), 'a retomada só pede ao ML os períodos que faltavam');
  assert.strictEqual(b.pedidos[0], 'periodos:12', 'a retomada pede a lista com o tamanho da rodada interrompida');
  assert.deepStrictEqual(b.disco[RODADA].feitos, PERIODOS);
  assert.ok(b.disco[RODADA].fim);
  assert.strictEqual(b.disco[RODADA].retomadas, 1);
  assert.strictEqual(b.disco[RODADA].inicio, foto[RODADA].inicio, 'a rodada retomada é a MESMA (o começo não muda)');
  assert.strictEqual(Object.keys(b.disco['/c/_ml_billing.json'].tarifas).length, 4, 'as linhas dos períodos de antes da interrupção continuam lá');
  assert.strictEqual(b.peca._mlb.msg, 'concluído');

  /* 2a') o deploy ANTES de o 1º período terminar: a rodada já estava registrada (sem nenhum feito) e o servidor novo a faz inteira */
  assert.deepStrictEqual(a.fotos[0][RODADA].feitos, [], 'a rodada tem que ir pro disco ao COMEÇAR (um deploy no 1º período a perderia)');
  assert.ok(!a.fotos[0]['/c/_ml_billing.json'], 'a foto do começo é de antes de qualquer período gravado');
  const b0 = servidor(copia(a.fotos[0]));
  await rodar(b0, 12, { soRetomar: true });
  assert.strictEqual(b0.pedidos[0], 'periodos:12');
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(b0.pedidos))), PERIODOS);
  assert.ok(b0.disco[RODADA].fim);

  /* 2b) quem chega pedindo MENOS (a rotina da madrugada pede 2) continua a rodada grande, não a troca por uma pequena */
  const c = servidor(copia(foto));
  await rodar(c, 2);
  assert.strictEqual(c.pedidos[0], 'periodos:12');
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(c.pedidos))), PERIODOS.slice(2));
  assert.strictEqual(c.disco[RODADA].pedidos, 12);

  /* 2c) a rota com &do_zero=1 ignora a pendente e relê tudo */
  const d = servidor(copia(foto));
  await rodar(d, 12, { doZero: true });
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(d.pedidos))), PERIODOS);
  assert.strictEqual(d.disco[RODADA].retomadas, 0);
  assert.notStrictEqual(d.disco[RODADA].inicio, foto[RODADA].inicio);

  /* 3) sem rodada pendente, o tiro pós-boot NÃO relê nada (nem pede token, nem mexe no status) */
  for (const disco of [{}, copia(a.disco)]) {
    const e = servidor(disco); const antes = copia(e.peca._mlb), discoAntes = copia(disco);
    await rodar(e, 12, { soRetomar: true });
    assert.deepStrictEqual(e.pedidos, [], 'sem pendente, o tiro pós-boot não chama o ML');
    assert.deepStrictEqual(copia(e.peca._mlb), antes);
    assert.deepStrictEqual(disco, discoAntes);
  }

  /* 4) rodada velha (6 h ou mais) caducou: o tiro pós-boot não a retoma, e a chamada normal começa do começo */
  const velha = copia(foto); velha[RODADA].inicio = new Date(Date.now() - R.VALE_MS - 1000).toISOString();
  const f1 = servidor(copia(velha)); await rodar(f1, 12, { soRetomar: true });
  assert.deepStrictEqual(f1.pedidos, []);
  const f2 = servidor(copia(velha)); await rodar(f2, 3);
  assert.strictEqual(f2.pedidos[0], 'periodos:3');
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(f2.pedidos))), PERIODOS, 'rodada caducada não faz pular período');

  /* 5) período que deu ERRO não entra nos feitos: a rodada fica pendente e a chamada seguinte tenta só ele */
  const g = servidor({}, { falha: '2026-10-01' });
  await rodar(g, 12);
  assert.deepStrictEqual(g.disco[RODADA].feitos, ['2026-12-01', '2026-11-01', '2026-09-01']);
  assert.ok(!g.disco[RODADA].fim, 'faltando período, a rodada não se encerra');
  assert.ok(R.pendente(g.disco[RODADA]));
  const h = servidor(copia(g.disco));
  await rodar(h, 12, { soRetomar: true });
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(h.pedidos))), ['2026-10-01']);
  assert.ok(h.disco[RODADA].fim);

  /* 6) sem token do ML a pendente fica intacta (a próxima chamada retoma) */
  const i = servidor(copia(foto), { semToken: true });
  await rodar(i, 12, { soRetomar: true });
  assert.deepStrictEqual(i.disco[RODADA], foto[RODADA]);
  assert.deepStrictEqual(i.pedidos, []);

  /* 7) vale pras três empresas (a peça é uma só) */
  for (const empresa of ['girassol', 'good']) {
    const j = servidor(copia(foto), { empresa });
    await rodar(j, 12, { soRetomar: true });
    assert.deepStrictEqual(Array.from(new Set(soPeriodos(j.pedidos))), PERIODOS.slice(2), empresa + ': não retomou');
  }

  /* 8) a peça pura: o que é pendente e o que o status mostra */
  const agora = Date.parse('2026-12-24T10:00:00Z');
  const reg = { pedidos: 12, feitos: ['2026-12-01', 'lixo', '2026-12-01', 7], inicio: '2026-12-24T07:07:00.000Z', retomadas: 2 };
  assert.deepStrictEqual(R.pendente(reg, agora), { pedidos: 12, feitos: ['2026-12-01'], inicio: '2026-12-24T07:07:00.000Z', retomadas: 2 });
  for (const ruim of [null, 'x', {}, { pedidos: 0, inicio: reg.inicio }, { pedidos: 13, inicio: reg.inicio }, { pedidos: 2.5, inicio: reg.inicio }, { pedidos: 12, inicio: 'ontem' },
    { pedidos: 12, inicio: '2026-12-25T10:00:00Z' }, Object.assign({}, reg, { fim: '2026-12-24T08:00:00Z' })]) assert.strictEqual(R.pendente(ruim, agora), null, JSON.stringify(ruim));
  assert.strictEqual(R.pendente(reg, Date.parse(reg.inicio) + R.VALE_MS), null, 'no prazo exato já caducou');
  assert.ok(R.pendente(reg, Date.parse(reg.inicio) + R.VALE_MS - 1));
  assert.strictEqual(R.VALE_MS, 6 * 3600 * 1000, 'o prazo da rodada pendente é de 6 h (mais que isso a rotina da madrugada pularia o período corrente por tempo demais)');
  assert.deepStrictEqual(R.decidir(reg, 3, null, agora), { rodar: true, pedidos: 12, feitos: ['2026-12-01'], inicio: reg.inicio, retomadas: 3, retomada: true });
  assert.strictEqual(R.decidir(Object.assign({}, reg, { pedidos: 2 }), 12, null, agora).pedidos, 12, 'quem pede MAIS que a pendente aumenta a rodada');
  assert.strictEqual(R.decidir(Object.assign({}, reg, { pedidos: 2 }), 12, { soRetomar: true }, agora).pedidos, 2, 'o tiro pós-boot não aumenta a rodada');
  assert.deepStrictEqual(R.decidir(null, 3, { soRetomar: true }, agora), { rodar: false });
  assert.deepStrictEqual(R.decidir(null, 99, null, agora), { rodar: true, pedidos: 12, feitos: [], inicio: '2026-12-24T10:00:00.000Z', retomadas: 0, retomada: false });
  assert.strictEqual(R.decidir(null, 0, null, agora).pedidos, 12);
  assert.strictEqual(R.terminou([], []), false, 'lista vazia do ML não encerra rodada');
  assert.strictEqual(R.terminou(['a', 'b'], ['a']), false);
  assert.strictEqual(R.terminou(['a', 'b'], ['b', 'a', 'c']), true);
  const rs = R.resumo(reg, agora);
  assert.strictEqual(rs.pendente, true); assert.strictEqual(rs.periodos_pedidos, 12); assert.deepStrictEqual(rs.periodos_feitos, ['2026-12-01']); assert.strictEqual(rs.retomadas, 2);
  assert.deepStrictEqual(R.resumo(Object.assign({}, reg, { fim: '2026-12-24T08:00:00Z' }), agora), { pendente: false, ultima_concluida_em: '2026-12-24T08:00:00Z' });
  assert.deepStrictEqual(R.resumo(null, agora), { pendente: false, ultima_concluida_em: null });

  /* 9) a rota: &do_zero=1 chega na releitura e o status mostra a rodada e os períodos inteiros */
  const fonte = require('fs').readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-painel-ml.js'), 'utf8');
  assert.ok(/mlBillingSync\(Number\(urlObj\.searchParams\.get\('periodos'\)\) \|\| 12, \{ doZero: \(urlObj\.searchParams\.get\('do_zero'\) \|\| ''\) === '1' \}\)/.test(fonte), 'a rota não passa o do_zero');
  assert.ok(/rodada: require\('\.\/ml-billing-retomada'\)\.resumo\(/.test(fonte) && /periodos_inteiros: b\.periodos_ok \|\| \{\}/.test(fonte), 'o status não mostra a rodada em disco / os períodos inteiros');

  console.log('OK: a releitura da fatura do ML continua depois do deploy — pula os períodos feitos, recomeça o do meio, segue os que faltam; o tiro pós-boot só retoma; erro não conta como feito; as três empresas');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
