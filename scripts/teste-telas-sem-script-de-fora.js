'use strict';
/* 26/12 — NENHUMA TELA RODA CÓDIGO DE SITE DE FORA. A impressão das etiquetas (QZ), a assinatura, a câmera e a planilha vinham de sites públicos: se um deles fosse
   invadido, o código rodava com o login de quem está na tela; se caísse, a etiqueta não imprimia. Agora são arquivos nossos (public/comum/terceiros), com a versão no nome.
   A. nenhuma tela do repositório carrega script de fora; o arquivo que cada uma pede existe; B. os quatro são o original (o resumo do pacote publicado) e funcionam. */
const assert = require('assert'), fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');
const raiz = path.join(__dirname, '..'), COMUM = path.join(raiz, 'public', 'comum');
/* (o gráfico do dashboard sai no PR #2045; quando ele entrar, tire a linha) */
const AINDA = { 'lib/checkout/painel/dashboard.html': /cdnjs\.cloudflare\.com\/ajax\/libs\/Chart\.js/ };
const deFora = [], pedidos = new Set();
(function andar(d) {
  for (const x of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git', 'scripts', 'test', 'docs', 'toolbox-extensao', 'comum'].includes(x.name)) continue;
    const f = path.join(d, x.name), rel = path.relative(raiz, f); if (x.isDirectory()) { andar(f); continue; } if (!/\.(html|js)$/.test(x.name)) continue;
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/<script\b[^>]*\bsrc=\\?["']((?:https?:)?\/\/[^"'\\]+)/gi)) if (!(AINDA[rel] && AINDA[rel].test(m[1]))) deFora.push(rel + ' → ' + m[1]);
    for (const m of s.matchAll(/<script\b[^>]*\bsrc=\\?["']\/comum\/([^"'?\\]+)/gi)) pedidos.add(m[1]);
  }
})(raiz);
assert.deepStrictEqual(deFora, [], 'tela carregando código de site de fora: ponha o arquivo em public/comum');
for (const p of pedidos) assert.ok(fs.existsSync(path.join(COMUM, p)), 'a tela pede /comum/' + p + ', que não existe');
const ORIGINAL = { 'terceiros/qz-tray-2.2.6.js': 'b0a0afde74511e5284195cc875bc862b1ea4233f6c6aecb3ad485430a56bf4a6', 'terceiros/sha256-0.11.0.js': 'fdf2bc79f22c43887286d92b68cfae11761d106b838d8cad0e16df37b5bc1d54', 'terceiros/html5-qrcode-2.3.8.js': '660b12437b1d747e3e68b8be0685c08cb728140110ad213f167b14b66f8b1d8e', 'terceiros/xlsx-0.18.5.js': 'c9506197caf809a075b6dee1da0d36fb19da7158ffe8a88e7b0c96c5d8623c99' };
for (const [f, h] of Object.entries(ORIGINAL)) { assert.ok(pedidos.has(f), f + ': nenhuma tela usa'); assert.strictEqual(crypto.createHash('sha256').update(fs.readFileSync(path.join(COMUM, f))).digest('hex'), h, f + ' não é o publicado'); }
/* 29/12: o leitor de foto (public/comum/leitor-de-foto) baixa os dele só quando há foto. São os publicados no npm (tesseract.js 7.0.0, tesseract.js-core 7.0.0 e @tesseract.js-data/por 1.0.0; pdfjs-dist 4.10.38, legacy/build, pro PDF escaneado), e nenhum endereço de fora */
const DO_LEITOR = { 'terceiros/tesseract-7.0.0.min.js': '000c27d9cd0def655f77b36c72a389c0ab13793aa31cb4d7aab56d09c0afbc7e', 'terceiros/tesseract-worker-7.0.0.min.js': '576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d', 'terceiros/tesseract-core-simd-lstm-7.0.0.wasm.js': 'c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38', 'terceiros/por-4.0.0.best/por.traineddata.gz': 'dacebc1386ddaaf8389f81094236cca0d690897cde693d48cbdaa881c86e2b4c',
  'terceiros/pdf-4.10.38.min.js': '44ec6f011027ee77791386b66c14876a5fc29e20bf0433c07c6726fff7212b72', 'terceiros/pdf-worker-4.10.38.min.js': 'bd88805178a26c729db8c0107a5b630cb900ec070f4d8c7529a3e45530afd41d' }, leitor = fs.readFileSync(path.join(COMUM, 'leitor-de-foto.js'), 'utf8');
for (const [f, h] of Object.entries(DO_LEITOR)) { assert.ok(leitor.includes(f.replace('terceiros/', '').replace('/por.traineddata.gz', '')), f + ': o leitor de foto não usa'); assert.strictEqual(crypto.createHash('sha256').update(fs.readFileSync(path.join(COMUM, f))).digest('hex'), h, f + ' não é o publicado'); }
assert.ok(!/https?:\/\//.test(leitor), 'o leitor de foto pede coisa de site de fora');
const janela = { console: { log() {}, info() {}, warn() {}, error() {} }, setTimeout, clearTimeout, navigator: { userAgent: '' }, location: { protocol: 'https:' }, document: { createElement: () => ({}) } }; janela.window = janela; janela.self = janela; vm.createContext(janela);
for (const f of Object.keys(ORIGINAL)) vm.runInContext(fs.readFileSync(path.join(COMUM, f), 'utf8'), janela, { filename: f });
assert.strictEqual(vm.runInContext("sha256('abc')", janela), crypto.createHash('sha256').update('abc').digest('hex'));
assert.deepStrictEqual(vm.runInContext("[typeof qz.websocket.connect, typeof qz.print, typeof qz.security.setSignaturePromise, qz.version, typeof Html5Qrcode, typeof XLSX.read].join()", janela), 'function,function,function,2.2.6,function,function');
console.log('ok — nenhuma tela roda código de site de fora: a impressão, a câmera e a planilha são arquivos nossos');
