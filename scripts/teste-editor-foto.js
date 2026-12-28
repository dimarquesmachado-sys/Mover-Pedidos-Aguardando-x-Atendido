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
/* ═══ o ajuste: o enquadramento ═══ */
const { enquadra, cores, mudou, limpo } = c.editorFoto, j = (o) => JSON.parse(JSON.stringify(o)), q = (...a) => { const r = enquadra(...a); return [r.lx, r.ly, r.fw, r.fh].map(Math.round); };
assert.deepStrictEqual(j(q(1200, 1920, 1200, 1200, true)), [0, -360, 1200, 1920], T('preencher, sem ajuste')); assert.deepStrictEqual(j(q(600, 1200, 1200, 1200, false)), [300, 0, 600, 1200], T('inteira, sem ajuste'));
assert.deepStrictEqual(j(q(1000, 1000, 1200, 1200, true, { z: 1.5 })), [-300, -300, 1800, 1800], T('zoom em volta do meio')); assert.deepStrictEqual(j(q(1000, 1000, 1200, 1200, true, { z: 0.5 })), [300, 300, 600, 600], T('mais longe'));
assert.deepStrictEqual(j(q(1000, 1000, 1200, 1200, true, { z: 1.5, px: 3, py: -3 })), [0, -600, 1800, 1800], T('arrastou demais: para na beirada, sem vão')); assert.deepStrictEqual(j(q(1000, 1000, 1200, 1200, true, { z: 0.5, px: 3, py: -3 })), [600, 0, 600, 600], T('menor que o quadro: não sai dele'));
{ const a = enquadra(1000, 1000, 1200, 1200, true, { z: 1.5, px: 3, py: 0.1 }), b = enquadra(1000, 1000, 600, 600, true, { z: 1.5, px: a.px, py: a.py }); assert.ok(Math.abs(a.px - 0.25) < 1e-9 && Math.abs(b.lx * 2 - a.lx) < 1e-6 && Math.abs(b.ly * 2 - a.ly) < 1e-6, T('a prévia pequena mostra o mesmo pedaço')); }
/* ═══ a cor ═══ */
const cor = (px, aj) => j([...cores({ data: new Uint8ClampedArray([...px, 200]), width: 1, height: 1 }, aj).data]);
assert.deepStrictEqual(cor([10, 128, 250], {}), [10, 128, 250, 200]); assert.ok(!mudou({ z: 1 }) && mudou({ luz: 1 }) && !mudou(undefined));
{ const l = cor([0, 128, 255], { luz: 25 }); assert.ok(l[0] === 0 && l[1] > 150 && l[2] === 255, T('luz clareia o meio sem estourar — ' + l)); const m = cor([0, 128, 255], { luz: -25 }); assert.ok(m[1] < 105 && m[2] === 255, T('luz pra menos'));
  const k = cor([60, 128, 200], { con: 40 }); assert.ok(k[0] < 45 && Math.abs(k[1] - 128) < 3 && k[2] > 215, T('contraste — ' + k)); const b = cor([40, 128, 220], { bra: 30 }); assert.ok(b[0] - 40 < 3 && b[2] > 245, T('brancos só no claro — ' + b));
  const t = cor([128, 128, 128], { tem: 40 }); assert.ok(t[0] > 135 && t[1] === 128 && t[2] < 121 && t[3] === 200, T('mais quente — ' + t)); }
assert.deepStrictEqual(j(limpo({ z: 99, px: 'x', luz: -900 })), { z: 4, px: 0, py: 0, luz: -50, con: 0, bra: 0, tem: 0 }, T('registro estragado não quebra a foto'));
console.log('[EDITOR-FOTO] ok — apaga em fundo liso, degradê, painel furado e madeira, e não mexe fora do quadro');
