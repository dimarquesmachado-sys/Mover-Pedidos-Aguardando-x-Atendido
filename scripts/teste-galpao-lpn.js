'use strict';
/* 10/12 — O CÓDIGO DE CADA CAIXA MASTER (LPN, WMS v143 — docs/NORTE-WMS.md). O dono, com um SKU em 4 caixas master de tamanhos
   diferentes: "deixa eu cadastrar um cód interno nosso de caixa master. assim cadastro, imprimo no padrão 4x2,5cm e o
   funcionário cola na caixa. ou 10x15cm tb … as duas pra escolher"; "LPN então" (um código por caixa).
   Prova, com as peças de produção:
     A  o código (CXM-000123): lê o bipado (minúscula, espaços), recusa o torto, o zero e o que não começa com CXM- (pode ser
        SKU, EAN, posição ou carrinho); o cadastro: vazio no começo; gerar um lote dá os números seguintes (nunca voltam) e
        guarda quem e quando; a lista, os mais novos primeiro; os códigos de um lote (imprimir de novo, os mesmos); a caixa
        bipada já foi gerada ou não; os limites (1 a 300 por vez; a numeração que acaba); arquivo ilegível NÃO vira vazio
        (recusa e não apaga — senão os números recomeçariam e repetiriam etiqueta colada); não conseguiu gravar → diz, e nada
        foi gerado
     B  a etiqueta (o desenho de produção num canvas de mentira) → ZPL → imagem → o zxing lê o CXM- nas duas (a 10×15 girada
        pro rolo); na 4×2,5 tudo dentro da área útil (x 20…304); o número, "CAIXA MASTER" e o código escritos
     C  as rotas, nas três empresas (a numeração é UMA do galpão): sem sessão = 401; ver e imprimir de novo, quem está logado;
        gerar, quem está logado (v147 — o estoquista também; quem gerou fica no lote); 400 no torto; 404 no lote que não existe;
        500 no arquivo ilegível; o quadro de gerar vem na página de todos
     D  a tela (o script de verdade, DOM de mentira): a lista dos lotes; o 👁️ Ver (12 no máximo); o imprimir de novo manda os
        códigos do lote em ordem, na impressora do tamanho escolhido (a pequena na 4×2,5); o gerar manda quantas, mostra o lote
        e imprime; a Zebra que falha não perde o lote (diz pra imprimir de novo); o erro do servidor aparece
     E  (v148 — o dono: "deixa o admin apagar caixas e o que quiser. deixa reaproveitar sim se não tiver em uso") APAGAR: o lote
        inteiro (as que ninguém usou saem; a usada — com dono — fica, e a resposta diz); um código só (a usada é recusada: quem apaga
        é a caixa); a apagada não vale (buscar, reivindicar); (11/12, item 5 — o dono: "Faz uma nova então") só o número da etiqueta
        que NUNCA foi impressa volta (a do cadastro que não chegou na fila nem na tela do admin: o próximo gerar começa por ela, e o
        lote guarda os números quando não são seguidos); a impressa fica anulada, a numeração não desce, os testes apagados não a
        recomeçam, e o cadastro de antes (os `livres`, o fim que desceu) não sai de novo; o lote apagado some da lista e não reimprime; os tortos;
        ilegível e não gravou não mudam nada; a rota só do admin nas três empresas (401, 403 do estoquista e sem a peça); a tela: o
        🗑️ só na página do admin, o primeiro toque arma, o segundo apaga e a lista volta sem o lote */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-lpn-'));
process.env.GALPAO_LPN_FILE = path.join(tmp, 'lpn.json');
process.env.GALPAO_CARRINHOS_FILE = path.join(tmp, 'carrinhos.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'enderecos.json');
const LPN = require('../lib/galpao-lpn');
const E = require('../lib/checkout/painel/etiqueta-endereco');
const P = require('../lib/galpao-planta');
const tela = require('../lib/checkout/painel/enderecos');
const R = require('../lib/checkout/rotas-enderecos');
const ARQ = process.env.GALPAO_LPN_FILE;
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* (o zxing, o decodificador do ^GFA e o canvas de mentira: os mesmos de scripts/teste-galpao-carrinhos.js) */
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
  for (const [id, v] of [['mTam', '10x15'], ['fTam', '10x15'], ['fUmTam', '10x15'], ['fTipo', 'palete'], ['fLado', 'todos'], ['fCarTam', '10x15'], ['fCxmTam', '10x15']]) el(id).value = v;
  if (opc.admin) el('cxmQuantas').value = '10';
  const resposta = (status, obj) => ({ status, ok: status >= 200 && status < 300, json: async () => obj, text: async () => '' });
  const rotas = Object.assign({
    '/enderecos-planta': () => [200, { ok: true, ruas: P.ruas(), totais: P.totais() }],
    '/enderecos-lista': () => [200, { ok: true, enderecos: [] }],
    '/qz-cert': () => [200, ''],
    '/enderecos-carrinhos': () => [200, { ok: true, carrinhos: [] }],
    '/enderecos-lpn': () => [200, LPN.listar()],
    '/enderecos-lpn-gerar': (p) => { const r = LPN.gerar(Object.assign({}, p.corpo, { quem: 'diego', agora: Date.parse('2026-12-10T15:00:00Z') })); return [r.ok ? 200 : 400, r]; },
    '/enderecos-lpn-lote': (p) => { const r = LPN.lote(Object.assign({}, p.corpo, { marcar: true })); return [r.ok ? 200 : r.st || 400, r]; },
    '/enderecos-lpn-apagar': (p) => { const r = LPN.apagar({ lote: p.corpo.numero }); return [r.ok ? 200 : r.st || 400, r]; },
  }, opc.rotas);
  const fetch = async (url, op) => {
    const caminho = String(url).replace(/^\/[a-z-]+/, '').replace(/\?.*/, '');
    const pedido = { caminho, corpo: op && op.body ? JSON.parse(op.body) : null };
    pedidos.push(pedido);
    const r = (rotas[caminho] || (() => [404, { ok: false, erro: 'sem rota ' + caminho }]))(pedido);
    return resposta(r[0], r[1]);
  };
  /* o desenho deixa no "canvas" qual etiqueta foi; o ZPL carrega isso — dá pra ler, na impressão, o que saiu e em que ordem */
  const Ef = Object.assign({}, E, {
    TAMANHOS: { '10x15': { W: 4, H: 4 }, '10x5': { W: 4, H: 4 }, placa: { W: 4, H: 4 }, '4x2.5': { W: 4, H: 4 } },
    desenhar: (ctx, it, tam) => { ctx.rotulo = 'endereco:' + tam + ':' + it.codigo; }, desenharCaixa: (ctx, it, tam) => { ctx.rotulo = 'caixa:' + tam + ':' + it.codigo; },
    desenharLpn: (ctx, it, tam) => { ctx.rotulo = 'lpn:' + tam + ':' + it.codigo + '/' + it.numero; },
    zplDoCanvas: (ctx) => '^XA' + ctx.rotulo + '^XZ',
  });
  const qz = {
    api: { setPromiseType() {}, setSha256Type() {} }, security: { setCertificatePromise() {}, setSignatureAlgorithm() {}, setSignaturePromise() {} },
    websocket: { isActive: () => true, connect: async () => {} }, printers: { find: async () => ['Zebra ZD220', 'Pequena'] },
    configs: { create: (p) => ({ p }) },
    print: async (cfg, d) => { if (opc.falhaQZ) throw new Error('a impressora não respondeu'); impressos.push(d[0].data); destinos.push(cfg.p); },
  };
  const guardado = Object.assign({ gbkp_printer: 'Zebra ZD220', gbkp_printer_etq: 'Pequena' }, opc.guardado);
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const document = { getElementById: (id) => (ids.has(id) ? el(id) : null), createElement: (t) => new El(t), querySelector: (sel) => (sel === '#cartaEditar' && ids.has('cartaEditar') ? el('cartaEditar') : null), querySelectorAll: () => [], body: new El('body') };
  const caixa = { document, fetch, EtiquetaEndereco: Ef, qz, console, innerWidth: 1280,
    localStorage: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } }, addEventListener() {},
    prompt: () => null, alert() {}, Blob: global.Blob, Response: global.Response, CompressionStream: global.CompressionStream,
    URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} }, Date,
    setTimeout: (f, ms) => { if (!ms) setImmediate(f); return 0; } };
  caixa.window = caixa;
  vm.createContext(caixa);
  const blocos = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  vm.runInContext(blocos.find((b) => b.includes('raiz.MapaGalpao = api')), caixa);
  vm.runInContext(blocos.find((b) => b.includes('raiz.PdfEtiquetas = api')), caixa);
  vm.runInContext(blocos.find((b) => b.includes("const MOD = '")), caixa);
  const saiu = () => impressos.flatMap((z, i) => z.split('\n').map((x) => [destinos[i], x.replace(/^\^XA|\^XZ$/g, '')]));
  const legendas = () => el('previaCxm').filhos.map((f) => f.filhos[1].textContent);
  return { caixa, el, pedidos, saiu, legendas, html, guardado };
}
const folga = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
/* as linhas da lista de lotes, como se lê: "📦 Lote 2 · CXM-000004 a CXM-000005 · 2 etiquetas" */
const linhas = (t) => [...t.el('cxmLista').innerHTML.matchAll(/<span><b>([^<]*)<\/b>((?:(?!<\/span><small)[\s\S])*)<\/span><small/g)].map((m) => m[1] + m[2].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' '));

(async () => {
  /* ═══ A ═══ o código e o cadastro */
  assert.deepStrictEqual([LPN.ler('CXM-000123'), LPN.ler(' cxm-000123 '), LPN.ler('CXM-999999')], [{ numero: 123, codigo: 'CXM-000123' }, { numero: 123, codigo: 'CXM-000123' }, { numero: 999999, codigo: 'CXM-999999' }]);
  for (const ruim of ['000123', '123456', 'CXM-123', 'CXM-0000123', 'CXM-000000', 'CXM000123', 'CXM-00012A', 'CAR-1-07', 'LOC-A-01-01-01', '7891234567895', 'CXM-', '', null, undefined])
    assert.strictEqual(LPN.ler(ruim), null, 'não é caixa master: ' + ruim);
  assert.deepStrictEqual(LPN.listar(), { ok: true, ultimo: 0, lotes: [] }, 'sem arquivo: nenhum lote (não é erro)');
  let g = LPN.gerar({ quantas: 3, quem: 'diego', agora: Date.parse('2026-12-10T12:00:00Z') });
  assert.deepStrictEqual(g, { ok: true, lote: { numero: 1, de: 'CXM-000001', ate: 'CXM-000003', quantas: 3, em: '2026-12-10T12:00:00.000Z', por: 'diego' }, codigos: ['CXM-000001', 'CXM-000002', 'CXM-000003'] });
  g = LPN.gerar({ quantas: '2', quem: 'diego', agora: Date.parse('2026-12-10T13:00:00Z') });
  assert.deepStrictEqual([g.lote.numero, g.codigos], [2, ['CXM-000004', 'CXM-000005']], 'o lote novo continua do último');
  assert.deepStrictEqual(LPN.listar().lotes.map((l) => [l.numero, l.de, l.ate, l.quantas]), [[2, 'CXM-000004', 'CXM-000005', 2], [1, 'CXM-000001', 'CXM-000003', 3]], 'os mais novos primeiro');
  assert.deepStrictEqual(LPN.lote({ numero: 1 }), { ok: true, lote: LPN.listar().lotes[1], codigos: ['CXM-000001', 'CXM-000002', 'CXM-000003'] }, 'imprimir de novo: os mesmos códigos');
  assert.deepStrictEqual([LPN.lote({ numero: 9 }), LPN.lote({ numero: 0 }).ok, LPN.lote({}).ok], [{ ok: false, st: 404, erro: 'o lote 9 não existe' }, false, false]);
  assert.deepStrictEqual([LPN.buscar('cxm-000005'), LPN.buscar('CXM-000006'), LPN.buscar('ABC-1').ok],
    [{ ok: true, caixa: { numero: 5, codigo: 'CXM-000005', dono: null } }, { ok: true, caixa: null, erro: 'CXM-000006 ainda não foi gerada' }, false], 'a caixa bipada: gerada ou não (v144: e de qual empresa — nenhuma, em branco)');
  /* os limites: nada muda */
  const antes = fs.readFileSync(ARQ, 'utf8');
  for (const q of [0, -1, 301, 2.5, 'abc', '', null, undefined, {}]) assert.deepStrictEqual(LPN.gerar({ quantas: q, quem: 'diego' }), { ok: false, erro: 'quantas etiquetas: de 1 a 300 de uma vez' }, 'quantas ' + q);
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antes, 'o recusado não mudou o cadastro');
  assert.strictEqual(LPN.gerar({ quantas: 300, quem: 'diego' }).codigos.length, 300, '300 de uma vez');
  /* a numeração que acaba (999999): não passa, e o que cabe sai */
  { const d = JSON.parse(fs.readFileSync(ARQ, 'utf8')); d.ultimo = 999998; fs.writeFileSync(ARQ, JSON.stringify(d));
    assert.deepStrictEqual(LPN.gerar({ quantas: 2 }), { ok: false, erro: 'a numeração das caixas master acabou (CXM-999999)' });
    assert.deepStrictEqual(LPN.gerar({ quantas: 1 }).codigos, ['CXM-999999']);
    fs.writeFileSync(ARQ, antes); }
  /* arquivo ilegível NÃO é cadastro vazio: senão a numeração recomeçava e repetia etiqueta colada */
  for (const torto of ['{ quebrado', '{"lotes":[]}', '{"ultimo":-1,"lotes":[]}', '{"ultimo":3}', 'null']) {
    fs.writeFileSync(ARQ, torto);
    assert.deepStrictEqual([LPN.listar(), LPN.gerar({ quantas: 1 }), LPN.lote({ numero: 1 }).erro, LPN.buscar('CXM-000001').erro],
      [{ ok: false, erro: 'não consegui ler o cadastro das caixas master' }, { ok: false, erro: 'não consegui ler o cadastro das caixas master — nenhum código foi gerado' },
        'não consegui ler o cadastro das caixas master', 'não consegui ler o cadastro das caixas master'], 'ilegível: ' + torto);
    assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), torto, 'e não apagou: ' + torto);
  }
  fs.writeFileSync(ARQ, antes);
  /* não conseguiu gravar (a pasta virou arquivo): diz, e nada foi gerado */
  { const certo = process.env.GALPAO_LPN_FILE, bloqueio = path.join(tmp, 'bloqueio');
    fs.writeFileSync(bloqueio, 'x'); process.env.GALPAO_LPN_FILE = path.join(bloqueio, 'lpn.json');
    assert.deepStrictEqual(LPN.gerar({ quantas: 1 }), { ok: false, erro: 'não consegui gravar o cadastro das caixas master — nenhum código foi gerado' });
    process.env.GALPAO_LPN_FILE = certo; }
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), antes);

  /* ═══ B ═══ a etiqueta, impressa e lida de volta */
  const ler = leitor();
  for (const tam of ['10x15', '4x2.5']) {
    const T = E.TAMANHOS[tam], ctx = canvasFalso(T.W, T.H), quem = tam + ': ';
    E.desenharLpn(ctx, { numero: 123, codigo: 'CXM-000123' }, tam);
    const z = E.zplDoCanvas(ctx, tam), d = decodificarGFA(z);
    assert.deepStrictEqual(await ler(d.bits, d.W, d.H), ['CXM-000123'], quem + 'o leitor lê o código');
    const tx = ctx.textos.map((t) => t.t);
    assert.ok(['123', 'CAIXA', 'MASTER', 'CXM-000123'].every((t) => tx.includes(t)), quem + 'o número, "CAIXA MASTER" e o código escritos: ' + JSON.stringify(tx));
    for (const t of ctx.textos) assert.ok(t.x0 >= 0 && t.x1 <= T.W && t.y > 0 && t.y <= T.H, quem + 'texto fora da etiqueta: ' + JSON.stringify(t));
    if (tam === '4x2.5') {
      let minX = T.W, maxX = -1;
      for (let y = 0; y < T.H; y++) for (let x = 0; x < T.W; x++) if (d.bits[y * T.W + x]) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
      assert.ok(minX >= 20 && maxX < 304, quem + 'pintou fora da área útil: ' + minX + '…' + maxX);
      for (const t of ctx.textos) assert.ok(t.x0 >= 20 && t.x1 <= 304, quem + 'texto fora da área útil: ' + JSON.stringify(t));
    }
  }
  /* 11/12 (v153) — a da caixa com conteúdo (a fila 🖨️): o SKU, as peças e a posição no lugar do "CAIXA MASTER" — dentro da etiqueta
     (a 4×2,5 na área útil), o SKU comprido diminui e, não cabendo, corta com "…"; o código continua lido */
  for (const tam of ['10x15', '4x2.5']) {
    for (const sku of ['LX80', 'FL-1011-BRANCO-2LAMPS-EXTRA-LONGO-DEMAIS']) {
      const T = E.TAMANHOS[tam], ctx = canvasFalso(T.W, T.H), quem = tam + ' ' + sku + ': ';
      E.desenharLpn(ctx, { numero: 123, codigo: 'CXM-000123', sku, pecas: 12, endereco: 'A-08-05-01' }, tam);
      const d = decodificarGFA(E.zplDoCanvas(ctx, tam)), tx = ctx.textos.map((t) => t.t);
      assert.deepStrictEqual(await ler(d.bits, d.W, d.H), ['CXM-000123'], quem + 'o leitor lê o código');
      const tSku = tx.find((t) => t.startsWith(sku.slice(0, 4)));
      assert.ok(tSku && (tSku === sku || (sku.length > 10 && tSku.endsWith('…') && sku.startsWith(tSku.slice(0, -1)))), quem + 'o SKU: ' + JSON.stringify(tx));
      assert.ok(!tx.includes('MASTER') && tx.includes('123') && tx.includes('CXM-000123') && (tam === '4x2.5' ? tx.includes('12 peças') && tx.includes('A-08-05-01') : tx.includes('12 peças · A-08-05-01')), quem + JSON.stringify(tx));
      for (const t of ctx.textos) assert.ok(t.x0 >= (tam === '4x2.5' ? 20 : 0) && t.x1 <= (tam === '4x2.5' ? 304 : T.W) && t.y > 0 && t.y <= T.H, quem + 'texto fora da etiqueta: ' + JSON.stringify(t));
    }
  }
  /* o número grande (6 dígitos) cabe no bloco */
  { const ctx = canvasFalso(320, 200); E.desenharLpn(ctx, { numero: 999999, codigo: 'CXM-999999' }, '4x2.5');
    const d = decodificarGFA(E.zplDoCanvas(ctx, '4x2.5')), n = ctx.textos.find((t) => t.t === '999999');
    assert.ok(n && n.x0 >= 20 && n.x1 <= 150, 'o número de 6 dígitos dentro do bloco: ' + JSON.stringify(n));
    assert.deepStrictEqual(await ler(d.bits, d.W, d.H), ['CXM-999999']); }

  /* ═══ C ═══ as rotas, nas três empresas — a numeração é UMA do galpão */
  let esperado = LPN.listar().ultimo;
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const marca = require(path.join(raiz, pasta, 'painel-marca.js'));
    const prefixo = '/' + pasta;
    const criar = (extra) => R.criar(Object.assign({ prefixo, marca, readBody: async (req) => { if (req.corpo === 'torto') throw new Error('json'); return req.corpo; }, validarSessao: (c) => (c ? { nome: c } : null),
      json: (res, st, o) => { res.st = st; res.o = JSON.parse(JSON.stringify(o)); }, agora: () => Date.parse('2026-12-10T12:00:00Z') }, extra));
    const comAdmin = criar({ souAdmin: (n) => n === 'diego' }), semPeca = criar({});
    const chama = async (h, method, caminho, cookie, corpo) => {
      const res = { writeHead(st, hd) { this.st = st; this.h = hd; }, end(b) { this.corpo = b; } };
      const tratou = await h({ headers: { cookie }, corpo }, res, new URL('http://x' + prefixo + caminho), method);
      return Object.assign(res, { tratou });
    };
    const q = pasta + ': ';
    let x = await chama(comAdmin, 'GET', '/enderecos-lpn', null);
    assert.deepStrictEqual([x.tratou, x.st], [true, 401], q + 'sem sessão');
    x = await chama(comAdmin, 'GET', '/enderecos-lpn', 'joao');
    assert.deepStrictEqual([x.st, x.o.ok, x.o.ultimo], [200, true, esperado], q + 'o estoquista vê os lotes');
    x = await chama(comAdmin, 'POST', '/enderecos-lpn-gerar', null, { quantas: 5 });
    assert.deepStrictEqual([x.st, LPN.listar().ultimo], [401, esperado], q + 'sem sessão: nada gerado');
    /* (v147 — o dono: "é bom ele conseguir imprimir essas etiquetas de cx master, pq ele q tá na operação, ele q vai medir") quem
       está logado gera — o estoquista, e sem a peça souAdmin também; quem gerou fica no lote */
    x = await chama(comAdmin, 'POST', '/enderecos-lpn-gerar', 'joao', { quantas: 1 });
    assert.deepStrictEqual([x.st, x.o.codigos, x.o.lote.por], [200, [LPN.codigo(esperado + 1)], 'joao'], q + 'o estoquista gera');
    x = await chama(semPeca, 'POST', '/enderecos-lpn-gerar', 'ana', { quantas: 1 });
    assert.deepStrictEqual([x.st, x.o.codigos, x.o.lote.por], [200, [LPN.codigo(esperado + 2)], 'ana'], q + 'sem a peça souAdmin, também');
    esperado += 2;
    x = await chama(comAdmin, 'POST', '/enderecos-lpn-gerar', 'diego', { quantas: 2 });
    assert.deepStrictEqual([x.st, x.o.ok, x.o.codigos, x.o.lote.por, x.o.lote.em, 'st' in x.o], [200, true, [LPN.codigo(esperado + 1), LPN.codigo(esperado + 2)], 'diego', '2026-12-10T12:00:00.000Z', false], q + 'o admin gera — continuando a numeração do galpão');
    esperado += 2;
    const n = x.o.lote.numero;
    x = await chama(semPeca, 'POST', '/enderecos-lpn-lote', 'joao', { numero: n });
    assert.deepStrictEqual([x.st, x.o.codigos], [200, [LPN.codigo(esperado - 1), LPN.codigo(esperado)]], q + 'imprimir de novo: quem está logado');
    x = await chama(comAdmin, 'POST', '/enderecos-lpn-lote', 'joao', { numero: 99999 });
    assert.deepStrictEqual([x.st, x.o], [404, { ok: false, erro: 'o lote 99999 não existe' }], q + 'lote que não existe');
    x = await chama(comAdmin, 'POST', '/enderecos-lpn-gerar', 'diego', { quantas: 0 });
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'quantas etiquetas: de 1 a 300 de uma vez'], q + 'quantas torto');
    x = await chama(comAdmin, 'POST', '/enderecos-lpn-gerar', 'diego', 'torto');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'corpo inválido'], q + 'corpo torto');
    const bom = fs.readFileSync(ARQ, 'utf8'); fs.writeFileSync(ARQ, '{ quebrado');
    x = await chama(comAdmin, 'GET', '/enderecos-lpn', 'joao'); const y = await chama(comAdmin, 'POST', '/enderecos-lpn-gerar', 'diego', { quantas: 1 });
    assert.deepStrictEqual([x.st, y.st, fs.readFileSync(ARQ, 'utf8')], [500, 500, '{ quebrado'], q + 'ilegível: 500, e não apaga');
    fs.writeFileSync(ARQ, bom);
    /* o quadro de gerar só na página do admin */
    const adm = tela.renderizar(marca, { admin: true }), est = tela.renderizar(marca, { admin: false });
    assert.deepStrictEqual([adm.includes('id="cxmQuantas"'), adm.includes('onclick="cxmGerar(this)"'), est.includes('id="cxmQuantas"'), est.includes('cxmGerar(this)'), est.includes('data-painel="cxm"'), est.includes('data-aba="cxm"')],
      [true, true, true, true, true, true], q + 'a aba e o gerar: de todos (v147)');
  }

  /* ═══ D ═══ a tela */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  LPN.gerar({ quantas: 14, quem: 'diego', agora: Date.parse('2026-12-10T12:00:00Z') }); LPN.gerar({ quantas: 1, quem: 'ana', agora: Date.parse('2026-12-10T13:00:00Z') });
  { const t = montar(); await folga();
    assert.deepStrictEqual(linhas(t), ['📦 Lote 2 · CXM-000015 · 1 etiqueta', '📦 Lote 1 · CXM-000001 a CXM-000014 · 14 etiquetas'], 'a lista dos lotes, o mais novo em cima');
    assert.ok(t.el('cxmLista').innerHTML.includes(' · por ana</small>') && t.el('cxmLista').innerHTML.includes('quem gera é o admin') === false, 'quem gerou');
    assert.ok(t.el('cxmLista').innerHTML.includes('<span style="white-space:nowrap">CXM-000001</span> a <span style="white-space:nowrap">CXM-000014</span>'), 'o código não quebra no meio da linha (no celular)');
    assert.ok(/\n  @media \(max-width:600px\)\{\n(?:    [^\n]*\n)*    \.modos \[data-aba="cxm"\]\{display:none\}/.test(t.html), 'a aba 📦 é do notebook: no celular a linha de abas não tem lugar pra mais uma');
    await t.caixa.cxmVer(1);
    assert.deepStrictEqual([t.legendas().length, t.legendas()[0], t.legendas()[11], t.el('msgCxm').textContent], [12, 'CXM-000001', 'CXM-000012', 'Lote 1: 14 etiquetas (prévia das 12 primeiras)'], 'o 👁️ Ver: 12 no máximo');
    const bt = { disabled: false }, vai = t.caixa.cxmImprimir(1, bt);
    assert.strictEqual(bt.disabled, true, 'trava o botão enquanto imprime'); await vai;
    assert.deepStrictEqual([t.saiu().length, t.saiu()[0], t.saiu()[13], bt.disabled, t.el('msgCxm').textContent],
      [14, ['Zebra ZD220', 'lpn:10x15:CXM-000001/1'], ['Zebra ZD220', 'lpn:10x15:CXM-000014/14'], false, '✅ 14 enviada(s) pra Zebra — lote 1'], 'o imprimir de novo: os 14, em ordem, na Zebra das grandes');
    t.el('fCxmTam').value = '4x2.5'; await t.caixa.cxmImprimir(2, null);
    assert.deepStrictEqual(t.saiu()[14], ['Pequena', 'lpn:4x2.5:CXM-000015/15'], 'a 4×2,5 sai na impressora da etiqueta pequena');
    assert.ok(t.html.includes('id="cxmQuantas"') && t.html.includes('onclick="cxmGerar(this)"'), '(v147) o estoquista tem o gerar'); }
  { const t = montar(); await folga();   /* (v147: a página do estoquista gera) */
    t.el('cxmQuantas').value = '3'; const bt = { disabled: false };
    await t.caixa.cxmGerar(bt);
    assert.deepStrictEqual([t.pedidos.find((p) => p.caminho === '/enderecos-lpn-gerar').corpo, t.el('msgCxmAdmin').textContent, linhas(t)[0], t.legendas(), t.saiu().map((s) => s[1]), t.el('msgCxm').textContent, bt.disabled],
      [{ quantas: 3 }, '✅ lote 3 gerado: CXM-000016 a CXM-000018', '📦 Lote 3 · CXM-000016 a CXM-000018 · 3 etiquetas', ['CXM-000016', 'CXM-000017', 'CXM-000018'],
        ['lpn:10x15:CXM-000016/16', 'lpn:10x15:CXM-000017/17', 'lpn:10x15:CXM-000018/18'], '✅ 3 enviada(s) pra Zebra — lote 3 (CXM-000016 a CXM-000018)', false], 'o gerar: manda quantas, mostra o lote e imprime');
    t.el('cxmQuantas').value = '0'; await t.caixa.cxmGerar(bt);
    assert.deepStrictEqual([t.el('msgCxmAdmin').textContent, LPN.listar().ultimo, bt.disabled], ['⚠️ quantas etiquetas: de 1 a 300 de uma vez', 18, false], 'o erro do servidor aparece (e nada gerado)'); }
  { const t = montar({ admin: true, falhaQZ: true }); await folga();
    t.el('cxmQuantas').value = '1'; await t.caixa.cxmGerar({ disabled: false });
    assert.deepStrictEqual([LPN.listar().ultimo, t.el('msgCxm').textContent], [19, '⚠️ o lote 4 foi gerado, mas não imprimiu: a impressora não respondeu — use "Imprimir de novo" no lote'], 'a Zebra falhou: o lote fica, e a tela diz pra imprimir de novo'); }

  /* ═══ E ═══ (v148) o admin apaga — (11/12, item 5: "Faz uma nova então") e só o número de etiqueta que NUNCA foi impressa volta */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  LPN.gerar({ quantas: 5, quem: 'diego' }); LPN.gerar({ quantas: 3, quem: 'diego' });
  assert.deepStrictEqual(LPN.reivindicar({ txt: 'CXM-000002', empresa: 'girassol' }), { ok: true, dono: 'girassol' });
  assert.deepStrictEqual(LPN.apagar({ lote: 1 }), { ok: true, apagadas: ['CXM-000001', 'CXM-000003', 'CXM-000004', 'CXM-000005'], em_uso: ['CXM-000002'], anuladas: ['CXM-000001', 'CXM-000003', 'CXM-000004', 'CXM-000005'] }, 'o lote: a usada fica, as outras saem — e as do admin (impressas ao gerar) ficam anuladas');
  assert.deepStrictEqual(LPN.listar().lotes.map((l) => [l.numero, l.de, l.ate, l.quantas]), [[2, 'CXM-000006', 'CXM-000008', 3], [1, 'CXM-000002', 'CXM-000002', 1]], 'o lote 1 fica só com a usada');
  assert.deepStrictEqual(LPN.lote({ numero: 1 }).codigos, ['CXM-000002'], 'reimprimir o lote: só a que ficou');
  assert.deepStrictEqual([LPN.buscar('CXM-000003'), LPN.reivindicar({ txt: 'CXM-000003', empresa: 'good' })],
    [{ ok: true, caixa: null, apagada: true, erro: 'CXM-000003 foi apagada — esta etiqueta não vale' }, { ok: false, erro: 'CXM-000003 foi apagada — esta etiqueta não vale' }], 'a apagada não vale (nem pra guardar)');
  g = LPN.gerar({ quantas: 2, quem: 'ana', agora: Date.parse('2026-12-10T21:00:00Z') });
  assert.deepStrictEqual([g.codigos, g.lote.de, g.lote.ate, g.lote.quantas, LPN.listar().ultimo], [['CXM-000009', 'CXM-000010'], 'CXM-000009', 'CXM-000010', 2, 10], 'a impressa não volta: o próximo gerar continua do último');
  assert.deepStrictEqual([LPN.buscar('CXM-000003').erro, LPN.buscar('CXM-000001').apagada], ['CXM-000003 foi apagada — esta etiqueta não vale', true], 'a etiqueta velha continua sem valer — não vira a caixa de outro');
  /* o do CADASTRO do 📍 Mapeamento: só vai pra Zebra pela fila — o que não chegou nela nunca foi impresso e volta */
  g = LPN.gerar({ quantas: 3, quem: 'ana', pedido: 'cad-000001', cadastro: true });
  const g2 = LPN.gerar({ quantas: 1, quem: 'ana', cadastro: true });
  assert.deepStrictEqual([g.codigos, g2.codigos, LPN.porNaFila({ codigo: 'CXM-000012', quem: 'ana' }).ok], [['CXM-000011', 'CXM-000012', 'CXM-000013'], ['CXM-000014'], true]);
  assert.deepStrictEqual(LPN.apagar({ lote: g.lote.numero }), { ok: true, apagadas: ['CXM-000011', 'CXM-000012', 'CXM-000013'], em_uso: [], anuladas: ['CXM-000012'] }, 'a que foi pra fila fica anulada; as que nunca saíram voltam');
  assert.deepStrictEqual([LPN.fila().itens.length, LPN.etiqueta('CXM-000012').estado, LPN.buscar('CXM-000011').apagada, LPN.doPedido('cad-000001').codigos], [0, 'fila', true, []], 'a anulada guarda a história; a que volta não vale até voltar');
  assert.deepStrictEqual(LPN.apagar({ lote: g2.lote.numero }), { ok: true, apagadas: ['CXM-000014'], em_uso: [], anuladas: [] }, 'outro apagado que volta: junta com os que já esperavam');
  g = LPN.gerar({ quantas: 3, quem: 'ana' });
  assert.deepStrictEqual([g.codigos, LPN.listar().ultimo, LPN.buscar('CXM-000011').caixa], [['CXM-000011', 'CXM-000013', 'CXM-000014'], 14, { numero: 11, codigo: 'CXM-000011', dono: null }], 'os nunca impressos voltam (do menor) e, acabando eles, os novos; o que voltou vale de novo');
  assert.deepStrictEqual(LPN.apagar({ codigo: 'cxm-000014' }), { ok: true, apagadas: ['CXM-000014'], em_uso: [], anuladas: ['CXM-000014'] }, 'um código só');
  assert.deepStrictEqual([LPN.listar().ultimo, LPN.buscar('CXM-000014').erro, LPN.listar().lotes[0].quantas], [14, 'CXM-000014 foi apagada — esta etiqueta não vale', 2], 'o do fim: a numeração não desce mais');
  assert.deepStrictEqual(LPN.gerar({ quantas: 1 }).codigos, ['CXM-000015'], 'e o próximo sai depois dele');
  /* (item 5) o lote do cadastro que foi pra tela do admin (👁️ Ver / 🖨️ Imprimir de novo) pode ter sido impresso: não volta */
  g = LPN.gerar({ quantas: 2, quem: 'ana', pedido: 'cad-000002', cadastro: true });
  assert.deepStrictEqual([LPN.lote({ numero: g.lote.numero }).ok, LPN.lote({ numero: g.lote.numero, marcar: true }).codigos], [true, ['CXM-000016', 'CXM-000017']]);
  assert.deepStrictEqual(LPN.apagar({ lote: g.lote.numero }).anuladas, ['CXM-000016', 'CXM-000017'], 'mostrado pro admin: anulado');
  assert.deepStrictEqual(LPN.gerar({ quantas: 1 }).codigos, ['CXM-000018']);
  const ant = fs.readFileSync(ARQ, 'utf8');
  for (const [o, r] of [[{ codigo: 'CXM-000002' }, { ok: false, em_uso: true, erro: 'CXM-000002 já foi usada (está na contagem) — quem a apaga é a caixa, na 🔖 Caixas com código' }],
    [{ codigo: 'CXM-000099' }, { ok: false, st: 404, erro: 'CXM-000099 ainda não foi gerada' }], [{ codigo: 'X' }, { ok: false, erro: 'caixa master inválida (ex.: CXM-000123)' }],
    [{ lote: 0 }, { ok: false, erro: 'qual lote? (o número dele)' }], [{ lote: 'abc' }, { ok: false, erro: 'qual lote? (o número dele)' }], [{ lote: 99 }, { ok: false, st: 404, erro: 'o lote 99 não existe' }], [{}, { ok: false, erro: 'caixa master inválida (ex.: CXM-000123)' }]])
    assert.deepStrictEqual(LPN.apagar(o), r, 'recusado: ' + JSON.stringify(o));
  assert.strictEqual(fs.readFileSync(ARQ, 'utf8'), ant, 'o recusado não mudou o cadastro');
  assert.deepStrictEqual(LPN.apagar({ lote: 2 }).apagadas, ['CXM-000006', 'CXM-000007', 'CXM-000008']);
  assert.deepStrictEqual([LPN.apagar({ lote: 2 }), LPN.lote({ numero: 2 }), LPN.listar().lotes.some((l) => l.numero === 2), LPN.apagar({ codigo: 'CXM-000007' }).erro, LPN.apagar({ codigo: 'CXM-000012' }).erro],
    [{ ok: false, st: 404, erro: 'o lote 2 já foi apagado' }, { ok: false, st: 404, erro: 'o lote 2 foi apagado' }, false, 'CXM-000007 já foi apagada', 'CXM-000012 já foi apagada'], 'o lote apagado inteiro: some da lista, não reimprime');
  /* os testes apagados inteiros: a numeração NÃO recomeça (as etiquetas do teste foram impressas) */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  LPN.gerar({ quantas: 10, quem: 'diego' });
  assert.deepStrictEqual(LPN.apagar({ lote: 1 }).anuladas.length, 10);
  assert.deepStrictEqual([LPN.listar(), JSON.parse(fs.readFileSync(ARQ, 'utf8')).reusar], [{ ok: true, ultimo: 10, lotes: [] }, []], 'os testes apagados: a numeração fica');
  g = LPN.gerar({ quantas: 3, quem: 'diego' });
  assert.deepStrictEqual([g.codigos, g.lote.numero, 'nums' in JSON.parse(fs.readFileSync(ARQ, 'utf8')).lotes[1], LPN.buscar('CXM-000001').apagada], [['CXM-000011', 'CXM-000012', 'CXM-000013'], 2, false, true], 'do CXM-000011, numa sequência; a do teste não vale');
  /* o cadastro de ANTES desta versão: os `livres` (podiam estar impressos) não voltam; o fim do lote apagado inteiro de quando a
     numeração descia (o `ultimo` ficou pra trás dele) não sai de novo */
  { const bom = fs.readFileSync(ARQ, 'utf8');
    fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 3, livres: [2], lotes: [{ numero: 1, de: 1, ate: 3, nums: [1, 3] }, { numero: 2, de: 4, ate: 8, nums: [] }] }));
    assert.deepStrictEqual([LPN.buscar('CXM-000002').apagada, LPN.buscar('CXM-000005').erro], [true, 'CXM-000005 ainda não foi gerada']);
    g = LPN.gerar({ quantas: 2 });
    assert.deepStrictEqual([g.codigos, LPN.listar().ultimo, LPN.buscar('CXM-000005').erro, LPN.buscar('CXM-000002').apagada], [['CXM-000009', 'CXM-000010'], 10, 'CXM-000005 foi apagada — esta etiqueta não vale', true], 'de antes: o livre não volta; o gerar pula o que já existiu e o anula');
    fs.writeFileSync(ARQ, bom); }
  /* ilegível e não gravou: nada muda */
  { const bom = fs.readFileSync(ARQ, 'utf8'); fs.writeFileSync(ARQ, '{ quebrado');
    assert.deepStrictEqual([LPN.apagar({ lote: 2 }), fs.readFileSync(ARQ, 'utf8')], [{ ok: false, erro: 'não consegui ler o cadastro das caixas master — nada foi apagado' }, '{ quebrado']);
    fs.writeFileSync(ARQ, bom);
    /* não gravou (o arquivo temporário da troca não pode ser criado: no lugar dele há uma pasta) */
    const tmpTroca = ARQ + '.tmp-' + process.pid; fs.mkdirSync(tmpTroca);
    const r = LPN.apagar({ lote: 2 });
    fs.rmdirSync(tmpTroca);
    assert.deepStrictEqual([r, fs.readFileSync(ARQ, 'utf8')], [{ ok: false, erro: 'não consegui gravar o cadastro das caixas master — nada foi apagado' }, bom], 'não gravou: diz, e nada mudou'); }
  /* a rota: só o admin, nas três empresas */
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const marca = require(path.join(raiz, pasta, 'painel-marca.js')), prefixo = '/' + pasta, q = pasta + ': ';
    const criar = (extra) => R.criar(Object.assign({ prefixo, marca, readBody: async (req) => { if (req.corpo === 'torto') throw new Error('json'); return req.corpo; }, validarSessao: (c) => (c ? { nome: c } : null),
      json: (res, st, o) => { res.st = st; res.o = JSON.parse(JSON.stringify(o)); }, agora: () => Date.parse('2026-12-10T12:00:00Z') }, extra));
    const comAdmin = criar({ souAdmin: (n) => n === 'diego' }), semPeca = criar({});
    const chama = async (h, caminho, cookie, corpo) => { const res = { writeHead() {}, end() {} }; await h({ headers: { cookie }, corpo }, res, new URL('http://x' + prefixo + caminho), 'POST'); return res; };
    const n = LPN.gerar({ quantas: 2, quem: 'diego' }).lote.numero, antes = fs.readFileSync(ARQ, 'utf8');
    let x = await chama(comAdmin, '/enderecos-lpn-apagar', null, { numero: n });
    assert.deepStrictEqual([x.st, fs.readFileSync(ARQ, 'utf8') === antes], [401, true], q + 'sem sessão');
    x = await chama(comAdmin, '/enderecos-lpn-apagar', 'joao', { numero: n });
    assert.deepStrictEqual([x.st, x.o, fs.readFileSync(ARQ, 'utf8') === antes], [403, { ok: false, erro: 'só o admin apaga etiquetas' }, true], q + 'o estoquista não apaga');
    x = await chama(semPeca, '/enderecos-lpn-apagar', 'diego', { numero: n });
    assert.deepStrictEqual([x.st, fs.readFileSync(ARQ, 'utf8') === antes], [403, true], q + 'sem a peça souAdmin, ninguém');
    x = await chama(comAdmin, '/enderecos-lpn-apagar', 'diego', 'torto');
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'corpo inválido'], q + 'corpo torto');
    x = await chama(comAdmin, '/enderecos-lpn-apagar', 'diego', {});
    assert.deepStrictEqual([x.st, x.o.erro], [400, 'qual lote? (o número dele)'], q + 'sem o número');
    x = await chama(comAdmin, '/enderecos-lpn-apagar', 'diego', { numero: 9999 });
    assert.deepStrictEqual([x.st, x.o], [404, { ok: false, erro: 'o lote 9999 não existe' }], q + 'lote que não existe');
    x = await chama(comAdmin, '/enderecos-lpn-apagar', 'diego', { numero: n });
    assert.deepStrictEqual([x.st, x.o.ok, x.o.apagadas.length, x.o.em_uso, 'st' in x.o], [200, true, 2, [], false], q + 'o admin apaga');
    fs.writeFileSync(ARQ, '{ quebrado'); x = await chama(comAdmin, '/enderecos-lpn-apagar', 'diego', { numero: n });
    assert.deepStrictEqual([x.st, fs.readFileSync(ARQ, 'utf8')], [500, '{ quebrado'], q + 'ilegível: 500, e não apaga');
    fs.writeFileSync(ARQ, antes); LPN.apagar({ lote: n });
    /* (item 5) o 👁️ Ver / 🖨️ Imprimir de novo pela rota: o lote do cadastro que foi pra tela não volta (pode ter sido impresso) */
    const cad = LPN.gerar({ quantas: 1, quem: 'ana', cadastro: true }).lote.numero;
    x = await chama(semPeca, '/enderecos-lpn-lote', 'joao', { numero: cad });
    assert.deepStrictEqual([x.st, LPN.apagar({ lote: cad }).anuladas.length], [200, 1], q + 'o lote do cadastro mostrado: anulado');
  }
  /* a tela: o 🗑️ só na página do admin; (v150) ele abre o quadro de confirmar do WMS — só o botão de apagar apaga */
  fs.writeFileSync(ARQ, JSON.stringify({ ultimo: 0, lotes: [] }));
  LPN.gerar({ quantas: 3, quem: 'diego' }); LPN.gerar({ quantas: 2, quem: 'diego' }); LPN.reivindicar({ txt: 'CXM-000002', empresa: 'good' });
  { const t = montar(); await folga();
    assert.strictEqual(t.el('cxmLista').innerHTML.includes('cxmApagar('), false, 'o estoquista não tem o 🗑️'); }
  { const t = montar({ admin: true }); await folga();
    assert.deepStrictEqual([t.el('cxmLista').innerHTML.includes('onclick="cxmApagar(2)">🗑️ Apagar</button>'), t.el('cxmLista').innerHTML.includes('onclick="cxmApagar(1)">🗑️ Apagar</button>')], [true, true], 'o admin tem o 🗑️ em cada lote');
    assert.ok(t.html.includes('<div id="confFundo" class="conf-fundo" hidden><div class="conf-caixa" role="dialog" aria-modal="true" aria-labelledby="confTit" tabindex="-1">') && t.html.includes('<button type="button" id="confSim" class="apaga"></button>')
      && t.html.includes('button.apaga{background:var(--difere);'), 'o quadro de confirmar, fechado, no fundo escurecido, com o botão vermelho');
    { const z = (sel) => Number((t.html.match(new RegExp('\\n\\s*' + sel.replace(/[.[\]]/g, '\\$&') + '\\{[^}]*z-index:(\\d+)')) || [])[1]);
      const zs = [z('.conf-fundo'), z('.instr[open]')];
      assert.ok(zs[0] > zs[1], 'Codex: o quadro fica POR CIMA do 📖 Instruções aberto (z-index ' + zs.join(' > ') + ')'); }
    t.el('confNao').focado = false;
    const apagou = () => t.pedidos.filter((p) => p.caminho === '/enderecos-lpn-apagar').map((p) => p.corpo);
    const quadro = () => [t.el('confFundo').hidden, t.el('confTit').textContent, t.el('confTxt').textContent, t.el('confSim').textContent];
    /* Cancelar: nada */
    let pa = t.caixa.cxmApagar(1); await folga();
    assert.deepStrictEqual([quadro(), t.el('confNao').focado, t.el('wmsPagina').inert, apagou()], [[false, '🗑️ Apagar o lote 1?', 'As etiquetas que ninguém usou deixam de valer — jogue fora as impressas: o número delas não volta (só volta o de etiqueta que nunca foi impressa). As que já estão em caixas ficam.', '🗑️ Apagar o lote 1'], true, true, []],
      'o 🗑️ abre o quadro (o foco no Cancelar; a tela de trás inerte) e ainda não apagou');
    /* Codex: o Tab não sai do quadro — gira entre Cancelar e Apagar (e do texto do quadro, vai pro Cancelar; o Shift+Tab, pro Apagar) */
    { const tab = (alvo, shiftKey) => { let barrou = 0; t.el('confNao').focado = false; t.el('confSim').focado = false;
        t.el('confFundo').ouvintes.keydown({ key: 'Tab', shiftKey: !!shiftKey, target: alvo, preventDefault() { barrou++; } });
        return [t.el('confNao').focado, t.el('confSim').focado, barrou]; };
      assert.deepStrictEqual([tab(t.el('confNao')), tab(t.el('confSim')), tab(t.el('confSim'), true), tab(t.el('confNao'), true), tab(t.el('confTit')), tab(t.el('confTit'), true)],
        [[false, true, 1], [true, false, 1], [true, false, 1], [false, true, 1], [true, false, 1], [false, true, 1]], 'o Tab e o Shift+Tab ficam entre os dois botões do quadro');
      assert.strictEqual(t.el('confFundo').hidden, false, 'o Tab não fecha'); }
    { let feito = false; t.caixa.cxmApagar(2).then(() => { feito = true; }); await folga();
      assert.deepStrictEqual([feito, t.el('confTit').textContent], [true, '🗑️ Apagar o lote 1?'], 'com o quadro aberto, outro 🗑️ não abre outro (nem apaga)'); }
    t.el('confNao').ouvintes.click(); await pa; await folga();
    assert.deepStrictEqual([t.el('confFundo').hidden, t.el('wmsPagina').inert, apagou(), LPN.listar().lotes.length], [true, false, [], 2], 'Cancelar: fecha (a tela de trás volta), e nada apagado');
    /* o foco volta no 🗑️ que abriu o quadro */
    { const bt = t.el('confTxt'); bt.focado = false; t.caixa.document.activeElement = bt;
      pa = t.caixa.cxmApagar(1); await folga(); bt.focado = false; t.el('confNao').ouvintes.click(); await pa;
      delete t.caixa.document.activeElement;
      assert.strictEqual(bt.focado, true, 'fechou: o foco volta em quem abriu o quadro'); }
    /* o toque fora do quadro, e o Esc: nada */
    pa = t.caixa.cxmApagar(1); await folga();
    t.el('confFundo').ouvintes.click({ target: t.el('confTit') }); await folga();
    assert.strictEqual(t.el('confFundo').hidden, false, 'o toque DENTRO do quadro não fecha');
    t.el('confFundo').ouvintes.click({ target: t.el('confFundo') }); await folga();
    assert.strictEqual(t.el('confFundo').hidden, true, 'o toque fora fecha'); await pa;
    pa = t.caixa.cxmApagar(1); await folga();
    t.el('confFundo').ouvintes.keydown({ key: 'a' }); await folga(); assert.strictEqual(t.el('confFundo').hidden, false, 'outra tecla não fecha');
    { let parou = 0; t.el('confFundo').ouvintes.keydown({ key: 'Escape', stopPropagation() { parou++; } });
      await folga(); assert.deepStrictEqual([t.el('confFundo').hidden, parou], [true, 1], 'o Esc fecha (só o quadro: não chega no 📖 Instruções)'); } await pa;
    assert.deepStrictEqual(apagou(), [], 'o toque fora e o Esc fecham sem apagar');
    /* o botão de apagar: apaga */
    pa = t.caixa.cxmApagar(1); await folga(); t.el('confSim').ouvintes.click(); await pa; await folga();
    assert.deepStrictEqual([apagou(), t.el('confFundo').hidden, t.el('msgCxm').textContent, linhas(t)],
      [[{ numero: 1 }], true, '✅ lote 1: 2 etiquetas apagadas — já impressas: o número não volta · 1 em uso ficou (CXM-000002) — essas se apagam na 🔖 Caixas com código',
        ['📦 Lote 2 · CXM-000004 a CXM-000005 · 2 etiquetas', '📦 Lote 1 · CXM-000002 · 1 etiqueta']], 'o botão de apagar apaga: a lista volta, a mensagem diz o que ficou');
    t.el('confSim').ouvintes.click(); await folga();
    assert.strictEqual(apagou().length, 1, 'o botão de apagar com o quadro fechado não apaga de novo');
    { let barrou = 0; t.el('confFundo').ouvintes.keydown({ key: 'Tab', target: t.el('confNao'), preventDefault() { barrou++; } });
      assert.strictEqual(barrou, 0, 'com o quadro fechado, o Tab é o de sempre'); }
    pa = t.caixa.cxmApagar(2); await folga(); assert.strictEqual(t.el('confTit').textContent, '🗑️ Apagar o lote 2?'); t.el('confSim').ouvintes.click(); await pa; await folga();
    assert.deepStrictEqual([t.el('msgCxm').textContent, linhas(t), LPN.listar().ultimo], ['✅ lote 2: 2 etiquetas apagadas — já impressas: o número não volta', ['📦 Lote 1 · CXM-000002 · 1 etiqueta'], 5], 'o lote inteiro some (a numeração não desce: item 5)');
    pa = t.caixa.cxmApagar(1); await folga(); t.el('confSim').ouvintes.click(); await pa; await folga();
    assert.deepStrictEqual(t.el('msgCxm').textContent, 'nada apagado no lote 1 · 1 em uso ficou (CXM-000002) — essas se apagam na 🔖 Caixas com código', 'só a usada: nada apagado');
    /* (item 5) o lote de um cadastro: a que foi pra fila não volta, as outras voltam — a mensagem diz quantas de cada; e uma impressa */
    const c1 = LPN.gerar({ quantas: 3, pedido: 'cad-tela-01', cadastro: true }).lote.numero, c2 = LPN.gerar({ quantas: 1, pedido: 'cad-tela-02', cadastro: true }).lote.numero, c3 = LPN.gerar({ quantas: 1, pedido: 'cad-tela-03', cadastro: true }).lote.numero;
    LPN.porNaFila({ codigo: 'CXM-000006' }); LPN.porNaFila({ codigo: 'CXM-000010' });
    await t.caixa.carregarLotes();
    const apaga = async (n) => { const q = t.caixa.cxmApagar(n); await folga(); t.el('confSim').ouvintes.click(); await q; await folga(); return t.el('msgCxm').textContent; };
    assert.deepStrictEqual([await apaga(c1), await apaga(c2), await apaga(c3)], ['✅ lote ' + c1 + ': 3 etiquetas apagadas — 1 já impressa (o número não volta), 2 voltam pro próximo lote',
      '✅ lote ' + c2 + ': 1 etiqueta apagada — o número volta pro próximo lote', '✅ lote ' + c3 + ': 1 etiqueta apagada — já impressa: o número não volta'], 'a mensagem: as que voltam e as que não'); }

  /* (Codex #1252) a resposta da dúvida vale só pra remessa que a tela mostrou: a velha (outra aba reimprimiu depois) não mexe na nova */
  { const g = LPN.gerar({ quantas: 1 }).codigos[0];
    LPN.porNaFila({ codigo: g });
    const marca = (aba, envio) => { assert.strictEqual(LPN.pegarDaFila({ aba, agora: Date.now() }).ok, true); return LPN.enviarDaFila({ codigos: [g], aba, envio, agora: Date.now() }); };
    assert.deepStrictEqual(marca('aba-um-aaaa', 'env-velha-1').codigos, [g]);
    const vistaVelha = { [g]: 'env-velha-1' };
    LPN.resolverEnvio({ codigos: [g], saiu: false, envios: vistaVelha });   /* a aba A respondeu "não saíram": volta */
    assert.deepStrictEqual(marca('aba-dois-bbbb', 'env-nova-2').codigos, [g], 'outra aba pega e manda a nova remessa');
    assert.deepStrictEqual([LPN.resolverEnvio({ codigos: [g], saiu: false, envios: vistaVelha }).voltaram, LPN.fila().itens[0].envio.id], [0, 'env-nova-2'], 'a resposta velha "não saíram" não solta a nova remessa');
    assert.deepStrictEqual([LPN.resolverEnvio({ codigos: [g], saiu: true, envios: vistaVelha }).tiradas, LPN.fila().itens.length], [0, 1], 'a resposta velha "saíram" não dá baixa na nova');
    assert.strictEqual(LPN.resolverEnvio({ codigos: [g], saiu: true, envios: { [g]: 'env-nova-2' } }).tiradas, 1, 'a resposta da remessa certa vale'); }

  _fim = true;
  console.log('ok — o código de cada caixa master (LPN): o cadastro, a etiqueta lida de volta, as rotas nas três empresas e a tela; (v148) o admin apaga e (item 5) só o número que nunca foi impresso volta');
})().catch((e) => { console.error(e); process.exit(1); });
