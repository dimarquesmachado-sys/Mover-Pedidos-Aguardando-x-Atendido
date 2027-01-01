'use strict';

/* ─────────────────────────────────────────────────────────────────────────────
   A MARGEM DE UM ANÚNCIO DO MERCADO LIVRE NUM PREÇO — Clássico × Premium (24/12/2026). Passo 2 da calculadora da Esteira.

   O dono: "a gente quer mm o preço do anúncio puro, sem afiliado campanha ads, tipo o básico mesmo, se eu anunciar um
   martelo, conseguir, no clássico no mlivre ou no anúncio premium, a 100 reais, meu custo for 30 reais, eu saber minha
   margem de contribuição em R$ e %. e nisso tem q considerar frete, comissão taxas etc tudo q for debitar. Tem motoboy
   flex nisso, mas pra balizar por cima, começa pela logística de envio do marketplace mesmo."

   A CONTA (docs/ML-COBRANCAS.md, seção 4 — Full, Coleta e Agências):
       sobra = preço − custo do produto − tarifa de venda − Custo dos Envios − imposto
   · TARIFA DE VENDA: o `sale_fee_amount` que o PRÓPRIO ML responde naquele preço, pra aquela categoria, tipo de anúncio
     e logística (`GET /sites/MLB/listing_prices?price=&listing_type_id=&category_id=&logistic_type=` — conferido por
     sonda em 23/12: `sale_fee_amount`, `sale_fee_details.percentage_fee` e `fixed_fee`). Esta peça só LÊ a resposta
     (quem busca é quem chama, com o token da loja): não há percentual nem tarifa fixa escritos aqui — nunca por média.
   · CUSTO DOS ENVIOS: a tabela oficial (lib/ml-custo-envios.js): peso cobrado × faixa do preço × reputação × categoria
     especial. A consulta `shipping_options/free` sem `free_shipping=true` responde outro número (R$ 7,75 pra quem paga
     R$ 26,35): quem a usa é lib/ml-anuncios-leitura › freteDoML, conferida com a tabela.
   · IMPOSTO: a alíquota do mês da empresa. A conta em si é a de lib/agente-preco-margem.js › margemUnitaria — a mesma
     dos agentes de preço: cada parcela medida NESTE preço, ou não há margem.

   O QUE NÃO SE SABE VIRA "FALTA", NUNCA NÚMERO: resposta do ML sem a tarifa, tipo trocado, peso ou reputação
   desconhecidos, logística fora da tabela. Flex (`self_service`) fica pra depois, de propósito: lá é tarifa fixa +
   motoboy + o que o ML paga.
   A reputação: as três tabelas cobrem os cinco níveis do termômetro ("verde ou sem reputação", "amarela", "laranja ou
   vermelha") — verde-claro é lido como verde, e a resposta avisa que foi leitura, não página.
   Categoria especial: quem chama diz (`especial: true|false`); sem dizer, usa a tabela comum e avisa.
   Fica de fora, e a resposta diz: Ads, afiliados, devolução, embalagem, armazenagem do Full, despesas fixas.
   ───────────────────────────────────────────────────────────────────────────── */

const ENVIOS = require('./ml-custo-envios');
const MARGEM = require('./agente-preco-margem');

const TIPOS = { gold_special: 'Clássico', gold_pro: 'Premium' };
/* logísticas em que a loja paga o Custo dos Envios pela tabela (Full, Coleta, Agências) */
const LOGISTICAS_DA_TABELA = { fulfillment: 'Full', cross_docking: 'Coleta', xd_drop_off: 'Agências', drop_off: 'Agências' };
const NIVEL_NA_TABELA = { '5_green': 'verde', '4_light_green': 'verde', '3_yellow': 'amarela', '2_orange': 'laranja', '1_red': 'laranja', sem_reputacao: 'verde' };
const NAO_INCLUI = ['Ads', 'afiliados', 'devolução', 'embalagem', 'armazenagem do Full', 'despesas fixas', 'motoboy do Flex'];

const _num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);

/**
 * Lê a tarifa de venda da resposta do `listing_prices` (o objeto, ou a lista de tipos — aí pega o do `tipo`).
 * → { ok: true, valor, preco_ref, fonte, pct, fixo, avisos } | { ok: false, motivo }
 */
function lerTarifa(resposta, o) {
  const x = o || {};
  const preco = _num(x.preco);
  if (preco == null || !(preco > 0)) return { ok: false, motivo: 'preco_invalido' };
  if (!TIPOS[x.tipo]) return { ok: false, motivo: 'tipo_de_anuncio_desconhecido' };
  let r = resposta;
  if (Array.isArray(r)) r = r.find((i) => i && i.listing_type_id === x.tipo) || null;
  if (!r || typeof r !== 'object') return { ok: false, motivo: 'o_ml_nao_respondeu_a_tarifa' };
  /* a resposta que diz de que tipo é tem que ser do tipo pedido — Clássico lido como Premium é margem errada */
  if (r.listing_type_id != null && r.listing_type_id !== x.tipo) return { ok: false, motivo: 'a_resposta_e_de_outro_tipo_de_anuncio' };
  const valor = _num(r.sale_fee_amount);
  if (valor == null || valor < 0) return { ok: false, motivo: 'a_resposta_veio_sem_a_tarifa' };
  const d = (r.sale_fee_details && typeof r.sale_fee_details === 'object') ? r.sale_fee_details : {};
  const pct = _num(d.percentage_fee), fixo = _num(d.fixed_fee);
  const avisos = [];
  if (pct != null && fixo != null && Math.abs(Math.round((preco * pct / 100 + fixo) * 100) - Math.round(valor * 100)) > 2) {
    avisos.push('a tarifa que o ML mandou (R$ ' + valor.toFixed(2) + ') não é ' + pct + '% + R$ ' + fixo.toFixed(2) + ' fixo: vale o total do ML');
  }
  const log = LOGISTICAS_DA_TABELA[x.logistica] || x.logistica || 'logística não informada';
  return { ok: true, valor: Math.round(valor * 100) / 100, preco_ref: preco, fonte: 'Mercado Livre — tarifa de venda no preço (' + TIPOS[x.tipo] + ', ' + log + ')', pct, fixo, avisos };
}

/**
 * O Custo dos Envios pela tabela oficial.
 * o: { pesoG, preco, nivel ('5_green'… ou 'sem_reputacao'), especial (true|false), logistica, rapido (frete grátis rápido abaixo de R$ 79) }
 * → { ok: true, valor, preco_ref, fonte, avisos } | { ok: false, motivo }
 */
function freteDaTabela(o) {
  const x = o || {};
  if (x.logistica === 'self_service') return { ok: false, motivo: 'flex_fica_pra_depois' };
  if (!LOGISTICAS_DA_TABELA[x.logistica]) return { ok: false, motivo: 'logistica_fora_da_tabela' };
  const rep = NIVEL_NA_TABELA[x.nivel];
  if (!rep) return { ok: false, motivo: 'reputacao_nao_informada' };
  const peso = _num(x.pesoG);
  if (peso == null || !(peso > 0)) return { ok: false, motivo: 'sem_o_peso_da_embalagem' };
  const preco = _num(x.preco);
  if (preco == null || !(preco > 0)) return { ok: false, motivo: 'preco_invalido' };
  const r = ENVIOS.custoDosEnvios({ pesoG: peso, preco, reputacao: rep, especial: x.especial === true, rapido: x.rapido === true });
  if (!r || _num(r.custo) == null) return { ok: false, motivo: 'a_tabela_nao_tem_esse_caso' };
  const avisos = [];
  if (x.especial !== true && x.especial !== false) avisos.push('não foi dito se a categoria é especial: usei a tabela comum');
  if (x.nivel === '4_light_green') avisos.push('reputação verde-claro lida como verde (as três tabelas do ML cobrem os cinco níveis)');
  if (r.limitado_a_metade) avisos.push('abaixo de R$ 19 o envio é no máximo metade do preço');
  return { ok: true, valor: r.custo, preco_ref: preco, fonte: 'tabela oficial do Custo dos Envios do ML (' + LOGISTICAS_DA_TABELA[x.logistica] + ', ' + r.tabela + ', até ' + (r.peso_ate_kg == null ? 'mais de 150' : r.peso_ate_kg) + ' kg)', avisos };
}

/**
 * A margem de uma unidade num preço, pra UM tipo de anúncio.
 * e: { preco, custo, aliquota: { valor, fonte }, folga_imposto_pp (padrão 0), tipo ('gold_special' | 'gold_pro'), logistica,
 *      resposta (a do listing_prices pra esse tipo/preço), pesoG, nivel, especial, rapido }
 * → { ok: true, tipo, nome, preco, mc, mc_pct, componentes, tarifa_pct, tarifa_fixa, nao_inclui, avisos }
 * → { ok: false, tipo, nome, preco, falta: [...], avisos }
 */
function margemNoPreco(e) {
  const x = e || {};
  const nome = TIPOS[x.tipo] || null;
  const t = lerTarifa(x.resposta, { preco: x.preco, tipo: x.tipo, logistica: x.logistica });
  const f = freteDaTabela({ pesoG: x.pesoG, preco: x.preco, nivel: x.nivel, especial: x.especial, logistica: x.logistica, rapido: x.rapido });
  const avisos = [].concat(t.ok ? t.avisos : [], f.ok ? f.avisos : []);
  const m = MARGEM.margemUnitaria({
    preco: x.preco, custo: x.custo, aliquota: x.aliquota, folga_imposto_pp: x.folga_imposto_pp == null ? 0 : x.folga_imposto_pp,
    tarifa: t.ok ? { valor: t.valor, preco_ref: t.preco_ref, fonte: t.fonte } : null,
    frete: f.ok ? { valor: f.valor, preco_ref: f.preco_ref, fonte: f.fonte } : null
  });
  if (!m.ok) {
    const falta = m.falta.map((q) => (q === 'tarifa' && !t.ok ? 'tarifa (' + t.motivo + ')' : (q === 'frete' && !f.ok ? 'frete (' + f.motivo + ')' : q)));
    return { ok: false, tipo: x.tipo || null, nome, preco: m.preco, falta, avisos };
  }
  return { ok: true, tipo: x.tipo, nome, preco: m.preco, mc: m.mc, mc_pct: m.mc_pct, componentes: m.componentes,
    tarifa_pct: t.pct, tarifa_fixa: t.fixo, nao_inclui: NAO_INCLUI.slice(), avisos };
}

/* O FLEX (25/12/2026; docs/ML-COBRANCAS.md, seção 4): quem entrega é o motoboy da loja, e o ML paga um valor pela entrega.
   27/12: é tabela, por PESO do pacote e DISTÂNCIA; abaixo de R$ 79 a tarifa inteira, daí pra cima 10% dela. Até aqui a conta ia de 7,99 (pacote leve, perto) a 11,99
   (pacote pesado, perto) pra todo produto: misturava pesos. O peso é o do SKU; a distância só se sabe depois da venda, e o dono: "se pega variação de distância, aí
   realmente nao tem como fixar 1 só preço, varia mesmo e tem q mostrar mais de 1 valor" — "de … a …", da entrega perto à distante, nunca a média.
   Conferido no extrato da AMBTotal (27/11 a 26/12): das 132 entregas num valor da tabela, 23 perto, 47 na média distância e 62 distantes.
   A tarifa é a do `listing_prices` com `self_service`, que JÁ traz a fixa por unidade: não se desconta de novo.
   O frete que o COMPRADOR paga entra na nota, e o imposto pega nele; com o frete grátis, não. */
const REPASSE_FLEX = [[500, 7.99, 9.99], [5000, 8.99, 10.99], [Infinity, 11.99, 14.99]], PISO_FLEX = 79;   /* [até quantos gramas, perto, distante] */
/** O que o ML paga pela entrega de uma unidade → [perto, distante] | [perto] de R$ 79 pra cima (são centavos: vale só o menor; sem o peso, o do pacote leve) | null (abaixo de R$ 79 sem o peso) */
function repasseFlex(preco, pesoG) {
  const g = _num(pesoG), barato = preco < PISO_FLEX;
  if (barato && !(g > 0)) return null;
  const [, perto, distante] = REPASSE_FLEX.find(([ate]) => !(g > ate));
  return barato ? [perto, distante] : [Math.round(perto * 10) / 100];
}
/** e: { preco, custo, aliquota, tipo, resposta (listing_prices com self_service), pesoG, motoboy (reais), frete_gratis }
 * → { ok: true, de, de_pct, ate, ate_pct (null a partir de R$ 79), tarifa, motoboy, repasse: [perto, distante], imposto: [menor, maior] } | { ok: false, falta } */
function margemNoFlex(e) {
  const x = e || {}, aliquota = MARGEM.doFlex(x.aliquota), t = lerTarifa(x.resposta, { preco: x.preco, tipo: x.tipo, logistica: 'self_service' }), mb = _num(x.motoboy);
  const m = MARGEM.margemUnitaria({ preco: x.preco, custo: x.custo, aliquota, folga_imposto_pp: 0, tarifa: t.ok ? t : null,
    frete: mb != null && mb >= 0 ? { valor: mb, preco_ref: x.preco, fonte: 'motoboy da empresa' } : null });
  if (!m.ok) return { ok: false, falta: m.falta };
  const repasse = repasseFlex(x.preco, x.pesoG); if (!repasse) return { ok: false, falta: ['peso_do_flex'] };
  const barato = x.preco < PISO_FLEX, noFrete = (rep) => (barato && x.frete_gratis !== true ? Math.round(rep * aliquota.valor) : 0), com = (rep) => { const c = Math.round(m.mc * 100) + Math.round(rep * 100) - noFrete(rep); return [c / 100, Math.round(c / x.preco * 100) / 100]; };
  const de = com(repasse[0]), ate = repasse.length > 1 ? com(repasse[1]) : [null, null];
  return { ok: true, de: de[0], de_pct: de[1], ate: ate[0], ate_pct: ate[1], tarifa: t.valor, motoboy: mb, repasse, imposto: repasse.map((rep) => Math.round(m.componentes.imposto * 100 + noFrete(rep)) / 100) };
}

/** O caminho e a consulta do `listing_prices` pra um tipo num preço (quem chama faz o GET com o token da loja). */
function consultaDaTarifa(o) {
  const x = o || {};
  const preco = _num(x.preco);
  if (preco == null || !(preco > 0) || !TIPOS[x.tipo] || !/^[A-Z]{3}\d+$/.test(String(x.categoria || '')) || !/^[A-Z]{3}$/.test(String(x.site || ''))) return null;
  const log = /^[a-z_]{2,30}$/.test(String(x.logistica || '')) ? String(x.logistica) : null;
  return { caminho: '/sites/' + x.site + '/listing_prices', consulta: 'price=' + preco + '&listing_type_id=' + x.tipo + '&category_id=' + x.categoria + '&currency_id=BRL' + (log ? '&logistic_type=' + log : '') };
}

module.exports = { margemNoPreco, margemNoFlex, repasseFlex, REPASSE_FLEX, PISO_FLEX, lerTarifa, freteDaTabela, consultaDaTarifa, TIPOS, LOGISTICAS_DA_TABELA, NIVEL_NA_TABELA, NAO_INCLUI };
