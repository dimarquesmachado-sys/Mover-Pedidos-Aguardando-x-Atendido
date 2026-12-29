'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* 23/12/2026 — a foto diária das promoções do Mercado Livre (lib/ml-promocoes-leitura) e a rota do admin
   `<prefixo>/promocoes-leitura` (lib/checkout/noturna-empresa). O dono: "veja aí tb a central de promoções do MLivre …
   tentar entender o q já foi feito, o q deu certo". O ML falso responde no FORMATO REAL que a sonda mostrou em 23/12
   (AMBTotal): SMART com meli_percentage/seller_percentage, DEAL só com faixas de preço, LIGHTNING com estoque. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../lib/ml-promocoes-leitura');
const N = require('../lib/checkout/noturna-empresa');

const TOKEN = 'TOKEN-PROMO-XYZ';
process.env.ADMIN_KEY = 'adm-promo';
const AGORA = Date.parse('2026-12-23T19:00:00Z');
const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'promo-'));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const erro = async (p, re) => { let e = null; try { await p; } catch (x) { e = x; } assert.ok(e && re.test(e.message), 'esperava ' + re + ', veio ' + (e && e.message)); };

const PROMOS = { results: [
  { id: 'LGH-MLB1000', type: 'LIGHTNING', status: 'started' },
  { id: 'P-MLB17937044', type: 'SMART', status: 'started', name: 'Com apoio publicitário', start_date: '2026-08-12T18:56:00Z', finish_date: '2027-01-01T02:50:00Z' },
  { id: 'P-MLB18441154', type: 'DEAL', status: 'pending', name: 'Anittaço', finish_date: '2027-01-18T03:00:00Z' },
  { id: '../../orders', type: 'DEAL' },
], paging: { total: 4 } };
const LGH = { results: [{ id: 'MLB7914992842', ref_id: 'CANDIDATE-X', status: 'candidate', price: 289.43, original_price: 327.9, max_discounted_price: 295.1, min_discounted_price: 65.58, suggested_discounted_price: 278.72, stock: { min: 5, max: 165 } }], paging: { total: 1, limit: 50 } };
const SMART = { results: [{ flex_available: false, id: 'MLB6802909718', status: 'started', price: 175, original_price: 187.9, offer_id: 'OFFER-1', meli_percentage: 6.9, seller_percentage: 0, start_date: '2026-12-23T12:09:39Z', end_date: '2026-12-24T02:59:59Z', buyer: { nome: 'não sai' } }], paging: { total: 1 } };
/* o DEAL em duas páginas, pelo cursor searchAfter */
const DEAL1 = { results: [{ id: 'MLB8225515064', status: 'candidate', original_price: 417.9, min_discounted_price: 83.58, max_discounted_price: 405.36, max_top_discounted_price: 384.46, suggested_discounted_price: 363.56 }], paging: { total: 2, limit: 1, searchAfter: 'abc123' } };
const DEAL2 = { results: [{ id: 'MLB7916003840', status: 'candidate', original_price: 134.9, suggested_discounted_price: 117.36 }], paging: { total: 2, limit: 1, searchAfter: 'def456' } };

function mlFalso(troca) {
  const vistos = [];
  const f = async (url, op) => {
    vistos.push({ url, op });
    const c = url.replace('https://api.mercadolibre.com', '');
    if (troca) { const r = troca(c); if (r) return { status: r[0], json: async () => r[1] }; }
    let corpo = { message: 'caminho não previsto: ' + c }, st = 500;
    if (c === '/users/me') { st = 200; corpo = { id: 3148025116, site_id: 'MLB', nickname: 'AMBTOTAL', email: 'x@y' }; }
    else if (c.startsWith('/seller-promotions/users/3148025116?app_version=v2')) { st = 200; corpo = PROMOS; }
    else if (c.startsWith('/seller-promotions/promotions/LGH-MLB1000/items?promotion_type=LIGHTNING')) { st = 200; corpo = LGH; }
    else if (c.startsWith('/seller-promotions/promotions/P-MLB17937044/items?promotion_type=SMART')) { st = 200; corpo = SMART; }
    else if (c.startsWith('/seller-promotions/promotions/P-MLB18441154/items?promotion_type=DEAL')) { st = 200; corpo = c.includes('search_after=abc123') ? DEAL2 : DEAL1; }
    return { status: st, json: async () => corpo };
  };
  f.vistos = vistos;
  return f;
}
const base = (o) => Object.assign({ empresa: 'ambtotal', garantirTokenML: async () => TOKEN, agora: AGORA, dorme: async () => {} }, o);

(async () => {
  /* 1. a foto do dia: todas as promoções válidas, todos os anúncios (paginação pelo cursor), só os campos da lista */
  {
    const d = pasta();
    const f = mlFalso();
    const foto = await P.lerDia(base({ CACHE_DIR: d, fetch: f }));
    assert.strictEqual(foto.dia, '2026-12-23');
    assert.deepStrictEqual(foto.promocoes.map((p) => [p.id, p.type, p.anuncios.length, p.total_anuncios]), [['LGH-MLB1000', 'LIGHTNING', 1, 1], ['P-MLB17937044', 'SMART', 1, 1], ['P-MLB18441154', 'DEAL', 2, 2]]);
    assert.ok(!f.vistos.some((v) => /orders/.test(v.url)), 'id fora do formato virou caminho');
    assert.ok(f.vistos.every((v) => v.op.method === 'GET'), 'só GET');
    /* a porcentagem do ML é do preço cheio: 6,9% de 187,90 é o desconto inteiro (12,90, não 12,97); a documentação, 5.000 → 3.000 com 20 + 20 */
    assert.deepStrictEqual([P.parteDoML(foto.promocoes[1].anuncios[0]), P.parteDoML({ original_price: 5000, price: 3000, meli_percentage: 20 }), P.parteDoML({ original_price: 377.9, price: 366.56, meli_percentage: 0.6 }), P.parteDoML({ original_price: 100, price: 90 }), P.parteDoML({ price: 90, meli_percentage: 5 }), P.parteDoML({ original_price: 90, price: 90, meli_percentage: 5 }), P.parteDoML(null)], [{ rs: 12.9, desconto: 12.9 }, { rs: 1000, desconto: 2000 }, { rs: 2.27, desconto: 11.34 }, null, null, null, null]);
    assert.deepStrictEqual(foto.promocoes[1].anuncios[0], { id: 'MLB6802909718', status: 'started', offer_id: 'OFFER-1', start_date: '2026-12-23T12:09:39Z', end_date: '2026-12-24T02:59:59Z', price: 175, original_price: 187.9, meli_percentage: 6.9, seller_percentage: 0 });
    assert.deepStrictEqual(foto.promocoes[0].anuncios[0].stock, { min: 5, max: 165 });
    assert.ok(!('meli_percentage' in foto.promocoes[2].anuncios[1]), 'campo que não veio virou número');
    assert.strictEqual(foto.chamadas, 6);
    const gravado = fs.readFileSync(path.join(d, P.PASTA, '2026-12-23.json'), 'utf8');
    assert.ok(!/TOKEN-PROMO|não sai|x@y/.test(gravado), 'token ou dado de gente gravado');
    assert.deepStrictEqual(P.resumo(foto)[1], { id: 'P-MLB17937044', tipo: 'SMART', nome: 'Com apoio publicitário', status: 'started', ate: '2027-01-01T02:50:00Z', anuncios: 1, total_anuncios: 1, por_status: { started: 1 }, com_parte_do_ml: 1 });
    /* 2. o mesmo dia de novo: nada vai ao ML */
    const f2 = mlFalso();
    assert.deepStrictEqual(await P.lerDia(base({ CACHE_DIR: d, fetch: f2 })), { pulado: true, dia: '2026-12-23' });
    assert.strictEqual(f2.vistos.length, 0);
    assert.strictEqual(P.estado(d).foto.promocoes.length, 3);
  }
  /* 3. erro no meio: para, sem foto pela metade, e a tentativa fica anotada — não tenta de novo no mesmo dia */
  {
    const d = pasta();
    const f = mlFalso((c) => (c.includes('P-MLB17937044') ? [429, { message: 'too many' }] : null));
    await erro(P.lerDia(base({ CACHE_DIR: d, fetch: f })), /NAO_SEI: .*respondeu 429/);
    assert.ok(!fs.existsSync(path.join(d, P.PASTA, '2026-12-23.json')));
    const f2 = mlFalso();
    const r = await P.lerDia(base({ CACHE_DIR: d, fetch: f2 }));
    assert.ok(r.pulado && /429/.test(r.falhou), JSON.stringify(r));
    assert.strictEqual(f2.vistos.length, 0);
    await erro(P.fotoDoDia(base({ CACHE_DIR: d, fetch: f2 })), /já falhou/);
  }
  /* 4. a paginação que repete a mesma página para (não conta o mesmo anúncio duas vezes) */
  {
    const d = pasta();
    const f = mlFalso((c) => (c.includes('P-MLB18441154') ? [200, DEAL1] : null));
    await erro(P.lerDia(base({ CACHE_DIR: d, fetch: f })), /repetiu a página/);
  }
  /* 4b. (Codex #1589) a paginação que para antes do total (sem cursor, ou o mesmo cursor com anúncio novo) é erro, sem foto */
  {
    const semCursor = { results: [DEAL1.results[0]], paging: { total: 3 } };
    const d1 = pasta();
    await erro(P.lerDia(base({ CACHE_DIR: d1, fetch: mlFalso((c) => (c.includes('P-MLB18441154') ? [200, semCursor] : null)) })), /parou em 1 de 3/);
    assert.ok(!fs.existsSync(path.join(d1, P.PASTA, '2026-12-23.json')));
    const mesmo = { results: [DEAL2.results[0]], paging: { total: 3, searchAfter: 'abc123' } };
    await erro(P.lerDia(base({ CACHE_DIR: pasta(), fetch: mlFalso((c) => (c.includes('search_after=abc123') ? [200, mesmo] : null)) })), /parou em 2 de 3/);
  }
  /* 4d. (29/12) o 403 diz o que o ML respondeu — sem nada que pareça token */
  { const recusa = (corpo) => P.lerDia(base({ CACHE_DIR: pasta(), fetch: mlFalso((c) => (c.startsWith('/seller-promotions/users/') ? [403, corpo] : null)) })).then(() => '', (e) => e.message);
    const inicio = 'NAO_SEI: GET /seller-promotions/users/', fim = async (corpo) => (await recusa(corpo)).split('respondeu 403')[1];
    assert.ok((await recusa({ message: 'x' })).startsWith(inicio));
    assert.deepStrictEqual([await fim({ message: 'caller is not\n authorized', error: 'forbidden' }), await fim({ error: 'forbidden' }), await fim({ message: 7 }), await fim(null), await fim({ message: '  ' })], [' (o ML disse: caller is not authorized)', ' (o ML disse: forbidden)', '', '', '']);
    const t = await fim({ message: 'invalid token APP_USR-1234567890-122911-abcdefabcdef0123456789-397644542 ' + 'z '.repeat(200) }); assert.ok(!/APP_USR|abcdef|397644542/.test(t) && t.length <= 136, t); }
  /* 4c. (29/12) UMA promoção sem a lista: com o total zero, o ML respondeu — ela entra vazia e as outras ficam; sem o total, é "não sei", com o formato */
  {
    const d = pasta(), foto = await P.lerDia(base({ CACHE_DIR: d, fetch: mlFalso((c) => (c.includes('P-MLB17937044') ? [200, { paging: { total: 0 } }] : null)) }));
    assert.deepStrictEqual(foto.promocoes.map((p) => [p.id, p.total_anuncios, p.anuncios.length]).filter((x) => x[0] === 'P-MLB17937044'), [['P-MLB17937044', 0, 0]]);
    assert.ok(foto.promocoes.length === 3 && foto.promocoes.some((p) => p.anuncios.length > 1), 'as outras promoções não podem se perder');
    for (const [veio, re] of [[{ paging: { total: 4 } }, /sem results — o ML mandou os campos paging$/], [{ message: 'x', status: 1 }, /os campos message,status$/], [{ results: 'x', paging: { total: 0 } }, /os campos results,paging$/], [{ paging: { total: '0' } }, /os campos paging$/]]) {
      const d2 = pasta(); await erro(P.lerDia(base({ CACHE_DIR: d2, fetch: mlFalso((c) => (c.includes('P-MLB17937044') ? [200, veio] : null)) })), re);
      assert.ok(!fs.existsSync(path.join(d2, P.PASTA, '2026-12-23.json')), 'foto gravada sem saber'); }
  }
  /* 5. lista sem results e desligada: recusa */
  {
    const f = mlFalso((c) => (c.startsWith('/seller-promotions/users/') ? [200, { paging: {} }] : null));
    await erro(P.lerDia(base({ CACHE_DIR: pasta(), fetch: f })), /veio sem results/);
    process.env.ML_PROMOCOES_LEITURA = 'desligada';
    await erro(P.lerDia(base({ CACHE_DIR: pasta(), fetch: mlFalso() })), /DESLIGADA/);
    delete process.env.ML_PROMOCOES_LEITURA;
  }
  /* 6. a rota do admin: só admin; sem agora, só o estado; ?agora=1 lê em segundo plano; &dia= devolve a foto */
  {
    const d = pasta();
    const f = mlFalso();
    const ctx = { empresa: 'amb', prefixo: '/amb-checkout-offline', cacheDir: d, fetch: f, garantirTokenML: async () => TOKEN,
      VERSAO: 'v', validarSessao: () => null, ehAdmin: () => false, json: (res, c, b) => { res.c = c; res.b = b; } };
    const n = N.criarNoturna(ctx);
    const chamar = async (q, chave) => {
      const res = { c: 0, b: null };
      assert.strictEqual(await n.rotas({ method: 'GET', headers: chave ? { 'x-admin-key': chave } : {} }, res, new URL('http://h/amb-checkout-offline/promocoes-leitura' + (q || ''))), true);
      return res;
    };
    assert.strictEqual((await chamar('?agora=1')).c, 404);
    let r = await chamar('', 'adm-promo');
    assert.deepStrictEqual([r.c, r.b.fotos_guardadas, f.vistos.length], [200, 0, 0]);
    assert.strictEqual((await chamar('?dia=23-12', 'adm-promo')).c, 400);
    assert.strictEqual((await chamar('?agora=1', 'adm-promo')).c, 202);
    for (let i = 0; i < 100; i++) { await espera(50); r = await chamar('', 'adm-promo'); if (!r.b.agora.rodando) break; }
    assert.ok(/promoção\(ões\), 4 anúncio/.test(r.b.agora.resultado), JSON.stringify(r.b.agora));
    assert.strictEqual(r.b.fotos_guardadas, 1);
    const hoje = r.b.dias[0];
    r = await chamar('?dia=' + hoje, 'adm-promo');
    assert.deepStrictEqual([r.c, r.b.promocoes.length], [200, 3]);
    assert.strictEqual((await chamar('?dia=2020-01-01', 'adm-promo')).c, 404);
    assert.ok(!/TOKEN-PROMO/.test(JSON.stringify(r.b)));
  }
  /* 7. o "Ler agora" (26/12): refaz a foto do dia, sem esperar o dia seguinte; a que falha não apaga a de antes; uma por vez; 10 minutos, menos a cortada */
  {
    const d = pasta(), MIN = 60000, foto = () => JSON.parse(fs.readFileSync(path.join(d, P.PASTA, '2026-12-23.json'), 'utf8')), le = (m, f, o) => P.lerDia(base(Object.assign({ CACHE_DIR: d, fetch: f, agora: AGORA + m * MIN, refazer: true }, o)));
    assert.strictEqual(P.naoPodeLer(d, AGORA), null); await erro(le(0, mlFalso(() => [429, {}])), /429/); assert.ok(/espere 10 minutos/.test(P.naoPodeLer(d, AGORA + 9 * MIN))); assert.strictEqual(P.naoPodeLer(d, AGORA + 10 * MIN), null);
    await le(10, mlFalso()); assert.strictEqual(foto().lido_em, new Date(AGORA + 10 * MIN).toISOString(), 'o início da leitura'); assert.ok(/espere/.test(P.naoPodeLer(d, AGORA + 11 * MIN)));
    await erro(le(30, mlFalso(() => [500, {}])), /500/); assert.strictEqual(foto().lido_em, new Date(AGORA + 10 * MIN).toISOString(), 'a foto de antes fica');
    let solta; const trava = new Promise((r) => { solta = r; }), boa = mlFalso(), p = le(50, async (u, o) => { await trava; return boa(u, o); }); assert.ok(P.rodando(d) && P.naoPodeLer(d, AGORA + 90 * MIN) === 'já está lendo'); await erro(le(51, mlFalso()), /EM_ANDAMENTO/); solta(); await p; assert.ok(!P.rodando(d) && foto().lido_em === new Date(AGORA + 50 * MIN).toISOString());
    const d2 = pasta(); fs.mkdirSync(path.join(d2, P.PASTA), { recursive: true }); fs.writeFileSync(path.join(d2, P.PASTA, '2026-12-23.tentativa.json'), JSON.stringify({ dia: '2026-12-23', inicio: new Date(AGORA).toISOString(), erro: null })); assert.strictEqual(P.naoPodeLer(d2, AGORA + MIN), null, 'o deploy cortou: lê já');
    /* cortada com uma foto mais velha do mesmo dia: também lê já (Codex #1980) */
    const d4 = pasta(); await le(0, mlFalso(), { CACHE_DIR: d4 }); fs.writeFileSync(path.join(d4, P.PASTA, '2026-12-23.tentativa.json'), JSON.stringify({ dia: '2026-12-23', inicio: new Date(AGORA + 20 * MIN).toISOString(), erro: null, manual: true })); assert.strictEqual(P.naoPodeLer(d4, AGORA + 21 * MIN), null);
    /* a pedida na tela que falhou não gasta a vez da madrugada; a da madrugada continua sendo uma por dia */
    const d5 = pasta(); await erro(le(0, mlFalso(() => [500, {}]), { CACHE_DIR: d5 }), /500/); assert.strictEqual((await P.lerDia(base({ CACHE_DIR: d5, fetch: mlFalso(), agora: AGORA + 120 * MIN }))).promocoes.length, 3);
    process.env.ML_PROMOCOES_LEITURA = 'desligada'; assert.ok(/desligada/.test(P.naoPodeLer(d2, AGORA))); delete process.env.ML_PROMOCOES_LEITURA;
    /* o painel diz que a última falhou, ou foi cortada */
    const painel = (q) => require('../lib/agentes-painel').montar({ empresa: 'ambtotal', CACHE_DIR: q, readJson: (a, x) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return x; } }, agora: AGORA + 60 * MIN, env: {}, dias: 30 }).promocoes;
    assert.deepStrictEqual([painel(d).parou, painel(d).lido_em, painel(d).lendo], [null, new Date(AGORA + 50 * MIN).toISOString(), false]); assert.ok(/reiniciou/.test(painel(d2).parou.erro)); await erro(le(55, mlFalso(() => [500, {}])), /500/); assert.ok(/500/.test(painel(d).parou.erro));
    /* a rota: só admin, só da tela */
    const f3 = mlFalso(), d3 = pasta(), n = N.criarNoturna({ empresa: 'amb', prefixo: '/x', cacheDir: d3, fetch: f3, garantirTokenML: async () => TOKEN, VERSAO: 'v', validarSessao: (c) => (c ? { nome: c } : null), ehAdmin: (s) => s.nome === 'diego', json: (res, c, b) => { res.c = c; res.b = b; } });
    const posta = async (h) => { const res = {}; await n.rotas({ method: 'POST', headers: Object.assign({ host: 'h', 'sec-fetch-site': 'same-origin', origin: 'http://h', cookie: 'diego' }, h) }, res, new URL('http://h/x/agentes-promo-ler')); return res.c; };
    assert.deepStrictEqual([await posta({ cookie: 'lucas' }), await posta({ 'sec-fetch-site': 'cross-site', origin: 'http://mau' }), f3.vistos.length, await posta(), await posta()], [404, 403, 0, 202, 409]); for (let i = 0; i < 200 && P.rodando(d3); i++) await espera(50); assert.strictEqual(P.estado(d3).foto.promocoes.length, 3); assert.strictEqual(await posta(), 409);
  }
  console.log('ok — promoções do ML: foto do dia só leitura, todos os anúncios pelo cursor, campos da lista, uma tentativa por dia, rota só admin');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
