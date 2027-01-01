'use strict';
/* lib/margem-no-flex.js — O LUCRO QUANDO QUEM ENTREGA É O NOSSO MOTOBOY (25/12/2026; a calculadora da Esteira).

   O dono: "na verdade é MC MKTP e MC quando FLEX. dá pra vc colocar uma linha embaixo dos MC em mlivre, shopee e até magalu (onde o FLEX deles tb é
   R$12,00) e deixar claro ali qto seria nosso lucro se o envio não fosse pelo mktp, mas sim FLEX".

   A conta: preço − custo − tarifa − MOTOBOY + o que o marketplace paga pela entrega − imposto. O motoboy é o da ⚙️ da empresa
   (`_config-fiscal.json`.flex); nunca salvo, o que o dono disse: ML R$ 12, Shopee R$ 9 (23/12) e Magalu R$ 12 (25/12).
     · MERCADO LIVRE: a tarifa é outra (a do Flex, com a fixa abaixo de R$ 79) e o ML paga pelo PESO e pela DISTÂNCIA do comprador, que antes da venda não se
       sabe: a conta é "de … a …", nunca a média (lib/ml-margem-no-preco › margemNoFlex);
     · SHOPEE (Entrega Direta): a tarifa é a mesma e ela devolve R$ 8,00 por entrega. Medido em nov e dez/2026 nas três empresas: das 352 vendas
       com motoboy vistas, 333 ficaram com R$ 1,00 de frete (9 − 8), em todas as faixas de preço;
     · MAGALU (VAPT): na venda ele não cobra a coparticipação nem repassa nada (as 21 da Girassol de junho a novembro/2026; o frete que o comprador paga, quando paga, fica
       com ele). Mas a página dele (magaluentregas.com.br/servicos/entrega-vapt, 26/12/2026) tem três jeitos de Vapt: "Magalu Entregas" (ele entrega, sem custo e sem
       reembolso), "Transportadora parceira" e "Envio próprio" (a loja paga e ele REEMBOLSA PARTE do frete). O dono, 26/12: quem paga o motoboy é "a loja, obviamente", e
       trouxe a política: até R$ 79, de R$ 9,90 a R$ 16,90 conforme a DISTÂNCIA (a conta é "de … a …", como no ML); acima, R$ 4,90
       (lib/magalu-cobrancas › reembolsoVapt). Eu tinha escrito aqui "sem repasse", e o Vapt aparecia no prejuízo. Motoboy zerado na ⚙️ = quem
       entrega é o Magalu, "sem custo e sem reembolso".

   Toda resposta: { ok: true, preco, custo, mc: [x] | [de, ate], mc_pct: […], tarifa, frete: […], imposto: […], motoboy, repasse: [] | […], explica, aproximado? }
                | { ok: false, falta: [...] } — o lucro de menor pra maior. */
const { margemUnitaria, doFlex } = require('./agente-preco-margem');
const MLM = require('./ml-margem-no-preco');
const { reembolsoVapt } = require('./magalu-cobrancas');

const PADRAO = { ml: 12, shopee: 9, magalu: 12 };
const SHOPEE_DEVOLVE = 8;
const c = (v) => Math.round(v * 100), r = (n) => n / 100;
const brl = (v) => (v < 0 ? '−' : '') + 'R$ ' + Math.abs(v).toFixed(2).replace('.', ',');

/* o motoboy do canal na ⚙️ da empresa (`flex` do _config-fiscal.json): o mesmo que a tela dela mostra. A chave antiga `geral` só vale pros "demais"
   (dashboard.html › flexDe), não pra Shopee (Codex #1940) */
function motoboyDe(flex, canal) {
  const f = flex && typeof flex === 'object' ? flex : {};
  const v = f[canal], n = v == null || v === '' ? NaN : Number(v);
  return Number.isFinite(n) && n >= 0 ? n : PADRAO[canal] == null ? null : PADRAO[canal];
}
/* a margem de sempre com o motoboy no lugar do frete do marketplace, menos o que ele devolve */
function comMotoboy(e, tarifa, repasse, resto) {
  const liquido = r(c(e.motoboy) - c(repasse));
  const m = margemUnitaria({ preco: e.preco, custo: e.custo, aliquota: doFlex(e.aliquota), folga_imposto_pp: 0, tarifa: { valor: tarifa, preco_ref: e.preco, fonte: 'a tarifa do marketplace' }, frete: { valor: 0, preco_ref: e.preco, fonte: 'o motoboy' } });
  if (!m.ok) return { ok: false, falta: m.falta };
  const mc = r(c(m.mc) - c(liquido));
  return Object.assign({ ok: true, preco: m.preco, custo: m.componentes.custo, mc: [mc], mc_pct: [Math.round(c(mc) / e.preco * 100) / 100], tarifa, frete: [liquido], imposto: [m.componentes.imposto], motoboy: e.motoboy, repasse: repasse ? [repasse] : [] }, resto);
}
const semMotoboy = () => ({ ok: false, falta: ['o valor do motoboy (⚙️ do dashboard)'] });
const vale = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** e: { preco, custo, aliquota, motoboy }; tarifa: a mesma da venda pelo marketplace */
function naShopee(e, tarifa) {
  return !vale(e.motoboy) ? semMotoboy() : comMotoboy(e, tarifa, SHOPEE_DEVOLVE, { explica: 'motoboy ' + brl(e.motoboy) + ' − ' + brl(SHOPEE_DEVOLVE) + ' que a Shopee devolve' });
}
/* `tarifaIncerta`: o texto do que não é certo na tarifa (a por item depende da categoria no Magalu) — a mesma dúvida da conta pelo marketplace */
function noMagalu(e, tarifa, tarifaIncerta) {
  if (!vale(e.motoboy)) return semMotoboy();
  const rep = e.motoboy > 0 ? reembolsoVapt(e.preco) || [0] : [0], duvida = tarifaIncerta ? { aproximado: tarifaIncerta } : {};
  const explica = !(e.motoboy > 0) ? 'no Vapt o Magalu paga o motoboy (R$ 0,00 na ⚙️)' : 'motoboy ' + brl(e.motoboy) + ' − ' + rep.map(brl).join(' a ') + ' que o Magalu devolve' + (rep.length > 1 ? ', conforme a distância,' : '') + ' na entrega no prazo';
  const contas = rep.map((x) => comMotoboy(e, tarifa, x, Object.assign({ explica }, duvida))), a = contas[0], b = contas[contas.length - 1];
  return !a.ok || contas.length === 1 ? a : Object.assign({}, a, ...['mc', 'mc_pct', 'frete', 'repasse'].map((k) => ({ [k]: [a[k][0], b[k][0]] })));
}
/** e: os de cima + { tipo, resposta (o listing_prices com self_service), frete_gratis } */
function noML(e) {
  if (!vale(e.motoboy)) return semMotoboy();
  const m = MLM.margemNoFlex(e);
  if (!m.ok) return { ok: false, falta: m.falta.map((f) => (f === 'peso_do_flex' ? 'o peso no Bling' : f)) };
  const par = (de, ate) => (ate == null || ate === de ? [de] : [de, ate]);
  const frete = m.repasse.map((x) => r(c(m.motoboy) - c(x))), rep = m.repasse.map(brl);
  return { ok: true, preco: e.preco, custo: e.custo, mc: par(m.de, m.ate), mc_pct: par(m.de_pct, m.ate_pct), tarifa: m.tarifa, frete, imposto: m.imposto, motoboy: m.motoboy, repasse: m.repasse,
    explica: 'motoboy ' + brl(m.motoboy) + ' − ' + (rep.length > 1 ? rep.join(' a ') + ' que o ML paga, conforme a distância' : rep[0] + ' que o ML paga') };
}

module.exports = { motoboyDe, naShopee, noMagalu, noML, PADRAO, SHOPEE_DEVOLVE };
