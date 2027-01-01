'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   O PREÇO DE ATACADO DO MERCADO LIVRE: QUANTO SOBRA DO PEDIDO (27/12/2026; docs/ML-COBRANCAS.md, "Mais de uma unidade na mesma venda").

   O dono tem anúncios com o atacado ligado (preço menor a partir de N unidades, pro comprador com perfil de negócio; o próprio ML pode criar e mudar) e já
   vendeu com prejuízo por ali. A conta que existia (lib/ml-margem-no-preco) é de UMA unidade no preço normal: não vê esse caso.

   A CONTA É DO PEDIDO de N unidades no preço de atacado:
     Coleta, Full e Agências: sobra = N × preço − N × custo − N × tarifa − UM frete − imposto
     Flex:                    sobra = N × preço − N × custo − N × tarifa − UM motoboy + UM repasse − imposto
   · TARIFA: a que o ML responde (`listing_prices`) no preço de atacado de UMA unidade, vezes N. Medido: 4 × R$ 58,30 → 4 × 6,70 = 26,80; 8 × R$ 17,90 → 8 × 2,06
     = 16,48. No Flex ela já traz o custo fixo, que é por UNIDADE: 5 lâmpadas a R$ 12,90 → 5 × 8,38 = 41,90.
   · O FRETE é um só, pela tabela oficial no VALOR TOTAL do pedido e no PESO DAS N UNIDADES. É o que a Ajuda do ML diz do atacado, e o que as vendas pagaram:
     de 06/10 a 14/12, 27 vendas (22 da AMBTotal, 3 da GOOD, 2 da Girassol) pagaram no centavo a célula do valor total; nas 23 em que o peso de uma se conhece (pelas vendas de 1
     unidade), as 23 caíram no previsto com N × o peso (2 × CM5 a R$ 304,31 = 91,95; 4 × 10xE14 a R$ 58,30 = 24,45; 20 × E27 a R$ 10,50 = 32,45).
     Três a preço baixo fugiram (5 × R$ 10,50 pagou 7,75 numa e 5 × 5,65 na outra; 8 × R$ 17,90, 19,33): a regra é a da tabela, a venda feita vale pela fatura.
     A venda COMUM de N unidades é outra coisa: paga N × o frete de uma (docs/ML-COBRANCAS.md).
   · O PESO de uma unidade às vezes só se sabe pela faixa em que ela caiu: aceita `[menor, maior]`, e a resposta vai "de … a …" quando o frete muda. A conta
     principal é a do peso MAIOR: "no mínimo isso".
   · NO FLEX, o repasse do ML é um por entrega: a faixa de preço (abaixo ou a partir de R$ 79) é a do preço de UMA unidade e o peso é o do pacote. Medido em 33
     entregas de 2 ou mais do mesmo produto, sem exceção: nas 5 em que a unidade custa menos de R$ 79 e o pedido passa disso veio a tarifa inteira (6 × R$ 19,90 →
     10,89), e 2 luminárias de R$ 137,90 (3,5 kg cada) receberam o valor do pacote acima de 5 kg (1,50).

   FALTOU UMA PARCELA, NÃO HÁ NÚMERO. Não vale (a resposta avisa): produto volumoso e Full Super — a Ajuda diz que a economia do frete não se aplica a eles.
   Fica de fora: Ads, afiliados, devolução, embalagem, armazenagem do Full, despesas fixas.
   Quem lê os preços de atacado do anúncio (só GET) é quem chama; aqui não se busca nada. Vale pra qualquer empresa: tudo vem na entrada.
   ───────────────────────────────────────────────────────────────────────────── */

const P = require('./ml-margem-no-preco');
const { FONTES_ALIQUOTA_VALIDAS: FONTES_ALIQUOTA, doFlex } = require('./agente-preco-margem');
const MAX_UNIDADES = 10000;
const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null), cv = (v) => Math.round(v * 100), pct = (c, t) => Math.round(c / t * 10000) / 100;

/* o que é igual nas duas contas: N, preço, custo, tarifa, alíquota e peso → { falta } ou os valores em centavos */
function base(x, logistica) {
  const falta = [], n = num(x.quantidade), preco = num(x.preco), custo = num(x.custo), al = x.aliquota || {}, aliq = num(al.valor);
  if (!(Number.isInteger(n) && n >= 2 && n <= MAX_UNIDADES)) falta.push('quantidade');   /* atacado começa em 2: de uma unidade é a outra conta */
  if (!(preco > 0)) falta.push('preco');
  if (!(custo > 0)) falta.push('custo');
  if (!(aliq > 0) || !FONTES_ALIQUOTA.includes(al.fonte)) falta.push('aliquota_do_mes');
  const t = P.lerTarifa(x.resposta, { preco, tipo: x.tipo, logistica }); if (!t.ok) falta.push('tarifa (' + t.motivo + ')');
  const peso = (Array.isArray(x.pesoG) ? x.pesoG : [x.pesoG, x.pesoG]).map(num), temPeso = peso.length === 2 && peso[0] > 0 && peso[1] >= peso[0];
  if (falta.length) return { falta, temPeso };
  const totalC = cv(n * preco);   /* do total, e não n × o centavo de uma: custo e preço podem ter fração de centavo */
  return { falta, temPeso, n, t, aliq, totalC, total: totalC / 100, pacote: temPeso ? peso.map((g) => g * n) : null, custoC: cv(n * custo), tarifaC: n * cv(t.valor), impostoC: Math.round(totalC * aliq / 100) };
}
const nomeDe = (x) => ({ tipo: x.tipo || null, nome: P.TIPOS[x.tipo] || null, quantidade: x.quantidade == null ? null : x.quantidade, preco: x.preco == null ? null : x.preco });
/* o pior e o melhor caso, do pedido: `ate` só quando muda */
function sobra(b, piorC, melhorC) {
  return { mc: piorC / 100, mc_pct: pct(piorC, b.totalC), mc_ate: melhorC === piorC ? null : melhorC / 100, mc_ate_pct: melhorC === piorC ? null : pct(melhorC, b.totalC), por_unidade: Math.round(piorC / b.n) / 100, prejuizo: piorC < 0 };
}

/**
 * O pedido de N unidades no preço de atacado, por Coleta, Full ou Agências.
 * e: { quantidade (N ≥ 2, a mínima da faixa), preco (de UMA unidade no atacado), custo (de uma), aliquota: { valor, fonte }, tipo ('gold_special' | 'gold_pro'),
 *      logistica ('cross_docking' | 'fulfillment' | 'xd_drop_off' | 'drop_off'), resposta (o listing_prices nesse preço, tipo e logística),
 *      pesoG (de uma unidade: número ou [menor, maior]), nivel (a reputação), especial (true | false), rapido?, volumoso? }
 * → { ok: true, tipo, nome, quantidade, preco, total, mc, mc_pct, mc_ate, mc_ate_pct, por_unidade, prejuizo, componentes: { custo, tarifa, frete, imposto } (do pedido, no
 *     pior caso), frete: [menor, maior], avisos, nao_inclui } — em reais; `mc_ate` null = o peso não muda o frete
 * → { ok: false, tipo, nome, quantidade, preco, falta: [...] }
 */
function margemNoAtacado(e) {
  const x = e || {}, b = base(x, x.logistica), falta = b.falta.slice(); let fr = null;
  if (x.volumoso === true) falta.push('frete (produto_volumoso_nao_tem_o_frete_unico)');
  else if (!b.temPeso) falta.push('frete (sem_o_peso_da_embalagem)');
  else if (!b.falta.length) {
    fr = b.pacote.map((g) => P.freteDaTabela({ pesoG: g, preco: b.total, nivel: x.nivel, especial: x.especial, logistica: x.logistica, rapido: x.rapido }));
    const ruim = fr.find((f) => !f.ok); if (ruim) falta.push('frete (' + ruim.motivo + ')');
  }
  if (falta.length) return Object.assign({ ok: false }, nomeDe(x), { falta });
  const [menor, maior] = fr.map((f) => cv(f.valor)), sem = b.totalC - b.custoC - b.tarifaC - b.impostoC;
  return Object.assign({ ok: true }, nomeDe(x), { total: b.total }, sobra(b, sem - maior, sem - menor), {
    componentes: { custo: b.custoC / 100, tarifa: b.tarifaC / 100, frete: maior / 100, imposto: b.impostoC / 100 }, frete: [menor / 100, maior / 100],
    avisos: [...new Set(b.t.avisos.concat(fr[1].avisos))], nao_inclui: P.NAO_INCLUI.slice() });
}

/**
 * O mesmo pedido entregue pelo Flex: um motoboy, um repasse, e o custo fixo (que já vem na tarifa) por unidade.
 * e: os de cima sem `logistica`, `nivel`, `especial`, `rapido`, `volumoso`; `resposta` = o listing_prices com `self_service`; + { motoboy (reais por entrega), frete_gratis }
 * → { ok: true, …, componentes: { custo, tarifa, motoboy, imposto } (no pior caso), repasse: [menor, maior] } — `mc` é a entrega perto, `mc_ate` a distante
 * → { ok: false, …, falta }
 */
function margemNoAtacadoFlex(e) {
  const x = Object.assign({}, e, { aliquota: doFlex((e || {}).aliquota) }), b = base(x, 'self_service'), falta = b.falta.slice(), mb = num(x.motoboy);
  if (!(mb >= 0) || mb == null) falta.push('motoboy');
  const barato = num(x.preco) != null && x.preco < P.PISO_FLEX;
  if (barato && !b.temPeso) falta.push('peso_do_flex');
  if (falta.length) return Object.assign({ ok: false }, nomeDe(x), { falta });
  /* do pacote mais leve e perto ao mais pesado e distante; de R$ 79 pra cima, só o menor (são centavos), como na conta de uma unidade */
  const repasses = (b.pacote || [null]).map((g) => P.repasseFlex(x.preco, g)), rep = [repasses[0][0], barato ? repasses[repasses.length - 1][1] : repasses[0][0]].map(cv);
  /* o frete que o comprador paga entra na nota, e o imposto pega nele; com o frete grátis, não */
  const noFrete = (r) => (barato && x.frete_gratis !== true ? Math.round(r * b.aliq / 100) : 0), sem = b.totalC - b.custoC - b.tarifaC - b.impostoC - cv(mb), com = (r) => sem + r - noFrete(r);
  return Object.assign({ ok: true }, nomeDe(x), { total: b.total }, sobra(b, com(rep[0]), com(rep[1])), {
    componentes: { custo: b.custoC / 100, tarifa: b.tarifaC / 100, motoboy: mb, imposto: (b.impostoC + noFrete(rep[0])) / 100 }, repasse: rep.map((c) => c / 100),
    avisos: b.t.avisos.slice(), nao_inclui: P.NAO_INCLUI.filter((k) => !/motoboy/.test(k)) });
}

module.exports = { margemNoAtacado, margemNoAtacadoFlex, MAX_UNIDADES };
