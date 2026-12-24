'use strict';
/* ════════════════════════════════════════════════════════════════════════
   lib/galpao-peso-trava.js — A TRAVA DO PESO (21/12/2026 — passo 6h2 do docs/NORTE-ESTOQUE-INTELIGENTE.md, a decisão D3)

   Os limites são os do dono (21/12, sem plaqueta de carga nos porta-paletes) — os MESMOS do relatório ⚖️ Peso
   (lib/checkout/painel/relatorio-peso-galpao › LIMITES, limite, pesoDe): por palete, o chão sem limite, o nível 02 até 1.300 kg,
   o 03 até 900, o 04 até 800, o 05 até 700, do 06 pra cima 600 (o dono, 21/12 de manhã — eram 1.200 / 800 / 600); a bandeja da estante até 50 kg (o nível inteiro do prédio, as posições somadas).
   O norte (6h): "O 📥 Guardar e o ➡️ Mover RECUSAM passar do limite, com o porquê. O produto sem peso conta como 'peso não sabido':
   a posição fica com o aviso e nunca é dada como livre de peso."

   Só a resposta CONCLUSIVA recusa (a regra da casa — "não sei" não é "não pode"): o que se SABE já passa do limite (o peso que falta
   só aumenta) → recusa. O que não se sabe inteiro (produto sem peso no cadastro, os pesos que não leram, a outra empresa do galpão
   que não respondeu) e não passa → vai, com o AVISO de que o peso ali não se sabe inteiro. A CONTAGEM (✏️ lançar o que está na
   posição) nunca é travada: ela diz o que já está lá.

     unidade(predio, codigo, limites?) → { codigos: [as posições que somam no limite], nivel, limite: { kg, por } | null } | null
       (o palete é a posição; a bandeja é o nível do prédio inteiro; o chão do porta-palete não tem limite)
     conferir({ limite, itens, entra, faltou }) → { passa, kg, completo, aviso?, erro? }
     pecasQueCabem({ predio, codigo, limites?, itensDe, kg }) → null (sem limite ali, ou não se sabe o peso da peça) | { max, chave }
       (24/12, 6h3 — pras SUGESTÕES: quantas peças de `kg` ainda entram na unidade sem a trava recusar. `itensDe(codigo)` → [{ qtd, kg? }]
       do que já está em cada posição dela, das duas empresas. A mesma régua do conferir: só o que se SABE conta — o item sem peso não
       tira nada; a unidade que já passou do limite dá 0 mesmo pra peça sem peso, porque a trava recusa qualquer entrada ali)
     restoDe({ predio, codigo, limites?, itensDe }) → { chave, codigos, resto } | null (sem limite ali): quantos kg a unidade ainda aguenta
       (negativo: já passou), com o que se sabe — a mesma conta do pecasQueCabem
     contaDasSugestoes(pesoDe) → { cabe(para, de, kg), entra(para, de, kg) } — (24/12, 6h3, 2ª parte: a ⬇️ reposição, o 🧩 juntar e a 🔁 troca)
       a conta de UMA lista de sugestões: `cabe` → quantas peças de `kg` ainda podem ir de `de` pra `para` (null: sem limite, dentro da mesma
       unidade, ou não se sabe o peso da peça e a unidade não passou) ; `entra` anota os kg que uma sugestão da lista já mandou — a bandeja
       é um limite só pras casas que ficam nela. `pesoDe(codigo)`: o restoDe da posição
     chaveDa(codigo) → a chave da unidade com limite ('A-01-02-01', 'J-01-02' — a bandeja) | null (sem limite, ou sem a planta)
     comTrava(chave, fn) → a promessa de fn(), uma de cada vez por chave
   Codex #1435: UMA CONFERÊNCIA DE CADA VEZ POR UNIDADE — dois movimentos (ou um guardar e um mover) pro mesmo palete ao mesmo tempo
   liam o palete antes de qualquer um gravar e passavam os dois (500 + 600 + 600 = 1.700 kg num de 1.200). A conferência e a gravação
   ficam dentro de `comTrava` da unidade; as duas empresas do galpão rodam no MESMO processo (a vizinha é chamada aqui dentro), então
   a fila é uma só pras duas. E a soma de peças decimais erra na última casa (499 × 0,1 + 0,1 = 50,00000000000001): o limite tem a
   folga de FOLGA_KG (um miligrama) — 50,04 kg continua passando dos 50.
       `itens`: o que já está na unidade, das duas empresas ([{ qtd, kg }] — sem o campo `kg`: os pesos não leram); `entra`: { qtd, kg }
       (o que chega); `faltou`: o nome da outra empresa que não respondeu (o peso dela não se sabe)
   ════════════════════════════════════════════════════════════════════════ */
const PS = require('./checkout/painel/relatorio-peso-galpao');

const RX = /^([A-Z]{1,2}-\d{2})-(\d{2})-(\d{2})$/;
const FOLGA_KG = 0.000001;
const dois = (n) => String(n).padStart(2, '0');

/* (21/12, 6h4) `limites`: os que valem (lib/galpao-planta › limitesPeso — os digitados no painel); sem eles, os do código */
function unidade(p, codigo, limites) {
  const m = RX.exec(String(codigo || '').toUpperCase());
  if (!p || !m || m[1] !== p.codigo) return null;
  const n = Number(m[2]);
  if (!(n >= 1) || n > p.niveis) return null;
  const lim = PS.limite(p, n, limites);
  if (p.tipo === 'estante') {
    const aptos = require('./galpao-planta').aptosNoNivel(p, n), codigos = [];
    for (let a = 1; a <= aptos; a++) codigos.push(p.codigo + '-' + dois(n) + '-' + dois(a));
    return { codigos, nivel: n, limite: lim, nome: 'a bandeja ' + dois(n) + ' do ' + p.codigo };
  }
  return { codigos: [m[0]], nivel: n, limite: lim, nome: m[0] };
}

function kgTexto(v) { return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: v < 100 ? 2 : 1 }) + ' kg'; }

function conferir(o) {
  const x = o || {}, lim = x.limite;
  if (!lim || !(lim.kg > 0)) return { passa: true, kg: null, completo: true };
  const itens = (Array.isArray(x.itens) ? x.itens : []).concat(x.entra ? [x.entra] : []);
  const w = PS.pesoDe(itens), completo = w.completo && !x.faltou;
  const r = { passa: true, kg: w.kg, completo };
  const qual = x.nome || 'a posição';
  if (w.kg > lim.kg + FOLGA_KG) {
    r.passa = false;
    r.erro = 'Em ' + qual + ' ficariam ' + (completo ? '' : 'pelo menos ') + kgTexto(w.kg) + ' — o limite é ' + kgTexto(lim.kg) + ' por ' + lim.por +
      ' (o dono, 21/12). Escolha outra posição';
    return r;
  }
  if (!completo) {
    r.aviso = 'O peso em ' + qual + ' não se sabe inteiro (' + (x.faltou ? 'a ' + x.faltou + ' não respondeu' : w.sem_dado ? 'os pesos não leram' : 'tem produto sem peso no cadastro do Bling') +
      '): com o que se sabe, ficam ' + kgTexto(w.kg) + ' de ' + kgTexto(lim.kg) + '.';
  }
  return r;
}

function restoDe(o) {
  const x = o || {}, u = unidade(x.predio, x.codigo, x.limites);
  if (!u || !u.limite || !(u.limite.kg > 0)) return null;
  const chave = x.predio.tipo === 'estante' ? x.predio.codigo + '-' + dois(u.nivel) : u.codigos[0];
  return { chave, codigos: u.codigos, resto: u.limite.kg + FOLGA_KG - PS.pesoDe([].concat(...u.codigos.map((c) => x.itensDe(c) || []))).kg };
}
function pecasQueCabem(o) {
  const x = o || {}, r = restoDe(x);
  if (!r) return null;
  if (r.resto < 0) return { max: 0, chave: r.chave };
  return x.kg > 0 ? { max: Math.floor(r.resto / x.kg), chave: r.chave } : null;
}
function contaDasSugestoes(pesoDe) {
  const gasto = new Map(), lidos = new Map();
  const ler = (c) => { if (!lidos.has(c)) lidos.set(c, (typeof pesoDe === 'function' && pesoDe(c)) || null); return lidos.get(c); };
  const fora = (para, de) => { const w = ler(para); return !w || w.codigos.indexOf(de) >= 0 ? null : w; };   /* (dentro da mesma unidade o peso não muda) */
  return {
    cabe(para, de, kg) {
      const w = fora(para, de);
      if (!w) return null;
      const livre = w.resto - (gasto.get(w.chave) || 0);
      if (livre < 0) return 0;
      return kg > 0 ? Math.floor(livre / kg) : null;
    },
    entra(para, de, kg) { const w = fora(para, de); if (w && kg > 0) gasto.set(w.chave, (gasto.get(w.chave) || 0) + kg); }
  };
}

function chaveDa(codigo) {
  const m = RX.exec(String(codigo || '').toUpperCase());
  if (!m) return null;
  let p = null;
  try { p = require('./galpao-planta').predio(m[1]); } catch (e) { p = null; }
  const u = unidade(p, m[0]);
  if (!u || !u.limite) return null;
  return p.tipo === 'estante' ? p.codigo + '-' + m[2] : m[0];
}

const _filas = new Map();
function comTrava(chave, fn) {
  if (!chave) return Promise.resolve().then(fn);
  const antes = _filas.get(chave) || Promise.resolve();
  const agora = antes.then(() => fn(), () => fn());
  const fim = agora.then(() => {}, () => {});
  _filas.set(chave, fim);
  fim.then(() => { if (_filas.get(chave) === fim) _filas.delete(chave); });
  return agora;
}

module.exports = { unidade, conferir, restoDe, pecasQueCabem, contaDasSugestoes, chaveDa, comTrava, FOLGA_KG };
