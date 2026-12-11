'use strict';
/* 08/12 — OS CARRINHOS DE PICKING (passo 7a do WMS — docs/NORTE-WMS.md). O dono (06/12): "vou arrumar um carrinho de
   picking, colocar caixas, etiqueto cada caixa com um código, e vc poderá atribuir cada pedido e seus produtos a uma caixa".
   Prova, com as peças de produção:
     A  o código da caixa (CAR-1-07): lê o bipado com e sem zero, recusa o torto e o que não começa com CAR- (pode ser SKU);
        o cadastro: cria, muda (guarda quem criou e quem mudou), lista em ordem com o código de cada caixa, tira; os limites
        (carrinho 1–9, caixas 1–60); a caixa bipada existe ou não (carrinho não cadastrado, caixa além das que ele tem);
        arquivo ilegível NÃO vira vazio (recusa e não apaga); não conseguiu gravar → diz, e o cadastro fica como estava
     B  a etiqueta da caixa (o desenho de produção num canvas de mentira que pinta retângulos) → ZPL → imagem → o zxing lê o
        CAR- nos três tamanhos (a 10×15 girada pro rolo); na 4×2,5 as barras ficam na área útil (x 20…304); o número da
        caixa, o carrinho e o código escrito, todos dentro da etiqueta
     C  as rotas, nas três empresas: sem sessão = 401; ver, quem está logado; cadastrar e tirar, SÓ o admin (403 pro
        estoquista e quando falta a peça souAdmin); 400 no número torto; 404 no tirar do que não existe; 500 no arquivo
        ilegível; o quadro de cadastrar só vem na página do admin
     D  a tela (o script de verdade, DOM de mentira): a lista dos carrinhos, a prévia (12 no máximo), o imprimir manda uma
        etiqueta por caixa na ordem e trava o botão enquanto imprime; o cadastrar manda o que foi digitado e atualiza a lista;
        o tirar pede o segundo toque; o erro do servidor aparece
     (09/12, o 1º passo das ONDAS) a medida de cada lugar (cm, a vírgula vale; uma casa decimal; os limites), as ruas em que o
        carrinho entra (as da planta; todas = nenhuma lista), o de volumosos; quem não manda mantém; o cadastro de antes sai sem
        medida, em todas as ruas; na tela: a linha de cada carrinho diz isso, o escolhido vem como está, o aplicar a todos, a
        medida pela metade não vai, o erro do servidor aparece */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-car-'));
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const CAR = require('../lib/galpao-carrinhos');
const E = require('../lib/checkout/painel/etiqueta-endereco');
const P = require('../lib/galpao-planta');
const tela = require('../lib/checkout/painel/enderecos');
const R = require('../lib/checkout/rotas-enderecos');
const ARQ = process.env.GALPAO_CARRINHOS_FILE;
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* zxing, carregado como o repo carrega (lib/checkout/decodificar-zpl-shopee) */
function leitor() {
  const { prepareZXingModule, readBarcodes } = require('zxing-wasm/reader');
  const base = path.dirname(require.resolve('zxing-wasm/reader'));
  const wasm = [path.join(base, 'zxing_reader.wasm'), path.join(base, '..', '..', 'reader', 'zxing_reader.wasm'), path.join(base, '..', 'reader', 'zxing_reader.wasm')].find((c) => fs.existsSync(c));
  const wb = fs.readFileSync(wasm);
  prepareZXingModule({ overrides: { wasmBinary: wb.buffer.slice(wb.byteOffset, wb.byteOffset + wb.byteLength) }, fireImmediately: true });
  return async (bits, W, H) => {
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) { const v = bits[i] ? 0 : 255; rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v; rgba[i * 4 + 3] = 255; }
    const r = await readBarcodes({ data: rgba, width: W, height: H, colorSpace: 'srgb' }, { formats: ['Code128'], tryHarder: true, tryRotate: true, maxNumberOfSymbols: 16 });
    return r.map((x) => x.text).sort();
  };
}
/* o ^GFA de volta em pontos (o mesmo decodificador independente do teste dos endereços, pelo manual do ZPL II) */
function decodificarGFA(zpl) {
  const m = /\^PW(\d+)\^LL(\d+).*\^GFA,(\d+),(\d+),(\d+),([^^]*)\^FS/.exec(zpl);
  assert.ok(m, 'ZPL sem ^PW/^LL/^GFA: ' + zpl.slice(0, 80));
  const W = Number(m[1]), H = Number(m[2]), porLinha = Number(m[5]), dados = m[6], hexLinha = porLinha * 2, linhas = [];
  let atual = '', cont = 0;
  const fecha = () => { assert.strictEqual(atual.length, hexLinha); linhas.push(atual); atual = ''; };
  for (const c of dados) {
    if (c >= 'G' && c <= 'Y') { cont += c.charCodeAt(0) - 70; continue; }
    if (c >= 'g' && c <= 'z') { cont += (c.charCodeAt(0) - 102) * 20; continue; }
    if (c === ',') { atual += '0'.repeat(hexLinha - atual.length); fecha(); continue; }
    if (c === '!') { atual += 'F'.repeat(hexLinha - atual.length); fecha(); continue; }
    if (c === ':') { linhas.push(linhas[linhas.length - 1]); continue; }
    atual += c.repeat(cont || 1); cont = 0;
    if (atual.length === hexLinha) fecha();
  }
  assert.strictEqual(linhas.length, H, 'número de linhas');
  const bits = new Uint8Array(W * H);
  linhas.forEach((l, y) => { for (let x = 0; x < W; x++) bits[y * W + x] = (parseInt(l[x >> 2], 16) >> (3 - (x & 3))) & 1; });
  return { W, H, bits };
}
/* canvas de mentira: pinta os retângulos (as barras, o bloco do número) e anota cada texto com a caixa que ele ocupa */
function canvasFalso(W, H) {
  const px = new Uint8Array(W * H).fill(255), textos = [];
  let fonte = 10;
  const c = {
    fillStyle: '#000', textAlign: 'left', textBaseline: 'alphabetic', textos,
    set font(f) { const m = /(\d+)px/.exec(f); fonte = m ? Number(m[1]) : 10; }, get font() { return fonte + 'px x'; },
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {},
    measureText(t) { return { width: String(t).length * fonte * 0.62 }; },
    fillText(t, x, y) { const w = this.measureText(t).width, x0 = this.textAlign === 'center' ? x - w / 2 : (this.textAlign === 'right' ? x - w : x);
      textos.push({ t: String(t), x0: Math.round(x0), x1: Math.round(x0 + w), y: Math.round(y), px: fonte, cor: this.fillStyle }); },
    fillRect(x, y, w, h) {
      const v = /^#(fff|ffffff)$/i.test(this.fillStyle) ? 255 : 0;
      for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(H, Math.floor(y + h)); yy++)
        for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(W, Math.floor(x + w)); xx++) px[yy * W + xx] = v;
    },
    getImageData(x, y, w, h) { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = px[i]; d[i * 4 + 3] = 255; } return { data: d }; },
    px,
  };
  return c;
}

/* ── o DOM de mentira da tela (como o da 🚀 1ª impressão) ── */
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
  focus() { this.focado = true; }
}
const MARCA = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
function montar(o) {
  const opc = o || {}, els = {}, pedidos = [], impressos = [], destinos = [];
  const html = tela.renderizar(MARCA, { admin: !!opc.admin });
  const el = (id) => els[id] || (els[id] = new El(id));
  for (const [id, v] of [['mTam', '10x15'], ['fTam', '10x15'], ['fUmTam', '10x15'], ['fTipo', 'palete'], ['fLado', 'todos'], ['fCarTam', '10x15']]) el(id).value = v;   /* (09/12: a etiqueta da caixa nasce na 10×15, como na página) */
  if (opc.admin) for (const [id, v] of [['cNum', '1'], ['cCaixas', ''], ['cNome', '']]) el(id).value = v;
  const resposta = (status, obj) => ({ status, ok: status >= 200 && status < 300, json: async () => obj, text: async () => '' });
  const rotas = Object.assign({
    '/enderecos-planta': () => [200, { ok: true, ruas: P.ruas(), totais: P.totais() }],
    '/enderecos-lista': () => [200, { ok: true, enderecos: [] }],
    '/qz-cert': () => [200, ''],
    '/enderecos-carrinhos': () => [200, CAR.listar()],
    '/enderecos-carrinhos-salvar': (p) => { const r = CAR.salvar(Object.assign({}, p.corpo, { quem: 'diego' })); return [r.ok ? 200 : 400, r]; },
    '/enderecos-carrinhos-tirar': (p) => { const r = CAR.tirar(p.corpo); return [r.ok ? 200 : r.st || 400, r]; },
  }, opc.rotas);
  const fetch = async (url, op) => {
    const caminho = String(url).replace(/^\/[a-z-]+/, '').replace(/\?.*/, '');
    const pedido = { caminho, corpo: op && op.body ? JSON.parse(op.body) : null };
    pedidos.push(pedido);
    if (opc.segurar && opc.segurar(pedido)) await new Promise((r) => { pedido.soltar = r; });
    const r = (rotas[caminho] || (() => [404, { ok: false, erro: 'sem rota ' + caminho }]))(pedido);
    return resposta(r[0], r[1]);
  };
  /* o desenho deixa no "canvas" qual etiqueta foi; o ZPL carrega isso — dá pra ler, na impressão, o que saiu e em que ordem */
  const Ef = Object.assign({}, E, {
    TAMANHOS: { '10x15': { W: 4, H: 4 }, '10x5': { W: 4, H: 4 }, placa: { W: 4, H: 4 }, '4x2.5': { W: 4, H: 4 } },
    desenhar: (ctx, it, tam) => { ctx.rotulo = 'endereco:' + tam + ':' + it.codigo; }, desenharPlaca: (ctx, it) => { ctx.rotulo = 'placa:' + it.codigo; },
    desenharCaixa: (ctx, it, tam) => { ctx.rotulo = 'caixa:' + tam + ':' + it.codigo + '/' + it.carrinho + '/' + it.caixa; },
    zplDoCanvas: (ctx) => '^XA' + ctx.rotulo + '^XZ',
  });
  const qz = {
    api: { setPromiseType() {}, setSha256Type() {} }, security: { setCertificatePromise() {}, setSignatureAlgorithm() {}, setSignaturePromise() {} },
    websocket: { isActive: () => true, connect: async () => {} }, printers: { find: async () => ['Zebra ZD220', 'Pequena'] },
    configs: { create: (p) => ({ p }) },
    print: async (cfg, d) => { if (opc.falhaQZ) throw new Error('a impressora não respondeu'); impressos.push(d[0].data); destinos.push(cfg.p); },
  };
  const guardado = Object.assign({}, opc.guardado);
  /* só existe o que a página trouxe (o quadro de cadastrar não vem na do estoquista): o resto, null, como no navegador */
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const document = { getElementById: (id) => (ids.has(id) ? el(id) : null), createElement: (t) => new El(t), querySelector: (s) => (s === '#cartaEditar' && opc.admin ? el('cartaEditar') : null), querySelectorAll: () => [], body: new El('body') };
  const caixa = { document, fetch, EtiquetaEndereco: Ef, qz, console, innerWidth: 1280,
    localStorage: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } }, addEventListener() {},
    prompt: () => null, alert() {}, Blob: global.Blob, Response: global.Response, CompressionStream: global.CompressionStream,
    URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} }, Date: opc.Date || Date,
    setTimeout: (f, ms) => { if (!ms) setImmediate(f); return 0; } };
  caixa.window = caixa;
  vm.createContext(caixa);
  const blocos = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  vm.runInContext(blocos.find((b) => b.includes('raiz.MapaGalpao = api')), caixa);
  vm.runInContext(blocos.find((b) => b.includes('raiz.PdfEtiquetas = api')), caixa);
  vm.runInContext(blocos.find((b) => b.includes("const MOD = '")), caixa);
  /* as etiquetas que saíram, uma por uma, com a impressora */
  const saiu = () => impressos.flatMap((z, i) => z.split('\n').map((x) => [destinos[i], x.replace(/^\^XA|\^XZ$/g, '')]));
  const legendas = () => el('previaCar').filhos.map((f) => f.filhos[1].textContent);
  return { caixa, el, pedidos, saiu, legendas, html, guardado };
}
const folga = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
/* as linhas da lista de carrinhos, como o estoquista lê: "🛒 Carrinho 1 · azul · 12 caixas" */
const linhas = (t) => [...t.el('carLista').innerHTML.matchAll(/<span><b>([^<]*)<\/b>([^<]*)<\/span>/g)].map((m) => m[1] + m[2].replace(/&nbsp;/g, ' '));

(async () => {
  /* ═══ A ═══ o código */
  assert.deepStrictEqual(CAR.ler('CAR-1-07'), { carrinho: 1, caixa: 7, codigo: 'CAR-1-07' });
  assert.deepStrictEqual(CAR.ler(' car-1-7 '), { carrinho: 1, caixa: 7, codigo: 'CAR-1-07' }, 'quem digita sem o zero, em minúscula');
  assert.deepStrictEqual(CAR.ler('CAR-9-60'), { carrinho: 9, caixa: 60, codigo: 'CAR-9-60' }, 'o maior');
  for (const x of ['CAR-0-01', 'CAR-1-00', 'CAR-1-61', 'CAR-10-01', 'CAR-1-123', '1-07', 'CAR1-07', 'CAR-1', 'CAR--07', 'CAR-A-07', 'XCAR-1-07', 'CAR-1-07X', 'LOC-A-03-02-01', 'A-03-02-01', '7891234567895', '', null, undefined])
    assert.strictEqual(CAR.ler(x), null, 'devia recusar ' + JSON.stringify(x));
  assert.deepStrictEqual([CAR.codigo(1, 7), CAR.codigo(9, 60), CAR.PREFIXO, CAR.MAX_CARRINHOS, CAR.MAX_CAIXAS], ['CAR-1-07', 'CAR-9-60', 'CAR-', 9, 60]);

  /* o cadastro: vazio no começo (sem arquivo = nenhum carrinho, não erro) */
  assert.deepStrictEqual(CAR.listar(), { ok: true, carrinhos: [] });
  assert.deepStrictEqual(CAR.buscar('CAR-1-07'), { ok: true, caixa: null, erro: 'o carrinho 1 não está cadastrado' });
  assert.deepStrictEqual(CAR.buscar('torto'), { ok: false, erro: 'caixa inválida (ex.: CAR-1-07)' });
  const T0 = Date.parse('2026-12-08T10:00:00Z'), T1 = Date.parse('2026-12-08T11:00:00Z');
  let r = CAR.salvar({ numero: 2, caixas: 3, nome: '  carrinho azul  ', quem: 'diego', agora: T0 });
  assert.deepStrictEqual(r, { ok: true, novo: true, carrinho: { numero: 2, criado_em: '2026-12-08T10:00:00.000Z', criado_por: 'diego', caixas: 3, nome: 'carrinho azul', medidas: [null, null, null], ruas: null, volumosos: false, codigos: ['CAR-2-01', 'CAR-2-02', 'CAR-2-03'] } });
  r = CAR.salvar({ numero: '1', caixas: '12', quem: 'diego', agora: T0 });
  assert.deepStrictEqual([r.ok, r.novo, r.carrinho.numero, r.carrinho.caixas, r.carrinho.nome, r.carrinho.codigos.length, r.carrinho.codigos[11]], [true, true, 1, 12, null, 12, 'CAR-1-12'], 'o número que chega como texto do formulário');
  assert.deepStrictEqual(CAR.listar().carrinhos.map((c) => c.numero), [1, 2], 'em ordem de número, não de cadastro');
  /* mudar: o número de caixas e o nome trocam; quem criou fica; quem mudou entra */
  r = CAR.salvar({ numero: 2, caixas: 5, nome: '', quem: 'maria', agora: T1 });
  assert.deepStrictEqual(r.carrinho, { numero: 2, criado_em: '2026-12-08T10:00:00.000Z', criado_por: 'diego', caixas: 5, nome: null, medidas: [null, null, null, null, null], ruas: null, volumosos: false, mudado_em: '2026-12-08T11:00:00.000Z', mudado_por: 'maria', codigos: ['CAR-2-01', 'CAR-2-02', 'CAR-2-03', 'CAR-2-04', 'CAR-2-05'] });
  assert.strictEqual(r.novo, false);
  assert.strictEqual(CAR.salvar({ numero: 3, caixas: 1, nome: 'x'.repeat(50), quem: 'diego', agora: T0 }).carrinho.nome, 'x'.repeat(30), 'o nome cabe em 30');
  /* (09/12, o 1º passo das ONDAS) a medida de cada lugar, as ruas em que o carrinho entra e o de volumosos */
  { const C5 = (o) => CAR.salvar(Object.assign({ numero: 5, caixas: 3, quem: 'diego', agora: T0 }, o));
    r = C5({ medidas: [{ l: 40, a: '30,5', p: 25 }, null], ruas: ['b', 'a', 'A'], volumosos: true, ruasValidas: ['A', 'B', 'C'] });
    assert.deepStrictEqual([r.ok, r.carrinho.medidas, r.carrinho.ruas, r.carrinho.volumosos], [true, [{ l: 40, a: 30.5, p: 25 }, null, null], ['A', 'B'], true], 'a medida em cm (a vírgula vale), as ruas em ordem e sem repetir');
    r = C5({ caixas: 4, nome: 'grande' });
    assert.deepStrictEqual([r.carrinho.medidas, r.carrinho.ruas, r.carrinho.volumosos], [[{ l: 40, a: 30.5, p: 25 }, null, null, null], ['A', 'B'], true], 'quem não manda: ficam (as medidas acompanham as caixas)');
    assert.deepStrictEqual(C5({ caixas: 1 }).carrinho.medidas, [{ l: 40, a: 30.5, p: 25 }], 'a caixa que sai leva a medida dela');
    assert.deepStrictEqual(C5({ medidas: [{ l: 12.34, a: '7', p: '0,5' }] }).carrinho.medidas, [{ l: 12.3, a: 7, p: 0.5 }, null, null], 'uma casa decimal; texto do formulário');
    r = C5({ medidas: [{ l: ' 7 ', a: 0.05, p: 500.04 }] });
    assert.deepStrictEqual([r.ok, r.carrinho && r.carrinho.medidas[0]], [true, { l: 7, a: 0.1, p: 500 }], 'os limites contam depois de arredondar: ' + r.erro);
    r = C5({ caixas: 2, ruas: null, volumosos: false, medidas: [] });
    assert.deepStrictEqual([r.carrinho.medidas, r.carrinho.ruas, r.carrinho.volumosos], [[null, null], null, false], 'de novo todas as ruas, sem medida, não volumosos');
    const antesC = fs.readFileSync(ARQ, 'utf8'), lugar = (n) => 'a medida do lugar ' + n + ': largura, altura e profundidade em cm (de 0,1 a 500)';
    for (const [o, erro] of [[{ medidas: [{ l: 0, a: 1, p: 1 }] }, lugar('01')], [{ medidas: [null, { l: 10, a: 10 }] }, lugar('02')], [{ medidas: [{ l: 501, a: 1, p: 1 }] }, lugar('01')],
      [{ medidas: [{ l: 'x', a: 1, p: 1 }] }, lugar('01')], [{ medidas: [[1, 2, 3]] }, lugar('01')], [{ medidas: [{ l: -1, a: 1, p: 1 }] }, lugar('01')],
      [{ medidas: [{ l: 0.04, a: 1, p: 1 }] }, lugar('01')], [{ medidas: [{ l: '0,04', a: 1, p: 1 }] }, lugar('01')], [{ medidas: [{ l: true, a: 1, p: 1 }] }, lugar('01')],
      [{ medidas: [{ l: [5], a: 1, p: 1 }] }, lugar('01')], [{ medidas: [{ l: '  ', a: 1, p: 1 }] }, lugar('01')],
      [{ caixas: 2, medidas: [null, null, null] }, 'as medidas: uma por lugar (o carrinho tem 2)'], [{ medidas: 'x' }, 'as medidas: uma por lugar (o carrinho tem 3)'], [{ medidas: null }, 'as medidas: uma por lugar (o carrinho tem 3)'],
      [{ ruas: [] }, 'escolha ao menos uma rua em que o carrinho entra'], [{ ruas: 'A' }, 'as ruas: uma lista (ou nenhuma, pra todas)'], [{ ruas: ['A1'] }, 'rua inválida: A1'], [{ ruas: [''] }, 'rua inválida: (vazia)'],
      [{ ruas: ['Z'], ruasValidas: ['A', 'B'] }, 'a rua Z não existe na planta do galpão'], [{ volumosos: 'sim' }, 'volumosos: sim ou não (true ou false)'], [{ volumosos: 1 }, 'volumosos: sim ou não (true ou false)']])
      assert.deepStrictEqual(C5(o), { ok: false, erro }, JSON.stringify(o));
    assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antesC, 'recusado não grava');
    /* o cadastro de antes do 09/12 (sem os campos novos): sem medida, todas as ruas, não volumosos — e mudar o número de caixas não estraga */
    const dj = JSON.parse(antesC); dj.carrinhos['6'] = { numero: 6, caixas: 2, nome: null, criado_em: '2026-12-08T09:00:00.000Z', criado_por: 'diego' }; fs.writeFileSync(ARQ, JSON.stringify(dj));
    assert.deepStrictEqual(['medidas', 'ruas', 'volumosos'].map((k) => CAR.listar().carrinhos.find((c) => c.numero === 6)[k]), [[null, null], null, false]);
    assert.deepStrictEqual(['medidas', 'ruas', 'volumosos'].map((k) => C5({ numero: 6, caixas: 3 }).carrinho[k]), [[null, null, null], null, false]);
    assert.ok(CAR.tirar({ numero: 6 }).ok && CAR.tirar({ numero: 5 }).ok); }
  /* os limites: nada muda */
  const antes = fs.readFileSync(ARQ, 'utf8');
  for (const [o, erro] of [[{ numero: 0, caixas: 5 }, 'o número do carrinho é de 1 a 9'], [{ numero: 10, caixas: 5 }, 'o número do carrinho é de 1 a 9'], [{ numero: 1.5, caixas: 5 }, 'o número do carrinho é de 1 a 9'],
    [{ numero: 'a', caixas: 5 }, 'o número do carrinho é de 1 a 9'], [{ caixas: 5 }, 'o número do carrinho é de 1 a 9'], [{ numero: 1, caixas: 0 }, 'o carrinho tem de 1 a 60 caixas'],
    [{ numero: 1, caixas: 61 }, 'o carrinho tem de 1 a 60 caixas'], [{ numero: 1, caixas: 2.5 }, 'o carrinho tem de 1 a 60 caixas'], [{ numero: 1, caixas: '' }, 'o carrinho tem de 1 a 60 caixas'], [{ numero: 1 }, 'o carrinho tem de 1 a 60 caixas']])
    assert.deepStrictEqual(CAR.salvar(Object.assign({ quem: 'diego' }, o)), { ok: false, erro }, JSON.stringify(o));
  assert.deepStrictEqual(CAR.salvar(null), { ok: false, erro: 'o número do carrinho é de 1 a 9' });
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antes, 'número recusado não grava');
  /* a caixa bipada: existe; além das que o carrinho tem, não */
  assert.deepStrictEqual(CAR.buscar('car-2-5'), { ok: true, caixa: { carrinho: 2, caixa: 5, codigo: 'CAR-2-05' } });
  assert.deepStrictEqual(CAR.buscar('CAR-2-06'), { ok: true, caixa: null, erro: 'o carrinho 2 tem 5 caixas — não existe a 06' });
  assert.deepStrictEqual(CAR.buscar('CAR-1-12').caixa, { carrinho: 1, caixa: 12, codigo: 'CAR-1-12' });
  /* tirar */
  assert.deepStrictEqual(CAR.tirar({ numero: 3 }), { ok: true });
  assert.deepStrictEqual(CAR.tirar({ numero: 3 }), { ok: false, st: 404, erro: 'o carrinho 3 não está cadastrado' });
  assert.deepStrictEqual(CAR.tirar({ numero: 12 }), { ok: false, erro: 'o número do carrinho é de 1 a 9' });
  assert.deepStrictEqual(CAR.tirar(null), { ok: false, erro: 'o número do carrinho é de 1 a 9' });
  assert.deepStrictEqual(CAR.listar().carrinhos.map((c) => c.numero), [1, 2]);
  /* arquivo ilegível NÃO é cadastro vazio: listar e buscar dizem que não leram; salvar e tirar recusam e NÃO apagam */
  const bom = fs.readFileSync(ARQ, 'utf8');
  for (const quebrado of ['{quebrado', '[]', '{"carrinhos":[]}', 'null']) {
    fs.writeFileSync(ARQ, quebrado);
    assert.deepStrictEqual(CAR.listar(), { ok: false, erro: 'não consegui ler o cadastro dos carrinhos' }, quebrado);
    assert.deepStrictEqual(CAR.buscar('CAR-1-01'), { ok: false, erro: 'não consegui ler o cadastro dos carrinhos' }, quebrado);
    assert.deepStrictEqual(CAR.salvar({ numero: 4, caixas: 4 }), { ok: false, erro: 'não consegui ler o cadastro dos carrinhos — nada foi mudado' }, quebrado);
    assert.deepStrictEqual(CAR.tirar({ numero: 1 }), { ok: false, erro: 'não consegui ler o cadastro dos carrinhos — nada foi mudado' }, quebrado);
    assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), quebrado, 'o arquivo ilegível ficou como estava: ' + quebrado);
  }
  fs.writeFileSync(ARQ, bom);
  /* não conseguiu gravar (a pasta virou arquivo): diz, e o que estava gravado fica */
  { const salvo = process.env.GALPAO_CARRINHOS_FILE, bloq = path.join(tmp, 'bloqueio');
    fs.writeFileSync(bloq, 'x');
    process.env.GALPAO_CARRINHOS_FILE = path.join(bloq, 'carrinhos.json');
    assert.deepStrictEqual(CAR.salvar({ numero: 4, caixas: 4 }), { ok: false, erro: 'não consegui gravar o cadastro dos carrinhos' });
    process.env.GALPAO_CARRINHOS_FILE = salvo;
    /* o arquivo existe e lê, mas a troca não dá (o temporário dele é uma pasta): o salvar e o tirar dizem que não gravaram, e
       o cadastro fica como estava (vale rodando como root, onde a permissão da pasta não segura) */
    const tmpDoArq = ARQ + '.tmp-' + process.pid; fs.mkdirSync(tmpDoArq);
    assert.deepStrictEqual(CAR.salvar({ numero: 4, caixas: 4 }), { ok: false, erro: 'não consegui gravar o cadastro dos carrinhos' });
    assert.deepStrictEqual(CAR.tirar({ numero: 1 }), { ok: false, erro: 'não consegui gravar o cadastro dos carrinhos' });
    assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), bom, 'não gravou: o cadastro fica como estava');
    fs.rmdirSync(tmpDoArq);
    process.env.GALPAO_CARRINHOS_FILE = salvo; }
  assert.deepStrictEqual(CAR.listar().carrinhos.map((c) => [c.numero, c.caixas]), [[1, 12], [2, 5]]);

  /* ═══ B ═══ a etiqueta da caixa, impressa e lida de volta */
  const ler = leitor();
  for (const [tam, cx, rolo] of [['10x5', { carrinho: 1, caixa: 7, codigo: 'CAR-1-07' }, [800, 400]], ['10x15', { carrinho: 9, caixa: 60, codigo: 'CAR-9-60' }, [800, 1200]],
    ['4x2.5', { carrinho: 1, caixa: 7, codigo: 'CAR-1-07' }, [320, 200]], ['4x2.5', { carrinho: 9, caixa: 60, codigo: 'CAR-9-60' }, [320, 200]], ['10x5', { carrinho: 2, caixa: 1, codigo: 'CAR-2-01' }, [800, 400]]]) {
    const T = E.TAMANHOS[tam], ctx = canvasFalso(T.W, T.H), quem = tam + ' ' + cx.codigo + ': ';
    E.desenharCaixa(ctx, cx, tam);
    const z = E.zplDoCanvas(ctx, tam), d = decodificarGFA(z);
    assert.deepStrictEqual([d.W, d.H], rolo, quem + 'o tamanho no rolo');
    assert.deepStrictEqual(await ler(d.bits, d.W, d.H), [cx.codigo], quem + 'o código impresso não lê');
    /* o que está escrito: o número da caixa com 2 dígitos (o maior texto da etiqueta), o carrinho e o código */
    const tx = ctx.textos, num = tx.find((t) => t.t === String(cx.caixa).padStart(2, '0'));
    assert.ok(num && tx.some((t) => t.t === 'CARRINHO ' + cx.carrinho) && tx.some((t) => t.t === cx.codigo) && tx.some((t) => t.t === 'CAIXA'), quem + JSON.stringify(tx.map((t) => t.t)));
    assert.ok(tx.every((t) => t.px <= num.px), quem + 'o número da caixa tem que ser o maior');
    assert.strictEqual(num.cor, '#fff', quem + 'o número vai em branco no bloco preto');
    for (const t of tx) assert.ok(t.x0 >= 0 && t.x1 <= T.W && t.y > 0 && t.y <= T.H, quem + 'texto fora da etiqueta: ' + JSON.stringify(t));
    /* o número dentro do bloco preto, com folga dos dois lados (o bloco: o preto em volta do meio do número) */
    const yb = (num.y - 5) * T.W, meio = Math.round((num.x0 + num.x1) / 2);
    assert.strictEqual(ctx.px[yb + meio], 0, quem + 'o número fora do bloco preto');
    let be = meio, bd = meio; while (be > 0 && ctx.px[yb + be - 1] === 0) be--; while (bd < T.W - 1 && ctx.px[yb + bd + 1] === 0) bd++;
    assert.ok(num.x0 - be >= 4 && bd - num.x1 >= 4, quem + 'o número encosta na borda do bloco: bloco ' + be + '…' + bd + ', número ' + num.x0 + '…' + num.x1);
    if (tam === '4x2.5') {
      /* a pequena: o rolo da etiqueta de produto — tudo de preto dentro da área útil (x 20…304) */
      let minX = T.W, maxX = -1;
      for (let y = 0; y < T.H; y++) for (let x = 0; x < T.W; x++) if (d.bits[y * T.W + x]) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
      assert.ok(minX >= 20 && maxX < 304, quem + 'pintou fora da área útil: ' + minX + '…' + maxX);
      for (const t of tx) assert.ok(t.x0 >= 20 && t.x1 <= 304, quem + 'texto fora da área útil: ' + JSON.stringify(t));
    }
  }
  /* a placa de coluna não é tamanho de caixa: cai na 10×5 (nunca desenha fora do canvas) */
  { const ctx = canvasFalso(800, 400); E.desenharCaixa(ctx, { carrinho: 1, caixa: 7, codigo: 'CAR-1-07' }, 'placa');
    const z = E.zplDoCanvas(ctx, '10x5'), d = decodificarGFA(z);
    assert.deepStrictEqual(await ler(d.bits, d.W, d.H), ['CAR-1-07'], 'placa → a 10×5'); }

  /* ═══ C ═══ as rotas, nas três empresas */
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const marca = require(path.join(raiz, pasta, 'painel-marca.js'));
    const prefixo = '/' + pasta;
    const criar = (extra) => R.criar(Object.assign({ prefixo, marca, readBody: async (req) => { if (req.corpo === 'torto') throw new Error('json'); return req.corpo; }, validarSessao: (c) => (c ? { nome: c } : null),
      json: (res, st, o) => { res.st = st; res.o = JSON.parse(JSON.stringify(o)); }, agora: () => Date.parse('2026-12-08T12:00:00Z') }, extra));
    const comAdmin = criar({ souAdmin: (n) => n === 'diego' }), semPeca = criar({});
    const chama = async (h, method, caminho, cookie, corpo) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(b) { this.corpo = b; } };
      const tratou = await h({ headers: { cookie }, corpo }, res, new URL('http://x' + prefixo + caminho), method);
      return Object.assign(res, { tratou });
    };
    const q = pasta + ': ';
    let x = await chama(comAdmin, 'GET', '/enderecos-carrinhos', null);
    assert.deepStrictEqual([x.tratou, x.st], [true, 401], q + 'sem sessão');
    x = await chama(comAdmin, 'GET', '/enderecos-carrinhos', 'joao');
    assert.deepStrictEqual([x.st, x.o.ok, x.o.carrinhos.map((c) => [c.numero, c.codigos.length])], [200, true, [[1, 12], [2, 5]]], q + 'o estoquista vê os carrinhos (é ele quem imprime)');
    for (const [h, quem, porque] of [[comAdmin, 'joao', 'o estoquista'], [semPeca, 'diego', 'sem a peça souAdmin, ninguém']]) {
      for (const [rota, corpo] of [['/enderecos-carrinhos-salvar', { numero: 5, caixas: 8 }], ['/enderecos-carrinhos-tirar', { numero: 1 }]]) {
        x = await chama(h, 'POST', rota, quem, corpo);
        assert.deepStrictEqual([x.st, x.o], [403, { ok: false, erro: 'só o admin cadastra os carrinhos' }], q + porque + ' ' + rota);
      }
    }
    assert.deepStrictEqual(CAR.listar().carrinhos.map((c) => c.numero), [1, 2], q + 'o 403 não mudou nada');
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-salvar', 'diego', { numero: 5, caixas: 8, nome: 'verde' });
    assert.deepStrictEqual([x.st, x.o.ok, x.o.novo, x.o.carrinho.criado_por, x.o.carrinho.criado_em, x.o.carrinho.codigos[7], 'st' in x.o], [200, true, true, 'diego', '2026-12-08T12:00:00.000Z', 'CAR-5-08', false], q + 'o admin cadastra');
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-salvar', 'diego', { numero: 5, caixas: 10 });
    assert.deepStrictEqual([x.st, x.o.novo, x.o.carrinho.caixas, x.o.carrinho.mudado_por], [200, false, 10, 'diego'], q + 'e muda');
    /* (09/12) as medidas, as ruas e o volumosos passam; a rua que não está na planta: 400 */
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-salvar', 'diego', { numero: 5, caixas: 2, medidas: [{ l: 40, a: 30, p: 25 }, null], ruas: ['B', 'A'], volumosos: true });
    assert.deepStrictEqual([x.st, x.o.carrinho.medidas, x.o.carrinho.ruas, x.o.carrinho.volumosos], [200, [{ l: 40, a: 30, p: 25 }, null], ['A', 'B'], true], q + 'medidas, ruas e volumosos');
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-salvar', 'diego', { numero: 5, caixas: 2, ruas: ['I'] });
    assert.deepStrictEqual([x.st, x.o], [400, { ok: false, erro: 'a rua I não existe na planta do galpão' }], q + 'a rua fora da planta (não há rua I)');
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-salvar', 'diego', { numero: 5, caixas: 10 });
    assert.deepStrictEqual([x.o.carrinho.ruas, x.o.carrinho.volumosos], [['A', 'B'], true], q + 'sem mandar: ficam');
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-salvar', 'diego', { numero: 10, caixas: 10 });
    assert.deepStrictEqual([x.st, x.o], [400, { ok: false, erro: 'o número do carrinho é de 1 a 9' }], q + 'número torto');
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-salvar', 'diego', 'torto');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'corpo inválido'], q + 'corpo torto');
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-tirar', 'diego', { numero: 5 });
    assert.deepStrictEqual([x.st, x.o], [200, { ok: true }], q + 'o admin tira');
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-tirar', 'diego', { numero: 5 });
    assert.deepStrictEqual([x.st, x.o], [404, { ok: false, erro: 'o carrinho 5 não está cadastrado' }], q + 'tirar o que não existe');
    x = await chama(comAdmin, 'GET', '/enderecos-carrinhos-salvar', 'diego');
    assert.deepStrictEqual([x.st, x.o.erro], [404, 'rota de endereços desconhecida'], q + 'cadastrar é só por POST');
    /* arquivo ilegível: 500 (não "nenhum carrinho"), e o salvar não apaga */
    const salvo = fs.readFileSync(ARQ, 'utf8');
    fs.writeFileSync(ARQ, '{quebrado');
    x = await chama(comAdmin, 'GET', '/enderecos-carrinhos', 'joao');
    assert.deepStrictEqual([x.st, x.o.erro], [500, 'não consegui ler o cadastro dos carrinhos'], q + 'ilegível no ver');
    x = await chama(comAdmin, 'POST', '/enderecos-carrinhos-salvar', 'diego', { numero: 6, caixas: 6 });
    assert.deepStrictEqual([x.st, x.o.erro, fs.readFileSync(ARQ, 'utf8')], [500, 'não consegui ler o cadastro dos carrinhos — nada foi mudado', '{quebrado'], q + 'ilegível no salvar');
    fs.writeFileSync(ARQ, salvo);
    /* a página: a aba 🛒 pra todo mundo; o quadro de cadastrar, só na do admin */
    const pagina = async (quem) => (await chama(comAdmin, 'GET', '/enderecos', quem)).corpo;
    const doJoao = await pagina('joao'), doDiego = await pagina('diego');
    for (const [p, admin] of [[doJoao, false], [doDiego, true]]) {
      assert.ok(p.includes('data-aba="car"') && p.includes('data-painel="car"') && p.includes('id="carLista"') && p.includes('id="fCarTam"'), q + 'a aba dos carrinhos');
      /* (09/12) o dono: "Deixa 10x15cm etiqueta padrão … ta 10x5cm no carrinho/caixa" — a etiqueta da caixa nasce na 10×15 */
      assert.deepStrictEqual([...p.slice(p.indexOf('<select id="fCarTam"'), p.indexOf('</select>', p.indexOf('<select id="fCarTam"'))).matchAll(/<option value="([^"]+)"( selected)?>/g)].map((m) => m[1] + (m[2] ? '*' : '')),
        ['10x15*', '10x5', '4x2.5'], q + 'a etiqueta da caixa: a 10×15 primeiro e escolhida (o padrão)');
      assert.strictEqual(p.includes('id="cNum"') && p.includes('onclick="carSalvar()"') && p.includes('onclick="carTirar()"'), admin, q + (admin ? 'o admin sem o quadro de cadastrar' : 'o estoquista com o quadro de cadastrar'));
      assert.ok(!/\{\{[A-Z_]+\}\}/.test(p), q + 'marcador sobrando');
    }
  }

  /* ═══ D ═══ a tela */
  { const t = montar(); await folga();
    assert.deepStrictEqual(linhas(t), ['🛒 Carrinho 1 · 12 caixas', '🛒 Carrinho 2 · 5 caixas'], 'a lista dos carrinhos');
    /* a aba 🛒 abre (e é lembrada neste navegador, como as outras) */
    t.caixa.verAba('car');
    assert.strictEqual(t.guardado.enderecos_aba, 'car', 'a aba dos carrinhos não abre');
    assert.ok(t.el('carLista').innerHTML.includes('onclick="carImprimir(1, this)">🖨️ Imprimir as 12</button>'), t.el('carLista').innerHTML);
    /* ver: a prévia das 12 primeiras, na ordem das caixas */
    t.caixa.carVer(1);
    assert.deepStrictEqual(t.legendas(), Array.from({ length: 12 }, (_, i) => CAR.codigo(1, i + 1)));
    assert.deepStrictEqual(t.el('previaCar').filhos[0].filhos[0].ctx.rotulo, 'caixa:10x15:CAR-1-01/1/1', 'a prévia desenha a caixa no tamanho escolhido (a 10×15, o padrão)');
    assert.strictEqual(t.el('msgCar').textContent, 'Carrinho 1: 12 etiquetas');
    /* trocou o tamanho: a prévia é redesenhada (o onchange chama carVer(carVisto)) */
    t.el('fCarTam').value = '4x2.5'; t.caixa.carVer(vm.runInContext('carVisto', t.caixa));   /* (o let da página não é propriedade do global) */
    assert.strictEqual(t.el('previaCar').filhos[0].filhos[0].ctx.rotulo, 'caixa:4x2.5:CAR-1-01/1/1');
    /* imprimir: uma etiqueta por caixa, na ordem; a 4×2,5 vai pra impressora da etiqueta de produto */
    const bt = { disabled: false }; let travou = null;
    const p = t.caixa.carImprimir(2, bt); travou = bt.disabled; await p;
    assert.strictEqual(travou, true, 'o botão trava enquanto imprime (dois toques = etiquetas em dobro)');
    assert.deepStrictEqual(t.saiu(), [1, 2, 3, 4, 5].map((n) => ['Zebra ZD220', 'caixa:4x2.5:CAR-2-0' + n + '/2/' + n]), 'sem a pequena escolhida, a que o QZ achou');
    assert.deepStrictEqual([bt.disabled, t.el('msgCar').textContent], [false, '✅ 5 enviada(s) pra Zebra — carrinho 2']);
    const t2 = montar({ guardado: { gbkp_printer: 'Zebra ZD220', gbkp_printer_etq: 'Pequena' } }); await folga();
    t2.el('fCarTam').value = '4x2.5'; await t2.caixa.carImprimir(2, null);
    assert.deepStrictEqual([...new Set(t2.saiu().map((s) => s[0]))], ['Pequena'], 'a 4×2,5 na impressora da etiqueta de produto');
    t2.el('fCarTam').value = '10x5'; await t2.caixa.carImprimir(1, null);
    assert.deepStrictEqual(t2.saiu().slice(5).map((s) => s[0] + ' ' + s[1]), Array.from({ length: 12 }, (_, i) => 'Zebra ZD220 caixa:10x5:' + CAR.codigo(1, i + 1) + '/1/' + (i + 1)), 'a 10×5 na Zebra, as 12');
    /* carrinho que não existe: nada sai */
    await t2.caixa.carImprimir(7, null);
    assert.strictEqual(t2.saiu().length, 17);
    /* a impressora falhou: diz, e o botão volta */
    const t3 = montar({ falhaQZ: true }); await folga();
    const bt3 = { disabled: false }; await t3.caixa.carImprimir(1, bt3);
    assert.deepStrictEqual([bt3.disabled, t3.el('msgCar').textContent, t3.el('msgCar').className], [false, '⚠️ a impressora não respondeu', 'msg erro']);
    /* no celular estreito (o print de 320/360/412 do PR): as abas com menos folga, e a etiqueta da prévia (280) dentro do quadro */
    assert.ok(t.html.includes('@media (max-width:380px){ .modos{gap:2px} .modos button{padding-left:1px;padding-right:1px} .previas canvas{max-width:calc(100vw - 74px)} }') &&
      t.html.includes('<span class="so-cel">Carro</span>'), 'o celular estreito: as seis abas (sete pro admin) e a prévia cabem');
    /* o estoquista: sem o quadro de cadastrar, a lista vazia diz quem cadastra */
    assert.ok(!t.html.includes('id="cNum"'));
  }
  { const salvo = fs.readFileSync(ARQ, 'utf8'); fs.writeFileSync(ARQ, JSON.stringify({ carrinhos: {} }));
    const t = montar(); await folga();
    assert.strictEqual(t.el('carLista').innerHTML, '<div class="msg">Nenhum carrinho cadastrado ainda — quem cadastra é o admin.</div>');
    const a = montar({ admin: true }); await folga();
    assert.strictEqual(a.el('carLista').innerHTML, '<div class="msg">Nenhum carrinho cadastrado ainda — cadastre aqui embaixo.</div>');
    /* o servidor não leu o cadastro: o erro aparece (não "nenhum carrinho") */
    const e = montar({ rotas: { '/enderecos-carrinhos': () => [500, { ok: false, erro: 'não consegui ler o cadastro dos carrinhos' }] } }); await folga();
    assert.deepStrictEqual([e.el('msgCar').textContent, e.el('msgCar').className], ['⚠️ não consegui ler o cadastro dos carrinhos', 'msg erro']);
    fs.writeFileSync(ARQ, salvo); }
  /* o admin: cadastra, muda, tira (v150: confirmado no quadro do WMS) */
  { let agora = Date.parse('2026-12-08T15:00:00Z');
    class Relogio extends Date { constructor(...a) { if (a.length) super(...a); else super(agora); } static now() { return agora; } }
    const t = montar({ admin: true, Date: Relogio }); await folga();
    t.el('cNum').value = '3'; t.el('cCaixas').value = '4'; t.el('cNome').value = 'vermelho';
    await t.caixa.carSalvar(); await folga();
    const ped = t.pedidos.filter((p) => p.caminho === '/enderecos-carrinhos-salvar');
    assert.deepStrictEqual(ped.map((p) => p.corpo), [{ numero: 3, caixas: 4, nome: 'vermelho', medidas: [null, null, null, null], ruas: null, volumosos: false }], 'manda o que foi digitado, em número (09/12: sem medida, todas as ruas, não volumosos)');
    assert.deepStrictEqual([t.el('msgCarAdmin').textContent, linhas(t)], ['✅ carrinho 3 cadastrado — 4 caixas', ['🛒 Carrinho 1 · 12 caixas', '🛒 Carrinho 2 · 5 caixas', '🛒 Carrinho 3 · vermelho · 4 caixas']], 'a lista volta atualizada');
    assert.deepStrictEqual(t.legendas(), ['CAR-3-01', 'CAR-3-02', 'CAR-3-03', 'CAR-3-04'], 'e já mostra as etiquetas do que acabou de cadastrar');
    t.el('cCaixas').value = '1'; await t.caixa.carSalvar(); await folga();
    assert.deepStrictEqual([t.el('msgCarAdmin').textContent, linhas(t)[2], t.legendas()], ['✅ carrinho 3 mudado — 1 caixas', '🛒 Carrinho 3 · vermelho · 1 caixa', ['CAR-3-01']], 'mudou: a prévia acompanha');
    assert.ok(t.el('carLista').innerHTML.includes('🖨️ Imprimir a etiqueta</button>'));
    /* o nome com HTML vira texto */
    t.el('cNome').value = '<b>x</b>'; await t.caixa.carSalvar(); await folga();
    assert.ok(t.el('carLista').innerHTML.includes('Carrinho 3</b> · &lt;b&gt;x&lt;/b&gt; · 1&nbsp;caixa'), t.el('carLista').innerHTML);
    assert.ok(!/\d caixas?</.test(t.el('carLista').innerHTML), 'o número e a palavra "caixas" não se separam na quebra de linha');
    /* recusado pelo servidor: o erro dele aparece */
    t.el('cCaixas').value = '99'; await t.caixa.carSalvar(); await folga();
    assert.deepStrictEqual([t.el('msgCarAdmin').textContent, t.el('msgCarAdmin').className], ['⚠️ o carrinho tem de 1 a 60 caixas', 'msg erro']);
    /* tirar: (v150) o 🗑️ abre o quadro de confirmar do WMS — Cancelar não tira; o botão de tirar tira */
    const tirou = () => t.pedidos.filter((p) => p.caminho === '/enderecos-carrinhos-tirar').map((p) => p.corpo.numero);
    let pt = t.caixa.carTirar(); await folga();
    assert.deepStrictEqual([t.el('confFundo').hidden, t.el('confTit').textContent, t.el('confTxt').textContent, t.el('confSim').textContent, t.el('confNao').focado, tirou()],
      [false, '🗑️ Tirar o carrinho 3?', 'O carrinho 3 sai do cadastro (as etiquetas dele deixam de valer).', '🗑️ Tirar o carrinho 3', true, []], 'o 🗑️ abre o quadro e não tira');
    t.el('confNao').ouvintes.click(); await pt;
    assert.deepStrictEqual([t.el('confFundo').hidden, tirou()], [true, []], 'Cancelar: não tira');
    pt = t.caixa.carTirar(); await folga(); t.el('confSim').ouvintes.click(); await pt; await folga();
    assert.deepStrictEqual([tirou(), t.el('msgCarAdmin').textContent, linhas(t)], [[3], '✅ carrinho 3 tirado do cadastro', ['🛒 Carrinho 1 · 12 caixas', '🛒 Carrinho 2 · 5 caixas']]);
    assert.deepStrictEqual([t.legendas(), vm.runInContext('carVisto', t.caixa)], [[], null], 'tirou o carrinho que estava na prévia: a prévia some');
    /* o botão de tirar com o quadro fechado não tira de novo */
    t.el('confSim').ouvintes.click(); await folga();
    assert.deepStrictEqual(tirou(), [3]);
  }
  /* (09/12, o 1º passo das ONDAS) o cadastro com a medida de cada lugar, as ruas em que o carrinho entra e o de volumosos */
  { assert.ok(CAR.salvar({ numero: 7, caixas: 3, nome: 'grande', medidas: [{ l: 40, a: 30.5, p: 25 }, null, null], ruas: ['A', 'B'], volumosos: true, quem: 'diego' }).ok);
    const t = montar({ admin: true }); await folga();
    const lista = t.el('carLista').innerHTML;
    assert.ok(lista.includes('<small class="car-info">medidas: 1 de 3 lugares · ruas A, B · só volumosos</small>') && lista.includes('<small class="car-info">sem medida · todas as ruas</small>'), 'a lista diz as medidas, as ruas e o volumosos: ' + lista);
    assert.deepStrictEqual(linhas(t).slice(-1), ['🛒 Carrinho 7 · grande · 3 caixas']);
    assert.deepStrictEqual([t.el('cCaixas').value, vm.runInContext('carMed.length', t.caixa)], ['12', 12], 'a página abre com o cadastro do carrinho escolhido (o 1)');
    /* escolheu o carrinho 7: o cadastro vem como está */
    t.el('cNum').value = '7'; t.caixa.carPreencher();
    const med = () => [...t.el('cMedidas').innerHTML.matchAll(/value="([^"]*)"/g)].map((m) => m[1]);
    assert.deepStrictEqual([t.el('cCaixas').value, t.el('cNome').value, t.el('cVolumosos').checked, med()], ['3', 'grande', true, ['40', '30,5', '25', '', '', '', '', '', '']], 'o carrinho escolhido, como está (a vírgula na tela)');
    const ruasTela = t.el('cRuas').innerHTML;
    assert.ok(/<input type="checkbox" checked onchange="carRua\('A', this\.checked\)"> A<\/label>/.test(ruasTela) && /<input type="checkbox" onchange="carRua\('C', this\.checked\)"> C<\/label>/.test(ruasTela) && !ruasTela.includes("carRua('I'"), 'as ruas da planta, as dele marcadas: ' + ruasTela.slice(0, 300));
    /* digitou: a medida de um lugar, todos iguais, mais uma rua; volumosos não */
    t.el('cTodosL').value = '50'; t.el('cTodosA').value = '35'; t.el('cTodosP').value = '30'; t.caixa.carMedidasTodos();
    t.caixa.carMedida(2, 'l', '60,5'); t.caixa.carRua('C', true); t.el('cVolumosos').checked = false;
    await t.caixa.carSalvar(); await folga();
    const corpo = t.pedidos.filter((p) => p.caminho === '/enderecos-carrinhos-salvar').pop().corpo;
    assert.deepStrictEqual(corpo, { numero: 7, caixas: 3, nome: 'grande', medidas: [{ l: '50', a: '35', p: '30' }, { l: '50', a: '35', p: '30' }, { l: '60,5', a: '35', p: '30' }], ruas: ['A', 'B', 'C'], volumosos: false }, 'manda o que está na tela');
    assert.deepStrictEqual(['medidas', 'ruas', 'volumosos'].map((k) => CAR.listar().carrinhos.find((c) => c.numero === 7)[k]),
      [[{ l: 50, a: 35, p: 30 }, { l: 50, a: 35, p: 30 }, { l: 60.5, a: 35, p: 30 }], ['A', 'B', 'C'], false], 'gravado');
    t.el('cVolumosos').checked = true; await t.caixa.carSalvar(); await folga();
    assert.strictEqual(t.pedidos.filter((p) => p.caminho === '/enderecos-carrinhos-salvar').pop().corpo.volumosos, true, 'o volumosos marcado vai');
    /* (Codex #1205) trocou o número de caixas digitando (3 → apagou → 1 → 3): as medidas dos lugares 02 e 03 não somem */
    for (const v of ['', '1']) { t.el('cCaixas').value = v; t.caixa.carLugares(); }
    assert.deepStrictEqual(med(), ['50', '35', '30'], 'com 1 caixa, um lugar na tela');
    t.el('cCaixas').value = '3'; t.caixa.carLugares();
    assert.deepStrictEqual(med(), ['50', '35', '30', '50', '35', '30', '60,5', '35', '30'], 'de volta a 3: o que estava digitado volta');
    /* o "Todos" pela metade: nada muda */
    t.el('cTodosP').value = ' '; t.caixa.carMedidasTodos();
    assert.deepStrictEqual([med().slice(-3), t.el('msgCarAdmin').textContent], [['60,5', '35', '30'], '⚠️ preencha as três medidas do "Todos" antes de aplicar']);
    /* todas as ruas marcadas = todas (a rua nova da planta entra sozinha) */
    for (const r of P.ruas().map((x) => x.rua)) t.caixa.carRua(r, true);
    assert.strictEqual(vm.runInContext('carRuasSel', t.caixa), null);
    /* mais caixas: os lugares novos nascem vazios, o que já foi digitado fica; a medida pela metade não vai */
    t.el('cCaixas').value = '4'; t.caixa.carLugares();
    assert.deepStrictEqual(med().slice(-6), ['60,5', '35', '30', '', '', '']);
    t.caixa.carMedida(3, 'l', '20');
    const n = t.pedidos.length;
    await t.caixa.carSalvar(); await folga();
    assert.deepStrictEqual([t.pedidos.length - n, t.el('msgCarAdmin').textContent], [0, '⚠️ lugar 04: preencha as três medidas (ou deixe as três em branco)'], 'a medida pela metade: nada vai');
    /* a medida que o servidor recusa: o erro dele */
    t.caixa.carMedida(3, 'a', '20'); t.caixa.carMedida(3, 'p', 'abc');
    await t.caixa.carSalvar(); await folga();
    assert.strictEqual(t.el('msgCarAdmin').textContent, '⚠️ a medida do lugar 04: largura, altura e profundidade em cm (de 0,1 a 500)');
    /* nenhuma rua marcada: o servidor recusa */
    for (const r of P.ruas().map((x) => x.rua)) t.caixa.carRua(r, false);
    t.caixa.carMedida(3, 'p', '20');
    await t.caixa.carSalvar(); await folga();
    assert.strictEqual(t.el('msgCarAdmin').textContent, '⚠️ escolha ao menos uma rua em que o carrinho entra');
    /* menos caixas: só os lugares do carrinho vão (o rascunho que passa do número, não) */
    for (const r of P.ruas().map((x) => x.rua)) t.caixa.carRua(r, true);
    t.el('cCaixas').value = '2'; t.caixa.carLugares(); await t.caixa.carSalvar(); await folga();
    assert.deepStrictEqual(t.pedidos.filter((p) => p.caminho === '/enderecos-carrinhos-salvar').pop().corpo.medidas, [{ l: '50', a: '35', p: '30' }, { l: '50', a: '35', p: '30' }], 'duas caixas, duas medidas');
    assert.deepStrictEqual(CAR.listar().carrinhos.find((c) => c.numero === 7).medidas, [{ l: 50, a: 35, p: 30 }, { l: 50, a: 35, p: 30 }]);
    /* um carrinho que não está no cadastro: em branco, todas as ruas */
    t.el('cNum').value = '8'; t.caixa.carPreencher();
    assert.deepStrictEqual([t.el('cCaixas').value, t.el('cNome').value, t.el('cVolumosos').checked, t.el('cMedidas').innerHTML, vm.runInContext('carRuasSel', t.caixa)], ['', '', false, '', null]);
    assert.ok(CAR.tirar({ numero: 7 }).ok);
    /* a lista dos carrinhos não carregou: o cadastro em branco não salva por cima do que já está cadastrado */
    const t2 = montar({ admin: true, rotas: { '/enderecos-carrinhos': () => [500, { ok: false, erro: 'não consegui ler o cadastro dos carrinhos' }] } }); await folga();
    t2.el('cCaixas').value = '12'; t2.caixa.carLugares();
    const n2 = t2.pedidos.length; await t2.caixa.carSalvar(); await folga();
    assert.deepStrictEqual([t2.pedidos.length - n2, t2.el('msgCarAdmin').textContent], [0, '⚠️ a lista dos carrinhos não carregou — recarregue a página antes de salvar (pra não gravar por cima do que já está cadastrado)']);
    /* carregou e depois não (a releitura falhou): também não salva */
    let leu = 0;
    const t3 = montar({ admin: true, rotas: { '/enderecos-carrinhos': () => (leu++ ? [500, { ok: false, erro: 'falhou' }] : [200, CAR.listar()]) } }); await folga();
    await t3.caixa.carregarCarrinhos();
    const n3 = t3.pedidos.length; await t3.caixa.carSalvar(); await folga();
    assert.deepStrictEqual([leu, t3.pedidos.length - n3], [2, 0], 'a releitura que falhou: nada vai'); }
  /* o carrinho de mais de 12 caixas: a prévia mostra 12 e diz que é só o começo; o imprimir manda todas */
  { assert.ok(CAR.salvar({ numero: 4, caixas: 20, quem: 'diego' }).ok);
    const t = montar(); await folga();
    t.caixa.carVer(4);
    assert.deepStrictEqual([t.legendas().length, t.legendas()[11], t.el('msgCar').textContent], [12, 'CAR-4-12', 'Carrinho 4: 20 etiquetas (prévia das 12 primeiras)']);
    await t.caixa.carImprimir(4, null);
    assert.deepStrictEqual(t.saiu().map((x) => x[1].split(':')[2].split('/')[0]), Array.from({ length: 20 }, (_, i) => CAR.codigo(4, i + 1)), 'as 20, não só as da prévia');
    assert.ok(CAR.tirar({ numero: 4 }).ok); }
  assert.deepStrictEqual(CAR.listar().carrinhos.map((c) => [c.numero, c.caixas]), [[1, 12], [2, 5]]);
  _fim = true;
  console.log('ok — carrinhos de picking: o código CAR-1-07 (lê e recusa), o cadastro (cria, muda, tira, limites, arquivo ilegível não apaga), a etiqueta da caixa nos 3 tamanhos lida pelo zxing, as rotas (só o admin cadastra) nas 3 empresas e a tela (lista, prévia, imprimir, cadastrar, tirar com 2 toques)');
})().catch((e) => { console.error(e); process.exit(1); });
