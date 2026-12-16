'use strict';
/* 15/12 — COMO MONTAR O PALETE COM AS CAIXAS MASTER (passo 6a do WMS — lib/galpao-palete). O dono: "como o funcionário vai colocar
   a caixa no pallet, entende? Se ele vai colocar de lado, se vão ser tipo cada andar com 5 caixas, com meia dúzia, e quantos
   andares ele vai conseguir colocar"; "como organizar as caixas, do modo mais otimizado possível num palete". Pela peça de
   produção: a melhor camada (misturando o sentido da caixa), em pé e deitada, quantas camadas num nível; e o desenho nunca põe
   caixa fora do palete nem uma em cima da outra. */
const assert = require('assert');
const PL = require('../lib/galpao-palete');

/* o palete montado: o PBR com as caixas — 103 de largura (o vão de 229 com 7,5 cm de folga de cada lado) × 125 de fundo (5 cm
   passando atrás) */
assert.deepStrictEqual(PL.MONTAGEM, { largura: 103, fundo: 125 });

/* A CAMADA: a caixa de 40 × 30 — num sentido só cabem 9 (3 × 3 de 30 × 40) ou 8 (2 × 4 de 40 × 30); misturando, 10 */
{ const c = PL.camada(103, 125, 40, 30);
  assert.strictEqual(c.caixas, 10, 'misturando os dois sentidos: 4 de 40 × 30 e 6 girada');
  assert.deepStrictEqual(c.blocos.map((b) => [b.cols, b.rows, b.w, b.d]).sort(), [[1, 4, 40, 30], [2, 3, 30, 40]].sort()); }
assert.strictEqual(PL.camada(103, 125, 50, 30).caixas, 8, '2 × 4 de 50 × 30 (girada: 3 × 2 = 6)');
/* o corte no FUNDO (fileiras de um jeito e, no que sobra do fundo, girada): 35 × 20 — pelo corte na largura, 15; pelo fundo, 17 */
{ const c = PL.camada(103, 125, 35, 20);
  assert.strictEqual(c.caixas, 17, '35 × 20: 17 pelo corte no fundo');
  assert.ok(c.blocos.some((b) => b.y0 > 0), 'o bloco girado começa no fundo'); }
assert.strictEqual(PL.camada(103, 125, 42, 26).caixas, 9, '42 × 26: 9 (o corte no fundo)');
assert.strictEqual(PL.camada(103, 125, 26, 42).caixas, 9, 'a mesma caixa medida no outro sentido: a mesma conta');
assert.strictEqual(PL.camada(103, 125, 110, 130).caixas, 0, 'maior que o palete nos dois sentidos: 0 (não cabe)');
assert.strictEqual(PL.camada(103, 125, 103, 125).caixas, 1, 'exatamente o palete: 1');

/* EM PÉ e DEITADA: a em pé sempre (a altura medida em cima); a deitada só quando cabe mais caixa por cm de altura */
{ const m = PL.montar({ l: 40, a: 30, p: 30 });
  assert.deepStrictEqual([m.em_pe.altura, m.em_pe.por_camada, m.deitada, m.area], [30, 10, null, { largura: 103, fundo: 125 }], '40 × 30 × 30: em pé é o melhor'); }
{ const m = PL.montar({ l: 35, a: 25, p: 45 });
  assert.deepStrictEqual([m.em_pe.por_camada, m.em_pe.altura, m.deitada.por_camada, m.deitada.altura], [6, 25, 13, 45], '35 × 25 × 45: em pé 6 por camada de 25 cm; deitada 13 por camada de 45 (cabe mais)'); }
{ const m = PL.montar({ l: 110, a: 30, p: 130 });
  assert.deepStrictEqual([m.em_pe.por_camada, m.deitada.por_camada, m.deitada.altura], [0, 3, 130], 'em pé não cabe; deitada, 3'); }
assert.deepStrictEqual([PL.montar({ l: 50, a: 30, p: 25 }).em_pe.por_camada, PL.montar({ l: 50, a: 30, p: 25 }, { largura: 100, fundo: 120 }).em_pe.por_camada], [10, 8],
  'a área de outro palete (a posição de vão diferente): a caixa de 50 × 25 põe 10 no montado de 103 × 125 e 8 no de 100 × 120');
for (const sem of [null, {}, { l: 40, a: 30 }, { l: 0, a: 30, p: 30 }, { l: '40', a: -1, p: 30 }, { l: 'x', a: 30, p: 30 }]) {
  assert.strictEqual(PL.montar(sem), null, 'sem a medida: sem montagem (nunca um número inventado): ' + JSON.stringify(sem));
}

/* QUANTAS CAMADAS num nível: a carga dele (lib/galpao-medidas › cargaPalete) ÷ a altura da camada, pra baixo */
{ const o = PL.montar({ l: 40, a: 30, p: 30 }).em_pe;
  assert.deepStrictEqual(PL.noNivel(o, 76.6), { camadas: 2, caixas: 20 }, 'carga de 76,6 cm: 2 camadas de 30 = 20 caixas');
  assert.deepStrictEqual(PL.noNivel(o, 90), { camadas: 3, caixas: 30 }, 'exatamente 3 camadas');
  assert.deepStrictEqual(PL.noNivel(o, 29.9), { camadas: 0, caixas: 0 }, 'não cabe nem uma camada');
  for (const c of [null, undefined, 0, -5, 'x']) assert.strictEqual(PL.noNivel(o, c), null, 'sem a carga: sem número — ' + c); }

/* O DESENHO: em qualquer caixa, nenhuma sai do palete e nenhuma fica em cima de outra; e a conta é a do desenho */
{ let semente = 7;
  const sorte = () => { semente = (semente * 48271) % 2147483647; return semente / 2147483647; };
  for (let t = 0; t < 400; t++) {
    const x = Math.round((5 + sorte() * 90) * 10) / 10, y = Math.round((5 + sorte() * 90) * 10) / 10;
    const c = PL.camada(103, 125, x, y), caixas = [];
    for (const b of c.blocos) for (let i = 0; i < b.cols; i++) for (let j = 0; j < b.rows; j++) caixas.push([b.x0 + i * b.w, b.y0 + j * b.d, b.w, b.d]);
    assert.strictEqual(caixas.length, c.caixas, 'a conta é a do desenho (' + x + ' × ' + y + ')');
    for (const [cx, cy, w, d] of caixas) {
      assert.ok(cx >= -1e-6 && cy >= -1e-6 && cx + w <= 103 + 1e-6 && cy + d <= 125 + 1e-6, 'dentro do palete: ' + [x, y, cx, cy, w, d].join(' '));
      assert.ok((w === x && d === y) || (w === y && d === x), 'a caixa é a mesma, num sentido ou no outro');
    }
    for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) {
      const [ax, ay, aw, ad] = caixas[i], [bx, by, bw, bd] = caixas[j];
      assert.ok(ax + aw <= bx + 1e-6 || bx + bw <= ax + 1e-6 || ay + ad <= by + 1e-6 || by + bd <= ay + 1e-6, 'nenhuma em cima de outra (' + x + ' × ' + y + ')');
    }
    /* a mesma caixa medida no outro sentido: a mesma conta */
    assert.strictEqual(PL.camada(103, 125, y, x).caixas, c.caixas, 'o sentido em que mediram não muda a conta (' + x + ' × ' + y + ')');
    /* e nunca menos que o simples (tudo num sentido só) */
    const simples = Math.max(Math.floor(103 / x) * Math.floor(125 / y), Math.floor(103 / y) * Math.floor(125 / x));
    assert.ok(c.caixas >= simples, 'pelo menos o simples (' + x + ' × ' + y + '): ' + c.caixas + ' ≥ ' + simples);
  } }

console.log('✅ teste-galpao-palete: OK');
