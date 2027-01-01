'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-onda.js — QUAL PEDIDO VAI EM QUAL LUGAR DO 🛒 CARRINHO, PELA MEDIDA (09/12/2026 — o 3º passo das ONDAS, 1ª parte:
   docs/NORTE-WMS.md)

   O dono: "Então o ideal é depois eu criar o carrinho, pegar as medidas de cada posição, cada caixa e informar isso dentro do
   sistema. Para o sistema saber o tamanho dos produtos, para que eu possa colocar em cada um desses locais … Senão pode me
   orientar para eu colocar um produto muito grande num local que não vai caber"; "tem q considerar medidas pro carrinho sim,
   senão não cabe, e definir o melhor lugar pros pedidos produtos, baseado nisso".

   AS MEDIDAS: a de cada lugar do carrinho (o cadastro — lib/galpao-carrinhos: { l, a, p } em cm | null) e a de cada produto do
   pedido (o `dim` que o ciclo guarda — lib/checkout/medida-produto: { l, a, p, u } como o Bling mandou; a unidade 1 é centímetro,
   outra ainda não foi vista e fica sem medida).

   O PEDIDO CABE NO LUGAR quando:
     · cada peça passa pela boca do lugar, virada como for preciso (os três lados da peça, do maior pro menor, cabem nos três do
       lugar, do maior pro menor) — basta o maior de cada lado entre as peças;
     · e o volume das peças somado não passa do volume do lugar.
   O lugar SEM MEDIDA aceita qualquer pedido (como antes da medida), e fica por último. O pedido com produto SEM MEDIDA (o pedido
   guardado antes da medida, o kit guardado de dia — ver o ciclo) não se sabe: vai por último, pro MAIOR lugar que sobrou, e fica
   marcado (`sem_medida`) — a tela avisa pra conferir.

   A DISTRIBUIÇÃO (distribuir): os que VOLTAM (o que faltou de uma lista encerrada, a diferença de quem mudou — já têm peça
   separada) entram primeiro, todos (o que não couber: a lista não sai); depois os da FILA, na ordem dela, enquanto houver lugar
   livre — cada um entra só se o conjunto ainda couber. O conjunto vai pros lugares do MAIOR pedido pro menor, cada um no MENOR
   lugar livre em que cabe (o lugar grande fica pro pedido grande); não havendo um livre, quem já está colocado muda de lugar se assim
   couberem os dois (01/01/2027). O da fila que não coube fica pra próxima lista (`nao_couberam`).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const num = (v) => (typeof v === 'number' ? v : NaN);
const desc = (x, y) => y - x;
/* (Codex #1208) as contas em MILÍMETROS INTEIROS: a medida tem uma casa decimal em cm, e o volume em número quebrado erra no último
   dígito (25,2 × 35,3 × 15,1 dá 13432,356; o mesmo lugar virado, 15,1 × 25,2 × 35,3, dá 13432,355999…) — o pedido que cabe
   certinho seria recusado. Em mm, inteiro, a conta é exata */
const mm = (cm) => Math.round(cm * 10);

/* a medida do produto em cm (uma casa decimal) → { l, a, p } | null — só a unidade 1 (centímetros) */
function emCm(dim) {
  if (!dim || typeof dim !== 'object' || dim.u !== 1) return null;
  const r = {};
  for (const k of ['l', 'a', 'p']) {
    const v = Math.round(num(dim[k]) * 10) / 10;
    if (!(v > 0)) return null;
    r[k] = v;
  }
  return r;
}

/* o TAMANHO do pedido: o maior de cada lado entre as peças (do maior lado pro menor) e o volume somado, em mm e mm³ (inteiros) →
   { lados, volume } | { sem_medida: true } (algum produto sem medida, ou com quantidade quebrada) */
function tamanhoDoPedido(itens) {
  const lados = [0, 0, 0];
  let volume = 0, alguma = false;
  for (const it of (Array.isArray(itens) ? itens : [])) {
    const q = num(it && it.qtd);
    if (!(q > 0)) continue;
    const m = emCm(it.dim);
    if (!m || !Number.isInteger(q)) return { sem_medida: true };
    const s = [mm(m.l), mm(m.a), mm(m.p)].sort(desc);
    for (let i = 0; i < 3; i++) if (s[i] > lados[i]) lados[i] = s[i];
    volume += s[0] * s[1] * s[2] * q;
    alguma = true;
  }
  return alguma ? { lados, volume } : { sem_medida: true };
}

/* o lugar do carrinho (o cadastro, em cm) → { lados, volume } em mm e mm³ (inteiros) | null (sem medida) */
function tamanhoDoLugar(m) {
  if (!m || !(m.l > 0 && m.a > 0 && m.p > 0)) return null;
  const s = [mm(m.l), mm(m.a), mm(m.p)].sort(desc);
  return s[2] > 0 ? { lados: s, volume: s[0] * s[1] * s[2] } : null;
}

/* o pedido (tamanho) cabe no lugar (tamanho | null)? */
function cabe(t, lugar) {
  if (!lugar) return true;                       /* o lugar sem medida aceita qualquer um */
  if (t.sem_medida) return true;                 /* (quem chama manda o sem medida pro maior lugar) */
  for (let i = 0; i < 3; i++) if (t.lados[i] > lugar.lados[i]) return false;
  return t.volume <= lugar.volume;
}

/* o conjunto nos lugares: do maior pedido pro menor, cada um no menor lugar livre em que cabe; o sem medida por último, no maior
   lugar que sobrou (o lugar sem medida conta como o maior) — ele não tira o lugar de um pedido que se sabe grande → Map(id →
   índice do lugar) | null (algum não coube)
   01/01/2027 (auditoria do GPT, GO1) — OS DOIS NA MESMA VOLTA: quando não há lugar livre em que o pedido caiba, quem já está num em que ele
   caberia passa pra outro livre em que também cabe (e assim por diante, em cadeia). Antes, o pedido que cabia nas duas caixas pegava a única
   em que o outro caberia, e o outro ficava pra próxima lista. O dono: "faça isso então, sempre opte pela melhoria!". Só muda o lugar de
   alguém quando é pra caber mais um: no resto, a escolha é a de sempre. Com isso, `null` quer dizer que não há MESMO como caber todos */
function colocar(conj, lugares) {
  const volL = (i) => (lugares[i] ? lugares[i].volume : Infinity);
  const volP = (t) => (t.sem_medida ? -1 : t.volume);
  const ord = conj.slice().sort((x, y) => (volP(y.t) - volP(x.t)) || (x.ordem - y.ordem));
  const dono = lugares.map(() => null);   /* (quem está em cada lugar) */
  /* os lugares em que ele cabe, na ordem em que ele os quer: o sem medida do maior pro menor; o resto do menor pro maior; empate: o de número menor */
  const quer = (x) => lugares.map((_, i) => i).filter((i) => cabe(x.t, lugares[i]))
    .sort((a, b) => (volL(a) === volL(b) ? a - b : (x.t.sem_medida ? volL(b) > volL(a) : volL(a) > volL(b)) ? 1 : -1));
  const por = (x, vistos) => {
    const l = quer(x).filter((i) => !vistos.has(i)), livre = l.find((i) => !dono[i]);
    if (livre !== undefined) { dono[livre] = x; return true; }
    for (const i of l) {
      if (vistos.has(i)) continue;   /* (a cadeia de cima já passou por ele) */
      vistos.add(i);
      if (por(dono[i], vistos)) { dono[i] = x; return true; }
    }
    return false;
  };
  for (const x of ord) if (!por(x, new Set())) return null;
  const onde = new Map(dono.map((x, i) => [x, i]));
  return new Map(ord.map((x) => [x.id, onde.get(x)]));
}

/* o tamanho de quem não leva nada nesta lista (o que volta com tudo já posto na caixa): não ocupa espaço */
const NADA = Object.freeze({ lados: Object.freeze([0, 0, 0]), volume: 0 });

/* DISTRIBUIR: { voltam: [{ id, itens } | { id, tamanho }], fila: [{ id, itens }], medidas: [{ l, a, p } | null] (uma por lugar),
   pode?, usar? } → { ok: true, lugar: Map(id → índice), entram: [ids da fila que entraram, na ordem dela], nao_couberam: [ids],
   sem_medida: [ids], fora: [ids] } | { ok: false, voltam: true } (os que voltam não cabem juntos no carrinho).
   (09/12, as ruas do carrinho) `pode(id)`: o da fila que quem chama recusa (o produto só fora das ruas — lib/galpao-separacao) vai pro
   `fora`, sem tentar o lugar; `usar(id)`: avisa quem entrou (o que ele leva conta pro próximo) — só quem entrou de fato conta */
function distribuir(o) {
  const medidas = Array.isArray(o && o.medidas) ? o.medidas : [];
  const lugares = medidas.map(tamanhoDoLugar);
  let ordem = 0;
  const com = (p) => ({ id: String(p.id), t: p.tamanho || tamanhoDoPedido(p.itens), ordem: ordem++ });
  const conj = ((o && o.voltam) || []).map(com);
  if (conj.length > lugares.length || (conj.length && !colocar(conj, lugares))) return { ok: false, voltam: true };
  const entram = [], nao = [], fora = [];
  const pode = o && typeof o.pode === 'function' ? o.pode : null, usar = o && typeof o.usar === 'function' ? o.usar : null;
  for (const p of ((o && o.fila) || [])) {
    if (conj.length >= lugares.length) break;    /* (o carrinho encheu: o resto fica pra próxima, sem ser "não coube") */
    if (pode && !pode(String(p.id))) { fora.push(String(p.id)); continue; }
    const x = com(p);
    if (colocar(conj.concat([x]), lugares)) { conj.push(x); entram.push(x.id); if (usar) usar(x.id); } else nao.push(x.id);
  }
  const lugar = conj.length ? colocar(conj, lugares) : new Map();
  return { ok: true, lugar, entram, nao_couberam: nao, sem_medida: conj.filter((x) => x.t.sem_medida).map((x) => x.id), fora };
}

/* (09/12, 3ª parte — a ONDA) o pedido (tamanho) cabe sozinho em algum lugar do carrinho (as medidas dos lugares, uma por lugar)?
   O sem medida e o lugar sem medida: cabe (como na distribuição) */
function cabeNoCarrinho(t, medidas) {
  return (Array.isArray(medidas) ? medidas : []).some((m) => cabe(t, tamanhoDoLugar(m)));
}

/* (09/12, 3ª parte — a ONDA) A FILA NA ORDEM DE ANDAR MENOS, pra um carrinho. O dono: "tentar acertar pedidos d uma mesma rua num
   único carrinho … pra fazer o funcionário andar o menos possível"; "o pedido com item na rua A e na J espera pra ir com os que
   mais têm itens nessas ruas". `fila`: [{ id, ruas: [as ruas de cada produto do pedido — um Set por produto, as em que ele está] }]
   na ordem da fila; `ruasCar`: as ruas do carrinho (null = todas); `limite`: quantos ordenar (o resto segue na ordem da fila).
   → ids: o pedido que tem produto só fora das ruas do carrinho fica de fora; o primeiro é o mais antigo (ninguém espera pra sempre);
   depois, a cada vez, o que pede MENOS ruas novas pro carrinho (empate: a ordem da fila). O produto em mais de uma rua conta como
   já servido se uma delas já está no carrinho.
   (Codex #1210, 4º) As ruas novas se contam por RUA, não por produto: cinco produtos na B são uma rua nova, não cinco (contados
   por produto, o de C e D passava na frente). Do que falta servir no pedido, entra a rua que serve mais produtos dele (empate: a
   primeira, em ordem), até servir todos */
function ordenarPorRuas(fila, ruasCar, limite) {
  const dentro = (r) => !ruasCar || ruasCar.indexOf(r) >= 0;
  const resto = (Array.isArray(fila) ? fila : []).map((p) => ({ id: String(p.id), ruas: (p.ruas || []).map((s) => [...s].filter(dentro).sort()) }))
    .filter((p) => p.ruas.every((s) => s.length));
  const naRota = new Set(), r = [];
  const novas = (p) => {
    const falta = p.ruas.filter((s) => !s.some((x) => naRota.has(x))), n = [];
    while (falta.length) {
      const conta = new Map();
      for (const s of falta) for (const x of s) conta.set(x, (conta.get(x) || 0) + 1);
      let rua = null;
      for (const [x, q] of conta) if (rua === null || q > conta.get(rua) || (q === conta.get(rua) && x < rua)) rua = x;
      n.push(rua);
      for (let i = falta.length - 1; i >= 0; i--) if (falta[i].indexOf(rua) >= 0) falta.splice(i, 1);
    }
    return n;
  };
  const max = limite > 0 ? limite : resto.length;
  while (resto.length && r.length < max) {
    let mi = 0;
    if (r.length) {
      let mv = Infinity;
      for (let i = 0; i < resto.length; i++) { const v = novas(resto[i]).length; if (v < mv) { mv = v; mi = i; if (!v) break; } }
    }
    const p = resto.splice(mi, 1)[0];
    r.push(p.id);
    for (const x of novas(p)) naRota.add(x);
  }
  return r.concat(resto.map((p) => p.id));
}

module.exports = { emCm, tamanhoDoPedido, tamanhoDoLugar, cabe, distribuir, NADA, cabeNoCarrinho, ordenarPorRuas };
