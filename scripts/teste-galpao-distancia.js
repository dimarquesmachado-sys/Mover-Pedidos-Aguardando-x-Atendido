'use strict';
/* OS METROS DA 🧰 BANCADA ATÉ CADA PRÉDIO (20/12/2026 — passo 6e2b do docs/NORTE-ESTOQUE-INTELIGENTE.md, D1). O dono escolheu
   "Aproximado pelo desenho": a escala sai das medidas da equipe (vão + coluna entre vizinhos) e o caminho é pelo corredor do desenho.
   A. escala: a média das amostras perto da mediana; a amostra torta sai e é contada; poucas, ou torta demais = sem metros
   B. caminhos: pelo corredor (o prédio é parede, inclusive a fresta entre dois); a diagonal não corta a quina; bancada em cima do
      prédio vai pro corredor mais perto; fora do galpão / longe demais = erro; o prédio fechado sem passagem = null (nunca zero)
   C. metros: px × escala; sem bancada = motivo; o prédio da planta fora do desenho = null
   D. o galpão de verdade: o desenho e as medidas de 15/12 dão ~3,97 cm/px; a bancada marcada dá metros a todos os prédios e a
      diferença de 5 prédios na mesma rua é ~5 × 2,37 m; sem bancada, nada muda no esforço (nenhuma posição com `metros`)
   E. o esforço: `metros` em cada posição (a do defeito não); `comparar` — na mesma zona, menos metros primeiro; com metro antes de
      sem; a zona ainda vem antes
   F. a rota da planta leva a `distancia`; a tela mostra "≈ X m da bancada" do prédio tocado */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const raiz = path.join(__dirname, '..');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'distancia-'));
process.env.GALPAO_PLANTA_FILE = path.join(dir, 'ajustes.json');
process.env.GALPAO_MEDIDAS_FILE = path.join(dir, 'medidas.json');
const D = require('../lib/galpao-distancia');
const E = require('../lib/galpao-esforco');
const P = require('../lib/galpao-planta');
const G = require('../lib/checkout/painel/relatorio-planta-galpao');
const M = require('../lib/galpao-medidas');

const pr = (codigo, tipo) => ({ codigo, rua: codigo.split('-')[0], tipo: tipo || 'palete', niveis: 1, aptos: 1 });
const med = (vao, montante) => ({ vao, montante });

/* ═══ A — a escala ═══ */
{ /* uma rua X de 5 prédios de 100 px a cada um, vão 200 + coluna 10 → 2,1 cm/px */
  const geo = { moldura: [0, 0, 1000, 400], predios: [0, 1, 2, 3, 4].map((i) => ['X-0' + (2 * i + 1), 50 + i * 100, 100, 90, 60]), ruas: [] };
  const ruas = [{ rua: 'X', impar: [1, 3, 5, 7, 9].map((n) => pr('X-0' + n)), par: [] }];
  const todas = { 'X-01': med(200, 10), 'X-03': med(200, 10), 'X-05': med(200, 10), 'X-07': med(200, 10), 'X-09': med(200, 10) };
  assert.deepStrictEqual(D.escala({ geo, ruas, medidas: todas }), { ok: true, cm_px: 2.1, amostras: 4, descartadas: 0 });
  /* um vizinho torto (o X-09 desenhado colado): sai, contado */
  const torto = JSON.parse(JSON.stringify(geo)); torto.predios[4][1] = 360;   /* (do X-07 a 10 px: 21 cm/px) */
  assert.deepStrictEqual(D.escala({ geo: torto, ruas, medidas: todas }), { ok: true, cm_px: 2.1, amostras: 3, descartadas: 1 });
  /* torto demais (2 de 4) */
  const dois = JSON.parse(JSON.stringify(torto)); dois.predios[3][1] = 300;
  assert.ok(/não batem com o desenho \(\d de 4/.test(D.escala({ geo: dois, ruas, medidas: todas }).motivo));
  /* poucos medidos: o vão ou a coluna faltando, zerados, o vizinho fora do desenho */
  const pouco = Object.assign({}, todas, { 'X-05': med(null, 10), 'X-07': med(200, 0) });
  assert.deepStrictEqual(D.escala({ geo, ruas, medidas: pouco }), { ok: false, motivo: 'poucos prédios vizinhos medidos (vão e coluna) pra tirar a escala do desenho (1 de 3)' });
  const semDesenho = { moldura: geo.moldura, predios: geo.predios.slice(0, 3), ruas: [] };
  assert.strictEqual(D.escala({ geo: semDesenho, ruas, medidas: todas }).ok, false, 'só 2 vizinhos no desenho');
  /* o vão diferente entre vizinhos: a média dos dois vãos mais a coluna */
  const m2 = Object.assign({}, todas, { 'X-01': med(180, 10) });   /* X-01→X-03: (180+200)/2+10 = 200 → 2,0 (fica: 4,8% da mediana) */
  assert.deepStrictEqual(D.escala({ geo, ruas, medidas: m2 }), { ok: true, cm_px: 2.075, amostras: 4, descartadas: 0 });
  assert.deepStrictEqual(D.escala({}), { ok: false, motivo: 'sem o desenho da planta' }); }

/* ═══ B — o caminho ═══ */
{ /* uma parede de prédios no meio (x 200-260, y 0-300), o corredor embaixo (y 300-400) */
  const geo = { moldura: [0, 0, 600, 400], predios: [['W-01', 200, 0, 60, 150], ['W-02', 200, 150, 60, 150], ['Z-01', 400, 100, 60, 60]], ruas: [] };
  const c = D.caminhos({ geo, de: { x: 100, y: 50 } });
  assert.strictEqual(c.ok, true);
  /* até o W-01 (encostado nele à esquerda): ~100 px; até o Z-01 tem que contornar a parede por baixo */
  assert.ok(c.px['W-01'] >= 88 && c.px['W-01'] <= 104, 'o W-01 do lado: ' + c.px['W-01']);
  const reta = Math.hypot(400 - 100, 130 - 50);
  assert.ok(c.px['Z-01'] > reta + 150, 'o Z-01 contornando a parede (' + c.px['Z-01'] + ' > ' + Math.round(reta + 150) + ')');
  /* a fresta de 4 px entre dois prédios não é passagem */
  const fresta = { moldura: [0, 0, 600, 400], predios: [['W-01', 200, 0, 60, 148], ['W-02', 200, 152, 60, 248], ['Z-01', 400, 100, 60, 60]], ruas: [] };
  const f = D.caminhos({ geo: fresta, de: { x: 100, y: 150 } });
  assert.deepStrictEqual([f.ok, f.px['Z-01']], [true, null], 'a fresta fecha: o Z-01 fica sem caminho (null, nunca zero)');
  /* com uma passagem de 20 px, passa */
  const passa = { moldura: [0, 0, 600, 400], predios: [['W-01', 200, 0, 60, 140], ['W-02', 200, 160, 60, 240], ['Z-01', 400, 100, 60, 60]], ruas: [] };
  const pp = D.caminhos({ geo: passa, de: { x: 100, y: 150 } });
  assert.ok(pp.px['Z-01'] > 280 && pp.px['Z-01'] < 330, 'pela passagem: ' + pp.px['Z-01']);
  /* a bancada em cima de um prédio: vai pro corredor mais perto (o mesmo que marcá-la colada nele) */
  const em = D.caminhos({ geo, de: { x: 205, y: 50 } }), fora = D.caminhos({ geo, de: { x: 192, y: 50 } });
  assert.deepStrictEqual([em.ok, em.px['W-01']], [true, fora.px['W-01']]);
  /* longe demais do corredor, fora do galpão, sem bancada */
  const bloco = { moldura: [0, 0, 600, 400], predios: [['W-01', 0, 0, 600, 400]], ruas: [] };
  assert.ok(/longe do corredor/.test(D.caminhos({ geo: bloco, de: { x: 300, y: 200 } }).motivo));
  assert.ok(/fora do galpão/.test(D.caminhos({ geo, de: { x: 700, y: 50 } }).motivo));
  assert.ok(/fora do galpão/.test(D.caminhos({ geo, de: { x: -5, y: 50 } }).motivo));
  assert.deepStrictEqual(D.caminhos({ geo }), { ok: false, motivo: 'sem a bancada marcada' });
  assert.deepStrictEqual(D.caminhos({ geo, de: { x: '10', y: 5 } }), { ok: false, motivo: 'sem a bancada marcada' });
  /* a diagonal não corta a quina: entre dois prédios que se tocam só na quina não se passa */
  const quina = { moldura: [0, 0, 400, 400], predios: [['Q-01', 0, 0, 196, 196], ['Q-02', 204, 204, 196, 196], ['Q-03', 300, 20, 40, 40]], ruas: [] };
  const q = D.caminhos({ geo: quina, de: { x: 50, y: 300 } });
  assert.strictEqual(q.ok, true);
  assert.strictEqual(q.px['Q-03'], null, 'sem passar pela quina');
  /* no aberto, a diagonal vale √2: da (20, 20) até a quina do Y-01 (encostada em ~292, 292) são ~385 px, não ~272 */
  const aberto = D.caminhos({ geo: { moldura: [0, 0, 400, 400], predios: [['Y-01', 300, 300, 40, 40]], ruas: [] }, de: { x: 20, y: 20 } });
  assert.ok(aberto.px['Y-01'] > 360 && aberto.px['Y-01'] < 400, 'a diagonal: ' + aberto.px['Y-01']); }

/* ═══ B2 — a frente do prédio e as paredes (Codex #1431) ═══ */
{ /* uma rua X deitada: o lado ímpar embaixo do corredor, o par em cima; o nome no corredor */
  const geo = { moldura: [0, 0, 600, 400], predios: [['X-01', 100, 250, 80, 60], ['X-03', 200, 250, 80, 60], ['X-02', 100, 90, 80, 60], ['X-04', 200, 90, 80, 60],
    ['Y-01', 420, 100, 60, 200], ['Z-01', 10, 10, 30, 30]], ruas: [['X', 300, 180, 80, 30], ['Y', 500, 150, 20, 80]] };
  const ruas = [{ rua: 'X', impar: [pr('X-01'), pr('X-03')], par: [pr('X-02'), pr('X-04')] }, { rua: 'Y', impar: [pr('Y-01')], par: [] }, { rua: 'Z', impar: [pr('Z-01')], par: [] }];
  assert.deepStrictEqual(D.frentes({ geo, ruas }), { 'X-01': 'cima', 'X-03': 'cima', 'X-02': 'baixo', 'X-04': 'baixo', 'Y-01': 'dir', 'Z-01': null },
    'a rua deitada (os prédios se espalham de lado): ímpar com a frente pra cima, par pra baixo; a rua de um prédio só pelo formato do nome; sem o nome, não se sabe');
  /* um corredor que ESTÁ só na frente: a bancada atrás do X-01 (embaixo dele) — chegar à frente é dar a volta na fileira */
  const fr = D.frentes({ geo, ruas });
  const atras = D.caminhos({ geo, de: { x: 140, y: 360 }, frentes: fr }), qualquer = D.caminhos({ geo, de: { x: 140, y: 360 } });
  assert.ok(qualquer.px['X-01'] < 50, 'sem a frente, por trás: só os ~45 px até ele: ' + qualquer.px['X-01']);
  assert.ok(atras.px['X-01'] > 120, 'pela frente, dando a volta: ' + atras.px['X-01']);
  assert.deepStrictEqual([qualquer.sem_frente, atras.sem_frente], [6, 1], 'sem a frente: qualquer lado, contado (o Z-01, rua sem nome no desenho)');
  const m = D.caminhos({ geo, de: { x: 140, y: 360 }, frentes: fr });
  assert.strictEqual(m.ok, true);
  /* a parede desenhada é parede: com ela, o Y-01 (frente à direita) só se alcança dando a volta por baixo dela */
  const comParede = Object.assign({}, geo, { paredes: [[540, 0, 5, 380]] });
  const sem = D.caminhos({ geo, de: { x: 580, y: 200 }, frentes: fr }), com = D.caminhos({ geo: comParede, de: { x: 580, y: 200 }, frentes: fr });
  assert.ok(sem.px['Y-01'] < 100 && com.px['Y-01'] > sem.px['Y-01'] + 200, 'a parede faz dar a volta: ' + sem.px['Y-01'] + ' → ' + com.px['Y-01']);
  const torta = Object.assign({}, geo, { paredes: [[540, 0, 5], 'x', [540, 'a', 5, 380]] });
  assert.strictEqual(D.caminhos({ geo: torta, de: { x: 580, y: 200 }, frentes: fr }).px['Y-01'], sem.px['Y-01'], 'parede fora do formato não entra');
  /* as paredes do desenho de verdade */
  const html = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'planta-galpao.html'), 'utf8');
  assert.deepStrictEqual(D.paredes(html), [[1000, 264, 4, 809], [226, 922, 5, 140], [226, 140, 5, 698]], 'atrás do E, da K e da J par');
  assert.deepStrictEqual(D.paredes(''), []); }

/* ═══ C — os metros ═══ */
{ const geo = { moldura: [0, 0, 1000, 400], predios: [0, 1, 2, 3, 4].map((i) => ['X-0' + (2 * i + 1), 50 + i * 100, 100, 90, 60]), ruas: [] };
  const ruas = [{ rua: 'X', impar: [1, 3, 5, 7, 9].map((n) => pr('X-0' + n)), par: [pr('X-02')] }];   /* o X-02 não está no desenho */
  const medidas = { 'X-01': med(200, 10), 'X-03': med(200, 10), 'X-05': med(200, 10), 'X-07': med(200, 10), 'X-09': med(200, 10) };
  assert.deepStrictEqual(D.metros({ geo, ruas, medidas }), { ok: false, motivo: 'a 🧰 bancada ainda não foi marcada no desenho da planta' });
  const r = D.metros({ geo, ruas, medidas, bancada: { x: 20, y: 300 } });
  assert.deepStrictEqual([r.ok, r.cm_px, r.amostras, r.descartadas, r.aproximado, r.predios['X-02']], [true, 2.1, 4, 0, true, null]);
  const c = D.caminhos({ geo, de: { x: 20, y: 300 } });
  assert.strictEqual(r.predios['X-09'], Math.round(c.px['X-09'] * 2.1 / 10) / 10, 'px × cm/px ÷ 100');
  assert.ok(r.predios['X-01'] < r.predios['X-05'] && r.predios['X-05'] < r.predios['X-09'], 'mais longe, mais metros');
  /* sem escala: o motivo dela */
  assert.ok(/poucos prédios/.test(D.metros({ geo, ruas, medidas: {}, bancada: { x: 20, y: 300 } }).motivo)); }

/* ═══ D — o galpão de verdade ═══ */
const geo = G.geometria(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'planta-galpao.html'), 'utf8'));
const ruasDe = P.ruas(), medidasDe = M.todas().medidas;
{ const e = D.escala({ geo, ruas: ruasDe, medidas: medidasDe });
  assert.ok(e.ok && e.cm_px > 3.9 && e.cm_px < 4.05, 'a escala das ruas A e B medidas: ' + JSON.stringify(e));
  assert.ok(e.descartadas >= 1 && e.descartadas * 3 <= e.amostras, 'o A-15→A-17 e o B-01 desenhados tortos saem');
  assert.strictEqual(D.doGalpao().ok, false, 'sem a bancada marcada');
  const g0 = E.doGalpao();
  assert.deepStrictEqual(g0.distancia, { ok: false, motivo: 'a 🧰 bancada ainda não foi marcada no desenho da planta' });
  assert.ok(Object.values(g0.posicoes).every((p) => !('metros' in p)), 'sem bancada: nenhuma posição com metros');
  /* a bancada no corredor da rua B, perto da entrada */
  assert.ok(P.mudar({ acao: 'marco', tipo: 'bancada', x: 960, y: 450 }, 'chefe', Date.UTC(2026, 11, 20)).ok);
  const t0 = Date.now(), d = D.doGalpao(), ms = Date.now() - t0;
  assert.ok(d.ok, JSON.stringify(d).slice(0, 200));
  assert.ok(ms < 2000, 'a conta é rápida: ' + ms + ' ms');
  assert.strictEqual(D.doGalpao(), d, 'guardada enquanto nada muda');
  const semMetro = Object.keys(d.predios).filter((c) => !Number.isFinite(d.predios[c]));
  assert.deepStrictEqual(semMetro, [], 'todo prédio do desenho alcançado pelo corredor');
  assert.strictEqual(d.sem_frente, 0, 'todo prédio do desenho com a frente sabida');
  const fr = D.frentes({ geo, ruas: ruasDe });
  assert.deepStrictEqual(['A-01', 'A-02', 'B-01', 'E-01', 'E-02', 'F-01', 'G-01', 'G-02', 'J-01', 'J-02', 'K-01', 'L-01', 'M-02'].map((c) => fr[c]),
    ['cima', 'baixo', 'cima', 'esq', 'dir', 'dir', 'baixo', 'cima', 'dir', 'esq', 'esq', 'cima', 'baixo'], 'a frente de cada um, virada pro corredor');
  /* Codex #1431: a bancada atrás do A-08 (entre ele e a parede de cima) — a frente dele é na rua A: dá a volta na fileira */
  const geoP = Object.assign({}, geo, { paredes: D.paredes(fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'planta-galpao.html'), 'utf8')) });
  assert.ok(D.caminhos({ geo: geoP, de: { x: 600, y: 140 }, frentes: fr }).px['A-08'] > 400, 'por trás do A-08 não chega');
  /* Codex #1431: da bancada (960, 450) até o H-02 tem que passar pela portinha de cima (a parede atrás do E) */
  const semParede = D.caminhos({ geo, de: { x: 960, y: 450 }, frentes: fr }).px['H-02'], comParede = D.caminhos({ geo: geoP, de: { x: 960, y: 450 }, frentes: fr }).px['H-02'];
  assert.ok(comParede > semParede + 80 && Math.abs(d.predios['H-02'] - comParede * d.cm_px / 100) < 0.1, 'a parede atrás do E: ' + semParede + ' → ' + comParede);
  /* 5 prédios adiante na mesma rua, do mesmo lado: ~5 × 2,37 m a mais */
  const dif = d.predios['B-13'] - d.predios['B-03'];
  assert.ok(dif > 10.5 && dif < 13, 'B-03 → B-13: ' + dif);
  assert.ok(d.predios['B-03'] < d.predios['A-03'] && d.predios['B-03'] < d.predios['D-03'], 'o prédio da rua da bancada mais perto que o das outras');
  /* o esforço: toda posição (fora a do defeito) com metros, a do prédio dela */
  const g = E.doGalpao();
  assert.deepStrictEqual(g.distancia, { ok: true, cm_px: d.cm_px, amostras: d.amostras, descartadas: d.descartadas, aproximado: true });
  assert.strictEqual(g.posicoes['B-13-02-01'].metros, d.predios['B-13']);
  assert.ok(!('metros' in g.posicoes['J-13-01-01']), 'a área de defeito não tem metros');
  /* mexeu na bancada: a conta refaz */
  assert.ok(P.mudar({ acao: 'marco', tipo: 'bancada', x: 600, y: 245 }, 'chefe', Date.UTC(2026, 11, 20, 1)).ok);
  const d2 = D.doGalpao();
  assert.ok(d2 !== d && d2.predios['A-11'] < d.predios['A-11'], 'a bancada na rua A: o A-11 ficou mais perto');
  /* os ajustes ilegíveis: "não sei onde está a bancada" */
  fs.writeFileSync(process.env.GALPAO_PLANTA_FILE, '{');
  P.recarregar();
  assert.ok(/não deu pra ler onde está a bancada/.test(D.doGalpao().motivo));
  fs.unlinkSync(process.env.GALPAO_PLANTA_FILE); P.recarregar(); }

/* ═══ E — a ordem do esforço ═══ */
{ const a = { codigo: 'A', zona: 'ouro', andar: 9, metros: 5 }, b = { codigo: 'B', zona: 'ouro', andar: 1, metros: 20 };
  assert.ok(E.comparar(a, b) < 0, 'na mesma zona: menos metros primeiro (mesmo com o andar maior)');
  assert.ok(E.comparar({ codigo: 'C', zona: 'ouro', andar: 1, metros: null }, b) > 0, 'sem metro depois do com metro');
  assert.ok(E.comparar({ codigo: 'D', zona: 'mao', andar: 1, metros: 1 }, b) > 0, 'a zona ainda vem antes');
  assert.ok(E.comparar({ codigo: 'E', zona: 'ouro', andar: 1, metros: 20 }, { codigo: 'F', zona: 'ouro', andar: 2, metros: 20 }) < 0, 'mesmos metros: o andar');
  const m = E.mapa({ ruas: [{ rua: 'X', impar: [pr('X-01'), pr('X-03')], par: [] }], metros: { 'X-01': 7.5 } });
  assert.deepStrictEqual([m.posicoes['X-01-01-01'].metros, m.posicoes['X-03-01-01'].metros], [7.5, null], 'o prédio sem metro: null'); }

/* ═══ F — a rota e a tela ═══ */
(async () => {
  P.mudar({ acao: 'marco', tipo: 'bancada', x: 960, y: 450 }, 'chefe', Date.UTC(2026, 11, 20));
  const rotas = require('../lib/checkout/rotas-enderecos');
  let saida = null;
  const h = rotas.criar({ prefixo: '/x', marca: { LOGO: 'l', PREFIXO: '/x', NOME: 'n' }, agora: () => Date.now(), json: (res, st, obj) => { saida = { st, obj }; },
    readBody: async () => ({}), validarSessao: () => ({ nome: 'quem' }), souAdmin: () => false });
  await h({ headers: {} }, {}, new URL('http://h/x/enderecos-planta'), 'GET');
  assert.deepStrictEqual([saida.st, saida.obj.distancia.ok, saida.obj.distancia.predios['B-03'], saida.obj.distancia.aproximado], [200, true, D.doGalpao().predios['B-03'], true]);
  const html = fs.readFileSync(path.join(raiz, 'lib', 'checkout', 'painel', 'enderecos.html'), 'utf8');
  assert.ok(html.indexOf("distanciaPlanta = j.distancia || null;") >= 0, 'a tela guarda os metros da planta');
  assert.ok(/selecao\.length === 1 && distanciaPlanta && distanciaPlanta\.ok && distanciaPlanta\.predios \? distanciaPlanta\.predios\[selecao\[0\]\] : null/.test(html), 'um prédio só');
  assert.ok(html.indexOf("(Number.isFinite(dm) ? ' · 🚶 ≈ ' + Math.round(dm) + ' m da bancada' : '')") >= 0, '"≈ X m da bancada" — sem número, nada');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('✓ teste-galpao-distancia: os metros (≈) da 🧰 bancada até cada prédio pelo corredor do desenho, na escala das medidas (a amostra torta sai, contada; poucas = sem metros), e o esforço põe a de menos metros primeiro na mesma zona');
})().catch((e) => { console.error(e); process.exit(1); });
