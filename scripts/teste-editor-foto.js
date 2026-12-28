/* 28/12/2026 — o mini editor da tela Criar fotos (o dono: "a 1a foto não pode ter logo, escrito. tinha q ter um jeito de mini edição"). A função de produção
   (public/comum/editor-foto.js) apagando uma mancha em fundos conhecidos: tem que sobrar o fundo, e nada fora do quadro pode mudar. Marcador estável [EDITOR-FOTO]. */
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const c = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'comum', 'editor-foto.js'), 'utf8'), c);
const { apagar, quadro } = c.editorFoto, W = 900, H = 800, T = (t) => '[EDITOR-FOTO] ' + t;
const foto = (f) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.set([...f(x, y), 255], (y * W + x) * 4); return { data: d, width: W, height: H }; };
const fundos = { liso: () => [240, 240, 240], degrade: (x, y) => [40 + x / 8, 60 + y / 8, 90], painel: (x, y) => ((x % 60 - 30) ** 2 + (y % 60 - 30) ** 2 < 100 ? [10, 10, 10] : [45 + y / 60, 45 + y / 60, 48]), madeira: (x, y) => { const s = Math.sin(y / 9 + Math.sin(x / 70) * 2) * 18; return [150 + s, 100 + s, 60 + s]; } };
for (const [nome, f] of Object.entries(fundos)) for (const q of [{ x: 70, y: 580, w: 170, h: 170 }, { x: 740, y: 0, w: 160, h: 150 }, { x: 0, y: 700, w: 900, h: 100 }]) {
  const im = foto(f), certo = foto(f);
  for (let y = q.y + 4; y < Math.min(H, q.y + q.h - 4); y++) for (let x = q.x + 4; x < Math.min(W, q.x + q.w - 4); x++) im.data.set([255, 0, 200], (y * W + x) * 4);
  assert.strictEqual(apagar(im, q), true);
  let erro = 0, fora = 0; for (let i = 0; i < im.data.length; i++) { const x = (i >> 2) % W, y = Math.floor((i >> 2) / W), d = Math.abs(im.data[i] - certo.data[i]); if (x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h) erro += d; else fora += d; }
  erro /= q.w * q.h * 3; assert.ok(erro < 3 && fora === 0, T(nome + ' ' + JSON.stringify(q) + ': erro ' + erro.toFixed(2) + ', fora ' + fora));
}
/* quadro arrastado pra trás e passando da beirada; vazio e a foto quase toda: recusa sem mexer */
assert.strictEqual(JSON.stringify(quadro({ x: 100, y: 90, w: -200, h: -40 }, W, H)), JSON.stringify({ x: 0, y: 50, w: 100, h: 40 }), T('quadro'));
for (const q of [{ x: 10, y: 10, w: 0, h: 50 }, { x: 20, y: 20, w: W - 40, h: H - 40 }, { x: 0, y: 0, w: W, h: H }]) { const im = foto(fundos.painel), a = Buffer.from(im.data); assert.ok(apagar(im, q) === false && a.equals(Buffer.from(im.data)), T('recusa ' + JSON.stringify(q))); }
console.log('[EDITOR-FOTO] ok — apaga em fundo liso, degradê, painel furado e madeira, e não mexe fora do quadro');
