'use strict';
/* ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
   lib/galpao-planta.js — A PLANTA DO GALPÃO: cada rua, cada prédio, quantos níveis e quantos apartamentos (01/12/2026)

   O dono, depois de medir o galpão inteiro com a equipe (30/11): "agora que você sabe o formato do galpão, tem como ali
   na impressão eu já escolher os locais predefinidos? … selecionar o A-02 e o A-03 e bater pra imprimir que já vem todas
   as posições desses 2 prédios". Esta peça é a planta que ele aprovou (o desenho "Planta de endereçamento do galpão"),
   em dados: a tela de 🏷️ Endereços mostra o mapa e gera as etiquetas de todas as posições dos prédios escolhidos — ou de
   um endereço só, se ele existir na planta.

   As regras (as mesmas de lib/galpao-enderecos): rua = corredor; prédio ímpar à ESQUERDA de quem anda no sentido da seta
   da rua e par à DIREITA, o 01/02 no começo da seta; nível 01 = o mais baixo; apartamento 01 = o da esquerda olhando de
   frente. Porta-palete: 2 paletes por nível, menos o B-01 e o D-01 (estreitos, 1 palete — o dono, 30/11), o J-02 e o J-08 (o dono, 02/12). Estante: cada
   estante é um prédio, cada bandeja um nível e cada bandeja um lugar só (apartamento 01).
   Rua E: a seta DESCE (o dono, 01/12: "fica descendente tudo, igual o A, desce pro B, pro C") — E-01 (em cima) e E-03 na
   fileira da linha do banheiro, à esquerda de quem desce; E-02 o porta-palete do outro lado. A F continua subindo: descendo,
   o único prédio dela ficaria à direita e viraria F-02, sem F-01.
   A planta é UMA, a do galpão (o cadastro de endereços também é um só, não por empresa).

   Mudou o galpão? Muda AQUI (a tela e a impressão leem daqui) e no desenho da planta.
   02/12 — o B-04 ficou com 6 níveis (o dono, no galpão: "mudamos o estoque aqui. B-04 tem q tirar o nível 7"); o lado ímpar
   da B ganhou um porta-palete de 5 níveis ("adicionar + 1 porta paletes na rua B, no lado ímpar … de 5 níveis, apartamentos
   01 e 02") e ficou como o dono conferiu, coluna por coluna: "Coluna 1 5 níveis … Coluna 5 5 níveis, Coluna 6 3 níveis,
   Coluna 7 4 niveis, Coluna 8 3 niveis, Coluna 9 3 níveis, Coluna 10 3 niveis … a coluna 1 é de 1 apartamento só. todas
   demais tem 2 apartamentos" (B-01 a B-19); e o J-02 tem 1 palete só ("na posição J-02 de 3 níveis, só tem 1 apartamento,
   não é de 01 e 02, mas sim só 01"); depois: "Rua L-03 e L-05 seria 4 nível. J-08 é de 1 apartamento só. Não com 2"; e
   "A-14- são 2 níveis, A-16 são 2 níveis, A-18 são 2 niveis, A-20 são 3 niveis"; e "depois do J-11, preciso q adicione: 1
   porta palete com 2 níveis, 3 apartamentos, e depois encostando na parede tem 1 palete no chão no fundo" (J-13 e J-15); e
   "tem 1 palete no chão antes do q era o J-10 … o palete no chão é ANTES do J-08": o palete no chão vira o J-08 e o lado par
   anda uma casa (o J-08 de 1 palete vira J-10, … o J-16 vira J-18).
   02/12 — o D-22 (o dono: "tem 1 estante fina atrás do D-20. 1 posição só. adiciona então pfavor, vai ser a D-22, 1 posição
   (apartament), 6 níveis"): uma ESTANTE na rua D, que é de porta-palete — o prédio diz a estrutura dele ({ t: 'estante' }),
   então as etiquetas dele são as de bandeja (4×2,5) e o card do WMS desenha a estante.
   02/12 — A PLANTA MUDADA PELO PAINEL (o dono: "depois tinha q ver uma forma de eu conseguir editar isso já lá dentro do
   painel não? menos trabalho pra vc, mais autonomia aqui pra mim"): o admin muda níveis e paletes de um prédio, e acrescenta
   (ou tira o que acrescentou) prédio no fim de um lado da rua, pela tela de 🏷️ Endereços. O que ele muda fica em /data
   (lib/galpao-planta-ajustes.js) e vale por cima da PLANTA daqui; mudar() é a porta de entrada.
   02/12 — MEDIDAS PRA ETIQUETA (o dono): a bandeja da estante tem 3 cm de altura e a coluna da estante (onde iria a placa de
   coluna) 3,4 cm de largura — o máximo da etiqueta que vai em cada uma (a da bandeja de hoje, 4×2,5, cabe; a placa 10×15 não).
   02/12 — A ÁREA DE DEFEITO (o dono: "hj no estoque, tanto na good qto na girassol tem umas áreas q ficam so os defeitos …
   como tipo mudar a chave e indicar onde e qdo serão produtos defeitos?" e "o da GOOD, o J-13 todo já pode deixar como
   DEFEITO"): o prédio marcado { d: true } é área de defeito de saída; o admin liga e desliga pelo painel (mudar(), acao
   'defeito' — fica nos ajustes, com quem e quando). O que é contado numa posição de área de defeito é produto com defeito:
   não entra na conta do estoque bom (o depósito GERAL) — ehDefeito(endereço) é quem diz.
   03/12 — O NÍVEL EM CHAPA (o dono: "se eu tenho um nível no chão com 2 apartamentos no porta paletes, mas no nível acima,
   é 1 prateleira chapa de madeira que ocupa todo espaço"; e depois: "existe a possibilidade de eu só definir aqui no
   sistema … de marcar um porta paletes, escolhendo se algum nível dele é uma chapa de madeira sendo tudo 01? sem
   prejudicar o estoque? … e tem como eu tb fazer o inverso"): o admin marca, pelo painel, um nível do porta-palete como
   CHAPA — o nível passa a ter um lugar só, o apartamento 01 (p.chapas = os níveis; aptosNoNivel(p, n) diz quantos lugares
   cada nível tem). Quem junta o que estava contado nos outros apartamentos do nível é a rota (lib/checkout/rotas-enderecos),
   nas empresas do galpão, ANTES de mudar a planta; aqui só a planta (mudar(), acao 'chapa').
   05/12 — A ÁREA DE DEFEITO EM POSIÇÕES (o dono: "editar e criar uma área ou posições em um prédio específicas, pra tornar
   espaço de defeito"): além do prédio inteiro, o admin marca posições uma a uma (mudar(), acao 'defeito' com o código da
   POSIÇÃO). O prédio mostra as dele em `defeitoPos` (as que existem na planta de hoje); ehDefeito(posição) diz sim pra
   posição marcada — também a que saiu da planta depois (o que ficou contado nela não troca de conta sozinho).
   ═════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
/* 22/12 — O PRÉDIO 00 (o dono: "a gente conseguiu colocar meio palete atrás do porta paletes da rua F, na verdade, seria uma posição
   antes do C-01. como tá tudo etiquetado etc, tem como a gente criar 1 espaço específico ali?" … "faz C-00 por favor. só vai ter 1
   nível só. lado esquerdo então, ok C-00-01-01, perfeito. aparecendo antes do C-01"): com o galpão inteiro etiquetado não dá pra
   empurrar a numeração (como foi no J-08, em 02/12). A rua pode ter UM prédio 00, ANTES do primeiro do lado dito — o 5º campo da
   linha da PLANTA: { zero: { lado: 'impar'|'par', n: níveis, a: apartamentos } }. O lado é o DITO (o 00 é par na conta, mas o C-00
   fica à esquerda, com os ímpares): quem precisa do lado lê `p.lado`, nunca a paridade do número. Ele é um prédio da planta como
   os outros (o admin muda níveis e paletes, marca defeito); os acrescentados pelo painel continuam indo pro FIM do lado. */
const G = require('./galpao-enderecos');
const A = require('./galpao-planta-ajustes');

/* [rua, estrutura, níveis de cada prédio ímpar (01, 03, 05…), níveis de cada prédio par (02, 04…)]
   um número = níveis com o padrão de apartamentos da estrutura; { n, a } = níveis e apartamentos fora do padrão;
   { …, t: 'estante' } = um prédio de outra estrutura que a da rua (02/12: o D-22, a estante fina no fim da rua D) */
const PLANTA = [
  ['A', 'palete', [5, 5, 5, 5, 5, 5, 5, 5, 3], [6, 6, 5, 5, 5, 5, 2, 2, 2, 3]],   /* 02/12: A-14, A-16 e A-18 com 2 níveis (eram 4), A-20 com 3 (era 6) */
  ['B', 'palete', [{ n: 5, a: 1 }, 5, 5, 5, 5, 3, 4, 3, 3, 3], [6, 6, 5, 5, 5, 3, 3, 3]],   /* 02/12: o lado ímpar conferido pelo dono (10 prédios); o B-04 perdeu o nível 7 */
  ['C', 'palete', [4, 4, 3, 3, 3, 3, 3, 3, 3], [4, 4, 4, 3, 3, 3, 3, 3, 3, 3], { zero: { lado: 'impar', n: 1, a: 1 } }],   /* 22/12: o C-00 — meio palete no chão, antes do C-01, à esquerda */
  ['D', 'palete', [{ n: 5, a: 1 }, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3], [4, 4, 4, 3, 3, 3, 3, 3, 3, 3, { n: 6, a: 1, t: 'estante' }]],   /* 02/12: o D-22 é uma estante fina atrás do D-20 */
  ['E', 'palete', [6, 6], [6]],
  ['F', 'palete', [5], []],
  ['G', 'estante', [4, 5, 5, 4], [4, 4, 4, 4]],
  ['H', 'estante', [4, 4, 4, 4], [4, 4, 4, 4]],
  ['J', 'palete', [3, 3, 3, 3, 3, 3, { n: 2, a: 3, d: true }, { n: 1, a: 1 }], [{ n: 3, a: 1 }, 3, 3, { n: 1, a: 1 }, { n: 3, a: 1 }, 3, 3, 3, 3]],   /* 02/12: o J-02 e o J-10 têm 1 palete só; o J-08 é o palete no chão (o resto do lado par andou uma casa); depois do J-11, o J-13 (2 níveis × 3 paletes) e o J-15 (o palete no chão, no fundo) */
  ['K', 'estante', [6, 6, 6], []],
  /* 02/12 — as ruas L, M e N (o dono: "L-08 e L-10 o estoquista marcou errado, na verdade tá em outra rua. elas tão
     encostadas exatamente na L-04 e L-06 … nasce então + 1 rua" … "aí vai ser rua L, M mudando de posição, e uma nova N
     embaixo" … "tem um chão antes. só uma bandeja no chão … ele então é o L-01. Daí vem depois as duas estantes L-03, e L-05
     ambas com 4 níveis. tudo 1 apartamento"): a L nova é o corredor de trás da L de antes (a bandeja no chão e as duas
     estantes que estavam marcadas como L-08 e L-10); a L de antes virou a M (L-01 a L-06 → M-01 a M-06, mesmos níveis) e a M
     de antes virou a N (M-01 a M-06 → N-01 a N-06) */
  ['L', 'estante', [1, 4, 4], []],
  ['M', 'estante', [5, 4, 4], [6, 6, 6]],
  ['N', 'estante', [6, 6, 6], [6, 5, 6]],
  /* 24/12 — O MEZANINO VIROU ESTOQUE (o dono: "pegamos um espacinho do mezanino e colocamos caixas … entre o J-08 e C-20, daí desce até o
     fim dele … É uma sala só, sem rua … sem prateleira ou estante, só encostamos as caixas na parede"). A "rua" MZ, um "prédio" por parede —
     ele aprovou: "MZ-01: parede do lado do J · MZ-02: parede do fundo · MZ-03: parede do lado do C … perfeito assim". Cada parede é
     AVULSA (como o C-00: não é porta-palete, o lugar é o que a equipe medir) e `sala`: no mezanino se SOBE — nunca é o lugar da peça
     solta nem casa de separação, e a sugestão só manda pra lá mais do produto que JÁ está lá (quem escolhe o resto é a equipe) */
  ['MZ', 'palete', [{ n: 1, a: 1 }, { n: 1, a: 1 }], [{ n: 1, a: 1 }], { sala: true }],
];
const APTOS_PADRAO = { palete: 2, estante: 1 };
const MAX_PREDIOS = 200;   /* trava de tamanho do pedido (o galpão inteiro tem ~150 prédios) */

const dois = (n) => String(n).padStart(2, '0');

/* a planta normalizada, montada uma vez (e de novo depois de cada mudança pelo painel): [{ rua, tipo, impar:[prédio…],
   par:[prédio…], posicoes }]
   prédio = { codigo:'A-01', rua, predio, lado, tipo, niveis, aptos, posicoes } — e, só quando é o caso, `mudado: true` (o
   painel mudou as medidas dele) ou `novo: true` (o painel acrescentou o prédio; não está no desenho da planta).
   Os ajustes que não dá pra ler deixam a planta do código, com o aviso em _erroAjustes (e o salvar recusado) */
let _ruas = null, _porCodigo = null, _erroAjustes = null, _base = null, _defPos = null;
function montar() {
  if (_ruas) return;
  const lido = A.ler(), aj = lido.ok ? lido.ajustes : A.vazio();
  _erroAjustes = lido.ok ? null : lido.erro;
  const ruas = [], porCodigo = {}, base = {}, defPos = new Set(Object.keys(aj.defeitoPos || {}));
  for (const [rua, tipo, impares, pares, extra] of PLANTA) {
    const r = { rua, tipo, impar: [], par: [], posicoes: 0 };
    if (extra && extra.sala === true) r.sala = true;
    const zero = extra && extra.zero && (extra.zero.lado === 'impar' || extra.zero.lado === 'par') ? extra.zero : null;   /* (22/12: o prédio 00 da rua) */
    for (const [lado, lista, primeiro] of [['impar', impares, 1], ['par', pares, 2]]) {
      const novos = (aj.novos[rua + ':' + lado] || []).map((m) => ({ n: m.niveis, a: m.aptos, novo: true }));
      /* o 00 entra ANTES do primeiro do lado dele, com o número 0 — os outros continuam contando do 01 (ou 02) de dois em dois */
      const antes = zero && zero.lado === lado ? [{ n: zero.n, a: zero.a, zero: true }] : [];
      antes.concat(lista, novos).forEach((x, j) => {
        const i = j - antes.length;
        const predio = x.zero ? 0 : primeiro + 2 * i, codigo = rua + '-' + dois(predio);
        const tp = (typeof x === 'object' && x.t) || tipo;   /* a estrutura do prédio (a da rua, salvo o { t } — o D-22); o acrescentado pelo painel é da estrutura da rua */
        let niveis = typeof x === 'number' ? x : x.n, aptos = typeof x === 'number' || x.a == null ? APTOS_PADRAO[tp] : x.a;
        const dBase = typeof x === 'object' && x.d === true;   /* a área de defeito de saída (02/12: o J-13) */
        if (!x.novo) base[codigo] = { niveis, aptos, defeito: dBase };
        const m = !x.novo && aj.predios[codigo];
        if (m) { niveis = m.niveis; aptos = m.aptos; }
        const p = { codigo, rua, predio, lado, tipo: tp, niveis, aptos, posicoes: niveis * aptos };
        /* 03/12 — os níveis em CHAPA (um lugar só): só no porta-palete de 2 paletes ou mais, e só os níveis que ele tem */
        const ch = tp === 'palete' && aptos >= 2 ? (aj.chapas[codigo] || []).filter((n) => n <= niveis) : [];
        if (ch.length) { p.chapas = ch; p.posicoes = niveis * aptos - ch.length * (aptos - 1); }
        if (m) p.mudado = true;
        if (x.novo) p.novo = true;
        /* (22/12, Codex #1463) o prédio 00 é AVULSO: uma madeira no chão, não um porta-palete — o palete PBR inteiro não é a medida dele.
           Quem faz conta de "cabem N" (lib/galpao-palete) não usa a régua do palete ali: sem número, até a medida da madeira ter modelo */
        if (x.zero) p.avulso = true;
        if (extra && extra.sala === true) { p.avulso = true; p.sala = true; }   /* (24/12: o mezanino — a parede acrescentada pelo painel também) */
        if (Object.prototype.hasOwnProperty.call(aj.defeito, codigo) ? aj.defeito[codigo] === true : dBase) p.defeito = true;
        /* 05/12 — as posições de área de defeito marcadas uma a uma (as que existem hoje; o prédio inteiro de defeito não tem) */
        const dp = p.defeito ? [] : posicoes(p).map((e) => e.codigo).filter((c) => defPos.has(c));
        if (dp.length) p.defeitoPos = dp;
        r[lado].push(p); r.posicoes += p.posicoes; porCodigo[p.codigo] = p;
      });
    }
    ruas.push(r);
  }
  _ruas = ruas; _porCodigo = porCodigo; _base = base; _defPos = defPos;
}
/* esquece a planta montada (a próxima leitura relê os ajustes do disco) */
function recarregar() { _ruas = null; _porCodigo = null; _base = null; _defPos = null; }

/* cópia pra quem só lê (a rota manda pra tela) — ninguém mexe na planta de fora */
function ruas() { montar(); return JSON.parse(JSON.stringify(_ruas)); }
function predio(codigo) {
  montar();
  const m = /^([A-Z]{1,2})-(\d{1,2})$/.exec(String(codigo == null ? '' : codigo).trim().toUpperCase());
  const p = m ? _porCodigo[m[1] + '-' + dois(Number(m[2]))] : null;
  return p ? Object.assign({}, p) : null;
}
function totais() {
  montar();
  const t = { palete: 0, estante: 0, predios: 0, porRua: {} };
  /* por PRÉDIO (02/12: a rua D, de porta-palete, tem uma estante — o D-22) */
  for (const r of _ruas) { for (const p of r.impar.concat(r.par)) t[p.tipo] += p.posicoes; t.predios += r.impar.length + r.par.length; t.porRua[r.rua] = r.posicoes; }
  return t;
}

/* 03/12 — quantos lugares o nível `n` do prédio tem: o nível em CHAPA tem um só (o apartamento 01) */
function aptosNoNivel(p, n) { return p && Array.isArray(p.chapas) && p.chapas.indexOf(n) >= 0 ? 1 : p.aptos; }

/* as posições de um prédio, de baixo pra cima e da esquerda pra direita, no formato do cadastro (o mesmo de gerarFaixa) */
function posicoes(p) {
  const l = [];
  for (let n = 1; n <= p.niveis; n++) {
    for (let a = 1; a <= aptosNoNivel(p, n); a++) {
      const e = { rua: p.rua, predio: p.predio, nivel: n, apto: a };
      l.push(Object.assign(e, { codigo: G.formatar(e), tipo: p.tipo, seta: G.seta(p.tipo, n) }));
    }
  }
  return l;
}

/* os prédios escolhidos no mapa (['A-02', 'A-03'…]) → todas as posições deles → { ok, enderecos } | { ok:false, erro } */
function enderecosDosPredios(lista) {
  montar();
  if (!Array.isArray(lista) || !lista.length) return { ok: false, erro: 'escolha pelo menos um prédio no mapa' };
  if (lista.length > MAX_PREDIOS) return { ok: false, erro: 'mais de ' + MAX_PREDIOS + ' prédios de uma vez — escolha por partes' };
  const vistos = new Set(), fora = [], achados = [];
  for (const x of lista) {
    const p = predio(x);
    if (!p) { fora.push(String(x == null ? '' : x).slice(0, 12)); continue; }
    if (vistos.has(p.codigo)) continue;
    vistos.add(p.codigo); achados.push(p);
  }
  if (fora.length) return { ok: false, erro: 'não está na planta do galpão: ' + fora.slice(0, 5).join(', ') + (fora.length > 5 ? ' (e mais ' + (fora.length - 5) + ')' : '') };
  achados.sort((a, b) => (a.rua < b.rua ? -1 : a.rua > b.rua ? 1 : 0) || a.predio - b.predio);
  const enderecos = [];
  for (const p of achados) {
    enderecos.push(...posicoes(p));
    if (enderecos.length > G.MAX_LOTE) return { ok: false, erro: 'mais de ' + G.MAX_LOTE + ' etiquetas de uma vez — escolha menos prédios e imprima por partes' };
  }
  return { ok: true, enderecos };
}

/* a posição `e` (lida por G.ler) é do prédio `p` mas não existe nele → { erro, certo? } (certo = o lugar do nível em chapa);
   existe → null */
function foraDaPlanta(p, e) {
  if (e.nivel <= p.niveis && e.apto <= aptosNoNivel(p, e.nivel)) return null;
  if (e.nivel <= p.niveis && e.apto <= p.aptos) {   /* (só pode ser o nível em chapa) */
    const certo = p.codigo + '-' + dois(e.nivel) + '-01';
    return { erro: e.codigo + ' não existe: o nível ' + dois(e.nivel) + ' do ' + p.codigo + ' é chapa — um lugar só, o ' + certo, certo };
  }
  return { erro: e.codigo + ' não existe: o prédio ' + p.codigo + ' tem ' + p.niveis + (p.niveis === 1 ? ' nível' : ' níveis') + ' e ' + p.aptos + (p.aptos === 1 ? ' apartamento' : ' apartamentos') + ' por nível' };
}
/* 03/12 — a posição existe na planta de hoje? → { existe: true } | { existe: false, erro, certo? } | null (não é uma posição,
   ou o prédio não está na planta: quem decide é o cadastro de endereços, como sempre). O lançamento numa posição que saiu
   da planta (o nível virou chapa, o prédio perdeu um nível) é recusado pela rota: a etiqueta velha pode continuar colada */
function posicaoNaPlanta(endereco) {
  const e = G.ler(endereco);
  if (!e) return null;
  const p = predio(e.rua + '-' + dois(e.predio));
  if (!p) return null;
  const fora = foraDaPlanta(p, e);
  return fora ? Object.assign({ existe: false }, fora) : { existe: true };
}

/* endereços avulsos (['A-02-03-02']) que EXISTEM na planta → { ok, enderecos } | { ok:false, erro } — o "um endereço só"
   da tela: imprimir uma posição que ainda não foi cadastrada, sem gerar o prédio inteiro */
function enderecosDosCodigos(lista) {
  montar();
  if (!Array.isArray(lista) || !lista.length) return { ok: false, erro: 'diga o endereço (ex.: A-03-02-01)' };
  if (lista.length > G.MAX_LOTE) return { ok: false, erro: 'mais de ' + G.MAX_LOTE + ' etiquetas de uma vez' };
  const vistos = new Set(), enderecos = [];
  for (const x of lista) {
    const e = G.ler(x);
    if (!e) return { ok: false, erro: 'endereço inválido (ex.: A-03-02-01)' };
    const p = _porCodigo[e.rua + '-' + dois(e.predio)];
    if (!p) return { ok: false, erro: 'o prédio ' + e.rua + '-' + dois(e.predio) + ' não está na planta do galpão' };
    const fora = foraDaPlanta(p, e);
    if (fora) return { ok: false, erro: fora.erro };
    if (vistos.has(e.codigo)) continue;
    vistos.add(e.codigo);
    enderecos.push(Object.assign({ rua: e.rua, predio: e.predio, nivel: e.nivel, apto: e.apto }, { codigo: e.codigo, tipo: p.tipo, seta: G.seta(p.tipo, e.nivel) }));
  }
  return { ok: true, enderecos };
}

/* ── 02/12 — MUDAR A PLANTA PELO PAINEL (só o admin: quem decide é a rota). Três jeitos, um por `o.acao`:
     · 'editar' { codigo, niveis, aptos } — as medidas de um prédio que existe (voltar às da planta medida apaga o ajuste);
     · 'novo'   { rua, lado, niveis, aptos } — um prédio no FIM do lado ('impar' | 'par'): o número seguinte do lado;
     · 'tirar'  { codigo } — só um prédio que o PAINEL acrescentou, e só o último do lado (a numeração não fura); o que é
       ÁREA DE DEFEITO não sai (Codex #1094: o contado nele entraria no GERAL sem ninguém decidir) — desligar o defeito
       dele é a decisão, e depois ele sai;
     · 'defeito' { codigo, defeito: true|false } — liga ou desliga a ÁREA DE DEFEITO do prédio (voltar ao da planta do
       código apaga o ajuste). Não muda posição nenhuma: muda pra que conta vai o que está contado nelas. 05/12: com o código
       de uma POSIÇÃO (A-05-02-01), marca ou desmarca só ela — a posição tem que existir na planta de hoje e o prédio não
       pode ser todo de defeito (aí ela já é). Ligar o prédio inteiro apaga as posições marcadas nele (o prédio todo cobre);
       o prédio que o painel acrescentou só sai sem posição marcada (como sem o defeito do prédio, Codex #1094).
     · 'chapa' { codigo, nivel, chapa: true|false } — 03/12: o NÍVEL EM CHAPA do porta-palete (um lugar só, o apartamento
       01) liga ou desliga. Ligar tira do nível os apartamentos 02 em diante (`saiu`); desligar devolve (`entrou`). Juntar o
       que estava contado neles é da rota, antes daqui. Mudar as medidas do prédio leva junto: nível que deixou de existir
       sai da lista, e com 1 palete por nível não há chapa.
     · 'marco' { tipo: 'bancada'|'doca', x, y } | { tipo, tirar: true } — 20/12 (6e2a, D1): o ponto da 🧰 bancada de embalagem
       ou da 🚚 doca de entrada no desenho da planta (px do desenho). Não mexe em posição nenhuma; a resposta leva `tipo` e
       `marco` (o ponto gravado, ou null tirado).
     · 'peso' { limites: { palete: { 2, 3, 4, 5, alto }, bandeja } } — 21/12 (passo 6h4 do norte do estoque): os LIMITES DE PESO
       que o dono digita (o dono: "Ou tem lugar no wms pra eu informar la dentro?") — kg inteiros, o conjunto inteiro
       (lib/galpao-planta-ajustes › pesos). Igual aos do código: a mudança sai do arquivo (volta a valer o do código). Não mexe em
       posição nenhuma; o que já está acima do novo limite continua onde está (a trava só vale pro que vai entrar). A resposta leva
       `limites` (os que valem agora).
   → { ok:true, acao, predio?, codigo, saiu:[endereços], entrou:[endereços], igual? } | { ok:false, erro, status }
   status: 400 = pedido inválido · 409 = os ajustes salvos estão ilegíveis (nada é gravado por cima) · 500 = disco.
   `saiu` são as posições que deixam de existir — o que estiver contado nelas aparece no card do prédio, no WMS, como
   "posição que não existe mais" (inventario-galpao.js), pra ser movido. */
function mudar(o, por, agora) {
  const falha = (erro, status) => ({ ok: false, erro, status: status || 400 });
  const acao = o && o.acao;
  if (acao !== 'editar' && acao !== 'novo' && acao !== 'tirar' && acao !== 'defeito' && acao !== 'chapa' && acao !== 'marco' && acao !== 'peso') return falha('diga o que mudar: editar, novo, tirar, defeito, chapa, marco ou peso');
  recarregar(); montar();   /* sempre do disco: o que outra aba mudou não se perde */
  if (_erroAjustes) return falha(_erroAjustes + ' — nada foi mudado; chame o suporte', 409);
  const lido = A.ler();
  if (!lido.ok) return falha(lido.erro + ' — nada foi mudado; chame o suporte', 409);
  const aj = lido.ajustes, codigos = (p) => posicoes(p).map((e) => e.codigo);
  const quando = new Date(typeof agora === 'number' ? agora : Date.now()).toISOString(), quem = String(por || '').slice(0, 60) || null;
  let antes = null, depois = null, codigo, nota;
  if (acao === 'defeito' && G.ler(o.codigo)) {   /* 05/12 — UMA POSIÇÃO de área de defeito */
    const e = G.ler(o.codigo), p = predio(e.rua + '-' + dois(e.predio));
    if (!p) return falha('o prédio ' + e.rua + '-' + dois(e.predio) + ' não está na planta');
    const fora = foraDaPlanta(p, e);
    if (fora) return falha(fora.erro);
    if (typeof o.defeito !== 'boolean') return falha('diga se o ' + e.codigo + ' é área de defeito (sim ou não)');
    if (p.defeito) return falha('o ' + p.codigo + ' inteiro já é área de defeito — pra marcar só algumas posições, desligue o prédio inteiro antes');
    const era = _defPos.has(e.codigo);
    if (era === o.defeito) return { ok: true, acao, igual: true, codigo: e.codigo, predio: p, saiu: [], entrou: [] };
    if (o.defeito && Object.keys(aj.defeitoPos).length >= A.MAX_DEFEITO_POS) return falha('já são ' + A.MAX_DEFEITO_POS + ' posições de defeito marcadas — chame o suporte');
    if (o.defeito) aj.defeitoPos[e.codigo] = true; else delete aj.defeitoPos[e.codigo];
    aj.historico = (aj.historico || []).concat([{ em: quando, por: quem, acao, codigo: e.codigo, de: { defeito: era }, para: { defeito: o.defeito } }]);
    const g = A.gravar(aj);
    if (!g.ok) return falha(g.erro, 500);
    recarregar();
    return { ok: true, acao, codigo: e.codigo, predio: predio(p.codigo), saiu: [], entrou: [] };
  }
  if (acao === 'defeito') {
    const p = predio(o.codigo);
    if (!p) return falha('o prédio ' + String(o.codigo == null ? '' : o.codigo).slice(0, 12) + ' não está na planta');
    if (typeof o.defeito !== 'boolean') return falha('diga se o ' + p.codigo + ' é área de defeito (sim ou não)');
    if (!!p.defeito === o.defeito) return { ok: true, acao, igual: true, codigo: p.codigo, predio: p, saiu: [], entrou: [] };
    const doCodigo = !p.novo && _base[p.codigo].defeito === true;
    if (o.defeito === doCodigo) delete aj.defeito[p.codigo]; else aj.defeito[p.codigo] = o.defeito;
    /* 05/12 — o prédio inteiro cobre as posições marcadas nele: elas saem (desligar depois deixa o prédio todo no GERAL) */
    const cobertas = o.defeito ? Object.keys(aj.defeitoPos).filter((c) => c.indexOf(p.codigo + '-') === 0) : [];
    for (const c of cobertas) delete aj.defeitoPos[c];
    aj.historico = (aj.historico || []).concat([Object.assign({ em: quando, por: quem, acao, codigo: p.codigo, de: { defeito: !!p.defeito }, para: { defeito: o.defeito } }, cobertas.length ? { posicoes: cobertas } : {})]);
    const g = A.gravar(aj);
    if (!g.ok) return falha(g.erro, 500);
    recarregar();
    return { ok: true, acao, codigo: p.codigo, predio: predio(p.codigo), saiu: [], entrou: [] };
  }
  /* 20/12 (passo 6e2a do norte do estoque, D1) — 🧰 A BANCADA de embalagem e 🚚 A DOCA de entrada: o ponto no desenho da planta
     ({ tipo, x, y } em px do desenho; { tipo, tirar: true } tira a marca). Não mexe em posição nenhuma */
  if (acao === 'marco') {
    const tipo = o.tipo;
    if (A.MARCOS.indexOf(tipo) < 0) return falha('diga o que marcar: a bancada ou a doca');
    const era = aj.marcos[tipo] || null, nome = tipo === 'bancada' ? 'a bancada' : 'a doca';
    let novo = null;
    if (o.tirar === true) {
      if (!era) return { ok: true, acao, igual: true, tipo, codigo: tipo, marco: null, saiu: [], entrou: [] };
      delete aj.marcos[tipo];
    } else {
      novo = A.ponto({ x: o.x, y: o.y });
      if (!novo) return falha('o lugar d' + nome + ' tem que ser um ponto do desenho da planta (de 0 a ' + A.MAX_COORD + ')');
      if (era && era.x === novo.x && era.y === novo.y) return { ok: true, acao, igual: true, tipo, codigo: tipo, marco: era, saiu: [], entrou: [] };
      aj.marcos[tipo] = novo;
    }
    aj.historico = (aj.historico || []).concat([{ em: quando, por: quem, acao, codigo: tipo, de: era, para: novo }]);
    const g = A.gravar(aj);
    if (!g.ok) return falha(g.erro, 500);
    recarregar();
    return { ok: true, acao, tipo, codigo: tipo, marco: novo, saiu: [], entrou: [] };
  }
  /* 21/12 (passo 6h4) — ⚖️ OS LIMITES DE PESO digitados pelo dono. Não mexe em posição nenhuma */
  if (acao === 'peso') {
    const novo = A.pesos(o.limites);
    if (!novo) return falha('os limites de peso: um número inteiro de kg pra cada um — o palete do nível 02, 03, 04, 05 e do 06 pra cima (de 1 a ' + A.MAX_KG_PALETE + ') e a bandeja da estante (de 1 a ' + A.MAX_KG_BANDEJA + ')');
    const era = PESO().limitesDe(aj.pesos);
    const iguais = (a, b) => a.bandeja === b.bandeja && A.NIVEIS_PESO.every((k) => a.palete[k] === b.palete[k]);
    if (iguais(era, novo)) return { ok: true, acao, igual: true, codigo: 'peso', limites: era, saiu: [], entrou: [] };
    if (iguais(novo, PESO().LIMITES)) aj.pesos = {}; else aj.pesos = novo;   /* (igual ao do código: sai do arquivo) */
    aj.historico = (aj.historico || []).concat([{ em: quando, por: quem, acao, codigo: 'peso', de: era, para: novo }]);
    const g = A.gravar(aj);
    if (!g.ok) return falha(g.erro, 500);
    recarregar();
    return { ok: true, acao, codigo: 'peso', limites: novo, saiu: [], entrou: [] };
  }
  if (acao === 'chapa') {
    const p = predio(o.codigo);
    if (!p) return falha('o prédio ' + String(o.codigo == null ? '' : o.codigo).slice(0, 12) + ' não está na planta');
    if (p.tipo !== 'palete') return falha('o ' + p.codigo + ' é estante: cada bandeja já é um lugar só');
    if (p.aptos < 2) return falha('o ' + p.codigo + ' tem 1 palete por nível: cada nível já é um lugar só');
    const nivel = o.nivel;
    if (!Number.isInteger(nivel) || nivel < 1 || nivel > p.niveis) return falha('o nível tem que ser de 01 a ' + dois(p.niveis) + ' (o ' + p.codigo + ' tem ' + p.niveis + (p.niveis === 1 ? ' nível)' : ' níveis)'));
    if (typeof o.chapa !== 'boolean') return falha('diga se o nível ' + dois(nivel) + ' do ' + p.codigo + ' é chapa (sim ou não)');
    const era = aptosNoNivel(p, nivel) === 1;
    if (era === o.chapa) return { ok: true, acao, igual: true, codigo: p.codigo, nivel, predio: p, saiu: [], entrou: [] };
    const l = (aj.chapas[p.codigo] || []).filter((n) => n !== nivel && n <= p.niveis).concat(o.chapa ? [nivel] : []).sort((a, b) => a - b);
    if (l.length) aj.chapas[p.codigo] = l; else delete aj.chapas[p.codigo];
    aj.historico = (aj.historico || []).concat([{ em: quando, por: quem, acao, codigo: p.codigo, nivel, de: { chapa: era }, para: { chapa: o.chapa } }]);
    const g = A.gravar(aj);
    if (!g.ok) return falha(g.erro, 500);
    recarregar();
    const depois = predio(p.codigo), ca = codigos(p), cd = codigos(depois);
    return { ok: true, acao, codigo: p.codigo, nivel, predio: depois, saiu: ca.filter((c) => cd.indexOf(c) < 0), entrou: cd.filter((c) => ca.indexOf(c) < 0) };
  }
  if (acao === 'tirar') {
    const p = predio(o.codigo);
    if (!p) return falha('o prédio ' + String(o.codigo == null ? '' : o.codigo).slice(0, 12) + ' não está na planta');
    const lado = _ruas.find((r) => r.rua === p.rua)[p.lado];
    if (!p.novo) return falha(p.codigo + ' é da planta medida — pelo painel só sai o prédio que o painel acrescentou');
    if (lado[lado.length - 1].codigo !== p.codigo) return falha('só sai o ÚLTIMO prédio do lado (' + lado[lado.length - 1].codigo + ') — a numeração não pode furar');
    if (p.defeito) return falha('o ' + p.codigo + ' é área de DEFEITO — desligue o defeito dele antes de tirar (o que estiver contado nele só passa pro GERAL com essa decisão)');
    /* 05/12 — idem com posição marcada nele (também a que saiu da planta): o próximo prédio com esse número herdaria a marca */
    const marcadas = Object.keys(aj.defeitoPos).filter((c) => c.indexOf(p.codigo + '-') === 0);
    if (marcadas.length) return falha('o ' + p.codigo + ' tem posição de área de DEFEITO (' + marcadas.slice(0, 3).join(', ') + (marcadas.length > 3 ? '…' : '') + ') — desmarque antes de tirar');
    const k = p.rua + ':' + p.lado;
    aj.novos[k] = (aj.novos[k] || []).slice(0, -1);
    if (!aj.novos[k].length) delete aj.novos[k];
    delete aj.chapas[p.codigo];   /* (03/12) o prédio que sai leva os níveis em chapa dele: o próximo com esse número nasce sem */
    antes = p; codigo = p.codigo;
  } else {
    const m = A.medida({ niveis: Number(o.niveis), aptos: Number(o.aptos) });
    if (!m) return falha('níveis de 1 a ' + A.MAX_NIVEIS + ' e paletes por nível de 1 a ' + A.MAX_APTOS);
    if (acao === 'editar') {
      const p = predio(o.codigo);
      if (!p) return falha('o prédio ' + String(o.codigo == null ? '' : o.codigo).slice(0, 12) + ' não está na planta');
      if (p.niveis === m.niveis && p.aptos === m.aptos) return { ok: true, acao, igual: true, codigo: p.codigo, predio: p, saiu: [], entrou: [] };
      if (p.novo) {   /* o prédio novo é o i-ésimo da lista dos novos do lado (eles vêm depois dos da planta medida) */
        const lado = _ruas.find((r) => r.rua === p.rua)[p.lado], l = aj.novos[p.rua + ':' + p.lado];
        l[lado.findIndex((x) => x.codigo === p.codigo) - (lado.length - l.length)] = m;
      } else if (_base[p.codigo].niveis === m.niveis && _base[p.codigo].aptos === m.aptos) {
        delete aj.predios[p.codigo];   /* voltou à planta medida: sem ajuste */
      } else aj.predios[p.codigo] = m;
      /* 03/12 — os níveis em chapa acompanham as medidas: o nível que deixou de existir sai, e com 1 palete por nível não há chapa */
      const ch = m.aptos >= 2 ? (aj.chapas[p.codigo] || []).filter((n) => n <= m.niveis) : [];
      if (ch.length) aj.chapas[p.codigo] = ch; else delete aj.chapas[p.codigo];
      antes = p; depois = Object.assign({}, p, m, { chapas: ch }); codigo = p.codigo;
    } else {
      const rua = String(o.rua == null ? '' : o.rua).trim().toUpperCase(), lado = o.lado;
      const r = _ruas.find((x) => x.rua === rua);
      if (!r) return falha('a rua ' + rua.slice(0, 3) + ' não está na planta');
      if (lado !== 'impar' && lado !== 'par') return falha('diga o lado: ímpar ou par');
      const k = rua + ':' + lado, l = r[lado], num = l.length && l[l.length - 1].predio > 0 ? l[l.length - 1].predio + 2 : (lado === 'impar' ? 1 : 2);   /* (22/12: o lado só com o prédio 00 começa do 01/02) */
      if (num > 99) return falha('o lado ' + (lado === 'impar' ? 'ímpar' : 'par') + ' da rua ' + rua + ' já chegou no prédio 99');
      if ((aj.novos[k] || []).length >= A.MAX_NOVOS) return falha('já são ' + A.MAX_NOVOS + ' prédios novos neste lado — chame o suporte pra pôr na planta');
      aj.novos[k] = (aj.novos[k] || []).concat([m]);
      codigo = rua + '-' + dois(num);
      depois = { codigo, rua, predio: num, lado, tipo: r.tipo, niveis: m.niveis, aptos: m.aptos };
    }
  }
  nota = { em: quando, por: quem, acao, codigo, de: antes ? { niveis: antes.niveis, aptos: antes.aptos } : null, para: depois ? { niveis: depois.niveis, aptos: depois.aptos } : null };
  aj.historico = (aj.historico || []).concat([nota]);
  const g = A.gravar(aj);
  if (!g.ok) return falha(g.erro, 500);
  recarregar();
  const ca = antes ? codigos(antes) : [], cd = depois ? codigos(depois) : [];
  return { ok: true, acao, codigo, predio: depois ? predio(codigo) : null, saiu: ca.filter((c) => cd.indexOf(c) < 0), entrou: cd.filter((c) => ca.indexOf(c) < 0) };
}

/* 02/12 — a posição (ou o prédio) é ÁREA DE DEFEITO? Endereço que não é da planta não é. 05/12: a posição marcada uma a
   uma também é (mesmo a que saiu da planta depois de marcada: o que ficou contado nela continua na conta do defeito) */
function ehDefeito(endereco) {
  const e = G.ler(endereco);
  const p = e ? predio(e.rua + '-' + dois(e.predio)) : predio(endereco);
  if (e && _defPos.has(e.codigo)) return true;   /* (predio() já montou a planta) */
  return !!(p && p.defeito);
}

/* 03/12 (Codex #1094) — a área de defeito do prédio da posição (ou do prédio) mudou PELO PAINEL desde `desde` (ISO)? O ↩️
   Desfazer de antes da mudança devolveria o contado pra OUTRA conta. → true | false | null (os ajustes ilegíveis: não dá
   pra dizer). Hora que não dá pra ler = mudou (nunca "pode desfazer" no escuro) */
function defeitoMudouDesde(endereco, desde) {
  const lido = A.ler();
  if (!lido.ok) return null;
  const e = G.ler(endereco), m = e ? null : /^([A-Z]{1,2})-(\d{1,2})$/.exec(String(endereco == null ? '' : endereco).trim().toUpperCase());
  const cod = e ? e.rua + '-' + dois(e.predio) : m ? m[1] + '-' + dois(Number(m[2])) : null;
  if (!cod) return false;
  const t = Date.parse(desde);
  /* 05/12: o prédio da posição ou a própria posição (marcada ou desmarcada uma a uma) */
  return (lido.ajustes.historico || []).some((h) => h && h.acao === 'defeito' && (h.codigo === cod || (e && h.codigo === e.codigo)) && !(Date.parse(h.em) < t));
}

/* 20/12 (passo 6e2a, D1) — 🧰 a bancada e 🚚 a doca marcadas no desenho da planta → { ok, bancada: { x, y } | null, doca } |
   { ok:false, erro } (os ajustes ilegíveis: não se sabe — nunca "não marcada") */
function marcos() {
  const lido = A.ler();
  if (!lido.ok) return { ok: false, erro: lido.erro };
  const m = lido.ajustes.marcos || {};
  return { ok: true, bancada: m.bancada || null, doca: m.doca || null };
}

/* 21/12 (passo 6h4) — ⚖️ os limites de peso que valem → { ok:true, limites, mudado, por?, em? } (mudado: digitados no painel) |
   { ok:false, erro, limites } (os ajustes ilegíveis: valem os do código, com o aviso — a planta faz o mesmo). Quem usa: a trava
   (lib/checkout/rotas-galpao-local › conferirPeso) e a aba ⚖️ Peso (GET <prefixo>/enderecos-planta › limites_peso) */
const PESO = () => require('./checkout/painel/relatorio-peso-galpao');
function limitesPeso() {
  const lido = A.ler();
  if (!lido.ok) return { ok: false, erro: lido.erro, limites: PESO().LIMITES };
  const ps = lido.ajustes.pesos || {}, mudado = Object.keys(ps).length > 0;
  const r = { ok: true, limites: PESO().limitesDe(mudado ? ps : null), mudado };
  if (mudado) {
    const h = (lido.ajustes.historico || []).filter((x) => x && x.acao === 'peso').pop();
    if (h) { r.por = h.por || null; r.em = h.em || null; }
  }
  return r;
}

/* o que a tela precisa saber dos ajustes: o aviso (se não deu pra ler) e a última mudança */
function ajustesInfo() {
  montar();
  const lido = A.ler(), h = lido.ok ? lido.ajustes.historico : [];
  return { erro: _erroAjustes, ultima: h.length ? h[h.length - 1] : null };
}

module.exports = { ruas, predio, totais, enderecosDosPredios, enderecosDosCodigos, mudar, ajustesInfo, marcos, limitesPeso, recarregar, ehDefeito, defeitoMudouDesde, aptosNoNivel, posicaoNaPlanta, APTOS_PADRAO, MAX_PREDIOS };
