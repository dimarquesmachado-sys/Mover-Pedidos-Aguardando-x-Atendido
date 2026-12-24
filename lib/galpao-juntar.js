'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   lib/galpao-juntar.js — 🧩 JUNTAR E LIBERAR ESPAÇO: A CONTA (18/12/2026 — passo 8b2a do docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O norte, 8b2: "Perder espaço deixando uma caixa só onde cabem 20 acontece depois da separação ir tirando. O 6g evita na entrada;
   o 8b2 conserta o que a saída deixa." A proposta: "🧩 Juntar X: levar as 2 caixas da C-07-02-01 pra C-07-02-02 (fica 1 posição
   livre)". Esta peça só faz a CONTA (pura — quem lê o galpão, as duas empresas e as listas é a rota, 8b2b). Pra UMA empresa (as
   propostas são dos produtos dela), olhando o galpão das DUAS (o espaço é do galpão: a posição com o produto da outra não é "só dele").

   OS PAPÉIS PRIMEIRO (princípio 9 do norte):
     · a CASA de um produto (a fixada pelo admin, ou a sugerida onde ele já está — lib/galpao-casa) NUNCA é origem: a casa não se
       esvazia pra juntar. Ela só RECEBE peça solta do produto dela — e, com OUTRO produto contado nela (das duas empresas: só a
       fixada fica assim), a regra do 📥 Guardar (D6, o Codex no #1400): no porta-palete (um produto por posição) ou na bandeja que já
       tem 2 outros, nada vai pra lá; na bandeja com 1 outro, até o que a ocupação dos dois deixa;
     · a casa de OUTRO produto (das duas empresas) não recebe nada, mesmo sem nada dele lá ainda (o Codex no #1400); sair dela pode;
     · a RESERVA guarda caixa fechada: caixa vai pra outra posição de reserva do MESMO produto, na MESMA forma (caixa master sem
       código com a mesma caixa — a regra do ➡️ Mover, até 2 cm por lado — e as mesmas peças por caixa; ou caixas com código de
       medida IGUAL, todas as das duas posições — o Codex no #1400: a conta do quanto cabe usa UMA caixa de referência (a 1ª pelo
       código, depois de juntar), e com medidas só parecidas (até 0,5 cm) a posição juntada pode ficar sem conta ou com outra conta (a
       caixa de 20,4 cm cabe 4 onde a de 20 cabe 20); igual, a referência não muda nada) — nunca mistura com peça solta (o ➡️ Mover
       recusaria) nem com outro produto (das duas empresas);
     · peça solta de A/B nunca vai pro alto (🟠 escada, 🔴 empilhadeira).

   AS DUAS JUNTADAS:
     1. PRA CASA — a peça SOLTA do produto fora da casa vai pra casa dele, até o que cabe nela (a ocupação da casa com tudo o que tem
        lá, das duas empresas). A casa precisa estar com o produto solto (ou vazia sabida: o 📋 inventário terminado — D18) e com a
        conta do quanto cabe. Sem lugar, fica (a casa pequena é dita no 🏠 Casas, 6f).
     2. RESERVA — as CAIXAS FECHADAS de uma posição de reserva vão TODAS pra outra posição de reserva do mesmo produto que as comporta:
        a de origem fica LIVRE. Só a posição que tem só esse produto (das duas empresas) — senão nada fica livre — e só quando ela está
        mal usada (menos de 20% do que cabe, D7) ou o produto está em 3+ posições (o 🧩 do 10d). O destino é o que já tem mais (menos
        coisa a mexer); a posição que vai ficar livre não recebe, e a que recebe não sai.
   REGRA DE GANHO (princípio 4): só entra a que libera posição inteira, tira peça solta do alto, ou leva a peça solta pra casa — e só se
   cabe no destino (a conta do quanto cabe de cada item, lib/galpao-palete › capacidadeDoItem, com o que já coube — 6c3). O que não tem
   a conta (sem medida) NÃO entra: número errado é pior que número ausente. A ocupação de cada posição é a soma EXATA (sem
   arredondar: o arredondado de lib/galpao-palete › ocupacaoDaPosicao, pra tela, deixava passar uma peça — o Codex no #1400).
   O LIMITE DE PESO (24/12, passo 6h3): a juntada que passaria do limite do destino (lib/galpao-peso-trava) não entra — a peça solta vai até
   o que a casa aguenta; as caixas da reserva, todas ou nenhuma. As juntadas pra mesma bandeja dividem um limite só.
   SÓ O QUE ESTÁ LIVRE: a peça que uma lista de separação aberta escolheu não sai (`livres`, lib/galpao-separacao › livres); a juntada
   de reserva leva TODAS as caixas (com uma reservada, nada).

   propor({ empresa, posicoes, itens, casas, livres, classes, inventario_terminado?, cabeVazia?, limiar?, peso?, kgPeca? }) → { propostas, resumo }
     posicoes: { CODIGO: { zona, tipo } } — as cadastradas, fora a área de defeito (só elas são destino); `tipo`: 'estante' | o porta-palete
     itens: { CODIGO: [{ empresa, sku, qtd, master, por_caixa?, medida?, lpn?, caixas_medidas?, capacidade }] } — o que está contado, das
       duas empresas, fora a área de defeito; `capacidade`: lib/galpao-palete › capacidadeDoItem (com o que já coube)
     casas: [{ empresa, sku, codigo, ja_esta, fixa }] — lib/galpao-casa › juntar
     livres: { SKU: [{ endereco, livre }] } — os desta empresa
     classes: { SKU: 'A' | 'B' | 'C' } — o giro desta empresa
     cabeVazia(codigo, sku) → a capacidade da peça solta numa casa sem ele (como capacidadeDoItem) | null
     peso(codigo) → lib/galpao-peso-trava › restoDe | null; kgPeca(sku, codigo) → o peso de uma peça do item daquela posição | null
     → propostas: [{ empresa, sku, tipo: 'pra_casa' | 'reserva', de, para, qtd, caixas?, libera, do_alto, para_tem, para_cabem }]
       (o que mais ganha primeiro: libera posição, depois tira do alto); resumo: { pra_casa, reserva, posicoes_livres }
   ═══════════════════════════════════════════════════════════════════════════════ */
const GPAL = require('./galpao-palete');
const FormaItem = require('./galpao-forma-item');
const MedidaCaixa = require('./checkout/painel/caixa-medida-galpao');

const LIMIAR = GPAL.LIMIAR_MAL_USADA;   /* (D7: menos de 20% do que cabe) */
const ESPALHADO = 3;                    /* (o 🧩 do 10d: o produto em 3+ posições) */
const ZONAS_ALTO = ['escada', 'empilhadeira'];   /* (🟠/🔴 — lib/galpao-guardar-onde) */
const COM_CASA = ['A', 'B'];
const EPS = 1e-9;

const inteiro = (n) => Number.isInteger(n) && n > 0;
const solta = (it) => it.master !== true && !it.lpn;
/* a ocupação EXATA de uma posição (a soma, item a item, de tem ÷ cabem — como lib/galpao-palete › ocupacaoDaPosicao, sem arredondar):
   um item sem a conta → null (não se sabe quanto sobra); vazia → 0 */
function ocupacaoExata(its) {
  let soma = 0;
  for (const it of its) {
    const c = it.capacidade || null, cabem = GPAL.cabemDe(c), tem = c && c.tem != null ? c.tem : null;
    if (!c || c.caixas == null || tem == null || !(cabem > 0)) return null;
    soma += tem / cabem;
  }
  return soma;
}
/* (o Codex, #1400) as caixas com código só se juntam com TODAS de medida igual: a conta do quanto cabe (lib/galpao-palete ›
   capacidadeDoItem) usa uma caixa de referência — a 1ª pelo código depois de juntar —, e com medidas só parecidas a conta da posição
   juntada muda (ou some: caixas diferentes) */
const mesmasMedidas = (ms) => ms.length > 0 && ['l', 'a', 'p'].every((k) => {
  const v = ms.map((m) => Number(m && m[k]));
  return v.every((n) => n > 0 && n === v[0]);
});

function propor(o) {
  const x = o || {}, EU = String(x.empresa || '');
  const posicoes = x.posicoes && typeof x.posicoes === 'object' ? x.posicoes : {};
  const itens = x.itens && typeof x.itens === 'object' ? x.itens : {};
  const classes = x.classes && typeof x.classes === 'object' ? x.classes : {};
  const limiar = x.limiar > 0 && x.limiar < 1 ? x.limiar : LIMIAR;
  const ali = (c) => (Array.isArray(itens[c]) ? itens[c] : []).filter((it) => it && typeof it.sku === 'string' && it.sku && it.qtd > 0);
  const meu = (c, s) => ali(c).find((it) => it.empresa === EU && it.sku === s) || null;
  /* a ocupação de cada posição (das duas empresas) e o que as propostas já puseram nela */
  const ocup = new Map(), somado = new Map();
  const ocupDe = (c) => {
    if (!ocup.has(c)) ocup.set(c, ocupacaoExata(ali(c)));
    const v = ocup.get(c);
    return v == null ? null : v + (somado.get(c) || 0);
  };
  const somar = (c, q, cabem) => somado.set(c, (somado.get(c) || 0) + q / cabem);
  const alto = (c) => !!(posicoes[c] && ZONAS_ALTO.indexOf(posicoes[c].zona) >= 0);
  /* o que está livre de cada produto em cada posição (o que nenhuma lista escolheu) */
  const livre = (s, c) => {
    const l = (x.livres && Array.isArray(x.livres[s]) ? x.livres[s] : []).find((y) => y && y.endereco === c);
    return l && Number.isInteger(l.livre) && l.livre > 0 ? l.livre : 0;
  };
  /* as casas (de qualquer empresa): a casa nunca é origem; a do produto não recebe caixa de reserva */
  const casasDe = new Map();
  for (const c of Array.isArray(x.casas) ? x.casas : []) {
    if (!c || typeof c.codigo !== 'string' || !c.codigo || typeof c.sku !== 'string') continue;
    const k = c.empresa + '|' + c.sku;
    (casasDe.get(k) || casasDe.set(k, []).get(k)).push(c);
  }
  const ehCasa = (s, cod) => (casasDe.get(EU + '|' + s) || []).some((c) => c.codigo === cod);
  /* (o Codex, #1400 — princípio 9) a casa de OUTRO produto (das duas empresas), mesmo sem nada dele lá ainda, não é destino */
  const casaDeOutro = (s, cod) => [...casasDe.entries()].some(([k, cs]) => k !== EU + '|' + s && cs.some((c) => c.codigo === cod));
  const saem = new Set(), entram = new Set();   /* (a que vai ficar livre não recebe; a que recebe não sai) */
  const propostas = [], pesos = require('./galpao-peso-trava').contaDasSugestoes(x.peso);
  const kgDe = (s, c) => { const k = typeof x.kgPeca === 'function' ? x.kgPeca(s, c) : null; return k > 0 ? k : null; };
  const proposta = (p) => { propostas.push(p); pesos.entra(p.para, p.de, (kgDe(p.sku, p.de) || 0) * p.qtd); saem.add(p.de); entram.add(p.para); };

  /* ═══ 1. PRA CASA: a peça solta fora da casa ═══ */
  for (const c of Array.isArray(x.casas) ? x.casas : []) {
    if (!c || c.empresa !== EU || typeof c.sku !== 'string' || !c.sku || typeof c.codigo !== 'string' || !(c.fixa === true || c.ja_esta === true)) continue;
    const s = c.sku, C = c.codigo;
    if (!posicoes[C] || saem.has(C)) continue;
    if (alto(C) && COM_CASA.indexOf(classes[s]) >= 0) continue;   /* (peça solta de A/B não sobe — nem pra casa fixada no alto) */
    const naCasa = meu(C, s);
    if (naCasa && !solta(naCasa)) continue;   /* (a casa com caixa fechada dele: a solta não se mistura — a reposição abre a caixa lá) */
    const outros = new Set(ali(C).filter((it) => !(it.empresa === EU && it.sku === s)).map((it) => it.empresa + '|' + it.sku));
    if (outros.size && (posicoes[C].tipo !== 'estante' || outros.size >= 2)) continue;   /* (D6: o palete é de um produto; a bandeja, de até 2) */
    let cab;
    if (naCasa) cab = naCasa.capacidade;
    else {
      if (!ali(C).length && x.inventario_terminado !== true) continue;   /* (D18: a casa sem nada contado pode só não ter sido contada) */
      try { cab = typeof x.cabeVazia === 'function' ? x.cabeVazia(C, s) : null; } catch (e) { cab = null; }
    }
    const cabem = GPAL.cabemDe(cab), oc = ocupDe(C);
    if (!(cabem > 0) || oc == null) continue;
    let sobra = Math.floor((1 - oc) * cabem + EPS);
    const origens = [];
    for (const X of Object.keys(itens)) {
      if (X === C || saem.has(X) || entram.has(X) || ehCasa(s, X)) continue;
      const it = meu(X, s);
      if (!it || !solta(it)) continue;
      const lv = Math.min(livre(s, X), it.qtd);
      if (lv < 1) continue;
      origens.push({ X, it, lv, so: ali(X).length === 1 });
    }
    /* o do alto primeiro (o erro que o dono quer acabar), depois o que libera a posição, depois o menor (sai inteiro mais fácil) */
    origens.sort((a, b) => (alto(b.X) ? 1 : 0) - (alto(a.X) ? 1 : 0) || (b.so && b.lv === b.it.qtd ? 1 : 0) - (a.so && a.lv === a.it.qtd ? 1 : 0) || a.lv - b.lv || (a.X < b.X ? -1 : 1));
    for (const g of origens) {
      if (sobra < 1) break;
      const mp = pesos.cabe(C, g.X, kgDe(s, g.X)), q = Math.min(g.lv, sobra, mp === null ? Infinity : mp);
      if (q < 1) continue;   /* (24/12, 6h3: a casa não aguenta mais nenhuma) */
      const tinha = naCasa ? naCasa.qtd : 0;
      proposta({ empresa: EU, sku: s, tipo: 'pra_casa', de: g.X, para: C, qtd: q, libera: g.so && q === g.it.qtd, do_alto: alto(g.X), para_tem: tinha + sumPraCasa(propostas, C, s), para_cabem: cabem });
      sobra -= q;
      somar(C, q, cabem);
    }
  }

  /* ═══ 2. RESERVA: as caixas fechadas de uma posição vão pra outra do mesmo produto ═══ */
  const fechada = (it) => {
    if (it.lpn) {
      const ms = Array.isArray(it.caixas_medidas) ? it.caixas_medidas : [];
      return it.capacidade && inteiro(it.capacidade.tem) && ms.length === it.capacidade.tem ? { forma: 'lpn', caixas: it.capacidade.tem, medidas: ms } : null;
    }
    if (FormaItem.soltasDe(it)) return null;   /* (23/12, 6g4a2 — D22: com peças soltas junto, não é posição só de caixa fechada — o juntar não mexe nela) */
    if (it.master === true && inteiro(it.por_caixa) && it.medida && it.qtd % it.por_caixa === 0) return { forma: 'master', caixas: it.qtd / it.por_caixa, medida: it.medida, por_caixa: it.por_caixa };
    return null;
  };
  const meusSkus = new Set();
  for (const c of Object.keys(itens)) for (const it of ali(c)) if (it.empresa === EU) meusSkus.add(it.sku);
  for (const s of [...meusSkus].sort()) {
    const onde = Object.keys(itens).filter((c) => meu(c, s));
    const cand = [];
    for (const X of onde) {
      if (ehCasa(s, X) || !posicoes[X]) continue;
      if (ali(X).length !== 1) continue;   /* (com outro produto — desta ou da outra empresa — nada fica livre, e nada se junta nela) */
      const it = meu(X, s), f = fechada(it), cabem = GPAL.cabemDe(it.capacidade), oc = ocupDe(X);
      if (!f || !(cabem > 0) || oc == null) continue;
      cand.push({ X, it, f, cabem, oc });
    }
    if (cand.length < 2) continue;
    const igual = (a, b) => a.f.forma === b.f.forma && (a.f.forma === 'lpn' ? mesmasMedidas(a.f.medidas.concat(b.f.medidas)) : MedidaCaixa.mesma(a.f.medida, b.f.medida) && a.f.por_caixa === b.f.por_caixa);
    /* quem sai: a mal usada, ou qualquer uma com o produto espalhado — a de menos caixas primeiro (sai inteira mais fácil) */
    const sai = cand.filter((a) => a.oc < limiar || onde.length >= ESPALHADO).sort((a, b) => a.f.caixas - b.f.caixas || (a.X < b.X ? -1 : 1));
    for (const a of sai) {
      if (saem.has(a.X) || entram.has(a.X)) continue;
      if (livre(s, a.X) < a.it.qtd) continue;   /* (uma lista escolheu peça dela: não sai inteira) */
      const dest = cand.filter((b) => b.X !== a.X && !saem.has(b.X) && !casaDeOutro(s, b.X) && igual(a, b))
        .map((b) => ({ b, sobra: Math.floor((1 - ocupDe(b.X)) * b.cabem + EPS) }))
        .filter((y) => y.sobra >= a.f.caixas)
        .filter((y) => { const mp = pesos.cabe(y.b.X, a.X, kgDe(s, a.X)); return mp === null || mp >= a.it.qtd; })   /* (24/12, 6h3: o limite de peso do destino) */
        .sort((u, v) => v.b.f.caixas - u.b.f.caixas || (u.b.X < v.b.X ? -1 : 1))[0];   /* (o que já tem mais: menos coisa a mexer) */
      if (!dest) continue;
      proposta({ empresa: EU, sku: s, tipo: 'reserva', de: a.X, para: dest.b.X, qtd: a.it.qtd, caixas: a.f.caixas, libera: true, do_alto: false, para_tem: dest.b.f.caixas, para_cabem: dest.b.cabem });
      somar(dest.b.X, a.f.caixas, dest.b.cabem);
    }
  }

  const rk = (p) => (p.libera ? 0 : 2) + (p.do_alto ? 0 : 1);
  propostas.sort((a, b) => rk(a) - rk(b));
  return { propostas, resumo: { pra_casa: propostas.filter((p) => p.tipo === 'pra_casa').length, reserva: propostas.filter((p) => p.tipo === 'reserva').length,
    posicoes_livres: propostas.filter((p) => p.libera).length } };
}
/* as peças que as propostas de antes já mandaram pra mesma casa (o "fica com" de cada uma) */
function sumPraCasa(ps, C, s) { return ps.filter((p) => p.tipo === 'pra_casa' && p.para === C && p.sku === s).reduce((n, p) => n + p.qtd, 0); }

module.exports = { LIMIAR, ESPALHADO, ZONAS_ALTO, propor };
