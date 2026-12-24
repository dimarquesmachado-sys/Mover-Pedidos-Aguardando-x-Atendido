'use strict';
/* scripts/teste-galpao-mezanino.js — 24/12/2026 — O MEZANINO VIROU ESTOQUE (a rua MZ: uma posição por parede).
   O dono: "pegamos um espacinho do mezanino e colocamos caixas … É uma sala só, sem rua … sem prateleira ou estante, só encostamos as
   caixas na parede" → "MZ-01: parede do lado do J · MZ-02: parede do fundo · MZ-03: parede do lado do C … perfeito assim".
   A  a planta e o endereço: 3 posições, a etiqueta lê; a parede acrescentada pelo painel também é do mezanino;
   B  o esforço: precisa subir (🟠) — nunca "embaixo", com ou sem medida;
   C  a sugestão: nunca pra produto novo (nem o de caixa grande e leve), nunca peça solta; mais do que JÁ está lá, sim;
   D  a casa de separação: nunca;
   E  as medidas: largura, fundo e altura da parede — a conta do que cabe é a dela, não a do palete;
   F  o limite de 3 produtos é do C-00: a parede não avisa; o peso por palete não vale nela;
   G  o desenho e os nomes na tela: "mezanino", sem "porta-palete" nem "1 palete". */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-mezanino-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const P = require('../lib/galpao-planta');
const G = require('../lib/galpao-enderecos');
const E = require('../lib/galpao-esforco');
const W = require('../lib/galpao-guardar-onde');
const C = require('../lib/galpao-casa');
const MED = require('../lib/galpao-medidas');
const PAL = require('../lib/galpao-palete');
const GE = require('../lib/galpao-estoque');
const MAPA = require('../lib/checkout/painel/mapa-galpao');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!c && !_fim) { console.error('✗ teste-galpao-mezanino: terminou sem chegar ao fim'); process.exitCode = 1; } });
const AG = Date.UTC(2026, 11, 24, 15);

/* ═══ A ═══ */
assert.deepStrictEqual(P.predio('MZ-01'), { codigo: 'MZ-01', rua: 'MZ', predio: 1, lado: 'impar', tipo: 'palete', niveis: 1, aptos: 1, posicoes: 1, avulso: true, sala: true });
const cods = P.enderecosDosPredios(['MZ-01', 'MZ-02', 'MZ-03']).enderecos.map((e) => e.codigo);
assert.deepStrictEqual(cods, ['MZ-01-01-01', 'MZ-02-01-01', 'MZ-03-01-01']);
assert.deepStrictEqual([G.ler('mz-2-1-1').codigo, G.ler('LOC-MZ-03-01-01').codigo, G.ler('LOC-MZ010101').codigo], ['MZ-02-01-01', 'MZ-03-01-01', 'MZ-01-01-01'], 'digitado e as etiquetas');
{ const r = P.mudar({ acao: 'novo', rua: 'MZ', lado: 'par', niveis: 1, aptos: 1 }, 'chefe', AG);
  assert.ok(r.ok, JSON.stringify(r)); }
assert.deepStrictEqual([P.predio('MZ-04').sala, P.predio('MZ-04').avulso, P.predio('A-01').sala], [true, true, undefined], 'mais uma parede, pelo painel');
assert.ok(P.mudar({ acao: 'tirar', codigo: 'MZ-04' }, 'chefe', AG + 1).ok);

/* ═══ B ═══ */
const pos = E.doGalpao().posicoes;
for (const c of cods) assert.deepStrictEqual([pos[c].zona, pos[c].sala, pos[c].avulso, pos[c].motivo], ['escada', true, true, 'no mezanino: precisa subir'], c);

/* ═══ C ═══ */
const eu = { empresa: 'g', sku: 'X' }, posicoes = { 'MZ-01-01-01': pos['MZ-01-01-01'], 'MZ-02-01-01': pos['MZ-02-01-01'] };
const lug = (o) => W.lugares(Object.assign({ parte: 'reserva', classe: 'C', pecas: 80, por_caixa: 10, kg_caixa: 5, medida_caixa: { l: 50, a: 50, p: 50 }, eu, posicoes, ocupacao: {}, livre: () => null }, o));
assert.deepStrictEqual(lug().sugestoes, [], 'o volumoso, leve e repetido que o C-00 recebe não é mandado pro mezanino');
assert.deepStrictEqual(lug({ posicoes: { 'C-00-01-01': pos['C-00-01-01'] } }).sugestoes.map((s) => s.codigo), ['C-00-01-01'], 'o cenário: no C-00 ele combina');
const la = { 'MZ-02-01-01': [{ empresa: 'g', sku: 'X', qtd: 20, master: true, por_caixa: 10 }, { empresa: 'g', sku: 'Y', qtd: 5 }, { empresa: 'good', sku: 'Z', qtd: 5 }, { empresa: 'good', sku: 'K', qtd: 5 }] };
assert.deepStrictEqual(lug({ ocupacao: la }).sugestoes.map((s) => s.codigo), ['MZ-02-01-01'], 'mais do que já está lá, mesmo com outros produtos na parede');
assert.deepStrictEqual(lug({ parte: 'solta', pecas: 3 }).sugestoes, [], 'peça solta: não');
/* o Codex (#1679): a regra da zona vale lá mesmo com o produto já na parede */
{ const solto = { 'MZ-02-01-01': [{ empresa: 'g', sku: 'X', qtd: 6 }] };
  assert.deepStrictEqual(lug({ parte: 'solta', pecas: 3, ocupacao: solto }).sugestoes, [], 'peça solta que já está lá: mais solta não sobe');
  assert.deepStrictEqual(lug({ ocupacao: la, classe: 'A', tem_casa: false }).sugestoes, [], 'o que vende e não tem casa: vai todo embaixo');
  assert.deepStrictEqual(lug({ ocupacao: la, classe: 'A', tem_casa: true }).sugestoes.map((x) => x.codigo), ['MZ-02-01-01'], 'com casa, a reserva sobe'); }

/* ═══ D ═══ */
assert.strictEqual(C.sugerir({ produtos: { X: { classe: 'A', visitas_dia: 5, fluxo_cm3_dia: 100 } }, posicoes, ocupacao: { 'MZ-01-01-01': ['X'] } }).casas.X, undefined, 'não é casa de separação');

/* ═══ E ═══ */
{ let m = MED.todas().medidas['MZ-01'];
  assert.deepStrictEqual([m.situacao, m.total, m.sala, MED.camposDe(P.predio('MZ-01')).map((c) => c.campo)], ['vazio', 3, true, ['vao', 'prof', 'folga']]);
  assert.strictEqual(PAL.capacidade(m, m.niveis_med[0], { l: 50, a: 50, p: 50 }).caixas, null, 'sem medir: sem número');
  const r = MED.salvar({ codigo: 'MZ-01', mudancas: [{ campo: 'vao', valor: '400' }, { campo: 'prof', valor: '100' }, { campo: 'folga', valor: '200' }] }, 'lucas', AG);
  assert.ok(r.ok, JSON.stringify(r));
  m = MED.todas().medidas['MZ-01'];
  assert.deepStrictEqual([m.situacao, PAL.capacidade(m, m.niveis_med[0], { l: 50, a: 50, p: 50 }).caixas], ['completo', 8 * 2 * 4], '4 m de parede × 1 m de fundo × 2 m de altura');
  assert.strictEqual(E.doGalpao().posicoes['MZ-01-01-01'].zona, 'escada', 'medida ou não, continua precisando subir'); }

/* ═══ G ═══ */
{ const html = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'painel', 'planta-galpao.html'), 'utf8');
  for (const c of ['MZ-01', 'MZ-02', 'MZ-03']) { const rot = (new RegExp('data-rotulo="' + c + '">(.*?)</div>').exec(html) || [])[1]; assert.strictEqual(MAPA.rotuloHtml(rot, P.predio(c)), rot, c + ': o rótulo não ganha "1 palete"'); }
  const lista = MAPA.html(P.ruas(), []), mz = lista.slice(lista.indexOf('RUA MZ'));
  assert.ok(/^RUA MZ<\/b><span>mezanino · 3 posições/.test(mz), mz.slice(0, 120)); }

/* ═══ F ═══ */
(async () => {
  G.registrar(P.enderecosDosPredios(['MZ-01', 'C-00']).enderecos, 'x');
  const est = GE.criar({ arquivo: path.join(tmp, 'galpao-estoque.json') });
  for (const e of ['MZ-01-01-01', 'C-00-01-01']) for (const s of ['A1', 'A2', 'A3', 'A4']) assert.ok(est.definir({ endereco: e, sku: s, qtd: 2, master: false, quem: 'x', agora: AG }).ok);
  const h = R.criar({ prefixo: '/g', marca: require('../girassol-backup-offline/painel-marca.js'), CACHE_DIR: tmp, empresaId: 'g', empresaNome: 'G', readJson: (f, d) => d, MANIFEST_FILE: path.join(tmp, 'm.json'), CONFERIDOS_FILE: path.join(tmp, 'c.json'),
    readBody: async (q) => q.corpo, validarSessao: () => ({ nome: 'x' }), souAdmin: () => false, json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0, blingGet: async () => ({ ok: false, status: 404 }),
    ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: () => false, vizinha: () => null });
  const ver = async (c) => { const res = {}; await h({ headers: { cookie: 'x' } }, res, new URL('http://x/g/localizacao-ver?codigo=' + c), 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.o)); return res.o; };
  const mz = await ver('MZ-01-01-01'), c0 = await ver('C-00-01-01');
  assert.deepStrictEqual([mz.itens.length, mz.especial || null, c0.especial && c0.especial.limite], [4, null, 3], 'o "N de 3" é só do C-00');
  assert.strictEqual(require('../lib/galpao-peso-trava').chaveDa('MZ-01-01-01'), null, 'sem limite por palete na parede');
  _fim = true;
  console.log('ok — o mezanino (MZ-01, MZ-02, MZ-03): a planta, a etiqueta, o esforço, a sugestão, a casa e as medidas da parede');
})().catch((e) => { console.error(e); process.exit(1); });
