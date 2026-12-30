'use strict';
require('./_relogio-que-adianta');   /* a espera sem ficar parado (etapa 8 do docs/OTIMIZACAO-ACTIONS.md) */
/* scripts/teste-produto-peso-medida.js — 24/12/2026 — ⚖️📏 O PRODUTO SEM PESO OU SEM MEDIDA NO BLING: O ESTOQUISTA INFORMA
   O dono: "obrigatório, se tiver sem peso e sem medidas, pede pro estoquista fazer isso … ATENÇÃO, favor informar os dados reais do
   produto" — "senão eles informam qqer besteira". Com o código de PRODUÇÃO:
     A  o registro: o que falta (Bling e daqui), o impossível recusado, o estranho só com a confirmação, o arquivo ilegível;
     B  o Bling manda: o informado só entra onde ele não tem (o peso e a medida);
     C  a rota (qualquer pessoa logada; o da vizinha grava no registro DELA) e a busca (`pm_falta`);
     D  a tela: o quadro ATENÇÃO, o Lançar que só segue com o que falta, a confirmação, a lista por nome, a área de defeito. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ppm-'));
const P = require('../lib/produto-peso-medida'), GP = require('../lib/galpao-pesos'), GC = require('../lib/galpao-catalogo');
const V = require('../lib/checkout/galpao-vizinha');
const T0 = Date.UTC(2026, 11, 24, 12);
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const pasta = (n) => { const d = path.join(tmp, n); fs.mkdirSync(d, { recursive: true }); return d; };
const M = { l: 30, a: 20, p: 10 };   /* (6 litros) */
const det = (o) => Object.assign({ id: 11, codigo: 'ABC', nome: 'Lixadeira', formato: 'S', volumes: 1, pesoBruto: 0, pesoLiquido: 0, dimensoes: { largura: 0, altura: 0, profundidade: 0, unidadeMedida: 1 } }, o);

(async () => {
  /* ═══ A ═══ */
  const a = pasta('a'), dim = { largura: 1, altura: 2, profundidade: 3, unidadeMedida: 1 };
  assert.deepStrictEqual(P.falta(a, det()), ['kg', 'medida']);
  assert.deepStrictEqual([P.falta(a, det({ pesoBruto: 2 })), P.falta(a, det({ pesoLiquido: 2 })), P.falta(a, det({ dimensoes: dim })), P.falta(a, det({ pesoBruto: 2, dimensoes: dim }))], [['medida'], ['medida'], ['kg'], []], 'só o que falta');
  assert.deepStrictEqual(P.falta(a, det({ pesoBruto: 2, dimensoes: { largura: 1, altura: 2, profundidade: 0 } })), ['medida'], 'faltou uma das três: sem medida');
  const semCampo = det(); delete semCampo.dimensoes;
  assert.deepStrictEqual([P.falta(a, semCampo), P.falta(a, { id: 1, codigo: 'X', dimensoes: dim }), P.falta(a, null)], [null, null, null], 'o detalhe sem os campos: não se sabe (ninguém é obrigado)');
  let r = P.definir(a, ' abc ', { id: 11, kg: '2,35', medida: { l: '30', a: '20', p: '10' } }, 'Joao', T0);
  assert.deepStrictEqual(r, { ok: true, sku: 'ABC', kg: 2.35, medida: M });
  assert.deepStrictEqual(P.ler(a).skus.ABC, { kg: 2.35, medida: M, id: '11', por: 'Joao', em: new Date(T0).toISOString() }, 'com quem informou e quando');
  assert.deepStrictEqual([P.falta(a, det()), P.falta(a, det({ id: 99 }))], [[], ['kg', 'medida']], 'pede uma vez só; o SKU que virou OUTRO cadastro não herda');
  assert.strictEqual(P.definir(a, 'ABC', { id: 11, kg: 2.35 }, 'Ze', T0 + 1).igual, true);
  r = P.definir(a, 'ABC', { id: 11, kg: 2.5 }, 'Ze', T0 + 2);
  assert.deepStrictEqual([r.kg, r.medida, P.ler(a).historico.map((h) => [h.por, h.de && h.de.kg, h.para.kg])], [2.5, M, [['Joao', null, 2.35], ['Ze', 2.35, 2.5]]], 'só o peso: a medida fica; o histórico');
  /* o que não vale, o impossível e o estranho */
  const b = pasta('b');
  for (const [d, rx] of [[{}, /diga o peso/], [{ kg: 0, medida: M }, /peso inválido/], [{ kg: '1,2345', medida: M }, /peso inválido/], [{ kg: '7908840', medida: M }, /peso inválido/], [{ kg: 501, medida: M }, /peso inválido/],
    [{ kg: 1, medida: { l: 10, a: 10 } }, /medida inválida/], [{ kg: 1, medida: { l: 0, a: 1, p: 1 } }, /medida inválida/], [{ kg: 80, medida: M, confirmo: true }, /mais pesado que chumbo/], [{ kg: 0.005, medida: M, confirmo: true }, /mais leve que o ar/]]) {
    r = P.definir(b, 'X', d, 'j', T0);
    assert.deepStrictEqual([r.ok, r.st, rx.test(r.erro), 'confirmar' in r], [false, 400, true, false], JSON.stringify([d, r]));
  }
  for (const [d, rx] of [[{ kg: 61, medida: { l: 100, a: 100, p: 50 } }, /QUILOS/], [{ kg: 20, medida: { l: 300, a: 40, p: 30 } }, /CENTÍMETROS/], [{ kg: 0.005, medida: { l: 1.5, a: 1.5, p: 1 } }, /menor que 2 cm/],
    [{ kg: 1, medida: { l: 10, a: 10, p: 10 } }, /três medidas iguais/], [{ kg: 25, medida: M }, /muito peso/], [{ kg: 0.05, medida: M }, /pouco peso/], [{ kg: 61 }, /QUILOS/]]) {
    r = P.definir(b, 'X', d, 'j', T0);
    assert.deepStrictEqual([r.ok, r.st, r.confirmar.length, rx.test(r.confirmar[0])], [false, 409, 1, true], JSON.stringify([d, r]));
  }
  assert.strictEqual(fs.existsSync(P.arquivo(b)), false, 'nenhuma recusa gravou');
  r = P.definir(b, 'X', { kg: 25, medida: M, confirmo: true }, 'j', T0);
  assert.deepStrictEqual([r.ok, P.ler(b).skus.X.estranho, P.ler(b).historico[0].estranho], [true, true, true], 'mediu de novo e confirmou: grava, marcado pro admin');
  /* a conta é com o que JÁ estava: o peso informado agora contra a medida de antes */
  P.definir(b, 'Y', { medida: M }, 'j', T0);
  assert.ok(P.definir(b, 'Y', { kg: 25 }, 'j', T0).confirmar);
  /* o Codex (#1687): contra o que o BLING já tem — não bate é estranho (confirma), nunca impossível: pode ser o de lá que está errado */
  { const d1 = pasta('d1'), bm = { medida: { l: 10, a: 5, p: 2 } };
    r = P.definir(d1, 'X', { kg: 50, bling: bm }, 'j', T0); assert.deepStrictEqual([r.st, r.confirmar], [409, ['50 kg é muito peso pra 10 × 5 × 2 cm (a medida que já está no cadastro)']]);
    r = P.definir(d1, 'X', { medida: { l: 100, a: 90, p: 80 }, bling: { kg: 0.2 } }, 'j', T0); assert.deepStrictEqual(r.confirmar, ['0,2 kg é pouco peso pra 100 × 90 × 80 cm (o peso que já está no cadastro)']);
    assert.strictEqual(P.definir(d1, 'X', { kg: 0.1, bling: bm }, 'j', T0).ok, true);
    assert.deepStrictEqual([P.ler(d1).skus.X.kg, 'medida' in P.ler(d1).skus.X], [0.1, false], 'o do Bling não é gravado');
    assert.strictEqual(P.definir(d1, 'Z', { kg: 50, bling: bm, confirmo: true }, 'j', T0).ok, true);
    assert.strictEqual(P.definir(d1, 'W', { kg: 5, bling: { medida: 'x', kg: {} } }, 'j', T0).ok, true, 'o do Bling que não se lê: fora da conta');
    /* a medida informada antes e a que o Bling passou a ter: vale a do Bling; sem a do Bling, a de antes pede confirmação, nunca trava */
    P.definir(d1, 'V', { medida: { l: 10, a: 5, p: 2 } }, 'j', T0);
    assert.strictEqual(P.definir(d1, 'V', { kg: 2, bling: { medida: { l: 30, a: 20, p: 10 } } }, 'j', T0).ok, true, 'contra a do Bling, 2 kg bate');
    P.definir(d1, 'U', { medida: { l: 10, a: 5, p: 2 } }, 'j', T0);
    assert.deepStrictEqual([P.definir(d1, 'U', { kg: 2 }, 'j', T0).confirmar.length, P.definir(d1, 'U', { kg: 2, confirmo: true }, 'j', T0).ok], [1, true]);
    assert.deepStrictEqual([P.doBling(det({ pesoBruto: 2.35, dimensoes: dim })), P.doBling(det({ dimensoes: Object.assign({}, dim, { unidadeMedida: 0 }) })), P.doBling(det()), P.doBling(null)], [{ kg: 2.35, medida: { l: 1, a: 2, p: 3 } }, null, null, null]); }
  /* ilegível: não se sabe, e não grava por cima */
  const i = pasta('i'); fs.writeFileSync(P.arquivo(i), '{');
  assert.deepStrictEqual([P.ler(i).ok, P.falta(i, det()), P.falta(i, det({ pesoBruto: 1, dimensoes: dim })), P.definir(i, 'A', { kg: 1 }, 'j', T0).st, fs.readFileSync(P.arquivo(i), 'utf8'), P.medidaDe(i, { codigo: 'A' })], [false, null, [], 409, '{', null]);

  /* ═══ B ═══ */
  const pz = { ok: true, skus: { ABC: { id: '11', bruto: null, liquido: null }, TEM: { id: '12', bruto: 9 }, SO: { id: '13', nao_achado: true }, TROCOU: { id: '50', bruto: 4 } } };
  for (const [s, id] of [['TEM', 12], ['SO', 13], ['NOVO', 14], ['TROCOU', 15]]) P.definir(a, s, { id, kg: 1.5, medida: { l: 20, a: 11, p: 10 } }, 'j', T0);
  const c = P.pesoComInformado(a, pz), kg = (s, id) => GP.kgDaPeca(c.skus[s], id);
  assert.deepStrictEqual([kg('ABC', 11), kg('TEM', 12), kg('SO', 13), kg('NOVO', 14), kg('NOVO', 99), kg('TROCOU', 50)], [2.5, 9, 1.5, 1.5, null, 4], 'o Bling manda; o informado entra onde ele não tem, só no mesmo cadastro');
  assert.deepStrictEqual([pz.skus.ABC.bruto, Object.keys(pz.skus).length], [null, 4], 'o guardado do Bling não é mexido');
  assert.deepStrictEqual([P.pesoComInformado(i, pz).skus, typeof P.pesoComInformado(i, pz).informado_erro, P.pesoComInformado(a, { ok: false })], [pz.skus, 'string', { ok: false }]);
  assert.strictEqual(P.pesoComInformado(pasta('vazia'), pz), pz);
  assert.ok(GC.importar(a, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida', 'Preço de custo'], ['11', 'ABC', '0,00', '0,00', '0,00', 'Centímetro', '9,00'], ['12', 'TEM', '40,00', '40,00', '30,00', 'Centímetro', '9,00']], { quando: T0 }).ok);
  assert.deepStrictEqual([GC.medidaDaPeca(a, { codigo: 'ABC' }), GC.medidaDaPeca(a, { id: 11 }), GC.medidaDaPeca(a, { id: 12 }), GC.medidaDaPeca(a, { codigo: 'NOVO' }), GC.medidaDaPeca(a, { codigo: 'NADA' }), GC.medidaDaPeca(a, null)],
    [M, M, { l: 40, a: 40, p: 30 }, { l: 20, a: 11, p: 10 }, null, null], 'a medida: a do Bling onde tem; senão a informada; o produto fora da tabela também');

  { const g = pasta('g'), L = (id, c, x) => [id, c, x, x, x, 'Centímetro', '1,00'], cab = ['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida', 'Preço de custo'];
    for (const [s, id] of [['comp-x', 31], ['sem-y', 32], ['dup-z', 33]]) P.definir(g, s, { id, medida: M }, 'j', T0);
    assert.ok(GC.importar(g, [cab, L('31', 'comp-x', '10,00'), L('32', 'sem-y', '0,00'), L('33', 'dup-z', '0,00'), L('34', 'DUP-z', '0,00')], { quando: T0 }).ok);
    assert.deepStrictEqual([GC.medidaDaPeca(g, { codigo: 'COMP-X' }), GC.medidaDaPeca(g, { codigo: 'SEM-Y' }), GC.medidaDaPeca(g, { codigo: 'DUP-Z' })], [null, M, null], 'o Codex (#1687): o código em outra caixa — o Bling tem a medida: a informada não passa por cima; dois produtos só com a caixa diferente: não se sabe');
    assert.deepStrictEqual(GC.medidaDaPeca(g, { codigo: 'comp-x' }), { l: 10, a: 10, p: 10 }); }

  /* ═══ C ═══ */
  const good = pasta('good-checkout-offline'), gira = pasta('girassol-backup-offline'), json = (res, st, o) => { res.st = st; res.o = o; };
  const rota = require('../lib/checkout/rotas-produto-peso-medida').criar({ prefixo: '/good-checkout-offline', empresa: 'good', json, readBody: async (q) => q.corpo, CACHE_DIR: good, validarSessao: (k) => (k === 'joao' ? { nome: 'Joao' } : null), agora: () => T0 });
  const pedir = async (cookie, metodo, corpo, h, cam) => { const res = {}; res.tratou = await rota({ headers: Object.assign({ cookie }, h || {}), corpo }, res, new URL('http://h' + (cam || '/good-checkout-offline/produto-peso-medida')), metodo); return res; };
  const certo = { sku: 'ABC', id: 11, kg: '2,35', medida: M };
  assert.deepStrictEqual([(await pedir(undefined, 'POST', certo)).st, (await pedir('joao', 'GET')).st, (await pedir('joao', 'POST', certo, { 'sec-fetch-site': 'cross-site' })).st, (await pedir('joao', 'POST', certo, {}, '/good-checkout-offline/outra')).tratou], [401, 405, 403, false]);
  assert.strictEqual(fs.existsSync(P.arquivo(good)), false);
  r = await pedir('joao', 'POST', certo);
  assert.deepStrictEqual([r.st, r.o, P.ler(good).skus.ABC.por], [200, { ok: true, sku: 'ABC', kg: 2.35, medida: M }, 'Joao'], 'o estoquista grava');
  r = await pedir('joao', 'POST', { sku: 'P', kg: 25, medida: M });
  assert.deepStrictEqual([r.st, r.o.ok, r.o.confirmar.length], [409, false, 1]);
  assert.strictEqual((await pedir('joao', 'POST', { sku: 'P', kg: 25, medida: M, confirmo: 'sim' })).st, 409, 'só o `true` confirma');
  assert.strictEqual((await pedir('joao', 'POST', { sku: 'P', kg: 25, medida: M, confirmo: true })).st, 200);
  for (const corpo of [null, [1], {}, { sku: 'A B', kg: 1 }]) assert.strictEqual((await pedir('joao', 'POST', corpo)).st, 400);
  const G = require('../lib/galpao-enderecos'); void G;
  const CAT = require('../lib/checkout/rotas-catalogo');
  const cat = (empresa, dir, produtos) => { const Pr = require('../lib/checkout/produtos').criar({ tag: 'TPPM', base: { sleep: async () => {}, PAUSA_MS: 0, lerIndiceEan: () => ({}), writeJson: () => {}, EAN_INDEX_FILE: 'x', blingGet: bling } });
    async function bling(p) { const d = /^\/produtos\/(\d+)$/.exec(p); if (d) { const x = produtos.find((y) => String(y.id) === d[1]); return x ? { ok: true, data: { data: x } } : { ok: false, status: 404 }; }
      const q = /codigo=([^&]+)/.exec(p); return { ok: true, data: { data: q ? produtos.filter((x) => x.codigo === decodeURIComponent(q[1])).map((x) => ({ id: x.id, codigo: x.codigo })) : [] } }; }
    return CAT.criar({ empresa, json, blingGet: bling, ehAdmin: () => false, skuEanCache: () => ({}), lerIndiceEan: () => ({}), salvarNoIndiceEan: () => {}, getPossiveisGtins: Pr.getPossiveisGtins, produtoDetalhe: Pr.produtoDetalhe, esquecerDetalhe: Pr.esquecerDetalhe,
      primeiraImagem: () => '', locCache: () => ({}), localizacaoDeProduto: () => '', indexarCatalogoCompleto: async () => {}, getIdxStatus: () => ({}), primeiroEan: Pr.primeiroEan, codigosDaEmbalagem: Pr.codigosDaEmbalagem, CACHE_DIR: dir }); };
  const hg = cat('good', good, [det(), det({ id: 21, codigo: 'SEM' }), { id: 26, codigo: 'MUDO', nome: 'x' }, det({ id: 22, codigo: 'TEM', pesoBruto: 1, dimensoes: dim }), det({ id: 27, codigo: 'SOPESO', dimensoes: { largura: 10, altura: 5, profundidade: 2, unidadeMedida: 1 } }), det({ id: 23, codigo: 'DOIS', volumes: 2 }), det({ id: 24, codigo: 'PAI', formato: 'V' }), det({ id: 25, codigo: 'KIT', formato: 'E' })]);
  const busca = async (q) => { const res = {}; await hg({ headers: {} }, res, new URL('http://x/good-checkout-offline/buscar-produto?q=' + q), 'GET'); return res.o.produto; };
  assert.deepStrictEqual([(await busca('SEM')).pm_falta, (await busca('TEM')).pm_falta, (await busca('ABC')).pm_falta], [['kg', 'medida'], [], []], 'a busca diz o que falta (o ABC já foi informado)');
  { const x = await busca('SOPESO'); assert.deepStrictEqual([x.pm_falta, x.pm_bling], [['kg'], { medida: { l: 10, a: 5, p: 2 } }], 'o que o Bling tem vai junto');
    assert.strictEqual((await pedir('joao', 'POST', { sku: 'SOPESO', id: 27, kg: 50, bling: x.pm_bling })).st, 409); }
  for (const s of ['DOIS', 'PAI', 'KIT']) assert.strictEqual('pm_falta' in (await busca(s)), false, s + ': não se pede (2 volumes: o de cada caixa; o pai e o kit não se lançam)');
  assert.strictEqual((await busca('MUDO')).pm_falta, null, 'o detalhe que não disse: null (não se sabe)');
  assert.strictEqual((await pedir('joao', 'POST', Object.assign({}, certo, { empresa: 'girassol' }))).st, 409, 'a vizinha que não se apresentou');
  cat('girassol', gira, []);
  r = await pedir('joao', 'POST', { sku: 'DELA', id: 5, kg: 1.5, medida: M, empresa: 'girassol' });
  assert.deepStrictEqual([r.st, P.ler(gira).skus.DELA.kg, P.ler(good).skus.DELA], [200, 1.5, undefined], 'o produto da vizinha: no registro DELA');
  assert.strictEqual((await pedir('joao', 'POST', { sku: 'DELA', kg: 1.5, medida: M, empresa: 'ambtotal' })).st, 409);
  V._limpar();

  /* ═══ D ═══ */
  const src = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/peso-medida-galpao.js'), 'utf8');
  const tela = (rotas) => {   /* (o quadro no documento: só o que a peça usa) */
    const lugar = { campos: {}, _h: '', get innerHTML() { return this._h; }, set innerHTML(h) { this._h = h; this.campos = {}; for (const m of h.matchAll(/class="pmp-(\w+)"/g)) this.campos['.pmp-' + m[1]] = { value: '', focus() { t.foco = m[1]; } }; if (h.includes('pm-diz')) { this.campos['.pm-diz'] = { textContent: '' }; this.campos['[data-acao="pm-confirmo"]'] = { hidden: true }; } if (h.includes('class="pm-box"')) this.campos['.pm-box'] = {}; }, querySelector(s) { return this.campos[s] || null; } };
    const t = { lugar, pedidos: [], foco: null, aqui: true };
    const mod = { exports: {} };
    const api = async (u, corpo) => { t.pedidos.push([u, corpo]); return rotas(u, corpo); };
    new Function('module', 'document', 'api', 'dono', 'donoUrl', 'esc', 'INV', src)(mod, { getElementById: (x) => (x === 'pmLugar' ? lugar : { }), head: {} }, api, (x) => (x.empresa ? { empresa: x.empresa } : {}), (x) => (x.empresa ? '&empresa=' + x.empresa : ''), String, require('../lib/checkout/painel/inventario-galpao'));
    t.PM = mod.exports; t.abre = (p, defeito) => { lugar.innerHTML = t.PM.html(p, defeito).replace(/^<div id="pmLugar">|<\/div>$/g, ''); return p; };
    t.poe = (v) => { for (const k of Object.keys(v)) lugar.campos['.pmp-' + k].value = v[k]; }; t.diz = () => lugar.campos['.pm-diz'].textContent;
    t.vai = (p, c, d) => t.PM.garantir(p, d, () => t.aqui, c); return t; };
  let t = tela(async () => ({ ok: true })), p = t.abre({ sku: 'SEM', id: 21, pm_falta: ['kg', 'medida'] });
  assert.ok(/ATENÇÃO: produto sem peso e sem medida no Bling/.test(t.lugar.innerHTML) && /dados REAIS/.test(t.lugar.innerHTML) && /suspensão da conta/.test(t.lugar.innerHTML));
  assert.ok(/sem peso no Bling/.test(t.PM.quadro({ sku: 'A', pm_falta: ['kg'] })) && !/pmp-l/.test(t.PM.quadro({ sku: 'A', pm_falta: ['kg'] })) && !/pmp-kg/.test(t.PM.quadro({ sku: 'A', pm_falta: ['medida'] })), 'só os campos do que falta');
  assert.deepStrictEqual([t.PM.pendente(p, false), t.PM.pendente(p, true), await t.vai(p), t.foco, t.pedidos.length], [true, false, false, 'kg', 0], 'vazio: não lança, e o cursor vai pro peso; a área de defeito não pede');
  t.poe({ kg: '7908840', l: '30', a: '20', p: '10' }); assert.deepStrictEqual([await t.vai(p), t.pedidos.length], [false, 0], 'o código bipado no campo do peso não vira peso');
  t.poe({ kg: '2,35', a: '' }); assert.deepStrictEqual([await t.vai(p), t.foco], [false, 'a']);
  t.poe({ a: '20,5' }); const [v1, v2] = await Promise.all([t.vai(p), t.vai(p)]);
  assert.deepStrictEqual([v1, v2, t.pedidos, p.pm_falta, t.PM.pendente(p, false)], [true, null, [['/produto-peso-medida', { sku: 'SEM', id: 21, kg: '2.35', medida: { l: '30', a: '20.5', p: '10' } }]], [], false], 'gravou uma vez (dois toques), e segue');
  assert.ok(/peso e medida gravados/.test(t.lugar.innerHTML));
  /* o estranho: o motivo, e o botão; confirmado, vai com `confirmo` */
  t = tela(async (u, corpo) => { if (corpo.confirmo) return { ok: true }; const e = new Error('confira antes'); e.resposta = { confirmar: ['x'] }; throw e; });
  p = t.abre({ sku: 'SEM', empresa: 'good', pm_falta: ['kg'], pm_bling: { medida: M } }); t.poe({ kg: '61' });
  assert.deepStrictEqual([await t.vai(p), t.diz(), t.lugar.campos['[data-acao="pm-confirmo"]'].hidden, p.pm_falta], [false, '⚠️ confira antes', false, ['kg']]);
  assert.deepStrictEqual([await t.vai(p, true), t.pedidos[1][1]], [true, { sku: 'SEM', id: undefined, kg: '61', bling: { medida: M }, empresa: 'good', confirmo: true }]);
  /* não gravou (servidor): não lança, e sem o botão de confirmar */
  t = tela(async () => { throw new Error('caiu'); }); p = t.abre({ sku: 'SEM', pm_falta: ['kg'] }); t.poe({ kg: '1' });
  assert.deepStrictEqual([await t.vai(p), t.lugar.campos['[data-acao="pm-confirmo"]'].hidden], [false, true]);
  /* a lista por nome: pergunta à empresa dele e o quadro aparece; não respondeu: não trava */
  t = tela(async () => ({ ok: true, produto: { sku: 'sem', empresa: 'good', id: 21, pm_falta: ['medida'] } })); p = t.abre({ sku: 'SEM', empresa: 'good' });
  assert.strictEqual(t.lugar.innerHTML, ''); t.PM.ler(p, false, () => true); assert.strictEqual(t.PM.pendente(p, false), true, 'a pergunta no ar: o Lançar espera');
  assert.deepStrictEqual([await t.vai(p), t.pedidos[0][0], /pmp-l/.test(t.lugar.innerHTML), t.foco], [false, '/buscar-produto?vizinha=1&sku=1&q=SEM&empresa=good', true, 'l']);
  t = tela(async () => { throw new Error('sem rede'); }); p = t.abre({ sku: 'SEM' }); t.PM.ler(p, false, () => true); assert.deepStrictEqual([await t.vai(p), t.PM.pendente(p, false)], [true, false], 'não deu pra saber: ninguém é obrigado');
  t = tela(async () => ({ ok: true, produto: { sku: 'SEM', pm_falta: ['kg'] } })); p = t.abre({ sku: 'SEM', empresa: 'good' }); t.PM.ler(p, false, () => true); assert.strictEqual(await t.vai(p), true, 'a resposta de outra empresa não vale');
  /* 24/12 — O PRODUTO EM 2+ VOLUMES (o dono: "eh só pegar pelo SKU"): cada caixa, a dela */
  { const INV = require('../lib/checkout/painel/inventario-galpao'), cx2 = () => INV.caixaDaBusca({ sku: 'GH1T', nome: 'Guincho', empresa: 'good', volumes: 2, parte: 2, vol_caixas: { 1: { kg: 37.5, medida: M } } });
    t = tela(async (u, corpo) => { if (corpo.kg === '61' && !corpo.confirmo) { const e = new Error('confira'); e.resposta = { confirmar: ['x'] }; throw e; } return { ok: true, caixa: { kg: Number(corpo.kg), medida: M } }; });
    p = t.abre(cx2()); assert.ok(/ATENÇÃO: caixa 2\/2 sem peso e sem medida\./.test(t.lugar.innerHTML) && /ESTA caixa fechada/.test(t.lugar.innerHTML) && !/id="cxPM"/.test(t.lugar.innerHTML));
    assert.deepStrictEqual([t.PM.pendente(p, false), t.PM.pendente(p, true), await t.vai(p), t.foco, t.pedidos.length], [true, false, false, 'kg', 0], 'a caixa 2 sem eles: não lança');
    t.poe({ kg: '61', l: '30', a: '20', p: '10' }); assert.deepStrictEqual([await t.vai(p), t.lugar.campos['[data-acao="pm-confirmo"]'].hidden], [false, false]);
    assert.deepStrictEqual([await t.vai(p, true), t.pedidos[1], p.vol_caixas, t.PM.pendente(p, false)], [true, ['/produto-volumes-caixa', { sku: 'GH1T', parte: 2, confere: true, kg: '61', medida: { l: '30', a: '20', p: '10' }, empresa: 'good', confirmo: true }], { 1: { kg: 37.5, medida: M }, 2: { kg: 61, medida: M } }, false], 'gravou a caixa 2, e a 1 continua');
    assert.deepStrictEqual([t.PM.doCampo({ kg: '1500' }, ['kg'], true).corpo, !!t.PM.doCampo({ kg: '1500' }, ['kg']).erro], [{ kg: '1500' }, true], 'a caixa vai até 2.000 kg; a peça, não (Codex #1700)');
    assert.ok(/gravados/.test(t.lugar.innerHTML) && /caixa 2\/2: <b>61 kg/.test(t.lugar.innerHTML), 'e a linha da caixa volta, com o ✏️ Corrigir');
    p = t.abre({ sku: 'GH1T', volumes: 2, vol_caixas: { 1: { medida: M } } }); t.poe({ kg: '1500' }); assert.deepStrictEqual([await t.vai(p), t.pedidos[2][1].kg], [true, '1500'], 'e no quadro: a caixa de 1.500 kg vai');
    p = t.abre({ sku: 'GH1T', volumes: 2, vol_caixas: { 1: { kg: 37.5, medida: M } } }); assert.deepStrictEqual([t.PM.pendente(p, false), await t.vai(p), /id="cxPM"/.test(t.lugar.innerHTML)], [false, true, true], 'a caixa 1 já tem os dela: só a linha');
    p = t.abre({ sku: 'GH1T', volumes: 2, vol_caixas: { 1: { kg: 37.5 } } }); assert.deepStrictEqual(t.PM.faltas(p), ['medida'], 'só o que falta');
    p = t.abre({ sku: 'GH1T', volumes: 2, vol_caixas: null }); assert.strictEqual(t.PM.pendente(p, false), false, 'o registro das caixas não leu: não se sabe, não obriga');
    p = t.abre(cx2(), true); assert.ok(!/pm-box/.test(t.lugar.innerHTML) && /id="cxPM"/.test(t.lugar.innerHTML), 'na área de defeito: só a linha, sem pedir'); }
  /* a rota das caixas: com `confere`, o impossível e o estranho */
  { const VOL = require('../lib/produto-volumes'), PVC = require('../lib/produto-volumes-caixas'), dv = pasta('vol'); VOL.marcar(dv, 'GH1T', 2, 'Diego', T0);
    const rv = require('../lib/checkout/rotas-produto-volumes').criar({ prefixo: '/g', empresa: 'good', json, readBody: async (q) => q.corpo, CACHE_DIR: dv, validarSessao: () => ({ nome: 'Joao' }), souAdmin: () => false, agora: () => T0 });
    const vai = async (corpo) => { const res = {}; await rv({ headers: {}, corpo: Object.assign({ sku: 'GH1T', parte: 2, medida: M }, corpo) }, res, new URL('http://h/g/produto-volumes-caixa'), 'POST'); return [res.st, !!res.o.confirmar]; };
    assert.deepStrictEqual([await vai({ kg: 80, confere: true, confirmo: true }), await vai({ kg: 25, confere: true }), await vai({ kg: 'x', confere: true }), PVC.ler(dv).skus.GH1T], [[400, false], [409, true], [400, false], undefined]);
    PVC.definir(dv, 'GH1T', 1, { medida: M }, 'x', T0); assert.deepStrictEqual([await vai({ parte: 1, kg: 25, medida: undefined, confere: true }), PVC.ler(dv).skus.GH1T[1].kg], [[409, true], undefined], 'só o peso, contra a medida que ESTA caixa já tem (Codex #1700)');
    PVC.definir(dv, 'GH1T', 1, { kg: 1500 }, 'x', T0); assert.deepStrictEqual(await vai({ parte: 1, kg: undefined, medida: { l: 10, a: 20, p: 30 }, confere: true }), [409, true], 'a caixa de 1500 kg já gravada entra na conta (limite da caixa, não o da peça — Codex #1700)');
    assert.deepStrictEqual([await vai({ kg: 25, confere: true, confirmo: true }), await vai({ kg: 26 })], [[200, false], [200, false]], 'confirmou; e o ✏️ Corrigir de sempre, sem `confere`, como era'); }
  for (const x of [{ sku: 'D', volumes: 2 }, { sku: 'D', volumes: null }, { sku: 'D', pai: true }, { sku: 'D-parte2', vol: { n: 2, base: 'D' } }]) { t = tela(async () => ({})); t.PM.ler(x, false, () => true); assert.deepStrictEqual([t.pedidos.length, t.PM.quadro(Object.assign({ pm_falta: ['kg'] }, x))], [0, '']); }
  t = tela(async () => ({})); t.PM.ler({ sku: 'SEM', pm_falta: null }, false, () => true); assert.strictEqual(t.pedidos.length, 0, 'a busca já respondeu que não se sabe: não pergunta de novo');
  /* saiu da posição no meio: gravou o peso, mas não lança */
  t = tela(async () => { t.aqui = false; return { ok: true }; }); p = t.abre({ sku: 'SEM', pm_falta: ['kg'] }); t.poe({ kg: '1' }); assert.strictEqual(await t.vai(p), false);
  /* 30/12 — o quadro NO CARD do produto da posição ("AONDE ELE INFORMA A MEDIDA?"): com o 💾 dele, cada card o seu, sem mexer no do lançar; o defeito e quem tem tudo não mostram */
  { t = tela(async (u, corpo) => { if (corpo.kg === '61' && !corpo.confirmo) { const e = new Error('confira'); e.resposta = { confirmar: ['x'] }; throw e; } return { ok: true }; }); const x = { sku: 'SEM', id: 21, empresa: 'good', pm_falta: ['kg', 'medida'], pm_bling: null };
    assert.deepStrictEqual([t.PM.card({ sku: 'T' }, false), t.PM.card(x, true), /^<div class="pm-card"><div class="pm-box".*data-acao="pm-salvar">💾 Salvar peso e medida<.*data-acao="pm-confirmo" hidden/.test(t.PM.card(x, false)), t.PM.html(x, false).includes('pm-salvar'), t.PM.card({ sku: 'S', pm_falta: ['medida'] }, false).includes('💾 Salvar medida<')], ['', '', true, false, true]);
    const outra = tela(async () => ({})), onde = outra.lugar; onde.innerHTML = t.PM.card(x, false); t.lugar.innerHTML = 'o do lançar';
    assert.strictEqual(await t.PM.garantir(x, false, () => true, false, onde), false); assert.ok(/Falta o PESO/.test(onde.campos['.pm-diz'].textContent)); Object.entries({ kg: '61', l: '10', a: '20', p: '30' }).forEach(([k, v]) => { onde.campos['.pmp-' + k].value = v; });
    assert.strictEqual(await t.PM.garantir(x, false, () => true, false, onde), false); assert.deepStrictEqual([onde.campos['.pm-diz'].textContent, onde.campos['[data-acao="pm-confirmo"]'].hidden], ['⚠️ confira', false]);
    assert.strictEqual(await t.PM.garantir(x, false, () => true, true, onde), true); assert.deepStrictEqual([t.pedidos[1], x.pm_falta, /✅ peso e medida gravados/.test(onde.innerHTML), t.lugar.innerHTML], [['/produto-peso-medida', { sku: 'SEM', id: 21, kg: '61', medida: { l: '10', a: '20', p: '30' }, empresa: 'good', confirmo: true }], [], true, 'o do lançar']);
    /* a função da página: o 💾, o "medi de novo" e o ✏️ Total */
    const html = fs.readFileSync(path.join(raiz, 'lib/checkout/painel/localizacao.html'), 'utf8'), i0 = html.indexOf('async function pesoDoCard('), i1 = html.indexOf('async function gravarContei(', i0); assert.ok(i0 > 0 && i1 > i0);
    const roda = async (o) => { const longe = [], disse = [], pede = []; const f = new Function('atual', 'PesoMedida', '$', 'naoFoi', 'sai', 'let vezTela = 1; sai.f = () => { vezTela = 2; };' + html.slice(i0, i1) + 'return pesoDoCard;')({ itens: [{ sku: 'A' }], endereco: { codigo: 'P' } }, { pendente: () => o.falta !== false, garantir: async (...a) => { pede.push([a[3], a[4]]); if (o.sai) o.f(); return o.ok; } }, () => ({ querySelector: () => 'card0' }), (...a) => longe.push(a), o);
      return [await f(0, o.confirmo, o.mudo ? undefined : (m) => disse.push(m)), disse.length, longe, pede]; };
    assert.deepStrictEqual([await roda({ falta: false }), await roda({ ok: true, confirmo: true, mudo: true }), await roda({ ok: false }), await roda({ ok: null }), await roda({ ok: true, sai: true })], [[true, 0, [], []], [true, 0, [], [[true, 'card0']]], [false, 1, [], [[undefined, 'card0']]], [false, 0, [], [[undefined, 'card0']]], [false, 0, [['A', 'P']], [[undefined, 'card0']]]]);
    assert.ok(/if \(qtd > 0 && !\(await pesoDoCard\(i, false, /.test(html.slice(i1, i1 + 2600)) && html.includes("a === 'pm-salvar') pesoDoCard(i, false);") && html.includes("bt.closest('.pm-card')) pesoDoCard(i, true);") && html.includes('PesoMedida.card(x, atual.defeito)')); }
  /* a página de produção: a peça entrou, e o lançar e a caixa nova passam por ela */
  const pag = require('../lib/checkout/painel/localizacao').renderizar(require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js')), {});
  assert.ok(pag.includes(src) && (pag.match(/if \((?:qtd > 0 && )?PesoMedida\.pendente\(p, (?:atual\.defeito|defCaixa)\) && !\(await pesoMedidaAntes\(/g) || []).length === 2 && pag.includes("a === 'pm-confirmo'"));
  assert.ok(require('../lib/galpao-versao').arquivos().some((f) => String(f).includes('peso-medida-galpao')), 'a tela aberta se atualiza quando a peça muda');
  _fim = true;
  console.log('ok — o produto sem peso ou medida no Bling: o que falta, o impossível e o estranho, o Bling manda, a rota, a busca e o quadro ATENÇÃO');
})().catch((e) => { console.error(e); process.exit(1); });
