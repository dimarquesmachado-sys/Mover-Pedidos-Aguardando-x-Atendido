'use strict';
/* scripts/teste-nao-coube-bling.js — A MEDIDA DO QUE NÃO COUBE VAI PRO BLING, COM O OK DO ADMIN (24/12/2026 — docs/NORTE-WMS.md, o "não
   coube", 3ª parte; o dono: gravar no Bling, só com o OK dele). Com o código de produção:
   A. o registro (lib/produto-nao-coube): a lista, corrigir, medir de novo, a marca; e a do Bling volta a valer se mudar lá DEPOIS;
   B. a troca (lib/checkout/peso-medida-bling › trocarMedida): só a medida; a do Bling que já é outra não é trocada às cegas; lida de novo;
   C. as rotas da ⚖️ Peso e medida com `qual: 'nao_coube'`. (A tela no navegador: conferida à parte, em 320 a 1366.) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-bling-'));
const NC = require('../lib/produto-nao-coube'), CAT = require('../lib/galpao-catalogo'), PB = require('../lib/checkout/peso-medida-bling');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const T0 = Date.UTC(2026, 11, 24, 22), ISO = (n) => new Date(T0 + n).toISOString(), M = (l, a, p) => ({ l, a, p });
const VELHA = M(5, 5, 5), NOVA = M(8, 9.5, 20);
const pasta = (n) => { const d = path.join(tmp, n); fs.mkdirSync(d, { recursive: true }); return d; };
const medido = (dir, sku, n, m) => { NC.anotar(dir, sku, { quem: 'ana', pedido: 'N1', caixa: 'CAR-1-01' }, T0); assert.ok(NC.definir(dir, sku, { medida: m || NOVA }, 'caio', T0 + n).ok); };

(async () => {
  /* ═══ A ═══ */
  const a = pasta('a');
  assert.deepStrictEqual(NC.lista(a), { ok: true, itens: [] });
  medido(a, 'P1', 1); medido(a, 'P2', 2); medido(a, 'P3', 3); NC.anotar(a, 'ESPERA', {}, T0);
  assert.deepStrictEqual(NC.marcarBling(a, 'p3', ISO(3), { por: 'Diego', o_que: 'mandado', era: VELHA }, T0 + 50), { ok: true, sku: 'P3', bling: { em: ISO(50), por: 'Diego', o_que: 'mandado', era: VELHA } });
  assert.deepStrictEqual(NC.lista(a).itens.map((x) => x.sku), ['P2', 'P1', 'P3'], 'o que falta mandar primeiro, o mais novo antes; o que ainda não foi medido não aparece');
  assert.deepStrictEqual(NC.lista(a).itens[1], { sku: 'P1', medida: NOVA, por: 'caio', em: ISO(1) });
  /* mudou depois que a tela abriu, ou não está lá: nada */
  for (const f of [(s, e) => NC.corrigir(a, s, e, { medida: M(1, 2, 3) }, 'D', T0), (s, e) => NC.medirDeNovo(a, s, e, 'D', T0), (s, e) => NC.marcarBling(a, s, e, {}, T0)]) {
    assert.deepStrictEqual([f('P1', ISO(9)), f('P1'), f('ESPERA', ISO(0)), f('constructor')].map((r) => [r.st, r.mudou]), [[409, true], [409, true], [404, true], [404, true]]); }
  /* corrigir: as mesmas conferências; perde a marca de mandado e a de estranha */
  assert.deepStrictEqual([NC.corrigir(a, 'P1', ISO(1), { medida: M(1, 0, 3) }, 'D', T0).st, NC.corrigir(a, 'P1', ISO(1), { medida: M(4, 4, 4) }, 'D', T0).confirmar.length, NC.medidaDe(a, 'P1')], [400, 1, NOVA]);
  assert.ok(NC.corrigir(a, 'P1', ISO(1), { medida: M(4, 4, 4), confirmo: true }, 'D', T0 + 60).ok);
  assert.deepStrictEqual([NC.ler(a).skus.P1.estranho, NC.lista(a).itens.find((x) => x.sku === 'P1').estranho], [true, true]);
  assert.ok(NC.corrigir(a, 'P1', ISO(60), { medida: M(4, 6, 7) }, 'Diego', T0 + 61).ok);
  assert.deepStrictEqual([NC.ler(a).skus.P1.estranho, NC.ler(a).skus.P1.por, NC.medidaDe(a, 'P1')], [undefined, 'Diego', M(4, 6, 7)]);
  assert.ok(NC.corrigir(a, 'P3', ISO(3), { medida: NOVA }, 'Diego', T0 + 62).ok); assert.strictEqual(NC.ler(a).skus.P3.bling, undefined, 'corrigida: precisa ir de novo');
  /* medir de novo: o checkout volta a pedir */
  assert.ok(NC.medirDeNovo(a, 'P2', ISO(2), 'Diego', T0 + 70).ok);
  assert.deepStrictEqual([NC.medidaDe(a, 'P2'), NC.medir(a, ['P2']).map((x) => [x.sku, x.quem, x.em]), NC.ler(a).historico.slice(-1)[0].de], [null, [['P2', 'ana', ISO(0)]], NOVA]);
  /* a do Bling, depois de mandada: a de antes (o que está guardado aqui) e a mandada não mudam nada; outra: alguém mudou lá — vale a de lá */
  const b = pasta('b'), dim = (m) => ({ l: m.l, a: m.a, p: m.p, u: 1 }), vale = (m) => NC.comMedida(b, [{ sku: 'P1', dim: m && dim(m) }])[0].dim;
  medido(b, 'P1', 1); const OUTRA = M(30, 31, 32);
  assert.deepStrictEqual([vale(OUTRA), NC.medidaDe(b, 'P1', OUTRA)], [dim(NOVA), NOVA], 'ainda não mandada: a daqui');
  NC.marcarBling(b, 'P1', ISO(1), { o_que: 'mandado', era: VELHA }, T0 + 5);
  assert.deepStrictEqual([vale(VELHA), vale(NOVA), vale(null), vale(OUTRA)], [dim(NOVA), dim(NOVA), dim(NOVA), dim(OUTRA)]);
  assert.deepStrictEqual([NC.medidaDe(b, 'P1', VELHA), NC.medidaDe(b, 'P1', null), NC.medidaDe(b, 'P1', OUTRA)], [NOVA, NOVA, null]);
  const tabela = (dir, m) => assert.strictEqual(CAT.importar(dir, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['11', 'p1'].concat([m.l, m.a, m.p].map((n) => String(n).replace('.', ',')), 'Centímetro'), ['12', 'SEM', '0', '0', '0', 'Centímetro']], { quando: T0 }).ok, true);
  tabela(b, VELHA); assert.deepStrictEqual([CAT.medidaDaPeca(b, { codigo: 'P1' }), CAT.medidaDaPeca(b, { id: '11' }), CAT.medidaNaTabela(b, 'P1'), CAT.medidaNaTabela(b, 'SEM'), CAT.medidaNaTabela(b, 'NADA')], [NOVA, NOVA, VELHA, null, undefined]);
  tabela(b, OUTRA); assert.deepStrictEqual([CAT.medidaDaPeca(b, { codigo: 'p1' }), CAT.medidaDaPeca(b, { codigo: 'P1' }), CAT.medidaDaPeca(b, { id: '11' })], [OUTRA, null, OUTRA], 'mudou no Bling depois (o código em outra caixa: a do Bling, como sempre foi — null)');
  /* não se sabe a de antes: a daqui segue */
  const b2 = pasta('b2'); medido(b2, 'P1', 1); NC.marcarBling(b2, 'P1', ISO(1), { o_que: 'ja_tinha' }, T0 + 5);
  assert.deepStrictEqual(NC.medidaDe(b2, 'P1', OUTRA), NOVA);

  /* ═══ B ═══ */
  let vez = 0;
  const cena = (prod, o) => { const c = Object.assign({ dir: pasta('c' + (++vez)), chamadas: [], prod: Object.assign({ id: 11, codigo: 'p1', nome: 'Vaso', preco: 90, situacao: 'A', formato: 'S', tipo: 'P', gtin: '789', pesoBruto: 2, pesoLiquido: 1.5, dimensoes: { largura: 5, altura: 5, profundidade: 5, unidadeMedida: 1 } }, prod) }, o);
    c.E = PB.criar({ CACHE_DIR: c.dir, agora: () => T0 + 99,
      blingGet: async (u) => { c.chamadas.push('GET ' + u); const r = c.get && c.get(u, c); if (r) return r; return { ok: true, data: { data: /\?codigo=/.test(u) ? [{ id: 11, codigo: c.prod.codigo }] : JSON.parse(JSON.stringify(c.prod)) } }; },
      blingWrite: async (m, u, corpo, op) => { if (c.antes) c.antes(c); if (op && op.antesDeEscrever && !op.antesDeEscrever()) return { ok: false, recusado: true }; c.chamadas.push(m + ' ' + u); c.corpo = corpo; const r = c.write && c.write(corpo, c); if (r) return r; Object.assign(c.prod, corpo); return { ok: true }; } });
    medido(c.dir, 'P1', 1);
    c.vai = (era, em) => c.E.trocarMedida('P1', em || ISO(1), era, 'Diego', 'p1'); c.marca = () => NC.ler(c.dir).skus.P1.bling; return c; };
  let c = cena(), r = await c.vai(VELHA);
  assert.deepStrictEqual(r, { ok: true, sku: 'P1', o_que: 'mandado', foi: { medida: NOVA } });
  assert.deepStrictEqual([c.corpo, c.chamadas, c.marca()], [{ dimensoes: { largura: 8, altura: 9.5, profundidade: 20, unidadeMedida: 1 } }, ['GET /produtos?codigo=p1&limite=5', 'GET /produtos/11', 'PATCH /produtos/11', 'GET /produtos/11'], { em: ISO(99), por: 'Diego', o_que: 'mandado', era: VELHA }], 'só a medida, conferida depois');
  assert.deepStrictEqual([(await c.vai(VELHA)).st, c.chamadas.length], [409, 4], 'a já mandada não vai de novo');
  /* a do Bling não é a que a tela mostrou: não troca, e diz qual é */
  for (const era of [undefined, null, M(6, 5, 5), 'x']) { c = cena(); r = await c.vai(era); assert.deepStrictEqual([r.st, r.tem, c.corpo, c.marca()], [409, VELHA, undefined, undefined], String(era)); }
  r = await c.vai(r.tem); assert.strictEqual(r.ok, true, 'conferida, vai');
  /* sem medida lá: vai direto */
  c = cena({ dimensoes: { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 } }); r = await c.vai(); assert.deepStrictEqual([r.o_que, c.marca().era], ['mandado', null]);
  /* a resposta que se perdeu: gravou lá; de novo, não regrava, e a de antes fica guardada (o pedido antigo não faz a velha voltar) */
  c = cena({}, { write: (corpo, x) => { Object.assign(x.prod, corpo); throw new Error('caiu'); } }); r = await c.vai(VELHA); assert.deepStrictEqual([r.st, /não sei se gravou/.test(r.erro), c.marca()], [502, true, undefined]);
  c.corpo = undefined; r = await c.vai(VELHA); assert.deepStrictEqual([r.o_que, r.foi, c.corpo, c.marca().era, NC.medidaDe(c.dir, 'P1', VELHA)], ['ja_tinha', {}, undefined, VELHA, NOVA]);
  c = cena({ dimensoes: { largura: 8, altura: 9.5, profundidade: 20, unidadeMedida: 1 } }); await c.vai(NOVA); assert.strictEqual('era' in c.marca(), false, 'não se sabe qual era a de antes');
  /* o que não vai */
  const nao = async (x, st, rx, gravou) => { const q = await x.vai(VELHA, x.em); assert.deepStrictEqual([q.ok, q.st, rx.test(q.erro), x.marca(), !!x.corpo], [false, st, true, undefined, !!gravou], JSON.stringify(q)); };
  await nao(cena({}, { em: ISO(2) }), 409, /mudou depois/);
  await nao(cena({}, { get: (u) => (/codigo=/.test(u) ? { ok: true, data: { data: [] } } : null) }), 502, /não achei o p1/);
  await nao(cena({}, { get: (u) => (/codigo=/.test(u) ? null : { ok: false, status: 500 }) }), 502, /HTTP 500 — nada/);
  await nao(cena({}, { get: (u) => (/codigo=/.test(u) ? { ok: true, data: { data: [{ id: 11, codigo: 'p1' }] } } : { ok: true, data: { data: { id: 11, codigo: 'OUTRO', dimensoes: {} } } }) }), 409, /agora é o OUTRO/);
  await nao(cena({ dimensoes: undefined }), 502, /não disse a medida/);
  await nao(cena({ dimensoes: { largura: 5, altura: 5, profundidade: 5, unidadeMedida: 0 } }), 409, /não está em centímetros/);
  await nao(cena({}, { write: () => ({ ok: true }) }), 502, /não mostra a medida que mandei/, true);
  await nao(cena({}, { antes: (x) => NC.corrigir(x.dir, 'P1', ISO(1), { medida: M(1, 2, 3) }, 'Outro', T0 + 7) }), 409, /mudou enquanto ia/);
  c = cena({}, { write: (corpo, x) => { Object.assign(x.prod, corpo, { pesoBruto: 0 }); return { ok: true }; } }); r = await c.vai(VELHA); assert.ok(r.ok && /pesoBruto/.test(r.aviso), 'o peso que sumiu lá é dito: ' + JSON.stringify(r));
  /* dois cliques ao mesmo tempo: um só */
  c = cena(); const dois = await Promise.all([c.vai(VELHA), c.vai(VELHA)]); assert.deepStrictEqual([dois.map((x) => x.ok), c.chamadas.filter((x) => /PATCH/.test(x)).length, c.E.mandando('p1')], [[true, false], 1, false]);

  /* ═══ C ═══ */
  c = cena(); tabela(c.dir, VELHA); let corpoBody = null;
  const R = require('../lib/checkout/rotas-peso-medida-admin').criar({ prefixo: '/x', json: (res, st, o) => { res.st = st; res.o = JSON.parse(JSON.stringify(o)); }, readBody: async () => corpoBody, validarSessao: (k) => k || null, marca: require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js')),
    souAdmin: (q) => q === 'Diego', CACHE_DIR: c.dir, agora: () => T0 + 200, lerIndiceEan: () => ({ 789: { sku: 'p1', nome: 'Vaso', img: 'https://x/i.jpg' } }),
    blingGet: async (u) => { c.chamadas.push(u); return { ok: true, data: { data: /\?codigo=/.test(u) ? (/codigo=p1&/.test(u) ? [{ id: 11, codigo: 'p1' }] : []) : JSON.parse(JSON.stringify(c.prod)) } }; }, blingWrite: async (m, u, b2) => { Object.assign(c.prod, b2); return { ok: true }; } });
  const pedir = async (m, rota, corpo, quem) => { corpoBody = corpo; const res = {}; await R({ headers: { cookie: quem || 'Diego' } }, res, { pathname: '/x/peso-medida-' + rota }, m); return res; };
  r = await pedir('GET', 'lista');
  assert.deepStrictEqual([r.o.itens, r.o.nao_coube], [[], [{ sku: 'P1', medida: NOVA, por: 'caio', em: ISO(1), sku_bling: 'p1', nome: 'Vaso', img: 'https://x/i.jpg', no_bling: VELHA }]]);
  const q = { qual: 'nao_coube', sku: 'P1', em: ISO(1) };
  for (const rota of ['bling', 'corrigir', 'apagar']) assert.strictEqual((await pedir('POST', rota, q, 'ana')).st, 403, rota);
  r = await pedir('POST', 'bling', q); assert.deepStrictEqual([r.st, r.o.tem], [409, VELHA]);
  fs.writeFileSync(path.join(c.dir, 'galpao-pesos.json'), JSON.stringify({ skus: { P1: { bruto: 90, liquido: null } } }));
  r = await pedir('POST', 'corrigir', Object.assign({ medida: M(8, 9, 21) }, q)); assert.deepStrictEqual([r.st, r.o.confirmar.length], [409, 1], 'o peso que se sabe entra');
  r = await pedir('POST', 'corrigir', Object.assign({ medida: M(8, 9, 21), confirmo: true }, q)); assert.strictEqual(r.st, 200);
  const q2 = Object.assign({}, q, { em: ISO(200) });
  r = await pedir('POST', 'bling', Object.assign({ era: VELHA }, q2)); assert.deepStrictEqual([r.st, r.o.foi, c.prod.dimensoes.profundidade], [200, { medida: M(8, 9, 21) }, 21], 'com o código como está no Bling (minúsculo)');
  r = await pedir('GET', 'lista'); assert.deepStrictEqual([r.o.nao_coube[0].bling.o_que, 'no_bling' in r.o.nao_coube[0]], ['mandado', false]);
  r = await pedir('POST', 'apagar', q2); assert.deepStrictEqual([r.st, NC.medir(c.dir, ['P1']).length], [200, 1]);
  fs.writeFileSync(NC.arquivo(c.dir), '{'); r = await pedir('GET', 'lista'); assert.deepStrictEqual([r.st, r.o.nao_coube, /ilegível/.test(r.o.nao_coube_erro)], [200, [], true], 'um registro torto não derruba a outra lista');
  assert.strictEqual(NC.ler((() => { const d = pasta('t'); fs.writeFileSync(NC.arquivo(d), JSON.stringify({ skus: { P1: { bling: {} } } })); return d; })()).ok, false);

  _fim = true;
  console.log('ok — a medida do que não coube: o admin vê contra a do Bling, corrige, pede de novo ou troca lá (só a medida, conferida antes e depois); mudou no Bling depois, vale a de lá');
})().catch((e) => { console.error(e); process.exit(1); });
