'use strict';
/* scripts/teste-produto-nao-coube.js — O "NÃO COUBE" ENSINA A MEDIDA (24/12/2026 — docs/NORTE-WMS.md, o "não coube", 2ª parte; o dono: "O
   legal é nosso WMS ir aprendendo com o q cabe"). Com o código de produção:
   A. lib/produto-nao-coube: anotar, medir, definir (a conferência contra "qualquer besteira"), o que vale no carrinho e no quanto cabe, o produto
      em 2+ volumes de fora, o arquivo torto;
   B. as rotas: o ↔ Não coube anota; a próxima lista manda o pedido pro maior lugar; o checkout pede a 📏; medido, o lugar é pela medida nova;
   C. o painel do checkout (painel-medir-produto.js com o painel-carrinho-caixa.js, executados): o bipe do produto espera a medida, o dos outros não. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'produto-nao-coube-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const NC = require('../lib/produto-nao-coube');
const CAT = require('../lib/galpao-catalogo');
const VOL = require('../lib/produto-volumes');
const GE = require('../lib/galpao-estoque');
const GS = require('../lib/galpao-separacao');
const CAR = require('../lib/galpao-carrinhos');
const RS = require('../lib/checkout/rotas-galpao-separacao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
let t = Date.UTC(2026, 11, 24, 15, 0, 0);
const agora = () => (t += 1000);
const ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
const M = (l, a, p) => ({ l, a, p });

(async () => {
  /* ═══ A — a peça ═══ */
  const dir = path.join(tmp, 'a'), Q = { quem: 'ana', pedido: 'N1', caixa: 'CAR-1-02' };
  assert.deepStrictEqual([NC.ler(dir), NC.medir(dir, ['P1']), NC.medidaDe(dir, 'P1')], [{ ok: true, skus: {}, historico: [] }, [], null], 'sem arquivo: nada');
  assert.deepStrictEqual(NC.anotar(dir, ' p1 ', Q, agora()), { ok: true, medir: true });
  const em = NC.ler(dir).skus.P1.em;
  assert.deepStrictEqual(NC.anotar(dir, 'P1', { quem: 'beto' }, agora()), { ok: true, medir: true });
  assert.deepStrictEqual(NC.medir(dir, ['P1', 'p1', 'P2', null]), [{ sku: 'P1', em, quem: 'ana', caixa: 'CAR-1-02' }], 'uma vez só, o 1º aviso');
  const itens = [{ sku: 'p1', qtd: 1, dim: { l: 5, a: 5, p: 5, u: 1 } }, { sku: 'P2', qtd: 1, dim: { l: 9, a: 9, p: 9, u: 1 } }];
  assert.deepStrictEqual(NC.comMedida(dir, itens).map((x) => x.dim), [null, { l: 9, a: 9, p: 9, u: 1 }], 'até medir, a medida do Bling dele não vale; a do outro, sim');
  assert.deepStrictEqual(itens[0].dim, { l: 5, a: 5, p: 5, u: 1 }, 'o pedido guardado não muda');
  /* a medida: as recusas (nada gravado) */
  const def = (sku, d) => { const r = NC.definir(dir, sku, d, 'caio', agora()); return [r.ok, r.st, (r.confirmar || []).length]; };
  assert.deepStrictEqual([def('P9', { medida: M(10, 20, 30) }), def('P1', { medida: M(10, 20) }), def('P1', {}), def('P1', { medida: M(10, 10, 10) }), def('P1', { medida: M(1, 1.2, 1.5) }), def('P1', { medida: M(10, 20, 30), kg: 90 })],
    [[false, 404, 0], [false, 400, 0], [false, 400, 0], [false, 409, 1], [false, 409, 1], [false, 409, 1]], 'não espera; torta; sem; as três iguais; pequena demais; não bate com o peso');
  assert.strictEqual(NC.medidaDe(dir, 'P1'), null);
  assert.deepStrictEqual(NC.definir(dir, 'p1', { medida: M('10,5', '20', '30') }, 'caio', agora()), { ok: true, sku: 'P1', medida: M(10.5, 20, 30) });
  assert.deepStrictEqual([NC.medir(dir, ['P1']), NC.medidaDe(dir, 'p1'), NC.comMedida(dir, itens)[0].dim], [[], M(10.5, 20, 30), { l: 10.5, a: 20, p: 30, u: 1 }], 'medido: vale no lugar da do Bling');
  assert.deepStrictEqual(NC.definir(dir, 'P1', { medida: M(1, 2, 3) }, 'x', agora()), { ok: true, sku: 'P1', medida: M(10.5, 20, 30), igual: true }, 'outro checkout mediu antes: a dele vale');
  assert.deepStrictEqual(NC.anotar(dir, 'P1', Q, agora()), { ok: true, medir: false }, 'não coube de novo, já medido: não pede outra vez');
  ok(NC.anotar(dir, 'P3', Q, agora()));
  assert.strictEqual(NC.definir(dir, 'P3', { medida: M(10, 10, 10), confirmo: true }, 'caio', agora()).ok, true, 'a estranha confirmada');
  assert.deepStrictEqual([NC.ler(dir).skus.P3.estranho, NC.ler(dir).skus.P1.estranho, NC.ler(dir).skus.P1.por, NC.ler(dir).historico.length], [true, undefined, 'caio', 4]);
  /* a conta do quanto cabe (galpao-catalogo): a medida nova na frente da do Bling, pelo código e pelo ID */
  assert.strictEqual(CAT.importar(dir, [['ID', 'Código', 'Largura do produto', 'Altura do Produto', 'Profundidade do produto', 'Unidade de Medida'], ['11', 'P1', '5,00', '5,00', '5,00', 'Centímetro'], ['12', 'P2', '9,00', '9,00', '9,00', 'Centímetro']], { quando: agora() }).ok, true);
  assert.deepStrictEqual([CAT.medidaDaPeca(dir, { codigo: 'P1' }), CAT.medidaDaPeca(dir, { id: 11 }), CAT.medidaDaPeca(dir, { id: '12' }), CAT.medidaDaPeca(dir, { codigo: 'P2' })], [M(10.5, 20, 30), M(10.5, 20, 30), M(9, 9, 9), M(9, 9, 9)]);
  /* o produto em 2+ volumes: a medida é de cada caixa — não entra aqui; o que virou 2 volumes depois sai */
  ok(VOL.marcar(dir, 'GH1T', 2, 'diego', agora()));
  assert.deepStrictEqual([NC.anotar(dir, 'GH1T', Q, agora()), NC.anotar(dir, 'GH1T-parte2', Q, agora())], [{ ok: true, medir: false }, { ok: true, medir: false }]);
  ok(NC.anotar(dir, 'P4', Q, agora()));
  ok(VOL.marcar(dir, 'P4', 2, 'diego', agora())); ok(VOL.marcar(dir, 'P1', 2, 'diego', agora()));
  assert.deepStrictEqual([NC.medir(dir, ['P4']), NC.medidaDe(dir, 'P1'), NC.comMedida(dir, itens)[0].dim], [[], null, { l: 5, a: 5, p: 5, u: 1 }]);
  /* o arquivo torto: não pede, não muda nada, e não é apagado */
  const torto = path.join(tmp, 'torto'); fs.mkdirSync(torto); fs.writeFileSync(NC.arquivo(torto), '{ quebrado');
  assert.deepStrictEqual([NC.ler(torto).ok, NC.anotar(torto, 'P1', Q, agora()).ok, NC.medir(torto, ['P1']), NC.comMedida(torto, itens), NC.definir(torto, 'P1', { medida: M(1, 2, 3) }, 'x', agora()).st], [false, false, [], itens, 409]);
  assert.strictEqual(fs.readFileSync(NC.arquivo(torto), 'utf8'), '{ quebrado');
  for (const x of [{ skus: [] }, { skus: { p1: {} } }, { skus: { P1: { medida: { l: 1 } } } }, null]) { fs.writeFileSync(NC.arquivo(torto), JSON.stringify(x)); assert.strictEqual(NC.ler(torto).ok, false, JSON.stringify(x)); }

  /* ═══ B — as rotas ═══ */
  const db = path.join(tmp, 'b'), cubo = (x) => M(x, x, x);
  ok(CAR.salvar({ numero: 1, caixas: 3, quem: 'diego' })); ok(CAR.salvar({ numero: 1, caixas: 3, medidas: [cubo(10), cubo(30), cubo(60)], quem: 'diego' }));
  let fila = [];
  const h = RS.criar({ prefixo: '/g', json: (res, st, c) => { res.st = st; res.corpo = JSON.parse(JSON.stringify(c)); }, readBody: async (q) => q.corpo, validarSessao: (c) => (c ? { nome: c } : null), CACHE_DIR: db, empresaId: 'girassol',
    montarSeparacaoPorPedido: () => ({ ok: true, pedidos: fila }), depoisDaSeparacao: async () => null, contarNaPosicao: async () => ({ st: 500, corpo: {} }), erroDaPlanta: () => null, ehDefeito: () => false, agora, vizinha: () => null });
  const pedir = async (method, rota, corpo, hd) => { const res = {}; await h({ headers: Object.assign({ cookie: 'ana' }, hd) , corpo }, res, new URL('http://x/g' + rota), method); return res; };
  const eb = GE.criar({ arquivo: path.join(db, 'galpao-estoque.json') }), sb = GS.criar({ arquivo: path.join(db, 'galpao-separacao.json'), estoque: eb, ehDefeito: () => false });
  ok(eb.definir({ endereco: 'A-01-01-01', sku: 'P1', qtd: 20, quem: 'conta', agora: agora() }));
  const pedido = (id) => { const x = { id, numero: 'N' + id, marketplace: 'ml', itens: [{ sku: 'P1', qtd: 1, dim: { l: 5, a: 5, p: 5, u: 1 } }] }; fs.mkdirSync(path.join(db, id), { recursive: true }); fs.writeFileSync(path.join(db, id, 'pedido.json'), JSON.stringify(x)); return x; };
  const criar = async (id) => { fila = [pedido(id)]; const r = await pedir('POST', '/separar-criar', { carrinho: 1 }); assert.strictEqual(r.st, 200, JSON.stringify(r.corpo)); return r.corpo.lista; };
  let L = await criar('301');
  assert.strictEqual(L.pedidos[0].caixa, 'CAR-1-01', 'pela medida do Bling (5 cm): a menor');
  assert.strictEqual('medir' in (await pedir('GET', '/separar-caixas-do-pedido?id=301')).corpo, false);
  ok(sb.bipar({ id: L.id, endereco: 'A-01-01-01', sku: 'P1', qtd: 1, envio: 'bip-000001', quem: 'ana', agora: agora() }));
  let r = await pedir('POST', '/separar-trocar-caixa', { id: L.id, pedido: '301', de: 'CAR-1-01', para: 'CAR-1-01', sku: 'P1', envio: 'nc-000001' });
  assert.deepStrictEqual([r.st, NC.medir(db, ['P1'])], [400, []], 'a troca recusada não anota');
  const troca = { id: L.id, pedido: '301', de: 'CAR-1-01', para: 'CAR-1-02', sku: 'p1', envio: 'nc-000002' };
  r = await pedir('POST', '/separar-trocar-caixa', troca);
  assert.deepStrictEqual([r.st, r.corpo.medir, NC.medir(db, ['P1'])[0].caixa], [200, 'P1', 'CAR-1-01']);
  /* a 1ª trocou mas não anotou: a repetição do mesmo envio anota */
  fs.unlinkSync(NC.arquivo(db));
  assert.deepStrictEqual([(await pedir('POST', '/separar-trocar-caixa', troca)).corpo.medir, NC.medir(db, ['P1']).length], ['P1', 1]);
  /* o registro que não lê: a troca vale mesmo assim */
  { const antes = fs.readFileSync(NC.arquivo(db)); fs.writeFileSync(NC.arquivo(db), '{'); const log = console.log; const ditos = []; console.log = (x) => ditos.push(String(x));
    r = await pedir('POST', '/separar-trocar-caixa', troca); console.log = log; fs.writeFileSync(NC.arquivo(db), antes);
    assert.ok(r.st === 200 && !('medir' in r.corpo) && ditos.some((x) => /não ficou anotado/.test(x)), JSON.stringify(ditos)); }
  assert.deepStrictEqual((await pedir('GET', '/separar-caixas-do-pedido?id=301')).corpo.medir.map((x) => x.sku), ['P1'], 'o checkout pede');
  assert.strictEqual((await pedir('GET', '/separar-caixas-do-pedido?id=../b')).corpo.medir, undefined);
  ok(sb.colocar({ id: L.id, sku: 'P1', caixa: 'CAR-1-02', envio: 'col-000001', quem: 'ana', agora: agora() }));
  /* a próxima lista: sem confiar na medida, o maior lugar livre */
  L = await criar('302');
  assert.strictEqual(L.pedidos.find((x) => x.id === '302').caixa, 'CAR-1-03');
  ok(sb.cancelar({ id: L.id, quem: 'ana', agora: agora() }));
  /* medir: a sessão, o CSRF, a estranha, a de verdade */
  const medir = (corpo, hd) => pedir('POST', '/separar-medir', corpo, hd);
  assert.deepStrictEqual([(await medir({ sku: 'P1', medida: M(8, 9, 20) }, { cookie: '' })).st, (await medir({ sku: 'P1', medida: M(8, 9, 20) }, { 'sec-fetch-site': 'cross-site' })).st], [401, 403]);
  r = await medir({ sku: 'OUTRO', medida: M(8, 9, 20) });
  assert.deepStrictEqual([r.st, r.corpo.nao_espera], [404, true]);
  fs.writeFileSync(path.join(db, 'galpao-pesos.json'), JSON.stringify({ skus: { P1: { bruto: 90, liquido: null } } }));
  r = await medir({ sku: 'P1', medida: M(8, 9, 20) });
  assert.deepStrictEqual([r.st, r.corpo.confirmar.length], [409, 1], 'o peso que se sabe entra na conferência');
  fs.unlinkSync(path.join(db, 'galpao-pesos.json'));
  r = await medir({ sku: 'P1', medida: M(8, 9, 20) });
  assert.deepStrictEqual([r.st, r.corpo.medida], [200, M(8, 9, 20)]);
  assert.strictEqual('medir' in (await pedir('GET', '/separar-caixas-do-pedido?id=301')).corpo, false, 'medido: não pede mais');
  /* e a próxima lista usa a medida nova (a 02 solta: o 301 foi embalado) */
  ok(sb.liberarCaixas({ numero: 1, pendentes: ['301'], quem: 'ana', agora: agora() }));
  L = await criar('303');
  assert.strictEqual(L.pedidos.find((x) => x.id === '303').caixa, 'CAR-1-02', 'a menor em que os 20 cm cabem — não a 01, da medida do Bling, nem a maior');

  /* ═══ C — o painel do checkout ═══ */
  const le = (f) => fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', f), 'utf8').split('{{PREFIXO}}').join('/g');
  const html = require('../lib/checkout/painel/painel-galpao').renderizar(require('../girassol-backup-offline/painel-marca'));
  assert.ok(html.includes('function medirNoBipe(code){') && html.includes("postJson('/girassol-backup-offline/separar-medir'"), 'o trecho entra no painel, com o prefixo da empresa');
  const tela = (resp, posts) => {
    const els = {}, sons = [], avisos = [], mandou = [], focos = [], tirou = [];
    const mk = (id) => ({ id, innerHTML: '', textContent: '', value: '', hidden: true, focus: () => focos.push(id) });
    const pai = { insertAdjacentElement: (onde, el) => { els.medirBox = el; } };
    els.cxCarrinho = Object.assign(mk('cxCarrinho'), { parentElement: pai }); els.scan = mk('scan'); els.toast = { classList: { remove: (c) => tirou.push(c) } };
    const dentro = (id) => els.medirBox && els.medirBox.innerHTML.includes('id="' + id + '"') ? (els[id] || (els[id] = mk(id))) : null;
    const ctx = { WMS_LIGADO: true, $: (id) => (/^medir-/.test(id) ? dentro(id) : els[id] || null), document: { createElement: () => mk('') }, beep: (b) => sons.push(b), toast: (m) => avisos.push(m), listaCache: [], onBusca: () => {}, selecionar: () => {},
      esc: (x) => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), norm: (c) => String(c || '').trim().replace(/\s+/g, ''), api: async () => resp, setTimeout, clearTimeout, AbortController, Date, JSON,
      postJson: async (u, b) => { mandou.push([u, JSON.parse(JSON.stringify(b))]); const x = posts.shift(); if (x instanceof Error) throw x; return x; }, pedidoAtual: null };
    vm.createContext(ctx); vm.runInContext(le('painel-carrinho-caixa.js') + '\n' + le('painel-medir-produto.js'), ctx);
    const abrir = async () => { ctx.pedidoAtual = { bling_id: '301', unidades: [{ sku: 'p1', ean: '789', descricao: 'Vaso <b>', bipado: 0, qtd: 1 }, { sku: 'P2', ean: '456', bipado: 0, qtd: 2 }, { sku: 'P3', ean: '', bipado: 0, qtd: 1 }] }; await ctx.caixaDoCarrinho(ctx.pedidoAtual); return ctx.pedidoAtual; };
    const digitar = (l, a, p) => { for (const [k, v] of [['l', l], ['a', a], ['p', p]]) ctx.$('medir-' + k).value = v; };
    return { ctx, els, sons, avisos, mandou, focos, tirou, abrir, digitar };
  };
  { const T = tela({ ok: true, caixas: [], medir: [{ sku: 'P1' }, { sku: 'P3' }] }, [{ ok: false, confirmar: ['as três iguais'] }, new Error('rede'), { ok: true }, { ok: false, nao_espera: true }]);
    const p = await T.abrir();
    assert.ok(/Meça o P1<\/b> \(1 de 2\): não coube/.test(T.els.medirBox.innerHTML), T.els.medirBox.innerHTML);
    assert.deepStrictEqual([T.ctx.caixaNoBipe('456'), T.sons], [false, []], 'o bipe do outro produto segue');
    assert.deepStrictEqual([T.ctx.caixaNoBipe('789'), T.sons, T.focos, T.ctx.$('medir-diz').textContent, T.avisos, T.tirou], [true, [false], ['medir-l'], 'Grave a medida e bipe de novo.', [], ['show']], 'o dele espera, e o campo já está pronto');
    /* incompleta: não manda */
    T.digitar('10', '', '3'); await T.ctx.medirGravar(false);
    assert.deepStrictEqual([T.mandou.length, /altura/.test(T.ctx.$('medir-diz').textContent), T.focos.slice(-1)], [0, true, ['medir-a']]);
    T.digitar('10', '10,55', '3'); await T.ctx.medirGravar(false); assert.strictEqual(T.mandou.length, 0);
    /* estranha: pergunta; a rede caiu: diz; confirmada: grava, e vem o próximo */
    T.digitar('10', '10,5', '10'); await T.ctx.medirGravar(false);
    assert.deepStrictEqual([T.mandou[0], T.ctx.$('medir-sim').hidden, T.ctx.$('medir-diz').textContent], [['/g/separar-medir', { sku: 'P1', medida: M('10', '10.5', '10'), confirmo: false }], false, '⚠️ as três iguais']);
    await T.ctx.medirGravar(true); assert.ok(/tente de novo/.test(T.ctx.$('medir-diz').textContent) && p._medir.length === 2);
    await T.ctx.medirGravar(true);
    assert.deepStrictEqual([T.mandou[2][1].confirmo, p._medir.map((x) => x.sku), T.focos.slice(-1), T.ctx.caixaNoBipe('789')], [true, ['P3'], ['scan'], false], 'medido: o bipe dele segue');
    assert.ok(/Meça o P3/.test(T.els.medirBox.innerHTML));
    assert.strictEqual(T.ctx.caixaNoBipe('p3'), true, 'o sem EAN, pelo SKU');
    T.digitar('1', '2', '3'); await T.ctx.medirGravar(false);
    assert.deepStrictEqual([p._medir, T.els.medirBox.innerHTML], [[], ''], 'não esperava mais: o pedido não fica preso'); }
  /* o que está na mão vai pro quadro; a consulta de novo com a mesma lista não apaga o que se digita */
  { const T = tela({ ok: true, caixas: [], medir: [{ sku: 'P1' }, { sku: 'P2' }] }, []); const p = await T.abrir();
    T.ctx.caixaNoBipe('456'); assert.ok(/Meça o P2/.test(T.els.medirBox.innerHTML));
    p._medir.reverse(); T.els.medirBox.innerHTML = 'digitando'; await T.ctx.caixaDoCarrinho(p); assert.strictEqual(T.els.medirBox.innerHTML, 'digitando');
    p.unidades[0].bipado = 1; assert.strictEqual(T.ctx.caixaNoBipe('789'), false, 'o já conferido não pede'); }
  { const T = tela({ ok: true, caixas: [], medir: [{ sku: 'A<B' }] }, []); await T.abrir(); assert.ok(T.els.medirBox.innerHTML.includes('Meça o A&lt;B<'), 'escapado'); }
  /* sem nada a medir, e a consulta que falhou: nada muda */
  for (const resp of [{ ok: true, caixas: [] }, { ok: false }]) { const T = tela(resp, []); const p = await T.abrir(); p._caixasFalhas = 0; assert.deepStrictEqual([T.els.medirBox, T.ctx.caixaNoBipe('789')], [undefined, false]); }
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'separar.html'), 'utf8').includes("(r.medir ? ' · 📏 o checkout vai pedir a medida do ' + r.medir : '')"));

  _fim = true;
  console.log('ok — o "não coube" ensina a medida: o carrinho não confia na do Bling até medir (o maior lugar), o checkout pede a 📏 antes do bipe do produto, e a medida nova vale no carrinho e no quanto cabe; 2+ volumes de fora; o arquivo torto não prende nada');
})().catch((e) => { console.error(e); process.exit(1); });
