'use strict';
/* 30/11 — ENDEREÇOS DO GALPÃO E ETIQUETAS (1º passo da contagem de 01/12). Prova, com as peças de produção:
   A. o endereço: lê A03-2-1 / a03-2-1 / LOC-A03-2-1 / E05-3, recusa o torto; a seta (chão do porta-palete ▼, resto ▲);
   B. a faixa: prédios/níveis/apartamentos, lado par/ímpar, sem apartamento, os erros e o teto do lote;
   C. o cadastro: registra uma vez só (o que já existe fica), lista em ordem, busca; arquivo ilegível NÃO vira vazio (recusa
      e não apaga); o teto do cadastro;
   D. o código de barras (Code 128) é lido pelo zxing de volta — o mesmo leitor que o repo usa nas etiquetas da Shopee;
   E. a imagem → ZPL (^GFA com a compressão ASCII da Zebra) volta idêntica num decodificador INDEPENDENTE (escrito aqui
      pelo manual do ZPL, não pelo código de produção), inclusive linha repetida e cauda de 0/F;
   F. a etiqueta inteira (o desenho de produção num canvas de mentira que pinta retângulos) → ZPL → imagem → o zxing lê
      LOC-A03-2-1 na 10x15 (girada pro rolo), na 10x5 e os 8 códigos da placa de coluna;
   G. a placa: um por prédio, níveis de cima pra baixo, teto de 8 linhas;
   H. as rotas: sem sessão = 401; a tela sai com a marca das três empresas e o desenho da etiqueta inteiro; prévia não
      cadastra, imprimir cadastra; lista e busca; rota desconhecida = 404; fora do prefixo não responde. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-end-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const G = require('../lib/galpao-enderecos');
const E = require('../lib/checkout/painel/etiqueta-endereco');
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

/* decodificador INDEPENDENTE do ^GFA (manual do ZPL II): G..Y=1..19, g..z=20..400, ","=zeros até o fim da linha,
   "!"=F até o fim, ":"=repete a linha anterior */
function decodificarGFA(zpl) {
  const m = /\^PW(\d+)\^LL(\d+).*\^GFA,(\d+),(\d+),(\d+),([^^]*)\^FS/.exec(zpl);
  assert.ok(m, 'ZPL sem ^PW/^LL/^GFA: ' + zpl.slice(0, 80));
  const W = Number(m[1]), H = Number(m[2]), total = Number(m[3]), porLinha = Number(m[5]), dados = m[6];
  assert.strictEqual(Number(m[4]), total); assert.strictEqual(porLinha * 8, W); assert.strictEqual(total, porLinha * H);
  const hexLinha = porLinha * 2, linhas = [];
  let atual = '', cont = 0;
  const fecha = () => { assert.strictEqual(atual.length, hexLinha, 'linha com tamanho errado'); linhas.push(atual); atual = ''; };
  for (const c of dados) {
    if (c >= 'G' && c <= 'Y') { cont += c.charCodeAt(0) - 70; continue; }
    if (c >= 'g' && c <= 'z') { cont += (c.charCodeAt(0) - 102) * 20; continue; }
    if (c === ',') { atual += '0'.repeat(hexLinha - atual.length); fecha(); continue; }
    if (c === '!') { atual += 'F'.repeat(hexLinha - atual.length); fecha(); continue; }
    if (c === ':') { assert.strictEqual(atual, '', '":" no meio da linha'); linhas.push(linhas[linhas.length - 1]); continue; }
    assert.ok(/[0-9A-F]/.test(c), 'caractere estranho no ^GFA: ' + c);
    atual += c.repeat(cont || 1); cont = 0;
    if (atual.length === hexLinha) fecha();
    assert.ok(atual.length < hexLinha, 'linha estourou');
  }
  assert.strictEqual(linhas.length, H, 'número de linhas');
  const bits = new Uint8Array(W * H);
  linhas.forEach((l, y) => { for (let x = 0; x < W; x++) bits[y * W + x] = (parseInt(l[x >> 2], 16) >> (3 - (x & 3))) & 1; });
  return { W, H, bits };
}

/* canvas de mentira: pinta só retângulos (as barras, os blocos); texto e seta não pintam — o que importa aqui é o código */
function canvasFalso(W, H) {
  const px = new Uint8Array(W * H).fill(255);
  let fonte = 10;
  return {
    fillStyle: '#000', textAlign: 'left', textBaseline: 'alphabetic',
    set font(f) { const m = /(\d+)px/.exec(f); fonte = m ? Number(m[1]) : 10; }, get font() { return fonte + 'px x'; },
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, fillText() {},
    measureText(t) { return { width: String(t).length * fonte * 0.62 }; },
    fillRect(x, y, w, h) {
      const v = /^#(fff|ffffff)$/i.test(this.fillStyle) ? 255 : 0;
      for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(H, Math.floor(y + h)); yy++)
        for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(W, Math.floor(x + w)); xx++) px[yy * W + xx] = v;
    },
    getImageData(x, y, w, h) { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = px[i]; d[i * 4 + 3] = 255; } return { data: d }; },
  };
}

(async () => {
  /* ═══ A ═══ */
  assert.deepStrictEqual(G.ler('A03-2-1'), { rua: 'A', predio: 3, nivel: 2, apto: 1, codigo: 'A03-2-1' });
  assert.deepStrictEqual(G.ler(' loc-a03-2-1 '), { rua: 'A', predio: 3, nivel: 2, apto: 1, codigo: 'A03-2-1' });
  assert.deepStrictEqual(G.ler('E05-3'), { rua: 'E', predio: 5, nivel: 3, apto: null, codigo: 'E05-3' });
  assert.deepStrictEqual(G.ler('AB99-0-9').codigo, 'AB99-0-9');
  for (const x of ['A3-2-1', 'A00-1', 'ABC01-1', 'A01-10', 'A01-1-0', 'A01-1-10', '1A01-1', 'A01 1', '', null, 'LOC-', 'A01-1-1-1'])
    assert.strictEqual(G.ler(x), null, 'devia recusar ' + JSON.stringify(x));
  assert.strictEqual(G.codigoBarras('a03-2-1'), 'LOC-A03-2-1'); assert.strictEqual(G.codigoBarras('torto'), null);
  assert.deepStrictEqual([G.seta('palete', 0), G.seta('palete', 1), G.seta('estante', 0), G.seta('estante', 3)], ['baixo', 'cima', 'cima', 'cima']);

  /* ═══ B ═══ */
  let f = G.gerarFaixa({ tipo: 'palete', rua: 'a', predioDe: 3, predioAte: 4, nivelDe: 0, nivelAte: 1, aptos: 2 });
  assert.deepStrictEqual(f.enderecos.map((e) => e.codigo), ['A03-0-1', 'A03-0-2', 'A03-1-1', 'A03-1-2', 'A04-0-1', 'A04-0-2', 'A04-1-1', 'A04-1-2']);
  assert.deepStrictEqual(f.enderecos.map((e) => e.seta), ['baixo', 'baixo', 'cima', 'cima', 'baixo', 'baixo', 'cima', 'cima']);
  assert.ok(f.enderecos.every((e) => e.tipo === 'palete'));
  f = G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: '1', predioAte: '5', lado: 'impar', nivelDe: '1', nivelAte: '1', aptos: '' });
  assert.deepStrictEqual(f.enderecos.map((e) => e.codigo), ['E01-1', 'E03-1', 'E05-1']);
  assert.deepStrictEqual(G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 1, predioAte: 4, lado: 'par', nivelDe: 2 }).enderecos.map((e) => e.codigo), ['E02-2', 'E04-2'], 'sem "até" = só aquele');
  const erro = (o) => G.gerarFaixa(o).erro;
  assert.ok(/porta-palete ou estante/.test(erro({ tipo: 'x', rua: 'A', predioDe: 1, nivelDe: 0 })));
  assert.ok(/1 ou 2 letras/.test(erro({ tipo: 'palete', rua: 'A1', predioDe: 1, nivelDe: 0 })));
  assert.ok(/prédio de 01 a 99/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 5, predioAte: 2, nivelDe: 0 })));
  assert.ok(/prédio de 01 a 99/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 0, nivelDe: 0 })));
  assert.ok(/nível de 0/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 3, nivelAte: 1 })));
  assert.ok(/nível de 0/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 0, nivelAte: 10 })));
  assert.ok(/apartamentos/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 0, aptos: 10 })));
  assert.ok(/nenhum endereço/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 2, lado: 'impar', nivelDe: 0 })));
  assert.ok(/mais de 400/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, predioAte: 99, nivelDe: 0, nivelAte: 9, aptos: 1 })), 'teto do lote');
  assert.strictEqual(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, predioAte: 40, nivelDe: 0, nivelAte: 4, aptos: 2 }).enderecos.length, 400, '400 cabe');

  /* ═══ C ═══ */
  assert.deepStrictEqual(G.listar(), { ok: true, enderecos: [] }, 'sem arquivo = cadastro vazio');
  const f1 = G.gerarFaixa({ tipo: 'palete', rua: 'B', predioDe: 2, predioAte: 1 + 1, nivelDe: 0, nivelAte: 1, aptos: 1 }).enderecos;
  assert.deepStrictEqual(G.registrar(f1, 'joao', Date.parse('2026-12-01T10:00:00Z')), { ok: true, novos: 2, ja: 0 });
  const f2 = G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 0, nivelAte: 1, aptos: 1 }).enderecos.concat(f1);
  assert.deepStrictEqual(G.registrar(f2, 'maria'), { ok: true, novos: 2, ja: 2 }, 'o que já existe fica');
  const l = G.listar();
  assert.deepStrictEqual(l.enderecos.map((e) => e.codigo), ['A01-0-1', 'A01-1-1', 'B02-0-1', 'B02-1-1'], 'em ordem de rua/prédio/nível');
  assert.strictEqual(l.enderecos.find((e) => e.codigo === 'B02-0-1').criado_por, 'joao', 'quem cadastrou primeiro fica');
  assert.strictEqual(l.enderecos.find((e) => e.codigo === 'B02-0-1').criado_em, '2026-12-01T10:00:00.000Z');
  assert.deepStrictEqual(G.listar('b').enderecos.map((e) => e.codigo), ['B02-0-1', 'B02-1-1']);
  assert.deepStrictEqual([G.buscar('loc-a01-1-1').endereco.codigo, G.buscar('A01-1-1').endereco.seta, G.buscar('A01-0-1').endereco.seta], ['A01-1-1', 'cima', 'baixo']);
  assert.deepStrictEqual(G.buscar('Z09-9'), { ok: true, endereco: null, codigo: 'Z09-9' });
  assert.deepStrictEqual(G.buscar('torto'), { ok: false, erro: 'endereço inválido (ex.: A03-2-1)' });
  const antes = fs.readFileSync(process.env.GALPAO_ENDERECOS_FILE, 'utf8');
  fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, '{quebrado');
  assert.deepStrictEqual(G.registrar(f1, 'x'), { ok: false, erro: 'não consegui ler o cadastro de endereços — nada foi gravado' }, 'ilegível não vira vazio');
  assert.strictEqual(fs.readFileSync(process.env.GALPAO_ENDERECOS_FILE, 'utf8'), '{quebrado', 'e não apaga o que estava lá');
  assert.strictEqual(G.listar().ok, false); assert.strictEqual(G.buscar('A01-1-1').ok, false);
  fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, antes);
  { const cheio = { enderecos: {} };
    for (let i = 0; i < G.MAX_TOTAL; i++) cheio.enderecos['X' + i] = { codigo: 'X' + i };
    const salvo = fs.readFileSync(process.env.GALPAO_ENDERECOS_FILE, 'utf8');
    fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, JSON.stringify(cheio));
    assert.ok(/limite/.test(G.registrar([{ codigo: 'C01-1', tipo: 'estante' }], 'x').erro), 'teto do cadastro');
    fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, salvo); }

  /* a estrutura não muda por cima do que já foi colado (Codex #1019): prédio é palete OU estante; nível com OU sem apto */
  { const arq = process.env.GALPAO_ENDERECOS_FILE, salvo = fs.readFileSync(arq, 'utf8');
    const est = G.gerarFaixa({ tipo: 'estante', rua: 'A', predioDe: 1, nivelDe: 0, nivelAte: 1, aptos: 1 }).enderecos;   /* A01 é palete */
    const r = G.registrar(est, 'x');
    assert.deepStrictEqual([r.ok, r.conflitos], [false, ['o prédio A01 já está cadastrado como PORTA-PALETE']], 'tipo trocado no mesmo prédio');
    assert.ok(/nada foi impresso nem cadastrado/.test(r.erro), r.erro);
    assert.strictEqual(fs.readFileSync(arq, 'utf8'), salvo, 'a recusa não grava nada');
    assert.deepStrictEqual(G.conferir(est).conflitos, r.conflitos, 'a prévia recusa igual');
    /* um nível NOVO do mesmo prédio, de outro tipo, também é conflito (a placa da coluna é de um tipo só) */
    assert.deepStrictEqual(G.conferir(G.gerarFaixa({ tipo: 'estante', rua: 'A', predioDe: 1, nivelDe: 5 }).enderecos).conflitos, ['o prédio A01 já está cadastrado como PORTA-PALETE']);
    /* faixa mista: o prédio que bate também NÃO entra — tudo ou nada */
    const mista = G.gerarFaixa({ tipo: 'estante', rua: 'A', predioDe: 1, predioAte: 2, nivelDe: 0, aptos: 1 }).enderecos;
    assert.strictEqual(G.registrar(mista, 'x').ok, false);
    assert.strictEqual(G.buscar('A02-0-1').endereco, null, 'nada da faixa mista foi cadastrado');
    /* nível COM apartamento cadastrado → o mesmo nível SEM é recusado, e vice-versa */
    assert.deepStrictEqual(G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1 }).enderecos, 'x').conflitos, ['o nível A01-1 já está cadastrado COM apartamentos']);
    assert.deepStrictEqual(G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'B', predioDe: 5, nivelDe: 2 }).enderecos, 'x'), { ok: true, novos: 1, ja: 0 });
    assert.deepStrictEqual(G.conferir(G.gerarFaixa({ tipo: 'palete', rua: 'B', predioDe: 5, nivelDe: 2, aptos: 2 }).enderecos).conflitos, ['o nível B05-2 já está cadastrado SEM apartamentos']);
    /* o que é coerente passa: outro nível do mesmo prédio e mesmo tipo, com apto; e a mesma faixa de novo */
    assert.deepStrictEqual(G.conferir(G.gerarFaixa({ tipo: 'palete', rua: 'B', predioDe: 5, nivelDe: 3, aptos: 2 }).enderecos), { ok: true });
    assert.deepStrictEqual(G.conferir(f2), { ok: true });
    /* muitos conflitos: a mensagem mostra 5 e conta o resto */
    const sete = { enderecos: {} };
    for (let p = 1; p <= 7; p++) { const c = 'K0' + p + '-0-1'; sete.enderecos[c] = { codigo: c, rua: 'K', predio: p, nivel: 0, apto: 1, tipo: 'palete' }; }
    fs.writeFileSync(arq, JSON.stringify(sete));
    const c7 = G.conferir(G.gerarFaixa({ tipo: 'estante', rua: 'K', predioDe: 1, predioAte: 7, nivelDe: 0, aptos: 1 }).enderecos);
    assert.deepStrictEqual([c7.conflitos.length, /K05.*\(e mais 2\)/.test(c7.erro), /K06/.test(c7.erro)], [7, true, false], c7.erro);
    fs.writeFileSync(arq, '{quebrado');
    assert.deepStrictEqual(G.conferir(f2), { ok: false, erro: 'não consegui ler o cadastro de endereços' }, 'ilegível na prévia');
    fs.writeFileSync(arq, salvo); }

  /* ═══ D ═══ */
  const ler = leitor();
  for (const t of ['LOC-A03-2-1', 'LOC-E05-3', 'LOC-AB99-0-9', 'LOC-Z01-9-9']) {
    const mods = E.code128(t), mod = 3, W = (mods.length + 20) * mod, H = 60, bits = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let i = 0; i < mods.length; i++) if (mods[i] === '1') for (let k = 0; k < mod; k++) bits[y * W + (10 + i) * mod + k] = 1;
    assert.deepStrictEqual(await ler(bits, W, H), [t], 'o zxing não leu ' + t);
  }
  assert.throws(() => E.code128(''), /vazio/); assert.throws(() => E.code128('é'), /fora do conjunto/);
  assert.deepStrictEqual([E.contagem(1), E.contagem(19), E.contagem(20), E.contagem(25), E.contagem(200), E.contagem(400), E.contagem(419)], ['G', 'Y', 'g', 'gK', 'p', 'z', 'zY']);

  /* ═══ E ═══ */
  { const W = 64, H = 9, bits = new Uint8Array(W * H);
    for (let x = 0; x < 64; x++) { bits[x] = x % 3 === 0 ? 1 : 0; bits[W + x] = 1; bits[2 * W + x] = x < 20 ? 1 : 0; bits[3 * W + x] = x >= 40 ? 1 : 0; }
    for (let x = 0; x < 64; x++) { bits[4 * W + x] = bits[3 * W + x]; bits[5 * W + x] = bits[3 * W + x]; }   /* linhas repetidas */
    for (let x = 0; x < 64; x++) bits[7 * W + x] = (x * 7919) % 5 < 2 ? 1 : 0;                              /* 6 em branco, 7 ruído, 8 em branco */
    const z = E.zplDeBits(bits, W, H);
    assert.ok(/^\^XA\^PW64\^LL9\^LH0,0\^FO0,0\^GFA,72,72,8,/.test(z) && /\^FS\^XZ$/.test(z), z);
    assert.ok(z.includes(':') && z.includes(',') && z.includes('!'), 'usa repetição de linha e as caudas: ' + z);
    const d = decodificarGFA(z);
    assert.deepStrictEqual(Array.from(d.bits), Array.from(bits), 'a imagem não voltou igual'); }
  assert.throws(() => E.zplDeBits(new Uint8Array(10), 10, 1), /múltiplo de 8/);
  { const W = 3, H = 2, b = Uint8Array.from([1, 0, 0, 0, 0, 1]);   /* 1 0 0 / 0 0 1 */
    assert.deepStrictEqual(Array.from(E.girar(b, W, H)), [0, 1, 0, 0, 1, 0], 'giro de 90° horário'); }

  /* ═══ F ═══ */
  const pal = { codigo: 'A03-2-1', rua: 'A', predio: 3, nivel: 2, apto: 1, tipo: 'palete', seta: 'cima' };
  for (const [tam, it, rolo] of [['10x15', pal, [800, 1200]], ['10x5', Object.assign({}, pal, { codigo: 'E05-3-2', rua: 'E', predio: 5, nivel: 3, apto: 2, tipo: 'estante' }), [800, 400]]]) {
    const T = E.TAMANHOS[tam], ctx = canvasFalso(T.W, T.H);
    E.desenhar(ctx, it, tam);
    const z = E.zplDoCanvas(ctx, tam), d = decodificarGFA(z);
    assert.deepStrictEqual([d.W, d.H], rolo, tam + ': tamanho no rolo (100 mm = 800 pontos de largura)');
    assert.ok(z.length < 60000, tam + ': ZPL grande demais (' + z.length + ')');
    assert.deepStrictEqual(await ler(d.bits, d.W, d.H), ['LOC-' + it.codigo], tam + ': o código da etiqueta impressa não lê');
  }
  { const fx = G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 3, nivelDe: 0, nivelAte: 3, aptos: 2 }).enderecos;
    const pl = E.agruparPlacas(fx).placas[0], ctx = canvasFalso(800, 1200);
    E.desenharPlaca(ctx, pl);
    const d = decodificarGFA(E.zplDoCanvas(ctx, 'placa'));
    assert.deepStrictEqual([d.W, d.H], [800, 1200]);
    assert.deepStrictEqual(await ler(d.bits, d.W, d.H), fx.map((e) => 'LOC-' + e.codigo).sort(), 'a placa tem que ler os 8 endereços'); }

  /* ═══ G ═══ */
  { const fx = G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 3, predioAte: 4, nivelDe: 0, nivelAte: 1, aptos: 2 }).enderecos;
    const g = E.agruparPlacas(fx);
    assert.deepStrictEqual(g.placas.map((p) => [p.codigo, p.niveis.map((n) => [n.nivel, n.seta, n.codigos])]),
      [['A03', [[1, 'cima', ['A03-1-1', 'A03-1-2']], [0, 'baixo', ['A03-0-1', 'A03-0-2']]]], ['A04', [[1, 'cima', ['A04-1-1', 'A04-1-2']], [0, 'baixo', ['A04-0-1', 'A04-0-2']]]]]);
    assert.ok(g.placas.every((p) => p.parte === 1 && p.partes === 1));
    /* estante de 6 prateleiras com 5 divisórias = 30 endereços: sai em 4 partes de até 8 linhas, de cima pra baixo */
    const est = G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 5, nivelDe: 1, nivelAte: 6, aptos: 5 }).enderecos;
    const ge = E.agruparPlacas(est).placas;
    assert.deepStrictEqual(ge.map((p) => [p.parte, p.partes, p.niveis.reduce((s, n) => s + n.codigos.length, 0)]), [[1, 4, 8], [2, 4, 8], [3, 4, 8], [4, 4, 6]], 'as partes');
    assert.deepStrictEqual(ge[0].niveis.map((n) => [n.nivel, n.codigos]), [[6, ['E05-6-1', 'E05-6-2', 'E05-6-3', 'E05-6-4', 'E05-6-5']], [5, ['E05-5-1', 'E05-5-2', 'E05-5-3']]]);
    assert.deepStrictEqual(ge.flatMap((p) => p.niveis.flatMap((n) => n.codigos)).sort(), est.map((e) => e.codigo).sort(), 'nenhum endereço some nem repete');
    { const ctx = canvasFalso(800, 1200); E.desenharPlaca(ctx, ge[3]); const d = decodificarGFA(E.zplDoCanvas(ctx, 'placa'));
      assert.deepStrictEqual(await ler(d.bits, d.W, d.H), ge[3].niveis.flatMap((n) => n.codigos).map((c) => 'LOC-' + c).sort(), 'a parte 4 lê os seus 6'); }
    /* estante só por prateleira (sem divisória): 6 prateleiras = 1 placa */
    const so = E.agruparPlacas(G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 1, nivelDe: 1, nivelAte: 6, aptos: 0 }).enderecos).placas;
    assert.deepStrictEqual([so.length, so[0].niveis.length, so[0].partes], [1, 6, 1]); }

  /* ═══ H ═══ */
  const R = require('../lib/checkout/rotas-enderecos');
  assert.throws(() => R.criar({ prefixo: '/x' }), /falta json/);
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const marca = require(path.join(raiz, pasta, 'painel-marca.js'));
    const prefixo = '/' + pasta;
    const r = R.criar({ prefixo, marca, readBody: async (req) => req.corpo, validarSessao: (c) => (c === 'ok' ? { nome: 'joao' } : null),
      json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => Date.parse('2026-12-01T12:00:00Z') });
    const chama = async (method, caminho, cookie, corpo) => {
      const res = { writeHead(st, h) { this.st = st; this.h = h; }, end(b) { this.corpo = b; } };
      const u = new URL('http://x' + caminho);
      const tratou = await r({ headers: { cookie }, corpo }, res, u, method);
      return Object.assign(res, { tratou });
    };
    let x = await chama('GET', prefixo + '/enderecos', null);
    assert.deepStrictEqual([x.tratou, x.st, x.o && x.o.erro], [true, 401, 'precisa estar logado'], pasta + ': sem sessão');
    x = await chama('GET', prefixo + '/enderecos', 'ok');
    assert.strictEqual(x.st, 200);
    assert.ok(x.corpo.includes("const MOD = '" + prefixo + "'") && x.corpo.includes(marca.NOME) && !/\{\{[A-Z_]+\}\}/.test(x.corpo), pasta + ': a tela com a marca');
    assert.strictEqual(x.corpo.split('raiz.EtiquetaEndereco = api').length - 1, 1, pasta + ': o desenho da etiqueta entra uma vez');
    assert.ok(x.corpo.includes(fs.readFileSync(path.join(raiz, 'lib/checkout/painel/etiqueta-endereco.js'), 'utf8')), pasta + ': o desenho é o arquivo de produção inteiro');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { faixa: { tipo: 'palete', rua: 'C', predioDe: 1, nivelDe: 0, aptos: 1 } });
    assert.deepStrictEqual([x.st, x.o.enderecos.map((e) => e.codigo), 'novos' in x.o], [200, ['C01-0-1'], false], pasta + ': prévia não cadastra');
    if (pasta === 'girassol-backup-offline') assert.strictEqual(G.buscar('C01-0-1').endereco, null, 'a prévia não cadastra');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { registrar: true, faixa: { tipo: 'palete', rua: 'C', predioDe: 1, nivelDe: 0, aptos: 1 } });
    assert.deepStrictEqual([x.st, x.o.novos + x.o.ja, G.buscar('C01-0-1').endereco.criado_por], [200, 1, 'joao'], pasta + ': imprimir cadastra');
    /* C01 está colado como porta-palete: gerar como estante é recusado já na prévia, e o imprimir não cadastra nem devolve o que imprimir */
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { faixa: { tipo: 'estante', rua: 'C', predioDe: 1, nivelDe: 0, aptos: 1 } });
    assert.deepStrictEqual([x.st, x.o.conflitos, 'enderecos' in x.o], [409, ['o prédio C01 já está cadastrado como PORTA-PALETE'], false], pasta + ': a prévia já recusa o conflito');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { registrar: true, faixa: { tipo: 'estante', rua: 'C', predioDe: 1, nivelDe: 0, aptos: 1 } });
    assert.deepStrictEqual([x.st, x.o.conflitos, 'enderecos' in x.o, G.buscar('C01-0-1').endereco.tipo], [409, ['o prédio C01 já está cadastrado como PORTA-PALETE'], false, 'palete'], pasta + ': e o imprimir também');
    if (pasta === 'girassol-backup-offline') {
      const arq = process.env.GALPAO_ENDERECOS_FILE, salvo = fs.readFileSync(arq, 'utf8');
      fs.writeFileSync(arq, '{quebrado');
      x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { faixa: { tipo: 'palete', rua: 'C', predioDe: 1, nivelDe: 0, aptos: 1 } });
      assert.deepStrictEqual([x.st, x.o.erro], [500, 'não consegui ler o cadastro de endereços'], 'cadastro ilegível na prévia é 500, não "pode imprimir"');
      fs.writeFileSync(arq, salvo);
    }
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { registrar: true, faixa: { tipo: 'palete', rua: '9' } });
    assert.deepStrictEqual([x.st, /letras/.test(x.o.erro)], [400, true]);
    x = await chama('GET', prefixo + '/enderecos-lista?rua=c', 'ok');
    assert.deepStrictEqual(x.o.enderecos.map((e) => e.codigo), ['C01-0-1']);
    x = await chama('GET', prefixo + '/enderecos-ver?codigo=LOC-C01-0-1', 'ok');
    assert.deepStrictEqual([x.st, x.o.endereco.codigo, x.o.endereco.seta], [200, 'C01-0-1', 'baixo']);
    x = await chama('GET', prefixo + '/enderecos-ver?codigo=xx', 'ok');
    assert.strictEqual(x.st, 400);
    x = await chama('GET', prefixo + '/enderecos-nada', 'ok');
    assert.strictEqual(x.st, 404);
    x = await chama('GET', prefixo + '/contagem', 'ok');
    assert.strictEqual(x.tratou, false, 'fora das rotas de endereço não responde');
  }
  /* montada na peça de rotas das três empresas, e a barra leva cada uma pra tela DELA */
  const ro = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(/require\('\.\/rotas-enderecos'\)\.criar\(\{ prefixo, json, readBody, validarSessao, marca, souAdmin: _souAdminGalpao \}\)/.test(ro) && ro.includes('if (await _rotasEnderecos(req, res, urlObj, method)) return true;'), 'as rotas de endereço não estão montadas');

  /* ═══ 30/11 — OS ATALHOS entre as telas da contagem (o dono: "precisam de um botão atalho pra ficar fácil de ir de uma
     pra outra, interligado"): a fileira nas três telas; ✅ Aprovar só pra admin, decidido pelo servidor ═══ */
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    const hrefs = (h) => [...h.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
    const atual = (h) => (/<span aria-current="page"[^>]*>([^<]+)<\/span>/.exec(h) || [])[1];
    let h = A.html('/girassol-backup-offline', 'localizacao', false);
    assert.deepStrictEqual([hrefs(h), atual(h)], [['/girassol-backup-offline/painel', '/girassol-backup-offline/enderecos'], '📍 Localização'], 'estoquista: Painel e Endereços, a Localização destacada, sem Aprovar');
    h = A.html('/amb-checkout-offline', 'enderecos', true);
    assert.deepStrictEqual([hrefs(h), atual(h)], [['/amb-checkout-offline/painel', '/amb-checkout-offline/localizacao', '/amb-checkout-offline/galpao-aprovar'], '🏷️ Endereços'], 'admin: com o ✅ Aprovar');
    assert.deepStrictEqual(hrefs(A.html('/x', 'enderecos', 'sim')).includes('/x/galpao-aprovar'), false, 'admin só com true de verdade');
    assert.throws(() => A.html('javascript:x', 'enderecos', true), /prefixo inválido/);
    /* nas três telas, com a marca de cada empresa */
    for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
      const mk = require(path.join(raiz, pasta, 'painel-marca.js')), P = '/' + pasta;
      const telas = { enderecos: require('../lib/checkout/painel/enderecos'), localizacao: require('../lib/checkout/painel/localizacao') };
      for (const nome of Object.keys(telas)) {
        const est = telas[nome].renderizar(mk), adm = telas[nome].renderizar(mk, { admin: true });
        assert.ok(!est.includes('galpao-aprovar') && est.includes('<nav class="atalhos"') && hrefs(est).includes(P + '/painel'), pasta + ' ' + nome + ': a tela do estoquista leva o Aprovar ou ficou sem atalho');
        assert.ok(hrefs(adm).includes(P + '/galpao-aprovar') && !/\{\{[A-Z_]+\}\}/.test(adm), pasta + ' ' + nome + ': a do admin sem o Aprovar');
      }
      const ap = require('../lib/checkout/painel/galpao-aprovar').renderizar(mk);
      assert.deepStrictEqual([hrefs(ap.slice(ap.indexOf('<nav class="atalhos"'), ap.indexOf('</nav>'))), atual(ap)], [[P + '/painel', P + '/enderecos', P + '/localizacao'], '✅ Aprovar contagem'], pasta + ': a aprovação leva pras outras');
    }
    /* a rota decide pela SESSÃO: o estoquista nem recebe o link; sem a peça souAdmin, ninguém */
    const Rl = require('../lib/checkout/rotas-galpao-local');
    for (const [nome, criar, caminho] of [['endereços', (c) => R.criar(c), '/enderecos'], ['localização', (c) => Rl.criar(Object.assign({ readJson: () => ({}), CACHE_DIR: tmp, MANIFEST_FILE: '/x', CONFERIDOS_FILE: '/x' }, c)), '/localizacao']]) {
      const base = { prefixo: '/g', marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), json: () => {}, readBody: async () => ({}), validarSessao: (c) => c };
      const pagina = async (h, quem) => { const res = { writeHead() {}, end(b) { this.corpo = b; } }; await h({ headers: { cookie: quem } }, res, new URL('http://x/g' + caminho), 'GET'); return res.corpo; };
      const comPeca = criar(Object.assign({ souAdmin: (n) => n === 'diego' }, base)), semPeca = criar(base);
      assert.deepStrictEqual([(await pagina(comPeca, 'joao')).includes('galpao-aprovar'), (await pagina(comPeca, 'diego')).includes('/girassol-backup-offline/galpao-aprovar'), (await pagina(semPeca, 'diego')).includes('galpao-aprovar')],
        [false, true, false], nome + ': o Aprovar nos atalhos tem que seguir a sessão');
    }
    /* a peça do rotas-operacao: a regra da aprovação (lista de admins vazia = ninguém) */
    const kE = require.resolve('../lib/checkout/rotas-enderecos'), salvo = require.cache[kE], recebeu = [];
    require.cache[kE] = { id: kE, filename: kE, loaded: true, exports: { criar: (cfg) => { recebeu.push(cfg); return async () => false; } } };
    delete require.cache[require.resolve('../lib/checkout/rotas-operacao')];
    try {
      const { criar, PECAS } = require('../lib/checkout/rotas-operacao');
      for (const admins of [[], ['diego']]) {
        const Pc = {}; for (const n of PECAS) Pc[n] = () => {};
        Object.assign(Pc, { tag: 'T', marca: {}, PAUSA_MS: 7, CACHE_DIR: tmp, locCache: {}, MANIFEST_FILE: '/x', CONFERIDOS_FILE: '/x', statusValores: {}, statusDetalhes: {}, statusMlSync: {},
          ehAdmin: () => true, lerAdmins: () => admins });
        criar('girassol', Pc);
      }
    } finally { require.cache[kE] = salvo; delete require.cache[require.resolve('../lib/checkout/rotas-operacao')]; }
    assert.deepStrictEqual(recebeu.map((c) => [c.souAdmin('diego'), c.souAdmin('')]), [[false, false], [true, true]], 'lista de admins vazia: ninguém leva o Aprovar (ehAdmin sozinho libera todo mundo)');
    assert.ok(/souAdmin: _souAdminGalpao,\n  \}\);/.test(ro), 'a Localização recebe a mesma regra');
  }
  const nav = fs.readFileSync(path.join(raiz, 'public/comum/nav.js'), 'utf8');
  const ie = nav.slice(nav.indexOf('function itensEstoque'), nav.indexOf('function itensDevolucoes'));
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline'])
    assert.ok(new RegExp("indexOf\\('/" + pasta + "'\\) === 0\\) return \\[\\[[^\\n]*\\['🏷️ Endereços e etiquetas', '/" + pasta + "/enderecos'\\][,\\]]").test(ie), 'a barra de ' + pasta + ' não leva pros endereços DELA');
  _fim = true;
  console.log('ok — endereços do galpão: Rua-Prédio-Nível-Apto, faixa e cadastro sem duplicar nem apagar; etiqueta 10x15/10x5 e placa de coluna desenhadas, viram ZPL que volta idêntico e o zxing lê o LOC- de cada uma; rotas com sessão nas três empresas');
})().catch((e) => { console.error(e); process.exit(1); });
