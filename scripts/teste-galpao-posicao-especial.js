'use strict';
/* scripts/teste-galpao-posicao-especial.js — 22/12/2026 — A POSIÇÃO ESPECIAL: o C-00 (a madeira no chão).
   O dono: "Nesse C-00 a gente tá usando umas caixas grandes e volumosas, pq como só tem 1 nível, precisa ser caixa forte grande e produto
   repetido, no máximo uns 3 diferentes só nesse lugar. entende? Coisa fácil, grande e leve, com caixa boa." … "C-00 é especial, então é por
   aí mm, tem q ter tratamento diferente."
   Quem escolhe o que vai pro C-00 é a EQUIPE. Com o código de PRODUÇÃO:
     A  a marca (lib/galpao-esforco): só a posição do prédio avulso é `avulso`;
     B  a casa (lib/galpao-casa): o C-00 nunca é casa de separação — nem escolhida, nem fixada;
     C  o onde guardar (lib/galpao-guardar-onde): com o produto JÁ LÁ, sim (mais do mesmo) — mesmo com outro produto junto e em qualquer
        zona pedida; o plano (encher) segue a mesma regra; o produto que NÃO combina com ela nunca é mandado pra lá;
     C2 a SUGESTÃO (o dono, depois: "algum sistema de sugestão e o funcionário aceita ou não. Senão o funcionário vai sempre esperar o
        sistema dizer e vai deixar lá vazio"): a caixa fechada grande, leve e repetida é sugerida pro C-00, em primeiro — enquanto ele
        tem menos de 3 produtos diferentes; o que não se sabe (sem medida, sem peso) não combina;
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
assert.deepStrictEqual(Object.keys(g.posicoes).filter((c) => g.posicoes[c].avulso && !g.posicoes[c].sala), ['C-00-01-01'], 'só o C-00-01-01 é a posição especial (as paredes do mezanino: scripts/teste-galpao-mezanino.js)');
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

/* ═══ C2 — a sugestão: o produto que combina com a posição de volume ═══ */
{ assert.deepStrictEqual([W.ESPECIAL_LITROS_MIN, W.ESPECIAL_KG_MAX, W.ESPECIAL_CAIXAS_MIN, W.ESPECIAL_PRODUTOS], [60, 15, 4, 3], 'o ponto de partida mostrado ao dono (22/12)');
  /* o pufe: caixa de 50 × 40 × 40 (80 litros), 8 kg, chegando 6 caixas de 10 */
  const vol = (o) => lug(Object.assign({ parte: 'reserva', pecas: 60, por_caixa: 10, classe: 'C', medida_caixa: { l: 50, a: 40, p: 40 }, kg_caixa: 8 }, o));
  let r = vol();
  assert.deepStrictEqual([cods(r), r.sugestoes[0].volume, /📦 posição de volume: caixa grande e leve, produto repetido/.test(r.sugestoes[0].porque), r.sugestoes[1].volume],
    [['C-00-01-01', 'C-01-04-01'], true, true, undefined], 'o C-00 vazio é a 1ª sugestão pro que combina: ' + JSON.stringify(r.sugestoes[0]));
  /* no limite de cada régua: 60 litros, 15 kg, 4 caixas */
  assert.strictEqual(cods(vol({ medida_caixa: { l: 40, a: 40, p: 37.5 }, kg_caixa: 15, pecas: 40 }))[0], 'C-00-01-01', 'no limite: combina');
  /* o que NÃO combina — cada régua sozinha tira */
  const fora = (o, porque) => assert.deepStrictEqual(cods(vol(o)), ['C-01-04-01'], porque);
  fora({ medida_caixa: { l: 30, a: 30, p: 30 } }, 'a caixa pequena (27 litros)');
  fora({ medida_caixa: { l: 40, a: 40, p: 37 } }, 'um fio abaixo dos 60 litros');
  fora({ kg_caixa: 15.1 }, 'a caixa pesada');
  fora({ pecas: 30 }, 'só 3 caixas chegando (não é o "repetido")');
  fora({ medida_caixa: null }, 'a caixa sem medida: não se sabe se é grande');
  fora({ medida_caixa: { l: 50, a: 40 } }, 'a medida incompleta');
  fora({ kg_caixa: null }, 'a caixa sem peso: não se sabe se é leve');
  fora({ kg_caixa: 0 }, 'o peso zero é "não sei"');
  assert.ok(cods(vol({ parte: 'solta', pecas: 60 })).indexOf('C-00-01-01') < 0, 'a peça solta nunca (só caixa fechada)');
  /* quantos produtos diferentes já estão lá: até 2, ainda cabe um; com 3, não */
  const cx = (empresa, sku) => ({ empresa, sku, qtd: 10, master: true, por_caixa: 5 });
  r = vol({ ocupacao: { 'C-00-01-01': [cx('good', 'A'), cx('girassol', 'B')] } });
  assert.strictEqual(cods(r)[0], 'C-00-01-01', 'com 2 produtos lá: ainda é sugerido (seria o 3º)');
  r = vol({ ocupacao: { 'C-00-01-01': [cx('good', 'A'), cx('girassol', 'B'), cx('good', 'C')] } });
  assert.deepStrictEqual(cods(r), ['C-01-04-01'], 'com 3 produtos lá: não (seria o 4º)');
  /* o mesmo produto em duas linhas conta uma vez; o mesmo código nas duas empresas são dois */
  r = vol({ ocupacao: { 'C-00-01-01': [cx('good', 'A'), cx('good', 'A'), cx('girassol', 'B')] } });
  assert.strictEqual(cods(r)[0], 'C-00-01-01', '2 diferentes em 3 linhas');
  r = vol({ ocupacao: { 'C-00-01-01': [cx('good', 'A'), cx('girassol', 'A'), cx('good', 'B')] } });
  assert.deepStrictEqual(cods(r), ['C-01-04-01'], 'o A de cada empresa é um produto: 3');
  /* a posição que já tem ELE continua na frente (mais do mesmo) — e não leva a marca de sugestão de volume */
  r = vol({ ocupacao: { 'C-00-01-01': [{ empresa: 'good', sku: 'PUFE', qtd: 30, master: true, por_caixa: 10 }], 'C-01-04-01': [] } });
  assert.deepStrictEqual([cods(r)[0], r.sugestoes[0].volume, /completa a posição que já tem 30/.test(r.sugestoes[0].porque)], ['C-00-01-01', undefined, true]);
  /* sem lugar pra nenhuma caixa, o evitar do plano e a casa de outro produto: as travas de sempre valem */
  fora({ livre: (c) => (c === 'C-00-01-01' ? 0 : 500) }, 'não cabe nem uma caixa');
  fora({ evitar: ['C-00-01-01'] }, 'já dada a outro produto do plano');
  /* (Codex #1477) SEM posição no alto: o C-00 na lista não tira as do chão — elas entram como sempre (e ele aparece uma vez só) */
  { const semAlto = { 'C-00-01-01': POS['C-00-01-01'], 'C-01-01-01': POS['C-01-01-01'], 'C-01-01-02': POS['C-01-01-02'] };
    r = vol({ posicoes: semAlto });
    assert.deepStrictEqual([cods(r), r.avisos, r.sugestoes.map((x) => x.no_chao)], [['C-00-01-01', 'C-01-01-01', 'C-01-01-02'], ['nenhuma posição no alto com lugar: a reserva vai no chão'], [true, true, true]], JSON.stringify(r).slice(0, 300));
    /* o caso do Codex: o C-00 dividido (o que cabe ali não se sabe) — o plano enche a posição comum do chão, nada fica sem lugar */
    const dois = [cx('good', 'A'), cx('girassol', 'B')];
    r = vol({ posicoes: semAlto, ocupacao: { 'C-00-01-01': dois }, livre: (c) => (c === 'C-00-01-01' ? null : 500), quantas: W.QUANTAS_PLANO });
    const pl = W.encher(r.sugestoes, 60, 10);
    assert.deepStrictEqual([cods(r)[0], r.sugestoes[0].sem_medida, pl.posicoes.map((x) => [x.codigo, x.pecas]), pl.falta], ['C-00-01-01', true, [['C-01-01-01', 60]], 0], 'o C-00 continua sugerido (confira se cabe) e o plano vai no chão comum: ' + JSON.stringify(pl));
    /* e com o produto JÁ no C-00 (mais do mesmo), o mesmo */
    r = vol({ posicoes: semAlto, ocupacao: { 'C-00-01-01': [{ empresa: 'good', sku: 'PUFE', qtd: 30, master: true, por_caixa: 10 }] } });
    assert.deepStrictEqual(cods(r), ['C-00-01-01', 'C-01-01-01', 'C-01-01-02']);
    /* só o C-00 no galpão inteiro: ele, sem "vai no chão" (não há outra) */
    r = vol({ posicoes: { 'C-00-01-01': POS['C-00-01-01'] } });
    assert.deepStrictEqual([cods(r), r.avisos, r.sugestoes[0].no_chao], [['C-00-01-01'], [], undefined]);
    /* com posição no alto, nada do chão entra (a regra de sempre) */
    assert.deepStrictEqual(cods(vol()), ['C-00-01-01', 'C-01-04-01']); }
  /* o plano (encher): enche o C-00 com o que cabe e o resto vai pro alto */
  r = vol({ livre: (c) => (c === 'C-00-01-01' ? 40 : 500), quantas: W.QUANTAS_PLANO });
  const e = W.encher(r.sugestoes, 60, 10);
  assert.deepStrictEqual(e.posicoes.map((x) => [x.codigo, x.pecas, x.caixas]).concat([[e.falta]]), [['C-00-01-01', 40, 4], ['C-01-04-01', 20, 2], [0]], JSON.stringify(e)); }

/* ═══ D — o juntar e a troca: a posição fora dos dois lados (a rota) ═══ */
{ const rota = fs.readFileSync(path.join(__dirname, '..', 'lib', 'checkout', 'rotas-galpao-local.js'), 'utf8');
  const i = rota.indexOf('async function galpaoDasDuas('), f = rota.indexOf('const medidasErro = (g) =>', i);
  assert.ok(i > 0 && f > i, 'a leitura do galpão das duas existe');
  const bloco = rota.slice(i, f);
  assert.ok(bloco.includes("const especial = (c) => !!(mapa.posicoes[c] && mapa.posicoes[c].avulso === true);"), 'a rota lê a marca da posição');
  assert.ok(bloco.includes('if (!x || !x.endereco || ehDefeito(x.endereco) || especial(x.endereco)) continue;'), 'o que está no C-00 não entra no juntar nem na troca (ninguém tira de lá)');
  assert.ok(bloco.includes('mapa.posicoes[c].defeito !== true && !ehDefeito(c) && !especial(c)) posicoes[c] = mapa.posicoes[c];'), 'e o C-00 não é destino de nenhum dos dois'); }
_fim = true;
console.log('ok — a posição especial (o C-00): só ela tem a marca; nunca é casa (nem fixada); o onde guardar com o produto já lá ou com o que combina (caixa grande, leve, repetida, até 3 produtos); o juntar e a troca não mexem nela');
