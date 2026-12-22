'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-casa.js — O TAMANHO DA CASA DE CADA PRODUTO: O ALVO, O MÍNIMO E O MÁXIMO (16/12/2026 — passo 6f1 do norte do
   estoque, docs/NORTE-ESTOQUE-INTELIGENTE.md)

   A CASA é a posição 🟢/🟡 de onde a separação tira o produto A ou B (o C não tem casa fixa); a RESERVA (o pulmão) são as caixas
   fechadas em cima ou no fundo. O dono, 15/12: "não mexer a empilhadeira à toa … o estoquista andar o mínimo". Esta peça é a
   CONTA do tamanho da casa, em PEÇAS (nunca em visitas — casa medida em visitas sai pequena e faz nascer a reposição urgente):
     · o ALVO (a meta da entrada e da reposição): o volume da área de picking × √fluxo do produto ÷ a soma das √fluxo dos produtos
       com casa (Bartholdi & Hackman — o norte, seção 8: dar a todo produto "N dias" iguais faz 1,45× a 2,44× mais reposições).
       O produto com 4× o fluxo de outro ganha 2× o espaço — e MENOS dias de cobertura. Em caixas inteiras (a caixa master do
       produto; sem caixa, em peças), pelo menos uma caixa, e pelo menos o mínimo + uma caixa (encher até um alvo abaixo do
       mínimo deixaria a casa pedindo reposição assim que enchesse);
     · a CAPACIDADE (o que cabe de verdade — lib/galpao-palete, 6b): a TRAVA. O alvo nunca passa dela (em caixas inteiras);
     · o MÍNIMO (o ponto de reposição): 2 dias de peças, nunca menos que o maior pedido comum (as peças de uma visita no
       percentil 95 — lib/galpao-giro) (D5). E nunca acima da capacidade menos UMA caixa: abaixo do mínimo sempre cabe uma caixa
       inteira, e a reposição nunca fica impossível com peça solta na casa. Passou disso: o mínimo fica no teto e é DITO
       (`minimo_cortado`, nunca cortado em silêncio). A casa em que nem "o maior pedido comum + 1 caixa" cabe é PEQUENA DEMAIS
       (`pequena_demais`, dito — o caso do Codex: casa de 1 caixa de 100 peças com 10 soltas).
   Sem o número, sem a conta: sem a medida da posição não há máximo ("—"); sem o volume da peça (ou sem o volume da área) não há
   alvo; sem o giro não há mínimo — null, nunca zero, e o porquê vai em `avisos`.

   O VOLUME DA ÁREA DE PICKING é o que as casas somam (D5): quem escolhe as casas (6f2) passa a soma. Até lá, `partes` dá a fatia
   de cada produto (a parte da √fluxo), que não depende dela.
     partes(produtos) → { partes: { SKU: fatia }, soma_raiz, sem_fluxo: [SKU] }   (pura; `produtos`: o do giro —
       { SKU: { classe, fluxo_cm3_dia } }; só A e B; o sem fluxo fica de fora e é listado)
     tamanho({ volumeArea, parte, volume_peca_cm3, pecas_dia, pecas_visita_p95, por_caixa, capacidade_pecas }) →
       { caixa, alvo, alvo_caixas, minimo, maximo, cobre_dias, pequena_demais, minimo_cortado, avisos }   (pura)

   A CASA SUGERIDA (6f2a, 16/12) — `sugerir`: qual posição vira a casa de cada produto A e B. A ordem de escolha é o COI (o norte,
   6d: o volume que o produto ocupa na casa ÷ as visitas por dia — com o espaço pela raiz quadrada, √fluxo ÷ visitas; quanto MENOR,
   mais perto): muito visitado e pequeno escolhe primeiro. O sem COI (sem o volume da peça) escolhe depois, pelas visitas. Pra cada um:
     · só posição 🟢 ouro ou 🟡 mão (lib/galpao-esforco) — nunca o alto, nunca a área de defeito;
     · a casa de um produto não é casa de outro, e a posição com OUTRO produto contado não é sugerida (D17: tirar o que está lá é
       a troca de lugar, 8b2, que tem dia e limite — D8); quem JÁ ESTÁ numa posição boa fica nela (não mexe em nada) — e fica
       ANTES de os outros escolherem, pra que o peso da rua dele já conte;
     · a melhor zona primeiro; na zona, perto da casa do par de maior afinidade já escolhido (6d3: a mesma rua, o andar mais perto);
       sem par, a mais perto da entrada;
     · sem congestionar (D14): uma rua não leva mais que ~40% das visitas da classe A. Passando, a próxima casa boa vai pra outra
       rua; sem rua abaixo do limite, vai pra menos carregada e fica marcada (`congestiona`). O 1º produto de uma rua sempre entra (o que sozinho passa dos
       40% não tem como se dividir); quem ficou onde já estava não é barrado, mas vai marcado `congestiona` quando a rua dele passa
       do limite junto com outros produtos A;
     · a posição que se SABE pequena demais pro produto (o `cabe` de quem chama dá false) é pulada; o que não se sabe, vale.
     sugerir({ produtos, posicoes, ocupacao, cabe?, limiteRua?, fixas? }) → { casas: { SKU: { codigo, zona, rua, andar, ja_esta,
       fixa?, congestiona?, perto_de? } }, sem_casa: { SKU: motivo }, uso_rua: { rua: fração das visitas A } }   (pura; `produtos`: o do giro;
       `posicoes`: lib/galpao-esforco › mapa().posicoes; `ocupacao`: { codigo: [SKU contado ali] }, na mesma grafia dos SKU do giro)

   A CASA FIXADA (6f2c2, 17/12) — o admin fixa ou troca a casa de um produto (lib/galpao-casas-fixas, por empresa). `sugerir` recebe
   `fixas` ({ SKU: { codigo, zona, rua, andar } }) e põe cada uma ANTES de tudo, onde o admin pôs — qualquer zona, com o que estiver lá
   (a decisão é dele; a tela diz) —, marcada `fixa`; a posição fica tomada. `juntar` lê as fixadas de cada empresa (`corpo.fixas`): a que
   aponta pra posição fora da planta, pra área de defeito ou pra uma já fixada de outro produto (fica a mais antiga) NÃO vale — vai dita
   (`fixa_nao_vale`) e o produto volta pra sugestão. A casa fixada leva `fixa_por`, `fixa_em` e `outros` (o que mais está contado nela).

   AS CASAS DO GALPÃO (6f2b, 16/12) — `juntar`: o que cada empresa do galpão manda (a rota /localizacao-casas de cada uma: o giro dela,
   só A e B; o que está contado em cada posição; as caixas master dos produtos; se o inventário DELA terminou) numa escolha SÓ — o
   galpão é um só, e as duas disputam as mesmas posições boas (a chave de cada produto leva a empresa: o mesmo SKU nas duas são dois
   produtos). Enquanto o inventário de alguma não terminou (D18 — o dono: "Esperar o fim do inventário"), a casa só vai pra posição
   onde o produto já está: a sem nada contado pode só não ter sido contada. Com a casa escolhida, o tamanho dela (`tamanho`): a
   capacidade é a da caixa master do produto naquela posição (`capacidade` de quem chama), e o volume da área de picking (D5) é o que
   as casas somam — só quando TODAS têm a conta (com uma sem, a área não se sabe e o alvo fica sem número, dito).
     juntar([{ id, nome, corpo }], { posicoes, capacidade(empresa, sku, codigo, caixa) → caixas | null }) → { inventario_terminado,
       empresas: [{ id, nome, giro, giro_erro?, config_erro?, fixas_erro? }], casas: [{ empresa, sku, nome, img, classe, visitas_dia, codigo,
       zona, rua, andar, ja_esta, fixa?, fixa_por?, fixa_em?, outros?, fixa_nao_vale?, congestiona?, perto_de?, …tamanho }],
       sem_casa: [{ empresa, sku, nome, img, classe, visitas_dia, motivo, fixa_nao_vale? }],
       uso_rua, area_cm3 }   (pura; 17/12: o `nome` e a `img` vêm do `corpo.nomes` de cada empresa — só pra tela; sem eles, null)
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const DIAS_MINIMO = 2;              /* (D5: o mínimo = 2 dias de peças) */
const LIMITE_RUA = 0.4;             /* (D14: quanto das visitas da classe A uma rua pode ter) */
const ZONAS_CASA = ['ouro', 'mao']; /* (a casa é embaixo: 🟢 ou 🟡 — o alto é da reserva) */
const COM_CASA = ['A', 'B'];        /* (o C não tem casa fixa: vai inteiro pra onde cabe melhor — 6g) */

const positivo = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0;
const naoNegativo = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;

function partes(produtos) {
  const pr = produtos && typeof produtos === 'object' ? produtos : {};
  const raiz = {}, sem_fluxo = [];
  let soma = 0;
  for (const sku of Object.keys(pr).sort()) {
    const p = pr[sku];
    if (!p || COM_CASA.indexOf(p.classe) < 0) continue;
    if (!positivo(p.fluxo_cm3_dia)) { sem_fluxo.push(sku); continue; }
    raiz[sku] = Math.sqrt(p.fluxo_cm3_dia);
    soma += raiz[sku];
  }
  const out = {};
  for (const sku of Object.keys(raiz)) out[sku] = raiz[sku] / soma;
  return { partes: out, soma_raiz: soma, sem_fluxo };
}

function tamanho(o) {
  const x = o || {}, avisos = [];
  const caixa = Number.isInteger(x.por_caixa) && x.por_caixa >= 1 ? x.por_caixa : 1;   /* (sem caixa master: a peça) */
  const cap = naoNegativo(x.capacidade_pecas) ? Math.floor(x.capacidade_pecas) : null;
  if (cap === null) avisos.push('sem a medida da posição: sem máximo (—)');

  /* o MÍNIMO: 2 dias de peças, nunca menos que o maior pedido comum; nunca acima da capacidade menos uma caixa */
  const p95 = naoNegativo(x.pecas_visita_p95) ? Math.ceil(x.pecas_visita_p95) : null;
  let minimo = naoNegativo(x.pecas_dia) ? Math.max(Math.ceil(x.pecas_dia * DIAS_MINIMO), p95 || 0) : null;
  if (minimo === null) avisos.push('sem o giro do produto: sem mínimo');
  let minimo_cortado = null, pequena_demais = false;
  if (cap !== null) {
    if ((p95 || 0) + caixa > cap) {   /* (sem o giro, basta a caixa não caber) */
      pequena_demais = true;
      avisos.push('casa pequena demais: ' + (p95 ? 'o maior pedido comum (' + p95 + ') + ' : '') + '1 caixa (' + caixa + ') não cabe' + (p95 ? 'm' : '') + ' em ' + cap + ' peças');
    }
    const teto = Math.max(cap - caixa, 0);
    if (minimo !== null && minimo > teto) {
      minimo_cortado = minimo;
      avisos.push('o mínimo de ' + minimo + ' peças passa da casa menos uma caixa: fica em ' + teto);
      minimo = teto;
    }
  }

  /* o ALVO: a fatia da área pela raiz quadrada, em caixas inteiras; pelo menos o mínimo + 1 caixa; a capacidade é a trava */
  let alvo = null;
  if (!positivo(x.volumeArea)) avisos.push('sem o volume da área de picking: sem alvo');
  else if (!positivo(x.volume_peca_cm3)) avisos.push('sem o volume da peça: sem alvo');
  else if (!positivo(x.parte)) avisos.push('sem o fluxo do produto: sem alvo');
  else {
    alvo = Math.max(Math.round((x.volumeArea * x.parte) / x.volume_peca_cm3 / caixa), 1) * caixa;
    if (minimo !== null && alvo < minimo + caixa) alvo = (Math.ceil(minimo / caixa) + 1) * caixa;
    if (cap !== null) alvo = Math.min(alvo, Math.floor(cap / caixa) * caixa);
  }
  return {
    caixa, alvo, alvo_caixas: alvo === null ? null : alvo / caixa, minimo, maximo: cap,
    cobre_dias: alvo !== null && positivo(x.pecas_dia) ? Math.round((alvo / x.pecas_dia) * 10) / 10 : null,
    pequena_demais, minimo_cortado, avisos,
  };
}

function sugerir(o) {
  const x = o || {}, E = require('./galpao-esforco');
  const pr = x.produtos && typeof x.produtos === 'object' ? x.produtos : {};
  const posicoes = x.posicoes && typeof x.posicoes === 'object' ? x.posicoes : {};
  const ocup = x.ocupacao && typeof x.ocupacao === 'object' ? x.ocupacao : {};
  const limite = typeof x.limiteRua === 'number' && x.limiteRua > 0 ? x.limiteRua : LIMITE_RUA;
  const cabe = typeof x.cabe === 'function' ? x.cabe : () => null;
  const fixas = x.fixas && typeof x.fixas === 'object' ? x.fixas : {};
  /* os produtos com casa, na ordem do COI (√fluxo ÷ visitas: o menor primeiro); sem COI, depois, pelas visitas */
  const coi = (p) => (positivo(p.fluxo_cm3_dia) && positivo(p.visitas_dia) ? Math.sqrt(p.fluxo_cm3_dia) / p.visitas_dia : null);
  const lista = Object.keys(pr).filter((s) => pr[s] && COM_CASA.indexOf(pr[s].classe) >= 0).map((s) => ({ sku: s, p: pr[s], coi: coi(pr[s]) }));
  lista.sort((a, b) => (a.coi === null) - (b.coi === null) || (a.coi !== null && a.coi - b.coi) || (b.p.visitas_dia || 0) - (a.p.visitas_dia || 0) || (a.sku < b.sku ? -1 : 1));
  const boas = Object.keys(posicoes).map((c) => Object.assign({ codigo: c }, posicoes[c])).filter((q) => !q.defeito && !q.avulso && ZONAS_CASA.indexOf(q.zona) >= 0);   /* (22/12: o C-00, especial, não é casa de separação de ninguém — é reserva de volume) */
  const visA = (l) => (l.p.classe === 'A' && positivo(l.p.visitas_dia) ? l.p.visitas_dia : 0);
  const totalA = lista.reduce((s, l) => s + visA(l), 0);
  const escolhida = {}, sem_casa = {}, usoRua = {}, tomada = {};
  /* onde ele pode ficar: a posição boa livre de outra casa e de outro produto, onde ele não é sabido pequeno demais */
  const podeFicar = (l, q) => {
    if (tomada[q.codigo]) return false;
    const ali = Array.isArray(ocup[q.codigo]) ? ocup[q.codigo] : [];
    if (ali.some((s) => s !== l.sku)) return false;
    try { return cabe(l.sku, q.codigo) !== false; } catch (e) { return true; }
  };
  const registra = (l, q, extra) => {
    tomada[q.codigo] = l.sku;
    escolhida[l.sku] = Object.assign({ codigo: q.codigo, zona: q.zona, rua: q.rua, andar: q.andar }, extra);
    if (visA(l) > 0) usoRua[q.rua] = (usoRua[q.rua] || 0) + visA(l);
  };
  /* 0º (17/12, 6f2c2) — a casa FIXADA pelo admin: é a decisão dele, vale onde ele pôs (qualquer zona, com o que estiver lá — a tela
     diz), antes de tudo. Ela fica tomada: nenhum outro produto é sugerido nela */
  for (const l of lista) {
    const f = fixas[l.sku];
    if (f && typeof f.codigo === 'string' && f.codigo && !tomada[f.codigo]) registra(l, f, { ja_esta: (Array.isArray(ocup[f.codigo]) ? ocup[f.codigo] : []).indexOf(l.sku) >= 0, fixa: true });
  }
  /* 1º — quem JÁ ESTÁ numa posição boa fica nela (não mexe em nada), na de menos esforço das dele. Antes de qualquer escolha nova:
     o peso dessas ruas já conta quando os outros escolhem (o Codex, 16/12: senão o primeiro da fila escolhe a rua onde o outro já
     está e ela passa do limite sem ninguém dizer) */
  for (const l of lista) {
    if (escolhida[l.sku]) continue;   /* (a fixada já tem a dela) */
    const jaTem = boas.filter((q) => (ocup[q.codigo] || []).indexOf(l.sku) >= 0 && podeFicar(l, q));
    if (jaTem.length) registra(l, jaTem.slice().sort(E.comparar)[0], { ja_esta: true });
  }
  /* 2º — os outros, na ordem do COI */
  for (const l of lista) {
    if (escolhida[l.sku]) continue;
    const v = visA(l), cand = boas.filter((q) => podeFicar(l, q));
    if (!cand.length) { sem_casa[l.sku] = 'nenhuma posição 🟢/🟡 livre onde ele caiba'; continue; }
    let escolha = null, congestiona = false, perto = null;
    /* (o 1º da rua sempre entra: amontoar é juntar vários — o produto que sozinho passa dos 40% não tem como se dividir) */
    let pool = cand.filter((q) => !(v > 0 && totalA > 0 && (usoRua[q.rua] || 0) > 0 && ((usoRua[q.rua] || 0) + v) / totalA > limite));
    if (!pool.length) { pool = cand; congestiona = v > 0; }
    const melhorZona = pool.slice().sort(E.comparar)[0].zona;
    pool = pool.filter((q) => q.zona === melhorZona);
    /* (toda rua passaria do limite: a menos carregada, pra amontoar o mínimo) */
    if (congestiona) { const menor = Math.min(...pool.map((q) => usoRua[q.rua] || 0)); pool = pool.filter((q) => (usoRua[q.rua] || 0) === menor); }
    /* o par de maior afinidade que já tem casa: na mesma rua, o andar mais perto */
    const par = (Array.isArray(l.p.afins) ? l.p.afins : []).find((a) => a && escolhida[a.sku]);
    const daRua = par ? pool.filter((q) => q.rua === escolhida[par.sku].rua) : [];
    if (daRua.length) {
      const alvoAndar = escolhida[par.sku].andar;
      const dist = (q) => (Number.isFinite(q.andar) && Number.isFinite(alvoAndar) ? Math.abs(q.andar - alvoAndar) : Infinity);
      escolha = daRua.slice().sort((a, b) => dist(a) - dist(b) || E.comparar(a, b))[0];
      perto = par.sku;
    } else escolha = pool.slice().sort(E.comparar)[0];
    registra(l, escolha, Object.assign({ ja_esta: false }, congestiona ? { congestiona: true } : {}, perto ? { perto_de: perto } : {}));
  }
  /* 3º — quem ficou onde já estava numa rua que passou do limite junto com outros produtos A: fica (não mexe), mas vai dito */
  const nA = {};
  for (const l of lista) if (escolhida[l.sku] && visA(l) > 0) nA[escolhida[l.sku].rua] = (nA[escolhida[l.sku].rua] || 0) + 1;
  for (const l of lista) {
    const c = escolhida[l.sku];
    if (c && (c.ja_esta || c.fixa) && visA(l) > 0 && nA[c.rua] > 1 && usoRua[c.rua] / totalA > limite) c.congestiona = true;
  }
  const casas = {};
  for (const l of lista) if (escolhida[l.sku]) casas[l.sku] = escolhida[l.sku];   /* (na ordem do COI) */
  const uso_rua = {};
  for (const r of Object.keys(usoRua).sort()) uso_rua[r] = totalA > 0 ? Math.round((usoRua[r] / totalA) * 1000) / 1000 : null;
  return { casas, sem_casa, uso_rua };
}

function juntar(partesDoGalpao, o) {
  const x = o || {}, ps = Array.isArray(partesDoGalpao) ? partesDoGalpao.filter((p) => p && p.id && p.corpo) : [];
  const chave = (id, sku) => id + '|' + sku;
  const produtos = {}, ocupacao = {}, de = {}, pedidas = [];
  let terminado = ps.length > 0;
  for (const p of ps) {
    const c = p.corpo;
    if (c.inventario_terminado !== true) terminado = false;
    const prs = c.produtos && typeof c.produtos === 'object' ? c.produtos : {}, cxs = c.caixas && typeof c.caixas === 'object' ? c.caixas : {};
    const nms = c.nomes && typeof c.nomes === 'object' ? c.nomes : {};   /* (17/12, 6f2c1: o nome e a foto, só pra tela dizer qual é) */
    for (const s of Object.keys(prs)) {
      const pr = prs[s];
      if (!pr || typeof pr !== 'object') continue;
      const k = chave(p.id, s);
      /* (o par que sai junto é da mesma empresa: a chave dele leva ela também) */
      produtos[k] = Object.assign({}, pr, { afins: (Array.isArray(pr.afins) ? pr.afins : []).filter((a) => a && a.sku).map((a) => Object.assign({}, a, { sku: chave(p.id, a.sku) })) });
      de[k] = { empresa: p.id, sku: s, caixa: cxs[s] && Number.isInteger(cxs[s].por_caixa) && cxs[s].por_caixa >= 1 ? cxs[s] : null,
        nome: nms[s] && typeof nms[s].nome === 'string' && nms[s].nome ? nms[s].nome : null, img: nms[s] && typeof nms[s].img === 'string' && nms[s].img ? nms[s].img : null };
    }
    /* (17/12, 6f2c2) as casas fixadas pelo admin, dos produtos que têm casa (o que virou C fica guardado, sem valer) */
    const fx = c.fixas && typeof c.fixas === 'object' ? c.fixas : {};
    for (const s of Object.keys(fx)) {
      const pk = produtos[chave(p.id, s)];
      if (pk && COM_CASA.indexOf(pk.classe) >= 0 && fx[s] && typeof fx[s].codigo === 'string' && fx[s].codigo) pedidas.push({ k: chave(p.id, s), codigo: fx[s].codigo, por: fx[s].por || null, em: fx[s].em || null });
    }
    const oc = c.ocupacao && typeof c.ocupacao === 'object' ? c.ocupacao : {};
    for (const e of Object.keys(oc)) for (const s of Array.isArray(oc[e]) ? oc[e] : []) (ocupacao[e] || (ocupacao[e] = [])).push(chave(p.id, s));
  }
  /* D18: com o inventário andando, só as posições com algo contado (a escolha deixa de fora as de outro produto) */
  const todas = x.posicoes && typeof x.posicoes === 'object' ? x.posicoes : {}, posicoes = {};
  /* (17/12, 6f2c2) a fixada vale se a posição está na planta e não é área de defeito; duas na mesma posição (uma de cada empresa — a
     rota recusa, mas pode ter corrido junto): fica a mais antiga. A que não vale é dita, e o produto volta pra sugestão */
  const fixas = {}, fixaNaoVale = {}, fixadaEm = {};
  pedidas.sort((a, b) => (String(a.em || '') < String(b.em || '') ? -1 : String(a.em || '') > String(b.em || '') ? 1 : a.k < b.k ? -1 : 1));
  for (const f of pedidas) {
    const q = todas[f.codigo];
    if (!q) fixaNaoVale[f.k] = 'a casa fixada ' + f.codigo + ' não está mais na planta: vale a sugestão';
    else if (q.defeito) fixaNaoVale[f.k] = 'a casa fixada ' + f.codigo + ' é área de defeito: vale a sugestão';
    else if (q.avulso) fixaNaoVale[f.k] = 'a casa fixada ' + f.codigo + ' é a posição especial de volume (não é casa de separação): vale a sugestão';   /* (22/12) */
    else if (fixadaEm[f.codigo]) fixaNaoVale[f.k] = 'a casa fixada ' + f.codigo + ' já é a casa fixada do ' + de[fixadaEm[f.codigo]].sku + ': vale a sugestão';
    else { fixadaEm[f.codigo] = f.k; fixas[f.k] = Object.assign({ codigo: f.codigo, zona: q.zona, rua: q.rua, andar: q.andar }, { por: f.por, em: f.em }); }
  }
  for (const c of Object.keys(todas)) if (terminado || (ocupacao[c] && ocupacao[c].length)) posicoes[c] = todas[c];
  /* quantas peças cabem do produto na posição, pela caixa master dele (sem a caixa ou sem a medida: null) */
  const capacidade = typeof x.capacidade === 'function' ? x.capacidade : () => null, guardada = {};
  const capPecas = (k, codigo) => {
    const g = k + '@' + codigo;
    if (g in guardada) return guardada[g];
    const q = de[k];
    let cx = null;
    if (q && q.caixa) { try { cx = capacidade(q.empresa, q.sku, codigo, q.caixa); } catch (e) { cx = null; } }
    return (guardada[g] = Number.isInteger(cx) && cx >= 0 ? cx * q.caixa.por_caixa : null);
  };
  const cabe = (k, codigo) => {
    const cap = capPecas(k, codigo);
    return cap === null ? null : !tamanho({ pecas_visita_p95: produtos[k].pecas_visita_p95, por_caixa: de[k].caixa.por_caixa, capacidade_pecas: cap }).pequena_demais;
  };
  const r = sugerir({ produtos, posicoes, ocupacao, cabe, fixas });
  /* o volume da área de picking (D5): o que as casas somam — só com todas sabidas */
  const ks = Object.keys(r.casas);
  const vols = ks.map((k) => { const cap = capPecas(k, r.casas[k].codigo); return cap !== null && positivo(produtos[k].volume_peca_cm3) ? cap * produtos[k].volume_peca_cm3 : null; });
  const area = vols.length && vols.every((v) => v !== null) ? vols.reduce((a, b) => a + b, 0) : null;
  const comCasa = {};
  for (const k of ks) comCasa[k] = produtos[k];
  const fatias = partes(comCasa).partes;
  const casas = ks.map((k) => {
    const pr = produtos[k], c = r.casas[k];
    const t = tamanho({ volumeArea: area, parte: fatias[k], volume_peca_cm3: pr.volume_peca_cm3, pecas_dia: pr.pecas_dia, pecas_visita_p95: pr.pecas_visita_p95,
      por_caixa: de[k].caixa ? de[k].caixa.por_caixa : null, capacidade_pecas: capPecas(k, c.codigo) });
    const fora = { codigo: c.codigo, zona: c.zona, rua: c.rua, andar: c.andar, ja_esta: c.ja_esta };
    if (c.congestiona) fora.congestiona = true;
    if (c.perto_de) fora.perto_de = de[c.perto_de].sku;
    if (c.fixa) {
      Object.assign(fora, { fixa: true, fixa_por: fixas[k].por, fixa_em: fixas[k].em });
      /* (a fixada pode estar onde tem outro produto contado — a decisão é do admin; a tela diz qual) */
      const outros = (ocupacao[c.codigo] || []).filter((o) => o !== k).map((o) => o.slice(o.indexOf('|') + 1));
      if (outros.length) fora.outros = outros.slice(0, 5);
    }
    if (fixaNaoVale[k]) fora.fixa_nao_vale = fixaNaoVale[k];
    return Object.assign({ empresa: de[k].empresa, sku: de[k].sku, nome: de[k].nome, img: de[k].img, classe: pr.classe, visitas_dia: pr.visitas_dia }, temporadaDe(pr), fora, t);
  });
  const sem_casa = Object.keys(r.sem_casa).map((k) => Object.assign({ empresa: de[k].empresa, sku: de[k].sku, nome: de[k].nome, img: de[k].img, classe: produtos[k].classe, visitas_dia: produtos[k].visitas_dia, motivo: r.sem_casa[k] },
    temporadaDe(produtos[k]), fixaNaoVale[k] ? { fixa_nao_vale: fixaNaoVale[k] } : {}));
  const empresas = ps.map((p) => Object.assign({ id: p.id, nome: p.nome || p.id, giro: p.corpo.giro || null }, p.corpo.giro_erro ? { giro_erro: p.corpo.giro_erro } : {}, p.corpo.config_erro ? { config_erro: p.corpo.config_erro } : {},
    p.corpo.fixas_erro ? { fixas_erro: p.corpo.fixas_erro } : {}));
  return { inventario_terminado: terminado, empresas, casas, sem_casa, uso_rua: r.uso_rua, area_cm3: area === null ? null : Math.round(area) };
}

/* (18/12, 6d4b) a classe que veio da 📅 temporada (lib/galpao-temporada), pra a 🏠 Casas dizer o porquê: { temporada: { classe, classe_hoje } } */
function temporadaDe(pr) {
  const t = pr && pr.temporada;
  if (!t || typeof t !== 'object' || (t.classe !== 'A' && t.classe !== 'B')) return {};
  return { temporada: { classe: t.classe, classe_hoje: t.classe_hoje === 'A' || t.classe_hoje === 'B' || t.classe_hoje === 'C' ? t.classe_hoje : null } };
}

module.exports = { DIAS_MINIMO, COM_CASA, LIMITE_RUA, ZONAS_CASA, partes, tamanho, sugerir, juntar };
