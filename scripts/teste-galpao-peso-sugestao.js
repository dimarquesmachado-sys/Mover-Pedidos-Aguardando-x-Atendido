'use strict';
/* scripts/teste-galpao-peso-sugestao.js — ⚖️ A SUGESTÃO RESPEITA O LIMITE DE PESO (24/12/2026 — passo 6h3 do
   docs/NORTE-ESTOQUE-INTELIGENTE.md): "as sugestões deixam de oferecer a posição que passaria". Com o código de produção:
   A. lib/galpao-peso-trava › pecasQueCabem: quantas peças ainda entram na unidade (o palete; a bandeja inteira) — e o que ela diz é o
      que a trava (conferir) faz: a última que cabe passa, uma a mais é recusada; o que não se sabe não tira nada.
   B. lib/galpao-guardar-onde: a casa (dividir), a posição (lugares) e o plano (encher) com o limite.
   C. a rota GET /localizacao-guardar-onde: o peso do que já está lá das DUAS empresas, os limites do painel, a casa e o plano. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'galpao-peso-sugestao-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
const T = require('../lib/galpao-peso-trava');
const W = require('../lib/galpao-guardar-onde');
const PL = require('../lib/galpao-planta');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const GI = require('../lib/galpao-giro');
const GFIX = require('../lib/galpao-casas-fixas');
const R = require('../lib/checkout/rotas-galpao-local');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!_fim && c === 0) { console.error('FALHOU: parou no meio'); process.exitCode = 1; } });

/* ═══ A — quantas peças ainda entram ═══ */
{ const A02 = PL.predio('A-02');
  const q = (itens, kg, codigo) => T.pecasQueCabem({ predio: A02, codigo: codigo || 'A-02-02-01', itensDe: (c) => itens[c] || [], kg });
  assert.deepStrictEqual(q({}, 10), { max: 130, chave: 'A-02-02-01' }, 'o nível 02: 1.300 kg');
  const cheio = { 'A-02-02-01': [{ qtd: 100, kg: 5 }, { qtd: 50, kg: 10 }] };
  assert.deepStrictEqual(q(cheio, 7), { max: 42, chave: 'A-02-02-01' }, '300 kg livres ÷ 7');
  /* a trava concorda: 42 passa, 43 não */
  const lim = T.unidade(A02, 'A-02-02-01').limite, cf = (n) => T.conferir({ limite: lim, itens: cheio['A-02-02-01'], entra: { qtd: n, kg: 7 } }).passa;
  assert.deepStrictEqual([cf(42), cf(43)], [true, false]);
  assert.strictEqual(q({}, 0.1).max, 13000, 'a conta decimal não perde a última peça');
  assert.strictEqual(q({}, 10, 'A-02-01-01'), null, 'o chão: sem limite');
  assert.strictEqual(q(cheio, null), null, 'a peça sem peso: não se sabe');
  assert.deepStrictEqual(q({ 'A-02-02-01': [{ qtd: 200, kg: 7 }] }, null), { max: 0, chave: 'A-02-02-01' }, 'a que já passou recusa qualquer uma — até a sem peso');
  assert.strictEqual(q({ 'A-02-02-01': [{ qtd: 999 }, { qtd: 10, kg: 100 }] }, 10).max, 30, 'o item sem peso não tira nada (só o que se sabe)');
  assert.strictEqual(T.pecasQueCabem({ predio: A02, codigo: 'A-02-02-01', limites: { palete: { 2: 500, 3: 900, 4: 800, 5: 700, alto: 600 }, bandeja: 50 }, itensDe: () => [], kg: 10 }).max, 50, 'os limites do painel');
  assert.strictEqual(T.pecasQueCabem({ predio: null, codigo: 'A-02-02-01', itensDe: () => [], kg: 10 }), null);
  /* a bandeja da estante é UMA pros lugares dela: 50 kg somados */
  const est = { codigo: 'G-03', tipo: 'estante', niveis: 5, aptos: 2 }, cods = T.unidade(est, 'G-03-02-01').codigos;
  const b = T.pecasQueCabem({ predio: est, codigo: 'G-03-02-01', itensDe: (c) => (c === cods[cods.length - 1] ? [{ qtd: 4, kg: 10 }] : []), kg: 2 });
  assert.strictEqual(T.pecasQueCabem({ predio: est, codigo: 'G-03-02-01', itensDe: (c) => (c === cods[0] ? [{ qtd: 499, kg: 0.1 }] : []), kg: 0.1 }).max, 1, '499 × 0,1: a última ainda cabe (a mesma folga da trava)');
  assert.deepStrictEqual(b, { max: 5, chave: 'G-03-02' }, '50 − 40 = 10 kg'); }

/* ═══ B — a conta do onde guardar ═══ */
{ const casa = (x) => Object.assign({ codigo: 'J-01-02-01', tem: 0, alvo: 100, minimo: 10, capacidade: 100, tipo: 'estante' }, x);
  const dv = (chegam, por_caixa, c) => W.dividir({ classe: 'A', chegam, por_caixa, casa: casa(c) });
  let r = dv(9, null, { cabe_peso: 4 });
  assert.deepStrictEqual([r.casa.pecas, r.solta.pecas, r.avisos], [4, 5, ['pelo limite de peso, na casa J-01-02-01 só cabem mais 4 peças']]);
  r = dv(9, null, { cabe_peso: 0 });
  assert.deepStrictEqual([r.casa.pecas, r.solta.pecas, r.avisos], [0, 9, ['pelo limite de peso, na casa J-01-02-01 não cabe mais nenhuma peça']]);
  r = dv(9, null, { cabe_peso: 9 });
  assert.deepStrictEqual([r.casa.pecas, r.avisos], [9, []], 'cabe tudo: sem aviso');
  r = dv(9, null, { cabe_peso: 6, capacidade: 5 });
  assert.deepStrictEqual([r.casa.pecas, r.avisos], [5, []], 'quem segura é o lugar, não o peso');
  r = dv(35, 10, { cabe_peso: 25, tem: 2 });
  assert.deepStrictEqual([r.casa, r.reserva.caixas, r.avisos], [{ codigo: 'J-01-02-01', pecas: 25, soltas: 5, caixas_abertas: 2 }, 1, ['pelo limite de peso, na casa J-01-02-01 só cabem mais 25 peças']], 'a caixa só abre inteira; o que a casa já tinha não conta de novo');
  assert.deepStrictEqual(dv(9, null, { cabe_peso: 3, capacidade: null }).casa.pecas, 3, 'sem a medida, o peso ainda segura');
  assert.deepStrictEqual(dv(9, null, {}).casa.pecas, 9, 'sem o limite: como sempre');

  const POS = {}; for (const c of ['A-01-02-01', 'A-02-02-01', 'A-03-02-01']) POS[c] = { rua: 'A', nivel: 2, tipo: 'palete', zona: 'empilhadeira', andar: Number(c.slice(2, 4)) };
  const lug = (pesos, x) => W.lugares(Object.assign({ parte: 'reserva', pecas: 100, por_caixa: 10, classe: 'C', eu: { empresa: 'g', sku: 'D' }, posicoes: POS, ocupacao: {}, livre: () => 200,
    peso: (c) => (c in pesos ? { max: pesos[c], chave: c } : null) }, x));
  r = lug({ 'A-01-02-01': 9, 'A-02-02-01': 47 });
  assert.deepStrictEqual(r.sugestoes.map((s) => [s.codigo, s.cabe_mais, s.cobre]), [['A-03-02-01', 200, true], ['A-02-02-01', 40, false]], 'a que não aguenta nem uma caixa sai; a que aguenta parte, em caixas inteiras');
  assert.ok(/: o resto vai em outra \(limite de peso\)$/.test(r.sugestoes[1].porque) && !/peso/.test(r.sugestoes[0].porque), r.sugestoes[1].porque);
  r = lug({ 'A-01-02-01': 0 }, { ocupacao: { 'A-01-02-01': [{ empresa: 'g', sku: 'D', qtd: 20, master: true, por_caixa: 10 }] } });
  assert.deepStrictEqual(r.onde_esta, [{ codigo: 'A-01-02-01', qtd: 20, motivo: 'pelo limite de peso, não cabe mais nenhuma caixa lá' }], 'onde ele já está: o porquê, dito');
  r = lug({ 'A-01-02-01': 30, 'A-02-02-01': 30, 'A-03-02-01': 500 }, { livre: () => null });
  assert.deepStrictEqual(r.sugestoes.map((s) => [s.cabe_mais, / \(pelo limite de peso, no máximo 30\)$/.test(s.porque)]), [[null, true], [null, true], [null, false]], 'sem a medida: continua "confira", com o teto do peso');
  assert.strictEqual(lug({}, { peso: () => { throw new Error('x'); } }).sugestoes.length, 3, 'a conta que falhou não esconde posição');
  /* o plano: dois lugares da MESMA bandeja dividem o que ainda entra */
  const s = (codigo, cabe, chave, max) => ({ codigo, zona: 'mao', cabe_mais: cabe, peso: { chave, max } });
  assert.deepStrictEqual(W.encher([s('J-01-02-01', 8, 'J-01-02', 10), s('J-01-02-02', 8, 'J-01-02', 10), s('J-01-03-01', 8, 'J-01-03', 10)], 12, null),
    { posicoes: [{ codigo: 'J-01-02-01', zona: 'mao', pecas: 8 }, { codigo: 'J-01-02-02', zona: 'mao', pecas: 2 }, { codigo: 'J-01-03-01', zona: 'mao', pecas: 2 }], falta: 0 }); }

/* ═══ C — a rota ═══ */
const defeitos = new Set();
(async () => {
  let AG = Date.UTC(2026, 11, 24, 15, 0, 0);
  const agora = () => (AG += 1000), ok = (r) => { assert.ok(r && r.ok, JSON.stringify(r).slice(0, 300)); return r; };
  G.registrar(G.gerarFaixa({ tipo: 'palete', rua: 'A', predioDe: 2, predioAte: 3, nivelDe: 1, nivelAte: 3, aptos: 2 }).enderecos, 'x');
  const CX = { l: 30, a: 20, p: 20 }, gira = path.join(tmp, 'girassol'), good = path.join(tmp, 'good');
  const eg = GE.criar({ arquivo: path.join(gira, 'galpao-estoque.json') }), eo = GE.criar({ arquivo: path.join(good, 'galpao-estoque.json') });
  const def = (e, endereco, sku, qtd, x) => ok(e.definir(Object.assign({ endereco, sku, qtd, master: false, quem: 'lucas', agora: agora() }, x)));
  def(eg, 'A-02-01-01', 'FERRO', 10, { master: true, por_caixa: 10, medida: CX });
  def(eo, 'A-03-01-01', 'BROCA', 1);
  const pr = (classe) => ({ classe, visitas_dia: 1, pecas_dia: 1, pecas_visita_p95: 1, fluxo_cm3_dia: 200, volume_peca_cm3: 3600 });
  for (const [d, produtos] of [[gira, { FERRO: pr('C') }], [good, {}]]) fs.writeFileSync(path.join(d, GI.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-24T06:00:00.000Z', dias_de_dado: 30, com_classe: true, produtos }));
  const GP = require('../lib/galpao-pesos');
  const pesar = (d, skus) => fs.writeFileSync(path.join(d, GP.ARQUIVO), JSON.stringify({ versao: 1, em: '2026-12-24T06:00:00.000Z', skus: Object.fromEntries(Object.keys(skus).map((k) => [k, { id: null, bruto: skus[k], liquido: null, em: '2026-12-24' }])) }));
  pesar(gira, { FERRO: 2.4 }); pesar(good, { BROCA: 10 });
  assert.strictEqual(GP.kgDaPeca(GP.lerArquivo(gira).skus.FERRO, null), 2.4, 'o cenário: o arquivo dos pesos lê');
  const ctxDe = (dir, id, nome, viz) => ({ prefixo: '/' + id, marca: require(path.join(raiz, 'girassol-backup-offline', 'painel-marca.js')), CACHE_DIR: dir, empresaId: id, empresaNome: nome,
    readJson: (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }, MANIFEST_FILE: path.join(dir, 'manifest.json'), CONFERIDOS_FILE: path.join(dir, 'conferidos.json'),
    readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'lucas' }), souAdmin: () => false, json: (res, st, o) => { res.st = st; res.o = o; }, agora: () => AG, sleep: async () => {}, PAUSA_MS: 0,
    blingGet: async () => ({ ok: false, status: 404 }), ehKitNoBling: async () => ({ kit: false, sabido: true }), ehDefeito: (c) => defeitos.has(c), vizinha: viz });
  let vizinha = null;
  const hGood = R.criar(ctxDe(good, 'good', 'GOOD Import', () => null)), hGira = R.criar(ctxDe(gira, 'girassol', 'Magazine Girassol', () => vizinha));
  vizinha = { id: 'good', nome: 'GOOD Import', local: { atender: (...a) => hGood.atender(...a) } };
  const pedir = async (qs) => { const res = {}; await hGira({ headers: { cookie: 'x' } }, res, new URL('http://x/girassol/localizacao-guardar-onde' + qs), 'GET'); assert.strictEqual(res.st, 200, JSON.stringify(res.o)); return res.o; };
  for (const p of ['A-02', 'A-03']) ok(require('../lib/galpao-medidas').salvar({ codigo: p, mudancas: [{ campo: 'altura', nivel: 2, valor: '150' }, { campo: 'altura', nivel: 3, valor: '300' }, { campo: 'altura', nivel: 4, valor: '450' }] }, 'teste', AG));
  /* caixas de 10 × 2,4 kg = 24 kg: o nível 02 aguenta 1.300 kg (54 caixas), o 03 aguenta 900 (37) — pelo lugar caberiam mais */
  let o = await pedir('?sku=FERRO&qtd=3000&encher=1');
  const cab = (cod) => { const s = o.reserva.sugestoes.concat(o.reserva.encher.posicoes).find((x) => x.codigo === cod); return s && (s.cabe_mais != null ? s.cabe_mais : s.pecas); };
  assert.deepStrictEqual([cab('A-02-02-01'), cab('A-02-03-01')], [540, 370], JSON.stringify(o.reserva));
  assert.deepStrictEqual(o.reserva.encher.posicoes.filter((x) => /-03-0\\d$/.test(x.codigo) && x.pecas > 370), []);
  /* a posição DELE quase cheia de peso sai da sugestão, e o porquê é dito */
  def(eg, 'A-02-03-01', 'FERRO', 370, { master: true, por_caixa: 10, medida: CX });
  o = await pedir('?sku=FERRO&qtd=100');
  assert.deepStrictEqual([o.reserva.sugestoes.some((x) => x.codigo === 'A-02-03-01'), o.reserva.onde_esta.find((x) => x.codigo === 'A-02-03-01').motivo], [false, 'pelo limite de peso, não cabe mais nenhuma caixa lá'], 'já tem 888 de 900 kg');
  /* o limite digitado no painel vale na hora: 1.500 kg no nível 03 → a posição dele volta */
  const lp = PL.limitesPeso, antes = lp().limites;
  PL.limitesPeso = () => ({ ok: true, limites: { palete: Object.assign({}, antes.palete, { 3: 1500 }), bandeja: antes.bandeja } });
  o = await pedir('?sku=FERRO&qtd=100');
  assert.strictEqual(o.reserva.sugestoes[0].codigo, 'A-02-03-01');
  PL.limitesPeso = lp;
  /* sem o peso da peça: nada muda (só o que se sabe) */
  pesar(gira, {});
  o = await pedir('?sku=FERRO&qtd=100');
  assert.strictEqual(o.reserva.sugestoes[0].codigo, 'A-02-03-01', 'sem peso no cadastro: a posição dele, pela medida');
  /* o detalhe das duas empresas leva o peso de uma peça, quando se sabe */
  pesar(gira, { FERRO: 2.4 });
  const dt = async (h) => (await h.atender('lucas', '/localizacao-casas', 'GET', { detalhe: '1' })).corpo.itens;
  assert.deepStrictEqual([(await dt(hGira))['A-02-01-01'][0].kg, (await dt(hGood))['A-03-01-01'][0].kg], [2.4, 10]);
  /* a CASA dele no nível 02, com o peso quase no limite: só vai pra ela o que aguenta (1.300 − 1.284 = 16 kg = 6 peças), dito — e o que a
     mesma nota já mandou pra lá não é contado de novo pra outra parte. Com o da GOOD na mesma posição o peso DELE também entra */
  { const g = JSON.parse(fs.readFileSync(path.join(gira, GI.ARQUIVO), 'utf8')); g.produtos.FERRO = pr('A'); fs.writeFileSync(path.join(gira, GI.ARQUIVO), JSON.stringify(g)); }
  def(eg, 'A-02-02-01', 'FERRO', 535);
  ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'FERRO', codigo: 'A-02-02-01', quem: 'chefe', agora: AG }));
  o = await pedir('?sku=FERRO&qtd=9');
  assert.deepStrictEqual([o.casa.codigo, o.divisao.casa.pecas, o.divisao.solta.pecas, o.divisao.avisos.filter((a) => /peso/.test(a))], ['A-02-02-01', 6, 3, ['pelo limite de peso, na casa A-02-02-01 só cabem mais 6 peças']], JSON.stringify(o.divisao));
  /* a BANDEJA (50 kg) com o produto da GOOD (3 × 10 kg) e 1 dele (2,4): sobram 17,6 kg = 7 peças — o peso da outra empresa conta */
  G.registrar(G.gerarFaixa({ tipo: 'estante', rua: 'G', predioDe: 3, nivelDe: 2, nivelAte: 2, aptos: 1 }).enderecos, 'x');
  def(eo, 'G-03-02-01', 'BROCA', 3); def(eg, 'G-03-02-01', 'FERRO', 1);
  fs.unlinkSync(GFIX.arquivo(gira)); def(eg, 'A-02-02-01', 'FERRO', 0);
  ok(require('../lib/galpao-medidas').salvar({ codigo: 'G-03', mudancas: [{ campo: 'altura', nivel: 2, valor: '90' }, { campo: 'altura', nivel: 3, valor: '150' }, { campo: 'vao', valor: '300' }, { campo: 'montante', valor: '4' }, { campo: 'prof', valor: '60' }] }, 'teste', AG));
  const zg = require('../lib/galpao-esforco').doGalpao().posicoes['G-03-02-01'].zona;
  assert.ok(W.ZONAS_BAIXO.includes(zg), 'o cenário: a bandeja 02 embaixo (' + zg + ')');
  o = await pedir('?sku=FERRO&qtd=9&evitar=A-02-01-01');
  const naBandeja = o.solta && o.solta.sugestoes.find((x) => x.codigo === 'G-03-02-01') || (o.casa && o.casa.codigo === 'G-03-02-01' && { peso: { max: o.divisao.casa.pecas } });
  assert.strictEqual(naBandeja && naBandeja.peso.max, 7, JSON.stringify([o.casa, o.divisao, o.solta]));
  /* (o Codex, #1670) A BANDEJA COM VÁRIOS LUGARES é um limite só (50 kg): o G-03 com 4 por nível (a reserva mostra 3; o 4º sobra pras soltas) */
  ok(PL.mudar({ acao: 'editar', codigo: 'G-03', niveis: 5, aptos: 4 }, 'chefe', AG));
  G.registrar(G.gerarFaixa({ tipo: 'estante', rua: 'G', predioDe: 3, nivelDe: 2, nivelAte: 2, aptos: 4 }).enderecos, 'x');
  ok(GFIX.gravar(GFIX.arquivo(gira), { sku: 'FERRO', codigo: 'G-03-02-01', quem: 'chefe', agora: AG }));
  const vizinho = (r) => ((r.solta && r.solta.sugestoes) || []).find((x) => /^G-03-02-0[2-5]$/.test(x.codigo)) || null;
  /* tudo o mais evitado: só sobra a bandeja */
  const resto = Object.keys(require('../lib/galpao-esforco').doGalpao().posicoes).filter((c) => /^A-0[23]/.test(c)).join(',');
  o = await pedir('?sku=FERRO&qtd=9&evitar=' + resto);
  assert.deepStrictEqual([o.casa.codigo, o.divisao.casa.pecas, o.divisao.solta.pecas, vizinho(o)], ['G-03-02-01', 7, 2, null], 'as 7 da casa já enchem a bandeja: o lugar do lado não é oferecido pras 2 — ' + JSON.stringify(o.solta));
  /* a caixa fechada também gasta: 1 caixa (24 kg) na bandeja vazia deixa 26 kg → 10 soltas, não 20 */
  def(eo, 'G-03-02-01', 'BROCA', 0); def(eg, 'G-03-02-01', 'FERRO', 0); fs.unlinkSync(GFIX.arquivo(gira));
  for (const enc of ['', '&encher=1']) {
    o = await pedir('?sku=FERRO&qtd=19&evitar=' + resto + enc);
    assert.deepStrictEqual([o.reserva.sugestoes[0].codigo, vizinho(o) && vizinho(o).peso.max], ['G-03-02-01', 10], enc + JSON.stringify([o.reserva, o.solta])); }
  /* a ÁREA DE DEFEITO na mesma bandeja pesa: 6 × 10 kg no lugar de defeito → o lugar bom não aguenta mais nada (a trava recusaria) */
  defeitos.add('G-03-02-01'); def(eg, 'G-03-02-01', 'PESADO', 4); pesar(gira, { FERRO: 2.4, PESADO: 11 });
  o = await pedir('?sku=FERRO&qtd=2&evitar=' + resto);
  assert.strictEqual(vizinho(o).peso.max, 2, '50 − 44 = 6 kg: ' + JSON.stringify(o.solta));
  def(eg, 'G-03-02-01', 'PESADO', 5);
  o = await pedir('?sku=FERRO&qtd=2&evitar=' + resto);
  assert.deepStrictEqual([vizinho(o), o.solta.sugestoes.some((x) => x.codigo === 'G-03-02-01')], [null, false], 'já passou: nem o lugar bom, nem (nunca) o de defeito');
  assert.strictEqual((await dt(hGira))['G-03-02-01'], undefined, 'a área de defeito continua fora do que está guardado');
  _fim = true;
  console.log('ok — ⚖️ a sugestão de onde guardar respeita o limite de peso (6h3): a casa, a posição, o plano e a rota, com o que as duas empresas têm na unidade');
})().catch((e) => { console.error(e); process.exit(1); });
