'use strict';
/* 17/12 — 📥 ONDE GUARDAR O QUE CHEGA (passo 6g1 do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pela peça de produção (lib/galpao-guardar-onde),
   cenário a cenário, como o aceite do Codex pede: a DIVISÃO casa/reserva/solta em caixas inteiras (o caso 80 + 100 com capacidade 300
   e com 150; a meta sem o alvo; sem a medida da casa; o produto sem casa), as TRAVAS (defeito, a casa de outro, o palete com outro
   produto, a bandeja com 2 outros, a caixa com código, o que não cabe, o peso, a zona — com o caso do A aéreo pela metade) e as NOTAS
   (o mesmo produto, perto da casa, a medida conhecida, o menor que cabe, o peso desce, o caminho), com o porquê de cada uma. */
const assert = require('assert');
const W = require('../lib/galpao-guardar-onde');
let _fim = false;
process.on('exit', (c) => { if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* ═══ 1. a divisão ═══ */
const casa = (extra) => Object.assign({ codigo: 'A-01-01-01', tem: 80, alvo: 100, minimo: 40, capacidade: 300 }, extra || {});
const div = (o) => W.dividir(Object.assign({ classe: 'A', chegam: 100, por_caixa: 100, casa: casa() }, o));
{ /* o caso do Codex: 80 soltas na casa, alvo 100, capacidade 300, chega 1 caixa de 100 → abre inteira e a casa fica com 180 */
  let r = div({});
  assert.deepStrictEqual([r.casa, r.reserva, r.solta, r.avisos], [{ codigo: 'A-01-01-01', pecas: 100, soltas: 0, caixas_abertas: 1 }, { caixas: 0, pecas: 0 }, { pecas: 0 }, []]);
  /* com capacidade 150, a caixa não cabe inteira: não abre — vai FECHADA pra reserva */
  r = div({ casa: casa({ capacidade: 150 }) });
  assert.deepStrictEqual([r.casa.caixas_abertas, r.casa.pecas, r.reserva], [0, 0, { caixas: 1, pecas: 100 }]);
  /* várias caixas: abre enquanto a casa está abaixo do alvo e a caixa cabe inteira (passa do alvo, nunca da capacidade) */
  r = div({ chegam: 500, casa: casa({ tem: 0, alvo: 250, capacidade: 400 }) });
  assert.deepStrictEqual([r.casa.caixas_abertas, r.reserva.caixas], [3, 2], '100, 200, 300: a 3ª passa do alvo (250) e cabe (400)');
  r = div({ chegam: 500, casa: casa({ tem: 0, alvo: 250, capacidade: 250 }) });
  assert.deepStrictEqual([r.casa.caixas_abertas, r.reserva.caixas], [2, 3], 'a 3ª não cabe inteira em 250');
  /* a casa já no alvo: nada abre */
  assert.deepStrictEqual(div({ casa: casa({ tem: 100 }) }).reserva.caixas, 1); }
{ /* as SOLTAS (o que não fecha em caixas): na casa até a capacidade, ANTES das caixas; o resto, em posição de solta */
  let r = W.dividir({ classe: 'A', chegam: 105, por_caixa: 10, casa: casa({ tem: 0, alvo: 20, capacidade: 30 }) });
  assert.deepStrictEqual([r.casa, r.reserva, r.solta], [{ codigo: 'A-01-01-01', pecas: 25, soltas: 5, caixas_abertas: 2 }, { caixas: 8, pecas: 80 }, { pecas: 0 }], '5 soltas + 2 caixas abertas (5 → 15 → 25)');
  /* as soltas ocupam a casa antes: a 2ª caixa já não cabe (5 + 10 + 10 > 20) */
  r = W.dividir({ classe: 'A', chegam: 25, por_caixa: 10, casa: casa({ tem: 0, alvo: 20, capacidade: 20 }) });
  assert.deepStrictEqual([r.casa.soltas, r.casa.caixas_abertas, r.reserva.caixas], [5, 1, 1]);
  r = W.dividir({ classe: 'B', chegam: 7, por_caixa: 10, casa: casa({ tem: 3, capacidade: 5 }) });
  assert.deepStrictEqual([r.casa.soltas, r.solta.pecas, r.reserva.caixas], [2, 5, 0], 'a casa cabe 2: as 5 que sobram vão pra posição de solta, nunca pra reserva');
  /* o produto sem caixa master: tudo é solta */
  r = W.dividir({ classe: 'A', chegam: 12, por_caixa: null, casa: casa({ tem: 0, capacidade: 10 }) });
  assert.deepStrictEqual([r.casa.soltas, r.solta.pecas, r.reserva], [10, 2, { caixas: 0, pecas: 0 }]); }
{ /* a META sem o alvo: o mínimo + 1 caixa (o piso do alvo); sem os dois: nenhuma caixa abre, dito */
  let r = div({ chegam: 300, casa: casa({ tem: 0, alvo: null, minimo: 150, capacidade: 1000 }) });
  assert.deepStrictEqual([r.casa.caixas_abertas, r.reserva.caixas], [3, 0], 'meta 250: 100, 200, 300');
  r = div({ casa: casa({ tem: 0, alvo: null, minimo: null }) });
  assert.deepStrictEqual([r.casa.caixas_abertas, r.reserva.caixas, r.avisos], [0, 1, ['sem o alvo nem o mínimo da casa: as caixas vão fechadas pra reserva']]);
  /* sem a medida da casa: a caixa só abre se não passa da meta (dito quando não abriu); as soltas vão, ditas */
  r = div({ chegam: 30, por_caixa: 10, casa: casa({ tem: 0, alvo: 30, capacidade: null }) });
  assert.deepStrictEqual([r.casa.caixas_abertas, r.avisos], [3, []]);
  r = div({ casa: casa({ capacidade: null }) });
  assert.deepStrictEqual([r.casa.caixas_abertas, r.reserva.caixas, r.avisos], [0, 1, ['sem a medida da casa A-01-01-01: a caixa só abre lá se não passa do alvo (100)']]);
  r = W.dividir({ classe: 'A', chegam: 5, por_caixa: 10, casa: casa({ capacidade: null }) });
  assert.deepStrictEqual([r.casa.soltas, r.avisos], [5, ['sem a medida da casa A-01-01-01: confira se as 5 peças soltas cabem']]); }
{ /* sem casa: o C (sem aviso) e o A/B que ainda não tem (dito); o que não é número vira 0 */
  let r = W.dividir({ classe: 'C', chegam: 25, por_caixa: 10, casa: casa() });
  assert.deepStrictEqual(r, { casa: null, reserva: { caixas: 2, pecas: 20 }, solta: { pecas: 5 }, avisos: [] }, 'o C não tem casa, mesmo que venha uma');
  r = W.dividir({ classe: 'A', chegam: 25, por_caixa: 10, casa: null });
  assert.deepStrictEqual([r.casa, r.reserva.caixas, r.avisos], [null, 2, ['produto que vende muito e ainda sem um lugar fixo de separação: guarde tudo embaixo (🟢 entre o joelho e o ombro, ou 🟡 no alcance da mão), onde a separação pega sem escada']]);
  assert.deepStrictEqual(W.dividir({ classe: 'A', chegam: 25, por_caixa: 10, casa: { codigo: '' } }).casa, null);
  /* (o Codex, #1376) o produto SEM CLASSE (menos de 14 dias de venda) vale como B: com casa, a casa recebe; sem casa, dito */
  for (const cl of [null, undefined, '—']) {
    assert.strictEqual(W.dividir({ classe: cl, chegam: 100, por_caixa: 100, casa: casa() }).casa.caixas_abertas, 1, String(cl));
    assert.deepStrictEqual(W.dividir({ classe: cl, chegam: 25, por_caixa: 10, casa: null }).avisos, ['produto que vende e ainda sem um lugar fixo de separação: guarde tudo embaixo (🟢 entre o joelho e o ombro, ou 🟡 no alcance da mão), onde a separação pega sem escada']);
  }
  /* (o Codex, #1380) a casa com OUTRO produto contado: no palete (ou na bandeja com 2 outros) nada vai pra lá; na bandeja com 1 outro, a
     capacidade vira "não se sabe" (as soltas vão, ditas; a caixa só abre se não passa da meta) */
  r = W.dividir({ classe: 'A', chegam: 105, por_caixa: 10, casa: casa({ tem: 0, outros: ['BROCA'], tipo: 'palete' }) });
  assert.deepStrictEqual([r.casa.pecas, r.reserva.caixas, r.solta.pecas, r.avisos], [0, 10, 5, ['na casa A-01-01-01 tem outro produto contado (BROCA): nada vai pra lá — confira a casa']]);
  r = W.dividir({ classe: 'A', chegam: 105, por_caixa: 10, casa: casa({ tem: 0, outros: ['X', 'Y'], tipo: 'estante' }) });
  assert.deepStrictEqual([r.casa.pecas, r.avisos[0]], [0, 'na casa A-01-01-01 tem outro produto contado (X, Y): nada vai pra lá — confira a casa']);
  r = W.dividir({ classe: 'A', chegam: 105, por_caixa: 10, casa: casa({ tem: 0, alvo: 30, capacidade: 1000, outros: ['X'], tipo: 'estante' }) });
  assert.deepStrictEqual([r.casa.soltas, r.casa.caixas_abertas, r.avisos], [5, 2, ['a casa A-01-01-01 divide a bandeja com X: o lugar que sobra não se sabe']],
    'com outro junto, a caixa só abre até a meta: 5 → 15 → 25 (a 3ª passaria da meta 30, mesmo cabendo nos 1000)');
  /* (o Codex, #1380) a capacidade conhecida continua TETO com o outro junto: a casa que já está cheia não recebe */
  r = W.dividir({ classe: 'A', chegam: 3, por_caixa: null, casa: casa({ tem: 16, alvo: 30, capacidade: 16, outros: ['X'], tipo: 'estante' }) });
  assert.deepStrictEqual([r.casa.pecas, r.solta.pecas], [0, 3]);
  r = W.dividir({ classe: 'A', chegam: 25, por_caixa: 10, casa: casa({ tem: 0, alvo: 100, capacidade: 12, outros: ['X'], tipo: 'estante' }) });
  assert.deepStrictEqual([r.casa.soltas, r.casa.caixas_abertas, r.reserva.caixas], [5, 0, 2], 'a caixa de 10 não cabe nos 12 (5 + 10 > 12), mesmo abaixo da meta');
  /* a casa com o produto em caixa master FECHADA: nada vai pra lá (a peça solta apagaria a marca das caixas), dito */
  r = W.dividir({ classe: 'A', chegam: 105, por_caixa: 10, casa: casa({ tem: 20, master: true }) });
  assert.deepStrictEqual([r.casa.pecas, r.reserva.caixas, r.solta.pecas, r.avisos], [0, 10, 5, ['na casa A-01-01-01 o produto está em 📦 caixa master fechada: nada vai pra lá até as caixas dela serem abertas (peça solta ali apagaria a marca das caixas)']]);
  assert.deepStrictEqual(W.dividir(), { casa: null, reserva: { caixas: 0, pecas: 0 }, solta: { pecas: 0 }, avisos: ['produto que vende e ainda sem um lugar fixo de separação: guarde tudo embaixo (🟢 entre o joelho e o ombro, ou 🟡 no alcance da mão), onde a separação pega sem escada'] });
  assert.deepStrictEqual(W.dividir({ classe: 'A', chegam: 2.5, por_caixa: 10, casa: casa() }).casa.pecas, 0, 'quantidade quebrada: 0');
  assert.deepStrictEqual(W.dividir({ classe: 'A', chegam: 20, por_caixa: 0, casa: casa({ tem: 0, capacidade: 50 }) }).casa.soltas, 20, 'por caixa 0: sem caixa — tudo solto'); }

/* ═══ 2 e 3. os lugares: as travas e as notas ═══ */
const pos = (codigo, zona, extra) => [codigo, Object.assign({ rua: codigo[0], nivel: Number(codigo.slice(5, 7)), tipo: 'palete', zona, andar: Number(codigo.slice(2, 4)) }, extra || {})];
const POS = Object.fromEntries([
  pos('A-01-01-01', 'ouro'), pos('A-02-01-01', 'ouro'), pos('A-03-01-01', 'ouro'), pos('A-01-02-01', 'empilhadeira'), pos('A-02-02-01', 'empilhadeira'),
  pos('B-01-01-01', 'ouro'), pos('B-01-02-01', 'empilhadeira'), pos('B-05-03-01', 'empilhadeira'), pos('C-01-05-01', 'escada', { tipo: 'estante' }), pos('C-01-02-01', 'mao', { tipo: 'estante' }),
  pos('J-13-01-01', null, { defeito: true }),
]);
const EU = { empresa: 'girassol', sku: 'DISCO' };
const lug = (o) => W.lugares(Object.assign({ parte: 'reserva', pecas: 20, por_caixa: 10, classe: 'A', tem_casa: true, casa: { codigo: 'A-01-01-01', rua: 'A', andar: 1 }, posicoes: POS, ocupacao: {}, casasDeOutros: [], eu: EU, livre: () => 100 }, o));
const cods = (r) => r.sugestoes.map((s) => s.codigo);
{ /* a reserva vai pro alto; perto da casa primeiro (a mesma rua, o andar mais perto); 3 sugestões */
  let r = lug({});
  assert.deepStrictEqual(cods(r), ['A-01-02-01', 'A-02-02-01', 'C-01-05-01'], 'fora da rua da casa: o caminho — a 🟠 escada (menos esforço) antes da 🔴 empilhadeira');
  assert.deepStrictEqual(r.sugestoes[0], { codigo: 'A-01-02-01', zona: 'empilhadeira', rua: 'A', nivel: 2, porque: '🔴 perto da casa (A-01-01-01) · cabe mais 100', cabe_mais: 100, cobre: true });
  assert.strictEqual(r.sugestoes[2].porque, '🟠 no alto (reserva) · cabe mais 100');
  assert.deepStrictEqual(cods(lug({ quantas: 5 })), ['A-01-02-01', 'A-02-02-01', 'C-01-05-01', 'B-01-02-01', 'B-05-03-01'], 'fora da rua da casa: o caminho (a zona, o andar, o código)');
  /* a SOLTA vai embaixo (🟢/🟡), nunca pro alto */
  r = lug({ parte: 'solta', pecas: 5, casa: null });
  assert.deepStrictEqual(cods(r), ['A-01-01-01', 'B-01-01-01', 'A-02-01-01'], 'só 🟢/🟡 (pelo caminho)');
  assert.ok(!cods(lug({ parte: 'solta', pecas: 5, quantas: 10 })).includes('A-01-01-01'), 'a solta que não coube na casa não volta pra ela');
  assert.strictEqual(r.sugestoes[0].porque, '🟢 embaixo, onde a separação pega · cabe mais 100'); }
{ /* as TRAVAS */
  /* a área de defeito, a casa de outro (mesmo vazia), o palete com outro produto, a caixa com código dele pra peça solta */
  const ocup = { 'A-02-01-01': [{ empresa: 'good', sku: 'BROCA', qtd: 3 }], 'B-01-01-01': [{ empresa: 'girassol', sku: 'DISCO', qtd: 10, lpn: true }] };
  let r = lug({ parte: 'solta', pecas: 5, ocupacao: ocup, casasDeOutros: ['A-01-01-01'], quantas: 10, casa: null });
  assert.deepStrictEqual(cods(r), ['A-03-01-01', 'C-01-02-01'], 'fora a casa de outro, o palete com o da GOOD, a caixa com código dele e o defeito');
  /* a posição marcada área de defeito, mesmo com zona: nunca */
  assert.ok(!cods(lug({ parte: 'solta', pecas: 1, quantas: 20, posicoes: Object.assign({}, POS, { 'J-13-01-02': { rua: 'J', nivel: 1, tipo: 'palete', zona: 'ouro', andar: 1, defeito: true } }) })).includes('J-13-01-02'));
  /* (o Codex, #1380) `evitar`: a posição já sugerida pra outra parte do mesmo produto fica fora */
  assert.ok(!cods(lug({ parte: 'solta', pecas: 2, quantas: 10, casa: null, evitar: ['A-01-01-01', 'B-01-01-01'] })).some((c) => c === 'A-01-01-01' || c === 'B-01-01-01'));
  /* o mesmo SKU da outra empresa é OUTRO produto */
  r = lug({ parte: 'reserva', ocupacao: { 'A-01-02-01': [{ empresa: 'good', sku: 'DISCO', qtd: 10, master: true, por_caixa: 10 }] } });
  assert.ok(!cods(r).includes('A-01-02-01'));
  /* (o Codex, #1376) a posição com as caixas com código dele: nem pra reserva — a entrada recusa ali */
  r = lug({ quantas: 10, ocupacao: { 'A-01-02-01': [{ empresa: 'girassol', sku: 'DISCO', qtd: 20, master: true, por_caixa: 10, lpn: true }] } });
  assert.ok(!cods(r).includes('A-01-02-01'), 'a das caixas com código: nunca');
  /* a OUTRA FORMA do mesmo produto: a caixa fechada onde ele está solto, a de outro tamanho, a solta onde ele está em caixa master */
  r = lug({ quantas: 10, ocupacao: { 'A-01-02-01': [{ empresa: 'girassol', sku: 'DISCO', qtd: 7 }], 'A-02-02-01': [{ empresa: 'girassol', sku: 'DISCO', qtd: 24, master: true, por_caixa: 12 }],
    'B-01-02-01': [{ empresa: 'girassol', sku: 'DISCO', qtd: 30, master: true }] } });
  assert.deepStrictEqual([cods(r).includes('A-01-02-01'), cods(r).includes('A-02-02-01'), cods(r)[0]], [false, false, 'B-01-02-01'], 'a master sem o tamanho dito vale (e completa)');
  /* (o Codex, #1376) a caixa de OUTRA MEDIDA (mesmas peças): a posição guarda uma medida só — fora; até 2 cm por lado é a mesma */
  const cx = (medida) => ({ 'A-01-02-01': [{ empresa: 'girassol', sku: 'DISCO', qtd: 20, master: true, por_caixa: 10, medida }] });
  assert.ok(!cods(lug({ quantas: 10, medida_caixa: { l: 60, a: 40, p: 40 }, ocupacao: cx({ l: 40, a: 30, p: 20 }) })).includes('A-01-02-01'), 'outra medida: nunca');
  assert.strictEqual(cods(lug({ medida_caixa: { l: 40, a: 30, p: 20 }, ocupacao: cx({ l: 21, a: 41.5, p: 30 }) }))[0], 'A-01-02-01', 'a mesma (em qualquer ordem, até 2 cm): completa');
  assert.strictEqual(cods(lug({ medida_caixa: null, ocupacao: cx({ l: 40, a: 30, p: 20 }) }))[0], 'A-01-02-01', 'a medida que não se sabe (de uma das duas) vale');
  assert.strictEqual(cods(lug({ medida_caixa: { l: 60, a: 40, p: 40 }, ocupacao: cx(undefined) }))[0], 'A-01-02-01');
  r = lug({ parte: 'solta', pecas: 2, quantas: 10, casa: null, ocupacao: { 'A-01-01-01': [{ empresa: 'girassol', sku: 'DISCO', qtd: 20, master: true, por_caixa: 10 }], 'A-02-01-01': [{ empresa: 'girassol', sku: 'DISCO', qtd: 3, master: false }] } });
  assert.deepStrictEqual([cods(r).includes('A-01-01-01'), cods(r)[0]], [false, 'A-02-01-01'], 'a solta completa a solta, nunca a master');
  /* a bandeja da estante divide com até 2 produtos (D6): com 1 outro vale; com 2, não */
  r = lug({ parte: 'solta', pecas: 1, quantas: 10, ocupacao: { 'C-01-02-01': [{ empresa: 'girassol', sku: 'X', qtd: 1 }] } });
  assert.ok(cods(r).includes('C-01-02-01'));
  r = lug({ parte: 'solta', pecas: 1, quantas: 10, ocupacao: { 'C-01-02-01': [{ empresa: 'girassol', sku: 'X', qtd: 1 }, { empresa: 'good', sku: 'Y', qtd: 1 }] } });
  assert.ok(!cods(r).includes('C-01-02-01'));
  /* NÃO CABE: onde se sabe que não cabe uma caixa inteira (a reserva) ou uma peça (a solta) — nem como alternativa */
  r = lug({ quantas: 10, livre: (c) => (c === 'A-01-02-01' ? 9 : c === 'A-02-02-01' ? 0 : 100) });
  assert.ok(!cods(r).includes('A-01-02-01') && !cods(r).includes('A-02-02-01'), '9 peças não é uma caixa de 10');
  r = lug({ parte: 'solta', pecas: 3, quantas: 10, casa: null, livre: (c) => (c === 'A-01-01-01' ? 1 : 0) });
  assert.deepStrictEqual(cods(r), ['A-01-01-01'], 'uma peça cabe: vale (o resto vai em outra)');
  assert.strictEqual(r.sugestoes[0].porque, '🟢 embaixo, onde a separação pega · cabem 1 de 3: o resto vai em outra');
  /* o PESO: a caixa de 25 kg ou mais não vai acima do nível 01 (a reserva no alto: nenhuma — vai no chão, dito) */
  r = lug({ kg_caixa: 25 });
  assert.deepStrictEqual([cods(r), r.sugestoes.every((s) => s.no_chao), r.avisos], [['A-02-01-01', 'A-03-01-01', 'B-01-01-01'], true, ['nenhuma posição no alto com lugar: a reserva vai no chão']]);
  assert.ok(!cods(lug({ kg_caixa: 25, quantas: 10 })).includes('A-01-01-01'), 'a casa dele não recebe a reserva, nem no chão');
  assert.strictEqual(r.sugestoes[0].porque, '🟢 perto da casa (A-01-01-01) · cabe mais 100');
  assert.strictEqual(cods(lug({ kg_caixa: 24.9 }))[0], 'A-01-02-01'); }
{ /* a ZONA vem antes de qualquer nota: o A/B SEM casa vai todo embaixo, mesmo com posição aérea dele pela metade (o caso do Codex) */
  const ocup = { 'B-05-03-01': [{ empresa: 'girassol', sku: 'DISCO', qtd: 40, master: true, por_caixa: 10 }] };
  let r = lug({ tem_casa: false, casa: null, ocupacao: ocup, quantas: 10 });
  assert.ok(!cods(r).includes('B-05-03-01') && r.sugestoes.every((s) => W.ZONAS_BAIXO.includes(s.zona)), 'nunca o alto: ' + cods(r));
  /* com casa, a reserva no alto: a aérea pela metade do mesmo produto COMPLETA primeiro (nota 1, sobre perto da casa) */
  r = lug({ ocupacao: ocup });
  assert.deepStrictEqual([cods(r)[0], r.sugestoes[0].porque], ['B-05-03-01', '🔴 completa a posição que já tem 40 desse produto · cabe mais 100']);
  /* (o Codex, #1376) o SEM CLASSE sem casa vale como B: embaixo, nunca no alto */
  for (const cl of [null, undefined, '—']) assert.ok(lug({ classe: cl, tem_casa: false, casa: null }).sugestoes.every((s) => W.ZONAS_BAIXO.includes(s.zona)), String(cl));
  /* o C: a reserva no alto (sem casa, mas não é A/B) */
  assert.ok(lug({ classe: 'C', tem_casa: false, casa: null }).sugestoes.every((s) => W.ZONAS_ALTO.includes(s.zona)));
  /* a solta do A com casa: embaixo, mesmo completando — a aérea dele não aparece */
  assert.ok(!cods(lug({ parte: 'solta', pecas: 5, ocupacao: ocup, quantas: 10 })).includes('B-05-03-01')); }
{ /* as NOTAS, uma contra a outra */
  /* 3. a medida conhecida antes da que não se sabe (dita); 4. o menor que cabe: a que cobre antes; entre as que cobrem, a de menos sobra */
  let r = lug({ casa: null, quantas: 5, livre: (c) => ({ 'A-01-02-01': null, 'A-02-02-01': 500, 'B-01-02-01': 30, 'B-05-03-01': 15, 'C-01-05-01': 20 })[c] });
  assert.deepStrictEqual(cods(r), ['C-01-05-01', 'B-01-02-01', 'A-02-02-01', 'B-05-03-01', 'A-01-02-01'], 'cobrem 20: 20, 30, 500; depois a que cobre parte (10); a sem medida por último');
  assert.deepStrictEqual([r.sugestoes[3].porque, r.sugestoes[3].cobre, r.sugestoes[4].porque, r.sugestoes[4].sem_medida], ['🔴 no alto (reserva) · cabem 10 de 20: o resto vai em outra', false, '🔴 no alto (reserva) · sem medida: confira se cabe', true], '(15 de lugar = 1 caixa de 10)');
  /* (o Codex, #1376) na reserva, o que cabe conta em CAIXAS INTEIRAS: 15 de lugar com caixas de 10 é 10 (nunca "15 de 20") */
  r = lug({ casa: null, quantas: 1, livre: (c) => (c === 'A-01-02-01' ? 15 : 0) });
  assert.deepStrictEqual([r.sugestoes[0].cabe_mais, r.sugestoes[0].porque], [10, '🔴 no alto (reserva) · cabem 10 de 20: o resto vai em outra']);
  r = lug({ casa: null, quantas: 1, livre: (c) => (c === 'A-01-02-01' ? 25 : 0), pecas: 20 });
  assert.deepStrictEqual([r.sugestoes[0].cabe_mais, r.sugestoes[0].cobre], [20, true], '25 de lugar = 2 caixas: cobre as 20');
  /* a solta: em peças inteiras */
  assert.strictEqual(lug({ parte: 'solta', pecas: 5, quantas: 1, casa: null, livre: (c) => (c === 'A-01-01-01' ? 3.7 : 0) }).sugestoes[0].cabe_mais, 3);
  /* entre as que cobrem parte: a que cobre mais primeiro */
  r = lug({ casa: null, pecas: 100, quantas: 2, livre: (c) => ({ 'A-01-02-01': 30, 'A-02-02-01': 60 })[c] || 0 });
  assert.deepStrictEqual(cods(r), ['A-02-02-01', 'A-01-02-01']);
  /* 5. o peso desce: a caixa a partir de 15 kg, entre as iguais, no nível mais baixo */
  const alto = Object.fromEntries([pos('A-01-04-01', 'empilhadeira'), pos('A-02-02-01', 'empilhadeira')]);
  assert.deepStrictEqual(cods(lug({ casa: null, posicoes: alto, kg_caixa: 15 })), ['A-02-02-01', 'A-01-04-01'], 'pesada: o nível 2 antes do 4');
  assert.deepStrictEqual(cods(lug({ casa: null, posicoes: alto, kg_caixa: 14 })), ['A-01-04-01', 'A-02-02-01'], 'leve: o caminho (o andar da rua)');
  /* sem medida em nenhuma: dito */
  r = lug({ livre: () => null });
  assert.deepStrictEqual(r.avisos, ['nenhuma das posições tem a medida: confira se cabe']);
  /* nenhuma: dito */
  assert.deepStrictEqual(lug({ livre: () => 0 }).avisos, ['nenhuma posição livre onde caiba uma caixa']);
  assert.deepStrictEqual(lug({ parte: 'solta', livre: () => 0 }).avisos, ['nenhuma posição 🟢/🟡 livre pra peça solta']);
  /* o `livre` que estoura vale como não sabido; sem nada: nada */
  assert.strictEqual(lug({ livre: () => { throw new Error('x'); } }).sugestoes[0].sem_medida, true);
  assert.deepStrictEqual(W.lugares(), { sugestoes: [], avisos: ['nenhuma posição 🟢/🟡 livre pra peça solta'] }); }

/* (17/12, 6g2b2) soEmbaixo: a parte que vai só embaixo — a solta sempre; a reserva do A/B (o sem classe vale B) sem casa; nunca a do C,
   nem a reserva de quem tem casa — a mesma regra da zona do `lugares` (ela usa esta) */
assert.deepStrictEqual([['solta', 'C', true], ['solta', 'A', true], ['reserva', 'A', false], ['reserva', 'B', false], ['reserva', null, false], ['reserva', '—', false],
  ['reserva', 'A', true], ['reserva', 'C', false], ['reserva', 'C', true]].map((a) => W.soEmbaixo(...a)), [true, true, true, true, true, true, false, false, false]);
/* (17/12, 6g3) encher: o plano de uma parte — as posições na ordem até cobrir; a reserva em caixas inteiras; a sem medida não entra (o que
   sobra sem lugar certo é `falta`); o que não é lista/posição não quebra */
{ const S = (codigo, cabe, zona) => ({ codigo, zona: zona || 'empilhadeira', cabe_mais: cabe });
  assert.deepStrictEqual(W.encher([S('A', 280), S('B', 300), S('C', 300)], 710, 10),
    { posicoes: [{ codigo: 'A', zona: 'empilhadeira', pecas: 280, caixas: 28 }, { codigo: 'B', zona: 'empilhadeira', pecas: 300, caixas: 30 }, { codigo: 'C', zona: 'empilhadeira', pecas: 130, caixas: 13 }], falta: 0 }, 'enche na ordem; a última leva o resto');
  assert.deepStrictEqual(W.encher([S('A', 100), S('B', null), S('C', 0), S('D', 50)], 200, 10), { posicoes: [{ codigo: 'A', zona: 'empilhadeira', pecas: 100, caixas: 10 }, { codigo: 'D', zona: 'empilhadeira', pecas: 50, caixas: 5 }], falta: 50 },
    'a sem medida e a sem lugar não entram; o que sobra é falta');
  assert.deepStrictEqual(W.encher([S('A', 25, 'ouro')], 30, 10), { posicoes: [{ codigo: 'A', zona: 'ouro', pecas: 20, caixas: 2 }], falta: 10 }, 'caixa inteira: 25 de lugar com caixas de 10 leva 2');
  assert.deepStrictEqual(W.encher([S('A', 7, 'ouro'), S('B', 9, 'mao')], 12, null), { posicoes: [{ codigo: 'A', zona: 'ouro', pecas: 7 }, { codigo: 'B', zona: 'mao', pecas: 5 }], falta: 0 }, 'as soltas: peça por peça');
  assert.deepStrictEqual(W.encher([S('A', 100)], 0, 10), { posicoes: [], falta: 0 });
  assert.deepStrictEqual([W.encher(null, 5), W.encher([null, { cabe_mais: 9 }, S('', 9)], 5)], [{ posicoes: [], falta: 5 }, { posicoes: [], falta: 5 }], 'o que não é posição não entra');
  assert.strictEqual(W.QUANTAS_PLANO >= 20, true); }
/* (17/12, 6g3) a caixa do A/B sem casa vai embaixo — o porquê diz isso (dizia "🟢 no alto (reserva)"); a do C, no alto */
{ const r = lug({ classe: 'B', tem_casa: false, casa: null });
  assert.ok(r.sugestoes.length > 0 && r.sugestoes.every((x) => W.ZONAS_BAIXO.includes(x.zona) && /^[🟢🟡] embaixo, onde a separação pega · /u.test(x.porque)), JSON.stringify(r.sugestoes));
  assert.ok(lug({ classe: 'C', tem_casa: false, casa: null }).sugestoes.every((x) => / no alto \(reserva\) · /.test(x.porque))); }
_fim = true;
console.log('ok — 📥 onde guardar: a divisão em caixas inteiras (o caso do Codex 80 + 100, a meta sem o alvo, sem a medida da casa, sem casa), as travas (defeito, a casa de outro, um produto por palete, 2 por bandeja, a caixa com código, o que não cabe, o peso, a zona antes de tudo) e as notas (o mesmo produto, perto da casa, a medida, o menor que cabe, o peso desce, o caminho)');
