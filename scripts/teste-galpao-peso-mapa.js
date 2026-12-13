'use strict';
/* 12/12 — O PESO NO 🗺️ MAPA (o dono: "E sobre os pesos nos prédios?" — o peso de cada apartamento, de cada nível e do prédio
   inteiro, somando as duas empresas do galpão; os limites vêm depois). Prova, com as peças de produção:
     A  lib/galpao-pesos › lerArquivo (sem arquivo = nenhum peso ainda; o torto = o erro dito; guardado na memória enquanto o
        arquivo não muda, e lido de novo quando muda) e › kgDaPeca (o bruto, senão o líquido; o de outro cadastro e o não achado:
        sem peso; sem o id da contagem, pelo SKU);
     B  lib/checkout/painel/inventario-galpao: o índice leva o peso de uma peça; somar (quantidade × peso; os produtos sem peso,
        contados uma vez; o sem dado); o texto (o leve com casas — nunca "0 kg" —, o pesado inteiro; "sem peso"; "+ ?" e "+ 2
        produtos sem peso"; NADA quando os pesos não leram); o prédio de frente (a posição, o nível, o prédio, o botão da lista) e
        a rua; o produto da outra empresa soma junto;
     C  lib/checkout/painel/ocupacao-mapa-galpao › pintar: o ⚖️ no título do prédio do mapa (e sai quando o peso some; sem o
        índice, nada). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GP = require('../lib/galpao-pesos');
const INV = require('../lib/checkout/painel/inventario-galpao');
const OC = require('../lib/checkout/painel/ocupacao-mapa-galpao');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-peso-mapa-'));
process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } });

/* ═══ A — ler os pesos e o peso de uma peça ═══ */
assert.deepStrictEqual(GP.lerArquivo(tmp), { ok: true, skus: {} }, 'sem arquivo: nenhum peso ainda');
const arq = path.join(tmp, GP.ARQUIVO);
fs.writeFileSync(arq, '{ torto');
assert.deepStrictEqual(GP.lerArquivo(tmp), { ok: false, erro: 'não consegui ler os pesos guardados' });
fs.writeFileSync(arq, JSON.stringify({ skus: [] }));
assert.deepStrictEqual(GP.lerArquivo(tmp), { ok: false, erro: 'não consegui ler os pesos guardados' }, 'o que não é a lista de pesos');
const grava = (skus) => { const t = arq + '.tmp'; fs.writeFileSync(t, JSON.stringify({ skus })); fs.renameSync(t, arq); };   /* (como a peça grava: outro arquivo no lugar) */
grava({ P1: { id: '1', bruto: 2, liquido: 1, em: 'x' } });
const r1 = GP.lerArquivo(tmp);
assert.deepStrictEqual(r1, { ok: true, skus: { P1: { id: '1', bruto: 2, liquido: 1, em: 'x' } } });
assert.strictEqual(GP.lerArquivo(tmp), r1, 'o arquivo que não mudou: o guardado na memória (o mapa lê a cada toque)');
grava({ P1: { id: '1', bruto: 3, liquido: 1, em: 'x' } });
assert.strictEqual(GP.lerArquivo(tmp).skus.P1.bruto, 3, 'mudou: lê de novo');
assert.deepStrictEqual([GP.kgDaPeca({ id: '1', bruto: 2, liquido: 1 }, '1'), GP.kgDaPeca({ id: '1', bruto: null, liquido: 1.5 }, '1'), GP.kgDaPeca({ id: '1', bruto: 2 }, '2'),
  GP.kgDaPeca({ id: '1', bruto: 2, nao_achado: true }, '1'), GP.kgDaPeca(null, '1'), GP.kgDaPeca({ id: '1', bruto: 2 }, null), GP.kgDaPeca({ id: '1', bruto: null, liquido: null }, '1'), GP.kgDaPeca({ id: 1, bruto: 4 }, ' 1 ')],
  [2, 1.5, null, null, null, 2, null, 4], 'o bruto, senão o líquido; o de outro cadastro e o não achado: sem peso; sem o id da contagem, pelo SKU');

/* ═══ B — o índice, a soma e o texto ═══ */
const prod = (sku, kg, locais, x) => Object.assign({ sku, locais: locais.map(([endereco, qtd]) => ({ endereco, qtd })) }, kg === undefined ? {} : { kg }, x || {});
const idx = INV.indexar([
  prod('LIXA', 0.5, [['A-01-01-01', 10], ['A-01-02-01', 4]]),
  prod('DISCO', 6.25, [['A-01-01-01', 2]]),
  prod('SEMP', null, [['A-01-02-01', 3], ['A-01-02-02', 1]]),
  prod('LEVE', 0.004, [['A-01-03-01', 1]]),
  prod('VIZ', 20, [['A-01-01-02', 5]], { empresa: 'good', empresa_nome: 'GOOD' }),   /* (o da outra empresa do galpão soma junto) */
]);
assert.deepStrictEqual(idx.porEnd['A-01-01-01'].map((x) => [x.sku, x.kg]), [['DISCO', 6.25], ['LIXA', 0.5]], 'o item leva o peso de uma peça');
let s = INV.somar(idx, ['A-01-01-01', 'A-01-01-02']);
assert.deepStrictEqual([s.kg, s.semPeso, s.semDado, INV.pesoTexto(s)], [10 * 0.5 + 2 * 6.25 + 5 * 20, 0, 0, '118 kg'], 'quantidade × peso (as duas empresas; de 10 kg pra cima, inteiro)');
s = INV.somar(idx, ['A-01-02-01', 'A-01-02-02']);
assert.deepStrictEqual([s.kg, s.semPeso, INV.pesoTexto(s), INV.pesoTexto(s, true)], [2, 1, '2 kg + ?', '2 kg + 1 produto sem peso'], 'o sem peso conta uma vez (em duas posições)');
assert.deepStrictEqual([INV.pesoTexto(INV.somar(idx, ['A-01-02-02'])), INV.pesoTexto(INV.somar(idx, ['A-01-03-01'])), INV.pesoTexto(INV.somar(idx, ['A-09-09-09'])), INV.pesoTexto(null)],
  ['sem peso', '< 0,01 kg', '', ''], 'só sem peso; o levíssimo nunca "0 kg"; o vazio e o sem soma: nada');
assert.deepStrictEqual([INV.kgTexto(0.45), INV.kgTexto(7.25), INV.kgTexto(1234.4), INV.kgTexto(0), INV.kgTexto(null)], ['0,45 kg', '7,3 kg', '1.234 kg', '', '']);
/* os pesos que não leram (sem o campo): o peso dali NÃO SE SABE — nada, nunca a soma dos outros */
const idx2 = INV.indexar([prod('LIXA', 0.5, [['A-01-01-01', 10]]), prod('NAOSEI', undefined, [['A-01-01-01', 1]])]);
s = INV.somar(idx2, ['A-01-01-01']);
assert.deepStrictEqual([s.semDado, INV.pesoTexto(s), INV.pesoTexto(s, true)], [1, '', ''], 'sem o dado: nada');
assert.ok(!('kg' in idx2.porEnd['A-01-01-01'].find((x) => x.sku === 'NAOSEI')));

/* o prédio de frente: a posição (o chip e o peso embaixo), o nível (no botão), o prédio (o resumo e o botão da lista); a rua */
const P = { codigo: 'A-01', niveis: 3, aptos: 2, tipo: 'palete' };
let v = INV.vistaPredio(P, idx, { separado: true });
const pos = (c) => { const i = v.predio.indexOf('data-end="' + c + '" title='); return v.predio.slice(i, v.predio.indexOf('</button>', i)); };
assert.ok(pos('A-01-01-01').includes('<span class="pp-kg">⚖️ 18 kg</span>') && pos('A-01-01-01').includes('aria-label="A-01-01-01 · apartamento 01 (esquerda) · 2 SKUs · 12 un. · 18 kg"'), pos('A-01-01-01'));
assert.ok(pos('A-01-02-01').includes('<span class="pp-kg">⚖️ 2 kg + ?</span>') && pos('A-01-02-01').includes('· 2 kg + 1 produto sem peso"'), 'a posição com um sem peso');
assert.ok(pos('A-01-02-02').includes('<span class="pp-kg">⚖️ sem peso</span>') && !pos('A-01-03-02').includes('pp-kg'), 'só sem peso; a vazia sem nada');
const nivel = (n) => { const i = v.predio.indexOf('data-nivel="' + n + '"'); return v.predio.slice(i, v.predio.indexOf('</button>', i)); };
assert.ok(nivel(1).includes(' title="nível 01: ⚖️ 118 kg">NÍVEL 01<small class="pp-nkg">118 kg</small>'), nivel(1));
assert.ok(nivel(2).includes('NÍVEL 02<small class="pp-nkg">2 kg + ?</small>') && nivel(3).includes('NÍVEL 03<small class="pp-nkg">&lt; 0,01 kg</small>'), 'o nível');
assert.ok(/<div class="pp-resumo">porta-palete · 3 níveis × 2 apartamentos · 5 SKUs · 26 un\. · ⚖️ 120 kg \+ 1 produto sem peso<\/div>/.test(v.predio), 'o prédio inteiro');
assert.ok(v.predio.includes('<small>5 SKUs · 26 un. · ⚖️ 120 kg + ?</small>'), 'o botão da lista do prédio');
v = INV.vistaPredio(P, idx, { separado: true, foco: 1 });
assert.ok(v.predio.includes('do nível 01<small>3 SKUs · 17 un. · ⚖️ 118 kg</small>'), 'o botão da lista do nível');
/* os pesos que não leram: nenhum peso em lugar nenhum (o resto igual) */
v = INV.vistaPredio(P, idx2, { separado: true });
assert.ok(!/pp-kg|pp-nkg|⚖️/.test(v.predio) && v.predio.includes('2 SKUs · 11 un.'), 'sem o dado: o card sem peso nenhum');
/* sem o índice: nada */
assert.ok(!/⚖️/.test(INV.vistaPredio(P, null, { separado: true }).predio));
/* a rua: cada prédio com o peso */
const g = INV.vistaGrupo('Rua A', [P, { codigo: 'A-02', niveis: 2, aptos: 1 }], idx, {});
/* (13/12: cada pedaço num <span>, e dentro dele o número não se separa da unidade — \u00a0, o espaço que não quebra; o peso CURTO no
   quadrinho ("+ ?", como o volume e o custo que entraram ao lado) e por extenso no título) */
assert.ok(g.includes(' data-predio="A-01" title="A-01 · ⚖️ 120 kg + 1 produto sem peso"><b>A-01</b><small><span>5\u00a0SKUs\u00a0· 26\u00a0un.</span><span>⚖️\u00a0120\u00a0kg +\u00a0?</span></small>') && g.includes(' data-predio="A-02"><b>A-02</b><small>vazio</small>'), g);
assert.strictEqual(INV.pesoDoPredio(P, idx), '120 kg + 1 produto sem peso');
assert.deepStrictEqual([INV.pesoDoPredio(P, null), INV.pesoDoPredio(null, idx), INV.pesoDoPredio(P, idx2)], ['', '', '']);

/* (Codex #1263) o que está contado em posição que SAIU da planta (o nível tirado, o apartamento que virou chapa) continua no prédio:
   pesa no total do prédio, no do nível que ainda existe, na rua e no título — e o resumo diz que conta com elas */
{ const Pc = { codigo: 'C-01', niveis: 2, aptos: 2, tipo: 'palete', chapas: [2] };   /* (o nível 02 em chapa: só o apartamento 01) */
  const ix = INV.indexar([prod('X', 2, [['C-01-01-01', 10], ['C-01-03-01', 90], ['C-01-02-02', 5]]), prod('Y', 1, [['D-09-01-01', 7]])]);   /* (o nível 03 saiu; o 02-02 virou chapa; o D-09 é outro prédio) */
  assert.deepStrictEqual(INV.enderecosDoPredio(Pc, ix), ['C-01-01-01', 'C-01-01-02', 'C-01-02-01', 'C-01-02-02', 'C-01-03-01'], 'as da planta e as que saíram, com estoque');
  assert.deepStrictEqual([INV.enderecosDoPredio(Pc, null), INV.pesoDoPredio(Pc, ix)], [['C-01-01-01', 'C-01-01-02', 'C-01-02-01'], '210 kg'], 'o prédio: 10 + 90 + 5 peças de 2 kg');
  const vc = INV.vistaPredio(Pc, ix, { separado: true });
  const nv = (n) => { const i = vc.predio.indexOf('data-nivel="' + n + '"'); return vc.predio.slice(i, vc.predio.indexOf('</button>', i)); };
  assert.ok(nv(2).includes('NÍVEL 02<small class="pp-nkg">10 kg</small>') && nv(1).includes('NÍVEL 01<small class="pp-nkg">20 kg</small>'), 'o nível 02 com o apartamento que virou chapa');
  assert.ok(vc.predio.includes('1 SKU · 10 un. · ⚖️ 210 kg (com as posições que saíram da planta)</div>'), 'o resumo: o peso do prédio inteiro, e diz por quê');
  assert.ok(INV.vistaGrupo('Rua C', [Pc], ix, {}).includes(' title="C-01 · ⚖️ 210 kg"><b>C-01</b><small><span>1\u00a0SKU\u00a0· 105\u00a0un.</span><span>⚖️\u00a0210\u00a0kg</span></small>'), 'a rua: as unidades e o peso, os dois com elas');
  const bc = { title: 'C-01', style: { setProperty() {} }, classList: { toggle() {} } };
  OC.pintar(bc, Pc, ix, INV.posicoesDe, INV.pesoDoPredio);
  assert.ok(bc.title.endsWith(' — ⚖️ 210 kg'), bc.title);
  /* sem posição fora da planta: o resumo não diz nada a mais */
  assert.ok(!/saíram da planta/.test(INV.vistaPredio(P, idx, { separado: true }).predio)); }

/* ═══ C — o título do prédio no 🗺️ Mapa ═══ */
const botao = () => { const cls = new Set(); return { title: 'A-01', style: { setProperty() {} }, classList: { toggle(c, on) { if (on) cls.add(c); else cls.delete(c); } } }; };
const b = botao();
OC.pintar(b, P, idx, INV.posicoesDe, INV.pesoDoPredio);
assert.strictEqual(b.title, 'A-01 — 📦 5 de 6 posições com estoque (83% · quase cheio) — ⚖️ 120 kg + 1 produto sem peso');
OC.pintar(b, P, idx, INV.posicoesDe, INV.pesoDoPredio);
assert.strictEqual(b.title, 'A-01 — 📦 5 de 6 posições com estoque (83% · quase cheio) — ⚖️ 120 kg + 1 produto sem peso', 'pintar de novo não repete');
OC.pintar(b, P, idx2, INV.posicoesDe, INV.pesoDoPredio);
assert.strictEqual(b.title, 'A-01 — 📦 1 de 6 posições com estoque (17% · bastante espaço)', 'sem o dado: o peso sai do título');
OC.pintar(b, P, null, INV.posicoesDe, INV.pesoDoPredio);
assert.strictEqual(b.title, 'A-01', 'sem o índice: nada');
const b2 = botao(); OC.pintar(b2, P, idx, INV.posicoesDe);
assert.ok(!b2.title.includes('⚖️'), 'quem não passa o peso: como antes');

console.log('ok — o peso no 🗺️ Mapa: os pesos guardados (só leitura, guardados enquanto o arquivo não muda) e o de uma peça (o bruto, senão o líquido; outro cadastro e não achado sem peso); a soma por posição, nível, prédio e rua (as duas empresas; o sem peso uma vez; o leve nunca "0 kg"; nada quando os pesos não leram); o título do prédio no mapa');
