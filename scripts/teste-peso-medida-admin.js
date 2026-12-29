'use strict';
/* scripts/teste-peso-medida-admin.js — 24/12/2026 — ⚖️ PESO E MEDIDA: O ADMIN CONFERE E MANDA PRO BLING
   O dono: "esses dados são enviados depois do Bling pros marketpalces, pode dar erro, problema de frete, infração". Com o código de PRODUÇÃO:
     A  o registro: a lista (o estranho no alto), a marca de mandado, apagar, o que mudou depois que a tela abriu;
     B  o envio: só o que está vazio lá, só esses campos, lido de novo antes de dar por mandado; cada resposta ruim do Bling;
     C  as rotas: só admin, só da empresa, a tela e o menu. (A tela no navegador: conferida à parte, em 320 a 1280.) */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pma-'));
const P = require('../lib/produto-peso-medida'), PB = require('../lib/checkout/peso-medida-bling');
const T0 = Date.UTC(2026, 11, 24, 12), ISO = (n) => new Date(T0 + n).toISOString();
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const pasta = (n) => { const d = path.join(tmp, n); fs.mkdirSync(d, { recursive: true }); return d; };
const M = { l: 30, a: 20.5, p: 10 };

(async () => {
  /* ═══ A ═══ */
  const a = pasta('a');
  assert.deepStrictEqual(P.lista(a), { ok: true, itens: [] });
  P.definir(a, 'VELHO', { id: 1, kg: 2, medida: M }, 'Lucas', T0);
  P.definir(a, 'NOVO', { id: 2, kg: 2, medida: M }, 'Lucas', T0 + 5);
  P.definir(a, 'ESTRANHO', { id: 3, kg: 30, medida: M, confirmo: true }, 'Lucas', T0 + 1);
  P.definir(a, 'FOI', { id: 4, kg: 1 }, 'Lucas', T0 + 9);
  assert.deepStrictEqual(P.marcarBling(a, 'foi', ISO(9), { por: 'Diego' }, T0 + 20), { ok: true, sku: 'FOI', bling: { em: ISO(20), por: 'Diego', o_que: 'mandado' } });
  assert.deepStrictEqual(P.lista(a).itens.map((x) => x.sku), ['ESTRANHO', 'NOVO', 'VELHO', 'FOI'], 'o estranho no alto, depois os novos; o mandado no fim');
  assert.deepStrictEqual([P.ler(a).skus.FOI.kg, P.ler(a).skus.FOI.por], [1, 'Lucas'], 'a marca não mexe no informado: continua valendo no WMS');
  assert.deepStrictEqual([P.marcarBling(a, 'NOVO', ISO(4), {}, T0).st, P.apagar(a, 'NOVO', undefined, 'D', T0).st, P.apagar(a, 'NADA', ISO(0), 'D', T0).st, P.apagar(a, 'constructor', ISO(0), 'D', T0).st], [409, 409, 404, 404], 'mudou depois que a tela abriu, ou não está lá');
  P.definir(a, 'FOI', { id: 4, kg: 1.1 }, 'Ze', T0 + 30);
  assert.strictEqual(P.ler(a).skus.FOI.bling, undefined, 'informado de novo: volta pra lista');
  assert.deepStrictEqual([P.apagar(a, 'NOVO', ISO(5), 'Diego', T0 + 40), P.ler(a).skus.NOVO, P.ler(a).historico.pop()], [{ ok: true, sku: 'NOVO' }, undefined, { em: ISO(40), por: 'Diego', sku: 'NOVO', de: { kg: 2, medida: M }, para: null }]);
  const i = pasta('i'); fs.writeFileSync(P.arquivo(i), 'x');
  assert.deepStrictEqual([P.lista(i).ok, P.apagar(i, 'A', 'x').st, P.marcarBling(i, 'A', 'x', {}).st, fs.readFileSync(P.arquivo(i), 'utf8')], [false, 409, 409, 'x']);

  /* ═══ B ═══ */
  let vez = 0;
  const cena = (prod, o) => { const c = Object.assign({ prod: Object.assign({ id: 11, codigo: 'abc', nome: 'Lixadeira', preco: 90, situacao: 'A', formato: 'S', tipo: 'P', gtin: '789', pesoBruto: 0, pesoLiquido: 0, dimensoes: { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 } }, prod), dir: pasta('b' + vez++), chamadas: [] }, o);
    c.E = PB.criar({ CACHE_DIR: c.dir, agora: () => T0 + 99,
      blingGet: async (u) => { c.chamadas.push('GET ' + u); if (c.get) { const r = c.get(u, c); if (r !== undefined) return r; } if (/\?codigo=/.test(u)) return { ok: true, data: { data: [{ id: 11, codigo: c.prod.codigo }] } }; return { ok: true, data: { data: JSON.parse(JSON.stringify(c.prod)) } }; },
      blingWrite: async (m, u, corpo, op) => { if (c.antes) c.antes(c); if (op && op.antesDeEscrever && !op.antesDeEscrever()) return { ok: false, status: 0, recusado: true }; c.chamadas.push(m + ' ' + u); c.corpo = corpo; if (c.write) { const r = c.write(corpo, c); if (r) return r; } Object.assign(c.prod, corpo); return { ok: true, status: 200, data: {} }; } });
    P.definir(c.dir, 'ABC', Object.assign({ id: 11, kg: 2.35, medida: M }, c.inf), 'Lucas', T0);
    c.vai = (em) => c.E.enviar('ABC', em === undefined ? ISO(0) : em, 'Diego'); c.marca = () => P.ler(c.dir).skus.ABC.bling; return c; };
  let c = cena(), r = await c.vai();
  assert.deepStrictEqual(r, { ok: true, sku: 'ABC', o_que: 'mandado', foi: { kg: 2.35, medida: M } });
  assert.deepStrictEqual([c.corpo, c.chamadas, c.marca()], [{ pesoBruto: 2.35, dimensoes: { largura: 30, altura: 20.5, profundidade: 10, unidadeMedida: 1 } }, ['GET /produtos/11', 'PATCH /produtos/11', 'GET /produtos/11'], { em: ISO(99), por: 'Diego', o_que: 'mandado' }], 'só o peso bruto e a medida; lido antes e depois');
  assert.deepStrictEqual([(await c.vai()).st, c.chamadas.length], [409, 3], 'o já mandado não vai de novo');
  /* só o que está vazio lá */
  c = cena({ pesoLiquido: 2 }); r = await c.vai(); assert.deepStrictEqual([r.foi, Object.keys(c.corpo)], [{ medida: M }, ['dimensoes']], 'o Bling já tem peso: não troca');
  c = cena({ dimensoes: { largura: 1, altura: 2, profundidade: 3, unidadeMedida: 1 } }); await c.vai(); assert.deepStrictEqual(c.corpo, { pesoBruto: 2.35 }, 'já tem medida: não troca');
  c = cena({ pesoBruto: 9, dimensoes: { largura: 1, altura: 2, profundidade: 3, unidadeMedida: 1 } }); r = await c.vai(); assert.deepStrictEqual([r.o_que, r.foi, c.corpo, c.marca().o_que], ['ja_tinha', {}, undefined, 'ja_tinha'], 'já tem tudo: nada é gravado, e sai da lista'); assert.ok(/já tinha outro valor no Bling/.test(r.obs));
  /* o que não vai */
  const naoVai = async (c, st, rx, gravou) => { const r = await c.vai(c.em); assert.deepStrictEqual([r.ok, r.st, rx.test(r.erro), c.marca(), !!c.corpo], [false, st, true, undefined, !!gravou], JSON.stringify(r)); return r; };
  assert.strictEqual((await naoVai(cena({}, { em: ISO(1) }), 409, /mudou depois/)).mudou, true);
  await naoVai(cena({ codigo: 'OUTRO' }), 409, /agora é o OUTRO/);
  await naoVai(cena({}, { get: () => ({ ok: false, status: 404 }) }), 502, /não existe mais no Bling — nada foi mandado/);
  await naoVai(cena({}, { get: () => ({ ok: false, status: 429, rede: true }) }), 502, /não respondeu — nada/);
  await naoVai(cena({}, { get: () => ({ ok: true, data: null }) }), 502, /não consegui ler/);
  await naoVai(cena({}, { get: () => { throw new Error('x'); } }), 502, /não respondeu/);
  await naoVai(cena({ dimensoes: undefined }), 502, /não disse o peso e a medida/);
  await naoVai(cena({}, { write: () => ({ ok: false, status: 400, data: { error: { description: 'peso maior' } } }) }), 502, /recusou: peso maior/, true);
  await naoVai(cena({}, { write: () => { throw new Error('caiu'); } }), 502, /não sei se gravou — mande de novo/, true);
  await naoVai(cena({}, { write: () => ({ ok: true }) }), 502, /não mostra o peso que mandei/, true);
  await naoVai(cena({}, { write: (corpo, c) => { c.prod.pesoBruto = corpo.pesoBruto; return { ok: true }; } }), 502, /não mostra a medida que mandei/, true);
  await naoVai(cena({}, { get: (u, c) => (c.corpo ? { ok: false, status: 500 } : undefined) }), 502, /não consegui conferir no Bling \(HTTP 500\)/, true);
  await naoVai(cena({}, { write: () => ({ ok: false, status: 429, data: null }) }), 502, /não sei se gravou/, true);
  /* o Codex (#1698): corrigido ou apagado enquanto o envio esperava — o valor velho não sai */
  c = cena({}, { antes: (c) => P.definir(c.dir, 'ABC', { id: 11, kg: 3 }, 'Outro', T0 + 7) }); r = await c.vai(); assert.deepStrictEqual([r.st, r.mudou, c.corpo, P.ler(c.dir).skus.ABC.kg], [409, true, undefined, 3]);
  c = cena({}, { antes: (c) => P.apagar(c.dir, 'ABC', ISO(0), 'Outro', T0 + 7) }); r = await c.vai(); assert.deepStrictEqual([r.st, c.corpo], [409, undefined]);
  /* (Codex #1698) corrigida durante a leitura do Bling: o antigo não sai */
  c = cena({}, { get: (u, c) => { if (!c.mexeu) { c.mexeu = true; P.definir(c.dir, 'ABC', { id: 11, kg: 3 }, 'Ze', T0 + 7); } } }); r = await c.vai();
  assert.deepStrictEqual([r.ok, r.st, r.mudou, c.corpo, c.chamadas.filter((u) => /PATCH/.test(u)).length], [false, 409, true, undefined, 0], 'mudou na hora do envio');
  /* (Codex #1698) a correção só das medidas confere a densidade contra o peso que o Bling já tem */
  {
    const dc = pasta('corr'), pesado = { id: 11, codigo: 'ABC', pesoBruto: 50, dimensoes: { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 } };
    P.definir(dc, 'ABC', { id: 11, medida: { l: 100, a: 50, p: 50 } }, 'Lucas', T0);
    const R = require('../lib/checkout/rotas-peso-medida-admin').criar({ prefixo: '/x', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (q) => q.corpo, validarSessao: (k) => k || null, marca: require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js')), souAdmin: () => true, CACHE_DIR: dc, agora: () => T0 + 5, blingGet: async () => ({ ok: true, data: { data: pesado } }), blingWrite: async () => ({ ok: true }) });
    const rr = { writeHead() {}, end() {} };
    await R({ headers: { cookie: 'Diego' }, corpo: { sku: 'ABC', em: ISO(0), medida: { l: 30, a: 20, p: 10 } } }, rr, { pathname: '/x/peso-medida-corrigir' }, 'POST');
    assert.deepStrictEqual([rr.st, Array.isArray(rr.o.confirmar), P.ler(dc).skus.ABC.medida], [409, true, { l: 100, a: 50, p: 50 }], '50 kg em 30×20×10: pede confirmação');
  }
  /* a resposta que se perdeu: gravou lá; mandar de novo confirma sem regravar */
  c = cena({}, { write: (corpo, c) => { Object.assign(c.prod, corpo); throw new Error('caiu'); } }); await c.vai(); c.corpo = undefined; r = await c.vai(); assert.deepStrictEqual([r.o_que, c.corpo, r.obs], ['ja_tinha', undefined, undefined]);
  /* mudou outra coisa no cadastro: gravou, e avisa */
  c = cena({}, { write: (corpo, c) => { Object.assign(c.prod, corpo, { preco: 0 }); return { ok: true }; } }); r = await c.vai(); assert.deepStrictEqual([r.ok, /também mudou: preco/.test(r.aviso)], [true, true]);
  /* sem o ID guardado: pelo código, o mesmo */
  c = cena({}, { inf: { id: null } }); r = await c.vai(); assert.deepStrictEqual([r.ok, c.chamadas[0]], [true, 'GET /produtos?codigo=ABC&limite=100']);
  c = cena({ codigo: 'ABCD' }, { inf: { id: null } }); await naoVai(c, 502, /não achei o ABC no Bling/);
  c = cena(); { const [x, y] = await Promise.all([c.vai(), c.vai()]); assert.deepStrictEqual([x.ok, y.st, c.chamadas.filter((u) => /PATCH/.test(u)).length], [true, 409, 1], 'dois toques: vai uma vez'); }

  /* ═══ C ═══ */
  const dir = pasta('good'), marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js')), pre = marca.PREFIXO, prod = c.prod;
  prod.pesoBruto = 0; prod.dimensoes = { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 };
  const base = { prefixo: pre, json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (q) => q.corpo, validarSessao: (k) => k || null, marca, souAdmin: (n) => n === 'Diego', CACHE_DIR: dir, agora: () => T0 + 50,
    lerIndiceEan: () => ({ 789: { sku: 'abc', nome: 'Lixadeira', img: 'https://x/y.jpg' } }), blingGet: async () => ({ ok: true, data: { data: Object.assign({}, prod) } }), blingWrite: async (m, u, corpo) => { Object.assign(prod, corpo); return { ok: true }; } };
  const RA = require('../lib/checkout/rotas-peso-medida-admin'), rota = RA.criar(base);
  assert.throws(() => RA.criar({ prefixo: '/g' }), /falta json/);
  const pedir = async (quem, metodo, cam, corpo, h) => { const res = { writeHead(st) { this.st = st; }, end(x) { this.html = x; } }; res.tratou = await rota({ headers: Object.assign({ cookie: quem }, h || {}), corpo }, res, new URL('http://h' + pre + cam), metodo); return res; };
  P.definir(dir, 'ABC', { id: 11, kg: 2.35, medida: M }, 'Lucas', T0);
  for (const cam of ['/peso-medida', '/peso-medida-lista']) assert.deepStrictEqual([(await pedir('', 'GET', cam)).st, (await pedir('Lucas', 'GET', cam)).st, (await pedir('Diego', 'GET', cam)).st], [401, 403, 200], cam);
  for (const cam of ['/peso-medida-bling', '/peso-medida-corrigir', '/peso-medida-apagar']) assert.deepStrictEqual([(await pedir('Lucas', 'POST', cam, { sku: 'ABC', em: ISO(0) })).st, (await pedir('Diego', 'GET', cam)).st, (await pedir('Diego', 'POST', cam, { sku: 'ABC', em: ISO(0) }, { 'sec-fetch-site': 'cross-site' })).st], [403, 405, 403], cam);
  assert.deepStrictEqual([P.ler(dir).skus.ABC.em, (await pedir('Diego', 'GET', '/peso-medidas')).tratou], [ISO(0), false], 'nada mudou');
  r = await pedir('Diego', 'GET', '/peso-medida-lista');
  assert.deepStrictEqual(r.o.itens, [{ sku: 'ABC', kg: 2.35, medida: M, id: '11', por: 'Lucas', em: ISO(0), sku_bling: 'abc', nome: 'Lixadeira', img: 'https://x/y.jpg' }]);
  r = await pedir('Diego', 'POST', '/peso-medida-corrigir', { sku: 'ABC', em: ISO(0), kg: '30' });
  assert.deepStrictEqual([r.st, r.o.confirmar.length], [409, 1], 'o admin também confirma o estranho');
  r = await pedir('Diego', 'POST', '/peso-medida-corrigir', { sku: 'ABC', em: ISO(0), kg: '2,5' });
  assert.deepStrictEqual([r.st, P.ler(dir).skus.ABC.kg, P.ler(dir).skus.ABC.medida, P.ler(dir).skus.ABC.id], [200, 2.5, M, '11']);
  r = await pedir('Diego', 'POST', '/peso-medida-bling', { sku: 'ABC', em: ISO(0) }); assert.deepStrictEqual([r.st, r.o.mudou], [409, true], 'a tela aberta antes da correção');
  r = await pedir('Diego', 'POST', '/peso-medida-bling', { sku: 'ABC', em: ISO(50) }); assert.deepStrictEqual([r.st, r.o.o_que, prod.pesoBruto, P.ler(dir).skus.ABC.bling.por], [200, 'mandado', 2.5, 'Diego']);
  assert.strictEqual((await pedir('Diego', 'POST', '/peso-medida-apagar', { sku: 'ABC', em: ISO(50) })).st, 200);
  /* o Codex (#1698): só a medida informada (o peso já estava no Bling) — a correção é conferida contra o peso de lá */
  { let fora = false, solta = null; const r2 = RA.criar(Object.assign({}, base, { blingGet: async () => { if (solta) await new Promise((ok) => { solta.vai = ok; }); return fora ? { ok: false, status: 500 } : { ok: true, data: { data: Object.assign({}, prod, { pesoBruto: 50, dimensoes: { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 } }) } }; } }));
    const vai = async (cam, corpo) => { const res = {}; await r2({ headers: { cookie: 'Diego' }, corpo: Object.assign({ sku: 'MED' }, corpo) }, res, new URL('http://h' + pre + cam), 'POST'); return res; };
    prod.codigo = 'med';
    P.definir(dir, 'MED', { id: 11, medida: { l: 100, a: 60, p: 50 } }, 'Lucas', T0);
    r = await vai('/peso-medida-corrigir', { em: ISO(0), medida: M }); assert.deepStrictEqual([r.st, /50 kg é muito peso/.test(r.o.confirmar[0])], [409, true]);
    fora = true; r = await vai('/peso-medida-corrigir', { em: ISO(0), medida: M, confirmo: true }); assert.deepStrictEqual([r.st, P.ler(dir).skus.MED.medida.l], [502, 100], 'sem o Bling, não corrige no escuro');
    prod.codigo = 'OUTRO'; fora = false; r = await vai('/peso-medida-corrigir', { em: ISO(0), medida: M, confirmo: true }); assert.deepStrictEqual([r.st, /agora é o OUTRO/.test(r.o.erro)], [502, true]); prod.codigo = 'med';
    fora = false; r = await vai('/peso-medida-corrigir', { em: ISO(0), medida: M, confirmo: true }); assert.deepStrictEqual([r.st, P.ler(dir).skus.MED.estranho], [200, true]);
    solta = {}; const indo = vai('/peso-medida-bling', { em: ISO(50) }); await new Promise((ok) => setTimeout(ok, 5));
    for (const cam of ['/peso-medida-corrigir', '/peso-medida-apagar']) assert.strictEqual((await vai(cam, { em: ISO(50), kg: 1 })).st, 409, 'indo pro Bling: não corrige nem apaga');
    const s = solta; solta = null; s.vai(); await indo; }
  for (const corpo of [null, [1], {}]) assert.strictEqual((await pedir('Diego', 'POST', '/peso-medida-bling', corpo)).st, 404);
  const tela = (await pedir('Diego', 'GET', '/peso-medida')).html;
  assert.ok(tela.includes('<h1>⚖️ Peso e medida</h1>') && tela.includes("const MOD = '" + pre + "';") && !/\{\{[A-Z_]+\}\}/.test(tela));
  const A = require('../lib/checkout/painel/atalhos-galpao');
  assert.deepStrictEqual([A.html(pre, 'localizacao', true, {}).includes(pre + '/peso-medida"'), A.html(pre, 'localizacao', false, {}).includes('/peso-medida')], [true, false], 'no menu do admin; o estoquista não vê');
  const op = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(op.includes("const _rotasPesoMedidaAdmin = _galpaoDesligado || require('./rotas-peso-medida-admin').criar(") && op.includes('if (await _rotasPesoMedidaAdmin(req, res, urlObj, method)) return true;'));
  _fim = true;
  console.log('ok — ⚖️ Peso e medida do admin: a lista, corrigir, medir de novo, e mandar pro Bling (só o vazio, conferido antes e depois)');
})().catch((e) => { console.error(e); process.exit(1); });
