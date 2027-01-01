'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-palete.js — COMO MONTAR O PALETE COM AS CAIXAS MASTER (15/12/2026 — passo 6a do WMS, docs/NORTE-WMS.md)

   O dono: "outra coisa que você precisa fazer também é como o funcionário vai colocar a caixa no pallet, entende? Se ele vai
   colocar de lado, se vão ser tipo cada andar com 5 caixas, com meia dúzia, e quantos andares ele vai conseguir colocar para que
   possa caber em algum dos níveis aí dos porta-pallets"; e "e aquele negócio do palete, como organizar as caixas, do modo mais
   otimizado possível num palete". É o que os WMS chamam de TI × HI: quantas caixas numa CAMADA do palete (o TI) e quantas
   camadas (o HI) — a camada sai daqui; quantas camadas, da altura de carga do nível (lib/galpao-medidas › cargaPalete).

   O PALETE MONTADO (o dono, 15/12): o PBR de 1,00 × 1,20 m; as caixas podem passar uns 5 cm no fundo ("ele fica atrás do
   porta-pallet") — 125 cm de fundo; e, dos lados, o vão comum (229 cm, dois paletes) com 7,5 cm de folga em cada lado de cada
   palete ("7,5 então. Que é o mínimo de padrão que pede") deixa o palete com as caixas em até 103 cm de largura. Por isso a
   camada é montada em 103 × 125 cm. A posição de vão diferente confere a dela com a carga (passo 6c, o "onde guardar").

   A CAMADA: a caixa vista de cima pode ir num sentido ou girada (o comprido pra frente ou pro lado); a melhor camada mistura os
   dois — um bloco num sentido e, no que sobra, outro bloco girado (o "padrão de dois blocos", o que os montadores de palete
   fazem). Testa todos os cortes (na largura e no fundo, começando por um sentido ou pelo outro) e fica com o que põe mais caixas.
   EM PÉ é a caixa com a altura que a contagem mediu em cima (a de quem mediu: a caixa como ela fica); DEITADA é com outro lado
   pra cima. Volta sempre a em pé (a caixa que não pode deitar — "este lado pra cima" — fica com ela) e, quando deitar cabe mais
   caixa por altura de palete, a deitada também, pra quem pode deitar.

   O que não vira número: caixa sem medida (ou com medida que não é número > 0) → null; caixa maior que o palete nos dois
   sentidos → 0 caixas na camada (não cabe), nunca um número inventado.
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

const MONTAGEM = Object.freeze({ largura: 103, fundo: 125 });   /* (o palete com as caixas, em cm — ver acima) */
const r1 = (x) => Math.round(x * 10) / 10;

/* a MELHOR CAMADA de caixas `x` × `y` (vistas de cima, em cm) numa área `W` × `D` → { caixas, blocos: [{ x0, y0, cols, rows, w, d }] }
   (cada bloco: `cols` caixas na largura, `rows` no fundo, cada caixa `w` de largura e `d` de fundo, começando em x0, y0) */
function camada(W, D, x, y) {
  let melhor = { caixas: 0, blocos: [] };
  const tenta = (blocos) => {
    const n = blocos.reduce((s, b) => s + b.cols * b.rows, 0);
    if (n > melhor.caixas) melhor = { caixas: n, blocos: blocos.filter((b) => b.cols > 0 && b.rows > 0) };
  };
  if (!(x > 0 && y > 0)) return melhor;
  /* (uma passada cobre os dois sentidos: com k = 0 é tudo girado, e com k no máximo é tudo no sentido medido — conferido caixa a
     caixa, de 5 a 110 cm, que começar pelo girado não muda nenhuma conta) */
  /* corte na LARGURA: k colunas com a caixa `x` × `y`; no que sobra da largura, a caixa girada (`y` × `x`) */
  for (let k = 0; k * x <= W + 1e-9; k++) {
    const resto = W - k * x;
    tenta([{ x0: 0, y0: 0, cols: k, rows: Math.floor((D + 1e-9) / y), w: x, d: y },
      { x0: r1(k * x), y0: 0, cols: Math.floor((resto + 1e-9) / y), rows: Math.floor((D + 1e-9) / x), w: y, d: x }]);
  }
  /* corte no FUNDO: k fileiras com a caixa `x` × `y`; no que sobra do fundo, a caixa girada */
  for (let k = 0; k * y <= D + 1e-9; k++) {
    const resto = D - k * y;
    tenta([{ x0: 0, y0: 0, cols: Math.floor((W + 1e-9) / x), rows: k, w: x, d: y },
      { x0: 0, y0: r1(k * y), cols: Math.floor((W + 1e-9) / y), rows: Math.floor((resto + 1e-9) / x), w: y, d: x }]);
  }
  return melhor;
}

/* a caixa `c` ({ l, a, p } em cm — largura × altura × profundidade, a da contagem) no palete montado (`area`: MONTAGEM se não
   disser) → { em_pe: { altura, por_camada, blocos }, deitada: {…} | null, area } | null (sem medida) */
function montar(c, area) {
  const A = area || MONTAGEM;
  const l = Number(c && c.l), a = Number(c && c.a), p = Number(c && c.p);
  if (!(l > 0 && a > 0 && p > 0)) return null;
  const opcao = (altura, x, y) => { const cm = camada(A.largura, A.fundo, x, y); return { altura, por_camada: cm.caixas, blocos: cm.blocos }; };
  const emPe = opcao(a, l, p);
  /* deitada: com a largura ou com a profundidade pra cima — a que põe mais caixa por cm de altura do palete */
  const dens = (o) => (o.por_camada > 0 ? o.por_camada / o.altura : 0);
  const deitadas = [opcao(l, a, p), opcao(p, l, a)].sort((u, v) => dens(v) - dens(u));
  const deitada = deitadas[0] && dens(deitadas[0]) > dens(emPe) + 1e-9 ? deitadas[0] : null;
  return { em_pe: emPe, deitada, area: { largura: A.largura, fundo: A.fundo } };
}

/* quantas camadas e caixas de uma opção (`o`: em_pe ou deitada) cabem num nível com `carga` cm de altura em cima do palete
   (lib/galpao-medidas › cargaPalete) → { camadas, caixas } | null (sem a carga) */
function noNivel(o, carga) {
  if (!o || !(o.altura > 0) || carga == null || !(Number(carga) > 0)) return null;
  const camadas = Math.floor((Number(carga) + 1e-9) / o.altura);
  return { camadas, caixas: camadas * o.por_camada };
}

/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   15/12 — QUANTO CABE NUMA POSIÇÃO (passo 6b — docs/NORTE-ESTOQUE-INTELIGENTE.md). Juntando a medida do nível (lib/galpao-medidas
   › vista: o prédio e o item do nível) com a caixa master: quantas caixas cabem num lugar do nível (um palete do porta-palete, ou
   a bandeja da estante). É a base do "onde cabe" (6g), da "posição mal usada" (6c) e do máximo da casa (6f).

   PORTA-PALETE: a camada é montada na área do palete daquela posição — a largura da carga (o vão dela menos as folgas, ÷ os
   paletes do nível), no máximo a do palete montado (103: as caixas passam uns 3 cm de cada lado do PBR, não mais), e o fundo da
   carga (125); as camadas, a altura da carga (a altura livre − a base do palete − 10 cm pra empilhadeira). A largura de carga
   menor que o próprio PBR (100) = o palete não entra: 0 caixas, `limitado_por: 'largura'`. A caixa maior que a área (nos dois
   sentidos): 0, `'area'`; a camada mais alta que o lugar: 0, `'altura'`.
   O NÍVEL DE CHAPA (a chapa de madeira que ocupa o nível todo — lib/galpao-planta, 03/12; aqui: o prédio de 2 paletes com o nível
   de 1 lugar só): as caixas vão direto na chapa, sem palete, e o fundo da chapa não está medido — sem número (`motivo: 'chapa'`),
   nunca a conta do palete.
   ESTANTE: a bandeja (a largura medida × a profundidade da estante) e a altura livre dela menos FOLGA_BANDEJA (a mão precisa de um
   respiro pra pôr e tirar a caixa — 2 cm, escolha minha: o dono muda se quiser).

   A caixa vai DO JEITO QUE CABE MAIS (D4, o dono, 16/12: "Praticamente nao tem essa de deitada, de pé, os estoquistas fazem da forma
   pra caber mais, que de pra montar o palete ou estante"): em pé (a altura que a contagem mediu, em cima) ou deitada (com a largura
   ou a profundidade pra cima) — a que põe mais caixas INTEIRAS neste lugar vale (`sentido`); no empate, em pé. O outro jeito vem à
   parte (`outro`: só o que a conta das camadas precisa — o já coube usa o maior por camada). Os limites que existirem cortam a conta: `max_camadas` (o empilhamento
   da caixa, D4) e o peso (`limite_kg` do lugar com o `peso_caixa_kg`; 6h) — e o `limitado_por` diz qual. Sem a medida do nível ou
   da caixa: null, com o motivo (nunca zero, nunca chute).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const PBR_LARGURA = 100;      /* (o palete PBR: 1,00 × 1,20 m) */
const FOLGA_BANDEJA = 2;      /* (cm de respiro em cima da caixa na bandeja da estante — escolha minha, 15/12) */

/* o lugar de um nível: { tipo, largura, fundo, altura } (a área e a altura que as caixas podem ocupar) | { motivo } */
function lugarDoNivel(predio, nivel) {
  if (!predio || !nivel) return { motivo: 'sem_medida' };
  /* (22/12, Codex #1463) o prédio AVULSO (o C-00: meio palete no chão — lib/galpao-planta): não é a posição de um palete PBR inteiro; a
     régua do palete (o de 1,00 m que tem que entrar, o fundo de 1,20 m) daria 0 ou um número de palete cheio. (22/12, com a medida do
     Lucas) O lugar dele é a MADEIRA: a largura, o fundo e a altura medidos (lib/galpao-medidas › cargaAvulso) — sem palete pra entrar.
     Sem alguma das três: sem número */
  if (predio.avulso === true) {
    const c = nivel.carga;
    if (!c || !(c.largura > 0) || !(c.fundo > 0) || !(c.altura > 0)) return { motivo: 'sem_medida' };
    return { tipo: 'avulso', largura: c.largura, fundo: c.fundo, altura: c.altura };
  }
  if (predio.tipo === 'palete') {
    if (predio.aptos > 1 && nivel.aptos === 1) return { motivo: 'chapa' };
    const c = nivel.carga;
    if (!c || c.largura == null || c.altura == null || c.fundo == null) return { motivo: 'sem_medida' };
    return { tipo: 'palete', largura: Math.min(c.largura, MONTAGEM.largura), fundo: c.fundo, altura: c.altura, palete_entra: c.largura >= PBR_LARGURA };
  }
  if (predio.tipo === 'estante') {
    const largura = Number(nivel.largura), fundo = Number(predio.prof), livre = Number(nivel.livre);
    if (nivel.largura == null || predio.prof == null || nivel.livre == null || !(largura > 0) || !(fundo > 0) || !(livre > 0)) return { motivo: 'sem_medida' };
    return { tipo: 'estante', largura, fundo, altura: r1(livre - FOLGA_BANDEJA) };
  }
  return { motivo: 'sem_medida' };
}

/* quantas caixas de uma opção (em pé ou deitada) cabem no lugar, com os limites → { caixas, camadas, por_camada, altura_camada,
   limitado_por } */
function noLugar(o, lugar, lim) {
  if (!o) return null;
  let camadas = o.por_camada > 0 && lugar.altura > 0 ? Math.floor((lugar.altura + 1e-9) / o.altura) : 0;
  let limitado = o.por_camada === 0 ? 'area' : camadas === 0 ? 'altura' : null;   /* ('area': a caixa não cabe na área do lugar) */
  if (camadas > 0 && lim.max_camadas != null && lim.max_camadas >= 0 && camadas > lim.max_camadas) { camadas = Math.floor(lim.max_camadas); limitado = 'empilhamento'; }
  let caixas = camadas * o.por_camada;
  if (caixas > 0 && lim.peso_caixa_kg > 0 && lim.limite_kg != null && lim.limite_kg >= 0) {
    const pesoMax = Math.floor((lim.limite_kg + 1e-9) / lim.peso_caixa_kg);
    if (caixas > pesoMax) { caixas = pesoMax; limitado = 'peso'; }
  }
  return { caixas, camadas, por_camada: o.por_camada, altura_camada: o.altura, limitado_por: limitado };
}

/* QUANTO CABE de uma caixa (`caixa` = { l, a, p } em cm, a da contagem) num nível de um prédio medido (`predio` = lib/galpao-medidas
   › vista; `nivel` = um item de predio.niveis_med). `lim` (opcional): { max_camadas, peso_caixa_kg, limite_kg }.
   → { caixas, camadas, por_camada, altura_camada, limitado_por, sentido: 'em_pe' | 'deitada', lugar, outro?, peso_kg? } | { caixas: null,
   motivo: 'sem_medida' | 'sem_caixa' | 'chapa' } */
function capacidade(predio, nivel, caixa, lim) {
  const L = lim || {};
  const lugar = lugarDoNivel(predio, nivel);
  if (lugar.motivo) return { caixas: null, motivo: lugar.motivo };
  /* (Codex #1349) a caixa sem medida é "não sei" (null) mesmo onde o palete não entra: o 0 é só pra caixa medida que não cabe */
  const m = montar(caixa, { largura: lugar.largura, fundo: lugar.fundo });
  if (!m) return { caixas: null, motivo: 'sem_caixa' };
  if (lugar.tipo === 'palete' && !lugar.palete_entra) return { caixas: 0, camadas: 0, por_camada: 0, altura_camada: null, limitado_por: 'largura', sentido: 'em_pe', lugar };
  const emPe = noLugar(m.em_pe, lugar, L);
  /* (Codex #1349) as DUAS deitadas, cada uma contada na altura DESTE lugar: a escolha do `montar` (caixas por cm de altura, sem
     saber a altura) não diz quantas caixas INTEIRAS cabem aqui — na bandeja de 25 cm úteis, a caixa 20 × 20 × 25 em pé põe 7
     (1 camada de 20), e deitada com os 25 cm pra cima, 8 */
  const l = Number(caixa.l), a = Number(caixa.a), p = Number(caixa.p);
  const opcao = (altura, x, y) => noLugar({ altura, por_camada: camada(lugar.largura, lugar.fundo, x, y).caixas }, lugar, L);
  const dt = [opcao(l, a, p), opcao(p, l, a)].sort((u, v) => v.caixas - u.caixas)[0];
  /* (D4, 16/12) vale o jeito que põe mais caixas; no empate, em pé */
  const deitada = dt.caixas > emPe.caixas;
  const r = Object.assign(deitada ? dt : emPe, { sentido: deitada ? 'deitada' : 'em_pe', lugar });
  const o = deitada ? emPe : dt;
  if (o.por_camada > 0) r.outro = { sentido: deitada ? 'em_pe' : 'deitada', caixas: o.caixas, camadas: o.camadas, por_camada: o.por_camada };
  if (L.peso_caixa_kg > 0) r.peso_kg = Math.round(r.caixas * L.peso_caixa_kg * 10) / 10;
  return r;
}

/* 15/12 (passo 6b2) — QUANTO CABE NA POSIÇÃO DE UM ITEM DO 📍 MAPEAMENTO: a posição (o código: rua, prédio, nível), as medidas do
   galpão (lib/galpao-medidas › todas().medidas) e a caixa master do item:
   · com código (LPN): as caixas DELE, cada uma com a medida dela (princípio 8 do norte — o registro de cada caixa). Todas com a
     mesma medida (até 0,5 cm) → essa caixa, e `tem` = quantas caixas; de medidas diferentes ou alguma sem medida → sem conta
     (`motivo: 'caixas_diferentes'`): a soma de tamanhos diferentes não diz quanto cabe de um;
   · sem código, com a 📏 da posição → ela; `tem` = as caixas fechadas (as peças menos as soltas, ÷ as peças por caixa —
     lib/galpao-forma-item), só se fechar em caixas inteiras;
   · sem a da posição → a última caixa conhecida do produto (`conhecida`, lib/galpao-estoque › caixasDe) — `fonte: 'produto'`, e
     sem `tem` (não se sabe se a desta posição é igual).
   · 16/12 — A PEÇA SOLTA NA CAIXA DELA (o dono: "Da pra paletizar tb produto sem estar na caixa mae. Marteletes, plantadeiras, tem
     mtos itens q vem só a caixa unitaria sem estar em caixa mae"): o item que não é caixa master, com a medida da embalagem de uma
     peça (`peca`, a do Bling — lib/galpao-catalogo › medidaDaPeca) → cada peça é uma caixa: `fonte: 'unidade'`, `tem` = as peças.
   Sem a medida da posição ou da caixa (ou da peça) → null (a tela não diz nada).
   01/01/2027 (auditoria do GPT, GW08) — com PEÇAS SOLTAS junto das caixas fechadas (D22), a resposta leva também `soltas: { tem, cabem }`: quantas
   são e quantas caberiam delas sozinhas ali, pela medida de UMA peça (`peca`); sem essa medida, `cabem: null` — não se sabe, nunca "não ocupa".
   01/01/2027 (medido na produção: 87 de 732 posições) — A PEÇA SOLTA QUE PASSA DO VOLUME DA POSIÇÃO. 4.801 folhas de lixa onde a conta dizia caber 222: a
   medida do Bling é a da EMBALAGEM DE ENVIO (a folha com 2 cm de espessura), não a da peça, e a posição saía "100% cheia". O que já está lá prova que a
   medida não é a da peça: a resposta leva `impossivel: true`, e a ocupação não se sabe (fracaoDoItem). A caixa master, medida pela equipe, segue como era.
   E a equipe MEDE (lib/galpao-medida-peca): a `peca` pode vir como um MONTE de `n` peças ({ l, a, p, n, equipe: true }) — ele conta como uma caixa de `n`
   peças; `caixas` sai em peças, `camadas` e `por_camada` em montes, com `monte: n` e `equipe: true`. O monte que não entra ali inteiro: sem conta.
   → null | { caixas, …(capacidade), caixa, fonte: 'caixas' | 'posicao' | 'produto' | 'unidade', tem: número | null } | { caixas: null, motivo } */
const MEDIDA_IGUAL_CM = 0.5;
const mesmaCaixa = (x, y) => !!(x && y && ['l', 'a', 'p'].every((k) => Math.abs(Number(x[k]) - Number(y[k])) <= MEDIDA_IGUAL_CM));
const doMonte = (m) => (m && Number.isInteger(m.n) && m.n > 1 ? m.n : 1);
/* `n` peças desta medida (a de uma peça, ou a de um monte de `m.n`) somam mais volume do que o lugar tem → true (sem uma das medidas, não se prova: false) */
function passaDoLugar(n, m, lugar) {
  const v = (...x) => x.reduce((a, b) => a * (Number(b) || 0), 1), cheio = lugar ? v(lugar.largura, lugar.fundo, lugar.altura) : 0;
  return !!(m && cheio > 0 && v(n, m.l, m.a, m.p) / doMonte(m) > cheio + 1e-6);
}
function capacidadeDoItem(medidas, codigo, item, conhecida, lim, peca) {
  const temCod = !!(item && Array.isArray(item.lpn) && item.lpn.length);
  const solta = !!(item && item.master !== true && !temCod);   /* (a solta sem a medida da peça: a conta abaixo dá "sem caixa" → null) */
  if (!item) return null;
  const e = require('./galpao-enderecos').ler(codigo);
  if (!e) return null;
  const predio = medidas && medidas[e.rua + '-' + String(e.predio).padStart(2, '0')];
  const nivel = predio && Array.isArray(predio.niveis_med) ? predio.niveis_med.find((n) => n.nivel === e.nivel) : null;
  if (!predio || !nivel) return null;
  let caixa = null, fonte = null, tem = null;
  if (solta) {
    caixa = peca; fonte = 'unidade';
    const q = Number(item.qtd);
    tem = q > 0 && Number.isInteger(q) ? q : null;
  } else if (temCod) {
    const cs = Array.isArray(item.caixas) ? item.caixas : [];
    if (cs.length !== item.lpn.length || !cs.every((c) => c && c.medida) || !cs.every((c) => mesmaCaixa(c.medida, cs[0].medida))) return { caixas: null, motivo: 'caixas_diferentes' };
    caixa = cs[0].medida; fonte = 'caixas'; tem = cs.length;
  } else if (item.medida) {
    caixa = item.medida; fonte = 'posicao';
    /* (23/12, 6g4a) as caixas FECHADAS da posição (lib/galpao-forma-item): com peças soltas junto (D22), as caixas são as de (qtd − soltas) —
       nunca "32 peças não fecham caixas de 10" */
    const f = require('./galpao-forma-item').formaDoItem(Object.assign({}, item, { master: true, qtd: Number(item.qtd), por_caixa: Number(item.por_caixa) }));
    tem = f.caixas > 0 ? f.caixas : null;
  } else if (conhecida && conhecida.medida) {
    caixa = conhecida.medida; fonte = 'produto';
  } else return null;
  const c = capacidade(predio, nivel, caixa, lim);
  if (c.caixas == null) return c.motivo === 'sem_caixa' ? null : (c.motivo === 'sem_medida' ? null : { caixas: null, motivo: c.motivo });
  const monte = solta ? doMonte(peca) : 1;
  if (monte > 1) { if (!(c.caixas > 0)) return null; c.caixas *= monte; if (c.outro) c.outro.caixas *= monte; c.monte = monte; }
  if (solta && peca.equipe === true) c.equipe = true;
  const r = Object.assign(c, { caixa: { l: Number(caixa.l), a: Number(caixa.a), p: Number(caixa.p) }, fonte, tem });
  if (solta && passaDoLugar(tem, caixa, c.lugar)) r.impossivel = true;
  const s = fonte === 'posicao' ? require('./galpao-forma-item').soltasDe(item) : 0;
  if (s) { const cp = peca ? capacidade(predio, nivel, peca, lim) : null; r.soltas = { tem: s, cabem: cp && cp.caixas != null && !passaDoLugar(s, peca, cp.lugar) && (cp.caixas > 0 || doMonte(peca) === 1) ? cp.caixas * doMonte(peca) : null }; }
  return r;
}

/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   16/12 — O RETRATO DO ESPAÇO (passo 6c — docs/NORTE-ESTOQUE-INTELIGENTE.md). O dono: "A ideia é ver os espaços no galpão e checar
   c cada produto, seja cxa master, caixa solta, e ate ambos juntos, e ate produtos misturados de diferentes SKUs"; e "Lembrando q os
   estoquistas ainda tao fazendo inventario. Entao pode ter mais coisa ainda pra se contar".
   Entra a lista dos itens das posições (as DUAS empresas do galpão), cada um com a `capacidade` dele (capacidadeDoItem). Por posição:
   · a OCUPAÇÃO = a soma, item a item, de quanto ele ocupa do que caberia dele sozinho (tem ÷ cabem). Junta caixa master, peça na
     caixa dela e SKUs diferentes na mesma posição. Só quando TODOS os itens têm a conta — um sem medida deixa a posição "sem conta"
     (com o porquê): metade da posição contada não diz quanto sobra;
   · "cabem" é o do jeito que põe mais caixas, em pé ou deitada (D4 — o dono, 16/12: "os estoquistas fazem da forma pra caber mais");
   · MAL USADA: a ocupação abaixo do `limiar` (D7: 20%) — uma caixa só onde cabem 20. Só com o estoque das duas empresas
     (`vizinha_ok`): sem o da outra, a posição pode ter o dela e não estar mal usada;
   · NÃO FECHA: o item com MAIS do que a conta diz que cabe — a medida da posição ou da caixa está errada, ou a contagem. Vale
     mesmo sem a vizinha (é do próprio item).
   A posição SEM nada contado não entra: não é vazia, pode ser a que o inventário ainda não chegou. A área de defeito já vem de fora.
   20/12 (10e4 do norte — "Ocupação por VOLUME do galpão e por rua: espaço de verdade, não só posição com algo") — a OCUPAÇÃO DAS
   POSIÇÕES CONTADAS: a média da ocupação das que têm a conta (cada uma até 100% — a que não fecha não puxa a média pra cima: a
   conta dela está errada), do galpão (`ocupacao`) e de cada rua (`ocupacao_rua`, { 'A': 0.62 }). É a conta do "cabem" (o volume
   da caixa e o da posição, no jeito que mais cabe) — melhor que dividir volume por volume, que daria por cheia a posição com o vão
   que nenhuma caixa usa. Só com o estoque das duas empresas (`vizinha_ok`; sem ela, null — a posição pode ter o da outra); sem
   posição com a conta, null.
   → { limiar, vizinha_ok, posicoes, com_conta, sem_conta: { motivo: n }, mal_usadas: [...], nao_fecham: [...], ocupacao,
       ocupacao_rua }
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const LIMIAR_MAL_USADA = 0.2;   /* (D7 do norte: menos de 20% do que cabe) */
function cabemDe(c) {   /* (D4, 16/12: a conta já vem do jeito que cabe mais — em pé ou deitada) */
  if (!c || c.caixas == null) return null;
  return c.caixas;
}
/* 01/01/2027 (GPT GW08) — A PARTE DA POSIÇÃO QUE UM ITEM OCUPA (`c`: capacidadeDoItem) → { fracao, motivo }: as caixas (tem ÷ cabem) MAIS as peças
   soltas que estão junto delas (tem ÷ cabem da peça). Antes só as caixas contavam: 1 caixa de 8 com 8 soltas dava 12,5% onde são 25%, e a posição
   aparecia como mal usada. Sem a conta de uma das partes → fracao null e o porquê (`soltas_sem_medida`: falta a medida da peça). É a MESMA conta
   no retrato, no 🧱 % cheia, no juntar e na troca */
function fracaoDoItem(c) {
  const nao = (motivo) => ({ fracao: null, motivo });
  if (!c) return nao('sem_medida');
  if (c.caixas == null) return nao(c.motivo || 'sem_medida');
  if (c.tem == null) return nao('sem_quantas');
  if (c.impossivel) return nao(c.equipe ? 'contagem_ou_posicao' : 'medida_da_embalagem');
  const cabem = cabemDe(c), s = c.soltas || null;
  if (!(cabem > 0)) return nao('nao_cabe');
  if (s && s.cabem == null) return nao('soltas_sem_medida');
  if (s && !(s.cabem > 0)) return nao('nao_cabe');
  return { fracao: c.tem / cabem + (s ? s.tem / s.cabem : 0), motivo: null };
}
/* 16/12 — QUANTO A POSIÇÃO ESTÁ CHEIA PELA CONTA (o dono, com o print do A-02-06-02 — 8 lixas, cada uma com "cabem 4250": "essa
   informação boiando la qdo tem mais várias outras caixas na posicao, nao vale de nada"): os itens de UMA posição (de todas as
   empresas dela), cada um com a `capacidade` (capacidadeDoItem) → { ocupacao, motivo, linhas }. A ocupação é a soma, item a item, de
   quanto ele ocupa do que caberia dele sozinho (tem ÷ cabem) — só quando TODOS têm a conta; um sem → ocupacao null e o `motivo` do
   primeiro que faltou (metade da posição contada não diz quanto sobra). Sem item: ocupacao null, motivo 'vazia'. `linhas`: cada
   item com tem e cabem (o retrato usa pro "não fecha") */
function ocupacaoDaPosicao(itens) {
  const its = (Array.isArray(itens) ? itens : []).filter(Boolean);
  let soma = 0, motivo = its.length ? null : 'vazia';
  const linhas = its.map((it) => {
    const c = it.capacidade || null, cabem = cabemDe(c), tem = c && c.tem != null ? c.tem : null;
    const l = Object.assign({ sku: it.sku, nome: it.nome || null, empresa: it.empresa || null, empresa_nome: it.empresa_nome || null, tem, cabem, fonte: c ? c.fonte || null : null },
      c && c.soltas ? { soltas: c.soltas.tem } : {}, c && c.impossivel ? { impossivel: true } : {}, c && c.equipe ? { equipe: true } : {});   /* (GW08: as peças soltas junto das caixas — a tela diz) */
    if (motivo) return l;
    const f = fracaoDoItem(c);
    if (f.motivo) motivo = f.motivo; else soma += f.fracao;
    return l;
  });
  return { ocupacao: motivo ? null : Math.round(soma * 1000) / 1000, motivo, linhas };
}
function retratoDoEspaco(itens, op) {
  const o = op || {}, limiar = o.limiar > 0 && o.limiar < 1 ? o.limiar : LIMIAR_MAL_USADA, vizOk = o.vizinha_ok !== false;
  const porPos = new Map();
  for (const it of Array.isArray(itens) ? itens : []) {
    if (!it || !it.endereco) continue;
    if (!porPos.has(it.endereco)) porPos.set(it.endereco, []);
    porPos.get(it.endereco).push(it);
  }
  const semConta = {}, mal = [], naoFecham = [], porRua = {};
  let comConta = 0, soma = 0;
  for (const [endereco, its] of porPos) {
    const { ocupacao, motivo, linhas } = ocupacaoDaPosicao(its);
    linhas.forEach((l, i) => { if (l.cabem != null && l.tem != null && l.tem > l.cabem) naoFecham.push(Object.assign({ endereco, contado_em: its[i].contado_em || null }, l)); });
    if (motivo) { semConta[motivo] = (semConta[motivo] || 0) + 1; continue; }
    comConta++;
    const ate1 = Math.min(1, ocupacao), rua = /^([A-Z]{1,2})-\d{2}-\d{2}-\d{2}$/.exec(String(endereco).toUpperCase());
    soma += ate1;
    if (rua) { const q = porRua[rua[1]] || (porRua[rua[1]] = [0, 0]); q[0] += ate1; q[1]++; }
    if (vizOk && ocupacao < limiar) {
      const em = its.map((it) => it.contado_em).filter(Boolean).sort().pop() || null;
      mal.push({ endereco, ocupacao, contado_em: em, itens: linhas });
    }
  }
  mal.sort((a, b) => a.ocupacao - b.ocupacao || (a.endereco < b.endereco ? -1 : 1));
  const doFrete = (l) => (l.impossivel && !l.equipe ? 1 : 0);   /* (a que a equipe já mediu e não fecha é a contagem ou a posição: dá pra conferir, vem antes) */
  naoFecham.sort((a, b) => doFrete(a) - doFrete(b) || (b.tem - b.cabem) - (a.tem - a.cabem) || (a.endereco < b.endereco ? -1 : 1));
  const tres = (v) => Math.round(v * 1000) / 1000;
  const ocupRua = {};
  for (const k of Object.keys(porRua).sort()) ocupRua[k] = tres(porRua[k][0] / porRua[k][1]);
  return { limiar, vizinha_ok: vizOk, posicoes: porPos.size, com_conta: comConta, sem_conta: semConta, mal_usadas: mal, nao_fecham: naoFecham,
    ocupacao: vizOk && comConta ? tres(soma / comConta) : null, ocupacao_rua: vizOk ? ocupRua : null };
}

module.exports = { MONTAGEM, PBR_LARGURA, FOLGA_BANDEJA, MEDIDA_IGUAL_CM, LIMIAR_MAL_USADA, camada, montar, noNivel, lugarDoNivel, capacidade, passaDoLugar, capacidadeDoItem, cabemDe, fracaoDoItem, ocupacaoDaPosicao, retratoDoEspaco };
