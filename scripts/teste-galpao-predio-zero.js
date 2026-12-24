'use strict';
/* scripts/teste-galpao-predio-zero.js — 22/12/2026 — O PRÉDIO 00: O C-00, MEIO PALETE NO CHÃO ANTES DO C-01.
   O dono: "a gente conseguiu colocar meio palete atrás do porta paletes da rua F, na verdade, seria uma posição antes do C-01. como
   tá tudo etiquetado etc, tem como a gente criar 1 espaço específico ali?" … "faz C-00 por favor. só vai ter 1 nível só. lado esquerdo
   então, ok C-00-01-01, perfeito. aparecendo antes do C-01. sim, mexe na planta e atenção pra todas as pontas q isso alcança".
   As pontas, com o código de PRODUÇÃO:
     A  a planta (lib/galpao-planta): o C-00 é o 1º do lado esquerdo da C, 1 nível × 1 lugar, e NINGUÉM muda de número;
     B  o endereço (lib/galpao-enderecos): lê nas três formas (digitado, etiqueta grande, etiqueta pequena), cadastra e ordena antes do C-01;
     C  o estoque do galpão: conta e acha o produto no C-00-01-01;
     D  as telas: o desenho da planta tem o C-00; os vizinhos (◀ ▶), o que se digita no 📍 Mapeamento, a faixa dos 🏷️ Endereços;
     E  a distância e o esforço: o C-00 tem a frente pro corredor da C, metros desde a 🧰 bancada e zona;
     F  as medidas (📏): o C-00 aparece pra equipe medir, sem número inventado;
     G  o admin muda o C-00 pelo painel como qualquer prédio, e o prédio novo continua indo pro FIM do lado, sem furar a conta. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'predio-zero-'));
process.env.GALPAO_ENDERECOS_FILE = path.join(tmp, 'cad.json');
process.env.GALPAO_PLANTA_FILE = path.join(tmp, 'planta-ajustes.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(tmp, 'medidas.json');
const P = require('../lib/galpao-planta');
const G = require('../lib/galpao-enderecos');
const GE = require('../lib/galpao-estoque');
const D = require('../lib/galpao-distancia');
const E = require('../lib/galpao-esforco');
const MED = require('../lib/galpao-medidas');
const INV = require('../lib/checkout/painel/inventario-galpao');
const MAPA = require('../lib/checkout/painel/mapa-galpao');
const RP = require('../lib/checkout/painel/relatorio-planta-galpao');
let _fim = false;
process.on('exit', (c) => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* segue */ } if (!c && !_fim) { console.error('✗ teste-galpao-predio-zero: terminou sem chegar ao fim'); process.exitCode = 1; } });

/* ═══ A — a planta ═══ */
const ruas = P.ruas(), C = ruas.find((r) => r.rua === 'C');
assert.deepStrictEqual(C.impar.slice(0, 3).map((p) => [p.codigo, p.predio, p.lado, p.niveis, p.aptos, p.posicoes, p.tipo]),
  [['C-00', 0, 'impar', 1, 1, 1, 'palete'], ['C-01', 1, 'impar', 4, 2, 8, 'palete'], ['C-03', 3, 'impar', 4, 2, 8, 'palete']], 'o C-00 antes do C-01, à esquerda — e o C-01 continua C-01, com os 4 níveis dele');
assert.deepStrictEqual(ruas.reduce((l, r) => l.concat(r.impar.concat(r.par).filter((p) => p.avulso && !p.sala).map((p) => p.codigo)), []), ['C-00'], 'só o C-00 é avulso (não é porta-palete)');
assert.deepStrictEqual([C.par[0].codigo, C.par[0].predio, C.impar.length, C.par.length], ['C-02', 2, 10, 10], 'o lado direito da C não mudou');
assert.deepStrictEqual(ruas.filter((r) => r.impar.concat(r.par).some((p) => p.predio === 0)).map((r) => r.rua), ['C'], 'só a rua C tem o prédio 00');
assert.deepStrictEqual(P.predio('C-00'), { codigo: 'C-00', rua: 'C', predio: 0, lado: 'impar', tipo: 'palete', niveis: 1, aptos: 1, posicoes: 1, avulso: true });
assert.deepStrictEqual([P.predio('c-0').codigo, P.predio('D-00'), P.predio('A-00')], ['C-00', null, null], 'as outras ruas não ganharam um 00');
assert.deepStrictEqual(P.enderecosDosPredios(['C-00']).enderecos.map((e) => [e.codigo, e.tipo, e.nivel, e.apto]), [['C-00-01-01', 'palete', 1, 1]], 'uma posição só: C-00-01-01');
assert.deepStrictEqual([P.posicaoNaPlanta('C-00-01-01'), P.posicaoNaPlanta('C-00-02-01').existe, P.posicaoNaPlanta('C-00-01-02').existe, P.posicaoNaPlanta('A-00-01-01'), P.ehDefeito('C-00-01-01')],
  [{ existe: true }, false, false, null, false], 'só o nível 01, lugar 01; não é área de defeito');
assert.deepStrictEqual(P.enderecosDosCodigos(['C-00-01-01']).enderecos.map((e) => e.codigo), ['C-00-01-01'], 'o endereço avulso da tela');

/* ═══ B — o endereço ═══ */
assert.deepStrictEqual([G.ler('C-00-01-01'), G.ler(' c-0-1-1 ').codigo, G.ler('LOC-C-00-01-01').codigo, G.ler('LOC-C000101').codigo],
  [{ rua: 'C', predio: 0, nivel: 1, apto: 1, codigo: 'C-00-01-01' }, 'C-00-01-01', 'C-00-01-01', 'C-00-01-01'], 'digitado, a etiqueta grande e a pequena');
assert.deepStrictEqual([G.ler('C-00-00-01'), G.ler('C-00-01-00'), G.ler('C000101')], [null, null, null], 'nível e lugar continuam de 01 em diante; o código curto só com o LOC-');
assert.deepStrictEqual(G.buscar('C-00-01-01'), { ok: true, endereco: null, codigo: 'C-00-01-01' }, 'antes de cadastrar: o código vale, a etiqueta ainda não existe');
{ const r = G.registrar(P.enderecosDosPredios(['C-00', 'C-01']).enderecos, 'chefe');
  assert.ok(r.ok, JSON.stringify(r).slice(0, 200));
  assert.deepStrictEqual([G.buscar('LOC-C000101').ok, G.buscar('C-00-01-01').endereco.codigo, G.buscar('C-00-01-01').endereco.predio], [true, 'C-00-01-01', 0], 'cadastrado: o bipe da etiqueta acha');
  assert.deepStrictEqual(G.listar('C').enderecos.slice(0, 2).map((e) => e.codigo), ['C-00-01-01', 'C-01-01-01'], 'na lista dos cadastrados, antes do C-01'); }

/* ═══ C — o estoque do galpão ═══ */
{ const est = GE.criar({ arquivo: path.join(tmp, 'galpao-estoque.json') });
  const r = est.definir({ endereco: 'C-00-01-01', sku: 'PROD-X', qtd: 30, quem: 'lucas', agora: Date.UTC(2026, 11, 22, 15) });
  assert.strictEqual(r.ok, true, JSON.stringify(r).slice(0, 200));
  assert.deepStrictEqual([est.ondeEsta('PROD-X').locais.map((l) => l.endereco + ':' + l.qtd), Object.keys(est.porPosicao().posicoes)], [['C-00-01-01:30'], ['C-00-01-01']], 'conta e acha no C-00-01-01'); }

/* ═══ D — as telas ═══ */
const html = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'planta-galpao.html'), 'utf8');
const geo = RP.geometria(html), ret = {}; for (const p of geo.predios) ret[p[0]] = p;
assert.ok(ret['C-00'] && /data-rotulo="C-00"/.test(html), 'o desenho da planta tem o C-00 (o botão e o rótulo)');
assert.deepStrictEqual(geo.predios.map((p) => p[0]).sort(), ruas.reduce((l, r) => l.concat(r.impar.concat(r.par).map((p) => p.codigo)), []).sort(), 'um botão no desenho por prédio da planta, e vice-versa');
/* na fileira do C-01, da mesma altura, entre ele e o porta-palete da F — estreito (o dono, 22/12: "ANTES do c-01 … A altura do c-00 é
   igual … uns 30% so da largura") */
assert.ok(ret['C-00'][2] === ret['C-01'][2] && ret['C-00'][4] === ret['C-01'][4] && ret['C-00'][1] >= ret['C-01'][1] + ret['C-01'][3] && ret['C-00'][1] + ret['C-00'][3] <= ret['F-01'][1] && ret['C-00'][3] <= 0.5 * ret['C-01'][3],
  'desenhado na fileira, antes do C-01 — ' + JSON.stringify([ret['C-00'], ret['C-01'], ret['F-01']]));
{ const rot = (html.match(/data-rotulo="C-00">(.*?)<\/div>/) || [])[1];
  assert.strictEqual(MAPA.rotuloHtml(rot, P.predio('C-00')), rot, 'o rótulo do desenho já é o que a tela escreveria (1 nív, 1 palete)'); }
assert.deepStrictEqual([INV.vizinhos(ruas, 'C-00'), INV.vizinhos(ruas, 'C-01')], [{ anterior: null, proximo: 'C-01', frente: null }, { anterior: 'C-00', proximo: 'C-03', frente: 'C-02' }], 'os vizinhos: ◀ do C-01 é o C-00; a frente do C-01 continua o C-02');
assert.deepStrictEqual([INV.interpretar('C-00', ruas), INV.interpretar('c-0', ruas), INV.interpretar('A-00', ruas), INV.predioDe('C-00-01-01')], [{ tipo: 'predio', codigo: 'C-00' }, { tipo: 'predio', codigo: 'C-00' }, null, 'C-00'], 'digitado no 📍 Mapeamento: o prédio C-00 (o A-00 não existe)');
/* a faixa dos 🏷️ Endereços: na rua C o 00 é escolha; nas outras, 0 continua sendo "vazio" */
{ let L = MAPA.listasFaixa(ruas, { rua: 'C', predioDe: 0, predioAte: 0, lado: 'todos' });
  assert.deepStrictEqual([L.predioDe, L.predioAte, L.padrao, L.predios.planta[0], L.predios.fora.indexOf(0), /o C-00 tem 1 nível e 1 palete por nível/.test(L.dica)], [0, 0, { nivelAte: 1, aptos: 1 }, 0, -1, true], 'a faixa só com o C-00: ' + L.dica);
  assert.ok(MAPA.opcoesFaixa(L.predios).indexOf('<optgroup label="Na planta"><option value="0">00</option><option value="1">01</option>') === 0, 'a lista dos prédios da C começa no 00');
  assert.deepStrictEqual(G.gerarFaixa({ tipo: L.tipo, rua: 'C', predioDe: L.predioDe, predioAte: L.predioAte, lado: 'todos', nivelDe: 1, nivelAte: L.padrao.nivelAte, aptos: L.padrao.aptos }).enderecos, P.enderecosDosPredios(['C-00']).enderecos, 'a faixa com o padrão das listas = a posição do C-00 na planta');
  L = MAPA.listasFaixa(ruas, { rua: 'C', predioDe: '', predioAte: '' });
  assert.deepStrictEqual([L.predioDe, L.predioAte], [0, 0], 'rua C sem escolher: o 1º prédio dela, o 00');
  L = MAPA.listasFaixa(ruas, { rua: 'A', predioDe: 0, predioAte: 0 });
  assert.deepStrictEqual([L.predioDe, L.predioAte, L.predios.planta[0]], [1, 1, 1], 'na rua A o 0 não é prédio: o 1º dela');
  /* (Codex #1463) O LADO É O DA PLANTA: o C-00 é do lado ESQUERDO (ímpar) — e 0 é par na conta. Na tela e no servidor */
  const daFaixa = (lado, de, ate, comPlanta) => { const g = G.gerarFaixa(Object.assign({ tipo: 'palete', rua: 'C', predioDe: de, predioAte: ate, lado, nivelDe: 1, nivelAte: 1, aptos: 1 }, comPlanta ? { ladoDe: (rua, n) => { const pr = P.predio(rua + '-' + String(n).padStart(2, '0')); return pr ? pr.lado : null; } } : {})); return g.ok ? g.enderecos.map((e) => e.predio) : g.erro; };
  assert.deepStrictEqual([daFaixa('impar', 0, 4, true), daFaixa('par', 0, 4, true), daFaixa('todos', 0, 2, true)], [[0, 1, 3], [2, 4], [0, 1, 2]], 'com a planta: o 00 sai no lado esquerdo, não no direito');
  assert.ok(/não gerou nenhum endereço/.test(daFaixa('par', 0, 0, true)) && daFaixa('impar', 0, 0, true).join() === '0', 'a faixa só com o C-00: no esquerdo sim, no direito nada');
  assert.deepStrictEqual([daFaixa('impar', 0, 4, false), daFaixa('par', 0, 4, false)], [[1, 3], [0, 2, 4]], 'sem a planta (o prédio que ela não conhece): pela conta, como sempre');
  /* a função que estoura ou responde bobagem não derruba a faixa: pela conta */
  assert.deepStrictEqual(G.gerarFaixa({ tipo: 'palete', rua: 'C', predioDe: 1, predioAte: 2, lado: 'impar', nivelDe: 1, nivelAte: 1, aptos: 1, ladoDe: () => { throw new Error('x'); } }).enderecos.map((e) => e.predio), [1]);
  assert.deepStrictEqual(G.gerarFaixa({ tipo: 'palete', rua: 'C', predioDe: 1, predioAte: 2, lado: 'impar', nivelDe: 1, nivelAte: 1, aptos: 1, ladoDe: () => 'esquerdo' }).enderecos.map((e) => e.predio), [1]);
  { const esq = MAPA.listasFaixa(ruas, { rua: 'C', predioDe: 0, predioAte: 0, lado: 'impar' }), dir = MAPA.listasFaixa(ruas, { rua: 'C', predioDe: 0, predioAte: 0, lado: 'par' });
    assert.deepStrictEqual([esq.padrao, /o C-00 tem 1 nível e 1 palete por nível/.test(esq.dica), /^Nenhum prédio nessa faixa/.test(dir.dica)], [{ nivelAte: 1, aptos: 1 }, true, true],
      'na tela: a faixa só com o C-00 — do lado esquerdo é ele (com o padrão dele); do direito, nenhum prédio: ' + esq.dica + ' | ' + dir.dica);
    const varios = MAPA.listasFaixa(ruas, { rua: 'C', predioDe: 0, predioAte: 4, lado: 'impar' }), pares = MAPA.listasFaixa(ruas, { rua: 'C', predioDe: 0, predioAte: 4, lado: 'par' });
    assert.ok(/os 3 prédios escolhidos não são iguais \(de 1 a 4 níveis/.test(varios.dica) && /C-02 a C-04 \(2 prédios\)/.test(pares.dica), 'do 00 ao 04: 3 do lado esquerdo (00, 01, 03), 2 do direito (02, 04) — ' + varios.dica + ' | ' + pares.dica); }
  assert.deepStrictEqual([MAPA.parFaixa('0', '0', 'de'), MAPA.parFaixa('0', '0', 'de', 0), MAPA.parFaixa('3', '0', 'ate', 0), MAPA.parFaixa(-1, 2, 'de', 0)], [[1, 1], [0, 0], [0, 0], [1, 2]], 'o par de/até: o 0 só vale pra quem pede (o prédio); nível e lugar, de 1 em diante'); }
assert.ok(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'enderecos.html'), 'utf8').includes("M.parFaixa($('fPDe').value, $('fPAte').value, oQue === 'pate' ? 'ate' : 'de', 0);"), 'a tela dos 🏷️ Endereços aceita o prédio 00 na faixa');

/* ═══ E — a distância e o esforço ═══ */
{ const fr = D.frentes({ geo, ruas });
  assert.deepStrictEqual([fr['C-00'], fr['C-01']], ['cima', 'cima'], 'a frente do C-00 é pro corredor da C, como a do C-01');
  assert.ok(P.mudar({ acao: 'marco', tipo: 'bancada', x: 960, y: 450 }, 'chefe', Date.UTC(2026, 11, 22)).ok);
  const d = D.doGalpao();
  assert.ok(d.ok, JSON.stringify(d).slice(0, 200));
  assert.ok(Number.isFinite(d.predios['C-00']) && d.predios['C-00'] > 0 && d.predios['C-00'] <= d.predios['C-01'] + 0.5 && d.predios['C-00'] < d.predios['C-05'], 'metros até o C-00: perto do começo da rua C — ' + JSON.stringify([d.predios['C-00'], d.predios['C-01'], d.predios['C-05']]));
  assert.deepStrictEqual(Object.keys(d.predios).filter((c) => !Number.isFinite(d.predios[c])), [], 'o C-00 no corredor não fechou o caminho de ninguém');
  /* e não mandou ninguém dar a volta: o C-01 continua a ~1 m do C-00 (com o C-00 desenhado na frente dele eram 13,2 m contra 9,8) */
  assert.ok(d.predios['C-00'] <= d.predios['C-01'] && d.predios['C-01'] - d.predios['C-00'] < 3.2 && d.predios['C-01'] < d.predios['C-03'], 'o C-00 o 1º da fileira, e o C-01 logo depois, sem volta: ' + JSON.stringify([d.predios['C-00'], d.predios['C-01'], d.predios['C-03']]));
  const g = E.doGalpao(), pz = g.posicoes['C-00-01-01'];
  assert.ok(pz && E.ZONAS.indexOf(pz.zona) >= 0 && pz.metros === d.predios['C-00'], 'o esforço do C-00-01-01: zona e metros — ' + JSON.stringify(pz)); }

/* ═══ F — as medidas: a madeira do C-00 (o Lucas, 22/12: "47cm largura", "640cm altura", "120cm profundidade") ═══ */
{ const m = MED.todas().medidas['C-00'];
  assert.deepStrictEqual([m.codigo, m.avulso, m.vao, m.prof, m.prof_fixa, m.folga, m.montante, m.situacao, m.faltam, m.total, m.iniciais.slice().sort(), m.origem_inicial],
    ['C-00', true, 47, 120, false, 640, null, 'completo', 0, 3, ['folga', 'prof', 'vao'], 'medição do Lucas, 22/12'], 'o C-00 na 📏 Medidas com a medição do Lucas (o ponto de partida, pra conferir)');
  assert.deepStrictEqual(m.niveis_med, [{ nivel: 1, altura: 0, perfil: null, chao: true, livre: 640, largura: 47, aptos: 1, carga: { largura: 47, fundo: 120, altura: 640, cabe_largura: true, cabe_altura: true } }],
    'a carga é a da MADEIRA: 47 × 120, até 640 — sem a base do palete, sem folga dos lados, sem a folga da empilhadeira');
  assert.deepStrictEqual(MED.camposDe(P.predio('C-00')), [{ campo: 'vao' }, { campo: 'prof' }, { campo: 'folga' }], 'o que se mede nele: a largura, o fundo e a altura (não tem coluna nem longarina)');
  assert.deepStrictEqual(MED.cargaAvulso(null, 120, 640), { largura: null, fundo: 120, altura: 640, cabe_largura: null, cabe_altura: true }, 'sem a largura: sem número (nunca zero)');
  assert.deepStrictEqual(MED.cargaAvulso(0, -1, 0), { largura: null, fundo: null, altura: null, cabe_largura: null, cabe_altura: null });
  /* o C-01, do lado, continua porta-palete: o fundo fixo do palete e a conta do palete */
  const m1 = MED.todas().medidas['C-01'];
  assert.deepStrictEqual([m1.avulso, m1.prof, m1.prof_fixa, m1.niveis_med[0].carga.fundo], [undefined, 120, true, 125]); }

/* (Codex #1463) a ROTA da faixa (a prévia dos 🏷️ Endereços) diz o lado da planta: C 00–04 do lado esquerdo sai com o C-00; do direito, sem */
const _rotaFaixa = (async () => {
  const marca = require(path.join(raiz, 'good-checkout-offline', 'painel-marca.js'));
  const rota = require('../lib/checkout/rotas-enderecos').criar({ prefixo: '/p', json: (res, st, o) => { res.st = st; res.o = o; }, readBody: async (req) => req.corpo, validarSessao: () => ({ nome: 'chefe' }), marca });
  const previa = async (lado, ate) => { const res = {}; await rota({ method: 'POST', headers: {}, corpo: { faixa: { tipo: 'palete', rua: 'C', predioDe: 0, predioAte: ate, lado, nivelDe: 1, nivelAte: 1, aptos: 1 }, registrar: false } }, res, new URL('http://x/p/enderecos-gerar'), 'POST'); return res; };
  const esq = await previa('impar', 3), dir = await previa('par', 3), soZero = await previa('par', 0);
  const cods = (r) => (r.o && (r.o.enderecos || r.o.etiquetas || [])).map((e) => e.codigo);
  assert.deepStrictEqual([esq.st, cods(esq), dir.st, cods(dir)], [200, ['C-00-01-01', 'C-01-01-01', 'C-03-01-01'], 200, ['C-02-01-01']], 'a rota: ' + JSON.stringify([esq.o, dir.o]).slice(0, 300));
  assert.deepStrictEqual([soZero.st, /não gerou nenhum endereço/.test(soZero.o.erro)], [400, true], 'só o C-00, pelo lado direito: nada');
})();

/* "cabem N" no C-00 (Codex #1463 + a medida do Lucas): o lugar é a madeira (47 × 120 × a altura), NUNCA a régua do palete PBR (que dava 0:
   o palete de 1 m "não entra" em 47 cm). Sem alguma medida: sem número. O C-01, do lado, continua com a conta do palete */
{ const PAL = require('../lib/galpao-palete');
  const m0 = MED.todas().medidas['C-00'], n0 = m0.niveis_med[0];
  assert.deepStrictEqual(PAL.lugarDoNivel(m0, n0), { tipo: 'avulso', largura: 47, fundo: 120, altura: 640 });
  const c = PAL.capacidade(m0, n0, { l: 20, a: 20, p: 20 });
  assert.deepStrictEqual([c.por_camada, c.camadas, c.caixas], [12, 32, 384], 'caixa de 20 cm: 2 × 6 por camada na madeira de 47 × 120, 32 camadas em 640 cm — ' + JSON.stringify(c).slice(0, 160));
  assert.deepStrictEqual([PAL.capacidade(m0, n0, { l: 60, a: 60, p: 130 }).caixas], [0], 'a caixa maior que a madeira (de qualquer lado) não cabe — 0 é de caixa medida que não cabe');
  /* a equipe corrige a altura pra onde empilha de verdade: a conta segue a medida */
  let r = MED.salvar({ codigo: 'C-00', mudancas: [{ campo: 'folga', valor: 180 }] }, 'lucas', Date.UTC(2026, 11, 22, 19));
  assert.ok(r.ok, JSON.stringify(r).slice(0, 160));
  let m = MED.todas().medidas['C-00'];
  assert.deepStrictEqual([m.folga, m.iniciais.slice().sort(), PAL.capacidade(m, m.niveis_med[0], { l: 20, a: 20, p: 20 }).caixas], [180, ['prof', 'vao'], 108], 'com 180 cm: 9 camadas de 12');
  /* o que ele não tem não se grava (a coluna, a longarina) */
  r = MED.salvar({ codigo: 'C-00', mudancas: [{ campo: 'montante', valor: 9 }] }, 'lucas', Date.UTC(2026, 11, 22, 19, 1));
  assert.deepStrictEqual([r.ok, /não tem a medida/.test(r.erro)], [false, true]);
  /* apagada a largura: sem número, com o motivo — nunca 0 */
  r = MED.salvar({ codigo: 'C-00', mudancas: [{ campo: 'vao', valor: '' }] }, 'lucas', Date.UTC(2026, 11, 22, 19, 2));
  assert.ok(r.ok, JSON.stringify(r).slice(0, 160));
  m = MED.todas().medidas['C-00'];
  assert.deepStrictEqual([m.vao, m.situacao, PAL.capacidade(m, m.niveis_med[0], { l: 20, a: 20, p: 20 })], [null, 'parcial', { caixas: null, motivo: 'sem_medida' }]);
  /* sem a marca de avulso, a régua do palete inteiro respondia 0 (o caso do Codex) */
  const semMarca = Object.assign({}, m0, { niveis_med: [Object.assign({}, n0, { carga: MED.cargaPalete(100, 1, 150) })] }); delete semMarca.avulso;
  const c1 = PAL.capacidade(semMarca, semMarca.niveis_med[0], { l: 20, a: 20, p: 20 });
  assert.deepStrictEqual([c1.caixas, c1.limitado_por], [0, 'largura'], JSON.stringify(c1).slice(0, 160)); }

/* ═══ G — o admin muda pelo painel ═══ */
{ let r = P.mudar({ acao: 'defeito', codigo: 'C-00', defeito: true }, 'chefe', Date.UTC(2026, 11, 22, 1));
  assert.ok(r.ok && P.ehDefeito('C-00-01-01') === true, 'o C-00 marcado como área de defeito: ' + JSON.stringify(r).slice(0, 160));
  r = P.mudar({ acao: 'defeito', codigo: 'C-00', defeito: false }, 'chefe', Date.UTC(2026, 11, 22, 2));
  assert.ok(r.ok && P.ehDefeito('C-00-01-01') === false);
  /* empilhou mais um nível ali: o admin muda como em qualquer prédio — e desfaz */
  r = P.mudar({ acao: 'editar', codigo: 'C-00', niveis: 2, aptos: 1 }, 'chefe', Date.UTC(2026, 11, 22, 2, 10));
  assert.deepStrictEqual([r.ok, r.entrou, P.predio('C-00').niveis, P.predio('C-01').niveis], [true, ['C-00-02-01'], 2, 4], JSON.stringify(r).slice(0, 200));
  r = P.mudar({ acao: 'editar', codigo: 'C-00', niveis: 1, aptos: 1 }, 'chefe', Date.UTC(2026, 11, 22, 2, 20));
  assert.deepStrictEqual([r.ok, r.saiu, P.predio('C-00').posicoes], [true, ['C-00-02-01'], 1]);
  r = P.mudar({ acao: 'tirar', codigo: 'C-00' }, 'chefe', Date.UTC(2026, 11, 22, 3));
  assert.strictEqual(r.ok, false, 'o C-00 é da planta: não sai pelo "tirar" (só o prédio acrescentado pelo painel)');
  /* o prédio novo vai pro FIM do lado, com o número seguinte — o 00 não entra na conta */
  r = P.mudar({ acao: 'novo', rua: 'C', lado: 'impar', niveis: 2, aptos: 2 }, 'chefe', Date.UTC(2026, 11, 22, 4));
  assert.ok(r.ok, JSON.stringify(r).slice(0, 200));
  const c2 = P.ruas().find((x) => x.rua === 'C');
  assert.deepStrictEqual([c2.impar[0].codigo, c2.impar[1].codigo, c2.impar[c2.impar.length - 1].codigo, c2.impar[c2.impar.length - 1].novo, c2.impar.length], ['C-00', 'C-01', 'C-19', true, 11], 'o novo é o C-19, no fim; o C-00 e o C-01 onde estavam');
  assert.ok(P.mudar({ acao: 'tirar', codigo: 'C-19' }, 'chefe', Date.UTC(2026, 11, 22, 5)).ok, 'e o novo sai'); }
_rotaFaixa.then(() => {
_fim = true;
console.log('ok — o prédio 00 (o C-00, meio palete no chão antes do C-01): a planta, o endereço, o estoque, o desenho, os vizinhos, a faixa, a distância, o esforço, as medidas e o painel');
}).catch((e) => { console.error(e); process.exit(1); });
