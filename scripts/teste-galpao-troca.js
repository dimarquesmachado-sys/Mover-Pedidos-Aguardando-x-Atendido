'use strict';
/* 19/12 — 🔁 TROCA DE LUGAR: A CONTA (passo 8b3a do docs/NORTE-ESTOQUE-INTELIGENTE.md), pela peça de produção (lib/galpao-troca ›
   propor): desce o A/B sem casa pego no alto, sobe o C (ou o sem visita) de uma posição 🟢/🟡 que não é casa de ninguém; as duas
   posições só com aquele produto e todo livre; cada lado cabe no outro pela conta; o peso que não sobe (D3); o ganho em visitas por
   semana, as de mais ganho primeiro, até o limite (D8); e nada enquanto o inventário não terminou (D18). */
const assert = require('assert');
const T = require('../lib/galpao-troca');

const EU = 'girassol';
const CX = { l: 40, a: 30, p: 30 };
const solta = (sku, qtd, extra) => Object.assign({ empresa: EU, sku, qtd, master: false }, extra || {});
const master = (sku, caixas, pc, extra) => Object.assign({ empresa: EU, sku, qtd: caixas * pc, master: true, por_caixa: pc, medida: CX }, extra || {});
const lpn = (sku, pecas, extra) => Object.assign({ empresa: EU, sku, qtd: pecas.reduce((s, n) => s + n, 0), master: true, lpn: true, caixas_medidas: pecas.map(() => CX), pecas_caixas: pecas }, extra || {});
const P = (zona, nivel, andar) => ({ zona, nivel, andar: andar == null ? 1 : andar, rua: 'A' });
const tudoLivre = (itens) => {   /* (nenhuma lista aberta: tudo o que está contado está livre) */
  const l = {};
  for (const c of Object.keys(itens)) for (const it of itens[c]) if (it.empresa === EU) (l[it.sku] || (l[it.sku] = [])).push({ endereco: c, livre: it.qtd });
  return l;
};
/* a conta do quanto cabe: { 'POSIÇÃO|SKU': quantas unidades cabem } (sem a entrada: null, sem medida); `tem` vem do item */
const capDe = (tab) => (c, it) => {
  const k = c + '|' + it.sku;
  if (!(k in tab)) return null;
  return { caixas: tab[k], tem: T.caixasDe(it) || (it.master !== true && !it.lpn ? it.qtd : null) };
};
const base = (extra) => {
  const posicoes = {
    'B-05-03-01': P('empilhadeira', 3, 5), 'B-05-04-01': P('empilhadeira', 4, 5), 'C-02-05-01': P('escada', 5, 2),
    'A-02-01-01': P('ouro', 1, 1), 'A-02-01-02': P('mao', 1, 6), 'A-03-01-01': P('ouro', 1, 2),
  };
  const itens = {
    'B-05-03-01': [solta('LUM', 6)],                 /* a LUM (A, sem casa): 6 soltas lá em cima */
    'A-02-01-01': [master('FITA', 2, 10)],           /* a FITA (C): 2 caixas embaixo, na 🟢 */
  };
  const o = Object.assign({ empresa: EU, posicoes, itens, casas: [], sem_casa: [{ empresa: EU, sku: 'LUM', classe: 'A', visitas_dia: 6 }],
    produtos: { LUM: { classe: 'A', visitas_dia: 6 }, FITA: { classe: 'C', visitas_dia: 0.1 } },
    capacidade: capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20 }), kgPeca: () => 0.5, inventario_terminado: true }, extra || {});
  if (!o.livres) o.livres = tudoLivre(o.itens);
  return o;
};
const curto = (r) => r.propostas.map((p) => [p.sku, p.de, p.para, p.sobe.sku, p.ganho_semana]);

/* ═══ 1. a troca: a LUM desce da empilhadeira pra 🟢 da FITA; a FITA sobe pro lugar dela ═══ */
{ const r = T.propor(base());
  assert.deepStrictEqual(r.propostas, [{ empresa: EU, sku: 'LUM', classe: 'A', visitas_semana: 42, de: 'B-05-03-01', de_zona: 'empilhadeira', para: 'A-02-01-01', para_zona: 'ouro',
    qtd: 6, solta: true, ganho_semana: 41.3, sobe: { qtd: 20, caixas: 2, solta: false, sku: 'FITA', classe: 'C', visitas_semana: 0.7 } }]);
  assert.deepStrictEqual(r.resumo, { trocas: 1, ganho_semana: 41.3, sem_casa_no_alto: 1, sem_par: 0 });
  assert.ok(!('espera_inventario' in r)); }

/* ═══ 2. espera o inventário (D18) ═══ */
for (const inv of [false, undefined, 'sim']) {
  const r = T.propor(base({ inventario_terminado: inv }));
  assert.deepStrictEqual([r.propostas, r.espera_inventario, r.resumo.trocas], [[], true, 0], String(inv));
}

/* ═══ 3. quem sobe ═══ */
/* o sem visita na janela (fora do giro): visita 0 — sobe, com o ganho inteiro */
{ const o = base(); delete o.produtos.FITA;
  const r = T.propor(o);
  assert.deepStrictEqual([curto(r), r.propostas[0].sobe.classe, r.propostas[0].sobe.visitas_semana], [[['LUM', 'B-05-03-01', 'A-02-01-01', 'FITA', 42]], null, 0]); }
/* A ou B não sobe (a posição boa de um A/B é dele); o C sem a visita sabida, também não */
/* (o Codex, #1411) o do giro sem classe (pouco dado: vale B, como no 📥 Guardar), com visita, também não */
for (const fita of [{ classe: 'A', visitas_dia: 0.1 }, { classe: 'B', visitas_dia: 0.1 }, { classe: 'C' }, { classe: 'C', visitas_dia: -1 }, { classe: null, visitas_dia: 0.1 }, { visitas_dia: 0.1 }, { classe: 'c', visitas_dia: 0.1 }]) {
  const o = base(); o.produtos.FITA = fita;
  const r = T.propor(o);
  assert.deepStrictEqual([r.propostas, r.resumo.sem_par], [[], 1], JSON.stringify(fita));
}
/* a casa de alguém (das duas empresas) não entra — nem pra subir, nem pra descer */
for (const casa of [{ empresa: EU, sku: 'FITA', codigo: 'A-02-01-01' }, { empresa: 'good', sku: 'BROCA', codigo: 'A-02-01-01' }]) {
  const r = T.propor(base({ casas: [casa] }));
  assert.deepStrictEqual(r.propostas, [], JSON.stringify(casa));
}
{ const r = T.propor(base({ casas: [{ empresa: EU, sku: 'OUTRO', codigo: 'B-05-03-01' }] }));
  assert.deepStrictEqual([r.propostas, r.resumo.sem_casa_no_alto], [[], 0], 'a posição do alto que é casa de outro'); }
/* a posição boa com dois produtos, ou com o da outra empresa, não é "só dele" */
{ const o = base(); o.itens['A-02-01-01'] = [master('FITA', 2, 10), solta('COLA', 1)]; o.livres = tudoLivre(o.itens);
  assert.deepStrictEqual(T.propor(o).propostas, [], 'dois produtos');
  const o2 = base(); o2.itens['A-02-01-01'] = [master('FITA', 2, 10), solta('BROCA', 1, { empresa: 'good' })];
  assert.deepStrictEqual(T.propor(o2).propostas, [], 'o da outra empresa junto');
  /* (o mesmo SKU nas duas empresas são dois produtos: o livre desta não vale pro da outra) */
  const o3 = base(); o3.itens['A-02-01-01'] = [master('FITA', 2, 10, { empresa: 'good' })];
  assert.deepStrictEqual(T.propor(o3).propostas, [], 'só o da outra empresa: a troca é de uma empresa');
  const o4 = base(); o4.itens['B-05-03-01'] = [solta('LUM', 6, { empresa: 'good' })];
  assert.deepStrictEqual(T.propor(o4).propostas, [], 'a LUM da outra empresa no alto'); }
/* quem sobe tem que estar embaixo: a FITA no 🟠 não é "quem sobe" */
{ const o = base(); o.itens = { 'B-05-03-01': [solta('LUM', 6)], 'C-02-05-01': [master('FITA', 2, 10)] }; o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'C-02-05-01|LUM': 40, 'B-05-03-01|FITA': 20 });
  assert.deepStrictEqual(T.propor(o).propostas, []); }
/* a 🟡 também serve; entre a 🟢 e a 🟡 com o mesmo ganho, a 🟢 */
{ const o = base(); o.itens['A-02-01-02'] = [master('FITA2', 1, 10)]; o.produtos.FITA2 = { classe: 'C', visitas_dia: 0.1 }; o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'A-02-01-02|LUM': 40, 'B-05-03-01|FITA2': 20 });
  assert.deepStrictEqual(curto(T.propor(o)), [['LUM', 'B-05-03-01', 'A-02-01-01', 'FITA', 41.3]]);
  delete o.itens['A-02-01-01']; o.livres = tudoLivre(o.itens);
  assert.deepStrictEqual(curto(T.propor(o)), [['LUM', 'B-05-03-01', 'A-02-01-02', 'FITA2', 41.3]], 'só a 🟡');
  /* o de menos visita ganha da 🟢: mais ganho primeiro */
  o.itens['A-02-01-01'] = [master('FITA', 2, 10)]; o.produtos.FITA2.visitas_dia = 0; o.livres = tudoLivre(o.itens);
  assert.deepStrictEqual(curto(T.propor(o)), [['LUM', 'B-05-03-01', 'A-02-01-02', 'FITA2', 42]], 'o ganho antes da zona'); }

/* ═══ 4. quem desce ═══ */
/* só o A/B sem casa DESTA empresa, com visita */
for (const sc of [{ empresa: 'good', sku: 'LUM', classe: 'A', visitas_dia: 6 }, { empresa: EU, sku: 'LUM', classe: 'C', visitas_dia: 6 }, { empresa: EU, sku: 'LUM', classe: 'A', visitas_dia: 0 },
  { empresa: EU, sku: 'LUM', classe: 'A' }, { empresa: EU, sku: '', classe: 'A', visitas_dia: 6 }, null]) {
  const r = T.propor(base({ sem_casa: [sc] }));
  assert.deepStrictEqual([r.propostas, r.resumo.sem_casa_no_alto], [[], 0], JSON.stringify(sc));
}
{ const r = T.propor(base({ sem_casa: [{ empresa: EU, sku: 'LUM', classe: 'B', visitas_dia: 6 }] }));
  assert.deepStrictEqual(curto(r), [['LUM', 'B-05-03-01', 'A-02-01-01', 'FITA', 41.3]], 'o B também desce'); }
/* com menos visita que quem sobe (ou igual): não troca */
for (const v of [0.1, 0.05]) {
  const r = T.propor(base({ sem_casa: [{ empresa: EU, sku: 'LUM', classe: 'A', visitas_dia: v }] }));
  assert.deepStrictEqual([r.propostas, r.resumo.sem_par], [[], 1], String(v));
}
/* a posição dele embaixo (sem casa por outro motivo) não desce nada; no 'fora' também não */
{ const o = base(); o.posicoes['B-05-03-01'] = P('mao', 1, 5);
  assert.deepStrictEqual([T.propor(o).propostas, T.propor(o).resumo.sem_casa_no_alto], [[], 0]);
  const o2 = base(); o2.posicoes['B-05-03-01'] = P('fora', 6, 5);
  assert.deepStrictEqual(T.propor(o2).propostas, []); }
/* a escada também desce */
{ const o = base(); o.itens = { 'C-02-05-01': [solta('LUM', 6)], 'A-02-01-01': [master('FITA', 2, 10)] }; o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'C-02-05-01|FITA': 20 });
  assert.deepStrictEqual(T.propor(o).propostas.map((p) => [p.de, p.de_zona]), [['C-02-05-01', 'escada']]); }
/* a posição do alto com outro produto (das duas), ou com parte escolhida por uma lista: não */
{ const o = base(); o.itens['B-05-03-01'] = [solta('LUM', 6), solta('BROCA', 1, { empresa: 'good' })];
  assert.deepStrictEqual(T.propor(o).propostas, []);
  const o2 = base(); o2.livres.LUM = [{ endereco: 'B-05-03-01', livre: 4 }];
  assert.deepStrictEqual(T.propor(o2).propostas, [], 'a lista escolheu 2 da LUM');
  const o3 = base(); o3.livres.FITA = [{ endereco: 'A-02-01-01', livre: 10 }];
  assert.deepStrictEqual(T.propor(o3).propostas, [], 'a lista escolheu uma caixa da FITA');
  const o4 = base(); o4.livres = {};
  assert.deepStrictEqual(T.propor(o4).propostas, [], 'sem o livre: nada'); }
/* das posições dele no alto, a da peça solta primeiro (é de onde a separação tira hoje) */
{ const o = base(); o.itens['B-05-04-01'] = [master('LUM', 3, 2)]; o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'B-05-04-01|FITA': 20 });
  assert.deepStrictEqual(curto(T.propor(o)), [['LUM', 'B-05-03-01', 'A-02-01-01', 'FITA', 41.3]]);
  /* a da solta que não cabe: a da caixa */
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-04-01|FITA': 20 });
  const r = T.propor(o);
  assert.deepStrictEqual([curto(r), r.propostas[0].qtd, r.propostas[0].caixas, r.propostas[0].solta], [[['LUM', 'B-05-04-01', 'A-02-01-01', 'FITA', 41.3]], 6, 3, false]); }

/* ═══ 5. cabe dos dois lados, pela conta ═══ */
for (const tab of [{ 'A-02-01-01|LUM': 40 }, { 'B-05-03-01|FITA': 20 }, { 'A-02-01-01|LUM': 5, 'B-05-03-01|FITA': 20 }, { 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 1 },
  { 'A-02-01-01|LUM': null, 'B-05-03-01|FITA': 20 }, { 'A-02-01-01|LUM': 6.5, 'B-05-03-01|FITA': 20 }]) {
  const r = T.propor(base({ capacidade: capDe(tab) }));
  assert.deepStrictEqual([r.propostas, r.resumo.sem_par], [[], 1], JSON.stringify(tab));
}
{ const r = T.propor(base({ capacidade: capDe({ 'A-02-01-01|LUM': 6, 'B-05-03-01|FITA': 2 }) }));
  assert.strictEqual(r.propostas.length, 1, 'cabe certinho');
  const r2 = T.propor(base({ capacidade: () => { throw new Error('x'); } }));
  assert.deepStrictEqual(r2.propostas, [], 'a conta que falha: não entra'); }
/* 01/01/2027 (GPT GW08) — quem sobe são 2 caixas E 5 soltas junto delas: as soltas também têm que caber; sem a medida da peça não se sabe */
for (const [soltas, n, porque] of [[{ tem: 5, cabem: 50 }, 1, '2/4 + 5/50: cabe'], [{ tem: 25, cabem: 50 }, 1, '2/4 + 25/50: certinho'], [{ tem: 26, cabem: 50 }, 0, '2/4 + 26/50: não cabe'], [{ tem: 5, cabem: null }, 0, 'sem a medida da peça']]) {
  const cd = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 4 });
  assert.strictEqual(T.propor(base({ capacidade: (c, it) => { const r = cd(c, it); return r && it.sku === 'FITA' ? Object.assign(r, { soltas }) : r; } })).propostas.length, n, porque);
}
/* a caixa master com peças que não fecham caixas inteiras: sem a conta, não entra */
{ const o = base(); o.itens['A-02-01-01'] = [master('FITA', 2, 10, { qtd: 15 })]; o.livres = tudoLivre(o.itens);
  assert.deepStrictEqual(T.propor(o).propostas, []); }

/* ═══ 6. o peso de quem sobe (D3: a unidade de 25 kg ou mais não vai acima do nível 01) ═══ */
{ const kg = (k) => (s) => (s === 'FITA' ? k : 0.5);
  assert.strictEqual(T.propor(base({ kgPeca: kg(2.5) })).propostas.length, 0, 'a caixa de 10 × 2,5 kg = 25 kg não sobe');
  assert.strictEqual(T.propor(base({ kgPeca: kg(2.4) })).propostas.length, 1, '24 kg sobe');
  const r = T.propor(base({ kgPeca: kg(null) }));
  assert.deepStrictEqual([r.propostas.length, r.propostas[0].peso_nao_sabido], [1, true], 'o peso que não se sabe: sobe, dito');
  assert.ok(!('peso_nao_sabido' in T.propor(base()).propostas[0]));
  for (const k of [0, -1, NaN, '3']) assert.strictEqual(T.propor(base({ kgPeca: kg(k) })).propostas[0].peso_nao_sabido, true, String(k));
  assert.strictEqual(T.propor(base({ kgPeca: () => { throw new Error('x'); } })).propostas[0].peso_nao_sabido, true);
  /* a peça solta que sobe: o peso dela */
  const o = base(); o.itens['A-02-01-01'] = [solta('FITA', 3)]; o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20 });
  assert.strictEqual(T.propor(Object.assign({}, o, { kgPeca: kg(26) })).propostas.length, 0, 'a peça de 26 kg');
  assert.strictEqual(T.propor(Object.assign({}, o, { kgPeca: kg(24) })).propostas.length, 1);
  /* a caixa com código: a mais pesada */
  const o2 = base(); o2.itens['A-02-01-01'] = [lpn('FITA', [4, 12])]; o2.livres = tudoLivre(o2.itens);
  assert.strictEqual(T.propor(Object.assign({}, o2, { kgPeca: kg(2.1) })).propostas.length, 0, '12 × 2,1 = 25,2 kg');
  const r2 = T.propor(Object.assign({}, o2, { kgPeca: kg(2) }));
  assert.deepStrictEqual([r2.propostas.length, r2.propostas[0].sobe.caixas, r2.propostas[0].sobe.qtd, 'peso_nao_sabido' in r2.propostas[0]], [1, 2, 16, false]);
  const o3 = base(); o3.itens['A-02-01-01'] = [lpn('FITA', [4, 12], { pecas_caixas: undefined })]; o3.livres = tudoLivre(o3.itens);
  assert.strictEqual(T.propor(Object.assign({}, o3, { kgPeca: kg(2) })).propostas[0].peso_nao_sabido, true, 'sem as peças de cada caixa');
  /* no nível 01 (a posição do alto que não é aérea — não há: o alto do porta-palete é do 02 pra cima), a regra não trava */
  const o4 = base({ kgPeca: kg(5) }); o4.posicoes['B-05-03-01'] = P('escada', 1, 5);
  assert.strictEqual(T.propor(o4).propostas.length, 1);
  o4.posicoes['B-05-03-01'] = P('escada', null, 5);
  assert.strictEqual(T.propor(o4).propostas.length, 0, 'o nível que não se sabe: aéreo'); }

/* ═══ 7. a lista: cada um numa troca, o mais visitado escolhe primeiro, as de mais ganho, até o limite ═══ */
{ const o = base();
  o.itens['B-05-04-01'] = [solta('PRATO', 4)];
  o.sem_casa.push({ empresa: EU, sku: 'PRATO', classe: 'B', visitas_dia: 9 });
  o.produtos.PRATO = { classe: 'B', visitas_dia: 9 };
  o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'A-02-01-01|PRATO': 40, 'B-05-04-01|FITA': 20 });
  let r = T.propor(o);
  /* (a LUM tinha par — perdeu a posição pro PRATO: não é "sem par") */
  assert.deepStrictEqual([curto(r), r.resumo], [[['PRATO', 'B-05-04-01', 'A-02-01-01', 'FITA', 62.3]], { trocas: 1, ganho_semana: 62.3, sem_casa_no_alto: 2, sem_par: 0 }], 'uma posição boa só: o mais visitado');
  /* com outra posição boa: os dois, o de mais ganho primeiro */
  o.itens['A-03-01-01'] = [solta('COLA', 2)]; o.produtos.COLA = { classe: 'C', visitas_dia: 0.2 }; o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'A-02-01-01|PRATO': 40, 'B-05-04-01|FITA': 20, 'A-03-01-01|LUM': 40, 'B-05-03-01|COLA': 9 });
  r = T.propor(o);
  assert.deepStrictEqual(curto(r), [['PRATO', 'B-05-04-01', 'A-02-01-01', 'FITA', 62.3], ['LUM', 'B-05-03-01', 'A-03-01-01', 'COLA', 40.6]]);
  assert.deepStrictEqual(r.resumo, { trocas: 2, ganho_semana: 102.9, sem_casa_no_alto: 2, sem_par: 0 });
  /* o limite (D8): as de mais ganho */
  r = T.propor(Object.assign({}, o, { limite: 1 }));
  assert.deepStrictEqual([curto(r), r.resumo.trocas, r.resumo.ganho_semana], [[['PRATO', 'B-05-04-01', 'A-02-01-01', 'FITA', 62.3]], 1, 62.3]);
  for (const lim of [0, -1, 1.5, '1', null]) assert.strictEqual(T.propor(Object.assign({}, o, { limite: lim })).propostas.length, 2, String(lim));
  assert.strictEqual(T.LIMITE, 10, 'D8: 10 por semana'); }
/* 11 trocas possíveis: 10 */
{ const o = base(); o.itens = {}; o.sem_casa = []; o.posicoes = {}; o.produtos = {}; const tab = {};
  for (let i = 0; i < 11; i++) {
    const a = 'B-0' + (i % 9 + 1) + '-0' + (2 + Math.floor(i / 9)) + '-01', b = 'A-0' + (i % 9 + 1) + '-01-0' + (1 + Math.floor(i / 9));
    o.posicoes[a] = P('empilhadeira', 2 + Math.floor(i / 9), 3); o.posicoes[b] = P('ouro', 1, i);
    o.itens[a] = [solta('X' + i, 2)]; o.itens[b] = [solta('Y' + i, 2)];
    o.sem_casa.push({ empresa: EU, sku: 'X' + i, classe: 'A', visitas_dia: 1 + i });
    o.produtos['X' + i] = { classe: 'A', visitas_dia: 1 + i };
    tab[b + '|X' + i] = 9; tab[a + '|Y' + i] = 9;
  }
  /* (cada X só cabe na posição do seu Y) */
  o.livres = tudoLivre(o.itens); o.capacidade = capDe(tab);
  const r = T.propor(o);
  assert.deepStrictEqual([r.propostas.length, r.propostas[0].sku, r.propostas[9].sku, r.resumo.trocas], [10, 'X10', 'X1', 10]); }

/* (o Codex, #1411) o mesmo C em duas posições boas sobe UMA vez: o segundo que desce fica sem */
{ const o = base();
  o.itens['B-05-04-01'] = [solta('PRATO', 4)]; o.itens['A-03-01-01'] = [master('FITA', 1, 10)];
  o.sem_casa.push({ empresa: EU, sku: 'PRATO', classe: 'B', visitas_dia: 9 }); o.produtos.PRATO = { classe: 'B', visitas_dia: 9 };
  o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'A-03-01-01|PRATO': 40, 'B-05-04-01|FITA': 20, 'A-02-01-01|PRATO': 40, 'A-03-01-01|LUM': 40 });
  const r = T.propor(o);
  assert.deepStrictEqual([curto(r), r.resumo.sem_par], [[['PRATO', 'B-05-04-01', 'A-02-01-01', 'FITA', 62.3]], 0], JSON.stringify(curto(r)));
  /* com outro C embaixo, o segundo pega ele */
  o.itens['A-02-01-02'] = [solta('COLA', 2)]; o.produtos.COLA = { classe: 'C', visitas_dia: 0.2 }; o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'A-03-01-01|PRATO': 40, 'B-05-04-01|FITA': 20, 'A-02-01-01|PRATO': 40, 'A-03-01-01|LUM': 40, 'A-02-01-02|LUM': 40, 'B-05-03-01|COLA': 9 });
  assert.deepStrictEqual(curto(T.propor(o)), [['PRATO', 'B-05-04-01', 'A-02-01-01', 'FITA', 62.3], ['LUM', 'B-05-03-01', 'A-02-01-02', 'COLA', 40.6]]); }
/* (o Codex, #1411) a posição da solta antes da de caixa, mesmo que a de caixa tivesse um par de mais ganho */
{ const o = base(); o.itens['B-05-04-01'] = [master('LUM', 3, 2)]; o.itens['A-03-01-01'] = [solta('COLA', 2)];
  o.produtos.COLA = { classe: 'C', visitas_dia: 0 }; o.livres = tudoLivre(o.itens);
  /* a solta (B-05-03-01) só troca com a FITA (0,1/dia); a de caixa (B-05-04-01) trocaria com a COLA (0/dia) */
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'A-03-01-01|LUM': 40, 'B-05-04-01|COLA': 9 });
  assert.deepStrictEqual(curto(T.propor(o)), [['LUM', 'B-05-03-01', 'A-02-01-01', 'FITA', 41.3]]);
  /* a solta sem par (a FITA tomada por outro que ganha mais): a de caixa */
  o.itens['C-02-05-01'] = [solta('PRATO', 4)]; o.sem_casa.push({ empresa: EU, sku: 'PRATO', classe: 'B', visitas_dia: 9 }); o.produtos.PRATO = { classe: 'B', visitas_dia: 9 };
  o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'A-03-01-01|LUM': 40, 'B-05-04-01|COLA': 9, 'A-02-01-01|PRATO': 40, 'C-02-05-01|FITA': 20 });
  assert.deepStrictEqual(curto(T.propor(o)), [['PRATO', 'C-02-05-01', 'A-02-01-01', 'FITA', 62.3], ['LUM', 'B-05-04-01', 'A-03-01-01', 'COLA', 42]]); }
/* entre dois que descem com o mesmo ganho, a melhor zona de quem sobe; e o limite pára a lista antes (as primeiras são as de mais ganho) */
{ const o = base(); o.itens['B-05-04-01'] = [solta('PRATO', 4)]; o.itens['A-02-01-02'] = [solta('COLA', 2)];
  o.sem_casa.push({ empresa: EU, sku: 'PRATO', classe: 'B', visitas_dia: 6 }); o.produtos.PRATO = { classe: 'B', visitas_dia: 6 }; o.produtos.COLA = { classe: 'C', visitas_dia: 0.1 };
  o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-02|LUM': 40, 'B-05-03-01|COLA': 20, 'A-02-01-02|PRATO': 40, 'B-05-04-01|COLA': 20, 'A-02-01-01|PRATO': 40, 'B-05-04-01|FITA': 20 });
  /* a LUM só troca com a COLA (🟡); o PRATO com as duas: quem pega a 🟢 primeiro é o PRATO, e a LUM fica com a COLA */
  const r = T.propor(o);
  assert.deepStrictEqual(curto(r), [['PRATO', 'B-05-04-01', 'A-02-01-01', 'FITA', 41.3], ['LUM', 'B-05-03-01', 'A-02-01-02', 'COLA', 41.3]], JSON.stringify(curto(r)));
  assert.deepStrictEqual(curto(T.propor(Object.assign({}, o, { limite: 1 }))), [['PRATO', 'B-05-04-01', 'A-02-01-01', 'FITA', 41.3]]); }

/* o sem casa repetido: uma troca só (a posição dele já foi) */
{ const o = base(); o.sem_casa.push(o.sem_casa[0]);
  o.itens['A-03-01-01'] = [solta('COLA', 2)]; o.produtos.COLA = { classe: 'C', visitas_dia: 0.2 }; o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'A-03-01-01|LUM': 40, 'B-05-03-01|COLA': 9 });
  const r = T.propor(o);
  assert.deepStrictEqual([curto(r), r.resumo], [[['LUM', 'B-05-03-01', 'A-02-01-01', 'FITA', 41.3]], { trocas: 1, ganho_semana: 41.3, sem_casa_no_alto: 1, sem_par: 0 }]); }
/* o repetido com visitas diferentes: vale o de mais visita */
{ const r = T.propor(base({ sem_casa: [{ empresa: EU, sku: 'LUM', classe: 'A', visitas_dia: 3 }, { empresa: EU, sku: 'LUM', classe: 'A', visitas_dia: 6 }] }));
  assert.deepStrictEqual(curto(r), [['LUM', 'B-05-03-01', 'A-02-01-01', 'FITA', 41.3]]); }
/* a que caiu pra posição de caixa pode ganhar mais que a escolhida antes: a lista sai pelo ganho */
{ const o = base(); o.itens['B-05-04-01'] = [master('LUM', 3, 2)]; o.itens['A-03-01-01'] = [solta('COLA', 2)]; o.itens['C-02-05-01'] = [solta('PRATO', 4)];
  o.produtos.COLA = { classe: 'C', visitas_dia: 0 }; o.produtos.PRATO = { classe: 'B', visitas_dia: 6.05 };
  o.sem_casa.push({ empresa: EU, sku: 'PRATO', classe: 'B', visitas_dia: 6.05 }); o.livres = tudoLivre(o.itens);
  o.capacidade = capDe({ 'A-02-01-01|LUM': 40, 'B-05-03-01|FITA': 20, 'A-03-01-01|LUM': 40, 'B-05-04-01|COLA': 9, 'A-02-01-01|PRATO': 40, 'C-02-05-01|FITA': 20 });
  /* 1ª rodada: o PRATO (41,65) leva a FITA da solta da LUM (41,3); 2ª: a LUM cai pra caixa com a COLA (42) */
  const r = T.propor(o);
  assert.deepStrictEqual(curto(r), [['LUM', 'B-05-04-01', 'A-03-01-01', 'COLA', 42], ['PRATO', 'C-02-05-01', 'A-02-01-01', 'FITA', 41.7]], JSON.stringify(curto(r))); }

/* ═══ 8. a entrada torta: nada, sem quebrar ═══ */
assert.deepStrictEqual(T.propor(undefined).propostas, []);
assert.deepStrictEqual(T.propor({ inventario_terminado: true }).propostas, []);
{ const o = base(); o.itens['A-02-01-01'] = [null, { sku: 'FITA', qtd: 0 }, master('FITA', 2, 10)];
  assert.strictEqual(T.propor(o).propostas.length, 1, 'o item torto ou zerado não conta'); }
{ const o = base(); o.casas = [null, { codigo: '' }, { codigo: 5 }];
  assert.strictEqual(T.propor(o).propostas.length, 1); }

/* ═══ 9. as peças ═══ */
assert.deepStrictEqual([T.caixasDe(master('F', 3, 10)), T.caixasDe(master('F', 3, 10, { qtd: 25 })), T.caixasDe(master('F', 3, 0)), T.caixasDe(lpn('F', [1, 2])), T.caixasDe(lpn('F', [1], { caixas_medidas: [] }))],
  [3, null, null, 2, null]);
assert.deepStrictEqual([T.kgDaUnidade(solta('F', 3), () => 2), T.kgDaUnidade(master('F', 3, 10), () => 2), T.kgDaUnidade(lpn('F', [3, 7]), () => 2), T.kgDaUnidade(lpn('F', [3, 0]), () => 2),
  T.kgDaUnidade(master('F', 3, 10), () => null)], [2, 20, 14, null, null]);

/* ═══ 10. a lista da semana (8b3b): guardar, ler, o sábado de São Paulo, a linha da madrugada ═══ */
{ const fs = require('fs'), os = require('os'), path = require('path');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-troca-')), arq = T.arquivo(d);
  try {
    assert.strictEqual(path.basename(arq), 'galpao-trocas.json');
    assert.deepStrictEqual(T.ler(arq), { ok: true, lista: null }, 'nunca calculada');
    const lista = { em: '2026-12-19T06:40:00.000Z', propostas: [{ sku: 'LUM' }], resumo: { trocas: 1 }, avisos: [] };
    assert.deepStrictEqual(T.gravar(arq, lista), { ok: true });
    assert.deepStrictEqual(T.ler(arq), { ok: true, lista: Object.assign({ versao: 1 }, lista) });
    assert.ok(!fs.readdirSync(d).some((f) => /\.tmp-/.test(f)), 'sem o arquivo do meio');
    for (const torto of ['{ x', 'null', '[]', '{}', JSON.stringify({ em: 5, propostas: [], resumo: {} }), JSON.stringify({ em: 'ontem', propostas: [], resumo: {} }),
      JSON.stringify({ em: '2026-12-19T06:40:00.000Z', propostas: {}, resumo: {} }), JSON.stringify({ em: '2026-12-19T06:40:00.000Z', propostas: [], resumo: null }), JSON.stringify({ em: '2026-12-19T06:40:00.000Z', propostas: [], resumo: 1 })]) {
      fs.writeFileSync(arq, torto);
      const r = T.ler(arq);
      assert.deepStrictEqual([r.ok, /^o arquivo das 🔁 trocas está estragado/.test(r.erro), 'lista' in r], [false, true, false], torto);
    }
    fs.unlinkSync(arq); fs.mkdirSync(arq);
    const r = T.ler(arq);
    assert.deepStrictEqual([r.ok, /^não consegui ler a lista das 🔁 trocas/.test(r.erro)], [false, true], 'a pasta no lugar do arquivo');
    const g = T.gravar(arq, lista);
    assert.deepStrictEqual([g.ok, /^não gravou a lista das 🔁 trocas \(.+\) — fica a da semana passada$/.test(g.erro)], [false, true]);
    assert.ok(!fs.readdirSync(d).some((f) => /\.tmp-/.test(f)), 'o do meio apagado');
    fs.rmdirSync(arq);
    assert.deepStrictEqual(T.gravar(path.join(d, 'nova', 'pasta', 'galpao-trocas.json'), lista), { ok: true }, 'a pasta que não existe nasce');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  /* o sábado de São Paulo (de madrugada é sábado; sexta 23h lá, não) */
  assert.deepStrictEqual([Date.UTC(2026, 11, 19, 3, 0), Date.UTC(2026, 11, 19, 2, 59), Date.UTC(2026, 11, 20, 2, 59), Date.UTC(2026, 11, 20, 3, 0)].map(T.ehSabado), [true, false, true, false]);
  /* a linha da madrugada */
  assert.deepStrictEqual([T.texto(null), T.texto(5), T.texto({ espera_inventario: true, propostas: [], resumo: {} })], ['sem a lista', 'sem a lista', 'nenhuma troca: espera o 📋 inventário terminado (D18)']);
  assert.strictEqual(T.texto({ propostas: [{}, {}], resumo: { ganho_semana: 102.9, sem_casa_no_alto: 3, sem_par: 1 }, avisos: ['a', 'b'] }),
    '2 trocas pra esta semana — 102,9 idas ao alto a menos por semana (3 A/B sem casa no alto; 1 sem posição boa onde caiba; ⚠️ a · b)');
  assert.strictEqual(T.texto({ propostas: [{}], resumo: { ganho_semana: 42, sem_casa_no_alto: 1, sem_par: 0 }, avisos: [] }), '1 troca pra esta semana — 42 idas ao alto a menos por semana (1 A/B sem casa no alto)');
  assert.strictEqual(T.texto({ propostas: [], resumo: { ganho_semana: 0, sem_casa_no_alto: 0, sem_par: 0 } }), 'nenhuma troca esta semana');
  assert.strictEqual(T.texto({ propostas: 'x', resumo: null }), 'nenhuma troca esta semana'); }

/* ═══ 11. o estado de agora de uma troca da lista (8b3c) ═══ */
{ const E = (x) => T.estado(Object.assign({ para: 'P', x_de: 6, x_para: 0, y_para: 3, fixa_x: null, outro_fixou: false }, x));
  assert.deepStrictEqual([E({}), E({ x_de: 2, x_para: 4 }), E({ x_de: 0, x_para: 6 }), E({ y_para: 0 }), E({ x_de: 0, x_para: 6, y_para: 0 }), E({ x_de: 1, x_para: 5, y_para: 0 })],
    ['a_fazer', 'falta_subir', 'falta_subir', 'falta_descer', 'pronta', 'pronta']);
  assert.deepStrictEqual([E({ fixa_x: 'P' }), E({ fixa_x: 'P', x_de: null }), E({ fixa_x: 'Q' }), E({ fixa_x: 'Q', x_de: 0, x_para: 6, y_para: 0 })], ['feita', 'feita', 'mudou', 'mudou'], 'a casa fixada');
  assert.deepStrictEqual([E({ outro_fixou: true }), E({ outro_fixou: true, x_de: 0, x_para: 6, y_para: 0 })], ['mudou', 'mudou'], 'a posição virou a casa de outro');
  assert.deepStrictEqual([E({ x_de: 0, x_para: 0 }), E({ x_de: 0, x_para: 0, y_para: 0 })], ['mudou', 'mudou'], 'quem desce sumiu dos dois lugares');
  for (const k of ['x_de', 'x_para', 'y_para']) for (const v of [null, undefined, -1, NaN, '6']) assert.strictEqual(E({ [k]: v }), 'mudou', k + '=' + String(v));
  assert.strictEqual(T.estado(undefined), 'mudou');
  /* a marcada como feita na lista: feita, seja o que for o resto (o admin soltou a casa depois) */
  assert.deepStrictEqual([E({ feita: true }), E({ feita: true, fixa_x: null, x_de: 0, x_para: 6, y_para: 0 }), E({ feita: true, fixa_x: 'Q' }), E({ feita: 'sim', x_de: 0, x_para: 6, y_para: 0 })], ['feita', 'feita', 'feita', 'pronta']); }

/* ═══ 12. a marca da troca feita e o começo da semana (8b3c) ═══ */
{ const fs = require('fs'), os = require('os'), path = require('path');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-troca-feitas-')), arq = T.arquivo(d);
  try {
    assert.strictEqual(T.chave({ de: 'A-02-03-01', sku: 'LUM' }), 'A-02-03-01|LUM');
    const EM = '2026-12-19T06:40:00.000Z';
    assert.deepStrictEqual([T.marcarFeitas(arq, EM, {}).ok, /^o arquivo|mudou de semana/.test(T.marcarFeitas(arq, EM, {}).erro)], [false, true], 'sem a lista');
    T.gravar(arq, { em: EM, propostas: [{ sku: 'LUM' }], resumo: {}, avisos: [] });
    assert.deepStrictEqual(T.marcarFeitas(arq, EM, { 'A|LUM': { em: 'x', por: 'a', casa: 'P' } }), { ok: true });
    assert.deepStrictEqual(T.marcarFeitas(arq, EM, { 'B|COLA': { em: 'y', por: null, casa: 'Q' } }), { ok: true });
    assert.deepStrictEqual(T.ler(arq).lista.feitas, { 'A|LUM': { em: 'x', por: 'a', casa: 'P' }, 'B|COLA': { em: 'y', por: null, casa: 'Q' } }, 'as marcas se somam');
    assert.deepStrictEqual(T.ler(arq).lista.propostas, [{ sku: 'LUM' }], 'o resto da lista fica');
    const m = T.marcarFeitas(arq, '2026-12-26T06:40:00.000Z', { 'C|X': {} });
    assert.deepStrictEqual([m.ok, m.erro, Object.keys(T.ler(arq).lista.feitas)], [false, 'a lista das 🔁 trocas mudou de semana no meio — a marca não foi gravada', ['A|LUM', 'B|COLA']]);
    for (const torto of [[], 'x', 5]) {
      fs.writeFileSync(arq, JSON.stringify({ em: EM, propostas: [], resumo: {}, feitas: torto }));
      assert.deepStrictEqual(T.ler(arq), { ok: false, erro: 'o arquivo das 🔁 trocas está estragado (as feitas)' }, JSON.stringify(torto));
      assert.strictEqual(T.marcarFeitas(arq, EM, {}).ok, false);
    }
    fs.writeFileSync(arq, JSON.stringify({ em: EM, propostas: [], resumo: {}, feitas: null }));
    assert.strictEqual(T.ler(arq).ok, true, 'sem as feitas (null): a lista vale');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
  /* o começo do último sábado (00:00 de São Paulo) */
  const ini = (t) => new Date(T.inicioDoSabado(t)).toISOString();
  assert.deepStrictEqual([ini(Date.UTC(2026, 11, 19, 6, 40)), ini(Date.UTC(2026, 11, 19, 3, 0)), ini(Date.UTC(2026, 11, 19, 2, 59)), ini(Date.UTC(2026, 11, 20, 12)), ini(Date.UTC(2026, 11, 26, 2, 59)), ini(Date.UTC(2026, 11, 26, 3, 0))],
    ['2026-12-19T03:00:00.000Z', '2026-12-19T03:00:00.000Z', '2026-12-12T03:00:00.000Z', '2026-12-19T03:00:00.000Z', '2026-12-19T03:00:00.000Z', '2026-12-26T03:00:00.000Z']); }

console.log('ok — 🔁 troca de lugar, a conta: desce o A/B sem casa pego no alto (a solta primeiro), sobe o C ou o sem visita de uma 🟢/🟡 que não é casa de ninguém; as duas só com ele e todo livre; cabe dos dois lados pela conta; o peso que não sobe (D3), o que não se sabe dito; o ganho em visitas por semana, o mais visitado escolhe primeiro, até o limite (D8); nada sem o inventário terminado (D18)');
