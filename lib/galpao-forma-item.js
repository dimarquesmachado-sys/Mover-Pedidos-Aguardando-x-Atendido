'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-forma-item.js — CAIXAS FECHADAS E SOLTAS DO MESMO PRODUTO NA MESMA POSIÇÃO (23/12/2026 — passo 6g4a do norte do
   estoque, docs/NORTE-ESTOQUE-INTELIGENTE.md, a decisão D22).

   O dono, perguntado se a peça solta da devolução pode ficar junto das caixas fechadas do mesmo produto: no alto, "aí tranquilo,
   manda guardar num local novo embaixo e fácil"; embaixo e com espaço, "pede pra colocar junto sim, é melhor".

   A contagem de uma posição guarda UM item por produto com uma marca só — `master` (tudo ali é caixa fechada, com as `por_caixa`).
   Pra pôr a solta junto sem perder as caixas, o item `master` ganha `soltas`: quantas das peças dele ali estão FORA de caixa.
     · `qtd` continua o total de peças da posição;
     · as caixas fechadas são (qtd − soltas) ÷ por_caixa — e isso tem que fechar em caixas inteiras;
     · sem `soltas` (toda contagem de antes de 23/12), 0: lê igual a sempre.
   Esta peça é a ÚNICA que faz essa conta: quem lia `qtd ÷ por_caixa` como "caixas" passa a perguntar aqui (o quanto cabe —
   lib/galpao-palete; a troca — lib/galpao-troca; o juntar — lib/galpao-juntar). Quem GRAVA `soltas`: a contagem (lib/galpao-estoque ›
   definir), e a separação, a entrada e o ➡️ Mover mantêm (depoisDeTirar, depoisDeEntrar, depoisDeLevar, abaixo). As telas e o 📥 Guardar
   da solta: 6g4b–6g4d.

   formaDoItem(it) → { caixas, soltas, por_caixa }
     · o item que não é `master` (a peça solta, ou a contagem sem a resposta): { caixas: 0, soltas: qtd, por_caixa: null };
     · `master` com as peças por caixa: as caixas fechadas e as soltas — `caixas: null` quando a conta não fecha (não se sabe quantas
       caixas inteiras há: nunca 3,2 caixas, nunca um chute);
     · `master` sem as peças por caixa: { caixas: null, soltas, por_caixa: null } (quantas caixas, não se sabe);
     · o que não dá pra ler (sem item, quantidade torta, mais soltas que peças): { caixas: null, soltas: null, por_caixa }.
   A posição das 📦 caixas COM CÓDIGO (`lpn`) não passa por aqui: cada caixa tem o registro dela (lib/galpao-estoque) e ali não entra
   peça solta (D22: só a caixa master sem código).
   soltasDe(it) → as soltas do item `master` (inteiro > 0), ou 0.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
function soltasDe(it) {
  const s = it && it.soltas;
  return it && it.master === true && Number.isInteger(s) && s > 0 ? s : 0;
}
function formaDoItem(it) {
  const q = it ? it.qtd : null;
  if (!it || !Number.isInteger(q) || q < 0) return { caixas: null, soltas: null, por_caixa: null };
  if (it.master !== true) return { caixas: 0, soltas: q, por_caixa: null };
  const pc = Number.isInteger(it.por_caixa) && it.por_caixa >= 2 ? it.por_caixa : null, s = soltasDe(it);
  if (s > q) return { caixas: null, soltas: null, por_caixa: pc };
  if (!pc) return { caixas: null, soltas: s, por_caixa: null };
  return { caixas: (q - s) % pc === 0 ? (q - s) / pc : null, soltas: s, por_caixa: pc };
}
/* ═══ 23/12 (6g4c, 6g4d) — O QUE FICA NA POSIÇÃO depois de tirar ou de pôr peças: a marca de caixa master e as soltas.
   → { master: true | false | undefined (pendente: não se sabe), soltas }. A posição que fica SEM caixa fechada nenhuma é de peça solta
   (`master: false`): "0 caixas + 7 soltas" não é posição de caixa.

   depoisDeTirar(it, n) — a separação tirou n peças:
     · a solta sai PRIMEIRO (o dono, 05/12: "a separação tira primeiro da unidade solta"); só o que faltar sai das caixas;
     · saiu caixa inteira (o que sobrou nas caixas fecha em caixas inteiras): a marca fica, com as soltas que restaram;
     · abriu uma caixa: na posição que JÁ tinha soltas (D22), as que sobraram da caixa aberta somam às soltas e a marca fica (são
       caixas fechadas + soltas contadas); na que era só de caixas fechadas, como sempre — "não" (a caixa aberta: o dono, 05/12:
       "nunca deixar uma caixa master semiaberta" — a sobra vai pra posição das soltas, e a tela diz).
   depoisDeEntrar(it, n) — a entrada pôs n peças:
     · chegaram caixas inteiras (n fecha em caixas): a marca fica, as soltas são as de antes;
     · chegou peça solta: na posição que já tinha soltas, soma a elas; na que era só de caixas fechadas, como sempre — "não" (até o
       6g4d: o 📥 Guardar da peça solta junto das caixas, embaixo).
   O item sem as peças por caixa, ou que não fecha (não se sabe quantas caixas há), segue a regra de sempre pelo total. ═══ */
function ficou(pc, pecasEmCaixa, soltas, tinhaSoltas) {
  const resto = pecasEmCaixa % pc, caixas = (pecasEmCaixa - resto) / pc;
  if (!resto) return caixas > 0 ? { master: true, soltas } : { master: false, soltas: 0 };
  return tinhaSoltas && caixas > 0 ? { master: true, soltas: soltas + resto } : { master: false, soltas: 0 };
}
function depoisDe(it, pecas, soltas) {
  if (!it) return { master: undefined, soltas: 0 };
  if (it.master === false) return { master: false, soltas: 0 };
  const f = formaDoItem(it);
  if (it.master !== true || !f.por_caixa) return { master: undefined, soltas: 0 };
  if (f.caixas === null) return { master: (it.qtd + pecas + soltas) % f.por_caixa === 0, soltas: 0 };   /* (a conta de antes não fechava: pelo total, como sempre) */
  return ficou(f.por_caixa, f.caixas * f.por_caixa + pecas, f.soltas + soltas, f.soltas > 0);
}
function depoisDeTirar(it, n) {
  const s = soltasDe(it), das = Math.min(s, n);
  return depoisDe(it, -(n - das), -das);
}
function depoisDeEntrar(it, n) {
  const f = it ? formaDoItem(it) : null, inteiras = !!(f && f.por_caixa) && n % f.por_caixa === 0;
  if (f && f.por_caixa && f.caixas !== null && !inteiras && f.soltas > 0) return { master: true, soltas: f.soltas + n };   /* (peça solta onde já há soltas: soma) */
  return depoisDe(it, n, 0);
}
/* (23/12, 6g4a2) depoisDeLevar(it, pecasEmCaixa, soltas) — o ➡️ Mover levou caixas fechadas inteiras (`pecasEmCaixa`, múltiplo das peças por
   caixa) e/ou soltas da posição mista, DIZENDO qual (não é a separação: a solta não sai primeiro): o que fica. Sem caixa fechada
   nenhuma, a posição fica de peça solta ("não") */
function depoisDeLevar(it, pecasEmCaixa, soltas) { return depoisDe(it, -pecasEmCaixa, -soltas); }
module.exports = { formaDoItem, soltasDe, depoisDeTirar, depoisDeEntrar, depoisDeLevar };
