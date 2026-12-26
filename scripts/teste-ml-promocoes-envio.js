'use strict';
/* 🏷️ COLOCAR E TIRAR ANÚNCIO DE PROMOÇÃO DO ML (26/12/2026), com o código de produção e um ML de mentira que guarda o estado.
   A: quem pode, e a revisão guardada · B: o envio, o registro e a conferência · C: a dúvida (sem resposta, recusa, reinício) · D: tirar · E: as rotas · F: a tela */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const E = require('../lib/ml-promocoes-envio'), M = require('../lib/ml-promocoes-margem'), LA = require('../lib/ml-anuncios-leitura'), PR = require('../lib/ml-promocoes-leitura'), CF = require('../lib/agente-preco-config');
const dirs = [], cent = (v) => Math.round(v * 100) / 100, readJson = (a, p) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')); } catch (e) { return p; } };
const poe = (d, a, o) => { a = path.join(d, a); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, JSON.stringify(o)); };
const agora = Date.parse('2026-12-26T10:00:00-03:00'), IDS = ['MLB10001', 'MLB10002', 'MLB10003'];
const an = (id) => ({ id, titulo: 'T ' + id, categoria: 'MLB1', tipo: 'gold_pro', logistica: 'cross_docking', frete_gratis: true, flex: false, foto: null, skus: ['A'], sem_sku: 0, preco: 200, preco_cheio: null });
const tarifa = (p, pct) => ({ listing_type_id: 'gold_pro', sale_fee_amount: cent(p * pct / 100), sale_fee_details: { percentage_fee: pct, fixed_fee: 0 } });
function pasta(o) {
  const x = Object.assign({ tipo: 'DEAL', minima: true, certo: false }, o), d = fs.mkdtempSync(path.join(os.tmpdir(), 'promo-envio-')); dirs.push(d);
  poe(d, path.join(LA.PASTA, '2026-12-26.json'), { dia: '2026-12-26', lido_em: '2026-12-26T05:00:00Z', site: 'MLB', nivel: '5_green', anuncios: IDS.map(an), tarifas: { [LA.chaveTarifa(an('x'))]: tarifa(200, 16) }, pesos: { A: { peso_g: 1000, vendas: 3, de_acordo: 3, tabela: 'comum' } }, nao_lidos: [] });
  poe(d, '_custos.json', { A: { custo: 60 } }); poe(d, '_config-fiscal.json', { aliquotas: { '2026-12': 10 } }); if (x.minima) CF.gravarMinima(d, { empresa: 'ambtotal', pct: 5, rs: 1 });
  poe(d, path.join(PR.PASTA, '2026-12-26.json'), { dia: '2026-12-26', lido_em: '2026-12-26T05:30:00Z', promocoes: [{ id: 'P-MLB1', type: x.tipo, name: 'Férias', anuncios: IDS.map((id) => ({ id, status: 'candidate', original_price: 220, suggested_discounted_price: 180, min_discounted_price: 100, max_discounted_price: 190 })) }] });
  if (x.certo) poe(d, path.join(E.PASTA, '2026-11.jsonl'), { em: '2026-11-01T00:00:00Z', envio: 'v', promo: 'P-OUTRA', anuncio: 'MLB1', resultado: 'confirmado' });
  return d;
}
/* o ML: guarda como cada anúncio está; `escreve(metodo, id, corpo, estado)` pode trocar a resposta */
function ml(o) {
  const x = o || {}, est = new Map(IDS.map((id) => [id, { id, status: 'candidate', price: 0, original_price: 220, min_discounted_price: 100, max_discounted_price: 190 }])), escritas = [], f = async (url, op) => { const u = new URL(url), id = u.pathname.split('/').pop(); assert.strictEqual(op.headers.Authorization, 'Bearer tk-secreto');
    if (op.method === 'GET') { if (/listing_prices/.test(u.pathname)) return { status: 200, json: async () => tarifa(+u.searchParams.get('price'), x.pct || 16) }; if (x.lista && x.lista(escritas.length)) return { status: x.lista(escritas.length), json: async () => ({}) }; return { status: 200, json: async () => ({ results: [...est.values()].filter((q) => !q.fora).map((q) => Object.assign({}, q)), paging: { total: [...est.values()].filter((q) => !q.fora).length } }) }; }
    escritas.push([op.method, u.pathname + u.search, op.body ? JSON.parse(op.body) : null]); const e = est.get(id), r = x.escreve && x.escreve(op.method, id, est, escritas.length); if (r) { if (r === 'cai') throw new Error('ECONNRESET'); if (!r.aplica) return { status: r.status, json: async () => r.corpo || {} }; }
    if (op.method === 'POST') { e.status = x.agenda ? 'pending' : 'started'; e.price = JSON.parse(op.body).deal_price; } else { e.status = 'candidate'; e.price = 0; } if (r && r.status !== 200) return { status: r.status, json: async () => ({}) }; return { status: 200, json: async () => ({ price: e.price, original_price: 220 }) }; };
  return Object.assign(f, { escritas, est });
}
const base = (d, f, o) => Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, readJson, garantirTokenML: async () => 'tk-secreto', fetch: f, dorme: async () => {}, pausaMs: 0, agora, env: {} }, o);
const revisa = async (d, f, ids, preco) => { const r = await M.revisar(base(d, f, { promo: 'P-MLB1', itens: ids.map((anuncio) => ({ anuncio, preco: preco || 180 })) })); return { r, g: E.guardar({ empresa: 'ambtotal', CACHE_DIR: d, acao: 'entrar', r, agora }) }; };
const manda = async (d, f, revisao, o) => { const c = E.comecar(base(d, f, Object.assign({ revisao, quem: 'diego' }, o))); if (!c.ok) return c; await E._fim(c.envio); return E.andamento(c.envio); };
const res = (a) => a.itens.map((x) => x.resultado), linhas = (d) => fs.readFileSync(path.join(d, E.PASTA, '2026-12.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);

(async () => {
  /* ═══ A ═══ */
  let d = pasta(), f = ml(), { r, g } = await revisa(d, f, ['MLB10001']); assert.deepStrictEqual([g.pode, g.quantos, /^[0-9a-f]{24}$/.test(g.revisao), f.escritas], [true, 1, true, []], 'a revisão não escreve');
  const G = (o, r2) => E.guardar(Object.assign({ empresa: 'ambtotal', CACHE_DIR: d, acao: 'entrar', r: r2 || r, agora }, o));
  assert.deepStrictEqual([/liberado pra esta empresa/.test(G({ empresa: 'girassol' }).motivo), /liberado pra esta empresa/.test(G({ empresa: 'good' }).motivo), G({ empresa: 'girassol' }).revisao], [true, true, null]);
  process.env.ML_PROMOCOES_ENVIO = 'desligada'; assert.ok(/desligado no servidor/.test(G().motivo) && E.comecar(base(d, f, { revisao: g.revisao })).status === 403); delete process.env.ML_PROMOCOES_ENVIO;
  assert.ok(/ainda não é enviado/.test(G({}, Object.assign({}, r, { promocao: { id: 'P-MLB1', tipo: 'SMART' } })).motivo));
  assert.ok(/nenhum anúncio/.test((await revisa(pasta({ minima: false }), f, ['MLB10001'])).g.motivo), 'sem a mínima nada entra');
  assert.ok(/primeiro envio desta empresa é de 1 anúncio/.test((await revisa(d, f, ['MLB10001', 'MLB10002'])).g.motivo)); assert.strictEqual((await revisa(pasta({ certo: true }), f, ['MLB10001', 'MLB10002'])).g.pode, true);
  /* o número é de uma empresa, de uma pasta, por 10 minutos, uma vez */
  assert.deepStrictEqual([E.comecar(base(pasta(), f, { revisao: g.revisao })).status, E.comecar(base(d, f, { revisao: g.revisao, agora: agora + E.VALE_MS })).status, E.comecar(base(d, f, { revisao: 'x' })).status, f.escritas.length], [410, 410, 410, 0]);

  /* ═══ B ═══ */
  let a = await manda(d, f, g.revisao); assert.deepStrictEqual([res(a), a.itens[0].motivo, a.rodando, a.erro], [['confirmado'], 'está na promoção', false, null]);
  assert.deepStrictEqual(f.escritas, [['POST', '/seller-promotions/items/MLB10001?app_version=v2', { promotion_id: 'P-MLB1', promotion_type: 'DEAL', deal_price: 180 }]]);
  assert.strictEqual((await manda(d, f, g.revisao)).status, 410, 'a mesma revisão não vai duas vezes'); assert.strictEqual(f.escritas.length, 1);
  let l = linhas(d); assert.deepStrictEqual([l.map((x) => x.resultado), l[0].quem, l[0].de, l[0].para, l[0].sobra], [['enviando', 'enviado', 'confirmado'], 'diego', 200, 180, r.itens[0].conta.sobra]); assert.ok(!JSON.stringify(l).includes('tk-secreto'));
  /* a lista da tela já mostra o que foi feito depois da foto */
  let L = E.comEnvios(M.listar(base(d, f, { promo: 'P-MLB1' })), d); const q = (id) => L.itens.find((x) => x.anuncio === id); assert.deepStrictEqual([q('MLB10001').situacao, q('MLB10001').preco, q('MLB10002').situacao, L.envios.length, L.envios[0].resultado], ['dentro', 180, 'pode', 1, 'confirmado']);
  L = E.comEnvios(Object.assign(M.listar(base(d, f, { promo: 'P-MLB1' })), { lido_em: '2026-12-27T05:00:00Z' }), d); assert.strictEqual(q('MLB10001').situacao, 'pode', 'a foto mais nova vence o registro');
  /* já deu certo uma vez: vários */
  let v = await revisa(d, f, ['MLB10002', 'MLB10003'], 175); a = await manda(d, f, v.g.revisao); assert.deepStrictEqual([res(a), f.escritas.length], [['confirmado', 'confirmado'], 3]);
  { const e = pasta(), g2 = ml({ agenda: true }), w = await revisa(e, g2, ['MLB10001']); a = await manda(e, g2, w.g.revisao); assert.deepStrictEqual([res(a), a.itens[0].motivo], [['confirmado'], 'vai entrar quando a promoção começar']); assert.strictEqual(E.comEnvios(M.listar(base(e, g2, { promo: 'P-MLB1' })), e).itens.find((x) => x.anuncio === 'MLB10001').situacao, 'vai'); }
  /* confere tudo de novo na hora */
  { const e = pasta({ certo: true }), g2 = ml(), w = await revisa(e, g2, IDS); g2.est.get('MLB10001').status = 'started'; g2.est.get('MLB10002').max_discounted_price = 150; a = await manda(e, g2, w.g.revisao); assert.deepStrictEqual([res(a), /mudou desde a revisão: já está dentro/.test(a.itens[0].motivo), g2.escritas.length], [['nao_enviado', 'nao_enviado', 'confirmado'], true, 1]);
    const h = pasta(), x = { pct: 16 }, g3 = ml(x), w3 = await revisa(h, g3, ['MLB10001']); x.pct = 18; a = await manda(h, g3, w3.g.revisao); assert.deepStrictEqual([res(a), /sobra menos/.test(a.itens[0].motivo), g3.escritas.length], [['nao_enviado'], true, 0]);
    const h4 = pasta(), g4 = ml({ lista: () => null }), w4 = await revisa(h4, g4, ['MLB10001']), g5 = ml({ lista: () => 500 }); a = await manda(h4, g5, w4.g.revisao); assert.ok(/respondeu 500/.test(a.erro) && g5.escritas.length === 0 && a.itens[0].resultado === 'nao_enviado'); }
  /* sem conseguir anotar, não envia */
  { const e = pasta(), g2 = ml(), w = await revisa(e, g2, ['MLB10001']); fs.mkdirSync(path.join(e, 'agentes-preco'), { recursive: true }); fs.writeFileSync(path.join(e, E.PASTA), 'x'); a = await manda(e, g2, w.g.revisao); assert.deepStrictEqual([res(a), g2.escritas.length], [['nao_enviado'], 0]); }
  /* um por vez */
  { const e = pasta({ certo: true }), g2 = ml(), w1 = await revisa(e, g2, ['MLB10001']), w2 = await revisa(e, g2, ['MLB10002']), c = E.comecar(base(e, g2, { revisao: w1.g.revisao })); assert.strictEqual(E.comecar(base(e, g2, { revisao: w2.g.revisao })).status, 409); await E._fim(c.envio); assert.deepStrictEqual(res(await manda(e, g2, w2.g.revisao)), ['confirmado'], 'o que esperou continua valendo'); }

  /* ═══ C ═══ */
  const caso = async (escreve, o) => { const e = pasta({ certo: true }), g2 = ml(Object.assign({ escreve }, o)), w = await revisa(e, g2, ['MLB10001', 'MLB10002']); const y = await manda(e, g2, w.g.revisao); return { y, g2, e }; };
  let c = await caso((m, id) => (id === 'MLB10001' ? { status: 400, corpo: { message: 'deal_price does not comply' } } : null)); assert.deepStrictEqual([res(c.y), /recusou \(400: deal_price does not comply\)/.test(c.y.itens[0].motivo)], [['recusado', 'confirmado'], true], 'a recusa de um não para os outros');
  c = await caso(() => ({ status: 401 })); assert.deepStrictEqual([res(c.y), c.g2.escritas.length], [['recusado', 'nao_enviado'], 1], 'sem acesso: para');
  /* sem resposta, mas o ML fez: a conferência diz, e o próximo não vai */
  c = await caso((m, id, est) => { Object.assign(est.get(id), { status: 'started', price: 180 }); return 'cai'; }); assert.deepStrictEqual([res(c.y), c.g2.escritas.length], [['confirmado', 'nao_enviado'], 1], 'nunca repete sozinho');
  c = await caso(() => ({ status: 503 })); assert.deepStrictEqual([res(c.y), /respondeu 503, e na promoção ele aparece só como convidado/.test(c.y.itens[0].motivo), c.g2.escritas.length], [['nao_confirmado', 'nao_enviado'], true, 1]);
  c = await caso(() => ({ status: 429 }), { lista: (n) => (n ? 500 : null) }); assert.ok(res(c.y)[0] === 'nao_confirmado' && /não deu pra conferir/.test(c.y.itens[0].motivo));
  c = await caso((m, id, est) => { Object.assign(est.get(id), { status: 'started', price: 150 }); return { status: 200 }; }); assert.ok(res(c.y)[0] === 'nao_confirmado' && /dentro a R\$ 150,00/.test(c.y.itens[0].motivo), 'entrou noutro preço: não é "feito"');
  /* o que não foi fica no registro, com o motivo (Codex #1955) */
  { const h = E.historico(c.e).filter((x) => x.promo === 'P-MLB1'); assert.ok(h.length === 2 && h.every((x) => x.motivo)); }
  c = await caso(() => ({ status: 503 })); { const h = E.historico(c.e).find((x) => x.anuncio === 'MLB10002'); assert.deepStrictEqual([h.resultado, /parei antes dele/.test(h.motivo), h.quem, h.para], ['nao_enviado', true, 'diego', 180]); }
  { const e = pasta(), g2 = ml(), w = await revisa(e, g2, ['MLB10001']); g2.est.get('MLB10001').status = 'started'; await manda(e, g2, w.g.revisao); assert.ok(E.historico(e).length === 1 && /mudou desde a revisão/.test(E.historico(e)[0].motivo)); }
  { const e = pasta(), w = await revisa(e, ml(), ['MLB10001']); await manda(e, ml({ lista: () => 500 }), w.g.revisao); assert.ok(E.historico(e).length === 1 && /respondeu 500/.test(E.historico(e)[0].motivo)); }
  /* a renovação do acesso que emudece: não anota "enviando", não manda (nem quando ela volta, tarde) e solta a vez */
  { const e = pasta({ certo: true }), g2 = ml(), w = await revisa(e, g2, ['MLB10001', 'MLB10002']); let n = 0, solta = null; const trava = async () => (++n === 1 ? 'tk-secreto' : new Promise((y) => { solta = y; }));
    a = await manda(e, g2, w.g.revisao, { garantirTokenML: trava, prazoMs: 60 }); assert.deepStrictEqual([res(a), a.rodando, /não liberou o acesso/.test(a.itens[0].motivo)], [['nao_enviado', 'nao_enviado'], false, true]); solta('tk-secreto'); await new Promise((y) => setTimeout(y, 30)); assert.ok(g2.escritas.length === 0 && !linhas(e).some((x) => x.resultado === 'enviando'));
    const w2 = await revisa(e, g2, ['MLB10001']); let k = 0; a = await manda(e, g2, w2.g.revisao, { garantirTokenML: async () => { if (++k > 1) throw new Error('x'); return 'tk-secreto'; } }); assert.deepStrictEqual([res(a), a.erro], [['nao_enviado'], null]); }
  /* o ML demora pra mostrar: a conferência insiste (só lendo) antes de dizer que não sabe */
  { let lidas = 0; c = await caso((m, id, est) => { const e = est.get(id); Object.defineProperty(e, 'status', { enumerable: true, configurable: true, get: () => (lidas++ > 5 ? 'started' : 'candidate'), set() {} }); e.price = 180; return { status: 200 }; }); assert.strictEqual(res(c.y)[0], 'confirmado', JSON.stringify(c.y.itens[0])); }
  /* a linha cortada por uma queda não engole a próxima */
  { const e = pasta(), g2 = ml(), w = await revisa(e, g2, ['MLB10001']), a2 = path.join(e, E.PASTA, '2026-12.jsonl'); fs.mkdirSync(path.dirname(a2), { recursive: true }); fs.writeFileSync(a2, '{"em":"2026-12-26T1'); await manda(e, g2, w.g.revisao); assert.deepStrictEqual(fs.readFileSync(a2, 'utf8').split('\n').map((x) => { try { return JSON.parse(x).resultado; } catch (y) { return x ? 'cortada' : 'fim'; } }), ['cortada', 'enviando', 'enviado', 'confirmado', 'fim']); }
  /* o serviço caiu no meio do envio */
  { const e = pasta(); poe(e, path.join(E.PASTA, '2026-12.jsonl'), { em: '2026-12-26T12:00:00Z', envio: 'morto', acao: 'entrar', promo: 'P-MLB1', anuncio: 'MLB10001', para: 180, resultado: 'enviando' }); const h = E.historico(e)[0]; assert.deepStrictEqual([h.resultado, /reiniciou no meio/.test(h.motivo), E.jaDeuCerto(e)], ['nao_confirmado', true, false]); assert.strictEqual(E.comEnvios(M.listar(base(e, f, { promo: 'P-MLB1' })), e).itens[0].situacao, 'pode'); }

  /* ═══ D ═══ */
  { const R = await M.revisarSaida(base(d, f, { promo: 'P-MLB1', itens: ['MLB10001', 'MLB19999'] })); assert.deepStrictEqual([R.itens[0].impede, R.itens[0].preco_hoje, R.itens[0].preco, R.itens[1].impede.length], [[], 180, 220, 1]);
    const w = E.guardar({ empresa: 'ambtotal', CACHE_DIR: d, acao: 'sair', r: R, agora }); assert.strictEqual(w.quantos, 1); const n = f.escritas.length; a = await manda(d, f, w.revisao); assert.deepStrictEqual([res(a), a.itens[0].motivo, f.escritas.slice(n)], [['confirmado'], 'saiu da promoção', [['DELETE', '/seller-promotions/items/MLB10001?app_version=v2&promotion_type=DEAL&promotion_id=P-MLB1', null]]]);
    const jeito = () => { const x = E.comEnvios(M.listar(base(d, f, { promo: 'P-MLB1' })), d).itens.find((y) => y.anuncio === 'MLB10001'); return [x.situacao, x.livre, x.preco]; }; assert.deepStrictEqual(jeito(), ['pode', true, 180], 'saiu e o ML ainda convida: dá pra ativar de novo, no preço em que estava');
    const a3 = path.join(d, E.PASTA, '2026-12.jsonl'), u = fs.readFileSync(a3, 'utf8'); fs.writeFileSync(a3, u.replace(/"ficou":"candidate"/g, '"ficou":null')); assert.deepStrictEqual(jeito(), ['saiu', true, 180]); fs.writeFileSync(a3, u);
    assert.deepStrictEqual([R.itens[0].esta, R.itens[1].esta, a.itens[0].ficou], ['started', null, 'candidate'], 'a tela sabe como ele está'); }

  /* tirar sem resposta e sem conseguir ler a promoção: não se sabe, e não libera o envio de vários (Codex #1955) */
  { const e2 = pasta(), g3 = ml({ escreve: () => ({ status: 503 }), lista: (n) => (n ? 500 : null) }); g3.est.get('MLB10001').status = 'started'; const R = await M.revisarSaida(base(e2, g3, { promo: 'P-MLB1', itens: ['MLB10001'] })), w = E.guardar({ empresa: 'ambtotal', CACHE_DIR: e2, acao: 'sair', r: R, agora }); a = await manda(e2, g3, w.revisao); assert.deepStrictEqual([res(a), /não deu pra conferir/.test(a.itens[0].motivo), E.jaDeuCerto(e2)], [['nao_confirmado'], true, false]); }

  /* ═══ E ═══ */
  process.env.ADMIN_KEY = 'adm-ev'; const e = pasta(), g2 = ml(), N = require('../lib/checkout/noturna-empresa'), cria = (o) => N.criarNoturna(Object.assign({ empresa: 'amb', prefixo: '/x', cacheDir: e, fetch: g2, garantirTokenML: async () => 'tk-secreto', VERSAO: 'v', validarSessao: (k) => (k ? { nome: k } : null), ehAdmin: (s) => s.nome === 'diego', json: (z, s, o2) => { z.s = s; z.o = o2; } }, o)), nn = cria();
  const chama = async (n, metodo, c2, h) => { const z = {}; await n.rotas({ method: metodo, headers: Object.assign({ host: 'h', 'sec-fetch-site': 'same-origin', origin: 'http://h', cookie: 'diego' }, h) }, z, new URL('http://h/x' + c2)); for (let i = 0; i < 400 && !z.s; i++) await new Promise((y) => setTimeout(y, 25)); return z; };
  let z = await chama(nn, 'POST', '/agentes-promo-revisar?promo=P-MLB1&itens=MLB10001:180'); assert.ok(z.s === 200 && z.o.envio.pode && z.o.sair === false, JSON.stringify(z)); const rv = z.o.envio.revisao, env = '/agentes-promo-enviar?revisao=' + rv;
  assert.deepStrictEqual([(await chama(nn, 'POST', env, { cookie: 'lucas' })).s, (await chama(nn, 'POST', env, { 'sec-fetch-site': 'cross-site', origin: 'http://mau' })).s, (await chama(nn, 'POST', '/agentes-promo-enviar?revisao=1')).s, (await chama(cria({ garantirTokenML: undefined }), 'POST', env)).s, (await chama(cria({ empresa: 'good' }), 'POST', env)).s, (await chama(nn, 'GET', '/agentes-promo-envio?revisao=' + rv)).s, (await chama(nn, 'POST', '/agentes-promo-revisar?promo=P-MLB1&sair=MLB10001,MLB10001')).s, g2.escritas.length], [404, 403, 400, 503, 403, 404, 400, 0]);
  z = await chama(nn, 'POST', env); assert.strictEqual(z.s, 202); for (let i = 0; i < 400; i++) { z = await chama(nn, 'GET', '/agentes-promo-envio?revisao=' + rv); if (!z.o.rodando) break; await new Promise((y) => setTimeout(y, 50)); } assert.deepStrictEqual([z.o.itens[0].resultado, g2.escritas.length, linhas(e)[0].quem], ['confirmado', 1, 'diego']); assert.strictEqual((await chama(nn, 'GET', '/agentes-promo-envio?revisao=' + rv, { cookie: 'lucas' })).s, 404); assert.strictEqual((await chama(nn, 'POST', env)).s, 410);
  z = await chama(nn, 'POST', '/agentes-promo-revisar?promo=P-MLB1&sair=MLB10001'); assert.ok(z.s === 200 && z.o.sair === true && z.o.envio.pode);

  /* ═══ F ═══ */
  { const js = /<script>\n'use strict';([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'agentes.html'), 'utf8'))[1], el = {}, linha = {}, pediu = [], ouve = {}, espera = []; let naHora = 'ok', and = null;
    const doc = { getElementById: (i) => el[i] || (el[i] = { value: '', innerHTML: '', addEventListener() {} }), querySelector: (q) => { const m = /data-linha="(.+)"/.exec(q); return m ? linha[m[1]] || (linha[m[1]] = {}) : null; }, querySelectorAll: () => [], addEventListener: (t2, fn) => { (ouve[t2] = ouve[t2] || []).push(fn); } };
    const d6 = pasta(), f6 = ml(), LI = Object.assign(E.comEnvios(M.listar(base(d6, f6, { promo: 'P-MLB1' })), d6), { envia: true }), w = await revisa(d6, f6, ['MLB10001']), ENTRA = Object.assign({ ok: true, sair: false }, w.r, { envio: w.g }), SAI = Object.assign({}, ENTRA, { sair: true, itens: [Object.assign({}, ENTRA.itens[0], { conta: null, esta: 'started' })] }), geral = require('../lib/agentes-painel').montar({ empresa: 'ambtotal', CACHE_DIR: d6, readJson, agora, env: {}, dias: 30 });
    let RV = ENTRA; LI.itens[1] = Object.assign({}, LI.itens[1], { situacao: 'dentro', livre: false }); LI.envios = [{ em: '2026-12-26T12:00:00Z', acao: 'entrar', anuncio: 'MLB10001', titulo: '<b>x', para: 180, resultado: 'nao_confirmado', motivo: 'confira', quem: 'diego' }];
    new Function('document', 'location', 'history', 'fetch', 'setTimeout', 'clearTimeout', js)(doc, { search: '', pathname: '/' }, {}, async (u, o) => { const c2 = u.replace(/^.*(?=\/agentes)/, ''); pediu.push(o.method + ' ' + c2); if (/enviar/.test(c2) && naHora === 'cai') throw new TypeError('x');
      const j = /enviar/.test(c2) ? (naHora === 'ok' || naHora === 'cai' ? { ok: true, envio: 'x' } : { ok: false, erro: naHora }) : /promo-envio/.test(c2) ? and : /revisar/.test(c2) ? RV || { ok: false, erro: 'sem resposta' } : /agentes-promo/.test(c2) ? Object.assign({ ok: true }, LI) : /fatura/.test(c2) ? { ok: true, disponivel: false, motivo: 'x' } : Object.assign({ ok: true }, geral); return { status: 200, json: async () => JSON.parse(JSON.stringify(j)) }; }, (fn) => { espera.push(fn); return 1; }, () => {});
    const folga = async () => { for (let i = 0; i < 8; i++) await new Promise((y) => setImmediate(y)); }, clica = async (o) => { for (const fn of ouve.click) fn({ target: { closest: () => Object.assign({ dataset: {} }, o) } }); await folga(); return el.vista.innerHTML; }, marca = async (id) => { for (const fn of ouve.change) fn({ target: { dataset: { marca: id }, checked: true } }); await folga(); }, posts = () => pediu.filter((x) => /enviar/.test(x));
    await folga(); await clica({ dataset: { aba: 'promocoes' } }); let h = await clica({ dataset: { promo: 'P-MLB1' } }); assert.ok(/Últimos envios/.test(h) && /Sem confirmação/.test(h) && h.includes('&lt;b&gt;x') && !h.includes('<b>x'));
    /* 26/12, o dono: "Se eu cliquei, já habilita na hora, sem esse segundo passo" … "sem confirmações extras": um clique confere e envia; a tela não troca */
    const L = (id) => linha[id].innerHTML, item = (o2) => ({ ok: true, rodando: false, itens: [Object.assign({ anuncio: 'MLB10001', titulo: 'T', preco: 180, resultado: 'confirmado', motivo: 'está na promoção', ficou: 'started' }, o2)] }), liga = (id) => clica({ dataset: { liga: id } }), B2 = LI.itens[1].anuncio;
    assert.ok(/data-liga="MLB10001"[^>]*>ATIVAR</.test(h) && new RegExp('data-liga="' + B2 + '"[^>]*>DESATIVAR<').test(h) && /Todos \d/.test(h) && !/id="(revisar|pedirEnvio|enviarPromo)"/.test(h));
    and = Object.assign(item({ resultado: 'enviando' }), { rodando: true }); el.vista.innerHTML = 'INTACTA'; await liga('MLB10001');
    assert.deepStrictEqual(pediu.filter((x) => /^POST/.test(x)), ['POST /agentes-promo-revisar?promo=P-MLB1&itens=MLB10001:180', 'POST /agentes-promo-enviar?revisao=' + w.g.revisao], 'um clique: confere e manda só o número'); assert.ok(el.vista.innerHTML === 'INTACTA' && /disabled>Ativando…/.test(L('MLB10001')) && !/data-liga|class="preco"/.test(L('MLB10001')) && /falta 1\. Deixe esta página aberta/.test(el.barraPromo.innerHTML));
    /* clicar em outros enquanto envia: entram na fila, e o mesmo não entra duas vezes */
    const C = LI.itens.slice(2).find((x) => x.situacao === 'pode' && x.preco).anuncio; await liga('MLB10001'); await liga(B2); await liga(C); assert.ok(posts().length === 1 && /Na fila…/.test(L(B2)) && /Na fila…/.test(L(C)));
    /* sair da promoção e voltar não perde a fila */
    await clica({ id: 'fecharPromo' }); h = await clica({ dataset: { promo: 'P-MLB1' } }); assert.ok(/Ativando…/.test(h) && /Na fila…/.test(h));
    and = item(); and.itens.push(Object.assign({}, and.itens[0], { anuncio: B2, ficou: 'candidate' })); RV = Object.assign({}, SAI, { itens: [Object.assign({}, SAI.itens[0], { anuncio: B2 })] }); const passo = async () => { espera.pop()(); await folga(); }; await passo(); assert.ok(/✓ Ativo/.test(L('MLB10001')) && /DESATIVAR/.test(L('MLB10001')), L('MLB10001'));
    assert.deepStrictEqual(pediu.filter((x) => /revisar/.test(x)).slice(1).map((x) => x.replace(/:[\d.]+$/, '')), ['POST /agentes-promo-revisar?promo=P-MLB1&sair=' + B2, 'POST /agentes-promo-revisar?promo=P-MLB1&itens=' + C], 'depois do 1º, os da fila, cada tipo no seu lote'); assert.ok(/>ATIVAR</.test(L(B2)) && /Fora da promoção/.test(L(B2)), L(B2));
    /* o que a conferência barra não vai, e o motivo fica na linha */
    const k = posts().length; RV = Object.assign({}, ENTRA, { itens: [Object.assign({}, ENTRA.itens[0], { anuncio: B2, esta: 'candidate', impede: ['fica abaixo da sua margem mínima'] })], envio: { pode: false, motivo: 'nenhum' } }); await liga(B2); assert.ok(posts().length === k && /Não ativou: fica abaixo da sua margem mínima\./.test(L(B2)) && />ATIVAR</.test(L(B2)));
    /* já estava dentro por outro caminho: a linha se acerta e nada vai */
    RV = Object.assign({}, RV, { itens: [Object.assign({}, RV.itens[0], { esta: 'pending', preco_la: 99, impede: ['já vai entrar'] })] }); await liga(B2); assert.ok(posts().length === k && /entra quando a promoção começar/.test(L(B2)) && /99,00/.test(L(B2)) && /DESATIVAR/.test(L(B2)));
    /* o servidor não liberou; a revisão caiu; o ML recusou; sem confirmação; a conexão que caiu no envio não manda de novo */
    RV = Object.assign({}, SAI, { envio: { pode: false, motivo: 'o envio está desligado no servidor' } }); await liga('MLB10001'); assert.ok(posts().length === k && /Nada foi enviado: o envio está desligado/.test(L('MLB10001')));
    RV = null; await liga('MLB10001'); assert.ok(posts().length === k && /Nada foi enviado: sem resposta/.test(L('MLB10001')) && /DESATIVAR/.test(L('MLB10001'))); RV = SAI;
    naHora = 'já tem um envio em andamento'; await liga('MLB10001'); assert.ok(/Nada foi enviado: já tem um envio/.test(L('MLB10001'))); naHora = 'ok';
    and = item({ resultado: 'recusado', motivo: 'o Mercado Livre recusou (400)' }); await liga('MLB10001'); assert.ok(/class="ruim"[^>]*>O Mercado Livre recusou \(400\)\./.test(L('MLB10001')) && /DESATIVAR/.test(L('MLB10001')));
    and = item({ resultado: 'nao_confirmado', motivo: null }); naHora = 'cai'; const k2 = posts().length; await liga('MLB10001'); assert.ok(posts().length === k2 + 1 && /class="atencao"[^>]*>Sem confirmação/.test(L('MLB10001')), 'pergunta como ficou'); naHora = 'ok';
    and = { ok: false, erro: 'não encontrado' }; await liga('MLB10001'); assert.ok(/Não deu pra acompanhar até o fim/.test(L('MLB10001')) && !/Desativando/.test(L('MLB10001'))); assert.ok(!/undefined|NaN/.test(Object.values(linha).map((x) => x.innerHTML).join('')));
    /* os marcados: um clique também, e cada tipo no seu lote; antes do 1º que deu certo, um por vez */
    { for (const varios of [true, false]) { LI.varios = varios; for (const x of LI.itens) Object.assign(x, { situacao: 'pode', livre: true }); await clica({ id: 'fecharPromo' }); await clica({ dataset: { promo: 'P-MLB1' } }); await marca('MLB10001'); await marca(B2); assert.ok(/Ativar 2 marcados/.test(el.barraPromo.innerHTML)); RV = null; pediu.length = 0; await clica({ id: 'ativarMarcados' }); assert.strictEqual(pediu.filter((x) => /revisar/.test(x)).length, varios ? 1 : 2); } } }
  console.log('ok — colocar e tirar de promoção do ML: só o que foi revisado e clicado, só na empresa liberada, o 1º é de um anúncio, confere de novo antes, anota antes de mandar, nunca repete sozinho, e só diz "feito" depois de ver no ML');
  acabou = true; process.exit(0);
})().catch((x) => { console.error('FALHOU:', (x && x.stack) || x); process.exit(1); });
let acabou = false; process.on('exit', () => { if (!acabou && !process.exitCode) { console.error('FALHOU: parou no meio (algo ficou esperando pra sempre)'); process.exitCode = 1; } for (const x of dirs) fs.rmSync(x, { recursive: true, force: true }); });
