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

/* 15/12 — QUANTO CABE NUMA POSIÇÃO (passo 6b): a medida do nível (lib/galpao-medidas › vista, a de produção) + a caixa */
{ const M = require('../lib/galpao-medidas');
  const P2 = { tipo: 'palete', aptos: 2, vao: 229 }, P1 = { tipo: 'palete', aptos: 1 };
  const nivel = (aptos, livre, vao) => ({ nivel: 2, aptos, livre, carga: M.cargaPalete(vao == null ? 229 : vao, aptos, livre) });
  /* a rua A: vão de 229, 2 paletes, altura livre de 101 → carga 103,3 × 125 × 76,6; a caixa 40 × 30 × 30: 2 camadas de 10 */
  { const c = PL.capacidade(P2, nivel(2, 101), { l: 40, a: 30, p: 30 });
    assert.deepStrictEqual([c.caixas, c.camadas, c.por_camada, c.altura_camada, c.limitado_por, c.sentido, c.lugar], [20, 2, 10, 30, null, 'em_pe', { tipo: 'palete', largura: 103, fundo: 125, altura: 76.6, palete_entra: true }],
      'a carga do nível (a largura no máximo a do palete montado, 103), 2 camadas de 10: ' + JSON.stringify(c));
    assert.ok(!('deitada' in c) && !('peso_kg' in c), 'em pé é o melhor; sem peso, sem peso_kg');
    assert.deepStrictEqual(c.outro, { sentido: 'deitada', caixas: 20, camadas: 2, por_camada: 10 }, 'o outro jeito, à parte (deitada com os 30 pra cima empata: em pé fica)'); }
  /* a largura da carga maior que 103 (o palete de 1 lugar num vão largo) fica em 103: as caixas não passam mais de ~3 cm do PBR */
  assert.strictEqual(PL.capacidade(P1, nivel(1, 150, 130), { l: 40, a: 30, p: 30 }).lugar.largura, 103);
  /* o vão de 1 palete estreito (B-01/D-01): a largura de carga (110 − 15 = 95) menor que o PBR → o palete não entra */
  { const c = PL.capacidade(P1, nivel(1, 150, 110), { l: 40, a: 30, p: 30 });
    assert.deepStrictEqual([c.caixas, c.limitado_por, c.lugar.palete_entra], [0, 'largura', false], 'o palete não entra: 0, pela largura (nunca a conta da camada)');
    /* (Codex #1349) sem a medida da caixa, "não sei" — mesmo onde o palete não entra (o 0 é só da caixa medida) */
    for (const sem of [null, {}, { l: 40, a: 30 }]) assert.deepStrictEqual(PL.capacidade(P1, nivel(1, 150, 110), sem), { caixas: null, motivo: 'sem_caixa' }, JSON.stringify(sem)); }
  /* (D4, 16/12 — o dono: "os estoquistas fazem da forma pra caber mais") a deitada, quando cabe mais, É a conta; o em pé vai à parte */
  { const c = PL.capacidade(P2, nivel(2, 160), { l: 35, a: 25, p: 45 });   /* (altura 135,6: em pé 5 camadas × 6 = 30; deitada 3 × 13 = 39) */
    assert.deepStrictEqual([c.caixas, c.camadas, c.por_camada, c.altura_camada, c.sentido, c.outro], [39, 3, 13, 45, 'deitada', { sentido: 'em_pe', caixas: 30, camadas: 5, por_camada: 6 }], JSON.stringify(c));
    assert.strictEqual(PL.cabemDe(c), 39); }
  /* (Codex #1349) na carga de 76,6: em pé 3 × 6 = 18; deitada com os 45 cm pra cima, 1 × 13 = 13 (a que o `montar` escolheria,
     pela densidade); deitada com os 35 cm pra cima, 2 × 10 = 20 — essa é a que vem */
  { const c = PL.capacidade(P2, nivel(2, 101), { l: 35, a: 25, p: 45 });
    assert.deepStrictEqual([c.caixas, c.sentido, c.altura_camada, c.outro.caixas], [20, 'deitada', 35, 18], 'a deitada que cabe mais AQUI: ' + JSON.stringify(c)); }
  { const c = PL.capacidade(P2, nivel(2, 101), { l: 40, a: 30, p: 30 });
    assert.deepStrictEqual([c.caixas, c.sentido], [20, 'em_pe'], 'a deitada que não põe mais não vale (40 × 30 × 30: em pé 20; deitada, 20 ou 13 — no empate, em pé)'); }
  /* no empate, em pé (a caixa como a contagem mediu): 30 × 30 × 30 é igual de todo jeito */
  assert.strictEqual(PL.capacidade(P2, nivel(2, 101), { l: 30, a: 30, p: 30 }).sentido, 'em_pe');
  /* a camada mais alta que o lugar: 0, pela altura; a caixa maior que a área: 0, pela área */
  assert.deepStrictEqual(['caixas', 'limitado_por'].map((k) => PL.capacidade(P2, nivel(2, 101), { l: 80, a: 80, p: 80 })[k]), [0, 'altura']);
  /* (D4) a caixa mais alta que o lugar em pé, que deitada cabe: vale a deitada (o estoquista deita) */
  assert.deepStrictEqual(['caixas', 'sentido', 'limitado_por'].map((k) => PL.capacidade(P2, nivel(2, 101), { l: 40, a: 80, p: 30 })[k]), [6, 'deitada', null]);
  assert.deepStrictEqual(['caixas', 'limitado_por'].map((k) => PL.capacidade(P2, nivel(2, 101), { l: 110, a: 20, p: 130 })[k]), [0, 'area']);
  /* os limites: o empilhamento (D4) e o peso (6h) cortam, e dizem qual */
  { const c = PL.capacidade(P2, nivel(2, 101), { l: 30, a: 30, p: 30 }, { max_camadas: 1 });
    assert.deepStrictEqual([c.caixas, c.camadas, c.limitado_por], [12, 1, 'empilhamento'], '2 camadas de 12, cortadas em 1'); }
  { const c = PL.capacidade(P2, nivel(2, 101), { l: 40, a: 30, p: 30 }, { max_camadas: 1 });
    assert.deepStrictEqual([c.caixas, c.camadas, c.limitado_por, c.sentido], [12, 1, null, 'deitada'], '(D4) com 1 camada só, deitada com os 40 pra cima põe 12 (em pé, 10)'); }
  { const c = PL.capacidade(P2, nivel(2, 101), { l: 40, a: 30, p: 30 }, { peso_caixa_kg: 12.5, limite_kg: 200 });
    assert.deepStrictEqual([c.caixas, c.limitado_por, c.peso_kg], [16, 'peso', 200], '200 kg ÷ 12,5 = 16 caixas: ' + JSON.stringify(c)); }
  { const c = PL.capacidade(P2, nivel(2, 101), { l: 40, a: 30, p: 30 }, { peso_caixa_kg: 5, limite_kg: 800 });
    assert.deepStrictEqual([c.caixas, c.limitado_por, c.peso_kg], [20, null, 100], 'o peso que não chega no limite não corta; o peso das caixas vem'); }
  { const c = PL.capacidade(P2, nivel(2, 101), { l: 35, a: 25, p: 45 }, { peso_caixa_kg: 2 });
    assert.deepStrictEqual([c.caixas, c.sentido, c.peso_kg], [20, 'deitada', 40], 'o peso das caixas do jeito que vale (deitada, 20 × 2 kg)'); }
  for (const sem of [undefined, null]) {
    const c = PL.capacidade(P2, nivel(2, 101), { l: 40, a: 30, p: 30 }, { peso_caixa_kg: 5, limite_kg: sem });
    assert.deepStrictEqual([c.caixas, c.limitado_por, c.peso_kg], [20, null, 100], 'sem o limite (' + sem + '), o peso não corta (o limite é do dono — 6h)'); }
  assert.strictEqual(PL.capacidade(P2, nivel(2, 101), { l: 40, a: 30, p: 30 }, { peso_caixa_kg: 12.5, limite_kg: 210 }).caixas, 16, '210 ÷ 12,5 = 16,8: cabem 16 (a 17ª passaria do limite)');
  /* o NÍVEL DE CHAPA (o prédio de 2 paletes com o nível de 1 lugar): sem número — as caixas vão direto na chapa, o fundo dela não
     está medido; nunca a conta do palete */
  assert.deepStrictEqual(PL.capacidade(P2, nivel(1, 120), { l: 40, a: 30, p: 30 }), { caixas: null, motivo: 'chapa' });
  /* sem a medida do nível ou da caixa: null, com o motivo (nunca zero) */
  for (const [pr, nv, cx, mot] of [[P2, nivel(2, null), { l: 40, a: 30, p: 30 }, 'sem_medida'], [P2, { nivel: 2, aptos: 2, livre: 101, carga: M.cargaPalete(null, 2, 101) }, { l: 40, a: 30, p: 30 }, 'sem_medida'],
    [P2, nivel(2, 101), null, 'sem_caixa'], [P2, nivel(2, 101), { l: 40, a: 30 }, 'sem_caixa'], [null, nivel(2, 101), { l: 40, a: 30, p: 30 }, 'sem_medida'], [{ tipo: 'outro' }, nivel(2, 101), { l: 40, a: 30, p: 30 }, 'sem_medida']]) {
    assert.deepStrictEqual(PL.capacidade(pr, nv, cx), { caixas: null, motivo: mot }, mot + ': ' + JSON.stringify([pr, nv, cx]));
  }
  /* ESTANTE: a bandeja (a largura × a profundidade da estante) e a altura livre − 2 cm de respiro */
  const E = { tipo: 'estante', aptos: 1, prof: 45 };
  { const c = PL.capacidade(E, { nivel: 2, aptos: 1, livre: 35, largura: 90 }, { l: 40, a: 30, p: 30 });
    assert.deepStrictEqual([c.caixas, c.camadas, c.por_camada, c.lugar], [3, 1, 3, { tipo: 'estante', largura: 90, fundo: 45, altura: 33 }], JSON.stringify(c)); }
  /* (Codex #1349) as duas deitadas contadas na altura do lugar: a bandeja 90 × 45 com 27 de livre (25 úteis) e a caixa 20 × 20 × 25
     — em pé 7 (1 camada de 20), deitada com os 25 cm pra cima 8 (o `montar`, que escolhe por caixas por cm, não traria essa) */
  { const c = PL.capacidade(E, { nivel: 2, aptos: 1, livre: 27, largura: 90 }, { l: 20, a: 20, p: 25 });
    assert.deepStrictEqual([c.caixas, c.sentido, c.altura_camada, c.outro.caixas], [8, 'deitada', 25, 7], JSON.stringify(c)); }
  /* a outra deitada (a largura pra cima): a caixa 25 × 20 × 20 na mesma bandeja — em pé 7, deitada com os 25 cm pra cima 8 */
  { const c = PL.capacidade(E, { nivel: 2, aptos: 1, livre: 27, largura: 90 }, { l: 25, a: 20, p: 20 });
    assert.deepStrictEqual([c.caixas, c.sentido, c.altura_camada, c.outro.caixas], [8, 'deitada', 25, 7], JSON.stringify(c)); }
  assert.deepStrictEqual(['caixas', 'limitado_por'].map((k) => PL.capacidade(E, { nivel: 2, aptos: 1, livre: 31.9, largura: 90 }, { l: 40, a: 30, p: 30 })[k]), [0, 'altura'],
    'a bandeja com 31,9 de livre: 29,9 com o respiro — a caixa de 30 não entra');
  assert.strictEqual(PL.capacidade(E, { nivel: 2, aptos: 1, livre: 32, largura: 90 }, { l: 40, a: 30, p: 30 }).caixas, 3, '32 − 2 = 30: entra');
  for (const [e, nv] of [[{ tipo: 'estante', aptos: 1, prof: null }, { nivel: 2, aptos: 1, livre: 35, largura: 90 }], [E, { nivel: 2, aptos: 1, livre: null, largura: 90 }], [E, { nivel: 2, aptos: 1, livre: 35, largura: null }], [E, { nivel: 2, aptos: 1, livre: 0, largura: 90 }]]) {
    assert.deepStrictEqual(PL.capacidade(e, nv, { l: 40, a: 30, p: 30 }), { caixas: null, motivo: 'sem_medida' }, 'estante sem medida: ' + JSON.stringify([e, nv]));
  }
  /* pela vista de produção: um prédio da planta com as medidas preenchidas (a rua A da medição de 15/12 + uma folga) */
  { const P = require('../lib/galpao-planta');
    const a02 = P.ruas().find((r) => r.rua === 'A').par.find((p) => p.codigo === 'A-02');
    const v = M.vista(a02, { vao: 229, montante: 8, folga: 120 });
    const topo = v.niveis_med.find((n) => n.nivel === a02.niveis);
    const c = PL.capacidade(v, topo, { l: 40, a: 30, p: 30 });
    assert.deepStrictEqual([c.lugar.altura, c.camadas, c.caixas], [95.6, 3, 30], 'o último nível da A-02 com 120 de folga: carga 95,6 → 3 camadas de 10: ' + JSON.stringify(c)); }
}

console.log('✅ teste-galpao-palete: OK');
