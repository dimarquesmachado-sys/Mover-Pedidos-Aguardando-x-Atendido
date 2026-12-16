'use strict';
/* 16/12 — 🟢 O ESFORÇO DE CADA POSIÇÃO (passo 6e do docs/NORTE-ESTOQUE-INTELIGENTE.md). Pelas peças de produção: a zona de cada nível pela
   altura REAL (lib/galpao-esforco › zonaDoNivel — a estante pelo topo da bandeja, D2; o porta-palete: o chão na frente ou no fundo da
   rua, o aéreo sempre 🔴, acima do alcance da empilhadeira ⛔, D16), o andar e o fundo da rua (mapa), a área de defeito sem custo,
   a ordem de menos esforço (comparar) e o galpão de verdade (doGalpao: a planta e as medidas salvas pela tela). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-esforco-'));
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
const E = require('../lib/galpao-esforco');
const GM = require('../lib/galpao-medidas');
const P = require('../lib/galpao-planta');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* ═══ a zona de um nível ═══ */
const EST = { codigo: 'G-01', tipo: 'estante', niveis: 6, aptos: 1 }, PAL = { codigo: 'A-02', tipo: 'palete', niveis: 6, aptos: 2 };
const med = (niveis) => ({ niveis_med: niveis });
const zEst = (altura, extra) => E.zonaDoNivel(EST, 2, med([Object.assign({ nivel: 2, altura }, extra || {})]), { fundo: false });
/* a estante, pelo topo da bandeja (D2): abaixo de 40 agacha (mão), de 40 a 160 é ouro, até 180 mão, acima escada */
assert.deepStrictEqual([39.9, 40, 100, 160, 160.1, 180, 180.1, 400].map((a) => zEst(a).zona), ['mao', 'ouro', 'ouro', 'ouro', 'mao', 'mao', 'escada', 'escada']);
assert.deepStrictEqual(zEst(120), { zona: 'ouro', altura: 120 });
assert.deepStrictEqual(zEst(0), { zona: 'mao', altura: 0 }, 'a bandeja no chão (o topo a 0 cm): agachar');
/* sem a altura: sem zona (nunca chuta pelo número da bandeja); a medida pra conferir também */
assert.deepStrictEqual(zEst(null), { zona: null, altura: null, motivo: 'sem a altura da bandeja medida' });
assert.deepStrictEqual(zEst(120, { conferir: true }), { zona: null, altura: null, motivo: 'a medida do nível está pra conferir' });
assert.deepStrictEqual(E.zonaDoNivel(EST, 3, med([{ nivel: 2, altura: 120 }]), {}).zona, null, 'o nível que não está nas medidas');
assert.deepStrictEqual(E.zonaDoNivel(EST, 1, undefined, {}).motivo, 'sem a altura da bandeja medida', 'o prédio sem medida nenhuma');
assert.strictEqual(E.zonaDoNivel(EST, 1, med([{ nivel: 1, altura: 50 }]), { fundo: true }).zona, 'ouro', 'na estante, o fundo da rua não muda a zona (a altura manda)');
assert.strictEqual(zEst('120').zona, null, 'a altura que não é número não vira zona');
/* o porta-palete: o chão é ouro na frente e mão no fundo, sem precisar de medida */
assert.deepStrictEqual(E.zonaDoNivel(PAL, 1, undefined, { fundo: false }), { zona: 'ouro', altura: 0 });
assert.deepStrictEqual(E.zonaDoNivel(PAL, 1, undefined, { fundo: true }), { zona: 'mao', altura: 0 });
assert.deepStrictEqual(E.zonaDoNivel(PAL, 1, undefined, undefined), { zona: 'ouro', altura: 0 });
/* o aéreo: sempre 🔴 (nunca ouro nem mão, nem baixinho); acima de 530 cm, fora; sem a altura, o alcance não se sabe */
const zPal = (altura, extra) => E.zonaDoNivel(PAL, 4, med([Object.assign({ nivel: 4, altura }, extra || {})]), { fundo: false });
assert.deepStrictEqual(zPal(60), { zona: 'empilhadeira', alcance: true, altura: 60 }, 'o aéreo baixo continua 🔴');
assert.deepStrictEqual(zPal(530), { zona: 'empilhadeira', alcance: true, altura: 530 });
assert.deepStrictEqual(zPal(530.5), { zona: 'fora', alcance: false, altura: 530.5, motivo: 'acima de onde a empilhadeira guarda palete (530 cm)' });
assert.deepStrictEqual(zPal(null), { zona: 'empilhadeira', alcance: null, altura: null, motivo: 'sem a altura da longarina medida' });
assert.deepStrictEqual(zPal(600, { conferir: true }), { zona: 'empilhadeira', alcance: null, altura: null, motivo: 'a medida do nível está pra conferir' }, 'a medida pra conferir não vira fora');
assert.deepStrictEqual([E.OURO_DE, E.OURO_ATE, E.MAO_ATE, E.ALCANCE_CM, E.MIN_RUA, E.ZONAS], [40, 160, 180, 530, 4, ['ouro', 'mao', 'escada', 'empilhadeira']]);

/* ═══ o mapa: o andar, o fundo da rua, a chapa e a área de defeito ═══ */
{ const pr = (codigo, tipo, niveis, aptos, extra) => Object.assign({ codigo, rua: codigo[0], tipo, niveis, aptos }, extra || {});
  const ruas = [
    { rua: 'X', impar: ['X-01', 'X-03', 'X-05', 'X-07', 'X-09'].map((c) => pr(c, 'palete', 1, 1)), par: [pr('X-02', 'palete', 2, 2, { chapas: [2] }), pr('X-04', 'palete', 1, 1), pr('X-06', 'palete', 1, 1)] },
    { rua: 'Y', impar: [pr('Y-01', 'estante', 2, 1), pr('Y-03', 'estante', 1, 1), pr('Y-05', 'palete', 1, 1)], par: [] },
  ];
  const medidas = { 'X-02': med([{ nivel: 2, altura: 200 }]), 'Y-01': med([{ nivel: 1, altura: 10 }, { nivel: 2, altura: 190 }]) };
  const m = E.mapa({ ruas, medidas, ehDefeito: (c) => { if (c === 'Y-05-01-01') throw new Error('x'); return c === 'X-09-01-01'; } });
  const z = (c) => [m.posicoes[c].zona, m.posicoes[c].andar, m.posicoes[c].fundo];
  /* a rua X tem 5 prédios de comprimento (o lado mais comprido): da metade pra trás (o 3º em diante) é fundo */
  assert.deepStrictEqual(['X-01-01-01', 'X-03-01-01', 'X-05-01-01', 'X-07-01-01', 'X-02-01-01', 'X-04-01-01', 'X-06-01-01'].map(z),
    [['ouro', 1, false], ['ouro', 2, false], ['mao', 3, true], ['mao', 4, true], ['ouro', 1, false], ['ouro', 2, false], ['mao', 3, true]]);
  assert.deepStrictEqual(m.posicoes['X-02-02-01'], { codigo: 'X-02-02-01', predio: 'X-02', rua: 'X', nivel: 2, apto: 1, tipo: 'palete', zona: 'empilhadeira', alcance: true, altura: 200, andar: 1, fundo: false });
  assert.ok(!m.posicoes['X-02-02-02'], 'o nível em chapa tem um lugar só');
  assert.deepStrictEqual(m.posicoes['X-09-01-01'], { codigo: 'X-09-01-01', predio: 'X-09', rua: 'X', nivel: 1, apto: 1, tipo: 'palete', zona: null, altura: null, andar: null, fundo: null, defeito: true, motivo: 'área de defeito' }, 'a área de defeito não tem custo');
  /* a rua Y tem 3 prédios: sem fundo */
  assert.deepStrictEqual(['Y-01-01-01', 'Y-01-02-01', 'Y-03-01-01', 'Y-05-01-01'].map(z), [['mao', 1, false], ['escada', 1, false], [null, 2, false], ['ouro', 3, false]], 'o defeito que não lê não derruba (fica no estoque bom)');
  assert.deepStrictEqual([m.por_zona, m.alcance_nao_sabido, Object.keys(m.posicoes).length],
    [{ ouro: 6, mao: 4, escada: 1, empilhadeira: 1, fora: 0, nao_sabida: 1, defeito: 1 }, 0, 14]);
  /* a rua de comprimento PAR: o prédio da metade exata ainda é da frente (4 de comprimento: o 2º é frente, o 3º é fundo); o aéreo sem
     a longarina medida conta no alcance não sabido */
  { const mz = E.mapa({ ruas: [{ rua: 'Z', impar: [pr('Z-01', 'palete', 2, 1), pr('Z-03', 'palete', 1, 1), pr('Z-05', 'palete', 1, 1), pr('Z-07', 'palete', 1, 1)], par: [] }] });
    assert.deepStrictEqual(['Z-01-01-01', 'Z-03-01-01', 'Z-05-01-01', 'Z-07-01-01'].map((c) => [mz.posicoes[c].andar, mz.posicoes[c].fundo]), [[1, false], [2, false], [3, true], [4, true]]);
    assert.deepStrictEqual([mz.posicoes['Z-01-02-01'].zona, mz.posicoes['Z-01-02-01'].alcance, mz.alcance_nao_sabido, mz.por_zona.empilhadeira], ['empilhadeira', null, 1, 1]); }
  assert.deepStrictEqual(E.mapa(), { posicoes: {}, por_zona: { ouro: 0, mao: 0, escada: 0, empilhadeira: 0, fora: 0, nao_sabida: 0, defeito: 0 }, alcance_nao_sabido: 0 });
  /* a ordem de menos esforço: a zona, depois o andar, depois o código; sem zona, fora e defeito por último */
  const l = Object.values(m.posicoes).sort(E.comparar).map((p) => p.codigo);
  assert.deepStrictEqual(l, ['X-01-01-01', 'X-02-01-01', 'X-02-01-02', 'X-03-01-01', 'X-04-01-01', 'Y-05-01-01', 'Y-01-01-01', 'X-05-01-01', 'X-06-01-01', 'X-07-01-01', 'Y-01-02-01', 'X-02-02-01', 'Y-03-01-01', 'X-09-01-01']);
  assert.ok(E.comparar({ zona: 'empilhadeira', andar: 9 }, { zona: 'fora', andar: 1 }) < 0, 'o fora depois de tudo');
  assert.ok(E.comparar({ zona: 'mao', andar: 2 }, { zona: 'mao', andar: null }) < 0, 'sem andar depois');
  assert.strictEqual(E.comparar({ zona: 'mao', andar: 2, codigo: 'B' }, { zona: 'mao', andar: 2, codigo: 'B' }), 0); }

/* ═══ o galpão de verdade: a planta e as medidas salvas pela tela ═══ */
{ let g = E.doGalpao();
  assert.strictEqual(g.aviso, undefined);
  assert.deepStrictEqual(z0(g, 'A-02-01-01'), ['ouro', 1, false], 'o chão do 1º prédio da rua A');
  assert.deepStrictEqual(z0(g, 'A-20-01-01'), ['mao', 10, true], 'o chão do último prédio do lado par da rua A (10 de comprimento)');
  assert.deepStrictEqual([g.posicoes['A-02-03-01'].zona, g.posicoes['A-02-03-01'].alcance], ['empilhadeira', null], 'a rua A ainda sem as alturas do chão às longarinas');
  assert.strictEqual(g.posicoes['G-01-02-01'].zona, null, 'a estante sem medir');
  assert.strictEqual(g.posicoes['D-22-01-01'].tipo, 'estante', 'o D-22 é estante na rua de porta-palete');
  assert.strictEqual(g.posicoes['J-13-01-01'].defeito, true, 'o J-13 é área de defeito');
  /* a equipe mede: a bandeja e a longarina passam a ter zona */
  assert.ok(GM.salvar({ codigo: 'G-01', mudancas: [{ campo: 'altura', nivel: 1, valor: '8' }, { campo: 'altura', nivel: 2, valor: '55' }, { campo: 'altura', nivel: 4, valor: '185' }] }, 'adriano', Date.now()).ok);
  assert.ok(GM.salvar({ codigo: 'A-02', mudancas: [{ campo: 'altura', nivel: 2, valor: '150' }, { campo: 'altura', nivel: 6, valor: '545' }] }, 'adriano', Date.now()).ok);
  g = E.doGalpao();
  assert.deepStrictEqual(['G-01-01-01', 'G-01-02-01', 'G-01-03-01', 'G-01-04-01'].map((c) => g.posicoes[c].zona), ['mao', 'ouro', null, 'escada']);
  assert.deepStrictEqual(['A-02-02-01', 'A-02-06-02'].map((c) => [g.posicoes[c].zona, g.posicoes[c].alcance]), [['empilhadeira', true], ['fora', false]]);
  /* o arquivo das medidas que não lê: o ponto de partida, com o aviso */
  fs.writeFileSync(process.env.GALPAO_MEDIDAS_FILE, '{ quebrado');
  g = E.doGalpao();
  assert.ok(/salvar está travado/.test(g.aviso), g.aviso);
  assert.strictEqual(g.posicoes['G-01-02-01'].zona, null, 'sem o arquivo, sem a medida da tela');
  assert.strictEqual(Object.keys(g.posicoes).length, Object.values(P.totais().porRua).reduce((s, n) => s + n, 0), 'todas as posições da planta'); }
function z0(g, c) { return [g.posicoes[c].zona, g.posicoes[c].andar, g.posicoes[c].fundo]; }

_fim = true;
console.log('ok — 🟢 o esforço de cada posição: a zona pela altura real (a estante pelo topo da bandeja; o chão do porta-palete na frente ou no fundo; o aéreo sempre 🔴; acima de 530 cm, fora; sem medida, sem zona ou alcance não sabido), o andar e o fundo da rua, a chapa, a área de defeito sem custo, a ordem de menos esforço e o galpão de verdade');
