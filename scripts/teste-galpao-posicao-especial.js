'use strict';
/* scripts/teste-galpao-posicao-especial.js — 22/12/2026 — A POSIÇÃO ESPECIAL: o C-00 (a madeira no chão).
   O dono: "Nesse C-00 a gente tá usando umas caixas grandes e volumosas, pq como só tem 1 nível, precisa ser caixa forte grande e produto
   repetido, no máximo uns 3 diferentes só nesse lugar. entende? Coisa fácil, grande e leve, com caixa boa." … "C-00 é especial, então é por
   aí mm, tem q ter tratamento diferente."
   Quem escolhe o que vai pro C-00 é a EQUIPE. Com o código de PRODUÇÃO:
     A  a marca (lib/galpao-esforco): só a posição do prédio avulso é `avulso`;
     B  a casa (lib/galpao-casa): o C-00 nunca é casa de separação — nem escolhida, nem fixada;
     C  o onde guardar (lib/galpao-guardar-onde): nunca sugerido sozinho; com o produto JÁ LÁ, sim (mais do mesmo) — mesmo com outro
        produto junto e em qualquer zona pedida; o plano (encher) segue a mesma regra;
     D  o 🧩 juntar e a 🔁 troca (lib/checkout/rotas-galpao-local › galpaoDasDuas): a posição fica fora dos dois lados. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pos-especial-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const E = require('../lib/galpao-esforco');
const C = require('../lib/galpao-casa');
const W = require('../lib/galpao-guardar-onde');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!c && !_fim) { console.error('✗ teste-galpao-posicao-especial: terminou sem chegar ao fim'); process.exitCode = 1; } });

/* ═══ A — a marca ═══ */
const g = E.doGalpao();
assert.deepStrictEqual(Object.keys(g.posicoes).filter((c) => g.posicoes[c].avulso), ['C-00-01-01'], 'só o C-00-01-01 é a posição especial');
assert.deepStrictEqual([g.posicoes['C-00-01-01'].avulso, g.posicoes['C-00-01-01'].tipo, 'avulso' in g.posicoes['C-01-01-01']], [true, 'palete', false]);
assert.ok(C.ZONAS_CASA.indexOf(g.posicoes['C-00-01-01'].zona) >= 0 && W.ZONAS_BAIXO.indexOf(g.posicoes['C-00-01-01'].zona) >= 0, 'pela zona (no chão) ela SERIA casa e lugar de solta — é a marca que tira: ' + g.posicoes['C-00-01-01'].zona);
/* as posições de verdade em volta: o C-00 e as do C-01 */
const POS = { 'C-00-01-01': g.posicoes['C-00-01-01'], 'C-01-01-01': g.posicoes['C-01-01-01'], 'C-01-01-02': g.posicoes['C-01-01-02'], 'C-01-04-01': Object.assign({}, g.posicoes['C-01-04-01'], { zona: 'empilhadeira' }) };

/* ═══ B — a casa ═══ */
const pr = (o) => Object.assign({ classe: 'A', visitas_dia: 5, fluxo_cm3_dia: 100 }, o || {});
{ /* só o C-00 livre embaixo: o produto fica SEM casa (não vai pra ele) */
  let r = C.sugerir({ produtos: { X: pr() }, posicoes: { 'C-00-01-01': POS['C-00-01-01'] }, ocupacao: {} });
  assert.deepStrictEqual([r.casas.X, typeof r.sem_casa.X], [undefined, 'string'], 'o C-00 não é casa: ' + JSON.stringify(r).slice(0, 200));
  /* nem com o produto já contado lá (a equipe pôs o volume dele ali: continua reserva) */
  r = C.sugerir({ produtos: { X: pr() }, posicoes: { 'C-00-01-01': POS['C-00-01-01'] }, ocupacao: { 'C-00-01-01': ['X'] } });
  assert.strictEqual(r.casas.X, undefined, 'com ele já lá: também não');
  /* com o C-01 do lado: a casa é o C-01 */
  r = C.sugerir({ produtos: { X: pr() }, posicoes: POS, ocupacao: { 'C-00-01-01': ['X'] } });
  assert.ok(r.casas.X && /^C-01-01-0[12]$/.test(r.casas.X.codigo), 'a casa é no C-01: ' + JSON.stringify(r.casas.X));
  /* a casa FIXADA pelo admin no C-00 não vale — dita — e o produto volta pra sugestão */
  const parte = { id: 'good', nome: 'GOOD', corpo: { ok: true, inventario_terminado: true, produtos: { X: pr() }, ocupacao: {}, caixas: {}, fixas: { X: { codigo: 'C-00-01-01', por: 'diego', em: '2026-12-22T10:00:00.000Z' } } } };
  const j = C.juntar([parte], { posicoes: POS });
  const x = j.casas.find((c) => c.sku === 'X') || (j.sem_casa || []).find((c) => c.sku === 'X');
  assert.deepStrictEqual([x.fixa, x.fixa_nao_vale, x.codigo !== 'C-00-01-01'], [undefined, 'a casa fixada C-00-01-01 é a posição especial de volume (não é casa de separação): vale a sugestão', true], JSON.stringify(x)); }

/* ═══ C — o onde guardar ═══ */
const EU = { empresa: 'good', sku: 'PUFE' };
const lug = (o) => W.lugares(Object.assign({ parte: 'solta', pecas: 4, por_caixa: null, classe: 'B', tem_casa: false, casa: null, posicoes: POS, ocupacao: {}, casasDeOutros: [], eu: EU, livre: () => 50 }, o));
const cods = (r) => r.sugestoes.map((s) => s.codigo);
{ /* vazio: nunca sugerido — nem sendo a única posição */
  assert.ok(cods(lug()).length > 0 && cods(lug()).indexOf('C-00-01-01') < 0, 'a solta vai pro C-01; o C-00 vazio não entra: ' + cods(lug()));
  let r = lug({ posicoes: { 'C-00-01-01': POS['C-00-01-01'] } });
  assert.deepStrictEqual([cods(r), r.avisos], [[], ['nenhuma posição 🟢/🟡 livre pra peça solta']], 'só ele livre: nada sugerido (dito)');
  /* com OUTRO produto lá: também não */
  r = lug({ ocupacao: { 'C-00-01-01': [{ empresa: 'good', sku: 'OUTRO', qtd: 5, master: false }] } });
  assert.ok(cods(r).indexOf('C-00-01-01') < 0, 'com outro produto lá: não');
  /* com ELE já lá: entra, e na frente (o mesmo produto) */
  r = lug({ ocupacao: { 'C-00-01-01': [{ empresa: 'good', sku: 'PUFE', qtd: 6, master: false }] } });
  assert.strictEqual(cods(r)[0], 'C-00-01-01', 'mais do mesmo: o C-00 primeiro — ' + cods(r));
  /* …mesmo dividindo com mais dois (ali convivem até uns 3) — num porta-palete comum, um produto a mais já tira a posição */
  const tres = [{ empresa: 'good', sku: 'PUFE', qtd: 6, master: false }, { empresa: 'good', sku: 'B', qtd: 2, master: false }, { empresa: 'girassol', sku: 'C', qtd: 2, master: false }];
  r = lug({ ocupacao: { 'C-00-01-01': tres } });
  assert.strictEqual(cods(r)[0], 'C-00-01-01', 'com mais dois produtos junto: entra');
  r = lug({ ocupacao: { 'C-01-01-01': tres } });
  assert.ok(cods(r).indexOf('C-01-01-01') < 0, 'o porta-palete comum com outro produto: continua fora');
  /* o mesmo SKU da OUTRA empresa não é "ele" */
  r = lug({ ocupacao: { 'C-00-01-01': [{ empresa: 'girassol', sku: 'PUFE', qtd: 6, master: false }] } });
  assert.ok(cods(r).indexOf('C-00-01-01') < 0, 'o PUFE da outra empresa não abre a posição');
  /* a caixa fechada (a reserva vai no ALTO): com as caixas dele já no C-00, ele entra mesmo sendo no chão */
  const res = (o) => lug(Object.assign({ parte: 'reserva', pecas: 20, por_caixa: 10, classe: 'C' }, o));
  assert.deepStrictEqual(cods(res()), ['C-01-04-01'], 'a reserva sem ele lá: só o alto');
  r = res({ ocupacao: { 'C-00-01-01': [{ empresa: 'good', sku: 'PUFE', qtd: 30, master: true, por_caixa: 10 }] } });
  assert.deepStrictEqual(cods(r), ['C-00-01-01', 'C-01-04-01'], 'com as caixas dele no C-00: o C-00 primeiro, o alto depois');
  /* o que já está lá em OUTRA forma (solta × caixa fechada) não abre — a regra de sempre */
  r = res({ ocupacao: { 'C-00-01-01': [{ empresa: 'good', sku: 'PUFE', qtd: 3, master: false }] } });
  assert.deepStrictEqual(cods(r), ['C-01-04-01'], 'a solta dele lá não chama a caixa fechada');
  /* cheio (não cabe mais nenhuma): fora */
  r = res({ ocupacao: { 'C-00-01-01': [{ empresa: 'good', sku: 'PUFE', qtd: 30, master: true, por_caixa: 10 }] }, livre: (c) => (c === 'C-00-01-01' ? 0 : 50) });
  assert.deepStrictEqual(cods(r), ['C-01-04-01'], 'sem lugar: não');
  /* o que o plano já deu a outro produto (`evitar`) vale pra ele também; e a casa de outro produto nunca */
  r = lug({ ocupacao: { 'C-00-01-01': [{ empresa: 'good', sku: 'PUFE', qtd: 6, master: false }] }, evitar: ['C-00-01-01'] });
  assert.ok(cods(r).indexOf('C-00-01-01') < 0);
  /* o plano (encher) com o C-00 na frente: enche o que cabe nele e o resto na próxima */
  r = lug({ pecas: 12, ocupacao: { 'C-00-01-01': [{ empresa: 'good', sku: 'PUFE', qtd: 6, master: false }] }, livre: (c) => (c === 'C-00-01-01' ? 8 : 50), quantas: W.QUANTAS_PLANO });
  const e = W.encher(r.sugestoes, 12, null);
  assert.deepStrictEqual([e.posicoes[0].codigo, e.posicoes[0].pecas, e.posicoes.length, e.falta], ['C-00-01-01', 8, 2, 0], JSON.stringify(e)); }

/* ═══ D — o juntar e a troca: a posição fora dos dois lados (a rota) ═══ */
{ const rota = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-galpao-local.js'), 'utf8');
  const i = rota.indexOf('async function galpaoDasDuas('), f = rota.indexOf('const medidasErro = (g) =>', i);
  assert.ok(i > 0 && f > i, 'a leitura do galpão das duas existe');
  const bloco = rota.slice(i, f);
  assert.ok(bloco.includes("const especial = (c) => !!(mapa.posicoes[c] && mapa.posicoes[c].avulso === true);"), 'a rota lê a marca da posição');
  assert.ok(bloco.includes('if (!x || !x.endereco || ehDefeito(x.endereco) || especial(x.endereco)) continue;'), 'o que está no C-00 não entra no juntar nem na troca (ninguém tira de lá)');
  assert.ok(bloco.includes('mapa.posicoes[c].defeito !== true && !ehDefeito(c) && !especial(c)) posicoes[c] = mapa.posicoes[c];'), 'e o C-00 não é destino de nenhum dos dois'); }
_fim = true;
console.log('ok — a posição especial (o C-00): só ela tem a marca; nunca é casa (nem fixada); o onde guardar só com o produto já lá; o juntar e a troca não mexem nela');
