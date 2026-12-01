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
      LOC-A-03-02-01 na 10x15 (girada pro rolo), na 10x5 e os 8 códigos da placa de coluna;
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
  assert.deepStrictEqual(G.ler('A-03-02-01'), { rua: 'A', predio: 3, nivel: 2, apto: 1, codigo: 'A-03-02-01' });
  assert.deepStrictEqual(G.ler(' loc-a-03-02-01 '), { rua: 'A', predio: 3, nivel: 2, apto: 1, codigo: 'A-03-02-01' });
  assert.deepStrictEqual(G.ler('a-3-2-1'), { rua: 'A', predio: 3, nivel: 2, apto: 1, codigo: 'A-03-02-01' }, 'quem digita sem o zero');
  assert.deepStrictEqual(G.ler('AB-99-12-10').codigo, 'AB-99-12-10');
  /* o formato ANTIGO não é lido (o nível mudou de sentido: ler A03-2-1 como novo apontaria outra posição) */
  for (const x of ['A03-2-1', 'A03-0-1', 'E05-3', 'LOC-A03-2-1', 'A-03-02', 'A-00-01-01', 'A-01-00-01', 'A-01-01-00', 'A-1-1-100', 'ABC-01-01-01', '1A-01-01-01', 'A-01-01-01-01', 'A 01 01 01', '', null, 'LOC-'])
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
  assert.ok(/prédio de 01 a 99/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 5, predioAte: 2, nivelDe: 1 })));
  assert.ok(/prédio de 01 a 99/.test(erro({ tipo: 'palete', rua: 'A', predioDe: 0, nivelDe: 1 })));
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
  /* o que o desenho escreve e as setas que ele traça (o canvas de mentira só pinta retângulo) */
  const espiar = (ctx) => { const textos = [], tracos = []; let atual = null;
    ctx.fillText = function (t, x) { textos.push([String(t), Math.round(x), this.textAlign]); };
    ctx.beginPath = () => { atual = []; }; ctx.moveTo = (x, y) => atual.push([Math.round(x), Math.round(y)]); ctx.lineTo = (x, y) => atual.push([Math.round(x), Math.round(y)]);
    ctx.closePath = () => { tracos.push(atual); };
    return { textos, tracos }; };
  /* as faixas de barras na coluna dos códigos, abaixo do cabeçalho: [topo, altura] de cada uma (as linhas de 5–6 pontos que
     separam os níveis não contam) */
  const faixasDeBarras = (bits, W, H) => { const f = []; let ini = -1;
    for (let y = 170; y <= H; y++) { let preto = 0; if (y < H) for (let x = 150; x < 780; x++) preto += bits[y * W + x];
      const tem = preto > 60 && preto < 560;   /* barras: nem vazio nem linha cheia */
      if (tem && ini < 0) ini = y; if (!tem && ini >= 0) { if (y - ini > 30) f.push([ini, y - ini]); ini = -1; } }   /* > 30: a haste da seta (22 pontos) não é barra */
    return f; };
  { const fx = G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos;
    const pls = E.agruparPlacas(fx).placas;
    assert.deepStrictEqual(pls.map((p) => [p.codigo, p.apto, p.titulo, p.lado, p.parte, p.partes, p.niveis.map((n) => [n.nivel, n.seta, n.codigos.join()])]), [
      ['A-03', 1, 'PALETE DA ESQUERDA', 'esquerda', 1, 1, [[3, 'cima', 'A-03-03-01'], [2, 'cima', 'A-03-02-01'], [1, 'baixo', 'A-03-01-01']]],
      ['A-03', 2, 'PALETE DA DIREITA', 'direita', 1, 1, [[3, 'cima', 'A-03-03-02'], [2, 'cima', 'A-03-02-02'], [1, 'baixo', 'A-03-01-02']]]], '3 níveis × 2 paletes: uma placa por lado, de cima pra baixo, um código por nível');
    const lidos = [];
    for (const pl of pls) {
      const ctx = canvasFalso(800, 1200), visto = espiar(ctx);
      E.desenharPlaca(ctx, pl);
      const d = decodificarGFA(E.zplDoCanvas(ctx, 'placa'));
      assert.deepStrictEqual([d.W, d.H], [800, 1200]);
      const li = await ler(d.bits, d.W, d.H);
      assert.deepStrictEqual(li, pl.niveis.map((n) => 'LOC-' + n.codigos[0]).sort(), pl.titulo + ': a placa lê os 3 códigos do lado DELA (e nenhum do outro)');
      lidos.push(...li);
      /* a faixa do lado: o nome encostado no lado oposto ao da seta; a seta aponta pro palete (→ na da esquerda, ← na da direita) */
      const nome = visto.textos.find((t) => /^PALETE DA /.test(t[0])), seta = visto.tracos.find((t) => t.length === 3 && t.every((q) => q[1] > 170 && q[1] < 262));
      assert.ok(nome && seta, 'a faixa do lado, com o nome e a seta');
      const ponta = seta[0][0], base = seta[1][0];
      if (pl.lado === 'esquerda') assert.ok(nome[0] === 'PALETE DA ESQUERDA' && nome[2] === 'left' && nome[1] < 40 && ponta > base && ponta > 700, 'esquerda: nome à esquerda, seta → na ponta direita: ' + JSON.stringify([nome, seta]));
      else assert.ok(nome[0] === 'PALETE DA DIREITA' && nome[2] === 'right' && nome[1] > 760 && ponta < base && ponta < 100, 'direita: nome à direita, seta ← na ponta esquerda: ' + JSON.stringify([nome, seta]));
      assert.ok(visto.textos.some((t) => t[0] === 'PRÉDIO A-03') && visto.textos.some((t) => t[0] === 'PORTA-PALETE · RUA A') && ['N3', 'N2', 'N1'].every((n) => visto.textos.some((t) => t[0] === n)), JSON.stringify(visto.textos));
      /* o que evita bipar o vizinho é o ESPAÇO EM BRANCO: a barra tem no máximo 10 mm (80 pontos) e, com 3 códigos (o
         máximo), sobram mais de 2,5 cm entre uma e outra */
      const fb = faixasDeBarras(d.bits, d.W, d.H);
      assert.deepStrictEqual(fb, [[411, 80], [717, 80], [1023, 80]], 'abaixo da faixa do lado, cada código no meio da linha dele (branco em cima e embaixo)');
      for (let i = 1; i < fb.length; i++) assert.ok(fb[i][0] - (fb[i - 1][0] + fb[i - 1][1]) >= 200, '3 códigos: pelo menos 25 mm entre um e o outro: ' + JSON.stringify(fb));
    }
    assert.deepStrictEqual(lidos.sort(), fx.map((e) => 'LOC-' + e.codigo).sort(), 'as duas placas juntas têm os 6 endereços'); }

  /* ═══ G ═══ */
  { const formato = (g) => g.map((p) => [p.codigo + '/' + p.apto, p.titulo, p.lado, p.parte + '/' + p.partes, p.niveis.map((n) => n.nivel).join('')]);
    const fx = G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 3, predioAte: 4, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos;
    const g = E.agruparPlacas(fx);
    assert.deepStrictEqual(formato(g.placas), [['A-03/1', 'PALETE DA ESQUERDA', 'esquerda', '1/1', '21'], ['A-03/2', 'PALETE DA DIREITA', 'direita', '1/1', '21'], ['A-04/1', 'PALETE DA ESQUERDA', 'esquerda', '1/1', '21'], ['A-04/2', 'PALETE DA DIREITA', 'direita', '1/1', '21']], 'prédio por prédio: esquerda, direita');
    assert.deepStrictEqual(g.placas[1].niveis.map((n) => [n.nivel, n.seta, n.codigos]), [[2, 'cima', ['A-03-02-02']], [1, 'baixo', ['A-03-01-02']]]);
    /* no máximo 3 códigos por placa (o dono: "faz máximo placa com 3 cód de barras. não 4"); passou disso, partes
       repartidas por igual, de cima pra baixo: 4 = 2 + 2 (não 3 + 1), 5 = 3 + 2, 6 = 3 + 3, 7 = 3 + 2 + 2 */
    const de = (o) => E.agruparPlacas(G.gerarFaixa(Object.assign({ tipo: 'palete', rua: 'B', predioDe: 4, nivelDe: 1 }, o)).enderecos).placas;
    const partes = (pl) => pl.map((x) => x.titulo.slice(-8).trim() + ' ' + x.parte + '/' + x.partes + ':' + x.niveis.map((n) => n.nivel).join(','));
    assert.deepStrictEqual(partes(de({ nivelAte: 3, aptos: 2 })), ['ESQUERDA 1/1:3,2,1', 'DIREITA 1/1:3,2,1']);
    assert.deepStrictEqual(partes(de({ nivelAte: 4, aptos: 2 })), ['ESQUERDA 1/2:4,3', 'ESQUERDA 2/2:2,1', 'DIREITA 1/2:4,3', 'DIREITA 2/2:2,1'], 'o D-06 do dono: 2 placas por lado, 2 códigos cada');
    assert.deepStrictEqual(partes(de({ nivelAte: 5, aptos: 2 })).slice(0, 2), ['ESQUERDA 1/2:5,4,3', 'ESQUERDA 2/2:2,1']);
    assert.deepStrictEqual(partes(de({ nivelAte: 6, aptos: 2 })).slice(2), ['DIREITA 1/2:6,5,4', 'DIREITA 2/2:3,2,1']);
    assert.deepStrictEqual(formato(de({ nivelAte: 7, aptos: 2 })), [['B-04/1', 'PALETE DA ESQUERDA', 'esquerda', '1/3', '765'], ['B-04/1', 'PALETE DA ESQUERDA', 'esquerda', '2/3', '43'], ['B-04/1', 'PALETE DA ESQUERDA', 'esquerda', '3/3', '21'],
      ['B-04/2', 'PALETE DA DIREITA', 'direita', '1/3', '765'], ['B-04/2', 'PALETE DA DIREITA', 'direita', '2/3', '43'], ['B-04/2', 'PALETE DA DIREITA', 'direita', '3/3', '21']]);
    assert.deepStrictEqual(de({ nivelAte: 13, aptos: 1 }).map((x) => x.parte + '/' + x.partes + ':' + x.niveis.map((n) => n.nivel).join(',')), ['1/5:13,12,11', '2/5:10,9,8', '3/5:7,6,5', '4/5:4,3', '5/5:2,1'], '13 níveis: 3 + 3 + 3 + 2 + 2');
    /* um palete só por nível: não dá pra dizer "esquerda" — diz o apartamento; a seta → continua (a placa vai no poste da esquerda) */
    assert.deepStrictEqual(formato(de({ nivelAte: 5, aptos: 1 })), [['B-04/1', 'APARTAMENTO 01', 'esquerda', '1/2', '543'], ['B-04/1', 'APARTAMENTO 01', 'esquerda', '2/2', '21']]);
    /* só o apartamento 02 chegou (faixa digitada pela metade): a placa não afirma um lado que os endereços não provam */
    assert.deepStrictEqual(formato(E.agruparPlacas(G.gerarFaixa({ tipo: 'palete', rua: 'B', predioDe: 4, nivelDe: 1, nivelAte: 2, aptos: 2 }).enderecos.filter((e) => e.apto === 2)).placas), [['B-04/2', 'APARTAMENTO 02', null, '1/1', '21']]);
    /* 3 paletes por nível: apartamento por apartamento; só o 01 tem lado certo */
    assert.deepStrictEqual(formato(de({ nivelAte: 2, aptos: 3 })).map((x) => x.slice(0, 3)), [['B-04/1', 'APARTAMENTO 01', 'esquerda'], ['B-04/2', 'APARTAMENTO 02', null], ['B-04/3', 'APARTAMENTO 03', null]]);
    { const pl = de({ nivelAte: 2, aptos: 3 })[1], ctx = canvasFalso(800, 1200), visto = espiar(ctx); E.desenharPlaca(ctx, pl);
      assert.ok(visto.textos.some((t) => t[0] === 'APARTAMENTO 02' && t[2] === 'left') && !visto.tracos.some((t) => t.every((q) => q[1] > 170 && q[1] < 262)), 'sem lado: a faixa diz o apartamento e não tem seta'); }
    /* a placa de 2 códigos (o prédio de 4 níveis): mais espaço ainda */
    { const pl = de({ nivelAte: 4, aptos: 2 })[0], ctx = canvasFalso(800, 1200); E.desenharPlaca(ctx, pl);
      const d = decodificarGFA(E.zplDoCanvas(ctx, 'placa')), fb = faixasDeBarras(d.bits, d.W, d.H);
      assert.deepStrictEqual([fb, await ler(d.bits, d.W, d.H)], [[[487, 80], [946, 80]], ['LOC-B-04-03-01', 'LOC-B-04-04-01']]); }
    /* estante de 6 prateleiras com 5 divisórias = 30 endereços: por divisória, 2 partes de 3 níveis cada, sem lado nem seta */
    const est = G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 5, nivelDe: 1, nivelAte: 6, aptos: 5 }).enderecos;
    const ge = E.agruparPlacas(est).placas;
    assert.deepStrictEqual(formato(ge).map((x) => x.slice(1)), [1, 2, 3, 4, 5].flatMap((n) => [['APARTAMENTO 0' + n, null, '1/2', '654'], ['APARTAMENTO 0' + n, null, '2/2', '321']]), 'as divisórias');
    assert.deepStrictEqual(ge[0].niveis.map((n) => [n.nivel, n.codigos]), [[6, ['E-05-06-01']], [5, ['E-05-05-01']], [4, ['E-05-04-01']]]);
    assert.deepStrictEqual(ge.flatMap((p) => p.niveis.flatMap((n) => n.codigos)).sort(), est.map((e) => e.codigo).sort(), 'nenhum endereço some nem repete');
    { const ctx = canvasFalso(800, 1200), visto = espiar(ctx); E.desenharPlaca(ctx, ge[7]); const d = decodificarGFA(E.zplDoCanvas(ctx, 'placa'));
      assert.deepStrictEqual(await ler(d.bits, d.W, d.H), ge[7].niveis.flatMap((n) => n.codigos).map((c) => 'LOC-' + c).sort(), 'a 2ª parte da 4ª divisória lê os seus 3');
      assert.ok(visto.textos.some((t) => t[0] === 'ESTANTE · RUA E · PARTE 2 DE 2') && visto.textos.some((t) => t[0] === 'APARTAMENTO 04'), JSON.stringify(visto.textos.slice(0, 4))); }
    /* estante só por prateleira (sem divisória): 6 prateleiras = 2 placas de 3, sem faixa de lado */
    const so = E.agruparPlacas(G.gerarFaixa({ tipo: 'estante', rua: 'E', predioDe: 1, nivelDe: 1, nivelAte: 6, aptos: 1 }).enderecos).placas;
    assert.deepStrictEqual(so.map((x) => [x.niveis.length, x.parte, x.partes, x.titulo, x.lado]), [[3, 1, 2, '', null], [3, 2, 2, '', null]]);
    { const ctx = canvasFalso(800, 1200), visto = espiar(ctx); E.desenharPlaca(ctx, so[0]);
      const fb = faixasDeBarras(decodificarGFA(E.zplDoCanvas(ctx, 'placa')).bits, 800, 1200);
      assert.deepStrictEqual([fb.length, fb[0]], [3, [334, 80]], 'sem a faixa do lado, os códigos começam logo abaixo do cabeçalho: ' + JSON.stringify(fb));
      assert.ok(!visto.textos.some((t) => /APARTAMENTO|PALETE DA/.test(t[0])) && !visto.tracos.some((t) => t.every((q) => q[1] > 170 && q[1] < 262)), 'estante de um vão só: sem faixa'); }
    /* prédio com parte: o cabeçalho diz qual */
    { const pl = de({ nivelAte: 7, aptos: 2 })[1], ctx = canvasFalso(800, 1200), visto = espiar(ctx); E.desenharPlaca(ctx, pl);
      assert.ok(visto.textos.some((t) => t[0] === 'PORTA-PALETE · RUA B · PARTE 2 DE 3'), JSON.stringify(visto.textos.slice(0, 3))); }
    /* a planta de verdade: nenhuma placa passa de 3 códigos, e todo endereço aparece em exatamente uma */
    { const P = require('../lib/galpao-planta'); let placas = 0;
      for (const r of P.ruas()) for (const pr of r.impar.concat(r.par)) {
        const en = P.enderecosDosPredios([pr.codigo]).enderecos, g2 = E.agruparPlacas(en).placas; placas += g2.length;
        assert.ok(g2.every((x) => x.niveis.length <= 3 && x.niveis.every((n) => n.codigos.length === 1)), pr.codigo);
        assert.deepStrictEqual(g2.flatMap((x) => x.niveis.map((n) => n.codigos[0])).sort(), en.map((e) => e.codigo).sort(), pr.codigo);
      }
      assert.strictEqual(placas, 336, 'o galpão inteiro: 336 placas de coluna'); } }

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
  assert.ok(/require\('\.\/rotas-enderecos'\)\.criar\(\{ prefixo, json, readBody, validarSessao, marca, souAdmin: _souAdminGalpao \}\)/.test(ro) && ro.includes('if (await _rotasEnderecos(req, res, urlObj, method)) return true;'), 'as rotas de endereço não estão montadas');

  /* ═══ 30/11 — OS ATALHOS entre as telas da contagem (o dono: "precisam de um botão atalho pra ficar fácil de ir de uma
     pra outra, interligado"): a fileira nas três telas; ✅ Aprovar só pra admin, decidido pelo servidor ═══ */
  { const A = require('../lib/checkout/painel/atalhos-galpao');
    /* a BARRA (tela larga) e o BOTÃO do celular (<details>) levam as mesmas telas, na mesma ordem: hrefs olha a barra,
       hrefsCel a lista do botão */
    const barra = (h) => h.slice(h.indexOf('<nav class="atalhos"'), h.indexOf('</nav>'));
    const cel = (h) => h.slice(h.indexOf('<details class="atalhos-cel"'), h.indexOf('</details>'));
    const links = (h) => [...h.matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
    const hrefs = (h) => links(barra(h)), hrefsCel = (h) => links(cel(h));
    const atual = (h) => (/<span aria-current="page"[^>]*>([^<]+)<\/span>/.exec(barra(h)) || [])[1];
    let h = A.html('/girassol-backup-offline', 'localizacao', false);
    assert.deepStrictEqual([hrefs(h), atual(h)], [['/girassol-backup-offline/enderecos', '/girassol-backup-offline/painel'], '📍 Localização'], 'estoquista: Endereços e Checkout, a Localização destacada, sem Aprovar');
    h = A.html('/amb-checkout-offline', 'enderecos', true);
    assert.deepStrictEqual([hrefs(h), atual(h)], [['/amb-checkout-offline/localizacao', '/amb-checkout-offline/painel', '/amb-checkout-offline/galpao-aprovar'], '🏷️ Endereços'], 'admin: com o ✅ Aprovar');
    assert.deepStrictEqual(links(A.html('/x', 'enderecos', 'sim')).includes('/x/galpao-aprovar'), false, 'admin só com true de verdade (na barra e no botão)');
    assert.throws(() => A.html('javascript:x', 'enderecos', true), /prefixo inválido/);
    /* 01/12 — o dono: "coloca eles numa barrinha, tipo de menu": a barra leva o próprio estilo (faixa única, rola de lado no
       celular), a tela atual acesa e o ✅ Aprovar do admin na ponta direita */
    h = A.html('/g', 'enderecos', true);
    assert.ok(/^<style>[^<]*\.atalhos\[data-barra="galpao"\]\{display:flex[^<]*overflow-x:auto[^<]*\[aria-current="page"\]\{background:#f2b33d[^<]*>i\{flex:0 0 1px[^<]*<\/style><nav class="atalhos" data-barra="galpao" aria-label="Telas do galpão">/.test(h), 'a barra com o estilo dela: ' + h.slice(0, 120));
    /* "painel é o Checkout Offline… então não mude nome"; um depois do outro, com um tracinho entre eles */
    /* 01/12 (2) — "a ordem: Localização 1º, depois Endereços, depois Checkout Offline e por último o Aprovar" */
    assert.strictEqual(barra(h) + '</nav>', '<nav class="atalhos" data-barra="galpao" aria-label="Telas do galpão"><a href="/g/localizacao">📍 Localização</a><i aria-hidden="true"></i>' +
      '<span aria-current="page">🏷️ Endereços</span><i aria-hidden="true"></i><a href="/g/painel">🛒 Checkout Offline</a><i aria-hidden="true"></i><a href="/g/galpao-aprovar">✅ Aprovar contagem</a></nav>');
    /* … e "deixa esse menu meio que drop down ou um botão pra selecionar as opções": no celular, UM botão com o nome da tela
       atual que abre a lista das mesmas telas (a atual marcada, sem link); o estilo esconde a barra até 600 px e o botão
       acima disso */
    assert.strictEqual(h.slice(h.indexOf('<details')), '<details class="atalhos-cel" data-barra="galpao"><summary><span>🏷️ Endereços</span><small>opções</small><b aria-hidden="true">▾</b></summary>' +
      '<div><a href="/g/localizacao">📍 Localização</a><span aria-current="page">🏷️ Endereços</span><a href="/g/painel">🛒 Checkout Offline</a><a href="/g/galpao-aprovar">✅ Aprovar contagem</a></div></details>');
    assert.ok(h.endsWith('</details>') && !/<details[^>]* open/.test(h), 'o botão nasce fechado e é a última coisa do trecho');
    const css = /^<style>([^<]*)<\/style>/.exec(h)[1], celular = css.slice(css.indexOf('@media (max-width:600px){'));
    assert.ok(css.includes('.atalhos-cel[data-barra="galpao"]{display:none}@media (max-width:600px){.atalhos[data-barra="galpao"]{display:none}.atalhos-cel[data-barra="galpao"]{display:block;'), 'tela larga: só a barra; celular: só o botão');
    assert.ok(/\.atalhos-cel\[data-barra="galpao"\]>div\{position:absolute;[^}]*z-index:60/.test(celular) && /\.atalhos-cel\[data-barra="galpao"\]>div>\[aria-current="page"\]\{background:#f2b33d/.test(celular) &&
      /\.atalhos-cel\[data-barra="galpao"\]>div>a,[^{]*\{[^}]*min-height:46px/.test(celular), 'a lista por cima da tela, a atual acesa, toque de 46 px');
    for (const [adm, esperado] of [[false, ['/g/localizacao', '/g/painel']], [true, ['/g/localizacao', '/g/painel', '/g/galpao-aprovar']]]) {
      const x = A.html('/g', 'enderecos', adm);
      assert.deepStrictEqual([hrefs(x), hrefsCel(x)], [esperado, esperado], 'a barra e o botão com as mesmas telas (admin=' + adm + ')');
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
      assert.deepStrictEqual([hrefs(ap), hrefsCel(ap), atual(ap)], [[P + '/localizacao', P + '/enderecos', P + '/painel'], [P + '/localizacao', P + '/enderecos', P + '/painel'], '✅ Aprovar contagem'], pasta + ': a aprovação leva pras outras');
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
