'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-troca.js — 🔁 TROCA DE LUGAR: A CONTA (19/12/2026 — passo 8b3a do docs/NORTE-ESTOQUE-INTELIGENTE.md)

   O norte, 8b3: "o X (A, 40 visitas/semana) está na D-21 nível 02; o Y (C, 1 visita/semana) está na A-01 nível 01: trocar economiza
   ~39 subidas por semana". O produto muda de giro (moda, estação, anúncio novo) e o galpão bem montado hoje fica errado em três
   meses. O 🏠 Casas já põe cada produto A e B numa posição 🟢/🟡 LIVRE (o re-slot de graça — 6f e 6g); o que sobra é o produto A ou B
   SEM CASA (lib/galpao-casa › juntar: "nenhuma posição 🟢/🟡 livre onde ele caiba") porque as posições boas estão tomadas por produto
   que quase não sai. Esta peça só faz a CONTA (pura — quem lê o galpão, as duas empresas, as listas e o peso é a rota, 8b3b). Pra UMA
   empresa (os dois produtos são dela), olhando o galpão das DUAS (a posição com o produto da outra não é "só dele").

   QUEM SOBE E QUEM DESCE:
     · DESCE o produto A ou B SEM CASA que hoje é pego no ALTO (🟠 escada, 🔴 empilhadeira): uma posição dele lá em cima, só dele —
       a da peça solta primeiro (é de onde a separação tira hoje), senão a de caixa fechada (a reposição abre na casa);
     · SOBE o produto que quase não sai e ocupa uma posição 🟢/🟡: o C, ou o que não teve visita na janela do giro (não está nele —
       lib/galpao-giro: o produto sem visita não entra) — nunca A ou B (a posição boa de um A ou B é dele), nunca a CASA de
       ninguém (das duas empresas, a fixada ou a sugerida: o papel vem antes da nota — princípio 9);
     · as DUAS posições só com aquele produto (das duas empresas — senão a troca deixa coisa misturada) e com TUDO livre: a peça que
       uma lista de separação aberta escolheu não sai (`livres`, lib/galpao-separacao › livres);
     · o de CADA LADO CABE no outro (a conta do quanto cabe — lib/galpao-palete › capacidadeDoItem —, com as medidas da posição de
       destino; sem a conta, a troca não entra: número errado é pior que número ausente);
     · o PESO (D3, até os limites do 6h): a unidade que sobe (a caixa; a peça, se ele está solto) de 25 kg ou mais não vai acima do
       nível 01. O peso que não se sabe não trava (como o 📥 Guardar) e vai dito (`peso_nao_sabido`);
     · peça solta de A/B nunca vai pro alto: quem sobe é C (ou sem visita) — quem desce é o A/B.
   O GANHO, em visitas por semana: (as visitas por dia de quem desce − as de quem sobe) × 7 — as idas ao alto que deixam de existir
   (subida de empilhadeira ou de escada, a zona de onde ele sai). Só entra a troca com ganho. A lista: as de maior ganho primeiro, no
   máximo `limite` por semana (D8: 10, no sábado — por empresa); cada produto e cada posição numa troca só. Quem desce com mais
   visitas escolhe primeiro; entre os pares dele, o de mais ganho (quem sobe com menos visitas), depois a melhor zona e o caminho
   (lib/galpao-esforco › comparar).

   ESPERA O INVENTÁRIO (D18 — o dono, 16/12: "Esperar o fim do inventário"): a troca muda a CASA de um produto pra uma posição onde ele
   não está — o que o D18 segura até o admin ligar 📋 Inventário terminado (nas duas empresas: a posição que uma não contou pode ter o
   da outra, e a conta do quanto cabe sairia errada). Até lá, nenhuma troca (`espera_inventario`).

   propor({ empresa, posicoes, itens, casas, sem_casa, produtos, livres, capacidade, kgPeca?, inventario_terminado, limite? })
     → { propostas, resumo, espera_inventario? }
     posicoes: { CODIGO: { zona, nivel, rua, andar } } — lib/galpao-esforco › mapa().posicoes (as cadastradas, fora a área de defeito)
     itens: { CODIGO: [{ empresa, sku, qtd, master, por_caixa?, medida?, lpn?, caixas_medidas?, pecas_caixas? }] } — o que está
       contado, das duas empresas, fora a área de defeito (`pecas_caixas`: as peças de cada caixa com código, pro peso)
     casas: [{ empresa, sku, codigo }] e sem_casa: [{ empresa, sku, classe, visitas_dia }] — lib/galpao-casa › juntar
     produtos: { SKU: { classe, visitas_dia } } — o giro desta empresa (todas as classes: quem sobe é o C)
     livres: { SKU: [{ endereco, livre }] } — os desta empresa
     capacidade(codigo, item) → lib/galpao-palete › capacidadeDoItem do item na posição `codigo` ({ caixas, tem }) | null
     kgPeca(sku) → o peso de uma peça em kg | null
     → propostas: [{ empresa, sku, classe, visitas_semana, de, de_zona, para, para_zona, qtd, caixas?, solta, ganho_semana,
                     sobe: { sku, classe, visitas_semana, qtd, caixas?, solta }, peso_nao_sabido? }]
       (`sku`: quem desce; `de` → `para`: o caminho dele; quem sobe faz o contrário); resumo: { trocas, ganho_semana, sem_casa_no_alto,
       sem_par }
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const E = require('./galpao-esforco');
const GPAL = require('./galpao-palete');
/* (de lib/galpao-guardar-onde: o alto 🟠/🔴 de onde desce, o embaixo 🟢/🟡 onde a separação pega sem subir, o A/B que tem casa e o
   D3 — a caixa de 25 kg ou mais não vai acima do nível 01) */
const { ZONAS_ALTO, ZONAS_BAIXO, COM_CASA, PESO_NAO_SOBE_KG } = require('./galpao-guardar-onde');
const LIMITE = 10;                               /* (D8: 10 trocas por semana — por empresa) */
const DIAS_SEMANA = 7;

const solta = (it) => it.master !== true && !it.lpn;
const numero = (n) => typeof n === 'number' && Number.isFinite(n);
/* quantas caixas o item tem (a fechada), ou null */
function caixasDe(it) {
  if (it.lpn) return Array.isArray(it.caixas_medidas) && it.caixas_medidas.length ? it.caixas_medidas.length : null;
  const pc = Number(it.por_caixa), q = Number(it.qtd);
  return pc > 0 && Number.isInteger(q / pc) && q / pc > 0 ? q / pc : null;
}
/* o peso da unidade que se carrega (a caixa — a com código, a mais pesada; a peça, se solta) → kg | null */
function kgDaUnidade(it, kgPeca) {
  let kp = null;
  try { kp = kgPeca(it.sku); } catch (e) { kp = null; }
  if (!numero(kp) || kp <= 0) return null;
  if (solta(it)) return kp;
  if (it.lpn) {
    const ps = Array.isArray(it.pecas_caixas) ? it.pecas_caixas : [];
    return ps.length && ps.every((n) => Number.isInteger(n) && n > 0) ? kp * Math.max(...ps) : null;
  }
  const pc = Number(it.por_caixa);
  return pc > 0 ? kp * pc : null;
}

function propor(o) {
  const x = o || {}, EU = String(x.empresa || '');
  const resumo = { trocas: 0, ganho_semana: 0, sem_casa_no_alto: 0, sem_par: 0 };
  if (x.inventario_terminado !== true) return { propostas: [], resumo, espera_inventario: true };
  const posicoes = x.posicoes && typeof x.posicoes === 'object' ? x.posicoes : {};
  const itens = x.itens && typeof x.itens === 'object' ? x.itens : {};
  const produtos = x.produtos && typeof x.produtos === 'object' ? x.produtos : {};
  const capacidade = typeof x.capacidade === 'function' ? x.capacidade : () => null;
  const kgPeca = typeof x.kgPeca === 'function' ? x.kgPeca : () => null;
  const limite = Number.isInteger(x.limite) && x.limite > 0 ? x.limite : LIMITE;
  const ali = (c) => (Array.isArray(itens[c]) ? itens[c] : []).filter((it) => it && typeof it.sku === 'string' && it.sku && it.qtd > 0);
  const livre = (s, c) => {
    const l = (x.livres && Array.isArray(x.livres[s]) ? x.livres[s] : []).find((y) => y && y.endereco === c);
    return l && Number.isInteger(l.livre) && l.livre > 0 ? l.livre : 0;
  };
  /* a posição com UM item só (das duas empresas), desta empresa, todo livre → o item | null */
  const soUm = (c) => {
    const a = ali(c);
    return a.length === 1 && a[0].empresa === EU && livre(a[0].sku, c) === a[0].qtd ? a[0] : null;
  };
  const zona = (c) => (posicoes[c] ? posicoes[c].zona : null);
  /* a casa de qualquer produto (das duas empresas) não entra na troca: o papel vem antes da nota */
  const ehCasa = new Set((Array.isArray(x.casas) ? x.casas : []).filter((c) => c && typeof c.codigo === 'string' && c.codigo).map((c) => c.codigo));
  /* o item cabe na posição `c`: a conta da posição de destino, em unidades (peças da solta, caixas da fechada) */
  const cabe = (c, it) => {
    let cap = null;
    try { cap = capacidade(c, it); } catch (e) { cap = null; }
    const cabem = GPAL.cabemDe(cap), tem = cap && cap.tem != null ? cap.tem : null;
    return Number.isInteger(cabem) && Number.isInteger(tem) && tem > 0 && cabem >= tem;
  };
  /* a visita por dia de quem sobe: a do giro (C), ou 0 (sem visita na janela: não está no giro); A/B não sobe → null */
  const visitasDeQuemSobe = (s) => {
    const p = produtos[s];
    if (!p) return 0;
    if (COM_CASA.indexOf(p.classe) >= 0) return null;
    return numero(p.visitas_dia) && p.visitas_dia >= 0 ? p.visitas_dia : null;
  };
  /* QUEM SOBE: as posições 🟢/🟡 com um produto só (que não é A/B), fora as casas */
  const sobem = [];
  for (const c of Object.keys(posicoes)) {
    if (ZONAS_BAIXO.indexOf(zona(c)) < 0 || ehCasa.has(c)) continue;
    const it = soUm(c);
    if (!it) continue;
    const v = visitasDeQuemSobe(it.sku);
    if (v === null) continue;
    sobem.push(Object.assign({ codigo: c, it, v }, posicoes[c]));
  }
  /* QUEM DESCE: o A/B sem casa desta empresa, com visita — o mais visitado escolhe primeiro */
  const descem = (Array.isArray(x.sem_casa) ? x.sem_casa : [])
    .filter((p) => p && p.empresa === EU && typeof p.sku === 'string' && p.sku && COM_CASA.indexOf(p.classe) >= 0 && numero(p.visitas_dia) && p.visitas_dia > 0)
    .sort((a, b) => b.visitas_dia - a.visitas_dia || (a.sku < b.sku ? -1 : 1));
  const usada = new Set(), propostas = [];
  for (const p of descem) {
    /* as posições dele no alto, só dele: a da peça solta primeiro (a separação tira dali hoje); depois a de menos esforço */
    const deles = Object.keys(posicoes).filter((c) => ZONAS_ALTO.indexOf(zona(c)) >= 0 && !ehCasa.has(c))
      .map((c) => ({ c, it: soUm(c) })).filter((d) => d.it && d.it.sku === p.sku)
      .sort((a, b) => (solta(b.it) ? 1 : 0) - (solta(a.it) ? 1 : 0) || E.comparar(Object.assign({ codigo: a.c }, posicoes[a.c]), Object.assign({ codigo: b.c }, posicoes[b.c])));
    if (!deles.length) continue;
    resumo.sem_casa_no_alto++;
    let melhor = null;
    for (const d of deles) {
      if (usada.has(d.c)) continue;
      const nivelDe = posicoes[d.c].nivel;
      for (const y of sobem) {
        if (usada.has(y.codigo) || !(y.v < p.visitas_dia)) continue;
        /* o peso de quem sobe (D3): a unidade de 25 kg ou mais não vai acima do nível 01 */
        const kg = kgDaUnidade(y.it, kgPeca);
        if (kg !== null && kg >= PESO_NAO_SOBE_KG && !(Number.isInteger(nivelDe) && nivelDe <= 1)) continue;   /* (o nível que não se sabe: aéreo) */
        if (!cabe(y.codigo, d.it) || !cabe(d.c, y.it)) continue;
        const ganho = p.visitas_dia - y.v;
        const melhorQue = (m) => ganho > m.ganho || (ganho === m.ganho && E.comparar(y, m.y) < 0);
        if (!melhor || melhorQue(melhor)) melhor = { d, y, ganho, kg };
      }
    }
    if (!melhor) { resumo.sem_par++; continue; }
    const { d, y } = melhor;
    usada.add(d.c); usada.add(y.codigo);
    const lado = (it, v) => Object.assign({ qtd: it.qtd }, solta(it) ? {} : { caixas: caixasDe(it) }, { solta: solta(it) }, v);
    propostas.push(Object.assign({ empresa: EU, sku: p.sku, classe: p.classe, visitas_semana: Math.round(p.visitas_dia * DIAS_SEMANA * 10) / 10,
      de: d.c, de_zona: zona(d.c), para: y.codigo, para_zona: zona(y.codigo) }, lado(d.it),
    { ganho_semana: Math.round(melhor.ganho * DIAS_SEMANA * 10) / 10,
      sobe: lado(y.it, { sku: y.it.sku, classe: produtos[y.it.sku] ? produtos[y.it.sku].classe || null : null, visitas_semana: Math.round(y.v * DIAS_SEMANA * 10) / 10 }) },
    melhor.kg === null ? { peso_nao_sabido: true } : {}));
  }
  propostas.sort((a, b) => b.ganho_semana - a.ganho_semana || (a.sku < b.sku ? -1 : 1));
  const lista = propostas.slice(0, limite);
  resumo.trocas = lista.length;
  resumo.ganho_semana = Math.round(lista.reduce((s, t) => s + t.ganho_semana, 0) * 10) / 10;
  return { propostas: lista, resumo };
}

module.exports = { LIMITE, DIAS_SEMANA, caixasDe, kgDaUnidade, propor };
