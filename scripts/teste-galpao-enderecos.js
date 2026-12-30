'use strict';
/* 30/11 — ENDEREÇOS DO GALPÃO E ETIQUETAS (1º passo da contagem de 01/12). Prova, com as peças de produção:
   A. o endereço (30/11: A-03-02-01 — o dono escolheu o formato de 4 partes com hífen, nível 01 = o mais baixo em tudo,
      sempre com apartamento): lê A-03-02-01 / a-3-2-1 / LOC-A-03-02-01, recusa o torto E o formato antigo (A03-2-1, cujo
      nível tinha outro sentido); a seta (o nível 01 do porta-palete ▼, resto ▲);
   B. a faixa: prédios/níveis/apartamentos, lado par/ímpar, prateleira sem divisória = apartamento 01, os erros e o teto;
   C. o cadastro: registra uma vez só (o que já existe fica), lista em ordem, busca; arquivo ilegível NÃO vira vazio (recusa
      e não apaga); o teto do cadastro;
   D. o código de barras (Code 128) é lido pelo zxing de volta — o mesmo leitor que o repo usa nas etiquetas da Shopee;
   E. a imagem → ZPL (^GFA com a compressão ASCII da Zebra) volta idêntica num decodificador INDEPENDENTE (escrito aqui
      pelo manual do ZPL, não pelo código de produção), inclusive linha repetida e cauda de 0/F;
   F. a etiqueta inteira (o desenho de produção num canvas de mentira que pinta retângulos) → ZPL → imagem → o zxing lê
      LOC-A-03-02-01 na 10x15 (girada pro rolo) e na 10x5; os códigos curtos (LOC-A030201) da placa de coluna, tudo nos
      8 cm do meio;
   G. a placa: uma por lado do prédio, níveis de cima pra baixo, 3 códigos por etiqueta e a sobra na continuação;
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
  assert.deepStrictEqual(G.ler('A-03-02-01'), { rua: 'A', predio: 3, nivel: 2, apto: 1, codigo: 'A-03-02-01' });
  assert.deepStrictEqual(G.ler(' loc-a-03-02-01 '), { rua: 'A', predio: 3, nivel: 2, apto: 1, codigo: 'A-03-02-01' });
  assert.deepStrictEqual(G.ler('a-3-2-1'), { rua: 'A', predio: 3, nivel: 2, apto: 1, codigo: 'A-03-02-01' }, 'quem digita sem o zero');
  assert.deepStrictEqual(G.ler('AB-99-12-10').codigo, 'AB-99-12-10');
  /* o formato ANTIGO não é lido (o nível mudou de sentido: ler A03-2-1 como novo apontaria outra posição) */
  for (const x of ['A03-2-1', 'A03-0-1', 'E05-3', 'LOC-A03-2-1', 'A-03-02', 'A-01-00-01', 'A-01-01-00', 'A-1-1-100', 'ABC-01-01-01', '1A-01-01-01', 'A-01-01-01-01', 'A 01 01 01', '', null, 'LOC-'])
    assert.strictEqual(G.ler(x), null, 'devia recusar ' + JSON.stringify(x));
  assert.strictEqual(G.codigoBarras('a-3-2-1'), 'LOC-A-03-02-01'); assert.strictEqual(G.codigoBarras('torto'), null);
  assert.deepStrictEqual([G.seta('palete', 1), G.seta('palete', 2), G.seta('estante', 1), G.seta('estante', 3)], ['baixo', 'cima', 'cima', 'cima'], 'o nível 01 do porta-palete é o chão: etiqueta na viga de cima, ▼');

  /* ═══ B ═══ */
  let f = G.gerarFaixa({ tipo: 'palete', rua: 'a', predioDe: 3, predioAte: 4, nivelDe: 1, nivelAte: 2, aptos: 2 });
  assert.deepStrictEqual(f.enderecos.map((e) => e.codigo), ['A-03-01-01', 'A-03-01-02', 'A-03-02-01', 'A-03-02-02', 'A-04-01-01', 'A-04-01-02', 'A-04-02-01', 'A-04-02-02']);
  assert.deepStrictEqual(f.enderecos.map((e) => e.seta), ['baixo', 'baixo', 'cima', 'cima', 'baixo', 'baixo', 'cima', 'cima']);
  assert.ok(f.enderecos.every((e) => e.tipo === 'palete'));
  f = G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: '1', predioAte: '5', lado: 'impar', nivelDe: '1', nivelAte: '1', aptos: '' });
  assert.deepStrictEqual(f.enderecos.map((e) => e.codigo), ['E-01-01-01', 'E-03-01-01', 'E-05-01-01'], 'prateleira sem divisória = apartamento 01');
  assert.deepStrictEqual(G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 1, predioAte: 4, lado: 'par', nivelDe: 2 }).enderecos.map((e) => e.codigo), ['E-02-02-01', 'E-04-02-01'], 'sem "até" = só aquele');
  assert.deepStrictEqual(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 12, aptos: 1 }).enderecos.map((e) => e.codigo), ['A-01-12-01'], 'nível de 2 dígitos');
  const erro = (o) => G.gerarFaixa(o).erro;
  assert.ok(/porta-palete ou estante/.test(erro({ tipo: 'x', rua: 'A', predioDe: 1, nivelDe: 1 })));
  assert.ok(/1 ou 2 letras/.test(erro({ tipo: 'palete', rua: 'A1', predioDe: 1, nivelDe: 1 })));
  assert.ok(/prédio de 00 a 99/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 5, predioAte: 2, nivelDe: 1 })));
  assert.ok(/prédio de 00 a 99/.test(erro({ tipo: 'palete', rua: 'A', predioDe: -1, nivelDe: 1 })));
  /* 22/12 — o PRÉDIO 00 vale (o C-00, o palete no chão antes do C-01): a faixa aceita, e o endereço dele se lê nas três formas */
  assert.deepStrictEqual(G.gerarFaixa({ tipo: 'palete', rua: 'C', predioDe: 0, nivelDe: 1, aptos: 1 }).enderecos.map((e) => e.codigo), ['C-00-01-01']);
  assert.deepStrictEqual([G.ler('C-00-01-01'), G.ler('c-0-1-1').codigo, G.ler('LOC-C000101').codigo, G.ler('LOC-C-00-01-01').predio], [{ rua: 'C', predio: 0, nivel: 1, apto: 1, codigo: 'C-00-01-01' }, 'C-00-01-01', 'C-00-01-01', 0]);
  assert.ok(/nível de 01/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 3, nivelAte: 1 })));
  assert.ok(/nível de 01/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 0, nivelAte: 2 })), 'o chão é 01, não 0');
  assert.ok(/nível de 01/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 100 })));
  assert.ok(/apartamentos/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, aptos: 0 })), 'sem apartamento não existe mais');
  assert.ok(/apartamentos/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, aptos: 100 })));
  assert.ok(/nenhum endereço/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 2, lado: 'impar', nivelDe: 1 })));
  assert.ok(/mais de 400/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 1, predioAte: 99, nivelDe: 1, nivelAte: 9, aptos: 1 })), 'teto do lote');
  assert.strictEqual(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, predioAte: 40, nivelDe: 1, nivelAte: 5, aptos: 2 }).enderecos.length, 400, '400 cabe');

  /* ═══ C ═══ */
  assert.deepStrictEqual(G.listar(), { ok: true, enderecos: [] }, 'sem arquivo = cadastro vazio');
  const f1 = G.gerarFaixa({ tipo: 'palete', rua: 'B', predioDe: 2, predioAte: 1 + 1, nivelDe: 1, nivelAte: 2, aptos: 1 }).enderecos;
  assert.deepStrictEqual(G.registrar(f1, 'joao', Date.parse('2026-12-01T10:00:00Z')), { ok: true, novos: 2, ja: 0 });
  const f2 = G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 1 }).enderecos.concat(f1);
  assert.deepStrictEqual(G.registrar(f2, 'maria'), { ok: true, novos: 2, ja: 2 }, 'o que já existe fica');
  const l = G.listar();
  assert.deepStrictEqual(l.enderecos.map((e) => e.codigo), ['A-01-01-01', 'A-01-02-01', 'B-02-01-01', 'B-02-02-01'], 'em ordem de rua/prédio/nível');
  assert.strictEqual(l.enderecos.find((e) => e.codigo === 'B-02-01-01').criado_por, 'joao', 'quem cadastrou primeiro fica');
  assert.strictEqual(l.enderecos.find((e) => e.codigo === 'B-02-01-01').criado_em, '2026-12-01T10:00:00.000Z');
  assert.deepStrictEqual(G.listar('b').enderecos.map((e) => e.codigo), ['B-02-01-01', 'B-02-02-01']);
  assert.deepStrictEqual([G.buscar('loc-a-01-02-01').endereco.codigo, G.buscar('A-01-02-01').endereco.seta, G.buscar('a-1-1-1').endereco.seta], ['A-01-02-01', 'cima', 'baixo']);
  assert.deepStrictEqual(G.buscar('Z-09-09-01'), { ok: true, endereco: null, codigo: 'Z-09-09-01' });
  assert.deepStrictEqual(G.buscar('torto'), { ok: false, erro: 'endereço inválido (ex.: A-03-02-01)' });
  /* a etiqueta de antes de 30/11: o aviso diz que é antiga (e "inválido", que a rota usa pra responder 400) */
  for (const x of ['A01-1-1', ' loc-a01-0-1 ', 'E05-3', 'AB12-0-9'])
    assert.deepStrictEqual(G.buscar(x), { ok: false, erro: 'etiqueta do formato antigo — endereço inválido desde 30/11: reimprima em 🏷️ Endereços (agora é A-03-02-01)' }, x);
  assert.deepStrictEqual(['A01-1-1', 'LOC-E05-3', 'A01-1-0', 'A1-1-1', 'A01-12-1', 'A-01-01-01', 'torto', null].map(G.antigo), [true, true, false, false, false, false, false, false]);
  const antes = fs.readFileSync(process.env.GALPAO_ENDERECOS_FILE, 'utf8');
  fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, '{quebrado');
  assert.deepStrictEqual(G.registrar(f1, 'x'), { ok: false, erro: 'não consegui ler o cadastro de endereços — nada foi gravado' }, 'ilegível não vira vazio');
  assert.strictEqual(fs.readFileSync(process.env.GALPAO_ENDERECOS_FILE, 'utf8'), '{quebrado', 'e não apaga o que estava lá');
  assert.strictEqual(G.listar().ok, false); assert.strictEqual(G.buscar('A-01-02-01').ok, false);
  fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, antes);
  { const cheio = { enderecos: {} };
    for (let i = 0; i < G.MAX_TOTAL; i++) cheio.enderecos['X' + i] = { codigo: 'X' + i };
    const salvo = fs.readFileSync(process.env.GALPAO_ENDERECOS_FILE, 'utf8');
    fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, JSON.stringify(cheio));
    assert.ok(/limite/.test(G.registrar([{ codigo: 'C-01-01-01', tipo: 'estante' }], 'x').erro), 'teto do cadastro');
    fs.writeFileSync(process.env.GALPAO_ENDERECOS_FILE, salvo); }
  /* cadastro do formato ANTIGO no arquivo: não aparece, não conflita e não é achado (a etiqueta velha não vale) */
  { const arq = process.env.GALPAO_ENDERECOS_FILE, salvo = fs.readFileSync(arq, 'utf8'), d = JSON.parse(salvo);
    d.enderecos['Q01-0-1'] = { codigo: 'Q01-0-1', rua: 'Q', predio: 1, nivel: 0, apto: 1, tipo: 'estante' };
    fs.writeFileSync(arq, JSON.stringify(d));
    assert.deepStrictEqual([G.listar('q').enderecos, G.conferir(G.gerarFaixa({ tipo: 'palete', rua: 'Q', predioDe: 1, nivelDe: 1 }).enderecos)], [[], { ok: true }]);
    fs.writeFileSync(arq, salvo); }

  /* a estrutura não muda por cima do que já foi colado (Codex #1019): prédio é palete OU estante */
  { const arq = process.env.GALPAO_ENDERECOS_FILE, salvo = fs.readFileSync(arq, 'utf8');
    const est = G.gerarFaixa({ tipo: 'estante', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 2, aptos: 1 }).enderecos;   /* A-01 é palete */
    const r = G.registrar(est, 'x');
    assert.deepStrictEqual([r.ok, r.conflitos], [false, ['o prédio A-01 já está cadastrado como PORTA-PALETE']], 'tipo trocado no mesmo prédio');
    assert.ok(/nada foi impresso nem cadastrado/.test(r.erro), r.erro);
    assert.strictEqual(fs.readFileSync(arq, 'utf8'), salvo, 'a recusa não grava nada');
    assert.deepStrictEqual(G.conferir(est).conflitos, r.conflitos, 'a prévia recusa igual');
    /* um nível NOVO do mesmo prédio, de outro tipo, também é conflito (a placa da coluna é de um tipo só) */
    assert.deepStrictEqual(G.conferir(G.gerarFaixa({ tipo: 'estante', rua: 'A', predioDe: 1, nivelDe: 5 }).enderecos).conflitos, ['o prédio A-01 já está cadastrado como PORTA-PALETE']);
    /* faixa mista: o prédio que bate também NÃO entra — tudo ou nada */
    const mista = G.gerarFaixa({ tipo: 'estante', rua: 'A', predioDe: 1, predioAte: 2, nivelDe: 1, aptos: 1 }).enderecos;
    assert.strictEqual(G.registrar(mista, 'x').ok, false);
    assert.strictEqual(G.buscar('A-02-01-01').endereco, null, 'nada da faixa mista foi cadastrado');
    /* o que é coerente passa: outro nível e outro número de apartamentos no mesmo prédio e tipo; e a mesma faixa de novo */
    assert.deepStrictEqual(G.conferir(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 1, nivelDe: 1, nivelAte: 3, aptos: 3 }).enderecos), { ok: true });
    assert.deepStrictEqual(G.conferir(f2), { ok: true });
    /* muitos conflitos: a mensagem mostra 5 e conta o resto */
    const sete = { enderecos: {} };
    for (let p = 1; p <= 7; p++) { const c = 'K-0' + p + '-01-01'; sete.enderecos[c] = { codigo: c, rua: 'K', predio: p, nivel: 1, apto: 1, tipo: 'palete' }; }
    fs.writeFileSync(arq, JSON.stringify(sete));
    const c7 = G.conferir(G.gerarFaixa({ tipo: 'estante', rua: 'K', predioDe: 1, predioAte: 7, nivelDe: 1, aptos: 1 }).enderecos);
    assert.deepStrictEqual([c7.conflitos.length, /K-05.*\(e mais 2\)/.test(c7.erro), /K-06/.test(c7.erro)], [7, true, false], c7.erro);
    fs.writeFileSync(arq, '{quebrado');
    assert.deepStrictEqual(G.conferir(f2), { ok: false, erro: 'não consegui ler o cadastro de endereços' }, 'ilegível na prévia');
    fs.writeFileSync(arq, salvo); }

  /* ═══ D ═══ */
  const ler = leitor();
  for (const t of ['LOC-A-03-02-01', 'LOC-E-05-03-01', 'LOC-AB-99-12-10', 'LOC-Z-01-09-09']) {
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
  const pal = { codigo: 'A-03-02-01', rua: 'A', predio: 3, nivel: 2, apto: 1, tipo: 'palete', seta: 'cima' };
  for (const [tam, it, rolo] of [['10x15', pal, [800, 1200]], ['10x5', Object.assign({}, pal, { codigo: 'E-05-03-02', rua: 'E', predio: 5, nivel: 3, apto: 2, tipo: 'estante' }), [800, 400]],
    ['10x5', Object.assign({}, pal, { codigo: 'AB-99-12-10', rua: 'AB', predio: 99, nivel: 12, apto: 10 }), [800, 400]]]) {
    const T = E.TAMANHOS[tam], ctx = canvasFalso(T.W, T.H);
    E.desenhar(ctx, it, tam);
    const z = E.zplDoCanvas(ctx, tam), d = decodificarGFA(z);
    assert.deepStrictEqual([d.W, d.H], rolo, tam + ': tamanho no rolo (100 mm = 800 pontos de largura)');
    assert.ok(z.length < 60000, tam + ': ZPL grande demais (' + z.length + ')');
    assert.deepStrictEqual(await ler(d.bits, d.W, d.H), ['LOC-' + it.codigo], tam + ': o código da etiqueta impressa não lê');
  }
  /* 01/12 — a placa de coluna é UMA POR LADO do prédio (o dono, com a do D-06 impressa — 8 códigos juntos: "olha como
     fica apertado. correndo o risco de bipar errado"; e escolheu a "opção 1": uma placa só com os paletes da esquerda,
     outra só com os da direita, um código por nível, a seta apontando pro palete) */
  /* o que o desenho escreve (com a caixa de cada texto: de onde até onde ele vai, na largura que o canvas mede) e as setas
     que ele traça (o canvas de mentira só pinta retângulo) */
  const espiar = (ctx) => { const textos = [], tracos = [], caixas = []; let atual = null;
    ctx.fillText = function (t, x, y) { textos.push([String(t), Math.round(x), this.textAlign]);
      const w = this.measureText(String(t)).width, x0 = this.textAlign === 'center' ? x - w / 2 : (this.textAlign === 'right' ? x - w : x);
      caixas.push([String(t), Math.round(x0), Math.round(x0 + w), Math.round(y), parseInt(this.font, 10)]); };   /* o 4º número: a linha de base do texto; o 5º: o tamanho da letra */
    ctx.beginPath = () => { atual = []; }; ctx.moveTo = (x, y) => atual.push([Math.round(x), Math.round(y)]); ctx.lineTo = (x, y) => atual.push([Math.round(x), Math.round(y)]);
    ctx.closePath = () => { tracos.push(atual); };
    return { textos, tracos, caixas }; };
  /* as faixas de barras na área dos códigos (x de 210 a 720), da linha `de` pra baixo (170 = abaixo do cabeçalho; a
     continuação não tem cabeçalho: 0): [topo, altura] de cada uma (as linhas de 5–6 pontos que separam os níveis não contam) */
  const faixasDeBarras = (bits, W, H, de) => { const f = []; let ini = -1;
    for (let y = de == null ? 170 : de; y <= H; y++) { let preto = 0; if (y < H) for (let x = 210; x < 720; x++) preto += bits[y * W + x];
      const tem = preto > 60 && preto < 450;   /* barras: nem vazio nem linha cheia */
      if (tem && ini < 0) ini = y; if (!tem && ini >= 0) { if (y - ini > 30) f.push([ini, y - ini]); ini = -1; } }   /* > 30: a haste da seta (22 pontos) não é barra */
    return f; };
  /* o cabeçalho preto, de ponta a ponta (pintado até fora dos 8 cm do meio) e a linha tracejada de corte (uma faixa fina,
     16 traços de 24 pontos = 384 de preto): onde está */
  const cabecalhoPreto = (bits) => bits[5 * 800 + 5] === 1 && bits[160 * 800 + 795] === 1;
  const linhaDeCorte = (bits, W, H) => { for (let y = 60; y < H - 2; y++) { let n = 0; for (let x = 16; x < 784; x++) n += bits[y * W + x];
    if (n >= 350 && n <= 420) { let h = 0; while (y + h < H) { let k = 0; for (let x = 16; x < 784; x++) k += bits[(y + h) * W + x]; if (k < 350 || k > 420) break; h++; } if (h >= 3 && h <= 6) return y; } } return null; };
  /* as linhas CHEIAS (a da faixa do lado, as que separam os níveis, a divisória da continuação), da linha `de` pra baixo:
     [topo, altura] de cada uma — cheia = os 640 pontos dos 8 cm do meio pintados */
  const linhasCheias = (bits, de) => { const f = []; let ini = -1;
    for (let y = de; y <= 1200; y++) { let n = 0; if (y < 1200) for (let x = 80; x < 720; x++) n += bits[y * 800 + x];
      if (n === 640 && ini < 0) ini = y; if (n !== 640 && ini >= 0) { f.push([ini, y - ini]); ini = -1; } }
    return f; };
  /* quantos pontos pretos FORA dos 8 cm do meio (x < 80 ou x ≥ 720), da linha `de` pra baixo */
  const foraDos8cm = (bits, de) => { let n = 0; for (let y = de; y < 1200; y++) for (let x = 0; x < 800; x++) if ((x < 80 || x >= 720) && bits[y * 800 + x]) n++; return n; };
  /* numa linha de barras: [onde começa, onde acaba, a barra mais fina] */
  const borda = (bits, y) => { let a = -1, b = -1, fina = 999, corre = 0;
    for (let x = 0; x <= 800; x++) { const p = x < 800 && bits[y * 800 + x]; if (p) { if (a < 0) a = x; b = x; corre++; } else { if (corre) fina = Math.min(fina, corre); corre = 0; } }
    return [a, b, fina]; };
  /* o código de barras da placa é o CURTO (LOC-A030201, sem os hífens do meio) — escrito aqui, não pela função de produção */
  const curto = (c) => 'LOC-' + c.split('-').join('');
  /* desenha a placa e devolve o que saiu; TODA placa desenhada aqui prova o enquadre: o dono, 01/12 — "tem coluna um pouco
     no limite. acho que dava pra centralizar tudo em 8 cm. o resto fica só complemento, enfeite na etiqueta […] aí não tem
     erro de colar na coluna e acabar passando". Abaixo da faixa preta do cabeçalho não há UM ponto fora dos 8 cm do meio
     (x de 80 a 720), nenhum texto passa de lá, as setas ficam dentro, o N# fica na coluna dele (até 210) e o código e as
     barras na deles (de 210 em diante); e cada código lido é entendido pelo leitor de endereços como o endereço escrito */
  const desenhada = async (pl) => { const ctx = canvasFalso(800, 1200), visto = espiar(ctx); E.desenharPlaca(ctx, pl);
    const d = decodificarGFA(E.zplDoCanvas(ctx, 'placa')), preto = cabecalhoPreto(d.bits), de = preto ? 170 : 0, quem = pl.codigo + ' ' + pl.titulo + ' ' + pl.parte + '/' + pl.partes;
    assert.deepStrictEqual([d.W, d.H], [800, 1200]);
    assert.strictEqual(foraDos8cm(d.bits, de), 0, quem + ': ponto preto fora dos 8 cm do meio');
    assert.ok(visto.caixas.every((c) => c[1] >= 80 && c[2] <= 720), quem + ': texto fora dos 8 cm: ' + JSON.stringify(visto.caixas));
    assert.ok(visto.tracos.every((t) => t.every((q) => q[0] >= 80 && q[0] <= 720)), quem + ': seta fora dos 8 cm: ' + JSON.stringify(visto.tracos));
    assert.ok(visto.caixas.filter((c) => /^N\d+$/.test(c[0])).every((c) => c[2] <= 210), quem + ': o N# invade os códigos: ' + JSON.stringify(visto.caixas));
    const cods = pl.niveis.flatMap((n) => n.codigos);
    assert.ok(cods.every((c) => visto.caixas.some((x) => x[0] === c && x[1] >= 210)), quem + ': o código escrito fora da coluna dele');
    const lidos = await ler(d.bits, d.W, d.H), barras = faixasDeBarras(d.bits, d.W, d.H, de);
    /* 01/12 (2) — o dono: "deixa centralizado a altura entre o cód de barras e a abreviatura do Nível e sua setinha. veja
       que um tá mais acima do que o outro": em cada nível, o bloco seta + N# e o bloco código escrito + barras têm o MESMO
       centro (a letra maiúscula do N# tem 46 pontos de altura; a do código escrito, 0,72 do tamanho da letra dele) */
    const setas = visto.tracos.filter((t) => t.length === 3 && t.every((q) => q[0] >= 80 && q[0] <= 210) && !(preto && t.every((q) => q[1] < 298)));
    assert.strictEqual(setas.length, cods.length, quem + ': uma seta por nível');
    cods.forEach((c, k) => {
      const nx = visto.caixas.filter((x) => /^N\d+$/.test(x[0]))[k], cx = visto.caixas.find((x) => x[0] === c), tri = setas[k].map((q) => q[1]);
      const blocoN = [Math.min(...tri), nx[3]], blocoCod = [cx[3] - Math.round(cx[4] * 0.72), barras[k][0] + barras[k][1]];
      if (/^N\d\d?$/.test(nx[0])) assert.ok(Math.abs((blocoN[0] + blocoN[1]) / 2 - (blocoCod[0] + blocoCod[1]) / 2) <= 1, quem + ' ' + c + ': o N# com a seta fora da altura do código de barras: ' + JSON.stringify({ blocoN, blocoCod }));
      assert.ok(Math.max(...tri) < nx[3] - 46, quem + ' ' + c + ': a seta em cima do N#, sem encostar');
    });
    const dono = visto.caixas.filter((x) => /^PRÉDIO .* · PARTE \d+ DE \d+$/.test(x[0]));
    return { dono, setas, visto, bits: d.bits, barras, corte: linhaDeCorte(d.bits, d.W, d.H), preto, lidos, textos: visto.textos.map((t) => t[0]), cheias: linhasCheias(d.bits, de), bordas: barras.map((f) => borda(d.bits, f[0] + 10)) }; };
  { const fx = G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos;
    const pls = E.agruparPlacas(fx).placas;
    assert.deepStrictEqual(pls.map((p) => [p.codigo, p.apto, p.titulo, p.lado, p.parte, p.partes, p.niveis.map((n) => [n.nivel, n.seta, n.codigos.join()])]), [
      ['A-03', 1, 'PALETE DA ESQUERDA', 'esquerda', 1, 1, [[3, 'cima', 'A-03-03-01'], [2, 'cima', 'A-03-02-01'], [1, 'baixo', 'A-03-01-01']]],
      ['A-03', 2, 'PALETE DA DIREITA', 'direita', 1, 1, [[3, 'cima', 'A-03-03-02'], [2, 'cima', 'A-03-02-02'], [1, 'baixo', 'A-03-01-02']]]], '3 níveis × 2 paletes: uma placa por lado, de cima pra baixo, um código por nível');
    const lidos = [];
    for (const pl of pls) {
      const a = await desenhada(pl), visto = a.visto, li = a.lidos;
      assert.deepStrictEqual(li, pl.niveis.map((n) => curto(n.codigos[0])).sort(), pl.titulo + ': a placa lê os 3 códigos do lado DELA (e nenhum do outro), no código curto');
      assert.deepStrictEqual(li.map((t) => G.ler(t).codigo).sort(), pl.niveis.map((n) => n.codigos[0]).sort(), pl.titulo + ': o leitor de endereços entende cada código curto como o endereço escrito na placa');
      lidos.push(...li);
      /* a faixa do lado: o nome encostado no lado oposto ao da seta; a seta aponta pro palete (→ na da esquerda, ← na da
         direita) — os dois DENTRO dos 8 cm (o nome a partir de 84 ou até 716; a ponta da seta em 710 ou em 90), e o nome
         sem pisar na seta */
      const nome = visto.textos.find((t) => /^PALETE DA /.test(t[0])), seta = visto.tracos.find((t) => t.length === 3 && t.every((q) => q[1] > 170 && q[1] < 298));
      assert.ok(nome && seta, 'a faixa do lado, com o nome e a seta');
      const ponta = seta[0][0], base = seta[1][0], cx = visto.caixas.find((c) => /^PALETE DA /.test(c[0]));
      if (pl.lado === 'esquerda') assert.ok(nome[0] === 'PALETE DA ESQUERDA' && nome[2] === 'left' && nome[1] === 84 && ponta > base && ponta === 710 && cx[2] <= 570 - 30, 'esquerda: nome à esquerda, seta → na ponta direita: ' + JSON.stringify([nome, seta, cx]));
      else assert.ok(nome[0] === 'PALETE DA DIREITA' && nome[2] === 'right' && nome[1] === 716 && ponta < base && ponta === 90 && cx[1] >= 230 + 30, 'direita: nome à direita, seta ← na ponta esquerda: ' + JSON.stringify([nome, seta, cx]));
      /* 02/12 — MAIS RESPIRO na faixa do lado (o dono, com o desenho dele: "olha como dei um espaçamentozinho melhor pra setinha e
         o escrito PALETE DA DIREITA"): a seta e o nome ficam a mais de 2,5 mm do cabeçalho preto (170) e da linha de baixo
         (292), e o nome a pelo menos 30 pontos da seta (os dois `30` de cima) */
      { const ys = seta.map((q) => q[1]);
        assert.ok(Math.min(...ys) >= 170 + 24 && Math.max(...ys) <= 292 - 20 && cx[3] <= 292 - 20 && a.cheias[0][0] === 292, 'a faixa do lado com respiro em cima e embaixo: ' + JSON.stringify([ys, cx, a.cheias[0]])); }
      /* e o cabeçalho NÃO diz "PARTE 1 DE 2" (o dono: "isso de parte 1 de 2 tem que tirar!!!") — nem aqui nem nas etiquetas que têm continuação (mais abaixo) */
      assert.ok(!visto.textos.some((t) => /PARTE/.test(t[0])));
      /* 02/12 (2) — o dono, vendo a prévia: "Porta Palete Rua C tem que centralizar e deixa menos longe de distância de PRÉDIO
         C-01": as duas linhas do cabeçalho no MEIO da etiqueta (x = 400, alinhadas pelo centro) e a de cima com a base em
         66 (era 40) — a 23 pontos do alto da letra do PRÉDIO (base em 152, letra de 88 → o alto perto de 89) */
      { const l1 = visto.caixas.find((c) => c[0] === 'PORTA-PALETE · RUA A'), l2 = visto.caixas.find((c) => c[0] === 'PRÉDIO A-03');
        assert.deepStrictEqual([l1[3], l2[3], Math.round((l1[1] + l1[2]) / 2), Math.round((l2[1] + l2[2]) / 2)], [66, 152, 400, 400], JSON.stringify([l1, l2])); }
      assert.ok(visto.textos.some((t) => t[0] === 'PRÉDIO A-03' && t[1] === 400 && t[2] === 'center') && visto.textos.some((t) => t[0] === 'PORTA-PALETE · RUA A' && t[1] === 400 && t[2] === 'center') && ['N3', 'N2', 'N1'].every((n) => visto.textos.some((t) => t[0] === n)), JSON.stringify(visto.textos));
      /* o que evita bipar o vizinho é o ESPAÇO EM BRANCO. 02/12 (3) — o dono, com a 1ª linha da etiqueta editada por ele: "ainda
         acho que dá pra deixar maior… veja como prefiro que você deixe": a barra sobe pra 14 mm (112 pontos; eram 10 mm) e o
         código escrito fica da largura dela. Com 3 códigos (o máximo), entre uma barra e a de baixo sobram mais de 2,2 cm */
      const fb = a.barras;
      assert.deepStrictEqual(fb, [[435, 112], [729, 112], [1023, 112]], 'abaixo da faixa do lado, cada código no meio da linha dele (branco em cima e embaixo)');
      for (let i = 1; i < fb.length; i++) assert.ok(fb[i][0] - (fb[i - 1][0] + fb[i - 1][1]) >= 180, '3 códigos: pelo menos 22 mm entre um e o outro: ' + JSON.stringify(fb));
      /* a barra NÃO afinou pra caber nos 8 cm: 3 pontos (a mesma da 10x15); o código curto tem 402 pontos (5 cm), no meio
         da área dos códigos — com 54 pontos de branco de cada lado */
      assert.deepStrictEqual(a.bordas, [[264, 665, 3], [264, 665, 3], [264, 665, 3]], JSON.stringify(a.bordas));
      assert.deepStrictEqual(a.cheias, [[292, 6], [599, 5], [893, 5]], 'a linha da faixa do lado e as duas que separam os níveis, de 80 a 720');
      /* 02/12 — O CÓDIGO ESCRITO MAIOR (o dono, com a prévia: "C-01-04-01 por exemplo, tá muito pequeno e tem espaço sobrando pra
         deixar maior dentro da margem nossa. Reajusta a fonte pra ficar maior"): a letra é a maior que cabe na largura das
         barras e na altura do espaço, até 64 (era 36), sem sair dos 8 cm; as barras continuam com 80 pontos de altura e a
         mesma largura. No 1º espaço (começa em 310, depois da faixa do lado mais alta): o código escrito com a base em 441
         (a letra tem 46 de altura: de 395 a 441) e as barras de 451 a 531 → centro em 463; a seta de 399 a 469 e o N# com
         a base em 527 → centro em 463 */
      { const cx = visto.caixas.find((x) => x[0] === pl.niveis[0].codigos[0]);
        assert.deepStrictEqual([a.setas[0].map((q) => q[1]).sort((x, y) => x - y), visto.caixas.find((x) => x[0] === 'N3')[3], cx[3], cx[4], a.barras[0]], [[399, 469, 469], 527, 425, 64, [435, 112]]);
        assert.ok(cx[1] >= 210 + 4 && cx[2] <= 720 - 4 && cx[2] - cx[1] > 380 && cx[2] - cx[1] <= 402, 'o código escrito da largura das barras (402 pontos), nunca mais largo que elas, dentro dos 8 cm: ' + JSON.stringify(cx));
        assert.ok(pl.niveis.every((n) => visto.caixas.find((x) => x[0] === n.codigos[0])[4] === 64), 'os três códigos com a mesma letra'); }
      assert.deepStrictEqual(a.dono, [], 'a 1ª etiqueta não leva a linha de rodapé (ela tem o cabeçalho)');
      assert.deepStrictEqual([a.preto, a.corte, visto.textos.some((t) => t[0] === 'CORTE AQUI')], [true, null, false], 'a etiqueta cheia: com o cabeçalho, sem linha de corte');
    }
    assert.deepStrictEqual(lidos.sort(), fx.map((e) => curto(e.codigo)).sort(), 'as duas placas juntas têm os 6 endereços'); }

  /* ═══ G ═══ */
  { const formato = (g) => g.map((p) => [p.codigo + '/' + p.apto, p.titulo, p.lado, p.parte + '/' + p.partes, p.niveis.map((n) => n.nivel).join('')]);
    const fx = G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 3, predioAte: 4, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos;
    const g = E.agruparPlacas(fx);
    assert.deepStrictEqual(formato(g.placas), [['A-03/1', 'PALETE DA ESQUERDA', 'esquerda', '1/1', '21'], ['A-03/2', 'PALETE DA DIREITA', 'direita', '1/1', '21'], ['A-04/1', 'PALETE DA ESQUERDA', 'esquerda', '1/1', '21'], ['A-04/2', 'PALETE DA DIREITA', 'direita', '1/1', '21']], 'prédio por prédio: esquerda, direita');
    assert.deepStrictEqual(g.placas[1].niveis.map((n) => [n.nivel, n.seta, n.codigos]), [[2, 'cima', ['A-03-02-02']], [1, 'baixo', ['A-03-01-02']]]);
    /* no máximo 3 códigos por etiqueta (o dono: "faz máximo placa com 3 cód de barras. não 4"); passou disso enche de
       CIMA pra baixo, de 3 em 3, e o que sobra vai pra etiqueta seguinte (o dono: "quando passar 1 a mais só pra outra
       etiqueta, seguir o padrãozinho das 3"): 4 = 3 + 1 (não 2 + 2), 5 = 3 + 2, 6 = 3 + 3, 7 = 3 + 3 + 1 */
    const de = (o) => E.agruparPlacas(G.gerarFaixa(Object.assign({ tipo: 'palete', rua: 'B', predioDe: 4, nivelDe: 1 }, o)).enderecos).placas;
    const partes = (pl) => pl.map((x) => x.titulo.slice(-8).trim() + ' ' + x.parte + '/' + x.partes + ':' + x.niveis.map((n) => n.nivel).join(','));
    assert.deepStrictEqual(partes(de({ nivelAte: 3, aptos: 2 })), ['ESQUERDA 1/1:3,2,1', 'DIREITA 1/1:3,2,1']);
    assert.deepStrictEqual(partes(de({ nivelAte: 4, aptos: 2 })), ['ESQUERDA 1/2:4,3,2', 'ESQUERDA 2/2:1', 'DIREITA 1/2:4,3,2', 'DIREITA 2/2:1'], 'o D-06 do dono: a 1ª cheia e a sobra na continuação');
    assert.deepStrictEqual(partes(de({ nivelAte: 5, aptos: 2 })).slice(0, 2), ['ESQUERDA 1/2:5,4,3', 'ESQUERDA 2/2:2,1']);
    assert.deepStrictEqual(partes(de({ nivelAte: 6, aptos: 2 })).slice(2), ['DIREITA 1/2:6,5,4', 'DIREITA 2/2:3,2,1']);
    assert.deepStrictEqual(formato(de({ nivelAte: 7, aptos: 2 })), [['B-04/1', 'PALETE DA ESQUERDA', 'esquerda', '1/3', '765'], ['B-04/1', 'PALETE DA ESQUERDA', 'esquerda', '2/3', '432'], ['B-04/1', 'PALETE DA ESQUERDA', 'esquerda', '3/3', '1'],
      ['B-04/2', 'PALETE DA DIREITA', 'direita', '1/3', '765'], ['B-04/2', 'PALETE DA DIREITA', 'direita', '2/3', '432'], ['B-04/2', 'PALETE DA DIREITA', 'direita', '3/3', '1']]);
    assert.deepStrictEqual(de({ nivelAte: 13, aptos: 1 }).map((x) => x.parte + '/' + x.partes + ':' + x.niveis.map((n) => n.nivel).join(',')), ['1/5:13,12,11', '2/5:10,9,8', '3/5:7,6,5', '4/5:4,3,2', '5/5:1'], '13 níveis: 3 + 3 + 3 + 3 + 1');
    /* um palete só por nível: não dá pra dizer "esquerda" — diz o apartamento; a seta → continua (a placa vai no poste da esquerda) */
    assert.deepStrictEqual(formato(de({ nivelAte: 5, aptos: 1 })), [['B-04/1', 'APARTAMENTO 01', 'esquerda', '1/2', '543'], ['B-04/1', 'APARTAMENTO 01', 'esquerda', '2/2', '21']]);
    /* só o apartamento 02 chegou (faixa digitada pela metade): a placa não afirma um lado que os endereços não provam */
    assert.deepStrictEqual(formato(E.agruparPlacas(G.gerarFaixa({ tipo: 'palete', rua: 'B', predioDe: 4, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos.filter((e) => e.apto === 2)).placas), [['B-04/2', 'APARTAMENTO 02', null, '1/1', '21']]);
    /* 3 paletes por nível: apartamento por apartamento; só o 01 tem lado certo */
    assert.deepStrictEqual(formato(de({ nivelAte: 2, aptos: 3 })).map((x) => x.slice(0, 3)), [['B-04/1', 'APARTAMENTO 01', 'esquerda'], ['B-04/2', 'APARTAMENTO 02', null], ['B-04/3', 'APARTAMENTO 03', null]]);
    { const pl = de({ nivelAte: 2, aptos: 3 })[1], ctx = canvasFalso(800, 1200), visto = espiar(ctx); E.desenharPlaca(ctx, pl);
      assert.ok(visto.textos.some((t) => t[0] === 'APARTAMENTO 02' && t[2] === 'left') && !visto.tracos.some((t) => t.every((q) => q[1] > 170 && q[1] < 298)), 'sem lado: a faixa diz o apartamento e não tem seta'); }
    /* 02/12 — o código escrito MAIOR tem dois limites: a LARGURA das barras (um código comprido encolhe até caber, sem sair
       dos 8 cm) e a ALTURA do espaço (com mais códigos do que cabem — o que o agruparPlacas não manda —, volta aos 36 de
       antes, e as barras continuam embaixo dele). E a tela dos Endereços sobe de versão (a etiqueta mudou) */
    { const base = de({ nivelAte: 3, aptos: 2 })[0], codDe = (pl) => { const ctx = canvasFalso(800, 1200), visto = espiar(ctx); E.desenharPlaca(ctx, pl); return pl.niveis.map((n) => visto.caixas.find((x) => x[0] === n.codigos[0])); };
      const comprido = codDe(Object.assign({}, base, { niveis: base.niveis.map((n, k) => Object.assign({}, n, { codigos: ['ABC-104-04-0' + k + '-XY'] })) }));
      assert.ok(comprido.every((c) => c[4] === 42 && c[1] >= 210 + 4 && c[2] <= 720 - 4 && c[2] - c[1] <= 2 * E.code128(E.barrasCurto(c[0]), true).length), 'o código comprido encolhe até caber na largura das PRÓPRIAS barras (aqui de 2 pontos): ' + JSON.stringify(comprido));
      /* e o teto da letra é 90: um código curtinho (que caberia com letra gigante) para nele */
      assert.deepStrictEqual(codDe(Object.assign({}, base, { niveis: base.niveis.map((n, k) => Object.assign({}, n, { codigos: ['Z-' + k] })) })).map((c) => c[4]), [90, 90, 90], 'o teto da letra do código');
      const cinco = Object.assign({}, base, { niveis: [5, 4, 3, 2, 1].map((n) => ({ nivel: n, seta: n === 1 ? 'baixo' : 'cima', codigos: ['B-04-0' + n + '-01'] })) });
      const ctx5 = canvasFalso(800, 1200), visto5 = espiar(ctx5); E.desenharPlaca(ctx5, cinco);
      const d5 = decodificarGFA(E.zplDoCanvas(ctx5, 'placa')), b5 = faixasDeBarras(d5.bits, d5.W, d5.H, 170), c5 = cinco.niveis.map((n) => visto5.caixas.find((x) => x[0] === n.codigos[0]));
      assert.deepStrictEqual([c5.map((c) => c[4]), b5.length], [[36, 36, 36, 36, 36], 5], 'espaço apertado: a letra de antes');
      assert.ok(c5.every((c, k) => b5[k][0] - c[3] === 10), 'e as barras 10 pontos abaixo do código escrito: ' + JSON.stringify([c5, b5]));
      const tela = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'enderecos.html'), 'utf8');
      assert.ok(tela.includes('<span class="empresa">{{NOME}}</span>') && !tela.includes('versaoTela') && !/>e\d+<\/span>/.test(tela), 'a versão escrita à mão voltou pra tela dos Endereços (11/12/2026: é a do WMS, automática, no alto)'); }
    /* 01/12 — UM DESENHO SÓ, e a continuação sem o cabeçalho. O dono: "não colocar tipo prédio D-06 em todas as placas de
       prédio, só em uma, pois o estoquista pode cortar a sobra, e o resto vem colando embaixo. vai parecer que é tudo uma
       só coisa, apesar de ter impresso em 2 ou mais etiquetas" */
    { const [p1, p2] = de({ nivelAte: 4, aptos: 2 }), a1 = await desenhada(p1), a2 = await desenhada(p2);
      /* a 1ª: cabeçalho, faixa do lado e os 3 espaços cheios, no lugar de sempre; sem corte */
      assert.deepStrictEqual([a1.preto, a1.barras, a1.corte, a1.lidos], [true, [[435, 112], [729, 112], [1023, 112]], null, ['LOC-B040201', 'LOC-B040301', 'LOC-B040401']]);
      assert.ok(a1.textos.includes('PRÉDIO B-04') && a1.textos.includes('PORTA-PALETE · RUA B') && !a1.textos.some((t) => /PARTE/.test(t)) && a1.textos.includes('PALETE DA ESQUERDA') && !a1.textos.includes('CORTE AQUI'));
      /* a continuação: SEM o cabeçalho preto, sem a faixa nem a seta do lado — começa DIRETO no 1º código, com a linha
         que o separa do nível de cima (que está na etiqueta anterior); o espaço é do MESMO tamanho (306 pontos, barra de
         80, 3 pontos o módulo); a linha de corte logo abaixo */
      assert.deepStrictEqual([a2.preto, a2.barras, a2.corte, a2.lidos, a2.bordas, a2.cheias], [false, [[137, 112]], 318, ['LOC-B040101'], [[264, 665, 3]], [[7, 5]]], JSON.stringify([a2.barras, a2.corte, a2.bordas, a2.cheias]));
      /* 01/12 (2) — o dono: "onde tá prédio … parte 2-2, tira do topo, deixa lá embaixo no rodapé (senão o estoquista vai
         ter que cortar também o alto da etiqueta)": a linha que diz de quem é a continuação é o ÚLTIMO texto, no rodapé
         (base em 1176), centrada, abaixo do "CORTE AQUI" — e acima do 1º código não há texto nenhum */
      assert.deepStrictEqual([a2.visto.textos[a2.visto.textos.length - 1], a2.dono.map((x) => x[3]), a2.visto.caixas.find((x) => x[0] === 'CORTE AQUI')[3]], [['PRÉDIO B-04 · PALETE DA ESQUERDA · PARTE 2 DE 2', 400, 'center'], [1176], 358]);
      assert.ok(Math.min(...a2.visto.caixas.map((x) => x[3])) >= 12 + 57 + 46 + 12, 'nenhum texto acima do código escrito do 1º espaço: ' + JSON.stringify(a2.visto.caixas));
      assert.deepStrictEqual(a1.cheias, [[292, 6], [599, 5], [893, 5]]);
      assert.ok(!a2.textos.includes('PRÉDIO B-04') && !a2.textos.includes('PALETE DA ESQUERDA') && !a2.textos.some((t) => /^PORTA-PALETE/.test(t)) && a2.textos.includes('N1') && a2.textos.includes('CORTE AQUI'), JSON.stringify(a2.textos));
      assert.ok(!a2.visto.tracos.some((t) => t.every((q) => q[1] < 64)), 'sem seta no alto da continuação');
      /* o espaço entre os códigos é o MESMO nas duas (294 pontos de um pro outro): coladas, parecem uma placa só */
      assert.strictEqual(a1.barras[1][0] - a1.barras[0][0], 294); }
    { /* a continuação com 2 e com 3 códigos: nos mesmos espaços; com 3 ainda sobra etiqueta embaixo → corta */
      const c2 = await desenhada(de({ nivelAte: 5, aptos: 2 })[1]), c3 = await desenhada(de({ nivelAte: 6, aptos: 2 })[1]);
      assert.deepStrictEqual([c2.barras, c2.corte, c2.lidos, c2.cheias, c2.dono.map((x) => x[3])], [[[137, 112], [431, 112]], 612, ['LOC-B040101', 'LOC-B040201'], [[7, 5], [301, 5]], [1176]]);
      assert.deepStrictEqual([c3.barras, c3.corte, c3.preto, c3.lidos.length, c3.textos.includes('CORTE AQUI'), c3.cheias, c3.dono.map((x) => x[0] + '@' + x[3])], [[[137, 112], [431, 112], [725, 112]], 906, false, 3, true, [[7, 5], [301, 5], [595, 5]], ['PRÉDIO B-04 · PALETE DA ESQUERDA · PARTE 2 DE 2@1176']]);
      /* a 1ª (e única) etiqueta com menos de 3 códigos: os mesmos espaços da cheia, e o corte embaixo */
      const u = await desenhada(de({ nivelAte: 2, aptos: 2 })[0]);
      assert.deepStrictEqual([u.preto, u.barras, u.corte, u.textos.includes('CORTE AQUI'), u.dono], [true, [[435, 112], [729, 112]], 910, true, []], 'a 1ª com sobra: corte, mas sem rodapé (o cabeçalho já diz de quem é)');
      /* se vier mais código do que cabe numa etiqueta (agruparPlacas não manda; alguém pode), os espaços encolhem e todos saem inteiros */
      const cheia = de({ nivelAte: 8, aptos: 1 }), forcada = Object.assign({}, cheia[1], { niveis: cheia[1].niveis.concat(cheia[2].niveis) });
      const f5 = await desenhada(forcada);
      assert.deepStrictEqual([forcada.niveis.length, f5.barras.length, f5.lidos.length, f5.barras[4] && f5.barras[4][0] + 80 < 1192], [5, 5, 5, true], JSON.stringify(f5.barras)); }
    { /* a rua de 2 letras (AB-99, níveis de 2 dígitos): o texto ENCOLHE pra caber nos 8 cm (o `desenhada` prova que nada
         passa) e a barra continua com 3 pontos — o código curto dela tem 435 pontos, com 37 de branco de cada lado */
      const ab = E.agruparPlacas(G.gerarFaixa({ tipo: 'palete', rua: 'AB', predioDe: 99, nivelDe: 10, nivelAte: 13, aptos: 2 }).enderecos).placas;
      const b1 = await desenhada(ab[0]), b2 = await desenhada(ab[1]), b3 = await desenhada(ab[2]);
      assert.deepStrictEqual([b1.lidos, b1.bordas, b2.lidos, b2.bordas], [['LOC-AB991101', 'LOC-AB991201', 'LOC-AB991301'], [[247, 681, 3], [247, 681, 3], [247, 681, 3]], ['LOC-AB991001'], [[247, 681, 3]]]);
      assert.deepStrictEqual(b1.lidos.concat(b2.lidos).map((t) => G.ler(t).codigo), ['AB-99-11-01', 'AB-99-12-01', 'AB-99-13-01', 'AB-99-10-01']);
      assert.ok(['PRÉDIO AB-99', 'PORTA-PALETE · RUA AB', 'PALETE DA ESQUERDA', 'N13'].every((t) => b1.textos.includes(t)) && !b1.textos.some((t) => /PARTE/.test(t)) && b2.textos[b2.textos.length - 1] === 'PRÉDIO AB-99 · PALETE DA ESQUERDA · PARTE 2 DE 2' && b2.dono.length === 1 && b3.textos.includes('PALETE DA DIREITA'));
      /* um código mais comprido do que existe (rua de 3 letras, nível de 3 dígitos): a barra afina pra 2 pontos pra manter
         o branco dos dois lados dela, e o N# encolhe pra não invadir o código */
      const comprida = await desenhada({ codigo: 'ABC-99', rua: 'ABC', tipo: 'palete', titulo: 'PALETE DA ESQUERDA', lado: 'esquerda', parte: 1, partes: 1, niveis: [{ nivel: 123, seta: 'cima', codigos: ['ABC-99-12-10'] }] });
      assert.deepStrictEqual([comprida.lidos, comprida.bordas], [['LOC-ABC991210'], [[309, 620, 2]]]); }
    /* estante de 6 prateleiras com 5 divisórias = 30 endereços: por divisória, 2 partes de 3 níveis cada, sem lado nem seta */
    const est = G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 5, nivelDe: 1, nivelAte: 6, aptos: 5 }).enderecos;
    const ge = E.agruparPlacas(est).placas;
    assert.deepStrictEqual(formato(ge).map((x) => x.slice(1)), [1, 2, 3, 4, 5].flatMap((n) => [['APARTAMENTO 0' + n, null, '1/2', '654'], ['APARTAMENTO 0' + n, null, '2/2', '321']]), 'as divisórias');
    assert.deepStrictEqual(ge[0].niveis.map((n) => [n.nivel, n.codigos]), [[6, ['E-05-06-01']], [5, ['E-05-05-01']], [4, ['E-05-04-01']]]);
    assert.deepStrictEqual(ge.flatMap((p) => p.niveis.flatMap((n) => n.codigos)).sort(), est.map((e) => e.codigo).sort(), 'nenhum endereço some nem repete');
    { const e7 = await desenhada(ge[7]);
      assert.deepStrictEqual(e7.lidos, ['LOC-E050104', 'LOC-E050204', 'LOC-E050304'], 'a continuação da 4ª divisória lê os seus 3');
      assert.deepStrictEqual([e7.preto, e7.textos[0], e7.textos[e7.textos.length - 1], e7.dono.map((x) => x[3])], [false, 'N3', 'PRÉDIO E-05 · APARTAMENTO 04 · PARTE 2 DE 2', [1176]]); }
    /* estante só por prateleira (sem divisória): 6 prateleiras = 2 placas de 3, sem faixa de lado */
    const so = E.agruparPlacas(G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 1, nivelDe: 1, nivelAte: 6, aptos: 1 }).enderecos).placas;
    assert.deepStrictEqual(so.map((x) => [x.niveis.length, x.parte, x.partes, x.titulo, x.lado]), [[3, 1, 2, '', null], [3, 2, 2, '', null]]);
    { const a = await desenhada(so[0]), fb = a.barras, visto = a.visto;
      assert.deepStrictEqual([fb.length, fb[0]], [3, [328, 112]], 'sem a faixa do lado, os códigos começam logo abaixo do cabeçalho: ' + JSON.stringify(fb));
      assert.ok(!visto.textos.some((t) => /APARTAMENTO|PALETE DA/.test(t[0])) && !visto.tracos.some((t) => t.every((q) => q[1] > 170 && q[1] < 262)), 'estante de um vão só: sem faixa');
      assert.deepStrictEqual(a.cheias, [[513, 5], [849, 5]], 'nem a linha da faixa: só as duas que separam as prateleiras'); }
    /* a estante de um vão só, em 2 etiquetas: a continuação diz só o prédio e a parte; os espaços são os da 1ª (336 pontos, sem a faixa) */
    { const s1 = await desenhada(so[0]), s2 = await desenhada(so[1]);
      assert.deepStrictEqual([s1.barras, s1.corte, s2.barras, s2.corte, s2.preto, s2.textos[s2.textos.length - 1], s2.cheias, s2.dono.map((x) => x[3]), s2.visto.caixas.find((x) => x[0] === 'CORTE AQUI')[3]],
        [[[328, 112], [664, 112], [1000, 112]], null, [[158, 112], [494, 112], [830, 112]], 1032, false, 'PRÉDIO E-01 · PARTE 2 DE 2', [[7, 5], [343, 5], [679, 5]], [1176], 1072], 'a estante cheia na continuação: o corte em 1032 e o rodapé embaixo dele'); }
    /* a planta de verdade: nenhuma placa passa de 3 códigos, e todo endereço aparece em exatamente uma */
    { const P = require('../lib/galpao-planta'); let placas = 0;
      for (const r of P.ruas()) for (const pr of r.impar.concat(r.par)) {
        const en = P.enderecosDosPredios([pr.codigo]).enderecos, g2 = E.agruparPlacas(en).placas; placas += g2.length;
        assert.ok(g2.every((x) => x.niveis.length <= 3 && x.niveis.every((n) => n.codigos.length === 1)), pr.codigo);
        assert.deepStrictEqual(g2.flatMap((x) => x.niveis.map((n) => n.codigos[0])).sort(), en.map((e) => e.codigo).sort(), pr.codigo);
      }
      assert.strictEqual(placas, 340, 'o galpão inteiro: 340 placas de coluna (22/12: + a do C-00; 24/12: + as 3 paredes do mezanino)'   /* 02/12: L-08 e L-10 viraram L-03 e L-05 na rua L nova (4 níveis = 2 placas cada, como antes) + o L-01, a bandeja no chão (1 placa) */); } }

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
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { faixa: { tipo: 'palete', rua: 'C', predioDe: 1, nivelDe: 1, aptos: 1 } });
    assert.deepStrictEqual([x.st, x.o.enderecos.map((e) => e.codigo), 'novos' in x.o], [200, ['C-01-01-01'], false], pasta + ': prévia não cadastra');
    if (pasta === 'girassol-backup-offline') assert.strictEqual(G.buscar('C-01-01-01').endereco, null, 'a prévia não cadastra');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { registrar: true, faixa: { tipo: 'palete', rua: 'C', predioDe: 1, nivelDe: 1, aptos: 1 } });
    assert.deepStrictEqual([x.st, x.o.novos + x.o.ja, G.buscar('C-01-01-01').endereco.criado_por], [200, 1, 'joao'], pasta + ': imprimir cadastra');
    /* C01 está colado como porta-palete: gerar como estante é recusado já na prévia, e o imprimir não cadastra nem devolve o que imprimir */
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { faixa: { tipo: 'estante', rua: 'C', predioDe: 1, nivelDe: 1, aptos: 1 } });
    assert.deepStrictEqual([x.st, x.o.conflitos, 'enderecos' in x.o], [409, ['o prédio C-01 já está cadastrado como PORTA-PALETE'], false], pasta + ': a prévia já recusa o conflito');
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { registrar: true, faixa: { tipo: 'estante', rua: 'C', predioDe: 1, nivelDe: 1, aptos: 1 } });
    assert.deepStrictEqual([x.st, x.o.conflitos, 'enderecos' in x.o, G.buscar('C-01-01-01').endereco.tipo], [409, ['o prédio C-01 já está cadastrado como PORTA-PALETE'], false, 'palete'], pasta + ': e o imprimir também');
    if (pasta === 'girassol-backup-offline') {
      const arq = process.env.GALPAO_ENDERECOS_FILE, salvo = fs.readFileSync(arq, 'utf8');
      fs.writeFileSync(arq, '{quebrado');
      x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { faixa: { tipo: 'palete', rua: 'C', predioDe: 1, nivelDe: 1, aptos: 1 } });
      assert.deepStrictEqual([x.st, x.o.erro], [500, 'não consegui ler o cadastro de endereços'], 'cadastro ilegível na prévia é 500, não "pode imprimir"');
      fs.writeFileSync(arq, salvo);
    }
    x = await chama('POST', prefixo + '/enderecos-gerar', 'ok', { registrar: true, faixa: { tipo: 'palete', rua: '9' } });
    assert.deepStrictEqual([x.st, /letras/.test(x.o.erro)], [400, true]);
    x = await chama('GET', prefixo + '/enderecos-lista?rua=c', 'ok');
    assert.deepStrictEqual(x.o.enderecos.map((e) => e.codigo), ['C-01-01-01']);
    x = await chama('GET', prefixo + '/enderecos-ver?codigo=LOC-C-01-01-01', 'ok');
    assert.deepStrictEqual([x.st, x.o.endereco.codigo, x.o.endereco.seta], [200, 'C-01-01-01', 'baixo']);
    x = await chama('GET', prefixo + '/enderecos-ver?codigo=xx', 'ok');
    assert.strictEqual(x.st, 400);
    x = await chama('GET', prefixo + '/enderecos-nada', 'ok');
    assert.strictEqual(x.st, 404);
    x = await chama('GET', prefixo + '/contagem', 'ok');
    assert.strictEqual(x.tratou, false, 'fora das rotas de endereço não responde');
  }
  /* montada na peça de rotas das três empresas, e a barra leva cada uma pra tela DELA */
  const ro = fs.readFileSync(path.join(raiz, 'lib/checkout/rotas-operacao.js'), 'utf8');
  assert.ok(/require\('\.\/rotas-enderecos'\)\.criar\(\{ prefixo, json, readBody, validarSessao: _leitura\.validarSessao, marca, souAdmin: _souAdminGalpao,\s+contadoNoPredio: \(predio\) => _rotasGalpaoLocal\.contadoNoPredio\(predio\), juntarPosicoes: \(o\) => _rotasGalpaoLocal\.juntarPosicoes\(o\),\s+caixasAgora: \(c\) => _rotasGalpaoLocal\.caixasAgora\(c\), empresaId: cfg\.id,[^\n]*\n\s+vizinha: \(\) => require\('\.\/galpao-vizinha'\)\.de\(cfg\.id, opts\) \}\)/.test(ro) && ro.includes('if (await _rotasEnderecos(req, res, urlObj, method)) return true;'), 'as rotas de endereço não estão montadas');

  /* ═══ 30/11 — OS ATALHOS entre as telas da contagem (o dono: "precisam de um botão atalho pra ficar fácil de ir de uma
     pra outra, interligado"): a fileira nas três telas; ✅ Aprovar só pra admin, decidido pelo servidor ═══ */
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    /* a BARRA (tela larga) e o BOTÃO do celular (<details>) levam as mesmas telas, na mesma ordem: hrefs olha a barra,
       hrefsCel a lista do botão */
    const barra = (h) => h.slice(h.indexOf('<nav class="atalhos"'), h.indexOf('</nav>'));
    const cel = (h) => h.slice(h.indexOf('<details class=\"atalhos-cel\"'), h.indexOf('</details>', h.indexOf('<details class=\"atalhos-cel\"')));
    /* (só os links das TELAS: o 📥 Devoluções, que é de outro serviço, tem o teste dele logo abaixo) */
    const links = (h) => [...h.matchAll(/<a href="(\/[^"]+)"/g)].map((m) => m[1]);
    const hrefs = (h) => links(barra(h)), hrefsCel = (h) => links(cel(h));
    const atual = (h) => (/<span aria-current="page"[^>]*>([^<]+)<\/span>/.exec(barra(h)) || [])[1];
    let h = A.html('/girassol-backup-offline', 'localizacao', false);
    /* 22/12 — O MENU EM GRUPOS, TUDO COM NOME (o dono: "tem mta coisa, alguns só o GIF tem q ficar passando o mouse em cima" … "tudo tem q ter em
       ambos"): na barra, o dia a dia escrito; o resto no "Mais ▾"; o admin no "🔐 Admin ▾"; no celular, a mesma lista com um título por grupo */
    assert.deepStrictEqual([hrefs(h), atual(h)], [['/girassol-backup-offline/guardar', '/girassol-backup-offline/separar', '/girassol-backup-offline/localizacao-repor', '/girassol-backup-offline/localizacao-caixas', '/girassol-backup-offline/localizacao-caixa-codigo', '/girassol-backup-offline/enderecos', '/girassol-backup-offline/galpao-medidas', '/girassol-backup-offline/painel'], '📍 Mapeamento'], 'estoquista: o dia a dia, as caixas e o galpão (no Mais ▾) e o Checkout; o Mapeamento aceso; sem Aprovar');
    h = A.html('/amb-checkout-offline', 'enderecos', true);
    assert.deepStrictEqual([hrefs(h), atual(h)], [['/amb-checkout-offline/localizacao', '/amb-checkout-offline/guardar', '/amb-checkout-offline/separar', '/amb-checkout-offline/localizacao-repor', '/amb-checkout-offline/localizacao-caixas', '/amb-checkout-offline/localizacao-caixa-codigo', '/amb-checkout-offline/galpao-medidas', '/amb-checkout-offline/galpao-aprovar', '/amb-checkout-offline/sem-cadastro', '/amb-checkout-offline/peso-medida', '/amb-checkout-offline/galpao-relatorios', '/amb-checkout-offline/galpao-configuracoes', '/amb-checkout-offline/logins-abertos'], '🏷️ Endereços'], 'admin: o grupo 🔐 Admin (✅ Aprovar, 📊 Relatórios, ⚙️ Configurações, 🔓 Logins), sem o Checkout (25/12: ele está na barra dos sistemas); os Endereços acesos dentro do Mais ▾');
    { const b = barra(h);   /* a tela em que se está dentro de um grupo: o botão do grupo aceso, com o nome dela */
      assert.ok(b.includes('<details data-grupo="mais" data-aqui="1"') && b.includes('<summary>🏷️ Endereços ▾</summary>') && b.includes('<details data-grupo="admin" ontoggle=') && b.includes('<summary>🔐 Admin ▾</summary>'), 'o Mais ▾ aceso com o nome da tela; o Admin, não');
      assert.ok(!/aria-label="[^"]*" title="/.test(b), 'NENHUM item só de ícone na barra (o nome sempre escrito)');
      const e = A.html('/amb-checkout-offline', 'enderecos', false);
      assert.ok(!e.slice(e.indexOf('<nav')).includes('data-grupo="admin"') && !/Admin|galpao-aprovar|sem-cadastro|peso-medida|galpao-relatorios|galpao-configuracoes|logins-abertos/.test(e.slice(e.indexOf('<nav'))), 'o estoquista não recebe NADA do grupo Admin (nem o título)');
      assert.deepStrictEqual(A.GRUPOS.map((g) => g[0]), ['dia', 'caixas', 'galpao', 'admin', 'outros']);
      assert.deepStrictEqual([].concat(...A.GRUPOS.map((g) => g[2])).sort(), A.TELAS.map((t) => t[0]).sort(), 'toda tela está em um grupo, uma vez');
      assert.deepStrictEqual(A.GRUPOS.find((g) => g[0] === 'admin')[2].slice().sort(), A.TELAS.filter((t) => t[3] === 'admin').map((t) => t[0]).sort(), 'o grupo Admin é exatamente as telas de admin'); }
    assert.ok(!links(A.html('/x', 'enderecos', 'sim')).includes('/x/galpao-configuracoes'), 'as ⚙️ Configurações só pro admin de verdade (na barra e no botão)');
    assert.ok(!links(A.html('/x', 'enderecos', 'sim')).includes('/x/galpao-relatorios') && links(A.html('/x', 'enderecos', true)).includes('/x/galpao-relatorios'), 'os 📊 Relatórios também (13/12)');
    assert.deepStrictEqual(links(A.html('/x', 'enderecos', 'sim')).includes('/x/galpao-aprovar'), false, 'admin só com true de verdade (na barra e no botão)');
    assert.throws(() => A.html('javascript:x', 'enderecos', true), /prefixo inválido/);
    /* 02/12 (2) — ↩️ DEVOLUÇÕES na barra, logo depois do 🛒 Checkout Offline (o dono: "adiciona 1 botão link rápido depois de
       checkout offline, pro Devoluções"). Sempre o da EMPRESA da tela (o estoquista só vê as Devoluções da empresa dele),
       em outra aba; o endereço é o MESMO da barra de cima (nav.js), com a barra no fim; empresa sem endereço: sem link */
    { const nav = fs.readFileSync(path.join(raiz, 'public', 'comum', 'nav.js'), 'utf8');
      const host = /var DEV_HOST = '([^']+)'/.exec(nav)[1], doNav = (nome) => host + new RegExp("\\['↩️ Devoluções " + nome + "', DEV_HOST \\+ '([^']+)'\\]").exec(nav)[1];
      const casos = [['/girassol-backup-offline', 'Girassol', 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com/girassol/'], ['/good-checkout-offline', 'GOOD', 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com/'], ['/amb-checkout-offline', 'AMB', 'https://good-devolucoes-x-marketplaces-x-nfsbling.onrender.com/amb/']];
      assert.deepStrictEqual(Object.keys(A.DEVOLUCOES), casos.map((c) => c[0]));
      const ordem = (t) => [...t.matchAll(/>(📍|🏷️|🛒|📥|✅|📖) /g)].map((m) => m[1]).join(' ');
      for (const [pre, nome, url] of casos) {
        assert.strictEqual(doNav(nome), url, 'o mesmo endereço da barra de cima: ' + nome);
        for (const admin of [false, true]) {
          const t = A.html(pre, 'localizacao', admin, { instrucoes: true }), link = '<a href="' + url + '" target="_blank" rel="noopener" data-fora="devolucoes">📥 Devoluções</a>';
          /* 25/12: o admin tem as Devoluções (e o Checkout) na barra dos sistemas, por cima: aqui não repete */
          assert.deepStrictEqual([barra(t).split(link).length, cel(t).split(link).length, (t.match(/onrender\.com/g) || []).length], admin ? [1, 1, 0] : [2, 2, 2], nome + ': um link na barra e um na lista do celular, só o da empresa');
          assert.strictEqual(ordem(barra(t)), admin ? '📍 🏷️ 📖 ✅ 📖' : '📍 🏷️ 📖 🛒 📥 📖', 'depois do Checkout Offline (22/12: as 📖 Instruções duas vezes na barra — dentro do Mais ▾, pro notebook comum, e por último, pra janela larga)');
          assert.strictEqual(ordem(cel(t).slice(cel(t).indexOf('<div>'))), admin ? '📍 🏷️ ✅ 📖' : '📍 🏷️ 🛒 📥 📖', '(22/12) no celular, o grupo Admin antes do Outros (Checkout, Devoluções, Instruções)');
        }
        /* estando no próprio Checkout Offline não existe (a barra é das telas do galpão), mas nas outras duas telas o link fica no mesmo lugar */
        assert.strictEqual(ordem(barra(A.html(pre, 'enderecos', true))), '📍 🏷️ 🏷️ ✅', '(22/12: os Endereços duas vezes — o botão do Mais ▾ aceso com o nome da tela, e ela na lista de dentro)');
      }
      for (const pre of ['/x', '/girassol', '/good-checkout-offline-2', '/constructor']) assert.ok(!/Devoluções|onrender|undefined|function/.test(A.html(pre, 'enderecos', true)), 'empresa sem endereço das Devoluções: sem link — ' + pre);
      /* 04/12 — o dono: "o menu devoluções e o desfazer lançamento, no menu desktop, tão com o mesmo ícone. muda pra ficar
         diferente um do outro": no menu mais cheio (o Mapeamento do admin, com o Desfazer, as Instruções e o Sair) cada item com
         o ícone dele — o 📥 nas Devoluções, o ↩️ no Desfazer */
      for (const pre of Object.keys(A.DEVOLUCOES)) {
        const icones = [...(barra(A.html(pre, 'localizacao', true, { instrucoes: true, desfazer: true, sair: true })) + barra(A.html(pre, 'localizacao', false)).split('</details>').pop()).matchAll(/<(?:a|span|button)\b[^>]*>([^\s<]+)/g)].map((m) => m[1]);   /* (25/12: o 🛒 e o 📥, do menu do estoquista) (13/12: o ícone vai até o espaço ou a próxima etiqueta — o 📊 e a ⚙️ ficam colados, sem o tracinho entre eles) */
        assert.deepStrictEqual([icones.length, new Set(icones).size, icones.includes('📥'), icones.includes('↩️'), icones.filter((x) => x === '📖').length], [20, 19, true, true, 2],   /* (22/12: as 📖 Instruções duas vezes — no Mais ▾ e, na janela larga, na barra) */ pre + ': um ícone diferente em cada item do menu: ' + icones.join(' '));   /* (09/12: e a ⚙️ das Configurações; 13/12: e o 📊 dos Relatórios; 15/12: e o 📏 das Medidas; 21/12: e o 📦 🗃️ 🔖 🚚 ⬇️ 🔓 — o mesmo menu no celular e no notebook) */
      }
      /* o ALTO DA TELA numa linha na tela larga (logo · empresa · área · menu), nas três telas: o estilo vem da barra */
      const est = A.html('/g', 'enderecos', true).split('</style>')[0];
      for (const r of ['@media (min-width:901px){.top{display:flex;flex-wrap:wrap;padding:10px 0 6px}', '.top>.atalhos[data-barra="galpao"]{flex:0 0 auto;max-width:100%;margin:0}',
        '.top .logo{order:-2}.top .empresa{order:-1;font-size:15px;font-weight:700;color:#e8ecf5}', '.top h1{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}}',
        '.top>.bt-imp{margin-left:auto}', '@media (max-width:1439px){.top>.bt-imp span{display:none}}',
        /* (22/12) o menu em grupos: o botão do grupo (Mais ▾, 🔐 Admin ▾) do tamanho dos outros itens; os tracinhos mais perto */
        '.top>.atalhos[data-barra="galpao"]>a,.top>.atalhos[data-barra="galpao"]>span,.top>.atalhos[data-barra="galpao"]>button,.top>.atalhos[data-barra="galpao"]>details>summary{padding:6px 7px;font-size:13px}', '.top>.atalhos[data-barra="galpao"]>i{margin:6px 1px}']) {
        assert.ok(est.includes(r) && est.indexOf(r) > est.indexOf('@media (max-width:600px){'), 'o alto da tela numa linha, falta: ' + r);
      }
      /* (22/12) não sobrou regra de item só de ícone (nem o nome do 🚪 Sair escondido): a barra que não cabe DESCE pra linha de baixo */
      assert.ok(!est.includes('a[aria-label]') && !est.includes('.sair-rotulo{display:none}') && est.includes('.atalhos[data-barra="galpao"]{display:flex;') && /\.atalhos\[data-barra="galpao"\]\{display:flex;[^}]*flex-wrap:wrap\}/.test(est) && !/\.atalhos\[data-barra="galpao"\]\{[^}]*overflow/.test(est), 'a barra quebra a linha (sem rolar de lado: o quadro do grupo não fica cortado)');
      /* O TRACINHO entre os itens DE CIMA da barra: um entre cada dois (os de dentro do quadro de um grupo não têm) */
      { const TR = '<i aria-hidden="true"></i>';
        const miolo = (x) => barra(x).slice(barra(x).indexOf('>') + 1), semQuadros = (x) => miolo(x).replace(/<details[\s\S]*?<\/details>/g, '<details></details>');
        const tracos = (x) => (semQuadros(x).match(/<i aria-hidden="true"(?: class="m-largo")?><\/i>/g) || []).length,   /* (o das 📖 Instruções da janela larga leva a classe dela) */
          itens = (x) => (semQuadros(x).match(/<(?:a|span|button|details)\b[^>]*>/g) || []).filter((e) => !/class="sair-rotulo"/.test(e)).length;
        for (const [tela, adm, o] of [['enderecos', false, { sair: true }], ['localizacao', false, { instrucoes: true, desfazer: true, sair: true }], ['separar', false, { sair: true }], ['enderecos', 'sim', {}], ['enderecos', true, {}], ['localizacao', true, { instrucoes: true, desfazer: true, sair: true }], ['logins', true, { sair: true }], ['relatorios', true, { sair: true }]]) {
          const x = A.html('/girassol-backup-offline', tela, adm, o);
          assert.ok(itens(x) >= 6 && tracos(x) === itens(x) - 1 && !miolo(x).startsWith(TR) && !miolo(x).endsWith(TR) && !miolo(x).includes(TR + TR) && !/<details[^>]*>(?:(?!<\/details>)[\s\S])*<i aria-hidden/.test(miolo(x)), 'um tracinho entre cada dois itens de cima — ' + tela + ' (admin=' + adm + '): ' + itens(x) + ' itens, ' + tracos(x) + ' tracinhos');
        }
        /* o 🚪 Sair por último, com o nome escrito */
        assert.ok(barra(A.html('/g', 'enderecos', true, { sair: true })).endsWith('</details>' + TR + '<button type="button" data-acao="sair" data-rotulo="1600" aria-label="Sair"' + A.BOTAO_SAIR.split('aria-label="Sair"')[1]), 'o 🚪 Sair depois do grupo do admin');
        /* nas telas do grupo Admin: o botão do grupo aceso com o nome da tela, e ela marcada lá dentro */
        for (const [id, nome] of [['peso', '⚖️ Peso e medida'], ['relatorios', '📊 Relatórios'], ['configuracoes', '⚙️ Configurações'], ['logins', '🔓 Logins abertos'], ['galpao-aprovar', '✅ Aprovar contagem']]) {
          const b = barra(A.html('/g', id, true));
          assert.ok(b.includes('<details data-grupo="admin" data-aqui="1"') && b.includes('<summary>' + nome + ' ▾</summary>') && b.includes('<span aria-current="page">' + nome + '</span>') && b.includes('<details data-grupo="mais" ontoggle='), id + ': o grupo Admin aceso com o nome da tela');
        }
        /* o ↩️ Desfazer lançamento: no notebook, dentro do Mais ▾ ("Esta tela"); no celular, na lista */
        { const x = A.html('/g', 'localizacao', false, { desfazer: true, instrucoes: true });
          assert.ok(barra(x).split('data-acao="painel-desfazer"').length === 2 && cel(x).split('data-acao="painel-desfazer"').length === 2 && barra(x).includes('<em>Esta tela</em>' + A.BOTAO_DESFAZER + '<button type="button" class="m-estreito" data-acao="instrucoes"'), 'o Desfazer no Mais ▾ (com as Instruções do notebook comum logo depois) e na lista do celular');
          assert.ok(barra(x).includes(`onclick="if(event.target.closest('a,button'))this.open=false"`), 'o toque num item de dentro fecha o quadro'); }
      }
      assert.ok(!/\.top h1\{[^}]*display:none/.test(est), 'o título some da vista sem display:none (o leitor de tela continua lendo)'); }
    /* 01/12 — o dono: "coloca eles numa barrinha, tipo de menu": a barra leva o próprio estilo (faixa única, rola de lado no
       celular), a tela atual acesa e o ✅ Aprovar do admin na ponta direita */
    h = A.html('/g', 'enderecos', true);
    assert.ok(/^<style>[^<]*\.atalhos\[data-barra="galpao"\]\{display:flex[^<]*flex-wrap:wrap[^<]*\[aria-current="page"\]\{background:#f2b33d[^<]*>i\{flex:0 0 1px[^<]*<\/style><nav class="atalhos" data-barra="galpao" aria-label="Telas do galpão">/.test(h), 'a barra com o estilo dela: ' + h.slice(0, 120));
    assert.ok(h.includes('.atalhos[data-barra="galpao"]>[aria-current="page"]{background:#f2b33d;color:#1a1406}') && h.includes('.atalhos[data-barra="galpao"]>details>div>[aria-current="page"]{background:#f2b33d;color:#1a1406}') && h.includes('.atalhos[data-barra="galpao"]>details[data-aqui]>summary{background:#f2b33d;color:#1a1406}'), 'a tela em que se está acesa: na barra, dentro do quadro do grupo, e o botão do grupo');
    /* 25/12 — a barra dos sistemas (public/comum/nav.js) entra só na página do admin */
    const BARRA_SIS = require('../lib/checkout/barra-dos-sistemas').script(); assert.ok(BARRA_SIS.includes('/comum/nav.js') && !A.html('/g', 'enderecos', false).includes('nav.js') && !A.html('/g', 'enderecos', 'sim').includes('nav.js'), 'a do estoquista não leva a barra dos sistemas');
    /* 22/12 — a barra INTEIRA do admin nos 🏷️ Endereços: o dia a dia com o nome, o Mais ▾ (aceso, com o nome da tela), o Checkout, o
       Admin ▾ — um tracinho entre cada dois de cima */
    { const TG = ' ontoggle="' + A.FECHA_FORA.replace(/>/g, '&gt;') + '" onclick="if(event.target.closest(\'a,button\'))this.open=false">', TR = '<i aria-hidden="true"></i>';
      assert.strictEqual(barra(h) + '</nav>', '<nav class="atalhos" data-barra="galpao" aria-label="Telas do galpão"><a href="/g/localizacao">📍 Mapeamento</a>' + TR +
        '<a href="/g/guardar">🚚 A guardar</a>' + TR + '<a href="/g/separar">📦 Separar</a>' + TR + '<a href="/g/localizacao-repor">⬇️ Reposição</a>' + TR +
        '<details data-grupo="mais" data-aqui="1"' + TG + '<summary>🏷️ Endereços ▾</summary><div><em>Caixas</em><a href="/g/localizacao-caixas">🗃️ Caixa master pendente</a><a href="/g/localizacao-caixa-codigo">🔖 Caixas com código</a>' +
        '<em>Galpão</em><span aria-current="page">🏷️ Endereços</span><a href="/g/galpao-medidas">📏 Medidas do galpão</a></div></details>' + TR +
        '<details data-grupo="admin"' + TG + '<summary>🔐 Admin ▾</summary><div><a href="/g/galpao-aprovar">✅ Aprovar contagem</a><a href="/g/sem-cadastro">🚫 Sem cadastro no Bling</a><a href="/g/peso-medida">⚖️ Peso e medida</a><a href="/g/galpao-relatorios">📊 Relatórios</a><a href="/g/galpao-configuracoes">⚙️ Configurações</a><a href="/g/logins-abertos">🔓 Logins abertos</a></div></details></nav>');
      /* … e a do celular: UM botão com o nome da tela, que abre a MESMA lista, com um título em cada grupo */
      assert.strictEqual(h.slice(h.indexOf('<details class="atalhos-cel"')), '<details class="atalhos-cel" data-barra="galpao" ontoggle="' + A.FECHA_FORA.replace(/>/g, '&gt;') + '"><summary><span>🏷️ Endereços</span><small>opções</small><b aria-hidden="true">▾</b></summary>' +
        '<div><em>Dia a dia</em><a href="/g/localizacao">📍 Mapeamento de Estoque</a><a href="/g/guardar">🚚 A guardar</a><a href="/g/separar">📦 Separar pela posição</a><a href="/g/localizacao-repor">⬇️ Reposição</a>' +
        '<em>Caixas</em><a href="/g/localizacao-caixas">🗃️ Caixa master pendente</a><a href="/g/localizacao-caixa-codigo">🔖 Caixas com código</a>' +
        '<em>Galpão</em><span aria-current="page">🏷️ Endereços</span><a href="/g/galpao-medidas">📏 Medidas do galpão</a>' +
        '<em>🔐 Admin</em><a href="/g/galpao-aprovar">✅ Aprovar contagem</a><a href="/g/sem-cadastro">🚫 Sem cadastro no Bling</a><a href="/g/peso-medida">⚖️ Peso e medida</a><a href="/g/galpao-relatorios">📊 Relatórios</a><a href="/g/galpao-configuracoes">⚙️ Configurações</a><a href="/g/logins-abertos">🔓 Logins abertos</a>' +
        '<small>WMS ' + A.VERSAO_TEXTO + '</small></div></details>' + BARRA_SIS);
      /* as mesmas telas na barra e no celular, pros dois papéis (o dono: "tudo tem q ter em ambos") */
      for (const adm of [false, true]) for (const tl of A.TELAS.filter((t) => !t[3] || adm).map((t) => t[0])) { const x = A.html('/g', tl, adm, { sair: true, instrucoes: true, desfazer: true });
        const nomes = (t) => [...new Set([...t.matchAll(/<(?:a href="([^"]+)"|span aria-current="page"|button type="button" (?:class="m-(?:largo|estreito)" )?data-acao="([a-z-]+)")/g)].map((m) => m[1] || m[2] || 'aqui'))].sort();   /* (as 📖 Instruções estão duas vezes na barra: contam uma) */
        assert.deepStrictEqual(nomes(barra(x)), nomes(cel(x)), 'a barra e o celular com os mesmos comandos — ' + tl + ' (admin=' + adm + ')'); } }
    /* (06/12, o dono: "o dropdown do menu só volta a ficar pequeno, recolhe, se eu bato o dedo em cima dele de novo … não tem
       como clicar fora e já sair?") aberto, o toque fora fecha; o de dentro não; fechado, o ouvinte sai */
    { const codigo = /<details class="atalhos-cel" data-barra="galpao" ontoggle="([^"]*)">/.exec(h)[1].replace(/&gt;/g, '>');
      assert.ok(!/[<>]/.test(/ontoggle="([^"]*)"/.exec(h)[1]), 'no atributo, sem < nem > (quem procura o fim da etiqueta não se perde)');
      const ouv = {}, doc = { addEventListener: (tp, f) => { ouv[tp] = f; }, removeEventListener: (tp, f) => { if (ouv[tp] === f) delete ouv[tp]; } };
      const d = { open: true, contains: (x) => x === 'dentro' };
      const toggle = () => require('vm').runInNewContext('(function(){' + codigo + '}).call(d)', { d, document: doc, setTimeout: (f) => f() });
      toggle();
      ouv.click({ target: 'dentro' });
      assert.strictEqual(d.open, true, 'o toque dentro não fecha');
      ouv.click({ target: 'fora' });
      assert.strictEqual(d.open, false, 'o toque fora fecha');
      toggle();
      assert.ok(!ouv.click, 'fechado: o ouvinte sai'); }
    /* (06/12, o dono: "Separar pela posição e Caixa master tão com o mesmo emoji no dropdown do submenu, arruma isso, tem que ser
       diferentes") cada tela com o seu */
    { const em = A.TELAS.map((t) => t[1].split(' ')[0]);
      assert.strictEqual(new Set(em).size, em.length, 'um emoji por tela: ' + em.join(' ')); }
    /* 05/12 — o dono: "O Separar pode colocar no dropdown do layout no celular, q tem em mapeamento": a 📦 Separar pela posição
       entra na lista do "opções" (logo depois do Mapeamento) — na barra da tela larga, só quando é a tela em que se está */
    { const hs = A.html('/g', 'separar', false);
      const ORD = ['/g/localizacao', '/g/guardar', '/g/localizacao-repor', '/g/localizacao-caixas', '/g/localizacao-caixa-codigo', '/g/enderecos', '/g/galpao-medidas', '/g/painel'];
      assert.deepStrictEqual([barra(h).includes('/g/separar'), barra(hs).includes('<span aria-current="page">📦 Separar</span>'), hrefs(hs), hrefsCel(hs)],
        [true, true, ORD, ORD], '(21/12: o mesmo menu no celular e no notebook; 22/12: com o nome, em grupos) na barra o nome curto aceso na tela dela; as mesmas telas, na mesma ordem, na barra e no celular');
      assert.ok(cel(hs).includes('<summary><span>📦 Separar pela posição</span>') && cel(A.html('/g', 'localizacao', false)).includes('<a href="/g/separar">📦 Separar pela posição</a>')); }
    assert.ok(h.endsWith('</details>' + BARRA_SIS) && !/<details[^>]* open/.test(h), 'o botão nasce fechado e é a última coisa do trecho');
    /* 02/12 — o 📖 Instruções na barra, POR ÚLTIMO (o dono: "esse botão, joga lá pra cima, por último ali… depois de Checkout
       Offline"): só entra pra tela que pede (opc.instrucoes === true); é um <button> (quem abre o quadro é a tela) */
    { const hi = A.html('/g', 'localizacao', true, { instrucoes: true }), he = A.html('/g', 'localizacao', false, { instrucoes: true });
      assert.strictEqual(A.BOTAO_INSTRUCOES, '<button type="button" data-acao="instrucoes" aria-controls="instrucoes" aria-expanded="false">📖 Instruções</button>');
      const LARGO = A.BOTAO_INSTRUCOES.replace('<button type="button" ', '<button type="button" class="m-largo" '), ESTREITO = A.BOTAO_INSTRUCOES.replace('<button type="button" ', '<button type="button" class="m-estreito" ');
      /* (22/12) na barra: por último só na janela larga (1500 px ou mais — a classe m-largo, com o tracinho dela); no notebook comum, dentro do
         Mais ▾ (Esta tela), pra barra caber na linha do título a 1366 px */
      assert.ok(barra(hi).includes('<em class="m-estreito">Esta tela</em>' + ESTREITO + '</div></details>') && barra(he).includes('<em class="m-estreito">Esta tela</em>' + ESTREITO + '</div></details>') && hi.includes('.atalhos[data-barra="galpao"]>.m-largo{display:none}') &&
        hi.includes('@media (min-width:1500px){.atalhos[data-barra="galpao"]>button.m-largo{display:inline-block}.atalhos[data-barra="galpao"]>i.m-largo{display:block}.atalhos[data-barra="galpao"]>details>div>.m-estreito{display:none}}'), 'as Instruções no Mais ▾ (notebook) e na barra (janela larga): uma some quando a outra aparece');
      assert.ok(barra(hi).endsWith('<a href="/g/logins-abertos">🔓 Logins abertos</a></div></details><i aria-hidden="true" class="m-largo"></i>' + LARGO) && hi.endsWith('<em>Esta tela</em>' + A.BOTAO_INSTRUCOES + '<small>WMS ' + A.VERSAO_TEXTO + '</small></div></details>' + BARRA_SIS), 'admin: na barra depois do grupo 🔐 Admin, por último; no celular, no fim do Outros');
      assert.ok(barra(he).endsWith('<a href="/g/painel">🛒 Checkout</a><i aria-hidden="true" class="m-largo"></i>' + LARGO) && he.endsWith('<a href="/g/painel">🛒 Checkout Offline</a>' + A.BOTAO_INSTRUCOES + '<small>WMS ' + A.VERSAO_TEXTO + '</small></div></details>'), 'estoquista: depois do Checkout Offline');
      for (const o of [undefined, {}, { instrucoes: false }, { instrucoes: 'sim' }, { instrucoes: 1 }]) assert.ok(!/data-acao="instrucoes"/.test(A.html('/g', 'localizacao', true, o)), 'sem pedir, sem botão');
      assert.ok(/\.atalhos\[data-barra="galpao"\]>button\{flex:0 0 auto;white-space:nowrap;font-size:14px;line-height:1\.2;padding:8px 14px;border-radius:8px\}/.test(hi) && /\.atalhos-cel\[data-barra="galpao"\]>div>button\{display:flex;align-items:center;width:100%;min-height:46px;padding:10px 12px;border-radius:8px;font-size:16px\}/.test(hi), 'o botão com a cara dos outros itens');
      /* o Mapeamento e (02/12) os Endereços têm o quadro das instruções; o Aprovar não ganha o botão */
      const marca = require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js'));
      assert.deepStrictEqual([require('../lib/checkout/painel/localizacao').renderizar(marca).split('data-acao="instrucoes"').length - 1, require('../lib/checkout/painel/enderecos').renderizar(marca).split('data-acao="instrucoes"').length - 1, require('../lib/checkout/painel/galpao-aprovar').renderizar(marca).split('data-acao="instrucoes"').length - 1].map((n, i) => (i < 2 ? n >= 2 : n)), [true, true, 0]); }
    const css = /^<style>([^<]*)<\/style>/.exec(h)[1], celular = css.slice(css.indexOf('@media (max-width:600px){'));
    assert.ok(css.includes('.atalhos-cel[data-barra="galpao"]{display:none}@media (max-width:600px){.atalhos[data-barra="galpao"]{display:none}.atalhos-cel[data-barra="galpao"]{display:block;'), 'tela larga: só a barra; celular: só o botão');
    /* na linha do título: sem a margem de faixa, encolhendo antes de empurrar. 01/12 (11) — no celular, o "opções" na MESMA
       linha do título, à direita (o dono: "1 linha só"): pequeno, sem o nome da tela (é o título), e a lista abrindo
       embaixo dele, encostada na direita da tela */
    /* 01/12 (6) — "e centraliza os menus submenus": na coluna do MEIO do título (grid-column:2); com a linha quebrada
       (janela estreita), as margens automáticas põem a barra no meio */
    assert.ok(css.includes('.top>.atalhos[data-barra="galpao"]{flex:0 1 auto;min-width:0;margin:0 auto;grid-column:2}') && celular.includes('.top>.atalhos-cel[data-barra="galpao"]{flex:0 0 auto;margin:0 0 0 auto}') && !css.includes('order:9') &&
      celular.includes('.top>.atalhos-cel[data-barra="galpao"]>summary{min-height:36px;padding:5px 9px;gap:5px}') && celular.includes('.top>.atalhos-cel[data-barra="galpao"]>summary>span{display:none}') &&
      celular.includes('.top>.atalhos-cel[data-barra="galpao"]>summary>small{margin:0;font-size:13px;color:#c9d2e6}') &&
      celular.includes('.top>.atalhos-cel[data-barra="galpao"]>div{left:auto;width:min(290px,calc(100vw - 32px));border-top:1px solid #f2b33d;border-radius:11px 0 11px 11px}') &&
      celular.indexOf('.top>.atalhos-cel[data-barra="galpao"]>summary{') > celular.indexOf('.atalhos-cel[data-barra="galpao"]>summary{') &&
      celular.indexOf('.top>.atalhos-cel[data-barra="galpao"]>div{') > celular.indexOf('.atalhos-cel[data-barra="galpao"]>div{') &&
      css.indexOf('.top>.atalhos[data-barra="galpao"]{') < css.indexOf('@media (max-width:600px)'), 'a barra dentro do título');
    assert.ok(/\.atalhos-cel\[data-barra="galpao"\]>div\{position:absolute;[^}]*z-index:60/.test(celular) && /\.atalhos-cel\[data-barra="galpao"\]>div>\[aria-current="page"\]\{background:#f2b33d/.test(celular) &&
      /\.atalhos-cel\[data-barra="galpao"\]>div>a,[^{]*\{[^}]*min-height:46px/.test(celular), 'a lista por cima da tela, a atual acesa, toque de 46 px');
    for (const adm of [false, true]) {
      const x = A.html('/g', 'enderecos', adm);
      /* (22/12) o menu em grupos: a barra e o botão do celular com as MESMAS telas (nos Endereços, a tela em que se está não tem link). Na
         barra o 🛒 Checkout vem antes do grupo do admin; no celular, o Outros (com ele) fica no fim */
      const base = ['/g/localizacao', '/g/guardar', '/g/separar', '/g/localizacao-repor', '/g/localizacao-caixas', '/g/localizacao-caixa-codigo', '/g/galpao-medidas'];
      const doAdmin = adm ? ['/g/galpao-aprovar', '/g/sem-cadastro', '/g/peso-medida', '/g/galpao-relatorios', '/g/galpao-configuracoes', '/g/logins-abertos'] : [];
      assert.deepStrictEqual([hrefs(x), hrefsCel(x)], [base.concat(adm ? [] : ['/g/painel'], doAdmin), base.concat(doAdmin, adm ? [] : ['/g/painel'])], 'a barra e o botão com as mesmas telas (admin=' + adm + ')');
    }
    assert.ok(A.html('/g', 'galpao-aprovar', false).includes('<summary><span>☰ Telas do galpão</span>'), 'tela que não está na lista de quem vê: o botão diz o que é');
    /* nas três telas, com a marca de cada empresa */
    for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
      const mk = require(path.join(raiz, pasta, 'painel-marca.js')), P = '/' + pasta;
      const telas = { enderecos: require('../lib/checkout/painel/enderecos'), localizacao: require('../lib/checkout/painel/localizacao') };
      for (const nome of Object.keys(telas)) {
        const est = telas[nome].renderizar(mk), adm = telas[nome].renderizar(mk, { admin: true });
        assert.ok(!est.includes('galpao-aprovar') && est.includes('<nav class="atalhos"') && hrefs(est).includes(P + '/painel') && hrefsCel(est).includes(P + '/painel'), pasta + ' ' + nome + ': a tela do estoquista leva o Aprovar ou ficou sem atalho');
        assert.ok(hrefs(adm).includes(P + '/galpao-aprovar') && hrefsCel(adm).includes(P + '/galpao-aprovar') && !/\{\{[A-Z_]+\}\}/.test(adm), pasta + ' ' + nome + ': a do admin sem o Aprovar');
      }
      const ap = require('../lib/checkout/painel/galpao-aprovar').renderizar(mk);
      /* 01/12 — AS TRÊS TELAS NO MESMO ESQUEMA. O dono: "dá pra deixar mais pro lado ainda a borda […] pq vc faz tão
         pequeno? e ajusta pra nas outras páginas do endereço também ficar no mesmo esquema" e "os botões ali localização
         endereço, não dá pra colocar já lá em cima, depois do Girassol? assim também ganha espaço": nenhuma tem teto de
         largura (eram 1500, 980 e 1100px) nem a folga de 64px; e os atalhos ficam DENTRO da linha do título, depois do
         nome da empresa */
      for (const [nome, h] of [['localizacao', telas.localizacao.renderizar(mk)], ['enderecos', telas.enderecos.renderizar(mk)], ['galpao-aprovar', ap]]) {
        assert.ok(h.includes('.wrap{margin:0 auto}') && !/\.wrap\{[^}]*max-width/.test(h) && !h.includes('padding-left:64px') && /body\{[^}]*padding:0 16px 72px\}/.test(h), pasta + ' ' + nome + ': a tela vai até a borda da janela (16 pontos de cada lado)');
        const i0 = h.indexOf('<div class="top">'), i1 = h.indexOf('\n  </div>\n', i0), topo = h.slice(i0, i1);
        assert.ok(i0 > 0 && i1 > i0 && (h.match(/<nav class="atalhos"/g) || []).length === 1, pasta + ' ' + nome + ': uma barra só');
        assert.ok(topo.indexOf('class="empresa"') > 0 && topo.indexOf('class="empresa"') < topo.indexOf('<nav class="atalhos" data-barra="galpao"') && topo.includes('<details class="atalhos-cel" data-barra="galpao" ontoggle="'), pasta + ' ' + nome + ': os atalhos na linha do título, depois do nome da empresa');
        /* 02/12 — nos Endereços o 🖨️ saiu da linha do título: fica na ponta da linha das abas, logo embaixo (scripts/teste-galpao-planta-tela.js) */
        if (nome === 'enderecos') assert.ok(!topo.includes('id="btImp"') && h.indexOf('id="btImp"') > h.indexOf('<div class="abas-linha">') && h.indexOf('<div class="abas-linha">') > i1, 'nos Endereços, o 🖨️ na linha das abas');
        /* 01/12 (6) — "e centraliza os menus submenus": o alto são TRÊS colunas — o título (logo, nome da tela e empresa
           juntos no .top-esq), a barra de atalhos e o que houver à direita —, as duas de fora com a mesma largura, pra a
           barra ficar no MEIO da janela. A barra (e o botão do celular) continuam filhos diretos do .top. Janela que
           não dá uma linha: volta a fileira que quebra */
        { const esq = /^<div class="top">\s*<div class="top-esq">([\s\S]*?)\n    <\/div>\s*<style>/.exec(topo);
          assert.ok(esq && esq[1].includes('class="logo"') && esq[1].includes('<h1>') && esq[1].includes('class="empresa"') && !esq[1].includes('atalhos'), pasta + ' ' + nome + ': o título agrupado à esquerda, sem a barra dentro');
          assert.ok(/<\/style><nav class="atalhos" data-barra="galpao"/.test(topo.slice(esq[0].length - 7)) && (topo.match(/<div class="top-esq">/g) || []).length === 1, pasta + ' ' + nome + ': a barra é filha direta do alto'); }
        assert.ok(h.includes('.top{display:grid;grid-template-columns:minmax(max-content,1fr) auto minmax(max-content,1fr);align-items:center;gap:8px 11px;padding:20px 0 8px}') && h.includes('.top-esq{display:flex;align-items:center;gap:11px;min-width:0}'), pasta + ' ' + nome + ': três colunas, as de fora iguais');
        assert.ok(h.indexOf('@media (max-width:1279px){ .top{display:flex;flex-wrap:wrap} }') > h.indexOf('.top{display:grid;'), pasta + ' ' + nome + ': a linha do título quebra quando a janela não dá uma linha');
        /* 01/12 (8) — OS NOMES. O dono: "faz Gestão de Estoque (WMS). Ao invés de localização, chama de Mapeamento de Estoque"
           e "associa o título da página também de destino": o nome da ÁREA (o do botão único) em cima do nome da tela e no
           <title> das três; a tela do inventário se chama Mapeamento de Estoque (o endereço continua /localizacao) */
        { const AREA = A.AREA, TIT = { localizacao: ['Mapeamento de Estoque', '<h1>📍 Mapeamento de Estoque</h1>'], enderecos: ['Endereços e etiquetas', '<h1>Endereços e etiquetas</h1>'], 'galpao-aprovar': ['Aprovar contagem', '<h1>✅ Aprovar contagem no Bling</h1>'] }[nome];
          assert.strictEqual(AREA, '🏭 Gestão de Estoque (WMS)');
          assert.ok(!h.includes('{{AREA}}') && h.includes('<title>' + TIT[0] + ' · ' + AREA + ' · ' + mk.NOME + '</title>'), pasta + ' ' + nome + ': o <title> com o nome da tela e o da área: ' + (/<title>[^<]*<\/title>/.exec(h) || [''])[0]);
          /* 02/12 — a versão do WMS entra entre o nome da área e o da tela (scripts/teste-galpao-versao.js cobra o resto) */
          assert.ok(topo.split('<span class="wms">' + AREA + '</span><span class="wms-versao" title="Versão do WMS que está no ar: o dia e a hora em que ela subiu">' + A.VERSAO_TEXTO + '</span>' + TIT[1]).length === 2 && (h.match(/class="wms"/g) || []).length === 1, pasta + ' ' + nome + ': o nome da área em cima do nome da tela, uma vez');
          assert.ok(h.includes('.top .wms{display:block;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--girassol);line-height:1.3}'), pasta + ' ' + nome + ': o nome da área sem o estilo dele');
          assert.ok(!/<h1>[^<]*Localização/.test(h) && !/<title>[^<]*Localização/.test(h), pasta + ' ' + nome + ': o nome antigo da tela no título'); }
        /* 01/12 (11) — CELULAR: O TÍTULO NUMA LINHA SÓ. O dono, com o print do celular: "esse gestão de estoque wms
           mapeamento de estoque título também tá muito grande, tem que diminuir. 1 linha só": até 600 px, o logo menor, o
           nome da tela numa linha (reticências se não couber) e o nome da área e o da empresa fora — o MESMO bloco nas
           três telas (nos Endereços o título fica dentro do .tit, que também encolhe), DEPOIS das regras do título que ele
           muda (no CSS, a que vem depois ganha) */
        { const bloco = '  @media (max-width:600px){\n    .top{flex-wrap:nowrap;gap:8px;padding:10px 0 6px}\n    .top-esq{flex:1 1 auto;gap:8px}\n    .top .logo{width:28px;height:28px;border-radius:7px}\n    ' +
            (nome === 'enderecos' ? '.top .tit,.top .tit-wms{min-width:0}' : '.top .tit-wms{min-width:0}') + '\n    .top h1{font-size:clamp(13px,3.9vw,15px);line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}   /* (15 no celular comum, 14 nos de 360 px) */\n    .top .wms,.top .empresa{display:none}\n  }\n';
          const i = h.indexOf(bloco);
          assert.ok(i > 0 && h.split(bloco).length === 2, pasta + ' ' + nome + ': o título do celular numa linha (o bloco)');
          for (const base of ['.top{display:grid;', '@media (max-width:1279px){ .top{display:flex;flex-wrap:wrap} }', '.top-esq{display:flex;', '.top h1{font-size:19px', '.top .wms{display:block;', '.top .empresa{font-size:14px', '.logo{width:34px;']) {
            assert.ok(h.indexOf(base) >= 0 && h.indexOf(base) < i, pasta + ' ' + nome + ': o bloco do celular antes de ' + base + ' (ela ganharia)');
          }
          if (nome === 'enderecos') assert.ok(h.indexOf('@media (max-width:600px){ .top{padding:14px 0 6px}') < i, 'nos Endereços, depois da regra antiga do celular'); }
      }
      /* 01/12 (4) — CAMPO QUE APARECE. O dono: "olha os campos de bipar e digitar, quase não dá pra ver. tem que ajustar
         isso também". O campo tinha a cor do quadro em volta (--carta2 sobre --carta2) e a borda era a linha fina dos
         cards (1,2 pra 1). Agora, nas duas telas que têm campo de digitar: fundo próprio (--campo, diferente dos dois
         fundos de card), borda clara (--campo-borda) com pelo menos 3 pra 1 contra os dois fundos de card e contra o
         próprio campo, e o texto de exemplo legível (4,5 pra 1) — as contas saem das cores escritas na página */
      for (const [nome, h] of [['localizacao', telas.localizacao.renderizar(mk)], ['enderecos', telas.enderecos.renderizar(mk)]]) {
        const css = [...h.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
        const cor = (n) => { const m = new RegExp('--' + n + ':(#[0-9a-f]{6});').exec(css); assert.ok(m, pasta + ' ' + nome + ': a página sem a cor --' + n); return m[1]; };
        const lum = (x) => { const c = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
        const razao = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
        const campo = cor('campo'), borda = cor('campo-borda'), quem = pasta + ' ' + nome + ': ';
        /* as regras gerais de campo (seletor `input`, `select` ou `input,select`): todas com o fundo e a borda de campo */
        const gerais = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim().split(','), m[2]]).filter((g) => g[0].every((s) => s === 'input' || s === 'select'));
        for (const tipo of ['input', 'select']) assert.ok(gerais.some((g) => g[0].includes(tipo)), quem + 'sem a regra geral de ' + tipo);
        for (const g of gerais) assert.ok(g[1].includes('background:var(--campo);border:1px solid var(--campo-borda);'), quem + 'a regra de ' + g[0] + ' sem o fundo/borda de campo: ' + g[1]);
        assert.ok(!/\b(?:input|select)\b[^{}]*\{[^}]*(?:background:var\(--carta2?\)|border(?:-color)?:[^;}]*var\(--linha\))/.test(css), quem + 'alguma regra devolve ao campo a cor do card ou a linha fina');
        assert.ok(campo !== cor('carta') && campo !== cor('carta2'), quem + 'o campo com a mesma cor do quadro em volta');
        for (const fundo of ['carta', 'carta2', 'campo']) assert.ok(razao(borda, cor(fundo)) >= 3, quem + 'a borda do campo com ' + razao(borda, cor(fundo)).toFixed(2) + ':1 contra --' + fundo + ' (mínimo 3:1)');
        assert.ok(css.includes('input::placeholder{color:var(--calmo);opacity:1}') && razao(cor('calmo'), campo) >= 4.5, quem + 'o texto de exemplo do campo apagado');
        assert.ok(razao(cor('texto'), campo) >= 7, quem + 'o texto digitado com pouco contraste');
      }
      { const base = [P + '/localizacao', P + '/guardar', P + '/separar', P + '/localizacao-repor', P + '/localizacao-caixas', P + '/localizacao-caixa-codigo', P + '/enderecos', P + '/galpao-medidas'], adm = [P + '/sem-cadastro', P + '/peso-medida', P + '/galpao-relatorios', P + '/galpao-configuracoes', P + '/logins-abertos'];
        assert.deepStrictEqual([hrefs(ap), hrefsCel(ap), atual(ap)], [base.concat(adm), base.concat(adm), '✅ Aprovar contagem'], pasta + ': a aprovação leva pras outras (22/12: o menu em grupos — as mesmas telas na barra e no celular)'); }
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
    assert.ok(/souAdmin: _leitura\.souAdmin,\n  \}\);/.test(ro) && /criar\(\{ prefixo, validarSessao, souAdmin: \(nome\) => _souAdminGalpao\(nome\) \}\)/.test(ro), 'a Localização recebe a mesma regra (27/12: e a leitura do conector, por cima dela)');
  }
  const nav = fs.readFileSync(path.join(raiz, 'public/comum/nav.js'), 'utf8');
  const ie = nav.slice(nav.indexOf('function itensEstoque'), nav.indexOf('function itensDevolucoes'));
  /* 01/12 — a barra segue a FICHA da empresa (config-empresa: galpao): ligado, leva pros endereços DELA; desligado (a AMB,
     cujo estoque não fica neste galpão), a linha dela não tem nenhum atalho do galpão */
  for (const pasta of ['girassol-backup-offline', 'amb-checkout-offline', 'good-checkout-offline']) {
    const ligado = require('../lib/checkout/config-empresa').configCheckout(pasta.split('-')[0]).galpao;
    /* 01/12 (8): na barra de cima é UM item — 🏭 Gestão de Estoque (WMS), que abre o inventário; os Endereços ficam a um toque
       de lá (a barrinha de atalhos da tela). Link direto pros endereços na barra, de ninguém */
    assert.strictEqual(new RegExp("indexOf\\('/" + pasta + "'\\) === 0\\) return \\[\\['🏭 Gestão de Estoque \\(WMS\\)', '/" + pasta + "/localizacao\\?aba=planta'\\]\\];").test(ie), ligado, 'a barra de ' + pasta + (ligado ? ' não leva pra Gestão de Estoque DELA' : ' leva pro galpão com o galpão dela DESLIGADO'));
    assert.ok(!ie.includes('/' + pasta + '/enderecos'), 'a barra de ' + pasta + ' com link direto pros endereços (é pela Gestão de Estoque)');
  }
  _fim = true;
  console.log('ok — endereços do galpão: Rua-Prédio-Nível-Apto, faixa e cadastro sem duplicar nem apagar; etiqueta 10x15/10x5 e placa de coluna desenhadas, viram ZPL que volta idêntico e o zxing lê o LOC- de cada uma; rotas com sessão nas três empresas');
})().catch((e) => { console.error(e); process.exit(1); });
