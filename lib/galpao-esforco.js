'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-esforco.js — O ESFORÇO DE CADA POSIÇÃO: A ZONA E O ANDAR (16/12/2026 — passo 6e do norte do estoque,
   docs/NORTE-ESTOQUE-INTELIGENTE.md)

   Sem o custo de cada lugar, "perto" e "embaixo" são achismo (o dono, 15/12: "não guardar no alto o que sai muito, não mexer a
   empilhadeira à toa … o estoquista andar o mínimo"). Cada posição da planta ganha:
     · a ZONA, pela altura REAL (das medidas — lib/galpao-medidas), nunca pelo número do nível:
         🟢 ouro          estante com o topo da bandeja entre 40 e 160 cm do chão (D2); o chão do porta-palete na frente da rua;
         🟡 mão           estante baixa (o topo abaixo de 40 cm: agachar) ou alta mas no alcance (até 180 cm, D2); o chão do
                          porta-palete no fundo da rua;
         🟠 escada        bandeja com o topo acima de 180 cm (D2);
         🔴 empilhadeira  todo nível aéreo do porta-palete (02 pra cima) — nunca ouro nem mão;
         ⛔ fora          o nível do porta-palete com a longarina acima de onde a empilhadeira guarda palete (D16: o topo até
                          530 cm — a Paletrans PTL 1654 Fast sobe 5,40 m, menos os 10 cm pra passar o palete por cima dela).
                          Não recebe palete.
       A estante sem a altura da bandeja medida fica SEM ZONA ("não sabida" — não chuta pelo número da bandeja); o nível aéreo
       do porta-palete sem a altura da longarina fica 🔴 com o ALCANCE NÃO SABIDO (`alcance: null`). O nível com a medida pra
       conferir (a altura livre dá zero ou menos — lib/galpao-medidas › vista) também fica sem número: a medida está trocada.
     · o ANDAR: o prédio contado da ENTRADA da rua (o 1º de cada lado é o da entrada; 01 e 02 ficam de frente um pro outro) e se
       ele fica no FUNDO da rua (da metade pra trás; rua de menos de 4 prédios de comprimento não tem fundo) — a mesma regra do
       relatório 🔥 O que mais sai (lib/checkout/painel/relatorio-saidas-galpao, no navegador).
   A ÁREA DE DEFEITO não tem zona nem andar: não é lugar de guardar estoque bom.

   O CUSTO EM METROS (a soma do andar com a altura) espera a BANCADA de embalagem marcada (D1) e as medidas das ruas: até lá,
   `comparar` põe as posições em ordem — a melhor zona primeiro e, na mesma zona, a mais perto da entrada. Uma ordem, sem
   inventar peso entre andar e subir.
   20/12 (6e2b) — OS METROS DA BANCADA: marcada a 🧰 bancada (6e2a), cada posição ganha `metros` — o caminho da bancada até a
   frente do prédio pelo corredor, tirado do desenho na escala das medidas (lib/galpao-distancia; "≈", a escolha do dono). Na
   mesma zona, `comparar` põe primeiro a de MENOS METROS (a que não tem metro — o prédio fora do desenho — depois das que têm, e
   entre elas o andar). Sem a bancada (ou sem a escala), nenhuma posição tem `metros` e a ordem é a de antes. Ainda sem peso
   entre andar e subir: a zona vem primeiro.

   Recalculado a cada leitura (da planta e das medidas de agora — mudou uma das duas, mudou a zona).
     zonaDoNivel(predio, nivel, medida, lugar) → { zona, alcance?, altura, motivo? }   (pura)
     mapa({ ruas, medidas, ehDefeito, metros? }) → { posicoes: { 'A-01-02-01': { codigo, predio, rua, nivel, apto, tipo, zona, altura,
       andar, fundo, metros?, alcance?, defeito?, motivo? } }, por_zona: { ouro, mao, escada, empilhadeira, fora, nao_sabida, defeito },
       alcance_nao_sabido }   (pura; `metros`: { 'A-01': m | null } — com ele, toda posição fora da área de defeito leva `metros`)
     comparar(a, b) — a posição de menos esforço primeiro (pra .sort)
     pegaSemSubir(p) → true (a pessoa alcança do chão) | false (no alto) | null (não se sabe) — pra PEÇA SOLTA (01/01/2027)
     doGalpao() → o mapa da planta e das medidas de agora (+ `aviso` quando o arquivo das medidas não leu) e `distancia`: { ok,
       cm_px, amostras, descartadas, aproximado } | { ok:false, motivo } (lib/galpao-distancia — com ok, as posições têm `metros`)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const ZONAS = ['ouro', 'mao', 'escada', 'empilhadeira'];   /* (da de menos esforço pra de mais; 'fora' não recebe) */
const OURO_DE = 40, OURO_ATE = 160, MAO_ATE = 180;          /* (D2: o topo da bandeja, em cm do chão) */
const ALCANCE_CM = 530;                                     /* (D16: o topo da longarina até onde a empilhadeira guarda palete) */
const MIN_RUA = 4;                                          /* (de quantos prédios de comprimento a rua precisa pra ter fundo) */

/* a zona de um nível de um prédio. `predio`: o da planta (tipo, níveis); `medida`: a vista do prédio (lib/galpao-medidas ›
   vista — niveis_med); `lugar`: { fundo } (o prédio no fundo da rua) */
function zonaDoNivel(predio, nivel, medida, lugar) {
  const nm = medida && Array.isArray(medida.niveis_med) ? medida.niveis_med.find((x) => x && x.nivel === nivel) : null;
  const conferir = !!(nm && nm.conferir);
  const alt = nm && Number.isFinite(nm.altura) ? nm.altura : null;
  if (predio.sala === true) return { zona: 'escada', altura: null, motivo: 'no mezanino: precisa subir' };   /* (24/12: a sala MZ — o chão dela não é o chão do galpão) */
  if (predio.tipo === 'palete') {
    if (nivel === 1) return { zona: lugar && lugar.fundo ? 'mao' : 'ouro', altura: 0 };   /* (o chão: pega sem subir) */
    if (alt === null || conferir) return { zona: 'empilhadeira', alcance: null, altura: conferir ? null : alt, motivo: conferir ? 'a medida do nível está pra conferir' : 'sem a altura da longarina medida' };
    if (alt > ALCANCE_CM) return { zona: 'fora', alcance: false, altura: alt, motivo: 'acima de onde a empilhadeira guarda palete (' + ALCANCE_CM + ' cm)' };
    return { zona: 'empilhadeira', alcance: true, altura: alt };
  }
  if (alt === null || conferir) return { zona: null, altura: null, motivo: conferir ? 'a medida do nível está pra conferir' : 'sem a altura da bandeja medida' };
  return { zona: alt < OURO_DE ? 'mao' : alt <= OURO_ATE ? 'ouro' : alt <= MAO_ATE ? 'mao' : 'escada', altura: alt };
}

/* as posições de um prédio (de baixo pra cima; o nível em chapa tem um lugar só — lib/galpao-planta › aptosNoNivel) */
function posicoesDe(p) {
  const l = [], dois = (n) => String(n).padStart(2, '0'), { aptosNoNivel } = require('./galpao-planta');
  for (let n = 1; n <= p.niveis; n++) {
    for (let a = 1; a <= aptosNoNivel(p, n); a++) l.push({ codigo: p.codigo + '-' + dois(n) + '-' + dois(a), nivel: n, apto: a });
  }
  return l;
}

function mapa(o) {
  const op = o || {}, ehDefeito = typeof op.ehDefeito === 'function' ? op.ehDefeito : () => false;
  const medidas = op.medidas && typeof op.medidas === 'object' ? op.medidas : {};
  const metros = op.metros && typeof op.metros === 'object' ? op.metros : null;
  const posicoes = {}, por_zona = { ouro: 0, mao: 0, escada: 0, empilhadeira: 0, fora: 0, nao_sabida: 0, defeito: 0 };
  let alcanceNaoSabido = 0;
  for (const r of Array.isArray(op.ruas) ? op.ruas : []) {
    const comp = Math.max(r.impar.length, r.par.length);
    for (const lado of [r.impar, r.par]) {
      lado.forEach((p, i) => {
        const andar = i + 1, fundo = comp >= MIN_RUA && andar * 2 > comp;
        for (const pos of posicoesDe(p)) {
          const base = { codigo: pos.codigo, predio: p.codigo, rua: p.rua, nivel: pos.nivel, apto: pos.apto, tipo: p.tipo };
          /* 22/12 — a posição do prédio AVULSO (o C-00) é ESPECIAL (o dono: "C-00 é especial … tem q ter tratamento diferente" — "caixas
             grandes e volumosas … produto repetido, no máximo uns 3 diferentes"): quem escolhe o que vai pra lá é a equipe. A marca vai na
             posição, e cada escolha automática (a casa, o onde guardar, o juntar, a troca) a respeita */
          if (p.avulso === true) base.avulso = true;
          if (p.sala === true) base.sala = true;   /* (24/12: o mezanino) */
          let def = false;
          try { def = !!ehDefeito(pos.codigo); } catch (e) { def = false; }
          if (def) { posicoes[pos.codigo] = Object.assign(base, { zona: null, altura: null, andar: null, fundo: null, defeito: true, motivo: 'área de defeito' }); por_zona.defeito++; continue; }
          const z = zonaDoNivel(p, pos.nivel, medidas[p.codigo], { fundo });
          posicoes[pos.codigo] = Object.assign(base, z, { andar, fundo }, metros ? { metros: Number.isFinite(metros[p.codigo]) ? metros[p.codigo] : null } : {});
          por_zona[z.zona || 'nao_sabida']++;
          if (z.alcance === null) alcanceNaoSabido++;
        }
      });
    }
  }
  return { posicoes, por_zona, alcance_nao_sabido: alcanceNaoSabido };
}

/* a posição de menos esforço primeiro: a zona (sem zona, fora e defeito por último), depois (20/12) os METROS da bancada (a que
   tem antes da que não tem), depois o andar, depois o código */
function comparar(a, b) {
  const z = (x) => { const i = x ? ZONAS.indexOf(x.zona) : -1; return i < 0 ? ZONAS.length : i; };
  const n = (x) => (x && Number.isFinite(x.andar) ? x.andar : Infinity);
  const m = (x) => (x && Number.isFinite(x.metros) ? x.metros : Infinity);
  const ordem = (p, q) => (p === q ? 0 : p < q ? -1 : 1);
  return z(a) - z(b) || ordem(m(a), m(b)) || ordem(n(a), n(b)) || ((a && a.codigo) < (b && b.codigo) ? -1 : (a && a.codigo) > (b && b.codigo) ? 1 : 0);
}

/* o mapa do galpão de agora: a planta (com o que o painel mudou) e as medidas da equipe */
function doGalpao() {
  const P = require('./galpao-planta'), M = require('./galpao-medidas');
  const t = M.todas(), ruas = P.ruas();
  /* 20/12 (6e2b): os metros da bancada — o que não deu (sem bancada, sem escala, desenho que não leu) não derruba a zona */
  let distancia;
  try { distancia = require('./galpao-distancia').doGalpao({ ruas, medidas: t.medidas }); } catch (e) { distancia = { ok: false, motivo: 'a conta dos metros falhou (' + e.message + ')' }; }
  const r = mapa({ ruas, medidas: t.medidas, ehDefeito: P.ehDefeito, metros: distancia.ok ? distancia.predios : null });
  r.distancia = distancia.ok ? { ok: true, cm_px: distancia.cm_px, amostras: distancia.amostras, descartadas: distancia.descartadas, aproximado: true } : { ok: false, motivo: distancia.motivo };
  return Object.assign(r, t.aviso ? { aviso: t.aviso } : {});
}

/* 01/01/2027 (auditoria do GPT, GW07) — A PEÇA SOLTA SE PEGA DAQUI SEM SUBIR? O dono: "a preferência é guardar as soltas embaixo, fácil de
   pegar. Se essas caixas mãe estiverem embaixo no piso ou 1 nível acima é tranquilo" … "Sendo embaixo ou onde o funcionário alcança fácil,
   tanto faz". A ZONA não responde isso sozinha: no porta-palete, do 02 pra cima é tudo 🔴 (o PALETE sobe de empilhadeira), mas metade dos
   02 do galpão tem a longarina entre 63 e 110 cm do chão — a mão alcança. Então, no porta-palete vale a altura da longarina, com a mesma
   régua da altura boa da estante (OURO_ATE, 160 cm); na estante, a zona. O 02 com a longarina a 2 m é no alto.
   `p`: a posição do mapa → true | false | null (sem a medida, ou a área de defeito: a altura não decide nada lá) */
function pegaSemSubir(p) {
  if (!p || p.defeito) return null;
  if (p.zona === 'ouro' || p.zona === 'mao') return true;
  if (p.zona === 'escada' || p.zona === 'fora') return false;
  if (p.zona === 'empilhadeira') return Number.isFinite(p.altura) ? p.altura <= OURO_ATE : false;   /* (sem a medida da longarina: no alto, como sempre foi) */
  return null;
}

module.exports = { pegaSemSubir, ZONAS, OURO_DE, OURO_ATE, MAO_ATE, ALCANCE_CM, MIN_RUA, zonaDoNivel, mapa, comparar, doGalpao };
