'use strict';
/* ════════════════════════════════════════════════════════════════════════
   lib/galpao-distancia.js — OS METROS DA 🧰 BANCADA ATÉ CADA PRÉDIO, PELO CORREDOR (20/12/2026 — passo 6e2b do
   docs/NORTE-ESTOQUE-INTELIGENTE.md, a decisão D1)

   O dono (20/12) marcou a bancada no desenho da planta (6e2a: lib/galpao-planta › marcos) pra "a distância de cada posição
   vira[r] metros e a escolha da casa melhora[r]". Perguntado como tirar os metros — o desenho da planta bate com as medidas ao
   longo da rua, mas não foi feito em escala certinha em todas as direções —, ele escolheu "Aproximado pelo desenho": tudo sai
   do desenho e a tela mostra "≈". Então aqui:
     · A ESCALA (cm por px do desenho) vem das MEDIDAS DA EQUIPE (lib/galpao-medidas): de um prédio medido (vão + coluna) até o
       vizinho do mesmo lado da rua, no desenho, são tantos px — e na vida real, (vão de um + vão do outro) ÷ 2 + a coluna. A
       escala é a MÉDIA das amostras que ficam a até FORA_DA_CURVA da MEDIANA: o desenho não é exato em todo lugar (o A-15 e o
       A-17 estão desenhados com um vão entre eles; o B-01, de 1,20 m, está desenhado quase do tamanho dos de 2,30 m), e a
       amostra torta sai da conta — CONTADA (`descartadas`). Menos de MIN_AMOSTRAS que ficam, ou mais de um terço descartado (aí
       não é o desenho torto num canto, é a medida ou o desenho errado), = SEM METROS (com o motivo) — número errado é pior que
       número ausente.
     · O CAMINHO é o mais curto da bancada até a frente do prédio ANDANDO PELO CORREDOR: o galpão (a moldura do desenho) vira uma
       grade de CELULA px; os prédios (todos os do desenho, com uma borda de BORDA px pra fechar a fresta de 4-5 px que o desenho
       deixa entre um prédio e o vizinho, e entre as costas de duas ruas) são parede; a pessoa anda em 8 direções (a diagonal
       vale √2). As PAREDES que o desenho tem (as faixas "Parede: …" — atrás do E, da J par, da K) também são parede (Codex
       #1431: sem elas o caminho pra G/H e pra J/K atravessava a parede em vez de dar a volta pela passagem). O prédio é
       alcançado pela FRENTE — o lado virado pro corredor da rua dele (Codex #1431: por trás do prédio, ou pela ponta da fileira,
       a distância saía menor que a de verdade): a rua corre no sentido em que os prédios de um mesmo lado se espalham no desenho
       (a rua de um prédio só: pelo formato do nome da rua) e a frente é o lado virado pro nome da rua, que fica no corredor. A
       rua sem o nome no desenho, ou sem sentido que se tire, aceita qualquer lado (contado em `sem_frente`). A bancada marcada em
       cima de um prédio vai pra célula livre mais perto (até PROCURA células); mais longe que isso = erro (marque de novo).
     · O que o desenho NÃO tem (uma pilha no chão, o vão embaixo do mezanino) o caminho não vê: é "≈", como o dono escolheu.
   O prédio que o painel acrescentou e ainda não está no desenho, ou que o caminho não alcança, fica SEM METROS (null) — nunca
   zero, nunca o do vizinho.

     escala({ geo, ruas, medidas }) → { ok:true, cm_px, amostras, descartadas } | { ok:false, motivo }   (pura)
     frentes({ geo, ruas }) → { 'A-01': 'cima'|'baixo'|'esq'|'dir'|null }                                 (pura)
     paredes(html) → [[x, y, largura, altura], …] — as paredes desenhadas                                (pura)
     caminhos({ geo, de: { x, y }, frentes? }) → { ok:true, px: { 'A-01': px | null } } | { ok:false, motivo }   (pura; geo.paredes
       entra como parede)
     metros({ geo, ruas, medidas, bancada }) → { ok:true, predios: { 'A-01': m | null }, cm_px, amostras, descartadas, sem_frente,
                                                aproximado:true }
                                             | { ok:false, motivo }                                     (pura)
     doGalpao({ ruas, medidas }) → o mesmo, da bancada marcada de agora e do desenho de verdade (a conta guardada enquanto a
       bancada, a planta e a escala não mudam)
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const CELULA = 4;          /* px do desenho por célula da grade (o corredor mais estreito do desenho tem ~70 px) */
const BORDA = 4;           /* px em volta de cada prédio que também são parede (a fresta entre dois prédios é de 4-5 px) */
const PROCURA = 15;        /* células em volta da bancada marcada em cima de um prédio pra achar o corredor */
const MIN_AMOSTRAS = 3;
const FORA_DA_CURVA = 0.15;   /* (15% pra mais ou pra menos da mediana) */
const DESENHO = path.join(__dirname, 'checkout', 'painel', 'planta-galpao.html');

const num = (v) => typeof v === 'number' && isFinite(v);

/* ── a escala ── */
function escala(o) {
  const x = o || {}, geo = x.geo, medidas = x.medidas && typeof x.medidas === 'object' ? x.medidas : {};
  if (!geo || !Array.isArray(geo.predios)) return { ok: false, motivo: 'sem o desenho da planta' };
  const ret = {};
  for (const p of geo.predios) ret[p[0]] = p;
  const centro = (r) => [r[1] + r[3] / 2, r[2] + r[4] / 2];
  const med = (c) => { const m = medidas[c]; return m && num(m.vao) && m.vao > 0 && num(m.montante) && m.montante > 0 ? m : null; };
  const amostras = [];
  for (const r of Array.isArray(x.ruas) ? x.ruas : []) {
    for (const lado of [r.impar, r.par]) {
      for (let i = 0; i + 1 < (lado || []).length; i++) {
        const a = lado[i].codigo, b = lado[i + 1].codigo, ma = med(a), mb = med(b);
        if (!ma || !mb || !ret[a] || !ret[b]) continue;
        const ca = centro(ret[a]), cb = centro(ret[b]), px = Math.hypot(ca[0] - cb[0], ca[1] - cb[1]);
        if (!(px > 0)) continue;
        amostras.push(((ma.vao + mb.vao) / 2 + ma.montante) / px);
      }
    }
  }
  const poucos = (n) => ({ ok: false, motivo: 'poucos prédios vizinhos medidos (vão e coluna) pra tirar a escala do desenho (' + n + ' de ' + MIN_AMOSTRAS + ')' });
  if (amostras.length < MIN_AMOSTRAS) return poucos(amostras.length);
  const ord = amostras.slice().sort((p, q) => p - q), meio = ord.length >> 1;
  const mediana = ord.length % 2 ? ord[meio] : (ord[meio - 1] + ord[meio]) / 2;
  const ficam = ord.filter((v) => Math.abs(v - mediana) <= mediana * FORA_DA_CURVA), descartadas = ord.length - ficam.length;
  if (descartadas * 3 > ord.length) return { ok: false, motivo: 'as medidas dos prédios não batem com o desenho (' + descartadas + ' de ' + ord.length + ' vizinhos fora da escala) — confira o vão e a coluna medidos' };
  if (ficam.length < MIN_AMOSTRAS) return poucos(ficam.length);
  const cm = ficam.reduce((a, v) => a + v, 0) / ficam.length;
  return { ok: true, cm_px: Math.round(cm * 1000) / 1000, amostras: ficam.length, descartadas };
}

/* ── a frente de cada prédio: o lado virado pro corredor da rua dele ── */
function frentes(o) {
  const x = o || {}, geo = x.geo, r = {};
  if (!geo || !Array.isArray(geo.predios)) return r;
  const ret = {}, nome = {};
  for (const p of geo.predios) ret[p[0]] = p;
  for (const q of Array.isArray(geo.ruas) ? geo.ruas : []) nome[q[0]] = q;
  const centro = (q) => [q[1] + q[3] / 2, q[2] + q[4] / 2];
  for (const rua of Array.isArray(x.ruas) ? x.ruas : []) {
    const lados = [rua.impar || [], rua.par || []].map((l) => l.map((p) => ret[p.codigo]).filter(Boolean));
    const n = nome[rua.rua];
    /* o sentido da rua: pra onde os prédios de um mesmo lado se espalham; sem isso, o formato do nome dela */
    let eixo = null, dx = 0, dy = 0;
    for (const l of lados) {
      if (l.length < 2) continue;
      const cs = l.map(centro), xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
      dx = Math.max(dx, Math.max(...xs) - Math.min(...xs)); dy = Math.max(dy, Math.max(...ys) - Math.min(...ys));
    }
    if (dx !== dy) eixo = dx > dy ? 'h' : 'v';
    else if (n && n[3] !== n[4]) eixo = n[3] > n[4] ? 'h' : 'v';
    for (const l of lados) {
      for (const p of l) {
        if (!n || !eixo) { r[p[0]] = null; continue; }
        const c = centro(p), cn = centro(n);
        r[p[0]] = eixo === 'h' ? (cn[1] < c[1] ? 'cima' : 'baixo') : (cn[0] < c[0] ? 'esq' : 'dir');
      }
    }
  }
  return r;
}

/* ── as paredes que o desenho tem (as faixas com o nome "Parede: …") ── */
const RX_PAREDE = /<div role="img" aria-label="Parede[^"]*" style="position: absolute; left: (-?\d+(?:\.\d+)?)px; top: (-?\d+(?:\.\d+)?)px; width: (\d+(?:\.\d+)?)px; height: (\d+(?:\.\d+)?)px/g;
function paredes(html) {
  const l = [];
  String(html == null ? '' : html).replace(RX_PAREDE, (t0, a, b, c, d) => { l.push([Number(a), Number(b), Number(c), Number(d)]); return t0; });
  return l;
}

/* ── o caminho pelo corredor (Dijkstra na grade, 8 direções) ── */
function caminhos(o) {
  const x = o || {}, geo = x.geo, de = x.de;
  if (!geo || !Array.isArray(geo.moldura) || !Array.isArray(geo.predios)) return { ok: false, motivo: 'sem o desenho da planta' };
  if (!de || !num(de.x) || !num(de.y)) return { ok: false, motivo: 'sem a bancada marcada' };
  const [mx, my, mw, mh] = geo.moldura, W = Math.ceil(mw / CELULA), H = Math.ceil(mh / CELULA);
  if (!(W > 0) || !(H > 0)) return { ok: false, motivo: 'a moldura do desenho veio sem tamanho' };
  const parede = new Uint8Array(W * H);
  const celX = (px) => Math.floor((px - mx) / CELULA), celY = (py) => Math.floor((py - my) / CELULA);
  const cx = (i) => mx + (i + 0.5) * CELULA, cy = (j) => my + (j + 0.5) * CELULA;
  /* (os prédios e as paredes do desenho: [x, y, largura, altura] — o prédio tem o código na frente) */
  const blocos = geo.predios.map((r) => r.slice(1)).concat((Array.isArray(geo.paredes) ? geo.paredes : []).filter((w) => Array.isArray(w) && w.length === 4 && w.every(num)));
  for (const r of blocos) {
    const x0 = r[0] - BORDA, y0 = r[1] - BORDA, x1 = r[0] + r[2] + BORDA, y1 = r[1] + r[3] + BORDA;
    for (let j = Math.max(0, celY(y0)); j <= Math.min(H - 1, celY(y1)); j++) {
      for (let i = Math.max(0, celX(x0)); i <= Math.min(W - 1, celX(x1)); i++) {
        if (cx(i) >= x0 && cx(i) <= x1 && cy(j) >= y0 && cy(j) <= y1) parede[j * W + i] = 1;
      }
    }
  }
  /* a bancada: a célula dela, ou a livre mais perto */
  let bi = celX(de.x), bj = celY(de.y);
  if (bi < 0 || bj < 0 || bi >= W || bj >= H) return { ok: false, motivo: 'a bancada está marcada fora do galpão no desenho — marque de novo' };
  if (parede[bj * W + bi]) {
    let ach = null, melhor = Infinity;
    for (let j = Math.max(0, bj - PROCURA); j <= Math.min(H - 1, bj + PROCURA); j++) {
      for (let i = Math.max(0, bi - PROCURA); i <= Math.min(W - 1, bi + PROCURA); i++) {
        const d = (i - bi) * (i - bi) + (j - bj) * (j - bj);
        if (!parede[j * W + i] && d < melhor) { melhor = d; ach = [i, j]; }
      }
    }
    if (!ach) return { ok: false, motivo: 'a bancada está marcada em cima dos prédios, longe do corredor — marque de novo' };
    [bi, bj] = ach;
  }
  /* Dijkstra (a fila: um heap binário de índices) */
  const dist = new Float64Array(W * H).fill(Infinity), heap = [], pos = (k) => dist[k];
  const sobe = (n) => { while (n > 0) { const p = (n - 1) >> 1; if (pos(heap[p]) <= pos(heap[n])) break; [heap[p], heap[n]] = [heap[n], heap[p]]; n = p; } };
  const desce = (n) => { for (;;) { const l = 2 * n + 1, r = l + 1; let m = n; if (l < heap.length && pos(heap[l]) < pos(heap[m])) m = l; if (r < heap.length && pos(heap[r]) < pos(heap[m])) m = r; if (m === n) return; [heap[m], heap[n]] = [heap[n], heap[m]]; n = m; } };
  const ini = bj * W + bi;
  dist[ini] = 0; heap.push(ini);
  const feito = new Uint8Array(W * H), D = Math.SQRT2;
  const passos = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, D], [1, -1, D], [-1, 1, D], [-1, -1, D]];
  while (heap.length) {
    const k = heap[0], ult = heap.pop();
    if (heap.length) { heap[0] = ult; desce(0); }
    if (feito[k]) continue;
    feito[k] = 1;
    const i = k % W, j = (k - i) / W;
    for (const [di, dj, c] of passos) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
      const nk = nj * W + ni;
      if (parede[nk] || feito[nk]) continue;
      /* a diagonal não corta a quina de um prédio */
      if (di && dj && (parede[j * W + ni] || parede[nj * W + i])) continue;
      const nd = dist[k] + c;
      if (nd < dist[nk]) { dist[nk] = nd; heap.push(nk); sobe(heap.length - 1); }   /* (a entrada velha dela fica no heap e é pulada: feito) */
    }
  }
  /* cada prédio: a célula livre mais perto da bancada, encostada na FRENTE dele (a faixa de BORDA + 2 células do lado do
     corredor, ao longo do lado inteiro); sem a frente sabida, em qualquer lado */
  const px = {}, fr = x.frentes && typeof x.frentes === 'object' ? x.frentes : {};
  let semFrente = 0;
  const fundo = BORDA + 2 * CELULA;
  for (const r of geo.predios) {
    const lado = fr[r[0]];
    const L = r[1], T = r[2], R = r[1] + r[3], B = r[2] + r[4];
    let faixa;
    if (lado === 'cima') faixa = [L, T - fundo, R, T];
    else if (lado === 'baixo') faixa = [L, B, R, B + fundo];
    else if (lado === 'esq') faixa = [L - fundo, T, L, B];
    else if (lado === 'dir') faixa = [R, T, R + fundo, B];
    else { faixa = [L - fundo, T - fundo, R + fundo, B + fundo]; semFrente++; }
    let best = Infinity;
    for (let j = Math.max(0, celY(faixa[1])); j <= Math.min(H - 1, celY(faixa[3])); j++) {
      for (let i = Math.max(0, celX(faixa[0])); i <= Math.min(W - 1, celX(faixa[2])); i++) {
        if (cx(i) < faixa[0] || cx(i) > faixa[2] || cy(j) < faixa[1] || cy(j) > faixa[3]) continue;
        const k = j * W + i;
        if (!parede[k] && dist[k] < best) best = dist[k];
      }
    }
    px[r[0]] = best === Infinity ? null : Math.round(best * CELULA * 10) / 10;
  }
  return { ok: true, px, sem_frente: semFrente };
}

/* ── os metros ── */
function metros(o) {
  const x = o || {};
  if (!x.bancada) return { ok: false, motivo: 'a 🧰 bancada ainda não foi marcada no desenho da planta' };
  const e = escala(x);
  if (!e.ok) return e;
  const c = caminhos({ geo: x.geo, de: x.bancada, frentes: frentes({ geo: x.geo, ruas: x.ruas }) });
  if (!c.ok) return c;
  const predios = {};
  for (const r of Array.isArray(x.ruas) ? x.ruas : []) {
    for (const p of (r.impar || []).concat(r.par || [])) {
      const v = c.px[p.codigo];
      predios[p.codigo] = num(v) ? Math.round(v * e.cm_px / 10) / 10 : null;   /* (px × cm/px ÷ 100, com uma casa) */
    }
  }
  return { ok: true, predios, cm_px: e.cm_px, amostras: e.amostras, descartadas: e.descartadas, sem_frente: c.sem_frente, aproximado: true };
}

/* ── o galpão de agora ── */
let geoGuardada = null, guardada = null;
function geoDoDesenho() {
  if (!geoGuardada) {
    const html = fs.readFileSync(DESENHO, 'utf8');
    geoGuardada = Object.assign(require('./checkout/painel/relatorio-planta-galpao').geometria(html), { paredes: paredes(html) });
  }
  return geoGuardada;
}
function doGalpao(o) {
  const x = o || {}, P = require('./galpao-planta');
  const mc = P.marcos();
  if (!mc.ok) return { ok: false, motivo: 'não deu pra ler onde está a bancada (' + mc.erro + ')' };
  if (!mc.bancada) return { ok: false, motivo: 'a 🧰 bancada ainda não foi marcada no desenho da planta' };
  let geo;
  try { geo = geoDoDesenho(); } catch (e) { return { ok: false, motivo: 'o desenho da planta não leu (' + e.message + ')' }; }
  const ruas = x.ruas || P.ruas();
  let medidas = x.medidas;
  if (!medidas) medidas = require('./galpao-medidas').todas().medidas;
  /* a conta é guardada enquanto a bancada, a planta e a escala forem as mesmas (o caminho é o que pesa) */
  const e = escala({ geo, ruas, medidas });
  if (!e.ok) return e;
  const chave = JSON.stringify([mc.bancada, e.cm_px, e.amostras, ruas.map((r) => [r.rua, (r.impar || []).map((p) => p.codigo), (r.par || []).map((p) => p.codigo)])]);
  if (guardada && guardada.chave === chave) return guardada.r;
  const r = metros({ geo, ruas, medidas, bancada: mc.bancada });
  guardada = { chave, r };
  return r;
}

module.exports = { escala, frentes, paredes, caminhos, metros, doGalpao, CELULA, BORDA, PROCURA, MIN_AMOSTRAS, FORA_DA_CURVA };
