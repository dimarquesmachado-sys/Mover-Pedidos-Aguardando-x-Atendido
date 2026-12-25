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
    if (/monthly\/periods/.test(s) && op.semLista) { pedidos.push('periodos:falhou'); return resp(false, { erro: 'x' }, 500); }
    if (/monthly\/periods/.test(s)) {
      const lim = (/limit=(\d+)/.exec(s) || [])[1], off = Number((/offset=(\d+)/.exec(s) || [])[1] || 0), todos = op.periodos || PERIODOS;
      pedidos.push('periodos:' + lim + (off ? '@' + off : ''));
      if (op.lista) { const r = op.lista({ lim: lim == null ? null : Number(lim), off, todos, n: pedidos.filter((x) => /^periodos:/.test(x)).length }); if (r) return resp(r.st >= 200 && r.st < 300, r.corpo, r.st); }
      const corpo = { results: todos.slice(off, off + (lim == null ? 6 : Number(lim))).map((key) => ({ key })) };
      if (!op.semTotal) corpo.total = todos.length;   /* o ML diz quantos períodos a conta tem */
      return resp(true, corpo);
    }
    const k = (/periods\/key\/(\d{4}-\d{2}-\d{2})\//.exec(s) || [])[1];
    pedidos.push(k);
    if (op.detalhe) { const r = op.detalhe(k, pedidos.filter((x) => x === k).length); if (r) return r.texto != null ? { ok: r.st >= 200 && r.st < 300, status: r.st, text: async () => r.texto } : resp(r.st >= 200 && r.st < 300, r.corpo, r.st); }
    if (op.falha === k) return resp(false, { erro: 'x' }, 500);
    if (!/from_id=0$/.test(s)) return resp(true, { results: [] });
    const n = Number(k.replace(/\D/g, ''));
    return resp(true, { results: [{ charge_info: { detail_id: n, detail_amount: 5, transaction_detail: 'Custo por vender no Mercado Livre', detail_type: 'CHARGE' }, sales_info: { order_id: String(2000000000000000 + n), sale_date_time: k + 'T10:00:00' } }], last_id: n });
  };
  const deps = { CACHE_DIR: '/c', CONFERIDOS_FILE: '/c/conferidos.json', path, fetch,
    supaReq: async () => ({ ok: true, status: 200, body: '[]' }),
    readJson: (p, def) => (p in disco ? copia(disco[p]) : def),
    /* como o de produção (lib/checkout/base-funcoes): quando não grava, devolve false — não lança */
    writeJson: (p, v) => { if (op.naoGrava && op.naoGrava(p)) return false; disco[p] = copia(v); if (p === RODADA) fotos.push(copia(disco)); return true; } };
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
  assert.deepStrictEqual(a.disco[RODADA].alvos, PERIODOS);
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
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(f2.pedidos))), PERIODOS.slice(0, 3), 'rodada caducada não faz pular período (os 3 pedidos, do começo)');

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

  /* 6a) (Codex #1663) o disco não gravou as linhas do período (o writeJson de produção devolve false): ele NÃO conta como feito */
  const k1 = servidor({}, { naoGrava: (p) => p === '/c/_ml_billing.json' });
  await rodar(k1, 12);
  assert.deepStrictEqual(k1.disco[RODADA].feitos, [], 'período cujas linhas não foram pro disco não pode entrar nos feitos');
  assert.ok(!k1.disco[RODADA].fim, 'sem as linhas em disco a rodada não se encerra');
  assert.deepStrictEqual(k1.disco[RODADA].alvos, PERIODOS);
  const k2 = servidor(copia(k1.disco));
  await rodar(k2, 12, { soRetomar: true });
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(k2.pedidos))), PERIODOS, 'a retomada relê os períodos que não tinham sido gravados');
  assert.strictEqual(Object.keys(k2.disco['/c/_ml_billing.json'].tarifas).length, 4);
  assert.ok(k2.disco[RODADA].fim);

  /* 6a') a gravação FINAL não foi pro disco: os períodos estão feitos, mas a rodada não se encerra (a próxima chamada fecha) */
  let nGrav = 0;
  const k3 = servidor({}, { naoGrava: (p) => p === '/c/_ml_billing.json' && ++nGrav === PERIODOS.length + 1 });
  await rodar(k3, 12);
  assert.deepStrictEqual(k3.disco[RODADA].feitos, PERIODOS);
  assert.ok(!k3.disco[RODADA].fim, 'sem a gravação final em disco a rodada fica pendente');

  /* 6a'') o ML não entregou nem a LISTA dos períodos: a rodada já está registrada (pendente, sem alvo) e a próxima chamada a faz */
  const k4 = servidor({}, { semLista: true });
  await rodar(k4, 12);
  assert.ok(R.pendente(k4.disco[RODADA]), 'a rodada tem que ir pro disco ao COMEÇAR, antes de qualquer resposta do ML');
  assert.deepStrictEqual([k4.disco[RODADA].pedidos, k4.disco[RODADA].feitos, k4.disco[RODADA].alvos], [12, [], []]);
  const k5 = servidor(copia(k4.disco));
  await rodar(k5, 12, { soRetomar: true });
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(k5.pedidos))), PERIODOS);
  assert.ok(k5.disco[RODADA].fim);

  /* 6b) (Codex #1663) A LISTA DO ML ANDOU entre a interrupção e a retomada (virou o mês): o alvo mais antigo que faltava não se perde */
  const m1 = servidor({}, { periodos: ['2026-12-01', '2026-11-01', '2026-10-01'] });
  await rodar(m1, 3);
  const fotoM = m1.fotos.find((f) => f[RODADA].feitos.length === 2 && !f[RODADA].fim);
  assert.deepStrictEqual(fotoM[RODADA].alvos, ['2026-12-01', '2026-11-01', '2026-10-01'], 'os alvos da rodada ficam em disco');
  const m2 = servidor(copia(fotoM), { periodos: ['2027-01-01', '2026-12-01', '2026-11-01'] });
  await rodar(m2, 3, { soRetomar: true });
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(m2.pedidos))), ['2027-01-01', '2026-10-01'], 'lê o período novo e o alvo antigo que faltava (outubro)');
  assert.deepStrictEqual(m2.disco[RODADA].feitos.slice().sort(), ['2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01']);
  assert.ok(m2.disco[RODADA].fim);
  assert.ok(m2.disco['/c/_ml_billing.json'].periodos_ok['2026-10-01']);

  /* 6c) (24/12, o caso real da AMBTotal) A LISTA DE PERÍODOS VEIO CORTADA: a 1ª variante levou o limite do ML (400 com "code 429") e a
        2ª, sem limit, devolveu 6 dos 10 que a conta tem. A releitura pede o resto e lê os 10; o "primeiro período da conta" é o de abril */
  const DEZ = ['2027-01-01', '2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01', '2026-08-01', '2026-07-01', '2026-06-01', '2026-05-01', '2026-04-01'];
  const limite429 = { st: 400, corpo: { status: 400, type: 'BAD_REQUEST_ERROR', message: 'Http status error with code 429', path: '/monthly/periods' } };
  const n1 = servidor({ '/c/_ml_billing.json': { tarifas: {}, porDia: {}, periodo_primeiro: '2026-08-01' } }, { periodos: DEZ, lista: (q) => (q.n === 1 ? limite429 : null) });
  await rodar(n1, 12);
  assert.deepStrictEqual(n1.pedidos.filter((x) => /^periodos:/.test(x)), ['periodos:12', 'periodos:undefined', 'periodos:4@6'], 'tem que pedir o resto da lista pelo offset');
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(n1.pedidos))), DEZ, 'os 10 períodos da conta são lidos');
  assert.strictEqual(n1.disco['/c/_ml_billing.json'].periodo_primeiro, '2026-04-01', 'o primeiro período da conta é o de abril (a marca errada de agosto é corrigida)');
  assert.deepStrictEqual(n1.disco[RODADA].alvos, DEZ); assert.ok(n1.disco[RODADA].fim);
  assert.deepStrictEqual(n1.peca._mlb.periodos, DEZ, 'o status mostra a lista inteira');

  /* 6d) o resto da lista esbarra no limite do ML uma vez (429 puro e o 400 "code 429"): espera e pede de novo */
  for (const recusa of [{ st: 429, corpo: {} }, limite429]) {
    const n2 = servidor({}, { periodos: DEZ, lista: (q) => (q.n === 1 ? limite429 : (q.n === 3 ? recusa : null)) });
    await rodar(n2, 12);
    assert.deepStrictEqual(n2.pedidos.filter((x) => /^periodos:/.test(x)), ['periodos:12', 'periodos:undefined', 'periodos:4@6', 'periodos:4@6']);
    assert.deepStrictEqual(Array.from(new Set(soPeriodos(n2.pedidos))), DEZ); assert.ok(n2.disco[RODADA].fim);
  }

  /* 6e) o resto da lista NÃO veio (erro do ML): lê os 6 que tem, NÃO grava o primeiro período (nem mexe no que havia) e a rodada fica PENDENTE */
  const n3 = servidor({ '/c/_ml_billing.json': { tarifas: {}, porDia: {}, periodo_primeiro: '2026-04-01' } }, { periodos: DEZ, lista: (q) => (q.n === 1 ? limite429 : (q.off ? { st: 500, corpo: {} } : null)) });
  await rodar(n3, 12);
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(n3.pedidos))), DEZ.slice(0, 6));
  assert.strictEqual(n3.disco['/c/_ml_billing.json'].periodo_primeiro, '2026-04-01', 'lista cortada não pode gravar o primeiro período');
  assert.ok(!n3.disco[RODADA].fim && R.pendente(n3.disco[RODADA]), 'com a lista incompleta a rodada não se encerra');
  assert.deepStrictEqual(n3.disco[RODADA].feitos, DEZ.slice(0, 6));
  const n3b = servidor({}, { periodos: DEZ, lista: (q) => (q.n === 1 ? limite429 : (q.off ? { st: 500, corpo: {} } : null)) });
  await rodar(n3b, 12);
  assert.strictEqual(n3b.disco['/c/_ml_billing.json'].periodo_primeiro, undefined, 'lista cortada: sem marca de primeiro período');
  /* …e a chamada seguinte (o ML já respondendo) lê só os 4 que faltavam e fecha */
  const n4 = servidor(copia(n3.disco), { periodos: DEZ });
  await rodar(n4, 12, { soRetomar: true });
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(n4.pedidos))), DEZ.slice(6));
  assert.ok(n4.disco[RODADA].fim); assert.strictEqual(n4.disco['/c/_ml_billing.json'].periodo_primeiro, '2026-04-01');

  /* 6f) o primeiro período só é gravado com a lista INTEIRA da conta: pedindo 2 de 10 não grava; pedindo 12 de 4 grava; sem `total` na resposta não grava */
  const n5 = servidor({}, { periodos: DEZ }); await rodar(n5, 2);
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(n5.pedidos))), DEZ.slice(0, 2)); assert.strictEqual(n5.disco['/c/_ml_billing.json'].periodo_primeiro, undefined);
  assert.deepStrictEqual(n5.pedidos.filter((x) => /^periodos:/.test(x)), ['periodos:2'], 'quem pediu 2 e recebeu 2 não pede mais lista'); assert.ok(n5.disco[RODADA].fim);
  assert.strictEqual(a.disco['/c/_ml_billing.json'].periodo_primeiro, '2026-09-01', 'a conta de 4 períodos, lida inteira: o primeiro é o mais antigo');
  const n6 = servidor({}, { semTotal: true }); await rodar(n6, 12);
  assert.strictEqual(n6.disco['/c/_ml_billing.json'].periodo_primeiro, undefined, 'sem o total da conta não se sabe qual é o primeiro período');
  assert.deepStrictEqual(n6.pedidos.filter((x) => /^periodos:/.test(x)), ['periodos:12']); assert.ok(n6.disco[RODADA].fim, 'sem total, a lista que veio é a lista (como sempre foi)');

  /* 6g) (24/12) A CONTA COM 13 PERÍODOS (a Girassol e a GOOD): pedindo 12, o de 01/2026 fica de fora; pedindo 13 (ou mais), a lista vem
        de 12 em 12 e o resto pelo offset — os 13 são lidos e o primeiro período da conta é gravado */
  const TREZE = ['2027-01-01', '2026-12-01', '2026-11-01', '2026-10-01', '2026-09-01', '2026-08-01', '2026-07-01', '2026-06-01', '2026-05-01', '2026-04-01', '2026-03-01', '2026-02-01', '2026-01-01'];
  const t12 = servidor({}, { periodos: TREZE }); await rodar(t12, 12);
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(t12.pedidos))), TREZE.slice(0, 12));
  assert.strictEqual(t12.disco['/c/_ml_billing.json'].periodo_primeiro, undefined, 'com 12 de 13 não se viu a conta inteira');
  for (const quantos of [13, 24, 99]) {
    const t = servidor({}, { periodos: TREZE }); await rodar(t, quantos);
    assert.deepStrictEqual(t.pedidos.filter((x) => /^periodos:/.test(x)), ['periodos:12', 'periodos:1@12'], quantos + ': a lista vem de 12 em 12, o resto pelo offset');
    assert.deepStrictEqual(Array.from(new Set(soPeriodos(t.pedidos))), TREZE, quantos + ': os 13 períodos são lidos');
    assert.strictEqual(t.disco['/c/_ml_billing.json'].periodo_primeiro, '2026-01-01');
    assert.strictEqual(t.disco[RODADA].pedidos, Math.min(quantos, 24)); assert.ok(t.disco[RODADA].fim);
  }
  /* a conta com 30 períodos, pedidos 24: três pedaços de lista (12, 12 e nada mais) e 24 lidos */
  const TRINTA = Array.from({ length: 30 }, (_, i) => { const d = new Date(Date.UTC(2027, 0 - i, 1)); return d.toISOString().slice(0, 10); });
  const t30 = servidor({}, { periodos: TRINTA }); await rodar(t30, 24);
  assert.deepStrictEqual(t30.pedidos.filter((x) => /^periodos:/.test(x)), ['periodos:12', 'periodos:12@12']);
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(t30.pedidos))), TRINTA.slice(0, 24));
  assert.strictEqual(t30.disco['/c/_ml_billing.json'].periodo_primeiro, undefined);

  /* …e quando a 1ª consulta esbarra no limite e a reserva devolve só 6: o resto também vem em pedaços de no máximo 12 */
  const t30b = servidor({}, { periodos: TRINTA, lista: (q) => (q.n === 1 ? limite429 : null) }); await rodar(t30b, 24);
  assert.deepStrictEqual(t30b.pedidos.filter((x) => /^periodos:/.test(x)), ['periodos:12', 'periodos:undefined', 'periodos:12@6', 'periodos:6@18']);
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(t30b.pedidos))), TRINTA.slice(0, 24));

  /* 6h) (24/12) A LISTA MAIOR QUE O PEDIDO: pedidos 3, a 1ª consulta leva o limite e a reserva devolve 6 — só os 3 mais novos são lidos */
  const u1 = servidor({}, { periodos: DEZ, lista: (q) => (q.n === 1 ? limite429 : null) }); await rodar(u1, 3);
  assert.deepStrictEqual(u1.pedidos.filter((x) => /^periodos:/.test(x)), ['periodos:3', 'periodos:undefined'], 'com a lista já maior que o pedido não se pede mais lista');
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(u1.pedidos))), DEZ.slice(0, 3), 'pedidos 3: lê os 3 mais novos, não os 6 que a consulta reserva devolveu');
  assert.deepStrictEqual(u1.peca._mlb.periodos, DEZ.slice(0, 3)); assert.deepStrictEqual(u1.disco[RODADA].alvos, DEZ.slice(0, 3)); assert.ok(u1.disco[RODADA].fim);
  assert.strictEqual(u1.disco['/c/_ml_billing.json'].periodo_primeiro, undefined);
  /* …e sem `total` na resposta também */
  const u2 = servidor({}, { periodos: DEZ, semTotal: true, lista: (q) => (q.n === 1 ? limite429 : null) }); await rodar(u2, 2);
  assert.deepStrictEqual(Array.from(new Set(soPeriodos(u2.pedidos))), DEZ.slice(0, 2)); assert.ok(u2.disco[RODADA].fim);

  /* 6i) (24/12) O LIMITE DO ML NAS PÁGINAS DO PERÍODO vem como 429 OU como 400 "code 429": os dois são espera (pede a mesma página de
        novo), o período vem inteiro e nada é contado como erro */
  for (const recusa of [{ st: 429, corpo: {} }, limite429]) {
    const v = servidor({}, { detalhe: (k, n) => (k === '2026-11-01' && n <= 2 ? recusa : null) }); await rodar(v, 12);
    assert.strictEqual(v.peca._mlb.erros, 0, 'o limite do ML não é erro (' + recusa.st + ')');
    assert.strictEqual(v.pedidos.filter((x) => x === '2026-11-01').length, 4, 'duas recusas, a página que veio e a página vazia do fim: a mesma página é pedida de novo depois da espera');
    assert.deepStrictEqual(v.disco[RODADA].feitos, PERIODOS); assert.ok(v.disco[RODADA].fim);
    assert.strictEqual(v.peca._mlb.erros_lista, undefined);
  }
  /* …mas a espera tem teto: 15 por período; o ML que recusa sem parar vira erro (e a rodada segue pros outros períodos, sem ficar presa) */
  for (const recusa of [{ st: 429, corpo: {} }, limite429]) {
    const v = servidor({}, { detalhe: (k) => (k === '2026-11-01' ? recusa : null) }); await rodar(v, 12);
    assert.strictEqual(v.pedidos.filter((x) => x === '2026-11-01').length, 16, 'a 1ª tentativa + 15 esperas, e desiste desse período');
    assert.strictEqual(v.peca._mlb.erros, 1); assert.strictEqual(v.peca._mlb.rodando, false);
    assert.deepStrictEqual(v.disco[RODADA].feitos, ['2026-12-01', '2026-10-01', '2026-09-01']); assert.ok(!v.disco[RODADA].fim);
    assert.deepStrictEqual(v.peca._mlb.erros_lista.map((e) => [e.periodo, e.status]), [['2026-11-01', recusa.st]]);
  }
  /* o teto é POR PERÍODO (o contador zera no período seguinte) */
  { const v = servidor({}, { detalhe: (k, n) => (n <= 10 ? { st: 429, corpo: {} } : null) }); await rodar(v, 12);
    assert.strictEqual(v.peca._mlb.erros, 0); assert.ok(v.disco[RODADA].fim, '10 esperas em cada um dos 4 períodos: nenhum estoura o teto'); }
  /* um 400 que NÃO é o limite continua erro na hora */
  { const v = servidor({}, { detalhe: (k) => (k === '2026-11-01' ? { st: 400, corpo: { message: 'parametro invalido' } } : null) }); await rodar(v, 12);
    assert.strictEqual(v.pedidos.filter((x) => x === '2026-11-01').length, 1); assert.strictEqual(v.peca._mlb.erros, 1); }
  /* 6j) O STATUS MOSTRA O ERRO: período, endereço (sem o domínio), código e o começo da resposta — no erro HTTP e na resposta que não é JSON */
  { const v = servidor({}, { detalhe: (k) => (k === '2026-10-01' ? { st: 503, corpo: { message: 'fora do ar' } } : (k === '2026-09-01' ? { st: 200, texto: '<html>oops</html>' } : null)) }); await rodar(v, 12);
    assert.strictEqual(v.peca._mlb.erros, 2);
    const [e1, e2] = v.peca._mlb.erros_lista;
    assert.deepStrictEqual([e1.periodo, e1.status, e1.resposta], ['2026-10-01', 503, '{"message":"fora do ar"}']);
    assert.ok(/^\/billing\/integration\/periods\/key\/2026-10-01\//.test(e1.url) && !/mercadolibre/.test(e1.url), 'o endereço vai sem o domínio');
    assert.deepStrictEqual([e2.periodo, e2.status, e2.resposta], ['2026-09-01', 200, 'resposta que não é JSON (17 caracteres)']); }
  /* …no máximo 8 guardados, e a resposta cortada em 300 caracteres */
  { const muitos = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(2027, 0 - i, 1)); return d.toISOString().slice(0, 10); });
    const v = servidor({}, { periodos: muitos, detalhe: () => ({ st: 500, texto: 'x'.repeat(900) }) }); await rodar(v, 12);
    assert.strictEqual(v.peca._mlb.erros, 12); assert.strictEqual(v.peca._mlb.erros_lista.length, 8); assert.strictEqual(v.peca._mlb.erros_lista[0].resposta.length, 300); }
  /* rodada nova começa sem os erros da anterior */
  { let falhar = true; const v = servidor({}, { detalhe: (k) => (falhar && k === '2026-10-01' ? { st: 500, corpo: {} } : null) });
    await rodar(v, 12); assert.strictEqual(v.peca._mlb.erros_lista.length, 1);
    falhar = false; await rodar(v, 12); assert.strictEqual(v.peca._mlb.erros, 0); assert.strictEqual(v.peca._mlb.erros_lista, undefined); assert.ok(v.disco[RODADA].fim); }

  /* 7) vale pras três empresas (a peça é uma só) */
  for (const empresa of ['girassol', 'good']) {
    const j = servidor(copia(foto), { empresa });
    await rodar(j, 12, { soRetomar: true });
    assert.deepStrictEqual(Array.from(new Set(soPeriodos(j.pedidos))), PERIODOS.slice(2), empresa + ': não retomou');
  }

  /* 8) a peça pura: o que é pendente e o que o status mostra */
  const agora = Date.parse('2026-12-24T10:00:00Z');
  const reg = { pedidos: 12, feitos: ['2026-12-01', 'lixo', '2026-12-01', 7], inicio: '2026-12-24T07:07:00.000Z', retomadas: 2 };
  assert.deepStrictEqual(R.pendente(reg, agora), { pedidos: 12, feitos: ['2026-12-01'], alvos: [], inicio: '2026-12-24T07:07:00.000Z', retomadas: 2 });
  assert.deepStrictEqual(R.pendente(Object.assign({}, reg, { alvos: ['2026-11-01', 'x', '2026-11-01', '2026-12-01'] }), agora).alvos, ['2026-11-01', '2026-12-01']);
  for (const ruim of [null, 'x', {}, { pedidos: 0, inicio: reg.inicio }, { pedidos: 25, inicio: reg.inicio }, { pedidos: 2.5, inicio: reg.inicio }, { pedidos: 12, inicio: 'ontem' },
    { pedidos: 12, inicio: '2026-12-25T10:00:00Z' }, Object.assign({}, reg, { fim: '2026-12-24T08:00:00Z' })]) assert.strictEqual(R.pendente(ruim, agora), null, JSON.stringify(ruim));
  assert.strictEqual(R.pendente(reg, Date.parse(reg.inicio) + R.VALE_MS), null, 'no prazo exato já caducou');
  assert.ok(R.pendente(reg, Date.parse(reg.inicio) + R.VALE_MS - 1));
  assert.strictEqual(R.VALE_MS, 6 * 3600 * 1000, 'o prazo da rodada pendente é de 6 h (mais que isso a rotina da madrugada pularia o período corrente por tempo demais)');
  assert.deepStrictEqual(R.decidir(reg, 3, null, agora), { rodar: true, pedidos: 12, feitos: ['2026-12-01'], alvos: [], inicio: reg.inicio, retomadas: 3, retomada: true });
  assert.deepStrictEqual(R.decidir(Object.assign({}, reg, { alvos: ['2026-12-01', '2026-11-01'] }), 3, null, agora).alvos, ['2026-12-01', '2026-11-01']);
  assert.deepStrictEqual(R.alvosDaRodada({ alvos: ['2026-12-01', '2026-11-01', '2026-10-01'] }, ['2027-01-01', '2026-12-01', '2026-11-01']), ['2027-01-01', '2026-12-01', '2026-11-01', '2026-10-01'], 'o que o ML lista agora e, depois, o alvo que saiu da lista');
  assert.deepStrictEqual(R.alvosDaRodada(null, ['2026-12-01']), ['2026-12-01']);
  assert.deepStrictEqual(R.registro({ pedidos: 3, alvos: ['2026-12-01'], inicio: 'i', retomadas: 0 }, ['2026-12-01', '2026-12-01']), { pedidos: 3, feitos: ['2026-12-01'], alvos: ['2026-12-01'], inicio: 'i', retomadas: 0 });
  assert.strictEqual(R.decidir(Object.assign({}, reg, { pedidos: 2 }), 12, null, agora).pedidos, 12, 'quem pede MAIS que a pendente aumenta a rodada');
  assert.strictEqual(R.decidir(Object.assign({}, reg, { pedidos: 2 }), 12, { soRetomar: true }, agora).pedidos, 2, 'o tiro pós-boot não aumenta a rodada');
  assert.deepStrictEqual(R.decidir(null, 3, { soRetomar: true }, agora), { rodar: false });
  assert.deepStrictEqual(R.decidir(null, 99, null, agora), { rodar: true, pedidos: 24, feitos: [], alvos: [], inicio: '2026-12-24T10:00:00.000Z', retomadas: 0, retomada: false });
  assert.strictEqual(R.decidir(null, 0, null, agora).pedidos, 12, 'quem não diz quantos quer continua com 12');
  assert.strictEqual(R.decidir(null, 13, null, agora).pedidos, 13);
  assert.strictEqual(R.pendente({ pedidos: 24, inicio: reg.inicio }, agora).pedidos, 24, 'rodada de 24 períodos é pendente válida');
  assert.strictEqual(R.terminou([], []), false, 'lista vazia do ML não encerra rodada');
  assert.strictEqual(R.terminou(['a', 'b'], ['a']), false);
  assert.strictEqual(R.terminou(['a', 'b'], ['b', 'a', 'c']), true);
  const rs = R.resumo(reg, agora);
  assert.deepStrictEqual(R.resumo(Object.assign({}, reg, { alvos: ['2026-12-01', '2026-10-01', '2026-11-01'] }), agora).periodos_faltando, ['2026-11-01', '2026-10-01'], 'o status diz quais períodos ainda faltam');
  assert.strictEqual(rs.pendente, true); assert.strictEqual(rs.periodos_pedidos, 12); assert.deepStrictEqual(rs.periodos_feitos, ['2026-12-01']); assert.strictEqual(rs.retomadas, 2);
  assert.deepStrictEqual(R.resumo(Object.assign({}, reg, { fim: '2026-12-24T08:00:00Z' }), agora), { pendente: false, ultima_concluida_em: '2026-12-24T08:00:00Z' });
  assert.deepStrictEqual(R.resumo(null, agora), { pendente: false, ultima_concluida_em: null });

  /* 9) a rota: &do_zero=1 chega na releitura e o status mostra a rodada e os períodos inteiros */
  const fonte = require('fs').readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-painel-ml.js'), 'utf8');
  assert.ok(/mlBillingSync\(Number\(urlObj\.searchParams\.get\('periodos'\)\) \|\| 12, \{ doZero: \(urlObj\.searchParams\.get\('do_zero'\) \|\| ''\) === '1', baixar: /.test(fonte), 'a rota não passa o do_zero');
  assert.ok(/rodada: require\('\.\/ml-billing-retomada'\)\.resumo\(/.test(fonte) && /periodos_inteiros: b\.periodos_ok \|\| \{\}/.test(fonte), 'o status não mostra a rodada em disco / os períodos inteiros');

  console.log('OK: a releitura da fatura do ML continua depois do deploy — pula os períodos feitos, recomeça o do meio, segue os que faltam; o tiro pós-boot só retoma; erro não conta como feito; as três empresas');
})().catch((e) => { console.error('FALHOU:', e && e.stack || e); process.exit(1); });
