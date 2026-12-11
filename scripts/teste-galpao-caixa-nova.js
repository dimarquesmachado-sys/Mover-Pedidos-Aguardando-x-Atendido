'use strict';
/* scripts/teste-galpao-caixa-nova.js — 🔖 A CAIXA NASCE NO 📍 MAPEAMENTO E A ETIQUETA SAI NO NOTEBOOK (10/12/2026 — WMS v149). O dono: "tem
   q dar um jeito de ser nessa tela aí pra cadastrar a nova caixa e já conseguir imprimir"; "do celular, ele dar um comando, q imprima ali
   na zebra conectada ao notebook dele? ou q fique fácil dele achar num clique só … pq ele estará quase sempre na rua contando". Prova,
   com as peças de produção:
   A. lib/galpao-lpn: o gerar com `fila` põe a etiqueta na fila 🖨️ (com o produto, as peças, a medida, a posição e a empresa); sem ela,
      não; a fila em ordem; impressas saem (tirarDaFila — os tortos, a que não estava); apagada, sai; o número que volta entra de novo;
   B. a rota /localizacao-caixa-nova, nas duas empresas do galpão: o código nasce e a caixa é guardada (a contagem pelas caixas, a dona,
      a fila); recusada pelo guardar (o sem código, o kit, a medida, a posição com outra pessoa) → o número volta e sai da fila (o
      próximo sai com ele); a posição que não existe nem gera; a do produto da vizinha vai pra ela; o estoquista cadastra; o admin
      apaga a caixa e ela sai da fila;
   C. as rotas do 🏷️ Endereços: a fila (401 sem sessão) e as impressas;
   D. a tela (enderecos.html, o script de verdade): a lista da fila; "Imprimir todas" manda pra Zebra na ordem, no tamanho escolhido, e
      tira da fila; a Zebra que falha deixa na fila; o "Imprimir sozinho" (lembrado no navegador) imprime o que chega e, depois de uma
      falha, espera antes de tentar de novo. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-caixa-nova-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
const GE = require('../lib/galpao-estoque');
const G = require('../lib/galpao-enderecos');
const LPN = require('../lib/galpao-lpn');
const V = require('../lib/checkout/galpao-vizinha');
const R = require('../lib/checkout/rotas-galpao-local');
const RE = require('../lib/checkout/rotas-enderecos');
const P = require('../lib/galpao-planta');
const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
const ARQ = process.env.GALPAO_LPN_FILE;
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const M1 = { l: 10, a: 39, p: 29.5 };
const folga = async () => { for (let i = 0; i < 30; i++) await new Promise((ok) => setImmediate(ok)); };

(async () => {
  /* ═══ A — a fila no cadastro dos códigos ═══ */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  assert.deepStrictEqual(LPN.fila(), { ok: true, itens: [] }, 'vazia');
  LPN.gerar({ quantas: 3, quem: 'diego' });
  assert.deepStrictEqual(LPN.fila().itens, [], 'o lote de sempre não entra na fila');
  let g = LPN.gerar({ quantas: 1, quem: 'lucas', agora: Date.parse('2026-12-10T22:40:00Z'), fila: { sku: 'PT-E2-PRETO', pecas: 12, medida: M1, endereco: 'D-09-02-02', empresa: 'good' } });
  assert.deepStrictEqual(g.codigos, ['CXM-000004']);
  LPN.gerar({ quantas: 1, quem: 'ana', agora: Date.parse('2026-12-10T22:41:00Z'), fila: { sku: 'LX80', pecas: 6, medida: { l: 20, a: 20, p: 20 }, endereco: 'A-01-01-01', empresa: 'girassol' } });
  assert.deepStrictEqual(LPN.fila().itens, [
    { codigo: 'CXM-000004', numero: 4, em: '2026-12-10T22:40:00.000Z', por: 'lucas', sku: 'PT-E2-PRETO', pecas: 12, medida: M1, endereco: 'D-09-02-02', empresa: 'good' },
    { codigo: 'CXM-000005', numero: 5, em: '2026-12-10T22:41:00.000Z', por: 'ana', sku: 'LX80', pecas: 6, medida: { l: 20, a: 20, p: 20 }, endereco: 'A-01-01-01', empresa: 'girassol' }], 'a fila, a mais velha primeiro, com o que a etiqueta é');
  for (const [o, e] of [[{}, 'quais etiquetas? (os códigos CXM-…)'], [{ codigos: ['X', ''] }, 'quais etiquetas? (os códigos CXM-…)'], [{ codigos: 'CXM-000004' }, 'quais etiquetas? (os códigos CXM-…)']])
    assert.deepStrictEqual(LPN.tirarDaFila(o), { ok: false, erro: e }, JSON.stringify(o));
  assert.deepStrictEqual(LPN.tirarDaFila({ codigos: ['CXM-000001'] }), { ok: true, tiradas: 0 }, 'a que não estava: nada');
  assert.deepStrictEqual([LPN.tirarDaFila({ codigos: ['cxm-000004'] }), LPN.fila().itens.map((x) => x.codigo)], [{ ok: true, tiradas: 1 }, ['CXM-000005']], 'impressa: sai');
  assert.deepStrictEqual([LPN.apagar({ codigo: 'CXM-000005' }).ok, LPN.fila().itens], [true, []], 'apagada: sai da fila');
  g = LPN.gerar({ quantas: 1, quem: 'lucas', fila: { sku: 'P9', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' } });
  assert.deepStrictEqual([g.codigos, LPN.fila().itens.map((x) => [x.codigo, x.sku])], [['CXM-000005'], [['CXM-000005', 'P9']]], 'o número que voltou entra na fila de novo');
  { const bom = fs.readFileSync(ARQ, 'utf8'); fs.writeFileSync(ARQ, '{ quebrado');
    assert.deepStrictEqual([LPN.fila().ok, LPN.tirarDaFila({ codigos: ['CXM-000005'] }).ok, fs.readFileSync(ARQ, 'utf8')], [false, false, '{ quebrado'], 'ilegível: erro, e não apaga');
    fs.writeFileSync(ARQ, bom);
    const tmpTroca = ARQ + '.tmp-' + process.pid; fs.mkdirSync(tmpTroca);
    const r = LPN.tirarDaFila({ codigos: ['CXM-000005'] }); fs.rmdirSync(tmpTroca);
    assert.deepStrictEqual([r, fs.readFileSync(ARQ, 'utf8')], [{ ok: false, erro: 'não consegui gravar o cadastro das caixas master' }, bom], 'não gravou: diz, e a etiqueta continua na fila'); }

  /* ═══ B — a rota /localizacao-caixa-nova, as duas empresas do galpão ═══ */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos, 'x');
  let relogio = Date.parse('2026-12-10T22:00:00Z');
  const json = (res, st, corpo) => { res.st = st; res.corpo = corpo; };
  const kits = new Set(['KIT1']);
  const empresa = (id) => {
    const dir = path.join(tmp, id);
    const h = R.criar({
      prefixo: '/' + id, json, readBody: async (req) => req.corpo,
      validarSessao: (c) => { const m = /u=([a-z]+)/.exec(c || ''); return m ? { nome: m[1] } : null; },
      marca: Object.assign({}, marca, { NOME: id.toUpperCase(), PREFIXO: '/' + id }), readJson, CACHE_DIR: dir, MANIFEST_FILE: path.join(dir, 'man.json'), CONFERIDOS_FILE: path.join(dir, 'conf.json'),
      ehKitNoBling: async (sku) => (kits.has(String(sku).toUpperCase()) ? { kit: true, componentes: [{ sku: 'C1' }, { sku: 'C2' }] } : { kit: false, sabido: true }),
      salvarLocalizacao: async (sku, loc) => ({ ok: true, sku, localizacao: loc }),
      blingGet: async () => ({ ok: false, status: 404 }), blingEsperaMs: 300, refEsperaMs: 300,
      agora: () => (relogio += 1000), empresaId: id, empresaNome: id.toUpperCase(), vizinha: () => V.de(id),
      ehDefeito: () => false, erroDaPlanta: () => null, posicaoNaPlanta: () => ({ existe: true }),
      souAdmin: (n) => n === 'chefe',
    });
    const pedir = async (method, rota, corpo, quem) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(c) { this.html = c; } };
      await h({ headers: quem === '' ? {} : { cookie: 'u=' + (quem || 'lucas') }, corpo }, res, new URL('http://x/' + id + rota), method);
      return res;
    };
    return { h, pedir, est: GE.criar({ arquivo: path.join(dir, 'galpao-estoque.json') }), dir };
  };
  V._limpar();
  const gira = empresa('girassol'), good = empresa('good');
  V.registrar('girassol', 'local', { atender: gira.h.atender }); V.registrar('good', 'local', { atender: good.h.atender });
  const nova = (emp, corpo, quem) => emp.pedir('POST', '/localizacao-caixa-nova', corpo, quem);
  const item = (emp, end, sku) => (emp.est.doEndereco(end).itens || []).find((x) => x.sku === sku) || null;
  const ultimo = () => LPN.listar().ultimo;

  /* o estoquista cadastra: o código nasce, a caixa entra na posição (a contagem pelas caixas), a etiqueta vai pra fila */
  let r = await nova(gira, { codigo: 'a-01-01-01', conteudo: { sku: 'G1', pecas: '12', medida: { l: '10', a: 39, p: '29,5' } }, produto: { nome: 'Luminária', ean: '789' } });
  assert.deepStrictEqual([r.st, r.corpo.nova, r.corpo.item.qtd, r.corpo.item.lpn, r.corpo.caixa.endereco, r.corpo.caixa.pecas, r.corpo.caixa.medida, r.corpo.lancamento.cxm], [200, 'CXM-000001', 12, ['CXM-000001'], 'A-01-01-01', 12, M1, 'CXM-000001'], JSON.stringify(r.corpo));
  assert.deepStrictEqual([LPN.buscar('CXM-000001').caixa.dono, LPN.fila().itens.map((x) => [x.codigo, x.sku, x.pecas, x.medida, x.endereco, x.empresa, x.por])],
    ['girassol', [['CXM-000001', 'G1', 12, M1, 'A-01-01-01', 'girassol', 'lucas']]], 'da Girassol, e na fila');
  /* recusada pelo guardar: o número volta, e sai da fila */
  gira.est.definir({ endereco: 'A-01-01-02', sku: 'G2', qtd: 360, master: true, por_caixa: 12, medida: { l: 46.5, a: 39, p: 29.5 }, quem: 'ana', agora: relogio += 1000 });
  for (const [corpo, st, re, nome] of [
    [{ codigo: 'A-01-01-02', conteudo: { sku: 'G2', pecas: 12, medida: M1 } }, 400, /sem código/, 'a posição com o produto SEM código'],
    [{ codigo: 'A-01-01-02', conteudo: { sku: 'G2', pecas: 12, medida: M1 }, substituir: true }, 400, /sem código/, 'nem pedindo substituir (o Mapeamento não tira as sem código)'],
    [{ codigo: 'A-01-02-01', conteudo: { sku: 'KIT1', pecas: 12, medida: M1 } }, 400, /^KIT1 é kit/, 'o kit'],
    [{ codigo: 'A-01-02-01', conteudo: { sku: 'G3', pecas: 12 } }, 400, /^falta a medida da caixa/, 'sem a medida'],
    [{ codigo: 'A-01-02-01', conteudo: { sku: 'G3', pecas: 1, medida: M1 } }, 400, /^peças na caixa inválida/, 'caixa de 1'],
  ]) {
    const antes = ultimo();
    r = await nova(gira, corpo);
    assert.ok(r.st === st && re.test(r.corpo.erro), nome + ' → ' + r.st + ' ' + JSON.stringify(r.corpo));
    assert.deepStrictEqual([ultimo(), LPN.fila().itens.length, item(gira, 'A-01-01-02', 'G2').qtd], [antes, 1, 360], nome + ': o número voltou, a fila e a contagem não mudaram');
  }
  assert.strictEqual(!!(await nova(gira, { codigo: 'A-01-01-02', conteudo: { sku: 'G2', pecas: 12, medida: M1 } })).corpo.sem_codigo, true, 'o sem código vem dito (a tela pede outra posição)');
  /* a posição que não existe: nem gera */
  r = await nova(gira, { codigo: 'Q-99-99-99', conteudo: { sku: 'G3', pecas: 12, medida: M1 } });
  assert.deepStrictEqual([r.st, ultimo()], [400, 1], 'posição que não existe: ' + JSON.stringify(r.corpo));
  /* a posição com outra pessoa: 409, o número volta; confirmando, vai — e sai com o mesmo número */
  assert.strictEqual((await gira.pedir('POST', '/localizacao-presenca', { codigo: 'A-01-02-01' }, 'adriano')).st, 200);
  r = await nova(gira, { codigo: 'A-01-02-01', conteudo: { sku: 'G3', pecas: 6, medida: M1 } });
  assert.deepStrictEqual([r.st, r.corpo.ocupada.map((x) => x.codigo + ':' + x.quem), ultimo()], [409, ['A-01-02-01:adriano'], 1]);
  r = await nova(gira, { codigo: 'A-01-02-01', conteudo: { sku: 'G3', pecas: 6, medida: M1 }, tirar: [{ codigo: 'A-01-02-01', quem: 'adriano', empresa: 'girassol' }] });
  assert.deepStrictEqual([r.st, r.corpo.nova, item(gira, 'A-01-02-01', 'G3').qtd], [200, 'CXM-000002', 6], JSON.stringify(r.corpo));
  /* o acima do Bling vai junto */
  r = await nova(gira, { codigo: 'A-01-02-02', conteudo: { sku: 'G4', pecas: 10, medida: M1 }, acima: { bling: 4, total: 10 } });
  assert.deepStrictEqual([r.st, r.corpo.item.acima && [r.corpo.item.acima.bling, r.corpo.item.acima.total]], [200, [4, 10]]);
  /* o produto da vizinha: vai pra ela (a caixa é da GOOD, a fila diz) */
  { const antesG = fs.existsSync(path.join(gira.dir, 'galpao-estoque.json')) ? fs.readFileSync(path.join(gira.dir, 'galpao-estoque.json'), 'utf8') : null;
    r = await nova(gira, { codigo: 'A-01-01-01', conteudo: { sku: 'D1', pecas: 8, medida: M1 }, empresa: 'good' });
    assert.deepStrictEqual([r.st, r.corpo.nova, r.corpo.empresa, item(good, 'A-01-01-01', 'D1').lpn, LPN.buscar(r.corpo.nova).caixa.dono, LPN.fila().itens.slice(-1)[0].empresa], [200, 'CXM-000004', 'good', ['CXM-000004'], 'good', 'good'], JSON.stringify(r.corpo));
    assert.strictEqual(fs.readFileSync(path.join(gira.dir, 'galpao-estoque.json'), 'utf8'), antesG, 'nada na contagem da Girassol'); }
  /* sem sessão: nada */
  { const antes = ultimo(); r = await nova(gira, { codigo: 'A-01-02-02', conteudo: { sku: 'G5', pecas: 4, medida: M1 } }, '');
    assert.deepStrictEqual([r.st, ultimo()], [401, antes]); }
  /* o admin apaga a caixa que ainda esperava a etiqueta: sai da fila */
  assert.ok(LPN.fila().itens.some((x) => x.codigo === 'CXM-000002'));
  r = await gira.pedir('POST', '/localizacao-caixa-apagar', { c: 'CXM-000002', de: 'A-01-02-01' }, 'chefe');
  assert.deepStrictEqual([r.st, LPN.fila().itens.some((x) => x.codigo === 'CXM-000002')], [200, false], 'apagada: sai da fila');

  /* ═══ C — as rotas do 🏷️ Endereços ═══ */
  { const criar = R2 => RE.criar(Object.assign({ prefixo: '/girassol-backup-offline', marca, readBody: async (req) => { if (req.corpo === 'torto') throw new Error('json'); return req.corpo; },
      validarSessao: (c) => (c ? { nome: c } : null), json: (res, st, o) => { res.st = st; res.o = JSON.parse(JSON.stringify(o)); }, agora: () => Date.parse('2026-12-10T22:00:00Z') }, R2));
    const h = criar({});
    const chama = async (method, caminho, cookie, corpo) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie }, corpo }, res, new URL('http://x/girassol-backup-offline' + caminho), method); return res; };
    let x = await chama('GET', '/enderecos-lpn-fila', null);
    assert.strictEqual(x.st, 401, 'sem sessão');
    x = await chama('GET', '/enderecos-lpn-fila', 'joao');
    assert.deepStrictEqual([x.st, x.o.itens.map((i) => i.codigo)], [200, LPN.fila().itens.map((i) => i.codigo)], 'a fila, pra quem está logado');
    x = await chama('POST', '/enderecos-lpn-impressas', null, { codigos: ['CXM-000001'] });
    assert.strictEqual(x.st, 401);
    x = await chama('POST', '/enderecos-lpn-impressas', 'joao', 'torto');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'corpo inválido']);
    x = await chama('POST', '/enderecos-lpn-impressas', 'joao', { codigos: [] });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'quais etiquetas? (os códigos CXM-…)']);
    x = await chama('POST', '/enderecos-lpn-impressas', 'joao', { codigos: ['CXM-000001'] });
    assert.deepStrictEqual([x.st, x.o, LPN.fila().itens.some((i) => i.codigo === 'CXM-000001')], [200, { ok: true, tiradas: 1 }, false], 'impressa: sai');
    const bom = fs.readFileSync(ARQ, 'utf8'); fs.writeFileSync(ARQ, '{ quebrado');
    x = await chama('GET', '/enderecos-lpn-fila', 'joao'); const y = await chama('POST', '/enderecos-lpn-impressas', 'joao', { codigos: ['CXM-000003'] });
    assert.deepStrictEqual([x.st, y.st, fs.readFileSync(ARQ, 'utf8')], [500, 500, '{ quebrado'], 'ilegível: 500');
    fs.writeFileSync(ARQ, bom); }

  /* ═══ D — a tela (o script de verdade, DOM de mentira) ═══ */
  const tela = require('../lib/checkout/painel/enderecos');
  const E = require('../lib/checkout/painel/etiqueta-endereco');
  class El {
    constructor(id) { this.id = id; this.textContent = ''; this._html = ''; this.filhos = []; this.className = ''; this.value = ''; this.disabled = false; this.checked = false; this.hidden = false;
      this.attrs = {}; this.ouvintes = {}; this.dataset = {}; this.style = {}; this.firstChild = { nodeValue: '' }; }
    set innerHTML(v) { this._html = String(v); this.filhos = []; }
    get innerHTML() { return this._html; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener(t, fn) { this.ouvintes[t] = fn; }
    appendChild(c) { this.filhos.push(c); return c; }
    scrollIntoView() {}
    getContext() { return this.ctx || (this.ctx = {}); }
    click() {}
    remove() {}
  }
  function montar(o) {
    const opc = o || {}, els = {}, pedidos = [], impressos = [], destinos = [];
    const html = tela.renderizar(marca, { admin: false });
    const el = (id) => els[id] || (els[id] = new El(id));
    for (const [id, v] of [['mTam', '10x15'], ['fTam', '10x15'], ['fUmTam', '10x15'], ['fTipo', 'palete'], ['fLado', 'todos'], ['fCarTam', '10x15'], ['fCxmTam', opc.tam || '10x15']]) el(id).value = v;
    const resposta = (status, obj) => ({ status, ok: status >= 200 && status < 300, json: async () => obj, text: async () => '' });
    const rotas = Object.assign({
      '/enderecos-planta': () => [200, { ok: true, ruas: P.ruas(), totais: P.totais() }],
      '/enderecos-lista': () => [200, { ok: true, enderecos: [] }],
      '/enderecos-carrinhos': () => [200, { ok: true, carrinhos: [] }],
      '/enderecos-lpn': () => [200, LPN.listar()],
      '/enderecos-lpn-fila': () => [200, LPN.fila()],
      '/enderecos-lpn-impressas': (p) => { const r = LPN.tirarDaFila(p.corpo); return [r.ok ? 200 : 400, r]; },
    }, opc.rotas);
    const fetch = async (url, op) => {
      const caminho = String(url).replace(/^\/[a-z-]+/, '').replace(/\?.*/, '');
      const pedido = { caminho, corpo: op && op.body ? JSON.parse(op.body) : null };
      pedidos.push(pedido);
      const r = (rotas[caminho] || (() => [404, { ok: false, erro: 'sem rota ' + caminho }]))(pedido);
      return resposta(r[0], r[1]);
    };
    const Ef = Object.assign({}, E, {
      TAMANHOS: { '10x15': { W: 4, H: 4 }, '10x5': { W: 4, H: 4 }, placa: { W: 4, H: 4 }, '4x2.5': { W: 4, H: 4 } },
      desenharLpn: (ctx, it, tam) => { ctx.rotulo = 'lpn:' + tam + ':' + it.codigo; }, zplDoCanvas: (ctx) => '^XA' + ctx.rotulo + '^XZ',
    });
    const qz = {
      api: { setPromiseType() {}, setSha256Type() {} }, security: { setCertificatePromise() {}, setSignatureAlgorithm() {}, setSignaturePromise() {} },
      websocket: { isActive: () => true, connect: async () => {} }, printers: { find: async () => ['Zebra ZD220', 'Pequena'] }, configs: { create: (p) => ({ p }) },
      print: async (cfg, d) => { const f = opc.falhaQZ && opc.falhaQZ(); if (f === 'trava') return new Promise(() => {}); if (f) throw new Error('a impressora não respondeu'); impressos.push(d[0].data); destinos.push(cfg.p); },
    };
    const guardado = Object.assign({ gbkp_printer: 'Zebra ZD220', gbkp_printer_etq: 'Pequena' }, opc.guardado);
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    const document = { getElementById: (id) => (ids.has(id) ? el(id) : null), createElement: (t) => new El(t), querySelector: () => null, querySelectorAll: () => [], body: new El('body') };
    const caixa = { document, fetch, EtiquetaEndereco: Ef, qz, console, innerWidth: 1280,
      localStorage: opc.semArmazenamento ? { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } } : { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } },
      addEventListener() {}, prompt: () => null, alert() {}, Blob: global.Blob, Response: global.Response, CompressionStream: global.CompressionStream,
      URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} }, Date: opc.Date || Date, relogios: [],
      setTimeout: (f, ms) => { if (!ms) setImmediate(f); else caixa.relogios.push({ f, ms }); return 0; } };
    caixa.window = caixa;
    vm.createContext(caixa);
    const blocos = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    vm.runInContext(blocos.find((b) => b.includes('raiz.MapaGalpao = api')), caixa);
    vm.runInContext(blocos.find((b) => b.includes('raiz.PdfEtiquetas = api')), caixa);
    vm.runInContext(blocos.find((b) => b.includes("const MOD = '")), caixa);
    const saiu = () => impressos.flatMap((z, i) => z.split('\n').map((x) => [destinos[i], x.replace(/^\^XA|\^XZ$/g, '')]));
    return { caixa, el, pedidos, saiu, html, guardado };
  }
  const linhasFila = (t) => [...t.el('cxmFila').innerHTML.matchAll(/<span><b>([^<]*)<\/b>((?:(?!<\/span><small)[\s\S])*)<\/span><small class="car-info">([^<]*)</g)].map((m) => m[1] + m[2].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ') + ' | ' + m[3]);
  /* a fila com três etiquetas */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  LPN.gerar({ quantas: 1, quem: 'lucas', agora: Date.parse('2026-12-10T22:40:00Z'), fila: { sku: 'PT-E2-PRETO', pecas: 12, medida: M1, endereco: 'D-09-02-02', empresa: 'good' } });
  LPN.gerar({ quantas: 1, quem: 'ana', agora: Date.parse('2026-12-10T22:41:00Z'), fila: { sku: 'LX80', pecas: 6, medida: { l: 20, a: 20, p: 20 }, endereco: 'A-01-01-01', empresa: 'girassol' } });
  { const t = montar(); await folga();
    assert.ok(t.html.includes('<h3>🖨️ A imprimir <span id="cxmFilaN"></span></h3>') && t.html.includes('id="fFilaAuto" onchange="filaAutoMudou()"> Imprimir sozinho as que chegarem (com esta aba aberta)'), 'a fila na aba 📦 Caixas master');
    const l = linhasFila(t);
    assert.deepStrictEqual([t.el('cxmFilaN').textContent, l.length, l[0].startsWith('🔖 CXM-000001 · PT-E2-PRETO · 12 peças · 10 × 39 × 29,5 cm | 📍 D-09-02-02 · por lucas · '), l[1].startsWith('🔖 CXM-000002 · LX80 · 6 peças · 20 × 20 × 20 cm | 📍 A-01-01-01 · por ana'), t.el('btFilaImp').disabled],
      ['(2)', 2, true, true, false], 'a lista: o código, o produto, as peças, a medida, a posição e quem: ' + JSON.stringify(l));
    t.el('fCxmTam').value = '4x2.5';
    const bt = t.el('btFilaImp'); await t.caixa.filaImprimir(bt); await folga();
    assert.deepStrictEqual([t.saiu(), t.pedidos.filter((p) => p.caminho === '/enderecos-lpn-impressas').map((p) => p.corpo), LPN.fila().itens, t.el('msgFila').textContent, t.el('cxmFilaN').textContent, bt.disabled],
      [[['Pequena', 'lpn:4x2.5:CXM-000001'], ['Pequena', 'lpn:4x2.5:CXM-000002']], [{ codigos: ['CXM-000001', 'CXM-000002'] }], [], '✅ 2 enviada(s) pra Zebra: CXM-000001, CXM-000002', '', true],
      'imprimir todas: na ordem, no tamanho escolhido (a 4×2,5 na pequena), e saem da fila');
    assert.ok(t.el('cxmFila').innerHTML.includes('Nenhuma etiqueta esperando'), 'a fila vazia diz'); }
  /* a Zebra que falha: ficam na fila */
  LPN.gerar({ quantas: 1, quem: 'lucas', fila: { sku: 'P9', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' } });
  { const t = montar({ falhaQZ: () => true }); await folga();
    await t.caixa.filaImprimir(t.el('btFilaImp')); await folga();
    assert.deepStrictEqual([LPN.fila().itens.map((x) => x.codigo), t.el('msgFila').textContent, t.pedidos.some((p) => p.caminho === '/enderecos-lpn-impressas'), t.el('btFilaImp').disabled],
      [['CXM-000003'], '⚠️ não imprimiu: a impressora não respondeu — elas continuam na fila', false, false], 'falhou: continuam na fila'); }
  /* o "Imprimir sozinho": lembrado no navegador; a aba confere a fila a cada 15 s e imprime o que chegou; depois de uma falha, espera 1 minuto */
  { let falha = true, agora = Date.parse('2026-12-10T23:00:00Z'), tentou = 0;
    class D extends Date { constructor(...a) { if (a.length) super(...a); else super(agora); } static now() { return agora; } }
    const t = montar({ guardado: { cxm_fila_auto: '1' }, falhaQZ: () => (++tentou > 5 ? 'trava' : falha), Date: D }); await folga();   /* (mandando sem parar, a 6ª trava: o teste diz quantas foram) */
    assert.deepStrictEqual([t.el('fFilaAuto').checked, t.el('msgFila').textContent, LPN.fila().itens.length, tentou], [true, '⚠️ não imprimiu: a impressora não respondeu — elas continuam na fila', 1, 1], 'ligado (lembrado): já tentou ao abrir, UMA vez, e a falha diz');
    const vigia = t.caixa.relogios.find((x) => x.ms === 15000);
    assert.ok(vigia, 'a aba confere a fila a cada 15 s');
    falha = false; agora += 30000; t.caixa.relogios.length = 0; await vigia.f(); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.length], [0, 1], 'menos de 1 minuto depois da falha: não tenta de novo');
    agora += 31000; const v2 = t.caixa.relogios.find((x) => x.ms === 15000); t.caixa.relogios.length = 0; await v2.f(); await folga();
    assert.deepStrictEqual([t.saiu(), LPN.fila().itens], [[['Zebra ZD220', 'lpn:10x15:CXM-000003']], []], 'passou 1 minuto: imprimiu e saiu da fila');
    LPN.gerar({ quantas: 1, quem: 'lucas', fila: { sku: 'P7', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' } });
    const v3 = t.caixa.relogios.find((x) => x.ms === 15000); t.caixa.relogios.length = 0; await v3.f(); await folga();
    assert.deepStrictEqual([t.saiu().map((s) => s[1]), LPN.fila().itens], [['lpn:10x15:CXM-000003', 'lpn:10x15:CXM-000004'], []], 'a que chegou do celular sai sozinha');
    t.el('fFilaAuto').checked = false; t.caixa.filaAutoMudou();
    assert.strictEqual(t.guardado.cxm_fila_auto, '', 'desligar fica lembrado');
    LPN.gerar({ quantas: 1, quem: 'lucas', fila: { sku: 'P6', pecas: 4, medida: M1, endereco: 'B-01-01-01', empresa: 'good' } });
    const v4 = t.caixa.relogios.find((x) => x.ms === 15000); await v4.f(); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.length, t.el('cxmFilaN').textContent], [2, 1, '(1)'], 'desligado: só mostra'); }
  { const t = montar({ semArmazenamento: true }); await folga();
    assert.strictEqual(t.el('fFilaAuto').checked, false, 'sem o armazenamento do navegador: desligado, e a tela abre');
    t.el('fFilaAuto').checked = true; t.caixa.filaAutoMudou(); await folga();
    assert.deepStrictEqual([t.saiu().length, LPN.fila().itens.length], [1, 0], 'ligar sem o armazenamento: vale agora (imprime o que esperava)'); }

  _fim = true;
  console.log('ok — 🔖 a caixa nasce no 📍 Mapeamento (v149): o código e a fila 🖨️; recusada, o número volta; as duas empresas; a fila no notebook: imprimir todas, a falha, o imprimir sozinho');
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
