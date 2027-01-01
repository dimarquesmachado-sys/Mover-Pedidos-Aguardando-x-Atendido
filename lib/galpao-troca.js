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
       lib/galpao-giro: o produto sem visita não entra) — nunca A ou B (a posição boa de um A ou B é dele), nem o do giro sem classe
       (pouco dado: vale B, como no 📥 Guardar — o Codex, #1411), nunca a CASA de
       ninguém (das duas empresas, a fixada ou a sugerida: o papel vem antes da nota — princípio 9);
     · as DUAS posições só com aquele produto (das duas empresas — senão a troca deixa coisa misturada) e com TUDO livre: a peça que
       uma lista de separação aberta escolheu não sai (`livres`, lib/galpao-separacao › livres);
     · o de CADA LADO CABE no outro (a conta do quanto cabe — lib/galpao-palete › capacidadeDoItem —, com as medidas da posição de
       destino; sem a conta, a troca não entra: número errado é pior que número ausente);
     · o PESO (D3, até os limites do 6h): a unidade que sobe (a caixa; a peça, se ele está solto) de 25 kg ou mais não vai acima do
       nível 01. O peso que não se sabe não trava (como o 📥 Guardar) e vai dito (`peso_nao_sabido`);
     · o LIMITE DE PESO (24/12, passo 6h3 — lib/galpao-peso-trava, a trava do ➡️ Mover): a troca só entra se dá pra fazer sem a trava
       recusar, em pelo menos uma ordem — quem sobe primeiro (a de cima aguenta os dois por um instante) ou quem desce primeiro (a de baixo
       aguenta) — e cada posição aguenta o que fica nela. As trocas na mesma bandeja dividem um limite só. O peso que não se sabe não trava;
     · peça solta de A/B nunca vai pro alto: quem sobe é C (ou sem visita) — quem desce é o A/B.
   O GANHO, em visitas por semana: (as visitas por dia de quem desce − as de quem sobe) × 7 — as idas ao alto que deixam de existir
   (subida de empilhadeira ou de escada, a zona de onde ele sai). Só entra a troca com ganho. A lista, uma troca de cada vez: de
   cada um que desce, o melhor par da PRIMEIRA posição dele que tem par (a da peça solta antes da de caixa — o Codex, #1411); entre
   esses, o de mais ganho (empate: a melhor zona e o caminho — lib/galpao-esforco › comparar); cada produto e cada posição numa troca
   só (o mesmo C em duas posições boas sobe uma vez — o Codex, #1411); no máximo `limite` por semana (D8: 10, no sábado — por
   empresa). Sem par nenhum possível, conta em `sem_par`.

   ESPERA O INVENTÁRIO (D18 — o dono, 16/12: "Esperar o fim do inventário"): a troca muda a CASA de um produto pra uma posição onde ele
   não está — o que o D18 segura até o admin ligar 📋 Inventário terminado (nas duas empresas: a posição que uma não contou pode ter o
   da outra, e a conta do quanto cabe sairia errada). Até lá, nenhuma troca (`espera_inventario`).

   propor({ empresa, posicoes, itens, casas, sem_casa, produtos, livres, capacidade, kgPeca?, peso?, inventario_terminado, limite? })
     → { propostas, resumo, espera_inventario? }
     posicoes: { CODIGO: { zona, nivel, rua, andar } } — lib/galpao-esforco › mapa().posicoes (as cadastradas, fora a área de defeito)
     itens: { CODIGO: [{ empresa, sku, qtd, master, por_caixa?, medida?, lpn?, caixas_medidas?, pecas_caixas? }] } — o que está
       contado, das duas empresas, fora a área de defeito (`pecas_caixas`: as peças de cada caixa com código, pro peso)
     casas: [{ empresa, sku, codigo }] e sem_casa: [{ empresa, sku, classe, visitas_dia }] — lib/galpao-casa › juntar
     produtos: { SKU: { classe, visitas_dia } } — o giro desta empresa (todas as classes: quem sobe é o C)
     livres: { SKU: [{ endereco, livre }] } — os desta empresa
     capacidade(codigo, item) → lib/galpao-palete › capacidadeDoItem do item na posição `codigo` ({ caixas, tem }) | null
     kgPeca(sku, codigo) → o peso de uma peça em kg do item daquela posição | null; peso(codigo) → lib/galpao-peso-trava › restoDe | null
     → propostas: [{ empresa, sku, classe, visitas_semana, de, de_zona, para, para_zona, qtd, caixas?, solta, ganho_semana,
                     sobe: { sku, classe, visitas_semana, qtd, caixas?, solta }, peso_nao_sabido? }]
       (`sku`: quem desce; `de` → `para`: o caminho dele; quem sobe faz o contrário); resumo: { trocas, ganho_semana, sem_casa_no_alto,
       sem_par }

   A LISTA DA SEMANA (19/12, passo 8b3b): "a lista é de madrugada, nunca no horário do galpão" (o norte, 8b3) — a madrugada de SÁBADO
   (D8; o horário de São Paulo) calcula e guarda; a semana inteira lê a guardada (a conta lê o galpão inteiro das duas empresas — no
   dia, só o que é leve). Um arquivo por empresa, na pasta dela:
     { versao: 1, em, propostas, resumo, avisos, inventario_terminado, espera_inventario? }
   arquivo(CACHE_DIR) → o caminho; ler(arq) → { ok:true, lista } (lista null: nunca calculada) | { ok:false, erro } — o arquivo torto
   NUNCA vira "nenhuma troca" calado; gravar(arq, lista) → { ok:true } | { ok:false, erro } (troca inteira: a queda no meio não deixa
   o arquivo pela metade); ehSabado(t) → é sábado em São Paulo; texto(lista) → a linha da etapa da madrugada

   O ESTADO DE AGORA (19/12, passo 8b3c): a troca da lista vira tarefa na 📋 fila e, quando termina, a casa nova de quem desce é
   gravada no mesmo movimento (o norte: "a casa nova é gravada no mesmo movimento"). estado(contas) → o que falta, pelo que a contagem
   diz AGORA das duas posições (só dos dois produtos, desta empresa) e pelas casas fixadas:
     contas: { feita (a troca já está marcada como terminada na lista — marcarFeitas), para (a posição de destino), x_de, x_para, y_para (as peças contadas de quem desce na posição dele, de quem desce na de destino e de quem sobe na de
       destino), fixa_x (a posição da casa fixada de quem desce | null), outro_fixou (a posição de destino já é a casa fixada de outro
       produto, das duas empresas) }
     → 'feita' (a casa fixada de quem desce já é a de destino) · 'a_fazer' (os dois no lugar de antes) · 'falta_subir' (quem desce já
       chegou, quem sobe ainda está lá) · 'falta_descer' (quem sobe já saiu, quem desce ainda não chegou) · 'pronta' (quem desce chegou e
       quem sobe saiu: falta só gravar a casa) · 'mudou' (outra coisa: a casa dele foi fixada em outro lugar, a posição virou a casa de
       outro, quem desce sumiu dos dois lugares, a conta que não se sabe — a troca sai da fila, o 🏠 Casas segue o resto)
   A TROCA QUE TERMINOU fica MARCADA na lista da semana (`feitas`: { 'DE|SKU': { em, por, casa } } — o Codex, #1417: só a casa fixada
   não basta, o admin pode soltar a casa depois e a troca não pode voltar a fixá-la). chave(proposta) → 'DE|SKU'; marcarFeitas(arq,
   em, marcas) → grava as marcas na lista da semana `em` (a que mudou de semana no meio: não grava) → { ok } | { ok:false, erro }.
   inicioDoSabado(t) → o começo (00:00 de São Paulo) do último sábado até `t`: a lista que é de antes dele é a da semana passada — a
   madrugada que não a trocou no sábado (a casa pendente segurou, o serviço estava fora) troca na seguinte
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const E = require('./galpao-esforco');
const GPAL = require('./galpao-palete');
/* (de lib/galpao-guardar-onde: o alto 🟠/🔴 de onde desce, o embaixo 🟢/🟡 onde a separação pega sem subir, o A/B que tem casa e o
   D3 — a caixa de 25 kg ou mais não vai acima do nível 01) */
const { ZONAS_ALTO, ZONAS_BAIXO, COM_CASA, PESO_NAO_SOBE_KG } = require('./galpao-guardar-onde');
const LIMITE = 10;                               /* (D8: 10 trocas por semana — por empresa) */
const DIAS_SEMANA = 7;
const VERSAO = 1;
const fs = require('fs');
const path = require('path');

const solta = (it) => it.master !== true && !it.lpn;
const numero = (n) => typeof n === 'number' && Number.isFinite(n);
/* quantas caixas o item tem (a fechada), ou null */
function caixasDe(it) {
  if (it.lpn) return Array.isArray(it.caixas_medidas) && it.caixas_medidas.length ? it.caixas_medidas.length : null;
  /* (23/12, 6g4a) as caixas FECHADAS (lib/galpao-forma-item): com peças soltas junto (D22), são as de (qtd − soltas) */
  const f = require('./galpao-forma-item').formaDoItem(Object.assign({}, it, { master: true, qtd: Number(it.qtd), por_caixa: Number(it.por_caixa) }));
  return f.caixas > 0 ? f.caixas : null;
}
/* o peso da unidade que se carrega (a caixa — a com código, a mais pesada; a peça, se solta) → kg | null */
function kgDaUnidade(it, kgPeca, codigo) {
  let kp = null;
  try { kp = kgPeca(it.sku, codigo); } catch (e) { kp = null; }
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
    if (!(Number.isInteger(cabem) && Number.isInteger(tem) && tem > 0 && cabem >= tem)) return false;
    if (!cap.soltas) return true;
    const f = GPAL.fracaoDoItem(cap).fracao;   /* (01/01, GW08) as caixas E as soltas junto delas; sem a medida da peça não se sabe: não troca */
    return f != null && f <= 1;
  };
  /* (24/12, 6h3) o limite de peso das duas posições: `gasto` = os kg que as trocas já escolhidas ACRESCENTAM na unidade (o que elas tiram não
     conta: podem ser feitas em qualquer ordem) */
  const gasto = new Map(), pesoLidos = new Map();
  const pesoDe = (c) => { if (!pesoLidos.has(c)) pesoLidos.set(c, (typeof x.peso === 'function' && x.peso(c)) || null); return pesoLidos.get(c); };   /* (uma leitura por posição — o Codex, #1719) */
  const kgTodo = (it, c) => { let k = null; try { k = kgPeca(it.sku, c); } catch (e) { k = null; } return numero(k) && k > 0 ? k * it.qtd : 0; };
  const aguenta = (de, desce, para, sobe) => {
    const alto = pesoDe(de), baixo = pesoDe(para);
    if (alto && baixo && alto.chave === baixo.chave) return true;
    const cabe = (w, kg) => !w || w.resto - (gasto.get(w.chave) || 0) - kg >= 0, d = kgTodo(desce, de), s = kgTodo(sobe, para);
    return (cabe(alto, s) && cabe(baixo, d - s)) || (cabe(baixo, d) && cabe(alto, s - d));
  };
  const anotarPeso = (de, desce, para, sobe) => {
    const dif = kgTodo(desce, de) - kgTodo(sobe, para);
    for (const [w, kg] of [[pesoDe(para), dif], [pesoDe(de), -dif]]) if (w && kg > 0) gasto.set(w.chave, (gasto.get(w.chave) || 0) + kg);
  };
  /* a visita por dia de quem sobe: a do giro (C), ou 0 (sem visita na janela: não está no giro); A/B, ou sem classe, não sobe → null */
  const visitasDeQuemSobe = (s) => {
    const p = produtos[s];
    if (!p) return 0;
    /* (o Codex, #1411) no giro, só o C sobe: o sem classe (pouco dado — lib/galpao-giro) vale B, como no 📥 Guardar */
    if (p.classe !== 'C') return null;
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
  /* QUEM DESCE: o A/B sem casa desta empresa, com visita (um registro por produto — o de mais visita: o repetido não ganha outra
     troca) */
  const vistos = new Set();
  const descem = (Array.isArray(x.sem_casa) ? x.sem_casa : [])
    .filter((p) => p && p.empresa === EU && typeof p.sku === 'string' && p.sku && COM_CASA.indexOf(p.classe) >= 0 && numero(p.visitas_dia) && p.visitas_dia > 0)
    .sort((a, b) => b.visitas_dia - a.visitas_dia || (a.sku < b.sku ? -1 : 1))
    .filter((p) => !vistos.has(p.sku) && vistos.add(p.sku));
  /* 1. OS PARES POSSÍVEIS de cada um que desce: as posições dele no alto, só dele — a da peça solta primeiro (a separação tira dali
     hoje), depois a de menos esforço —, cada uma com quem pode subir pra ela (cabe dos dois lados, o peso, menos visita), o de mais
     ganho primeiro (quem sobe com menos visitas), depois a melhor zona e o caminho */
  const cands = [];
  for (const p of descem) {
    const deles = Object.keys(posicoes).filter((c) => ZONAS_ALTO.indexOf(zona(c)) >= 0 && !ehCasa.has(c))
      .map((c) => ({ c, it: soUm(c) })).filter((d) => d.it && d.it.sku === p.sku)
      .sort((a, b) => (solta(b.it) ? 1 : 0) - (solta(a.it) ? 1 : 0) || E.comparar(Object.assign({ codigo: a.c }, posicoes[a.c]), Object.assign({ codigo: b.c }, posicoes[b.c])));
    if (!deles.length) continue;
    resumo.sem_casa_no_alto++;
    const fontes = [];
    for (const d of deles) {
      const nivelDe = posicoes[d.c].nivel, ys = [];
      for (const y of sobem) {
        if (!(y.v < p.visitas_dia)) continue;
        /* o peso de quem sobe (D3): a unidade de 25 kg ou mais não vai acima do nível 01 */
        const kg = kgDaUnidade(y.it, kgPeca, y.codigo);
        if (kg !== null && kg >= PESO_NAO_SOBE_KG && !(Number.isInteger(nivelDe) && nivelDe <= 1)) continue;   /* (o nível que não se sabe: aéreo) */
        if (!cabe(y.codigo, d.it) || !cabe(d.c, y.it)) continue;
        if (!aguenta(d.c, d.it, y.codigo, y.it)) continue;
        ys.push({ y, ganho: p.visitas_dia - y.v, kg });
      }
      ys.sort((a, b) => b.ganho - a.ganho || E.comparar(a.y, b.y));
      if (ys.length) fontes.push({ d, ys });
    }
    if (!fontes.length) { resumo.sem_par++; continue; }
    cands.push({ p, fontes });
  }
  /* 2. A LISTA, uma troca de cada vez: a de mais ganho entre as melhores de cada um (a posição da solta antes da de caixa — o Codex,
     #1411: a solta que fica lá em cima deixa a separação subindo), cada produto e cada posição numa troca só (o Codex, #1411: o mesmo
     C em duas posições boas não sobe duas vezes), até o limite (D8). (A posição vai junto com o produto: cada uma tem um item só —
     o produto que já trocou leva as dele) */
  const usadoSku = new Set(), propostas = [];
  while (propostas.length < limite) {
    let melhor = null;
    for (const c of cands) {
      if (usadoSku.has(c.p.sku)) continue;
      for (const f of c.fontes) {
        const z = f.ys.find((q) => !usadoSku.has(q.y.it.sku) && aguenta(f.d.c, f.d.it, q.y.codigo, q.y.it));
        if (!z) continue;
        if (!melhor || z.ganho > melhor.ganho || (z.ganho === melhor.ganho && E.comparar(z.y, melhor.y) < 0)) melhor = Object.assign({ p: c.p, d: f.d }, z);
        break;
      }
    }
    if (!melhor) break;
    const { p, d, y } = melhor;
    usadoSku.add(p.sku); usadoSku.add(y.it.sku);
    anotarPeso(d.c, d.it, y.codigo, y.it);
    const lado = (it, v) => Object.assign({ qtd: it.qtd }, solta(it) ? {} : { caixas: caixasDe(it) }, { solta: solta(it) }, v);
    propostas.push(Object.assign({ empresa: EU, sku: p.sku, classe: p.classe, visitas_semana: Math.round(p.visitas_dia * DIAS_SEMANA * 10) / 10,
      de: d.c, de_zona: zona(d.c), para: y.codigo, para_zona: zona(y.codigo) }, lado(d.it),
    { ganho_semana: Math.round(melhor.ganho * DIAS_SEMANA * 10) / 10,
      sobe: lado(y.it, { sku: y.it.sku, classe: produtos[y.it.sku] ? produtos[y.it.sku].classe || null : null, visitas_semana: Math.round(y.v * DIAS_SEMANA * 10) / 10 }) },
    melhor.kg === null ? { peso_nao_sabido: true } : {}));
  }
  /* (a que caiu pra posição de caixa pode ganhar mais que a rodada de antes: a lista sai pelo ganho) */
  propostas.sort((a, b) => b.ganho_semana - a.ganho_semana);
  resumo.trocas = propostas.length;
  resumo.ganho_semana = Math.round(propostas.reduce((s, t) => s + t.ganho_semana, 0) * 10) / 10;
  return { propostas, resumo };
}

/* ═══ O ESTADO DE AGORA (8b3c) ═══ */
function estado(a) {
  const x = a || {};
  if (x.feita === true) return 'feita';
  if (x.fixa_x) return x.fixa_x === x.para ? 'feita' : 'mudou';
  if (x.outro_fixou) return 'mudou';
  const n = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
  const xDe = n(x.x_de), xPara = n(x.x_para), yPara = n(x.y_para);
  if (xDe === null || xPara === null || yPara === null) return 'mudou';
  if (xPara > 0) return yPara > 0 ? 'falta_subir' : 'pronta';
  if (xDe > 0) return yPara > 0 ? 'a_fazer' : 'falta_descer';
  return 'mudou';
}

/* ═══ A LISTA DA SEMANA (8b3b) ═══ */
const arquivo = (CACHE_DIR) => path.join(CACHE_DIR, 'galpao-trocas.json');
function ler(arq) {
  let txt;
  try { txt = fs.readFileSync(arq, 'utf8'); }
  catch (e) {
    if (e && e.code === 'ENOENT') return { ok: true, lista: null };
    return { ok: false, erro: 'não consegui ler a lista das 🔁 trocas (' + ((e && e.message) || e) + ')' };
  }
  let d;
  try { d = JSON.parse(txt); } catch (e) { return { ok: false, erro: 'o arquivo das 🔁 trocas está estragado (' + e.message + ')' }; }
  if (!d || typeof d !== 'object' || typeof d.em !== 'string' || !Number.isFinite(Date.parse(d.em)) || !Array.isArray(d.propostas) || !d.resumo || typeof d.resumo !== 'object') {
    return { ok: false, erro: 'o arquivo das 🔁 trocas está estragado (sem a data, as propostas ou o resumo)' };
  }
  if (d.feitas != null && (typeof d.feitas !== 'object' || Array.isArray(d.feitas))) return { ok: false, erro: 'o arquivo das 🔁 trocas está estragado (as feitas)' };
  return { ok: true, lista: d };
}
function gravar(arq, lista) {
  const tmp = arq + '.tmp-' + process.pid;
  try {
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(Object.assign({ versao: VERSAO }, lista)));
    fs.renameSync(tmp, arq);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) { /* (não chegou a existir) */ }
    return { ok: false, erro: 'não gravou a lista das 🔁 trocas (' + ((e && e.message) || e) + ') — fica a da semana passada' };
  }
  return { ok: true };
}
const chave = (p) => String(p.de) + '|' + String(p.sku);
function marcarFeitas(arq, em, marcas) {
  const l = ler(arq);
  if (!l.ok) return { ok: false, erro: l.erro };
  if (!l.lista || l.lista.em !== em) return { ok: false, erro: 'a lista das 🔁 trocas mudou de semana no meio — a marca não foi gravada' };
  return gravar(arq, Object.assign({}, l.lista, { feitas: Object.assign({}, l.lista.feitas || {}, marcas) }));
}
const DIA_MS = 86400000;
function inicioDoSabado(t) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(new Date(t))) p[x.type] = x.value;
  const atras = { Sat: 0, Sun: 1, Mon: 2, Tue: 3, Wed: 4, Thu: 5, Fri: 6 }[p.weekday];
  return Date.parse(p.year + '-' + p.month + '-' + p.day + 'T00:00:00-03:00') - atras * DIA_MS;   /* (São Paulo sem horário de verão desde 2019) */
}
const ehSabado = (t) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(new Date(t)) === 'Sat';
function texto(l) {
  if (!l || typeof l !== 'object') return 'sem a lista';
  if (l.espera_inventario) return 'nenhuma troca: espera o 📋 inventário terminado (D18)';
  const r = l.resumo || {}, n = Array.isArray(l.propostas) ? l.propostas.length : 0;
  const base = n ? n + (n === 1 ? ' troca' : ' trocas') + ' pra esta semana — ' + String(r.ganho_semana).replace('.', ',') + ' idas ao alto a menos por semana'
    : 'nenhuma troca esta semana';
  const resto = [];
  if (r.sem_casa_no_alto) resto.push(r.sem_casa_no_alto + ' A/B sem casa no alto');
  if (r.sem_par) resto.push(r.sem_par + ' sem posição boa onde caiba');
  if (Array.isArray(l.avisos) && l.avisos.length) resto.push('⚠️ ' + l.avisos.join(' · '));
  return base + (resto.length ? ' (' + resto.join('; ') + ')' : '');
}

module.exports = { LIMITE, DIAS_SEMANA, caixasDe, kgDaUnidade, propor, estado, arquivo, ler, gravar, chave, marcarFeitas, inicioDoSabado, ehSabado, texto };
